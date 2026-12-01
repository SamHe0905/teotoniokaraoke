import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import catalogData from '../data/catalog.json';
import { useYouTubePlayer } from '../hooks/useYouTubePlayer';
import type { LiveMeterState } from '../hooks/useMicScoring';
import type { ScoringResult } from '../lib/audio/scoreEngine';
import { YT_PLAYER_STATE, type YTErrorCode, type YTPlayerStateValue } from '../lib/youtube/iframeApi';
import { formatDuration, getYouTubeThumbnailUrl } from '../lib/youtube/parseUrl';
import type { CatalogEntry, Performance, QueueItem } from '../types/karaoke';
import { IntroVideoBackdrop } from './IntroVideoBackdrop';
import { LiveMeter } from './LiveMeter';
import { ScoreRevealOverlay } from './ScoreRevealOverlay';
import { SingerPromptModal } from './SingerPromptModal';

const CATALOG = catalogData as CatalogEntry[];

export type StageControlsHandle = {
  togglePlayPause: () => void;
  skipNext: () => void;
};

type StageViewProps = {
  currentItem: QueueItem | null;
  queue: QueueItem[];
  knownSingers: string[];
  stageQueueOpen: boolean;
  onToggleStageQueue: () => void;
  onOpenQueueSearch: () => void;
  onOpenRanking: () => void;
  onQuickAddCatalog: (singerName: string, entry: CatalogEntry) => void;
  onUpdateQueueSinger: (itemId: string, singerName: string) => void;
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
  knownSingers,
  stageQueueOpen,
  onToggleStageQueue,
  onOpenQueueSearch,
  onOpenRanking,
  onQuickAddCatalog,
  onUpdateQueueSinger,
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
  const [pendingQuickSong, setPendingQuickSong] = useState<CatalogEntry | null>(null);
  const [editingStageSinger, setEditingStageSinger] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    secondsLeft: number;
  } | null>(null);

  const handledItemIdRef = useRef<string | null>(null);
  const currentItemRef = useRef<QueueItem | null>(currentItem);
  currentItemRef.current = currentItem;

  const upcomingThree = useMemo(() => {
    if (!currentItem) return queue.slice(0, 3);
    return queue.filter((q) => q.id !== currentItem.id).slice(0, 3);
  }, [queue, currentItem]);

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
    trackKey: currentItem?.id ?? null,
    autoplay: false,
    onEnded: handleEnded,
    onError: handleError,
    onStateChange: handleStateChange,
  });

  playerDurationRef.current = getSnapshotTime;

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

  // TELA DE ABERTURA DO PALCO (fila vazia / antes do primeiro play)
  // Nota: sem z-index no wrapper para manter o mesmo stacking context do vídeo
  // e permitir que mix-blend-mode: screen no logo remova 100% do fundo preto sobre o vídeo.
  if (!currentItem) {
    const quickPicks = CATALOG.slice(0, 4);
    return (
      <>
        <IntroVideoBackdrop active={true} />

        <div className="relative flex-1 min-h-0 flex flex-col justify-between overflow-hidden py-4">
          {/* Bloco central de marca: logo neon + Confra 2026 + ações diretas */}
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-6">
            <img
              src="/brand/logo-full.webp"
              srcSet="/brand/logo-full.webp 1x, /brand/logo-full@2x.webp 2x"
              alt="Karaokê do Teotônio"
              width={1200}
              height={817}
              fetchPriority="high"
              className="brand-img w-full max-w-[min(60vw,520px)] h-auto select-none"
            />

            <p className="text-xl font-medium tracking-[0.28em] uppercase text-muted">
              Confra 2026
            </p>

            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <button
                type="button"
                onClick={onOpenQueueSearch}
                className="min-h-[56px] px-10 rounded-xl bg-white hover:bg-brand-cyan text-stage font-bold text-xl transition-all shadow-[0_0_28px_rgba(255,255,255,0.18)] hover:shadow-[0_0_32px_rgba(36,226,245,0.45)]"
              >
                Escolher músicas
              </button>
              <button
                type="button"
                onClick={onOpenRanking}
                className="min-h-[56px] px-8 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-white font-semibold text-xl transition-colors"
              >
                Ver ranking
              </button>
            </div>
          </div>

          {/* Faixa de início rápido com mini-capas no rodapé */}
          {quickPicks.length > 0 && (
            <div className="w-full pt-4 border-t border-white/[0.08]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-base uppercase tracking-[0.2em] text-muted font-semibold">
                  Começar direto do catálogo
                </span>
                <span className="text-base text-brand-cyan font-semibold hidden sm:inline tabular-nums">
                  {CATALOG.length} músicas prontas
                </span>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                {quickPicks.map((song) => (
                  <button
                    key={song.videoId}
                    type="button"
                    onClick={() => setPendingQuickSong(song)}
                    className="group text-left p-2.5 rounded-xl bg-[#0e0e18]/85 hover:bg-[#171726] border border-white/10 hover:border-brand-cyan/50 transition-all flex items-center gap-3.5"
                  >
                    <div className="relative w-20 aspect-video rounded-lg overflow-hidden bg-black shrink-0">
                      <img
                        src={getYouTubeThumbnailUrl(song.videoId)}
                        alt={song.title}
                        className="w-full h-full object-cover opacity-85 group-hover:opacity-100 group-hover:scale-105 transition-all"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="block font-bold text-lg text-white group-hover:text-brand-cyan transition-colors line-clamp-1">
                        {song.title}
                      </span>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <span className="text-base text-muted line-clamp-1">{song.artist}</span>
                        {song.durationSec && (
                          <span className="text-sm text-slate-400 tabular-nums shrink-0">
                            {formatDuration(song.durationSec)}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {pendingQuickSong && (
          <SingerPromptModal
            trackTitle={`${pendingQuickSong.title} — ${pendingQuickSong.artist}`}
            knownSingers={knownSingers}
            actionLabel="Subir ao palco"
            onConfirm={(name) => {
              const song = pendingQuickSong;
              setPendingQuickSong(null);
              onQuickAddCatalog(name, song);
            }}
            onCancel={() => setPendingQuickSong(null)}
          />
        )}
      </>
    );
  }

  return (
    <div className="relative z-10 flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Player 16:9 centralizado ocupando o máximo do palco */}
      <div className="flex-1 min-h-0 flex items-center justify-center relative">
        <div className="relative h-full max-w-full aspect-video max-h-full bg-black rounded-2xl overflow-hidden border border-white/10 shadow-2xl shadow-black/90">
          <div ref={containerRef} className="w-full h-full" />

          {!isPlaying && !isBuffering && !errorBanner && !revealPerf && (
            <div className="absolute inset-0 bg-[#07070d]/85 backdrop-blur-sm flex flex-col items-center justify-center p-8 text-center gap-5">
              <p className="text-base uppercase tracking-[0.26em] text-brand-cyan font-semibold">
                {isPaused ? 'Música pausada' : 'Pronto para subir ao palco'}
              </p>

              <div className="max-w-3xl">
                <h2 className="font-display text-4xl md:text-6xl text-white leading-tight">
                  {currentItem.singer.name}
                </h2>
                <p className="text-xl md:text-2xl text-slate-300 mt-2 line-clamp-2">
                  {currentItem.track.title}
                </p>
              </div>

              <button
                type="button"
                onClick={play}
                className="mt-2 min-h-[60px] px-10 rounded-2xl bg-white hover:bg-brand-cyan text-stage font-bold text-2xl transition-all flex items-center gap-3.5 shadow-[0_0_32px_rgba(255,255,255,0.2)] hover:shadow-[0_0_36px_rgba(36,226,245,0.45)]"
              >
                <svg className="w-7 h-7" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
                <span>{isPaused ? 'Continuar música' : 'Iniciar música'}</span>
              </button>

              <p className="text-base text-muted">
                Ou aperte <kbd className="px-2 py-0.5 rounded bg-white/10 font-mono text-slate-200">Espaço</kbd> quando estiver com o microfone
              </p>
            </div>
          )}

          {/* Medidor de voz ao vivo */}
          <div className="absolute left-5 top-1/2 -translate-y-1/2 z-20">
            <LiveMeter meter={meter} visible={isPlaying && !errorBanner && !revealPerf} />
          </div>

          {/* Fila lateral colapsável (próximos 3) — oculta durante revelação de nota */}
          {!revealPerf && (
            <div className="absolute right-4 top-4 z-20 flex flex-col items-end gap-2">
            <button
              type="button"
              onClick={onToggleStageQueue}
              className="min-h-[44px] px-4 rounded-xl bg-[#0a0a0f]/85 hover:bg-[#14141f] border border-white/15 text-lg font-semibold text-white transition-colors"
            >
              {stageQueueOpen ? 'Ocultar fila' : `A seguir (${upcomingThree.length})`}
            </button>

            {stageQueueOpen && (
              <div className="w-80 bg-[#0a0a0f]/90 border border-white/12 rounded-2xl p-4 shadow-2xl">
                <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/10">
                  <span className="text-base font-semibold uppercase tracking-[0.18em] text-brand-cyan">
                    A seguir
                  </span>
                  <button
                    type="button"
                    onClick={onOpenQueueSearch}
                    className="text-base font-semibold text-white hover:text-brand-magenta min-h-[44px] px-2 transition-colors"
                  >
                    + Adicionar
                  </button>
                </div>

                {upcomingThree.length === 0 ? (
                  <p className="text-lg text-muted">
                    Fila vazia após esta música.
                  </p>
                ) : (
                  <ol className="flex flex-col gap-2">
                    {upcomingThree.map((item, idx) => (
                      <li
                        key={item.id}
                        className="px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.07]"
                      >
                        <div className="flex items-baseline gap-2.5 text-lg font-bold text-white truncate">
                          <span className="font-mono text-brand-magenta tabular-nums">
                            0{idx + 1}
                          </span>
                          <span className="truncate">{item.singer.name}</span>
                        </div>
                        <p className="text-base text-muted truncate mt-0.5">{item.track.title}</p>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
            </div>
          )}

          {/* Aviso de erro de vídeo não embutível (pulo automático em 5s) */}
          {errorBanner && (
            <div className="absolute inset-0 z-30 bg-[#0a0a0f]/95 flex flex-col items-center justify-center p-8 text-center gap-4">
              <span className="text-lg font-semibold uppercase tracking-[0.2em] text-rose-400">
                Vídeo indisponível no player
              </span>
              <h3 className="font-display text-3xl text-white max-w-2xl">
                {errorBanner.message}
              </h3>
              <p className="text-2xl text-brand-cyan font-semibold tabular-nums">
                Pulando para a próxima em {errorBanner.secondsLeft}s
              </p>
              <button
                type="button"
                onClick={handleSkipNow}
                className="min-h-[48px] px-7 mt-2 rounded-xl bg-white hover:bg-brand-cyan text-stage font-bold text-xl transition-colors"
              >
                Pular agora
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Rodapé do Palco: cantor, música, progresso e controles */}
      <div className="bg-surface/90 border border-white/10 rounded-2xl px-6 py-3.5 flex flex-col gap-2.5">
        <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-brand-magenta to-brand-cyan transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3">
              <span className="w-2.5 h-2.5 rounded-full bg-brand-magenta shrink-0" />
              <span className="font-display text-2xl md:text-3xl text-white truncate">
                {currentItem.singer.name}
              </span>
              <button
                type="button"
                onClick={() => setEditingStageSinger(true)}
                className="min-h-[38px] px-3 rounded-lg bg-white/[0.06] hover:bg-brand-cyan/20 hover:text-brand-cyan text-muted text-sm font-semibold transition-colors shrink-0"
              >
                Trocar cantor
              </button>
            </div>
            <p className="text-lg text-slate-300 truncate mt-0.5 pl-5">
              {currentItem.track.title}
              {duration > 0 && (
                <span className="text-muted ml-3 font-mono tabular-nums">
                  {formatDuration(currentTime)} / {formatDuration(duration)}
                </span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={togglePlayPause}
              className="min-h-[46px] px-6 rounded-xl bg-white hover:bg-brand-cyan text-stage font-bold text-lg transition-colors"
            >
              {isPlaying ? 'Pausar' : 'Tocar'}
              <span className="ml-2 text-stage/60 font-mono text-base">Espaço</span>
            </button>
            <button
              type="button"
              onClick={handleSkipNow}
              className="min-h-[46px] px-5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-white font-semibold text-lg transition-colors"
            >
              Próxima
              <span className="ml-2 text-muted font-mono text-base">N</span>
            </button>
          </div>
        </div>
      </div>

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

      {editingStageSinger && (
        <SingerPromptModal
          trackTitle={currentItem.track.title}
          initialName={currentItem.singer.name}
          knownSingers={knownSingers}
          actionLabel="Salvar cantor"
          onConfirm={(name) => {
            onUpdateQueueSinger(currentItem.id, name);
            setEditingStageSinger(false);
          }}
          onCancel={() => setEditingStageSinger(false)}
        />
      )}
    </div>
  );
}
