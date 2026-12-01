import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import catalogData from '../data/catalog.json';
import { useYouTubePlayer } from '../hooks/useYouTubePlayer';
import type { LiveMeterState } from '../hooks/useMicScoring';
import type { ScoringResult } from '../lib/audio/scoreEngine';
import { YT_PLAYER_STATE, type YTErrorCode, type YTPlayerStateValue } from '../lib/youtube/iframeApi';
import { formatDuration } from '../lib/youtube/parseUrl';
import type { CatalogEntry, Performance, QueueItem } from '../types/karaoke';
import { LiveMeter } from './LiveMeter';
import { ScoreRevealOverlay } from './ScoreRevealOverlay';

const CATALOG = catalogData as CatalogEntry[];

export type StageControlsHandle = {
  togglePlayPause: () => void;
  skipNext: () => void;
};

type StageViewProps = {
  currentItem: QueueItem | null;
  queue: QueueItem[];
  stageQueueOpen: boolean;
  onToggleStageQueue: () => void;
  onOpenQueueSearch: () => void;
  onOpenRanking: () => void;
  onQuickAddCatalog: (entry: CatalogEntry) => void;
  onRecordPerformance: (params: {
    item: QueueItem;
    score: number | null;
    breakdown: ScoringResult['breakdown'] | null;
    badge?: ScoringResult['badge'];
    status: Performance['status'];
  }) => Performance;
  onFinishCurrentAndAdvance: () => QueueItem | null;
  meter: LiveMeterState;
  onResetMicForTrack: () => void;
  onStartMicCapture: () => void;
  onPauseMicCapture: () => void;
  onFinalizeMicScore: (durationSec: number) => ScoringResult | null;
  controlsRef: React.MutableRefObject<StageControlsHandle | null>;
};

export function StageView({
  currentItem,
  queue,
  stageQueueOpen,
  onToggleStageQueue,
  onOpenQueueSearch,
  onOpenRanking,
  onQuickAddCatalog,
  onRecordPerformance,
  onFinishCurrentAndAdvance,
  meter,
  onResetMicForTrack,
  onStartMicCapture,
  onPauseMicCapture,
  onFinalizeMicScore,
  controlsRef,
}: StageViewProps) {
  const [revealPerf, setRevealPerf] = useState<Performance | null>(null);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    secondsLeft: number;
  } | null>(null);

  const handledItemIdRef = useRef<string | null>(null);
  const currentItemRef = useRef<QueueItem | null>(currentItem);
  currentItemRef.current = currentItem;

  // Próximos 3 da fila (excluindo o item que está no palco)
  const upcomingThree = useMemo(() => {
    if (!currentItem) return queue.slice(0, 3);
    return queue.filter((q) => q.id !== currentItem.id).slice(0, 3);
  }, [queue, currentItem]);

  // Reinicia estados por faixa quando muda o cantor/música no palco
  useEffect(() => {
    handledItemIdRef.current = null;
    setErrorBanner(null);
    onResetMicForTrack();
  }, [currentItem?.id, onResetMicForTrack]);

  const handleStateChange = useCallback(
    (state: YTPlayerStateValue) => {
      if (state === YT_PLAYER_STATE.PLAYING) {
        onStartMicCapture();
      } else if (
        state === YT_PLAYER_STATE.PAUSED ||
        state === YT_PLAYER_STATE.BUFFERING
      ) {
        onPauseMicCapture();
      }
    },
    [onStartMicCapture, onPauseMicCapture],
  );

  const playerDurationRef = useRef<() => { currentTime: number; duration: number }>(() => ({
    currentTime: 0,
    duration: 0,
  }));

  const handleEnded = useCallback(() => {
    const item = currentItemRef.current;
    if (!item || handledItemIdRef.current === item.id) return;
    handledItemIdRef.current = item.id;

    const { duration } = playerDurationRef.current();
    const effectiveDuration = duration || item.track.durationSec || 180;
    const result = onFinalizeMicScore(effectiveDuration);

    const perf = onRecordPerformance({
      item,
      score: result ? result.score : null,
      breakdown: result ? result.breakdown : null,
      badge: result?.badge,
      status: result ? 'scored' : 'no-mic',
    });

    setRevealPerf(perf);
  }, [onFinalizeMicScore, onRecordPerformance]);

  const handleError = useCallback(
    (_code: YTErrorCode, message: string) => {
      const item = currentItemRef.current;
      if (!item || handledItemIdRef.current === item.id) return;
      handledItemIdRef.current = item.id;

      onPauseMicCapture();
      onRecordPerformance({
        item,
        score: null,
        breakdown: null,
        status: 'unembeddable',
      });

      setErrorBanner({
        message,
        secondsLeft: 5,
      });
    },
    [onPauseMicCapture, onRecordPerformance],
  );

  const {
    containerRef,
    isPlaying,
    isPaused,
    isBuffering,
    currentTime,
    duration,
    togglePlayPause,
    play,
    getSnapshotTime,
  } = useYouTubePlayer({
    videoId: currentItem?.track.videoId ?? null,
    autoplay: true,
    onEnded: handleEnded,
    onError: handleError,
    onStateChange: handleStateChange,
  });

  playerDurationRef.current = getSnapshotTime;

  // Contagem regressiva de 5 segundos em caso de erro de vídeo não embutível
  useEffect(() => {
    if (!errorBanner) return;

    const tick = window.setInterval(() => {
      setErrorBanner((prev) =>
        prev ? { ...prev, secondsLeft: Math.max(0, prev.secondsLeft - 1) } : null,
      );
    }, 1000);

    const skipTimer = window.setTimeout(() => {
      setErrorBanner(null);
      onFinishCurrentAndAdvance();
    }, 5000);

    return () => {
      window.clearInterval(tick);
      window.clearTimeout(skipTimer);
    };
  }, [errorBanner !== null, onFinishCurrentAndAdvance]);

  const handleAdvanceAfterReveal = useCallback(() => {
    setRevealPerf(null);
    onFinishCurrentAndAdvance();
  }, [onFinishCurrentAndAdvance]);

  const handleSkipNow = useCallback(() => {
    if (revealPerf) {
      handleAdvanceAfterReveal();
      return;
    }
    setErrorBanner(null);
    onPauseMicCapture();
    onFinishCurrentAndAdvance();
  }, [revealPerf, handleAdvanceAfterReveal, onPauseMicCapture, onFinishCurrentAndAdvance]);

  // Expor controles para atalhos globais de teclado
  useEffect(() => {
    controlsRef.current = {
      togglePlayPause: () => {
        if (!revealPerf && currentItem) {
          togglePlayPause();
        }
      },
      skipNext: () => {
        if (currentItem || revealPerf) {
          handleSkipNow();
        }
      },
    };
    return () => {
      controlsRef.current = null;
    };
  }, [controlsRef, currentItem, revealPerf, togglePlayPause, handleSkipNow]);

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  if (!currentItem) {
    const quickPicks = CATALOG.slice(0, 4);
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center gap-8 overflow-hidden">
        <div className="max-w-3xl flex flex-col items-center gap-4">
          <span className="px-5 py-1.5 rounded-full bg-accent-purple/20 border border-accent-purple/40 text-accent-cyan font-semibold text-lg">
            Pronto para cantar
          </span>
          <h1 className="font-display text-5xl md:text-6xl text-white leading-tight">
            O palco está livre!
          </h1>
          <p className="text-2xl text-slate-300">
            Adicione músicas à fila para começar o show.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4">
          <button
            type="button"
            onClick={onOpenQueueSearch}
            className="min-h-[58px] px-9 rounded-2xl bg-gradient-to-r from-accent-purple to-fuchsia-600 hover:brightness-110 text-white font-display text-2xl shadow-xl shadow-accent-purple/30 transition-all"
          >
            + Escolher Músicas
          </button>
          <button
            type="button"
            onClick={onOpenRanking}
            className="min-h-[58px] px-7 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-xl transition-colors"
          >
            Ver Ranking
          </button>
        </div>

        {quickPicks.length > 0 && (
          <div className="w-full max-w-5xl mt-2">
            <p className="text-lg text-slate-400 mb-3 font-medium">
              Ou comece direto com um clássico do catálogo local:
            </p>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              {quickPicks.map((song) => (
                <button
                  key={song.videoId}
                  type="button"
                  onClick={() => onQuickAddCatalog(song)}
                  className="text-left p-4 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-accent-cyan/50 transition-all min-h-[88px] flex flex-col justify-between"
                >
                  <span className="font-bold text-lg text-white line-clamp-1">{song.title}</span>
                  <span className="text-lg text-accent-cyan line-clamp-1">{song.artist}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden relative">
      {/* Área principal 16:9 centralizada sem scroll */}
      <div className="flex-1 min-h-0 flex items-center justify-center relative">
        <div className="relative h-full max-w-full aspect-video max-h-full bg-black rounded-2xl overflow-hidden border border-white/15 shadow-2xl shadow-black/80">
          {/* Container do IFrame do YouTube */}
          <div ref={containerRef} className="w-full h-full" />

          {/* Overlay transparente para impedir clique direto no iframe atrapalhar controles/atalhos,
              com opção de dar play caso autoplay seja bloqueado pelo navegador */}
          {!isPlaying && !isBuffering && !errorBanner && !revealPerf && (
            <button
              type="button"
              onClick={play}
              className="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex flex-col items-center justify-center gap-4 group transition-opacity"
            >
              <span className="w-24 h-24 rounded-full bg-accent-purple group-hover:scale-105 transition-transform flex items-center justify-center shadow-2xl shadow-accent-purple/50">
                <svg className="w-11 h-11 text-white ml-1.5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </span>
              <span className="font-display text-3xl text-white">
                {isPaused ? 'Pausado — Clique ou aperte Espaço' : 'Iniciar música'}
              </span>
            </button>
          )}

          {/* Medidor de voz ao vivo (lado esquerdo) */}
          <div className="absolute left-5 top-1/2 -translate-y-1/2 z-20">
            <LiveMeter meter={meter} visible={isPlaying && !errorBanner && !revealPerf} />
          </div>

          {/* Overlay lateral direito (colapsável): próximos 3 da fila */}
          <div className="absolute right-4 top-4 z-20 flex flex-col items-end gap-2">
            <button
              type="button"
              onClick={onToggleStageQueue}
              className="min-h-[44px] px-4 rounded-xl bg-black/75 hover:bg-black/90 backdrop-blur-md border border-white/15 text-lg font-semibold text-white transition-colors"
            >
              {stageQueueOpen ? 'Ocultar fila ✕' : `Próximas (${upcomingThree.length})`}
            </button>

            {stageQueueOpen && (
              <div className="w-80 bg-black/80 backdrop-blur-md border border-white/15 rounded-2xl p-4 shadow-2xl">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-lg font-bold uppercase tracking-wider text-accent-cyan">
                    A seguir
                  </span>
                  <button
                    type="button"
                    onClick={onOpenQueueSearch}
                    className="text-lg font-semibold text-accent-purple hover:text-purple-300 min-h-[44px] px-2"
                  >
                    + Adicionar
                  </button>
                </div>

                {upcomingThree.length === 0 ? (
                  <p className="text-lg text-slate-300">
                    Nenhuma música na fila depois desta.
                  </p>
                ) : (
                  <ol className="flex flex-col gap-2.5">
                    {upcomingThree.map((item, idx) => (
                      <li
                        key={item.id}
                        className="p-2.5 rounded-xl bg-white/5 border border-white/10"
                      >
                        <div className="flex items-center gap-2 text-lg font-bold text-white truncate">
                          <span className="text-accent-cyan">{idx + 1}.</span>
                          <span className="truncate">{item.singer.name}</span>
                        </div>
                        <p className="text-lg text-slate-300 truncate">{item.track.title}</p>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </div>

          {/* Overlay de erro de vídeo não embutível (pula sozinho em 5s) */}
          {errorBanner && (
            <div className="absolute inset-0 z-30 bg-stage/95 backdrop-blur-md flex flex-col items-center justify-center p-8 text-center gap-5">
              <span className="px-5 py-1.5 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold text-xl">
                Vídeo indisponível no player
              </span>
              <h3 className="font-display text-3xl text-white max-w-2xl">
                {errorBanner.message}
              </h3>
              <p className="text-2xl text-accent-cyan font-semibold">
                Pulando para a próxima em {errorBanner.secondsLeft}s...
              </p>
              <button
                type="button"
                onClick={handleSkipNow}
                className="min-h-[50px] px-7 rounded-2xl bg-accent-purple hover:bg-purple-500 text-white font-bold text-xl"
              >
                Pular agora
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Overlay inferior: cantor atual + título + barra de progresso + controles próprios */}
      <div className="bg-black/65 backdrop-blur-md border border-white/15 rounded-2xl px-6 py-3.5 flex flex-col gap-2.5">
        <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-accent-purple to-accent-cyan transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3">
              <span className="px-3 py-0.5 rounded-lg bg-accent-purple/30 border border-accent-purple/50 text-accent-cyan font-bold text-lg uppercase shrink-0">
                No palco
              </span>
              <span className="font-display text-2xl md:text-3xl text-white truncate">
                {currentItem.singer.name}
              </span>
            </div>
            <p className="text-xl text-slate-200 truncate mt-0.5">
              {currentItem.track.title}
              {duration > 0 && (
                <span className="text-slate-400 ml-3 font-mono text-lg">
                  {formatDuration(currentTime)} / {formatDuration(duration)}
                </span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={togglePlayPause}
              className="min-h-[48px] px-6 rounded-xl bg-accent-purple hover:bg-purple-500 text-white font-bold text-lg transition-colors"
            >
              {isPlaying ? 'Pausar (Espaço)' : 'Tocar (Espaço)'}
            </button>
            <button
              type="button"
              onClick={handleSkipNow}
              className="min-h-[48px] px-5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-lg transition-colors"
            >
              Próxima (N)
            </button>
          </div>
        </div>
      </div>

      {/* Revelação animada da nota no fim da música */}
      <AnimatePresence>
        {revealPerf && (
          <ScoreRevealOverlay
            performance={revealPerf}
            hasNextInQueue={upcomingThree.length > 0}
            onAdvanceNow={handleAdvanceAfterReveal}
            onOpenRanking={() => {
              setRevealPerf(null);
              onFinishCurrentAndAdvance();
              onOpenRanking();
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
