-- xmatrix:online-indexes
-- Online partial index for discovering channels with a scheduled Channel About refresh.
CREATE INDEX CONCURRENTLY channel_content_counters_about_due_idx
  ON data.channel_content_counters (channel_id)
  WHERE about_due_at IS NOT NULL;
