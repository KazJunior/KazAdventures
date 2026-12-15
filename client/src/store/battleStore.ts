import { create } from 'zustand';
import type {
  AllocatableStatKey,
  AllocatedStats,
  HeroClassName,
  InventoryItem,
  LeaderboardEntryDTO,
  MapNodeDifficulty,
  MapNodeType,
  MapState,
  NextCombatModifiers,
  PartyMemberState,
  PlayerDTO,
  RelicDTO,
  RunDTO,
  RunEventLogDTO,
} from '@shared/types';
import { getAreaConfig, pickRandomRelic } from '@shared/data/areas';
import {
  MAP_TOTAL_ROWS,
  generateAreaMap,
  inferNodeDifficulty,
  normalizeMapState,
} from '@shared/utils/mapGenerator';
import { api } from '../services/api';
import {
  DEFAULT_ALLOCATED_STATS,
  ENEMY_ARCHETYPES,
  NEGATIVE_STATUSES,
  POSITIVE_STATUSES,
  buildSkillsForHero,
  getClassMeta,
  getEncounterForStage,
  getMonsterXpReward,
  getXpToNext,
  normalizeClassName,
  recalculateHeroStats,
  type ActiveStatusEffect,
  type CombatSkill,
  type EnemyAiPattern,
  type HeroEventBonuses,
  type SkillAnimationType,
  type StatusEffectType,
} from '../data/gameData';
import {
  COMBAT_MODIFIER_LABELS,
  selectNextEvent,
  type EventChoice,
  type EventResolution,
  type NarrativeEvent,
  type NextCombatModifier,
} from '@shared/data/events';
import { getUnlockableSkillsForClass } from '@shared/data/unlockableSkills';
import type { ActiveVfxEvent } from '../components/AttackVFX';
import { sound } from '../utils/sound';
import { useAuthStore } from './authStore';

export type ScreenPhase =
  | 'title'
  | 'setup'
  | 'map'
  | 'battle'
  | 'event'
  | 'shop'
  | 'campfire'
  | 'area_cleared'
  | 'victory'
  | 'defeat';

export type GameScreen =
  | 'menu'
  | 'setup'
  | 'map'
  | 'combat'
  | 'event'
  | 'shop'
  | 'campfire'
  | 'area_cleared'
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
  areaName: string;
  bossName: string;
  battlesWonInArea: number;
  goldEarned: number;
  relicEarned: RelicDTO | null;
  nextAct: number;
  nextAreaName: string;
  nextAreaSubtitle: string;
  nextIsInfinite: boolean;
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
  name: string;
  className: string;
  title: string;
  team: 'ally' | 'enemy';
  modelPath: string;
  position: [number, number, number];
  // Progression per hero
  level: number;
  xp: number;
  xpToNext: number;
  unspentStatPoints: number;
  allocatedStats: AllocatedStats;
  unlockedSkillIds: string[];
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
  aiPattern?: EnemyAiPattern;
  aiTurnCount: number;
  isCharging: boolean;
  chargingWarning?: string;
  tookDamageSinceLastTurn: boolean;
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

export interface HeroProgressionDraft {
  statDeltas: AllocatedStats;
  selectedMilestoneSkillIds: string[];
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

const ENEMY_SLOTS: Record<number, Array<[number, number, number]>> = {
  1: [[4.2, 0, 0.0]],
  2: [
    [3.8, 0, -2.2],
    [4.6, 0, 2.2],
  ],
  3: [
    [4.5, 0, -3.1],
    [2.7, 0, 0.1],
    [4.9, 0, 3.0],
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
  return spd;
}

function calculateDamage(
  power: number,
  skillMult: number,
  isMagic: boolean,
  target: BattleCombatant,
  isCrit: boolean,
  opts?: { ignoreDefPct?: number; extraMult?: number }
): number {
  let resistStat = isMagic ? target.res : target.def;

  if (target.statuses.some((s) => s.type === 'hex')) {
    resistStat *= 0.75;
  }
  if (!isMagic && target.statuses.some((s) => s.type === 'def_up')) {
    resistStat *= 1.3;
  }
  if (!isMagic && opts?.ignoreDefPct) {
    resistStat *= Math.max(0, 1 - opts.ignoreDefPct);
  }

  const defMult = 100 / (100 + resistStat * 3.5);
  const critMult = isCrit ? 1.5 : 1.0;
  let extra = opts?.extraMult ?? 1.0;

  // Marcado: target takes +30% increased damage!
  if (target.statuses.some((s) => s.type === 'marcado')) {
    extra *= 1.3;
  }

  let dmg = Math.max(
    3,
    Math.round(
      power * skillMult * extra * defMult * randomRange(0.94, 1.06) * critMult
    )
  );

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
  if (!isMagic && attacker.statuses.some((s) => s.type === 'atk_down')) {
    base = Math.round(base * 0.78);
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

function addOrRefreshStatus(
  list: ActiveStatusEffect[],
  type: StatusEffectType,
  turns: number,
  sourceId?: string
): ActiveStatusEffect[] {
  const exists = list.find((s) => s.type === type);
  if (exists) {
    return list.map((s) =>
      s.type === type
        ? { ...s, turns: Math.max(s.turns, turns), sourceId: sourceId ?? s.sourceId }
        : s
    );
  }
  return [...list, { type, label: STATUS_LABELS[type], turns, sourceId }];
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

function normalizePartyMember(
  m: Partial<PartyMemberState>,
  idx: number,
  fallbackLevel: number,
  fallbackName: string
): PartyMemberState {
  const className = normalizeClassName(m.className ?? 'Cavaleiro');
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
  };
  const computed = recalculateHeroStats(className, level, allocated, bonuses);

  return {
    slot: idx,
    className,
    name: m.name ?? fallbackName,
    level,
    xp: m.xp ?? 0,
    xpToNext: m.xpToNext ?? getXpToNext(level),
    unspentStatPoints: m.unspentStatPoints ?? 0,
    allocatedStats: allocated,
    unlockedSkillIds: Array.isArray(m.unlockedSkillIds)
      ? [...m.unlockedSkillIds]
      : [],
    upgradedSkillIds: Array.isArray(m.upgradedSkillIds)
      ? [...m.upgradedSkillIds]
      : [],
    pendingSkillMilestones: Array.isArray(m.pendingSkillMilestones)
      ? [...m.pendingSkillMilestones]
      : [],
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
          idx === 0 ? username ?? run.username ?? m.className : m.name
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
      username ?? run.username ?? leaderClass
    ),
    normalizePartyMember(
      {
        className: companionClass,
        name: `${compMeta.defaultCompanionName} (${companionClass})`,
        level: run.level,
      },
      1,
      run.level,
      `${compMeta.defaultCompanionName} (${companionClass})`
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
    return {
      id: idx === 0 ? 'ally-main' : `ally-member-${idx}`,
      slot: idx,
      name: member.name,
      className: member.className,
      title: `${member.className} Nv.${member.level}`,
      team: 'ally',
      modelPath: meta.modelPath,
      position: slots[idx] ?? slots[0],
      level: member.level,
      xp: member.xp,
      xpToNext: member.xpToNext,
      unspentStatPoints: member.unspentStatPoints,
      allocatedStats: { ...member.allocatedStats },
      unlockedSkillIds: [...member.unlockedSkillIds],
      upgradedSkillIds: [...(member.upgradedSkillIds ?? [])],
      pendingSkillMilestones: [...member.pendingSkillMilestones],
      eventBonuses: {
        maxHp: member.bonusMaxHp ?? 0,
        maxMana: member.bonusMaxMana ?? 0,
        atk: member.bonusAtk ?? 0,
        mag: member.bonusMag ?? 0,
        def: member.bonusDef ?? 0,
        res: member.bonusRes ?? 0,
        spd: member.bonusSpd ?? 0,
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
      skills: buildSkillsForHero(
        member.className,
        member.unlockedSkillIds,
        member.upgradedSkillIds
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

function getRelicBonuses(relics: RelicDTO[] = []) {
  return relics.reduce(
    (acc, r) => {
      acc.atk += r.effect.atkBonus ?? 0;
      acc.mag += r.effect.magBonus ?? 0;
      acc.def += r.effect.defBonus ?? 0;
      acc.res += r.effect.resBonus ?? 0;
      acc.spd += r.effect.spdBonus ?? 0;
      acc.crit += r.effect.critBonus ?? 0;
      acc.maxHp += r.effect.maxHpBonus ?? 0;
      acc.maxHpPct += r.effect.maxHpBonusPct ?? 0;
      acc.startMana += r.effect.startManaBonus ?? 0;
      acc.thornsReflectPct += r.effect.thornsReflectPct ?? 0;
      acc.startShieldPct += r.effect.startShieldPct ?? 0;
      acc.postCombatHealPct += r.effect.postCombatHealPct ?? 0;
      acc.goldBonusPct += r.effect.goldBonusPct ?? 0;
      acc.xpBonusPct += r.effect.xpBonusPct ?? 0;
      return acc;
    },
    {
      atk: 0,
      mag: 0,
      def: 0,
      res: 0,
      spd: 0,
      crit: 0,
      maxHp: 0,
      maxHpPct: 0,
      startMana: 0,
      thornsReflectPct: 0,
      startShieldPct: 0,
      postCombatHealPct: 0,
      goldBonusPct: 0,
      xpBonusPct: 0,
    }
  );
}

function buildShopStockForRun(run: RunDTO): ShopStock {
  const act = run.currentAct ?? 1;
  const priceScale = 1 + (act - 1) * 0.18;
  const ownedIds = (run.relicsJson ?? []).map((r) => r.id);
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

function spawnEnemiesForNode(
  act: number,
  row: number,
  nodeType: MapNodeType,
  difficultyOverride?: MapNodeDifficulty
): BattleCombatant[] {
  const area = getAreaConfig(act);
  const effectiveRow = Math.max(1, row);
  const difficulty: MapNodeDifficulty =
    difficultyOverride ??
    inferNodeDifficulty({ type: nodeType, row: effectiveRow }) ??
    'easy';

  if (nodeType === 'boss' || difficulty === 'boss') {
    const boss = area.boss;
    const slots = ENEMY_SLOTS[1];
    return [
      {
        id: `enemy-act${act}-boss`,
        name: boss.name,
        className: boss.title,
        title: boss.title,
        team: 'enemy',
        modelPath: boss.modelPath,
        position: slots[0],
        level: act * 5 + 3,
        xp: 0,
        xpToNext: 1,
        unspentStatPoints: 0,
        allocatedStats: { ...DEFAULT_ALLOCATED_STATS },
        unlockedSkillIds: [],
        upgradedSkillIds: [],
        pendingSkillMilestones: [],
        eventBonuses: {},
        hp: boss.maxHp,
        maxHp: boss.maxHp,
        mana: 16,
        maxMana: 16,
        shield: 0,
        atk: boss.atk,
        mag: boss.mag,
        def: boss.def,
        res: boss.res,
        spd: boss.spd,
        crit: 0.12,
        xpReward: boss.xpReward,
        xpAwarded: false,
        goldReward: boss.goldReward,
        floating: false,
        isBoss: true,
        aiPattern: 'boss_guardian',
        aiTurnCount: 0,
        isCharging: false,
        tookDamageSinceLastTurn: false,
        skills: [],
        skillCooldowns: {},
        hudHeight: 3.3,
        scale: boss.scale,
        anim: 'idle',
        motion: null,
        lastHitAt: 0,
        statuses: [],
      },
    ];
  }

  const enc = getEncounterForStage(effectiveRow, difficulty);
  const count = Math.min(3, Math.max(1, enc.enemies.length));
  const slots = ENEMY_SLOTS[count] ?? ENEMY_SLOTS[3];
  // Rebalanced 13-row progression: smooth growth from 1.0x (row 1) to ~1.76x (row 10)
  const rowScale = 1 + Math.max(0, effectiveRow - 1) * 0.085;
  const totalScale = area.statMultiplier * rowScale;
  const isElite = difficulty === 'elite' || nodeType === 'elite';
  const isHard = difficulty === 'hard';

  const hpDiffMult = isElite ? 1.35 : isHard ? 1.15 : 1.0;
  const dmgDiffMult = isElite ? 1.2 : isHard ? 1.15 : 1.0;
  const goldDiffMult = isElite ? 2.0 : isHard ? 1.25 : 1.0;

  return enc.enemies.slice(0, 3).map((archetypeKey, idx) => {
    const arch = ENEMY_ARCHETYPES[archetypeKey];
    const hpMult = totalScale * hpDiffMult;
    const dmgMult = totalScale * dmgDiffMult;
    const maxHp = Math.round(arch.maxHp * hpMult);
    const spdScaled = Math.round(
      arch.spd * (1 + (act - 1) * 0.08 + Math.max(0, effectiveRow - 1) * 0.02)
    );
    const xpReward = getMonsterXpReward(
      arch.baseXp,
      effectiveRow,
      false,
      act,
      difficulty
    );

    const namePrefix = isElite ? 'Elite ' : isHard ? 'Feroz ' : '';
    const titlePrefix = isElite ? 'Elite • ' : isHard ? 'Árduo • ' : '';

    return {
      id: `enemy-a${act}-r${effectiveRow}-${idx}-${arch.id}`,
      name: `${namePrefix}${arch.name}${count > 1 ? ` ${idx + 1}` : ''}`,
      className: arch.title,
      title: `${titlePrefix}${arch.title}`,
      team: 'enemy',
      modelPath: arch.modelPath,
      position: slots[idx],
      level: effectiveRow + (act - 1) * 5,
      xp: 0,
      xpToNext: 1,
      unspentStatPoints: 0,
      allocatedStats: { ...DEFAULT_ALLOCATED_STATS },
      unlockedSkillIds: [],
      upgradedSkillIds: [],
      pendingSkillMilestones: [],
      eventBonuses: {},
      hp: maxHp,
      maxHp,
      mana: arch.maxMana,
      maxMana: arch.maxMana,
      shield: 0,
      atk: Math.round(arch.atk * dmgMult),
      mag: Math.round(arch.mag * dmgMult),
      def: Math.round(arch.def * Math.pow(totalScale, 0.7)),
      res: Math.round(arch.res * Math.pow(totalScale, 0.7)),
      spd: spdScaled,
      crit: arch.crit + (isElite ? 0.05 : isHard ? 0.02 : 0),
      xpReward,
      xpAwarded: false,
      goldReward: Math.round(arch.goldReward * totalScale * goldDiffMult),
      floating: Boolean(arch.floating),
      isBoss: false,
      isElite,
      aiPattern: arch.aiPattern,
      aiTurnCount: 0,
      isCharging: false,
      tookDamageSinceLastTurn: false,
      skills: [],
      skillCooldowns: {},
      hudHeight: arch.hudHeight,
      scale: (arch.scale ?? 1.0) * (isElite ? 1.12 : isHard ? 1.04 : 1.0),
      anim: 'idle',
      motion: null,
      lastHitAt: 0,
      statuses: [],
    };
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
  const relicBonus = getRelicBonuses(run.relicsJson ?? []);
  const healPct = 0.2 + relicBonus.postCombatHealPct;

  const nextParty: PartyMemberState[] = alliesAfterCombat.map((live, idx) => {
    const className = normalizeClassName(live.className);
    const computed = recalculateHeroStats(
      className,
      live.level,
      live.allocatedStats,
      live.eventBonuses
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
      className,
      name: live.name,
      level: live.level,
      xp: live.xp,
      xpToNext: live.xpToNext,
      unspentStatPoints: live.unspentStatPoints,
      allocatedStats: { ...live.allocatedStats },
      unlockedSkillIds: [...live.unlockedSkillIds],
      upgradedSkillIds: [...live.upgradedSkillIds],
      pendingSkillMilestones: [...live.pendingSkillMilestones],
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
  lastEliteRelicDrop: RelicDTO | null;
  eliteBannerVisible: boolean;
  campfireActionUsed: boolean;
  campfireBlessingAt: number;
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
  pendingPhaseAfterLevelUp: 'map' | 'area_cleared' | null;
  selectedTargetId: string | null;
  hoveredTargetId: string | null;

  activeVfx: ActiveVfxEvent[];
  damagePopups: DamagePopup[];
  cameraShake: CameraShakeEvent | null;
  combatLog: CombatLogEntry[];

  currentEvent: NarrativeEvent | null;
  lastEventResolution: EventResolution | null;
  activeCombatModifier: NextCombatModifier | null;
  bossPhase: 1 | 2;
  bossChargingWarning: string | null;
  bossStoryNotes: string[];
  isBusy: boolean;
  checkingActiveRun: boolean;
  syncState: SyncState;
  saveToastMessage: string | null;
  errorMessage: string | null;

  leaderboard: LeaderboardEntryDTO[];
  leaderboardOpen: boolean;
  leaderboardLoading: boolean;
  checkedActiveRun: RunDTO | null;

  clearError: () => void;
  setSetupPartyClasses: (classes: HeroClassName[]) => void;
  goToPartySetup: () => void;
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
  selectMilestoneSkill: (heroId: string, skillId: string) => Promise<void>;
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
  buyShopConsumable: (item: InventoryItem, price: number) => Promise<void>;
  buyShopRelic: (relic: RelicDTO, price: number) => Promise<void>;
  healHeroAtShop: (heroId: string) => Promise<void>;
  leaveShop: () => Promise<void>;
  chooseCampfireAction: (action: 'rest' | 'sharpen' | 'stories') => Promise<void>;
  leaveCampfire: () => Promise<void>;
  advanceToNextArea: () => Promise<void>;
  claimVictoryAndFinishRun: () => Promise<void>;

  chooseEventOption: (choice: EventChoice) => Promise<void>;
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

  function spawnDamagePopup(
    pos: [number, number, number],
    text: string,
    kind: DamagePopup['kind'],
    heightOffset = 1.6
  ) {
    const popup: DamagePopup = {
      id: uid('dmg'),
      position: [
        pos[0] + (Math.random() - 0.5) * 0.32,
        pos[1] + heightOffset,
        pos[2] + (Math.random() - 0.5) * 0.22,
      ],
      text,
      kind,
      createdAt: performance.now(),
    };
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
    const { impactDelayMs, durationMs, startedAt } = spawnVfx(
      type,
      actor.position,
      targets,
      color
    );

    updateCombatant(actor.id, (c) => ({
      ...c,
      motion: {
        id: uid('mot'),
        type,
        targetPos: primaryTargetPos,
        startedAt,
        impactDelayMs,
        durationMs,
      },
    }));

    await delay(impactDelayMs);

    onImpact();

    if (shakeOnImpact && shakeOnImpact > 0) {
      triggerCameraShake(shakeOnImpact, 280);
    }

    const remainingMs = Math.max(220, durationMs - impactDelayMs);
    await delay(remainingMs);

    updateCombatant(actor.id, (c) => ({ ...c, motion: null, anim: 'idle' }));
  }

  function toPartyMemberState(live: BattleCombatant, idx: number): PartyMemberState {
    return {
      slot: idx,
      className: normalizeClassName(live.className),
      name: live.name,
      level: live.level,
      xp: live.xp,
      xpToNext: live.xpToNext,
      unspentStatPoints: live.unspentStatPoints,
      allocatedStats: { ...live.allocatedStats },
      unlockedSkillIds: [...live.unlockedSkillIds],
      upgradedSkillIds: [...live.upgradedSkillIds],
      pendingSkillMilestones: [...live.pendingSkillMilestones],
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
  function awardXpForNewlySlainEnemies() {
    const { enemies, allies } = get();
    const newlySlain = enemies.filter((e) => e.hp <= 0 && !e.xpAwarded);
    if (newlySlain.length === 0) return;

    const slainIds = new Set(newlySlain.map((e) => e.id));
    let totalXpPool = 0;

    const runRelics = get().run?.relicsJson ?? [];
    const xpRelicMult = 1 + getRelicBonuses(runRelics).xpBonusPct;

    for (const dead of newlySlain) {
      const scaledXp = Math.round(dead.xpReward * xpRelicMult);
      totalXpPool += scaledXp;
      spawnDamagePopup(
        dead.position,
        `+${scaledXp} XP`,
        'xp',
        dead.hudHeight * 0.95
      );
    }

    const levelLogs: CombatLogEntry[] = [];

    const updatedAllies = allies.map((hero) => {
      const gained =
        hero.hp > 0 ? totalXpPool : Math.round(totalXpPool * 0.5);
      let xp = hero.xp + gained;
      let level = hero.level;
      let xpToNext = hero.xpToNext;
      let unspentStatPoints = hero.unspentStatPoints;
      const pendingMilestones = [...hero.pendingSkillMilestones];
      let levelsGained = 0;

      while (xp >= xpToNext) {
        xp -= xpToNext;
        level += 1;
        xpToNext = getXpToNext(level);
        unspentStatPoints += 3;
        levelsGained += 1;
        if (level % 5 === 0) {
          pendingMilestones.push(level);
        }
      }

      if (levelsGained === 0) {
        return { ...hero, xp };
      }

      const normClass = normalizeClassName(hero.className);
      const computed = recalculateHeroStats(
        normClass,
        level,
        hero.allocatedStats,
        hero.eventBonuses
      );

      // Heal 15% of new maxHp per level gained (for alive heroes)
      const levelHeal =
        hero.hp > 0 ? Math.round(computed.maxHp * 0.15) * levelsGained : 0;
      const nextHp =
        hero.hp > 0 ? Math.min(computed.maxHp, hero.hp + levelHeal) : hero.hp;
      const nextMana = Math.min(
        computed.maxMana,
        hero.mana + Math.max(0, computed.maxMana - hero.maxMana)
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
            pendingMilestones.length > hero.pendingSkillMilestones.length
              ? ' • Nova Habilidade de Marco disponível!'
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
        pendingSkillMilestones: pendingMilestones,
        title: `${hero.className} Nv.${level}`,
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
      enemies: s.enemies.map((e) =>
        slainIds.has(e.id) ? { ...e, xpAwarded: true } : e
      ),
      allies: updatedAllies,
      combatLog: [...s.combatLog, ...levelLogs].slice(-30),
    }));

    syncRunFromAllies();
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
    const guardianStatus = target.statuses.find((s) => s.type === 'guardiao');
    const guardianHero =
      guardianStatus?.sourceId && guardianStatus.sourceId !== target.id
        ? findCombatant(guardianStatus.sourceId)
        : undefined;

    let dmgToTarget = dmg;
    let dmgToGuardian = 0;

    if (guardianHero && guardianHero.hp > 0) {
      dmgToGuardian = Math.floor(dmg * 0.5);
      dmgToTarget = dmg - dmgToGuardian;
    }

    // 1. Apply damage to primary target
    const resT = applyShieldAndHpDamage(target, dmgToTarget);
    updateCombatant(target.id, (c) => ({
      ...c,
      hp: resT.nextHp,
      shield: resT.nextShield,
      statuses:
        resT.nextShield <= 0 ? removeStatus(c.statuses, 'escudo') : c.statuses,
      lastHitAt: now,
      tookDamageSinceLastTurn: true,
    }));

    const popT = formatHitPopup(dmgToTarget, resT.absorbed, resT.hpLost, isCrit);
    spawnDamagePopup(
      target.position,
      extraSuffix ? `${popT.text} ${extraSuffix}` : popT.text,
      popT.kind,
      target.hudHeight * 0.82
    );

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

    // 3. Primary target Contra-ataque (returns 60% of incoming damage!)
    if (
      resT.nextHp > 0 &&
      target.statuses.some((s) => s.type === 'contra_ataque')
    ) {
      triggerCounterAttack(target, attacker, dmgToTarget);
    }

    // 4. Relic Capa de Espinhos (reflects 15% of incoming damage back to attacker!)
    const thornsPct = getRelicBonuses(get().run?.relicsJson ?? []).thornsReflectPct;
    if (thornsPct > 0 && dmg > 0) {
      const liveAttacker = findCombatant(attacker.id);
      if (liveAttacker && liveAttacker.hp > 0) {
        const thornsDmg = Math.max(2, Math.round(dmg * thornsPct));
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
          `Espinhos -${thornsDmg}`,
          'status',
          liveAttacker.hudHeight * 0.92
        );
        awardXpForNewlySlainEnemies();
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

    const counterDmg = Math.max(3, Math.round(receivedDmg * 0.6));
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
    awardXpForNewlySlainEnemies();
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
    nodeDifficultyOverride?: MapNodeDifficulty
  ) {
    const act = run.currentAct ?? 1;
    const map = run.mapStateJson;
    const currentNode = map?.nodes.find((n) => n.id === map.currentNodeId);
    const resolvedType: MapNodeType =
      nodeTypeOverride ??
      (currentNode?.type === 'elite' || currentNode?.type === 'boss'
        ? currentNode.type
        : 'combat');
    const resolvedRow =
      nodeRowOverride ?? currentNode?.row ?? Math.max(1, run.currentStage - 1);
    const resolvedDifficulty: MapNodeDifficulty =
      nodeDifficultyOverride ??
      inferNodeDifficulty({
        type: resolvedType,
        row: resolvedRow,
        difficulty: currentNode?.difficulty,
      }) ??
      'easy';

    let allies = buildAlliesFromRun(run, username);
    let enemies = spawnEnemiesForNode(
      act,
      resolvedRow,
      resolvedType,
      resolvedDifficulty
    );

    // Apply passive Relics bonuses cleanly for this combat
    const relicB = getRelicBonuses(run.relicsJson ?? []);
    if (
      relicB.atk ||
      relicB.mag ||
      relicB.def ||
      relicB.res ||
      relicB.spd ||
      relicB.crit ||
      relicB.maxHp ||
      relicB.maxHpPct ||
      relicB.startMana ||
      relicB.startShieldPct
    ) {
      allies = allies.map((a) => {
        const pctHpGain = Math.round(a.maxHp * relicB.maxHpPct);
        const totalHpGain = relicB.maxHp + pctHpGain;
        const nextMaxHp = a.maxHp + totalHpGain;
        const startShield = Math.round(nextMaxHp * relicB.startShieldPct);
        return {
          ...a,
          maxHp: nextMaxHp,
          hp: Math.min(nextMaxHp, a.hp + totalHpGain),
          mana: Math.min(a.maxMana + relicB.startMana, a.mana + relicB.startMana),
          maxMana: a.maxMana + relicB.startMana,
          atk: a.atk + relicB.atk,
          mag: a.mag + relicB.mag,
          def: a.def + relicB.def,
          res: a.res + relicB.res,
          spd: a.spd + relicB.spd,
          crit: Math.min(0.95, +(a.crit + relicB.crit).toFixed(4)),
          shield: a.shield + startShield,
          statuses:
            startShield > 0
              ? addOrRefreshStatus(a.statuses, 'escudo', 3)
              : a.statuses,
        };
      });
    }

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
      eliteBannerVisible: resolvedType === 'elite',
      allies,
      enemies,
      activeCombatModifier: modifier,
      bossPhase: 1,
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

    // Regeneração: 10% maxHp heal at start of turn!
    const preRegen = findCombatant(actor.id);
    if (
      preRegen &&
      preRegen.hp > 0 &&
      preRegen.statuses.some((st) => st.type === 'regeneracao')
    ) {
      const regenHeal = Math.max(3, Math.round(preRegen.maxHp * 0.1));
      updateCombatant(preRegen.id, (c) => ({
        ...c,
        hp: Math.min(c.maxHp, c.hp + regenHeal),
      }));
      spawnDamagePopup(
        preRegen.position,
        `+${regenHeal} Regen`,
        'heal',
        preRegen.hudHeight * 0.8
      );
      syncRunFromAllies();
      await delay(260);
    }

    // DoTs at start of turn: Veneno (8%) & Sangramento (7%)
    for (const dotType of ['veneno', 'sangramento'] as const) {
      const fresh = findCombatant(actor.id);
      if (!fresh || fresh.hp <= 0) break;
      if (fresh.statuses.some((st) => st.type === dotType)) {
        const pct = dotType === 'veneno' ? 0.08 : 0.07;
        const dotDmg = Math.max(3, Math.round(fresh.maxHp * pct));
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
          `-${dotDmg} ${STATUS_LABELS[dotType]}`,
          'status',
          fresh.hudHeight * 0.78
        );
        set((s) => ({
          combatLog: [
            ...s.combatLog,
            makeLog(
              `${fresh.name} sofreu ${dotDmg} de dano por ${STATUS_LABELS[dotType]}.`,
              fresh.team === 'enemy' ? 'hero' : 'enemy'
            ),
          ].slice(-30),
        }));
        awardXpForNewlySlainEnemies();
        syncRunFromAllies();
        await delay(360);

        if (nextHp <= 0) {
          await checkOutcomeAndContinue();
          return;
        }
      }
    }

    updateCombatant(actor.id, (c) => {
      const ticked = tickActorStatuses(c.statuses, c.shield);
      return {
        ...c,
        statuses: ticked.statuses,
        shield: ticked.shield,
      };
    });

    const currentActor = findCombatant(actor.id);
    if (!currentActor || currentActor.hp <= 0) {
      await checkOutcomeAndContinue();
      return;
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
      await runEnemyAiTurn(currentActor);
    }
  }

  async function checkOutcomeAndContinue() {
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

      const relicB = getRelicBonuses(run.relicsJson ?? []);
      const baseGold = enemies.reduce((sum, e) => sum + e.goldReward, 0);
      const totalGold = Math.round(baseGold * (1 + relicB.goldBonusPct));
      const afterSustain = applyPostCombatSustain(run, alliesWithEliteBonus);

      // Relic drops from Elite or Boss battles
      const nextRelics = [...(afterSustain.relicsJson ?? [])];
      let droppedRelic: RelicDTO | null = null;
      if (isEliteBattle || isBossBattle) {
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

      const updatedRun: RunDTO = {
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
      const currentArea = getAreaConfig(currentAct);
      const nextArea = getAreaConfig(currentAct + 1);
      const battlesWonInArea = completedMap
        ? completedMap.nodes.filter(
            (n) =>
              completedMap.completedNodeIds.includes(n.id) &&
              (n.type === 'combat' || n.type === 'elite' || n.type === 'boss')
          ).length
        : 1;

      const areaSummary: AreaClearedSummary | null = isBossBattle
        ? {
            actCleared: currentAct,
            areaName: currentArea.name,
            bossName: currentArea.boss.name,
            battlesWonInArea,
            goldEarned: totalGold,
            relicEarned: droppedRelic,
            nextAct: currentAct + 1,
            nextAreaName: nextArea.name,
            nextAreaSubtitle: nextArea.subtitle,
            nextIsInfinite: nextArea.isInfiniteMode,
          }
        : null;

      sound.playVictory();
      set((s) => ({
        run: updatedRun,
        allies: sustainedAllies,
        activeCombatModifier: null,
        lastEliteRelicDrop: isEliteBattle ? droppedRelic : null,
        lastAreaRewards: areaSummary ?? s.lastAreaRewards,
        combatLog: [
          ...s.combatLog,
          makeLog(
            `Vitória${isEliteBattle ? ' ELITE' : ''}! +${totalGold} Ouro${
              isEliteBattle ? ' • +1 Ponto de Status p/ toda a equipe!' : ''
            }${droppedRelic ? ` • Relíquia: ${droppedRelic.name}!` : ''}`,
            'reward'
          ),
        ].slice(-30),
      }));

      await delay(700);
      await persistRun(
        updatedRun,
        isBossBattle ? 'Chefe da Área derrotado!' : 'Progresso salvo no NeonDB'
      );

      const nextPhaseAfterCombat: 'map' | 'area_cleared' = isBossBattle
        ? 'area_cleared'
        : 'map';

      // Post-combat flow: Victory -> LevelUpModal (if any hero has pending points or milestone skills) -> Map (or Area Cleared on Boss!)
      const hasPendingProgression = sustainedAllies.some(
        (a) => a.unspentStatPoints > 0 || a.pendingSkillMilestones.length > 0
      );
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

      set({
        screen: nextPhaseAfterCombat,
        screenPhase: nextPhaseAfterCombat,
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
        await persistRun(defeatRun, 'Run finalizada salva no NeonDB');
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

    for (let i = currentTurnIndex + 1; i < initiativeOrder.length; i++) {
      const candidate = findCombatant(initiativeOrder[i]);
      if (candidate && candidate.hp > 0) {
        set({
          currentTurnIndex: i,
          activeCombatantId: candidate.id,
        });
        await beginActiveCombatantTurn();
        return;
      }
    }

    const nextRound = roundNumber + 1;
    const nextOrder = computeInitiativeOrder(allies, enemies);
    const firstId = nextOrder[0] ?? null;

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

    // Always respect Provocar first
    const taunting = aliveAllies.find((a) =>
      a.statuses.some((st) => st.type === 'provocar')
    );
    if (taunting) return taunting;

    if (mode === 'highest_hp') {
      return [...aliveAllies].sort((a, b) => b.hp - a.hp)[0];
    }

    // Tactical AI: 60% focus lowest current HP (or lowest DEF/RES matching attack type), 40% random
    if (Math.random() < 0.6) {
      const anyWounded = aliveAllies.some((a) => a.hp < a.maxHp * 0.8);
      if (anyWounded || Math.random() < 0.5) {
        return [...aliveAllies].sort((a, b) => a.hp - b.hp)[0];
      }
      return [...aliveAllies].sort((a, b) =>
        isMagicAttack ? a.res - b.res : a.def - b.def
      )[0];
    }

    return aliveAllies[Math.floor(Math.random() * aliveAllies.length)];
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

  async function runEnemyAiTurn(enemy: BattleCombatant) {
    await delay(260);
    set({ phase: 'EXECUTING_ANIMATION' });

    const turnNum = enemy.aiTurnCount + 1;
    updateCombatant(enemy.id, (c) => ({ ...c, aiTurnCount: turnNum }));

    const aliveAllies = get().allies.filter((a) => a.hp > 0);
    const aliveEnemies = get().enemies.filter((e) => e.hp > 0);
    if (aliveAllies.length === 0) {
      await checkOutcomeAndContinue();
      return;
    }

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

  // Execute Player Skill (Base + All 12 Milestone Skills!)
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

    updateCombatant(actor.id, (c) => ({
      ...c,
      mana: Math.max(0, c.mana - skill.manaCost),
      skillCooldowns:
        skill.cooldown > 0
          ? { ...c.skillCooldowns, [skill.id]: skill.cooldown }
          : c.skillCooldowns,
    }));

    // 1. SELF SKILL (Provocar & Bastião, Baluarte Inabalável)
    if (skill.targetType === 'self') {
      sound.playFocus();
      await playChoreographedAction({
        actor,
        type: skill.animationType,
        targets: [actor.position],
        color: skill.vfxColor,
        onImpact: () => {
          let shieldGain = 0;
          if (skill.shieldFromMaxHpPct) {
            shieldGain += Math.round(actor.maxHp * skill.shieldFromMaxHpPct);
          }
          if (skill.shieldFromDefMult) {
            shieldGain += Math.round(actor.def * skill.shieldFromDefMult);
          }
          updateCombatant(actor.id, (c) => {
            let st = c.statuses;
            if (skill.appliesStatus) {
              st = addOrRefreshStatus(
                st,
                skill.appliesStatus,
                skill.statusTurns ?? 2
              );
            }
            if (shieldGain > 0) {
              st = addOrRefreshStatus(st, 'escudo', skill.statusTurns ?? 2);
            }
            return {
              ...c,
              shield: c.shield + shieldGain,
              statuses: st,
              tookDamageSinceLastTurn: false,
            };
          });
          spawnDamagePopup(
            actor.position,
            `+${shieldGain} Escudo`,
            'shield',
            actor.hudHeight * 0.85
          );
          set((s) => ({
            combatLog: [
              ...s.combatLog,
              makeLog(
                `${actor.name} usou ${skill.name}: +${shieldGain} Escudo${
                  skill.appliesStatus
                    ? ` e ${STATUS_LABELS[skill.appliesStatus]}`
                    : ''
                }!`,
                'hero'
              ),
            ].slice(-30),
          }));
          syncRunFromAllies();
        },
      });
      finalizeTurnCooldowns(actor.id, skill.id);
      await checkOutcomeAndContinue();
      return;
    }

    // 2. SINGLE ALLY SUPPORT (Luz Restauradora, Juramento do Guardião, Bênção do Zelo)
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

            // Heal target (Luz Restauradora)
            if (skill.healMultiplier) {
              const healAmt = Math.max(
                8,
                Math.round(magPow * skill.healMultiplier)
              );
              let removedName: string | null = null;
              updateCombatant(target.id, (c) => {
                let nextStatuses = c.statuses;
                if (skill.cleanseDebuff) {
                  const cleaned = cleanseOneDebuff(nextStatuses);
                  nextStatuses = cleaned.next;
                  removedName = cleaned.removedLabel;
                }
                return {
                  ...c,
                  hp: Math.min(c.maxHp, c.hp + healAmt),
                  statuses: nextStatuses,
                };
              });
              spawnDamagePopup(
                target.position,
                removedName ? `+${healAmt} (-${removedName})` : `+${healAmt}`,
                'heal',
                target.hudHeight * 0.85
              );
              parts.push(
                `+${healAmt} HP${removedName ? ` (-${removedName})` : ''}`
              );
            }

            // Status on ally (Juramento do Guardião or Bênção do Zelo)
            if (skill.appliesStatus) {
              updateCombatant(target.id, (c) => ({
                ...c,
                statuses: addOrRefreshStatus(
                  c.statuses,
                  skill.appliesStatus!,
                  skill.statusTurns ?? 2,
                  actor.id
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

            // Mana restore on target (Bênção do Zelo +2 Mana)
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

            // Self heal on caster (Juramento do Guardião: +20% maxHp)
            if (skill.selfHealMaxHpPct) {
              const selfHeal = Math.round(actor.maxHp * skill.selfHealMaxHpPct);
              updateCombatant(actor.id, (c) => ({
                ...c,
                hp: Math.min(c.maxHp, c.hp + selfHeal),
              }));
              spawnDamagePopup(
                actor.position,
                `+${selfHeal}`,
                'heal',
                actor.hudHeight * 0.85
              );
              parts.push(`${actor.name} +${selfHeal} HP`);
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
      await checkOutcomeAndContinue();
      return;
    }

    // 3. ALL ALLIES SUPPORT (Égide Sagrada, Prece da Alvorada)
    if (skill.targetType === 'all_allies') {
      sound.playMagic();
      const aliveAllies = get().allies.filter((a) => a.hp > 0);
      await playChoreographedAction({
        actor,
        type: skill.animationType,
        targets: aliveAllies.map((a) => a.position),
        color: skill.vfxColor,
        onImpact: () => {
          const magPow = getEffectiveAttackerPower(actor, true, weaponBonuses);
          const shieldGain = skill.shieldFromMagMult
            ? Math.max(6, Math.round(magPow * skill.shieldFromMagMult))
            : 0;
          const healGain = skill.healMultiplier
            ? Math.max(8, Math.round(magPow * skill.healMultiplier))
            : 0;

          for (const ally of aliveAllies) {
            updateCombatant(ally.id, (c) => {
              let nextStatuses = skill.cleanseAllDebuffs
                ? cleanseAllDebuffs(c.statuses)
                : c.statuses;
              if (shieldGain > 0) {
                nextStatuses = addOrRefreshStatus(
                  nextStatuses,
                  'escudo',
                  skill.statusTurns ?? 2
                );
              }
              if (skill.appliesStatus) {
                nextStatuses = addOrRefreshStatus(
                  nextStatuses,
                  skill.appliesStatus,
                  skill.statusTurns ?? 2
                );
              }
              return {
                ...c,
                hp: Math.min(c.maxHp, c.hp + healGain),
                shield: c.shield + shieldGain,
                statuses: nextStatuses,
              };
            });
            if (healGain > 0) {
              spawnDamagePopup(
                ally.position,
                `+${healGain}`,
                'heal',
                ally.hudHeight * 0.85
              );
            } else if (shieldGain > 0) {
              spawnDamagePopup(
                ally.position,
                `+${shieldGain} Escudo`,
                'shield',
                ally.hudHeight * 0.85
              );
            }
          }
          updateCombatant(actor.id, (c) => ({
            ...c,
            tookDamageSinceLastTurn: false,
          }));
          set((s) => ({
            combatLog: [
              ...s.combatLog,
              makeLog(
                `${actor.name} lançou ${skill.name} em toda a equipe${
                  healGain ? ` (+${healGain} HP)` : ''
                }${shieldGain ? ` (+${shieldGain} Escudo)` : ''}${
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
        const baseExtraMult = vengeanceTriggered
          ? 1 + (skill.vengeanceBonus ?? 0)
          : 1.0;

        let totalDamageDealt = 0;
        let anyCrit = false;
        let anyKill = false;
        const logParts: string[] = [];
        const now = performance.now();

        for (const target of targets) {
          const liveTarget = findCombatant(target.id) ?? target;

          // Marcado grants +25% crit chance!
          const markedCritBonus = liveTarget.statuses.some(
            (s) => s.type === 'marcado'
          )
            ? 0.25
            : 0;
          const isCrit = Math.random() < actor.crit + markedCritBonus;
          if (isCrit) anyCrit = true;

          // Execute bonus (Tiro de Execução: +45% & ignores Shield if <40% HP or Poison/Bleed)
          const executeCondition =
            Boolean(skill.executeBonus) &&
            (liveTarget.hp < liveTarget.maxHp * 0.4 ||
              liveTarget.statuses.some(
                (s) => s.type === 'veneno' || s.type === 'sangramento'
              ));

          // Hex combo (Ruptura Elemental: +35% dmg + Lento if target has Hex)
          const targetHasHex = liveTarget.statuses.some((s) => s.type === 'hex');
          const hexComboTriggered = Boolean(
            skill.hexBonusDamagePct && targetHasHex
          );

          let targetExtra = baseExtraMult;
          if (executeCondition) targetExtra *= 1 + (skill.executeBonus ?? 0);
          if (hexComboTriggered) targetExtra *= 1 + (skill.hexBonusDamagePct ?? 0);

          const dmg = calculateDamage(
            power,
            skill.powerMultiplier,
            isMagic,
            liveTarget,
            isCrit,
            {
              ignoreDefPct: skill.ignoreDefPct,
              extraMult: targetExtra,
            }
          );
          totalDamageDealt += dmg;

          let workingTarget = liveTarget;
          let dispelledLabel: string | null = null;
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
            dispelledLabel = disp.removedLabel;
          }

          const { nextHp, nextShield, absorbed, hpLost } =
            applyShieldAndHpDamage(workingTarget, dmg, executeCondition);
          if (nextHp <= 0) anyKill = true;

          updateCombatant(liveTarget.id, (c) => {
            let nextStatuses = workingTarget.statuses;
            if (nextShield <= 0) {
              nextStatuses = removeStatus(nextStatuses, 'escudo');
            }
            if (skill.appliesStatus) {
              nextStatuses = addOrRefreshStatus(
                nextStatuses,
                skill.appliesStatus,
                skill.statusTurns ?? 2
              );
            }
            if (hexComboTriggered && skill.hexExtraStatus) {
              nextStatuses = addOrRefreshStatus(
                nextStatuses,
                skill.hexExtraStatus,
                skill.statusTurns ?? 2
              );
            }
            return {
              ...c,
              hp: nextHp,
              shield: nextShield,
              statuses: nextStatuses,
              lastHitAt: now,
              tookDamageSinceLastTurn: true,
            };
          });

          const pop = formatHitPopup(dmg, absorbed, hpLost, isCrit);
          spawnDamagePopup(
            liveTarget.position,
            executeCondition ? `EXEC! ${pop.text}` : pop.text,
            pop.kind,
            liveTarget.hudHeight * 0.82
          );

          logParts.push(
            `${liveTarget.name} (-${dmg}${isCrit ? ' CRIT' : ''}${
              dispelledLabel ? ` -${dispelledLabel}` : ''
            }${
              skill.appliesStatus
                ? ` +${STATUS_LABELS[skill.appliesStatus]}`
                : ''
            }${hexComboTriggered && skill.hexExtraStatus ? ' +Lento' : ''})`
          );
        }

        sound.playHit(anyCrit);
        if (anyCrit && shakeStrength === 0) {
          triggerCameraShake(0.16, 200);
        }

        // Dreno Etéreo: +2 Mana & 30% self lifesteal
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
        if (skill.selfLifestealPct && totalDamageDealt > 0) {
          const selfHeal = Math.max(
            3,
            Math.round(totalDamageDealt * skill.selfLifestealPct)
          );
          updateCombatant(actor.id, (c) => ({
            ...c,
            hp: Math.min(c.maxHp, c.hp + selfHeal),
          }));
          spawnDamagePopup(
            actor.position,
            `+${selfHeal}`,
            'heal',
            actor.hudHeight * 0.85
          );
        }

        // Singularidade Arcana: +3 Mana on kill!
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

        // Lança de Luz: shield lowest-HP alive ally by 50% of damage dealt!
        if (skill.shieldLowestAllyFromDmgPct && totalDamageDealt > 0) {
          const aliveAllies = get().allies.filter((a) => a.hp > 0);
          const lowestAlly = [...aliveAllies].sort(
            (a, b) => a.hp / a.maxHp - b.hp / b.maxHp
          )[0];
          if (lowestAlly) {
            const shieldAmt = Math.max(
              5,
              Math.round(totalDamageDealt * skill.shieldLowestAllyFromDmgPct)
            );
            spawnVfx('shield', actor.position, [lowestAlly.position], '#38bdf8');
            updateCombatant(lowestAlly.id, (c) => ({
              ...c,
              shield: c.shield + shieldAmt,
              statuses: addOrRefreshStatus(c.statuses, 'escudo', 2),
            }));
            spawnDamagePopup(
              lowestAlly.position,
              `+${shieldAmt} Escudo`,
              'shield',
              lowestAlly.hudHeight * 0.85
            );
          }
        }

        // Julgamento Radiante: heal alive team by 35% of total damage dealt
        let teamHealNote = '';
        if (skill.lifestealTeamPct && totalDamageDealt > 0) {
          const teamHeal = Math.max(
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
            updateCombatant(ally.id, (c) => ({
              ...c,
              hp: Math.min(c.maxHp, c.hp + teamHeal),
            }));
            spawnDamagePopup(
              ally.position,
              `+${teamHeal}`,
              'heal',
              ally.hudHeight * 0.85
            );
          }
          teamHealNote = ` e curou o time em +${teamHeal} HP`;
        }

        updateCombatant(actor.id, (c) => ({
          ...c,
          tookDamageSinceLastTurn: false,
        }));

        set((s) => ({
          combatLog: [
            ...s.combatLog,
            makeLog(
              `${actor.name} usou ${skill.name}${
                vengeanceTriggered ? ' [Vingança +35%!]' : ''
              }: ${logParts.join(', ')}${teamHealNote}.`,
              'hero'
            ),
          ].slice(-30),
        }));

        // Award immediate XP for any enemy killed by this attack!
        awardXpForNewlySlainEnemies();
        syncRunFromAllies();
      },
    });

    finalizeTurnCooldowns(actor.id, skill.id);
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
    lastEliteRelicDrop: null,
    eliteBannerVisible: false,
    campfireActionUsed: false,
    campfireBlessingAt: 0,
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
    lastEventResolution: null,
    activeCombatModifier: null,
    bossPhase: 1,
    bossChargingWarning: null,
    bossStoryNotes: [],
    isBusy: false,
    checkingActiveRun: false,
    syncState: 'idle',
    saveToastMessage: null,
    errorMessage: null,

    leaderboard: [],
    leaderboardOpen: false,
    leaderboardLoading: false,
    checkedActiveRun: null,

    clearError: () => set({ errorMessage: null }),

    setSetupPartyClasses: (classes: HeroClassName[]) =>
      set({ setupPartyClasses: classes.slice(0, 4) }),

    goToPartySetup: () => {
      sound.playClick();
      set({ screen: 'setup', screenPhase: 'setup', errorMessage: null });
    },

    openProgressionModal: () => {
      sound.playClick();
      set({ progressionModalOpen: true });
    },

    closeProgressionModal: () => {
      const { pendingEventAfterLevelUp } = get();
      if (pendingEventAfterLevelUp) return; // Must confirm LevelUpModal before advancing to Event
      sound.playClick();
      set({ progressionModalOpen: false });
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
        hero.eventBonuses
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

    selectMilestoneSkill: async (heroId: string, skillId: string) => {
      const { allies, run } = get();
      if (!run) return;
      const hero = allies.find((a) => a.id === heroId);
      if (!hero || hero.pendingSkillMilestones.length === 0) return;

      const normClass = normalizeClassName(hero.className);
      const classPool = getUnlockableSkillsForClass(normClass);
      const validSkill = classPool.find((s) => s.id === skillId);
      if (!validSkill) return;

      sound.playMagic();

      const alreadyUnlocked = hero.unlockedSkillIds.includes(skillId);
      const nextUnlocked = alreadyUnlocked
        ? [...hero.unlockedSkillIds]
        : [...hero.unlockedSkillIds, skillId];
      const nextUpgraded = alreadyUnlocked
        ? [...hero.upgradedSkillIds, skillId]
        : [...hero.upgradedSkillIds];
      const nextPending = hero.pendingSkillMilestones.slice(1);

      const nextSkills = buildSkillsForHero(
        normClass,
        nextUnlocked,
        nextUpgraded
      );

      updateCombatant(hero.id, (c) => ({
        ...c,
        unlockedSkillIds: nextUnlocked,
        upgradedSkillIds: nextUpgraded,
        pendingSkillMilestones: nextPending,
        skills: nextSkills,
      }));

      set((s) => ({
        combatLog: [
          ...s.combatLog,
          makeLog(
            alreadyUnlocked
              ? `${hero.name} aprimorou ${validSkill.name} (+20% poder)!`
              : `${hero.name} desbloqueou a habilidade ${validSkill.name}!`,
            'reward'
          ),
        ].slice(-30),
      }));

      const synced = syncRunFromAllies();
      if (synced) {
        await persistRun(synced, 'Habilidade salva no NeonDB');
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
        if (!draft) return hero;

        const normClass = normalizeClassName(hero.className);
        const rawDeltas = draft.statDeltas;
        const deltaVit = Math.max(0, Math.floor(rawDeltas.vit ?? 0));
        const deltaStr = Math.max(0, Math.floor(rawDeltas.str ?? 0));
        const deltaInt = Math.max(0, Math.floor(rawDeltas.int ?? 0));
        const deltaFort = Math.max(0, Math.floor(rawDeltas.fort ?? 0));
        const deltaAgi = Math.max(0, Math.floor(rawDeltas.agi ?? 0));
        const totalSpent =
          deltaVit + deltaStr + deltaInt + deltaFort + deltaAgi;

        const validSpent = totalSpent <= hero.unspentStatPoints ? totalSpent : 0;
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
          hero.eventBonuses
        );

        const hpDelta = validSpent > 0 ? deltaVit * 7 + deltaStr * 2 : 0;
        const prevIntPairs = Math.floor(hero.allocatedStats.int / 2);
        const nextIntPairs = Math.floor(nextAllocated.int / 2);
        const manaDelta = Math.max(0, nextIntPairs - prevIntPairs);

        const nextHp =
          hero.hp > 0 ? Math.min(computed.maxHp, hero.hp + hpDelta) : hero.hp;
        const nextMana = Math.min(computed.maxMana, hero.mana + manaDelta);

        // Apply milestone skill selections
        const classPool = getUnlockableSkillsForClass(normClass);
        const nextUnlocked = [...hero.unlockedSkillIds];
        const nextUpgraded = [...hero.upgradedSkillIds];
        const nextPending = [...hero.pendingSkillMilestones];

        const chosenIds = (draft.selectedMilestoneSkillIds ?? []).slice(
          0,
          nextPending.length
        );
        for (const skillId of chosenIds) {
          const validSkill = classPool.find((s) => s.id === skillId);
          if (!validSkill || nextPending.length === 0) continue;
          const alreadyOwned = nextUnlocked.includes(skillId);
          if (alreadyOwned) {
            nextUpgraded.push(skillId);
            logs.push(
              makeLog(
                `${hero.name} aprimorou ${validSkill.name} (+20% poder)!`,
                'reward'
              )
            );
          } else {
            nextUnlocked.push(skillId);
            logs.push(
              makeLog(
                `${hero.name} aprendeu a habilidade ${validSkill.name}!`,
                'reward'
              )
            );
          }
          nextPending.shift();
          anyChange = true;
        }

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

        const nextSkills = buildSkillsForHero(
          normClass,
          nextUnlocked,
          nextUpgraded
        );

        return {
          ...hero,
          unspentStatPoints: hero.unspentStatPoints - validSpent,
          allocatedStats: nextAllocated,
          unlockedSkillIds: nextUnlocked,
          upgradedSkillIds: nextUpgraded,
          pendingSkillMilestones: nextPending,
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
      const { phase } = get();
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
      const { phase, itemsMenuOpen } = get();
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
      if (!actor || actor.team !== 'ally' || actor.mana < skill.manaCost) return;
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
      const target = findCombatant(combatantId);
      if (!target || target.hp <= 0) return;

      if (target.team === 'enemy') {
        set({ selectedTargetId: target.id });
      }

      if (phase === 'SELECT_TARGET' && pendingSkillId) {
        if (pendingTargetTeam && target.team !== pendingTargetTeam) return;
        const actor = findCombatant(activeCombatantId);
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
      if (!actor || actor.team !== 'ally') return;

      const idx = run.inventoryJson.findIndex(
        (i) => i.id === itemId && i.type === 'consumable' && i.quantity > 0
      );
      if (idx === -1) return;

      sound.playClick();
      const item = run.inventoryJson[idx];
      const nextInventory = run.inventoryJson
        .map((it, i) =>
          i === idx ? { ...it, quantity: it.quantity - 1 } : it
        )
        .filter((it) => it.quantity > 0 || it.type !== 'consumable');

      set({
        phase: 'EXECUTING_ANIMATION',
        itemsMenuOpen: false,
        pendingSkillId: null,
        pendingTargetTeam: null,
        run: { ...run, inventoryJson: nextInventory },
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
              const shieldGain = Math.round(a.maxHp * 0.2);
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
                  `${actor.name} lançou Bomba de Fumaça! Equipe recebeu Escudo e inimigos sofreram Hex.`,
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
        const acidDmg = 22 + actBonus;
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
                  `${actor.name} arremessou Bomba Ácida! -${acidDmg} HP e -25% DEF/RES em todos os inimigos.`,
                  'hero'
                ),
              ].slice(-30),
            }));
            awardXpForNewlySlainEnemies();
            syncRunFromAllies();
          },
        });
      } else if (item.id === 'antidote_purifier') {
        sound.playFocus();
        const healAmt = Math.max(10, Math.round(actor.maxHp * 0.15));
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
                  `${actor.name} usou Antídoto Purificador: debuffs removidos e +${healAmt} HP.`,
                  'reward'
                ),
              ].slice(-30),
            }));
            syncRunFromAllies();
          },
        });
      } else {
        sound.playFocus();
        const hpGain =
          item.id === 'hp_potion'
            ? Math.max(30, Math.round(actor.maxHp * 0.45))
            : item.effect?.hpRestore ?? 0;
        const manaGain = item.effect?.manaRestore ?? 0;
        await playChoreographedAction({
          actor,
          type: hpGain ? 'heal_buff' : 'shield',
          targets: [actor.position],
          color: hpGain ? '#34d399' : '#38bdf8',
          onImpact: () => {
            updateCombatant(actor.id, (c) => ({
              ...c,
              hp: Math.min(c.maxHp, c.hp + hpGain),
              mana: Math.min(c.maxMana, c.mana + manaGain),
              tookDamageSinceLastTurn: false,
            }));
            spawnDamagePopup(
              actor.position,
              hpGain ? `+${hpGain}` : `+${manaGain} MP`,
              hpGain ? 'heal' : 'shield',
              actor.hudHeight * 0.85
            );
            set((s) => ({
              combatLog: [
                ...s.combatLog,
                makeLog(
                  `${actor.name} usou ${item.name} (${
                    hpGain ? `+${hpGain} HP` : `+${manaGain} Mana`
                  }).`,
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
      if (!actor || actor.team !== 'ally') return;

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
          const ev = selectNextEvent(hydratedRun);
          if (ev) {
            set({
              screen: 'event',
              screenPhase: 'event',
              currentEvent: ev,
              lastEventResolution: null,
            });
          } else {
            set({ screen: 'map', screenPhase: 'map' });
          }
        } else if (currentNode.type === 'shop') {
          set({
            screen: 'shop',
            screenPhase: 'shop',
            shopStock: buildShopStockForRun(hydratedRun),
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
        const nextEvent = selectNextEvent(saved);
        if (nextEvent) {
          sound.playEventOpen();
          set({
            screen: 'event',
            screenPhase: 'event',
            activeNodeType: 'event',
            currentEvent: nextEvent,
            lastEventResolution: null,
            isBusy: false,
          });
          return;
        }
        // Fallback if all events visited: complete node & return to map
        const fallbackRun: RunDTO = {
          ...saved,
          mapStateJson: markNodeCompletedInMap(saved.mapStateJson, targetNode.id),
        };
        await persistRun(fallbackRun);
        set({ screen: 'map', screenPhase: 'map', isBusy: false });
        return;
      }

      if (targetNode.type === 'shop') {
        sound.playEventOpen();
        set({
          screen: 'shop',
          screenPhase: 'shop',
          activeNodeType: 'shop',
          shopStock: buildShopStockForRun(saved),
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

    buyShopRelic: async (relic: RelicDTO, price: number) => {
      const { run, shopStock, isBusy } = get();
      if (!run || !shopStock || isBusy || run.gold < price) return;
      if ((run.relicsJson ?? []).some((r) => r.id === relic.id)) return;

      sound.playLevelUp();
      set({ isBusy: true });

      const updatedRun: RunDTO = {
        ...run,
        gold: run.gold - price,
        relicsJson: [...(run.relicsJson ?? []), relic],
      };

      const nextStock: ShopStock = {
        ...shopStock,
        relics: shopStock.relics.map((entry) =>
          entry.relic.id === relic.id ? { ...entry, purchased: true } : entry
        ),
      };

      await persistRun(updatedRun, `Relíquia ${relic.name} obtida!`);
      set({ shopStock: nextStock, isBusy: false });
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

      const updatedRun: RunDTO = {
        ...run,
        mapStateJson: markNodeCompletedInMap(run.mapStateJson),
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
          let xp = hero.xp + xpBonus;
          let level = hero.level;
          let xpToNext = hero.xpToNext;
          let unspentStatPoints = hero.unspentStatPoints;
          const pendingMilestones = [...hero.pendingSkillMilestones];
          let levelsGained = 0;

          while (xp >= xpToNext) {
            xp -= xpToNext;
            level += 1;
            xpToNext = getXpToNext(level);
            unspentStatPoints += 3;
            levelsGained += 1;
            if (level % 5 === 0) {
              pendingMilestones.push(level);
            }
          }

          const normClass = normalizeClassName(hero.className);
          const computed = recalculateHeroStats(
            normClass,
            level,
            hero.allocatedStats,
            hero.eventBonuses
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

          return {
            ...hero,
            level,
            xp,
            xpToNext,
            unspentStatPoints,
            pendingSkillMilestones: pendingMilestones,
            title: `${hero.className} Nv.${level}`,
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

    leaveCampfire: async () => {
      const { run, allies, isBusy } = get();
      if (!run || isBusy) return;
      sound.playClick();

      const hasPendingProgression = allies.some(
        (a) => a.unspentStatPoints > 0 || a.pendingSkillMilestones.length > 0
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

    advanceToNextArea: async () => {
      const { run, allies, isBusy } = get();
      if (!run || isBusy) return;
      sound.playVictory();
      set({ isBusy: true });

      const nextAct = (run.currentAct ?? 1) + 1;
      const nextArea = getAreaConfig(nextAct);
      const nextMap = generateAreaMap(nextAct);

      // Area transition recovery: +50% maxHp (revives fallen to 50%) and +100% maxMana!
      const recoveredAllies = allies.map((a) => ({
        ...a,
        hp:
          a.hp <= 0
            ? Math.max(1, Math.round(a.maxHp * 0.5))
            : Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.5)),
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
        biome: nextArea.name,
        currentStage: 1,
        maxStages: nextMap.totalRows ?? MAP_TOTAL_ROWS,
        mapStateJson: nextMap,
        nextCombatModifiersJson: {},
      };

      await persistRun(updatedRun, `Avançou para ${nextArea.name}!`);
      set({
        screen: 'map',
        screenPhase: 'map',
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

      const victoryRun: RunDTO = {
        ...run,
        status: 'victory',
      };
      await persistRun(victoryRun, 'Vitória eternizada no NeonDB!');
      try {
        const fullLog = await api.getRunEvents(victoryRun.id);
        set({ eventsLog: fullLog });
      } catch {
        // keep local fallback
      }
      set({
        screen: 'victory',
        screenPhase: 'victory',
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
      const buffs = resolution.permanentBuffs ?? {};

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

      const prevParty = ensurePartyInRun(run, run.username);
      const nextParty: PartyMemberState[] = prevParty.map((m) => {
        const bonusMaxHp = (m.bonusMaxHp ?? 0) + (buffs.maxHp ?? 0);
        const bonusMaxMana = (m.bonusMaxMana ?? 0) + (buffs.maxMana ?? 0);
        const bonusAtk = (m.bonusAtk ?? 0) + (buffs.attack ?? 0);
        const bonusMag = (m.bonusMag ?? 0) + (buffs.magic ?? 0);
        const bonusDef = (m.bonusDef ?? 0) + (buffs.defense ?? 0);
        const bonusRes = (m.bonusRes ?? 0) + (buffs.defense ?? 0);
        const bonusSpd = (m.bonusSpd ?? 0) + (buffs.speed ?? 0);

        const computed = recalculateHeroStats(m.className, m.level, m.allocatedStats, {
          maxHp: bonusMaxHp,
          maxMana: bonusMaxMana,
          atk: bonusAtk,
          mag: bonusMag,
          def: bonusDef,
          res: bonusRes,
          spd: bonusSpd,
        });

        return {
          ...m,
          hp: Math.max(1, Math.min(computed.maxHp, m.hp + (resolution.hpDelta ?? 0))),
          maxHp: computed.maxHp,
          mana: Math.max(
            0,
            Math.min(computed.maxMana, m.mana + (resolution.manaDelta ?? 0))
          ),
          maxMana: computed.maxMana,
          atk: computed.atk,
          mag: computed.mag,
          def: computed.def,
          res: computed.res,
          spd: computed.spd,
          crit: computed.crit,
          bonusMaxHp,
          bonusMaxMana,
          bonusAtk,
          bonusMag,
          bonusDef,
          bonusRes,
          bonusSpd,
        };
      });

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
