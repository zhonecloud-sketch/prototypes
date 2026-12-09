CREATE TABLE challenges (
  id text PRIMARY KEY, email text NOT NULL, visitor text NOT NULL,
  purpose text NOT NULL, hash text NOT NULL, payload text NOT NULL,
  created_at bigint NOT NULL, expires_at bigint NOT NULL,
  attempts integer NOT NULL DEFAULT 0, consumed_at bigint
);
CREATE TABLE limits (key text PRIMARY KEY, count bigint NOT NULL, expires_at bigint NOT NULL);
CREATE TABLE players (
  id text PRIMARY KEY, email text NOT NULL UNIQUE, username text NOT NULL,
  username_key text NOT NULL UNIQUE, password text NOT NULL,
  verified_at bigint NOT NULL, created_at bigint NOT NULL,
  balance bigint NOT NULL DEFAULT 10000, profile text NOT NULL,
  revision bigint NOT NULL DEFAULT 0,
  CHECK (balance BETWEEN 0 AND 9007199254740991)
);
CREATE TABLE sessions (
  hash text PRIMARY KEY, player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  visitor text NOT NULL, created_at bigint NOT NULL, expires_at bigint NOT NULL
);
CREATE TABLE frontend_access (hash text PRIMARY KEY, email text NOT NULL, expires_at bigint NOT NULL);
CREATE TABLE game_records (
  id text PRIMARY KEY, player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  epoch text NOT NULL, record text NOT NULL,
  record_seq bigserial UNIQUE NOT NULL
);
CREATE INDEX game_records_player_epoch_cursor ON game_records(player_id,epoch,record_seq);
CREATE TABLE room_rounds (
  id bigint PRIMARY KEY, number integer NOT NULL,
  source_id text NOT NULL DEFAULT 'legacy', draw_key text
);
CREATE TABLE room_seats (
  seat integer PRIMARY KEY, player_id text NOT NULL UNIQUE REFERENCES players(id) ON DELETE CASCADE,
  last_seen bigint NOT NULL
);
CREATE TABLE operator_audit (
  id text PRIMARY KEY, actor text NOT NULL, action text NOT NULL,
  target text NOT NULL, created_at bigint NOT NULL
);
CREATE TABLE rng_datasets (
  id text PRIMARY KEY, name text NOT NULL, count bigint NOT NULL,
  ready integer NOT NULL DEFAULT 0, created_at bigint NOT NULL
);
CREATE TABLE rng_chunks (
  dataset_id text NOT NULL REFERENCES rng_datasets(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL, count integer NOT NULL, numbers text NOT NULL,
  PRIMARY KEY(dataset_id,chunk_index)
);
CREATE TABLE runtime_state (key text PRIMARY KEY, value text NOT NULL);
CREATE TABLE tester_invites (email text PRIMARY KEY, hash text NOT NULL);
