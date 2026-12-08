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
