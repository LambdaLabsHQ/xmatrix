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
