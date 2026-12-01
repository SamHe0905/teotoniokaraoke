export type AppMode = 'stage' | 'queue' | 'ranking';

export type Singer = {
  id: string;
  name: string;
};

export type TrackSource = 'search' | 'url' | 'catalog';

export type Track = {
  videoId: string;
  title: string;
  channel?: string;
  durationSec?: number;
  source: TrackSource;
  thumbnailUrl?: string;
};

export type CatalogEntry = {
  videoId: string;
  title: string;
  artist: string;
  channel: string;
  durationSec?: number;
  tags: string[];
};

export type QueueItem = {
  id: string;
  singer: Singer;
  track: Track;
  addedAt: number;
};

export type ScoreBreakdown = {
  presence: number; // 0-1
  stability: number; // 0-1
  range: number; // 0-1
  consistency: number; // 0-1
  energy: number; // 0-1
};

export type Badge =
  | 'AFINADÍSSIMO'
  | 'FOLE DE GAITA'
  | 'MARATONISTA'
  | 'ALMA DA FESTA'
  | 'CORAGEM';

export type PerformanceStatus = 'scored' | 'no-mic' | 'unembeddable';

export type Performance = {
  id: string;
  singer: Singer;
  track: Track;
  score: number | null; // 0-100, null when no-mic or unembeddable
  breakdown: ScoreBreakdown | null;
  badge?: Badge;
  playedAt: number;
  status: PerformanceStatus;
};

export type Strictness = 'leniente' | 'normal';

export type Session = {
  id: string;
  startedAt: number;
  queue: QueueItem[];
  history: Performance[];
  strictness: Strictness;
};
