import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpCircle,
  Check,
  CheckCircle2,
  Dices,
  Eye,
  Heart,
  Info,
  Loader2,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Sword,
  Users,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  getHeroControllerId,
  type AllocatableStatKey,
  type AllocatedStats,
  type HeroClassName,
  type RandomSkillPickInput,
} from '@shared/types';
import type { SharedCombatSkill } from '@shared/data/unlockableSkills';
import { getActiveArtifactFromList } from '@shared/data/areas';
import { getKitSkillsForHero } from '@shared/utils/heroSkills';
import {
  MAX_MASTERY_SKILLS,
  findGlobalRandomSkillById,
  type SkillScalingStat,
} from '@shared/utils/skillPool';
import {
  DEFAULT_ALLOCATED_STATS,
  normalizeClassName,
  recalculateHeroStats,
} from '../data/gameData';
import {
  useBattleStore,
  type BattleCombatant,
  type HeroProgressionDraft,
  type HeroRandomSkillDecision,
} from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { api } from '../services/api';
import { sound } from '../utils/sound';

const STAT_META: Array<{
  key: AllocatableStatKey;
  label: string;
  short: string;
  tooltip: string;
  gainText: string;
  colorClass: string;
  icon: typeof Heart;
}> = [
  {
    key: 'vit',
    label: 'Vitalidade',
    short: 'VIT',
    tooltip: 'Cada ponto em Vitalidade concede +7 HP Máximo (+7 HP atual) e +1 DEF.',
    gainText: '+7 HP Máx (+7 atual), +1 DEF',
    colorClass: 'text-rose-300 border-rose-400/35 bg-rose-500/10',
    icon: Heart,
  },
  {
    key: 'str',
    label: 'Força',
    short: 'STR',
    tooltip: 'Cada ponto em Força concede +2 ATK físico e +2 HP Máximo (+2 HP atual).',
    gainText: '+2 ATK, +2 HP Máx (+2 atual)',
    colorClass: 'text-amber-300 border-amber-400/35 bg-amber-500/10',
    icon: Sword,
  },
  {
    key: 'int',
    label: 'Intelecto',
    short: 'INT',
    tooltip:
      'Cada ponto em Intelecto concede +2 MAG e +1 RES. A cada 2 pontos totais, também concede +1 Mana Máxima (+1 Mana atual).',
    gainText: '+2 MAG, +1 RES (+1 MP a cada 2 pts)',
    colorClass: 'text-sky-300 border-sky-400/35 bg-sky-500/10',
    icon: Sparkles,
  },
  {
    key: 'fort',
    label: 'Fortitude',
    short: 'FORT',
    tooltip: 'Cada ponto em Fortitude concede +2 DEF física e +2 RES mágica.',
    gainText: '+2 DEF, +2 RES',
    colorClass: 'text-emerald-300 border-emerald-400/35 bg-emerald-500/10',
    icon: Shield,
  },
  {
    key: 'agi',
    label: 'Agilidade',
    short: 'AGI',
    tooltip:
      'Cada ponto em Agilidade concede +1 SPD (iniciativa) e +1% de chance de Crítico.',
    gainText: '+1 SPD, +1% CRIT',
    colorClass: 'text-violet-300 border-violet-400/35 bg-violet-500/10',
    icon: Wind,
  },
];

function createEmptyDraft(): HeroProgressionDraft {
  return {
    statDeltas: { ...DEFAULT_ALLOCATED_STATS },
    randomSkillDecisions: [],
  };
}

function getSpentPoints(deltas: AllocatedStats): number {
  return deltas.vit + deltas.str + deltas.int + deltas.fort + deltas.agi;
}

function clampStatDeltasToBudget(
  deltas: AllocatedStats,
  maxBudget: number
): AllocatedStats {
  const next = { ...deltas };
  let excess = getSpentPoints(next) - Math.max(0, maxBudget);
  const order: AllocatableStatKey[] = ['agi', 'fort', 'int', 'str', 'vit'];
  for (const key of order) {
    if (excess <= 0) break;
    const cut = Math.min(next[key], excess);
    next[key] -= cut;
    excess -= cut;
  }
  return next;
}

function getScalingBadge(scalingStat: SkillScalingStat): {
  label: string;
  className: string;
} {
  switch (scalingStat) {
    case 'ATK':
      return {
        label: 'Escala com ATK',
        className: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
      };
    case 'MAG':
      return {
        label: 'Escala com MAG',
        className: 'border-violet-400/50 bg-violet-500/15 text-violet-200',
      };
    case 'DEF':
      return {
        label: 'Escala com DEF',
        className: 'border-sky-400/50 bg-sky-500/15 text-sky-200',
      };
    default:
      return {
        label: 'Utilidade',
        className: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
      };
  }
}

function getSkillTargetBadge(
  skill: Pick<SharedCombatSkill, 'targetType'>
): { label: string; className: string } {
  if (skill.targetType === 'all_enemies' || skill.targetType === 'all_allies') {
    return {
      label: 'AoE',
      className: 'border-rose-400/40 bg-rose-500/15 text-rose-200',
    };
  }
  if (skill.targetType === 'single_ally') {
    return {
      label: 'Aliado',
      className: 'border-teal-400/40 bg-teal-500/15 text-teal-200',
    };
  }
  if (skill.targetType === 'self') {
    return {
      label: 'Próprio',
      className: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
    };
  }
  return {
    label: 'Alvo Único',
    className: 'border-white/15 bg-white/5 text-slate-300',
  };
}

/**
 * Simulates a hero's masterySkillIds right BEFORE offer index `upToIndex`,
 * applying earlier decisions from `decisions`.
 */
function getSimulatedMasteryBeforeOffer(
  baseMasteryIds: string[],
  decisions: Array<HeroRandomSkillDecision | null>,
  upToIndex: number
): string[] {
  const list = [...baseMasteryIds];
  for (let i = 0; i < upToIndex; i++) {
    const dec = decisions[i];
    if (!dec || dec.chosenSkillId === 'skip_for_stat_point') continue;
    if (list.includes(dec.chosenSkillId)) continue;
    if (list.length >= MAX_MASTERY_SKILLS) {
      if (dec.replaceMasterySkillId) {
        const repIdx = list.indexOf(dec.replaceMasterySkillId);
        if (repIdx !== -1) {
          list[repIdx] = dec.chosenSkillId;
        }
      }
    } else {
      list.push(dec.chosenSkillId);
    }
  }
  return list;
}

function isHeroOfferDecisionComplete(
  baseMasteryIds: string[],
  offers: string[][],
  decisions: Array<HeroRandomSkillDecision | null>,
  offerIndex: number
): boolean {
  const offer = offers[offerIndex];
  if (!offer || offer.length === 0) return true;
  const dec = decisions[offerIndex];
  if (!dec) return false;
  if (dec.chosenSkillId === 'skip_for_stat_point') return true;
  if (!offer.includes(dec.chosenSkillId)) return false;

  const masteryBefore = getSimulatedMasteryBeforeOffer(
    baseMasteryIds,
    decisions,
    offerIndex
  );
  if (masteryBefore.length >= MAX_MASTERY_SKILLS) {
    return Boolean(
      dec.replaceMasterySkillId &&
        masteryBefore.includes(dec.replaceMasterySkillId)
    );
  }
  return true;
}

function countHeroBonusPointsFromSkips(
  decisions: Array<HeroRandomSkillDecision | null>,
  offersCount: number
): number {
  let bonus = 0;
  for (let i = 0; i < offersCount; i++) {
    if (decisions[i]?.chosenSkillId === 'skip_for_stat_point') {
      bonus += 1;
    }
  }
  return bonus;
}

export function LevelUpModal() {
  const progressionModalOpen = useBattleStore((s) => s.progressionModalOpen);
  const pendingEventAfterLevelUp = useBattleStore(
    (s) => s.pendingEventAfterLevelUp
  );
  const run = useBattleStore((s) => s.run);
  const allies = useBattleStore((s) => s.allies);
  const activeCombatantId = useBattleStore((s) => s.activeCombatantId);
  const closeProgressionModal = useBattleStore((s) => s.closeProgressionModal);
  const commitProgressionChanges = useBattleStore(
    (s) => s.commitProgressionChanges
  );

  const mpMode = useMultiplayerStore((s) => s.mode);
  const mpRoomCode = useMultiplayerStore((s) => s.roomCode);
  const mpRoom = useMultiplayerStore((s) => s.room);
  const mpMembers = useMultiplayerStore((s) => s.members);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const mpIsHost = useMultiplayerStore((s) => s.isHost);
  const setReadyCheck = useMultiplayerStore((s) => s.setReadyCheck);
  const forceAdvanceReadyCheck = useMultiplayerStore(
    (s) => s.forceAdvanceReadyCheck
  );
  const applyRoomUpdate = useMultiplayerStore((s) => s.applyRoomUpdate);

  const isCoop = mpMode === 'multiplayer' && Boolean(mpRoomCode);
  const isHeroEditable = (member: BattleCombatant | undefined): boolean => {
    if (!member) return false;
    if (!isCoop) return true;
    const ctrlId = getHeroControllerId(member);
    if (!ctrlId) return mpIsHost;
    return ctrlId === myPlayerId;
  };

  const isCoopPostCombatLevelUp =
    isCoop &&
    (mpRoom?.syncStateJson?.screenPhase === 'levelup' ||
      pendingEventAfterLevelUp);
  const readyPlayerIds =
    mpRoom?.readyChecksJson?.phase === 'levelup'
      ? mpRoom.readyChecksJson.readyPlayerIds ?? []
      : [];
  const amIReadyForMap = Boolean(
    myPlayerId && readyPlayerIds.includes(myPlayerId)
  );
  const totalCoopPlayers = Math.max(
    1,
    mpMembers.filter((m) => m.isPresent ?? true).length
  );

  const [selectedHeroId, setSelectedHeroId] = useState<string>('');
  const [activeOfferIdxByHero, setActiveOfferIdxByHero] = useState<
    Record<string, number>
  >({});
  const [drafts, setDrafts] = useState<Record<string, HeroProgressionDraft>>(
    {}
  );
  const [submitting, setSubmitting] = useState(false);
  const [forcingReturn, setForcingReturn] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  // Initialize fresh staging drafts ONLY when modal transitions closed -> open!
  // Incoming Pusher updates from other players NEVER reset the local player's in-progress drafts!
  useEffect(() => {
    if (!progressionModalOpen) {
      wasOpenRef.current = false;
      setLocalError(null);
      return;
    }
    if (allies.length === 0) return;

    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      const initialDrafts: Record<string, HeroProgressionDraft> = {};
      for (const ally of allies) {
        initialDrafts[ally.id] = createEmptyDraft();
      }
      setDrafts(initialDrafts);
      setActiveOfferIdxByHero({});
      setSubmitting(false);
      setForcingReturn(false);
      setLocalError(null);

      const editableAllies = allies.filter((a) => {
        if (!isCoop) return true;
        const ctrlId = getHeroControllerId(a);
        return ctrlId ? ctrlId === myPlayerId : mpIsHost;
      });
      const searchPool = editableAllies.length > 0 ? editableAllies : allies;

      const withRandomOffer = searchPool.find(
        (a) => (a.pendingRandomSkillOffers?.length ?? 0) > 0
      );
      const withAutoLearned = searchPool.find(
        (a) => (a.recentlyAutoLearnedSkillIds?.length ?? 0) > 0
      );
      const withPoints = searchPool.find((a) => a.unspentStatPoints > 0);
      const activeAlly = searchPool.find((a) => a.id === activeCombatantId);

      setSelectedHeroId(
        withRandomOffer?.id ??
          withAutoLearned?.id ??
          withPoints?.id ??
          activeAlly?.id ??
          searchPool[0].id
      );
    } else {
      setDrafts((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const ally of allies) {
          if (!next[ally.id]) {
            next[ally.id] = createEmptyDraft();
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
  }, [progressionModalOpen, allies, activeCombatantId, isCoop, myPlayerId, mpIsHost]);

  const hero: BattleCombatant | undefined =
    allies.find((a) => a.id === selectedHeroId) ?? allies[0];

  const heroDraft = hero
    ? drafts[hero.id] ?? createEmptyDraft()
    : createEmptyDraft();

  // Compute live preview stats for the currently viewed hero
  const preview = useMemo(() => {
    if (!hero) return null;
    const normClass = normalizeClassName(hero.className);
    const nextAllocated: AllocatedStats = {
      vit: hero.allocatedStats.vit + heroDraft.statDeltas.vit,
      str: hero.allocatedStats.str + heroDraft.statDeltas.str,
      int: hero.allocatedStats.int + heroDraft.statDeltas.int,
      fort: hero.allocatedStats.fort + heroDraft.statDeltas.fort,
      agi: hero.allocatedStats.agi + heroDraft.statDeltas.agi,
    };
    const activeArtifact = isCoop
      ? getActiveArtifactFromList(
          (hero.ownerPlayerId
            ? mpMembers.find((m) => m.playerId === hero.ownerPlayerId)
            : mpMembers[0]
          )?.relicsJson
        )
      : getActiveArtifactFromList(run?.relicsJson);
    const nextStats = recalculateHeroStats(
      normClass,
      hero.level,
      nextAllocated,
      hero.eventBonuses,
      hero.evolutionId,
      hero.equipment,
      activeArtifact
    );
    const vitAdded = heroDraft.statDeltas.vit;
    const strAdded = heroDraft.statDeltas.str;
    const prevIntPairs = Math.floor(hero.allocatedStats.int / 2);
    const nextIntPairs = Math.floor(nextAllocated.int / 2);
    const manaGain = Math.max(0, nextIntPairs - prevIntPairs);

    return {
      nextAllocated,
      nextStats,
      nextHp:
        hero.hp > 0
          ? Math.min(nextStats.maxHp, hero.hp + vitAdded * 7 + strAdded * 2)
          : hero.hp,
      nextMana: Math.min(nextStats.maxMana, hero.mana + manaGain),
    };
  }, [hero, heroDraft, isCoop, mpMembers, run]);

  if (!progressionModalOpen || !hero || !preview) return null;

  const heroClass: HeroClassName = normalizeClassName(hero.className);
  const canEditHero = isHeroEditable(hero);
  const heroOffers = hero.pendingRandomSkillOffers ?? [];
  const heroMasteryIds = Array.from(
    new Set([...(hero.masterySkillIds ?? []), ...(hero.unlockedSkillIds ?? [])])
  );
  const bonusPointsFromSkips = countHeroBonusPointsFromSkips(
    heroDraft.randomSkillDecisions,
    heroOffers.length
  );
  const effectiveMaxPoints = hero.unspentStatPoints + bonusPointsFromSkips;
  const spentForHero = getSpentPoints(heroDraft.statDeltas);
  const availablePoints = Math.max(0, effectiveMaxPoints - spentForHero);
  const xpPct = Math.max(
    0,
    Math.min(100, (hero.xp / Math.max(1, hero.xpToNext)) * 100)
  );

  // Auto-learned skills (Levels 2, 3, 4) — purely informative card!
  const heroKit = getKitSkillsForHero({
    className: heroClass,
    evolutionId: hero.evolutionId,
  });
  const recentlyAutoLearnedSkills = (hero.recentlyAutoLearnedSkillIds ?? [])
    .map((id) => heroKit.find((s) => s.id === id))
    .filter((s): s is SharedCombatSkill => Boolean(s));

  // Level 5+ Global Random Skill Offers
  const currentOfferIdx = Math.min(
    Math.max(0, activeOfferIdxByHero[hero.id] ?? 0),
    Math.max(0, heroOffers.length - 1)
  );
  const currentOfferSkillIds = heroOffers[currentOfferIdx] ?? [];
  const currentDecision = heroDraft.randomSkillDecisions[currentOfferIdx] ?? null;
  const simulatedMasteryBeforeCurrent = getSimulatedMasteryBeforeOffer(
    heroMasteryIds,
    heroDraft.randomSkillDecisions,
    currentOfferIdx
  );
  const needsReplacementForCurrent =
    simulatedMasteryBeforeCurrent.length >= MAX_MASTERY_SKILLS;

  // Check across editable heroes (all in solo, only own heroes in co-op!) whether any random skill offer is unresolved
  const editableAlliesList = allies.filter((a) => isHeroEditable(a));
  const heroesMissingRandomOffer = editableAlliesList.filter((a) => {
    const offers = a.pendingRandomSkillOffers ?? [];
    if (offers.length === 0) return false;
    const d = drafts[a.id] ?? createEmptyDraft();
    const baseMastery = Array.from(
      new Set([...(a.masterySkillIds ?? []), ...(a.unlockedSkillIds ?? [])])
    );
    for (let i = 0; i < offers.length; i++) {
      if (!isHeroOfferDecisionComplete(baseMastery, offers, d.randomSkillDecisions, i)) {
        return true;
      }
    }
    return false;
  });

  const totalStagedChanges = editableAlliesList.reduce((sum, a) => {
    const d = drafts[a.id];
    if (!d) return sum;
    const offersCount = (a.pendingRandomSkillOffers ?? []).length;
    let resolvedOffers = 0;
    for (let i = 0; i < offersCount; i++) {
      if (d.randomSkillDecisions[i]) resolvedOffers += 1;
    }
    return sum + getSpentPoints(d.statDeltas) + resolvedOffers;
  }, 0);

  const hasMissingRequiredSkills = heroesMissingRandomOffer.length > 0;

  const canConfirm =
    !submitting &&
    !hasMissingRequiredSkills &&
    (isCoop
      ? totalStagedChanges > 0
      : pendingEventAfterLevelUp || totalStagedChanges > 0);

  const adjustStat = (statKey: AllocatableStatKey, delta: 1 | -1) => {
    if (!canEditHero) return;
    if (delta === 1 && availablePoints <= 0) return;
    if (delta === -1 && heroDraft.statDeltas[statKey] <= 0) return;
    sound.playClick();
    setDrafts((prev) => {
      const curr = prev[hero.id] ?? createEmptyDraft();
      return {
        ...prev,
        [hero.id]: {
          ...curr,
          statDeltas: {
            ...curr.statDeltas,
            [statKey]: Math.max(0, curr.statDeltas[statKey] + delta),
          },
        },
      };
    });
  };

  const resetHeroDraft = () => {
    if (!canEditHero) return;
    sound.playClick();
    setDrafts((prev) => ({
      ...prev,
      [hero.id]: createEmptyDraft(),
    }));
  };

  const selectRandomOfferChoice = (
    offerIndex: number,
    chosenSkillId: string | 'skip_for_stat_point'
  ) => {
    if (!canEditHero || offerIndex >= heroOffers.length) return;
    sound.playClick();

    setDrafts((prev) => {
      const curr = prev[hero.id] ?? createEmptyDraft();
      const nextDecisions = [...curr.randomSkillDecisions];
      while (nextDecisions.length < heroOffers.length) {
        nextDecisions.push(null);
      }

      const prevDec = nextDecisions[offerIndex];
      if (prevDec?.chosenSkillId === chosenSkillId) {
        // Toggle off selection
        nextDecisions[offerIndex] = null;
      } else {
        nextDecisions[offerIndex] = {
          chosenSkillId,
          replaceMasterySkillId:
            chosenSkillId === 'skip_for_stat_point'
              ? undefined
              : prevDec?.replaceMasterySkillId,
        };
      }

      // If changing an earlier offer invalidates a later offer's replacement slot, clear invalid replacement
      for (let j = offerIndex + 1; j < heroOffers.length; j++) {
        const laterDec = nextDecisions[j];
        if (!laterDec || laterDec.chosenSkillId === 'skip_for_stat_point') continue;
        const simBefore = getSimulatedMasteryBeforeOffer(
          heroMasteryIds,
          nextDecisions,
          j
        );
        if (
          laterDec.replaceMasterySkillId &&
          !simBefore.includes(laterDec.replaceMasterySkillId)
        ) {
          nextDecisions[j] = {
            ...laterDec,
            replaceMasterySkillId: undefined,
          };
        }
      }

      const nextBonus = countHeroBonusPointsFromSkips(
        nextDecisions,
        heroOffers.length
      );
      const nextMaxBudget = hero.unspentStatPoints + nextBonus;
      const nextDeltas = clampStatDeltasToBudget(
        curr.statDeltas,
        nextMaxBudget
      );

      return {
        ...prev,
        [hero.id]: {
          ...curr,
          statDeltas: nextDeltas,
          randomSkillDecisions: nextDecisions,
        },
      };
    });
  };

  const selectReplacementMasterySlot = (
    offerIndex: number,
    replaceSkillId: string
  ) => {
    if (!canEditHero || offerIndex >= heroOffers.length) return;
    sound.playClick();
    setDrafts((prev) => {
      const curr = prev[hero.id] ?? createEmptyDraft();
      const nextDecisions = [...curr.randomSkillDecisions];
      const existing = nextDecisions[offerIndex];
      if (!existing || existing.chosenSkillId === 'skip_for_stat_point') {
        return prev;
      }
      nextDecisions[offerIndex] = {
        ...existing,
        replaceMasterySkillId: replaceSkillId,
      };
      return {
        ...prev,
        [hero.id]: {
          ...curr,
          randomSkillDecisions: nextDecisions,
        },
      };
    });
  };

  const reportModalError = (err: unknown, fallback: string) => {
    const message = err instanceof Error ? err.message : fallback;
    setLocalError(message);
    useBattleStore.setState({ errorMessage: message });
  };

  const submitCoopProgressionDrafts = async (): Promise<boolean> => {
    if (!mpRoomCode) return false;
    let savedAny = false;
    let lastServerRes: Awaited<
      ReturnType<typeof api.sendRoomHeroProgression>
    > | null = null;
    const savedHeroIds = new Set<string>();

    for (let idx = 0; idx < allies.length; idx++) {
      const ally = allies[idx];
      if (!isHeroEditable(ally)) continue;
      const d = drafts[ally.id];
      if (!d) continue;

      const spent = getSpentPoints(d.statDeltas);
      const offersCount = (ally.pendingRandomSkillOffers ?? []).length;
      const randomSkillPicks: RandomSkillPickInput[] = [];
      for (let i = 0; i < offersCount; i++) {
        const dec = d.randomSkillDecisions[i];
        if (!dec) break;
        randomSkillPicks.push({
          heroId: ally.id,
          chosenSkillId: dec.chosenSkillId,
          replaceMasterySkillId: dec.replaceMasterySkillId,
        });
      }

      if (spent === 0 && randomSkillPicks.length === 0) {
        continue;
      }

      const heroSlot = typeof ally.slot === 'number' ? ally.slot : idx;
      lastServerRes = await api.sendRoomHeroProgression(mpRoomCode, {
        heroSlot,
        heroId: ally.id,
        statDeltas: spent > 0 ? d.statDeltas : undefined,
        randomSkillPicks:
          randomSkillPicks.length > 0 ? randomSkillPicks : undefined,
      });
      savedAny = true;
      savedHeroIds.add(ally.id);
    }

    if (savedAny && lastServerRes) {
      sound.playLevelUp();
      setDrafts((prev) => {
        const next = { ...prev };
        for (const id of savedHeroIds) {
          next[id] = createEmptyDraft();
        }
        return next;
      });
      // Apply the returned authoritative state directly (ZERO extra GET /sync!)
      applyRoomUpdate(
        lastServerRes.room,
        lastServerRes.members,
        lastServerRes.run
      );
    }
    return savedAny;
  };

  const handleConfirm = async () => {
    if (!canConfirm) return;
    setLocalError(null);
    setSubmitting(true);
    try {
      if (isCoop) {
        await submitCoopProgressionDrafts();
        if (!isCoopPostCombatLevelUp) {
          closeProgressionModal();
        }
      } else {
        await commitProgressionChanges(drafts);
      }
    } catch (err) {
      reportModalError(err, 'Falha ao salvar a evolução dos heróis.');
    } finally {
      setSubmitting(false);
    }
  };

  // Unified atomic Co-op Ready flow:
  // 1) If staged stat/skill drafts exist, save them first via hero-progression & await success
  // 2) Then call POST /api/rooms/:code/ready-check (returning full room state directly)
  const handleCoopReadyForMap = async () => {
    if (submitting || forcingReturn || hasMissingRequiredSkills) return;
    setLocalError(null);
    setSubmitting(true);
    try {
      const hadUnsaved = totalStagedChanges > 0;
      if (hadUnsaved) {
        await submitCoopProgressionDrafts();
      }
      const targetReady = hadUnsaved ? true : !amIReadyForMap;
      const ok = await setReadyCheck('levelup', targetReady);
      if (!ok) {
        const mpErr = useMultiplayerStore.getState().errorMessage;
        reportModalError(
          new Error(mpErr ?? 'Não foi possível confirmar o status Pronto.'),
          'Não foi possível confirmar o status Pronto.'
        );
      }
    } catch (err) {
      reportModalError(
        err,
        'Erro ao confirmar pontos e marcar Pronto para o Mapa.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleHostForceReturnToMap = async () => {
    if (!mpIsHost || forcingReturn || submitting) return;
    setLocalError(null);
    setForcingReturn(true);
    try {
      const ok = await forceAdvanceReadyCheck('levelup');
      if (!ok) {
        const mpErr = useMultiplayerStore.getState().errorMessage;
        reportModalError(
          new Error(mpErr ?? 'Falha ao forçar retorno ao Mapa.'),
          'Falha ao forçar retorno ao Mapa.'
        );
      }
    } catch (err) {
      reportModalError(err, 'Falha ao forçar retorno ao Mapa.');
    } finally {
      setForcingReturn(false);
    }
  };

  const statPreviewItems: Array<{
    label: string;
    current: string;
    next: string;
    diffText: string | null;
    tone: string;
  }> = [
    {
      label: 'HP Máx',
      current: `${hero.hp}/${hero.maxHp}`,
      next: `${preview.nextHp}/${preview.nextStats.maxHp}`,
      diffText:
        preview.nextStats.maxHp > hero.maxHp
          ? `+${preview.nextStats.maxHp - hero.maxHp}`
          : null,
      tone: 'text-rose-300',
    },
    {
      label: 'Mana',
      current: `${hero.mana}/${hero.maxMana}`,
      next: `${preview.nextMana}/${preview.nextStats.maxMana}`,
      diffText:
        preview.nextStats.maxMana > hero.maxMana
          ? `+${preview.nextStats.maxMana - hero.maxMana}`
          : null,
      tone: 'text-sky-300',
    },
    {
      label: 'ATK',
      current: String(hero.atk),
      next: String(preview.nextStats.atk),
      diffText:
        preview.nextStats.atk > hero.atk
          ? `+${preview.nextStats.atk - hero.atk}`
          : null,
      tone: 'text-amber-200',
    },
    {
      label: 'MAG',
      current: String(hero.mag),
      next: String(preview.nextStats.mag),
      diffText:
        preview.nextStats.mag > hero.mag
          ? `+${preview.nextStats.mag - hero.mag}`
          : null,
      tone: 'text-fuchsia-200',
    },
    {
      label: 'DEF',
      current: String(hero.def),
      next: String(preview.nextStats.def),
      diffText:
        preview.nextStats.def > hero.def
          ? `+${preview.nextStats.def - hero.def}`
          : null,
      tone: 'text-emerald-200',
    },
    {
      label: 'RES',
      current: String(hero.res),
      next: String(preview.nextStats.res),
      diffText:
        preview.nextStats.res > hero.res
          ? `+${preview.nextStats.res - hero.res}`
          : null,
      tone: 'text-cyan-200',
    },
    {
      label: 'SPD',
      current: String(hero.spd),
      next: String(preview.nextStats.spd),
      diffText:
        preview.nextStats.spd > hero.spd
          ? `+${preview.nextStats.spd - hero.spd}`
          : null,
      tone: 'text-violet-200',
    },
    {
      label: 'CRIT',
      current: `${Math.round(hero.crit * 100)}%`,
      next: `${Math.round(preview.nextStats.crit * 100)}%`,
      diffText:
        Math.round(preview.nextStats.crit * 100) > Math.round(hero.crit * 100)
          ? `+${
              Math.round(preview.nextStats.crit * 100) -
              Math.round(hero.crit * 100)
            }%`
          : null,
      tone: 'text-yellow-200',
    },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/78 p-4 py-6 backdrop-blur-md overflow-y-auto">
      <div className="w-full max-w-4xl my-auto overflow-hidden rounded-2xl border border-amber-400/30 bg-slate-950/94 shadow-2xl shadow-black/90">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 bg-gradient-to-r from-amber-500/20 via-purple-500/15 to-slate-900/70 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/20 text-amber-300 shadow-lg shadow-amber-500/15">
              <ArrowUpCircle className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-amber-100">
                  {pendingEventAfterLevelUp
                    ? 'Vitória! Evolução da Party'
                    : 'Heróis & Evolução de Atributos'}
                </h2>
                {pendingEventAfterLevelUp && (
                  <span className="rounded-full border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                    Pós-Combate
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300/85">
                {pendingEventAfterLevelUp
                  ? 'Distribua seus pontos de status e decida habilidades aleatórias (Nv. 5+) antes de continuar.'
                  : 'Inspecione os atributos da equipe, aloque pontos disponíveis e gerencie habilidades extras.'}
              </p>
            </div>
          </div>

          {!pendingEventAfterLevelUp && (
            <button
              type="button"
              onClick={closeProgressionModal}
              title="Fechar"
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 hover:bg-white/10 hover:text-white transition"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Party Hero Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-slate-900/60 px-6 py-3">
          {allies.map((member) => {
            const isSelected = member.id === hero.id;
            const memberEditable = isHeroEditable(member);
            const d = drafts[member.id] ?? createEmptyDraft();
            const memberOffers = member.pendingRandomSkillOffers ?? [];
            const memberBonusPts = countHeroBonusPointsFromSkips(
              d.randomSkillDecisions,
              memberOffers.length
            );
            const remainingPts = Math.max(
              0,
              member.unspentStatPoints +
                memberBonusPts -
                getSpentPoints(d.statDeltas)
            );
            const memberMastery = Array.from(
              new Set([
                ...(member.masterySkillIds ?? []),
                ...(member.unlockedSkillIds ?? []),
              ])
            );
            let memberMissingOffer = false;
            if (memberEditable && memberOffers.length > 0) {
              for (let i = 0; i < memberOffers.length; i++) {
                if (
                  !isHeroOfferDecisionComplete(
                    memberMastery,
                    memberOffers,
                    d.randomSkillDecisions,
                    i
                  )
                ) {
                  memberMissingOffer = true;
                  break;
                }
              }
            }
            const memberOffersResolved =
              memberEditable && memberOffers.length > 0 && !memberMissingOffer;
            const hasAutoLearned =
              (member.recentlyAutoLearnedSkillIds?.length ?? 0) > 0;

            return (
              <button
                key={member.id}
                type="button"
                onClick={() => {
                  sound.playClick();
                  setSelectedHeroId(member.id);
                }}
                className={`relative flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                  isSelected
                    ? 'border-amber-400 bg-amber-500/18 text-amber-100 shadow-lg shadow-amber-500/15'
                    : memberMissingOffer
                    ? 'border-fuchsia-400/60 bg-fuchsia-950/35 text-fuchsia-100 hover:border-fuchsia-300'
                    : isCoop && memberEditable
                    ? 'border-sky-400/45 bg-sky-950/25 text-sky-100 hover:border-sky-300'
                    : 'border-white/10 bg-slate-900/80 text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                {isCoop && !memberEditable && (
                  <Eye className="h-3 w-3 text-slate-400 shrink-0" />
                )}
                <span className="font-bold">
                  {isCoop && member.ownerUsername
                    ? `${member.evolutionName ?? member.className} • @${member.ownerUsername}`
                    : member.name}
                </span>
                {isCoop &&
                  member.controllerPlayerId &&
                  member.ownerPlayerId &&
                  member.controllerPlayerId !== member.ownerPlayerId && (
                    <span className="rounded-md border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200">
                      Assumido por{' '}
                      {member.controllerPlayerId === myPlayerId
                        ? '@Você'
                        : `@${member.controllerUsername ?? 'Host'}`}
                    </span>
                  )}
                <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                  Nv.{member.level}
                </span>
                {remainingPts > 0 && memberEditable && (
                  <span className="rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-black text-slate-950">
                    +{remainingPts}
                  </span>
                )}
                {hasAutoLearned && (
                  <span className="rounded-full bg-emerald-400/25 border border-emerald-400/60 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                    ⚡ Kit
                  </span>
                )}
                {memberMissingOffer && (
                  <span className="rounded-full bg-fuchsia-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950 animate-pulse">
                    🎲 Skill
                  </span>
                )}
                {memberOffersResolved && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-400/25 border border-emerald-400/60 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                    <Check className="h-2.5 w-2.5" /> Skill
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="space-y-5 p-6 max-h-[65vh] overflow-y-auto">
          {/* Hero Summary + Live Attribute Preview (Current -> Green New Value) */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/75 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-base font-bold text-slate-100">
                    {hero.name}
                  </span>
                  <span className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                    {hero.evolutionName ?? heroClass} • Nível {hero.level}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2.5">
                  <div className="h-2 w-52 rounded-full bg-slate-950 border border-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-purple-500 via-fuchsia-400 to-amber-300 transition-all duration-300"
                      style={{ width: `${xpPct}%` }}
                    />
                  </div>
                  <span className="font-mono text-[11px] text-slate-300">
                    XP {hero.xp} / {hero.xpToNext}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {(spentForHero > 0 ||
                  heroDraft.randomSkillDecisions.some(Boolean)) && (
                  <button
                    type="button"
                    onClick={resetHeroDraft}
                    title="Desfazer alterações neste herói"
                    className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:bg-white/10 hover:text-white transition"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Redefinir
                  </button>
                )}
                <div
                  className={`rounded-xl border px-3.5 py-1.5 text-center transition ${
                    availablePoints > 0
                      ? 'border-amber-400/75 bg-amber-500/18 text-amber-200 shadow-lg shadow-amber-500/15'
                      : 'border-white/10 bg-slate-950/70 text-slate-400'
                  }`}
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider">
                    Pontos Disponíveis:{' '}
                    <span className="font-mono text-sm font-black text-amber-300">
                      {availablePoints}
                    </span>
                    {bonusPointsFromSkips > 0 && (
                      <span className="ml-1 text-[9px] text-emerald-300">
                        (+{bonusPointsFromSkips} recusa)
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 8 Stats Grid with Green Preview */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-center">
              {statPreviewItems.map((s) => (
                <div
                  key={s.label}
                  className={`rounded-xl border px-2 py-2 transition ${
                    s.diffText
                      ? 'border-emerald-400/55 bg-emerald-950/35'
                      : 'border-white/5 bg-slate-950/75'
                  }`}
                >
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    {s.label}
                  </div>
                  {s.diffText ? (
                    <div className="mt-0.5 flex flex-col items-center leading-tight">
                      <span className="font-mono text-[10px] text-slate-400 line-through">
                        {s.current}
                      </span>
                      <span className="font-mono text-xs font-black text-emerald-400">
                        {s.next}
                      </span>
                      <span className="font-mono text-[9px] font-bold text-emerald-300">
                        ({s.diffText})
                      </span>
                    </div>
                  ) : (
                    <div className={`mt-1 font-mono text-xs font-bold ${s.tone}`}>
                      {s.current}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Read-only notice when inspecting a teammate's hero in Co-op */}
          {isCoop && !canEditHero && (
            <div className="flex items-center gap-2 rounded-xl border border-slate-600/50 bg-slate-900/85 px-4 py-2.5 text-xs text-slate-300">
              <Lock className="h-4 w-4 text-amber-300 shrink-0" />
              <span>
                Modo somente leitura — apenas{' '}
                <strong className="text-amber-200">
                  @{hero.ownerUsername ?? 'o dono'}
                </strong>{' '}
                pode distribuir pontos ou escolher habilidades para este herói.
              </span>
            </div>
          )}

          {/* Levels 2, 3, 4: Informative Card for Auto-Learned Core Kit Skills (NO selection buttons!) */}
          {recentlyAutoLearnedSkills.length > 0 && (
            <div className="rounded-2xl border border-emerald-400/60 bg-gradient-to-br from-emerald-950/55 via-slate-900/92 to-teal-950/35 p-4 shadow-xl shadow-emerald-950/40">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-emerald-300 fill-emerald-300" />
                  <h3 className="font-display text-sm md:text-base font-bold text-emerald-100">
                    ⚡ Nova Habilidade Aprendida Automaticamente
                  </h3>
                </div>
                <span className="rounded-full border border-emerald-400/45 bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                  Kit Fixo • {hero.evolutionName ?? heroClass}
                </span>
              </div>

              <div
                className={`grid grid-cols-1 ${
                  recentlyAutoLearnedSkills.length > 1 ? 'md:grid-cols-2' : ''
                } gap-3`}
              >
                {recentlyAutoLearnedSkills.map((skill) => {
                  const targetBadge = getSkillTargetBadge(skill);
                  return (
                    <div
                      key={skill.id}
                      className="rounded-xl border border-emerald-400/45 bg-slate-950/80 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                          <span className="text-sm font-bold text-emerald-100">
                            {skill.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-md border border-sky-400/40 bg-sky-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-200">
                            {skill.manaCost} MP
                          </span>
                          <span className="rounded-md border border-amber-400/35 bg-amber-950/60 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                            {skill.cooldown > 0
                              ? `Recarga: ${skill.cooldown}t`
                              : 'Sem recarga'}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${targetBadge.className}`}
                          >
                            {targetBadge.label}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {skill.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Level 5+: Global Random Skill Offer Section (Choose 1 of 3 or Skip for +1 Stat Point) */}
          {canEditHero && heroOffers.length > 0 && (
            <div className="rounded-2xl border border-fuchsia-400/60 bg-gradient-to-br from-fuchsia-950/50 via-slate-900/92 to-amber-950/35 p-4 shadow-xl shadow-fuchsia-950/40">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Dices className="h-4 w-4 text-fuchsia-300 animate-pulse" />
                  <h3 className="font-display text-sm md:text-base font-bold text-amber-100">
                    🎲 Habilidades Aleatórias — Escolha 1 de 3
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-fuchsia-400/45 bg-fuchsia-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold text-fuchsia-200">
                    Slots Extras: {simulatedMasteryBeforeCurrent.length}/
                    {MAX_MASTERY_SKILLS}
                  </span>
                  {heroOffers.length > 1 && (
                    <div className="flex items-center gap-1">
                      {heroOffers.map((_, idx) => {
                        const complete = isHeroOfferDecisionComplete(
                          heroMasteryIds,
                          heroOffers,
                          heroDraft.randomSkillDecisions,
                          idx
                        );
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              sound.playClick();
                              setActiveOfferIdxByHero((prev) => ({
                                ...prev,
                                [hero.id]: idx,
                              }));
                            }}
                            className={`rounded-lg border px-2 py-0.5 font-mono text-[10px] font-bold transition ${
                              idx === currentOfferIdx
                                ? 'border-amber-300 bg-amber-400 text-slate-950'
                                : complete
                                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                                : 'border-white/20 bg-slate-900 text-slate-300 hover:border-fuchsia-300'
                            }`}
                          >
                            {complete ? '✓ ' : ''}#{idx + 1}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* 3 Random Skill Cards Side by Side */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {currentOfferSkillIds.map((skillId) => {
                  const skill = findGlobalRandomSkillById(skillId);
                  if (!skill) return null;
                  const isSelectedCard =
                    currentDecision?.chosenSkillId === skill.id;
                  const alreadyTakenInEarlierOffer =
                    simulatedMasteryBeforeCurrent.includes(skill.id);
                  const scalingBadge = getScalingBadge(skill.scalingStat);
                  const targetBadge = getSkillTargetBadge(skill);

                  return (
                    <button
                      key={skill.id}
                      type="button"
                      disabled={alreadyTakenInEarlierOffer}
                      onClick={() =>
                        selectRandomOfferChoice(currentOfferIdx, skill.id)
                      }
                      className={`relative flex flex-col justify-between text-left rounded-xl border p-3.5 transition-all ${
                        isSelectedCard
                          ? 'border-amber-300 bg-gradient-to-b from-amber-500/20 to-fuchsia-950/50 ring-2 ring-amber-300/60 shadow-lg shadow-amber-500/20 scale-[1.01]'
                          : alreadyTakenInEarlierOffer
                          ? 'border-emerald-500/25 bg-slate-950/50 opacity-50 cursor-not-allowed'
                          : 'border-white/15 bg-slate-950/85 hover:border-fuchsia-300/80 hover:bg-slate-900/95'
                      }`}
                    >
                      <div>
                        {/* Title + Mana */}
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <span className="text-xs font-bold text-slate-100 leading-snug">
                            {skill.name}
                          </span>
                          <span className="shrink-0 rounded-md border border-sky-400/40 bg-sky-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-200">
                            {skill.manaCost} MP
                          </span>
                        </div>

                        {/* Origin Class Tag + Scaling Stat Badge + Cooldown + Target */}
                        <div className="flex flex-wrap items-center gap-1.5 mb-2">
                          <span className="rounded border border-fuchsia-400/45 bg-fuchsia-500/15 px-1.5 py-0.5 text-[9px] font-bold text-fuchsia-200">
                            Origem: {skill.originClassName}
                          </span>
                          {skill.originSource === 'mastery' && (
                            <span className="rounded border border-yellow-400/45 bg-yellow-500/15 px-1.5 py-0.5 text-[9px] font-bold text-yellow-200">
                              Maestria Global
                            </span>
                          )}
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${scalingBadge.className}`}
                          >
                            {scalingBadge.label}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${targetBadge.className}`}
                          >
                            {targetBadge.label}
                          </span>
                          <span className="rounded border border-amber-400/35 bg-amber-950/50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-200">
                            {skill.cooldown > 0
                              ? `Recarga: ${skill.cooldown}t`
                              : 'Sem recarga'}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {skill.description}
                        </p>
                      </div>

                      <div className="mt-3 pt-2 border-t border-white/10">
                        {alreadyTakenInEarlierOffer ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Já
                            selecionada
                          </span>
                        ) : isSelectedCard ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-black text-slate-950 w-full justify-center">
                            <Check className="h-3.5 w-3.5" />
                            Selecionada
                          </span>
                        ) : (
                          <span className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200 w-full">
                            {needsReplacementForCurrent
                              ? 'Escolher para Substituir'
                              : 'Selecionar Habilidade'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Replacement Slot Picker when hero already has 4 extra skills */}
              {needsReplacementForCurrent &&
                currentDecision &&
                currentDecision.chosenSkillId !== 'skip_for_stat_point' && (
                  <div className="mt-3 rounded-xl border border-amber-400/55 bg-amber-950/35 p-3">
                    <div className="flex items-center gap-2 mb-2 text-xs font-bold text-amber-200">
                      <RefreshCw className="h-3.5 w-3.5 text-amber-300" />
                      Limite de {MAX_MASTERY_SKILLS} habilidades extras atingido
                      — escolha qual habilidade substituir:
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {simulatedMasteryBeforeCurrent.map((existingId) => {
                        const existingSkill =
                          findGlobalRandomSkillById(existingId);
                        if (!existingSkill) return null;
                        const isPickedForReplace =
                          currentDecision.replaceMasterySkillId === existingId;
                        return (
                          <button
                            key={existingId}
                            type="button"
                            onClick={() =>
                              selectReplacementMasterySlot(
                                currentOfferIdx,
                                existingId
                              )
                            }
                            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition ${
                              isPickedForReplace
                                ? 'border-rose-400 bg-rose-500/20 text-rose-100 ring-1 ring-rose-400/70'
                                : 'border-white/15 bg-slate-950/80 text-slate-200 hover:border-amber-400/60'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-bold truncate">
                                {existingSkill.name}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                Origem: {existingSkill.originClassName} •{' '}
                                {existingSkill.manaCost} MP
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold ${
                                isPickedForReplace
                                  ? 'bg-rose-400 text-slate-950'
                                  : 'bg-white/10 text-slate-300'
                              }`}
                            >
                              {isPickedForReplace ? 'Substituir ✓' : 'Trocar'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* Subtle Secondary Button: Skip Offer for +1 Stat Point */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                <span className="text-[11px] text-slate-400">
                  Nenhuma das 3 habilidades combina com sua build atual?
                </span>
                <button
                  type="button"
                  onClick={() =>
                    selectRandomOfferChoice(
                      currentOfferIdx,
                      'skip_for_stat_point'
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    currentDecision?.chosenSkillId === 'skip_for_stat_point'
                      ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100 ring-1 ring-emerald-400/60'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:border-amber-400/50 hover:text-amber-200'
                  }`}
                >
                  {currentDecision?.chosenSkillId === 'skip_for_stat_point' && (
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                  )}
                  Recusar opções (+1 Ponto de Status)
                </button>
              </div>
            </div>
          )}

          {/* Stat Allocation Controls (- / +) */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Alocação de Status
              </h3>
              <span className="text-[11px] text-slate-400">
                Ajuste com <strong className="text-slate-200">-</strong> e{' '}
                <strong className="text-slate-200">+</strong> antes de confirmar
              </span>
            </div>

            <div className="space-y-2">
              {STAT_META.map((stat) => {
                const Icon = stat.icon;
                const baseAlloc = hero.allocatedStats[stat.key] ?? 0;
                const stagedDelta = heroDraft.statDeltas[stat.key] ?? 0;
                const totalAfter = baseAlloc + stagedDelta;
                const nextIntGivesMana =
                  stat.key === 'int' && (totalAfter + 1) % 2 === 0;

                return (
                  <div
                    key={stat.key}
                    title={stat.tooltip}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition ${
                      stagedDelta > 0
                        ? 'border-emerald-400/45 bg-emerald-950/20'
                        : 'border-white/10 bg-slate-900/65'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${stat.colorClass}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-100">
                            {stat.label}{' '}
                            <span className="font-mono text-slate-400">
                              ({stat.short})
                            </span>
                          </span>
                          <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-200">
                            {baseAlloc}
                            {stagedDelta > 0 && (
                              <span className="text-emerald-400">
                                {' '}
                                +{stagedDelta}
                              </span>
                            )}{' '}
                            pts
                          </span>
                          {nextIntGivesMana && availablePoints > 0 && (
                            <span className="rounded border border-sky-400/45 bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold text-sky-200">
                              Próx: +1 MP!
                            </span>
                          )}
                          <span
                            title={stat.tooltip}
                            className="inline-flex text-slate-500 hover:text-slate-300 cursor-help"
                          >
                            <Info className="h-3 w-3" />
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate">
                          {stat.gainText}
                        </p>
                      </div>
                    </div>

                    {/* - / + Buttons (hidden in read-only teammate inspection mode) */}
                    {canEditHero ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={stagedDelta <= 0 || submitting}
                          onClick={() => adjustStat(stat.key, -1)}
                          aria-label={`Remover ponto de ${stat.label}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-950/80 text-slate-200 hover:border-rose-400/60 hover:bg-rose-500/15 hover:text-rose-200 transition disabled:opacity-30"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span
                          className={`w-7 text-center font-mono text-xs font-black ${
                            stagedDelta > 0 ? 'text-emerald-400' : 'text-slate-400'
                          }`}
                        >
                          {stagedDelta > 0 ? `+${stagedDelta}` : '0'}
                        </span>
                        <button
                          type="button"
                          disabled={availablePoints <= 0 || submitting}
                          onClick={() => adjustStat(stat.key, 1)}
                          aria-label={`Adicionar ponto em ${stat.label}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-400 hover:text-slate-950 transition disabled:opacity-30 disabled:hover:bg-amber-500/15 disabled:hover:text-amber-200"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="shrink-0 rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1 font-mono text-[10px] font-semibold text-slate-400">
                        Somente leitura
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Already Learned Extra / Random Skills Reference */}
          {heroMasteryIds.length > 0 && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Habilidades Aleatórias / Maestria ({heroMasteryIds.length}/
                {MAX_MASTERY_SKILLS})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {heroMasteryIds.map((skillId) => {
                  const sk = findGlobalRandomSkillById(skillId);
                  if (!sk) return null;
                  const scaling = getScalingBadge(sk.scalingStat);
                  return (
                    <div
                      key={sk.id}
                      className="rounded-xl border border-fuchsia-400/30 bg-fuchsia-950/20 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-fuchsia-100 truncate">
                          <Check className="h-3.5 w-3.5 text-fuchsia-300 shrink-0" />
                          <span className="truncate">{sk.name}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-sky-300">
                          {sk.manaCost} MP
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 mb-1">
                        <span className="rounded border border-fuchsia-400/35 bg-fuchsia-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-fuchsia-200">
                          Origem: {sk.originClassName}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${scaling.className}`}
                        >
                          {scaling.label}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-snug">
                        {sk.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Co-op Live Ready Roster Strip (updates cleanly without touching local stat drafts!) */}
        {isCoopPostCombatLevelUp && mpMembers.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950/70 px-6 py-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-400 font-semibold mr-1">
                Status do Grupo:
              </span>
              {mpMembers.map((m) => {
                const isMemberReady = readyPlayerIds.includes(m.playerId);
                return (
                  <span
                    key={m.playerId}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${
                      isMemberReady
                        ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/15 bg-white/5 text-slate-300'
                    }`}
                  >
                    {isMemberReady ? (
                      <Check className="h-3 w-3 text-emerald-300" />
                    ) : (
                      <Users className="h-3 w-3 text-slate-400" />
                    )}
                    @{m.username}
                  </span>
                );
              })}
            </div>
            <span className="font-mono text-[11px] font-bold text-amber-300">
              {readyPlayerIds.length}/{totalCoopPlayers} prontos
            </span>
          </div>
        )}

        {/* Red Error Banner if hero-progression or ready-check fails */}
        {localError && (
          <div className="flex items-center justify-between gap-3 border-b border-rose-500/50 bg-rose-950/85 px-6 py-2.5 text-xs font-semibold text-rose-100">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-300 shrink-0" />
              {localError}
            </span>
            <button
              type="button"
              onClick={() => setLocalError(null)}
              className="rounded p-0.5 text-rose-200 hover:bg-rose-500/25"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Footer Confirm Bar */}
        <div className="flex flex-col gap-2.5 border-t border-white/10 bg-slate-900/80 px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              {heroesMissingRandomOffer.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-fuchsia-300">
                  <Dices className="h-3.5 w-3.5 shrink-0" />
                  Resolva a oferta aleatória (escolha 1 ou recuse) para:{' '}
                  <strong className="text-amber-200">
                    {heroesMissingRandomOffer.map((h) => h.name).join(', ')}
                  </strong>
                </span>
              ) : totalStagedChanges > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Alterações prontas — clique para salvar e continuar!
                </span>
              ) : isCoopPostCombatLevelUp ? (
                <span className="text-slate-300">
                  {editableAlliesList.some((a) => a.unspentStatPoints > 0)
                    ? 'Distribua seus pontos agora ou clique em Pronto para continuar.'
                    : 'Sem pendências nos seus heróis — marque Pronto para voltar ao Mapa!'}
                </span>
              ) : pendingEventAfterLevelUp ? (
                <span className="text-slate-400">
                  Você pode distribuir pontos agora ou guardar para depois e
                  continuar.
                </span>
              ) : (
                <span className="text-slate-400">
                  Inspeção da party — aloque pontos para habilitar a confirmação.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!pendingEventAfterLevelUp && !isCoopPostCombatLevelUp && (
                <button
                  type="button"
                  onClick={closeProgressionModal}
                  className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/10 transition"
                >
                  Fechar
                </button>
              )}

              {isCoopPostCombatLevelUp ? (
                <>
                  {totalStagedChanges > 0 && (
                    <button
                      type="button"
                      disabled={!canConfirm}
                      onClick={() => void handleConfirm()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-500/20 px-4 py-2.5 text-xs font-bold text-amber-100 hover:bg-amber-500/30 transition disabled:opacity-35"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Salvar Alterações
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={submitting || forcingReturn || hasMissingRequiredSkills}
                    onClick={() => void handleCoopReadyForMap()}
                    className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-black shadow-lg transition disabled:opacity-35 disabled:cursor-not-allowed ${
                      amIReadyForMap && totalStagedChanges === 0
                        ? 'border border-emerald-300/80 bg-emerald-500/25 text-emerald-100 hover:bg-emerald-500/35'
                        : 'bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 text-slate-950 shadow-amber-500/25 hover:from-amber-400 hover:to-orange-400'
                    }`}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Confirmando...
                      </>
                    ) : (
                      <>
                        <Users className="h-4 w-4" />
                        {totalStagedChanges > 0
                          ? `Confirmar e Pronto (${readyPlayerIds.length}/${totalCoopPlayers})`
                          : amIReadyForMap
                          ? `✓ Pronto (${readyPlayerIds.length}/${totalCoopPlayers})`
                          : `Pronto para o Mapa (${readyPlayerIds.length}/${totalCoopPlayers})`}
                      </>
                    )}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={!canConfirm}
                  onClick={() => void handleConfirm()}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 px-5 py-2.5 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/25 hover:from-amber-400 hover:to-orange-400 transition disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Confirmando...
                    </>
                  ) : pendingEventAfterLevelUp ? (
                    <>
                      Confirmar e Continuar
                      <ArrowRight className="h-4 w-4" />
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" />
                      Confirmar Evolução
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Emergency Host-only escape button to prevent any possible softlock */}
          {isCoopPostCombatLevelUp && mpIsHost && (
            <div className="flex justify-end pt-1 border-t border-white/5">
              <button
                type="button"
                disabled={forcingReturn || submitting}
                onClick={() => void handleHostForceReturnToMap()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/35 bg-rose-950/35 px-3 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-900/45 hover:border-rose-400/60 transition disabled:opacity-40"
              >
                {forcingReturn ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Forçando retorno...
                  </>
                ) : (
                  <>Forçar retorno ao Mapa (Host)</>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default LevelUpModal;
