import type { LiveMeterState } from '../hooks/useMicScoring';

type LiveMeterProps = {
  meter: LiveMeterState;
  visible: boolean;
};

/**
 * Medidor de voz ao vivo discreto (seção 3.1 e 6.2):
 * Sobe e desce enquanto a pessoa canta, sem exibir número.
 * Mostra "Calibrando..." nos 3 segundos iniciais.
 * Some automaticamente quando o microfone foi negado ou não existe.
 */
export function LiveMeter({ meter, visible }: LiveMeterProps) {
  if (!visible || meter.micStatus !== 'active') {
    return null;
  }

  const barCount = 12;
  const filledBars = meter.isCalibrating
    ? Math.max(1, Math.round(meter.calibrationProgress * barCount))
    : Math.round(meter.level * barCount);

  return (
    <div
      className="pointer-events-none select-none bg-black/70 backdrop-blur-md border border-white/15 rounded-2xl px-4 py-3 flex flex-col items-center gap-2.5 shadow-2xl"
      aria-label="Medidor de voz ao vivo"
    >
      <span className="text-lg font-semibold tracking-wide text-slate-200">
        {meter.isCalibrating ? 'Calibrando...' : meter.isVoiceActive ? 'Mandando bem!' : 'Voz'}
      </span>

      <div className="flex flex-col-reverse gap-1.5 w-10 h-44 justify-between">
        {Array.from({ length: barCount }).map((_, idx) => {
          const isLit = idx < filledBars;
          let color = 'bg-accent-cyan';
          if (meter.isCalibrating) {
            color = 'bg-amber-400';
          } else if (idx >= 9) {
            color = 'bg-fuchsia-400';
          } else if (idx >= 5) {
            color = 'bg-accent-purple';
          }

          return (
            <div
              key={idx}
              className={`w-full flex-1 rounded-full transition-all duration-100 ${
                isLit ? `${color} opacity-100 shadow-sm` : 'bg-white/15 opacity-50'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
