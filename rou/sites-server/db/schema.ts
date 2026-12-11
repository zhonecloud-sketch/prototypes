import { sql } from 'drizzle-orm';
import { integer, sqliteTable, text, primaryKey, index } from 'drizzle-orm/sqlite-core';

export const players = sqliteTable('players', {
  id: text('id').primaryKey(), email: text('email').notNull().unique(),
  username: text('username').notNull(), usernameKey: text('username_key').notNull().unique(),
  password: text('password').notNull(), verifiedAt: integer('verified_at').notNull(),
  createdAt: integer('created_at').notNull(), balance: integer('balance').notNull().default(10000),
  profile: text('profile').notNull(), revision: integer('revision').notNull().default(0),
});
export const sessions = sqliteTable('sessions', {
  hash: text('hash').primaryKey(),
  playerId: text('player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  visitor: text('visitor').notNull(), createdAt: integer('created_at').notNull(),
  expiresAt: integer('expires_at').notNull(),
}, table => [index('sessions_expiry').on(table.expiresAt)]);
export const challenges = sqliteTable('challenges', {
  id: text('id').primaryKey(), email: text('email').notNull(),
  visitor: text('visitor').notNull(), purpose: text('purpose').notNull(),
  hash: text('hash').notNull(), payload: text('payload').notNull(),
  createdAt: integer('created_at').notNull(), expiresAt: integer('expires_at').notNull(),
  attempts: integer('attempts').notNull().default(0), consumedAt: integer('consumed_at'),
}, table => [index('challenges_expiry').on(table.expiresAt)]);
export const limits = sqliteTable('limits', {
  key: text('key').primaryKey(), count: integer('count').notNull(), expiresAt: integer('expires_at').notNull(),
}, table => [index('limits_expiry').on(table.expiresAt)]);
export const frontendAccess = sqliteTable('frontend_access', {
  hash: text('hash').primaryKey(), email: text('email').notNull(),
  expiresAt: integer('expires_at').notNull(),
}, table => [index('frontend_access_expiry').on(table.expiresAt)]);
export const roomSeats = sqliteTable('room_seats', {
  seat: integer('seat').primaryKey(),
  playerId: text('player_id').notNull().unique().references(() => players.id, { onDelete: 'cascade' }),
  lastSeen: integer('last_seen').notNull(),
});
export const roomRounds = sqliteTable('room_rounds', {
  id: integer('id').primaryKey(), number: integer('number').notNull(),
  sourceId: text('source_id').notNull().default('legacy'),
  drawKey: text('draw_key'),
});
export const gameRecords = sqliteTable('game_records', {
  id: text('id').primaryKey(),
  playerId: text('player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  epoch: text('epoch').notNull(), record: text('record').notNull(),
}, table => [
  index('game_records_player_epoch').on(table.playerId,table.epoch),
  index('game_records_settled_at').on(sql`json_extract(${table.record}, '$.settledAt')`),
]);
export const analyticsPlayerOrigins = sqliteTable('analytics_player_origins', {
  playerId: text('player_id').primaryKey().references(() => players.id, { onDelete: 'cascade' }),
  country: text('country').notNull(),
});
export const analyticsGuestVisits = sqliteTable('analytics_guest_visits', {
  visitor: text('visitor').primaryKey(),
  country: text('country'),
  seenDay: integer('seen_day').notNull(),
}, table => [index('analytics_guest_seen_day').on(table.seenDay)]);
export const analyticsSoloRounds = sqliteTable('analytics_solo_rounds', {
  playerId: text('player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  roundRef: text('round_ref').notNull(),
  settledAt: integer('settled_at').notNull(),
  stake: integer('stake').notNull(),
  net: integer('net').notNull(),
  winningPockets: integer('winning_pockets'),
  breakEvenPockets: integer('break_even_pockets'),
}, table => [
  primaryKey({columns:[table.playerId,table.roundRef]}),
  index('analytics_solo_settled_at').on(table.settledAt),
]);
export const runtimeState = sqliteTable('runtime_state', {
  key: text('key').primaryKey(), value: text('value').notNull(),
});
export const testerInvites = sqliteTable('tester_invites', {
  email: text('email').primaryKey(), hash: text('hash').notNull(),
});
export const rngDatasets = sqliteTable('rng_datasets', {
  id: text('id').primaryKey(), name: text('name').notNull(),
  count: integer('count').notNull(), ready: integer('ready').notNull().default(0),
  createdAt: integer('created_at').notNull(),
});
export const rngChunks = sqliteTable('rng_chunks', {
  datasetId: text('dataset_id').notNull().references(() => rngDatasets.id, {onDelete:'cascade'}),
  chunkIndex: integer('chunk_index').notNull(), count: integer('count').notNull(),
  numbers: text('numbers').notNull(),
}, table => [primaryKey({columns:[table.datasetId,table.chunkIndex]})]);
export const operatorAudit = sqliteTable('operator_audit', {
  id: text('id').primaryKey(), actor: text('actor').notNull(),
  action: text('action').notNull(), target: text('target').notNull(),
  createdAt: integer('created_at').notNull(),
});
