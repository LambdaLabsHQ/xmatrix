// Formal Instance Live Stream state transitions: sequence-gap clipping,
// stretch monotonicity, abandoned-reply fencing, and bounded work step slicing.
// Proved by Z3 via `moon prove`.
//
// Frame action codes:
//   0 = noop, 1 = clear_held, 2 = update_seq_only,
//   3 = settle_and_clear, 4 = apply_active

///|
#export_name("live_stream_frame_action")
pub fn live_stream_frame_action(
  reply_abandoned : Bool,
  has_held : Bool,
  held_other_reply : Bool,
  is_idle_no_reply : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 4,
  proof_ensure: res => if reply_abandoned && !has_held { res == 0 } else { true },
  proof_ensure: res => if reply_abandoned && has_held && held_other_reply { res == 2 } else { true },
  proof_ensure: res => if reply_abandoned && has_held && !held_other_reply { res == 1 } else { true },
  proof_ensure: res => if !reply_abandoned && is_idle_no_reply && !has_held { res == 0 } else { true },
  proof_ensure: res => if !reply_abandoned && is_idle_no_reply && has_held { res == 3 } else { true },
  proof_ensure: res => if !reply_abandoned && !is_idle_no_reply { res == 4 } else { true },
} {
  if reply_abandoned {
    if !has_held {
      0
    } else if held_other_reply {
      2
    } else {
      1
    }
  } else if is_idle_no_reply {
    if !has_held {
      0
    } else {
      3
    }
  } else {
    4
  }
}

///|
#export_name("live_stream_has_seq_gap")
pub fn live_stream_has_seq_gap(
  has_held : Bool,
  prev_seq : Int64,
  next_seq : Int64,
) -> Bool where {
  proof_require: prev_seq >= 0L && prev_seq <= 4102444800000L,
  proof_require: next_seq >= 0L && next_seq <= 4102444800000L,
  proof_ensure: res => if !has_held { !res } else if next_seq == prev_seq + 1L { !res } else { res },
} {
  has_held && next_seq != prev_seq + 1L
}

///|
#export_name("live_stream_is_clipped")
pub fn live_stream_is_clipped(
  has_gap : Bool,
  same_segment : Bool,
  prev_clipped : Bool,
) -> Bool where {
  proof_ensure: res => if has_gap { res } else if same_segment && prev_clipped { res } else { !res },
} {
  has_gap || (same_segment && prev_clipped)
}

///|
#export_name("live_stream_is_new_stretch")
pub fn live_stream_is_new_stretch(
  has_named : Bool,
  same_as_current : Bool,
  same_as_ended : Bool,
) -> Bool where {
  proof_ensure: res => if !has_named || same_as_current || same_as_ended { !res } else { res },
} {
  has_named && !same_as_current && !same_as_ended
}

///|
#export_name("live_stream_step_slice_start")
pub fn live_stream_step_slice_start(total_len : Int, max_steps : Int) -> Int where {
  proof_require: total_len >= 0,
  proof_require: max_steps >= 1,
  proof_ensure: res => res >= 0 && res <= total_len && total_len - res <= max_steps,
  proof_ensure: res => if total_len <= max_steps { res == 0 } else { total_len - res == max_steps },
} {
  if total_len > max_steps {
    total_len - max_steps
  } else {
    0
  }
}
