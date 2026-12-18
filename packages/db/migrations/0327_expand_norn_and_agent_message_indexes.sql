-- xmatrix:online-indexes
-- Online indexes targeting the top remaining production index-read drivers
-- confirmed by 2026-12-18 read-only EXPLAIN (ANALYZE, BUFFERS) and the
-- post-#3682 15.7-minute pg_stat dual-snapshot scan rates:
--
-- 1. `norn_requests_space_channel_settled_idx`: `norn_requests_channel_settled_idx`
--    (0322) leads with `(channel_id, ...)`, omitting `space_id`. Under generic
--    prepared plans on skewed Spaces (`n_distinct = 5`, 99.7% in one Space),
--    `NORN_CHANNEL_DUE_SQL` / `instanceStays` predicates on `(space_id, channel_id)`
--    caused PostgreSQL to `BitmapAnd` `norn_requests_channel_settled_idx` with
--    `norn_requests_space_id_request_ref_key`, scanning every row of the Space
--    (6.81M index reads/hr across 18.2k scans/hr with only 14.8k heap fetches/hr).
--    Leading with `(space_id, channel_id, settled_at DESC, request_id)` eliminates
--    the `BitmapAnd`.
-- 2. `messages_channel_agent_text_sent_idx`: `page_message_edits_v6` `before`/`after`
--    probes filter `(space_id, channel_id, author_kind = 'agent', author_id,
--    message_kind = 'xmatrix.message.text', deleted_at IS NULL)` and order by
--    `sent_at`. Without a channel-scoped agent-text index, PostgreSQL `BitmapAnd`s
--    `messages_channel_history_idx` (6.91M index reads/hr) with
--    `messages_admin_metadata_idx` (3.59M index reads/hr, 0 heap fetches) and
--    sorts. Including `edited_at` serves both bounds via a 1-row Index Only Scan.
-- 3. `norn_programs_waiting_active_idx`: `norn_waiting_programs_v4` (3.9k calls/day)
--    filters `state = 'running' AND stop_reason IS NULL AND waits_json IS NOT NULL`
--    ordered by `program_id`, which matches ~1.4% of rows (~11 active watchers out
--    of 810 programs) but previously walked `norn_programs_channel_idx` across all
--    running programs (~144 rows / 91 buffers per call).
CREATE INDEX CONCURRENTLY norn_requests_space_channel_settled_idx
  ON data.norn_requests (space_id, channel_id, settled_at DESC, request_id);
CREATE INDEX CONCURRENTLY messages_channel_agent_text_sent_idx
  ON data.messages (space_id, channel_id, author_id, sent_at DESC)
  INCLUDE (edited_at)
  WHERE author_kind = 'agent' AND message_kind = 'xmatrix.message.text' AND deleted_at IS NULL;
CREATE INDEX CONCURRENTLY norn_programs_waiting_active_idx
  ON data.norn_programs (program_id)
  INCLUDE (space_id)
  WHERE state = 'running' AND stop_reason IS NULL AND waits_json IS NOT NULL;
