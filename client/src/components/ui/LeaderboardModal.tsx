import { Crown, Loader2, Skull, Trophy, X } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';

export function LeaderboardModal() {
  const open = useGameStore((s) => s.leaderboardOpen);
  const loading = useGameStore((s) => s.leaderboardLoading);
  const leaderboard = useGameStore((s) => s.leaderboard);
  const closeLeaderboard = useGameStore((s) => s.closeLeaderboard);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-3xl rounded-2xl border border-amber-500/30 bg-slate-950/95 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="font-display text-xl font-bold text-amber-100">
                Salão dos Heróis
              </h2>
              <p className="text-xs text-slate-400">
                Ordenado por vitória da campanha, ato/estágio alcançado e menor número de turnos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeLeaderboard}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-slate-400 gap-2 text-sm">
              <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
              Carregando ranking do NeonDB...
            </div>
          ) : leaderboard.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Nenhuma run finalizada ainda. Seja o primeiro a conquistar a Cidadela!
            </div>
          ) : (
            <table className="w-full text-left text-xs md:text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Jogador</th>
                  <th className="py-2.5 px-3">Classe</th>
                  <th className="py-2.5 px-3">Resultado / Rota</th>
                  <th className="py-2.5 px-3">Ato / Estágio</th>
                  <th className="py-2.5 px-3">Pontos</th>
                  <th className="py-2.5 px-3">Turnos</th>
                  <th className="py-2.5 px-3">Ouro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {leaderboard.map((entry, index) => (
                  <tr
                    key={entry.runId}
                    className="hover:bg-slate-900/70 transition"
                  >
                    <td className="py-3 px-3 font-mono text-slate-400">
                      {index + 1}
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-100">
                      {entry.username}
                    </td>
                    <td className="py-3 px-3 text-slate-300">
                      {entry.className}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {entry.status === 'victory' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                            <Crown className="h-3 w-3" /> Vitória
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 border border-rose-500/40 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
                            <Skull className="h-3 w-3" /> Derrota
                          </span>
                        )}
                        {entry.routeBadge && (
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                              entry.campaignRoute === 'cavernas_abismo'
                                ? 'border-fuchsia-400/45 bg-fuchsia-500/15 text-fuchsia-200'
                                : 'border-orange-400/45 bg-orange-500/15 text-orange-200'
                            }`}
                          >
                            {entry.routeBadge}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-amber-200">
                      Ato {entry.currentAct ?? 1} • {entry.currentStage}/{entry.maxStages}
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-amber-300">
                      {entry.score ?? 0}
                    </td>
                    <td className="py-3 px-3 font-mono text-sky-300">
                      {entry.turnsTaken}
                    </td>
                    <td className="py-3 px-3 font-mono text-amber-300">
                      {entry.gold}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
