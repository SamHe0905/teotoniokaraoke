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
  compact = false,
}: TopNavProps) {
  const navBtn = (target: AppMode, label: string, count?: number, shortcut?: string) => {
    const active = mode === target;
    return (
      <button
        type="button"
        onClick={() => onSelectMode(target)}
        className={`min-h-[46px] px-5 rounded-xl font-semibold text-lg transition-all flex items-center gap-2.5 ${
          active
            ? 'bg-accent-purple text-white shadow-lg shadow-accent-purple/30'
            : 'bg-white/5 text-slate-200 hover:bg-white/10 border border-white/10'
        }`}
      >
        <span>{label}</span>
        {typeof count === 'number' && count > 0 && (
          <span
            className={`px-2.5 py-0.5 rounded-full text-base font-bold ${
              active ? 'bg-black/30 text-white' : 'bg-accent-cyan/20 text-accent-cyan'
            }`}
          >
            {count}
          </span>
        )}
        {shortcut && (
          <kbd className="hidden xl:inline-block px-2 py-0.5 rounded bg-black/35 text-slate-300 text-base font-mono">
            {shortcut}
          </kbd>
        )}
      </button>
    );
  };

  const micLabel = () => {
    switch (micStatus) {
      case 'active':
        return { text: 'Mic ativo', dot: 'bg-emerald-400', cls: 'border-emerald-400/40 text-emerald-200' };
      case 'requesting':
        return { text: 'Ativando mic...', dot: 'bg-amber-400 animate-pulse', cls: 'border-amber-400/40 text-amber-200' };
      case 'denied':
        return { text: 'Sem mic', dot: 'bg-slate-400', cls: 'border-white/15 text-slate-300' };
      case 'unavailable':
        return { text: 'Sem mic', dot: 'bg-slate-400', cls: 'border-white/15 text-slate-300' };
      default:
        return { text: 'Ativar mic', dot: 'bg-accent-cyan', cls: 'border-accent-cyan/40 text-accent-cyan hover:bg-accent-cyan/10' };
    }
  };

  const mic = micLabel();

  return (
    <header
      className={`w-full flex flex-wrap items-center justify-between gap-4 ${
        compact ? 'py-2' : 'py-3'
      }`}
    >
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => onSelectMode('stage')}
          className="flex items-center gap-3 text-left min-h-[46px] group"
        >
          <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-accent-purple to-accent-cyan flex items-center justify-center font-display text-xl text-white shadow-lg shadow-accent-purple/30">
            K
          </span>
          <span className="font-display text-2xl tracking-wide text-white group-hover:text-accent-cyan transition-colors">
            CONFRA KARAOKÊ
          </span>
        </button>

        <nav className="flex items-center gap-2.5" aria-label="Navegação principal">
          {navBtn('stage', 'Palco')}
          {navBtn('queue', 'Fila / Buscar', queueCount)}
          {navBtn('ranking', 'Ranking', historyCount, 'R')}
        </nav>
      </div>

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onToggleStrictness}
          title="Modo de sensibilidade do microfone: Leniente tolera melhor o som da caixa"
          className="min-h-[46px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-lg font-medium transition-colors"
        >
          Som: <span className="text-accent-cyan font-semibold">{strictness === 'leniente' ? 'Caixa aberta' : 'Headset'}</span>
        </button>

        <button
          type="button"
          onClick={onRequestMic}
          disabled={micStatus === 'active' || micStatus === 'requesting'}
          className={`min-h-[46px] px-4 rounded-xl bg-white/5 border text-lg font-medium flex items-center gap-2.5 transition-colors disabled:cursor-default ${mic.cls}`}
        >
          <span className={`w-3 h-3 rounded-full ${mic.dot}`} />
          <span>{mic.text}</span>
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          className="min-h-[46px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-100 text-lg font-medium transition-colors"
        >
          {isFullscreen ? 'Sair Tela Cheia' : 'Tela Cheia'}
        </button>
      </div>
    </header>
  );
}
