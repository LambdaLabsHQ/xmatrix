-- xmatrix:online-indexes
-- Coordinator due-time checks (`agent_launch_channel_step_due_v8`, #1 application
-- query by total DB time at 1,476 s/day across 33.9k calls) evaluate
-- `NORN_CHANNEL_DUE_SQL`, which previously lacked `(channel_id, ...)` indexes on
-- settled/unreleased and delegated-away `data.norn_requests` rows and an
-- `(instance_id, ...)` covering index on `data.agent_message_executions`.
-- Production read-only EXPLAIN (ANALYZE, BUFFERS) confirmed three full Seq Scans
-- of `data.norn_requests` per call (4,464/hr, 8.02M rows/hr — #1 seq_scan table),
-- a 758-row Seq Scan of `data.norn_programs` + 1,516-loop PK probe inside
-- `instanceStays` (9,976 shared buffers per call), a full-Space scan of
-- `norn_requests_space_id_request_ref_key` (2.12M index reads/hr), and a full
-- Seq Scan of `data.agent_message_executions` (43.6k rows / 77 MiB) for
-- interrupted-turn abandonment checks (`runtime_execution_report_norn_request_v2`,
-- 30 calls >=500 ms/day, p99 596 ms). These four online indexes turn all of those
-- probes into bounded O(log N) Index / Index Only Scans.
CREATE INDEX CONCURRENTLY norn_requests_channel_settled_idx
  ON data.norn_requests (channel_id, settled_at DESC, request_id);
CREATE INDEX CONCURRENTLY norn_requests_channel_unreleased_idx
  ON data.norn_requests (channel_id, settled_at)
  WHERE settled_at IS NOT NULL AND released_at IS NULL;
CREATE INDEX CONCURRENTLY norn_requests_channel_delegated_away_idx
  ON data.norn_requests (channel_id, created_at)
  WHERE delegated_away_instance_id IS NOT NULL;
CREATE INDEX CONCURRENTLY agent_message_executions_instance_started_idx
  ON data.agent_message_executions (instance_id, started_at_millis DESC)
  INCLUDE (source_message_id, state);
