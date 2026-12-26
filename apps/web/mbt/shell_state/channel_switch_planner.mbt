///| Channel switch intent timing, frame-0 fast-switch eligibility, provisional channel
///| lifecycle, channel deletion / space revocation purges, and channel navigation planners.

///|
pub(all) struct MbtSwitchIntentInput {
  channelId : String
  hasPerf : Bool
  currentSelectedId : String?
  rowPress : Bool
  nowMs : Double
  hasExistingTiming : Bool
  existingChannelId : String
  existingStartedAtMs : Double
  cachedStale : Bool
  cachedMessageCount : Int
  underfilled : Bool
  hasUserId : Bool
  hasOpeningContext : Bool
  hasToken : Bool
  isWarming : Bool
  hasPriorPreload : Bool
  hasLocalChanges : Bool
  hasSettledPreload : Bool
  hasRevisionFloor : Bool
  revisionFloor : Double
  hasSettledRevision : Bool
  settledRevision : Double
  documentHidden : Bool
}

///|
pub(all) struct MbtSwitchIntentPlan {
  shouldAct : Bool
  holdPersist : Bool
  triggerPreload : Bool
  adoptSettledPreload : Bool
  /// "hit" | "preload" | "miss"
  cache : String
  recordTiming : Bool
  checkpointClosed : Bool
  hasMessagesMsZero : Bool
}

///|
pub fn ss_plan_channel_switch_intent(
  input : MbtSwitchIntentInput,
) -> MbtSwitchIntentPlan {
  let noAct : MbtSwitchIntentPlan = {
    shouldAct: false,
    holdPersist: false,
    triggerPreload: false,
    adoptSettledPreload: false,
    cache: "miss",
    recordTiming: false,
    checkpointClosed: false,
    hasMessagesMsZero: false,
  }
  if input.channelId.length() == 0 || !input.hasPerf {
    return noAct
  }
  let hasCurrent = match input.currentSelectedId {
    Some(id) => id.length() > 0
    None => false
  }
  let sameAsCurrent = match input.currentSelectedId {
    Some(id) => id == input.channelId
    None => false
  }
  if (!hasCurrent && !input.rowPress) || sameAsCurrent {
    return noAct
  }
  if input.hasExistingTiming &&
    input.existingChannelId == input.channelId &&
    !input.rowPress &&
    input.nowMs - input.existingStartedAtMs < 500.0 {
    return noAct
  }
  let cachedWindowReady = !input.cachedStale &&
    input.cachedMessageCount > 0 &&
    !input.underfilled &&
    input.hasUserId &&
    input.hasOpeningContext
  // A switch claims a sidebar warmup synchronously via preloadChannelHistory.
  // The input describes the instant before that claim, so hasPriorPreload can
  // still be false. Only a previously settled claim can be adopted below.
  let triggerPreload = !cachedWindowReady &&
    input.hasToken &&
    input.hasUserId &&
    input.isWarming
  let hasPriorPreload = !cachedWindowReady &&
    input.hasToken &&
    input.hasPriorPreload
  let floorOk = !input.hasRevisionFloor ||
    (input.hasSettledRevision && input.settledRevision >= input.revisionFloor)
  let adoptSettledPreload = hasPriorPreload &&
    !input.hasLocalChanges &&
    input.hasSettledPreload &&
    floorOk
  let messagesAlreadyPresent = !input.cachedStale && input.cachedMessageCount > 0
  let cache = if cachedWindowReady {
    "hit"
  } else if hasPriorPreload || triggerPreload {
    "preload"
  } else {
    "miss"
  }
  let hasMessagesMsZero = cache == "hit" ||
    adoptSettledPreload ||
    messagesAlreadyPresent
  {
    shouldAct: true,
    holdPersist: true,
    triggerPreload,
    adoptSettledPreload,
    cache,
    recordTiming: !input.documentHidden,
    checkpointClosed: input.documentHidden,
    hasMessagesMsZero,
  }
}

///|
pub(all) struct MbtSwitchCheckpointInput {
  hasActive : Bool
  activeChannelId : String
  selectedChannelId : String?
  checkpointClosed : Bool
  view : String
  hasToken : Bool
  hasUserId : Bool
  documentHidden : Bool
  nowMs : Double
  startedAtMs : Double
  switchWaitMs : Double
}

///|
pub(all) struct MbtSwitchCheckpointPlan {
  /// "skip" | "close_immediately" | "arm_timer"
  action : String
  waitMs : Int
}

///|
pub fn ss_plan_switch_checkpoint_arm(
  input : MbtSwitchCheckpointInput,
) -> MbtSwitchCheckpointPlan {
  let matchesSelected = match input.selectedChannelId {
    Some(id) => id == input.activeChannelId
    None => false
  }
  if !input.hasActive ||
    !matchesSelected ||
    input.checkpointClosed ||
    input.view != "messages" ||
    !input.hasToken ||
    !input.hasUserId {
    return { action: "skip", waitMs: 0 }
  }
  if input.documentHidden {
    return { action: "close_immediately", waitMs: 0 }
  }
  let remaining = input.switchWaitMs - (input.nowMs - input.startedAtMs)
  let clamped = if remaining > 0.0 { remaining } else { 0.0 }
  { action: "arm_timer", waitMs: clamped.ceil().to_int() }
}

///|
pub(all) struct MbtSwitchStalledStageInput {
  hasMessagesMs : Bool
  hasOpeningContext : Bool
  nowMs : Double
  startedAtMs : Double
}

///|
pub(all) struct MbtSwitchStalledStageResult {
  /// "messages" | "context" | "frame"
  stage : String
  waitingMs : Int
}

///|
pub fn ss_plan_switch_stalled_stage(
  input : MbtSwitchStalledStageInput,
) -> MbtSwitchStalledStageResult {
  let stage = if !input.hasMessagesMs {
    "messages"
  } else if input.hasOpeningContext {
    "frame"
  } else {
    "context"
  }
  let elapsed = input.nowMs - input.startedAtMs
  let clamped = if elapsed > 0.0 { elapsed } else { 0.0 }
  { stage, waitingMs: clamped.round().to_int() }
}

///|
pub(all) struct MbtSwitchCompleteInput {
  hasActive : Bool
  activeChannelId : String
  targetChannelId : String
  hasPerf : Bool
  documentHidden : Bool
  view : String
  nowMs : Double
  startedAtMs : Double
}

///|
pub(all) struct MbtSwitchCompletePlan {
  shouldClear : Bool
  shouldReport : Bool
  visibleMs : Double
}

///|
pub fn ss_plan_channel_switch_complete(
  input : MbtSwitchCompleteInput,
) -> MbtSwitchCompletePlan {
  if !input.hasActive || input.activeChannelId != input.targetChannelId {
    return { shouldClear: false, shouldReport: false, visibleMs: 0.0 }
  }
  if !input.hasPerf || input.documentHidden || input.view != "messages" {
    return { shouldClear: true, shouldReport: false, visibleMs: 0.0 }
  }
  let elapsed = input.nowMs - input.startedAtMs
  let visibleMs = if elapsed > 0.0 { elapsed } else { 0.0 }
  { shouldClear: true, shouldReport: true, visibleMs }
}

///|
pub(all) struct MbtSwitchApproxCountInput {
  hasCatalogMessageCount : Bool
  catalogMessageCount : Double
  hasCatalogHead : Bool
  catalogHead : Double
  hasHeldHead : Bool
  heldHead : Double
  hasHeldWindow : Bool
  heldMessageCount : Double
}

///|
pub fn ss_compute_switch_approx_count(input : MbtSwitchApproxCountInput) -> Double {
  let a = if input.hasCatalogMessageCount {
    input.catalogMessageCount
  } else {
    -1.0
  }
  let b = if input.hasCatalogHead { input.catalogHead } else { -1.0 }
  let c = if input.hasHeldHead { input.heldHead } else { -1.0 }
  let d = if input.hasHeldWindow { input.heldMessageCount } else { -1.0 }
  max_double4(a, b, c, d)
}

///|
pub(all) struct MbtOpeningFrameStateInput {
  hasSelectedChannelId : Bool
  selectedChannelId : String
  hasAuthoritativeChannel : Bool
  hasProvisionalChannel : Bool
  hasMobileFixture : Bool
  hasUserId : Bool
  enteredChannelId : String?
  cachedWindowStale : Bool
  awaitingBundle : Bool
  heldMessageCount : Int
  heldIsProvisional : Bool
  hasLocalChanges : Bool
  hasOpeningContext : Bool
}

///|
pub(all) struct MbtOpeningFrameState {
  selectedChannelProvisional : Bool
  selectedChannelKnown : Bool
  enteringStaleCachedChannel : Bool
  historyRenderAuthorized : Bool
  awaitingOpeningMemory : Bool
}

///|
pub fn ss_derive_opening_frame_state(
  input : MbtOpeningFrameStateInput,
) -> MbtOpeningFrameState {
  let selectedChannelProvisional = input.hasProvisionalChannel
  let selectedChannelKnown = input.hasAuthoritativeChannel
  let enteredSame = match input.enteredChannelId {
    Some(id) => id == input.selectedChannelId
    None => false
  }
  let enteringStaleCachedChannel = input.hasSelectedChannelId &&
    !selectedChannelProvisional &&
    !enteredSame &&
    input.cachedWindowStale
  let historyRenderAuthorized = input.hasMobileFixture ||
    (input.hasUserId && input.hasSelectedChannelId && !enteringStaleCachedChannel)
  let awaitingOpeningMemory = input.awaitingBundle &&
    input.hasUserId &&
    input.hasAuthoritativeChannel &&
    !input.heldIsProvisional &&
    !input.hasLocalChanges &&
    !input.hasOpeningContext
  let _ = input.heldMessageCount
  {
    selectedChannelProvisional,
    selectedChannelKnown,
    enteringStaleCachedChannel,
    historyRenderAuthorized,
    awaitingOpeningMemory,
  }
}

///|
pub(all) struct MbtPointerRowIntentInput {
  /// "over" | "down"
  eventKind : String
  channelId : String
  pointerType : String
  button : Int
  metaKey : Bool
  ctrlKey : Bool
  shiftKey : Bool
  altKey : Bool
  isRowAction : Bool
  switchTimingIsHitForChannel : Bool
}

///|
pub(all) struct MbtPointerRowIntentPlan {
  clearDwell : Bool
  scheduleDwellPreload : Bool
  noteSwitchIntent : Bool
  preloadImmediately : Bool
}

///|
pub fn ss_plan_pointer_row_intent(
  input : MbtPointerRowIntentInput,
) -> MbtPointerRowIntentPlan {
  if input.eventKind == "over" {
    let schedule = input.channelId.length() > 0 && input.pointerType == "mouse"
    return {
      clearDwell: true,
      scheduleDwellPreload: schedule,
      noteSwitchIntent: false,
      preloadImmediately: false,
    }
  }
  if input.channelId.length() == 0 || input.isRowAction {
    return {
      clearDwell: false,
      scheduleDwellPreload: false,
      noteSwitchIntent: false,
      preloadImmediately: false,
    }
  }
  let primaryUnmodified = input.button == 0 &&
    !input.metaKey &&
    !input.ctrlKey &&
    !input.shiftKey &&
    !input.altKey
  let skipPreloadOnHit = primaryUnmodified && input.switchTimingIsHitForChannel
  {
    clearDwell: false,
    scheduleDwellPreload: false,
    noteSwitchIntent: primaryUnmodified,
    preloadImmediately: !skipPreloadOnHit,
  }
}

///|
pub(all) struct MbtFastSwitchEligibilityInput {
  channelInState : Bool
  isMobileViewport : Bool
  hasMobileFixture : Bool
  isExtensionCompanion : Bool
  currentView : String
  composingConversation : Bool
  hasSelectedPageId : Bool
  channelSpaceId : String
  currentSpaceId : String?
  nextRouteSpaceIdMatchesChannel : Bool
  hasDocumentTarget : Bool
  includeUrlHash : Bool
  /// "none" | "block" | "heading" | "section"
  documentTargetKind : String
  hasNextHash : Bool
  hasExistingTargetDraft : Bool
  targetIsThread : Bool
  currentIsThread : Bool
  hasLocalChanges : Bool
}

///|
pub fn ss_can_stage_fast_frame0_switch(
  input : MbtFastSwitchEligibilityInput,
) -> Bool {
  let sameSpace = match input.currentSpaceId {
    Some(sid) => sid == input.channelSpaceId
    None => false
  }
  let isCleanPreviewBlockTarget = !input.hasDocumentTarget ||
    (!input.includeUrlHash && input.documentTargetKind == "block")
  input.channelInState &&
  !input.isMobileViewport &&
  !input.hasMobileFixture &&
  !input.isExtensionCompanion &&
  input.currentView == "messages" &&
  !input.composingConversation &&
  !input.hasSelectedPageId &&
  sameSpace &&
  input.nextRouteSpaceIdMatchesChannel &&
  isCleanPreviewBlockTarget &&
  !input.hasNextHash &&
  !input.hasExistingTargetDraft &&
  !input.targetIsThread &&
  !input.currentIsThread &&
  !input.hasLocalChanges
}

///|
pub(all) struct MbtFastSwitchTargetMatchInput {
  hasDocumentTarget : Bool
  documentTargetKind : String
  documentTargetBlockId : String
  hasTailMessageId : Bool
  tailMessageId : String
  hasEffectiveTargetId : Bool
  effectiveTargetId : String
}

///|
pub fn ss_fast_switch_target_matches_tail(
  input : MbtFastSwitchTargetMatchInput,
) -> Bool {
  if !input.hasTailMessageId {
    return false
  }
  let docOk = !input.hasDocumentTarget ||
    (
      input.documentTargetKind == "block" &&
      input.documentTargetBlockId == input.tailMessageId
    )
  let effOk = !input.hasEffectiveTargetId ||
    input.effectiveTargetId == input.tailMessageId
  docOk && effOk
}

///|
pub(all) struct MbtChannelNavigationPlanInput {
  channelId : String
  channelSpaceId : String
  currentSelectedChannelId : String?
  composingConversation : Bool
  /// "none" | "block" | "heading" | "section"
  resolvedAddressKind : String
  resolvedBlockId : String
  includeUrlHash : Bool
  hasSequence : Bool
  sequence : Double
  hasChannelHead : Bool
  channelHead : Double
  lastMessageId : String?
  hasImmediateHistory : Bool
  nextRouteSpaceId : String?
  fastSwitchSnapshotChannelId : String?
  canStageFastFrame0 : Bool
}

///|
pub(all) struct MbtChannelNavigationPlan {
  changingChannel : Bool
  clearComposing : Bool
  pendingExplicitSpaceId : String?
  loadingHistory : Bool
  stalePreviewTarget : Bool
  /// "queue_heading" | "queue_block_explicit" | "queue_block_preview" | "clear_for_section" | "cancel"
  jumpAction : String
  /// "stage_fast_frame0" | "mobile_forward" | "flush_fast_switch" | "direct_commit"
  switchMode : String
}

///|
pub fn ss_plan_channel_navigation(
  input : MbtChannelNavigationPlanInput,
) -> MbtChannelNavigationPlan {
  let changingChannel = match input.currentSelectedChannelId {
    Some(id) => id != input.channelId
    None => true
  }
  let routeMatchesSpace = match input.nextRouteSpaceId {
    Some(sid) => sid == input.channelSpaceId
    None => false
  }
  let pendingExplicitSpaceId = if routeMatchesSpace {
    None
  } else {
    Some(input.channelSpaceId)
  }
  let lastMsgMatches = match input.lastMessageId {
    Some(mid) => mid == input.resolvedBlockId
    None => false
  }
  let stalePreviewTarget = input.resolvedAddressKind == "block" &&
    !input.includeUrlHash &&
    !lastMsgMatches &&
    input.hasSequence &&
    input.hasChannelHead &&
    input.sequence < input.channelHead

  let jumpAction = if input.resolvedAddressKind == "heading" {
    "queue_heading"
  } else if input.resolvedAddressKind == "block" {
    if stalePreviewTarget {
      "cancel"
    } else if input.includeUrlHash {
      "queue_block_explicit"
    } else {
      "queue_block_preview"
    }
  } else if input.resolvedAddressKind == "section" {
    "clear_for_section"
  } else {
    "cancel"
  }

  let switchMode = if changingChannel {
    if input.canStageFastFrame0 {
      "stage_fast_frame0"
    } else {
      "mobile_forward"
    }
  } else {
    let matchesStaged = match input.fastSwitchSnapshotChannelId {
      Some(id) => id == input.channelId
      None => false
    }
    if matchesStaged {
      "flush_fast_switch"
    } else {
      "direct_commit"
    }
  }

  {
    changingChannel,
    clearComposing: input.composingConversation,
    pendingExplicitSpaceId,
    loadingHistory: !input.hasImmediateHistory,
    stalePreviewTarget,
    jumpAction,
    switchMode,
  }
}

///|
pub(all) struct MbtStaleProvisionalCatalogRow {
  channelId : String
  spaceId : String
  inRealtime : Bool
}

///|
pub fn ss_find_stale_provisional_channels(
  spaceId : String,
  cachedRows : FixedArray[MbtStaleProvisionalCatalogRow],
  authoritativeChannelIds : FixedArray[String],
) -> FixedArray[String] {
  if spaceId.length() == 0 {
    return []
  }
  let stale : Array[String] = []
  for i = 0; i < cachedRows.length(); i = i + 1 {
    let row = cachedRows[i]
    if row.spaceId == spaceId &&
      !row.inRealtime &&
      !array_contains_str(authoritativeChannelIds, row.channelId) {
      stale.push(row.channelId)
    }
  }
  to_fixed_str_array(stale)
}

///|
pub(all) struct MbtForgetDeletedChannelInput {
  channelId : String
  selectedChannelId : String?
  isExtensionCompanion : Bool
  routeNamedChannelId : String?
  spaceAppPath : String?
}

///|
pub(all) struct MbtForgetDeletedChannelPlan {
  clearSelection : Bool
  announceEmbedClear : Bool
  redirectRoute : Bool
  redirectPath : String
}

///|
pub fn ss_plan_forget_deleted_channel(
  input : MbtForgetDeletedChannelInput,
) -> MbtForgetDeletedChannelPlan {
  let clearSelection = match input.selectedChannelId {
    Some(id) => id == input.channelId
    None => false
  }
  let routeMatches = match input.routeNamedChannelId {
    Some(id) => id == input.channelId
    None => false
  }
  let redirectPath = if routeMatches {
    match input.spaceAppPath {
      Some(p) => if p.length() > 0 { p + "/channels" } else { "/app" }
      None => "/app"
    }
  } else {
    ""
  }
  {
    clearSelection,
    announceEmbedClear: clearSelection && input.isExtensionCompanion,
    redirectRoute: routeMatches,
    redirectPath,
  }
}

///|
pub(all) struct MbtPurgeRevokedSpaceInput {
  spaceId : String
  channelIdsInSpace : FixedArray[String]
  cachedChannelIdsInSpace : FixedArray[String]
  selectedChannelId : String?
  isExtensionCompanion : Bool
  hasUserId : Bool
  hasActiveTailStore : Bool
  broadcast : Bool
}

///|
pub(all) struct MbtPurgeRevokedSpacePlan {
  shouldPurge : Bool
  affectedChannelIds : FixedArray[String]
  clearSelection : Bool
  announceEmbedClear : Bool
  removeUserQueries : Bool
  useTailStoreDelete : Bool
  useDirectSpaceCacheDelete : Bool
  shouldBroadcast : Bool
}

///|
pub fn ss_plan_purge_revoked_space(
  input : MbtPurgeRevokedSpaceInput,
) -> MbtPurgeRevokedSpacePlan {
  if input.spaceId.length() == 0 {
    return {
      shouldPurge: false,
      affectedChannelIds: [],
      clearSelection: false,
      announceEmbedClear: false,
      removeUserQueries: false,
      useTailStoreDelete: false,
      useDirectSpaceCacheDelete: false,
      shouldBroadcast: false,
    }
  }
  let combined : Array[String] = []
  for i = 0; i < input.channelIdsInSpace.length(); i = i + 1 {
    let id = input.channelIdsInSpace[i]
    if !buf_contains_str(combined, id) {
      combined.push(id)
    }
  }
  for i = 0; i < input.cachedChannelIdsInSpace.length(); i = i + 1 {
    let id = input.cachedChannelIdsInSpace[i]
    if !buf_contains_str(combined, id) {
      combined.push(id)
    }
  }
  let affected = to_fixed_str_array(combined)
  let clearSelection = match input.selectedChannelId {
    Some(id) => array_contains_str(affected, id)
    None => false
  }
  {
    shouldPurge: true,
    affectedChannelIds: affected,
    clearSelection,
    announceEmbedClear: clearSelection && input.isExtensionCompanion,
    removeUserQueries: input.hasUserId,
    useTailStoreDelete: input.hasActiveTailStore,
    useDirectSpaceCacheDelete: !input.hasActiveTailStore && input.hasUserId,
    shouldBroadcast: input.broadcast,
  }
}

///|
pub(all) struct MbtRevokeProvisionalChannelInput {
  channelId : String
  selectedChannelId : String?
  inRealtime : Bool
  inChannelsList : Bool
}

///|
pub fn ss_should_clear_selection_on_provisional_revoke(
  input : MbtRevokeProvisionalChannelInput,
) -> Bool {
  if input.channelId.length() == 0 {
    return false
  }
  match input.selectedChannelId {
    Some(id) => id == input.channelId && !input.inRealtime && !input.inChannelsList
    None => false
  }
}

///|
pub(all) struct MbtPrepareFastSwitchInput {
  hasMobileFixture : Bool
  hasUserId : Bool
  hasHeldWindow : Bool
  heldMessageCount : Int
  hasOpeningContext : Bool
  cachedStale : Bool
}

///|
pub fn ss_can_prepare_fast_channel_switch(
  input : MbtPrepareFastSwitchInput,
) -> Bool {
  !input.hasMobileFixture &&
  input.hasUserId &&
  input.hasHeldWindow &&
  input.heldMessageCount > 0 &&
  input.hasOpeningContext &&
  !input.cachedStale
}
