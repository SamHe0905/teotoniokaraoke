export const YT_PLAYER_STATE = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const;

export type YTPlayerStateValue = (typeof YT_PLAYER_STATE)[keyof typeof YT_PLAYER_STATE];

export type YTErrorCode = 2 | 5 | 100 | 101 | 150 | number;

export interface YTPlayerVars {
  autoplay?: 0 | 1;
  controls?: 0 | 1;
  disablekb?: 0 | 1;
  modestbranding?: 0 | 1;
  rel?: 0 | 1;
  playsinline?: 0 | 1;
  iv_load_policy?: 1 | 3;
  origin?: string;
}

export interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  getPlayerState: () => YTPlayerStateValue;
  getCurrentTime: () => number;
  getDuration: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  destroy: () => void;
}

export interface YTPlayerConstructorOptions {
  videoId?: string;
  width?: string | number;
  height?: string | number;
  playerVars?: YTPlayerVars;
  events?: {
    onReady?: (event: { target: YTPlayerInstance }) => void;
    onStateChange?: (event: { target: YTPlayerInstance; data: YTPlayerStateValue }) => void;
    onError?: (event: { target: YTPlayerInstance; data: YTErrorCode }) => void;
  };
}

export interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: YTPlayerConstructorOptions,
  ) => YTPlayerInstance;
  PlayerState: typeof YT_PLAYER_STATE;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTNamespace> | null = null;

/**
 * Carrega a YouTube IFrame Player API uma única vez no documento.
 */
export function loadYouTubeIframeAPI(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube IFrame API só pode ser carregada no navegador.'));
  }

  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }

  if (apiPromise) {
    return apiPromise;
  }

  apiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );

    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        apiPromise = null;
        reject(new Error('YT.Player indisponível após carregar iframe_api.'));
      }
    };

    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        apiPromise = null;
        reject(new Error('Falha ao carregar o script do YouTube IFrame API.'));
      };
      document.head.appendChild(script);
    }
  });

  return apiPromise;
}

export function describeYouTubeError(code: YTErrorCode): string {
  switch (code) {
    case 2:
      return 'Link ou ID de vídeo inválido.';
    case 5:
      return 'Erro no player HTML5 para este vídeo.';
    case 100:
      return 'Vídeo não encontrado ou privado.';
    case 101:
    case 150:
      return 'Vídeo bloqueado para reprodução embutida pelo dono do canal.';
    default:
      return `Erro ao reproduzir vídeo (código ${code}).`;
  }
}
