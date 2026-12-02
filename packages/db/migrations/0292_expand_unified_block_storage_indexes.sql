-- xmatrix:online-indexes
-- Online indexes for Phase 1 unified block storage tables (page:bdc4bf6c, r32).
CREATE INDEX CONCURRENTLY block_revisions_execution_idx ON data.block_revisions
  (space_id, block_id, source_execution_id, revision DESC)
  WHERE source_execution_id IS NOT NULL;
CREATE INDEX CONCURRENTLY container_blocks_position_idx ON data.container_blocks
  (space_id, container_id, position COLLATE "C" DESC, block_id COLLATE "C" DESC)
  WHERE removed_at IS NULL;
CREATE INDEX CONCURRENTLY container_blocks_parent_idx ON data.container_blocks
  (space_id, container_id, parent_block_id, position COLLATE "C" DESC, block_id COLLATE "C" DESC)
  WHERE parent_block_id IS NOT NULL AND removed_at IS NULL;
CREATE INDEX CONCURRENTLY container_blocks_block_idx ON data.container_blocks
  (space_id, block_id, container_id)
  WHERE removed_at IS NULL;
CREATE INDEX CONCURRENTLY container_revisions_checkpoint_idx ON data.container_revisions
  (space_id, container_id, revision DESC)
  WHERE order_checkpoint_json IS NOT NULL;
CREATE INDEX CONCURRENTLY container_block_events_container_idx ON data.container_block_events
  (space_id, container_id, occurred_at DESC, event_id);
CREATE INDEX CONCURRENTLY container_block_events_block_idx ON data.container_block_events
  (space_id, container_id, block_id, occurred_at DESC, event_id);
