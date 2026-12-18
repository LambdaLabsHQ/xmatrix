-- xmatrix:online-indexes
-- 1. `readRecentHarnessActions` (`machine_harness_action_recent_v2`) reads the
--    last 24 hours of owner-requested `harness_action` rows for one
--    `(owner_user_id, machine_id)` across all statuses. Existing indexes either
--    lead with `status` (`machine_daemon_commands_claim_idx`) or restrict to
--    `action = 'release'` (`machine_daemon_commands_harness_release_idx`), so
--    every call walked every historical command stored for the Machine
--    (3/3 calls >=500 ms, p50 3.16 s). Pairing `now()` with this partial index
--    turns the 24-hour window into a bounded O(log N) Index Cond.
-- 2. `content_object_holders_v1` (14/395 >=500 ms, p99 659 ms) and
--    `content_decision_ref_expire_batch_v1` (10/10 >=500 ms, p50 638 ms) probe
--    `data.content_refs` by `(space_id, child_object_id)` across all
--    generations (`generation = 0` and `generation > 0`). Existing
--    `content_refs_owner_object_idx` only covers `generation = 0`, and
--    `content_refs_generation_child_idx` leads with `root_set_id`, forcing
--    full-table scans when checking remaining holders.
CREATE INDEX CONCURRENTLY machine_daemon_commands_harness_action_idx
  ON data.machine_daemon_commands (owner_user_id, machine_id, created_at DESC, command_id DESC)
  WHERE command_type = 'harness_action';
CREATE INDEX CONCURRENTLY content_refs_space_child_object_idx
  ON data.content_refs (space_id, child_object_id, generation, root_set_id, ref_id);
