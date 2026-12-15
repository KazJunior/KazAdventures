import {
  ArrowRight,
  Coins,
  Crown,
  Gem,
  Heart,
  Loader2,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { useBattleStore } from '../store/battleStore';

export function AreaClearedModal() {
  const lastAreaRewards = useBattleStore((s) => s.lastAreaRewards);
  const isBusy = useBattleStore((s) => s.isBusy);
  const advanceToNextArea = useBattleStore((s) => s.advanceToNextArea);
  const claimVictoryAndFinishRun = useBattleStore(
    (s) => s.claimVictoryAndFinishRun
  );

  if (!lastAreaRewards) return null;

  const canClaimFinalVictory = lastAreaRewards.actCleared >= 3;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4 py-8 backdrop-blur-md overflow-y-auto">
      <div className="w-full max-w-xl my-auto overflow-hidden rounded-2xl border border-amber-400/50 bg-slate-950/94 shadow-2xl shadow-amber-950/45">
        {/* Celebratory Banner */}
        <div className="border-b border-white/10 bg-gradient-to-b from-amber-500/22 via-emerald-500/10 to-transparent px-6 py-6 text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-300/60 bg-amber-500/20 text-amber-300 shadow-xl shadow-amber-500/25">
            <Crown className="h-9 w-9" />
          </div>
          <span className="inline-block rounded-full border border-emerald-400/45 bg-emerald-500/15 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-300 mb-2">
            Ato {lastAreaRewards.actCleared} Conquistado
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-black text-amber-100">
            ÁREA CONCLUÍDA — {lastAreaRewards.areaName}
          </h2>
          <p className="mt-1.5 text-xs text-slate-300">
            Você derrotou{' '}
            <strong className="text-amber-300">{lastAreaRewards.bossName}</strong>{' '}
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
                {lastAreaRewards.battlesWonInArea}
              </div>
            </div>

            <div className="rounded-xl border border-amber-400/30 bg-amber-950/25 p-3 text-center">
              <Coins className="h-5 w-5 text-amber-400 mx-auto mb-1" />
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Bônus de Ouro
              </div>
              <div className="font-mono text-lg font-black text-amber-200">
                +{lastAreaRewards.goldEarned}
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

          {lastAreaRewards.relicEarned && (
            <div className="rounded-xl border border-fuchsia-400/45 bg-fuchsia-950/30 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-fuchsia-200 mb-1">
                <Gem className="h-4 w-4 text-amber-300" />
                Relíquia do Chefe Obtida: {lastAreaRewards.relicEarned.name}
              </div>
              <p className="text-xs text-slate-300">
                {lastAreaRewards.relicEarned.description}
              </p>
            </div>
          )}

          {/* Next Area Preview */}
          <div className="rounded-xl border border-white/12 bg-slate-900/75 p-4">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300 mb-1">
              <Sparkles className="h-3.5 w-3.5" />
              Próximo Destino • Ato {lastAreaRewards.nextAct}
              {lastAreaRewards.nextIsInfinite && ' (Modo Infinito)'}
            </div>
            <div className="font-display text-base font-bold text-slate-100">
              {lastAreaRewards.nextAreaName}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {lastAreaRewards.nextAreaSubtitle}
            </p>
          </div>

          {/* Primary Transition Button */}
          <div className="flex flex-col gap-2.5 pt-1">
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
                  Partir para {lastAreaRewards.nextAreaName}
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </button>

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
