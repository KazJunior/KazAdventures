import type { BiomeId, RelicDTO } from '../types/index.js';
import {
  BIOMES,
  getBiomeConfig,
  resolveBiomeId,
} from './biomes.js';
import {
  getBiomeBoss,
  resolveRenderableEnemyModelPath,
} from './enemies.js';

export interface AreaBossConfig {
  id: string;
  name: string;
  title: string;
  modelPath: string;
  scale: number;
  tintColor?: string;
  maxHp: number;
  atk: number;
  mag: number;
  def: number;
  res: number;
  spd: number;
  xpReward: number;
  goldReward: number;
  chargeAttackName: string;
}

export interface AreaThemeConfig {
  act: number;
  id: string;
  biomeId: BiomeId;
  name: string;
  subtitle: string;
  tacticalHint: string;
  statMultiplier: number;
  // Visual palette for Map UI & 3D Arena atmosphere
  accentColor: string;
  secondaryColor: string;
  fogColor: string;
  groundColor: string;
  particleType: string;
  ambientLightColor: string;
  directionalLightColor: string;
  sparklePrimary: string;
  sparkleSecondary: string;
  mapBgGradient: string;
  mapBorderClass: string;
  boss: AreaBossConfig;
  isInfiniteMode: boolean;
}

function buildAreaFromBiome(biomeId: BiomeId): AreaThemeConfig {
  const biome = BIOMES[biomeId];
  const bossDef = getBiomeBoss(biomeId);
  const statMultiplier = biome.act === 1 ? 1.0 : biome.act === 2 ? 1.35 : 1.75;

  return {
    act: biome.act,
    id: biome.id,
    biomeId: biome.id,
    name: biome.name,
    subtitle: biome.subtitle,
    tacticalHint: biome.tacticalHint,
    statMultiplier,
    accentColor: biome.accentColor,
    secondaryColor: biome.secondaryColor,
    fogColor: biome.fogColor,
    groundColor: biome.groundColor,
    particleType: biome.particleType,
    ambientLightColor: biome.ambientColor,
    directionalLightColor: biome.directionalLightColor,
    sparklePrimary: biome.accentColor,
    sparkleSecondary: biome.secondaryColor,
    mapBgGradient: biome.mapBgGradient,
    mapBorderClass: biome.mapBorderClass,
    boss: {
      id: bossDef.id,
      name: bossDef.name,
      title: bossDef.title,
      modelPath: resolveRenderableEnemyModelPath(
        bossDef.modelFile,
        bossDef.fallbackModel
      ),
      scale: bossDef.scale,
      tintColor: bossDef.tintColor,
      maxHp: bossDef.maxHp,
      atk: bossDef.atk,
      mag: bossDef.mag,
      def: bossDef.def,
      res: bossDef.res,
      spd: bossDef.spd,
      xpReward: bossDef.baseXp,
      goldReward: bossDef.goldReward,
      chargeAttackName:
        bossDef.skills.find((s) => s.telegraphed)?.name ??
        bossDef.skills[0]?.name ??
        'Fúria Ancestral',
    },
    isInfiniteMode: false,
  };
}

export const BASE_AREAS: AreaThemeConfig[] = [
  buildAreaFromBiome('floresta'),
  buildAreaFromBiome('cavernas'),
  buildAreaFromBiome('abismo'),
];

export const AREAS_BY_BIOME: Record<BiomeId, AreaThemeConfig> = {
  floresta: buildAreaFromBiome('floresta'),
  cavernas: buildAreaFromBiome('cavernas'),
  deserto: buildAreaFromBiome('deserto'),
  abismo: buildAreaFromBiome('abismo'),
  vulcao: buildAreaFromBiome('vulcao'),
};

/**
 * Returns the full Area configuration for any Act & optional BiomeId/name.
 * Acts 1..3 map cleanly onto the 5-biome campaign tree.
 * Acts 4+ remain supported as Infinite Mode fallback for legacy runs.
 */
export function getAreaConfig(
  act: number,
  biomeOrAreaId?: string | null
): AreaThemeConfig {
  const safeAct = Math.max(1, Math.floor(act));
  if (safeAct <= 3) {
    const resolvedBiome = resolveBiomeId(biomeOrAreaId, safeAct);
    // Keep act consistent when caller only passes act without explicit biome
    const biomeCfg = getBiomeConfig(resolvedBiome, safeAct);
    return AREAS_BY_BIOME[biomeCfg.id];
  }

  const extraActs = safeAct - 3;
  const mult = +(1.75 + extraActs * 0.35).toFixed(2);
  const bossScaleMult = mult / 1.75;
  const fallbackBiome = resolveBiomeId(biomeOrAreaId, 3);
  const baseBoss = getBiomeBoss(fallbackBiome);

  return {
    act: safeAct,
    id: `terras_profundas_${safeAct}`,
    biomeId: fallbackBiome,
    name: `Terras Profundas - Ato ${safeAct}`,
    subtitle: `Abismo infinito de poder crescente (${mult}x)`,
    tacticalHint: 'Modo infinito com inimigos amplificados.',
    statMultiplier: mult,
    accentColor: '#f59e0b',
    secondaryColor: '#a855f7',
    fogColor: '#120a1f',
    groundColor: '#1d1033',
    particleType: 'void_wisps',
    ambientLightColor: '#c084fc',
    directionalLightColor: '#fcd34d',
    sparklePrimary: '#f59e0b',
    sparkleSecondary: '#a855f7',
    mapBgGradient: 'from-indigo-950/95 via-slate-950/95 to-amber-950/90',
    mapBorderClass: 'border-amber-400/40',
    boss: {
      id: baseBoss.id,
      name: `Soberano do Abismo (Ato ${safeAct})`,
      title: `Chefe Infinito • Ato ${safeAct}`,
      modelPath: resolveRenderableEnemyModelPath(
        baseBoss.modelFile,
        baseBoss.fallbackModel
      ),
      scale: Math.min(1.35, 1.18 + extraActs * 0.04),
      tintColor: '#f59e0b',
      maxHp: Math.round(baseBoss.maxHp * bossScaleMult),
      atk: Math.round(baseBoss.atk * bossScaleMult),
      mag: Math.round(baseBoss.mag * bossScaleMult),
      def: Math.round(baseBoss.def * Math.pow(bossScaleMult, 0.75)),
      res: Math.round(baseBoss.res * Math.pow(bossScaleMult, 0.75)),
      spd: baseBoss.spd + Math.min(6, extraActs),
      xpReward: Math.round(baseBoss.baseXp * bossScaleMult),
      goldReward: Math.round(baseBoss.goldReward * bossScaleMult),
      chargeAttackName: 'Juízo das Profundezas',
    },
    isInfiniteMode: true,
  };
}

export const RELICS_CATALOG: RelicDTO[] = [
  {
    id: 'amuleto_rubi',
    name: 'Amuleto de Rubi',
    description: '+12% HP Máximo para todos os heróis da equipe.',
    rarity: 'common',
    icon: 'heart',
    effect: { maxHpBonusPct: 0.12 },
  },
  {
    id: 'anel_runico',
    name: 'Anel Rúnico',
    description: '+1 de Mana inicial extra no começo de cada combate.',
    rarity: 'common',
    icon: 'sparkles',
    effect: { startManaBonus: 1 },
  },
  {
    id: 'lamina_serrilhada',
    name: 'Lâmina Serrilhada',
    description: '+8% de chance de Crítico para todos os heróis.',
    rarity: 'rare',
    icon: 'sword',
    effect: { critBonus: 0.08 },
  },
  {
    id: 'capa_espinhos',
    name: 'Capa de Espinhos',
    description: 'Reflete 15% de todo dano recebido de volta ao atacante.',
    rarity: 'rare',
    icon: 'shield',
    effect: { thornsReflectPct: 0.15 },
  },
  {
    id: 'amuleto_musgo',
    name: 'Amuleto de Musgo Vivo',
    description: '+10% de cura adicional de HP após cada combate vencido.',
    rarity: 'common',
    icon: 'leaf',
    effect: { postCombatHealPct: 0.1 },
  },
  {
    id: 'presa_obsidiana',
    name: 'Presa de Obsidiana',
    description: '+4 ATK e +4% de chance de Crítico para todos os heróis.',
    rarity: 'common',
    icon: 'sword',
    effect: { atkBonus: 4, critBonus: 0.04 },
  },
  {
    id: 'prisma_lunar',
    name: 'Prisma Lunar',
    description: '+5 MAG e +3 RES para todos os heróis da party.',
    rarity: 'common',
    icon: 'sparkles',
    effect: { magBonus: 5, resBonus: 3 },
  },
  {
    id: 'broche_guardiao',
    name: 'Broche do Guardião',
    description: 'Toda a party inicia combates com Escudo igual a 15% do HP Máx.',
    rarity: 'rare',
    icon: 'shield',
    effect: { startShieldPct: 0.15, defBonus: 3 },
  },
  {
    id: 'bolsa_mercador_dourado',
    name: 'Selo do Mercador Dourado',
    description: '+25% de Ouro ganho em todos os combates.',
    rarity: 'common',
    icon: 'coins',
    effect: { goldBonusPct: 0.25 },
  },
  {
    id: 'tomo_experiencia',
    name: 'Tomo dos Anciões',
    description: '+20% de XP ganho ao abater inimigos.',
    rarity: 'rare',
    icon: 'book',
    effect: { xpBonusPct: 0.2 },
  },
  {
    id: 'coracao_floresta',
    name: 'Coração da Floresta',
    description: '+18 HP Máx e +4 DEF/RES para todos os heróis.',
    rarity: 'boss',
    icon: 'heart',
    effect: { maxHpBonus: 18, defBonus: 4, resBonus: 4 },
  },
  {
    id: 'coroa_espectro',
    name: 'Coroa do Espectro',
    description: '+8 MAG, +6 ATK e +2 SPD para toda a equipe.',
    rarity: 'boss',
    icon: 'crown',
    effect: { atkBonus: 6, magBonus: 8, spdBonus: 2 },
  },
  {
    id: 'nucleo_runico',
    name: 'Núcleo Rúnico Carmesim',
    description: '+8% CRIT, +6 ATK/MAG e Escudo inicial de 20% HP Máx.',
    rarity: 'boss',
    icon: 'flame',
    effect: { atkBonus: 6, magBonus: 6, critBonus: 0.08, startShieldPct: 0.2 },
  },
];

export function pickRandomRelic(
  ownedRelicIds: string[],
  preferBoss = false
): RelicDTO | null {
  const unowned = RELICS_CATALOG.filter((r) => !ownedRelicIds.includes(r.id));
  if (unowned.length === 0) return null;

  const pool = preferBoss
    ? unowned.filter((r) => r.rarity === 'boss' || r.rarity === 'rare')
    : unowned.filter((r) => r.rarity !== 'boss');
  const finalPool = pool.length > 0 ? pool : unowned;
  return finalPool[Math.floor(Math.random() * finalPool.length)];
}
