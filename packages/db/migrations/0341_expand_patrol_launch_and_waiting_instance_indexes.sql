-- xmatrix:online-indexes
-- Online indexes targeting remaining production full-table sequential scans
-- confirmed by 2026-12-21 16-minute pg_stat dual-snapshot scan rates and
-- read-only EXPLAIN (ANALYZE, BUFFERS):
--
-- 1. `registration_launch_actor_source_idx` (PlanetScale weekly #59):
--    `registration_launch_prior_intents_v1` checks
--    `WHERE actor_user_id=$1 AND channel_id=$2 AND source_message_id=$3`
--    including `aborted` intents, so it cannot use the partial unique index
--    `registration_launch_source_revision_idx` (`WHERE state <> 'aborted'`).
--    Both custom and generic plans fell back to a full sequential scan of
--    `data.registration_launch_intents` (10.6k rows / 1,888 buffers / ~15 MiB
--    per summon; 15 seq scans/hr and 41 MiB disk reads per 16 min in prod).
--    Scoping `WHERE source_message_id IS NOT NULL` omits the ~41% non-message
--    intents while matching strict equality `source_message_id=$3` under both
--    custom and generic plans and preserving `aborted` inclusion semantics.
-- 2. `instances_waiting_rest_reason_idx`:
--    `machine_waiting_instances_v2` (864 calls/day, 24 slow500, p99 600 ms)
--    filters `rest_state IN ('sleeping','interrupted') AND rest_reason=$3`
--    joined by `run_id`. Without an index on `rest_reason`, every machine
--    reconnect sequentially scanned all 6.9k rows of `data.instances`
--    (381 buffers) to find 0 rows in the common case.
-- 3. `page_links_open_discussions_idx`:
--    `page_open_discussions_v1` (`page.agents`) and
--    `registration_launch_writes_page_v1` filter
--    `space_id=$1 AND anchor_json IS NOT NULL AND resolved_at IS NULL`,
--    matching ~3 rows out of 17.9k (`0.02%`) via a full `Seq Scan` on
--    `data.page_links` (612 buffers). Leading with `(space_id, conversation_id,
--    page_id, last_seen_at DESC)` serves both Space-wide and conversation-scoped
--    probes via Index Only Scan.
CREATE INDEX CONCURRENTLY registration_launch_actor_source_idx
  ON data.registration_launch_intents (actor_user_id, channel_id, source_message_id)
  WHERE source_message_id IS NOT NULL;
CREATE INDEX CONCURRENTLY instances_waiting_rest_reason_idx
  ON data.instances (rest_reason, run_id)
  WHERE rest_state IN ('sleeping', 'interrupted') AND rest_reason IS NOT NULL;
CREATE INDEX CONCURRENTLY page_links_open_discussions_idx
  ON data.page_links (space_id, conversation_id, page_id, last_seen_at DESC)
  WHERE anchor_json IS NOT NULL AND resolved_at IS NULL;
