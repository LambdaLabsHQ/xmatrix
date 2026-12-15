///|
/// Verified working-cursor geometry, viewport bucketing, and collaborative ink-span algebra.

///|
/// Both Humans and Agents are offscreen-notable for every active verb (`reading`,
/// `thinking`, `tool`, `writing`, `editing`, `waiting`, and forward-compatible active
/// verbs); only `idle` (`0`) stays off the viewport edge rail.
#export_name("cursor_is_offscreen_notable")
pub fn cursor_is_offscreen_notable(verb : Int) -> Bool where {
  proof_ensure: res => res == (verb != 0),
} {
  verb != 0
}

///|
#export_name("cursor_offscreen_priority")
pub fn cursor_offscreen_priority(
  waiting_on_viewer : Bool,
  verb : Int,
  active : Bool,
) -> Int where {
  proof_ensure: res => res >= 1 && res <= 5,
  proof_ensure: res => if waiting_on_viewer {
    res == 5
  } else if verb == 4 || verb == 5 {
    res == 4
  } else if verb == 2 || verb == 3 {
    res == 3
  } else if active {
    res == 2
  } else {
    res == 1
  },
} {
  if waiting_on_viewer {
    5
  } else if verb == 4 || verb == 5 {
    4
  } else if verb == 2 || verb == 3 {
    3
  } else if active {
    2
  } else {
    1
  }
}

///|
/// Viewport bucket codes:
///   0 = above (bottom < vp_top)
///   1 = in_view (not top-clipped)
///   2 = below (top > vp_bottom)
///   3 = in_view_top_clipped (top < vp_top - 2 && bottom > vp_top + 4)
#export_name("cursor_viewport_bucket")
pub fn cursor_viewport_bucket(
  top : Int,
  bottom : Int,
  vp_top : Int,
  vp_bottom : Int,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => if bottom < vp_top {
    res == 0
  } else if top > vp_bottom {
    res == 2
  } else if top < vp_top - 2 && bottom > vp_top + 4 {
    res == 3
  } else {
    res == 1
  },
} {
  if bottom < vp_top {
    0
  } else if top > vp_bottom {
    2
  } else if top < vp_top - 2 && bottom > vp_top + 4 {
    3
  } else {
    1
  }
}

///|
pub(all) struct InkSpan {
  span_start : Int
  span_end : Int
}

///|
#export_name("cursor_ink_span_bounds")
pub fn cursor_ink_span_bounds(
  cur_len : Int,
  prefix : Int,
  suffix : Int,
) -> InkSpan where {
  proof_require: cur_len >= 0,
  proof_require: prefix >= 0 && prefix <= cur_len,
  proof_require: suffix >= 0 && suffix <= cur_len,
  proof_ensure: res => res.span_start >= 0 &&
    res.span_start <= res.span_end &&
    res.span_end <= cur_len,
} {
  let span_start = if prefix >= 4 { prefix } else { 0 }
  let span_end = if suffix >= 4 && cur_len - suffix >= span_start {
    cur_len - suffix
  } else {
    cur_len
  }
  { span_start, span_end }
}

///|
#export_name("cursor_clamp_anchor_x")
pub fn cursor_clamp_anchor_x(
  desired : Int,
  width : Int,
  avail_width : Int,
) -> Int where {
  proof_require: width >= 0,
  proof_require: avail_width >= 0,
  proof_ensure: res => res >= 0,
  proof_ensure: res => if width <= avail_width {
    res + width <= avail_width
  } else {
    res == 0
  },
} {
  let max_x = if avail_width > width { avail_width - width } else { 0 }
  if desired < 0 {
    0
  } else if desired > max_x {
    max_x
  } else {
    desired
  }
}

///|
pub(all) struct CursorHorizontalSpan {
  left : Int
  right : Int
  width : Int
}

///|
/// Intersects an outer visible horizontal span `[outer_left, outer_right]` with an
/// enclosing display container `[inner_left, inner_right]` inset on both sides by
/// `inset` px. Returns a non-negative clamped span `[left, right]` with `width = right - left`.
#export_name("cursor_intersect_span")
pub fn cursor_intersect_span(
  outer_left : Int,
  outer_right : Int,
  inner_left : Int,
  inner_right : Int,
  inset : Int,
) -> CursorHorizontalSpan where {
  proof_require: inset >= 0,
  proof_ensure: res => res.width >= 0 && res.right == res.left + res.width,
  proof_ensure: res => res.left ==
    (if inner_left + inset > outer_left {
      inner_left + inset
    } else {
      outer_left
    }),
  proof_ensure: res => if (if inner_right - inset < outer_right {
      inner_right - inset
    } else {
      outer_right
    }) > res.left {
    res.right ==
      (if inner_right - inset < outer_right {
        inner_right - inset
      } else {
        outer_right
      }) &&
    res.right <= outer_right &&
    res.right <= inner_right - inset
  } else {
    res.width == 0
  },
} {
  let inner_start = inner_left + inset
  let inner_end = inner_right - inset
  let left = if inner_start > outer_left { inner_start } else { outer_left }
  let raw_right = if inner_end < outer_right { inner_end } else { outer_right }
  if raw_right > left {
    { left, right: raw_right, width: raw_right - left }
  } else {
    { left, right: left, width: 0 }
  }
}

///|
/// Computes the maximum per-flag width (in integer px) so `count` side-by-side
/// cursor flags separated by `gap` px fit strictly within `avail_width` px.
#export_name("cursor_row_flag_limit")
pub fn cursor_row_flag_limit(
  avail_width : Int,
  count : Int,
  gap : Int,
) -> Int where {
  proof_require: avail_width >= 0,
  proof_require: count >= 1,
  proof_require: gap >= 0,
  proof_ensure: res => res >= 0 && res <= avail_width,
  proof_ensure: res => if gap * (count - 1) >= avail_width {
    res == 0
  } else {
    res * count + gap * (count - 1) <= avail_width &&
    (res + 1) * count + gap * (count - 1) > avail_width
  },
} {
  let total_gap = gap * (count - 1)
  if total_gap >= avail_width {
    0
  } else {
    (avail_width - total_gap) / count
  }
}

///|
/// Exact-1 Channel Agent cursor placement slot algebra:
///   0 = none                     (strictly when `!is_online` — stopped/offline Agents render 0 cursors)
///   1 = live_memory              (active Agent currently focused on a Memory page)
///   2 = comment_thread           (Agent anchored on a hosted inline comment whose parent block is visible)
///   3 = host_block               (Agent anchored on a directly resolved visible host block)
///   4 = unloaded_older_offscreen (Agent anchored on an unloaded older history block)
///   5 = fallback_last_host       (online Agent falling back to the Channel's latest visible host block)
///   6 = tail_slot                (online Agent in a Channel with no renderable host blocks yet)
#export_name("cursor_agent_placement_slot")
pub fn cursor_agent_placement_slot(
  is_online : Bool,
  is_active : Bool,
  has_target_page : Bool,
  has_comment_host : Bool,
  has_resolved_host_block : Bool,
  is_unloaded_older_block : Bool,
  has_last_host_block : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 6,
  proof_ensure: res => is_online == (res != 0),
  proof_ensure: res => if !is_online {
    res == 0
  } else if is_active && has_target_page {
    res == 1
  } else if has_comment_host {
    res == 2
  } else if has_resolved_host_block {
    res == 3
  } else if is_unloaded_older_block {
    res == 4
  } else if has_last_host_block {
    res == 5
  } else {
    res == 6
  },
} {
  if !is_online {
    0
  } else if is_active && has_target_page {
    1
  } else if has_comment_host {
    2
  } else if has_resolved_host_block {
    3
  } else if is_unloaded_older_block {
    4
  } else if has_last_host_block {
    5
  } else {
    6
  }
}

///|
/// Cold-start / reload fallback block selection for an online Agent with no live
/// `working_presence` record yet:
///   0 = none
///   1 = last_authored (latest block created or edited by this Agent)
///   2 = active_message (triggering input message from runtimeState.activeMessageId)
///   3 = last_host (latest visible host block in the Channel)
///
/// Law:
/// - When both `last_authored` and `active_message` exist in the timeline, pick
///   whichever appears at the later timeline index (`last_authored_idx >= active_msg_idx`
///   prefers `last_authored`, preventing a written/edited reply from regressing back up
///   to its triggering prompt while still advancing to a newer follow-up summon).
#export_name("cursor_fallback_block_choice")
pub fn cursor_fallback_block_choice(
  has_last_authored : Bool,
  last_authored_idx : Int,
  has_active_msg : Bool,
  active_msg_idx : Int,
  has_last_host : Bool,
) -> Int where {
  proof_require: last_authored_idx >= 0,
  proof_require: active_msg_idx >= 0,
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => if has_last_authored && has_active_msg {
    if last_authored_idx >= active_msg_idx {
      res == 1
    } else {
      res == 2
    }
  } else if has_last_authored {
    res == 1
  } else if has_active_msg {
    res == 2
  } else if has_last_host {
    res == 3
  } else {
    res == 0
  },
} {
  if has_last_authored && has_active_msg {
    if last_authored_idx >= active_msg_idx {
      1
    } else {
      2
    }
  } else if has_last_authored {
    1
  } else if has_active_msg {
    2
  } else if has_last_host {
    3
  } else {
    0
  }
}
