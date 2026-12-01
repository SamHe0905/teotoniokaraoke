import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import type { Badge, Performance, Session } from '../types/karaoke';

type RankingViewProps = {
  session: Session;
  onEndSession: () => void;
  onBackToStage: () => void;
};

const BADGE_PILL: Record<Badge, string> = {
  AFINADÍSSIMO: 'bg-cyan-400/20 text-cyan-200 border-cyan-400/40',
  'FOLE DE GAITA': 'bg-purple-400/20 text-purple-200 border-purple-400/40',
  MARATONISTA: 'bg-emerald-400/20 text-emerald-200 border-emerald-400/40',
  'ALMA DA FESTA': 'bg-amber-400/20 text-amber-200 border-amber-400/40',
  CORAGEM: 'bg-pink-400/20 text-pink-200 border-pink-400/40',
};

export function RankingView({ session, onEndSession, onBackToStage }: RankingViewProps) {
  const [confirmEnd, setConfirmEnd] = useState(false);

  const sortedPerformances = useMemo(() => {
    return [...session.history].sort((a, b) => {
      const scoreA = a.score ?? -1;
      const scoreB = b.score ?? -1;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return b.playedAt - a.playedAt;
    });
  }, [session.history]);

  const scoredOnly = useMemo(
    () => sortedPerformances.filter((p): p is Performance & { score: number } => p.score !== null),
    [sortedPerformances],
  );

  const podium = scoredOnly.slice(0, 3);

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      sessionId: session.id,
      startedAt: new Date(session.startedAt).toISOString(),
      strictness: session.strictness,
      ranking: sortedPerformances,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.download = `confra-karaoke-ranking-${dateStamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Ordem visual do pódio: 2º (esquerda), 1º (centro), 3º (direita)
  const podiumSlots = [
    { rank: 2, item: podium[1], heightClass: 'min-h-[210px]', ring: 'border-slate-300/40 from-slate-300/20 to-slate-500/10', medal: '🥈 2º' },
    { rank: 1, item: podium[0], heightClass: 'min-h-[260px]', ring: 'border-amber-300/60 from-amber-300/25 to-purple-500/20', medal: '🥇 1º' },
    { rank: 3, item: podium[2], heightClass: 'min-h-[185px]', ring: 'border-orange-400/40 from-orange-400/20 to-amber-700/10', medal: '🥉 3º' },
  ];

  return (
    <div className="flex-1 flex flex-col gap-6 pb-10">
      {/* Cabeçalho e ações */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl md:text-5xl text-white">
            Ranking da Festa
          </h1>
          <p className="text-lg text-slate-400 mt-1">
            A nota avalia presença, estabilidade e energia da voz — não compara com a melodia original. É para diversão.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            disabled={session.history.length === 0}
            className="min-h-[48px] px-5 rounded-xl bg-accent-cyan hover:bg-cyan-300 disabled:opacity-40 text-slate-950 font-bold text-lg transition-colors"
          >
            Exportar resultados (JSON)
          </button>

          {!confirmEnd ? (
            <button
              type="button"
              onClick={() => setConfirmEnd(true)}
              className="min-h-[48px] px-5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 font-bold text-lg transition-colors"
            >
              Encerrar sessão
            </button>
          ) : (
            <div className="flex items-center gap-2 bg-rose-500/20 border border-rose-400/50 rounded-xl p-1.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmEnd(false);
                  onEndSession();
                }}
                className="min-h-[44px] px-4 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-bold text-lg"
              >
                Confirmar zerar tudo
              </button>
              <button
                type="button"
                onClick={() => setConfirmEnd(false)}
                className="min-h-[44px] px-4 rounded-lg bg-white/10 text-white font-semibold text-lg"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>

      {session.history.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-16 bg-white/5 border border-white/10 rounded-3xl gap-5">
          <p className="font-display text-3xl text-white">Nenhuma apresentação ainda</p>
          <p className="text-xl text-slate-300">
            Quando a primeira música terminar, o pódio e o ranking aparecem aqui.
          </p>
          <button
            type="button"
            onClick={onBackToStage}
            className="min-h-[52px] px-7 rounded-2xl bg-accent-purple hover:bg-purple-500 text-white font-bold text-xl"
          >
            Voltar ao Palco
          </button>
        </div>
      ) : (
        <>
          {/* Pódio animado (1º, 2º, 3º) */}
          {podium.length > 0 && (
            <section className="grid grid-cols-1 md:grid-cols-3 gap-5 items-end pt-2">
              {podiumSlots.map((slot, idx) => {
                if (!slot.item) {
                  return <div key={slot.rank} className="hidden md:block" />;
                }
                return (
                  <motion.div
                    key={slot.item.id}
                    initial={{ y: 36, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: idx * 0.12, type: 'spring', stiffness: 190, damping: 20 }}
                    className={`rounded-3xl bg-gradient-to-b ${slot.ring} border p-6 flex flex-col justify-between gap-4 shadow-2xl ${slot.heightClass}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-2xl text-white">{slot.medal}</span>
                      {slot.item.badge && (
                        <span
                          className={`px-3 py-1 rounded-full border text-base font-bold ${BADGE_PILL[slot.item.badge]}`}
                        >
                          {slot.item.badge}
                        </span>
                      )}
                    </div>

                    <div>
                      <h2 className="font-display text-3xl text-white truncate">
                        {slot.item.singer.name}
                      </h2>
                      <p className="text-lg text-slate-200 truncate mt-1">
                        {slot.item.track.title}
                      </p>
                    </div>

                    <div className="font-display text-6xl text-accent-cyan leading-none">
                      {slot.item.score}
                      <span className="text-2xl text-slate-400 font-sans font-semibold ml-1">
                        /100
                      </span>
                    </div>
                  </motion.div>
                );
              })}
            </section>
          )}

          {/* Tabela completa da sessão */}
          <section className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 bg-black/40 text-slate-300 text-lg uppercase tracking-wider">
                    <th className="py-4 px-5">#</th>
                    <th className="py-4 px-5">Cantor</th>
                    <th className="py-4 px-5">Música</th>
                    <th className="py-4 px-5">Nota</th>
                    <th className="py-4 px-5">Destaque</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-xl">
                  {sortedPerformances.map((perf, idx) => (
                    <tr key={perf.id} className="hover:bg-white/5 transition-colors">
                      <td className="py-4 px-5 font-display text-slate-400">{idx + 1}</td>
                      <td className="py-4 px-5 font-bold text-white">{perf.singer.name}</td>
                      <td className="py-4 px-5 text-slate-200 max-w-md truncate">
                        {perf.track.title}
                      </td>
                      <td className="py-4 px-5">
                        {perf.status === 'scored' && perf.score !== null ? (
                          <span className="font-display text-3xl text-accent-cyan">
                            {perf.score}
                          </span>
                        ) : perf.status === 'unembeddable' ? (
                          <span className="px-3 py-1 rounded-lg bg-rose-500/20 text-rose-200 text-lg font-semibold">
                            Não embutível
                          </span>
                        ) : (
                          <span className="px-3 py-1 rounded-lg bg-white/10 text-slate-300 text-lg font-semibold">
                            Sem microfone
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-5">
                        {perf.badge ? (
                          <span
                            className={`inline-block px-3.5 py-1 rounded-full border text-lg font-bold ${BADGE_PILL[perf.badge]}`}
                          >
                            {perf.badge}
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
