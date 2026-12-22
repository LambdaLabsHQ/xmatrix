///| Pure calendar bucketing, position cursor algebra, sequence-head coverage,
/// incremental catch-up watermark resolution, edit application planning,
/// held-judgment merging, and hasOlder resolution for `channel-history.ts`.

///|
pub(all) struct MbtEditedHistoryPlan {
  apply : Bool
  isMove : Bool
  previousBodyChoice : String
}

///|
pub(all) struct MbtHeldJudgmentsPlan {
  action : String
  copyNewerContent : Bool
  copyHeldPlacement : Bool
  fillPosition : Bool
  fillParent : Bool
  fillAfter : Bool
  mergeCommandResult : Bool
  keepQuestionnaireState : Bool
  keepAnnotations : Bool
  keepCommandResult : Bool
  keepAttachments : Bool
  keepPreviousBody : Bool
}

///|
#export_name("chCalendarDayNumber")
pub fn ch_calendar_day_number(year : Int, month : Int, day : Int) -> Int {
  // Exact Howard Hinnant days-from-civil algorithm matching Date.UTC(y, m-1, d) / 86_400_000.
  let y = if month <= 2 { year - 1 } else { year }
  let era = if y >= 0 { y / 400 } else { (y - 399) / 400 }
  let yoe = y - era * 400
  let m_adj = if month > 2 { month - 3 } else { month + 9 }
  let doy = (153 * m_adj + 2) / 5 + day - 1
  let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
  era * 146097 + doe - 719468
}

///|
#export_name("chClassifyTimestampBucket")
pub fn ch_classify_timestamp_bucket(
  msg_year : Int,
  msg_month : Int,
  msg_day : Int,
  ref_year : Int,
  ref_month : Int,
  ref_day : Int,
) -> String {
  let days_ago = ch_calendar_day_number(ref_year, ref_month, ref_day) -
    ch_calendar_day_number(msg_year, msg_month, msg_day)
  if days_ago == 0 {
    return "today"
  }
  if days_ago == 1 {
    return "yesterday"
  }
  if days_ago > 1 && days_ago < 7 {
    return "within_week"
  }
  if msg_year == ref_year {
    return "same_year"
  }
  "other_year"
}

///|
#export_name("chSamePositionCursor")
pub fn ch_same_position_cursor(
  has_left : Bool,
  left_pos : String,
  left_has_id : Bool,
  left_id : String,
  has_right : Bool,
  right_pos : String,
  right_has_id : Bool,
  right_id : String,
) -> Bool {
  if !has_left && !has_right {
    return true
  }
  if !has_left || !has_right {
    return false
  }
  left_pos == right_pos &&
  left_has_id == right_has_id &&
  (!left_has_id || left_id == right_id)
}

///|
#export_name("chComparePositionCursors")
pub fn ch_compare_position_cursors(
  left_pos : String,
  left_id : String,
  right_pos : String,
  right_id : String,
) -> Int {
  let cmp = str_cmp_code_units(left_pos, right_pos)
  if cmp != 0 { cmp } else { str_cmp_code_units(left_id, right_id) }
}

///|
#export_name("chEarliestPositionCursorIndex")
pub fn ch_earliest_position_cursor_index(
  positions : FixedArray[String],
  message_ids : FixedArray[String],
) -> Int {
  let mut best_idx = -1
  let mut best_pos = ""
  let mut best_id = ""
  for i = 0; i < positions.length(); i = i + 1 {
    let pos = positions[i]
    if pos.length() == 0 {
      continue
    }
    let id = if i < message_ids.length() { trim_str(message_ids[i]) } else { "" }
    if best_idx < 0 || ch_compare_position_cursors(pos, id, best_pos, best_id) < 0 {
      best_idx = i
      best_pos = pos
      best_id = id
    }
  }
  best_idx
}

///|
#export_name("chPickPositionCursor")
pub fn ch_pick_position_cursor(
  has_left : Bool,
  left_pos : String,
  left_id : String,
  has_right : Bool,
  right_pos : String,
  right_id : String,
  sign : Int,
) -> Int {
  if !has_left && !has_right {
    return 0
  }
  if !has_left {
    return 2
  }
  if !has_right {
    return 1
  }
  if ch_compare_position_cursors(left_pos, left_id, right_pos, right_id) * sign >= 0 {
    1
  } else {
    2
  }
}

///|
#export_name("chHistoryPageProvesSequenceHead")
pub fn ch_history_page_proves_sequence_head(
  has_more : Bool,
  has_after_seq : Bool,
  has_before_seq : Bool,
  has_before_pos : Bool,
  has_before : Bool,
) -> Bool {
  if has_more {
    return false
  }
  if has_after_seq {
    return true
  }
  !has_before_seq && !has_before_pos && !has_before
}

///|
#export_name("chResolveEffectivePresentedHead")
pub fn ch_resolve_effective_presented_head(
  presented_head : Double,
  has_confirmed : Bool,
  confirmed_head : Double,
) -> Double {
  if presented_head <= 0.0 {
    return 0.0
  }
  if has_confirmed && confirmed_head > 0.0 {
    return confirmed_head
  }
  presented_head
}

///|
#export_name("chResolveIncrementalCatchUpWatermark")
pub fn ch_resolve_incremental_catch_up_watermark(
  has_confirmed : Bool,
  confirmed_head : Double,
  has_gap : Bool,
  manifest_gap : Double,
  sparse_tail : Bool,
  force_refresh : Bool,
  tail_contiguous : Bool,
) -> MbtOptionalSafeInt {
  if sparse_tail {
    return { valid: false, value: 0.0 }
  }
  let valid_confirmed = has_confirmed && is_safe_int_double(confirmed_head) && confirmed_head > 0.0
  let valid_gap = has_gap && is_safe_int_double(manifest_gap) && manifest_gap > 0.0
  if valid_gap {
    let v = if valid_confirmed && confirmed_head < manifest_gap {
      confirmed_head
    } else {
      manifest_gap
    }
    return { valid: true, value: v }
  }
  if (force_refresh || tail_contiguous) && valid_confirmed {
    return { valid: true, value: confirmed_head }
  }
  { valid: false, value: 0.0 }
}

///|
#export_name("chPlanEditedHistoryMessage")
pub fn ch_plan_edited_history_message(
  held_recalled_or_deleted : Bool,
  edit_has_moved_at : Bool,
  edit_moved_at : String,
  held_moved_at : String,
  edit_edited_at : String,
  held_edited_at : String,
  edit_timestamp_valid : Bool,
  has_held_version : Bool,
  held_version : Double,
  has_incoming_version : Bool,
  incoming_version : Double,
  can_apply_edit_by_time : Bool,
  same_human_editor : Bool,
  held_has_prev_body : Bool,
  held_prev_body_differs_from_edit : Bool,
  edit_has_prev_body : Bool,
  edit_prev_body_differs_from_edit : Bool,
  held_has_body : Bool,
  edit_has_body : Bool,
  held_body_differs_from_edit : Bool,
) -> MbtEditedHistoryPlan {
  if held_recalled_or_deleted {
    return { apply: false, isMove: false, previousBodyChoice: "none" }
  }
  let is_move = edit_has_moved_at &&
    (edit_moved_at != held_moved_at || edit_edited_at == held_edited_at)
  let ts = if is_move { edit_moved_at } else { edit_edited_at }
  if ts.length() == 0 || !edit_timestamp_valid {
    return { apply: false, isMove: is_move, previousBodyChoice: "none" }
  }
  let valid_held_ver = has_held_version && is_safe_int_double(held_version) && held_version >= 1.0
  let valid_inc_ver = has_incoming_version &&
    is_safe_int_double(incoming_version) &&
    incoming_version >= 1.0
  if valid_held_ver && !valid_inc_ver {
    return { apply: false, isMove: is_move, previousBodyChoice: "none" }
  }
  if valid_held_ver && valid_inc_ver {
    if incoming_version < held_version {
      return { apply: false, isMove: is_move, previousBodyChoice: "none" }
    }
    if incoming_version == held_version && !can_apply_edit_by_time {
      return { apply: false, isMove: is_move, previousBodyChoice: "none" }
    }
  } else if !can_apply_edit_by_time {
    return { apply: false, isMove: is_move, previousBodyChoice: "none" }
  }

  let prev_choice = if same_human_editor && held_has_prev_body && held_prev_body_differs_from_edit {
    "held_prev"
  } else if edit_has_prev_body && edit_prev_body_differs_from_edit {
    "edit_prev"
  } else if held_has_body && edit_has_body && held_body_differs_from_edit {
    "held_body"
  } else if held_has_prev_body {
    "held_prev"
  } else {
    "none"
  }
  { apply: true, isMove: is_move, previousBodyChoice: prev_choice }
}

///|
#export_name("chPlanWithHeldJudgments")
pub fn ch_plan_with_held_judgments(
  recall_winner : String,
  incoming_is_older_edit : Bool,
  held_has_moved_at : Bool,
  incoming_has_moved_at : Bool,
  held_has_pos : Bool,
  inc_has_pos : Bool,
  held_has_parent : Bool,
  inc_has_parent : Bool,
  held_has_after : Bool,
  inc_has_after : Bool,
  held_has_cmd : Bool,
  inc_has_cmd : Bool,
  held_has_qstate : Bool,
  inc_has_qstate : Bool,
  held_has_ann : Bool,
  inc_has_ann : Bool,
  held_has_att : Bool,
  inc_has_att : Bool,
  held_att_nonempty : Bool,
  inc_att_empty_array : Bool,
  inc_ver_lte_held_ver : Bool,
  held_has_prev_body_str : Bool,
  inc_has_prev_body : Bool,
  both_body_str_equal : Bool,
  held_prev_differs_from_inc_body : Bool,
) -> MbtHeldJudgmentsPlan {
  if recall_winner == "incoming_recalled" || recall_winner == "held_recalled" {
    return {
      action: recall_winner,
      copyNewerContent: false,
      copyHeldPlacement: false,
      fillPosition: false,
      fillParent: false,
      fillAfter: false,
      mergeCommandResult: false,
      keepQuestionnaireState: false,
      keepAnnotations: false,
      keepCommandResult: false,
      keepAttachments: false,
      keepPreviousBody: false,
    }
  }
  let copy_held_placement = incoming_is_older_edit || (held_has_moved_at && !incoming_has_moved_at)
  let fill_coords = !copy_held_placement && !incoming_has_moved_at
  let keep_att = held_has_att &&
    (
      !inc_has_att ||
      (held_att_nonempty && inc_att_empty_array && (incoming_is_older_edit || inc_ver_lte_held_ver))
    )
  let keep_prev_body = held_has_prev_body_str &&
    !inc_has_prev_body &&
    both_body_str_equal &&
    held_prev_differs_from_inc_body
  {
    action: "merge",
    copyNewerContent: incoming_is_older_edit,
    copyHeldPlacement: copy_held_placement,
    fillPosition: fill_coords && held_has_pos && !inc_has_pos,
    fillParent: fill_coords && held_has_parent && !inc_has_parent,
    fillAfter: fill_coords && held_has_after && !inc_has_after,
    mergeCommandResult: held_has_cmd && inc_has_cmd,
    keepQuestionnaireState: held_has_qstate && !inc_has_qstate,
    keepAnnotations: held_has_ann && !inc_has_ann,
    keepCommandResult: held_has_cmd && !inc_has_cmd,
    keepAttachments: keep_att,
    keepPreviousBody: keep_prev_body,
  }
}

///|
#export_name("chResolveAppliedChannelHasOlder")
pub fn ch_resolve_applied_channel_has_older(
  has_held_older : Bool,
  held_has_older : Bool,
  incoming_has_older : Bool,
  has_held_rev : Bool,
  held_rev : Double,
  has_inc_rev : Bool,
  inc_rev : Double,
  has_held_cursor : Bool,
  held_cursor_pos : String,
  held_cursor_id : String,
  has_inc_cursor_id : Bool,
  inc_cursor_pos : String,
  inc_cursor_id : String,
  held_contains_inc_boundary : Bool,
) -> Bool {
  if has_held_older && held_has_older {
    return true
  }
  if !incoming_has_older {
    return false
  }
  if !has_held_rev || !has_inc_rev || held_rev != inc_rev {
    return true
  }
  if has_held_older &&
    !held_has_older &&
    has_held_cursor &&
    has_inc_cursor_id &&
    ch_compare_position_cursors(held_cursor_pos, held_cursor_id, inc_cursor_pos, inc_cursor_id) < 0 &&
    held_contains_inc_boundary {
    return false
  }
  true
}
