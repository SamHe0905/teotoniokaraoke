import type { LiveMeterState } from '../hooks/useMicScoring';

type LiveMeterProps = {
  meter: LiveMeterState;
  visible: boolean;
};

/**
 * Medidor de voz ao vivo discreto (seções 3.1 e 6.2):
 * Sobe e desce enquanto a pessoa canta, sem número.
 * Mostra "Calibrando..." nos 3 segundos iniciais.
 * Some quando o microfone foi negado ou não existe.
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
      className="pointer-events-none select-none bg-[#0a0a0f]/80 border border-white/15 rounded-2xl px-3.5 py-3 flex flex-col items-center gap-2.5 shadow-2xl"
      aria-label="Medidor de voz ao vivo"
    >
      <span className="text-base font-semibold tracking-wide text-slate-200 whitespace-nowrap">
        {meter.isCalibrating ? 'Calibrando...' : meter.isVoiceActive ? 'No tom' : 'Voz'}
      </span>

      <div className="flex flex-col-reverse gap-1.5 w-8 h-44 justify-between">
        {Array.from({ length: barCount }).map((_, idx) => {
          const isLit = idx < filledBars;
          let color = 'bg-brand-cyan';
          if (meter.isCalibrating) {
            color = 'bg-amber-400';
          } else if (idx >= 8) {
            color = 'bg-brand-magenta';
          }

          return (
            <div
              key={idx}
              className={`w-full flex-1 rounded-sm transition-all duration-100 ${
                isLit ? `${color} opacity-100` : 'bg-white/10 opacity-60'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
