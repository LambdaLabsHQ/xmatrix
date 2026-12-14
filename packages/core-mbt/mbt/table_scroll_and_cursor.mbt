///|
/// Formally verified wide-table horizontal scrollport, short-cell width, and
/// local-human-cursor scrollport clipping & layout algebra.
///
/// Unifies Channel read mode, Channel `LiveBlockEditor`, Page live editor,
/// Page static preview/history/diff, and Public Page under a single Z3-proved
/// mathematical contract:
///   1. Table horizontal scroll bounds & caret reveal (`x10` tenth-pixel units):
///      - `table_max_scroll_left_x10`: exact non-negative scroll range.
///      - `table_clamp_scroll_left_x10`: always within `[0, max_scroll]`.
///      - `table_can_scroll_horizontally_x10`: exact overflow-x scrollport test.
///      - `table_reveal_caret_scroll_x10`: reveals an off-viewport caret inside
///        a wide table while remaining strictly idempotent (never fighting user
///        trackpad/wheel/touch horizontal scroll) when the caret is already inside
///        the padded viewport window.
///      - `table_scroll_wrapper_tabindex`: static/read surfaces keep `tabIndex=0`
///        for keyboard scrolling; `contenteditable` NodeViews omit `tabIndex`
///        (`-1`) so focus never splits away from ProseMirror.
///   2. Short table cell classification (`table_cell_char_width`, `table_cell_is_short_codes`):
///      - Single O(n) Unicode-width rule (CJK/Hangul/Fullwidth = 2, others = 1;
///        surrogate pairs counted as 1 char) shared identically across Channel
///        read/edit and Page read/edit/public views.
///   3. Local human editor cursor geometry & horizontal scrollport clipping (`x2`
///      half-pixel units, `x4` quarter-pixel caret input for exact half-px bar centering):
///      - Hides the custom caret bar and avatar pill whenever the caret is scrolled
///        horizontally outside its enclosing `.message-table-scroll` / `<pre>` viewport
///        so the overlay never floats into empty margins.
///      - Clamps inline/floating pill coordinates strictly inside the intersection
///        of the editor container and the active horizontal scrollport.

///|
pub struct LocalCursorLayoutX2 {
  visible : Bool
  bar_left_x2 : Int
  bar_top_x2 : Int
  bar_height_x2 : Int
  pill_left_x2 : Int
  pill_top_x2 : Int
  /// 0 = inline, 1 = above, 2 = below
  placement : Int
}

///|
#export_name("table_max_scroll_left_x10")
pub fn table_max_scroll_left_x10(
  scroll_width_x10 : Int,
  client_width_x10 : Int,
) -> Int where {
  proof_require: scroll_width_x10 >= 0 && client_width_x10 >= 0,
  proof_ensure: res => res >= 0 &&
    (if scroll_width_x10 <= client_width_x10 {
      res == 0
    } else {
      res == scroll_width_x10 - client_width_x10
    }),
} {
  if scroll_width_x10 <= client_width_x10 {
    0
  } else {
    scroll_width_x10 - client_width_x10
  }
}

///|
#export_name("table_clamp_scroll_left_x10")
pub fn table_clamp_scroll_left_x10(
  desired_x10 : Int,
  scroll_width_x10 : Int,
  client_width_x10 : Int,
) -> Int where {
  proof_require: scroll_width_x10 >= 0 && client_width_x10 >= 0,
  proof_ensure: res => res >= 0 &&
    (if scroll_width_x10 <= client_width_x10 {
      res == 0
    } else if desired_x10 <= 0 {
      res == 0
    } else if desired_x10 >= scroll_width_x10 - client_width_x10 {
      res == scroll_width_x10 - client_width_x10
    } else {
      res == desired_x10
    }),
} {
  let max_scroll = table_max_scroll_left_x10(scroll_width_x10, client_width_x10)
  if desired_x10 <= 0 {
    0
  } else if desired_x10 >= max_scroll {
    max_scroll
  } else {
    desired_x10
  }
}

///|
#export_name("table_can_scroll_horizontally_x10")
pub fn table_can_scroll_horizontally_x10(
  scroll_width_x10 : Int,
  client_width_x10 : Int,
  tolerance_x10 : Int,
) -> Bool where {
  proof_require: scroll_width_x10 >= 0 &&
    client_width_x10 >= 0 &&
    tolerance_x10 >= 0,
  proof_ensure: res => res == (scroll_width_x10 > client_width_x10 + tolerance_x10),
} {
  scroll_width_x10 > client_width_x10 + tolerance_x10
}

///|
#export_name("table_reveal_caret_scroll_x10")
pub fn table_reveal_caret_scroll_x10(
  scroll_left_x10 : Int,
  client_width_x10 : Int,
  scroll_width_x10 : Int,
  caret_left_x10 : Int,
  caret_right_x10 : Int,
  margin_x10 : Int,
) -> Int where {
  proof_require: client_width_x10 >= 0 &&
    client_width_x10 <= 100_000_000 &&
    scroll_width_x10 >= 0 &&
    scroll_width_x10 <= 100_000_000 &&
    margin_x10 >= 0 &&
    margin_x10 <= 100_000_000 &&
    caret_left_x10 >= -100_000_000 &&
    caret_right_x10 <= 100_000_000 &&
    caret_right_x10 >= caret_left_x10,
  proof_ensure: res => res >= 0 &&
    (if scroll_width_x10 <= client_width_x10 {
      res == 0
    } else {
      res <= scroll_width_x10 - client_width_x10
    }),
  proof_ensure: res => if scroll_width_x10 > client_width_x10 &&
    scroll_left_x10 >= 0 &&
    scroll_left_x10 <= scroll_width_x10 - client_width_x10 &&
    margin_x10 <= client_width_x10 / 2 &&
    caret_left_x10 >= scroll_left_x10 + margin_x10 &&
    caret_right_x10 <= scroll_left_x10 + client_width_x10 - margin_x10 {
    res == scroll_left_x10
  } else {
    true
  },
} {
  let max_scroll = table_max_scroll_left_x10(scroll_width_x10, client_width_x10)
  if max_scroll == 0 {
    0
  } else {
    let clamped = table_clamp_scroll_left_x10(
      scroll_left_x10,
      scroll_width_x10,
      client_width_x10,
    )
    let half_w = client_width_x10 / 2
    let eff_margin = if margin_x10 > half_w { half_w } else { margin_x10 }
    let vis_left = clamped + eff_margin
    let vis_right = clamped + client_width_x10 - eff_margin
    if caret_left_x10 < vis_left {
      table_clamp_scroll_left_x10(
        caret_left_x10 - eff_margin,
        scroll_width_x10,
        client_width_x10,
      )
    } else if caret_right_x10 > vis_right {
      table_clamp_scroll_left_x10(
        caret_right_x10 - client_width_x10 + eff_margin,
        scroll_width_x10,
        client_width_x10,
      )
    } else {
      clamped
    }
  }
}

///|
#export_name("table_scroll_wrapper_tabindex")
pub fn table_scroll_wrapper_tabindex(editable : Bool) -> Int where {
  proof_ensure: res => if editable { res == -1 } else { res == 0 },
} {
  if editable { -1 } else { 0 }
}

///|
#export_name("table_cell_char_width")
pub fn table_cell_char_width(code : Int) -> Int where {
  proof_require: code >= 0,
  proof_ensure: res => res == 1 || res == 2,
  proof_ensure: res => (res == 2) ==
    (
      (code >= 0x2E80 && code <= 0x9FFF) ||
      (code >= 0xAC00 && code <= 0xD7AF) ||
      (code >= 0xFF00 && code <= 0xFFEF)
    ),
} {
  if (code >= 0x2E80 && code <= 0x9FFF) ||
    (code >= 0xAC00 && code <= 0xD7AF) ||
    (code >= 0xFF00 && code <= 0xFFEF) {
    2
  } else {
    1
  }
}

///|
/// Bounded wrapper exposing only `1 <= res <= 2` to loop callers so Z3 does not
/// case-split the 3 character-class ranges inside `table_cell_is_short_codes`.
fn table_cell_code_width(code : Int) -> Int where {
  proof_ensure: res => res == 1 || res == 2,
} {
  if code >= 0 {
    table_cell_char_width(code)
  } else {
    1
  }
}

///|
priv struct TableCellUnitStep {
  code_units : Int
  display_width : Int
}

///|
/// Exact UTF-16 unit classification: a valid surrogate pair
/// (`0xD800..0xDBFF` followed by `0xDC00..0xDFFF` when `has_next`) consumes
/// exactly 2 code units and contributes display width 1; any other unit
/// consumes 1 code unit and contributes `table_cell_code_width(code)`.
fn table_cell_classify_unit(
  code : Int,
  next_code : Int,
  has_next : Bool,
) -> TableCellUnitStep where {
  proof_ensure: res => res.code_units == 1 || res.code_units == 2,
  proof_ensure: res => res.display_width == 1 || res.display_width == 2,
  proof_ensure: res => (res.code_units == 2) ==
    (
      has_next &&
      code >= 0xD800 &&
      code <= 0xDBFF &&
      next_code >= 0xDC00 &&
      next_code <= 0xDFFF
    ),
  proof_ensure: res => res.code_units != 2 || res.display_width == 1,
} {
  if has_next &&
    code >= 0xD800 &&
    code <= 0xDBFF &&
    next_code >= 0xDC00 &&
    next_code <= 0xDFFF {
    { code_units: 2, display_width: 1 }
  } else {
    { code_units: 1, display_width: table_cell_code_width(code) }
  }
}

///|
/// Exact inclusive display-width budget check for one character step:
/// proves universally that a cell whose trimmed display width equals `max_width`
/// stays short (`true`), and only strictly exceeding `max_width` overflows (`false`).
fn table_cell_step_fits(width : Int, char_width : Int, max_width : Int) -> Bool where {
  proof_require: width >= 0 && char_width >= 1 && char_width <= 2 && max_width >= 0,
  proof_ensure: res => res == (width + char_width <= max_width),
} {
  width + char_width <= max_width
}

///|
/// Single-pass O(n) short-cell classifier over UTF-16 code units.
/// Trims leading/trailing Unicode whitespace, counts UTF-16 surrogate pairs
/// as one character (width 1) and CJK/Hangul/Fullwidth characters as width 2,
/// and returns true iff total display width <= `max_width`.
#export_name("table_cell_is_short_codes")
pub fn table_cell_is_short_codes(
  codes : FixedArray[Int],
  max_width : Int,
) -> Bool where {
  proof_require: max_width >= 0,
  proof_ensure: res => if codes.length() == 0 { res } else { true },
} {
  let len = codes.length()
  let span_start = for i = 0; i < len; i = i + 1 {
    if !is_js_ws_code(codes[i]) {
      break i
    }
  } nobreak {
    i
  } where {
    proof_invariant: i >= 0 && i <= len,
    proof_yield: r => r >= 0 && r <= len,
  }
  let span_end = for offset = 0; offset < len - span_start; offset = offset + 1 {
    if !is_js_ws_code(codes[len - 1 - offset]) {
      break len - offset
    }
  } nobreak {
    span_start
  } where {
    proof_invariant: offset >= 0 && offset <= len - span_start,
    proof_yield: r => r >= span_start && r <= len,
  }
  for idx = span_start, width = 0; idx < span_end; {
    let c = codes[idx]
    let has_next = idx + 1 < span_end
    let next_c = if has_next { codes[idx + 1] } else { 0 }
    let unit = table_cell_classify_unit(c, next_c, has_next)
    if !table_cell_step_fits(width, unit.display_width, max_width) {
      break false
    }
    continue idx + unit.code_units, width + unit.display_width
  } nobreak {
    true
  } where {
    proof_invariant: idx >= span_start &&
    idx <= span_end &&
    width >= 0 &&
    width <= max_width,
    proof_yield: r => if span_start == span_end { r } else { true },
  }
}

///|
#export_name("local_cursor_should_show")
pub fn local_cursor_should_show(focused : Bool, editable : Bool) -> Bool where {
  proof_ensure: res => res == (focused && editable),
} {
  focused && editable
}

///|
#export_name("local_cursor_use_custom_caret")
pub fn local_cursor_use_custom_caret(
  focused : Bool,
  editable : Bool,
  composing : Bool,
  fine_pointer : Bool,
) -> Bool where {
  proof_ensure: res => res == (focused && editable && !composing && fine_pointer),
} {
  focused && editable && !composing && fine_pointer
}

///|
/// Computes exact half-pixel (`x2`) coordinates for the 2.5px local human caret bar
/// and 24px solid avatar pill, with optional horizontal scrollport clipping (`has_clip_x`)
/// so cursors inside wide `.message-table-scroll` tables or `<pre>` code blocks track
/// horizontal scroll smoothly and hide cleanly whenever scrolled out of view.
///
/// Constants in half-pixel (`x2`) units:
///   - bar width: 2.5px = 5
///   - pill height: 24px = 48
///   - inline gap: 4px = 8
///   - above/below gap: 3px = 6  (needed_above = 48 + 6 = 54)
///   - min bar height: 16px = 32
///   - default pill width: 88px = 176
///   - clip visibility tolerance: 1px = 4 (in x4 units)
#export_name("local_cursor_layout_x2")
pub fn local_cursor_layout_x2(
  caret_left_x4 : Int,
  caret_top_x2 : Int,
  caret_height_x2 : Int,
  container_width_x2 : Int,
  pill_width_x2 : Int,
  has_content_after : Bool,
  has_placeholder : Bool,
  available_above_x2 : Int,
  has_clip_x : Bool,
  clip_left_x2 : Int,
  clip_right_x2 : Int,
) -> LocalCursorLayoutX2 where {
  proof_require: container_width_x2 >= 0,
  proof_require: pill_width_x2 >= 0,
  proof_ensure: res => res.bar_height_x2 >= 32 &&
    res.bar_left_x2 >= 0 &&
    res.placement >= 0 &&
    res.placement <= 2,
  proof_ensure: res => if has_clip_x && clip_right_x2 > clip_left_x2 {
    res.visible ==
      (caret_left_x4 >= clip_left_x2 * 2 - 4 &&
      caret_left_x4 <= clip_right_x2 * 2 + 4)
  } else {
    res.visible
  },
  proof_ensure: res => if res.visible && res.placement == 0 {
    !has_content_after &&
    !has_placeholder &&
    res.pill_left_x2 == res.bar_left_x2 + 13
  } else if res.visible && res.placement == 1 {
    available_above_x2 >= 54 && res.pill_top_x2 == res.bar_top_x2 - 54
  } else if res.visible && res.placement == 2 {
    available_above_x2 < 54 &&
    res.pill_top_x2 == res.bar_top_x2 + res.bar_height_x2 + 6
  } else {
    true
  },
} {
  let bar_height_x2 = if caret_height_x2 > 32 { caret_height_x2 } else { 32 }
  let bar_left_x2 = if caret_left_x4 >= 5 { (caret_left_x4 - 4) / 2 } else { 0 }
  let bar_top_x2 = caret_top_x2
  let active_clip = has_clip_x && clip_right_x2 > clip_left_x2
  if active_clip &&
    (caret_left_x4 < clip_left_x2 * 2 - 4 || caret_left_x4 > clip_right_x2 * 2 + 4) {
    {
      visible: false,
      bar_left_x2,
      bar_top_x2,
      bar_height_x2,
      pill_left_x2: 0,
      pill_top_x2: bar_top_x2,
      placement: 0,
    }
  } else {
    let eff_pill_width_x2 = if pill_width_x2 > 0 { pill_width_x2 } else { 176 }
    let bound_left_x2 = if active_clip && clip_left_x2 > 0 { clip_left_x2 } else { 0 }
    let bound_right_x2 = if active_clip {
      if container_width_x2 > 0 && container_width_x2 < clip_right_x2 {
        container_width_x2
      } else {
        clip_right_x2
      }
    } else {
      container_width_x2
    }
    let inline_left_x2 = bar_left_x2 + 13
    let fits_inline = if bound_right_x2 <= 0 {
      true
    } else {
      inline_left_x2 + eff_pill_width_x2 <= bound_right_x2
    }
    if !has_content_after && !has_placeholder && fits_inline {
      let inline_top_x2 = bar_top_x2 + (bar_height_x2 - 48) / 2
      {
        visible: true,
        bar_left_x2,
        bar_top_x2,
        bar_height_x2,
        pill_left_x2: inline_left_x2,
        pill_top_x2: inline_top_x2,
        placement: 0,
      }
    } else {
      let desired_floating_x2 = bar_left_x2 - 2
      let max_floating_x2 = if bound_right_x2 > 0 {
        let room = bound_right_x2 - eff_pill_width_x2
        if room > bound_left_x2 { room } else { bound_left_x2 }
      } else if desired_floating_x2 > bound_left_x2 {
        desired_floating_x2
      } else {
        bound_left_x2
      }
      let pill_left_x2 = if desired_floating_x2 < bound_left_x2 {
        bound_left_x2
      } else if desired_floating_x2 > max_floating_x2 {
        max_floating_x2
      } else {
        desired_floating_x2
      }
      if available_above_x2 >= 54 {
        {
          visible: true,
          bar_left_x2,
          bar_top_x2,
          bar_height_x2,
          pill_left_x2,
          pill_top_x2: bar_top_x2 - 54,
          placement: 1,
        }
      } else {
        {
          visible: true,
          bar_left_x2,
          bar_top_x2,
          bar_height_x2,
          pill_left_x2,
          pill_top_x2: bar_top_x2 + bar_height_x2 + 6,
          placement: 2,
        }
      }
    }
  }
}
