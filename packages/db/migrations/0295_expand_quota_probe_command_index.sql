-- xmatrix:online-indexes
-- Quota probe target selection (`registration_quota_probe_daemons_v9`) checks,
-- for each requested registration when `probedWithinMs` is set, whether a
-- `quota_probe` command was recently issued for `(owner_user_id, machine_id)`.
-- The existing claim and dispatch indexes lead with `status`, so that EXISTS
-- probe cannot bound `created_at` across statuses and walks every historical
-- command stored for the Machine (over 6,500 shared buffer hits per call on
-- the 2 GB origin, making it the top >=500 ms query at p95 ~1.26 s). This
-- partial index turns each recent-probe check into a bounded Index Only Scan
-- over actual `quota_probe` commands.
CREATE INDEX CONCURRENTLY machine_daemon_commands_quota_probe_idx
  ON data.machine_daemon_commands (owner_user_id, machine_id, created_at DESC)
  WHERE command_type = 'quota_probe';
