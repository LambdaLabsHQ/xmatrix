///| Pure anchor selection, scroll-clamp accounting, and settle state machine
/// for `timeline-reading-anchor.ts`.

///|
pub(all) struct MbtAnchorRowCandidate {
  rowId : String
  contentTop : Double
  contentBottom : Double
  rowTop : Double
}

///|
pub(all) struct MbtAnchorSelection {
  rowId : String
  offset : Double
  heldViewportDocTop : Double
  heldScrollTop : Double
  hasBackup : Bool
  backupRowId : String
  backupHeldViewportDocTop : Double
}

///|
pub(all) struct MbtScrollDeltaOutcome {
  applied : Double
  clamped : Bool
  hitBound : Bool
}

///|
pub(all) struct MbtBottomClampResult {
  credited : Bool
  clampedDelta : Double
  nextHeldScrollTop : Double
  nextHeldViewportDocTop : Double
  nextScrollDelta : Double
  nextLayoutDelta : Double
}

///|
pub(all) struct MbtLayoutCorrectionState {
  nextPrependCorrected : Bool
  clearUncorrected : Bool
  advanceByApplied : Bool
  nextHeldScrollTop : Double
  nextHeldViewportDocTop : Double
}

///|
pub(all) struct MbtHeaderShiftResult {
  viewportShift : Double
  shouldApply : Bool
}

///|
pub(all) struct MbtSettleTickPlan {
  action : String
  delayMs : Int
}

///|
pub(all) struct MbtUserInputPlan {
  ignore : Bool
  nextPointerHeld : Bool
  nextTouchHeld : Bool
  nextIosInputUntil : Double
  shouldReleasePrepend : Bool
  markPrependInput : Bool
}

///|
pub(all) struct MbtHoldLayoutResult {
  layoutDelta : Double
  shouldApply : Bool
}

///|
#export_name("traSelectAnchorCandidate")
pub fn tra_select_anchor_candidate(
  root_top : Double,
  root_bottom : Double,
  scroll_top : Double,
  has_focused : Bool,
  focused_row_id : String,
  focused_top : Double,
  focused_bottom : Double,
  rows : FixedArray[MbtAnchorRowCandidate],
) -> MbtAnchorSelection? {
  if has_focused && focused_bottom > root_top && focused_top < root_bottom {
    return Some({
      rowId: focused_row_id,
      offset: focused_top - root_top,
      heldViewportDocTop: scroll_top + focused_top,
      heldScrollTop: scroll_top,
      hasBackup: false,
      backupRowId: "",
      backupHeldViewportDocTop: 0.0,
    })
  }
  let mut has_chosen = false
  let mut chosen_id = ""
  let mut chosen_offset = 0.0
  let mut chosen_rect_top = 0.0
  let mut has_clipped = false
  let mut clipped_id = ""
  let mut clipped_offset = 0.0
  let mut clipped_rect_top = 0.0
  let mut has_backup = false
  let mut backup_id = ""
  let mut backup_doc_top = 0.0

  for i = 0; i < rows.length(); i = i + 1 {
    let row = rows[i]
    let offset = row.contentTop - root_top
    if row.contentBottom <= root_top {
      continue
    }
    if row.contentTop >= root_bottom && has_clipped {
      break
    }
    if !has_chosen {
      if row.contentTop >= root_top - 1.0 {
        has_chosen = true
        chosen_id = row.rowId
        chosen_offset = offset
        chosen_rect_top = row.contentTop
      } else if !has_clipped {
        has_clipped = true
        clipped_id = row.rowId
        clipped_offset = row.rowTop - root_top
        clipped_rect_top = row.contentTop
      }
      continue
    }
    if row.contentTop < root_bottom {
      has_backup = true
      backup_id = row.rowId
      backup_doc_top = scroll_top + row.contentTop
    }
    break
  }

  if has_chosen {
    return Some({
      rowId: chosen_id,
      offset: chosen_offset,
      heldViewportDocTop: scroll_top + chosen_rect_top,
      heldScrollTop: scroll_top,
      hasBackup: has_backup,
      backupRowId: backup_id,
      backupHeldViewportDocTop: backup_doc_top,
    })
  }
  if has_clipped {
    return Some({
      rowId: clipped_id,
      offset: clipped_offset,
      heldViewportDocTop: scroll_top + clipped_rect_top,
      heldScrollTop: scroll_top,
      hasBackup: has_backup,
      backupRowId: backup_id,
      backupHeldViewportDocTop: backup_doc_top,
    })
  }
  None
}

///|
#export_name("traComputeScrollDeltaOutcome")
pub fn tra_compute_scroll_delta_outcome(
  delta : Double,
  before : Double,
  after : Double,
  scroll_height : Double,
  client_height : Double,
) -> MbtScrollDeltaOutcome {
  let applied = after - before
  let max_scroll_top = if scroll_height > 0.0 {
    let raw = scroll_height - client_height
    if raw > 0.0 { raw } else { 0.0 }
  } else {
    0.0
  }
  let hit_top = delta < 0.0 && scroll_height > 0.0 && after <= 0.5
  let hit_bottom = delta > 0.0 && max_scroll_top > 0.0 && after >= max_scroll_top - 1.0
  {
    applied,
    clamped: (delta - applied).abs() >= 1.0,
    hitBound: hit_top || hit_bottom,
  }
}

///|
#export_name("traCreditBrowserBottomClamp")
pub fn tra_credit_browser_bottom_clamp(
  scroll_top : Double,
  scroll_height : Double,
  client_height : Double,
  held_scroll_top : Double,
  held_viewport_doc_top : Double,
  scroll_delta : Double,
  layout_delta : Double,
  is_prepend : Bool,
  user_input_during_prepend : Bool,
) -> MbtBottomClampResult {
  let raw_max = scroll_height - client_height
  let max_scroll_top = if raw_max > 0.0 { raw_max } else { 0.0 }
  let at_clamp_bound = scroll_top >= max_scroll_top - 1.0 &&
    held_scroll_top > max_scroll_top + 0.5
  let passive_shrink_clamp = is_prepend &&
    !user_input_during_prepend &&
    scroll_delta >= layout_delta - 2.0
  if scroll_delta <= -0.5 &&
    layout_delta <= -0.5 &&
    (at_clamp_bound || passive_shrink_clamp) {
    let clamped_delta = scroll_top - held_scroll_top
    return {
      credited: true,
      clampedDelta: clamped_delta,
      nextHeldScrollTop: scroll_top,
      nextHeldViewportDocTop: held_viewport_doc_top + clamped_delta,
      nextScrollDelta: 0.0,
      nextLayoutDelta: layout_delta - clamped_delta,
    }
  }
  {
    credited: false,
    clampedDelta: 0.0,
    nextHeldScrollTop: held_scroll_top,
    nextHeldViewportDocTop: held_viewport_doc_top,
    nextScrollDelta: scroll_delta,
    nextLayoutDelta: layout_delta,
  }
}

///|
#export_name("traPlanLayoutCorrectionState")
pub fn tra_plan_layout_correction_state(
  correction : Double,
  applied : Double,
  clamped : Bool,
  hit_bound : Bool,
  is_prepend : Bool,
  prev_prepend_corrected : Bool,
  after_scroll_top : Double,
  prev_held_viewport_doc_top : Double,
) -> MbtLayoutCorrectionState {
  let mark_corrected = is_prepend && (!clamped || correction >= 0.0)
  {
    nextPrependCorrected: prev_prepend_corrected || mark_corrected,
    clearUncorrected: mark_corrected,
    advanceByApplied: !hit_bound,
    nextHeldScrollTop: after_scroll_top,
    nextHeldViewportDocTop: prev_held_viewport_doc_top + applied,
  }
}

///|
#export_name("traComputeHeaderShift")
pub fn tra_compute_header_shift(
  held_viewport_doc_top : Double,
  held_scroll_top : Double,
  current_content_top : Double,
) -> MbtHeaderShiftResult {
  let before_content_top = held_viewport_doc_top - held_scroll_top
  let viewport_shift = current_content_top - before_content_top
  { viewportShift: viewport_shift, shouldApply: viewport_shift.abs() >= 0.5 }
}

///|
#export_name("traComputeIdleRecaptureDelay")
pub fn tra_compute_idle_recapture_delay(
  now : Double,
  ios_input_until : Double,
  pointer_held : Bool,
  touch_held : Bool,
  tail_ms : Double,
) -> Int {
  if pointer_held || touch_held {
    return tail_ms.to_int()
  }
  let remaining = (ios_input_until - now).ceil() + 2.0
  let delay = if tail_ms > remaining { tail_ms } else { remaining }
  delay.to_int()
}

///|
#export_name("traPlanSettleTick")
pub fn tra_plan_settle_tick(
  now : Double,
  last_activity_at : Double,
  last_input_at : Double,
  max_ms : Double,
  settle_ms : Double,
  has_content : Bool,
  layout_delta : Double,
  ios_user_scrolling : Bool,
  input_needs_paint : Bool,
) -> MbtSettleTickPlan {
  if has_content &&
    now - last_input_at <= max_ms &&
    layout_delta.abs() >= 0.5 &&
    !ios_user_scrolling {
    return { action: "reconcile_and_reschedule", delayMs: settle_ms.to_int() }
  }
  let idle = now - last_activity_at
  if idle < settle_ms {
    let rem = settle_ms - idle
    let delay = if rem > 0.0 { rem.to_int() } else { 0 }
    return { action: "reschedule", delayMs: delay }
  }
  if input_needs_paint {
    return { action: "paint_then_reschedule", delayMs: 0 }
  }
  { action: "release", delayMs: 0 }
}

///|
#export_name("traPlanUserInput")
pub fn tra_plan_user_input(
  event_type : String,
  pointer_buttons : Int,
  now : Double,
  prev_pointer_held : Bool,
  prev_touch_held : Bool,
  prev_ios_input_until : Double,
  scrolling_moves_no_rows : Bool,
  is_prepend : Bool,
  tail_ms : Double,
) -> MbtUserInputPlan {
  if event_type == "pointermove" && pointer_buttons == 0 {
    return {
      ignore: true,
      nextPointerHeld: prev_pointer_held,
      nextTouchHeld: prev_touch_held,
      nextIosInputUntil: prev_ios_input_until,
      shouldReleasePrepend: false,
      markPrependInput: false,
    }
  }
  let next_pointer_held = prev_pointer_held || event_type == "pointerdown"
  let next_touch_held = prev_touch_held ||
    event_type == "touchstart" ||
    event_type == "touchmove"
  let candidate_until = now + tail_ms
  let mut next_ios_until = prev_ios_input_until
  let mut should_release = false
  if scrolling_moves_no_rows && event_type != "keydown" {
    if candidate_until > next_ios_until {
      next_ios_until = candidate_until
    }
    if is_prepend {
      should_release = true
    }
  }
  {
    ignore: false,
    nextPointerHeld: next_pointer_held,
    nextTouchHeld: next_touch_held,
    nextIosInputUntil: next_ios_until,
    shouldReleasePrepend: should_release,
    markPrependInput: is_prepend && !should_release,
  }
}

///|
#export_name("traPlanHoldLayoutDelta")
pub fn tra_plan_hold_layout_delta(
  scroll_top : Double,
  content_top : Double,
  held_viewport_doc_top : Double,
) -> MbtHoldLayoutResult {
  let layout_delta = scroll_top + content_top - held_viewport_doc_top
  { layoutDelta: layout_delta, shouldApply: layout_delta.abs() >= 0.5 }
}
