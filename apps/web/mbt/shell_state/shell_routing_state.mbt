///| Shell startup gate, focus dispatch, workspace loading state machine, route/canonical URL
///| synchronization, app view transitions, history cache visibility, and agent trace reconcile.

///|
pub(all) struct MbtStartupGateInput {
  hasToken : Bool
  userId : String?
  view : String
  routeView : String
  channelKey : String?
  legacyChannelId : String?
  exactRouteHistoryId : String?
  routeChannelId : String?
  resolvedSpaceId : String?
  settledStartupCatalogKey : String?
  hasMobileFixture : Bool
  hasSpacesError : Bool
  spacesAuthorityReady : Bool
  spaceCount : Int
  hasHistoryError : Bool
  selectedChannelId : String?
  loadingHistory : Bool
}

///|
pub(all) struct MbtStartupGatePlan {
  hasChannelRoute : Bool
  isMessagesChannelRoute : Bool
  startupHistoryChannelId : String?
  startupCatalogKey : String?
  startupGateKey : String?
  startupBackgroundReady : Bool
}

///|
#export_name("ssPlanStartupGate")
pub fn ss_plan_startup_gate(input : MbtStartupGateInput) -> MbtStartupGatePlan {
  let hasChannelKey = match input.channelKey {
    Some(s) => s.length() > 0
    None => false
  }
  let hasLegacyId = match input.legacyChannelId {
    Some(s) => s.length() > 0
    None => false
  }
  let hasChannelRoute = hasChannelKey || hasLegacyId
  let isMessagesChannelRoute = input.routeView == "messages" && hasChannelRoute
  let startupHistoryChannelId = match input.exactRouteHistoryId {
    Some(s) => if s.length() > 0 { Some(s) } else { input.routeChannelId }
    None => input.routeChannelId
  }
  let uid = match input.userId {
    Some(s) => s
    None => ""
  }
  let hasAuth = input.hasToken && uid.length() > 0
  let resolvedSpaceStr = match input.resolvedSpaceId {
    Some(s) => s
    None => ""
  }
  let hasResolvedSpace = resolvedSpaceStr.length() > 0
  let startupCatalogKey = if hasAuth {
    let spaceJson = match input.resolvedSpaceId {
      Some(s) => json_escape_string(s)
      None => "null"
    }
    Some("[" + json_escape_string(uid) + "," + spaceJson + "]")
  } else {
    None
  }
  let startupGateKey = if hasAuth {
    if input.view == "messages" {
      if isMessagesChannelRoute {
        let ckJson = match input.channelKey {
          Some(s) => json_escape_string(s)
          None => "null"
        }
        let legJson = match input.legacyChannelId {
          Some(s) => json_escape_string(s)
          None => "null"
        }
        Some(
          "[" + json_escape_string(uid) + "," + ckJson + "," + legJson + "]",
        )
      } else {
        startupCatalogKey
      }
    } else if input.view == "pages" {
      Some(
        "[\"pages\"," +
        json_escape_string(uid) +
        "," +
        json_escape_string(resolvedSpaceStr) +
        "]",
      )
    } else {
      None
    }
  } else {
    None
  }

  let settledMatches = match (startupCatalogKey, input.settledStartupCatalogKey) {
    (Some(a), Some(b)) => a == b
    _ => false
  }
  let selectedMatchesStartup = match (input.selectedChannelId, startupHistoryChannelId) {
    (Some(a), Some(b)) => a == b
    (None, None) => true
    _ => false
  }

  let startupBackgroundReady = if input.view == "pages" {
    input.hasMobileFixture ||
    input.hasSpacesError ||
    (input.spacesAuthorityReady && (input.spaceCount == 0 || hasResolvedSpace))
  } else if isMessagesChannelRoute {
    input.hasHistoryError || (selectedMatchesStartup && !input.loadingHistory)
  } else {
    input.hasMobileFixture ||
    input.hasSpacesError ||
    (input.spacesAuthorityReady && input.spaceCount == 0) ||
    (hasResolvedSpace && settledMatches)
  }

  {
    hasChannelRoute,
    isMessagesChannelRoute,
    startupHistoryChannelId,
    startupCatalogKey,
    startupGateKey,
    startupBackgroundReady,
  }
}

///|
pub(all) struct MbtFocusDispatchInput {
  conversationViewOpen : Bool
  selectedChannelCreating : Bool
  selectedChannelId : String?
  sameSocket : Bool
  hasLastRequest : Bool
  lastRequestChannelId : String?
  relayConnected : Bool
  isMobilePowerClient : Bool
  nowMs : Double
  lastMobileLeaveReconcileAtMs : Double
}

///|
pub(all) struct MbtFocusDispatchPlan {
  focusedChannelId : String?
  immediateDispatch : Bool
  skipDuplicate : Bool
  leavingFocusedChannel : Bool
  shouldMobileLeaveReconcile : Bool
}

///|
#export_name("ssPlanFocusDispatch")
pub fn ss_plan_focus_dispatch(
  input : MbtFocusDispatchInput,
) -> MbtFocusDispatchPlan {
  let focusedChannelId = if input.conversationViewOpen &&
    !input.selectedChannelCreating {
    input.selectedChannelId
  } else {
    None
  }
  let immediateDispatch = match focusedChannelId {
    Some(_) => true
    None => false
  }
  let sameChannel = match (input.lastRequestChannelId, focusedChannelId) {
    (Some(a), Some(b)) => a == b
    (None, None) => true
    _ => false
  }
  let skipDuplicate = input.hasLastRequest && input.sameSocket && sameChannel
  let hadFocusedBefore = match input.lastRequestChannelId {
    Some(s) => s.length() > 0
    None => false
  }
  let leavingFocusedChannel = input.hasLastRequest &&
    hadFocusedBefore &&
    !immediateDispatch
  let shouldMobileLeaveReconcile = !skipDuplicate &&
    leavingFocusedChannel &&
    input.relayConnected &&
    input.isMobilePowerClient &&
    input.nowMs - input.lastMobileLeaveReconcileAtMs >= 15000.0
  {
    focusedChannelId,
    immediateDispatch,
    skipDuplicate,
    leavingFocusedChannel,
    shouldMobileLeaveReconcile,
  }
}

///|
pub(all) struct MbtWorkspaceLoadPlanInput {
  hasMobileFixture : Bool
  hasToken : Bool
  spacesPending : Bool
  hasPrimaryError : Bool
  hasProjectsData : Bool
  hasEventsData : Bool
  hasSpacesData : Bool
}

///|
pub(all) struct MbtWorkspaceLoadPlan {
  /// "mobile_fixture" | "signed_out" | "error" | "apply_data"
  mode : String
  loadingWorkspace : Bool
  applyProjects : Bool
  applyEvents : Bool
  applySpaces : Bool
}

///|
#export_name("ssPlanWorkspaceLoad")
pub fn ss_plan_workspace_load(
  input : MbtWorkspaceLoadPlanInput,
) -> MbtWorkspaceLoadPlan {
  if input.hasMobileFixture {
    return {
      mode: "mobile_fixture",
      loadingWorkspace: false,
      applyProjects: false,
      applyEvents: false,
      applySpaces: false,
    }
  }
  if !input.hasToken {
    return {
      mode: "signed_out",
      loadingWorkspace: false,
      applyProjects: false,
      applyEvents: false,
      applySpaces: false,
    }
  }
  if input.hasPrimaryError {
    return {
      mode: "error",
      loadingWorkspace: input.spacesPending,
      applyProjects: false,
      applyEvents: false,
      applySpaces: false,
    }
  }
  {
    mode: "apply_data",
    loadingWorkspace: input.spacesPending,
    applyProjects: input.hasProjectsData,
    applyEvents: input.hasEventsData,
    applySpaces: input.hasSpacesData,
  }
}

///|
pub(all) struct MbtRouteSelectionDiffInput {
  prevChannelId : String?
  prevSpaceId : String?
  prevView : String
  nextChannelId : String?
  nextSpaceId : String?
  nextView : String
  hasChannelKey : Bool
  hasLegacyChannelId : Bool
  hasConversationKey : Bool
  hasCachedRouteChannel : Bool
  cachedRouteChannelId : String?
}

///|
pub(all) struct MbtRouteSelectionDiffPlan {
  routeSelectionChanged : Bool
  closeMobileDetails : Bool
  routeNamesChannel : Bool
  effectiveRouteChannelId : String?
  appendCachedChannel : Bool
}

///|
#export_name("ssPlanRouteSelectionChange")
pub fn ss_plan_route_selection_change(
  input : MbtRouteSelectionDiffInput,
) -> MbtRouteSelectionDiffPlan {
  let chSame = match (input.prevChannelId, input.nextChannelId) {
    (Some(a), Some(b)) => a == b
    (None, None) => true
    _ => false
  }
  let spSame = match (input.prevSpaceId, input.nextSpaceId) {
    (Some(a), Some(b)) => a == b
    (None, None) => true
    _ => false
  }
  let routeSelectionChanged = !chSame || !spSame || input.prevView != input.nextView
  let routeNamesChannel = input.hasChannelKey ||
    input.hasLegacyChannelId ||
    input.hasConversationKey
  let effectiveRouteChannelId = match input.nextChannelId {
    Some(id) => Some(id)
    None => input.cachedRouteChannelId
  }
  let appendCachedChannel = match input.nextChannelId {
    Some(_) => false
    None => input.hasCachedRouteChannel
  }
  {
    routeSelectionChanged,
    closeMobileDetails: routeSelectionChanged,
    routeNamesChannel,
    effectiveRouteChannelId,
    appendCachedChannel,
  }
}

///|
pub(all) struct MbtLastConversationReopenInput {
  hasUserId : Bool
  alreadyChecked : Bool
  currentLocation : String
  savedAddress : String?
}

///|
pub(all) struct MbtLastConversationReopenPlan {
  markChecked : Bool
  shouldReopen : Bool
  reopenAddress : String
}

///|
#export_name("ssPlanLastConversationReopen")
pub fn ss_plan_last_conversation_reopen(
  input : MbtLastConversationReopenInput,
) -> MbtLastConversationReopenPlan {
  if !input.hasUserId || input.alreadyChecked {
    return { markChecked: false, shouldReopen: false, reopenAddress: "" }
  }
  if input.currentLocation != "/app" {
    return { markChecked: true, shouldReopen: false, reopenAddress: "" }
  }
  match input.savedAddress {
    Some(addr) =>
      if addr.length() > 0 {
        { markChecked: true, shouldReopen: true, reopenAddress: addr }
      } else {
        { markChecked: true, shouldReopen: false, reopenAddress: "" }
      }
    None => { markChecked: true, shouldReopen: false, reopenAddress: "" }
  }
}

///|
pub(all) struct MbtReopenedFallbackInput {
  reopenedAddress : String?
  hasHistoryError : Bool
  browserPath : String
}

///|
pub(all) struct MbtReopenedFallbackPlan {
  shouldFallback : Bool
  listPath : String
}

///|
#export_name("ssPlanReopenedConversationFallback")
pub fn ss_plan_reopened_conversation_fallback(
  input : MbtReopenedFallbackInput,
) -> MbtReopenedFallbackPlan {
  match input.reopenedAddress {
    Some(reopened) => {
      if !input.hasHistoryError || input.browserPath != reopened {
        return { shouldFallback: false, listPath: "" }
      }
      let idx = str_last_index_of_cu(reopened, 47)
      let listPath = if idx >= 0 {
        reopened.unsafe_substring(start=0, end=idx)
      } else {
        reopened
      }
      { shouldFallback: true, listPath }
    }
    None => { shouldFallback: false, listPath: "" }
  }
}

///|
pub(all) struct MbtWorkingSpaceRedirectInput {
  alreadyRedirected : Bool
  spaceIds : FixedArray[String]
  hasRouteSpaceId : Bool
  hasLegacyChannelId : Bool
  routeView : String
  liveRouteView : String
  workingSpaceId : String?
  workingSpaceLoaded : Bool
}

///|
pub(all) struct MbtWorkingSpaceRedirectPlan {
  markRedirected : Bool
  shouldRedirect : Bool
  targetSpaceId : String
}

///|
#export_name("ssPlanWorkingSpaceRedirect")
pub fn ss_plan_working_space_redirect(
  input : MbtWorkingSpaceRedirectInput,
) -> MbtWorkingSpaceRedirectPlan {
  if input.alreadyRedirected || input.spaceIds.length() == 0 {
    return { markRedirected: false, shouldRedirect: false, targetSpaceId: "" }
  }
  if input.hasRouteSpaceId ||
    input.hasLegacyChannelId ||
    input.routeView != "messages" ||
    input.liveRouteView != "messages" {
    return { markRedirected: true, shouldRedirect: false, targetSpaceId: "" }
  }
  let target = match input.workingSpaceId {
    Some(id) =>
      if id.length() > 0 && array_contains_str(input.spaceIds, id) {
        id
      } else {
        ""
      }
    None => ""
  }
  let hasWorking = match input.workingSpaceId {
    Some(id) => id.length() > 0
    None => false
  }
  if !hasWorking && !input.workingSpaceLoaded {
    return { markRedirected: false, shouldRedirect: false, targetSpaceId: "" }
  }
  if target.length() == 0 {
    return { markRedirected: true, shouldRedirect: false, targetSpaceId: "" }
  }
  { markRedirected: true, shouldRedirect: true, targetSpaceId: target }
}

///|
pub(all) struct MbtCanonicalPathSyncInput {
  view : String
  hasCurrentSpaceId : Bool
  location : String
  canonicalPath : String
  liveHash : String
  includeHash : Bool
}

///|
pub(all) struct MbtCanonicalPathSyncPlan {
  shouldReplace : Bool
  replaceTarget : String
  browserPath : String
}

///|
#export_name("ssPlanCanonicalPathSync")
pub fn ss_plan_canonical_path_sync(
  input : MbtCanonicalPathSyncInput,
) -> MbtCanonicalPathSyncPlan {
  if !input.hasCurrentSpaceId || input.location == input.canonicalPath {
    return { shouldReplace: false, replaceTarget: "", browserPath: "" }
  }
  let target = if input.includeHash {
    input.canonicalPath + input.liveHash
  } else {
    input.canonicalPath
  }
  {
    shouldReplace: true,
    replaceTarget: target,
    browserPath: input.canonicalPath,
  }
}

///|
#export_name("ssViewPreservesReturnLocation")
pub fn ss_view_preserves_return_location(view : String) -> Bool {
  view == "admin" ||
  view == "settings" ||
  view == "apps" ||
  view == "team" ||
  view == "import"
}

///|
pub(all) struct MbtDesktopSetupAutoOpenInput {
  hasDesktopBridge : Bool
  hasToken : Bool
  hasSetupStatus : Bool
  hasCompletedAt : Bool
  alreadyAutoOpened : Bool
  hasCurrentSpaceId : Bool
}

///|
#export_name("ssShouldAutoOpenDesktopSetup")
pub fn ss_should_auto_open_desktop_setup(
  input : MbtDesktopSetupAutoOpenInput,
) -> Bool {
  input.hasDesktopBridge &&
  input.hasToken &&
  input.hasSetupStatus &&
  !input.hasCompletedAt &&
  !input.alreadyAutoOpened &&
  input.hasCurrentSpaceId
}

///|
pub(all) struct MbtRevokedSpacesAuditInput {
  spacesLoaded : Bool
  authorizedSpaceIds : FixedArray[String]
  selectedChannelSpaceId : String?
  cachedChannelSpaceIds : FixedArray[String]
}

///|
pub(all) struct MbtRevokedSpacesAuditResult {
  hasUnauthorizedSelectedSpace : Bool
  unauthorizedSelectedSpaceId : String
  revokedCachedSpaceIds : FixedArray[String]
}

///|
#export_name("ssAuditRevokedSpaces")
pub fn ss_audit_revoked_spaces(
  input : MbtRevokedSpacesAuditInput,
) -> MbtRevokedSpacesAuditResult {
  if !input.spacesLoaded {
    return {
      hasUnauthorizedSelectedSpace: false,
      unauthorizedSelectedSpaceId: "",
      revokedCachedSpaceIds: [],
    }
  }
  match input.selectedChannelSpaceId {
    Some(sid) =>
      if sid.length() > 0 && !array_contains_str(input.authorizedSpaceIds, sid) {
        return {
          hasUnauthorizedSelectedSpace: true,
          unauthorizedSelectedSpaceId: sid,
          revokedCachedSpaceIds: [],
        }
      }
    None => ()
  }
  let revoked : Array[String] = []
  for i = 0; i < input.cachedChannelSpaceIds.length(); i = i + 1 {
    let sid = input.cachedChannelSpaceIds[i]
    if sid.length() > 0 &&
      !array_contains_str(input.authorizedSpaceIds, sid) &&
      !buf_contains_str(revoked, sid) {
      revoked.push(sid)
    }
  }
  {
    hasUnauthorizedSelectedSpace: false,
    unauthorizedSelectedSpaceId: "",
    revokedCachedSpaceIds: to_fixed_str_array(revoked),
  }
}

///|
pub(all) struct MbtHistoryCacheShownInput {
  channelId : String
  selectedChannelId : String?
  hasChannel : Bool
  channelIsThread : Bool
  channelThreadRootId : String?
  hasSelectedChannel : Bool
  selectedThreadRootId : String?
}

///|
#export_name("ssIsHistoryCacheShown")
pub fn ss_is_history_cache_shown(input : MbtHistoryCacheShownInput) -> Bool {
  let selectedId = match input.selectedChannelId {
    Some(id) => if id.length() > 0 { id } else { return false }
    None => return false
  }
  if input.channelId == selectedId {
    return true
  }
  if !input.hasChannel {
    return false
  }
  if input.channelIsThread {
    return match input.channelThreadRootId {
      Some(rootId) => rootId == selectedId
      None => false
    }
  }
  if !input.hasSelectedChannel {
    return true
  }
  match input.selectedThreadRootId {
    Some(rootId) => rootId == input.channelId
    None => false
  }
}

///|
pub(all) struct MbtAgentTraceReconcileInput {
  allowedChannelIds : FixedArray[String]
  revalidateAll : Bool
  hasCurrentTarget : Bool
  targetChannelId : String?
}

///|
pub(all) struct MbtAgentTraceReconcilePlan {
  clearAllReplicas : Bool
  cancelBootstrap : Bool
  clearPanelState : Bool
  closeTarget : Bool
  bumpRevision : Bool
}

///|
#export_name("ssPlanAgentTraceChannelReconcile")
pub fn ss_plan_agent_trace_channel_reconcile(
  input : MbtAgentTraceReconcileInput,
) -> MbtAgentTraceReconcilePlan {
  let targetAllowed = match input.targetChannelId {
    Some(cid) =>
      if cid.length() > 0 {
        array_contains_str(input.allowedChannelIds, cid)
      } else {
        true
      }
    None => true
  }
  if input.hasCurrentTarget && !targetAllowed {
    return {
      clearAllReplicas: input.revalidateAll,
      cancelBootstrap: true,
      clearPanelState: true,
      closeTarget: true,
      bumpRevision: false,
    }
  }
  if input.hasCurrentTarget && input.revalidateAll {
    return {
      clearAllReplicas: true,
      cancelBootstrap: true,
      clearPanelState: true,
      closeTarget: false,
      bumpRevision: true,
    }
  }
  {
    clearAllReplicas: input.revalidateAll,
    cancelBootstrap: false,
    clearPanelState: false,
    closeTarget: false,
    bumpRevision: false,
  }
}

///|
pub(all) struct MbtAgentTraceInvalidateInput {
  affectedChannelIds : FixedArray[String]
  /// "reload" | "close"
  currentTargetAction : String
  hasCurrentTarget : Bool
  targetChannelId : String?
}

///|
pub(all) struct MbtAgentTraceInvalidatePlan {
  shouldPurgeReplicas : Bool
  cancelBootstrap : Bool
  clearPanelState : Bool
  closeTarget : Bool
  bumpRevision : Bool
}

///|
#export_name("ssPlanAgentTraceInvalidate")
pub fn ss_plan_agent_trace_invalidate(
  input : MbtAgentTraceInvalidateInput,
) -> MbtAgentTraceInvalidatePlan {
  if input.affectedChannelIds.length() == 0 {
    return {
      shouldPurgeReplicas: false,
      cancelBootstrap: false,
      clearPanelState: false,
      closeTarget: false,
      bumpRevision: false,
    }
  }
  if !input.hasCurrentTarget {
    return {
      shouldPurgeReplicas: true,
      cancelBootstrap: false,
      clearPanelState: false,
      closeTarget: false,
      bumpRevision: false,
    }
  }
  let targetHasChannel = match input.targetChannelId {
    Some(cid) => cid.length() > 0
    None => false
  }
  let targetAffected = match input.targetChannelId {
    Some(cid) =>
      if cid.length() > 0 {
        array_contains_str(input.affectedChannelIds, cid)
      } else {
        true
      }
    None => true
  }
  if !targetAffected {
    return {
      shouldPurgeReplicas: true,
      cancelBootstrap: false,
      clearPanelState: false,
      closeTarget: false,
      bumpRevision: false,
    }
  }
  let closeTarget = input.currentTargetAction == "close" && targetHasChannel
  {
    shouldPurgeReplicas: true,
    cancelBootstrap: true,
    clearPanelState: true,
    closeTarget,
    bumpRevision: !closeTarget,
  }
}

///|
pub(all) struct MbtOlderPrefetchEligibilityInput {
  hasToken : Bool
  hasSelectedChannelId : Bool
  conversationViewOpen : Bool
  loadingHistory : Bool
  hasOlderMessages : Bool
  hasBeforePosition : Bool
  canPrefetchInBackground : Bool
  historyChannelMatchesSelected : Bool
}

///|
#export_name("ssCanPrewarmOlderHistory")
pub fn ss_can_prewarm_older_history(
  input : MbtOlderPrefetchEligibilityInput,
) -> Bool {
  input.hasToken &&
  input.hasSelectedChannelId &&
  input.conversationViewOpen &&
  !input.loadingHistory &&
  input.hasOlderMessages &&
  input.hasBeforePosition &&
  input.canPrefetchInBackground &&
  input.historyChannelMatchesSelected
}

///|
pub(all) struct MbtEmbedDisplayStateInput {
  isExtensionCompanion : Bool
  isExtensionInlinePopover : Bool
  hasSelectedChannel : Bool
  historyRenderAuthorized : Bool
  historyLength : Int
  hasOutgoingForSelected : Bool
  creatingChannelCount : Int
  pendingOutgoingCount : Int
}

///|
pub(all) struct MbtEmbedDisplayState {
  pendingSendCount : Int
  announcePendingSends : Bool
  selectedChannelHasDisplayedRows : Bool
  announceChannelDisplayed : Bool
}

///|
#export_name("ssDeriveEmbedDisplayState")
pub fn ss_derive_embed_display_state(
  input : MbtEmbedDisplayStateInput,
) -> MbtEmbedDisplayState {
  let pendingSendCount = input.creatingChannelCount + input.pendingOutgoingCount
  let selectedChannelHasDisplayedRows = input.hasSelectedChannel &&
    (
      input.historyRenderAuthorized ||
      input.historyLength > 0 ||
      input.hasOutgoingForSelected
    )
  let announceChannelDisplayed = input.isExtensionCompanion &&
    !input.isExtensionInlinePopover &&
    selectedChannelHasDisplayedRows
  {
    pendingSendCount,
    announcePendingSends: input.isExtensionInlinePopover,
    selectedChannelHasDisplayedRows,
    announceChannelDisplayed,
  }
}

///|
pub(all) struct MbtAppViewChangeInput {
  nextView : String
  currentView : String
  hasSelectedPageId : Bool
  isMobileViewport : Bool
}

///|
pub(all) struct MbtAppViewChangePlan {
  keepSelectedChannel : Bool
  keepSelectedPage : Bool
  clearSelectedPage : Bool
  clearSelectedChannel : Bool
  closeMobileDetails : Bool
}

///|
#export_name("ssPlanAppViewChange")
pub fn ss_plan_app_view_change(
  input : MbtAppViewChangeInput,
) -> MbtAppViewChangePlan {
  let keepSelectedChannel = input.nextView == "messages" &&
    input.currentView == "messages" &&
    !input.hasSelectedPageId
  let keepSelectedPage = !input.isMobileViewport && input.nextView != "messages"
  {
    keepSelectedChannel,
    keepSelectedPage,
    clearSelectedPage: !keepSelectedPage,
    clearSelectedChannel: !keepSelectedChannel,
    closeMobileDetails: !keepSelectedChannel,
  }
}

///|
pub(all) struct MbtOpenHumanProfileInput {
  targetUserId : String?
  currentUserId : String?
  targetSpaceId : String?
  currentSpaceId : String?
}

///|
pub(all) struct MbtOpenHumanProfilePlan {
  profileUserId : String?
  useChangeAppView : Bool
  switchSpaceId : String
}

///|
#export_name("ssPlanOpenHumanProfile")
pub fn ss_plan_open_human_profile(
  input : MbtOpenHumanProfileInput,
) -> MbtOpenHumanProfilePlan {
  let profileUserId = match input.targetUserId {
    Some(uid) =>
      if uid.length() == 0 {
        None
      } else {
        let sameAsSelf = match input.currentUserId {
          Some(cur) => cur == uid
          None => false
        }
        if sameAsSelf { None } else { Some(uid) }
      }
    None => None
  }
  let switchSpaceId = match input.targetSpaceId {
    Some(sid) =>
      if sid.length() == 0 {
        ""
      } else {
        let sameSpace = match input.currentSpaceId {
          Some(cur) => cur == sid
          None => false
        }
        if sameSpace { "" } else { sid }
      }
    None => ""
  }
  {
    profileUserId,
    useChangeAppView: switchSpaceId.length() == 0,
    switchSpaceId,
  }
}

///|
pub(all) struct MbtRemoteHistoryApplyInput {
  incomingCount : Int
  hasClientMessageId : Bool
  hasFirstConfirmedId : Bool
  hasUserId : Bool
  isSelectedChannel : Bool
  anyBeforeHeldCursor : Bool
}

///|
pub(all) struct MbtRemoteHistoryApplyPlan {
  shouldApply : Bool
  mapClientMessageId : Bool
  filterOutgoingByClientId : Bool
  invalidateOlderPrefetcher : Bool
  setHistoryChannelAndStopLoading : Bool
}

///|
#export_name("ssPlanRemoteHistoryApply")
pub fn ss_plan_remote_history_apply(
  input : MbtRemoteHistoryApplyInput,
) -> MbtRemoteHistoryApplyPlan {
  if input.incomingCount == 0 {
    return {
      shouldApply: false,
      mapClientMessageId: false,
      filterOutgoingByClientId: false,
      invalidateOlderPrefetcher: false,
      setHistoryChannelAndStopLoading: false,
    }
  }
  {
    shouldApply: true,
    mapClientMessageId: input.hasClientMessageId && input.hasFirstConfirmedId,
    filterOutgoingByClientId: input.hasClientMessageId,
    invalidateOlderPrefetcher: input.anyBeforeHeldCursor,
    setHistoryChannelAndStopLoading: input.hasUserId && input.isSelectedChannel,
  }
}
