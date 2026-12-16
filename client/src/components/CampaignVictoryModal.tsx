import {
  Award,
  Coins,
  Crown,
  Flame,
  Gem,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import {
  getCampaignRouteForBiome,
  getCampaignRouteLabel,
  resolveBiomeId,
} from '@shared/data/biomes';
import { ENEMIES_CATALOG, getBiomeBoss } from '@shared/data/enemies';
import { getEquipmentDef } from '@shared/data/itemsAndCrafting';
import type { CampaignRoute, HeroClassName } from '@shared/types';
import { useAuthStore } from '../store/authStore';
import { useBattleStore } from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { sound } from '../utils/sound';

export function CampaignVictoryModal() {
  const run = useBattleStore((s) => s.run);
  const allies = useBattleStore((s) => s.allies);
  const player = useBattleStore((s) => s.player);
  const isBusy = useBattleStore((s) => s.isBusy);
  const returnToMenu = useBattleStore((s) => s.returnToMenu);
  const startNewRun = useBattleStore((s) => s.startNewRun);
  const openLeaderboard = useBattleStore((s) => s.openLeaderboard);

  const mpMode = useMultiplayerStore((s) => s.mode);
  const mpMembers = useMultiplayerStore((s) => s.members);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const resetToSolo = useMultiplayerStore((s) => s.resetToSolo);

  if (!run) return null;

  const isMultiplayer = mpMode === 'multiplayer';
  const myMember = isMultiplayer
    ? mpMembers.find((m) => m.playerId === myPlayerId) ?? null
    : null;
  const displayGold = isMultiplayer ? (myMember?.gold ?? run.gold) : run.gold;

  const finalBiomeId = resolveBiomeId(
    run.currentBiome ??
      run.mapStateJson?.biomeId ??
      run.mapStateJson?.areaId ??
      run.biome,
    run.currentAct ?? 3
  );
  const completedRoute: CampaignRoute =
    run.campaignRoute ??
    (run.storyFlagsJson?.campaign_route as CampaignRoute | undefined) ??
    getCampaignRouteForBiome(finalBiomeId) ??
    (finalBiomeId === 'vulcao' ? 'deserto_vulcao' : 'cavernas_abismo');

  const isAbismo = completedRoute === 'cavernas_abismo';
  const defeatedBoss =
    (run.victoryBossId ? ENEMIES_CATALOG[run.victoryBossId] : undefined) ??
    getBiomeBoss(finalBiomeId);

  const monstersDefeated = run.statsJson.monstersDefeated ?? 0;
  const hallOfFameScore =
    2000 +
    (run.currentAct ?? 3) * 350 +
    run.currentStage * 40 +
    run.level * 50 +
    displayGold -
    Math.min(800, run.turnsTaken * 3);

  const partyList =
    run.statsJson.party && run.statsJson.party.length > 0
      ? run.statsJson.party
      : allies.map((a, idx) => ({
          slot: a.slot ?? idx,
          name: a.name,
          className: a.className as HeroClassName,
          ownerUsername: a.ownerUsername,
          level: a.level,
          evolutionName: a.evolutionName,
          equipment: a.equipment,
        }));

  const handleNewCampaign = async () => {
    sound.playClick();
    resetToSolo();
    const authUser = useAuthStore.getState().user;
    const username = authUser?.username ?? player?.username ?? run.username;
    if (username && useAuthStore.getState().isAuthenticated) {
      const partyClasses: HeroClassName[] =
        partyList.length > 0
          ? partyList.map((m) => m.className)
          : ['Cavaleiro'];
      await startNewRun(username, partyClasses);
    } else {
      returnToMenu();
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/82 p-4 py-6 backdrop-blur-md overflow-y-auto">
      <div
        className={`w-full max-w-3xl my-auto overflow-hidden rounded-3xl border-2 bg-slate-950/95 shadow-2xl ${
          isAbismo
            ? 'border-fuchsia-400/60 shadow-fuchsia-950/50'
            : 'border-orange-400/60 shadow-orange-950/50'
        }`}
      >
        {/* Heroic Header */}
        <div
          className={`border-b border-white/10 px-6 py-7 text-center bg-gradient-to-b ${
            isAbismo
              ? 'from-fuchsia-600/25 via-indigo-900/20 to-transparent'
              : 'from-orange-500/25 via-amber-900/20 to-transparent'
          }`}
        >
          <div
            className={`mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border-2 shadow-xl ${
              isAbismo
                ? 'border-fuchsia-300/70 bg-fuchsia-500/20 text-fuchsia-200 shadow-fuchsia-500/30'
                : 'border-amber-300/70 bg-orange-500/20 text-amber-200 shadow-orange-500/30'
            }`}
          >
            <Crown className="h-9 w-9" />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 mb-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] font-black uppercase tracking-[0.2em] ${
                isAbismo
                  ? 'border-fuchsia-400/60 bg-fuchsia-500/20 text-fuchsia-200'
                  : 'border-orange-400/60 bg-orange-500/20 text-orange-200'
              }`}
            >
              {isAbismo ? (
                <Sparkles className="h-3.5 w-3.5" />
              ) : (
                <Flame className="h-3.5 w-3.5" />
              )}
              {isAbismo ? 'Rota do Abismo' : 'Rota do Vulcão'}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/45 bg-amber-500/15 px-3 py-0.5 text-[11px] font-bold text-amber-200">
              {getCampaignRouteLabel(completedRoute)}
            </span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-black text-amber-100 tracking-tight">
            CAMPANHA CONCLUÍDA!
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-slate-300 max-w-xl mx-auto">
            {isMultiplayer ? 'A expedição triunfou sobre' : 'Você derrotou'}{' '}
            <strong className="text-amber-300">{defeatedBoss.name}</strong>{' '}
            <span className="text-slate-400">({defeatedBoss.title})</span> e
            eternizou esta conquista no Hall da Fama do NeonDB!
          </p>
        </div>

        <div className="space-y-5 p-6">
          {/* Hall of Fame Score & Summary Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
            <div className="rounded-xl border border-amber-400/40 bg-amber-950/25 p-3">
              <Award className="h-4 w-4 text-amber-300 mx-auto mb-1" />
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Pontuação Hall da Fama
              </div>
              <div className="font-mono text-xl font-black text-amber-200 mt-0.5">
                {hallOfFameScore.toLocaleString('pt-BR')}
              </div>
            </div>
            <div className="rounded-xl border border-rose-400/30 bg-rose-950/20 p-3">
              <Swords className="h-4 w-4 text-rose-400 mx-auto mb-1" />
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Inimigos Derrotados
              </div>
              <div className="font-mono text-xl font-black text-rose-200 mt-0.5">
                {monstersDefeated}
              </div>
            </div>
            <div className="rounded-xl border border-sky-400/30 bg-sky-950/20 p-3">
              <Shield className="h-4 w-4 text-sky-400 mx-auto mb-1" />
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Turnos Totais
              </div>
              <div className="font-mono text-xl font-black text-sky-200 mt-0.5">
                {run.turnsTaken}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-950/20 p-3">
              <Coins className="h-4 w-4 text-emerald-400 mx-auto mb-1" />
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Ouro Acumulado
              </div>
              <div className="font-mono text-xl font-black text-emerald-200 mt-0.5">
                {displayGold}
              </div>
            </div>
          </div>

          {/* Final Party Showcase with Evolutions & Exclusive Boss Items */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/75 p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-200">
                <Trophy className="h-4 w-4 text-amber-400" />
                Heróis Vitoriosos ({partyList.length})
              </h2>
              <span className="text-[11px] text-slate-400">
                Chefe Final: <strong className="text-slate-200">{defeatedBoss.name}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {partyList.map((hero, idx) => {
                const eqSlots = hero.equipment
                  ? Object.values(hero.equipment).filter(
                      (slot): slot is NonNullable<typeof slot> => Boolean(slot)
                    )
                  : [];
                const exclusiveItems = eqSlots
                  .map((inst) => getEquipmentDef(inst.itemId))
                  .filter((def): def is NonNullable<typeof def> =>
                    Boolean(
                      def &&
                        (def.rarity === 'exclusive' ||
                          !def.isCraftable ||
                          def.rarity === 'rare')
                    )
                  );

                return (
                  <div
                    key={`${hero.name}-${idx}`}
                    className="rounded-xl border border-white/10 bg-slate-950/80 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-display text-sm font-black text-slate-100">
                          {hero.name}
                          {hero.ownerUsername && (
                            <span className="ml-1.5 text-[10px] font-semibold text-sky-300">
                              @{hero.ownerUsername}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {hero.evolutionName ? (
                            <span className="text-amber-300 font-bold">
                              ✦ {hero.evolutionName} ({hero.className})
                            </span>
                          ) : (
                            hero.className
                          )}
                        </div>
                      </div>
                      <span className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-black text-emerald-200">
                        Nv. {hero.level}
                      </span>
                    </div>

                    {exclusiveItems.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-white/10 flex flex-wrap gap-1.5">
                        {exclusiveItems.map((eq) => (
                          <span
                            key={eq.id}
                            className="inline-flex items-center gap-1 rounded-md border border-fuchsia-400/45 bg-fuchsia-500/15 px-2 py-0.5 text-[10px] font-bold text-fuchsia-200"
                          >
                            <Gem className="h-2.5 w-2.5 text-amber-300" />
                            {eq.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                void openLeaderboard();
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-5 py-2.5 text-sm font-bold text-amber-200 hover:bg-amber-500/25 transition"
            >
              <Trophy className="h-4 w-4" />
              Hall da Fama / Ranking
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleNewCampaign()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-sm font-black text-slate-950 hover:brightness-110 disabled:opacity-50 transition"
            >
              <Play className="h-4 w-4 fill-current" />
              Nova Campanha
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                resetToSolo();
                returnToMenu();
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/10 transition"
            >
              <RotateCcw className="h-4 w-4" />
              Voltar ao Menu Inicial
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CampaignVictoryModal;
