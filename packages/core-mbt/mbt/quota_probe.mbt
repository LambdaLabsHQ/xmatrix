// Formal Routing Quota Probe refusal attribution, monotonic window merge,
// and clock-skew diagnostic bounding. Proved by Z3 via `moon prove`.
//
// Attribution mode codes:
//   0 = none, 1 = sole_candidate, 2 = sole_used_up,
//   3 = account_used_up, 4 = uniform_scope_used_up

///|
#export_name("quota_reset_matches")
pub fn quota_reset_matches(
  window_reset_ms : Int64,
  refusal_reset_ms : Int64,
) -> Bool where {
    proof_require: window_reset_ms >= 0L && window_reset_ms <= 4102444800000L,
    proof_require: refusal_reset_ms >= 0L && refusal_reset_ms <= 4102444800000L,
    proof_ensure: result => !(window_reset_ms == refusal_reset_ms) || result,
    proof_ensure: result => !result || (window_reset_ms - refusal_reset_ms <= 2000L && refusal_reset_ms - window_reset_ms <= 2000L),
} {
  let diff = if window_reset_ms >= refusal_reset_ms {
    window_reset_ms - refusal_reset_ms
  } else {
    refusal_reset_ms - window_reset_ms
  }
  diff <= 2000L
}

///|
#export_name("quota_merge_used_percent")
pub fn quota_merge_used_percent(
  incoming_used : Int,
  stored_used : Int,
  same_window : Bool,
) -> Int where {
    proof_require: incoming_used >= 0 && incoming_used <= 100,
    proof_require: stored_used >= 0 && stored_used <= 100,
    proof_ensure: result => result >= incoming_used && result <= 100,
    proof_ensure: result => !same_window || result >= stored_used,
    proof_ensure: result => same_window || result == incoming_used,
} {
  if same_window && stored_used > incoming_used {
    stored_used
  } else {
    incoming_used
  }
}

///|
#export_name("quota_refusal_attribution_mode")
pub fn quota_refusal_attribution_mode(
  wanted_unresolved : Bool,
  candidate_count : Int,
  used_up_count : Int,
  has_account_used_up : Bool,
  distinct_used_up_scopes : Int,
) -> Int where {
    proof_require: candidate_count >= 0,
    proof_require: used_up_count >= 0 && used_up_count <= candidate_count,
    proof_require: distinct_used_up_scopes >= 0,
    proof_ensure: result => result >= 0 && result <= 4,
    proof_ensure: result => !(wanted_unresolved || candidate_count == 0) || result == 0,
    proof_ensure: result => !(!wanted_unresolved && candidate_count == 1) || result == 1,
    proof_ensure: result => !(!wanted_unresolved && candidate_count > 1 && used_up_count == 1) || result == 2,
    proof_ensure: result => !(!wanted_unresolved && candidate_count > 1 && used_up_count > 1 && has_account_used_up) || result == 3,
    proof_ensure: result => !(!wanted_unresolved && candidate_count > 1 && used_up_count > 1 && !has_account_used_up && distinct_used_up_scopes > 1) || result == 0,
} {
  if wanted_unresolved || candidate_count == 0 {
    0
  } else if candidate_count == 1 {
    1
  } else if used_up_count == 1 {
    2
  } else if used_up_count > 1 && has_account_used_up {
    3
  } else if used_up_count > 1 && distinct_used_up_scopes == 1 {
    4
  } else {
    0
  }
}

///|
#export_name("quota_future_skew_sec")
pub fn quota_future_skew_sec(observed_ms : Int64, now_ms : Int64) -> Int64 where {
    proof_require: observed_ms >= 0L && observed_ms <= 4102444800000L,
    proof_require: now_ms >= 0L && now_ms <= 4102444800000L,
    proof_ensure: result => result >= 0L && result <= 604800L,
    proof_ensure: result => !(observed_ms <= now_ms) || result == 0L,
} {
  if observed_ms <= now_ms {
    0L
  } else {
    let diff = observed_ms - now_ms
    let sec = (diff + 999L) / 1000L
    if sec > 604800L {
      604800L
    } else {
      sec
    }
  }
}
