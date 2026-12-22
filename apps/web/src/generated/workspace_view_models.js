// Generated from apps/web/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
function _M0TP37xmatrix8web__mbt23workspace__view__models24WvmEditorPreloadSchedule(param0, param1) {
  this.mode = param0;
  this.delayMs = param1;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models19WvmUnstageQuotePlan(param0, param1, param2, param3, param4) {
  this.clearBoundAndOutbox = param0;
  this.releaseBoundSession = param1;
  this.clearChannelDraftAndDismiss = param2;
  this.clearNewConversationDraft = param3;
  this.dismissEmptyChannelTail = param4;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models23WvmFirstSaveFailurePlan(param0, param1) {
  this.action = param0;
  this.userMessage = param1;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models24WvmSpaceRenameValidation(param0, param1, param2) {
  this.shouldSubmit = param0;
  this.trimmedName = param1;
  this.resetToCurrentName = param2;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models25WvmMobileInlineActionItem(param0, param1, param2, param3) {
  this.key = param0;
  this.icon = param1;
  this.label = param2;
  this.destructive = param3;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models20WvmChangeDockTabPlan(param0, param1, param2, param3, param4) {
  this.action = param0;
  this.clearComposing = param1;
  this.clearPageFromOverview = param2;
  this.createAvailable = param3;
  this.slotChanged = param4;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models24WvmRemoveDeclarationPlan(param0, param1) {
  this.action = param0;
  this.nextBody = param1;
}
function $oob() {
  throw new Error("Index out of bounds");
}
class $PanicError extends Error {}
function $panic(message) {
  throw new $PanicError(message);
}
function _M0TPB13StringBuilder(param0) {
  this.val = param0;
}
var _M0FPB12random__seed = () => {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj != null && typeof cryptoObj.getRandomValues === "function") {
    try {
      const array = new Uint32Array(1);
      cryptoObj.getRandomValues(array);
      return array[0] | 0; // Convert to signed 32
    } catch (_) {
      // The host refuses Web Crypto here, e.g. Workers at module load
    }
  }
  return Math.floor(Math.random() * 0x100000000) | 0; // Fallback to Math.random
};
function _M0TPC16string10StringView(param0, param1, param2) {
  this.str = param0;
  this.start = param1;
  this.end = param2;
}
var _M0FPB19int__to__string__js = (x, radix) => {
  return x.toString(radix);
};
function $make_array_len_and_init(a, b) {
  const arr = new Array(a);
  arr.fill(b);
  return arr;
}
function _M0TPB3MapGsiE(param0, param1, param2, param3, param4, param5, param6) {
  this.entries = param0;
  this.size = param1;
  this.capacity = param2;
  this.capacity_mask = param3;
  this.grow_at = param4;
  this.head = param5;
  this.tail = param6;
}
function _M0TPB3MapGsbE(param0, param1, param2, param3, param4, param5, param6) {
  this.entries = param0;
  this.size = param1;
  this.capacity = param2;
  this.capacity_mask = param3;
  this.grow_at = param4;
  this.head = param5;
  this.tail = param6;
}
function _M0TPB5EntryGsiE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5EntryGsbE(param0, param1, param2, param3, param4, param5) {
  this.prev = param0;
  this.next = param1;
  this.psl = param2;
  this.hash = param3;
  this.key = param4;
  this.value = param5;
}
function _M0TPB5ArrayGiE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt23workspace__view__models23WvmSidebarSectionBucketE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models23WvmSidebarSectionBucket(param0, param1, param2, param3, param4) {
  this.kind = param0;
  this.label = param1;
  this.hasCount = param2;
  this.count = param3;
  this.channelIndices = param4;
}
function _M0TPB9ArrayViewGiE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt23workspace__view__models23WvmSidebarSectionBucketE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models19WvmSidebarViewState(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9) {
  this.isMaintainer = param0;
  this.paintedReady = param1;
  this.showSkeletonActive = param2;
  this.showFlowError = param3;
  this.flowErrorMessage = param4;
  this.canRetryFlowError = param5;
  this.canDismissFlowError = param6;
  this.showEmptyFlows = param7;
  this.flowPaneBounded = param8;
  this.virtuosoInitialItemCount = param9;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models19WvmContextMenuPoint(param0, param1) {
  this.x = param0;
  this.y = param1;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models26WvmChannelContextMenuModel(param0, param1, param2, param3, param4, param5) {
  this.ariaLabel = param0;
  this.showDone = param1;
  this.copyLabel = param2;
  this.copyIcon = param3;
  this.copyDestructive = param4;
  this.supportChannelName = param5;
}
function _M0TPB9ArrayViewGUsiEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModel(param0, param1, param2, param3, param4, param5) {
  this.id = param0;
  this.selected = param1;
  this.duplicateName = param2;
  this.memberLabel = param3;
  this.metaLabel = param4;
  this.tooltipTitle = param5;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models25WvmSpaceSwitcherViewModel(param0, param1, param2, param3, param4, param5) {
  this.currentSpacePending = param0;
  this.renamingCurrentSpace = param1;
  this.showDefaultBuildingIcon = param2;
  this.headerDisplayName = param3;
  this.triggerAriaLabel = param4;
  this.rows = param5;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models25WvmChannelSecondLineModel(param0, param1, param2) {
  this.effectiveBadgeCount = param0;
  this.showPresenceAvatars = param1;
  this.showBadge = param2;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models22WvmChannelNavItemModel(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12) {
  this.pinActionLabel = param0;
  this.badgeTitle = param1;
  this.doneAriaLabel = param2;
  this.showWaitingDot = param3;
  this.showPinnedMark = param4;
  this.showHash = param5;
  this.showLinkedArrow = param6;
  this.showNeedsYouText = param7;
  this.showAgentWorkingDot = param8;
  this.showPinnedBg = param9;
  this.pinnedBoundaryAttr = param10;
  this.waitingAttr = param11;
  this.linkedPeerAttr = param12;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt23workspace__view__models25WvmMobileInlineActionItemE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models27WvmMobileInlineActionsModel(param0, param1) {
  this.ariaLabel = param0;
  this.items = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt23workspace__view__models25WvmMobileInlineActionItemE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models17WvmMobileRowModel(param0, param1) {
  this.ariaLabel = param0;
  this.badgeTitle = param1;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models25WvmMobileChannelListState(param0, param1, param2, param3, param4, param5) {
  this.skeletonInputActive = param0;
  this.showOverview = param1;
  this.showEmpty = param2;
  this.showEarlierToggle = param3;
  this.earlierToggleLabel = param4;
  this.showEarlierCollapse = param5;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models21WvmStartupShellLayout(param0, param1, param2, param3, param4) {
  this.hidesDesktopSidebar = param0;
  this.isToolLayout = param1;
  this.mobileTitle = param2;
  this.showWindowsCaptionBand = param3;
  this.surfaceMode = param4;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models16WvmActiveNavMeta(param0, param1) {
  this.title = param0;
  this.kind = param1;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models18WvmMobileDockState(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13, param14, param15, param16, param17, param18, param19, param20) {
  this.isIOSNativeShell = param0;
  this.mobileDockPager = param1;
  this.mobileDockView = param2;
  this.mobileDockSlot = param3;
  this.isMobileDockView = param4;
  this.mobilePagePushed = param5;
  this.mobileDockCoveredBeforePages = param6;
  this.mobilePagesEmptyMigration = param7;
  this.mobileDockCovered = param8;
  this.phonePageOpen = param9;
  this.phonePageConversation = param10;
  this.onPushedMobileScreen = param11;
  this.mobileTabRootVisible = param12;
  this.mobileDockPhase = param13;
  this.searchInMessageColumn = param14;
  this.listTransitionChannel = param15;
  this.listTransitionPage = param16;
  this.listTransitionFree = param17;
  this.listTransitionConversationOverList = param18;
  this.listTransitionListShowing = param19;
  this.dockTabRootShowing = param20;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models21WvmOpenedPageBarModel(param0, param1, param2) {
  this.id = param0;
  this.title = param1;
  this.back = param2;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models23WvmOnboardingVisibility(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11) {
  this.channelsLoaded = param0;
  this.catalogPending = param1;
  this.keepHarnessSetup = param2;
  this.agentsLoaded = param3;
  this.resolvingConversation = param4;
  this.emptyLanding = param5;
  this.welcomeEligibility = param6;
  this.welcomePending = param7;
  this.showSpaceAgentSetup = param8;
  this.showSpaceFirstTask = param9;
  this.showMobileAgentSetup = param10;
  this.showZeroSpaceStart = param11;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models21WvmVoiceActiveSurface(param0, param1, param2, param3) {
  this.kind = param0;
  this.id = param1;
  this.title = param2;
  this.isRestricted = param3;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models21WvmOverviewRegDerived(param0, param1, param2, param3, param4, param5, param6, param7) {
  this.online = param0;
  this.state = param1;
  this.working = param2;
  this.attentionBrief = param3;
  this.detail = param4;
  this.hasUsage = param5;
  this.usagePercent = param6;
  this.usageHigh = param7;
}
function _M0TPB9ArrayViewGUsbEE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt23workspace__view__models19WvmMentionCandidateE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models19WvmMentionCandidate(param0, param1, param2, param3, param4, param5) {
  this.kind = param0;
  this.id = param1;
  this.token = param2;
  this.label = param3;
  this.detail = param4;
  this.harness = param5;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt23workspace__view__models19WvmMentionCandidateE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt23workspace__view__models17WvmOwnWebPageItemE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models17WvmOwnWebPageItem(param0, param1) {
  this.title = param0;
  this.href = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt23workspace__view__models17WvmOwnWebPageItemE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models28WvmConversationSurfaceLayout(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13, param14) {
  this.canDockDesktopDetails = param0;
  this.isDraftSurface = param1;
  this.showingChannelHistory = param2;
  this.awaitingChannel = param3;
  this.shouldReserveDesktopRail = param4;
  this.draftHeadingLabel = param5;
  this.draftModeLabel = param6;
  this.topBarDraftTitle = param7;
  this.hasBottomDock = param8;
  this.animationScopeActive = param9;
  this.showStandaloneDreamError = param10;
  this.showMainToolClass = param11;
  this.showWindowsCaptionBand = param12;
  this.desktopOverviewSelected = param13;
  this.showDesktopOverviewAndMemory = param14;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models21WvmChannelPermissions(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9) {
  this.isSpaceAdmin = param0;
  this.canEditSpace = param1;
  this.canMovePages = param2;
  this.canRenameChannel = param3;
  this.canChangeVisibility = param4;
  this.canToggleShare = param5;
  this.canRunDesktopDream = param6;
  this.canToggleDesktopDreamRules = param7;
  this.canRunMobileDream = param8;
  this.canToggleMobileDreamRules = param9;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models19WvmCatalogLoadState(param0, param1) {
  this.channelsLoaded = param0;
  this.catalogPending = param1;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models20WvmHarnessSetupFlags(param0, param1) {
  this.keepHarnessSetup = param0;
  this.agentsLoaded = param1;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models20WvmTimelineTailState(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10) {
  this.timelineLoading = param0;
  this.desktopTailHasHistory = param1;
  this.mainDesktopDocumentTailEligible = param2;
  this.unifiedDocumentTail = param3;
  this.continuousEnd = param4;
  this.showTailSlot = param5;
  this.tailAutoFocus = param6;
  this.tailAriaLabel = param7;
  this.tailPlaceholder = param8;
  this.tailShowRotatingHint = param9;
  this.inlineTailEditorMounted = param10;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models22WvmComposeInsertResult(param0, param1) {
  this.nextBody = param0;
  this.initialDirty = param1;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models17WvmStageQuotePlan(param0, param1, param2, param3) {
  this.position = param0;
  this.materializeLead = param1;
  this.openTailDraft = param2;
  this.scrollToBottom = param3;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models25WvmInlineHeightReportPlan(param0, param1) {
  this.shouldReportHeight = param0;
  this.shouldScrollFollow = param1;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models23WvmTimelineLoadingState(param0, param1, param2) {
  this.timelineLoading = param0;
  this.desktopTailHasHistory = param1;
  this.mainDesktopDocumentTailEligible = param2;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models17WvmCompanionState(param0, param1, param2, param3, param4) {
  this.companionBoundChannelRoute = param0;
  this.companionIdle = param1;
  this.shouldSyncBoundThread = param2;
  this.showCompanionLoading = param3;
  this.showCompanionHeader = param4;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models20WvmCardBodyRoutePlan(param0, param1, param2, param3, param4) {
  this.kind = param0;
  this.supportOfferInCard = param1;
  this.wrapProblemHistory = param2;
  this.wrapSupportOfferOutside = param3;
  this.hasCardBody = param4;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models18WvmRowCapabilities(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10) {
  this.isOutboundPending = param0;
  this.unsentStatus = param1;
  this.previewRemoteEdit = param2;
  this.isActivelyStreaming = param3;
  this.canDismissProblemNotice = param4;
  this.canCoEditBlock = param5;
  this.isAlwaysLiveSurface = param6;
  this.editRequested = param7;
  this.canEditMessage = param8;
  this.canRecallMessage = param9;
  this.canToggleDefaultBlockFold = param10;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models21WvmLiveEditCommitPlan(param0, param1, param2, param3, param4, param5) {
  this.action = param0;
  this.clearsCaption = param1;
  this.effectiveBody = param2;
  this.flushBody = param3;
  this.flushBaseBody = param4;
  this.shouldCloseEditor = param5;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models24WvmLocalSaveFailureModel(param0, param1, param2, param3, param4, param5) {
  this.messageText = param0;
  this.showConflictDetails = param1;
  this.conflictSummary = param2;
  this.showRetryButton = param3;
  this.retryLabel = param4;
  this.discardLabel = param5;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models22WvmRowContextMenuPoint(param0, param1) {
  this.x = param0;
  this.y = param1;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models22WvmAttachmentTileModel(param0, param1, param2, param3, param4, param5, param6) {
  this.isWideSpan = param0;
  this.primaryAction = param1;
  this.buttonTitle = param2;
  this.subtitleKind = param3;
  this.showImageHoverActions = param4;
  this.audioProgressLabel = param5;
  this.videoProgressLabel = param6;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models20WvmRebornButtonModel(param0, param1) {
  this.ariaLabel = param0;
  this.label = param1;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models21WvmActiveInlineCursor(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11) {
  this.sourceKind = param0;
  this.actorId = param1;
  this.color = param2;
  this.actorKind = param3;
  this.label = param4;
  this.statusText = param5;
  this.liveInstanceId = param6;
  this.hasCaretOffset = param7;
  this.caretOffset = param8;
  this.hasSelection = param9;
  this.selectionStart = param10;
  this.selectionEnd = param11;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models21WvmCursorBaselinePlan(param0, param1, param2, param3, param4) {
  this.suppressed = param0;
  this.baselineActive = param1;
  this.baselineBody = param2;
  this.needInkRange = param3;
  this.activeCursor = param4;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models21WvmResolvedCursorNode(param0, param1, param2, param3, param4, param5, param6, param7, param8, param9, param10, param11, param12, param13, param14, param15, param16, param17, param18, param19, param20) {
  this.sourceKind = param0;
  this.sourceIndex = param1;
  this.actorKey = param2;
  this.blockId = param3;
  this.color = param4;
  this.actorKind = param5;
  this.actorId = param6;
  this.label = param7;
  this.statusText = param8;
  this.liveInstanceId = param9;
  this.live = param10;
  this.parked = param11;
  this.streaming = param12;
  this.typing = param13;
  this.statusAriaLabel = param14;
  this.hasEditOffsets = param15;
  this.editStartOffset = param16;
  this.editEndOffset = param17;
  this.hasSelection = param18;
  this.selectionStart = param19;
  this.selectionEnd = param20;
}
function _M0TPB5ArrayGRP37xmatrix8web__mbt23workspace__view__models21WvmResolvedCursorNodeE(param0, param1) {
  this.buf = param0;
  this.len = param1;
}
function _M0TPB9ArrayViewGRP37xmatrix8web__mbt23workspace__view__models21WvmResolvedCursorNodeE(param0, param1, param2) {
  this.buf = param0;
  this.start = param1;
  this.end = param2;
}
function _M0TP37xmatrix8web__mbt23workspace__view__models21WvmResolvedCursorTree(param0, param1) {
  this.primary = param0;
  this.extras = param1;
}
var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
var _M0FP37xmatrix8web__mbt23workspace__view__models36wvm__plan__editor__preload__scheduleN6recordS1117 = new _M0TP37xmatrix8web__mbt23workspace__view__models24WvmEditorPreloadSchedule("raf_timeout", 0);
var _M0FP37xmatrix8web__mbt23workspace__view__models36wvm__plan__editor__preload__scheduleN6recordS1118 = new _M0TP37xmatrix8web__mbt23workspace__view__models24WvmEditorPreloadSchedule("raf_timeout", 120);
var _M0FP37xmatrix8web__mbt23workspace__view__models36wvm__plan__editor__preload__scheduleN6recordS1119 = new _M0TP37xmatrix8web__mbt23workspace__view__models24WvmEditorPreloadSchedule("none", 0);
var _M0FP37xmatrix8web__mbt23workspace__view__models36wvm__plan__editor__preload__scheduleN6recordS1120 = new _M0TP37xmatrix8web__mbt23workspace__view__models24WvmEditorPreloadSchedule("idle", 400);
var _M0FP37xmatrix8web__mbt23workspace__view__models25wvm__plan__unstage__quoteN6recordS1224 = new _M0TP37xmatrix8web__mbt23workspace__view__models19WvmUnstageQuotePlan(false, false, false, false, false);
var _M0FP37xmatrix8web__mbt23workspace__view__models38wvm__plan__draft__first__save__failureN6recordS1242 = new _M0TP37xmatrix8web__mbt23workspace__view__models23WvmFirstSaveFailurePlan("ok", "");
var _M0FP37xmatrix8web__mbt23workspace__view__models38wvm__plan__draft__first__save__failureN6recordS1243 = new _M0TP37xmatrix8web__mbt23workspace__view__models23WvmFirstSaveFailurePlan("rethrow_original", "");
var _M0FPB4seed = _M0FPB12random__seed();
var _M0FP37xmatrix8web__mbt23workspace__view__models40wvm__build__space__switcher__view__modelN6constrS743 = "Loading workspace";
var _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__validate__space__renameN6recordS794 = new _M0TP37xmatrix8web__mbt23workspace__view__models24WvmSpaceRenameValidation(false, "", false);
var _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__validate__space__renameN6recordS795 = new _M0TP37xmatrix8web__mbt23workspace__view__models24WvmSpaceRenameValidation(false, "", true);
var _M0FP37xmatrix8web__mbt23workspace__view__models42wvm__build__mobile__inline__actions__modelN6recordS819 = new _M0TP37xmatrix8web__mbt23workspace__view__models25WvmMobileInlineActionItem("done", "check_check", "Done", false);
var _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__plan__change__dock__tabN6recordS916 = new _M0TP37xmatrix8web__mbt23workspace__view__models20WvmChangeDockTabPlan("close_page_to_flow", false, false, false, false);
var _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__plan__change__dock__tabN6recordS917 = new _M0TP37xmatrix8web__mbt23workspace__view__models20WvmChangeDockTabPlan("close_composing", true, false, false, false);
var _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__plan__change__dock__tabN6recordS918 = new _M0TP37xmatrix8web__mbt23workspace__view__models20WvmChangeDockTabPlan("back_to_channel_list", false, false, false, false);
var _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__plan__change__dock__tabN6recordS919 = new _M0TP37xmatrix8web__mbt23workspace__view__models20WvmChangeDockTabPlan("change_view_pages", false, false, false, false);
var _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__plan__change__dock__tabN6recordS920 = new _M0TP37xmatrix8web__mbt23workspace__view__models20WvmChangeDockTabPlan("close_page", false, true, false, false);
var _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__derive__overview__reg__rowN6constrS993 = "Not signed in";
var _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__derive__overview__reg__rowN6constrS994 = "Not available on this machine";
var _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__derive__overview__reg__rowN6constrS995 = "Not installed on this machine";
var _M0FP37xmatrix8web__mbt23workspace__view__models32wvm__plan__timeline__tail__stateN6constrS1170 = "Write, or @agent…";
var _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__plan__remove__declarationN6recordS1400 = new _M0TP37xmatrix8web__mbt23workspace__view__models24WvmRemoveDeclarationPlan("noop", "");
var _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__plan__remove__declarationN6recordS1401 = new _M0TP37xmatrix8web__mbt23workspace__view__models24WvmRemoveDeclarationPlan("recall", "");
var _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__plan__remove__declarationN6recordS1402 = new _M0TP37xmatrix8web__mbt23workspace__view__models24WvmRemoveDeclarationPlan("noop", "");
var _M0FP37xmatrix8web__mbt23workspace__view__models27wvm__plan__cursor__baselineN6constrS1466 = "正在改";
var _M0FP37xmatrix8web__mbt23workspace__view__models27wvm__plan__cursor__baselineN6constrS1467 = "正在写";
var _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__resolve__collaborative__cursor__treeN6constrS1512 = "Writing";
function _M0FPB13consume4__acc(acc, input) {
  const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
  return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelEE(dst, dst_offset, src, src_offset, len) {
  if (dst === src && dst_offset < src_offset) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const _tmp$2 = dst_offset + i | 0;
        const _tmp$3 = src_offset + i | 0;
        if (_tmp$2 >>> 0 < dst.length) {
          dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  } else {
    let _tmp = len - 1 | 0;
    let _tmp$2 = len > 0;
    while (true) {
      const i = _tmp;
      const _more = _tmp$2;
      if (_more) {
        const _tmp$3 = dst_offset + i | 0;
        const _tmp$4 = src_offset + i | 0;
        if (_tmp$3 >>> 0 < dst.length) {
          dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
        } else {
          $oob();
        }
        _tmp = i - 1 | 0;
        _tmp$2 = i > 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len) {
  if (dst === src && dst_offset < src_offset) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        const _tmp$2 = dst_offset + i | 0;
        const _tmp$3 = src_offset + i | 0;
        if (_tmp$2 >>> 0 < dst.length) {
          dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  } else {
    let _tmp = len - 1 | 0;
    let _tmp$2 = len > 0;
    while (true) {
      const i = _tmp;
      const _more = _tmp$2;
      if (_more) {
        const _tmp$3 = dst_offset + i | 0;
        const _tmp$4 = src_offset + i | 0;
        if (_tmp$3 >>> 0 < dst.length) {
          dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
        } else {
          $oob();
        }
        _tmp = i - 1 | 0;
        _tmp$2 = i > 0;
        continue;
      } else {
        return;
      }
    }
  }
}
function _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, len) {
  _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGiEE(dst, dst_offset, src, src_offset, len);
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB18UninitializedArray23unsafe__make__and__blitGiE(src, allocate_len, src_offset, dst_offset, blit_len) {
  const dst = new Array(allocate_len);
  _M0MPB18UninitializedArray12unsafe__blitGiE(dst, dst_offset, src, src_offset, blit_len);
  return dst;
}
function _M0MPB13StringBuilder13write__objectGiE(self, obj) {
  _M0IP016_24default__implPB4Show6outputGiE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(src, allocate_len, len, src_offset, dst_offset) {
  let _tmp;
  if (allocate_len >= 0) {
    let _tmp$2;
    if (len >= 0) {
      let _tmp$3;
      const _p = src.length;
      if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
        _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(src, allocate_len, src_offset, dst_offset, len);
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "bounds check failed: allocate_len = ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
    const _p$2 = ", src_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
    const _p$3 = ", dst_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
    const _p$4 = ", len = ";
    _string_builder.val = `${_string_builder.val}${_p$4}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
    const _p$5 = ", src.length = ";
    _string_builder.val = `${_string_builder.val}${_p$5}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
    return $panic(_string_builder.val);
  }
}
function _M0MPB18UninitializedArray23make__and__blit_2einnerGiE(src, allocate_len, len, src_offset, dst_offset) {
  let _tmp;
  if (allocate_len >= 0) {
    let _tmp$2;
    if (len >= 0) {
      let _tmp$3;
      const _p = src.length;
      if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
        _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
      } else {
        _tmp$3 = false;
      }
      _tmp$2 = _tmp$3;
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    return _M0MPB18UninitializedArray23unsafe__make__and__blitGiE(src, allocate_len, src_offset, dst_offset, len);
  } else {
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "bounds check failed: allocate_len = ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
    const _p$2 = ", src_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
    const _p$3 = ", dst_offset = ";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
    const _p$4 = ", len = ";
    _string_builder.val = `${_string_builder.val}${_p$4}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
    const _p$5 = ", src.length = ";
    _string_builder.val = `${_string_builder.val}${_p$5}`;
    _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
    return $panic(_string_builder.val);
  }
}
function _M0MPB13StringBuilder21StringBuilder_2einner(capacity) {
  return capacity >= 0 ? new _M0TPB13StringBuilder("") : $panic("capacity must be non-negative");
}
function _M0IPB13StringBuilderPB6Logger11write__char(self, ch) {
  self.val = `${self.val}${String.fromCodePoint(ch)}`;
}
function _M0IPB13StringBuilderPB6Logger13write__string(self, str) {
  self.val = `${self.val}${str}`;
}
function _M0FPB14avalanche__acc(acc) {
  let acc$2 = acc;
  acc$2 = acc$2 ^ (acc$2 >>> 15 | 0);
  acc$2 = Math.imul(acc$2, -2048144777) | 0;
  acc$2 = acc$2 ^ (acc$2 >>> 13 | 0);
  acc$2 = Math.imul(acc$2, -1028477379) | 0;
  acc$2 = acc$2 ^ (acc$2 >>> 16 | 0);
  return acc$2;
}
function _M0FPB13finalize__acc(acc) {
  return _M0FPB14avalanche__acc(acc);
}
function _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE(self, show) {
  show.method_table.method_0(show.self, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE(self, show) {
  show.method_table.method_0(show.self, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
}
function _M0MPC16string6String21clamped__view_2einner(self, start, end) {
  const len = self.length;
  let lo;
  if (start <= 0) {
    lo = 0;
  } else {
    if (start >= len) {
      lo = len;
    } else {
      let _tmp;
      const _p = self.charCodeAt(start);
      if (_p >= 56320 && _p <= 57343) {
        const _p$2 = self.charCodeAt(start - 1 | 0);
        _tmp = _p$2 >= 55296 && _p$2 <= 56319;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        lo = start + 1 | 0;
      } else {
        lo = start;
      }
    }
  }
  let hi;
  if (end === undefined) {
    hi = len;
  } else {
    const _Some = end;
    const _e = _Some;
    if (_e <= 0) {
      hi = 0;
    } else {
      if (_e >= len) {
        hi = len;
      } else {
        let _tmp;
        const _p = self.charCodeAt(_e);
        if (_p >= 56320 && _p <= 57343) {
          const _p$2 = self.charCodeAt(_e - 1 | 0);
          _tmp = _p$2 >= 55296 && _p$2 <= 56319;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          hi = _e - 1 | 0;
        } else {
          hi = _e;
        }
      }
    }
  }
  return lo >= hi ? new _M0TPC16string10StringView(self, lo, lo) : new _M0TPC16string10StringView(self, lo, hi);
}
function _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE(self, value, start, len) {
  _M0IPB13StringBuilderPB6Logger11write__view(self, _M0MPC16string6String21clamped__view_2einner(value, start, start + len | 0));
}
function _M0IP016_24default__implPB4Show6outputGiE(self, logger) {
  logger.method_table.method_0(logger.self, _M0IPC13int3IntPB4Show10to__string(self));
}
function _M0MPC13int3Int18to__string_2einner(self, radix) {
  return _M0FPB19int__to__string__js(self, radix);
}
function _M0MPC16string10StringView9to__owned(self) {
  return self.str.substring(self.start, self.end);
}
function _M0IPB13StringBuilderPB6Logger11write__view(self, str) {
  self.val = `${self.val}${_M0MPC16string10StringView9to__owned(str)}`;
}
function _M0FPB23array__growth__capacity(current, len, required) {
  if (required < len) {
    $panic("Array capacity overflow");
  }
  const start = current === 0 ? 8 : current;
  let _tmp = start;
  while (true) {
    const space = _tmp;
    if (space < required) {
      const next = Math.imul(space, 2) | 0;
      if (next <= space) {
        return required;
      }
      _tmp = next;
      continue;
    } else {
      return space;
    }
  }
}
function _M0MPC15array5Array8capacityGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array8capacityGiE(self) {
  return self.buf.length;
}
function _M0MPC15array5Array14resize__bufferGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array14resize__bufferGiE(self, new_capacity) {
  const old_buf = self.buf;
  self.buf = [];
  const len = self.len;
  const copy_len = len < new_capacity ? len : new_capacity;
  const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGiE(old_buf, new_capacity, copy_len, 0, 0);
  self.buf = new_buf;
}
function _M0MPC15array5Array7reallocGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(self, new_cap);
}
function _M0MPC15array5Array7reallocGiE(self, required) {
  const old_cap = _M0MPC15array5Array8capacityGiE(self);
  const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
  _M0MPC15array5Array14resize__bufferGiE(self, new_cap);
}
function _M0MPC15array5Array4pushGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(self, self.len + 1 | 0);
  }
  const length = self.len;
  self.buf[length] = value;
  self.len = length + 1 | 0;
}
function _M0MPC15array5Array4pushGiE(self, value) {
  if (self.len === self.buf.length) {
    _M0MPC15array5Array7reallocGiE(self, self.len + 1 | 0);
  }
  const length = self.len;
  self.buf[length] = value;
  self.len = length + 1 | 0;
}
function _M0IPC13int3IntPB4Show10to__string(self) {
  return _M0MPC13int3Int18to__string_2einner(self, 10);
}
function _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(array) {
  const _p = array.end - array.start | 0;
  if (_p <= 0) {
    return [];
  } else {
    const _p$2 = $make_array_len_and_init(_p, array.buf[array.start + 0 | 0]);
    let _tmp = 1;
    while (true) {
      const _p$3 = _tmp;
      if (_p$3 < _p) {
        if (_p$3 >>> 0 < _p$2.length) {
          _p$2[_p$3] = array.buf[array.start + _p$3 | 0];
        } else {
          $oob();
        }
        _tmp = _p$3 + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _p$2;
  }
}
function _M0MPC15array10FixedArray11from__arrayGiE(array) {
  const _p = array.end - array.start | 0;
  if (_p <= 0) {
    return [];
  } else {
    const _p$2 = $make_array_len_and_init(_p, array.buf[array.start + 0 | 0]);
    let _tmp = 1;
    while (true) {
      const _p$3 = _tmp;
      if (_p$3 < _p) {
        if (_p$3 >>> 0 < _p$2.length) {
          _p$2[_p$3] = array.buf[array.start + _p$3 | 0];
        } else {
          $oob();
        }
        _tmp = _p$3 + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _p$2;
  }
}
function _M0IPC16option6OptionPB2Eq5equalGsE(self, other) {
  if (self === undefined) {
    return other === undefined;
  } else {
    const _Some = self;
    const _x = _Some;
    if (other === undefined) {
      return false;
    } else {
      const _Some$2 = other;
      const _y = _Some$2;
      return _x === _y;
    }
  }
}
function _M0FPB21calc__grow__threshold(capacity) {
  if (16 === 0) {
    $panic();
  }
  const _tmp = Math.imul(capacity / 16 | 0, 13) | 0;
  if (16 === 0) {
    $panic();
  }
  if (16 === 0) {
    $panic();
  }
  return _tmp + ((Math.imul(capacity % 16 | 0, 13) | 0) / 16 | 0) | 0;
}
function _M0MPC13int3Int20next__power__of__two(self) {
  if (self >= 0) {
    if (self <= 1) {
      return 1;
    }
    if (self > 1073741824) {
      return 1073741824;
    }
    return (2147483647 >> (Math.clz32(self - 1 | 0) - 1 | 0)) + 1 | 0;
  } else {
    return $panic();
  }
}
function _M0FPB8new__mapGsiE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsiE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB8new__mapGsbE(capacity) {
  const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
  const _bind = capacity$2 - 1 | 0;
  const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
  const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
  const _bind$4 = undefined;
  return new _M0TPB3MapGsbE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
}
function _M0FPB21capacity__for__length(length) {
  if (length <= _M0FPB21calc__grow__threshold(1073741824)) {
    let capacity = _M0MPC13int3Int20next__power__of__two(length);
    if (length > _M0FPB21calc__grow__threshold(capacity)) {
      capacity = Math.imul(capacity, 2) | 0;
    }
    return capacity;
  } else {
    return $panic("Map capacity overflow");
  }
}
function _M0MPB3Map20add__entry__to__tailGsiE(self, idx, entry) {
  const _bind = self.tail;
  if (_bind === -1) {
    self.head = entry;
  } else {
    const _tmp = self.entries;
    const _p = _bind >>> 0 < _tmp.length ? _tmp[_bind] : $oob();
    let _tmp$2;
    if (_p === undefined) {
      _tmp$2 = $panic();
    } else {
      const _p$2 = _p;
      _tmp$2 = _p$2;
    }
    _tmp$2.next = entry;
  }
  self.tail = idx;
  self.entries[idx] = entry;
  self.size = self.size + 1 | 0;
}
function _M0MPB3Map20add__entry__to__tailGsbE(self, idx, entry) {
  const _bind = self.tail;
  if (_bind === -1) {
    self.head = entry;
  } else {
    const _tmp = self.entries;
    const _p = _bind >>> 0 < _tmp.length ? _tmp[_bind] : $oob();
    let _tmp$2;
    if (_p === undefined) {
      _tmp$2 = $panic();
    } else {
      const _p$2 = _p;
      _tmp$2 = _p$2;
    }
    _tmp$2.next = entry;
  }
  self.tail = idx;
  self.entries[idx] = entry;
  self.size = self.size + 1 | 0;
}
function _M0MPB3Map10set__entryGsiE(self, entry, new_idx) {
  const _bind = entry.next;
  if (_bind === undefined) {
    self.tail = new_idx;
  } else {
    const _Some = _bind;
    const _next = _Some;
    _next.prev = new_idx;
  }
  self.entries[new_idx] = entry;
}
function _M0MPB3Map10set__entryGsbE(self, entry, new_idx) {
  const _bind = entry.next;
  if (_bind === undefined) {
    self.tail = new_idx;
  } else {
    const _Some = _bind;
    const _next = _Some;
    _next.prev = new_idx;
  }
  self.entries[new_idx] = entry;
}
function _M0MPB3Map10push__awayGsiE(self, idx, entry) {
  let _tmp = entry.psl + 1 | 0;
  let _tmp$2 = idx + 1 & self.capacity_mask;
  let _tmp$3 = entry;
  while (true) {
    const psl = _tmp;
    const idx$2 = _tmp$2;
    const entry$2 = _tmp$3;
    const _bind = self.entries[idx$2];
    if (_bind === undefined) {
      entry$2.psl = psl;
      _M0MPB3Map10set__entryGsiE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGsiE(self, entry$2, idx$2);
        _tmp = _curr_entry.psl + 1 | 0;
        _tmp$2 = idx$2 + 1 & self.capacity_mask;
        _tmp$3 = _curr_entry;
        continue;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx$2 + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map10push__awayGsbE(self, idx, entry) {
  let _tmp = entry.psl + 1 | 0;
  let _tmp$2 = idx + 1 & self.capacity_mask;
  let _tmp$3 = entry;
  while (true) {
    const psl = _tmp;
    const idx$2 = _tmp$2;
    const entry$2 = _tmp$3;
    const _bind = self.entries[idx$2];
    if (_bind === undefined) {
      entry$2.psl = psl;
      _M0MPB3Map10set__entryGsbE(self, entry$2, idx$2);
      return;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (psl > _curr_entry.psl) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGsbE(self, entry$2, idx$2);
        _tmp = _curr_entry.psl + 1 | 0;
        _tmp$2 = idx$2 + 1 & self.capacity_mask;
        _tmp$3 = _curr_entry;
        continue;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx$2 + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGsiE(self, outer) {
  const hash = outer.hash;
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      outer.psl = psl;
      outer.prev = self.tail;
      _M0MPB3Map20add__entry__to__tailGsiE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGsiE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGsiE(self, idx, outer);
        return undefined;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map20rehash__place__entryGsbE(self, outer) {
  const hash = outer.hash;
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      outer.psl = psl;
      outer.prev = self.tail;
      _M0MPB3Map20add__entry__to__tailGsbE(self, idx, outer);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr = _Some;
      if (psl > _curr.psl) {
        _M0MPB3Map10push__awayGsbE(self, idx, _curr);
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGsbE(self, idx, outer);
        return undefined;
      } else {
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
}
function _M0MPB3Map4growGsiE(self) {
  const old_head = self.head;
  const new_capacity = self.capacity << 1;
  self.entries = $make_array_len_and_init(new_capacity, undefined);
  self.capacity = new_capacity;
  self.capacity_mask = new_capacity - 1 | 0;
  self.grow_at = _M0FPB21calc__grow__threshold(self.capacity);
  self.size = 0;
  self.head = undefined;
  self.tail = -1;
  let _tmp = old_head;
  while (true) {
    const x = _tmp;
    if (x === undefined) {
      return;
    } else {
      const _Some = x;
      const _e = _Some;
      const next_in_chain = _e.next;
      _e.next = undefined;
      _M0MPB3Map20rehash__place__entryGsiE(self, _e);
      _tmp = next_in_chain;
      continue;
    }
  }
}
function _M0MPB3Map4growGsbE(self) {
  const old_head = self.head;
  const new_capacity = self.capacity << 1;
  self.entries = $make_array_len_and_init(new_capacity, undefined);
  self.capacity = new_capacity;
  self.capacity_mask = new_capacity - 1 | 0;
  self.grow_at = _M0FPB21calc__grow__threshold(self.capacity);
  self.size = 0;
  self.head = undefined;
  self.tail = -1;
  let _tmp = old_head;
  while (true) {
    const x = _tmp;
    if (x === undefined) {
      return;
    } else {
      const _Some = x;
      const _e = _Some;
      const next_in_chain = _e.next;
      _e.next = undefined;
      _M0MPB3Map20rehash__place__entryGsbE(self, _e);
      _tmp = next_in_chain;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsiE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGsiE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGsiE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGsiE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && _curr_entry.key === key) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGsiE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGsiE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsiE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsiE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map15set__with__hashGsbE(self, key, value, hash) {
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const psl = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      if (self.size >= self.grow_at) {
        _M0MPB3Map4growGsbE(self);
        _tmp = 0;
        _tmp$2 = hash & self.capacity_mask;
        continue;
      }
      const _bind$2 = self.tail;
      const _bind$3 = undefined;
      const entry = new _M0TPB5EntryGsbE(_bind$2, _bind$3, psl, hash, key, value);
      _M0MPB3Map20add__entry__to__tailGsbE(self, idx, entry);
      return undefined;
    } else {
      const _Some = _bind;
      const _curr_entry = _Some;
      if (_curr_entry.hash === hash && _curr_entry.key === key) {
        _curr_entry.value = value;
        return undefined;
      }
      if (psl > _curr_entry.psl) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGsbE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        _M0MPB3Map10push__awayGsbE(self, idx, _curr_entry);
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsbE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsbE(self, idx, entry);
        return undefined;
      }
      _tmp = psl + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3setGsiE(self, key, value) {
  _M0MPB3Map15set__with__hashGsiE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3setGsbE(self, key, value) {
  _M0MPB3Map15set__with__hashGsbE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
}
function _M0MPB3Map3MapGsiE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGsiE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsiE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3MapGsbE(arr, capacity) {
  const length = arr.end - arr.start | 0;
  let capacity$2;
  if (capacity === undefined) {
    capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
  } else {
    const _Some = capacity;
    const _capacity = _Some;
    capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
  }
  const m = _M0FPB8new__mapGsbE(capacity$2);
  const _bind = arr.end - arr.start | 0;
  let _tmp = 0;
  while (true) {
    const _ = _tmp;
    if (_ < _bind) {
      const e = arr.buf[arr.start + _ | 0];
      _M0MPB3Map3setGsbE(m, e._0, e._1);
      _tmp = _ + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return m;
}
function _M0MPB3Map3getGsiE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some = _bind;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return _entry.value;
      }
      if (i > _entry.psl) {
        return undefined;
      }
      _tmp = i + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0MPB3Map3getGsbE(self, key) {
  const hash = _M0IPC16string6StringPB4Hash4hash(key);
  let _tmp = 0;
  let _tmp$2 = hash & self.capacity_mask;
  while (true) {
    const i = _tmp;
    const idx = _tmp$2;
    const _bind = self.entries[idx];
    if (_bind === undefined) {
      return -1;
    } else {
      const _Some = _bind;
      const _entry = _Some;
      if (_entry.hash === hash && _entry.key === key) {
        return _entry.value;
      }
      if (i > _entry.psl) {
        return -1;
      }
      _tmp = i + 1 | 0;
      _tmp$2 = idx + 1 & self.capacity_mask;
      continue;
    }
  }
}
function _M0IPC16string6StringPB4Hash4hash(self) {
  let acc = (_M0FPB4seed >>> 0) + (374761393 >>> 0) | 0;
  const _bind = self.length;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < _bind) {
      acc = (acc >>> 0) + (4 >>> 0) | 0;
      const v = self.charCodeAt(i);
      acc = _M0FPB13consume4__acc(acc, v);
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0FPB13finalize__acc(acc);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models18wvm__is__space__cu(cu) {
  return cu === 32 || (cu === 9 || (cu === 10 || (cu === 13 || (cu === 11 || (cu === 12 || cu === 160)))));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(s) {
  const n = s.length;
  let lo = 0;
  while (true) {
    let _tmp;
    if (lo < n) {
      const _tmp$2 = lo;
      _tmp = _M0FP37xmatrix8web__mbt23workspace__view__models18wvm__is__space__cu(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      lo = lo + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let hi = n;
  while (true) {
    let _tmp;
    if (hi > lo) {
      const _tmp$2 = hi - 1 | 0;
      _tmp = _M0FP37xmatrix8web__mbt23workspace__view__models18wvm__is__space__cu(_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob());
    } else {
      _tmp = false;
    }
    if (_tmp) {
      hi = hi - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return lo === 0 && hi === n ? s : s.substring(lo, hi);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models17wvm__ascii__lower(s) {
  const n = s.length;
  const out = _M0MPB13StringBuilder21StringBuilder_2einner(n);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const cu = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (cu >= 65 && cu <= 90) {
        _M0IPB13StringBuilderPB6Logger11write__char(out, cu + 32 | 0);
      } else {
        const _p = s.substring(i, i + 1 | 0);
        out.val = `${out.val}${_p}`;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out.val;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models20wvm__opt__non__empty(s) {
  if (s === undefined) {
    return false;
  } else {
    const _Some = s;
    const _v = _Some;
    return _v.length > 0;
  }
}
function _M0FP37xmatrix8web__mbt23workspace__view__models17wvm__opt__trimmed(s) {
  if (s === undefined) {
    return "";
  } else {
    const _Some = s;
    const _v = _Some;
    return _M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(_v);
  }
}
function _M0FP37xmatrix8web__mbt23workspace__view__models18wvm__clamp__double(val, lo, hi) {
  const bound_hi = hi < lo ? lo : hi;
  return val < lo ? lo : val > bound_hi ? bound_hi : val;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models14wvm__strip__ws(s) {
  const n = s.length;
  const out = _M0MPB13StringBuilder21StringBuilder_2einner(n);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const cu = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (!_M0FP37xmatrix8web__mbt23workspace__view__models18wvm__is__space__cu(cu)) {
        const _p = s.substring(i, i + 1 | 0);
        out.val = `${out.val}${_p}`;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out.val;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models21wvm__collapse__spaces(s) {
  const trimmed = _M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(s);
  const n = trimmed.length;
  const out = _M0MPB13StringBuilder21StringBuilder_2einner(n);
  let in_space = false;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const cu = i >>> 0 < trimmed.length ? trimmed.charCodeAt(i) : $oob();
      if (_M0FP37xmatrix8web__mbt23workspace__view__models18wvm__is__space__cu(cu)) {
        if (!in_space) {
          _M0IPB13StringBuilderPB6Logger11write__char(out, 32);
          in_space = true;
        }
      } else {
        const _p = trimmed.substring(i, i + 1 | 0);
        out.val = `${out.val}${_p}`;
        in_space = false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return out.val;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models23wvm__strip__leading__at(s) {
  const n = s.length;
  let i = 0;
  while (true) {
    let _tmp;
    if (i < n) {
      const _tmp$2 = i;
      _tmp = (_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob()) === 64;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      i = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return i === 0 ? s : s.substring(i, n);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models20wvm__is__admin__role(role) {
  if (role === undefined) {
    return false;
  } else {
    const _Some = role;
    const _r = _Some;
    return _r === "owner" || _r === "admin";
  }
}
function _M0FP37xmatrix8web__mbt23workspace__view__models19wvm__ends__with__ws(s) {
  const n = s.length;
  if (n > 0) {
    const _tmp = n - 1 | 0;
    return _M0FP37xmatrix8web__mbt23workspace__view__models18wvm__is__space__cu(_tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob());
  } else {
    return false;
  }
}
function _M0FP37xmatrix8web__mbt23workspace__view__models18wvm__contains__str(haystack, needle) {
  const hlen = haystack.length;
  const nlen = needle.length;
  if (nlen === 0) {
    return true;
  }
  if (nlen > hlen) {
    return false;
  }
  const limit = hlen - nlen | 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i <= limit) {
      let matched = true;
      let _tmp$2 = 0;
      while (true) {
        const j = _tmp$2;
        if (j < nlen) {
          const _tmp$3 = i + j | 0;
          if ((_tmp$3 >>> 0 < haystack.length ? haystack.charCodeAt(_tmp$3) : $oob()) !== (j >>> 0 < needle.length ? needle.charCodeAt(j) : $oob())) {
            matched = false;
            break;
          }
          _tmp$2 = j + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (matched) {
        return true;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return false;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models17wvm__starts__with(s, prefix) {
  const plen = prefix.length;
  if (s.length < plen) {
    return false;
  }
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < plen) {
      if ((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) !== (i >>> 0 < prefix.length ? prefix.charCodeAt(i) : $oob())) {
        return false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models15wvm__ends__with(s, suffix) {
  const slen = s.length;
  const suflen = suffix.length;
  if (slen < suflen) {
    return false;
  }
  const offset = slen - suflen | 0;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < suflen) {
      const _tmp$2 = offset + i | 0;
      if ((_tmp$2 >>> 0 < s.length ? s.charCodeAt(_tmp$2) : $oob()) !== (i >>> 0 < suffix.length ? suffix.charCodeAt(i) : $oob())) {
        return false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models27wvm__is__positive__int__str(s) {
  const n = s.length;
  if (n === 0) {
    return false;
  }
  const first = 0 >>> 0 < s.length ? s.charCodeAt(0) : $oob();
  if (first < 49 || first > 57) {
    return false;
  }
  let _tmp = 1;
  while (true) {
    const i = _tmp;
    if (i < n) {
      const cu = i >>> 0 < s.length ? s.charCodeAt(i) : $oob();
      if (cu < 48 || cu > 57) {
        return false;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models26wvm__channel__activity__at(input) {
  const _bind = input.lastMessageSentAt;
  if (_bind === undefined) {
    return input.updatedAt;
  } else {
    const _Some = _bind;
    const _sent_at = _Some;
    return input.hasUpdatedAtMs && (input.hasLastSentAtMs && input.updatedAtMs > input.lastSentAtMs) ? input.updatedAt : _sent_at;
  }
}
function _M0FP37xmatrix8web__mbt23workspace__view__models39wvm__partition__channel__list__sections(channels, needs_you_label, recent_label) {
  const needs_you = new _M0TPB5ArrayGiE([], 0);
  const pinned = new _M0TPB5ArrayGiE([], 0);
  const recent = new _M0TPB5ArrayGiE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < channels.length) {
      const ch = i >>> 0 < channels.length ? channels[i] : $oob();
      if (ch.waitsOnReader) {
        _M0MPC15array5Array4pushGiE(needs_you, i);
      } else {
        if (ch.pinned) {
          _M0MPC15array5Array4pushGiE(pinned, i);
        } else {
          _M0MPC15array5Array4pushGiE(recent, i);
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt23workspace__view__models23WvmSidebarSectionBucketE([], 0);
  if (needs_you.len > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(out, new _M0TP37xmatrix8web__mbt23workspace__view__models23WvmSidebarSectionBucket("needs_you", needs_you_label, true, needs_you.len, _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(needs_you.buf, 0, needs_you.len))));
  }
  if (pinned.len > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(out, new _M0TP37xmatrix8web__mbt23workspace__view__models23WvmSidebarSectionBucket("pinned", "Pinned", false, pinned.len, _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(pinned.buf, 0, pinned.len))));
  }
  if (recent.len > 0) {
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(out, new _M0TP37xmatrix8web__mbt23workspace__view__models23WvmSidebarSectionBucket("recent", recent_label, false, recent.len, _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(recent.buf, 0, recent.len))));
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt23workspace__view__models23WvmSidebarSectionBucketE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models35wvm__slice__direct__section__counts(section_counts, max_rows) {
  const out = new _M0TPB5ArrayGiE([], 0);
  let remaining = max_rows;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < section_counts.length) {
      if (remaining <= 0) {
        _M0MPC15array5Array4pushGiE(out, 0);
      } else {
        const c = i >>> 0 < section_counts.length ? section_counts[i] : $oob();
        const take = c < remaining ? c : remaining;
        _M0MPC15array5Array4pushGiE(out, take);
        remaining = remaining - take | 0;
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGiE(new _M0TPB9ArrayViewGiE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__derive__sidebar__view__state(input) {
  const is_maintainer = _M0FP37xmatrix8web__mbt23workspace__view__models20wvm__is__admin__role(input.memberRole);
  const painted_ready = input.rootCatalogLoaded && input.pinsReady;
  const show_skeleton_active = !input.paintedConfirmed && (input.visibleChannelCount === 0 && (input.loading || (input.rootCatalogLoading || !input.pinsReady)));
  const has_root_err = _M0FP37xmatrix8web__mbt23workspace__view__models20wvm__opt__non__empty(input.rootCatalogError);
  const _bind = input.error;
  const _bind$2 = input.spacesError;
  let has_non_space_err;
  if (_bind === undefined) {
    has_non_space_err = false;
  } else {
    const _Some = _bind;
    const _e = _Some;
    if (_bind$2 === undefined) {
      has_non_space_err = _e.length > 0;
    } else {
      const _Some$2 = _bind$2;
      const _se = _Some$2;
      has_non_space_err = _e.length > 0 && !(_e === _se);
    }
  }
  const show_flow_error = !input.rootCatalogLoading && (has_root_err || has_non_space_err);
  const flow_error_message = has_root_err ? input.rootCatalogError : has_non_space_err ? input.error : undefined;
  const show_empty_flows = input.paintedConfirmed && (!has_root_err && input.visibleChannelCount === 0);
  const flow_pane_bounded = input.orderedUnifiedCount > 6;
  const init_count = input.orderedUnifiedCount < input.desktopInitialRows ? input.orderedUnifiedCount : input.desktopInitialRows;
  return new _M0TP37xmatrix8web__mbt23workspace__view__models19WvmSidebarViewState(is_maintainer, painted_ready, show_skeleton_active, show_flow_error, flow_error_message, has_root_err, !has_root_err, show_empty_flows, flow_pane_bounded, init_count < 0 ? 0 : init_count);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__clamp__channel__context__menu__point(input) {
  const raw_x = input.isPointerEvent && input.clientX > 0 ? input.clientX : input.rectLeft + 24;
  const raw_y = input.isPointerEvent && input.clientX > 0 ? input.clientY : input.rectTop + input.rectHeight + 4;
  const max_x = input.viewportWidth - 232;
  const max_y = input.viewportHeight - 112;
  return new _M0TP37xmatrix8web__mbt23workspace__view__models19WvmContextMenuPoint(_M0FP37xmatrix8web__mbt23workspace__view__models18wvm__clamp__double(raw_x, 8, max_x), _M0FP37xmatrix8web__mbt23workspace__view__models18wvm__clamp__double(raw_y, 8, max_y));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__build__channel__context__menu__model(channel_title, waits_on_reader, copy_state) {
  const copy_label = copy_state === "copied" ? "Copied" : copy_state === "failed" ? "Copy failed" : "Copy channel link";
  return new _M0TP37xmatrix8web__mbt23workspace__view__models26WvmChannelContextMenuModel(`Channel actions for ${channel_title}`, waits_on_reader, copy_label, copy_state === "copied" ? "check" : "copy", copy_state === "failed", `#${channel_title}`);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__build__create__button__title(label, shortcut_label) {
  if (shortcut_label === undefined) {
    return label;
  } else {
    const _Some = shortcut_label;
    const _s = _Some;
    return _s.length > 0 ? `${label} (${_s})` : label;
  }
}
function _M0FP37xmatrix8web__mbt23workspace__view__models40wvm__build__space__switcher__view__model(spaces, current_space_id, renaming_space_id, has_open_in_own_window, is_mac_platform) {
  const _bind = [];
  const counts = _M0MPB3Map3MapGsiE(new _M0TPB9ArrayViewGUsiEE(_bind, 0, 0), undefined);
  let current_space = undefined;
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < spaces.length) {
      const sp = i >>> 0 < spaces.length ? spaces[i] : $oob();
      const key = _M0FP37xmatrix8web__mbt23workspace__view__models17wvm__ascii__lower(_M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(sp.name));
      const _bind$2 = _M0MPB3Map3getGsiE(counts, key);
      let prev;
      if (_bind$2 === undefined) {
        prev = 0;
      } else {
        const _Some = _bind$2;
        prev = _Some;
      }
      _M0MPB3Map3setGsiE(counts, key, prev + 1 | 0);
      if (current_space_id === undefined) {
      } else {
        const _Some = current_space_id;
        const _cid = _Some;
        if (sp.id === _cid) {
          current_space = sp;
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  const has_current_id = _M0FP37xmatrix8web__mbt23workspace__view__models20wvm__opt__non__empty(current_space_id);
  let current_space_pending;
  if (has_current_id) {
    const _bind$2 = current_space;
    current_space_pending = _bind$2 === undefined;
  } else {
    current_space_pending = false;
  }
  const _bind$2 = current_space;
  let renaming_current;
  if (_bind$2 === undefined) {
    renaming_current = false;
  } else {
    const _Some = _bind$2;
    const _cs = _Some;
    if (renaming_space_id === undefined) {
      renaming_current = false;
    } else {
      const _Some$2 = renaming_space_id;
      const _rid = _Some$2;
      renaming_current = _cs.id === _rid;
    }
  }
  const _bind$3 = current_space;
  const show_default_icon = _bind$3 === undefined ? !current_space_pending : false;
  const _bind$4 = current_space;
  let header_name;
  if (_bind$4 === undefined) {
    header_name = "xMatrix";
  } else {
    const _Some = _bind$4;
    const _cs = _Some;
    header_name = _cs.name.length > 0 ? _cs.name : "xMatrix";
  }
  const trigger_aria = current_space_pending ? _M0FP37xmatrix8web__mbt23workspace__view__models40wvm__build__space__switcher__view__modelN6constrS743 : undefined;
  let window_hint;
  if (has_open_in_own_window) {
    const mod_key = is_mac_platform ? "⌘" : "Ctrl";
    window_hint = ` · ${mod_key}-click opens it in a new window`;
  } else {
    window_hint = "";
  }
  const rows = new _M0TPB5ArrayGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE([], 0);
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < spaces.length) {
      const sp = i >>> 0 < spaces.length ? spaces[i] : $oob();
      let selected;
      if (current_space_id === undefined) {
        selected = false;
      } else {
        const _Some = current_space_id;
        const _cid = _Some;
        selected = sp.id === _cid;
      }
      const key = _M0FP37xmatrix8web__mbt23workspace__view__models17wvm__ascii__lower(_M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(sp.name));
      const _bind$5 = _M0MPB3Map3getGsiE(counts, key);
      let dup;
      if (_bind$5 === undefined) {
        dup = false;
      } else {
        const _Some = _bind$5;
        const _c = _Some;
        dup = _c > 1;
      }
      const member_label = `${_M0MPC13int3Int18to__string_2einner(sp.memberCount, 10)} member${sp.memberCount === 1 ? "" : "s"}`;
      const disamb = dup ? ` · ${sp.disambiguatorId}` : "";
      const detail = `${member_label} · ${sp.roleLabel} · owner ${sp.ownerLabel}`;
      _M0MPC15array5Array4pushGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(rows, new _M0TP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModel(sp.id, selected, dup, member_label, `${member_label}${disamb}`, `${sp.name} · ${detail}${window_hint}`));
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return new _M0TP37xmatrix8web__mbt23workspace__view__models25WvmSpaceSwitcherViewModel(current_space_pending, renaming_current, show_default_icon, header_name, trigger_aria, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(rows.buf, 0, rows.len)));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__validate__space__rename(has_current_space, current_name, draft_name, renaming_current_space) {
  if (!has_current_space || renaming_current_space) {
    return _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__validate__space__renameN6recordS794;
  }
  const trimmed = _M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(draft_name);
  if (trimmed.length === 0 || trimmed === current_name) {
    return _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__validate__space__renameN6recordS795;
  }
  return new _M0TP37xmatrix8web__mbt23workspace__view__models24WvmSpaceRenameValidation(true, trimmed, false);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models36wvm__plan__space__row__click__action(has_open_in_own_window, meta_key, ctrl_key) {
  return has_open_in_own_window && (meta_key || ctrl_key) ? "open_window" : "select";
}
function _M0FP37xmatrix8web__mbt23workspace__view__models40wvm__build__channel__second__line__model(attention_count, has_mention, badge_count, human_member_count, avatar_item_count) {
  const effective = attention_count > 0 ? attention_count : has_mention ? (badge_count > 1 ? badge_count : 1) : 0;
  return new _M0TP37xmatrix8web__mbt23workspace__view__models25WvmChannelSecondLineModel(effective, human_member_count > 0 || avatar_item_count > 0, effective > 0);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models37wvm__build__channel__nav__item__model(input) {
  const pin_label = input.isPinnedRoot ? `Unpin #${input.channelTitle}` : `Pin #${input.channelTitle}`;
  const badge_title = input.hasUnreadMention ? `Unread mention in #${input.channelTitle}` : `Unread messages in #${input.channelTitle}`;
  return new _M0TP37xmatrix8web__mbt23workspace__view__models22WvmChannelNavItemModel(pin_label, badge_title, `Done with #${input.channelTitle}`, input.unifiedDesktop && input.waitsOnReader, input.unifiedDesktop && (input.isPinnedRoot && !input.waitsOnReader), !input.unifiedDesktop, input.unifiedDesktop && input.linkedPeer, input.unifiedDesktop && input.waitsOnReader, input.unifiedDesktop && (!input.waitsOnReader && input.agentWorking), !input.active && input.isPinnedRoot, input.unifiedDesktop && input.pinnedSectionEnd, input.unifiedDesktop && input.waitsOnReader, input.unifiedDesktop && input.linkedPeer);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__mobile__pointer__exceeded__tolerance(dx, dy, tolerance) {
  return (dx < 0 ? -dx : dx) > tolerance || (dy < 0 ? -dy : dy) > tolerance;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models35wvm__classify__mobile__row__keydown(key, shift_key, inside_action) {
  if (inside_action) {
    return "ignore";
  }
  if (key === "ContextMenu" || shift_key && key === "F10") {
    return "open_actions";
  }
  if (key === "Enter" || key === " ") {
    return "open";
  }
  return "ignore";
}
function _M0FP37xmatrix8web__mbt23workspace__view__models42wvm__build__mobile__inline__actions__model(channel_title, pinned, has_mark_done, copy_state) {
  const items = new _M0TPB5ArrayGRP37xmatrix8web__mbt23workspace__view__models25WvmMobileInlineActionItemE([], 0);
  if (has_mark_done) {
    _M0MPC15array5Array4pushGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(items, _M0FP37xmatrix8web__mbt23workspace__view__models42wvm__build__mobile__inline__actions__modelN6recordS819);
  }
  _M0MPC15array5Array4pushGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(items, new _M0TP37xmatrix8web__mbt23workspace__view__models25WvmMobileInlineActionItem("pin", pinned ? "pin_off" : "pin", pinned ? "Unpin channel" : "Pin channel", false));
  const copy_label = copy_state === "copied" ? "Link copied" : copy_state === "failed" ? "Copy failed — try again" : "Copy channel link";
  _M0MPC15array5Array4pushGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(items, new _M0TP37xmatrix8web__mbt23workspace__view__models25WvmMobileInlineActionItem("copy-link", copy_state === "copied" ? "check" : "copy", copy_label, copy_state === "failed"));
  return new _M0TP37xmatrix8web__mbt23workspace__view__models27WvmMobileInlineActionsModel(`Channel actions for ${channel_title}`, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt23workspace__view__models25WvmMobileInlineActionItemE(items.buf, 0, items.len)));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models44wvm__should__show__mobile__channel__skeleton(painted_confirmed, conversation_count, page_loading, pins_ready) {
  return !painted_confirmed && (conversation_count === 0 && (page_loading || !pins_ready));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models39wvm__resolve__mobile__row__badge__count(same_channel, has_baseline_ready, listed_badge_count, computed_unread, attention_unread) {
  return same_channel || !has_baseline_ready ? listed_badge_count : computed_unread >= attention_unread ? computed_unread : attention_unread;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__should__start__long__press(is_primary, pointer_type, button) {
  return is_primary && !(pointer_type === "mouse" && button !== 0);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__build__mobile__row__model(channel_title, has_mention) {
  return new _M0TP37xmatrix8web__mbt23workspace__view__models17WvmMobileRowModel(`Open #${channel_title}`, has_mention ? "Unread mention" : "Unread messages");
}
function _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__derive__mobile__channel__list__state(input) {
  const skeleton_input = !input.paintedConfirmed && (input.conversationCount === 0 && (input.pageLoading || !input.pinsReady));
  const show_overview = !input.showChannelSkeleton && !input.hasPageError;
  const show_empty = input.paintedConfirmed && (!input.hasPageError && input.conversationCount === 0);
  const show_earlier_toggle = input.foldedCount > 0;
  const earlier_label = `Earlier flows (${_M0MPC13int3Int18to__string_2einner(input.foldedCount, 10)})`;
  const show_earlier_collapse = input.earlierFlowsOpen && input.conversationCount > input.mobileRecentVisibleLimit;
  return new _M0TP37xmatrix8web__mbt23workspace__view__models25WvmMobileChannelListState(skeleton_input, show_overview, show_empty, show_earlier_toggle, earlier_label, show_earlier_collapse);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__plan__startup__shell__layout(input) {
  let is_tool;
  const _p = input.view;
  const _p$2 = "messages";
  if (!(_p === _p$2)) {
    const _p$3 = input.view;
    const _p$4 = "pages";
    is_tool = !(_p$3 === _p$4);
  } else {
    is_tool = false;
  }
  const mobile_title = input.view === "messages" ? "Workspace" : input.viewLabel;
  const _bind = input.desktopFrameClass;
  let show_win;
  if (_bind === undefined) {
    show_win = false;
  } else {
    const _Some = _bind;
    const _cls = _Some;
    show_win = _cls === "xmatrix-desktop-windows";
  }
  const mode = input.view === "messages" ? "messages" : input.view === "pages" ? "pages" : "tool";
  return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmStartupShellLayout(input.hidesDesktopSidebar, is_tool, mobile_title, show_win, mode);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__derive__active__nav__meta(input) {
  if (input.view === "messages") {
    if (input.composingConversation) {
      const custom = _M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(input.newConversationCustomName);
      return new _M0TP37xmatrix8web__mbt23workspace__view__models16WvmActiveNavMeta(custom.length > 0 ? custom : "New flow", "flow");
    }
    const _bind = input.selectedChannelTitle;
    if (_bind === undefined) {
      return new _M0TP37xmatrix8web__mbt23workspace__view__models16WvmActiveNavMeta(input.messagesViewLabel, "view");
    } else {
      const _Some = _bind;
      const _t = _Some;
      return new _M0TP37xmatrix8web__mbt23workspace__view__models16WvmActiveNavMeta(_t, "flow");
    }
  }
  if (input.view === "pages") {
    const _bind = input.selectedPageId;
    if (_bind === undefined) {
      return new _M0TP37xmatrix8web__mbt23workspace__view__models16WvmActiveNavMeta(input.overviewTitle, "overview");
    } else {
      const _Some = _bind;
      const _pid = _Some;
      if (_pid.length === 0 || _pid === input.overviewPageId) {
        return new _M0TP37xmatrix8web__mbt23workspace__view__models16WvmActiveNavMeta(input.overviewTitle, "overview");
      }
      if (_pid === input.dreamPageId) {
        return new _M0TP37xmatrix8web__mbt23workspace__view__models16WvmActiveNavMeta(input.dreamTitle, "page");
      }
      let pt;
      _L: {
        _L$2: {
          const _bind$2 = input.selectedPageTitle;
          if (_bind$2 === undefined) {
            break _L$2;
          } else {
            const _Some$2 = _bind$2;
            const _t = _Some$2;
            if (_t.length > 0) {
              pt = _t;
            } else {
              break _L$2;
            }
          }
          break _L;
        }
        pt = input.pagesViewLabel;
      }
      return new _M0TP37xmatrix8web__mbt23workspace__view__models16WvmActiveNavMeta(pt, "page");
    }
  }
  return new _M0TP37xmatrix8web__mbt23workspace__view__models16WvmActiveNavMeta(input.viewLabel, "view");
}
function _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__is__nav__route__settled(input) {
  const _p = input.view;
  const _p$2 = input.routeView;
  if (!(_p === _p$2)) {
    return false;
  }
  if (input.view === "messages" && !input.composingConversation) {
    const _bind = input.routeChannelId;
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _rcid = _Some;
      if (_rcid.length > 0) {
        const _bind$2 = input.selectedChannelId;
        if (_bind$2 === undefined) {
          return false;
        } else {
          const _Some$2 = _bind$2;
          const _scid = _Some$2;
          if (!(_scid === _rcid)) {
            return false;
          }
        }
      }
    }
  }
  if (input.view === "pages") {
    const matches_location = _M0IPC16option6OptionPB2Eq5equalGsE(input.selectedPageId, input.locationPageId);
    const _bind = input.selectedPageId;
    const _bind$2 = input.locationPageId;
    let is_default_overview;
    if (_bind === undefined) {
      is_default_overview = false;
    } else {
      const _Some = _bind;
      const _spid = _Some;
      if (_bind$2 === undefined) {
        is_default_overview = _spid === input.overviewPageId;
      } else {
        const _Some$2 = _bind$2;
        const _lpid = _Some$2;
        is_default_overview = _spid === input.overviewPageId && _lpid.length === 0;
      }
    }
    if (!matches_location && !is_default_overview) {
      return false;
    }
  }
  return true;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__plan__mobile__dock__state(input) {
  const _bind = input.bridgeClient;
  let client;
  if (_bind === undefined) {
    client = "";
  } else {
    const _Some = _bind;
    client = _Some;
  }
  const _bind$2 = input.bridgePlatform;
  let platform;
  if (_bind$2 === undefined) {
    platform = "";
  } else {
    const _Some = _bind$2;
    platform = _Some;
  }
  const is_ios = client === "ios" || platform === "ios";
  const mobile_dock_pager = input.isMobileViewport || (is_ios || (client === "android" || platform === "android"));
  const has_page_id = _M0FP37xmatrix8web__mbt23workspace__view__models20wvm__opt__non__empty(input.selectedPageId);
  const _bind$3 = input.selectedPageId;
  let is_overview_page;
  if (_bind$3 === undefined) {
    is_overview_page = false;
  } else {
    const _Some = _bind$3;
    const _pid = _Some;
    is_overview_page = _pid === input.overviewPageId;
  }
  const mobile_dock_view = input.isMobileViewport && (input.view === "pages" && is_overview_page) ? "messages" : input.dockTabView;
  const mobile_dock_slot = mobile_dock_view === "messages" ? 0 : input.dockTabIndex;
  const is_mobile_dock_view = input.view === "messages" || input.view === "more";
  const mobile_page_pushed = mobile_dock_pager && (input.view === "pages" && has_page_id);
  const covered_before_pages = input.view === "messages" && (input.hasSelectedChannel || input.composingConversation) || mobile_page_pushed;
  const phone_page_open = input.isMobileViewport && (input.view === "pages" && has_page_id);
  const phone_page_conversation = phone_page_open && input.hasSelectedChannel;
  const on_pushed = input.view === "messages" && (input.hasSelectedChannelId || input.composingConversation) || (phone_page_open || input.workspaceSearchOpen);
  const empty_migration = mobile_dock_pager && (input.view === "pages" && (input.isMobileViewport && (!has_page_id && (input.pageTreeEmpty && input.canMovePages))));
  const mobile_dock_covered = covered_before_pages || empty_migration;
  const tab_root_visible = !input.loading && (input.hasUser && !on_pushed);
  const dock_phase = input.loading ? (on_pushed ? "hydrated_pushed_screen" : "hydrated_loading") : on_pushed ? "hydrated_pushed_screen" : "hydrated_tab_root";
  const search_in_msg_col = !input.isMobileViewport && (!input.isCompanion && (!input.hasAgentConfigDialog && (input.view === "messages" && (input.hasSelectedChannel && !input.composingConversation))));
  const lt_channel = input.view === "messages" && !input.composingConversation;
  const lt_page = input.view === "pages" && (!phone_page_conversation && !input.hasPageFromOverview);
  const lt_free = input.isMobileViewport && (mobile_dock_pager && ((lt_channel || lt_page) && (!input.mobileChannelDetailsOpen && (!input.hasAgentConfigDialog && !input.searchSurfaceActive))));
  const lt_over_list = lt_free && (lt_channel ? input.hasSelectedChannel : has_page_id);
  const lt_list_showing = lt_free && (lt_channel ? !input.hasSelectedChannel : !has_page_id);
  const dock_tab_root_showing = input.isMobileViewport && (mobile_dock_pager && (!covered_before_pages && (!(input.view === "pages" && has_page_id) && (!input.hasAgentConfigDialog && (!input.searchSurfaceActive && input.isDockTabView)))));
  return new _M0TP37xmatrix8web__mbt23workspace__view__models18WvmMobileDockState(is_ios, mobile_dock_pager, mobile_dock_view, mobile_dock_slot, is_mobile_dock_view, mobile_page_pushed, covered_before_pages, empty_migration, mobile_dock_covered, phone_page_open, phone_page_conversation, on_pushed, tab_root_visible, dock_phase, search_in_msg_col, lt_channel, lt_page, lt_free, lt_over_list, lt_list_showing, dock_tab_root_showing);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__plan__change__dock__tab(input) {
  const _bind = input.selectedPageId;
  let is_overview;
  if (_bind === undefined) {
    is_overview = false;
  } else {
    const _Some = _bind;
    const _pid = _Some;
    is_overview = _pid === input.overviewPageId;
  }
  const has_page = _M0FP37xmatrix8web__mbt23workspace__view__models20wvm__opt__non__empty(input.selectedPageId);
  if (input.nextView === "messages") {
    if (input.currentView === "pages" && is_overview) {
      return _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__plan__change__dock__tabN6recordS916;
    }
    if (input.currentView === "messages" && input.composingConversation) {
      return _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__plan__change__dock__tabN6recordS917;
    }
    if (input.currentView === "messages" && input.hasSelectedChannelId) {
      return _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__plan__change__dock__tabN6recordS918;
    }
  }
  if (input.nextView === "pages" && (input.currentView === "pages" && has_page)) {
    if (is_overview) {
      return _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__plan__change__dock__tabN6recordS919;
    }
    return _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__plan__change__dock__tabN6recordS920;
  }
  const create_avail = input.nextView === "messages" && input.canCreateChannel || input.nextView === "pages";
  return new _M0TP37xmatrix8web__mbt23workspace__view__models20WvmChangeDockTabPlan("slide_or_change", input.composingConversation, true, create_avail, input.nextSlot !== input.currentSlot);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__plan__leave__page__action(selected_page_id, page_from_overview, is_mobile_viewport, overview_page_id) {
  if (selected_page_id === undefined) {
    return "close_page";
  } else {
    const _Some = selected_page_id;
    const _pid = _Some;
    if (_pid.length > 0) {
      _L: {
        if (page_from_overview === undefined) {
          break _L;
        } else {
          const _Some$2 = page_from_overview;
          const _from_id = _Some$2;
          if (_from_id === _pid) {
            return "open_overview_replace";
          } else {
            break _L;
          }
        }
      }
      return is_mobile_viewport && _pid === overview_page_id ? "close_page_to_flow" : "close_page";
    } else {
      return "close_page";
    }
  }
}
function _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__plan__mobile__back__action(input) {
  if (input.mobileChannelDetailsOpen) {
    return "close_details";
  } else {
    if (input.phonePageConversation) {
      return "close_page_conversation";
    } else {
      if (input.phonePageOpen) {
        return "leave_page";
      } else {
        if (input.view === "messages" && input.hasSelectedChannel) {
          return "back_to_channel_list";
        } else {
          if (input.isSplitToolView) {
            return "try_close_split_selection";
          } else {
            let _tmp;
            const _p = input.view;
            const _p$2 = "messages";
            if (!(_p === _p$2)) {
              let _tmp$2;
              const _p$3 = input.view;
              const _p$4 = "more";
              if (!(_p$3 === _p$4)) {
                _tmp$2 = input.isMoreTabView;
              } else {
                _tmp$2 = false;
              }
              _tmp = _tmp$2;
            } else {
              _tmp = false;
            }
            if (_tmp) {
              return "back_to_more";
            } else {
              return "unhandled";
            }
          }
        }
      }
    }
  }
}
function _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__resolve__opened__page__bar(phone_page_open, selected_page_id, selected_page_title, phone_page_conversation, page_from_overview, overview_page_id, overview_title, dream_page_id, dream_title) {
  if (!phone_page_open) {
    return undefined;
  }
  let pid;
  if (selected_page_id === undefined) {
    pid = "";
  } else {
    const _Some = selected_page_id;
    pid = _Some;
  }
  if (pid === overview_page_id) {
    return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmOpenedPageBarModel(undefined, overview_title, phone_page_conversation ? `Back to ${overview_title}` : "Back to flow");
  }
  if (pid === dream_page_id) {
    return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmOpenedPageBarModel(undefined, dream_title, phone_page_conversation ? `Back to ${dream_title}` : "Back to memory");
  }
  let title;
  if (selected_page_title === undefined) {
    title = "Page";
  } else {
    const _Some = selected_page_title;
    const _t = _Some;
    title = _t.length > 0 ? _t : "Page";
  }
  let back;
  _L: {
    _L$2: {
      if (page_from_overview === undefined) {
        break _L$2;
      } else {
        const _Some = page_from_overview;
        const _from_id = _Some;
        if (_from_id === pid && !phone_page_conversation) {
          back = `Back to ${overview_title}`;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    back = undefined;
  }
  return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmOpenedPageBarModel(selected_page_id, title, back);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models40wvm__plan__space__onboarding__visibility(input) {
  const channels_loaded = input.hasToken && (input.hasCurrentSpaceId && (!input.loadingWorkspace && (input.startupRootLoaded && !input.hasStartupRootError)));
  const catalog_pending = !channels_loaded && !input.hasStartupRootError;
  const keep_harness = input.installedEnablingAll || (input.bringingLocal || input.hasInstalledError && input.installedCandidateCount > 0);
  const agents_loaded = input.hasToken && (!input.loadingWorkspace && input.registrationSuccess);
  const resolving = input.view === "messages" && (!input.hasSelectedChannel && (input.hasRouteChannelId || catalog_pending && input.hasRouteKeyOrSelectedId));
  const empty_landing = !input.hasSelectedChannel && !resolving;
  const welcome_elig = input.hasToken && (channels_loaded && (agents_loaded && (input.spaceChannelCount === 0 && input.hasCurrentSpaceId)));
  const welcome_pending = welcome_elig && input.welcomeQueryPending;
  let show_setup;
  let _tmp;
  const _p = input.spaceAgentSetupKind;
  const _p$2 = "hidden";
  if (!(_p === _p$2)) {
    _tmp = true;
  } else {
    _tmp = keep_harness;
  }
  if (_tmp) {
    show_setup = empty_landing && !welcome_pending;
  } else {
    show_setup = false;
  }
  let show_first_task;
  if (!show_setup) {
    let _tmp$2;
    const _p$3 = input.spaceFirstTaskKind;
    const _p$4 = "hidden";
    if (!(_p$3 === _p$4)) {
      _tmp$2 = empty_landing;
    } else {
      _tmp$2 = false;
    }
    show_first_task = _tmp$2;
  } else {
    show_first_task = false;
  }
  const show_mobile_setup = input.isMobileViewport && (show_setup && (input.installedReady && input.installedCandidateCount > 0 || input.spaceAgentSetupKind === "no-local-machine" && input.spaceChannelCount === 0));
  const show_zero_space = input.spacesLoaded && (input.spaceCount === 0 && (!input.hasSelectedChannel && !input.composingConversation));
  return new _M0TP37xmatrix8web__mbt23workspace__view__models23WvmOnboardingVisibility(channels_loaded, catalog_pending, keep_harness, agents_loaded, resolving, empty_landing, welcome_elig, welcome_pending, show_setup, show_first_task, show_mobile_setup, show_zero_space);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__plan__voice__active__surface(input) {
  if (input.view === "pages" && !input.isSelectedPageVirtual) {
    const _bind = input.selectedPageId;
    if (_bind === undefined) {
    } else {
      const _Some = _bind;
      const _pid = _Some;
      if (_pid.length > 0) {
        const _bind$2 = input.selectedPageTitle;
        let title;
        if (_bind$2 === undefined) {
          title = "Page";
        } else {
          const _Some$2 = _bind$2;
          const _t = _Some$2;
          title = _t.length > 0 ? _t : "Page";
        }
        const _bind$3 = input.selectedPageAccessMode;
        let restricted;
        if (_bind$3 === undefined) {
          restricted = true;
        } else {
          const _Some$2 = _bind$3;
          const _m = _Some$2;
          const _p = "open";
          restricted = !(_m === _p);
        }
        return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmVoiceActiveSurface("page", _pid, title, restricted);
      }
    }
  }
  if (input.hasSelectedChannel) {
    const _bind = input.selectedChannelId;
    let _tmp;
    if (_bind === undefined) {
      _tmp = "";
    } else {
      const _Some = _bind;
      _tmp = _Some;
    }
    const _tmp$2 = _tmp;
    const _bind$2 = input.selectedChannelTitle;
    let _tmp$3;
    if (_bind$2 === undefined) {
      _tmp$3 = "";
    } else {
      const _Some = _bind$2;
      _tmp$3 = _Some;
    }
    const _tmp$4 = _tmp$3;
    const _bind$3 = input.selectedChannelMode;
    let _tmp$5;
    if (_bind$3 === undefined) {
      _tmp$5 = false;
    } else {
      const _Some = _bind$3;
      const _m = _Some;
      _tmp$5 = _m === "closed";
    }
    return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmVoiceActiveSurface("channel", _tmp$2, _tmp$4, _tmp$5);
  }
  const _bind = input.currentSpaceId;
  let _tmp;
  if (_bind === undefined) {
    _tmp = "";
  } else {
    const _Some = _bind;
    _tmp = _Some;
  }
  const _tmp$2 = _tmp;
  const _bind$2 = input.currentSpaceName;
  let _tmp$3;
  if (_bind$2 === undefined) {
    _tmp$3 = "Space";
  } else {
    const _Some = _bind$2;
    const _n = _Some;
    _tmp$3 = _n.length > 0 ? _n : "Space";
  }
  return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmVoiceActiveSurface("space", _tmp$2, _tmp$3, false);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__derive__overview__reg__row(input) {
  let blocked;
  if (input.activityState === "running") {
    _L: {
      _L$2: {
        const _bind = input.missingKind;
        if (_bind === undefined) {
          break _L$2;
        } else {
          const _Some = _bind;
          const _x = _Some;
          switch (_x) {
            case "unsupported": {
              blocked = _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__derive__overview__reg__rowN6constrS994;
              break;
            }
            case "missing": {
              blocked = _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__derive__overview__reg__rowN6constrS995;
              break;
            }
            default: {
              break _L$2;
            }
          }
        }
        break _L;
      }
      blocked = input.isSignedOut ? _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__derive__overview__reg__rowN6constrS993 : undefined;
    }
  } else {
    blocked = undefined;
  }
  let state;
  let working;
  let detail;
  _L: {
    if (blocked === undefined) {
      state = input.activityState;
      working = input.activityWorking;
      detail = input.activityLine;
      break _L;
    } else {
      const _Some = blocked;
      const _b = _Some;
      state = "attention";
      working = 0;
      detail = _b;
      break _L;
    }
  }
  let attention_brief;
  if (state === "attention") {
    if (blocked === undefined) {
      attention_brief = input.activityBrief;
    } else {
      const _Some = blocked;
      const _b = _Some;
      attention_brief = _b;
    }
  } else {
    attention_brief = undefined;
  }
  let online;
  if (input.hasLiveMachineOnline) {
    online = input.liveMachineOnline;
  } else {
    const _p = input.activityState;
    const _p$2 = "offline";
    online = !(_p === _p$2);
  }
  const _tmp = input.hasTightestUsage;
  const _tmp$2 = input.tightestUsagePercent;
  let _tmp$3;
  if (input.hasTightestUsage) {
    const _p = input.tightestUsageTone;
    const _p$2 = "green";
    _tmp$3 = !(_p === _p$2);
  } else {
    _tmp$3 = false;
  }
  return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmOverviewRegDerived(online, state, working, attention_brief, detail, _tmp, _tmp$2, _tmp$3);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models40wvm__build__issue__report__client__label(has_desktop_bridge, bridge_client, context_platform, bridge_platform, context_version, web_build_id) {
  if (!has_desktop_bridge) {
    return _M0FP37xmatrix8web__mbt23workspace__view__models21wvm__collapse__spaces(`web ${web_build_id}`);
  }
  let client;
  if (bridge_client === undefined) {
    client = "desktop";
  } else {
    const _Some = bridge_client;
    const _c = _Some;
    client = _c.length > 0 ? _c : "desktop";
  }
  let platform;
  _L: {
    _L$2: {
      if (context_platform === undefined) {
        break _L$2;
      } else {
        const _Some = context_platform;
        const _p = _Some;
        if (_p.length > 0) {
          platform = _p;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    if (bridge_platform === undefined) {
      platform = "";
    } else {
      const _Some = bridge_platform;
      platform = _Some;
    }
  }
  let version;
  if (context_version === undefined) {
    version = "";
  } else {
    const _Some = context_version;
    version = _Some;
  }
  return _M0FP37xmatrix8web__mbt23workspace__view__models21wvm__collapse__spaces(`${client} ${platform} ${version}`);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models39wvm__build__inline__mention__candidates(agents, members) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt23workspace__view__models19WvmMentionCandidateE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < agents.length) {
      const inst = i >>> 0 < agents.length ? agents[i] : $oob();
      const raw_base = _M0FP37xmatrix8web__mbt23workspace__view__models20wvm__opt__non__empty(inst.agentName) ? _M0FP37xmatrix8web__mbt23workspace__view__models17wvm__opt__trimmed(inst.agentName) : _M0FP37xmatrix8web__mbt23workspace__view__models20wvm__opt__non__empty(inst.label) ? _M0FP37xmatrix8web__mbt23workspace__view__models17wvm__opt__trimmed(inst.label) : _M0FP37xmatrix8web__mbt23workspace__view__models17wvm__opt__trimmed(inst.harness);
      const base = _M0FP37xmatrix8web__mbt23workspace__view__models23wvm__strip__leading__at(raw_base);
      const ordinal = _M0FP37xmatrix8web__mbt23workspace__view__models17wvm__opt__trimmed(inst.channelInstanceId);
      const name = base.length === 0 ? "" : ordinal.length === 0 || _M0FP37xmatrix8web__mbt23workspace__view__models15wvm__ends__with(base, `:${ordinal}`) ? base : `${base}:${ordinal}`;
      if (name.length > 0) {
        const key = `agent:${_M0FP37xmatrix8web__mbt23workspace__view__models17wvm__ascii__lower(name)}`;
        const _bind$2 = _M0MPB3Map3getGsbE(seen, key);
        if (_bind$2 === -1) {
          _M0MPB3Map3setGsbE(seen, key, true);
          let detail;
          _L: {
            _L$2: {
              const _bind$3 = inst.harness;
              if (_bind$3 === undefined) {
                break _L$2;
              } else {
                const _Some = _bind$3;
                const _h = _Some;
                if (_h.length > 0) {
                  detail = _h;
                } else {
                  break _L$2;
                }
              }
              break _L;
            }
            detail = undefined;
          }
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(out, new _M0TP37xmatrix8web__mbt23workspace__view__models19WvmMentionCandidate("agent", inst.id, name, name, detail, detail));
        }
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < members.length) {
      const m = i >>> 0 < members.length ? members[i] : $oob();
      const name = _M0FP37xmatrix8web__mbt23workspace__view__models20wvm__opt__non__empty(m.name) ? _M0FP37xmatrix8web__mbt23workspace__view__models17wvm__opt__trimmed(m.name) : _M0FP37xmatrix8web__mbt23workspace__view__models20wvm__opt__non__empty(m.handle) ? _M0FP37xmatrix8web__mbt23workspace__view__models17wvm__opt__trimmed(m.handle) : _M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(m.userId);
      if (name.length > 0) {
        const key = `user:${m.userId}`;
        const _bind$2 = _M0MPB3Map3getGsbE(seen, key);
        if (_bind$2 === -1) {
          _M0MPB3Map3setGsbE(seen, key, true);
          let handle_src;
          _L: {
            _L$2: {
              const _bind$3 = m.handle;
              if (_bind$3 === undefined) {
                break _L$2;
              } else {
                const _Some = _bind$3;
                const _h = _Some;
                if (_h.length > 0) {
                  handle_src = _h;
                } else {
                  break _L$2;
                }
              }
              break _L;
            }
            handle_src = name;
          }
          _M0MPC15array5Array4pushGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(out, new _M0TP37xmatrix8web__mbt23workspace__view__models19WvmMentionCandidate("user", m.userId, _M0FP37xmatrix8web__mbt23workspace__view__models14wvm__strip__ws(handle_src), name, undefined, undefined));
        }
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt23workspace__view__models19WvmMentionCandidateE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models29wvm__collect__own__web__pages(items, max_count) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt23workspace__view__models17WvmOwnWebPageItemE([], 0);
  let i = items.length - 1 | 0;
  while (true) {
    if (i >= 0 && out.len < max_count) {
      const _tmp = i;
      const item = _tmp >>> 0 < items.length ? items[_tmp] : $oob();
      if (item.isCurrentUser) {
        const _bind$2 = item.href;
        if (_bind$2 === undefined) {
        } else {
          const _Some = _bind$2;
          const _href = _Some;
          if (_href.length > 0) {
            const _bind$3 = _M0MPB3Map3getGsbE(seen, _href);
            if (_bind$3 === -1) {
              _M0MPB3Map3setGsbE(seen, _href, true);
              const _bind$4 = item.title;
              let _tmp$2;
              if (_bind$4 === undefined) {
                _tmp$2 = "";
              } else {
                const _Some$2 = _bind$4;
                _tmp$2 = _Some$2;
              }
              _M0MPC15array5Array4pushGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(out, new _M0TP37xmatrix8web__mbt23workspace__view__models17WvmOwnWebPageItem(_tmp$2, _href));
            }
          }
        }
      }
      i = i - 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt23workspace__view__models17WvmOwnWebPageItemE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models40wvm__plan__conversation__surface__layout(input) {
  const is_main = input.placement === "main";
  const can_dock = !input.isCompanion && (is_main && input.isDesktopDetailsRailViewport);
  const is_draft = is_main && input.isMainDraftChannel;
  const showing_history = !input.isCompanion && (is_main && (!is_draft && (input.channelHistoryOpen && (input.hasSelectedChannel && input.hasToken))));
  const awaiting = is_main && (!input.isCompanion && (!is_draft && input.resolvingConversation));
  const reserve_rail = !input.isCompanion && (is_main && (!can_dock && (!input.mobileChannelDetailsOpen && (is_draft || (input.hasSelectedChannel || awaiting)))));
  const fallback_new_flow = input.welcomeLocale === "zh" ? "新建 Flow" : "New flow";
  const draft_heading = _M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(input.newConversationTitleBody).length > 0 ? input.automaticDraftTitle : fallback_new_flow;
  const custom_name = _M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(input.newConversationCustomName);
  const top_bar_draft_title = custom_name.length > 0 ? custom_name : draft_heading;
  const draft_mode_label = input.newConversationMode === "closed" ? "Closed: only people you add can see it" : "Open: everyone in the Space can see it";
  const has_bottom_dock = !is_draft && input.channelHasPendingApprovals || input.hasSpaceAllowanceNotice;
  const anim_active = !input.mobileChannelDetailsOpen && (!input.isMobileViewport || (!is_main || (input.hasSelectedChannel || is_draft)));
  let standalone_dream_err;
  if (input.hasDreamActionError) {
    let _tmp;
    if (!input.hasSelectedChannel) {
      _tmp = true;
    } else {
      let _tmp$2;
      if (!input.isSpaceDreamChannel) {
        _tmp$2 = true;
      } else {
        const _p = input.view;
        const _p$2 = "messages";
        _tmp$2 = !(_p === _p$2);
      }
      _tmp = _tmp$2;
    }
    standalone_dream_err = _tmp;
  } else {
    standalone_dream_err = false;
  }
  let show_main_tool;
  if (!input.isCompanion) {
    let _tmp;
    if (input.hasAgentConfigDialog) {
      _tmp = true;
    } else {
      let _tmp$2;
      let _tmp$3;
      const _p = input.view;
      const _p$2 = "messages";
      if (!(_p === _p$2)) {
        const _p$3 = input.view;
        const _p$4 = "pages";
        _tmp$3 = !(_p$3 === _p$4);
      } else {
        _tmp$3 = false;
      }
      if (_tmp$3) {
        _tmp$2 = true;
      } else {
        _tmp$2 = input.view === "messages" && (!input.isMainDraftChannel && (input.showSpaceAgentSetup || input.showSpaceFirstTask));
      }
      _tmp = _tmp$2;
    }
    show_main_tool = _tmp;
  } else {
    show_main_tool = false;
  }
  const _bind = input.desktopFrameClass;
  let show_win_caption;
  if (_bind === undefined) {
    show_win_caption = false;
  } else {
    const _Some = _bind;
    const _cls = _Some;
    show_win_caption = _cls === "xmatrix-desktop-windows";
  }
  let desktop_overview_selected;
  if (input.view === "pages") {
    const _bind$2 = input.selectedPageId;
    let _tmp;
    if (_bind$2 === undefined) {
      _tmp = true;
    } else {
      const _Some = _bind$2;
      const _pid = _Some;
      _tmp = _pid === input.overviewPageId;
    }
    desktop_overview_selected = _tmp;
  } else {
    desktop_overview_selected = false;
  }
  const show_desktop_om = !input.isMobileViewport && (input.view === "messages" || input.view === "pages");
  return new _M0TP37xmatrix8web__mbt23workspace__view__models28WvmConversationSurfaceLayout(can_dock, is_draft, showing_history, awaiting, reserve_rail, draft_heading, draft_mode_label, top_bar_draft_title, has_bottom_dock, anim_active, standalone_dream_err, show_main_tool, show_win_caption, desktop_overview_selected, show_desktop_om);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__plan__channel__permissions(input) {
  const is_admin = _M0FP37xmatrix8web__mbt23workspace__view__models20wvm__is__admin__role(input.spaceRole);
  let can_edit_space;
  if (input.hasCurrentSpace) {
    const _bind = input.spaceRole;
    let _tmp;
    if (_bind === undefined) {
      _tmp = true;
    } else {
      const _Some = _bind;
      const _r = _Some;
      const _p = "viewer";
      _tmp = !(_r === _p);
    }
    can_edit_space = _tmp;
  } else {
    can_edit_space = false;
  }
  const _bind = input.channelCreatedBy;
  let is_creator;
  if (_bind === undefined) {
    is_creator = false;
  } else {
    const _Some = _bind;
    const _c = _Some;
    is_creator = _c === input.currentUserId && input.currentUserId.length > 0;
  }
  const is_main = input.placement === "main";
  const desktop_dream_ok = input.canUseSelectedChannel && (!input.isMobileViewport && (is_main && input.isSpaceDreamChannel));
  const mobile_dream_ok = input.isMobileViewport && (input.hasSelectedChannel && input.isSpaceDreamChannel);
  return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmChannelPermissions(is_admin, can_edit_space, input.hasCurrentSpace && is_admin, can_edit_space && input.hasSelectedChannel, input.hasCurrentSpace && (input.hasSelectedChannel && (is_creator || is_admin)), input.canUseSelectedChannel && (is_main && input.hasToken), desktop_dream_ok, desktop_dream_ok && input.hasToken, mobile_dream_ok, mobile_dream_ok && input.hasToken);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__is__new__flow__shortcut(default_prevented, is_composing, meta_key, ctrl_key, shift_key, alt_key, key) {
  return !default_prevented && (!is_composing && ((meta_key || ctrl_key) && (!shift_key && (!alt_key && _M0FP37xmatrix8web__mbt23workspace__view__models17wvm__ascii__lower(key) === "n"))));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models36wvm__plan__editor__preload__schedule(composing_conversation, startup_background_ready, has_selected_channel_id, timeline_loading, is_mobile_viewport) {
  if (composing_conversation) {
    return _M0FP37xmatrix8web__mbt23workspace__view__models36wvm__plan__editor__preload__scheduleN6recordS1117;
  }
  if (startup_background_ready && (has_selected_channel_id && !timeline_loading)) {
    return _M0FP37xmatrix8web__mbt23workspace__view__models36wvm__plan__editor__preload__scheduleN6recordS1118;
  }
  if (!startup_background_ready || (has_selected_channel_id && timeline_loading || is_mobile_viewport)) {
    return _M0FP37xmatrix8web__mbt23workspace__view__models36wvm__plan__editor__preload__scheduleN6recordS1119;
  }
  return _M0FP37xmatrix8web__mbt23workspace__view__models36wvm__plan__editor__preload__scheduleN6recordS1120;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models37wvm__plan__startup__report__delay__ms(has_selected_channel_id, resolving_conversation, timeline_loading, has_history_error, settle_ms) {
  const waiting_for_body = (has_selected_channel_id || resolving_conversation) && (timeline_loading && !has_history_error);
  return waiting_for_body ? 20000 : settle_ms;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models39wvm__resolve__ios__native__active__view(pending_view, is_mobile_viewport, view, selected_page_id, overview_page_id, is_fleet_view) {
  _L: {
    if (pending_view === undefined) {
      break _L;
    } else {
      const _Some = pending_view;
      const _pv = _Some;
      if (_pv.length > 0) {
        return _pv;
      } else {
        break _L;
      }
    }
  }
  if (is_mobile_viewport && view === "pages") {
    _L$2: {
      if (selected_page_id === undefined) {
        break _L$2;
      } else {
        const _Some = selected_page_id;
        const _pid = _Some;
        if (_pid === overview_page_id) {
          return "messages";
        } else {
          break _L$2;
        }
      }
    }
    return is_fleet_view ? "status" : view;
  } else {
    return is_fleet_view ? "status" : view;
  }
}
function _M0FP37xmatrix8web__mbt23workspace__view__models37wvm__should__offer__create__for__view(target_view, can_create_channel) {
  return (target_view === "messages" || target_view === "pages") && can_create_channel;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__derive__catalog__load__state(has_token, has_current_space_id, loading_workspace, startup_root_loaded, has_startup_root_error) {
  const channels_loaded = has_token && (has_current_space_id && (!loading_workspace && (startup_root_loaded && !has_startup_root_error)));
  return new _M0TP37xmatrix8web__mbt23workspace__view__models19WvmCatalogLoadState(channels_loaded, !channels_loaded && !has_startup_root_error);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models34wvm__derive__harness__setup__flags(has_token, loading_workspace, registration_success, installed_enabling_all, bringing_local, has_installed_error, installed_candidate_count) {
  return new _M0TP37xmatrix8web__mbt23workspace__view__models20WvmHarnessSetupFlags(installed_enabling_all || (bringing_local || has_installed_error && installed_candidate_count > 0), has_token && (!loading_workspace && registration_success));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models29wvm__is__workspace__app__path(pathname) {
  return pathname === "/app" || (_M0FP37xmatrix8web__mbt23workspace__view__models17wvm__starts__with(pathname, "/app/") || (pathname === "/workspace" || _M0FP37xmatrix8web__mbt23workspace__view__models17wvm__starts__with(pathname, "/workspace/")));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__has__page__section__focus(block_id, has_from, focus_text_count, has_initial_mode) {
  return _M0FP37xmatrix8web__mbt23workspace__view__models20wvm__opt__non__empty(block_id) || (has_from || (focus_text_count > 0 || has_initial_mode));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models34wvm__resolve__tool__surface__views(view, dock_tab, is_fleet) {
  const main_tool = view === "messages" || view === "pages" ? "more" : view;
  const status_tool = is_fleet ? view : "status";
  let more_tool;
  let _tmp;
  if (dock_tab === "more") {
    let _tmp$2;
    const _p = "pages";
    if (!(view === _p)) {
      const _p$2 = "messages";
      _tmp$2 = !(view === _p$2);
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  } else {
    _tmp = false;
  }
  if (_tmp) {
    more_tool = view;
  } else {
    more_tool = "more";
  }
  return [main_tool, status_tool, more_tool];
}
function _M0FP37xmatrix8web__mbt23workspace__view__models32wvm__plan__timeline__tail__state(input) {
  const timeline_loading = input.awaitingOpeningMemory || (input.resolvingConversation || (input.loadingWorkspace && !(input.hasSelectedChannel && input.timelineLength > 0) || (!input.hasSelectedChannel && (input.channelCount === 0 && input.catalogPending) || (input.hasSelectedChannelId && (!input.hasSelectedChannel && input.catalogPending) || input.hasSelectedChannel && (!input.hasHistoryError && ((input.loadingHistory || !input.historyRenderAuthorized) && input.timelineLength === 0))))));
  const desktop_tail_has_history = input.renderableHistoryLength > 0 || (input.timelineLength > 0 || input.hasThreadRootMessage);
  const main_desktop_eligible = !input.isMobileViewport && (!input.isCompanion && (input.view === "messages" && (input.hasActiveSurfaceChannel && (!input.showSpaceAgentSetup && !input.showSpaceFirstTask))));
  const is_draft_target = input.surfaceKind === "draft_new_flow";
  const is_adopted = input.surfaceKind === "adopted_new_flow";
  const unified_doc_tail = is_draft_target || input.hasActiveSurfaceChannel && (!input.showSpaceAgentSetup && !input.showSpaceFirstTask);
  const continuous_end = input.isMobileViewport && (input.hasActiveSurfaceChannel && (input.canUseSelectedChannel && (!input.isInlinePopover && ((!timeline_loading || desktop_tail_has_history) && !input.inlineInsertOpen))));
  const show_tail_slot = unified_doc_tail && (continuous_end || (input.unifiedTailDraftOpen || (is_draft_target || is_adopted)));
  const auto_focus = input.isInlinePopover || input.workspaceSearchOpen ? false : is_draft_target || !input.isMobileViewport && !desktop_tail_has_history ? !input.isMobileViewport : input.hasActiveTailDraft;
  const aria_label = is_draft_target ? "What should happen" : "Write in document";
  const placeholder = is_draft_target && !input.isInlinePopover ? undefined : _M0FP37xmatrix8web__mbt23workspace__view__models32wvm__plan__timeline__tail__stateN6constrS1170;
  const show_rotating = is_draft_target && !input.isInlinePopover;
  let inline_mounted;
  if (input.isInlinePopover) {
    let _tmp;
    if (show_tail_slot) {
      const _p = input.surfaceKind;
      const _p$2 = "empty";
      _tmp = !(_p === _p$2);
    } else {
      _tmp = false;
    }
    inline_mounted = _tmp;
  } else {
    inline_mounted = false;
  }
  return new _M0TP37xmatrix8web__mbt23workspace__view__models20WvmTimelineTailState(timeline_loading, desktop_tail_has_history, main_desktop_eligible, unified_doc_tail, continuous_end, show_tail_slot, auto_focus, aria_label, placeholder, show_rotating, inline_mounted);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models35wvm__plan__compose__mention__insert(existing_body, mention) {
  const token = _M0FP37xmatrix8web__mbt23workspace__view__models17wvm__starts__with(mention, "@") ? mention : `@${mention}`;
  const trimmed = _M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(existing_body);
  const next = trimmed.length === 0 ? `${token} ` : _M0FP37xmatrix8web__mbt23workspace__view__models19wvm__ends__with__ws(existing_body) ? `${existing_body}${token} ` : `${existing_body} ${token} `;
  return new _M0TP37xmatrix8web__mbt23workspace__view__models22WvmComposeInsertResult(next, trimmed.length > 0);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models35wvm__plan__prefill__command__insert(existing_body, command_prefix) {
  const has_existing = _M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(existing_body).length > 0;
  const next = !has_existing ? command_prefix : _M0FP37xmatrix8web__mbt23workspace__view__models15wvm__ends__with(existing_body, "\n") ? `${existing_body}${command_prefix}` : `${existing_body}\n${command_prefix}`;
  return new _M0TP37xmatrix8web__mbt23workspace__view__models22WvmComposeInsertResult(next, has_existing);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__plan__channel__tail__keydown(default_prevented, meta_key, ctrl_key, alt_key, is_composing, key, should_ignore_target) {
  if (default_prevented || (meta_key || (ctrl_key || (alt_key || should_ignore_target)))) {
    return "ignore";
  }
  const is_ime = is_composing || key === "Process";
  let is_printable;
  if (key.length === 1) {
    const _p = " ";
    is_printable = !(key === _p);
  } else {
    is_printable = false;
  }
  return is_printable ? "open_printable" : is_ime ? "open_ime" : "ignore";
}
function _M0FP37xmatrix8web__mbt23workspace__view__models43wvm__should__bump__inline__popover__editing(key, meta_key, ctrl_key, alt_key, inside_live_editor) {
  const _p = "Escape";
  if (!(key === _p)) {
    let _tmp;
    const _p$2 = "Tab";
    if (!(key === _p$2)) {
      _tmp = !meta_key && (!ctrl_key && (!alt_key && inside_live_editor));
    } else {
      _tmp = false;
    }
    return _tmp;
  } else {
    return false;
  }
}
function _M0FP37xmatrix8web__mbt23workspace__view__models50wvm__should__minimize__inline__popover__on__escape(key, default_prevented, meta_key, ctrl_key, alt_key, inside_overlay, inside_live_editor, live_editor_text) {
  let _tmp;
  const _p = "Escape";
  if (!(key === _p)) {
    _tmp = true;
  } else {
    _tmp = default_prevented || (meta_key || (ctrl_key || (alt_key || inside_overlay)));
  }
  if (_tmp) {
    return false;
  }
  if (inside_live_editor && _M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(live_editor_text).length > 0) {
    return false;
  }
  return true;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models23wvm__plan__stage__quote(input) {
  const has_active_same_session = input.isDraft ? input.hasTypedText || input.hasBoundBlockId : input.hasChannelId && (input.hasBoundBlockId && input.boundMatchesLastRowOrNoLastRow || input.hasTypedText);
  if (has_active_same_session) {
    const _bind = input.previousPosition;
    let prev_is_before;
    if (_bind === undefined) {
      prev_is_before = false;
    } else {
      const _Some = _bind;
      const _p = _Some;
      prev_is_before = _p === "before";
    }
    return new _M0TP37xmatrix8web__mbt23workspace__view__models17WvmStageQuotePlan("after", prev_is_before && input.hasTypedText, false, true);
  }
  const need_open_tail = input.hasChannelId && (input.canUseSelectedChannel && (!input.tailDraftMatchesChannel || input.hasSuppressedTailClientIds));
  const scroll_bottom = input.hasChannelId && (input.canUseSelectedChannel && !need_open_tail);
  return new _M0TP37xmatrix8web__mbt23workspace__view__models17WvmStageQuotePlan("before", false, need_open_tail, scroll_bottom);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models25wvm__plan__unstage__quote(input) {
  if (input.soft) {
    if (input.hasBoundBlock) {
      return _M0FP37xmatrix8web__mbt23workspace__view__models25wvm__plan__unstage__quoteN6recordS1224;
    }
    return new _M0TP37xmatrix8web__mbt23workspace__view__models19WvmUnstageQuotePlan(true, false, false, input.isDraft && !input.hasTypedText, !input.isDraft && (input.hasChannelId && !input.hasTypedText));
  }
  if (input.hasBoundBlock) {
    return new _M0TP37xmatrix8web__mbt23workspace__view__models19WvmUnstageQuotePlan(true, true, input.hasChannelId, false, false);
  }
  return new _M0TP37xmatrix8web__mbt23workspace__view__models19WvmUnstageQuotePlan(true, false, false, input.isDraft && !input.hasTypedText, !input.isDraft && (input.hasChannelId && !input.hasTypedText));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models34wvm__update__inline__quote__follow(prev_follow, is_near_bottom, current_scroll_top, last_scroll_top, ms_since_user_gesture) {
  return is_near_bottom ? true : current_scroll_top < last_scroll_top - 2 && ms_since_user_gesture < 600 ? false : prev_follow;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__plan__inline__height__report(natural_height, last_reported, has_staged_quote, follow_quote, scroll_height, scroll_top, client_height) {
  const diff = natural_height - last_reported | 0;
  const abs_diff = diff < 0 ? -diff | 0 : diff;
  const should_report = natural_height > 0 && abs_diff >= 2;
  const should_scroll = has_staged_quote && (follow_quote && scroll_height > scroll_top + client_height + 1);
  return new _M0TP37xmatrix8web__mbt23workspace__view__models25WvmInlineHeightReportPlan(should_report, should_scroll);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models38wvm__plan__draft__first__save__failure(has_committed_id, silent_pending, has_described_error, requires_sign_in, retryable, first_save_failure) {
  if (has_committed_id || !silent_pending) {
    return _M0FP37xmatrix8web__mbt23workspace__view__models38wvm__plan__draft__first__save__failureN6recordS1242;
  }
  if (has_described_error && (requires_sign_in || !retryable)) {
    return _M0FP37xmatrix8web__mbt23workspace__view__models38wvm__plan__draft__first__save__failureN6recordS1243;
  }
  let msg;
  if (first_save_failure === undefined) {
    msg = "Press ⌘/Ctrl+Enter to retry the first save.";
  } else {
    const _Some = first_save_failure;
    const _f = _Some;
    msg = _f.length > 0 ? `${_f} Press ⌘/Ctrl+Enter to retry the first save.` : "Press ⌘/Ctrl+Enter to retry the first save.";
  }
  return new _M0TP37xmatrix8web__mbt23workspace__view__models23WvmFirstSaveFailurePlan("throw_user_facing", msg);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__plan__channel__media__intake__active(view, has_selected_channel, can_use_selected_channel, composing_conversation, timeline_loading, is_main_draft_channel, has_current_space, has_token, workspace_search_open, has_deleting_channel) {
  return view === "messages" && ((has_selected_channel && (can_use_selected_channel && (!composing_conversation && !timeline_loading)) || is_main_draft_channel && (has_current_space && has_token)) && (!workspace_search_open && !has_deleting_channel));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models42wvm__resolve__bound__tail__target__channel(mapped_channel_id, created_channel_id, selected_channel_id) {
  _L: {
    if (mapped_channel_id === undefined) {
      break _L;
    } else {
      const _Some = mapped_channel_id;
      const _id = _Some;
      if (_id.length > 0) {
        return _id;
      } else {
        break _L;
      }
    }
  }
  _L$2: {
    if (created_channel_id === undefined) {
      break _L$2;
    } else {
      const _Some = created_channel_id;
      const _id = _Some;
      if (_id.length > 0) {
        return _id;
      } else {
        break _L$2;
      }
    }
  }
  return selected_channel_id;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__plan__inline__outbox__change(full_body, has_bound_channel, has_current_space_id) {
  return _M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(full_body).length === 0 ? "clear" : has_bound_channel ? "register_bound" : has_current_space_id ? "register_draft" : "noop";
}
function _M0FP37xmatrix8web__mbt23workspace__view__models45wvm__should__suppress__inline__tail__presence(is_inline_popover, inline_engaged, has_staged_lead_markdown, has_bound_block_id) {
  return is_inline_popover && (!inline_engaged || has_staged_lead_markdown && !has_bound_block_id);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models29wvm__plan__drop__files__route(is_main_draft_channel, has_selected_channel, has_target_block_id) {
  return is_main_draft_channel ? "draft_flow" : has_selected_channel ? (has_target_block_id ? "try_block_edit" : "channel_tail") : "none";
}
function _M0FP37xmatrix8web__mbt23workspace__view__models37wvm__derive__timeline__loading__state(awaiting_opening_memory, resolving_conversation, loading_workspace, has_selected_channel, has_selected_channel_id, timeline_length, renderable_history_length, has_thread_root_message, channel_count, catalog_pending, has_history_error, loading_history, history_render_authorized, is_mobile_viewport, is_companion, view, has_active_surface_channel, show_space_agent_setup, show_space_first_task) {
  const timeline_loading = awaiting_opening_memory || (resolving_conversation || (loading_workspace && !(has_selected_channel && timeline_length > 0) || (!has_selected_channel && (channel_count === 0 && catalog_pending) || (has_selected_channel_id && (!has_selected_channel && catalog_pending) || has_selected_channel && (!has_history_error && ((loading_history || !history_render_authorized) && timeline_length === 0))))));
  const desktop_tail_has_history = renderable_history_length > 0 || (timeline_length > 0 || has_thread_root_message);
  const main_desktop_eligible = !is_mobile_viewport && (!is_companion && (view === "messages" && (has_active_surface_channel && (!show_space_agent_setup && !show_space_first_task))));
  return new _M0TP37xmatrix8web__mbt23workspace__view__models23WvmTimelineLoadingState(timeline_loading, desktop_tail_has_history, main_desktop_eligible);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models27wvm__plan__companion__state(input) {
  const bound_route = input.hasCompanion && (!input.composingConversation && (input.hasRouteChannelKey || input.hasCompanionPagePath));
  const idle = input.hasCompanion && (!input.hasSelectedChannel && (!input.composingConversation && !bound_route));
  const sync_thread = input.hasCompanion && (!input.isInlinePopover && (!input.composingConversation && input.hasSelectedChannel));
  return new _M0TP37xmatrix8web__mbt23workspace__view__models17WvmCompanionState(bound_route, idle, sync_thread, bound_route && !input.hasSelectedChannel, input.hasCompanion && !input.isInlinePopover);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models43wvm__can__render__fast__resting__prose__row(input) {
  if (input.hasBlockStreamEntry || input.hasCursorAssignmentActivity) {
    return false;
  }
  if (!input.isJoined || (input.inPageMargin || (input.contextOnly || input.foldsDiscussionHead))) {
    return false;
  }
  if (input.liveEditActive || (input.liveEditFocused || (input.hasRemoteEditDraft || input.hasCollaborativeSelections))) {
    return false;
  }
  if (input.waitsOnReader || (input.isJumpHighlighted || (input.hasOpenReductionAnchors || input.hasReadingFocus))) {
    return false;
  }
  if (input.hasPageEdits || (input.hasMemoryEmbeds || (input.hasLinkedMemory || input.hasInvocationActivity))) {
    return false;
  }
  let _tmp;
  if (!input.hasMessageId) {
    _tmp = true;
  } else {
    let _tmp$2;
    const _p = input.senderKind;
    const _p$2 = "user";
    if (!(_p === _p$2)) {
      const _p$3 = input.senderKind;
      const _p$4 = "agent";
      _tmp$2 = !(_p$3 === _p$4);
    } else {
      _tmp$2 = false;
    }
    _tmp = _tmp$2;
  }
  if (_tmp) {
    return false;
  }
  if (input.hasBlockingMessageFlags || (input.hasMetadataOrCardProps || input.hasRichAttachmentsOrTraces)) {
    return false;
  }
  return input.isFastBodyEligible;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__can__render__fast__github__slip__row(input) {
  if (!input.hasGitHubSlip || !input.hasMessageId) {
    return false;
  }
  if (input.hasBlockStreamEntry || input.hasCursorAssignmentActivity) {
    return false;
  }
  if (input.inPageMargin || (input.contextOnly || input.foldsDiscussionHead)) {
    return false;
  }
  if (input.waitsOnReader || (input.isJumpHighlighted || (input.hasOpenReductionAnchors || input.hasReadingFocus))) {
    return false;
  }
  if (input.hasPageEdits || (input.hasMemoryEmbeds || input.hasLinkedMemory)) {
    return false;
  }
  if (input.hasBlockingMessageFlags || input.hasAttachmentsOrThread) {
    return false;
  }
  return true;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__fast__row__class__variant(compact_layout, is_write_target) {
  return compact_layout ? (is_write_target ? "compact_write" : "compact") : is_write_target ? "default_write" : "default";
}
function _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__resolve__card__body__route(input) {
  let kind;
  let support_in_card;
  _L: {
    if (input.hasOnboardingStage) {
      kind = "onboarding";
      support_in_card = false;
      break _L;
    } else {
      if (input.hasSupportHandoff) {
        kind = "support_handoff";
        support_in_card = false;
        break _L;
      } else {
        if (input.hasCrossSpaceRead) {
          kind = "cross_space_read";
          support_in_card = false;
          break _L;
        } else {
          if (input.hasNornRequest && input.hasChannel) {
            kind = "norn_request";
            support_in_card = false;
            break _L;
          } else {
            if (input.hasSettingsRequest && (input.hasChannel && (input.hasToken && (input.hasMessageId && input.hasSequence)))) {
              kind = "settings_request";
              support_in_card = false;
              break _L;
            } else {
              if (input.hasSecretRequest) {
                kind = "secret_request";
                support_in_card = false;
                break _L;
              } else {
                if (input.hasSecretAccessRequest) {
                  kind = "secret_access_request";
                  support_in_card = false;
                  break _L;
                } else {
                  if (input.hasQuestionnaire) {
                    kind = "questionnaire";
                    support_in_card = false;
                    break _L;
                  } else {
                    if (input.hasRoutingDecision) {
                      kind = "routing_decision";
                      support_in_card = false;
                      break _L;
                    } else {
                      if (input.hasQuotaRetryId && input.hasChannel || (input.hasSignedOutNotice || (input.hasOfflineNotice || input.hasLaunchRejection))) {
                        kind = "recovery";
                        support_in_card = input.hasQuotaRetryId && input.hasChannel;
                        break _L;
                      } else {
                        if (input.hasTurnFailure) {
                          kind = "turn_failure";
                          support_in_card = true;
                          break _L;
                        } else {
                          if (input.hasStalledTurn) {
                            kind = "stalled_turn";
                            support_in_card = true;
                            break _L;
                          } else {
                            if (input.hasSpaceFlowFeed) {
                              kind = "space_flow_feed";
                              support_in_card = false;
                              break _L;
                            } else {
                              if (input.hasSpacePageFeed) {
                                kind = "space_page_feed";
                                support_in_card = false;
                                break _L;
                              } else {
                                if (input.hasEventCard) {
                                  kind = "event_card";
                                  support_in_card = false;
                                  break _L;
                                } else {
                                  if (input.hasGitHubSlip) {
                                    kind = "github_slip";
                                    support_in_card = false;
                                    break _L;
                                  } else {
                                    if (input.hasGitHubFact) {
                                      kind = "github_fact";
                                      support_in_card = false;
                                      break _L;
                                    } else {
                                      if (input.hasWorkActivity) {
                                        kind = "work_activity";
                                        support_in_card = false;
                                        break _L;
                                      } else {
                                        if (input.hasConnectorReceipt) {
                                          kind = "connector_receipt";
                                          support_in_card = false;
                                          break _L;
                                        } else {
                                          if (input.isMachineRunFailure) {
                                            kind = "machine_run_failure";
                                            support_in_card = true;
                                            break _L;
                                          } else {
                                            kind = "none";
                                            support_in_card = false;
                                            break _L;
                                          }
                                        }
                                      }
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  const _p = "none";
  const has_base = !(kind === _p);
  const wrap_problem = has_base && input.problemCount > 1;
  const wrap_support_outside = input.canReportFailure && (input.hasChannel && !support_in_card);
  const has_card_body = has_base || (wrap_support_outside || input.isEvent);
  return new _M0TP37xmatrix8web__mbt23workspace__view__models20WvmCardBodyRoutePlan(kind, support_in_card, wrap_problem, wrap_support_outside, has_card_body);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__plan__row__capabilities(input) {
  const _bind = input.sendStatus;
  let send_status_str;
  if (_bind === undefined) {
    send_status_str = "";
  } else {
    const _Some = _bind;
    send_status_str = _Some;
  }
  const is_outbound_pending = input.contextOnly || (input.writing || (send_status_str === "pending" || (send_status_str === "unconfirmed" || send_status_str === "failed")));
  const unsent_status = send_status_str === "unconfirmed" || send_status_str === "failed" ? send_status_str : undefined;
  const preview_remote_edit = input.hasRemoteEditDraft && (!input.hasLocalSave && (!input.liveEditActive && (!input.liveEditFocused && (!input.hasBlockStreamText && !input.hasPersistedStreamOverlay))));
  const is_actively_streaming = input.writing || (input.streamActive || input.smoothAdvancing);
  const can_dismiss_problem = input.isJoined && (!input.contextOnly && (!input.recalled && (!is_outbound_pending && (!is_actively_streaming && (!input.isHumanReadOnly && (input.hasMessageId && (input.hasOnDismissProblem && (!input.hasSignedOutRequestedBy && (input.isDismissibleProblemMetadata || input.hasAnyProblemNotice)))))))));
  let can_co_edit;
  if (input.isJoined) {
    let _tmp;
    if (!input.inPageMargin) {
      let _tmp$2;
      if (!input.recalled) {
        let _tmp$3;
        if (!is_outbound_pending) {
          let _tmp$4;
          if (!is_actively_streaming) {
            let _tmp$5;
            if (!input.hasCardBody) {
              let _tmp$6;
              if (!input.isHumanReadOnly) {
                let _tmp$7;
                if (!input.hasWorkActivity) {
                  let _tmp$8;
                  if (!input.isEvent) {
                    let _tmp$9;
                    if (!input.hasGitHubSlip) {
                      let _tmp$10;
                      if (!input.hasConnectorInvocation) {
                        let _tmp$11;
                        if (!input.hasGoalCommand) {
                          let _tmp$12;
                          const _p = input.senderKind;
                          const _p$2 = "system";
                          if (!(_p === _p$2)) {
                            let _tmp$13;
                            const _p$3 = input.senderKind;
                            const _p$4 = "app";
                            if (!(_p$3 === _p$4)) {
                              _tmp$13 = input.hasMessageId;
                            } else {
                              _tmp$13 = false;
                            }
                            _tmp$12 = _tmp$13;
                          } else {
                            _tmp$12 = false;
                          }
                          _tmp$11 = _tmp$12;
                        } else {
                          _tmp$11 = false;
                        }
                        _tmp$10 = _tmp$11;
                      } else {
                        _tmp$10 = false;
                      }
                      _tmp$9 = _tmp$10;
                    } else {
                      _tmp$9 = false;
                    }
                    _tmp$8 = _tmp$9;
                  } else {
                    _tmp$8 = false;
                  }
                  _tmp$7 = _tmp$8;
                } else {
                  _tmp$7 = false;
                }
                _tmp$6 = _tmp$7;
              } else {
                _tmp$6 = false;
              }
              _tmp$5 = _tmp$6;
            } else {
              _tmp$5 = false;
            }
            _tmp$4 = _tmp$5;
          } else {
            _tmp$4 = false;
          }
          _tmp$3 = _tmp$4;
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    can_co_edit = _tmp;
  } else {
    can_co_edit = false;
  }
  const is_always_live = can_co_edit && (!input.contextOnly && (!input.hasParsedReductionRequest && (!input.hasResolvedBlockFold && (!input.isVoiceBlock && (input.displayBody.length <= input.plainTextMaxLength && (!(input.startsWithComments && input.hasOpenReductionAnchors) && (!input.hasInstanceMentionInMultiPara && (!input.hasContinuationInvocations && (!input.isDirectHttpsMediaLink && (!_M0FP37xmatrix8web__mbt23workspace__view__models18wvm__contains__str(input.displayBody, "channel:") && (!_M0FP37xmatrix8web__mbt23workspace__view__models18wvm__contains__str(input.displayBody, "page:") && (!input.hasQuotedAttachmentImage && !input.carriesNorn))))))))))));
  const edit_requested = !preview_remote_edit && ((is_always_live || (input.liveEditActive || input.liveEditFocused)) && (input.isJoined && (!input.inPageMargin && (!input.recalled && (!input.hasCardBody && (!input.isEvent && input.hasMessageId))))));
  const can_recall = !input.isHumanReadOnly && (!input.recalled && (!is_outbound_pending && (!is_actively_streaming && (input.hasMessageId && (input.own || can_co_edit)))));
  const can_toggle_fold = can_co_edit && (!input.hasCardBody && (!input.hasParsedReductionRequest && (!input.recalled && input.hasMessageId)));
  return new _M0TP37xmatrix8web__mbt23workspace__view__models18WvmRowCapabilities(is_outbound_pending, unsent_status, preview_remote_edit, is_actively_streaming, can_dismiss_problem, can_co_edit, is_always_live, edit_requested, can_co_edit, can_recall, can_toggle_fold);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models29wvm__plan__live__edit__commit(input) {
  const trimmed = _M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(input.body);
  const _bind = input.rawText;
  let raw_is_empty;
  if (_bind === undefined) {
    raw_is_empty = false;
  } else {
    const _Some = _bind;
    const _r = _Some;
    raw_is_empty = _M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(_r).length === 0;
  }
  const _bind$2 = input.baseBody;
  let base_non_empty;
  if (_bind$2 === undefined) {
    base_non_empty = false;
  } else {
    const _Some = _bind$2;
    const _b = _Some;
    base_non_empty = _M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(_b).length > 0;
  }
  const clears_caption = trimmed.length === 0 && (!input.hasEditAttachments && (raw_is_empty && (input.hasExistingAttachments && base_non_empty)));
  const effective_body = trimmed.length > 0 ? trimmed : input.hasEditAttachments ? input.originalMessageBody : "";
  const _bind$3 = input.reason;
  let reason_str;
  if (_bind$3 === undefined) {
    reason_str = "";
  } else {
    const _Some = _bind$3;
    reason_str = _Some;
  }
  let should_close;
  if (!input.isAlwaysLiveSurface) {
    let _tmp;
    const _p = "pause";
    if (!(reason_str === _p)) {
      let _tmp$2;
      const _p$2 = "keepup";
      if (!(reason_str === _p$2)) {
        let _tmp$3;
        const _p$3 = "navigate";
        if (!(reason_str === _p$3)) {
          _tmp$3 = !input.keepOpen;
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    should_close = _tmp;
  } else {
    should_close = false;
  }
  const _bind$4 = input.baseBody;
  let flush_base;
  if (_bind$4 === undefined) {
    flush_base = input.committedDisplayBody;
  } else {
    const _Some = _bind$4;
    flush_base = _Some;
  }
  let action;
  if (input.hasFlushId) {
    action = input.hasTargetChannelId && (input.hasMessageId && (trimmed.length > 0 || clears_caption)) ? "record_flush" : "noop";
  } else {
    let _tmp;
    if (trimmed.length > 0 || (input.hasEditAttachments || clears_caption)) {
      let _tmp$2;
      const _p = input.committedDisplayBody;
      if (!(trimmed === _p)) {
        _tmp$2 = true;
      } else {
        _tmp$2 = reason_str === "shortcut" || (input.hasEditAttachments || input.hasRecoveryOpIds);
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      action = "submit_http_edit";
    } else {
      action = "noop";
    }
  }
  return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmLiveEditCommitPlan(action, clears_caption, effective_body, trimmed, flush_base, should_close);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models39wvm__build__local__save__failure__model(local_failure, has_conflicting_body, recalled) {
  let failure;
  if (local_failure === undefined) {
    failure = "";
  } else {
    const _Some = local_failure;
    failure = _Some;
  }
  const message_text = failure === "unconfirmed" ? "Save unconfirmed. Your draft is still here." : failure === "denied" ? "Not saved. Check access to this message." : failure === "merge" ? "Original kept. Merge not confirmed." : failure === "files" ? "Text recovered. Attach your files again before saving." : failure === "invalid" ? "Not saved. Review your changes." : has_conflicting_body ? "Another edit needs review." : recalled ? "Removal not confirmed" : "Edit not saved";
  const conflict_summary = failure === "unconfirmed" ? "Compare with last known saved text" : "Compare with saved text";
  const show_retry = failure === "temporary" || failure === "conflict";
  const retry_label = has_conflicting_body && !recalled ? "Save my version" : "Retry";
  const discard_label = recalled ? "Undo removal" : "Discard edit";
  return new _M0TP37xmatrix8web__mbt23workspace__view__models24WvmLocalSaveFailureModel(message_text, has_conflicting_body, conflict_summary, show_retry, retry_label, discard_label);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models39wvm__resolve__row__context__menu__point(client_x, client_y, rect_left, rect_top) {
  return client_x === 0 && client_y === 0 ? new _M0TP37xmatrix8web__mbt23workspace__view__models22WvmRowContextMenuPoint(rect_left + 20, rect_top + 8) : new _M0TP37xmatrix8web__mbt23workspace__view__models22WvmRowContextMenuPoint(client_x, client_y);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models48wvm__resolve__fast__context__menu__return__focus(on_gutter, on_resting_block, has_active_element, active_is_body, active_inside_row) {
  return on_gutter ? "author_gutter" : on_resting_block || (!has_active_element || (active_is_body || active_inside_row)) ? "resting_block" : "external";
}
function _M0FP37xmatrix8web__mbt23workspace__view__models44wvm__fast__context__menu__excluded__selector(has_card_body) {
  return has_card_body ? "a, button, input, textarea, select" : "a, button, img, video, audio, input, textarea, select, [data-testid='connector-calls-fold'], [data-live-block-editor='insert']";
}
function _M0FP37xmatrix8web__mbt23workspace__view__models35wvm__build__attachment__tile__model(kind, name, mime_type, has_source, has_upload, has_media_progress) {
  const is_wide = kind === "video" || (kind === "markdown" || kind === "file");
  const is_md = kind === "markdown";
  const action_verb = is_md ? "Open" : "Download";
  let subtitle;
  if (is_md) {
    subtitle = "Markdown";
  } else {
    if (mime_type === undefined) {
      subtitle = "File";
    } else {
      const _Some = mime_type;
      const _m = _Some;
      subtitle = _m.length > 0 ? _m : "File";
    }
  }
  return new _M0TP37xmatrix8web__mbt23workspace__view__models22WvmAttachmentTileModel(is_wide, is_md ? "open" : "download", `${action_verb} ${name}`, subtitle, has_source && (!has_upload && kind === "image"), has_media_progress ? "Downloading audio" : "Loading audio", has_media_progress ? "Downloading video" : "Loading video");
}
function _M0FP37xmatrix8web__mbt23workspace__view__models35wvm__resolve__author__click__action(writing, sender_kind, reserved_system_agent, has_human_sender_user_id) {
  return writing ? "toggle_live_identity" : sender_kind === "agent" && !reserved_system_agent ? "open_agent_trace" : has_human_sender_user_id ? "open_human_profile" : "none";
}
function _M0FP37xmatrix8web__mbt23workspace__view__models24wvm__strip__user__prefix(identity_id) {
  return _M0FP37xmatrix8web__mbt23workspace__view__models17wvm__starts__with(identity_id, "user:") ? identity_id.substring(5, identity_id.length) : identity_id;
}
function _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__should__show__row__provenance__badge(base_show, has_onboarding, has_connector_receipt, has_norn_request, has_signed_out, has_offline, has_launch_rejection, has_turn_failure, has_quota_retry) {
  return base_show && (!has_onboarding && (!has_connector_receipt && (!has_norn_request && (!has_signed_out && (!has_offline && (!has_launch_rejection && (!has_turn_failure && !has_quota_retry)))))));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__plan__remove__declaration(current_body, after_removal, has_attachments, can_recall) {
  if (after_removal === current_body) {
    return _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__plan__remove__declarationN6recordS1400;
  }
  const trimmed = _M0FP37xmatrix8web__mbt23workspace__view__models9wvm__trim(after_removal);
  if (trimmed.length === 0 && !has_attachments) {
    if (can_recall) {
      return _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__plan__remove__declarationN6recordS1401;
    }
    return _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__plan__remove__declarationN6recordS1402;
  }
  return new _M0TP37xmatrix8web__mbt23workspace__view__models24WvmRemoveDeclarationPlan("edit", trimmed.length > 0 ? trimmed : after_removal);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models36wvm__is__positive__attachment__index(ref_id) {
  return _M0FP37xmatrix8web__mbt23workspace__view__models27wvm__is__positive__int__str(ref_id);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models32wvm__select__rich__message__body(has_card_body, reduction_content, block_fold_display_body, display_body) {
  if (has_card_body) {
    return "";
  }
  if (reduction_content === undefined) {
    if (block_fold_display_body === undefined) {
      return display_body;
    } else {
      const _Some = block_fold_display_body;
      return _Some;
    }
  } else {
    const _Some = reduction_content;
    return _Some;
  }
}
function _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__build__reborn__button__model(author, armed) {
  return armed ? new _M0TP37xmatrix8web__mbt23workspace__view__models20WvmRebornButtonModel(`Confirm reborn ${author}`, "Confirm") : new _M0TP37xmatrix8web__mbt23workspace__view__models20WvmRebornButtonModel(`Reborn ${author}`, "Reborn");
}
function _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__is__fast__resting__edit__key(key) {
  return key === "Enter" || (key === "Backspace" || key === "Delete");
}
function _M0FP37xmatrix8web__mbt23workspace__view__models34wvm__full__row__highlight__variant(is_jump_highlighted, has_card_body, has_context_menu, is_write_target) {
  return is_jump_highlighted && has_card_body ? "jump_card" : !is_jump_highlighted && has_context_menu ? "context_menu" : !is_jump_highlighted && is_write_target ? "write_target" : "none";
}
function _M0FP37xmatrix8web__mbt23workspace__view__models40wvm__can__open__full__row__context__menu(has_hover, recalled, is_outbound_pending, live_edit_active, has_open_context_menu, is_excluded_target, has_non_collapsed_selection) {
  return has_hover && (!recalled && (!is_outbound_pending && (!live_edit_active && (!has_open_context_menu && (!is_excluded_target && !has_non_collapsed_selection)))));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models35wvm__can__start__prose__interaction(can_co_edit, editing, is_voice_block, has_message_id, button) {
  return can_co_edit && (!editing && (!is_voice_block && (has_message_id && button === 0)));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__should__check__event__card(sender_kind, is_system_fact, private_event_owner, has_github_slip, has_github_fact, has_work_activity) {
  return sender_kind === "app" && (!is_system_fact && (!private_event_owner && (!has_github_slip && (!has_github_fact && !has_work_activity))));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models29wvm__can__swipe__comment__row(has_quick_comment, editing, recalled, has_card_body, has_parsed_reduction, has_block_fold, is_block_fold_open, has_message_id) {
  return has_quick_comment && (!editing && (!recalled && (!has_card_body && (!has_parsed_reduction && ((!has_block_fold || is_block_fold_open) && has_message_id)))));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models40wvm__should__show__browser__page__footer(recalled, has_browser_page, folds_discussion_head, has_attributed_quote) {
  return !recalled && (has_browser_page && (folds_discussion_head || !has_attributed_quote));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__is__co__edit__trace__enabled(recalled, editing, is_always_live_surface, has_card_body, writing, has_editor_color, is_pending_human_co_edit) {
  return !recalled && ((!editing || is_always_live_surface) && (!has_card_body && (!writing && (has_editor_color && is_pending_human_co_edit))));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models39wvm__should__show__full__author__gutter(compact_layout, folds_discussion_head, hide_author_gutter, recalled, has_work_activity, is_event, has_author) {
  return !compact_layout && (!folds_discussion_head && (!hide_author_gutter && (!recalled && (!has_work_activity && (!is_event && has_author)))));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models27wvm__plan__cursor__baseline(input) {
  const suppressed = input.recalled || (input.editing && !input.includeInEditingSurface || input.hasCardBody);
  let active_cursor;
  if (suppressed) {
    active_cursor = undefined;
  } else {
    if (input.hasRemoteDraft) {
      const has_sel = input.hasRemoteSelection && input.remoteSelectionStart < input.remoteSelectionEnd;
      active_cursor = new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmActiveInlineCursor("remote", input.remoteActorId, input.remoteColor, "user", input.remoteLabel, _M0FP37xmatrix8web__mbt23workspace__view__models27wvm__plan__cursor__baselineN6constrS1466, undefined, input.hasRemoteCaret, input.remoteCaretOffset, has_sel, input.remoteSelectionStart, input.remoteSelectionEnd);
    } else {
      _L: {
        _L$2: {
          const _bind = input.workingCursor;
          if (_bind === undefined) {
            break _L$2;
          } else {
            const _Some = _bind;
            const _wc = _Some;
            if (_wc.showCaret) {
              active_cursor = new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmActiveInlineCursor("working", _wc.actorId, _wc.color, _wc.actorKind, _wc.label, _wc.verbText, _wc.liveInstanceId, _wc.hasClampedChar, _wc.clampedEnd, _wc.hasSelection, _wc.selectionStart, _wc.selectionEnd);
            } else {
              break _L$2;
            }
          }
          break _L;
        }
        let _tmp;
        if (input.writing) {
          const _p = input.senderKind;
          const _p$2 = "agent";
          _tmp = !(_p === _p$2);
        } else {
          _tmp = false;
        }
        if (_tmp) {
          const _bind = input.senderId;
          let actor_id;
          if (_bind === undefined) {
            actor_id = input.author;
          } else {
            const _Some = _bind;
            actor_id = _Some;
          }
          active_cursor = new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmActiveInlineCursor("writing", actor_id, input.writingUserColor, "user", input.author, _M0FP37xmatrix8web__mbt23workspace__view__models27wvm__plan__cursor__baselineN6constrS1467, undefined, false, 0, false, 0, 0);
        } else {
          active_cursor = undefined;
        }
      }
    }
  }
  const idle_body = input.writing ? "" : input.displayBody;
  let baseline_active;
  let baseline_body;
  _L: {
    if (active_cursor === undefined) {
      baseline_active = false;
      baseline_body = idle_body;
      break _L;
    } else {
      const body = input.writing && !(input.hasPrevious && input.previousActive) ? "" : input.hasPrevious ? input.previousBody : idle_body;
      baseline_active = true;
      baseline_body = body;
      break _L;
    }
  }
  const need_ink = active_cursor === undefined ? false : !input.writing;
  return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmCursorBaselinePlan(suppressed, baseline_active, baseline_body, need_ink, active_cursor);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models25wvm__descriptor__to__node(cursor, source_kind, block_id, is_live) {
  return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmResolvedCursorNode(source_kind, cursor.sourceIndex, `${cursor.actorKind}:${cursor.actorId}`, block_id, cursor.color, cursor.actorKind, cursor.actorId, cursor.label, cursor.verbText, is_live ? cursor.liveInstanceId : undefined, is_live, !is_live, false, false, undefined, cursor.hasClampedChar, cursor.clampedStart, cursor.clampedEnd, cursor.hasSelection, cursor.selectionStart, cursor.selectionEnd);
}
function _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__collect__extra__cursors(primary_key, include_passive, block_id, passive_working, extra_active, parked) {
  const _bind = [];
  const seen = _M0MPB3Map3MapGsbE(new _M0TPB9ArrayViewGUsbEE(_bind, 0, 0), undefined);
  _M0MPB3Map3setGsbE(seen, primary_key, true);
  const out = new _M0TPB5ArrayGRP37xmatrix8web__mbt23workspace__view__models21WvmResolvedCursorNodeE([], 0);
  let _tmp = 0;
  while (true) {
    const i = _tmp;
    if (i < extra_active.length) {
      const item = i >>> 0 < extra_active.length ? extra_active[i] : $oob();
      const key = `${item.actorKind}:${item.actorId}`;
      const _bind$2 = _M0MPB3Map3getGsbE(seen, key);
      if (_bind$2 === -1) {
        _M0MPB3Map3setGsbE(seen, key, true);
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(out, _M0FP37xmatrix8web__mbt23workspace__view__models25wvm__descriptor__to__node(item, "extra", block_id, item.showCaret));
      }
      _tmp = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  if (include_passive) {
    if (passive_working === undefined) {
    } else {
      const _Some = passive_working;
      const _pw = _Some;
      const key = `${_pw.actorKind}:${_pw.actorId}`;
      const _bind$2 = _M0MPB3Map3getGsbE(seen, key);
      if (_bind$2 === -1) {
        _M0MPB3Map3setGsbE(seen, key, true);
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(out, _M0FP37xmatrix8web__mbt23workspace__view__models25wvm__descriptor__to__node(_pw, "working", block_id, false));
      }
    }
  }
  let _tmp$2 = 0;
  while (true) {
    const i = _tmp$2;
    if (i < parked.length) {
      const item = i >>> 0 < parked.length ? parked[i] : $oob();
      const key = `${item.actorKind}:${item.actorId}`;
      const _bind$2 = _M0MPB3Map3getGsbE(seen, key);
      if (_bind$2 === -1) {
        _M0MPB3Map3setGsbE(seen, key, true);
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(out, _M0FP37xmatrix8web__mbt23workspace__view__models25wvm__descriptor__to__node(item, "parked", block_id, false));
      }
      _tmp$2 = i + 1 | 0;
      continue;
    } else {
      break;
    }
  }
  return _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt23workspace__view__models21WvmResolvedCursorNodeE(out.buf, 0, out.len));
}
function _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__resolve__collaborative__cursor__tree(input) {
  if (input.suppressed) {
    return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmResolvedCursorTree(undefined, []);
  }
  let passive_working;
  _L: {
    _L$2: {
      const _bind = input.workingCursor;
      if (_bind === undefined) {
        break _L$2;
      } else {
        const _Some = _bind;
        const _wc = _Some;
        if (!_wc.showCaret) {
          passive_working = _wc;
        } else {
          break _L$2;
        }
      }
      break _L;
    }
    passive_working = undefined;
  }
  const _bind = input.activeCursor;
  if (_bind === undefined) {
  } else {
    const _Some = _bind;
    const _active = _Some;
    const primary_key = `${_active.actorKind}:${_active.actorId}`;
    const extras = _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__collect__extra__cursors(primary_key, true, input.cursorBlockId, passive_working, input.extraActiveCursors, input.parkedCursors);
    let has_edit;
    let edit_start;
    let edit_end;
    _L$2: {
      if (_active.hasCaretOffset) {
        has_edit = true;
        edit_start = _active.caretOffset;
        edit_end = _active.caretOffset;
        break _L$2;
      } else {
        if (input.hasActiveEditRange && input.activeEditEnd < input.displayBodyLength) {
          has_edit = true;
          edit_start = input.activeEditStart;
          edit_end = input.activeEditEnd;
          break _L$2;
        } else {
          has_edit = false;
          edit_start = 0;
          edit_end = 0;
          break _L$2;
        }
      }
    }
    const primary = new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmResolvedCursorNode(_active.sourceKind, 0, primary_key, input.cursorBlockId, _active.color, _active.actorKind, _active.actorId, _active.label, _active.statusText, _active.liveInstanceId, true, false, input.writing || (input.streamActive || input.advancing), input.advancing, input.writing ? _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__resolve__collaborative__cursor__treeN6constrS1512 : undefined, has_edit, edit_start, edit_end, _active.hasSelection, _active.selectionStart, _active.selectionEnd);
    return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmResolvedCursorTree(primary, extras);
  }
  if (passive_working === undefined) {
  } else {
    const _Some = passive_working;
    const _pw = _Some;
    const primary_key = `${_pw.actorKind}:${_pw.actorId}`;
    const extras = _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__collect__extra__cursors(primary_key, false, input.cursorBlockId, undefined, input.extraActiveCursors, input.parkedCursors);
    const base = _M0FP37xmatrix8web__mbt23workspace__view__models25wvm__descriptor__to__node(_pw, "working", input.cursorBlockId, false);
    let has_edit;
    let edit_start;
    let edit_end;
    _L$2: {
      if (_pw.hasClampedChar) {
        has_edit = true;
        edit_start = _pw.clampedStart;
        edit_end = _pw.clampedEnd;
        break _L$2;
      } else {
        if (input.hasReadingFocus && input.readingFocusActorId === _pw.actorId) {
          has_edit = true;
          edit_start = input.readingFocusStart;
          edit_end = input.readingFocusEnd;
          break _L$2;
        } else {
          has_edit = base.hasEditOffsets;
          edit_start = base.editStartOffset;
          edit_end = base.editEndOffset;
          break _L$2;
        }
      }
    }
    const primary = new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmResolvedCursorNode(base.sourceKind, base.sourceIndex, base.actorKey, base.blockId, base.color, base.actorKind, base.actorId, base.label, base.statusText, base.liveInstanceId, base.live, base.parked, base.streaming, base.typing, base.statusAriaLabel, has_edit, edit_start, edit_end, base.hasSelection, base.selectionStart, base.selectionEnd);
    return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmResolvedCursorTree(primary, extras);
  }
  if (input.parkedCursors.length > 0) {
    const _tmp = input.parkedCursors;
    const first = _M0FP37xmatrix8web__mbt23workspace__view__models25wvm__descriptor__to__node(0 >>> 0 < _tmp.length ? _tmp[0] : $oob(), "parked", input.cursorBlockId, false);
    const rest = new _M0TPB5ArrayGRP37xmatrix8web__mbt23workspace__view__models21WvmResolvedCursorNodeE([], 0);
    let _tmp$2 = 1;
    while (true) {
      const i = _tmp$2;
      if (i < input.parkedCursors.length) {
        const _tmp$3 = input.parkedCursors;
        _M0MPC15array5Array4pushGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(rest, _M0FP37xmatrix8web__mbt23workspace__view__models25wvm__descriptor__to__node(i >>> 0 < _tmp$3.length ? _tmp$3[i] : $oob(), "parked", input.cursorBlockId, false));
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmResolvedCursorTree(first, _M0MPC15array10FixedArray11from__arrayGRP37xmatrix8web__mbt23workspace__view__models24WvmSpaceSwitcherRowModelE(new _M0TPB9ArrayViewGRP37xmatrix8web__mbt23workspace__view__models21WvmResolvedCursorNodeE(rest.buf, 0, rest.len)));
  }
  return new _M0TP37xmatrix8web__mbt23workspace__view__models21WvmResolvedCursorTree(undefined, []);
}
export { _M0FP37xmatrix8web__mbt23workspace__view__models26wvm__channel__activity__at as wvmChannelActivityAt, _M0FP37xmatrix8web__mbt23workspace__view__models39wvm__partition__channel__list__sections as wvmPartitionChannelListSections, _M0FP37xmatrix8web__mbt23workspace__view__models35wvm__slice__direct__section__counts as wvmSliceDirectSectionCounts, _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__derive__sidebar__view__state as wvmDeriveSidebarViewState, _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__clamp__channel__context__menu__point as wvmClampChannelContextMenuPoint, _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__build__channel__context__menu__model as wvmBuildChannelContextMenuModel, _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__build__create__button__title as wvmBuildCreateButtonTitle, _M0FP37xmatrix8web__mbt23workspace__view__models40wvm__build__space__switcher__view__model as wvmBuildSpaceSwitcherViewModel, _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__validate__space__rename as wvmValidateSpaceRename, _M0FP37xmatrix8web__mbt23workspace__view__models36wvm__plan__space__row__click__action as wvmPlanSpaceRowClickAction, _M0FP37xmatrix8web__mbt23workspace__view__models40wvm__build__channel__second__line__model as wvmBuildChannelSecondLineModel, _M0FP37xmatrix8web__mbt23workspace__view__models37wvm__build__channel__nav__item__model as wvmBuildChannelNavItemModel, _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__mobile__pointer__exceeded__tolerance as wvmMobilePointerExceededTolerance, _M0FP37xmatrix8web__mbt23workspace__view__models35wvm__classify__mobile__row__keydown as wvmClassifyMobileRowKeydown, _M0FP37xmatrix8web__mbt23workspace__view__models42wvm__build__mobile__inline__actions__model as wvmBuildMobileInlineActionsModel, _M0FP37xmatrix8web__mbt23workspace__view__models44wvm__should__show__mobile__channel__skeleton as wvmShouldShowMobileChannelSkeleton, _M0FP37xmatrix8web__mbt23workspace__view__models39wvm__resolve__mobile__row__badge__count as wvmResolveMobileRowBadgeCount, _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__should__start__long__press as wvmShouldStartLongPress, _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__build__mobile__row__model as wvmBuildMobileRowModel, _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__derive__mobile__channel__list__state as wvmDeriveMobileChannelListState, _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__plan__startup__shell__layout as wvmPlanStartupShellLayout, _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__derive__active__nav__meta as wvmDeriveActiveNavMeta, _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__is__nav__route__settled as wvmIsNavRouteSettled, _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__plan__mobile__dock__state as wvmPlanMobileDockState, _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__plan__change__dock__tab as wvmPlanChangeDockTab, _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__plan__leave__page__action as wvmPlanLeavePageAction, _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__plan__mobile__back__action as wvmPlanMobileBackAction, _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__resolve__opened__page__bar as wvmResolveOpenedPageBar, _M0FP37xmatrix8web__mbt23workspace__view__models40wvm__plan__space__onboarding__visibility as wvmPlanSpaceOnboardingVisibility, _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__plan__voice__active__surface as wvmPlanVoiceActiveSurface, _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__derive__overview__reg__row as wvmDeriveOverviewRegRow, _M0FP37xmatrix8web__mbt23workspace__view__models40wvm__build__issue__report__client__label as wvmBuildIssueReportClientLabel, _M0FP37xmatrix8web__mbt23workspace__view__models39wvm__build__inline__mention__candidates as wvmBuildInlineMentionCandidates, _M0FP37xmatrix8web__mbt23workspace__view__models29wvm__collect__own__web__pages as wvmCollectOwnWebPages, _M0FP37xmatrix8web__mbt23workspace__view__models40wvm__plan__conversation__surface__layout as wvmPlanConversationSurfaceLayout, _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__plan__channel__permissions as wvmPlanChannelPermissions, _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__is__new__flow__shortcut as wvmIsNewFlowShortcut, _M0FP37xmatrix8web__mbt23workspace__view__models36wvm__plan__editor__preload__schedule as wvmPlanEditorPreloadSchedule, _M0FP37xmatrix8web__mbt23workspace__view__models37wvm__plan__startup__report__delay__ms as wvmPlanStartupReportDelayMs, _M0FP37xmatrix8web__mbt23workspace__view__models39wvm__resolve__ios__native__active__view as wvmResolveIosNativeActiveView, _M0FP37xmatrix8web__mbt23workspace__view__models37wvm__should__offer__create__for__view as wvmShouldOfferCreateForView, _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__derive__catalog__load__state as wvmDeriveCatalogLoadState, _M0FP37xmatrix8web__mbt23workspace__view__models34wvm__derive__harness__setup__flags as wvmDeriveHarnessSetupFlags, _M0FP37xmatrix8web__mbt23workspace__view__models29wvm__is__workspace__app__path as wvmIsWorkspaceAppPath, _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__has__page__section__focus as wvmHasPageSectionFocus, _M0FP37xmatrix8web__mbt23workspace__view__models34wvm__resolve__tool__surface__views as wvmResolveToolSurfaceViews, _M0FP37xmatrix8web__mbt23workspace__view__models32wvm__plan__timeline__tail__state as wvmPlanTimelineTailState, _M0FP37xmatrix8web__mbt23workspace__view__models35wvm__plan__compose__mention__insert as wvmPlanComposeMentionInsert, _M0FP37xmatrix8web__mbt23workspace__view__models35wvm__plan__prefill__command__insert as wvmPlanPrefillCommandInsert, _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__plan__channel__tail__keydown as wvmPlanChannelTailKeydown, _M0FP37xmatrix8web__mbt23workspace__view__models43wvm__should__bump__inline__popover__editing as wvmShouldBumpInlinePopoverEditing, _M0FP37xmatrix8web__mbt23workspace__view__models50wvm__should__minimize__inline__popover__on__escape as wvmShouldMinimizeInlinePopoverOnEscape, _M0FP37xmatrix8web__mbt23workspace__view__models23wvm__plan__stage__quote as wvmPlanStageQuote, _M0FP37xmatrix8web__mbt23workspace__view__models25wvm__plan__unstage__quote as wvmPlanUnstageQuote, _M0FP37xmatrix8web__mbt23workspace__view__models34wvm__update__inline__quote__follow as wvmUpdateInlineQuoteFollow, _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__plan__inline__height__report as wvmPlanInlineHeightReport, _M0FP37xmatrix8web__mbt23workspace__view__models38wvm__plan__draft__first__save__failure as wvmPlanDraftFirstSaveFailure, _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__plan__channel__media__intake__active as wvmPlanChannelMediaIntakeActive, _M0FP37xmatrix8web__mbt23workspace__view__models42wvm__resolve__bound__tail__target__channel as wvmResolveBoundTailTargetChannel, _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__plan__inline__outbox__change as wvmPlanInlineOutboxChange, _M0FP37xmatrix8web__mbt23workspace__view__models45wvm__should__suppress__inline__tail__presence as wvmShouldSuppressInlineTailPresence, _M0FP37xmatrix8web__mbt23workspace__view__models29wvm__plan__drop__files__route as wvmPlanDropFilesRoute, _M0FP37xmatrix8web__mbt23workspace__view__models37wvm__derive__timeline__loading__state as wvmDeriveTimelineLoadingState, _M0FP37xmatrix8web__mbt23workspace__view__models27wvm__plan__companion__state as wvmPlanCompanionState, _M0FP37xmatrix8web__mbt23workspace__view__models43wvm__can__render__fast__resting__prose__row as wvmCanRenderFastRestingProseRow, _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__can__render__fast__github__slip__row as wvmCanRenderFastGitHubSlipRow, _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__fast__row__class__variant as wvmFastRowClassVariant, _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__resolve__card__body__route as wvmResolveCardBodyRoute, _M0FP37xmatrix8web__mbt23workspace__view__models28wvm__plan__row__capabilities as wvmPlanRowCapabilities, _M0FP37xmatrix8web__mbt23workspace__view__models29wvm__plan__live__edit__commit as wvmPlanLiveEditCommit, _M0FP37xmatrix8web__mbt23workspace__view__models39wvm__build__local__save__failure__model as wvmBuildLocalSaveFailureModel, _M0FP37xmatrix8web__mbt23workspace__view__models39wvm__resolve__row__context__menu__point as wvmResolveRowContextMenuPoint, _M0FP37xmatrix8web__mbt23workspace__view__models48wvm__resolve__fast__context__menu__return__focus as wvmResolveFastContextMenuReturnFocus, _M0FP37xmatrix8web__mbt23workspace__view__models44wvm__fast__context__menu__excluded__selector as wvmFastContextMenuExcludedSelector, _M0FP37xmatrix8web__mbt23workspace__view__models35wvm__build__attachment__tile__model as wvmBuildAttachmentTileModel, _M0FP37xmatrix8web__mbt23workspace__view__models35wvm__resolve__author__click__action as wvmResolveAuthorClickAction, _M0FP37xmatrix8web__mbt23workspace__view__models24wvm__strip__user__prefix as wvmStripUserPrefix, _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__should__show__row__provenance__badge as wvmShouldShowRowProvenanceBadge, _M0FP37xmatrix8web__mbt23workspace__view__models30wvm__plan__remove__declaration as wvmPlanRemoveDeclaration, _M0FP37xmatrix8web__mbt23workspace__view__models36wvm__is__positive__attachment__index as wvmIsPositiveAttachmentIndex, _M0FP37xmatrix8web__mbt23workspace__view__models32wvm__select__rich__message__body as wvmSelectRichMessageBody, _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__build__reborn__button__model as wvmBuildRebornButtonModel, _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__is__fast__resting__edit__key as wvmIsFastRestingEditKey, _M0FP37xmatrix8web__mbt23workspace__view__models34wvm__full__row__highlight__variant as wvmFullRowHighlightVariant, _M0FP37xmatrix8web__mbt23workspace__view__models40wvm__can__open__full__row__context__menu as wvmCanOpenFullRowContextMenu, _M0FP37xmatrix8web__mbt23workspace__view__models35wvm__can__start__prose__interaction as wvmCanStartProseInteraction, _M0FP37xmatrix8web__mbt23workspace__view__models31wvm__should__check__event__card as wvmShouldCheckEventCard, _M0FP37xmatrix8web__mbt23workspace__view__models29wvm__can__swipe__comment__row as wvmCanSwipeCommentRow, _M0FP37xmatrix8web__mbt23workspace__view__models40wvm__should__show__browser__page__footer as wvmShouldShowBrowserPageFooter, _M0FP37xmatrix8web__mbt23workspace__view__models33wvm__is__co__edit__trace__enabled as wvmIsCoEditTraceEnabled, _M0FP37xmatrix8web__mbt23workspace__view__models39wvm__should__show__full__author__gutter as wvmShouldShowFullAuthorGutter, _M0FP37xmatrix8web__mbt23workspace__view__models27wvm__plan__cursor__baseline as wvmPlanCursorBaseline, _M0FP37xmatrix8web__mbt23workspace__view__models41wvm__resolve__collaborative__cursor__tree as wvmResolveCollaborativeCursorTree }
//# sourceMappingURL=workspace_view_models.js.map
