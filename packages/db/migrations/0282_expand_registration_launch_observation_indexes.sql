-- xmatrix:online-indexes
-- Launch candidate observations (`registration_launch_model_catalog_v9` and
-- `registration_launch_response_latency_v2`) previously probed every historical
-- `run_agent_registrations` row per candidate across `runs`, `instances`, and
-- `agent_launches`, plus a sequential scan of `agent_launches` for 30-day
-- response latency. These partial indexes keep each observation proportional to
-- recent or matching rows instead of total Space history.
CREATE INDEX CONCURRENTLY runs_startup_failure_finished_at_idx
  ON data.runs (finished_at DESC, run_id)
  WHERE status IN ('failed', 'exited') AND finished_at IS NOT NULL;

CREATE INDEX CONCURRENTLY runs_signed_out_signal_idx
  ON data.runs (run_id)
  WHERE metadata_json->'stopRequest' IS NULL
    AND metadata_json->'executionCancellation' IS NULL
    AND (metadata_json->'invocationProgress'->'operationFailure'->>'code' = 'harness_signed_out'
      OR metadata_json ? 'turnSignedOutAt');

CREATE INDEX CONCURRENTLY agent_launches_registration_replied_idx
  ON data.agent_launches (
    space_id,
    owner_user_id,
    machine_id,
    (spawn_payload_json->'registration'->'key'->>'harness'),
    first_reply_at DESC
  )
  INCLUDE (run_id)
  WHERE state = 'connected' AND first_reply_at IS NOT NULL;

CREATE INDEX CONCURRENTLY agent_launches_registration_connected_idx
  ON data.agent_launches (
    space_id,
    owner_user_id,
    machine_id,
    (spawn_payload_json->'registration'->'key'->>'harness'),
    connected_at DESC
  )
  INCLUDE (run_id, trigger_id, first_reply_at)
  WHERE connected_at IS NOT NULL;

CREATE INDEX CONCURRENTLY agent_launches_response_latency_idx
  ON data.agent_launches (
    (spawn_payload_json->'registration'->'key'->>'harness'),
    created_at DESC
  )
  INCLUDE (connected_at, first_reply_at)
  WHERE first_reply_at IS NOT NULL AND connected_at IS NOT NULL;
