///|
/// Verified timeline scroll-compensation & reading-anchor algebra (#2579, #2629).
///
/// Works in tenth-pixel integer units (`px * 10`, where `5 == 0.5px` and
/// `20 == 2.0px`) so Z3 (`moon prove`) formally verifies exact invariants:
///   1. `scroll_bounded_layout_correction_x10`:
///      - No layout shift (`|doc_top_delta| < 0.5px`) => 0 (never fights scroll).
///      - Correction always shares sign with `doc_top_delta` and never exceeds `|doc_top_delta|`.
///   2. `scroll_plan_deviation_step_x10` (virtualizer `marginTop` + `scrollBy` algebra):
///      - Exact visual conservation: `offset_delta + (next_dev - prev_dev) - scroll_by == 0`.
///      - No negative-margin ceiling trap: `next_dev < 0 => scroll_top + next_dev > 0`.
///      - No positive-margin void above top: `next_dev > 0 => scroll_top - next_dev >= 0`.
///      - Deferred iOS step writes zero `scrollBy`; flushed step clears `next_dev == 0`.
///   3. `scroll_anchor_offset_delta_x10` (vanishing-`was` offset-tree fallback):
///      - Never drops above-viewport compensation when a large height shift pushes
///        the first visible item outside the rendered slice `y`.
///      - Never compensates item 0 or total-count changes.
///   4. `scroll_plan_reading_compensate_x10` & `scroll_plan_reading_scroll_event_x10`:
///      - iOS active-scroll non-interference (`correction == 0`) + anti-stale-anchor
///        refresh on EITHER scroll OR layout shift (never snaps back on finger lift).
///      - Atomic virtualizer flush (`|scroll_delta - layout_delta| <= 2px`) settles
///        without double-compensation.
///      - User scrolling with no layout shift is never fought (`correction == 0`).

///|
#export_name("scroll_bounded_layout_correction_x10")
pub fn scroll_bounded_layout_correction_x10(
  doc_top_delta_x10 : Int,
  relative_drift_x10 : Int,
) -> Int where {
  proof_ensure: res => if doc_top_delta_x10 > -5 && doc_top_delta_x10 < 5 {
    res == 0
  } else if doc_top_delta_x10 >= 5 {
    res >= 0 && res <= doc_top_delta_x10
  } else {
    res <= 0 && res >= doc_top_delta_x10
  },
} {
  if doc_top_delta_x10 > -5 && doc_top_delta_x10 < 5 {
    0
  } else if doc_top_delta_x10 > 0 {
    if relative_drift_x10 <= 0 {
      0
    } else if relative_drift_x10 < doc_top_delta_x10 {
      relative_drift_x10
    } else {
      doc_top_delta_x10
    }
  } else if relative_drift_x10 >= 0 {
    0
  } else if relative_drift_x10 > doc_top_delta_x10 {
    relative_drift_x10
  } else {
    doc_top_delta_x10
  }
}

///|
pub(all) struct ScrollDeviationPlan {
  next_dev_x10 : Int
  scroll_by_x10 : Int
  flushed : Bool
}

///|
/// Plans a single virtualizer upward-scroll compensation step (`marginTop` vs
/// atomic `scrollBy` + `marginTop = 0`) in tenth-pixel units.
#export_name("scroll_plan_deviation_step_x10")
pub fn scroll_plan_deviation_step_x10(
  prev_dev_x10 : Int,
  offset_delta_x10 : Int,
  scroll_top_x10 : Int,
  defer_to_margin : Bool,
) -> ScrollDeviationPlan where {
  proof_require: scroll_top_x10 >= 0,
  // Exact visual position conservation: every pixel of offset change is balanced
  // by `(next_dev - prev_dev) - scroll_by`, preventing drops and double-yanks.
  proof_ensure: res => offset_delta_x10 + (res.next_dev_x10 - prev_dev_x10) -
    res.scroll_by_x10 == 0,
  // Negative marginTop can never push row 0 above scrollTop = 0 (no ceiling trap).
  proof_ensure: res => if res.next_dev_x10 < 0 {
    scroll_top_x10 + res.next_dev_x10 > 0
  } else {
    true
  },
  // Positive marginTop can never exceed scrollTop (no blank void above row 0).
  proof_ensure: res => if res.next_dev_x10 > 0 {
    scroll_top_x10 - res.next_dev_x10 >= 0
  } else {
    true
  },
  // Atomic flush clears marginTop to 0; deferred iOS step never writes scrollBy.
  proof_ensure: res => if res.flushed {
    res.next_dev_x10 == 0 && res.scroll_by_x10 == offset_delta_x10 - prev_dev_x10
  } else {
    defer_to_margin && res.scroll_by_x10 == 0
  },
} {
  let next = prev_dev_x10 - offset_delta_x10
  let would_trap_top = next < 0 && scroll_top_x10 + next <= 0
  let would_open_void = next > 0 && scroll_top_x10 - next < 0
  if defer_to_margin && !would_trap_top && !would_open_void {
    { next_dev_x10: next, scroll_by_x10: 0, flushed: false }
  } else {
    { next_dev_x10: 0, scroll_by_x10: offset_delta_x10 - prev_dev_x10, flushed: true }
  }
}

///|
/// Computes above-viewport anchor offset delta, falling back to `sizes.offsetTree`
/// whenever a large height shift temporarily pushes the anchor outside the
/// rendered viewport slice `y`.
#export_name("scroll_anchor_offset_delta_x10")
pub fn scroll_anchor_offset_delta_x10(
  same_total_count : Bool,
  was_index : Int,
  was_offset_x10 : Int,
  in_rendered_slice : Bool,
  rendered_offset_x10 : Int,
  has_tree_offset : Bool,
  tree_offset_x10 : Int,
  last_jump_x10 : Int,
) -> Int where {
  proof_ensure: res => if !same_total_count || was_index <= 0 {
    res == 0
  } else if in_rendered_slice {
    res ==
    (if rendered_offset_x10 - was_offset_x10 == 0 {
      0
    } else {
      rendered_offset_x10 - was_offset_x10 + last_jump_x10
    })
  } else if has_tree_offset {
    res ==
    (if tree_offset_x10 - was_offset_x10 == 0 {
      0
    } else {
      tree_offset_x10 - was_offset_x10 + last_jump_x10
    })
  } else {
    res == 0
  },
} {
  if !same_total_count || was_index <= 0 {
    0
  } else {
    let now_offset_x10 = if in_rendered_slice {
      rendered_offset_x10
    } else if has_tree_offset {
      tree_offset_x10
    } else {
      was_offset_x10
    }
    let raw = now_offset_x10 - was_offset_x10
    if raw == 0 { 0 } else { raw + last_jump_x10 }
  }
}

///|
/// Decision plan for `useTimelineReadingAnchor`'s `compensate()` handler.
/// `action`:
///   0 = noop
///   1 = capture_current (follow scroll / refresh stale anchor, zero scroll write)
///   2 = cancel_echo (subtract `correction_x10` to cancel duplicate virtualizer echo)
///   3 = apply_correction (add `correction_x10` to `scrollTop`)
///   4 = update_baseline (update held metrics without changing viewport anchor)
pub(all) struct ScrollReadingCompensatePlan {
  action : Int
  correction_x10 : Int
  record_echo : Bool
  capture_after : Bool
}

///|
#export_name("scroll_plan_reading_compensate_x10")
pub fn scroll_plan_reading_compensate_x10(
  layout_delta_x10 : Int,
  scroll_delta_x10 : Int,
  viewport_drift_x10 : Int,
  is_user_scrolling : Bool,
  no_write_during_scroll : Bool,
  pending_echo_x10 : Int,
) -> ScrollReadingCompensatePlan where {
  proof_ensure: res => res.action >= 0 && res.action <= 4,
  // On iOS active touch/momentum, NEVER write scrollTop AND refresh anchor on
  // EITHER scroll OR layout shift so lifting the finger never snaps back.
  proof_ensure: res => if no_write_during_scroll && is_user_scrolling {
    res.correction_x10 == 0 &&
    !res.record_echo &&
    res.action ==
    (if scroll_delta_x10 <= -5 ||
      scroll_delta_x10 >= 5 ||
      layout_delta_x10 <= -5 ||
      layout_delta_x10 >= 5 {
      1
    } else {
      0
    })
  } else {
    true
  },
  // Non-write actions always emit zero correction.
  proof_ensure: res => if res.action == 0 || res.action == 1 || res.action == 4 {
    res.correction_x10 == 0 && !res.record_echo
  } else {
    true
  },
  // No layout shift while user is scrolling is never fought.
  proof_ensure: res => if is_user_scrolling &&
    layout_delta_x10 > -5 &&
    layout_delta_x10 < 5 {
    res.correction_x10 == 0
  } else {
    true
  },
  // Echo recording happens only when applying a non-user correction without scroll movement.
  proof_ensure: res => if res.record_echo {
    res.action == 3 &&
    !is_user_scrolling &&
    scroll_delta_x10 > -5 &&
    scroll_delta_x10 < 5
  } else {
    true
  },
  // Post-correction anchor capture only occurs on action 3 with non-trivial scroll movement.
  proof_ensure: res => if res.capture_after {
    res.action == 3 && (scroll_delta_x10 <= -5 || scroll_delta_x10 >= 5)
  } else {
    true
  },
  proof_ensure: res => if res.action != 3 { !res.capture_after } else { true },
} {
  let scroll_moved = scroll_delta_x10 <= -5 || scroll_delta_x10 >= 5
  let layout_shifted = layout_delta_x10 <= -5 || layout_delta_x10 >= 5
  if no_write_during_scroll && is_user_scrolling {
    {
      action: if scroll_moved || layout_shifted { 1 } else { 0 },
      correction_x10: 0,
      record_echo: false,
      capture_after: false,
    }
  } else if !layout_shifted {
    if scroll_moved {
      let has_echo = pending_echo_x10 <= -5 || pending_echo_x10 >= 5
      let echo = if !is_user_scrolling && has_echo {
        scroll_bounded_layout_correction_x10(pending_echo_x10, scroll_delta_x10)
      } else {
        0
      }
      if echo <= -5 || echo >= 5 {
        {
          action: 2,
          correction_x10: echo,
          record_echo: false,
          capture_after: false,
        }
      } else {
        {
          action: 1,
          correction_x10: 0,
          record_echo: false,
          capture_after: false,
        }
      }
    } else {
      { action: 0, correction_x10: 0, record_echo: false, capture_after: false }
    }
  } else {
    let diff = scroll_delta_x10 - layout_delta_x10
    let virtuoso_compensated = !is_user_scrolling &&
      scroll_moved &&
      diff >= -20 &&
      diff <= 20
    let correction = if virtuoso_compensated {
      if viewport_drift_x10 <= -5 || viewport_drift_x10 >= 5 {
        viewport_drift_x10
      } else {
        0
      }
    } else {
      scroll_bounded_layout_correction_x10(layout_delta_x10, viewport_drift_x10)
    }
    if correction <= -5 || correction >= 5 {
      {
        action: 3,
        correction_x10: correction,
        record_echo: !scroll_moved && !is_user_scrolling,
        capture_after: scroll_moved && !virtuoso_compensated,
      }
    } else if scroll_moved && !virtuoso_compensated {
      { action: 1, correction_x10: 0, record_echo: false, capture_after: false }
    } else {
      { action: 4, correction_x10: 0, record_echo: false, capture_after: false }
    }
  }
}

///|
/// Decision plan for `useTimelineReadingAnchor`'s `onScroll()` handler.
/// `action`:
///   0 = noop
///   1 = capture_current (follow user / programmatic scroll)
///   2 = cancel_echo (subtract `correction_x10` to cancel duplicate virtualizer echo)
///   3 = settle_held (virtualizer atomically shifted scroll + layout together)
pub(all) struct ScrollReadingScrollEventPlan {
  action : Int
  correction_x10 : Int
}

///|
#export_name("scroll_plan_reading_scroll_event_x10")
pub fn scroll_plan_reading_scroll_event_x10(
  layout_delta_x10 : Int,
  scroll_delta_x10 : Int,
  is_user_scrolling : Bool,
  pending_echo_x10 : Int,
) -> ScrollReadingScrollEventPlan where {
  proof_ensure: res => res.action >= 0 && res.action <= 3,
  // Sub-0.5px scroll deltas are ignored.
  proof_ensure: res => if scroll_delta_x10 > -5 && scroll_delta_x10 < 5 {
    res.action == 0 && res.correction_x10 == 0
  } else {
    true
  },
  // User scrolling is always followed and never fought.
  proof_ensure: res => if is_user_scrolling &&
    !(scroll_delta_x10 > -5 && scroll_delta_x10 < 5) {
    res.action == 1 && res.correction_x10 == 0
  } else {
    true
  },
  // Atomic virtualizer flush settles held state without writing scrollTop.
  proof_ensure: res => if !is_user_scrolling &&
    !(scroll_delta_x10 > -5 && scroll_delta_x10 < 5) &&
    !(layout_delta_x10 > -5 && layout_delta_x10 < 5) &&
    scroll_delta_x10 - layout_delta_x10 >= -20 &&
    scroll_delta_x10 - layout_delta_x10 <= 20 {
    res.action == 3 && res.correction_x10 == 0
  } else {
    true
  },
  // Only `cancel_echo` emits a non-zero correction.
  proof_ensure: res => if res.action != 2 {
    res.correction_x10 == 0
  } else {
    res.correction_x10 <= -5 || res.correction_x10 >= 5
  },
} {
  if scroll_delta_x10 > -5 && scroll_delta_x10 < 5 {
    { action: 0, correction_x10: 0 }
  } else {
    let layout_shifted = layout_delta_x10 <= -5 || layout_delta_x10 >= 5
    if !layout_shifted {
      let has_echo = pending_echo_x10 <= -5 || pending_echo_x10 >= 5
      let echo = if !is_user_scrolling && has_echo {
        scroll_bounded_layout_correction_x10(pending_echo_x10, scroll_delta_x10)
      } else {
        0
      }
      if echo <= -5 || echo >= 5 {
        { action: 2, correction_x10: echo }
      } else {
        { action: 1, correction_x10: 0 }
      }
    } else if is_user_scrolling {
      { action: 1, correction_x10: 0 }
    } else {
      let diff = scroll_delta_x10 - layout_delta_x10
      if diff >= -20 && diff <= 20 {
        { action: 3, correction_x10: 0 }
      } else {
        { action: 0, correction_x10: 0 }
      }
    }
  }
}
