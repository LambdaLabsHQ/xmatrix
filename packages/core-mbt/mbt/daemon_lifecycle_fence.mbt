///|
/// Formally verified Machine Daemon spawn-outcome, stop-fence, owner-delete
/// permanence, and reborn session-key algebra.
///
/// Proved invariants (DL1-DL6) via Z3 (`moon prove`):
///   DL1. Stop-fence supremacy: a late `spawn_ok` on a `stopping` Run NEVER
///        restores `running` authority.
///   DL2. Recoverable spawn failure keeps the Run live and re-queues its
///        Launch (`launch_state = queued`) so daemon reconnect can mint a token.
///   DL3. Non-recoverable spawn failure transitions non-terminal Runs and
///        Launches to `failed`.
///   DL4. Owner delete is strictly permanent: once deleted, reborn and channel
///        access are forever forbidden (`allow_reborn == false`, `access_allowed == false`).
///   DL5. Failed daemon stop ALWAYS preserves `process_may_still_run == true`.
///   DL6. Reborn reuses a durable session key IFF `!is_deleted && has_prior_session_key && compatible_continuity`.

///|
/// Run status transition codes:
///   0 = unchanged
///   1 = running
///   2 = failed
///
/// Launch state codes:
///   0 = spawned
///   1 = queued  (recoverable retry)
///   2 = failed
pub(all) struct DaemonSpawnOutcome {
  run_status : Int
  launch_state : Int
}

///|
#export_name("daemon_spawn_outcome")
pub fn daemon_spawn_outcome(
  spawn_ok : Bool,
  recoverable_failure : Bool,
  run_stopping : Bool,
  run_terminal : Bool,
) -> DaemonSpawnOutcome where {
  // DL1: A stopping or terminal Run NEVER transitions to running on a late spawn_ok.
  proof_ensure: res => if run_terminal {
    res.run_status == 0
  } else if spawn_ok {
    res.run_status == (if run_stopping { 0 } else { 1 })
  } else if recoverable_failure {
    // DL2: Recoverable spawn failure keeps the Run live.
    res.run_status == 0
  } else {
    // DL3: Non-recoverable failure fails the Run.
    res.run_status == 2
  },
  proof_ensure: res => if spawn_ok {
    res.launch_state == 0
  } else if recoverable_failure {
    res.launch_state == 1
  } else {
    res.launch_state == 2
  },
} {
  let run_status = if run_terminal {
    0
  } else if spawn_ok {
    if run_stopping { 0 } else { 1 }
  } else if recoverable_failure {
    0
  } else {
    2
  }
  let launch_state = if spawn_ok {
    0
  } else if recoverable_failure {
    1
  } else {
    2
  }
  { run_status, launch_state }
}

///|
pub(all) struct InstanceDeletionFence {
  allow_reborn : Bool
  access_allowed : Bool
  process_may_still_run : Bool
}

///|
#export_name("instance_deletion_fence")
pub fn instance_deletion_fence(
  is_deleted : Bool,
  has_stop_failure : Bool,
) -> InstanceDeletionFence where {
  // DL4: Deleted Instances can NEVER be reborn and NEVER retain channel access.
  proof_ensure: res => if is_deleted {
    !res.allow_reborn && !res.access_allowed
  } else {
    res.allow_reborn && res.access_allowed
  },
  // DL5: Failed daemon stop ALWAYS preserves `process_may_still_run`.
  proof_ensure: res => res.process_may_still_run == has_stop_failure,
} {
  {
    allow_reborn: !is_deleted,
    access_allowed: !is_deleted,
    process_may_still_run: has_stop_failure,
  }
}

///|
#export_name("reborn_reuse_session_key")
pub fn reborn_reuse_session_key(
  is_deleted : Bool,
  has_prior_session_key : Bool,
  continuity_compatible : Bool,
) -> Bool where {
  // DL6: Durable session key is reused IFF not deleted, prior key exists, and continuity holds.
  proof_ensure: reuse => reuse == (!is_deleted &&
  has_prior_session_key &&
  continuity_compatible),
} {
  !is_deleted && has_prior_session_key && continuity_compatible
}
