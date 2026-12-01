import { useCallback, useMemo, useRef } from 'react';
import { QueueSearchView } from './components/QueueSearchView';
import { RankingView } from './components/RankingView';
import { ResumeSessionModal } from './components/ResumeSessionModal';
import { StageView, type StageControlsHandle } from './components/StageView';
import { TopNav } from './components/TopNav';
import { useFullscreen } from './hooks/useFullscreen';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useMicScoring } from './hooks/useMicScoring';
import { getYouTubeThumbnailUrl } from './lib/youtube/parseUrl';
import { useKaraokeStore } from './store/useKaraokeStore';
import type { CatalogEntry } from './types/karaoke';

export default function App() {
  const mode = useKaraokeStore((s) => s.mode);
  const session = useKaraokeStore((s) => s.session);
  const currentItem = useKaraokeStore((s) => s.currentItem);
  const pendingResumeSession = useKaraokeStore((s) => s.pendingResumeSession);
  const lastSingerName = useKaraokeStore((s) => s.lastSingerName);
  const stageQueueOpen = useKaraokeStore((s) => s.stageQueueOpen);

  const setMode = useKaraokeStore((s) => s.setMode);
  const setLastSingerName = useKaraokeStore((s) => s.setLastSingerName);
  const toggleStageQueue = useKaraokeStore((s) => s.toggleStageQueue);
  const setStrictness = useKaraokeStore((s) => s.setStrictness);
  const resumeSavedSession = useKaraokeStore((s) => s.resumeSavedSession);
  const discardSavedSession = useKaraokeStore((s) => s.discardSavedSession);
  const addToQueue = useKaraokeStore((s) => s.addToQueue);
  const removeFromQueue = useKaraokeStore((s) => s.removeFromQueue);
  const reorderQueue = useKaraokeStore((s) => s.reorderQueue);
  const updateQueueItemSinger = useKaraokeStore((s) => s.updateQueueItemSinger);
  const updatePerformanceSinger = useKaraokeStore((s) => s.updatePerformanceSinger);
  const playQueueItemNow = useKaraokeStore((s) => s.playQueueItemNow);
  const recordPerformance = useKaraokeStore((s) => s.recordPerformance);
  const finishCurrentAndAdvance = useKaraokeStore((s) => s.finishCurrentAndAdvance);
  const endSession = useKaraokeStore((s) => s.endSession);

  const { isFullscreen, toggleFullscreen, exitFullscreen } = useFullscreen();
  const stageControlsRef = useRef<StageControlsHandle | null>(null);

  const {
    meter,
    ensureMicReady,
    resetTrackSession,
    startOrResumeCapture,
    pauseCapture,
    finalizeScore,
  } = useMicScoring(session.strictness);

  const handleToggleStrictness = useCallback(() => {
    setStrictness(session.strictness === 'leniente' ? 'normal' : 'leniente');
  }, [session.strictness, setStrictness]);

  const knownSingers = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of [...session.queue, ...session.history]) {
      const clean = item.singer.name.trim();
      if (!clean || clean.toLowerCase() === 'convidado') continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) seen.set(key, clean);
    }
    return [...seen.values()].slice(0, 10);
  }, [session.queue, session.history]);

  const handleQuickAddCatalog = useCallback(
    (singerName: string, entry: CatalogEntry) => {
      addToQueue(singerName, {
        videoId: entry.videoId,
        title: `${entry.title} — ${entry.artist}`,
        channel: entry.channel,
        durationSec: entry.durationSec,
        source: 'catalog',
        thumbnailUrl: getYouTubeThumbnailUrl(entry.videoId),
      });
      setMode('stage');
    },
    [addToQueue, setMode],
  );

  const shortcuts = useMemo(
    () => ({
      onTogglePlayPause: () => {
        if (mode === 'stage') {
          stageControlsRef.current?.togglePlayPause();
        }
      },
      onNextTrack: () => {
        if (mode === 'stage') {
          stageControlsRef.current?.skipNext();
        }
      },
      onToggleFullscreen: () => {
        void toggleFullscreen();
      },
      onExitFullscreen: () => {
        void exitFullscreen();
      },
      onOpenRanking: () => {
        setMode(mode === 'ranking' ? 'stage' : 'ranking');
      },
    }),
    [mode, toggleFullscreen, exitFullscreen, setMode],
  );

  useKeyboardShortcuts(shortcuts);

  // Na tela Palco: altura travada em 100vh sem scroll e margem de segurança de 5% para TV
  const isStage = mode === 'stage';
  const isStageOpening = isStage && currentItem === null;

  return (
    <div
      className={`w-full flex flex-col px-[5vw] py-[3.5vh] ${
        isStage ? 'h-screen overflow-hidden' : 'min-h-screen'
      }`}
    >
      <TopNav
        mode={mode}
        onSelectMode={setMode}
        queueCount={session.queue.length}
        historyCount={session.history.length}
        micStatus={meter.micStatus}
        onRequestMic={() => {
          void ensureMicReady();
        }}
        isFullscreen={isFullscreen}
        onToggleFullscreen={() => {
          void toggleFullscreen();
        }}
        strictness={session.strictness}
        onToggleStrictness={handleToggleStrictness}
        hideHeaderLogo={isStageOpening}
        compact={isStage}
      />

      <main className={`flex-1 flex flex-col ${isStage ? 'min-h-0 overflow-hidden mt-2' : 'mt-4'}`}>
        {mode === 'stage' && (
          <StageView
            currentItem={currentItem}
            queue={session.queue}
            knownSingers={knownSingers}
            stageQueueOpen={stageQueueOpen}
            onToggleStageQueue={toggleStageQueue}
            onOpenQueueSearch={() => setMode('queue')}
            onOpenRanking={() => setMode('ranking')}
            onQuickAddCatalog={handleQuickAddCatalog}
            onUpdateQueueSinger={updateQueueItemSinger}
            onRecordPerformance={recordPerformance}
            onFinishCurrentAndAdvance={finishCurrentAndAdvance}
            meter={meter}
            onResetMicForTrack={resetTrackSession}
            onStartMicCapture={() => {
              void startOrResumeCapture();
            }}
            onPauseMicCapture={pauseCapture}
            onFinalizeMicScore={finalizeScore}
            controlsRef={stageControlsRef}
          />
        )}

        {mode === 'queue' && (
          <QueueSearchView
            queue={session.queue}
            currentItemId={currentItem?.id ?? null}
            lastSingerName={lastSingerName}
            knownSingers={knownSingers}
            onChangeSingerName={setLastSingerName}
            onAddToQueue={addToQueue}
            onUpdateQueueSinger={updateQueueItemSinger}
            onRemoveFromQueue={removeFromQueue}
            onReorderQueue={reorderQueue}
            onPlayNow={playQueueItemNow}
            onGoToStage={() => setMode('stage')}
          />
        )}

        {mode === 'ranking' && (
          <RankingView
            session={session}
            knownSingers={knownSingers}
            onUpdatePerformanceSinger={updatePerformanceSinger}
            onEndSession={endSession}
            onBackToStage={() => setMode('stage')}
          />
        )}
      </main>

      {pendingResumeSession && (
        <ResumeSessionModal
          session={pendingResumeSession}
          onResume={resumeSavedSession}
          onStartFresh={discardSavedSession}
        />
      )}
    </div>
  );
}
