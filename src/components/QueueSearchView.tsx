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

  // Estado da busca YouTube Data API
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchFromCache, setSearchFromCache] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // Estado de Colar URL / ID
  const [urlInput, setUrlInput] = useState('');
  const [urlTitleInput, setUrlTitleInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [addingUrl, setAddingUrl] = useState(false);

  // Estado do catálogo local
  const [catalogFilter, setCatalogFilter] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('todas');

  // Drag & Drop da fila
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
    }, 2600);
  };

  const handleSingerChange = (val: string) => {
    setSingerInput(val);
    onChangeSingerName(val);
  };

  const handleAddTrack = (track: Track) => {
    const name = singerInput.trim() || 'Convidado';
    onAddToQueue(name, track);
    showToast(`Adicionado: ${track.title} (${name})`);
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
      setUrlError('Cole um link válido do YouTube (ex: youtube.com/watch?v=... ou youtu.be/...) ou o ID de 11 caracteres.');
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

  return (
    <div className="flex-1 flex flex-col gap-6 pb-8">
      {/* Toast de confirmação */}
      {addedToast && (
        <div className="fixed bottom-6 right-6 z-40 px-6 py-4 rounded-2xl bg-emerald-500 text-slate-950 font-bold text-xl shadow-2xl flex items-center gap-4">
          <span>✓ {addedToast}</span>
          <button
            type="button"
            onClick={onGoToStage}
            className="min-h-[44px] px-4 rounded-xl bg-slate-950 text-white font-semibold text-lg"
          >
            Ir ao Palco
          </button>
        </div>
      )}

      {/* Campo "Quem vai cantar?" */}
      <section className="bg-white/5 border border-white/10 rounded-2xl p-5 flex flex-col md:flex-row md:items-end gap-4">
        <div className="flex-1">
          <label
            htmlFor="singer-name-input"
            className="block text-xl font-bold text-accent-cyan mb-2"
          >
            Quem vai cantar?
          </label>
          <input
            id="singer-name-input"
            type="text"
            value={singerInput}
            onChange={(e) => handleSingerChange(e.target.value)}
            placeholder="Digite o nome do cantor ou dupla..."
            className="w-full min-h-[54px] px-5 rounded-xl bg-black/50 border border-white/20 focus:border-accent-purple focus:outline-none text-2xl text-white placeholder:text-slate-400"
          />
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className={`min-h-[52px] px-5 rounded-xl font-bold text-lg transition-colors ${
              activeTab === 'search'
                ? 'bg-accent-purple text-white'
                : 'bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10'
            }`}
          >
            Buscar no YouTube
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`min-h-[52px] px-5 rounded-xl font-bold text-lg transition-colors ${
              activeTab === 'catalog'
                ? 'bg-accent-purple text-white'
                : 'bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10'
            }`}
          >
            Catálogo Local ({CATALOG.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('url')}
            className={`min-h-[52px] px-5 rounded-xl font-bold text-lg transition-colors ${
              activeTab === 'url'
                ? 'bg-accent-purple text-white'
                : 'bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10'
            }`}
          >
            Colar Link / ID
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Coluna principal: 3 fontes de músicas */}
        <div className="xl:col-span-8 flex flex-col gap-5">
          {/* ABA 1: BUSCA YOUTUBE API */}
          {activeTab === 'search' && (
            <div className="bg-white/5 border border-white/10 rounded-2xl p-5 flex flex-col gap-5">
              <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Nome da música ou artista (adicionamos 'karaoke' automaticamente)..."
                  className="flex-1 min-h-[52px] px-5 rounded-xl bg-black/50 border border-white/20 focus:border-accent-cyan focus:outline-none text-xl text-white placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={searching}
                  className="min-h-[52px] px-7 rounded-xl bg-accent-cyan hover:bg-cyan-300 disabled:opacity-60 text-slate-950 font-bold text-xl transition-colors"
                >
                  {searching ? 'Buscando...' : 'Buscar'}
                </button>
              </form>

              {!apiAvailable && !searchError && (
                <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-100 text-lg flex flex-wrap items-center justify-between gap-3">
                  <span>
                    Busca via API não configurada neste ambiente. Use o Catálogo Local ou cole um link do YouTube.
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('catalog')}
                      className="min-h-[44px] px-4 rounded-xl bg-amber-400 text-slate-950 font-bold text-lg"
                    >
                      Abrir Catálogo
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('url')}
                      className="min-h-[44px] px-4 rounded-xl bg-white/15 text-white font-semibold text-lg"
                    >
                      Colar Link
                    </button>
                  </div>
                </div>
              )}

              {searchError && (
                <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-100 text-lg flex flex-wrap items-center justify-between gap-3">
                  <span>{searchError}</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('catalog')}
                      className="min-h-[44px] px-4 rounded-xl bg-white/15 hover:bg-white/20 text-white font-semibold text-lg"
                    >
                      Ir para o Catálogo
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('url')}
                      className="min-h-[44px] px-4 rounded-xl bg-white/15 hover:bg-white/20 text-white font-semibold text-lg"
                    >
                      Colar Link
                    </button>
                  </div>
                </div>
              )}

              {searchFromCache && searchResults.length > 0 && (
                <p className="text-lg text-slate-400">
                  Resultados carregados do cache local (economia de cota da API).
                </p>
              )}

              {hasSearched && !searching && !searchError && searchResults.length === 0 && (
                <p className="text-xl text-slate-300 py-4">
                  Nenhum vídeo embutível encontrado para "{searchQuery}". Tente outro termo ou use o catálogo.
                </p>
              )}

              {searchResults.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {searchResults.map((track) => (
                    <article
                      key={track.videoId}
                      className="rounded-2xl bg-black/45 border border-white/10 overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        <div className="relative aspect-video bg-slate-900">
                          <img
                            src={track.thumbnailUrl || getYouTubeThumbnailUrl(track.videoId)}
                            alt={track.title}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                          {track.durationSec && (
                            <span className="absolute bottom-2 right-2 px-2.5 py-0.5 rounded-lg bg-black/80 text-white font-mono text-base font-bold">
                              {formatDuration(track.durationSec)}
                            </span>
                          )}
                        </div>
                        <div className="p-3.5">
                          <h3 className="font-bold text-lg text-white line-clamp-2 leading-snug">
                            {track.title}
                          </h3>
                          {track.channel && (
                            <p className="text-lg text-slate-400 truncate mt-1">{track.channel}</p>
                          )}
                        </div>
                      </div>
                      <div className="p-3.5 pt-0">
                        <button
                          type="button"
                          onClick={() => handleAddTrack(track)}
                          className="w-full min-h-[46px] rounded-xl bg-accent-purple hover:bg-purple-500 text-white font-bold text-lg transition-colors"
                        >
                          + Adicionar à fila
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ABA 2: CATÁLOGO CURADO LOCAL */}
          {activeTab === 'catalog' && (
            <div className="bg-white/5 border border-white/10 rounded-2xl p-5 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={catalogFilter}
                  onChange={(e) => setCatalogFilter(e.target.value)}
                  placeholder="Filtrar catálogo por música, artista ou estilo..."
                  className="flex-1 min-h-[50px] px-5 rounded-xl bg-black/50 border border-white/20 focus:border-accent-cyan focus:outline-none text-xl text-white placeholder:text-slate-400"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {availableTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(tag)}
                    className={`min-h-[44px] px-4 rounded-full text-lg font-semibold capitalize transition-colors ${
                      selectedTag === tag
                        ? 'bg-accent-cyan text-slate-950'
                        : 'bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10'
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
                    className="rounded-2xl bg-black/45 border border-white/10 overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="relative aspect-video bg-slate-900">
                        <img
                          src={getYouTubeThumbnailUrl(entry.videoId)}
                          alt={`${entry.title} - ${entry.artist}`}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                        {entry.durationSec && (
                          <span className="absolute bottom-2 right-2 px-2.5 py-0.5 rounded-lg bg-black/80 text-white font-mono text-base font-bold">
                            {formatDuration(entry.durationSec)}
                          </span>
                        )}
                      </div>
                      <div className="p-3.5">
                        <h3 className="font-bold text-xl text-white line-clamp-1">{entry.title}</h3>
                        <p className="text-lg text-accent-cyan line-clamp-1">{entry.artist}</p>
                        <p className="text-lg text-slate-400 line-clamp-1 mt-0.5">{entry.channel}</p>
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
                        className="w-full min-h-[46px] rounded-xl bg-accent-purple hover:bg-purple-500 text-white font-bold text-lg transition-colors"
                      >
                        + Adicionar à fila
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {filteredCatalog.length === 0 && (
                <p className="text-xl text-slate-300 py-4">
                  Nenhuma música no catálogo com esse filtro.
                </p>
              )}
            </div>
          )}

          {/* ABA 3: COLAR URL OU ID DIRETO */}
          {activeTab === 'url' && (
            <form
              onSubmit={handleAddByUrl}
              className="bg-white/5 border border-white/10 rounded-2xl p-6 flex flex-col gap-4"
            >
              <div>
                <h2 className="font-display text-2xl text-white">
                  Colar link ou ID do YouTube
                </h2>
                <p className="text-lg text-slate-300 mt-1">
                  Funciona mesmo sem chave da API ou com cota esgotada.
                </p>
              </div>

              <div>
                <label htmlFor="yt-url-input" className="block text-lg font-semibold text-slate-200 mb-1.5">
                  Link do vídeo ou ID (11 caracteres)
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
                  className="w-full min-h-[52px] px-5 rounded-xl bg-black/50 border border-white/20 focus:border-accent-cyan focus:outline-none text-xl text-white placeholder:text-slate-400"
                />
              </div>

              <div>
                <label htmlFor="yt-title-input" className="block text-lg font-semibold text-slate-200 mb-1.5">
                  Título da música (opcional — tentamos detectar automaticamente)
                </label>
                <input
                  id="yt-title-input"
                  type="text"
                  value={urlTitleInput}
                  onChange={(e) => setUrlTitleInput(e.target.value)}
                  placeholder="Ex: Evidências - Chitãozinho & Xororó"
                  className="w-full min-h-[52px] px-5 rounded-xl bg-black/50 border border-white/20 focus:border-accent-cyan focus:outline-none text-xl text-white placeholder:text-slate-400"
                />
              </div>

              {urlError && (
                <p className="text-lg text-rose-300 bg-rose-500/15 border border-rose-400/30 rounded-xl px-4 py-3">
                  {urlError}
                </p>
              )}

              <div>
                <button
                  type="submit"
                  disabled={addingUrl}
                  className="min-h-[54px] px-8 rounded-xl bg-accent-cyan hover:bg-cyan-300 disabled:opacity-60 text-slate-950 font-bold text-xl transition-colors"
                >
                  {addingUrl ? 'Adicionando...' : '+ Adicionar à fila'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Coluna lateral: Fila reordenável */}
        <aside className="xl:col-span-4 bg-white/5 border border-white/10 rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl text-white">
              Fila ({queue.length})
            </h2>
            {queue.length > 0 && (
              <button
                type="button"
                onClick={onGoToStage}
                className="min-h-[44px] px-4 rounded-xl bg-accent-cyan text-slate-950 font-bold text-lg"
              >
                Ir ao Palco →
              </button>
            )}
          </div>

          <p className="text-lg text-slate-400">
            Arraste os itens para reordenar a sequência da festa.
          </p>

          {queue.length === 0 ? (
            <div className="py-10 text-center rounded-xl bg-black/30 border border-dashed border-white/15 px-4">
              <p className="text-xl text-slate-300">A fila está vazia.</p>
              <p className="text-lg text-slate-400 mt-1">
                Escolha uma música ao lado para começar.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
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
                        ? 'bg-accent-purple/20 border-accent-purple/60'
                        : 'bg-black/45 border-white/10'
                    } ${isOver ? 'ring-2 ring-accent-cyan' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-slate-400 select-none text-xl" title="Arrastar">
                            ⋮⋮
                          </span>
                          <span className="font-bold text-xl text-white truncate">
                            {idx + 1}. {item.singer.name}
                          </span>
                          {isCurrent && (
                            <span className="px-2.5 py-0.5 rounded-md bg-accent-cyan text-slate-950 font-bold text-base shrink-0">
                              Palco
                            </span>
                          )}
                        </div>
                        <p className="text-lg text-slate-300 truncate mt-1 pl-6">
                          {item.track.title}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 pl-6 flex flex-wrap items-center gap-2">
                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={() => onPlayNow(item.id)}
                          className="min-h-[44px] px-3.5 rounded-lg bg-white/10 hover:bg-accent-purple text-white text-lg font-semibold transition-colors"
                        >
                          Tocar agora
                        </button>
                      )}
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => onReorderQueue(idx, idx - 1)}
                          aria-label="Mover para cima"
                          className="min-h-[44px] min-w-[44px] rounded-lg bg-white/5 hover:bg-white/15 text-white text-lg font-bold"
                        >
                          ↑
                        </button>
                      )}
                      {idx < queue.length - 1 && (
                        <button
                          type="button"
                          onClick={() => onReorderQueue(idx, idx + 1)}
                          aria-label="Mover para baixo"
                          className="min-h-[44px] min-w-[44px] rounded-lg bg-white/5 hover:bg-white/15 text-white text-lg font-bold"
                        >
                          ↓
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveFromQueue(item.id)}
                        className="min-h-[44px] px-3.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 text-lg font-semibold ml-auto transition-colors"
                      >
                        Remover
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
