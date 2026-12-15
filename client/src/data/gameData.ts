import type {
  AllocatedStats,
  BiomeName,
  HeroClassName,
  MapNodeDifficulty,
} from '@shared/types';
import {
  findUnlockableSkillById,
  type SharedSkillAnimationType,
  type SharedSkillTargetType,
  type SharedStatusEffectType,
} from '@shared/data/unlockableSkills';

export type StatusEffectType = SharedStatusEffectType;
export type SkillTargetType = SharedSkillTargetType;
export type SkillAnimationType = SharedSkillAnimationType;

export interface ActiveStatusEffect {
  type: StatusEffectType;
  label: string;
  turns: number;
  sourceId?: string; // e.g., Cavaleiro's ID for 'guardiao' redirect!
}

export const NEGATIVE_STATUSES: StatusEffectType[] = [
  'veneno',
  'sangramento',
  'hex',
  'atk_down',
  'marcado',
  'lento',
];

export const POSITIVE_STATUSES: StatusEffectType[] = [
  'escudo',
  'def_up',
  'contra_ataque',
  'regeneracao',
  'zelo',
  'provocar',
];

export interface CombatSkill {
  id: string;
  name: string;
  manaCost: number;
  cooldown: number;
  targetType: SkillTargetType;
  damageType: 'physical' | 'magic' | 'support';
  animationType: SkillAnimationType;
  powerMultiplier: number;
  ignoreDefPct?: number;
  vengeanceBonus?: number;
  healMultiplier?: number;
  cleanseDebuff?: boolean;
  cleanseAllDebuffs?: boolean;
  shieldFromMaxHpPct?: number;
  shieldFromMagMult?: number;
  shieldFromDefMult?: number;
  selfHealMaxHpPct?: number;
  executeBonus?: number;
  dispelsOneBuff?: boolean;
  manaRestoreOnCast?: number;
  selfLifestealPct?: number;
  manaRestoreOnKill?: number;
  hexBonusDamagePct?: number;
  hexExtraStatus?: StatusEffectType;
  shieldLowestAllyFromDmgPct?: number;
  lifestealTeamPct?: number;
  appliesStatus?: StatusEffectType;
  statusTurns?: number;
  isMilestone?: boolean;
  upgradeLevel?: number; // 0 = normal, 1+ = +20% per upgrade
  vfxColor: string;
  description: string;
}

export interface ClassGrowth {
  hp: number;
  mana: number;
  atk: number;
  mag: number;
  def: number;
  res: number;
  spd: number;
}

export interface ClassMeta {
  name: HeroClassName;
  role: string;
  title: string;
  defaultCompanionName: string;
  description: string;
  modelPath: string;
  hudHeight: number;
  accentColor: string;
  primaryColor: string;
  base: {
    hp: number;
    mana: number;
    atk: number;
    mag: number;
    def: number;
    res: number;
    spd: number;
    crit: number;
  };
  growth: ClassGrowth;
  skills: CombatSkill[];
}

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
 * so players naturally reach Level 6–7 right before the Act 1 Boss (Row 12):
 * - Row progression: 1 + (row - 1) * 0.075 + (act - 1) * 0.35
 * - Difficulty multipliers: easy = 1.0x, hard = 1.25x, elite = 1.8x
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

export const HERO_CLASSES: ClassMeta[] = [
  {
    name: 'Cavaleiro',
    role: 'Tanque / Protetor',
    title: 'Bastião de Aço',
    defaultCompanionName: 'Sir Rowan',
    description:
      'Alta armadura e HP. Provoca inimigos para proteger aliados, gera Escudo e pune atacantes com Lâmina da Vingança.',
    modelPath: '/models/hero_cavaleiro.glb',
    hudHeight: 2.25,
    accentColor: '#60a5fa',
    primaryColor: '#3b82f6',
    base: {
      hp: 76,
      mana: 5,
      atk: 14,
      mag: 4,
      def: 16,
      res: 10,
      spd: 9,
      crit: 0.08,
    },
    // Rebalanced auto-growth floor: +8 HP, +1 ATK, +1 DEF, +0.5 RES
    growth: {
      hp: 8,
      mana: 0,
      atk: 1,
      mag: 0,
      def: 1,
      res: 0.5,
      spd: 0,
    },
    skills: [
      {
        id: 'corte_espada',
        name: 'Corte de Espada',
        manaCost: 0,
        cooldown: 0,
        targetType: 'single_enemy',
        damageType: 'physical',
        animationType: 'melee_slash',
        powerMultiplier: 1.0,
        vfxColor: '#e2e8f0',
        description: 'Golpe físico firme (1.0x ATK).',
      },
      {
        id: 'golpe_escudo',
        name: 'Golpe de Escudo',
        manaCost: 2,
        cooldown: 2,
        targetType: 'single_enemy',
        damageType: 'physical',
        animationType: 'heavy_slam',
        powerMultiplier: 1.15,
        appliesStatus: 'atk_down',
        statusTurns: 2,
        vfxColor: '#f59e0b',
        description: '1.15x ATK e aplica -25% ATK no alvo por 2 turnos.',
      },
      {
        id: 'provocar_bastiao',
        name: 'Provocar & Bastião',
        manaCost: 2,
        cooldown: 2,
        targetType: 'self',
        damageType: 'support',
        animationType: 'shield',
        powerMultiplier: 0,
        appliesStatus: 'provocar',
        statusTurns: 2,
        shieldFromMaxHpPct: 0.25,
        vfxColor: '#38bdf8',
        description: 'Provoca inimigos por 2 turnos e ganha Escudo = 25% do HP Máx.',
      },
      {
        id: 'lamina_vinganca',
        name: 'Lâmina da Vingança',
        manaCost: 4,
        cooldown: 3,
        targetType: 'single_enemy',
        damageType: 'physical',
        animationType: 'melee_slash',
        powerMultiplier: 1.75,
        vengeanceBonus: 0.35,
        vfxColor: '#ef4444',
        description: '1.75x ATK (+35% dano se sofreu dano desde o último turno).',
      },
    ],
  },
  {
    name: 'Curandeiro',
    role: 'Suporte / Cura & Escudo',
    title: 'Portador da Luz',
    defaultCompanionName: 'Irmã Clara',
    description:
      'Mantém a equipe viva entre estágios com cura direcionada, purificação de debuffs, escudos coletivos e luz radiante.',
    modelPath: '/models/hero_curandeiro.glb',
    hudHeight: 2.25,
    accentColor: '#34d399',
    primaryColor: '#10b981',
    base: {
      hp: 60,
      mana: 8,
      atk: 7,
      mag: 15,
      def: 10,
      res: 15,
      spd: 11,
      crit: 0.08,
    },
    // Rebalanced auto-growth floor: +6 HP, +0.5 Mana, +1 MAG, +0.5 RES
    growth: {
      hp: 6,
      mana: 0.5,
      atk: 0,
      mag: 1,
      def: 0,
      res: 0.5,
      spd: 0,
    },
    skills: [
      {
        id: 'raio_solar',
        name: 'Raio Solar',
        manaCost: 0,
        cooldown: 0,
        targetType: 'single_enemy',
        damageType: 'magic',
        animationType: 'magic_bolt',
        powerMultiplier: 0.9,
        vfxColor: '#fde047',
        description: 'Feixe luminoso mágico (0.9x MAG).',
      },
      {
        id: 'luz_restauradora',
        name: 'Luz Restauradora',
        manaCost: 2,
        cooldown: 1,
        targetType: 'single_ally',
        damageType: 'support',
        animationType: 'heal_buff',
        powerMultiplier: 0,
        healMultiplier: 1.55,
        cleanseDebuff: true,
        vfxColor: '#34d399',
        description: 'Cura um aliado em 1.55x MAG e remove 1 debuff negativo.',
      },
      {
        id: 'egide_sagrada',
        name: 'Égide Sagrada',
        manaCost: 3,
        cooldown: 3,
        targetType: 'all_allies',
        damageType: 'support',
        animationType: 'shield',
        powerMultiplier: 0,
        shieldFromMagMult: 1.05,
        statusTurns: 2,
        vfxColor: '#38bdf8',
        description: 'Concede Escudo = 1.05x MAG para todos os aliados por 2 turnos.',
      },
      {
        id: 'julgamento_radiante',
        name: 'Julgamento Radiante',
        manaCost: 4,
        cooldown: 3,
        targetType: 'all_enemies',
        damageType: 'magic',
        animationType: 'magic_aoe',
        powerMultiplier: 0.75,
        lifestealTeamPct: 0.3,
        vfxColor: '#fde047',
        description: '0.75x MAG em todos os inimigos e cura o time em 30% do dano total.',
      },
    ],
  },
  {
    name: 'Arqueira',
    role: 'DPS Físico / Crítico',
    title: 'Sentinela da Clareira',
    defaultCompanionName: 'Lyra',
    description:
      'Altíssima velocidade e crítico (20%). Envenena alvos, perfura armaduras pesadas e dispara saraivadas em área.',
    modelPath: '/models/hero_arqueiro.glb',
    hudHeight: 2.25,
    accentColor: '#a3e635',
    primaryColor: '#65a30d',
    base: {
      hp: 56,
      mana: 6,
      atk: 17,
      mag: 6,
      def: 8,
      res: 8,
      spd: 16,
      crit: 0.2,
    },
    // Rebalanced auto-growth floor: +5 HP, +1 ATK, +0.5 DEF, +0.5 SPD
    growth: {
      hp: 5,
      mana: 0,
      atk: 1,
      mag: 0,
      def: 0.5,
      res: 0,
      spd: 0.5,
    },
    skills: [
      {
        id: 'disparo_preciso',
        name: 'Disparo Preciso',
        manaCost: 0,
        cooldown: 0,
        targetType: 'single_enemy',
        damageType: 'physical',
        animationType: 'arrow_shot',
        powerMultiplier: 1.0,
        vfxColor: '#fbbf24',
        description: 'Flecha certeira de alta precisão (1.0x ATK).',
      },
      {
        id: 'flecha_venenosa',
        name: 'Flecha Venenosa',
        manaCost: 2,
        cooldown: 1,
        targetType: 'single_enemy',
        damageType: 'physical',
        animationType: 'arrow_shot',
        powerMultiplier: 1.1,
        appliesStatus: 'veneno',
        statusTurns: 2,
        vfxColor: '#84cc16',
        description: '1.1x ATK + Veneno (8% HP Máx/turno por 2 turnos).',
      },
      {
        id: 'tiro_perfurante',
        name: 'Tiro Perfurante',
        manaCost: 3,
        cooldown: 2,
        targetType: 'single_enemy',
        damageType: 'physical',
        animationType: 'arrow_shot',
        powerMultiplier: 1.45,
        ignoreDefPct: 0.4,
        vfxColor: '#f97316',
        description: '1.45x ATK ignorando 40% da DEF do alvo.',
      },
      {
        id: 'chuva_flechas',
        name: 'Chuva de Flechas',
        manaCost: 4,
        cooldown: 3,
        targetType: 'all_enemies',
        damageType: 'physical',
        animationType: 'arrow_rain',
        powerMultiplier: 0.75,
        vfxColor: '#eab308',
        description: 'Dispara 0.75x ATK em todos os inimigos.',
      },
    ],
  },
  {
    name: 'Mago',
    role: 'DPS Mágico / Controle',
    title: 'Arcanista das Runas',
    defaultCompanionName: 'Aldric',
    description:
      'Maior poder mágico e mana inicial. Reduz DEF e RES com Maldição Hex e devasta grupos com Tempestade Arcana.',
    modelPath: '/models/hero_mago.glb',
    hudHeight: 2.25,
    accentColor: '#38bdf8',
    primaryColor: '#2563eb',
    base: {
      hp: 48,
      mana: 9,
      atk: 5,
      mag: 20,
      def: 6,
      res: 14,
      spd: 12,
      crit: 0.12,
    },
    // Rebalanced auto-growth floor: +4 HP, +0.5 Mana, +1 MAG, +0.5 RES
    growth: {
      hp: 4,
      mana: 0.5,
      atk: 0,
      mag: 1,
      def: 0,
      res: 0.5,
      spd: 0,
    },
    skills: [
      {
        id: 'seta_arcana',
        name: 'Seta Arcana',
        manaCost: 0,
        cooldown: 0,
        targetType: 'single_enemy',
        damageType: 'magic',
        animationType: 'magic_bolt',
        powerMultiplier: 0.95,
        vfxColor: '#38bdf8',
        description: 'Disparo arcano básico (0.95x MAG).',
      },
      {
        id: 'maldicao_hex',
        name: 'Maldição Hex',
        manaCost: 2,
        cooldown: 2,
        targetType: 'single_enemy',
        damageType: 'magic',
        animationType: 'magic_bolt',
        powerMultiplier: 1.05,
        appliesStatus: 'hex',
        statusTurns: 2,
        vfxColor: '#a855f7',
        description: '1.05x MAG e reduz DEF e RES do alvo em 25% por 2 turnos.',
      },
      {
        id: 'lanca_eterea',
        name: 'Lança Etérea',
        manaCost: 3,
        cooldown: 2,
        targetType: 'single_enemy',
        damageType: 'magic',
        animationType: 'magic_bolt',
        powerMultiplier: 1.65,
        vfxColor: '#22d3ee',
        description: 'Raio concentrado de alto dano mágico (1.65x MAG).',
      },
      {
        id: 'tempestade_arcana',
        name: 'Tempestade Arcana',
        manaCost: 4,
        cooldown: 3,
        targetType: 'all_enemies',
        damageType: 'magic',
        animationType: 'magic_aoe',
        powerMultiplier: 0.85,
        vfxColor: '#60a5fa',
        description: 'Explosão arcana de 0.85x MAG em todos os inimigos.',
      },
    ],
  },
];

export function normalizeClassName(raw: string): HeroClassName {
  if (raw === 'Cavaleiro' || raw === 'Guerreiro') return 'Cavaleiro';
  if (raw === 'Curandeiro') return 'Curandeiro';
  if (raw === 'Arqueira' || raw === 'Arqueiro' || raw === 'Ladino')
    return 'Arqueira';
  return 'Mago';
}

export function getClassMeta(className: string): ClassMeta {
  const norm = normalizeClassName(className);
  return HERO_CLASSES.find((c) => c.name === norm) ?? HERO_CLASSES[0];
}

export function buildSkillsForHero(
  className: string,
  unlockedSkillIds: string[] = [],
  upgradedSkillIds: string[] = []
): CombatSkill[] {
  const baseSkills = getClassMeta(className).skills;
  const upgradeCounts = new Map<string, number>();
  for (const id of upgradedSkillIds) {
    upgradeCounts.set(id, (upgradeCounts.get(id) ?? 0) + 1);
  }

  const unlocked: CombatSkill[] = [];
  for (const id of unlockedSkillIds) {
    const raw = findUnlockableSkillById(id);
    if (!raw) continue;
    const upgCount = upgradeCounts.get(id) ?? 0;
    const multBoost = 1 + upgCount * 0.2; // +20% per milestone upgrade
    unlocked.push({
      id: raw.id,
      name: upgCount > 0 ? `${raw.name} +${upgCount}` : raw.name,
      manaCost: raw.manaCost,
      cooldown: raw.cooldown,
      targetType: raw.targetType,
      damageType: raw.damageType,
      animationType: raw.animationType,
      powerMultiplier: +(raw.powerMultiplier * multBoost).toFixed(3),
      shieldFromDefMult: raw.shieldFromDefMult
        ? +(raw.shieldFromDefMult * multBoost).toFixed(3)
        : undefined,
      selfHealMaxHpPct: raw.selfHealMaxHpPct
        ? +(raw.selfHealMaxHpPct * multBoost).toFixed(3)
        : undefined,
      executeBonus: raw.executeBonus,
      dispelsOneBuff: raw.dispelsOneBuff,
      manaRestoreOnCast: raw.manaRestoreOnCast,
      selfLifestealPct: raw.selfLifestealPct,
      manaRestoreOnKill: raw.manaRestoreOnKill,
      hexBonusDamagePct: raw.hexBonusDamagePct,
      hexExtraStatus: raw.hexExtraStatus,
      shieldLowestAllyFromDmgPct: raw.shieldLowestAllyFromDmgPct,
      healMultiplier: raw.healMultiplier
        ? +(raw.healMultiplier * multBoost).toFixed(3)
        : undefined,
      cleanseAllDebuffs: raw.cleanseAllDebuffs,
      appliesStatus: raw.appliesStatus,
      statusTurns: raw.statusTurns,
      isMilestone: true,
      upgradeLevel: upgCount,
      vfxColor: raw.vfxColor,
      description:
        upgCount > 0
          ? `[Aprimorada +${upgCount * 20}%] ${raw.description}`
          : raw.description,
    });
  }

  return [...baseSkills, ...unlocked];
}

export interface HeroEventBonuses {
  maxHp?: number;
  maxMana?: number;
  atk?: number;
  mag?: number;
  def?: number;
  res?: number;
  spd?: number;
}

/**
 * Deterministic hero attribute computation:
 * Base + floor((level - 1) * AutoGrowth) + AllocatedStats + EventBonuses
 * Eliminates cumulative rounding drift cleanly!
 */
export function recalculateHeroStats(
  className: HeroClassName,
  level: number,
  allocated: AllocatedStats = DEFAULT_ALLOCATED_STATS,
  bonuses: HeroEventBonuses = {}
) {
  const meta = getClassMeta(className);
  const lv = Math.max(0, Math.floor(level) - 1);

  const maxHp = Math.max(
    20,
    meta.base.hp +
      Math.floor(lv * meta.growth.hp) +
      allocated.vit * 7 +
      allocated.str * 2 +
      (bonuses.maxHp ?? 0)
  );
  const maxMana = Math.max(
    3,
    meta.base.mana +
      Math.floor(lv * meta.growth.mana) +
      Math.floor(allocated.int / 2) +
      (bonuses.maxMana ?? 0)
  );
  const atk = Math.max(
    1,
    meta.base.atk +
      Math.floor(lv * meta.growth.atk) +
      allocated.str * 2 +
      (bonuses.atk ?? 0)
  );
  const mag = Math.max(
    1,
    meta.base.mag +
      Math.floor(lv * meta.growth.mag) +
      allocated.int * 2 +
      (bonuses.mag ?? 0)
  );
  const def = Math.max(
    0,
    meta.base.def +
      Math.floor(lv * meta.growth.def) +
      allocated.vit * 1 +
      allocated.fort * 2 +
      (bonuses.def ?? 0)
  );
  const res = Math.max(
    0,
    meta.base.res +
      Math.floor(lv * meta.growth.res) +
      allocated.int * 1 +
      allocated.fort * 2 +
      (bonuses.res ?? 0)
  );
  const spd = Math.max(
    1,
    meta.base.spd +
      Math.floor(lv * meta.growth.spd) +
      allocated.agi * 1 +
      (bonuses.spd ?? 0)
  );
  const crit = Math.min(
    0.95,
    +(meta.base.crit + allocated.agi * 0.01).toFixed(4)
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
  // Ensure hard & elite encounters always pull from aggressive 3-monster compositions (rows 5..10)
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
