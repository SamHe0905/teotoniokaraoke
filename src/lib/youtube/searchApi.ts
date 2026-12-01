import type { Track } from '../../types/karaoke';
import { getYouTubeThumbnailUrl } from './parseUrl';

const CACHE_PREFIX = 'confra_karaoke_yt_search_v1:';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

type CachedSearch = {
  cachedAt: number;
  items: Track[];
};

type SearchListResponse = {
  items?: Array<{
    id?: { videoId?: string };
    snippet?: {
      title?: string;
      channelTitle?: string;
      thumbnails?: {
        high?: { url?: string };
        medium?: { url?: string };
        default?: { url?: string };
      };
    };
  }>;
  error?: {
    code?: number;
    message?: string;
    errors?: Array<{ reason?: string }>;
  };
};

type VideosListResponse = {
  items?: Array<{
    id?: string;
    contentDetails?: {
      duration?: string;
    };
  }>;
};

export type SearchApiResult =
  | { ok: true; items: Track[]; fromCache: boolean }
  | { ok: false; reason: 'no-key' | 'quota' | 'network'; message: string };

function decodeHtmlEntities(text: string): string {
  if (typeof document === 'undefined') return text;
  const el = document.createElement('textarea');
  el.innerHTML = text;
  return el.value;
}

/**
 * Converte duração ISO-8601 do YouTube (ex: PT3M45S) em segundos.
 */
function parseIsoDuration(iso?: string): number | undefined {
  if (!iso) return undefined;
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!match) return undefined;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  const total = hours * 3600 + minutes * 60 + seconds;
  return total > 0 ? total : undefined;
}

function normalizeCacheKey(rawQuery: string): string {
  return `${CACHE_PREFIX}${rawQuery.trim().toLowerCase().replace(/\s+/g, ' ')}`;
}

function readCache(query: string): Track[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(normalizeCacheKey(query));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedSearch;
    if (!parsed || !Array.isArray(parsed.items) || typeof parsed.cachedAt !== 'number') {
      return null;
    }
    if (Date.now() - parsed.cachedAt > CACHE_TTL_MS) {
      window.localStorage.removeItem(normalizeCacheKey(query));
      return null;
    }
    return parsed.items;
  } catch {
    return null;
  }
}

function writeCache(query: string, items: Track[]): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: CachedSearch = { cachedAt: Date.now(), items };
    window.localStorage.setItem(normalizeCacheKey(query), JSON.stringify(payload));
  } catch {
    // Se localStorage estiver cheio, apenas segue sem quebrar a busca
  }
}

export function hasYouTubeApiKey(): boolean {
  const key = import.meta.env.VITE_YT_API_KEY;
  return typeof key === 'string' && key.trim().length > 0;
}

/**
 * Busca músicas de karaokê na YouTube Data API v3.
 * Parâmetros obrigatórios (seção 4.2):
 * type=video, videoEmbeddable=true, videoSyndicated=true, maxResults=12,
 * regionCode=BR, relevanceLanguage=pt, safeSearch=moderate.
 * Acrescenta "karaoke" à query e faz cache de 24h em localStorage.
 */
export async function searchYouTubeKaraoke(userTerm: string): Promise<SearchApiResult> {
  const cleaned = userTerm.trim();
  if (!cleaned) {
    return { ok: true, items: [], fromCache: false };
  }

  const cached = readCache(cleaned);
  if (cached) {
    return { ok: true, items: cached, fromCache: true };
  }

  const apiKey = import.meta.env.VITE_YT_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      reason: 'no-key',
      message: 'Busca indisponível (chave da API não configurada). Use o catálogo ou cole o link.',
    };
  }

  const queryWithKaraoke = /\bkaraok[eê]\b/i.test(cleaned) ? cleaned : `${cleaned} karaoke`;

  const searchParams = new URLSearchParams({
    part: 'snippet',
    q: queryWithKaraoke,
    type: 'video',
    videoEmbeddable: 'true',
    videoSyndicated: 'true',
    maxResults: '12',
    regionCode: 'BR',
    relevanceLanguage: 'pt',
    safeSearch: 'moderate',
    key: apiKey,
  });

  try {
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`,
    );

    if (res.status === 403 || res.status === 429) {
      return {
        ok: false,
        reason: 'quota',
        message: 'Busca indisponível (cota da API esgotada ou bloqueada). Use o catálogo ou cole o link.',
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        reason: 'network',
        message: 'Busca indisponível no momento. Use o catálogo ou cole o link.',
      };
    }

    const data = (await res.json()) as SearchListResponse;
    if (data.error) {
      const isQuota =
        data.error.code === 403 ||
        data.error.errors?.some((e) => e.reason?.toLowerCase().includes('quota'));
      return {
        ok: false,
        reason: isQuota ? 'quota' : 'network',
        message: 'Busca indisponível, use o catálogo ou cole o link.',
      };
    }

    const rawItems = data.items ?? [];
    const baseTracks: Track[] = [];
    const seen = new Set<string>();

    for (const item of rawItems) {
      const videoId = item.id?.videoId;
      if (!videoId || seen.has(videoId)) continue;
      seen.add(videoId);
      baseTracks.push({
        videoId,
        title: decodeHtmlEntities(item.snippet?.title ?? 'Sem título'),
        channel: decodeHtmlEntities(item.snippet?.channelTitle ?? ''),
        source: 'search',
        thumbnailUrl:
          item.snippet?.thumbnails?.high?.url ||
          item.snippet?.thumbnails?.medium?.url ||
          getYouTubeThumbnailUrl(videoId),
      });
    }

    // Busca durações via videos.list (apenas 1 unidade de cota para o lote inteiro)
    if (baseTracks.length > 0) {
      try {
        const videoParams = new URLSearchParams({
          part: 'contentDetails',
          id: baseTracks.map((t) => t.videoId).join(','),
          key: apiKey,
        });
        const vRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?${videoParams.toString()}`,
        );
        if (vRes.ok) {
          const vData = (await vRes.json()) as VideosListResponse;
          const durationMap = new Map<string, number>();
          for (const v of vData.items ?? []) {
            if (v.id) {
              const sec = parseIsoDuration(v.contentDetails?.duration);
              if (sec) durationMap.set(v.id, sec);
            }
          }
          for (const track of baseTracks) {
            const dur = durationMap.get(track.videoId);
            if (dur) track.durationSec = dur;
          }
        }
      } catch {
        // duração é opcional — nunca quebrar a busca
      }
    }

    writeCache(cleaned, baseTracks);
    return { ok: true, items: baseTracks, fromCache: false };
  } catch {
    return {
      ok: false,
      reason: 'network',
      message: 'Busca indisponível (sem conexão ou bloqueada). Use o catálogo ou cole o link.',
    };
  }
}
