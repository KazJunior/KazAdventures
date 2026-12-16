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

export const MAX_ARTIFACTS_PER_PLAYER = 1;

export const RELICS_CATALOG: RelicDTO[] = [
  {
    id: 'amuleto_rubi',
    name: 'Amuleto de Rubi',
    description: 'Seus heróis ganham +6% HP Máximo.',
    rarity: 'common',
    icon: 'heart',
    effect: { maxHpBonusPct: 0.06 },
  },
  {
    id: 'anel_runico',
    name: 'Anel Rúnico',
    description: 'Seus heróis ganham +1 Mana Máxima.',
    rarity: 'common',
    icon: 'sparkles',
    effect: { maxManaBonus: 1 },
  },
  {
    id: 'lamina_serrilhada',
    name: 'Lâmina Serrilhada',
    description: 'Seus heróis ganham +4% de chance de Crítico.',
    rarity: 'rare',
    icon: 'sword',
    effect: { critBonus: 0.04 },
  },
  {
    id: 'capa_espinhos',
    name: 'Capa de Espinhos',
    description:
      'Seus heróis ganham +1 DEF e refletem 10% do dano recebido ao atacante.',
    rarity: 'rare',
    icon: 'shield',
    effect: { defBonus: 1, thornsReflectPct: 0.1 },
  },
  {
    id: 'amuleto_musgo',
    name: 'Amuleto de Musgo Vivo',
    description:
      'Seus heróis ganham +10% de cura adicional de HP após cada combate vencido.',
    rarity: 'common',
    icon: 'leaf',
    effect: { postCombatHealPct: 0.1 },
  },
  {
    id: 'presa_obsidiana',
    name: 'Presa de Obsidiana',
    description: 'Seus heróis ganham +2 ATK e +3% de chance de Crítico.',
    rarity: 'common',
    icon: 'sword',
    effect: { atkBonus: 2, critBonus: 0.03 },
  },
  {
    id: 'prisma_lunar',
    name: 'Prisma Lunar',
    description: 'Seus heróis ganham +2 MAG e +2 RES.',
    rarity: 'common',
    icon: 'sparkles',
    effect: { magBonus: 2, resBonus: 2 },
  },
  {
    id: 'broche_guardiao',
    name: 'Broche do Guardião',
    description:
      'Seus heróis ganham +2 DEF e iniciam cada combate com 10 de Escudo no 1º turno.',
    rarity: 'rare',
    icon: 'shield',
    effect: { defBonus: 2, startShieldFlat: 10 },
  },
  {
    id: 'bolsa_mercador_dourado',
    name: 'Selo do Mercador Dourado',
    description: 'Você ganha +15% de Ouro individual ao vencer combates.',
    rarity: 'common',
    icon: 'coins',
    effect: { goldBonusPct: 0.15 },
  },
  {
    id: 'tomo_experiencia',
    name: 'Tomo dos Anciões',
    description: 'Seus heróis ganham +12% de XP adicional ao abater inimigos.',
    rarity: 'rare',
    icon: 'book',
    effect: { xpBonusPct: 0.12 },
  },
  {
    id: 'coracao_floresta',
    name: 'Coração da Floresta',
    description: 'Seus heróis ganham +12 HP Máximo, +1 DEF e +1 RES.',
    rarity: 'boss',
    icon: 'heart',
    effect: { maxHpBonus: 12, defBonus: 1, resBonus: 1 },
  },
  {
    id: 'coroa_espectro',
    name: 'Coroa do Espectro',
    description: 'Seus heróis ganham +2 ATK, +3 MAG e +1 SPD.',
    rarity: 'boss',
    icon: 'crown',
    effect: { atkBonus: 2, magBonus: 3, spdBonus: 1 },
  },
  {
    id: 'nucleo_runico',
    name: 'Núcleo Rúnico Carmesim',
    description:
      'Seus heróis ganham +3 ATK, +3 MAG, +3% CRIT e 12 de Escudo no 1º turno.',
    rarity: 'boss',
    icon: 'flame',
    effect: { atkBonus: 3, magBonus: 3, critBonus: 0.03, startShieldFlat: 12 },
  },
];

export interface ActiveArtifactBonuses {
  atk: number;
  mag: number;
  def: number;
  res: number;
  spd: number;
  crit: number;
  maxHp: number;
  maxHpPct: number;
  maxMana: number;
  startMana: number;
  startShieldFlat: number;
  startShieldPct: number;
  thornsReflectPct: number;
  postCombatHealPct: number;
  goldBonusPct: number;
  xpBonusPct: number;
}

const ZERO_ARTIFACT_BONUSES: ActiveArtifactBonuses = {
  atk: 0,
  mag: 0,
  def: 0,
  res: 0,
  spd: 0,
  crit: 0,
  maxHp: 0,
  maxHpPct: 0,
  maxMana: 0,
  startMana: 0,
  startShieldFlat: 0,
  startShieldPct: 0,
  thornsReflectPct: 0,
  postCombatHealPct: 0,
  goldBonusPct: 0,
  xpBonusPct: 0,
};

/**
 * Resolves the single active artifact for a player (enforcing MAX_ARTIFACTS_PER_PLAYER = 1
 * and upgrading any legacy saved RelicDTO snapshot to its canonical rebalanced catalog stats).
 */
export function getActiveArtifactFromList(
  relics?: RelicDTO[] | null
): RelicDTO | null {
  if (!Array.isArray(relics) || relics.length === 0) return null;
  const first = relics[0];
  if (!first || !first.id) return null;
  const canonical = RELICS_CATALOG.find((r) => r.id === first.id);
  return canonical ?? first;
}

/**
 * Deterministically extracts stat & utility bonuses from at most 1 active artifact.
 */
export function getArtifactStatBonuses(
  artifactOrList?: RelicDTO | RelicDTO[] | null
): ActiveArtifactBonuses {
  const artifact = Array.isArray(artifactOrList)
    ? getActiveArtifactFromList(artifactOrList)
    : artifactOrList
    ? RELICS_CATALOG.find((r) => r.id === artifactOrList.id) ?? artifactOrList
    : null;
  if (!artifact?.effect) return { ...ZERO_ARTIFACT_BONUSES };
  const e = artifact.effect;
  return {
    atk: e.atkBonus ?? 0,
    mag: e.magBonus ?? 0,
    def: e.defBonus ?? 0,
    res: e.resBonus ?? 0,
    spd: e.spdBonus ?? 0,
    crit: e.critBonus ?? 0,
    maxHp: e.maxHpBonus ?? 0,
    maxHpPct: e.maxHpBonusPct ?? 0,
    maxMana: e.maxManaBonus ?? e.startManaBonus ?? 0,
    startMana: e.startManaBonus ?? 0,
    startShieldFlat: e.startShieldFlat ?? 0,
    startShieldPct: e.startShieldPct ?? 0,
    thornsReflectPct: e.thornsReflectPct ?? 0,
    postCombatHealPct: e.postCombatHealPct ?? 0,
    goldBonusPct: e.goldBonusPct ?? 0,
    xpBonusPct: e.xpBonusPct ?? 0,
  };
}

/**
 * Formats concise human-readable bonus chips for tooltips and replacement modals.
 */
export function formatArtifactBonusesSummary(artifact: RelicDTO): string[] {
  const b = getArtifactStatBonuses(artifact);
  const pills: string[] = [];
  if (b.maxHp) pills.push(`+${b.maxHp} HP Máx`);
  if (b.maxHpPct) pills.push(`+${Math.round(b.maxHpPct * 100)}% HP Máx`);
  if (b.maxMana) pills.push(`+${b.maxMana} Mana Máx`);
  if (b.atk) pills.push(`+${b.atk} ATK`);
  if (b.mag) pills.push(`+${b.mag} MAG`);
  if (b.def) pills.push(`+${b.def} DEF`);
  if (b.res) pills.push(`+${b.res} RES`);
  if (b.spd) pills.push(`+${b.spd} SPD`);
  if (b.crit) pills.push(`+${Math.round(b.crit * 100)}% CRIT`);
  if (b.startShieldFlat) pills.push(`${b.startShieldFlat} Escudo (1º turno)`);
  if (b.startShieldPct)
    pills.push(`${Math.round(b.startShieldPct * 100)}% Escudo (1º turno)`);
  if (b.thornsReflectPct)
    pills.push(`Reflete ${Math.round(b.thornsReflectPct * 100)}% dano`);
  if (b.postCombatHealPct)
    pills.push(`+${Math.round(b.postCombatHealPct * 100)}% cura pós-combate`);
  if (b.goldBonusPct)
    pills.push(`+${Math.round(b.goldBonusPct * 100)}% Ouro individual`);
  if (b.xpBonusPct) pills.push(`+${Math.round(b.xpBonusPct * 100)}% XP`);
  return pills;
}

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
