-- Durable per-summon dispatch intents written atomically inside the message
-- append/edit/tombstone transaction and reconciled by the Channel Launch
-- Coordinator. Each summon owns one stable `summon_id` aligned to its current
-- `selection_index` across live-typing edits, eliminating the append/edit
-- split-brain and silent `invocation_selection_stale` drop.
SET LOCAL lock_timeout = '5s';

CREATE TABLE data.message_summon_dispatches (
  summon_id TEXT PRIMARY KEY CHECK (length(summon_id) BETWEEN 1 AND 300),
  space_id TEXT NOT NULL CHECK (length(space_id) BETWEEN 1 AND 300),
  channel_id TEXT NOT NULL CHECK (length(channel_id) BETWEEN 1 AND 300),
  message_id TEXT NOT NULL CHECK (length(message_id) BETWEEN 1 AND 300),
  selection_index INTEGER NOT NULL CHECK (selection_index BETWEEN 0 AND 31),
  summon_text TEXT NOT NULL CHECK (length(summon_text) BETWEEN 1 AND 4000),
  normalized_summon TEXT NOT NULL CHECK (length(normalized_summon) BETWEEN 1 AND 4000),
  actor_user_id TEXT NOT NULL CHECK (length(actor_user_id) BETWEEN 1 AND 300),
  source_revision INTEGER NOT NULL CHECK (source_revision >= 1),
  source_body_hash TEXT NOT NULL CHECK (source_body_hash ~ '^[a-f0-9]{64}$'),
  state TEXT NOT NULL CHECK (state IN ('pending', 'settled', 'aborted')),
  outcome TEXT CHECK (outcome IS NULL OR outcome IN ('prepared', 'reused', 'rejected', 'removed', 'message_tombstoned')),
  attempt INTEGER NOT NULL DEFAULT 0 CHECK (attempt >= 0),
  next_attempt_at TIMESTAMPTZ NOT NULL,
  lease_until TIMESTAMPTZ,
  last_error_code TEXT CHECK (last_error_code IS NULL OR length(last_error_code) BETWEEN 1 AND 200),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  settled_at TIMESTAMPTZ,
  CHECK (updated_at >= created_at),
  CHECK (
    (state = 'pending' AND outcome IS NULL AND settled_at IS NULL)
    OR (state = 'settled' AND outcome IN ('prepared', 'reused', 'rejected') AND settled_at IS NOT NULL)
    OR (state = 'aborted' AND outcome IN ('removed', 'message_tombstoned') AND settled_at IS NOT NULL)
  )
);
