///| Pure ViewModels for `workspace-message-row.tsx`:
///| fast-row eligibility predicates, card-body kind routing, surface capability
///| flags, live-edit commit planner, attachment tile planner, local-save failure
///| banner model, context-menu target & guardrails, provenance & author click
///| routing, declaration removal planner, and fast-resting gesture dispatch.

///|
pub(all) struct WvmFastRestingProseInput {
  hasBlockStreamEntry : Bool
  hasCursorAssignmentActivity : Bool
  isJoined : Bool
  inPageMargin : Bool
  contextOnly : Bool
  foldsDiscussionHead : Bool
  liveEditActive : Bool
  liveEditFocused : Bool
  hasRemoteEditDraft : Bool
  hasCollaborativeSelections : Bool
  waitsOnReader : Bool
  isJumpHighlighted : Bool
  hasOpenReductionAnchors : Bool
  hasReadingFocus : Bool
  hasPageEdits : Bool
  hasMemoryEmbeds : Bool
  hasLinkedMemory : Bool
  hasInvocationActivity : Bool
  hasMessageId : Bool
  senderKind : String
  hasBlockingMessageFlags : Bool
  hasMetadataOrCardProps : Bool
  hasRichAttachmentsOrTraces : Bool
  isFastBodyEligible : Bool
}

///|
#export_name("wvmCanRenderFastRestingProseRow")
pub fn wvm_can_render_fast_resting_prose_row(
  input : WvmFastRestingProseInput,
) -> Bool {
  if input.hasBlockStreamEntry || input.hasCursorAssignmentActivity {
    return false
  }
  if !input.isJoined || input.inPageMargin || input.contextOnly || input.foldsDiscussionHead {
    return false
  }
  if input.liveEditActive || input.liveEditFocused || input.hasRemoteEditDraft || input.hasCollaborativeSelections {
    return false
  }
  if input.waitsOnReader || input.isJumpHighlighted || input.hasOpenReductionAnchors || input.hasReadingFocus {
    return false
  }
  if input.hasPageEdits || input.hasMemoryEmbeds || input.hasLinkedMemory || input.hasInvocationActivity {
    return false
  }
  if !input.hasMessageId || (input.senderKind != "user" && input.senderKind != "agent") {
    return false
  }
  if input.hasBlockingMessageFlags || input.hasMetadataOrCardProps || input.hasRichAttachmentsOrTraces {
    return false
  }
  input.isFastBodyEligible
}

///|
pub(all) struct WvmFastGitHubSlipInput {
  hasGitHubSlip : Bool
  hasMessageId : Bool
  hasBlockStreamEntry : Bool
  hasCursorAssignmentActivity : Bool
  inPageMargin : Bool
  contextOnly : Bool
  foldsDiscussionHead : Bool
  waitsOnReader : Bool
  isJumpHighlighted : Bool
  hasOpenReductionAnchors : Bool
  hasReadingFocus : Bool
  hasPageEdits : Bool
  hasMemoryEmbeds : Bool
  hasLinkedMemory : Bool
  hasBlockingMessageFlags : Bool
  hasAttachmentsOrThread : Bool
}

///|
#export_name("wvmCanRenderFastGitHubSlipRow")
pub fn wvm_can_render_fast_github_slip_row(
  input : WvmFastGitHubSlipInput,
) -> Bool {
  if !input.hasGitHubSlip || !input.hasMessageId {
    return false
  }
  if input.hasBlockStreamEntry || input.hasCursorAssignmentActivity {
    return false
  }
  if input.inPageMargin || input.contextOnly || input.foldsDiscussionHead {
    return false
  }
  if input.waitsOnReader || input.isJumpHighlighted || input.hasOpenReductionAnchors || input.hasReadingFocus {
    return false
  }
  if input.hasPageEdits || input.hasMemoryEmbeds || input.hasLinkedMemory {
    return false
  }
  if input.hasBlockingMessageFlags || input.hasAttachmentsOrThread {
    return false
  }
  true
}

///|
#export_name("wvmFastRowClassVariant")
pub fn wvm_fast_row_class_variant(
  compact_layout : Bool,
  is_write_target : Bool,
) -> String {
  if compact_layout {
    if is_write_target { "compact_write" } else { "compact" }
  } else if is_write_target {
    "default_write"
  } else {
    "default"
  }
}

///|
pub(all) struct WvmCardBodyRouteInput {
  hasOnboardingStage : Bool
  hasSupportHandoff : Bool
  hasCrossSpaceRead : Bool
  hasNornRequest : Bool
  hasChannel : Bool
  hasSettingsRequest : Bool
  hasToken : Bool
  hasMessageId : Bool
  hasSequence : Bool
  hasSecretRequest : Bool
  hasSecretAccessRequest : Bool
  hasQuestionnaire : Bool
  hasRoutingDecision : Bool
  hasQuotaRetryId : Bool
  hasSignedOutNotice : Bool
  hasOfflineNotice : Bool
  hasLaunchRejection : Bool
  hasTurnFailure : Bool
  hasStalledTurn : Bool
  hasSpaceFlowFeed : Bool
  hasSpacePageFeed : Bool
  hasEventCard : Bool
  hasGitHubSlip : Bool
  hasGitHubFact : Bool
  hasWorkActivity : Bool
  hasConnectorReceipt : Bool
  isMachineRunFailure : Bool
  problemCount : Int
  canReportFailure : Bool
  isEvent : Bool
}

///|
pub(all) struct WvmCardBodyRoutePlan {
  kind : String
  supportOfferInCard : Bool
  wrapProblemHistory : Bool
  wrapSupportOfferOutside : Bool
  hasCardBody : Bool
}

///|
#export_name("wvmResolveCardBodyRoute")
pub fn wvm_resolve_card_body_route(
  input : WvmCardBodyRouteInput,
) -> WvmCardBodyRoutePlan {
  let (kind, support_in_card) = if input.hasOnboardingStage {
    ("onboarding", false)
  } else if input.hasSupportHandoff {
    ("support_handoff", false)
  } else if input.hasCrossSpaceRead {
    ("cross_space_read", false)
  } else if input.hasNornRequest && input.hasChannel {
    ("norn_request", false)
  } else if input.hasSettingsRequest &&
    input.hasChannel &&
    input.hasToken &&
    input.hasMessageId &&
    input.hasSequence {
    ("settings_request", false)
  } else if input.hasSecretRequest {
    ("secret_request", false)
  } else if input.hasSecretAccessRequest {
    ("secret_access_request", false)
  } else if input.hasQuestionnaire {
    ("questionnaire", false)
  } else if input.hasRoutingDecision {
    ("routing_decision", false)
  } else if (input.hasQuotaRetryId && input.hasChannel) ||
    input.hasSignedOutNotice ||
    input.hasOfflineNotice ||
    input.hasLaunchRejection {
    ("recovery", input.hasQuotaRetryId && input.hasChannel)
  } else if input.hasTurnFailure {
    ("turn_failure", true)
  } else if input.hasStalledTurn {
    ("stalled_turn", true)
  } else if input.hasSpaceFlowFeed {
    ("space_flow_feed", false)
  } else if input.hasSpacePageFeed {
    ("space_page_feed", false)
  } else if input.hasEventCard {
    ("event_card", false)
  } else if input.hasGitHubSlip {
    ("github_slip", false)
  } else if input.hasGitHubFact {
    ("github_fact", false)
  } else if input.hasWorkActivity {
    ("work_activity", false)
  } else if input.hasConnectorReceipt {
    ("connector_receipt", false)
  } else if input.isMachineRunFailure {
    ("machine_run_failure", true)
  } else {
    ("none", false)
  }
  let has_base = kind != "none"
  let wrap_problem = has_base && input.problemCount > 1
  let wrap_support_outside = input.canReportFailure && input.hasChannel && !support_in_card
  let has_card_body = has_base || wrap_support_outside || input.isEvent
  {
    kind,
    supportOfferInCard: support_in_card,
    wrapProblemHistory: wrap_problem,
    wrapSupportOfferOutside: wrap_support_outside,
    hasCardBody: has_card_body,
  }
}

///|
pub(all) struct WvmRowCapabilitiesInput {
  isJoined : Bool
  contextOnly : Bool
  inPageMargin : Bool
  recalled : Bool
  writing : Bool
  sendStatus : String?
  hasLocalSave : Bool
  streamActive : Bool
  smoothAdvancing : Bool
  hasRemoteEditDraft : Bool
  liveEditActive : Bool
  liveEditFocused : Bool
  hasBlockStreamText : Bool
  hasPersistedStreamOverlay : Bool
  isHumanReadOnly : Bool
  hasMessageId : Bool
  hasOnDismissProblem : Bool
  hasSignedOutRequestedBy : Bool
  isDismissibleProblemMetadata : Bool
  hasAnyProblemNotice : Bool
  hasCardBody : Bool
  hasWorkActivity : Bool
  isEvent : Bool
  hasGitHubSlip : Bool
  hasConnectorInvocation : Bool
  hasGoalCommand : Bool
  senderKind : String
  own : Bool
  hasParsedReductionRequest : Bool
  hasResolvedBlockFold : Bool
  isVoiceBlock : Bool
  displayBody : String
  plainTextMaxLength : Int
  startsWithComments : Bool
  hasOpenReductionAnchors : Bool
  hasInstanceMentionInMultiPara : Bool
  hasContinuationInvocations : Bool
  isDirectHttpsMediaLink : Bool
  hasQuotedAttachmentImage : Bool
  carriesNorn : Bool
}

///|
pub(all) struct WvmRowCapabilities {
  isOutboundPending : Bool
  unsentStatus : String?
  previewRemoteEdit : Bool
  isActivelyStreaming : Bool
  canDismissProblemNotice : Bool
  canCoEditBlock : Bool
  isAlwaysLiveSurface : Bool
  editRequested : Bool
  canEditMessage : Bool
  canRecallMessage : Bool
  canToggleDefaultBlockFold : Bool
}

///|
#export_name("wvmPlanRowCapabilities")
pub fn wvm_plan_row_capabilities(
  input : WvmRowCapabilitiesInput,
) -> WvmRowCapabilities {
  let send_status_str = match input.sendStatus {
    Some(s) => s
    None => ""
  }
  let is_outbound_pending = input.contextOnly ||
    input.writing ||
    send_status_str == "pending" ||
    send_status_str == "unconfirmed" ||
    send_status_str == "failed"
  let unsent_status : String? = if send_status_str == "unconfirmed" || send_status_str == "failed" {
    Some(send_status_str)
  } else {
    None
  }
  let preview_remote_edit = input.hasRemoteEditDraft &&
    !input.hasLocalSave &&
    !input.liveEditActive &&
    !input.liveEditFocused &&
    !input.hasBlockStreamText &&
    !input.hasPersistedStreamOverlay
  let is_actively_streaming = input.writing || input.streamActive || input.smoothAdvancing
  let can_dismiss_problem = input.isJoined &&
    !input.contextOnly &&
    !input.recalled &&
    !is_outbound_pending &&
    !is_actively_streaming &&
    !input.isHumanReadOnly &&
    input.hasMessageId &&
    input.hasOnDismissProblem &&
    !input.hasSignedOutRequestedBy &&
    (input.isDismissibleProblemMetadata || input.hasAnyProblemNotice)
  let can_co_edit = input.isJoined &&
    !input.inPageMargin &&
    !input.recalled &&
    !is_outbound_pending &&
    !is_actively_streaming &&
    !input.hasCardBody &&
    !input.isHumanReadOnly &&
    !input.hasWorkActivity &&
    !input.isEvent &&
    !input.hasGitHubSlip &&
    !input.hasConnectorInvocation &&
    !input.hasGoalCommand &&
    input.senderKind != "system" &&
    input.senderKind != "app" &&
    input.hasMessageId
  let is_always_live = can_co_edit &&
    !input.contextOnly &&
    !input.hasParsedReductionRequest &&
    !input.hasResolvedBlockFold &&
    !input.isVoiceBlock &&
    input.displayBody.length() <= input.plainTextMaxLength &&
    !(input.startsWithComments && input.hasOpenReductionAnchors) &&
    !input.hasInstanceMentionInMultiPara &&
    !input.hasContinuationInvocations &&
    !input.isDirectHttpsMediaLink &&
    !wvm_contains_str(input.displayBody, "channel:") &&
    !wvm_contains_str(input.displayBody, "page:") &&
    !input.hasQuotedAttachmentImage &&
    !input.carriesNorn
  let edit_requested = !preview_remote_edit &&
    (is_always_live || input.liveEditActive || input.liveEditFocused) &&
    input.isJoined &&
    !input.inPageMargin &&
    !input.recalled &&
    !input.hasCardBody &&
    !input.isEvent &&
    input.hasMessageId
  let can_recall = !input.isHumanReadOnly &&
    !input.recalled &&
    !is_outbound_pending &&
    !is_actively_streaming &&
    input.hasMessageId &&
    (input.own || can_co_edit)
  let can_toggle_fold = can_co_edit &&
    !input.hasCardBody &&
    !input.hasParsedReductionRequest &&
    !input.recalled &&
    input.hasMessageId
  {
    isOutboundPending: is_outbound_pending,
    unsentStatus: unsent_status,
    previewRemoteEdit: preview_remote_edit,
    isActivelyStreaming: is_actively_streaming,
    canDismissProblemNotice: can_dismiss_problem,
    canCoEditBlock: can_co_edit,
    isAlwaysLiveSurface: is_always_live,
    editRequested: edit_requested,
    canEditMessage: can_co_edit,
    canRecallMessage: can_recall,
    canToggleDefaultBlockFold: can_toggle_fold,
  }
}

///|
pub(all) struct WvmLiveEditCommitInput {
  body : String
  rawText : String?
  baseBody : String?
  committedDisplayBody : String
  originalMessageBody : String
  reason : String?
  keepOpen : Bool
  hasFlushId : Bool
  hasEditAttachments : Bool
  hasExistingAttachments : Bool
  hasRecoveryOpIds : Bool
  isAlwaysLiveSurface : Bool
  hasTargetChannelId : Bool
  hasMessageId : Bool
}

///|
pub(all) struct WvmLiveEditCommitPlan {
  action : String
  clearsCaption : Bool
  effectiveBody : String
  flushBody : String
  flushBaseBody : String
  shouldCloseEditor : Bool
}

///|
#export_name("wvmPlanLiveEditCommit")
pub fn wvm_plan_live_edit_commit(
  input : WvmLiveEditCommitInput,
) -> WvmLiveEditCommitPlan {
  let trimmed = wvm_trim(input.body)
  let raw_is_empty = match input.rawText {
    Some(r) => wvm_trim(r).length() == 0
    None => false
  }
  let base_non_empty = match input.baseBody {
    Some(b) => wvm_trim(b).length() > 0
    None => false
  }
  let clears_caption = trimmed.length() == 0 &&
    !input.hasEditAttachments &&
    raw_is_empty &&
    input.hasExistingAttachments &&
    base_non_empty
  let effective_body = if trimmed.length() > 0 {
    trimmed
  } else if input.hasEditAttachments {
    input.originalMessageBody
  } else {
    ""
  }
  let reason_str = match input.reason {
    Some(r) => r
    None => ""
  }
  let should_close = !input.isAlwaysLiveSurface &&
    reason_str != "pause" &&
    reason_str != "keepup" &&
    reason_str != "navigate" &&
    !input.keepOpen
  let flush_base = match input.baseBody {
    Some(b) => b
    None => input.committedDisplayBody
  }
  let action = if input.hasFlushId {
    if input.hasTargetChannelId &&
      input.hasMessageId &&
      (trimmed.length() > 0 || clears_caption) {
      "record_flush"
    } else {
      "noop"
    }
  } else if (trimmed.length() > 0 || input.hasEditAttachments || clears_caption) &&
    (
      trimmed != input.committedDisplayBody ||
      reason_str == "shortcut" ||
      input.hasEditAttachments ||
      input.hasRecoveryOpIds
    ) {
    "submit_http_edit"
  } else {
    "noop"
  }
  {
    action,
    clearsCaption: clears_caption,
    effectiveBody: effective_body,
    flushBody: trimmed,
    flushBaseBody: flush_base,
    shouldCloseEditor: should_close,
  }
}

///|
pub(all) struct WvmLocalSaveFailureModel {
  messageText : String
  showConflictDetails : Bool
  conflictSummary : String
  showRetryButton : Bool
  retryLabel : String
  discardLabel : String
}

///|
#export_name("wvmBuildLocalSaveFailureModel")
pub fn wvm_build_local_save_failure_model(
  local_failure : String?,
  has_conflicting_body : Bool,
  recalled : Bool,
) -> WvmLocalSaveFailureModel {
  let failure = match local_failure {
    Some(f) => f
    None => ""
  }
  let message_text = if failure == "unconfirmed" {
    "Save unconfirmed. Your draft is still here."
  } else if failure == "denied" {
    "Not saved. Check access to this message."
  } else if failure == "merge" {
    "Original kept. Merge not confirmed."
  } else if failure == "files" {
    "Text recovered. Attach your files again before saving."
  } else if failure == "invalid" {
    "Not saved. Review your changes."
  } else if has_conflicting_body {
    "Another edit needs review."
  } else if recalled {
    "Removal not confirmed"
  } else {
    "Edit not saved"
  }
  let conflict_summary = if failure == "unconfirmed" {
    "Compare with last known saved text"
  } else {
    "Compare with saved text"
  }
  let show_retry = failure == "temporary" || failure == "conflict"
  let retry_label = if has_conflicting_body && !recalled {
    "Save my version"
  } else {
    "Retry"
  }
  let discard_label = if recalled { "Undo removal" } else { "Discard edit" }
  {
    messageText: message_text,
    showConflictDetails: has_conflicting_body,
    conflictSummary: conflict_summary,
    showRetryButton: show_retry,
    retryLabel: retry_label,
    discardLabel: discard_label,
  }
}

///|
pub(all) struct WvmRowContextMenuPoint {
  x : Double
  y : Double
}

///|
#export_name("wvmResolveRowContextMenuPoint")
pub fn wvm_resolve_row_context_menu_point(
  client_x : Double,
  client_y : Double,
  rect_left : Double,
  rect_top : Double,
) -> WvmRowContextMenuPoint {
  if client_x == 0.0 && client_y == 0.0 {
    { x: rect_left + 20.0, y: rect_top + 8.0 }
  } else {
    { x: client_x, y: client_y }
  }
}

///|
#export_name("wvmResolveFastContextMenuReturnFocus")
pub fn wvm_resolve_fast_context_menu_return_focus(
  on_gutter : Bool,
  on_resting_block : Bool,
  has_active_element : Bool,
  active_is_body : Bool,
  active_inside_row : Bool,
) -> String {
  if on_gutter {
    "author_gutter"
  } else if on_resting_block || !has_active_element || active_is_body || active_inside_row {
    "resting_block"
  } else {
    "external"
  }
}

///|
#export_name("wvmFastContextMenuExcludedSelector")
pub fn wvm_fast_context_menu_excluded_selector(has_card_body : Bool) -> String {
  if has_card_body {
    "a, button, input, textarea, select"
  } else {
    "a, button, img, video, audio, input, textarea, select, [data-testid='connector-calls-fold'], [data-live-block-editor='insert']"
  }
}

///|
pub(all) struct WvmAttachmentTileModel {
  isWideSpan : Bool
  primaryAction : String
  buttonTitle : String
  subtitleKind : String
  showImageHoverActions : Bool
  audioProgressLabel : String
  videoProgressLabel : String
}

///|
#export_name("wvmBuildAttachmentTileModel")
pub fn wvm_build_attachment_tile_model(
  kind : String,
  name : String,
  mime_type : String?,
  has_source : Bool,
  has_upload : Bool,
  has_media_progress : Bool,
) -> WvmAttachmentTileModel {
  let is_wide = kind == "video" || kind == "markdown" || kind == "file"
  let is_md = kind == "markdown"
  let action_verb = if is_md { "Open" } else { "Download" }
  let subtitle = if is_md {
    "Markdown"
  } else {
    match mime_type {
      Some(m) if m.length() > 0 => m
      _ => "File"
    }
  }
  {
    isWideSpan: is_wide,
    primaryAction: if is_md { "open" } else { "download" },
    buttonTitle: action_verb + " " + name,
    subtitleKind: subtitle,
    showImageHoverActions: has_source && !has_upload && kind == "image",
    audioProgressLabel: if has_media_progress { "Downloading audio" } else { "Loading audio" },
    videoProgressLabel: if has_media_progress { "Downloading video" } else { "Loading video" },
  }
}

///|
#export_name("wvmResolveAuthorClickAction")
pub fn wvm_resolve_author_click_action(
  writing : Bool,
  sender_kind : String,
  reserved_system_agent : Bool,
  has_human_sender_user_id : Bool,
) -> String {
  if writing {
    "toggle_live_identity"
  } else if sender_kind == "agent" && !reserved_system_agent {
    "open_agent_trace"
  } else if has_human_sender_user_id {
    "open_human_profile"
  } else {
    "none"
  }
}

///|
#export_name("wvmStripUserPrefix")
pub fn wvm_strip_user_prefix(identity_id : String) -> String {
  if wvm_starts_with(identity_id, "user:") {
    identity_id.unsafe_substring(start=5, end=identity_id.length())
  } else {
    identity_id
  }
}

///|
#export_name("wvmShouldShowRowProvenanceBadge")
pub fn wvm_should_show_row_provenance_badge(
  base_show : Bool,
  has_onboarding : Bool,
  has_connector_receipt : Bool,
  has_norn_request : Bool,
  has_signed_out : Bool,
  has_offline : Bool,
  has_launch_rejection : Bool,
  has_turn_failure : Bool,
  has_quota_retry : Bool,
) -> Bool {
  base_show &&
  !has_onboarding &&
  !has_connector_receipt &&
  !has_norn_request &&
  !has_signed_out &&
  !has_offline &&
  !has_launch_rejection &&
  !has_turn_failure &&
  !has_quota_retry
}

///|
pub(all) struct WvmRemoveDeclarationPlan {
  action : String
  nextBody : String
}

///|
#export_name("wvmPlanRemoveDeclaration")
pub fn wvm_plan_remove_declaration(
  current_body : String,
  after_removal : String,
  has_attachments : Bool,
  can_recall : Bool,
) -> WvmRemoveDeclarationPlan {
  if after_removal == current_body {
    return { action: "noop", nextBody: "" }
  }
  let trimmed = wvm_trim(after_removal)
  if trimmed.length() == 0 && !has_attachments {
    if can_recall {
      return { action: "recall", nextBody: "" }
    }
    return { action: "noop", nextBody: "" }
  }
  {
    action: "edit",
    nextBody: if trimmed.length() > 0 { trimmed } else { after_removal },
  }
}

///|
#export_name("wvmIsPositiveAttachmentIndex")
pub fn wvm_is_positive_attachment_index(ref_id : String) -> Bool {
  wvm_is_positive_int_str(ref_id)
}

///|
#export_name("wvmSelectRichMessageBody")
pub fn wvm_select_rich_message_body(
  has_card_body : Bool,
  reduction_content : String?,
  block_fold_display_body : String?,
  display_body : String,
) -> String {
  if has_card_body {
    return ""
  }
  match reduction_content {
    Some(c) => c
    None =>
      match block_fold_display_body {
        Some(f) => f
        None => display_body
      }
  }
}

///|
pub(all) struct WvmRebornButtonModel {
  ariaLabel : String
  label : String
}

///|
#export_name("wvmBuildRebornButtonModel")
pub fn wvm_build_reborn_button_model(
  author : String,
  armed : Bool,
) -> WvmRebornButtonModel {
  if armed {
    { ariaLabel: "Confirm reborn " + author, label: "Confirm" }
  } else {
    { ariaLabel: "Reborn " + author, label: "Reborn" }
  }
}

///|
#export_name("wvmIsFastRestingEditKey")
pub fn wvm_is_fast_resting_edit_key(key : String) -> Bool {
  key == "Enter" || key == "Backspace" || key == "Delete"
}

///|
#export_name("wvmFullRowHighlightVariant")
pub fn wvm_full_row_highlight_variant(
  is_jump_highlighted : Bool,
  has_card_body : Bool,
  has_context_menu : Bool,
  is_write_target : Bool,
) -> String {
  if is_jump_highlighted && has_card_body {
    "jump_card"
  } else if !is_jump_highlighted && has_context_menu {
    "context_menu"
  } else if !is_jump_highlighted && is_write_target {
    "write_target"
  } else {
    "none"
  }
}

///|
#export_name("wvmCanOpenFullRowContextMenu")
pub fn wvm_can_open_full_row_context_menu(
  has_hover : Bool,
  recalled : Bool,
  is_outbound_pending : Bool,
  live_edit_active : Bool,
  has_open_context_menu : Bool,
  is_excluded_target : Bool,
  has_non_collapsed_selection : Bool,
) -> Bool {
  has_hover &&
  !recalled &&
  !is_outbound_pending &&
  !live_edit_active &&
  !has_open_context_menu &&
  !is_excluded_target &&
  !has_non_collapsed_selection
}

///|
#export_name("wvmCanStartProseInteraction")
pub fn wvm_can_start_prose_interaction(
  can_co_edit : Bool,
  editing : Bool,
  is_voice_block : Bool,
  has_message_id : Bool,
  button : Int,
) -> Bool {
  can_co_edit && !editing && !is_voice_block && has_message_id && button == 0
}

///|
#export_name("wvmShouldCheckEventCard")
pub fn wvm_should_check_event_card(
  sender_kind : String,
  is_system_fact : Bool,
  private_event_owner : Bool,
  has_github_slip : Bool,
  has_github_fact : Bool,
  has_work_activity : Bool,
) -> Bool {
  sender_kind == "app" &&
  !is_system_fact &&
  !private_event_owner &&
  !has_github_slip &&
  !has_github_fact &&
  !has_work_activity
}

///|
#export_name("wvmCanSwipeCommentRow")
pub fn wvm_can_swipe_comment_row(
  has_quick_comment : Bool,
  editing : Bool,
  recalled : Bool,
  has_card_body : Bool,
  has_parsed_reduction : Bool,
  has_block_fold : Bool,
  is_block_fold_open : Bool,
  has_message_id : Bool,
) -> Bool {
  has_quick_comment &&
  !editing &&
  !recalled &&
  !has_card_body &&
  !has_parsed_reduction &&
  (!has_block_fold || is_block_fold_open) &&
  has_message_id
}

///|
#export_name("wvmShouldShowBrowserPageFooter")
pub fn wvm_should_show_browser_page_footer(
  recalled : Bool,
  has_browser_page : Bool,
  folds_discussion_head : Bool,
  has_attributed_quote : Bool,
) -> Bool {
  !recalled && has_browser_page && (folds_discussion_head || !has_attributed_quote)
}

///|
#export_name("wvmIsCoEditTraceEnabled")
pub fn wvm_is_co_edit_trace_enabled(
  recalled : Bool,
  editing : Bool,
  is_always_live_surface : Bool,
  has_card_body : Bool,
  writing : Bool,
  has_editor_color : Bool,
  is_pending_human_co_edit : Bool,
) -> Bool {
  !recalled &&
  (!editing || is_always_live_surface) &&
  !has_card_body &&
  !writing &&
  has_editor_color &&
  is_pending_human_co_edit
}

///|
#export_name("wvmShouldShowFullAuthorGutter")
pub fn wvm_should_show_full_author_gutter(
  compact_layout : Bool,
  folds_discussion_head : Bool,
  hide_author_gutter : Bool,
  recalled : Bool,
  has_work_activity : Bool,
  is_event : Bool,
  has_author : Bool,
) -> Bool {
  !compact_layout &&
  !folds_discussion_head &&
  !hide_author_gutter &&
  !recalled &&
  !has_work_activity &&
  !is_event &&
  has_author
}

