import { create } from 'zustand';
import type {
  AppMode,
  Badge,
  Performance,
  PerformanceStatus,
  QueueItem,
  ScoreBreakdown,
  Session,
  Strictness,
  Track,
} from '../types/karaoke';

const STORAGE_KEY = 'confra_karaoke_session_v1';

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function createFreshSession(): Session {
  return {
    id: createId('sess'),
    startedAt: Date.now(),
    queue: [],
    history: [],
    strictness: 'leniente',
  };
}

function loadSavedSession(): Session | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Session>;
    if (!parsed || typeof parsed.id !== 'string' || !Array.isArray(parsed.queue) || !Array.isArray(parsed.history)) {
      return null;
    }
    return {
      id: parsed.id,
      startedAt: typeof parsed.startedAt === 'number' ? parsed.startedAt : Date.now(),
      queue: parsed.queue,
      history: parsed.history,
      strictness: parsed.strictness === 'normal' ? 'normal' : 'leniente',
    };
  } catch {
    return null;
  }
}

function saveSession(session: Session): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // localStorage indisponível ou cheio — não travar o app
  }
}

function clearSavedSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

function hasSessionContent(session: Session): boolean {
  return session.queue.length > 0 || session.history.length > 0;
}

const initialSaved = loadSavedSession();
const hasRecoverable = initialSaved !== null && hasSessionContent(initialSaved);

interface KaraokeState {
  mode: AppMode;
  session: Session;
  /** Item atualmente no palco (primeiro da fila ativa ou sendo tocado) */
  currentItem: QueueItem | null;
  /** Flag para exibir o modal "Retomar sessão de hoje?" no boot */
  pendingResumeSession: Session | null;
  /** Último nome de cantor digitado para agilizar adições */
  lastSingerName: string;
  /** Sidebar da fila no Palco */
  stageQueueOpen: boolean;

  setMode: (mode: AppMode) => void;
  setLastSingerName: (name: string) => void;
  toggleStageQueue: () => void;
  setStrictness: (strictness: Strictness) => void;

  resumeSavedSession: () => void;
  discardSavedSession: () => void;

  addToQueue: (singerName: string, track: Track) => QueueItem;
  removeFromQueue: (itemId: string) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  updateQueueItemSinger: (itemId: string, singerName: string) => void;
  updatePerformanceSinger: (performanceId: string, singerName: string) => void;
  playQueueItemNow: (itemId: string) => void;
  startNextFromQueue: () => QueueItem | null;

  recordPerformance: (params: {
    item: QueueItem;
    score: number | null;
    breakdown: ScoreBreakdown | null;
    badge?: Badge;
    status: PerformanceStatus;
  }) => Performance;

  finishCurrentAndAdvance: () => QueueItem | null;
  endSession: () => void;
}

export const useKaraokeStore = create<KaraokeState>((set, get) => ({
  mode: 'stage',
  session: hasRecoverable ? initialSaved : createFreshSession(),
  currentItem: hasRecoverable && initialSaved.queue.length > 0 ? initialSaved.queue[0] : null,
  pendingResumeSession: hasRecoverable ? initialSaved : null,
  lastSingerName: '',
  stageQueueOpen: true,

  setMode: (mode) => set({ mode }),

  setLastSingerName: (lastSingerName) => set({ lastSingerName }),

  toggleStageQueue: () => set((state) => ({ stageQueueOpen: !state.stageQueueOpen })),

  setStrictness: (strictness) =>
    set((state) => {
      const updated: Session = { ...state.session, strictness };
      saveSession(updated);
      return { session: updated };
    }),

  resumeSavedSession: () => {
    const saved = get().pendingResumeSession;
    if (!saved) return;
    set({
      session: saved,
      currentItem: saved.queue[0] ?? null,
      pendingResumeSession: null,
    });
  },

  discardSavedSession: () => {
    clearSavedSession();
    const fresh = createFreshSession();
    saveSession(fresh);
    set({
      session: fresh,
      currentItem: null,
      pendingResumeSession: null,
    });
  },

  addToQueue: (singerName, track) => {
    const cleanName = singerName.trim() || 'Convidado';
    const item: QueueItem = {
      id: createId('q'),
      singer: {
        id: createId('s'),
        name: cleanName,
      },
      track,
      addedAt: Date.now(),
    };

    set((state) => {
      const nextQueue = [...state.session.queue, item];
      const updated: Session = { ...state.session, queue: nextQueue };
      saveSession(updated);
      const nextCurrent = state.currentItem ?? item;
      return {
        session: updated,
        currentItem: nextCurrent,
        lastSingerName: cleanName,
        pendingResumeSession: null,
      };
    });

    return item;
  },

  removeFromQueue: (itemId) => {
    set((state) => {
      const nextQueue = state.session.queue.filter((q) => q.id !== itemId);
      const updated: Session = { ...state.session, queue: nextQueue };
      saveSession(updated);
      const nextCurrent =
        state.currentItem?.id === itemId ? (nextQueue[0] ?? null) : state.currentItem;
      return {
        session: updated,
        currentItem: nextCurrent,
      };
    });
  },

  reorderQueue: (fromIndex, toIndex) => {
    set((state) => {
      const list = [...state.session.queue];
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= list.length ||
        toIndex >= list.length ||
        fromIndex === toIndex
      ) {
        return state;
      }
      const [moved] = list.splice(fromIndex, 1);
      list.splice(toIndex, 0, moved);
      const updated: Session = { ...state.session, queue: list };
      saveSession(updated);
      return { session: updated };
    });
  },

  updateQueueItemSinger: (itemId, singerName) => {
    const cleanName = singerName.trim();
    if (!cleanName) return;
    set((state) => {
      const nextQueue = state.session.queue.map((q) =>
        q.id === itemId ? { ...q, singer: { ...q.singer, name: cleanName } } : q,
      );
      const nextCurrent =
        state.currentItem?.id === itemId
          ? { ...state.currentItem, singer: { ...state.currentItem.singer, name: cleanName } }
          : state.currentItem;
      const updated: Session = { ...state.session, queue: nextQueue };
      saveSession(updated);
      return { session: updated, currentItem: nextCurrent, lastSingerName: cleanName };
    });
  },

  updatePerformanceSinger: (performanceId, singerName) => {
    const cleanName = singerName.trim();
    if (!cleanName) return;
    set((state) => {
      const nextHistory = state.session.history.map((p) =>
        p.id === performanceId ? { ...p, singer: { ...p.singer, name: cleanName } } : p,
      );
      const updated: Session = { ...state.session, history: nextHistory };
      saveSession(updated);
      return { session: updated };
    });
  },

  playQueueItemNow: (itemId) => {
    set((state) => {
      const index = state.session.queue.findIndex((q) => q.id === itemId);
      if (index === -1) return state;
      const list = [...state.session.queue];
      const [selected] = list.splice(index, 1);
      list.unshift(selected);
      const updated: Session = { ...state.session, queue: list };
      saveSession(updated);
      return {
        session: updated,
        currentItem: selected,
        mode: 'stage',
      };
    });
  },

  startNextFromQueue: () => {
    const state = get();
    const next = state.session.queue[0] ?? null;
    set({ currentItem: next });
    return next;
  },

  recordPerformance: ({ item, score, breakdown, badge, status }) => {
    const perf: Performance = {
      id: createId('perf'),
      singer: item.singer,
      track: item.track,
      score,
      breakdown,
      badge,
      playedAt: Date.now(),
      status,
    };

    set((state) => {
      const updated: Session = {
        ...state.session,
        history: [...state.session.history, perf],
      };
      saveSession(updated);
      return { session: updated };
    });

    return perf;
  },

  finishCurrentAndAdvance: () => {
    const state = get();
    const activeId = state.currentItem?.id;
    const nextQueue = activeId
      ? state.session.queue.filter((q) => q.id !== activeId)
      : state.session.queue.slice(1);
    const nextItem = nextQueue[0] ?? null;
    const updated: Session = { ...state.session, queue: nextQueue };
    saveSession(updated);
    set({
      session: updated,
      currentItem: nextItem,
    });
    return nextItem;
  },

  endSession: () => {
    clearSavedSession();
    const fresh = createFreshSession();
    saveSession(fresh);
    set({
      session: fresh,
      currentItem: null,
      pendingResumeSession: null,
      mode: 'stage',
    });
  },
}));
