-- xmatrix:online-indexes
-- Cross-machine `text_task` watermark queries (`machine_control_text_task_watermark_v2`)
-- probe in-flight (`pending`/`leased`) and latest `completed` `text_task` commands by
-- `(owner_user_id, machine_id, status)` and `command_id` prefix across up to 64
-- candidate Machines. The existing `machine_daemon_commands_claim_idx` leads with
-- `created_at` across all command types, so channels without a prior `text_task` walk
-- every completed command stored for each Machine (32,969 shared buffers / 1.12 s per
-- call on the 452 MiB production table, making it the top >=500 ms query at p95 1.54 s,
-- p99 4.18 s). This partial covering index turns both probes into bounded O(log N)
-- Index Only Scans under both custom and generic prepared plans regardless of database
-- collation.
CREATE INDEX CONCURRENTLY machine_daemon_commands_text_task_idx
  ON data.machine_daemon_commands (
    owner_user_id,
    machine_id,
    status,
    command_id COLLATE "C",
    created_at DESC
  )
  INCLUDE (completed_at, expires_at)
  WHERE command_type = 'text_task';
