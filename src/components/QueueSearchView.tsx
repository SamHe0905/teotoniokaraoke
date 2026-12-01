import { useMemo, useState } from 'react';
import catalogData from '../data/catalog.json';
import {
  extractYouTubeVideoId,
  fetchVideoMetadataFallback,
  formatDuration,
  getYouTubeThumbnailUrl,
} from '../lib/youtube/parseUrl';
import { hasYouTubeApiKey, searchYouTubeKaraoke } from '../lib/youtube/searchApi';
import type { CatalogEntry, QueueItem, Track } from '../types/karaoke';
import { SingerPromptModal } from './SingerPromptModal';

const CATALOG = catalogData as CatalogEntry[];

type SourceTab = 'catalog' | 'search' | 'url';

type QueueSearchViewProps = {
  queue: QueueItem[];
  currentItemId: string | null;
  lastSingerName: string;
  knownSingers: string[];
  onChangeSingerName: (name: string) => void;
  onAddToQueue: (singerName: string, track: Track) => void;
  onUpdateQueueSinger: (itemId: string, singerName: string) => void;
  onRemoveFromQueue: (itemId: string) => void;
  onReorderQueue: (fromIndex: number, toIndex: number) => void;
  onPlayNow: (itemId: string) => void;
  onGoToStage: () => void;
};

function DragHandleIcon() {
  return (
    <svg
      className="w-5 h-5 text-muted shrink-0"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <circle cx="9" cy="6" r="1.5" />
      <circle cx="15" cy="6" r="1.5" />
      <circle cx="9" cy="12" r="1.5" />
      <circle cx="15" cy="12" r="1.5" />
      <circle cx="9" cy="18" r="1.5" />
      <circle cx="15" cy="18" r="1.5" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg
      className="w-6 h-6 text-brand-magenta shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      className="w-5 h-5 text-muted shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

export function QueueSearchView({
  queue,
  currentItemId,
  lastSingerName,
  knownSingers,
  onChangeSingerName,
  onAddToQueue,
  onUpdateQueueSinger,
  onRemoveFromQueue,
  onReorderQueue,
  onPlayNow,
  onGoToStage,
}: QueueSearchViewProps) {
  const apiAvailable = hasYouTubeApiKey();
  const [activeTab, setActiveTab] = useState<SourceTab>(apiAvailable ? 'search' : 'catalog');
  const [singerInput, setSingerInput] = useState(lastSingerName);
  const [addedToast, setAddedToast] = useState<string | null>(null);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [pendingTrack, setPendingTrack] = useState<Track | null>(null);
  const [editingQueueItem, setEditingQueueItem] = useState<QueueItem | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchFromCache, setSearchFromCache] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const [urlInput, setUrlInput] = useState('');
  const [urlTitleInput, setUrlTitleInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [addingUrl, setAddingUrl] = useState(false);

  const [catalogFilter, setCatalogFilter] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('todas');

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const recentSingers = knownSingers;

  const availableTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of CATALOG) {
      for (const tag of entry.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [
      'todas',
      ...[...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 11)
        .map(([tag]) => tag),
    ];
  }, []);

  const filteredCatalog = useMemo(() => {
    const q = catalogFilter.trim().toLowerCase();
    return CATALOG.filter((entry) => {
      const matchesTag = selectedTag === 'todas' || entry.tags.includes(selectedTag);
      if (!matchesTag) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.artist.toLowerCase().includes(q) ||
        entry.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [catalogFilter, selectedTag]);

  const showToast = (msg: string) => {
    setAddedToast(msg);
    window.setTimeout(() => {
      setAddedToast((curr) => (curr === msg ? null : curr));
    }, 3000);
  };

  const handleSingerChange = (val: string) => {
    setSingerInput(val);
    onChangeSingerName(val);
  };

  const commitTrackWithSinger = (singerName: string, track: Track) => {
    const clean = singerName.trim();
    if (!clean) return;
    setSingerInput(clean);
    onChangeSingerName(clean);
    onAddToQueue(clean, track);
    setJustAddedId(track.videoId);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === track.videoId ? null : curr));
    }, 1100);
    showToast(`${track.title} — ${clean}`);
  };

  const handleAddTrack = (track: Track) => {
    const name = singerInput.trim();
    if (!name) {
      // Sem nome digitado: pergunta na hora quem vai cantar essa música para o ranking
      setPendingTrack(track);
      return;
    }
    commitTrackWithSinger(name, track);
  };

  const handlePickRandom = () => {
    const pool = filteredCatalog.length > 0 ? filteredCatalog : CATALOG;
    if (pool.length === 0) return;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    handleAddTrack({
      videoId: picked.videoId,
      title: `${picked.title} — ${picked.artist}`,
      channel: picked.channel,
      durationSec: picked.durationSec,
      source: 'catalog',
      thumbnailUrl: getYouTubeThumbnailUrl(picked.videoId),
    });
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const term = searchQuery.trim();
    if (!term) return;

    setSearching(true);
    setSearchError(null);
    setHasSearched(true);

    const res = await searchYouTubeKaraoke(term);
    setSearching(false);

    if (res.ok) {
      setSearchResults(res.items);
      setSearchFromCache(res.fromCache);
    } else {
      setSearchResults([]);
      setSearchFromCache(false);
      setSearchError(res.message);
    }
  };

  const handleAddByUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError(null);
    const videoId = extractYouTubeVideoId(urlInput);
    if (!videoId) {
      setUrlError(
        'Cole um link válido do YouTube (youtube.com/watch?v=... ou youtu.be/...) ou o ID de 11 caracteres.',
      );
      return;
    }

    setAddingUrl(true);
    let title = urlTitleInput.trim();
    let channel: string | undefined;

    if (!title) {
      const meta = await fetchVideoMetadataFallback(videoId);
      title = meta.title;
      channel = meta.channel;
    }

    setAddingUrl(false);

    handleAddTrack({
      videoId,
      title,
      channel,
      source: 'url',
      thumbnailUrl: getYouTubeThumbnailUrl(videoId),
    });

    setUrlInput('');
    setUrlTitleInput('');
  };

  const sourceTabBtn = (tab: SourceTab, label: string) => {
    const active = activeTab === tab;
    return (
      <button
        type="button"
        onClick={() => setActiveTab(tab)}
        className={`min-h-[46px] px-5 rounded-xl text-base font-bold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan/60 ${
          active
            ? 'bg-white text-stage shadow-md'
            : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
        }`}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="flex-1 flex flex-col gap-6 pb-10">
      {/* Toast de confirmação flutuante */}
      {addedToast && (
        <div className="fixed bottom-6 right-6 z-40 px-5 py-3.5 rounded-2xl bg-[#131320] border border-brand-cyan/60 text-white shadow-[0_12px_40px_rgba(0,0,0,0.75)] flex items-center gap-4">
          <span className="w-2.5 h-2.5 rounded-full bg-brand-cyan shadow-[0_0_10px_#24e2f5] shrink-0" />
          <span className="text-lg font-semibold max-w-md truncate">
            Na fila: {addedToast}
          </span>
          <button
            type="button"
            onClick={onGoToStage}
            className="min-h-[44px] px-4 rounded-xl bg-brand-cyan hover:bg-white text-stage font-bold text-base transition-colors shrink-0"
          >
            Ir ao Palco
          </button>
        </div>
      )}

      {/* Barra superior limpa: Quem vai cantar + seletor segmentado */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex-1 max-w-2xl">
          <div className="flex items-center gap-3.5 px-5 min-h-[58px] rounded-2xl bg-[#12121d] border border-white/15 focus-within:border-brand-cyan focus-within:shadow-[0_0_24px_rgba(36,226,245,0.14)] transition-all">
            <MicIcon />
            <input
              id="singer-name-input"
              type="text"
              value={singerInput}
              onChange={(e) => handleSingerChange(e.target.value)}
              placeholder="Quem vai cantar? (digite seu nome ou dupla)"
              className="w-full bg-transparent text-xl text-white placeholder:text-slate-400 focus:outline-none"
            />
            {singerInput && (
              <button
                type="button"
                onClick={() => handleSingerChange('')}
                aria-label="Limpar nome"
                className="text-muted hover:text-white px-2 text-lg"
              >
                ✕
              </button>
            )}
          </div>

          {recentSingers.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 mt-2.5">
              <span className="text-sm text-muted">Na festa:</span>
              {recentSingers.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => handleSingerChange(name)}
                  className="px-3 py-1 rounded-full bg-white/[0.06] hover:bg-brand-magenta/20 hover:text-white text-sm font-medium text-slate-300 transition-colors"
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="inline-flex items-center gap-1 p-1.5 rounded-2xl bg-[#12121d] border border-white/10 self-start lg:self-center">
          {sourceTabBtn('catalog', `Catálogo (${CATALOG.length})`)}
          {sourceTabBtn('search', 'YouTube')}
          {sourceTabBtn('url', 'Colar link')}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-7 items-start">
        {/* Coluna principal: Catálogo / Busca / Link */}
        <div className="xl:col-span-8 flex flex-col gap-5">
          {/* ABA CATÁLOGO — estilo jukebox horizontal moderno */}
          {activeTab === 'catalog' && (
            <div className="flex flex-col gap-5">
              {/* Busca local + Surpresa */}
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="flex-1 flex items-center gap-3 px-4 min-h-[52px] rounded-xl bg-[#12121d] border border-white/12 focus-within:border-brand-magenta/70 transition-colors">
                  <SearchIcon />
                  <input
                    type="text"
                    value={catalogFilter}
                    onChange={(e) => setCatalogFilter(e.target.value)}
                    placeholder={`Procurar nas ${CATALOG.length} músicas por título, artista ou estilo...`}
                    className="w-full bg-transparent text-lg text-white placeholder:text-slate-500 focus:outline-none"
                  />
                  {catalogFilter && (
                    <button
                      type="button"
                      onClick={() => setCatalogFilter('')}
                      className="text-muted hover:text-white px-2 text-base"
                    >
                      Limpar
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handlePickRandom}
                  className="min-h-[52px] px-6 rounded-xl bg-gradient-to-r from-brand-magenta/90 to-fuchsia-600 hover:brightness-110 text-white font-bold text-lg transition-all shadow-[0_0_24px_rgba(236,61,184,0.25)] shrink-0"
                >
                  Música surpresa
                </button>
              </div>

              {/* Chips de gênero */}
              <div className="flex flex-wrap items-center gap-2">
                {availableTags.map((tag) => {
                  const active = selectedTag === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setSelectedTag(tag)}
                      className={`min-h-[42px] px-4 rounded-full text-base font-semibold capitalize transition-all ${
                        active
                          ? 'bg-brand-cyan text-stage shadow-[0_0_18px_rgba(36,226,245,0.3)]'
                          : 'bg-white/[0.05] hover:bg-white/[0.11] text-slate-300 border border-white/[0.08]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
                <span className="ml-auto text-base text-muted tabular-nums">
                  {filteredCatalog.length} {filteredCatalog.length === 1 ? 'música' : 'músicas'}
                </span>
              </div>

              {/* Grid 2 colunas de faixas horizontais limpas */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredCatalog.map((entry) => {
                  const added = justAddedId === entry.videoId;
                  const primaryTag = entry.tags[0];
                  return (
                    <article
                      key={entry.videoId}
                      className="group rounded-2xl bg-[#11111b] hover:bg-[#171726] border border-white/[0.08] hover:border-brand-cyan/40 p-3 flex items-center gap-3.5 transition-all"
                    >
                      <div className="relative w-32 aspect-video rounded-xl overflow-hidden bg-black shrink-0">
                        <img
                          src={getYouTubeThumbnailUrl(entry.videoId)}
                          alt={`${entry.title} — ${entry.artist}`}
                          loading="lazy"
                          className="w-full h-full object-cover opacity-85 group-hover:opacity-100 group-hover:scale-105 transition-all duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/15" />
                        {entry.durationSec && (
                          <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-white font-mono text-xs font-semibold tabular-nums">
                            {formatDuration(entry.durationSec)}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3 className="font-bold text-lg text-white line-clamp-1 leading-snug group-hover:text-brand-cyan transition-colors">
                          {entry.title}
                        </h3>
                        <p className="text-base text-slate-300 line-clamp-1 mt-0.5">
                          {entry.artist}
                        </p>
                        {primaryTag && (
                          <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-md bg-white/[0.06] text-xs font-semibold uppercase tracking-wider text-muted">
                            {primaryTag}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleAddTrack({
                            videoId: entry.videoId,
                            title: `${entry.title} — ${entry.artist}`,
                            channel: entry.channel,
                            durationSec: entry.durationSec,
                            source: 'catalog',
                            thumbnailUrl: getYouTubeThumbnailUrl(entry.videoId),
                          })
                        }
                        className={`min-h-[46px] px-4 rounded-xl font-bold text-base shrink-0 transition-all ${
                          added
                            ? 'bg-emerald-400 text-stage'
                            : 'bg-white/[0.09] hover:bg-white text-white hover:text-stage'
                        }`}
                      >
                        {added ? 'Na fila' : '+ Fila'}
                      </button>
                    </article>
                  );
                })}
              </div>

              {filteredCatalog.length === 0 && (
                <div className="py-12 text-center rounded-2xl bg-[#11111b] border border-white/10">
                  <p className="text-xl text-white font-semibold">
                    Nenhuma música encontrada no catálogo.
                  </p>
                  <p className="text-base text-muted mt-1">
                    Tente outro termo ou cole o link do YouTube na aba ao lado.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ABA BUSCA YOUTUBE API */}
          {activeTab === 'search' && (
            <div className="flex flex-col gap-5">
              <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
                <div className="flex-1 flex items-center gap-3 px-4 min-h-[54px] rounded-xl bg-[#12121d] border border-white/15 focus-within:border-brand-cyan transition-colors">
                  <SearchIcon />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar música ou artista (adicionamos 'karaoke' automaticamente)"
                    className="w-full bg-transparent text-xl text-white placeholder:text-slate-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching}
                  className="min-h-[54px] px-8 rounded-xl bg-white hover:bg-brand-cyan disabled:opacity-50 text-stage font-bold text-xl transition-colors"
                >
                  {searching ? 'Buscando...' : 'Buscar'}
                </button>
              </form>

              {!apiAvailable && !searchError && (
                <div className="p-5 rounded-2xl bg-[#12121d] border border-white/10 text-slate-200 text-lg flex flex-wrap items-center justify-between gap-4">
                  <span>
                    Busca via API não configurada. Use o catálogo com {CATALOG.length} músicas ou cole um link do YouTube.
                  </span>
                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveTab('catalog')}
                      className="min-h-[44px] px-5 rounded-xl bg-white text-stage font-bold text-base"
                    >
                      Abrir catálogo
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('url')}
                      className="min-h-[44px] px-5 rounded-xl bg-white/10 text-white font-semibold text-base"
                    >
                      Colar link
                    </button>
                  </div>
                </div>
              )}

              {searchError && (
                <div className="p-5 rounded-2xl bg-rose-500/10 border border-rose-400/35 text-rose-100 text-lg flex flex-wrap items-center justify-between gap-3">
                  <span>{searchError}</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('catalog')}
                      className="min-h-[44px] px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-base"
                    >
                      Ir ao catálogo
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('url')}
                      className="min-h-[44px] px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-base"
                    >
                      Colar link
                    </button>
                  </div>
                </div>
              )}

              {searchFromCache && searchResults.length > 0 && (
                <p className="text-base text-muted">
                  Resultados carregados do cache local (24h).
                </p>
              )}

              {hasSearched && !searching && !searchError && searchResults.length === 0 && (
                <p className="text-xl text-muted py-4">
                  Nenhum vídeo embutível encontrado para “{searchQuery}”.
                </p>
              )}

              {searchResults.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {searchResults.map((track) => {
                    const added = justAddedId === track.videoId;
                    return (
                      <article
                        key={track.videoId}
                        className="group rounded-2xl bg-[#11111b] hover:bg-[#171726] border border-white/[0.08] hover:border-brand-cyan/40 p-3 flex items-center gap-3.5 transition-all"
                      >
                        <div className="relative w-32 aspect-video rounded-xl overflow-hidden bg-black shrink-0">
                          <img
                            src={track.thumbnailUrl || getYouTubeThumbnailUrl(track.videoId)}
                            alt={track.title}
                            loading="lazy"
                            className="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition-opacity"
                          />
                          {track.durationSec && (
                            <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-white font-mono text-xs tabular-nums">
                              {formatDuration(track.durationSec)}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-bold text-lg text-white line-clamp-2 leading-snug">
                            {track.title}
                          </h3>
                          {track.channel && (
                            <p className="text-sm text-muted truncate mt-1">{track.channel}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddTrack(track)}
                          className={`min-h-[46px] px-4 rounded-xl font-bold text-base shrink-0 transition-all ${
                            added
                              ? 'bg-emerald-400 text-stage'
                              : 'bg-white/[0.09] hover:bg-white text-white hover:text-stage'
                          }`}
                        >
                          {added ? 'Na fila' : '+ Fila'}
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ABA COLAR LINK / ID */}
          {activeTab === 'url' && (
            <form
              onSubmit={handleAddByUrl}
              className="bg-[#11111b] border border-white/10 rounded-2xl p-6 flex flex-col gap-5"
            >
              <div>
                <h2 className="font-display text-2xl text-white">
                  Colar link ou ID do YouTube
                </h2>
                <p className="text-lg text-muted mt-1">
                  Adicione qualquer karaokê do YouTube direto pela URL, mesmo sem API.
                </p>
              </div>

              <div>
                <label
                  htmlFor="yt-url-input"
                  className="block text-sm uppercase tracking-[0.16em] font-semibold text-muted mb-2"
                >
                  URL do vídeo ou ID
                </label>
                <input
                  id="yt-url-input"
                  type="text"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    setUrlError(null);
                  }}
                  placeholder="https://www.youtube.com/watch?v=... ou youtu.be/..."
                  className="w-full min-h-[54px] px-5 rounded-xl bg-stage border border-white/15 focus:border-brand-cyan focus:outline-none text-xl text-white placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="yt-title-input"
                  className="block text-sm uppercase tracking-[0.16em] font-semibold text-muted mb-2"
                >
                  Título da música (opcional)
                </label>
                <input
                  id="yt-title-input"
                  type="text"
                  value={urlTitleInput}
                  onChange={(e) => setUrlTitleInput(e.target.value)}
                  placeholder="Detectamos automaticamente se ficar em branco"
                  className="w-full min-h-[54px] px-5 rounded-xl bg-stage border border-white/15 focus:border-brand-cyan focus:outline-none text-xl text-white placeholder:text-slate-500"
                />
              </div>

              {urlError && (
                <p className="text-lg text-rose-200 bg-rose-500/10 border border-rose-400/35 rounded-xl px-4 py-3">
                  {urlError}
                </p>
              )}

              <div>
                <button
                  type="submit"
                  disabled={addingUrl}
                  className="min-h-[54px] px-8 rounded-xl bg-white hover:bg-brand-cyan disabled:opacity-50 text-stage font-bold text-xl transition-colors"
                >
                  {addingUrl ? 'Adicionando...' : 'Adicionar à fila'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Coluna lateral fixa: Fila de apresentações */}
        <aside className="xl:col-span-4 xl:sticky xl:top-6 rounded-2xl bg-[#11111b] border border-white/10 overflow-hidden shadow-2xl">
          <div className="h-[3px] w-full bg-gradient-to-r from-brand-magenta to-brand-cyan" />

          <div className="p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl text-white tabular-nums">
                  Fila ({queue.length})
                </h2>
                <p className="text-sm text-muted">
                  {queue.length > 1 ? 'Arraste para mudar a ordem' : 'Sequência do palco'}
                </p>
              </div>
              {queue.length > 0 && (
                <button
                  type="button"
                  onClick={onGoToStage}
                  className="min-h-[44px] px-5 rounded-xl bg-white hover:bg-brand-cyan text-stage font-bold text-base transition-colors"
                >
                  Ir ao Palco
                </button>
              )}
            </div>

            {queue.length === 0 ? (
              <div className="py-12 text-center rounded-xl bg-stage/70 border border-dashed border-white/12 px-5 flex flex-col items-center gap-3">
                <p className="text-xl text-white font-semibold">Nenhuma música na fila</p>
                <p className="text-base text-muted">
                  Escolha uma música ao lado ou clique em <strong className="text-white">Música surpresa</strong>.
                </p>
              </div>
            ) : (
              <ul className="flex flex-col gap-2.5 max-h-[68vh] overflow-y-auto pr-1">
                {queue.map((item, idx) => {
                  const isCurrent = item.id === currentItemId;
                  const isOver = dragOverIndex === idx && dragIndex !== idx;

                  return (
                    <li
                      key={item.id}
                      draggable
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverIndex(idx);
                      }}
                      onDragLeave={() => {
                        if (dragOverIndex === idx) setDragOverIndex(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragIndex !== null && dragIndex !== idx) {
                          onReorderQueue(dragIndex, idx);
                        }
                        setDragIndex(null);
                        setDragOverIndex(null);
                      }}
                      onDragEnd={() => {
                        setDragIndex(null);
                        setDragOverIndex(null);
                      }}
                      className={`p-3.5 rounded-xl border transition-all cursor-grab active:cursor-grabbing ${
                        isCurrent
                          ? 'bg-brand-magenta/[0.1] border-brand-magenta/55 shadow-[0_0_20px_rgba(236,61,184,0.12)]'
                          : 'bg-stage/80 border-white/[0.08] hover:border-white/20'
                      } ${isOver ? 'ring-2 ring-brand-cyan' : ''}`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="pt-1">
                          <DragHandleIcon />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-base text-brand-cyan tabular-nums font-bold">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="font-bold text-lg text-white truncate">
                              {item.singer.name}
                            </span>
                            {isCurrent && (
                              <span className="px-2 py-0.5 rounded bg-brand-magenta text-white font-bold text-xs uppercase tracking-wider shrink-0">
                                No palco
                              </span>
                            )}
                          </div>
                          <p className="text-base text-slate-300 truncate mt-0.5">
                            {item.track.title}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 pl-7 flex flex-wrap items-center gap-2">
                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => onPlayNow(item.id)}
                            className="min-h-[44px] px-3.5 rounded-lg bg-white/[0.09] hover:bg-white hover:text-stage text-white text-sm font-bold transition-colors"
                          >
                            Tocar agora
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingQueueItem(item)}
                          className="min-h-[44px] px-3.5 rounded-lg bg-white/[0.06] hover:bg-brand-cyan/20 hover:text-brand-cyan text-slate-200 text-sm font-semibold transition-colors"
                        >
                          Trocar cantor
                        </button>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => onReorderQueue(idx, idx - 1)}
                            aria-label="Mover para cima"
                            className="min-h-[44px] min-w-[44px] rounded-lg bg-white/[0.05] hover:bg-white/15 text-slate-200 text-lg"
                          >
                            ↑
                          </button>
                        )}
                        {idx < queue.length - 1 && (
                          <button
                            type="button"
                            onClick={() => onReorderQueue(idx, idx + 1)}
                            aria-label="Mover para baixo"
                            className="min-h-[44px] min-w-[44px] rounded-lg bg-white/[0.05] hover:bg-white/15 text-slate-200 text-lg"
                          >
                            ↓
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemoveFromQueue(item.id)}
                          className="min-h-[44px] px-3.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 text-rose-200 text-sm font-semibold ml-auto transition-colors"
                        >
                          Remover
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>
      </div>

      {pendingTrack && (
        <SingerPromptModal
          trackTitle={pendingTrack.title}
          knownSingers={knownSingers}
          actionLabel="Adicionar à fila"
          onConfirm={(name) => {
            const track = pendingTrack;
            setPendingTrack(null);
            commitTrackWithSinger(name, track);
          }}
          onCancel={() => setPendingTrack(null)}
        />
      )}

      {editingQueueItem && (
        <SingerPromptModal
          trackTitle={editingQueueItem.track.title}
          initialName={editingQueueItem.singer.name}
          knownSingers={knownSingers}
          actionLabel="Salvar cantor"
          onConfirm={(name) => {
            onUpdateQueueSinger(editingQueueItem.id, name);
            setEditingQueueItem(null);
          }}
          onCancel={() => setEditingQueueItem(null)}
        />
      )}
    </div>
  );
}
