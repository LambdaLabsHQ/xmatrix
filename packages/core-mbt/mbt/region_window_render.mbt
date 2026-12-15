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

///|
pub(all) struct ColdStartOpenBundleAdmission {
  admit_channel_metadata : Bool
  admit_window_sidecars : Bool
  admit_immutable_revisions : Bool
  admit_page_documents : Bool
}

///|
/// Formally verified fail-closed admission gate for cold-start persisted
/// `ChannelOpenBundle` sidecars. Proves:
///   - Any user/channel/space/revision mismatch or head regression denies ALL
///     four sidecar categories (fail-closed; zero stale or cross-scope hydration).
///   - Message-window sidecars (`pageEdits`, `agentLaunches`) are admitted ONLY
///     when `entry_tail_seq == catalog_head_seq && bundle_tail_seq == entry_tail_seq`
///     under the exact matching `content_revision`, so appended messages never
///     inherit incomplete sidecar coverage.
///   - Channel metadata, immutable historical revisions, and page documents
///     require exact owner/channel/space/revision identity.
#export_name("cold_start_open_bundle_admission")
pub fn cold_start_open_bundle_admission(
  owner_match : Bool,
  channel_match : Bool,
  space_match : Bool,
  entry_revision : Int,
  bundle_revision : Int,
  catalog_revision : Int,
  entry_tail_seq : Int,
  bundle_tail_seq : Int,
  catalog_head_seq : Int,
) -> ColdStartOpenBundleAdmission where {
  proof_require: entry_revision >= 0 &&
    bundle_revision >= 0 &&
    catalog_revision >= 0 &&
    entry_tail_seq >= 0 &&
    bundle_tail_seq >= 0 &&
    catalog_head_seq >= 0,
  proof_ensure: res => if owner_match &&
    channel_match &&
    space_match &&
    entry_revision == catalog_revision &&
    bundle_revision == entry_revision &&
    entry_tail_seq <= catalog_head_seq {
    res.admit_channel_metadata &&
    res.admit_immutable_revisions &&
    res.admit_page_documents &&
    res.admit_window_sidecars ==
    (entry_tail_seq == catalog_head_seq && bundle_tail_seq == entry_tail_seq)
  } else {
    !res.admit_channel_metadata &&
    !res.admit_window_sidecars &&
    !res.admit_immutable_revisions &&
    !res.admit_page_documents
  },
} {
  let base_ok = owner_match &&
    channel_match &&
    space_match &&
    entry_revision == catalog_revision &&
    bundle_revision == entry_revision &&
    entry_tail_seq <= catalog_head_seq
  let exact_tail = base_ok &&
    entry_tail_seq == catalog_head_seq &&
    bundle_tail_seq == entry_tail_seq
  {
    admit_channel_metadata: base_ok,
    admit_window_sidecars: exact_tail,
    admit_immutable_revisions: base_ok,
    admit_page_documents: base_ok,
  }
}
