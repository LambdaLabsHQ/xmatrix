-- xmatrix:online-indexes
-- Online indexes targeting the top production slow queries and disk-read
-- drivers confirmed by 2026-12-18 read-only EXPLAIN (ANALYZE, BUFFERS) and
-- 15.8-minute pg_stat dual-snapshot scan rates (window cache hit 98.136%,
-- 3.78 GiB read in 15.8 min on PS-20 335 MiB shared_buffers):
--
-- 1. `messages_channel_live_timeline_idx`: `messages_channel_history_idx` lacks
--    `WHERE deleted_at IS NULL`, whereas `messages_channel_position_idx` carries
--    that predicate (ordered by `position`, not `timeline_sequence`). Under the
--    planner's 1-row estimate for `(space_id, channel_id)`, PG chose
--    `messages_channel_position_idx` + top-N heapsort for `ORDER BY
--    timeline_sequence DESC LIMIT 1` head probes, reading every live message in
--    each Channel (82 rows/ch in `page_conversations_v1`: 1,997 ms / 8,797
--    buffers, 254/410 slow500; 43 rows/ch in `channel_list_v13`: 1,570 ms /
--    4,721 buffers, 127 slow500; 500 rows/ch in `channel_catalog_page_flat_all_v26`:
--    479 ms / 23,836 buffers, 109 slow500; 22.8M index reads/hr total).
--    Matching the `WHERE deleted_at IS NULL` predicate in `timeline_sequence DESC`
--    order turns every head probe into a single-row bounded Index Scan.
-- 2. `content_refs_space_ref_idx`: `content_ref_existing_v1` (20/373 slow500,
--    444 ms / 1,025 shared reads) filters `(space_id, generation=0, ref_id)`
--    without `root_set_id`, scanning all leaf pages of `content_refs_pkey`.
-- 3. `message_attention_channel_message_user_idx`: `message_ask_append_witness_v1`
--    (36/309 slow500, 389 ms / 1,805 buffers) probes `(space_id, channel_id,
--    message_id)` with `subject_id LIKE 'user:%'` and `kind IN (...)`; existing
--    indexes lead with `subject_id`, scanning the whole Space's attention rows.
-- 4. `message_annotations_connector_receipt_expiry_idx`: eliminates the 136.8/hr
--    (1.49M rows/hr, 3,484 buffers/call) Seq Scan on `data.message_annotations`
--    in `content_app_results_next_v5`, `content_app_results_due_spaces_v1`, and
--    `message_app_retention_annotation_delete_batch_v1`.
-- 5. `app_connector_executions_expiry_idx`: accelerates
--    `content_app_results_execution_clear_v2` (81/941 slow500),
--    `content_app_results_next_v5`, and `content_app_results_due_spaces_v1`
--    without crossing `connection_id` in `app_connector_executions_admin_usage_idx`
--    or scanning backwards across unrelated providers in
--    `app_connector_executions_space_idx` (682k reads/hr).
-- 6. `registration_access_changes_pending_idx`: indexes the small set of
--    `reconcile_state = 'pending'` rows for `completeRegistrationAccessChanges`.
-- 7. `instances_channel_non_offline_idx`: indexes non-offline Instances per
--    Channel so `machine_lifecycle_snapshot_runs_v5` (84/4,015 slow500, 5,370
--    buffers) reads only live/non-offline candidates without scanning all
--    historical terminal Runs for the Channel.
CREATE INDEX CONCURRENTLY messages_channel_live_timeline_idx
  ON data.messages (space_id, channel_id, timeline_sequence DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX CONCURRENTLY content_refs_space_ref_idx
  ON data.content_refs (space_id, ref_id)
  WHERE generation = 0;
CREATE INDEX CONCURRENTLY message_attention_channel_message_user_idx
  ON data.message_attention (space_id, channel_id, message_id)
  WHERE subject_id LIKE 'user:%' AND kind IN ('mention', 'reply', 'broadcast');
CREATE INDEX CONCURRENTLY message_annotations_connector_receipt_expiry_idx
  ON data.message_annotations (space_id, namespace, ((payload_json -> 'connectorReceipt') ->> 'appId'), created_at, annotation_id)
  WHERE ((payload_json -> 'connectorReceipt') ->> 'appId') IS NOT NULL;
CREATE INDEX CONCURRENTLY app_connector_executions_expiry_idx
  ON data.app_connector_executions (space_id, provider_id, created_at, execution_id)
  WHERE status IN ('completed', 'failed', 'blocked')
    AND (result_summary IS NOT NULL OR reason IS NOT NULL);
CREATE INDEX CONCURRENTLY registration_access_changes_pending_idx
  ON data.registration_access_changes (created_at, space_id, owner_user_id, machine_id, harness, authority, revision)
  WHERE reconcile_state = 'pending';
CREATE INDEX CONCURRENTLY instances_channel_non_offline_idx
  ON data.instances (channel_id, run_id)
  WHERE status <> 'offline';
