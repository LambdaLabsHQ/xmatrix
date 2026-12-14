-- xmatrix:online-indexes
-- Partial index for the hourly completed page-Norn fence retirement pass.
CREATE INDEX CONCURRENTLY norn_programs_retire_due_idx
  ON data.norn_programs (updated_at, space_id, page_id, page_name)
  WHERE page_id IS NOT NULL
    AND state = 'completed'
    AND stop_reason IS NULL
    AND retired_from_page_at IS NULL;
