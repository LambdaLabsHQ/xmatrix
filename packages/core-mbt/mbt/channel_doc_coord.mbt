///|
/// Verified continuous-document coordinate algebra for blockless Channel addressing.
///
/// Maps character offsets and patch ranges `[patch_start, patch_end)` over a continuous
/// Markdown document onto underlying storage chunks `[chunk_start, chunk_start + chunk_len]`
/// with proved bounds, monotonicity, and zero cross-chunk overlap or drift.

///|
pub(all) struct ChannelDocCharSpan {
  span_start : Int
  span_end : Int
}

///|
/// Clamps an arbitrary character cursor/selection range `(raw_start, raw_end)` into
/// `[0, body_len]` while preserving `0 <= span_start <= span_end <= body_len`.
#export_name("channel_doc_clamp_char_span")
pub fn channel_doc_clamp_char_span(
  body_len : Int,
  raw_start : Int,
  raw_end : Int,
) -> ChannelDocCharSpan where {
  proof_require: body_len >= 0,
  proof_ensure: res => res.span_start >= 0 &&
    res.span_start <= res.span_end &&
    res.span_end <= body_len,
  proof_ensure: res => if raw_start < 0 {
    res.span_start == 0
  } else if raw_start > body_len {
    res.span_start == body_len
  } else {
    res.span_start == raw_start
  },
  proof_ensure: res => if raw_end < res.span_start {
    res.span_end == res.span_start
  } else if raw_end > body_len {
    res.span_end == body_len
  } else {
    res.span_end == raw_end
  },
} {
  let span_start = if raw_start < 0 {
    0
  } else if raw_start > body_len {
    body_len
  } else {
    raw_start
  }
  let span_end = if raw_end < span_start {
    span_start
  } else if raw_end > body_len {
    body_len
  } else {
    raw_end
  }
  { span_start, span_end }
}

///|
/// Projects a continuous-document character offset `doc_offset` into a chunk's local
/// offset `[0, chunk_len]` without underflow or overflow.
#export_name("channel_doc_local_offset")
pub fn channel_doc_local_offset(
  doc_offset : Int,
  chunk_start : Int,
  chunk_len : Int,
) -> Int where {
  proof_require: chunk_start >= 0 && chunk_len >= 0,
  proof_ensure: res => res >= 0 && res <= chunk_len,
  proof_ensure: res => if doc_offset < chunk_start {
    res == 0
  } else if doc_offset > chunk_start + chunk_len {
    res == chunk_len
  } else {
    res == doc_offset - chunk_start
  },
} {
  let chunk_end = chunk_start + chunk_len
  if doc_offset < chunk_start {
    0
  } else if doc_offset > chunk_end {
    chunk_len
  } else {
    doc_offset - chunk_start
  }
}

///|
/// Chunk participation role in a continuous-document patch `[patch_start, patch_end)`:
///   0 = untouched
///   1 = single_chunk (patch fits wholly inside this chunk)
///   2 = cross_first (prefix `[0..local_start)` + replacement; absorbs trailing chunks)
///   3 = cross_middle (strictly inside patch; subsumed)
///   4 = cross_last (suffix `[local_end..chunk_len)` merged onto first chunk, then subsumed)
pub(all) struct ChannelDocChunkPatchSlice {
  role : Int
  local_start : Int
  local_end : Int
}

///|
/// Computes one storage chunk's exact local slice and mutation role for a continuous
/// document patch `[patch_start, patch_end)`.
#export_name("channel_doc_patch_chunk_slice")
pub fn channel_doc_patch_chunk_slice(
  chunk_start : Int,
  chunk_len : Int,
  patch_start : Int,
  patch_end : Int,
) -> ChannelDocChunkPatchSlice where {
  proof_require: chunk_start >= 0 && chunk_len >= 0 && patch_start >= 0 && patch_end >= patch_start,
  proof_ensure: res => res.role >= 0 &&
    res.role <= 4 &&
    res.local_start >= 0 &&
    res.local_start <= res.local_end &&
    res.local_end <= chunk_len,
  proof_ensure: res => if res.role == 1 {
    res.local_start == patch_start - chunk_start &&
    res.local_end == patch_end - chunk_start
  } else if res.role == 2 {
    res.local_start == patch_start - chunk_start && res.local_end == chunk_len
  } else if res.role == 3 {
    res.local_start == 0 && res.local_end == chunk_len
  } else if res.role == 4 {
    res.local_start == 0 && res.local_end == patch_end - chunk_start
  } else {
    res.local_start == 0 && res.local_end == 0
  },
} {
  let chunk_end = chunk_start + chunk_len
  if patch_start == patch_end {
    if patch_start >= chunk_start && patch_start <= chunk_end {
      let local_pos = patch_start - chunk_start
      { role: 1, local_start: local_pos, local_end: local_pos }
    } else {
      { role: 0, local_start: 0, local_end: 0 }
    }
  } else if patch_end < chunk_start || patch_start > chunk_end {
    { role: 0, local_start: 0, local_end: 0 }
  } else if patch_start >= chunk_start && patch_end <= chunk_end {
    {
      role: 1,
      local_start: patch_start - chunk_start,
      local_end: patch_end - chunk_start,
    }
  } else if patch_start >= chunk_start && patch_end > chunk_end {
    {
      role: 2,
      local_start: patch_start - chunk_start,
      local_end: chunk_len,
    }
  } else if patch_start < chunk_start && patch_end > chunk_end {
    { role: 3, local_start: 0, local_end: chunk_len }
  } else {
    {
      role: 4,
      local_start: 0,
      local_end: patch_end - chunk_start,
    }
  }
}

///|
/// Normalized directed document range preserving anchor/focus direction while
/// clamping `[range_start, range_end)` safely into `[0, total_chars]`.
pub(all) struct ChannelDocDirectedRange {
  clamped_anchor : Int
  clamped_focus : Int
  range_start : Int
  range_end : Int
  is_backwards : Bool
}

///|
#export_name("channel_doc_directed_range")
pub fn channel_doc_directed_range(
  total_chars : Int,
  raw_anchor : Int,
  raw_focus : Int,
) -> ChannelDocDirectedRange where {
  proof_require: total_chars >= 0,
  proof_ensure: res => res.clamped_anchor >= 0 &&
    res.clamped_anchor <= total_chars &&
    res.clamped_focus >= 0 &&
    res.clamped_focus <= total_chars &&
    res.range_start >= 0 &&
    res.range_start <= res.range_end &&
    res.range_end <= total_chars,
  proof_ensure: res => if raw_anchor < 0 {
    res.clamped_anchor == 0
  } else if raw_anchor > total_chars {
    res.clamped_anchor == total_chars
  } else {
    res.clamped_anchor == raw_anchor
  },
  proof_ensure: res => if raw_focus < 0 {
    res.clamped_focus == 0
  } else if raw_focus > total_chars {
    res.clamped_focus == total_chars
  } else {
    res.clamped_focus == raw_focus
  },
  proof_ensure: res => res.is_backwards == (res.clamped_anchor > res.clamped_focus) &&
    (if res.is_backwards {
      res.range_start == res.clamped_focus && res.range_end == res.clamped_anchor
    } else {
      res.range_start == res.clamped_anchor && res.range_end == res.clamped_focus
    }),
} {
  let clamped_anchor = if raw_anchor < 0 {
    0
  } else if raw_anchor > total_chars {
    total_chars
  } else {
    raw_anchor
  }
  let clamped_focus = if raw_focus < 0 {
    0
  } else if raw_focus > total_chars {
    total_chars
  } else {
    raw_focus
  }
  let is_backwards = clamped_anchor > clamped_focus
  let range_start = if is_backwards { clamped_focus } else { clamped_anchor }
  let range_end = if is_backwards { clamped_anchor } else { clamped_focus }
  { clamped_anchor, clamped_focus, range_start, range_end, is_backwards }
}

///|
/// Validates a window-pinned document token against the loaded snapshot:
///   0 = match
///   1 = revision_conflict
///   2 = window_mismatch (same revision, different window bounds or length)
#export_name("channel_doc_window_token_matches")
pub fn channel_doc_window_token_matches(
  actual_rev : Int,
  expected_rev : Int,
  actual_total_chars : Int,
  expected_total_chars : Int,
  first_block_matches : Bool,
  last_block_matches : Bool,
) -> Int where {
  proof_require: actual_rev >= 0 &&
    expected_rev >= 0 &&
    actual_total_chars >= 0 &&
    expected_total_chars >= 0,
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if actual_rev != expected_rev {
    res == 1
  } else if actual_total_chars != expected_total_chars ||
    !first_block_matches ||
    !last_block_matches {
    res == 2
  } else {
    res == 0
  },
} {
  if actual_rev != expected_rev {
    1
  } else if actual_total_chars != expected_total_chars ||
    !first_block_matches ||
    !last_block_matches {
    2
  } else {
    0
  }
}

///|
/// Partition-invariant span merge decision for replacing `[patch_start, patch_end)`
/// with a string of length `rep_len` inside touched chunks covering `[span_start, span_end)`.
/// When `merged_len == 0` while neighboring chunks survive, expands left (preferred)
/// or right so unselected `\n\n` separators are never silently dropped on re-projection.
pub(all) struct ChannelDocMergePlan {
  merged_len : Int
  expand_left : Bool
  expand_right : Bool
  applied_start : Int
  applied_end : Int
  next_total_chars : Int
}

///|
#export_name("channel_doc_merge_span_bounds")
pub fn channel_doc_merge_span_bounds(
  total_chars : Int,
  span_start : Int,
  span_end : Int,
  patch_start : Int,
  patch_end : Int,
  rep_len : Int,
  has_prev_chunk : Bool,
  has_next_chunk : Bool,
) -> ChannelDocMergePlan where {
  proof_require: total_chars >= 0 &&
    total_chars <= 100000000 &&
    rep_len >= 0 &&
    rep_len <= 100000000 &&
    span_start >= 0 &&
    span_start <= patch_start &&
    patch_start <= patch_end &&
    patch_end <= span_end &&
    span_end <= total_chars,
  proof_ensure: res => res.merged_len ==
      (patch_start - span_start) + rep_len + (span_end - patch_end) &&
    res.merged_len >= 0 &&
    res.applied_start == patch_start &&
    res.applied_end == patch_start + rep_len &&
    res.applied_start <= res.applied_end &&
    res.next_total_chars == total_chars - (patch_end - patch_start) + rep_len &&
    res.next_total_chars >= 0 &&
    res.expand_left == (res.merged_len == 0 && has_prev_chunk) &&
    res.expand_right ==
      (res.merged_len == 0 && !has_prev_chunk && has_next_chunk) &&
    !(res.expand_left && res.expand_right),
} {
  let merged_len = (patch_start - span_start) + rep_len + (span_end - patch_end)
  let expand_left = merged_len == 0 && has_prev_chunk
  let expand_right = merged_len == 0 && !has_prev_chunk && has_next_chunk
  let applied_start = patch_start
  let applied_end = patch_start + rep_len
  let next_total_chars = total_chars - (patch_end - patch_start) + rep_len
  {
    merged_len,
    expand_left,
    expand_right,
    applied_start,
    applied_end,
    next_total_chars,
  }
}
