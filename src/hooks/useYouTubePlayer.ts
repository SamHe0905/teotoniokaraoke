import { useCallback, useEffect, useRef, useState } from 'react';
import {
  describeYouTubeError,
  loadYouTubeIframeAPI,
  YT_PLAYER_STATE,
  type YTErrorCode,
  type YTPlayerInstance,
  type YTPlayerStateValue,
} from '../lib/youtube/iframeApi';

export type UseYouTubePlayerOptions = {
  videoId: string | null;
  /** Chave única do item na fila (garante reset mesmo se duas pessoas escolherem o mesmo vídeo seguido) */
  trackKey?: string | null;
  autoplay?: boolean;
  onEnded?: () => void;
  onError?: (code: YTErrorCode, message: string) => void;
  onStateChange?: (state: YTPlayerStateValue) => void;
};

export type UseYouTubePlayerResult = {
  containerRef: React.RefObject<HTMLDivElement>;
  isReady: boolean;
  isPlaying: boolean;
  isPaused: boolean;
  isBuffering: boolean;
  playerState: YTPlayerStateValue;
  currentTime: number;
  duration: number;
  error: { code: YTErrorCode; message: string } | null;
  play: () => void;
  pause: () => void;
  togglePlayPause: () => void;
  getSnapshotTime: () => { currentTime: number; duration: number };
};

export function useYouTubePlayer({
  videoId,
  trackKey = videoId,
  autoplay = false,
  onEnded,
  onError,
  onStateChange,
}: UseYouTubePlayerOptions): UseYouTubePlayerResult {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const mountedRef = useRef(true);
  const isReadyRef = useRef(false);
  const loadedTrackKeyRef = useRef<string | null>(null);
  const pendingPlayRef = useRef(false);
  const pendingVideoRef = useRef<{ videoId: string; trackKey: string | null; autoplay: boolean } | null>(null);

  const onEndedRef = useRef(onEnded);
  const onErrorRef = useRef(onError);
  const onStateChangeRef = useRef(onStateChange);

  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    onStateChangeRef.current = onStateChange;
  }, [onStateChange]);

  const [isReady, setIsReady] = useState(false);
  const [playerState, setPlayerState] = useState<YTPlayerStateValue>(YT_PLAYER_STATE.UNSTARTED);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<{ code: YTErrorCode; message: string } | null>(null);

  // Controla vida útil real do player (independente de trocas de videoId/trackKey)
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      isReadyRef.current = false;
      pendingPlayRef.current = false;
      pendingVideoRef.current = null;
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
      loadedTrackKeyRef.current = null;
    };
  }, []);

  // Criar o player uma vez e apenas trocar o vídeo (cue/load) quando mudar a música
  useEffect(() => {
    if (!videoId) {
      pendingPlayRef.current = false;
      pendingVideoRef.current = null;
      if (playerRef.current && isReadyRef.current) {
        try {
          playerRef.current.stopVideo();
        } catch {
          // ignore
        }
      }
      loadedTrackKeyRef.current = null;
      setPlayerState(YT_PLAYER_STATE.UNSTARTED);
      setCurrentTime(0);
      setDuration(0);
      setError(null);
      return;
    }

    let effectActive = true;

    const initOrLoad = async () => {
      try {
        const YT = await loadYouTubeIframeAPI();
        if (!effectActive || !mountedRef.current) return;

        // Player já existe: apenas troca o vídeo sem recriar o iframe
        if (playerRef.current) {
          if (loadedTrackKeyRef.current === trackKey) return;

          setError(null);
          setCurrentTime(0);
          setDuration(0);
          pendingPlayRef.current = false;

          if (!isReadyRef.current) {
            pendingVideoRef.current = { videoId, trackKey, autoplay };
            return;
          }

          loadedTrackKeyRef.current = trackKey;
          try {
            if (autoplay) {
              playerRef.current.loadVideoById(videoId);
            } else {
              setPlayerState(YT_PLAYER_STATE.CUED);
              playerRef.current.cueVideoById(videoId);
            }
          } catch {
            // ignore
          }
          return;
        }

        if (!containerRef.current) return;

        // Elemento dedicado dentro do container para o YT.Player substituir por <iframe>
        const mountEl = document.createElement('div');
        mountEl.className = 'w-full h-full';
        containerRef.current.innerHTML = '';
        containerRef.current.appendChild(mountEl);

        loadedTrackKeyRef.current = trackKey;
        isReadyRef.current = false;
        setError(null);
        setPlayerState(YT_PLAYER_STATE.UNSTARTED);

        playerRef.current = new YT.Player(mountEl, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: autoplay ? 1 : 0,
            controls: 0,
            disablekb: 1,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            iv_load_policy: 3,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (!mountedRef.current) return;
              isReadyRef.current = true;
              setIsReady(true);

              // Se uma troca de faixa aconteceu enquanto o iframe inicializava, aplica agora
              const pendingVid = pendingVideoRef.current;
              if (pendingVid) {
                pendingVideoRef.current = null;
                loadedTrackKeyRef.current = pendingVid.trackKey;
                try {
                  if (pendingVid.autoplay) {
                    event.target.loadVideoById(pendingVid.videoId);
                  } else {
                    setPlayerState(YT_PLAYER_STATE.CUED);
                    event.target.cueVideoById(pendingVid.videoId);
                  }
                } catch {
                  // ignore
                }
              }

              const d = event.target.getDuration();
              if (Number.isFinite(d) && d > 0) setDuration(d);

              // Só inicia automaticamente se autoplay=true ou se o usuário já clicou em "Iniciar música"
              if (autoplay || pendingPlayRef.current) {
                pendingPlayRef.current = false;
                try {
                  event.target.playVideo();
                } catch {
                  // ignore
                }
              }
            },
            onStateChange: (event) => {
              if (!mountedRef.current) return;
              const state = event.data;
              setPlayerState(state);
              onStateChangeRef.current?.(state);

              const d = event.target.getDuration();
              if (Number.isFinite(d) && d > 0) setDuration(d);

              if (state === YT_PLAYER_STATE.ENDED) {
                onEndedRef.current?.();
              }
            },
            onError: (event) => {
              if (!mountedRef.current) return;
              const code = event.data;
              const message = describeYouTubeError(code);
              setError({ code, message });
              setPlayerState(YT_PLAYER_STATE.UNSTARTED);
              onErrorRef.current?.(code, message);
            },
          },
        });
      } catch (err) {
        if (!mountedRef.current) return;
        const message =
          err instanceof Error ? err.message : 'Não foi possível carregar o player do YouTube.';
        setError({ code: -1, message });
        onErrorRef.current?.(-1, message);
      }
    };

    void initOrLoad();

    return () => {
      effectActive = false;
    };
  }, [videoId, trackKey, autoplay]);

  // Atualizar progresso enquanto toca
  useEffect(() => {
    if (playerState !== YT_PLAYER_STATE.PLAYING) return;
    const interval = window.setInterval(() => {
      const player = playerRef.current;
      if (!player || !isReadyRef.current) return;
      try {
        const t = player.getCurrentTime();
        const d = player.getDuration();
        if (Number.isFinite(t)) setCurrentTime(t);
        if (Number.isFinite(d) && d > 0) setDuration(d);
      } catch {
        // ignore
      }
    }, 500);

    return () => window.clearInterval(interval);
  }, [playerState]);

  const play = useCallback(() => {
    const player = playerRef.current;
    if (!player || !isReadyRef.current) {
      pendingPlayRef.current = true;
      return;
    }
    try {
      player.playVideo();
      // Rede de segurança: se o player já estava em PLAYING sem re-emitir evento, sincroniza estado
      window.setTimeout(() => {
        if (!mountedRef.current || !playerRef.current || !isReadyRef.current) return;
        try {
          const s = playerRef.current.getPlayerState();
          if (s === YT_PLAYER_STATE.PLAYING) {
            setPlayerState(YT_PLAYER_STATE.PLAYING);
            onStateChangeRef.current?.(YT_PLAYER_STATE.PLAYING);
          }
        } catch {
          // ignore
        }
      }, 250);
    } catch {
      // ignore
    }
  }, []);

  const pause = useCallback(() => {
    pendingPlayRef.current = false;
    if (!playerRef.current || !isReadyRef.current) return;
    try {
      playerRef.current.pauseVideo();
    } catch {
      // ignore
    }
  }, []);

  const togglePlayPause = useCallback(() => {
    const player = playerRef.current;
    if (!player || !isReadyRef.current) {
      pendingPlayRef.current = true;
      return;
    }
    try {
      const state = player.getPlayerState();
      if (state === YT_PLAYER_STATE.PLAYING) {
        player.pauseVideo();
      } else {
        play();
      }
    } catch {
      // ignore
    }
  }, [play]);

  const getSnapshotTime = useCallback(() => {
    const player = playerRef.current;
    if (!player || !isReadyRef.current) return { currentTime: 0, duration: 0 };
    try {
      return {
        currentTime: player.getCurrentTime() || 0,
        duration: player.getDuration() || 0,
      };
    } catch {
      return { currentTime: 0, duration: 0 };
    }
  }, []);

  return {
    containerRef,
    isReady,
    isPlaying: playerState === YT_PLAYER_STATE.PLAYING,
    isPaused: playerState === YT_PLAYER_STATE.PAUSED,
    isBuffering: playerState === YT_PLAYER_STATE.BUFFERING,
    playerState,
    currentTime,
    duration,
    error,
    play,
    pause,
    togglePlayPause,
    getSnapshotTime,
  };
}
