import { useCallback, useEffect, useRef, useState } from 'react';
import type { Strictness } from '../types/karaoke';
import { detectPitchNSDF, type PitchFrame } from '../lib/audio/pitchDetector';
import {
  CALIBRATION_DURATION_MS,
  computeNoiseFloor,
  computePerformanceScore,
  isVoiceFrame,
  type ScoringResult,
} from '../lib/audio/scoreEngine';

export type MicStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'unavailable';

export type LiveMeterState = {
  micStatus: MicStatus;
  isCalibrating: boolean;
  calibrationProgress: number; // 0-1
  level: number; // 0-1 (suavizado para o medidor visual, sem número)
  isVoiceActive: boolean;
};

/**
 * Hook que gerencia captura de microfone (Web Audio API), calibração nos 3s iniciais,
 * loop de análise a cada ~23ms e cálculo da pontuação final.
 *
 * Se o microfone for negado ou não existir, nunca bloqueia a música.
 */
export function useMicScoring(strictness: Strictness) {
  const [meter, setMeter] = useState<LiveMeterState>({
    micStatus: 'idle',
    isCalibrating: false,
    calibrationProgress: 0,
    level: 0,
    isVoiceActive: false,
  });

  const strictnessRef = useRef<Strictness>(strictness);
  useEffect(() => {
    strictnessRef.current = strictness;
  }, [strictness]);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const bufferRef = useRef<Float32Array<ArrayBuffer> | null>(null);
  const micStatusRef = useRef<MicStatus>('idle');

  const isCapturingRef = useRef(false);
  const rafIdRef = useRef<number | null>(null);
  const lastSampleTsRef = useRef(0);
  const activeElapsedMsRef = useRef(0);
  const lastFrameWallMsRef = useRef(0);

  const calibrationFramesRef = useRef<PitchFrame[]>([]);
  const performanceFramesRef = useRef<PitchFrame[]>([]);
  const calibratedRef = useRef(false);
  const noiseFloorRef = useRef(0.005);
  const smoothedLevelRef = useRef(0);

  const ensureMicReady = useCallback(async (): Promise<MicStatus> => {
    if (micStatusRef.current === 'active' && audioCtxRef.current && analyserRef.current) {
      if (audioCtxRef.current.state === 'suspended') {
        try {
          await audioCtxRef.current.resume();
        } catch {
          // ignore
        }
      }
      return 'active';
    }

    if (micStatusRef.current === 'denied' || micStatusRef.current === 'unavailable') {
      return micStatusRef.current;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      micStatusRef.current = 'unavailable';
      setMeter((m) => ({ ...m, micStatus: 'unavailable' }));
      return 'unavailable';
    }

    micStatusRef.current = 'requesting';
    setMeter((m) => ({ ...m, micStatus: 'requesting' }));

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
      });

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const source = ctx.createMediaStreamSource(stream);
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 80;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0;

      source.connect(highpass);
      highpass.connect(analyser);

      streamRef.current = stream;
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      bufferRef.current = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      micStatusRef.current = 'active';

      setMeter((m) => ({ ...m, micStatus: 'active' }));
      return 'active';
    } catch (err) {
      const isDenied =
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
      const status: MicStatus = isDenied ? 'denied' : 'unavailable';
      micStatusRef.current = status;
      setMeter((m) => ({ ...m, micStatus: status, isCalibrating: false, level: 0, isVoiceActive: false }));
      return status;
    }
  }, []);

  const stopLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    isCapturingRef.current = false;
  }, []);

  const resetTrackSession = useCallback(() => {
    stopLoop();
    calibrationFramesRef.current = [];
    performanceFramesRef.current = [];
    calibratedRef.current = false;
    noiseFloorRef.current = 0.005;
    activeElapsedMsRef.current = 0;
    lastFrameWallMsRef.current = 0;
    lastSampleTsRef.current = 0;
    smoothedLevelRef.current = 0;
    setMeter((m) => ({
      ...m,
      isCalibrating: false,
      calibrationProgress: 0,
      level: 0,
      isVoiceActive: false,
    }));
  }, [stopLoop]);

  const startOrResumeCapture = useCallback(async () => {
    const status = await ensureMicReady();
    if (status !== 'active') return;
    if (isCapturingRef.current) return;

    isCapturingRef.current = true;
    lastFrameWallMsRef.current = performance.now();

    const tick = (now: number) => {
      if (!isCapturingRef.current) return;

      const dt = Math.min(100, Math.max(0, now - lastFrameWallMsRef.current));
      lastFrameWallMsRef.current = now;
      activeElapsedMsRef.current += dt;

      // Analisa a cada ~23ms
      if (now - lastSampleTsRef.current >= 22) {
        lastSampleTsRef.current = now;
        const analyser = analyserRef.current;
        const ctx = audioCtxRef.current;
        const buffer = bufferRef.current;

        if (analyser && ctx && buffer) {
          analyser.getFloatTimeDomainData(buffer);
          const frame = detectPitchNSDF(buffer, ctx.sampleRate, activeElapsedMsRef.current);

          if (!calibratedRef.current) {
            calibrationFramesRef.current.push(frame);
            const progress = Math.min(1, activeElapsedMsRef.current / CALIBRATION_DURATION_MS);

            if (activeElapsedMsRef.current >= CALIBRATION_DURATION_MS) {
              noiseFloorRef.current = computeNoiseFloor(calibrationFramesRef.current);
              calibratedRef.current = true;
            }

            setMeter((prev) => ({
              ...prev,
              micStatus: 'active',
              isCalibrating: !calibratedRef.current,
              calibrationProgress: progress,
              level: Math.min(0.25, frame.rms * 3),
              isVoiceActive: false,
            }));
          } else {
            performanceFramesRef.current.push(frame);
            const voice = isVoiceFrame(frame, noiseFloorRef.current, strictnessRef.current);

            // Medidor visual discreto: responde à voz ativa com suavização
            const relativeEnergy = Math.min(
              1,
              frame.rms / Math.max(noiseFloorRef.current * 8, 0.08),
            );
            const targetLevel = voice
              ? Math.max(0.28, Math.min(1, relativeEnergy * 0.75 + frame.clarity * 0.25))
              : relativeEnergy * 0.18;

            smoothedLevelRef.current =
              smoothedLevelRef.current * 0.72 + targetLevel * 0.28;

            setMeter((prev) => ({
              ...prev,
              micStatus: 'active',
              isCalibrating: false,
              calibrationProgress: 1,
              level: smoothedLevelRef.current,
              isVoiceActive: voice,
            }));
          }
        }
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [ensureMicReady]);

  const pauseCapture = useCallback(() => {
    stopLoop();
    setMeter((m) => ({ ...m, level: 0, isVoiceActive: false }));
  }, [stopLoop]);

  const finalizeScore = useCallback(
    (durationSec: number): ScoringResult | null => {
      stopLoop();
      if (micStatusRef.current !== 'active') {
        return null;
      }

      // Se a música terminou antes de completar 3s de calibração, calcula piso com o que houver
      if (!calibratedRef.current) {
        noiseFloorRef.current = computeNoiseFloor(calibrationFramesRef.current);
      }

      return computePerformanceScore({
        frames: performanceFramesRef.current,
        noiseFloor: noiseFloorRef.current,
        strictness: strictnessRef.current,
        durationSec,
      });
    },
    [stopLoop],
  );

  // Limpa recursos de áudio ao desmontar o app
  useEffect(() => {
    return () => {
      stopLoop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [stopLoop]);

  return {
    meter,
    ensureMicReady,
    resetTrackSession,
    startOrResumeCapture,
    pauseCapture,
    finalizeScore,
  };
}
