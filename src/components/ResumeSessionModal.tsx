import type { Session } from '../types/karaoke';

type ResumeSessionModalProps = {
  session: Session;
  onResume: () => void;
  onStartFresh: () => void;
};

export function ResumeSessionModal({
  session,
  onResume,
  onStartFresh,
}: ResumeSessionModalProps) {
  const startedLabel = new Date(session.startedAt).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6">
      <div className="max-w-xl w-full bg-surface border border-white/15 rounded-2xl p-8 shadow-2xl flex flex-col gap-5">
        <span className="text-base uppercase tracking-[0.2em] text-brand-cyan font-semibold">
          Sessão salva encontrada
        </span>
        <h2 className="font-display text-3xl text-white">
          Retomar sessão de hoje?
        </h2>
        <p className="text-xl text-slate-300">
          Iniciada em <strong className="text-white">{startedLabel}</strong>, com{' '}
          <strong className="text-white tabular-nums">{session.queue.length}</strong> na fila e{' '}
          <strong className="text-white tabular-nums">{session.history.length}</strong> no ranking.
        </p>

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={onResume}
            className="flex-1 min-h-[52px] px-6 rounded-xl bg-white hover:bg-brand-cyan text-stage font-bold text-xl transition-colors"
          >
            Retomar sessão
          </button>
          <button
            type="button"
            onClick={onStartFresh}
            className="min-h-[52px] px-6 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 text-slate-200 font-semibold text-xl transition-colors"
          >
            Começar nova
          </button>
        </div>
      </div>
    </div>
  );
}
