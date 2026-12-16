export type BiomeId = 'floresta' | 'cavernas' | 'deserto' | 'abismo' | 'vulcao';

export type CampaignRoute = 'cavernas_abismo' | 'deserto_vulcao';

export type BiomeParticleType =
  | 'fireflies'
  | 'crystal_spores'
  | 'sandstorm'
  | 'void_wisps'
  | 'volcanic_embers';

export interface BiomeEncounterPool {
  easy: string[][];
  hard: string[][];
}

export interface BiomeVisualMetadata {
  name: string;
  subtitle: string;
  tacticalHint: string;
  ambientColor: string;
  fogColor: string;
  groundColor: string;
  particleType: BiomeParticleType;
  accentColor: string;
  secondaryColor: string;
  directionalLightColor: string;
  mapBgGradient: string;
  mapBorderClass: string;
}

export interface BiomeDefinition extends BiomeVisualMetadata {
  id: BiomeId;
  act: 1 | 2 | 3;
  routeBranch?: CampaignRoute;
  /** Pools de encontros comuns (fáceis nas fileiras iniciais e árduos a partir da fileira 5) */
  commonEncounterPools: BiomeEncounterPool;
  /** Pool de monstros comuns do bioma elegíveis como escolta em fases Elite (2 a 4 escoltas + 1 mini-chefe) */
  eliteEscortPool: string[];
  /** IDs de monstros comuns de perfil tanque para limitar repetição em fases Elite */
  tankEscortIds?: string[];
  /** Exatamente 2 mini-chefes exclusivos sorteados nos nós de Elite do bioma */
  miniBossIds: [string, string];
  /** ID fixo do chefe final do bioma */
  bossId: string;
  /** Próximos biomas possíveis após derrotar o chefe:
   * - Ato 1: ['cavernas', 'deserto'] (escolha/votação)
   * - Ato 2A: ['abismo'] (obrigatório)
   * - Ato 2B: ['vulcao'] (obrigatório)
   * - Ato 3A / 3B: [] (vitória final da campanha)
   */
  nextBiomes: BiomeId[];
  /** Rota concluída ao vencer o chefe final deste bioma (apenas Ato 3) */
  routeOnCompletion?: CampaignRoute;
}

export interface TelegraphedAttack {
  skillName: string;
  skillId?: string;
  targetId?: string;
  turnsRemaining: number;
  interruptDamageThreshold?: number;
  accumulatedDamage: number;
  /** Fração de redução do dano ao atingir o limite de interrupção (ex: 0.4 = -40% dano) */
  reducedDamagePct?: number;
  warningText?: string;
}

export interface BossPhase2Event {
  type: 'boss_phase_2';
  bossId: string;
  bossName: string;
  title: string;
  subtitle: string;
  accentColor: string;
  triggeredAt: number;
}

