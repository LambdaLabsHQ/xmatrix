-- xmatrix:online-indexes
-- Online indexes for durable per-summon dispatch claims and message edit alignment.
CREATE INDEX CONCURRENTLY message_summon_dispatches_channel_pending_idx
  ON data.message_summon_dispatches (channel_id, next_attempt_at, summon_id)
  WHERE state = 'pending';
CREATE INDEX CONCURRENTLY message_summon_dispatches_message_idx
  ON data.message_summon_dispatches (channel_id, message_id, selection_index);
