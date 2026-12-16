import type {
  BiomeDefinition,
  BiomeId,
  CampaignRoute,
} from '../types/campaign.js';

export const BIOME_IDS: BiomeId[] = [
  'floresta',
  'cavernas',
  'deserto',
  'abismo',
  'vulcao',
];

export const CAMPAIGN_PROGRESSION_TREE: Record<
  BiomeId,
  {
    act: 1 | 2 | 3;
    nextBiomes: BiomeId[];
    requiresChoice: boolean;
    isFinalAct: boolean;
    routeOnCompletion?: CampaignRoute;
  }
> = {
  floresta: {
    act: 1,
    nextBiomes: ['cavernas', 'deserto'],
    requiresChoice: true,
    isFinalAct: false,
  },
  cavernas: {
    act: 2,
    nextBiomes: ['abismo'],
    requiresChoice: false,
    isFinalAct: false,
  },
  deserto: {
    act: 2,
    nextBiomes: ['vulcao'],
    requiresChoice: false,
    isFinalAct: false,
  },
  abismo: {
    act: 3,
    nextBiomes: [],
    requiresChoice: false,
    isFinalAct: true,
    routeOnCompletion: 'cavernas_abismo',
  },
  vulcao: {
    act: 3,
    nextBiomes: [],
    requiresChoice: false,
    isFinalAct: true,
    routeOnCompletion: 'deserto_vulcao',
  },
};

export const BIOMES: Record<BiomeId, BiomeDefinition> = {
  floresta: {
    id: 'floresta',
    act: 1,
    name: 'Floresta Ancestral',
    subtitle: 'Clareiras antigas onde raízes vivas, matilhas e esporos guardam o selo inicial',
    tacticalHint:
      'Inimigos equilibrados com Veneno, Sangramento e sinergia de matilha. Neutralize Lobos e Xamãs rapidamente.',
    ambientColor: '#93c5fd',
    fogColor: '#0d1e1b',
    groundColor: '#162f1e',
    particleType: 'fireflies',
    accentColor: '#34d399',
    secondaryColor: '#d9f99d',
    directionalLightColor: '#fff1d0',
    mapBgGradient: 'from-emerald-950/95 via-slate-950/95 to-stone-950/95',
    mapBorderClass: 'border-emerald-400/35',
    commonEncounterPools: {
      easy: [
        ['rato_clareira', 'pedrinha_runica'],
        ['rato_clareira', 'fada_ilusoria'],
        ['lobo_musgoso', 'rato_clareira'],
        ['brotinho_carnivoro', 'fada_ilusoria'],
        ['lobo_musgoso', 'brotinho_carnivoro'],
      ],
      hard: [
        ['lobo_musgoso', 'lobo_musgoso', 'fada_ilusoria'],
        ['pedrinha_runica', 'brotinho_carnivoro', 'fada_ilusoria'],
        ['lobo_musgoso', 'pedrinha_runica', 'rato_clareira'],
        ['brotinho_carnivoro', 'brotinho_carnivoro', 'pedrinha_runica'],
        ['lobo_musgoso', 'lobo_musgoso', 'brotinho_carnivoro'],
      ],
    },
    eliteEscortPool: [
      'rato_clareira',
      'lobo_musgoso',
      'fada_ilusoria',
      'brotinho_carnivoro',
      'pedrinha_runica',
    ],
    tankEscortIds: ['pedrinha_runica'],
    miniBossIds: ['urso_espinhos', 'xama_goblin'],
    bossId: 'guardiao_anciao',
    nextBiomes: ['cavernas', 'deserto'],
  },

  cavernas: {
    id: 'cavernas',
    act: 2,
    routeBranch: 'cavernas_abismo',
    name: 'Cavernas Cristalinas',
    subtitle: 'Grutas subterrâneas repletas de geodos cortantes, teias e fungos tóxicos',
    tacticalHint:
      'Alta DEF física, Cegueira, Veneno ao morrer e inimigos que escavam. Dano mágico e quebra de escudo brilham aqui.',
    ambientColor: '#67e8f9',
    fogColor: '#0c1626',
    groundColor: '#162033',
    particleType: 'crystal_spores',
    accentColor: '#22d3ee',
    secondaryColor: '#a78bfa',
    directionalLightColor: '#cffafe',
    mapBgGradient: 'from-cyan-950/95 via-slate-950/95 to-indigo-950/95',
    mapBorderClass: 'border-cyan-400/35',
    commonEncounterPools: {
      easy: [
        ['morcego_sonico', 'aranha_cristal'],
        ['golem_estalactite', 'morcego_sonico'],
        ['fungo_esporifero', 'aranha_cristal'],
        ['topeira_blindada', 'morcego_sonico'],
      ],
      hard: [
        ['golem_estalactite', 'aranha_cristal', 'fungo_esporifero'],
        ['topeira_blindada', 'morcego_sonico', 'aranha_cristal'],
        ['golem_estalactite', 'topeira_blindada', 'morcego_sonico'],
        ['fungo_esporifero', 'fungo_esporifero', 'golem_estalactite'],
        ['aranha_cristal', 'topeira_blindada', 'fungo_esporifero'],
      ],
    },
    eliteEscortPool: [
      'aranha_cristal',
      'morcego_sonico',
      'fungo_esporifero',
      'topeira_blindada',
      'golem_estalactite',
    ],
    tankEscortIds: ['golem_estalactite', 'topeira_blindada'],
    miniBossIds: ['rainha_aracnidea', 'colosso_obsidiana'],
    bossId: 'wyrm_profundezas',
    nextBiomes: ['abismo'],
  },

  deserto: {
    id: 'deserto',
    act: 2,
    routeBranch: 'deserto_vulcao',
    name: 'Deserto Solar',
    subtitle: 'Dunas escaldantes, ruínas amaldiçoadas e miragens sob o sol implacável',
    tacticalHint:
      'Inimigos velozes com alta RES mágica, dreno de Mana, Cura Reduzida e Queimadura. Ataques físicos e gestão de Mana são vitais.',
    ambientColor: '#fde68a',
    fogColor: '#291a0d',
    groundColor: '#452c13',
    particleType: 'sandstorm',
    accentColor: '#f59e0b',
    secondaryColor: '#fb923c',
    directionalLightColor: '#fef3c7',
    mapBgGradient: 'from-amber-950/95 via-stone-950/95 to-orange-950/95',
    mapBorderClass: 'border-amber-400/40',
    commonEncounterPools: {
      easy: [
        ['escorpiao_areia', 'hiena_saqueadora'],
        ['mumia_errante', 'vibora_solar'],
        ['elemental_duna', 'escorpiao_areia'],
        ['hiena_saqueadora', 'vibora_solar'],
      ],
      hard: [
        ['escorpiao_areia', 'mumia_errante', 'vibora_solar'],
        ['hiena_saqueadora', 'elemental_duna', 'escorpiao_areia'],
        ['mumia_errante', 'elemental_duna', 'vibora_solar'],
        ['hiena_saqueadora', 'hiena_saqueadora', 'mumia_errante'],
        ['escorpiao_areia', 'elemental_duna', 'vibora_solar'],
      ],
    },
    eliteEscortPool: [
      'escorpiao_areia',
      'hiena_saqueadora',
      'mumia_errante',
      'elemental_duna',
      'vibora_solar',
    ],
    tankEscortIds: ['mumia_errante'],
    miniBossIds: ['guardiao_arenito', 'farao_amaldicoado'],
    bossId: 'esfinge_sol',
    nextBiomes: ['vulcao'],
  },

  abismo: {
    id: 'abismo',
    act: 3,
    routeBranch: 'cavernas_abismo',
    name: 'Abismo do Vazio',
    subtitle: 'Fenda dimensional onde a realidade colapsa sob sussurros arcanos e sombras',
    tacticalHint:
      'Remoção de buffs, roubo de Mana, aumento de CD e Deterioração severa. Prepare purificação e controle de burst contra Malakor.',
    ambientColor: '#c084fc',
    fogColor: '#120821',
    groundColor: '#1d1033',
    particleType: 'void_wisps',
    accentColor: '#a855f7',
    secondaryColor: '#e879f9',
    directionalLightColor: '#ddd6fe',
    mapBgGradient: 'from-purple-950/95 via-slate-950/95 to-fuchsia-950/95',
    mapBorderClass: 'border-purple-400/45',
    commonEncounterPools: {
      easy: [
        ['olho_abissal', 'sombra_rastejante'],
        ['cavaleiro_vazio', 'olho_abissal'],
        ['sanguessuga_eterea', 'sombra_rastejante'],
        ['devorador_mentes', 'olho_abissal'],
      ],
      hard: [
        ['cavaleiro_vazio', 'olho_abissal', 'devorador_mentes'],
        ['sombra_rastejante', 'sanguessuga_eterea', 'olho_abissal'],
        ['cavaleiro_vazio', 'sanguessuga_eterea', 'sombra_rastejante'],
        ['devorador_mentes', 'olho_abissal', 'sanguessuga_eterea'],
        ['cavaleiro_vazio', 'devorador_mentes', 'sombra_rastejante'],
      ],
    },
    eliteEscortPool: [
      'olho_abissal',
      'sombra_rastejante',
      'sanguessuga_eterea',
      'devorador_mentes',
      'cavaleiro_vazio',
    ],
    tankEscortIds: ['cavaleiro_vazio'],
    miniBossIds: ['arauto_vazio', 'hidra_sombras'],
    bossId: 'malakor_abismo',
    nextBiomes: [],
    routeOnCompletion: 'cavernas_abismo',
  },

  vulcao: {
    id: 'vulcao',
    act: 3,
    routeBranch: 'deserto_vulcao',
    name: 'Vulcão de Magma',
    subtitle: 'Caldeira incandescente de basalto fundido, cinzas explosivas e fogo primordial',
    tacticalHint:
      'Queimaduras acumuláveis, explosões ao cair <25% HP e ataques AoE brutais. Acumule dano explosivo para conter a Supernova de Ignis.',
    ambientColor: '#fda4af',
    fogColor: '#210a08',
    groundColor: '#36130e',
    particleType: 'volcanic_embers',
    accentColor: '#f97316',
    secondaryColor: '#ef4444',
    directionalLightColor: '#fed7aa',
    mapBgGradient: 'from-red-950/95 via-stone-950/95 to-orange-950/95',
    mapBorderClass: 'border-orange-500/45',
    commonEncounterPools: {
      easy: [
        ['salamandra_magma', 'diabrete_cinzas'],
        ['golem_basalto', 'diabrete_cinzas'],
        ['elemental_lava', 'falcao_brasa'],
        ['salamandra_magma', 'falcao_brasa'],
      ],
      hard: [
        ['golem_basalto', 'salamandra_magma', 'diabrete_cinzas'],
        ['elemental_lava', 'falcao_brasa', 'diabrete_cinzas'],
        ['golem_basalto', 'elemental_lava', 'falcao_brasa'],
        ['salamandra_magma', 'elemental_lava', 'diabrete_cinzas'],
        ['golem_basalto', 'salamandra_magma', 'falcao_brasa'],
      ],
    },
    eliteEscortPool: [
      'salamandra_magma',
      'diabrete_cinzas',
      'falcao_brasa',
      'elemental_lava',
      'golem_basalto',
    ],
    tankEscortIds: ['golem_basalto'],
    miniBossIds: ['forjador_infernal', 'wyvern_cinzas'],
    bossId: 'ignis_vulcao',
    nextBiomes: [],
    routeOnCompletion: 'deserto_vulcao',
  },
};

export function isValidBiomeId(value: unknown): value is BiomeId {
  return (
    value === 'floresta' ||
    value === 'cavernas' ||
    value === 'deserto' ||
    value === 'abismo' ||
    value === 'vulcao'
  );
}

/**
 * Resolves any saved biome string / areaId / Act number into a canonical BiomeId.
 * Keeps full backward compatibility with legacy NeonDB runs ('Floresta Sombria', 'Pântano das Cinzas', 'Cidadela Sombria').
 */
export function resolveBiomeId(
  biomeOrAreaId?: string | null,
  act = 1
): BiomeId {
  if (isValidBiomeId(biomeOrAreaId)) return biomeOrAreaId;
  const raw = (biomeOrAreaId ?? '').toLowerCase().trim();
  if (raw.includes('caverna')) return 'cavernas';
  if (raw.includes('deserto') || raw.includes('solar')) return 'deserto';
  if (raw.includes('abismo') || raw.includes('vazio')) return 'abismo';
  if (raw.includes('vulc') || raw.includes('magma')) return 'vulcao';
  if (raw.includes('floresta')) return 'floresta';
  // Legacy Act fallback
  if (act === 2) return 'cavernas';
  if (act >= 3) return 'abismo';
  return 'floresta';
}

export function getBiomeConfig(
  biomeOrAreaId?: string | null,
  act = 1
): BiomeDefinition {
  return BIOMES[resolveBiomeId(biomeOrAreaId, act)];
}

export function getNextBiomeChoices(currentBiomeId: BiomeId): BiomeId[] {
  return [...BIOMES[currentBiomeId].nextBiomes];
}

export function getMandatoryNextBiome(currentBiomeId: BiomeId): BiomeId | null {
  const next = BIOMES[currentBiomeId].nextBiomes;
  return next.length === 1 ? next[0] : null;
}

export function requiresBiomeBranchChoice(currentBiomeId: BiomeId): boolean {
  return BIOMES[currentBiomeId].nextBiomes.length > 1;
}

export function isCampaignFinalBiome(currentBiomeId: BiomeId): boolean {
  return BIOMES[currentBiomeId].nextBiomes.length === 0;
}

export function getCampaignRouteForBiome(
  biomeId: BiomeId
): CampaignRoute | null {
  return BIOMES[biomeId].routeOnCompletion ?? BIOMES[biomeId].routeBranch ?? null;
}

export function getCampaignRouteLabel(route: CampaignRoute): string {
  return route === 'cavernas_abismo'
    ? 'Rota das Profundezas (Floresta → Cavernas → Abismo)'
    : 'Rota do Fogo Solar (Floresta → Deserto → Vulcão)';
}

