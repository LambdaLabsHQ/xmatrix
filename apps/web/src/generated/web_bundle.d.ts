// Generated from apps/web/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface MbtAnchorRowCandidate {
  readonly rowId: string;
  readonly contentTop: number;
  readonly contentBottom: number;
  readonly rowTop: number;
}

export interface MbtAnchorSelection {
  readonly rowId: string;
  readonly offset: number;
  readonly heldViewportDocTop: number;
  readonly heldScrollTop: number;
  readonly hasBackup: boolean;
  readonly backupRowId: string;
  readonly backupHeldViewportDocTop: number;
}

export interface MbtAppRouteInfo {
  readonly spaceKey?: string | undefined;
  readonly channelKey?: string | undefined;
  readonly legacyChannelId?: string | undefined;
  readonly conversationKey?: string | undefined;
  readonly view: string;
}

export interface MbtApplyPagePlan {
  readonly action: string;
  readonly replaceThrough: number;
  readonly hasResolvedHeadSeq: boolean;
  readonly resolvedHeadSeq: number;
}

export interface MbtBottomClampResult {
  readonly credited: boolean;
  readonly clampedDelta: number;
  readonly nextHeldScrollTop: number;
  readonly nextHeldViewportDocTop: number;
  readonly nextScrollDelta: number;
  readonly nextLayoutDelta: number;
}

export interface MbtBoundedReasonResult {
  readonly valid: boolean;
  readonly hasReason: boolean;
  readonly reason: string;
}

export interface MbtBundledLaunchesPlan {
  readonly canMergeExisting: boolean;
  readonly mergedSourceIds: string[];
}

export interface MbtBundledPageEditsSeedPlan {
  readonly accept: boolean;
  readonly canMergeExisting: boolean;
  readonly mergedMessageIds: string[];
}

export interface MbtCatalogChangeDetail {
  readonly kind: string;
  readonly channelId: string;
  readonly spaceId: string;
  readonly hasRevision: boolean;
  readonly revision: number;
  readonly at: string;
}

export interface MbtCatalogLeaseEntry {
  readonly spaceId: string;
  readonly leaseId: number;
  readonly reused: boolean;
}

export interface MbtCatalogLeasesPlan {
  readonly unchanged: boolean;
  readonly key: string;
  readonly entries: MbtCatalogLeaseEntry[];
  readonly nextSerial: number;
}

export interface MbtCatalogMessageEvent {
  readonly channelId: string;
  readonly at: string;
}

export interface MbtCatalogMessageMovePlan {
  readonly moves: MbtCatalogMoveEntry[];
  readonly lacking: boolean;
}

export interface MbtCatalogMoveEntry {
  readonly channelId: string;
  readonly fromFallback: boolean;
  readonly fallbackIndex: number;
  readonly nextOwnActivityAt: string;
  readonly updatedActivity: boolean;
}

export interface MbtChannelHighWater {
  readonly channelId: string;
  readonly sequence: number;
}

export interface MbtCommitResolvePlan {
  readonly useHeld: boolean;
  readonly evictOldest: boolean;
}

export interface MbtCompactChannelAction {
  readonly index: number;
  readonly needsTrim: boolean;
}

export interface MbtDiffScrollTarget {
  readonly useDirectScrollTop: boolean;
  readonly shouldAssign: boolean;
  readonly nextScrollTop: number;
}

export interface MbtDiffViewUpdatePlan {
  readonly clearScrollState: boolean;
  readonly scheduleRelay: boolean;
  readonly scrollAction: string;
  readonly reportSig: string;
  readonly shouldNotify: boolean;
}

export interface MbtDiskBundleAdmissionPlan {
  readonly admitAny: boolean;
  readonly includeLinkedPages: boolean;
  readonly includeMemoryCursorTrail: boolean;
  readonly includePageSummaries: boolean;
  readonly includeEvaluationTraces: boolean;
  readonly includePageEdits: boolean;
  readonly includeAgentLaunches: boolean;
  readonly includePageDocuments: boolean;
  readonly includePageRevisions: boolean;
}

export interface MbtEditedHistoryPlan {
  readonly apply: boolean;
  readonly isMove: boolean;
  readonly previousBodyChoice: string;
}

export interface MbtExposedSeqEntry {
  readonly channelId: string;
  readonly sequence: number;
}

export interface MbtExtractedTextEmbedRefs {
  readonly githubKeys: string[];
  readonly connectorProviders: string[];
  readonly urls: string[];
}

export interface MbtFirstItemIndexResult {
  readonly prependedCount: number;
  readonly nextFirstItemIndex: number;
}

export interface MbtHeaderShiftResult {
  readonly viewportShift: number;
  readonly shouldApply: boolean;
}

export interface MbtHeldJudgmentsPlan {
  readonly action: string;
  readonly copyNewerContent: boolean;
  readonly copyHeldPlacement: boolean;
  readonly fillPosition: boolean;
  readonly fillParent: boolean;
  readonly fillAfter: boolean;
  readonly mergeCommandResult: boolean;
  readonly keepQuestionnaireState: boolean;
  readonly keepAnnotations: boolean;
  readonly keepCommandResult: boolean;
  readonly keepAttachments: boolean;
  readonly keepPreviousBody: boolean;
}

export interface MbtHeldTraceFailure {
  readonly hold: boolean;
  readonly complete: boolean;
  readonly staleSince: number;
}

export interface MbtHistoryBookCommitPlan {
  readonly rejectedByFloor: boolean;
  readonly unchanged: boolean;
  readonly nextHasOlder: boolean;
  readonly nextHasRev: boolean;
  readonly nextRev: number;
  readonly nextHasPending: boolean;
  readonly nextPending: number;
  readonly nextHasHeadSeq: boolean;
  readonly nextHeadSeq: number;
  readonly nextOlderUnverified: boolean;
  readonly nextProvisional: boolean;
  readonly nextHasProvRev: boolean;
  readonly nextProvRev: number;
}

export interface MbtHoldLayoutResult {
  readonly layoutDelta: number;
  readonly shouldApply: boolean;
}

export interface MbtInvalidatePlan {
  readonly apply: boolean;
  readonly useRemaining: boolean;
  readonly hasPendingRev: boolean;
  readonly pendingRev: number;
}

export interface MbtLayoutCorrectionState {
  readonly nextPrependCorrected: boolean;
  readonly clearUncorrected: boolean;
  readonly advanceByApplied: boolean;
  readonly nextHeldScrollTop: number;
  readonly nextHeldViewportDocTop: number;
}

export interface MbtLiveSyncDelayResult {
  readonly nextFailures: number;
  readonly delayMs: number;
}

export interface MbtMergeKeyedItem {
  readonly fromNext: boolean;
  readonly index: number;
}

export interface MbtMergedEventRef {
  readonly responseIndex: number;
  readonly eventIndex: number;
}

export interface MbtMergedTracePlan {
  readonly complete: boolean;
  readonly eventRefs: MbtMergedEventRef[];
}

export interface MbtMobileBackState {
  readonly conversationOverPage: boolean;
  readonly pageOpen: boolean;
  readonly composingOpen: boolean;
  readonly conversationOpen: boolean;
  readonly showBack: boolean;
}

export interface MbtNavEntryMeta {
  readonly title: string;
  readonly kind: string;
}

export interface MbtNavHistoryEntry {
  readonly id: number;
  readonly path: string;
  readonly title: string;
  readonly kind: string;
  readonly hasScrollTop: boolean;
  readonly scrollTop: number;
}

export interface MbtNavHistoryState {
  readonly entries: MbtNavHistoryEntry[];
  readonly index: number;
  readonly nextId: number;
}

export interface MbtNavPushResult {
  readonly state: MbtNavHistoryState;
  readonly entry: MbtNavHistoryEntry;
  readonly pushed: boolean;
  readonly changed: boolean;
}

export interface MbtNavReplaceResult {
  readonly state: MbtNavHistoryState;
  readonly entry: MbtNavHistoryEntry;
  readonly changed: boolean;
}

export interface MbtNavScrollRestoreTick {
  readonly action: string;
  readonly scrollTop: number;
}

export interface MbtNavStateUpdate {
  readonly state: MbtNavHistoryState;
  readonly changed: boolean;
}

export interface MbtNormalizedSystemMachine {
  readonly online: boolean;
  readonly stalled: boolean;
  readonly working: number;
  readonly includeLoadAlert: boolean;
}

export interface MbtObserveRevisionPlan {
  readonly action: string;
  readonly nextWatermark: number;
  readonly updateStaleRefetch: boolean;
}

export interface MbtOpeningFrameVisitNext {
  readonly changed: boolean;
  readonly channelId?: string | undefined;
  readonly visitId: number;
  readonly wasProvisional: boolean;
  readonly hasHead: boolean;
  readonly headSequence: number;
  readonly hasRev: boolean;
  readonly contentRevision: number;
}

export interface MbtOptionalSafeInt {
  readonly valid: boolean;
  readonly value: number;
}

export interface MbtOrderWatermarkResult {
  readonly usePrior: boolean;
  readonly bestIndex: number;
}

export interface MbtPageEditsQueryAction {
  readonly action: string;
  readonly requestedIds: string[];
}

export interface MbtPageRevRef {
  readonly pageId: string;
  readonly revision: number;
}

export interface MbtParagraphCursorInfo {
  readonly offset: number;
  readonly hasSourceEnd: boolean;
  readonly sourceEnd: number;
  readonly textStart: number;
  readonly textEnd: number;
  readonly plainText: string;
}

export interface MbtParagraphEmbedInput {
  readonly offset: number;
  readonly hasSourceEnd: boolean;
  readonly sourceEnd: number;
  readonly paraIndex: number;
  readonly textStart: number;
  readonly textEnd: number;
  readonly plainText: string;
  readonly memoryKeys: string[];
  readonly pageIds: string[];
  readonly githubKeys: string[];
  readonly connectorProviders: string[];
  readonly urls: string[];
}

export interface MbtParagraphEmbedPlan {
  readonly slots: MbtParagraphSlotPlan[];
  readonly unplacedMemoryIndices: number[];
  readonly unplacedEditIndices: number[];
  readonly unplacedGitHubIndices: number[];
  readonly unplacedConnectorIndices: number[];
}

export interface MbtParagraphSlotPlan {
  readonly paraIndex: number;
  readonly memoryIndices: number[];
  readonly editIndices: number[];
  readonly githubIndices: number[];
  readonly connectorIndices: number[];
}

export interface MbtParsedPageRevKey {
  readonly valid: boolean;
  readonly pageId: string;
  readonly revision: number;
}

export interface MbtPersistedBundleRefsPlan {
  readonly summaryPageIds: string[];
  readonly docPageIds: string[];
  readonly revRefs: MbtPageRevRef[];
}

export interface MbtPhoneSummaryPlan {
  readonly source: string;
  readonly topCallIndex: number;
  readonly updating: boolean;
}

export interface MbtPlaceholderRevEntry {
  readonly id: string;
  readonly hasPrior: boolean;
  readonly sameRevision: boolean;
  readonly priorRecalled: boolean;
  readonly currentRecalled: boolean;
  readonly priorSummons: string;
  readonly currentSummons: string;
}

export interface MbtPlaceholderSelection {
  readonly selectedIds: string[];
  readonly sameSummonsIds: string[];
}

export interface MbtReadBundledPageEditsPlan {
  readonly hit: boolean;
  readonly matchingEditIndices: number[];
}

export interface MbtRowKeyInput {
  readonly id: string;
  readonly hasConnectorCalls: boolean;
  readonly firstCallId: string;
  readonly lastCallId: string;
}

export interface MbtRowKeyPair {
  readonly key: string;
  readonly value: string;
}

export interface MbtScrollDeltaOutcome {
  readonly applied: number;
  readonly clamped: boolean;
  readonly hitBound: boolean;
}

export interface MbtSettleTickPlan {
  readonly action: string;
  readonly delayMs: number;
}

export interface MbtShowRecentDiffPlan {
  readonly action: string;
  readonly pendingScrollAction: string;
}

export interface MbtSocketUpdatePlan {
  readonly apply: boolean;
  readonly advanceRev: boolean;
  readonly nextRev: number;
}

export interface MbtStableRowKeysResult {
  readonly rowKeys: MbtRowKeyPair[];
  readonly nextByMember: MbtRowKeyPair[];
}

export interface MbtTextblockDiffSegment {
  readonly start: number;
  readonly end: number;
  readonly isAdded: boolean;
  readonly diffIndex: number;
}

export interface MbtTraceEnvelopeResult {
  readonly valid: boolean;
  readonly errorMessage: string;
  readonly normalizedComplete: boolean;
}

export interface MbtTraceRequestPlan {
  readonly instanceIds: string[];
  readonly omittedCount: number;
}

export interface MbtTraceStatusCopy {
  readonly title: string;
  readonly detail: string;
}

export interface MbtUserInputPlan {
  readonly ignore: boolean;
  readonly nextPointerHeld: boolean;
  readonly nextTouchHeld: boolean;
  readonly nextIosInputUntil: number;
  readonly shouldReleasePrepend: boolean;
  readonly markPrependInput: boolean;
}

export interface MbtVisibleCount {
  readonly visibleCount: number;
  readonly hiddenCount: number;
}

export interface MbtVisibleRowItem {
  readonly id: string;
  readonly isInvocationSource: boolean;
  readonly isEligibleAgent: boolean;
  readonly agentMessageId: string;
  readonly parentId: string;
  readonly parentIsInvocationSource: boolean;
  readonly isSecondaryFold: boolean;
}

export interface MbtVisibleRowScopes {
  readonly invocationIds: string[];
  readonly agentIds: string[];
}

export interface MbtAbsorptionPlan {
  readonly hasChanges: boolean;
  readonly droppedRowIndices: number[];
  readonly remainingSlips: MbtRemainingSlipRow[];
  readonly ownedGitHub: MbtOwnedGitHubLink[];
  readonly ownedConnectors: MbtOwnedConnectorLink[];
  readonly transfers: MbtTransferTraceLink[];
}

export interface MbtAbsorptionRowInput {
  readonly index: number;
  readonly isProseCandidate: boolean;
  readonly actorKey: string;
  readonly proseGitHubKeys: string[];
  readonly proseConnectorProviders: string[];
  readonly proseUrls: string[];
  readonly isGitHubSlip: boolean;
  readonly isAnchored: boolean;
  readonly slipEntries: MbtAbsorptionSlipEntryInput[];
  readonly isConnectorGroup: boolean;
  readonly isLoneWriteCall: boolean;
  readonly connectorProviders: string[];
  readonly isSettledConnector: boolean;
  readonly connectorReceiptUrls: string[];
}

export interface MbtAbsorptionSlipEntryInput {
  readonly matchKeys: string[];
}

export interface MbtActiveMention {
  readonly start: number;
  readonly end: number;
  readonly tokenEnd: number;
  readonly query: string;
}

export interface MbtAdvertisedCommand {
  readonly token: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly mode?: string | undefined;
  readonly argumentSource?: string | undefined;
  readonly hasFreeform: boolean;
  readonly freeform: boolean;
}

export interface MbtAlertScanItem {
  readonly index: number;
  readonly messageId: string;
  readonly replyTo: string;
  readonly body: string;
  readonly isApp: boolean;
  readonly isRecalled: boolean;
  readonly isEvent: boolean;
  readonly hasReactionsOrThread: boolean;
  readonly hasNonInteractivePrFact: boolean;
  readonly prFactKey: string;
  readonly workflowRunIds: number[];
  readonly hasLegacyRunFact: boolean;
}

export interface MbtAnchorScanItem {
  readonly index: number;
  readonly messageId: string;
  readonly parentMessageId: string;
  readonly replyTo: string;
  readonly isRecalled: boolean;
}

export interface MbtAppArgResolveResult {
  readonly kind: string;
  readonly schemaIndex: number;
  readonly argumentTail: string;
  readonly parent?: string | undefined;
  readonly prefix: string;
}

export interface MbtAppArgSchemaStep {
  readonly id: string;
  readonly label: string;
  readonly source: string;
  readonly trailingDelimiter: string;
  readonly hasNext: boolean;
}

export interface MbtAppConnectorActionInput {
  readonly id: string;
  readonly label: string;
}

export interface MbtAppConnectorInput {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly actions: MbtAppConnectorActionInput[];
}

export interface MbtAppFactRowInput {
  readonly index: number;
  readonly hasIdentity: boolean;
  readonly factKey: string;
  readonly hasRank: boolean;
  readonly rank: number;
}

export interface MbtBlockCursorAssignmentPlan {
  readonly hasWorkingCursor: boolean;
  readonly hasPrimary: boolean;
  readonly primaryIsAgent: boolean;
  readonly primaryIndex: number;
  readonly extraActiveIsAgent: boolean[];
  readonly extraActiveIndices: number[];
  readonly parkedAgentIndices: number[];
  readonly hasReading: boolean;
  readonly readingIsAgent: boolean;
  readonly readingIndex: number;
}

export interface MbtBlockCursorSlotInput {
  readonly index: number;
  readonly resting: boolean;
  readonly actorId: string;
  readonly isReading: boolean;
}

export interface MbtChannelTraceMessage {
  readonly isAgent: boolean;
  readonly sentAtMs: number;
  readonly instanceId: string;
  readonly identityId: string;
  readonly label: string;
  readonly agentName: string;
  readonly body: string;
}

export interface MbtCoalescedRowGroup {
  readonly winnerIndex: number;
  readonly foldedIndices: number[];
}

export interface MbtCommandReceiptEntry {
  readonly commandMessageId: string;
  readonly isOwned: boolean;
  readonly itemIndex: number;
  readonly ownedIndex: number;
}

export interface MbtCommentTargetEntry {
  readonly blockKey: string;
  readonly threadId: string;
  readonly blockId: string;
  readonly entryId?: string | undefined;
}

export interface MbtCompleteMentionResult {
  readonly value: string;
  readonly cursor: number;
  readonly hasMentionStart: boolean;
  readonly mentionStart: number;
}

export interface MbtConnectorReceiptPlan {
  readonly entries: MbtCommandReceiptEntry[];
  readonly absorbedIndices: number[];
  readonly commandsWithFix: string[];
}

export interface MbtCursorColorEntry {
  readonly actorKey: string;
  readonly color: string;
}

export interface MbtCursorColorInput {
  readonly actorKey: string;
  readonly isAgent: boolean;
  readonly isActive: boolean;
  readonly since: number;
  readonly resolvedName: string;
  readonly actorName: string;
  readonly actorId: string;
}

export interface MbtEffortEntryInput {
  readonly reasoningEffort: string;
  readonly description?: string | undefined;
}

export interface MbtEffortOption {
  readonly effort: string;
  readonly description?: string | undefined;
}

export interface MbtEvalTraceAggregationResult {
  readonly keptLegacyInstances: string[];
  readonly runningOverrides: MbtRunningEvalWorkOverride[];
  readonly ledgerBindings: MbtLedgerTraceBinding[];
}

export interface MbtEvalTraceInput {
  readonly traceIndex: number;
  readonly actorInstanceId: string;
  readonly isRunning: boolean;
  readonly traceTsMs: number;
  readonly hasActiveTurn: boolean;
  readonly activeTurnIndex: number;
  readonly resolvedSubjectBlock: string;
  readonly surfaceMode: string;
  readonly evaluationId: string;
}

export interface MbtEvictionReconcileResult {
  readonly changed: boolean;
  readonly evictedIds: string[];
}

export interface MbtFailureAlertPlan {
  readonly absorbedIndices: number[];
  readonly orphanCiAlerts: MbtOrphanCiAlert[];
  readonly orphanRunIndices: number[];
}

export interface MbtFilterCandidateInput {
  readonly name: string;
  readonly email: string;
  readonly mention: string;
  readonly action: string;
  readonly kind: string;
  readonly description: string;
  readonly isLocal: boolean;
}

export interface MbtFilterTimelineResult {
  readonly visibleIndices: number[];
  readonly loadedMessageIds: string[];
  readonly blockAliases: MbtStringPair[];
  readonly commentTargets: MbtCommentTargetEntry[];
}

export interface MbtGitHubAlertCheck {
  readonly name: string;
  readonly url?: string | undefined;
}

export interface MbtGitHubCiAlertFact {
  readonly repository: string;
  readonly number: number;
  readonly url: string;
  readonly sha: string;
  readonly failed: MbtGitHubAlertCheck[];
  readonly more: number;
}

export interface MbtGroupCandidateInput {
  readonly kind: string;
  readonly isInstance: boolean;
}

export interface MbtHostIndexResult {
  readonly hostBlockIds: string[];
  readonly hostRowIdByBlockKey: MbtStringPair[];
  readonly hostBlockOrderById: MbtStringIntPair[];
  readonly memberToHostBlock: MbtStringPair[];
  readonly aliasToHostBlock: MbtStringPair[];
  readonly knownNonHostIds: string[];
  readonly lastHostBlockId?: string | undefined;
  readonly lastAuthoredHostBlockByInstance: MbtStringPair[];
  readonly persistedWork: MbtPersistedWorkRef[];
}

export interface MbtHostIndexRowInput {
  readonly rowIndex: number;
  readonly id: string;
  readonly messageId: string;
  readonly isRenderableHost: boolean;
  readonly memberKeys: string[];
  readonly authoredAgentInstanceId: string;
  readonly editedAgentInstanceId: string;
  readonly nonHostExtraIds: string[];
  readonly workTraces: MbtLiveWorkTraceMeta[];
}

export interface MbtHostedThreadInput {
  readonly legacy: boolean;
  readonly id: string;
  readonly blockId: string;
  readonly rootId: string;
  readonly rootMessageId: string;
  readonly replies: MbtHostedThreadReplyInput[];
}

export interface MbtHostedThreadReplyInput {
  readonly id: string;
  readonly messageId: string;
}

export interface MbtInkRange {
  readonly start: number;
  readonly end: number;
}

export interface MbtInstanceCommandOption {
  readonly id: string;
  readonly token: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly action?: string | undefined;
  readonly schemaNodeId: string;
}

export interface MbtLayoutCursorEntry {
  readonly key: string;
  readonly width: number;
  readonly desiredX: number;
  readonly priority: number;
}

export interface MbtLayoutCursorOffset {
  readonly key: string;
  readonly x: number;
}

export interface MbtLayoutCursorResult {
  readonly positioned: boolean;
  readonly offsets: MbtLayoutCursorOffset[];
}

export interface MbtLedgerTraceBinding {
  readonly hostBlockKey: string;
  readonly traceIndices: number[];
}

export interface MbtLiveWorkTraceMeta {
  readonly senderInstanceId: string;
  readonly isInProgress: boolean;
  readonly updatedAtMs: number;
  readonly traceMessageId: string;
  readonly sourceKind: string;
  readonly rowIndex: number;
  readonly subIndex: number;
}

export interface MbtMentionDaemonInput {
  readonly status: string;
  readonly machineId: string;
  readonly hostId: string;
  readonly hostName: string;
  readonly metaMachineId: string;
  readonly metaHostId: string;
  readonly metaHostName: string;
}

export interface MbtMentionLocalContext {
  readonly machineId?: string | undefined;
  readonly hostId?: string | undefined;
  readonly hostName?: string | undefined;
}

export interface MbtMentionQueryParse {
  readonly stage: string;
  readonly targetToken: string;
  readonly tail: string;
  readonly actionToken: string;
  readonly argumentTail: string;
  readonly hasActionSeparator: boolean;
  readonly ordinal: string;
}

export interface MbtMentionSectionPlan {
  readonly kind: string;
  readonly label: string;
  readonly indices: number[];
  readonly startIndex: number;
  readonly totalCount: number;
  readonly hiddenCount: number;
  readonly expanded: boolean;
}

export interface MbtModelEffortSource {
  readonly supportedEfforts: MbtEffortEntryInput[];
  readonly defaultReasoningEffort: string;
}

export interface MbtNornCardLink {
  readonly sourceMessageId: string;
  readonly cardIndex: number;
}

export interface MbtNornCardScanItem {
  readonly index: number;
  readonly messageId: string;
  readonly replyTo: string;
  readonly isRecalled: boolean;
  readonly isNornRunSource: boolean;
  readonly isNornCard: boolean;
}

export interface MbtOffscreenActorInput {
  readonly isEdited: boolean;
  readonly own: boolean;
  readonly senderKind: string;
  readonly senderId: string;
  readonly senderInstanceId: string;
  readonly author: string;
  readonly hasEditedBy: boolean;
  readonly editedByKind: string;
  readonly editedByUserId: string;
  readonly editedByIdentityId: string;
  readonly editedByInstanceId: string;
  readonly editedByLabel: string;
  readonly editedByAgentName: string;
  readonly currentUserIdentityId: string;
}

export interface MbtOffscreenSortEntry {
  readonly index: number;
  readonly priority: number;
  readonly since: number;
  readonly actorKey: string;
}

export interface MbtOrphanCiAlert {
  readonly index: number;
  readonly fact: MbtGitHubCiAlertFact;
}

export interface MbtOwnedConnectorLink {
  readonly hostIndex: number;
  readonly sourceRowIndex: number;
  readonly isGroupRow: boolean;
}

export interface MbtOwnedGitHubLink {
  readonly hostIndex: number;
  readonly sourceRowIndex: number;
  readonly entryIndex: number;
}

export interface MbtOwnedNornCardPlan {
  readonly links: MbtNornCardLink[];
  readonly absorbedIndices: number[];
}

export interface MbtParsedAppMention {
  readonly token: string;
  readonly appId: string;
  readonly appName: string;
  readonly status: string;
  readonly actionId?: string | undefined;
  readonly actionLabel?: string | undefined;
}

export interface MbtPass1Item {
  readonly index: number;
  readonly id: string;
  readonly messageId: string;
  readonly isRetired: boolean;
  readonly isWork: boolean;
  readonly isReadOnlyConnector: boolean;
  readonly stalledKey: string;
  readonly isFoldableConnector: boolean;
  readonly isWorkflowRun: boolean;
  readonly isGitHubSaid: boolean;
  readonly hasPr: boolean;
  readonly prKey: string;
  readonly prTitle: string;
  readonly turn: MbtTurnCompatItem;
}

export interface MbtPass1Plan {
  readonly rows: MbtPass1Row[];
  readonly pendingTraces: MbtPendingTraceRef[];
}

export interface MbtPass1Row {
  readonly kind: string;
  readonly itemIndices: number[];
  readonly slipEntries: MbtPass1SlipEntry[];
  readonly continuation: boolean;
}

export interface MbtPass1SlipEntry {
  readonly isPullRequest: boolean;
  readonly prKey: string;
  readonly prTitle?: string | undefined;
  readonly itemIndices: number[];
}

export interface MbtPass2OutputSlot {
  readonly kind: string;
  readonly rowIndex: number;
  readonly itemIndices: number[];
  readonly attachedWorkIndices: number[];
  readonly attachedConnectorIndices: number[];
}

export interface MbtPendingTraceRef {
  readonly kind: string;
  readonly hostIndex: number;
  readonly itemIndex: number;
}

export interface MbtPersistedWorkRef {
  readonly instanceId: string;
  readonly updatedAtMs: number;
  readonly sourceKind: string;
  readonly rowIndex: number;
  readonly subIndex: number;
  readonly traceMessageId: string;
}

export interface MbtRawInstanceCommand {
  readonly token: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly mode?: string | undefined;
  readonly argumentSource?: string | undefined;
  readonly hasFreeform: boolean;
  readonly freeform: boolean;
}

export interface MbtRawTraceEvent {
  readonly id: string;
  readonly timestamp: number;
  readonly hasSequence: boolean;
  readonly sequence: number;
  readonly payloadJson: string;
}

export interface MbtReceiptPrepassItem {
  readonly index: number;
  readonly messageId: string;
  readonly id: string;
  readonly isApp: boolean;
  readonly isSystemFact: boolean;
  readonly isRecalled: boolean;
  readonly isEdited: boolean;
  readonly hasParsedInvocation: boolean;
  readonly hasParsedReceipt: boolean;
  readonly replyTo: string;
  readonly hasReceiptFixes: boolean;
  readonly ownedReceiptIds: string[];
  readonly ownedReceiptHasFixes: boolean[];
}

export interface MbtRemainingSlipRow {
  readonly rowIndex: number;
  readonly entryIndices: number[];
}

export interface MbtResolvedOffscreenActor {
  readonly actorKey: string;
  readonly actorKind: string;
  readonly actorId: string;
  readonly name: string;
  readonly keepRowFace: boolean;
}

export interface MbtRunningEvalWorkOverride {
  readonly instanceId: string;
  readonly traceIndex: number;
  readonly turnIndex: number;
  readonly evaluationId: string;
}

export interface MbtSchemaCommandNode {
  readonly id: string;
  readonly token: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly action?: string | undefined;
}

export interface MbtStringIntPair {
  readonly key: string;
  readonly value: number;
}

export interface MbtStringPair {
  readonly key: string;
  readonly value: string;
}

export interface MbtTargetSortItem {
  readonly index: number;
  readonly kind: string;
  readonly isLocal: boolean;
  readonly statusRank: number;
  readonly name: string;
}

export interface MbtTimelineFilterItem {
  readonly index: number;
  readonly id: string;
  readonly messageId: string;
  readonly filteredOut: boolean;
}

export interface MbtTraceBlock {
  readonly label: string;
  readonly text: string;
  readonly format: string;
  readonly collapsed: boolean;
}

export interface MbtTraceBuildResult {
  readonly items: MbtTraceTimelineItem[];
  readonly headerStatus?: MbtTraceHeaderStatus | undefined;
}

export interface MbtTraceDecisionInput {
  readonly kind: string;
  readonly hostIndex: number;
  readonly itemIndex: number;
  readonly slot: string;
  readonly explicitHostIdx: number;
  readonly turn: MbtTurnCompatItem;
}

export interface MbtTraceField {
  readonly label: string;
  readonly value: string;
}

export interface MbtTraceHeaderStatus {
  readonly tone: string;
  readonly title: string;
  readonly detail: string;
}

export interface MbtTraceTarget {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly activity: string;
  readonly instanceIds: string[];
  readonly instanceScoped: boolean;
}

export interface MbtTraceTimelineItem {
  readonly timestamp: number;
  readonly title: string;
  readonly body: string;
  readonly kind: string;
  readonly hasFields: boolean;
  readonly fields: MbtTraceField[];
  readonly hasBlocks: boolean;
  readonly blocks: MbtTraceBlock[];
}

export interface MbtTransferTraceLink {
  readonly fromRowIndex: number;
  readonly toHostIndex: number;
}

export interface MbtTurnCompatItem {
  readonly isEvent: boolean;
  readonly extClientId: string;
  readonly extName: string;
  readonly isFailedOrUnconfirmed: boolean;
  readonly hasChromeBreaker: boolean;
  readonly actorKey: string;
}

export interface MbtVisibleRowAction {
  readonly action: string;
  readonly rowIndex: number;
  readonly keptIndices: number[];
  readonly attachLedger: boolean;
}

export interface MbtVisibleRowInput {
  readonly rowIndex: number;
  readonly hostKey: string;
  readonly hasFoldedWork: boolean;
  readonly foldedExcluded: boolean[];
  readonly standaloneExcluded: boolean;
  readonly hasAttachedWork: boolean;
  readonly attachedExcluded: boolean[];
  readonly hasLedgerTraces: boolean;
}

export interface AnchoredCaretScrollPlan {
  readonly should_scroll: boolean;
  readonly next_scroll_top: number;
}

export interface AttachmentPlaceMapResult {
  readonly total_count: number;
  readonly ids: string[];
  readonly places: number[];
}

export interface AutoCommitTriggerCheck {
  readonly needs_at_check: boolean;
  readonly tail: string;
  readonly at_index: number;
  readonly has_ws_after_at: boolean;
}

export interface BeforeInputEnvelopePlan {
  readonly tamper_detected: boolean;
  readonly action: string;
  readonly ime_kind: string;
  readonly history_direction: string;
  readonly confirm_uncertain_first: boolean;
  readonly capture_insert: boolean;
}

export interface BeforeInputGuardPlan {
  readonly keep_dictation_span: boolean;
  readonly from_keydown: boolean;
}

export interface BlurCommitPlan {
  readonly action: string;
  readonly detach_after_blur: boolean;
}

export interface BoundedDictationMatch {
  readonly matched: boolean;
  readonly replace_start: number;
}

export interface BulletListUpdatePlan {
  readonly accept: boolean;
  readonly migrate_fold_key: boolean;
}

export interface ClickLinkActionPlan {
  readonly action: string;
}

export interface CommitFailurePlan {
  readonly clear_committed_once: boolean;
  readonly mark_opening_retry: boolean;
  readonly failure_action: string;
}

export interface CommitHydratedGuardPlan {
  readonly can_commit: boolean;
  readonly should_hydrate_bundle: boolean;
  readonly catalog_revision: number;
  readonly catalog_head_seq: number;
}

export interface CommitPrecheckPlan {
  readonly allowed: boolean;
  readonly close_after: boolean;
  readonly settle_persistent_after: boolean;
}

export interface CommitReceiptPlan {
  readonly is_opening_replay: boolean;
  readonly has_committed_id: boolean;
  readonly committed_id: string;
  readonly queued_close_clean: boolean;
  readonly has_block_id: boolean;
}

export interface CommitTransportRoutePlan {
  readonly route: string;
  readonly first_append: boolean;
  readonly append_through_document: boolean;
  readonly document_write: boolean;
  readonly should_queue_pending_confirm: boolean;
}

export interface ConfirmedDraftReportPlan {
  readonly should_emit: boolean;
  readonly body: string;
}

export interface CrdtCommittedEventPlan {
  readonly is_stale_notice: boolean;
  readonly land_new_baseline: boolean;
  readonly mark_post_commit_sync: boolean;
  readonly should_schedule_attach: boolean;
}

export interface CrdtErrorEventPlan {
  readonly ignore: boolean;
  readonly set_fallback: boolean;
  readonly schedule_auto_commit: boolean;
  readonly set_retryable_error: boolean;
}

export interface CrdtExternalSyncPlan {
  readonly land_current_as_baseline: boolean;
  readonly mark_post_commit_sync: boolean;
  readonly should_schedule_attach: boolean;
}

export interface CrdtFallbackEventPlan {
  readonly recreate_base_state: boolean;
  readonly schedule_auto_commit: boolean;
  readonly evict_and_destroy: boolean;
  readonly retry_ensure_session: boolean;
}

export interface CrdtFlushConfirmedPlan {
  readonly matches_inline: boolean;
  readonly land_in_flight: boolean;
  readonly schedule_auto_commit: boolean;
}

export interface CrdtScheduleGuardPlan {
  readonly is_lagging_version: boolean;
  readonly is_fresh_tail: boolean;
}

export interface CursorMeasureResult {
  readonly valid: boolean;
  readonly doc_x: number;
  readonly doc_y: number;
}

export interface CursorPublishSchedulePlan {
  readonly action: string;
  readonly delay_ms: number;
}

export interface DeferCommitImePlan {
  readonly should_defer: boolean;
  readonly next_close_after: boolean;
}

export interface DeleteInlineAtomPlan {
  readonly should_delete: boolean;
  readonly from: number;
  readonly to: number;
}

export interface DetachCrdtPlan {
  readonly should_detach: boolean;
  readonly pool_action: string;
  readonly drain_flush: boolean;
}

export interface DictationUpdatePlan {
  readonly has_span: boolean;
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export interface DispatchDocChangePlan {
  readonly route: string;
  readonly land_remote_baseline: boolean;
  readonly notify_user_engaged: boolean;
  readonly should_schedule_crdt_attach: boolean;
  readonly record_history: boolean;
  readonly update_picks_and_draft: boolean;
  readonly emit_after_local: boolean;
  readonly commit_task_toggle_pause: boolean;
}

export interface DispatchSelectionPlan {
  readonly update_mention: boolean;
  readonly emit_draft: boolean;
}

export interface EarlyInputInsertPlan {
  readonly insert_pos: number;
  readonly next_early_count: number;
  readonly selection_mode: string;
  readonly selection_pos: number;
}

export interface EmitDraftThrottlePlan {
  readonly action: string;
  readonly delay_ms: number;
}

export interface EscapeKeyPlan {
  readonly action: string;
}

export interface EvictCachedChannelPlan {
  readonly valid: boolean;
  readonly found_in_cache: boolean;
  readonly resolved_space_id: string;
}

export interface ImeInsertEffectPlan {
  readonly skip_duplicate: boolean;
  readonly tx_token: number;
  readonly next_dom_tx_token: number;
  readonly replace_from: number;
  readonly replace_to: number;
}

export interface ImeTransitionPlan {
  readonly next_update_seq: number;
  readonly has_session_tx_token: boolean;
  readonly session_tx_token: number;
  readonly next_dom_tx_token: number;
}

export interface InlineAttachmentSyncPlan {
  readonly removed_ids: string[];
  readonly restored_ids: string[];
  readonly changed: boolean;
}

export interface InsertTextTamperPlan {
  readonly tampered: boolean;
  readonly expected: string;
  readonly safe_from: number;
  readonly safe_to: number;
  readonly has_dictation_update: boolean;
  readonly dictation_start: number;
  readonly dictation_end: number;
  readonly dictation_text: string;
}

export interface KeyDownEnvelopePlan {
  readonly clear_envelope: boolean;
  readonly emit_focus_leave: boolean;
  readonly confirm_uncertain: boolean;
}

export interface LandCommandEnterPlan {
  readonly should_commit: boolean;
  readonly sends_message: boolean;
}

export interface LiveAnchorRebasePrecheck {
  readonly anchor_intact: boolean;
  readonly text_unchanged: boolean;
  readonly mapped_from: number;
  readonly mapped_to: number;
}

export interface LiveAnchorRebaseResult {
  readonly from: number;
  readonly to: number;
  readonly collapsed: boolean;
}

export interface MappedSpanResult {
  readonly valid: boolean;
  readonly start: number;
  readonly end: number;
}

export interface MountFocusPlan {
  readonly should_set_editor_view: boolean;
  readonly should_auto_focus: boolean;
}

export interface OutgoingUpsertMergePlan {
  readonly mode: string;
  readonly replace_index: number;
  readonly merged_status: string;
  readonly has_merged_error: boolean;
  readonly merged_error: string;
  readonly keep_existing_attachments: boolean;
}

export interface PasteLinkPlan {
  readonly should_link: boolean;
  readonly trimmed_url: string;
}

export interface PendingInputIdentityPlan {
  readonly kind: string;
  readonly session_id: number;
  readonly update_seq: number;
  readonly has_tx_token: boolean;
  readonly tx_token: number;
}

export interface PinnedCompletionClamp {
  readonly safe_from: number;
  readonly safe_to: number;
  readonly has_slice: boolean;
}

export interface PostHydrationUiPlan {
  readonly clear_loading: boolean;
  readonly bump_tick: boolean;
}

export interface PreAuthResetPlan {
  readonly clear_store_before_close: boolean;
  readonly close_page_store: boolean;
  readonly clear_cached_catalog: boolean;
}

export interface RemoteChangeDecoPlan {
  readonly kind: string;
  readonly from: number;
  readonly to: number;
  readonly client_id: number;
  readonly style: string;
  readonly is_agent: boolean;
}

export interface RemoteChangeExpiryPlan {
  readonly keep_indices: number[];
  readonly has_next_expiry: boolean;
  readonly next_expiry_delay_ms: number;
}

export interface Render1BootPlan {
  readonly should_check: boolean;
  readonly boot_target_id: string;
  readonly boot_key: string;
}

export interface SetBlockKindPlan {
  readonly action: string;
  readonly heading_level: number;
  readonly list_is_ordered: boolean;
}

export interface SetLinkPlan {
  readonly action: string;
  readonly trimmed_href: string;
}

export interface SharedYjsCursorDecoPlan {
  readonly valid: boolean;
  readonly needs_user_patch: boolean;
  readonly color: string;
  readonly name: string;
  readonly head: number;
  readonly has_selection: boolean;
  readonly sel_from: number;
  readonly sel_to: number;
}

export interface StagedAppendImePlan {
  readonly should_consume: boolean;
  readonly combined: string;
}

export interface SyncStartupBootPlan {
  readonly should_run: boolean;
  readonly boot_target_id: string;
}

export interface TaskShortcutPlan {
  readonly matched: boolean;
  readonly checked: boolean;
}

export interface TokenPinApplyResult {
  readonly active: boolean;
  readonly id: number;
  readonly from: number;
  readonly to: number;
  readonly expected_trigger_text: string;
  readonly item_deleted: boolean;
  readonly first_item_matches: boolean;
  readonly next_seq: number;
}

export interface TrustedEventGuardPlan {
  readonly action: string;
  readonly clear_dictation: boolean;
  readonly should_open_pending: boolean;
  readonly from_keydown: boolean;
  readonly is_composing: boolean;
}

export interface UnmountDirtyPlan {
  readonly untouched_clean: boolean;
  readonly active_ime_composing: boolean;
  readonly should_flush_dom_observer: boolean;
  readonly is_bound_or_edit: boolean;
  readonly cleared_body: boolean;
  readonly clears_caption: boolean;
  readonly has_empty_delete_on_unmount: boolean;
  readonly has_dirty_on_unmount: boolean;
}

export interface UnmountTeardownPlan {
  readonly defer_view_destroy: boolean;
  readonly stop_dom_observer: boolean;
  readonly crdt_action: string;
  readonly drain_flush: boolean;
}

export interface UploadCompletePlan {
  readonly reuse_preview_url: boolean;
  readonly should_remove_inline: boolean;
  readonly revoke_uploaded_blob: boolean;
  readonly fallback_alt: string;
}

export interface VerifyDomBatchPlan {
  readonly outcome: string;
  readonly expected_text: string;
}

export interface ViewKeyDownPlan {
  readonly is_plain_enter: boolean;
  readonly can_settle_ime_shortcut: boolean;
}

export interface WholeDocDiffBounds {
  readonly lcp: number;
  readonly lcs: number;
  readonly prev_change_end: number;
  readonly delta: number;
}

export interface MbtAttributedShareParams {
  readonly source: string;
  readonly medium: string;
  readonly content: string;
  readonly cleanHash: string;
}

export interface MbtCalcBlockData {
  readonly title?: string | undefined;
  readonly inputs: MbtCalcInputDef[];
  readonly outputs: MbtCalcOutputDef[];
}

export interface MbtCalcEvalResult {
  readonly ok: boolean;
  readonly value: number;
}

export interface MbtCalcInputDef {
  readonly name: string;
  readonly label: string;
  readonly defaultValue: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export interface MbtCalcOutputDef {
  readonly name: string;
  readonly label: string;
  readonly expr: string;
  readonly unit?: string | undefined;
}

export interface MbtCalcVar {
  readonly name: string;
  readonly value: number;
}

export interface MbtChecklistBlockData {
  readonly title?: string | undefined;
  readonly items: MbtChecklistItemData[];
}

export interface MbtChecklistItemData {
  readonly text: string;
  readonly checked: boolean;
}

export interface MbtCompareBlockData {
  readonly title?: string | undefined;
  readonly headers: string[];
  readonly rows: readonly string[][];
}

export interface MbtConnectionStatus {
  readonly providerId: string;
  readonly status: string;
}

export interface MbtConnectorCategoryIndices {
  readonly title: string;
  readonly indices: number[];
}

export interface MbtConnectorGroupIndices {
  readonly title: string;
  readonly indices: number[];
  readonly hasCategories: boolean;
  readonly categories: MbtConnectorCategoryIndices[];
}

export interface MbtConnectorListItem {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly kind: string;
}

export interface MbtEvaluatedMeta {
  readonly kind: string;
  readonly typeLabel: string;
  readonly hasTotalItems: boolean;
  readonly totalItems: number;
}

export interface MbtFaqBlockData {
  readonly title?: string | undefined;
  readonly items: MbtFaqItemData[];
}

export interface MbtFaqItemData {
  readonly question: string;
  readonly answer: string;
}

export interface MbtGuideFrontMatter {
  readonly title: string;
  readonly description: string;
  readonly markdown: string;
}

export interface MbtGuideLinkRewrite {
  readonly basePath: string;
  readonly hash: string;
}

export interface MbtHeaderRequestInfo {
  readonly hasEffect: boolean;
  readonly effectAppName: string;
  readonly holder: string;
}

export interface MbtHeaderTraceEntry {
  readonly anchorLine: number;
  readonly status: string;
  readonly hasRequestIndex: boolean;
  readonly requestIndex: number;
}

export interface MbtHubHopResponseDecision {
  readonly outcome: string;
  readonly hasStatus: boolean;
  readonly status: number;
}

export interface MbtHubTransportAttemptInput {
  readonly hasWindow: boolean;
  readonly isStringInput: boolean;
  readonly hasNonStringBody: boolean;
  readonly hasApiPath: boolean;
  readonly methodName: string;
  readonly transport: string;
  readonly hasToken: boolean;
  readonly admitted: boolean;
  readonly isExtension: boolean;
  readonly edgeAvailable: boolean;
  readonly tokenExpired: boolean;
}

export interface MbtHubTransportPlan {
  readonly mode: string;
  readonly reason: string;
  readonly transport: string;
  readonly preRenew: boolean;
  readonly hops: string[];
}

export interface MbtHumanPacketState {
  frameCount: number;
  charCount: number;
  timerActive: boolean;
  disposed: boolean;
  readonly visibleOrder: unknown;
  readonly visibleSet: unknown;
}

export interface MbtInlineTraceEntryInput {
  readonly kind: string;
  readonly status: string;
  readonly hasRequest: boolean;
  readonly hasHits: boolean;
  readonly hits: number;
  readonly shape: string;
  readonly note: string;
  readonly isPrivate: boolean;
  readonly hasInlineText: boolean;
  readonly inlineText: string;
  readonly hasPreview: boolean;
  readonly previewKind: string;
}

export interface MbtInlineTraceRequestInput {
  readonly holder: string;
  readonly reply: string;
  readonly outcome: string;
  readonly hasDurationMs: boolean;
  readonly durationMs: number;
  readonly hasEffect: boolean;
  readonly effectMethod: string;
  readonly effectTarget: string;
  readonly effectAction: string;
  readonly effectShape: string;
  readonly effectPrivate: boolean;
  readonly effectAppName: string;
}

export interface MbtInlineTraceSummary {
  readonly primary: string;
  readonly shape?: string | undefined;
  readonly duration?: string | undefined;
  readonly hasHits: boolean;
  readonly hits: number;
  readonly isPrivate: boolean;
  readonly note?: string | undefined;
  readonly attachRequest: boolean;
  readonly inspectable: boolean;
}

export interface MbtKeyValue {
  readonly key: string;
  readonly value: string;
}

export interface MbtLineRangeOffsets {
  readonly from: number;
  readonly to: number;
  readonly anchorEnd: number;
}

export interface MbtMarkdownImageMatch {
  readonly alt: string;
  readonly rawUrl: string;
}

export interface MbtNonApiErrorDecision {
  readonly isDefect: boolean;
  readonly error: MbtUserFacingError;
}

export interface MbtOwnedCardCandidateInput {
  readonly text: string;
  readonly holder: string;
  readonly settled: boolean;
}

export interface MbtParsedConnectorReplCell {
  readonly provider: string;
  readonly action: string;
  readonly target: string;
  readonly modifiers: string;
  readonly bodyText: string;
  readonly bodyLanguage: string;
}

export interface MbtPersistCancelResult {
  readonly cancelChannelIds: string[];
  readonly cancelBatch: boolean;
}

export interface MbtPersistFlushResult {
  readonly cancelChannelIds: string[];
  readonly cancelBatch: boolean;
  readonly flushChannelIds: string[];
}

export interface MbtPersistHoldResult {
  readonly cancelChannelIds: string[];
  readonly cancelBatch: boolean;
  readonly hasDirty: boolean;
}

export interface MbtPersistQueueState {
  readonly debounceMs: number;
  readonly immediateTimers: unknown;
  readonly immediateOrder: unknown;
  readonly lastPersistAt: unknown;
  readonly backgroundDirty: unknown;
  readonly backgroundOrder: unknown;
  batchTimerActive: boolean;
}

export interface MbtPersistSchedulePlan {
  readonly action: string;
  readonly delayMs: number;
}

export interface MbtPollBlockData {
  readonly id: string;
  readonly question: string;
  readonly options: string[];
}

export interface MbtProblemCopyStatic {
  readonly stepsLabel: string;
  readonly detailsLabel: string;
  readonly noProviderDetail: string;
  readonly copy: string;
  readonly copied: string;
  readonly sendAgain: string;
  readonly sending: string;
  readonly resent: string;
  readonly resendFailed: string;
  readonly openMachine: string;
  readonly machineAutomaticTitle: string;
  readonly machineAutomaticReason: string;
  readonly machineAutomaticRetry: string;
  readonly machineSomeoneElses: string;
  readonly machineStepsLabel: string;
  readonly machineOpenApp: string;
  readonly machineOpenAppOrRun: string;
  readonly machineSendAgain: string;
  readonly machineWaiting: string;
  readonly daemonTryAgain: string;
  readonly daemonTryingAgain: string;
  readonly daemonPermTitle: string;
  readonly daemonPermExplanation: string;
  readonly daemonPermSteps: string[];
  readonly daemonFileInUseTitle: string;
  readonly daemonFileInUseExplanation: string;
  readonly daemonFileInUseSteps: string[];
  readonly daemonStoppedTitle: string;
  readonly daemonStoppedExplanation: string;
  readonly daemonStoppedSteps: string[];
  readonly turnUsageExplanation: string;
  readonly turnUsageSteps: string[];
  readonly turnRateExplanation: string;
  readonly turnRateSteps: string[];
  readonly turnRefusedExplanation: string;
  readonly turnRefusedSteps: string[];
  readonly turnStalledExplanation: string;
  readonly turnStalledSteps: string[];
  readonly turnUnreachableExplanation: string;
  readonly turnUnreachableSteps: string[];
  readonly turnExitedExplanation: string;
  readonly turnExitedSteps: string[];
  readonly turnNoStatusExplanation: string;
  readonly turnNoStatusSteps: string[];
  readonly turnUnknownExplanation: string;
  readonly turnUnknownSteps: string[];
  readonly turnContinueLabel: string;
  readonly stalledExplanation: string;
  readonly stalledStepsLabel: string;
  readonly stalledSteps: string[];
  readonly stalledStop: string;
  readonly stalledStopping: string;
  readonly stalledTrace: string;
  readonly stalledEndedLabel: string;
  readonly lifecycleStepsLabel: string;
  readonly lifecycleRawLabel: string;
}

export interface MbtProxyMethodMeta {
  readonly methodName: string;
  readonly hasBodyFlag: boolean;
  readonly bodyFlag: boolean;
  readonly binaryBody: boolean;
  readonly fixedBody?: string | undefined;
  readonly requestHeaders: string[];
  readonly streamResponse: boolean;
  readonly responseHeaders: string[];
  readonly skipAuthorization: boolean;
  readonly hasMethodTarget: boolean;
}

export interface MbtProxyRouteMeta {
  readonly routeId: number;
  readonly pattern: string;
  readonly methods: MbtProxyMethodMeta[];
  readonly hasStaticTarget: boolean;
  readonly staticTarget: string;
  readonly webOnly: MbtKeyValue[];
}

export interface MbtProxyTargetResolution {
  readonly ok: boolean;
  readonly route: string;
  readonly errorStatus: number;
  readonly errorMessage: string;
}

export interface MbtPublicPageAuthor {
  readonly kind: string;
  readonly label: string;
}

export interface MbtReceiptBodyResult {
  readonly header?: string | undefined;
  readonly kind: string;
  readonly strippedText: string;
  readonly tsvHeaders: string[];
  readonly tsvRows: readonly string[][];
}

export interface MbtRelativeTimeParts {
  readonly valid: boolean;
  readonly value: number;
  readonly unit: string;
}

export interface MbtTabularRowShape {
  readonly keys: string[];
  readonly scalarFlags: boolean[];
}

export interface MbtTraceHeaderStamp {
  readonly tone: string;
  readonly label: string;
}

export interface MbtTraceSpanInput {
  readonly startLine: number;
  readonly endLine: number;
  readonly anchorLine: number;
  readonly status: string;
}

export interface MbtTracedLineRowPlan {
  readonly lineNumber: number;
  readonly rawText: string;
  readonly highlightedHtml?: string | undefined;
  readonly hasEntry: boolean;
  readonly entryIndex: number;
  readonly spanStatus?: string | undefined;
}

export interface MbtUserFacingError {
  readonly message: string;
  readonly retryable: boolean;
  readonly requiresSignIn: boolean;
  readonly reference?: string | undefined;
  readonly report?: string | undefined;
}

export interface MbtXIntentPlan {
  readonly text: string;
  readonly content: string;
}

export interface MbtActiveLaunchField {
  readonly start: number;
  readonly end: number;
  readonly tokenEnd: number;
  readonly query: string;
}

export interface MbtActiveSlashCommand {
  readonly start: number;
  readonly end: number;
  readonly tokenEnd: number;
  readonly stage: string;
  readonly hasToken: boolean;
  readonly token: string;
  readonly query: string;
}

export interface MbtAdvanceSliceResult {
  readonly payload: MbtSliceSavePayload;
  readonly nextPageBody: string;
  readonly nextSlice: MbtMemorySectionSlice;
}

export interface MbtAttachmentPlace {
  readonly kind: string;
  readonly hashValue: string;
  readonly numValue: number;
}

export interface MbtBuiltSlashCommand {
  readonly id: string;
  readonly token: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly action?: string | undefined;
  readonly targetIndices: number[];
}

export interface MbtCommittedStandbySnapshot {
  readonly collaborator?: MbtStandbyCollaborator | undefined;
  readonly candidates: MbtStandbyCollaborator[];
  readonly preferredKey?: MbtStandbyCollaboratorKey | undefined;
  readonly hasReadyObservedAt: boolean;
  readonly readyObservedAt: number;
}

export interface MbtCompactPreviewResult {
  readonly text: string;
  readonly truncated: boolean;
}

export interface MbtCompactRichDiffResult {
  readonly docJson: string;
  readonly elidedChars: number;
}

export interface MbtDecodedStandbyCommit {
  readonly ok: boolean;
  readonly committed: MbtCommittedStandbySnapshot;
}

export interface MbtDesktopMachineDaemon {
  readonly userId: string;
  readonly machineId: string;
  readonly hostId: string;
  readonly status: string;
  readonly machineName: string;
  readonly name: string;
  readonly hasInventory: boolean;
  readonly installedCount: number;
}

export interface MbtDesktopSetupInput {
  readonly userId: string;
  readonly machineId: string;
  readonly hostId: string;
  readonly hostLabel: string;
  readonly hasHandoff: boolean;
  readonly handoffDaemon: string;
  readonly handoffActiveRuns: number;
  readonly supportsPreflight: boolean;
  readonly hasDaemonStatus: boolean;
  readonly daemonPhase: string;
  readonly daemonState: string;
  readonly daemonMessage: string;
  readonly daemonFailureDetail?: string | undefined;
  readonly hasDaemonExitCode: boolean;
  readonly daemonExitCode: number;
  readonly daemonErrorDetail: string;
  readonly bridgeSupportsDaemonStatus: boolean;
  readonly canStartDaemon: boolean;
  readonly canReconnect: boolean;
  readonly canRestart: boolean;
  readonly sessionSyncActive: boolean;
  readonly sessionSyncError: string;
  readonly sessionSyncOwnerUnconfirmed: boolean;
  readonly needsFirstSession: boolean;
  readonly needsSessionSync: boolean;
  readonly daemonsLoaded: boolean;
  readonly connectDelayed: boolean;
  readonly daemons: MbtDesktopMachineDaemon[];
}

export interface MbtDesktopSetupProgress {
  readonly steps: MbtDesktopSetupStep[];
  readonly inventoryReady: boolean;
  readonly noAgentsMachineName?: string | undefined;
  readonly machineName?: string | undefined;
  readonly shouldPollDaemons: boolean;
  readonly waitingForHubConnection: boolean;
  readonly ownerBusy: boolean;
  readonly ownerBusyActiveRuns: number;
  readonly shouldProbeSessionHandoff: boolean;
}

export interface MbtDesktopSetupStep {
  readonly id: string;
  readonly state: string;
  readonly title: string;
  readonly detail?: string | undefined;
  readonly hasActions: boolean;
  readonly actions: string[];
  readonly failureDetail?: string | undefined;
  readonly hasExitCode: boolean;
  readonly exitCode: number;
}

export interface MbtDesktopSetupStrings {
  readonly signInTitle: string;
  readonly serviceTitle: string;
  readonly connectTitle: string;
  readonly scanTitle: string;
  readonly thisComputer: string;
  readonly ownerBusyDetail: string;
  readonly ownerUnconfirmed: string;
  readonly machineNameRequired: string;
  readonly switchDelayed: string;
  readonly switchingAccount: string;
  readonly savingSession: string;
  readonly installingCli: string;
  readonly checkingService: string;
  readonly waitingForService: string;
  readonly spawningDaemon: string;
  readonly restartingService: string;
  readonly startingLaunchAgent: string;
  readonly startingWindowsTask: string;
  readonly startingSystemd: string;
  readonly startingService: string;
  readonly serviceStopped: string;
  readonly cliMissing: string;
  readonly checkingConnection: string;
  readonly connectingDelayed: string;
  readonly connectingHost: string;
  readonly scanningHost: string;
}

export interface MbtDiffFocusEntry {
  readonly blockId: string;
  readonly kind: string;
  readonly plainText: string;
}

export interface MbtDowngradedStandbySnapshot {
  readonly collaborator?: MbtStandbyCollaborator | undefined;
  readonly candidates: MbtStandbyCollaborator[];
}

export interface MbtDraftStandbyPanelState {
  readonly kind: string;
  readonly collaborator?: MbtStandbyCollaborator | undefined;
  readonly candidates: MbtStandbyCollaborator[];
  readonly canSwitch: boolean;
  readonly manualOnlyOnlineCount: number;
  readonly offlineCount: number;
  readonly registeredCount: number;
  readonly enabledCount: number;
}

export interface MbtEarliestMsResult {
  readonly hasValue: boolean;
  readonly value: number;
}

export interface MbtEditedGlimpseInput {
  readonly blockId: string;
  readonly section: string;
  readonly kind: string;
  readonly lineText: string;
}

export interface MbtEditedMemorySliceTarget {
  readonly blockId: string;
  readonly sectionTitle?: string | undefined;
  readonly focusTexts: string[];
  readonly hasNonRemoval: boolean;
}

export interface MbtFlowMemoryAssignResult {
  readonly headerIndices: number[];
  readonly buckets: MbtFlowMemoryBucket[];
}

export interface MbtFlowMemoryBucket {
  readonly messageId: string;
  readonly entryIndices: number[];
}

export interface MbtFlowMemoryEntryInput {
  readonly pageId: string;
  readonly blockId: string;
  readonly hasQuote: boolean;
  readonly hasLinkTimeMs: boolean;
  readonly linkTimeMs: number;
  readonly embeddedKey: string;
}

export interface MbtLaunchCandidateFilterInput {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly launchField: string;
  readonly hasHarnessTag: boolean;
  readonly tagValue: string;
  readonly hasTagValue: boolean;
  readonly paramValuesJson: string;
}

export interface MbtLaunchCompletionEdit {
  readonly value: string;
  readonly cursor: number;
}

export interface MbtMemorySectionSlice {
  readonly sectionId?: string | undefined;
  readonly sectionTitle?: string | undefined;
  readonly headingLine?: string | undefined;
  readonly headingIncludedInEdit: boolean;
  readonly markdown: string;
  readonly editableMarkdown: string;
  readonly sectionStart: number;
  readonly sectionEnd: number;
  readonly sliceStart: number;
  readonly sliceEnd: number;
  readonly omittedBefore: number;
  readonly omittedAfter: number;
  readonly isPartialPage: boolean;
  readonly isEmptyBody: boolean;
}

export interface MbtOptimisticSwitchResult {
  readonly nextKey: MbtStandbyCollaboratorKey;
  readonly collaborator: MbtStandbyCollaborator;
  readonly candidates: MbtStandbyCollaborator[];
}

export interface MbtPageJsonToHastResult {
  readonly hastJson: string;
  readonly picturedNumbers: number[];
  readonly picturedHashes: string[];
  readonly nornRunCount: number;
}

export interface MbtParsedStandbyResponse {
  readonly ok: boolean;
  readonly kind: string;
  readonly collaborator?: MbtStandbyCollaborator | undefined;
  readonly candidates: MbtStandbyCollaborator[];
}

export interface MbtPendingSummonSpan {
  readonly start: number;
  readonly end: number;
}

export interface MbtRawSlashOption {
  readonly token: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly action?: string | undefined;
  readonly targetIndex: number;
}

export interface MbtScopedStandbyView {
  readonly scopeKey: string;
  readonly collaborator?: MbtStandbyCollaborator | undefined;
  readonly candidates: MbtStandbyCollaborator[];
  readonly loading: boolean;
  readonly switching: boolean;
  readonly error: boolean;
  readonly switchError: boolean;
  readonly loaded: boolean;
}

export interface MbtSectionProseBlock {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export interface MbtSlashCompletionEdit {
  readonly value: string;
  readonly cursor: number;
}

export interface MbtSlashFilterCommandInput {
  readonly id: string;
  readonly label: string;
  readonly description?: string | undefined;
}

export interface MbtSlashFilterTargetInput {
  readonly mention: string;
  readonly label: string;
  readonly isLocal: boolean;
}

export interface MbtSlashTargetSortKey {
  readonly instanceId: string;
  readonly isLocal: boolean;
  readonly statusRank: number;
  readonly mention: string;
}

export interface MbtSliceSavePayload {
  readonly sectionId?: string | undefined;
  readonly body: string;
}

export interface MbtSliceWindowPrep {
  readonly ready: boolean;
  readonly isEmptyBody: boolean;
  readonly emptySlice?: MbtMemorySectionSlice | undefined;
  readonly proseBlocks: MbtSectionProseBlock[];
  readonly headingLine?: string | undefined;
  readonly blockCount: number;
  readonly focusStart: number;
  readonly focusEnd: number;
  readonly contextBlocks: number;
  readonly maxBlocks: number;
}

export interface MbtSpaceAgentCatalogSnapshot {
  readonly kind: string;
  readonly registeredCount: number;
  readonly enabledCount: number;
  readonly onlineEnabledCount: number;
  readonly manualOnlyOnlineCount: number;
}

export interface MbtStabilizedStreamingLinks {
  readonly text: string;
  readonly stabilized: boolean;
}

export interface MbtStandbyCollaborator {
  readonly ownerUserId: string;
  readonly machineId: string;
  readonly harness: string;
  readonly agentName: string;
  readonly standbyState: string;
  readonly warmCapable: boolean;
  readonly spaceId?: string | undefined;
  readonly machineName?: string | undefined;
  readonly model?: string | undefined;
  readonly effort?: string | undefined;
}

export interface MbtStandbyCollaboratorHint {
  readonly ownerUserId: string;
  readonly machineId: string;
  readonly harness: string;
  readonly agentName: string;
  readonly model?: string | undefined;
  readonly effort?: string | undefined;
}

export interface MbtStandbyCollaboratorKey {
  readonly ownerUserId: string;
  readonly machineId: string;
  readonly harness: string;
}

export interface MbtStandbyQuerySnapshot {
  readonly kind: string;
  readonly collaborator?: MbtStandbyCollaborator | undefined;
  readonly candidates: MbtStandbyCollaborator[];
}

export interface MbtStandbyRegistrationFact {
  readonly state: string;
  readonly machineOnline: boolean;
  readonly hasAutoAssignFalse: boolean;
}

export interface MbtSummonSpan {
  readonly start: number;
  readonly end: number;
  readonly hasError: boolean;
}

export interface MbtTextRange {
  readonly start: number;
  readonly end: number;
}

export interface MbtTimedFlowMemoryMessage {
  readonly id: string;
  readonly hasSentAtMs: boolean;
  readonly sentAtMs: number;
  readonly hasEditedAtMs: boolean;
  readonly editedAtMs: number;
  readonly isAgent: boolean;
  readonly senderInstanceId: string;
  readonly canOwnMemory: boolean;
}

export interface MbtWrapAndHostsResult {
  readonly treeJson: string;
  readonly highlighted: boolean;
  readonly hostsJson: string;
}

export interface ChannelRevisionValue {
  readonly value: number;
}

export interface CrdtAttachDecision {
  readonly action: string;
  readonly reason: string;
  readonly waitMs: number;
}

export interface CursorGlidePlan {
  readonly dx: number;
  readonly dy: number;
  readonly durationMs: number;
  readonly easing: string;
  readonly fromOpacity: number;
}

export interface DragSweep {
  readonly startX: number;
  readonly startY: number;
  readonly endX: number;
  readonly endY: number;
}

export interface EntranceKeyframe {
  readonly offset: number;
  readonly opacity: number;
  readonly transform: string;
}

export interface FocusScrollPlan {
  readonly shouldScroll: boolean;
  readonly nextScrollTop: number;
}

export interface JwtClaims {
  readonly hasExp: boolean;
  readonly exp: number;
  readonly hasSub: boolean;
  readonly sub: string;
}

export interface JwtExpiresAt {
  readonly value: number;
}

export interface JwtSubjectExp {
  readonly sub: string;
  readonly exp: number;
}

export interface MediaDragNode {
  readonly pos: number;
  readonly endPos: number;
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface OlderCursor {
  readonly beforePosition: string;
  readonly beforeMessageId?: string | undefined;
}

export interface OlderPageEntry {
  readonly beforePosition: string;
  readonly beforeMessageId?: string | undefined;
  readonly contentRevision: number;
  readonly fetchedAt: number;
  readonly hasMore: boolean;
  readonly hasNextCursor: boolean;
  readonly nextBeforePosition: string;
  readonly nextBeforeMessageId?: string | undefined;
}

export interface RiseState {
  readonly offset: number;
  readonly velocity: number;
}

export interface RiseWay {
  readonly from: number;
  readonly velocity: number;
  readonly corners: number[];
  readonly durationMs: number;
}

export interface SpanRange {
  readonly from: number;
  readonly to: number;
}

export interface TextPatch {
  readonly start: number;
  readonly oldEnd: number;
  readonly insert: string;
}

export interface MbtApiErrorPlan {
  readonly message: string;
  readonly status: number;
  readonly has_code: boolean;
  readonly code: string;
  readonly retryable: boolean;
}

export interface MbtBoundTabItem {
  readonly tab_id: number;
  readonly title: string;
  readonly href: string;
  readonly current: boolean;
  readonly active: boolean;
}

export interface MbtClientPrefix {
  readonly valid: boolean;
  readonly client_id: string;
  readonly original_request_id: string;
}

export interface MbtDeliverSignInResult {
  readonly ok: boolean;
  readonly error: string;
}

export interface MbtDiscoveredChildrenPlan {
  readonly enqueue_indices: number[];
  readonly warnings: string[];
}

export interface MbtDocxPathsPlan {
  readonly valid: boolean;
  readonly doc_index: number;
  readonly rels_index: number;
  readonly page_dir: string;
  readonly storage_media_prefix: string;
  readonly media_indices: number[];
  readonly media_target_paths: string[];
}

export interface MbtEarlyInputDecision {
  readonly valid: boolean;
  readonly focus: boolean;
  readonly append_at_end: boolean;
}

export interface MbtEmbedUserResult {
  readonly valid: boolean;
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly avatar_url: string;
}

export interface MbtMediaCacheLimits {
  readonly cache_max_bytes: number;
  readonly cache_max_entries: number;
  readonly parallel_max_bytes: number;
}

export interface MbtMigrationFinishSummary {
  readonly phase: string;
  readonly detail: string;
}

export interface MbtMultipartPlan {
  readonly valid: boolean;
  readonly can_parallel: boolean;
  readonly initial_completed_bytes: number;
  readonly pending_parts: number[];
  readonly worker_count: number;
}

export interface MbtNotionSessionParsed {
  readonly valid: boolean;
  readonly import_session: string;
  readonly has_workspace_id: boolean;
  readonly workspace_id: string;
  readonly has_workspace_name: boolean;
  readonly workspace_name: string;
  readonly saved_at: number;
}

export interface MbtParsedMediaHeaders {
  readonly ok: boolean;
  readonly error_message: string;
  readonly id: string;
  readonly name_encoded: string;
  readonly mime_type: string;
  readonly version: number;
  readonly size: number;
}

export interface MbtPendingQueuePlan {
  readonly remove_index: number;
  readonly should_push: boolean;
}

export interface MbtProbeAssetDecision {
  readonly status: string;
  readonly http_status: number;
}

export interface MbtRangeDownloadPlan {
  readonly valid: boolean;
  readonly ranges: MbtRangeSlice[];
  readonly concurrency: number;
  readonly is_direct: boolean;
}

export interface MbtRangeSlice {
  readonly index: number;
  readonly start: number;
  readonly end: number;
  readonly expected: number;
}

export interface MbtRecentItem {
  readonly path: string;
  readonly title: string;
  readonly href: string;
}

export interface MbtResourceFailureSpec {
  readonly valid: boolean;
  readonly tag: string;
  readonly code: string;
}

export interface MbtServerFrameRoute {
  readonly action: string;
  readonly client_id: string;
  readonly original_request_id: string;
  readonly read_id: string;
}

export interface MbtSpaceCatalogPartition {
  readonly changed: boolean;
  readonly kept_indices: number[];
  readonly removed_channel_ids: string[];
}

export interface MbtStageQuoteResult {
  readonly valid: boolean;
  readonly id: number;
  readonly text: string;
  readonly label: string;
  readonly href: string;
  readonly has_html: boolean;
  readonly html: string;
}

export interface MbtStartConvValidation {
  readonly valid: boolean;
  readonly has_request_key: boolean;
  readonly has_client_message_id: boolean;
  readonly has_raw_question: boolean;
  readonly has_title: boolean;
  readonly title: string;
  readonly has_space_id: boolean;
  readonly has_label: boolean;
  readonly label: string;
}

export interface MbtStreamTicketValidation {
  readonly valid: boolean;
  readonly ticket: string;
}

export interface MbtSwErrorNormalized {
  readonly code: string;
  readonly stripped_path: string;
}

export interface MbtTailAdmissionDecision {
  readonly decision: string;
  readonly reason: string;
}

export interface MbtTailWindowPlan {
  readonly valid: boolean;
  readonly selected_indices: number[];
  readonly trimmed_for_budget: boolean;
  readonly window_bytes: number;
  readonly tail_sequence: number;
}

export interface MbtWarmPoolBudget {
  readonly max_parked: number;
  readonly idle_ttl_ms: number;
}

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
  readonly currentLastMessageRemoved: boolean;
}

export interface MbtChannelSummarySyncPlan {
  readonly changed: boolean;
  readonly nextMessageCount: number;
  readonly useIncomingUpdatedAt: boolean;
  readonly useIncomingLastMessage: boolean;
  readonly clearLastMessage: boolean;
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
  readonly openingVisible: boolean;
  readonly provisional: boolean;
  readonly awaitingOpeningMemory: boolean;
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
  readonly isRowAction: boolean;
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
  readonly isOlderRegion: boolean;
}

export interface MbtSidecarApplyPlan {
  readonly resolvedSpaceId?: string | undefined;
  readonly applyOpenBundle: boolean;
  readonly applyOlderRegionBundle: boolean;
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

export interface MbtSwitchCompleteInput {
  readonly hasActive: boolean;
  readonly activeChannelId: string;
  readonly targetChannelId: string;
  readonly hasPerf: boolean;
  readonly documentHidden: boolean;
  readonly view: string;
  readonly nowMs: number;
  readonly startedAtMs: number;
}

export interface MbtSwitchCompletePlan {
  readonly shouldClear: boolean;
  readonly shouldReport: boolean;
  readonly visibleMs: number;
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
  readonly recordTiming: boolean;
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

export interface TcbImeEnvelopeDecision {
  readonly next_candidate_text: string;
  readonly next_target_from: number;
  readonly next_target_to: number;
  readonly next_focus_gesture: boolean;
  readonly emit_insert: boolean;
  readonly insert_text: string;
}

export interface TcbLedgerPrep {
  readonly existing_disp: string;
  readonly prev_disp: string;
  readonly predecessor_discarded: boolean;
  readonly higher_seq_settled: boolean;
}

export interface TcbStaleCompletionAnalysis {
  readonly mode: string;
  readonly item_deleted: boolean;
  readonly start_pos: number;
  readonly end_pos: number;
  readonly first_item_matches: boolean;
  readonly trigger_token: string;
  readonly replacement: string;
}

export interface MbtAdminChangeResult {
  readonly hasValue: boolean;
  readonly value: number;
}

export interface MbtAdminPeriodBounds {
  readonly currentStart: number;
  readonly currentEnd: number;
  readonly hasPrevious: boolean;
  readonly prevStart: number;
  readonly prevEnd: number;
  readonly startDay: number;
  readonly endDay: number;
}

export interface MbtChannelStepResult {
  readonly active: boolean;
  readonly mode: string;
  readonly value: number;
  readonly velocity: number;
  readonly target: number;
}

export interface MbtEffectiveShareState {
  readonly publicId?: string | undefined;
  readonly publicSlug?: string | undefined;
  readonly published: boolean;
  readonly mode: string;
}

export interface MbtFormattedWatchUpdate {
  readonly dedupeKey: string;
  readonly shortLabel: string;
  readonly detailLine: string;
  readonly who: string;
  readonly haystack: string;
}

export interface MbtHandoffSurface {
  readonly hasSurface: boolean;
  readonly kind: string;
  readonly id: string;
}

export interface MbtImageKeyframe {
  readonly transform: string;
  readonly hasOpacity: boolean;
  readonly opacity: number;
}

export interface MbtInternalPathTarget {
  readonly matched: boolean;
  readonly spaceKey?: string | undefined;
  readonly channelKey: string;
}

export interface MbtMergeTracePlan {
  readonly replaceIndex: number;
  readonly capLength: number;
}

export interface MbtMotion {
  readonly value: number;
  readonly velocity: number;
}

export interface MbtMotionSample {
  readonly x: number;
  readonly y: number;
  readonly time: number;
}

export interface MbtPhaseSinceResult {
  readonly hasValue: boolean;
  readonly value: number;
}

export interface MbtPoint {
  readonly x: number;
  readonly y: number;
}

export interface MbtPollBatchResult {
  readonly batch: string[];
  readonly nextCursor: number;
}

export interface MbtProofSummaryLabels {
  readonly compactLabel: string;
  readonly fullLabel: string;
}

export interface MbtReleaseVelocityPlan {
  readonly isBurst: boolean;
  readonly dx: number;
  readonly dy: number;
  readonly vx: number;
  readonly vy: number;
}

export interface MbtResourceChangedPlan {
  readonly pollPages: boolean;
  readonly pollWaitingRequests: boolean;
}

export interface MbtRouteChannelTarget {
  readonly found: boolean;
  readonly channelId?: string | undefined;
  readonly routeToken?: string | undefined;
}

export interface MbtSpringTrackInput {
  readonly fromValue: number;
  readonly fromVelocity: number;
  readonly target: number;
  readonly response: number;
  readonly damping: number;
  readonly epsilon: number;
}

export interface MbtSummonLabels {
  readonly agentLabel?: string | undefined;
  readonly machineLabel?: string | undefined;
}

export interface MbtUnwatchReply {
  readonly statusLabel: string;
  readonly reply: string;
}

export interface MbtViewTransform {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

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
  readonly hasAttachedTraces: boolean;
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

export function wsnPlanPendingNavStatus(now: number, requested_at: number, ttl_ms: number, channel_present: boolean): string;

export function wsnPlanBrowserPathPush(current_return_path: string, current_location: string, next_path: string, is_phone: boolean): string;

export function wsnPathnameOnly(path: string): string;

export function wsnAppViewPath(view: string, has_channel: boolean, channel_space_path: string, channel_path: string, has_route_space: boolean, route_space_path: string): string;

export function wsnAppRouteInfo(decoded_segments: readonly string[], legacy_channel_id_raw: string, query_view: string, query_conversation_id_raw: string): MbtAppRouteInfo;

export function wsnConversationViewOpen(view: string): boolean;

export function wsnViewForRouteSegment(value: string): string | undefined;

export function wsnIsAppView(value: string): boolean;

export function wsnDockTabOf(view: string): string;

export function wsnIsFleetView(view: string): boolean;

export function wsnMobileBackState(view: string, channel: boolean, page: boolean, composing: boolean, conversation_over_page_in: boolean): MbtMobileBackState;

export function wnhPlanJumpDelta(target_index: number, current_index: number, entries_len: number): number;

export function wnhPlanScrollRestoreTick(has_scroller: boolean, scroll_height: number, client_height: number, target_scroll_top: number, attempts: number, max_frames: number): MbtNavScrollRestoreTick;

export function wnhSyncOnPopState(state: MbtNavHistoryState, has_entry_id: boolean, entry_id: number, normalized_path: string, inferred_title: string, inferred_kind: string): MbtNavStateUpdate;

export function wnhNavShortcutDirection(key: string, code: string, meta_key: boolean, ctrl_key: boolean, alt_key: boolean, shift_key: boolean, default_prevented: boolean, is_composing: boolean, apple: boolean): string | undefined;

export function wnhUpdateCurrentScrollTop(state: MbtNavHistoryState, raw_scroll_top: number): MbtNavStateUpdate;

export function wnhUpdateCurrentMeta(state: MbtNavHistoryState, title: string, kind: string, has_path: boolean, normalized_meta_path: string): MbtNavStateUpdate;

export function wnhReplace(state: MbtNavHistoryState, normalized_path: string, inferred_title: string, inferred_kind: string, has_meta_title: boolean, meta_title: string, has_meta_kind: boolean, meta_kind: string, preserve_meta: boolean): MbtNavReplaceResult;

export function wnhPush(state: MbtNavHistoryState, normalized_path: string, inferred_title: string, inferred_kind: string, has_meta_title: boolean, meta_title: string, has_meta_kind: boolean, meta_kind: string, max_entries: number): MbtNavPushResult;

export function wnhCreateInitial(normalized_path: string, inferred_title: string, inferred_kind: string, has_meta_title: boolean, meta_title: string, has_meta_kind: boolean, meta_kind: string): MbtNavHistoryState;

export function wnhInferNavEntryMeta(pathname: string, search: string): MbtNavEntryMeta;

export function wnhNavPathBase(normalized_path: string): string;

export function tvmAttachmentCopyLabel(name: string, failed: boolean, copied: boolean): string;

export function tvmReactionReactorsSummary(reactor_identity_ids: readonly string[], reactor_labels: readonly string[], current_user_identity_id: string): string;

export function tvmMessageCopyText(body: string, is_event: boolean, author: string): string;

export function tvmMessageAnchorId(message_id: string): string | undefined;

export function tvmComputeExposedHighWater(entries: readonly MbtExposedSeqEntry[], fallback_channel_id: string): MbtChannelHighWater[];

export function tvmEstimateTimelineRowHeight(recalled: boolean, is_work_activity: boolean, is_folded_or_connector: boolean, github_slip_visible_count: number, body: string, attachment_count: number): number;

export function tvmAssignStableTimelineRowKeys(rows: readonly MbtRowKeyInput[], prev_member_ids: readonly string[], prev_member_keys: readonly string[]): MbtStableRowKeysResult;

export function tvmHasNonTailRowStructureChange(same_channel: boolean, prev_item_ids: readonly string[], next_item_ids: readonly string[]): boolean;

export function tvmResolveNextFirstItemIndex(same_channel: boolean, prev_item_ids: readonly string[], prev_member_keys: readonly readonly string[][], next_item_ids: readonly string[], next_member_keys: readonly readonly string[][], current_first_item_index: number, default_index: number): MbtFirstItemIndexResult;

export function tvmCollectVisibleRowScopes(items: readonly MbtVisibleRowItem[], valid_timeline_ids: readonly string[], max_invocation_ids: number): MbtVisibleRowScopes;

export function tvmSelectPrioritizedScopeIds(all_ids: readonly string[], visible_ids: readonly string[], previous_ids: readonly string[], prefetch_page_size: number, limit: number): string[];

export function tvmHeldScopeReuse(same_channel: boolean, prev_ids: readonly string[], next_ids: readonly string[]): boolean;

export function tvmSelectInvocationPlaceholderIds(entries: readonly MbtPlaceholderRevEntry[]): MbtPlaceholderSelection;

export function tvmCompactInvocationBodyKey(body: string): string;

export function traPlanHoldLayoutDelta(scroll_top: number, content_top: number, held_viewport_doc_top: number): MbtHoldLayoutResult;

export function traPlanUserInput(event_type: string, pointer_buttons: number, now: number, prev_pointer_held: boolean, prev_touch_held: boolean, prev_ios_input_until: number, scrolling_moves_no_rows: boolean, is_prepend: boolean, tail_ms: number): MbtUserInputPlan;

export function traPlanSettleTick(now: number, last_activity_at: number, last_input_at: number, max_ms: number, settle_ms: number, has_content: boolean, layout_delta: number, ios_user_scrolling: boolean, input_needs_paint: boolean): MbtSettleTickPlan;

export function traComputeIdleRecaptureDelay(now: number, ios_input_until: number, pointer_held: boolean, touch_held: boolean, tail_ms: number): number;

export function traComputeHeaderShift(held_viewport_doc_top: number, held_scroll_top: number, current_content_top: number): MbtHeaderShiftResult;

export function traPlanLayoutCorrectionState(correction: number, applied: number, clamped: boolean, hit_bound: boolean, is_prepend: boolean, prev_prepend_corrected: boolean, after_scroll_top: number, prev_held_viewport_doc_top: number): MbtLayoutCorrectionState;

export function traCreditBrowserBottomClamp(scroll_top: number, scroll_height: number, client_height: number, held_scroll_top: number, held_viewport_doc_top: number, scroll_delta: number, layout_delta: number, is_prepend: boolean, user_input_during_prepend: boolean): MbtBottomClampResult;

export function traComputeScrollDeltaOutcome(delta: number, before: number, after: number, scroll_height: number, client_height: number): MbtScrollDeltaOutcome;

export function traSelectAnchorCandidate(root_top: number, root_bottom: number, scroll_top: number, has_focused: boolean, focused_row_id: string, focused_top: number, focused_bottom: number, rows: readonly MbtAnchorRowCandidate[]): MbtAnchorSelection | undefined;

export function prdPlanShowRecentDiff(same_baseline: boolean, has_baseline: boolean, has_initial_current: boolean, initial_current: number, prev_current: number, skip_initial_scroll: boolean): MbtShowRecentDiffPlan;

export function prdPlanViewUpdate(has_baseline: boolean, ready: boolean, hunk_count: number, prev_ready: boolean, doc_changed: boolean, visible: boolean, has_explicit_scroll: boolean, explicit_smooth: boolean, baseline_matches_scrolled: boolean, current: number, prev_sig: string): MbtDiffViewUpdatePlan;

export function prdClampDiffIndex(raw: number, count: number): number;

export function prdPlanTextblockSegments(content_start: number, content_end: number, added_froms: readonly number[], added_tos: readonly number[], added_indices: readonly number[], removed_ats: readonly number[]): MbtTextblockDiffSegment[];

export function prdOverlapsActiveRange(starts: readonly number[], ends: readonly number[], from: number, to: number): boolean;

export function prdComputeScrollTargetTop(container_top: number, container_height: number, target_top: number, target_height: number, target_width: number, scroll_top: number, scroll_height: number, client_height: number): MbtDiffScrollTarget;

export function prdDiffClassFor(kind: string, is_block: boolean, is_current: boolean): string;

export function pomNormalizeSystemMachine(is_online: boolean, is_stalled: boolean, has_working_on: boolean, working_on: number, active_runs: number, has_load_alert: boolean): MbtNormalizedSystemMachine;

export function pomPlanPhoneSummary(has_live_digest: boolean, has_briefing: boolean, call_urgencies: readonly string[], behind: string): MbtPhoneSummaryPlan;

export function pomFindResultAgentIndex(author_kinds: readonly string[]): number;

export function pomVisibleHarnessesCount(total: number, limit: number): MbtVisibleCount;

export function pomFindSuggestedActionsIndex(is_written: readonly boolean[], call_counts: readonly number[]): number;

export function fieBuildSlotKey(edit_page_ids: readonly string[], memory_keys: readonly string[], github_first_keys: readonly string[], connector_group_ids: readonly string[]): string;

export function fiePlanParagraphEmbeds(paragraphs: readonly MbtParagraphEmbedInput[], memory_keys: readonly string[], edit_page_ids_lower: readonly string[], edit_message_ids: readonly string[], edit_anchor_has: readonly boolean[], edit_anchor_block_ids: readonly string[], edit_anchor_excerpts: readonly string[], edit_anchor_has_offset: readonly boolean[], edit_anchor_offsets: readonly number[], github_keys_by_item: readonly readonly string[][], conn_providers_by_item: readonly readonly string[][], conn_urls_by_item: readonly readonly string[][]): MbtParagraphEmbedPlan;

export function fieCollapsePlainText(raw: string): string;

export function fieExtractTextEmbedRefs(body: string, include_connector_refs: boolean): MbtExtractedTextEmbedRefs;

export function fieParseGitHubRunMessageId(message_id: string): string | undefined;

export function fieParseGitHubWorkflowRunUrlKey(url: string): string | undefined;

export function fieParseGitHubPullRequestUrlKey(url: string): string | undefined;

export function fieNormalizeEmbedUrl(raw: string): string | undefined;

export function fieParseConnectorEmbedCode(text: string): string | undefined;

export function fieParseConnectorEmbedHref(href: string): string | undefined;

export function cobcPlanDiskOpenBundleAdmission(admit_channel_metadata: boolean, admit_window_sidecars: boolean, admit_immutable_revisions: boolean, admit_page_documents: boolean, has_linked_pages: boolean, has_memory_cursor_trail: boolean, has_page_summaries: boolean, has_evaluation_traces: boolean, has_page_edits: boolean, has_agent_launches: boolean, has_page_documents: boolean, has_page_revisions: boolean): MbtDiskBundleAdmissionPlan;

export function cobcPlanPersistedBundleRefs(link_page_ids: readonly string[], link_needs_doc: readonly boolean[], trail_page_ids: readonly string[], trail_needs_doc: readonly boolean[], edit_page_ids: readonly string[], edit_rev_page_ids: readonly string[], edit_revs: readonly number[], msg_page_ids: readonly string[], msg_needs_doc: readonly boolean[], max_revs: number): MbtPersistedBundleRefsPlan;

export function cobcPlanMissingEmbedPageIds(candidate_page_ids: readonly string[], cached_page_ids: readonly string[], max_count: number): string[];

export function cobcPlanPrefetchEditSnapshots(candidate_page_ids: readonly string[], candidate_revisions: readonly number[], cached_keys: readonly string[], max_count: number): MbtPageRevRef[];

export function cobcPlanReadBundledPageEdits(now: number, unversioned_ttl_ms: number, versioned_ttl_ms: number, cached_received_at: number, cached_has_rev: boolean, cached_rev: number, cached_message_ids: readonly string[], cached_edit_message_ids: readonly string[], requested_message_ids: readonly string[], expected_has_rev: boolean, expected_rev: number): MbtReadBundledPageEditsPlan;

export function cobcCanReadBundledLaunches(now: number, ttl_ms: number, received_at: number, cached_source_ids: readonly string[], requested_source_ids: readonly string[]): boolean;

export function cobcPlanPageEditsQueryAction(after_channel: readonly string[], has_normalized_rev: boolean, normalized_rev: number, covered_ids: readonly string[]): MbtPageEditsQueryAction;

export function cobcPlanBundledPageEditsSeed(now: number, unversioned_ttl_ms: number, versioned_ttl_ms: number, has_existing: boolean, existing_received_at: number, existing_has_rev: boolean, existing_rev: number, existing_message_ids: readonly string[], incoming_has_rev: boolean, incoming_rev: number, incoming_message_ids: readonly string[]): MbtBundledPageEditsSeedPlan;

export function cobcPlanBundledLaunchesUpdate(now: number, ttl_ms: number, has_existing: boolean, existing_received_at: number, existing_has_rev: boolean, existing_rev: number, existing_source_ids: readonly string[], incoming_has_rev: boolean, incoming_rev: number, incoming_source_ids: readonly string[]): MbtBundledLaunchesPlan;

export function cobcMergeUniqueStrings(prev: readonly string[], next: readonly string[]): string[];

export function cobcMergeKeyedOrder(prev_keys: readonly string[], next_keys: readonly string[]): MbtMergeKeyedItem[];

export function cobcParsePageRevisionKey(key: string, doc_page_id: string, doc_head_revision: number): MbtParsedPageRevKey;

export function cobcNormalizeContentRevision(has_value: boolean, value: number): MbtOptionalSafeInt;

export function cobcShouldRecordSidecarRevision(has_held: boolean, held_rev: number, incoming_rev: number): boolean;

export function cobcCanApplySidecars(has_held: boolean, held_rev: number, has_incoming: boolean, incoming_rev: number): boolean;

export function cobcBundledPageEditsTtlMs(has_revision: boolean, versioned_ttl_ms: number, unversioned_ttl_ms: number): number;

export function cobcAdvanceOpeningFrameVisit(prev_channel_id: string | undefined, prev_visit_id: number, prev_was_provisional: boolean, prev_has_head: boolean, prev_head: number, prev_has_rev: boolean, prev_rev: number, channel_id: string | undefined, is_provisional: boolean, live_has_head: boolean, live_head: number, live_has_rev: boolean, live_rev: number): MbtOpeningFrameVisitNext;

export function chbPlanCompactOrder(ids: readonly string[], pinned_id: string, cached_ats: readonly number[], msg_counts: readonly number[], max_channels: number, max_messages: number): MbtCompactChannelAction[];

export function chbPlanSettleFlush(has_change: boolean, is_saving: boolean, has_op_id: boolean, op_id: string, change_flush_id: string, has_failure: boolean, has_saved: boolean, change_recalled: boolean, saved_recalled: boolean, rebased_matches_saved: boolean): string;

export function chbCanProjectFlush(has_row: boolean, recalled_or_deleted: boolean, has_row_ver: boolean, row_ver: number, version: number, same_body: boolean): boolean;

export function chbPlanInvalidate(has_held: boolean, removal_has_rev: boolean, removal_rev: number, held_has_floor: boolean, held_floor: number, remaining_len: number, held_has_older: boolean): MbtInvalidatePlan;

export function chbPlanSocketUpdate(has_held: boolean, same_channel: boolean, held_has_floor: boolean, held_floor: number, held_has_rev: boolean, held_rev: number, incoming_has_rev: boolean, incoming_rev: number, has_edit: boolean, has_prior: boolean, same_body: boolean): MbtSocketUpdatePlan;

export function chbPlanWarmPage(has_held: boolean, held_provisional: boolean, held_has_rev: boolean, held_rev: number, held_head_seq: number, incoming_has_rev: boolean, incoming_rev: number, incoming_head_seq: number): string;

export function chbPlanApplyPage(has_held: boolean, held_has_floor: boolean, held_has_rev: boolean, held_rev: number, held_provisional: boolean, is_rebuild: boolean, has_content_rev: boolean, content_rev: number, has_history_head_seq: boolean, history_head_seq: number, newest_msg_seq: number, has_coverage: boolean, coverage_head: number, coverage_catalog: number): MbtApplyPagePlan;

export function chbPlanCommitMeta(has_held: boolean, held_has_rev: boolean, held_rev: number, held_has_pending: boolean, held_pending: number, held_has_older: boolean, held_has_head_seq: boolean, held_head_seq: number, held_older_unverified: boolean, held_provisional: boolean, held_has_prov_rev: boolean, held_prov_rev: number, is_replace: boolean, has_opt_older: boolean, opt_older: boolean, opt_rev_kind: number, opt_rev: number, has_opt_pending: boolean, opt_pending: number, has_opt_head_seq: boolean, opt_head_seq: number, has_opt_unverified: boolean, opt_unverified: boolean, opt_prov_kind: number, has_opt_prov_rev: boolean, opt_prov_rev: number, same_cursor: boolean, rows_unchanged: boolean): MbtHistoryBookCommitPlan;

export function chbCanAcceptDelta(held_has_pending: boolean, held_has_rev: boolean, held_rev: number, base_has_rev: boolean, base_rev: number, page_has_rev: boolean, page_rev: number): boolean;

export function chbHistoryRevisionFloor(has_content_rev: boolean, content_rev: number, has_pending_rev: boolean, pending_rev: number): MbtOptionalSafeInt;

export function chResolveAppliedChannelHasOlder(has_held_older: boolean, held_has_older: boolean, incoming_has_older: boolean, has_held_rev: boolean, held_rev: number, has_inc_rev: boolean, inc_rev: number, has_held_cursor: boolean, held_cursor_pos: string, held_cursor_id: string, has_inc_cursor_id: boolean, inc_cursor_pos: string, inc_cursor_id: string, held_contains_inc_boundary: boolean): boolean;

export function chPlanWithHeldJudgments(recall_winner: string, incoming_is_older_edit: boolean, held_has_moved_at: boolean, incoming_has_moved_at: boolean, held_has_pos: boolean, inc_has_pos: boolean, held_has_parent: boolean, inc_has_parent: boolean, held_has_after: boolean, inc_has_after: boolean, held_has_cmd: boolean, inc_has_cmd: boolean, held_has_qstate: boolean, inc_has_qstate: boolean, held_has_ann: boolean, inc_has_ann: boolean, held_has_att: boolean, inc_has_att: boolean, held_att_nonempty: boolean, inc_att_empty_array: boolean, inc_ver_lte_held_ver: boolean, held_has_prev_body_str: boolean, inc_has_prev_body: boolean, both_body_str_equal: boolean, held_prev_differs_from_inc_body: boolean): MbtHeldJudgmentsPlan;

export function chPlanEditedHistoryMessage(held_recalled_or_deleted: boolean, edit_has_moved_at: boolean, edit_moved_at: string, held_moved_at: string, edit_edited_at: string, held_edited_at: string, edit_timestamp_valid: boolean, has_held_version: boolean, held_version: number, has_incoming_version: boolean, incoming_version: number, can_apply_edit_by_time: boolean, same_human_editor: boolean, held_has_prev_body: boolean, held_prev_body_differs_from_edit: boolean, edit_has_prev_body: boolean, edit_prev_body_differs_from_edit: boolean, held_has_body: boolean, edit_has_body: boolean, held_body_differs_from_edit: boolean): MbtEditedHistoryPlan;

export function chResolveIncrementalCatchUpWatermark(has_confirmed: boolean, confirmed_head: number, has_gap: boolean, manifest_gap: number, sparse_tail: boolean, force_refresh: boolean, tail_contiguous: boolean): MbtOptionalSafeInt;

export function chResolveEffectivePresentedHead(presented_head: number, has_confirmed: boolean, confirmed_head: number): number;

export function chHistoryPageProvesSequenceHead(has_more: boolean, has_after_seq: boolean, has_before_seq: boolean, has_before_pos: boolean, has_before: boolean): boolean;

export function chPickPositionCursor(has_left: boolean, left_pos: string, left_id: string, has_right: boolean, right_pos: string, right_id: string, sign: number): number;

export function chEarliestPositionCursorIndex(positions: readonly string[], message_ids: readonly string[]): number;

export function chComparePositionCursors(left_pos: string, left_id: string, right_pos: string, right_id: string): number;

export function chSamePositionCursor(has_left: boolean, left_pos: string, left_has_id: boolean, left_id: string, has_right: boolean, right_pos: string, right_has_id: boolean, right_id: string): boolean;

export function chClassifyTimestampBucket(msg_year: number, msg_month: number, msg_day: number, ref_year: number, ref_month: number, ref_day: number): string;

export function chCalendarDayNumber(year: number, month: number, day: number): number;

export function ccrPlanCommitResolve(has_held: boolean, held_generation: number, generation: number, fresh: boolean, committed_size: number, max_size: number): MbtCommitResolvePlan;

export function ccrPlanResolveChunks(unknown_ids: readonly string[], limit: number): readonly string[][];

export function ccrPlanMessageQueryMoves(messages: readonly MbtCatalogMessageEvent[], listed_ids: readonly string[], listed_own_activity_at: readonly string[], initial_first_id: string, is_flat: boolean, is_conversations: boolean, has_pages: boolean, awaited_ids: readonly string[], fallback_channel_ids: readonly string[], fallback_in_list: readonly boolean[], fallback_activity_at: readonly string[]): MbtCatalogMessageMovePlan;

export function ccrInConversationList(channel_space_id: string, space_id: string, has_intake_of: boolean, intake_of_is_string: boolean, intake_of: string, has_viewer: boolean, viewer_id: string): boolean;

export function ccrIsConversationList(seg6: string, seg7: string, seg8_is_null: boolean, seg9: string): boolean;

export function ccrIsSearchCatalogQuery(seg5: string, seg6: string): boolean;

export function ccrPlanObserveRevision(revision: number, current_watermark: number, has_source: boolean, prev_stale_refetch: number, is_source_search: boolean): MbtObserveRevisionPlan;

export function ccrQueryCatalogRevision(page_revisions: readonly number[]): number;

export function ccrCoalesceCatalogChanges(details: readonly MbtCatalogChangeDetail[]): MbtCatalogChangeDetail[];

export function ccrNextCatalogLeases(held_key: string, held_session: string, held_space_ids: readonly string[], held_lease_ids: readonly number[], session: string, space_ids: readonly string[], serial_start: number): MbtCatalogLeasesPlan;

export function atodPickNewestOrderWatermark(stream_ids: readonly string[], sequences: readonly number[], has_prior: boolean, prior_stream_id: string, prior_sequence: number): MbtOrderWatermarkResult;

export function atodBoundedHttpFailureCode(has_code: boolean, raw_code: string, status: number): string;

export function atodOlderPageErrorCopy(phase: string, reason: string): string;

export function atodHoldReadThroughFailure(has_prev: boolean, prev_phase: string, prev_complete: boolean, prev_has_stale_since: boolean, prev_stale_since: number, next_phase: string, next_reason: string, now: number, grace_ms: number): MbtHeldTraceFailure;

export function atodStatusCopy(phase: string, complete: boolean, has_next_cursor: boolean, has_stale_since: boolean, reason: string): MbtTraceStatusCopy | undefined;

export function atodMergeHistoryResponsesPlan(requested_ids: readonly string[], resp_instance_ids: readonly string[], resp_availabilities: readonly string[], resp_completes: readonly boolean[], resp_event_ids: readonly readonly string[][]): MbtMergedTracePlan;

export function atodValidateResponseEnvelope(expected_instance_id: string, limit: number, is_plain_record: boolean, availability: string, complete_is_bool: boolean, complete: boolean, cursor_is_null: boolean, events_is_array: boolean, events_len: number, reason_valid: boolean, has_next_cursor: boolean, next_cursor_is_string: boolean, next_cursor: string): MbtTraceEnvelopeResult;

export function atodValidateBootstrapConfig(limit: number, head_limit: number, wait_ms: number, concurrency: number, timeout_ms: number): string | undefined;

export function atodPlanHistoryRequests(candidates: readonly string[], max_instances: number): MbtTraceRequestPlan;

export function atodBoundedReason(has_value: boolean, is_string: boolean, value: string): MbtBoundedReasonResult;

export function atodIsExactInstanceId(value: string): boolean;

export function atodLiveSyncDelayMs(held: boolean, failed: boolean, refresh_interval_ms: number, prev_failures: number): MbtLiveSyncDelayResult;

export function wceReconcileOffscreenPulses(input_json: string): string;

export function wceDiffRecentOffscreenRows(input_json: string): string;

export function wcePartitionSignature(input_json: string): string;

export function wceMeasureBlockSide(input_json: string): string;

export function wceShouldReportPresence(verb: string, block_id: string, object_name: string, has_prev: boolean, prev_key: string, prev_at: number, now: number): string;

export function wceParseTransformOffset(transform: string): string;

export function misSegmentMessageInteraction(input_json: string): string;

export function mcePlanAgentCommandCompletion(input_json: string): string;

export function mceFindUniqueInstanceTargetIndex(mention_keys: readonly string[], target_key: string): number;

export function mceFindMentionAgentIndex(agent_name_keys: readonly string[], agent_is_local: readonly boolean[], target_key: string): number;

export function mcePlanChannelTargetEntries(input_json: string): string;

export function mceNormalizeCandidateAction(action: string): string;

export function lbnvPlanCodeBlockSync(input_json: string): string;

export function lbnvPlanImageRender(input_json: string): string;

export function lbnvIsAttachmentPictureRow(node_type: string, child_kinds: readonly string[]): boolean;

export function lbnvNormalizeCodeLanguage(raw_info: string): string;

export function lbnvAttachmentIdFromSrc(src: string, is_channel_hash: boolean): string;

export function ivcPlanKeyDownAction(key: string): string;

export function ivcPlanWheelAction(input_json: string): string;

export function ivcPlanTapAction(input_json: string): string;

export function ivcPlanDismissStep(from_x: number, from_y: number, from_scale: number, dx: number, dy: number, viewport_height: number): string;

export function ivcPlanPressTransition(dx: number, dy: number, pointer_type: string, scale: number, zoomed_scale: number): string;

export function ivcPlanNavigate(closing: boolean, count: number, active_index: number, direction: number, has_pending: boolean, pending_elapsed_ms: number): string;

export function ivcPlanCloseTransition(input_json: string): string;

export function ivcPlanOpenTransition(input_json: string): string;

export function ivcPlanRenderDiff(input_json: string): string;

export function ivcPlanSpringAlreadyThere(scale: number, x: number, y: number, t_scale: number, t_x: number, t_y: number, vs: number, vx: number, vy: number, eps_scale: number, eps_pos: number): boolean;

export function ivcPlanWillChange(input_json: string): string;

export function hrExtractNornRequestRef(message_id: string, annotation_id: string): string;

export function hrPlanFocusChannelSource(selected_id: string, requested_live_id: string, route_view: string, route_channel_key: string, route_legacy_id: string, route_conversation_key: string): string;

export function hrPlanMessageUpdated(input_json: string): string;

export function hrPlanRegistrationQuotaRefetch(patched_any: boolean, view: string): string;

export function hrPlanSpaceMembershipEffects(input_json: string): string;

export function hrPlanHistoryCommitWatermark(input_json: string): string;

export function hrPlanChannelHistoryGate(input_json: string): string;

export function hrEventsAffectShell(view: string, event_types: readonly string[]): boolean;

export function hrPlanChannelUpdatedEffects(input_json: string): string;

export function hrClassifyPacketFrame(claimed_type: string, catalog_valid: boolean, workspace_valid: boolean): string;

export function fsdIsTransferable(has_cut_markdown: boolean, single_row_attachment_grid: boolean, cut: boolean, is_range: boolean, includes_media: boolean, recalls_with_attachments: boolean): boolean;

export function fsdShouldDeleteSliceAttachments(has_attachments: boolean, all_inline: boolean, grid_touched: boolean, body_empty_trimmed: boolean, start_offset: number, end_offset: number, body_len: number): boolean;

export function fsdPlanKeyDown(input_json: string): string;

export function fsdPlanCrossSelection(input_json: string): string;

export function fsdRowCoversUnderWordsGrid(row_index: number, start_row: number, end_row: number, start_offset: number, start_body_len: number, start_in_grid: boolean, end_in_grid: boolean, single_row_grid: boolean): boolean;

export function fsdIsBackwardsSelection(anchor_row: number, anchor_offset: number, focus_row: number, focus_offset: number): boolean;

export function fsdRestoreGesturePlan(input_json: string): string;

export function fsdResolveRowMessageId(body_attr: string, timeline_row_id: string): string;

export function fcfPlanLayout(input_json: string): string;

export function fcfDecideMobileInlineRow(input_json: string): string;

export function fcfResolveDesktopMarginMode(row_right: number, outer_right: number, gap: number): string;

export function fcfComputeFlagLimits(widths: readonly number[], has_prev: readonly boolean[], prev_limits: readonly number[], avail_width: number, gap: number): number[];

export function fcfParsePixelLimit(raw: string): number;

export function cvcShouldFallbackSpeakToContext(status: string, raw_error: string, is_opening: boolean, conversation_started: boolean): string;

export function cvcPlanContextBatch(pending_role: string, next_role: string, pending_chars: number, added_chars: number, max_chars: number): string;

export function cvcPlanOpeningReminderTick(input_json: string): string;

export function cvcPlanSidebandOutcome(input_json: string): string;

export function cvcPlanServerEvent(kind: string, peer_connected: boolean): string;

export function cvcPlanDisconnectState(conn_state: string, ice_state: string): string;

export function cvcIsPeerFailed(conn_state: string, ice_state: string): boolean;

export function cvcIsPeerConnected(dc_state: string, conn_state: string, ice_state: string): boolean;

export function cvcBuildMachineCandidates(input_json: string): string;

export function cvcBuildPatchMessagePayload(input_json: string): string;

export function cvcBuildSendMessagePayload(input_json: string): string;

export function cvcPlanCatalogError(raw_error: string, machine_name: string): string;

export function cvcParseEntityVersion(has_msg: boolean, msg_v: number, has_root: boolean, root_v: number): number;

export function cvcStartsConversation(kind: string): boolean;

export function ccpPlanCatalogPageDiff(input_json: string): string;

export function ccpPlanCatalogChangeTargets(detail_space_id: string, reader_space_ids: readonly string[], loaded_space_ids: readonly string[]): string[];

export function ccpPlanRouteOutcome(input_json: string): string;

export function ccpPlanRouteResolve(input_json: string): string;

export function ccpDedupResolveIds(ids: readonly string[], limit: number): string[];

export function ccpPlanLoadAction(input_json: string): string;

export function ccpPlanQueryCacheEvent(input_json: string): string;

export function ccpIsRevokedStatus(status: number): boolean;

export function cbyComputeRecoveryDeltas(input_json: string): string;

export function cbyPlanNoticeTransition(input_json: string): string;

export function cbyPlanTicketValidation(input_json: string): string;

export function cbyPlanCloseDecision(destroyed: boolean, draining: boolean, code: number, lineage_reset_code: number, has_synced_once: boolean): string;

export function cbyCanTransmitSync(destroyed: boolean, draining: boolean, fallback: boolean, awaiting_epoch: boolean, composing: boolean): boolean;

export function cbyFallbackReason(has_status: boolean, status: number, error_message: string): string;

export function capPlanCursorPlacements(input_json: string): string;

export function wcReconcileEvictions(current_evicted: readonly string[], has_prev_ids: boolean, prev_ids: readonly string[], next_ids: readonly string[]): MbtEvictionReconcileResult;

export function wcSortOffscreenItems(items: readonly MbtOffscreenSortEntry[]): number[];

export function wcLayoutOffscreenCursorOffsets(entries: readonly MbtLayoutCursorEntry[], available_width: number, gap: number): MbtLayoutCursorResult;

export function wcResolveRecentOffscreenActor(input: MbtOffscreenActorInput): MbtResolvedOffscreenActor | undefined;

export function wcFormatElapsed(since: number, now: number): string;

export function wcMapRawRangeToRendered(raw_text: string, rendered_text: string, raw_start: number, raw_end: number): MbtInkRange;

export function wcAssignCursorColors(records: readonly MbtCursorColorInput[]): MbtCursorColorEntry[];

export function wcResolveCursorColor(actor_key: string, actor_name: string): string;

export function wcResolveActorDisplayName(resolved_name: string, actor_name: string, actor_id: string, is_user: boolean): string;

export function wcCleanActorName(value: string): string | undefined;

export function wcIsOpaqueActorId(value: string): boolean;

export function wcFormatAction(verb: string, object_text: string, waiting_kind: string, waiting_id: string, current_user_id: string): string;

export function wcIsWaitingOnViewer(verb: string, waiting_kind: string, waiting_id: string, current_user_id: string): boolean;

export function mcResolveAppArgumentStep(argument_tail: string, schemas: readonly MbtAppArgSchemaStep[]): MbtAppArgResolveResult;

export function mcParseMentionQuery(query: string): MbtMentionQueryParse;

export function mcSortChannelTargetIndices(items: readonly MbtTargetSortItem[]): number[];

export function mcIsLocalAgentCandidate(local_machine_keys: readonly string[], has_instance: boolean, instance_machine_id: string, has_agent: boolean, agent_machine_id: string): boolean;

export function mcAgentInstanceMentionLabel(agent_name: string, channel_instance_id: string, label: string): string;

export function mcInstanceEffortOptions(sources: readonly MbtModelEffortSource[]): MbtEffortOption[];

export function mcInstanceCommandOptions(agent_type: string, capabilities: readonly string[], advertised: readonly MbtAdvertisedCommand[], schema_nodes: readonly MbtSchemaCommandNode[], has_models: boolean, has_efforts: boolean): MbtInstanceCommandOption[];

export function mcAgentSupportsGoalControl(capabilities: readonly string[], control: string): boolean;

export function mcAgentSupportsGoalCommand(agent_type: string, capabilities: readonly string[]): boolean;

export function mcAdvertisedInstanceCommands(raw_commands: readonly MbtRawInstanceCommand[], has_parameters_field: boolean, param_count: number, has_fast_param: boolean): MbtAdvertisedCommand[];

export function mcAppCompletionCacheKey(space_id: string, channel_id: string, provider_id: string, source: string, parent: string): string;

export function mcParseAppMentions(draft: string, apps: readonly MbtAppConnectorInput[]): MbtParsedAppMention[];

export function mcGroupedMentionCandidates(candidates: readonly MbtGroupCandidateInput[], limit_per_kind: number, expanded_kinds: readonly string[], has_open_kinds: boolean, open_kinds: readonly string[]): MbtMentionSectionPlan[];

export function mcFilterMentionCandidates(candidates: readonly MbtFilterCandidateInput[], query: string, has_limit: boolean, limit: number): number[];

export function mcCompleteMention(draft: string, start: number, token_end: number, mention_text: string, separator: string): MbtCompleteMentionResult;

export function mcBuildActiveMention(draft: string, cursor: number, at: number): MbtActiveMention | undefined;

export function mcLastMentionAtIndex(draft: string, cursor: number): number;

export function mcLocalMentionContextFromDaemon(daemons: readonly MbtMentionDaemonInput[], has_desktop: boolean, desktop_machine_id: string, desktop_host_id: string, desktop_host_name: string): MbtMentionLocalContext | undefined;

export function mcConnectorCompletionRecovery(message: string): string | undefined;

export function mcConnectorCompletionErrorMessage(message: string): string;

export function mcIsComposableAgentMentionName(value: string): boolean;

export function mcMentionToken(value: string): string;

export function carPlanProseAbsorption(rows: readonly MbtAbsorptionRowInput[]): MbtAbsorptionPlan;

export function carCoalesceContiguousAppFacts(items: readonly MbtAppFactRowInput[]): MbtCoalescedRowGroup[];

export function carPlanPass2Assembly(row_count: number, decisions: readonly MbtTraceDecisionInput[]): MbtPass2OutputSlot[];

export function carPlanConversationPass1(items: readonly MbtPass1Item[]): MbtPass1Plan;

export function carCollectAbsorbedFailureAlerts(items: readonly MbtAlertScanItem[], anchored_ids: readonly string[], run_id_keys_per_item: readonly readonly string[][]): MbtFailureAlertPlan;

export function carCollectOwnedNornCards(items: readonly MbtNornCardScanItem[], anchored_ids: readonly string[]): MbtOwnedNornCardPlan;

export function carCollectAnchoredReplyTargets(items: readonly MbtAnchorScanItem[], ignored_indices: readonly number[]): string[];

export function carCollectConnectorReceipts(items: readonly MbtReceiptPrepassItem[]): MbtConnectorReceiptPlan;

export function carSameTurn(previous: MbtTurnCompatItem, item: MbtTurnCompatItem): boolean;

export function carActorKey(sender_id: string, sender_kind: string, sender_instance_id: string): string;

export function carWorkflowRunIdKeyFromUrl(url: string): string;

export function carParseLegacyGitHubCiAlertBody(body: string): MbtGitHubCiAlertFact | undefined;

export function capResolveBlockCursorAssignment(agent_slots: readonly MbtBlockCursorSlotInput[], human_reading_flags: readonly boolean[], row_writing: boolean, row_sender_instance_id: string): MbtBlockCursorAssignmentPlan;

export function capSelectProjectedRowCursors(row_id: string, host_row_id: string, inside_fold: boolean): boolean;

export function capPlanVisibleRows(rows: readonly MbtVisibleRowInput[]): MbtVisibleRowAction[];

export function capAgentVerbText(active: boolean, verb: string, object_text: string, waiting_kind: string, waiting_id: string, current_user_id: string, is_comment_thread: boolean): string;

export function capResolveAgentDisplayLabel(directory_name: string, online_agent_name: string, online_channel_instance_id: string, online_label: string, record_actor_name: string): string;

export function capAggregateEvalTraces(traces: readonly MbtEvalTraceInput[], legacy_work: readonly MbtPersistedWorkRef[]): MbtEvalTraceAggregationResult;

export function capIndexTimelineHosts(rows: readonly MbtHostIndexRowInput[]): MbtHostIndexResult;

export function capFilterTimelineForAttention(items: readonly MbtTimelineFilterItem[], hosted_threads: readonly MbtHostedThreadInput[], hosted_message_ids: readonly string[]): MbtFilterTimelineResult;

export function buildTraceStatusFallback(status: string, activity: string): string;

export function buildChannelMessageTraceStream(messages: readonly MbtChannelTraceMessage[], target: MbtTraceTarget, has_since: boolean, since_ms: number): string;

export function buildAgentTraceResult(events: readonly MbtRawTraceEvent[], has_trace_order: boolean): MbtTraceBuildResult;

export function tcbClampPinnedCompletionRange(doc_size: number, start_pos: number, end_pos: number): PinnedCompletionClamp;

export function tcbPlanNativeCommitTimer(phase: string, token_matches: boolean, has_applied: boolean, applied_seq: number, candidate_seq: number): boolean;

export function tcbPlanInputSettledConfirm(has_token: boolean, token_matches: boolean, is_trusted: boolean, is_same_dom: boolean, input_type: string, data: string, candidate_text: string): boolean;

export function tcbPlanTextInputAck(is_trusted: boolean, is_same_dom: boolean, phase: string, data: string, candidate_text: string): boolean;

export function tcbPlanPendingInputIdentity(phase: string, session_id: number, update_seq: number, has_session_tx: boolean, session_tx: number, has_env: boolean, env_default_prevented: boolean, env_tx_token: number): PendingInputIdentityPlan;

export function tcbPlanVerifyDomBatch(observed_dom_text: string, auth_text: string, has_env: boolean, default_prevented: boolean, already_applied: boolean, idempotent_skip: boolean, pre_edit_text: string, sel_start: number, sel_end: number, insert_str: string): VerifyDomBatchPlan;

export function tcbPlanKeyDownEnvelope(meta_key: boolean, ctrl_key: boolean, key: string, is_composing: boolean, phase: string): KeyDownEnvelopePlan;

export function tcbPlanBeforeInputEnvelope(phase: string, is_composing: boolean, is_trusted: boolean, input_type: string, data: string, dom_text: string, auth_text: string): BeforeInputEnvelopePlan;

export function tcbPlanImeInsertEffect(has_session_tx_token: boolean, session_tx_token: number, next_dom_tx_token: number, has_applied: boolean, applied_update_seq: number, applied_from: number, applied_to: number, ime_update_seq: number, effect_from: number, effect_to: number): ImeInsertEffectPlan;

export function tcbPlanImeStateTransition(prev_session_id: number, prev_candidate: string, next_phase: string, next_session_id: number, next_candidate: string, prev_update_seq: number, has_prev_tx_token: boolean, prev_tx_token: number, next_dom_tx_token: number): ImeTransitionPlan;

export function tcbResolveLiveAnchorRebase(mode: string, anchor_intact: boolean, mapped_from: number, mapped_to: number, prev_text: string, next_text: string, prev_from: number): LiveAnchorRebaseResult;

export function tcbPlanLiveAnchorRebasePrecheck(start_deleted: boolean, end_deleted: boolean, start_pos: number, end_pos: number, flat_mapped_from: number, flat_mapped_to: number, prev_slice: string, next_slice: string, prev_text: string, next_text: string, prev_from: number, prev_to: number): LiveAnchorRebasePrecheck;

export function tcbHasLineBreak(text: string): boolean;

export function tcbShouldTagCompositionIdentity(has_composition_meta: boolean, input_type: string, has_active_ime: boolean, is_composing: boolean): boolean;

export function tcbPlanNonInsertDictationSpan(input_type: string, has_data: boolean, data: string, pre_edit_text: string, next_text: string, flat_from: number, flat_to: number, has_dictation_span: boolean, span_start: number, span_end: number): DictationUpdatePlan;

export function tcbVerifyInsertTextGuard(pre_edit_text: string, observed_doc_text: string, data: string, flat_from: number, flat_to: number, sel_from: number, sel_to: number, doc_content_size: number, has_explicit_range: boolean, is_composing: boolean, from_keydown: boolean, has_dictation_span: boolean, dictation_span_start: number, dictation_span_end: number): InsertTextTamperPlan;

export function tcbPlanTrustedEventGuard(event_type: string, has_pending: boolean, pending_event_type: string, before_input_consumed: boolean, event_is_composing: boolean): TrustedEventGuardPlan;

export function tcbPlanBeforeInputGuard(input_type: string, prev_event_type: string, has_dictation_span: boolean): BeforeInputGuardPlan;

export function tcbPlanTokenPinApply(has_prev: boolean, prev_id: number, prev_from: number, prev_to: number, prev_expected: string, prev_deleted: boolean, prev_first_matches: boolean, meta_kind: string, meta_from: number, meta_to: number, meta_expected: string, next_seq: number, doc_changed: boolean, start_deleted: boolean, start_pos: number, end_deleted: boolean, end_pos: number, first_char_end_deleted: boolean, first_char_end_pos: number, first_char_now: string): TokenPinApplyResult;

export function tcbMatchesNativeDeletionText(pre_edit_text: string, after_doc_text: string, delete_start: number): boolean;

export function matchBoundedDictationReplacementStart(pre_edit_text: string, flat_from: number, flat_to: number, min_replace_start: number, data: string, observed: string): BoundedDictationMatch;

export function mapCaretAcrossWholeDocDiff(prev_text: string, next_text: string, pos: number): number;

export function mapSpanAcrossWholeDocDiff(prev_text: string, next_text: string, span_start: number, span_end: number, span_text: string): MappedSpanResult;

export function computeWholeDocDiffBounds(prev_text: string, next_text: string): WholeDocDiffBounds;

export function tailHasPageBundleRefs(has_space_id: boolean, doc_id_count: number, rev_ref_count: number): boolean;

export function tailPlanCandidateAdmissionAction(decision: string, has_existing: boolean, existing_provisional: boolean): string;

export function tailPlanCatalogSyncAction(live_channels_len: number, has_authoritative: boolean, has_requested_space: boolean, requested_space_len: number, cached_catalog_len: number): string;

export function tailPlanEvictCachedChannel(channel_id: string, explicit_space_id: string, cached_channel_ids: readonly string[], cached_space_ids: readonly string[]): EvictCachedChannelPlan;

export function tailPlanPostHydrationUi(hydrated: boolean, selected_channel_id: string, history_channel_id: string, selected_is_provisional: boolean, selected_message_count: number): PostHydrationUiPlan;

export function tailPlanCommitHydratedGuard(has_current_held: boolean, current_held_provisional: boolean, active_user_id: string, target_user_id: string, has_current_channel: boolean, has_current_rev: boolean, current_rev: number, entry_rev: number, has_catalog_head_seq: boolean, catalog_head_seq: number, entry_tail_seq: number): CommitHydratedGuardPlan;

export function tailPlanStaleStampInvalidations(stamp_channel_ids: readonly string[], stamp_revs: readonly number[], has_resolved_channel: readonly boolean[], has_resolved_rev: readonly boolean[], resolved_revs: readonly number[]): string[];

export function tailPlanOutgoingUpsertMerge(existing_ids: readonly string[], existing_statuses: readonly string[], existing_errors: readonly string[], existing_has_attachments: readonly boolean[], incoming_id: string, incoming_status: string, incoming_error: string): OutgoingUpsertMergePlan;

export function tailFilterNewPeerOutgoingIndices(incoming_user_ids: readonly string[], incoming_client_ids: readonly string[], target_user_id: string, confirmed_ids: readonly string[], existing_ids: readonly string[]): number[];

export function tailShouldApplyPeerSnapshotMessages(local_has_rev: boolean, local_rev: number, peer_has_rev: boolean, peer_rev: number, message_count: number): boolean;

export function tailSelectSnapshotPreloadIndices(channel_ids: readonly string[], cached_ats: readonly number[], eligible: readonly boolean[], current_selected_id: string, max_count: number): number[];

export function tailComputeMaxSequence(sequences: readonly number[]): number;

export function tailPlanPreAuthReset(has_prev_store: boolean, prev_user_id: string, next_user_id: string, last_catalog_user_id: string): PreAuthResetPlan;

export function tailPlanRender1Boot(has_mobile_fixture: boolean, has_window: boolean, sync_user_id: string, selected_channel_id: string, opening_channel_id: string, resolved_opening_id: string, prev_boot_key: string, in_history_book: boolean): Render1BootPlan;

export function tailPlanSyncStartupBoot(has_mobile_fixture: boolean, has_window: boolean, view: string, sync_user_id: string, opening_channel_id: string, catalog_ids: readonly string[], resolved_opening_id: string): SyncStartupBootPlan;

export function viewPlanCrdtFlushConfirmed(op_id: string, inline_flush_id: string, has_in_flight_flush: boolean, has_user_doc_change: boolean): CrdtFlushConfirmedPlan;

export function viewPlanCrdtClosedAction(has_access_error: boolean, persistent_edit: boolean): string;

export function viewPlanMentionMenuRoute(completion_enabled: boolean, ime_busy: boolean, sel_empty: boolean, in_code: boolean, popover_open: boolean, completion_open: boolean, may_activate: boolean): string;

export function viewPlanDetachCrdtIdle(persistent_edit: boolean, is_destroyed: boolean, has_session: boolean, has_focus: boolean, has_user_doc_change: boolean, write_in_flight: boolean, has_pool: boolean, has_channel_id: boolean, has_block_id: boolean, has_token: boolean, can_park: boolean, flushed_before_destroy: boolean, has_pending_flush: boolean): DetachCrdtPlan;

export function viewPlanInitialDraftEmit(suppress_presence: boolean, persistent_edit: boolean, auto_focus_not_false: boolean, mode: string, has_user_doc_change: boolean, current_md: string): boolean;

export function viewPlanMountFocus(auto_focus_not_false: boolean, mode: string, active_is_other_editable: boolean, persistent_edit: boolean, has_comments: boolean, has_focus_request: boolean): MountFocusPlan;

export function viewPlanDispatchSelection(is_init: boolean, is_sync: boolean, ime_busy: boolean, persistent_edit: boolean, has_focus: boolean, has_user_doc_change: boolean): DispatchSelectionPlan;

export function viewPlanBackspaceGuard(mode: string, write_in_flight: boolean, uploading_count: number, attached_count: number): boolean;

export function viewPlanLandCommandOnEnter(inline_count: number, has_deleted_command: boolean, holds_editing_command: boolean, write_in_flight: boolean, queued_shortcut_body: string, trimmed_text: string, mode: string, has_bound_block: boolean, has_edit_bound_block: boolean): LandCommandEnterPlan;

export function viewPlanKeyDown(ime_busy: boolean, key: string, shift_key: boolean, ctrl_key: boolean, alt_key: boolean, meta_key: boolean, is_trusted: boolean, event_phase_is_none: boolean): ViewKeyDownPlan;

export function viewPlanAnchoredCaretScroll(landed_top: number, anchor_viewport_top: number, current_scroll_top: number): AnchoredCaretScrollPlan;

export function viewPlanClickLink(has_download_url: boolean, is_persistent_edit: boolean, is_cross_doc_intent: boolean, has_anchor_in_dom: boolean, button: number, selection_collapsed: boolean, protocol: string): ClickLinkActionPlan;

export function viewPlanDispatchDocChange(is_remote_yjs_change: boolean, is_attachment_rewrite: boolean, is_crdt_reconcile: boolean, is_idle_refresh: boolean, is_external: boolean, is_sync: boolean, is_undo: boolean, is_task_toggle: boolean, has_user_doc_change: boolean, crdt_attached: boolean, pending_crdt_attach: boolean, crdt_fallback: boolean, crdt_synced: boolean, ime_busy: boolean, has_focus: boolean): DispatchDocChangePlan;

export function viewPlanCrdtErrorEvent(has_op_id: boolean, op_id: string, inline_flush_id: string, crdt_attached: boolean, has_user_doc_change: boolean): CrdtErrorEventPlan;

export function viewPlanCrdtFallbackEvent(was_attached: boolean, reason: string, view_has_focus: boolean, has_user_doc_change: boolean, mode: string, has_bound_block: boolean): CrdtFallbackEventPlan;

export function viewPlanCrdtExternalSyncEvent(crdt_attached: boolean, has_user_doc_change: boolean, has_local_http_commit: boolean, synced_fragment_md: string, last_confirmed_body: string, pending_crdt_attach: boolean): CrdtExternalSyncPlan;

export function viewPlanCrdtCommittedEvent(has_local_http_commit: boolean, has_received_post_commit_sync: boolean, event_body: string, prev_confirmed_body: string, has_user_doc_change: boolean, current_md: string, baseline_md: string, crdt_attached: boolean, pending_crdt_attach: boolean, baseline_pending_count: number, event_pending_count: number): CrdtCommittedEventPlan;

export function viewPlanCrdtScheduleGuard(expected_version: number, entity_version: number, synced_md: string, current_md: string, append_at_tail: boolean, has_bound_block: boolean, has_user_doc_change: boolean, fragment_len: number): CrdtScheduleGuardPlan;

export function viewCanMountCrdtFrameZero(synced: boolean, fallback: boolean, expected_version: number, entity_version: number, fragment_len: number, initial_dirty: boolean, has_initial_baseline: boolean): boolean;

export function viewPlanCrdtUserDisplayName(user_name: string, user_email: string): string;

export function viewBuildInvocationScopeKey(has_scope: boolean, sequence: number, launches: number, rejections: number, continuations: number, stops: number, controls: number, notices: number, interrupts: number, launch_status_unavailable: boolean, editable: boolean): string;

export function viewPlanVerticalNavIndex(current_index: number, count: number, is_down: boolean): number;

export function viewPlanEscapeKey(ime_busy: boolean, has_armed_delete: boolean, completion_enabled: boolean, completion_open: boolean, mention_open: boolean, mode: string, has_bound_block: boolean, has_content: boolean, has_attachments: boolean): EscapeKeyPlan;

export function viewShouldPasteTransferFiles(file_names: readonly string[], file_types: readonly string[], plain_text: string): boolean;

export function viewPlanInlineAttachmentSync(attached_ids: readonly string[], attached_is_media: readonly boolean[], inline_image_ids: readonly string[], known_uploaded_ids: readonly string[], committed_ids: readonly string[]): InlineAttachmentSyncPlan;

export function viewPlanUploadComplete(has_pending_live: boolean, has_uploaded: boolean, aborted: boolean, dismissed: boolean, kind: string, has_preview_url: boolean, preview_url: string, uploaded_url: string): UploadCompletePlan;

export function viewDefaultUploadName(file_name: string, kind: string): string;

export function sessionCanFlushUnmountSnapshot(snapshot_md: string, baseline_md: string, remaining_att_count: number, clears_caption: boolean): boolean;

export function sessionPlanDeferCommitIme(reason: string, close_after: boolean, prev_close_after: boolean): DeferCommitImePlan;

export function sessionPlanEscapeEditing(dropped_pending: boolean, has_user_doc_change: boolean, current_md: string, baseline_md: string, persistent: boolean): string;

export function sessionCanAutoCommitPrecheck(dismissed: boolean, is_destroyed: boolean, opening_retry: boolean, same_failed_doc: boolean, write_in_flight: boolean, ime_busy: boolean, uploading_count: number, picker_open: boolean, crdt_active: boolean, has_pending_flush: boolean): boolean;

export function sessionPlanCommitFailure(mode: string, has_bound_block: boolean, append_through_doc: boolean, starts_conversation: boolean, should_close_after: boolean): CommitFailurePlan;

export function sessionPlanCommitReceipt(mode: string, is_bound_insert: boolean, has_opening: boolean, receipt_block_id: string, opening_body: string, built_body: string, starts_conversation: boolean, has_queued_close: boolean, current_md: string, is_destroyed: boolean): CommitReceiptPlan;

export function sessionCanResumeConfirmation(has_pending: boolean, same_binding: boolean, crdt_active: boolean, dismissed: boolean, is_destroyed: boolean, editable: boolean, has_focus: boolean, ime_busy: boolean, same_before_doc: boolean, doc_eq: boolean, same_landed: boolean): boolean;

export function sessionPlanBlurCommit(dismissed: boolean, is_destroyed: boolean, has_open_draft_image: boolean, inside_surface: boolean, keep_open: boolean, attachment_picker_open: boolean, uploading_count: number, persistent_edit: boolean, has_focus: boolean, restore_focus: boolean, has_user_doc_change: boolean): BlurCommitPlan;

export function sessionPlanUnmountTeardown(has_window_raf: boolean, has_crdt_session: boolean, pending_revoke_count: number, untouched_clean: boolean, has_media_el: boolean, has_user_doc_change: boolean, skip_park: boolean, has_pool: boolean, has_channel_id: boolean, has_block_id: boolean, has_token: boolean, crdt_fallback: boolean, can_park: boolean, flushed_before_destroy: boolean, has_pending_flush: boolean): UnmountTeardownPlan;

export function sessionPlanUnmountDirty(has_user_doc_change: boolean, baseline_md: string, current_md: string, is_destroyed: boolean, had_focus_since_mount: boolean, doc_child_count: number, first_child_is_textblock: boolean, first_child_content_size: number, doc_text_len: number, dom_text_len: number, attached_count: number, unsent_count: number, unplaced_existing_count: number, pending_blur_commit: boolean, has_deferred_ime: boolean, view_has_focus: boolean, guard_composing: boolean, view_composing: boolean, mode: string, has_bound_block: boolean, can_delete_empty: boolean): UnmountDirtyPlan;

export function sessionPlanAutoCommitTriggerCheck(raw: string, has_trailing_incomplete: boolean, any_completion_open: boolean): AutoCommitTriggerCheck;

export function sessionPlanCommitTransportRoute(append_at_tail: boolean, is_bound_insert: boolean, mode: string, addressed: boolean, has_crdt_session: boolean, has_append_fn: boolean, crdt_attached: boolean, crdt_fallback: boolean, session_fallback: boolean, has_on_attach_attachments: boolean, is_crdt_active: boolean, has_pending_shortcut_commands: boolean, shortcut_matches_raw: boolean): CommitTransportRoutePlan;

export function sessionShouldRecordCommandLanding(holds_commands: boolean, suppress_auto_summon: boolean, has_incomplete_commands: boolean, has_pending_shortcut_commands: boolean, landed_body: string): boolean;

export function sessionPlanCommitPrecheck(dismissed: boolean, uploading_count: number, is_destroyed: boolean, opening_commit_needs_retry: boolean, reason: string, request_close_after: boolean, persistent_edit: boolean): CommitPrecheckPlan;

export function sessionIsPositiveDecimalRef(ref_str: string): boolean;

export function sessionBuildAttachmentPlaceMap(existing_ids: readonly string[], committed_places: readonly number[], committed_ids: readonly string[], new_ids: readonly string[]): AttachmentPlaceMapResult;

export function sessionPlanEmitDraftThrottle(suppress_presence: boolean, active: boolean, immediate: boolean, selection_only: boolean, elapsed_ms: number, normal_throttle_ms: number, selection_throttle_ms: number, has_timer: boolean): EmitDraftThrottlePlan;

export function sessionPlanEarlyInputInsert(append_at_end: boolean, start_pos: number, end_pos: number, sel_from: number, sel_to: number, early_inserted_count: number, text_len: number, should_focus: boolean): EarlyInputInsertPlan;

export function sessionPlanConfirmedDraftReport(dismissed: boolean, is_destroyed: boolean, mode: string, has_bound_block: boolean, committed_once: boolean, ime_busy: boolean, has_callback: boolean, raw_md: string, staged_lead: string): ConfirmedDraftReportPlan;

export function sessionPlanStagedAppendAfterIme(pending_append: string, has_anchor: boolean, anchor_md: string, now_md: string): StagedAppendImePlan;

export function sessionCombineStagedAppend(base_md: string, append_md: string, trailing_text: string): string;

export function docPlanBulletListUpdate(same_type: boolean, prev_is_task: boolean, next_is_task: boolean, prev_nested: boolean, next_nested: boolean, prev_show_header: boolean, next_show_header: boolean, prev_fold_key: string, next_fold_key: string, collapsed: boolean): BulletListUpdatePlan;

export function docComputeCursorDocCoords(rect_width: number, rect_height: number, rect_left: number, rect_top: number, has_scroll_el: boolean, host_left: number, host_top: number, scroll_left: number, scroll_top: number, win_scroll_x: number, win_scroll_y: number): CursorMeasureResult;

export function docPlanSharedYjsCursorApply(is_change_origin: boolean, awareness_updated: boolean, doc_changed: boolean): string;

export function docPlanRemoteChangeExpiry(ages_ms: readonly number[], remote_change_ms: number): RemoteChangeExpiryPlan;

export function docPlanRemoteChangeDeco(age_ms: number, remote_change_ms: number, color: string, is_agent: boolean, client_id: number, is_node: boolean, has_from: boolean, from_pos: number, has_to: boolean, to_pos: number, doc_size: number, has_words: boolean, words_from: number, words_to: number, has_non_text_node: boolean, node_size: number): RemoteChangeDecoPlan;

export function docPlanCursorGlidePrune(anchor_client_ids: readonly number[], anchor_ages_ms: readonly number[], seen_client_ids: readonly number[], awareness_client_ids: readonly number[], max_age_ms: number): number[];

export function docIsLiveCursorActivity(activity: string, is_idle: boolean): boolean;

export function docPlanLocalCursorPublishSchedule(immediate: boolean, elapsed_ms: number, coalesce_ms: number, has_timer: boolean): CursorPublishSchedulePlan;

export function docPlanSharedYjsCursorDeco(has_color: boolean, color_is_string: boolean, raw_color: string, has_name: boolean, raw_name: string, client_id: number, has_anchor: boolean, anchor_pos: number, has_head: boolean, head_pos: number, maxsize: number): SharedYjsCursorDecoPlan;

export function docHasRemoteAwarenessChange(added: readonly number[], updated: readonly number[], removed: readonly number[], own_client_id: number): boolean;

export function docResolveTaskPreviewText(has_active: boolean, active_index: number, states_checked: readonly number[], previews: readonly string[]): string;

export function docNormalizeTaskPreview(text: string): string;

export function docPlanDeleteAdjacentInlineAtom(selection_empty: boolean, has_node: boolean, is_inline: boolean, is_atom: boolean, is_text: boolean, pos: number, node_size: number, backward: boolean): DeleteInlineAtomPlan;

export function docPlanTaskShortcut(in_list_item: boolean, already_checked: boolean, text_content: string, parent_offset: number): TaskShortcutPlan;

export function docPlanPasteLink(raw_text: string, selection_empty: boolean, in_code: boolean): PasteLinkPlan;

export function docPlanSetLink(href: string, selection_empty: boolean): SetLinkPlan;

export function docPlanSetBlockKind(target_kind: string, current_kind: string): SetBlockKindPlan;

export function docResolveBlockKind(has_list_item: boolean, item_checked_is_null: boolean, list_is_ordered: boolean, in_blockquote: boolean, parent_type_name: string, heading_level: number): string;

export function normalizeDomSpaces(text: string): string;

export function resolveXMatrixProxyTarget(route_id: number, method_name: string, params: readonly MbtKeyValue[], query: readonly MbtKeyValue[], raw_search: string, rest: readonly string[]): MbtProxyTargetResolution;

export function getXMatrixProxyRouteMeta(pattern: string): MbtProxyRouteMeta | undefined;

export function classifyNonApiError(action: string, specific: string, is_ios_client: boolean, is_error_instance: boolean, error_name: string, error_message: string, is_send_deadline: boolean): MbtNonApiErrorDecision;

export function formatUserFacingProblem(problem_message: string, specific: string, retryable: boolean, requires_sign_in: boolean): MbtUserFacingError;

export function classifyApiError(status: number, code: string, message: string, persistent: boolean, transient: boolean, hub_reference: string, specific: string): MbtUserFacingError;

export function isSessionEndedMessage(message: string): boolean;

export function isAbortErrorName(name: string): boolean;

export function shouldDeliverBroadcastEvent(has_valid_type: boolean, event_type: string, event_sender_id: string, target_sender_id: string, self_sender_id: string): boolean;

export function formatFallbackBroadcastSenderId(now_ms: number, random_chunk: string): string;

export function broadcastChannelName(hub_origin: string, user_id: string, client_profile_id: string): string;

export function buildPublicSignupPath(kind: string, public_id_or_target_id: string): string;

export function buildPublicOgPreviewPath(origin: string, kind: string, public_id: string): string | undefined;

export function computeXIntentPlan(title: string, quote: string, explicit_content: string): MbtXIntentPlan;

export function computeAttributedShareParams(source: string, medium: string, content: string, section_hash: string): MbtAttributedShareParams;

export function buildPublicPageJsonLd(title: string, description: string, canonical_url: string, published_at: string, updated_at: string, language: string, og_image_url: string, authors: readonly MbtPublicPageAuthor[], site_origin: string, body: string): string;

export function isEligibleExternalOgImageUrl(raw_url: string): boolean;

export function extractPublicPageImageMatches(body: string): MbtMarkdownImageMatch[];

export function buildPublicPageOgCardPath(kind: string, public_id: string, head_revision: number, has_updated_ms: boolean, updated_ms: number): string;

export function publicPageMediaRoute(space_id: string, page_id: string, public_id: string, file: string): string;

export function publicPageLegacyCanonicalPath(space_id: string, page_id: string, kind: string): string;

export function shouldRedirectNonPublicReader(request_host_header: string, app_host: string, app_origin: string, site_host: string, site_origin: string, is_legacy: boolean): boolean;

export function extractRequestHost(x_forwarded_host: string, host_header: string): string;

export function publicPageLanguage(title: string, body: string): string;

export function publicPageDescription(has_summary: boolean, summary: string, fallback_summary: string): string;

export function finalizePublicPageSummaryParagraph(without_images: string): string;

export function extractPublicPageSummaryCandidates(body: string): string[];

export function persistQueueCancelTimers(state: MbtPersistQueueState): MbtPersistCancelResult;

export function persistQueuePurgeChannel(state: MbtPersistQueueState, channel_id: string): boolean;

export function persistQueuePurgeAll(state: MbtPersistQueueState): MbtPersistCancelResult;

export function persistQueueFlushPending(state: MbtPersistQueueState, has_store: boolean): MbtPersistFlushResult;

export function persistQueueHoldTimers(state: MbtPersistQueueState): MbtPersistHoldResult;

export function persistQueueRecordPersisted(state: MbtPersistQueueState, channel_id: string, stamp_ms: number): void;

export function persistQueueOnBatchTimerFired(state: MbtPersistQueueState, has_store: boolean): string[];

export function persistQueueOnImmediateTimerFired(state: MbtPersistQueueState, channel_id: string): void;

export function persistQueueSchedule(state: MbtPersistQueueState, channel_id: string, immediate: boolean, now_ms: number, has_store: boolean): MbtPersistSchedulePlan;

export function persistQueueShouldDeleteMissing(has_known_key_state: number): boolean;

export function createPersistQueueState(debounce_ms: number): MbtPersistQueueState;

export function formatStalledTurnSettledSummary(locale: string, has_agent: boolean, agent: string, has_minutes: boolean, minutes: number, count: number): string;

export function formatStalledTurnTitle(locale: string, has_agent: boolean, agent: string, has_minutes: boolean, minutes: number, has_turns: boolean, turns: number): string;

export function formatProblemCount(locale: string, kind: string, count: number): string;

export function formatProblemTemplate(locale: string, kind: string, arg: string): string;

export function getProblemCopyStatic(locale: string): MbtProblemCopyStatic;

export function computeRelativeTimeParts(has_then: boolean, then_ms: number, now_ms: number): MbtRelativeTimeParts;

export function matchOwnedCardIndexForRequest(want_text: string, want_holder: string, status: string, candidates: readonly MbtOwnedCardCandidateInput[]): number;

export function summarizeTraceHeader(state: string, has_duration_ms: boolean, duration_ms: number, trace: readonly MbtHeaderTraceEntry[], requests: readonly MbtHeaderRequestInfo[]): MbtTraceHeaderStamp | undefined;

export function formatInlineTraceSummary(entry: MbtInlineTraceEntryInput, req: MbtInlineTraceRequestInput | undefined): MbtInlineTraceSummary | undefined;

export function lineRangeOffsets(source: string, start_line: number, end_line: number): MbtLineRangeOffsets | undefined;

export function buildTracedLineRows(source: string, highlighted_html: string | undefined, trace: readonly MbtTraceSpanInput[]): MbtTracedLineRowPlan[];

export function splitHighlightedHtmlLines(html: string): string[];

export function parsePollBlock(raw: string): MbtPollBlockData | undefined;

export function extractPublicPageFaqs(body: string): MbtFaqItemData[];

export function parseFaqBlock(raw: string): MbtFaqBlockData | undefined;

export function parseCalcBlock(raw: string): MbtCalcBlockData | undefined;

export function evaluateCalcFormula(expr: string, vars: readonly MbtCalcVar[]): MbtCalcEvalResult;

export function parseChecklistBlock(raw: string): MbtChecklistBlockData | undefined;

export function parseCompareBlock(raw: string): MbtCompareBlockData | undefined;

export function humanPacketDispose(state: MbtHumanPacketState): boolean;

export function humanPacketTake(state: MbtHumanPacketState): boolean;

export function humanPacketPush(state: MbtHumanPacketState, is_json: boolean, frame_type: string, block_id: string, status: string, has_live_rev: boolean, live_rev: number, has_visible_text: boolean, char_len: number): string;

export function createHumanPacketState(): MbtHumanPacketState;

export function resolveHumanPacketMs(has_explicit: boolean, explicit_ms: number, is_mobile: boolean): number;

export function isDeferredHumanFrame(frame_type: string, status: string, has_live_rev: boolean, live_rev: number, has_visible_text: boolean): boolean;

export function decideHubHopResponse(hop: string, status: number, has_edge_proxy_marker: boolean, is_extension: boolean, renewed_after_401: boolean): MbtHubHopResponseDecision;

export function decideHubHopError(transport: string, aborted: boolean): string;

export function decideHubRenewalOutcome(result: string): string;

export function planHubTransportAttempt(input: MbtHubTransportAttemptInput): MbtHubTransportPlan;

export function parseConnectorReceiptBody(body: string): MbtReceiptBodyResult;

export function formatCompactFlatRecordSummary(keys: readonly string[], previews: readonly string[]): string;

export function formatScalarPreviewArray(length: number): string;

export function formatScalarPreviewObjectKeys(keys: readonly string[]): string;

export function formatScalarPreviewString(value: string): string;

export function computeTabularColumns(rows: readonly MbtTabularRowShape[]): readonly string[] | undefined;

export function classifyEvaluatedMeta(js_type: string, is_null_or_undef: boolean, is_array: boolean, is_integer: boolean, item_or_key_count: number): MbtEvaluatedMeta;

export function formatDurationMs(has_ms: boolean, ms: number): string | undefined;

export function parseConnectorReplCell(body: string, provider: string, action: string, start: number, command_end: number, has_target: boolean, target_start: number, target_end: number): MbtParsedConnectorReplCell | undefined;

export function rewriteGuideLinkHref(href: string): MbtGuideLinkRewrite | undefined;

export function resolveGuideSlugFile(slug: readonly string[]): string | undefined;

export function extractGuideBodyAfterHeading(markdown: string, title_start: number): string;

export function parseGuideFrontMatter(raw: string): MbtGuideFrontMatter | undefined;

export function guideBasePath(file: string): string;

export function groupConnectorIndices(connectors: readonly MbtConnectorListItem[], connections: readonly MbtConnectionStatus[]): MbtConnectorGroupIndices[];

export function orderConnectorIndices(connectors: readonly MbtConnectorListItem[], connections: readonly MbtConnectionStatus[]): number[];

export function getConnectorAgentUseCases(provider_id: string): string[];

export function stabilizeStreamingMarkdownLinks(markdown: string): MbtStabilizedStreamingLinks;

export function scCompleteSlashCommandTarget(draft: string, cursor: number, token: string, mention: string): MbtSlashCompletionEdit;

export function scCompleteSlashCommandToken(draft: string, cursor: number, token: string): MbtSlashCompletionEdit;

export function scFilterSlashTargetIndices(targets: readonly MbtSlashFilterTargetInput[], query: string): number[];

export function scFilterSlashCommandIndices(commands: readonly MbtSlashFilterCommandInput[], query: string): number[];

export function scBuildSlashCommands(targets: readonly MbtSlashTargetSortKey[], options: readonly MbtRawSlashOption[]): MbtBuiltSlashCommand[];

export function scFindActiveSlashCommand(draft: string, cursor: number): MbtActiveSlashCommand | undefined;

export function scNormalizeSlashToken(token: string): string;

export function pdhPageJsonToHastJson(doc_json: string, allow_pending_streaming_link: boolean, initial_norn_run_count: number, media_hashes_json: string, valid_github_urls_json: string, lone_ref_urls_json: string, norn_run_infos_json: string): MbtPageJsonToHastResult;

export function pdhIsAttachmentPictureRowJson(node_json: string, media_hashes_json: string): boolean;

export function pdhMessageUrlTransform(url: string, is_media_hash: boolean, is_valid_github_ref: boolean): string;

export function pdhAttachmentPlaceFromSrc(src: string, media_hash: string | undefined): MbtAttachmentPlace;

export function msmCompactPreviewText(markdown: string): MbtCompactPreviewResult;

export function msmStripRedundantLeadingHeading(markdown: string, page_title: string, section_title: string | undefined): string;

export function msmExtractEditedSlices(glimpses: readonly MbtEditedGlimpseInput[]): MbtEditedMemorySliceTarget[];

export function msmReconcileSlice(server_body: string, expected_page_body: string, next_slice: MbtMemorySectionSlice, has_sec: boolean, sec_start: number, sec_end: number): MbtMemorySectionSlice | undefined;

export function msmAdvanceSliceAfterSave(page_body: string, slice: MbtMemorySectionSlice, edited_text: string): MbtAdvanceSliceResult;

export function msmBuildSavePayload(page_body: string, slice: MbtMemorySectionSlice, edited_text: string): MbtSliceSavePayload;

export function msmFormatSectionForSave(heading_line: string | undefined, edited_text: string): string;

export function msmFinalizeSectionSlice(body: string, is_preamble: boolean, block_id: string, block_title: string, block_start: number, section_start: number, section_end: number, heading_line: string | undefined, prose_blocks: readonly MbtSectionProseBlock[], start_block: number, end_block: number, omitted_before: number, omitted_after: number): MbtMemorySectionSlice;

export function msmPrepareSectionSlice(body: string, is_preamble: boolean, block_id: string, block_title: string, block_depth: number, block_start: number, block_end: number, section_start: number, section_end: number, focus_texts: readonly string[], has_max_blocks: boolean, max_blocks: number, has_context_blocks: boolean, context_blocks: number): MbtSliceWindowPrep;

export function msmResolveDiffFocusTexts(entries: readonly MbtDiffFocusEntry[], has_target_section: boolean, target_section_id: string, has_clicked_index: boolean, clicked_index: number): string[];

export function msmFindMemoryProseBlockRange(markdown: string, query_text: string): MbtTextRange | undefined;

export function msmSplitSectionProseBlocks(full_body: string, body_start: number, body_end: number): MbtSectionProseBlock[];

export function msmNormalizeMemoryMatchText(text: string): string;

export function mdmShouldAwaitRevisionSummary(activity: string, has_doc: boolean, has_revision_result: boolean, summary_revision: number, head_revision: number, has_created_ms: boolean, created_ms: number, now_ms: number): boolean;

export function mdmFormatFoldedTextPreview(text: string, max_chars: number): string;

export function mdmShouldFoldRemovedRichDiff(kind: string, plain_text: string): boolean;

export function mdmClipRichDiffPreviewDocJson(doc_json: string, lead_chars: number): string;

export function mdmCompactRichDiffDocJson(doc_json: string, min_line_chars: number, lead_context: number, tail_context: number, bridge_side: number, min_saved_chars: number): MbtCompactRichDiffResult;

export function flmAssignEntries(entries: readonly MbtFlowMemoryEntryInput[], timed: readonly MbtTimedFlowMemoryMessage[], edited_page_ids: readonly string[], referenced_page_ids: readonly string[], embedded_section_keys: readonly string[], exclude_page_id: string | undefined, has_older_messages: boolean): MbtFlowMemoryAssignResult;

export function flmResolveOwnerMessageId(has_timestamp: boolean, timestamp_ms: number, timed: readonly MbtTimedFlowMemoryMessage[], last_message_id: string | undefined, actor_kind: string, actor_id: string, has_older_messages: boolean, has_explicit_window_start: boolean, has_window_start_ms: boolean, window_start_ms: number): string | undefined;

export function flmEarliestMessageMs(timed: readonly MbtTimedFlowMemoryMessage[]): MbtEarliestMsResult;

export function dssProjectScopedView(view: MbtScopedStandbyView, scope_key: string, will_fetch: boolean): MbtScopedStandbyView;

export function dssCreateEmptyScopedView(scope_key: string, loading: boolean): MbtScopedStandbyView;

export function dssDecodeStandbyCommitJson(raw_json: string, requested_preferred: MbtStandbyCollaboratorKey | undefined, now_ms: number): MbtDecodedStandbyCommit;

export function dssApplyOptimisticSwitch(candidate: MbtStandbyCollaborator, candidates: readonly MbtStandbyCollaborator[]): MbtOptimisticSwitchResult;

export function dssResolveCommittedRollback(committed: MbtCommittedStandbySnapshot, now_ms: number, ttl_ms: number): MbtCommittedStandbySnapshot;

export function dssDowngradeExpiredReady(collaborator: MbtStandbyCollaborator | undefined, candidates: readonly MbtStandbyCollaborator[]): MbtDowngradedStandbySnapshot;

export function dssIsReadyExpired(has_ready_observed_at: boolean, ready_observed_at: number, now_ms: number, ttl_ms: number): boolean;

export function dssSnapshotHasReadySlot(collaborator: MbtStandbyCollaborator | undefined, candidates: readonly MbtStandbyCollaborator[]): boolean;

export function dssResolvePanelState(standby: MbtStandbyQuerySnapshot, catalog: MbtSpaceAgentCatalogSnapshot, allow_switch: boolean): MbtDraftStandbyPanelState;

export function dssProjectCollaboratorHint(collaborator: MbtStandbyCollaborator | undefined): MbtStandbyCollaboratorHint | undefined;

export function dssBuildStandbyQuerySnapshot(collaborator: MbtStandbyCollaborator | undefined, candidates: readonly MbtStandbyCollaborator[], loading: boolean, error: boolean, loaded: boolean): MbtStandbyQuerySnapshot;

export function dssSummarizeRegistrations(is_success: boolean, is_error: boolean, registrations: readonly MbtStandbyRegistrationFact[]): MbtSpaceAgentCatalogSnapshot;

export function dssParseResponseJson(raw_json: string): MbtParsedStandbyResponse;

export function dssCollaboratorKeyOf(collaborator: MbtStandbyCollaborator): MbtStandbyCollaboratorKey;

export function dspDeriveSetupProgress(input: MbtDesktopSetupInput, strings: MbtDesktopSetupStrings): MbtDesktopSetupProgress;

export function dspInferDaemonPhase(has_status: boolean, phase: string, state: string, message: string): string | undefined;

export function dspPollIntervalMs(elapsed_ms: number): number;

export function dspStripVersionPrefix(version: string): string;

export function csEmitInlineCommentSlotsJson(tree_json: string, ids_by_host_json: string, unowned_ids_json: string, split_plans_json: string): string;

export function csCollectSplittableHostAnchorEndsJson(tree_json: string, ids_by_host_json: string): string;

export function csWrapSelectionsAndCollectHostsJson(tree_json: string, mapped_ranges_json: string): MbtWrapAndHostsResult;

export function csExtractRunsAndCodeSpansJson(tree_json: string, raw_source: string | undefined): string;

export function csCollectVisibleHastTextJson(node_json: string): string;

export function csSliceHastTextNodeJson(node_json: string, text: string, from: number, to: number): string;

export function csNormalizeRawOffsetForLf(raw: string, offset: number): number;

export function csExtractReadingFocusRange(body: string, actor_name: string): MbtTextRange | undefined;

export function csCommentAnchorStyle(color: string, active: boolean): string;

export function csSelectionBackground(color: string, alpha: number): string;

export function alcIsSummonAlreadyLanded(summon_start: number, summon_end: number, pending_summons: readonly MbtPendingSummonSpan[]): boolean;

export function alcCompleteLaunchFragment(body: string, active_start: number, active_token_end: number, has_summon: boolean, summon_start: number, has_picked_harness: boolean, has_conditions: boolean, formatted_canonical: string): MbtLaunchCompletionEdit;

export function alcSummonConditionIndices(candidates: readonly MbtLaunchCandidateFilterInput[], query: string): number[];

export function alcSummonStartIndices(candidates: readonly MbtLaunchCandidateFilterInput[]): number[];

export function alcInterleaveFieldIndices(keys: readonly string[]): number[];

export function alcLaunchFieldCandidateIndices(candidates: readonly MbtLaunchCandidateFilterInput[], query: string): number[];

export function alcFilterLaunchCandidateIndices(candidates: readonly MbtLaunchCandidateFilterInput[], query: string): number[];

export function alcLaunchFieldPrefix(word: string): boolean;

export function alcMatchLaunchFieldCandidate(body: string, cursor: number): MbtActiveLaunchField | undefined;

export function alcSelectSummonAtCompletion(body: string, token_start: number, summons: readonly MbtSummonSpan[]): number;

export function alcHasLeadingHorizontalSpace(text: string): boolean;

export function pemCanAutoReloadStaleBuild(hasPrevious: boolean, previousBuildId: string, previousAt: number, buildId: string, now: number, cooldownMs: number): boolean;

export function pemMayStartCommand(body: string): boolean;

export function pemLocalizedSitePath(locale: string, basePath: string): string;

export function pemIsPeerChannelSnapshotStale(priorValid: boolean, priorRev: number, incomingValid: boolean, incomingRev: number, priorHead: number, incomingHead: number): boolean;

export function pemChooseIncomingAuthority(priorValid: boolean, priorRev: number, incomingValid: boolean, incomingRev: number): boolean;

export function pemParseChannelRevision(protocolVersionOk: boolean, hasRevision: boolean, revision: number): ChannelRevisionValue | undefined;

export function pemClassifyOnboardingDevice(hasBridge: boolean, bridgeClient: string, bridgePlatform: string, platform: string, userAgent: string, maxTouchPoints: number, narrowViewport: boolean, coarsePointer: boolean): string;

export function pemSanitizeScriptFilename(hasFilename: boolean, filename: string): string | undefined;

export function pemIsAppShellRouteLocation(location: string): boolean;

export function pemIsSignedInAppRoutePath(path: string): boolean;

export function pemIsBrowserNoticeMessage(message: string): boolean;

export function pemIsStaleBuild(errorName: string, message: string, isTypeError: boolean, stack: string): boolean;

export function pemTimelineRiseAt(way: RiseWay, elapsed: number): RiseState;

export function pemTimelineRiseWayLasting(way: RiseWay, duration: number): RiseWay;

export function pemTimelineRiseWay(from: number, velocity: number): RiseWay;

export function pemTimelineSpringAt(from: number, velocity: number, elapsed: number): RiseState;

export function pemTimelineEntranceKeyframes(duration: number): EntranceKeyframe[];

export function pemTimelineEntranceProgress(time: number): number;

export function pemShouldApplySessionRead(currentTruthy: boolean, nextTruthy: boolean): boolean;

export function pemIsTransientNetworkSessionError(name: string | undefined, message: string | undefined): boolean;

export function pemShouldRefreshAuthSessionState(loading: boolean, hasSession: boolean, hasUser: boolean, hasAccessToken: boolean, hasExpiresAt: boolean, expiresAt: number, nowSeconds: number, refreshMarginSeconds: number): boolean;

export function pemAccessTokenNeedsRefresh(token: string, nowSeconds: number, refreshMarginSeconds: number): boolean;

export function pemJwtExpiresAtSeconds(token: string): JwtExpiresAt | undefined;

export function pemIsTransientAuthStatus(status: number | undefined): boolean;

export function pemSameSubjectReplacementJwt(callerToken: string, candidateToken: string | undefined, hasNow: boolean, nowSeconds: number, requireStrictlyLaterExp: boolean): string | undefined;

export function pemJwtSubjectAndExp(token: string): JwtSubjectExp | undefined;

export function pemDecodeUnverifiedJwtClaims(token: string): JwtClaims | undefined;

export function pemPlanPageFocusScroll(alignStart: boolean, kindIsHeading: boolean, containerTop: number, containerHeight: number, elementTop: number, elementHeight: number, scrollTop: number, scrollHeight: number, clientHeight: number): FocusScrollPlan;

export function pemMatchesFocusNeedles(haystack: string, needles: readonly string[]): boolean;

export function pemBuildPageFocusNeedles(focusTexts: readonly string[]): string[];

export function pemNormalizePageFocusText(text: string): string;

export function pemShortId(id: string): string;

export function pemTimelineItemId(clientMessageId: string | undefined, messageId: string | undefined): string;

export function pemMessageProvenance(value: string | undefined): string | undefined;

export function pemSystemNoticeTone(body: string): string;

export function pemPlanNextOlderPrefetchCursor(startHas: boolean, startPos: string, startMsg: string | undefined, pages: readonly OlderPageEntry[], contentRevision: number, nowMs: number, maxDepth: number, ttlMs: number): OlderCursor | undefined;

export function pemOlderPageAdvancedCursor(hasRequested: boolean, requestedPos: string, requestedMsg: string, hasNext: boolean, nextPos: string, nextMsg: string): boolean;

export function pemOlderHistoryQueryScopeKey(hasValue: boolean, value: number): number;

export function pemComputeMediaDragSelectionSpan(anchorPos: number | undefined, focusPos: number | undefined, nodes: readonly MediaDragNode[], sweep: DragSweep): SpanRange | undefined;

export function pemRectIntersectsDragSweep(left: number, top: number, right: number, bottom: number, startX: number, startY: number, endX: number, endY: number): boolean;

export function pemRemoveDeclarationFromMarkdown(body: string, declarationText: string): string;

export function pemAdjacentInvocationSpanIndex(starts: readonly number[], ends: readonly number[], caretPos: number, directionBackward: boolean): number | undefined;

export function pemStepIntoInvocationSpan(starts: readonly number[], ends: readonly number[], caretPos: number, directionLeft: boolean): number | undefined;

export function pemSelectionEntersInvocationSpan(selFrom: number, selTo: number, from: number, to: number): boolean;

export function pemRemapMarkdownOffsetAcrossDiff(previous: string, next: string, offset: number): number;

export function pemMinimalTextPatch(previous: string, next: string): TextPatch;

export function pemDecideCrdtAttach(composing: boolean, committing: boolean, lastUserInputAt: number, now: number, quietMs: number, hasLocalHttpCommit: boolean, lastConfirmedServerBody: string, syncedMd: string, hasReceivedPostCommitSync: boolean): CrdtAttachDecision;

export function pemShouldKeepLiveBlockOpenOnBlur(hasDocumentFocus: boolean, hasRelatedTarget: boolean, pointerDownOutside: boolean, attachmentPickerOpen: boolean): boolean;

export function pemShouldDeferLiveBlockCommit(composing: boolean, viewComposing: boolean, settling: boolean): boolean;

export function pemIsLiveBlockImeKeyEvent(isComposing: boolean, key: string | undefined, keyCode: number): boolean;

export function pemIsLiveBlockImeInputEvent(inputType: string | undefined, isComposing: boolean): boolean;

export function pemComputeCursorGlide(dx: number, dy: number, ageMs: number, reducedMotion: boolean): CursorGlidePlan | undefined;

export function tcDedupeRevisionRefIndices(page_ids: readonly string[], revisions: readonly number[], max_items: number): number[];

export function tcPartitionCatalogBySpace(channel_ids: readonly string[], space_ids: readonly string[], target_space_id: string): MbtSpaceCatalogPartition;

export function tcFilterKeysByPrefix(keys: readonly string[], prefix: string): string[];

export function tcExtractMirrorTimestamp(raw: string): number;

export function tcDedupeNonEmptyStrings(items: readonly string[], max_items: number): string[];

export function tcValidateSyncTailMirrorJson(raw: string, user_id: string, channel_id: string): string;

export function tcCrossedEvictionBucket(prev_count: number, added: number, bucket_size: number): boolean;

export function tcSyncStartupTailKey(user_id: string, channel_id: string): string;

export function tcSyncStartupCatalogKey(user_id: string, space_id: string): string;

export function tcPageRevisionKey(space_id: string, page_id: string, revision: number): string;

export function tcPageDocKey(space_id: string, page_id: string): string;

export function tcDbName(hub_origin: string, user_id: string, client_profile_id: string): string;

export function tcPlanTrimKeysByTimestamp(keys: readonly string[], timestamps: readonly number[], max_entries: number): string[];

export function tcPlanEviction(channel_ids: readonly string[], encoded_bytes: readonly number[], last_access_at: readonly number[], total_budget_bytes: number): string[];

export function tcSelectOpenBundleTier(full_bytes: number, without_traces_bytes: number, without_launches_bytes: number, budget_bytes: number): string;

export function tcPlanMessageWindow(content_revision: number, message_ids: readonly string[], sequences: readonly number[], encoded_item_bytes: readonly number[], message_limit: number, channel_budget_bytes: number): MbtTailWindowPlan;

export function tcDecideAdmission(schema_version: number, entry_user_id: string, entry_channel_id: string, applied_content_revision: number, tail_sequence: number, message_ids: readonly string[], sequences: readonly number[], binding_channel_id: string, has_content_revision: boolean, binding_content_revision: number, has_head_sequence: boolean, binding_head_sequence: number, user_id: string): MbtTailAdmissionDecision;

export function tcDecideProvisionalAdmission(schema_version: number, entry_user_id: string, entry_channel_id: string, applied_content_revision: number, tail_sequence: number, message_ids: readonly string[], sequences: readonly number[], channel_id: string, user_id: string): MbtTailAdmissionDecision;

export function swPlanLivenessClients(closed_flags: readonly boolean[], missed_pings: readonly number[]): string[];

export function swPlanPendingQueue(existing_types: readonly string[], existing_channels: readonly string[], new_type: string, new_channel: string, max_len: number): MbtPendingQueuePlan;

export function wpPlanPrewarmAction(has_active: boolean, has_parked: boolean, parked_reusable: boolean): string;

export function wpPlanAcquireAction(has_active: boolean, active_reusable: boolean, has_parked: boolean, parked_reusable: boolean): string;

export function wpPlanLruEvictions(parked_keys: readonly string[], protected_key: string, max_parked: number): string[];

export function wpNormalizePoolConfig(max_parked: number, idle_ttl_ms: number): MbtWarmPoolBudget;

export function wpSessionPoolBudget(is_mobile: boolean): MbtWarmPoolBudget;

export function rsCloseSocketAction(has_dispose: boolean, ready_state: number): string;

export function rsPlanResumeAction(has_session: boolean, has_socket: boolean, suspended: boolean, ready_state: number, has_wake: boolean): string;

export function rsReconnectDelayMs(attempt: number, base_ms: number, max_ms: number, random_val: number): number;

export function swFindExpiredTimestamps(timestamps: readonly number[], now_ms: number, ttl_ms: number): number[];

export function swSelectBrowserReadClient(entry_user_id: string, client_closed: readonly boolean[], client_user_ids: readonly string[], client_roles: readonly string[], client_on_entry: readonly boolean[], client_has_entry: readonly boolean[]): number;

export function swClassifyPingSend(ready_state: number, ping_in_flight: boolean, last_pong_at: number, now_ms: number): string;

export function swClassifyServerFrame(frame_type: string, has_req_id: boolean, req_id: string, has_auth_req_id: boolean, auth_req_id: string, has_auth_user_id: boolean, auth_user_id: string, entry_user_id: string, has_mapped_request: boolean): MbtServerFrameRoute;

export function swPlanFocusSwitch(current_focus_key: string, next_focus_key: string, has_existing_target: boolean, current_client_count: number): string;

export function swShouldForceDestroyOnDetach(code: number, remaining_clients: number, auth_state: string): boolean;

export function swShouldImmediateIdleClose(focus_key: string, auth_state: string, ready_state: number): boolean;

export function swParseClientPrefix(prefixed_id: string): MbtClientPrefix;

export function swNormalizeFocusKey(has_focus: boolean, focus_key: string): string;

export function swPoolKey(user_id: string, url: string, focus_key: string): string;

export function mpCheckImportLimits(count: number, total_bytes: number, max_entries: number, max_bytes: number): string;

export function mpPlanDiscoveredChildren(child_ids: readonly string[], child_titles: readonly string[], already_enqueued: readonly boolean[], current_queue_len: number, max_remaining: number, max_pages: number): MbtDiscoveredChildrenPlan;

export function mpShouldRetryMake(has_page_id: boolean, now_ms: number, retry_at: number): boolean;

export function mpSessionUserChanged(cur_id: string, cur_name: string, cur_color: string, next_id: string, next_name: string, next_color: string): boolean;

export function mpSessionVerifiedEpochAction(has_current_epoch: boolean, current_epoch: string, has_notice_epoch: boolean, notice_epoch: string): string;

export function mpSessionCloseAction(close_code: number, lineage_reset_code: number): string;

export function mpSessionCanPark(destroyed: boolean, leaving: boolean, access_revoked: boolean, lineage_reset: boolean, has_page_id: boolean, is_making: boolean, made_handoff_pending: boolean): boolean;

export function mpSessionCanTransmitSync(connected: boolean, awaiting_epoch_check: boolean, lineage_reset: boolean, access_revoked: boolean): boolean;

export function mpOrderPageChildren(page_ids: readonly string[], parent_ids: readonly string[], positions: readonly string[]): number[];

export function mpPlanDocxMedia(clean_path: string, entry_paths: readonly string[]): MbtDocxPathsPlan;

export function mpPlanBucketEntryPaths(bucket_is_zip: readonly boolean[], bucket_stems: readonly string[], bucket_counts: readonly number[], flat_paths: readonly string[]): string[];

export function mpIsImportTextPath(clean_path: string): boolean;

export function mpShouldSkipImportPath(clean_path: string): boolean;

export function mpDefaultWorkspaceName(webkit_rel_path: string, file_name: string, fallback: string): string;

export function mpPlanExportBatchSizes(est_bytes: readonly number[], max_pages: number, max_bytes: number): number[];

export function mpFormatMigrationFinish(verb: string, failed_count: number, created: number, updated: number, skipped: number, unchanged: number): MbtMigrationFinishSummary;

export function mpBuildWrapSourceKey(parent_page_id: string, wrap_in_root_title: string): string;

export function mpParsePendingNotionSession(raw: string, now_ms: number): MbtNotionSessionParsed;

export function eeValidateEarlyInput(text_len: number, want_focus: boolean, shell_composing: boolean, append_at_end: boolean): MbtEarlyInputDecision;

export function eeClassifyDeliverSignIn(has_last_error: boolean, last_error_msg: string, response_ok: boolean, has_resp_error: boolean, resp_error: string): MbtDeliverSignInResult;

export function eeFilterBoundTabs(tab_ids: readonly number[], clean_hrefs: readonly string[], raw_titles: readonly string[], currents: readonly boolean[], actives: readonly boolean[]): MbtBoundTabItem[];

export function eeFilterRecentItems(paths: readonly string[], clean_hrefs: readonly string[], raw_titles: readonly string[]): MbtRecentItem[];

export function eeValidateStartConversation(id: string, body: string, has_request_key: boolean, request_key: string, has_client_message_id: boolean, client_message_id: string, has_raw_question: boolean, raw_question_len: number, has_title: boolean, raw_title: string, has_space_id: boolean, space_id: string, has_label: boolean, raw_label: string): MbtStartConvValidation;

export function eeBuildStageQuote(raw_text: string, clean_href: string, fallback_host: string, raw_label: string, has_html: boolean, raw_html: string, has_id: boolean, raw_id: number, now_ms: number): MbtStageQuoteResult;

export function eeIsPlainLeftClick(button: number, meta_key: boolean, ctrl_key: boolean, shift_key: boolean, alt_key: boolean): boolean;

export function eeParsePositiveIntParam(raw: string): number;

export function eeClampContentHeight(height: number): number;

export function eeClampPendingSends(count: number): number;

export function eeFilterPlayBuckets(raw_buckets: readonly string[]): string[];

export function eeIsPlayConsoleUrl(protocol: string, hostname: string, pathname: string): boolean;

export function eeValidateOpenedChannel(id: string, space_id: string, path: string, serialized_len: number): boolean;

export function eeClassifySessionReply(msg_type: string, has_token: boolean, token_len: number): string;

export function eeValidateUser(has_id: boolean, id: string, has_email: boolean, email: string, has_name: boolean, name: string, has_avatar: boolean, avatar: string): MbtEmbedUserResult;

export function eeFormatEmbedTitle(raw: string): string;

export function eeIsPlayBucket(s: string): boolean;

export function eeIsValidClientMessageId(id: string): boolean;

export function eeIsValidMessageId(id: string): boolean;

export function eeIsAppConversationOpenPath(path: string): boolean;

export function eeIsAppConversationPath(path: string): boolean;

export function erDecideBoundaryDelivery(outcome: string): string;

export function erIsRecentWindow(recorded_at: number, now_ms: number, window_ms: number): boolean;

export function erClampStackFrames(count: number): number;

export function erClassifyDeliveryStatus(has_status: boolean, status_code: number): string;

export function erNormalizeServiceWorkerError(raw_kind: string, raw_path: string): MbtSwErrorNormalized;

export function erShouldAcceptResourceError(unloading: boolean, is_signed_in: boolean, is_online: boolean, report_count: number, has_last_sent: boolean, last_sent_at: number, now_ms: number): boolean;

export function erClassifyResourceProbeOutcome(probe_status: string): string;

export function erShouldDropResourceByBuild(build_status: string, versioned_asset: boolean): boolean;

export function erIsScreenBoundaryEvent(has_boundary_mechanism: boolean, operation_tag: string): boolean;

export function erClassifyResourceTag(raw_tag: string): MbtResourceFailureSpec;

export function erClassifyLiveBuildPayload(current_build_id: string, latest_build_id: string): string;

export function erClassifyAssetProbeResponse(http_status: number, response_ok: boolean, current_build_id: string, response_build_id: string, pathname: string, content_type: string): MbtProbeAssetDecision;

export function erHasExpectedStaticAssetMime(pathname: string, content_type: string): boolean;

export function erIsVersionedStaticAssetPath(pathname: string): boolean;

export function arAssembleAuthoredReleaseNotes(part_files: readonly string[], part_texts: readonly string[]): string;

export function arOrderedReleaseNoteFiles(present_files: readonly string[]): string[];

export function arHasCompleteDesktopMacAssets(tag_name: string, asset_names: readonly string[]): boolean;

export function arSortStableWaveTags(version: string, refs: readonly string[]): string[];

export function arParseStableWaveNumber(version: string, ref_str: string): number;

export function arSelectLatestPublishedReleaseIndex(tags: readonly string[], drafts: readonly boolean[], prereleases: readonly boolean[], eligibles: readonly boolean[], tag_prefix: string): number;

export function arCompareReleaseVersions(left: string, right: string): number;

export function arSplitOAuthScopes(raw: string): string[];

export function arFilterOAuthPrompt(raw_prompt: string): string;

export function arClassifySessionCheck(has_user_id: boolean, has_user_email: boolean, has_jwt: boolean, through_app: boolean): string;

export function arExpiresAtSeconds(epoch_ms: number): number;

export function arEmailsMatch(a: string, b: string): boolean;

export function arIsPasskeyCancelCode(code: string): boolean;

export function arSignInStep(two_factor_redirect: boolean): string;

export function arResolveAccountUrl(hub_url: string, auth_origin: string, through_app: boolean, has_window: boolean, window_origin: string, shares_site: boolean, native_auth_route: string, browser_auth_route: string): string;

export function atIsClientHttpStatus(has_status: boolean, status: number): boolean;

export function atValidateStreamTicket(raw_ticket: string, expires_at_ms: number, has_att_id: boolean, has_att_mime: boolean, att_size: number): MbtStreamTicketValidation;

export function atCacheEvictionExcessCount(key_count: number, is_coarse_mobile: boolean): number;

export function atParseProductMediaHeaders(hdr_id: string, hdr_name: string, hdr_content_type: string, hdr_version: number, hdr_attachment_size: number, hdr_content_length: number, request_attachment_id: string, body_type: string, body_size: number): MbtParsedMediaHeaders;

export function atClassifyRangeStatus(status: number, total_ranges: number, attempt: number, max_attempts: number): string;

export function atPlanParallelRanges(url: string, expected_size: number, chunk_bytes_in: number, concurrency_in: number): MbtRangeDownloadPlan;

export function atResolveStreamUrl(has_direct_origin: boolean, direct_origin: string, is_ios: boolean, hub_stream_path: string, web_stream_path: string, ticket: string): string;

export function atShouldUseParallelDownload(expected_size: number, is_coarse_mobile: boolean): boolean;

export function atMediaCacheLimits(is_coarse_mobile: boolean): MbtMediaCacheLimits;

export function atMediaCacheKey(channel_id: string, message_id: string, attachment_id: string): string;

export function atDedupeAttachmentIndices(attachment_ids: readonly string[]): number[];

export function atPlanMultipartUpload(file_size: number, expected_part_bytes: number, expected_part_count: number, status_part_bytes: number, status_part_count: number, status_uploaded_parts: number, has_uploaded_part_numbers: boolean, uploaded_part_numbers: readonly number[], parallel_parts_flag: boolean, hash_part_bytes: number, hash_part_states_len: number, max_concurrency: number): MbtMultipartPlan;

export function atUploadProgressPercent(loaded_bytes: number, total_bytes: number): number;

export function atHashProgressPercent(raw_percent: number): number;

export function atShouldFallbackDirectPut(is_api_error: boolean, status: number, code: string, direct_confirmed: boolean): boolean;

export function atClassifyErrorPayload(has_error_msg: boolean, error_msg: string, has_code: boolean, code: string, has_retryable: boolean, retryable_val: boolean, fallback: string, status: number): MbtApiErrorPlan;

export function atWebProxyPath(hub_path: string): string;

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

export function ssPlanChannelSwitchComplete(input: MbtSwitchCompleteInput): MbtSwitchCompletePlan;

export function ssPlanSwitchStalledStage(input: MbtSwitchStalledStageInput): MbtSwitchStalledStageResult;

export function ssPlanSwitchCheckpointArm(input: MbtSwitchCheckpointInput): MbtSwitchCheckpointPlan;

export function ssPlanChannelSwitchIntent(input: MbtSwitchIntentInput): MbtSwitchIntentPlan;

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

export function scAlternativesCopyJaJson(): string;

export function scAlternativesCopyZhTwJson(): string;

export function scAlternativesCopyZhJson(): string;

export function scAdjacentPlatformsJson(): string;

export function scControlPlanesJson(): string;

export function scDirectCompetitorsJson(): string;

export function voiceFormatDiagnosticsSummaryJson(snapshot_json: string): string;

export function voiceCollectorReduceSampleJson(agg_json: string, sample_json: string, max_samples: number, current_samples_len: number): string;

export function voiceCollectorReduceEventJson(agg_json: string, kind: string, tag: string | undefined, has_value: boolean, value: number, started_at_ms: number, at_ms: number, max_events: number, current_events_len: number): string;

export function voiceSamplePeerStatsJson(entries_json: string, seq: number, elapsed_ms: number, at_ms: number, local_track_id: string | undefined, previous_json: string | undefined): string;

export function voiceClassifySidebandEvent(kind: string): string | undefined;

export function voiceClassifyDataChannelEventJson(raw: string): string | undefined;

export function voiceExtractTrackSettingsJson(raw_json: string, content_hint: string | undefined): string;

export function voiceNormalizePeerStateTag(raw: string | undefined): string | undefined;

export function timelineFoldPlanJson(input_json: string): string;

export function timelineFormatPrStatusLabel(status: string, release_label: string | undefined): string;

export function timelineParseWorkflowPrEventJson(run_names: string, body: string, run_commit_sha: string | undefined, fallback_sha: string | undefined, is_running_or_handed_off: boolean, verdict: string | undefined, known_by_num_json: string, known_by_sha_json: string): string | undefined;

export function timelineParsePrRefFromTextJson(text: string): string | undefined;

export function timelineExtractCommitSha(candidates: readonly string[], body: string): string | undefined;

export function timelinePrReviewBadgeCopyJson(badge_kind: string, pending_count: number): string | undefined;

export function timelinePrFactKey(repository: string, number: number): string;

export function tcbLedgerContextMatches(current_doc: string, transformed_pos: number, left_ctx: string, right_ctx: string): boolean;

export function tcbPrepareSemanticLedger(op_id: string, prev_op_id: string | undefined, depends_on_op_id: string | undefined, settled_ids: readonly string[], settled_disps: readonly string[]): TcbLedgerPrep;

export function tcbAnalyzeStaleSafeCompletion(current_doc: string, base_draft: string, proposed_next: string): TcbStaleCompletionAnalysis;

export function tcbReduceImeEnvelopePlan(kind: string, is_trusted: boolean, has_data: boolean, data: string, prev_phase: string, next_phase: string, emit_write: boolean, prev_candidate: string, prev_from: number, prev_to: number, event_from: number, event_to: number, prev_focus_gesture: boolean): TcbImeEnvelopeDecision;

export function overviewRankLiveFlowCandidatesJson(channels_json: string, space_id: string, bound_channel_id: string | undefined): string;

export function overviewCanShowLiveControl(can_manage: boolean, enabled: boolean, has_channel_id: boolean, hostname: string | undefined): boolean;

export function overviewSystemStatusJson(input_json: string): string | undefined;

export function overviewSystemVisibleMachinesIndicesJson(machines_json: string, limit: number): string;

export function overviewSystemCellAttention(brief: string): string;

export function overviewSystemHarnessShortName(harness: string): string;

export function overviewBriefingDiscussionPlanJson(window_label: string, part_label: string | undefined, page_ids: readonly string[], readable_ids: readonly string[]): string;

export function overviewTreeKey(head_revs: readonly number[], summary_revs: readonly number[]): string;

export function overviewDigestSignalsJson(input_json: string, limit: number): string;

export function overviewAttentionKeyJson(channels_json: string): string;

export function overviewWaitsIndicesJson(channels_json: string, requests_json: string): string;

export function overviewNeedsOrderJson(request_refs: readonly string[], request_ats: readonly string[], request_ms: readonly number[], wait_ids: readonly string[], wait_ats: readonly string[], wait_ms: readonly number[]): string;

export function overviewKeptOrderJson(current_keys: readonly string[], handled_keys: readonly string[], handled_afters: readonly (string | undefined)[]): string;

export function overviewNeedsByAgeIndicesJson(at_ms: readonly number[], now_ms: number): string;

export function overviewSeenThroughIndex(has_seen: boolean, seen_ms: number, created_at_ms: readonly number[]): number;

export function overviewChangesIndicesJson(updated_at_ms: readonly number[], has_seen: boolean, seen_ms: number, now_ms: number): string;

export function overviewListsIndicesJson(results_json: string, handled_json: string): string;

export function overviewResultKey(page_id: string, revision: number): string;

export function overviewIsVirtualPageId(page_id: string | undefined): boolean;

export function mentionPlanComposerSpansJson(input_json: string): string;

export function mentionMergeInvocationTargetsJson(input_json: string): string;

export function mentionSplitSegmentsPlanJson(text_len: number, matches_json: string): string;

export function mentionDirectoryPartitionJson(by_token_keys: readonly string[], all_tokens: readonly string[], broadcast_names: readonly string[]): string;

export function mentionExtractWrittenLaunchToken(source_mention: string | undefined, instance_id: string): string | undefined;

export function mentionHasOrdinalSuffix(text: string): boolean;

export function mentionStatusSubjectId(target_id: string, target_kind: string): string;

export function mentionAgentSubjectId(id: string): string;

export function mentionChipLabel(text: string, target_label: string, token: string | undefined): string;

export function invocationMatchMessageLaunchesJson(input_json: string): string;

export function invocationLaunchInstanceOrdinal(instance_id: string | undefined): number;

export function invocationStartupDuration(times_ms: readonly number[]): string | undefined;

export function invocationLifecycleRefusalViewJson(bodies: readonly string[], first_sent_at: string | undefined, kind: string): string;

export function invocationControlNextStepJson(target: string, text: string, outcome_json: string | undefined, handoff_body: string | undefined): string | undefined;

export function invocationControlViewJson(invocation_json: string, outcome_json: string | undefined, notice_json: string | undefined, fresh: boolean): string;

export function invocationTurnInterruptViewJson(notices_json: string | undefined, fresh: boolean): string;

export function invocationStopViewJson(receipts_json: string, summary_phase: string, summary_accepted: number, fresh: boolean, unavailable: boolean, notices_json: string | undefined): string;

export function invocationHandoffSuccessorLaunchIndex(source_mentions: readonly string[], created_ats: readonly string[], mention_text: string, head_text: string | undefined): number;

export function invocationHandoffViewJson(record_json: string | undefined, auto: boolean, fresh: boolean, unavailable: boolean, failure_detail: string | undefined, reborn_failure_message: string | undefined): string;

export function invocationContinuationViewJson(record_json: string, unavailable: boolean, failure_detail: string | undefined, reborn_failure_message: string | undefined): string;

export function invocationSummonViewJson(launch_json: string, records_json: string, unavailable: boolean, failure_detail: string | undefined): string;

export function invocationFailureDescription(code: string): string;

export function invocationFailureStageLabel(stage: string): string;

export function invocationInstanceCallViewJson(input_json: string): string;

export function invocationWorkingFor(started_at_ms: number, now_ms: number): string;

export function invocationChipStatusJson(label: string, detail: string, animate: boolean): string;

export function wspPartitionChannelEventIndicesJson(event_channel_ids: readonly string[], wanted_channel_ids: readonly string[]): string;

export function wspAgentInstanceDisplayStatus(has_instance: boolean, inst_status: string, inst_rest: string, inst_offline_reason: string, is_live_status: boolean, runtime_waiting: boolean, runtime_retrying: boolean, fallback_status: string, has_agent_id: boolean, latest_phase: string): string;

export function wspSortWorkEventIndices(is_work_flags: readonly boolean[], timestamps: readonly number[]): number[];

export function wspIsAgentTraceEvent(event_channel_id: string, event_instance_id: string, event_agent_id: string, event_target_agent_id: string, event_agent_name: string, target_channel_id: string, target_instance_scoped: boolean, target_instance_ids: readonly string[], target_exact_instance_ids: readonly string[], target_id: string, target_name: string, ignore_instance_scope: boolean): boolean;

export function wspIsTraceDeltaPhase(phase: string): boolean;

export function wspAgentInstancePresenceLabel(status: string, rest: string, activity: string, offline_reason: string, usage_limit_severity: string): string;

export function wspPresenceStatusLabel(status: string, rest: string, activity: string, offline_reason: string): string;

export function wspPresenceDisplayStatus(status: string, rest: string, offline_reason: string): string;

export function wspIsMachineOffline(status: string, offline_reason: string): boolean;

export function wspIsOlderThan(parsed_time_ms: number, now_ms: number, max_age_ms: number): boolean;

export function vscClassifyObservedMessageJson(input_json: string): string;

export function vscEvaluateReceiptJson(receipt_json: string, task_id: string, call_id: string, has_voice_action: boolean, voice_action_kind: string, voice_action_call_id: string, voice_action_handoff_id: string): string;

export function vscSupersedeHandoffIndices(handoff_ids: readonly string[], statuses: readonly string[], except_handoff_id: string): number[];

export function vscShouldBufferOpeningGreeting(role: string, has_user_spoken: boolean, has_transcript_msg_id: boolean, mode: string, has_channel: boolean, has_ensure_promise: boolean): boolean;

export function vscIsConflictError(status: number, code: string): boolean;

export function vscIsBlockedByRestricted(mode: string, channel_is_restricted: boolean, open_write_allowed: boolean, surface_is_restricted: boolean): boolean;

export function vscIsTargetChannelWriteAllowed(mode: string, channel_is_restricted: boolean, open_write_allowed: boolean): boolean;

export function vscCleanSpeechText(unwrapped_text: string, max_chars: number): string;

export function vscStripCodeFences(raw_body: string): string;

export function vscFormatChannelTaskBody(summon: string, task: string): string;

export function vscFormatTranscriptBlockJson(turns_json: string, max_chars: number): string;

export function vscSelectChannelActiveAgentSummonJson(messages_json: string): string | undefined;

export function vscSelectBackingAgentIndexJson(registrations_json: string, user_id: string, voice_machine_id: string): number;

export function vscParseSummonLabels(summon: string): MbtSummonLabels;

export function vscHasExplicitMention(task: string): boolean;

export function vscBuildHandoffSurface(mode: string, surface_kind: string, surface_id: string, surface_is_restricted: boolean, has_anchored_channel: boolean, anchored_channel_id: string): MbtHandoffSurface;

export function svwBuildAnnouncementJson(input_json: string): string;

export function svwCheckResourceChanged(scope: string, resource: string): MbtResourceChangedPlan;

export function svwFormatWaitingRequestUpdate(req_id: string, channel_name: string, page_name: string, title: string): MbtFormattedWatchUpdate;

export function svwFormatOverviewUpdate(page_id: string, title: string, rev: number, authors: readonly string[], text: string): MbtFormattedWatchUpdate;

export function svwFormatPageUpdate(page_id: string, title: string, has_rev: boolean, rev: number, diff: string): MbtFormattedWatchUpdate;

export function svwFormatChannelUpdate(channel_id: string, channel_name: string, msg_id: string, has_seq: boolean, seq: number, author: string, normalized: string, is_edit: boolean): MbtFormattedWatchUpdate;

export function svwSelectPollBatch(candidate_ids: readonly string[], cursor: number, limit: number): MbtPollBatchResult;

export function svwMatchesRemoveTarget(target: string, watch_id: string, label: string, channel_ids: readonly string[], channel_names: readonly string[], page_ids: readonly string[], page_titles: readonly string[]): boolean;

export function svwIsRemoveAllTarget(target: string): boolean;

export function svwMatchesWatchFilters(authors: readonly string[], keywords: readonly string[], candidate_author: string, haystack: string): boolean;

export function svwBuildWatchLabel(custom_label: string, targets: readonly string[]): string;

export function svwDescribeWatchTargets(scope: string, channel_display_names: readonly string[], page_display_titles: readonly string[]): string[];

export function svwClampIntervalSeconds(mode: string, has_raw: boolean, raw: number): number;

export function svwNormalizeTokenList(values: readonly string[]): string[];

export function svwNormalizeBody(raw: string): string;

export function svdPlanSendStageJson(active_surface_kind: string, active_surface_id: string, active_surface_title: string, active_channel_id: string, focused_block_id: string, directive_text: string, channels_json: string): string;

export function svdFormatUnwatchReply(removed_labels: readonly string[], remaining: number): MbtUnwatchReply;

export function svdFormatWatchStartedReply(label: string, id: string, mode: string): string;

export function svdPlanWatchDirectiveJson(target_text: string, has_watcher: boolean, voice_channel_id: string, channels_json: string, pages_json: string): string;

export function svdIsCurrentChannelAlias(target: string): boolean;

export function svcFormatToolReadResult(label: string, blocks: readonly string[]): string;

export function svcResolveVoiceTargetIndex(query: string, ids: readonly string[], names: readonly string[], strip_hash: boolean): number;

export function svcDiffPageDocument(has_previous: boolean, previous_text: string, next_text: string, page_title: string): string | undefined;

export function svcFormatPageContent(page_id: string, page_title: string, markdown: string, token_budget: number, max_item_chars: number): string[];

export function svcFormatChannelContentJson(input_json: string): string[];

export function svcFormatSpaceDirectoryJson(input_json: string): string;

export function svcToMessageEntryJson(msg_json: string, include_author_user_id: boolean, is_activity: boolean): string;

export function svcEstimateRealtimeTokens(text: string): number;

export function svcIsOpenVoiceChannel(mode: string): boolean;

export function svcIsOpenVoicePage(access_mode: string): boolean;

export function ptmBuildSummaryLabels(total_turns: number, total_duration_ms: number, total_actions: number, total_reads: number, actor_labels: readonly string[], actor_lines: readonly string[]): MbtProofSummaryLabels;

export function ptmFormatActorProofLine(turn_count: number, duration_ms: number, action_count: number, reads_total: number, reads_detail_label: string): string;

export function ptmPlanActorGroupsJson(input_json: string): string;

export function ptmPlanMergeTrace(existing_ids: readonly string[], incoming_id: string): MbtMergeTracePlan;

export function ptmResolveExplicitSubjectBlockId(activity_subject: string, meta_subject: string, parent_message_id: string, after_message_id: string): string | undefined;

export function ptmActorKey(sender_instance_id: string, sender_kind: string, sender_id: string, author: string): string;

export function ptmFormatDuration(total_ms: number): string;

export function paNiceCeiling(value: number): number;

export function paBucketGroupsJson(dates: readonly string[], max_bars: number): string;

export function paWeeklyRetentionJson(users_json: string, today: number, cohorts: number): string;

export function paActivationFunnelJson(users_json: string, has_user_access: boolean, start_day: number, end_day: number): string;

export function paRegisteredSeriesJson(points_json: string, registered: number): string;

export function paFormatPercent(has_share: boolean, share: number): string;

export function paFormatChange(has_change: boolean, change: number): string | undefined;

export function paChange(has_current: boolean, current: number, has_previous: boolean, previous: number): MbtAdminChangeResult;

export function paPeriodFiguresJson(points_json: string, users_json: string, start_day: number, end_day: number): string;

export function paActivePeopleJson(users_json: string, start_day: number, end_day: number): number;

export function paRecentActiveDays(active_days: readonly number[], today: number, span: number): number;

export function paPeriodBoundsJson(activity_json: string, range_key: string): MbtAdminPeriodBounds;

export function paFirstActiveDateJson(activity_json: string): string | undefined;

export function paRangeDays(key: string): number;

export function paFormatAdminDay(date: string): string;

export function paDateOf(day: number): string;

export function paDayNumber(date: string): number;

export function mctProjectJson(input_json: string): string;

export function ilFormatProgress(has_progress: boolean, label: string, detail: string): string | undefined;

export function ilResolvePhaseSince(has_progress: boolean, progress_state: string, progress_phase_since: number, progress_authoritative: boolean, has_working: boolean, working_is_active: boolean, working_verb: string, working_since: number): MbtPhaseSinceResult;

export function ilLiveLabel(has_entry: boolean, state: string, tool_name: string): string | undefined;

export function ilClearLiveWorkJson(worker_json: string, message_id: string, now: number): string;

export function ilApplyFrameJson(held_json: string, frame_json: string, now: number, tool_diff_max_chars: number): string;

export function ilIsValidFrameJson(raw_json: string, append_max_chars: number): boolean;

export function ivmSampleOpacityKeyframes(track: MbtSpringTrackInput, duration: number, samples: number): number[];

export function ivmSampleImageKeyframes(x_track: MbtSpringTrackInput, y_track: MbtSpringTrackInput, scale_track: MbtSpringTrackInput, has_opacity: boolean, opacity_track: MbtSpringTrackInput, duration: number, samples: number): MbtImageKeyframe[];

export function ivmSpringDurationMs(tracks: readonly MbtSpringTrackInput[], max_ms: number): number;

export function ivmEvaluateSpring(from_value: number, from_velocity: number, target: number, elapsed: number, response: number, damping: number): MbtMotion;

export function ivmAdvanceChannel(value: number, velocity: number, mode: string, target: number, min_v: number, max_v: number, response: number, damping: number, epsilon: number, dt: number): MbtChannelStepResult;

export function ivmLandingVelocity(value: number, target: number, velocity: number, response: number): number;

export function ivmStepCoast(value: number, velocity: number, min_v: number, max_v: number, dt: number, response: number, damping: number): MbtMotion;

export function ivmStepSpring(value: number, velocity: number, target: number, dt: number, response: number, damping: number): MbtMotion;

export function ivmProject(velocity: number, deceleration_rate: number): number;

export function ivmReleaseVelocityPlan(samples: readonly MbtMotionSample[], window_ms: number): MbtReleaseVelocityPlan;

export function ivmThumbnailView(thumb_x: number, thumb_y: number, thumb_w: number, thumb_h: number, image_w: number, image_h: number): MbtViewTransform;

export function ivmElasticScale(scale: number, max_scale: number): number;

export function ivmElasticView(view_scale: number, view_x: number, view_y: number, image_w: number, image_h: number, vp_w: number, vp_h: number): MbtViewTransform;

export function ivmResist(value: number, min_v: number, max_v: number, dimension: number): number;

export function ivmRubberband(overshoot: number, dimension: number, constant: number): number;

export function ivmSettleView(view_scale: number, view_x: number, view_y: number, image_w: number, image_h: number, vp_w: number, vp_h: number, max_scale: number, anchor_x: number, anchor_y: number): MbtViewTransform;

export function ivmPinchView(start_scale: number, start_x: number, start_y: number, start_anchor_x: number, start_anchor_y: number, anchor_x: number, anchor_y: number, scale: number): MbtViewTransform;

export function ivmPanLimits(image_w: number, image_h: number, vp_w: number, vp_h: number, scale: number): MbtPoint;

export function ivmClamp(value: number, min_v: number, max_v: number): number;

export function fsdBuildMultiPlanJson(span_json: string, has_middle_barrier: boolean, valid: boolean, first_start: number, last_end: number, caret_offset: number, replacement: string): string;

export function fsdBuildSinglePlanJson(only_json: string, valid: boolean, start: number, end: number, caret_offset: number, replacement: string): string;

export function fsdPrepareSelectionJson(raw_slices_json: string, replacement_len: number): string;

export function clResolveChannelRouteIndex(channel_ids: readonly string[], channel_space_ids: readonly string[], channel_norm_ids: readonly string[], channel_norm_public_ids: readonly string[], channel_norm_route_keys: readonly string[], raw_key: string, decoded_key: string, normalized_key: string, filter_space_id: string): number;

export function clResolveCachedSpaceId(channel_space_ids: readonly string[], channel_norm_space_ids: readonly string[], raw_key: string, normalized_key: string): string | undefined;

export function clResolveSpaceRouteKey(space_ids: readonly string[], space_names: readonly string[], space_norm_ids: readonly string[], space_norm_keys: readonly string[], raw_key: string, normalized_key: string): string | undefined;

export function clParseInternalPath(segments: readonly string[], search_channel: string): MbtInternalPathTarget;

export function clRouteChannelTarget(raw_key: string, decoded_key: string): MbtRouteChannelTarget;

export function clRouteEntityTokenFromKey(key: string, prefix: string): string | undefined;

export function clExactChannelIdFromDecodedKey(decoded: string): string | undefined;

export function clChannelRouteKey(name: string, id: string): string;

export function clSpaceRouteKey(has_space: boolean, space_name: string, space_id: string, fallback_id: string): string;

export function clChannelTitle(name: string, id: string): string;

export function clSanitizeRouteSlug(value: string): string;

export function clEntityToken(id: string, prefix: string): string;

export function clEffectiveShareState(has_overlay: boolean, overlay_has_public_id: boolean, overlay_public_id: string, overlay_has_public_slug: boolean, overlay_public_slug_is_null: boolean, overlay_public_slug: string, overlay_has_published: boolean, overlay_published: boolean, overlay_has_mode: boolean, overlay_mode: string, base_has_public_id: boolean, base_public_id: string, base_has_public_slug: boolean, base_public_slug: string, base_published: boolean, base_mode: string): MbtEffectiveShareState;

export function clShareSnapshotTag(version_str: string, updated_at: string, mode: string, published: boolean, has_public_slug: boolean, public_slug: string): string;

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

export function wvmResolveCollaborativeCursorTree(input: WvmResolveCursorTreeInput): WvmResolvedCursorTree;

export function wvmPlanCursorBaseline(input: WvmCursorBaselineInput): WvmCursorBaselinePlan;
