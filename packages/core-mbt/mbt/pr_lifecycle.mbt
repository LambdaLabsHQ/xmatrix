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

///|
/// Declarative Redex vs Normal Form stratification for a GitHub fact slip.
///
/// Settled (terminal: merged, closed, released, passed workflow) entries collapse
/// into a single quiet disclosure row whenever:
///   - at least 2 settled entries exist (eliminates multi-row history pileup), OR
///   - at least 1 settled entry sits alongside 1+ live Redexes (spotlights live items).
/// A lone settled entry with 0 live Redexes renders directly as 1 row (no extra click).
#export_name("pr_slip_should_collapse_settled")
pub fn pr_slip_should_collapse_settled(
  settled_count : Int,
  live_count : Int,
) -> Bool where {
  proof_require: settled_count >= 0 && live_count >= 0,
  proof_ensure: res => if settled_count == 0 {
    !res
  } else if live_count == 0 {
    res == (settled_count >= 2)
  } else {
    res == true
  },
} {
  settled_count >= 2 || (settled_count >= 1 && live_count >= 1)
}

///|
/// Terminal monotonicity & live-Redex conservation for visible rows in a GitHub slip.
///
/// Always preserves every live Redex (`res >= live_count`) and never exceeds the
/// raw entry total (`res <= settled_count + live_count`). When settled entries
/// collapse, all settled entries compress to exactly 1 summary row (`live_count + 1`).
#export_name("pr_slip_visible_row_count")
pub fn pr_slip_visible_row_count(
  settled_count : Int,
  live_count : Int,
  settled_expanded : Bool,
) -> Int where {
  proof_require: settled_count >= 0 && settled_count <= 1000000 && live_count >= 0 && live_count <= 1000000,
  proof_ensure: res => res >= live_count && res <= settled_count + live_count,
  proof_ensure: res => if settled_expanded {
    res == settled_count + live_count
  } else if settled_count >= 2 || (settled_count >= 1 && live_count >= 1) {
    res == live_count + 1
  } else {
    res == settled_count + live_count
  },
} {
  if settled_expanded {
    settled_count + live_count
  } else if settled_count >= 2 || (settled_count >= 1 && live_count >= 1) {
    live_count + 1
  } else {
    settled_count + live_count
  }
}

///|
/// Causal host attachment slot for execution traces (`kind: "work"` and read-only
/// connector traces). Proves Total Trace Conservation & Non-Interference: whenever
/// ANY host block exists in the document, the trace attaches as a block-level proof
/// term (`1..4`) and NEVER takes a standalone main-stream row (`0`) nor is dropped.
///
/// Slot codes:
///   0 = standalone (iff the document has zero host blocks)
///   1 = attach_next_same_actor (attaches to the output block this work produced)
///   2 = attach_next_fact (attaches to the external fact slip this work produced)
///   3 = attach_prev_host (attaches to the preceding trigger/spec host block)
///   4 = attach_next_host (leading trace before a different-actor first host block)
#export_name("work_trace_attachment_slot")
pub fn work_trace_attachment_slot(
  has_next_same_actor : Bool,
  has_next_fact : Bool,
  has_prev_host : Bool,
  has_next_host : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 4,
  proof_ensure: res => (res == 0) ==
    (!has_next_same_actor && !has_next_fact && !has_prev_host && !has_next_host),
  proof_ensure: res => if has_next_same_actor {
    res == 1
  } else if has_next_fact {
    res == 2
  } else if has_prev_host {
    res == 3
  } else if has_next_host {
    res == 4
  } else {
    res == 0
  },
} {
  if has_next_same_actor {
    1
  } else if has_next_fact {
    2
  } else if has_prev_host {
    3
  } else if has_next_host {
    4
  } else {
    0
  }
}
