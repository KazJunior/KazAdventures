import type { RelicDTO } from '../types/index.js';

export interface AreaBossConfig {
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
  name: string;
  subtitle: string;
  statMultiplier: number;
  // Visual palette for Map UI & 3D Arena atmosphere
  accentColor: string;
  secondaryColor: string;
  fogColor: string;
  ambientLightColor: string;
  directionalLightColor: string;
  sparklePrimary: string;
  sparkleSecondary: string;
  mapBgGradient: string;
  mapBorderClass: string;
  boss: AreaBossConfig;
  isInfiniteMode: boolean;
}

export const BASE_AREAS: AreaThemeConfig[] = [
  {
    act: 1,
    id: 'floresta_sombria',
    name: 'Floresta Sombria',
    subtitle: 'Clareiras ancestrais envoltas em névoa esmeralda',
    statMultiplier: 1.0,
    accentColor: '#34d399',
    secondaryColor: '#d9f99d',
    fogColor: '#0d1e1b',
    ambientLightColor: '#93c5fd',
    directionalLightColor: '#fff1d0',
    sparklePrimary: '#6ee7b7',
    sparkleSecondary: '#fcd34d',
    mapBgGradient: 'from-emerald-950/95 via-slate-950/95 to-stone-950/95',
    mapBorderClass: 'border-emerald-400/30',
    boss: {
      name: 'Guardião Ancião',
      title: 'Chefe da Floresta (Ato 1)',
      modelPath: '/models/boss_guardiao.glb',
      scale: 1.0,
      maxHp: 450,
      atk: 44,
      mag: 46,
      def: 24,
      res: 24,
      spd: 12,
      xpReward: 140,
      goldReward: 160,
      chargeAttackName: 'Fúria da Floresta',
    },
    isInfiniteMode: false,
  },
  {
    act: 2,
    id: 'pantano_cinzas',
    name: 'Pântano das Cinzas',
    subtitle: 'Águas turvas, esporos arcanos e espectros famintos',
    statMultiplier: 1.35,
    accentColor: '#2dd4bf',
    secondaryColor: '#c084fc',
    fogColor: '#150f24',
    ambientLightColor: '#a855f7',
    directionalLightColor: '#99f6e4',
    sparklePrimary: '#c084fc',
    sparkleSecondary: '#2dd4bf',
    mapBgGradient: 'from-purple-950/95 via-slate-950/95 to-teal-950/95',
    mapBorderClass: 'border-purple-400/35',
    boss: {
      name: 'Espectro do Pântano',
      title: 'Chefe do Pântano (Ato 2)',
      modelPath: '/models/boss_guardiao.glb',
      scale: 1.1,
      tintColor: '#a855f7',
      maxHp: 620,
      atk: 56,
      mag: 62,
      def: 30,
      res: 34,
      spd: 14,
      xpReward: 210,
      goldReward: 230,
      chargeAttackName: 'Maré Venenosa',
    },
    isInfiniteMode: false,
  },
  {
    act: 3,
    id: 'cidadela_sombria',
    name: 'Cidadela Sombria',
    subtitle: 'Fortaleza de obsidiana regida por runas carmesim',
    statMultiplier: 1.75,
    accentColor: '#f43f5e',
    secondaryColor: '#fbbf24',
    fogColor: '#1b0b12',
    ambientLightColor: '#fda4af',
    directionalLightColor: '#fde68a',
    sparklePrimary: '#fb7185',
    sparkleSecondary: '#fbbf24',
    mapBgGradient: 'from-rose-950/95 via-zinc-950/95 to-stone-950/95',
    mapBorderClass: 'border-rose-400/35',
    boss: {
      name: 'Lorde Rúnico',
      title: 'Chefe da Cidadela (Ato 3)',
      modelPath: '/models/boss_guardiao.glb',
      scale: 1.18,
      tintColor: '#ef4444',
      maxHp: 820,
      atk: 72,
      mag: 76,
      def: 38,
      res: 38,
      spd: 15,
      xpReward: 300,
      goldReward: 320,
      chargeAttackName: 'Cataclismo Carmesim',
    },
    isInfiniteMode: false,
  },
];

/**
 * Returns the full Area configuration for any Act >= 1.
 * Acts 4+ automatically enter Infinite Mode ("Terras Profundas - Ato X")
 * scaling base enemy multiplier by +0.35x per area!
 */
export function getAreaConfig(act: number): AreaThemeConfig {
  const safeAct = Math.max(1, Math.floor(act));
  if (safeAct <= BASE_AREAS.length) {
    return BASE_AREAS[safeAct - 1];
  }

  const extraActs = safeAct - 3;
  const mult = +(1.75 + extraActs * 0.35).toFixed(2);
  const bossScaleMult = mult / 1.75;

  return {
    act: safeAct,
    id: `terras_profundas_${safeAct}`,
    name: `Terras Profundas - Ato ${safeAct}`,
    subtitle: `Abismo infinito de poder crescente (${mult}x)`,
    statMultiplier: mult,
    accentColor: '#f59e0b',
    secondaryColor: '#a855f7',
    fogColor: '#120a1f',
    ambientLightColor: '#c084fc',
    directionalLightColor: '#fcd34d',
    sparklePrimary: '#f59e0b',
    sparkleSecondary: '#a855f7',
    mapBgGradient: 'from-indigo-950/95 via-slate-950/95 to-amber-950/90',
    mapBorderClass: 'border-amber-400/40',
    boss: {
      name: `Soberano do Abismo (Ato ${safeAct})`,
      title: `Chefe Infinito • Ato ${safeAct}`,
      modelPath: '/models/boss_guardiao.glb',
      scale: Math.min(1.35, 1.18 + extraActs * 0.04),
      tintColor: '#f59e0b',
      maxHp: Math.round(820 * bossScaleMult),
      atk: Math.round(72 * bossScaleMult),
      mag: Math.round(76 * bossScaleMult),
      def: Math.round(38 * Math.pow(bossScaleMult, 0.75)),
      res: Math.round(38 * Math.pow(bossScaleMult, 0.75)),
      spd: 15 + Math.min(6, extraActs),
      xpReward: Math.round(300 * bossScaleMult),
      goldReward: Math.round(320 * bossScaleMult),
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
