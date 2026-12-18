-- xmatrix:online-indexes
-- Online indexes for `data.agent_inbox` pending wake reads per channel and target Instance.
CREATE INDEX CONCURRENTLY agent_inbox_channel_created_idx
  ON data.agent_inbox (space_id, channel_id, created_at ASC, inbox_id);
CREATE INDEX CONCURRENTLY agent_inbox_target_pending_idx
  ON data.agent_inbox (space_id, channel_id, target_instance_id, created_at ASC, inbox_id)
  WHERE acknowledged_at IS NULL;
