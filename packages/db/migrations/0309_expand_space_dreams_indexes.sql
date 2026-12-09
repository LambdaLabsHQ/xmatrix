-- xmatrix:online-indexes
-- Online indexes for `data.space_dreams` latest-run and scheduled-due queries.
CREATE INDEX CONCURRENTLY space_dreams_space_scope_started_idx
  ON data.space_dreams (space_id, scope, started_at DESC);
