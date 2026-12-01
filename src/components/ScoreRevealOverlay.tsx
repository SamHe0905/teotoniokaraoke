import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import type { Badge, Performance } from '../types/karaoke';

type ScoreRevealOverlayProps = {
  performance: Performance;
  hasNextInQueue: boolean;
  onAdvanceNow: () => void;
  onOpenRanking: () => void;
};

const BADGE_STYLES: Record<Badge, { cls: string; label: string }> = {
  AFINADÍSSIMO: {
    cls: 'border-brand-cyan/70 bg-brand-cyan/15 text-brand-cyan shadow-[0_0_24px_rgba(36,226,245,0.25)]',
    label: 'AFINADÍSSIMO',
  },
  'FOLE DE GAITA': {
    cls: 'border-brand-magenta/70 bg-brand-magenta/15 text-brand-magenta shadow-[0_0_24px_rgba(236,61,184,0.25)]',
    label: 'FOLE DE GAITA',
  },
  MARATONISTA: {
    cls: 'border-emerald-400/70 bg-emerald-400/15 text-emerald-300 shadow-[0_0_24px_rgba(52,211,153,0.22)]',
    label: 'MARATONISTA',
  },
  'ALMA DA FESTA': {
    cls: 'border-amber-300/70 bg-amber-300/15 text-amber-200 shadow-[0_0_24px_rgba(252,211,77,0.22)]',
    label: 'ALMA DA FESTA',
  },
  CORAGEM: {
    cls: 'border-rose-400/70 bg-rose-400/15 text-rose-200 shadow-[0_0_24px_rgba(251,113,133,0.22)]',
    label: 'CORAGEM',
  },
};

function getScoreReaction(score: number): string {
  if (score >= 95) return 'Show histórico!';
  if (score >= 88) return 'A plateia foi ao delírio!';
  if (score >= 76) return 'Mandou muito bem no palco!';
  if (score >= 60) return 'Entrou no clima da festa!';
  if (score >= 25) return 'Solta mais a voz na próxima!';
  return 'Faltou cantar no microfone!';
}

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
    const colors = ['#ec3db8', '#24e2f5', '#f8fafc', '#fbbf24'];
    return Array.from({ length: 48 }, (_, i) => ({
      id: i,
      leftPct: (i * 23 + 7) % 100,
      delay: (i % 9) * 0.08,
      duration: 1.9 + (i % 5) * 0.28,
      color: colors[i % colors.length],
      rotate: (i % 2 === 0 ? 1 : -1) * (180 + ((i * 47) % 360)),
      size: 9 + (i % 3) * 4,
    }));
  }, []);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {pieces.map((p) => (
        <motion.div
          key={p.id}
          initial={{ y: -24, x: 0, opacity: 1, rotate: 0 }}
          animate={{
            y: '105vh',
            x: (p.id % 2 === 0 ? 1 : -1) * 56,
            opacity: [1, 1, 0],
            rotate: p.rotate,
          }}
          transition={{ duration: p.duration, delay: p.delay, ease: 'easeOut' }}
          style={{
            position: 'absolute',
            left: `${p.leftPct}%`,
            width: p.size,
            height: p.size * 0.45,
            backgroundColor: p.color,
            borderRadius: 2,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Revelação da nota no fim da música (100% opaca sobre o vídeo, sem logo — momento do cantor).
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

  const breakdownRows = performance.breakdown
    ? [
        { label: 'Presença', value: performance.breakdown.presence },
        { label: 'Estabilidade', value: performance.breakdown.stability },
        { label: 'Alcance', value: performance.breakdown.range },
        { label: 'Constância', value: performance.breakdown.consistency },
        { label: 'Energia', value: performance.breakdown.energy },
      ]
    : [];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center px-[5vw] py-[5vh] text-center"
      style={{
        backgroundColor: '#07070c',
        backgroundImage:
          'radial-gradient(ellipse 65% 55% at 50% 42%, rgba(236, 61, 184, 0.16), transparent 62%), radial-gradient(ellipse 55% 45% at 50% 60%, rgba(36, 226, 245, 0.12), transparent 68%)',
      }}
    >
      {showConfetti && <ConfettiBurst />}

      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="relative z-10 max-w-4xl w-full flex flex-col items-center gap-4"
      >
        <p className="text-base font-semibold uppercase tracking-[0.28em] text-brand-cyan">
          Nota da apresentação
        </p>

        <h2 className="font-display text-4xl md:text-6xl text-white leading-tight">
          {performance.singer.name}
        </h2>
        <p className="text-xl text-slate-300 max-w-3xl truncate">
          {performance.track.title}
        </p>

        {targetScore !== null ? (
          <div className="my-2 flex flex-col items-center">
            <motion.div
              animate={countDone ? { scale: [1, 1.05, 1] } : {}}
              transition={{ duration: 0.35 }}
              className="font-display tabular-nums leading-none text-white"
              style={{
                fontSize: 'clamp(132px, 15vw, 196px)',
                textShadow:
                  targetScore >= 90
                    ? '0 0 56px rgba(36, 226, 245, 0.55)'
                    : '0 0 44px rgba(236, 61, 184, 0.45)',
              }}
            >
              {displayedScore}
            </motion.div>

            {countDone && (
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-2xl font-semibold text-slate-200 mt-1"
              >
                {getScoreReaction(targetScore)}
              </motion.p>
            )}

            {badgeMeta && countDone && (
              <motion.div
                initial={{ y: 18, opacity: 0, scale: 0.9 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                transition={{ delay: 0.1, type: 'spring', stiffness: 260, damping: 20 }}
                className={`mt-4 px-7 py-2 rounded-full border-2 font-display text-xl tracking-[0.14em] ${badgeMeta.cls}`}
              >
                {badgeMeta.label}
              </motion.div>
            )}

            {breakdownRows.length > 0 && countDone && (
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.18 }}
                className="mt-6 w-full max-w-2xl grid grid-cols-5 gap-3 bg-white/[0.04] border border-white/10 rounded-2xl p-4"
              >
                {breakdownRows.map((row) => (
                  <div key={row.label} className="flex flex-col items-center gap-2">
                    <span className="text-sm font-medium text-muted">{row.label}</span>
                    <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-brand-magenta to-brand-cyan"
                        style={{ width: `${Math.round(row.value * 100)}%` }}
                      />
                    </div>
                    <span className="text-base font-bold text-white tabular-nums">
                      {Math.round(row.value * 100)}%
                    </span>
                  </div>
                ))}
              </motion.div>
            )}
          </div>
        ) : (
          <div className="my-6 px-8 py-6 rounded-2xl bg-surface border border-white/10">
            <p className="font-display text-3xl text-white">Sem microfone</p>
            <p className="text-xl text-muted mt-2">
              Apresentação salva no histórico sem pontuação.
            </p>
          </div>
        )}

        <p className="text-base text-muted max-w-2xl mt-1">
          A nota avalia presença, estabilidade e energia da voz — não compara com a melodia original. É para diversão.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-3.5">
          {hasNextInQueue ? (
            <button
              type="button"
              onClick={onAdvanceNow}
              className="min-h-[54px] px-9 rounded-xl bg-white hover:bg-brand-cyan text-stage font-bold text-xl transition-colors tabular-nums shadow-xl"
            >
              {countDone ? `Próxima música em ${secondsLeft}s` : 'Ir para próxima'}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onOpenRanking}
                className="min-h-[54px] px-9 rounded-xl bg-white hover:bg-brand-cyan text-stage font-bold text-xl transition-colors shadow-xl"
              >
                Ver Ranking
              </button>
              <button
                type="button"
                onClick={onAdvanceNow}
                className="min-h-[54px] px-7 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-white font-semibold text-xl transition-colors"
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
