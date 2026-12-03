// Formal Collaborative Selection range normalization & reading-highlight phase algebra.
// Proved by Z3 via `moon prove`.
//
// Reading phase codes: 0 = expired, 1 = visible, 2 = fading

///|
pub struct NormalizedSelectionSpan {
  valid : Bool
  span_start : Int
  span_end : Int
}

///|
#export_name("selection_normalize_span")
pub fn selection_normalize_span(
  raw_start : Int,
  raw_end : Int,
  has_max : Bool,
  max_len : Int,
) -> NormalizedSelectionSpan where {
  proof_require: max_len >= 0,
  proof_ensure: res => if res.valid {
    res.span_start >= 0 && res.span_start < res.span_end
  } else {
    res.span_start == 0 && res.span_end == 0
  },
  proof_ensure: res => if res.valid && has_max { res.span_end <= max_len } else { true },
} {
  let lo = if raw_start < 0 { 0 } else { raw_start }
  let hi = if raw_end < 0 { 0 } else { raw_end }
  if lo >= hi {
    { valid: false, span_start: 0, span_end: 0 }
  } else if has_max {
    let cl_lo = if lo > max_len { max_len } else { lo }
    let cl_hi = if hi > max_len { max_len } else { hi }
    if cl_lo >= cl_hi {
      { valid: false, span_start: 0, span_end: 0 }
    } else {
      { valid: true, span_start: cl_lo, span_end: cl_hi }
    }
  } else {
    { valid: true, span_start: lo, span_end: hi }
  }
}

///|
#export_name("reading_selection_phase")
pub fn reading_selection_phase(
  elapsed_ms : Int64,
  duration_ms : Int64,
  fade_ms : Int64,
  reduced_motion : Bool,
) -> Int where {
  proof_require: duration_ms >= 0L && duration_ms <= 86400000L,
  proof_require: fade_ms >= 0L && fade_ms <= 86400000L,
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if elapsed_ms < 0L || elapsed_ms >= duration_ms { res == 0 } else { true },
  proof_ensure: res => if reduced_motion { res != 2 } else { true },
} {
  if elapsed_ms < 0L || elapsed_ms >= duration_ms {
    0
  } else if !reduced_motion && fade_ms > 0L {
    let fade_start = if duration_ms > fade_ms { duration_ms - fade_ms } else { 0L }
    if elapsed_ms >= fade_start {
      2
    } else {
      1
    }
  } else {
    1
  }
}
