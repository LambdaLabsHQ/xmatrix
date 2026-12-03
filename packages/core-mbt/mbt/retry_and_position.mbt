// Formal Base62 Page-Position Midpoint & Interactive Fetch Retry Policy.
// Proved by Z3 via `moon prove`.

///|
/// Returns the midpoint digit strictly between `a` and `b` when `b - a > 1`,
/// or `-1` when adjacent digits require descending to the next position.
#export_name("page_pos_midpoint")
pub fn page_pos_midpoint(a : Int, b : Int) -> Int where {
  proof_require: a >= 0 && a <= 62,
  proof_require: b >= 0 && b <= 62,
  proof_ensure: res => if b - a > 1 { res > a && res < b } else { res == -1 },
} {
  if b - a > 1 {
    (a + b) / 2
  } else {
    -1
  }
}

///|
/// Bounded interactive fetch retry delay (ms): 400, 1200, 1800.
#export_name("retry_backoff_ms")
pub fn retry_backoff_ms(attempt : Int) -> Int where {
  proof_require: attempt >= 1,
  proof_ensure: res => res >= 400 && res <= 1800,
  proof_ensure: res => if attempt == 1 { res == 400 } else if attempt == 2 { res == 1200 } else { res == 1800 },
} {
  if attempt == 1 {
    400
  } else if attempt == 2 {
    1200
  } else {
    1800
  }
}

///|
/// Decides whether an interactive workspace fetch response should retry.
/// Never retries ok responses, Retry-After backpressure, non-transient errors,
/// or after reaching `max_attempts`.
#export_name("retry_response_should_retry")
pub fn retry_response_should_retry(
  ok : Bool,
  defers_retry : Bool,
  attempt : Int,
  max_attempts : Int,
  is_transient : Bool,
) -> Bool where {
  proof_require: attempt >= 1,
  proof_require: max_attempts >= 1,
  proof_ensure: res => if ok || defers_retry || attempt >= max_attempts || !is_transient { !res } else { res },
} {
  !ok && !defers_retry && attempt < max_attempts && is_transient
}
