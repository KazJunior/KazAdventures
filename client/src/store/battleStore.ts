import { create } from 'zustand';
import {
  UNLOCKABLE_CLASS_IDS,
  createEmptyHeroEquipment,
  evaluateEventCondition,
  getHeroControllerId,
  mergeMaterialStacks,
  pickWeightedRandomOutcome,
  resolveEventItemById,
  summarizeEventEffect,
  type ActiveBranchingEventState,
  type AllocatableStatKey,
  type AllocatedStats,
  type AreaTransitionMode,
  type BiomeId,
  type BossPhase2Event,
  type BranchingEvent,
  type CampaignRoute,
  type EquipmentInstance,
  type EventEffect,
  type EventSpecialCombatSpec,
  type HeroClassId,
  type HeroClassName,
  type HeroEquipmentSlots,
  type InventoryItem,
  type LeaderboardEntryDTO,
  type MapNodeDifficulty,
  type MapNodeType,
  type MapState,
  type MaterialStack,
  type NextCombatModifiers,
  type PartyMemberState,
  type PendingCombatRewards,
  type PlayerDTO,
  type RelicDTO,
  type RoomActionEvent,
  type RoomActionPopup,
  type RoomDTO,
  type RunDTO,
  type RunEventLogDTO,
  type TelegraphedAttack,
  type UnlockableClassId,
} from '@shared/types';
import {
  MAX_ARTIFACTS_PER_PLAYER,
  getActiveArtifactFromList,
  getAreaConfig,
  getArtifactStatBonuses,
  pickRandomRelic,
} from '@shared/data/areas';
import {
  BIOMES,
  getBiomeConfig,
  getCampaignRouteForBiome,
  getNextBiomeChoices,
  isCampaignFinalBiome,
  resolveBiomeId,
} from '@shared/data/biomes';
import {
  ENEMIES_CATALOG,
  getBiomeBoss,
  getEnemyDef,
  getPartyScaleMultiplier,
  resolveRenderableEnemyModelPath,
  type EnemyDefinition,
  type EnemySkillDefinition,
} from '@shared/data/enemies';
import { findBranchingEventById } from '@shared/data/branchingEvents';
import { getClassIdFromName, getClassNameFromId } from '@shared/data/classes';
import { findEvolutionById } from '@shared/data/evolutions';
import {
  getEquipmentDef,
  getHeroEquipmentPassives,
  getMaterialDef,
  pickRandomCraftableEquipment,
  pickRandomUnknownRecipe,
  rollMonsterKillingBlowLoot,
} from '@shared/data/itemsAndCrafting';
import {
  findClassUnlockEventById,
  type ClassUnlockEventDefinition,
} from '@shared/data/classUnlockEvents';
import {
  findEvolutionEventById,
  type ClassEvolutionEventDefinition,
} from '@shared/data/evolutionEvents';
import { pickNextEvent } from '@shared/utils/eventDirector';
import {
  MAP_TOTAL_ROWS,
  MAX_ARENA_ENEMIES,
  formatDuplicateEnemySuffix,
  generateAreaMap,
  generateEliteEncounter,
  getEliteBalanceMultipliers,
  getEnemySlotPositions,
  inferNodeDifficulty,
  normalizeMapState,
} from '@shared/utils/mapGenerator';
import {
  getKitSkillsForHero,
  mapLearnedSkillsOnEvolution,
  resolveLearnedClassSkillIds,
} from '@shared/utils/heroSkills';
import {
  MAX_MASTERY_SKILLS,
  applyLevelUpSkillProgression,
  findGlobalRandomSkillById,
} from '@shared/utils/skillPool';
import { ApiError, api } from '../services/api';
import { getMpBridge } from './mpBridge';
import {
  DEFAULT_ALLOCATED_STATS,
  ENEMY_ARCHETYPES,
  NEGATIVE_STATUSES,
  POSITIVE_STATUSES,
  buildSkillsForHero,
  getClassMeta,
  getMonsterXpReward,
  getXpToNext,
  normalizeClassName,
  recalculateHeroStats,
  resolveRenderableHeroModelPath,
  type ActiveStatusEffect,
  type CombatSkill,
  type EnemyAiPattern,
  type HeroEventBonuses,
  type SkillAnimationType,
  type StatusEffectType,
} from '../data/gameData';
import {
  COMBAT_MODIFIER_LABELS,
  EVENTS_CATALOG,
  type EventChoice,
  type EventResolution,
  type NarrativeEvent,
  type NextCombatModifier,
} from '@shared/data/events';
import type { ActiveVfxEvent } from '../components/AttackVFX';
import { sound } from '../utils/sound';
import { useAuthStore } from './authStore';

export type ScreenPhase =
  | 'title'
  | 'setup'
  | 'lobby'
  | 'map'
  | 'battle'
  | 'event'
  | 'shop'
  | 'campfire'
  | 'area_cleared'
  | 'campaign_victory'
  | 'victory'
  | 'defeat';

export type GameScreen =
  | 'menu'
  | 'setup'
  | 'lobby'
  | 'map'
  | 'combat'
  | 'event'
  | 'shop'
  | 'campfire'
  | 'area_cleared'
  | 'campaign_victory'
  | 'victory'
  | 'defeat';

export interface ShopStock {
  consumables: Array<{ item: InventoryItem; price: number }>;
  relics: Array<{ relic: RelicDTO; price: number; purchased: boolean }>;
  healPrice: number;
  revivePrice: number;
}

export interface AreaClearedSummary {
  actCleared: number;
  biomeId: BiomeId;
  areaName: string;
  bossName: string;
  battlesWonInArea: number;
  goldEarned: number;
  relicEarned: RelicDTO | null;
  nextAct: number;
  nextAreaName: string;
  nextAreaSubtitle: string;
  nextIsInfinite: boolean;
  nextBiomeChoices: BiomeId[];
  isCampaignFinal: boolean;
  completedRoute: CampaignRoute | null;
  transitionMode: AreaTransitionMode | null;
}
export type SyncState = 'idle' | 'saving' | 'saved' | 'error';
export type AnimTrigger = 'idle' | 'attack' | 'hit' | 'defend' | 'skill';

export type BattlePhase =
  | 'PLAYER_TURN'
  | 'SELECT_SKILL'
  | 'SELECT_TARGET'
  | 'EXECUTING_ANIMATION'
  | 'ENEMY_TURN'
  | 'CHECK_OUTCOME';

export type BattleOutcome = 'NONE' | 'VICTORY' | 'DEFEAT';

export interface CombatantMotion {
  id: string;
  type: SkillAnimationType;
  targetPos: [number, number, number];
  startedAt: number;
  impactDelayMs: number;
  durationMs: number;
}

export interface CameraShakeEvent {
  id: string;
  intensity: number;
  startedAt: number;
  durationMs: number;
}

export interface BattleCombatant {
  id: string;
  slot?: number;
  baseClassId?: HeroClassId;
  ownerPlayerId?: string;
  ownerUsername?: string;
  controllerPlayerId?: string;
  controllerUsername?: string;
  name: string;
  className: string;
  title: string;
  team: 'ally' | 'enemy';
  modelPath: string;
  position: [number, number, number];
  // Mid-run evolution metadata
  evolutionId: string | null;
  evolutionName: string | null;
  evolutionPassiveId: string | null;
  equipment?: HeroEquipmentSlots;
  isMiniBoss?: boolean;
  lastAttackerHeroId?: string | null;
  lastAttackerOwnerId?: string | null;
  lastAttackerOwnerUsername?: string | null;
  evolutionPassiveDesc: string | null;
  auraColor?: string | null;
  // Progression per hero
  level: number;
  xp: number;
  xpToNext: number;
  unspentStatPoints: number;
  allocatedStats: AllocatedStats;
  learnedClassSkillIds: string[];
  recentlyAutoLearnedSkillIds: string[];
  unlockedSkillIds: string[];
  masterySkillIds: string[];
  pendingRandomSkillOffers: string[][];
  upgradedSkillIds: string[];
  pendingSkillMilestones: number[];
  eventBonuses: HeroEventBonuses;
  // Combat attributes
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  shield: number;
  atk: number;
  mag: number;
  def: number;
  res: number;
  spd: number;
  crit: number;
  xpReward: number;
  xpAwarded: boolean;
  goldReward: number;
  floating: boolean;
  isBoss?: boolean;
  isElite?: boolean;
  isEliteEscort?: boolean;
  enemyId?: string;
  tintColor?: string | null;
  aiPattern?: EnemyAiPattern;
  aiTurnCount: number;
  isCharging: boolean;
  chargingWarning?: string;
  bossPhase?: 1 | 2;
  bossPhase2Triggered?: boolean;
  telegraphedAttack?: TelegraphedAttack | null;
  geodeShieldTurnsLeft?: number;
  explosiveShieldActive?: boolean;
  lavaArmorActive?: boolean;
  extraTurnPending?: boolean;
  regenSuppressed?: boolean;
  voidEchoActionCount?: number;
  stolenGold?: number;
  burnDamageBonusPct?: number;
  fireDamageBonusPct?: number;
  firstUltCdReduced?: boolean;
  tookDamageSinceLastTurn: boolean;
  // Evolution passive runtime state (per-combat)
  darkKnightStacks?: number;
  lastElementUsed?: 'fire' | 'ice' | 'lightning' | 'tri' | null;
  cronoSkillCounter?: number;
  immortalUsedThisCombat?: boolean;
  pendingIronColossusShield?: number;
  pendingJumpAttack?: { targetId: string; skill: CombatSkill } | null;
  skills: CombatSkill[];
  skillCooldowns: Record<string, number>;
  hudHeight: number;
  scale: number;
  anim: AnimTrigger;
  motion: CombatantMotion | null;
  lastHitAt: number;
  statuses: ActiveStatusEffect[];
}

export interface DamagePopup {
  id: string;
  position: [number, number, number];
  text: string;
  kind: 'normal' | 'crit' | 'heal' | 'shield' | 'status' | 'xp';
  createdAt: number;
}

export interface CombatLogEntry {
  id: string;
  text: string;
  tone: 'info' | 'hero' | 'enemy' | 'reward' | 'event';
}

export interface LootToastItem {
  id: string;
  kind: 'material' | 'exclusive' | 'recipe';
  title: string;
  subtitle?: string;
  badge?: string;
  createdAt: number;
}

export interface HeroRandomSkillDecision {
  chosenSkillId: string | 'skip_for_stat_point';
  replaceMasterySkillId?: string;
}

export interface HeroProgressionDraft {
  statDeltas: AllocatedStats;
  randomSkillDecisions: Array<HeroRandomSkillDecision | null>;
}

const ANIM_TIMING: Record<
  SkillAnimationType,
  { impactDelayMs: number; durationMs: number }
> = {
  melee_slash: { impactDelayMs: 340, durationMs: 780 },
  heavy_slam: { impactDelayMs: 460, durationMs: 880 },
  arrow_shot: { impactDelayMs: 430, durationMs: 740 },
  arrow_rain: { impactDelayMs: 480, durationMs: 920 },
  magic_bolt: { impactDelayMs: 490, durationMs: 820 },
  magic_aoe: { impactDelayMs: 520, durationMs: 940 },
  heal_buff: { impactDelayMs: 360, durationMs: 760 },
  shield: { impactDelayMs: 360, durationMs: 780 },
};

const ALLY_SLOTS: Record<number, Array<[number, number, number]>> = {
  1: [[-3.6, 0, -0.2]],
  2: [
    [-3.6, 0, -1.8],
    [-4.8, 0, 1.8],
  ],
  3: [
    [-3.6, 0, -2.5],
    [-4.9, 0, 0.0],
    [-3.8, 0, 2.5],
  ],
  4: [
    [-2.8, 0, -2.4],
    [-3.1, 0, 1.4],
    [-5.1, 0, -0.8],
    [-5.3, 0, 2.9],
  ],
};

const STATUS_LABELS: Record<StatusEffectType, string> = {
  provocar: 'Provocar',
  veneno: 'Veneno',
  sangramento: 'Sangramento',
  hex: 'Hex',
  escudo: 'Escudo',
  foco: 'Foco',
  atk_down: '-25% ATK',
  def_up: '+30% DEF',
  contra_ataque: 'Contra-ataque',
  marcado: 'Marcado',
  guardiao: 'Guardião',
  regeneracao: 'Regeneração',
  lento: 'Lento',
  zelo: 'Zelo',
  furtividade: 'Furtividade',
  no_ar: 'No Ar',
  queimadura: 'Queimadura',
  deterioracao: 'Deterioração',
  cegueira: 'Cegueira',
  roubo_vida: 'Roubo de Vida',
  eco_temporal: 'Eco Temporal',
  cura_reduzida: 'Cura Reduzida',
  def_down: '-25% DEF',
  atk_up: '+25% ATK',
  coragem: 'Coragem',
  enfraquecido: 'Enfraquecido',
  res_up: '+25% DEF/RES',
  armadilha: 'Armadilha',
  crit_up: '+CRIT',
  enraizado: 'Enraizado',
  atordoado: 'Atordoado',
  vulneravel: '+25% Dano',
  subterraneo: 'Subterrâneo',
  enigma_sol: 'Enigma do Sol',
  miragem: 'Miragem',
};

function uid(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeLog(
  text: string,
  tone: CombatLogEntry['tone'] = 'info'
): CombatLogEntry {
  return { id: uid('log'), text, tone };
}

function randomRange(min: number, max: number) {
  return min + Math.random() * (max - min);
}

export function getEffectiveSpeed(c: BattleCombatant): number {
  let spd = c.spd;
  if (c.statuses.some((s) => s.type === 'zelo')) {
    spd += 4;
  }
  if (c.statuses.some((s) => s.type === 'lento')) {
    spd = Math.max(1, Math.round(spd * 0.7));
  }
  if (c.statuses.some((s) => s.type === 'enraizado')) {
    spd = Math.max(1, Math.round(spd * 0.75));
  }
  return spd;
}

function calculateDamage(
  power: number,
  skillMult: number,
  isMagic: boolean,
  target: BattleCombatant,
  isCrit: boolean,
  opts?: {
    ignoreDefPct?: number;
    ignoreResPct?: number;
    extraMult?: number;
    attacker?: BattleCombatant;
    allAllies?: BattleCombatant[];
  }
): number {
  let resistStat = isMagic ? target.res : target.def;

  if (target.statuses.some((s) => s.type === 'hex')) {
    resistStat *= 0.75;
  }
  if (!isMagic && target.statuses.some((s) => s.type === 'def_down')) {
    resistStat *= 0.75;
  }
  if (!isMagic && target.statuses.some((s) => s.type === 'def_up')) {
    resistStat *= 1.3;
  }
  if (target.statuses.some((s) => s.type === 'res_up')) {
    resistStat *= 1.25;
  }

  let effectiveIgnoreDef = opts?.ignoreDefPct ?? 0;
  // Lâmina Espectral da Ponte exclusive passive: physical attacks ignore 15% DEF!
  if (
    !isMagic &&
    opts?.attacker &&
    getHeroEquipmentPassives(opts.attacker.equipment).has('lamina_ignora_def')
  ) {
    effectiveIgnoreDef = Math.min(0.95, effectiveIgnoreDef + 0.15);
  }
  // Atiradora de Elite passive: critical hits ignore 30% DEF!
  if (
    !isMagic &&
    isCrit &&
    opts?.attacker?.evolutionPassiveId === 'atiradora_crit_perfurante'
  ) {
    effectiveIgnoreDef = Math.min(0.95, effectiveIgnoreDef + 0.3);
  }
  if (!isMagic && effectiveIgnoreDef > 0) {
    resistStat *= Math.max(0, 1 - effectiveIgnoreDef);
  }
  if (isMagic && opts?.ignoreResPct) {
    resistStat *= Math.max(0, 1 - opts.ignoreResPct);
  }

  const defMult = 100 / (100 + resistStat * 3.5);
  const critMult = isCrit ? 1.5 : 1.0;
  let extra = opts?.extraMult ?? 1.0;

  // Marcado: target takes +30% increased damage!
  if (target.statuses.some((s) => s.type === 'marcado')) {
    extra *= 1.3;
  }

  // Vulnerável (e.g., Wyrm Carapaça de Geodo broken): target takes +25% increased damage!
  if (target.statuses.some((s) => s.type === 'vulneravel')) {
    extra *= 1.25;
  }

  // Presa do Núcleo de Ignis exclusive passive: +15% damage against burning targets!
  if (
    opts?.attacker &&
    getHeroEquipmentPassives(opts.attacker.equipment).has('presa_ignis_queimadura') &&
    target.statuses.some((s) => s.type === 'queimadura')
  ) {
    extra *= 1.15;
  }

  // Patrulheira das Sombras passive: enemies with Poison or Trap take +15% damage from the ENTIRE party!
  if (
    target.team === 'enemy' &&
    opts?.allAllies?.some(
      (a) =>
        a.hp > 0 && a.evolutionPassiveId === 'patrulheira_vulnerabilidade'
    ) &&
    target.statuses.some(
      (s) => s.type === 'veneno' || s.type === 'armadilha'
    )
  ) {
    extra *= 1.15;
  }

  // Eco Temporal buff: +20% skill damage
  if (opts?.attacker?.statuses.some((s) => s.type === 'eco_temporal')) {
    extra *= 1.2;
  }

  // Olho do Oráculo exclusive passive: +10% damage against targets afflicted by any negative debuff!
  if (
    opts?.attacker &&
    getHeroEquipmentPassives(opts.attacker.equipment).has('olho_oraculo_debuff') &&
    target.statuses.some((s) => NEGATIVE_STATUSES.includes(s.type))
  ) {
    extra *= 1.1;
  }

  // Trovador Sombrio passive: enemies afflicted by Trovador's debuffs deal -12% damage
  if (opts?.attacker?.team === 'enemy' && opts?.allAllies) {
    const darkBardIds = new Set(
      opts.allAllies
        .filter(
          (a) =>
            a.hp > 0 && a.evolutionPassiveId === 'trovador_sombrio_desespero'
        )
        .map((a) => a.id)
    );
    if (
      darkBardIds.size > 0 &&
      opts.attacker.statuses.some(
        (s) =>
          NEGATIVE_STATUSES.includes(s.type) &&
          s.sourceId &&
          darkBardIds.has(s.sourceId)
      )
    ) {
      extra *= 0.88;
    }
  }

  let dmg = Math.max(
    3,
    Math.round(
      power * skillMult * extra * defMult * randomRange(0.94, 1.06) * critMult
    )
  );

  // Falange Real passive: -15% incoming damage taken!
  if (target.evolutionPassiveId === 'falange_real_muralha') {
    dmg = Math.max(3, Math.round(dmg * 0.85));
  }

  if (target.statuses.some((s) => s.type === 'foco')) {
    dmg = Math.max(3, Math.round(dmg * 0.6));
  }

  return dmg;
}

function getEffectiveAttackerPower(
  attacker: BattleCombatant,
  isMagic: boolean,
  weaponBonuses = { atk: 0, mag: 0 }
): number {
  let base = isMagic
    ? attacker.mag + weaponBonuses.mag
    : attacker.atk + weaponBonuses.atk;
  if (attacker.statuses.some((s) => s.type === 'zelo')) {
    base = Math.round(base * 1.3); // Zelo: +30% ATK/MAG
  }
  if (attacker.statuses.some((s) => s.type === 'coragem')) {
    base = Math.round(base * 1.2); // Coragem: +20% ATK/MAG
  }
  if (!isMagic && attacker.statuses.some((s) => s.type === 'atk_up')) {
    base = Math.round(base * 1.25); // +25% ATK
  }
  // Cavaleiro Negro passive: +6% ATK per hit taken this combat (up to 5 stacks = +30%)
  if (
    !isMagic &&
    attacker.evolutionPassiveId === 'cavaleiro_negro_ira' &&
    (attacker.darkKnightStacks ?? 0) > 0
  ) {
    const stacks = Math.min(5, attacker.darkKnightStacks ?? 0);
    base = Math.round(base * (1 + stacks * 0.06));
  }
  if (!isMagic && attacker.statuses.some((s) => s.type === 'atk_down')) {
    base = Math.round(base * 0.78);
  }
  if (attacker.statuses.some((s) => s.type === 'enfraquecido')) {
    base = Math.round(base * 0.8); // -20% ATK/MAG
  }
  return Math.max(1, base);
}

function applyShieldAndHpDamage(
  target: BattleCombatant,
  damage: number,
  ignoreShield = false
): { nextHp: number; nextShield: number; absorbed: number; hpLost: number } {
  const absorbed = ignoreShield ? 0 : Math.min(target.shield, damage);
  const nextShield = Math.max(0, target.shield - absorbed);
  const hpLost = Math.max(0, damage - absorbed);
  const nextHp = Math.max(0, target.hp - hpLost);
  return { nextHp, nextShield, absorbed, hpLost };
}

function applyIncomingHeal(target: BattleCombatant, rawHeal: number): {
  actualHeal: number;
  overheal: number;
} {
  const healRedSt = target.statuses.find((s) => s.type === 'cura_reduzida');
  const redPct = healRedSt ? healRedSt.healReductionPct ?? 0.5 : 0;
  const reduced =
    redPct > 0 ? Math.max(1, Math.round(rawHeal * (1 - redPct))) : rawHeal;
  const missing = Math.max(0, target.maxHp - target.hp);
  const actualHeal = Math.min(missing, reduced);
  const overheal = Math.max(0, reduced - actualHeal);
  return { actualHeal, overheal };
}

function addOrRefreshStatus(
  list: ActiveStatusEffect[],
  type: StatusEffectType,
  turns: number,
  sourceId?: string,
  opts?: {
    maxStacks?: number;
    counterAtkMult?: number;
    casterPassiveId?: string | null;
    dotPct?: number;
    healReductionPct?: number;
  }
): ActiveStatusEffect[] {
  // Maestro passive: positive buffs applied by Maestro last +1 extra turn!
  const effectiveTurns =
    opts?.casterPassiveId === 'maestro_sustentacao' &&
    POSITIVE_STATUSES.includes(type)
      ? turns + 1
      : turns;

  const maxStacks =
    opts?.maxStacks ??
    (type === 'queimadura' && opts?.casterPassiveId === 'pirotecnico_combustao'
      ? 2
      : 1);

  const exists = list.find((s) => s.type === type);
  if (exists) {
    const nextStacks = Math.min(maxStacks, (exists.stacks ?? 1) + 1);
    return list.map((s) =>
      s.type === type
        ? {
            ...s,
            turns: Math.max(s.turns, effectiveTurns),
            sourceId: sourceId ?? s.sourceId,
            stacks: maxStacks > 1 ? nextStacks : s.stacks,
            counterAtkMult: opts?.counterAtkMult ?? s.counterAtkMult,
            dotPct: opts?.dotPct ?? s.dotPct,
            healReductionPct: opts?.healReductionPct ?? s.healReductionPct,
          }
        : s
    );
  }
  return [
    ...list,
    {
      type,
      label: STATUS_LABELS[type],
      turns: effectiveTurns,
      sourceId,
      stacks: maxStacks > 1 ? 1 : undefined,
      counterAtkMult: opts?.counterAtkMult,
      dotPct: opts?.dotPct,
      healReductionPct: opts?.healReductionPct,
    },
  ];
}

function removeStatus(
  list: ActiveStatusEffect[],
  type: StatusEffectType
): ActiveStatusEffect[] {
  return list.filter((s) => s.type !== type);
}

function cleanseOneDebuff(list: ActiveStatusEffect[]): {
  next: ActiveStatusEffect[];
  removedLabel: string | null;
} {
  const idx = list.findIndex((s) => NEGATIVE_STATUSES.includes(s.type));
  if (idx === -1) return { next: list, removedLabel: null };
  const removed = list[idx];
  return {
    next: list.filter((_, i) => i !== idx),
    removedLabel: removed.label,
  };
}

function dispelOnePositiveBuff(
  list: ActiveStatusEffect[],
  currentShield: number
): { next: ActiveStatusEffect[]; nextShield: number; removedLabel: string | null } {
  const idx = list.findIndex((s) => POSITIVE_STATUSES.includes(s.type));
  if (idx === -1) {
    if (currentShield > 0) {
      return { next: list, nextShield: 0, removedLabel: 'Escudo' };
    }
    return { next: list, nextShield: currentShield, removedLabel: null };
  }
  const removed = list[idx];
  return {
    next: list.filter((_, i) => i !== idx),
    nextShield: removed.type === 'escudo' ? 0 : currentShield,
    removedLabel: removed.label,
  };
}

function cleanseAllDebuffs(list: ActiveStatusEffect[]): ActiveStatusEffect[] {
  return list.filter((s) => !NEGATIVE_STATUSES.includes(s.type));
}

function tickActorStatuses(
  list: ActiveStatusEffect[],
  currentShield: number
): { statuses: ActiveStatusEffect[]; shield: number } {
  const next = list
    .map((s) => ({ ...s, turns: s.turns - 1 }))
    .filter((s) => s.turns > 0);
  const hasShieldStatus = next.some((s) => s.type === 'escudo');
  return {
    statuses: next,
    shield: hasShieldStatus ? currentShield : 0,
  };
}

function tickCombatantCooldownsAtTurnEnd(
  cooldowns: Record<string, number>,
  usedSkillId?: string
): Record<string, number> {
  const next: Record<string, number> = {};
  for (const [skillId, turns] of Object.entries(cooldowns)) {
    if (skillId === usedSkillId) {
      if (turns > 0) next[skillId] = turns;
      continue;
    }
    const decremented = turns - 1;
    if (decremented > 0) {
      next[skillId] = decremented;
    }
  }
  return next;
}

function computeInitiativeOrder(
  allies: BattleCombatant[],
  enemies: BattleCombatant[]
): string[] {
  const alive = [...allies, ...enemies].filter((c) => c.hp > 0);
  alive.sort((a, b) => {
    const spdB = getEffectiveSpeed(b);
    const spdA = getEffectiveSpeed(a);
    if (spdB !== spdA) return spdB - spdA;
    if (a.team !== b.team) return a.team === 'ally' ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
  return alive.map((c) => c.id);
}

/**
 * Resolves the SINGLE active artifact for a specific hero (strictly owner-scoped):
 * - Multiplayer: looks up `hero.ownerPlayerId` in `room_members.relics_json` (NEVER leaks across players!)
 * - Solo: uses `soloRelics[0]` (always capped at MAX_ARTIFACTS_PER_PLAYER = 1)
 */
function resolveHeroActiveArtifact(
  hero: { ownerPlayerId?: string },
  soloRelics?: RelicDTO[] | null
): RelicDTO | null {
  const mp = getMpBridge();
  if (mp.isMultiplayer()) {
    const members = mp.getMembers();
    const owner = hero.ownerPlayerId
      ? members.find((m) => m.playerId === hero.ownerPlayerId)
      : members[0];
    return owner ? getActiveArtifactFromList(owner.relicsJson) : null;
  }
  return getActiveArtifactFromList(soloRelics);
}

/**
 * Applies a mid-run class evolution to a Hero / PartyMemberState:
 * - Applies +12% Max HP, +1 Max Mana, and evolution-specific stat bonuses
 * - Immediately heals the Max HP gain (+1 Mana gain)
 * - Sets evolutionId / evolutionName / evolutionPassiveId / evolutionPassiveDesc
 * - Preserves masterySkillIds (Level 5/10+ unlocked skills) intact so evolving NEVER wipes talents
 */
export function applyHeroEvolution<T extends PartyMemberState>(
  hero: T,
  evolutionId: string,
  soloRelics?: RelicDTO[] | null
): T {
  const evo = findEvolutionById(evolutionId);
  if (!evo) return hero;

  const className = normalizeClassName(hero.className);
  const baseClassId = hero.baseClassId ?? getClassIdFromName(className);
  const preservedMastery = Array.from(
    new Set([
      ...(hero.masterySkillIds ?? []),
      ...(hero.unlockedSkillIds ?? []),
    ])
  );

  const bonuses: HeroEventBonuses = {
    maxHp: hero.bonusMaxHp ?? 0,
    maxMana: hero.bonusMaxMana ?? 0,
    atk: hero.bonusAtk ?? 0,
    mag: hero.bonusMag ?? 0,
    def: hero.bonusDef ?? 0,
    res: hero.bonusRes ?? 0,
    spd: hero.bonusSpd ?? 0,
    crit: hero.bonusCrit ?? 0,
  };

  const prevMaxHp = hero.maxHp;
  const prevMaxMana = hero.maxMana;
  const computed = recalculateHeroStats(
    className,
    hero.level,
    hero.allocatedStats ?? DEFAULT_ALLOCATED_STATS,
    bonuses,
    evo.id,
    hero.equipment,
    resolveHeroActiveArtifact(hero, soloRelics)
  );

  const hpGain = Math.max(0, computed.maxHp - prevMaxHp);
  const manaGain = Math.max(0, computed.maxMana - prevMaxMana);
  const nextLearnedClassSkills = mapLearnedSkillsOnEvolution(
    evo.id,
    hero.learnedClassSkillIds,
    hero.level
  );

  return {
    ...hero,
    baseClassId,
    evolutionId: evo.id,
    evolutionName: evo.name,
    evolutionPassiveId: evo.passiveId,
    evolutionPassiveDesc: evo.passiveDescription,
    learnedClassSkillIds: nextLearnedClassSkills,
    masterySkillIds: preservedMastery,
    unlockedSkillIds: preservedMastery,
    hp:
      hero.hp > 0
        ? Math.min(computed.maxHp, hero.hp + hpGain)
        : hero.hp,
    maxHp: computed.maxHp,
    mana: Math.min(computed.maxMana, hero.mana + manaGain),
    maxMana: computed.maxMana,
    atk: computed.atk,
    mag: computed.mag,
    def: computed.def,
    res: computed.res,
    spd: computed.spd,
    crit: computed.crit,
  };
}

/**
 * Applies a mid-run class evolution directly to a live BattleCombatant:
 * - Replaces the 4 base skills with the 4 evolution skills
 * - Preserves masterySkillIds intact
 * - Applies stat bonuses & heals Max HP gain
 */
export function applyCombatantEvolution(
  hero: BattleCombatant,
  evolutionId: string,
  soloRelics?: RelicDTO[] | null
): BattleCombatant {
  const evo = findEvolutionById(evolutionId);
  if (!evo) return hero;

  const className = normalizeClassName(hero.className);
  const baseClassId = hero.baseClassId ?? getClassIdFromName(className);
  const preservedMastery = Array.from(
    new Set([...(hero.masterySkillIds ?? []), ...(hero.unlockedSkillIds ?? [])])
  );

  const prevMaxHp = hero.maxHp;
  const prevMaxMana = hero.maxMana;
  const computed = recalculateHeroStats(
    className,
    hero.level,
    hero.allocatedStats,
    hero.eventBonuses,
    evo.id,
    hero.equipment,
    resolveHeroActiveArtifact(hero, soloRelics)
  );

  const hpGain = Math.max(0, computed.maxHp - prevMaxHp);
  const manaGain = Math.max(0, computed.maxMana - prevMaxMana);
  const nextLearnedClassSkills = mapLearnedSkillsOnEvolution(
    evo.id,
    hero.learnedClassSkillIds,
    hero.level
  );

  return {
    ...hero,
    baseClassId,
    evolutionId: evo.id,
    evolutionName: evo.name,
    evolutionPassiveId: evo.passiveId,
    evolutionPassiveDesc: evo.passiveDescription,
    auraColor: evo.auraColor,
    title: `${evo.name} Nv.${hero.level}`,
    learnedClassSkillIds: nextLearnedClassSkills,
    masterySkillIds: preservedMastery,
    unlockedSkillIds: preservedMastery,
    hp: hero.hp > 0 ? Math.min(computed.maxHp, hero.hp + hpGain) : hero.hp,
    maxHp: computed.maxHp,
    mana: Math.min(computed.maxMana, hero.mana + manaGain),
    maxMana: computed.maxMana,
    atk: computed.atk,
    mag: computed.mag,
    def: computed.def,
    res: computed.res,
    spd: computed.spd,
    crit: computed.crit,
    skills: buildSkillsForHero(
      className,
      preservedMastery,
      hero.upgradedSkillIds,
      evo.id,
      preservedMastery,
      nextLearnedClassSkills,
      hero.level
    ),
    skillCooldowns: {},
  };
}

function normalizePartyMember(
  m: Partial<PartyMemberState>,
  idx: number,
  fallbackLevel: number,
  fallbackName: string,
  soloRelics?: RelicDTO[] | null
): PartyMemberState {
  const className = normalizeClassName(m.className ?? 'Cavaleiro');
  const baseClassId = m.baseClassId ?? getClassIdFromName(className);
  const evo = findEvolutionById(m.evolutionId ?? null);
  const level = Math.max(1, m.level ?? fallbackLevel ?? 1);
  const allocated: AllocatedStats = {
    vit: m.allocatedStats?.vit ?? 0,
    str: m.allocatedStats?.str ?? 0,
    int: m.allocatedStats?.int ?? 0,
    fort: m.allocatedStats?.fort ?? 0,
    agi: m.allocatedStats?.agi ?? 0,
  };
  const bonuses: HeroEventBonuses = {
    maxHp: m.bonusMaxHp ?? 0,
    maxMana: m.bonusMaxMana ?? 0,
    atk: m.bonusAtk ?? 0,
    mag: m.bonusMag ?? 0,
    def: m.bonusDef ?? 0,
    res: m.bonusRes ?? 0,
    spd: m.bonusSpd ?? 0,
    crit: m.bonusCrit ?? 0,
  };
  const normalizedEquipment: HeroEquipmentSlots = m.equipment
    ? { ...createEmptyHeroEquipment(), ...m.equipment }
    : createEmptyHeroEquipment();
  const computed = recalculateHeroStats(
    className,
    level,
    allocated,
    bonuses,
    evo?.id ?? null,
    normalizedEquipment,
    resolveHeroActiveArtifact(m, soloRelics)
  );
  const masteryIds = Array.from(
    new Set([...(m.masterySkillIds ?? []), ...(m.unlockedSkillIds ?? [])])
  );
  const learnedClassSkills = resolveLearnedClassSkillIds(
    className,
    evo?.id ?? null,
    m.learnedClassSkillIds,
    level
  );
  const pendingRandomSkillOffers = Array.isArray(m.pendingRandomSkillOffers)
    ? m.pendingRandomSkillOffers
        .filter((o): o is string[] => Array.isArray(o) && o.length > 0)
        .map((o) => [...o])
    : [];

  return {
    slot: idx,
    baseClassId,
    className,
    name: m.name ?? fallbackName,
    ownerPlayerId: m.ownerPlayerId,
    ownerUsername: m.ownerUsername,
    controllerPlayerId: m.controllerPlayerId ?? m.ownerPlayerId,
    controllerUsername: m.controllerUsername ?? m.ownerUsername,
    evolutionId: evo?.id ?? null,
    evolutionName: evo?.name ?? m.evolutionName ?? null,
    evolutionPassiveId: evo?.passiveId ?? m.evolutionPassiveId ?? null,
    evolutionPassiveDesc:
      evo?.passiveDescription ?? m.evolutionPassiveDesc ?? null,
    learnedClassSkillIds: learnedClassSkills,
    recentlyAutoLearnedSkillIds: Array.isArray(m.recentlyAutoLearnedSkillIds)
      ? [...m.recentlyAutoLearnedSkillIds]
      : [],
    masterySkillIds: masteryIds,
    pendingRandomSkillOffers,
    level,
    xp: m.xp ?? 0,
    xpToNext: m.xpToNext ?? getXpToNext(level),
    unspentStatPoints: m.unspentStatPoints ?? 0,
    allocatedStats: allocated,
    unlockedSkillIds: masteryIds,
    upgradedSkillIds: Array.isArray(m.upgradedSkillIds)
      ? [...m.upgradedSkillIds]
      : [],
    pendingSkillMilestones: [],
    hp: Math.max(0, Math.min(computed.maxHp, m.hp ?? computed.maxHp)),
    maxHp: computed.maxHp,
    mana: Math.max(0, Math.min(computed.maxMana, m.mana ?? computed.maxMana)),
    maxMana: computed.maxMana,
    atk: computed.atk,
    mag: computed.mag,
    def: computed.def,
    res: computed.res,
    spd: computed.spd,
    crit: computed.crit,
    bonusAtk: bonuses.atk,
    bonusMag: bonuses.mag,
    bonusDef: bonuses.def,
    bonusRes: bonuses.res,
    bonusSpd: bonuses.spd,
    bonusMaxHp: bonuses.maxHp,
    bonusMaxMana: bonuses.maxMana,
    bonusCrit: bonuses.crit,
    equipment: normalizedEquipment,
  };
}

function ensurePartyInRun(run: RunDTO, username?: string): PartyMemberState[] {
  const existing = run.statsJson?.party;
  if (existing && existing.length >= 1) {
    return existing
      .slice(0, 4)
      .map((m, idx) =>
        normalizePartyMember(
          m,
          idx,
          run.level,
          idx === 0 ? username ?? run.username ?? m.className : m.name,
          run.relicsJson
        )
      );
  }

  const flags = run.storyFlagsJson ?? {};
  const leaderClass = normalizeClassName(
    String(
      flags.leader_class ?? run.className.split(/[,&]/)[0]?.trim() ?? 'Cavaleiro'
    )
  );
  const companionClass = normalizeClassName(
    String(
      flags.companion_class ??
        (leaderClass === 'Cavaleiro' ? 'Curandeiro' : 'Cavaleiro')
    )
  );
  const compMeta = getClassMeta(companionClass);

  return [
    normalizePartyMember(
      {
        className: leaderClass,
        name: username ?? run.username ?? leaderClass,
        level: run.level,
        xp: run.xp,
        xpToNext: getXpToNext(run.level),
        hp: run.hp,
        mana: run.mana,
      },
      0,
      run.level,
      username ?? run.username ?? leaderClass,
      run.relicsJson
    ),
    normalizePartyMember(
      {
        className: companionClass,
        name: `${compMeta.defaultCompanionName} (${companionClass})`,
        level: run.level,
      },
      1,
      run.level,
      `${compMeta.defaultCompanionName} (${companionClass})`,
      run.relicsJson
    ),
  ];
}

function buildAlliesFromRun(
  run: RunDTO,
  username?: string
): BattleCombatant[] {
  const party = ensurePartyInRun(run, username);
  const count = Math.min(4, Math.max(1, party.length));
  const slots = ALLY_SLOTS[count] ?? ALLY_SLOTS[4];

  return party.slice(0, 4).map((member, idx) => {
    const meta = getClassMeta(member.className);
    const evo = findEvolutionById(member.evolutionId ?? null);
    const masteryIds = Array.from(
      new Set([
        ...(member.masterySkillIds ?? []),
        ...(member.unlockedSkillIds ?? []),
      ])
    );
    return {
      id: idx === 0 ? 'ally-main' : `ally-member-${idx}`,
      slot: idx,
      baseClassId: member.baseClassId ?? getClassIdFromName(member.className),
      ownerPlayerId: member.ownerPlayerId,
      ownerUsername: member.ownerUsername,
      controllerPlayerId: member.controllerPlayerId ?? member.ownerPlayerId,
      controllerUsername: member.controllerUsername ?? member.ownerUsername,
      name: member.name,
      className: member.className,
      title: `${evo?.name ?? member.className} Nv.${member.level}`,
      team: 'ally',
      modelPath: resolveRenderableHeroModelPath(member.className),
      position: slots[idx] ?? slots[0],
      evolutionId: evo?.id ?? null,
      evolutionName: evo?.name ?? null,
      evolutionPassiveId: evo?.passiveId ?? null,
      evolutionPassiveDesc: evo?.passiveDescription ?? null,
      auraColor: evo?.auraColor ?? null,
      equipment: member.equipment
        ? { ...createEmptyHeroEquipment(), ...member.equipment }
        : createEmptyHeroEquipment(),
      level: member.level,
      xp: member.xp,
      xpToNext: member.xpToNext,
      unspentStatPoints: member.unspentStatPoints,
      allocatedStats: { ...member.allocatedStats },
      learnedClassSkillIds: resolveLearnedClassSkillIds(
        member.className,
        evo?.id ?? null,
        member.learnedClassSkillIds,
        member.level
      ),
      recentlyAutoLearnedSkillIds: [
        ...(member.recentlyAutoLearnedSkillIds ?? []),
      ],
      unlockedSkillIds: masteryIds,
      masterySkillIds: masteryIds,
      pendingRandomSkillOffers: Array.isArray(member.pendingRandomSkillOffers)
        ? member.pendingRandomSkillOffers.map((o) => [...o])
        : [],
      upgradedSkillIds: [...(member.upgradedSkillIds ?? [])],
      pendingSkillMilestones: [],
      eventBonuses: {
        maxHp: member.bonusMaxHp ?? 0,
        maxMana: member.bonusMaxMana ?? 0,
        atk: member.bonusAtk ?? 0,
        mag: member.bonusMag ?? 0,
        def: member.bonusDef ?? 0,
        res: member.bonusRes ?? 0,
        spd: member.bonusSpd ?? 0,
        crit: member.bonusCrit ?? 0,
      },
      hp: Math.max(1, Math.min(member.maxHp, member.hp)),
      maxHp: member.maxHp,
      mana: Math.max(0, Math.min(member.maxMana, member.mana)),
      maxMana: member.maxMana,
      shield: 0,
      atk: member.atk,
      mag: member.mag,
      def: member.def,
      res: member.res,
      spd: member.spd,
      crit: member.crit,
      xpReward: 0,
      xpAwarded: false,
      goldReward: 0,
      floating: false,
      aiTurnCount: 0,
      isCharging: false,
      tookDamageSinceLastTurn: false,
      darkKnightStacks: 0,
      lastElementUsed: null,
      cronoSkillCounter: 0,
      immortalUsedThisCombat: false,
      pendingIronColossusShield: 0,
      pendingJumpAttack: null,
      skills: buildSkillsForHero(
        member.className,
        masteryIds,
        member.upgradedSkillIds,
        evo?.id ?? null,
        masteryIds,
        resolveLearnedClassSkillIds(
          member.className,
          evo?.id ?? null,
          member.learnedClassSkillIds,
          member.level
        ),
        member.level
      ),
      skillCooldowns: {},
      hudHeight: meta.hudHeight,
      scale: idx === 0 ? 1.0 : 0.95,
      anim: 'idle',
      motion: null,
      lastHitAt: 0,
      statuses: [],
    };
  });
}

function spawnUnlockEventEnemies(
  unlockEv: ClassUnlockEventDefinition,
  act: number,
  row: number
): BattleCombatant[] {
  const area = getAreaConfig(act);
  const biomeFallback =
    getEnemyDef(BIOMES[area.biomeId]?.commonEncounterPools?.easy?.[0]?.[0]) ??
    ENEMIES_CATALOG.rato_clareira;
  const effectiveRow = Math.max(1, row);
  const rowScale = 1 + Math.max(0, effectiveRow - 1) * 0.085;
  const totalScale = area.statMultiplier * rowScale;
  const specs = unlockEv.combatMetadata.enemies.slice(0, MAX_ARENA_ENEMIES);
  const slots = getEnemySlotPositions(specs.length);

  return specs.map((spec, idx) => {
    const def = getEnemyDef(spec.archetypeKey);
    if (!def) {
      console.error(
        `[CombatInit] ID '${spec.archetypeKey}' ausente no catálogo para evento '${unlockEv.id}'. Usando fallback '${biomeFallback.id}'.`
      );
    }
    const resolvedDef = def ?? biomeFallback;
    const arch = ENEMY_ARCHETYPES[spec.archetypeKey] ?? ENEMY_ARCHETYPES.pedrinha;
    const hpMult = totalScale * (spec.hpMult ?? 1.15);
    const dmgMult = totalScale * (spec.dmgMult ?? 1.12);
    const maxHp = Math.max(12, Math.round(resolvedDef.maxHp * hpMult));
    const spdScaled = Math.max(
      5,
      Math.round(
        resolvedDef.spd * (1 + (act - 1) * 0.08 + Math.max(0, effectiveRow - 1) * 0.02)
      )
    );
    const xpReward = Math.round(
      getMonsterXpReward(resolvedDef.baseXp, effectiveRow, false, act, 'elite') *
        (unlockEv.combatMetadata.xpMult / 1.5)
    );

    return {
      id: `enemy-unlock-${unlockEv.unlockClassId}-${idx}-${resolvedDef.id}`,
      enemyId: resolvedDef.id,
      name: spec.customName ?? resolvedDef.name,
      className: resolvedDef.title,
      title: spec.isMiniBoss ? `Mini-Chefe • ${unlockEv.unlockClassName}` : resolvedDef.title,
      team: 'enemy',
      modelPath: resolveRenderableEnemyModelPath(
        resolvedDef.modelFile,
        resolvedDef.fallbackModel
      ),
      position: slots[idx] ?? slots[0],
      evolutionId: null,
      evolutionName: null,
      evolutionPassiveId: null,
      evolutionPassiveDesc: null,
      level: effectiveRow + (act - 1) * 5 + 1,
      xp: 0,
      xpToNext: 1,
      unspentStatPoints: 0,
      allocatedStats: { ...DEFAULT_ALLOCATED_STATS },
      learnedClassSkillIds: [],
      recentlyAutoLearnedSkillIds: [],
      unlockedSkillIds: [],
      masterySkillIds: [],
      pendingRandomSkillOffers: [],
      upgradedSkillIds: [],
      pendingSkillMilestones: [],
      eventBonuses: {},
      hp: maxHp,
      maxHp,
      mana: resolvedDef.maxMana,
      maxMana: resolvedDef.maxMana,
      shield: 0,
      atk: Math.max(4, Math.round(resolvedDef.atk * dmgMult)),
      mag: Math.max(4, Math.round(resolvedDef.mag * dmgMult)),
      def: Math.max(2, Math.round(resolvedDef.def * Math.pow(totalScale, 0.7))),
      res: Math.max(2, Math.round(resolvedDef.res * Math.pow(totalScale, 0.7))),
      spd: spdScaled,
      crit: resolvedDef.crit,
      xpReward,
      xpAwarded: false,
      goldReward:
        Math.round(resolvedDef.goldReward * totalScale) +
        (idx === 0 ? unlockEv.combatMetadata.goldBonus : 0),
      floating: Boolean(resolvedDef.floating),
      isBoss: false,
      isElite: Boolean(spec.isMiniBoss),
      isMiniBoss: Boolean(spec.isMiniBoss),
      tintColor: resolvedDef.tintColor ?? null,
      aiPattern: arch.aiPattern,
      aiTurnCount: 0,
      isCharging: false,
      tookDamageSinceLastTurn: false,
      telegraphedAttack: null,
      skills: [],
      skillCooldowns: {},
      hudHeight: resolvedDef.hudHeight,
      scale: resolvedDef.scale ?? 1.0,
      anim: 'idle',
      motion: null,
      lastHitAt: 0,
      statuses: [],
    };
  });
}

function spawnSpecialCombatEnemies(
  spec: EventSpecialCombatSpec,
  act: number,
  row: number
): BattleCombatant[] {
  const area = getAreaConfig(act);
  const biomeFallback =
    getEnemyDef(BIOMES[area.biomeId]?.commonEncounterPools?.easy?.[0]?.[0]) ??
    ENEMIES_CATALOG.rato_clareira;
  const effectiveRow = Math.max(1, row);
  const rowScale = 1 + Math.max(0, effectiveRow - 1) * 0.085;
  const totalScale = area.statMultiplier * rowScale;
  const isElite = spec.difficulty === 'elite';
  const hpBoost = isElite ? 1.28 : 1.12;
  const dmgBoost = isElite ? 1.16 : 1.08;
  const enemyKeys = (
    spec.enemies.length > 0 ? spec.enemies : [biomeFallback.id]
  ).slice(0, MAX_ARENA_ENEMIES);
  const slots = getEnemySlotPositions(enemyKeys.length);

  return enemyKeys.map((key, idx) => {
    const def = getEnemyDef(key);
    if (!def) {
      console.error(
        `[CombatInit] ID '${key}' ausente no catálogo para combate especial '${spec.title}'. Usando fallback '${biomeFallback.id}'.`
      );
    }
    const resolvedDef = def ?? biomeFallback;
    const arch =
      ENEMY_ARCHETYPES[key as keyof typeof ENEMY_ARCHETYPES] ??
      ENEMY_ARCHETYPES.pedrinha;
    const maxHp = Math.max(12, Math.round(resolvedDef.maxHp * totalScale * hpBoost));
    const spdScaled = Math.max(
      5,
      Math.round(
        resolvedDef.spd * (1 + (act - 1) * 0.08 + Math.max(0, effectiveRow - 1) * 0.02)
      )
    );
    const baseXp = getMonsterXpReward(
      resolvedDef.baseXp,
      effectiveRow,
      false,
      act,
      spec.difficulty
    );
    const bonusXpShare = idx === 0 ? spec.bonusXp : 0;
    const bonusGoldShare = idx === 0 ? spec.bonusGold : 0;

    return {
      id: `enemy-special-${idx}-${resolvedDef.id}`,
      enemyId: resolvedDef.id,
      name: idx === 0 && enemyKeys.length === 1 ? spec.title : resolvedDef.name,
      className: resolvedDef.title,
      title: isElite ? `Elite • ${spec.title}` : spec.title,
      team: 'enemy',
      modelPath: resolveRenderableEnemyModelPath(
        resolvedDef.modelFile,
        resolvedDef.fallbackModel
      ),
      position: slots[idx] ?? slots[0],
      evolutionId: null,
      evolutionName: null,
      evolutionPassiveId: null,
      evolutionPassiveDesc: null,
      level: effectiveRow + (act - 1) * 5 + (isElite ? 1 : 0),
      xp: 0,
      xpToNext: 1,
      unspentStatPoints: 0,
      allocatedStats: { ...DEFAULT_ALLOCATED_STATS },
      learnedClassSkillIds: [],
      recentlyAutoLearnedSkillIds: [],
      unlockedSkillIds: [],
      masterySkillIds: [],
      pendingRandomSkillOffers: [],
      upgradedSkillIds: [],
      pendingSkillMilestones: [],
      eventBonuses: {},
      hp: maxHp,
      maxHp,
      mana: resolvedDef.maxMana,
      maxMana: resolvedDef.maxMana,
      shield: 0,
      atk: Math.max(4, Math.round(resolvedDef.atk * totalScale * dmgBoost)),
      mag: Math.max(4, Math.round(resolvedDef.mag * totalScale * dmgBoost)),
      def: Math.max(2, Math.round(resolvedDef.def * Math.pow(totalScale, 0.7))),
      res: Math.max(2, Math.round(resolvedDef.res * Math.pow(totalScale, 0.7))),
      spd: spdScaled,
      crit: resolvedDef.crit,
      xpReward: baseXp + bonusXpShare,
      xpAwarded: false,
      goldReward: Math.round(resolvedDef.goldReward * totalScale) + bonusGoldShare,
      floating: Boolean(resolvedDef.floating),
      isBoss: false,
      isElite: isElite && idx === 0,
      isMiniBoss: isElite && idx === 0,
      tintColor: resolvedDef.tintColor ?? null,
      aiPattern: arch.aiPattern,
      aiTurnCount: 0,
      isCharging: false,
      tookDamageSinceLastTurn: false,
      telegraphedAttack: null,
      skills: [],
      skillCooldowns: {},
      hudHeight: resolvedDef.hudHeight,
      scale: resolvedDef.scale ?? 1.0,
      anim: 'idle',
      motion: null,
      lastHitAt: 0,
      statuses: [],
    };
  });
}

function buildShopStockForRun(run: RunDTO): ShopStock {
  const act = run.currentAct ?? 1;
  const priceScale = 1 + (act - 1) * 0.18;
  const mp = getMpBridge();
  const myActiveArtifact = mp.isMultiplayer()
    ? getActiveArtifactFromList(mp.getMyMember()?.relicsJson)
    : getActiveArtifactFromList(run.relicsJson);
  const ownedIds = myActiveArtifact ? [myActiveArtifact.id] : [];
  const pickedRelic = pickRandomRelic(ownedIds, false);

  return {
    healPrice: Math.round(28 * priceScale),
    revivePrice: Math.round(45 * priceScale),
    consumables: [
      {
        price: Math.round(25 * priceScale),
        item: {
          id: 'hp_potion',
          name: 'Poção de Vida',
          type: 'consumable',
          description: 'Restaura 45% do HP Máx do herói ativo.',
          quantity: 1,
          effect: { hpRestore: 45 },
        },
      },
      {
        price: Math.round(24 * priceScale),
        item: {
          id: 'mana_elixir',
          name: 'Elixir de Mana',
          type: 'consumable',
          description: 'Restaura +5 de Mana do herói ativo.',
          quantity: 1,
          effect: { manaRestore: 5 },
        },
      },
      {
        price: Math.round(34 * priceScale),
        item: {
          id: 'acid_bomb',
          name: 'Bomba Ácida',
          type: 'consumable',
          description:
            'Causa dano ácido em todos os inimigos e aplica Hex (-25% DEF/RES por 2 turnos).',
          quantity: 1,
        },
      },
      {
        price: Math.round(22 * priceScale),
        item: {
          id: 'antidote_purifier',
          name: 'Antídoto Purificador',
          type: 'consumable',
          description:
            'Remove todos os debuffs negativos do herói ativo e cura 15% do HP Máx.',
          quantity: 1,
        },
      },
    ],
    relics: pickedRelic
      ? [
          {
            relic: pickedRelic,
            price: Math.round(
              (pickedRelic.rarity === 'rare' ? 95 : 68) * priceScale
            ),
            purchased: false,
          },
        ]
      : [],
  };
}

function buildEnemyCombatantFromDef(
  def: EnemyDefinition,
  opts: {
    id: string;
    position: [number, number, number];
    act: number;
    row: number;
    partyScale: number;
    isHard?: boolean;
    isEliteNode?: boolean;
    isEliteEscort?: boolean;
    hpMultOverride?: number;
    dmgMultOverride?: number;
    suffixLabel?: string;
  }
): BattleCombatant {
  const isBoss = def.tier === 'boss';
  const isMiniBoss = def.tier === 'elite';
  const isEliteEscort = Boolean(opts.isEliteEscort && !isBoss && !isMiniBoss);
  const effectiveRow = Math.max(1, opts.row);

  // Common monsters scale gently across map rows (1..10); Bosses & Elite mini-bosses use their exact tuned base stats x partyScale!
  const rowMult =
    isBoss || isMiniBoss ? 1.0 : 1 + Math.max(0, effectiveRow - 1) * 0.04;
  const hardHpMult = !isBoss && !isMiniBoss && opts.isHard ? 1.12 : 1.0;
  const hardDmgMult = !isBoss && !isMiniBoss && opts.isHard ? 1.08 : 1.0;

  const hpScale =
    opts.partyScale * rowMult * hardHpMult * (opts.hpMultOverride ?? 1.0);
  const dmgScale =
    opts.partyScale * rowMult * hardDmgMult * (opts.dmgMultOverride ?? 1.0);
  const defScale = Math.pow(opts.partyScale, 0.45);

  const maxHp = Math.max(15, Math.round(def.maxHp * hpScale));
  const atk = Math.max(4, Math.round(def.atk * dmgScale));
  const mag = Math.max(4, Math.round(def.mag * dmgScale));
  const defStat = Math.max(2, Math.round(def.def * defScale));
  const resStat = Math.max(2, Math.round(def.res * defScale));

  const baseXpReward = isBoss
    ? def.baseXp
    : getMonsterXpReward(
        def.baseXp,
        effectiveRow,
        isMiniBoss,
        opts.act,
        isMiniBoss ? 'elite' : opts.isHard ? 'hard' : 'easy'
      );
  const xpReward = isEliteEscort
    ? Math.max(1, Math.round(baseXpReward * 0.7))
    : baseXpReward;

  const baseGoldReward = Math.round(
    def.goldReward * (opts.isHard && !isBoss && !isMiniBoss ? 1.25 : 1.0)
  );
  const goldReward = isEliteEscort
    ? Math.max(1, Math.round(baseGoldReward * 0.7))
    : baseGoldReward;

  const namePrefix = !isBoss && !isMiniBoss && opts.isHard ? 'Feroz ' : '';

  return {
    id: opts.id,
    enemyId: def.id,
    name: `${namePrefix}${def.name}${opts.suffixLabel ?? ''}`,
    className: def.title,
    title: def.title,
    team: 'enemy',
    modelPath: resolveRenderableEnemyModelPath(def.modelFile, def.fallbackModel),
    tintColor: def.tintColor ?? null,
    position: opts.position,
    evolutionId: null,
    evolutionName: null,
    evolutionPassiveId: null,
    evolutionPassiveDesc: null,
    level: isBoss
      ? opts.act * 5 + 3
      : isMiniBoss
      ? effectiveRow + (opts.act - 1) * 5 + 1
      : effectiveRow + (opts.act - 1) * 5,
    xp: 0,
    xpToNext: 1,
    unspentStatPoints: 0,
    allocatedStats: { ...DEFAULT_ALLOCATED_STATS },
    learnedClassSkillIds: [],
    recentlyAutoLearnedSkillIds: [],
    unlockedSkillIds: [],
    masterySkillIds: [],
    pendingRandomSkillOffers: [],
    upgradedSkillIds: [],
    pendingSkillMilestones: [],
    eventBonuses: {},
    hp: maxHp,
    maxHp,
    mana: def.maxMana,
    maxMana: def.maxMana,
    shield: 0,
    atk,
    mag,
    def: defStat,
    res: resStat,
    spd: def.spd,
    crit: def.crit,
    xpReward,
    xpAwarded: false,
    goldReward,
    floating: Boolean(def.floating),
    isBoss,
    isElite: !isEliteEscort && (isMiniBoss || Boolean(opts.isEliteNode && !isBoss)),
    isEliteEscort,
    isMiniBoss,
    aiPattern: isBoss ? 'boss_guardian' : undefined,
    aiTurnCount: 0,
    isCharging: false,
    bossPhase: isBoss ? 1 : undefined,
    bossPhase2Triggered: false,
    telegraphedAttack: null,
    geodeShieldTurnsLeft: 0,
    explosiveShieldActive: false,
    lavaArmorActive: false,
    extraTurnPending: false,
    regenSuppressed: false,
    voidEchoActionCount: 0,
    stolenGold: 0,
    burnDamageBonusPct: 0,
    fireDamageBonusPct: 0,
    tookDamageSinceLastTurn: false,
    skills: [],
    skillCooldowns: {},
    hudHeight: def.hudHeight,
    scale: def.scale,
    anim: 'idle',
    motion: null,
    lastHitAt: 0,
    statuses: [],
  };
}

function spawnEnemiesForNode(
  act: number,
  row: number,
  nodeType: MapNodeType,
  difficultyOverride?: MapNodeDifficulty,
  biomeOrAreaId?: string | null,
  partySize = 4,
  isCoop = false,
  nodeEncounterIds?: string[]
): BattleCombatant[] {
  const biomeId = resolveBiomeId(biomeOrAreaId, act);
  const biome = getBiomeConfig(biomeId, act);
  const effectiveRow = Math.max(1, row);
  const difficulty: MapNodeDifficulty =
    difficultyOverride ??
    inferNodeDifficulty({ type: nodeType, row: effectiveRow }) ??
    'easy';
  const partyScale = getPartyScaleMultiplier(partySize, isCoop);

  // 0. Deterministic pre-rolled encounter from MapNode (generated by mapGenerator per biome)
  const validPresetIds = (nodeEncounterIds ?? []).filter((id) =>
    Boolean(ENEMIES_CATALOG[id])
  );
  const isBoss = nodeType === 'boss' || difficulty === 'boss';
  const isElite = difficulty === 'elite' || nodeType === 'elite';

  if (validPresetIds.length > 0 && (!isElite || validPresetIds.length >= 3)) {
    const enemyIds = validPresetIds.slice(0, isElite ? MAX_ARENA_ENEMIES : 3);
    const isHard = difficulty === 'hard';
    const slots = getEnemySlotPositions(enemyIds.length);

    if (isBoss) {
      const bossDef = ENEMIES_CATALOG[enemyIds[0]] ?? getBiomeBoss(biomeId);
      return [
        buildEnemyCombatantFromDef(bossDef, {
          id: `enemy-act${act}-${biomeId}-boss-${bossDef.id}`,
          position: getEnemySlotPositions(1)[0],
          act,
          row: effectiveRow,
          partyScale,
        }),
      ];
    }

    const counts = new Map<string, number>();
    for (const id of enemyIds) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const seen = new Map<string, number>();

    return enemyIds.map((eid, idx) => {
      const def = ENEMIES_CATALOG[eid] ?? ENEMIES_CATALOG.rato_clareira;
      const totalOfType = counts.get(eid) ?? 1;
      const nextNum = (seen.get(eid) ?? 0) + 1;
      seen.set(eid, nextNum);

      const isMiniBossUnit = isElite && (idx === 0 || def.tier === 'elite');
      const isEscortUnit = isElite && !isMiniBossUnit;
      const eliteBalance = isElite
        ? getEliteBalanceMultipliers(enemyIds.length, def.id, isMiniBossUnit)
        : null;

      return buildEnemyCombatantFromDef(def, {
        id: isElite
          ? `enemy-a${act}-r${effectiveRow}-elite-${idx}-${def.id}`
          : `enemy-a${act}-r${effectiveRow}-${idx}-${def.id}`,
        position: slots[idx] ?? slots[0],
        act,
        row: effectiveRow,
        partyScale,
        isEliteNode: isMiniBossUnit,
        isEliteEscort: isEscortUnit,
        hpMultOverride: eliteBalance?.hpMult,
        dmgMultOverride: eliteBalance?.dmgMult,
        isHard: !isElite && isHard,
        suffixLabel: totalOfType > 1 ? formatDuplicateEnemySuffix(nextNum) : '',
      });
    });
  }

  // 1. Fixed Final Boss of the Biome
  if (isBoss) {
    const bossDef = getBiomeBoss(biomeId);
    const slots = getEnemySlotPositions(1);
    return [
      buildEnemyCombatantFromDef(bossDef, {
        id: `enemy-act${act}-${biomeId}-boss-${bossDef.id}`,
        position: slots[0],
        act,
        row: effectiveRow,
        partyScale,
      }),
    ];
  }

  // 2. Elite Node: 1 Mini-Boss + 2..4 thematic Biome Escorts (always 3..5 total enemies!)
  if (isElite) {
    const preferredMiniBossId =
      validPresetIds[0] && biome.miniBossIds.includes(validPresetIds[0])
        ? validPresetIds[0]
        : undefined;
    const generated = generateEliteEncounter(
      biomeId,
      act,
      Math.random,
      preferredMiniBossId
    );
    const enemyIds = generated.enemyIds;
    const slots = getEnemySlotPositions(enemyIds.length);

    const counts = new Map<string, number>();
    for (const id of enemyIds) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const seen = new Map<string, number>();

    return enemyIds.map((eid, idx) => {
      const eDef = ENEMIES_CATALOG[eid] ?? ENEMIES_CATALOG.rato_clareira;
      const totalOfType = counts.get(eid) ?? 1;
      const nextNum = (seen.get(eid) ?? 0) + 1;
      seen.set(eid, nextNum);

      const isMiniBossUnit = idx === 0 || eDef.tier === 'elite';
      const isEscortUnit = !isMiniBossUnit;
      const eliteBalance = getEliteBalanceMultipliers(
        enemyIds.length,
        eDef.id,
        isMiniBossUnit
      );

      return buildEnemyCombatantFromDef(eDef, {
        id: `enemy-a${act}-r${effectiveRow}-elite-${idx}-${eDef.id}`,
        position: slots[idx] ?? slots[0],
        act,
        row: effectiveRow,
        partyScale,
        isEliteNode: isMiniBossUnit,
        isEliteEscort: isEscortUnit,
        hpMultOverride: eliteBalance.hpMult,
        dmgMultOverride: eliteBalance.dmgMult,
        suffixLabel: totalOfType > 1 ? formatDuplicateEnemySuffix(nextNum) : '',
      });
    });
  }

  // 3. Common Biome Encounter Pools (Easy rows 1..4, Hard rows 5..10)
  const isHard = difficulty === 'hard';
  const pool = isHard
    ? biome.commonEncounterPools.hard
    : biome.commonEncounterPools.easy;
  const chosenComp =
    pool[Math.floor(Math.random() * pool.length)] ?? pool[0] ?? ['rato_clareira'];
  const enemyIds = chosenComp.slice(0, 3);
  const slots = getEnemySlotPositions(enemyIds.length);

  // Track duplicate names to append Roman numerals (" I", " II") cleanly
  const counts = new Map<string, number>();
  for (const id of enemyIds) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const seen = new Map<string, number>();

  return enemyIds.map((eid, idx) => {
    const def = ENEMIES_CATALOG[eid] ?? ENEMIES_CATALOG.rato_clareira;
    const totalOfType = counts.get(eid) ?? 1;
    const nextNum = (seen.get(eid) ?? 0) + 1;
    seen.set(eid, nextNum);

    return buildEnemyCombatantFromDef(def, {
      id: `enemy-a${act}-r${effectiveRow}-${idx}-${def.id}`,
      position: slots[idx] ?? slots[0],
      act,
      row: effectiveRow,
      partyScale,
      isHard,
      suffixLabel: totalOfType > 1 ? formatDuplicateEnemySuffix(nextNum) : '',
    });
  });
}

function getWeaponBonuses(inventory: InventoryItem[]) {
  return inventory.reduce(
    (acc, item) => {
      if (item.type !== 'consumable' && item.effect) {
        acc.atk += item.effect.attackBonus ?? 0;
        acc.def += item.effect.defenseBonus ?? 0;
        acc.mag += item.effect.magicBonus ?? 0;
      }
      return acc;
    },
    { atk: 0, def: 0, mag: 0 }
  );
}

/**
 * Post-combat roguelike sustain (XP & level ups already granted immediately on kill!):
 * - Alive heroes recover ONLY +20% maxHp and +50% maxMana.
 * - Fallen heroes revive with 25% maxHp and 50% maxMana.
 */
function applyPostCombatSustain(
  run: RunDTO,
  alliesAfterCombat: BattleCombatant[]
): RunDTO {
  const nextParty: PartyMemberState[] = alliesAfterCombat.map((live, idx) => {
    const className = normalizeClassName(live.className);
    const activeArtifact = resolveHeroActiveArtifact(live, run.relicsJson);
    const artBonuses = getArtifactStatBonuses(activeArtifact);
    const healPct = 0.2 + artBonuses.postCombatHealPct;
    const computed = recalculateHeroStats(
      className,
      live.level,
      live.allocatedStats,
      live.eventBonuses,
      live.evolutionId,
      live.equipment,
      activeArtifact
    );
    const masteryIds = Array.from(
      new Set([...(live.masterySkillIds ?? []), ...(live.unlockedSkillIds ?? [])])
    );

    const nextHp =
      live.hp <= 0
        ? Math.max(1, Math.round(computed.maxHp * 0.25))
        : Math.min(computed.maxHp, live.hp + Math.round(computed.maxHp * healPct));
    const nextMana = Math.min(
      computed.maxMana,
      live.mana + Math.round(computed.maxMana * 0.5)
    );

    return {
      slot: idx,
      baseClassId: live.baseClassId ?? getClassIdFromName(className),
      className,
      name: live.name,
      ownerPlayerId: live.ownerPlayerId,
      ownerUsername: live.ownerUsername,
      controllerPlayerId: live.controllerPlayerId ?? live.ownerPlayerId,
      controllerUsername: live.controllerUsername ?? live.ownerUsername,
      evolutionId: live.evolutionId ?? null,
      evolutionName: live.evolutionName ?? null,
      evolutionPassiveId: live.evolutionPassiveId ?? null,
      evolutionPassiveDesc: live.evolutionPassiveDesc ?? null,
      learnedClassSkillIds: [...(live.learnedClassSkillIds ?? [])],
      recentlyAutoLearnedSkillIds: [...(live.recentlyAutoLearnedSkillIds ?? [])],
      masterySkillIds: masteryIds,
      pendingRandomSkillOffers: Array.isArray(live.pendingRandomSkillOffers)
        ? live.pendingRandomSkillOffers.map((o) => [...o])
        : [],
      level: live.level,
      xp: live.xp,
      xpToNext: live.xpToNext,
      unspentStatPoints: live.unspentStatPoints,
      allocatedStats: { ...live.allocatedStats },
      unlockedSkillIds: masteryIds,
      upgradedSkillIds: [...live.upgradedSkillIds],
      pendingSkillMilestones: [],
      hp: nextHp,
      maxHp: computed.maxHp,
      mana: nextMana,
      maxMana: computed.maxMana,
      atk: computed.atk,
      mag: computed.mag,
      def: computed.def,
      res: computed.res,
      spd: computed.spd,
      crit: computed.crit,
      bonusMaxHp: live.eventBonuses.maxHp ?? 0,
      bonusMaxMana: live.eventBonuses.maxMana ?? 0,
      bonusAtk: live.eventBonuses.atk ?? 0,
      bonusMag: live.eventBonuses.mag ?? 0,
      bonusDef: live.eventBonuses.def ?? 0,
      bonusRes: live.eventBonuses.res ?? 0,
      bonusSpd: live.eventBonuses.spd ?? 0,
      bonusCrit: live.eventBonuses.crit ?? 0,
      equipment: live.equipment
        ? { ...createEmptyHeroEquipment(), ...live.equipment }
        : createEmptyHeroEquipment(),
    };
  });

  const leader = nextParty[0];

  return {
    ...run,
    level: leader.level,
    xp: leader.xp,
    xpToNext: leader.xpToNext,
    hp: leader.hp,
    maxHp: leader.maxHp,
    mana: leader.mana,
    maxMana: leader.maxMana,
    statsJson: {
      ...run.statsJson,
      atk: leader.atk,
      mag: leader.mag,
      def: leader.def,
      res: leader.res,
      spd: leader.spd,
      crit: leader.crit,
      party: nextParty,
    },
  };
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface BattleStoreState {
  screen: GameScreen;
  screenPhase: ScreenPhase;
  player: PlayerDTO | null;
  run: RunDTO | null;
  eventsLog: RunEventLogDTO[];
  activeNodeType: MapNodeType | null;
  activeNodeDifficulty: MapNodeDifficulty | null;
  shopStock: ShopStock | null;
  lastAreaRewards: AreaClearedSummary | null;
  transitionMode: AreaTransitionMode | null;
  lastEliteRelicDrop: RelicDTO | null;
  eliteBannerVisible: boolean;
  campfireActionUsed: boolean;
  campfireBlessingAt: number;
  campfireBlessingOwnerId: string | null;
  campfireResultNote: string | null;

  phase: BattlePhase;
  battleOutcome: BattleOutcome;
  roundNumber: number;
  initiativeOrder: string[];
  currentTurnIndex: number;
  activeCombatantId: string | null;

  allies: BattleCombatant[];
  enemies: BattleCombatant[];
  setupPartyClasses: HeroClassName[];
  pendingSkillId: string | null;
  pendingTargetTeam: 'enemy' | 'ally' | null;
  itemsMenuOpen: boolean;
  progressionModalOpen: boolean;
  pendingEventAfterLevelUp: boolean;
  pendingPhaseAfterLevelUp: 'map' | 'area_cleared' | 'campaign_victory' | null;
  selectedTargetId: string | null;
  hoveredTargetId: string | null;

  activeVfx: ActiveVfxEvent[];
  damagePopups: DamagePopup[];
  cameraShake: CameraShakeEvent | null;
  combatLog: CombatLogEntry[];

  currentEvent: NarrativeEvent | null;
  currentBranchingEvent: BranchingEvent | null;
  activeEventState: ActiveBranchingEventState | null;
  activeSpecialCombat: EventSpecialCombatSpec | null;
  pendingCombatRewards: PendingCombatRewards | null;
  currentUnlockEvent: ClassUnlockEventDefinition | null;
  currentEvolutionEvent: ClassEvolutionEventDefinition | null;
  activeUnlockClassId: UnlockableClassId | null;
  activeUnlockEventId: string | null;
  lastEventResolution: EventResolution | null;
  activeCombatModifier: NextCombatModifier | null;
  bossPhase: 1 | 2;
  bossPhaseEvent: BossPhase2Event | null;
  bossChargingWarning: string | null;
  bossStoryNotes: string[];
  isBusy: boolean;
  isAnimating: boolean;
  isSubmittingAction: boolean;
  checkingActiveRun: boolean;
  syncState: SyncState;
  saveToastMessage: string | null;
  errorMessage: string | null;
  lootToasts: LootToastItem[];
  unseenLootCount: number;
  mapModalOpen: null | 'inventory' | 'forge';
  inventoryTab: 'private' | 'public';

  leaderboard: LeaderboardEntryDTO[];
  leaderboardOpen: boolean;
  leaderboardLoading: boolean;
  checkedActiveRun: RunDTO | null;

  clearError: () => void;
  pushLootToast: (toast: Omit<LootToastItem, 'id' | 'createdAt'>) => void;
  dismissLootToast: (id: string) => void;
  clearUnseenLootCount: () => void;
  openInventoryModal: (tab?: 'private' | 'public') => void;
  openForgeModal: () => void;
  closeMapModal: () => void;
  syncSoloInventoryRun: (updatedRun: RunDTO) => void;
  setSetupPartyClasses: (classes: HeroClassName[]) => void;
  goToPartySetup: () => void;
  goToMultiplayerLobby: () => void;
  applyMultiplayerRoomState: (
    room: RoomDTO,
    run: RunDTO | null,
    lastPlayedActionId: string | null
  ) => string | null;
  clearAnimationLock: () => void;
  executeHostEnemyTurn: (
    expectedTurnKey?: string,
    force?: boolean
  ) => Promise<{ ok: boolean; retryable?: boolean }>;
  triggerHostEnemyTurnWatchdog: () => void;
  checkActiveRun: (username: string) => Promise<RunDTO | null>;
  startNewRun: (
    username: string,
    partyClasses: HeroClassName[]
  ) => Promise<void>;
  resumeActiveRun: (username?: string) => Promise<void>;
  returnToMenu: () => void;

  // Progression actions
  openProgressionModal: () => void;
  closeProgressionModal: () => void;
  allocateStatPoint: (
    heroId: string,
    statKey: AllocatableStatKey
  ) => Promise<void>;
  evolveHero: (heroId: string, evolutionId: string) => Promise<void>;
  commitProgressionChanges: (
    draftsByHeroId: Record<string, HeroProgressionDraft>
  ) => Promise<void>;

  // Combat actions
  openSkillMenu: () => void;
  toggleItemsMenu: () => void;
  cancelSelection: () => void;
  chooseSkill: (skill: CombatSkill) => Promise<void>;
  selectTarget: (combatantId: string) => Promise<void>;
  setHoveredTarget: (combatantId: string | null) => void;
  useItem: (itemId: string) => Promise<void>;
  useFocus: () => Promise<void>;
  pruneExpiredVfx: () => void;

  // Map / Shop / Campfire / Area Transition actions
  selectMapNode: (nodeId: string) => Promise<void>;
  buyShopOffer: (
    offerId: string,
    replaceExistingArtifact?: boolean
  ) => Promise<{
    ok: boolean;
    requiresConfirmation?: boolean;
    currentArtifactId?: string;
    error?: string;
  }>;
  buyShopConsumable: (item: InventoryItem, price: number) => Promise<void>;
  buyShopRelic: (
    relic: RelicDTO,
    price: number,
    replaceExisting?: boolean
  ) => Promise<{
    ok: boolean;
    requiresConfirmation?: boolean;
    currentArtifactId?: string;
    error?: string;
  }>;
  healHeroAtShop: (heroId: string) => Promise<void>;
  leaveShop: () => Promise<void>;
  chooseCampfireAction: (action: 'rest' | 'sharpen' | 'stories') => Promise<void>;
  triggerCampfireBlessing: (ownerPlayerId?: string | null) => void;
  leaveCampfire: () => Promise<void>;
  advanceToNextArea: (chosenBiomeId?: BiomeId) => Promise<void>;
  claimVictoryAndFinishRun: () => Promise<void>;

  chooseEventOption: (choice: EventChoice) => Promise<void>;
  chooseBranchingEventOption: (choiceId: string) => Promise<void>;
  launchSpecialCombatFromEvent: () => Promise<void>;
  acceptUnlockEventChallenge: () => Promise<void>;
  avoidUnlockEventChallenge: () => Promise<void>;
  chooseSoloEvolutionPath: (evolutionId: string) => Promise<void>;
  proceedAfterEvent: () => Promise<void>;
  openLeaderboard: () => Promise<void>;
  closeLeaderboard: () => void;
}

export const useBattleStore = create<BattleStoreState>((set, get) => {
  function findCombatant(id: string | null): BattleCombatant | undefined {
    if (!id) return undefined;
    const { allies, enemies } = get();
    return [...allies, ...enemies].find((c) => c.id === id);
  }

  function updateCombatant(
    id: string,
    updater: (c: BattleCombatant) => BattleCombatant
  ) {
    set((s) => ({
      allies: s.allies.map((a) => (a.id === id ? updater(a) : a)),
      enemies: s.enemies.map((e) => (e.id === id ? updater(e) : e)),
    }));
  }

  let recordedPopups: RoomActionPopup[] = [];
  let recordedActionMeta: {
    actorId: string;
    skillId?: string;
    targetIds: string[];
    animationType: SkillAnimationType;
    vfxColor: string;
    shakeIntensity?: number;
  } | null = null;
  let recordedConsumedItemId: string | undefined;
  let recordedLootDropsByPlayer: Record<
    string,
    {
      materials: MaterialStack[];
      recipeIds: string[];
      exclusiveItemIds: string[];
    }
  > = {};
  let hostAiLoopBusy = false;
  let lastPushFailedRetryable = false;

  function resetTurnRecorder() {
    recordedPopups = [];
    recordedActionMeta = null;
    recordedConsumedItemId = undefined;
    recordedLootDropsByPlayer = {};
  }

  function queueCoopLootDrop(
    ownerPlayerId: string,
    patch: {
      materials?: MaterialStack[];
      recipeId?: string;
      exclusiveItemId?: string;
    }
  ) {
    const entry = recordedLootDropsByPlayer[ownerPlayerId] ?? {
      materials: [],
      recipeIds: [],
      exclusiveItemIds: [],
    };
    if (patch.materials?.length) {
      entry.materials = mergeMaterialStacks(entry.materials, patch.materials);
    }
    if (patch.recipeId && !entry.recipeIds.includes(patch.recipeId)) {
      entry.recipeIds.push(patch.recipeId);
    }
    if (patch.exclusiveItemId) {
      entry.exclusiveItemIds.push(patch.exclusiveItemId);
    }
    recordedLootDropsByPlayer[ownerPlayerId] = entry;
  }

  function canControlActor(actor: BattleCombatant | undefined): boolean {
    if (!actor || actor.team !== 'ally') return false;
    const mp = getMpBridge();
    if (!mp.isMultiplayer()) return true;
    const myId = mp.getMyPlayerId();
    if (!myId) return false;
    const ctrlId = getHeroControllerId(actor);
    if (!ctrlId) return mp.isHost();
    return ctrlId === myId;
  }

  function buildSerializableCombatState(overrides?: {
    phase?: BattlePhase;
    battleOutcome?: BattleOutcome;
  }): Record<string, unknown> {
    const s = get();
    return {
      allies: s.allies.map((a) => ({ ...a, motion: null, anim: 'idle' })),
      enemies: s.enemies.map((e) => ({ ...e, motion: null, anim: 'idle' })),
      roundNumber: s.roundNumber,
      initiativeOrder: s.initiativeOrder,
      currentTurnIndex: s.currentTurnIndex,
      activeCombatantId: s.activeCombatantId,
      phase: overrides?.phase ?? s.phase,
      battleOutcome: overrides?.battleOutcome ?? s.battleOutcome,
      bossPhase: s.bossPhase,
      bossChargingWarning: s.bossChargingWarning,
    };
  }

  async function pushMultiplayerCombatAction(opts: {
    nextCombatState: Record<string, unknown> | null;
    goldDeltaByPlayer?: Record<string, number>;
    screenPhase?: string;
    runPatch?: Record<string, unknown>;
  }): Promise<boolean> {
    const mp = getMpBridge();
    const code = mp.getRoomCode();
    if (!mp.isMultiplayer() || !code) return true;

    const latestLogText = get().combatLog[get().combatLog.length - 1]?.text;
    const actionEvent: RoomActionEvent | null = recordedActionMeta
      ? {
          id: uid('act'),
          actorId: recordedActionMeta.actorId,
          skillId: recordedActionMeta.skillId,
          targetIds: recordedActionMeta.targetIds,
          animationType: recordedActionMeta.animationType,
          vfxColor: recordedActionMeta.vfxColor,
          shakeIntensity: recordedActionMeta.shakeIntensity,
          popups: recordedPopups.slice(-12),
          effectsSummary: latestLogText,
        }
      : null;

    const consumedItemId = recordedConsumedItemId;
    const lootDropsSnapshot =
      Object.keys(recordedLootDropsByPlayer).length > 0
        ? recordedLootDropsByPlayer
        : undefined;
    resetTurnRecorder();

    set({ isSubmittingAction: true });
    lastPushFailedRetryable = false;
    try {
      const res = await api.sendRoomCombatAction(code, {
        expectedVersion: mp.getVersion(),
        nextCombatState: opts.nextCombatState,
        lastActionEvent: actionEvent,
        consumedItemId,
        goldDeltaByPlayer: opts.goldDeltaByPlayer,
        lootDropsByPlayer: lootDropsSnapshot,
        screenPhase: opts.screenPhase,
        runPatch: opts.runPatch,
      });
      mp.acceptServerUpdate(res.room, res.members, res.run, actionEvent?.id ?? null);
      return true;
    } catch (err) {
      lastPushFailedRetryable = true;
      const wasEnemyTurn =
        hostAiLoopBusy ||
        get().phase === 'ENEMY_TURN' ||
        Boolean(actionEvent?.actorId?.startsWith('enemy-'));

      if (wasEnemyTurn) {
        hostAiLoopBusy = false;
      }

      if (err instanceof ApiError && err.status === 409) {
        console.warn('[EnemyAI] 409 Conflict em combat-action; ressincronizando estado...', {
          expectedVersion: mp.getVersion(),
          actorId: actionEvent?.actorId,
        });
        await mp.forceResync();
        return false;
      }

      set({
        errorMessage:
          err instanceof Error
            ? err.message
            : 'Erro ao sincronizar jogada cooperativa.',
      });

      if (wasEnemyTurn && mp.isHost()) {
        await mp.forceResync();
      }
      return false;
    } finally {
      set({ isSubmittingAction: false });
    }
  }

  function spawnDamagePopup(
    pos: [number, number, number],
    text: string,
    kind: DamagePopup['kind'],
    heightOffset = 1.6
  ) {
    const popupPos: [number, number, number] = [
      pos[0] + (Math.random() - 0.5) * 0.32,
      pos[1] + heightOffset,
      pos[2] + (Math.random() - 0.5) * 0.22,
    ];
    const popup: DamagePopup = {
      id: uid('dmg'),
      position: popupPos,
      text,
      kind,
      createdAt: performance.now(),
    };
    if (getMpBridge().isMultiplayer()) {
      recordedPopups.push({ position: popupPos, text, kind });
    }
    set((s) => ({ damagePopups: [...s.damagePopups.slice(-16), popup] }));
  }

  function spawnVfx(
    type: SkillAnimationType,
    from: [number, number, number],
    targets: Array<[number, number, number]>,
    color: string
  ): { impactDelayMs: number; durationMs: number; startedAt: number } {
    const { impactDelayMs, durationMs } = ANIM_TIMING[type];
    const startedAt = performance.now();
    const vfx: ActiveVfxEvent = {
      id: uid('vfx'),
      type,
      from,
      targets: targets.length > 0 ? targets : [from],
      color,
      createdAt: startedAt,
      impactDelayMs,
      durationMs,
    };
    set((s) => ({ activeVfx: [...s.activeVfx.slice(-8), vfx] }));
    return { impactDelayMs, durationMs, startedAt };
  }

  function triggerCameraShake(intensity = 0.22, durationMs = 280) {
    set({
      cameraShake: {
        id: uid('shake'),
        intensity,
        startedAt: performance.now(),
        durationMs,
      },
    });
  }

  async function playChoreographedAction(opts: {
    actor: BattleCombatant;
    type: SkillAnimationType;
    targets: Array<[number, number, number]>;
    color: string;
    onImpact: () => void;
    shakeOnImpact?: number;
  }) {
    const { actor, type, targets, color, onImpact, shakeOnImpact } = opts;
    const primaryTargetPos = targets[0] ?? actor.position;
    if (getMpBridge().isMultiplayer()) {
      const allUnits = [...get().allies, ...get().enemies];
      const matchedTargetIds = targets
        .map((tp) => {
          const hit = allUnits.find(
            (u) =>
              Math.hypot(u.position[0] - tp[0], u.position[2] - tp[2]) < 0.25
          );
          return hit?.id;
        })
        .filter((id): id is string => Boolean(id));
      recordedActionMeta = {
        actorId: actor.id,
        skillId: get().pendingSkillId ?? undefined,
        targetIds:
          matchedTargetIds.length > 0 ? matchedTargetIds : [actor.id],
        animationType: type,
        vfxColor: color,
        shakeIntensity: shakeOnImpact,
      };
    }
    const { impactDelayMs, durationMs, startedAt } = spawnVfx(
      type,
      actor.position,
      targets,
      color
    );

    const cappedImpactMs = Math.min(impactDelayMs, 750);
    const cappedTotalMs = Math.min(durationMs, 1100);
    set({ isAnimating: true });
    // Hard 1200ms safety ceiling so isAnimating can NEVER remain stuck true
    const safetyTimer = window.setTimeout(() => {
      if (get().isAnimating) {
        set({ isAnimating: false });
      }
    }, 1200);

    try {
      updateCombatant(actor.id, (c) => ({
        ...c,
        motion: {
          id: uid('mot'),
          type,
          targetPos: primaryTargetPos,
          startedAt,
          impactDelayMs: cappedImpactMs,
          durationMs: cappedTotalMs,
        },
      }));

      await delay(cappedImpactMs);

      onImpact();

      if (shakeOnImpact && shakeOnImpact > 0) {
        triggerCameraShake(shakeOnImpact, 280);
      }

      const remainingMs = Math.max(180, cappedTotalMs - cappedImpactMs);
      await delay(remainingMs);
    } finally {
      window.clearTimeout(safetyTimer);
      updateCombatant(actor.id, (c) => ({ ...c, motion: null, anim: 'idle' }));
      set({ isAnimating: false });
    }
  }

  function toPartyMemberState(live: BattleCombatant, idx: number): PartyMemberState {
    const className = normalizeClassName(live.className);
    const masteryIds = Array.from(
      new Set([...(live.masterySkillIds ?? []), ...(live.unlockedSkillIds ?? [])])
    );
    return {
      slot: idx,
      baseClassId: live.baseClassId ?? getClassIdFromName(className),
      className,
      name: live.name,
      ownerPlayerId: live.ownerPlayerId,
      ownerUsername: live.ownerUsername,
      controllerPlayerId: live.controllerPlayerId ?? live.ownerPlayerId,
      controllerUsername: live.controllerUsername ?? live.ownerUsername,
      evolutionId: live.evolutionId ?? null,
      evolutionName: live.evolutionName ?? null,
      evolutionPassiveId: live.evolutionPassiveId ?? null,
      evolutionPassiveDesc: live.evolutionPassiveDesc ?? null,
      learnedClassSkillIds: [...(live.learnedClassSkillIds ?? [])],
      recentlyAutoLearnedSkillIds: [...(live.recentlyAutoLearnedSkillIds ?? [])],
      masterySkillIds: masteryIds,
      pendingRandomSkillOffers: Array.isArray(live.pendingRandomSkillOffers)
        ? live.pendingRandomSkillOffers.map((o) => [...o])
        : [],
      level: live.level,
      xp: live.xp,
      xpToNext: live.xpToNext,
      unspentStatPoints: live.unspentStatPoints,
      allocatedStats: { ...live.allocatedStats },
      unlockedSkillIds: masteryIds,
      upgradedSkillIds: [...live.upgradedSkillIds],
      pendingSkillMilestones: [],
      hp: live.hp,
      maxHp: live.maxHp,
      mana: live.mana,
      maxMana: live.maxMana,
      atk: live.atk,
      mag: live.mag,
      def: live.def,
      res: live.res,
      spd: live.spd,
      crit: live.crit,
      bonusMaxHp: live.eventBonuses.maxHp ?? 0,
      bonusMaxMana: live.eventBonuses.maxMana ?? 0,
      bonusAtk: live.eventBonuses.atk ?? 0,
      bonusMag: live.eventBonuses.mag ?? 0,
      bonusDef: live.eventBonuses.def ?? 0,
      bonusRes: live.eventBonuses.res ?? 0,
      bonusSpd: live.eventBonuses.spd ?? 0,
      bonusCrit: live.eventBonuses.crit ?? 0,
      equipment: live.equipment
        ? { ...createEmptyHeroEquipment(), ...live.equipment }
        : createEmptyHeroEquipment(),
    };
  }

  function syncRunFromAllies(): RunDTO | null {
    const { run, allies } = get();
    if (!run || allies.length === 0) return run;
    const updatedParty = allies.map((live, idx) =>
      toPartyMemberState(live, idx)
    );
    const leader = updatedParty[0];
    const nextRun: RunDTO = {
      ...run,
      level: leader.level,
      xp: leader.xp,
      xpToNext: leader.xpToNext,
      hp: leader.hp,
      maxHp: leader.maxHp,
      mana: leader.mana,
      maxMana: leader.maxMana,
      statsJson: {
        ...run.statsJson,
        atk: leader.atk,
        mag: leader.mag,
        def: leader.def,
        res: leader.res,
        spd: leader.spd,
        crit: leader.crit,
        party: updatedParty,
      },
    };
    set({ run: nextRun });
    return nextRun;
  }

  /**
   * Immediately awards XP whenever an enemy dies (100% alive, 50% fallen),
   * spawns golden/purple "+XX XP" popup above slain enemy, and processes multiple level ups!
   */
  function awardXpForNewlySlainEnemies(killerHeroId?: string) {
    const { enemies, allies, activeCombatantId } = get();
    const newlySlain = enemies.filter((e) => e.hp <= 0 && !e.xpAwarded);
    if (newlySlain.length === 0) return;

    const slainIds = new Set(newlySlain.map((e) => e.id));
    let totalXpPool = 0;

    const currentRun = get().run;
    const mp = getMpBridge();
    const isCoop = mp.isMultiplayer();
    const myPlayerId = mp.getMyPlayerId();

    const lootLogs: CombatLogEntry[] = [];
    const goldBoostedByEnemyId = new Map<string, number>();
    let soloMaterialsToAdd: MaterialStack[] = [];
    let soloExclusiveToAdd: EquipmentInstance[] = [];
    const knownRecipesSnapshot = [
      ...(useAuthStore.getState().discoveredRecipes ?? []),
    ];

    for (const dead of newlySlain) {
      const scaledXp = dead.xpReward;
      totalXpPool += scaledXp;
      spawnDamagePopup(
        dead.position,
        `+${scaledXp} XP`,
        'xp',
        dead.hudHeight * 0.95
      );

      // Killing-Blow Attribution (direct attacker -> DoT source -> last attacker -> active ally)
      const resolvedKillerId =
        killerHeroId ?? dead.lastAttackerHeroId ?? activeCombatantId;
      const killerHero =
        allies.find((a) => a.id === resolvedKillerId) ??
        allies.find((a) => a.hp > 0) ??
        allies[0];

      // Exclusive Passive: Coroa do Rei Bandido (+20% Gold on Killing Blow!)
      if (
        killerHero &&
        getHeroEquipmentPassives(killerHero.equipment).has('coroa_rei_ouro')
      ) {
        const boostedGold = Math.round(dead.goldReward * 1.2);
        goldBoostedByEnemyId.set(dead.id, boostedGold);
      }

      // Roll Killing-Blow Loot Table (Materials + Recipe Scroll + Exclusive Equipment)
      const loot = rollMonsterKillingBlowLoot(dead.aiPattern, {
        isElite: dead.isElite,
        isBoss: dead.isBoss,
        isMiniBoss: dead.isMiniBoss,
        enemyId: dead.enemyId,
      });

      // On-Death Special Enemy Effects (Fungo Esporífero poisons 2 heroes; Hiena returns stolen gold!)
      const deadDef = getEnemyDef(dead.enemyId);
      const onDeath = deadDef?.mechanics?.onDeathEffect;
      if (onDeath?.kind === 'poison_heroes') {
        const aliveHeroesForDeath = get().allies.filter((a) => a.hp > 0);
        const shuffled = [...aliveHeroesForDeath].sort(() => Math.random() - 0.5);
        const poisonedTargets = shuffled.slice(0, onDeath.targetCount ?? 2);
        for (const h of poisonedTargets) {
          updateCombatant(h.id, (c) => ({
            ...c,
            statuses: addOrRefreshStatus(c.statuses, 'veneno', onDeath.turns ?? 2, dead.id, {
              dotPct: onDeath.dotPct ?? 0.07,
            }),
          }));
          spawnDamagePopup(h.position, 'Esporos! Veneno', 'status', h.hudHeight * 0.9);
        }
        if (poisonedTargets.length > 0) {
          lootLogs.push(
            makeLog(
              `☠ ${dead.name} explodiu ao morrer: aplicou Veneno em ${poisonedTargets.map((h) => h.name).join(' e ')}!`,
              'enemy'
            )
          );
        }
      } else if (
        onDeath?.kind === 'return_stolen_gold' &&
        (dead.stolenGold ?? 0) > 0
      ) {
        const recovered = dead.stolenGold ?? 0;
        goldBoostedByEnemyId.set(
          dead.id,
          (goldBoostedByEnemyId.get(dead.id) ?? dead.goldReward) + recovered
        );
        spawnDamagePopup(
          dead.position,
          `+${recovered} Ouro Recuperado!`,
          'xp',
          dead.hudHeight * 1.05
        );
        lootLogs.push(
          makeLog(
            `💰 ${dead.name} deixou cair os ${recovered} de Ouro roubados!`,
            'reward'
          )
        );
      }

      const killerOwnerId =
        killerHero?.ownerPlayerId ??
        (isCoop ? myPlayerId ?? mp.getMembers()[0]?.playerId ?? null : null);
      const killerTag =
        isCoop && killerHero?.ownerUsername
          ? ` (@${killerHero.ownerUsername})`
          : '';

      if (loot.materials.length > 0) {
        if (isCoop && killerOwnerId) {
          queueCoopLootDrop(killerOwnerId, { materials: loot.materials });
        } else {
          soloMaterialsToAdd = mergeMaterialStacks(
            soloMaterialsToAdd,
            loot.materials
          );
        }
        const matLabels = loot.materials.map((m) => {
          const def = getMaterialDef(m.materialId);
          return `+${m.quantity} ${def?.name ?? m.materialId}`;
        });
        spawnDamagePopup(
          dead.position,
          `${matLabels[0]}${killerTag}`,
          'xp',
          dead.hudHeight + 0.25
        );
        lootLogs.push(
          makeLog(
            `Golpe Final${killerTag}: coletou ${matLabels.join(', ')} de ${dead.name}!`,
            'reward'
          )
        );
        if (!isCoop || !killerOwnerId || killerOwnerId === myPlayerId) {
          get().pushLootToast({
            kind: 'material',
            title: matLabels.join(' • '),
            subtitle: `Saqueado de ${dead.name}`,
          });
          set((s) => ({ unseenLootCount: s.unseenLootCount + loot.materials.length }));
        }
      }

      if (loot.droppedRecipeScroll) {
        const rolledRecipe = pickRandomUnknownRecipe(knownRecipesSnapshot);
        if (rolledRecipe) {
          knownRecipesSnapshot.push(rolledRecipe.id);
          const itemDef = getEquipmentDef(rolledRecipe.resultItemId);
          if (isCoop && killerOwnerId) {
            queueCoopLootDrop(killerOwnerId, { recipeId: rolledRecipe.id });
            if (killerOwnerId === myPlayerId) {
              useAuthStore.getState().addDiscoveredRecipe(rolledRecipe.id);
            }
          } else {
            useAuthStore.getState().addDiscoveredRecipe(rolledRecipe.id);
            void api.discoverPlayerRecipe(rolledRecipe.id).catch(() => {});
          }
          spawnDamagePopup(
            dead.position,
            `📜 Nova Receita!${killerTag}`,
            'xp',
            dead.hudHeight + 0.55
          );
          lootLogs.push(
            makeLog(
              `📜 Pergaminho de Receita${killerTag}: aprendeu a forjar ${
                itemDef?.name ?? rolledRecipe.resultItemId
              }!`,
              'reward'
            )
          );
          if (!isCoop || !killerOwnerId || killerOwnerId === myPlayerId) {
            get().pushLootToast({
              kind: 'recipe',
              title: `Nova Receita: ${itemDef?.name ?? rolledRecipe.resultItemId}`,
              subtitle: `Pergaminho obtido de ${dead.name}`,
              badge: 'RECEITA APRENDIDA',
            });
          }
        }
      }

      if (loot.exclusiveItemId) {
        const exDef = getEquipmentDef(loot.exclusiveItemId);
        if (exDef) {
          if (isCoop && killerOwnerId) {
            queueCoopLootDrop(killerOwnerId, {
              exclusiveItemId: exDef.id,
            });
          } else {
            soloExclusiveToAdd.push({
              instanceId: uid('eq'),
              itemId: exDef.id,
            });
          }
          spawnDamagePopup(
            dead.position,
            `★ ${exDef.name}!${killerTag}`,
            'xp',
            dead.hudHeight + 0.8
          );
          lootLogs.push(
            makeLog(
              `★ ITEM EXCLUSIVO${killerTag}: ${dead.name} dropou ${exDef.name} (${exDef.passiveDescription ?? exDef.description})!`,
              'reward'
            )
          );
          if (!isCoop || !killerOwnerId || killerOwnerId === myPlayerId) {
            get().pushLootToast({
              kind: 'exclusive',
              title: exDef.name,
              subtitle: exDef.passiveDescription ?? exDef.description,
              badge: '★ EXCLUSIVO — NÃO CRAFTÁVEL',
            });
            set((s) => ({ unseenLootCount: s.unseenLootCount + 1 }));
          }
        }
      }
    }

    const levelLogs: CombatLogEntry[] = [...lootLogs];
    let anyRandomOfferRolled = false;

    const updatedAllies = allies.map((hero) => {
      // Lich passive: whenever ANY enemy dies, alive Lich recovers +2 Mana and +15% Max HP!
      let lichHp = hero.hp;
      let lichMana = hero.mana;
      if (
        hero.hp > 0 &&
        hero.evolutionPassiveId === 'lich_filacterio' &&
        newlySlain.length > 0
      ) {
        const healAmt = Math.round(hero.maxHp * 0.15) * newlySlain.length;
        const manaAmt = 2 * newlySlain.length;
        lichHp = Math.min(hero.maxHp, hero.hp + healAmt);
        lichMana = Math.min(hero.maxMana, hero.mana + manaAmt);
        spawnDamagePopup(
          hero.position,
          `Filactério +${healAmt}HP +${manaAmt}MP`,
          'heal',
          hero.hudHeight + 0.12
        );
      }

      const heroArtifact = resolveHeroActiveArtifact(hero, currentRun?.relicsJson);
      const heroXpMult = 1 + getArtifactStatBonuses(heroArtifact).xpBonusPct;
      const gained = Math.round(
        (lichHp > 0 ? totalXpPool : Math.round(totalXpPool * 0.5)) * heroXpMult
      );
      const prevLevel = hero.level;
      let xp = hero.xp + gained;
      let level = hero.level;
      let xpToNext = hero.xpToNext;
      let unspentStatPoints = hero.unspentStatPoints;
      let levelsGained = 0;

      while (xp >= xpToNext) {
        xp -= xpToNext;
        level += 1;
        xpToNext = getXpToNext(level);
        unspentStatPoints += 3;
        levelsGained += 1;
      }

      if (levelsGained === 0) {
        return { ...hero, hp: lichHp, mana: lichMana, xp };
      }

      const normClass = normalizeClassName(hero.className);
      const prog = applyLevelUpSkillProgression(
        {
          className: normClass,
          evolutionId: hero.evolutionId,
          level: prevLevel,
          skills: hero.skills,
          learnedClassSkillIds: hero.learnedClassSkillIds,
          recentlyAutoLearnedSkillIds: hero.recentlyAutoLearnedSkillIds,
          masterySkillIds: hero.masterySkillIds,
          unlockedSkillIds: hero.unlockedSkillIds,
          pendingRandomSkillOffers: hero.pendingRandomSkillOffers,
        },
        prevLevel,
        level
      );
      if (prog.newOffersRolledCount > 0) {
        anyRandomOfferRolled = true;
      }

      const computed = recalculateHeroStats(
        normClass,
        level,
        hero.allocatedStats,
        hero.eventBonuses,
        hero.evolutionId,
        hero.equipment,
        heroArtifact
      );

      // Heal 15% of new maxHp per level gained (for alive heroes)
      const levelHeal =
        lichHp > 0 ? Math.round(computed.maxHp * 0.15) * levelsGained : 0;
      const nextHp =
        lichHp > 0 ? Math.min(computed.maxHp, lichHp + levelHeal) : lichHp;
      const nextMana = Math.min(
        computed.maxMana,
        lichMana + Math.max(0, computed.maxMana - hero.maxMana)
      );

      const kit = getKitSkillsForHero({
        className: normClass,
        evolutionId: hero.evolutionId,
      });
      const autoLearnedNames = prog.newlyAutoLearnedSkillIds
        .map((id) => kit.find((s) => s.id === id)?.name)
        .filter((n): n is string => Boolean(n));

      const nextMasteryIds = Array.from(
        new Set([...(hero.masterySkillIds ?? []), ...(hero.unlockedSkillIds ?? [])])
      );
      const nextSkills = buildSkillsForHero(
        normClass,
        nextMasteryIds,
        hero.upgradedSkillIds,
        hero.evolutionId,
        nextMasteryIds,
        prog.learnedClassSkillIds,
        level
      );

      // Golden light column 3D VFX + "LEVEL UP!" floating text above hero
      spawnVfx('heal_buff', hero.position, [hero.position], '#facc15');
      spawnDamagePopup(
        hero.position,
        `LEVEL UP! Nv.${level}`,
        'xp',
        hero.hudHeight + 0.3
      );
      levelLogs.push(
        makeLog(
          `${hero.name} subiu para o Nível ${level}! (+${levelsGained * 3} pts de status${
            autoLearnedNames.length > 0
              ? ` • Aprendeu automaticamente: ${autoLearnedNames.join(', ')}`
              : ''
          }${
            prog.newOffersRolledCount > 0
              ? ' • Nova oferta de Habilidade Aleatória disponível!'
              : ''
          })`,
          'reward'
        )
      );

      return {
        ...hero,
        level,
        xp,
        xpToNext,
        unspentStatPoints,
        learnedClassSkillIds: prog.learnedClassSkillIds,
        recentlyAutoLearnedSkillIds: prog.recentlyAutoLearnedSkillIds,
        pendingRandomSkillOffers: prog.pendingRandomSkillOffers,
        pendingSkillMilestones: [],
        skills: nextSkills,
        title: `${hero.evolutionName ?? hero.className} Nv.${level}`,
        hp: nextHp,
        maxHp: computed.maxHp,
        mana: nextMana,
        maxMana: computed.maxMana,
        atk: computed.atk,
        mag: computed.mag,
        def: computed.def,
        res: computed.res,
        spd: computed.spd,
        crit: computed.crit,
      };
    });

    if (levelLogs.length > 0) {
      sound.playLevelUp();
    }

    set((s) => ({
      run:
        s.run &&
        (soloMaterialsToAdd.length > 0 || soloExclusiveToAdd.length > 0)
          ? {
              ...s.run,
              materialsJson: mergeMaterialStacks(
                s.run.materialsJson ?? [],
                soloMaterialsToAdd
              ),
              equipmentBagJson: [
                ...(s.run.equipmentBagJson ?? []),
                ...soloExclusiveToAdd,
              ],
            }
          : s.run,
      enemies: s.enemies.map((e) =>
        slainIds.has(e.id)
          ? {
              ...e,
              xpAwarded: true,
              goldReward: goldBoostedByEnemyId.get(e.id) ?? e.goldReward,
            }
          : e
      ),
      allies: updatedAllies,
      combatLog: [...s.combatLog, ...levelLogs].slice(-30),
    }));

    const syncedAfterXp = syncRunFromAllies();
    if (anyRandomOfferRolled && syncedAfterXp && !getMpBridge().isMultiplayer()) {
      void persistRun(syncedAfterXp, 'Oferta de habilidade salva');
    }
  }

  /**
   * Handles incoming damage on a hero with:
   * - Juramento do Guardião (50% damage redirected to alive Cavaleiro!)
   * - Shield absorption
   * - Contra-ataque (returns 60% damage to attacker!)
   */
  function applyEnemyHitToHero(
    target: BattleCombatant,
    dmg: number,
    isCrit: boolean,
    attacker: BattleCombatant,
    extraSuffix = ''
  ) {
    const now = performance.now();

    // Dragoon airborne ('no_ar'): untargetable & immune until landing!
    if (target.statuses.some((s) => s.type === 'no_ar')) {
      spawnDamagePopup(
        target.position,
        'NO AR!',
        'status',
        target.hudHeight * 0.9
      );
      return;
    }

    // Cegueira on attacker: 35% chance to miss with "ERROU!"
    if (
      attacker.statuses.some((s) => s.type === 'cegueira') &&
      Math.random() < 0.35
    ) {
      spawnDamagePopup(
        target.position,
        'ERROU!',
        'status',
        target.hudHeight * 0.9
      );
      set((s) => ({
        combatLog: [
          ...s.combatLog,
          makeLog(`${attacker.name} estava cego e ERROU o golpe em ${target.name}!`, 'info'),
        ].slice(-30),
      }));
      return;
    }

    // Dodge sources: Corsário (10%) + Sandálias da Miragem (+12% esquiva!)
    const heroPassives = getHeroEquipmentPassives(target.equipment);
    const mirageDodge = heroPassives.has('sandalias_miragem_esquiva') ? 0.12 : 0;
    const corsairDodge =
      target.evolutionPassiveId === 'corsario_fortuna' ? 0.1 : 0;
    const totalHeroDodge = mirageDodge + corsairDodge;
    if (totalHeroDodge > 0 && Math.random() < totalHeroDodge) {
      spawnDamagePopup(
        target.position,
        'ESQUIVOU!',
        'shield',
        target.hudHeight * 0.9
      );
      set((s) => ({
        combatLog: [
          ...s.combatLog,
          makeLog(
            `${target.name} esquivou do golpe${
              mirageDodge > 0 ? ' (Sandálias da Miragem)' : ' (Corsário)'
            }!`,
            'hero'
          ),
        ].slice(-30),
      }));
      return;
    }

    // Trovador Sombrio passive: enemies afflicted by Trovador's debuffs deal -12% damage!
    const darkBardIds = new Set(
      get()
        .allies.filter(
          (a) =>
            a.hp > 0 && a.evolutionPassiveId === 'trovador_sombrio_desespero'
        )
        .map((a) => a.id)
    );
    let adjustedDmg = dmg;
    if (
      darkBardIds.size > 0 &&
      attacker.statuses.some(
        (s) =>
          NEGATIVE_STATUSES.includes(s.type) &&
          s.sourceId &&
          darkBardIds.has(s.sourceId)
      )
    ) {
      adjustedDmg = Math.max(3, Math.round(adjustedDmg * 0.88));
    }
    // Falange Real passive: -15% incoming damage taken!
    if (target.evolutionPassiveId === 'falange_real_muralha') {
      adjustedDmg = Math.max(3, Math.round(adjustedDmg * 0.85));
    }

    const guardianStatus = target.statuses.find((s) => s.type === 'guardiao');
    const guardianHero =
      guardianStatus?.sourceId && guardianStatus.sourceId !== target.id
        ? findCombatant(guardianStatus.sourceId)
        : undefined;

    let dmgToTarget = adjustedDmg;
    let dmgToGuardian = 0;

    if (guardianHero && guardianHero.hp > 0) {
      dmgToGuardian = Math.floor(adjustedDmg * 0.5);
      dmgToTarget = adjustedDmg - dmgToGuardian;
    }

    // 1. Apply damage to primary target (with Senhor da Fúria 1x lethal survival, Cavaleiro Negro stacks & Colosso de Ferro shield bank!)
    const resT = applyShieldAndHpDamage(target, dmgToTarget);
    let finalTargetHp = resT.nextHp;
    let survivedLethal = false;
    if (
      finalTargetHp <= 0 &&
      target.evolutionPassiveId === 'senhor_furia_imortal' &&
      !target.immortalUsedThisCombat
    ) {
      finalTargetHp = 1;
      survivedLethal = true;
    }

    updateCombatant(target.id, (c) => {
      let nextStatuses =
        resT.nextShield <= 0 ? removeStatus(c.statuses, 'escudo') : c.statuses;
      if (survivedLethal) {
        nextStatuses = addOrRefreshStatus(nextStatuses, 'zelo', 2);
      }
      return {
        ...c,
        hp: finalTargetHp,
        shield: resT.nextShield,
        statuses: nextStatuses,
        lastHitAt: now,
        tookDamageSinceLastTurn: true,
        immortalUsedThisCombat: survivedLethal ? true : c.immortalUsedThisCombat,
        darkKnightStacks:
          c.evolutionPassiveId === 'cavaleiro_negro_ira' && dmgToTarget > 0
            ? Math.min(5, (c.darkKnightStacks ?? 0) + 1)
            : c.darkKnightStacks,
        pendingIronColossusShield:
          c.evolutionPassiveId === 'colosso_ferro_armadura' && dmgToTarget > 0
            ? (c.pendingIronColossusShield ?? 0) +
              Math.round(dmgToTarget * 0.35)
            : c.pendingIronColossusShield,
      };
    });

    const popT = formatHitPopup(dmgToTarget, resT.absorbed, resT.hpLost, isCrit);
    spawnDamagePopup(
      target.position,
      survivedLethal
        ? 'IMORTAL! 1 HP (+ATK)'
        : extraSuffix
        ? `${popT.text} ${extraSuffix}`
        : popT.text,
      survivedLethal ? 'crit' : popT.kind,
      target.hudHeight * 0.82
    );
    if (survivedLethal) {
      set((s) => ({
        combatLog: [
          ...s.combatLog,
          makeLog(
            `IMORTAL! ${target.name} resistiu ao golpe letal com 1 HP e entrou em Fúria (+ATK por 2t)!`,
            'hero'
          ),
        ].slice(-30),
      }));
    }

    // 2. Apply 50% redirected damage to Guardian Cavaleiro
    if (guardianHero && dmgToGuardian > 0) {
      const resG = applyShieldAndHpDamage(guardianHero, dmgToGuardian);
      updateCombatant(guardianHero.id, (c) => ({
        ...c,
        hp: resG.nextHp,
        shield: resG.nextShield,
        statuses:
          resG.nextShield <= 0
            ? removeStatus(c.statuses, 'escudo')
            : c.statuses,
        lastHitAt: now,
        tookDamageSinceLastTurn: true,
        darkKnightStacks:
          c.evolutionPassiveId === 'cavaleiro_negro_ira'
            ? Math.min(5, (c.darkKnightStacks ?? 0) + 1)
            : c.darkKnightStacks,
      }));
      spawnDamagePopup(
        guardianHero.position,
        `-${dmgToGuardian} (Guardião)`,
        'shield',
        guardianHero.hudHeight * 0.85
      );

      // Guardian can also counter-attack if Contra-ataque is active!
      if (
        resG.nextHp > 0 &&
        guardianHero.statuses.some((s) => s.type === 'contra_ataque')
      ) {
        triggerCounterAttack(guardianHero, attacker, dmgToGuardian);
      }
    }

    // 3. Primary target Contra-ataque (supports 60% reflect OR Lanceiro/Falange Real ATK-scaled counter!)
    if (
      finalTargetHp > 0 &&
      target.statuses.some((s) => s.type === 'contra_ataque')
    ) {
      triggerCounterAttack(target, attacker, dmgToTarget);
    }

    // 4. Reflect damage: Owner's Relic Capa de Espinhos (10%) + Elmo do Geodo Vivo (12% reflect!)
    const relicThornsPct = getArtifactStatBonuses(
      resolveHeroActiveArtifact(target, get().run?.relicsJson)
    ).thornsReflectPct;
    const geodeHelmReflectPct = heroPassives.has('elmo_geodo_reflete') ? 0.12 : 0;
    const thornsPct = relicThornsPct + geodeHelmReflectPct;
    if (thornsPct > 0 && adjustedDmg > 0) {
      const liveAttacker = findCombatant(attacker.id);
      if (liveAttacker && liveAttacker.hp > 0) {
        const thornsDmg = Math.max(2, Math.round(adjustedDmg * thornsPct));
        const resTh = applyShieldAndHpDamage(liveAttacker, thornsDmg);
        updateCombatant(liveAttacker.id, (c) => ({
          ...c,
          hp: resTh.nextHp,
          shield: resTh.nextShield,
          statuses:
            resTh.nextShield <= 0
              ? removeStatus(c.statuses, 'escudo')
              : c.statuses,
          lastHitAt: performance.now(),
        }));
        spawnDamagePopup(
          liveAttacker.position,
          geodeHelmReflectPct > 0 && relicThornsPct === 0
            ? `Geodo -${thornsDmg}`
            : `Espinhos -${thornsDmg}`,
          'status',
          liveAttacker.hudHeight * 0.92
        );
        awardXpForNewlySlainEnemies(target.id);
      }
    }
  }

  function triggerCounterAttack(
    defender: BattleCombatant,
    attacker: BattleCombatant,
    receivedDmg: number
  ) {
    const liveAttacker = findCombatant(attacker.id);
    if (!liveAttacker || liveAttacker.hp <= 0) return;

    const counterStatus = defender.statuses.find(
      (s) => s.type === 'contra_ataque'
    );
    const ignoreDefPct =
      defender.evolutionPassiveId === 'falange_real_muralha' ? 0.25 : 0;

    let counterDmg: number;
    if (counterStatus?.counterAtkMult) {
      const atkPow = getEffectiveAttackerPower(defender, false);
      counterDmg = calculateDamage(
        atkPow,
        counterStatus.counterAtkMult,
        false,
        liveAttacker,
        false,
        {
          ignoreDefPct,
          attacker: defender,
          allAllies: get().allies,
        }
      );
    } else {
      const baseReflect = Math.max(3, Math.round(receivedDmg * 0.6));
      counterDmg =
        ignoreDefPct > 0 ? Math.round(baseReflect * 1.2) : baseReflect;
    }

    const resA = applyShieldAndHpDamage(liveAttacker, counterDmg);
    updateCombatant(liveAttacker.id, (c) => ({
      ...c,
      hp: resA.nextHp,
      shield: resA.nextShield,
      statuses:
        resA.nextShield <= 0 ? removeStatus(c.statuses, 'escudo') : c.statuses,
      lastHitAt: performance.now(),
    }));
    spawnVfx('melee_slash', defender.position, [liveAttacker.position], '#38bdf8');
    spawnDamagePopup(
      liveAttacker.position,
      `Contra -${counterDmg}`,
      'shield',
      liveAttacker.hudHeight * 0.9
    );
    set((s) => ({
      combatLog: [
        ...s.combatLog,
        makeLog(
          `${defender.name} contra-atacou ${liveAttacker.name} devolvendo ${counterDmg} de dano!`,
          'hero'
        ),
      ].slice(-30),
    }));
    awardXpForNewlySlainEnemies(defender.id);
  }

  let toastTimer: number | null = null;
  function showSaveToast(message = 'Progresso salvo') {
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
    }
    set({ saveToastMessage: message });
    toastTimer = window.setTimeout(() => {
      set({ saveToastMessage: null });
      toastTimer = null;
    }, 2400);
  }

  async function persistRun(run: RunDTO, toastLabel = 'Progresso salvo') {
    set({ syncState: 'saving' });
    try {
      const { run: savedRun } = await api.updateRun(run.id, {
        currentAct: run.currentAct,
        currentBiome: run.currentBiome,
        campaignRoute: run.campaignRoute ?? null,
        victoryBossId: run.victoryBossId ?? null,
        biome: run.biome,
        currentStage: run.currentStage,
        maxStages: run.maxStages,
        status: run.status,
        level: run.level,
        xp: run.xp,
        xpToNext: run.xpToNext,
        hp: run.hp,
        maxHp: run.maxHp,
        mana: run.mana,
        maxMana: run.maxMana,
        gold: run.gold,
        turnsTaken: run.turnsTaken,
        statsJson: {
          ...run.statsJson,
          turns: run.turnsTaken,
        },
        inventoryJson: run.inventoryJson,
        storyFlagsJson: run.storyFlagsJson,
        visitedEventsJson: run.visitedEventsJson,
        mapStateJson: run.mapStateJson,
        nextCombatModifiersJson: run.nextCombatModifiersJson,
        relicsJson: run.relicsJson,
        materialsJson: run.materialsJson ?? [],
        equipmentBagJson: run.equipmentBagJson ?? [],
      });
      set({ run: savedRun, syncState: 'saved' });
      useAuthStore.getState().setActiveRunSummary(
        savedRun.status === 'active'
          ? {
              id: savedRun.id,
              currentAct: savedRun.currentAct ?? 1,
              biome: savedRun.biome,
              currentStage: savedRun.currentStage,
              maxStages: savedRun.maxStages,
              className: savedRun.className,
              level: savedRun.level,
              gold: savedRun.gold,
              updatedAt: savedRun.updatedAt,
            }
          : null
      );
      showSaveToast(toastLabel);
      return savedRun;
    } catch (err) {
      set({
        syncState: 'error',
        errorMessage:
          err instanceof Error ? err.message : 'Falha ao sincronizar com NeonDB',
      });
      return run;
    }
  }

  function markNodeCompletedInMap(
    map: MapState | null,
    nodeId?: string
  ): MapState | null {
    if (!map) return null;
    const targetId = nodeId ?? map.currentNodeId;
    const completed = Array.from(
      new Set([...(map.completedNodeIds ?? []), targetId])
    );
    const visited = Array.from(
      new Set([...(map.visitedNodeIds ?? []), targetId])
    );
    return {
      ...map,
      visitedNodeIds: visited,
      completedNodeIds: completed,
    };
  }

  function startBattleEncounter(
    run: RunDTO,
    username?: string,
    introMsg?: string,
    nodeTypeOverride?: MapNodeType,
    nodeRowOverride?: number,
    nodeDifficultyOverride?: MapNodeDifficulty,
    unlockEventOverride?: ClassUnlockEventDefinition | null,
    specialCombatOverride?: EventSpecialCombatSpec | null
  ) {
    const act = run.currentAct ?? 1;
    const map = run.mapStateJson;
    const currentNode = map?.nodes.find((n) => n.id === map.currentNodeId);
    const resolvedType: MapNodeType = unlockEventOverride
      ? 'elite'
      : specialCombatOverride
      ? specialCombatOverride.difficulty === 'elite'
        ? 'elite'
        : 'combat'
      : nodeTypeOverride ??
        (currentNode?.type === 'elite' || currentNode?.type === 'boss'
          ? currentNode.type
          : 'combat');
    const resolvedRow =
      nodeRowOverride ?? currentNode?.row ?? Math.max(1, run.currentStage - 1);
    const resolvedDifficulty: MapNodeDifficulty = unlockEventOverride
      ? 'elite'
      : specialCombatOverride
      ? specialCombatOverride.difficulty
      : nodeDifficultyOverride ??
        inferNodeDifficulty({
          type: resolvedType,
          row: resolvedRow,
          difficulty: currentNode?.difficulty,
        }) ??
        'easy';

    let allies = buildAlliesFromRun(run, username);
    const activeBiomeId = resolveBiomeId(
      run.currentBiome ?? run.mapStateJson?.biomeId ?? run.mapStateJson?.areaId ?? run.biome,
      act
    );
    const isCoopBattle = getMpBridge().isMultiplayer();
    let enemies = unlockEventOverride
      ? spawnUnlockEventEnemies(unlockEventOverride, act, resolvedRow)
      : specialCombatOverride
      ? spawnSpecialCombatEnemies(specialCombatOverride, act, resolvedRow)
      : spawnEnemiesForNode(
          act,
          resolvedRow,
          resolvedType,
          resolvedDifficulty,
          activeBiomeId,
          allies.length,
          isCoopBattle,
          currentNode?.encounterEnemyIds
        );

    // Apply per-hero Turn 1 utility artifact effects (Shield on Turn 1).
    // Note: stat bonuses (+HP/+Mana/+ATK/+MAG/+DEF/+RES/+SPD/+CRIT) are already computed
    // deterministically in recalculateHeroStats per hero owner (ZERO double-counting or leakage!).
    allies = allies.map((a) => {
      const art = getArtifactStatBonuses(
        resolveHeroActiveArtifact(a, run.relicsJson)
      );
      const startShield =
        art.startShieldFlat +
        (art.startShieldPct ? Math.round(a.maxHp * art.startShieldPct) : 0);
      if (startShield <= 0) return a;
      return {
        ...a,
        shield: a.shield + startShield,
        statuses: addOrRefreshStatus(a.statuses, 'escudo', 3),
      };
    });

    // Apply Exclusive Equipment start-of-combat passives:
    // - Botas do Passo Fantasma (+12 Shield!)
    // - Sandálias da Miragem (+1 Mana on turn 1!)
    allies = allies.map((a) => {
      const passives = getHeroEquipmentPassives(a.equipment);
      let next = { ...a, firstUltCdReduced: false };
      if (passives.has('botas_escudo_inicial')) {
        next = {
          ...next,
          shield: next.shield + 12,
          statuses: addOrRefreshStatus(next.statuses, 'escudo', 3),
        };
      }
      if (passives.has('sandalias_miragem_esquiva')) {
        next = {
          ...next,
          mana: Math.min(next.maxMana, next.mana + 1),
        };
      }
      return next;
    });

    const flags = run.storyFlagsJson ?? {};
    const pendingMods: NextCombatModifiers = run.nextCombatModifiersJson ?? {};
    let modifier =
      (pendingMods.combatModifier as NextCombatModifier | undefined) ??
      (flags.next_combat_modifier as NextCombatModifier | undefined) ??
      null;
    const startCurse =
      pendingMods.startCurse ??
      (flags.next_combat_curse as 'hex' | 'veneno' | undefined);

    const modLogs: CombatLogEntry[] = [];
    const bossNotes: string[] = [];

    // Apply Campfire / Event pending combat modifiers
    if (pendingMods.partyDamageBonusPct && pendingMods.partyDamageBonusPct > 0) {
      const pct = pendingMods.partyDamageBonusPct;
      allies = allies.map((a) => ({
        ...a,
        atk: Math.round(a.atk * (1 + pct)),
        mag: Math.round(a.mag * (1 + pct)),
      }));
      modLogs.push(
        makeLog(
          pendingMods.sourceNote ??
            `Fogueira: +${Math.round(pct * 100)}% ATK/MAG neste combate!`,
          'reward'
        )
      );
    }

    if (pendingMods.partyStartShieldPct && pendingMods.partyStartShieldPct > 0) {
      const pct = pendingMods.partyStartShieldPct;
      allies = allies.map((a) => ({
        ...a,
        shield: a.shield + Math.round(a.maxHp * pct),
        statuses: addOrRefreshStatus(a.statuses, 'escudo', 3),
      }));
      modLogs.push(
        makeLog(
          pendingMods.sourceNote ??
            `Fogueira: Equipe inicia com Escudo de ${Math.round(pct * 100)}% HP!`,
          'reward'
        )
      );
    }

    if (pendingMods.enemiesWeakenedPct && pendingMods.enemiesWeakenedPct > 0) {
      const pct = pendingMods.enemiesWeakenedPct;
      enemies = enemies.map((e) => ({
        ...e,
        hp: Math.max(1, Math.round(e.maxHp * (1 - pct))),
        statuses: addOrRefreshStatus(e.statuses, 'hex', 2),
      }));
      modLogs.push(
        makeLog(
          `Inimigos enfraquecidos (-${Math.round(pct * 100)}% HP e Hex).`,
          'reward'
        )
      );
    }

    // Apply Branching Event customModifier (enemyHpMult, enemyAtkMult, playerAtkMult, playerDefMult, rewardMult)
    if (pendingMods.customModifier) {
      const cm = pendingMods.customModifier;
      if (cm.enemyHpMult && cm.enemyHpMult !== 1) {
        enemies = enemies.map((e) => {
          const nextMax = Math.max(10, Math.round(e.maxHp * cm.enemyHpMult!));
          return { ...e, maxHp: nextMax, hp: nextMax };
        });
      }
      if (cm.enemyAtkMult && cm.enemyAtkMult !== 1) {
        enemies = enemies.map((e) => ({
          ...e,
          atk: Math.max(4, Math.round(e.atk * cm.enemyAtkMult!)),
          mag: Math.max(4, Math.round(e.mag * cm.enemyAtkMult!)),
        }));
      }
      if (cm.playerAtkMult && cm.playerAtkMult !== 1) {
        allies = allies.map((a) => ({
          ...a,
          atk: Math.round(a.atk * cm.playerAtkMult!),
          mag: Math.round(a.mag * cm.playerAtkMult!),
        }));
      }
      if (cm.playerDefMult && cm.playerDefMult !== 1) {
        allies = allies.map((a) => ({
          ...a,
          def: Math.round(a.def * cm.playerDefMult!),
          res: Math.round(a.res * cm.playerDefMult!),
        }));
      }
      if (cm.rewardMult && cm.rewardMult !== 1) {
        enemies = enemies.map((e) => ({
          ...e,
          xpReward: Math.round(e.xpReward * cm.rewardMult!),
          goldReward: Math.round(e.goldReward * cm.rewardMult!),
        }));
      }
      modLogs.push(makeLog(`Modificador de Evento: ${cm.label}`, 'event'));
    }

    if (resolvedType === 'boss') {
      if (flags.fada_salva === true || flags.bencao_chefe_final === true) {
        allies = allies.map((a) => ({
          ...a,
          shield: a.shield + Math.round(a.maxHp * 0.25),
          statuses: addOrRefreshStatus(a.statuses, 'escudo', 3),
        }));
        enemies = enemies.map((e) =>
          e.isBoss
            ? {
                ...e,
                hp: Math.round(e.maxHp * 0.88),
                statuses: addOrRefreshStatus(e.statuses, 'hex', 2),
              }
            : e
        );
        bossNotes.push(
          'Fada Salva: Chefe inicia sob Hex (-12% HP) + Escudo na equipe'
        );
      }
      if (flags.altar_profanado === true) {
        enemies = enemies.map((e) =>
          e.isBoss
            ? {
                ...e,
                atk: Math.round(e.atk * 1.12),
                mag: Math.round(e.mag * 1.12),
                goldReward: e.goldReward + 120,
              }
            : e
        );
        bossNotes.push('Altar Profanado: Chefe desperta com +12% ATK/MAG');
      }
      if (flags.altar_purificado === true || flags.abencoado_pela_lua === true) {
        allies = allies.map((a) => ({
          ...a,
          mana: a.maxMana,
          hp: Math.min(a.maxHp, a.hp + 15),
        }));
        bossNotes.push('Luz Purificada: Mana restaurada e +15 HP na abertura');
      }
    }

    if (modifier === 'emboscada') {
      enemies = enemies.map((e) => ({
        ...e,
        spd: e.spd + 4,
        atk: Math.round(e.atk * 1.15),
        mag: Math.round(e.mag * 1.15),
      }));
      modLogs.push(
        makeLog('Modificador: Emboscada! Inimigos mais rápidos e agressivos.', 'enemy')
      );
    } else if (modifier === 'inimigos_enfraquecidos') {
      enemies = enemies.map((e) => ({
        ...e,
        hp: Math.max(1, Math.round(e.maxHp * 0.8)),
        statuses: addOrRefreshStatus(e.statuses, 'hex', 2),
      }));
      modLogs.push(
        makeLog('Modificador: Inimigos Enfraquecidos (-20% HP e Hex).', 'reward')
      );
    } else if (modifier === 'elite_recompensa_dobrada') {
      enemies = enemies.map((e) => {
        const eliteHp = Math.round(e.maxHp * 1.25);
        return {
          ...e,
          hp: eliteHp,
          maxHp: eliteHp,
          atk: Math.round(e.atk * 1.15),
          mag: Math.round(e.mag * 1.15),
          xpReward: e.xpReward * 2,
          goldReward: e.goldReward * 2,
        };
      });
      modLogs.push(
        makeLog('Modificador: Combate Elite! Recompensas de XP e Ouro DOBRADAS!', 'event')
      );
    } else if (modifier === 'bencao_escudo') {
      allies = allies.map((a) => ({
        ...a,
        shield: a.shield + Math.round(a.maxHp * 0.25),
        statuses: addOrRefreshStatus(a.statuses, 'escudo', 3),
      }));
      modLogs.push(
        makeLog('Modificador: Guarda da Clareira! Equipe inicia com Escudo.', 'reward')
      );
    }

    if (startCurse) {
      allies = allies.map((a) =>
        a.id === 'ally-main'
          ? { ...a, statuses: addOrRefreshStatus(a.statuses, startCurse, 2) }
          : a
      );
    }

    const order = computeInitiativeOrder(allies, enemies);
    const firstId = order[0] ?? null;

    set((s) => ({
      screen: 'combat',
      screenPhase: 'battle',
      activeNodeType: resolvedType,
      activeNodeDifficulty: resolvedDifficulty,
      activeUnlockClassId: unlockEventOverride?.unlockClassId ?? null,
      activeUnlockEventId: unlockEventOverride?.id ?? null,
      activeSpecialCombat: specialCombatOverride ?? null,
      currentEvent: null,
      currentBranchingEvent: null,
      activeEventState: null,
      currentUnlockEvent: null,
      currentEvolutionEvent: null,
      eliteBannerVisible: resolvedType === 'elite',
      allies,
      enemies,
      activeCombatModifier: modifier,
      bossPhase: 1,
      bossPhaseEvent: null,
      bossChargingWarning: null,
      bossStoryNotes: bossNotes,
      roundNumber: 1,
      initiativeOrder: order,
      currentTurnIndex: 0,
      activeCombatantId: firstId,
      phase: 'CHECK_OUTCOME',
      battleOutcome: 'NONE',
      pendingSkillId: null,
      pendingTargetTeam: null,
      itemsMenuOpen: false,
      progressionModalOpen: false,
      pendingEventAfterLevelUp: false,
      pendingPhaseAfterLevelUp: null,
      selectedTargetId: enemies[0]?.id ?? null,
      hoveredTargetId: null,
      activeVfx: [],
      damagePopups: [],
      cameraShake: null,
      isBusy: false,
      combatLog: [
        ...s.combatLog,
        ...(introMsg ? [makeLog(introMsg, 'info')] : []),
        ...modLogs,
        makeLog(
          `Turno 1 — Ordem de iniciativa definida (${order.length} combatentes).`,
          'info'
        ),
      ].slice(-30),
    }));

    if (resolvedType === 'elite') {
      window.setTimeout(() => {
        set({ eliteBannerVisible: false });
      }, 2800);
    }

    setTimeout(() => {
      void beginActiveCombatantTurn();
    }, 120);
  }

  async function beginActiveCombatantTurn() {
    const state = get();
    if (state.screen !== 'combat' || state.battleOutcome !== 'NONE') return;

    const actor = findCombatant(state.activeCombatantId);
    if (!actor || actor.hp <= 0) {
      await advanceToNextTurn();
      return;
    }

    if (actor.statuses.some((st) => st.type === 'foco')) {
      updateCombatant(actor.id, (c) => ({
        ...c,
        statuses: removeStatus(c.statuses, 'foco'),
      }));
    }

    // Colosso de Ferro passive: convert 35% of damage taken since last turn into Shield!
    if (
      actor.evolutionPassiveId === 'colosso_ferro_armadura' &&
      (actor.pendingIronColossusShield ?? 0) > 0
    ) {
      const gainedShield = actor.pendingIronColossusShield ?? 0;
      updateCombatant(actor.id, (c) => ({
        ...c,
        shield: c.shield + gainedShield,
        pendingIronColossusShield: 0,
        statuses: addOrRefreshStatus(c.statuses, 'escudo', 2),
      }));
      spawnDamagePopup(
        actor.position,
        `Titã +${gainedShield} Escudo`,
        'shield',
        actor.hudHeight * 0.88
      );
      await delay(240);
    }

    // Regeneração: 10% maxHp heal at start of turn (respecting Cura Reduzida)!
    const preRegen = findCombatant(actor.id);
    if (
      preRegen &&
      preRegen.hp > 0 &&
      preRegen.statuses.some((st) => st.type === 'regeneracao')
    ) {
      const rawRegen = Math.max(3, Math.round(preRegen.maxHp * 0.1));
      const { actualHeal } = applyIncomingHeal(preRegen, rawRegen);
      updateCombatant(preRegen.id, (c) => ({
        ...c,
        hp: Math.min(c.maxHp, c.hp + actualHeal),
      }));
      spawnDamagePopup(
        preRegen.position,
        `+${actualHeal} Regen`,
        'heal',
        preRegen.hudHeight * 0.8
      );
      syncRunFromAllies();
      await delay(260);
    }

    // Exclusive Equipment Passive: Raiz Viva do Guardião (+5% Max HP heal at start of hero's turn!)
    const preRootRegen = findCombatant(actor.id);
    if (
      preRootRegen &&
      preRootRegen.team === 'ally' &&
      preRootRegen.hp > 0 &&
      preRootRegen.hp < preRootRegen.maxHp &&
      getHeroEquipmentPassives(preRootRegen.equipment).has('raiz_viva_regen')
    ) {
      const rootHealRaw = Math.max(2, Math.round(preRootRegen.maxHp * 0.05));
      const { actualHeal } = applyIncomingHeal(preRootRegen, rootHealRaw);
      if (actualHeal > 0) {
        updateCombatant(preRootRegen.id, (c) => ({
          ...c,
          hp: Math.min(c.maxHp, c.hp + actualHeal),
        }));
        spawnDamagePopup(
          preRootRegen.position,
          `+${actualHeal} Seiva`,
          'heal',
          preRootRegen.hudHeight * 0.86
        );
        syncRunFromAllies();
        await delay(220);
      }
    }

    // DoTs at start of turn: Veneno (8%), Sangramento (7%), Queimadura (6% x stacks), Deterioração (6%), Armadilha (6%)
    // Mestre das Pragas passive boosts all enemy DoTs by +30%!
    const hasPlagueMaster = get().allies.some(
      (a) => a.hp > 0 && a.evolutionPassiveId === 'mestre_pragas_virulencia'
    );
    const dotDefs: Array<{ type: StatusEffectType; pct: number }> = [
      { type: 'veneno', pct: 0.08 },
      { type: 'sangramento', pct: 0.07 },
      { type: 'queimadura', pct: 0.06 },
      { type: 'deterioracao', pct: 0.06 },
      { type: 'armadilha', pct: 0.06 },
    ];

    for (const { type: dotType, pct } of dotDefs) {
      const fresh = findCombatant(actor.id);
      if (!fresh || fresh.hp <= 0) break;
      const stEntry = fresh.statuses.find((st) => st.type === dotType);
      if (stEntry) {
        const stacks = Math.max(1, stEntry.stacks ?? 1);
        const effectivePct = stEntry.dotPct ?? pct;
        const plagueMult =
          fresh.team === 'enemy' && hasPlagueMaster ? 1.3 : 1.0;
        // Esfinge do Sol Phase 2 passive: +15% Queimadura damage on heroes!
        const sphinxBurnBoost =
          fresh.team === 'ally' &&
          dotType === 'queimadura' &&
          get().enemies.some(
            (e) => e.hp > 0 && (e.burnDamageBonusPct ?? 0) > 0
          )
            ? 1.15
            : 1.0;
        // Exclusive Equipment Passive: Calça das Cinzas Eternas (-25% DoT damage taken!)
        const ashDotMult =
          fresh.team === 'ally' &&
          getHeroEquipmentPassives(fresh.equipment).has('calca_resiste_dot')
            ? 0.75
            : 1.0;
        const dotDmg = Math.max(
          2,
          Math.round(
            fresh.maxHp *
              effectivePct *
              stacks *
              plagueMult *
              sphinxBurnBoost *
              ashDotMult
          )
        );
        const { nextHp, nextShield } = applyShieldAndHpDamage(fresh, dotDmg);
        const now = performance.now();
        updateCombatant(fresh.id, (c) => ({
          ...c,
          hp: nextHp,
          shield: nextShield,
          statuses: nextShield <= 0 ? removeStatus(c.statuses, 'escudo') : c.statuses,
          lastHitAt: now,
          tookDamageSinceLastTurn: true,
        }));
        sound.playHit(false);
        spawnDamagePopup(
          fresh.position,
          `-${dotDmg} ${STATUS_LABELS[dotType]}${stacks > 1 ? ` x${stacks}` : ''}`,
          'status',
          fresh.hudHeight * 0.78
        );
        set((s) => ({
          combatLog: [
            ...s.combatLog,
            makeLog(
              `${fresh.name} sofreu ${dotDmg} de dano por ${STATUS_LABELS[dotType]}${
                stacks > 1 ? ` (x${stacks})` : ''
              }.`,
              fresh.team === 'enemy' ? 'hero' : 'enemy'
            ),
          ].slice(-30),
        }));
        if (fresh.team === 'enemy' && nextHp > 0 && fresh.isBoss) {
          triggerBossPhase2IfNeeded(fresh.id);
        }
        awardXpForNewlySlainEnemies(stEntry.sourceId ?? fresh.lastAttackerHeroId ?? undefined);
        syncRunFromAllies();
        await delay(320);

        if (nextHp <= 0) {
          await checkOutcomeAndContinue();
          return;
        }
      }
    }

    // Check if actor was Stunned (e.g., Wyrm Carapaça de Geodo broken within 2t!)
    const preTickActor = findCombatant(actor.id);
    const wasStunned = Boolean(
      preTickActor?.statuses.some((s) => s.type === 'atordoado')
    );
    const hadExplosiveShield = Boolean(
      preTickActor?.explosiveShieldActive && (preTickActor?.shield ?? 0) > 0
    );

    updateCombatant(actor.id, (c) => {
      const ticked = tickActorStatuses(c.statuses, c.shield);
      const nextGeodeTurns =
        (c.geodeShieldTurnsLeft ?? 0) > 0
          ? (c.geodeShieldTurnsLeft ?? 1) - 1
          : 0;
      return {
        ...c,
        statuses: ticked.statuses,
        shield: ticked.shield,
        geodeShieldTurnsLeft: ticked.shield > 0 ? nextGeodeTurns : 0,
        lavaArmorActive: ticked.shield > 0 ? c.lavaArmorActive : false,
        explosiveShieldActive: ticked.shield > 0 ? c.explosiveShieldActive : false,
      };
    });

    const currentActor = findCombatant(actor.id);
    if (!currentActor || currentActor.hp <= 0) {
      await checkOutcomeAndContinue();
      return;
    }

    // Arauto do Vazio explosive shield: if it expired naturally with shield intact, detonate AoE!
    if (hadExplosiveShield && currentActor.shield <= 0 && currentActor.team === 'enemy') {
      const aliveH = get().allies.filter((a) => a.hp > 0);
      const magPow = getEffectiveAttackerPower(currentActor, true);
      spawnVfx(
        'magic_aoe',
        currentActor.position,
        aliveH.map((a) => a.position),
        '#d946ef'
      );
      sound.playMagic();
      for (const h of aliveH) {
        const liveH = findCombatant(h.id) ?? h;
        const expDmg = calculateDamage(magPow, 0.65, true, liveH, false);
        applyEnemyHitToHero(liveH, expDmg, false, currentActor, 'Manto!');
      }
      set((s) => ({
        combatLog: [
          ...s.combatLog,
          makeLog(
            `💥 Manto Explosivo de ${currentActor.name} detonou sobre toda a equipe!`,
            'enemy'
          ),
        ].slice(-30),
      }));
      await delay(320);
      if (get().allies.every((a) => a.hp <= 0)) {
        await checkOutcomeAndContinue();
        return;
      }
    }

    // Skip turn if Stunned!
    if (wasStunned) {
      spawnDamagePopup(
        currentActor.position,
        'ATORDOADO!',
        'status',
        currentActor.hudHeight * 0.9
      );
      set((s) => ({
        combatLog: [
          ...s.combatLog,
          makeLog(
            `⚡ ${currentActor.name} está Atordoado e perdeu o turno!`,
            currentActor.team === 'enemy' ? 'hero' : 'enemy'
          ),
        ].slice(-30),
      }));
      await delay(420);
      finalizeTurnCooldowns(currentActor.id);
      await checkOutcomeAndContinue();
      return;
    }

    // Hidra das Sombras low-HP regen: <40% HP regenerates 35 HP/t until hit by crit or Queimadura!
    if (currentActor.team === 'enemy') {
      const eDef = getEnemyDef(currentActor.enemyId);
      const regenRule = eDef?.mechanics?.lowHpRegenUntilCounter;
      if (
        regenRule &&
        !currentActor.regenSuppressed &&
        currentActor.hp > 0 &&
        currentActor.hp < currentActor.maxHp * regenRule.hpThresholdPct
      ) {
        const healedAmt = Math.min(
          currentActor.maxHp - currentActor.hp,
          regenRule.flatHeal
        );
        if (healedAmt > 0) {
          updateCombatant(currentActor.id, (c) => ({
            ...c,
            hp: Math.min(c.maxHp, c.hp + healedAmt),
          }));
          spawnDamagePopup(
            currentActor.position,
            `+${healedAmt} Regeneração!`,
            'heal',
            currentActor.hudHeight * 0.9
          );
          set((s) => ({
            combatLog: [
              ...s.combatLog,
              makeLog(
                `🐍 ${currentActor.name} regenerou +${healedAmt} HP (cause Crítico ou Queimadura para interromper!).`,
                'enemy'
              ),
            ].slice(-30),
          }));
          await delay(280);
        }
      }
    }

    // Dragoon Salto Dracônico: if airborne with a scheduled jump attack, land immediately and strike!
    if (currentActor.team === 'ally' && currentActor.pendingJumpAttack) {
      const jump = currentActor.pendingJumpAttack;
      updateCombatant(currentActor.id, (c) => ({
        ...c,
        pendingJumpAttack: null,
        statuses: removeStatus(c.statuses, 'no_ar'),
      }));

      const aliveEnemies = get().enemies.filter((e) => e.hp > 0);
      const jumpTarget =
        aliveEnemies.find((e) => e.id === jump.targetId) ?? aliveEnemies[0];

      if (jumpTarget) {
        set({ phase: 'EXECUTING_ANIMATION' });
        sound.playAttack();
        await playChoreographedAction({
          actor: currentActor,
          type: 'heavy_slam',
          targets: [jumpTarget.position],
          color: jump.skill.vfxColor,
          shakeOnImpact: 0.3,
          onImpact: () => {
            const pow = getEffectiveAttackerPower(currentActor, false);
            const isCrit = Math.random() < currentActor.crit + 0.2;
            const dmg = calculateDamage(
              pow,
              jump.skill.powerMultiplier,
              false,
              jumpTarget,
              isCrit,
              {
                ignoreDefPct: jump.skill.ignoreDefPct ?? 0.3,
                attacker: currentActor,
                allAllies: get().allies,
              }
            );
            const res = applyShieldAndHpDamage(jumpTarget, dmg);
            updateCombatant(jumpTarget.id, (c) => ({
              ...c,
              hp: res.nextHp,
              shield: res.nextShield,
              statuses:
                res.nextShield <= 0 ? removeStatus(c.statuses, 'escudo') : c.statuses,
              lastHitAt: performance.now(),
              tookDamageSinceLastTurn: true,
            }));
            // Dragoon passive: +20% CRIT for 2t after landing from a Jump!
            if (currentActor.evolutionPassiveId === 'dragoon_salto_letal') {
              updateCombatant(currentActor.id, (c) => ({
                ...c,
                statuses: addOrRefreshStatus(c.statuses, 'crit_up', 2),
              }));
            }
            const pop = formatHitPopup(dmg, res.absorbed, res.hpLost, isCrit);
            spawnDamagePopup(
              jumpTarget.position,
              `SALTO! ${pop.text}`,
              pop.kind,
              jumpTarget.hudHeight * 0.85
            );
            set((s) => ({
              combatLog: [
                ...s.combatLog,
                makeLog(
                  `${currentActor.name} aterrissou com ${jump.skill.name} em ${jumpTarget.name} (-${dmg}${
                    isCrit ? ' CRIT!' : ''
                  }) e ganhou +20% CRIT (2t)!`,
                  'hero'
                ),
              ].slice(-30),
            }));
            awardXpForNewlySlainEnemies();
            syncRunFromAllies();
          },
        });
        finalizeTurnCooldowns(currentActor.id);
        await checkOutcomeAndContinue();
        return;
      }
    }

    if (currentActor.team === 'ally') {
      const aliveEnemies = get().enemies.filter((e) => e.hp > 0);
      const currentTargetValid = aliveEnemies.some(
        (e) => e.id === get().selectedTargetId
      );
      set({
        phase: 'PLAYER_TURN',
        pendingSkillId: null,
        pendingTargetTeam: null,
        itemsMenuOpen: false,
        selectedTargetId: currentTargetValid
          ? get().selectedTargetId
          : aliveEnemies[0]?.id ?? null,
      });
    } else {
      set({
        phase: 'ENEMY_TURN',
        pendingSkillId: null,
        pendingTargetTeam: null,
        itemsMenuOpen: false,
      });

      const mp = getMpBridge();
      if (mp.isMultiplayer()) {
        // In Co-op Multiplayer, the single centralized Host AI driver in BattleHUD
        // schedules & executes enemy turns by unique `enemyTurnKey` (`round:turnIndex:actorId`),
        // preventing recursive lockouts across consecutive enemy turns!
        return;
      } else {
        await runEnemyAiTurn(currentActor);
      }
    }
  }

  async function checkOutcomeAndContinue() {
    const preState = get();
    // SAFETY GUARD: NEVER declare combat victory if enemies is empty or state is still hydrating!
    if (
      preState.screenPhase !== 'battle' ||
      !Array.isArray(preState.enemies) ||
      preState.enemies.length === 0
    ) {
      set({ isBusy: false });
      return;
    }

    set({
      phase: 'CHECK_OUTCOME',
      pendingSkillId: null,
      pendingTargetTeam: null,
      itemsMenuOpen: false,
    });

    // Ensure any slain enemy has already awarded XP
    awardXpForNewlySlainEnemies();
    syncRunFromAllies();

    const { allies, enemies, run } = get();
    const aliveEnemies = enemies.filter((e) => e.hp > 0);
    const aliveAllies = allies.filter((a) => a.hp > 0);

    if (aliveEnemies.length === 0) {
      set({ battleOutcome: 'VICTORY', bossChargingWarning: null });
      if (!run) return;

      const currentNodeType = get().activeNodeType ?? 'combat';
      const isBossBattle =
        currentNodeType === 'boss' || enemies.some((e) => e.isBoss);
      const isEliteBattle = currentNodeType === 'elite';

      // Elite victory bonus: +1 extra allocatable stat point for EVERY hero in the party!
      const alliesWithEliteBonus = isEliteBattle
        ? allies.map((a) => ({
            ...a,
            unspentStatPoints: a.unspentStatPoints + 1,
          }))
        : allies;

      const soloArtifactBonuses = getArtifactStatBonuses(
        getActiveArtifactFromList(run.relicsJson)
      );
      const baseGold = enemies.reduce((sum, e) => sum + e.goldReward, 0);
      const hasCorsarioSolo = allies.some(
        (a) => a.evolutionPassiveId === 'corsario_fortuna'
      );
      const totalGold = Math.round(
        baseGold *
          (1 +
            (!getMpBridge().isMultiplayer()
              ? soloArtifactBonuses.goldBonusPct + (hasCorsarioSolo ? 0.3 : 0)
              : 0))
      );
      const afterSustain = applyPostCombatSustain(run, alliesWithEliteBonus);

      // Relic drops from Elite or Boss battles (strictly capped at MAX_ARTIFACTS_PER_PLAYER = 1)
      const existingSoloArt = getActiveArtifactFromList(afterSustain.relicsJson);
      const nextRelics = existingSoloArt ? [existingSoloArt] : [];
      let droppedRelic: RelicDTO | null = null;
      if (
        !getMpBridge().isMultiplayer() &&
        (isEliteBattle || isBossBattle) &&
        nextRelics.length < MAX_ARTIFACTS_PER_PLAYER
      ) {
        droppedRelic = pickRandomRelic(
          nextRelics.map((r) => r.id),
          isBossBattle
        );
        if (droppedRelic) {
          nextRelics.push(droppedRelic);
        }
      }

      const cleanedFlags = { ...(afterSustain.storyFlagsJson ?? {}) };
      delete cleanedFlags.next_combat_modifier;
      delete cleanedFlags.next_combat_curse;

      const defeatedCount = enemies.filter((e) => e.hp <= 0).length;
      const prevDefeated = afterSustain.statsJson.monstersDefeated ?? 0;

      const completedMap = markNodeCompletedInMap(afterSustain.mapStateJson);

      let updatedRun: RunDTO = {
        ...afterSustain,
        gold: afterSustain.gold + totalGold,
        turnsTaken: afterSustain.turnsTaken + get().roundNumber,
        statsJson: {
          ...afterSustain.statsJson,
          turns: afterSustain.turnsTaken + get().roundNumber,
          monstersDefeated: prevDefeated + defeatedCount,
        },
        storyFlagsJson: cleanedFlags,
        mapStateJson: completedMap,
        nextCombatModifiersJson: {},
        relicsJson: nextRelics,
        status: 'active',
      };

      const updatedPartyAfterSustain = updatedRun.statsJson.party ?? [];
      const sustainedAllies = alliesWithEliteBonus.map((ally, idx) => {
        const pm = updatedPartyAfterSustain[idx];
        if (!pm) return ally;
        return {
          ...ally,
          hp: pm.hp,
          maxHp: pm.maxHp,
          mana: pm.mana,
          maxMana: pm.maxMana,
          shield: 0,
          statuses: [],
        };
      });

      const currentAct = updatedRun.currentAct ?? 1;
      const currentBiomeId = resolveBiomeId(
        updatedRun.currentBiome ??
          updatedRun.mapStateJson?.biomeId ??
          updatedRun.mapStateJson?.areaId ??
          updatedRun.biome,
        currentAct
      );
      const currentArea = getAreaConfig(currentAct, currentBiomeId);
      const nextChoices = getNextBiomeChoices(currentBiomeId);
      const isFinalBiome = isCampaignFinalBiome(currentBiomeId);
      const completedRoute = isFinalBiome
        ? getCampaignRouteForBiome(currentBiomeId)
        : updatedRun.campaignRoute ?? getCampaignRouteForBiome(currentBiomeId);
      const victoryBossId =
        isBossBattle && isFinalBiome ? BIOMES[currentBiomeId].bossId : null;
      const nextTransitionMode: AreaTransitionMode | null =
        isBossBattle && !isFinalBiome
          ? currentBiomeId === 'floresta'
            ? 'act2_branch_vote'
            : 'act3_advance'
          : null;
      const previewNextBiome = nextChoices[0] ?? currentBiomeId;
      const nextArea = getAreaConfig(
        Math.min(3, currentAct + 1),
        previewNextBiome
      );
      const battlesWonInArea = completedMap
        ? completedMap.nodes.filter(
            (n) =>
              completedMap.completedNodeIds.includes(n.id) &&
              (n.type === 'combat' || n.type === 'elite' || n.type === 'boss')
          ).length
        : 1;

      if (isBossBattle && isFinalBiome) {
        updatedRun = {
          ...updatedRun,
          status: 'victory',
          currentBiome: currentBiomeId,
          campaignRoute: completedRoute,
          victoryBossId,
          storyFlagsJson: {
            ...(updatedRun.storyFlagsJson ?? {}),
            ...(completedRoute ? { campaign_route: completedRoute } : {}),
            campaign_final_biome: currentBiomeId,
          },
        };
      }

      const areaSummary: AreaClearedSummary | null = isBossBattle
        ? {
            actCleared: currentAct,
            biomeId: currentBiomeId,
            areaName: currentArea.name,
            bossName: currentArea.boss.name,
            battlesWonInArea,
            goldEarned: totalGold,
            relicEarned: droppedRelic,
            nextAct: currentAct + 1,
            nextAreaName: nextArea.name,
            nextAreaSubtitle: nextArea.subtitle,
            nextIsInfinite: false,
            nextBiomeChoices: nextChoices,
            isCampaignFinal: isFinalBiome,
            completedRoute,
            transitionMode: nextTransitionMode,
          }
        : null;

      sound.playVictory();
      const mp = getMpBridge();
      const isCoop = mp.isMultiplayer();

      set((s) => ({
        run: updatedRun,
        allies: sustainedAllies,
        activeCombatModifier: null,
        lastEliteRelicDrop: isEliteBattle ? droppedRelic : null,
        lastAreaRewards: areaSummary ?? s.lastAreaRewards,
        transitionMode: nextTransitionMode,
        combatLog: [
          ...s.combatLog,
          makeLog(
            `Vitória${isEliteBattle ? ' ELITE' : ''}! +${totalGold} Ouro${
              isCoop ? ' (crédito individual para cada jogador!)' : ''
            }${
              isEliteBattle ? ' • +1 Ponto de Status p/ toda a equipe!' : ''
            }${droppedRelic ? ` • Relíquia: ${droppedRelic.name}!` : ''}`,
            'reward'
          ),
        ].slice(-30),
      }));

      const nextPhaseAfterCombat: 'map' | 'area_cleared' | 'campaign_victory' =
        isBossBattle
          ? isFinalBiome
            ? 'campaign_victory'
            : 'area_cleared'
          : 'map';
      const hasPendingProgression =
        !(isBossBattle && isFinalBiome) &&
        sustainedAllies.some(
          (a) =>
            a.unspentStatPoints > 0 ||
            (a.pendingRandomSkillOffers?.length ?? 0) > 0
        );

      if (isCoop) {
        const goldDeltaByPlayer: Record<string, number> = {};
        for (const m of mp.getMembers()) {
          const memberGoldBonus = getArtifactStatBonuses(
            getActiveArtifactFromList(m.relicsJson)
          ).goldBonusPct;
          const ownsCorsario = allies.some(
            (a) =>
              a.ownerPlayerId === m.playerId &&
              a.evolutionPassiveId === 'corsario_fortuna'
          );
          goldDeltaByPlayer[m.playerId] = Math.round(
            baseGold * (1 + memberGoldBonus + (ownsCorsario ? 0.3 : 0))
          );
        }
        const targetCoopPhase = hasPendingProgression
          ? 'levelup'
          : nextPhaseAfterCombat;
        await delay(550);
        await pushMultiplayerCombatAction({
          nextCombatState: buildSerializableCombatState({
            phase: 'CHECK_OUTCOME',
            battleOutcome: 'VICTORY',
          }),
          goldDeltaByPlayer,
          screenPhase: targetCoopPhase,
          runPatch: {
            ...(isBossBattle && isFinalBiome
              ? {
                  status: 'victory',
                  currentBiome: currentBiomeId,
                  campaignRoute: completedRoute,
                  victoryBossId,
                }
              : {}),
            turnsTaken: updatedRun.turnsTaken,
            monstersDefeated: updatedRun.statsJson.monstersDefeated,
            party: updatedRun.statsJson.party,
            storyFlagsJson: updatedRun.storyFlagsJson,
            nextCombatModifiersJson: {},
            markCurrentNodeCompleted: true,
          },
        });
        if (hasPendingProgression) {
          sound.playLevelUp();
          set({
            progressionModalOpen: true,
            pendingEventAfterLevelUp: true,
            pendingPhaseAfterLevelUp: nextPhaseAfterCombat,
            isBusy: false,
          });
        } else {
          set({
            screen: nextPhaseAfterCombat,
            screenPhase: nextPhaseAfterCombat,
            transitionMode: nextTransitionMode,
            activeNodeType: null,
            isBusy: false,
          });
        }
        return;
      }

      await delay(700);

      // Grant Solo Special Combat Equipment & deferred Exclusive Item ONLY after winning the combat!
      const wonSpecialCombat = get().activeSpecialCombat;
      const deferredRewards = get().pendingCombatRewards;
      const victoryEqSpec =
        wonSpecialCombat?.grantRandomEquipmentOnVictory ??
        deferredRewards?.grantRandomEquipmentOnVictory ??
        null;
      if (victoryEqSpec) {
        const rolledEq = pickRandomCraftableEquipment(victoryEqSpec.tier, {
          slot: victoryEqSpec.slot,
        });
        if (rolledEq) {
          updatedRun = {
            ...updatedRun,
            equipmentBagJson: [
              ...(updatedRun.equipmentBagJson ?? []),
              {
                instanceId: `eq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                itemId: rolledEq.id,
              },
            ],
          };
          showSaveToast(`Equipamento conquistado: ${rolledEq.name}!`);
        }
      }
      if (deferredRewards?.grantExclusiveItemId) {
        const eqDef = getEquipmentDef(deferredRewards.grantExclusiveItemId);
        if (eqDef) {
          updatedRun = {
            ...updatedRun,
            equipmentBagJson: [
              ...(updatedRun.equipmentBagJson ?? []),
              {
                instanceId: `eq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                itemId: eqDef.id,
              },
            ],
          };
          showSaveToast(`Item Exclusivo obtido: ${eqDef.name}!`);
        }
      }
      if (wonSpecialCombat || deferredRewards) {
        set({ activeSpecialCombat: null, pendingCombatRewards: null });
      }

      // Permanent Class Unlock upon winning a Special Unlock Mini-Boss combat in Solo mode!
      const wonUnlockClassId = get().activeUnlockClassId;
      const wonUnlockEventId = get().activeUnlockEventId;
      if (wonUnlockClassId) {
        try {
          const unlockRes = await api.unlockPlayerClass(wonUnlockClassId);
          const unlockEv = wonUnlockEventId
            ? findClassUnlockEventById(wonUnlockEventId)
            : undefined;
          useAuthStore.getState().setUnlockedClasses(unlockRes.unlockedClasses);
          useAuthStore.getState().triggerClassUnlockedCelebration({
            classId: wonUnlockClassId,
            className: unlockRes.className,
            victoryText: unlockEv?.victoryBannerText,
          });
          showSaveToast(
            `🎉 Classe ${unlockRes.className} desbloqueada permanentemente!`
          );
          set((s) => ({
            activeUnlockClassId: null,
            activeUnlockEventId: null,
            combatLog: [
              ...s.combatLog,
              makeLog(
                `DESBLOQUEIO PERMANENTE: A classe ${unlockRes.className} agora está disponível na sua conta!`,
                'reward'
              ),
            ].slice(-30),
          }));
        } catch {
          set({ activeUnlockClassId: null, activeUnlockEventId: null });
        }
      }

      await persistRun(
        updatedRun,
        wonUnlockClassId
          ? `Classe ${getClassNameFromId(wonUnlockClassId)} desbloqueada!`
          : isBossBattle
          ? 'Chefe da Área derrotado!'
          : 'Progresso salvo no NeonDB'
      );

      // Post-combat flow: Victory -> LevelUpModal (if any hero has pending points or milestone skills) -> Map (or Area Cleared on Boss!)
      if (hasPendingProgression) {
        sound.playLevelUp();
        set({
          progressionModalOpen: true,
          pendingEventAfterLevelUp: true,
          pendingPhaseAfterLevelUp: nextPhaseAfterCombat,
          isBusy: false,
        });
        return;
      }

      if (nextPhaseAfterCombat === 'campaign_victory') {
        try {
          const fullLog = await api.getRunEvents(updatedRun.id);
          set({ eventsLog: fullLog });
        } catch {
          // keep local fallback
        }
      }

      set({
        screen: nextPhaseAfterCombat,
        screenPhase: nextPhaseAfterCombat,
        transitionMode: nextTransitionMode,
        activeNodeType: null,
        isBusy: false,
      });
      return;
    }

    if (aliveAllies.length === 0) {
      set({ battleOutcome: 'DEFEAT', bossChargingWarning: null });
      sound.playDefeat();
      if (run) {
        const defeatedPartial = enemies.filter((e) => e.hp <= 0).length;
        const prevDefeated = run.statsJson.monstersDefeated ?? 0;
        const synced = syncRunFromAllies() ?? run;
        const defeatRun: RunDTO = {
          ...synced,
          hp: 0,
          turnsTaken: synced.turnsTaken + get().roundNumber,
          statsJson: {
            ...synced.statsJson,
            turns: synced.turnsTaken + get().roundNumber,
            monstersDefeated: prevDefeated + defeatedPartial,
          },
          status: 'defeat',
        };
        set((s) => ({
          run: defeatRun,
          combatLog: [
            ...s.combatLog,
            makeLog('Sua equipe foi derrotada... A jornada terminou.', 'enemy'),
          ].slice(-30),
        }));
        await delay(750);
        if (getMpBridge().isMultiplayer()) {
          await pushMultiplayerCombatAction({
            nextCombatState: buildSerializableCombatState({
              phase: 'CHECK_OUTCOME',
              battleOutcome: 'DEFEAT',
            }),
            screenPhase: 'defeat',
            runPatch: {
              status: 'defeat',
              turnsTaken: defeatRun.turnsTaken,
              monstersDefeated: defeatRun.statsJson.monstersDefeated,
              party: defeatRun.statsJson.party,
            },
          });
        } else {
          await persistRun(defeatRun, 'Run finalizada salva no NeonDB');
        }
        try {
          const fullLog = await api.getRunEvents(defeatRun.id);
          set({ eventsLog: fullLog });
        } catch {
          // keep local fallback
        }
      }
      set({ screen: 'defeat', screenPhase: 'defeat', isBusy: false });
      return;
    }

    if (!aliveEnemies.some((e) => e.id === get().selectedTargetId)) {
      set({ selectedTargetId: aliveEnemies[0].id });
    }

    await advanceToNextTurn();
  }

  async function advanceToNextTurn() {
    const { initiativeOrder, currentTurnIndex, allies, enemies, roundNumber } =
      get();

    let nextActor: BattleCombatant | undefined;

    for (let i = currentTurnIndex + 1; i < initiativeOrder.length; i++) {
      const candidate = findCombatant(initiativeOrder[i]);
      if (candidate && candidate.hp > 0) {
        nextActor = candidate;
        set({
          currentTurnIndex: i,
          activeCombatantId: candidate.id,
        });
        break;
      }
    }

    if (!nextActor) {
      const nextRound = roundNumber + 1;
      const nextOrder = computeInitiativeOrder(allies, enemies);
      const firstId = nextOrder[0] ?? null;
      nextActor = findCombatant(firstId);

      set((s) => ({
        roundNumber: nextRound,
        initiativeOrder: nextOrder,
        currentTurnIndex: 0,
        activeCombatantId: firstId,
        combatLog: [
          ...s.combatLog,
          makeLog(`— Turno ${nextRound} iniciado —`, 'info'),
        ].slice(-30),
      }));
      await delay(180);
    }

    // In Co-op Multiplayer, broadcast this completed action + next turn state via Pusher!
    if (getMpBridge().isMultiplayer()) {
      const nextPhase: BattlePhase =
        nextActor?.team === 'enemy' ? 'ENEMY_TURN' : 'PLAYER_TURN';
      set({ phase: nextPhase });
      const ok = await pushMultiplayerCombatAction({
        nextCombatState: buildSerializableCombatState({
          phase: nextPhase,
          battleOutcome: 'NONE',
        }),
        screenPhase: 'battle',
        runPatch: {
          party: get().allies.map((a, idx) => toPartyMemberState(a, idx)),
        },
      });
      if (!ok) return;
    }

    await beginActiveCombatantTurn();
  }

  function finalizeTurnCooldowns(actorId: string, usedSkillId?: string) {
    updateCombatant(actorId, (c) => ({
      ...c,
      skillCooldowns: tickCombatantCooldownsAtTurnEnd(
        c.skillCooldowns,
        usedSkillId
      ),
    }));
  }

  function pickHeroTargetForEnemy(
    isMagicAttack = false,
    mode: 'tactical' | 'highest_hp' = 'tactical'
  ): BattleCombatant | null {
    const aliveAllies = get().allies.filter((a) => a.hp > 0);
    if (aliveAllies.length === 0) return null;

    // Exclude airborne ('no_ar') heroes — completely untargetable while jumping!
    const groundedAllies = aliveAllies.filter(
      (a) => !a.statuses.some((st) => st.type === 'no_ar')
    );
    if (groundedAllies.length === 0) return null;

    // Exclude stealthed ('furtividade') heroes from single-target enemy selection if any visible ally is alive
    const visibleAllies = groundedAllies.filter(
      (a) => !a.statuses.some((st) => st.type === 'furtividade')
    );
    const pool = visibleAllies.length > 0 ? visibleAllies : groundedAllies;

    // Always respect Provocar first
    const taunting = pool.find((a) =>
      a.statuses.some((st) => st.type === 'provocar')
    );
    if (taunting) return taunting;

    if (mode === 'highest_hp') {
      return [...pool].sort((a, b) => b.hp - a.hp)[0];
    }

    // Tactical AI: 60% focus lowest current HP (or lowest DEF/RES matching attack type), 40% random
    if (Math.random() < 0.6) {
      const anyWounded = pool.some((a) => a.hp < a.maxHp * 0.8);
      if (anyWounded || Math.random() < 0.5) {
        return [...pool].sort((a, b) => a.hp - b.hp)[0];
      }
      return [...pool].sort((a, b) =>
        isMagicAttack ? a.res - b.res : a.def - b.def
      )[0];
    }

    return pool[Math.floor(Math.random() * pool.length)];
  }

  function formatHitPopup(
    dmg: number,
    absorbed: number,
    hpLost: number,
    isCrit: boolean
  ): { text: string; kind: DamagePopup['kind'] } {
    if (isCrit) {
      return { text: `CRIT! -${dmg}`, kind: 'crit' };
    }
    if (absorbed > 0 && hpLost === 0) {
      return { text: `Bloqueado! (-${absorbed})`, kind: 'shield' };
    }
    if (absorbed > 0) {
      return { text: `-${hpLost} (${absorbed} Esc)`, kind: 'shield' };
    }
    return { text: `-${dmg}`, kind: 'normal' };
  }

  function summonEnemyAllies(
    summonEnemyId: string,
    count: number,
    sourceName: string
  ) {
    const summonDef = getEnemyDef(summonEnemyId);
    if (!summonDef) return;
    const { enemies, allies, run } = get();
    const act = run?.currentAct ?? 1;
    const row =
      run?.mapStateJson?.nodes.find((n) => n.id === run.mapStateJson?.currentNodeId)
        ?.row ?? Math.max(1, (run?.currentStage ?? 1) - 1);
    const partyScale = getPartyScaleMultiplier(
      allies.length,
      getMpBridge().isMultiplayer()
    );

    const aliveCount = enemies.filter((e) => e.hp > 0).length;
    const maxToAdd = Math.max(0, Math.min(count, MAX_ARENA_ENEMIES - aliveCount));
    if (maxToAdd <= 0) return;

    const slotCandidates = getEnemySlotPositions(MAX_ARENA_ENEMIES);
    const usedPositions = enemies.filter((e) => e.hp > 0).map((e) => e.position);
    const freeSlots = slotCandidates.filter(
      (cand) =>
        !usedPositions.some(
          (u) => Math.hypot(u[0] - cand[0], u[2] - cand[2]) < 1.35
        )
    );

    const spawned: BattleCombatant[] = [];
    for (let i = 0; i < maxToAdd; i++) {
      const pos = freeSlots[i] ?? slotCandidates[(aliveCount + i) % slotCandidates.length];
      const summoned = buildEnemyCombatantFromDef(summonDef, {
        id: `enemy-summon-${summonDef.id}-${Date.now()}-${i}`,
        position: pos,
        act,
        row,
        partyScale,
        isEliteEscort: get().activeNodeType === 'elite',
        suffixLabel: maxToAdd > 1 ? formatDuplicateEnemySuffix(i + 1) : '',
      });
      spawned.push(summoned);
      spawnVfx('heal_buff', pos, [pos], '#a855f7');
      spawnDamagePopup(pos, `INVOCADO!`, 'status', summoned.hudHeight * 0.9);
    }

    set((s) => ({
      enemies: [...s.enemies, ...spawned],
      initiativeOrder: [
        ...s.initiativeOrder,
        ...spawned.map((e) => e.id),
      ],
      combatLog: [
        ...s.combatLog,
        makeLog(
          `✦ ${sourceName} invocou ${spawned.length}x ${summonDef.name}!`,
          'enemy'
        ),
      ].slice(-30),
    }));
  }

  function triggerBossPhase2IfNeeded(bossId: string): boolean {
    const boss = findCombatant(bossId);
    if (!boss || boss.hp <= 0 || !boss.isBoss) return false;
    if (boss.bossPhase === 2 || boss.bossPhase2Triggered) return false;
    if (boss.hp > boss.maxHp * 0.5) return false;

    const def = getEnemyDef(boss.enemyId);
    const p2 = def?.bossPhase2;
    if (!p2) return false;

    sound.playMagic();
    triggerCameraShake(0.32, 340);

    const atkMult = 1 + (p2.atkMagBonusPct ?? 0);
    const resMult = 1 + (p2.resBonusPct ?? 0);
    const spdAdd = p2.spdBonus ?? 0;

    updateCombatant(boss.id, (c) => ({
      ...c,
      bossPhase: 2,
      bossPhase2Triggered: true,
      atk: Math.round(c.atk * atkMult),
      mag: Math.round(c.mag * atkMult),
      res: Math.round(c.res * resMult),
      spd: c.spd + spdAdd,
      burnDamageBonusPct: p2.burnDamageBonusPct ?? c.burnDamageBonusPct,
      fireDamageBonusPct: p2.fireDamageBonusPct ?? c.fireDamageBonusPct,
      statuses: p2.cleanseSelfDebuffs ? cleanseAllDebuffs(c.statuses) : c.statuses,
    }));

    const accentColor =
      def ? BIOMES[def.biomeId]?.accentColor ?? '#f59e0b' : '#f59e0b';

    const phaseEvent: BossPhase2Event = {
      type: 'boss_phase_2',
      bossId: boss.id,
      bossName: boss.name,
      title: `FASE 2 — ${p2.title}`,
      subtitle: p2.subtitle,
      accentColor,
      triggeredAt: Date.now(),
    };

    set((s) => ({
      bossPhase: 2,
      bossPhaseEvent: phaseEvent,
      combatLog: [
        ...s.combatLog,
        makeLog(`🔥 FASE 2 — ${p2.title}! ${p2.subtitle}`, 'enemy'),
      ].slice(-30),
    }));

    spawnVfx('magic_aoe', boss.position, [boss.position], accentColor);
    spawnDamagePopup(boss.position, `FASE 2! ${p2.title}`, 'crit', boss.hudHeight + 0.25);

    if (p2.summonEnemyId && (p2.summonCount ?? 0) > 0) {
      summonEnemyAllies(p2.summonEnemyId, p2.summonCount ?? 1, boss.name);
    }

    window.setTimeout(() => {
      const currentEvt = get().bossPhaseEvent;
      if (currentEvt && currentEvt.triggeredAt === phaseEvent.triggeredAt) {
        set({ bossPhaseEvent: null });
      }
    }, 3600);

    return true;
  }

  function handleEnemyDamageReactions(
    target: BattleCombatant,
    prevShield: number,
    nextShield: number,
    nextHp: number,
    dmg: number,
    isCrit: boolean,
    isMagic: boolean,
    animType: SkillAnimationType,
    attacker: BattleCombatant,
    appliedBurn = false
  ) {
    const def = getEnemyDef(target.enemyId);
    const live = findCombatant(target.id);
    if (!live) return;

    // 1. Track accumulated damage against active Telegraphed Attack (e.g. Ignis Supernova >=180 dmg!)
    if (live.telegraphedAttack && dmg > 0) {
      const nextAcc = live.telegraphedAttack.accumulatedDamage + dmg;
      const thresh = live.telegraphedAttack.interruptDamageThreshold;
      const justReached =
        Boolean(thresh) &&
        live.telegraphedAttack.accumulatedDamage < (thresh ?? 0) &&
        nextAcc >= (thresh ?? 0);

      updateCombatant(live.id, (c) =>
        c.telegraphedAttack
          ? {
              ...c,
              telegraphedAttack: {
                ...c.telegraphedAttack,
                accumulatedDamage: nextAcc,
              },
            }
          : c
      );

      if (justReached && thresh) {
        spawnDamagePopup(
          live.position,
          `CONTIDO! (${nextAcc}/${thresh})`,
          'shield',
          live.hudHeight + 0.35
        );
        set((s) => ({
          combatLog: [
            ...s.combatLog,
            makeLog(
              `⚡ A equipe atingiu ${nextAcc}/${thresh} de dano durante a carga de ${live.name}! Poder reduzido em 40%!`,
              'reward'
            ),
          ].slice(-30),
        }));
      }
    }

    // 2. Wyrm Carapaça de Geodo: stunOnShieldBreak (if shield broken within 2t -> Stun + Vulnerável +25% dmg!)
    if (
      prevShield > 0 &&
      nextShield <= 0 &&
      nextHp > 0 &&
      (live.geodeShieldTurnsLeft ?? 0) > 0 &&
      def?.mechanics?.stunOnShieldBreak
    ) {
      const rule = def.mechanics.stunOnShieldBreak;
      updateCombatant(live.id, (c) => ({
        ...c,
        geodeShieldTurnsLeft: 0,
        statuses: addOrRefreshStatus(
          addOrRefreshStatus(c.statuses, 'atordoado', 1),
          'vulneravel',
          rule.vulnerableTurns + 1
        ),
      }));
      spawnDamagePopup(
        live.position,
        'GEODO QUEBRADO! ATORDOADO!',
        'crit',
        live.hudHeight + 0.35
      );
      set((s) => ({
        combatLog: [
          ...s.combatLog,
          makeLog(
            `💎 Carapaça de Geodo quebrada! ${live.name} foi ATORDOADO e sofre +25% de dano por ${rule.vulnerableTurns} turno!`,
            'reward'
          ),
        ].slice(-30),
      }));
    }

    // 3. Arauto do Vazio explosive shield broken -> AoE backlash
    if (prevShield > 0 && nextShield <= 0 && live.explosiveShieldActive) {
      updateCombatant(live.id, (c) => ({ ...c, explosiveShieldActive: false }));
      const aliveH = get().allies.filter((a) => a.hp > 0);
      const magPow = getEffectiveAttackerPower(live, true);
      for (const h of aliveH) {
        const liveH = findCombatant(h.id) ?? h;
        const expDmg = calculateDamage(magPow, 0.55, true, liveH, false);
        applyEnemyHitToHero(liveH, expDmg, false, live, 'Manto!');
      }
      set((s) => ({
        combatLog: [
          ...s.combatLog,
          makeLog(
            `💥 O Manto do Vazio de ${live.name} explodiu ao ser rompido!`,
            'enemy'
          ),
        ].slice(-30),
      }));
    }

    // 4. Ignis Armadura de Lava deactivated when shield breaks
    if (prevShield > 0 && nextShield <= 0 && live.lavaArmorActive) {
      updateCombatant(live.id, (c) => ({ ...c, lavaArmorActive: false }));
      set((s) => ({
        combatLog: [
          ...s.combatLog,
          makeLog(`🔥 A Armadura de Lava de ${live.name} foi estilhaçada!`, 'reward'),
        ].slice(-30),
      }));
    }

    // 5. Hidra das Sombras: Crit or Queimadura suppresses low-HP regen!
    if (
      def?.mechanics?.lowHpRegenUntilCounter &&
      !live.regenSuppressed &&
      (isCrit || appliedBurn || live.statuses.some((s) => s.type === 'queimadura'))
    ) {
      updateCombatant(live.id, (c) => ({ ...c, regenSuppressed: true }));
      spawnDamagePopup(
        live.position,
        'Regen Cortada!',
        'status',
        live.hudHeight + 0.15
      );
      set((s) => ({
        combatLog: [
          ...s.combatLog,
          makeLog(
            `🔥 ${live.name} sofreu ${isCrit ? 'Crítico' : 'Queimadura'} e teve sua regeneração interrompida!`,
            'reward'
          ),
        ].slice(-30),
      }));
    }

    // 6. Colosso de Obsidiana: reflects 20% physical damage back to attacker!
    if (
      !isMagic &&
      dmg > 0 &&
      def?.mechanics?.reflectPhysicalPct &&
      attacker.hp > 0
    ) {
      const liveAttacker = findCombatant(attacker.id);
      if (liveAttacker && liveAttacker.hp > 0) {
        const refDmg = Math.max(
          2,
          Math.round(dmg * def.mechanics.reflectPhysicalPct)
        );
        const resR = applyShieldAndHpDamage(liveAttacker, refDmg);
        updateCombatant(liveAttacker.id, (c) => ({
          ...c,
          hp: resR.nextHp,
          shield: resR.nextShield,
          statuses:
            resR.nextShield <= 0 ? removeStatus(c.statuses, 'escudo') : c.statuses,
          lastHitAt: performance.now(),
        }));
        spawnDamagePopup(
          liveAttacker.position,
          `Reflexo -${refDmg}`,
          'status',
          liveAttacker.hudHeight * 0.88
        );
      }
    }

    // 7. Golem de Basalto: melee attackers receive Queimadura!
    if (
      def?.mechanics?.meleeBurnRetaliate &&
      (animType === 'melee_slash' || animType === 'heavy_slam') &&
      attacker.hp > 0
    ) {
      const burnCfg = def.mechanics.meleeBurnRetaliate;
      updateCombatant(attacker.id, (c) => ({
        ...c,
        statuses: addOrRefreshStatus(c.statuses, 'queimadura', burnCfg.turns, live.id, {
          dotPct: burnCfg.dotPct,
        }),
      }));
      spawnDamagePopup(
        attacker.position,
        'Queimadura!',
        'status',
        attacker.hudHeight * 0.92
      );
    }

    // 8. Diabrete das Cinzas: selfDestructThreshold (<25% HP while alive -> AoE 0.85x MAG & dies!)
    if (
      nextHp > 0 &&
      def?.mechanics?.selfDestructThreshold &&
      nextHp < live.maxHp * def.mechanics.selfDestructThreshold.hpPct
    ) {
      const sd = def.mechanics.selfDestructThreshold;
      const aliveH = get().allies.filter((a) => a.hp > 0);
      const magPow = getEffectiveAttackerPower(live, true);
      spawnVfx(
        'magic_aoe',
        live.position,
        aliveH.map((a) => a.position),
        '#f97316'
      );
      sound.playMagic();
      triggerCameraShake(0.28, 280);
      for (const h of aliveH) {
        const liveH = findCombatant(h.id) ?? h;
        const sdDmg = calculateDamage(magPow, sd.magMultiplier, true, liveH, false);
        applyEnemyHitToHero(liveH, sdDmg, false, live, 'Explosão!');
      }
      updateCombatant(live.id, (c) => ({ ...c, hp: 0, shield: 0 }));
      spawnDamagePopup(live.position, 'EXPLODIU!', 'crit', live.hudHeight * 0.95);
      set((s) => ({
        combatLog: [
          ...s.combatLog,
          makeLog(
            `💥 ${live.name} ficou abaixo de 25% HP e detonou com ${sd.skillName} (AoE)!`,
            'enemy'
          ),
        ].slice(-30),
      }));
      return;
    }

    // 9. Boss Phase 2 transition immediately upon dropping to <= 50% HP!
    if (nextHp > 0 && live.isBoss) {
      triggerBossPhase2IfNeeded(live.id);
    }
  }

  function triggerMalakorVoidEcho() {
    const malakor = get().enemies.find(
      (e) =>
        e.hp > 0 &&
        e.enemyId === 'malakor_abismo' &&
        e.bossPhase === 2
    );
    if (!malakor) return;
    const def = getEnemyDef('malakor_abismo');
    const echoCfg = def?.bossPhase2?.voidEchoShieldEveryNActions;
    if (!echoCfg) return;

    const nextCount = (malakor.voidEchoActionCount ?? 0) + 1;
    if (nextCount >= echoCfg.actions) {
      updateCombatant(malakor.id, (c) => ({
        ...c,
        voidEchoActionCount: 0,
        shield: c.shield + echoCfg.shield,
        statuses: addOrRefreshStatus(c.statuses, 'escudo', 2),
      }));
      spawnVfx('shield', malakor.position, [malakor.position], '#a855f7');
      spawnDamagePopup(
        malakor.position,
        `Eco do Vazio +${echoCfg.shield} Esc`,
        'shield',
        malakor.hudHeight + 0.2
      );
      set((s) => ({
        combatLog: [
          ...s.combatLog,
          makeLog(
            `🌀 Eco do Vazio! Após ${echoCfg.actions} ações dos heróis, ${malakor.name} ganhou +${echoCfg.shield} de Escudo!`,
            'enemy'
          ),
        ].slice(-30),
      }));
    } else {
      updateCombatant(malakor.id, (c) => ({
        ...c,
        voidEchoActionCount: nextCount,
      }));
    }
  }

  async function triggerSphinxManaPunishIfMarked(
    hero: BattleCombatant,
    manaSpent: number
  ) {
    if (manaSpent <= 0) return;
    const liveHero = findCombatant(hero.id);
    if (!liveHero || liveHero.hp <= 0) return;
    const enigmaSt = liveHero.statuses.find((s) => s.type === 'enigma_sol');
    if (!enigmaSt) return;

    const sphinx = get().enemies.find(
      (e) =>
        e.hp > 0 &&
        (e.id === enigmaSt.sourceId || e.enemyId === 'esfinge_sol')
    );
    updateCombatant(liveHero.id, (c) => ({
      ...c,
      statuses: removeStatus(c.statuses, 'enigma_sol'),
    }));
    if (!sphinx) return;

    const sphinxDef = getEnemyDef(sphinx.enemyId);
    const mult = sphinxDef?.mechanics?.manaPunishMark?.magMultiplier ?? 1.0;

    sound.playMagic();
    await playChoreographedAction({
      actor: sphinx,
      type: 'magic_bolt',
      targets: [liveHero.position],
      color: '#fbbf24',
      shakeOnImpact: 0.2,
      onImpact: () => {
        const freshH = findCombatant(liveHero.id) ?? liveHero;
        const magPow = getEffectiveAttackerPower(sphinx, true);
        const dmg = calculateDamage(magPow, mult, true, freshH, false);
        sound.playHit(false);
        applyEnemyHitToHero(freshH, dmg, false, sphinx, 'Enigma!');
        set((s) => ({
          combatLog: [
            ...s.combatLog,
            makeLog(
              `☀️ ENIGMA DO SOL! ${freshH.name} gastou Mana e sofreu contra-ataque de ${sphinx.name} (-${dmg})!`,
              'enemy'
            ),
          ].slice(-30),
        }));
      },
    });
  }

  async function executeEnemySkillAction(
    actor: BattleCombatant,
    skill: EnemySkillDefinition,
    def: EnemyDefinition,
    opts?: {
      isTelegraphRelease?: boolean;
      lockedTargetId?: string;
      interruptedReductionPct?: number;
    }
  ) {
    const aliveAllies = get().allies.filter((a) => a.hp > 0);
    const aliveEnemies = get().enemies.filter((e) => e.hp > 0);
    if (aliveAllies.length === 0) return;

    // 1. If this skill is Telegraphed and NOT releasing yet -> charge/prepare it!
    if (skill.telegraphed && !opts?.isTelegraphRelease) {
      let lockedTargetId: string | undefined;
      if (
        skill.targetMode === 'single_tactical' ||
        skill.targetMode === 'single_highest_hp'
      ) {
        const picked = pickHeroTargetForEnemy(
          skill.damageType === 'magic',
          skill.targetMode === 'single_highest_hp' ? 'highest_hp' : 'tactical'
        );
        lockedTargetId = picked?.id;
      }

      const warning =
        skill.telegraphWarning ?? `Preparando ${skill.name}!`;

      sound.playMagic();
      await playChoreographedAction({
        actor,
        type: 'shield',
        targets: [actor.position],
        color: skill.vfxColor,
        shakeOnImpact: 0.14,
        onImpact: () => {
          const telegraph: TelegraphedAttack = {
            skillName: skill.name,
            skillId: skill.id,
            targetId: lockedTargetId,
            turnsRemaining: 1,
            interruptDamageThreshold: skill.interruptDamageThreshold,
            accumulatedDamage: 0,
            reducedDamagePct: skill.interruptReducedDamagePct,
            warningText: warning,
          };
          updateCombatant(actor.id, (c) => {
            let nextSt = c.statuses;
            if (skill.grantsSubterranean) {
              nextSt = addOrRefreshStatus(nextSt, 'subterraneo', 2, actor.id);
            }
            if (skill.grantsAirborne) {
              nextSt = addOrRefreshStatus(nextSt, 'no_ar', 2, actor.id);
            }
            return {
              ...c,
              isCharging: true,
              chargingWarning: warning,
              telegraphedAttack: telegraph,
              statuses: nextSt,
              skillCooldowns:
                skill.cooldown && skill.cooldown > 0
                  ? { ...c.skillCooldowns, [skill.id]: skill.cooldown }
                  : c.skillCooldowns,
            };
          });
          if (actor.isBoss) {
            set({ bossChargingWarning: warning });
          }
          spawnDamagePopup(
            actor.position,
            skill.grantsSubterranean
              ? 'ESCAVOU! (Inatingível)'
              : skill.grantsAirborne
              ? 'NO AR! (Inatingível)'
              : warning,
            'crit',
            actor.hudHeight + 0.15
          );
          set((s) => ({
            combatLog: [
              ...s.combatLog,
              makeLog(`⚠️ ALERTA: ${actor.name} — ${warning}`, 'enemy'),
            ].slice(-30),
          }));
        },
      });
      return;
    }

    // Set cooldown if not releasing from telegraph
    if (!opts?.isTelegraphRelease && skill.cooldown && skill.cooldown > 0) {
      updateCombatant(actor.id, (c) => ({
        ...c,
        skillCooldowns: { ...c.skillCooldowns, [skill.id]: skill.cooldown! },
      }));
    }

    // 2. Support / Summon / Buff / Shield skills
    if (skill.damageType === 'support') {
      if (skill.summonEnemyId) {
        sound.playMagic();
        await playChoreographedAction({
          actor,
          type: 'heal_buff',
          targets: [actor.position],
          color: skill.vfxColor,
          onImpact: () => {
            summonEnemyAllies(
              skill.summonEnemyId!,
              skill.summonCount ?? 1,
              actor.name
            );
          },
        });
        return;
      }

      const dur = skill.statusTurns ?? 2;
      if (skill.targetMode === 'self') {
        sound.playFocus();
        await playChoreographedAction({
          actor,
          type: skill.animationType,
          targets: [actor.position],
          color: skill.vfxColor,
          onImpact: () => {
            const shieldGain = skill.flatShield ?? 0;
            const healGain = skill.flatHeal ?? 0;
            updateCombatant(actor.id, (c) => {
              let nextSt = c.statuses;
              if (shieldGain > 0) {
                nextSt = addOrRefreshStatus(nextSt, 'escudo', dur, actor.id);
              }
              if (skill.selfStatus) {
                nextSt = addOrRefreshStatus(nextSt, skill.selfStatus, dur, actor.id);
              }
              if (skill.secondaryStatus) {
                nextSt = addOrRefreshStatus(
                  nextSt,
                  skill.secondaryStatus,
                  dur,
                  actor.id
                );
              }
              return {
                ...c,
                hp: healGain > 0 ? Math.min(c.maxHp, c.hp + healGain) : c.hp,
                shield: c.shield + shieldGain,
                statuses: nextSt,
                geodeShieldTurnsLeft: skill.grantsGeodeShield
                  ? def.mechanics?.stunOnShieldBreak?.windowTurns ?? 2
                  : c.geodeShieldTurnsLeft,
                explosiveShieldActive: skill.grantsExplosiveShield
                  ? true
                  : c.explosiveShieldActive,
                lavaArmorActive: skill.grantsLavaArmor ? true : c.lavaArmorActive,
              };
            });
            spawnDamagePopup(
              actor.position,
              shieldGain > 0
                ? `+${shieldGain} Escudo`
                : skill.selfStatus
                ? STATUS_LABELS[skill.selfStatus]
                : skill.name,
              'shield',
              actor.hudHeight * 0.85
            );
            set((s) => ({
              combatLog: [
                ...s.combatLog,
                makeLog(
                  `${actor.name} usou ${skill.name}${
                    shieldGain > 0 ? ` (+${shieldGain} Escudo)` : ''
                  }${
                    skill.grantsGeodeShield
                      ? ' — Quebre em até 2t para Atordoar!'
                      : ''
                  }!`,
                  'enemy'
                ),
              ].slice(-30),
            }));
          },
        });
        return;
      }

      // all_allies or lowest_ally
      const allyTargets =
        skill.targetMode === 'lowest_ally'
          ? [
              [...aliveEnemies].sort(
                (a, b) => a.hp / a.maxHp - b.hp / b.maxHp
              )[0],
            ].filter(Boolean)
          : aliveEnemies;

      sound.playMagic();
      await playChoreographedAction({
        actor,
        type: skill.animationType,
        targets: allyTargets.map((t) => t.position),
        color: skill.vfxColor,
        onImpact: () => {
          for (const t of allyTargets) {
            const healGain = skill.flatHeal ?? 0;
            const shieldGain = skill.flatShield ?? 0;
            updateCombatant(t.id, (c) => {
              let nextSt = c.statuses;
              if (shieldGain > 0) {
                nextSt = addOrRefreshStatus(nextSt, 'escudo', dur, actor.id);
              }
              if (skill.allyStatus) {
                nextSt = addOrRefreshStatus(nextSt, skill.allyStatus, dur, actor.id);
              }
              return {
                ...c,
                hp: healGain > 0 ? Math.min(c.maxHp, c.hp + healGain) : c.hp,
                shield: c.shield + shieldGain,
                statuses: nextSt,
              };
            });
            spawnDamagePopup(
              t.position,
              healGain > 0
                ? `+${healGain} HP`
                : shieldGain > 0
                ? `+${shieldGain} Esc`
                : skill.allyStatus
                ? STATUS_LABELS[skill.allyStatus]
                : skill.name,
              healGain > 0 ? 'heal' : 'shield',
              t.hudHeight * 0.85
            );
          }
          set((s) => ({
            combatLog: [
              ...s.combatLog,
              makeLog(`${actor.name} usou ${skill.name} nos aliados!`, 'enemy'),
            ].slice(-30),
          }));
        },
      });
      return;
    }

    // 3. Offensive Enemy Skills (single, two_heroes, all_heroes, splash)
    const isMagic = skill.damageType === 'magic';
    let primaryTargets: BattleCombatant[] = [];
    let splashTargets: BattleCombatant[] = [];

    if (skill.targetMode === 'all_heroes') {
      primaryTargets = aliveAllies;
    } else if (skill.targetMode === 'two_heroes') {
      const first = pickHeroTargetForEnemy(isMagic);
      const rest = aliveAllies.filter(
        (a) =>
          a.id !== first?.id && !a.statuses.some((st) => st.type === 'no_ar')
      );
      const second =
        rest.length > 0 ? rest[Math.floor(Math.random() * rest.length)] : null;
      primaryTargets = [first, second].filter((x): x is BattleCombatant =>
        Boolean(x)
      );
    } else {
      const locked = opts?.lockedTargetId
        ? aliveAllies.find((a) => a.id === opts.lockedTargetId)
        : undefined;
      const single =
        locked ??
        pickHeroTargetForEnemy(
          isMagic,
          skill.targetMode === 'single_highest_hp' ? 'highest_hp' : 'tactical'
        );
      if (single) {
        primaryTargets = [single];
        if (skill.splashMultiplier) {
          splashTargets = aliveAllies.filter((a) => a.id !== single.id);
        }
      }
    }

    if (primaryTargets.length === 0) {
      // All heroes are airborne or untargetable -> record clean pass turn so turn ALWAYS advances!
      if (getMpBridge().isMultiplayer()) {
        recordedActionMeta = {
          actorId: actor.id,
          targetIds: [actor.id],
          animationType: 'shield',
          vfxColor: '#94a3b8',
        };
      }
      spawnDamagePopup(actor.position, 'SEM ALVO', 'status', actor.hudHeight);
      set((s) => ({
        combatLog: [
          ...s.combatLog,
          makeLog(
            `${actor.name} não encontrou nenhum alvo ao alcance e manteve a guarda.`,
            'enemy'
          ),
        ].slice(-30),
      }));
      return;
    }

    if (isMagic) sound.playMagic();
    else sound.playAttack();

    const allVisualTargets = [...primaryTargets, ...splashTargets];
    const shake =
      skill.targetMode === 'all_heroes' || skill.powerMultiplier >= 1.4
        ? 0.3
        : 0.14;

    await playChoreographedAction({
      actor,
      type: skill.animationType,
      targets: allVisualTargets.map((t) => t.position),
      color: skill.vfxColor,
      shakeOnImpact: shake,
      onImpact: () => {
        const liveActor = findCombatant(actor.id) ?? actor;
        const power = getEffectiveAttackerPower(liveActor, isMagic);

        // Pack bonus (e.g., Lobo Musgoso +20% with another Lobo alive!)
        let extraMult = 1.0;
        if (
          skill.packBonusEnemyId &&
          skill.packBonusPct &&
          get().enemies.some(
            (e) =>
              e.hp > 0 &&
              e.id !== liveActor.id &&
              e.enemyId === skill.packBonusEnemyId
          )
        ) {
          extraMult *= 1 + skill.packBonusPct;
        }
        // Ignis Phase 2 fire damage bonus (+15%)
        if (skill.isFireDamage && (liveActor.fireDamageBonusPct ?? 0) > 0) {
          extraMult *= 1 + (liveActor.fireDamageBonusPct ?? 0);
        }
        // Interrupted telegraph reduction (e.g., Ignis Supernova -40%!)
        if (opts?.interruptedReductionPct && opts.interruptedReductionPct > 0) {
          extraMult *= Math.max(0.2, 1 - opts.interruptedReductionPct);
        }

        // Provocar AoE damping (-15% AoE damage when a hero is taunting)
        const hasProvoker =
          skill.targetMode === 'all_heroes' &&
          aliveAllies.some((a) => a.statuses.some((st) => st.type === 'provocar'));
        if (hasProvoker) {
          extraMult *= 0.85;
        }

        // Ignis Armadura de Lava: while active, Queimadura stacks up to 2x on heroes!
        const ignisLavaActive = get().enemies.some(
          (e) => e.hp > 0 && e.lavaArmorActive
        );

        let totalDealt = 0;
        let anyCrit = false;
        const hitNotes: string[] = [];

        const hitHero = (heroTarget: BattleCombatant, mult: number, applySideEffects: boolean) => {
          const liveH = findCombatant(heroTarget.id) ?? heroTarget;
          if (liveH.hp <= 0) return;

          if (applySideEffects && skill.breaksShield && liveH.shield > 0) {
            updateCombatant(liveH.id, (c) => ({
              ...c,
              shield: 0,
              statuses: removeStatus(c.statuses, 'escudo'),
            }));
          }

          const refreshedH = findCombatant(liveH.id) ?? liveH;
          const critChance = Math.min(
            0.9,
            liveActor.crit + (skill.bonusCritChance ?? 0)
          );
          const isCrit = Math.random() < critChance;
          if (isCrit) anyCrit = true;

          const dmg = calculateDamage(power, mult, isMagic, refreshedH, isCrit, {
            ignoreDefPct: skill.ignoreDefPct,
            ignoreResPct: skill.ignoreResPct,
            extraMult,
            attacker: liveActor,
            allAllies: get().allies,
          });
          totalDealt += dmg;

          const suffixParts: string[] = [];
          const dur = skill.statusTurns ?? 2;

          applyEnemyHitToHero(
            refreshedH,
            dmg,
            isCrit,
            liveActor,
            applySideEffects && skill.appliesStatus
              ? STATUS_LABELS[skill.appliesStatus]
              : ''
          );

          if (applySideEffects) {
            const postHitH = findCombatant(liveH.id);
            if (postHitH && postHitH.hp > 0) {
              updateCombatant(postHitH.id, (c) => {
                let nextSt = c.statuses;
                let nextShield = c.shield;
                let nextMana = c.mana;
                let nextCds = { ...c.skillCooldowns };

                if (skill.dispelsOneBuff) {
                  const disp = dispelOnePositiveBuff(nextSt, nextShield);
                  nextSt = disp.next;
                  nextShield = disp.nextShield;
                  if (disp.removedLabel) suffixParts.push(`-${disp.removedLabel}`);
                }

                const chance = skill.appliesStatusChance ?? 1.0;
                if (skill.appliesStatus && Math.random() <= chance) {
                  nextSt = addOrRefreshStatus(nextSt, skill.appliesStatus, dur, liveActor.id, {
                    dotPct: skill.dotPct,
                    healReductionPct: skill.healReductionPct,
                    maxStacks:
                      skill.appliesStatus === 'queimadura' && ignisLavaActive
                        ? 2
                        : undefined,
                  });
                  suffixParts.push(STATUS_LABELS[skill.appliesStatus]);
                }
                if (skill.secondaryStatus && Math.random() <= chance) {
                  nextSt = addOrRefreshStatus(nextSt, skill.secondaryStatus, dur, liveActor.id, {
                    dotPct: skill.dotPct,
                    healReductionPct: skill.healReductionPct,
                    maxStacks:
                      skill.secondaryStatus === 'queimadura' && ignisLavaActive
                        ? 2
                        : undefined,
                  });
                  suffixParts.push(STATUS_LABELS[skill.secondaryStatus]);
                }

                if (skill.drainMana && skill.drainMana > 0) {
                  nextMana = Math.max(0, nextMana - skill.drainMana);
                  suffixParts.push(`-${skill.drainMana} MP`);
                }

                if (skill.increaseTargetCooldown && skill.increaseTargetCooldown > 0) {
                  const heroSkillsWithCd = c.skills.filter((sk) => sk.cooldown > 0);
                  if (heroSkillsWithCd.length > 0) {
                    const pickedSk =
                      heroSkillsWithCd[
                        Math.floor(Math.random() * heroSkillsWithCd.length)
                      ];
                    nextCds[pickedSk.id] =
                      (nextCds[pickedSk.id] ?? 0) + skill.increaseTargetCooldown;
                    suffixParts.push(`+1 CD`);
                  }
                }

                return {
                  ...c,
                  shield: nextShield,
                  mana: nextMana,
                  statuses: nextSt,
                  skillCooldowns: nextCds,
                };
              });
            }

            // Hiena Saqueadora: steals 5 gold (returned on death!)
            if (skill.stealGold && skill.stealGold > 0) {
              const curRun = get().run;
              const stolen = Math.min(curRun?.gold ?? 0, skill.stealGold);
              if (stolen > 0 && curRun) {
                set({ run: { ...curRun, gold: curRun.gold - stolen } });
                updateCombatant(liveActor.id, (c) => ({
                  ...c,
                  stolenGold: (c.stolenGold ?? 0) + stolen,
                }));
                suffixParts.push(`-${stolen} Ouro`);
              }
            }
          }

          hitNotes.push(
            `${refreshedH.name} (-${dmg}${
              suffixParts.length > 0 ? ` ${suffixParts.join(', ')}` : ''
            })`
          );
        };

        for (const h of primaryTargets) {
          hitHero(h, skill.powerMultiplier, true);
        }
        if (skill.splashMultiplier) {
          for (const sh of splashTargets) {
            hitHero(sh, skill.splashMultiplier, false);
          }
        }

        sound.playHit(anyCrit);

        // Lifesteal for enemy (Morcego 40%, Faraó 50%, Sanguessuga 40%)
        if (skill.lifestealPct && totalDealt > 0) {
          const healAmt = Math.max(4, Math.round(totalDealt * skill.lifestealPct));
          updateCombatant(liveActor.id, (c) => ({
            ...c,
            hp: Math.min(c.maxHp, c.hp + healAmt),
          }));
          spawnDamagePopup(
            liveActor.position,
            `+${healAmt}`,
            'heal',
            liveActor.hudHeight * 0.85
          );
        }

        // Break enemy Furtividade after attacking (Sombra Rastejante)
        if (liveActor.statuses.some((s) => s.type === 'furtividade')) {
          updateCombatant(liveActor.id, (c) => ({
            ...c,
            statuses: removeStatus(c.statuses, 'furtividade'),
          }));
        }

        set((s) => ({
          combatLog: [
            ...s.combatLog,
            makeLog(
              `${liveActor.name} usou ${skill.name}${
                opts?.interruptedReductionPct ? ' [Contida -40%!]' : ''
              }: ${hitNotes.join(', ')}.`,
              'enemy'
            ),
          ].slice(-30),
        }));
      },
    });
  }

  async function runDataDrivenEnemyTurn(
    enemy: BattleCombatant,
    def: EnemyDefinition
  ) {
    const turnNum = enemy.aiTurnCount + 1;
    updateCombatant(enemy.id, (c) => ({ ...c, aiTurnCount: turnNum }));

    // Boss Phase 2 check at start of turn
    if (enemy.isBoss) {
      triggerBossPhase2IfNeeded(enemy.id);
    }

    const actionsCount = def.mechanics?.doubleTurn ? 2 : 1;

    for (let actionIdx = 0; actionIdx < actionsCount; actionIdx++) {
      const liveActor = findCombatant(enemy.id);
      if (!liveActor || liveActor.hp <= 0) break;
      if (get().allies.every((a) => a.hp <= 0)) break;

      if (actionIdx > 0) {
        await delay(320);
        spawnDamagePopup(
          liveActor.position,
          '2ª AÇÃO!',
          'crit',
          liveActor.hudHeight + 0.1
        );
      }

      // 1. If a Telegraphed Attack is pending -> release it now!
      if (liveActor.telegraphedAttack) {
        const tg = liveActor.telegraphedAttack;
        const tgSkill =
          def.skills.find((s) => s.id === tg.skillId || s.name === tg.skillName) ??
          def.skills[0];
        const wasInterrupted =
          Boolean(tg.interruptDamageThreshold) &&
          tg.accumulatedDamage >= (tg.interruptDamageThreshold ?? 0);

        updateCombatant(liveActor.id, (c) => ({
          ...c,
          isCharging: false,
          chargingWarning: undefined,
          telegraphedAttack: null,
          statuses: removeStatus(removeStatus(c.statuses, 'subterraneo'), 'no_ar'),
        }));
        if (liveActor.isBoss) {
          set({ bossChargingWarning: null });
        }

        if (tgSkill) {
          await executeEnemySkillAction(
            findCombatant(liveActor.id) ?? liveActor,
            tgSkill,
            def,
            {
              isTelegraphRelease: true,
              lockedTargetId: tg.targetId,
              interruptedReductionPct: wasInterrupted
                ? tg.reducedDamagePct ?? 0.4
                : 0,
            }
          );
        }
        continue;
      }

      // 2. Pick best available skill from def.skills
      const isPhase2 = liveActor.bossPhase === 2;
      const aliveEnemiesCount = get().enemies.filter((e) => e.hp > 0).length;

      let chosenSkill: EnemySkillDefinition | undefined;

      // Priority A: Periodic everyNTurns skill (prefer Phase 2 skill first when in Phase 2)
      chosenSkill = def.skills.find((sk) => {
        if (sk.phase2Only && !isPhase2) return false;
        if (!sk.everyNTurns) return false;
        return turnNum % sk.everyNTurns === 0;
      });

      // Priority B: Summon when alone (Rainha Aracnídea)
      if (!chosenSkill) {
        chosenSkill = def.skills.find((sk) => {
          if (sk.phase2Only && !isPhase2) return false;
          if (!sk.summonOnlyWhenAlone) return false;
          if (aliveEnemiesCount > 1) return false;
          return (liveActor.skillCooldowns[sk.id] ?? 0) <= 0;
        });
      }

      // Priority C: Non-basic ready cooldown skills (skip healing if all allies > 85% HP)
      if (!chosenSkill) {
        const readySpecials = def.skills.filter((sk) => {
          if (sk.phase2Only && !isPhase2) return false;
          if (sk.everyNTurns) return false;
          if (sk.summonOnlyWhenAlone && aliveEnemiesCount > 1) return false;
          if (!sk.cooldown) return false;
          if ((liveActor.skillCooldowns[sk.id] ?? 0) > 0) return false;
          if (
            sk.damageType === 'support' &&
            sk.flatHeal &&
            !sk.flatShield &&
            !sk.allyStatus
          ) {
            const injured = get().enemies.some(
              (e) => e.hp > 0 && e.hp < e.maxHp * 0.85
            );
            if (!injured) return false;
          }
          if (sk.grantsGeodeShield && liveActor.shield > 0) return false;
          if (sk.grantsLavaArmor && liveActor.shield > 0) return false;
          if (sk.grantsExplosiveShield && liveActor.shield > 0) return false;
          return true;
        });
        if (readySpecials.length > 0) {
          // For Hidra doubleTurn, alternate cleanly; otherwise pick first ready special
          chosenSkill = readySpecials[0];
        }
      }

      // Priority D: Basic / filler skill (alternate on doubleTurn!)
      if (!chosenSkill) {
        const basics = def.skills.filter(
          (sk) => !sk.phase2Only && !sk.everyNTurns && !sk.cooldown
        );
        if (basics.length > 0) {
          chosenSkill = basics[(turnNum + actionIdx) % basics.length];
        } else {
          chosenSkill = def.skills[def.skills.length - 1];
        }
      }

      if (chosenSkill) {
        await executeEnemySkillAction(liveActor, chosenSkill, def);
        finalizeTurnCooldowns(liveActor.id, chosenSkill.id);
      }
    }

    await checkOutcomeAndContinue();
  }

  async function runEnemyAiTurn(enemy: BattleCombatant) {
    try {
      await runEnemyAiTurnInner(enemy);
    } catch (err) {
      console.error(`[EnemyAI] Erro no turno de '${enemy.name}' (${enemy.id}). Executando ataque básico de segurança:`, err);
      try {
        const aliveAllies = get().allies.filter((a) => a.hp > 0);
        const groundedAllies = aliveAllies.filter(
          (a) => !a.statuses.some((st) => st.type === 'no_ar')
        );
        const pool = groundedAllies.length > 0 ? groundedAllies : aliveAllies;
        const target =
          pool.length > 0
            ? pool[Math.floor(Math.random() * pool.length)]
            : undefined;
        if (target && !target.statuses.some((st) => st.type === 'no_ar')) {
          const power = getEffectiveAttackerPower(enemy, false);
          const dmg = calculateDamage(power, 1.0, false, target, false);
          if (getMpBridge().isMultiplayer()) {
            recordedActionMeta = {
              actorId: enemy.id,
              targetIds: [target.id],
              animationType: 'melee_slash',
              vfxColor: '#f87171',
            };
          }
          sound.playHit(false);
          applyEnemyHitToHero(target, dmg, false, enemy);
          set((s) => ({
            combatLog: [
              ...s.combatLog,
              makeLog(`${enemy.name} atacou ${target.name} (-${dmg}).`, 'enemy'),
            ].slice(-30),
          }));
        } else {
          if (getMpBridge().isMultiplayer()) {
            recordedActionMeta = {
              actorId: enemy.id,
              targetIds: [enemy.id],
              animationType: 'shield',
              vfxColor: '#94a3b8',
            };
          }
          set((s) => ({
            combatLog: [
              ...s.combatLog,
              makeLog(`${enemy.name} passou o turno sem alvo válido.`, 'enemy'),
            ].slice(-30),
          }));
        }
      } catch (fallbackErr) {
        console.error('[EnemyAI] Falha no fallback de ataque básico:', fallbackErr);
      }
      finalizeTurnCooldowns(enemy.id);
      await checkOutcomeAndContinue();
    }
  }

  async function runEnemyAiTurnInner(enemy: BattleCombatant) {
    const preAliveEnemiesCount = get().enemies.filter((e) => e.hp > 0).length;
    await delay(preAliveEnemiesCount >= 4 ? 150 : 260);
    set({ phase: 'EXECUTING_ANIMATION' });

    const aliveAllies = get().allies.filter((a) => a.hp > 0);
    const aliveEnemies = get().enemies.filter((e) => e.hp > 0);
    if (aliveAllies.length === 0) {
      await checkOutcomeAndContinue();
      return;
    }

    // Bestiário completo da campanha: executa o motor data-driven para os 40 inimigos!
    const enemyDef = getEnemyDef(enemy.enemyId);
    if (enemyDef) {
      await runDataDrivenEnemyTurn(enemy, enemyDef);
      return;
    }

    const turnNum = enemy.aiTurnCount + 1;
    updateCombatant(enemy.id, (c) => ({ ...c, aiTurnCount: turnNum }));

    const pattern = enemy.aiPattern ?? 'rat_fast';

    // BOSS GUARDIÃO ANCIÃO
    if (pattern === 'boss_guardian') {
      const freshBoss = findCombatant(enemy.id) ?? enemy;

      if (get().bossPhase === 1 && freshBoss.hp < freshBoss.maxHp * 0.5) {
        sound.playMagic();
        const boostedAtk = Math.round(freshBoss.atk * 1.2);
        const boostedMag = Math.round(freshBoss.mag * 1.2);
        set({ bossPhase: 2 });
        await playChoreographedAction({
          actor: freshBoss,
          type: 'heal_buff',
          targets: [freshBoss.position],
          color: '#fbbf24',
          shakeOnImpact: 0.28,
          onImpact: () => {
            updateCombatant(freshBoss.id, (c) => ({
              ...c,
              atk: boostedAtk,
              mag: boostedMag,
              statuses: cleanseAllDebuffs(c.statuses),
            }));
            spawnDamagePopup(
              freshBoss.position,
              'FASE 2! +20% ATK/MAG',
              'crit',
              3.45
            );
            set((s) => ({
              combatLog: [
                ...s.combatLog,
                makeLog(
                  `FASE 2! ${freshBoss.name} purificou todos os debuffs e ganhou +20% ATK e MAG!`,
                  'enemy'
                ),
              ].slice(-30),
            }));
          },
        });
      }

      const activeBoss = findCombatant(enemy.id) ?? freshBoss;

      if (activeBoss.isCharging) {
        sound.playMagic();
        set({ bossChargingWarning: null });
        updateCombatant(activeBoss.id, (c) => ({
          ...c,
          isCharging: false,
          chargingWarning: undefined,
        }));

        const hasProvoker = aliveAllies.some((a) =>
          a.statuses.some((st) => st.type === 'provocar')
        );
        const magPower = getEffectiveAttackerPower(activeBoss, true);

        await playChoreographedAction({
          actor: activeBoss,
          type: 'magic_aoe',
          targets: aliveAllies.map((a) => a.position),
          color: '#34d399',
          shakeOnImpact: 0.36,
          onImpact: () => {
            sound.playHit(true);
            for (const ally of aliveAllies) {
              const liveAlly = findCombatant(ally.id) ?? ally;
              const isCrit = Math.random() < activeBoss.crit;
              const dmg = calculateDamage(
                magPower,
                1.45,
                true,
                liveAlly,
                isCrit,
                { extraMult: hasProvoker ? 0.8 : 1.0 }
              );
              applyEnemyHitToHero(liveAlly, dmg, isCrit, activeBoss);
            }
            set((s) => ({
              combatLog: [
                ...s.combatLog,
                makeLog(
                  `${activeBoss.name} liberou FÚRIA DA FLORESTA em toda a equipe${
                    hasProvoker ? ' (contida por Provocar!)' : '!'
                  }`,
                  'enemy'
                ),
              ].slice(-30),
            }));
          },
        });
        finalizeTurnCooldowns(activeBoss.id);
        await checkOutcomeAndContinue();
        return;
      }

      if (turnNum % 3 === 0) {
        const warning = 'Carregando Fúria da Floresta!';
        sound.playMagic();
        await playChoreographedAction({
          actor: activeBoss,
          type: 'shield',
          targets: [activeBoss.position],
          color: '#f59e0b',
          shakeOnImpact: 0.16,
          onImpact: () => {
            set({ bossChargingWarning: warning });
            updateCombatant(activeBoss.id, (c) => ({
              ...c,
              isCharging: true,
              chargingWarning: warning,
            }));
            spawnDamagePopup(activeBoss.position, warning, 'crit', 3.4);
            set((s) => ({
              combatLog: [
                ...s.combatLog,
                makeLog(
                  `ALERTA: ${activeBoss.name} está ${warning} Use Foco, Escudo ou Provocar!`,
                  'enemy'
                ),
              ].slice(-30),
            }));
          },
        });
        finalizeTurnCooldowns(activeBoss.id);
        await checkOutcomeAndContinue();
        return;
      }

      const useMagic = turnNum % 2 === 0;
      const target = pickHeroTargetForEnemy(useMagic);
      if (target) {
        if (useMagic) sound.playMagic();
        else sound.playAttack();

        await playChoreographedAction({
          actor: activeBoss,
          type: useMagic ? 'magic_bolt' : 'heavy_slam',
          targets: [target.position],
          color: useMagic ? '#34d399' : '#f59e0b',
          shakeOnImpact: useMagic ? 0.14 : 0.3,
          onImpact: () => {
            const liveTarget = findCombatant(target.id) ?? target;
            const power = getEffectiveAttackerPower(activeBoss, useMagic);
            const isCrit = Math.random() < activeBoss.crit;
            const dmg = calculateDamage(power, 1.15, useMagic, liveTarget, isCrit);
            sound.playHit(isCrit);
            applyEnemyHitToHero(liveTarget, dmg, isCrit, activeBoss);
            set((s) => ({
              combatLog: [
                ...s.combatLog,
                makeLog(
                  `${activeBoss.name} usou ${
                    useMagic ? 'Pulso Cristalino' : 'Esmagamento Ancestral'
                  } em ${liveTarget.name} (-${dmg}).`,
                  'enemy'
                ),
              ].slice(-30),
            }));
          },
        });
      }
      finalizeTurnCooldowns(activeBoss.id);
      await checkOutcomeAndContinue();
      return;
    }

    // FADA ILUSÓRIA: Orbe Mágico 1.15x MAG; a cada 3 turnos cura aliado ferido ou aplica Hex no herói com mais HP
    if (pattern === 'fairy_support') {
      if (turnNum % 3 === 0) {
        const mostInjured = [...aliveEnemies].sort(
          (a, b) => a.hp / a.maxHp - b.hp / b.maxHp
        )[0];

        if (mostInjured && mostInjured.hp < mostInjured.maxHp * 0.85) {
          sound.playMagic();
          await playChoreographedAction({
            actor: enemy,
            type: 'heal_buff',
            targets: [mostInjured.position],
            color: '#34d399',
            onImpact: () => {
              const healAmt = Math.max(8, Math.round(enemy.mag * 1.25));
              updateCombatant(mostInjured.id, (c) => ({
                ...c,
                hp: Math.min(c.maxHp, c.hp + healAmt),
              }));
              spawnDamagePopup(
                mostInjured.position,
                `+${healAmt}`,
                'heal',
                mostInjured.hudHeight * 0.8
              );
              set((s) => ({
                combatLog: [
                  ...s.combatLog,
                  makeLog(
                    `${enemy.name} usou Cura Feérica em ${mostInjured.name} (+${healAmt} HP).`,
                    'enemy'
                  ),
                ].slice(-30),
              }));
            },
          });
          finalizeTurnCooldowns(enemy.id);
          await checkOutcomeAndContinue();
          return;
        }

        // Hex (-25% DEF/RES) no herói com mais HP (respeitando Provocar)
        const target = pickHeroTargetForEnemy(true, 'highest_hp');
        if (target) {
          sound.playMagic();
          await playChoreographedAction({
            actor: enemy,
            type: 'magic_bolt',
            targets: [target.position],
            color: '#a855f7',
            onImpact: () => {
              const liveTarget = findCombatant(target.id) ?? target;
              const magPow = getEffectiveAttackerPower(enemy, true);
              const dmg = calculateDamage(magPow, 0.9, true, liveTarget, false);
              sound.playHit(false);
              applyEnemyHitToHero(liveTarget, dmg, false, enemy, 'Hex');
              updateCombatant(liveTarget.id, (c) => ({
                ...c,
                statuses: addOrRefreshStatus(c.statuses, 'hex', 2),
              }));
              set((s) => ({
                combatLog: [
                  ...s.combatLog,
                  makeLog(
                    `${enemy.name} lançou Hex em ${liveTarget.name} (-${dmg} HP, -25% DEF/RES).`,
                    'enemy'
                  ),
                ].slice(-30),
              }));
            },
          });
          finalizeTurnCooldowns(enemy.id);
          await checkOutcomeAndContinue();
          return;
        }
      }

      const target = pickHeroTargetForEnemy(true);
      if (target) {
        sound.playMagic();
        await playChoreographedAction({
          actor: enemy,
          type: 'magic_bolt',
          targets: [target.position],
          color: '#38bdf8',
          onImpact: () => {
            const liveTarget = findCombatant(target.id) ?? target;
            const magPow = getEffectiveAttackerPower(enemy, true);
            const isCrit = Math.random() < enemy.crit;
            const dmg = calculateDamage(magPow, 1.15, true, liveTarget, isCrit);
            sound.playHit(isCrit);
            applyEnemyHitToHero(liveTarget, dmg, isCrit, enemy);
            set((s) => ({
              combatLog: [
                ...s.combatLog,
                makeLog(
                  `${enemy.name} lançou Orbe Mágico em ${liveTarget.name} (-${dmg}).`,
                  'enemy'
                ),
              ].slice(-30),
            }));
          },
        });
      }
      finalizeTurnCooldowns(enemy.id);
      await checkOutcomeAndContinue();
      return;
    }

    // PEDRINHA RÚNICA: Golpe Pesado 1.35x ATK (CD 2); intermediários: Fortaleza Rúnica ou ataque básico 1.05x ATK
    if (pattern === 'golem_tank') {
      const liveGolem = findCombatant(enemy.id) ?? enemy;
      const heavySlamCd = liveGolem.skillCooldowns['golpe_pesado'] ?? 0;

      if (heavySlamCd <= 0) {
        const target = pickHeroTargetForEnemy(false);
        if (target) {
          updateCombatant(enemy.id, (c) => ({
            ...c,
            skillCooldowns: { ...c.skillCooldowns, golpe_pesado: 2 },
          }));
          sound.playAttack();
          await playChoreographedAction({
            actor: liveGolem,
            type: 'heavy_slam',
            targets: [target.position],
            color: '#f97316',
            shakeOnImpact: 0.25,
            onImpact: () => {
              const liveTarget = findCombatant(target.id) ?? target;
              const atkPow = getEffectiveAttackerPower(liveGolem, false);
              const isCrit = Math.random() < liveGolem.crit;
              const dmg = calculateDamage(atkPow, 1.35, false, liveTarget, isCrit);
              sound.playHit(isCrit);
              applyEnemyHitToHero(liveTarget, dmg, isCrit, liveGolem);
              set((s) => ({
                combatLog: [
                  ...s.combatLog,
                  makeLog(
                    `${liveGolem.name} desferiu Golpe Pesado em ${liveTarget.name} (-${dmg}).`,
                    'enemy'
                  ),
                ].slice(-30),
              }));
            },
          });
        }
        finalizeTurnCooldowns(enemy.id, 'golpe_pesado');
        await checkOutcomeAndContinue();
        return;
      }

      const hasFortress = liveGolem.statuses.some((s) => s.type === 'def_up');
      if (!hasFortress) {
        sound.playFocus();
        await playChoreographedAction({
          actor: liveGolem,
          type: 'shield',
          targets: [liveGolem.position],
          color: '#2dd4bf',
          onImpact: () => {
            const shieldGain = Math.round(liveGolem.maxHp * 0.25);
            updateCombatant(liveGolem.id, (c) => ({
              ...c,
              shield: c.shield + shieldGain,
              statuses: addOrRefreshStatus(
                addOrRefreshStatus(c.statuses, 'escudo', 2),
                'def_up',
                2
              ),
            }));
            spawnDamagePopup(
              liveGolem.position,
              `+${shieldGain} Escudo`,
              'shield',
              liveGolem.hudHeight * 0.82
            );
            set((s) => ({
              combatLog: [
                ...s.combatLog,
                makeLog(
                  `${liveGolem.name} ativou Fortaleza Rúnica (+${shieldGain} Escudo e +30% DEF).`,
                  'enemy'
                ),
              ].slice(-30),
            }));
          },
        });
        finalizeTurnCooldowns(enemy.id);
        await checkOutcomeAndContinue();
        return;
      }

      // Intermediate basic attack (1.05x ATK)
      const target = pickHeroTargetForEnemy(false);
      if (target) {
        sound.playAttack();
        await playChoreographedAction({
          actor: liveGolem,
          type: 'melee_slash',
          targets: [target.position],
          color: '#94a3b8',
          onImpact: () => {
            const liveTarget = findCombatant(target.id) ?? target;
            const atkPow = getEffectiveAttackerPower(liveGolem, false);
            const isCrit = Math.random() < liveGolem.crit;
            const dmg = calculateDamage(atkPow, 1.05, false, liveTarget, isCrit);
            sound.playHit(isCrit);
            applyEnemyHitToHero(liveTarget, dmg, isCrit, liveGolem);
            set((s) => ({
              combatLog: [
                ...s.combatLog,
                makeLog(
                  `${liveGolem.name} golpeou ${liveTarget.name} (-${dmg}).`,
                  'enemy'
                ),
              ].slice(-30),
            }));
          },
        });
      }
      finalizeTurnCooldowns(enemy.id);
      await checkOutcomeAndContinue();
      return;
    }

    // RATO DA CLAREIRA: Mordida Voraz (CD 2, 1.25x ATK + 60% Sangramento 7% HP/t por 2t) ou básico 1.0x ATK + 35% Sangramento
    const liveRat = findCombatant(enemy.id) ?? enemy;
    const vorazReady = (liveRat.skillCooldowns['mordida_voraz'] ?? 0) <= 0;
    const target = pickHeroTargetForEnemy(false);
    let ratUsedSkill: string | undefined;

    if (target) {
      if (vorazReady) {
        ratUsedSkill = 'mordida_voraz';
        updateCombatant(enemy.id, (c) => ({
          ...c,
          skillCooldowns: { ...c.skillCooldowns, mordida_voraz: 2 },
        }));
      }

      const mult = vorazReady ? 1.25 : 1.0;
      const bleedChance = vorazReady ? 0.6 : 0.35;

      sound.playAttack();
      await playChoreographedAction({
        actor: liveRat,
        type: 'melee_slash',
        targets: [target.position],
        color: vorazReady ? '#dc2626' : '#f87171',
        shakeOnImpact: vorazReady ? 0.14 : 0,
        onImpact: () => {
          const liveTarget = findCombatant(target.id) ?? target;
          const atkPow = getEffectiveAttackerPower(liveRat, false);
          const isCrit = Math.random() < liveRat.crit;
          const dmg = calculateDamage(atkPow, mult, false, liveTarget, isCrit);
          const applyBleed = Math.random() < bleedChance;
          sound.playHit(isCrit);
          applyEnemyHitToHero(
            liveTarget,
            dmg,
            isCrit,
            liveRat,
            applyBleed ? 'Sangra' : ''
          );
          if (applyBleed) {
            updateCombatant(liveTarget.id, (c) => ({
              ...c,
              statuses: addOrRefreshStatus(c.statuses, 'sangramento', 2),
            }));
          }
          set((s) => ({
            combatLog: [
              ...s.combatLog,
              makeLog(
                `${liveRat.name} usou ${
                  vorazReady ? 'Mordida Voraz' : 'Mordida Rápida'
                } em ${liveTarget.name} (-${dmg}${
                  isCrit ? ' CRIT!' : ''
                }${applyBleed ? ' + Sangramento' : ''}).`,
                'enemy'
              ),
            ].slice(-30),
          }));
        },
      });
    }
    finalizeTurnCooldowns(enemy.id, ratUsedSkill);
    await checkOutcomeAndContinue();
  }

  // Execute Player Skill (All 10 Base Classes + 30 Mastery Skills + 80 Evolution Skills + 20 Passives!)
  async function executePlayerSkill(skill: CombatSkill, targetId?: string) {
    const { run, activeCombatantId } = get();
    const actor = findCombatant(activeCombatantId);
    if (!run || !actor || actor.team !== 'ally') return;
    if (actor.mana < skill.manaCost) return;
    if ((actor.skillCooldowns[skill.id] ?? 0) > 0) return;

    set({
      phase: 'EXECUTING_ANIMATION',
      pendingSkillId: null,
      pendingTargetTeam: null,
      itemsMenuOpen: false,
    });

    const weaponBonuses =
      actor.id === 'ally-main'
        ? getWeaponBonuses(run.inventoryJson)
        : { atk: 0, def: 0, mag: 0 };

    const paladinBoost = actor.evolutionPassiveId === 'paladino_luz' ? 1.15 : 1.0;
    const isHighPriest =
      actor.evolutionPassiveId === 'sumo_sacerdote_escudo_excesso';

    // Helper: apply heal respecting Cura Reduzida, Paladino +15%, and Sumo Sacerdote overheal->Shield (up to 20% Max HP)!
    const applyHeroHealWithPassives = (
      targetUnit: BattleCombatant,
      rawHeal: number
    ): { healed: number; excessShield: number } => {
      const scaled = Math.max(1, Math.round(rawHeal * paladinBoost));
      const { actualHeal, overheal } = applyIncomingHeal(targetUnit, scaled);
      let excessShield = 0;
      if (isHighPriest && overheal > 0) {
        const cap = Math.round(targetUnit.maxHp * 0.2);
        excessShield = Math.min(cap, overheal);
      }
      updateCombatant(targetUnit.id, (c) => ({
        ...c,
        hp: Math.min(c.maxHp, c.hp + actualHeal),
        shield: c.shield + excessShield,
        statuses:
          excessShield > 0
            ? addOrRefreshStatus(c.statuses, 'escudo', 2, actor.id, {
                casterPassiveId: actor.evolutionPassiveId,
              })
            : c.statuses,
      }));
      return { healed: actualHeal, excessShield };
    };

    // Self HP cost (Golpe Temerário, Pacto de Sangue, Desprezo à Dor, Frenesi Incontrolável)
    const selfHpCost = skill.selfHpCostPct
      ? Math.max(1, Math.floor(actor.hp * skill.selfHpCostPct))
      : 0;

    // Cronomante passive: every 3 skills cast reduces all own cooldowns by 1t!
    const nextCronoCount =
      actor.evolutionPassiveId === 'cronomante_fluxo_temporal'
        ? (actor.cronoSkillCounter ?? 0) + 1
        : actor.cronoSkillCounter ?? 0;
    const cronoProc =
      actor.evolutionPassiveId === 'cronomante_fluxo_temporal' &&
      nextCronoCount >= 3;

    // Coração do Vazio exclusive passive: -1 CD on the first ultimate (cooldown >= 3 or milestone) used per combat!
    const actorPassives = getHeroEquipmentPassives(actor.equipment);
    const isUltimateSkill = skill.cooldown >= 3 || Boolean(skill.isMilestone);
    const voidHeartProc =
      actorPassives.has('coracao_vazio_ult_cd') &&
      isUltimateSkill &&
      !actor.firstUltCdReduced &&
      skill.cooldown > 0;
    const effectiveSkillCd = voidHeartProc
      ? Math.max(0, skill.cooldown - 1)
      : skill.cooldown;

    updateCombatant(actor.id, (c) => {
      let nextCds: Record<string, number> =
        effectiveSkillCd > 0
          ? { ...c.skillCooldowns, [skill.id]: effectiveSkillCd }
          : { ...c.skillCooldowns };
      const extraReduction =
        (skill.reduceOwnCooldowns ?? 0) + (cronoProc ? 1 : 0);
      if (extraReduction > 0) {
        const reduced: Record<string, number> = {};
        for (const [k, v] of Object.entries(nextCds)) {
          if (k === skill.id) {
            reduced[k] = v;
          } else if (v - extraReduction > 0) {
            reduced[k] = v - extraReduction;
          }
        }
        nextCds = reduced;
      }
      return {
        ...c,
        hp: selfHpCost > 0 ? Math.max(1, c.hp - selfHpCost) : c.hp,
        mana: Math.max(0, c.mana - skill.manaCost),
        skillCooldowns: nextCds,
        cronoSkillCounter: cronoProc ? 0 : nextCronoCount,
        firstUltCdReduced: voidHeartProc ? true : c.firstUltCdReduced,
      };
    });

    if (voidHeartProc) {
      spawnDamagePopup(
        actor.position,
        'Coração do Vazio (-1 CD!)',
        'shield',
        actor.hudHeight + 0.3
      );
    }

    if (selfHpCost > 0) {
      spawnDamagePopup(
        actor.position,
        `-${selfHpCost} HP (Sacrifício)`,
        'status',
        actor.hudHeight * 0.9
      );
    }
    if (cronoProc) {
      spawnDamagePopup(
        actor.position,
        'Fluxo Temporal (-1t CD!)',
        'shield',
        actor.hudHeight + 0.25
      );
    }

    // 0. DRAGOON JUMP DELAY (Salto Dracônico: rises airborne, untargetable until landing next turn!)
    if (skill.jumpDelay) {
      const aliveEnemies = get().enemies.filter((e) => e.hp > 0);
      const lockedTarget =
        aliveEnemies.find((e) => e.id === targetId) ?? aliveEnemies[0];
      sound.playFocus();
      await playChoreographedAction({
        actor,
        type: 'heal_buff',
        targets: [actor.position],
        color: skill.vfxColor,
        onImpact: () => {
          updateCombatant(actor.id, (c) => ({
            ...c,
            statuses: addOrRefreshStatus(c.statuses, 'no_ar', 2, actor.id),
            pendingJumpAttack: lockedTarget
              ? { targetId: lockedTarget.id, skill }
              : null,
            tookDamageSinceLastTurn: false,
          }));
          spawnDamagePopup(
            actor.position,
            'NO AR! (Salto)',
            'shield',
            actor.hudHeight * 0.9
          );
          set((s) => ({
            combatLog: [
              ...s.combatLog,
              makeLog(
                `${actor.name} saltou aos céus com ${skill.name}! Inatingível até cair sobre ${
                  lockedTarget?.name ?? 'o alvo'
                } no próximo turno.`,
                'hero'
              ),
            ].slice(-30),
          }));
        },
      });
      finalizeTurnCooldowns(actor.id, skill.id);
      triggerMalakorVoidEcho();
      await triggerSphinxManaPunishIfMarked(actor, skill.manaCost);
      await checkOutcomeAndContinue();
      return;
    }

    // 1. SELF SKILL (Provocar & Bastião, Baluarte, Bomba de Fumaça, Postura de Lança, Grito de Sangue, Pacto de Sangue, etc.)
    if (skill.targetType === 'self') {
      sound.playFocus();
      await playChoreographedAction({
        actor,
        type: skill.animationType,
        targets: [actor.position],
        color: skill.vfxColor,
        onImpact: () => {
          const magPow = getEffectiveAttackerPower(actor, true, weaponBonuses);
          let shieldGain = 0;
          if (skill.shieldFromMaxHpPct) {
            shieldGain += Math.round(actor.maxHp * skill.shieldFromMaxHpPct);
          }
          if (skill.shieldFromDefMult) {
            shieldGain += Math.round(actor.def * skill.shieldFromDefMult);
          }
          if (skill.shieldFromMagMult) {
            shieldGain += Math.round(magPow * skill.shieldFromMagMult);
          }
          if (shieldGain > 0) {
            shieldGain = Math.round(shieldGain * paladinBoost);
          }

          updateCombatant(actor.id, (c) => {
            let st = c.statuses;
            const dur = skill.statusTurns ?? 2;
            if (skill.appliesStatus) {
              st = addOrRefreshStatus(st, skill.appliesStatus, dur, actor.id, {
                counterAtkMult: skill.counterAtkMult,
                casterPassiveId: actor.evolutionPassiveId,
              });
            }
            if (skill.secondaryStatus) {
              st = addOrRefreshStatus(
                st,
                skill.secondaryStatus,
                dur,
                actor.id,
                { casterPassiveId: actor.evolutionPassiveId }
              );
            }
            if (shieldGain > 0) {
              st = addOrRefreshStatus(st, 'escudo', dur, actor.id, {
                casterPassiveId: actor.evolutionPassiveId,
              });
            }
            return {
              ...c,
              shield: c.shield + shieldGain,
              mana: skill.manaRestoreOnCast
                ? Math.min(c.maxMana, c.mana + skill.manaRestoreOnCast)
                : c.mana,
              statuses: st,
              tookDamageSinceLastTurn: false,
            };
          });

          const selfParts: string[] = [];
          if (shieldGain > 0) selfParts.push(`+${shieldGain} Escudo`);
          if (skill.manaRestoreOnCast)
            selfParts.push(`+${skill.manaRestoreOnCast} MP`);
          if (skill.appliesStatus)
            selfParts.push(STATUS_LABELS[skill.appliesStatus]);
          if (skill.secondaryStatus)
            selfParts.push(STATUS_LABELS[skill.secondaryStatus]);

          spawnDamagePopup(
            actor.position,
            selfParts[0] ?? `${skill.name}!`,
            'shield',
            actor.hudHeight * 0.85
          );
          set((s) => ({
            combatLog: [
              ...s.combatLog,
              makeLog(
                `${actor.name} usou ${skill.name}: ${selfParts.join(', ')}!`,
                'hero'
              ),
            ].slice(-30),
          }));
          syncRunFromAllies();
        },
      });
      finalizeTurnCooldowns(actor.id, skill.id);
      triggerMalakorVoidEcho();
      await triggerSphinxManaPunishIfMarked(actor, skill.manaCost);
      await checkOutcomeAndContinue();
      return;
    }

    // 2. SINGLE ALLY SUPPORT (Luz Restauradora, Juramento, Bênção do Zelo, Tônico Revigorante, Milagre, Aceleração, Elixir de Mutação)
    if (skill.targetType === 'single_ally') {
      sound.playMagic();
      const aliveAllies = get().allies.filter((a) => a.hp > 0);
      const target =
        aliveAllies.find((a) => a.id === targetId) ??
        [...aliveAllies].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (target) {
        await playChoreographedAction({
          actor,
          type: skill.animationType,
          targets: [target.position],
          color: skill.vfxColor,
          onImpact: () => {
            const magPow = getEffectiveAttackerPower(actor, true, weaponBonuses);
            const parts: string[] = [];

            if (skill.healMultiplier) {
              const rawHeal = Math.max(
                8,
                Math.round(magPow * skill.healMultiplier)
              );
              const liveT = findCombatant(target.id) ?? target;
              const { healed, excessShield } = applyHeroHealWithPassives(
                liveT,
                rawHeal
              );

              let removedName: string | null = null;
              if (skill.cleanseAllDebuffs) {
                updateCombatant(target.id, (c) => ({
                  ...c,
                  statuses: cleanseAllDebuffs(c.statuses),
                }));
                removedName = 'Debuffs';
              } else if (skill.cleanseDebuff) {
                updateCombatant(target.id, (c) => {
                  const cleaned = cleanseOneDebuff(c.statuses);
                  removedName = cleaned.removedLabel;
                  return { ...c, statuses: cleaned.next };
                });
              }

              spawnDamagePopup(
                target.position,
                `+${healed}${excessShield > 0 ? ` (+${excessShield} Esc)` : ''}${
                  removedName ? ` (-${removedName})` : ''
                }`,
                'heal',
                target.hudHeight * 0.85
              );
              parts.push(
                `+${healed} HP${
                  excessShield > 0 ? ` +${excessShield} Escudo` : ''
                }${removedName ? ` (-${removedName})` : ''}`
              );
            }

            const dur = skill.statusTurns ?? 2;
            if (skill.appliesStatus) {
              updateCombatant(target.id, (c) => ({
                ...c,
                statuses: addOrRefreshStatus(
                  c.statuses,
                  skill.appliesStatus!,
                  dur,
                  actor.id,
                  { casterPassiveId: actor.evolutionPassiveId }
                ),
              }));
              parts.push(STATUS_LABELS[skill.appliesStatus]);
              if (!skill.healMultiplier) {
                spawnDamagePopup(
                  target.position,
                  `${STATUS_LABELS[skill.appliesStatus]}!`,
                  'shield',
                  target.hudHeight * 0.85
                );
              }
            }
            if (skill.secondaryStatus) {
              updateCombatant(target.id, (c) => ({
                ...c,
                statuses: addOrRefreshStatus(
                  c.statuses,
                  skill.secondaryStatus!,
                  dur,
                  actor.id,
                  { casterPassiveId: actor.evolutionPassiveId }
                ),
              }));
              parts.push(STATUS_LABELS[skill.secondaryStatus]);
            }

            if (skill.manaRestoreOnCast) {
              updateCombatant(target.id, (c) => ({
                ...c,
                mana: Math.min(c.maxMana, c.mana + skill.manaRestoreOnCast!),
              }));
              spawnDamagePopup(
                target.position,
                `+${skill.manaRestoreOnCast} MP`,
                'shield',
                target.hudHeight + 0.1
              );
              parts.push(`+${skill.manaRestoreOnCast} MP`);
            }

            if (skill.selfHealMaxHpPct) {
              const liveActor = findCombatant(actor.id) ?? actor;
              const rawSelf = Math.round(actor.maxHp * skill.selfHealMaxHpPct);
              const { healed } = applyHeroHealWithPassives(liveActor, rawSelf);
              spawnDamagePopup(
                actor.position,
                `+${healed}`,
                'heal',
                actor.hudHeight * 0.85
              );
              parts.push(`${actor.name} +${healed} HP`);
            }

            updateCombatant(actor.id, (c) => ({
              ...c,
              tookDamageSinceLastTurn: false,
            }));

            set((s) => ({
              combatLog: [
                ...s.combatLog,
                makeLog(
                  `${actor.name} usou ${skill.name} em ${target.name} (${parts.join(
                    ', '
                  )}).`,
                  'reward'
                ),
              ].slice(-30),
            }));
            syncRunFromAllies();
          },
        });
      }
      finalizeTurnCooldowns(actor.id, skill.id);
      triggerMalakorVoidEcho();
      await triggerSphinxManaPunishIfMarked(actor, skill.manaCost);
      await checkOutcomeAndContinue();
      return;
    }

    // 3. ALL ALLIES SUPPORT (Égide Sagrada, Prece da Alvorada, Balada da Coragem, Acorde Inspirador, Voto de Proteção, Sopro da Ressurreição, etc.)
    if (skill.targetType === 'all_allies') {
      sound.playMagic();
      const allParty = get().allies;
      const affectedAllies = skill.reviveHpPct
        ? allParty
        : allParty.filter((a) => a.hp > 0);
      await playChoreographedAction({
        actor,
        type: skill.animationType,
        targets: affectedAllies.map((a) => a.position),
        color: skill.vfxColor,
        onImpact: () => {
          const magPow = getEffectiveAttackerPower(actor, true, weaponBonuses);
          let shieldGain = 0;
          if (skill.shieldFromMagMult) {
            shieldGain += Math.max(6, Math.round(magPow * skill.shieldFromMagMult));
          }
          if (skill.shieldFromDefMult) {
            shieldGain += Math.max(6, Math.round(actor.def * skill.shieldFromDefMult));
          }
          if (shieldGain > 0) {
            shieldGain = Math.round(shieldGain * paladinBoost);
          }

          const rawHealGain = skill.healMultiplier
            ? Math.max(8, Math.round(magPow * skill.healMultiplier))
            : 0;
          const dur = skill.statusTurns ?? 2;

          for (const ally of affectedAllies) {
            const liveA = findCombatant(ally.id) ?? ally;
            const wasFallen = liveA.hp <= 0;

            if (wasFallen && skill.reviveHpPct) {
              const reviveHp = Math.max(
                1,
                Math.round(liveA.maxHp * skill.reviveHpPct)
              );
              updateCombatant(liveA.id, (c) => ({
                ...c,
                hp: reviveHp,
                statuses: cleanseAllDebuffs(c.statuses),
              }));
              spawnDamagePopup(
                liveA.position,
                `REVIVIDO +${reviveHp}`,
                'heal',
                liveA.hudHeight * 0.9
              );
              continue;
            }

            let healedAmt = 0;
            let excessShield = 0;
            if (rawHealGain > 0) {
              const res = applyHeroHealWithPassives(liveA, rawHealGain);
              healedAmt = res.healed;
              excessShield = res.excessShield;
            }

            updateCombatant(liveA.id, (c) => {
              let nextStatuses = skill.cleanseAllDebuffs
                ? cleanseAllDebuffs(c.statuses)
                : skill.cleanseDebuff
                ? cleanseOneDebuff(c.statuses).next
                : c.statuses;
              if (shieldGain > 0) {
                nextStatuses = addOrRefreshStatus(
                  nextStatuses,
                  'escudo',
                  dur,
                  actor.id,
                  { casterPassiveId: actor.evolutionPassiveId }
                );
              }
              if (skill.appliesStatus) {
                nextStatuses = addOrRefreshStatus(
                  nextStatuses,
                  skill.appliesStatus,
                  dur,
                  actor.id,
                  { casterPassiveId: actor.evolutionPassiveId }
                );
              }
              if (skill.secondaryStatus) {
                nextStatuses = addOrRefreshStatus(
                  nextStatuses,
                  skill.secondaryStatus,
                  dur,
                  actor.id,
                  { casterPassiveId: actor.evolutionPassiveId }
                );
              }
              return {
                ...c,
                shield: c.shield + shieldGain,
                mana: skill.manaRestoreOnCast
                  ? Math.min(c.maxMana, c.mana + skill.manaRestoreOnCast)
                  : c.mana,
                statuses: nextStatuses,
              };
            });

            if (healedAmt > 0) {
              spawnDamagePopup(
                liveA.position,
                `+${healedAmt}${
                  excessShield > 0 ? ` (+${excessShield} Esc)` : ''
                }`,
                'heal',
                liveA.hudHeight * 0.85
              );
            } else if (shieldGain > 0) {
              spawnDamagePopup(
                liveA.position,
                `+${shieldGain} Escudo`,
                'shield',
                liveA.hudHeight * 0.85
              );
            } else if (skill.manaRestoreOnCast) {
              spawnDamagePopup(
                liveA.position,
                `+${skill.manaRestoreOnCast} MP`,
                'shield',
                liveA.hudHeight * 0.85
              );
            } else if (skill.appliesStatus) {
              spawnDamagePopup(
                liveA.position,
                `${STATUS_LABELS[skill.appliesStatus]}!`,
                'shield',
                liveA.hudHeight * 0.85
              );
            }
          }

          // Optional selfStatus on all_allies skills (e.g. Paladino Voto de Proteção grants self Provocar!)
          updateCombatant(actor.id, (c) => ({
            ...c,
            statuses: skill.selfStatus
              ? addOrRefreshStatus(c.statuses, skill.selfStatus, dur, actor.id, {
                  casterPassiveId: actor.evolutionPassiveId,
                })
              : c.statuses,
            tookDamageSinceLastTurn: false,
          }));

          set((s) => ({
            combatLog: [
              ...s.combatLog,
              makeLog(
                `${actor.name} lançou ${skill.name} em toda a equipe${
                  rawHealGain ? ` (Cura)` : ''
                }${shieldGain ? ` (+${shieldGain} Escudo)` : ''}${
                  skill.manaRestoreOnCast ? ` (+${skill.manaRestoreOnCast} MP)` : ''
                }${
                  skill.appliesStatus
                    ? ` + ${STATUS_LABELS[skill.appliesStatus]}`
                    : ''
                }!`,
                'reward'
              ),
            ].slice(-30),
          }));
          syncRunFromAllies();
        },
      });
      finalizeTurnCooldowns(actor.id, skill.id);
      triggerMalakorVoidEcho();
      await triggerSphinxManaPunishIfMarked(actor, skill.manaCost);
      await checkOutcomeAndContinue();
      return;
    }

    // 4. OFFENSIVE SKILLS (single_enemy / all_enemies)
    const aliveEnemies = get().enemies.filter((e) => e.hp > 0);
    if (aliveEnemies.length === 0) {
      finalizeTurnCooldowns(actor.id, skill.id);
      await checkOutcomeAndContinue();
      return;
    }

    const targets =
      skill.targetType === 'all_enemies'
        ? aliveEnemies
        : [aliveEnemies.find((e) => e.id === targetId) ?? aliveEnemies[0]];

    const isMagic = skill.damageType === 'magic';
    if (isMagic || skill.manaCost >= 2) sound.playMagic();
    else sound.playAttack();

    const shakeStrength =
      skill.animationType === 'heavy_slam'
        ? 0.26
        : skill.animationType === 'magic_aoe'
        ? 0.22
        : 0;

    await playChoreographedAction({
      actor,
      type: skill.animationType,
      targets: targets.map((t) => t.position),
      color: skill.vfxColor,
      shakeOnImpact: shakeStrength,
      onImpact: () => {
        const power = getEffectiveAttackerPower(actor, isMagic, weaponBonuses);
        const vengeanceTriggered = Boolean(
          skill.vengeanceBonus && actor.tookDamageSinceLastTurn
        );
        const wasStealthed = actor.statuses.some(
          (s) => s.type === 'furtividade'
        );
        const hasCritUp = actor.statuses.some((s) => s.type === 'crit_up');
        const hasLifestealBuff = actor.statuses.some(
          (s) => s.type === 'roubo_vida'
        );

        // Mago Elemental passive: alternating Fire / Ice / Lightning grants +20% damage!
        const elemFlowTriggered = Boolean(
          actor.evolutionPassiveId === 'mago_elemental_fluxo' &&
            skill.element &&
            actor.lastElementUsed &&
            (skill.element === 'tri' || skill.element !== actor.lastElementUsed)
        );

        let baseExtraMult = vengeanceTriggered
          ? 1 + (skill.vengeanceBonus ?? 0)
          : 1.0;
        if (elemFlowTriggered) {
          baseExtraMult *= 1.2;
        }
        // Berserker missing HP ratio (Fúria Dilacerante / Apocalipse Carmesim)
        if (skill.missingHpDamageRatio) {
          const missingPct = Math.max(
            0,
            (actor.maxHp - actor.hp) / Math.max(1, actor.maxHp)
          );
          baseExtraMult *= 1 + missingPct * skill.missingHpDamageRatio;
        }

        let totalDamageDealt = 0;
        let anyCrit = false;
        let anyKill = false;
        const logParts: string[] = [];
        const now = performance.now();

        for (const target of targets) {
          const liveTarget = findCombatant(target.id) ?? target;

          // Subterrâneo (Topeira Blindada) / No Ar (Wyvern): completely untargetable!
          if (
            liveTarget.statuses.some(
              (s) => s.type === 'subterraneo' || s.type === 'no_ar'
            )
          ) {
            spawnDamagePopup(
              liveTarget.position,
              'INATINGÍVEL!',
              'status',
              liveTarget.hudHeight * 0.88
            );
            logParts.push(`${liveTarget.name} (Inatingível!)`);
            continue;
          }

          // Miragem (Elemental de Duna): +25% esquiva!
          if (
            liveTarget.statuses.some((s) => s.type === 'miragem') &&
            Math.random() < 0.25
          ) {
            spawnDamagePopup(
              liveTarget.position,
              'MIRAGEM! ESQUIVOU!',
              'shield',
              liveTarget.hudHeight * 0.88
            );
            logParts.push(`${liveTarget.name} (Miragem!)`);
            continue;
          }

          // Cegueira on attacker: 35% chance to miss with "ERROU!"
          if (
            actor.statuses.some((s) => s.type === 'cegueira') &&
            Math.random() < 0.35
          ) {
            spawnDamagePopup(
              liveTarget.position,
              'ERROU!',
              'status',
              liveTarget.hudHeight * 0.85
            );
            logParts.push(`${liveTarget.name} (ERROU!)`);
            continue;
          }

          // Bonus CRIT sources: Marcado (+25%), skill bonusCritChance, Furtividade (+30%), crit_up (+20%), Assassino <50% HP (+25%)
          const markedCritBonus = liveTarget.statuses.some(
            (s) => s.type === 'marcado'
          )
            ? 0.25
            : 0;
          const stealthCritBonus = wasStealthed ? 0.3 : 0;
          const buffCritBonus = hasCritUp && !wasStealthed ? 0.2 : 0;
          const assassinCritBonus =
            actor.evolutionPassiveId === 'assassino_execucao' &&
            liveTarget.hp < liveTarget.maxHp * 0.5
              ? 0.25
              : 0;

          const totalCritChance = Math.min(
            0.95,
            actor.crit +
              markedCritBonus +
              (skill.bonusCritChance ?? 0) +
              stealthCritBonus +
              buffCritBonus +
              assassinCritBonus
          );
          const isCrit = Math.random() < totalCritChance;
          if (isCrit) anyCrit = true;

          // Conditional multipliers
          const executeCondition =
            Boolean(skill.executeBonus) &&
            (liveTarget.hp < liveTarget.maxHp * 0.4 ||
              liveTarget.statuses.some(
                (s) => s.type === 'veneno' || s.type === 'sangramento'
              ));
          const stealthOrBleedTriggered =
            Boolean(skill.stealthOrBleedBonus) &&
            (wasStealthed ||
              liveTarget.statuses.some((s) => s.type === 'sangramento'));
          const targetHasHex = liveTarget.statuses.some((s) => s.type === 'hex');
          const hexComboTriggered = Boolean(
            skill.hexBonusDamagePct && targetHasHex
          );

          let targetExtra = baseExtraMult;
          if (executeCondition) targetExtra *= 1 + (skill.executeBonus ?? 0);
          if (stealthOrBleedTriggered)
            targetExtra *= 1 + (skill.stealthOrBleedBonus ?? 0);
          if (hexComboTriggered)
            targetExtra *= 1 + (skill.hexBonusDamagePct ?? 0);

          if (skill.bonusPerDebuffPct) {
            const debuffCount = liveTarget.statuses.filter((s) =>
              NEGATIVE_STATUSES.includes(s.type)
            ).length;
            if (debuffCount > 0) {
              targetExtra *= 1 + debuffCount * skill.bonusPerDebuffPct;
            }
          }

          let dmg = calculateDamage(
            power,
            skill.powerMultiplier,
            isMagic,
            liveTarget,
            isCrit,
            {
              ignoreDefPct: skill.ignoreDefPct,
              ignoreResPct: skill.ignoreResPct,
              extraMult: targetExtra,
              attacker: actor,
              allAllies: get().allies,
            }
          );

          // Detonate active DoTs (Catalisador Letal, Explosão Tóxica, Hemorragia Fatal, Decomposição, Detonador Alquímico)
          let dotBurst = 0;
          if (skill.detonateDots) {
            const dotEntries = liveTarget.statuses.filter(
              (s) =>
                s.type === 'veneno' ||
                s.type === 'sangramento' ||
                s.type === 'queimadura' ||
                s.type === 'deterioracao' ||
                s.type === 'armadilha'
            );
            for (const d of dotEntries) {
              const stacks = Math.max(1, d.stacks ?? 1);
              dotBurst += Math.max(
                4,
                Math.round(liveTarget.maxHp * 0.08 * stacks)
              );
            }
            dmg += dotBurst;
          }

          totalDamageDealt += dmg;

          let workingTarget = liveTarget;
          let dispelledLabel: string | null = null;
          if (skill.breaksShield && workingTarget.shield > 0) {
            workingTarget = {
              ...workingTarget,
              shield: 0,
              statuses: removeStatus(workingTarget.statuses, 'escudo'),
            };
            dispelledLabel = 'Escudo Quebrado';
          }
          if (skill.dispelsOneBuff) {
            const disp = dispelOnePositiveBuff(
              workingTarget.statuses,
              workingTarget.shield
            );
            workingTarget = {
              ...workingTarget,
              statuses: disp.next,
              shield: disp.nextShield,
            };
            dispelledLabel = disp.removedLabel ?? dispelledLabel;
          }

          const prevTargetShield = liveTarget.shield;
          const bypassShield = Boolean(executeCondition || skill.ignoreShield);
          const { nextHp, nextShield, absorbed, hpLost } =
            applyShieldAndHpDamage(workingTarget, dmg, bypassShield);
          if (nextHp <= 0) anyKill = true;

          const statusAppliedLabels: string[] = [];
          const dur = skill.statusTurns ?? 2;
          const statusChance = skill.appliesStatusChance ?? 1.0;
          let appliedBurnThisHit = false;

          updateCombatant(liveTarget.id, (c) => {
            let nextStatuses = workingTarget.statuses;
            if (nextShield <= 0) {
              nextStatuses = removeStatus(nextStatuses, 'escudo');
            }
            if (skill.appliesStatus && Math.random() <= statusChance) {
              nextStatuses = addOrRefreshStatus(
                nextStatuses,
                skill.appliesStatus,
                dur,
                actor.id,
                { casterPassiveId: actor.evolutionPassiveId }
              );
              if (skill.appliesStatus === 'queimadura') appliedBurnThisHit = true;
              statusAppliedLabels.push(STATUS_LABELS[skill.appliesStatus]);
            }
            if (skill.secondaryStatus && Math.random() <= statusChance) {
              nextStatuses = addOrRefreshStatus(
                nextStatuses,
                skill.secondaryStatus,
                dur,
                actor.id,
                { casterPassiveId: actor.evolutionPassiveId }
              );
              if (skill.secondaryStatus === 'queimadura') appliedBurnThisHit = true;
              statusAppliedLabels.push(STATUS_LABELS[skill.secondaryStatus]);
            }
            if (hexComboTriggered && skill.hexExtraStatus) {
              nextStatuses = addOrRefreshStatus(
                nextStatuses,
                skill.hexExtraStatus,
                dur,
                actor.id,
                { casterPassiveId: actor.evolutionPassiveId }
              );
              if (skill.hexExtraStatus === 'queimadura') appliedBurnThisHit = true;
              statusAppliedLabels.push(STATUS_LABELS[skill.hexExtraStatus]);
            }
            // Presa do Núcleo de Ignis exclusive passive: attacks apply Queimadura 7%/t!
            if (actorPassives.has('presa_ignis_queimadura') && nextHp > 0) {
              nextStatuses = addOrRefreshStatus(
                nextStatuses,
                'queimadura',
                2,
                actor.id,
                { dotPct: 0.07, casterPassiveId: actor.evolutionPassiveId }
              );
              appliedBurnThisHit = true;
              if (!statusAppliedLabels.includes('Queimadura')) {
                statusAppliedLabels.push('Queimadura');
              }
            }
            return {
              ...c,
              hp: nextHp,
              shield: nextShield,
              statuses: nextStatuses,
              lastHitAt: now,
              tookDamageSinceLastTurn: true,
              lastAttackerHeroId: actor.id,
              lastAttackerOwnerId: actor.ownerPlayerId ?? null,
              lastAttackerOwnerUsername: actor.ownerUsername ?? null,
            };
          });

          const pop = formatHitPopup(dmg, absorbed, hpLost, isCrit);
          const prefix = executeCondition
            ? 'EXEC! '
            : dotBurst > 0
            ? 'DETONA! '
            : elemFlowTriggered
            ? 'FLUXO! '
            : '';
          spawnDamagePopup(
            liveTarget.position,
            `${prefix}${pop.text}`,
            pop.kind,
            liveTarget.hudHeight * 0.82
          );

          // Trigger enemy special reactions (Telegraph interrupt, Wyrm Geode break, Boss Phase 2, Reflect, Self-Destruct, etc.)
          handleEnemyDamageReactions(
            liveTarget,
            prevTargetShield,
            nextShield,
            nextHp,
            dmg,
            isCrit,
            isMagic,
            skill.animationType,
            actor,
            appliedBurnThisHit
          );

          logParts.push(
            `${liveTarget.name} (-${dmg}${isCrit ? ' CRIT' : ''}${
              dispelledLabel ? ` -${dispelledLabel}` : ''
            }${
              statusAppliedLabels.length > 0
                ? ` +${statusAppliedLabels.join(' +')}`
                : ''
            })`
          );
        }

        sound.playHit(anyCrit);
        if (anyCrit && shakeStrength === 0) {
          triggerCameraShake(0.16, 200);
        }

        // Mana restore on cast (Dreno Etéreo, Cadência Harmônica)
        if (skill.manaRestoreOnCast) {
          updateCombatant(actor.id, (c) => ({
            ...c,
            mana: Math.min(c.maxMana, c.mana + skill.manaRestoreOnCast!),
          }));
          spawnDamagePopup(
            actor.position,
            `+${skill.manaRestoreOnCast} MP`,
            'shield',
            actor.hudHeight + 0.15
          );
        }

        // Self lifesteal (skill.selfLifestealPct + active Roubo de Vida 25% status!)
        const totalLifestealPct =
          (skill.selfLifestealPct ?? 0) + (hasLifestealBuff ? 0.25 : 0);
        if (totalLifestealPct > 0 && totalDamageDealt > 0) {
          const liveActor = findCombatant(actor.id) ?? actor;
          const rawSelf = Math.max(
            3,
            Math.round(totalDamageDealt * totalLifestealPct)
          );
          const { healed } = applyHeroHealWithPassives(liveActor, rawSelf);
          spawnDamagePopup(
            actor.position,
            `+${healed}`,
            'heal',
            actor.hudHeight * 0.85
          );
        }

        // Self Max HP heal on attack (Martelo da Luz)
        if (skill.selfHealMaxHpPct) {
          const liveActor = findCombatant(actor.id) ?? actor;
          const rawSelf = Math.max(
            3,
            Math.round(actor.maxHp * skill.selfHealMaxHpPct)
          );
          const { healed } = applyHeroHealWithPassives(liveActor, rawSelf);
          spawnDamagePopup(
            actor.position,
            `+${healed}`,
            'heal',
            actor.hudHeight * 0.85
          );
        }

        // Self Shield from DEF on attack (Julgamento do Bastião)
        if (skill.shieldFromDefMult) {
          const shieldAmt = Math.round(
            actor.def * skill.shieldFromDefMult * paladinBoost
          );
          updateCombatant(actor.id, (c) => ({
            ...c,
            shield: c.shield + shieldAmt,
            statuses: addOrRefreshStatus(
              c.statuses,
              'escudo',
              skill.statusTurns ?? 2,
              actor.id
            ),
          }));
          spawnDamagePopup(
            actor.position,
            `+${shieldAmt} Escudo`,
            'shield',
            actor.hudHeight * 0.9
          );
        }

        // Mana restore on kill (Singularidade Arcana, Dedo da Morte)
        if (skill.manaRestoreOnKill && anyKill) {
          updateCombatant(actor.id, (c) => ({
            ...c,
            mana: Math.min(c.maxMana, c.mana + skill.manaRestoreOnKill!),
          }));
          spawnDamagePopup(
            actor.position,
            `+${skill.manaRestoreOnKill} MP (Abate!)`,
            'shield',
            actor.hudHeight + 0.2
          );
        }

        // Shield lowest-HP alive ally (Lança de Luz OR Inquisidor passive: 25% of ALL magic damage!)
        const lowestShieldPct =
          (skill.shieldLowestAllyFromDmgPct ?? 0) +
          (isMagic && actor.evolutionPassiveId === 'inquisidor_escudo_ferido'
            ? 0.25
            : 0);
        if (lowestShieldPct > 0 && totalDamageDealt > 0) {
          const aliveAllies = get().allies.filter((a) => a.hp > 0);
          const lowestAlly = [...aliveAllies].sort(
            (a, b) => a.hp / a.maxHp - b.hp / b.maxHp
          )[0];
          if (lowestAlly) {
            const shieldAmt = Math.max(
              4,
              Math.round(totalDamageDealt * lowestShieldPct * paladinBoost)
            );
            spawnVfx('shield', actor.position, [lowestAlly.position], '#38bdf8');
            updateCombatant(lowestAlly.id, (c) => ({
              ...c,
              shield: c.shield + shieldAmt,
              statuses: addOrRefreshStatus(c.statuses, 'escudo', 2, actor.id),
            }));
            spawnDamagePopup(
              lowestAlly.position,
              `+${shieldAmt} Escudo`,
              'shield',
              lowestAlly.hudHeight * 0.85
            );
          }
        }

        // Team lifesteal (Julgamento Radiante, Consagração, Veredito Solar)
        let teamHealNote = '';
        if (skill.lifestealTeamPct && totalDamageDealt > 0) {
          const rawTeamHeal = Math.max(
            4,
            Math.round(totalDamageDealt * skill.lifestealTeamPct)
          );
          const aliveAllies = get().allies.filter((a) => a.hp > 0);
          spawnVfx(
            'heal_buff',
            actor.position,
            aliveAllies.map((a) => a.position),
            '#34d399'
          );
          for (const ally of aliveAllies) {
            const liveA = findCombatant(ally.id) ?? ally;
            const { healed } = applyHeroHealWithPassives(liveA, rawTeamHeal);
            spawnDamagePopup(
              liveA.position,
              `+${healed}`,
              'heal',
              liveA.hudHeight * 0.85
            );
          }
          teamHealNote = ` e curou o time em +${Math.round(
            rawTeamHeal * paladinBoost
          )} HP`;
        }

        // Break Furtividade on attack, apply any post-attack selfStatus (Passo Fantasma / Mira Mortal / Dardo Temporal), and track Mago Elemental element!
        updateCombatant(actor.id, (c) => {
          let nextSt = removeStatus(c.statuses, 'furtividade');
          if (skill.selfStatus) {
            nextSt = addOrRefreshStatus(
              nextSt,
              skill.selfStatus,
              skill.statusTurns ?? 2,
              actor.id,
              { casterPassiveId: actor.evolutionPassiveId }
            );
          }
          return {
            ...c,
            statuses: nextSt,
            lastElementUsed: skill.element ?? c.lastElementUsed,
            tookDamageSinceLastTurn: false,
          };
        });

        set((s) => ({
          combatLog: [
            ...s.combatLog,
            makeLog(
              `${actor.name} usou ${skill.name}${
                vengeanceTriggered ? ' [Vingança!]' : ''
              }${elemFlowTriggered ? ' [Fluxo Elemental +20%!]' : ''}: ${logParts.join(
                ', '
              )}${teamHealNote}.`,
              'hero'
            ),
          ].slice(-30),
        }));

        // Award immediate XP & Killing-Blow loot for any enemy killed by this attack (also triggers Lich passive!)
        awardXpForNewlySlainEnemies(actor.id);
        syncRunFromAllies();
      },
    });

    finalizeTurnCooldowns(actor.id, skill.id);
    triggerMalakorVoidEcho();
    await triggerSphinxManaPunishIfMarked(actor, skill.manaCost);
    await checkOutcomeAndContinue();
  }

  return {
    screen: 'menu',
    screenPhase: 'title',
    player: null,
    run: null,
    eventsLog: [],
    activeNodeType: null,
    activeNodeDifficulty: null,
    shopStock: null,
    lastAreaRewards: null,
    transitionMode: null,
    lastEliteRelicDrop: null,
    eliteBannerVisible: false,
    campfireActionUsed: false,
    campfireBlessingAt: 0,
    campfireBlessingOwnerId: null,
    campfireResultNote: null,

    phase: 'PLAYER_TURN',
    battleOutcome: 'NONE',
    roundNumber: 1,
    initiativeOrder: [],
    currentTurnIndex: 0,
    activeCombatantId: null,

    allies: [],
    enemies: [],
    setupPartyClasses: ['Cavaleiro', 'Curandeiro'],
    pendingSkillId: null,
    pendingTargetTeam: null,
    itemsMenuOpen: false,
    progressionModalOpen: false,
    pendingEventAfterLevelUp: false,
    pendingPhaseAfterLevelUp: null,
    selectedTargetId: null,
    hoveredTargetId: null,

    activeVfx: [],
    damagePopups: [],
    cameraShake: null,
    combatLog: [],

    currentEvent: null,
    currentBranchingEvent: null,
    activeEventState: null,
    activeSpecialCombat: null,
    pendingCombatRewards: null,
    currentUnlockEvent: null,
    currentEvolutionEvent: null,
    activeUnlockClassId: null,
    activeUnlockEventId: null,
    lastEventResolution: null,
    activeCombatModifier: null,
    bossPhase: 1,
    bossPhaseEvent: null,
    bossChargingWarning: null,
    bossStoryNotes: [],
    isBusy: false,
    isAnimating: false,
    isSubmittingAction: false,
    checkingActiveRun: false,
    syncState: 'idle',
    saveToastMessage: null,
    errorMessage: null,
    lootToasts: [],
    unseenLootCount: 0,
    mapModalOpen: null,
    inventoryTab: 'private',

    leaderboard: [],
    leaderboardOpen: false,
    leaderboardLoading: false,
    checkedActiveRun: null,

    clearError: () => set({ errorMessage: null }),

    pushLootToast: (toast) => {
      const id = uid('loot');
      const item: LootToastItem = {
        ...toast,
        id,
        createdAt: Date.now(),
      };
      set((s) => ({
        lootToasts: [...s.lootToasts.slice(-4), item],
      }));
      window.setTimeout(() => {
        set((s) => ({
          lootToasts: s.lootToasts.filter((t) => t.id !== id),
        }));
      }, toast.kind === 'exclusive' ? 6500 : 4800);
    },

    dismissLootToast: (id) =>
      set((s) => ({
        lootToasts: s.lootToasts.filter((t) => t.id !== id),
      })),

    clearUnseenLootCount: () => set({ unseenLootCount: 0 }),

    openInventoryModal: (tab = 'private') => {
      if (get().screenPhase !== 'map') return;
      sound.playClick();
      set({
        mapModalOpen: 'inventory',
        inventoryTab: tab,
        unseenLootCount: 0,
      });
    },

    openForgeModal: () => {
      if (get().screenPhase !== 'map') return;
      sound.playClick();
      set({ mapModalOpen: 'forge' });
    },

    closeMapModal: () => {
      set({ mapModalOpen: null });
    },

    syncSoloInventoryRun: (updatedRun: RunDTO) => {
      const username = get().player?.username ?? updatedRun.username;
      const rebuiltAllies = buildAlliesFromRun(updatedRun, username);
      set({
        run: updatedRun,
        allies: rebuiltAllies,
      });
    },

    setSetupPartyClasses: (classes: HeroClassName[]) =>
      set({ setupPartyClasses: classes.slice(0, 4) }),

    goToPartySetup: () => {
      sound.playClick();
      set({ screen: 'setup', screenPhase: 'setup', errorMessage: null });
    },

    goToMultiplayerLobby: () => {
      sound.playClick();
      set({ screen: 'lobby', screenPhase: 'lobby', errorMessage: null });
    },

    applyMultiplayerRoomState: (
      room: RoomDTO,
      run: RunDTO | null,
      lastPlayedActionId: string | null
    ): string | null => {
      const sync = room.syncStateJson;
      if (!sync || room.status === 'lobby') {
        set({
          screen: 'lobby',
          screenPhase: 'lobby',
          errorMessage: null,
        });
        return lastPlayedActionId;
      }

      const normalizedRun: RunDTO | null = run
        ? {
            ...run,
            mapStateJson: run.mapStateJson
              ? normalizeMapState(run.mapStateJson)
              : null,
          }
        : null;

      const hydratedAllies = normalizedRun
        ? buildAlliesFromRun(normalizedRun, normalizedRun.username)
        : get().allies;

      const phaseMap: Record<
        string,
        { screen: GameScreen; screenPhase: ScreenPhase }
      > = {
        lobby: { screen: 'lobby', screenPhase: 'lobby' },
        map: { screen: 'map', screenPhase: 'map' },
        battle: { screen: 'combat', screenPhase: 'battle' },
        event: { screen: 'event', screenPhase: 'event' },
        event_result: { screen: 'event', screenPhase: 'event' },
        evolution_event: { screen: 'event', screenPhase: 'event' },
        shop: { screen: 'shop', screenPhase: 'shop' },
        campfire: { screen: 'campfire', screenPhase: 'campfire' },
        levelup: { screen: 'map', screenPhase: 'map' },
        area_cleared: { screen: 'area_cleared', screenPhase: 'area_cleared' },
        campaign_victory: {
          screen: 'campaign_victory',
          screenPhase: 'campaign_victory',
        },
        victory: { screen: 'victory', screenPhase: 'victory' },
        defeat: { screen: 'defeat', screenPhase: 'defeat' },
      };

      const targetScreens = phaseMap[sync.screenPhase] ?? {
        screen: 'map' as GameScreen,
        screenPhase: 'map' as ScreenPhase,
      };

      const syncedEventId =
        sync.activeEventState?.eventId ??
        sync.activeEvent?.eventId ??
        sync.evolutionEventState?.eventId ??
        null;
      const matchedEvolutionEvent =
        sync.screenPhase === 'evolution_event' ||
        sync.activeEvent?.eventKind === 'evolution'
          ? findEvolutionEventById(syncedEventId) ?? null
          : null;
      const matchedBranchingEvent =
        !matchedEvolutionEvent && syncedEventId
          ? findBranchingEventById(syncedEventId) ?? null
          : null;
      const matchedUnlockEvent =
        !matchedEvolutionEvent && !matchedBranchingEvent && syncedEventId
          ? findClassUnlockEventById(syncedEventId) ?? null
          : null;
      const matchedEvent =
        !matchedEvolutionEvent &&
        !matchedBranchingEvent &&
        !matchedUnlockEvent &&
        syncedEventId
          ? EVENTS_CATALOG.find((e) => e.id === syncedEventId) ?? null
          : null;
      const syncedEventResolution: EventResolution | null =
        sync.screenPhase === 'event_result' && sync.activeEvent?.outcomeText
          ? {
              outcomeText: sync.activeEvent.outcomeText,
              summaryTags: sync.activeEvent.summaryTags ?? [],
            }
          : null;

      const cs = sync.combatState as
        | {
            allies?: BattleCombatant[];
            enemies?: BattleCombatant[];
            roundNumber?: number;
            initiativeOrder?: string[];
            currentTurnIndex?: number;
            activeCombatantId?: string | null;
            phase?: BattlePhase;
            battleOutcome?: BattleOutcome;
            bossPhase?: 1 | 2;
            bossChargingWarning?: string | null;
          }
        | null
        | undefined;

      const prevScreenPhase = get().screenPhase;
      // CRITICAL: Always reset stale local animation / Host AI locks when entering battle or leaving battle!
      if (sync.screenPhase !== 'battle' || prevScreenPhase !== 'battle') {
        hostAiLoopBusy = false;
      }

      // CRITICAL: Only prefer combatState.allies during active 'battle'!
      // In 'levelup', 'map', 'shop', 'campfire', 'event', 'area_cleared', ALWAYS use hydratedAllies
      // from run.statsJson.party so hero-progression updates are never overwritten by stale combat allies!
      let nextAllies =
        sync.screenPhase === 'battle' && Array.isArray(cs?.allies) && cs.allies.length > 0
          ? cs.allies.map((a) => ({
              ...a,
              recentlyAutoLearnedSkillIds: Array.isArray(
                a.recentlyAutoLearnedSkillIds
              )
                ? a.recentlyAutoLearnedSkillIds
                : [],
              pendingRandomSkillOffers: Array.isArray(a.pendingRandomSkillOffers)
                ? a.pendingRandomSkillOffers
                : [],
              pendingSkillMilestones: [],
            }))
          : hydratedAllies;
      let nextEnemies: BattleCombatant[] =
        Array.isArray(cs?.enemies) && cs.enemies.length > 0
          ? cs.enemies.map((e) => ({
              ...e,
              hp: Math.max(0, Number(e.hp ?? e.maxHp ?? 1)),
              maxHp: Math.max(1, Number(e.maxHp ?? 1)),
              statuses: Array.isArray(e.statuses) ? e.statuses : [],
              skills: Array.isArray(e.skills) ? e.skills : [],
              skillCooldowns: e.skillCooldowns ?? {},
              telegraphedAttack: e.telegraphedAttack ?? null,
              bossPhase: e.isBoss ? (e.bossPhase ?? 1) : e.bossPhase,
              hudHeight: e.hudHeight || (e.isBoss ? 3.4 : 2.1),
              scale: e.scale || 1.0,
            }))
          : sync.screenPhase === 'battle'
          ? []
          : get().enemies;
      let nextOrder = cs?.initiativeOrder ?? get().initiativeOrder;
      let nextTurnIdx = cs?.currentTurnIndex ?? get().currentTurnIndex;
      let nextActiveId =
        cs?.activeCombatantId !== undefined
          ? cs.activeCombatantId
          : get().activeCombatantId;
      let nextPhase = cs?.phase ?? get().phase;
      let nextRound = cs?.roundNumber ?? get().roundNumber;

      if (
        sync.screenPhase === 'battle' &&
        (!cs || !Array.isArray(cs.enemies) || cs.enemies.length === 0) &&
        normalizedRun
      ) {
        const curNode = normalizedRun.mapStateJson?.nodes.find(
          (n) =>
            n.id ===
            (sync.activeNodeId ?? normalizedRun.mapStateJson?.currentNodeId)
        );
        const activeUnlockDef = findClassUnlockEventById(
          sync.activeUnlockEventId ?? null
        );
        const activeSpecialSpec = sync.pendingSpecialCombat ?? null;
        nextEnemies = activeUnlockDef
          ? spawnUnlockEventEnemies(
              activeUnlockDef,
              normalizedRun.currentAct ?? 1,
              curNode?.row ?? Math.max(1, normalizedRun.currentStage - 1)
            )
          : activeSpecialSpec
          ? spawnSpecialCombatEnemies(
              activeSpecialSpec,
              normalizedRun.currentAct ?? 1,
              curNode?.row ?? Math.max(1, normalizedRun.currentStage - 1)
            )
          : spawnEnemiesForNode(
              normalizedRun.currentAct ?? 1,
              curNode?.row ?? Math.max(1, normalizedRun.currentStage - 1),
              sync.activeNodeType ?? curNode?.type ?? 'combat',
              curNode ? inferNodeDifficulty(curNode) : undefined,
              normalizedRun.currentBiome ??
                normalizedRun.mapStateJson?.biomeId ??
                normalizedRun.mapStateJson?.areaId ??
                normalizedRun.biome,
              nextAllies.length,
              true,
              curNode?.encounterEnemyIds
            );
        // Apply Exclusive Equipment + Per-Hero Owner Artifact Turn-1 passives in Co-op:
        // - Botas do Passo Fantasma (+12 Shield!)
        // - Sandálias da Miragem (+1 Mana on turn 1!)
        // - Broche do Guardião / Núcleo Rúnico Carmesim (owner-only Turn 1 Shield!)
        nextAllies = nextAllies.map((a) => {
          const passives = getHeroEquipmentPassives(a.equipment);
          const art = getArtifactStatBonuses(
            resolveHeroActiveArtifact(a, normalizedRun.relicsJson)
          );
          let updated = { ...a, firstUltCdReduced: false };
          const totalStartShield =
            (passives.has('botas_escudo_inicial') ? 12 : 0) +
            art.startShieldFlat +
            (art.startShieldPct
              ? Math.round(updated.maxHp * art.startShieldPct)
              : 0);
          if (totalStartShield > 0) {
            updated = {
              ...updated,
              shield: updated.shield + totalStartShield,
              statuses: addOrRefreshStatus(updated.statuses, 'escudo', 3),
            };
          }
          if (passives.has('sandalias_miragem_esquiva')) {
            updated = {
              ...updated,
              mana: Math.min(updated.maxMana, updated.mana + 1),
            };
          }
          return updated;
        });
        // Apply pending customModifier from branching events on Host fresh combat init
        const pendingCm = normalizedRun.nextCombatModifiersJson?.customModifier;
        if (pendingCm) {
          if (pendingCm.enemyHpMult && pendingCm.enemyHpMult !== 1) {
            nextEnemies = nextEnemies.map((e) => {
              const nhp = Math.max(10, Math.round(e.maxHp * pendingCm.enemyHpMult!));
              return { ...e, maxHp: nhp, hp: nhp };
            });
          }
          if (pendingCm.enemyAtkMult && pendingCm.enemyAtkMult !== 1) {
            nextEnemies = nextEnemies.map((e) => ({
              ...e,
              atk: Math.max(4, Math.round(e.atk * pendingCm.enemyAtkMult!)),
              mag: Math.max(4, Math.round(e.mag * pendingCm.enemyAtkMult!)),
            }));
          }
          if (pendingCm.playerAtkMult && pendingCm.playerAtkMult !== 1) {
            nextAllies = nextAllies.map((a) => ({
              ...a,
              atk: Math.round(a.atk * pendingCm.playerAtkMult!),
              mag: Math.round(a.mag * pendingCm.playerAtkMult!),
            }));
          }
          if (pendingCm.playerDefMult && pendingCm.playerDefMult !== 1) {
            nextAllies = nextAllies.map((a) => ({
              ...a,
              def: Math.round(a.def * pendingCm.playerDefMult!),
              res: Math.round(a.res * pendingCm.playerDefMult!),
            }));
          }
          if (pendingCm.rewardMult && pendingCm.rewardMult !== 1) {
            nextEnemies = nextEnemies.map((e) => ({
              ...e,
              xpReward: Math.round(e.xpReward * pendingCm.rewardMult!),
              goldReward: Math.round(e.goldReward * pendingCm.rewardMult!),
            }));
          }
        }
        nextOrder = computeInitiativeOrder(nextAllies, nextEnemies);
        nextTurnIdx = 0;
        nextActiveId = nextOrder[0] ?? null;
        nextRound = 1;
        const firstUnit = [...nextAllies, ...nextEnemies].find(
          (u) => u.id === nextActiveId
        );
        nextPhase =
          firstUnit?.team === 'enemy' ? 'ENEMY_TURN' : 'PLAYER_TURN';
      }

      // Replay 3D VFX, motion, shake & floating damage popups whenever a new lastActionEvent arrives
      let nextPlayedId = lastPlayedActionId;
      let triggeredVfx: ActiveVfxEvent[] = get().activeVfx;
      let triggeredPopups: DamagePopup[] = get().damagePopups;
      const actionEv = sync.lastActionEvent;

      if (actionEv && actionEv.id && actionEv.id !== lastPlayedActionId) {
        nextPlayedId = actionEv.id;
        const allUnits = [...nextAllies, ...nextEnemies];
        const actor = allUnits.find((u) => u.id === actionEv.actorId);
        const targets = actionEv.targetIds
          .map((tid) => allUnits.find((u) => u.id === tid))
          .filter((u): u is BattleCombatant => Boolean(u));

        const animType = (actionEv.animationType ??
          'melee_slash') as SkillAnimationType;
        const timing = ANIM_TIMING[animType] ?? ANIM_TIMING.melee_slash;
        const now = performance.now();

        if (actor && targets.length > 0) {
          const vfxColor =
            actionEv.vfxColor ??
            (animType === 'heal_buff'
              ? '#34d399'
              : animType === 'shield'
              ? '#38bdf8'
              : animType === 'magic_bolt' || animType === 'magic_aoe'
              ? '#a855f7'
              : '#fbbf24');

          const vfxItem: ActiveVfxEvent = {
            id: uid('remote-vfx'),
            type: animType,
            from: actor.position,
            targets: targets.map((t) => t.position),
            color: vfxColor,
            createdAt: now,
            impactDelayMs: timing.impactDelayMs,
            durationMs: timing.durationMs,
          };
          triggeredVfx = [...triggeredVfx.slice(-8), vfxItem];

          const motionObj: CombatantMotion = {
            id: uid('remote-motion'),
            type: animType,
            targetPos: targets[0].position,
            startedAt: now,
            impactDelayMs: timing.impactDelayMs,
            durationMs: timing.durationMs,
          };
          nextAllies = nextAllies.map((a) =>
            a.id === actor.id ? { ...a, motion: motionObj } : a
          );
          nextEnemies = nextEnemies.map((e) =>
            e.id === actor.id ? { ...e, motion: motionObj } : e
          );

          if (actionEv.shakeIntensity && actionEv.shakeIntensity > 0) {
            triggerCameraShake(actionEv.shakeIntensity, 280);
          }

          if (Array.isArray(actionEv.popups) && actionEv.popups.length > 0) {
            const replayed: DamagePopup[] = actionEv.popups.map((p) => ({
              id: uid('remote-dmg'),
              position: p.position,
              text: p.text,
              kind: p.kind,
              createdAt: now,
            }));
            triggeredPopups = [...triggeredPopups.slice(-12), ...replayed];
          }

          if (animType === 'heal_buff' || animType === 'shield') {
            sound.playFocus();
          } else if (animType === 'magic_bolt' || animType === 'magic_aoe') {
            sound.playMagic();
          } else {
            sound.playAttack();
          }
        }
      }

      // Build synthesized AreaClearedSummary when entering 'area_cleared' in Co-op so all clients have full data
      let syncedAreaRewards = get().lastAreaRewards;
      const resolvedTransitionMode: AreaTransitionMode | null =
        sync.transitionMode ?? null;
      if (sync.screenPhase === 'area_cleared' && normalizedRun) {
        const actCleared = normalizedRun.currentAct ?? 1;
        const clearedBiomeId = resolveBiomeId(
          normalizedRun.currentBiome ??
            normalizedRun.mapStateJson?.biomeId ??
            normalizedRun.mapStateJson?.areaId ??
            normalizedRun.biome,
          actCleared
        );
        if (
          !syncedAreaRewards ||
          syncedAreaRewards.biomeId !== clearedBiomeId ||
          syncedAreaRewards.actCleared !== actCleared
        ) {
          const clearedArea = getAreaConfig(actCleared, clearedBiomeId);
          const choices = getNextBiomeChoices(clearedBiomeId);
          const isFinal = isCampaignFinalBiome(clearedBiomeId);
          const previewNext = choices[0] ?? clearedBiomeId;
          const nextAreaCfg = getAreaConfig(
            Math.min(3, actCleared + 1),
            previewNext
          );
          const battlesWon = normalizedRun.mapStateJson
            ? normalizedRun.mapStateJson.nodes.filter(
                (n) =>
                  normalizedRun.mapStateJson!.completedNodeIds.includes(n.id) &&
                  (n.type === 'combat' || n.type === 'elite' || n.type === 'boss')
              ).length
            : 1;
          syncedAreaRewards = {
            actCleared,
            biomeId: clearedBiomeId,
            areaName: clearedArea.name,
            bossName: clearedArea.boss.name,
            battlesWonInArea: battlesWon,
            goldEarned: 0,
            relicEarned: null,
            nextAct: actCleared + 1,
            nextAreaName: nextAreaCfg.name,
            nextAreaSubtitle: nextAreaCfg.subtitle,
            nextIsInfinite: false,
            nextBiomeChoices: choices,
            isCampaignFinal: isFinal,
            completedRoute:
              normalizedRun.campaignRoute ??
              getCampaignRouteForBiome(clearedBiomeId),
            transitionMode:
              resolvedTransitionMode ??
              (isFinal
                ? null
                : clearedBiomeId === 'floresta'
                ? 'act2_branch_vote'
                : 'act3_advance'),
          };
        }
      }

      set((s) => ({
        run: normalizedRun ?? s.run,
        allies: nextAllies,
        enemies: nextEnemies,
        screen: targetScreens.screen,
        screenPhase: targetScreens.screenPhase,
        transitionMode:
          sync.screenPhase === 'area_cleared'
            ? resolvedTransitionMode ?? syncedAreaRewards?.transitionMode ?? null
            : null,
        lastAreaRewards:
          sync.screenPhase === 'area_cleared'
            ? syncedAreaRewards
            : sync.screenPhase === 'map'
            ? null
            : s.lastAreaRewards,
        activeNodeType: sync.activeNodeType ?? s.activeNodeType,
        activeUnlockClassId: sync.unlockClassId ?? null,
        activeUnlockEventId: sync.activeUnlockEventId ?? null,
        activeSpecialCombat: sync.pendingSpecialCombat ?? null,
        pendingCombatRewards: sync.pendingCombatRewards ?? null,
        isBusy: false,
        currentEvent: matchedEvent,
        currentBranchingEvent: matchedBranchingEvent,
        activeEventState: sync.activeEventState ?? null,
        currentUnlockEvent: matchedUnlockEvent,
        currentEvolutionEvent: matchedEvolutionEvent,
        lastEventResolution: syncedEventResolution,
        progressionModalOpen: sync.screenPhase === 'levelup',
        pendingEventAfterLevelUp: sync.screenPhase === 'levelup',
        shopStock:
          sync.screenPhase === 'shop' && normalizedRun && !s.shopStock
            ? buildShopStockForRun(normalizedRun)
            : sync.screenPhase === 'shop'
            ? s.shopStock
            : null,
        roundNumber: nextRound,
        initiativeOrder: nextOrder,
        currentTurnIndex: nextTurnIdx,
        activeCombatantId: nextActiveId,
        phase: nextPhase,
        battleOutcome: cs?.battleOutcome ?? (sync.screenPhase === 'battle' ? 'NONE' : s.battleOutcome),
        bossPhase: cs?.bossPhase ?? s.bossPhase,
        bossChargingWarning:
          cs?.bossChargingWarning !== undefined
            ? cs.bossChargingWarning
            : s.bossChargingWarning,
        activeVfx: triggeredVfx,
        damagePopups: triggeredPopups,
        combatLog: actionEv?.effectsSummary
          ? [...s.combatLog, makeLog(actionEv.effectsSummary, 'info')].slice(-30)
          : s.combatLog,
      }));

      // NOTE: Host enemy AI turns are driven exclusively by the single centralized
      // useEffect + watchdog in BattleHUD.tsx keyed by `enemyTurnKey` (`round:turnIndex:actorId`),
      // eliminating duplicate scheduling and Pusher-echo cancellations!
      return nextPlayedId;
    },

    clearAnimationLock: () => {
      set({ isAnimating: false });
    },

    executeHostEnemyTurn: async (expectedTurnKey?: string, force = false) => {
      const mp = getMpBridge();
      const s = get();
      const isHostNow = mp.isHost();

      if (!mp.isMultiplayer() || !isHostNow || s.screenPhase !== 'battle') {
        return { ok: false, retryable: false };
      }

      const currentActiveEnemy =
        s.enemies.find((e) => e.id === s.activeCombatantId && e.hp > 0) ??
        (force ? s.enemies.find((e) => e.hp > 0) : undefined);

      const currentTurnKey = currentActiveEnemy
        ? `${s.roundNumber}:${s.currentTurnIndex}:${currentActiveEnemy.id}`
        : null;

      console.info('[EnemyAI]', {
        activeCombatant: currentActiveEnemy
          ? `${currentActiveEnemy.name} (${currentActiveEnemy.id})`
          : s.activeCombatantId,
        isHost: isHostNow,
        enemyTurnKey: currentTurnKey,
        expectedTurnKey: expectedTurnKey ?? null,
        phase: s.phase,
        isAnimating: s.isAnimating,
        isSubmittingAction: s.isSubmittingAction,
        hostAiLoopBusy,
        force,
      });

      if (!currentActiveEnemy || !currentTurnKey) {
        // Active combatant might be a dead enemy left over in turn index -> force advance safely!
        if (force && s.phase === 'ENEMY_TURN' && s.enemies.some((e) => e.hp > 0)) {
          await checkOutcomeAndContinue();
          return { ok: true };
        }
        return { ok: false, retryable: false };
      }

      if (expectedTurnKey && expectedTurnKey !== currentTurnKey && !force) {
        return { ok: false, retryable: false };
      }

      if (s.phase !== 'ENEMY_TURN' && !force) {
        return { ok: false, retryable: false };
      }

      if (force) {
        hostAiLoopBusy = false;
        set({ isAnimating: false, isSubmittingAction: false, phase: 'ENEMY_TURN' });
      } else if (hostAiLoopBusy || s.isSubmittingAction || s.isAnimating) {
        // Previous action animation or HTTP commit still wrapping up -> let driver retry cleanly!
        return { ok: false, retryable: true };
      }

      hostAiLoopBusy = true;
      set({ isSubmittingAction: true });
      lastPushFailedRetryable = false;

      try {
        const liveEnemy = findCombatant(currentActiveEnemy.id);
        if (!liveEnemy || liveEnemy.hp <= 0 || get().screenPhase !== 'battle') {
          if (get().screenPhase === 'battle' && get().phase === 'ENEMY_TURN') {
            await checkOutcomeAndContinue();
          }
          return { ok: true };
        }

        await runEnemyAiTurn(liveEnemy);
        return { ok: !lastPushFailedRetryable, retryable: lastPushFailedRetryable };
      } catch (err) {
        console.error('[EnemyAI] Exceção não tratada em executeHostEnemyTurn:', err);
        return { ok: false, retryable: true };
      } finally {
        hostAiLoopBusy = false;
        set({ isAnimating: false, isSubmittingAction: false });
      }
    },

    triggerHostEnemyTurnWatchdog: () => {
      void get().executeHostEnemyTurn(undefined, true);
    },

    openProgressionModal: () => {
      sound.playClick();
      set({ progressionModalOpen: true });
    },

    closeProgressionModal: () => {
      const { pendingEventAfterLevelUp, allies } = get();
      if (pendingEventAfterLevelUp) return; // Must confirm LevelUpModal before advancing to Event
      sound.playClick();
      const hadAutoLearned = allies.some(
        (a) => (a.recentlyAutoLearnedSkillIds?.length ?? 0) > 0
      );
      if (hadAutoLearned) {
        set({
          progressionModalOpen: false,
          allies: allies.map((a) => ({
            ...a,
            recentlyAutoLearnedSkillIds: [],
          })),
        });
        const synced = syncRunFromAllies();
        if (synced && !getMpBridge().isMultiplayer()) {
          void persistRun(synced);
        }
      } else {
        set({ progressionModalOpen: false });
      }
    },

    allocateStatPoint: async (heroId: string, statKey: AllocatableStatKey) => {
      const { allies, run } = get();
      if (!run) return;
      const hero = allies.find((a) => a.id === heroId);
      if (!hero || hero.unspentStatPoints <= 0) return;

      sound.playClick();

      const nextAllocated: AllocatedStats = {
        ...hero.allocatedStats,
        [statKey]: hero.allocatedStats[statKey] + 1,
      };
      const normClass = normalizeClassName(hero.className);
      const computed = recalculateHeroStats(
        normClass,
        hero.level,
        nextAllocated,
        hero.eventBonuses,
        hero.evolutionId,
        hero.equipment,
        resolveHeroActiveArtifact(hero, run.relicsJson)
      );

      // Exact instant current resource adjustments:
      // vit: +7 hp current; str: +2 hp current; int reaching even number: +1 mana current
      const hpDelta = statKey === 'vit' ? 7 : statKey === 'str' ? 2 : 0;
      const manaDelta =
        statKey === 'int' && nextAllocated.int % 2 === 0 ? 1 : 0;

      const nextHp =
        hero.hp > 0 ? Math.min(computed.maxHp, hero.hp + hpDelta) : hero.hp;
      const nextMana = Math.min(computed.maxMana, hero.mana + manaDelta);

      updateCombatant(hero.id, (c) => ({
        ...c,
        unspentStatPoints: c.unspentStatPoints - 1,
        allocatedStats: nextAllocated,
        hp: nextHp,
        maxHp: computed.maxHp,
        mana: nextMana,
        maxMana: computed.maxMana,
        atk: computed.atk,
        mag: computed.mag,
        def: computed.def,
        res: computed.res,
        spd: computed.spd,
        crit: computed.crit,
      }));

      const synced = syncRunFromAllies();
      if (synced) {
        await persistRun(synced, 'Atributo alocado e salvo');
      }
    },

    evolveHero: async (heroId: string, evolutionId: string) => {
      const { allies, run } = get();
      if (!run) return;
      const hero = allies.find((a) => a.id === heroId);
      const evo = findEvolutionById(evolutionId);
      if (!hero || !evo) return;

      sound.playLevelUp();
      updateCombatant(hero.id, (c) =>
        applyCombatantEvolution(c, evolutionId, run.relicsJson)
      );
      set((s) => ({
        combatLog: [
          ...s.combatLog,
          makeLog(
            `${hero.name} evoluiu para ${evo.name} (${evo.title})! Passiva: ${evo.passiveDescription}`,
            'reward'
          ),
        ].slice(-30),
      }));

      const synced = syncRunFromAllies();
      if (synced && !getMpBridge().isMultiplayer()) {
        await persistRun(synced, `${hero.name} evoluiu para ${evo.name}!`);
      }
    },

    commitProgressionChanges: async (
      draftsByHeroId: Record<string, HeroProgressionDraft>
    ) => {
      const { allies, run, pendingEventAfterLevelUp } = get();
      if (!run) return;

      const logs: CombatLogEntry[] = [];
      let anyChange = false;

      const updatedAllies = allies.map((hero) => {
        const draft = draftsByHeroId[hero.id];
        const hadAutoLearned = (hero.recentlyAutoLearnedSkillIds?.length ?? 0) > 0;
        if (!draft) {
          return hadAutoLearned
            ? { ...hero, recentlyAutoLearnedSkillIds: [] }
            : hero;
        }

        const normClass = normalizeClassName(hero.className);
        const nextLearnedClass = resolveLearnedClassSkillIds(
          normClass,
          hero.evolutionId,
          hero.learnedClassSkillIds,
          hero.level
        );
        const nextMastery = Array.from(
          new Set([
            ...(hero.masterySkillIds ?? []),
            ...(hero.unlockedSkillIds ?? []),
          ])
        );
        const nextOffers = Array.isArray(hero.pendingRandomSkillOffers)
          ? hero.pendingRandomSkillOffers.map((o) => [...o])
          : [];
        let workingUnspentPoints = hero.unspentStatPoints;

        // 1) Apply Level 5+ Global Random Skill Decisions FIRST (so skip_for_stat_point +1 can be spent right away!)
        const decisions = draft.randomSkillDecisions ?? [];
        for (const decision of decisions) {
          if (!decision || nextOffers.length === 0) break;
          const currentOffer = nextOffers[0] ?? [];
          if (decision.chosenSkillId === 'skip_for_stat_point') {
            nextOffers.shift();
            workingUnspentPoints += 1;
            anyChange = true;
            logs.push(
              makeLog(
                `${hero.name} recusou a oferta aleatória e ganhou +1 Ponto de Status!`,
                'reward'
              )
            );
          } else if (currentOffer.includes(decision.chosenSkillId)) {
            const poolSkill = findGlobalRandomSkillById(decision.chosenSkillId);
            if (!poolSkill) break;
            if (
              !nextMastery.includes(poolSkill.id) &&
              !nextLearnedClass.includes(poolSkill.id)
            ) {
              if (nextMastery.length >= MAX_MASTERY_SKILLS) {
                const repIdx = decision.replaceMasterySkillId
                  ? nextMastery.indexOf(decision.replaceMasterySkillId)
                  : -1;
                if (repIdx === -1) break;
                const oldSkill = findGlobalRandomSkillById(nextMastery[repIdx]);
                nextMastery[repIdx] = poolSkill.id;
                logs.push(
                  makeLog(
                    `${hero.name} substituiu ${oldSkill?.name ?? 'habilidade'} por ${poolSkill.name} (${poolSkill.originClassName})!`,
                    'reward'
                  )
                );
              } else {
                nextMastery.push(poolSkill.id);
                logs.push(
                  makeLog(
                    `${hero.name} aprendeu a habilidade aleatória ${poolSkill.name} (${poolSkill.originClassName})!`,
                    'reward'
                  )
                );
              }
              nextOffers.shift();
              anyChange = true;
            }
          }
        }

        // 2) Apply Stat Allocations
        const rawDeltas = draft.statDeltas;
        const deltaVit = Math.max(0, Math.floor(rawDeltas.vit ?? 0));
        const deltaStr = Math.max(0, Math.floor(rawDeltas.str ?? 0));
        const deltaInt = Math.max(0, Math.floor(rawDeltas.int ?? 0));
        const deltaFort = Math.max(0, Math.floor(rawDeltas.fort ?? 0));
        const deltaAgi = Math.max(0, Math.floor(rawDeltas.agi ?? 0));
        const totalSpent =
          deltaVit + deltaStr + deltaInt + deltaFort + deltaAgi;

        const validSpent = totalSpent <= workingUnspentPoints ? totalSpent : 0;
        const nextAllocated: AllocatedStats =
          validSpent > 0
            ? {
                vit: hero.allocatedStats.vit + deltaVit,
                str: hero.allocatedStats.str + deltaStr,
                int: hero.allocatedStats.int + deltaInt,
                fort: hero.allocatedStats.fort + deltaFort,
                agi: hero.allocatedStats.agi + deltaAgi,
              }
            : { ...hero.allocatedStats };

        const computed = recalculateHeroStats(
          normClass,
          hero.level,
          nextAllocated,
          hero.eventBonuses,
          hero.evolutionId,
          hero.equipment,
          resolveHeroActiveArtifact(hero, run.relicsJson)
        );

        const hpDelta = validSpent > 0 ? deltaVit * 7 + deltaStr * 2 : 0;
        const prevIntPairs = Math.floor(hero.allocatedStats.int / 2);
        const nextIntPairs = Math.floor(nextAllocated.int / 2);
        const manaDelta = Math.max(0, nextIntPairs - prevIntPairs);

        const nextHp =
          hero.hp > 0 ? Math.min(computed.maxHp, hero.hp + hpDelta) : hero.hp;
        const nextMana = Math.min(computed.maxMana, hero.mana + manaDelta);

        if (validSpent > 0) {
          anyChange = true;
          logs.push(
            makeLog(
              `${hero.name} alocou ${validSpent} ${
                validSpent === 1 ? 'ponto' : 'pontos'
              } de atributo.`,
              'reward'
            )
          );
        }

        if (hadAutoLearned) {
          anyChange = true;
        }

        const nextSkills = buildSkillsForHero(
          normClass,
          nextMastery,
          hero.upgradedSkillIds,
          hero.evolutionId,
          nextMastery,
          nextLearnedClass,
          hero.level
        );

        return {
          ...hero,
          unspentStatPoints: workingUnspentPoints - validSpent,
          allocatedStats: nextAllocated,
          learnedClassSkillIds: nextLearnedClass,
          recentlyAutoLearnedSkillIds: [],
          unlockedSkillIds: [...nextMastery],
          masterySkillIds: nextMastery,
          pendingRandomSkillOffers: nextOffers,
          pendingSkillMilestones: [],
          skills: nextSkills,
          hp: nextHp,
          maxHp: computed.maxHp,
          mana: nextMana,
          maxMana: computed.maxMana,
          atk: computed.atk,
          mag: computed.mag,
          def: computed.def,
          res: computed.res,
          spd: computed.spd,
          crit: computed.crit,
        };
      });

      sound.playLevelUp();

      set((s) => ({
        allies: updatedAllies,
        progressionModalOpen: false,
        combatLog: [...s.combatLog, ...logs].slice(-30),
      }));

      const synced = syncRunFromAllies();
      if (synced && (anyChange || pendingEventAfterLevelUp)) {
        await persistRun(synced, 'Evolução salva no NeonDB');
      }

      const nextPhase = get().pendingPhaseAfterLevelUp;
      if (pendingEventAfterLevelUp && nextPhase) {
        set({
          screen: nextPhase,
          screenPhase: nextPhase,
          pendingEventAfterLevelUp: false,
          pendingPhaseAfterLevelUp: null,
          activeNodeType: null,
        });
      } else if (pendingEventAfterLevelUp && synced) {
        set({
          screen: 'map',
          screenPhase: 'map',
          pendingEventAfterLevelUp: false,
          pendingPhaseAfterLevelUp: null,
          activeNodeType: null,
        });
      }
    },

    setHoveredTarget: (combatantId: string | null) =>
      set({ hoveredTargetId: combatantId }),

    pruneExpiredVfx: () => {
      const now = performance.now();
      set((s) => ({
        damagePopups: s.damagePopups.filter((p) => now - p.createdAt < 1200),
        activeVfx: s.activeVfx.filter(
          (v) => now - v.createdAt < v.durationMs + 250
        ),
        cameraShake:
          s.cameraShake &&
          now - s.cameraShake.startedAt < s.cameraShake.durationMs + 50
            ? s.cameraShake
            : null,
      }));
    },

    openSkillMenu: () => {
      const { phase, activeCombatantId } = get();
      if (!canControlActor(findCombatant(activeCombatantId))) return;
      sound.playClick();
      if (phase === 'PLAYER_TURN' || phase === 'SELECT_TARGET') {
        set({
          phase: 'SELECT_SKILL',
          pendingSkillId: null,
          pendingTargetTeam: null,
          itemsMenuOpen: false,
        });
      } else if (phase === 'SELECT_SKILL') {
        set({
          phase: 'PLAYER_TURN',
          pendingSkillId: null,
          pendingTargetTeam: null,
        });
      }
    },

    toggleItemsMenu: () => {
      const { phase, itemsMenuOpen, activeCombatantId } = get();
      if (!canControlActor(findCombatant(activeCombatantId))) return;
      if (
        phase !== 'PLAYER_TURN' &&
        phase !== 'SELECT_SKILL' &&
        phase !== 'SELECT_TARGET'
      ) {
        return;
      }
      sound.playClick();
      set({
        phase: 'PLAYER_TURN',
        pendingSkillId: null,
        pendingTargetTeam: null,
        itemsMenuOpen: !itemsMenuOpen,
      });
    },

    cancelSelection: () => {
      sound.playClick();
      const { phase } = get();
      if (phase === 'SELECT_SKILL' || phase === 'SELECT_TARGET') {
        set({
          phase: 'PLAYER_TURN',
          pendingSkillId: null,
          pendingTargetTeam: null,
          itemsMenuOpen: false,
        });
      } else {
        set({ itemsMenuOpen: false });
      }
    },

    chooseSkill: async (skill: CombatSkill) => {
      const { phase, activeCombatantId } = get();
      if (phase !== 'SELECT_SKILL' && phase !== 'PLAYER_TURN') return;
      const actor = findCombatant(activeCombatantId);
      if (!canControlActor(actor) || !actor || actor.mana < skill.manaCost)
        return;
      if ((actor.skillCooldowns[skill.id] ?? 0) > 0) return;

      sound.playClick();

      if (skill.targetType === 'single_enemy') {
        set({
          phase: 'SELECT_TARGET',
          pendingSkillId: skill.id,
          pendingTargetTeam: 'enemy',
          itemsMenuOpen: false,
        });
      } else if (skill.targetType === 'single_ally') {
        set({
          phase: 'SELECT_TARGET',
          pendingSkillId: skill.id,
          pendingTargetTeam: 'ally',
          itemsMenuOpen: false,
        });
      } else {
        await executePlayerSkill(skill);
      }
    },

    selectTarget: async (combatantId: string) => {
      const { phase, pendingSkillId, pendingTargetTeam, activeCombatantId } =
        get();
      const actor = findCombatant(activeCombatantId);
      if (!canControlActor(actor)) return;
      const target = findCombatant(combatantId);
      if (!target || target.hp <= 0) return;

      if (target.team === 'enemy') {
        const aliveEnemies = get().enemies.filter((e) => e.hp > 0);
        const isUntargetable = target.statuses.some(
          (s) => s.type === 'subterraneo' || s.type === 'no_ar'
        );
        const anyTargetable = aliveEnemies.some(
          (e) =>
            !e.statuses.some(
              (s) => s.type === 'subterraneo' || s.type === 'no_ar'
            )
        );
        if (isUntargetable && anyTargetable) {
          spawnDamagePopup(
            target.position,
            'INATINGÍVEL!',
            'status',
            target.hudHeight * 0.9
          );
          return;
        }
        // Respect enemy Provocar (Golem de Estalactite / Cavaleiro do Vazio) for single-target enemy skills!
        const tauntingEnemy = aliveEnemies.find(
          (e) =>
            e.statuses.some((s) => s.type === 'provocar') &&
            !e.statuses.some(
              (s) => s.type === 'subterraneo' || s.type === 'no_ar'
            )
        );
        if (
          phase === 'SELECT_TARGET' &&
          pendingTargetTeam === 'enemy' &&
          tauntingEnemy &&
          tauntingEnemy.id !== target.id
        ) {
          spawnDamagePopup(
            tauntingEnemy.position,
            'PROVOCANDO!',
            'status',
            tauntingEnemy.hudHeight * 0.9
          );
          return;
        }
        set({ selectedTargetId: target.id });
      }

      if (phase === 'SELECT_TARGET' && pendingSkillId) {
        if (pendingTargetTeam && target.team !== pendingTargetTeam) return;
        const skill = actor?.skills.find((s) => s.id === pendingSkillId);
        if (skill) {
          await executePlayerSkill(skill, target.id);
        }
      }
    },

    useItem: async (itemId: string) => {
      const { run, phase, activeCombatantId } = get();
      if (
        !run ||
        (phase !== 'PLAYER_TURN' &&
          phase !== 'SELECT_SKILL' &&
          phase !== 'SELECT_TARGET')
      ) {
        return;
      }
      const actor = findCombatant(activeCombatantId);
      if (!canControlActor(actor) || !actor) return;

      const mp = getMpBridge();
      const sourceInventory = mp.isMultiplayer()
        ? mp.getMyMember()?.inventoryJson ?? []
        : run.inventoryJson;

      const idx = sourceInventory.findIndex(
        (i) => i.id === itemId && i.type === 'consumable' && i.quantity > 0
      );
      if (idx === -1) return;

      sound.playClick();
      const item = sourceInventory[idx];
      // Boticário Mestre passive: +50% consumable effectiveness & 25% chance not to consume!
      const isMasterApothecary =
        actor.evolutionPassiveId === 'boticario_mestre_alquimia';
      const itemMult = isMasterApothecary ? 1.5 : 1.0;
      const itemPreserved = isMasterApothecary && Math.random() < 0.25;

      const nextInventory = itemPreserved
        ? sourceInventory
        : sourceInventory
            .map((it, i) =>
              i === idx ? { ...it, quantity: it.quantity - 1 } : it
            )
            .filter((it) => it.quantity > 0 || it.type !== 'consumable');

      if (mp.isMultiplayer() && !itemPreserved) {
        recordedConsumedItemId = item.id;
      }

      if (itemPreserved) {
        spawnDamagePopup(
          actor.position,
          'Alquimia: Item Preservado!',
          'shield',
          actor.hudHeight + 0.25
        );
      }

      set({
        phase: 'EXECUTING_ANIMATION',
        itemsMenuOpen: false,
        pendingSkillId: null,
        pendingTargetTeam: null,
        run: mp.isMultiplayer() ? run : { ...run, inventoryJson: nextInventory },
      });

      if (item.id === 'smoke_bomb') {
        sound.playMagic();
        const aliveAllies = get().allies.filter((a) => a.hp > 0);
        const aliveEnemies = get().enemies.filter((e) => e.hp > 0);
        await playChoreographedAction({
          actor,
          type: 'shield',
          targets: aliveAllies.map((a) => a.position),
          color: '#38bdf8',
          onImpact: () => {
            aliveAllies.forEach((a) => {
              const shieldGain = Math.round(a.maxHp * 0.2 * itemMult);
              updateCombatant(a.id, (c) => ({
                ...c,
                shield: c.shield + shieldGain,
                statuses: addOrRefreshStatus(c.statuses, 'escudo', 2),
              }));
              spawnDamagePopup(
                a.position,
                `+${shieldGain} Escudo`,
                'shield',
                a.hudHeight * 0.8
              );
            });
            aliveEnemies.forEach((e) => {
              updateCombatant(e.id, (c) => ({
                ...c,
                statuses: addOrRefreshStatus(c.statuses, 'hex', 2),
              }));
              spawnDamagePopup(e.position, 'Hex!', 'status', e.hudHeight * 0.8);
            });
            set((s) => ({
              combatLog: [
                ...s.combatLog,
                makeLog(
                  `${actor.name} lançou Bomba de Fumaça! Equipe recebeu Escudo e inimigos sofreram Hex.${
                    itemPreserved ? ' (Alquimia preservou o item!)' : ''
                  }`,
                  'reward'
                ),
              ].slice(-30),
            }));
            syncRunFromAllies();
          },
        });
      } else if (item.id === 'acid_bomb') {
        sound.playMagic();
        const aliveEnemies = get().enemies.filter((e) => e.hp > 0);
        const actBonus = (run.currentAct ?? 1) * 8;
        const acidDmg = Math.round((22 + actBonus) * itemMult);
        await playChoreographedAction({
          actor,
          type: 'magic_aoe',
          targets: aliveEnemies.map((e) => e.position),
          color: '#84cc16',
          shakeOnImpact: 0.16,
          onImpact: () => {
            sound.playHit(false);
            const now = performance.now();
            aliveEnemies.forEach((e) => {
              const liveE = findCombatant(e.id) ?? e;
              const { nextHp, nextShield } = applyShieldAndHpDamage(
                liveE,
                acidDmg
              );
              updateCombatant(liveE.id, (c) => ({
                ...c,
                hp: nextHp,
                shield: nextShield,
                statuses: addOrRefreshStatus(
                  nextShield <= 0 ? removeStatus(c.statuses, 'escudo') : c.statuses,
                  'hex',
                  2
                ),
                lastHitAt: now,
              }));
              spawnDamagePopup(
                liveE.position,
                `-${acidDmg} Ácido`,
                'status',
                liveE.hudHeight * 0.85
              );
            });
            set((s) => ({
              combatLog: [
                ...s.combatLog,
                makeLog(
                  `${actor.name} arremessou Bomba Ácida! -${acidDmg} HP e -25% DEF/RES em todos os inimigos.${
                    itemPreserved ? ' (Alquimia preservou o item!)' : ''
                  }`,
                  'hero'
                ),
              ].slice(-30),
            }));
            awardXpForNewlySlainEnemies(actor.id);
            syncRunFromAllies();
          },
        });
      } else if (item.id === 'antidote_purifier') {
        sound.playFocus();
        const healAmt = Math.max(10, Math.round(actor.maxHp * 0.15 * itemMult));
        await playChoreographedAction({
          actor,
          type: 'heal_buff',
          targets: [actor.position],
          color: '#2dd4bf',
          onImpact: () => {
            updateCombatant(actor.id, (c) => ({
              ...c,
              hp: Math.min(c.maxHp, c.hp + healAmt),
              statuses: cleanseAllDebuffs(c.statuses),
              tookDamageSinceLastTurn: false,
            }));
            spawnDamagePopup(
              actor.position,
              `Purificado +${healAmt}`,
              'heal',
              actor.hudHeight * 0.88
            );
            set((s) => ({
              combatLog: [
                ...s.combatLog,
                makeLog(
                  `${actor.name} usou Antídoto Purificador: debuffs removidos e +${healAmt} HP.${
                    itemPreserved ? ' (Alquimia preservou o item!)' : ''
                  }`,
                  'reward'
                ),
              ].slice(-30),
            }));
            syncRunFromAllies();
          },
        });
      } else {
        sound.playFocus();
        const baseHpGain =
          item.id === 'hp_potion'
            ? Math.max(30, Math.round(actor.maxHp * 0.45))
            : item.effect?.hpRestore ?? 0;
        const hpGain = Math.round(baseHpGain * itemMult);
        const manaGain = Math.round((item.effect?.manaRestore ?? 0) * itemMult);
        await playChoreographedAction({
          actor,
          type: hpGain ? 'heal_buff' : 'shield',
          targets: [actor.position],
          color: hpGain ? '#34d399' : '#38bdf8',
          onImpact: () => {
            const { actualHeal } =
              hpGain > 0
                ? applyIncomingHeal(actor, hpGain)
                : { actualHeal: 0 };
            updateCombatant(actor.id, (c) => ({
              ...c,
              hp: Math.min(c.maxHp, c.hp + actualHeal),
              mana: Math.min(c.maxMana, c.mana + manaGain),
              tookDamageSinceLastTurn: false,
            }));
            spawnDamagePopup(
              actor.position,
              hpGain ? `+${actualHeal}` : `+${manaGain} MP`,
              hpGain ? 'heal' : 'shield',
              actor.hudHeight * 0.85
            );
            set((s) => ({
              combatLog: [
                ...s.combatLog,
                makeLog(
                  `${actor.name} usou ${item.name} (${
                    hpGain ? `+${actualHeal} HP` : `+${manaGain} Mana`
                  }).${itemPreserved ? ' (Alquimia preservou o item!)' : ''}`,
                  'reward'
                ),
              ].slice(-30),
            }));
            syncRunFromAllies();
          },
        });
      }

      finalizeTurnCooldowns(actor.id);
      await checkOutcomeAndContinue();
    },

    useFocus: async () => {
      const { phase, activeCombatantId } = get();
      if (
        phase !== 'PLAYER_TURN' &&
        phase !== 'SELECT_SKILL' &&
        phase !== 'SELECT_TARGET'
      ) {
        return;
      }
      const actor = findCombatant(activeCombatantId);
      if (!canControlActor(actor) || !actor) return;

      set({
        phase: 'EXECUTING_ANIMATION',
        itemsMenuOpen: false,
        pendingSkillId: null,
        pendingTargetTeam: null,
      });

      sound.playFocus();
      await playChoreographedAction({
        actor,
        type: 'shield',
        targets: [actor.position],
        color: '#38bdf8',
        onImpact: () => {
          const manaGain = 2;
          updateCombatant(actor.id, (c) => ({
            ...c,
            mana: Math.min(c.maxMana, c.mana + manaGain),
            tookDamageSinceLastTurn: false,
            statuses: addOrRefreshStatus(c.statuses, 'foco', 2),
          }));
          spawnDamagePopup(
            actor.position,
            `Foco +${manaGain} MP`,
            'shield',
            actor.hudHeight * 0.85
          );
          set((s) => ({
            combatLog: [
              ...s.combatLog,
              makeLog(
                `${actor.name} entrou em Foco: -40% dano até o próximo turno e +${manaGain} Mana.`,
                'hero'
              ),
            ].slice(-30),
          }));
          syncRunFromAllies();
        },
      });

      finalizeTurnCooldowns(actor.id);
      await checkOutcomeAndContinue();
    },

    checkActiveRun: async (username: string) => {
      const trimmed = username.trim();
      if (trimmed.length < 2) {
        set({ checkedActiveRun: null, checkingActiveRun: false });
        return null;
      }
      set({ checkingActiveRun: true });
      try {
        const res = await api.getActiveRun(trimmed);
        const active = res?.run ?? null;
        set({ checkedActiveRun: active, checkingActiveRun: false });
        return active;
      } catch {
        set({ checkedActiveRun: null, checkingActiveRun: false });
        return null;
      }
    },

    startNewRun: async (username: string, partyClasses: HeroClassName[]) => {
      set({ isBusy: true, errorMessage: null, syncState: 'saving' });
      try {
        const cleanParty: HeroClassName[] =
          partyClasses.length > 0 ? partyClasses.slice(0, 4) : ['Cavaleiro'];
        const area1 = getAreaConfig(1);
        const { player, run } = await api.createRun({
          username,
          className: cleanParty[0],
          companionClassName: cleanParty[1],
          partyClasses: cleanParty,
          biome: area1.name,
        });
        const normalizedMap = run.mapStateJson
          ? normalizeMapState(run.mapStateJson)
          : generateAreaMap(1);
        const ensuredRun: RunDTO = {
          ...run,
          currentAct: run.currentAct ?? 1,
          maxStages: normalizedMap.totalRows ?? MAP_TOTAL_ROWS,
          mapStateJson: normalizedMap,
        };
        const initialAllies = buildAlliesFromRun(ensuredRun, player.username);

        set({
          player,
          run: ensuredRun,
          allies: initialAllies,
          enemies: [],
          eventsLog: [],
          combatLog: [
            makeLog(
              `Expedição iniciada em ${area1.name} (Ato 1)! Escolha seu primeiro caminho no mapa.`,
              'info'
            ),
          ],
          screen: 'map',
          screenPhase: 'map',
          activeNodeType: null,
          shopStock: null,
          lastAreaRewards: null,
          lastEliteRelicDrop: null,
          syncState: 'saved',
          checkedActiveRun: ensuredRun,
          isBusy: false,
        });
        useAuthStore.getState().setActiveRunSummary({
          id: ensuredRun.id,
          currentAct: ensuredRun.currentAct ?? 1,
          biome: ensuredRun.biome,
          currentStage: ensuredRun.currentStage,
          maxStages: ensuredRun.maxStages,
          className: ensuredRun.className,
          level: ensuredRun.level,
          gold: ensuredRun.gold,
          updatedAt: ensuredRun.updatedAt,
        });
        showSaveToast('Mapa da Área 1 gerado e salvo');
      } catch (err) {
        set({
          isBusy: false,
          syncState: 'error',
          errorMessage:
            err instanceof Error ? err.message : 'Erro ao iniciar nova run',
        });
      }
    },

    resumeActiveRun: async (username?: string) => {
      set({ isBusy: true, errorMessage: null });
      try {
        const res = await api.getActiveRun(username);
        if (!res) {
          set({
            isBusy: false,
            errorMessage: 'Nenhuma run ativa encontrada para esta conta.',
          });
          return;
        }
        const map = normalizeMapState(
          res.run.mapStateJson ?? generateAreaMap(res.run.currentAct ?? 1)
        );
        const hydratedRun: RunDTO = {
          ...res.run,
          maxStages: map.totalRows ?? res.run.maxStages,
          mapStateJson: map,
        };
        const hydratedAllies = buildAlliesFromRun(
          hydratedRun,
          res.player.username
        );

        set({
          player: res.player,
          run: hydratedRun,
          allies: hydratedAllies,
          enemies: [],
          eventsLog: res.eventsLog,
          combatLog: [],
          syncState: 'saved',
          isBusy: false,
        });
        syncRunFromAllies();

        const currentNode = map.nodes.find((n) => n.id === map.currentNodeId);
        const isCurrentDone = currentNode
          ? map.completedNodeIds.includes(currentNode.id)
          : true;

        if (!currentNode || isCurrentDone || currentNode.type === 'start') {
          set({ screen: 'map', screenPhase: 'map', activeNodeType: null });
          return;
        }

        // Resume directly inside an unfinished node
        if (
          currentNode.type === 'combat' ||
          currentNode.type === 'elite' ||
          currentNode.type === 'boss'
        ) {
          startBattleEncounter(
            hydratedRun,
            res.player.username,
            `Retomando ${currentNode.label ?? 'combate'} em ${hydratedRun.biome}.`,
            currentNode.type,
            currentNode.row,
            inferNodeDifficulty(currentNode)
          );
        } else if (currentNode.type === 'event') {
          const myUnlocked = new Set<string>(
            useAuthStore.getState().unlockedClasses ?? []
          );
          const lockedForMe = UNLOCKABLE_CLASS_IDS.filter(
            (cid) => !myUnlocked.has(cid)
          ) as UnlockableClassId[];
          const eventsSinceLastEvo = Number(
            hydratedRun.storyFlagsJson?.events_since_last_evolution ?? 0
          );
          const directed = pickNextEvent({
            act: hydratedRun.currentAct ?? 1,
            row: currentNode.row,
            currentBiome: resolveBiomeId(
              hydratedRun.currentBiome ??
                hydratedRun.mapStateJson?.biomeId ??
                hydratedRun.biome,
              hydratedRun.currentAct ?? 1
            ),
            party: hydratedRun.statsJson.party ?? [],
            lockedClassesInRoom: lockedForMe,
            visitedEventIds: hydratedRun.visitedEventsJson ?? [],
            eventsSinceLastEvolution: eventsSinceLastEvo,
            storyFlags: hydratedRun.storyFlagsJson ?? {},
          });
          set({
            screen: 'event',
            screenPhase: 'event',
            currentEvent: directed.kind === 'regular' ? directed.event : null,
            currentBranchingEvent:
              directed.kind === 'branching' ? directed.event : null,
            activeEventState:
              directed.kind === 'branching'
                ? {
                    eventId: directed.event.id,
                    currentNodeId: directed.event.startNodeId,
                    stepIndex: 1,
                    dialogueHistory: [],
                    accumulatedEffectsSummary: [],
                    isFinished: false,
                    pendingSpecialCombat: null,
                  }
                : null,
            currentUnlockEvent:
              directed.kind === 'unlock' ? directed.event : null,
            currentEvolutionEvent:
              directed.kind === 'evolution' ? directed.event : null,
            lastEventResolution: null,
          });
        } else if (currentNode.type === 'shop') {
          let shopRun = hydratedRun;
          try {
            const entered = await api.enterSoloShop(hydratedRun.id);
            shopRun = entered.run;
          } catch {
            // Keep hydratedRun if shop-enter temporarily fails
          }
          set({
            run: shopRun,
            screen: 'shop',
            screenPhase: 'shop',
            shopStock: buildShopStockForRun(shopRun),
          });
        } else if (currentNode.type === 'campfire') {
          set({ screen: 'campfire', screenPhase: 'campfire' });
        } else {
          set({ screen: 'map', screenPhase: 'map' });
        }
      } catch (err) {
        set({
          isBusy: false,
          errorMessage:
            err instanceof Error ? err.message : 'Erro ao retomar run',
        });
      }
    },

    returnToMenu: () =>
      set({
        screen: 'menu',
        screenPhase: 'title',
        currentEvent: null,
        lastEventResolution: null,
        activeCombatModifier: null,
        activeNodeType: null,
        shopStock: null,
        lastAreaRewards: null,
        bossChargingWarning: null,
        pendingSkillId: null,
        pendingTargetTeam: null,
        itemsMenuOpen: false,
        progressionModalOpen: false,
        mapModalOpen: null,
        unseenLootCount: 0,
        pendingEventAfterLevelUp: false,
        pendingPhaseAfterLevelUp: null,
        activeVfx: [],
        damagePopups: [],
        cameraShake: null,
        isBusy: false,
      }),

    selectMapNode: async (nodeId: string) => {
      const { run, player, isBusy } = get();
      if (!run || !run.mapStateJson || isBusy) return;

      const map = run.mapStateJson;
      const currentNode = map.nodes.find((n) => n.id === map.currentNodeId);
      if (!currentNode) return;
      if (!map.completedNodeIds.includes(currentNode.id)) return;
      if (!currentNode.connections.includes(nodeId)) return;

      const targetNode = map.nodes.find((n) => n.id === nodeId);
      if (!targetNode) return;

      sound.playClick();
      set({ isBusy: true, errorMessage: null, lastEliteRelicDrop: null });

      const updatedMap: MapState = {
        ...map,
        currentNodeId: targetNode.id,
        visitedNodeIds: Array.from(
          new Set([...map.visitedNodeIds, targetNode.id])
        ),
      };

      const updatedRun: RunDTO = {
        ...run,
        currentStage: targetNode.row + 1,
        mapStateJson: updatedMap,
      };

      const saved = await persistRun(updatedRun, 'Caminho salvo no NeonDB');

      if (
        targetNode.type === 'combat' ||
        targetNode.type === 'elite' ||
        targetNode.type === 'boss'
      ) {
        const diff = inferNodeDifficulty(targetNode) ?? 'easy';
        const totalRows = updatedMap.totalRows ?? MAP_TOTAL_ROWS;
        startBattleEncounter(
          saved,
          player?.username,
          `${
            targetNode.type === 'boss'
              ? `CHEFE DA ÁREA: ${targetNode.label}!`
              : targetNode.type === 'elite'
              ? 'Inimigos de Elite bloqueiam o caminho! (+35% HP, +20% Dano • 1.8x XP, 2x Ouro + Relíquia!)'
              : diff === 'hard'
              ? `Combate Árduo em ${saved.biome} (Nó ${targetNode.row + 1}/${totalRows}) — Inimigos +15% mais fortes • +25% XP/Ouro!`
              : `Encontro em ${saved.biome} (Nó ${targetNode.row + 1}/${totalRows}).`
          }`,
          targetNode.type,
          targetNode.row,
          diff
        );
        return;
      }

      if (targetNode.type === 'event') {
        const myUnlocked = new Set<string>(
          useAuthStore.getState().unlockedClasses ?? []
        );
        const lockedForMe = UNLOCKABLE_CLASS_IDS.filter(
          (cid) => !myUnlocked.has(cid)
        ) as UnlockableClassId[];
        const eventsSinceLastEvo = Number(
          saved.storyFlagsJson?.events_since_last_evolution ?? 0
        );

        const directed = pickNextEvent({
          act: saved.currentAct ?? 1,
          row: targetNode.row,
          currentBiome: resolveBiomeId(
            saved.currentBiome ?? saved.mapStateJson?.biomeId ?? saved.biome,
            saved.currentAct ?? 1
          ),
          party: saved.statsJson.party ?? [],
          lockedClassesInRoom: lockedForMe,
          visitedEventIds: saved.visitedEventsJson ?? [],
          eventsSinceLastEvolution: eventsSinceLastEvo,
          storyFlags: saved.storyFlagsJson ?? {},
        });

        sound.playEventOpen();

        if (directed.kind === 'evolution') {
          const updatedRun: RunDTO = {
            ...saved,
            visitedEventsJson: Array.from(
              new Set([...(saved.visitedEventsJson ?? []), directed.event.id])
            ),
            storyFlagsJson: {
              ...(saved.storyFlagsJson ?? {}),
              events_since_last_evolution: 0,
            },
          };
          await persistRun(updatedRun);
          set({
            screen: 'event',
            screenPhase: 'event',
            activeNodeType: 'event',
            currentEvent: null,
            currentUnlockEvent: null,
            currentEvolutionEvent: directed.event,
            lastEventResolution: null,
            isBusy: false,
          });
          return;
        }

        if (directed.kind === 'unlock') {
          const updatedRun: RunDTO = {
            ...saved,
            storyFlagsJson: {
              ...(saved.storyFlagsJson ?? {}),
              events_since_last_evolution: eventsSinceLastEvo + 1,
            },
          };
          await persistRun(updatedRun);
          set({
            screen: 'event',
            screenPhase: 'event',
            activeNodeType: 'event',
            currentEvent: null,
            currentUnlockEvent: directed.event,
            currentEvolutionEvent: null,
            lastEventResolution: null,
            isBusy: false,
          });
          return;
        }

        if (directed.kind === 'branching') {
          const updatedRun: RunDTO = {
            ...saved,
            storyFlagsJson: {
              ...(saved.storyFlagsJson ?? {}),
              events_since_last_evolution: eventsSinceLastEvo + 1,
            },
          };
          await persistRun(updatedRun);
          set({
            screen: 'event',
            screenPhase: 'event',
            activeNodeType: 'event',
            currentEvent: null,
            currentBranchingEvent: directed.event,
            activeEventState: {
              eventId: directed.event.id,
              currentNodeId: directed.event.startNodeId,
              stepIndex: 1,
              dialogueHistory: [],
              accumulatedEffectsSummary: [],
              isFinished: false,
              pendingSpecialCombat: null,
            },
            currentUnlockEvent: null,
            currentEvolutionEvent: null,
            lastEventResolution: null,
            isBusy: false,
          });
          return;
        }

        const updatedRun: RunDTO = {
          ...saved,
          storyFlagsJson: {
            ...(saved.storyFlagsJson ?? {}),
            events_since_last_evolution: eventsSinceLastEvo + 1,
          },
        };
        await persistRun(updatedRun);
        set({
          screen: 'event',
          screenPhase: 'event',
          activeNodeType: 'event',
          currentEvent: directed.event,
          currentBranchingEvent: null,
          activeEventState: null,
          currentUnlockEvent: null,
          currentEvolutionEvent: null,
          lastEventResolution: null,
          isBusy: false,
        });
        return;
      }

      if (targetNode.type === 'shop') {
        sound.playEventOpen();
        let shopRun = saved;
        try {
          const entered = await api.enterSoloShop(saved.id);
          shopRun = entered.run;
        } catch {
          // Keep saved run if shop-enter temporarily fails
        }
        set({
          run: shopRun,
          screen: 'shop',
          screenPhase: 'shop',
          activeNodeType: 'shop',
          shopStock: buildShopStockForRun(shopRun),
          isBusy: false,
        });
        return;
      }

      if (targetNode.type === 'campfire') {
        sound.playFocus();
        set({
          screen: 'campfire',
          screenPhase: 'campfire',
          activeNodeType: 'campfire',
          campfireActionUsed: false,
          campfireBlessingAt: 0,
          campfireResultNote: null,
          isBusy: false,
        });
        return;
      }

      set({ screen: 'map', screenPhase: 'map', isBusy: false });
    },

    buyShopOffer: async (
      offerId: string,
      replaceExistingArtifact = false
    ) => {
      const { run, allies, isBusy } = get();
      if (!run || isBusy) {
        return { ok: false, error: 'Loja indisponível no momento.' };
      }

      set({ isBusy: true, errorMessage: null });
      try {
        const res = await api.buySoloShopOffer(run.id, {
          offerId,
          replaceExistingArtifact,
        });
        if (Array.isArray(res.discoveredRecipeIds)) {
          useAuthStore.getState().setDiscoveredRecipes(res.discoveredRecipeIds);
        }

        // Sync live ally stats if artifact or stats changed on server
        const nextParty = res.run.statsJson?.party;
        const nextAllies =
          Array.isArray(nextParty) && nextParty.length > 0
            ? allies.map((hero, idx) => {
                const updated = nextParty[idx];
                if (!updated) return hero;
                return {
                  ...hero,
                  hp: updated.hp,
                  maxHp: updated.maxHp,
                  mana: updated.mana,
                  maxMana: updated.maxMana,
                  atk: updated.atk,
                  mag: updated.mag,
                  def: updated.def,
                  res: updated.res,
                  spd: updated.spd,
                  crit: updated.crit,
                };
              })
            : allies;

        sound.playLevelUp();
        set({
          run: res.run,
          allies: nextAllies,
          saveToastMessage: 'Compra concluída e salva no NeonDB!',
          isBusy: false,
        });
        return { ok: true };
      } catch (err) {
        set({ isBusy: false });
        if (err instanceof ApiError && err.status === 409) {
          const payload = err.payload as
            | {
                requiresConfirmation?: boolean;
                currentArtifactId?: string;
                error?: string;
              }
            | undefined;
          if (payload?.requiresConfirmation) {
            return {
              ok: false,
              requiresConfirmation: true,
              currentArtifactId: payload.currentArtifactId,
              error: payload.error ?? err.message,
            };
          }
        }
        const msg =
          err instanceof Error ? err.message : 'Erro ao comprar oferta.';
        set({ errorMessage: msg });
        return { ok: false, error: msg };
      }
    },

    buyShopConsumable: async (item: InventoryItem, price: number) => {
      const { run, isBusy } = get();
      if (!run || isBusy || run.gold < price) return;

      sound.playClick();
      set({ isBusy: true });

      const nextInventory = [...run.inventoryJson];
      const idx = nextInventory.findIndex((i) => i.id === item.id);
      if (idx >= 0) {
        nextInventory[idx] = {
          ...nextInventory[idx],
          quantity: nextInventory[idx].quantity + 1,
        };
      } else {
        nextInventory.push({
          ...item,
          quantity: 1,
          effect: item.effect ? { ...item.effect } : undefined,
        });
      }

      const updatedRun: RunDTO = {
        ...run,
        gold: run.gold - price,
        inventoryJson: nextInventory,
      };

      await persistRun(updatedRun, `${item.name} comprado!`);
      set({ isBusy: false });
    },

    buyShopRelic: async (
      relic: RelicDTO,
      price: number,
      replaceExisting = false
    ) => {
      const { run, allies, shopStock, isBusy } = get();
      if (!run || !shopStock || isBusy) {
        return { ok: false, error: 'Loja indisponível no momento.' };
      }

      const currentArtifact = getActiveArtifactFromList(run.relicsJson);
      if (currentArtifact && currentArtifact.id === relic.id) {
        return { ok: false, error: 'Você já possui este artefato equipado.' };
      }

      if (run.gold < price) {
        return {
          ok: false,
          error: 'Ouro insuficiente para comprar este artefato.',
        };
      }

      if (
        currentArtifact &&
        (run.relicsJson?.length ?? 0) >= MAX_ARTIFACTS_PER_PLAYER &&
        !replaceExisting
      ) {
        return {
          ok: false,
          requiresConfirmation: true,
          currentArtifactId: currentArtifact.id,
        };
      }

      sound.playLevelUp();
      set({ isBusy: true });

      const nextRelicsList: RelicDTO[] = [relic];

      // Deterministically recalculate ALL Solo heroes with the new single artifact
      // (removing any previous artifact bonuses cleanly and clamping current HP/Mana!)
      const recalculatedAllies = allies.map((hero) => {
        const computed = recalculateHeroStats(
          normalizeClassName(hero.className),
          hero.level,
          hero.allocatedStats,
          hero.eventBonuses,
          hero.evolutionId,
          hero.equipment,
          relic
        );
        const hpGain = Math.max(0, computed.maxHp - hero.maxHp);
        const manaGain = Math.max(0, computed.maxMana - hero.maxMana);
        const nextHp =
          hero.hp > 0
            ? Math.max(1, Math.min(computed.maxHp, hero.hp + hpGain))
            : 0;
        const nextMana = Math.max(
          0,
          Math.min(computed.maxMana, hero.mana + manaGain)
        );
        return {
          ...hero,
          hp: nextHp,
          maxHp: computed.maxHp,
          mana: nextMana,
          maxMana: computed.maxMana,
          atk: computed.atk,
          mag: computed.mag,
          def: computed.def,
          res: computed.res,
          spd: computed.spd,
          crit: computed.crit,
        };
      });

      const nextParty = recalculatedAllies.map((live, idx) =>
        toPartyMemberState(live, idx)
      );
      const leader = nextParty[0];

      const updatedRun: RunDTO = {
        ...run,
        gold: run.gold - price,
        relicsJson: nextRelicsList,
        hp: leader?.hp ?? run.hp,
        maxHp: leader?.maxHp ?? run.maxHp,
        mana: leader?.mana ?? run.mana,
        maxMana: leader?.maxMana ?? run.maxMana,
        statsJson: {
          ...run.statsJson,
          atk: leader?.atk ?? run.statsJson.atk,
          mag: leader?.mag ?? run.statsJson.mag,
          def: leader?.def ?? run.statsJson.def,
          res: leader?.res ?? run.statsJson.res,
          spd: leader?.spd ?? run.statsJson.spd,
          crit: leader?.crit ?? run.statsJson.crit,
          party: nextParty,
        },
      };

      const nextStock: ShopStock = {
        ...shopStock,
        relics: shopStock.relics.map((entry) =>
          entry.relic.id === relic.id ? { ...entry, purchased: true } : entry
        ),
      };

      set({ allies: recalculatedAllies, run: updatedRun });
      await persistRun(
        updatedRun,
        currentArtifact
          ? `Artefato substituído por ${relic.name}!`
          : `Artefato ${relic.name} equipado!`
      );
      set({ shopStock: nextStock, isBusy: false });
      return { ok: true };
    },

    healHeroAtShop: async (heroId: string) => {
      const { run, allies, shopStock, isBusy } = get();
      if (!run || !shopStock || isBusy) return;
      const hero = allies.find((a) => a.id === heroId);
      if (!hero) return;

      const isFallen = hero.hp <= 0;
      const price = isFallen ? shopStock.revivePrice : shopStock.healPrice;
      if (run.gold < price) return;
      if (!isFallen && hero.hp >= hero.maxHp) return;

      sound.playFocus();
      set({ isBusy: true });

      const nextHp = isFallen
        ? Math.max(1, Math.round(hero.maxHp * 0.5))
        : Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.4));

      const nextAllies = allies.map((a) =>
        a.id === heroId ? { ...a, hp: nextHp } : a
      );
      set({ allies: nextAllies });

      const synced = syncRunFromAllies() ?? run;
      const updatedRun: RunDTO = {
        ...synced,
        gold: synced.gold - price,
      };
      await persistRun(
        updatedRun,
        isFallen
          ? `${hero.name} revivido pelo Curandeiro!`
          : `${hero.name} curado (+40% HP)!`
      );
      set({ isBusy: false });
    },

    leaveShop: async () => {
      const { run, isBusy } = get();
      if (!run || isBusy) return;
      sound.playClick();
      set({ isBusy: true });

      const completedMap = markNodeCompletedInMap(run.mapStateJson);
      const updatedRun: RunDTO = {
        ...run,
        mapStateJson: completedMap
          ? { ...completedMap, shopState: null }
          : null,
      };
      await persistRun(updatedRun, 'Progresso salvo');
      set({
        screen: 'map',
        screenPhase: 'map',
        shopStock: null,
        activeNodeType: null,
        isBusy: false,
      });
    },

    chooseCampfireAction: async (action: 'rest' | 'sharpen' | 'stories') => {
      const { run, allies, isBusy, campfireActionUsed } = get();
      if (!run || isBusy || campfireActionUsed) return;
      sound.playLevelUp();
      set({ isBusy: true });

      const area = getAreaConfig(run.currentAct ?? 1);
      let nextAllies = allies;
      let nextMods: NextCombatModifiers = {
        ...(run.nextCombatModifiersJson ?? {}),
      };
      let resultNote = '';

      if (action === 'rest') {
        nextAllies = allies.map((a) => ({
          ...a,
          hp:
            a.hp <= 0
              ? Math.max(1, Math.round(a.maxHp * 0.4))
              : Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.55)),
          mana: a.maxMana,
        }));
        resultNote =
          'Descanso Profundo: +55% HP e 100% Mana para heróis vivos (caídos reanimados com 40% HP)!';
      } else if (action === 'sharpen') {
        nextAllies = allies.map((a) => ({
          ...a,
          hp:
            a.hp > 0
              ? Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.25))
              : a.hp,
          mana: Math.min(a.maxMana, a.mana + Math.round(a.maxMana * 0.6)),
        }));
        nextMods = {
          ...nextMods,
          partyDamageBonusPct: (nextMods.partyDamageBonusPct ?? 0) + 0.18,
          sourceNote: 'Fogueira: +18% ATK e MAG no próximo combate!',
        };
        resultNote =
          'Afiar Armas & Meditar: +25% HP, +60% Mana e +18% ATK/MAG no próximo combate!';
      } else {
        const xpBonus = Math.round(35 * area.statMultiplier);
        nextAllies = allies.map((hero) => {
          const prevLevel = hero.level;
          let xp = hero.xp + xpBonus;
          let level = hero.level;
          let xpToNext = hero.xpToNext;
          let unspentStatPoints = hero.unspentStatPoints;
          let levelsGained = 0;

          while (xp >= xpToNext) {
            xp -= xpToNext;
            level += 1;
            xpToNext = getXpToNext(level);
            unspentStatPoints += 3;
            levelsGained += 1;
          }

          const normClass = normalizeClassName(hero.className);
          const prog =
            levelsGained > 0
              ? applyLevelUpSkillProgression(
                  {
                    className: normClass,
                    evolutionId: hero.evolutionId,
                    level: prevLevel,
                    skills: hero.skills,
                    learnedClassSkillIds: hero.learnedClassSkillIds,
                    recentlyAutoLearnedSkillIds: hero.recentlyAutoLearnedSkillIds,
                    masterySkillIds: hero.masterySkillIds,
                    unlockedSkillIds: hero.unlockedSkillIds,
                    pendingRandomSkillOffers: hero.pendingRandomSkillOffers,
                  },
                  prevLevel,
                  level
                )
              : null;
          const computed = recalculateHeroStats(
            normClass,
            level,
            hero.allocatedStats,
            hero.eventBonuses,
            hero.evolutionId,
            hero.equipment,
            resolveHeroActiveArtifact(hero, run.relicsJson)
          );
          const baseHeal =
            hero.hp > 0 ? Math.round(computed.maxHp * 0.3) : 0;
          const levelHeal =
            hero.hp > 0
              ? Math.round(computed.maxHp * 0.15) * levelsGained
              : 0;
          const nextHp =
            hero.hp > 0
              ? Math.min(computed.maxHp, hero.hp + baseHeal + levelHeal)
              : hero.hp;
          const nextMana = Math.min(
            computed.maxMana,
            hero.mana + Math.round(computed.maxMana * 0.7)
          );
          const nextLearned = prog
            ? prog.learnedClassSkillIds
            : hero.learnedClassSkillIds;
          const nextMastery = Array.from(
            new Set([...(hero.masterySkillIds ?? []), ...(hero.unlockedSkillIds ?? [])])
          );
          const nextSkills = prog
            ? buildSkillsForHero(
                normClass,
                nextMastery,
                hero.upgradedSkillIds,
                hero.evolutionId,
                nextMastery,
                nextLearned,
                level
              )
            : hero.skills;

          return {
            ...hero,
            level,
            xp,
            xpToNext,
            unspentStatPoints,
            learnedClassSkillIds: nextLearned,
            recentlyAutoLearnedSkillIds: prog
              ? prog.recentlyAutoLearnedSkillIds
              : hero.recentlyAutoLearnedSkillIds,
            pendingRandomSkillOffers: prog
              ? prog.pendingRandomSkillOffers
              : hero.pendingRandomSkillOffers,
            pendingSkillMilestones: [],
            skills: nextSkills,
            title: `${hero.evolutionName ?? hero.className} Nv.${level}`,
            hp: nextHp,
            maxHp: computed.maxHp,
            mana: nextMana,
            maxMana: computed.maxMana,
            atk: computed.atk,
            mag: computed.mag,
            def: computed.def,
            res: computed.res,
            spd: computed.spd,
            crit: computed.crit,
          };
        });
        resultNote = `Contar Histórias / Vigília: +30% HP, +70% Mana e +${xpBonus} XP para cada herói!`;
      }

      set({
        allies: nextAllies,
        campfireActionUsed: true,
        campfireBlessingAt: performance.now(),
        campfireBlessingOwnerId: null,
        campfireResultNote: resultNote,
      });

      const synced = syncRunFromAllies() ?? run;
      const updatedRun: RunDTO = {
        ...synced,
        mapStateJson: markNodeCompletedInMap(synced.mapStateJson),
        nextCombatModifiersJson: nextMods,
      };

      await persistRun(updatedRun, 'Acampamento salvo no NeonDB');
      set({ isBusy: false });
    },

    triggerCampfireBlessing: (ownerPlayerId = null) => {
      set({
        campfireBlessingAt: performance.now(),
        campfireBlessingOwnerId: ownerPlayerId,
      });
    },

    leaveCampfire: async () => {
      const { run, allies, isBusy } = get();
      if (!run || isBusy) return;
      sound.playClick();

      const hasPendingProgression = allies.some(
        (a) =>
          a.unspentStatPoints > 0 ||
          (a.pendingRandomSkillOffers?.length ?? 0) > 0
      );
      if (hasPendingProgression) {
        set({
          progressionModalOpen: true,
          pendingEventAfterLevelUp: true,
          pendingPhaseAfterLevelUp: 'map',
          campfireActionUsed: false,
          campfireResultNote: null,
        });
        return;
      }

      set({
        screen: 'map',
        screenPhase: 'map',
        activeNodeType: null,
        campfireActionUsed: false,
        campfireResultNote: null,
      });
    },

    advanceToNextArea: async (chosenBiomeId?: BiomeId) => {
      const { run, allies, isBusy } = get();
      if (!run || isBusy) return;

      const currentAct = run.currentAct ?? 1;
      const currentBiomeId = resolveBiomeId(
        run.currentBiome ??
          run.mapStateJson?.biomeId ??
          run.mapStateJson?.areaId ??
          run.biome,
        currentAct
      );
      const allowedNext = getNextBiomeChoices(currentBiomeId);

      // Ato 3 (Abismo / Vulcão) concluído -> encerra a campanha com vitória da rota!
      if (allowedNext.length === 0) {
        await get().claimVictoryAndFinishRun();
        return;
      }

      const nextBiomeId: BiomeId =
        chosenBiomeId && allowedNext.includes(chosenBiomeId)
          ? chosenBiomeId
          : allowedNext[0];
      const nextBiomeDef = BIOMES[nextBiomeId];
      const nextAct = nextBiomeDef.act;
      const nextArea = getAreaConfig(nextAct, nextBiomeId);
      const nextMap = generateAreaMap(nextAct, nextBiomeId);
      const routeBranch = getCampaignRouteForBiome(nextBiomeId);

      sound.playVictory();
      set({ isBusy: true });

      // Inter-act transition rest: +40% maxHp (revives fallen to 40%) and 100% maxMana!
      const recoveredAllies = allies.map((a) => ({
        ...a,
        hp:
          a.hp <= 0
            ? Math.max(1, Math.round(a.maxHp * 0.4))
            : Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.4)),
        mana: a.maxMana,
        shield: 0,
        statuses: [],
        skillCooldowns: {},
      }));

      set({ allies: recoveredAllies });
      const synced = syncRunFromAllies() ?? run;

      const updatedRun: RunDTO = {
        ...synced,
        currentAct: nextAct,
        currentBiome: nextBiomeId,
        campaignRoute: routeBranch ?? synced.campaignRoute ?? null,
        biome: nextArea.name,
        currentStage: 1,
        maxStages: nextMap.totalRows ?? MAP_TOTAL_ROWS,
        mapStateJson: nextMap,
        nextCombatModifiersJson: {},
        storyFlagsJson: {
          ...(synced.storyFlagsJson ?? {}),
          current_biome_id: nextBiomeId,
          ...(routeBranch ? { campaign_route: routeBranch } : {}),
        },
      };

      await persistRun(updatedRun, `Avançou para ${nextArea.name}!`);
      set({
        screen: 'map',
        screenPhase: 'map',
        transitionMode: null,
        lastAreaRewards: null,
        activeNodeType: null,
        isBusy: false,
      });
    },

    claimVictoryAndFinishRun: async () => {
      const { run, isBusy } = get();
      if (!run || isBusy) return;
      sound.playVictory();
      set({ isBusy: true });

      const currentBiomeId = resolveBiomeId(
        run.currentBiome ??
          run.mapStateJson?.biomeId ??
          run.mapStateJson?.areaId ??
          run.biome,
        run.currentAct ?? 3
      );
      const completedRoute =
        run.campaignRoute ?? getCampaignRouteForBiome(currentBiomeId);
      const victoryBossId =
        run.victoryBossId ?? BIOMES[currentBiomeId].bossId;

      const victoryRun: RunDTO = {
        ...run,
        status: 'victory',
        currentBiome: currentBiomeId,
        campaignRoute: completedRoute,
        victoryBossId,
      };
      await persistRun(victoryRun, 'Vitória eternizada no NeonDB!');
      try {
        const fullLog = await api.getRunEvents(victoryRun.id);
        set({ eventsLog: fullLog });
      } catch {
        // keep local fallback
      }
      set({
        screen: 'campaign_victory',
        screenPhase: 'campaign_victory',
        transitionMode: null,
        lastAreaRewards: null,
        isBusy: false,
      });
    },

    chooseEventOption: async (choice: EventChoice) => {
      const { run, currentEvent, isBusy } = get();
      if (!run || !currentEvent || isBusy) return;

      if (choice.requiresGold && run.gold < choice.requiresGold) {
        set({ errorMessage: `Você precisa de ${choice.requiresGold} de Ouro.` });
        return;
      }
      if (choice.requiresMana && run.mana < choice.requiresMana) {
        set({ errorMessage: `Você precisa de ${choice.requiresMana} de Mana.` });
        return;
      }

      set({ isBusy: true, errorMessage: null, syncState: 'saving' });

      const resolution = choice.resolve(run);

      const nextInventory = [...run.inventoryJson];
      for (const added of resolution.addItems ?? []) {
        const existingIdx = nextInventory.findIndex((i) => i.id === added.id);
        if (existingIdx >= 0) {
          nextInventory[existingIdx] = {
            ...nextInventory[existingIdx],
            quantity: nextInventory[existingIdx].quantity + added.quantity,
          };
        } else {
          nextInventory.push({
            ...added,
            effect: added.effect ? { ...added.effect } : undefined,
          });
        }
      }

      const nextMaterials: MaterialStack[] =
        resolution.grantMaterials && resolution.grantMaterials.length > 0
          ? mergeMaterialStacks(
              run.materialsJson ?? [],
              resolution.grantMaterials
            )
          : [...(run.materialsJson ?? [])];
      const nextEquipmentBag: EquipmentInstance[] = [
        ...(run.equipmentBagJson ?? []),
      ];
      if (resolution.grantRandomEquipment) {
        const rolledEq = pickRandomCraftableEquipment(
          resolution.grantRandomEquipment.tier,
          { slot: resolution.grantRandomEquipment.slot }
        );
        if (rolledEq) {
          nextEquipmentBag.push({ instanceId: uid('eq'), itemId: rolledEq.id });
        }
      }
      if (resolution.grantRecipeId) {
        const authState = useAuthStore.getState();
        const pickedRec =
          resolution.grantRecipeId === 'random_unknown'
            ? pickRandomUnknownRecipe(authState.discoveredRecipes ?? [])
            : null;
        const targetRecId =
          resolution.grantRecipeId === 'random_unknown'
            ? pickedRec?.id ?? null
            : resolution.grantRecipeId;
        if (targetRecId) {
          authState.addDiscoveredRecipe(targetRecId);
          void api.discoverPlayerRecipe(targetRecId).catch(() => {});
        }
      }

      // NO permanent stat buffs from events — only HP/Mana recovery/costs!
      const prevParty = ensurePartyInRun(run, run.username);
      const nextParty: PartyMemberState[] = prevParty.map((m) => ({
        ...m,
        hp: Math.max(1, Math.min(m.maxHp, m.hp + (resolution.hpDelta ?? 0))),
        mana: Math.max(
          0,
          Math.min(m.maxMana, m.mana + (resolution.manaDelta ?? 0))
        ),
      }));

      const leader = nextParty[0];
      const nextGold = Math.max(0, run.gold + (resolution.goldDelta ?? 0));
      const visitedSet = new Set(run.visitedEventsJson ?? []);
      visitedSet.add(currentEvent.id);

      const flagsPatch = {
        ...(resolution.storyFlagsPatch ?? {}),
        ...(resolution.nextCombatModifier
          ? { next_combat_modifier: resolution.nextCombatModifier }
          : {}),
        ...(resolution.startNextCombatWithCurse
          ? { next_combat_curse: resolution.startNextCombatWithCurse }
          : {}),
      };

      const mergedFlags = {
        ...(run.storyFlagsJson ?? {}),
        ...flagsPatch,
      };

      try {
        const { eventLog } = await api.logRunEvent(run.id, {
          stageNumber: run.currentStage,
          eventId: currentEvent.id,
          choiceId: choice.id,
          outcomeText: resolution.outcomeText,
          storyFlagsPatch: flagsPatch,
        });

        const nextModifiers: NextCombatModifiers = {
          ...(run.nextCombatModifiersJson ?? {}),
          ...(resolution.nextCombatModifier
            ? {
                combatModifier:
                  resolution.nextCombatModifier === 'elite_recompensa_dobrada'
                    ? 'combate_elite'
                    : resolution.nextCombatModifier,
              }
            : {}),
          ...(resolution.startNextCombatWithCurse
            ? { startCurse: resolution.startNextCombatWithCurse }
            : {}),
        };

        const updatedRun: RunDTO = {
          ...run,
          level: leader.level,
          xp: leader.xp,
          xpToNext: leader.xpToNext,
          hp: leader.hp,
          maxHp: leader.maxHp,
          mana: leader.mana,
          maxMana: leader.maxMana,
          gold: nextGold,
          statsJson: {
            ...run.statsJson,
            atk: leader.atk,
            mag: leader.mag,
            def: leader.def,
            res: leader.res,
            spd: leader.spd,
            crit: leader.crit,
            party: nextParty,
          },
          inventoryJson: nextInventory,
          materialsJson: nextMaterials,
          equipmentBagJson: nextEquipmentBag,
          storyFlagsJson: mergedFlags,
          visitedEventsJson: Array.from(visitedSet),
          nextCombatModifiersJson: nextModifiers,
          mapStateJson: markNodeCompletedInMap(run.mapStateJson),
        };

        // Keep live allies synced with post-event HP/Mana/Buffs
        const refreshedAllies = buildAlliesFromRun(updatedRun, run.username);
        set({ allies: refreshedAllies });

        await persistRun(updatedRun, 'Escolha salva no NeonDB');

        const modText = resolution.nextCombatModifier
          ? ` [${COMBAT_MODIFIER_LABELS[resolution.nextCombatModifier].title}]`
          : '';

        set((state) => ({
          eventsLog: [...state.eventsLog, eventLog],
          lastEventResolution: resolution,
          isBusy: false,
          combatLog: [
            ...state.combatLog,
            makeLog(
              `[Evento] ${currentEvent.title}: ${resolution.outcomeText}${modText}`,
              'event'
            ),
          ].slice(-30),
        }));
      } catch (err) {
        set({
          isBusy: false,
          syncState: 'error',
          errorMessage:
            err instanceof Error
              ? err.message
              : 'Erro ao salvar decisão do evento no NeonDB',
        });
      }
    },

    acceptUnlockEventChallenge: async () => {
      const { run, player, currentUnlockEvent, isBusy } = get();
      if (!run || !currentUnlockEvent || isBusy) return;

      sound.playClick();
      set({ isBusy: true });

      const visited = Array.from(
        new Set([...(run.visitedEventsJson ?? []), currentUnlockEvent.id])
      );
      const updatedRun: RunDTO = {
        ...run,
        visitedEventsJson: visited,
      };
      try {
        await api.logRunEvent(run.id, {
          stageNumber: run.currentStage,
          eventId: currentUnlockEvent.id,
          choiceId: 'accept',
          outcomeText: `Desafio aceito: ${currentUnlockEvent.combatMetadata.encounterTitle}!`,
        });
      } catch {
        // non-blocking event log
      }
      const saved = await persistRun(updatedRun);
      const currentNode = saved.mapStateJson?.nodes.find(
        (n) => n.id === saved.mapStateJson?.currentNodeId
      );

      startBattleEncounter(
        saved,
        player?.username,
        `DESAFIO DE DESBLOQUEIO (${currentUnlockEvent.unlockClassName}): ${currentUnlockEvent.combatMetadata.encounterTitle}!`,
        'elite',
        currentNode?.row ?? Math.max(1, saved.currentStage - 1),
        'elite',
        currentUnlockEvent
      );
    },

    avoidUnlockEventChallenge: async () => {
      const { run, allies, currentUnlockEvent, isBusy } = get();
      if (!run || !currentUnlockEvent || isBusy) return;

      sound.playClick();
      set({ isBusy: true });

      const visited = Array.from(
        new Set([...(run.visitedEventsJson ?? []), currentUnlockEvent.id])
      );
      const nextAllies = allies.map((h) => {
        if (!currentUnlockEvent.avoidHpLossPct || h.hp <= 0) return h;
        const loss = Math.max(
          1,
          Math.round(h.maxHp * currentUnlockEvent.avoidHpLossPct)
        );
        return { ...h, hp: Math.max(1, h.hp - loss) };
      });
      set({ allies: nextAllies });
      const synced = syncRunFromAllies() ?? run;
      const updatedRun: RunDTO = {
        ...synced,
        gold: Math.max(
          0,
          synced.gold - (currentUnlockEvent.avoidGoldLoss ?? 0)
        ),
        visitedEventsJson: visited,
      };
      try {
        await api.logRunEvent(run.id, {
          stageNumber: run.currentStage,
          eventId: currentUnlockEvent.id,
          choiceId: 'avoid',
          outcomeText: currentUnlockEvent.avoidOutcomeText,
        });
      } catch {
        // non-blocking
      }
      await persistRun(updatedRun, 'Escolha salva');
      const tags: string[] = [];
      if (currentUnlockEvent.avoidGoldLoss)
        tags.push(`-${currentUnlockEvent.avoidGoldLoss} Ouro`);
      if (currentUnlockEvent.avoidHpLossPct)
        tags.push(
          `-${Math.round(currentUnlockEvent.avoidHpLossPct * 100)}% HP`
        );
      set({
        lastEventResolution: {
          outcomeText: currentUnlockEvent.avoidOutcomeText,
          summaryTags: tags,
        },
        isBusy: false,
      });
    },

    chooseSoloEvolutionPath: async (evolutionId: string) => {
      const { run, allies, currentEvolutionEvent, isBusy } = get();
      if (!run || !currentEvolutionEvent || isBusy) return;
      const evo = findEvolutionById(evolutionId);
      if (!evo) return;

      sound.playLevelUp();
      set({ isBusy: true });

      const nextAllies = allies.map((h) => {
        const baseId = h.baseClassId ?? getClassIdFromName(h.className);
        if (baseId === currentEvolutionEvent.baseClassId && !h.evolutionId) {
          return applyCombatantEvolution(h, evolutionId);
        }
        return h;
      });
      set({ allies: nextAllies });
      const synced = syncRunFromAllies() ?? run;
      const completedRun: RunDTO = {
        ...synced,
        mapStateJson: markNodeCompletedInMap(synced.mapStateJson),
      };
      try {
        await api.logRunEvent(run.id, {
          stageNumber: run.currentStage,
          eventId: currentEvolutionEvent.id,
          choiceId: evolutionId,
          outcomeText: `Evolução escolhida: ${evo.name} (${evo.title})!`,
        });
      } catch {
        // non-blocking
      }
      await persistRun(completedRun, `Evoluiu para ${evo.name}!`);
      set({
        currentEvolutionEvent: null,
        currentEvent: null,
        currentUnlockEvent: null,
        lastEventResolution: null,
        screen: 'map',
        screenPhase: 'map',
        activeNodeType: null,
        isBusy: false,
      });
    },

    chooseBranchingEventOption: async (choiceId: string) => {
      const {
        run,
        allies,
        currentBranchingEvent,
        activeEventState,
        isBusy,
      } = get();
      if (!run || !currentBranchingEvent || !activeEventState || isBusy) return;
      if (activeEventState.isFinished) return;

      const currentNode =
        currentBranchingEvent.nodes[activeEventState.currentNodeId];
      const chosen = currentNode?.choices.find((c) => c.id === choiceId);
      if (!currentNode || !chosen) return;

      const condCheck = evaluateEventCondition(chosen.condition, {
        party: allies,
        gold: run.gold,
        storyFlags: run.storyFlagsJson ?? {},
      });
      if (!condCheck.allowed) {
        set({
          errorMessage:
            condCheck.reason ?? 'Condição não atendida para esta escolha.',
        });
        return;
      }

      sound.playClick();
      set({ isBusy: true, errorMessage: null });

      const applySoloEffect = (
        eff: EventEffect | undefined,
        workRun: RunDTO,
        workAllies: BattleCombatant[]
      ): {
        nextRun: RunDTO;
        nextAllies: BattleCombatant[];
        tags: string[];
      } => {
        if (!eff) {
          return { nextRun: workRun, nextAllies: workAllies, tags: [] };
        }

        let nextGold = Math.max(0, workRun.gold + (eff.goldDelta ?? 0));
        let nextInv = [...workRun.inventoryJson];
        let nextRelics = [...(workRun.relicsJson ?? [])];
        let nextEquipmentBag: EquipmentInstance[] = [
          ...(workRun.equipmentBagJson ?? []),
        ];
        let nextMaterials: MaterialStack[] = [...(workRun.materialsJson ?? [])];
        let grantedRecipeName: string | null = null;
        let grantedExclusiveItemName: string | null = null;
        let grantedEquipmentName: string | null = null;
        let transmutedEquipmentName: string | null = null;

        const addConsumable = (item: InventoryItem, qty: number) => {
          const idx = nextInv.findIndex((i) => i.id === item.id);
          if (idx >= 0) {
            nextInv[idx] = {
              ...nextInv[idx],
              quantity: nextInv[idx].quantity + qty,
            };
          } else {
            nextInv.push({ ...item, quantity: qty });
          }
        };

        if (eff.grantItemId) {
          const item = resolveEventItemById(eff.grantItemId);
          if (item) addConsumable(item, item.quantity);
        }

        if (eff.grantConsumable) {
          const item = resolveEventItemById(eff.grantConsumable.itemId);
          if (item) {
            addConsumable(item, Math.max(1, eff.grantConsumable.quantity));
          }
        }

        if (eff.costMaterial && eff.costMaterial.quantity > 0) {
          const cm = eff.costMaterial;
          nextMaterials = nextMaterials
            .map((s) =>
              s.materialId === cm.materialId
                ? { ...s, quantity: Math.max(0, s.quantity - cm.quantity) }
                : s
            )
            .filter((s) => s.quantity > 0);
        }

        const matsToGrant: MaterialStack[] = [];
        if (eff.grantMaterial && eff.grantMaterial.quantity > 0) {
          matsToGrant.push(eff.grantMaterial);
        }
        if (eff.grantMaterials && eff.grantMaterials.length > 0) {
          for (const mStack of eff.grantMaterials) {
            if (mStack.quantity > 0) matsToGrant.push(mStack);
          }
        }
        if (matsToGrant.length > 0) {
          nextMaterials = mergeMaterialStacks(nextMaterials, matsToGrant);
        }

        if (eff.grantEquipmentItemId) {
          const eqDef = getEquipmentDef(eff.grantEquipmentItemId);
          if (eqDef) {
            nextEquipmentBag = [
              ...nextEquipmentBag,
              { instanceId: uid('eq'), itemId: eqDef.id },
            ];
            grantedEquipmentName = eqDef.name;
            set((s) => ({ unseenLootCount: s.unseenLootCount + 1 }));
          }
        }

        if (eff.grantRandomEquipment) {
          const rolledEq = pickRandomCraftableEquipment(
            eff.grantRandomEquipment.tier,
            { slot: eff.grantRandomEquipment.slot }
          );
          if (rolledEq) {
            nextEquipmentBag = [
              ...nextEquipmentBag,
              { instanceId: uid('eq'), itemId: rolledEq.id },
            ];
            grantedEquipmentName = rolledEq.name;
            set((s) => ({ unseenLootCount: s.unseenLootCount + 1 }));
          }
        }

        if (eff.transmuteBagEquipment && nextEquipmentBag.length > 0) {
          const removed = nextEquipmentBag[0];
          const remainingBag = nextEquipmentBag.slice(1);
          const removedDef = getEquipmentDef(removed.itemId);
          const transmuted = pickRandomCraftableEquipment(
            eff.transmuteBagEquipment.targetTier,
            { excludeSlot: removedDef?.slot }
          );
          if (transmuted) {
            nextEquipmentBag = [
              ...remainingBag,
              { instanceId: uid('eq'), itemId: transmuted.id },
            ];
            transmutedEquipmentName = transmuted.name;
            set((s) => ({ unseenLootCount: s.unseenLootCount + 1 }));
          }
        }

        if (eff.grantExclusiveItemId) {
          const exDef = getEquipmentDef(eff.grantExclusiveItemId);
          if (exDef) {
            nextEquipmentBag = [
              ...nextEquipmentBag,
              { instanceId: uid('eq'), itemId: exDef.id },
            ];
            grantedExclusiveItemName = exDef.name;
            get().pushLootToast({
              kind: 'exclusive',
              title: exDef.name,
              subtitle: exDef.passiveDescription ?? exDef.description,
              badge: '★ EXCLUSIVO — NÃO CRAFTÁVEL',
            });
            set((s) => ({ unseenLootCount: s.unseenLootCount + 1 }));
          }
        }

        if (eff.grantRecipeId) {
          const authState = useAuthStore.getState();
          const pickedRec =
            eff.grantRecipeId === 'random_unknown'
              ? pickRandomUnknownRecipe(authState.discoveredRecipes ?? [])
              : null;
          const targetId =
            eff.grantRecipeId === 'random_unknown'
              ? pickedRec?.id ?? null
              : eff.grantRecipeId;
          if (targetId) {
            authState.addDiscoveredRecipe(targetId);
            void api.discoverPlayerRecipe(targetId).catch(() => {});
            const itemDef = pickedRec
              ? getEquipmentDef(pickedRec.resultItemId)
              : undefined;
            grantedRecipeName = itemDef?.name ?? 'Nova Receita';
            get().pushLootToast({
              kind: 'recipe',
              title: `Nova Receita: ${grantedRecipeName}`,
              subtitle: 'Descoberta durante evento',
              badge: 'RECEITA APRENDIDA',
            });
          }
        }

        const nextAllies = workAllies.map((hero) => {
          let h = { ...hero };
          if (eff.hpPercentDelta && h.hp > 0) {
            const delta = Math.round(h.maxHp * eff.hpPercentDelta);
            h.hp = Math.max(1, Math.min(h.maxHp, h.hp + delta));
          }
          if (eff.manaPercentDelta) {
            const delta = Math.round(h.maxMana * eff.manaPercentDelta);
            h.mana = Math.max(0, Math.min(h.maxMana, h.mana + delta));
          }
          if (eff.xpDelta && eff.xpDelta > 0) {
            const prevLevel = h.level;
            let xp = h.xp + eff.xpDelta;
            let level = h.level;
            let xpToNext = h.xpToNext || getXpToNext(level);
            let unspent = h.unspentStatPoints;
            let leveled = false;
            while (xp >= xpToNext) {
              xp -= xpToNext;
              level += 1;
              xpToNext = getXpToNext(level);
              unspent += 3;
              leveled = true;
            }
            if (leveled) {
              const normClass = normalizeClassName(h.className);
              const prog = applyLevelUpSkillProgression(
                {
                  className: normClass,
                  evolutionId: h.evolutionId,
                  level: prevLevel,
                  skills: h.skills,
                  learnedClassSkillIds: h.learnedClassSkillIds,
                  recentlyAutoLearnedSkillIds: h.recentlyAutoLearnedSkillIds,
                  masterySkillIds: h.masterySkillIds,
                  unlockedSkillIds: h.unlockedSkillIds,
                  pendingRandomSkillOffers: h.pendingRandomSkillOffers,
                },
                prevLevel,
                level
              );
              const rec = recalculateHeroStats(
                normClass,
                level,
                h.allocatedStats,
                h.eventBonuses,
                h.evolutionId,
                h.equipment,
                resolveHeroActiveArtifact(h, workRun.relicsJson)
              );
              const nextMastery = Array.from(
                new Set([...(h.masterySkillIds ?? []), ...(h.unlockedSkillIds ?? [])])
              );
              h = {
                ...h,
                level,
                xp,
                xpToNext,
                unspentStatPoints: unspent,
                learnedClassSkillIds: prog.learnedClassSkillIds,
                recentlyAutoLearnedSkillIds: prog.recentlyAutoLearnedSkillIds,
                pendingRandomSkillOffers: prog.pendingRandomSkillOffers,
                pendingSkillMilestones: [],
                skills: buildSkillsForHero(
                  normClass,
                  nextMastery,
                  h.upgradedSkillIds,
                  h.evolutionId,
                  nextMastery,
                  prog.learnedClassSkillIds,
                  level
                ),
                maxHp: rec.maxHp,
                hp:
                  h.hp > 0
                    ? Math.min(
                        rec.maxHp,
                        h.hp + Math.max(1, Math.round(rec.maxHp * 0.15))
                      )
                    : h.hp,
                maxMana: rec.maxMana,
                mana: Math.min(rec.maxMana, h.mana),
                atk: rec.atk,
                mag: rec.mag,
                def: rec.def,
                res: rec.res,
                spd: rec.spd,
                crit: rec.crit,
                title: `${h.evolutionName ?? h.className} Nv.${level}`,
              };
            } else {
              h = { ...h, xp, xpToNext };
            }
          }
          return h;
        });

        const nextFlags = {
          ...(workRun.storyFlagsJson ?? {}),
          ...(eff.setStoryFlag
            ? { [eff.setStoryFlag.key]: eff.setStoryFlag.value }
            : {}),
        };

        const nextMods: NextCombatModifiers = {
          ...(workRun.nextCombatModifiersJson ?? {}),
          ...(eff.nextCombatModifier
            ? {
                customModifier: eff.nextCombatModifier,
                sourceNote: eff.nextCombatModifier.label,
              }
            : {}),
        };

        const partySnapshot = nextAllies.map((a, idx) =>
          toPartyMemberState(a, idx)
        );
        const leader = nextAllies[0];

        const nextRun: RunDTO = {
          ...workRun,
          gold: nextGold,
          level: leader?.level ?? workRun.level,
          xp: leader?.xp ?? workRun.xp,
          xpToNext: leader?.xpToNext ?? workRun.xpToNext,
          hp: leader?.hp ?? workRun.hp,
          maxHp: leader?.maxHp ?? workRun.maxHp,
          mana: leader?.mana ?? workRun.mana,
          maxMana: leader?.maxMana ?? workRun.maxMana,
          inventoryJson: nextInv,
          relicsJson: nextRelics,
          materialsJson: nextMaterials,
          equipmentBagJson: nextEquipmentBag,
          storyFlagsJson: nextFlags,
          nextCombatModifiersJson: nextMods,
          statsJson: {
            ...workRun.statsJson,
            party: partySnapshot,
          },
        };

        const tags = summarizeEventEffect(eff, {
          recipeName: grantedRecipeName,
          exclusiveItemName: grantedExclusiveItemName,
          equipmentName: grantedEquipmentName,
          transmutedName: transmutedEquipmentName,
        });
        return { nextRun, nextAllies, tags };
      };

      const immRes = applySoloEffect(chosen.immediateEffects, run, allies);
      let workRun = immRes.nextRun;
      let workAllies = immRes.nextAllies;
      const stepTags = [...immRes.tags];

      const nextHistory = [
        ...activeEventState.dialogueHistory,
        {
          nodeId: currentNode.id,
          speaker: currentNode.speaker,
          text: currentNode.text,
          chosenLabel: chosen.label,
          choiceId: chosen.id,
          effectsSummary: stepTags.length > 0 ? stepTags : undefined,
        },
      ];

      if (chosen.nextNodeId && currentBranchingEvent.nodes[chosen.nextNodeId]) {
        if (chosen.immediateEffects) {
          await persistRun(workRun);
        }
        set({
          run: workRun,
          allies: workAllies,
          activeEventState: {
            ...activeEventState,
            currentNodeId: chosen.nextNodeId,
            stepIndex: activeEventState.stepIndex + 1,
            dialogueHistory: nextHistory,
            accumulatedEffectsSummary: [
              ...activeEventState.accumulatedEffectsSummary,
              ...stepTags,
            ],
            isFinished: false,
            lastResolvedChoiceId: chosen.id,
          },
          isBusy: false,
        });
        return;
      }

      // Terminal choice: resolve finalEffects or randomOutcomes
      let finalOutcomeText = chosen.outcomeText ?? '';
      let finalEffect: EventEffect | undefined = chosen.finalEffects;

      if (chosen.randomOutcomes && chosen.randomOutcomes.length > 0) {
        const rolled = pickWeightedRandomOutcome(chosen.randomOutcomes);
        finalOutcomeText = rolled.outcomeText;
        finalEffect = rolled.effects;
      }

      const pendingSpecial = finalEffect?.triggerSpecialCombat ?? null;
      const deferredSoloRewards: PendingCombatRewards | null = pendingSpecial
        ? {
            bonusGold: pendingSpecial.bonusGold,
            bonusXp: pendingSpecial.bonusXp,
            grantRandomEquipmentOnVictory:
              pendingSpecial.grantRandomEquipmentOnVictory,
            grantExclusiveItemId: finalEffect?.grantExclusiveItemId ?? null,
          }
        : null;
      const preCombatSoloEffect: EventEffect | undefined =
        pendingSpecial && finalEffect
          ? {
              ...finalEffect,
              grantExclusiveItemId: undefined,
              goldDelta:
                (finalEffect.goldDelta ?? 0) > 0
                  ? undefined
                  : finalEffect.goldDelta,
              xpDelta: undefined,
            }
          : finalEffect;

      const finRes = applySoloEffect(preCombatSoloEffect, workRun, workAllies);
      workRun = {
        ...finRes.nextRun,
        visitedEventsJson: Array.from(
          new Set([
            ...(finRes.nextRun.visitedEventsJson ?? []),
            currentBranchingEvent.id,
          ])
        ),
      };
      workAllies = finRes.nextAllies;

      const allSummary = [
        ...activeEventState.accumulatedEffectsSummary,
        ...stepTags,
        ...finRes.tags,
        ...(pendingSpecial ? [`⚔ Combate Especial: ${pendingSpecial.title}`] : []),
        ...(deferredSoloRewards?.grantExclusiveItemId
          ? ['🎁 Item Exclusivo ao vencer o combate']
          : []),
      ];

      const pathTrail = nextHistory.map((h) => h.choiceId).join(' -> ');
      try {
        await api.logRunEvent(run.id, {
          stageNumber: run.currentStage,
          eventId: currentBranchingEvent.id,
          choiceId: pathTrail,
          outcomeText: finalOutcomeText,
        });
      } catch {
        // non-blocking
      }

      await persistRun(workRun, 'Desfecho registrado');
      sound.playEventOpen();

      set({
        run: workRun,
        allies: workAllies,
        pendingCombatRewards: deferredSoloRewards,
        activeEventState: {
          ...activeEventState,
          dialogueHistory: nextHistory,
          accumulatedEffectsSummary: allSummary,
          isFinished: true,
          finalOutcomeText,
          pendingSpecialCombat: pendingSpecial,
          lastResolvedChoiceId: chosen.id,
        },
        lastEventResolution: {
          outcomeText: finalOutcomeText,
          summaryTags: allSummary,
        },
        isBusy: false,
      });
    },

    launchSpecialCombatFromEvent: async () => {
      const { run, activeEventState, player } = get();
      const spec = activeEventState?.pendingSpecialCombat;
      if (!run || !spec) return;
      sound.playAttack();

      const curNode = run.mapStateJson?.nodes.find(
        (n) => n.id === run.mapStateJson?.currentNodeId
      );
      startBattleEncounter(
        run,
        player?.username ?? run.username,
        `Combate Especial: ${spec.title}!`,
        spec.difficulty === 'elite' ? 'elite' : 'combat',
        curNode?.row ?? Math.max(1, run.currentStage - 1),
        spec.difficulty,
        null,
        spec
      );
    },

    proceedAfterEvent: async () => {
      const { run } = get();
      if (!run) return;
      sound.playClick();
      const completedRun: RunDTO = {
        ...run,
        mapStateJson: markNodeCompletedInMap(run.mapStateJson),
      };
      await persistRun(completedRun, 'Evento concluído');
      set({
        currentEvent: null,
        currentBranchingEvent: null,
        activeEventState: null,
        activeSpecialCombat: null,
        currentUnlockEvent: null,
        currentEvolutionEvent: null,
        lastEventResolution: null,
        screen: 'map',
        screenPhase: 'map',
        activeNodeType: null,
      });
    },

    openLeaderboard: async () => {
      set({ leaderboardOpen: true, leaderboardLoading: true });
      try {
        const entries = await api.getLeaderboard(25);
        set({ leaderboard: entries, leaderboardLoading: false });
      } catch (err) {
        set({
          leaderboardLoading: false,
          errorMessage:
            err instanceof Error ? err.message : 'Erro ao carregar ranking',
        });
      }
    },

    closeLeaderboard: () => set({ leaderboardOpen: false }),
  };
});
