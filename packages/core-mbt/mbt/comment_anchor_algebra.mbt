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
/// Unified selection toolbar capability policy shared by PageEditor and
/// Channel LiveBlockEditor. Proved exhaustively by Z3 via `moon prove`.
pub(all) struct SelectionToolbarCapabilities {
  show_toolbar : Bool
  show_formatting : Bool
  show_comment : Bool
  hide_local_cursor_flag : Bool
}

///|
/// Decides whether the selection toolbar, rich-text formatting buttons,
/// Comment button, and local-cursor flag suppression are active for an editor
/// selection across every state combination.
///
/// `code_context`:
///   - `0`: plain prose / heading / list / table
///   - `1`: inline `` `code` `` mark (starts in, ends in, or spans inline code)
///   - `2`: wholly inside a fenced `code_block`
///
/// Z3-proved invariants:
///   1. Empty selection, unfocused editor, active IME composition, or an open
///      comment/link draft strictly hides the toolbar and restores the cursor flag.
///   2. Inline `code` marks (`code_context == 1`) NEVER suppress the toolbar,
///      formatting, or Comment (fixing selections starting inside inline `` `code` ``).
///   3. Selections wholly inside a fenced `code_block` (`code_context == 2`)
///      hide formatting ONLY, keeping toolbar + Comment available whenever `quote_len` suffices.
///   4. `show_comment` holds iff `active && can_comment && quote_len >= min_comment_quote_len`,
///      making a dead/no-op Comment button impossible.
///   5. `hide_local_cursor_flag == show_toolbar` so the local cursor pill never
///      overlaps an open toolbar and never gets stuck hidden.
#export_name("selection_toolbar_capabilities")
pub fn selection_toolbar_capabilities(
  has_non_empty_selection : Bool,
  has_focus : Bool,
  is_composing : Bool,
  has_active_draft : Bool,
  code_context : Int,
  can_edit : Bool,
  can_comment : Bool,
  quote_len : Int,
  min_comment_quote_len : Int,
) -> SelectionToolbarCapabilities where {
  proof_require: code_context >= 0 && code_context <= 2,
  proof_require: quote_len >= 0 && quote_len <= 100_000,
  proof_require: min_comment_quote_len >= 1 && min_comment_quote_len <= 16,
  proof_ensure: res => res.hide_local_cursor_flag == res.show_toolbar,
  proof_ensure: res => if res.show_toolbar {
    res.show_formatting || res.show_comment
  } else {
    !res.show_formatting && !res.show_comment
  },
  proof_ensure: res => if !has_non_empty_selection || !has_focus || is_composing || has_active_draft {
    !res.show_toolbar && !res.show_formatting && !res.show_comment && !res.hide_local_cursor_flag
  } else {
    true
  },
  proof_ensure: res => if has_non_empty_selection && has_focus && !is_composing && !has_active_draft && code_context == 1 {
    res.show_formatting == can_edit &&
    res.show_comment == (can_comment && quote_len >= min_comment_quote_len)
  } else {
    true
  },
  proof_ensure: res => if has_non_empty_selection && has_focus && !is_composing && !has_active_draft && code_context == 2 {
    !res.show_formatting &&
    res.show_comment == (can_comment && quote_len >= min_comment_quote_len)
  } else {
    true
  },
  proof_ensure: res => if has_non_empty_selection && has_focus && !is_composing && !has_active_draft && code_context == 0 {
    res.show_formatting == can_edit &&
    res.show_comment == (can_comment && quote_len >= min_comment_quote_len)
  } else {
    true
  },
  proof_ensure: res => if res.show_comment {
    can_comment && quote_len >= min_comment_quote_len
  } else {
    true
  },
} {
  if !has_non_empty_selection || !has_focus || is_composing || has_active_draft {
    {
      show_toolbar: false,
      show_formatting: false,
      show_comment: false,
      hide_local_cursor_flag: false,
    }
  } else if code_context == 2 {
    if can_comment && quote_len >= min_comment_quote_len {
      {
        show_toolbar: true,
        show_formatting: false,
        show_comment: true,
        hide_local_cursor_flag: true,
      }
    } else {
      {
        show_toolbar: false,
        show_formatting: false,
        show_comment: false,
        hide_local_cursor_flag: false,
      }
    }
  } else if can_edit {
    if can_comment && quote_len >= min_comment_quote_len {
      {
        show_toolbar: true,
        show_formatting: true,
        show_comment: true,
        hide_local_cursor_flag: true,
      }
    } else {
      {
        show_toolbar: true,
        show_formatting: true,
        show_comment: false,
        hide_local_cursor_flag: true,
      }
    }
  } else if can_comment && quote_len >= min_comment_quote_len {
    {
      show_toolbar: true,
      show_formatting: false,
      show_comment: true,
      hide_local_cursor_flag: true,
    }
  } else {
    {
      show_toolbar: false,
      show_formatting: false,
      show_comment: false,
      hide_local_cursor_flag: false,
    }
  }
}

///|
/// Exhaustive trigger and passage-scope decision for read-only DOM selections
/// (`ReductionRequestSelectionPopover`). Proved by Z3 via `moon prove`.
pub(all) struct ReadSelectionTriggerDecision {
  should_show : Bool
  use_passage_scope : Bool
  passage_start : Int
  passage_end : Int
}

///|
/// Decides whether the read-only Channel selection popover fires and resolves
/// its passage bounds.
///
/// Z3-proved invariants:
///   1. Selections inside excluded nodes (`.ProseMirror`, `textarea`, `input`,
///      comment cards), across multiple message hosts, or outside `[2, 400]`
///      chars strictly suppress the read-only popover (mutual exclusion with
///      LiveBlockEditor).
///   2. Every valid read-only selection inside a single message host ALWAYS
///      triggers (`should_show == true`), even when `data-comment-passage`
///      attributes are missing or dragged past a paragraph boundary.
///   3. Valid `data-comment-passage` bounds (`0 <= start < end`) are preserved
///      verbatim; missing/invalid bounds cleanly fall back to `[0, -1)` (full
///      message body).
#export_name("read_selection_trigger_decision")
pub fn read_selection_trigger_decision(
  enabled : Bool,
  in_excluded_node : Bool,
  same_host : Bool,
  quote_len : Int,
  has_rect : Bool,
  has_passage_attrs : Bool,
  raw_passage_start : Int,
  raw_passage_end : Int,
) -> ReadSelectionTriggerDecision where {
  proof_require: quote_len >= 0 && quote_len <= 100_000,
  proof_require: raw_passage_start >= -1 && raw_passage_start <= 1_000_000,
  proof_require: raw_passage_end >= -1 && raw_passage_end <= 1_000_000,
  proof_ensure: res => if !enabled ||
    in_excluded_node ||
    !same_host ||
    !has_rect ||
    quote_len < 2 ||
    quote_len > 400 {
    !res.should_show &&
    !res.use_passage_scope &&
    res.passage_start == 0 &&
    res.passage_end == -1
  } else {
    res.should_show &&
    (if has_passage_attrs && raw_passage_start >= 0 && raw_passage_end > raw_passage_start {
      res.use_passage_scope &&
      res.passage_start == raw_passage_start &&
      res.passage_end == raw_passage_end
    } else {
      !res.use_passage_scope &&
      res.passage_start == 0 &&
      res.passage_end == -1
    })
  },
} {
  if !enabled ||
    in_excluded_node ||
    !same_host ||
    !has_rect ||
    quote_len < 2 ||
    quote_len > 400 {
    {
      should_show: false,
      use_passage_scope: false,
      passage_start: 0,
      passage_end: -1,
    }
  } else if has_passage_attrs &&
    raw_passage_start >= 0 &&
    raw_passage_end > raw_passage_start {
    {
      should_show: true,
      use_passage_scope: true,
      passage_start: raw_passage_start,
      passage_end: raw_passage_end,
    }
  } else {
    {
      should_show: true,
      use_passage_scope: false,
      passage_start: 0,
      passage_end: -1,
    }
  }
}

///|
/// Vertical placement decision for floating editor selection toolbars so
/// selections near the top edge of the viewport flip cleanly below instead of
/// clipping out of view. Proved by Z3 via `moon prove`.
pub(all) struct SelectionBarVerticalPlacement {
  place_below : Bool
  top_px : Int
}

///|
/// Chooses above-selection vs below-selection placement for a floating toolbar
/// anchored inside a relative container.
///
/// Z3-proved invariants:
///   1. Whenever `selection_top_viewport < clearance_px`, flips below the
///      selected line (`place_below == true`, `top_px == selection_bottom_local + gap_px`).
///   2. Otherwise floats above (`place_below == false`, `top_px == selection_top_local - gap_px`).
///   3. Strictly non-overlapping with the selected line span.
#export_name("selection_bar_vertical_placement")
pub fn selection_bar_vertical_placement(
  selection_top_viewport : Int,
  selection_top_local : Int,
  selection_bottom_local : Int,
  clearance_px : Int,
  gap_px : Int,
) -> SelectionBarVerticalPlacement where {
  proof_require: selection_top_viewport >= -100_000 && selection_top_viewport <= 100_000,
  proof_require: selection_top_local >= -100_000 && selection_top_local <= 100_000,
  proof_require: selection_bottom_local >= selection_top_local && selection_bottom_local <= 100_000,
  proof_require: clearance_px >= 1 && clearance_px <= 200,
  proof_require: gap_px >= 0 && gap_px <= 64,
  proof_ensure: res => if selection_top_viewport < clearance_px {
    res.place_below &&
    res.top_px == selection_bottom_local + gap_px &&
    res.top_px >= selection_bottom_local
  } else {
    !res.place_below &&
    res.top_px == selection_top_local - gap_px &&
    res.top_px <= selection_top_local
  },
} {
  if selection_top_viewport < clearance_px {
    { place_below: true, top_px: selection_bottom_local + gap_px }
  } else {
    { place_below: false, top_px: selection_top_local - gap_px }
  }
}

///|
/// Match-source and bounded index selection for resolving a browser selection's
/// anchor range (`selectedAnchorQuoteRange`).
///   - `source_kind == 0`: no matches anywhere
///   - `source_kind == 1`: matched inside the passage slice
///   - `source_kind == 2`: matched in full-body fallback
pub(all) struct CommentAnchorSpanChoice {
  source_kind : Int
  match_index : Int
}

///|
/// Resolves whether to pick from passage matches (`source_kind == 1`), fall
/// back to full-body matches (`source_kind == 2`), or report absence (`0`),
/// guaranteeing an in-bounds `match_index` whenever any match exists.
#export_name("resolve_comment_anchor_span")
pub fn resolve_comment_anchor_span(
  passage_match_count : Int,
  fallback_match_count : Int,
  raw_occurrence : Int,
) -> CommentAnchorSpanChoice where {
  proof_require: passage_match_count >= 0 && passage_match_count <= 100_000,
  proof_require: fallback_match_count >= 0 && fallback_match_count <= 100_000,
  proof_require: raw_occurrence >= 0 && raw_occurrence <= 100_000,
  proof_ensure: res => if passage_match_count > 0 {
    res.source_kind == 1 &&
    res.match_index >= 0 &&
    res.match_index < passage_match_count &&
    (if raw_occurrence < passage_match_count {
      res.match_index == raw_occurrence
    } else {
      res.match_index == passage_match_count - 1
    })
  } else if fallback_match_count > 0 {
    res.source_kind == 2 &&
    res.match_index >= 0 &&
    res.match_index < fallback_match_count &&
    (if raw_occurrence < fallback_match_count {
      res.match_index == raw_occurrence
    } else {
      res.match_index == fallback_match_count - 1
    })
  } else {
    res.source_kind == 0 && res.match_index == 0
  },
} {
  if passage_match_count > 0 {
    let idx = if raw_occurrence < passage_match_count {
      raw_occurrence
    } else {
      passage_match_count - 1
    }
    { source_kind: 1, match_index: idx }
  } else if fallback_match_count > 0 {
    let idx = if raw_occurrence < fallback_match_count {
      raw_occurrence
    } else {
      fallback_match_count - 1
    }
    { source_kind: 2, match_index: idx }
  } else {
    { source_kind: 0, match_index: 0 }
  }
}

///|
/// Exact inner UTF-16 span of an inline `<code>` element inside Markdown
/// backtick fences (e.g. `` `foo` `` with `delimiter_len = 1`, or ```` ``foo`` ````
/// with `delimiter_len = 2`), so HAST text nodes inside `<code>` inherit exact
/// raw offsets for `comment_ast_run_map_range`. Proved by Z3 via `moon prove`.
pub(all) struct InlineCodeRawSpan {
  valid : Bool
  inner_start : Int
  inner_end : Int
}

///|
/// Strips matching leading/trailing backtick delimiters from a `<code>` HAST
/// element's Markdown position span.
///
/// Z3-proved invariants:
///   1. Whenever `elem_raw_start + 2 * delimiter_len < elem_raw_end`, returns
///      exact inner span `[elem_raw_start + delimiter_len, elem_raw_end - delimiter_len)`
///      strictly inside `[elem_raw_start, elem_raw_end)`.
///   2. Otherwise falls back to `[elem_raw_start, elem_raw_end)` whenever
///      `elem_raw_end > elem_raw_start`, never inverting or escaping bounds.
#export_name("comment_inline_code_raw_span")
pub fn comment_inline_code_raw_span(
  elem_raw_start : Int,
  elem_raw_end : Int,
  delimiter_len : Int,
) -> InlineCodeRawSpan where {
  proof_require: elem_raw_start >= 0 && elem_raw_start <= 1_000_000,
  proof_require: elem_raw_end >= 0 && elem_raw_end <= 1_000_000,
  proof_require: delimiter_len >= 0 && delimiter_len <= 16,
  proof_ensure: res => if elem_raw_end <= elem_raw_start {
    !res.valid && res.inner_start == elem_raw_start && res.inner_end == elem_raw_start
  } else if elem_raw_start + delimiter_len + delimiter_len < elem_raw_end {
    res.valid &&
    res.inner_start == elem_raw_start + delimiter_len &&
    res.inner_end == elem_raw_end - delimiter_len &&
    res.inner_start >= elem_raw_start &&
    res.inner_end <= elem_raw_end &&
    res.inner_start < res.inner_end
  } else {
    res.valid &&
    res.inner_start == elem_raw_start &&
    res.inner_end == elem_raw_end &&
    res.inner_start < res.inner_end
  },
} {
  if elem_raw_end <= elem_raw_start {
    { valid: false, inner_start: elem_raw_start, inner_end: elem_raw_start }
  } else if elem_raw_start + delimiter_len + delimiter_len < elem_raw_end {
    {
      valid: true,
      inner_start: elem_raw_start + delimiter_len,
      inner_end: elem_raw_end - delimiter_len,
    }
  } else {
    { valid: true, inner_start: elem_raw_start, inner_end: elem_raw_end }
  }
}

///|
/// Exact HAST leaf-block placement decision for an inline comment slot.
///   - `reason == 0`: block does not own this comment
///   - `reason == 1`: block contains the highlighted `<span data-comment-id>`
///   - `reason == 2`: block's AST raw Markdown span overlaps the anchor span
///     (e.g. `<pre>` Shiki code block or reference chip), keeping the slot
///     immediately under its exact block instead of falling to message bottom.
pub(all) struct CommentBlockSlotDecision {
  should_emit : Bool
  reason : Int
}

///|
/// Proves exact leaf-block ownership for inline comment slot injection:
///   1. Highlighted spans always bind the comment to their containing block.
///   2. Unhighlighted blocks (such as `<pre>` code blocks) bind the comment iff
///      their AST raw span overlaps `[anchor_raw_start, anchor_raw_end)`.
///   3. Disjoint blocks NEVER steal a comment slot (`should_emit == false`).
#export_name("comment_block_slot_decision")
pub fn comment_block_slot_decision(
  anchor_raw_start : Int,
  anchor_raw_end : Int,
  block_has_highlighted_span : Bool,
  block_has_pos : Bool,
  block_raw_start : Int,
  block_raw_end : Int,
) -> CommentBlockSlotDecision where {
  proof_require: anchor_raw_start >= 0 && anchor_raw_start <= 1_000_000,
  proof_require: anchor_raw_end >= 0 && anchor_raw_end <= 1_000_000,
  proof_require: block_raw_start >= 0 && block_raw_start <= 1_000_000,
  proof_require: block_raw_end >= 0 && block_raw_end <= 1_000_000,
  proof_ensure: res => if block_has_highlighted_span {
    res.should_emit && res.reason == 1
  } else if block_has_pos &&
    anchor_raw_start < anchor_raw_end &&
    block_raw_start < block_raw_end &&
    anchor_raw_start < block_raw_end &&
    anchor_raw_end > block_raw_start {
    res.should_emit && res.reason == 2
  } else {
    !res.should_emit && res.reason == 0
  },
} {
  if block_has_highlighted_span {
    { should_emit: true, reason: 1 }
  } else if block_has_pos &&
    anchor_raw_start < anchor_raw_end &&
    block_raw_start < block_raw_end &&
    anchor_raw_start < block_raw_end &&
    anchor_raw_end > block_raw_start {
    { should_emit: true, reason: 2 }
  } else {
    { should_emit: false, reason: 0 }
  }
}

///|
/// Unified hosting verdict for Channel comment roots and replies across both
/// optimistic pending (`has_server_message_id == false`) and persisted
/// (`has_server_message_id == true`) states. Proved by Z3 via `moon prove`.
pub(all) struct CommentTimelineHostingDecision {
  render_in_inline_slot : Bool
  filter_from_main_timeline : Bool
  render_orphan_fallback : Bool
  mutations_ready : Bool
}

///|
/// Proves optimistic == persisted hosting equivalence and Zero-Timeline-Escape:
///   1. Mutual exclusion: a comment NEVER renders both inline and as an orphan row.
///   2. Optimistic == Persisted Invariance: hosting (`render_in_inline_slot`,
///      `filter_from_main_timeline`, `render_orphan_fallback`) is strictly
///      independent of `has_server_message_id` (pending vs persisted); only
///      `mutations_ready` tracks server acknowledgment.
///   3. Active anchored comments ALWAYS render inline and are filtered from the
///      main timeline (never flashing below the target message during send).
///   4. Hosted replies ALWAYS stay filtered from the main timeline (never
///      flashing below the target message during send).
///   5. Resolved comments disappear cleanly from both surfaces.
///   6. Unanchored open comments remain visible via the unified fallback card.
#export_name("comment_timeline_hosting_decision")
pub fn comment_timeline_hosting_decision(
  is_recalled : Bool,
  has_stable_id : Bool,
  has_server_message_id : Bool,
  is_comment_root : Bool,
  is_resolved : Bool,
  has_target_anchor : Bool,
  is_hosted_reply : Bool,
) -> CommentTimelineHostingDecision where {
  proof_ensure: res => !(res.render_in_inline_slot && res.render_orphan_fallback),
  proof_ensure: res => res.mutations_ready == has_server_message_id,
  proof_ensure: res => if is_recalled || !has_stable_id {
    !res.render_in_inline_slot &&
    !res.filter_from_main_timeline &&
    !res.render_orphan_fallback
  } else {
    true
  },
  proof_ensure: res => if !is_recalled && has_stable_id && is_comment_root && is_resolved {
    !res.render_in_inline_slot &&
    res.filter_from_main_timeline &&
    !res.render_orphan_fallback
  } else {
    true
  },
  proof_ensure: res => if !is_recalled && has_stable_id && is_comment_root && !is_resolved && has_target_anchor {
    res.render_in_inline_slot &&
    res.filter_from_main_timeline &&
    !res.render_orphan_fallback
  } else {
    true
  },
  proof_ensure: res => if !is_recalled && has_stable_id && is_comment_root && !is_resolved && !has_target_anchor {
    !res.render_in_inline_slot &&
    !res.filter_from_main_timeline &&
    res.render_orphan_fallback
  } else {
    true
  },
  proof_ensure: res => if !is_recalled && has_stable_id && !is_comment_root && is_hosted_reply {
    !res.render_in_inline_slot &&
    res.filter_from_main_timeline &&
    !res.render_orphan_fallback
  } else {
    true
  },
  proof_ensure: res => if !is_recalled && has_stable_id && !is_comment_root && !is_hosted_reply {
    !res.render_in_inline_slot &&
    !res.filter_from_main_timeline &&
    !res.render_orphan_fallback
  } else {
    true
  },
} {
  if is_recalled || !has_stable_id {
    {
      render_in_inline_slot: false,
      filter_from_main_timeline: false,
      render_orphan_fallback: false,
      mutations_ready: has_server_message_id,
    }
  } else if is_comment_root {
    if is_resolved {
      {
        render_in_inline_slot: false,
        filter_from_main_timeline: true,
        render_orphan_fallback: false,
        mutations_ready: has_server_message_id,
      }
    } else if has_target_anchor {
      {
        render_in_inline_slot: true,
        filter_from_main_timeline: true,
        render_orphan_fallback: false,
        mutations_ready: has_server_message_id,
      }
    } else {
      {
        render_in_inline_slot: false,
        filter_from_main_timeline: false,
        render_orphan_fallback: true,
        mutations_ready: has_server_message_id,
      }
    }
  } else if is_hosted_reply {
    {
      render_in_inline_slot: false,
      filter_from_main_timeline: true,
      render_orphan_fallback: false,
      mutations_ready: has_server_message_id,
    }
  } else {
    {
      render_in_inline_slot: false,
      filter_from_main_timeline: false,
      render_orphan_fallback: false,
      mutations_ready: has_server_message_id,
    }
  }
}

///|
/// Atomic draft -> optimistic -> persisted handoff and layout-chrome parity
/// verdict for inline comment cards. Proved by Z3 via `moon prove`.
pub(all) struct CommentComposerHandoffDecision {
  show_draft_composer : Bool
  clear_composer_state : Bool
  show_thread_chrome : Bool
  show_reply_bar : Bool
  enable_server_actions : Bool
  enable_reply_submit : Bool
}

///|
/// Proves zero-overlap, zero-gap composer handoff and pixel-identical chrome
/// parity across optimistic pending and persisted confirmed comment threads:
///   1. Zero-Double-Render: once the optimistic thread with matching
///      `pending_client_id` lands in `threadsByTarget`, `__draft__` is suppressed
///      and cleared in the exact same render frame (`!show_draft_composer && clear_composer_state`).
///   2. Zero-Gap: while active on the matching row before the optimistic thread
///      lands, `__draft__` stays mounted (`show_draft_composer && !clear_composer_state`).
///   3. Optimistic == Persisted Layout Parity: `show_thread_chrome` and
///      `show_reply_bar` depend ONLY on `can_edit` / `can_reply`, NEVER on
///      `has_server_message_id`, guaranteeing zero height jump when server ack lands.
///   4. Server-mutation actions (`resolve`, `promote`, `reply` submit) stay
///      disabled until `has_server_message_id` is true.
#export_name("comment_composer_handoff_decision")
pub fn comment_composer_handoff_decision(
  has_active_composer : Bool,
  composer_matches_row : Bool,
  has_pending_client_id : Bool,
  optimistic_thread_present : Bool,
  can_edit : Bool,
  can_reply : Bool,
  has_server_message_id : Bool,
) -> CommentComposerHandoffDecision where {
  proof_ensure: res => if has_active_composer && has_pending_client_id && optimistic_thread_present {
    !res.show_draft_composer && res.clear_composer_state
  } else if has_active_composer && composer_matches_row {
    res.show_draft_composer && !res.clear_composer_state
  } else {
    !res.show_draft_composer && !res.clear_composer_state
  },
  proof_ensure: res => res.show_thread_chrome == can_edit,
  proof_ensure: res => res.show_reply_bar == (can_edit && can_reply),
  proof_ensure: res => res.enable_server_actions == (can_edit && has_server_message_id),
  proof_ensure: res => res.enable_reply_submit == (can_edit && can_reply && has_server_message_id),
} {
  let settled = has_active_composer && has_pending_client_id && optimistic_thread_present
  let show_draft = has_active_composer && composer_matches_row && !settled
  {
    show_draft_composer: show_draft,
    clear_composer_state: settled,
    show_thread_chrome: can_edit,
    show_reply_bar: can_edit && can_reply,
    enable_server_actions: can_edit && has_server_message_id,
    enable_reply_submit: can_edit && can_reply && has_server_message_id,
  }
}

///|
/// Stable React / ProseMirror portal mount-key source across optimistic pending
/// -> persisted confirmed transitions:
///   - `0`: none
///   - `1`: `client:<clientMessageId>` (preserved identically across pending & confirmed!)
///   - `2`: `item.id`
///   - `3`: `messageId`
///
/// Z3-proved invariant: whenever `has_client_id` holds, the mount key source is
/// ALWAYS `1` regardless of `has_server_message_id`, guaranteeing zero unmount /
/// remount when the server assigns `messageId`.
#export_name("comment_mount_key_source")
pub fn comment_mount_key_source(
  has_client_id : Bool,
  has_item_id : Bool,
  has_server_message_id : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => if has_client_id {
    res == 1
  } else if has_item_id {
    res == 2
  } else if has_server_message_id {
    res == 3
  } else {
    res == 0
  },
} {
  if has_client_id {
    1
  } else if has_item_id {
    2
  } else if has_server_message_id {
    3
  } else {
    0
  }
}
///|
/// Canonical total-order comparator for replies inside an inline comment thread.
/// Returns `-1` if `a < b`, `0` if equal, `1` if `a > b`.
///
/// Z3-proved invariants:
///   1. Output is strictly in `{-1, 0, 1}`.
///   2. Confirmed server-sequenced replies (`has_seq == true`) ALWAYS precede
///      unsequenced replies (`has_seq == false`, i.e. locally pending user replies
///      or live-streaming Agent replies), guaranteeing zero visual jump across
///      pending/writing -> confirmed transitions even under client/server clock skew.
///   3. Two confirmed replies strictly follow monotonic server `sequence` order,
///      making inline comment threads immune to fractional `position` inversion
///      when multiple replies share `afterMessageId`.
///   4. Equal-tier entries fall back deterministically to `time_ms` ascending
///      (timestamped before untimestamped) and finally bytewise `id_cmp`.
#export_name("comment_reply_order_cmp")
pub fn comment_reply_order_cmp(
  a_has_seq : Bool,
  a_seq : Int64,
  a_has_time : Bool,
  a_time_ms : Int64,
  b_has_seq : Bool,
  b_seq : Int64,
  b_has_time : Bool,
  b_time_ms : Int64,
  id_cmp : Int,
) -> Int where {
  proof_require: id_cmp >= -1 && id_cmp <= 1,
  proof_ensure: res => res >= -1 && res <= 1,
  proof_ensure: res => if a_has_seq && !b_has_seq {
    res == -1
  } else if !a_has_seq && b_has_seq {
    res == 1
  } else if a_has_seq && b_has_seq && a_seq < b_seq {
    res == -1
  } else if a_has_seq && b_has_seq && a_seq > b_seq {
    res == 1
  } else if a_has_time && b_has_time && a_time_ms < b_time_ms {
    res == -1
  } else if a_has_time && b_has_time && a_time_ms > b_time_ms {
    res == 1
  } else if a_has_time && !b_has_time {
    res == -1
  } else if !a_has_time && b_has_time {
    res == 1
  } else {
    res == id_cmp
  },
} {
  if a_has_seq && !b_has_seq {
    -1
  } else if !a_has_seq && b_has_seq {
    1
  } else if a_has_seq && a_seq < b_seq {
    -1
  } else if a_has_seq && a_seq > b_seq {
    1
  } else if a_has_time && !b_has_time {
    -1
  } else if !a_has_time && b_has_time {
    1
  } else if a_has_time && a_time_ms < b_time_ms {
    -1
  } else if a_has_time && a_time_ms > b_time_ms {
    1
  } else {
    id_cmp
  }
}

///|
/// Placement decision for appending a new reply to an inline comment thread.
///   - `mode == 1`: `under` (top-level comment root with no confirmed replies yet)
///   - `mode == 2`: `after` (immediately after the last confirmed reply, or after
///     a child comment root when no confirmed replies exist yet)
///   - `anchor_kind == 0`: anchor to `thread.root`
///   - `anchor_kind == 1`: anchor to the last confirmed reply in chronological order
pub(all) struct CommentReplyPlacement {
  mode : Int
  anchor_kind : Int
}

///|
/// Computes the exact placement target for appending a reply to a comment thread.
///
/// Z3-proved invariants:
///   1. Whenever at least one confirmed reply exists (`confirmed_reply_count > 0`),
///      ALWAYS places `after` (`mode == 2`) the last confirmed reply (`anchor_kind == 1`)
///      so sequential replies never invert ahead of earlier replies in `order=position`.
///   2. When no confirmed reply exists (`confirmed_reply_count == 0`), anchors to
///      `thread.root` (`anchor_kind == 0`) with `under` (`mode == 1`) for top-level
///      roots and `after` (`mode == 2`) for child roots (1-level nesting law).
#export_name("comment_reply_placement_decision")
pub fn comment_reply_placement_decision(
  root_has_parent : Bool,
  confirmed_reply_count : Int,
) -> CommentReplyPlacement where {
  proof_require: confirmed_reply_count >= 0,
  proof_ensure: res => (res.mode == 1 || res.mode == 2) &&
    (res.anchor_kind == 0 || res.anchor_kind == 1),
  proof_ensure: res => if confirmed_reply_count > 0 {
    res.mode == 2 && res.anchor_kind == 1
  } else if !root_has_parent {
    res.mode == 1 && res.anchor_kind == 0
  } else {
    res.mode == 2 && res.anchor_kind == 0
  },
} {
  if confirmed_reply_count > 0 {
    { mode: 2, anchor_kind: 1 }
  } else if !root_has_parent {
    { mode: 1, anchor_kind: 0 }
  } else {
    { mode: 2, anchor_kind: 0 }
  }
}

///|
/// Horizontal alignment & upward pointer geometry for an always-visible
/// embedded comment card anchored beneath its highlighted passage.
pub(all) struct CommentInlineAnchorAlignment {
  card_left : Int
  pointer_left : Int
  show_pointer : Bool
}

///|
/// Computes exact horizontal card offset (`card_left`) and upward pointer offset
/// (`pointer_left`, relative to the card's left edge) so an embedded comment
/// card attaches directly beneath its highlighted phrase without ever
/// overflowing its horizontal container or clipping rounded card corners.
///
/// Z3-proved invariants:
///   1. `card_left >= 0` and `card_left + eff_card <= container_width` always.
///   2. When anchored with room on the right (`0 <= anchor_left` and
///      `anchor_left + eff_card <= container_width`), `card_left == anchor_left`
///      (exact left alignment directly under the highlighted text).
///   3. When anchored near the right edge (`anchor_left + eff_card > container_width`),
///      the card clamps flush right (`card_left == container_width - eff_card`)
///      while the upward pointer slides along the card's top border to stay
///      aligned with the highlight's center.
///   4. `show_pointer` is true iff anchored with valid non-empty bounds and
///      `eff_card >= pointer_inset * 2`, in which case `pointer_left` is
///      strictly inside `[pointer_inset, eff_card - pointer_inset]`.
#export_name("comment_inline_anchor_alignment")
pub fn comment_inline_anchor_alignment(
  has_anchor : Bool,
  anchor_left : Int,
  anchor_right : Int,
  container_width : Int,
  card_width : Int,
  pointer_inset : Int,
) -> CommentInlineAnchorAlignment where {
  proof_require: anchor_left >= -100_000 && anchor_left <= 100_000,
  proof_require: anchor_right >= -100_000 && anchor_right <= 100_000,
  proof_require: container_width >= 0 && container_width <= 100_000,
  proof_require: card_width >= 0 && card_width <= 100_000,
  proof_require: pointer_inset >= 0 && pointer_inset <= 1_000,
  proof_ensure: res => res.card_left >= 0,
  proof_ensure: res => res.card_left +
    (if card_width > container_width { container_width } else { card_width }) <=
    container_width,
  proof_ensure: res => if !has_anchor ||
    anchor_right <= anchor_left ||
    container_width <= 0 ||
    card_width <= 0 {
    res.card_left == 0 && res.pointer_left == 0 && !res.show_pointer
  } else {
    res.show_pointer ==
    ((if card_width > container_width { container_width } else { card_width }) >=
    pointer_inset * 2) &&
    (if res.show_pointer {
      res.pointer_left >= pointer_inset &&
      res.pointer_left <=
      (if card_width > container_width { container_width } else { card_width }) -
      pointer_inset
    } else {
      res.pointer_left == 0
    })
  },
  proof_ensure: res => if has_anchor &&
    anchor_right > anchor_left &&
    container_width > 0 &&
    card_width > 0 &&
    anchor_left >= 0 &&
    anchor_left +
    (if card_width > container_width { container_width } else { card_width }) <=
    container_width {
    res.card_left == anchor_left
  } else {
    true
  },
  proof_ensure: res => if has_anchor &&
    anchor_right > anchor_left &&
    container_width > 0 &&
    card_width > 0 &&
    anchor_left +
    (if card_width > container_width { container_width } else { card_width }) >
    container_width {
    res.card_left ==
    container_width -
    (if card_width > container_width { container_width } else { card_width })
  } else {
    true
  },
} {
  if !has_anchor ||
    anchor_right <= anchor_left ||
    container_width <= 0 ||
    card_width <= 0 {
    { card_left: 0, pointer_left: 0, show_pointer: false }
  } else {
    let eff_card = if card_width > container_width {
      container_width
    } else {
      card_width
    }
    let max_left = container_width - eff_card
    let clamped_anchor_left = if anchor_left < 0 {
      0
    } else if anchor_left > container_width {
      container_width
    } else {
      anchor_left
    }
    let clamped_anchor_right = if anchor_right < clamped_anchor_left {
      clamped_anchor_left
    } else if anchor_right > container_width {
      container_width
    } else {
      anchor_right
    }
    let card_left = if clamped_anchor_left > max_left {
      max_left
    } else {
      clamped_anchor_left
    }
    if eff_card < pointer_inset * 2 {
      { card_left, pointer_left: 0, show_pointer: false }
    } else {
      let anchor_center = (clamped_anchor_left + clamped_anchor_right) / 2
      let raw_pointer = anchor_center - card_left
      let max_pointer = eff_card - pointer_inset
      let pointer_left = if raw_pointer < pointer_inset {
        pointer_inset
      } else if raw_pointer > max_pointer {
        max_pointer
      } else {
        raw_pointer
      }
      { card_left, pointer_left, show_pointer: true }
    }
  }
}

///|
/// Visual-line slot placement decision shared by Read-mode HAST splitting and
/// Edit-mode ProseMirror widget mounting.
pub(all) struct CommentVisualLineSlot {
  split_inline : Bool
  slot_pos : Int
}

///|
/// Decides whether an embedded comment opens directly at `line_end_pos` (the
/// natural end of the visual line containing the highlight, pushing only later
/// lines below the card without breaking the highlighted line) or after the
/// block (`block_after_pos`) when the highlight already sits on the final line
/// or the block cannot be split (e.g. `<pre>` / `<table>`).
#export_name("comment_visual_line_slot_pos")
pub fn comment_visual_line_slot_pos(
  can_split_block : Bool,
  anchor_end_pos : Int,
  line_end_pos : Int,
  block_end_pos : Int,
  block_after_pos : Int,
) -> CommentVisualLineSlot where {
  proof_require: anchor_end_pos >= 0 && anchor_end_pos <= COMMENT_MAX_OFFSET,
  proof_require: line_end_pos >= 0 && line_end_pos <= COMMENT_MAX_OFFSET,
  proof_require: block_end_pos >= 0 && block_end_pos <= COMMENT_MAX_OFFSET,
  proof_require: block_after_pos >= block_end_pos && block_after_pos <= COMMENT_MAX_OFFSET,
  proof_ensure: res => if res.split_inline {
    can_split_block &&
    res.slot_pos == line_end_pos &&
    res.slot_pos >= anchor_end_pos &&
    res.slot_pos < block_end_pos
  } else {
    res.slot_pos == block_after_pos
  },
} {
  if can_split_block &&
    line_end_pos >= anchor_end_pos &&
    line_end_pos < block_end_pos {
    { split_inline: true, slot_pos: line_end_pos }
  } else {
    { split_inline: false, slot_pos: block_after_pos }
  }
}

///|
/// Accumulator for two-phase global leaf-host ownership selection:
///   - `tier == 0`: no host matched yet (`host_index == -1`)
///   - `tier == 1`: raw-Markdown-overlap fallback host (unhighlighted blocks such as `<pre>`)
///   - `tier == 2`: exact highlighted `<span data-comment-id>` leaf host
pub(all) struct CommentHostOwnership {
  tier : Int
  host_index : Int
}

///|
/// Fold step comparing one candidate atomic leaf host against the best host
/// found so far across the document.
///
/// Z3-proved invariants:
///   1. Tier is monotonic (`res.tier >= best_tier`) and stays in `[0, 2]`.
///   2. Highlight ownership (`tier == 2`) strictly dominates raw-overlap fallback
///      (`tier == 1`) regardless of document order, making ancestor or earlier-block
///      stealing mathematically impossible.
///   3. Within any positive tier, a later host (`cand_index >= best_index`) wins,
///      guaranteeing multi-block highlights anchor beneath their final block
///      rather than splitting the highlighted passage in half.
///   4. Non-matching candidates leave the best host untouched.
#export_name("comment_host_ownership_step")
pub fn comment_host_ownership_step(
  best_tier : Int,
  best_index : Int,
  cand_has_highlight : Bool,
  cand_has_raw_overlap : Bool,
  cand_index : Int,
) -> CommentHostOwnership where {
  proof_require: best_tier >= 0 && best_tier <= 2,
  proof_require: best_index >= -1 && best_index <= COMMENT_MAX_OFFSET,
  proof_require: cand_index >= 0 && cand_index <= COMMENT_MAX_OFFSET,
  proof_ensure: res => res.tier >= best_tier && res.tier <= 2,
  proof_ensure: res => if cand_has_highlight {
    res.tier == 2 &&
    (if best_tier < 2 || cand_index >= best_index {
      res.host_index == cand_index
    } else {
      res.host_index == best_index
    })
  } else if cand_has_raw_overlap {
    if best_tier == 2 {
      res.tier == 2 && res.host_index == best_index
    } else if best_tier < 1 || cand_index >= best_index {
      res.tier == 1 && res.host_index == cand_index
    } else {
      res.tier == 1 && res.host_index == best_index
    }
  } else {
    res.tier == best_tier && res.host_index == best_index
  },
} {
  let cand_tier = if cand_has_highlight {
    2
  } else if cand_has_raw_overlap {
    1
  } else {
    0
  }
  if cand_tier > best_tier ||
    (cand_tier > 0 && cand_tier == best_tier && cand_index >= best_index) {
    { tier: cand_tier, host_index: cand_index }
  } else {
    { tier: best_tier, host_index: best_index }
  }
}

///|
/// Classifies a candidate glyph/span vertical box `[cand_top, cand_bottom]`
/// relative to a reference visual-line box `[ref_top, ref_bottom]`:
///   - `-1`: strictly preceding visual line (above `ref`)
///   - `0`:  same visual line as `ref` (tolerates inline `<code>`, `<sup>`, `<sub>`, emoji)
///   - `1`:  strictly subsequent visual line (below `ref`)
///
/// Z3-proved invariants:
///   1. Strict trichotomy: output is always in `{-1, 0, 1}`.
///   2. Reflexivity: identical boxes ALWAYS classify as `0` (same line).
///   3. Centered inline marks (`cand_top + cand_bottom == ref_top + ref_bottom`,
///      e.g. inline `<code>` centered inside prose) ALWAYS classify as `0`.
///   4. Non-overlapping lower boxes (`cand_top >= ref_bottom - edge_tolerance`,
///      `cand_bottom > ref_bottom`, `cand_mid > ref_mid`) ALWAYS classify as `1`.
///   5. Non-overlapping upper boxes (`ref_top >= cand_bottom - edge_tolerance`,
///      `ref_bottom > cand_bottom`, `ref_mid > cand_mid`) ALWAYS classify as `-1`.
#export_name("comment_visual_line_compare")
pub fn comment_visual_line_compare(
  ref_top : Int,
  ref_bottom : Int,
  cand_top : Int,
  cand_bottom : Int,
  edge_tolerance : Int,
) -> Int where {
  proof_require: ref_top >= -100_000 && ref_top <= 100_000,
  proof_require: ref_bottom > ref_top && ref_bottom <= 100_000,
  proof_require: cand_top >= -100_000 && cand_top <= 100_000,
  proof_require: cand_bottom > cand_top && cand_bottom <= 100_000,
  proof_require: edge_tolerance >= 0 && edge_tolerance <= 16,
  proof_ensure: res => res == -1 || res == 0 || res == 1,
  proof_ensure: res => if ref_top + ref_bottom == cand_top + cand_bottom {
    res == 0
  } else {
    true
  },
  proof_ensure: res => if cand_top + cand_bottom > ref_top + ref_bottom &&
    cand_top >= ref_bottom - edge_tolerance &&
    cand_bottom > ref_bottom {
    res == 1
  } else {
    true
  },
  proof_ensure: res => if ref_top + ref_bottom > cand_top + cand_bottom &&
    ref_top >= cand_bottom - edge_tolerance &&
    ref_bottom > cand_bottom {
    res == -1
  } else {
    true
  },
} {
  let ref_h = ref_bottom - ref_top
  let cand_h = cand_bottom - cand_top
  let min_h = if ref_h < cand_h { ref_h } else { cand_h }
  let ref_mid2 = ref_top + ref_bottom
  let cand_mid2 = cand_top + cand_bottom
  let scaled_sep = (min_h * 6) / 5
  let min_sep2 = if scaled_sep > 12 { scaled_sep } else { 12 }
  if cand_mid2 > ref_mid2 &&
    (
      (cand_top >= ref_bottom - edge_tolerance && cand_bottom > ref_bottom) ||
      (cand_top * 2 >= ref_mid2 && cand_mid2 - ref_mid2 > min_sep2)
    ) {
    1
  } else if ref_mid2 > cand_mid2 &&
    (
      (ref_top >= cand_bottom - edge_tolerance && ref_bottom > cand_bottom) ||
      (ref_top * 2 >= cand_mid2 && ref_mid2 - cand_mid2 > min_sep2)
    ) {
    -1
  } else {
    0
  }
}

///|
/// Bounded visible window for an inline comment thread (Flow and Memory Page).
/// Guarantees anti-bloat collapsing: by default only the latest `max_collapsed`
/// entries (typically 2) are shown while earlier entries collapse cleanly into
/// an expand toggle without dropping or duplicating any entry.
pub struct CommentThreadWindow {
  visible_start : Int
  visible_count : Int
  hidden_count : Int
}

///|
/// Computes the visible slice `[visible_start, visible_start + visible_count)`
/// and collapsed prefix count `hidden_count` for an inline comment thread.
///
/// Proved invariants:
///   1. Exact entry conservation: `hidden_count + visible_count == total_entries`
///      and `visible_start == hidden_count`.
///   2. Collapsed bound: when `!expanded`, `visible_count <= max_collapsed`, and
///      whenever `total_entries > max_collapsed`, strictly the last
///      `max_collapsed` entries remain visible (`hidden_count == total_entries - max_collapsed`).
///   3. Expanded completeness: when `expanded` or `total_entries <= max_collapsed`,
///      every entry is visible (`hidden_count == 0 && visible_count == total_entries`).
#export_name("comment_thread_visible_window")
pub fn comment_thread_visible_window(
  total_entries : Int,
  max_collapsed : Int,
  expanded : Bool,
) -> CommentThreadWindow where {
  proof_require: total_entries >= 0 && total_entries <= 100_000,
  proof_require: max_collapsed >= 1 && max_collapsed <= 100,
  proof_ensure: res => res.visible_start >= 0 &&
    res.visible_count >= 0 &&
    res.hidden_count >= 0 &&
    res.visible_start == res.hidden_count &&
    res.hidden_count + res.visible_count == total_entries &&
    (if expanded || total_entries <= max_collapsed {
      res.hidden_count == 0 && res.visible_count == total_entries
    } else {
      res.visible_count == max_collapsed &&
      res.hidden_count == total_entries - max_collapsed
    }),
} {
  if expanded || total_entries <= max_collapsed {
    { visible_start: 0, visible_count: total_entries, hidden_count: 0 }
  } else {
    let hidden = total_entries - max_collapsed
    { visible_start: hidden, visible_count: max_collapsed, hidden_count: hidden }
  }
}

///|
/// Authoritative crystallization-initiation decision for both Channel inline
/// comments and Memory Page inline comments. Proved by Z3 via `moon prove`.
///
/// Status codes: 0 = open, 1 = resolving, 2 = resolved.
/// Mode codes:
///   0 = auto_delegate (prefer peer resolver, else summon `@auto`)
///   1 = explicit_target (`to:@who`, launch iff `@auto` or unaddressed harness)
///   2 = self_crystallize (`to:self`, agent marks `resolving` in place)
/// Reject codes:
///   0 = ok
///   1 = already_resolving
///   2 = already_resolved
///   3 = self_mode_requires_agent
///   4 = missing_target_channel
pub(all) struct CommentCrystallizeDecision {
  allowed : Bool
  reject_code : Int
  next_status : Int
  posts_trigger_message : Bool
  needs_launch : Bool
  selects_peer_resolver : Bool
}

///|
/// Proves fail-closed crystallization initiation invariants:
///   1. Non-open comments (`resolving` / `resolved`) are rejected without side effects,
///      preventing duplicate crystallization loops or re-crystallizing closed comments.
///   2. `self_crystallize` requires an Agent caller, moves `open -> resolving`, and
///      never posts a wake trigger or spawns a new Agent.
///   3. Delegated crystallization (`auto_delegate` / `explicit_target`) requires a
///      concrete target Channel before mutating status (no stranded `resolving` state).
///   4. Launch necessity conservation: `needs_launch` is true iff delegating to `@auto`
///      (no peer resolver available) or an explicit `@auto`/unaddressed harness target.
#export_name("comment_crystallize_transition")
pub fn comment_crystallize_transition(
  current_status : Int,
  caller_is_agent : Bool,
  mode : Int,
  has_peer_resolver : Bool,
  target_is_auto_or_unaddressed : Bool,
  has_target_channel : Bool,
) -> CommentCrystallizeDecision where {
  proof_require: current_status >= 0 && current_status <= 2,
  proof_require: mode >= 0 && mode <= 2,
  proof_ensure: res => res.next_status >= 0 && res.next_status <= 2,
  proof_ensure: res => res.reject_code >= 0 && res.reject_code <= 4,
  proof_ensure: res => if res.allowed {
    res.reject_code == 0 && current_status == 0 && res.next_status == 1
  } else {
    res.reject_code >= 1 &&
    res.next_status == current_status &&
    !res.posts_trigger_message &&
    !res.needs_launch &&
    !res.selects_peer_resolver
  },
  proof_ensure: res => if current_status == 1 {
    !res.allowed && res.reject_code == 1
  } else if current_status == 2 {
    !res.allowed && res.reject_code == 2
  } else if mode == 2 && !caller_is_agent {
    !res.allowed && res.reject_code == 3
  } else if mode == 2 && caller_is_agent {
    res.allowed && !res.posts_trigger_message && !res.needs_launch && !res.selects_peer_resolver
  } else if !has_target_channel {
    !res.allowed && res.reject_code == 4
  } else if mode == 0 {
    res.allowed &&
    res.posts_trigger_message &&
    res.selects_peer_resolver == has_peer_resolver &&
    res.needs_launch == !has_peer_resolver
  } else {
    res.allowed &&
    res.posts_trigger_message &&
    !res.selects_peer_resolver &&
    res.needs_launch == target_is_auto_or_unaddressed
  },
} {
  if current_status == 1 {
    {
      allowed: false,
      reject_code: 1,
      next_status: 1,
      posts_trigger_message: false,
      needs_launch: false,
      selects_peer_resolver: false,
    }
  } else if current_status == 2 {
    {
      allowed: false,
      reject_code: 2,
      next_status: 2,
      posts_trigger_message: false,
      needs_launch: false,
      selects_peer_resolver: false,
    }
  } else if mode == 2 {
    if caller_is_agent {
      {
        allowed: true,
        reject_code: 0,
        next_status: 1,
        posts_trigger_message: false,
        needs_launch: false,
        selects_peer_resolver: false,
      }
    } else {
      {
        allowed: false,
        reject_code: 3,
        next_status: 0,
        posts_trigger_message: false,
        needs_launch: false,
        selects_peer_resolver: false,
      }
    }
  } else if !has_target_channel {
    {
      allowed: false,
      reject_code: 4,
      next_status: 0,
      posts_trigger_message: false,
      needs_launch: false,
      selects_peer_resolver: false,
    }
  } else if mode == 0 {
    {
      allowed: true,
      reject_code: 0,
      next_status: 1,
      posts_trigger_message: true,
      needs_launch: !has_peer_resolver,
      selects_peer_resolver: has_peer_resolver,
    }
  } else {
    {
      allowed: true,
      reject_code: 0,
      next_status: 1,
      posts_trigger_message: true,
      needs_launch: target_is_auto_or_unaddressed,
      selects_peer_resolver: false,
    }
  }
}

///|
/// Result of transforming an inline comment anchor span `[anchor_start, anchor_end)`
/// across one atomic text edit `[edit_start, edit_start + del_len) -> ins_len`.
///   - `status == 0`: preserved (edit strictly disjoint from anchor; length conserved)
///   - `status == 1`: updated (partial delete, insert inside, partial/full/enclosing replace)
///   - `status == 2`: deleted (anchor wholly covered by deletion with `ins_len == 0`)
pub(all) struct CommentAnchorTransformResult {
  status : Int
  next_start : Int
  next_end : Int
}

///|
/// Transforms `[anchor_start, anchor_end)` across a single atomic edit
/// `[edit_start, edit_start + del_len)` replaced by `ins_len` characters in a
/// document of length `old_len`. Proved by Z3 via `moon prove`.
///
/// Z3-proved invariants:
///   1. Bounds conservation: `0 <= next_start <= next_end <= old_len - del_len + ins_len`.
///   2. Exact deletion biconditional: `status == 2` iff the edit completely covers
///      the anchor AND inserts zero replacement characters (`ins_len == 0`).
///   3. Survival non-emptiness: whenever `status != 2`, `next_start < next_end`.
///   4. Disjoint preservation: edits strictly before or after the anchor preserve
///      its exact length (`next_end - next_start == anchor_end - anchor_start`).
///   5. In-place re-anchoring: partial deletions, inner insertions, partial overlaps,
///      and full/enclosing replacements map directly onto the updated span.
#export_name("comment_anchor_transform_edit")
pub fn comment_anchor_transform_edit(
  anchor_start : Int,
  anchor_end : Int,
  edit_start : Int,
  del_len : Int,
  ins_len : Int,
  old_len : Int,
) -> CommentAnchorTransformResult where {
  proof_require: old_len >= 1 && old_len <= COMMENT_MAX_OFFSET,
  proof_require: anchor_start >= 0 && anchor_start < anchor_end && anchor_end <= old_len,
  proof_require: edit_start >= 0 && del_len >= 0 && edit_start + del_len <= old_len,
  proof_require: ins_len >= 0 && ins_len <= COMMENT_MAX_OFFSET,
  proof_ensure: res => res.status >= 0 && res.status <= 2,
  proof_ensure: res => res.next_start >= 0 &&
    res.next_start <= res.next_end &&
    res.next_end <= old_len - del_len + ins_len,
  proof_ensure: res => (res.status == 2) ==
    (edit_start <= anchor_start && edit_start + del_len >= anchor_end && ins_len == 0),
  proof_ensure: res => if res.status == 2 {
    res.next_start == res.next_end && res.next_start == edit_start
  } else {
    res.next_start < res.next_end
  },
  proof_ensure: res => if edit_start + del_len <= anchor_start {
    res.status == 0 &&
    res.next_start == anchor_start + (ins_len - del_len) &&
    res.next_end == anchor_end + (ins_len - del_len)
  } else if edit_start >= anchor_end {
    res.status == 0 &&
    res.next_start == anchor_start &&
    res.next_end == anchor_end
  } else if edit_start >= anchor_start && edit_start + del_len <= anchor_end {
    if anchor_end + (ins_len - del_len) > anchor_start {
      res.status == 1 &&
      res.next_start == anchor_start &&
      res.next_end == anchor_end + (ins_len - del_len)
    } else {
      res.status == 2 &&
      res.next_start == edit_start &&
      res.next_end == edit_start
    }
  } else if edit_start <= anchor_start && edit_start + del_len >= anchor_end {
    if ins_len > 0 {
      res.status == 1 &&
      res.next_start == edit_start &&
      res.next_end == edit_start + ins_len
    } else {
      res.status == 2 &&
      res.next_start == edit_start &&
      res.next_end == edit_start
    }
  } else if edit_start < anchor_start {
    res.status == 1 &&
    res.next_start == edit_start + ins_len &&
    res.next_end == anchor_end + (ins_len - del_len)
  } else {
    res.status == 1 &&
    res.next_start == anchor_start &&
    res.next_end == edit_start
  },
} {
  let edit_end = edit_start + del_len
  let delta = ins_len - del_len
  if edit_end <= anchor_start {
    { status: 0, next_start: anchor_start + delta, next_end: anchor_end + delta }
  } else if edit_start >= anchor_end {
    { status: 0, next_start: anchor_start, next_end: anchor_end }
  } else if edit_start >= anchor_start && edit_end <= anchor_end {
    let next_end = anchor_end + delta
    if next_end > anchor_start {
      { status: 1, next_start: anchor_start, next_end }
    } else {
      { status: 2, next_start: edit_start, next_end: edit_start }
    }
  } else if edit_start <= anchor_start && edit_end >= anchor_end {
    if ins_len > 0 {
      { status: 1, next_start: edit_start, next_end: edit_start + ins_len }
    } else {
      { status: 2, next_start: edit_start, next_end: edit_start }
    }
  } else if edit_start < anchor_start {
    { status: 1, next_start: edit_start + ins_len, next_end: anchor_end + delta }
  } else {
    { status: 1, next_start: anchor_start, next_end: edit_start }
  }
}
