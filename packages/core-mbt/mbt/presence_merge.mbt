// Formal Instance Presence merge, durable Run lifecycle transitions, and
// Mention read-cursor monotonicity. Proved by Z3 via `moon prove`.
//
// Fixes real NaN timestamp overwrite bug in `instance-presence-merge.ts`:
// malformed update timestamps can never overwrite valid `connectedAt`/`lastSeenAt`.
//
// Run status codes:
//   0 = starting, 1 = running, 2 = stopping,
//   3 = stopped, 4 = failed, 5 = exited, 6 = completed
// Mention read state codes:
//   0 = unknown, 1 = unread, 2 = read

///|
#export_name("presence_report_applies")
pub fn presence_report_applies(
  update_offline_no_rest : Bool,
  current_last_seen_valid : Bool,
  current_last_seen_ms : Int64,
  update_last_seen_valid : Bool,
  update_last_seen_ms : Int64,
) -> Bool where {
    proof_ensure: result => !update_offline_no_rest || result,
    proof_ensure: result => !(current_last_seen_valid && update_last_seen_valid && !update_offline_no_rest && update_last_seen_ms >= current_last_seen_ms) || result,
    proof_ensure: result => !(current_last_seen_valid && update_last_seen_valid && !update_offline_no_rest && update_last_seen_ms < current_last_seen_ms) || !result,
} {
  if update_offline_no_rest {
    true
  } else {
    let cur = if current_last_seen_valid { current_last_seen_ms } else { 0L }
    let upd = if update_last_seen_valid { update_last_seen_ms } else { 0L }
    upd >= cur
  }
}

///|
/// Returns true when `current` timestamp should be kept as the earlier birth clock.
/// Never chooses an invalid (NaN) timestamp over a valid one.
#export_name("presence_keep_earlier_ts")
pub fn presence_keep_earlier_ts(
  current_valid : Bool,
  current_ms : Int64,
  update_valid : Bool,
  update_ms : Int64,
) -> Bool where {
    proof_ensure: result => !(current_valid && !update_valid) || result,
    proof_ensure: result => !(!current_valid && update_valid) || !result,
    proof_ensure: result => !(current_valid && update_valid && current_ms <= update_ms) || result,
    proof_ensure: result => !(current_valid && update_valid && current_ms > update_ms) || !result,
} {
  if current_valid && !update_valid {
    true
  } else if !current_valid && update_valid {
    false
  } else if !current_valid && !update_valid {
    true
  } else {
    current_ms <= update_ms
  }
}

///|
/// Returns true when `current` timestamp should be kept as the later lastSeenAt.
/// Never chooses an invalid (NaN) timestamp over a valid one.
#export_name("presence_keep_later_ts")
pub fn presence_keep_later_ts(
  current_valid : Bool,
  current_ms : Int64,
  update_valid : Bool,
  update_ms : Int64,
) -> Bool where {
    proof_ensure: result => !(current_valid && !update_valid) || result,
    proof_ensure: result => !(!current_valid && update_valid) || !result,
    proof_ensure: result => !(current_valid && update_valid && current_ms >= update_ms) || result,
    proof_ensure: result => !(current_valid && update_valid && current_ms < update_ms) || !result,
} {
  if current_valid && !update_valid {
    true
  } else if !current_valid && update_valid {
    false
  } else if !current_valid && !update_valid {
    true
  } else {
    current_ms >= update_ms
  }
}

///|
#export_name("run_transition_valid")
pub fn run_transition_valid(from_status : Int, to_status : Int) -> Bool where {
    proof_require: from_status >= 0 && from_status <= 6,
    proof_require: to_status >= 0 && to_status <= 6,
    proof_ensure: result => !(from_status >= 3) || !result,
    proof_ensure: result => !(from_status == to_status) || !result,
    proof_ensure: result => !(from_status == 0 && to_status == 6) || !result,
} {
  if from_status == 0 {
    to_status >= 1 && to_status <= 5
  } else if from_status == 1 {
    to_status >= 2 && to_status <= 6
  } else if from_status == 2 {
    to_status >= 3 && to_status <= 5
  } else {
    false
  }
}

///|
#export_name("mention_read_state")
pub fn mention_read_state(
  unresolved : Bool,
  server_state : Int,
  has_msg_seq : Bool,
  has_member_map : Bool,
  has_member_seq : Bool,
  member_seq : Int64,
  msg_seq : Int64,
) -> Int where {
    proof_require: server_state >= 0 && server_state <= 2,
    proof_ensure: result => result >= 0 && result <= 2,
    proof_ensure: result => if unresolved { result == 0 } else { true },
    proof_ensure: result => if !unresolved && server_state > 0 { result == server_state } else { true },
    proof_ensure: result => if !unresolved && server_state == 0 {
      if !has_msg_seq || !has_member_map { result == 0 } else if !has_member_seq { result == 1 } else { true }
    } else {
      true
    },
} {
  if unresolved {
    0
  } else if server_state > 0 {
    server_state
  } else if !has_msg_seq || !has_member_map {
    0
  } else if !has_member_seq {
    1
  } else if member_seq >= msg_seq {
    2
  } else {
    1
  }
}

///|
#export_name("member_read_cursor_advance")
pub fn member_read_cursor_advance(
  has_prior : Bool,
  prior_seq : Int64,
  incoming_seq : Int64,
) -> Int64 where {
    proof_require: prior_seq >= 0L,
    proof_require: incoming_seq >= 0L,
    proof_ensure: result => result >= incoming_seq,
    proof_ensure: result => !has_prior || result >= prior_seq,
} {
  if has_prior && prior_seq > incoming_seq {
    prior_seq
  } else {
    incoming_seq
  }
}
