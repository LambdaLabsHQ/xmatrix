///|
/// Verified Pull Request lifecycle status ranking and review-state algebra.
///
/// Review state codes:
///   0 = none / unset
///   1 = pending_review
///   2 = changes_requested
///   3 = approved
///   4 = settled
///
/// Verdict codes:
///   0 = comment_or_unknown (never overwrites or promotes existing review state)
///   1 = approved
///   2 = changes_requested
///   3 = dismissed
///
/// Lifecycle status codes:
///   0 = opened, 1 = ci_failed, 2 = ci_passed, 3 = merged, 4 = closed, 5 = released

///|
#export_name("pr_review_next_state")
pub fn pr_review_next_state(prev_state : Int, verdict_code : Int) -> Int where {
  proof_require: prev_state >= 0 && prev_state <= 4,
  proof_ensure: res => res >= 0 && res <= 4,
  // Comment-only or unrecognized verdicts NEVER promote or mutate previous review state.
  proof_ensure: res => if verdict_code != 1 && verdict_code != 2 && verdict_code != 3 {
    res == prev_state
  } else if verdict_code == 1 {
    res == 3
  } else if verdict_code == 2 {
    res == 2
  } else {
    res == 1
  },
} {
  if verdict_code == 1 {
    3
  } else if verdict_code == 2 {
    2
  } else if verdict_code == 3 {
    1
  } else {
    prev_state
  }
}

///|
/// Badge kind codes:
///   0 = none (settled)
///   1 = changes_requested_with_count (non-settled && pending_count > 0)
///   2 = pending_review
///   3 = changes_requested
///   4 = approved
#export_name("pr_review_badge_kind")
pub fn pr_review_badge_kind(review_state : Int, pending_count : Int) -> Int where {
  proof_require: review_state >= 1 && review_state <= 4,
  proof_require: pending_count >= 0,
  proof_ensure: res => res >= 0 && res <= 4,
  proof_ensure: res => if review_state == 4 {
    res == 0
  } else if pending_count > 0 {
    res == 1
  } else {
    res >= 2 && res <= 4
  },
} {
  if review_state == 4 {
    0
  } else if pending_count > 0 {
    1
  } else if review_state == 1 {
    2
  } else if review_state == 2 {
    3
  } else {
    4
  }
}

///|
#export_name("pr_is_terminal_status")
pub fn pr_is_terminal_status(status_code : Int) -> Bool where {
  proof_ensure: res => res == (status_code >= 3 && status_code <= 5),
} {
  status_code >= 3 && status_code <= 5
}

///|
#export_name("pr_status_rank")
pub fn pr_status_rank(status_code : Int) -> Int where {
  proof_require: status_code >= 0 && status_code <= 5,
  proof_ensure: res => res >= 1 && res <= 4,
  proof_ensure: res => if status_code == 0 {
    res == 1
  } else if status_code == 1 || status_code == 2 {
    res == 2
  } else if status_code == 3 || status_code == 4 {
    res == 3
  } else {
    res == 4
  },
} {
  if status_code == 0 {
    1
  } else if status_code == 1 || status_code == 2 {
    2
  } else if status_code == 3 || status_code == 4 {
    3
  } else {
    4
  }
}
