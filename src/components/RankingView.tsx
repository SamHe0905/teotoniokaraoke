import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import type { Badge, Performance, Session } from '../types/karaoke';
import { SingerPromptModal } from './SingerPromptModal';

type RankingViewProps = {
  session: Session;
  knownSingers: string[];
  onUpdatePerformanceSinger: (performanceId: string, singerName: string) => void;
  onEndSession: () => void;
  onBackToStage: () => void;
};

const BADGE_PILL: Record<Badge, string> = {
  AFINADÍSSIMO: 'bg-brand-cyan/15 text-brand-cyan border-brand-cyan/45',
  'FOLE DE GAITA': 'bg-brand-magenta/15 text-brand-magenta border-brand-magenta/45',
  MARATONISTA: 'bg-emerald-400/15 text-emerald-300 border-emerald-400/45',
  'ALMA DA FESTA': 'bg-amber-300/15 text-amber-200 border-amber-300/45',
  CORAGEM: 'bg-rose-400/15 text-rose-200 border-rose-400/45',
};

export function RankingView({
  session,
  knownSingers,
  onUpdatePerformanceSinger,
  onEndSession,
  onBackToStage,
}: RankingViewProps) {
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [rankingMode, setRankingMode] = useState<'all' | 'by-singer'>('all');
  const [editingPerf, setEditingPerf] = useState<Performance | null>(null);

  const sortedPerformances = useMemo(() => {
    return [...session.history].sort((a, b) => {
      const scoreA = a.score ?? -1;
      const scoreB = b.score ?? -1;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return b.playedAt - a.playedAt;
    });
  }, [session.history]);

  // Melhor apresentação de cada cantor (evita repetir a mesma pessoa 3x no pódio quando selecionado)
  const bestBySinger = useMemo(() => {
    const map = new Map<string, Performance>();
    for (const perf of sortedPerformances) {
      const key = perf.singer.name.trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, perf);
      }
    }
    return [...map.values()];
  }, [sortedPerformances]);

  const displayedRows = rankingMode === 'by-singer' ? bestBySinger : sortedPerformances;

  const scoredOnly = useMemo(
    () => displayedRows.filter((p): p is Performance & { score: number } => p.score !== null),
    [displayedRows],
  );

  const podium = scoredOnly.slice(0, 3);

  const handleExportJson = () => {
    const payload = {
      app: 'Karaokê do Teotônio',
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
    a.download = `karaoke-do-teotonio-ranking-${dateStamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Pódio escalonado: 2º (esquerda), 1º (centro), 3º (direita) — sem logo
  const podiumSlots = [
    {
      rank: '02',
      item: podium[1],
      heightClass: 'min-h-[220px]',
      topBar: 'bg-slate-300',
      rankColor: 'text-slate-300',
      glow: '',
    },
    {
      rank: '01',
      item: podium[0],
      heightClass: 'min-h-[275px]',
      topBar: 'bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400',
      rankColor: 'text-amber-300',
      glow: 'shadow-[0_0_45px_rgba(251,191,36,0.12)] border-amber-300/40',
    },
    {
      rank: '03',
      item: podium[2],
      heightClass: 'min-h-[195px]',
      topBar: 'bg-orange-400',
      rankColor: 'text-orange-300',
      glow: '',
    },
  ];

  return (
    <div className="flex-1 flex flex-col gap-7 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl md:text-5xl text-white">
            Ranking da Festa
          </h1>
          <p className="text-lg text-muted mt-1.5">
            A nota avalia presença, estabilidade e energia da voz — não compara com a melodia original. É para diversão.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {session.history.length > 0 && (
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#11111b] border border-white/10">
              <button
                type="button"
                onClick={() => setRankingMode('all')}
                className={`min-h-[42px] px-4 rounded-lg text-base font-semibold transition-colors ${
                  rankingMode === 'all' ? 'bg-white text-stage' : 'text-slate-300 hover:text-white'
                }`}
              >
                Por música
              </button>
              <button
                type="button"
                onClick={() => setRankingMode('by-singer')}
                className={`min-h-[42px] px-4 rounded-lg text-base font-semibold transition-colors ${
                  rankingMode === 'by-singer'
                    ? 'bg-white text-stage'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Melhor por cantor
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleExportJson}
            disabled={session.history.length === 0}
            className="min-h-[48px] px-5 rounded-xl bg-white hover:bg-brand-cyan disabled:opacity-40 text-stage font-bold text-lg transition-colors"
          >
            Exportar resultados (JSON)
          </button>

          {!confirmEnd ? (
            <button
              type="button"
              onClick={() => setConfirmEnd(true)}
              className="min-h-[48px] px-5 rounded-xl bg-white/[0.06] hover:bg-rose-500/20 border border-white/12 hover:border-rose-400/40 text-slate-200 hover:text-rose-200 font-semibold text-lg transition-colors"
            >
              Encerrar sessão
            </button>
          ) : (
            <div className="flex items-center gap-2 bg-rose-500/15 border border-rose-400/45 rounded-xl p-1.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmEnd(false);
                  onEndSession();
                }}
                className="min-h-[44px] px-4 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-bold text-base"
              >
                Confirmar zerar tudo
              </button>
              <button
                type="button"
                onClick={() => setConfirmEnd(false)}
                className="min-h-[44px] px-4 rounded-lg bg-white/10 text-white font-semibold text-base"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>

      {session.history.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-16 bg-[#11111b] border border-white/10 rounded-2xl gap-5">
          <p className="font-display text-3xl text-white">Nenhuma apresentação ainda</p>
          <p className="text-xl text-muted">
            Assim que a primeira música terminar, o pódio e o placar aparecem aqui.
          </p>
          <button
            type="button"
            onClick={onBackToStage}
            className="min-h-[52px] px-8 rounded-xl bg-white hover:bg-brand-cyan text-stage font-bold text-xl transition-colors"
          >
            Voltar ao Palco
          </button>
        </div>
      ) : (
        <>
          {/* Pódio animado */}
          {podium.length > 0 && (
            <section className="grid grid-cols-1 md:grid-cols-3 gap-5 items-end pt-2">
              {podiumSlots.map((slot, idx) => {
                if (!slot.item) {
                  return <div key={slot.rank} className="hidden md:block" />;
                }
                return (
                  <motion.div
                    key={slot.item.id}
                    initial={{ y: 30, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: idx * 0.1, type: 'spring', stiffness: 200, damping: 22 }}
                    className={`relative overflow-hidden rounded-2xl bg-[#11111b] border border-white/12 flex flex-col justify-between ${slot.heightClass} ${slot.glow}`}
                  >
                    <div className={`h-1.5 w-full ${slot.topBar}`} />
                    <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`font-display text-3xl tabular-nums ${slot.rankColor}`}>
                          {slot.rank}
                        </span>
                        {slot.item.badge && (
                          <span
                            className={`px-3 py-1 rounded-full border text-xs font-bold tracking-wider ${BADGE_PILL[slot.item.badge]}`}
                          >
                            {slot.item.badge}
                          </span>
                        )}
                      </div>

                      <div>
                        <h2 className="font-display text-3xl text-white truncate">
                          {slot.item.singer.name}
                        </h2>
                        <p className="text-lg text-slate-300 truncate mt-1">
                          {slot.item.track.title}
                        </p>
                      </div>

                      <div className="flex items-baseline gap-1.5">
                        <span className="font-display text-6xl text-white tabular-nums leading-none">
                          {slot.item.score}
                        </span>
                        <span className="text-xl text-muted font-medium">/100</span>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </section>
          )}

          {/* Tabela completa */}
          <section className="bg-[#11111b] border border-white/10 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 bg-black/35 text-muted text-sm uppercase tracking-[0.18em]">
                    <th className="py-4 px-5">#</th>
                    <th className="py-4 px-5">Cantor</th>
                    <th className="py-4 px-5">Música</th>
                    <th className="py-4 px-5">Nota</th>
                    <th className="py-4 px-5">Destaque</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07] text-xl">
                  {displayedRows.map((perf, idx) => (
                    <tr key={perf.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-4 px-5 font-mono text-muted tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="py-4 px-5 font-bold text-white">
                        <div className="flex items-center gap-2.5">
                          <span>{perf.singer.name}</span>
                          <button
                            type="button"
                            onClick={() => setEditingPerf(perf)}
                            className="px-2.5 py-1 rounded-md bg-white/[0.05] hover:bg-brand-cyan/20 hover:text-brand-cyan text-xs font-semibold text-muted transition-colors"
                          >
                            Editar
                          </button>
                        </div>
                      </td>
                      <td className="py-4 px-5 text-slate-300 max-w-md truncate">
                        {perf.track.title}
                      </td>
                      <td className="py-4 px-5">
                        {perf.status === 'scored' && perf.score !== null ? (
                          <div className="flex items-center gap-3.5">
                            <span className="font-display text-3xl text-brand-cyan tabular-nums w-14">
                              {perf.score}
                            </span>
                            <div className="hidden sm:block w-28 h-2 rounded-full bg-white/10 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-brand-magenta to-brand-cyan"
                                style={{ width: `${perf.score}%` }}
                              />
                            </div>
                          </div>
                        ) : perf.status === 'unembeddable' ? (
                          <span className="px-3 py-1 rounded-lg bg-rose-500/15 text-rose-200 text-base font-semibold">
                            Não embutível
                          </span>
                        ) : (
                          <span className="px-3 py-1 rounded-lg bg-white/[0.07] text-muted text-base font-semibold">
                            Sem microfone
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-5">
                        {perf.badge ? (
                          <span
                            className={`inline-block px-3.5 py-1 rounded-full border text-sm font-bold tracking-wider ${BADGE_PILL[perf.badge]}`}
                          >
                            {perf.badge}
                          </span>
                        ) : (
                          <span className="text-slate-600">—</span>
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

      {editingPerf && (
        <SingerPromptModal
          trackTitle={editingPerf.track.title}
          initialName={editingPerf.singer.name}
          knownSingers={knownSingers}
          actionLabel="Atualizar no ranking"
          onConfirm={(name) => {
            onUpdatePerformanceSinger(editingPerf.id, name);
            setEditingPerf(null);
          }}
          onCancel={() => setEditingPerf(null)}
        />
      )}
    </div>
  );
}
