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

const CATALOG = catalogData as CatalogEntry[];

type SourceTab = 'catalog' | 'search' | 'url';

type QueueSearchViewProps = {
  queue: QueueItem[];
  currentItemId: string | null;
  lastSingerName: string;
  onChangeSingerName: (name: string) => void;
  onAddToQueue: (singerName: string, track: Track) => void;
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

export function QueueSearchView({
  queue,
  currentItemId,
  lastSingerName,
  onChangeSingerName,
  onAddToQueue,
  onRemoveFromQueue,
  onReorderQueue,
  onPlayNow,
  onGoToStage,
}: QueueSearchViewProps) {
  const apiAvailable = hasYouTubeApiKey();
  const [activeTab, setActiveTab] = useState<SourceTab>(apiAvailable ? 'search' : 'catalog');
  const [singerInput, setSingerInput] = useState(lastSingerName);
  const [addedToast, setAddedToast] = useState<string | null>(null);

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
        .slice(0, 9)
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
    }, 2800);
  };

  const handleSingerChange = (val: string) => {
    setSingerInput(val);
    onChangeSingerName(val);
  };

  const handleAddTrack = (track: Track) => {
    const name = singerInput.trim() || 'Convidado';
    onAddToQueue(name, track);
    showToast(`${track.title} — ${name}`);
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
        className={`relative min-h-[48px] px-4 text-lg font-semibold transition-colors ${
          active ? 'text-white' : 'text-muted hover:text-white'
        }`}
      >
        {label}
        {active && (
          <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-brand-cyan" />
        )}
      </button>
    );
  };

  return (
    <div className="flex-1 flex flex-col gap-6 pb-8">
      {/* Toast limpo de confirmação */}
      {addedToast && (
        <div className="fixed bottom-6 right-6 z-40 px-5 py-3.5 rounded-xl bg-surface border border-brand-cyan/50 text-white shadow-2xl flex items-center gap-4">
          <span className="w-2.5 h-2.5 rounded-full bg-brand-cyan shrink-0" />
          <span className="text-lg font-semibold max-w-md truncate">
            Na fila: {addedToast}
          </span>
          <button
            type="button"
            onClick={onGoToStage}
            className="min-h-[44px] px-4 rounded-lg bg-white hover:bg-brand-cyan text-stage font-bold text-base transition-colors shrink-0"
          >
            Ir ao Palco
          </button>
        </div>
      )}

      {/* Barra "Quem vai cantar?" */}
      <section className="bg-surface border border-white/10 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="flex-1 max-w-2xl">
          <label
            htmlFor="singer-name-input"
            className="block text-base uppercase tracking-[0.18em] font-semibold text-muted mb-2"
          >
            Quem vai cantar?
          </label>
          <input
            id="singer-name-input"
            type="text"
            value={singerInput}
            onChange={(e) => handleSingerChange(e.target.value)}
            placeholder="Nome do cantor ou dupla"
            className="w-full min-h-[54px] px-5 rounded-xl bg-stage border border-white/15 focus:border-brand-cyan focus:outline-none text-2xl text-white placeholder:text-slate-500 transition-colors"
          />
        </div>

        <div className="flex items-center gap-1 border-b border-white/10 self-start lg:self-end">
          {sourceTabBtn('catalog', `Catálogo (${CATALOG.length})`)}
          {sourceTabBtn('search', 'YouTube')}
          {sourceTabBtn('url', 'Colar link')}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Coluna principal: fontes de música */}
        <div className="xl:col-span-8 flex flex-col gap-5">
          {activeTab === 'search' && (
            <div className="bg-surface border border-white/10 rounded-2xl p-5 flex flex-col gap-5">
              <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar música ou artista (adicionamos 'karaoke' automaticamente)"
                  className="flex-1 min-h-[52px] px-5 rounded-xl bg-stage border border-white/15 focus:border-brand-cyan focus:outline-none text-xl text-white placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  disabled={searching}
                  className="min-h-[52px] px-7 rounded-xl bg-white hover:bg-brand-cyan disabled:opacity-50 text-stage font-bold text-xl transition-colors"
                >
                  {searching ? 'Buscando...' : 'Buscar'}
                </button>
              </form>

              {!apiAvailable && !searchError && (
                <div className="p-4 rounded-xl bg-white/[0.04] border border-white/10 text-slate-200 text-lg flex flex-wrap items-center justify-between gap-3">
                  <span>
                    Busca via API não configurada. Use o catálogo local ou cole um link do YouTube.
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('catalog')}
                      className="min-h-[44px] px-4 rounded-lg bg-white text-stage font-bold text-base"
                    >
                      Abrir catálogo
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('url')}
                      className="min-h-[44px] px-4 rounded-lg bg-white/10 text-white font-semibold text-base"
                    >
                      Colar link
                    </button>
                  </div>
                </div>
              )}

              {searchError && (
                <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-400/35 text-rose-100 text-lg flex flex-wrap items-center justify-between gap-3">
                  <span>{searchError}</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('catalog')}
                      className="min-h-[44px] px-4 rounded-lg bg-white/15 hover:bg-white/20 text-white font-semibold text-base"
                    >
                      Ir ao catálogo
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('url')}
                      className="min-h-[44px] px-4 rounded-lg bg-white/15 hover:bg-white/20 text-white font-semibold text-base"
                    >
                      Colar link
                    </button>
                  </div>
                </div>
              )}

              {searchFromCache && searchResults.length > 0 && (
                <p className="text-base text-muted">
                  Resultados servidos do cache local (24h).
                </p>
              )}

              {hasSearched && !searching && !searchError && searchResults.length === 0 && (
                <p className="text-xl text-muted py-4">
                  Nenhum vídeo embutível encontrado para “{searchQuery}”.
                </p>
              )}

              {searchResults.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {searchResults.map((track) => (
                    <article
                      key={track.videoId}
                      className="rounded-xl bg-stage border border-white/10 hover:border-white/20 overflow-hidden flex flex-col justify-between transition-colors"
                    >
                      <div>
                        <div className="relative aspect-video bg-black">
                          <img
                            src={track.thumbnailUrl || getYouTubeThumbnailUrl(track.videoId)}
                            alt={track.title}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                          {track.durationSec && (
                            <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/85 text-white font-mono text-base tabular-nums">
                              {formatDuration(track.durationSec)}
                            </span>
                          )}
                        </div>
                        <div className="p-3.5">
                          <h3 className="font-semibold text-lg text-white line-clamp-2 leading-snug">
                            {track.title}
                          </h3>
                          {track.channel && (
                            <p className="text-base text-muted truncate mt-1">{track.channel}</p>
                          )}
                        </div>
                      </div>
                      <div className="p-3.5 pt-0">
                        <button
                          type="button"
                          onClick={() => handleAddTrack(track)}
                          className="w-full min-h-[44px] rounded-lg bg-white/[0.08] hover:bg-white hover:text-stage text-white font-semibold text-lg transition-colors"
                        >
                          Adicionar à fila
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'catalog' && (
            <div className="bg-surface border border-white/10 rounded-2xl p-5 flex flex-col gap-4">
              <input
                type="text"
                value={catalogFilter}
                onChange={(e) => setCatalogFilter(e.target.value)}
                placeholder="Filtrar por música, artista ou estilo..."
                className="w-full min-h-[50px] px-5 rounded-xl bg-stage border border-white/15 focus:border-brand-cyan focus:outline-none text-xl text-white placeholder:text-slate-500"
              />

              <div className="flex flex-wrap gap-2">
                {availableTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(tag)}
                    className={`min-h-[44px] px-4 rounded-lg text-base font-semibold capitalize transition-colors ${
                      selectedTag === tag
                        ? 'bg-white text-stage'
                        : 'bg-white/[0.04] hover:bg-white/[0.09] text-slate-300 border border-white/10'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredCatalog.map((entry) => (
                  <article
                    key={entry.videoId}
                    className="rounded-xl bg-stage border border-white/10 hover:border-white/25 overflow-hidden flex flex-col justify-between transition-colors"
                  >
                    <div>
                      <div className="relative aspect-video bg-black">
                        <img
                          src={getYouTubeThumbnailUrl(entry.videoId)}
                          alt={`${entry.title} — ${entry.artist}`}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                        {entry.durationSec && (
                          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/85 text-white font-mono text-base tabular-nums">
                            {formatDuration(entry.durationSec)}
                          </span>
                        )}
                      </div>
                      <div className="p-3.5">
                        <h3 className="font-bold text-lg text-white line-clamp-1">{entry.title}</h3>
                        <p className="text-base text-brand-cyan line-clamp-1">{entry.artist}</p>
                        <p className="text-base text-muted line-clamp-1 mt-0.5">{entry.channel}</p>
                      </div>
                    </div>
                    <div className="p-3.5 pt-0">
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
                        className="w-full min-h-[44px] rounded-lg bg-white/[0.08] hover:bg-white hover:text-stage text-white font-semibold text-lg transition-colors"
                      >
                        Adicionar à fila
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {filteredCatalog.length === 0 && (
                <p className="text-xl text-muted py-4">
                  Nenhuma música no catálogo corresponde a esse filtro.
                </p>
              )}
            </div>
          )}

          {activeTab === 'url' && (
            <form
              onSubmit={handleAddByUrl}
              className="bg-surface border border-white/10 rounded-2xl p-6 flex flex-col gap-5"
            >
              <div>
                <h2 className="font-display text-2xl text-white">
                  Colar link ou ID do YouTube
                </h2>
                <p className="text-lg text-muted mt-1">
                  Funciona mesmo sem chave da API ou com cota esgotada.
                </p>
              </div>

              <div>
                <label
                  htmlFor="yt-url-input"
                  className="block text-base uppercase tracking-[0.14em] font-semibold text-muted mb-2"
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
                  className="w-full min-h-[52px] px-5 rounded-xl bg-stage border border-white/15 focus:border-brand-cyan focus:outline-none text-xl text-white placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="yt-title-input"
                  className="block text-base uppercase tracking-[0.14em] font-semibold text-muted mb-2"
                >
                  Título da música (opcional)
                </label>
                <input
                  id="yt-title-input"
                  type="text"
                  value={urlTitleInput}
                  onChange={(e) => setUrlTitleInput(e.target.value)}
                  placeholder="Detectamos automaticamente se ficar em branco"
                  className="w-full min-h-[52px] px-5 rounded-xl bg-stage border border-white/15 focus:border-brand-cyan focus:outline-none text-xl text-white placeholder:text-slate-500"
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
                  className="min-h-[52px] px-8 rounded-xl bg-white hover:bg-brand-cyan disabled:opacity-50 text-stage font-bold text-xl transition-colors"
                >
                  {addingUrl ? 'Adicionando...' : 'Adicionar à fila'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Coluna lateral: Fila reordenável */}
        <aside className="xl:col-span-4 bg-surface border border-white/10 rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
            <h2 className="font-display text-2xl text-white tabular-nums">
              Fila ({queue.length})
            </h2>
            {queue.length > 0 && (
              <button
                type="button"
                onClick={onGoToStage}
                className="min-h-[44px] px-4 rounded-xl bg-white hover:bg-brand-cyan text-stage font-bold text-base transition-colors"
              >
                Ir ao Palco
              </button>
            )}
          </div>

          {queue.length === 0 ? (
            <div className="py-10 text-center rounded-xl bg-stage border border-dashed border-white/12 px-4">
              <p className="text-xl text-white font-medium">Fila vazia</p>
              <p className="text-base text-muted mt-1">
                Adicione músicas pelo catálogo, busca ou link.
              </p>
            </div>
          ) : (
            <>
              <p className="text-base text-muted">
                Arraste os itens para alterar a ordem.
              </p>
              <ul className="flex flex-col gap-2.5">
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
                      className={`p-3.5 rounded-xl border transition-colors cursor-grab active:cursor-grabbing ${
                        isCurrent
                          ? 'bg-brand-magenta/[0.08] border-brand-magenta/50'
                          : 'bg-stage border-white/10'
                      } ${isOver ? 'ring-2 ring-brand-cyan' : ''}`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="pt-1">
                          <DragHandleIcon />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-base text-muted tabular-nums">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="font-bold text-lg text-white truncate">
                              {item.singer.name}
                            </span>
                            {isCurrent && (
                              <span className="px-2 py-0.5 rounded bg-brand-magenta/20 text-brand-magenta font-semibold text-sm uppercase tracking-wider shrink-0">
                                No palco
                              </span>
                            )}
                          </div>
                          <p className="text-base text-muted truncate mt-0.5">
                            {item.track.title}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 pl-7 flex flex-wrap items-center gap-2">
                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => onPlayNow(item.id)}
                            className="min-h-[44px] px-3.5 rounded-lg bg-white/[0.08] hover:bg-white hover:text-stage text-white text-base font-semibold transition-colors"
                          >
                            Tocar agora
                          </button>
                        )}
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => onReorderQueue(idx, idx - 1)}
                            aria-label="Mover para cima"
                            className="min-h-[44px] min-w-[44px] rounded-lg bg-white/[0.04] hover:bg-white/12 text-slate-200 text-lg"
                          >
                            ↑
                          </button>
                        )}
                        {idx < queue.length - 1 && (
                          <button
                            type="button"
                            onClick={() => onReorderQueue(idx, idx + 1)}
                            aria-label="Mover para baixo"
                            className="min-h-[44px] min-w-[44px] rounded-lg bg-white/[0.04] hover:bg-white/12 text-slate-200 text-lg"
                          >
                            ↓
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemoveFromQueue(item.id)}
                          className="min-h-[44px] px-3.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 text-rose-200 text-base font-semibold ml-auto transition-colors"
                        >
                          Remover
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
