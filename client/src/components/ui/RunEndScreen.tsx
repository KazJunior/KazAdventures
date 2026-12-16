import {
  CheckCircle2,
  Coins,
  Crown,
  History,
  Play,
  RotateCcw,
  Skull,
  Swords,
  Trophy,
} from 'lucide-react';
import { EVENTS_CATALOG } from '@shared/data/events';
import {
  getCampaignRouteForBiome,
  getCampaignRouteLabel,
  resolveBiomeId,
} from '@shared/data/biomes';
import { ENEMIES_CATALOG, getBiomeBoss } from '@shared/data/enemies';
import type { CampaignRoute, HeroClassName } from '@shared/types';
import { useAuthStore } from '../../store/authStore';
import { useBattleStore } from '../../store/battleStore';
import { useMultiplayerStore } from '../../store/multiplayerStore';
import { sound } from '../../utils/sound';

export function RunEndScreen() {
  const screen = useBattleStore((s) => s.screen);
  const run = useBattleStore((s) => s.run);
  const player = useBattleStore((s) => s.player);
  const eventsLog = useBattleStore((s) => s.eventsLog);
  const isBusy = useBattleStore((s) => s.isBusy);
  const returnToMenu = useBattleStore((s) => s.returnToMenu);
  const startNewRun = useBattleStore((s) => s.startNewRun);
  const openLeaderboard = useBattleStore((s) => s.openLeaderboard);
  const mpMode = useMultiplayerStore((s) => s.mode);
  const mpMembers = useMultiplayerStore((s) => s.members);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const resetToSolo = useMultiplayerStore((s) => s.resetToSolo);

  if (
    !run ||
    (screen !== 'campaign_victory' &&
      screen !== 'victory' &&
      screen !== 'defeat')
  ) {
    return null;
  }

  const isMultiplayer = mpMode === 'multiplayer';
  const myMember = isMultiplayer
    ? mpMembers.find((m) => m.playerId === myPlayerId) ?? null
    : null;
  const displayGold = isMultiplayer ? (myMember?.gold ?? run.gold) : run.gold;
  const isVictory = screen === 'campaign_victory' || screen === 'victory';
  const monstersDefeated = run.statsJson.monstersDefeated ?? 0;
  const finalBiomeId = resolveBiomeId(
    run.currentBiome ??
      run.mapStateJson?.biomeId ??
      run.mapStateJson?.areaId ??
      run.biome,
    run.currentAct ?? 1
  );
  const finalBoss =
    (run.victoryBossId ? ENEMIES_CATALOG[run.victoryBossId] : undefined) ??
    getBiomeBoss(finalBiomeId);
  const completedRoute: CampaignRoute | null =
    run.campaignRoute ??
    (run.storyFlagsJson?.campaign_route as CampaignRoute | undefined) ??
    getCampaignRouteForBiome(finalBiomeId);
  const routeBadgeLabel =
    completedRoute === 'cavernas_abismo'
      ? 'Rota do Abismo'
      : completedRoute === 'deserto_vulcao'
      ? 'Rota do Vulcão'
      : null;

  const getEventTitle = (eventId: string) =>
    EVENTS_CATALOG.find((e) => e.id === eventId)?.title ??
    eventId.replace(/_/g, ' ');

  const handleQuickRestart = async () => {
    sound.playClick();
    resetToSolo();
    const authUser = useAuthStore.getState().user;
    const username = authUser?.username ?? player?.username ?? run.username;
    if (username && useAuthStore.getState().isAuthenticated) {
      const savedParty = run.statsJson.party;
      const partyClasses: HeroClassName[] =
        savedParty && savedParty.length > 0
          ? savedParty.map((m) => m.className)
          : [((run.storyFlagsJson?.leader_class as HeroClassName) || 'Cavaleiro')];
      await startNewRun(username, partyClasses);
    } else {
      returnToMenu();
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm overflow-y-auto">
      <div
        className={`w-full max-w-2xl rounded-2xl border p-6 md:p-7 shadow-2xl bg-slate-950/92 backdrop-blur-xl my-auto ${
          isVictory ? 'border-amber-400/50' : 'border-rose-500/40'
        }`}
      >
        {/* Header */}
        <div className="text-center">
          <div
            className={`mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl ${
              isVictory
                ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                : 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
            }`}
          >
            {isVictory ? (
              <Crown className="h-8 w-8" />
            ) : (
              <Skull className="h-8 w-8" />
            )}
          </div>

          <h2 className="font-display text-3xl font-extrabold text-slate-100">
            {isVictory ? 'Campanha Conquistada!' : 'Fim da Jornada'}
          </h2>
          {isVictory && completedRoute && (
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2">
              {routeBadgeLabel && (
                <span
                  className={`inline-block rounded-full border px-3 py-0.5 text-[11px] font-black uppercase tracking-wider ${
                    completedRoute === 'cavernas_abismo'
                      ? 'border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-200'
                      : 'border-orange-400/50 bg-orange-500/20 text-orange-200'
                  }`}
                >
                  {routeBadgeLabel}
                </span>
              )}
              <span className="inline-block rounded-full border border-amber-400/45 bg-amber-500/15 px-3 py-0.5 text-[11px] font-bold text-amber-200">
                {getCampaignRouteLabel(completedRoute)}
              </span>
            </div>
          )}
          <p className="mt-1.5 text-sm text-slate-400">
            {isVictory
              ? `Você derrotou ${finalBoss.name} como ${run.className} Nível ${run.level}! Sua vitória foi eternizada no NeonDB.`
              : `Sua jornada como ${run.className} terminou em ${run.biome} (${run.currentStage}/${run.maxStages}).`}
          </p>
        </div>

        {/* Complete Journey Metrics */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
          <div className="rounded-xl border border-white/10 bg-slate-900/80 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Estágio
            </div>
            <div className="font-mono font-bold text-lg text-amber-200 mt-0.5">
              {run.currentStage}/{run.maxStages}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-slate-900/80 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Turnos
            </div>
            <div className="font-mono font-bold text-lg text-sky-300 mt-0.5">
              {run.turnsTaken}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-slate-900/80 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 inline-flex items-center gap-1">
              <Swords className="h-3 w-3 text-rose-400" /> Monstros
            </div>
            <div className="font-mono font-bold text-lg text-rose-300 mt-0.5">
              {monstersDefeated}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-slate-900/80 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Nível
            </div>
            <div className="font-mono font-bold text-lg text-emerald-300 mt-0.5">
              {run.level}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-slate-900/80 p-2.5 col-span-2 sm:col-span-1">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 inline-flex items-center gap-1">
              <Coins className="h-3 w-3 text-amber-400" /> Ouro
            </div>
            <div className="font-mono font-bold text-lg text-amber-300 mt-0.5">
              {displayGold}
            </div>
          </div>
        </div>

        {/* Event Choices Timeline (read from run_events_log) */}
        <div className="mt-5 rounded-xl border border-white/10 bg-slate-900/75 p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
              <History className="h-3.5 w-3.5 text-amber-400" />
              Linha do Tempo das Escolhas ({eventsLog.length})
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Status: {isVictory ? 'victory' : 'defeat'}
            </span>
          </div>

          {eventsLog.length === 0 ? (
            <p className="text-xs text-slate-400 italic py-2">
              Nenhum evento aleatório foi concluído nesta jornada.
            </p>
          ) : (
            <ol className="relative border-l border-white/15 ml-2 space-y-3 max-h-48 overflow-y-auto pr-2">
              {eventsLog.map((ev) => (
                <li key={ev.id} className="ml-4">
                  <span className="absolute -left-1.5 mt-1.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-slate-950" />
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                      Estágio {ev.stageNumber}
                    </span>
                    <span className="text-xs font-bold text-slate-100">
                      {getEventTitle(ev.eventId)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-300 leading-relaxed">
                    {ev.outcomeText}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* Actions */}
        <div className="mt-5 flex flex-wrap gap-2.5 justify-center">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleQuickRestart()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:from-amber-400 hover:to-orange-400 disabled:opacity-50 transition"
          >
            <Play className="h-4 w-4 fill-current" />
            Nova Run Imediata
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              void openLeaderboard();
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/12 px-4 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-500/22 transition"
          >
            <Trophy className="h-4 w-4" />
            Ranking / Histórico
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              resetToSolo();
              returnToMenu();
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/5 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/10 transition"
          >
            <RotateCcw className="h-4 w-4" />
            Tela Inicial
          </button>
        </div>
      </div>
    </div>
  );
}
