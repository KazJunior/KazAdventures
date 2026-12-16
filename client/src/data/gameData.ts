import type {
  AllocatedStats,
  BiomeName,
  HeroClassId,
  HeroClassName,
  HeroEquipmentSlots,
  MapNodeDifficulty,
  RelicDTO,
} from '@shared/types';
import { getArtifactStatBonuses } from '@shared/data/areas';
import { sumHeroEquipmentStats } from '@shared/data/itemsAndCrafting';
import {
  BASE_CLASSES,
  getBaseClassByName,
  getClassIdFromName,
  normalizeClassName as sharedNormalizeClassName,
  type BaseClassDefinition,
  type BaseClassGrowth,
} from '@shared/data/classes';
import { findEvolutionById } from '@shared/data/evolutions';
import {
  getKitSkillsForHero,
  resolveLearnedClassSkillIds,
} from '@shared/utils/heroSkills';
import {
  findGlobalRandomSkillById,
} from '@shared/utils/skillPool';
import {
  findUnlockableSkillById,
  type SharedCombatSkill,
  type SharedSkillAnimationType,
  type SharedSkillTargetType,
  type SharedStatusEffectType,
} from '@shared/data/unlockableSkills';

export type StatusEffectType = SharedStatusEffectType;
export type SkillTargetType = SharedSkillTargetType;
export type SkillAnimationType = SharedSkillAnimationType;
export type CombatSkill = SharedCombatSkill;
export type ClassGrowth = BaseClassGrowth;
export type ClassMeta = BaseClassDefinition;

export interface ActiveStatusEffect {
  type: StatusEffectType;
  label: string;
  turns: number;
  sourceId?: string; // e.g., Cavaleiro's ID for 'guardiao' redirect or Trovador Sombrio debuff source!
  stacks?: number;   // e.g., Queimadura up to 2x with Pirotécnico passive or Ignis Lava Armor
  counterAtkMult?: number; // e.g., Lanceiro Postura de Lança (0.8x ATK) / Falange Real (0.95x ATK)
  dotPct?: number; // Custom DoT % (e.g., 0.06 / 0.07 / 0.08)
  healReductionPct?: number; // Custom Cura Reduzida % (e.g., 0.4 / 0.5)
}

export const NEGATIVE_STATUSES: StatusEffectType[] = [
  'veneno',
  'sangramento',
  'hex',
  'atk_down',
  'marcado',
  'lento',
  'queimadura',
  'deterioracao',
  'cegueira',
  'cura_reduzida',
  'def_down',
  'enfraquecido',
  'armadilha',
  'enraizado',
  'atordoado',
  'vulneravel',
  'enigma_sol',
];

export const POSITIVE_STATUSES: StatusEffectType[] = [
  'escudo',
  'def_up',
  'contra_ataque',
  'regeneracao',
  'zelo',
  'provocar',
  'furtividade',
  'no_ar',
  'roubo_vida',
  'eco_temporal',
  'atk_up',
  'coragem',
  'res_up',
  'crit_up',
  'subterraneo',
  'miragem',
];

export const DEFAULT_ALLOCATED_STATS: AllocatedStats = {
  vit: 0,
  str: 0,
  int: 0,
  fort: 0,
  agi: 0,
};

/**
 * Exact XP curve formula:
 * getXpToNext(level) = 20 + level * 10 + Math.floor(Math.pow(level - 1, 2) * 5)
 */
export function getXpToNext(level: number): number {
  const lv = Math.max(1, Math.floor(level));
  return 20 + lv * 10 + Math.floor(Math.pow(lv - 1, 2) * 5);
}

/**
 * Monster XP scaling rebalanced for the expanded 13-row Area Map (rows 0..12)
 */
export function getMonsterXpReward(
  baseXp: number,
  row: number,
  isFixed = false,
  act = 1,
  difficulty: MapNodeDifficulty = 'easy'
): number {
  if (isFixed) return baseXp;
  const clampedRow = Math.max(1, row);
  const clampedAct = Math.max(1, act);
  const rowMult = 1 + (clampedRow - 1) * 0.075 + (clampedAct - 1) * 0.35;
  const diffMult =
    difficulty === 'elite' ? 1.8 : difficulty === 'hard' ? 1.25 : 1.0;
  return Math.round(baseXp * rowMult * diffMult);
}

export const HERO_CLASSES: ClassMeta[] = BASE_CLASSES;

export function normalizeClassName(raw: string): HeroClassName {
  return sharedNormalizeClassName(raw);
}

export function getClassMeta(className: string): ClassMeta {
  return getBaseClassByName(className);
}

export function getClassIdForHero(className: string): HeroClassId {
  return getClassIdFromName(className);
}

// Existing 3D .glb files present in client/public/models/ — used so rendering never crashes before new models are exported
const EXISTING_HERO_MODELS = new Set<string>([
  '/models/hero_cavaleiro.glb',
  '/models/hero_curandeiro.glb',
  '/models/hero_arqueiro.glb',
  '/models/hero_mago.glb',
  '/models/hero_ladino.glb',
  '/models/hero_lanceiro.glb',
  '/models/hero_berserker.glb',
  '/models/hero_bardo.glb',
  '/models/hero_necromante.glb',
  '/models/hero_alquimista.glb',
]);

export function resolveRenderableHeroModelPath(className: string): string {
  const meta = getClassMeta(className);
  if (EXISTING_HERO_MODELS.has(meta.modelPath)) {
    return meta.modelPath;
  }
  return meta.fallbackModelPath;
}

/**
 * Builds the active combat skill kit for a hero:
 * - Filters the 4 base/evolution skills to ONLY those in `learnedClassSkillIds`
 *   (or all 4 when `learnedClassSkillIds === undefined` for legacy saved runs).
 * - If evolved (evolutionId set), the evolution skills replace the base class skills.
 * - Mastery skills (Level 5/10+ unlockedSkillIds / masterySkillIds) are ALWAYS preserved intact!
 */
export function buildSkillsForHero(
  className: string,
  unlockedSkillIds: string[] = [],
  upgradedSkillIds: string[] = [],
  evolutionId?: string | null,
  masterySkillIds?: string[],
  learnedClassSkillIds?: string[],
  heroLevel?: number
): CombatSkill[] {
  const fullKit = getKitSkillsForHero({ className, evolutionId });
  const learnedSet = new Set(
    resolveLearnedClassSkillIds(className, evolutionId, learnedClassSkillIds, heroLevel)
  );
  const coreSkills: CombatSkill[] = fullKit.filter((s) => learnedSet.has(s.id));

  const mergedMasteryIds = Array.from(
    new Set([...(masterySkillIds ?? []), ...(unlockedSkillIds ?? [])])
  );

  const upgradeCounts = new Map<string, number>();
  for (const id of upgradedSkillIds) {
    upgradeCounts.set(id, (upgradeCounts.get(id) ?? 0) + 1);
  }

  const unlocked: CombatSkill[] = [];
  for (const id of mergedMasteryIds) {
    const raw = findGlobalRandomSkillById(id) ?? findUnlockableSkillById(id);
    if (!raw) continue;
    const upgCount = upgradeCounts.get(id) ?? 0;
    const multBoost = 1 + upgCount * 0.2; // +20% per milestone upgrade
    unlocked.push({
      ...raw,
      name: upgCount > 0 ? `${raw.name} +${upgCount}` : raw.name,
      powerMultiplier: +(raw.powerMultiplier * multBoost).toFixed(3),
      shieldFromDefMult: raw.shieldFromDefMult
        ? +(raw.shieldFromDefMult * multBoost).toFixed(3)
        : undefined,
      shieldFromMagMult: raw.shieldFromMagMult
        ? +(raw.shieldFromMagMult * multBoost).toFixed(3)
        : undefined,
      selfHealMaxHpPct: raw.selfHealMaxHpPct
        ? +(raw.selfHealMaxHpPct * multBoost).toFixed(3)
        : undefined,
      healMultiplier: raw.healMultiplier
        ? +(raw.healMultiplier * multBoost).toFixed(3)
        : undefined,
      isMilestone: true,
      upgradeLevel: upgCount,
      description:
        upgCount > 0
          ? `[Aprimorada +${upgCount * 20}%] ${raw.description}`
          : raw.description,
    });
  }

  return [...coreSkills, ...unlocked];
}

export interface HeroEventBonuses {
  maxHp?: number;
  maxMana?: number;
  atk?: number;
  mag?: number;
  def?: number;
  res?: number;
  spd?: number;
  crit?: number;
}

/**
 * Deterministic hero attribute computation:
 * (Base + floor((level - 1) * AutoGrowth) + AllocatedStats + EventBonuses)
 * + EvolutionStatBonuses + 6-Slot Equipment + Single Active Player Artifact
 * NEVER mutates base stats, so swapping Artifact A -> Artifact B cleanly removes A and applies B!
 */
export function recalculateHeroStats(
  className: HeroClassName,
  level: number,
  allocated: AllocatedStats = DEFAULT_ALLOCATED_STATS,
  bonuses: HeroEventBonuses = {},
  evolutionId?: string | null,
  equipment?: HeroEquipmentSlots | null,
  activeArtifact?: RelicDTO | null
) {
  const meta = getClassMeta(className);
  const evo = findEvolutionById(evolutionId);
  const evoBonus = evo?.statBonuses;
  const eq = sumHeroEquipmentStats(equipment);
  const art = getArtifactStatBonuses(activeArtifact);
  const lv = Math.max(0, Math.floor(level) - 1);

  const preEvoMaxHp = Math.max(
    20,
    meta.base.hp +
      Math.floor(lv * meta.growth.hp) +
      allocated.vit * 7 +
      allocated.str * 2 +
      (bonuses.maxHp ?? 0)
  );
  const preArtifactMaxHp =
    (evoBonus?.maxHpPct
      ? Math.round(preEvoMaxHp * (1 + evoBonus.maxHpPct))
      : preEvoMaxHp) + eq.maxHp;
  const maxHp = Math.max(
    20,
    preArtifactMaxHp +
      art.maxHp +
      (art.maxHpPct ? Math.round(preArtifactMaxHp * art.maxHpPct) : 0)
  );

  const maxMana = Math.max(
    3,
    meta.base.mana +
      Math.floor(lv * meta.growth.mana) +
      Math.floor(allocated.int / 2) +
      (bonuses.maxMana ?? 0) +
      (evoBonus?.maxMana ?? 0) +
      eq.maxMana +
      art.maxMana
  );
  const atk = Math.max(
    1,
    meta.base.atk +
      Math.floor(lv * meta.growth.atk) +
      allocated.str * 2 +
      (bonuses.atk ?? 0) +
      (evoBonus?.atk ?? 0) +
      eq.atk +
      art.atk
  );
  const mag = Math.max(
    1,
    meta.base.mag +
      Math.floor(lv * meta.growth.mag) +
      allocated.int * 2 +
      (bonuses.mag ?? 0) +
      (evoBonus?.mag ?? 0) +
      eq.mag +
      art.mag
  );
  const def = Math.max(
    0,
    meta.base.def +
      Math.floor(lv * meta.growth.def) +
      allocated.vit * 1 +
      allocated.fort * 2 +
      (bonuses.def ?? 0) +
      (evoBonus?.def ?? 0) +
      eq.def +
      art.def
  );
  const res = Math.max(
    0,
    meta.base.res +
      Math.floor(lv * meta.growth.res) +
      allocated.int * 1 +
      allocated.fort * 2 +
      (bonuses.res ?? 0) +
      (evoBonus?.res ?? 0) +
      eq.res +
      art.res
  );
  const spd = Math.max(
    1,
    meta.base.spd +
      Math.floor(lv * meta.growth.spd) +
      allocated.agi * 1 +
      (bonuses.spd ?? 0) +
      (evoBonus?.spd ?? 0) +
      eq.spd +
      art.spd
  );
  const crit = Math.min(
    0.95,
    +(
      meta.base.crit +
      allocated.agi * 0.01 +
      (bonuses.crit ?? 0) +
      (evoBonus?.crit ?? 0) +
      eq.crit +
      art.crit
    ).toFixed(4)
  );

  return { maxHp, maxMana, atk, mag, def, res, spd, crit };
}

export type EnemyAiPattern =
  | 'rat_fast'
  | 'fairy_support'
  | 'golem_tank'
  | 'boss_guardian';

export interface EnemyArchetype {
  id: string;
  name: string;
  title: string;
  modelPath: string;
  aiPattern: EnemyAiPattern;
  fixedStats?: boolean;
  maxHp: number;
  maxMana: number;
  atk: number;
  mag: number;
  def: number;
  res: number;
  spd: number;
  crit: number;
  baseXp: number;
  goldReward: number;
  floating?: boolean;
  isBoss?: boolean;
  hudHeight: number;
  scale?: number;
}

export const ENEMY_ARCHETYPES: Record<string, EnemyArchetype> = {
  rato: {
    id: 'rato',
    name: 'Rato da Clareira',
    title: 'Roedor Veloz',
    modelPath: '/models/enemy_rato.glb',
    aiPattern: 'rat_fast',
    maxHp: 36,
    maxMana: 4,
    atk: 21,
    mag: 6,
    def: 6,
    res: 5,
    spd: 15,
    crit: 0.14,
    baseXp: 14,
    goldReward: 10,
    floating: false,
    hudHeight: 1.25,
    scale: 1.0,
  },
  fada: {
    id: 'fada',
    name: 'Fada Ilusória',
    title: 'Espírito Mágico',
    modelPath: '/models/enemy_fada.glb',
    aiPattern: 'fairy_support',
    maxHp: 38,
    maxMana: 10,
    atk: 8,
    mag: 22,
    def: 6,
    res: 14,
    spd: 13,
    crit: 0.1,
    baseXp: 18,
    goldReward: 15,
    floating: true,
    hudHeight: 1.95,
    scale: 1.0,
  },
  pedrinha: {
    id: 'pedrinha',
    name: 'Pedrinha Rúnica',
    title: 'Golem de Pedra',
    modelPath: '/models/enemy_pedrinha.glb',
    aiPattern: 'golem_tank',
    maxHp: 58,
    maxMana: 6,
    atk: 22,
    mag: 10,
    def: 16,
    res: 8,
    spd: 7,
    crit: 0.08,
    baseXp: 22,
    goldReward: 16,
    floating: true,
    hudHeight: 1.95,
    scale: 1.0,
  },
  guardiao: {
    id: 'guardiao',
    name: 'Guardião Ancião',
    title: 'Chefe da Floresta (8/8)',
    modelPath: '/models/boss_guardiao.glb',
    aiPattern: 'boss_guardian',
    fixedStats: true,
    maxHp: 450,
    maxMana: 16,
    atk: 44,
    mag: 46,
    def: 24,
    res: 24,
    spd: 12,
    crit: 0.12,
    baseXp: 140,
    goldReward: 200,
    floating: false,
    isBoss: true,
    hudHeight: 3.3,
    scale: 1.0,
  },
  // Special Unlock Mini-Bosses (exported in client/public/models/)
  rei_bandido: {
    id: 'rei_bandido',
    name: 'Rei Bandido',
    title: 'Mini-Chefe • Guilda das Sombras',
    modelPath: '/models/enemy_rei_bandido.glb',
    aiPattern: 'rat_fast',
    maxHp: 72,
    maxMana: 8,
    atk: 25,
    mag: 10,
    def: 11,
    res: 9,
    spd: 16,
    crit: 0.2,
    baseXp: 36,
    goldReward: 38,
    floating: false,
    hudHeight: 2.55,
    scale: 1.0,
  },
  campeao_lanca: {
    id: 'campeao_lanca',
    name: 'Campeão da Lança',
    title: 'Mini-Chefe • Ordem da Ponte',
    modelPath: '/models/enemy_campeao_lanca.glb',
    aiPattern: 'golem_tank',
    maxHp: 96,
    maxMana: 8,
    atk: 26,
    mag: 12,
    def: 17,
    res: 13,
    spd: 13,
    crit: 0.15,
    baseXp: 48,
    goldReward: 48,
    floating: false,
    hudHeight: 2.5,
    scale: 1.0,
  },
  chefe_barbaro: {
    id: 'chefe_barbaro',
    name: 'Chefe Bárbaro',
    title: 'Mini-Chefe • Clãs Sangrentos',
    modelPath: '/models/enemy_chefe_barbaro.glb',
    aiPattern: 'golem_tank',
    maxHp: 112,
    maxMana: 6,
    atk: 29,
    mag: 6,
    def: 12,
    res: 9,
    spd: 11,
    crit: 0.16,
    baseXp: 52,
    goldReward: 52,
    floating: false,
    hudHeight: 2.7,
    scale: 1.0,
  },
  fada_ladra: {
    id: 'fada_ladra',
    name: 'Fada Ladra de Voz',
    title: 'Espírito Silenciador',
    modelPath: '/models/enemy_fada.glb',
    aiPattern: 'fairy_support',
    maxHp: 46,
    maxMana: 12,
    atk: 10,
    mag: 25,
    def: 8,
    res: 16,
    spd: 14,
    crit: 0.12,
    baseXp: 24,
    goldReward: 20,
    floating: true,
    hudHeight: 2.05,
    scale: 1.12,
  },
  acolito_lich: {
    id: 'acolito_lich',
    name: 'Acólito Lich',
    title: 'Mini-Chefe • Pacto Profano',
    modelPath: '/models/enemy_acolito_lich.glb',
    aiPattern: 'fairy_support',
    maxHp: 82,
    maxMana: 14,
    atk: 12,
    mag: 27,
    def: 10,
    res: 18,
    spd: 13,
    crit: 0.14,
    baseXp: 42,
    goldReward: 42,
    floating: true,
    hudHeight: 2.45,
    scale: 1.0,
  },
  golem_instavel: {
    id: 'golem_instavel',
    name: 'Golem Instável',
    title: 'Mini-Chefe • Núcleo Alquímico',
    modelPath: '/models/enemy_golem_instavel.glb',
    aiPattern: 'golem_tank',
    maxHp: 78,
    maxMana: 10,
    atk: 25,
    mag: 22,
    def: 16,
    res: 12,
    spd: 9,
    crit: 0.12,
    baseXp: 36,
    goldReward: 34,
    floating: false,
    hudHeight: 2.6,
    scale: 1.0,
  },
};

export interface StageEncounterDef {
  stage: number;
  biome: BiomeName;
  enemies: Array<keyof typeof ENEMY_ARCHETYPES>;
}

export const STAGE_ENCOUNTERS: StageEncounterDef[] = [
  // Rows 1..4: Easy / Standard patrols
  { stage: 1, biome: 'Floresta Sombria', enemies: ['rato', 'pedrinha'] },
  { stage: 2, biome: 'Floresta Sombria', enemies: ['rato', 'fada', 'rato'] },
  { stage: 3, biome: 'Floresta Sombria', enemies: ['pedrinha', 'fada', 'rato'] },
  { stage: 4, biome: 'Floresta Sombria', enemies: ['rato', 'pedrinha', 'fada'] },
  // Rows 5..10: Hard aggressive 3-monster compositions
  { stage: 5, biome: 'Floresta Sombria', enemies: ['pedrinha', 'fada', 'rato'] },
  { stage: 6, biome: 'Floresta Sombria', enemies: ['fada', 'pedrinha', 'fada'] },
  { stage: 7, biome: 'Floresta Sombria', enemies: ['pedrinha', 'fada', 'pedrinha'] },
  { stage: 8, biome: 'Floresta Sombria', enemies: ['rato', 'fada', 'pedrinha'] },
  { stage: 9, biome: 'Floresta Sombria', enemies: ['fada', 'pedrinha', 'fada'] },
  { stage: 10, biome: 'Floresta Sombria', enemies: ['pedrinha', 'fada', 'pedrinha'] },
  { stage: 11, biome: 'Floresta Sombria', enemies: ['pedrinha', 'fada', 'pedrinha'] },
  { stage: 12, biome: 'Floresta Sombria', enemies: ['guardiao'] },
];

export function getEncounterForStage(
  rowOrStage: number,
  difficulty?: MapNodeDifficulty
): StageEncounterDef {
  if (difficulty === 'boss') {
    return STAGE_ENCOUNTERS[STAGE_ENCOUNTERS.length - 1];
  }
  if (difficulty === 'hard' || difficulty === 'elite') {
    const hardPool = STAGE_ENCOUNTERS.slice(4, 10);
    const idx = Math.abs(Math.max(1, rowOrStage) - 5) % hardPool.length;
    return hardPool[idx];
  }
  const idx = Math.max(0, Math.min(STAGE_ENCOUNTERS.length - 2, rowOrStage - 1));
  return STAGE_ENCOUNTERS[idx];
}

export function getBiomeForStage(stage: number): BiomeName {
  return getEncounterForStage(stage).biome;
}
