import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  boolean,
  jsonb,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import type {
  BiomeId,
  CampaignRoute,
  CharacterStats,
  EquipmentInstance,
  HeroClassName,
  InventoryItem,
  MapState,
  MaterialStack,
  NextCombatModifiers,
  PublicInventoryState,
  RecipeIngredient,
  RelicDTO,
  RoomReadyChecksState,
  RoomSaveSummary,
  RoomStatus,
  RoomSyncState,
  RoomVoteState,
  StoryFlags,
  UnlockableClassId,
} from '../../../shared/types/index.js';

export const runStatusEnum = pgEnum('run_status', [
  'active',
  'victory',
  'defeat',
]);

export const players = pgTable('players', {
  id: uuid('id').defaultRandom().primaryKey(),
  username: text('username').notNull().unique(),
  email: text('email').unique(),
  passwordHash: text('password_hash'),
  securityQuestion: text('security_question'),
  securityAnswerHash: text('security_answer_hash'),
  recoveryKeyHash: text('recovery_key_hash'),
  failedResetAttempts: integer('failed_reset_attempts').notNull().default(0),
  resetLockedUntil: timestamp('reset_locked_until', { withTimezone: true }),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const runs = pgTable('runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  playerId: uuid('player_id')
    .notNull()
    .references(() => players.id, { onDelete: 'cascade' }),
  className: text('class_name').notNull(),
  currentAct: integer('current_act').notNull().default(1),
  biome: text('biome').notNull().default('Floresta Ancestral'),
  currentBiome: text('current_biome')
    .$type<BiomeId>()
    .notNull()
    .default('floresta'),
  campaignRoute: text('campaign_route').$type<CampaignRoute | null>(),
  victoryBossId: text('victory_boss_id'),
  currentStage: integer('current_stage').notNull().default(1),
  maxStages: integer('max_stages').notNull().default(8),
  status: runStatusEnum('status').notNull().default('active'),
  level: integer('level').notNull().default(1),
  xp: integer('xp').notNull().default(0),
  xpToNext: integer('xp_to_next').notNull().default(100),
  hp: integer('hp').notNull(),
  maxHp: integer('max_hp').notNull(),
  mana: integer('mana').notNull(),
  maxMana: integer('max_mana').notNull(),
  gold: integer('gold').notNull().default(0),
  turnsTaken: integer('turns_taken').notNull().default(0),
  statsJson: jsonb('stats_json').$type<CharacterStats>().notNull(),
  inventoryJson: jsonb('inventory_json').$type<InventoryItem[]>().notNull(),
  storyFlagsJson: jsonb('story_flags_json')
    .$type<StoryFlags>()
    .notNull()
    .default({}),
  visitedEventsJson: jsonb('visited_events_json')
    .$type<string[]>()
    .notNull()
    .default([]),
  mapStateJson: jsonb('map_state_json').$type<MapState | null>(),
  nextCombatModifiersJson: jsonb('next_combat_modifiers_json')
    .$type<NextCombatModifiers>()
    .notNull()
    .default({}),
  relicsJson: jsonb('relics_json')
    .$type<RelicDTO[]>()
    .notNull()
    .default([]),
  materialsJson: jsonb('materials_json')
    .$type<MaterialStack[]>()
    .notNull()
    .default([]),
  equipmentBagJson: jsonb('equipment_bag_json')
    .$type<EquipmentInstance[]>()
    .notNull()
    .default([]),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const runEventsLog = pgTable('run_events_log', {
  id: uuid('id').defaultRandom().primaryKey(),
  runId: uuid('run_id')
    .notNull()
    .references(() => runs.id, { onDelete: 'cascade' }),
  stageNumber: integer('stage_number').notNull(),
  eventId: text('event_id').notNull(),
  choiceId: text('choice_id').notNull(),
  outcomeText: text('outcome_text').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const rooms = pgTable('rooms', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(),
  hostPlayerId: uuid('host_player_id')
    .notNull()
    .references(() => players.id, { onDelete: 'cascade' }),
  status: text('status').$type<RoomStatus>().notNull().default('lobby'),
  runId: uuid('run_id').references(() => runs.id, { onDelete: 'set null' }),
  version: integer('version').notNull().default(1),
  voteStateJson: jsonb('vote_state_json').$type<RoomVoteState | null>(),
  readyChecksJson: jsonb('ready_checks_json')
    .$type<RoomReadyChecksState>()
    .notNull()
    .default({}),
  syncStateJson: jsonb('sync_state_json').$type<RoomSyncState | null>(),
  publicInventoryJson: jsonb('public_inventory_json')
    .$type<PublicInventoryState>()
    .notNull()
    .default({ materials: [], equipment: [] }),
  savedAt: timestamp('saved_at', { withTimezone: true }),
  saveSummaryJson: jsonb('save_summary_json').$type<RoomSaveSummary | null>(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const roomMembers = pgTable(
  'room_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    username: text('username').notNull(),
    selectedClassesJson: jsonb('selected_classes_json')
      .$type<HeroClassName[]>()
      .notNull()
      .default([]),
    isReady: boolean('is_ready').notNull().default(false),
    isPresent: boolean('is_present').notNull().default(true),
    leftAt: timestamp('left_at', { withTimezone: true }),
    gold: integer('gold').notNull().default(30),
    inventoryJson: jsonb('inventory_json')
      .$type<InventoryItem[]>()
      .notNull()
      .default([]),
    relicsJson: jsonb('relics_json')
      .$type<RelicDTO[]>()
      .notNull()
      .default([]),
    materialsJson: jsonb('materials_json')
      .$type<MaterialStack[]>()
      .notNull()
      .default([]),
    equipmentBagJson: jsonb('equipment_bag_json')
      .$type<EquipmentInstance[]>()
      .notNull()
      .default([]),
    joinedAt: timestamp('joined_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    roomPlayerUnique: uniqueIndex('room_members_room_player_idx').on(
      table.roomId,
      table.playerId
    ),
  })
);

export const playerUnlockedClasses = pgTable(
  'player_unlocked_classes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    classId: text('class_id').$type<UnlockableClassId>().notNull(),
    unlockedAt: timestamp('unlocked_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    playerClassUnique: uniqueIndex(
      'player_unlocked_classes_player_class_idx'
    ).on(table.playerId, table.classId),
  })
);

export const craftingRecipes = pgTable('crafting_recipes', {
  id: text('id').primaryKey(),
  resultItemId: text('result_item_id').notNull().unique(),
  ingredientsJson: jsonb('ingredients_json')
    .$type<RecipeIngredient[]>()
    .notNull(),
  signature: text('signature').notNull().unique(),
  tier: integer('tier').notNull().default(1),
  hint: text('hint').notNull(),
});

export const playerDiscoveredRecipes = pgTable(
  'player_discovered_recipes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => craftingRecipes.id, { onDelete: 'cascade' }),
    discoveredAt: timestamp('discovered_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    playerRecipeUnique: uniqueIndex(
      'player_discovered_recipes_player_recipe_idx'
    ).on(table.playerId, table.recipeId),
  })
);

export const playersRelations = relations(players, ({ many }) => ({
  runs: many(runs),
  hostedRooms: many(rooms),
  roomMemberships: many(roomMembers),
  unlockedClasses: many(playerUnlockedClasses),
  discoveredRecipes: many(playerDiscoveredRecipes),
}));

export const playerDiscoveredRecipesRelations = relations(
  playerDiscoveredRecipes,
  ({ one }) => ({
    player: one(players, {
      fields: [playerDiscoveredRecipes.playerId],
      references: [players.id],
    }),
    recipe: one(craftingRecipes, {
      fields: [playerDiscoveredRecipes.recipeId],
      references: [craftingRecipes.id],
    }),
  })
);

export const playerUnlockedClassesRelations = relations(
  playerUnlockedClasses,
  ({ one }) => ({
    player: one(players, {
      fields: [playerUnlockedClasses.playerId],
      references: [players.id],
    }),
  })
);

export const runsRelations = relations(runs, ({ one, many }) => ({
  player: one(players, {
    fields: [runs.playerId],
    references: [players.id],
  }),
  eventsLog: many(runEventsLog),
}));

export const runEventsLogRelations = relations(runEventsLog, ({ one }) => ({
  run: one(runs, {
    fields: [runEventsLog.runId],
    references: [runs.id],
  }),
}));

export const roomsRelations = relations(rooms, ({ one, many }) => ({
  hostPlayer: one(players, {
    fields: [rooms.hostPlayerId],
    references: [players.id],
  }),
  run: one(runs, {
    fields: [rooms.runId],
    references: [runs.id],
  }),
  members: many(roomMembers),
}));

export const roomMembersRelations = relations(roomMembers, ({ one }) => ({
  room: one(rooms, {
    fields: [roomMembers.roomId],
    references: [rooms.id],
  }),
  player: one(players, {
    fields: [roomMembers.playerId],
    references: [players.id],
  }),
}));

export type PlayerRow = typeof players.$inferSelect;
export type RunRow = typeof runs.$inferSelect;
export type RunEventLogRow = typeof runEventsLog.$inferSelect;
export type RoomRow = typeof rooms.$inferSelect;
export type RoomMemberRow = typeof roomMembers.$inferSelect;
export type PlayerUnlockedClassRow = typeof playerUnlockedClasses.$inferSelect;
export type CraftingRecipeRow = typeof craftingRecipes.$inferSelect;
export type PlayerDiscoveredRecipeRow =
  typeof playerDiscoveredRecipes.$inferSelect;
