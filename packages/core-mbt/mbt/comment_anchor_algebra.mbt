///|
/// Verified unified comment anchoring, slot conservation, and Page in-place
/// comment lifecycle algebra. Proved by Z3 via `moon prove`.
///
/// Covers the 4 mathematical invariants shared by Channel and Page comments:
///   1. `comment_ast_run_map_range`: AST raw-offset to rendered-offset overlap
///      projection NEVER collapses a non-empty overlap into an empty/out-of-bounds
///      range, and preserves exact 1:1 offsets whenever `raw_len == text_len`.
///   2. `comment_pick_nearest_occurrence`: disambiguating repeated quotes picks
///      the strictly nearest offset to the persisted anchor (with deterministic
///      earlier-offset tie-breaking) and never oscillates on equal positions.
///   3. `comment_slot_placement_decision`: every hosted comment receives a concrete
///      render mount (Zero-Silent-Drop Conservation), and whenever a valid
///      textblock passage match exists it is strictly pinned inline (No-Jump-To-Bottom).
///   4. `page_comment_transition`: in-place replies NEVER create a Channel,
///      ONLY explicit unpromoted `promote` ("拆出频道") creates a Channel,
///      status changes strictly require `can_edit`, and direct resolve / escape
///      hatch cleanly terminates without spawning a Channel.

///|
const COMMENT_MAX_OFFSET : Int = 100_000_000

///|
const COMMENT_MAX_OFFSET_64 : Int64 = 100_000_000L

///|
const COMMENT_MAX_SPAN_LEN_64 : Int64 = 10_000_000L

///|
pub(all) struct CommentMappedSpan {
  hit : Bool
  span_start : Int64
  span_end : Int64
}

///|
/// Projects a raw Markdown comment range `[raw_start, raw_end)` onto one AST
/// visible text run `[run_raw_start, run_raw_end) -> [run_rendered_start, run_rendered_end)`.
#export_name("comment_ast_run_map_range")
pub fn comment_ast_run_map_range(
  raw_start : Int64,
  raw_end : Int64,
  run_raw_start : Int64,
  run_raw_end : Int64,
  run_rendered_start : Int64,
  run_rendered_end : Int64,
) -> CommentMappedSpan where {
  proof_require: raw_start >= 0L && raw_end >= raw_start && raw_end <= COMMENT_MAX_OFFSET_64,
  proof_require: run_raw_start >= 0L && run_raw_end >= run_raw_start && run_raw_end <= COMMENT_MAX_OFFSET_64,
  proof_require: run_raw_end - run_raw_start <= COMMENT_MAX_SPAN_LEN_64,
  proof_require: run_rendered_start >= 0L && run_rendered_end >= run_rendered_start && run_rendered_end <= COMMENT_MAX_OFFSET_64,
  proof_require: run_rendered_end - run_rendered_start <= COMMENT_MAX_SPAN_LEN_64,
  proof_ensure: res => if res.hit {
    res.span_start >= run_rendered_start &&
    res.span_start < res.span_end &&
    res.span_end <= run_rendered_end &&
    raw_start < run_raw_end &&
    raw_end > run_raw_start &&
    run_rendered_end > run_rendered_start
  } else {
    res.span_start == 0L && res.span_end == 0L
  },
  proof_ensure: res => if raw_end > raw_start &&
    run_raw_end > run_raw_start &&
    run_rendered_end > run_rendered_start &&
    raw_start < run_raw_end &&
    raw_end > run_raw_start {
    res.hit
  } else {
    !res.hit
  },
  proof_ensure: res => if res.hit &&
    run_raw_end - run_raw_start == run_rendered_end - run_rendered_start {
    res.span_start == (if raw_start > run_raw_start {
      run_rendered_start + (raw_start - run_raw_start)
    } else {
      run_rendered_start
    }) &&
    res.span_end == (if raw_end < run_raw_end {
      run_rendered_start + (raw_end - run_raw_start)
    } else {
      run_rendered_end
    })
  } else {
    true
  },
} {
  let text_len = run_rendered_end - run_rendered_start
  let raw_len = run_raw_end - run_raw_start
  if raw_end <= raw_start ||
    text_len <= 0L ||
    raw_len <= 0L ||
    run_raw_end <= raw_start ||
    run_raw_start >= raw_end {
    { hit: false, span_start: 0L, span_end: 0L }
  } else {
    let overlap_start = if raw_start > run_raw_start { raw_start } else { run_raw_start }
    let overlap_end = if raw_end < run_raw_end { raw_end } else { run_raw_end }
    let raw_local_start = overlap_start - run_raw_start
    let raw_local_end = overlap_end - run_raw_start
    let unclamped_start = if overlap_start <= run_raw_start {
      0L
    } else if raw_len == text_len {
      raw_local_start
    } else {
      (raw_local_start * text_len) / raw_len
    }
    let local_start = if unclamped_start < 0L {
      0L
    } else if unclamped_start >= text_len {
      text_len - 1L
    } else {
      unclamped_start
    }
    let unclamped_end = if overlap_end >= run_raw_end {
      text_len
    } else if raw_len == text_len {
      raw_local_end
    } else {
      (raw_local_end * text_len + raw_len - 1L) / raw_len
    }
    let local_end = if unclamped_end <= local_start {
      local_start + 1L
    } else if unclamped_end > text_len {
      text_len
    } else {
      unclamped_end
    }
    {
      hit: true,
      span_start: run_rendered_start + local_start,
      span_end: run_rendered_start + local_end,
    }
  }
}

///|
fn abs_diff(a : Int, b : Int) -> Int where {
  proof_require: a >= 0 && a <= COMMENT_MAX_OFFSET,
  proof_require: b >= 0 && b <= COMMENT_MAX_OFFSET,
  proof_ensure: res => res >= 0 && (if a >= b { res == a - b } else { res == b - a }),
} {
  if a >= b {
    a - b
  } else {
    b - a
  }
}

///|
/// Returns `true` iff `candidate_start` is strictly closer to `target_start`
/// than `best_start` (breaking equal-distance ties toward the earlier offset).
#export_name("comment_pick_nearest_occurrence")
pub fn comment_pick_nearest_occurrence(
  target_start : Int,
  best_start : Int,
  candidate_start : Int,
) -> Bool where {
  proof_require: target_start >= 0 && target_start <= COMMENT_MAX_OFFSET,
  proof_require: best_start >= 0 && best_start <= COMMENT_MAX_OFFSET,
  proof_require: candidate_start >= 0 && candidate_start <= COMMENT_MAX_OFFSET,
  proof_ensure: res => if candidate_start == best_start { !res } else { true },
  proof_ensure: res => res == (
    (if candidate_start >= target_start { candidate_start - target_start } else { target_start - candidate_start }) <
    (if best_start >= target_start { best_start - target_start } else { target_start - best_start }) ||
    (
      (if candidate_start >= target_start { candidate_start - target_start } else { target_start - candidate_start }) ==
      (if best_start >= target_start { best_start - target_start } else { target_start - best_start }) &&
      candidate_start < best_start
    )
  ),
} {
  let dist_best = abs_diff(best_start, target_start)
  let dist_cand = abs_diff(candidate_start, target_start)
  if dist_cand < dist_best {
    true
  } else if dist_cand == dist_best && candidate_start < best_start {
    true
  } else {
    false
  }
}

///|
/// Placement mode codes: 1 = inline_passage (pinned under selected textblock),
/// 2 = end_fallback (anchored at `doc_end` so hosted comments never vanish).
pub(all) struct CommentSlotPlacement {
  mode : Int
  widget_pos : Int
  highlight_from : Int
  highlight_to : Int
}

///|
/// Decides exact inline-passage vs end-fallback mounting for a hosted comment
/// inside a ProseMirror editor (`useLiveBlockComments`).
#export_name("comment_slot_placement_decision")
pub fn comment_slot_placement_decision(
  has_inline_range : Bool,
  from_pos : Int,
  to_pos : Int,
  in_textblock : Bool,
  textblock_after : Int,
  doc_end : Int,
) -> CommentSlotPlacement where {
  proof_require: doc_end >= 0 && doc_end <= COMMENT_MAX_OFFSET,
  proof_require: from_pos >= 0 && from_pos <= COMMENT_MAX_OFFSET,
  proof_require: to_pos >= 0 && to_pos <= COMMENT_MAX_OFFSET,
  proof_require: textblock_after >= 0 && textblock_after <= doc_end,
  proof_ensure: res => res.mode == 1 || res.mode == 2,
  proof_ensure: res => res.widget_pos >= 0 && res.widget_pos <= doc_end,
  proof_ensure: res => if has_inline_range && in_textblock && from_pos < to_pos && to_pos <= doc_end {
    res.mode == 1 &&
    res.widget_pos == textblock_after &&
    res.highlight_from == from_pos &&
    res.highlight_to == to_pos
  } else {
    res.mode == 2 &&
    res.widget_pos == doc_end &&
    res.highlight_from == 0 &&
    res.highlight_to == 0
  },
} {
  if has_inline_range && in_textblock && from_pos < to_pos && to_pos <= doc_end {
    {
      mode: 1,
      widget_pos: textblock_after,
      highlight_from: from_pos,
      highlight_to: to_pos,
    }
  } else {
    {
      mode: 2,
      widget_pos: doc_end,
      highlight_from: 0,
      highlight_to: 0,
    }
  }
}

///|
/// Page in-place comment status codes: 0 = open, 1 = resolving, 2 = resolved.
/// Page in-place comment action codes:
///   0 = reply, 1 = promote ("拆出频道"), 2 = resolve, 3 = force_resolve, 4 = reopen.
pub(all) struct PageCommentTransition {
  allowed : Bool
  next_status : Int
  creates_channel : Bool
  notifies_ai : Bool
  stamps_resolved : Bool
}

///|
/// Authoritative state-transition and side-effect policy for persisted Page
/// in-place comments (`data.page_comments` and `PagesView`).
#export_name("page_comment_transition")
pub fn page_comment_transition(
  current_status : Int,
  action : Int,
  can_edit : Bool,
  has_ai_target : Bool,
  already_promoted : Bool,
) -> PageCommentTransition where {
  proof_require: current_status >= 0 && current_status <= 2,
  proof_require: action >= 0 && action <= 4,
  proof_ensure: res => res.next_status >= 0 && res.next_status <= 2,
  proof_ensure: res => if res.creates_channel {
    res.allowed && action == 1 && !already_promoted
  } else {
    true
  },
  proof_ensure: res => if action != 1 || already_promoted { !res.creates_channel } else { true },
  proof_ensure: res => if action == 0 {
    res.allowed && res.next_status == current_status && !res.creates_channel && !res.notifies_ai
  } else {
    true
  },
  proof_ensure: res => if (action == 2 || action == 3 || action == 4) && !can_edit {
    !res.allowed && res.next_status == current_status && !res.creates_channel && !res.notifies_ai
  } else {
    true
  },
  proof_ensure: res => if action == 2 && can_edit && current_status == 0 && has_ai_target {
    res.allowed && res.next_status == 1 && res.notifies_ai && !res.creates_channel && !res.stamps_resolved
  } else if action == 2 && can_edit && current_status == 0 && !has_ai_target {
    res.allowed && res.next_status == 2 && !res.notifies_ai && !res.creates_channel && res.stamps_resolved
  } else {
    true
  },
  proof_ensure: res => if action == 3 && can_edit {
    res.allowed && res.next_status == 2 && !res.notifies_ai && !res.creates_channel && res.stamps_resolved
  } else {
    true
  },
} {
  if action == 0 {
    {
      allowed: true,
      next_status: current_status,
      creates_channel: false,
      notifies_ai: false,
      stamps_resolved: current_status == 2,
    }
  } else if action == 1 {
    {
      allowed: true,
      next_status: current_status,
      creates_channel: !already_promoted,
      notifies_ai: false,
      stamps_resolved: current_status == 2,
    }
  } else if !can_edit {
    {
      allowed: false,
      next_status: current_status,
      creates_channel: false,
      notifies_ai: false,
      stamps_resolved: current_status == 2,
    }
  } else if action == 2 {
    if current_status == 1 {
      {
        allowed: false,
        next_status: 1,
        creates_channel: false,
        notifies_ai: false,
        stamps_resolved: false,
      }
    } else if current_status == 2 {
      {
        allowed: true,
        next_status: 2,
        creates_channel: false,
        notifies_ai: false,
        stamps_resolved: true,
      }
    } else if has_ai_target {
      {
        allowed: true,
        next_status: 1,
        creates_channel: false,
        notifies_ai: true,
        stamps_resolved: false,
      }
    } else {
      {
        allowed: true,
        next_status: 2,
        creates_channel: false,
        notifies_ai: false,
        stamps_resolved: true,
      }
    }
  } else if action == 3 {
    {
      allowed: true,
      next_status: 2,
      creates_channel: false,
      notifies_ai: false,
      stamps_resolved: true,
    }
  } else {
    {
      allowed: true,
      next_status: 0,
      creates_channel: false,
      notifies_ai: false,
      stamps_resolved: false,
    }
  }
}

///|
/// Conservation plan for persisted Page in-place comments in `PageMargin` when
/// `layoutMargin(..., end)` cannot fit every card within the page height `end`.
pub(all) struct MarginCommentVisibilityPlan {
  placed_visible : Int
  overflow_visible : Int
  total_visible : Int
}

///|
/// Proves 100% conservation of persisted Page in-place comments in `PageMargin`:
/// any comment clipped by `layoutMargin(..., end)` is promoted to the visible
/// overflow stack so zero open comments can ever become `invisible`.
#export_name("margin_comment_visibility_plan")
pub fn margin_comment_visibility_plan(
  total_open_comments : Int,
  placed_by_layout : Int,
) -> MarginCommentVisibilityPlan where {
  proof_require: total_open_comments >= 0 && total_open_comments <= 10_000,
  proof_require: placed_by_layout >= 0 && placed_by_layout <= 10_000,
  proof_ensure: res => res.total_visible == total_open_comments,
  proof_ensure: res => res.placed_visible + res.overflow_visible == total_open_comments,
  proof_ensure: res => res.placed_visible >= 0 && res.overflow_visible >= 0,
  proof_ensure: res => if placed_by_layout >= total_open_comments {
    res.overflow_visible == 0 && res.placed_visible == total_open_comments
  } else {
    res.placed_visible == placed_by_layout &&
    res.overflow_visible == total_open_comments - placed_by_layout
  },
} {
  let clamped_placed = if placed_by_layout > total_open_comments {
    total_open_comments
  } else {
    placed_by_layout
  }
  let overflow = total_open_comments - clamped_placed
  {
    placed_visible: clamped_placed,
    overflow_visible: overflow,
    total_visible: clamped_placed + overflow,
  }
}
