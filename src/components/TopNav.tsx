import type { AppMode, Strictness } from '../types/karaoke';
import type { MicStatus } from '../hooks/useMicScoring';

type TopNavProps = {
  mode: AppMode;
  onSelectMode: (mode: AppMode) => void;
  queueCount: number;
  historyCount: number;
  micStatus: MicStatus;
  onRequestMic: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  strictness: Strictness;
  onToggleStrictness: () => void;
  /** Oculta o logo pequeno do cabeçalho quando o logo principal está em tela cheia na abertura do Palco */
  hideHeaderLogo?: boolean;
  compact?: boolean;
};

export function TopNav({
  mode,
  onSelectMode,
  queueCount,
  historyCount,
  micStatus,
  onRequestMic,
  isFullscreen,
  onToggleFullscreen,
  strictness,
  onToggleStrictness,
  hideHeaderLogo = false,
  compact = false,
}: TopNavProps) {
  const navTab = (target: AppMode, label: string, count?: number, shortcut?: string) => {
    const active = mode === target;
    return (
      <button
        type="button"
        onClick={() => onSelectMode(target)}
        className={`relative min-h-[46px] px-4 text-lg font-semibold transition-colors flex items-center gap-2.5 ${
          active ? 'text-white' : 'text-muted hover:text-white'
        }`}
      >
        <span>{label}</span>
        {typeof count === 'number' && count > 0 && (
          <span
            className={`tabular-nums px-2 py-0.5 rounded-md text-base font-bold ${
              active
                ? 'bg-brand-cyan/20 text-brand-cyan'
                : 'bg-white/[0.07] text-slate-300'
            }`}
          >
            {count}
          </span>
        )}
        {shortcut && (
          <kbd className="hidden xl:inline-block px-1.5 py-0.5 rounded border border-white/15 bg-white/[0.04] text-muted text-base font-mono leading-none">
            {shortcut}
          </kbd>
        )}
        {active && (
          <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-brand-magenta" />
        )}
      </button>
    );
  };

  const micMeta = (() => {
    switch (micStatus) {
      case 'active':
        return {
          text: 'Mic ativo',
          dot: 'bg-emerald-400',
          cls: 'border-emerald-400/30 text-emerald-200 bg-emerald-500/[0.07]',
        };
      case 'requesting':
        return {
          text: 'Ativando mic',
          dot: 'bg-amber-400 animate-pulse',
          cls: 'border-amber-400/30 text-amber-200 bg-amber-500/[0.07]',
        };
      case 'denied':
      case 'unavailable':
        return {
          text: 'Sem mic',
          dot: 'bg-slate-500',
          cls: 'border-white/10 text-muted bg-white/[0.03]',
        };
      default:
        return {
          text: 'Ativar mic',
          dot: 'bg-brand-cyan',
          cls: 'border-brand-cyan/35 text-brand-cyan bg-brand-cyan/[0.06] hover:bg-brand-cyan/15',
        };
    }
  })();

  return (
    <header
      className={`relative ${hideHeaderLogo ? 'z-20' : ''} w-full flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] ${
        compact ? 'pb-2.5' : 'pb-3.5'
      }`}
    >
      <div className="flex items-center gap-6">
        {!hideHeaderLogo && (
          <button
            type="button"
            onClick={() => onSelectMode('stage')}
            aria-label="Karaokê do Teotônio — Ir para o Palco"
            className="min-h-[46px] flex items-center focus:outline-none"
          >
            <img
              src="/brand/logo-header.webp"
              alt="Karaokê do Teotônio"
              width={480}
              height={327}
              className="brand-img h-[40px] w-auto select-none"
            />
          </button>
        )}

        <nav className="flex items-center gap-1" aria-label="Navegação principal">
          {navTab('stage', 'Palco')}
          {navTab('queue', 'Fila e Busca', queueCount)}
          {navTab('ranking', 'Ranking', historyCount, 'R')}
        </nav>
      </div>

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onToggleStrictness}
          title="Sensibilidade do microfone: Caixa aberta tolera melhor o som da sala"
          className="min-h-[44px] px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-200 text-lg font-medium transition-colors"
        >
          <span className="text-muted">Som:</span>{' '}
          <span className="text-white font-semibold">
            {strictness === 'leniente' ? 'Caixa aberta' : 'Headset'}
          </span>
        </button>

        <button
          type="button"
          onClick={onRequestMic}
          disabled={micStatus === 'active' || micStatus === 'requesting'}
          className={`min-h-[44px] px-4 rounded-xl border text-lg font-medium flex items-center gap-2.5 transition-colors disabled:cursor-default ${micMeta.cls}`}
        >
          <span className={`w-2.5 h-2.5 rounded-full ${micMeta.dot}`} />
          <span>{micMeta.text}</span>
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Sair da tela cheia' : 'Ativar tela cheia'}
          className="min-h-[44px] px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-100 text-lg font-medium flex items-center gap-2 transition-colors"
        >
          <svg
            className="w-5 h-5 text-muted"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {isFullscreen ? (
              <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
            ) : (
              <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
            )}
          </svg>
          <span>{isFullscreen ? 'Sair' : 'Tela cheia'}</span>
        </button>
      </div>
    </header>
  );
}
