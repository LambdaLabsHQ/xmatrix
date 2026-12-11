-- Watermark so completed one-shot page Norn fence retirement is O(due) and
-- never re-scans already-handled rows (avoids LIMIT starvation).
SET LOCAL lock_timeout = '5s';
ALTER TABLE data.norn_programs ADD COLUMN IF NOT EXISTS retired_from_page_at TIMESTAMPTZ;
