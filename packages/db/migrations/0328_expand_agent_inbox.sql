-- Expand-only table for durable Agent runtime inbox wakes and control
-- continuations, separating runtime coordination signals (switch continuations,
-- capacity retries, page co-write prompts, Norn end wakes, connector receipt
-- wakes, settings-ready wakes, and collaborator goal syncs) from Document Blocks.
CREATE TABLE data.agent_inbox (
  space_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  inbox_id TEXT NOT NULL,
  target_instance_id TEXT,
  wake_kind TEXT NOT NULL,
  source_block_id TEXT,
  body TEXT NOT NULL,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload_json) = 'object'),
  created_at TIMESTAMPTZ NOT NULL,
  acknowledged_at TIMESTAMPTZ,
  PRIMARY KEY (space_id, channel_id, inbox_id),
  CHECK (length(space_id) BETWEEN 1 AND 300),
  CHECK (length(channel_id) BETWEEN 1 AND 300),
  CHECK (length(inbox_id) BETWEEN 1 AND 300),
  CHECK (target_instance_id IS NULL OR length(target_instance_id) BETWEEN 1 AND 300),
  CHECK (length(wake_kind) BETWEEN 1 AND 160),
  CHECK (source_block_id IS NULL OR length(source_block_id) BETWEEN 1 AND 300),
  CHECK (acknowledged_at IS NULL OR acknowledged_at >= created_at)
);
