///|
/// Formally verified Machine Run startup failure notice, wake-cutoff, and
/// silent-machine verdict algebra.
///
/// Proved invariants (SF1-SF3) via Z3 (`moon prove`):
///   SF1. Notice placement & deduplication: a summoned Run ALWAYS answers on
///        its summon chip (never posts a duplicate channel message); held
///        session failures deduplicate by Instance, all others by Run.
///   SF2. Auto-wake termination fence: a `wrapper_startup_failed` exit on an
///        established Instance ALWAYS transitions to `wake_failed` and strictly
///        forbids further automatic wakes.
///   SF3. Silent-machine cutoff vs connected-Agent immunity: a connected Agent
///        is NEVER failed regardless of unanswered spawn deliveries; an
///        unconnected start fails as `machine_not_answering` IFF `attempts >= 3`.

///|
/// Target codes:
///   0 = channel_message (unsummoned Run; posts one channel notice)
///   1 = summon_chip     (summoned Run; records one note on its summon chip)
///
/// Dedupe scope codes:
///   0 = run
///   1 = instance (HARNESS_SESSION_IN_USE)
pub(all) struct StartupNoticePlan {
  target : Int
  dedupe_scope : Int
  post_channel_message : Bool
}

///|
#export_name("startup_notice_plan")
pub fn startup_notice_plan(
  has_source_message : Bool,
  is_held_session : Bool,
) -> StartupNoticePlan where {
  // SF1: Summoned runs answer on their summon chip and never emit a second channel message.
  proof_ensure: res => res.post_channel_message == !has_source_message,
  proof_ensure: res => res.target == (if has_source_message { 1 } else { 0 }),
  proof_ensure: res => res.dedupe_scope == (if is_held_session { 1 } else { 0 }),
} {
  {
    target: if has_source_message { 1 } else { 0 },
    dedupe_scope: if is_held_session { 1 } else { 0 },
    post_channel_message: !has_source_message,
  }
}

///|
/// Rest state codes:
///   0 = none
///   1 = interrupted
///   2 = sleeping
///   3 = wake_failed
///   4 = stopped
pub(all) struct StartupFailureWakeDecision {
  next_rest_state : Int
  allow_auto_wake : Bool
}

///|
#export_name("startup_failure_wake_gate")
pub fn startup_failure_wake_gate(
  is_wrapper_startup_failed : Bool,
  prior_rest_state : Int,
) -> StartupFailureWakeDecision where {
  proof_require: prior_rest_state >= 0 && prior_rest_state <= 4,
  // SF2: wrapper_startup_failed ALWAYS enters wake_failed (3) and strictly forbids automatic wake.
  proof_ensure: res => if is_wrapper_startup_failed {
    res.next_rest_state == 3 && !res.allow_auto_wake
  } else {
    res.next_rest_state == prior_rest_state &&
    res.allow_auto_wake == (prior_rest_state == 1 || prior_rest_state == 2)
  },
} {
  if is_wrapper_startup_failed {
    { next_rest_state: 3, allow_auto_wake: false }
  } else {
    {
      next_rest_state: prior_rest_state,
      allow_auto_wake: prior_rest_state == 1 || prior_rest_state == 2,
    }
  }
}

///|
/// Verdict codes:
///   0 = keep_live              (Agent connected; daemon silence cannot fail it)
///   1 = retry_delivery         (not connected, attempts < 3)
///   2 = fail_not_answering     (not connected, attempts >= 3)
pub(all) struct UnansweredStartVerdict {
  verdict : Int
  emit_notice : Bool
}

///|
#export_name("unanswered_start_verdict")
pub fn unanswered_start_verdict(
  attempts : Int,
  agent_connected : Bool,
) -> UnansweredStartVerdict where {
  proof_require: attempts >= 0,
  // SF3a: Connected Agent is NEVER failed and NEVER emits a startup failure notice.
  proof_ensure: res => if agent_connected {
    res.verdict == 0 && !res.emit_notice
  } else if attempts >= 3 {
    // SF3b: Unconnected start fails after 3 deliveries and emits notice.
    res.verdict == 2 && res.emit_notice
  } else {
    res.verdict == 1 && !res.emit_notice
  },
} {
  if agent_connected {
    { verdict: 0, emit_notice: false }
  } else if attempts >= 3 {
    { verdict: 2, emit_notice: true }
  } else {
    { verdict: 1, emit_notice: false }
  }
}
