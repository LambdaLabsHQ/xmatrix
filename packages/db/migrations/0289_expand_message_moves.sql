-- Expand-only schema for channel message block moves and provenance.
-- Adds nullable moved_at on data.messages and a dedicated provenance table
-- data.message_moves supporting one-step revert (including moved child subtrees).

ALTER TABLE data.messages
  ADD COLUMN IF NOT EXISTS moved_at TIMESTAMPTZ NULL;

CREATE TABLE IF NOT EXISTS data.message_moves (
  space_id TEXT NOT NULL,
  move_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  entity_version BIGINT NOT NULL CHECK (entity_version > 1),
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('user', 'agent', 'system')),
  actor_id TEXT NOT NULL,
  actor_snapshot_json JSONB NULL,
  from_position TEXT NULL,
  from_parent_message_id TEXT NULL,
  to_position TEXT NULL,
  to_parent_message_id TEXT NULL,
  target_kind TEXT NOT NULL CHECK (target_kind IN ('after', 'under', 'revert')),
  target_message_id TEXT NULL,
  reverted_move_id TEXT NULL,
  moved_children_json JSONB NULL,
  moved_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (space_id, move_id)
);
