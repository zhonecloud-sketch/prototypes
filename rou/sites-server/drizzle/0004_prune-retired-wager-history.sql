-- Owner-requested, one-time deletion of retired-source wager history.
-- Current replay wagers, immutable draws, wallets and profiles are untouched.
INSERT INTO runtime_state (key,value)
SELECT 'retired-history-cleanup-20261023', json_object(
  'unknownSourceBefore', coalesce(sum(coalesce(nullif(json_extract(record,'$.sourceId'),''),'legacy')='legacy'),0),
  'serverRngBefore', coalesce(sum(json_extract(record,'$.sourceId')='server-rng'),0),
  'currentReplayBefore', coalesce(sum(json_extract(record,'$.sourceId') LIKE 'replay:%'),0),
  'totalBefore', count(*),
  'balanceBefore', (SELECT coalesce(sum(balance),0) FROM players),
  'status', 'started'
) FROM game_records;
--> statement-breakpoint
DELETE FROM game_records
WHERE coalesce(nullif(json_extract(record,'$.sourceId'),''),'legacy') IN ('legacy','server-rng');
--> statement-breakpoint
UPDATE runtime_state SET value=json_set(value,
  '$.retiredRemaining', (SELECT count(*) FROM game_records WHERE coalesce(nullif(json_extract(record,'$.sourceId'),''),'legacy') IN ('legacy','server-rng')),
  '$.currentReplayAfter', (SELECT count(*) FROM game_records WHERE json_extract(record,'$.sourceId') LIKE 'replay:%'),
  '$.totalAfter', (SELECT count(*) FROM game_records),
  '$.balanceAfter', (SELECT coalesce(sum(balance),0) FROM players),
  '$.status', 'complete'
) WHERE key='retired-history-cleanup-20261023';
--> statement-breakpoint
INSERT INTO operator_audit (id,actor,action,target,created_at)
VALUES ('retired-history-cleanup-20261023','owner-request','prune-retired-wager-history','legacy,server-rng',CAST(strftime('%s','now') AS integer)*1000);
