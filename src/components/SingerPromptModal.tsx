import { useEffect, useRef, useState } from 'react';

type SingerPromptModalProps = {
  trackTitle: string;
  initialName?: string;
  knownSingers: string[];
  actionLabel?: string;
  onConfirm: (singerName: string) => void;
  onCancel: () => void;
};

/**
 * Modal rápido para identificar quem vai cantar uma música antes de adicionar à fila / subir ao palco,
 * ou para editar o nome de quem está cantando.
 */
export function SingerPromptModal({
  trackTitle,
  initialName = '',
  knownSingers,
  actionLabel = 'Confirmar',
  onConfirm,
  onCancel,
}: SingerPromptModalProps) {
  const [name, setName] = useState(initialName);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) return;
    onConfirm(cleaned);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6"
      onClick={onCancel}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="max-w-xl w-full bg-[#12121d] border border-white/15 rounded-2xl overflow-hidden shadow-2xl"
      >
        <div className="h-[3px] w-full bg-gradient-to-r from-brand-magenta to-brand-cyan" />

        <div className="p-7 flex flex-col gap-5">
          <div>
            <p className="text-sm uppercase tracking-[0.2em] text-brand-cyan font-semibold">
              Identificar cantor para o ranking
            </p>
            <h2 className="font-display text-3xl text-white mt-1">
              Quem vai cantar?
            </h2>
            <p className="text-lg text-slate-300 mt-1 line-clamp-2">
              {trackTitle}
            </p>
          </div>

          <input
            ref={inputRef}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Digite o nome do cantor ou dupla..."
            className="w-full min-h-[56px] px-5 rounded-xl bg-stage border border-white/20 focus:border-brand-cyan focus:outline-none text-2xl text-white placeholder:text-slate-500"
          />

          {knownSingers.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-sm text-muted">Ou selecione quem já está na festa:</span>
              <div className="flex flex-wrap gap-2">
                {knownSingers.map((singer) => (
                  <button
                    key={singer}
                    type="button"
                    onClick={() => onConfirm(singer)}
                    className="min-h-[42px] px-4 rounded-full bg-white/[0.07] hover:bg-brand-cyan hover:text-stage text-white font-semibold text-base transition-colors"
                  >
                    {singer}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[48px] px-5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 font-semibold text-lg transition-colors"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={!name.trim()}
              className="min-h-[48px] px-8 rounded-xl bg-white hover:bg-brand-cyan disabled:opacity-40 text-stage font-bold text-lg transition-colors"
            >
              {actionLabel}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
