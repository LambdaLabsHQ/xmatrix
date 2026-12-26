///| Monotonic channel high-water marks, history preload planning, history query scoping,
///| sidecar synchronization, and history invalidation / rebuild planners for `shell_state`.

///|
pub(all) struct MbtHighWaterMergeInput {
  hasPrev : Bool
  prevHeadSequence : Double
  hasPrevRevision : Bool
  prevContentRevision : Double
  hasChannel : Bool
  channelHeadSequence : Double
  hasChannelRevision : Bool
  channelContentRevision : Double
  hasRealtime : Bool
  realtimeHeadSequence : Double
  hasRealtimeRevision : Bool
  realtimeContentRevision : Double
}

///|
pub(all) struct MbtHighWaterMergeResult {
  hasResult : Bool
  shouldStore : Bool
  nextHeadSequence : Double
  hasNextRevision : Bool
  nextContentRevision : Double
}

///|
pub fn ss_merge_channel_high_water(
  input : MbtHighWaterMergeInput,
) -> MbtHighWaterMergeResult {
  let prevHead = if input.hasPrev { input.prevHeadSequence } else { 0.0 }
  let chHead = if input.hasChannel { input.channelHeadSequence } else { 0.0 }
  let rtHead = if input.hasRealtime { input.realtimeHeadSequence } else { 0.0 }
  let nextHead = max_double3(prevHead, chHead, rtHead)

  let chRev = if input.hasChannelRevision {
    input.channelContentRevision
  } else {
    0.0
  }
  let rtRev = if input.hasRealtimeRevision {
    input.realtimeContentRevision
  } else {
    0.0
  }
  let candidateRev = max_double(chRev, rtRev)
  let prevRev = if input.hasPrevRevision { input.prevContentRevision } else { 0.0 }
  let hasNextRevision = candidateRev > 0.0 || input.hasPrevRevision
  let nextContentRevision = if candidateRev > 0.0 {
    max_double(prevRev, candidateRev)
  } else {
    prevRev
  }

  let headAdvanced = nextHead > prevHead
  let revAdvanced = hasNextRevision &&
    (!input.hasPrevRevision || nextContentRevision > prevRev)
  let shouldStore = headAdvanced || revAdvanced
  let hasResult = input.hasChannel || input.hasRealtime || input.hasPrev

  {
    hasResult,
    shouldStore,
    nextHeadSequence: nextHead,
    hasNextRevision,
    nextContentRevision,
  }
}

///|
pub(all) struct MbtPreloadPlanInput {
  hasToken : Bool
  hasUserId : Bool
  hasHeldWindow : Bool
  heldMessageCount : Int
  heldIsStale : Bool
  heldHasOlderMessages : Bool
  heldNeedsMoreOpeningRows : Bool
  isWarming : Bool
  hasOpeningMemory : Bool
  hasVerifiedEdits : Bool
  hasHeldContentRevision : Bool
}

///|
pub(all) struct MbtPreloadPlan {
  /// "skip" | "warm_from_held" | "start_network"
  action : String
  prefetchMissingEdits : Bool
  prefetchVerifiedEdits : Bool
  prefetchPrivateConnectors : Bool
}

///|
pub fn ss_plan_preload_channel_history(
  input : MbtPreloadPlanInput,
) -> MbtPreloadPlan {
  if !input.hasToken || !input.hasUserId {
    return {
      action: "skip",
      prefetchMissingEdits: false,
      prefetchVerifiedEdits: false,
      prefetchPrivateConnectors: false,
    }
  }
  let windowUpToDate = input.hasHeldWindow &&
    input.heldMessageCount > 0 &&
    !input.heldIsStale &&
    !(input.heldHasOlderMessages && input.heldNeedsMoreOpeningRows)
  if windowUpToDate &&
    !input.isWarming &&
    input.hasOpeningMemory &&
    input.hasVerifiedEdits {
    return {
      action: "warm_from_held",
      prefetchMissingEdits: true,
      prefetchVerifiedEdits: false,
      prefetchPrivateConnectors: true,
    }
  }
  {
    action: "start_network",
    prefetchMissingEdits: false,
    prefetchVerifiedEdits: false,
    prefetchPrivateConnectors: false,
  }
}

///|
pub(all) struct MbtSidecarApplyInput {
  hasUserId : Bool
  openBundleSpaceId : String?
  fallbackSpaceId : String?
  hasOpenBundle : Bool
  emptyMemoryContext : Bool
  hasPageEdits : Bool
  hasContentRevision : Bool
  historyBookHasChannel : Bool
  isOlderRegion : Bool
}

///|
pub(all) struct MbtSidecarApplyPlan {
  resolvedSpaceId : String?
  applyOpenBundle : Bool
  applyOlderRegionBundle : Bool
  seedEmptyMemory : Bool
  seedBundledPageEdits : Bool
  schedulePersist : Bool
}

///|
pub fn ss_plan_sidecar_application(
  input : MbtSidecarApplyInput,
) -> MbtSidecarApplyPlan {
  let resolvedSpaceId = match input.openBundleSpaceId {
    Some(s) => Some(s)
    None => input.fallbackSpaceId
  }
  if !input.hasUserId {
    return {
      resolvedSpaceId,
      applyOpenBundle: false,
      applyOlderRegionBundle: false,
      seedEmptyMemory: false,
      seedBundledPageEdits: false,
      schedulePersist: false,
    }
  }
  if input.isOlderRegion {
    return {
      resolvedSpaceId,
      applyOpenBundle: false,
      applyOlderRegionBundle: input.hasOpenBundle,
      seedEmptyMemory: false,
      seedBundledPageEdits: false,
      schedulePersist: false,
    }
  }
  let hasSpace = match resolvedSpaceId {
    Some(s) => s.length() > 0
    None => false
  }
  let applyOpenBundle = input.hasOpenBundle
  let seedEmptyMemory = input.emptyMemoryContext && hasSpace
  let seedBundledPageEdits = input.hasPageEdits && input.hasContentRevision
  let touched = applyOpenBundle || seedEmptyMemory || seedBundledPageEdits
  {
    resolvedSpaceId,
    applyOpenBundle,
    applyOlderRegionBundle: false,
    seedEmptyMemory,
    seedBundledPageEdits,
    schedulePersist: touched && input.historyBookHasChannel,
  }
}

///|
pub(all) struct MbtHistoryQueryScopeInput {
  extendSnapshot : Bool
  freshWindow : Bool
  limit : Int
  initialHistoryLimit : Int
  hasBefore : Bool
  hasBeforeSequence : Bool
  hasBeforePosition : Bool
  hasAfterSequence : Bool
  hasCustomTimeout : Bool
  knownHead : Double
  heldContentRevisionScope : Double
  catalogContentRevision : Double
  olderHistoryFetchTimeoutMs : Int
}

///|
pub(all) struct MbtHistoryQueryScopePlan {
  bypassCache : Bool
  contentRevision : Double
  queryScopeHead : Double
  isSequenceOlderQuery : Bool
  isPositionOlderQuery : Bool
  isOlderPageQuery : Bool
  isInitialTail : Bool
  tryTakePreload : Bool
  includeOpenBundle : Bool
  highPriority : Bool
  staleTimeMs : Int
  useOlderTimeout : Bool
  timeoutMs : Int
  enableOlderRetry : Bool
}

///|
pub fn ss_plan_history_query_scope(
  input : MbtHistoryQueryScopeInput,
) -> MbtHistoryQueryScopePlan {
  if input.extendSnapshot {
    return {
      bypassCache: true,
      contentRevision: 0.0,
      queryScopeHead: 0.0,
      isSequenceOlderQuery: false,
      isPositionOlderQuery: false,
      isOlderPageQuery: false,
      isInitialTail: false,
      tryTakePreload: false,
      includeOpenBundle: false,
      highPriority: false,
      staleTimeMs: 0,
      useOlderTimeout: false,
      timeoutMs: 0,
      enableOlderRetry: false,
    }
  }
  let contentRevision = max_double(
    input.heldContentRevisionScope,
    input.catalogContentRevision,
  )
  let isSequenceOlderQuery = input.hasBeforeSequence
  let isPositionOlderQuery = input.hasBeforePosition
  let isOlderPageQuery = isSequenceOlderQuery || isPositionOlderQuery
  let queryScopeHead = if isSequenceOlderQuery {
    0.0
  } else if isPositionOlderQuery {
    contentRevision
  } else {
    input.knownHead
  }
  let isInitialTail = input.limit == input.initialHistoryLimit &&
    !input.hasBefore &&
    !input.hasBeforeSequence &&
    !input.hasBeforePosition &&
    !input.hasAfterSequence
  let tryTakePreload = !input.freshWindow && isInitialTail
  let includeOpenBundle = isInitialTail || isPositionOlderQuery
  let staleTimeMs = if input.freshWindow {
    0
  } else if isOlderPageQuery {
    300000
  } else {
    1000
  }
  let useOlderTimeout = isOlderPageQuery && !input.hasCustomTimeout
  {
    bypassCache: false,
    contentRevision,
    queryScopeHead,
    isSequenceOlderQuery,
    isPositionOlderQuery,
    isOlderPageQuery,
    isInitialTail,
    tryTakePreload,
    includeOpenBundle,
    highPriority: isInitialTail,
    staleTimeMs,
    useOlderTimeout,
    timeoutMs: if useOlderTimeout { input.olderHistoryFetchTimeoutMs } else { 0 },
    enableOlderRetry: isOlderPageQuery,
  }
}

///|
pub(all) struct MbtAuthoritativeHeadUpdateInput {
  hasPrev : Bool
  prevHead : Double
  hasCandidate : Bool
  candidateHead : Double
  consecutiveOnly : Bool
}

///|
pub(all) struct MbtAuthoritativeHeadUpdateResult {
  shouldUpdate : Bool
  nextHead : Double
}

///|
pub fn ss_plan_authoritative_head_update(
  input : MbtAuthoritativeHeadUpdateInput,
) -> MbtAuthoritativeHeadUpdateResult {
  if !input.hasCandidate || !is_safe_nonneg_int_double(input.candidateHead) {
    return { shouldUpdate: false, nextHead: input.prevHead }
  }
  if input.consecutiveOnly {
    if input.candidateHead < 1.0 || !input.hasPrev {
      return { shouldUpdate: false, nextHead: input.prevHead }
    }
    if input.candidateHead == input.prevHead + 1.0 {
      return { shouldUpdate: true, nextHead: input.candidateHead }
    }
    return { shouldUpdate: false, nextHead: input.prevHead }
  }
  let base = if input.hasPrev { input.prevHead } else { 0.0 }
  if input.candidateHead > base {
    { shouldUpdate: true, nextHead: input.candidateHead }
  } else {
    { shouldUpdate: false, nextHead: base }
  }
}

///|
pub(all) struct MbtHistoryPagePostProcessInput {
  provesSequenceHead : Bool
  hasBeforeSequence : Bool
  hasBeforePosition : Bool
  hasAfterSequence : Bool
  replacesWindow : Bool
  hasBefore : Bool
  alreadyHasAuthoritativeHead : Bool
  hasPageHistoryHead : Bool
  pageHistoryHead : Double
  latestPageSequence : Double
  hasFreshInkReadState : Bool
  hasPrincipalAckedSequence : Bool
}

///|
pub(all) struct MbtHistoryPagePostProcessPlan {
  shouldNoteAuthoritativeHead : Bool
  shouldUpdateFreshInk : Bool
}

///|
pub fn ss_plan_history_page_post_process(
  input : MbtHistoryPagePostProcessInput,
) -> MbtHistoryPagePostProcessPlan {
  let fallbackProves = !input.hasBeforeSequence &&
    !input.hasBeforePosition &&
    (!input.hasAfterSequence || input.replacesWindow) &&
    !input.hasBefore &&
    !input.alreadyHasAuthoritativeHead &&
    input.hasPageHistoryHead &&
    input.pageHistoryHead > 0.0 &&
    input.latestPageSequence >= input.pageHistoryHead
  {
    shouldNoteAuthoritativeHead: input.provesSequenceHead || fallbackProves,
    shouldUpdateFreshInk: input.hasFreshInkReadState ||
      input.hasPrincipalAckedSequence,
  }
}

///|
pub(all) struct MbtHistoryClearOrInvalidateInput {
  /// "clear" | "invalidate"
  mode : String
  hasChannelId : Bool
  channelId : String
  bookHasChannel : Bool
  isSelectedChannel : Bool
  hasLocalChanges : Bool
}

///|
pub(all) struct MbtHistoryClearOrInvalidatePlan {
  /// "clear_all" | "clear_channel" | "invalidate_in_place"
  action : String
  requestRevalidation : Bool
}

///|
pub fn ss_plan_history_clear_or_invalidate(
  input : MbtHistoryClearOrInvalidateInput,
) -> MbtHistoryClearOrInvalidatePlan {
  if input.mode == "clear" {
    if !input.hasChannelId {
      return { action: "clear_all", requestRevalidation: false }
    }
    return {
      action: "clear_channel",
      requestRevalidation: !input.bookHasChannel && input.isSelectedChannel,
    }
  }
  if !input.bookHasChannel || (!input.isSelectedChannel && !input.hasLocalChanges) {
    return {
      action: "clear_channel",
      requestRevalidation: !input.bookHasChannel && input.isSelectedChannel,
    }
  }
  {
    action: "invalidate_in_place",
    requestRevalidation: input.isSelectedChannel,
  }
}

///|
pub(all) struct MbtRevisionSidecarInvalidationInput {
  hasUserId : Bool
  hasPrevRevision : Bool
  prevRevision : Double
  hasNextRevision : Bool
  nextRevision : Double
}

///|
pub(all) struct MbtRevisionSidecarInvalidationPlan {
  shouldInvalidate : Bool
  invalidateOpenBundle : Bool
  invalidatePageMessageEdits : Bool
}

///|
pub fn ss_plan_sidecar_invalidation_on_revision(
  input : MbtRevisionSidecarInvalidationInput,
) -> MbtRevisionSidecarInvalidationPlan {
  let advanced = input.hasNextRevision &&
    input.hasPrevRevision &&
    input.nextRevision > input.prevRevision
  {
    shouldInvalidate: advanced,
    invalidateOpenBundle: advanced && input.hasUserId,
    invalidatePageMessageEdits: advanced,
  }
}

///|
pub(all) struct MbtApplyChannelHistoryInput {
  mode : String
  windowChanged : Bool
  hasMore : Bool
  hasUserId : Bool
  hasPrevRevision : Bool
  prevRevision : Double
  hasNextRevision : Bool
  nextRevision : Double
  messageCount : Int
  isSelectedChannel : Bool
}

///|
pub(all) struct MbtApplyChannelHistoryPlan {
  invalidateOlderPrefetch : Bool
  deleteAuthoritativeHead : Bool
  invalidateOpenBundle : Bool
  invalidatePageMessageEdits : Bool
  recordSwitchMessages : Bool
  prewarmTimeline : Bool
}

///|
pub fn ss_plan_apply_channel_history(
  input : MbtApplyChannelHistoryInput,
) -> MbtApplyChannelHistoryPlan {
  let rebuilt = input.mode == "rebuild" && input.windowChanged
  let sidecar = ss_plan_sidecar_invalidation_on_revision({
    hasUserId: input.hasUserId,
    hasPrevRevision: input.hasPrevRevision,
    prevRevision: input.prevRevision,
    hasNextRevision: input.hasNextRevision,
    nextRevision: input.nextRevision,
  })
  {
    invalidateOlderPrefetch: rebuilt,
    deleteAuthoritativeHead: rebuilt && input.hasMore,
    invalidateOpenBundle: sidecar.invalidateOpenBundle,
    invalidatePageMessageEdits: sidecar.invalidatePageMessageEdits,
    recordSwitchMessages: input.messageCount > 0,
    prewarmTimeline: input.messageCount > 0 && !input.isSelectedChannel,
  }
}

///|
pub(all) struct MbtChannelSummarySyncInput {
  hasMessageCount : Bool
  incomingMessageCount : Int
  currentMessageCount : Int
  hasUpdatedAt : Bool
  incomingUpdatedAtMs : Double
  currentUpdatedAtMs : Double
  hasLastMessage : Bool
  incomingPreviewTimeMs : Double
  hasCurrentLastMessage : Bool
  currentPreviewTimeMs : Double
  lastMessageSameValue : Bool
  currentLastMessageRemoved : Bool
}

///|
pub(all) struct MbtChannelSummarySyncPlan {
  changed : Bool
  nextMessageCount : Int
  useIncomingUpdatedAt : Bool
  useIncomingLastMessage : Bool
  clearLastMessage : Bool
}

///|
pub fn ss_plan_channel_summary_sync(
  input : MbtChannelSummarySyncInput,
) -> MbtChannelSummarySyncPlan {
  let nextMessageCount = if input.hasMessageCount && input.incomingMessageCount > 0 {
    if input.incomingMessageCount > input.currentMessageCount {
      input.incomingMessageCount
    } else {
      input.currentMessageCount
    }
  } else {
    input.currentMessageCount
  }
  let useIncomingUpdatedAt = input.hasUpdatedAt &&
    input.incomingUpdatedAtMs > input.currentUpdatedAtMs
  let previewEligible = input.hasLastMessage &&
    (!input.hasCurrentLastMessage ||
      input.currentLastMessageRemoved ||
      input.incomingPreviewTimeMs >= input.currentPreviewTimeMs)
  let useIncomingLastMessage = previewEligible &&
    !(input.hasCurrentLastMessage && !input.currentLastMessageRemoved && input.lastMessageSameValue)
  let clearLastMessage = !input.hasLastMessage &&
    input.hasCurrentLastMessage &&
    input.currentLastMessageRemoved
  let changed = nextMessageCount != input.currentMessageCount ||
    useIncomingUpdatedAt ||
    useIncomingLastMessage ||
    clearLastMessage
  {
    changed,
    nextMessageCount,
    useIncomingUpdatedAt,
    useIncomingLastMessage,
    clearLastMessage,
  }
}

///|
pub(all) struct MbtApplyFocusHistoryInput {
  needsPrefix : Bool
  hasHeldRevision : Bool
  heldRevision : Double
  hasContentRevision : Bool
  contentRevision : Double
}

///|
pub(all) struct MbtApplyFocusHistoryPlan {
  /// "revalidate" | "rebuild" | "merge"
  action : String
  invalidateMessageHistoryQueries : Bool
}

///|
pub fn ss_plan_apply_focus_history(
  input : MbtApplyFocusHistoryInput,
) -> MbtApplyFocusHistoryPlan {
  if input.needsPrefix {
    return { action: "revalidate", invalidateMessageHistoryQueries: false }
  }
  if input.hasHeldRevision &&
    input.hasContentRevision &&
    input.contentRevision > input.heldRevision {
    return { action: "rebuild", invalidateMessageHistoryQueries: true }
  }
  { action: "merge", invalidateMessageHistoryQueries: false }
}

///|
pub(all) struct MbtHeadCatchUpStepInput {
  stillOpen : Bool
  pageIndex : Int
  maxPages : Int
  deltaAccepted : Bool
  hasMore : Bool
  messageCount : Int
  cursor : Double
  latestPageSequence : Double
}

///|
pub(all) struct MbtHeadCatchUpStepPlan {
  /// "abort" | "rebuild" | "continue" | "done"
  action : String
  collectMessages : Bool
  nextCursor : Double
}

///|
pub fn ss_plan_head_catch_up_step(
  input : MbtHeadCatchUpStepInput,
) -> MbtHeadCatchUpStepPlan {
  if !input.stillOpen {
    return { action: "abort", collectMessages: false, nextCursor: input.cursor }
  }
  if !input.deltaAccepted {
    return {
      action: "rebuild",
      collectMessages: false,
      nextCursor: input.cursor,
    }
  }
  let collectMessages = input.messageCount > 0
  if !input.hasMore {
    return { action: "done", collectMessages, nextCursor: input.cursor }
  }
  if input.latestPageSequence <= input.cursor {
    return { action: "rebuild", collectMessages, nextCursor: input.cursor }
  }
  if input.pageIndex + 1 >= input.maxPages {
    return {
      action: "rebuild",
      collectMessages,
      nextCursor: input.latestPageSequence,
    }
  }
  {
    action: "continue",
    collectMessages,
    nextCursor: input.latestPageSequence,
  }
}

///|
pub(all) struct MbtMergeHistoryRevisionCheckInput {
  hasIncomingRevision : Bool
  incomingRevision : Double
  hasHeldRevision : Bool
  heldRevision : Double
}

///|
pub fn ss_should_revalidate_on_merge_revision(
  input : MbtMergeHistoryRevisionCheckInput,
) -> Bool {
  input.hasIncomingRevision &&
  input.hasHeldRevision &&
  input.incomingRevision > input.heldRevision
}
