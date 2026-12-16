import { useEffect, useMemo } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Coins,
  Compass,
  Crown,
  Dices,
  Gem,
  Heart,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  Vote,
} from 'lucide-react';
import type { BiomeId } from '@shared/types';
import { getAreaConfig } from '@shared/data/areas';
import {
  BIOMES,
  getCampaignRouteForBiome,
  getCampaignRouteLabel,
  getNextBiomeChoices,
  isCampaignFinalBiome,
  resolveBiomeId,
} from '@shared/data/biomes';
import { getBiomeBoss } from '@shared/data/enemies';
import { useBattleStore, type AreaClearedSummary } from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { sound } from '../utils/sound';

export function AreaClearedModal() {
  const run = useBattleStore((s) => s.run);
  const lastAreaRewards = useBattleStore((s) => s.lastAreaRewards);
  const transitionMode = useBattleStore((s) => s.transitionMode);
  const isBusy = useBattleStore((s) => s.isBusy);
  const advanceToNextArea = useBattleStore((s) => s.advanceToNextArea);
  const claimVictoryAndFinishRun = useBattleStore(
    (s) => s.claimVictoryAndFinishRun
  );

  // Co-op multiplayer synchronized area advance ready-check & branch voting
  const mpMode = useMultiplayerStore((s) => s.mode);
  const mpRoom = useMultiplayerStore((s) => s.room);
  const mpMembers = useMultiplayerStore((s) => s.members);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const mpBusy = useMultiplayerStore((s) => s.isBusy);
  const pusherConfigured = useMultiplayerStore((s) => s.pusherConfigured);
  const pendingBranchTransition = useMultiplayerStore(
    (s) => s.pendingBranchTransition
  );
  const completePendingBranchTransition = useMultiplayerStore(
    (s) => s.completePendingBranchTransition
  );
  const toggleReadyCheck = useMultiplayerStore((s) => s.toggleReadyCheck);
  const castVote = useMultiplayerStore((s) => s.castVote);
  const manualSync = useMultiplayerStore((s) => s.manualSync);

  const isMultiplayer = mpMode === 'multiplayer' && Boolean(mpRoom);

  useEffect(() => {
    if (!pendingBranchTransition) return;
    if (pendingBranchTransition.wasTie) {
      sound.playDiceRoll();
    } else {
      sound.playEventOpen();
    }
    const timer = window.setTimeout(() => {
      completePendingBranchTransition();
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [pendingBranchTransition, completePendingBranchTransition]);

  const summary: AreaClearedSummary | null = useMemo(() => {
    if (lastAreaRewards) return lastAreaRewards;
    if (!run) return null;
    const actCleared = run.currentAct ?? 1;
    const biomeId = resolveBiomeId(
      run.currentBiome ??
        run.mapStateJson?.biomeId ??
        run.mapStateJson?.areaId ??
        run.biome,
      actCleared
    );
    const clearedArea = getAreaConfig(actCleared, biomeId);
    const nextChoices = getNextBiomeChoices(biomeId);
    const isFinal = isCampaignFinalBiome(biomeId);
    const completedRoute = isFinal
      ? getCampaignRouteForBiome(biomeId)
      : run.campaignRoute ?? null;
    const previewBiome = nextChoices[0] ?? biomeId;
    const nextArea = getAreaConfig(Math.min(3, actCleared + 1), previewBiome);
    const completedIds = new Set(run.mapStateJson?.completedNodeIds ?? []);
    const battlesWonInArea = (run.mapStateJson?.nodes ?? []).filter(
      (n) =>
        completedIds.has(n.id) &&
        (n.type === 'combat' || n.type === 'elite' || n.type === 'boss')
    ).length;

    return {
      actCleared,
      biomeId,
      areaName: clearedArea.name,
      bossName: clearedArea.boss.name,
      battlesWonInArea: Math.max(1, battlesWonInArea),
      goldEarned: Math.round(55 * clearedArea.statMultiplier),
      relicEarned: null,
      nextAct: nextArea.act,
      nextAreaName: nextArea.name,
      nextAreaSubtitle: nextArea.subtitle,
      nextIsInfinite: false,
      nextBiomeChoices: nextChoices,
      isCampaignFinal: isFinal,
      completedRoute,
      transitionMode:
        transitionMode ??
        (isFinal
          ? null
          : nextChoices.length > 1
          ? 'act2_branch_vote'
          : 'act3_advance'),
    };
  }, [lastAreaRewards, run, transitionMode]);

  if (!summary) return null;

  const effectiveTransitionMode =
    transitionMode ?? summary.transitionMode ?? null;
  const isBranchChoice =
    effectiveTransitionMode === 'act2_branch_vote' ||
    summary.nextBiomeChoices.length > 1;
  const isFinalCampaignClear =
    summary.isCampaignFinal || summary.nextBiomeChoices.length === 0;
  const effectiveBusy =
    isBusy || (isMultiplayer && mpBusy) || Boolean(pendingBranchTransition);

  const readyCheck =
    isMultiplayer && mpRoom?.readyChecksJson?.phase === 'area_cleared'
      ? mpRoom.readyChecksJson
      : null;
  const readyPlayerIds = readyCheck?.readyPlayerIds ?? [];
  const amIReady = Boolean(myPlayerId && readyPlayerIds.includes(myPlayerId));
  const totalMembers = Math.max(
    1,
    mpMembers.filter((m) => m.isPresent ?? true).length
  );

  const branchVoteContextId = 'act1_to_act2';
  const activeBranchVote =
    isMultiplayer &&
    (mpRoom?.voteStateJson?.topic === 'act_branch' ||
      mpRoom?.voteStateJson?.topic === 'area_advance') &&
    mpRoom.voteStateJson.contextId === branchVoteContextId
      ? mpRoom.voteStateJson
      : null;
  const myVotedBiome =
    activeBranchVote && myPlayerId
      ? (activeBranchVote.votes?.[myPlayerId] as BiomeId | undefined)
      : undefined;
  const resolvedBranchBiome =
    pendingBranchTransition &&
    (pendingBranchTransition.chosenBiomeId === 'cavernas' ||
      pendingBranchTransition.chosenBiomeId === 'deserto')
      ? BIOMES[pendingBranchTransition.chosenBiomeId]
      : null;

  const mandatoryNextBiome =
    summary.nextBiomeChoices.length === 1
      ? BIOMES[summary.nextBiomeChoices[0]]
      : null;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4 py-8 backdrop-blur-md overflow-y-auto">
      <div className="w-full max-w-2xl my-auto overflow-hidden rounded-2xl border border-amber-400/50 bg-slate-950/94 shadow-2xl shadow-amber-950/45">
        {/* Celebratory Banner */}
        <div className="border-b border-white/10 bg-gradient-to-b from-amber-500/22 via-emerald-500/10 to-transparent px-6 py-6 text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-300/60 bg-amber-500/20 text-amber-300 shadow-xl shadow-amber-500/25">
            {isFinalCampaignClear ? (
              <Trophy className="h-9 w-9" />
            ) : (
              <Crown className="h-9 w-9" />
            )}
          </div>
          <span className="inline-block rounded-full border border-emerald-400/45 bg-emerald-500/15 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-300 mb-2">
            {isFinalCampaignClear
              ? 'Campanha Concluída • Ato 3'
              : `Ato ${summary.actCleared} Conquistado`}
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-black text-amber-100">
            {isFinalCampaignClear
              ? `VITÓRIA SUPREMA — ${summary.areaName}`
              : `ÁREA CONCLUÍDA — ${summary.areaName}`}
          </h2>
          <p className="mt-1.5 text-xs text-slate-300">
            {isMultiplayer ? 'O grupo derrotou' : 'Você derrotou'}{' '}
            <strong className="text-amber-300">{summary.bossName}</strong>
            {isFinalCampaignClear
              ? ' e selou o destino desta rota da campanha!'
              : isBranchChoice
              ? ' e abriu a bifurcação do Ato 2! Escolha o próximo bioma da jornada.'
              : ' e liberou a passagem para o Ato Final!'}
          </p>
        </div>

        <div className="space-y-4 p-6">
          {/* Metrics Row */}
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
                {isFinalCampaignClear ? 'Vitória Completa' : '+40% HP / 100% MP'}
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

          {/* ACT 1 -> ACT 2 BRANCHING CHOICE / CO-OP VOTE: CAVERNAS vs DESERTO */}
          {isBranchChoice && (
            <div className="space-y-3">
              {pendingBranchTransition && resolvedBranchBiome && (
                <div
                  className="rounded-xl border-2 p-4 text-center shadow-2xl animate-pulse"
                  style={{
                    borderColor: `${resolvedBranchBiome.accentColor}cc`,
                    backgroundColor: `${resolvedBranchBiome.accentColor}26`,
                  }}
                >
                  <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-100">
                    {pendingBranchTransition.wasTie ? (
                      <>
                        <Dices className="h-4 w-4 text-amber-300" />
                        🎲 Empate! O destino levou o grupo para: {resolvedBranchBiome.name}
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4 text-emerald-300" />
                        Destino escolhido pelo grupo: {resolvedBranchBiome.name}
                      </>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-200">
                    Preparando o mapa 3D do Ato 2...
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-amber-200">
                <span className="inline-flex items-center gap-1.5">
                  <Compass className="h-4 w-4 text-amber-400" />
                  {isMultiplayer
                    ? `Votação de Destino: ${Object.keys(activeBranchVote?.votes ?? {}).length}/${totalMembers}`
                    : 'Escolha o Destino do Ato 2'}
                </span>
                {isMultiplayer && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/35 px-2.5 py-0.5 text-[10px] text-amber-200">
                    <Vote className="h-3 w-3" />
                    {Object.keys(activeBranchVote?.votes ?? {}).length}/{totalMembers} votaram
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {summary.nextBiomeChoices.map((bId) => {
                  const biomeDef = BIOMES[bId];
                  const isCavernas = bId === 'cavernas';
                  const nextFinalId = biomeDef.nextBiomes[0];
                  const nextFinalBiome = nextFinalId ? BIOMES[nextFinalId] : null;
                  const biomeBoss = getBiomeBoss(bId);
                  const votersForThis = mpMembers.filter(
                    (m) => activeBranchVote?.votes?.[m.playerId] === bId
                  );
                  const isMyVote = myVotedBiome === bId;
                  const isChosenResult =
                    pendingBranchTransition?.chosenBiomeId === bId;

                  const cardThemeClass = isCavernas
                    ? 'from-cyan-950/65 via-indigo-950/60 to-violet-950/75 border-cyan-400/40 hover:border-cyan-300/85'
                    : 'from-amber-950/65 via-orange-950/55 to-yellow-950/70 border-amber-400/40 hover:border-amber-300/85';

                  return (
                    <button
                      key={bId}
                      type="button"
                      disabled={effectiveBusy}
                      onClick={() => {
                        sound.playClick();
                        if (isMultiplayer) {
                          void castVote('act_branch', branchVoteContextId, bId);
                        } else {
                          void advanceToNextArea(bId);
                        }
                      }}
                      className={`group flex flex-col justify-between text-left rounded-2xl border bg-gradient-to-br p-4 transition-all disabled:opacity-75 ${cardThemeClass} ${
                        isChosenResult
                          ? 'ring-2 ring-emerald-300 border-emerald-300'
                          : isMyVote
                          ? 'ring-2 ring-amber-300/80 border-amber-300'
                          : ''
                      }`}
                      style={{
                        boxShadow:
                          isChosenResult || isMyVote
                            ? `0 0 26px ${biomeDef.accentColor}48`
                            : undefined,
                      }}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span
                            className="text-[10px] font-black uppercase tracking-widest"
                            style={{ color: biomeDef.accentColor }}
                          >
                            Ato 2 • {isCavernas ? 'Rota A' : 'Rota B'}
                          </span>
                          {isMultiplayer && votersForThis.length > 0 && (
                            <span className="rounded-full bg-slate-950/75 border border-amber-300/50 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                              {votersForThis.length} voto{votersForThis.length > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                        <div className="font-display text-lg font-black text-slate-50">
                          {isCavernas ? 'As Cavernas Cristalinas' : 'O Deserto Escaldante'}
                        </div>
                        <p className="mt-1.5 text-xs text-slate-200 leading-relaxed">
                          {isCavernas ? (
                            <>
                              Inimigos blindados, cristalinos e subterrâneos • Destino Final:{' '}
                              <strong className="text-fuchsia-300">O Abismo</strong>.
                            </>
                          ) : (
                            <>
                              Inimigos velozes, maldições e calor intenso • Destino Final:{' '}
                              <strong className="text-orange-300">O Vulcão</strong>.
                            </>
                          )}
                        </p>
                        <div className="mt-2.5 rounded-lg border border-white/10 bg-slate-950/70 p-2 text-[10px] text-slate-300">
                          <div className="inline-flex items-center gap-1 font-bold text-amber-200 mb-0.5">
                            <ShieldAlert className="h-3 w-3" /> Dica Tática
                          </div>
                          <div>{biomeDef.tacticalHint}</div>
                        </div>

                        {isMultiplayer && votersForThis.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {votersForThis.map((voter) => (
                              <span
                                key={voter.playerId}
                                className="inline-flex items-center rounded-full border border-white/20 bg-slate-950/85 px-2 py-0.5 text-[10px] font-bold text-amber-200"
                              >
                                @{voter.username}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px]">
                        <div className="text-slate-300">
                          <div>
                            Chefe:{' '}
                            <strong className="text-white">
                              {biomeBoss.name}
                            </strong>
                          </div>
                          {nextFinalBiome && (
                            <div>
                              Ato 3:{' '}
                              <strong style={{ color: nextFinalBiome.accentColor }}>
                                {nextFinalBiome.name}
                              </strong>
                            </div>
                          )}
                        </div>
                        <span
                          className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-black text-slate-950 transition group-hover:brightness-110"
                          style={{ backgroundColor: biomeDef.accentColor }}
                        >
                          {isMultiplayer ? (isMyVote ? 'Votado ✓' : 'Votar') : 'Seguir'}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ACT 2 -> ACT 3 MANDATORY NEXT BIOME PREVIEW */}
          {!isBranchChoice && !isFinalCampaignClear && mandatoryNextBiome && (
            <div
              className="rounded-2xl border-2 bg-gradient-to-br from-slate-950/90 via-slate-900/90 to-slate-950/90 p-5 shadow-xl"
              style={{
                borderColor: `${mandatoryNextBiome.accentColor}88`,
                boxShadow: `0 0 32px ${mandatoryNextBiome.accentColor}26`,
              }}
            >
              <div
                className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.18em] mb-1.5"
                style={{ color: mandatoryNextBiome.accentColor }}
              >
                <Sparkles className="h-4 w-4" />
                Ato Final Obrigatório • Ato 3
              </div>
              <div className="font-display text-xl sm:text-2xl font-black text-white">
                {mandatoryNextBiome.id === 'abismo'
                  ? 'Ato 3: O Abismo — Domínio de Malakor'
                  : 'Ato 3: O Vulcão — Covil de Ignis'}
              </div>
              <p className="text-xs text-slate-300 mt-1">
                {mandatoryNextBiome.subtitle}
              </p>
              <div className="mt-3 rounded-lg border border-white/10 bg-slate-950/75 p-2.5 text-[11px] text-amber-200/95">
                <strong>Dica Tática:</strong> {mandatoryNextBiome.tacticalHint}
              </div>
            </div>
          )}

          {/* ACT 3 FINAL CAMPAIGN VICTORY ROUTE BANNER */}
          {isFinalCampaignClear && summary.completedRoute && (
            <div className="rounded-xl border border-amber-400/50 bg-gradient-to-r from-amber-950/40 via-slate-900/85 to-emerald-950/40 p-4 text-center">
              <div className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300">
                Rota Concluída
              </div>
              <div className="font-display text-base font-black text-slate-100 mt-1">
                {getCampaignRouteLabel(summary.completedRoute)}
              </div>
            </div>
          )}

          {/* Primary Action Buttons (Mandatory Act 2->3 OR Act 3 Final Victory) */}
          {!isBranchChoice && (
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
                        Pronto ({readyPlayerIds.length}/{totalMembers} prontos)
                      </>
                    ) : isFinalCampaignClear ? (
                      <>
                        <Trophy className="h-5 w-5" />
                        Consagrar Vitória da Campanha ({readyPlayerIds.length}/
                        {totalMembers})
                      </>
                    ) : (
                      <>
                        Avançar para {mandatoryNextBiome?.name ?? summary.nextAreaName}{' '}
                        ({readyPlayerIds.length}/{totalMembers} prontos)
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
              ) : isFinalCampaignClear ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void claimVictoryAndFinishRun()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400 px-6 py-3.5 font-display text-base font-black text-slate-950 shadow-lg shadow-amber-500/30 hover:brightness-110 transition disabled:opacity-50"
                >
                  <Trophy className="h-5 w-5" />
                  Consagrar Vitória da Campanha no Ranking
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void advanceToNextArea(mandatoryNextBiome?.id)
                  }
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-orange-400 to-amber-500 px-6 py-3.5 font-display text-base font-black text-slate-950 shadow-lg shadow-amber-500/25 hover:brightness-110 transition disabled:opacity-50"
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" /> Gerando novo
                      mapa...
                    </>
                  ) : (
                    <>
                      Partir para {mandatoryNextBiome?.name ?? summary.nextAreaName}
                      <ArrowRight className="h-5 w-5" />
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {isBranchChoice && isMultiplayer && !pusherConfigured && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void manualSync()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/20"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Sincronizar votos
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default AreaClearedModal;
