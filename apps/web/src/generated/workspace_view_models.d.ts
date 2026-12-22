// Generated from apps/web/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface WvmActiveInlineCursor {
  readonly sourceKind: string;
  readonly actorId: string;
  readonly color: string;
  readonly actorKind: string;
  readonly label: string;
  readonly statusText?: string | undefined;
  readonly liveInstanceId?: string | undefined;
  readonly hasCaretOffset: boolean;
  readonly caretOffset: number;
  readonly hasSelection: boolean;
  readonly selectionStart: number;
  readonly selectionEnd: number;
}

export interface WvmActiveNavMeta {
  readonly title: string;
  readonly kind: string;
}

export interface WvmActiveNavMetaInput {
  readonly view: string;
  readonly composingConversation: boolean;
  readonly newConversationCustomName: string;
  readonly selectedChannelTitle?: string | undefined;
  readonly selectedPageId?: string | undefined;
  readonly selectedPageTitle?: string | undefined;
  readonly viewLabel: string;
  readonly messagesViewLabel: string;
  readonly pagesViewLabel: string;
  readonly overviewPageId: string;
  readonly overviewTitle: string;
  readonly dreamPageId: string;
  readonly dreamTitle: string;
}

export interface WvmAttachmentTileModel {
  readonly isWideSpan: boolean;
  readonly primaryAction: string;
  readonly buttonTitle: string;
  readonly subtitleKind: string;
  readonly showImageHoverActions: boolean;
  readonly audioProgressLabel: string;
  readonly videoProgressLabel: string;
}

export interface WvmCardBodyRouteInput {
  readonly hasOnboardingStage: boolean;
  readonly hasSupportHandoff: boolean;
  readonly hasCrossSpaceRead: boolean;
  readonly hasNornRequest: boolean;
  readonly hasChannel: boolean;
  readonly hasSettingsRequest: boolean;
  readonly hasToken: boolean;
  readonly hasMessageId: boolean;
  readonly hasSequence: boolean;
  readonly hasSecretRequest: boolean;
  readonly hasSecretAccessRequest: boolean;
  readonly hasQuestionnaire: boolean;
  readonly hasRoutingDecision: boolean;
  readonly hasQuotaRetryId: boolean;
  readonly hasSignedOutNotice: boolean;
  readonly hasOfflineNotice: boolean;
  readonly hasLaunchRejection: boolean;
  readonly hasTurnFailure: boolean;
  readonly hasStalledTurn: boolean;
  readonly hasSpaceFlowFeed: boolean;
  readonly hasSpacePageFeed: boolean;
  readonly hasEventCard: boolean;
  readonly hasGitHubSlip: boolean;
  readonly hasGitHubFact: boolean;
  readonly hasWorkActivity: boolean;
  readonly hasConnectorReceipt: boolean;
  readonly isMachineRunFailure: boolean;
  readonly problemCount: number;
  readonly canReportFailure: boolean;
  readonly isEvent: boolean;
}

export interface WvmCardBodyRoutePlan {
  readonly kind: string;
  readonly supportOfferInCard: boolean;
  readonly wrapProblemHistory: boolean;
  readonly wrapSupportOfferOutside: boolean;
  readonly hasCardBody: boolean;
}

export interface WvmCatalogLoadState {
  readonly channelsLoaded: boolean;
  readonly catalogPending: boolean;
}

export interface WvmChangeDockTabInput {
  readonly nextView: string;
  readonly currentView: string;
  readonly selectedPageId?: string | undefined;
  readonly overviewPageId: string;
  readonly composingConversation: boolean;
  readonly hasSelectedChannelId: boolean;
  readonly canCreateChannel: boolean;
  readonly nextSlot: number;
  readonly currentSlot: number;
}

export interface WvmChangeDockTabPlan {
  readonly action: string;
  readonly clearComposing: boolean;
  readonly clearPageFromOverview: boolean;
  readonly createAvailable: boolean;
  readonly slotChanged: boolean;
}

export interface WvmChannelActivityInput {
  readonly updatedAt?: string | undefined;
  readonly hasUpdatedAtMs: boolean;
  readonly updatedAtMs: number;
  readonly lastMessageSentAt?: string | undefined;
  readonly hasLastSentAtMs: boolean;
  readonly lastSentAtMs: number;
}

export interface WvmChannelContextMenuModel {
  readonly ariaLabel: string;
  readonly showDone: boolean;
  readonly copyLabel: string;
  readonly copyIcon: string;
  readonly copyDestructive: boolean;
  readonly supportChannelName: string;
}

export interface WvmChannelNavItemInput {
  readonly channelTitle: string;
  readonly active: boolean;
  readonly unifiedDesktop: boolean;
  readonly linkedPeer: boolean;
  readonly hasUnreadMention: boolean;
  readonly isPinnedRoot: boolean;
  readonly pinnedSectionEnd: boolean;
  readonly waitsOnReader: boolean;
  readonly agentWorking: boolean;
}

export interface WvmChannelNavItemModel {
  readonly pinActionLabel: string;
  readonly badgeTitle: string;
  readonly doneAriaLabel: string;
  readonly showWaitingDot: boolean;
  readonly showPinnedMark: boolean;
  readonly showHash: boolean;
  readonly showLinkedArrow: boolean;
  readonly showNeedsYouText: boolean;
  readonly showAgentWorkingDot: boolean;
  readonly showPinnedBg: boolean;
  readonly pinnedBoundaryAttr: boolean;
  readonly waitingAttr: boolean;
  readonly linkedPeerAttr: boolean;
}

export interface WvmChannelPermissions {
  readonly isSpaceAdmin: boolean;
  readonly canEditSpace: boolean;
  readonly canMovePages: boolean;
  readonly canRenameChannel: boolean;
  readonly canChangeVisibility: boolean;
  readonly canToggleShare: boolean;
  readonly canRunDesktopDream: boolean;
  readonly canToggleDesktopDreamRules: boolean;
  readonly canRunMobileDream: boolean;
  readonly canToggleMobileDreamRules: boolean;
}

export interface WvmChannelPermissionsInput {
  readonly spaceRole?: string | undefined;
  readonly channelCreatedBy?: string | undefined;
  readonly currentUserId: string;
  readonly hasCurrentSpace: boolean;
  readonly hasSelectedChannel: boolean;
  readonly canUseSelectedChannel: boolean;
  readonly isMobileViewport: boolean;
  readonly placement: string;
  readonly hasToken: boolean;
  readonly isSpaceDreamChannel: boolean;
}

export interface WvmChannelSecondLineModel {
  readonly effectiveBadgeCount: number;
  readonly showPresenceAvatars: boolean;
  readonly showBadge: boolean;
}

export interface WvmCompanionState {
  readonly companionBoundChannelRoute: boolean;
  readonly companionIdle: boolean;
  readonly shouldSyncBoundThread: boolean;
  readonly showCompanionLoading: boolean;
  readonly showCompanionHeader: boolean;
}

export interface WvmCompanionStateInput {
  readonly hasCompanion: boolean;
  readonly isInlinePopover: boolean;
  readonly composingConversation: boolean;
  readonly hasSelectedChannel: boolean;
  readonly hasRouteChannelKey: boolean;
  readonly hasCompanionPagePath: boolean;
}

export interface WvmComposeInsertResult {
  readonly nextBody: string;
  readonly initialDirty: boolean;
}

export interface WvmContextMenuPoint {
  readonly x: number;
  readonly y: number;
}

export interface WvmContextMenuPositionInput {
  readonly isPointerEvent: boolean;
  readonly clientX: number;
  readonly clientY: number;
  readonly rectLeft: number;
  readonly rectTop: number;
  readonly rectHeight: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
}

export interface WvmConversationSurfaceLayout {
  readonly canDockDesktopDetails: boolean;
  readonly isDraftSurface: boolean;
  readonly showingChannelHistory: boolean;
  readonly awaitingChannel: boolean;
  readonly shouldReserveDesktopRail: boolean;
  readonly draftHeadingLabel: string;
  readonly draftModeLabel: string;
  readonly topBarDraftTitle: string;
  readonly hasBottomDock: boolean;
  readonly animationScopeActive: boolean;
  readonly showStandaloneDreamError: boolean;
  readonly showMainToolClass: boolean;
  readonly showWindowsCaptionBand: boolean;
  readonly desktopOverviewSelected: boolean;
  readonly showDesktopOverviewAndMemory: boolean;
}

export interface WvmConversationSurfaceLayoutInput {
  readonly placement: string;
  readonly isCompanion: boolean;
  readonly isInlinePopover: boolean;
  readonly isDesktopDetailsRailViewport: boolean;
  readonly isMainDraftChannel: boolean;
  readonly hasToken: boolean;
  readonly channelHistoryOpen: boolean;
  readonly hasSelectedChannel: boolean;
  readonly resolvingConversation: boolean;
  readonly mobileChannelDetailsOpen: boolean;
  readonly newConversationTitleBody: string;
  readonly automaticDraftTitle: string;
  readonly newConversationCustomName: string;
  readonly newConversationMode: string;
  readonly welcomeLocale: string;
  readonly channelHasPendingApprovals: boolean;
  readonly hasSpaceAllowanceNotice: boolean;
  readonly isMobileViewport: boolean;
  readonly isSpaceDreamChannel: boolean;
  readonly hasDreamActionError: boolean;
  readonly view: string;
  readonly hasAgentConfigDialog: boolean;
  readonly showSpaceAgentSetup: boolean;
  readonly showSpaceFirstTask: boolean;
  readonly selectedPageId?: string | undefined;
  readonly overviewPageId: string;
  readonly desktopFrameClass?: string | undefined;
}

export interface WvmCursorBaselineInput {
  readonly recalled: boolean;
  readonly editing: boolean;
  readonly includeInEditingSurface: boolean;
  readonly hasCardBody: boolean;
  readonly writing: boolean;
  readonly displayBody: string;
  readonly senderKind: string;
  readonly senderId?: string | undefined;
  readonly author: string;
  readonly writingUserColor: string;
  readonly hasPrevious: boolean;
  readonly previousActive: boolean;
  readonly previousBody: string;
  readonly hasRemoteDraft: boolean;
  readonly remoteActorId: string;
  readonly remoteColor: string;
  readonly remoteLabel: string;
  readonly hasRemoteCaret: boolean;
  readonly remoteCaretOffset: number;
  readonly hasRemoteSelection: boolean;
  readonly remoteSelectionStart: number;
  readonly remoteSelectionEnd: number;
  readonly workingCursor?: WvmRowCursorDescriptor | undefined;
}

export interface WvmCursorBaselinePlan {
  readonly suppressed: boolean;
  readonly baselineActive: boolean;
  readonly baselineBody: string;
  readonly needInkRange: boolean;
  readonly activeCursor?: WvmActiveInlineCursor | undefined;
}

export interface WvmEditorPreloadSchedule {
  readonly mode: string;
  readonly delayMs: number;
}

export interface WvmFastGitHubSlipInput {
  readonly hasGitHubSlip: boolean;
  readonly hasMessageId: boolean;
  readonly hasBlockStreamEntry: boolean;
  readonly hasCursorAssignmentActivity: boolean;
  readonly inPageMargin: boolean;
  readonly contextOnly: boolean;
  readonly foldsDiscussionHead: boolean;
  readonly waitsOnReader: boolean;
  readonly isJumpHighlighted: boolean;
  readonly hasOpenReductionAnchors: boolean;
  readonly hasReadingFocus: boolean;
  readonly hasPageEdits: boolean;
  readonly hasMemoryEmbeds: boolean;
  readonly hasLinkedMemory: boolean;
  readonly hasBlockingMessageFlags: boolean;
  readonly hasAttachmentsOrThread: boolean;
}

export interface WvmFastRestingProseInput {
  readonly hasBlockStreamEntry: boolean;
  readonly hasCursorAssignmentActivity: boolean;
  readonly isJoined: boolean;
  readonly inPageMargin: boolean;
  readonly contextOnly: boolean;
  readonly foldsDiscussionHead: boolean;
  readonly liveEditActive: boolean;
  readonly liveEditFocused: boolean;
  readonly hasRemoteEditDraft: boolean;
  readonly hasCollaborativeSelections: boolean;
  readonly waitsOnReader: boolean;
  readonly isJumpHighlighted: boolean;
  readonly hasOpenReductionAnchors: boolean;
  readonly hasReadingFocus: boolean;
  readonly hasPageEdits: boolean;
  readonly hasMemoryEmbeds: boolean;
  readonly hasLinkedMemory: boolean;
  readonly hasInvocationActivity: boolean;
  readonly hasMessageId: boolean;
  readonly senderKind: string;
  readonly hasBlockingMessageFlags: boolean;
  readonly hasMetadataOrCardProps: boolean;
  readonly hasRichAttachmentsOrTraces: boolean;
  readonly isFastBodyEligible: boolean;
}

export interface WvmFirstSaveFailurePlan {
  readonly action: string;
  readonly userMessage: string;
}

export interface WvmHarnessSetupFlags {
  readonly keepHarnessSetup: boolean;
  readonly agentsLoaded: boolean;
}

export interface WvmInlineHeightReportPlan {
  readonly shouldReportHeight: boolean;
  readonly shouldScrollFollow: boolean;
}

export interface WvmLiveEditCommitInput {
  readonly body: string;
  readonly rawText?: string | undefined;
  readonly baseBody?: string | undefined;
  readonly committedDisplayBody: string;
  readonly originalMessageBody: string;
  readonly reason?: string | undefined;
  readonly keepOpen: boolean;
  readonly hasFlushId: boolean;
  readonly hasEditAttachments: boolean;
  readonly hasExistingAttachments: boolean;
  readonly hasRecoveryOpIds: boolean;
  readonly isAlwaysLiveSurface: boolean;
  readonly hasTargetChannelId: boolean;
  readonly hasMessageId: boolean;
}

export interface WvmLiveEditCommitPlan {
  readonly action: string;
  readonly clearsCaption: boolean;
  readonly effectiveBody: string;
  readonly flushBody: string;
  readonly flushBaseBody: string;
  readonly shouldCloseEditor: boolean;
}

export interface WvmLocalSaveFailureModel {
  readonly messageText: string;
  readonly showConflictDetails: boolean;
  readonly conflictSummary: string;
  readonly showRetryButton: boolean;
  readonly retryLabel: string;
  readonly discardLabel: string;
}

export interface WvmMentionAgentInput {
  readonly id: string;
  readonly agentName?: string | undefined;
  readonly label?: string | undefined;
  readonly harness?: string | undefined;
  readonly channelInstanceId?: string | undefined;
}

export interface WvmMentionCandidate {
  readonly kind: string;
  readonly id: string;
  readonly token: string;
  readonly label: string;
  readonly detail?: string | undefined;
  readonly harness?: string | undefined;
}

export interface WvmMentionMemberInput {
  readonly userId: string;
  readonly name?: string | undefined;
  readonly handle?: string | undefined;
}

export interface WvmMobileBackActionInput {
  readonly mobileChannelDetailsOpen: boolean;
  readonly phonePageConversation: boolean;
  readonly phonePageOpen: boolean;
  readonly view: string;
  readonly hasSelectedChannel: boolean;
  readonly isSplitToolView: boolean;
  readonly isMoreTabView: boolean;
}

export interface WvmMobileChannelListState {
  readonly skeletonInputActive: boolean;
  readonly showOverview: boolean;
  readonly showEmpty: boolean;
  readonly showEarlierToggle: boolean;
  readonly earlierToggleLabel: string;
  readonly showEarlierCollapse: boolean;
}

export interface WvmMobileChannelListStateInput {
  readonly paintedConfirmed: boolean;
  readonly conversationCount: number;
  readonly pageLoading: boolean;
  readonly pinsReady: boolean;
  readonly hasPageError: boolean;
  readonly showChannelSkeleton: boolean;
  readonly foldedCount: number;
  readonly earlierFlowsOpen: boolean;
  readonly mobileRecentVisibleLimit: number;
}

export interface WvmMobileDockState {
  readonly isIOSNativeShell: boolean;
  readonly mobileDockPager: boolean;
  readonly mobileDockView: string;
  readonly mobileDockSlot: number;
  readonly isMobileDockView: boolean;
  readonly mobilePagePushed: boolean;
  readonly mobileDockCoveredBeforePages: boolean;
  readonly mobilePagesEmptyMigration: boolean;
  readonly mobileDockCovered: boolean;
  readonly phonePageOpen: boolean;
  readonly phonePageConversation: boolean;
  readonly onPushedMobileScreen: boolean;
  readonly mobileTabRootVisible: boolean;
  readonly mobileDockPhase: string;
  readonly searchInMessageColumn: boolean;
  readonly listTransitionChannel: boolean;
  readonly listTransitionPage: boolean;
  readonly listTransitionFree: boolean;
  readonly listTransitionConversationOverList: boolean;
  readonly listTransitionListShowing: boolean;
  readonly dockTabRootShowing: boolean;
}

export interface WvmMobileDockStateInput {
  readonly view: string;
  readonly dockTabView: string;
  readonly dockTabIndex: number;
  readonly isMobileViewport: boolean;
  readonly bridgeClient?: string | undefined;
  readonly bridgePlatform?: string | undefined;
  readonly loading: boolean;
  readonly hasUser: boolean;
  readonly hasSelectedChannel: boolean;
  readonly hasSelectedChannelId: boolean;
  readonly composingConversation: boolean;
  readonly selectedPageId?: string | undefined;
  readonly overviewPageId: string;
  readonly hasAgentConfigDialog: boolean;
  readonly mobileChannelDetailsOpen: boolean;
  readonly searchSurfaceActive: boolean;
  readonly workspaceSearchOpen: boolean;
  readonly hasPageFromOverview: boolean;
  readonly isCompanion: boolean;
  readonly isDockTabView: boolean;
  readonly pageTreeEmpty: boolean;
  readonly canMovePages: boolean;
}

export interface WvmMobileInlineActionItem {
  readonly key: string;
  readonly icon: string;
  readonly label: string;
  readonly destructive: boolean;
}

export interface WvmMobileInlineActionsModel {
  readonly ariaLabel: string;
  readonly items: WvmMobileInlineActionItem[];
}

export interface WvmMobileRowModel {
  readonly ariaLabel: string;
  readonly badgeTitle: string;
}

export interface WvmNavRouteSettledInput {
  readonly view: string;
  readonly routeView: string;
  readonly composingConversation: boolean;
  readonly routeChannelId?: string | undefined;
  readonly selectedChannelId?: string | undefined;
  readonly selectedPageId?: string | undefined;
  readonly locationPageId?: string | undefined;
  readonly overviewPageId: string;
}

export interface WvmOnboardingVisibility {
  readonly channelsLoaded: boolean;
  readonly catalogPending: boolean;
  readonly keepHarnessSetup: boolean;
  readonly agentsLoaded: boolean;
  readonly resolvingConversation: boolean;
  readonly emptyLanding: boolean;
  readonly welcomeEligibility: boolean;
  readonly welcomePending: boolean;
  readonly showSpaceAgentSetup: boolean;
  readonly showSpaceFirstTask: boolean;
  readonly showMobileAgentSetup: boolean;
  readonly showZeroSpaceStart: boolean;
}

export interface WvmOnboardingVisibilityInput {
  readonly hasToken: boolean;
  readonly hasCurrentSpaceId: boolean;
  readonly loadingWorkspace: boolean;
  readonly startupRootLoaded: boolean;
  readonly hasStartupRootError: boolean;
  readonly registrationSuccess: boolean;
  readonly installedEnablingAll: boolean;
  readonly bringingLocal: boolean;
  readonly hasInstalledError: boolean;
  readonly installedCandidateCount: number;
  readonly installedReady: boolean;
  readonly view: string;
  readonly hasSelectedChannel: boolean;
  readonly hasRouteChannelId: boolean;
  readonly hasRouteKeyOrSelectedId: boolean;
  readonly spaceAgentSetupKind: string;
  readonly spaceFirstTaskKind: string;
  readonly spaceChannelCount: number;
  readonly welcomeQueryPending: boolean;
  readonly isMobileViewport: boolean;
  readonly spacesLoaded: boolean;
  readonly spaceCount: number;
  readonly composingConversation: boolean;
}

export interface WvmOpenedPageBarModel {
  readonly id?: string | undefined;
  readonly title: string;
  readonly back?: string | undefined;
}

export interface WvmOverviewRegDerived {
  readonly online: boolean;
  readonly state: string;
  readonly working: number;
  readonly attentionBrief?: string | undefined;
  readonly detail: string;
  readonly hasUsage: boolean;
  readonly usagePercent: number;
  readonly usageHigh: boolean;
}

export interface WvmOverviewRegInput {
  readonly activityState: string;
  readonly activityWorking: number;
  readonly activityBrief?: string | undefined;
  readonly activityLine: string;
  readonly missingKind?: string | undefined;
  readonly isSignedOut: boolean;
  readonly hasLiveMachineOnline: boolean;
  readonly liveMachineOnline: boolean;
  readonly hasTightestUsage: boolean;
  readonly tightestUsagePercent: number;
  readonly tightestUsageTone: string;
}

export interface WvmOwnWebPageInput {
  readonly isCurrentUser: boolean;
  readonly title?: string | undefined;
  readonly href?: string | undefined;
}

export interface WvmOwnWebPageItem {
  readonly title: string;
  readonly href: string;
}

export interface WvmRebornButtonModel {
  readonly ariaLabel: string;
  readonly label: string;
}

export interface WvmRemoveDeclarationPlan {
  readonly action: string;
  readonly nextBody: string;
}

export interface WvmResolveCursorTreeInput {
  readonly suppressed: boolean;
  readonly cursorBlockId: string;
  readonly displayBodyLength: number;
  readonly writing: boolean;
  readonly streamActive: boolean;
  readonly advancing: boolean;
  readonly activeCursor?: WvmActiveInlineCursor | undefined;
  readonly hasActiveEditRange: boolean;
  readonly activeEditStart: number;
  readonly activeEditEnd: number;
  readonly workingCursor?: WvmRowCursorDescriptor | undefined;
  readonly extraActiveCursors: WvmRowCursorDescriptor[];
  readonly parkedCursors: WvmRowCursorDescriptor[];
  readonly hasReadingFocus: boolean;
  readonly readingFocusActorId: string;
  readonly readingFocusStart: number;
  readonly readingFocusEnd: number;
}

export interface WvmResolvedCursorNode {
  readonly sourceKind: string;
  readonly sourceIndex: number;
  readonly actorKey: string;
  readonly blockId: string;
  readonly color: string;
  readonly actorKind: string;
  readonly actorId: string;
  readonly label: string;
  readonly statusText?: string | undefined;
  readonly liveInstanceId?: string | undefined;
  readonly live: boolean;
  readonly parked: boolean;
  readonly streaming: boolean;
  readonly typing: boolean;
  readonly statusAriaLabel?: string | undefined;
  readonly hasEditOffsets: boolean;
  readonly editStartOffset: number;
  readonly editEndOffset: number;
  readonly hasSelection: boolean;
  readonly selectionStart: number;
  readonly selectionEnd: number;
}

export interface WvmResolvedCursorTree {
  readonly primary?: WvmResolvedCursorNode | undefined;
  readonly extras: WvmResolvedCursorNode[];
}

export interface WvmRowCapabilities {
  readonly isOutboundPending: boolean;
  readonly unsentStatus?: string | undefined;
  readonly previewRemoteEdit: boolean;
  readonly isActivelyStreaming: boolean;
  readonly canDismissProblemNotice: boolean;
  readonly canCoEditBlock: boolean;
  readonly isAlwaysLiveSurface: boolean;
  readonly editRequested: boolean;
  readonly canEditMessage: boolean;
  readonly canRecallMessage: boolean;
  readonly canToggleDefaultBlockFold: boolean;
}

export interface WvmRowCapabilitiesInput {
  readonly isJoined: boolean;
  readonly contextOnly: boolean;
  readonly inPageMargin: boolean;
  readonly recalled: boolean;
  readonly writing: boolean;
  readonly sendStatus?: string | undefined;
  readonly hasLocalSave: boolean;
  readonly streamActive: boolean;
  readonly smoothAdvancing: boolean;
  readonly hasRemoteEditDraft: boolean;
  readonly liveEditActive: boolean;
  readonly liveEditFocused: boolean;
  readonly hasBlockStreamText: boolean;
  readonly hasPersistedStreamOverlay: boolean;
  readonly isHumanReadOnly: boolean;
  readonly hasMessageId: boolean;
  readonly hasOnDismissProblem: boolean;
  readonly hasSignedOutRequestedBy: boolean;
  readonly isDismissibleProblemMetadata: boolean;
  readonly hasAnyProblemNotice: boolean;
  readonly hasCardBody: boolean;
  readonly hasWorkActivity: boolean;
  readonly isEvent: boolean;
  readonly hasGitHubSlip: boolean;
  readonly hasConnectorInvocation: boolean;
  readonly hasGoalCommand: boolean;
  readonly senderKind: string;
  readonly own: boolean;
  readonly hasParsedReductionRequest: boolean;
  readonly hasResolvedBlockFold: boolean;
  readonly isVoiceBlock: boolean;
  readonly displayBody: string;
  readonly plainTextMaxLength: number;
  readonly startsWithComments: boolean;
  readonly hasOpenReductionAnchors: boolean;
  readonly hasInstanceMentionInMultiPara: boolean;
  readonly hasContinuationInvocations: boolean;
  readonly isDirectHttpsMediaLink: boolean;
  readonly hasQuotedAttachmentImage: boolean;
  readonly carriesNorn: boolean;
}

export interface WvmRowContextMenuPoint {
  readonly x: number;
  readonly y: number;
}

export interface WvmRowCursorDescriptor {
  readonly sourceIndex: number;
  readonly actorKind: string;
  readonly actorId: string;
  readonly color: string;
  readonly label: string;
  readonly verbText?: string | undefined;
  readonly liveInstanceId?: string | undefined;
  readonly showCaret: boolean;
  readonly hasClampedChar: boolean;
  readonly clampedStart: number;
  readonly clampedEnd: number;
  readonly hasSelection: boolean;
  readonly selectionStart: number;
  readonly selectionEnd: number;
}

export interface WvmSidebarSectionBucket {
  readonly kind: string;
  readonly label: string;
  readonly hasCount: boolean;
  readonly count: number;
  readonly channelIndices: number[];
}

export interface WvmSidebarSectionChannelInput {
  readonly id: string;
  readonly waitsOnReader: boolean;
  readonly pinned: boolean;
}

export interface WvmSidebarViewState {
  readonly isMaintainer: boolean;
  readonly paintedReady: boolean;
  readonly showSkeletonActive: boolean;
  readonly showFlowError: boolean;
  readonly flowErrorMessage?: string | undefined;
  readonly canRetryFlowError: boolean;
  readonly canDismissFlowError: boolean;
  readonly showEmptyFlows: boolean;
  readonly flowPaneBounded: boolean;
  readonly virtuosoInitialItemCount: number;
}

export interface WvmSidebarViewStateInput {
  readonly memberRole?: string | undefined;
  readonly loading: boolean;
  readonly rootCatalogLoading: boolean;
  readonly rootCatalogLoaded: boolean;
  readonly pinsReady: boolean;
  readonly paintedConfirmed: boolean;
  readonly visibleChannelCount: number;
  readonly rootCatalogError?: string | undefined;
  readonly error?: string | undefined;
  readonly spacesError?: string | undefined;
  readonly unifiedDesktop: boolean;
  readonly orderedUnifiedCount: number;
  readonly desktopInitialRows: number;
}

export interface WvmSpaceRenameValidation {
  readonly shouldSubmit: boolean;
  readonly trimmedName: string;
  readonly resetToCurrentName: boolean;
}

export interface WvmSpaceSwitcherInputItem {
  readonly id: string;
  readonly name: string;
  readonly memberCount: number;
  readonly roleLabel: string;
  readonly ownerLabel: string;
  readonly disambiguatorId: string;
}

export interface WvmSpaceSwitcherRowModel {
  readonly id: string;
  readonly selected: boolean;
  readonly duplicateName: boolean;
  readonly memberLabel: string;
  readonly metaLabel: string;
  readonly tooltipTitle: string;
}

export interface WvmSpaceSwitcherViewModel {
  readonly currentSpacePending: boolean;
  readonly renamingCurrentSpace: boolean;
  readonly showDefaultBuildingIcon: boolean;
  readonly headerDisplayName: string;
  readonly triggerAriaLabel?: string | undefined;
  readonly rows: WvmSpaceSwitcherRowModel[];
}

export interface WvmStageQuoteInput {
  readonly isDraft: boolean;
  readonly hasChannelId: boolean;
  readonly canUseSelectedChannel: boolean;
  readonly hasTypedText: boolean;
  readonly hasBoundBlockId: boolean;
  readonly boundMatchesLastRowOrNoLastRow: boolean;
  readonly previousPosition?: string | undefined;
  readonly tailDraftMatchesChannel: boolean;
  readonly hasSuppressedTailClientIds: boolean;
}

export interface WvmStageQuotePlan {
  readonly position: string;
  readonly materializeLead: boolean;
  readonly openTailDraft: boolean;
  readonly scrollToBottom: boolean;
}

export interface WvmStartupShellLayout {
  readonly hidesDesktopSidebar: boolean;
  readonly isToolLayout: boolean;
  readonly mobileTitle: string;
  readonly showWindowsCaptionBand: boolean;
  readonly surfaceMode: string;
}

export interface WvmStartupShellLayoutInput {
  readonly view: string;
  readonly viewLabel: string;
  readonly hidesDesktopSidebar: boolean;
  readonly desktopFrameClass?: string | undefined;
}

export interface WvmTimelineLoadingState {
  readonly timelineLoading: boolean;
  readonly desktopTailHasHistory: boolean;
  readonly mainDesktopDocumentTailEligible: boolean;
}

export interface WvmTimelineTailState {
  readonly timelineLoading: boolean;
  readonly desktopTailHasHistory: boolean;
  readonly mainDesktopDocumentTailEligible: boolean;
  readonly unifiedDocumentTail: boolean;
  readonly continuousEnd: boolean;
  readonly showTailSlot: boolean;
  readonly tailAutoFocus: boolean;
  readonly tailAriaLabel: string;
  readonly tailPlaceholder?: string | undefined;
  readonly tailShowRotatingHint: boolean;
  readonly inlineTailEditorMounted: boolean;
}

export interface WvmTimelineTailStateInput {
  readonly awaitingOpeningMemory: boolean;
  readonly resolvingConversation: boolean;
  readonly loadingWorkspace: boolean;
  readonly hasSelectedChannel: boolean;
  readonly hasSelectedChannelId: boolean;
  readonly timelineLength: number;
  readonly renderableHistoryLength: number;
  readonly hasThreadRootMessage: boolean;
  readonly channelCount: number;
  readonly catalogPending: boolean;
  readonly hasHistoryError: boolean;
  readonly loadingHistory: boolean;
  readonly historyRenderAuthorized: boolean;
  readonly isMobileViewport: boolean;
  readonly isCompanion: boolean;
  readonly isInlinePopover: boolean;
  readonly view: string;
  readonly hasActiveSurfaceChannel: boolean;
  readonly canUseSelectedChannel: boolean;
  readonly showSpaceAgentSetup: boolean;
  readonly showSpaceFirstTask: boolean;
  readonly surfaceKind: string;
  readonly unifiedTailDraftOpen: boolean;
  readonly inlineInsertOpen: boolean;
  readonly workspaceSearchOpen: boolean;
  readonly hasActiveTailDraft: boolean;
}

export interface WvmUnstageQuoteInput {
  readonly soft: boolean;
  readonly hasBoundBlock: boolean;
  readonly isDraft: boolean;
  readonly hasChannelId: boolean;
  readonly hasTypedText: boolean;
}

export interface WvmUnstageQuotePlan {
  readonly clearBoundAndOutbox: boolean;
  readonly releaseBoundSession: boolean;
  readonly clearChannelDraftAndDismiss: boolean;
  readonly clearNewConversationDraft: boolean;
  readonly dismissEmptyChannelTail: boolean;
}

export interface WvmVoiceActiveSurface {
  readonly kind: string;
  readonly id: string;
  readonly title: string;
  readonly isRestricted: boolean;
}

export interface WvmVoiceActiveSurfaceInput {
  readonly view: string;
  readonly selectedPageId?: string | undefined;
  readonly isSelectedPageVirtual: boolean;
  readonly selectedPageTitle?: string | undefined;
  readonly selectedPageAccessMode?: string | undefined;
  readonly hasSelectedChannel: boolean;
  readonly selectedChannelId?: string | undefined;
  readonly selectedChannelTitle?: string | undefined;
  readonly selectedChannelMode?: string | undefined;
  readonly currentSpaceId?: string | undefined;
  readonly currentSpaceName?: string | undefined;
}

export function wvmResolveCollaborativeCursorTree(input: WvmResolveCursorTreeInput): WvmResolvedCursorTree;

export function wvmPlanCursorBaseline(input: WvmCursorBaselineInput): WvmCursorBaselinePlan;

export function wvmShouldShowFullAuthorGutter(compact_layout: boolean, folds_discussion_head: boolean, hide_author_gutter: boolean, recalled: boolean, has_work_activity: boolean, is_event: boolean, has_author: boolean): boolean;

export function wvmIsCoEditTraceEnabled(recalled: boolean, editing: boolean, is_always_live_surface: boolean, has_card_body: boolean, writing: boolean, has_editor_color: boolean, is_pending_human_co_edit: boolean): boolean;

export function wvmShouldShowBrowserPageFooter(recalled: boolean, has_browser_page: boolean, folds_discussion_head: boolean, has_attributed_quote: boolean): boolean;

export function wvmCanSwipeCommentRow(has_quick_comment: boolean, editing: boolean, recalled: boolean, has_card_body: boolean, has_parsed_reduction: boolean, has_block_fold: boolean, is_block_fold_open: boolean, has_message_id: boolean): boolean;

export function wvmShouldCheckEventCard(sender_kind: string, is_system_fact: boolean, private_event_owner: boolean, has_github_slip: boolean, has_github_fact: boolean, has_work_activity: boolean): boolean;

export function wvmCanStartProseInteraction(can_co_edit: boolean, editing: boolean, is_voice_block: boolean, has_message_id: boolean, button: number): boolean;

export function wvmCanOpenFullRowContextMenu(has_hover: boolean, recalled: boolean, is_outbound_pending: boolean, live_edit_active: boolean, has_open_context_menu: boolean, is_excluded_target: boolean, has_non_collapsed_selection: boolean): boolean;

export function wvmFullRowHighlightVariant(is_jump_highlighted: boolean, has_card_body: boolean, has_context_menu: boolean, is_write_target: boolean): string;

export function wvmIsFastRestingEditKey(key: string): boolean;

export function wvmBuildRebornButtonModel(author: string, armed: boolean): WvmRebornButtonModel;

export function wvmSelectRichMessageBody(has_card_body: boolean, reduction_content: string | undefined, block_fold_display_body: string | undefined, display_body: string): string;

export function wvmIsPositiveAttachmentIndex(ref_id: string): boolean;

export function wvmPlanRemoveDeclaration(current_body: string, after_removal: string, has_attachments: boolean, can_recall: boolean): WvmRemoveDeclarationPlan;

export function wvmShouldShowRowProvenanceBadge(base_show: boolean, has_onboarding: boolean, has_connector_receipt: boolean, has_norn_request: boolean, has_signed_out: boolean, has_offline: boolean, has_launch_rejection: boolean, has_turn_failure: boolean, has_quota_retry: boolean): boolean;

export function wvmStripUserPrefix(identity_id: string): string;

export function wvmResolveAuthorClickAction(writing: boolean, sender_kind: string, reserved_system_agent: boolean, has_human_sender_user_id: boolean): string;

export function wvmBuildAttachmentTileModel(kind: string, name: string, mime_type: string | undefined, has_source: boolean, has_upload: boolean, has_media_progress: boolean): WvmAttachmentTileModel;

export function wvmFastContextMenuExcludedSelector(has_card_body: boolean): string;

export function wvmResolveFastContextMenuReturnFocus(on_gutter: boolean, on_resting_block: boolean, has_active_element: boolean, active_is_body: boolean, active_inside_row: boolean): string;

export function wvmResolveRowContextMenuPoint(client_x: number, client_y: number, rect_left: number, rect_top: number): WvmRowContextMenuPoint;

export function wvmBuildLocalSaveFailureModel(local_failure: string | undefined, has_conflicting_body: boolean, recalled: boolean): WvmLocalSaveFailureModel;

export function wvmPlanLiveEditCommit(input: WvmLiveEditCommitInput): WvmLiveEditCommitPlan;

export function wvmPlanRowCapabilities(input: WvmRowCapabilitiesInput): WvmRowCapabilities;

export function wvmResolveCardBodyRoute(input: WvmCardBodyRouteInput): WvmCardBodyRoutePlan;

export function wvmFastRowClassVariant(compact_layout: boolean, is_write_target: boolean): string;

export function wvmCanRenderFastGitHubSlipRow(input: WvmFastGitHubSlipInput): boolean;

export function wvmCanRenderFastRestingProseRow(input: WvmFastRestingProseInput): boolean;

export function wvmPlanCompanionState(input: WvmCompanionStateInput): WvmCompanionState;

export function wvmDeriveTimelineLoadingState(awaiting_opening_memory: boolean, resolving_conversation: boolean, loading_workspace: boolean, has_selected_channel: boolean, has_selected_channel_id: boolean, timeline_length: number, renderable_history_length: number, has_thread_root_message: boolean, channel_count: number, catalog_pending: boolean, has_history_error: boolean, loading_history: boolean, history_render_authorized: boolean, is_mobile_viewport: boolean, is_companion: boolean, view: string, has_active_surface_channel: boolean, show_space_agent_setup: boolean, show_space_first_task: boolean): WvmTimelineLoadingState;

export function wvmPlanDropFilesRoute(is_main_draft_channel: boolean, has_selected_channel: boolean, has_target_block_id: boolean): string;

export function wvmShouldSuppressInlineTailPresence(is_inline_popover: boolean, inline_engaged: boolean, has_staged_lead_markdown: boolean, has_bound_block_id: boolean): boolean;

export function wvmPlanInlineOutboxChange(full_body: string, has_bound_channel: boolean, has_current_space_id: boolean): string;

export function wvmResolveBoundTailTargetChannel(mapped_channel_id: string | undefined, created_channel_id: string | undefined, selected_channel_id: string | undefined): string | undefined;

export function wvmPlanChannelMediaIntakeActive(view: string, has_selected_channel: boolean, can_use_selected_channel: boolean, composing_conversation: boolean, timeline_loading: boolean, is_main_draft_channel: boolean, has_current_space: boolean, has_token: boolean, workspace_search_open: boolean, has_deleting_channel: boolean): boolean;

export function wvmPlanDraftFirstSaveFailure(has_committed_id: boolean, silent_pending: boolean, has_described_error: boolean, requires_sign_in: boolean, retryable: boolean, first_save_failure: string | undefined): WvmFirstSaveFailurePlan;

export function wvmPlanInlineHeightReport(natural_height: number, last_reported: number, has_staged_quote: boolean, follow_quote: boolean, scroll_height: number, scroll_top: number, client_height: number): WvmInlineHeightReportPlan;

export function wvmUpdateInlineQuoteFollow(prev_follow: boolean, is_near_bottom: boolean, current_scroll_top: number, last_scroll_top: number, ms_since_user_gesture: number): boolean;

export function wvmPlanUnstageQuote(input: WvmUnstageQuoteInput): WvmUnstageQuotePlan;

export function wvmPlanStageQuote(input: WvmStageQuoteInput): WvmStageQuotePlan;

export function wvmShouldMinimizeInlinePopoverOnEscape(key: string, default_prevented: boolean, meta_key: boolean, ctrl_key: boolean, alt_key: boolean, inside_overlay: boolean, inside_live_editor: boolean, live_editor_text: string): boolean;

export function wvmShouldBumpInlinePopoverEditing(key: string, meta_key: boolean, ctrl_key: boolean, alt_key: boolean, inside_live_editor: boolean): boolean;

export function wvmPlanChannelTailKeydown(default_prevented: boolean, meta_key: boolean, ctrl_key: boolean, alt_key: boolean, is_composing: boolean, key: string, should_ignore_target: boolean): string;

export function wvmPlanPrefillCommandInsert(existing_body: string, command_prefix: string): WvmComposeInsertResult;

export function wvmPlanComposeMentionInsert(existing_body: string, mention: string): WvmComposeInsertResult;

export function wvmPlanTimelineTailState(input: WvmTimelineTailStateInput): WvmTimelineTailState;

export function wvmResolveToolSurfaceViews(view: string, dock_tab: string, is_fleet: boolean): string[];

export function wvmHasPageSectionFocus(block_id: string | undefined, has_from: boolean, focus_text_count: number, has_initial_mode: boolean): boolean;

export function wvmIsWorkspaceAppPath(pathname: string): boolean;

export function wvmDeriveHarnessSetupFlags(has_token: boolean, loading_workspace: boolean, registration_success: boolean, installed_enabling_all: boolean, bringing_local: boolean, has_installed_error: boolean, installed_candidate_count: number): WvmHarnessSetupFlags;

export function wvmDeriveCatalogLoadState(has_token: boolean, has_current_space_id: boolean, loading_workspace: boolean, startup_root_loaded: boolean, has_startup_root_error: boolean): WvmCatalogLoadState;

export function wvmShouldOfferCreateForView(target_view: string, can_create_channel: boolean): boolean;

export function wvmResolveIosNativeActiveView(pending_view: string | undefined, is_mobile_viewport: boolean, view: string, selected_page_id: string | undefined, overview_page_id: string, is_fleet_view: boolean): string;

export function wvmPlanStartupReportDelayMs(has_selected_channel_id: boolean, resolving_conversation: boolean, timeline_loading: boolean, has_history_error: boolean, settle_ms: number): number;

export function wvmPlanEditorPreloadSchedule(composing_conversation: boolean, startup_background_ready: boolean, has_selected_channel_id: boolean, timeline_loading: boolean, is_mobile_viewport: boolean): WvmEditorPreloadSchedule;

export function wvmIsNewFlowShortcut(default_prevented: boolean, is_composing: boolean, meta_key: boolean, ctrl_key: boolean, shift_key: boolean, alt_key: boolean, key: string): boolean;

export function wvmPlanChannelPermissions(input: WvmChannelPermissionsInput): WvmChannelPermissions;

export function wvmPlanConversationSurfaceLayout(input: WvmConversationSurfaceLayoutInput): WvmConversationSurfaceLayout;

export function wvmCollectOwnWebPages(items: readonly WvmOwnWebPageInput[], max_count: number): WvmOwnWebPageItem[];

export function wvmBuildInlineMentionCandidates(agents: readonly WvmMentionAgentInput[], members: readonly WvmMentionMemberInput[]): WvmMentionCandidate[];

export function wvmBuildIssueReportClientLabel(has_desktop_bridge: boolean, bridge_client: string | undefined, context_platform: string | undefined, bridge_platform: string | undefined, context_version: string | undefined, web_build_id: string): string;

export function wvmDeriveOverviewRegRow(input: WvmOverviewRegInput): WvmOverviewRegDerived;

export function wvmPlanVoiceActiveSurface(input: WvmVoiceActiveSurfaceInput): WvmVoiceActiveSurface;

export function wvmPlanSpaceOnboardingVisibility(input: WvmOnboardingVisibilityInput): WvmOnboardingVisibility;

export function wvmResolveOpenedPageBar(phone_page_open: boolean, selected_page_id: string | undefined, selected_page_title: string | undefined, phone_page_conversation: boolean, page_from_overview: string | undefined, overview_page_id: string, overview_title: string, dream_page_id: string, dream_title: string): WvmOpenedPageBarModel | undefined;

export function wvmPlanMobileBackAction(input: WvmMobileBackActionInput): string;

export function wvmPlanLeavePageAction(selected_page_id: string | undefined, page_from_overview: string | undefined, is_mobile_viewport: boolean, overview_page_id: string): string;

export function wvmPlanChangeDockTab(input: WvmChangeDockTabInput): WvmChangeDockTabPlan;

export function wvmPlanMobileDockState(input: WvmMobileDockStateInput): WvmMobileDockState;

export function wvmIsNavRouteSettled(input: WvmNavRouteSettledInput): boolean;

export function wvmDeriveActiveNavMeta(input: WvmActiveNavMetaInput): WvmActiveNavMeta;

export function wvmPlanStartupShellLayout(input: WvmStartupShellLayoutInput): WvmStartupShellLayout;

export function wvmDeriveMobileChannelListState(input: WvmMobileChannelListStateInput): WvmMobileChannelListState;

export function wvmBuildMobileRowModel(channel_title: string, has_mention: boolean): WvmMobileRowModel;

export function wvmShouldStartLongPress(is_primary: boolean, pointer_type: string, button: number): boolean;

export function wvmResolveMobileRowBadgeCount(same_channel: boolean, has_baseline_ready: boolean, listed_badge_count: number, computed_unread: number, attention_unread: number): number;

export function wvmShouldShowMobileChannelSkeleton(painted_confirmed: boolean, conversation_count: number, page_loading: boolean, pins_ready: boolean): boolean;

export function wvmBuildMobileInlineActionsModel(channel_title: string, pinned: boolean, has_mark_done: boolean, copy_state: string): WvmMobileInlineActionsModel;

export function wvmClassifyMobileRowKeydown(key: string, shift_key: boolean, inside_action: boolean): string;

export function wvmMobilePointerExceededTolerance(dx: number, dy: number, tolerance: number): boolean;

export function wvmBuildChannelNavItemModel(input: WvmChannelNavItemInput): WvmChannelNavItemModel;

export function wvmBuildChannelSecondLineModel(attention_count: number, has_mention: boolean, badge_count: number, human_member_count: number, avatar_item_count: number): WvmChannelSecondLineModel;

export function wvmPlanSpaceRowClickAction(has_open_in_own_window: boolean, meta_key: boolean, ctrl_key: boolean): string;

export function wvmValidateSpaceRename(has_current_space: boolean, current_name: string, draft_name: string, renaming_current_space: boolean): WvmSpaceRenameValidation;

export function wvmBuildSpaceSwitcherViewModel(spaces: readonly WvmSpaceSwitcherInputItem[], current_space_id: string | undefined, renaming_space_id: string | undefined, has_open_in_own_window: boolean, is_mac_platform: boolean): WvmSpaceSwitcherViewModel;

export function wvmBuildCreateButtonTitle(label: string, shortcut_label: string | undefined): string;

export function wvmBuildChannelContextMenuModel(channel_title: string, waits_on_reader: boolean, copy_state: string): WvmChannelContextMenuModel;

export function wvmClampChannelContextMenuPoint(input: WvmContextMenuPositionInput): WvmContextMenuPoint;

export function wvmDeriveSidebarViewState(input: WvmSidebarViewStateInput): WvmSidebarViewState;

export function wvmSliceDirectSectionCounts(section_counts: readonly number[], max_rows: number): number[];

export function wvmPartitionChannelListSections(channels: readonly WvmSidebarSectionChannelInput[], needs_you_label: string, recent_label: string): WvmSidebarSectionBucket[];

export function wvmChannelActivityAt(input: WvmChannelActivityInput): string | undefined;
