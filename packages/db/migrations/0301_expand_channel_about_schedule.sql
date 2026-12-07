-- Expand-only scheduling watermark for debounced Channel About (title + summary)
-- updates on `data.channel_content_counters`. `about_due_at` is read by the
-- per-channel coordinator (`RelayPostgresAgentLaunchChannel`) so appends,
-- in-place edits and Agent turn completions coalesce without polling or extra DOs.
ALTER TABLE data.channel_content_counters
  ADD COLUMN IF NOT EXISTS about_due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS about_dirty_since TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS about_schedule_version BIGINT DEFAULT 0;

ALTER TABLE data.channel_content_counters
  ADD CONSTRAINT channel_content_counters_about_schedule_version_check
  CHECK (about_schedule_version IS NULL OR about_schedule_version >= 0) NOT VALID;
