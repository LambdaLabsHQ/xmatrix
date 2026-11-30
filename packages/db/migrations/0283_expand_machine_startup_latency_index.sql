-- xmatrix:online-indexes
-- Launch routing reads each offered machine's latest connected launches of a
-- harness, in any Space, for its median startup time
-- (`registration_launch_startup_latency_v1`). The index keeps that read to the
-- rows of one machine and harness, newest first.
CREATE INDEX CONCURRENTLY agent_launches_machine_startup_latency_idx
  ON data.agent_launches (
    owner_user_id,
    machine_id,
    (spawn_payload_json->'registration'->'key'->>'harness'),
    created_at DESC
  )
  INCLUDE (connected_at, command_durable_at, prepared_at)
  WHERE connected_at IS NOT NULL;
