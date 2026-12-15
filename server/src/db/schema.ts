import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  jsonb,
  timestamp,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import type {
  CharacterStats,
  InventoryItem,
  MapState,
  NextCombatModifiers,
  RelicDTO,
  StoryFlags,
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
  biome: text('biome').notNull().default('Floresta Sombria'),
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

export const playersRelations = relations(players, ({ many }) => ({
  runs: many(runs),
}));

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

export type PlayerRow = typeof players.$inferSelect;
export type RunRow = typeof runs.$inferSelect;
export type RunEventLogRow = typeof runEventsLog.$inferSelect;
