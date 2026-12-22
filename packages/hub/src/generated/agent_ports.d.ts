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

export function buildBlockStreamResultJson(input: MbtBlockStreamResultInput): string;

export function blockStreamTakeAllForInstance(reg: BlockStreamRegistry, instance_id: string): MbtTrackedStreamRef[];

export function blockStreamFinishClose(reg: BlockStreamRegistry, instance_id: string, block_id: string, ok: boolean, code: string, has_state_frame: boolean, state_frame_live_rev: number): MbtBlockStreamCloseFinish;

export function blockStreamUntrack(reg: BlockStreamRegistry, instance_id: string, block_id: string): boolean;

export function blockStreamPrepareCloseRecovery(reg: BlockStreamRegistry, instance_id: string, block_id: string, channel_id: string, res_ok: boolean, res_code: string, has_final_body: boolean, final_body: string, max_body_bytes: number): MbtBlockStreamCloseRecovery;

export function blockStreamCheckCloseGuards(has_final_body: boolean, has_raw_say_marker: boolean, launch_is_true: boolean, summon_mention_count: number): MbtBlockStreamCloseGuard;

export function blockStreamCommitDeltaReopen(reg: BlockStreamRegistry, instance_id: string, block_id: string, next_text: string, seq: number, has_live_rev: boolean, live_rev: number, min_live_rev: number): void;

export function blockStreamHandleDeltaResult(reg: BlockStreamRegistry, input: MbtBlockStreamDeltaInput): MbtBlockStreamDeltaEffect;

export function blockStreamCommitOpen(reg: BlockStreamRegistry, input: MbtBlockStreamOpenCommitInput): void;

export function blockStreamHasActive(reg: BlockStreamRegistry, instance_id: string): boolean;

export function blockStreamRecordLiveRev(reg: BlockStreamRegistry, block_id: string, live_rev: number): void;

export function blockStreamRegistryCreate(): BlockStreamRegistry;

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

export function classifyTransportOfflineError(is_circuit_open: boolean, is_control_error: boolean, error_code: string, error_retryable: boolean, attempt: number): string;

export function shouldClearActiveStallNotice(prev_status: string, next_status: string, prev_issue_kind: string): boolean;

export function shouldObserveQuotaFromUsageJson(has_usage: boolean, usage_json: string): boolean;

export function postgresPortStateCommitPresentationDigest(state: PostgresPortState, instance_id: string, digest: string, recorded: boolean): void;

export function postgresPortStatePlanPresentationPersist(state: PostgresPortState, input: MbtPresentationPersistInput): MbtPresentationPersistPlan;

export function postgresPortStateSetStallNotice(state: PostgresPortState, instance_id: string, notice_json: string): void;

export function postgresPortStateGetStallNotice(state: PostgresPortState, instance_id: string): string;

export function postgresPortStateForgetInstance(state: PostgresPortState, instance_id: string, clear_stall_notice: boolean): void;

export function postgresPortStateClearResting(state: PostgresPortState, run_id: string, instance_id: string): void;

export function postgresPortStateCheckResting(state: PostgresPortState, run_id: string, instance_id: string, resting: boolean, has_updated_at: boolean, updated_at: number): boolean;

export function postgresPortStateCreate(): PostgresPortState;

export function buildUnregisterTransitionJson(command_id: string, actor_user_id: string, at: string, space_id: string, channel_id: string, instance_id: string, expected_version: number, terminal: boolean): string;

export function buildWithdrawQuestionCommandJson(channel_id: string, card_message_id: string, instance_id: string, interrupted: boolean): string;

export function buildParameterControlResultEntryJson(channel_id: string, space_id: string, source_message_id: string, instance_id: string, notice_text: string): string;

export function buildHistoryObservableEventJson(event_id: string, owner_user_id: string, agent_id: string, agent_name: string, channel_id: string, metadata_json: string, timestamp: string): string;

export function buildAuthRunBindingJson(run_json: string, metadata_json: string, instance_status: string, has_connection_version: boolean, connection_version: number, has_refresh_seq: boolean, refresh_seq: number, refresh_conn_version: number, repo_ref: string, initial_join_since: string, initial_join_watermark_json: string): string;

export function validateLiveRunStatus(status: string): boolean;

export function validateLiveInstanceStatus(status: string): boolean;

export function buildActivityAppendPayloadsJson(message_id: string, channel_id: string, activity_line: string, message_kind: string, provenance: string, activity_json: string, effective_after: string, explicit_under: string): string;

export function buildStallRecoveryCommandJson(state: PostgresPortState, instance_id: string, owner_user_id: string, command_id_prefix: string, recovered_at: string): string;

export function postgresPortStateTakeStallNotice(state: PostgresPortState, instance_id: string): string;

export function buildStallNoticePayloadsJson(channel_id: string, instance_id: string, owner_user_id: string, notice_id: string, update_notice_id: string, update_command_id: string, append_command_id: string, address: string, body: string, since_millis: number, last_since_millis: number, minutes: number, stalled_turns: number, reply_to_message_id: string, sender_snapshot_json: string): string;

export function buildAppendAsRunCommandJson(command_id: string, message_id: string, channel_id: string, body: string, message_kind: string, after_message_id: string, under_message_id: string, agent_id: string, run_id: string, execution_key: string, instance_id: string, sender_snapshot_json: string, residual_json: string, waits_on_user_ids: readonly string[]): string;

export function buildBlockStreamClosePayloadJson(session_json: string, parsed_json: string, presentation_snapshot_json: string, app_metadata_json: string, create_command_id: string, edit_command_id: string): string;

export function buildBlockStreamReopenRequestJson(owner_id: string, channel_id: string, block_id: string, author_label: string, mode: string, initial_text: string, has_initial_seq: boolean, initial_seq: number, has_base_body: boolean, base_body: string, has_expected_ver: boolean, expected_ver: number, placement_json: string, from_json: string, has_since: boolean, since: number, min_live_rev: number, principal_json: string): string;

export function buildBlockStreamOpenPlanJson(reg: BlockStreamRegistry, session_json: string, parsed_json: string, now_ms: number): string;

export function buildAgentStreamSenderJson(agent_id: string, agent_name: string, owner_user_id: string, instance_id: string, channel_instance_id: string, git_branch: string, model: string, effort: string): string;

export function blockStreamPrepareOpen(reg: BlockStreamRegistry, instance_id: string, block_id: string, mode: string, now_ms: number): MbtBlockStreamOpenPrep;

export function agentStreamAuthorLabel(agent_name: string, channel_instance_id: string): string;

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

export function parseInlineJoinChannelJson(input: MbtInlineJoinParseInput): MbtInlineJoinParseResult;

export function normalizeMessageSenderJson(raw_json: string): string | undefined;

export function planChannelMessageFanout(input: MbtFanoutPlanInput): MbtFanoutRecipientPlan[];

export function planDocumentWindowRecipients(input: MbtDocWindowRecipientsInput): string[];

export function deliveryWasAuthoredBy(from_kind: string, from_instance_id: string, from_agent_id: string, from_identity_id: string, session_instance_id: string, session_agent_id: string): boolean;

export function validateSamePrincipal(expected: MbtPrincipalFields, actual: MbtPrincipalFields): MbtBindingValidationResult;

export function deduplicateCatchupOutputJson(tracker: EditWakeTracker, output_json: string): string;

export function validateRunBindingJson(message_json: string, auth_json: string): MbtBindingValidationResult;

export function validateRunBinding(input: MbtRunBindingCheckInput): MbtBindingValidationResult;

export function agentInstanceMentionTarget(agent_name: string, channel_instance_id: string): string;

export function sameTraceHostSession(left_instance_id: string, left_machine_id: string, right_instance_id: string, right_machine_id: string): boolean;

export function hasNewerConnection(live_runs: readonly MbtLiveRunVersion[], target_instance_id: string, has_conn_ver: boolean, conn_ver: number): boolean;

export function agentInstanceHasLiveReplacement(live_instance_ids: readonly string[], target_instance_id: string): boolean;

export function shouldIgnoreDispatchFrame(msg_type: string, event_type: string): boolean;

export function classifyInboundFrameLane(frame_type: string): string;

export function planCatchupEditDedup(tracker: EditWakeTracker, frames: readonly MbtCatchupFrameMeta[]): MbtCatchupDedupDecision;

export function editWakeTrackerAccept(tracker: EditWakeTracker, has_edited_at: boolean, has_wake_version: boolean, wake_version: number, has_msg_version: boolean, msg_version: number, channel_id: string, message_id: string): boolean;

export function editWakeTrackerCreate(): EditWakeTracker;
