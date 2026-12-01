import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import type { Badge, Performance } from '../types/karaoke';

type ScoreRevealOverlayProps = {
  performance: Performance;
  hasNextInQueue: boolean;
  onAdvanceNow: () => void;
  onOpenRanking: () => void;
};

const BADGE_STYLES: Record<Badge, { bg: string; label: string }> = {
  AFINADÍSSIMO: { bg: 'from-cyan-400 to-blue-500 text-slate-950', label: 'AFINADÍSSIMO' },
  'FOLE DE GAITA': { bg: 'from-purple-400 to-fuchsia-500 text-white', label: 'FOLE DE GAITA' },
  MARATONISTA: { bg: 'from-emerald-400 to-teal-500 text-slate-950', label: 'MARATONISTA' },
  'ALMA DA FESTA': { bg: 'from-amber-300 to-orange-500 text-slate-950', label: 'ALMA DA FESTA' },
  CORAGEM: { bg: 'from-pink-400 to-rose-500 text-white', label: 'CORAGEM' },
};

type ConfettiPiece = {
  id: number;
  leftPct: number;
  delay: number;
  duration: number;
  color: string;
  rotate: number;
  size: number;
};

function ConfettiBurst() {
  const pieces = useMemo<ConfettiPiece[]>(() => {
    const colors = ['#a855f7', '#22d3ee', '#facc15', '#f472b6', '#34d399', '#ffffff'];
    return Array.from({ length: 44 }, (_, i) => ({
      id: i,
      leftPct: (i * 23 + 7) % 100,
      delay: (i % 9) * 0.08,
      duration: 1.8 + (i % 5) * 0.3,
      color: colors[i % colors.length],
      rotate: (i % 2 === 0 ? 1 : -1) * (180 + (i * 47) % 360),
      size: 10 + (i % 3) * 5,
    }));
  }, []);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {pieces.map((p) => (
        <motion.div
          key={p.id}
          initial={{ y: -30, x: 0, opacity: 1, rotate: 0 }}
          animate={{ y: '105vh', x: (p.id % 2 === 0 ? 1 : -1) * 60, opacity: [1, 1, 0], rotate: p.rotate }}
          transition={{ duration: p.duration, delay: p.delay, ease: 'easeOut' }}
          style={{
            position: 'absolute',
            left: `${p.leftPct}%`,
            width: p.size,
            height: p.size * 0.55,
            backgroundColor: p.color,
            borderRadius: 3,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Overlay de revelação da nota (seção 3.1 e 7):
 * - Contagem animada de 0 até a nota com easing desacelerando
 * - Número em 120px+
 * - Selo entrando depois
 * - Confete apenas acima de 90
 * - Avança automaticamente após 3s (ou 3s após o fim da contagem)
 */
export function ScoreRevealOverlay({
  performance,
  hasNextInQueue,
  onAdvanceNow,
  onOpenRanking,
}: ScoreRevealOverlayProps) {
  const targetScore = performance.score;
  const [displayedScore, setDisplayedScore] = useState(0);
  const [countDone, setCountDone] = useState(targetScore === null);
  const [secondsLeft, setSecondsLeft] = useState(3);

  // Contagem desacelerando de 0 até a nota final
  useEffect(() => {
    if (targetScore === null) {
      setCountDone(true);
      return;
    }

    const durationMs = 1500;
    const start = window.performance.now();
    let rafId = 0;

    const animate = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      // easeOutQuart
      const eased = 1 - Math.pow(1 - t, 4);
      setDisplayedScore(Math.round(targetScore * eased));

      if (t < 1) {
        rafId = window.requestAnimationFrame(animate);
      } else {
        setDisplayedScore(targetScore);
        setCountDone(true);
      }
    };

    rafId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(rafId);
  }, [targetScore]);

  // Avança automaticamente 3 segundos após a revelação
  useEffect(() => {
    if (!countDone) return;

    setSecondsLeft(3);
    const tick = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    const timer = window.setTimeout(() => {
      if (hasNextInQueue) {
        onAdvanceNow();
      }
    }, 3000);

    return () => {
      window.clearInterval(tick);
      window.clearTimeout(timer);
    };
  }, [countDone, hasNextInQueue, onAdvanceNow]);

  const showConfetti = countDone && targetScore !== null && targetScore > 90;
  const badgeMeta = performance.badge ? BADGE_STYLES[performance.badge] : null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-stage/95 backdrop-blur-xl flex flex-col items-center justify-center px-[5vw] py-[5vh] text-center"
    >
      {showConfetti && <ConfettiBurst />}

      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.35 }}
        className="relative z-10 max-w-4xl w-full flex flex-col items-center gap-5"
      >
        <p className="text-2xl font-semibold uppercase tracking-[0.2em] text-accent-cyan">
          Fim da apresentação
        </p>

        <h2 className="font-display text-4xl md:text-5xl text-white leading-tight">
          {performance.singer.name}
        </h2>
        <p className="text-xl text-slate-300 max-w-3xl truncate">
          {performance.track.title}
        </p>

        {targetScore !== null ? (
          <div className="my-2 flex flex-col items-center">
            <motion.div
              animate={countDone ? { scale: [1, 1.07, 1] } : {}}
              transition={{ duration: 0.4 }}
              className="font-display leading-none text-transparent bg-clip-text bg-gradient-to-b from-white via-accent-cyan to-accent-purple drop-shadow-[0_0_40px_rgba(168,85,247,0.55)]"
              style={{ fontSize: 'clamp(124px, 16vw, 196px)' }}
            >
              {displayedScore}
            </motion.div>

            {badgeMeta && countDone && (
              <motion.div
                initial={{ y: 24, opacity: 0, scale: 0.85 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                transition={{ delay: 0.15, type: 'spring', stiffness: 260, damping: 18 }}
                className={`mt-4 px-7 py-2.5 rounded-full font-display text-2xl tracking-wider bg-gradient-to-r ${badgeMeta.bg} shadow-xl`}
              >
                ★ {badgeMeta.label} ★
              </motion.div>
            )}
          </div>
        ) : (
          <div className="my-6 px-8 py-6 rounded-2xl bg-white/5 border border-white/15">
            <p className="font-display text-3xl text-slate-100">Sem microfone</p>
            <p className="text-xl text-slate-300 mt-2">
              Apresentação salva no histórico sem pontuação.
            </p>
          </div>
        )}

        <p className="text-lg text-slate-400 max-w-2xl">
          A nota avalia presença, estabilidade e energia da voz — não compara com a melodia original. É para diversão.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
          {hasNextInQueue ? (
            <button
              type="button"
              onClick={onAdvanceNow}
              className="min-h-[52px] px-8 rounded-2xl bg-accent-purple hover:bg-purple-500 text-white font-bold text-xl shadow-lg shadow-accent-purple/30 transition-colors"
            >
              {countDone ? `Próxima música em ${secondsLeft}s →` : 'Ir para próxima →'}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onOpenRanking}
                className="min-h-[52px] px-8 rounded-2xl bg-accent-cyan hover:bg-cyan-300 text-slate-950 font-bold text-xl transition-colors"
              >
                Ver Ranking da Festa
              </button>
              <button
                type="button"
                onClick={onAdvanceNow}
                className="min-h-[52px] px-7 rounded-2xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xl transition-colors"
              >
                Voltar ao Palco
              </button>
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
