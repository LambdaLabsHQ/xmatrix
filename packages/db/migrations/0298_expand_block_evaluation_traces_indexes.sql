-- xmatrix:online-indexes
-- Online indexes for `data.block_evaluation_traces` channel and subject-block reads.
CREATE INDEX CONCURRENTLY block_evaluation_traces_channel_updated_idx
  ON data.block_evaluation_traces (space_id, channel_id, updated_at DESC, evaluation_id);
CREATE INDEX CONCURRENTLY block_evaluation_traces_subject_idx
  ON data.block_evaluation_traces (space_id, channel_id, subject_block_id, updated_at DESC)
  WHERE subject_block_id IS NOT NULL;
