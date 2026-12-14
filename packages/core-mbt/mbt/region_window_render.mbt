///|
/// Formally verified spatial-region final-state rendering & Frame-0 viewport
/// anchor conservation algebra.
///
/// 1. `timeline_top_spacer_anchor_step_x10`:
///    Models Frame-0 under-filled top spacer + prepend scroll compensation in
///    tenth-pixel integer units (`px * 10`), proving:
///      - Exact 0px viewport-Y conservation (`anchor_viewport_y_after == before`)
///        across under-filled prepend, cross-threshold overflow, and full-scroll
///        prepend whenever `!user_driving_scroll`.
///      - Counterexample protection for `hasOlder: true -> false`: once a reading
///        session established a top spacer (`top_spacer_before_x10 > 0`), remaining
///        blank space is retained for the rest of the reading session instead of
///        collapsing and jumping read text upward.
///      - Short conversations confirmed `!has_older_after` before first reveal keep
///        `top_spacer_after_x10 == 0` (top-aligned).
///      - User scroll/drag (`user_driving_scroll`) is never fought.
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
    (if prepended_height_x10 < top_spacer_before_x10 {
      top_spacer_before_x10 - prepended_height_x10
    } else {
      0
    }) &&
    (if user_driving_scroll {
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
  let top_spacer_after = if !already_revealed {
    if has_older_after && content_after < viewport_height_x10 {
      viewport_height_x10 - content_after
    } else {
      0
    }
  } else if top_spacer_before_x10 > 0 {
    if prepended_height_x10 < top_spacer_before_x10 {
      top_spacer_before_x10 - prepended_height_x10
    } else {
      0
    }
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
