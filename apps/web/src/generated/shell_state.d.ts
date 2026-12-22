// Generated from apps/web/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface MbtAddLocalWorkspaceGuardInput {
  readonly hasToken: boolean;
  readonly hasChooser: boolean;
}

export interface MbtAdministeredMemberInput {
  readonly hasToken: boolean;
  readonly hasUser: boolean;
  readonly hasSpace: boolean;
  readonly canInvite: boolean;
  readonly hasMember: boolean;
  readonly memberRole: string;
  readonly ownerRefusal: string;
}

export interface MbtAdministeredMemberResult {
  readonly allowed: boolean;
  readonly errorMessage: string;
}

export interface MbtAgentTraceInvalidateInput {
  readonly affectedChannelIds: string[];
  readonly currentTargetAction: string;
  readonly hasCurrentTarget: boolean;
  readonly targetChannelId?: string | undefined;
}

export interface MbtAgentTraceInvalidatePlan {
  readonly shouldPurgeReplicas: boolean;
  readonly cancelBootstrap: boolean;
  readonly clearPanelState: boolean;
  readonly closeTarget: boolean;
  readonly bumpRevision: boolean;
}

export interface MbtAgentTraceReconcileInput {
  readonly allowedChannelIds: string[];
  readonly revalidateAll: boolean;
  readonly hasCurrentTarget: boolean;
  readonly targetChannelId?: string | undefined;
}

export interface MbtAgentTraceReconcilePlan {
  readonly clearAllReplicas: boolean;
  readonly cancelBootstrap: boolean;
  readonly clearPanelState: boolean;
  readonly closeTarget: boolean;
  readonly bumpRevision: boolean;
}

export interface MbtAppViewChangeInput {
  readonly nextView: string;
  readonly currentView: string;
  readonly hasSelectedPageId: boolean;
  readonly isMobileViewport: boolean;
}

export interface MbtAppViewChangePlan {
  readonly keepSelectedChannel: boolean;
  readonly keepSelectedPage: boolean;
  readonly clearSelectedPage: boolean;
  readonly clearSelectedChannel: boolean;
  readonly closeMobileDetails: boolean;
}

export interface MbtApplyChannelHistoryInput {
  readonly mode: string;
  readonly windowChanged: boolean;
  readonly hasMore: boolean;
  readonly hasUserId: boolean;
  readonly hasPrevRevision: boolean;
  readonly prevRevision: number;
  readonly hasNextRevision: boolean;
  readonly nextRevision: number;
  readonly messageCount: number;
  readonly isSelectedChannel: boolean;
}

export interface MbtApplyChannelHistoryPlan {
  readonly invalidateOlderPrefetch: boolean;
  readonly deleteAuthoritativeHead: boolean;
  readonly invalidateOpenBundle: boolean;
  readonly invalidatePageMessageEdits: boolean;
  readonly recordSwitchMessages: boolean;
  readonly prewarmTimeline: boolean;
}

export interface MbtApplyFocusHistoryInput {
  readonly needsPrefix: boolean;
  readonly hasHeldRevision: boolean;
  readonly heldRevision: number;
  readonly hasContentRevision: boolean;
  readonly contentRevision: number;
}

export interface MbtApplyFocusHistoryPlan {
  readonly action: string;
  readonly invalidateMessageHistoryQueries: boolean;
}

export interface MbtAttachmentIdentity {
  readonly id: string;
  readonly contentHash?: string | undefined;
}

export interface MbtAttachmentRefResolveInput {
  readonly refStr: string;
  readonly attachmentIds: string[];
}

export interface MbtAttachmentRefResolveResult {
  readonly kind: string;
  readonly index: number;
}

export interface MbtAuthoritativeHeadUpdateInput {
  readonly hasPrev: boolean;
  readonly prevHead: number;
  readonly hasCandidate: boolean;
  readonly candidateHead: number;
  readonly consecutiveOnly: boolean;
}

export interface MbtAuthoritativeHeadUpdateResult {
  readonly shouldUpdate: boolean;
  readonly nextHead: number;
}

export interface MbtAuthorizedHistoryItem {
  readonly messageId: string;
  readonly authorLabel: string;
  readonly body: string;
  readonly recalled: boolean;
  readonly hasSequence: boolean;
  readonly sequence: number;
}

export interface MbtBeginConversationRecoverInput {
  readonly hasConfirmed: boolean;
  readonly hasResolveResult: boolean;
  readonly isApiError: boolean;
  readonly apiErrorStatus: number;
}

export interface MbtBeginConversationRecoverPlan {
  readonly action: string;
}

export interface MbtCanonicalPathSyncInput {
  readonly view: string;
  readonly hasCurrentSpaceId: boolean;
  readonly location: string;
  readonly canonicalPath: string;
  readonly liveHash: string;
  readonly includeHash: boolean;
}

export interface MbtCanonicalPathSyncPlan {
  readonly shouldReplace: boolean;
  readonly replaceTarget: string;
  readonly browserPath: string;
}

export interface MbtChangeMessageGuardInput {
  readonly hasToken: boolean;
  readonly hasTargetChannelId: boolean;
  readonly hasMessageId: boolean;
  readonly isEvent: boolean;
  readonly targetIsSelected: boolean;
  readonly canUseSelectedChannel: boolean;
}

export interface MbtChannelNavigationPlan {
  readonly changingChannel: boolean;
  readonly clearComposing: boolean;
  readonly pendingExplicitSpaceId?: string | undefined;
  readonly loadingHistory: boolean;
  readonly stalePreviewTarget: boolean;
  readonly jumpAction: string;
  readonly switchMode: string;
}

export interface MbtChannelNavigationPlanInput {
  readonly channelId: string;
  readonly channelSpaceId: string;
  readonly currentSelectedChannelId?: string | undefined;
  readonly composingConversation: boolean;
  readonly resolvedAddressKind: string;
  readonly resolvedBlockId: string;
  readonly includeUrlHash: boolean;
  readonly hasSequence: boolean;
  readonly sequence: number;
  readonly hasChannelHead: boolean;
  readonly channelHead: number;
  readonly lastMessageId?: string | undefined;
  readonly hasImmediateHistory: boolean;
  readonly nextRouteSpaceId?: string | undefined;
  readonly fastSwitchSnapshotChannelId?: string | undefined;
  readonly canStageFastFrame0: boolean;
}

export interface MbtChannelReadSeqEntry {
  readonly channelId: string;
  readonly hasReadSequence: boolean;
  readonly readSequence: number;
}

export interface MbtChannelReadSeqUpdate {
  readonly channelId: string;
  readonly readSequence: number;
}

export interface MbtChannelRefCandidate {
  readonly id: string;
  readonly isThread: boolean;
  readonly threadRootChannelId?: string | undefined;
}

export interface MbtChannelSummarySyncInput {
  readonly hasMessageCount: boolean;
  readonly incomingMessageCount: number;
  readonly currentMessageCount: number;
  readonly hasUpdatedAt: boolean;
  readonly incomingUpdatedAtMs: number;
  readonly currentUpdatedAtMs: number;
  readonly hasLastMessage: boolean;
  readonly incomingPreviewTimeMs: number;
  readonly hasCurrentLastMessage: boolean;
  readonly currentPreviewTimeMs: number;
  readonly lastMessageSameValue: boolean;
}

export interface MbtChannelSummarySyncPlan {
  readonly changed: boolean;
  readonly nextMessageCount: number;
  readonly useIncomingUpdatedAt: boolean;
  readonly useIncomingLastMessage: boolean;
}

export interface MbtChannelVisibilityGuardInput {
  readonly hasToken: boolean;
  readonly updatingVisibility: boolean;
  readonly currentMode: string;
  readonly nextMode: string;
}

export interface MbtCliSessionSavedStepInput {
  readonly savedDaemon?: string | undefined;
  readonly firstSession: boolean;
}

export interface MbtCliSessionSavedStepPlan {
  readonly action: string;
}

export interface MbtCliSessionSyncGuardInput {
  readonly hasSaveCliSession: boolean;
  readonly hasStartDaemon: boolean;
  readonly hasToken: boolean;
  readonly tokenMatchesLastSynced: boolean;
  readonly firstSession: boolean;
  readonly needsSessionSync: boolean;
}

export interface MbtCollaboratorActionPayloadInput {
  readonly kind: string;
  readonly target: string;
  readonly hasOrdinal: boolean;
  readonly ordinal: number;
  readonly instanceId?: string | undefined;
  readonly hasTo: boolean;
  readonly toAgent: string;
  readonly toOrdinal: number;
}

export interface MbtCommittedAttachmentRef {
  readonly attachmentId: string;
  readonly contentHash?: string | undefined;
}

export interface MbtConnectorResultChannelCandidate {
  readonly id: string;
  readonly isThread: boolean;
}

export interface MbtCreateNewConversationInput {
  readonly hasToken: boolean;
  readonly hasUser: boolean;
  readonly hasCurrentSpaceId: boolean;
  readonly userName?: string | undefined;
  readonly userEmail?: string | undefined;
  readonly customName?: string | undefined;
  readonly isExtensionCompanion: boolean;
  readonly hasStandbyCollaborator: boolean;
}

export interface MbtCreateNewConversationPlan {
  readonly allowed: boolean;
  readonly errorMessage: string;
  readonly memberName: string;
  readonly explicitName: string;
  readonly useExplicitName: boolean;
  readonly includeCreatedByExtension: boolean;
  readonly hasExtraMeta: boolean;
}

export interface MbtCreateReceiptSeedInput {
  readonly historyHeadSequence: number;
  readonly historyBookHasChannel: boolean;
}

export interface MbtCreateSpacePlan {
  readonly status: string;
  readonly errorMessage: string;
  readonly name: string;
  readonly clearStateInput: boolean;
}

export interface MbtCreateSpacePlanInput {
  readonly hasToken: boolean;
  readonly creatingSpace: boolean;
  readonly nameOverride?: string | undefined;
  readonly stateSpaceName: string;
}

export interface MbtDaemonStartGuardInput {
  readonly hasBridgeMethod: boolean;
  readonly hasLocalMachineName: boolean;
}

export interface MbtDaemonStartGuardPlan {
  readonly action: string;
  readonly errorMessage: string;
}

export interface MbtDeliverOutgoingInput {
  readonly hasToken: boolean;
  readonly hasAfterMessageId: boolean;
  readonly hasUnderMessageId: boolean;
  readonly silentPending: boolean;
  readonly attachmentCount: number;
  readonly uploadCount: number;
  readonly hasUserId: boolean;
  readonly isExtensionCompanion: boolean;
}

export interface MbtDeliverOutgoingPlan {
  readonly canDeliver: boolean;
  readonly scrollMode: string;
  readonly seedAttachmentMedia: boolean;
  readonly registerEmbedOutbox: boolean;
  readonly broadcastUpsert: boolean;
}

export interface MbtDesktopNotifEventCandidate {
  readonly id: string;
  readonly eventType: string;
  readonly channelId?: string | undefined;
  readonly isNativeNotification: boolean;
  readonly alreadyHandled: boolean;
}

export interface MbtDesktopNotifSelectInput {
  readonly hadKnownIds: boolean;
  readonly knownEventIds: string[];
  readonly events: MbtDesktopNotifEventCandidate[];
  readonly documentHidden: boolean;
  readonly documentHasFocus: boolean;
  readonly selectedChannelId?: string | undefined;
}

export interface MbtDesktopNotifSelectResult {
  readonly notifyIndex: number;
}

export interface MbtDesktopSetupAutoOpenInput {
  readonly hasDesktopBridge: boolean;
  readonly hasToken: boolean;
  readonly hasSetupStatus: boolean;
  readonly hasCompletedAt: boolean;
  readonly alreadyAutoOpened: boolean;
  readonly hasCurrentSpaceId: boolean;
}

export interface MbtDismissProblemPlan {
  readonly shouldRun: boolean;
  readonly cancelQuotaRetries: boolean;
}

export interface MbtDismissProblemPlanInput {
  readonly hasTargetChannelId: boolean;
  readonly hasToken: boolean;
  readonly targetIdCount: number;
  readonly retryIdCount: number;
}

export interface MbtEditMessagePlan {
  readonly hasBaseBody: boolean;
  readonly baseBody: string;
  readonly reusePriorCommandId: boolean;
  readonly shouldPublish: boolean;
  readonly shouldSeedMedia: boolean;
  readonly shouldCommitAttachments: boolean;
  readonly isAttachmentsOnly: boolean;
}

export interface MbtEditMessagePlanInput {
  readonly hasPrior: boolean;
  readonly priorStatus: string;
  readonly priorFailure: string;
  readonly priorBody: string;
  readonly priorBaseBody: string;
  readonly hasPreviousHeld: boolean;
  readonly previousHeldBody: string;
  readonly previousHeldRecalledOrDeleted: boolean;
  readonly hasOptionBaseBody: boolean;
  readonly optionBaseBody: string;
  readonly messageBody: string;
  readonly normalizedBody: string;
  readonly sameRecoveryOpIds: boolean;
  readonly attachmentsOnly: boolean;
  readonly newAttachmentCount: number;
  readonly hasChannel: boolean;
  readonly hasUserId: boolean;
}

export interface MbtEmbedDisplayState {
  readonly pendingSendCount: number;
  readonly announcePendingSends: boolean;
  readonly selectedChannelHasDisplayedRows: boolean;
  readonly announceChannelDisplayed: boolean;
}

export interface MbtEmbedDisplayStateInput {
  readonly isExtensionCompanion: boolean;
  readonly isExtensionInlinePopover: boolean;
  readonly hasSelectedChannel: boolean;
  readonly historyRenderAuthorized: boolean;
  readonly historyLength: number;
  readonly hasOutgoingForSelected: boolean;
  readonly creatingChannelCount: number;
  readonly pendingOutgoingCount: number;
}

export interface MbtEmbedOpenPlan {
  readonly action: string;
  readonly channelIdFromPath?: string | undefined;
}

export interface MbtEmbedStartPlan {
  readonly action: string;
  readonly targetSpaceId: string;
  readonly memberName: string;
}

export interface MbtEmbedStartPlanInput {
  readonly alreadyClaimed: boolean;
  readonly hasToken: boolean;
  readonly hasUser: boolean;
  readonly startSpaceId?: string | undefined;
  readonly currentSpaceId?: string | undefined;
  readonly userName?: string | undefined;
  readonly userEmail?: string | undefined;
  readonly startTitle?: string | undefined;
}

export interface MbtExtensionPendingCheckInput {
  readonly inOutgoing: boolean;
  readonly inOutboundClientIds: boolean;
  readonly inHistoryBook: boolean;
}

export interface MbtFastSwitchEligibilityInput {
  readonly channelInState: boolean;
  readonly isMobileViewport: boolean;
  readonly hasMobileFixture: boolean;
  readonly isExtensionCompanion: boolean;
  readonly currentView: string;
  readonly composingConversation: boolean;
  readonly hasSelectedPageId: boolean;
  readonly channelSpaceId: string;
  readonly currentSpaceId?: string | undefined;
  readonly nextRouteSpaceIdMatchesChannel: boolean;
  readonly hasDocumentTarget: boolean;
  readonly includeUrlHash: boolean;
  readonly documentTargetKind: string;
  readonly hasNextHash: boolean;
  readonly hasExistingTargetDraft: boolean;
  readonly targetIsThread: boolean;
  readonly currentIsThread: boolean;
  readonly hasLocalChanges: boolean;
}

export interface MbtFastSwitchTargetMatchInput {
  readonly hasDocumentTarget: boolean;
  readonly documentTargetKind: string;
  readonly documentTargetBlockId: string;
  readonly hasTailMessageId: boolean;
  readonly tailMessageId: string;
  readonly hasEffectiveTargetId: boolean;
  readonly effectiveTargetId: string;
}

export interface MbtFocusDispatchInput {
  readonly conversationViewOpen: boolean;
  readonly selectedChannelCreating: boolean;
  readonly selectedChannelId?: string | undefined;
  readonly sameSocket: boolean;
  readonly hasLastRequest: boolean;
  readonly lastRequestChannelId?: string | undefined;
  readonly relayConnected: boolean;
  readonly isMobilePowerClient: boolean;
  readonly nowMs: number;
  readonly lastMobileLeaveReconcileAtMs: number;
}

export interface MbtFocusDispatchPlan {
  readonly focusedChannelId?: string | undefined;
  readonly immediateDispatch: boolean;
  readonly skipDuplicate: boolean;
  readonly leavingFocusedChannel: boolean;
  readonly shouldMobileLeaveReconcile: boolean;
}

export interface MbtForgetDeletedChannelInput {
  readonly channelId: string;
  readonly selectedChannelId?: string | undefined;
  readonly isExtensionCompanion: boolean;
  readonly routeNamedChannelId?: string | undefined;
  readonly spaceAppPath?: string | undefined;
}

export interface MbtForgetDeletedChannelPlan {
  readonly clearSelection: boolean;
  readonly announceEmbedClear: boolean;
  readonly redirectRoute: boolean;
  readonly redirectPath: string;
}

export interface MbtHandoffAgentPlan {
  readonly action: string;
  readonly errorMessage: string;
  readonly target: string;
  readonly ordinal: number;
  readonly successorAgent: string;
  readonly targetChannelId?: string | undefined;
  readonly locale: string;
}

export interface MbtHandoffAgentPlanInput {
  readonly hasToken: boolean;
  readonly channelIdOverride?: string | undefined;
  readonly hasSelectedChannel: boolean;
  readonly canUseSelectedChannel: boolean;
  readonly requestInFlight: boolean;
  readonly channelInstanceId?: string | undefined;
  readonly parsedNaturalChannelInstanceId?: string | undefined;
  readonly parsedNaturalChannelId?: string | undefined;
  readonly selectedChannelId?: string | undefined;
  readonly mentionName: string;
  readonly instanceId: string;
  readonly rawSuccessorAgent?: string | undefined;
  readonly navigatorLanguage: string;
}

export interface MbtHeadCatchUpStepInput {
  readonly stillOpen: boolean;
  readonly pageIndex: number;
  readonly maxPages: number;
  readonly deltaAccepted: boolean;
  readonly hasMore: boolean;
  readonly messageCount: number;
  readonly cursor: number;
  readonly latestPageSequence: number;
}

export interface MbtHeadCatchUpStepPlan {
  readonly action: string;
  readonly collectMessages: boolean;
  readonly nextCursor: number;
}

export interface MbtHighWaterMergeInput {
  readonly hasPrev: boolean;
  readonly prevHeadSequence: number;
  readonly hasPrevRevision: boolean;
  readonly prevContentRevision: number;
  readonly hasChannel: boolean;
  readonly channelHeadSequence: number;
  readonly hasChannelRevision: boolean;
  readonly channelContentRevision: number;
  readonly hasRealtime: boolean;
  readonly realtimeHeadSequence: number;
  readonly hasRealtimeRevision: boolean;
  readonly realtimeContentRevision: number;
}

export interface MbtHighWaterMergeResult {
  readonly hasResult: boolean;
  readonly shouldStore: boolean;
  readonly nextHeadSequence: number;
  readonly hasNextRevision: boolean;
  readonly nextContentRevision: number;
}

export interface MbtHistoryCacheShownInput {
  readonly channelId: string;
  readonly selectedChannelId?: string | undefined;
  readonly hasChannel: boolean;
  readonly channelIsThread: boolean;
  readonly channelThreadRootId?: string | undefined;
  readonly hasSelectedChannel: boolean;
  readonly selectedThreadRootId?: string | undefined;
}

export interface MbtHistoryClearOrInvalidateInput {
  readonly mode: string;
  readonly hasChannelId: boolean;
  readonly channelId: string;
  readonly bookHasChannel: boolean;
  readonly isSelectedChannel: boolean;
  readonly hasLocalChanges: boolean;
}

export interface MbtHistoryClearOrInvalidatePlan {
  readonly action: string;
  readonly requestRevalidation: boolean;
}

export interface MbtHistoryPagePostProcessInput {
  readonly provesSequenceHead: boolean;
  readonly hasBeforeSequence: boolean;
  readonly hasBeforePosition: boolean;
  readonly hasAfterSequence: boolean;
  readonly replacesWindow: boolean;
  readonly hasBefore: boolean;
  readonly alreadyHasAuthoritativeHead: boolean;
  readonly hasPageHistoryHead: boolean;
  readonly pageHistoryHead: number;
  readonly latestPageSequence: number;
  readonly hasFreshInkReadState: boolean;
  readonly hasPrincipalAckedSequence: boolean;
}

export interface MbtHistoryPagePostProcessPlan {
  readonly shouldNoteAuthoritativeHead: boolean;
  readonly shouldUpdateFreshInk: boolean;
}

export interface MbtHistoryQueryScopeInput {
  readonly extendSnapshot: boolean;
  readonly freshWindow: boolean;
  readonly limit: number;
  readonly initialHistoryLimit: number;
  readonly hasBefore: boolean;
  readonly hasBeforeSequence: boolean;
  readonly hasBeforePosition: boolean;
  readonly hasAfterSequence: boolean;
  readonly hasCustomTimeout: boolean;
  readonly knownHead: number;
  readonly heldContentRevisionScope: number;
  readonly catalogContentRevision: number;
  readonly olderHistoryFetchTimeoutMs: number;
}

export interface MbtHistoryQueryScopePlan {
  readonly bypassCache: boolean;
  readonly contentRevision: number;
  readonly queryScopeHead: number;
  readonly isSequenceOlderQuery: boolean;
  readonly isPositionOlderQuery: boolean;
  readonly isOlderPageQuery: boolean;
  readonly isInitialTail: boolean;
  readonly tryTakePreload: boolean;
  readonly includeOpenBundle: boolean;
  readonly highPriority: boolean;
  readonly staleTimeMs: number;
  readonly useOlderTimeout: boolean;
  readonly timeoutMs: number;
  readonly enableOlderRetry: boolean;
}

export interface MbtHoldBottomInput {
  readonly hasRoot: boolean;
  readonly hasEditorAboveReplies: boolean;
  readonly underfilledSpacerHeight: number;
  readonly selectedChannelMatches: boolean;
  readonly hasHash: boolean;
  readonly hasPendingJump: boolean;
  readonly hasLiveDocAddress: boolean;
  readonly pinnedToBottom: boolean;
}

export interface MbtInstallDesktopCliResultInput {
  readonly ok: boolean;
  readonly reason?: string | undefined;
}

export interface MbtInstallDesktopCliResultPlan {
  readonly action: string;
}

export interface MbtInternalChannelLinkPlan {
  readonly action: string;
  readonly preloadUuid: boolean;
}

export interface MbtInternalChannelLinkPlanInput {
  readonly foundLocally: boolean;
  readonly hasToken: boolean;
  readonly hasFallbackHref: boolean;
  readonly hasPublicId: boolean;
  readonly hasCurrentSpaceId: boolean;
  readonly channelKey: string;
}

export interface MbtInternalLinkRouteInput {
  readonly hasPageLink: boolean;
  readonly pageLinkPageId?: string | undefined;
  readonly pageLinkPublicId?: string | undefined;
  readonly hasChannelLink: boolean;
}

export interface MbtInternalLinkRoutePlan {
  readonly action: string;
}

export interface MbtInterruptAgentPlan {
  readonly canSend: boolean;
  readonly cleanTarget: string;
  readonly busyKey: string;
  readonly hasOrdinal: boolean;
  readonly ordinal: number;
  readonly instanceId?: string | undefined;
}

export interface MbtInterruptAgentPlanInput {
  readonly hasToken: boolean;
  readonly hasSelectedChannel: boolean;
  readonly canUseSelectedChannel: boolean;
  readonly rawTarget: string;
  readonly instanceId?: string | undefined;
  readonly hasOrdinal: boolean;
  readonly ordinal: number;
}

export interface MbtInviteSpaceMembersInput {
  readonly hasToken: boolean;
  readonly hasUser: boolean;
  readonly hasSpace: boolean;
  readonly canInvite: boolean;
}

export interface MbtJumpSeekGuardInput {
  readonly hasToken: boolean;
  readonly selectedMatchesChannel: boolean;
  readonly hasPendingJump: boolean;
  readonly pendingMatchesRequest: boolean;
  readonly pendingMatchesChannel: boolean;
  readonly pendingMatchesMessage: boolean;
  readonly sequence: number;
}

export interface MbtJumpSeekPlan {
  readonly canSeek: boolean;
  readonly beforeSequence: number;
}

export interface MbtLastConversationReopenInput {
  readonly hasUserId: boolean;
  readonly alreadyChecked: boolean;
  readonly currentLocation: string;
  readonly savedAddress?: string | undefined;
}

export interface MbtLastConversationReopenPlan {
  readonly markChecked: boolean;
  readonly shouldReopen: boolean;
  readonly reopenAddress: string;
}

export interface MbtLifecycleGuardInput {
  readonly hasToken: boolean;
  readonly hasSelectedChannel: boolean;
  readonly canUseSelectedChannel: boolean;
  readonly isStopping: boolean;
  readonly isReborning: boolean;
}

export interface MbtLiveRequestCompleteInput {
  readonly hasUserId: boolean;
  readonly hasRequestedChannelId: boolean;
  readonly hasChannel: boolean;
  readonly hasHistoryRows: boolean;
  readonly hasOutgoingForChannel: boolean;
}

export interface MbtLiveTraceActivityInput {
  readonly hasInstance: boolean;
  readonly staleActivity?: string | undefined;
  readonly instanceActivity?: string | undefined;
  readonly instanceStatus: string;
  readonly hasInstanceId: boolean;
}

export interface MbtLocalActionGuardResult {
  readonly allowed: boolean;
  readonly errorMessage: string;
}

export interface MbtLocalSaveOverlayInput {
  readonly hasLocal: boolean;
  readonly hasFlushId: boolean;
  readonly localStatus: string;
  readonly localFailure: string;
  readonly hasBaseBody: boolean;
  readonly rebaseConflict: boolean;
  readonly isWriting: boolean;
}

export interface MbtLocalSaveOverlayResult {
  readonly mode: string;
  readonly localSave: string;
  readonly showConflictingBody: boolean;
}

export interface MbtLocalSetupReadyInput {
  readonly hasUser: boolean;
  readonly hasLocalMachineName: boolean;
  readonly daemonState: string;
  readonly localWorkspaceCount: number;
  readonly localManagedAgentCount: number;
}

export interface MbtMergeHistoryRevisionCheckInput {
  readonly hasIncomingRevision: boolean;
  readonly incomingRevision: number;
  readonly hasHeldRevision: boolean;
  readonly heldRevision: number;
}

export interface MbtMessageLinkSource {
  readonly isAgent: boolean;
  readonly originChannelId?: string | undefined;
  readonly relaySourceChannelId?: string | undefined;
}

export interface MbtObservedReadSeqEntry {
  readonly channelId: string;
  readonly readSequence: number;
}

export interface MbtOlderHistoryLoadGuardInput {
  readonly hasToken: boolean;
  readonly hasSelectedChannel: boolean;
  readonly historyLength: number;
  readonly hasOlderMessages: boolean;
  readonly inFlightSameChannel: boolean;
  readonly hasStagedPage: boolean;
  readonly scrollingMovesNoRows: boolean;
  readonly hasScrollRoot: boolean;
  readonly olderLoadFailed: boolean;
}

export interface MbtOlderHistoryLoadPlan {
  readonly action: string;
  readonly clearHistoryError: boolean;
  readonly setOlderLoading: boolean;
}

export interface MbtOlderPageCommitInput {
  readonly hasOpenBundle: boolean;
  readonly hasUserId: boolean;
  readonly hasOlderCursor: boolean;
  readonly hasMore: boolean;
  readonly cursorAdvanced: boolean;
  readonly hasServerContentRevision: boolean;
}

export interface MbtOlderPageCommitPlan {
  readonly applyOpenBundle: boolean;
  readonly noProgress: boolean;
  readonly olderBoundaryUnverified: boolean;
}

export interface MbtOlderPrefetchEligibilityInput {
  readonly hasToken: boolean;
  readonly hasSelectedChannelId: boolean;
  readonly conversationViewOpen: boolean;
  readonly loadingHistory: boolean;
  readonly hasOlderMessages: boolean;
  readonly hasBeforePosition: boolean;
  readonly canPrefetchInBackground: boolean;
  readonly historyChannelMatchesSelected: boolean;
}

export interface MbtOpenAgentCreateGuardInput {
  readonly hasUser: boolean;
  readonly hasCurrentSpace: boolean;
  readonly currentSpaceName: string;
  readonly canCreateAgent: boolean;
}

export interface MbtOpenAgentCreateGuardResult {
  readonly allowed: boolean;
  readonly errorMessage: string;
}

export interface MbtOpenHumanProfileInput {
  readonly targetUserId?: string | undefined;
  readonly currentUserId?: string | undefined;
  readonly targetSpaceId?: string | undefined;
  readonly currentSpaceId?: string | undefined;
}

export interface MbtOpenHumanProfilePlan {
  readonly profileUserId?: string | undefined;
  readonly useChangeAppView: boolean;
  readonly switchSpaceId: string;
}

export interface MbtOpeningFrameState {
  readonly selectedChannelProvisional: boolean;
  readonly selectedChannelKnown: boolean;
  readonly enteringStaleCachedChannel: boolean;
  readonly historyRenderAuthorized: boolean;
  readonly awaitingOpeningMemory: boolean;
}

export interface MbtOpeningFrameStateInput {
  readonly hasSelectedChannelId: boolean;
  readonly selectedChannelId: string;
  readonly hasAuthoritativeChannel: boolean;
  readonly hasProvisionalChannel: boolean;
  readonly hasMobileFixture: boolean;
  readonly hasUserId: boolean;
  readonly enteredChannelId?: string | undefined;
  readonly cachedWindowStale: boolean;
  readonly awaitingBundle: boolean;
  readonly heldMessageCount: number;
  readonly heldIsProvisional: boolean;
  readonly hasLocalChanges: boolean;
  readonly hasOpeningContext: boolean;
}

export interface MbtOutgoingFilterItem {
  readonly clientMessageId: string;
  readonly replyToMessageId?: string | undefined;
}

export interface MbtOutgoingSendFailureInput {
  readonly silentPending: boolean;
  readonly stillInOutgoing: boolean;
  readonly isDeadlineError: boolean;
  readonly isSentUploadFailed: boolean;
  readonly isApiError: boolean;
  readonly apiErrorStatus: number;
  readonly isExtensionCompanion: boolean;
}

export interface MbtOutgoingSendFailurePlan {
  readonly shouldHandle: boolean;
  readonly failedStatus: string;
  readonly errorSource: string;
  readonly ackEmbedOutbox: boolean;
  readonly reconcileUnconfirmed: boolean;
  readonly setHistoryError: boolean;
  readonly refreshSpaceAllowance: boolean;
  readonly clearEmbedPageThread: boolean;
}

export interface MbtOutgoingWatermarkInput {
  readonly currentMessageCount: number;
  readonly currentHistoryHeadSequence: number;
  readonly confirmedSequence: number;
}

export interface MbtOutgoingWatermarkResult {
  readonly nextMessageCount: number;
  readonly nextHistoryHeadSequence: number;
}

export interface MbtPointerRowIntentInput {
  readonly eventKind: string;
  readonly channelId: string;
  readonly pointerType: string;
  readonly button: number;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
  readonly switchTimingIsHitForChannel: boolean;
}

export interface MbtPointerRowIntentPlan {
  readonly clearDwell: boolean;
  readonly scheduleDwellPreload: boolean;
  readonly noteSwitchIntent: boolean;
  readonly preloadImmediately: boolean;
}

export interface MbtPreloadPlan {
  readonly action: string;
  readonly prefetchMissingEdits: boolean;
  readonly prefetchVerifiedEdits: boolean;
  readonly prefetchPrivateConnectors: boolean;
}

export interface MbtPreloadPlanInput {
  readonly hasToken: boolean;
  readonly hasUserId: boolean;
  readonly hasHeldWindow: boolean;
  readonly heldMessageCount: number;
  readonly heldIsStale: boolean;
  readonly heldHasOlderMessages: boolean;
  readonly heldNeedsMoreOpeningRows: boolean;
  readonly isWarming: boolean;
  readonly hasOpeningMemory: boolean;
  readonly hasVerifiedEdits: boolean;
  readonly hasHeldContentRevision: boolean;
}

export interface MbtPrepareFastSwitchInput {
  readonly hasMobileFixture: boolean;
  readonly hasUserId: boolean;
  readonly hasHeldWindow: boolean;
  readonly heldMessageCount: number;
  readonly hasOpeningContext: boolean;
  readonly cachedStale: boolean;
}

export interface MbtPurgeRevokedSpaceInput {
  readonly spaceId: string;
  readonly channelIdsInSpace: string[];
  readonly cachedChannelIdsInSpace: string[];
  readonly selectedChannelId?: string | undefined;
  readonly isExtensionCompanion: boolean;
  readonly hasUserId: boolean;
  readonly hasActiveTailStore: boolean;
  readonly broadcast: boolean;
}

export interface MbtPurgeRevokedSpacePlan {
  readonly shouldPurge: boolean;
  readonly affectedChannelIds: string[];
  readonly clearSelection: boolean;
  readonly announceEmbedClear: boolean;
  readonly removeUserQueries: boolean;
  readonly useTailStoreDelete: boolean;
  readonly useDirectSpaceCacheDelete: boolean;
  readonly shouldBroadcast: boolean;
}

export interface MbtQuestionnairePatchCheckInput {
  readonly hasHeld: boolean;
  readonly heldRecalled: boolean;
  readonly heldHasQuestionnaireState: boolean;
}

export interface MbtRebornAgentPlan {
  readonly action: string;
  readonly errorMessage: string;
  readonly target: string;
  readonly ordinal: number;
  readonly instanceId: string;
}

export interface MbtRebornAgentPlanInput {
  readonly blocked: boolean;
  readonly channelInstanceId?: string | undefined;
  readonly mentionName: string;
  readonly instanceId: string;
}

export interface MbtRebornSenderPlan {
  readonly action: string;
  readonly errorMessage: string;
  readonly target: string;
  readonly busyKey: string;
  readonly hasOrdinal: boolean;
  readonly ordinal: number;
}

export interface MbtRebornSenderPlanInput {
  readonly hasToken: boolean;
  readonly hasSelectedChannel: boolean;
  readonly canUseSelectedChannel: boolean;
  readonly target?: string | undefined;
  readonly senderInstanceId?: string | undefined;
  readonly senderMention?: string | undefined;
  readonly messageId?: string | undefined;
  readonly author: string;
}

export interface MbtRecallCrdtErrorInput {
  readonly isError: boolean;
  readonly errorMessage: string;
}

export interface MbtReconcileAppliedEntry {
  readonly status: string;
  readonly detail?: string | undefined;
  readonly code?: string | undefined;
}

export interface MbtReconcileAttachmentItem {
  readonly id: string;
  readonly contentHash?: string | undefined;
  readonly hasVersion: boolean;
  readonly version: number;
}

export interface MbtReconcileEvalInput {
  readonly ok: boolean;
  readonly actionKind: string;
  readonly applied: MbtReconcileAppliedEntry[];
  readonly firstPayloadError?: string | undefined;
  readonly fallbackError: string;
}

export interface MbtReconcileEvalResult {
  readonly ok: boolean;
  readonly errorMessage?: string | undefined;
  readonly errorCode?: string | undefined;
  readonly agentName?: string | undefined;
  readonly shouldReconcileInstances: boolean;
}

export interface MbtReconciledAttachmentMeta {
  readonly nextId: string;
  readonly nextVersion: number;
}

export interface MbtReconnectHostnameFallbackInput {
  readonly hostname?: string | undefined;
  readonly hostName?: string | undefined;
  readonly savedMachineId?: string | undefined;
  readonly machineId: string;
}

export interface MbtReconnectHostnameFallbackPlan {
  readonly ok: boolean;
  readonly hostname: string;
}

export interface MbtReconnectOwnerSwitchInput {
  readonly action: string;
  readonly handoffUserId?: string | undefined;
  readonly sessionUserId: string;
  readonly handoffDaemon?: string | undefined;
}

export interface MbtReconnectPostSaveInput {
  readonly savedOk: boolean;
  readonly savedDaemon?: string | undefined;
  readonly savedMachineId?: string | undefined;
  readonly contextMachineId?: string | undefined;
}

export interface MbtReconnectPostSavePlan {
  readonly action: string;
  readonly machineId: string;
}

export interface MbtReconnectPrecheckInput {
  readonly action: string;
  readonly hasSaveCliSession: boolean;
  readonly hasStartDaemon: boolean;
  readonly hasRestartDaemon: boolean;
  readonly hasToken: boolean;
  readonly hasUser: boolean;
  readonly localActionBusy: boolean;
}

export interface MbtRegistrationCommandBuildInput {
  readonly commandId: string;
  readonly spaceId: string;
  readonly ownerUserId: string;
  readonly machineId: string;
  readonly harness: string;
  readonly displayName: string;
  readonly models: string[];
  readonly description: string;
  readonly availability: string;
  readonly capabilitiesJson: string;
  readonly launchRuntime: string;
  readonly launchRuntimeArgs: string[];
  readonly backend?: string | undefined;
  readonly accessJson?: string | undefined;
  readonly defaultWorkspace?: string | undefined;
}

export interface MbtRemoteHistoryApplyInput {
  readonly incomingCount: number;
  readonly hasClientMessageId: boolean;
  readonly hasFirstConfirmedId: boolean;
  readonly hasUserId: boolean;
  readonly isSelectedChannel: boolean;
  readonly anyBeforeHeldCursor: boolean;
}

export interface MbtRemoteHistoryApplyPlan {
  readonly shouldApply: boolean;
  readonly mapClientMessageId: boolean;
  readonly filterOutgoingByClientId: boolean;
  readonly invalidateOlderPrefetcher: boolean;
  readonly setHistoryChannelAndStopLoading: boolean;
}

export interface MbtRenameEntityInput {
  readonly hasToken: boolean;
  readonly busy: boolean;
  readonly rawName: string;
  readonly stripHashes: boolean;
  readonly emptyError: string;
}

export interface MbtRenameEntityPlan {
  readonly status: string;
  readonly errorMessage: string;
  readonly nextName: string;
}

export interface MbtRenderableOutgoingMatch {
  readonly outgoingIndex: number;
  readonly hasReplyTarget: boolean;
  readonly replyMessageId: string;
  readonly replyAuthor: string;
  readonly replyBody: string;
  readonly hasReplySequence: boolean;
  readonly replySequence: number;
}

export interface MbtReopenedFallbackInput {
  readonly reopenedAddress?: string | undefined;
  readonly hasHistoryError: boolean;
  readonly browserPath: string;
}

export interface MbtReopenedFallbackPlan {
  readonly shouldFallback: boolean;
  readonly listPath: string;
}

export interface MbtResolveUnsentInput {
  readonly foundOutgoing: boolean;
  readonly outgoingStatus: string;
  readonly action: string;
  readonly hasChannel: boolean;
  readonly hasToken: boolean;
  readonly isExtensionCompanion: boolean;
  readonly attachmentCount: number;
  readonly uploadCount: number;
}

export interface MbtResolveUnsentPlan {
  readonly mode: string;
  readonly registerEmbedOutbox: boolean;
}

export interface MbtRevisionSidecarInvalidationInput {
  readonly hasUserId: boolean;
  readonly hasPrevRevision: boolean;
  readonly prevRevision: number;
  readonly hasNextRevision: boolean;
  readonly nextRevision: number;
}

export interface MbtRevisionSidecarInvalidationPlan {
  readonly shouldInvalidate: boolean;
  readonly invalidateOpenBundle: boolean;
  readonly invalidatePageMessageEdits: boolean;
}

export interface MbtRevokeProvisionalChannelInput {
  readonly channelId: string;
  readonly selectedChannelId?: string | undefined;
  readonly inRealtime: boolean;
  readonly inChannelsList: boolean;
}

export interface MbtRevokedSpacesAuditInput {
  readonly spacesLoaded: boolean;
  readonly authorizedSpaceIds: string[];
  readonly selectedChannelSpaceId?: string | undefined;
  readonly cachedChannelSpaceIds: string[];
}

export interface MbtRevokedSpacesAuditResult {
  readonly hasUnauthorizedSelectedSpace: boolean;
  readonly unauthorizedSelectedSpaceId: string;
  readonly revokedCachedSpaceIds: string[];
}

export interface MbtRouteSelectionDiffInput {
  readonly prevChannelId?: string | undefined;
  readonly prevSpaceId?: string | undefined;
  readonly prevView: string;
  readonly nextChannelId?: string | undefined;
  readonly nextSpaceId?: string | undefined;
  readonly nextView: string;
  readonly hasChannelKey: boolean;
  readonly hasLegacyChannelId: boolean;
  readonly hasConversationKey: boolean;
  readonly hasCachedRouteChannel: boolean;
  readonly cachedRouteChannelId?: string | undefined;
}

export interface MbtRouteSelectionDiffPlan {
  readonly routeSelectionChanged: boolean;
  readonly closeMobileDetails: boolean;
  readonly routeNamesChannel: boolean;
  readonly effectiveRouteChannelId?: string | undefined;
  readonly appendCachedChannel: boolean;
}

export interface MbtSaveAgentConfigValidateInput {
  readonly hasDialog: boolean;
  readonly saving: boolean;
  readonly rawName: string;
  readonly rawRuntime: string;
  readonly presetId: string;
  readonly presetRuntime: string;
  readonly presetDisplayName: string;
  readonly hasTargetSpace: boolean;
  readonly hasUser: boolean;
  readonly canCreateAgent: boolean;
  readonly hasToken: boolean;
  readonly hasMachineId: boolean;
}

export interface MbtSaveAgentConfigValidation {
  readonly status: string;
  readonly errorMessage: string;
  readonly name: string;
  readonly runtime: string;
  readonly harnessSeed: string;
  readonly confirmDisplayName: string;
}

export interface MbtSendChannelGuardInput {
  readonly hasToken: boolean;
  readonly hasExplicitChannel: boolean;
  readonly explicitIsSelected: boolean;
  readonly hasSelectedChannel: boolean;
  readonly canUseSelectedChannel: boolean;
  readonly hasSummonBody: boolean;
  readonly body: string;
  readonly attachmentCount: number;
  readonly uploadCount: number;
  readonly historyRenderAuthorized: boolean;
  readonly writeTargetMode: string;
  readonly hasExplicitUnderMessageId: boolean;
  readonly hasAfterMessageId: boolean;
  readonly hasReplyTarget: boolean;
  readonly hasSilentPending: boolean;
  readonly hasClientMessageId: boolean;
}

export interface MbtSendChannelPlan {
  readonly canSend: boolean;
  readonly fromComposer: boolean;
  readonly useUnderFromDraft: boolean;
  readonly useReplyTo: boolean;
  readonly commitDraft: boolean;
  readonly passDeliveryOptions: boolean;
}

export interface MbtSidecarApplyInput {
  readonly hasUserId: boolean;
  readonly openBundleSpaceId?: string | undefined;
  readonly fallbackSpaceId?: string | undefined;
  readonly hasOpenBundle: boolean;
  readonly emptyMemoryContext: boolean;
  readonly hasPageEdits: boolean;
  readonly hasContentRevision: boolean;
  readonly historyBookHasChannel: boolean;
}

export interface MbtSidecarApplyPlan {
  readonly resolvedSpaceId?: string | undefined;
  readonly applyOpenBundle: boolean;
  readonly seedEmptyMemory: boolean;
  readonly seedBundledPageEdits: boolean;
  readonly schedulePersist: boolean;
}

export interface MbtSpaceDeletePlan {
  readonly allowed: boolean;
  readonly errorMessage: string;
  readonly navigateAfterDelete: boolean;
  readonly nextSpaceId?: string | undefined;
}

export interface MbtSpaceDeletePlanInput {
  readonly hasToken: boolean;
  readonly deletingSpaceId: string;
  readonly currentSpaceId?: string | undefined;
  readonly remainingSpaceIds: string[];
}

export interface MbtSpaceLanguagePatchResult {
  readonly ok: boolean;
  readonly errorMessage: string;
  readonly metadataJson: string;
}

export interface MbtStaleProvisionalCatalogRow {
  readonly channelId: string;
  readonly spaceId: string;
  readonly inRealtime: boolean;
}

export interface MbtStartBlankSpacePlan {
  readonly action: string;
  readonly trimmedName: string;
}

export interface MbtStartupGateInput {
  readonly hasToken: boolean;
  readonly userId?: string | undefined;
  readonly view: string;
  readonly routeView: string;
  readonly channelKey?: string | undefined;
  readonly legacyChannelId?: string | undefined;
  readonly exactRouteHistoryId?: string | undefined;
  readonly routeChannelId?: string | undefined;
  readonly resolvedSpaceId?: string | undefined;
  readonly settledStartupCatalogKey?: string | undefined;
  readonly hasMobileFixture: boolean;
  readonly hasSpacesError: boolean;
  readonly spacesAuthorityReady: boolean;
  readonly spaceCount: number;
  readonly hasHistoryError: boolean;
  readonly selectedChannelId?: string | undefined;
  readonly loadingHistory: boolean;
}

export interface MbtStartupGatePlan {
  readonly hasChannelRoute: boolean;
  readonly isMessagesChannelRoute: boolean;
  readonly startupHistoryChannelId?: string | undefined;
  readonly startupCatalogKey?: string | undefined;
  readonly startupGateKey?: string | undefined;
  readonly startupBackgroundReady: boolean;
}

export interface MbtStopAgentPlan {
  readonly action: string;
  readonly errorMessage: string;
  readonly target: string;
  readonly hasOrdinal: boolean;
  readonly ordinal: number;
  readonly instanceId: string;
}

export interface MbtStopAgentPlanInput {
  readonly blocked: boolean;
  readonly target?: string | undefined;
  readonly channelInstanceId?: string | undefined;
  readonly instanceId: string;
}

export interface MbtSwitchApproxCountInput {
  readonly hasCatalogMessageCount: boolean;
  readonly catalogMessageCount: number;
  readonly hasCatalogHead: boolean;
  readonly catalogHead: number;
  readonly hasHeldHead: boolean;
  readonly heldHead: number;
  readonly hasHeldWindow: boolean;
  readonly heldMessageCount: number;
}

export interface MbtSwitchCheckpointInput {
  readonly hasActive: boolean;
  readonly activeChannelId: string;
  readonly selectedChannelId?: string | undefined;
  readonly checkpointClosed: boolean;
  readonly view: string;
  readonly hasToken: boolean;
  readonly hasUserId: boolean;
  readonly documentHidden: boolean;
  readonly nowMs: number;
  readonly startedAtMs: number;
  readonly switchWaitMs: number;
}

export interface MbtSwitchCheckpointPlan {
  readonly action: string;
  readonly waitMs: number;
}

export interface MbtSwitchIntentInput {
  readonly channelId: string;
  readonly hasPerf: boolean;
  readonly currentSelectedId?: string | undefined;
  readonly rowPress: boolean;
  readonly nowMs: number;
  readonly hasExistingTiming: boolean;
  readonly existingChannelId: string;
  readonly existingStartedAtMs: number;
  readonly cachedStale: boolean;
  readonly cachedMessageCount: number;
  readonly underfilled: boolean;
  readonly hasUserId: boolean;
  readonly hasOpeningContext: boolean;
  readonly hasToken: boolean;
  readonly isWarming: boolean;
  readonly hasPriorPreload: boolean;
  readonly hasLocalChanges: boolean;
  readonly hasSettledPreload: boolean;
  readonly hasRevisionFloor: boolean;
  readonly revisionFloor: number;
  readonly hasSettledRevision: boolean;
  readonly settledRevision: number;
  readonly documentHidden: boolean;
}

export interface MbtSwitchIntentPlan {
  readonly shouldAct: boolean;
  readonly holdPersist: boolean;
  readonly triggerPreload: boolean;
  readonly adoptSettledPreload: boolean;
  readonly cache: string;
  readonly checkpointClosed: boolean;
  readonly hasMessagesMsZero: boolean;
}

export interface MbtSwitchStalledStageInput {
  readonly hasMessagesMs: boolean;
  readonly hasOpeningContext: boolean;
  readonly nowMs: number;
  readonly startedAtMs: number;
}

export interface MbtSwitchStalledStageResult {
  readonly stage: string;
  readonly waitingMs: number;
}

export interface MbtThreadRootContextGuardInput {
  readonly hasSelectedChannel: boolean;
  readonly selectedIsThread: boolean;
  readonly parentChannelId?: string | undefined;
  readonly rootMessageId?: string | undefined;
  readonly rootAlreadyInThreadHistory: boolean;
}

export interface MbtThreadRootContextGuardPlan {
  readonly shouldBuild: boolean;
  readonly parentChannelId: string;
  readonly rootMessageId: string;
}

export interface MbtTimelineFastPathCheckInput {
  readonly hasLocalEdits: boolean;
  readonly writingCount: number;
  readonly hasChannelOutgoing: boolean;
  readonly channelChanged: boolean;
  readonly previousSameRef: boolean;
  readonly previousEmpty: boolean;
}

export interface MbtTimelineFastPathPlan {
  readonly mode: string;
}

export interface MbtTimelineJumpOutcomeInput {
  readonly jumpOutcome: string;
  readonly hasPendingJumpForChannel: boolean;
  readonly pendingJumpMatchesCurrent: boolean;
  readonly scrollMatchesSelected: boolean;
  readonly hasJumpTargetMessageId: boolean;
  readonly shouldHighlight: boolean;
  readonly isHeadingTarget: boolean;
  readonly targetIsLoaded: boolean;
  readonly hasEvidenceSequence: boolean;
  readonly evidenceSequence: number;
  readonly hasEarliestLoaded: boolean;
  readonly earliestLoaded: number;
  readonly pendingJumpSource: string;
  readonly seekState: string;
  readonly hasOlderMessages: boolean;
  readonly olderLoading: boolean;
  readonly olderLoadFailed: boolean;
  readonly loadingHistory: boolean;
  readonly loadingWorkspace: boolean;
  readonly historyRefreshInFlight: boolean;
  readonly timelineLength: number;
}

export interface MbtTimelineJumpOutcomePlan {
  readonly action: string;
  readonly clearPendingChannelScroll: boolean;
  readonly cancelJump: boolean;
  readonly armHighlight: boolean;
}

export interface MbtTimelineLayoutPreJumpInput {
  readonly hasSelectedChannelId: boolean;
  readonly selectedChannelId: string;
  readonly pendingChannelScrollChannelId?: string | undefined;
  readonly hasPendingJumpForChannel: boolean;
  readonly pendingJumpMessageId: string;
  readonly pendingJumpSource: string;
  readonly liveDocAddressKind: string;
  readonly hasOpeningEditTarget: boolean;
  readonly openingEditMessageId: string;
  readonly hasOpeningEditSequence: boolean;
  readonly hasOlderMessages: boolean;
  readonly openingEditInTimeline: boolean;
  readonly loadingWorkspace: boolean;
  readonly loadingHistory: boolean;
  readonly timelineLength: number;
  readonly hasScrollRoot: boolean;
  readonly timelineBelongsToSelected: boolean;
  readonly hasLatestTimelineItemId: boolean;
  readonly lastTargetChannelId?: string | undefined;
  readonly lastTargetItemId: string;
  readonly latestTimelineItemId: string;
  readonly previousTimelineLength: number;
  readonly hasOpeningEditAttr: boolean;
  readonly isTailMessage: boolean;
  readonly isSupersededPreview: boolean;
}

export interface MbtTimelineLayoutPreJumpPlan {
  readonly action: string;
  readonly channelChanged: boolean;
  readonly tailChanged: boolean;
  readonly timelineRehydrated: boolean;
  readonly updateLastTarget: boolean;
}

export interface MbtTimelineScrollPosInput {
  readonly timelineActive: boolean;
  readonly pinned: boolean;
  readonly standsWhereLanded: boolean;
  readonly hasPendingChannelScroll: boolean;
  readonly nowMs: number;
  readonly bottomStickUntilMs: number;
}

export interface MbtTimelineScrollPosPlan {
  readonly ignore: boolean;
  readonly clearBottomStick: boolean;
  readonly runStickCleanup: boolean;
  readonly clearPendingChannelScroll: boolean;
  readonly updatePinnedAndTop: boolean;
}

export interface MbtTimelineTailScrollInput {
  readonly matchesOpeningFocusOrEditorAbove: boolean;
  readonly nowMs: number;
  readonly bottomStickUntilMs: number;
  readonly scrollMatchesSelected: boolean;
  readonly tailChanged: boolean;
  readonly channelChanged: boolean;
  readonly timelineRehydrated: boolean;
  readonly pinnedToBottom: boolean;
  readonly bottomStickMs: number;
}

export interface MbtTimelineTailScrollPlan {
  readonly action: string;
  readonly scrollBottomNow: boolean;
  readonly nextBottomStickUntilMs: number;
  readonly settleOpening: boolean;
}

export interface MbtUnsentActionInput {
  readonly hasLocalSave: boolean;
  readonly hasChannelId: boolean;
  readonly hasMessageId: boolean;
  readonly action: string;
  readonly localStatus: string;
  readonly localFailure: string;
  readonly hasRecalledAt: boolean;
}

export interface MbtUnsentActionPlan {
  readonly route: string;
}

export interface MbtWorkingSpaceRedirectInput {
  readonly alreadyRedirected: boolean;
  readonly spaceIds: string[];
  readonly hasRouteSpaceId: boolean;
  readonly hasLegacyChannelId: boolean;
  readonly routeView: string;
  readonly liveRouteView: string;
  readonly workingSpaceId?: string | undefined;
  readonly workingSpaceLoaded: boolean;
}

export interface MbtWorkingSpaceRedirectPlan {
  readonly markRedirected: boolean;
  readonly shouldRedirect: boolean;
  readonly targetSpaceId: string;
}

export interface MbtWorkspaceLoadPlan {
  readonly mode: string;
  readonly loadingWorkspace: boolean;
  readonly applyProjects: boolean;
  readonly applyEvents: boolean;
  readonly applySpaces: boolean;
}

export interface MbtWorkspaceLoadPlanInput {
  readonly hasMobileFixture: boolean;
  readonly hasToken: boolean;
  readonly spacesPending: boolean;
  readonly hasPrimaryError: boolean;
  readonly hasProjectsData: boolean;
  readonly hasEventsData: boolean;
  readonly hasSpacesData: boolean;
}

export interface MbtWorkspaceRefetchIntervalInput {
  readonly documentHidden: boolean;
  readonly relayPushConnected: boolean;
  readonly hasWorkspaceError: boolean;
  readonly refreshIntervalMs: number;
}

export interface MbtWorkspaceRefetchIntervalResult {
  readonly enabled: boolean;
  readonly intervalMs: number;
}

export function ssShouldRevalidateOnMergeRevision(input: MbtMergeHistoryRevisionCheckInput): boolean;

export function ssPlanHeadCatchUpStep(input: MbtHeadCatchUpStepInput): MbtHeadCatchUpStepPlan;

export function ssPlanApplyFocusHistory(input: MbtApplyFocusHistoryInput): MbtApplyFocusHistoryPlan;

export function ssPlanChannelSummarySync(input: MbtChannelSummarySyncInput): MbtChannelSummarySyncPlan;

export function ssPlanApplyChannelHistory(input: MbtApplyChannelHistoryInput): MbtApplyChannelHistoryPlan;

export function ssPlanSidecarInvalidationOnRevision(input: MbtRevisionSidecarInvalidationInput): MbtRevisionSidecarInvalidationPlan;

export function ssPlanHistoryClearOrInvalidate(input: MbtHistoryClearOrInvalidateInput): MbtHistoryClearOrInvalidatePlan;

export function ssPlanHistoryPagePostProcess(input: MbtHistoryPagePostProcessInput): MbtHistoryPagePostProcessPlan;

export function ssPlanAuthoritativeHeadUpdate(input: MbtAuthoritativeHeadUpdateInput): MbtAuthoritativeHeadUpdateResult;

export function ssPlanHistoryQueryScope(input: MbtHistoryQueryScopeInput): MbtHistoryQueryScopePlan;

export function ssPlanSidecarApplication(input: MbtSidecarApplyInput): MbtSidecarApplyPlan;

export function ssPlanPreloadChannelHistory(input: MbtPreloadPlanInput): MbtPreloadPlan;

export function ssMergeChannelHighWater(input: MbtHighWaterMergeInput): MbtHighWaterMergeResult;

export function ssCanPrepareFastChannelSwitch(input: MbtPrepareFastSwitchInput): boolean;

export function ssShouldClearSelectionOnProvisionalRevoke(input: MbtRevokeProvisionalChannelInput): boolean;

export function ssPlanPurgeRevokedSpace(input: MbtPurgeRevokedSpaceInput): MbtPurgeRevokedSpacePlan;

export function ssPlanForgetDeletedChannel(input: MbtForgetDeletedChannelInput): MbtForgetDeletedChannelPlan;

export function ssFindStaleProvisionalChannels(spaceId: string, cachedRows: readonly MbtStaleProvisionalCatalogRow[], authoritativeChannelIds: readonly string[]): string[];

export function ssPlanChannelNavigation(input: MbtChannelNavigationPlanInput): MbtChannelNavigationPlan;

export function ssFastSwitchTargetMatchesTail(input: MbtFastSwitchTargetMatchInput): boolean;

export function ssCanStageFastFrame0Switch(input: MbtFastSwitchEligibilityInput): boolean;

export function ssPlanPointerRowIntent(input: MbtPointerRowIntentInput): MbtPointerRowIntentPlan;

export function ssDeriveOpeningFrameState(input: MbtOpeningFrameStateInput): MbtOpeningFrameState;

export function ssComputeSwitchApproxCount(input: MbtSwitchApproxCountInput): number;

export function ssPlanSwitchStalledStage(input: MbtSwitchStalledStageInput): MbtSwitchStalledStageResult;

export function ssPlanSwitchCheckpointArm(input: MbtSwitchCheckpointInput): MbtSwitchCheckpointPlan;

export function ssPlanChannelSwitchIntent(input: MbtSwitchIntentInput): MbtSwitchIntentPlan;

export function ssValidateSaveAgentConfig(input: MbtSaveAgentConfigValidateInput): MbtSaveAgentConfigValidation;

export function ssCheckOpenAgentCreate(input: MbtOpenAgentCreateGuardInput): MbtOpenAgentCreateGuardResult;

export function ssResolveLiveTraceActivity(input: MbtLiveTraceActivityInput): string | undefined;

export function ssEvaluateCollaboratorReconcile(input: MbtReconcileEvalInput): MbtReconcileEvalResult;

export function ssPlanRebornMessageSender(input: MbtRebornSenderPlanInput): MbtRebornSenderPlan;

export function ssPlanHandoffAgentInstance(input: MbtHandoffAgentPlanInput): MbtHandoffAgentPlan;

export function ssPlanRebornAgentInstance(input: MbtRebornAgentPlanInput): MbtRebornAgentPlan;

export function ssPlanInterruptAgentInstance(input: MbtInterruptAgentPlanInput): MbtInterruptAgentPlan;

export function ssPlanStopAgentInstance(input: MbtStopAgentPlanInput): MbtStopAgentPlan;

export function ssIsLifecycleControlBlocked(input: MbtLifecycleGuardInput): boolean;

export function ssPlanDesktopNotificationReply(hasToken: boolean, channelId: string, body: string): boolean;

export function ssShouldCheckLocalRuntime(hasDesktopBridge: boolean, localActionBusy: boolean, loadingDiscoveries: boolean): boolean;

export function ssCheckAccountUnchanged(sessionUserId: string, currentUserId: string | undefined, currentAccessToken: string | undefined, expectedToken: string): boolean;

export function ssCheckDesktopDaemonStart(input: MbtDaemonStartGuardInput): MbtDaemonStartGuardPlan;

export function ssCheckAddLocalWorkspace(input: MbtAddLocalWorkspaceGuardInput): MbtLocalActionGuardResult;

export function ssResolveReconnectHostnameFallback(input: MbtReconnectHostnameFallbackInput): MbtReconnectHostnameFallbackPlan;

export function ssPlanReconnectPostSave(input: MbtReconnectPostSaveInput): MbtReconnectPostSavePlan;

export function ssShouldForceReplaceDesktopOwner(input: MbtReconnectOwnerSwitchInput): boolean;

export function ssCanReconnectDesktopMachine(input: MbtReconnectPrecheckInput): boolean;

export function ssPlanDesktopCliSessionSavedStep(input: MbtCliSessionSavedStepInput): MbtCliSessionSavedStepPlan;

export function ssShouldStartDesktopCliSessionSync(input: MbtCliSessionSyncGuardInput): boolean;

export function ssFormatDesktopNotificationBody(agentName: string | undefined, eventLabel: string): string;

export function ssSelectDesktopNotificationEventIndex(input: MbtDesktopNotifSelectInput): MbtDesktopNotifSelectResult;

export function ssSumChannelMentionCounts(counts: readonly number[]): number;

export function ssComputeLocalSetupReady(input: MbtLocalSetupReadyInput): boolean;

export function ssComputeDesktopFrameClass(platform: string | undefined, isFullScreen: boolean): string | undefined;

export function ssComputeWindowTitle(view: string, hasSelectedChannel: boolean, selectedChannelTitle: string, viewLabel: string): string;

export function ssShouldRunEditPictureNormalization(newAttachmentCount: number, body: string): boolean;

export function ssIsPermanentOutboxRefusal(isApiError: boolean, status: number): boolean;

export function ssShouldOptimisticallyPatchQuestionnaire(input: MbtQuestionnairePatchCheckInput): boolean;

export function ssCanChangeMessage(input: MbtChangeMessageGuardInput): boolean;

export function ssReconcileCommittedAttachments(items: readonly MbtReconcileAttachmentItem[], committed: readonly MbtCommittedAttachmentRef[]): MbtReconciledAttachmentMeta[];

export function ssPlanEditMessage(input: MbtEditMessagePlanInput): MbtEditMessagePlan;

export function ssResolveEditAttachmentRef(input: MbtAttachmentRefResolveInput): MbtAttachmentRefResolveResult;

export function ssFilterNewEditAttachments(candidates: readonly MbtAttachmentIdentity[], existing: readonly MbtAttachmentIdentity[]): number[];

export function ssShouldStageExtensionPendingMessage(input: MbtExtensionPendingCheckInput): boolean;

export function ssPlanResolveUnsentMessage(input: MbtResolveUnsentInput): MbtResolveUnsentPlan;

export function ssPlanOutgoingSendFailure(input: MbtOutgoingSendFailureInput): MbtOutgoingSendFailurePlan;

export function ssSelectConnectorResultChannelIndex(candidates: readonly MbtConnectorResultChannelCandidate[]): number;

export function ssAdvanceChannelWatermark(input: MbtOutgoingWatermarkInput): MbtOutgoingWatermarkResult;

export function ssPlanDeliverOutgoingMessage(input: MbtDeliverOutgoingInput): MbtDeliverOutgoingPlan;

export function ssPlanSendChannelMessage(input: MbtSendChannelGuardInput): MbtSendChannelPlan;

export function ssShouldRequestLiveChannelSnapshot(input: MbtLiveRequestCompleteInput): boolean;

export function ssShouldFallbackRecallAfterCrdtError(input: MbtRecallCrdtErrorInput): boolean;

export function ssPlanTimelineAssemblyMode(input: MbtTimelineFastPathCheckInput): MbtTimelineFastPathPlan;

export function ssBuildSpacePagesPath(spacePath: string): string;

export function ssBuildSpaceChannelsPath(spacePath: string): string;

export function ssPlanDeleteSpace(input: MbtSpaceDeletePlanInput): MbtSpaceDeletePlan;

export function ssPlanInstallDesktopCliResult(input: MbtInstallDesktopCliResultInput): MbtInstallDesktopCliResultPlan;

export function ssIsDismissRecallTolerableError(isApiError: boolean, status: number): boolean;

export function ssPlanDismissProblemMessage(input: MbtDismissProblemPlanInput): MbtDismissProblemPlan;

export function ssBuildCollaboratorActionJson(input: MbtCollaboratorActionPayloadInput): string;

export function ssBuildAgentRegistrationCommandJson(input: MbtRegistrationCommandBuildInput): string;

export function ssProjectRenderableOutgoing(outgoing: readonly MbtOutgoingFilterItem[], authorized: readonly MbtAuthorizedHistoryItem[]): MbtRenderableOutgoingMatch[];

export function ssCollectAgentSenderIds(senderIds: readonly string[]): string[];

export function ssCollectEventViewChannelIds(eventChannelIds: readonly string[]): string[];

export function ssDiffObservedChannelReadSequences(channels: readonly MbtChannelReadSeqEntry[], observed: readonly MbtObservedReadSeqEntry[]): MbtChannelReadSeqUpdate[];

export function ssPlanWorkspaceRefetchInterval(input: MbtWorkspaceRefetchIntervalInput): MbtWorkspaceRefetchIntervalResult;

export function ssBuildStringTupleKey(parts: readonly string[]): string;

export function ssBuildHistoryPreloadKey(userId: string | undefined, accessToken: string, channelId: string): string;

export function ssBuildEmbedChannelPath(spaceId: string, channelId: string): string;

export function ssPlanRemoteHistoryApply(input: MbtRemoteHistoryApplyInput): MbtRemoteHistoryApplyPlan;

export function ssPlanOpenHumanProfile(input: MbtOpenHumanProfileInput): MbtOpenHumanProfilePlan;

export function ssPlanAppViewChange(input: MbtAppViewChangeInput): MbtAppViewChangePlan;

export function ssDeriveEmbedDisplayState(input: MbtEmbedDisplayStateInput): MbtEmbedDisplayState;

export function ssCanPrewarmOlderHistory(input: MbtOlderPrefetchEligibilityInput): boolean;

export function ssPlanAgentTraceInvalidate(input: MbtAgentTraceInvalidateInput): MbtAgentTraceInvalidatePlan;

export function ssPlanAgentTraceChannelReconcile(input: MbtAgentTraceReconcileInput): MbtAgentTraceReconcilePlan;

export function ssIsHistoryCacheShown(input: MbtHistoryCacheShownInput): boolean;

export function ssAuditRevokedSpaces(input: MbtRevokedSpacesAuditInput): MbtRevokedSpacesAuditResult;

export function ssShouldAutoOpenDesktopSetup(input: MbtDesktopSetupAutoOpenInput): boolean;

export function ssViewPreservesReturnLocation(view: string): boolean;

export function ssPlanCanonicalPathSync(input: MbtCanonicalPathSyncInput): MbtCanonicalPathSyncPlan;

export function ssPlanWorkingSpaceRedirect(input: MbtWorkingSpaceRedirectInput): MbtWorkingSpaceRedirectPlan;

export function ssPlanReopenedConversationFallback(input: MbtReopenedFallbackInput): MbtReopenedFallbackPlan;

export function ssPlanLastConversationReopen(input: MbtLastConversationReopenInput): MbtLastConversationReopenPlan;

export function ssPlanRouteSelectionChange(input: MbtRouteSelectionDiffInput): MbtRouteSelectionDiffPlan;

export function ssPlanWorkspaceLoad(input: MbtWorkspaceLoadPlanInput): MbtWorkspaceLoadPlan;

export function ssPlanFocusDispatch(input: MbtFocusDispatchInput): MbtFocusDispatchPlan;

export function ssPlanStartupGate(input: MbtStartupGateInput): MbtStartupGatePlan;

export function ssPlanBeginConversationRecovery(input: MbtBeginConversationRecoverInput): MbtBeginConversationRecoverPlan;

export function ssShouldSeedEmptyCreatedChannel(input: MbtCreateReceiptSeedInput): boolean;

export function ssCanUpdateChannelVisibility(input: MbtChannelVisibilityGuardInput): boolean;

export function ssPlanEmbedOpenPath(path: string): MbtEmbedOpenPlan;

export function ssPlanEmbedStartConversation(input: MbtEmbedStartPlanInput): MbtEmbedStartPlan;

export function ssPlanCreateNewConversation(input: MbtCreateNewConversationInput): MbtCreateNewConversationPlan;

export function ssPlanInternalChannelLinkResolution(input: MbtInternalChannelLinkPlanInput): MbtInternalChannelLinkPlan;

export function ssPlanInternalAppLink(input: MbtInternalLinkRouteInput): MbtInternalLinkRoutePlan;

export function ssPlanStartBlankSpace(hasToken: boolean, creatingSpace: boolean, nameOverride: string | undefined): MbtStartBlankSpacePlan;

export function ssPlanCreateSpace(input: MbtCreateSpacePlanInput): MbtCreateSpacePlan;

export function ssValidateInviteSpaceMembers(input: MbtInviteSpaceMembersInput): MbtAdministeredMemberResult;

export function ssValidateAdministeredMember(input: MbtAdministeredMemberInput): MbtAdministeredMemberResult;

export function ssPlanRenameEntity(input: MbtRenameEntityInput): MbtRenameEntityPlan;

export function ssBuildSpacePreferredLanguageMetadataJson(hasToken: boolean, hasSpace: boolean, existingMetadataJson: string, language: string): MbtSpaceLanguagePatchResult;

export function ssPlanJumpSeek(input: MbtJumpSeekGuardInput): MbtJumpSeekPlan;

export function ssPlanOlderPageCommit(input: MbtOlderPageCommitInput): MbtOlderPageCommitPlan;

export function ssPlanOlderHistoryLoad(input: MbtOlderHistoryLoadGuardInput): MbtOlderHistoryLoadPlan;

export function ssPlanTimelineRowOverlay(input: MbtLocalSaveOverlayInput): MbtLocalSaveOverlayResult;

export function ssPlanThreadRootContext(input: MbtThreadRootContextGuardInput): MbtThreadRootContextGuardPlan;

export function ssPlanTimelineUnsentAction(input: MbtUnsentActionInput): MbtUnsentActionPlan;

export function ssPlanTimelineTailScroll(input: MbtTimelineTailScrollInput): MbtTimelineTailScrollPlan;

export function ssPlanTimelineJumpOutcome(input: MbtTimelineJumpOutcomeInput): MbtTimelineJumpOutcomePlan;

export function ssPlanTimelineLayoutPreJump(input: MbtTimelineLayoutPreJumpInput): MbtTimelineLayoutPreJumpPlan;

export function ssShouldHoldTimelineBottom(input: MbtHoldBottomInput): boolean;

export function ssPlanTimelineScrollPositionChange(input: MbtTimelineScrollPosInput): MbtTimelineScrollPosPlan;

export function ssResolveReferencedChannelIndices(targetId: string | undefined, messages: readonly MbtMessageLinkSource[], allChannels: readonly MbtChannelRefCandidate[]): number[];
