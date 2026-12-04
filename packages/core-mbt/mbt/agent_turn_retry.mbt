/// Formally verified Hub model-capacity turn retry state machine.
///
/// State codes:
///   0 = waiting
///   1 = issued
///   2 = completed
///   3 = cancelled
///   4 = exhausted
///   5 = unsafe
///   6 = expired
///   7 = ineligible
///
/// Action codes for non-failed reports:
///   0 = completed
///   1 = cancelled

///|
#export_name("turn_retry_delay_ms")
pub fn turn_retry_delay_ms(used : Int) -> Int64 where {
  proof_require: used >= 0,
  proof_ensure: result => {
    if used == 0 {
      result == 5000L
    } else if used == 1 {
      result == 15000L
    } else if used == 2 {
      result == 30000L
    } else {
      result == 0L
    }
  },
} {
  if used == 0 {
    5000L
  } else if used == 1 {
    15000L
  } else if used == 2 {
    30000L
  } else {
    0L
  }
}

///|
#export_name("turn_retry_is_active")
pub fn turn_retry_is_active(state : Int) -> Bool where {
  proof_require: state >= 0 && state <= 7,
  proof_ensure: result => {
    if state == 0 {
      result == true
    } else if state == 1 {
      result == true
    } else {
      result == false
    }
  },
} {
  state == 0 || state == 1
}

///|
#export_name("turn_retry_failure_state")
pub fn turn_retry_failure_state(
  is_capacity : Bool,
  safe_to_continue : Bool,
  used : Int,
) -> Int where {
  proof_require: used >= 0 && used <= 3,
  proof_ensure: result => {
    if !is_capacity {
      result == 7
    } else if !safe_to_continue {
      result == 5
    } else if used >= 3 {
      result == 4
    } else {
      result == 0
    }
  },
} {
  if !is_capacity {
    7
  } else if !safe_to_continue {
    5
  } else if used >= 3 {
    4
  } else {
    0
  }
}

///|
#export_name("turn_retry_next_attempt")
pub fn turn_retry_next_attempt(next_state : Int, used : Int) -> Int where {
  proof_require: next_state >= 0 && next_state <= 7 && used >= 0 && used <= 3 && (next_state != 0 || used < 3),
  proof_ensure: result => {
    result >= used && result <= 3 && (if next_state == 0 { result == used + 1 } else { result == used })
  },
} {
  if next_state == 0 {
    used + 1
  } else {
    used
  }
}

///|
#export_name("turn_retry_terminal_action_state")
pub fn turn_retry_terminal_action_state(
  prev_state : Int,
  same_operation : Bool,
  action_code : Int,
) -> Int where {
  proof_require: prev_state >= 0 && prev_state <= 7 && action_code >= 0 && action_code <= 1,
  proof_ensure: result => {
    if !same_operation {
      result == prev_state
    } else if prev_state != 0 && prev_state != 1 {
      result == prev_state
    } else if action_code == 0 {
      result == 2
    } else {
      result == 3
    }
  },
} {
  if !same_operation {
    prev_state
  } else if prev_state != 0 && prev_state != 1 {
    prev_state
  } else if action_code == 0 {
    2
  } else {
    3
  }
}
