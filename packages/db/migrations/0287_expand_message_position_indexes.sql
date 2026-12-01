-- xmatrix:online-indexes
-- Online indexes for document-order reads (`order=position`) and one-level
-- parent-child block lookups (`under:<messageId>` / `after:<messageId>`).
-- Effective position falls back to `lpad(timeline_sequence::text, 19, '0')`
-- so existing rows with `position IS NULL` sort in exact timeline order with
-- zero backfill writes.
CREATE INDEX CONCURRENTLY messages_channel_position_idx ON data.messages
  (space_id, channel_id, (COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C") DESC, (message_id COLLATE "C") DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX CONCURRENTLY messages_channel_parent_idx ON data.messages
  (space_id, channel_id, parent_message_id, (COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C") DESC, (message_id COLLATE "C") DESC)
  WHERE parent_message_id IS NOT NULL AND deleted_at IS NULL;
