// Formal GitHub PR & Workflow Run fact block state machine.
// Proved by Z3 via `moon prove`.
//
// PR state codes:
//   0 = open, 1 = ci_running, 2 = ci_failed, 3 = ci_passed,
//   4 = merged, 5 = closed, 6 = released
// Review state codes:
//   0 = none, 1 = pending_review, 2 = approved, 3 = changes_requested
// Workflow group state codes:
//   0 = running, 1 = passed, 2 = failed, 3 = cancelled
// Workflow entry status codes:
//   0 = running, 1 = passed, 2 = failed, 3 = cancelled, 4 = handed_off

///|
#export_name("gh_pr_is_settled")
pub fn gh_pr_is_settled(state : Int) -> Bool where {
    proof_require: state >= 0 && state <= 6,
    proof_ensure: result => result == (state >= 4),
} {
  state >= 4
}

///|
#export_name("gh_pr_next_state_ci_running")
pub fn gh_pr_next_state_ci_running(prior : Int) -> Int where {
    proof_require: prior >= 0 && prior <= 6,
    proof_ensure: result => result >= 0 && result <= 6,
    proof_ensure: result => !(prior >= 4) || result == prior,
    proof_ensure: result => !(prior < 4) || result == 1,
} {
  if prior >= 4 {
    prior
  } else {
    1
  }
}

///|
#export_name("gh_pr_next_state_ci_settled")
pub fn gh_pr_next_state_ci_settled(prior : Int, failed : Bool) -> Int where {
    proof_require: prior >= 0 && prior <= 6,
    proof_ensure: result => result >= 0 && result <= 6,
    proof_ensure: result => !(prior >= 4) || result == prior,
    proof_ensure: result => !(prior < 4 && failed) || result == 2,
    proof_ensure: result => !(prior < 4 && !failed) || result == 3,
} {
  if prior >= 4 {
    prior
  } else if failed {
    2
  } else {
    3
  }
}

///|
#export_name("gh_pr_next_state_closed")
pub fn gh_pr_next_state_closed(prior : Int, merged : Bool) -> Int where {
    proof_require: prior >= 0 && prior <= 6,
    proof_ensure: result => result >= 4 && result <= 6,
    proof_ensure: result => !(prior == 6) || result == 6,
    proof_ensure: result => !(prior != 6 && merged) || result == 4,
    proof_ensure: result => !(prior != 6 && !merged) || result == 5,
} {
  if prior == 6 {
    6
  } else if merged {
    4
  } else {
    5
  }
}

///|
#export_name("gh_pr_ci_should_alert")
pub fn gh_pr_ci_should_alert(failed : Bool, same_sha : Bool) -> Bool where {
    proof_ensure: result => !result || (failed && !same_sha),
    proof_ensure: result => !(failed && !same_sha) || result,
} {
  failed && !same_sha
}

///|
#export_name("gh_pr_ci_is_terminal")
pub fn gh_pr_ci_is_terminal(failed : Bool, same_sha : Bool) -> Bool where {
    proof_ensure: result => failed || result,
    proof_ensure: result => !(failed && same_sha) || !result,
    proof_ensure: result => !(failed && !same_sha) || result,
} {
  !failed || !same_sha
}

///|
#export_name("gh_pr_effective_pending_count")
pub fn gh_pr_effective_pending_count(pr_state : Int, raw_pending : Int) -> Int where {
    proof_require: pr_state >= 0 && pr_state <= 6,
    proof_require: raw_pending >= 0,
    proof_ensure: result => result >= 0,
    proof_ensure: result => !(pr_state >= 4) || result == 0,
    proof_ensure: result => !(pr_state < 4) || result == raw_pending,
} {
  if pr_state >= 4 {
    0
  } else {
    raw_pending
  }
}

///|
#export_name("gh_pr_effective_review_state")
pub fn gh_pr_effective_review_state(
  pr_state : Int,
  prior_review : Int,
  pending_count : Int,
  explicit_review : Int,
) -> Int where {
    proof_require: pr_state >= 0 && pr_state <= 6,
    proof_require: prior_review >= 0 && prior_review <= 3,
    proof_require: pending_count >= 0,
    proof_require: explicit_review >= 0 && explicit_review <= 3,
    proof_ensure: result => result >= 0 && result <= 3,
    proof_ensure: result => !(pr_state >= 4) || result == prior_review,
    proof_ensure: result => !(pr_state < 4 && pending_count > 0) || result == 3,
    proof_ensure: result => !(pr_state < 4 && pending_count == 0 && explicit_review > 0) || result == explicit_review,
    proof_ensure: result => !(pr_state < 4 && pending_count == 0 && explicit_review == 0 && prior_review == 3) || result == 1,
} {
  if pr_state >= 4 {
    prior_review
  } else if pending_count > 0 {
    3
  } else if explicit_review > 0 {
    explicit_review
  } else if prior_review == 3 {
    1
  } else {
    prior_review
  }
}

///|
#export_name("gh_workflow_group_state")
pub fn gh_workflow_group_state(
  active_count : Int,
  running_count : Int,
  failed_count : Int,
  passed_count : Int,
) -> Int where {
    proof_require: active_count >= 0,
    proof_require: running_count >= 0,
    proof_require: failed_count >= 0,
    proof_require: passed_count >= 0,
    proof_ensure: result => result >= 0 && result <= 3,
    proof_ensure: result => !(active_count == 0) || result == 3,
    proof_ensure: result => !(active_count > 0 && running_count > 0) || result == 0,
    proof_ensure: result => !(active_count > 0 && running_count == 0 && failed_count > 0) || result == 2,
    proof_ensure: result => !(active_count > 0 && running_count == 0 && failed_count == 0 && passed_count > 0) || result == 1,
} {
  if active_count == 0 {
    3
  } else if running_count > 0 {
    0
  } else if failed_count > 0 {
    2
  } else if passed_count > 0 {
    1
  } else {
    3
  }
}

///|
#export_name("gh_workflow_should_alert")
pub fn gh_workflow_should_alert(is_failed : Bool, same_key : Bool) -> Bool where {
    proof_ensure: result => !result || (is_failed && !same_key),
    proof_ensure: result => !(is_failed && !same_key) || result,
} {
  is_failed && !same_key
}

///|
#export_name("gh_workflow_is_terminal")
pub fn gh_workflow_is_terminal(status : Int, same_key : Bool) -> Bool where {
    proof_require: status >= 0 && status <= 4,
    proof_ensure: result => !(status == 0 || status == 4) || !result,
    proof_ensure: result => !(status == 1 || status == 3) || result,
    proof_ensure: result => !(status == 2 && same_key) || !result,
    proof_ensure: result => !(status == 2 && !same_key) || result,
} {
  if status == 1 || status == 3 {
    true
  } else if status == 2 {
    !same_key
  } else {
    false
  }
}
