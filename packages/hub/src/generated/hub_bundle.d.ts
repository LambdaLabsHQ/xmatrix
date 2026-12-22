// Generated from packages/hub/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface BlockStreamRegistry {

}

export interface EditWakeTracker {

}

export interface LiveOutputEngine {

}

export interface LiveWatchesEngine {

}

export interface MbtActivityEnvelopeInput {
  readonly keys: string[];
  readonly hasAfter: boolean;
  readonly afterRaw: string;
  readonly hasUnder: boolean;
  readonly underRaw: string;
  readonly hasMessageId: boolean;
  readonly messageIdRaw: string;
}

export interface MbtActivityEnvelopeResult {
  readonly ok: boolean;
  readonly errorCode: string;
  readonly errorReason: string;
  readonly afterMessageId: string;
  readonly underMessageId: string;
  readonly clientMessageId: string;
}

export interface MbtActivityPlacementPlan {
  readonly inferredAfterMessageId: string;
  readonly effectiveAfterMessageId: string;
  readonly prAnchorUnder: string;
}

export interface MbtAgentAnchorView {
  readonly found: boolean;
  readonly channelId: string;
  readonly blockId: string;
  readonly hasCharOffset: boolean;
  readonly charOffset: number;
  readonly hasCharEnd: boolean;
  readonly charEnd: number;
}

export interface MbtAgentRestPlan {
  readonly shouldPush: boolean;
  readonly attentionInputJson: string;
}

export interface MbtAttentionRouteEffect {
  readonly shouldBroadcast: boolean;
  readonly recipients: string[];
  readonly frameJson: string;
}

export interface MbtBindingValidationResult {
  readonly ok: boolean;
  readonly source: string;
  readonly field: string;
}

export interface MbtBlockStateProbe {
  readonly hasLocal: boolean;
  readonly localEntity: number;
  readonly localLive: number;
  readonly hadVisibleText: boolean;
}

export interface MbtBlockStatePublishEffect {
  readonly recipients: string[];
  readonly immediate: boolean;
}

export interface MbtBlockStreamCloseFinish {
  readonly cancelDisconnectAbort: boolean;
  readonly recoverStallNotice: boolean;
  readonly publishStateFrame: boolean;
}

export interface MbtBlockStreamCloseGuard {
  readonly allowed: boolean;
  readonly code: string;
  readonly error: string;
}

export interface MbtBlockStreamCloseRecovery {
  readonly shouldReopen: boolean;
  readonly channelId: string;
  readonly blockId: string;
  readonly authorLabel: string;
  readonly mode: string;
  readonly initialText: string;
  readonly hasBaseBody: boolean;
  readonly baseBody: string;
  readonly hasExpectedEntityVersion: boolean;
  readonly expectedEntityVersion: number;
  readonly placementJson: string;
  readonly fromJson: string;
  readonly hasSince: boolean;
  readonly since: number;
  readonly minLiveRev: number;
  readonly principalJson: string;
}

export interface MbtBlockStreamDeltaEffect {
  readonly action: string;
  readonly reopenChannelId: string;
  readonly reopenBlockId: string;
  readonly reopenAuthorLabel: string;
  readonly reopenMode: string;
  readonly reopenInitialText: string;
  readonly reopenInitialSeq: number;
  readonly hasBaseBody: boolean;
  readonly reopenBaseBody: string;
  readonly hasExpectedEntityVersion: boolean;
  readonly reopenExpectedEntityVersion: number;
  readonly reopenPlacementJson: string;
  readonly reopenFromJson: string;
  readonly hasSince: boolean;
  readonly reopenSince: number;
  readonly reopenMinLiveRev: number;
  readonly reopenPrincipalJson: string;
}

export interface MbtBlockStreamDeltaInput {
  readonly instanceId: string;
  readonly channelId: string;
  readonly blockId: string;
  readonly seq: number;
  readonly appendText: string;
  readonly resOk: boolean;
  readonly resDuplicate: boolean;
  readonly resCode: string;
  readonly hasStateFrame: boolean;
  readonly stateFrameLiveRev: number;
  readonly maxBodyBytes: number;
}

export interface MbtBlockStreamOpenCommitInput {
  readonly instanceId: string;
  readonly channelId: string;
  readonly blockId: string;
  readonly mode: string;
  readonly authorLabel: string;
  readonly placementJson: string;
  readonly fromJson: string;
  readonly hasSince: boolean;
  readonly since: number;
  readonly hasBaseBody: boolean;
  readonly baseBody: string;
  readonly hasExpectedEntityVersion: boolean;
  readonly expectedEntityVersion: number;
  readonly principalJson: string;
  readonly initialText: string;
  readonly hasStateFrameLiveRev: boolean;
  readonly stateFrameLiveRev: number;
  readonly minLiveRev: number;
  readonly maxBodyBytes: number;
}

export interface MbtBlockStreamOpenPrep {
  readonly minLiveRev: number;
  readonly hasSince: boolean;
  readonly since: number;
}

export interface MbtBlockStreamResultInput {
  readonly requestId: string;
  readonly channelId: string;
  readonly blockId: string;
  readonly action: string;
  readonly ok: boolean;
  readonly hasEntityVersion: boolean;
  readonly entityVersion: number;
  readonly hasSequence: boolean;
  readonly sequence: number;
  readonly hasBody: boolean;
  readonly body: string;
  readonly hasNotice: boolean;
  readonly notice: string;
  readonly code: string;
  readonly error: string;
}

export interface MbtCatchupDedupDecision {
  readonly keepFlags: boolean[];
  readonly updateFirstJoinedCount: boolean;
  readonly newPendingEditCatchupCount: number;
}

export interface MbtCatchupFrameMeta {
  readonly frameType: string;
  readonly hasEditedAt: boolean;
  readonly hasWakeEntityVersion: boolean;
  readonly wakeEntityVersion: number;
  readonly hasMsgEntityVersion: boolean;
  readonly msgEntityVersion: number;
  readonly channelId: string;
  readonly messageId: string;
  readonly hasPendingEditCatchupCount: boolean;
}

export interface MbtClearedChannelDrafts {
  readonly channelId: string;
  readonly clearedFramesJson: string[];
  readonly releasedBlockIds: string[];
  readonly releasedUserNames: string[];
}

export interface MbtCommitDraftClearEffect {
  readonly recipients: string[];
  readonly clearedFramesJson: string[];
  readonly releasedBlockIds: string[];
  readonly releasedUserNames: string[];
}

export interface MbtConnectErrorPreDecision {
  readonly action: string;
  readonly errorCode: string;
}

export interface MbtConnectRecoveryDecision {
  readonly action: string;
  readonly errorCode: string;
  readonly recoveredStatus: string;
  readonly recoveredVersion: number;
  readonly setRunStatusRunning: boolean;
}

export interface MbtConnectedAgentInput {
  readonly agentId: string;
  readonly instanceId: string;
  readonly channelInstanceId: string;
  readonly ownerUserId: string;
  readonly agentName: string;
  readonly runtimeKind: string;
  readonly email: string;
  readonly runId: string;
  readonly executionKey: string;
  readonly channelId: string;
  readonly machineId: string;
  readonly hostId: string;
  readonly cwd: string;
  readonly instanceStatus: string;
  readonly nowIso: string;
  readonly runContextJson: string;
  readonly summaryPresentationJson: string;
  readonly presentationJson: string;
}

export interface MbtControlSwitchCandidate {
  readonly sessionIndex: number;
  readonly channelId: string;
  readonly agentId: string;
  readonly agentName: string;
  readonly channelInstanceId: string;
}

export interface MbtControlSwitchResultInput {
  readonly instanceId: string;
  readonly requestId: string;
  readonly selected: string;
  readonly current: string;
  readonly hasOptions: boolean;
  readonly includeSwitchReceipt: boolean;
  readonly hasValue: boolean;
  readonly value: string;
  readonly hasError: boolean;
  readonly error: string;
  readonly interruptedTurn: boolean;
  readonly queued: boolean;
}

export interface MbtControlSwitchSelection {
  readonly outcome: string;
  readonly selected: string;
  readonly message: string;
}

export interface MbtDocWindowRecipientsInput {
  readonly channelId: string;
  readonly isUpdate: boolean;
  readonly wakeAllLiveAgents: boolean;
  readonly wakeOnlyTargetedSubscribers: boolean;
  readonly hasWakeSubscribers: boolean;
  readonly wakeSubscriberInstanceIds: string[];
  readonly fromKind: string;
  readonly fromInstanceId: string;
  readonly fromAgentId: string;
  readonly fromIdentityId: string;
  readonly hasEditedBy: boolean;
  readonly editedByKind: string;
  readonly editedByInstanceId: string;
  readonly editedByAgentId: string;
  readonly editedByIdentityId: string;
  readonly sessions: MbtFanoutSessionMeta[];
}

export interface MbtDraftExpiryProbe {
  readonly key: string;
  readonly updatedAt: number;
  readonly expiresAt: number;
}

export interface MbtDropReportEffect {
  readonly shouldReport: boolean;
  readonly wrongChannel: number;
  readonly invalid: number;
}

export interface MbtFanoutPlanInput {
  readonly channelId: string;
  readonly isUpdate: boolean;
  readonly fromKind: string;
  readonly fromInstanceId: string;
  readonly fromAgentId: string;
  readonly fromIdentityId: string;
  readonly hasEditedBy: boolean;
  readonly editedByKind: string;
  readonly editedByInstanceId: string;
  readonly editedByAgentId: string;
  readonly editedByIdentityId: string;
  readonly relayRequesterInstanceId: string;
  readonly relayReplierInstanceId: string;
  readonly isQuiet: boolean;
  readonly isSpaceLiveSource: boolean;
  readonly hasWakeSubscribers: boolean;
  readonly wakeSubscriberInstanceIds: string[];
  readonly hasAttentionTargets: boolean;
  readonly attentionTargetInstanceIds: string[];
  readonly wakeAllLiveAgents: boolean;
  readonly wakeOnlyTargetedSubscribers: boolean;
  readonly sessions: MbtFanoutSessionMeta[];
}

export interface MbtFanoutRecipientPlan {
  readonly sessionIndex: number;
  readonly instanceId: string;
  readonly agentId: string;
  readonly agentName: string;
  readonly channelInstanceId: string;
  readonly actorName: string;
  readonly effectiveStatus: string;
  readonly lastSeenAt: string;
  readonly connectedAt: string;
  readonly isUpdate: boolean;
  readonly shouldWakeOnUpdate: boolean;
  readonly deliveryIntent: string;
  readonly targetedWork: boolean;
  readonly interruptRequested: boolean;
  readonly steerAllowed: boolean;
  readonly cancelsActiveTurn: boolean;
  readonly explicitlyAddressed: boolean;
  readonly emitAttentionOnWork: boolean;
}

export interface MbtFanoutSessionMeta {
  readonly index: number;
  readonly channelId: string;
  readonly instanceId: string;
  readonly agentId: string;
  readonly agentName: string;
  readonly channelInstanceId: string;
  readonly instanceStatus: string;
  readonly runtimeStatus: string;
  readonly lastSeenAt: string;
  readonly connectedAt: string;
  readonly defaultDeliveryIntent: string;
  readonly defaultRequestsInterrupt: boolean;
  readonly defaultMaySteer: boolean;
  readonly addressesRecipient: boolean;
}

export interface MbtHistoryObservabilityParsed {
  readonly valid: boolean;
  readonly mode: string;
  readonly limit: number;
  readonly entryCount: number;
  readonly afterSequence: number;
  readonly cursorSequence: number;
  readonly effectiveAfterSequence: number;
  readonly replayedSequence: number;
  readonly tailSequence: number;
  readonly truncated: boolean;
}

export interface MbtHumanDraftApplyEffect {
  readonly recordJson: string;
  readonly frameJson: string;
  readonly recipients: string[];
  readonly presenceAction: string;
  readonly presenceBlockId: string;
}

export interface MbtHumanPresenceApplyEffect {
  readonly recordJson: string;
  readonly frameJson: string;
  readonly recipients: string[];
}

export interface MbtHydrateAttentionItem {
  readonly instanceId: string;
  readonly hostChannelId: string;
  readonly attentionInputJson: string;
}

export interface MbtHydrateAttentionPlan {
  readonly pruned: boolean;
  readonly items: MbtHydrateAttentionItem[];
}

export interface MbtInboxAckValidation {
  readonly ok: boolean;
  readonly trimmedInboxId: string;
  readonly requestId: string;
}

export interface MbtInlineJoinParseInput {
  readonly rawJson: string;
  readonly editedAfterDateValid: boolean;
  readonly cursorEditedAtDateValid: boolean;
  readonly cursorEditedAtIso: string;
}

export interface MbtInlineJoinParseResult {
  readonly valid: boolean;
  readonly joinJson: string;
  readonly fallbackRequestId: string;
}

export interface MbtLiveFrameAttentionDecision {
  readonly keepWaiting: boolean;
  readonly attentionInputJson: string;
}

export interface MbtLiveFramePrePlan {
  readonly prevSameChannel: boolean;
  readonly attentionAnchor: string;
  readonly structuralTarget: string;
  readonly hasStructuralTarget: boolean;
  readonly hasWorkingPresenceBlock: boolean;
  readonly hasAttentionAnchor: boolean;
  readonly wpMatchesWorkBlock: boolean;
  readonly wpMatchesActiveTrigger: boolean;
  readonly isWritingFrame: boolean;
  readonly hasLastAnchor: boolean;
  readonly lastAnchorBlockId: string;
  readonly hasLastCharOffset: boolean;
  readonly lastCharOffset: number;
  readonly hasLastCharEnd: boolean;
  readonly lastCharEnd: number;
}

export interface MbtLiveFrameSanitized {
  readonly effectiveFrameJson: string;
  readonly explicitTarget: string;
  readonly fallbackBlockId: string;
  readonly hasRestoredCharOffset: boolean;
  readonly restoredCharOffset: number;
  readonly hasRestoredCharEnd: boolean;
  readonly restoredCharEnd: number;
  readonly hasExplicitPhaseSince: boolean;
  readonly explicitPhaseSince: number;
}

export interface MbtLiveOutputFrameParseInput {
  readonly rawJson: string;
  readonly appendMaxChars: number;
  readonly toolDetailMaxChars: number;
  readonly toolDiffMaxChars: number;
  readonly hasWorkingPresence: boolean;
  readonly workingPresenceValid: boolean;
  readonly workingPresenceJson: string;
}

export interface MbtLiveRunVersion {
  readonly instanceId: string;
  readonly hasConnectionVersion: boolean;
  readonly connectionVersion: number;
}

export interface MbtLocalRenewalResult {
  readonly canRenew: boolean;
  readonly spaceId: string;
  readonly authAt: number;
}

export interface MbtParameterControlNoticeInput {
  readonly label: string;
  readonly action: string;
  readonly parameter: string;
  readonly current: string;
  readonly pending: string;
  readonly choices: string[];
  readonly notice: string;
  readonly error: string;
}

export interface MbtParsedChannelLiveWatch {
  readonly valid: boolean;
  readonly channelId: string;
  readonly spaceId: string;
  readonly userId: string;
}

export interface MbtParsedLiveOutputFrame {
  readonly valid: boolean;
  readonly frameJson: string;
  readonly channelId: string;
  readonly state: string;
  readonly editMessageId: string;
  readonly replyMessageId: string;
  readonly anchorMessageId: string;
  readonly workMessageId: string;
  readonly replyToMessageId: string;
  readonly hasPhaseSince: boolean;
  readonly phaseSince: number;
}

export interface MbtPresentationPersistInput {
  readonly atomicInstanceConnect: boolean;
  readonly instanceId: string;
  readonly durableSnapshotJson: string;
  readonly machineOffline: boolean;
  readonly parametersReported: boolean;
  readonly catalogReported: boolean;
  readonly hasCanonicalModels: boolean;
  readonly hasCanonicalModelsObservedAt: boolean;
  readonly status: string;
  readonly hasConnectionVersion: boolean;
  readonly connectionVersion: number;
  readonly hasPresenceSequence: boolean;
  readonly presenceSequence: number;
  readonly runId: string;
}

export interface MbtPresentationPersistPlan {
  readonly shouldPersist: boolean;
  readonly snapshotJson: string;
  readonly digest: string;
  readonly liveStatus: string;
  readonly hasOrdering: boolean;
  readonly orderingJson: string;
}

export interface MbtPrevHumanPresenceProbe {
  readonly hasPrev: boolean;
  readonly verb: string;
  readonly hasObject: boolean;
  readonly object: string;
  readonly since: number;
}

export interface MbtPrincipalFields {
  readonly ownerUserId: string;
  readonly agentId: string;
  readonly agentName: string;
  readonly spaceId: string;
  readonly runId: string;
  readonly executionKey: string;
  readonly channelId: string;
  readonly machineId: string;
}

export interface MbtRehydrateDecision {
  readonly action: string;
  readonly replaceIndices: number[];
}

export interface MbtRunBindingCheckInput {
  readonly token: string;
  readonly identityId: string;
  readonly name: string;
  readonly ctxRunId: string;
  readonly ctxExecutionKey: string;
  readonly ctxAutoJoinChannelId: string;
  readonly ctxMachineId: string;
  readonly principalAgentId: string;
  readonly principalAgentName: string;
  readonly principalRunId: string;
  readonly principalExecutionKey: string;
  readonly principalChannelId: string;
  readonly principalMachineId: string;
  readonly runRunId: string;
  readonly runAgentId: string;
  readonly runExecutionKey: string;
  readonly runChannelId: string;
  readonly runMachineId: string;
  readonly runInstanceId: string;
  readonly runStatus: string;
  readonly runInstanceStatus: string;
}

export interface MbtSocketTargetMeta {
  readonly sessionIndex: number;
  readonly runId: string;
  readonly instanceId: string;
  readonly ownerUserId: string;
  readonly channelId: string;
  readonly hasCapability: boolean;
}

export interface MbtTraceRequestPlan {
  readonly action: string;
  readonly boundedMaxEvents: number;
  readonly coalesceKey: string;
  readonly coalescedRequestId: string;
}

export interface MbtTraceRequestPlanInput {
  readonly instanceId: string;
  readonly matchingCount: number;
  readonly socketId: number;
  readonly maxEvents: number;
  readonly maxAllowedEvents: number;
  readonly hasSince: boolean;
  readonly since: string;
  readonly hasBefore: boolean;
  readonly before: string;
  readonly waitMs: number;
  readonly receivedOrder: boolean;
}

export interface MbtTrackedStreamRef {
  readonly channelId: string;
  readonly blockId: string;
}

export interface MbtTurnInterruptCandidate {
  readonly sessionIndex: number;
  readonly channelId: string;
  readonly instanceId: string;
  readonly agentName: string;
  readonly channelInstanceId: string;
  readonly supportsInterrupt: boolean;
}

export interface MbtTurnInterruptPlan {
  readonly sessionIndex: number;
  readonly instanceId: string;
  readonly mentionTarget: string;
  readonly action: string;
  readonly message: string;
}

export interface MbtTurnInterruptResultEval {
  readonly status: string;
  readonly shouldClearLiveOutput: boolean;
  readonly executionId: string;
  readonly message: string;
}

export interface MbtUsageLimitHoldPlan {
  readonly hasResetsAt: boolean;
  readonly resetsAt: string;
  readonly hasQuotaScope: boolean;
  readonly quotaScope: string;
  readonly hasQuotaScopeReason: boolean;
  readonly quotaScopeReason: string;
  readonly billingRefusal: boolean;
  readonly scopedBillingRefusal: boolean;
}

export interface MbtWatchGrantEffect {
  readonly granted: boolean;
  readonly shouldPersist: boolean;
  readonly shouldDeleteStorage: boolean;
  readonly persistEntriesJson: string;
}

export interface MbtWatchGrantInput {
  readonly channelId: string;
  readonly spaceId: string;
  readonly userId: string;
  readonly nowMs: number;
  readonly watchTtlMs: number;
  readonly hasAuthAt: boolean;
  readonly authAt: number;
  readonly hasLocalOnly: boolean;
  readonly localOnly: boolean;
  readonly hasCanWrite: boolean;
  readonly canWrite: boolean;
}

export interface MbtWatchPersistEffect {
  readonly changed: boolean;
  readonly shouldDeleteStorage: boolean;
  readonly persistEntriesJson: string;
}

export interface PostgresPortState {

}

export interface TraceRegistry {

}

export interface PlanResult {
  readonly ok: boolean;
  readonly status: number;
  readonly code: string;
  readonly error: string;
  readonly payload_json: string;
}

export interface AdminActivityWindowResult {
  readonly ok: boolean;
  readonly since: string;
  readonly before: string;
  readonly firstDay: string;
  readonly lastDay: string;
}

export interface AdminDayAfterResult {
  readonly ok: boolean;
  readonly date: string;
}

export interface AdminDayNumberResult {
  readonly ok: boolean;
  readonly day: number;
}

export interface ChunkSpanIndices {
  readonly startIdx: number;
  readonly endIdx: number;
}

export interface CoWriterAllowanceResult {
  readonly allowed: boolean;
  readonly nextAllowance: number;
  readonly nextReceived: number;
  readonly retryAfterMs: number;
}

export interface CoWriterBeginPlan {
  readonly status: string;
  readonly blockIndex: number;
  readonly message: string;
}

export interface UniqueTextSpanResult {
  readonly ok: boolean;
  readonly code: string;
  readonly start: number;
  readonly end: number;
  readonly matchCount: number;
}

export interface WindowTokenAlignmentPrep {
  readonly isEmptyToken: boolean;
  readonly validSubslice: boolean;
  readonly firstChunkIndex: number;
  readonly lastChunkIndex: number;
  readonly offsetShift: number;
  readonly actualTotalChars: number;
  readonly firstBlockMatches: boolean;
  readonly lastBlockMatches: boolean;
}

export interface MbtAgentDeliveryIntentInput {
  readonly senderKind: string;
  readonly hasConnectorWakeTarget: boolean;
  readonly connectorWakeTargetInstanceId?: string | undefined;
  readonly recipientInstanceId?: string | undefined;
  readonly isStructuralContext: boolean;
  readonly isControlPlaneCommand: boolean;
  readonly hasBroadcast: boolean;
  readonly hasExact: boolean;
  readonly isScheduledAutomation: boolean;
  readonly addressesRecipient: boolean;
  readonly channelIntentIsContext: boolean;
  readonly workTarget?: string | undefined;
}

export interface MbtChannelMessageFieldsInput {
  readonly channelId?: string | undefined;
  readonly messageId?: string | undefined;
  readonly sentAt?: string | undefined;
  readonly hasBody: boolean;
  readonly bodyLength: number;
  readonly hasSequence: boolean;
  readonly sequence: number;
  readonly hasFrom: boolean;
  readonly position?: string | undefined;
  readonly parentMessageId?: string | undefined;
  readonly afterMessageId?: string | undefined;
  readonly replyToMessageId?: string | undefined;
  readonly hasEntityVersion: boolean;
  readonly entityVersion: number;
  readonly editedAt?: string | undefined;
  readonly hasPreviousBody: boolean;
  readonly previousBodySameAsBody: boolean;
  readonly previousBodyLength: number;
  readonly hasEditStart: boolean;
  readonly editStart: number;
  readonly movedAt?: string | undefined;
  readonly recalledAt?: string | undefined;
  readonly deletedAt?: string | undefined;
}

export interface MbtChannelMessageFieldsResult {
  readonly channelId: string;
  readonly messageId: string;
  readonly sentAt: string;
  readonly sequence: number;
  readonly position?: string | undefined;
  readonly parentMessageId?: string | undefined;
  readonly afterMessageId?: string | undefined;
  readonly replyToMessageId?: string | undefined;
  readonly hasEntityVersion: boolean;
  readonly entityVersion: number;
  readonly editedAt?: string | undefined;
  readonly keepPreviousBody: boolean;
  readonly hasValidEditStart: boolean;
  readonly editStart: number;
  readonly movedAt?: string | undefined;
  readonly recalledAt?: string | undefined;
  readonly deletedAt?: string | undefined;
}

export interface MbtCompileXArticleInput {
  readonly title: string;
  readonly markdown: string;
  readonly hasCover: boolean;
  readonly coverMediaId: string;
  readonly coverMediaCategory: string;
  readonly imageMediaKeys: string[];
  readonly imageMediaIds: string[];
  readonly mediaItems: MbtXArticleMediaEntry[];
  readonly hasDeclaredImageKeys: boolean;
  readonly declaredImageKeys: string[];
  readonly declaredMediaKeys: string[];
}

export interface MbtCompileXArticleResult {
  readonly payloadJson?: string | undefined;
  readonly referencedMediaKeys: string[];
  readonly referencedMediaSchemes: string[];
  readonly error?: string | undefined;
}

export interface MbtDefaultWorkTargetInput {
  readonly hasContainerKind: boolean;
  readonly containerKind: string;
  readonly senderKind: string;
  readonly messageKind: string;
  readonly isQuietWithVoiceHandoff: boolean;
  readonly messageId: string;
  readonly isAgentContext: boolean;
  readonly hasConnectorResultVisibility: boolean;
  readonly isScheduledAutomation: boolean;
  readonly hasCrossChannelReplyRelay: boolean;
  readonly hasConnectorWakeTarget: boolean;
  readonly hasAutoLaunch: boolean;
  readonly hasStopCommand: boolean;
  readonly hasInterruptCommand: boolean;
  readonly hasControlCommands: boolean;
  readonly hasGoalCommands: boolean;
  readonly isOnlyCollaboratorDecl: boolean;
  readonly hasBlockRevisionCommand: boolean;
  readonly hasHandoffOrReborn: boolean;
  readonly hasBroadcast: boolean;
  readonly hasExact: boolean;
  readonly hasHarnessCapability: boolean;
}

export interface MbtEditMentionScope {
  readonly body: string;
  readonly hasBroadcast: boolean;
  readonly hasExact: boolean;
}

export interface MbtEditedWakeInput {
  readonly senderKind: string;
  readonly hasConnectorWakeTarget: boolean;
  readonly editedByKind?: string | undefined;
  readonly editedByInstanceId?: string | undefined;
  readonly recipientInstanceId?: string | undefined;
  readonly isStructuralContext: boolean;
  readonly isControlPlaneCommand: boolean;
  readonly isScheduledAutomation: boolean;
  readonly scopeHasBroadcast: boolean;
  readonly scopeHasExact: boolean;
  readonly scopeAddressesRecipient: boolean;
}

export interface MbtFlowActivityWindow {
  readonly firstActivityAtMs: number;
  readonly lastActivityAtMs: number;
}

export interface MbtGitHubRepoIdentity {
  readonly owner: string;
  readonly repo: string;
  readonly sourceRef: string;
  readonly url: string;
}

export interface MbtGitHubSubscriptionAnchor {
  readonly underMessageId?: string | undefined;
  readonly afterMessageId?: string | undefined;
}

export interface MbtGitHubSubscriptionSelection {
  readonly features: string[];
  readonly exceptions: string[];
}

export interface MbtGitHubWebhookEventSpec {
  readonly body: string;
  readonly providerLabel: string;
  readonly feature?: string | undefined;
  readonly title: string;
  readonly url: string;
  readonly details: string[];
  readonly excerpt?: string | undefined;
  readonly factKey?: string | undefined;
  readonly hasFactRank: boolean;
  readonly factRank: number;
}

export interface MbtHumanDevicePresence {
  readonly id: string;
  readonly status: string;
  readonly label: string;
  readonly hostName: string;
  readonly connectedAt: string;
  readonly lastSeenAt: string;
  readonly platform?: string | undefined;
}

export interface MbtHumanMemberPresence {
  readonly memberId: string;
  readonly userId: string;
  readonly status: string;
  readonly focused: boolean;
  readonly label?: string | undefined;
  readonly email?: string | undefined;
  readonly avatarUrl?: string | undefined;
  readonly lastSeenAt?: string | undefined;
  readonly devices: MbtHumanDevicePresence[];
  readonly focusedChannelIds: string[];
}

export interface MbtLiveHumanSession {
  readonly userId: string;
  readonly email?: string | undefined;
  readonly name?: string | undefined;
  readonly avatarUrl?: string | undefined;
  readonly lastSeenAt: string;
  readonly focusedChannelId?: string | undefined;
  readonly deviceClient?: string | undefined;
  readonly deviceLabel?: string | undefined;
  readonly platform?: string | undefined;
}

export interface MbtMatchedSectionBlock {
  readonly id: string;
  readonly depth: number;
}

export interface MbtMemoryLinkedPage {
  readonly pageId: string;
  readonly title: string;
  readonly hasHeadRevision: boolean;
  readonly headRevision: number;
  readonly updatedAt?: string | undefined;
  readonly readOnly: boolean;
}

export interface MbtMemorySectionUpdate {
  readonly sectionId: string;
  readonly remove: boolean;
  readonly body: string;
}

export interface MbtMemoryTreePage {
  readonly pageId: string;
  readonly parentPageId?: string | undefined;
  readonly title: string;
  readonly accessMode: string;
  readonly canEdit: boolean;
  readonly summary?: string | undefined;
}

export interface MbtParsedLegacyTraceCursor {
  readonly timestamp: string;
  readonly id: string;
}

export interface MbtParsedMemoryOrganizerRequest {
  readonly channelId: string;
  readonly spaceId: string;
  readonly throughSequence: number;
  readonly throughContentRevision: number;
  readonly phase: string;
  readonly targetPageId?: string | undefined;
  readonly nonce: string;
  readonly retried: boolean;
}

export interface MbtPostgresObservabilityPoint {
  readonly blobs: string[];
  readonly doubles: number[];
}

export interface MbtPostgresQueryPointInput {
  readonly operation: string;
  readonly queryName: string;
  readonly shardId?: string | undefined;
  readonly outcome: string;
  readonly errorCode?: string | undefined;
  readonly durationMs: number;
  readonly rowCount: number;
  readonly resultBytes: number;
  readonly slow: boolean;
  readonly version: string;
  readonly sampleRateRaw?: string | undefined;
  readonly sampled: boolean;
  readonly hasConnectivity: boolean;
  readonly connState: string;
  readonly connFailureCode?: string | undefined;
  readonly connFailureOperation: string;
  readonly connFailureQuery: string;
  readonly connRetryAfterMs: number;
  readonly connFailureAgeMs: number;
  readonly connFailureCount: number;
  readonly evidenceCodes: string[];
}

export interface MbtPostgresSessionPointInput {
  readonly operation: string;
  readonly shardId?: string | undefined;
  readonly outcome: string;
  readonly errorCode?: string | undefined;
  readonly wallMs: number;
  readonly rows: number;
  readonly nestedIn?: string | undefined;
  readonly version: string;
  readonly sampleRateRaw?: string | undefined;
  readonly sampled: boolean;
  readonly segments: number[];
  readonly evidenceCodes: string[];
}

export interface MbtPrTransitionPrep {
  readonly kind: string;
  readonly priorState: string;
  readonly priorReviewState?: string | undefined;
  readonly isFailure: boolean;
  readonly sameSha: boolean;
  readonly merged: boolean;
  readonly pendingCount: number;
  readonly explicitReviewState?: string | undefined;
  readonly hasPendingReviewsUpdate: boolean;
  readonly sha: string;
  readonly draftFactJson: string;
}

export interface MbtPreparedCreateCheck {
  readonly hasParentId: boolean;
  readonly parentValidAndCompatible: boolean;
  readonly spaceHasHierarchy: boolean;
  readonly hasDuplicatePage: boolean;
  readonly duplicatePageId?: string | undefined;
}

export interface MbtPreparedReconcileAnswer {
  readonly action: string;
  readonly updates: MbtMemorySectionUpdate[];
  readonly hasSectionUpdates: boolean;
  readonly hasNonEmptyBody: boolean;
  readonly reason?: string | undefined;
  readonly summary?: string | undefined;
}

export interface MbtPreparedTriageAnswer {
  readonly action: string;
  readonly pageId?: string | undefined;
  readonly title?: string | undefined;
  readonly body?: string | undefined;
  readonly summary?: string | undefined;
  readonly reason?: string | undefined;
  readonly parentPageId?: string | undefined;
  readonly hasTargetPage: boolean;
  readonly hasTitle: boolean;
  readonly hasNonEmptyBody: boolean;
}

export interface MbtReconcileBlockItem {
  readonly id: string;
  readonly depth: number;
  readonly title: string;
  readonly start: number;
  readonly end: number;
  readonly childIds: string[];
}

export interface MbtReconcileOutlineItem {
  readonly id: string;
  readonly depth: number;
  readonly title: string;
  readonly chars: number;
}

export interface MbtTraceCandidateInput {
  readonly index: number;
  readonly id: string;
  readonly timestamp: string;
  readonly epochNsStr: string;
  readonly channelId: string;
  readonly eventType: string;
  readonly isLlmTraceWithPayload: boolean;
  readonly hasTraceOrderField: boolean;
  readonly hasValidTraceOrder: boolean;
  readonly traceOrderStreamId: string;
  readonly traceOrderSequence: number;
  readonly encodedBytes: number;
}

export interface MbtTraceSanitizeInput {
  readonly instanceIdMatches: boolean;
  readonly maxEventsValid: boolean;
  readonly maxEvents: number;
  readonly availability: string;
  readonly complete: boolean;
  readonly rawEventCount: number;
  readonly pagingHost: boolean;
  readonly hasHostNextCursor: boolean;
  readonly hostNextCursorValid: boolean;
  readonly hostNextCursor: string;
  readonly receivedOrder: boolean;
  readonly hasSince: boolean;
  readonly hasSinceOrder: boolean;
  readonly sinceOrderStreamId: string;
  readonly sinceOrderSequence: number;
  readonly sinceEpochNsStr: string;
  readonly hasBefore: boolean;
  readonly hasBeforeOrder: boolean;
  readonly beforeOrderStreamId: string;
  readonly beforeOrderSequence: number;
  readonly beforeEpochNsStr: string;
  readonly beforeId: string;
  readonly allowedChannelIds: string[];
  readonly deferChannelAuthorization: boolean;
  readonly candidates: MbtTraceCandidateInput[];
}

export interface MbtTraceSanitizeResult {
  readonly valid: boolean;
  readonly availability: string;
  readonly complete: boolean;
  readonly selectedIndices: number[];
  readonly hasNextCursor: boolean;
  readonly nextCursor: string;
  readonly useOldestEventCursor: boolean;
  readonly oldestSelectedIndex: number;
  readonly reason?: string | undefined;
}

export interface MbtWorkflowGroupPrep {
  readonly accepted: boolean;
  readonly activeCount: number;
  readonly runningCount: number;
  readonly failedCount: number;
  readonly passedCount: number;
  readonly effectiveStatus: string;
  readonly failureKey: string;
  readonly sameKey: boolean;
  readonly draftFactJson: string;
}

export interface MbtXArticleMediaEntry {
  readonly key: string;
  readonly mediaId: string;
  readonly mediaCategory: string;
}

export interface RoutePlan {
  readonly ok: boolean;
  readonly status: number;
  readonly code: string;
  readonly error: string;
  readonly payload_json: string;
}

export interface MbtAuthorityDecision {
  readonly ok: boolean;
  readonly code: string;
  readonly status: number;
  readonly message: string;
  readonly retryable: boolean;
  readonly reason?: string | undefined;
  readonly detailsJson?: string | undefined;
  readonly payloadJson: string;
}

export interface MbtBatchFoldPhase2Plan {
  readonly shouldRunPhase2: boolean;
  readonly remainingByteBudget: number;
  readonly phase2TotalMaxBytes: number;
}

export interface MbtFailureClassification {
  readonly status: number;
  readonly error: string;
  readonly code: string;
  readonly retryable: boolean;
  readonly outage: boolean;
  readonly reported: boolean;
  readonly shouldReportConflict: boolean;
  readonly shouldCaptureDiagnostic: boolean;
  readonly includeDetails: boolean;
  readonly reason?: string | undefined;
}

export interface MbtHistoryPageBudgetResult {
  readonly ok: boolean;
  readonly errorCode: string;
  readonly errorStatus: number;
  readonly errorMessage: string;
  readonly startIndex: number;
  readonly endIndex: number;
  readonly truncated: boolean;
}

export interface MbtHistoryRequestPlan {
  readonly ok: boolean;
  readonly errorCode: string;
  readonly errorStatus: number;
  readonly errorMessage: string;
  readonly forward: boolean;
  readonly requestedLimit: number;
  readonly expandCap: number;
  readonly passExpandFoldedTo: boolean;
}

export interface MbtSearchQueryPlan {
  readonly ok: boolean;
  readonly errorCode: string;
  readonly errorStatus: number;
  readonly errorMessage: string;
  readonly needle: string;
  readonly budget: number;
  readonly resultLimit: number;
  readonly candidatePageSize: number;
}

export interface MbtSearchStepDecision {
  readonly continueScan: boolean;
  readonly nextRequested: number;
  readonly execution: string;
}

export interface HeadroomResult {
  readonly has_value: boolean;
  readonly value: number;
}

export interface MbtAnalyticsPoint {
  readonly blobs: string[];
  readonly doubles: number[];
}

export interface MbtBackgroundAcquireResult {
  readonly granted: boolean;
  readonly retryAfterMs: number;
  readonly holders: MbtBackgroundPermitHolder[];
}

export interface MbtBackgroundAdmissionBudget {
  readonly stripes: number;
  readonly stripeLimit: number;
  readonly stripeMaintenanceLimit: number;
}

export interface MbtBackgroundPermitHolder {
  readonly holder: string;
  readonly lane: string;
  readonly expiresAt: number;
}

export interface MbtChannelOpenPhaseMetrics {
  readonly mode: string;
  readonly authParseWallMs: number;
  readonly historyWallMs: number;
  readonly bundleWallMs: number;
  readonly privateResultsWallMs: number;
  readonly privateRefsFirstWallMs: number;
  readonly privateObjectsWallMs: number;
  readonly privateRefsReauthWallMs: number;
  readonly editsAndPagesWallMs: number;
  readonly launchesWallMs: number;
  readonly memoryContextWallMs: number;
  readonly sidecarsWallMs: number;
  readonly revocationWallMs: number;
  readonly historyRowCount: number;
  readonly privateResultCount: number;
}

export interface MbtConnectorAppPolicyDbConfig {
  readonly ok: boolean;
  readonly error: string;
  readonly connectionString: string;
  readonly shardId: string;
  readonly applicationName: string;
  readonly hasConnectTimeoutMs: boolean;
  readonly connectTimeoutMs: number;
  readonly statementTimeoutMs: number;
  readonly transactionTimeoutMs: number;
  readonly lockTimeoutMs: number;
}

export interface MbtDeletionBlocker {
  readonly kind: string;
  readonly spaceId?: string | undefined;
  readonly name?: string | undefined;
  readonly hasMembers: boolean;
  readonly members: number;
}

export interface MbtDeletionBlockerFailure {
  readonly code: string;
  readonly status: number;
  readonly message: string;
}

export interface MbtDeletionOwnedSpace {
  readonly spaceId: string;
  readonly name: string;
  readonly members: number;
  readonly hasPaidSubscription: boolean;
  readonly hasPendingCheckout: boolean;
  readonly isPinned: boolean;
}

export interface MbtDeletionPolicyInput {
  readonly actorUserId: string;
  readonly targetUserId: string;
  readonly targetIsPlatformAdmin: boolean;
  readonly hasAuthUser: boolean;
  readonly authUserEmail?: string | undefined;
  readonly requestState?: string | undefined;
  readonly fencesCleared: boolean;
  readonly ownedSpaces: MbtDeletionOwnedSpace[];
  readonly memberships: MbtDeletionSpaceImpact[];
  readonly activeExecutions: number;
  readonly credentialCapacityExceeded: boolean;
  readonly overflow: boolean;
}

export interface MbtDeletionPreview {
  readonly userId: string;
  readonly email?: string | undefined;
  readonly eligible: boolean;
  readonly blockers: MbtDeletionBlocker[];
  readonly soloOwnedSpacesToClose: MbtDeletionSpaceImpact[];
  readonly membershipsToRemove: MbtDeletionSpaceImpact[];
}

export interface MbtDeletionSpaceImpact {
  readonly spaceId: string;
  readonly name: string;
}

export interface MbtInflateResult {
  readonly ok: boolean;
  readonly error: string;
  readonly data: Uint8Array;
  readonly end: number;
}

export interface MbtLightweightTextTaskSelection {
  readonly model?: string | undefined;
  readonly effort?: string | undefined;
}

export interface MbtLiveOverlayFields {
  readonly ok: boolean;
  readonly channelInstanceId: string;
  readonly agentName: string;
  readonly label: string;
  readonly connectedAt: string;
  readonly lastSeenAt: string;
  readonly status: string;
  readonly offlineReason?: string | undefined;
}

export interface MbtLiveOverlayInput {
  readonly sessionChannelInstanceId?: string | undefined;
  readonly existingChannelInstanceId?: string | undefined;
  readonly existingAgentName?: string | undefined;
  readonly sessionAgentName?: string | undefined;
  readonly existingLabel?: string | undefined;
  readonly existingConnectedAt?: string | undefined;
  readonly sessionConnectedAt: string;
  readonly sessionLastSeenAt: string;
  readonly nowIso: string;
  readonly inputStatus?: string | undefined;
  readonly runInstanceStatus?: string | undefined;
  readonly inputOfflineReason?: string | undefined;
}

export interface MbtLiveRunFieldEntry {
  readonly field: string;
  readonly snapshotPresent: boolean;
  readonly proofPresent: boolean;
  readonly equal: boolean;
  readonly statusValue: string;
}

export interface MbtMessageCoordinationDurations {
  readonly routeMs: number;
  readonly prepareMs: number;
  readonly reserveMs: number;
  readonly encodeMs: number;
  readonly appendMs: number;
  readonly confirmMs: number;
  readonly totalMs: number;
}

export interface MbtOkfFrontmatterSplit {
  readonly frontmatter?: string | undefined;
  readonly body: string;
}

export interface MbtOkfIndexEntry {
  readonly name: string;
  readonly title: string;
  readonly description?: string | undefined;
  readonly directory: boolean;
}

export interface MbtOkfPageConcept {
  readonly pageId: string;
  readonly title: string;
  readonly revision: number;
  readonly body: string;
  readonly actor: string;
  readonly createdAt: string;
  readonly resource: string;
}

export interface MbtSelectApplyResult {
  readonly isUndefined: boolean;
  readonly valueJson: string;
}

export interface MbtSelectParseResult {
  readonly ok: boolean;
  readonly error: string;
  readonly projectionJson: string;
}

export interface MbtSerializeAgentFields {
  readonly channelInstanceId: string;
  readonly label: string;
  readonly status: string;
  readonly offlineReason?: string | undefined;
}

export interface MbtSerializeAgentFieldsInput {
  readonly agentName: string;
  readonly sessionChannelInstanceId?: string | undefined;
  readonly inputStatus?: string | undefined;
  readonly runInstanceStatus: string;
  readonly inputOfflineReason?: string | undefined;
}

export interface MbtSlowCoordinationLog {
  readonly shouldLog: boolean;
  readonly isWarn: boolean;
  readonly errorCode: string;
  readonly routeMs: number;
  readonly prepareMs: number;
  readonly reserveMs: number;
  readonly encodeMs: number;
  readonly appendMs: number;
  readonly confirmMs: number;
  readonly totalMs: number;
}

export interface MbtTextTaskHarnessParam {
  readonly id: string;
  readonly category?: string | undefined;
  readonly options: string[];
}

export interface MbtTextTaskModelOption {
  readonly model: string;
  readonly names: string[];
  readonly description?: string | undefined;
  readonly efforts: string[];
  readonly isDefault: boolean;
  readonly allowed: boolean;
}

export interface ConnectFailureClosePlan {
  readonly action: string;
  readonly closeCode: number;
  readonly reason: string;
}

export interface DeviceAuthRoutePlan {
  readonly action: string;
  readonly status: number;
  readonly error: string;
  readonly rateScope: string;
  readonly rateLimit: number;
  readonly rateError: string;
  readonly rateMetricRouteGroup: string;
}

export interface DreamAppendHeaderParsed {
  readonly sequence: number;
  readonly committedAt: string;
}

export interface DreamGuardError {
  readonly blocked: boolean;
  readonly code: string;
  readonly status: number;
  readonly message: string;
}

export interface DreamScheduleInputs {
  readonly treeChanged: boolean;
  readonly elapsedSinceLastMs: number;
  readonly hasInFlight: boolean;
  readonly retryBackoffElapsed: boolean;
}

export interface FlushPlanGateInputs {
  readonly stale: boolean;
  readonly hasTail: boolean;
  readonly sameTail: boolean;
  readonly coveredEdit: boolean;
  readonly blockReadOnly: boolean;
}

export interface FlushVerdictPlan {
  readonly action: string;
  readonly errorCode: string;
  readonly errorMessage: string;
  readonly wantTailAppend: boolean;
  readonly writeEdits: boolean;
}

export interface FocusChannelValidation {
  readonly ok: boolean;
  readonly error: string;
}

export interface LeadingAppMentionParsed {
  readonly found: boolean;
  readonly appId: string;
  readonly actionId: string;
  readonly canonicalToken: string;
  readonly shieldedBody: string;
}

export interface MachineExecutePlan {
  readonly route: string;
  readonly errorCode: string;
  readonly action: string;
  readonly isRunLifecycleReplica: boolean;
}

export interface PresenceShownStatus {
  readonly status: string;
  readonly offlineReason: string;
}

export interface ProductFetchRoutePlan {
  readonly status: number;
  readonly domainKind: string;
  readonly error: string;
}

export interface ZeroSpanEditTransform {
  readonly nextStart: number;
  readonly nextEnd: number;
  readonly touched: boolean;
}

export function parseInlineJoinChannelJson(input: MbtInlineJoinParseInput): MbtInlineJoinParseResult;

export function normalizeMessageSenderJson(raw_json: string): string | undefined;

export function planChannelMessageFanout(input: MbtFanoutPlanInput): MbtFanoutRecipientPlan[];

export function planDocumentWindowRecipients(input: MbtDocWindowRecipientsInput): string[];

export function deliveryWasAuthoredBy(from_kind: string, from_instance_id: string, from_agent_id: string, from_identity_id: string, session_instance_id: string, session_agent_id: string): boolean;

export function validateSamePrincipal(expected: MbtPrincipalFields, actual: MbtPrincipalFields): MbtBindingValidationResult;

export function validateRunBinding(input: MbtRunBindingCheckInput): MbtBindingValidationResult;

export function deduplicateCatchupOutputJson(tracker: EditWakeTracker, output_json: string): string;

export function validateRunBindingJson(message_json: string, auth_json: string): MbtBindingValidationResult;

export function agentInstanceMentionTarget(agent_name: string, channel_instance_id: string): string;

export function sameTraceHostSession(left_instance_id: string, left_machine_id: string, right_instance_id: string, right_machine_id: string): boolean;

export function hasNewerConnection(live_runs: readonly MbtLiveRunVersion[], target_instance_id: string, has_conn_ver: boolean, conn_ver: number): boolean;

export function agentInstanceHasLiveReplacement(live_instance_ids: readonly string[], target_instance_id: string): boolean;

export function shouldIgnoreDispatchFrame(msg_type: string, event_type: string): boolean;

export function classifyInboundFrameLane(frame_type: string): string;

export function planCatchupEditDedup(tracker: EditWakeTracker, frames: readonly MbtCatchupFrameMeta[]): MbtCatchupDedupDecision;

export function editWakeTrackerAccept(tracker: EditWakeTracker, has_edited_at: boolean, has_wake_version: boolean, wake_version: number, has_msg_version: boolean, msg_version: number, channel_id: string, message_id: string): boolean;

export function editWakeTrackerCreate(): EditWakeTracker;

export function planRehydrateAction(compatible: boolean, refused_by_cell: boolean, has_newer: boolean, target_instance_id: string, target_machine_id: string, live_instance_ids: readonly string[], live_machine_ids: readonly string[], is_same_socket: readonly boolean[]): MbtRehydrateDecision;

export function buildTraceRequestWireJson(request_id: string, instance_id: string, bounded_max_events: number, max_bytes: number, has_since: boolean, since: string, has_before: boolean, before: string, wait_ms: number, received_order: boolean, owner_user_id: string, agent_id: string, agent_name: string, channel_id: string, run_id: string, machine_id: string, host_id: string): string;

export function findWantLiveOutputTargets(channel_id: string, for_ms: number, sessions: readonly MbtSocketTargetMeta[]): number[];

export function findInboxWakeTargets(channel_id: string, instance_id: string, wake_channel_id: string, sessions: readonly MbtSocketTargetMeta[]): number[];

export function findUniqueSwitchContinuationTarget(channel_id: string, instance_id: string, sessions: readonly MbtSocketTargetMeta[]): number;

export function findUniqueTurnRetryTarget(action: string, has_input: boolean, run_id: string, instance_id: string, owner_user_id: string, channel_id: string, sessions: readonly MbtSocketTargetMeta[]): number;

export function evaluateTurnInterruptResult(has_outcome: boolean, outcome: string, execution_id: string, error_text: string): MbtTurnInterruptResultEval;

export function formatTurnInterruptTimeoutMessage(mention_target: string): string;

export function planTurnInterruptTargets(channel_id: string, requested_instance_ids: readonly string[], candidates: readonly MbtTurnInterruptCandidate[], has_await_control: boolean): MbtTurnInterruptPlan[];

export function evaluateControlSwitchResultJson(input: MbtControlSwitchResultInput): string;

export function resolveControlSwitchOption(kind: string, target: string, has_value: boolean, value: string, matched_model_option: string, options: readonly string[], has_await_control: boolean): MbtControlSwitchSelection;

export function matchControlSwitchTarget(channel_id: string, target: string, candidates: readonly MbtControlSwitchCandidate[]): number[];

export function traceRegistryFindRequestsForSocket(reg: TraceRegistry, socket_id: number): string[];

export function traceRegistryFindOldestWait(reg: TraceRegistry, instance_id: string): string;

export function traceRegistryValidateCompletion(reg: TraceRegistry, request_id: string, socket_id: number, msg_instance_id: string, has_session: boolean, session_machine_id: string): boolean;

export function traceRegistryFinishPending(reg: TraceRegistry, request_id: string): boolean;

export function traceRegistryRegisterPending(reg: TraceRegistry, request_id: string, key: string, socket_id: number, instance_id: string, machine_id: string, has_wait_ms: boolean): void;

export function traceRegistryPlanRequest(reg: TraceRegistry, input: MbtTraceRequestPlanInput): MbtTraceRequestPlan;

export function traceRegistryIsTerminal(reg: TraceRegistry, instance_id: string): boolean;

export function traceRegistryForgetTerminal(reg: TraceRegistry, instance_id: string): void;

export function traceRegistryRememberTerminal(reg: TraceRegistry, instance_id: string): void;

export function traceRegistryCreate(): TraceRegistry;

export function buildUnregisterTransitionJson(command_id: string, actor_user_id: string, at: string, space_id: string, channel_id: string, instance_id: string, expected_version: number, terminal: boolean): string;

export function buildWithdrawQuestionCommandJson(channel_id: string, card_message_id: string, instance_id: string, interrupted: boolean): string;

export function buildParameterControlResultEntryJson(channel_id: string, space_id: string, source_message_id: string, instance_id: string, notice_text: string): string;

export function buildHistoryObservableEventJson(event_id: string, owner_user_id: string, agent_id: string, agent_name: string, channel_id: string, metadata_json: string, timestamp: string): string;

export function buildAuthRunBindingJson(run_json: string, metadata_json: string, instance_status: string, has_connection_version: boolean, connection_version: number, has_refresh_seq: boolean, refresh_seq: number, refresh_conn_version: number, repo_ref: string, initial_join_since: string, initial_join_watermark_json: string): string;

export function buildActivityAppendPayloadsJson(message_id: string, channel_id: string, activity_line: string, message_kind: string, provenance: string, activity_json: string, effective_after: string, explicit_under: string): string;

export function buildStallRecoveryCommandJson(state: PostgresPortState, instance_id: string, owner_user_id: string, command_id_prefix: string, recovered_at: string): string;

export function buildStallNoticePayloadsJson(channel_id: string, instance_id: string, owner_user_id: string, notice_id: string, update_notice_id: string, update_command_id: string, append_command_id: string, address: string, body: string, since_millis: number, last_since_millis: number, minutes: number, stalled_turns: number, reply_to_message_id: string, sender_snapshot_json: string): string;

export function buildAppendAsRunCommandJson(command_id: string, message_id: string, channel_id: string, body: string, message_kind: string, after_message_id: string, under_message_id: string, agent_id: string, run_id: string, execution_key: string, instance_id: string, sender_snapshot_json: string, residual_json: string, waits_on_user_ids: readonly string[]): string;

export function buildBlockStreamClosePayloadJson(session_json: string, parsed_json: string, presentation_snapshot_json: string, app_metadata_json: string, create_command_id: string, edit_command_id: string): string;

export function buildBlockStreamReopenRequestJson(owner_id: string, channel_id: string, block_id: string, author_label: string, mode: string, initial_text: string, has_initial_seq: boolean, initial_seq: number, has_base_body: boolean, base_body: string, has_expected_ver: boolean, expected_ver: number, placement_json: string, from_json: string, has_since: boolean, since: number, min_live_rev: number, principal_json: string): string;

export function buildBlockStreamOpenPlanJson(reg: BlockStreamRegistry, session_json: string, parsed_json: string, now_ms: number): string;

export function planReplayMetricJson(history_limit: number, after_sequence: number, observability_json: string, replayed_count: number, max_replayed_seq: number): string;

export function planJoinBirthMetricsJson(has_after_sequence: boolean, history_limit: number, observability_json: string): string[];

export function formatParameterControlNotice(input: MbtParameterControlNoticeInput): string;

export function shouldCheckRepeatBeforeAppend(usage_limited: boolean, used_up: string): boolean;

export function planTurnFailurePostCommit(usage_limited: boolean, used_up: string, has_target: boolean, holds_norn: boolean): string;

export function planUsageLimitHold(billing_refusal: boolean, scoped_billing_refusal: boolean, has_explicit_scope: boolean, explicit_scope: string, has_quota_scope_reason: boolean, quota_scope_reason: string, inferred_scope: string, has_resets_at: boolean, resets_at: string): MbtUsageLimitHoldPlan;

export function validateInboxAckInput(msg_channel_id: string, bound_channel_id: string, instance_id: string, inbox_id_raw: string): MbtInboxAckValidation;

export function validateParameterControlInput(msg_channel_id: string, bound_channel_id: string, source_message_id: string): boolean;

export function validateSettleQueuedSwitch(switch_request_id: string, kind: string, selected: string): boolean;

export function validateWithdrawQuestionId(card_request_id: string): boolean;

export function planActivityPlacement(activity_kind: string, explicit_after: string, explicit_under: string, has_active_channel: boolean, active_channel_id: string, msg_channel_id: string, active_message_id: string): MbtActivityPlacementPlan;

export function validateChannelActivityEnvelope(input: MbtActivityEnvelopeInput): MbtActivityEnvelopeResult;

export function validateAgentAppendEnvelopeKeys(keys: readonly string[]): boolean;

export function validateBoundChannel(has_channel_id: boolean, msg_channel_id: string, bound_channel_id: string): boolean;

export function buildConnectedAgentJson(input: MbtConnectedAgentInput): string;

export function evaluateConnectErrorRecovery(recovered_status: string, recovered_instance_id: string, orig_instance_id: string, recovered_instance_status: string, has_recovered_version: boolean, recovered_version: number, atomic_connect: boolean, expected_version: number): MbtConnectRecoveryDecision;

export function classifyConnectTransitionError(is_control_error: boolean, error_code: string, error_status: number): MbtConnectErrorPreDecision;

export function shouldClaimConnectVersion(has_connect_msg: boolean, atomic_connect: boolean, instance_status: string, run_status: string, instance_id: string): boolean;

export function validateRefreshClaim(has_conn_version: boolean, conn_version: number, session_instance_id: string, row_instance_id: string, has_row_version: boolean, row_version: number): boolean;

export function validateLiveInstanceStatus(status: string): boolean;

export function validateLiveRunStatus(status: string): boolean;

export function classifyTransportOfflineError(is_circuit_open: boolean, is_control_error: boolean, error_code: string, error_retryable: boolean, attempt: number): string;

export function shouldClearActiveStallNotice(prev_status: string, next_status: string, prev_issue_kind: string): boolean;

export function shouldObserveQuotaFromUsageJson(has_usage: boolean, usage_json: string): boolean;

export function postgresPortStateCommitPresentationDigest(state: PostgresPortState, instance_id: string, digest: string, recorded: boolean): void;

export function postgresPortStatePlanPresentationPersist(state: PostgresPortState, input: MbtPresentationPersistInput): MbtPresentationPersistPlan;

export function postgresPortStateTakeStallNotice(state: PostgresPortState, instance_id: string): string;

export function postgresPortStateSetStallNotice(state: PostgresPortState, instance_id: string, notice_json: string): void;

export function postgresPortStateGetStallNotice(state: PostgresPortState, instance_id: string): string;

export function postgresPortStateForgetInstance(state: PostgresPortState, instance_id: string, clear_stall_notice: boolean): void;

export function postgresPortStateClearResting(state: PostgresPortState, run_id: string, instance_id: string): void;

export function postgresPortStateCheckResting(state: PostgresPortState, run_id: string, instance_id: string, resting: boolean, has_updated_at: boolean, updated_at: number): boolean;

export function postgresPortStateCreate(): PostgresPortState;

export function parseLiveOutputFrameJson(input: MbtLiveOutputFrameParseInput): MbtParsedLiveOutputFrame;

export function parseChannelLiveWatchJson(raw_json: string): MbtParsedChannelLiveWatch;

export function boundedTextCheck(value: string, limit: number): boolean;

export function liveWatchesForgetSpace(engine: LiveWatchesEngine, space_id: string, now_ms: number): MbtWatchPersistEffect;

export function liveWatchesRemainingMs(engine: LiveWatchesEngine, channel_id: string, now_ms: number): number;

export function liveWatchesWatchers(engine: LiveWatchesEngine, channel_id: string, now_ms: number): string[];

export function liveWatchesCanRenewLocally(engine: LiveWatchesEngine, channel_id: string, user_id: string, now_ms: number): MbtLocalRenewalResult;

export function liveWatchesCanWrite(engine: LiveWatchesEngine, channel_id: string, user_id: string, now_ms: number): boolean;

export function liveWatchesHas(engine: LiveWatchesEngine, channel_id: string, user_id: string, now_ms: number): boolean;

export function liveWatchesGrant(engine: LiveWatchesEngine, input: MbtWatchGrantInput): MbtWatchGrantEffect;

export function liveWatchesHydrateJson(engine: LiveWatchesEngine, stored_json: string, now_ms: number): number;

export function liveWatchesCreate(): LiveWatchesEngine;

export function liveOutputMergeRecipients(watchers: readonly string[], extra: readonly string[]): string[];

export function liveOutputBuildAgentFocusJson(engine: LiveOutputEngine, instance_id: string, actor_name: string, container_kind: string, container_id: string, host_channel_id: string, block_id: string, has_char_offset: boolean, char_offset: number, has_char_end: boolean, char_end: number, verb: string, object_str: string, now_ms: number): string;

export function liveOutputRecordDrop(engine: LiveOutputEngine, reason: string, now_ms: number): MbtDropReportEffect;

export function liveOutputPlanHydrateAttention(entries_json: readonly string[], parsed_records_json: readonly string[], has_live_filter: boolean, live_instance_ids: readonly string[]): MbtHydrateAttentionPlan;

export function liveOutputPlanClearAgent(engine: LiveOutputEngine, instance_id: string, channel_id: string, preserve_resting: boolean, has_prev_locus: boolean, prev_container_kind: string, prev_container_id: string, now_ms: number): MbtAgentRestPlan;

export function liveOutputPlanSeedResting(engine: LiveOutputEngine, instance_id: string, channel_id: string, actor_name: string, default_block_id: string, has_existing_stream: boolean, now_ms: number): MbtAgentRestPlan;

export function liveOutputBuildInstanceLiveJson(effective_frame_json: string, instance_id: string, actor_name: string, has_current_verb: boolean, current_verb: string, current_since: number): string;

export function liveOutputBuildFrameAttention(preserve_waiting: boolean, prev_same_channel: boolean, prev_verb: string, channel_id: string, sanitized: MbtLiveFrameSanitized, derived_json: string, now_ms: number): MbtLiveFrameAttentionDecision;

export function liveOutputSanitizeFrameJson(engine: LiveOutputEngine, source_json: string, frame_json: string, pre: MbtLiveFramePrePlan, target_mode: string, prev_verb: string): MbtLiveFrameSanitized;

export function liveOutputPrePlanFrameJson(engine: LiveOutputEngine, source_json: string, frame_json: string, prev_locus_json: string): MbtLiveFramePrePlan;

export function liveOutputRouteAttentionEventJson(engine: LiveOutputEngine, watches: LiveWatchesEngine, instance_id: string, event_json: string, has_latest: boolean, now_ms: number, extra_recipients: readonly string[]): MbtAttentionRouteEffect;

export function liveOutputGetAgentAnchor(engine: LiveOutputEngine, instance_id: string, filter_channel_id: string): MbtAgentAnchorView;

export function liveOutputSyncAgentLocus(engine: LiveOutputEngine, instance_id: string, has_locus: boolean, container_kind: string, container_id: string, block_id: string, has_char_offset: boolean, char_offset: number, has_char_end: boolean, char_end: number): void;

export function liveOutputGetAgentHostChannel(engine: LiveOutputEngine, instance_id: string): string;

export function liveOutputSetAgentHostChannel(engine: LiveOutputEngine, instance_id: string, channel_id: string): void;

export function liveOutputShouldReleaseEditing(engine: LiveOutputEngine, channel_id: string, user_id: string, actor_key: string, block_id: string, expired_draft_keys: readonly string[]): boolean;

export function liveOutputClearHumanDraftForCommit(engine: LiveOutputEngine, watches: LiveWatchesEngine, channel_id: string, user_id: string, mode: string, block_id: string, after_block_id: string, under_block_id: string, now_ms: number, extra_recipients: readonly string[]): MbtCommitDraftClearEffect;

export function liveOutputClearHumanDrafts(engine: LiveOutputEngine, user_id: string, now_ms: number): MbtClearedChannelDrafts[];

export function liveOutputApplyHumanDraftJson(engine: LiveOutputEngine, watches: LiveWatchesEngine, source_json: string, input_json: string, draft_key: string, ttl_ms: number, now_ms: number, expired_draft_keys: readonly string[], extra_recipients: readonly string[]): MbtHumanDraftApplyEffect;

export function liveOutputApplyHumanPresenceJson(engine: LiveOutputEngine, watches: LiveWatchesEngine, source_json: string, input_json: string, actor_key: string, resolved_since: number, ttl_ms: number, now_ms: number, extra_recipients: readonly string[]): MbtHumanPresenceApplyEffect;

export function liveOutputProbePrevHumanPresence(engine: LiveOutputEngine, channel_id: string, actor_key: string): MbtPrevHumanPresenceProbe;

export function liveOutputActiveHumanEditingBlockIds(engine: LiveOutputEngine, channel_id: string, now_ms: number, expired_draft_keys: readonly string[]): string[];

export function liveOutputActiveDraftsJson(engine: LiveOutputEngine, channel_id: string, expired_keys: readonly string[]): string[];

export function liveOutputListDraftsForExpiry(engine: LiveOutputEngine, channel_id: string): MbtDraftExpiryProbe[];

export function liveOutputActiveHumanPresenceJson(engine: LiveOutputEngine, channel_id: string, now_ms: number): string[];

export function liveOutputBlockStateSnapshotsJson(engine: LiveOutputEngine, channel_id: string): string[];

export function liveOutputApplyBlockStateJson(engine: LiveOutputEngine, watches: LiveWatchesEngine, frame_json: string, merge_action: string, had_visible_text: boolean, now_ms: number, extra_recipients: readonly string[]): MbtBlockStatePublishEffect;

export function liveOutputProbeBlockState(engine: LiveOutputEngine, channel_id: string, block_id: string): MbtBlockStateProbe;

export function liveOutputForgetBlockState(engine: LiveOutputEngine, channel_id: string, block_id: string): boolean;

export function liveOutputCreate(): LiveOutputEngine;

export function buildAgentStreamSenderJson(agent_id: string, agent_name: string, owner_user_id: string, instance_id: string, channel_instance_id: string, git_branch: string, model: string, effort: string): string;

export function agentStreamAuthorLabel(agent_name: string, channel_instance_id: string): string;

export function buildBlockStreamResultJson(input: MbtBlockStreamResultInput): string;

export function blockStreamTakeAllForInstance(reg: BlockStreamRegistry, instance_id: string): MbtTrackedStreamRef[];

export function blockStreamFinishClose(reg: BlockStreamRegistry, instance_id: string, block_id: string, ok: boolean, code: string, has_state_frame: boolean, state_frame_live_rev: number): MbtBlockStreamCloseFinish;

export function blockStreamUntrack(reg: BlockStreamRegistry, instance_id: string, block_id: string): boolean;

export function blockStreamPrepareCloseRecovery(reg: BlockStreamRegistry, instance_id: string, block_id: string, channel_id: string, res_ok: boolean, res_code: string, has_final_body: boolean, final_body: string, max_body_bytes: number): MbtBlockStreamCloseRecovery;

export function blockStreamCheckCloseGuards(has_final_body: boolean, has_raw_say_marker: boolean, launch_is_true: boolean, summon_mention_count: number): MbtBlockStreamCloseGuard;

export function blockStreamCommitDeltaReopen(reg: BlockStreamRegistry, instance_id: string, block_id: string, next_text: string, seq: number, has_live_rev: boolean, live_rev: number, min_live_rev: number): void;

export function blockStreamHandleDeltaResult(reg: BlockStreamRegistry, input: MbtBlockStreamDeltaInput): MbtBlockStreamDeltaEffect;

export function blockStreamCommitOpen(reg: BlockStreamRegistry, input: MbtBlockStreamOpenCommitInput): void;

export function blockStreamPrepareOpen(reg: BlockStreamRegistry, instance_id: string, block_id: string, mode: string, now_ms: number): MbtBlockStreamOpenPrep;

export function blockStreamHasActive(reg: BlockStreamRegistry, instance_id: string): boolean;

export function blockStreamRecordLiveRev(reg: BlockStreamRegistry, block_id: string, live_rev: number): void;

export function blockStreamRegistryCreate(): BlockStreamRegistry;

export function xArticleIsValidId19(value: string): boolean;

export function xArticleReadFrozenMediaJson(has_frozen_media: boolean, frozen_media_json: string, has_frozen_images: boolean, frozen_images_json: string): string;

export function xArticleParseResponseFieldJson(payload_json: string, field: string): string;

export function xArticleValidateCategoryForAllow(category: string, allow: string, label: string): string;

export function xArticleParseStatementJson(action: string, target: string, text: string): string;

export function xVerifyDeleteResponse(payload_json: string): boolean;

export function xFormatTimelineJson(account_id: string, account_username: string, payload_json: string): string;

export function xFormatReadPostJson(expected_post_id: string, account_id: string, account_username: string, payload_json: string): string;

export function xFormatAccountsSummaryJson(active_json: string, retired_json: string): string;

export function xParseResponsePostJson(payload_json: string): string;

export function xParseActionJson(action: string, target: string, text: string): string;

export function xVerifyFrozenAccountJson(active_json: string, account_id: string, account_generation: string, account_username: string): string;

export function xResolveAccountJson(active_json: string, retired_json: string, account_selector: string): string;

export function xFilterRetiredAccountsJson(values_json: string): string;

export function xValidateAccountsJson(values_json: string): boolean;

export function xIsValidId(value: string): boolean;

export function xIsValidPostText(value: string): boolean;

export function r2BuildStreamTicketMediaJson(channel_id: string, message_id: string, att_json: string, obj_json: string): string;

export function notionValidateSyncInputJson(target_space_id: string, items_len: number, max_items: number): string;

export function notionResolveTokenPlanJson(import_session: string, source_space_id: string, notion_token: string): string;

export function notionBlockNeedsChildren(block_type: string, has_children: boolean, block_id: string): boolean;

export function notionClassifySyncError(is_provider_err: boolean, status: number, message: string): string;

export function notionExtractReloadPageIdsJson(pages_json: string): string;

export function notionFormatMediaReplacement(kind: string, source_type: string, label: string, url: string, inline_image: boolean, filename: string, failed: boolean): string;

export function notionParseDiscoveredWorkspaceJson(has_cursor: boolean, me_json: string, session_ws_name: string, search_json: string, titles_json: string): string;

export function notionCheckPlannedBudgetJson(existing_count: number, already_imported: number, max_pages: number, has_planned: boolean, planned_total: number): string;

export function notionValidatePrepareInputJson(mode: string, space_name: string, import_key: string, space_id: string): string;

export function notionNormalizeId(raw: string): string;

export function r2IsValidSigningSecret(secret: string): boolean;

export function r2ValidateStoredObjectMetadata(has_object: boolean, size: number, has_native_sha: boolean, native_sha: string, has_custom_sha: boolean, custom_sha: string, etag: string, expected_bytes: number, expected_hash: string): boolean;

export function r2PlanStreamCacheAndConditionalJson(method_str: string, force_download: boolean, expires_at_sec: number, now_sec: number, has_range: boolean, inm_header: string, etag: string): string;

export function r2MatchesIfNoneMatch(header: string, etag: string): boolean;

export function r2ValidateStreamTicketClaimsJson(payload_json: string): string;

export function r2BuildProductMediaHeadersJson(att_id: string, att_name: string, bare_mime: string, is_safe_inline: boolean, is_safe_attachment_only: boolean, att_version: number, att_size: number, content_hash: string, download: boolean): string;

export function r2BareMimeType(raw: string): string;

export function r2AttachmentContentDisposition(name: string): string;

export function r2ValidateAuthorityResponseJson(ok: boolean, status: number, payload_json: string, channel_id: string, message_id: string, attachment_id: string, has_expected_scope: boolean, expected_scope: string): string;

export function r2ValidateProductMediaRequestJson(body_json: string, has_required_channel: boolean, required_channel_id: string): string;

export function r2ValidateContentLength(has_header: boolean, raw_header: string, max_bytes: number): boolean;

export function r2ValidateContentType(raw_header: string): boolean;

export function postCommitPlanEditDispatchJson(input_json: string): string;

export function postCommitPlanMessageDispatchJson(input_json: string): string;

export function postCommitDiffStringArraysJson(prev_json: string, next_json: string): string;

export function postCommitBuildFirstSummonCmdJson(channel_id: string, message_id: string, summon_message_id: string, actor_user_id: string, harness: string, declaration: string): string;

export function postCommitBuildNornRefusalWakeJson(message_id: string, committed_at: string, sender_kind: string, sender_instance_id: string, requester_key: string): string;

export function postCommitPlanPostLaunchFallbackJson(input_json: string): string;

export function postCommitPlanRestingWakeJson(wakes_resting: boolean, has_work_target: boolean, work_target_mode: string, target_instance_id: string, message_id: string): string;

export function postCommitPlanLaunchGateJson(input_json: string): string;

export function postCommitPlanRejectionNoticesJson(items_json: string, agentless: boolean, sender_kind: string, message_id: string, quota_retry_kind: string, machine_offline_kind: string, launch_rejection_kind: string): string;

export function postCommitWakesRestingInstances(has_refused: boolean, has_stop: boolean, has_interrupt: boolean, has_block_revision: boolean, controls_len: number, collab_whole_message: boolean, launches_len: number, reborn_len: number, handoff_len: number): boolean;

export function postCommitControlFinishesBeforeResponse(refused: string, has_stop: boolean, has_interrupt: boolean, has_block_revision: boolean, controls_len: number, collab_blocks_len: number, launches_len: number, reborn_len: number, handoff_len: number, is_x_durable: boolean): boolean;

export function postCommitUnconfirmedLaunchNotice(diagnostic_id: string, has_db: boolean, db_attempts: number, db_definite: boolean, has_refusal: boolean, refusal_msg: string, error_code: string): string;

export function postCommitPublicErrorCode(raw_code: string): string;

export function postCommitChannelAboutEvent(has_seq: boolean, seq: number, is_final_reply: boolean): string;

export function ascOpsValidateCatalogSnapshotJson(snapshot_json: string): boolean;

export function gplayOpsParseUploadError(status: number, body: string): string;

export function gplayOpsPlanBindingMessage(has_snapshot: boolean, snapshot_id: string, before_is_null: boolean): string;

export function gplayOpsFilterRowsJson(search: string, entries_json: string): string;

export function gplayOpsValidateUploadJson(has_size: boolean, size: number, max_size: number, content_type: string, accept_json: string): string;

export function gplayOpsAllowsMissingSnapshot(method_str: string, query_json: string): boolean;

export function gplayOpsParseSchemaJson(target: string, text: string): string;

export function gplayOpsValidateEnvelopeJson(target: string, known_op: boolean, text: string, max_input: number, extra_keys_json: string): string;

export function gplayProjectBasePlansJson(region: string, subscription_json: string): string;

export function gplayProjectTracksJson(is_edit: boolean, data_json: string): string;

export function gplayProcessRegionPricesJson(region: string, price_json: string, converted_json: string): string;

export function gplayParseActionJson(action: string, target: string, text: string): string;

export function gplayIsValidEditId(s: string): boolean;

export function ascOpsFilterRowsJson(search: string, entries_json: string): string;

export function ascOpsParseSchemaJson(target: string, text: string): string;

export function ascOpsStableSnapshotJson(before_json: string): string;

export function ascOpsValidateEnvelopeJson(known_op: boolean, text: string, max_input: number): string;

export function memoryOrgBuildInitialAccessJson(access_mode: string, owner_user_id: string, visible_member_ids_json: string): string;

export function memoryOrgOrderMachineIndicesJson(candidates_json: string, preferred_owner: string, preferred_machine: string): string;

export function memoryOrgFilterVisiblePagesJson(flow_mode: string, pages_json: string, read_only_ids_json: string, is_linked: boolean): string;

export function memoryOrgPlanEligibilityOutcomeJson(eligibility: string, quiet_threshold_ms: number, quiet_elapsed_ms: number, cooldown_ms: number, cooldown_elapsed_ms: number, has_active_agent: boolean, in_flight_defer_ms: number, active_agent_defer_ms: number): string;

export function memoryOrgBuildTriageHeaderJson(channel_name: string, channel_mode: string, linked_pages_json: string, tree_text: string): string;

export function memoryOrgFormatFlowMessagesJson(messages_json: string, max_chars: number): string;

export function memoryOrgFitRecentLines(header: string, lines_json: string, max_bytes: number): string;

export function memoryOrgReconcileInstruction(language: string): string;

export function memoryOrgTriageInstruction(language: string, space_has_hierarchy: boolean): string;

export function gaFormatReportJson(property: string, options_json: string, result_json: string): string;

export function gaFormatPropertiesJson(result_json: string): string;

export function gaBuildReportBodyJson(options_json: string): string;

export function gaParseReportOptionsJson(input: string, now_ms: number): string;

export function gaIsDataPath(path: string): boolean;

export function gaParseProperty(target: string): string;

export function googleIsValidFileId(value: string): boolean;

export function googleVerifyAppendConfirmed(result_json: string, doc_id: string, is_mcp: boolean): boolean;

export function googleFormatListFilesJson(result_json: string, is_mcp: boolean): string;

export function googleDocumentExcerptJson(doc_json: string, has_tab: boolean, tab_id: string): string;

export function googleParseActionJson(action: string, target: string, text: string): string;

export function googleParseDocumentTargetJson(target: string): string;

export function linearFormatReadIssueJson(input_issue: string, data_json: string): string;

export function linearBuildSearchQueryJson(target: string, options_json: string): string;

export function linearParseActionJson(action: string, target: string, text: string): string;

export function cowriterFormatFailedAnswer(reason: string): string;

export function cowriterFormatLocalImageRefusal(src: string): string;

export function cowriterPlanOwnAction(ended: boolean, streams: boolean, writable: boolean, has_active: boolean, active_sent: boolean, active_id: number, waiting_contains: boolean, id: number): string;

export function cowriterPlanShowStateJson(activity: string, shown_activity: string, activity_since: number, now_ms: number, stalled: boolean, has_last: boolean, active_writing_undoable: boolean): string;

export function cowriterCaretConflictName(caret_indices_json: string, caret_names_json: string, region_from: number, written_len: number): string;

export function cowriterPlanUndoActivity(has_active: boolean, target_is_writing: boolean): string;

export function cowriterPlanReceiveJson(ended: boolean, writable: boolean, streams: boolean, has_turn: boolean, turn_stopped: boolean, turn_sent: boolean, turn_started: boolean, turn_is_active: boolean, reply_type: string, has_paced: boolean, paced_at: number, turn_received: number): string;

export function cowriterWriteWaitMs(last_write: number, now_ms: number, write_every_ms: number): number;

export function cowriterRefreshWaitMs(asked_at: number, now_ms: number, keep_up_ms: number): number;

export function cowriterPauseWaitMs(unheard_since: number, now_ms: number, pause_ms: number, keep_up_ms: number): number;

export function cowriterStallMessage(streams: boolean): string;

export function cowriterTurnTimeoutMs(reports_start: boolean, streams: boolean, started: boolean, turn_ms: number, queue_ms: number): number;

export function cutoverCheckSelectionEarlierPage(storage_mode: string, earlier_count: number, earlier_rev: number, head_rev: number, earlier_seq: number, head_seq: number, last_block_id: string, edge_block_id: string, total_bytes: number, max_bytes: number): string;

export function cutoverNormalizeLegacyRowJson(raw_row_json: string, msg_json: string, computed_position: string): string;

export function cutoverVerifyWindowParity(cutover_text: string, legacy_text: string, cutover_chars: number, legacy_chars: number, cutover_chunks_len: number, legacy_chunks_len: number, cutover_token_json: string, legacy_token_json: string): string;

export function cutoverVerifyPersistedBatchJson(expected_json: string, persisted_json: string, allow_superseded: boolean): string;

export function cutoverVerifyFullBlocksParityJson(expected_blocks_json: string, verified_blocks_json: string): string;

export function cutoverBlockRowToHistoryJson(channel_id: string, row_json: string): string;

export function cutoverIsRetryablePgCode(code: string, cause_code: string): boolean;

export function betterAuthSessionExchangeMetaJson(now_ms: number, user_name: string, user_email: string): string;

export function betterAuthValidateJwtToken(payload_json: string): string;

export function betterAuthValidateRedirectUrl(payload_json: string): string;

export function betterAuthBuildSocialProvidersJson(google_id: string, google_secret: string, github_id: string, github_secret: string, apple_bundle_id: string): string;

export function betterAuthBuildLoginCodeEmailJson(email: string, code: string, login_url: string): string;

export function betterAuthResolveExchangedUserJson(user_json: string, has_existing: boolean, existing_json: string): string;

export function betterAuthValidateCookieSessionJson(payload_json: string): string;

export function betterAuthValidateRefreshResponseJson(payload_json: string, fallback_token: string): string;

export function betterAuthValidateOtpResponseJson(payload_json: string, two_factor_code: string): string;

export function betterAuthDedupOriginsJson(app_origins_json: string, browser_auth_base: string, hub_auth_origins_json: string): string;

export function betterAuthAppleHookDecisionJson(path: string, provider: string, has_id_token: boolean, param_id: string, app_origin: string): string;

export function betterAuthNormalizeHttpErrorJson(status: number, payload_json: string): string;

export function betterAuthClassifyErrorJson(kind: string, status: number, message: string, code: string): string;

export function betterAuthIsSocialCallbackPath(pathname: string): boolean;

export function ascFormatMetadataSummary(app_bundle: string, version_str: string, locale: string, changed_json: string, has_copyright: boolean): string;

export function ascPlanSubmitCheckJson(app_bundle: string, version_str: string, v_state: string, has_build: boolean, open_count: number, open_state: string, item_version_ids_json: string, version_id: string): string;

export function ascCheckFrozenVersion(version_str: string, frozen_id: string, actual_id: string, frozen_state: string, actual_state: string): string;

export function ascBuildVersionPreviewJson(app_name: string, app_bundle: string, app_id: string, platform: string, version_str: string, version_id: string, state: string, attached_build: string): string;

export function ascPlanAvailabilityChangesJson(territories_csv: string, known_json: string, current_json: string): string;

export function ascFormatReadAppJson(app_name: string, app_json: string, infos_rows_json: string, infos_included_json: string, price_lines_json: string, availability_json: string): string;

export function ascSelectEditableInfoIndex(rows_json: string): number;

export function ascParseListingActionJson(action: string, target: string, text: string): string;

export function ascCheckSetBuildJson(version_str: string, version_state: string, build_num: string, build_expired: boolean, processing_state: string, has_encryption_decl: boolean): string;

export function ascPlanCreateVersionJson(app_name: string, version_str: string, rows_json: string): string;

export function ascPlanPhasedMoveJson(app_name: string, version_str: string, has_current: boolean, current_state: string, current_day: string, target: string): string;

export function ascParseReleaseActionJson(action: string, target: string, text: string): string;

export function ascFormatReviewsJson(app_name: string, only: string, rows_json: string): string;

export function ascFormatReadVersionJson(app_name: string, version_str: string, platform: string, version_json: string, build_num: string, localizations_json: string, review_detail_json: string): string;

export function ascFormatStatusJson(app_name: string, versions_rows_json: string, versions_included_json: string, submissions_json: string, builds_lines_json: string): string;

export function ascFormatBuildsLinesJson(rows_json: string, included_json: string): string;

export function ascFormatListAppsJson(rows_json: string, incomplete: boolean, cursor: string): string;

export function ascParseReadActionJson(action: string, target: string, text: string): string;

export function ascParseAppVersionBuildJson(target: string, text: string): string;

export function ascParseAppVersionFieldsJson(target: string, text: string, usage: string, maximum: number): string;

export function ascTextFieldProblemJson(name: string, value_json: string, limit: number): string;

export function ascCompareVersions(left: string, right: string): number;

export function ascParsePlatformRef(word: string): string;

export function ascParseVersionRefJson(word: string): string;

export function ascIsValidBundleId(target: string): boolean;

export function ascParseCursorArgJson(raw_text: string): string;

export function ascBuildReadyPreviewJson(app_bundle: string, app_id: string, products_json: string, items_json: string, digest: string): string;

export function ascMapSubscriptionRowsJson(group_id: string, group_name: string, rows_json: string): string;

export function ascPlanNextSubCursorJson(pending_json: string, group_cursor: string): string;

export function ascFormatAnalyticsListJson(app_bundle: string, requests_json: string, reports_json: string, incomplete: boolean): string;

export function ascParseMetricsJson(target: string, text: string): string;

export function ascParseEnableAnalyticsJson(target: string, text: string): string;

export function ascAnalyticsPresetJson(report: string): string;

export function ascSummarizeFinanceTsv(tsv: string): string;

export function ascSummarizeSubscriptionTsv(kind: string, periods_json: string, reports_json: string, has_app_name: boolean, app_name: string): string;

export function ascSummarizeSalesReportsJson(frequency: string, periods_json: string, reports_json: string, has_app: boolean, app_id: string, app_sku: string): string;

export function ascParseFinanceJson(target: string, text: string, now_ms: number): string;

export function ascParseSubReportsJson(target: string, text: string, now_ms: number): string;

export function ascParseSalesOptionsJson(input: string, now_ms: number): string;

export function ascIsValidVendor(s: string): boolean;

export function ascFormatSubscriptionsSummary(app_name: string, rows_json: string, incomplete: boolean, cursor: string): string;

export function ascValidateSubCursorJson(decoded_json: string): string;

export function ascSelectReadyProductsJson(rows_json: string, app_name: string, products_str: string, singular: string, plural: string, list_action: string): string;

export function ascExtractInflightVersionId(message: string): string;

export function ascParseProductsStatementJson(target: string, text: string): string;

export function ascFormatPerfMetricsJson(app_name: string, metric_type: string, payload_json: string): string;

export function ascSummarizeAnalyticsTsv(preset: string, tsv_chunks_json: string): string;

export function ascPickReportRequestIndex(requests_json: string): number;

export function ascAllowedSegmentHost(hostname: string): boolean;

export function ascParseAnalyticsOptionsJson(input: string): string;

export function appConnBuildDelegatedPermsJson(read_scope: string): string;

export function appConnBuildTokenRequestJson(repos_json: string, perms_json: string): string;

export function appConnValidateCompletionSource(provider_id: string, source: string, parent: string): string;

export function appConnBuildJwtPartsJson(app_id: string, now_sec: number): string;

export function appConnBuildActionHttpJson(plan_json: string): string;

export function appConnExtractPrFactsJson(pull_json: string): string;

export function appConnCheckRepoProbeMatch(covered_json: string, owner: string, repo: string): boolean;

export function appConnCheckAdminReposPageJson(payload_json: string): string;

export function appConnCheckLinkerAdmin(perm_json: string, github_user_id: number): boolean;

export function appConnParseAccessTokenJson(payload_json: string): string;

export function appConnExtractTargetId(payload_json: string): string;

export function appConnExtractInstallationId(payload_json: string): string;

export function appConnBuildFetchUrl(api_base: string, path: string): string;

export function appConnContentsPath(owner: string, repo: string, file_path: string, has_ref: boolean, ref_str: string): string;

export function appConnRepoPath(owner: string, repo: string): string;

export function appConnSenderSnapshotJson(provider_id: string, provider_name: string): string;

export function x_media_format_status_summary(username: string, account_id: string, media_id: string, state: string, check_after_seconds: number): string;

export function x_media_format_thread_partial_error(input_json: string): string;

export function x_media_format_thread_summary(input_json: string): string;

export function x_media_format_publish_summary(input_json: string): string;

export function x_media_format_upload_summary(input_json: string): string;

export function x_media_parse_action(action: string, target: string, text: string): PlanResult;

export function x_ads_format_stats_report(input_json: string): string;

export function x_ads_extract_entity_meta(listed_json: string): string;

export function x_ads_format_funding(username: string, ads_account_id: string, limit_in: number, payload_json: string): string;

export function x_ads_format_campaigns(username: string, ads_account_id: string, limit_in: number, payload_json: string): string;

export function x_ads_format_accounts(username: string, payload_json: string): string;

export function x_ads_resolve_window(input_json: string, now_ms: number): PlanResult;

export function x_ads_parse_action(action: string, target: string, text: string): PlanResult;

export function sentry_validate_created_project(created_json: string, expected_slug: string, fallback_name: string): PlanResult;

export function sentry_select_team(items_json: string, org_slug: string): PlanResult;

export function sentry_select_public_dsn(items_json: string, allow_http: boolean, project_slug: string): PlanResult;

export function sentry_format_project_list(organization: string, items_json: string): PlanResult;

export function sentry_format_issue_list(project: string, search: string, items_json: string): PlanResult;

export function sentry_validate_issue_event(issue_id: string, input_issue: string, issue_json: string, event_json: string): PlanResult;

export function sentry_extract_exception_context(entries_json: string, mechanisms_json: string): PlanResult;

export function sentry_parse_action(action: string, target: string, text: string): PlanResult;

export function sentry_is_group_id(s: string): boolean;

export function oauth_check_token_payload(provider_id: string, provider_name: string, payload_json: string): PlanResult;

export function oauth_build_authorize_params(input_json: string): string;

export function oauth_plan_refresh_check(input_json: string): PlanResult;

export function oauth_validate_routed_installation(provider_id: string, payload_json: string): PlanResult;

export function oauth_extract_provider_context(provider_id: string, response_json: string): string;

export function oauth_build_token_fields(input_json: string): PlanResult;

export function oauth_describe_google_token_error(provider_id: string, payload_json: string): string;

export function oauth_validate_verified_state_claims(input_json: string): PlanResult;

export function oauth_build_authorize_claims(input_json: string): string;

export function oauth_validate_bitbucket_grant(payload_json: string, initial: boolean): PlanResult;

export function oauth_should_forget_on_disconnect(provider_id: string, flow: string): boolean;

export function oauth_additional_scopes(provider_id: string, storage_scope: boolean, cf_zone_scope: boolean): string[];

export function oauth_shared_client_prefix(provider_id: string): string;

export function oauth_google_grant_info(provider_id: string): PlanResult;

export function graphql_validate_extract(input_json: string): PlanResult;

export function graphql_check_mutation_response(provider_name: string, root_fields_json: string, data_json: string): PlanResult;

export function graphql_format_plan_summary(input_json: string): string;

export function graphql_format_schema_overview(provider_id: string, provider_name: string, schema_overview: string, recipes_json: string): string;

export function graphql_parse_schema_target(provider_id: string, target: string, text: string): PlanResult;

export function graphql_classify_document(source: string, operation_name: string): PlanResult;

export function gplay_format_store_reports_list(package_name: string, bucket: string, listed_json: string): string;

export function gplay_plan_store_reports(input_json: string): PlanResult;

export function gplay_storage_refused_error(input_json: string): PlanResult;

export function gplay_summarize_play_csv(csv_text: string, max_rows: number): string;

export function gplay_parse_csv_rows(csv: string, max_rows: number): string;

export function gplay_parse_service_account(raw: string): PlanResult;

export function gplay_format_voided_purchases(package_name: string, days: number, response_json: string): string;

export function gplay_format_reviews(package_name: string, unanswered: boolean, response_json: string): string;

export function gplay_format_anomalies(package_name: string, response_json: string): string;

export function gplay_format_error_issues(package_name: string, days: number, response_json: string): string;

export function gplay_build_error_issues_query(days: number, limit: number, issue_type: string, now_ms: number): string;

export function gplay_format_vitals_metric(input_json: string): string;

export function gplay_format_vitals_overview(input_json: string): string;

export function gplay_build_vital_query(metric: string, metadata_json: string, days: number, by_dim: string, overview: boolean, now_ms: number): string;

export function gplay_parse_action(action: string, target: string, text: string, now_ms: number): PlanResult;

export function gplay_parse_vitals_options(input: string): PlanResult;

export function gplay_vital_spec_info(metric: string): PlanResult;

export function gplay_normalize_reports_bucket(raw: string): string;

export function admob_format_report(input_json: string): PlanResult;

export function admob_format_adunits(account: string, app_filter: string, result_json: string): PlanResult;

export function admob_format_apps(account: string, result_json: string): PlanResult;

export function admob_format_accounts(result_json: string): PlanResult;

export function admob_parse_list_adunits(raw: string): PlanResult;

export function admob_format_micros(raw: string): string;

export function admob_build_report_body(options_json: string, start: string, end: string, time_zone: string): string;

export function admob_report_metrics(options_json: string): string[];

export function admob_parse_report_options(input: string): PlanResult;

export function admob_valid_ad_unit_id(value: string): boolean;

export function admob_valid_app_id(value: string): boolean;

export function gmail_format_receipt(action: string, input_json: string, sent_id: string): string;

export function gmail_format_list_summary(kind: string, query: string, several: boolean, lines_json: string): string;

export function gmail_resolve_sending_identity(input_json: string): PlanResult;

export function gmail_extract_sender_address(from: string, mailbox_address: string): string;

export function gmail_summarize_draft(draft_json: string): PlanResult;

export function gmail_plan_reply_headers(input_json: string): PlanResult;

export function gmail_parse_send_as_aliases(listed_json: string, mailbox_address: string): PlanResult;

export function gmail_preview_json(prepared_json: string): string;

export function gmail_parse_action(action: string, target: string, text: string): PlanResult;

export function gmail_file_headers(name: string, mime_type: string): string[];

export function gmail_build_raw_message(headers_json: string, body: string): string;

export function gmail_build_from_header(address: string, name: string): string;

export function gmail_format_message_line(message_json: string): string;

export function gmail_format_message_text(message_json: string, id: string, mailbox: string): PlanResult;

export function gmail_find_external_bodies(payload_json: string): string;

export function gmail_extract_bodies(payload_json: string): string;

export function gmail_extract_links(plain: string, html: string): string;

export function gmail_plain_stands_in_for_html(plain: string, html: string): boolean;

export function gmail_html_to_text(html: string): string;

export function gmail_decode_entities(value: string): string;

export function gmail_validate_path(method_name: string, path: string, upload: boolean): PlanResult;

export function gcp_mon_format_list_row(resource: string, row_json: string): string;

export function gcp_mon_redact_url(raw: string): string;

export function gcp_mon_parse_alert_policy(project: string, id: string, raw_json: string, is_update: boolean): PlanResult;

export function gcp_mon_parse_create_notification_channel(project: string, raw_json: string): PlanResult;

export function gcp_mon_merge_update_uptime_check(current_json: string, patch_json: string): PlanResult;

export function gcp_mon_parse_update_uptime_check(project: string, id: string, raw_json: string): PlanResult;

export function gcp_mon_parse_create_uptime_check(project: string, raw_json: string): PlanResult;

export function cmd_format_call_outcome(visibility: string, ok: boolean, summary: string, url: string, is_provider_err: boolean, error_status: number, is_remedy: boolean, error_msg: string, private_mask: string): PlanResult;

export function cmd_format_queued_receipt(manifest_name: string, action_id: string, request_id: string): string;

export function cmd_check_missing_credentials(provider_name: string, requires_json: string, credentials_json: string, declared_fields_json: string): PlanResult;

export function cmd_action_preview(provider_id: string, action_id: string, prepared_json: string, target: string, text: string): string;

export function cmd_approval_receipt(name: string, action_id: string, request_id: string, status: string): string;

export function cmd_action_authority_failure(error_code: string, error_message: string, slack_workspace_taken_code: string): string;

export function cmd_action_refusal(action_id: string, mode: string): string;

export function cmd_resolve_action_policy(has_manifest: boolean, effect: string, db_mode: string, default_permission: string): string;

export function cf_plan_policy_sync(alert_type: string, space_id: string, hook_id: string, policies_json: string): string;

export function cf_check_alert_type(alert_type: string, groups_json: string): string;

export function cf_setting_confirm_result(zone_name: string, setting: string, value: string, changed: boolean, response_json: string): PlanResult;

export function cf_plan_put_dns(input_json: string): PlanResult;

export function cf_plan_rollback(script: string, account: string, input_version: string, reason: string, deployments_json: string): PlanResult;

export function cf_verify_exact_zone(domain: string, account: string, zones_json: string): PlanResult;

export function cf_zone_suffixes(hostname: string): string[];

export function cf_format_send_email_result(from: string, to: string, sent_json: string): PlanResult;

export function cf_format_register_domain(domain: string, cost: string, renewal: string, currency: string, created_json: string): PlanResult;

export function cf_plan_register_domain(domain: string, row_json: string): PlanResult;

export function cf_format_domain_check(domain: string, row_json: string): string;

export function cf_format_list_response(kind: string, input_json: string): string;

export function cf_setting_plan_change(input_json: string): PlanResult;

export function cf_dns_confirm_result(input_json: string): PlanResult;

export function cf_dns_plan_change(input_json: string): PlanResult;

export function cf_format_d1_query(input_json: string): string;

export function cf_format_deployments(script: string, account: string, deployments_json: string): string;

export function cf_parse_deployments(result_json: string): string;

export function cf_format_query_logs(script: string, account: string, level: string, minutes: number, result_json: string): string;

export function cf_build_query_logs_body(script: string, level: string, minutes: number, now_ms: number): string;

export function cf_put_dns_content(dns_type: string, raw: string): PlanResult;

export function cf_parse_action(action: string, target: string, text: string): PlanResult;

export function cf_format_grant_refusal(input_json: string): string;

export function cf_select_target(input_json: string): PlanResult;

export function cf_check_api_payload(payload_json: string): PlanResult;

export function cf_read_only_sql(sql: string): string;

export function cf_split_account(value: string): string;

export function asc_process_page_response(response_json: string, max_page_size: number, page_label: string): PlanResult;

export function asc_validate_url_parts(expected_origin: string, actual_origin: string, pathname: string, has_userinfo_or_hash: boolean, require_version: boolean, page_label: string): PlanResult;

export function asc_plan_webhook_sync(input_json: string): PlanResult;

export function asc_freeze_app_input(app_json: string, input_json: string, extra_preview_json: string): string;

export function asc_format_error_message(status: number, problem: string, fallback: string, is_report: boolean): string;

export function asc_decode_cursor(cursor: string): PlanResult;

export function asc_encode_cursor(search: string): string;

export function asc_format_problem(payload_json: string, quiet: boolean): string;

export function asc_validate_relationship_snapshot(raw_json: string): PlanResult;

export function asc_related_ids(row_json: string, name: string): string[];

export function asc_related_id(row_json: string, name: string): string;

export function asc_parse_resource(raw_json: string): string;

export function asc_build_jwt_unsigned(key_id: string, issuer_id: string, now_seconds: number): string;

export function asc_validate_credentials(key_id_raw: string, issuer_id_raw: string, has_private_key: boolean): PlanResult;

export function sentryExceptionMechanismStr(value_sentinel_json: string): string;

export function sentryIssueMetadataJson(issue_sentinel_json: string): string;

export function sentryEventMetadataJson(event_sentinel_json: string, aux_json: string): string;

export function parseReplStatementJson(target_raw: string, text: string, allow_account_prefix: boolean, is_graphql: boolean, extra_envelope_keys_json: string, require_intent: boolean, require_digest: boolean, allow_credentials_in_body: boolean): string;

export function parseModifierLineJson(line: string): string;

export function parseReplTargetJson(raw_target: string, allow_account_prefix: boolean): string;

export function coWriterActionOutcomeMessage(kind: string, written_count: number, quote: string): string;

export function coWriterRefusalMessage(still_writing: boolean): string;

export function coWriterBuildTurnPromptJson(input_json: string): string;

export function coWriterPlanBeginAction(kind: string, quote: string, block_markdowns: readonly string[], typing_block_indices: readonly number[], typing_names: readonly string[]): CoWriterBeginPlan;

export function coWriterReplaceMarkdown(original: string, quote: string, text: string): string;

export function coWriterEvaluatePacedAllowance(allowance: number, allowance_at: number, now: number, burst_chars: number, chars_per_second: number, text: string, at: number, received: number): CoWriterAllowanceResult;

export function coWriterOccurrences(text: string, part: string): number;

export function coWriterShortened(text: string): string;

export function coWriterIsLocalImage(src: string): boolean;

export function connectorOAuthFailureMetadataJson(extra_sentinel_json: string): string;

export function buildOAuthDiagnosticPayloadJson(provider_id: string, has_diagnostic: boolean, diagnostic_json: string): string;

export function diagnoseGoogleGrantValidationJson(provider_id: string, initial: boolean, primary_scope: string, payload_sentinel_json: string, allowed_scopes_json: string, required_scopes_json: string): string;

export function parseDingTalkSyncHttpJson(source: string, suite_id: string, developer_corp_id: string, now: number): string;

export function dingtalkStructuredJsonMbt(source: string): string;

export function buildChannelDocumentHistoryJson(visible_messages_json: string, block_revisions_json: string): string;

export function truncateCommentQuoteMbt(text: string): string;

export function planRangeEditsFinalizeJson(window_json: string, sorted_edits_json: string, inverse_edits_json: string, groups_json: string, single_slices_json: string): string;

export function planRangeEditsExpandStepJson(window_json: string, sorted_edits_json: string, groups_json: string, gi: number, expand_left: boolean, expand_right: boolean): string;

export function planRangeEditsPrepareJson(window_json: string, raw_edits_json: string, has_clear_proof_prefix: boolean, clear_proof_prefix: string): string;

export function planLocateDocumentAnchorJson(window_json: string, query_json: string, offset_shift: number, has_validated_token: boolean, slice_start: number, slice_end: number): string;

export function projectChannelDocumentWindowJson(channel_id: string, prepared_messages_json: string, has_older: boolean, has_history_head: boolean, history_head_seq: number, has_content_rev: boolean, content_rev: number): string;

export function findChunkIndicesForSpan(chunk_starts: readonly number[], chunk_ends: readonly number[], start_doc: number, end_doc: number): ChunkSpanIndices;

export function prepareWindowTokenAlignment(chunk_ids: readonly string[], chunk_starts: readonly number[], chunk_ends: readonly number[], total_chars: number, has_first_block: boolean, first_block_id: string, has_last_block: boolean, last_block_id: string): WindowTokenAlignmentPrep;

export function locateUniqueTextSpanMbt(text: string, needle: string, has_before: boolean, context_before: string, has_after: boolean, context_after: string): UniqueTextSpanResult;

export function isCollaborativeEditableChunkJson(chunk_sentinel_json: string, is_read_only_kind: boolean): boolean;

export function scanTransclusionCandidateLinesJson(body: string): string;

export function mergeAdminOverviewPartitionsJson(now: string, space_limit: number, user_limit: number, activity_days: number, partitions_json: string): string;

export function withSignupsJson(overview_json: string): string;

export function withActiveUsersJson(overview_json: string, user_days_json: string): string;

export function emptyAdminPlatformTotalsJson(): string;

export function adminDayAfterMbt(date: string): AdminDayAfterResult;

export function adminDayNumberMbt(date: string): AdminDayNumberResult;

export function adminActivityUtcWindowMbt(now_ms: number, days: number): AdminActivityWindowResult;

export function githubPullRequestEventMessageJson(event: string, payloadJson: string, owner: string, repo: string, repoUrl: string, number: number, verdictJson: string): string;

export function summarizeReviewText(raw: string, fallback: string): string;

export function githubPullRequestEventByAuthor(event: string, payloadJson: string): boolean;

export function githubPullRequestRunningCiStartedAt(event: string, payloadJson: string): string | undefined;

export function githubPullRequestRunningCiSha(event: string, payloadJson: string): string | undefined;

export function githubSettledCheckSuiteSha(event: string, payloadJson: string): string | undefined;

export function githubPullRequestClosed(event: string, action: string): boolean;

export function githubWebhookIssueNumbersJson(event: string, payloadJson: string): string;

export function compileXArticleMarkdown(input: MbtCompileXArticleInput): MbtCompileXArticleResult;

export function buildAgentLaunchStagePoint(stage: string, outcome: string, durationMs: number, shardId: string | undefined, errorCode: string | undefined, version: string, evidenceCodes: readonly string[]): MbtPostgresObservabilityPoint | undefined;

export function buildPostgresReadinessPoint(shardId: string, outcome: string, durationMs: number, errorCode: string | undefined, version: string, evidenceCodes: readonly string[]): MbtPostgresObservabilityPoint;

export function buildPostgresSessionPoint(input: MbtPostgresSessionPointInput): MbtPostgresObservabilityPoint | undefined;

export function buildPostgresQueryPoint(input: MbtPostgresQueryPointInput): MbtPostgresObservabilityPoint | undefined;

export function postgresSampleRate(raw: string | undefined, fallback: number): number;

export function flowActivityWindow(sentAts: readonly string[], editedAts: readonly string[]): MbtFlowActivityWindow;

export function appendH2MemorySection(current: string, body: string): string | undefined;

export function isH1MarkdownBody(body: string): boolean;

export function removePageSectionSlice(markdown: string, start: number, end: number, depth: number): string | undefined;

export function findMatchingMemorySectionBlock(blockIds: readonly string[], blockDepths: readonly number[], blockTitles: readonly string[], sectionId: string, sectionBody: string | undefined): MbtMatchedSectionBlock | undefined;

export function formatPageForReconcile(pageId: string, title: string, accessMode: string, body: string, outline: readonly MbtReconcileOutlineItem[], blocks: readonly MbtReconcileBlockItem[], maxBytes: number): string;

export function formatMemoryOrganizerTree(pages: readonly MbtMemoryTreePage[], maxBytes: number, maxPages: number): string;

export function prepareMemoryOrganizerCreate(flowMode: string | undefined, parentPageId: string | undefined, title: string, treePages: readonly MbtMemoryTreePage[], linkedPages: readonly MbtMemoryLinkedPage[], hasFlowFirstActivityMs: boolean, flowFirstActivityMs: number): MbtPreparedCreateCheck;

export function normalizeMemoryOrganizerTitle(title: string): string;

export function prepareMemoryOrganizerReconcileAnswer(raw: string): MbtPreparedReconcileAnswer | undefined;

export function prepareMemoryOrganizerAnswer(raw: string): MbtPreparedTriageAnswer | undefined;

export function extractJsonObjectString(raw: string): string | undefined;

export function memoryOrganizerRequest(requestId: string): MbtParsedMemoryOrganizerRequest | undefined;

export function buildMemoryOrganizerRequestId(channelId: string, spaceId: string, throughSequence: number, throughContentRevision: number, targetPageId: string | undefined, nonce: string | undefined, fallbackUuid: string, retry: boolean): string;

export function isMemoryOrganizerExcludedChannel(createdBy: string | undefined, spaceDreamScope: string | undefined): boolean;

export function buildEncodedHumanPresenceIndex(sessions: readonly MbtLiveHumanSession[]): MbtHumanMemberPresence[];

export function buildHumanMemberPresenceForChannel(visibleHumanMemberIds: readonly string[], sessions: readonly MbtLiveHumanSession[], channelId: string): MbtHumanMemberPresence[];

export function filterOnlineHumanUserIds(memberIds: readonly string[], onlineUserIds: readonly string[]): string[];

export function visibleHumanUserIds(visibleHumanMemberIds: readonly string[]): string[];

export function githubRepositoryWebhookEventSpec(event: string, payloadJson: string, owner: string, repo: string, repoUrl: string): MbtGitHubWebhookEventSpec | undefined;

export function githubWebhookMessageBody(event: string, payloadJson: string, owner: string, repo: string, repoUrl: string): string;

export function githubFeatureForWebhookEvent(event: string, refType: string): string | undefined;

export function githubDeliveryExcepted(payloadJson: string, exceptions: readonly string[]): boolean;

export function nextGitHubRepositoryFeatures(current: readonly string[], requested: readonly string[], action: string, requestedExceptions: readonly string[]): string[];

export function withGitHubSubscriptionAnchor(features: readonly string[], underMessageId: string | undefined, afterMessageId: string | undefined): string[];

export function githubSubscriptionAnchor(stored: readonly string[]): MbtGitHubSubscriptionAnchor | undefined;

export function githubSubscriptionAnchorToken(underMessageId: string | undefined, afterMessageId: string | undefined): string | undefined;

export function withGitHubSubscriptionSubscribers(features: readonly string[], instanceIds: readonly string[]): string[];

export function githubSubscriptionSubscribers(stored: readonly string[]): string[];

export function githubSubscriptionSubscriberToken(instanceId: string | undefined): string | undefined;

export function githubSubscriptionExceptions(stored: readonly string[]): string[];

export function githubIssueUnsubscribeFeaturesFromCommand(body: string): string[];

export function githubSubscriptionSelectionFromCommand(body: string): MbtGitHubSubscriptionSelection;

export function githubWebhookRepositoryIdentity(ownerLogin: string, ownerName: string, repoName: string, htmlUrl: string): MbtGitHubRepoIdentity | undefined;

export function githubRepositoryIsPublic(hasPrivate: boolean, isPrivate: boolean, visibility: string): boolean;

export function githubIssueSourceRef(repository: string, number: number): string;

export function finalizeWorkflowRunGroupTransition(draftFactJson: string, groupState: string, shouldAlertFailure: boolean, failureKey: string): string;

export function prepareWorkflowRunGroupTransition(priorJson: string | undefined, updateJson: string): MbtWorkflowGroupPrep;

export function finalizePrStatusTransition(draftFactJson: string, nextState: string, hasPendingReviewsUpdate: boolean, effectivePendingCount: number, nextReviewState: string | undefined, shouldAlertFailure: boolean, alertSha: string): string;

export function preparePrStatusTransition(priorJson: string | undefined, updateJson: string): MbtPrTransitionPrep;

export function workflowRunConclusionStatus(conclusion: string): string;

export function githubSubscriptionBlockMessageId(stored: readonly string[]): string | undefined;

export function githubSubscriptionBlockToken(messageId: string | undefined): string | undefined;

export function commitGroupShaForWorkflowRun(headSha: string | undefined, headBranch: string | undefined, defaultBranch: string | undefined, displayTitle: string | undefined, event: string | undefined, hasPullRequests: boolean): string | undefined;

export function normalizeChannelMessageFields(input: MbtChannelMessageFieldsInput): MbtChannelMessageFieldsResult | undefined;

export function agentEditedMessageMaySteer(senderKind: string, addressesRecipient: boolean): boolean;

export function agentEditedMessageShouldWake(input: MbtEditedWakeInput): boolean;

export function agentChannelMessageMaySteer(requestsInterrupt: boolean, addressesRecipient: boolean): boolean;

export function agentChannelMessageRequestsInterrupt(senderKind: string, deliveryIntent: string): boolean;

export function agentChannelMessageDeliveryIntent(input: MbtAgentDeliveryIntentInput): string;

export function channelMessageDeliveryIntent(isStructuralContext: boolean, hasAutoLaunch: boolean, hasReuseHarness: boolean): string;

export function isStructuralContextMessage(hasContainerKind: boolean, containerKind: string, messageId: string, hasConnectorResultVisibility: boolean, isAgentContext: boolean): boolean;

export function shouldResolveDefaultWorkTarget(input: MbtDefaultWorkTargetInput): boolean;

export function addedSummonTexts(previousSummons: readonly string[], nextSummons: readonly string[]): string[];

export function canonicalEditWakeMentionScope(hasBroadcast: boolean, hasExact: boolean, exactTokens: readonly string[]): string;

export function effectiveEditMentionScope(nextBody: string, hasPreviousBody: boolean, prevHasBroadcast: boolean, nextHasBroadcast: boolean, prevExactTokens: readonly string[], nextExactTokens: readonly string[], authorKind: string | undefined): MbtEditMentionScope;

export function workTargetInstanceIdOf(raw: string | undefined): string | undefined;

export function workTargetMetadataValue(mode: string, targetInstanceId: string | undefined): string;

export function remapAttachmentSlotRefs(body: string, oldSlots: readonly number[], newSlots: readonly number[], start: number, end: number): string;

export function canonicalizeAttachmentRefsByList(body: string, attachmentIds: readonly string[]): string;

export function reconcileUnresolvedAttachmentRefs(baseBody: string, localBody: string, incomingBody: string): string;

export function hasNewUnresolvedAttachmentRef(committedBody: string, liveBody: string): boolean;

export function sanitizeAgentHostTraceHistory(input: MbtTraceSanitizeInput): MbtTraceSanitizeResult;

export function parseAgentHostTraceLegacyCursor(value: string): MbtParsedLegacyTraceCursor | undefined;

export function agentHostTraceBudgetCanJoin(requestExists: boolean, keyWaiters: number, totalWaiters: number): boolean;

export function agentHostTraceBudgetCanStart(requestExists: boolean, totalRequests: number, instanceRequests: number, totalWaiters: number): boolean;

export function agentHostTraceWaitMs(hasSince: boolean, hasBefore: boolean, hasWaitMs: boolean, waitMs: number): number;

export function mergePageCommentAnchorJson(existing_anchor_json: string, located_json: string, has_yjs_positions: boolean, has_range: boolean): string;

export function validateUnlinkPageQuery(page_id: string, conversation_id: string): RoutePlan;

export function parseMemoryCursorTrailLimit(raw: string): number;

export function validatePageEditsQuery(body_json: string): RoutePlan;

export function validatePageCommentPatch(body_json: string): RoutePlan;

export function analyzePageCommentCreateAnchor(body_json: string): string;

export function buildPageAwarenessJson(page_id: string, head_revision: number, scope: string, order_json: string, updates_json: string, present_json: string, links_json: string, working_json: string): string;

export function validatePreReviewRequest(is_matching_run: boolean, body_json: string): RoutePlan;

export function validateRevisionMomentQuery(revision_raw: string, conversation_raw: string): RoutePlan;

export function filterSortPageChangesRevisions(revisions_json: string, since: number): string;

export function validatePageChangesQuery(since_raw: string): RoutePlan;

export function collectPageSubtreeIds(root_page_id: string, tree_pages_json: string): string[];

export function planPagePatchBody(body_json: string): string;

export function validatePageWsUpgrade(upgrade_header: string, protocol_header: string, prefix: string): RoutePlan;

export function planPageLiveTicketRequest(request_json: string, is_agent: boolean, can_edit: boolean, agent_suggest_only: boolean, expected_fragment: string): RoutePlan;

export function planPageGetQuery(query_json: string, run_channel_id: string): string;

export function validateLiveOverviewInitBody(body_json: string): RoutePlan;

export function validateLiveOverviewPutBody(body_json: string): RoutePlan;

export function validateDreamProposalStateBody(body_json: string): RoutePlan;

export function validateDreamRulesBody(body_json: string): RoutePlan;

export function validateOverviewBriefingBody(body_json: string): string;

export function validatePageOutputRequest(has_bound: boolean, bound_instance_id: string, bound_channel_id: string, param_channel_id: string, raw_text: string): RoutePlan;

export function buildPageFileHeadersJson(entry_file: string, entry_mime: string, content_hash: string, has_query_name: boolean, query_name: string, cache_control: string): string;

export function etagMatchesIfNoneMatch(has_range: boolean, if_none_match: string, content_hash: string): boolean;

export function checkPageMediaHolding(referenced: boolean, unsaved: boolean, held_for_page: boolean, held_by_open_page: boolean): boolean;

export function checkCrystallizeAudienceContainment(has_effectively_restricted: boolean, effectively_restricted: boolean, access_mode: string, channel_mode: string): RoutePlan;

export function parsePageErrorPayload(payload_json: string, status: number): RoutePlan;

export function shapeInlineCrystallizeResponse(is_delegated: boolean, comment_summary_json: string, resolver: string, effective_launch: boolean, has_reply: boolean, reply_message_id: string, reply_sequence: number): string;

export function scopeCrystallizeFinalId(final_id: string, channel_id: string, run_channel_id: string): string;

export function shapeInlineThreadUpdateResponse(result_json: string, action: string, to_target: string): RoutePlan;

export function buildInlinePostCommitPlanJson(input_json: string): string;

export function buildInlineAppendCommandJson(input_json: string): string;

export function parseOptionalInlineRequestJson(raw_text: string, invalid_message: string): RoutePlan;

export function planInlineCommandOptions(has_run: boolean, has_final_id: boolean, final_id: string, has_raw_say_marker: boolean): RoutePlan;

export function planInlineMessagePrecheck(has_principal: boolean, has_instance_id: boolean, has_raw_say_marker: boolean, has_final_id: boolean, final_id: string): RoutePlan;

export function buildAppendCommitPlanJson(input_json: string): string;

export function buildAppendCommandJson(input_json: string): string;

export function parsePositiveIntQuery(raw: string): number;

export function validateDeleteMessageQuery(permanent_param: string, expected_version_param: string): RoutePlan;

export function validateMoveMessageRequest(raw_body_json: string, query_expected_version: string, is_revert: boolean): RoutePlan;

export function validateBlockYjsWsUpgrade(upgrade_header: string, protocol_header: string, prefix: string): RoutePlan;

export function validateBlockYjsRequest(is_agent: boolean, body_json: string, expected_fragment: string): RoutePlan;

export function expandSettledOpIds(raw_params: readonly string[]): string[];

export function shapeMessageEditContentJson(payload_json: string, fallback_body: string): string;

export function validateMessageEditBody(body_json: string, principal_kind: string, has_raw_say_marker: boolean): RoutePlan;

export function planSpaceFlowSubscription(channel_id: string, has_forced_enabled: boolean, forced_enabled: boolean, body_json: string, default_source: string): RoutePlan;

export function validateAgentAppendIdentity(has_principal: boolean, principal_instance_id: string, body_instance_id: string, has_attributed_agent: boolean, has_raw_say_marker: boolean): RoutePlan;

export function resolveAttributedAgentRun(run_json: string, body_agent_name: string, body_instance_id: string, body_run_id: string, body_exec_key: string): RoutePlan;

export function validateAppendMessageGuards(body_json: string, has_principal: boolean): RoutePlan;

export function normalizeAppendMessageBody(raw_body_json: string, is_document: boolean): RoutePlan;

export function parsePlacementAnchorsJson(body_json: string, require_one: boolean): RoutePlan;

export function buildDocumentSessionTicketJson(input_json: string): string;

export function parsePositiveRevisionParam(raw: string): RoutePlan;

export function selectEditedHistoryBlockIds(messages_json: string): string[];

export function planDocumentCommentUpdateGuards(action: string, principal_kind: string, has_attachments: boolean, phase: string): RoutePlan;

export function buildDocumentCommentPayload(anchor_json: string, start_chunk_body_len: number, has_quote_override: boolean, quote_override: string, body_text: string, author_label: string, author_kind: string, now_iso: string): RoutePlan;

export function mergeAndSortDocumentCommentsJson(legacy_json: string, cross_source_json: string): string;

export function buildDocumentCursorPlanJson(anchor_json: string, verb_raw: string, object_raw: string): string;

export function validateLegacyLinkQuery(block_id_raw: string, seq_raw: string): RoutePlan;

export function validateDocumentSessionWsUpgrade(upgrade_header: string, protocol_header: string, scope_raw: string, prefix: string): RoutePlan;

export function validateDocumentSessionRequest(is_agent: boolean, raw_body_json: string, expected_fragment: string): RoutePlan;

export function planOrderedWindowQuery(has_limit: boolean, limit_val: number, max_chunks: number, has_before_pos: boolean, has_before_cursor: boolean): string;

export function parseDocumentGetQuery(query_json: string): RoutePlan;

export function planChannelReadPostAck(payload_json: string, channel_id: string, user_id: string): string;

export function validateChannelReadAckBody(body_json: string): RoutePlan;

export function planAnnotationCreate(body_text: string, uuid_fallback: string): RoutePlan;

export function pickHistoryAttentionBlock(before_id: string, after_id: string, tail_id: string): string;

export function planChannelHistoryQuery(query_json: string): RoutePlan;

export function planChannelPatch(body_text: string): RoutePlan;

export function validateChannelTailsRequest(body_json: string): RoutePlan;

export function validateChannelOpenRequest(body_json: string): RoutePlan;

export function planChannelCreatePostSpace(body_json: string, effective_space_id: string, run_created_by_json: string): RoutePlan;

export function planChannelCreatePreSpace(body_text: string): RoutePlan;

export function parseChannelsListQuery(family_of_raw: string, find_raw: string): RoutePlan;

export function validateChannelViewPreferencePatch(body_json: string): RoutePlan;

export function validateLocalePreferencePatch(body_json: string): RoutePlan;

export function planCollaboratorReconcile(body_json: string, is_agent_run: boolean, uuid_fallback: string, single_write_code: string): RoutePlan;

export function resolveCollaboratorRequestId(body_json: string, uuid_fallback: string): string;

export function planDaemonControlResultPost(body_json: string, completed_json: string, is_spawn_route: boolean): string;

export function validateDaemonLeaseRenew(body_json: string): RoutePlan;

export function planDaemonControlPoll(wait_ms_raw: string, wait_mode_raw: string, reply_recovery_raw: string): string;

export function checkRunCheckoutBinding(run_json: string, channel_id: string, execution_key: string, machine_id: string): RoutePlan;

export function validateRunCheckoutRequest(channel_id: string, run_id: string, execution_key: string, repository: string): RoutePlan;

export function classifyGithubMintError(reason: string): RoutePlan;

export function planGithubRepoTokenRequest(channel_id: string, has_target: boolean, run_id: string, execution_key: string, legacy_enabled: boolean): RoutePlan;

export function parseMachineDaemonRepoBody(body_json: string): string;

export function validateMachineDaemonMigrationFence(body_json: string): RoutePlan;

export function normalizeEnrolledDaemonJson(daemon_json: string): RoutePlan;

export function validateMachineDaemonCredRequest(body_json: string, owner_id: string, host_id: string, host_name: string, hostname: string): RoutePlan;

export function validateLaunchPreviewRequest(body_json: string): RoutePlan;

export function formatRequestLocation(city: string, country: string): string;

export function classifyBetterAuthRouteError(kind: string, status: number, message: string, is_email_config_err: boolean, is_transient: boolean, email_config_code: string, user_mismatch_msg: string): string;

export function validateLoginEmailRequest(body_json: string): RoutePlan;

export function buildCliLoginRedirectUrl(app_origin: string, redirect_uri: string, state: string, hub_url: string): string;

export function buildRootHealthPayload(version_id_raw: string, tag_raw: string, hub_url: string, relay_url: string): string;

export function buildBoundedRequestId(prefix: string, id: string, max_len: number): string;

export function isStaleChannelRoute(is_placement_stale_error: boolean, has_status: boolean, status: number, code: string | undefined): boolean;

export function classifyPostgresMessageFailure(is_authority_error: boolean, is_content_control_error: boolean, is_space_control_error: boolean, has_error_status: boolean, error_status: number, error_message: string, error_code: string, error_retryable: boolean, has_details: boolean, error_reason: string | undefined, is_transaction_conflict: boolean, is_retryable_postgres: boolean, tx_conflict_error: string, tx_conflict_code: string): MbtFailureClassification;

export function stripCallerOriginJson(snapshot_json: string): MbtAuthorityDecision;

export function buildPostgresSenderSnapshotJson(identity_json: string, run_identity_json: string, avatar_url: string | undefined, resolved_model_label: string | undefined): string;

export function buildAgentSenderPresentationJson(value_json: string, resolved_model_label: string | undefined): string;

export function buildImportedSenderSnapshotJson(author_json: string, sender_id: string): MbtAuthorityDecision;

export function validatePrincipalJson(input_json: string): MbtAuthorityDecision;

export function validateBoundedText(raw: string, has_string: boolean, field: string, maximum_bytes: number): MbtAuthorityDecision;

export function isCollaborativelyEditableBlock(message_id: string, sender_kind: string, message_kind: string, app_metadata_json: string): boolean;

export function isStreamingBlockMetadataJson(app_metadata_json: string): boolean;

export function planMarkCardAnsweredResultJson(result_json: string): string;

export function buildFallbackWorkPayloadJson(delivered_payload_json: string, sanitized_metadata_json: string, fallback_instance_id: string): string;

export function buildDeliveryShareRequestJson(delivered_payload_json: string, share_owner: string, share_human: boolean, share_instances: boolean, notification_json: string, open_questions_json: string, has_open_questions: boolean, allow_fallback_wake: boolean): string;

export function planChannelMoveUpdatesJson(moved_message_json: string, moved_children_json: string): string;

export function planChannelCommandMetaSyncJson(family: string, receipt_json: string, skip_yjs_sync: boolean): string;

export function planChannelEditCommandContextJson(input_json: string, edited_json: string, stored_previous_body: string, has_edit_scope: boolean, scope_has_exact: boolean, scope_has_broadcast: boolean): string;

export function planEvaluationTraceUpsertJson(command_id_or_uuid: string, evaluation_id_raw: string, actor_instance_id_raw: string, actor_name_raw: string): MbtAuthorityDecision;

export function extractBatchTailAgentMessageIds(messages_json: string): string[];

export function buildEditMutationEnvelopeJson(edit_result_json: string, candidate_json: string, edited_message_json: string, space_id: string, previous_body: string): string;

export function buildHistoryResponseMetaJson(channel_id: string, base_has_more: boolean, selected_count: number, candidates_count: number, history_head_sequence: number, content_revision: number, principal_acked_sequence_json: string, fresh_ink_read_state_json: string): string;

export function buildRecoveryOpConflictDetailsJson(existing_details_json: string, current_entity_version: number, current_body: string, rejected_incoming_body: string): string;

export function shouldReanchorInlineComment(parsed_exists: boolean, parsed_target_message_id: string, target_message_id: string, parsed_status: string, has_range: boolean): boolean;

export function shouldScanInlineComments(previous_body: string, next_body: string, prev_is_comment: boolean, next_is_comment: boolean): boolean;

export function planDocumentPatchRestoreFieldsJson(candidate_json: string, actor_kind: string, actor_id: string, actor_snapshot_json: string, xmatrix_snapshot_json: string, restored_at: string, force_record_rev: boolean, revisions_enabled: boolean): string;

export function planDocumentPatchRecallOp(expected_entity_version: number, has_op_expected_version: boolean, op_expected_version: number, force_record_rev: boolean, gate_record_rev: boolean): MbtAuthorityDecision;

export function planDocumentPatchEditOpJson(actor_kind: string, launch_not_false: boolean, operations_count: number, has_invocation_selections: boolean, body_matches_incoming: boolean, bundle_body: string, next_body: string, added_summons_count: number, force_record_rev: boolean, prepared_record_rev: boolean): string;

export function projectMessageOutlineEntriesJson(candidates_json: string): string;

export function buildMovedProductUpdateJson(product_json: string, entity_version_json: string, actor_snapshot_json: string, after_message_id: string | undefined): string;

export function buildTombstoneProductMessageJson(candidate_json: string, from_json: string, input_json: string): string;

export function validateProductThreadSummaryJson(summary_json: string): string;

export function projectProductMessageJson(input_json: string): string;

export function buildTargetedAgentWorkPayloadJson(channel_id: string, message_id: string, sequence: number, body: string, from_json: string, sent_at: string, instance_id: string, sanitized_metadata_json: string): string;

export function planExternalEditRouteDecisionJson(family: string, has_message_id: boolean, has_body: boolean, write_route: string, has_expected_version: boolean, skip_yjs_sync: boolean, has_page_session: boolean, diff_previous_body: string | undefined, base_body: string | undefined): string;

export function planBlockPlacementFanoutJson(placements_enabled: boolean, fanout_space_id: string | undefined, message_json: string, tombstone: string | undefined, fallback_at: string | undefined, now_iso: string): string;

export function classifyAppendCoordinationErrorCode(is_authority_error: boolean, authority_code: string, is_error: boolean, error_name: string): string;

export function shouldRetryMessageMutationConflict(explicit_expected_version: boolean, is_authority_error: boolean, error_code: string, attempt: number, max_attempts: number): boolean;

export function buildPrepareAppendWorkTargetJson(body: string, sender_kind: string, sender_id: string, run_proof_instance_id: string | undefined, reply_to_message_id: string | undefined): string;

export function planDocumentPatchPostEffectsJson(channel_id: string, edits_json: string, tombstones_json: string, substantive_flags: readonly boolean[], woken_counts_json: string, actor_user_id: string | undefined, now_iso: string): string;

export function buildAppFactInitialDeliveryPayloadJson(channel_id: string, message_id: string, body: string, committed_json: string, pub_evidence_json: string, from_json: string, app_metadata_json: string, work_fields_json: string, now_iso: string): string;

export function planAppFactAboutScheduleKind(schedule_about: boolean, include_activity_provenance: boolean, is_terminal: boolean, mode: string, has_valid_sequence: boolean, sequence: number): string;

export function classifyAppFactAppendError(is_authority_error: boolean, error_code: string, has_placement: boolean, attempt: number): string;

export function validateBlockUndoPreflight(block_id: string, revisions_enabled: boolean, has_expected_version: boolean, expected_version: number, current_version: number, has_requested_target_rev: boolean, requested_target_rev: number, has_target: boolean, target_rev: number, has_current_rev: boolean, current_rev: number, target_has_payload: boolean): MbtAuthorityDecision;

export function validateSenderRepairCandidateJson(candidate_sender_kind: string, candidate_sender_id: string, candidate_record_digest: string, has_payload_bundle: boolean, existing_snapshot_json: string, expected_json: string): MbtAuthorityDecision;

export function planSenderRepairRequestJson(actor_kind: string, input_json: string): MbtAuthorityDecision;

export function extractQuestionnaireRouteJson(metadata_json: string, sender_snapshot_json: string, from_ledger: boolean): string;

export function validateAppFactCandidate(is_xmatrix_author: boolean, expected_app_author_id: string, candidate_sender_kind: string, candidate_sender_id: string, candidate_recalled: boolean): MbtAuthorityDecision;

export function planSystemNoticeUpdateJson(candidate_message_kind: string, candidate_recalled: boolean, bundle_body: string, bundle_residual_json: string, has_bundle_residual: boolean, source: string, instance_id: string, next_body: string, incoming_app_metadata_json: string): MbtAuthorityDecision;

export function planWorkActivityUpdateJson(candidate_message_kind: string, candidate_recalled: boolean, existing_activity_json: string, next_activity_json: string, bundle_residual_json: string, has_bundle_residual: boolean): MbtAuthorityDecision;

export function planDocumentPatchTargetsJson(operations_json: string): MbtAuthorityDecision;

export function planMessageMoveJson(kind: string, channel_id: string, actor_json: string, input_json: string): MbtAuthorityDecision;

export function planCollectionMutationJson(family: string, actor_kind: string, actor_id: string, input_json: string): MbtAuthorityDecision;

export function planEditUpdateDispatchJson(input_json: string): MbtAuthorityDecision;

export function planEditMetadataAndResidualJson(input_json: string): MbtAuthorityDecision;

export function planEditCandidatePreflightJson(input_json: string): MbtAuthorityDecision;

export function evaluateBlockAccessJson(input_json: string): MbtAuthorityDecision;

export function planSearchLoopStep(scanned: number, budget: number, result_count: number, result_limit: number, candidate_page_size: number, last_batch_count: number, last_requested: number, is_initial: boolean): MbtSearchStepDecision;

export function matchSearchCandidateJson(candidate_json: string, needle_lower: string, agent_name_lower: string | undefined): string;

export function planMessageSearchQuery(query: string, has_channel_id: boolean, has_from: boolean, has_resume_token: boolean): MbtSearchQueryPlan;

export function planBatchTailsFoldPhase2(underfilled_count: number, phase1_estimated_bytes: number, total_byte_budget: number): MbtBatchFoldPhase2Plan;

export function planBatchTailByteTrimsJson(channels_json: string, per_channel_budget: number, total_budget: number): string;

export function selectHistoryPageByBudget(candidate_wire_bytes: readonly number[], forward: boolean, page_byte_budget: number): MbtHistoryPageBudgetResult;

export function planHistoryRequest(has_after_sequence: boolean, has_after_position: boolean, order: string | undefined, has_limit: boolean, limit: number, has_expand_folded_to: boolean, expand_folded_to: number, max_fold_limit: number): MbtHistoryRequestPlan;

export function buildCardAnsweredCommandId(channel_id: string, user_id: string, uuid: string): string;

export function planChannelLiveDeliveryJson(payload_json: string, routing_notifications_json: string, non_document_runtime_wake: boolean, has_push_config: boolean): string;

export function selectAgentRunWorkBlockId(messages_json: string, instance_id: string, is_standalone_connector: readonly boolean[]): string | undefined;

export function resolveAttachmentOwnerUserIdJson(command_json: string): MbtAuthorityDecision;

export function parseSpaceAttentionSubjectJson(subject_id: string): string;

export function reduceDeliveryAgentResponsesJson(responses_json: string, collect_woken: boolean, collect_interrupted: boolean, collect_connected: boolean, is_update: boolean, allow_fallback_wake: boolean, target_instance_id: string | undefined): string;

export function planDeliverChannelMessageJson(payload_json: string, routing_json: string, sanitized_metadata_json: string, metadata_unchanged: boolean, non_document_runtime_wake: boolean, fallback_wake_on_zero_work: boolean, work_target_metadata_val: string | undefined): string;

export function isLiveRoutingJson(value_json: string): boolean;

export function isCommittedWorkTargetJson(value_json: string): boolean;

export function planAppFactAppendFieldsJson(outcome_metadata_json: string, include_activity_provenance: boolean, under_message_id: string | undefined, after_message_id: string | undefined): string;

export function planAppFactWorkAudienceJson(terminal: boolean, subscribers: readonly string[]): string;

export function githubFactAttemptCommandId(command_id: string, attempt: number): string;

export function planBroadcastUpdateFramesJson(messages_json: string, wake_all: boolean, wake_subscriber_ids: readonly string[], has_attention_targets: boolean, attention_target_ids: readonly string[], content_authority_json: string): string;

export function extractYjsEditSyncContextJson(edited_json: string, actor_user_id: string | undefined): string;

export function extractExternalEditRouteContextJson(input_json: string): string;

export function filterLaunchableEditSummons(new_summons: readonly string[], modified_summons: readonly string[]): string[];

export function selectRestingWakePlanJson(instances_json: string, has_broadcast: boolean, has_exact: boolean, has_new_instance_summon: boolean, matched_ids: readonly string[]): string;

export function planDocumentWorkJson(has_scope: boolean, scope_has_broadcast: boolean, live_audience_mode: string, resting_audience_mode: string, exclude_instance_id: string | undefined, instances_json: string, matched_instance_ids: readonly string[]): string;

export function selectIdlestLiveInstanceIndex(candidates_json: string): number;

export function extractContentAuthorityJson(receipt_json: string): string;

export function planAcknowledgeJson(channel_id: string, actor_json: string, input_json: string): MbtAuthorityDecision;

export function finalizeAppendResultJson(result_json: string, actor_kind: string, actor_id: string, run_owner_user_id: string | undefined, work_target_json: string, message_id: string, channel_id: string, body: string): string;

export function planAppendCommitJson(input_json: string): MbtAuthorityDecision;

export function planAppendPreflightJson(channel_id_raw: string, command_json: string, flags_json: string): MbtAuthorityDecision;

export function projectProgramTraceAndBindingsJson(payload_json: string): string;

export function projectProgramTraceJson(payload_json: string): string;

export function resolveRequestBindingsFromTraceJson(payload_json: string): string;

export function planGroupOutcomesJson(ways_json: string, outcomes_json: string): string;

export function planFindLoopReturnJson(stood_json: string, waits_json: string, rounds: string, has_at: boolean, at_ms: number): string;

export function planBuildAskStepJson(request_json: string, app_display_name: string, is_open: boolean): string;

export function planBuildWaitStepJson(has_at: boolean, at_ms: number, outside_streams_json: string): string;

export function planClassifyEndJson(status: string, has_error: boolean, error: string, has_result: boolean, result_json: string): string;

export function planPassBudget(ledger_json_len: number): number;

export function planSameFlowJson(steps_json: string): string;

export function planRoundsHandledJson(ledger_json: string): string;

export function planWaitsBegunJson(ledger_json: string): string;

export function planStreamTextJson(stream_json: string): string;

export function planRequestAnswersJson(request_json: string, action_specs_json: string, has_prepared_reply: boolean, prepared_reply_json: string): string;

export function planSampleValueJson(form_json: string, definitions_json: string, depth: number): string;

export function nornAppStoreConnectLibrary(): string;

export function nornXLibrary(): string;

export function nornGmailLibrary(): string;

export function nornGithubLibrary(): string;

export function extractGmailEventDataJson(message_id: string, mailbox_address: string, has_private_detail: boolean, private_detail: string): string;

export function nornActionStatementJson(app: string, action: string, input_json: string): string;

export function buildConnectorEventManifestsJson(provider_manifests_json: string): string;

export function matchesAppStreamJson(stream_json: string, provider: string, feature: string): boolean;

export function matchesGithubStreamJson(stream_json: string, kind: string, repository: string): boolean;

export function matchesEventsStreamJson(stream_json: string, app: string, kind: string, has_source: boolean, source: string, has_subject: boolean, subject: string): boolean;

export function isNornStreamJson(value_json: string): boolean;

export function nornStepAbandonedReason(is_app: boolean, verb: string, is_person: boolean, holder: string, handed_on: boolean): string;

export function nornStepExtractV2CarryoverJson(entries_json: string): string;

export function nornStepPlanBranchesJson(payload_json: string): string;

export function compactNornSeenEventsJson(seen_events_json: string, now_ms: number, ttl_ms: number, max_keys: number): string;

export function delegationRefusalStr(conditions_count: number, to: string, to_is_agent: boolean, to_is_person: boolean, to_is_instance: boolean): string;

export function nornPageEndJson(program_json: string, app_names_json: string): string;

export function plainResultStr(value_json: string): string;

export function nornEndDeliveryJson(has_author_instance: boolean, author_instance_id: string, has_page: boolean, page_waits_on_json: string): string;

export function nornEndBodyStr(ended_json: string, on_page: boolean): string;

export function nornHarnessQuestionBuildJson(who: string, questions_json: string, bridge_json: string): string;

export function nornHarnessQuestionPromptJson(questions_json: string): string;

export function nornQuestionBuildJson(input_json: string): string;

export function extractBodyBulletLinesJson(question: string): string;

export function nornRequestResolutionJson(input_json: string): string;

export function nornOutcomeTextStr(holder: string, reply_json: string, has_otherwise: boolean, otherwise: string): string;

export function formatNornReplyTextJson(reply_json: string, has_otherwise: boolean, otherwise: string, omit_private_read: boolean): string;

export function formatNornReplyValueStr(value_json: string): string;

export function nornPersonBodyJson(request_json: string, asking_json: string, delegation_json: string): string;

export function nornAskingOtherwiseJson(source: string, asked_with_command: boolean): string;

export function nornRequestCardJson(request_json: string, request_ref: string, holder_json: string, asking_json: string): string;

export function nornDeliveryJson(request_json: string, request_ref: string, request_ref_token: string, opts_json: string): string;

export function summonConditionsJson(conditions_json: string): string;

export function nornAppRefusalStr(request_json: string, specs_json: string): string;

export function nornActionAnswerJson(summary: string, has_url: boolean, url: string, has_data: boolean, data_json: string): string;

export function nornRequestWordsJson(request_json: string, app_display_name: string): string;

export function isPersonHolder(holder: string, harness_mention_count: number): boolean;

export function isAgentHolder(holder: string, harness_mention_count: number): boolean;

export function isInstanceHolder(holder: string): boolean;

export function resolveProgramLibrariesJson(roots_json: string, catalog_json: string, catalog_refs_json: string, problems_json: string): string;

export function collectAstModuleRefsJson(ast_json: string): string;

export function collectSpaceLibrariesJson(pages_blocks_json: string, has_override: boolean, override_page_id: string, override_blocks_json: string): string;

export function pageFactsKeyJson(fact_blocks_json: string): string;

export function nornProgramsInJson(raw_blocks_json: string, max_programs: number): string;

export function finalizeNornRunBlocksJson(raw_blocks_json: string): string;

export function finalizeNornFactBlocksJson(raw_blocks_json: string): string;

export function finalizeNornLibBlocksJson(raw_blocks_json: string): string;

export function nornBlockSource(name: string, has_edition: boolean, edition: string): string;

export function reservedNornLibraryNames(): string[];

export function nornHostInterface(): string;

export function extractAppRequestEffectJson(request_json: string, app_name: string, has_binding: boolean, binding: string): string;

export function extractActionBindingsJson(source: string): string;

export function summarizeNornValueShapeJson(reply_value_json: string): string;

export function nornValueToEvaluatedValueJson(raw_value_json: string): string;

export function extractReuseEnvelopeJson(messages_json: string, message_id: string, fallback_iso: string): string | undefined;

export function extractFirstMessageBodyJson(messages_json: string, message_id: string, target_sequence: number): string | undefined;

export function planReuseFallbackStepJson(fallback_json: string, attempted_ids_json: string): string;

export function buildReuseResultEntryJson(confirmed_reused_json: string): string;

export function extractWaitingInstancesPageJson(rows_json: string, owner_user_id: string, limit: number): string;

export function buildLaunchCommandKey(message_id: string, has_source_revision: boolean, source_revision: number): string;

export function needsHashedMessageCommandId(prefix: string, message_id: string): boolean;

export function selectMachineWakePromptJson(rows_json: string, instance_id: string, awaiting_message_id: string): string | undefined;

export function buildDroppedWakeModelNoteJson(instance_id: string, model: string, resets_at_ms: number): string;

export function planAddressedRestingWakeRejectionsJson(matched_pairs_json: string, known_codes_json: string): string;

export function classifyAutoSummonPreviewError(code: string, status: number, prefer_fast_reply: boolean, has_offline: boolean): string;

export function buildAutoSummonTagsJson(selection_json: string): string;

export function planDispatchRejectionsJson(rejected_json: string, known_codes_json: string, has_quota_retry: boolean, now_iso: string): string;

export function partitionAutomaticTextTaskIndicesJson(input_json: string): string;

export function planLaunchCandidateNarrowingJson(input_json: string): string;

export function buildPlacementEvidenceRankingJson(ranking_json: string, chosen_index: number): string;

export function planLaunchWorkspacesAndWavesJson(input_json: string): string;

export function planFirstResponderOptionsJson(candidate_json: string, allowed_pairs_json: string): string;

export function compareJointRankingTieBreak(l_s0: number, l_s1: number, l_s2: number, l_s3: number, l_net: number, l_quota: number, l_transfer: number, l_utility: number, l_out: number, l_idx: number, r_s0: number, r_s1: number, r_s2: number, r_s3: number, r_net: number, r_quota: number, r_transfer: number, r_utility: number, r_out: number, r_idx: number): number;

export function weighJointRankingJson(input_json: string): string;

export function computeEnvironmentHeadroom(has_load: boolean, load0: number, has_cores: boolean, cores: number, has_cpu_usage: boolean, cpu_usage: number, has_mem: boolean, mem_avail: number, mem_total: number, quota_pace: number): HeadroomResult;

export function selectQuotaRecoveryModelJson(facts_json: string, used_up_json: string, exhausted_by_model_json: string): string | undefined;

export function usesRuntimeDefaultsJson(candidate_json: string, tags_json: string): boolean;

export function computeModelPairsJson(candidate_json: string, tags_json: string): string;

export function fitRoutingStateToInputBudgetJson(state_json: string, questions_json: string, max_bytes: number): string | undefined;

export function buildFlowReceiptAndInversesJson(input_json: string): string;

export function formatUnifiedPatchResponseJson(mode: string, tx_response_json: string): string;

export function normalizeUndoTransactionSpansJson(request_json: string): string;

export function planFlowChangedChunksJson(prior_chunks_json: string, next_chunks_json: string, forward_edits_json: string): string;

export function planFlowPostCommitRawMessagesJson(input_json: string): string;

export function applyPageRangeEditsJson(input_json: string): string;

export function validateFlowSpanOffsetsJson(input_json: string): string;

export function planDocumentTransactionPrepJson(input_json: string): string;

export function documentActorSnapshotJson(actor_json: string): string;

export function normalizeAuthorityFailureJson(kind: string, status: number, code: string, message: string): string;

export function statusForAnchorError(code: string): number;

export function buildReconfigureEffectsJson(input_json: string): string;

export function stripCollaboratorOrdinalSuffix(target: string): string;

export function normalizeInterruptOutcomeJson(target: string, resolved_id: string, outcome_json: string): string;

export function selectCollaboratorStopTargetJson(target: string, ordinal: number, has_ordinal: boolean, instance_id: string, channel_id: string, live_targets_json: string): string;

export function planCollaboratorHandoffJson(target: string, ordinal: number, request_id: string, source_message_id: string, to_json: string, source_json: string, birthplace_source_message_id: string, successor_harness: string): string;

export function normalizeSwitchControlOutcomeJson(target: string, kind: string, value: string, outcome_json: string): string;

export function planCollaboratorSpawnJson(spec_json: string, request_id: string, index: number): string;

export function buildCollaboratorMachinesJson(daemons_json: string): string;

export function planSelfScopeDiffInputsJson(self_instance_id: string, facts_json: string, settings_json: string): string;

export function planStopAllBirthplaceSyncsJson(results_json: string, facts_json: string): string;

export function planDirectCollaboratorActionJson(action_json: string, facts_json: string, has_stop_all: boolean, has_interrupt: boolean, has_reborn: boolean): string;

export function buildBirthplaceDeleteStopActionsJson(born_json: string, facts_json: string): string;

export function buildBirthplaceLiveInstancesJson(born_json: string, facts_json: string): string;

export function buildHandoffBirthplaceUpdateModeJson(to_json: string): string;

export function normalizeGitHubFileResponseJson(owner: string, repo: string, file_path: string, has_ref: boolean, ref_val: string, payload_json: string, has_text: boolean, decoded_text: string, text_limit: number): string;

export function mergeGitHubInstallationReposJson(lists_json: string): string;

export function planGitHubAdministeredAccountsJson(user_json: string, accounts_json: string): string;

export function buildGitHubCheckRunPayloadJson(name: string, head_sha: string, conclusion: string, title: string, summary: string, details_url: string): string;

export function wrapPkcs1RsaPrivateKeyInPkcs8(pkcs1: Uint8Array): Uint8Array;

export function extractPemKeySpecJson(pem: string): string;

export function projectGitHubRepositoriesJson(repos_json: string, mode: string, parent: string): string;

export function normalizeGitHubInstallationReposPageJson(payload_json: string): string;

export function normalizeGitHubImportOpenIssuesJson(issues_json: string): string;

export function selectGitHubImportMarkdownPaths(tree_json: string, readme_path: string): string[];

export function evaluateGitHubCommitCheckVerdictJson(suite_eval_json: string, suite_runs_by_id_json: string, runs_json: string): string;

export function evaluateGitHubCommitCheckSuitesJson(head_sha: string, pull_json: string, suites_json: string): string;

export function normalizeGitHubWorkflowRunsListJson(payload_json: string): string;

export function normalizeGitHubWorkflowRunJson(payload_json: string): string;

export function normalizeGitHubPullRequestForReviewJson(pr_number: number, pull_json: string, files_json: string, checks_json: string, open_prs_json: string, repository_public: boolean): string;

export function normalizeGitHubMergeJson(fetched_issue_json: string, merge_method: string, payload_json: string): string;

export function normalizeGitHubReviewJson(payload_json: string): string;

export function normalizeGitHubCommentJson(payload_json: string): string;

export function normalizeGitHubUpdatedIssueJson(fetched_issue_json: string, target_state: string, payload_json: string): string;

export function normalizeGitHubCreatedIssueJson(owner: string, repo: string, fallback_title: string, payload_json: string): string;

export function normalizeGitHubIssueSnapshotJson(ref_json: string, issue_json: string, pull_json: string, files_json: string, comments_json: string): string;

export function normalizeGitHubInstallationAccountJson(payload_json: string): string | undefined;

export function buildSpaceLaunchRepoCacheKeyUrl(hub_url: string, connection_id: string, metadata_json: string, github_links_json: string, version: number): string | undefined;

export function buildGitHubInstallUrlPlanJson(app_slug: string, state: string, mode: string, installation_id: string): string;

export function classifyGitHubFileAuthError(error_message: string): string;

export function isGitHubRateLimited(ratelimit_remaining: string, has_retry_after: boolean, body_text: string): boolean;

export function githubConnectorTerminalFailureJson(error_message: string, has_error: boolean, has_repo: boolean, repo_owner: string, repo_name: string): string;

export function githubAuthHasCapability(auth_caps: readonly string[], conn_caps: readonly string[], conn_scopes: readonly string[], capability: string): boolean;

export function githubInstallationCapabilities(payload_json: string): string[];

export function githubConnectionHasInstallation(metadata_json: string, installation_id: string): boolean;

export function githubConnectionInstallationIds(metadata_json: string): string[];

export function planGitHubConnectorActionJson(input_json: string): string;

export function relayRuntimePlanHumanFanoutJson(label: string, accepted: boolean, reason: string, delivered: number, failed: number, fail_on_partial: boolean): string;

export function relayRuntimePlanCommittedEventJson(byte_length: number, payload_json: string, has_catalog_event: boolean, catalog_revision: number, has_workspace_event: boolean, workspace_revision: number, workspace_resource_safe: string, has_trace_event: boolean, trace_version: number, trace_owner_id: string, trace_viewer_id: string): string;

export function relayRuntimeValidateMachineControlJson(kind: string, body_json: string): string;

export function relayRuntimeValidateObservableEventJson(is_channel: boolean, body_json: string): string;

export function relayRuntimeValidateTurnInterruptJson(body_json: string): string;

export function relayRuntimeValidateControlSwitchJson(body_json: string): string;

export function relayRuntimeValidateInboxWakeJson(body_json: string): string;

export function relayRuntimeValidateSwitchContinuationJson(body_json: string): string;

export function relayRuntimeValidateTurnRetryJson(body_json: string): boolean;

export function relayRuntimeValidateAgentTraceQueryJson(raw_instance_id: string, max_events: number, limit_cap: number, has_order: boolean, order_val: string, has_since: boolean, since_valid: boolean, has_before: boolean, before_valid: boolean, has_wait_ms: boolean, wait_ms: number, wait_cap: number): string;

export function relayRuntimeParseAgentPresenceQueryJson(has_agent_id: boolean, raw_agent_id: string, has_run_id: boolean, raw_run_id: string, has_instance_id: boolean, raw_instance_id: string, has_channel_id: boolean, raw_channel_id: string): string;

export function relayRuntimeBoundedId(raw: string, max_len: number): string;

export function relayRuntimeAdmitCell(has_owner_cell: boolean, owner_cell: string, computed_owner_cell: string): string;

export function pageSessionPlanCommitPostJson(revision_kind: string, facts_changed: boolean, reanchored_count: number, edited_blocks_count: number, principal_kind: string, principal_system: boolean, has_previous_body: boolean, from_live_socket: boolean, conversation_ids_count: number): string;

export function pageSessionPlanEditScheduleNoteJson(has_programs_problem: boolean, programs_problem: string, has_programs_found: boolean, found_key: string, synced_key: string, has_synced_key: boolean): string;

export function pageSessionPlanRehydrateLoaderJson(has_first_principal: boolean, has_arg_principal: boolean, persisted_json: string, socket_count: number): string;

export function pageSessionPlanRevalidateActionsJson(sockets_json: string, socket_keys_json: string, verdicts_json: string): string;

export function pageSessionPlanRevalidateKeysJson(sockets_json: string): string;

export function pageSessionPlanWakeMissingJson(connected_json: string, waking_json: string, due_json: string): string;

export function pageSessionPlanSummaryDueJson(has_identity: boolean, has_people: boolean, has_last: boolean, last_ended: boolean, last_started_at: number, last_revision: number, now_ms: number): string;

export function pageSessionProgramsRetryDelayMs(attempt: number): number;

export function pageSessionPlanSettleJson(socket_count: number, has_pending_edits: boolean, retry_transient: boolean, retries: number, has_programs_due: boolean): string;

export function pageSessionClassifyCommitError(is_page_control_error: boolean, status: number, code: string): string;

export function pageSessionValidateBlockShardSyncJson(body_json: string): string;

export function pageSessionBuildAttachmentJson(connection_id: string, ticket_json: string): string;

export function pageSessionBuildTicketPayloadJson(body_json: string): string;

export function pageSessionPlanDirtyShardJson(block_id: string, body_bytes_len: number, update_bytes_len: number, max_inline_bytes: number, has_prev_chunk: boolean, prev_chunk_gen: string, prev_chunk_count: number, new_chunk_gen: string): string;

export function pageSessionPlanChunkCleanupJson(prev_doc_count: number, has_prev_doc_gen: boolean, prev_doc_gen: string, next_doc_count: number, has_next_doc_gen: boolean, next_doc_gen: string, prev_base_count: number, has_prev_base_gen: boolean, prev_base_gen: string, next_base_count: number, has_next_base_gen: boolean, next_base_gen: string, prev_manifest_count: number, has_prev_manifest_gen: boolean, prev_manifest_gen: string, next_manifest_count: number, has_next_manifest_gen: boolean, next_manifest_gen: string): string;

export function pageSessionPlanBlockViewDeliveryJson(frame_valid: boolean, frame_type: string, allowed_ids_json: string, sockets_json: string): string;

export function pagePrincipalFromSessionJson(principal_json: string): string;

export function pageSessionRouteRequest(method_str: string, pathname: string): string;

export function nornProgramExtractHarnessAnswerJson(ended_json: string): string;

export function nornProgramBuildCardNoteJson(kind: string, actor_kind: string, actor_label: string, actor_id: string, text: string, target_ref: string, prefix: string): string;

export function nornProgramBuildReopenPlanJson(author_mention: string, request_ref: string, actor_label: string, has_previous_text: boolean, previous_text: string, answer: string, has_reason: boolean, reason: string, base_resolution_json: string, selected_values_json: string): string;

export function nornProgramDelegateTargetRefusal(to: string, is_person: boolean, people_count: number, first_person_id: string, delegator_is_person: boolean, delegator_user_id: string, is_instance: boolean, has_instance_at: boolean, is_agent: boolean): string;

export function nornProgramValidateDelegateSyntaxJson(raw_to: string): string;

export function nornProgramEventRetryDelayMs(attempts: number): number;

export function nornProgramPlanSyncDiffJson(prev_blocks_json: string, next_blocks_json: string): string;

export function nornProgramFormatStartProblems(total: number, partition_outcome: string, partition_started: number, problems_json: string): string;

export function nornProgramBuildSayPayloadJson(input_json: string): string;

export function nornProgramReplyToId(program_id: string, on_page: boolean, ask_prefix: string, harness_prefix: string, parsed_message_id: string): string;

export function nornStepFinalizeWriteJson(status: string, channel_id: string, requests_json: string, prev_requests_json: string, request_branches_json: string, branch_meta_json: string, active_branch_ids_json: string, said_count: number): string;

export function nornStepPlanDrainingJson(requests_json: string, delivered_ids_json: string, delegated_ids_json: string): string;

export function nornPassesUndeliverableReason(deliverable_ok: boolean, holder: string, is_app: boolean, has_app_refusal: boolean, app_refusal: string, is_person: boolean, cond_count: number, has_cond_refusal: boolean, cond_refusal: string, delivery_bytes: number, max_bytes: number): string;

export function nornClassifyReadAnswer(verb: string, has_form: boolean, form_kind: string, form_name: string, form_def_kind: string, has_eval_value: boolean, eval_value_type: string): string;

export function nornNormalizeOptionObjJson(item_json: string): string;

export function nornGuardRunningBlocksPlanJson(current_blocks_json: string, target_blocks_json: string, running_names_json: string, remove_names_json: string, libs_changed: boolean): string;

export function nornBlockTagStr(kind: string, name: string, has_edition: boolean, edition: string): string;

export function nornFormatDiagnosticsStr(prefix: string, diagnostics_json: string): string;

export function machineDaemonPlanDeliverPreparedGate(has_owner: boolean, socket_open: boolean, session_epoch: number, input_epoch: number): string;

export function machineDaemonPlanDispatchPostJson(delivered: boolean, msg_type: string, snapshot_complete: boolean, msg_ok: boolean, msg_instance_id: string, has_receipt: boolean, receipt_phase: string, had_activation_phase: boolean): string;

export function machineDaemonPlanDispatchGateJson(has_activation_phase: boolean, msg_type: string): string;

export function machineDaemonPlanStandbySlotsJson(sessions_json: string, owner_user_id: string, filter_ids_json: string): string;

export function machineDaemonPlanResolveSoleRouteJson(candidates_json: string): string;

export function machineDaemonPlanRehydrateRouteJson(incoming_seen_ms: number, incoming_conn_ms: number, peers_json: string): string;

export function machineDaemonPlanEvictSilentJson(candidates_json: string, now_ms: number, silence_ms: number): string;

export function machineDaemonPlanCatalogHealJson(has_confirm: boolean, has_session: boolean, has_activation_phase: boolean, has_not_before: boolean, not_before_ms: number, now_ms: number, interval_ms: number): string;

export function machineDaemonCleanCapabilitiesJson(caps_json: string): string;

export function machineDaemonValidateConnectBinding(msg_token: string, msg_display_name: string, msg_machine_id: string, principal_owner_id: string, principal_owner_email: string, principal_machine_id: string, daemon_user_id: string, daemon_email: string, daemon_machine_id: string): boolean;

export function machineDaemonCompareRecency(left_seen_ms: number, left_conn_ms: number, right_seen_ms: number, right_conn_ms: number): number;

export function machineDaemonShouldPersistOffline(close_code: number, remaining_owners: number): boolean;

export function machineDaemonRouteKey(owner_user_id: string, machine_id: string): string;

export function machineDaemonSameRouteIdentity(left_owner: string, left_machine: string, right_owner: string, right_machine: string): boolean;

export function channelBlockFormatCommitReceiptJson(receipt_json: string, now_iso: string): string;

export function channelBlockFormatSubmitEditErrorJson(err_json: string, fallback_message: string): string;

export function channelBlockBuildCommandId(command_kind: string, caller_command_id: string, block_id: string, uuid: string): string;

export function channelBlockPlanAlarmPostFlushJson(action: string, outcome: string, has_pending_edits: boolean, has_unnotified_commit: boolean, has_incomplete_decl: boolean, epoch_changed: boolean, retries: number, active_clients_before: number, current_clients_after: number, has_active_agent_stream: boolean): string;

export function channelBlockPlanSocketMessageAlarm(epoch_changed: boolean, has_pending_edits: boolean, has_unnotified_commit: boolean, has_incomplete_decl: boolean): string;

export function channelBlockPlanStreamCloseCreateJson(channel_id: string, block_id: string, published_body: string, committed_json: string, create_cmd_json: string, placement_json: string, has_committed_sender: boolean, committed_sender_json: string, fallback_sender_json: string, evidence_json: string, actor_user_id: string, sender_instance_id: string, sender_run_id: string): string;

export function channelBlockMergeRecoveryOpIdsJson(cmd_ids_json: string, folded_ids_json: string): string;

export function channelBlockValidateSubmitEditJson(payload_json: string): string;

export function channelBlockValidateStreamOpenJson(payload_json: string): string;

export function channelBlockValidateSyncJson(is_meta_only: boolean, body_json: string): string;

export function channelBlockValidateTicketJson(body_json: string): string;

export function channelBlockComputeDormantDriftJson(persisted_entity_version: number, persisted_dirty: boolean, persisted_unnotified: boolean, has_last_notified_body: boolean, last_notified_body: string, persisted_committed_body: string, head_entity_version: number, head_body: string): string;

export function channelBlockPlanPersistStateJson(encoded_bytes: number, prev_count: number, has_prev_gen: boolean, prev_gen: string, next_gen: string): string;

export function buildBlockStreamCreateCommandJson(input_json: string): string;

export function channelBlockRouteRequest(method_str: string, pathname: string): string;

export function channelBlockAlarmRetryDelayMs(attempt_index: number): number;

export function agentHistoryIsUnseenCandidate(candidate_ver: number, has_seen_ver: boolean, seen_ver: number, occurred_ms_valid: boolean, occurred_ms: number, exact_since_ms: number, use_strict_cutoff: boolean): boolean;

export function agentHistoryPlanEditEntryGateJson(has_seq: boolean, seq: number, effective_after: number, current_ver: number, has_recorded_ver: boolean, recorded_ver: number, has_snapshot_from_seq: boolean, snapshot_from_seq: number, has_explicit_snapshot: boolean, edited_at_valid: boolean, edited_at_ms: number, exact_since_ms: number, query_since_ms: number, is_own_relay: boolean, latest_editor_allowed: boolean, has_notifying_edits: boolean): string;

export function agentHistoryIsExcludedEditorJson(editor_json: string, session_instance_id: string, session_agent_id: string, session_owner_user_id: string, session_agent_name: string): boolean;

export function agentHistoryNormalizeEditedByJson(raw_json: string, msg_edited_by_json: string, msg_from_json: string): string;

export function agentHistoryPlanEditCatchupInitJson(effective_after: number, has_head_rev: boolean, head_rev: number, has_initial_cursor: boolean, initial_cursor_ms: number, has_client_after_rev: boolean, client_after_rev: number, has_client_edited_after: boolean, client_edited_after_ms: number, has_fallback_since: boolean, fallback_since_ms: number, has_snapshot_from_seq: boolean, snapshot_from_seq: number, has_edited_versions: boolean): string;

export function agentHistoryPlanReplayMetricsJson(query_mode: string, query_limit: number, frame_count: number, page_sequences_json: string, has_frame_seq: boolean, max_frame_seq: number, tail: number, metric_mode: string, requested_after: number, effective_after: number): string;

export function agentHistoryPatchJoinedFrameJson(joined_json: string, edit_frame_count: number, truncated: boolean, has_next_cursor: boolean, next_cursor_json: string): string;

export function agentHistoryValidatePageJson(channel_id: string, limit: number, order: string, messages_meta_json: string, position_order_valid: boolean, byte_length: number): string;

export function agentHistoryPlanReplayJson(requested_limit: number, has_client_after: boolean, client_after: number, has_socket_cursor: boolean, socket_cursor: number, acked_floor: number): string;

export function agentHistoryPlanJoinJson(requested_limit: number, has_client_after: boolean, client_after: number, has_socket_cursor: boolean, socket_cursor: number, tail: number, acked_floor: number): string;

export function agentHistoryBuildQueryJson(message_json: string, before_pos_valid: boolean, after_pos_valid: boolean, before_ms_valid: boolean): string;

export function agentHistoryValidateBinding(channel_id: string, principal_channel_id: string, run_channel_id: string): string;

export function agentHistoryValidateSequence(is_number: boolean, value: number, field: string): string;

export function agentHistoryValidateLimit(value: number, allow_zero: boolean): string;

export function applySelectProjectionJson(valueJson: string, projectionJson: string): MbtSelectApplyResult;

export function parseSelectProjectionJson(expression: string): MbtSelectParseResult;

export function buildSlowMessageCoordinationLog(outcome: string, errorCode: string | undefined, durations: MbtMessageCoordinationDurations): MbtSlowCoordinationLog;

export function buildAgentLaunchCoordinatorPoint(outcome: string, preparedToWakeMs: number, wakeToClaimMs: number, claimBatchSize: number, eligibleCount: number, oldestEligibleAgeMs: number, maintainMs: number, versionRaw: string | undefined): MbtAnalyticsPoint;

export function buildChannelReservationCleanupPoint(outcome: string, deleted: number, remaining: number, oldestAgeMs: number, durationMs: number, versionRaw: string | undefined): MbtAnalyticsPoint;

export function buildMessageCoordinationPoint(outcome: string, errorCode: string | undefined, durations: MbtMessageCoordinationDurations, versionRaw: string | undefined, sampleRateRaw: string | undefined, slowMsRaw: string | undefined, sampled: boolean): MbtAnalyticsPoint | undefined;

export function coordinationSlowMs(raw: string | undefined): number;

export function coordinationSampleRate(raw: string | undefined): number;

export function backgroundAdmissionAcquire(holders: readonly MbtBackgroundPermitHolder[], limit: number, maintenanceLimit: number, leaseMs: number, holder: string, lane: string, now: number): MbtBackgroundAcquireResult;

export function admissionStripe(channelId: string, stripes: number): number;

export function backgroundAdmissionBudget(passLimitRaw: string | undefined, stripesRaw: string | undefined): MbtBackgroundAdmissionBudget;

export function admissionRetryDelayMs(retryAfterMs: number, consecutiveRefusals: number, random: number): number;

export function postgresAdminOverviewStateQuery(): string;

export function buildPostgresAdminOverviewQuery(facts: string): string;

export function postgresAdminOverviewUnrolledFactsSql(activityGroupsSql: string): string;

export function postgresAdminOverviewRolledFactsSql(activityGroupsSql: string): string;

export function okfIndexDocument(heading: string, entries: readonly MbtOkfIndexEntry[], root: boolean): string;

export function okfFrontmatterTitle(frontmatter: string | undefined): string | undefined;

export function okfSplitFrontmatter(text: string): MbtOkfFrontmatterSplit;

export function okfConceptDocument(page: MbtOkfPageConcept, fileKeys: readonly string[], fileVals: readonly string[]): string;

export function okfUnlinkPages(body: string, file: string, pageKeys: readonly string[], pageVals: readonly string[]): string;

export function okfResolveBundlePath(fromFile: string, link: string): string | undefined;

export function okfLinkPages(body: string, fileKeys: readonly string[], fileVals: readonly string[]): string;

export function okfPageDescription(body: string): string | undefined;

export function okfFormatActor(kind: string, id: string, trimmedAgentName: string): string;

export function okfAgentNameSlugRaw(normalizedLabel: string): string;

export function okfIsReservedFile(path: string): boolean;

export function inflateAt(input: Uint8Array, start: number): MbtInflateResult;

export function formatOpenApiOperationList(header: string, lines: readonly string[], narrowHint: string, limit: number): string;

export function splitOpenApiSchemaSelector(selector: string | undefined): string[];

export function formatOpenApiOutputText(hasValue: boolean, cleanedJson: string, emptyFallback: string): string;

export function stripOpenApiSecretsJson(valueJson: string, stripReviewDetails: boolean, depth: number): string;

export function validateOpenApiNoSecretsJson(valueJson: string, message: string, depth: number): string | undefined;

export function isOpenApiSecretKey(key: string): boolean;

export function isRecoverableLaunchFailure(detail: string): boolean;

export function formatLiveRunAdmissionMismatch(prefix: string, entries: readonly MbtLiveRunFieldEntry[]): string | undefined;

export function liveRunAdmissionMismatches(entries: readonly MbtLiveRunFieldEntry[]): string[];

export function isLiveRunStatus(status: string): boolean;

export function connectorAppPolicyDbConfig(connectionString: string | undefined, shardIdRaw: string | undefined, receipt: boolean): MbtConnectorAppPolicyDbConfig;

export function buildConnectorIngressUrl(origin: string, providerId: string, spaceId: string, ingressKey: string): string;

export function encodeConnectorSecretBase64Url(bytes: Uint8Array): string;

export function buildChannelOpenObservationPoint(outcomeRaw: string, versionRaw: string | undefined, totalWallMs: number, unaccountedWallMs: number, metrics: MbtChannelOpenPhaseMetrics): MbtAnalyticsPoint;

export function createChannelOpenPhaseMetrics(mode: string): MbtChannelOpenPhaseMetrics;

export function parseHumanChannelLiveDeliveryJson(valueJson: string, updateJson: string, positionValid: boolean, pubEvidenceJson: string): string | undefined;

export function parseAgentChannelLiveDeliveryJson(valueJson: string, updateJson: string, positionValid: boolean, pubEvidenceJson: string): string | undefined;

export function selectLightweightTextTaskOptions(catalog: readonly MbtTextTaskModelOption[], parameters: readonly MbtTextTaskHarnessParam[], parameterModel: string | undefined): MbtLightweightTextTaskSelection;

export function isSubstantiveChannelEdit(previousBody: string, nextBody: string, hasSequence: boolean, sequence: number): boolean;

export function buildApprovalPreviewJson(intent: string | undefined, httpMethod: string, reqPath: string, account: string | undefined, digest: string | undefined, hasBefore: boolean, beforeJson: string, hasBody: boolean, bodyJson: string): string;

export function describeResourceDiffJson(httpMethod: string, hasBefore: boolean, beforeJson: string, hasBody: boolean, bodyJson: string): string;

export function scrubConnectorSecretsJson(valueJson: string, depth: number): string;

export function hasSecretKeyNameJson(valueJson: string, depth: number): boolean;

export function findForbiddenObjectKeyJson(valueJson: string, depth: number): string | undefined;

export function isConnectorSecretKey(key: string): boolean;

export function isForbiddenObjectKey(key: string): boolean;

export function computeSerializeAgentFields(input: MbtSerializeAgentFieldsInput): MbtSerializeAgentFields;

export function computeLiveOverlayFields(input: MbtLiveOverlayInput): MbtLiveOverlayFields;

export function earliestIsoTimestamp(values: readonly string[], fallbackNowIso: string): string;

export function parseAgentInstanceHibernationAttachmentJson(valueJson: string, nowMs: number, normalizedClientPlatform: string | undefined, hasClientPlatform: boolean, normalizedClientReleaseChannel: string | undefined, hasClientReleaseChannel: boolean, isLiveInstanceStatus: boolean, hasPresentation: boolean, sanitizedPresentationJson: string | undefined): string | undefined;

export function sanitizeRunLaunchContextWatermarkJson(valueJson: string): string | undefined;

export function adminUserDeletionBlockerFailure(kind: string, spaceId: string | undefined, name: string | undefined): MbtDeletionBlockerFailure;

export function buildAdminUserDeletionPreview(input: MbtDeletionPolicyInput): MbtDeletionPreview;

export function planDreamApplyMutationJson(kind: string, suggested_title: string, has_suggested_parent: boolean, suggested_parent: string): string;

export function findDreamProposalJson(dream_json: string, proposal_id: string): string;

export function validateDreamRulesPageOpenMbt(access_mode: string, effectively_restricted: boolean): boolean;

export function buildDreamFlowLinkJson(channel_id: string, channel_exists: boolean, active_agent_count: number, baseline_prompt: string, rules_page_id: string, rules_page_title: string, can_manage_rules: boolean): string;

export function normalizeDreamRulesPageIdMbt(raw: string): string;

export function buildDreamProposalResolutionJson(status: string, at: string, by_user_id: string, conversation_id: string, note: string): string;

export function planApplyDreamProposalPrecheckJson(input_json: string): string;

export function mapDreamProposalGuardErrorMbt(guard_verdict: string): DreamGuardError;

export function buildDreamReuseEntryJson(instance_id: string, agent_name: string, harness: string, channel_instance_id: string, mode: string): string;

export function parseDreamAppendHeaderJson(body_json: string, now_iso: string): DreamAppendHeaderParsed;

export function buildRunningDreamReadJson(input_json: string): string;

export function computeDreamScheduleInputsMbt(has_last_completed: boolean, last_completed_started_ms: number, last_completed_tree_hash: string, current_hash: string, latest_state: string, latest_started_ms: number, latest_updated_ms: number, active_agent_count: number, now_ms: number, min_interval_ms: number, stale_running_ms: number, retry_backoff_ms: number): DreamScheduleInputs;

export function planReadSpaceDreamJson(input_json: string): string;

export function buildSpaceDreamInputJson(pages_json: string, entropy_json: string, now_iso: string): string;

export function selectFirstUndeletedChannelIdMbt(candidates: readonly string[], deleted: readonly string[]): string;

export function planRecordAgentAttentionJson(delivery_json: string, live_agent_name: string, live_channel_instance_id: string, live_channel_id: string): string;

export function planChannelAgentPresenceDeliveryJson(has_card: boolean, has_channel: boolean, has_lifecycle: boolean, has_observable: boolean, recipients_json: string): string;

export function extractOfflineInstanceRecordIdsMbt(records_json: string): string[];

export function planWatchGrantFlagsMbt(has_cells: boolean, all_owners_local: boolean, has_direct_send: boolean, skip_local_replay: boolean): boolean[];

export function planHumanCommitDraftClearJson(input_json: string): string;

export function buildClientNetworkSampleEventJson(owner_user_id: string, agent_id: string, agent_name: string, instance_id: string, message_json: string, event_id: string, now_iso: string): string;

export function planAgentPresenceLiveOutputActionMbt(reason: string, status: string, previous_status: string, has_waiting: boolean, has_current_verb: boolean, current_verb: string, has_active_message_id: boolean): string;

export function formatAgentActorNameMbt(agent_name: string, channel_instance_id: string): string;

export function planProductFetchRouteMbt(http_method: string, path: string, upgrade_header: string): ProductFetchRoutePlan;

export function isProductHibernationAttachmentDomainMbt(domain: string): boolean;

export function isRelayRuntimeProductConnectPathMbt(path: string): boolean;

export function planDisconnectPresenceJson(event_id: string, owner_user_id: string, agent_id: string, agent_name: string, channel_id: string, instance_id: string, channel_instance_id: string, now_iso: string): string;

export function normalizeEditedSinceEntriesJson(entries_json: string): string;

export function planFullPresenceRecipientsJson(visible_user_ids: readonly string[], owner_user_id: string, reason: string, has_enhanced_presence: boolean, has_lifecycle: boolean): string;

export function planFastPresenceRecipientsJson(owner_user_id: string, viewers: readonly string[]): string;

export function normalizeAgentChannelHistoryJson(payload_json: string): string;

export function normalizePresentableSenderJson(entry_json: string): string;

export function buildLiveAgentSignalMessageJson(session_json: string, message_json: string, now_iso: string, fallback_event_id: string, has_valid_timestamp: boolean): string;

export function buildAgentDisconnectedObservableJson(event_id: string, owner_user_id: string, agent_id: string, agent_name: string, channel_id: string, instance_id: string, now_iso: string): string;

export function buildAgentLifecycleOfflineFrameJson(agent_id: string, agent_name: string, channel_id: string, instance_id: string, channel_instance_id: string, now_iso: string): string;

export function normalizeControlResultJson(result_json: string): string;

export function dedupeCappedOwnersMbt(owners: readonly string[], max_count: number): string[];

export function resolvePresenceShownStatusMbt(reason: string, reported_status: string, has_machine_check: boolean, machine_is_reachable: boolean): PresenceShownStatus;

export function planAudienceQuotaDecisionMbt(has_registration: boolean, has_held: boolean, reported_at_ms: number, quota_checked_through_ms: number, held_read_at_ms: number, now_ms: number, ttl_ms: number): string;

export function hasCurrentQuotaReadingMbt(quota_state: string): boolean;

export function isSupportedRuntimeSignalTypeMbt(signal_type: string): boolean;

export function planRunLifecyclePostActionMbt(terminal_recorded: boolean, has_channel_id: boolean, has_run_id: boolean, is_replica_type: boolean, message_type: string, stop_purpose: string): string;

export function buildSpawnLaunchUpdateJson(launch_id: string, channel_id: string, owner_user_id: string, ok: boolean, spawned_at: string, now_iso: string, error_message: string, retryable: boolean): string;

export function planPositiveIntOrFallbackMbt(has_value: boolean, value: number, fallback: number): number;

export function buildMachineSessionCommandJson(command_id: string, action: string, session_json: string, command_principal_json: string, has_message: boolean, message_json: string, has_relay_lease: boolean, relay_lease_json: string): string;

export function buildMachineConnectCommandJson(command_id: string, action: string, principal_json: string, command_principal_json: string, message_json: string): string;

export function planPostExecuteAckJson(message_type: string, action: string, request_id: string, run_id: string, channel_id: string, snapshot_complete: boolean, request_notice_message_id: string): string;

export function planSnapshotChannelsJson(result_json: string, active_channels: readonly string[], snapshot_complete: boolean, has_causal: boolean, causal_epoch: number, causal_seq: number, request_id: string, fallback_uuid: string): string;

export function validateTerminalInstanceIdsJson(result_json: string): string;

export function parseSerializedDaemonJson(value_json: string): string;

export function parseActivationReceiptJson(value_json: string, request_id: string): string;

export function extractProbeChangedHarnessesJson(result_json: string, now_iso: string): string;

export function machineLeaseKeyMbt(owner_user_id: string, machine_id: string, host_id: string, request_id: string): string;

export function routeIdentityKeyMbt(owner_user_id: string, machine_id: string, host_id: string): string;

export function redactAuditPayloadJson(message_json: string): string;

export function computeEffectiveClaimCommandTypesMbt(command_types: readonly string[], capabilities: readonly string[]): string[];

export function claimLeaseMsMbt(capabilities: readonly string[]): number;

export function planMachineExecuteRouteMbt(message_type: string, capabilities: readonly string[], probe_request_id: string, message_request_id: string, has_probe_epoch: boolean, probe_epoch: number, session_epoch: number): MachineExecutePlan;

export function buildInferredAppMentionJson(canonical_token: string, provider_id: string, provider_name: string, provider_status: string, action_id: string, action_label: string, shielded_body: string): string;

export function planRequestFailureJson(kind: string, message: string, reference: string): string;

export function matchKnownAppMentionMbt(app_id: string, action_id: string, mentions_json: string): boolean;

export function planPrivateUploadScopeCheckMbt(requested_scope_id: string, expected_space_scope: string): string;

export function planRelayR2PrivateErrorJson(status: number, error_msg: string, reference: string): string;

export function planAuthCorsHeadersJson(allowed_origin: string, request_headers: string, existing_vary: string): string;

export function trimHubOriginMbt(configured: string): string;

export function extractRouteReportIdsJson(params_json: string): string;

export function resolveClientKeyMbt(cf_connecting_ip: string, x_forwarded_for: string): string;

export function parseLeadingAppMentionTokenMbt(body: string): LeadingAppMentionParsed;

export function legacyAppConnectorActionLabelMbt(app_id: string, action_id: string): string;

export function shieldLeadingMentionTokenMbt(token: string): string;

export function buildProductCommandIdMbt(family: string, stable_id: string, idempotency_key: string, request_id: string, fallback_uuid: string): string;

export function isValidRelayChannelIdMbt(value: string): boolean;

export function isValidBlobVisibilityScopeMbt(scope: string): boolean;

export function evaluateAgentRunHttpRouteMbt(http_method: string, path: string, has_attachment_write_perm: boolean): string;

export function isLoopbackHostMbt(hostname: string): boolean;

export function buildSpaceInviteEmailJson(payload_json: string): string;

export function formatCountMbt(has_value: boolean, value: number, noun: string): string;

export function normalizeInviteEmailsJson(raw_json: string): string;

export function mergeVaryHeaderMbt(existing: string, value: string): string;

export function buildHumanRuntimeSessionJson(user_json: string, now_iso: string, device_json: string, platform: string, release_channel: string): string;

export function planHumanDeliverRecordsFilterJson(records_json: string, has_focus: boolean, focused_channel_id: string): string;

export function planDeliverToUserActivitySplitJson(activities_json: string, has_focus: boolean, focused_channel_id: string): string;

export function planHumanLiveBlockDraftErrorMbt(outcome: string): string;

export function extractRecipientUserIdsMbt(raw_json: string): string[];

export function planHumanChannelDeliveryFrameJson(input_json: string, message_json: string, is_valid_update: boolean, recipient_user_id: string): string;

export function planHumanConnectFailureCloseMbt(failure_code: string, auth_invalid_code: string, auth_required_close_code: number, has_session: boolean): ConnectFailureClosePlan;

export function validateHumanChannelIdMbt(raw: string): string;

export function validateFocusChannelMessageJson(msg_json: string): FocusChannelValidation;

export function validateHumanAuthenticationMbt(token: string, connected_type: string, user_id: string, connected_user_id: string, message_request_id: string, connected_request_id: string): boolean;

export function refusedClientFieldsJson(device_json: string): string;

export function parseHumanConnectDeviceJson(device_json: string): string;

export function humanLiveFrameDeliverableMbt(has_focus: boolean, focused_channel_id: string, caps_mask: number, frame_type: string, frame_channel_id: string): boolean;

export function humanSessionAcceptsFrameMbt(caps_mask: number, message_type: string): boolean;

export function humanCompatibilityComponentMbt(client: string): string;

export function isMobileGlobalAttentionEventMbt(event_type: string): boolean;

export function isMobileHumanPlatformMbt(platform: string): boolean;

export function planDeviceStartResponseJson(device_code: string, user_code: string, verification_uri: string, verification_uri_complete: string, expires_in: number, interval: number): string;

export function planAppSignInAnswerJson(has_flow: boolean, flow_json: string, flow_expires_ms: number, now_ms: number, now_iso: string, code_expires_iso: string, has_user: boolean, user_json: string, generated_code: string): string;

export function buildDeviceTokenApprovedJson(issued_session_json: string, hub_url: string, relay_url: string): string;

export function planDeviceTokenStepJson(has_device_code: boolean, rate_limited: boolean, has_session: boolean, expired: boolean, has_declined: boolean, session_json: string, now_iso: string): string;

export function planIntentMachineValidationMbt(has_machine_id: boolean, machine_id: string, terminal_approved: boolean): string;

export function planAppSignInAuthorizeJson(challenge_valid: boolean, state_valid: boolean, challenge: string, state: string, user_json: string, session_label_in: string, extension_label: string, app_label: string, callback_uri: string, flow_id: string, code: string, created_at_iso: string, expires_at_iso: string): string;

export function planWaitingRequestErrorJson(wait_status: number): string;

export function planSetupIntentAttachErrorJson(attach_status: number): string;

export function planDeviceApproveGateResponseJson(stage: string, gate_status: number, has_declined: boolean): string;

export function planPruneDeviceAuthKeysJson(input_json: string): string;

export function planAppSignInStartJson(body_json: string, flow_id: string, created_at_iso: string, expires_at_iso: string): string;

export function planSetupIntentCreateJson(body_json: string, intent_id: string, created_at_iso: string, expires_at_iso: string): string;

export function buildSetupIntentReadJson(intent_json: string, has_active_terminal: boolean, terminal_json: string): string;

export function stripSetupIntentDeviceCodeJson(intent_json: string): string;

export function isValidHexIdMbt(value: string, exact_len: number): boolean;

export function computeDeclinedExpiryMsMbt(session_expires_ms: number, now_ms: number): number;

export function buildDeviceDescribeJson(session_json: string): string;

export function planDeviceStartSessionJson(body_json: string, client_location: string, device_code: string, user_code: string, created_at_iso: string, expires_at_iso: string): string;

export function attemptWindowOfStorageKeyMbt(storage_key: string, default_window_ms: number, max_window_ms: number): number;

export function planAttemptAdmitJson(body_json: string, default_window_ms: number, max_window_ms: number): string;

export function formatUserCodeFromBytesMbt(bytes: readonly number[]): string;

export function normalizeDeviceUserCodeMbt(value: string): string;

export function planDeviceAuthRouteMbt(http_method: string, pathname: string): DeviceAuthRoutePlan;

export function buildCommittedNoticesJson(channel_id: string, op_id: string, committed_json: string): string;

export function resolveFlushLaunchOptionMbt(want_tail_append: boolean, tail_plan_is_commit: boolean, tail_plan_allow_auto_summon: boolean, has_option_launch: boolean, option_launch: boolean): number;

export function buildExternalSyncNoticeJson(channel_id: string, content_revision: number, window_token_json: string, blocks_json: string, author_label: string, had_conflict: boolean): string;

export function buildCoveredCommittedNoticeJson(channel_id: string, op_id: string, content_revision: number, window_token_json: string, blocks_json: string, edited_at: string): string;

export function buildSessionNoticeJson(channel_id: string, window_scope_hash: string, can_edit: boolean, can_append: boolean, content_revision: number, has_older: boolean, window_token_json: string, blocks_json: string, crdt_epoch: string): string;

export function buildFailureNoticeJson(has_op_id: boolean, op_id: string, outcome: string, code: string, message: string): string;

export function planExternalSyncSectionsJson(head_rev: number, incoming_rev: number, current_hash: string, incoming_hash: string, prev_json: string, incoming_json: string): string;

export function canReanchorStaleAppendMbt(mode: string, has_op_id: boolean, stale_window: boolean, expected_rev: number, fresh_rev: number, head_ids: readonly string[], fresh_ids: readonly string[]): boolean;

export function planFlushVerdictMbt(plan_str: string, stale: boolean, client_can_append: boolean, client_can_edit: boolean, all_edits_editable: boolean): FlushVerdictPlan;

export function computeFlushGateInputsMbt(mode: string, has_block_id: boolean, client_can_edit: boolean, target_block_editable: boolean, raw_tail: string, tail_body: string, tail_same_as_current: boolean, has_expected_rev: boolean, expected_rev: number, current_rev: number, tail_since_rev: number, has_op_id: boolean, draft_matches_covered: boolean, edit_base_matches_expected: boolean, covered_block_matches: boolean, has_launch: boolean, has_wait: boolean, has_invocation_selections: boolean): FlushPlanGateInputs;

export function allowsSectionYjsUpdateMbt(block_id: string, tail_block_id: string, can_append: boolean, can_edit: boolean, is_block_editable: boolean): boolean;

export function planSessionConnectActionMbt(has_head: boolean, head_ids: readonly string[], head_rev: number, has_prefetched: boolean, prefetched_ids: readonly string[], prefetched_rev: number): string;

export function buildResolvedAnchorJson(start_chunk_id: string, start_char_offset: number, end_chunk_id: string, end_char_offset: number, doc_start: number, doc_end: number, backwards: boolean, single_chunk: boolean, text: string, window_token_json: string, char_end: number): string;

export function buildCommentMoveResultJson(id: string, has_version: boolean, version: number, chunk_id: string, payload_json: string, point_start_chunk_id: string, point_start_char_offset: number, point_char_end: number, point_end_chunk_id: string, point_end_char_offset: number, start_eq_end: boolean, same_block: boolean, next_quote: string, has_passage: boolean, passage_json: string): string;

export function planWholeBlockConflictMbt(has_block: boolean, block_body: string, quote: string, has_quote: boolean, anchor_doc_start: number, block_start: number, anchor_doc_end: number, block_end: number, focus_block_id: string, block_chunk_id: string): boolean;

export function planWindowTokenAlignVerdictJson(verdict: string, is_empty_token: boolean, valid_subslice: boolean, offset_shift: number, first_chunk_index: number, last_chunk_index: number): string;

export function isEnclosingRewriteEditMbt(start: number, end: number, edit_from: number, del_len: number, ins_len: number): boolean;

export function transformZeroSpanCommentEditMbt(pos: number, undo: boolean, is_detached: boolean, edit_from: number, del_len: number, ins_len: number, expected_matches_quote: boolean): ZeroSpanEditTransform;

export function extractRawCommentAnnotationsJson(chunks_json: string): string;

export function buildDocumentCommentViewJson(id: string, chunk_start: number, start_span_start: number, start_span_end: number, payload_json: string, has_end_chunk: boolean, end_chunk_id: string, end_chunk_start: number, end_clamped_end: number, start_block_id: string): string;

export function formatLocateTextErrorMbt(code: string): string;

export function planChannelDocPatchPrelimJson(has_expected_rev: boolean, expected_rev: number, has_actual_rev: boolean, actual_rev: number, mode: string, total_chars: number, append_text: string): string;

export function planTailAppendFinalJson(appended_body: string, window_total_chars: number, window_has_chunks: boolean, has_prefix: boolean, prefix_json: string): string;

export function planTailAppendValidationJson(edits_json: string, total_chars: number): string;

export function deriveWindowTokenJson(has_token: boolean, content_revision: number, first_chunk_id: string, last_chunk_id: string, total_chars: number): string;

export function planPageShardRestoreJson(input_json: string): string;

export function planPagePgHeadReconcile(has_pg_meta: boolean, principal_id: string, pg_revision: number, base_revision: number, pg_agent_suggest_only: boolean, base_agent_suggest_only: boolean): string;

export function planPageRestoreMigration(has_legacy_markdown: boolean, has_typing: boolean, has_writing: boolean, editors_count: number, live_equals_base: boolean): string;

export function filterPersistedPageAgentsJson(input_json: string): string;

export function planPagePersistChunkingJson(input_json: string): string;

export function planPageSyncReceiveJson(input_json: string): string;

export function classifyPageUpdateLineage(input_json: string): string;

export function pageAgentClientId(key: string): number;

export function pageMarkdownFingerprint(text: string): string;

export function pageCoWriterRunKey(kind: string, id: string, has_run_proof: boolean, run_id: string, execution_key: string, has_conversation_id: boolean, conversation_id: string): string;

export function pagePrincipalKey(kind: string, id: string): string;

export function planPageSubmitEditBloatJson(input_json: string): string;

export function buildPageNoticeJson(input_json: string): string;

export function buildPageScheduleProblemsJson(schedules_json: string): string;

export function planPageReloadJson(input_json: string): string;

export function planPageCommitAttributionJson(input_json: string): string;

export function buildBloatHygieneWarningsJson(input_json: string): string;

export function formatBloatGrowthErrorMessageJson(detail_json: string): string;

export function formatProgramGuardMessageJson(violations_json: string): string;

export function principalSubjectToWriteBudget(kind: string, label: string): boolean;

export function planPageOutputApplyPreJson(input_json: string): string;

export function filterPagePeopleJson(input_json: string): string;

export function shouldDispatchCoWriterSocketReply(acknowledged: boolean, reply_type: string): boolean;

export function planCoWriterSendJson(input_json: string): string;

export function isNativeOutputConnectionJson(input_json: string): boolean;

export function planPageOutputPrecheckJson(input_json: string): string;

export function computePagePresentJson(input_json: string): string;

export function buildAgentAwarenessPayloadJson(input_json: string): string;

export function planCoWriterDisconnectAwarenessJson(input_json: string): string;

export function mergeAgentAwarenessStateJson(input_json: string): string;

export function planDropOutdatedAwarenessJson(input_json: string): string;

export function planRenewAgentsJson(input_json: string): string;

export function nextAgentAwarenessClock(prev_clock: number, now_ms: number): number;

export function isCoWriterUnchangedReconnect(has_seen: boolean, seen_at_ms: number, seen_body_hash: string, now_ms: number, current_markdown: string): boolean;

export function updateSeenCoWritersJson(input_json: string): string;

export function mergeSavedWithRecordedXmlNodeJson(input_json: string): string;

export function planExternalMetadataJson(input_json: string): string;

export function buildChannelBlockNoticeJson(input_json: string): string;

export function shouldHibernateAfterSettle(clients_count: number, has_active_agent_stream: boolean, last_flush_outcome: string, dirty: boolean, unnotified_commit: boolean, after_flush: boolean): boolean;

export function planFlushCommitErrorJson(input_json: string): string;

export function planFlushPolicyJson(input_json: string): string;

export function planAgentStreamRollbackJson(input_json: string): string;

export function planAgentStreamClosePreJson(input_json: string): string;

export function buildStreamingStateFrameJson(input_json: string): string;

export function planAgentStreamDeltaJson(input_json: string): string;

export function planAgentStreamOpenJson(input_json: string): string;

export function evaluateAgentStreamGuardJson(input_json: string): string;

export function isAgentStreamExpired(now_ms: number, last_activity_at: number): boolean;

export function combineAgentStreamBody(mode: string, base_body: string, streamed_text: string): string;

export function isPermanentFlushError(is_fail_closed_conflict: boolean, has_retryable: boolean, retryable: boolean, has_status: boolean, status: number): boolean;

export function blockStreamKeyframeDue(since_keyframe_ms: number, revs_since_keyframe: number): boolean;

export function shouldDeleteLegacyFallbackAnchor(excised_by_identity: boolean, has_created_range: boolean, has_pre_existing_on_start: boolean, start_item_differs_from_anchor: boolean, has_live_text: boolean, live_text: string, anchor_text: string): boolean;

export function planDeleteYjsRangeJson(input_json: string): string;

export function readYjsRangeTextJson(input_json: string): string;

export function clearSettledRecoveryOpIdsJson(input_json: string): string;

export function collectLiveRecoveryOpIdsJson(input_json: string): string;

export function classifyYjsRecoveryOpsJson(input_json: string): string;

export function planRestoreTextFormatsJson(input_json: string): string;

export function planRestoreTextInsertionsJson(input_json: string): string;

export function planRestoreElementAttrsJson(input_json: string): string;

export function planRestoreDroppedChildrenJson(input_json: string): string;

export function planExciseYjsItemsJson(input_json: string): string;

export function buildRevokedRestoreContextJson(input_json: string): string;

export function filterRevokedDeletedRangesJson(input_json: string): string;

export function partitionIntegratedCandidatesJson(input_json: string): string;

export function buildPreSyncTextRangesJson(input_json: string): string;

export function buildPreSyncXmlNodeJson(input_json: string): string;

export function resolveIncomingRevokedAnchorMatchesJson(input_json: string): string;

export function hydratePersistedRecoveryStateJson(input_json: string): string;

export function decodeRecoveryAnchorCandidatesJson(input_json: string): string;

export function planSyncFrameFlagsJson(input_json: string): string;

export function planPostSyncWriteTransitionJson(input_json: string): string;

export function planOooQueueAdmissionJson(input_json: string): string;

export function extractUnlockablePendingIndicesJson(input_json: string): string;
