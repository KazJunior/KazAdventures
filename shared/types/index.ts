export * from './events.js';
export * from './crafting.js';
export * from './campaign.js';

export type RunStatus = 'active' | 'victory' | 'defeat';

export const STARTER_CLASS_IDS = [
  'cavaleiro',
  'arqueira',
  'mago',
  'curandeiro',
] as const;

export const UNLOCKABLE_CLASS_IDS = [
  'ladino',
  'lanceiro',
  'berserker',
  'bardo',
  'necromante',
  'alquimista',
] as const;

export const ALL_CLASS_IDS = [
  ...STARTER_CLASS_IDS,
  ...UNLOCKABLE_CLASS_IDS,
] as const;

export type StarterClassId = (typeof STARTER_CLASS_IDS)[number];
export type UnlockableClassId = (typeof UNLOCKABLE_CLASS_IDS)[number];
export type HeroClassId = (typeof ALL_CLASS_IDS)[number];

export type HeroClassName =
  | 'Cavaleiro'
  | 'Curandeiro'
  | 'Arqueira'
  | 'Mago'
  | 'Ladino'
  | 'Lanceiro'
  | 'Berserker'
  | 'Bardo'
  | 'Necromante'
  | 'Alquimista';

export type BiomeName =
  | 'Floresta'
  | 'Floresta Ancestral'
  | 'Floresta Sombria'
  | 'Cavernas Cristalinas'
  | 'Deserto Solar'
  | 'Abismo do Vazio'
  | 'Vulcão de Magma'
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
  /** Composições de inimigos sorteadas do pool do bioma para este nó */
  encounterEnemyIds?: string[];
  /** Mini-chefe sorteado para nós de Elite */
  miniBossId?: string;
  /** Chefe final fixo do bioma para o nó Boss */
  bossId?: string;
}

export type ShopOfferKind = 'equipment' | 'recipe' | 'material' | 'artifact';

export interface ShopOffer {
  offerId: string;
  kind: ShopOfferKind;
  itemId: string;
  quantity: number;
  price: number;
  purchased: boolean;
}

export interface RoomShopState {
  nodeId: string;
  stockByPlayer: Record<string, ShopOffer[]>;
}

export interface MapState {
  act: number;
  seed: number;
  areaId: string;
  areaName: string;
  biomeId?: import('./campaign.js').BiomeId;
  totalRows?: number; // 13 for expanded maps (rows 0..12), inferred for legacy runs
  nodes: MapNode[];
  decorations?: MapDecoration[];
  currentNodeId: string;
  visitedNodeIds: string[];
  completedNodeIds: string[];
  shopState?: RoomShopState | null;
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
  customModifier?: {
    id: string;
    label: string;
    enemyAtkMult?: number;
    enemyHpMult?: number;
    playerAtkMult?: number;
    playerDefMult?: number;
    rewardMult?: number;
  } | null;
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
    maxManaBonus?: number;
    startManaBonus?: number;
    startShieldFlat?: number;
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
  baseClassId?: HeroClassId;
  className: HeroClassName;
  name: string;
  ownerPlayerId?: string;
  ownerUsername?: string;
  controllerPlayerId?: string;
  controllerUsername?: string;
  evolutionId?: string | null;
  evolutionName?: string | null;
  evolutionPassiveId?: string | null;
  evolutionPassiveDesc?: string | null;
  learnedClassSkillIds?: string[]; // Fixed auto-learned kit skills: Lv1=[kit[0]], Lv2..4 auto-add kit[lv-1]
  recentlyAutoLearnedSkillIds?: string[]; // Transient IDs auto-learned on Lv2-4 for LevelUpModal banner
  masterySkillIds?: string[]; // Extra skills learned from Lv5+ global random offers (max 4)
  pendingRandomSkillOffers?: string[][]; // Queued 3-skill offers rolled at Lv5, 6, 7... (persisted anti-reroll)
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
  bonusCrit?: number;
  equipment?: import('./crafting.js').HeroEquipmentSlots;
}

export type Hero = PartyMemberState;

/**
 * Returns the playerId currently controlling `hero`.
 * Falls back to permanent `ownerPlayerId` when not delegated (or in legacy saves).
 */
export function getHeroControllerId(hero: {
  controllerPlayerId?: string | null;
  ownerPlayerId?: string | null;
}): string | undefined {
  const id = hero.controllerPlayerId || hero.ownerPlayerId;
  return id ? id : undefined;
}

export interface RandomSkillPickInput {
  heroId: string;
  chosenSkillId: string | 'skip_for_stat_point';
  replaceMasterySkillId?: string;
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
  unlockedClasses?: HeroClassId[];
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
  unlockedClasses: HeroClassId[];
  discoveredRecipes?: string[];
}

export interface AuthLoginRequest {
  username: string;
  password: string;
}

export interface AuthLoginResponse {
  token: string;
  user: AuthUserDTO;
  activeRunSummary: ActiveRunSummaryDTO | null;
  unlockedClasses: HeroClassId[];
  discoveredRecipes?: string[];
}

export interface AuthMeResponse {
  user: AuthUserDTO;
  activeRunSummary: ActiveRunSummaryDTO | null;
  unlockedClasses: HeroClassId[];
  discoveredRecipes?: string[];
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
  currentBiome: import('./campaign.js').BiomeId;
  campaignRoute?: import('./campaign.js').CampaignRoute | null;
  victoryBossId?: string | null;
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
  materialsJson?: import('./crafting.js').MaterialStack[];
  equipmentBagJson?: import('./crafting.js').EquipmentInstance[];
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
  currentBiome?: import('./campaign.js').BiomeId;
  campaignRoute?: import('./campaign.js').CampaignRoute | null;
  victoryBossId?: string | null;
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
  materialsJson?: import('./crafting.js').MaterialStack[];
  equipmentBagJson?: import('./crafting.js').EquipmentInstance[];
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
  currentAct?: number;
  currentBiome?: import('./campaign.js').BiomeId;
  campaignRoute?: import('./campaign.js').CampaignRoute | null;
  victoryBossId?: string | null;
  routeBadge?: string | null;
  score?: number;
  status: 'victory' | 'defeat';
  currentStage: number;
  maxStages: number;
  level: number;
  gold: number;
  turnsTaken: number;
  updatedAt: string;
}

// =========================================================================
// CO-OP MULTIPLAYER ROOMS (Pusher Channels + NeonDB)
// =========================================================================

export type RoomStatus =
  | 'lobby'
  | 'in_progress'
  | 'paused'
  | 'resume_lobby'
  | 'finished';

export interface RoomSaveHeroSummary {
  className: string;
  evolutionName?: string | null;
  level: number;
  ownerUsername: string;
}

export interface RoomSaveSummary {
  act: number;
  biome: string;
  row: number;
  heroSummaries: RoomSaveHeroSummary[];
}

export interface SavedRoomMemberSummary {
  playerId: string;
  username: string;
  isPresent: boolean;
}

export interface SavedRoomSummaryDTO {
  code: string;
  status: RoomStatus;
  savedAt: string | null;
  updatedAt: string;
  saveSummaryJson: RoomSaveSummary | null;
  hostPlayerId: string;
  members: SavedRoomMemberSummary[];
}

export interface RoomPausedPayload {
  code: string;
  version: number;
  savedAt: string;
  pausedByUsername: string;
  message: string;
}

export type RoomVoteTopic =
  | 'map_node'
  | 'event_choice'
  | 'area_advance'
  | 'act_branch';

export type AreaTransitionMode = 'act2_branch_vote' | 'act3_advance';

export interface RoomVoteState {
  topic: RoomVoteTopic;
  contextId: string;
  votes: Record<string, string>; // playerId -> optionId
  resolvedOptionId?: string;
  wasTie?: boolean;
  tiedOptions?: string[];
}

export type RoomReadyPhase =
  | 'levelup'
  | 'event_result'
  | 'evolution_event'
  | 'shop'
  | 'campfire'
  | 'area_cleared';

export interface RoomReadyChecksState {
  phase?: RoomReadyPhase | string;
  readyPlayerIds?: string[];
}

export interface RoomActionPopup {
  position: [number, number, number];
  text: string;
  kind: 'normal' | 'crit' | 'heal' | 'shield' | 'status' | 'xp';
}

export interface RoomActionEvent {
  id: string;
  actorId: string;
  skillId?: string;
  targetIds: string[];
  animationType?: string;
  vfxColor?: string;
  shakeIntensity?: number;
  popups?: RoomActionPopup[];
  effectsSummary?: string;
}

export interface RoomEvolutionEventState {
  eventId: string;
  baseClassId: HeroClassId;
  evolvedHeroSlots: number[];
  supportedPlayerIds: string[];
}

export interface RoomClassUnlockedPayload {
  classId: UnlockableClassId;
  className: HeroClassName;
  unlockedForUsernames: string[];
}

export interface PendingCombatRewards {
  bonusGold?: number;
  bonusXp?: number;
  grantRandomEquipmentOnVictory?: {
    tier: 1 | 2;
    slot?: import('./crafting.js').EquipmentSlot;
  };
  grantExclusiveItemId?: string | null;
  unlockClassId?: UnlockableClassId | null;
  unlockEventId?: string | null;
}

export interface RoomSyncState {
  screenPhase:
    | 'lobby'
    | 'map'
    | 'battle'
    | 'event'
    | 'event_result'
    | 'evolution_event'
    | 'shop'
    | 'campfire'
    | 'levelup'
    | 'area_cleared'
    | 'campaign_victory'
    | 'victory'
    | 'defeat';
  transitionMode?: AreaTransitionMode | null;
  combatState?: Record<string, unknown> | null;
  activeEvent?: {
    eventId: string;
    eventKind?: 'regular' | 'branching' | 'unlock' | 'evolution';
    choiceId?: string;
    outcomeText?: string;
    summaryTags?: string[];
  } | null;
  activeEventState?: import('./events.js').ActiveBranchingEventState | null;
  pendingSpecialCombat?: import('./events.js').EventSpecialCombatSpec | null;
  pendingCombatRewards?: PendingCombatRewards | null;
  activeUnlockEventId?: string | null;
  unlockClassId?: UnlockableClassId | null;
  evolutionEventState?: RoomEvolutionEventState | null;
  lastActionEvent?: RoomActionEvent | null;
  activeNodeId?: string | null;
  activeNodeType?: MapNodeType | null;
  campfireUsedByPlayerIds?: string[];
  shopState?: RoomShopState | null;
}

export interface RoomMemberDTO {
  id: string;
  roomId: string;
  playerId: string;
  username: string;
  selectedClassesJson: HeroClassName[];
  isReady: boolean;
  isPresent: boolean;
  leftAt?: string | null;
  gold: number;
  inventoryJson: InventoryItem[];
  relicsJson: RelicDTO[];
  materialsJson?: import('./crafting.js').MaterialStack[];
  equipmentBagJson?: import('./crafting.js').EquipmentInstance[];
  joinedAt: string;
}

export interface RoomDTO {
  id: string;
  code: string;
  hostPlayerId: string;
  status: RoomStatus;
  runId: string | null;
  version: number;
  voteStateJson: RoomVoteState | null;
  readyChecksJson: RoomReadyChecksState;
  syncStateJson: RoomSyncState | null;
  publicInventoryJson?: import('./crafting.js').PublicInventoryState;
  savedAt?: string | null;
  saveSummaryJson?: RoomSaveSummary | null;
  createdAt: string;
  updatedAt: string;
}

export interface RoomSyncResponse {
  unchanged: boolean;
  version: number;
  room?: RoomDTO;
  members?: RoomMemberDTO[];
  run?: RunDTO | null;
}

export interface RoomMemberSummaryDTO {
  id: string;
  playerId: string;
  username: string;
  selectedClassesJson: HeroClassName[];
  isReady: boolean;
  isPresent?: boolean;
  gold: number;
}

export interface RoomPusherUpdatePayload {
  version: number;
  reason: string;
  actorUsername?: string;
  roomStatus?: RoomStatus;
  hostPlayerId?: string;
  needsFullSync?: boolean;
  syncState?: RoomSyncState | null;
  voteState?: RoomVoteState | null;
  readyChecks?: RoomReadyChecksState;
  membersSummary?: RoomMemberSummaryDTO[];
  partySummary?: PartyMemberState[];
}
