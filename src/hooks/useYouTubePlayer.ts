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
  const loadedTrackKeyRef = useRef<string | null>(null);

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

  // Criar player uma vez quando o container estiver montado e tivermos o primeiro videoId
  useEffect(() => {
    if (!videoId) {
      if (playerRef.current) {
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

    let cancelled = false;

    const initOrLoad = async () => {
      try {
        const YT = await loadYouTubeIframeAPI();
        if (cancelled) return;

        // Se o player já existe, troca/prepara o vídeo sem disparar play sozinho quando autoplay=false
        if (playerRef.current && loadedTrackKeyRef.current !== trackKey) {
          setError(null);
          setCurrentTime(0);
          setDuration(0);
          loadedTrackKeyRef.current = trackKey;
          if (autoplay) {
            playerRef.current.loadVideoById(videoId);
          } else {
            setPlayerState(YT_PLAYER_STATE.CUED);
            playerRef.current.cueVideoById(videoId);
          }
          return;
        }

        if (playerRef.current || !containerRef.current) {
          return;
        }

        // Cria um elemento interno dedicado para o YT.Player substituir pelo <iframe>
        // mantendo containerRef limpo e estável para o React
        const mountEl = document.createElement('div');
        mountEl.className = 'w-full h-full';
        containerRef.current.innerHTML = '';
        containerRef.current.appendChild(mountEl);

        loadedTrackKeyRef.current = trackKey;
        setError(null);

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
              if (cancelled) return;
              setIsReady(true);
              const d = event.target.getDuration();
              if (Number.isFinite(d) && d > 0) setDuration(d);
              if (autoplay) {
                try {
                  event.target.playVideo();
                } catch {
                  // navegador pode exigir interação do usuário
                }
              }
            },
            onStateChange: (event) => {
              if (cancelled) return;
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
              if (cancelled) return;
              const code = event.data;
              const message = describeYouTubeError(code);
              setError({ code, message });
              setPlayerState(YT_PLAYER_STATE.UNSTARTED);
              onErrorRef.current?.(code, message);
            },
          },
        });
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : 'Não foi possível carregar o player do YouTube.';
        setError({ code: -1, message });
        onErrorRef.current?.(-1, message);
      }
    };

    void initOrLoad();

    return () => {
      cancelled = true;
    };
  }, [videoId, trackKey, autoplay]);

  // Destruir o player ao desmontar o componente
  useEffect(() => {
    return () => {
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

  // Atualizar progresso enquanto toca
  useEffect(() => {
    if (playerState !== YT_PLAYER_STATE.PLAYING) return;
    const interval = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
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
    try {
      playerRef.current?.playVideo();
    } catch {
      // ignore
    }
  }, []);

  const pause = useCallback(() => {
    try {
      playerRef.current?.pauseVideo();
    } catch {
      // ignore
    }
  }, []);

  const togglePlayPause = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    try {
      const state = player.getPlayerState();
      if (state === YT_PLAYER_STATE.PLAYING) {
        player.pauseVideo();
      } else {
        player.playVideo();
      }
    } catch {
      // ignore
    }
  }, []);

  const getSnapshotTime = useCallback(() => {
    const player = playerRef.current;
    if (!player) return { currentTime: 0, duration: 0 };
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
