// Generated from packages/hub/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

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

export function sanitizeAgentHostTraceHistory(input: MbtTraceSanitizeInput): MbtTraceSanitizeResult;

export function parseAgentHostTraceLegacyCursor(value: string): MbtParsedLegacyTraceCursor | undefined;

export function agentHostTraceBudgetCanJoin(requestExists: boolean, keyWaiters: number, totalWaiters: number): boolean;

export function agentHostTraceBudgetCanStart(requestExists: boolean, totalRequests: number, instanceRequests: number, totalWaiters: number): boolean;

export function agentHostTraceWaitMs(hasSince: boolean, hasBefore: boolean, hasWaitMs: boolean, waitMs: number): number;

export function remapAttachmentSlotRefs(body: string, oldSlots: readonly number[], newSlots: readonly number[], start: number, end: number): string;

export function canonicalizeAttachmentRefsByList(body: string, attachmentIds: readonly string[]): string;

export function reconcileUnresolvedAttachmentRefs(baseBody: string, localBody: string, incomingBody: string): string;

export function hasNewUnresolvedAttachmentRef(committedBody: string, liveBody: string): boolean;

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

export function finalizeWorkflowRunGroupTransition(draftFactJson: string, groupState: string, shouldAlertFailure: boolean, failureKey: string): string;

export function prepareWorkflowRunGroupTransition(priorJson: string | undefined, updateJson: string): MbtWorkflowGroupPrep;

export function finalizePrStatusTransition(draftFactJson: string, nextState: string, hasPendingReviewsUpdate: boolean, effectivePendingCount: number, nextReviewState: string | undefined, shouldAlertFailure: boolean, alertSha: string): string;

export function preparePrStatusTransition(priorJson: string | undefined, updateJson: string): MbtPrTransitionPrep;

export function workflowRunConclusionStatus(conclusion: string): string;

export function githubSubscriptionBlockMessageId(stored: readonly string[]): string | undefined;

export function githubSubscriptionBlockToken(messageId: string | undefined): string | undefined;

export function commitGroupShaForWorkflowRun(headSha: string | undefined, headBranch: string | undefined, defaultBranch: string | undefined, displayTitle: string | undefined, event: string | undefined, hasPullRequests: boolean): string | undefined;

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

export function buildEncodedHumanPresenceIndex(sessions: readonly MbtLiveHumanSession[]): MbtHumanMemberPresence[];

export function buildHumanMemberPresenceForChannel(visibleHumanMemberIds: readonly string[], sessions: readonly MbtLiveHumanSession[], channelId: string): MbtHumanMemberPresence[];

export function filterOnlineHumanUserIds(memberIds: readonly string[], onlineUserIds: readonly string[]): string[];

export function visibleHumanUserIds(visibleHumanMemberIds: readonly string[]): string[];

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

export function buildAgentLaunchStagePoint(stage: string, outcome: string, durationMs: number, shardId: string | undefined, errorCode: string | undefined, version: string, evidenceCodes: readonly string[]): MbtPostgresObservabilityPoint | undefined;

export function buildPostgresReadinessPoint(shardId: string, outcome: string, durationMs: number, errorCode: string | undefined, version: string, evidenceCodes: readonly string[]): MbtPostgresObservabilityPoint;

export function buildPostgresSessionPoint(input: MbtPostgresSessionPointInput): MbtPostgresObservabilityPoint | undefined;

export function buildPostgresQueryPoint(input: MbtPostgresQueryPointInput): MbtPostgresObservabilityPoint | undefined;

export function postgresSampleRate(raw: string | undefined, fallback: number): number;

export function compileXArticleMarkdown(input: MbtCompileXArticleInput): MbtCompileXArticleResult;
