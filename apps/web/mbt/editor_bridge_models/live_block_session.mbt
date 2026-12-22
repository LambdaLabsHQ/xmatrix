///|
#export_name("sessionCombineStagedAppend")
pub fn session_combine_staged_append(
  base_md : String,
  append_md : String,
  trailing_text : String,
) -> String {
  let trimmed_base = trim_end_js(base_md)
  if trimmed_base.length() > 0 {
    trimmed_base + "\n\n" + append_md + trailing_text
  } else {
    append_md + trailing_text
  }
}

///|
pub(all) struct StagedAppendImePlan {
  should_consume : Bool
  combined : String
}

///|
#export_name("sessionPlanStagedAppendAfterIme")
pub fn session_plan_staged_append_after_ime(
  pending_append : String,
  has_anchor : Bool,
  anchor_md : String,
  now_md : String,
) -> StagedAppendImePlan {
  if pending_append.length() == 0 || !has_anchor {
    return { should_consume: false, combined: "" }
  }
  if now_md.length() <= anchor_md.length() || !str_starts_with(now_md, anchor_md) {
    return { should_consume: false, combined: "" }
  }
  let added = slice_str(now_md, anchor_md.length(), now_md.length())
  if trim_js(added).length() == 0 {
    return { should_consume: false, combined: "" }
  }
  {
    should_consume: true,
    combined: session_combine_staged_append(anchor_md, pending_append, added),
  }
}

///|
pub(all) struct ConfirmedDraftReportPlan {
  should_emit : Bool
  body : String
}

///|
#export_name("sessionPlanConfirmedDraftReport")
pub fn session_plan_confirmed_draft_report(
  dismissed : Bool,
  is_destroyed : Bool,
  mode : String,
  has_bound_block : Bool,
  committed_once : Bool,
  ime_busy : Bool,
  has_callback : Bool,
  raw_md : String,
  staged_lead : String,
) -> ConfirmedDraftReportPlan {
  if dismissed || is_destroyed || mode != "insert" || has_bound_block || committed_once || ime_busy || !has_callback {
    return { should_emit: false, body: "" }
  }
  let trimmed = trim_js(raw_md)
  if trimmed.length() == 0 {
    return { should_emit: true, body: "" }
  }
  {
    should_emit: true,
    body: if staged_lead.length() > 0 { staged_lead + trimmed } else { trimmed },
  }
}

///|
pub(all) struct EarlyInputInsertPlan {
  insert_pos : Int
  next_early_count : Int
  selection_mode : String
  selection_pos : Int
}

///|
#export_name("sessionPlanEarlyInputInsert")
pub fn session_plan_early_input_insert(
  append_at_end : Bool,
  start_pos : Int,
  end_pos : Int,
  sel_from : Int,
  sel_to : Int,
  early_inserted_count : Int,
  text_len : Int,
  should_focus : Bool,
) -> EarlyInputInsertPlan {
  let insert_pos = if append_at_end {
    clamp_int(sel_to, start_pos, end_pos)
  } else {
    min_int(end_pos, start_pos + early_inserted_count)
  }
  let was_at_end = sel_from >= end_pos
  let next_early_count = if append_at_end {
    early_inserted_count
  } else {
    early_inserted_count + text_len
  }
  let selection_mode = if append_at_end {
    "after_insert"
  } else if was_at_end || should_focus {
    "at_end"
  } else {
    "keep"
  }
  {
    insert_pos,
    next_early_count,
    selection_mode,
    selection_pos: insert_pos + text_len,
  }
}

///|
pub(all) struct EmitDraftThrottlePlan {
  action : String
  delay_ms : Int
}

///|
#export_name("sessionPlanEmitDraftThrottle")
pub fn session_plan_emit_draft_throttle(
  suppress_presence : Bool,
  active : Bool,
  immediate : Bool,
  selection_only : Bool,
  elapsed_ms : Int,
  normal_throttle_ms : Int,
  selection_throttle_ms : Int,
  has_timer : Bool,
) -> EmitDraftThrottlePlan {
  if suppress_presence {
    return { action: "skip", delay_ms: 0 }
  }
  if !active || immediate {
    return { action: "send_immediate", delay_ms: 0 }
  }
  let throttle_ms = if selection_only {
    selection_throttle_ms
  } else {
    normal_throttle_ms
  }
  if elapsed_ms >= throttle_ms {
    return { action: "send_now", delay_ms: 0 }
  }
  if !has_timer {
    return { action: "schedule", delay_ms: throttle_ms - elapsed_ms }
  }
  { action: "noop", delay_ms: 0 }
}

///|
pub(all) struct AttachmentPlaceMapResult {
  total_count : Int
  ids : FixedArray[String]
  places : FixedArray[Int]
}

///|
#export_name("sessionBuildAttachmentPlaceMap")
pub fn session_build_attachment_place_map(
  existing_ids : FixedArray[String],
  committed_places : FixedArray[Int],
  committed_ids : FixedArray[String],
  new_ids : FixedArray[String],
) -> AttachmentPlaceMapResult {
  let max_entries = existing_ids.length() + committed_ids.length() + new_ids.length()
  let tmp_ids = FixedArray::make(max_entries, "")
  let tmp_places = FixedArray::make(max_entries, 0)
  let mut count = 0
  let mut total_count = existing_ids.length()

  for i = 0; i < existing_ids.length(); i = i + 1 {
    let id = existing_ids[i]
    if id.length() > 0 && fixed_str_index_of(tmp_ids, id) < 0 {
      tmp_ids[count] = id
      tmp_places[count] = i + 1
      count = count + 1
    }
  }
  let comm_len = min_int(committed_places.length(), committed_ids.length())
  for i = 0; i < comm_len; i = i + 1 {
    let place = committed_places[i]
    let id = committed_ids[i]
    if place > total_count {
      total_count = place
    }
    if id.length() > 0 && fixed_str_index_of(tmp_ids, id) < 0 {
      tmp_ids[count] = id
      tmp_places[count] = place
      count = count + 1
    }
  }
  for i = 0; i < new_ids.length(); i = i + 1 {
    let id = new_ids[i]
    if id.length() > 0 && fixed_str_index_of(tmp_ids, id) < 0 {
      total_count = total_count + 1
      tmp_ids[count] = id
      tmp_places[count] = total_count
      count = count + 1
    }
  }
  let ids = FixedArray::make(count, "")
  let places = FixedArray::make(count, 0)
  for i = 0; i < count; i = i + 1 {
    ids[i] = tmp_ids[i]
    places[i] = tmp_places[i]
  }
  { total_count, ids, places }
}

///|
#export_name("sessionIsPositiveDecimalRef")
pub fn session_is_positive_decimal_ref(ref_str : String) -> Bool {
  let len = ref_str.length()
  if len == 0 {
    return false
  }
  let first = ref_str.code_unit_at(0).to_int()
  if first < 0x31 || first > 0x39 {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if !is_ascii_digit(ref_str.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
pub(all) struct CommitPrecheckPlan {
  allowed : Bool
  close_after : Bool
  settle_persistent_after : Bool
}

///|
#export_name("sessionPlanCommitPrecheck")
pub fn session_plan_commit_precheck(
  dismissed : Bool,
  uploading_count : Int,
  is_destroyed : Bool,
  opening_commit_needs_retry : Bool,
  reason : String,
  request_close_after : Bool,
  persistent_edit : Bool,
) -> CommitPrecheckPlan {
  if dismissed || uploading_count > 0 || is_destroyed {
    return { allowed: false, close_after: false, settle_persistent_after: false }
  }
  if opening_commit_needs_retry && reason != "shortcut" {
    return { allowed: false, close_after: false, settle_persistent_after: false }
  }
  {
    allowed: true,
    close_after: request_close_after && !opening_commit_needs_retry && !persistent_edit,
    settle_persistent_after: request_close_after && persistent_edit,
  }
}

///|
#export_name("sessionShouldRecordCommandLanding")
pub fn session_should_record_command_landing(
  holds_commands : Bool,
  suppress_auto_summon : Bool,
  has_incomplete_commands : Bool,
  has_pending_shortcut_commands : Bool,
  landed_body : String,
) -> Bool {
  if holds_commands || suppress_auto_summon || has_incomplete_commands {
    return false
  }
  has_pending_shortcut_commands ||
  str_contains_char(landed_body, 0x40) ||
  str_contains_char(landed_body, 0xFF20)
}

///|
pub(all) struct CommitTransportRoutePlan {
  route : String
  first_append : Bool
  append_through_document : Bool
  document_write : Bool
  should_queue_pending_confirm : Bool
}

///|
#export_name("sessionPlanCommitTransportRoute")
pub fn session_plan_commit_transport_route(
  append_at_tail : Bool,
  is_bound_insert : Bool,
  mode : String,
  addressed : Bool,
  has_crdt_session : Bool,
  has_append_fn : Bool,
  crdt_attached : Bool,
  crdt_fallback : Bool,
  session_fallback : Bool,
  has_on_attach_attachments : Bool,
  is_crdt_active : Bool,
  has_pending_shortcut_commands : Bool,
  shortcut_matches_raw : Bool,
) -> CommitTransportRoutePlan {
  let can_attach_via_crdt = addressed || has_on_attach_attachments
  let first_append = append_at_tail && !is_bound_insert && mode == "insert"
  let append_through_document = first_append &&
    addressed &&
    has_crdt_session &&
    has_append_fn &&
    !crdt_fallback &&
    !session_fallback
  let document_write = append_through_document ||
    (!first_append && crdt_attached && !crdt_fallback && can_attach_via_crdt)
  if document_write && !is_crdt_active {
    return {
      route: "wait_crdt",
      first_append,
      append_through_document,
      document_write,
      should_queue_pending_confirm: has_pending_shortcut_commands &&
      has_crdt_session &&
      shortcut_matches_raw,
    }
  }
  if !first_append && is_crdt_active && can_attach_via_crdt {
    return {
      route: "crdt_flush",
      first_append,
      append_through_document,
      document_write,
      should_queue_pending_confirm: false,
    }
  }
  {
    route: "http_or_append",
    first_append,
    append_through_document,
    document_write,
    should_queue_pending_confirm: false,
  }
}

///|
pub(all) struct AutoCommitTriggerCheck {
  needs_at_check : Bool
  tail : String
  at_index : Int
  has_ws_after_at : Bool
}

///|
#export_name("sessionPlanAutoCommitTriggerCheck")
pub fn session_plan_auto_commit_trigger_check(
  raw : String,
  has_trailing_incomplete : Bool,
  any_completion_open : Bool,
) -> AutoCommitTriggerCheck {
  if !has_trailing_incomplete && !any_completion_open {
    return {
      needs_at_check: false,
      tail: "",
      at_index: -1,
      has_ws_after_at: false,
    }
  }
  let tail = trim_end_js(raw)
  let at_ascii = str_last_index_of_char(tail, 0x40)
  let at_full = str_last_index_of_char(tail, 0xFF20)
  let at_index = max_int(at_ascii, at_full)
  let has_ws_after_at = if at_index >= 0 {
    str_has_ws(tail, at_index)
  } else {
    true
  }
  { needs_at_check: true, tail, at_index, has_ws_after_at }
}

///|
pub(all) struct UnmountDirtyPlan {
  untouched_clean : Bool
  active_ime_composing : Bool
  should_flush_dom_observer : Bool
  is_bound_or_edit : Bool
  cleared_body : Bool
  clears_caption : Bool
  has_empty_delete_on_unmount : Bool
  has_dirty_on_unmount : Bool
}

///|
#export_name("sessionPlanUnmountDirty")
pub fn session_plan_unmount_dirty(
  has_user_doc_change : Bool,
  baseline_md : String,
  current_md : String,
  is_destroyed : Bool,
  had_focus_since_mount : Bool,
  doc_child_count : Int,
  first_child_is_textblock : Bool,
  first_child_content_size : Int,
  doc_text_len : Int,
  dom_text_len : Int,
  attached_count : Int,
  unsent_count : Int,
  unplaced_existing_count : Int,
  pending_blur_commit : Bool,
  has_deferred_ime : Bool,
  view_has_focus : Bool,
  guard_composing : Bool,
  view_composing : Bool,
  mode : String,
  has_bound_block : Bool,
  can_delete_empty : Bool,
) -> UnmountDirtyPlan {
  let empty_doc = (doc_child_count == 1 && first_child_is_textblock && first_child_content_size == 0) ||
    doc_text_len == 0
  let empty_untouched_dom = !has_user_doc_change &&
    baseline_md.length() == 0 &&
    !is_destroyed &&
    empty_doc &&
    dom_text_len == 0
  let untouched_clean = !has_user_doc_change &&
    (!had_focus_since_mount || empty_untouched_dom) &&
    attached_count == 0
  let blurred_before_unmount = pending_blur_commit ||
    has_deferred_ime ||
    (!is_destroyed && !view_has_focus)
  let active_ime_composing = !untouched_clean &&
    !blurred_before_unmount &&
    (guard_composing || (!is_destroyed && view_composing))
  let should_flush_dom_observer = !untouched_clean && !is_destroyed && !active_ime_composing
  let is_bound_or_edit = mode == "edit" || has_bound_block
  let md_eff = if is_destroyed || untouched_clean { baseline_md } else { current_md }
  let trimmed_cur = trim_js(md_eff)
  let trimmed_base = trim_js(baseline_md)
  let cleared_body = is_bound_or_edit &&
    has_user_doc_change &&
    !is_destroyed &&
    trimmed_cur.length() == 0 &&
    unsent_count == 0
  let clears_caption = cleared_body && unplaced_existing_count > 0
  let has_empty_delete_on_unmount = cleared_body && can_delete_empty && unplaced_existing_count == 0
  let has_dirty_on_unmount = (trimmed_cur.length() > 0 && trimmed_cur != trimmed_base) ||
    unsent_count > 0 ||
    (has_user_doc_change && (trimmed_cur.length() > 0 || unsent_count > 0)) ||
    clears_caption ||
    has_empty_delete_on_unmount
  {
    untouched_clean,
    active_ime_composing,
    should_flush_dom_observer,
    is_bound_or_edit,
    cleared_body,
    clears_caption,
    has_empty_delete_on_unmount,
    has_dirty_on_unmount,
  }
}

///|
pub(all) struct UnmountTeardownPlan {
  defer_view_destroy : Bool
  stop_dom_observer : Bool
  crdt_action : String
  drain_flush : Bool
}

///|
#export_name("sessionPlanUnmountTeardown")
pub fn session_plan_unmount_teardown(
  has_window_raf : Bool,
  has_crdt_session : Bool,
  pending_revoke_count : Int,
  untouched_clean : Bool,
  has_media_el : Bool,
  has_user_doc_change : Bool,
  skip_park : Bool,
  has_pool : Bool,
  has_channel_id : Bool,
  has_block_id : Bool,
  has_token : Bool,
  crdt_fallback : Bool,
  can_park : Bool,
  flushed_before_destroy : Bool,
  has_pending_flush : Bool,
) -> UnmountTeardownPlan {
  let defer_view_destroy = has_window_raf &&
    !has_crdt_session &&
    pending_revoke_count == 0 &&
    (untouched_clean || !has_media_el)
  let drain_flush = flushed_before_destroy || has_pending_flush
  let crdt_action = if !has_crdt_session {
    "none"
  } else if !skip_park && has_pool && has_channel_id && has_block_id && has_token && !crdt_fallback && can_park {
    "park"
  } else if has_pool && has_channel_id && has_block_id {
    "evict_and_destroy"
  } else {
    "destroy"
  }
  {
    defer_view_destroy,
    stop_dom_observer: has_user_doc_change,
    crdt_action,
    drain_flush,
  }
}

///|
pub(all) struct BlurCommitPlan {
  action : String
  detach_after_blur : Bool
}

///|
#export_name("sessionPlanBlurCommit")
pub fn session_plan_blur_commit(
  dismissed : Bool,
  is_destroyed : Bool,
  has_open_draft_image : Bool,
  inside_surface : Bool,
  keep_open : Bool,
  attachment_picker_open : Bool,
  uploading_count : Int,
  persistent_edit : Bool,
  has_focus : Bool,
  restore_focus : Bool,
  has_user_doc_change : Bool,
) -> BlurCommitPlan {
  if dismissed || is_destroyed || has_open_draft_image || inside_surface {
    return { action: "ignore", detach_after_blur: false }
  }
  if keep_open {
    if !attachment_picker_open {
      return {
        action: if uploading_count == 0 { "keep_open_pause" } else { "keep_open_restore" },
        detach_after_blur: false,
      }
    }
    return { action: "ignore", detach_after_blur: false }
  }
  if uploading_count > 0 {
    return { action: "clear_menus_only", detach_after_blur: false }
  }
  let detach_after_blur = persistent_edit && !has_focus && !restore_focus && !has_user_doc_change
  { action: "commit_blur", detach_after_blur }
}

///|
#export_name("sessionCanResumeConfirmation")
pub fn session_can_resume_confirmation(
  has_pending : Bool,
  same_binding : Bool,
  crdt_active : Bool,
  dismissed : Bool,
  is_destroyed : Bool,
  editable : Bool,
  has_focus : Bool,
  ime_busy : Bool,
  same_before_doc : Bool,
  doc_eq : Bool,
  same_landed : Bool,
) -> Bool {
  has_pending &&
  same_binding &&
  crdt_active &&
  !dismissed &&
  !is_destroyed &&
  editable &&
  has_focus &&
  !ime_busy &&
  same_before_doc &&
  doc_eq &&
  same_landed
}

///|
pub(all) struct CommitReceiptPlan {
  is_opening_replay : Bool
  has_committed_id : Bool
  committed_id : String
  queued_close_clean : Bool
  has_block_id : Bool
}

///|
#export_name("sessionPlanCommitReceipt")
pub fn session_plan_commit_receipt(
  mode : String,
  is_bound_insert : Bool,
  has_opening : Bool,
  receipt_block_id : String,
  opening_body : String,
  built_body : String,
  starts_conversation : Bool,
  has_queued_close : Bool,
  current_md : String,
  is_destroyed : Bool,
) -> CommitReceiptPlan {
  let is_opening_replay = has_opening && mode == "insert" && !is_bound_insert
  let has_committed_id = receipt_block_id.length() > 0
  let target_body = if has_opening { opening_body } else { built_body }
  let queued_close_clean = !starts_conversation &&
    has_queued_close &&
    trim_js(current_md) == trim_js(target_body)
  let has_block_id = has_committed_id && !is_destroyed
  {
    is_opening_replay,
    has_committed_id,
    committed_id: receipt_block_id,
    queued_close_clean,
    has_block_id,
  }
}

///|
pub(all) struct CommitFailurePlan {
  clear_committed_once : Bool
  mark_opening_retry : Bool
  failure_action : String
}

///|
#export_name("sessionPlanCommitFailure")
pub fn session_plan_commit_failure(
  mode : String,
  has_bound_block : Bool,
  append_through_doc : Bool,
  starts_conversation : Bool,
  should_close_after : Bool,
) -> CommitFailurePlan {
  let is_insert = mode == "insert"
  {
    clear_committed_once: is_insert && !has_bound_block,
    mark_opening_retry: append_through_doc ||
    (starts_conversation && !should_close_after && !has_bound_block),
    failure_action: if is_insert {
      "Couldn't send the message"
    } else {
      "That didn't work"
    },
  }
}

///|
#export_name("sessionCanAutoCommitPrecheck")
pub fn session_can_auto_commit_precheck(
  dismissed : Bool,
  is_destroyed : Bool,
  opening_retry : Bool,
  same_failed_doc : Bool,
  write_in_flight : Bool,
  ime_busy : Bool,
  uploading_count : Int,
  picker_open : Bool,
  crdt_active : Bool,
  has_pending_flush : Bool,
) -> Bool {
  !dismissed &&
  !is_destroyed &&
  !opening_retry &&
  !same_failed_doc &&
  !write_in_flight &&
  !ime_busy &&
  uploading_count == 0 &&
  !picker_open &&
  !(crdt_active && has_pending_flush)
}

///|
#export_name("sessionPlanEscapeEditing")
pub fn session_plan_escape_editing(
  dropped_pending : Bool,
  has_user_doc_change : Bool,
  current_md : String,
  baseline_md : String,
  persistent : Bool,
) -> String {
  if !dropped_pending {
    return "cancel_revert"
  }
  if has_user_doc_change && trim_js(current_md) != trim_js(baseline_md) {
    return if persistent { "commit_and_blur" } else { "commit_only" }
  }
  "dismiss"
}

///|
pub(all) struct DeferCommitImePlan {
  should_defer : Bool
  next_close_after : Bool
}

///|
#export_name("sessionPlanDeferCommitIme")
pub fn session_plan_defer_commit_ime(
  reason : String,
  close_after : Bool,
  prev_close_after : Bool,
) -> DeferCommitImePlan {
  if reason == "pause" || reason == "keepup" {
    return { should_defer: false, next_close_after: prev_close_after }
  }
  { should_defer: true, next_close_after: close_after || prev_close_after }
}

///|
#export_name("sessionCanFlushUnmountSnapshot")
pub fn session_can_flush_unmount_snapshot(
  snapshot_md : String,
  baseline_md : String,
  remaining_att_count : Int,
  clears_caption : Bool,
) -> Bool {
  let trimmed = trim_js(snapshot_md)
  if trimmed.length() == 0 && remaining_att_count == 0 && !clears_caption {
    return false
  }
  !(trimmed == trim_js(baseline_md) && remaining_att_count == 0)
}

