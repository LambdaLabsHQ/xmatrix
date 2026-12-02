-- xmatrix:online-indexes
CREATE INDEX CONCURRENTLY message_moves_channel_message_idx
  ON data.message_moves (space_id, channel_id, message_id, entity_version DESC, moved_at DESC);
