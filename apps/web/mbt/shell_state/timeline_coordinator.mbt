///| Timeline coordination: referenced channels, outgoing message filtering, timeline assembly,
///| thread root context, scroll-position ownership, layout-effect jump/scroll state machine,
///| older-history pagination, and unsent message action resolution.

///|
pub(all) struct MbtMessageLinkSource {
  isAgent : Bool
  originChannelId : String?
  relaySourceChannelId : String?
}

///|
pub(all) struct MbtChannelRefCandidate {
  id : String
  isThread : Bool
  threadRootChannelId : String?
}

///|
#export_name("ssResolveReferencedChannelIndices")
pub fn ss_resolve_referenced_channel_indices(
  targetId : String?,
  messages : FixedArray[MbtMessageLinkSource],
  allChannels : FixedArray[MbtChannelRefCandidate],
) -> FixedArray[Int] {
  let tid = match targetId {
    Some(s) => s
    None => ""
  }
  let linkOriginIds : Array[String] = []
  for i = 0; i < messages.length(); i = i + 1 {
    let m = messages[i]
    if m.isAgent {
      match m.originChannelId {
        Some(oid) =>
          if oid.length() > 0 && oid != tid && !buf_contains_str(linkOriginIds, oid) {
            linkOriginIds.push(oid)
          }
        None => ()
      }
    }
    match m.relaySourceChannelId {
      Some(sid) =>
        if sid.length() > 0 && sid != tid && !buf_contains_str(linkOriginIds, sid) {
          linkOriginIds.push(sid)
        }
      None => ()
    }
  }
  let matched : Array[Int] = []
  for i = 0; i < allChannels.length(); i = i + 1 {
    let c = allChannels[i]
    let isChildThread = tid.length() > 0 &&
      c.isThread &&
      (match c.threadRootChannelId {
        Some(rid) => rid == tid
        None => false
      })
    if isChildThread || buf_contains_str(linkOriginIds, c.id) {
      matched.push(i)
    }
  }
  to_fixed_int_array(matched)
}

///|
pub(all) struct MbtTimelineScrollPosInput {
  timelineActive : Bool
  pinned : Bool
  standsWhereLanded : Bool
  hasPendingChannelScroll : Bool
  nowMs : Double
  bottomStickUntilMs : Double
}

///|
pub(all) struct MbtTimelineScrollPosPlan {
  ignore : Bool
  clearBottomStick : Bool
  runStickCleanup : Bool
  clearPendingChannelScroll : Bool
  updatePinnedAndTop : Bool
}

///|
#export_name("ssPlanTimelineScrollPositionChange")
pub fn ss_plan_timeline_scroll_position_change(
  input : MbtTimelineScrollPosInput,
) -> MbtTimelineScrollPosPlan {
  if !input.timelineActive {
    return {
      ignore: true,
      clearBottomStick: false,
      runStickCleanup: false,
      clearPendingChannelScroll: false,
      updatePinnedAndTop: false,
    }
  }
  if !input.pinned && input.standsWhereLanded {
    return {
      ignore: true,
      clearBottomStick: false,
      runStickCleanup: false,
      clearPendingChannelScroll: false,
      updatePinnedAndTop: false,
    }
  }
  let withinStick = input.hasPendingChannelScroll ||
    input.nowMs <= input.bottomStickUntilMs
  if withinStick {
    if input.pinned {
      return {
        ignore: true,
        clearBottomStick: false,
        runStickCleanup: false,
        clearPendingChannelScroll: false,
        updatePinnedAndTop: false,
      }
    }
    return {
      ignore: false,
      clearBottomStick: true,
      runStickCleanup: true,
      clearPendingChannelScroll: true,
      updatePinnedAndTop: true,
    }
  }
  {
    ignore: false,
    clearBottomStick: false,
    runStickCleanup: !input.pinned,
    clearPendingChannelScroll: false,
    updatePinnedAndTop: true,
  }
}

///|
pub(all) struct MbtHoldBottomInput {
  hasRoot : Bool
  hasEditorAboveReplies : Bool
  underfilledSpacerHeight : Double
  selectedChannelMatches : Bool
  hasHash : Bool
  hasPendingJump : Bool
  hasLiveDocAddress : Bool
  pinnedToBottom : Bool
}

///|
#export_name("ssShouldHoldTimelineBottom")
pub fn ss_should_hold_timeline_bottom(input : MbtHoldBottomInput) -> Bool {
  input.hasRoot &&
  !input.hasEditorAboveReplies &&
  input.underfilledSpacerHeight <= 0.5 &&
  input.selectedChannelMatches &&
  !input.hasHash &&
  !input.hasPendingJump &&
  !input.hasLiveDocAddress &&
  input.pinnedToBottom
}

///|
pub(all) struct MbtTimelineLayoutPreJumpInput {
  hasSelectedChannelId : Bool
  selectedChannelId : String
  pendingChannelScrollChannelId : String?
  hasPendingJumpForChannel : Bool
  pendingJumpMessageId : String
  pendingJumpSource : String
  liveDocAddressKind : String
  hasOpeningEditTarget : Bool
  openingEditMessageId : String
  hasOpeningEditSequence : Bool
  hasOlderMessages : Bool
  openingEditInTimeline : Bool
  loadingWorkspace : Bool
  loadingHistory : Bool
  timelineLength : Int
  hasScrollRoot : Bool
  timelineBelongsToSelected : Bool
  hasLatestTimelineItemId : Bool
  lastTargetChannelId : String?
  lastTargetItemId : String
  latestTimelineItemId : String
  previousTimelineLength : Int
  hasOpeningEditAttr : Bool
  isTailMessage : Bool
  isSupersededPreview : Bool
}

///|
pub(all) struct MbtTimelineLayoutPreJumpPlan {
  /// "return_early" | "queue_preview_edit" | "cancel_preview_and_continue" | "try_land_jump"
  action : String
  channelChanged : Bool
  tailChanged : Bool
  timelineRehydrated : Bool
  updateLastTarget : Bool
}

///|
#export_name("ssPlanTimelineLayoutPreJump")
pub fn ss_plan_timeline_layout_pre_jump(
  input : MbtTimelineLayoutPreJumpInput,
) -> MbtTimelineLayoutPreJumpPlan {
  let noOp : MbtTimelineLayoutPreJumpPlan = {
    action: "return_early",
    channelChanged: false,
    tailChanged: false,
    timelineRehydrated: false,
    updateLastTarget: false,
  }
  if !input.hasSelectedChannelId {
    return noOp
  }
  if !input.hasPendingJumpForChannel && input.liveDocAddressKind == "section" {
    return noOp
  }
  let scrollMatchesSelected = match input.pendingChannelScrollChannelId {
    Some(id) => id == input.selectedChannelId
    None => false
  }
  if scrollMatchesSelected &&
    input.liveDocAddressKind == "none" &&
    input.hasOpeningEditTarget &&
    input.openingEditMessageId.length() > 0 &&
    input.hasOpeningEditSequence &&
    input.hasOlderMessages &&
    (!input.hasPendingJumpForChannel ||
      input.pendingJumpMessageId != input.openingEditMessageId) &&
    !input.openingEditInTimeline {
    return {
      action: "queue_preview_edit",
      channelChanged: false,
      tailChanged: false,
      timelineRehydrated: false,
      updateLastTarget: false,
    }
  }
  if scrollMatchesSelected &&
    (
      input.loadingWorkspace ||
      input.loadingHistory ||
      input.timelineLength == 0 ||
      !input.hasScrollRoot ||
      !input.timelineBelongsToSelected
    ) {
    return noOp
  }
  if !input.hasLatestTimelineItemId {
    return noOp
  }
  let channelChanged = match input.lastTargetChannelId {
    Some(id) => id != input.selectedChannelId
    None => true
  }
  let tailChanged = channelChanged ||
    input.lastTargetItemId != input.latestTimelineItemId
  let timelineRehydrated = input.previousTimelineLength == 0 &&
    input.timelineLength > 0

  if input.hasPendingJumpForChannel &&
    input.pendingJumpSource == "preview" &&
    scrollMatchesSelected &&
    (
      input.hasOpeningEditAttr ||
      input.isTailMessage ||
      input.isSupersededPreview
    ) {
    return {
      action: "cancel_preview_and_continue",
      channelChanged,
      tailChanged,
      timelineRehydrated,
      updateLastTarget: true,
    }
  }
  {
    action: "try_land_jump",
    channelChanged,
    tailChanged,
    timelineRehydrated,
    updateLastTarget: true,
  }
}

///|
pub(all) struct MbtTimelineJumpOutcomeInput {
  /// "opening" | "settling" | "landed" | "not_found"
  jumpOutcome : String
  hasPendingJumpForChannel : Bool
  pendingJumpMatchesCurrent : Bool
  scrollMatchesSelected : Bool
  hasJumpTargetMessageId : Bool
  shouldHighlight : Bool
  isHeadingTarget : Bool
  targetIsLoaded : Bool
  hasEvidenceSequence : Bool
  evidenceSequence : Double
  hasEarliestLoaded : Bool
  earliestLoaded : Double
  pendingJumpSource : String
  /// "none" | "in_flight" | "attempted"
  seekState : String
  hasOlderMessages : Bool
  olderLoading : Bool
  olderLoadFailed : Bool
  loadingHistory : Bool
  loadingWorkspace : Bool
  historyRefreshInFlight : Bool
  timelineLength : Int
}

///|
pub(all) struct MbtTimelineJumpOutcomePlan {
  /// "return_early" | "settle_jump" | "landed" | "seek_sequence" | "load_older" | "abandon_jump" | "fallthrough_scroll"
  action : String
  clearPendingChannelScroll : Bool
  cancelJump : Bool
  armHighlight : Bool
}

///|
#export_name("ssPlanTimelineJumpOutcome")
pub fn ss_plan_timeline_jump_outcome(
  input : MbtTimelineJumpOutcomeInput,
) -> MbtTimelineJumpOutcomePlan {
  if input.jumpOutcome == "opening" {
    return {
      action: "return_early",
      clearPendingChannelScroll: false,
      cancelJump: false,
      armHighlight: false,
    }
  }
  if input.jumpOutcome == "settling" {
    return {
      action: if input.hasPendingJumpForChannel {
        "settle_jump"
      } else {
        "return_early"
      },
      clearPendingChannelScroll: false,
      cancelJump: false,
      armHighlight: false,
    }
  }
  if input.jumpOutcome == "landed" {
    return {
      action: "landed",
      clearPendingChannelScroll: input.scrollMatchesSelected,
      cancelJump: !input.hasPendingJumpForChannel ||
        input.pendingJumpMatchesCurrent,
      armHighlight: input.hasJumpTargetMessageId &&
        input.shouldHighlight &&
        !input.isHeadingTarget,
    }
  }
  if !input.hasPendingJumpForChannel {
    return {
      action: "fallthrough_scroll",
      clearPendingChannelScroll: false,
      cancelJump: false,
      armHighlight: false,
    }
  }
  if !input.targetIsLoaded {
    let canSeekBySequence = input.hasEvidenceSequence &&
      input.evidenceSequence > 0.0 &&
      (
        input.pendingJumpSource == "preview" ||
        !input.hasEarliestLoaded ||
        input.evidenceSequence < input.earliestLoaded
      )
    if canSeekBySequence &&
      input.seekState != "attempted" &&
      input.seekState != "in_flight" {
      return {
        action: "seek_sequence",
        clearPendingChannelScroll: false,
        cancelJump: false,
        armHighlight: false,
      }
    }
    if canSeekBySequence && input.seekState == "in_flight" {
      return {
        action: "return_early",
        clearPendingChannelScroll: false,
        cancelJump: false,
        armHighlight: false,
      }
    }
    if input.hasOlderMessages {
      return {
        action: if !input.olderLoading && !input.olderLoadFailed {
          "load_older"
        } else {
          "return_early"
        },
        clearPendingChannelScroll: false,
        cancelJump: false,
        armHighlight: false,
      }
    }
    if input.loadingHistory ||
      input.loadingWorkspace ||
      input.olderLoading ||
      input.historyRefreshInFlight ||
      input.timelineLength == 0 {
      return {
        action: "return_early",
        clearPendingChannelScroll: false,
        cancelJump: false,
        armHighlight: false,
      }
    }
    return {
      action: "abandon_jump",
      clearPendingChannelScroll: false,
      cancelJump: true,
      armHighlight: false,
    }
  }
  if !input.loadingHistory &&
    !input.loadingWorkspace &&
    !input.olderLoading &&
    !input.historyRefreshInFlight {
    return {
      action: "settle_jump",
      clearPendingChannelScroll: false,
      cancelJump: false,
      armHighlight: false,
    }
  }
  {
    action: "return_early",
    clearPendingChannelScroll: false,
    cancelJump: false,
    armHighlight: false,
  }
}

///|
pub(all) struct MbtTimelineTailScrollInput {
  matchesOpeningFocusOrEditorAbove : Bool
  nowMs : Double
  bottomStickUntilMs : Double
  scrollMatchesSelected : Bool
  tailChanged : Bool
  channelChanged : Bool
  timelineRehydrated : Bool
  pinnedToBottom : Bool
  bottomStickMs : Double
}

///|
pub(all) struct MbtTimelineTailScrollPlan {
  /// "yield_to_editor" | "land_pending_open" | "follow_tail" | "restore_scroll_top" | "noop"
  action : String
  scrollBottomNow : Bool
  nextBottomStickUntilMs : Double
  settleOpening : Bool
}

///|
#export_name("ssPlanTimelineTailScroll")
pub fn ss_plan_timeline_tail_scroll(
  input : MbtTimelineTailScrollInput,
) -> MbtTimelineTailScrollPlan {
  if input.matchesOpeningFocusOrEditorAbove {
    return {
      action: "yield_to_editor",
      scrollBottomNow: false,
      nextBottomStickUntilMs: 0.0,
      settleOpening: false,
    }
  }
  if input.scrollMatchesSelected {
    return {
      action: "land_pending_open",
      scrollBottomNow: true,
      nextBottomStickUntilMs: input.nowMs + input.bottomStickMs,
      settleOpening: true,
    }
  }
  let channelOpenStillOwnsScroll = input.nowMs <= input.bottomStickUntilMs
  if (input.tailChanged || input.timelineRehydrated || channelOpenStillOwnsScroll) &&
    input.pinnedToBottom {
    let liveAppend = input.tailChanged &&
      !input.channelChanged &&
      !input.timelineRehydrated
    return {
      action: "follow_tail",
      scrollBottomNow: !liveAppend,
      nextBottomStickUntilMs: if liveAppend {
        0.0
      } else {
        input.nowMs + input.bottomStickMs
      },
      settleOpening: !liveAppend,
    }
  }
  if input.timelineRehydrated {
    return {
      action: "restore_scroll_top",
      scrollBottomNow: false,
      nextBottomStickUntilMs: input.bottomStickUntilMs,
      settleOpening: false,
    }
  }
  {
    action: "noop",
    scrollBottomNow: false,
    nextBottomStickUntilMs: input.bottomStickUntilMs,
    settleOpening: false,
  }
}

///|
pub(all) struct MbtUnsentActionInput {
  hasLocalSave : Bool
  hasChannelId : Bool
  hasMessageId : Bool
  /// "discard" | "retry"
  action : String
  localStatus : String
  localFailure : String
  hasRecalledAt : Bool
}

///|
pub(all) struct MbtUnsentActionPlan {
  /// "ignore" | "discard_local" | "retry_local_recall" | "retry_local_edit" | "resolve_outgoing"
  route : String
}

///|
#export_name("ssPlanTimelineUnsentAction")
pub fn ss_plan_timeline_unsent_action(
  input : MbtUnsentActionInput,
) -> MbtUnsentActionPlan {
  if input.hasLocalSave && input.hasChannelId && input.hasMessageId {
    if input.localStatus != "failed" ||
      (input.localFailure == "merge" && input.action != "discard") {
      return { route: "ignore" }
    }
    if input.action == "discard" {
      return { route: "discard_local" }
    }
    if input.hasRecalledAt {
      return { route: "retry_local_recall" }
    }
    return { route: "retry_local_edit" }
  }
  { route: "resolve_outgoing" }
}

///|
pub(all) struct MbtThreadRootContextGuardInput {
  hasSelectedChannel : Bool
  selectedIsThread : Bool
  parentChannelId : String?
  rootMessageId : String?
  rootAlreadyInThreadHistory : Bool
}

///|
pub(all) struct MbtThreadRootContextGuardPlan {
  shouldBuild : Bool
  parentChannelId : String
  rootMessageId : String
}

///|
#export_name("ssPlanThreadRootContext")
pub fn ss_plan_thread_root_context(
  input : MbtThreadRootContextGuardInput,
) -> MbtThreadRootContextGuardPlan {
  if !input.hasSelectedChannel || !input.selectedIsThread {
    return { shouldBuild: false, parentChannelId: "", rootMessageId: "" }
  }
  let pid = match input.parentChannelId {
    Some(s) => if s.length() > 0 { s } else { return { shouldBuild: false, parentChannelId: "", rootMessageId: "" } }
    None => return { shouldBuild: false, parentChannelId: "", rootMessageId: "" }
  }
  let rid = match input.rootMessageId {
    Some(s) => if s.length() > 0 { s } else { return { shouldBuild: false, parentChannelId: "", rootMessageId: "" } }
    None => return { shouldBuild: false, parentChannelId: "", rootMessageId: "" }
  }
  if input.rootAlreadyInThreadHistory {
    return { shouldBuild: false, parentChannelId: "", rootMessageId: "" }
  }
  { shouldBuild: true, parentChannelId: pid, rootMessageId: rid }
}

///|
pub(all) struct MbtLocalSaveOverlayInput {
  hasLocal : Bool
  hasFlushId : Bool
  localStatus : String
  localFailure : String
  hasBaseBody : Bool
  rebaseConflict : Bool
  isWriting : Bool
}

///|
pub(all) struct MbtLocalSaveOverlayResult {
  /// "none" | "local" | "writing"
  mode : String
  /// "" | "flushing" | localStatus
  localSave : String
  showConflictingBody : Bool
}

///|
#export_name("ssPlanTimelineRowOverlay")
pub fn ss_plan_timeline_row_overlay(
  input : MbtLocalSaveOverlayInput,
) -> MbtLocalSaveOverlayResult {
  if input.hasLocal {
    let localSave = if input.hasFlushId && input.localStatus == "saving" {
      "flushing"
    } else {
      input.localStatus
    }
    let showConflictingBody = input.localStatus == "failed" &&
      input.hasBaseBody &&
      (
        input.localFailure == "unconfirmed" ||
        input.localFailure == "conflict" ||
        input.rebaseConflict
      )
    return { mode: "local", localSave, showConflictingBody }
  }
  if input.isWriting {
    return { mode: "writing", localSave: "", showConflictingBody: false }
  }
  { mode: "none", localSave: "", showConflictingBody: false }
}

///|
pub(all) struct MbtOlderHistoryLoadGuardInput {
  hasToken : Bool
  hasSelectedChannel : Bool
  historyLength : Int
  hasOlderMessages : Bool
  inFlightSameChannel : Bool
  hasStagedPage : Bool
  scrollingMovesNoRows : Bool
  hasScrollRoot : Bool
  olderLoadFailed : Bool
}

///|
pub(all) struct MbtOlderHistoryLoadPlan {
  /// "skip" | "commit_staged_sync" | "fetch_async"
  action : String
  clearHistoryError : Bool
  setOlderLoading : Bool
}

///|
#export_name("ssPlanOlderHistoryLoad")
pub fn ss_plan_older_history_load(
  input : MbtOlderHistoryLoadGuardInput,
) -> MbtOlderHistoryLoadPlan {
  if !input.hasToken ||
    !input.hasSelectedChannel ||
    input.historyLength == 0 ||
    !input.hasOlderMessages ||
    input.inFlightSameChannel {
    return {
      action: "skip",
      clearHistoryError: false,
      setOlderLoading: false,
    }
  }
  if input.hasStagedPage && (!input.scrollingMovesNoRows || !input.hasScrollRoot) {
    return {
      action: "commit_staged_sync",
      clearHistoryError: false,
      setOlderLoading: false,
    }
  }
  {
    action: "fetch_async",
    clearHistoryError: input.olderLoadFailed,
    setOlderLoading: !input.hasStagedPage,
  }
}

///|
pub(all) struct MbtOlderPageCommitInput {
  hasOpenBundle : Bool
  hasUserId : Bool
  hasOlderCursor : Bool
  hasMore : Bool
  cursorAdvanced : Bool
  hasServerContentRevision : Bool
}

///|
pub(all) struct MbtOlderPageCommitPlan {
  applyOpenBundle : Bool
  noProgress : Bool
  olderBoundaryUnverified : Bool
}

///|
#export_name("ssPlanOlderPageCommit")
pub fn ss_plan_older_page_commit(
  input : MbtOlderPageCommitInput,
) -> MbtOlderPageCommitPlan {
  {
    applyOpenBundle: input.hasOpenBundle && input.hasUserId,
    noProgress: input.hasOlderCursor && input.hasMore && !input.cursorAdvanced,
    olderBoundaryUnverified: !input.hasServerContentRevision,
  }
}

///|
pub(all) struct MbtJumpSeekGuardInput {
  hasToken : Bool
  selectedMatchesChannel : Bool
  hasPendingJump : Bool
  pendingMatchesRequest : Bool
  pendingMatchesChannel : Bool
  pendingMatchesMessage : Bool
  sequence : Double
}

///|
pub(all) struct MbtJumpSeekPlan {
  canSeek : Bool
  beforeSequence : Double
}

///|
#export_name("ssPlanJumpSeek")
pub fn ss_plan_jump_seek(input : MbtJumpSeekGuardInput) -> MbtJumpSeekPlan {
  let canSeek = input.hasToken &&
    input.selectedMatchesChannel &&
    input.hasPendingJump &&
    input.pendingMatchesRequest &&
    input.pendingMatchesChannel &&
    input.pendingMatchesMessage
  { canSeek, beforeSequence: input.sequence + 1.0 }
}
