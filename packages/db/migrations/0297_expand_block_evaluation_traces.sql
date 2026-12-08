-- Expand-only table for block-level evaluation traces (Proof Terms),
-- keeping Agent execution work traces completely outside `data.messages`
-- (zero `sequence` consumption, zero pagination/unread/block-placement pollution).
--
-- Keyed by `(space_id, channel_id, evaluation_id)`. Multi-turn edits to the
-- same `subject_block_id` fold associatively into one row via Monoid upsert.
-- Identity / no-op evaluations carry `subject_block_id IS NULL`.
CREATE TABLE data.block_evaluation_traces (
  space_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  evaluation_id TEXT NOT NULL,
  subject_block_id TEXT,
  actor_instance_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running', 'settled')),
  turns_json JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(turns_json) = 'array'),
  total_duration_ms BIGINT NOT NULL DEFAULT 0 CHECK (total_duration_ms >= 0),
  action_count INTEGER NOT NULL DEFAULT 0 CHECK (action_count >= 0),
  added_lines INTEGER NOT NULL DEFAULT 0 CHECK (added_lines >= 0),
  removed_lines INTEGER NOT NULL DEFAULT 0 CHECK (removed_lines >= 0),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (space_id, channel_id, evaluation_id),
  CHECK (length(space_id) BETWEEN 1 AND 300),
  CHECK (length(channel_id) BETWEEN 1 AND 300),
  CHECK (length(evaluation_id) BETWEEN 1 AND 300),
  CHECK (subject_block_id IS NULL OR length(subject_block_id) BETWEEN 1 AND 300),
  CHECK (length(actor_instance_id) BETWEEN 1 AND 300),
  CHECK (length(actor_name) BETWEEN 1 AND 200),
  CHECK (updated_at >= created_at)
);
