import type { Badge, ScoreBreakdown, Strictness } from '../../types/karaoke';
import type { PitchFrame } from './pitchDetector';

export type ScoringResult = {
  score: number;
  breakdown: ScoreBreakdown;
  badge?: Badge;
  monotoneCapped: boolean;
  voiceFrameCount: number;
  totalWindowFrames: number;
};

export const CALIBRATION_DURATION_MS = 3000;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * clamp(p, 0, 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const weight = idx - lo;
  return sorted[lo] * (1 - weight) + sorted[hi] * weight;
}

function hzToCents(hz: number): number {
  return 1200 * Math.log2(hz / 440);
}

export function getVoiceThresholds(strictness: Strictness): {
  rmsMultiplier: number;
  clarityMin: number;
  absoluteRmsMin: number;
} {
  // Modo leniente (padrão) usa limiares mais altos para mitigar vazamento da caixa de som (seção 6.4)
  if (strictness === 'leniente') {
    return {
      rmsMultiplier: 3.8,
      clarityMin: 0.91,
      absoluteRmsMin: 0.012,
    };
  }
  // Modo normal segue os limiares base da seção 6.2
  return {
    rmsMultiplier: 3.0,
    clarityMin: 0.9,
    absoluteRmsMin: 0.008,
  };
}

export function isVoiceFrame(
  frame: PitchFrame,
  noiseFloor: number,
  strictness: Strictness,
): boolean {
  const { rmsMultiplier, clarityMin, absoluteRmsMin } = getVoiceThresholds(strictness);
  const rmsLimit = Math.max(noiseFloor * rmsMultiplier, absoluteRmsMin);
  return frame.hz !== null && frame.rms > rmsLimit && frame.clarity > clarityMin;
}

/**
 * Calcula o piso de ruído ambiente a partir dos frames coletados nos 3s iniciais.
 */
export function computeNoiseFloor(calibrationFrames: PitchFrame[]): number {
  if (calibrationFrames.length === 0) return 0.005;
  const rmsValues = calibrationFrames.map((f) => f.rms).sort((a, b) => a - b);
  // Percentil 60 captura bem o ruído de fundo constante (incluindo intro do vídeo na caixa)
  return Math.max(percentile(rmsValues, 0.6), 0.003);
}

/**
 * Seleciona o primeiro selo aplicável (seção 6.5).
 */
export function pickBadge(
  breakdown: ScoreBreakdown,
  score: number,
  durationSec: number,
): Badge | undefined {
  if (breakdown.stability > 0.85) return 'AFINADÍSSIMO';
  if (breakdown.range > 0.8) return 'FOLE DE GAITA';
  if (breakdown.presence > 0.9 && durationSec > 240) return 'MARATONISTA';
  if (breakdown.energy > 0.85) return 'ALMA DA FESTA';
  if (score < 60) return 'CORAGEM';
  return undefined;
}

/**
 * Calcula as 5 métricas e a nota final (0–100) conforme seção 6.3, 6.4 e 6.5.
 */
export function computePerformanceScore(params: {
  frames: PitchFrame[];
  noiseFloor: number;
  strictness: Strictness;
  durationSec: number;
}): ScoringResult {
  const { frames, noiseFloor, strictness, durationSec } = params;

  if (frames.length < 5) {
    const empty: ScoreBreakdown = {
      presence: 0,
      stability: 0,
      range: 0,
      consistency: 0,
      energy: 0,
    };
    return {
      score: 0,
      breakdown: empty,
      badge: 'CORAGEM',
      monotoneCapped: false,
      voiceFrameCount: 0,
      totalWindowFrames: frames.length,
    };
  }

  // Janela central de 85% dos frames pós-calibração (desconta intro/outro instrumentais)
  const startIdx = Math.floor(frames.length * 0.075);
  const endIdx = Math.max(startIdx + 1, Math.ceil(frames.length * 0.925));
  const windowFrames = frames.slice(startIdx, endIdx);

  const voiceFlags = windowFrames.map((f) => isVoiceFrame(f, noiseFloor, strictness));
  const voiceFrames: PitchFrame[] = [];
  for (let i = 0; i < windowFrames.length; i++) {
    if (voiceFlags[i]) {
      voiceFrames.push(windowFrames[i]);
    }
  }

  const totalWindowFrames = windowFrames.length;
  const voiceFrameCount = voiceFrames.length;

  // 1. Presença (30%): % de frames de voz dentro da janela de performance
  const presence = totalWindowFrames > 0 ? clamp(voiceFrameCount / totalWindowFrames, 0, 1) : 0;

  // Silêncio total ou quase nenhuma voz: nota proporcionalmente baixa (0 a ~15)
  if (voiceFrameCount < 8) {
    const silentBreakdown: ScoreBreakdown = {
      presence,
      stability: 0,
      range: 0,
      consistency: 0,
      energy: 0,
    };
    const score = voiceFrameCount === 0 ? 0 : clamp(Math.round(presence * 180), 1, 18);
    return {
      score,
      breakdown: silentBreakdown,
      badge: pickBadge(silentBreakdown, score, durationSec),
      monotoneCapped: false,
      voiceFrameCount,
      totalWindowFrames,
    };
  }

  // 2. Estabilidade (25%): fração dos frames de voz dentro de ±50 cents de um centro local estável por ≥150ms
  let stableCount = 0;
  let runStart = 0;
  let runCentsSum = hzToCents(voiceFrames[0].hz as number);
  let runFramesCount = 1;

  const flushRun = (start: number, endExclusive: number) => {
    const durationMs =
      voiceFrames[endExclusive - 1].timestampMs - voiceFrames[start].timestampMs;
    // Considera também frames consecutivos cujo intervalo cobre ≥150ms
    if (durationMs >= 150) {
      stableCount += endExclusive - start;
    }
  };

  for (let i = 1; i < voiceFrames.length; i++) {
    const prev = voiceFrames[i - 1];
    const curr = voiceFrames[i];
    const gapMs = curr.timestampMs - prev.timestampMs;
    const currCents = hzToCents(curr.hz as number);
    const localCenter = runCentsSum / runFramesCount;

    if (gapMs <= 90 && Math.abs(currCents - localCenter) <= 50) {
      runCentsSum += currCents;
      runFramesCount += 1;
    } else {
      flushRun(runStart, i);
      runStart = i;
      runCentsSum = currCents;
      runFramesCount = 1;
    }
  }
  flushRun(runStart, voiceFrames.length);

  const stability = clamp(stableCount / voiceFrameCount, 0, 1);

  // 3. Alcance (20%): span em semitons entre percentis 5 e 95 da distribuição de pitch (0 = 0, 12+ = 1)
  const pitchesSorted = voiceFrames
    .map((f) => f.hz as number)
    .sort((a, b) => a - b);
  const p5 = percentile(pitchesSorted, 0.05);
  const p95 = percentile(pitchesSorted, 0.95);
  const spanSemitones = p5 > 0 && p95 >= p5 ? 12 * Math.log2(p95 / p5) : 0;
  const range = clamp(spanSemitones / 12, 0, 1);

  // 4. Constância (15%): desvio padrão da taxa de frames de voz por janelas de 5s (menor desvio = melhor)
  const firstTs = windowFrames[0].timestampMs;
  const lastTs = windowFrames[windowFrames.length - 1].timestampMs;
  const bucketMs = 5000;
  const bucketCount = Math.max(1, Math.ceil((lastTs - firstTs + 1) / bucketMs));

  const bucketTotals = new Array<number>(bucketCount).fill(0);
  const bucketVoices = new Array<number>(bucketCount).fill(0);

  for (let i = 0; i < windowFrames.length; i++) {
    const bIdx = Math.min(
      bucketCount - 1,
      Math.floor((windowFrames[i].timestampMs - firstTs) / bucketMs),
    );
    bucketTotals[bIdx] += 1;
    if (voiceFlags[i]) {
      bucketVoices[bIdx] += 1;
    }
  }

  const rates: number[] = [];
  for (let b = 0; b < bucketCount; b++) {
    if (bucketTotals[b] > 0) {
      rates.push(bucketVoices[b] / bucketTotals[b]);
    }
  }

  let consistency = 0;
  if (rates.length === 1) {
    consistency = clamp(presence * 1.2, 0, 1);
  } else if (rates.length > 1) {
    const meanRate = rates.reduce((acc, r) => acc + r, 0) / rates.length;
    const variance =
      rates.reduce((acc, r) => acc + (r - meanRate) * (r - meanRate), 0) / rates.length;
    const stdDev = Math.sqrt(variance);
    // stdDev máximo prático ~0.45; pondera pela presença mínima para silêncio não ganhar constância alta
    const presenceGate = clamp(presence / 0.15, 0, 1);
    consistency = clamp(1 - stdDev / 0.45, 0, 1) * presenceGate;
  }

  // 5. Energia (10%): diferença entre percentis 90 e 20 do RMS, normalizada
  const rmsSorted = voiceFrames.map((f) => f.rms).sort((a, b) => a - b);
  const rmsP20 = percentile(rmsSorted, 0.2);
  const rmsP90 = percentile(rmsSorted, 0.9);
  const dynamicSpan = Math.max(0, rmsP90 - rmsP20);
  const normRef = Math.max(noiseFloor * 6, 0.08);
  const energy = clamp(dynamicSpan / normRef, 0, 1);

  const breakdown: ScoreBreakdown = {
    presence,
    stability,
    range,
    consistency,
    energy,
  };

  // Fórmula principal: raw = Σ(métrica × peso) -> 55 + 40 × raw (com bônus até 100 se raw > 0.92)
  // Se cantou muito pouco (presença < 20%), reduz suavemente para notas baixas em vez de dar 55+ de graça.
  const raw =
    presence * 0.3 +
    stability * 0.25 +
    range * 0.2 +
    consistency * 0.15 +
    energy * 0.1;

  const excellenceBonus = raw > 0.92 ? (raw - 0.92) * 62.5 : 0;
  const partyScore = 55 + 40 * raw + excellenceBonus;
  const activityFactor = presence < 0.2 ? 0.2 + 0.8 * (presence / 0.2) : 1;
  let score = clamp(Math.round(partyScore * activityFactor), 0, 100);

  // Antifraude — Monotonia (seção 6.4):
  // Se Alcance < 0.1 e Presença > 0.9 (ou gritando uma nota contínua), aplica teto de 70.
  let monotoneCapped = false;
  if (range < 0.1 && presence > 0.85) {
    score = Math.min(score, 70);
    monotoneCapped = true;
  }

  const badge = monotoneCapped ? undefined : pickBadge(breakdown, score, durationSec);

  return {
    score,
    breakdown,
    badge,
    monotoneCapped,
    voiceFrameCount,
    totalWindowFrames,
  };
}
