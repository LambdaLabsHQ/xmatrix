///|
/// Formally verified spatial-region final-state rendering & Frame-0 viewport
/// anchor conservation algebra.
///
/// 1. `timeline_top_spacer_anchor_step_x10`:
///    Reserves space above a partial history window in tenths of a pixel.
///    Older rows spend the reserve first. Only a prepend beyond the original
///    reserve needs scroll compensation. A completed document starts at the
///    top, and neither a growing reply nor a smaller viewport can turn the
///    remaining reserve into scrollable content.
///
/// 2. `channel_block_reveal_policy`:
///    Models per-block final-state reveal & late-arrival isolation:
///      - Unrevealed blocks hold until layout-affecting deps settle (or fail with
///        explicit failure/retry exit); collapsed details never block reveal.
///      - Revealed blocks reject late-arriving async dependencies under the same
///        `(block_version, stream_progress)` unless the user explicitly retries.
///      - Real mutations on THAT exact block (higher `block_version` or advancing
///        `stream_progress` within the same version) always allow updates while
///        never unlocking sibling blocks.

///|
pub(all) struct TopSpacerAnchorPlan {
  top_spacer_after_x10 : Int
  scroll_top_after_x10 : Int
  anchor_viewport_y_before_x10 : Int
  anchor_viewport_y_after_x10 : Int
  spacer_retained : Bool
}

///|
#export_name("timeline_top_spacer_anchor_step_x10")
pub fn timeline_top_spacer_anchor_step_x10(
  viewport_height_x10 : Int,
  content_height_before_x10 : Int,
  top_spacer_before_x10 : Int,
  scroll_top_before_x10 : Int,
  anchor_doc_top_before_x10 : Int,
  prepended_height_x10 : Int,
  has_older_after : Bool,
  already_revealed : Bool,
  user_driving_scroll : Bool,
) -> TopSpacerAnchorPlan where {
  proof_require: viewport_height_x10 > 0 &&
    content_height_before_x10 >= 0 &&
    top_spacer_before_x10 >= 0 &&
    scroll_top_before_x10 >= 0 &&
    anchor_doc_top_before_x10 >= 0 &&
    prepended_height_x10 >= 0,
  proof_ensure: res => res.top_spacer_after_x10 >= 0 &&
    res.scroll_top_after_x10 >= 0 &&
    res.spacer_retained == (res.top_spacer_after_x10 > 0) &&
    res.anchor_viewport_y_before_x10 ==
    top_spacer_before_x10 + anchor_doc_top_before_x10 - scroll_top_before_x10 &&
    res.anchor_viewport_y_after_x10 ==
    res.top_spacer_after_x10 +
    anchor_doc_top_before_x10 +
    prepended_height_x10 -
    res.scroll_top_after_x10,
  proof_ensure: res => if !already_revealed {
    res.scroll_top_after_x10 == scroll_top_before_x10 &&
    res.top_spacer_after_x10 ==
    (if has_older_after &&
      content_height_before_x10 + prepended_height_x10 < viewport_height_x10 {
      viewport_height_x10 - (content_height_before_x10 + prepended_height_x10)
    } else {
      0
    })
  } else if top_spacer_before_x10 > 0 {
    res.top_spacer_after_x10 ==
    (if !has_older_after ||
      content_height_before_x10 + prepended_height_x10 >= viewport_height_x10 ||
      prepended_height_x10 >= top_spacer_before_x10 {
      0
    } else if content_height_before_x10 + top_spacer_before_x10 > viewport_height_x10 {
      viewport_height_x10 - content_height_before_x10 - prepended_height_x10
    } else {
      top_spacer_before_x10 - prepended_height_x10
    }) &&
    (if user_driving_scroll || prepended_height_x10 < top_spacer_before_x10 {
      res.scroll_top_after_x10 == scroll_top_before_x10
    } else {
      res.anchor_viewport_y_after_x10 == res.anchor_viewport_y_before_x10
    })
  } else {
    res.top_spacer_after_x10 == 0 &&
    (if user_driving_scroll {
      res.scroll_top_after_x10 == scroll_top_before_x10
    } else if content_height_before_x10 >= viewport_height_x10 {
      res.anchor_viewport_y_after_x10 == res.anchor_viewport_y_before_x10
    } else {
      res.scroll_top_after_x10 ==
      scroll_top_before_x10 +
      (if content_height_before_x10 + prepended_height_x10 > viewport_height_x10 {
        content_height_before_x10 + prepended_height_x10 - viewport_height_x10
      } else {
        0
      })
    })
  },
} {
  let anchor_before = top_spacer_before_x10 +
    anchor_doc_top_before_x10 -
    scroll_top_before_x10
  let content_after = content_height_before_x10 + prepended_height_x10
  let free_space = if has_older_after && content_after < viewport_height_x10 {
    viewport_height_x10 - content_after
  } else {
    0
  }
  let remaining = top_spacer_before_x10 - prepended_height_x10
  let top_spacer_after = if !already_revealed || remaining >= free_space {
    free_space
  } else if remaining > 0 {
    remaining
  } else {
    0
  }
  let scroll_top_after = if !already_revealed || user_driving_scroll {
    scroll_top_before_x10
  } else if top_spacer_before_x10 > 0 {
    let absorbed = if prepended_height_x10 < top_spacer_before_x10 {
      prepended_height_x10
    } else {
      top_spacer_before_x10
    }
    scroll_top_before_x10 + (prepended_height_x10 - absorbed)
  } else if content_height_before_x10 >= viewport_height_x10 {
    scroll_top_before_x10 + prepended_height_x10
  } else if content_after > viewport_height_x10 {
    scroll_top_before_x10 + (content_after - viewport_height_x10)
  } else {
    scroll_top_before_x10
  }
  let anchor_after = top_spacer_after +
    anchor_doc_top_before_x10 +
    prepended_height_x10 -
    scroll_top_after
  {
    top_spacer_after_x10: top_spacer_after,
    scroll_top_after_x10: scroll_top_after,
    anchor_viewport_y_before_x10: anchor_before,
    anchor_viewport_y_after_x10: anchor_after,
    spacer_retained: top_spacer_after > 0,
  }
}

///|
pub(all) struct BlockRevealDecision {
  /// 0 = hold_for_deps, 1 = reveal_final, 2 = reveal_failed, 3 = keep_frozen
  action : Int
  allow_layout_mutation : Bool
  is_real_block_write : Bool
  next_revealed : Bool
}

///|
#export_name("channel_block_reveal_policy")
pub fn channel_block_reveal_policy(
  already_revealed : Bool,
  layout_deps_ready : Bool,
  dep_failed_or_timed_out : Bool,
  is_collapsed_detail : Bool,
  revealed_block_version : Int,
  incoming_block_version : Int,
  revealed_stream_progress : Int,
  incoming_stream_progress : Int,
  is_manual_retry : Bool,
) -> BlockRevealDecision where {
  proof_require: revealed_block_version >= 0 &&
    incoming_block_version >= 0 &&
    revealed_stream_progress >= 0 &&
    incoming_stream_progress >= 0,
  proof_ensure: res => res.is_real_block_write ==
    (incoming_block_version > revealed_block_version ||
    (incoming_block_version == revealed_block_version &&
    incoming_stream_progress > revealed_stream_progress)) &&
    res.action >= 0 &&
    res.action <= 3 &&
    res.allow_layout_mutation == (res.action == 1 || res.action == 2) &&
    res.next_revealed == (already_revealed || res.action == 1 || res.action == 2),
  proof_ensure: res => if !already_revealed {
    if layout_deps_ready || is_collapsed_detail {
      res.action == 1
    } else if dep_failed_or_timed_out {
      res.action == 2
    } else {
      res.action == 0
    }
  } else if !res.is_real_block_write && !is_manual_retry {
    res.action == 3
  } else if layout_deps_ready || is_collapsed_detail {
    res.action == 1
  } else if dep_failed_or_timed_out {
    res.action == 2
  } else {
    res.action == 3
  },
} {
  let is_real_block_write = incoming_block_version > revealed_block_version ||
    (incoming_block_version == revealed_block_version &&
    incoming_stream_progress > revealed_stream_progress)
  let action = if !already_revealed {
    if layout_deps_ready || is_collapsed_detail {
      1
    } else if dep_failed_or_timed_out {
      2
    } else {
      0
    }
  } else if !is_real_block_write && !is_manual_retry {
    3
  } else if layout_deps_ready || is_collapsed_detail {
    1
  } else if dep_failed_or_timed_out {
    2
  } else {
    3
  }
  let allow_layout_mutation = action == 1 || action == 2
  let next_revealed = already_revealed || allow_layout_mutation
  { action, allow_layout_mutation, is_real_block_write, next_revealed }
}

///|
pub(all) struct FlowOpeningRegionDecision {
  /// 0 = HoldHidden, 1 = RevealHandover, 2 = Open
  phase : Int
  show_opening_tail : Bool
  hide_opening_tail : Bool
  show_opening_skeleton : Bool
  mount_virtual_list : Bool
  hide_virtual_list : Bool
  freeze_opening_anchor : Bool
}

///|
/// Formally verified authoritative-window & jump-target readiness check for Flow
/// opening. Proves:
///   - A stale window behind `known_head_seq` is ALWAYS incomplete unless the
///     read failed or timed out.
///   - A sparse WS-only tail is ALWAYS incomplete unless failed/timed out.
///   - An unloaded opening jump target (sidebar preview or `#doc:` link) is
///     ALWAYS incomplete until it loads or history seek is exhausted.
#export_name("flow_opening_window_incomplete")
pub fn flow_opening_window_incomplete(
  known_head_seq : Int,
  window_tail_seq : Int,
  is_sparse_tail : Bool,
  has_opening_target : Bool,
  target_in_rows : Bool,
  target_seek_exhausted : Bool,
  read_failed_or_timed_out : Bool,
) -> Bool where {
  proof_require: known_head_seq >= 0 && window_tail_seq >= 0,
  proof_ensure: res => if read_failed_or_timed_out {
    !res
  } else if (known_head_seq > 0 && window_tail_seq < known_head_seq) ||
    is_sparse_tail ||
    (has_opening_target && !target_in_rows && !target_seek_exhausted) {
    res
  } else {
    !res
  },
} {
  if read_failed_or_timed_out {
    false
  } else if known_head_seq > 0 && window_tail_seq < known_head_seq {
    true
  } else if is_sparse_tail {
    true
  } else {
    has_opening_target && !target_in_rows && !target_seek_exhausted
  }
}

///|
/// Formally verified viewport-measurement, full-viewport fill, and visible
/// layout-dependency readiness check for Flow opening. Proves:
///   - Outside page margins, an unmeasured Frame-0 viewport (`!viewport_measured`
///     or `!viewport_has_height`) is ALWAYS incomplete (unless timed out).
///   - An under-filled viewport that can expand locally or fetch older history
///     is ALWAYS incomplete.
///   - Pending visible layout dependencies (Memory embeds, PageEditCards,
///     visible invocation chips) hold reveal until settled or timed out.
#export_name("flow_opening_viewport_incomplete")
pub fn flow_opening_viewport_incomplete(
  in_page_margin : Bool,
  viewport_has_height : Bool,
  viewport_measured : Bool,
  needs_local_expansion : Bool,
  needs_older_fetch : Bool,
  visible_layout_pending : Bool,
  read_failed_or_timed_out : Bool,
) -> Bool where {
  proof_ensure: res => if in_page_margin {
    !res
  } else if needs_local_expansion || needs_older_fetch {
    res
  } else if read_failed_or_timed_out {
    !res
  } else {
    res == (!viewport_has_height || !viewport_measured || visible_layout_pending)
  },
} {
  if in_page_margin {
    false
  } else if needs_local_expansion || needs_older_fetch {
    true
  } else if read_failed_or_timed_out {
    false
  } else {
    !viewport_has_height || !viewport_measured || visible_layout_pending
  }
}

///|
/// Formally verified atomic region-reveal phase gate for Flow/Channel opening.
/// Proves:
///   - Whenever either `window_incomplete` or `viewport_incomplete` holds, the
///     gate stays in `phase == 0` (`HoldHidden`), keeps the opening tail hidden
///     behind the skeleton, NEVER mounts `<Virtuoso>` (`mount_virtual_list == false`),
///     and leaves the opening anchor unfrozen so incoming rows/targets converge.
///   - During `phase == 1` (`RevealHandover`), the opening tail is exclusively
///     visible while `<Virtuoso>` is strictly hidden (`hide_virtual_list == true`),
///     and the opening anchor freezes at the exact reveal commit.
///   - At no state are both the opening tail and `<Virtuoso>` simultaneously visible.
#export_name("flow_opening_region_gate")
pub fn flow_opening_region_gate(
  has_rows : Bool,
  skip_tail_opening : Bool,
  list_already_open : Bool,
  window_incomplete : Bool,
  viewport_incomplete : Bool,
) -> FlowOpeningRegionDecision where {
  proof_ensure: res => res.phase >= 0 &&
    res.phase <= 2 &&
    res.show_opening_tail == (res.phase == 0 || res.phase == 1) &&
    res.hide_opening_tail == (res.phase == 0) &&
    res.show_opening_skeleton == (res.phase == 0) &&
    res.hide_virtual_list == (res.phase == 1) &&
    res.freeze_opening_anchor == (res.phase == 1) &&
    !(res.show_opening_tail && !res.hide_opening_tail && res.mount_virtual_list && !res.hide_virtual_list),
  proof_ensure: res => if !has_rows || skip_tail_opening || list_already_open {
    res.phase == 2 && res.mount_virtual_list == has_rows
  } else if window_incomplete || viewport_incomplete {
    res.phase == 0 && !res.mount_virtual_list
  } else {
    res.phase == 1 && res.mount_virtual_list
  },
} {
  if !has_rows || skip_tail_opening || list_already_open {
    {
      phase: 2,
      show_opening_tail: false,
      hide_opening_tail: false,
      show_opening_skeleton: false,
      mount_virtual_list: has_rows,
      hide_virtual_list: false,
      freeze_opening_anchor: false,
    }
  } else if window_incomplete || viewport_incomplete {
    {
      phase: 0,
      show_opening_tail: true,
      hide_opening_tail: true,
      show_opening_skeleton: true,
      mount_virtual_list: false,
      hide_virtual_list: false,
      freeze_opening_anchor: false,
    }
  } else {
    {
      phase: 1,
      show_opening_tail: true,
      hide_opening_tail: false,
      show_opening_skeleton: false,
      mount_virtual_list: true,
      hide_virtual_list: true,
      freeze_opening_anchor: true,
    }
  }
}

///|
pub(all) struct ColdStartListPaintDecision {
  /// 0 = Live, 1 = Held, 2 = Cached, 3 = EmptyConfirmed, 4 = LoadingWait, 5 = Skeleton
  source : Int
  /// 0 = None, 1 = DirectRows, 2 = DirectFirstScreen, 3 = VirtualList
  render_mode : Int
  show_skeleton : Bool
  confirmed : Bool
}

///|
/// Formally verified zero-flash cold-start and refresh paint policy for the
/// Channel list. Proves:
///   - Frame 0 never flashes a skeleton before `skeleton_delay_elapsed`, even
///     while local/IDB startup cache is still resolving.
///   - Once `live_loaded` is true, presentation strictly uses authoritative live
///     rows (or `EmptyConfirmed`) and never falls back to cached rows or skeleton.
///   - Whenever rows are present (`active_count > 0`), `render_mode` is NEVER `0`
///     (specifically, before `virtual_scroll_root_ready`, large lists render
///     `DirectFirstScreen` instead of returning `null` and blanking a frame).
#export_name("cold_start_list_paint_policy")
pub fn cold_start_list_paint_policy(
  live_loaded : Bool,
  live_count : Int,
  has_held_rows : Bool,
  held_count : Int,
  cached_count : Int,
  loading_or_auth_pending : Bool,
  skeleton_delay_elapsed : Bool,
  virtual_scroll_root_ready : Bool,
  direct_row_limit : Int,
) -> ColdStartListPaintDecision where {
  proof_require: live_count >= 0 &&
    held_count >= 0 &&
    cached_count >= 0 &&
    direct_row_limit >= 1,
  proof_ensure: res => res.source >= 0 &&
    res.source <= 5 &&
    res.render_mode >= 0 &&
    res.render_mode <= 3 &&
    res.show_skeleton == (res.source == 5) &&
    res.confirmed == (live_loaded || has_held_rows),
  proof_ensure: res => if live_loaded {
    !res.show_skeleton &&
    (if live_count > 0 { res.source == 0 && res.render_mode != 0 } else { res.source == 3 && res.render_mode == 0 })
  } else if has_held_rows {
    !res.show_skeleton &&
    (if held_count > 0 { res.source == 1 && res.render_mode != 0 } else { res.source == 3 && res.render_mode == 0 })
  } else if cached_count > 0 {
    !res.show_skeleton && res.source == 2 && res.render_mode != 0
  } else if loading_or_auth_pending && skeleton_delay_elapsed {
    res.source == 5 && res.render_mode == 0
  } else {
    res.source == 4 && res.render_mode == 0 && !res.show_skeleton
  },
  proof_ensure: res => if res.render_mode == 3 { virtual_scroll_root_ready } else { true },
} {
  let source = if live_loaded {
    if live_count > 0 { 0 } else { 3 }
  } else if has_held_rows {
    if held_count > 0 { 1 } else { 3 }
  } else if cached_count > 0 {
    2
  } else if loading_or_auth_pending && skeleton_delay_elapsed {
    5
  } else {
    4
  }
  let active_count = if source == 0 {
    live_count
  } else if source == 1 {
    held_count
  } else if source == 2 {
    cached_count
  } else {
    0
  }
  let render_mode = if active_count == 0 {
    0
  } else if active_count <= direct_row_limit {
    1
  } else if virtual_scroll_root_ready {
    3
  } else {
    2
  }
  {
    source,
    render_mode,
    show_skeleton: source == 5,
    confirmed: live_loaded || has_held_rows,
  }
}
