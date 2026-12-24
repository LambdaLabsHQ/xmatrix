-- xmatrix:online-indexes
-- Online indexes targeting remaining production full-table sequential scans
-- confirmed by 2026-12-24 15.6-minute pg_stat dual-snapshot scan rates and
-- read-only EXPLAIN (ANALYZE, BUFFERS):
--
-- 1. `page_revisions_space_created_idx`:
--    `page_briefing_spans_v1` filters `space_id=$1 AND page_id=ANY($2::text[])
--    AND created_at >= $3 AND created_at < $4 AND created_at > now() - ...`
--    and aggregates `min(revision), max(revision), max(created_at)` per page.
--    Without a `(space_id, created_at)` index, `data.page_revisions` (258.5 MiB,
--    13.5k rows) fell back to a full `Seq Scan` (34.5 seq scans/hr, 473k rows/hr,
--    1,089 buffers per read). Indexing `(space_id, created_at DESC) INCLUDE
--    (page_id, revision)` serves the span window via an Index Only Scan without
--    competing with `page_revisions_pkey` for `(space_id, page_id)` lookups.
-- 2. `page_briefings_reader_done_updated_idx`:
--    `page_briefing_earlier_v3` filters `space_id=$1 AND reader_user_id=$2 AND
--    stretch_to - stretch_from = $4 - $3 AND stretch_to <= $4 AND state='done'
--    AND source_hash<>$5 ORDER BY updated_at DESC LIMIT 1`. Because `stretch_from`
--    is not equality-constrained, `page_briefings_reader_stretch_idx` saw 0 scans
--    while `data.page_briefings` took 30.7 seq scans/hr. Ordering by `updated_at DESC`
--    scoped to `WHERE state = 'done'` walks newest completed briefings until LIMIT 1.
-- 3. `app_gmail_notifications_pending_idx`:
--    `gmail_route_pending_v1` and `gmail_route_outbox_capacity_v1` filter
--    `route_id=$1 AND delivered_at IS NULL` with `ORDER BY message_id LIMIT 50` /
--    `LIMIT 201`. For a dominant route (~95% of rows), both custom and generic plans
--    chose `Seq Scan on app_gmail_notifications` (23.0 seq scans/hr, 32k rows/hr).
--    A partial index `WHERE delivered_at IS NULL` keeps pending lookups O(pending).
CREATE INDEX CONCURRENTLY page_revisions_space_created_idx
  ON data.page_revisions (space_id, created_at DESC)
  INCLUDE (page_id, revision);
CREATE INDEX CONCURRENTLY page_briefings_reader_done_updated_idx
  ON data.page_briefings (space_id, reader_user_id, updated_at DESC)
  WHERE state = 'done';
CREATE INDEX CONCURRENTLY app_gmail_notifications_pending_idx
  ON data.app_gmail_notifications (route_id, message_id)
  WHERE delivered_at IS NULL;
