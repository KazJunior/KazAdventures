export type RunStatus = 'active' | 'victory' | 'defeat';

export type HeroClassName =
  | 'Cavaleiro'
  | 'Curandeiro'
  | 'Arqueira'
  | 'Mago';

export type BiomeName =
  | 'Floresta'
  | 'Floresta Sombria'
  | 'Pântano das Cinzas'
  | 'Ruínas Antigas'
  | 'Cidadela Sombria'
  | string;

export type MapNodeType =
  | 'start'
  | 'combat'
  | 'elite'
  | 'event'
  | 'shop'
  | 'campfire'
  | 'boss';

export type MapNodeDifficulty = 'easy' | 'hard' | 'elite' | 'boss';

export type MapDecorationKind = 'tree' | 'mountain';

export interface MapDecoration {
  id: string;
  kind: MapDecorationKind;
  x: number; // 0..100 horizontal normalized parchment coordinate
  y: number; // 0..100 vertical normalized parchment coordinate (0=south/start, 100=north/boss)
  scale: number;
  rotation: number; // radians
}

export interface MapNode {
  id: string;
  row: number; // 0 (bottom start) to 12 (top boss); legacy runs may use 0..7
  col: number; // index within row
  x: number; // 0..100 percentage horizontal coordinate
  type: MapNodeType;
  difficulty?: MapNodeDifficulty;
  connections: string[]; // outgoing node IDs in row + 1
  label?: string;
}

export interface MapState {
  act: number;
  seed: number;
  areaId: string;
  areaName: string;
  totalRows?: number; // 13 for expanded maps (rows 0..12), inferred for legacy runs
  nodes: MapNode[];
  decorations?: MapDecoration[];
  currentNodeId: string;
  visitedNodeIds: string[];
  completedNodeIds: string[];
}

export interface NextCombatModifiers {
  combatModifier?:
    | 'emboscada'
    | 'inimigos_enfraquecidos'
    | 'combate_elite'
    | 'bencao_escudo'
    | null;
  startCurse?: 'veneno' | 'hex' | null;
  partyDamageBonusPct?: number; // e.g., 0.2 from Campfire Train (+20% ATK/MAG next combat)
  partyStartShieldPct?: number; // e.g., 0.25 from Campfire Meditate
  enemiesWeakenedPct?: number; // e.g., 0.15
  sourceNote?: string;
}

export interface RelicDTO {
  id: string;
  name: string;
  description: string;
  rarity: 'common' | 'rare' | 'boss';
  icon: string;
  effect: {
    atkBonus?: number;
    magBonus?: number;
    defBonus?: number;
    resBonus?: number;
    spdBonus?: number;
    critBonus?: number;
    maxHpBonus?: number;
    maxHpBonusPct?: number;
    startManaBonus?: number;
    thornsReflectPct?: number;
    startShieldPct?: number;
    postCombatHealPct?: number;
    goldBonusPct?: number;
    xpBonusPct?: number;
  };
}

export type AllocatableStatKey = 'vit' | 'str' | 'int' | 'fort' | 'agi';

export type SkillCooldownMap = Record<string, number>;

export interface AllocatedStats {
  vit: number;
  str: number;
  int: number;
  fort: number;
  agi: number;
}

export interface PartyMemberState {
  slot: number;
  className: HeroClassName;
  name: string;
  level: number;
  xp: number;
  xpToNext: number;
  unspentStatPoints: number;
  allocatedStats: AllocatedStats;
  unlockedSkillIds: string[];
  upgradedSkillIds?: string[];
  pendingSkillMilestones: number[];
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  atk: number;
  mag: number;
  def: number;
  res: number;
  spd: number;
  crit: number; // 0.0 - 1.0
  bonusAtk?: number;
  bonusMag?: number;
  bonusDef?: number;
  bonusRes?: number;
  bonusSpd?: number;
  bonusMaxHp?: number;
  bonusMaxMana?: number;
}

export interface CharacterStats {
  atk: number;
  mag: number;
  def: number;
  res: number;
  spd: number;
  crit: number; // 0.0 - 1.0
  turns: number;
  monstersDefeated?: number;
  party?: PartyMemberState[];
  // Optional legacy keys for backward compatibility
  attack?: number;
  defense?: number;
  magic?: number;
  speed?: number;
  critChance?: number;
}

export interface InventoryItem {
  id: string;
  name: string;
  type: 'consumable' | 'relic' | 'weapon';
  description: string;
  quantity: number;
  effect?: {
    hpRestore?: number;
    manaRestore?: number;
    attackBonus?: number;
    defenseBonus?: number;
    magicBonus?: number;
  };
}

export type StoryFlags = Record<string, boolean | string | number>;

export interface PlayerDTO {
  id: string;
  username: string;
  email?: string | null;
  createdAt: string;
}

export interface AuthUserDTO {
  id: string;
  username: string;
  email: string | null;
}

export interface ActiveRunSummaryDTO {
  id: string;
  currentAct: number;
  biome: BiomeName | string;
  currentStage: number;
  maxStages: number;
  className: HeroClassName | string;
  level: number;
  gold: number;
  updatedAt: string;
}

export interface AuthRegisterRequest {
  username: string;
  email?: string;
  password: string;
  securityQuestion: string;
  securityAnswer: string;
}

export interface AuthRegisterResponse {
  token: string;
  user: AuthUserDTO;
  recoveryKey: string;
  legacyClaimed?: boolean;
}

export interface AuthLoginRequest {
  username: string;
  password: string;
}

export interface AuthLoginResponse {
  token: string;
  user: AuthUserDTO;
  activeRunSummary: ActiveRunSummaryDTO | null;
}

export interface AuthMeResponse {
  user: AuthUserDTO;
  activeRunSummary: ActiveRunSummaryDTO | null;
}

export interface RecoveryLookupResponse {
  exists: boolean;
  securityQuestion: string | null;
}

export interface RecoveryResetRequest {
  username: string;
  method: 'question' | 'key';
  proof: string;
  newPassword: string;
}

export interface RecoveryResetResponse {
  success: boolean;
  message: string;
  recoveryKey: string;
}

export interface RunDTO {
  id: string;
  playerId: string;
  username?: string;
  className: HeroClassName | string;
  currentAct: number;
  biome: BiomeName | string;
  currentStage: number;
  maxStages: number;
  status: RunStatus;
  level: number;
  xp: number;
  xpToNext: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  gold: number;
  turnsTaken: number;
  statsJson: CharacterStats;
  inventoryJson: InventoryItem[];
  storyFlagsJson: StoryFlags;
  visitedEventsJson: string[];
  mapStateJson: MapState | null;
  nextCombatModifiersJson: NextCombatModifiers;
  relicsJson: RelicDTO[];
  updatedAt: string;
}

export interface RunEventLogDTO {
  id: string;
  runId: string;
  stageNumber: number;
  eventId: string;
  choiceId: string;
  outcomeText: string;
  createdAt: string;
}

export interface CreateRunRequest {
  username?: string;
  className: HeroClassName;
  companionClassName?: HeroClassName;
  partyClasses?: HeroClassName[];
  biome?: BiomeName;
}

export interface CreateRunResponse {
  player: PlayerDTO;
  run: RunDTO;
}

export interface ActiveRunResponse {
  player: PlayerDTO;
  run: RunDTO;
  eventsLog: RunEventLogDTO[];
}

export interface UpdateRunRequest {
  currentAct?: number;
  biome?: string;
  currentStage?: number;
  maxStages?: number;
  status?: RunStatus;
  level?: number;
  xp?: number;
  xpToNext?: number;
  hp?: number;
  maxHp?: number;
  mana?: number;
  maxMana?: number;
  gold?: number;
  turnsTaken?: number;
  statsJson?: CharacterStats;
  inventoryJson?: InventoryItem[];
  storyFlagsJson?: StoryFlags;
  visitedEventsJson?: string[];
  mapStateJson?: MapState | null;
  nextCombatModifiersJson?: NextCombatModifiers;
  relicsJson?: RelicDTO[];
}

export interface LogRunEventRequest {
  stageNumber: number;
  eventId: string;
  choiceId: string;
  outcomeText: string;
  storyFlagsPatch?: StoryFlags;
}

export interface LeaderboardEntryDTO {
  runId: string;
  username: string;
  className: string;
  biome: string;
  status: 'victory' | 'defeat';
  currentStage: number;
  maxStages: number;
  level: number;
  gold: number;
  turnsTaken: number;
  updatedAt: string;
}
