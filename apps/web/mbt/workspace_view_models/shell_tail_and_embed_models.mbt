///| Pure ViewModels for `workspace-shell-view.tsx` tail editor, draft composition,
///| mention/command insertion, inline popover quote/escape/scroll/outbox planning,
///| first-block commit error handling, and file drop routing.

///|
pub(all) struct WvmTimelineTailStateInput {
  awaitingOpeningMemory : Bool
  resolvingConversation : Bool
  loadingWorkspace : Bool
  hasSelectedChannel : Bool
  hasSelectedChannelId : Bool
  timelineLength : Int
  renderableHistoryLength : Int
  hasThreadRootMessage : Bool
  channelCount : Int
  catalogPending : Bool
  hasHistoryError : Bool
  loadingHistory : Bool
  historyRenderAuthorized : Bool
  isMobileViewport : Bool
  isCompanion : Bool
  isInlinePopover : Bool
  view : String
  hasActiveSurfaceChannel : Bool
  canUseSelectedChannel : Bool
  showSpaceAgentSetup : Bool
  showSpaceFirstTask : Bool
  surfaceKind : String
  unifiedTailDraftOpen : Bool
  inlineInsertOpen : Bool
  workspaceSearchOpen : Bool
  hasActiveTailDraft : Bool
}

///|
pub(all) struct WvmTimelineTailState {
  timelineLoading : Bool
  desktopTailHasHistory : Bool
  mainDesktopDocumentTailEligible : Bool
  unifiedDocumentTail : Bool
  continuousEnd : Bool
  showTailSlot : Bool
  tailAutoFocus : Bool
  tailAriaLabel : String
  tailPlaceholder : String?
  tailShowRotatingHint : Bool
  inlineTailEditorMounted : Bool
}

///|
#export_name("wvmPlanTimelineTailState")
pub fn wvm_plan_timeline_tail_state(
  input : WvmTimelineTailStateInput,
) -> WvmTimelineTailState {
  let timeline_loading = input.awaitingOpeningMemory ||
    input.resolvingConversation ||
    (input.loadingWorkspace && !(input.hasSelectedChannel && input.timelineLength > 0)) ||
    (!input.hasSelectedChannel && input.channelCount == 0 && input.catalogPending) ||
    (input.hasSelectedChannelId && !input.hasSelectedChannel && input.catalogPending) ||
    (
      input.hasSelectedChannel &&
      !input.hasHistoryError &&
      (input.loadingHistory || !input.historyRenderAuthorized) &&
      input.timelineLength == 0
    )
  let desktop_tail_has_history = input.renderableHistoryLength > 0 ||
    input.timelineLength > 0 ||
    input.hasThreadRootMessage
  let main_desktop_eligible = !input.isMobileViewport &&
    !input.isCompanion &&
    input.view == "messages" &&
    input.hasActiveSurfaceChannel &&
    !input.showSpaceAgentSetup &&
    !input.showSpaceFirstTask
  let is_draft_target = input.surfaceKind == "draft_new_flow"
  let is_adopted = input.surfaceKind == "adopted_new_flow"
  let unified_doc_tail = is_draft_target ||
    (input.hasActiveSurfaceChannel && !input.showSpaceAgentSetup && !input.showSpaceFirstTask)
  let continuous_end = input.isMobileViewport &&
    input.hasActiveSurfaceChannel &&
    input.canUseSelectedChannel &&
    !input.isInlinePopover &&
    (!timeline_loading || desktop_tail_has_history) &&
    !input.inlineInsertOpen
  let show_tail_slot = unified_doc_tail &&
    (continuous_end || input.unifiedTailDraftOpen || is_draft_target || is_adopted)
  let auto_focus = if input.isInlinePopover || input.workspaceSearchOpen {
    false
  } else if is_draft_target || (!input.isMobileViewport && !desktop_tail_has_history) {
    !input.isMobileViewport
  } else {
    input.hasActiveTailDraft
  }
  let aria_label = if is_draft_target {
    "What should happen"
  } else {
    "Write in document"
  }
  let placeholder : String? = if is_draft_target && !input.isInlinePopover {
    None
  } else {
    Some("Write, or @agent…")
  }
  let show_rotating = is_draft_target && !input.isInlinePopover
  let inline_mounted = input.isInlinePopover &&
    show_tail_slot &&
    input.surfaceKind != "empty"
  {
    timelineLoading: timeline_loading,
    desktopTailHasHistory: desktop_tail_has_history,
    mainDesktopDocumentTailEligible: main_desktop_eligible,
    unifiedDocumentTail: unified_doc_tail,
    continuousEnd: continuous_end,
    showTailSlot: show_tail_slot,
    tailAutoFocus: auto_focus,
    tailAriaLabel: aria_label,
    tailPlaceholder: placeholder,
    tailShowRotatingHint: show_rotating,
    inlineTailEditorMounted: inline_mounted,
  }
}

///|
pub(all) struct WvmComposeInsertResult {
  nextBody : String
  initialDirty : Bool
}

///|
#export_name("wvmPlanComposeMentionInsert")
pub fn wvm_plan_compose_mention_insert(
  existing_body : String,
  mention : String,
) -> WvmComposeInsertResult {
  let token = if wvm_starts_with(mention, "@") {
    mention
  } else {
    "@" + mention
  }
  let trimmed = wvm_trim(existing_body)
  let next = if trimmed.length() == 0 {
    token + " "
  } else if wvm_ends_with_ws(existing_body) {
    existing_body + token + " "
  } else {
    existing_body + " " + token + " "
  }
  { nextBody: next, initialDirty: trimmed.length() > 0 }
}

///|
#export_name("wvmPlanPrefillCommandInsert")
pub fn wvm_plan_prefill_command_insert(
  existing_body : String,
  command_prefix : String,
) -> WvmComposeInsertResult {
  let has_existing = wvm_trim(existing_body).length() > 0
  let next = if !has_existing {
    command_prefix
  } else if wvm_ends_with(existing_body, "\n") {
    existing_body + command_prefix
  } else {
    existing_body + "\n" + command_prefix
  }
  { nextBody: next, initialDirty: has_existing }
}

///|
#export_name("wvmPlanChannelTailKeydown")
pub fn wvm_plan_channel_tail_keydown(
  default_prevented : Bool,
  meta_key : Bool,
  ctrl_key : Bool,
  alt_key : Bool,
  is_composing : Bool,
  key : String,
  should_ignore_target : Bool,
) -> String {
  if default_prevented || meta_key || ctrl_key || alt_key || should_ignore_target {
    return "ignore"
  }
  let is_ime = is_composing || key == "Process"
  let is_printable = key.length() == 1 && key != " "
  if is_printable {
    "open_printable"
  } else if is_ime {
    "open_ime"
  } else {
    "ignore"
  }
}

///|
#export_name("wvmShouldBumpInlinePopoverEditing")
pub fn wvm_should_bump_inline_popover_editing(
  key : String,
  meta_key : Bool,
  ctrl_key : Bool,
  alt_key : Bool,
  inside_live_editor : Bool,
) -> Bool {
  key != "Escape" &&
  key != "Tab" &&
  !meta_key &&
  !ctrl_key &&
  !alt_key &&
  inside_live_editor
}

///|
#export_name("wvmShouldMinimizeInlinePopoverOnEscape")
pub fn wvm_should_minimize_inline_popover_on_escape(
  key : String,
  default_prevented : Bool,
  meta_key : Bool,
  ctrl_key : Bool,
  alt_key : Bool,
  inside_overlay : Bool,
  inside_live_editor : Bool,
  live_editor_text : String,
) -> Bool {
  if key != "Escape" || default_prevented || meta_key || ctrl_key || alt_key || inside_overlay {
    return false
  }
  if inside_live_editor && wvm_trim(live_editor_text).length() > 0 {
    return false
  }
  true
}

///|
pub(all) struct WvmStageQuoteInput {
  isDraft : Bool
  hasChannelId : Bool
  canUseSelectedChannel : Bool
  hasTypedText : Bool
  hasBoundBlockId : Bool
  boundMatchesLastRowOrNoLastRow : Bool
  previousPosition : String?
  tailDraftMatchesChannel : Bool
  hasSuppressedTailClientIds : Bool
}

///|
pub(all) struct WvmStageQuotePlan {
  position : String
  materializeLead : Bool
  openTailDraft : Bool
  scrollToBottom : Bool
}

///|
#export_name("wvmPlanStageQuote")
pub fn wvm_plan_stage_quote(input : WvmStageQuoteInput) -> WvmStageQuotePlan {
  let has_active_same_session = if input.isDraft {
    input.hasTypedText || input.hasBoundBlockId
  } else {
    input.hasChannelId &&
    ((input.hasBoundBlockId && input.boundMatchesLastRowOrNoLastRow) || input.hasTypedText)
  }
  if has_active_same_session {
    let prev_is_before = match input.previousPosition {
      Some(p) => p == "before"
      None => false
    }
    return {
      position: "after",
      materializeLead: prev_is_before && input.hasTypedText,
      openTailDraft: false,
      scrollToBottom: true,
    }
  }
  let need_open_tail = input.hasChannelId &&
    input.canUseSelectedChannel &&
    (!input.tailDraftMatchesChannel || input.hasSuppressedTailClientIds)
  let scroll_bottom = input.hasChannelId && input.canUseSelectedChannel && !need_open_tail
  {
    position: "before",
    materializeLead: false,
    openTailDraft: need_open_tail,
    scrollToBottom: scroll_bottom,
  }
}

///|
pub(all) struct WvmUnstageQuoteInput {
  soft : Bool
  hasBoundBlock : Bool
  isDraft : Bool
  hasChannelId : Bool
  hasTypedText : Bool
}

///|
pub(all) struct WvmUnstageQuotePlan {
  clearBoundAndOutbox : Bool
  releaseBoundSession : Bool
  clearChannelDraftAndDismiss : Bool
  clearNewConversationDraft : Bool
  dismissEmptyChannelTail : Bool
}

///|
#export_name("wvmPlanUnstageQuote")
pub fn wvm_plan_unstage_quote(
  input : WvmUnstageQuoteInput,
) -> WvmUnstageQuotePlan {
  if input.soft {
    if input.hasBoundBlock {
      return {
        clearBoundAndOutbox: false,
        releaseBoundSession: false,
        clearChannelDraftAndDismiss: false,
        clearNewConversationDraft: false,
        dismissEmptyChannelTail: false,
      }
    }
    return {
      clearBoundAndOutbox: true,
      releaseBoundSession: false,
      clearChannelDraftAndDismiss: false,
      clearNewConversationDraft: input.isDraft && !input.hasTypedText,
      dismissEmptyChannelTail: !input.isDraft && input.hasChannelId && !input.hasTypedText,
    }
  }
  if input.hasBoundBlock {
    return {
      clearBoundAndOutbox: true,
      releaseBoundSession: true,
      clearChannelDraftAndDismiss: input.hasChannelId,
      clearNewConversationDraft: false,
      dismissEmptyChannelTail: false,
    }
  }
  {
    clearBoundAndOutbox: true,
    releaseBoundSession: false,
    clearChannelDraftAndDismiss: false,
    clearNewConversationDraft: input.isDraft && !input.hasTypedText,
    dismissEmptyChannelTail: !input.isDraft && input.hasChannelId && !input.hasTypedText,
  }
}

///|
#export_name("wvmUpdateInlineQuoteFollow")
pub fn wvm_update_inline_quote_follow(
  prev_follow : Bool,
  is_near_bottom : Bool,
  current_scroll_top : Double,
  last_scroll_top : Double,
  ms_since_user_gesture : Double,
) -> Bool {
  if is_near_bottom {
    true
  } else if current_scroll_top < last_scroll_top - 2.0 &&
    ms_since_user_gesture < 600.0 {
    false
  } else {
    prev_follow
  }
}

///|
pub(all) struct WvmInlineHeightReportPlan {
  shouldReportHeight : Bool
  shouldScrollFollow : Bool
}

///|
#export_name("wvmPlanInlineHeightReport")
pub fn wvm_plan_inline_height_report(
  natural_height : Int,
  last_reported : Int,
  has_staged_quote : Bool,
  follow_quote : Bool,
  scroll_height : Double,
  scroll_top : Double,
  client_height : Double,
) -> WvmInlineHeightReportPlan {
  let diff = natural_height - last_reported
  let abs_diff = if diff < 0 { -diff } else { diff }
  let should_report = natural_height > 0 && abs_diff >= 2
  let should_scroll = has_staged_quote &&
    follow_quote &&
    scroll_height > scroll_top + client_height + 1.0
  { shouldReportHeight: should_report, shouldScrollFollow: should_scroll }
}

///|
pub(all) struct WvmFirstSaveFailurePlan {
  action : String
  userMessage : String
}

///|
#export_name("wvmPlanDraftFirstSaveFailure")
pub fn wvm_plan_draft_first_save_failure(
  has_committed_id : Bool,
  silent_pending : Bool,
  has_described_error : Bool,
  requires_sign_in : Bool,
  retryable : Bool,
  first_save_failure : String?,
) -> WvmFirstSaveFailurePlan {
  if has_committed_id || !silent_pending {
    return { action: "ok", userMessage: "" }
  }
  if has_described_error && (requires_sign_in || !retryable) {
    return { action: "rethrow_original", userMessage: "" }
  }
  let msg = match first_save_failure {
    Some(f) if f.length() > 0 => f + " Press ⌘/Ctrl+Enter to retry the first save."
    _ => "Press ⌘/Ctrl+Enter to retry the first save."
  }
  { action: "throw_user_facing", userMessage: msg }
}

///|
#export_name("wvmPlanChannelMediaIntakeActive")
pub fn wvm_plan_channel_media_intake_active(
  view : String,
  has_selected_channel : Bool,
  can_use_selected_channel : Bool,
  composing_conversation : Bool,
  timeline_loading : Bool,
  is_main_draft_channel : Bool,
  has_current_space : Bool,
  has_token : Bool,
  workspace_search_open : Bool,
  has_deleting_channel : Bool,
) -> Bool {
  view == "messages" &&
  (
    (has_selected_channel && can_use_selected_channel && !composing_conversation && !timeline_loading) ||
    (is_main_draft_channel && has_current_space && has_token)
  ) &&
  !workspace_search_open &&
  !has_deleting_channel
}

///|
#export_name("wvmResolveBoundTailTargetChannel")
pub fn wvm_resolve_bound_tail_target_channel(
  mapped_channel_id : String?,
  created_channel_id : String?,
  selected_channel_id : String?,
) -> String? {
  match mapped_channel_id {
    Some(id) if id.length() > 0 => Some(id)
    _ =>
      match created_channel_id {
        Some(id) if id.length() > 0 => Some(id)
        _ => selected_channel_id
      }
  }
}

///|
#export_name("wvmPlanInlineOutboxChange")
pub fn wvm_plan_inline_outbox_change(
  full_body : String,
  has_bound_channel : Bool,
  has_current_space_id : Bool,
) -> String {
  if wvm_trim(full_body).length() == 0 {
    "clear"
  } else if has_bound_channel {
    "register_bound"
  } else if has_current_space_id {
    "register_draft"
  } else {
    "noop"
  }
}

///|
#export_name("wvmShouldSuppressInlineTailPresence")
pub fn wvm_should_suppress_inline_tail_presence(
  is_inline_popover : Bool,
  inline_engaged : Bool,
  has_staged_lead_markdown : Bool,
  has_bound_block_id : Bool,
) -> Bool {
  is_inline_popover &&
  (!inline_engaged || (has_staged_lead_markdown && !has_bound_block_id))
}

///|
#export_name("wvmPlanDropFilesRoute")
pub fn wvm_plan_drop_files_route(
  is_main_draft_channel : Bool,
  has_selected_channel : Bool,
  has_target_block_id : Bool,
) -> String {
  if is_main_draft_channel {
    "draft_flow"
  } else if has_selected_channel {
    if has_target_block_id { "try_block_edit" } else { "channel_tail" }
  } else {
    "none"
  }
}

///|
pub(all) struct WvmTimelineLoadingState {
  timelineLoading : Bool
  desktopTailHasHistory : Bool
  mainDesktopDocumentTailEligible : Bool
}

///|
#export_name("wvmDeriveTimelineLoadingState")
pub fn wvm_derive_timeline_loading_state(
  awaiting_opening_memory : Bool,
  resolving_conversation : Bool,
  loading_workspace : Bool,
  has_selected_channel : Bool,
  has_selected_channel_id : Bool,
  timeline_length : Int,
  renderable_history_length : Int,
  has_thread_root_message : Bool,
  channel_count : Int,
  catalog_pending : Bool,
  has_history_error : Bool,
  loading_history : Bool,
  history_render_authorized : Bool,
  is_mobile_viewport : Bool,
  is_companion : Bool,
  view : String,
  has_active_surface_channel : Bool,
  show_space_agent_setup : Bool,
  show_space_first_task : Bool,
) -> WvmTimelineLoadingState {
  let timeline_loading = awaiting_opening_memory ||
    resolving_conversation ||
    (loading_workspace && !(has_selected_channel && timeline_length > 0)) ||
    (!has_selected_channel && channel_count == 0 && catalog_pending) ||
    (has_selected_channel_id && !has_selected_channel && catalog_pending) ||
    (
      has_selected_channel &&
      !has_history_error &&
      (loading_history || !history_render_authorized) &&
      timeline_length == 0
    )
  let desktop_tail_has_history = renderable_history_length > 0 ||
    timeline_length > 0 ||
    has_thread_root_message
  let main_desktop_eligible = !is_mobile_viewport &&
    !is_companion &&
    view == "messages" &&
    has_active_surface_channel &&
    !show_space_agent_setup &&
    !show_space_first_task
  {
    timelineLoading: timeline_loading,
    desktopTailHasHistory: desktop_tail_has_history,
    mainDesktopDocumentTailEligible: main_desktop_eligible,
  }
}

///|
pub(all) struct WvmCompanionStateInput {
  hasCompanion : Bool
  isInlinePopover : Bool
  composingConversation : Bool
  hasSelectedChannel : Bool
  hasRouteChannelKey : Bool
  hasCompanionPagePath : Bool
}

///|
pub(all) struct WvmCompanionState {
  companionBoundChannelRoute : Bool
  companionIdle : Bool
  shouldSyncBoundThread : Bool
  showCompanionLoading : Bool
  showCompanionHeader : Bool
}

///|
#export_name("wvmPlanCompanionState")
pub fn wvm_plan_companion_state(
  input : WvmCompanionStateInput,
) -> WvmCompanionState {
  let bound_route = input.hasCompanion &&
    !input.composingConversation &&
    (input.hasRouteChannelKey || input.hasCompanionPagePath)
  let idle = input.hasCompanion &&
    !input.hasSelectedChannel &&
    !input.composingConversation &&
    !bound_route
  let sync_thread = input.hasCompanion &&
    !input.isInlinePopover &&
    !input.composingConversation &&
    input.hasSelectedChannel
  {
    companionBoundChannelRoute: bound_route,
    companionIdle: idle,
    shouldSyncBoundThread: sync_thread,
    showCompanionLoading: bound_route && !input.hasSelectedChannel,
    showCompanionHeader: input.hasCompanion && !input.isInlinePopover,
  }
}
