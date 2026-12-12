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

///|
pub struct FlowSelectionSpliceBounds {
  valid : Bool
  start : Int
  end : Int
  next_len : Int
  caret_offset : Int
}

///|
/// Clamps and validates a single-block selection deletion/replacement `[raw_start, raw_end)`
/// within a block of UTF-16 length `body_len`, proving exact resulting length and caret bounds.
#export_name("flow_block_selection_splice_bounds")
pub fn flow_block_selection_splice_bounds(
  body_len : Int,
  raw_start : Int,
  raw_end : Int,
  replacement_len : Int,
) -> FlowSelectionSpliceBounds where {
  proof_require: body_len >= 0 && body_len <= 1073741824,
  proof_require: replacement_len >= 0 && replacement_len <= 1048576,
  proof_ensure: res => if res.valid {
    res.start >= 0 &&
    res.start < res.end &&
    res.end <= body_len &&
    res.next_len == body_len - (res.end - res.start) + replacement_len &&
    res.caret_offset == res.start + replacement_len &&
    res.caret_offset <= res.next_len
  } else {
    res.start == 0 &&
    res.end == 0 &&
    res.next_len == body_len &&
    res.caret_offset == 0
  },
} {
  let lo = if raw_start < 0 {
    0
  } else if raw_start > body_len {
    body_len
  } else {
    raw_start
  }
  let hi = if raw_end < 0 {
    0
  } else if raw_end > body_len {
    body_len
  } else {
    raw_end
  }
  if lo >= hi {
    { valid: false, start: 0, end: 0, next_len: body_len, caret_offset: 0 }
  } else {
    let next_len = body_len - (hi - lo) + replacement_len
    { valid: true, start: lo, end: hi, next_len, caret_offset: lo + replacement_len }
  }
}

///|
pub struct FlowCrossBlockDeletePlan {
  valid : Bool
  first_start : Int
  last_end : Int
  should_merge : Bool
  keep_first : Bool
  keep_last : Bool
  caret_in_first : Bool
  caret_offset : Int
}

///|
/// Proves cross-block Flow selection deletion/replacement invariants:
/// - Never merges across a non-editable barrier (`has_middle_barrier => !should_merge`).
/// - Without a barrier, folds surviving suffix into the first block (`!keep_last`).
/// - Guarantees clamped boundary offsets and in-bounds caret placement.
#export_name("flow_cross_block_delete_plan")
pub fn flow_cross_block_delete_plan(
  first_len : Int,
  raw_first_start : Int,
  last_len : Int,
  raw_last_end : Int,
  has_middle_editable : Bool,
  has_middle_barrier : Bool,
  replacement_len : Int,
) -> FlowCrossBlockDeletePlan where {
  proof_require: first_len >= 0 && first_len <= 536870912,
  proof_require: last_len >= 0 && last_len <= 536870912,
  proof_require: replacement_len >= 0 && replacement_len <= 1048576,
  proof_ensure: res => res.first_start >= 0 && res.first_start <= first_len,
  proof_ensure: res => res.last_end >= 0 && res.last_end <= last_len,
  proof_ensure: res => !has_middle_barrier || !res.should_merge,
  proof_ensure: res => has_middle_barrier || !res.keep_last,
  proof_ensure: res => if !res.valid {
    !res.should_merge && !res.keep_first && !res.keep_last && !res.caret_in_first && res.caret_offset == 0
  } else if has_middle_barrier {
    !res.should_merge &&
    res.keep_first == (res.first_start + replacement_len > 0) &&
    res.keep_last == (last_len - res.last_end > 0) &&
    res.caret_in_first == res.keep_first &&
    res.caret_offset == (if res.keep_first { res.first_start + replacement_len } else { 0 })
  } else {
    res.keep_first == (res.first_start + replacement_len + (last_len - res.last_end) > 0) &&
    !res.keep_last &&
    res.should_merge == (res.keep_first && last_len - res.last_end > 0) &&
    res.caret_in_first == res.keep_first &&
    res.caret_offset == (if res.keep_first { res.first_start + replacement_len } else { 0 })
  },
} {
  let f_start = if raw_first_start < 0 {
    0
  } else if raw_first_start > first_len {
    first_len
  } else {
    raw_first_start
  }
  let l_end = if raw_last_end < 0 {
    0
  } else if raw_last_end > last_len {
    last_len
  } else {
    raw_last_end
  }
  let has_change = f_start < first_len || l_end > 0 || has_middle_editable
  if !has_change {
    {
      valid: false,
      first_start: f_start,
      last_end: l_end,
      should_merge: false,
      keep_first: false,
      keep_last: false,
      caret_in_first: false,
      caret_offset: 0,
    }
  } else if has_middle_barrier {
    let first_next = f_start + replacement_len
    let last_suffix = last_len - l_end
    let keep_first = first_next > 0
    let keep_last = last_suffix > 0
    {
      valid: true,
      first_start: f_start,
      last_end: l_end,
      should_merge: false,
      keep_first,
      keep_last,
      caret_in_first: keep_first,
      caret_offset: if keep_first { first_next } else { 0 },
    }
  } else {
    let last_suffix = last_len - l_end
    let merged_len = f_start + replacement_len + last_suffix
    let keep_first = merged_len > 0
    {
      valid: true,
      first_start: f_start,
      last_end: l_end,
      should_merge: keep_first && last_suffix > 0,
      keep_first,
      keep_last: false,
      caret_in_first: keep_first,
      caret_offset: if keep_first { f_start + replacement_len } else { 0 },
    }
  }
}
