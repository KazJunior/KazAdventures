import { useMemo } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Coins,
  Crown,
  Gem,
  Heart,
  Loader2,
  RefreshCw,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { getAreaConfig } from '@shared/data/areas';
import { useBattleStore, type AreaClearedSummary } from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';

export function AreaClearedModal() {
  const run = useBattleStore((s) => s.run);
  const lastAreaRewards = useBattleStore((s) => s.lastAreaRewards);
  const isBusy = useBattleStore((s) => s.isBusy);
  const advanceToNextArea = useBattleStore((s) => s.advanceToNextArea);
  const claimVictoryAndFinishRun = useBattleStore(
    (s) => s.claimVictoryAndFinishRun
  );

  // Co-op multiplayer synchronized area advance ready-check
  const mpMode = useMultiplayerStore((s) => s.mode);
  const mpRoom = useMultiplayerStore((s) => s.room);
  const mpMembers = useMultiplayerStore((s) => s.members);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const mpBusy = useMultiplayerStore((s) => s.isBusy);
  const pusherConfigured = useMultiplayerStore((s) => s.pusherConfigured);
  const toggleReadyCheck = useMultiplayerStore((s) => s.toggleReadyCheck);
  const manualSync = useMultiplayerStore((s) => s.manualSync);

  const isMultiplayer = mpMode === 'multiplayer' && Boolean(mpRoom);

  // Build fallback summary from run + area config so non-host co-op clients always see the modal!
  const summary: AreaClearedSummary | null = useMemo(() => {
    if (lastAreaRewards) return lastAreaRewards;
    if (!run) return null;
    const actCleared = run.currentAct ?? 1;
    const clearedArea = getAreaConfig(actCleared);
    const nextArea = getAreaConfig(actCleared + 1);
    const completedIds = new Set(run.mapStateJson?.completedNodeIds ?? []);
    const battlesWonInArea = (run.mapStateJson?.nodes ?? []).filter(
      (n) =>
        completedIds.has(n.id) &&
        (n.type === 'combat' || n.type === 'elite' || n.type === 'boss')
    ).length;

    return {
      actCleared,
      areaName: clearedArea.name,
      bossName: clearedArea.boss.name,
      battlesWonInArea: Math.max(1, battlesWonInArea),
      goldEarned: Math.round(55 * clearedArea.statMultiplier),
      relicEarned: null,
      nextAct: nextArea.act,
      nextAreaName: nextArea.name,
      nextAreaSubtitle: nextArea.subtitle,
      nextIsInfinite: nextArea.act >= 4,
    };
  }, [lastAreaRewards, run]);

  if (!summary) return null;

  const canClaimFinalVictory = !isMultiplayer && summary.actCleared >= 3;
  const effectiveBusy = isBusy || (isMultiplayer && mpBusy);

  const readyCheck =
    isMultiplayer && mpRoom?.readyChecksJson?.phase === 'area_cleared'
      ? mpRoom.readyChecksJson
      : null;
  const readyPlayerIds = readyCheck?.readyPlayerIds ?? [];
  const amIReady = Boolean(myPlayerId && readyPlayerIds.includes(myPlayerId));
  const totalMembers = Math.max(1, mpMembers.length);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4 py-8 backdrop-blur-md overflow-y-auto">
      <div className="w-full max-w-xl my-auto overflow-hidden rounded-2xl border border-amber-400/50 bg-slate-950/94 shadow-2xl shadow-amber-950/45">
        {/* Celebratory Banner */}
        <div className="border-b border-white/10 bg-gradient-to-b from-amber-500/22 via-emerald-500/10 to-transparent px-6 py-6 text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-300/60 bg-amber-500/20 text-amber-300 shadow-xl shadow-amber-500/25">
            <Crown className="h-9 w-9" />
          </div>
          <span className="inline-block rounded-full border border-emerald-400/45 bg-emerald-500/15 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-300 mb-2">
            Ato {summary.actCleared} Conquistado
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-black text-amber-100">
            ÁREA CONCLUÍDA — {summary.areaName}
          </h2>
          <p className="mt-1.5 text-xs text-slate-300">
            {isMultiplayer ? 'O grupo derrotou' : 'Você derrotou'}{' '}
            <strong className="text-amber-300">{summary.bossName}</strong>{' '}
            e liberou a passagem para o próximo território!
          </p>
        </div>

        <div className="space-y-4 p-6">
          {/* Metrics Row: Battles Won, Gold Bonus, Transition Recovery */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-rose-400/30 bg-rose-950/25 p-3 text-center">
              <Swords className="h-5 w-5 text-rose-400 mx-auto mb-1" />
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Batalhas na Área
              </div>
              <div className="font-mono text-lg font-black text-rose-200">
                {summary.battlesWonInArea}
              </div>
            </div>

            <div className="rounded-xl border border-amber-400/30 bg-amber-950/25 p-3 text-center">
              <Coins className="h-5 w-5 text-amber-400 mx-auto mb-1" />
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Bônus de Ouro
              </div>
              <div className="font-mono text-lg font-black text-amber-200">
                +{summary.goldEarned}
              </div>
            </div>

            <div className="rounded-xl border border-emerald-400/30 bg-emerald-950/25 p-3 text-center">
              <Heart className="h-5 w-5 text-emerald-400 mx-auto mb-1" />
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Recuperação
              </div>
              <div className="text-xs font-black text-emerald-200 mt-1">
                +50% HP / 100% MP
              </div>
            </div>
          </div>

          {summary.relicEarned && (
            <div className="rounded-xl border border-fuchsia-400/45 bg-fuchsia-950/30 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-fuchsia-200 mb-1">
                <Gem className="h-4 w-4 text-amber-300" />
                Relíquia do Chefe Obtida: {summary.relicEarned.name}
              </div>
              <p className="text-xs text-slate-300">
                {summary.relicEarned.description}
              </p>
            </div>
          )}

          {/* Next Area Preview */}
          <div className="rounded-xl border border-white/12 bg-slate-900/75 p-4">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300 mb-1">
              <Sparkles className="h-3.5 w-3.5" />
              Próximo Destino • Ato {summary.nextAct}
              {summary.nextIsInfinite && ' (Modo Infinito)'}
            </div>
            <div className="font-display text-base font-bold text-slate-100">
              {summary.nextAreaName}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {summary.nextAreaSubtitle}
            </p>
          </div>

          {/* Primary Transition Button */}
          <div className="flex flex-col gap-2.5 pt-1">
            {isMultiplayer ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={effectiveBusy}
                  onClick={() => void toggleReadyCheck('area_cleared')}
                  className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 font-display text-sm sm:text-base font-black shadow-lg transition disabled:opacity-50 ${
                    amIReady
                      ? 'border border-emerald-400/70 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                      : 'bg-gradient-to-r from-amber-500 via-orange-400 to-amber-500 text-slate-950 shadow-amber-500/25 hover:brightness-110'
                  }`}
                >
                  {effectiveBusy ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" /> Sincronizando...
                    </>
                  ) : amIReady ? (
                    <>
                      <CheckCircle2 className="h-5 w-5" />
                      Pronto para avançar ({readyPlayerIds.length}/{totalMembers} prontos)
                    </>
                  ) : (
                    <>
                      Avançar para próxima área ({readyPlayerIds.length}/{totalMembers} prontos)
                      <ArrowRight className="h-5 w-5" />
                    </>
                  )}
                </button>
                {!pusherConfigured && (
                  <button
                    type="button"
                    onClick={() => void manualSync()}
                    title="Sincronizar sala"
                    className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/10 p-3.5 text-slate-200 hover:bg-white/20"
                  >
                    <RefreshCw className="h-5 w-5" />
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void advanceToNextArea()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-orange-400 to-amber-500 px-6 py-3.5 font-display text-base font-black text-slate-950 shadow-lg shadow-amber-500/25 hover:brightness-110 transition disabled:opacity-50"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" /> Gerando novo
                    mapa...
                  </>
                ) : (
                  <>
                    Partir para {summary.nextAreaName}
                    <ArrowRight className="h-5 w-5" />
                  </>
                )}
              </button>
            )}

            {canClaimFinalVictory && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void claimVictoryAndFinishRun()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/12 px-5 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/20 transition"
              >
                <Trophy className="h-4 w-4 text-amber-300" />
                Consagrar Vitória no Ranking e Encerrar Jornada
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default AreaClearedModal;
