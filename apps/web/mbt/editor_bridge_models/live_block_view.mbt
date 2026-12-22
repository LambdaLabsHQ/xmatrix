///|
#export_name("viewDefaultUploadName")
pub fn view_default_upload_name(file_name : String, kind : String) -> String {
  if file_name.length() > 0 {
    return file_name
  }
  if kind == "video" {
    "video"
  } else if kind == "image" {
    "image"
  } else {
    "attachment"
  }
}

///|
pub(all) struct UploadCompletePlan {
  reuse_preview_url : Bool
  should_remove_inline : Bool
  revoke_uploaded_blob : Bool
  fallback_alt : String
}

///|
#export_name("viewPlanUploadComplete")
pub fn view_plan_upload_complete(
  has_pending_live : Bool,
  has_uploaded : Bool,
  aborted : Bool,
  dismissed : Bool,
  kind : String,
  has_preview_url : Bool,
  preview_url : String,
  uploaded_url : String,
) -> UploadCompletePlan {
  let is_media = kind == "image" || kind == "video"
  let reuse_preview_url = has_uploaded && has_preview_url && is_media && !aborted && !dismissed
  let should_remove_inline = !has_pending_live || !has_uploaded || aborted || dismissed
  let revoke_uploaded_blob = reuse_preview_url &&
    uploaded_url.length() > 0 &&
    uploaded_url != preview_url &&
    str_starts_with(uploaded_url, "blob:")
  let fallback_alt = if kind == "video" { "video" } else { "image" }
  { reuse_preview_url, should_remove_inline, revoke_uploaded_blob, fallback_alt }
}

///|
pub(all) struct InlineAttachmentSyncPlan {
  removed_ids : FixedArray[String]
  restored_ids : FixedArray[String]
  changed : Bool
}

///|
#export_name("viewPlanInlineAttachmentSync")
pub fn view_plan_inline_attachment_sync(
  attached_ids : FixedArray[String],
  attached_is_media : FixedArray[Bool],
  inline_image_ids : FixedArray[String],
  known_uploaded_ids : FixedArray[String],
  committed_ids : FixedArray[String],
) -> InlineAttachmentSyncPlan {
  let att_len = min_int(attached_ids.length(), attached_is_media.length())
  let mut rem_count = 0
  for i = 0; i < att_len; i = i + 1 {
    if attached_is_media[i] && !fixed_str_contains(inline_image_ids, attached_ids[i]) {
      rem_count = rem_count + 1
    }
  }
  let removed_ids = FixedArray::make(rem_count, "")
  let mut ri = 0
  for i = 0; i < att_len; i = i + 1 {
    if attached_is_media[i] && !fixed_str_contains(inline_image_ids, attached_ids[i]) {
      removed_ids[ri] = attached_ids[i]
      ri = ri + 1
    }
  }
  let mut res_count = 0
  for i = 0; i < inline_image_ids.length(); i = i + 1 {
    let id = inline_image_ids[i]
    if fixed_str_contains(known_uploaded_ids, id) &&
      !fixed_str_contains(attached_ids, id) &&
      !fixed_str_contains(committed_ids, id) {
      res_count = res_count + 1
    }
  }
  let restored_ids = FixedArray::make(res_count, "")
  let mut si = 0
  for i = 0; i < inline_image_ids.length(); i = i + 1 {
    let id = inline_image_ids[i]
    if fixed_str_contains(known_uploaded_ids, id) &&
      !fixed_str_contains(attached_ids, id) &&
      !fixed_str_contains(committed_ids, id) {
      restored_ids[si] = id
      si = si + 1
    }
  }
  { removed_ids, restored_ids, changed: rem_count > 0 || res_count > 0 }
}

///|
#export_name("viewShouldPasteTransferFiles")
pub fn view_should_paste_transfer_files(
  file_names : FixedArray[String],
  file_types : FixedArray[String],
  plain_text : String,
) -> Bool {
  let trimmed = trim_js(plain_text)
  if trimmed.length() == 0 {
    return true
  }
  // Check if every line of plain_text matches one of file_names
  let len = trimmed.length()
  let mut line_start = 0
  let mut all_match_names = true
  for i = 0; i <= len; i = i + 1 {
    let is_end = i == len
    let is_nl = !is_end && trimmed.code_unit_at(i).to_int() == 0x0A
    if is_end || is_nl {
      let mut line_end = i
      if line_end > line_start && trimmed.code_unit_at(line_end - 1).to_int() == 0x0D {
        line_end = line_end - 1
      }
      let line = trim_js(slice_str(trimmed, line_start, line_end))
      if line.length() == 0 || !fixed_str_contains(file_names, line) {
        all_match_names = false
        break
      }
      line_start = i + 1
    }
  }
  if all_match_names {
    return true
  }
  let n = file_types.length()
  if n == 0 {
    return false
  }
  for i = 0; i < n; i = i + 1 {
    if !str_starts_with(file_types[i], "image/") {
      return false
    }
  }
  true
}

///|
pub(all) struct EscapeKeyPlan {
  action : String
}

///|
#export_name("viewPlanEscapeKey")
pub fn view_plan_escape_key(
  ime_busy : Bool,
  has_armed_delete : Bool,
  completion_enabled : Bool,
  completion_open : Bool,
  mention_open : Bool,
  mode : String,
  has_bound_block : Bool,
  has_content : Bool,
  has_attachments : Bool,
) -> EscapeKeyPlan {
  if ime_busy {
    return { action: "ignore" }
  }
  if has_armed_delete {
    return { action: "clear_armed_delete" }
  }
  if completion_enabled && completion_open {
    return { action: "dismiss_completion" }
  }
  if mention_open {
    return { action: "dismiss_mention" }
  }
  if mode == "insert" && !has_bound_block && (has_content || has_attachments) {
    return { action: "consume_insert_draft" }
  }
  if mode == "insert" && has_bound_block {
    return { action: "bound_insert_escape" }
  }
  { action: "escape_editing" }
}

///|
#export_name("viewPlanVerticalNavIndex")
pub fn view_plan_vertical_nav_index(
  current_index : Int,
  count : Int,
  is_down : Bool,
) -> Int {
  if count <= 0 {
    return 0
  }
  (current_index + (if is_down { 1 } else { count - 1 })) % count
}

///|
#export_name("viewBuildInvocationScopeKey")
pub fn view_build_invocation_scope_key(
  has_scope : Bool,
  sequence : Int,
  launches : Int,
  rejections : Int,
  continuations : Int,
  stops : Int,
  controls : Int,
  notices : Int,
  interrupts : Int,
  launch_status_unavailable : Bool,
  editable : Bool,
) -> String {
  if !has_scope {
    return ""
  }
  sequence.to_string() +
  ":" +
  launches.to_string() +
  ":" +
  rejections.to_string() +
  ":" +
  continuations.to_string() +
  ":" +
  stops.to_string() +
  ":" +
  controls.to_string() +
  ":" +
  notices.to_string() +
  ":" +
  interrupts.to_string() +
  ":" +
  (if launch_status_unavailable { "1" } else { "0" }) +
  ":" +
  (if editable { "1" } else { "0" })
}

///|
#export_name("viewPlanCrdtUserDisplayName")
pub fn view_plan_crdt_user_display_name(
  user_name : String,
  user_email : String,
) -> String {
  let trimmed_name = trim_js(user_name)
  if trimmed_name.length() > 0 {
    return trimmed_name
  }
  let at = str_last_index_of_char(user_email, 0x40)
  let local_part = if at > 0 {
    trim_js(slice_str(user_email, 0, at))
  } else {
    trim_js(user_email)
  }
  if local_part.length() > 0 { local_part } else { "You" }
}

///|
#export_name("viewCanMountCrdtFrameZero")
pub fn view_can_mount_crdt_frame_zero(
  synced : Bool,
  fallback : Bool,
  expected_version : Int,
  entity_version : Int,
  fragment_len : Int,
  initial_dirty : Bool,
  has_initial_baseline : Bool,
) -> Bool {
  let is_lagging = expected_version > 0 &&
    entity_version > 0 &&
    entity_version < expected_version
  synced &&
  !fallback &&
  !is_lagging &&
  fragment_len > 0 &&
  !initial_dirty &&
  !has_initial_baseline
}

///|
pub(all) struct CrdtScheduleGuardPlan {
  is_lagging_version : Bool
  is_fresh_tail : Bool
}

///|
#export_name("viewPlanCrdtScheduleGuard")
pub fn view_plan_crdt_schedule_guard(
  expected_version : Int,
  entity_version : Int,
  synced_md : String,
  current_md : String,
  append_at_tail : Bool,
  has_bound_block : Bool,
  has_user_doc_change : Bool,
  fragment_len : Int,
) -> CrdtScheduleGuardPlan {
  let is_lagging_version = expected_version > 0 &&
    entity_version > 0 &&
    entity_version < expected_version &&
    trim_js(synced_md) != trim_js(current_md)
  let is_fresh_tail = append_at_tail &&
    !has_bound_block &&
    has_user_doc_change &&
    (fragment_len == 0 || trim_js(synced_md).length() == 0)
  { is_lagging_version, is_fresh_tail }
}

///|
pub(all) struct CrdtCommittedEventPlan {
  is_stale_notice : Bool
  land_new_baseline : Bool
  mark_post_commit_sync : Bool
  should_schedule_attach : Bool
}

///|
#export_name("viewPlanCrdtCommittedEvent")
pub fn view_plan_crdt_committed_event(
  has_local_http_commit : Bool,
  has_received_post_commit_sync : Bool,
  event_body : String,
  prev_confirmed_body : String,
  has_user_doc_change : Bool,
  current_md : String,
  baseline_md : String,
  crdt_attached : Bool,
  pending_crdt_attach : Bool,
  baseline_pending_count : Int,
  event_pending_count : Int,
) -> CrdtCommittedEventPlan {
  let ev_trim = trim_js(event_body)
  let prev_trim = trim_js(prev_confirmed_body)
  let cur_trim = trim_js(current_md)
  let base_trim = trim_js(baseline_md)
  let is_stale_pre_http = has_local_http_commit &&
    !has_received_post_commit_sync &&
    ev_trim != prev_trim
  let is_stale_notice = is_stale_pre_http ||
    (!has_user_doc_change && ev_trim != cur_trim && base_trim == cur_trim)
  let already_landed_all = baseline_pending_count == 0
  let stale_pause_ack = already_landed_all && event_pending_count > 0
  let land_new_baseline = !is_stale_notice && !has_user_doc_change && !stale_pause_ack
  let mark_post_commit_sync = !crdt_attached &&
    pending_crdt_attach &&
    (!has_local_http_commit || ev_trim == prev_trim)
  let should_schedule_attach = !crdt_attached && pending_crdt_attach
  {
    is_stale_notice,
    land_new_baseline,
    mark_post_commit_sync,
    should_schedule_attach,
  }
}

///|
pub(all) struct CrdtExternalSyncPlan {
  land_current_as_baseline : Bool
  mark_post_commit_sync : Bool
  should_schedule_attach : Bool
}

///|
#export_name("viewPlanCrdtExternalSyncEvent")
pub fn view_plan_crdt_external_sync_event(
  crdt_attached : Bool,
  has_user_doc_change : Bool,
  has_local_http_commit : Bool,
  synced_fragment_md : String,
  last_confirmed_body : String,
  pending_crdt_attach : Bool,
) -> CrdtExternalSyncPlan {
  if crdt_attached {
    return {
      land_current_as_baseline: !has_user_doc_change,
      mark_post_commit_sync: false,
      should_schedule_attach: false,
    }
  }
  let mark_post_commit_sync = !has_local_http_commit ||
    trim_js(synced_fragment_md) == trim_js(last_confirmed_body)
  {
    land_current_as_baseline: false,
    mark_post_commit_sync,
    should_schedule_attach: pending_crdt_attach,
  }
}

///|
pub(all) struct CrdtFallbackEventPlan {
  recreate_base_state : Bool
  schedule_auto_commit : Bool
  evict_and_destroy : Bool
  retry_ensure_session : Bool
}

///|
#export_name("viewPlanCrdtFallbackEvent")
pub fn view_plan_crdt_fallback_event(
  was_attached : Bool,
  reason : String,
  view_has_focus : Bool,
  has_user_doc_change : Bool,
  mode : String,
  has_bound_block : Bool,
) -> CrdtFallbackEventPlan {
  let is_reset = reason == "lineage_reset" || reason == "crdt_epoch_reset"
  let retry_ensure_session = is_reset &&
    was_attached &&
    (view_has_focus || has_user_doc_change) &&
    (mode != "insert" || has_bound_block)
  {
    recreate_base_state: was_attached,
    schedule_auto_commit: has_user_doc_change,
    evict_and_destroy: is_reset,
    retry_ensure_session,
  }
}

///|
pub(all) struct CrdtErrorEventPlan {
  ignore : Bool
  set_fallback : Bool
  schedule_auto_commit : Bool
  set_retryable_error : Bool
}

///|
#export_name("viewPlanCrdtErrorEvent")
pub fn view_plan_crdt_error_event(
  has_op_id : Bool,
  op_id : String,
  inline_flush_id : String,
  crdt_attached : Bool,
  has_user_doc_change : Bool,
) -> CrdtErrorEventPlan {
  if has_op_id && op_id != inline_flush_id {
    return {
      ignore: true,
      set_fallback: false,
      schedule_auto_commit: false,
      set_retryable_error: false,
    }
  }
  if !crdt_attached {
    return {
      ignore: false,
      set_fallback: true,
      schedule_auto_commit: has_user_doc_change,
      set_retryable_error: false,
    }
  }
  {
    ignore: false,
    set_fallback: false,
    schedule_auto_commit: false,
    set_retryable_error: true,
  }
}

///|
pub(all) struct DispatchDocChangePlan {
  route : String
  land_remote_baseline : Bool
  notify_user_engaged : Bool
  should_schedule_crdt_attach : Bool
  record_history : Bool
  update_picks_and_draft : Bool
  emit_after_local : Bool
  commit_task_toggle_pause : Bool
}

///|
#export_name("viewPlanDispatchDocChange")
pub fn view_plan_dispatch_doc_change(
  is_remote_yjs_change : Bool,
  is_attachment_rewrite : Bool,
  is_crdt_reconcile : Bool,
  is_idle_refresh : Bool,
  is_external : Bool,
  is_sync : Bool,
  is_undo : Bool,
  is_task_toggle : Bool,
  has_user_doc_change : Bool,
  crdt_attached : Bool,
  pending_crdt_attach : Bool,
  crdt_fallback : Bool,
  crdt_synced : Bool,
  ime_busy : Bool,
  has_focus : Bool,
) -> DispatchDocChangePlan {
  if is_remote_yjs_change || is_attachment_rewrite || is_crdt_reconcile {
    return {
      route: "remote_or_reconcile",
      land_remote_baseline: is_remote_yjs_change && !has_user_doc_change,
      notify_user_engaged: false,
      should_schedule_crdt_attach: false,
      record_history: false,
      update_picks_and_draft: true,
      emit_after_local: false,
      commit_task_toggle_pause: false,
    }
  }
  if is_idle_refresh {
    return {
      route: "idle_refresh",
      land_remote_baseline: false,
      notify_user_engaged: false,
      should_schedule_crdt_attach: false,
      record_history: false,
      update_picks_and_draft: false,
      emit_after_local: false,
      commit_task_toggle_pause: false,
    }
  }
  {
    route: "local_edit",
    land_remote_baseline: false,
    notify_user_engaged: !is_external && !is_sync,
    should_schedule_crdt_attach: pending_crdt_attach && !crdt_attached && !crdt_fallback && crdt_synced,
    record_history: !crdt_attached && !is_undo,
    update_picks_and_draft: !is_external,
    emit_after_local: !ime_busy,
    commit_task_toggle_pause: !ime_busy && is_task_toggle && !has_focus,
  }
}

///|
pub(all) struct ClickLinkActionPlan {
  action : String
}

///|
#export_name("viewPlanClickLink")
pub fn view_plan_click_link(
  has_download_url : Bool,
  is_persistent_edit : Bool,
  is_cross_doc_intent : Bool,
  has_anchor_in_dom : Bool,
  button : Int,
  selection_collapsed : Bool,
  protocol : String,
) -> ClickLinkActionPlan {
  if has_download_url {
    return { action: "download" }
  }
  if is_persistent_edit && is_cross_doc_intent {
    return { action: "blur_cross_doc" }
  }
  if !has_anchor_in_dom {
    return { action: "ignore" }
  }
  if button != 0 || !selection_collapsed {
    return { action: "consume_only" }
  }
  if protocol == "http:" || protocol == "https:" || protocol == "mailto:" || protocol == "tel:" {
    return { action: "open_link" }
  }
  { action: "consume_only" }
}

///|
pub(all) struct AnchoredCaretScrollPlan {
  should_scroll : Bool
  next_scroll_top : Double
}

///|
#export_name("viewPlanAnchoredCaretScroll")
pub fn view_plan_anchored_caret_scroll(
  landed_top : Double,
  anchor_viewport_top : Double,
  current_scroll_top : Double,
) -> AnchoredCaretScrollPlan {
  let delta = landed_top - anchor_viewport_top
  let abs_delta = if delta < 0.0 { -delta } else { delta }
  if abs_delta >= 0.5 && abs_delta < 2000.0 {
    let raw_next = current_scroll_top + delta
    return {
      should_scroll: true,
      next_scroll_top: if raw_next < 0.0 { 0.0 } else { raw_next },
    }
  }
  { should_scroll: false, next_scroll_top: current_scroll_top }
}

///|
pub(all) struct ViewKeyDownPlan {
  is_plain_enter : Bool
  can_settle_ime_shortcut : Bool
}

///|
#export_name("viewPlanKeyDown")
pub fn view_plan_key_down(
  ime_busy : Bool,
  key : String,
  shift_key : Bool,
  ctrl_key : Bool,
  alt_key : Bool,
  meta_key : Bool,
  is_trusted : Bool,
  event_phase_is_none : Bool,
) -> ViewKeyDownPlan {
  let is_plain_enter = key == "Enter" && !shift_key && !ctrl_key && !alt_key && !meta_key
  let can_settle_ime_shortcut = ime_busy && is_plain_enter && is_trusted && !event_phase_is_none
  { is_plain_enter, can_settle_ime_shortcut }
}

///|
pub(all) struct LandCommandEnterPlan {
  should_commit : Bool
  sends_message : Bool
}

///|
#export_name("viewPlanLandCommandOnEnter")
pub fn view_plan_land_command_on_enter(
  inline_count : Int,
  has_deleted_command : Bool,
  holds_editing_command : Bool,
  write_in_flight : Bool,
  queued_shortcut_body : String,
  trimmed_text : String,
  mode : String,
  has_bound_block : Bool,
  has_edit_bound_block : Bool,
) -> LandCommandEnterPlan {
  if (inline_count == 0 && !has_deleted_command) || !holds_editing_command {
    return { should_commit: false, sends_message: false }
  }
  if write_in_flight && queued_shortcut_body == trimmed_text {
    return { should_commit: false, sends_message: false }
  }
  let sends_message = mode == "insert" && !has_bound_block && !has_edit_bound_block
  { should_commit: true, sends_message }
}

///|
#export_name("viewPlanBackspaceGuard")
pub fn view_plan_backspace_guard(
  mode : String,
  write_in_flight : Bool,
  uploading_count : Int,
  attached_count : Int,
) -> Bool {
  mode == "insert" && (write_in_flight || uploading_count > 0 || attached_count > 0)
}

///|
pub(all) struct DispatchSelectionPlan {
  update_mention : Bool
  emit_draft : Bool
}

///|
#export_name("viewPlanDispatchSelection")
pub fn view_plan_dispatch_selection(
  is_init : Bool,
  is_sync : Bool,
  ime_busy : Bool,
  persistent_edit : Bool,
  has_focus : Bool,
  has_user_doc_change : Bool,
) -> DispatchSelectionPlan {
  let not_internal = !is_init && !is_sync
  let emit_draft = not_internal && !ime_busy && (!persistent_edit || has_focus || has_user_doc_change)
  { update_mention: not_internal, emit_draft }
}

///|
pub(all) struct MountFocusPlan {
  should_set_editor_view : Bool
  should_auto_focus : Bool
}

///|
#export_name("viewPlanMountFocus")
pub fn view_plan_mount_focus(
  auto_focus_not_false : Bool,
  mode : String,
  active_is_other_editable : Bool,
  persistent_edit : Bool,
  has_comments : Bool,
  has_focus_request : Bool,
) -> MountFocusPlan {
  let should_set_editor_view = !persistent_edit || auto_focus_not_false || has_comments || has_focus_request
  let editing_elsewhere = mode == "insert" && active_is_other_editable
  let should_auto_focus = auto_focus_not_false && !editing_elsewhere
  { should_set_editor_view, should_auto_focus }
}

///|
#export_name("viewPlanInitialDraftEmit")
pub fn view_plan_initial_draft_emit(
  suppress_presence : Bool,
  persistent_edit : Bool,
  auto_focus_not_false : Bool,
  mode : String,
  has_user_doc_change : Bool,
  current_md : String,
) -> Bool {
  if suppress_presence {
    return false
  }
  if persistent_edit {
    return auto_focus_not_false || has_user_doc_change
  }
  mode == "edit" || has_user_doc_change || trim_js(current_md).length() > 0
}

///|
pub(all) struct DetachCrdtPlan {
  should_detach : Bool
  pool_action : String
  drain_flush : Bool
}

///|
#export_name("viewPlanDetachCrdtIdle")
pub fn view_plan_detach_crdt_idle(
  persistent_edit : Bool,
  is_destroyed : Bool,
  has_session : Bool,
  has_focus : Bool,
  has_user_doc_change : Bool,
  write_in_flight : Bool,
  has_pool : Bool,
  has_channel_id : Bool,
  has_block_id : Bool,
  has_token : Bool,
  can_park : Bool,
  flushed_before_destroy : Bool,
  has_pending_flush : Bool,
) -> DetachCrdtPlan {
  if !persistent_edit || is_destroyed || !has_session || has_focus || has_user_doc_change || write_in_flight {
    return { should_detach: false, pool_action: "none", drain_flush: false }
  }
  let drain_flush = flushed_before_destroy || has_pending_flush
  let pool_action = if has_pool && has_channel_id && has_block_id && has_token && can_park {
    "park"
  } else if has_pool && has_channel_id && has_block_id {
    "evict_and_destroy"
  } else {
    "destroy"
  }
  { should_detach: true, pool_action, drain_flush }
}

///|
#export_name("viewPlanMentionMenuRoute")
pub fn view_plan_mention_menu_route(
  completion_enabled : Bool,
  ime_busy : Bool,
  sel_empty : Bool,
  in_code : Bool,
  popover_open : Bool,
  completion_open : Bool,
  may_activate : Bool,
) -> String {
  if completion_enabled {
    if ime_busy {
      return "skip"
    }
    if !sel_empty || in_code || (!popover_open && !completion_open && !may_activate) {
      return "clear_completion"
    }
    return "sync_completion"
  }
  if !sel_empty || ime_busy {
    return "clear_mention"
  }
  "detect_mention"
}

///|
#export_name("viewPlanCrdtClosedAction")
pub fn view_plan_crdt_closed_action(
  has_access_error : Bool,
  persistent_edit : Bool,
) -> String {
  if has_access_error {
    "lock_readonly"
  } else if persistent_edit {
    "detach_idle"
  } else {
    "dismiss_cancel"
  }
}

///|
pub(all) struct CrdtFlushConfirmedPlan {
  matches_inline : Bool
  land_in_flight : Bool
  schedule_auto_commit : Bool
}

///|
#export_name("viewPlanCrdtFlushConfirmed")
pub fn view_plan_crdt_flush_confirmed(
  op_id : String,
  inline_flush_id : String,
  has_in_flight_flush : Bool,
  has_user_doc_change : Bool,
) -> CrdtFlushConfirmedPlan {
  let matches_inline = op_id == inline_flush_id
  {
    matches_inline,
    land_in_flight: matches_inline && has_in_flight_flush,
    schedule_auto_commit: has_user_doc_change,
  }
}

