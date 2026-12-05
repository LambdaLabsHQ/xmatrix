///|
/// Formally verified Norn request authority, question validation, multi-block
/// start partition, and broke-handoff algebra.
///
/// Proved invariants (NR1-NR4) via Z3 (`moon prove`):
///   NR1. Request authority partition: ONLY an `open` request answered by its
///        exact matching principal (`holder_is_run == caller_is_run && matches`)
///        is admitted (200); wrong principal kind always gets 403; terminal
///        states never mutate (409 for Run endpoint, 404 for Human endpoint).
///   NR2. Question verb validation: `choose` strictly requires >= 2 distinct
///        options; `ask` and `confirm` are always structurally valid.
///   NR3. Multi-block partition: `started + failed == total_runnable`, partial
///        failures start every valid sibling, and zero started reports refusal.
///   NR4. Broke handoff bound: a user-killed Run never respawns; an unexpected
///        crash hands on at most once (`prior_handoffs == 0`).

///|
/// Request state codes:
///   0 = open
///   1 = completed
///   2 = cancelled
///   3 = expired
pub(all) struct NornAnswerGateDecision {
  admitted : Bool
  http_status : Int
}

///|
#export_name("norn_answer_gate")
pub fn norn_answer_gate(
  holder_is_run : Bool,
  caller_is_run : Bool,
  caller_matches_holder : Bool,
  state : Int,
) -> NornAnswerGateDecision where {
  proof_require: state >= 0 && state <= 3,
  // NR1a: Wrong principal kind ALWAYS returns 403 and is never admitted.
  proof_ensure: res => if (holder_is_run && !caller_is_run) ||
    (!holder_is_run && caller_is_run) {
    !res.admitted && res.http_status == 403
  } else if !caller_matches_holder {
    !res.admitted && res.http_status == 403
  } else if state != 0 {
    // NR1b: Closed requests never mutate (409 for Run endpoint, 404 for Human endpoint).
    !res.admitted && res.http_status == (if caller_is_run { 409 } else { 404 })
  } else {
    res.admitted && res.http_status == 200
  },
} {
  let kind_mismatch = (holder_is_run && !caller_is_run) ||
    (!holder_is_run && caller_is_run)
  if kind_mismatch || !caller_matches_holder {
    { admitted: false, http_status: 403 }
  } else if state != 0 {
    { admitted: false, http_status: if caller_is_run { 409 } else { 404 } }
  } else {
    { admitted: true, http_status: 200 }
  }
}

///|
/// Verb codes:
///   0 = ask
///   1 = confirm
///   2 = choose
#export_name("norn_question_ask_gate")
pub fn norn_question_ask_gate(
  verb : Int,
  distinct_options : Int,
) -> Bool where {
  proof_require: verb >= 0 && verb <= 2 && distinct_options >= 0,
  // NR2: `choose` requires at least 2 distinct options; `ask` and `confirm` are always valid.
  proof_ensure: ok => ok == (verb != 2 || distinct_options >= 2),
} {
  verb != 2 || distinct_options >= 2
}

///|
/// Outcome codes:
///   0 = all_failed      (no runnable blocks started; report refusal)
///   1 = partial_started (some started, some failed; report partial notice)
///   2 = all_started     (every runnable block started cleanly)
pub(all) struct NornMultiBlockPartition {
  started : Int
  failed : Int
  outcome : Int
}

///|
#export_name("norn_multi_block_partition")
pub fn norn_multi_block_partition(
  total_runnable : Int,
  failed_count : Int,
) -> NornMultiBlockPartition where {
  proof_require: total_runnable >= 1 &&
  failed_count >= 0 &&
  failed_count <= total_runnable,
  // NR3: Partition conservation and exact outcome classification.
  proof_ensure: res => res.started >= 0 &&
  res.failed == failed_count &&
  res.started + res.failed == total_runnable &&
  res.outcome == (if res.started == 0 {
    0
  } else if res.failed > 0 {
    1
  } else {
    2
  }),
} {
  let started = total_runnable - failed_count
  let outcome = if started == 0 { 0 } else if failed_count > 0 { 1 } else { 2 }
  { started, failed: failed_count, outcome }
}

///|
/// Broke handoff action codes:
///   0 = settle_broke_no_respawn (killed by user or already handed on once)
///   1 = hand_on_once            (unexpected crash, first retry)
#export_name("norn_broke_handoff_gate")
pub fn norn_broke_handoff_gate(
  prior_handoffs : Int,
  killed_by_user : Bool,
) -> Int where {
  proof_require: prior_handoffs >= 0,
  // NR4: User-killed runs NEVER respawn; unexpected crashes hand on at most once.
  proof_ensure: action => action == (if killed_by_user || prior_handoffs >= 1 {
    0
  } else {
    1
  }),
} {
  if killed_by_user || prior_handoffs >= 1 {
    0
  } else {
    1
  }
}
