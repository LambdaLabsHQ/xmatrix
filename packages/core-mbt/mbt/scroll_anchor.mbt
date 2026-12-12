///|
/// Verified single-owner timeline scroll-compensation & reading-anchor algebra (#2579, #2629).
///
/// Works in tenth-pixel integer units (`px * 10`, where `5 == 0.5px` and
/// `20 == 2.0px`) so Z3 (`moon prove`) formally verifies exact invariants:
///   1. `scroll_plan_deviation_step_x10` (virtualizer `marginTop` + `scrollBy` algebra):
///      - Exact visual conservation: `offset_delta + (next_dev - prev_dev) - scroll_by == 0`.
///      - No negative-margin ceiling trap: `next_dev < 0 => scroll_top + next_dev > 0`.
///      - No positive-margin void above top: `next_dev > 0 => scroll_top - next_dev >= 0`.
///      - Deferred iOS step writes zero `scrollBy`; flushed step clears `next_dev == 0`.
///   2. `scroll_anchor_offset_delta_x10` (vanishing-`was` offset-tree fallback):
///      - Never drops above-viewport compensation when a large height shift pushes
///        the first visible item outside the rendered slice `y`.
///      - Never compensates item 0 or total-count changes.
///   3. `scroll_plan_reading_compensate_x10` & `scroll_plan_reading_scroll_event_x10`:
///      - Single-owner layout compensation strictly against `layout_delta_x10`
///        (`Δ(scrollTop + content.top)`), algebraically invariant to user scroll.
///      - No `cancel_echo` or user-scroll-undo action exists in the state space.
///      - iOS active-scroll non-interference (`correction == 0`) + anti-stale-anchor
///        refresh on EITHER scroll OR layout shift (never snaps back on finger lift).
///      - Atomic virtualizer flush (`|scroll_delta - layout_delta| <= 2px`) settles
///        without double-compensation.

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
/// Decision plan for the single-owner timeline scroll anchor's layout pass
/// (`ResizeObserver`, `MutationObserver`, prepend commit, or mediated
/// virtualizer `scrollBy`).
///
/// `layout_delta_x10` is the change in `scrollTop + content.getBoundingClientRect().top`,
/// which is algebraically invariant to any user or programmatic scroll: pure
/// user scrolling always yields `layout_delta_x10 == 0` and can never be fought
/// or undone.
///
/// `action`:
///   0 = noop
///   1 = capture_current (advance anchor without writing `scrollTop`)
///   2 = apply_layout (add exact `layout_delta_x10` to `scrollTop`)
///   3 = update_baseline (atomic virtualizer flush already moved scroll + layout together; 0px write)
pub(all) struct ScrollReadingCompensatePlan {
  action : Int
  correction_x10 : Int
  capture_after : Bool
}

///|
#export_name("scroll_plan_reading_compensate_x10")
pub fn scroll_plan_reading_compensate_x10(
  layout_delta_x10 : Int,
  scroll_delta_x10 : Int,
  block_write_during_scroll : Bool,
  pending_prepend : Bool,
) -> ScrollReadingCompensatePlan where {
  proof_ensure: res => res.action >= 0 && res.action <= 3,
  // Non-write actions always emit zero correction and never schedule post-write capture.
  proof_ensure: res => if res.action != 2 {
    res.correction_x10 == 0 && !res.capture_after
  } else {
    true
  },
  // On iOS active touch/momentum, NEVER write scrollTop AND refresh anchor on
  // EITHER scroll OR layout shift so lifting the finger never snaps back.
  proof_ensure: res => if block_write_during_scroll {
    res.correction_x10 == 0 &&
    !res.capture_after &&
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
  // Zero layout shift NEVER writes scrollTop (mathematically impossible to undo user scroll).
  proof_ensure: res => if !block_write_during_scroll &&
    layout_delta_x10 > -5 &&
    layout_delta_x10 < 5 {
    res.correction_x10 == 0 &&
    !res.capture_after &&
    res.action ==
    (if !pending_prepend && !(scroll_delta_x10 > -5 && scroll_delta_x10 < 5) {
      1
    } else {
      0
    })
  } else {
    true
  },
  // Atomic virtualizer flush (scrollDelta ≈ layoutDelta within 2px) outside prepend settles with 0 write.
  proof_ensure: res => if !block_write_during_scroll &&
    !pending_prepend &&
    !(layout_delta_x10 > -5 && layout_delta_x10 < 5) &&
    !(scroll_delta_x10 > -5 && scroll_delta_x10 < 5) &&
    scroll_delta_x10 - layout_delta_x10 >= -20 &&
    scroll_delta_x10 - layout_delta_x10 <= 20 {
    res.action == 3 && res.correction_x10 == 0 && !res.capture_after
  } else {
    true
  },
  // Any non-flush layout shift applies EXACTLY `layout_delta_x10`, never undoing user scroll.
  proof_ensure: res => if res.action == 2 {
    !block_write_during_scroll &&
    !(layout_delta_x10 > -5 && layout_delta_x10 < 5) &&
    res.correction_x10 == layout_delta_x10 &&
    res.capture_after ==
    (!pending_prepend && !(scroll_delta_x10 > -5 && scroll_delta_x10 < 5))
  } else {
    true
  },
  // Pending prepend with a layout shift always applies exact `layout_delta_x10`.
  proof_ensure: res => if !block_write_during_scroll &&
    pending_prepend &&
    !(layout_delta_x10 > -5 && layout_delta_x10 < 5) {
    res.action == 2 &&
    res.correction_x10 == layout_delta_x10 &&
    !res.capture_after
  } else {
    true
  },
} {
  let scroll_moved = scroll_delta_x10 <= -5 || scroll_delta_x10 >= 5
  let layout_shifted = layout_delta_x10 <= -5 || layout_delta_x10 >= 5
  if block_write_during_scroll {
    {
      action: if scroll_moved || layout_shifted { 1 } else { 0 },
      correction_x10: 0,
      capture_after: false,
    }
  } else if !layout_shifted {
    {
      action: if !pending_prepend && scroll_moved { 1 } else { 0 },
      correction_x10: 0,
      capture_after: false,
    }
  } else {
    let diff = scroll_delta_x10 - layout_delta_x10
    if !pending_prepend && scroll_moved && diff >= -20 && diff <= 20 {
      { action: 3, correction_x10: 0, capture_after: false }
    } else {
      {
        action: 2,
        correction_x10: layout_delta_x10,
        capture_after: !pending_prepend && scroll_moved,
      }
    }
  }
}

///|
/// Decision plan for the single-owner timeline scroll anchor's `onScroll()` handler.
/// Never contains an echo-cancellation or user-scroll-undo action.
/// `action`:
///   0 = noop (sub-0.5px scroll noise or async echo of our own synchronous write)
///   1 = capture_current (external/user scroll — unconditionally advance anchor, 0px write)
///   2 = apply_layout (pending prepend with real uncompensated layout shift — add ONLY `layout_delta_x10`)
///   3 = settle_held (atomic virtualizer flush moved scroll + layout together; 0px write)
pub(all) struct ScrollReadingScrollEventPlan {
  action : Int
  correction_x10 : Int
}

///|
#export_name("scroll_plan_reading_scroll_event_x10")
pub fn scroll_plan_reading_scroll_event_x10(
  layout_delta_x10 : Int,
  scroll_delta_x10 : Int,
  block_write_during_scroll : Bool,
  pending_prepend : Bool,
) -> ScrollReadingScrollEventPlan where {
  proof_ensure: res => res.action >= 0 && res.action <= 3,
  // Sub-0.5px scroll deltas (including async scroll events echoing our own write) are no-ops.
  proof_ensure: res => if scroll_delta_x10 > -5 && scroll_delta_x10 < 5 {
    res.action == 0 && res.correction_x10 == 0
  } else {
    true
  },
  // Non-write actions always emit zero correction.
  proof_ensure: res => if res.action != 2 {
    res.correction_x10 == 0
  } else {
    true
  },
  // Zero layout shift with non-trivial scroll ALWAYS advances anchor with 0px write.
  proof_ensure: res => if !(scroll_delta_x10 > -5 && scroll_delta_x10 < 5) &&
    layout_delta_x10 > -5 &&
    layout_delta_x10 < 5 {
    res.action == 1 && res.correction_x10 == 0
  } else {
    true
  },
  // iOS active scroll with non-trivial scroll ALWAYS advances anchor with 0px write.
  proof_ensure: res => if !(scroll_delta_x10 > -5 && scroll_delta_x10 < 5) &&
    block_write_during_scroll {
    res.action == 1 && res.correction_x10 == 0
  } else {
    true
  },
  // Atomic virtualizer flush settles held state with 0px write.
  proof_ensure: res => if !block_write_during_scroll &&
    !(scroll_delta_x10 > -5 && scroll_delta_x10 < 5) &&
    !(layout_delta_x10 > -5 && layout_delta_x10 < 5) &&
    scroll_delta_x10 - layout_delta_x10 >= -20 &&
    scroll_delta_x10 - layout_delta_x10 <= 20 {
    res.action == 3 && res.correction_x10 == 0
  } else {
    true
  },
  // Outside pending prepend, onScroll NEVER writes scrollTop (only action 0, 1, or 3).
  proof_ensure: res => if !pending_prepend {
    res.action != 2 && res.correction_x10 == 0
  } else {
    true
  },
  // Only `apply_layout` emits non-zero correction, and it equals EXACT `layout_delta_x10`.
  proof_ensure: res => if res.action == 2 {
    pending_prepend &&
    !block_write_during_scroll &&
    !(layout_delta_x10 > -5 && layout_delta_x10 < 5) &&
    res.correction_x10 == layout_delta_x10
  } else {
    true
  },
} {
  if scroll_delta_x10 > -5 && scroll_delta_x10 < 5 {
    { action: 0, correction_x10: 0 }
  } else {
    let layout_shifted = layout_delta_x10 <= -5 || layout_delta_x10 >= 5
    let diff = scroll_delta_x10 - layout_delta_x10
    if !block_write_during_scroll && layout_shifted && diff >= -20 && diff <= 20 {
      { action: 3, correction_x10: 0 }
    } else if pending_prepend && !block_write_during_scroll && layout_shifted {
      { action: 2, correction_x10: layout_delta_x10 }
    } else {
      { action: 1, correction_x10: 0 }
    }
  }
}
