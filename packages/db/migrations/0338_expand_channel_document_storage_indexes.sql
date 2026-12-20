-- xmatrix:online-indexes
-- Online indexes for unified Channel document blocks and cross-source comments.
CREATE INDEX CONCURRENTLY channel_document_blocks_channel_pos_idx
  ON data.channel_document_blocks (space_id, channel_id, position COLLATE "C", block_id COLLATE "C")
  WHERE archived_at IS NULL;
CREATE INDEX CONCURRENTLY channel_document_blocks_legacy_seq_idx
  ON data.channel_document_blocks (space_id, channel_id, legacy_sequence)
  WHERE legacy_sequence IS NOT NULL;
CREATE INDEX CONCURRENTLY document_comments_channel_idx
  ON data.document_comments (space_id, channel_id, created_at, comment_id);
CREATE INDEX CONCURRENTLY document_comments_anchor_idx
  ON data.document_comments (space_id, channel_id, anchor_block_id);
