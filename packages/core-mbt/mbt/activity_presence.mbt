// Formal Channel Activity provenance/budget and Working Presence live-frame
// verb & block-anchor priority algebra. Proved by Z3 via `moon prove`.
//
// Provenance codes: 0 = other, 1 = activity, 2 = system_fact
// Frame state codes: 0 = idle, 1 = thinking, 2 = writing, 3 = tool
// Derived verb codes: 0 = idle, 1 = thinking, 2 = writing, 3 = editing, 4 = tool
// Block anchor slot codes:
//   0 = none, 1 = explicit, 2 = edit, 3 = reply_writing,
//   4 = anchor, 5 = reply, 6 = work, 7 = reply_to

///|
#export_name("activity_is_agent_context")
pub fn activity_is_agent_context(provenance_code : Int) -> Bool where {
  proof_require: provenance_code >= 0 && provenance_code <= 2,
  proof_ensure: res => if provenance_code == 0 { !res } else { res },
} {
  provenance_code == 1 || provenance_code == 2
}

///|
#export_name("activity_work_diff_admits")
pub fn activity_work_diff_admits(
  step_diff_len : Int,
  prior_total_diff : Int,
  max_step_diff : Int,
  max_total_diff : Int,
) -> Bool where {
  proof_require: step_diff_len >= 0 && step_diff_len <= 1000000,
  proof_require: prior_total_diff >= 0 && prior_total_diff <= 1000000,
  proof_require: max_step_diff >= 1 && max_step_diff <= 1000000,
  proof_require: max_total_diff >= max_step_diff && max_total_diff <= 1000000,
  proof_ensure: res => if step_diff_len > max_step_diff { !res } else { true },
  proof_ensure: res => if prior_total_diff + step_diff_len > max_total_diff { !res } else { true },
  proof_ensure: res => if step_diff_len <= max_step_diff && prior_total_diff + step_diff_len <= max_total_diff { res } else { true },
} {
  step_diff_len <= max_step_diff && prior_total_diff + step_diff_len <= max_total_diff
}

///|
#export_name("working_presence_derived_verb")
pub fn working_presence_derived_verb(
  frame_state : Int,
  has_edit_id : Bool,
  has_anchor_id : Bool,
  has_reply_id : Bool,
) -> Int where {
  proof_require: frame_state >= 0 && frame_state <= 3,
  proof_ensure: res => res >= 0 && res <= 4,
  proof_ensure: res => if frame_state == 0 { res == 0 } else { true },
  proof_ensure: res => if frame_state == 1 { res == 1 } else { true },
  proof_ensure: res => if frame_state == 3 { res == 4 } else { true },
  proof_ensure: res => if frame_state == 2 && has_edit_id { res == 3 } else { true },
  proof_ensure: res => if frame_state == 2 && !has_edit_id && has_reply_id { res == 2 } else { true },
} {
  if frame_state == 3 {
    4
  } else if frame_state == 2 {
    if has_edit_id || (has_anchor_id && !has_reply_id) {
      3
    } else {
      2
    }
  } else if frame_state == 1 {
    1
  } else {
    0
  }
}

///|
#export_name("working_presence_block_anchor_slot")
pub fn working_presence_block_anchor_slot(
  has_explicit : Bool,
  has_edit : Bool,
  is_writing : Bool,
  has_reply : Bool,
  has_anchor : Bool,
  has_work : Bool,
  has_reply_to : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 7,
  proof_ensure: res => if has_explicit { res == 1 } else { true },
  proof_ensure: res => if !has_explicit && has_edit { res == 2 } else { true },
  proof_ensure: res => if !has_explicit && !has_edit && is_writing && has_reply { res == 3 } else { true },
  proof_ensure: res => if !has_explicit && !has_edit && !has_reply && !has_anchor && !has_work && !has_reply_to { res == 0 } else { true },
} {
  if has_explicit {
    1
  } else if has_edit {
    2
  } else if is_writing && has_reply {
    3
  } else if has_anchor {
    4
  } else if has_reply {
    5
  } else if has_work {
    6
  } else if has_reply_to {
    7
  } else {
    0
  }
}
