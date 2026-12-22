// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface AssignConditionResultMbt {
  readonly ok: boolean;
  readonly field: string;
  readonly error: string;
  readonly tagsJson: string;
}

export interface ClientDefectReportMbt {
  readonly action: string;
  readonly name: string;
  readonly code?: string | undefined;
  readonly stack: string;
}

export interface GitHubRepoRefMbt {
  readonly owner: string;
  readonly repo: string;
}

export interface HubTransportRouteEntry {
  readonly httpMethod: string;
  readonly transport: string;
  readonly path: string;
}

export interface ParsedHandoffInstanceMentionMbt {
  readonly target: string;
  readonly sourceAgentName: string;
  readonly channelInstanceId: number;
  readonly successorName: string;
}

export interface TagValidationResultMbt {
  readonly ok: boolean;
  readonly error: string;
  readonly normalizedJson: string;
}

export interface CborDecodeResult {
  readonly ok: boolean;
  readonly errorCode?: string | undefined;
  readonly errorMessage?: string | undefined;
  readonly node?: CborNode | undefined;
}

export interface CborDigestResult {
  readonly ok: boolean;
  readonly errorCode?: string | undefined;
  readonly errorMessage?: string | undefined;
  readonly digest?: string | undefined;
}

export interface CborEncodeResult {
  readonly ok: boolean;
  readonly errorCode?: string | undefined;
  readonly errorMessage?: string | undefined;
  readonly bytes?: Uint8Array | undefined;
}

export interface CborNode {
  readonly kind: number;
  readonly boolVal: boolean;
  readonly numVal: number;
  readonly strVal: string;
  readonly bytesVal: Uint8Array;
  readonly intVal: number;
  readonly numVal2: number;
  readonly numVal3: number;
  readonly keys: string[];
  readonly fieldIds: number[];
  readonly states: number[];
  readonly children: CborNode[];
}

export interface FieldPresenceValidateResult {
  readonly ok: boolean;
  readonly errorMessage?: string | undefined;
  readonly fieldIds: number[];
  readonly states: number[];
}

export interface LogicalRecordValidateResult {
  readonly ok: boolean;
  readonly errorMessage?: string | undefined;
  readonly order: number[];
}

export interface MultipartSha256PartInput {
  readonly etag: string;
  readonly inState: string;
  readonly outState: string;
}

export interface ParseAttachmentAuthorityResult {
  readonly ok: boolean;
  readonly errorCode?: string | undefined;
  readonly errorMessage?: string | undefined;
  readonly authority?: RawAttachmentAuthority | undefined;
}

export interface RawAgentBlockStreamAbort {
  readonly requestId?: string | undefined;
  readonly channelId: string;
  readonly blockId: string;
  readonly reason?: string | undefined;
}

export interface RawAgentBlockStreamClose {
  readonly requestId: string;
  readonly channelId: string;
  readonly blockId: string;
  readonly finalBody?: string | undefined;
  readonly finalReplyExecutionId?: string | undefined;
  readonly hasLaunch: boolean;
  readonly launch: boolean;
  readonly hasWait: boolean;
  readonly wait: boolean;
  readonly hasReadThroughSequence: boolean;
  readonly readThroughSequence: number;
  readonly hasMetadata: boolean;
}

export interface RawAgentBlockStreamDelta {
  readonly channelId: string;
  readonly blockId: string;
  readonly seq: number;
  readonly append: string;
}

export interface RawAgentBlockStreamOpen {
  readonly requestId?: string | undefined;
  readonly channelId: string;
  readonly blockId: string;
  readonly mode: string;
  readonly placement?: RawBlockStreamPlacement | undefined;
  readonly initialText?: string | undefined;
  readonly baseBody?: string | undefined;
  readonly hasExpectedEntityVersion: boolean;
  readonly expectedEntityVersion: number;
}

export interface RawAttachmentAuthority {
  readonly attachment: RawAttachmentDescriptor;
  readonly object: RawProjectionObjectRef;
}

export interface RawAttachmentDescriptor {
  readonly id: string;
  readonly name: string;
  readonly mimeType: string;
  readonly size: number;
  readonly version: number;
  readonly hasDurationMs: boolean;
  readonly durationMs: number;
  readonly hasWidth: boolean;
  readonly width: number;
  readonly hasHeight: boolean;
  readonly height: number;
  readonly transcodingStatus?: string | undefined;
}

export interface RawAttachmentUploadPaths {
  readonly single: string;
  readonly multipart: string;
  readonly partPrefix: string;
  readonly scopeSuffix: string;
  readonly complete: string;
}

export interface RawBlockPlacementChildDiff {
  readonly blockId: string;
  readonly position: string;
  readonly hasEntityVersion: boolean;
  readonly entityVersion: number;
}

export interface RawBlockStreamPlacement {
  readonly afterMessageId?: string | undefined;
  readonly underMessageId?: string | undefined;
  readonly replyToMessageId?: string | undefined;
}

export interface RawBlockStreamPlacementResult {
  readonly status: number;
  readonly placement?: RawBlockStreamPlacement | undefined;
}

export interface RawHumanChannelBlockState {
  readonly channelId: string;
  readonly blockId: string;
  readonly entityVersion: number;
  readonly liveRev: number;
  readonly status: string;
  readonly body?: string | undefined;
  readonly hasBaseLiveRev: boolean;
  readonly baseLiveRev: number;
  readonly append?: string | undefined;
  readonly hasFrom: boolean;
  readonly placement?: RawBlockStreamPlacement | undefined;
  readonly hasSince: boolean;
  readonly since: number;
}

export interface RawProjectionObjectRef {
  readonly objectKey: string;
  readonly contentHash: string;
  readonly encodedBytes: number;
  readonly checksum: string;
}

export interface RawUnifiedBlockDiffFrame {
  readonly frameType: string;
  readonly containerId: string;
  readonly containerKind: string;
  readonly blockId: string;
  readonly updatedAt: string;
  readonly collapsed: boolean;
  readonly summary?: string | undefined;
  readonly hasEntityVersion: boolean;
  readonly entityVersion: number;
  readonly homeContainerId?: string | undefined;
  readonly action?: string | undefined;
  readonly position?: string | undefined;
  readonly hasParentBlockId: boolean;
  readonly parentBlockId?: string | undefined;
  readonly role?: string | undefined;
  readonly hasLocalSequence: boolean;
  readonly localSequence: number;
  readonly movedChildren?: readonly RawBlockPlacementChildDiff[] | undefined;
  readonly homeContainerKind?: string | undefined;
  readonly contentHash?: string | undefined;
  readonly body?: string | undefined;
  readonly tombstone?: string | undefined;
  readonly baseRevision: number;
  readonly hasConflict: boolean;
  readonly conflictCount: number;
}

export interface Sha256State {
  readonly words: unknown[];
  readonly block: number[];
  readonly schedule: unknown[];
  pending: number;
  processed: number;
}

export interface ExtractedOutlineHeading {
  readonly level: number;
  readonly title: string;
  readonly docOffset: number;
  readonly docEnd: number;
}

export interface ScannedHeadingStep {
  readonly matched: boolean;
  readonly level: number;
  readonly title: string;
  readonly lineLength: number;
  readonly nextFenceChar?: string | undefined;
  readonly nextFenceLen: number;
}

export interface MbtAgentInboxWakeSpec {
  readonly wakeKind: string;
  readonly targetInstanceId?: string | undefined;
  readonly sourceBlockId?: string | undefined;
}

export interface MbtBilingualEntry {
  readonly code: string;
  readonly en: string;
  readonly zh: string;
}

export interface MbtBirthplaceDelta {
  readonly identityChanged: boolean;
  readonly configChanged: boolean;
  readonly modelChanged: boolean;
  readonly modelCleared: boolean;
  readonly effortChanged: boolean;
  readonly effortCleared: boolean;
  readonly goalChanged: boolean;
  readonly goalCleared: boolean;
}

export interface MbtBlockCommandDiffCore {
  readonly pending: MbtWrittenCommand[];
  readonly deleted: MbtWrittenCommand[];
  readonly hasPending: boolean;
  readonly hasDeleted: boolean;
  readonly projectedRaw: string;
  readonly needsTrimEnd: boolean;
  readonly needsIncompleteCheck: boolean;
}

export interface MbtBlockFlushDecision {
  readonly action: string;
  readonly useCurrentBody: boolean;
  readonly holdsCommands: boolean;
  readonly allowAutoSummon: boolean;
}

export interface MbtCollabFact {
  readonly agent: string;
  readonly hasOrdinal: boolean;
  readonly ordinal: number;
  readonly instanceId?: string | undefined;
  readonly machine?: string | undefined;
  readonly model?: string | undefined;
  readonly effort?: string | undefined;
  readonly repo?: string | undefined;
  readonly pwd?: string | undefined;
  readonly goal?: string | undefined;
  readonly parameters: MbtCollabParamEntry[];
  readonly hasSourceLine: boolean;
  readonly sourceLine: number;
}

export interface MbtCollabFenceSpan {
  readonly startLine: number;
  readonly endLine: number;
}

export interface MbtCollabParamEntry {
  readonly key: string;
  readonly value: string;
}

export interface MbtCollabParseError {
  readonly line: number;
  readonly text: string;
  readonly message: string;
}

export interface MbtCollabParseResult {
  readonly facts: MbtCollabFact[];
  readonly errors: MbtCollabParseError[];
}

export interface MbtCollabSelfParseResult {
  readonly isSelf: boolean;
  readonly machine?: string | undefined;
  readonly model?: string | undefined;
  readonly effort?: string | undefined;
  readonly repo?: string | undefined;
  readonly pwd?: string | undefined;
  readonly goal?: string | undefined;
  readonly errors: MbtCollabParseError[];
}

export interface MbtCollabSlotDelta {
  readonly identityChanged: boolean;
  readonly configChanged: boolean;
  readonly modelChanged: boolean;
  readonly modelCleared: boolean;
  readonly effortChanged: boolean;
  readonly effortCleared: boolean;
  readonly goalChanged: boolean;
}

export interface MbtDefaultCatalogIndices {
  readonly explicitDefaultIndex: number;
  readonly paramModelIndex: number;
}

export interface MbtHarnessLabelEntry {
  readonly key: string;
  readonly label: string;
}

export interface MbtJsonValidationResult {
  readonly ok: boolean;
  readonly errorMessage: string;
  readonly valueJson: string;
}

export interface MbtLocaleEntry {
  readonly code: string;
  readonly text: string;
}

export interface MbtMergeWindowEntry {
  readonly usedPercent: number;
  readonly refused: boolean;
  readonly preserve: boolean;
}

export interface MbtMergeWindowResult {
  readonly usedPercent: number;
  readonly refused: boolean;
}

export interface MbtNormalizeActivityResult {
  readonly ok: boolean;
  readonly errorReason: string;
  readonly diffStepLens: number[];
  readonly valueJson: string;
}

export interface MbtProbeParseResult {
  readonly ok: boolean;
  readonly isValidationError: boolean;
  readonly errorReason: string;
  readonly errorMessage: string;
  readonly hasFutureObservedMs: boolean;
  readonly futureObservedMs: number;
  readonly valueJson: string;
}

export interface MbtProblemRowEntry {
  readonly code: string;
  readonly en: MbtProblemWords;
  readonly zh: MbtProblemWords;
}

export interface MbtProblemWords {
  readonly title: string;
  readonly explanation: string;
  readonly steps: string[];
}

export interface MbtProviderUsageExtract {
  readonly ok: boolean;
  readonly hasRawObserved: boolean;
  readonly rawObservedMs: number;
  readonly hasScopedObserved: boolean;
  readonly rawScopedObservedMs: number;
  readonly hasAllowed: boolean;
  readonly allowed: boolean;
  readonly hasQuotaUsagesNonEmpty: boolean;
  readonly accountWindows: MbtRawQuotaWindow[];
  readonly scopedWindows: MbtRawQuotaWindow[];
  readonly allNamedScopedWindows: MbtRawQuotaWindow[];
  readonly holds: MbtQuotaWindowReading[];
}

export interface MbtQuotaExpirySummary {
  readonly hasAccount: boolean;
  readonly accountMinBp: number;
  readonly hasScoped: boolean;
  readonly scopedMinBp: number;
  readonly hasHold: boolean;
  readonly expires: number;
}

export interface MbtQuotaWindowReading {
  readonly remaining: number;
  readonly expires: number;
}

export interface MbtRawQuotaWindow {
  readonly percent: number;
  readonly hasResetMs: boolean;
  readonly resetMs: number;
}

export interface MbtRefusalAttributionSummary {
  readonly wantedUnresolved: boolean;
  readonly candidateCount: number;
  readonly usedUpCount: number;
  readonly hasAccountUsedUp: boolean;
  readonly distinctUsedUpScopes: number;
  readonly soleCandidateIsAccount: boolean;
  readonly soleCandidateIndex: number;
  readonly soleCandidateScope: string;
  readonly firstUsedUpIsAccount: boolean;
  readonly firstUsedUpIndex: number;
  readonly firstUsedUpScope: string;
  readonly accountUsedUpIndex: number;
}

export interface MbtRefusalCandidateInput {
  readonly isAccount: boolean;
  readonly index: number;
  readonly scope: string;
  readonly usedPercent: number;
  readonly resetMatches: boolean;
}

export interface MbtRoutingDecisionCopy {
  readonly verdict: string;
  readonly rule: string;
}

export interface MbtRoutingEffortOption {
  readonly value: string;
  readonly description: string;
}

export interface MbtRoutingModelOption {
  readonly model: string;
  readonly description: string;
  readonly efforts: MbtRoutingEffortOption[];
  readonly defaultEffort?: string | undefined;
  readonly names?: readonly string[] | undefined;
  readonly isDefault: boolean;
  readonly quotaScopes?: readonly string[] | undefined;
}

export interface MbtSpanOffset {
  readonly start: number;
  readonly end: number;
}

export interface MbtStoredFailureReason {
  readonly code: string;
  readonly detail?: string | undefined;
  readonly hasColonDetail: boolean;
  readonly allTokenChars: boolean;
  readonly hasSeparator: boolean;
  readonly isUpperCode: boolean;
  readonly isLowerWord: boolean;
}

export interface MbtUnboundSpanCandidate {
  readonly harness?: string | undefined;
  readonly tagHarness?: string | undefined;
  readonly isAuto: boolean;
  readonly isCondition: boolean;
}

export interface MbtWrittenCommand {
  readonly kind: string;
  readonly start: number;
  readonly end: number;
  readonly key: string;
}

export interface MbtCompletionArgument {
  readonly id: string;
  readonly label: string;
  readonly source: string;
  readonly trailingDelimiter?: string | undefined;
  readonly next?: MbtCompletionLeafArgument | undefined;
}

export interface MbtCompletionLeafArgument {
  readonly id: string;
  readonly label: string;
  readonly source: string;
  readonly trailingDelimiter?: string | undefined;
}

export interface MbtConnectorAction {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly requiredCapabilities?: readonly string[] | undefined;
  readonly effect?: string | undefined;
  readonly resultPreview?: string | undefined;
  readonly usage?: string | undefined;
  readonly completion?: MbtConnectorActionCompletion | undefined;
}

export interface MbtConnectorActionCompletion {
  readonly trailingDelimiter?: string | undefined;
  readonly arguments?: MbtCompletionArgument | undefined;
}

export interface MbtConnectorAuth {
  readonly authType: string;
  readonly scopes: string[];
  readonly secretRefs: string[];
  readonly capabilities?: readonly MbtConnectorAuthCapability[] | undefined;
}

export interface MbtConnectorAuthCapability {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly scopes: string[];
}

export interface MbtConnectorCredential {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly generated: boolean;
  readonly managed: boolean;
  readonly required: boolean;
  readonly signIn?: string | undefined;
  readonly plain: boolean;
  readonly verify?: string | undefined;
}

export interface MbtConnectorEventFeature {
  readonly id: string;
  readonly label: string;
  readonly description: string;
}

export interface MbtConnectorEventSource {
  readonly label: string;
  readonly description: string;
  readonly pattern: string;
  readonly placeholder: string;
}

export interface MbtConnectorEvents {
  readonly ingressDisabled: boolean;
  readonly singleSource?: string | undefined;
  readonly source: MbtConnectorEventSource;
  readonly features: MbtConnectorEventFeature[];
  readonly defaultFeatures: string[];
}

export interface MbtConnectorManifest {
  readonly id: string;
  readonly builtIn: boolean;
  readonly name: string;
  readonly kind: string;
  readonly status: string;
  readonly description: string;
  readonly defaultPermission?: string | undefined;
  readonly resultRetentionDays?: number | undefined;
  readonly resultPreview?: string | undefined;
  readonly auth: MbtConnectorAuth;
  readonly connectionMetadata?: readonly MbtConnectorMetadataField[] | undefined;
  readonly oauth?: MbtConnectorOAuth | undefined;
  readonly credentials?: readonly MbtConnectorCredential[] | undefined;
  readonly events?: MbtConnectorEvents | undefined;
  readonly actions: MbtConnectorAction[];
}

export interface MbtConnectorMetadataField {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly required: boolean;
  readonly placeholder?: string | undefined;
  readonly pattern?: string | undefined;
  readonly valueType?: string | undefined;
  readonly maxItems?: number | undefined;
  readonly itemMaxLength?: number | undefined;
}

export interface MbtConnectorOAuth {
  readonly authorizeUrl: string;
  readonly tokenUrl: string;
  readonly scopes: string[];
  readonly scopeSeparator?: string | undefined;
  readonly tokenRequest?: string | undefined;
  readonly clientAuth?: string | undefined;
  readonly pkce?: string | undefined;
  readonly stateLimit?: number | undefined;
  readonly tokenField: string;
  readonly extraAuthorizeParams?: readonly MbtStringPair[] | undefined;
  readonly flow?: string | undefined;
}

export interface MbtConnectorReceiptEntry {
  readonly subject: string;
  readonly status?: string | undefined;
  readonly detail: string;
  readonly isPrivate: boolean;
}

export interface MbtGitHubPullRequestFactCheck {
  readonly name: string;
  readonly url?: string | undefined;
}

export interface MbtGitHubPullRequestLatestCi {
  readonly sha: string;
  readonly state: string;
  readonly failed?: readonly MbtGitHubPullRequestFactCheck[] | undefined;
  readonly more: number;
}

export interface MbtGitHubPullRequestPendingReview {
  readonly actor: string;
  readonly summary: string;
  readonly path?: string | undefined;
  readonly line: number;
  readonly url?: string | undefined;
}

export interface MbtGitHubPullRequestStatusFact {
  readonly repository: string;
  readonly number: number;
  readonly url: string;
  readonly state: string;
  readonly title?: string | undefined;
  readonly reviewState?: string | undefined;
  readonly latestCi?: MbtGitHubPullRequestLatestCi | undefined;
  readonly releaseLabel?: string | undefined;
  readonly actor?: string | undefined;
  readonly pendingReviews?: readonly MbtGitHubPullRequestPendingReview[] | undefined;
}

export interface MbtStringPair {
  readonly key: string;
  readonly value: string;
}

export interface MbtAppStoreCardInput {
  readonly kind: string;
  readonly app?: string | undefined;
  readonly previous?: string | undefined;
  readonly next?: string | undefined;
  readonly url?: string | undefined;
  readonly feedbackKind?: string | undefined;
  readonly feedbackId?: string | undefined;
  readonly build?: string | undefined;
  readonly device?: string | undefined;
  readonly os?: string | undefined;
  readonly comment?: string | undefined;
  readonly screenshotCount?: number | undefined;
  readonly productKind?: string | undefined;
  readonly productId?: string | undefined;
}

export interface MbtBlockFold {
  readonly defaultCollapsed: boolean;
  readonly kind: string;
  readonly summary: string;
  readonly updatedAt?: string | undefined;
}

export interface MbtEventCard {
  readonly tone: string;
  readonly provider?: string | undefined;
  readonly title: MbtEventCardWords;
  readonly value?: string | undefined;
  readonly note?: MbtEventCardWords | undefined;
  readonly excerpt?: string | undefined;
  readonly meta: MbtEventCardWords[];
  readonly link?: MbtEventCardLink | undefined;
}

export interface MbtEventCardLink {
  readonly url: string;
  readonly label: MbtEventCardWords;
}

export interface MbtEventCardWords {
  readonly en: string;
  readonly zh: string;
}

export interface MbtFactIdentity {
  readonly factKey: string;
  readonly factRank?: number | undefined;
}

export interface MbtModelLabelEntry {
  readonly id: string;
  readonly displayName?: string | undefined;
}

export interface MbtSpaceFlowFeedFact {
  readonly version: number;
  readonly spaceId: string;
  readonly scope: string;
  readonly updatedAt: string;
  readonly lastWokeAt?: string | undefined;
  readonly pendingWakeSince?: string | undefined;
  readonly latest?: MbtSpaceFlowFeedItem | undefined;
  readonly items: MbtSpaceFlowFeedItem[];
}

export interface MbtSpaceFlowFeedItem {
  readonly channelId: string;
  readonly name: string;
  readonly summary?: string | undefined;
  readonly kind: string;
  readonly at: string;
}

export interface MbtSpaceFlowFlushResult {
  readonly body: string;
  readonly hasMetadata: boolean;
  readonly fold?: MbtBlockFold | undefined;
  readonly terminal: boolean;
  readonly unchanged: boolean;
  readonly fact?: MbtSpaceFlowFeedFact | undefined;
}

export interface MbtSpaceFlowMergeResult {
  readonly body: string;
  readonly fold: MbtBlockFold;
  readonly terminal: boolean;
  readonly unchanged: boolean;
  readonly fact: MbtSpaceFlowFeedFact;
}

export interface MbtSpacePageFeedFact {
  readonly version: number;
  readonly spaceId: string;
  readonly scope: string;
  readonly updatedAt: string;
  readonly lastWokeAt?: string | undefined;
  readonly pendingWakeSince?: string | undefined;
  readonly latest?: MbtSpacePageFeedItem | undefined;
  readonly items: MbtSpacePageFeedItem[];
}

export interface MbtSpacePageFeedItem {
  readonly pageId: string;
  readonly title: string;
  readonly revision: number;
  readonly summary?: string | undefined;
  readonly resultKind?: string | undefined;
  readonly resultText?: string | undefined;
  readonly blockId?: string | undefined;
  readonly blockTitle?: string | undefined;
  readonly at: string;
}

export interface MbtSpacePageFlushResult {
  readonly body: string;
  readonly hasMetadata: boolean;
  readonly fold?: MbtBlockFold | undefined;
  readonly terminal: boolean;
  readonly unchanged: boolean;
  readonly fact?: MbtSpacePageFeedFact | undefined;
}

export interface MbtSpacePageMergeResult {
  readonly body: string;
  readonly fold: MbtBlockFold;
  readonly terminal: boolean;
  readonly unchanged: boolean;
  readonly fact: MbtSpacePageFeedFact;
}

export interface MbtWakeDecision {
  readonly terminal: boolean;
  readonly lastWokeAt?: string | undefined;
  readonly pendingWakeSince?: string | undefined;
}

export interface CoWriteParserState {
  readonly buffer: string;
  readonly open: boolean;
  readonly fresh: boolean;
}

export interface CoWriteStepResult {
  readonly state: CoWriteParserState;
  readonly events: RawCoWriteEvent[];
}

export interface MathFlowFinalized {
  readonly tex: string;
  readonly raw: string;
}

export interface MathTokenState {
  phase: number;
  alt_phase: number;
  is_interrupt: boolean;
  count: number;
  has_non_space: boolean;
  prev_code: number;
  backslash_run: number;
  pending_blank_line: boolean;
  indent: number;
  next_after_space: number;
  readonly ops: number[];
  op_count: number;
}

export interface PageAstBuildResult {
  readonly doc: RawPageJsonNode;
  readonly source_events: RawSourceEvent[];
}

export interface RawCoWriteEvent {
  readonly event_type: string;
  readonly action: string;
  readonly quote: string;
  readonly text: string;
}

export interface RawCoWriteReply {
  readonly reply_type: string;
  readonly turn: number;
  readonly has_at_once: boolean;
  readonly at_once: boolean;
  readonly has_paced_at: boolean;
  readonly paced_at: number;
  readonly text: string;
  readonly has_reason: boolean;
  readonly reason: string;
}

export interface RawLiveOverviewDigest {
  readonly lead?: string | undefined;
  readonly items: RawLiveOverviewDigestItem[];
  readonly top_call?: RawLiveOverviewDigestCall | undefined;
  readonly updated_at: string;
}

export interface RawLiveOverviewDigestCall {
  readonly title: string;
  readonly text: string;
  readonly channel_id?: string | undefined;
}

export interface RawLiveOverviewDigestItem {
  readonly topic: string;
  readonly tone: string;
  readonly figures: string[];
  readonly body: string;
  readonly channel_ids: string[];
  readonly page_ids: string[];
}

export interface RawLiveOverviewDocumentBlock {
  readonly message_id: string;
  readonly body: string;
  readonly updated_at: string;
}

export interface RawLiveOverviewSourceBlock {
  readonly message_id: string;
  readonly body: string;
  readonly is_quiet: boolean;
  readonly has_sent_at: boolean;
  readonly sent_at: string;
  readonly has_edited_at: boolean;
  readonly edited_at: string;
  readonly has_recalled_at: boolean;
  readonly has_parent_message_id: boolean;
  readonly sender_kind: string;
  readonly has_timestamp_ms: boolean;
  readonly timestamp_ms: number;
}

export interface RawMdNode {
  readonly node_type: string;
  readonly value: string;
  readonly children: RawMdNode[];
  readonly depth: number;
  readonly ordered: boolean;
  readonly start: number;
  readonly spread: boolean;
  readonly checked_state: number;
  readonly lang: string;
  readonly meta: string;
  readonly url: string;
  readonly title?: string | undefined;
  readonly alt: string;
  readonly align: string[];
  readonly identifier: string;
  readonly math_raw?: string | undefined;
  readonly has_pos: boolean;
  readonly pos_start: number;
  readonly pos_end: number;
  readonly orig_idx: number;
}

export interface RawPageJsonNode {
  readonly node_type: string;
  readonly has_text: boolean;
  readonly text: string;
  readonly has_content: boolean;
  readonly content: RawPageJsonNode[];
  readonly marks: RawPageMark[];
  readonly has_span: boolean;
  readonly span_start: number;
  readonly span_end: number;
  readonly level: number;
  readonly language: string;
  readonly order: number;
  readonly tight: boolean;
  readonly checked_state: number;
  readonly align: string;
  readonly src: string;
  readonly alt: string;
  readonly title?: string | undefined;
  readonly source: string;
}

export interface RawPageMark {
  readonly mark_type: string;
  readonly has_attrs: boolean;
  readonly href: string;
  readonly title?: string | undefined;
}

export interface RawParsedMath {
  readonly tex: string;
  readonly display_mode: boolean;
  readonly raw: string;
}

export interface RawSourceEvent {
  readonly is_atom: boolean;
  readonly orig_idx: number;
  readonly text: string;
  readonly fenced: boolean;
}

export interface MbtApiMediaRef {
  readonly placeholder: string;
  readonly kind: string;
  readonly sourceType: string;
  readonly url: string;
  readonly caption: string;
  readonly filename: string;
}

export interface MbtAssetLinkOccurrence {
  readonly start: number;
  readonly end: number;
  readonly resolvedPath: string;
  readonly label: string;
  readonly cleanLabel: string;
}

export interface MbtBlocksRenderResult {
  readonly markdown: string;
  readonly discoveredChildren: MbtDiscoveredChild[];
  readonly mediaRefs: MbtApiMediaRef[];
}

export interface MbtCsvTableResult {
  readonly markdown: string;
  readonly rowCount: number;
  readonly truncated: boolean;
}

export interface MbtDiscoveredChild {
  readonly id: string;
  readonly kind: string;
  readonly title: string;
  readonly parentId: string;
}

export interface MbtExportFileEntry {
  readonly path: string;
  readonly text?: string | undefined;
}

export interface MbtKeyValue {
  readonly key: string;
  readonly value: string;
}

export interface MbtLinkRewriteResult {
  readonly markdown: string;
  readonly referencedAssets: string[];
  readonly rewrittenLinks: number;
  readonly assetOccurrences: MbtAssetLinkOccurrence[];
}

export interface MbtMigrationTreeNodeInput {
  readonly sourceKey: string;
  readonly parentSourceKey?: string | undefined;
  readonly title: string;
  readonly sourceKind?: string | undefined;
}

export interface MbtMigrationTreePlan {
  readonly nodes: MbtPlannedMigrationNode[];
  readonly cyclesBroken: number;
  readonly depthClampedCount: number;
  readonly remainingBudget: number;
  readonly exceedsPageLimit: boolean;
}

export interface MbtNotionIdSuffix {
  readonly title: string;
  readonly notionId?: string | undefined;
}

export interface MbtParsedExportPage {
  readonly sourceKey: string;
  readonly notionId?: string | undefined;
  readonly parentSourceKey?: string | undefined;
  readonly exportPath: string;
  readonly title: string;
  readonly rawBody: string;
  readonly sourceKind: string;
  readonly aliasPaths: string[];
}

export interface MbtParsedNotionExport {
  readonly workspaceName: string;
  readonly pages: MbtParsedExportPage[];
  readonly assetPaths: string[];
}

export interface MbtPlannedMigrationNode {
  readonly sourceKey: string;
  readonly parentSourceKey?: string | undefined;
  readonly title: string;
  readonly sourceKind?: string | undefined;
  readonly effectiveParentSourceKey?: string | undefined;
  readonly depth: number;
  readonly clampedFromDepth?: number | undefined;
}

export interface RawAlignPair {
  readonly removed_index: number;
  readonly added_index: number;
}

export interface RawClassifiedCrystallizeTarget {
  readonly ok: boolean;
  readonly mode: string;
  readonly resolver_name?: string | undefined;
  readonly is_auto: boolean;
  readonly error: string;
}

export interface RawCommentAuthor {
  readonly sender_kind: string;
  readonly sender_instance_id: string;
  readonly author: string;
}

export interface RawCommentReplyOrderInput {
  readonly a_has_seq: boolean;
  readonly a_seq: number;
  readonly a_has_time: boolean;
  readonly a_time_ms: number;
  readonly b_has_seq: boolean;
  readonly b_seq: number;
  readonly b_has_time: boolean;
  readonly b_time_ms: number;
  readonly id_cmp: number;
}

export interface RawDiffKeyHunk {
  readonly start1: number;
  readonly len1: number;
  readonly start2: number;
  readonly len2: number;
}

export interface RawExplicitSubject {
  readonly id?: string | undefined;
  readonly hard: boolean;
}

export interface RawFinalizedWordMerge {
  readonly content_json: string;
  readonly alike: number;
}

export interface RawFoldClassifiedEntry {
  readonly kind: string;
  readonly actor?: string | undefined;
  readonly message_id?: string | undefined;
  readonly subject_id?: string | undefined;
  readonly subject_hard: boolean;
}

export interface RawFoldRowInput {
  readonly is_document_block: boolean;
  readonly recalled: boolean;
  readonly edited: boolean;
  readonly sender_kind: string;
  readonly activity_kind: string;
  readonly is_system_fact: boolean;
  readonly has_reply_to: boolean;
  readonly has_connector_receipt: boolean;
  readonly has_receipt_fixes: boolean;
  readonly pr_fact_event: string;
  readonly has_workflow_run_fact: boolean;
  readonly has_attachments: boolean;
  readonly has_thread_replies: boolean;
  readonly has_owned_connector_fixes: boolean;
  readonly has_provenance: boolean;
  readonly has_link_origin: boolean;
  readonly has_connector_invocation: boolean;
  readonly invocation_tail_blank: boolean;
  readonly has_connector_result_visibility: boolean;
}

export interface RawFoldSliceProjection {
  readonly base_row_count: number;
  readonly pending_traces: RawPendingFoldTrace[];
}

export interface RawFoldWindowBounds {
  readonly target_visible_blocks: number;
  readonly min_raw_rows: number;
  readonly max_raw_rows: number;
  readonly floor_index: number;
  readonly initial_start: number;
}

export interface RawGitHubFileRef {
  readonly repository: string;
  readonly path: string;
  readonly ref_name?: string | undefined;
}

export interface RawListedAgent {
  readonly name: string;
  readonly status: string;
  readonly is_live: boolean;
}

export interface RawMarkdownLine {
  readonly line: string;
  readonly offset: number;
  readonly end: number;
  readonly prose: boolean;
}

export interface RawNornFormAnswerPlanEntry {
  readonly question_id: string;
  readonly values: string[];
  readonly needs_multi_split: boolean;
  readonly raw_value: string;
  readonly allow_newline: boolean;
}

export interface RawNornFormQuestionKey {
  readonly id: string;
  readonly label: string;
  readonly header: string;
  readonly is_multiple: boolean;
}

export interface RawNornOption {
  readonly value: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly preview?: string | undefined;
  readonly recommended: boolean;
  readonly takes_words: boolean;
}

export interface RawNornOptionLeading {
  readonly rest: string;
  readonly recommended: boolean;
}

export interface RawNornOptionSplit {
  readonly value: string;
  readonly label: string;
  readonly has_eq: boolean;
  readonly description?: string | undefined;
  readonly recommended: boolean;
}

export interface RawOwnedPrivateConnectorMsg {
  readonly message_id: string;
  readonly sender_kind: string;
  readonly recalled: boolean;
  readonly edited: boolean;
  readonly has_connector_invocation: boolean;
  readonly private_result_owner: string;
  readonly reply_to_id: string;
  readonly is_system_fact: boolean;
  readonly has_connector_receipt: boolean;
  readonly has_receipt_fixes: boolean;
}

export interface RawPageBlock {
  readonly id: string;
  readonly title: string;
  readonly depth: number;
  readonly start: number;
  readonly end: number;
}

export interface RawPageChangeGist {
  readonly block_id?: string | undefined;
  readonly gist?: string | undefined;
}

export interface RawPageConvergingMergeResult {
  readonly text: string;
  readonly overlaps: number;
}

export interface RawPageDocDiffSection {
  readonly title: string;
  readonly index: number;
}

export interface RawPageEditGlimpse {
  readonly block_id: string;
  readonly section: string;
  readonly kind: string;
  readonly segments: RawPageEditSegment[];
  readonly replaced_text?: string | undefined;
}

export interface RawPageEditSegment {
  readonly text: string;
  readonly change?: string | undefined;
}

export interface RawPageEditWindow {
  readonly prefix: number;
  readonly suffix: number;
}

export interface RawPageFileAttachment {
  readonly file: string;
  readonly content_hash: string;
  readonly mime_type: string;
}

export interface RawPageLineDiffPart {
  readonly kind: string;
  readonly lines: string[];
}

export interface RawPageMedia {
  readonly file: string;
  readonly content_hash: string;
  readonly mime_type: string;
  readonly video: boolean;
}

export interface RawPageMergeResult {
  readonly ok: boolean;
  readonly text: string;
  readonly conflicts: number;
}

export interface RawPageOutlineEntry {
  readonly id: string;
  readonly title: string;
  readonly depth: number;
  readonly chars: number;
}

export interface RawPageReferenceSpan {
  readonly page_id: string;
  readonly block_id?: string | undefined;
  readonly has_revision: boolean;
  readonly revision: number;
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export interface RawPageSection {
  readonly start: number;
  readonly end: number;
  readonly title: string;
  readonly depth: number;
}

export interface RawPageTitleLine {
  readonly title: string;
  readonly start: number;
  readonly end: number;
}

export interface RawParsedInlineComment {
  readonly target_message_id: string;
  readonly quote: string;
  readonly has_range: boolean;
  readonly range_start: number;
  readonly range_end: number;
  readonly status: string;
  readonly content: string;
}

export interface RawPendingFoldTrace {
  readonly trace_kind: string;
  readonly host_index: number;
  readonly actor?: string | undefined;
  readonly has_explicit_subject: boolean;
  readonly has_next_same_actor: boolean;
  readonly has_next_fact: boolean;
  readonly has_prev_same_actor: boolean;
  readonly has_prev_fact: boolean;
}

export interface RawPreparedWordMerge {
  readonly old_middle_len: number;
  readonly new_middle_len: number;
  readonly span_is_kept: boolean[];
  readonly span_kept_ink: number[];
  readonly span_taken_ink: number[];
  readonly span_put_ink: number[];
}

export interface RawResolverCandidate {
  readonly id: string;
  readonly label: string;
  readonly agent_name: string;
  readonly status: string;
  readonly is_addressable: boolean;
  readonly is_live: boolean;
}

export interface RawRichDiffPlan {
  readonly plan_json: string;
  readonly remaining_count: number;
  readonly candidate_count: number;
}

export interface RawSharedWordsStats {
  readonly is_matching_table_row: boolean;
  readonly shared: number;
  readonly min_len: number;
  readonly both: number;
  readonly same_worded_type: boolean;
}

export interface BlockPlacementInsertTarget {
  readonly found: boolean;
  readonly target_index: number;
  readonly has_target_parent: boolean;
  readonly target_parent: string;
  readonly has_target_pos: boolean;
  readonly target_pos: string;
}

export interface BlockPlacementScanResult {
  readonly lo_index: number;
  readonly lo_block_id?: string | undefined;
  readonly lo_position?: string | undefined;
  readonly hi_position?: string | undefined;
  readonly has_hi_index: boolean;
  readonly insert_index: number;
  readonly needs_between: boolean;
}

export interface CommonAffixResult {
  readonly prefix: number;
  readonly suffix: number;
}

export interface CompiledLoadPlanResult {
  readonly ok: boolean;
  readonly error_msg: string;
  readonly ops_json: string;
  readonly result_reg: number;
}

export interface ParsedPublicShareSegment {
  readonly public_id: string;
  readonly slug?: string | undefined;
}

export interface ShareCandidateSpan {
  readonly raw: string;
  readonly start: number;
  readonly end: number;
  readonly is_relative: boolean;
}

export interface UnescapePreprocessResult {
  readonly lines: string[];
  readonly escaped_indices: number[];
}

export interface NornMessageProgramRef {
  readonly messageId: string;
  readonly blockIndex: number;
}

export interface PageBriefingPage {
  pageId: string;
  title: string;
  at: string;
}

export interface PageBriefingWindowRange {
  readonly from: string;
  readonly to: string;
}

export interface PageBriefingWindowSpec {
  readonly key: string;
  readonly hours: number;
  readonly everyMs: number;
}

export interface PageEditCursorAnchor {
  readonly blockId: string;
  readonly charOffset?: number | undefined;
  readonly paragraphExcerpt?: string | undefined;
}

export interface PageMigrationReport {
  pages: number;
  links: number;
  restrictedPages: number;
}

export interface PageMigrationSource {
  conversationId: string;
  name: string;
  closed: boolean;
}

export interface PageRevisionMoment {
  conversationId: string;
  messageId: string;
  sequence: number;
}

export interface PageScheduleProblem {
  source: string;
  problem: string;
}

export interface RawNornFactsBlock {
  readonly typeName: string;
  readonly edition?: string | undefined;
  readonly problem?: string | undefined;
}

export interface RawNornNamedBlock {
  readonly name: string;
  readonly edition?: string | undefined;
  readonly problem?: string | undefined;
}

export interface RawPreviewSegment {
  readonly mark: string;
  readonly text: string;
}

export interface SpaceDreamMetrics {
  pageCount: number;
  totalChars: number;
  bloatedPages: number;
  emptyOrphanPages: number;
  untitledPages: number;
  missingSummaryPages: number;
  duplicateTitleClusters: number;
  stalePages: number;
  spentOneShotPrograms: number;
}

export interface DiagnosticsDecision {
  readonly send: boolean;
  readonly prompt: string;
}

export interface NeutralHumanIdentity {
  readonly displayName: string;
  readonly handle: string;
}

export interface PositionBetweenResult {
  readonly position: string;
  readonly saturated: boolean;
}

export interface MbtBirthplacePrepItem {
  readonly skip: boolean;
  readonly summon_removed: boolean;
  readonly is_bound_match: boolean;
  readonly identity_changed: boolean;
  readonly config_changed: boolean;
  readonly model_changed: boolean;
  readonly model_cleared: boolean;
  readonly effort_changed: boolean;
  readonly effort_cleared: boolean;
  readonly goal_changed: boolean;
  readonly goal_cleared: boolean;
  readonly prev_text_trimmed_lower: string;
  readonly next_text_trimmed_lower: string;
  readonly next_text_trimmed: string;
  readonly next_has_error: boolean;
  readonly next_harness?: string | undefined;
  readonly next_machine?: string | undefined;
  readonly next_model?: string | undefined;
  readonly next_effort?: string | undefined;
  readonly next_repo?: string | undefined;
  readonly next_pwd?: string | undefined;
  readonly next_goal?: string | undefined;
  readonly next_params_json?: string | undefined;
}

export interface MbtBoundDeclHead {
  readonly start: number;
  readonly head_end: number;
  readonly head_text: string;
  readonly agent: string;
  readonly ordinal: number;
}

export interface MbtChangedSectionPair {
  readonly id: string;
  readonly has_old: boolean;
  readonly old_text: string;
  readonly has_section: boolean;
  readonly section_text: string;
}

export interface MbtCollabTransitionPrep {
  readonly in_prev_scope: boolean;
  readonly has_ordinal: boolean;
  readonly identity_changed: boolean;
  readonly config_changed: boolean;
  readonly model_changed: boolean;
  readonly model_cleared: boolean;
  readonly effort_changed: boolean;
  readonly effort_cleared: boolean;
  readonly goal_changed: boolean;
}

export interface MbtPageDocBlock {
  readonly id: string;
  readonly title: string;
  readonly depth: number;
  readonly pos: number;
}

export interface MbtRefusalTarget {
  readonly ok: boolean;
  readonly is_account: boolean;
  readonly index: number;
  readonly scope: string;
}

export interface MbtRefusalWindowsUpdate {
  readonly windows_json: string;
  readonly scoped_json?: string | undefined;
}

export interface MbtRouteDescriptor {
  readonly key: string;
  readonly template: string;
  readonly is_static: boolean;
  readonly is_absolute: boolean;
}

export interface MbtSourceSpanArrays {
  readonly sources: number[];
  readonly ends: number[];
}

export interface MbtSummonHeadInfo {
  readonly head_end: number;
  readonly head_text: string;
  readonly is_auto: boolean;
  readonly harness?: string | undefined;
}

export interface MbtTailGitHubFileRef {
  readonly repository: string;
  readonly path: string;
  readonly ref_name?: string | undefined;
}

export interface MbtTailKv {
  readonly key: string;
  readonly value: string;
}

export interface MbtTailPageMedia {
  readonly file: string;
  readonly content_hash: string;
  readonly mime_type: string;
  readonly video: boolean;
}

export interface AgentInstanceContractConstants {
  readonly connect_join_channel_capability: string;
  readonly join_edit_catchup_capability: string;
  readonly inbox_frame_capability: string;
  readonly inbox_document_comment_capability: string;
  readonly inbox_ack_capability: string;
  readonly live_output_states: string[];
}

export interface AgentPresetRecord {
  readonly id: string;
  readonly runtime: string;
  readonly agent_type: string;
  readonly avatar_url: string;
  readonly backend: string;
  readonly default_args: unknown;
  readonly has_acp_args: boolean;
  readonly acp_args: unknown;
  readonly launcher_names: unknown;
  readonly classic_config_dirs: unknown;
  readonly install_hint: string;
  readonly full_args: unknown;
  readonly full_env: unknown;
  readonly full_session: unknown;
}

export interface MachineDaemonContractConstants {
  readonly spawn_inline_auth_capability: string;
  readonly spawn_inline_launch_context_capability: string;
  readonly sleep_capability: string;
  readonly cli_release_capability: string;
  readonly cli_update_check_capability: string;
  readonly cli_update_check_coalesce_ms: number;
}

export interface UsageLimitResult {
  readonly matched: boolean;
  readonly has_resets_at: boolean;
  readonly resets_at: string;
}

export interface MbtHarnessTooOld {
  readonly program: string;
  readonly version: string;
  readonly minimumVersion: string;
}

export interface MbtJsonParseResult {
  readonly ok: boolean;
  readonly value: string;
}

export interface MbtLaunchRejectionNotice {
  readonly code: string;
  readonly hubBody: string;
  readonly sourceMention?: string | undefined;
  readonly sourceMessageId?: string | undefined;
}

export interface MbtSignInRequestNotice {
  readonly body: string;
  readonly requestedBy: string;
}

export interface MbtStreamingVoiceFinalPreview {
  readonly kind: string;
  readonly text?: string | undefined;
}

export interface MbtVoiceBlockPlacementDecision {
  readonly action: string;
  readonly segmentIndex?: number | undefined;
  readonly messageId?: string | undefined;
  readonly sealMessageId?: string | undefined;
  readonly nextSegmentIndex?: number | undefined;
  readonly underMessageId?: string | undefined;
  readonly reason?: string | undefined;
}

export interface MbtMarkdownH1Result {
  readonly title: string;
  readonly withoutLine: string;
}

export interface MbtWorkspaceImportBinary {
  readonly path: string;
  readonly bytes: Uint8Array;
}

export interface MbtWorkspaceImportPage {
  readonly sourceKey: string;
  readonly parentSourceKey?: string | undefined;
  readonly exportPath: string;
  readonly title: string;
  readonly rawBody: string;
  readonly sourceKind: string;
  readonly aliasPaths: string[];
}

export interface MbtWorkspaceImportRawFile {
  readonly path: string;
  readonly text?: string | undefined;
  readonly bytes?: Uint8Array | undefined;
}

export interface MbtWorkspaceImportResult {
  readonly workspaceName: string;
  readonly pages: MbtWorkspaceImportPage[];
  readonly assetPaths: string[];
  readonly extractedBinaries: MbtWorkspaceImportBinary[];
  readonly warnings: string[];
}

export function parseLaunchParameterEvidenceJson(raw: string): string | undefined;

export function directHubMethods(pathname: string): string[];

export function isEdgeHubRouteAllowed(http_method: string, pathname: string): boolean;

export function hubTransport(http_method: string, pathname: string): string | undefined;

export function matchesHubTransportSegment(segment: string, actual: string): boolean;

export function webProxyHubPath(url: string): string | undefined;

export function hubTransportRoutes(): HubTransportRouteEntry[];

export function parseClientDefectReportJson(raw: string): ClientDefectReportMbt | undefined;

export function clientDefectAction(value: string): string | undefined;

export function withRouteFast(base_url: string, route: string): string | undefined;

export function deriveHumanConnectionUrlFast(hub_url: string): string | undefined;

export function normalizeHubUrl(input: string): string;

export function appSignInFinishPath(): string;

export function defaultHubUrl(): string;

export function buildWebProxyAgentInstanceRoute(space_id: string, channel_id: string, instance_id: string): string;

export function buildSpaceAppConnectionsRoute(api: string, space_id: string, channel_id: string): string;

export function buildGithubAppInstallRoute(api: string, space_id: string, mode: string, installation_id: string): string;

export function buildCompletionRoute(api: string, space_id: string, provider_id: string, source: string, channel_id: string, parent: string): string;

export function expandRouteTemplate(prefix: string, template: string, args: readonly string[]): string;

export function encodeFormComponent(input: string): string;

export function encodeUriComponent(input: string): string;

export function parseHandoffInstanceTarget(raw: string): ParsedHandoffInstanceMentionMbt | undefined;

export function isAutoHandoffSuccessor(value: string): boolean;

export function isHandoffSuccessorName(value: string): boolean;

export function isAgentName(value: string): boolean;

export function githubRepositoryReference(value: string): GitHubRepoRefMbt | undefined;

export function repoSummonReference(value: string): string | undefined;

export function isAbsoluteLocalPath(value: string): boolean;

export function agentInvocationTailLength(tail: string): number;

export function formatHandoffMentionJson(source_address: string, tags_json: string, direct_harness_id: string, has_harness_tag: boolean, condition_first: boolean): string;

export function formatAutoLaunchMentionJson(tags_json: string, direct_harness_id: string): string;

export function assignConditionFieldJson(raw_key: string, raw_value: string, tags_json: string): AssignConditionResultMbt;

export function parseAutoLaunchTagsJson(raw_envelope: string, has_resolved_harness: boolean, resolved_harness: string): TagValidationResultMbt;

export function validateAutoLaunchTagsJson(tags_json: string, has_resolved_harness: boolean, resolved_harness: string): TagValidationResultMbt;

export function checkTrailingConditionError(slice: string): string | undefined;

export function autoLaunchSummonPrefixLen(text: string): number;

export function isConditionSummonText(text: string): boolean;

export function decodeConditionValue(source: string): string;

export function quoteConditionValue(value: string): string;

export function machineTagSelects(tag: string, machine_id: string, has_name: boolean, machine_name: string): boolean;

export function machineMentionValue(machine_id: string, machine_name: string): string;

export function machineLaunchTagValue(machine_id: string): string;

export function launchReusePolicy(reuse: string): string | undefined;

export function hasReuseSugarSuffix(text: string): boolean;

export function verifyMultipartSha256Chain(part_count: number, expected_digest: string, parts: readonly (MultipartSha256PartInput | undefined)[]): readonly string[] | undefined;

export function sha256DigestBytes(ctx: Sha256State): Uint8Array;

export function sha256DigestHex(ctx: Sha256State): string;

export function sha256Save(ctx: Sha256State): string | undefined;

export function sha256Update(ctx: Sha256State, data: Uint8Array): void;

export function sha256BytesCount(ctx: Sha256State): number;

export function sha256Resume(state_hex: string, processed_bytes: number): Sha256State | undefined;

export function sha256New(): Sha256State;

export function sha256InitialState(): string;

export function parseRelayV2MessageAttachmentAuthorityJson(raw: string): ParseAttachmentAuthorityResult;

export function relayV2BlobUploadPathsCore(intent_id: string, visibility_scope_id: string): RawAttachmentUploadPaths;

export function relayV2BlobPartCount(encoded_bytes: number, part_bytes: number): number;

export function relayV2BlobPartBytes(encoded_bytes: number): number;

export function digestCanonicalCloneCborV1BytesCore(bytes: Uint8Array): CborDigestResult;

export function digestCanonicalCloneCborV1Core(node: CborNode): CborDigestResult;

export function decodeCanonicalCloneCborV1Core(bytes: Uint8Array): CborDecodeResult;

export function encodeCanonicalCloneCborV1Core(node: CborNode): CborEncodeResult;

export function validateLogicalRecord(field_ids: readonly number[], is_presence: readonly boolean[]): LogicalRecordValidateResult;

export function validateFieldPresence(field_ids: readonly number[], states: readonly number[]): FieldPresenceValidateResult;

export function parseUnifiedBlockDiffFrameJson(raw: string): RawUnifiedBlockDiffFrame | undefined;

export function maxBlockCrossContainerPlacements(): number;

export function parseAgentBlockStreamAbortJson(raw: string, id_max_chars: number, channel_id_max_chars: number, reason_max_chars: number): RawAgentBlockStreamAbort | undefined;

export function parseAgentBlockStreamCloseJson(raw: string, body_max_bytes: number, id_max_chars: number, channel_id_max_chars: number): RawAgentBlockStreamClose | undefined;

export function parseAgentBlockStreamDeltaJson(raw: string, delta_max_chars: number, id_max_chars: number, channel_id_max_chars: number): RawAgentBlockStreamDelta | undefined;

export function parseAgentBlockStreamOpenJson(raw: string, body_max_bytes: number, id_max_chars: number, channel_id_max_chars: number): RawAgentBlockStreamOpen | undefined;

export function parseHumanChannelBlockStateJson(raw: string, delta_max_chars: number, body_max_bytes: number, id_max_chars: number, channel_id_max_chars: number): RawHumanChannelBlockState | undefined;

export function parseBlockStreamPlacementJson(raw: string, id_max_chars: number): RawBlockStreamPlacementResult;

export function isOutlineEligibleChannelBodyMbt(body: string, metadata_json: string): boolean;

export function plainOutlineHeadingText(raw: string): string;

export function extractChannelDocumentOutlineMbt(text: string): ExtractedOutlineHeading[];

export function scanMarkdownHeadingStep(raw_line: string, active_fence_char: string | undefined, active_fence_len: number): ScannedHeadingStep;

export function validateDocumentTransactionUndoRequestJson(raw_json: string): string | undefined;

export function validateDocumentTransactionRequestJson(raw_json: string): string | undefined;

export function validateChannelDocumentCommentUpdateRequestJson(raw_json: string): string | undefined;

export function validateChannelDocumentCommentCreateRequestJson(raw_json: string): string | undefined;

export function validateChannelDocumentCommentPayloadJson(raw_json: string): string | undefined;

export function validateCrossSourceCommentSpanJson(raw_json: string): string | undefined;

export function validateChannelDocumentCursorRequestJson(raw_json: string): string | undefined;

export function validateChannelDocumentPatchRequestJson(raw_json: string): string | undefined;

export function validateDirectedDocumentRangeJson(raw_json: string): string | undefined;

export function validateDocumentEndpointJson(raw_json: string): string | undefined;

export function validateUnifiedDocumentRefJson(raw_json: string): string | undefined;

export function validateDocumentWindowTokenJson(raw_json: string): string | undefined;

export function quotaProbeParseResponseJson(value_json: string, expected_json: string, now: number): MbtProbeParseResult;

export function quotaProbeParseRequestJson(value_json: string): MbtProbeParseResult;

export function quotaProbeWindowMatchSameBucket(old_label: string | undefined, new_label: string | undefined, old_scope: string | undefined, new_scope: string | undefined): boolean;

export function quotaProbeMergeWindowHighWater(incoming_percent: number, incoming_refused: boolean, previous: readonly MbtMergeWindowEntry[]): MbtMergeWindowResult;

export function quotaProbeAnalyzeRefusalCandidates(items: readonly MbtRefusalCandidateInput[], wanted_scope: string | undefined): MbtRefusalAttributionSummary;

export function quotaProbePaceJson(remaining_percent: number, windows_json: string, now: number, has_scopes: boolean, scopes: readonly string[]): number;

export function quotaProbeWindowLengthMs(label: string | undefined): number;

export function quotaProbeReadWindowsJson(value_json: string, now: number, stored: boolean): string;

export function quotaProbeFromPreScopeCursorJson(usage_json: string, harness: string): string | undefined;

export function problemGenericCause(family: string, locale: string): string;

export function problemRoutingCause(code: string, locale: string): string | undefined;

export function problemRebornCauseZh(code: string): string | undefined;

export function problemStartupCause(code: string, locale: string): string | undefined;

export function problemWakeExtraCause(code: string, locale: string): string | undefined;

export function problemParseStoredFailureReason(raw: string): MbtStoredFailureReason;

export function problemLaunchRejectionWords(code: string, locale: string, fallback_cause: string | undefined): MbtProblemWords;

export function problemLaunchRejectionCauseZh(code: string): string | undefined;

export function problemStartupFailureWords(code: string, locale: string, agent: string, machine: string | undefined): MbtProblemWords;

export function problemLifecycleRefusalCode(code: string | undefined, body: string): string | undefined;

export function problemLifecycleRefusalWords(kind: string, code: string, locale: string, source: string, successor: string | undefined): MbtProblemWords;

export function problemOtherHandoff(source: string, successor: string | undefined): string;

export function problemLifecycleRefusalRowKey(kind: string, code: string): string;

export function problemFillTemplate(template: string, keys: readonly string[], values: readonly string[]): string;

export function problemRoutingFailureCauses(): MbtBilingualEntry[];

export function problemRebornFailureCausesZh(): MbtLocaleEntry[];

export function problemPermanentWakeRefusalCodes(): string[];

export function problemWakeExtraCauses(): MbtBilingualEntry[];

export function problemLaunchRejectionCausesZh(): MbtLocaleEntry[];

export function problemStartupFailures(): MbtProblemRowEntry[];

export function problemRebornRefusals(): MbtProblemRowEntry[];

export function problemHandoffRefusals(): MbtProblemRowEntry[];

export function collabCommandsSignatureEqual(prev_keys: readonly string[], next_keys: readonly string[]): boolean;

export function collabResolveBlockFlushDecision(reason: string, current_markdown: string, has_incomplete: boolean, has_draft_changes: boolean, has_non_shortcut_body: boolean, non_shortcut_body: string): MbtBlockFlushDecision;

export function collabDiffBlockCommandsCore(landed_markdown: string, current_markdown: string, landed: readonly MbtWrittenCommand[], current: readonly MbtWrittenCommand[]): MbtBlockCommandDiffCore;

export function collabPendingBlockCommands(landed: readonly MbtWrittenCommand[], current: readonly MbtWrittenCommand[]): MbtWrittenCommand[];

export function collabSortCommandsByStart(commands: readonly MbtWrittenCommand[]): MbtWrittenCommand[];

export function collabLineStartOffsets(markdown: string, lines: readonly string[]): number[];

export function collabComputeTypedCommandEnd(markdown: string, end: number, has_error: boolean, has_trailing_prefix_word: boolean, auto_launch_fields: readonly string[]): number;

export function collabScanTrailingErrorFields(markdown: string, after_offset: number, auto_launch_fields: readonly string[]): number;

export function collabScanIncompleteConditionCandidates(markdown: string): MbtSpanOffset[];

export function collabScanImmediateIncompleteFieldLength(markdown: string, after_offset: number): number;

export function collabScanIncompleteFieldTokenEnd(markdown: string, field_start: number): number;

export function collabIsLaunchFieldPrefixWord(word: string, auto_launch_fields: readonly string[]): boolean;

export function collabIsConditionSummonPrefixField(field: string): boolean;

export function collabLocateUnboundBirthplaceSpan(spans: readonly MbtUnboundSpanCandidate[], has_selection_index: boolean, selection_index: number, agent_name: string | undefined): number;

export function collabNormalizeAgentName(raw: string): string;

export function collabParsePositiveOrdinal(raw: string | undefined): number;

export function collabBirthplaceDeltaFields(summon_removed: boolean, inst_agent: string, inst_machine: string | undefined, inst_model: string | undefined, inst_effort: string | undefined, inst_repo: string | undefined, inst_pwd: string | undefined, inst_goal: string | undefined, prev_harness: string | undefined, prev_machine: string | undefined, prev_model: string | undefined, prev_effort: string | undefined, prev_repo: string | undefined, prev_pwd: string | undefined, prev_goal: string | undefined, next_harness: string | undefined, next_machine: string | undefined, next_model: string | undefined, next_effort: string | undefined, next_repo: string | undefined, next_pwd: string | undefined, next_goal: string | undefined): MbtBirthplaceDelta;

export function collabSlotDeltaFields(prev_agent: string, prev_machine: string | undefined, prev_model: string | undefined, prev_effort: string | undefined, prev_repo: string | undefined, prev_pwd: string | undefined, prev_goal: string | undefined, next_agent: string, next_machine: string | undefined, next_model: string | undefined, next_effort: string | undefined, next_repo: string | undefined, next_pwd: string | undefined, next_goal: string | undefined, prev_decl_model: string | undefined, prev_decl_effort: string | undefined): MbtCollabSlotDelta;

export function collabExtractFenceBlocks(lines: readonly string[], spans: readonly MbtCollabFenceSpan[]): string[];

export function collabStripFenceSpans(lines: readonly string[], spans: readonly MbtCollabFenceSpan[]): string;

export function collabIsNornFenceInfo(info: string): boolean;

export function collabIsCollaboratorFenceInfo(info: string): boolean;

export function collabSpawnSignature(fact: MbtCollabFact): string;

export function collabFormatDeclaration(facts: readonly MbtCollabFact[]): string;

export function collabParseSelfReconcile(text: string, scope: string, allowed_fields: readonly string[]): MbtCollabSelfParseResult;

export function collabParseDeclaration(text: string): MbtCollabParseResult;

export function activityMergeCommandResultJson(result_json: string, annotation_id: string, payload_json: string, norn_resolution_json: string | undefined, single_fixes_json: string | undefined, list_fixes_json: string | undefined): string;

export function activityMergeCommandResultsJson(held_json: string, incoming_json: string): string;

export function activityIsReservedMetadataKey(key: string): boolean;

export function activityFormatLineJson(activity_json: string): string;

export function activityNormalizeJson(value_json: string): MbtNormalizeActivityResult;

export function activityIsBoundedMultiLineDiff(value: string, max_chars: number): boolean;

export function activityExtractInboxWakeSpecJson(input_json: string, is_agent_instruction: boolean): MbtAgentInboxWakeSpec | undefined;

export function activityClassifyRecordSurface(is_agent_instruction: boolean, is_questionnaire_answer: boolean, is_norn_ask_program: boolean, is_settled_transition: boolean, is_retired_plan: boolean, has_channel_activity: boolean): string;

export function activityIsSettledSystemTransitionJson(entry_json: string): boolean;

export function activityIsAgentInstructionJson(metadata_json: string, has_voice_handoff: boolean): boolean;

export function activityResolveMessageKind(requested: string | undefined, is_activity: boolean, is_quiet: boolean): string | undefined;

export function activityHarnessProgramId(card_id: string): string;

export function routingComputeQuotaExpirySummary(allowed_is_true: boolean, account: readonly MbtQuotaWindowReading[], scoped: readonly MbtQuotaWindowReading[], holds: readonly MbtQuotaWindowReading[]): MbtQuotaExpirySummary;

export function routingExtractProviderUsageJson(usage_json: string, now: number, has_model_scopes: boolean, model_scopes: readonly string[], ignore_billing_holds: boolean): MbtProviderUsageExtract;

export function routingQuotaScopeConstrains(scope: string | undefined, model_quota_scopes: readonly string[] | undefined): boolean;

export function routingQuotaResetTimeJson(value_json: string): number;

export function routingParseRequirementsJson(value_json: string): MbtJsonValidationResult;

export function routingParseDeclarationJson(row_json: string): MbtJsonValidationResult;

export function routingParsePresentedDecisionJson(value_json: string): string | undefined;

export function routingDecisionCopyJson(source: string, rows_json: string, failure_code: string | undefined, known_harnesses: readonly MbtHarnessLabelEntry[]): MbtRoutingDecisionCopy;

export function routingIsValidFailureCodeShape(value: string): boolean;

export function routingFailureText(code: string | undefined): string;

export function routingLookupFailureText(code: string): string | undefined;

export function routingFailureTextEntries(): MbtLocaleEntry[];

export function routingQuotaText(has_remaining: boolean, remaining: number, quota_assumed: boolean): string;

export function routingChoiceIdentity(label: string | undefined, harness: string, machine_label: string | undefined, machine_id: string, owner_label: string | undefined, known_harnesses: readonly MbtHarnessLabelEntry[]): string;

export function routingExclusionText(reasons: readonly string[]): string;

export function routingHarnessLabel(harness: string, known: readonly MbtHarnessLabelEntry[]): string;

export function routingBoundedLabel(value: string): string | undefined;

export function routingParseMachineResourcesJson(value_json: string, now: number, has_network: boolean): string | undefined;

export function routingHostObservedRequirements(required: readonly string[]): string[];

export function routingModelOptionsJson(cleaned_json: string): string;

export function routingDefaultCatalogIndices(catalog: readonly MbtRoutingModelOption[], parameter_model: string | undefined): MbtDefaultCatalogIndices;

export function routingModelWrittenName(option: MbtRoutingModelOption, catalog: readonly MbtRoutingModelOption[]): string;

export function routingModelEffortOptions(catalog: readonly MbtRoutingModelOption[], current_model: string | undefined): string[];

export function routingModelOptionNamed(model: string, names: readonly string[] | undefined, written: string): boolean;

export function connectorResultPreviewOf(providerId: string, actionId: string): string;

export function spaceConnectorManifest(): MbtConnectorManifest;

export function appConnectorProviderManifests(): MbtConnectorManifest[];

export function eventConnectorManifests(): MbtConnectorManifest[];

export function githubRequiredCapabilities(features: readonly string[]): string[];

export function githubRepositoryFeatureLabel(feature: string): string | undefined;

export function githubDefaultRepositoryFeatures(): string[];

export function githubRepositoryFeatures(): string[];

export function normalizeSentryPublicIntegrationScopesJson(rawJson: string): string | undefined;

export function sentryPublicIntegrationProjectAdminScopes(): string[];

export function sentryPublicIntegrationProjectWriteScopes(): string[];

export function sentryPublicIntegrationScopes(): string[];

export function parseLegacyGitHubWorkflowRunBodyJson(body: string): string | undefined;

export function githubWorkflowRunFactOfJson(metadataJson: string): string | undefined;

export function formatGitHubWorkflowRunFactJson(factJson: string): string | undefined;

export function githubWorkflowRunEntryStatusLabel(status: string, verdict: string | undefined, replacedByRunId: number): string;

export function githubWorkflowRunGroupStateLabel(state: string): string;

export function githubStandaloneRunBlockMessageId(runId: number, channelId: string): string;

export function githubCommitRunBlockMessageId(repository: string, commitSha: string, channelId: string): string;

export function normalizeGitHubWorkflowRunName(name: string): string;

export function githubPullRequestFactOfJson(metadataJson: string): string | undefined;

export function formatGitHubPullRequestStatusBody(fact: MbtGitHubPullRequestStatusFact): string;

export function githubPullRequestStatusLabel(state: string, reviewState: string | undefined, releaseLabel: string | undefined, pendingCount: number): string;

export function githubPullRequestBlockMessageId(repository: string, number: number, channelId: string): string;

export function googleIdentityScopes(): string[];

export function connectorFixSettled(remedyKind: string, remedyField: string | undefined, hasConnection: boolean, status: string, lastCheckedAt: string | undefined, hasCredentialFields: boolean, credentialFields: readonly string[], askedAt: string): boolean;

export function settingAddressFixJson(address: string): string | undefined;

export function settingAddress(providerId: string, remedyKind: string, remedyField: string | undefined): string;

export function connectorReceiptFixesOfJson(metadataJson: string): string;

export function proposedValueJson(rawJson: string): string | undefined;

export function proposedValueStr(value: string): string | undefined;

export function connectorReceiptPreview(preview: string): string | undefined;

export function parseConnectorReceipt(body: string): readonly MbtConnectorReceiptEntry[] | undefined;

export function connectorReceiptBody(lines: readonly string[]): string;

export function appResultRetentionNotice(appId: string): string | undefined;

export function appResultRetentionDays(appId: string): number | undefined;

export function connectorReceiptMessageId(executionMessageId: string, appId: string): string;

export function flushSpacePageFeedPendingWakeJson(existingMetadataJson: string, at: string, hasCooldownMs: boolean, cooldownMs: number): MbtSpacePageFlushResult;

export function flushSpaceFlowFeedPendingWakeJson(existingMetadataJson: string, at: string, hasCooldownMs: boolean, cooldownMs: number): MbtSpaceFlowFlushResult;

export function mergeSpacePageFeedFactJson(existingMetadataJson: string, inputJson: string): MbtSpacePageMergeResult;

export function mergeSpaceFlowFeedFactJson(existingMetadataJson: string, inputJson: string): MbtSpaceFlowMergeResult;

export function formatSpacePageFeedBody(fact: MbtSpacePageFeedFact): string;

export function formatSpaceFlowFeedBody(fact: MbtSpaceFlowFeedFact): string;

export function spacePageFeedBlockFold(fact: MbtSpacePageFeedFact): MbtBlockFold;

export function spaceFlowFeedBlockFold(fact: MbtSpaceFlowFeedFact): MbtBlockFold;

export function isSpaceLiveSourceMetadataJson(metadataJson: string): boolean;

export function spacePageFeedFactOfJson(metadataJson: string): MbtSpacePageFeedFact | undefined;

export function spaceFlowFeedFactOfJson(metadataJson: string): MbtSpaceFlowFeedFact | undefined;

export function decideSpaceFeedWake(previousLastWokeAt: string | undefined, previousPendingWakeSince: string | undefined, at: string, urgent: boolean, cooldownMs: number): MbtWakeDecision;

export function allowsSpaceFlowFanoutEdge(sourceChannelId: string, sourceChannelMode: string, sourceIsSubscriber: boolean, targetChannelId: string): boolean;

export function legacySpaceFlowFeedMessageId(channelId: string): string;

export function spacePageFeedMessageId(channelId: string): string;

export function spaceFlowFeedMessageId(channelId: string): string;

export function legacyConnectorEventCard(senderId: string | undefined, providerName: string | undefined, body: string): MbtEventCard | undefined;

export function legacyConnectorEventFactIdentity(senderId: string | undefined, providerName: string | undefined, body: string): MbtFactIdentity | undefined;

export function genericConnectorEventCard(providerId: string | undefined, providerName: string | undefined, providerLabel: string, feature: string | undefined, title: string, url: string | undefined, details: readonly string[], excerpt: string | undefined): MbtEventCard;

export function appStoreConnectEventCard(input: MbtAppStoreCardInput): MbtEventCard;

export function mergeAgentInstancePresentationJson(currentJson: string, updateJson: string, nowIso: string): string | undefined;

export function compactAgentInstancePresentationForHibernationJson(presentationJson: string): string | undefined;

export function agentMessagePresentationJson(presentationJson: string): string | undefined;

export function initialAgentInstancePresentationJson(messageJson: string, runMetadataJson: string, hasWorkspace: boolean, workspaceJson: string): string | undefined;

export function sanitizeAgentInstancePresentationJson(valueJson: string): string | undefined;

export function normalizeAgentInstanceDurablePresentationJson(inputJson: string): string;

export function agentModelLabel(model: string, hasModels: boolean, models: readonly MbtModelLabelEntry[], existingLabel: string | undefined): string;

export function agentRuntimePresentationJson(rawJson: string): string | undefined;

export function extractLiveOverviewDigest(blocks: readonly RawLiveOverviewSourceBlock[], fallback_updated_at: string): RawLiveOverviewDigest | undefined;

export function extractLiveOverviewDocumentBlocks(blocks: readonly RawLiveOverviewSourceBlock[], fallback_updated_at: string): RawLiveOverviewDocumentBlock[];

export function isLiveOverviewChannel(has_channel: boolean, channel_id: string, created_by: string, bound_channel_id: string): boolean;

export function extractParagraphExcerptFromMd(markdown: string, root: RawMdNode, has_char_offset: boolean, char_offset: number): string | undefined;

export function normalizeCursorAnchorExcerpt(text: string): string | undefined;

export function mdTreeToPageAst(markdown: string, root: RawMdNode, include_spans: boolean, collect_source_events: boolean): PageAstBuildResult;

export function normalizeLineEndings(markdown: string): string;

export function canBuildPlainParagraphFast(markdown: string): boolean;

export function parsePageCoWriteReplyJson(raw_json: string): RawCoWriteReply | undefined;

export function coWriteParserFinish(state: CoWriteParserState): CoWriteStepResult;

export function coWriteParserPush(state: CoWriteParserState, text: string): CoWriteStepResult;

export function coWriteParserInit(): CoWriteParserState;

export function parseMathMarkdownSource(source: string, block_context: boolean): RawParsedMath | undefined;

export function standaloneDisplayMathTex(raw: string, value: string): string | undefined;

export function finalizeMathFlow(parts: readonly string[], is_multi_line: boolean): MathFlowFinalized;

export function mathTextStep(st: MathTokenState, code: number): number;

export function mathTextInit(): MathTokenState;

export function mathTextPrevious(code: number): boolean;

export function mathCloseFenceStep(st: MathTokenState, code: number): number;

export function mathCloseFenceInit(): MathTokenState;

export function mathFlowStep(st: MathTokenState, code: number): number;

export function mathFlowInit(is_interrupt: boolean): MathTokenState;

export function parseNotionExportEntries(entries: readonly MbtExportFileEntry[], default_workspace_name: string): MbtParsedNotionExport;

export function rewriteNotionMarkdownLinksCore(markdown: string, current_path: string, export_path_entries: readonly MbtKeyValue[], notion_id_entries: readonly MbtKeyValue[], title_by_page_id_entries: readonly MbtKeyValue[]): MbtLinkRewriteResult;

export function normalizeNotionPosixPath(path: string): string;

export function cleanNotionExportMarkdown(markdown: string): string;

export function csvToMarkdownTable(csv: string, row_page_ids: readonly MbtKeyValue[], max_rows: number): MbtCsvTableResult;

export function parseCsvRows(input: string): readonly string[][];

export function planNotionMigrationTreeSync(items: readonly MbtMigrationTreeNodeInput[], existing_page_count: number, max_pages: number, parent_depth: number, max_depth: number, wrap_in_root_title: string | undefined, wrap_source_key: string | undefined): MbtMigrationTreePlan;

export function safeNotionPageTitle(title: string | undefined, fallback: string): string;

export function stripNotionIdSuffix(raw_segment: string): MbtNotionIdSuffix;

export function notionMigrationSpaceSeed(owner_user_id: string, import_key: string): string;

export function notionMigratedPageSeed(space_id: string, source_key: string): string;

export function extractNotionIdFromUrl(url: string): string | undefined;

export function normalizeNotionId(raw: string): string | undefined;

export function notionBlocksToMarkdownJson(blocks_json: string, parent_notion_id: string, notion_id_entries: readonly MbtKeyValue[]): MbtBlocksRenderResult;

export function notionDatabaseToMarkdownJson(database_json: string, rows_json: string, notion_id_entries: readonly MbtKeyValue[]): string;

export function notionPagePropertiesToMarkdownJson(page_json: string, notion_id_entries: readonly MbtKeyValue[]): string;

export function formatNotionPropertyValueJson(prop_json: string, notion_id_entries: readonly MbtKeyValue[]): string;

export function notionRichTextToMarkdownJson(items_json: string, notion_id_entries: readonly MbtKeyValue[]): string;

export function notionRichTextPlainJson(items_json: string): string;

export function notionObjectTitleJson(obj_json: string): string;

export function isDuplicatedFullPageCorruptionMbt(base: string, live: string): boolean;

export function isSha256HexMbt(s: string): boolean;

export function parseHashDotExtMbt(file: string): RawPageMedia | undefined;

export function extractSchemeHashFilesMbt(markdown: string, scheme: string): string[];

export function pageFileReferenceMbt(scheme: string, content_hash: string, mime_type: string, filename: string, ext_from_mime_helper: string): string | undefined;

export function pageFileEntryMbt(file: string): RawPageFileAttachment | undefined;

export function extractGitHubFileRawLinksMbt(markdown: string): string[];

export function validateGitHubFileRefMbt(owner: string, repo: string, path_parts: readonly string[], ref_name: string | undefined): RawGitHubFileRef | undefined;

export function pageReferenceSpansMbt(text: string): RawPageReferenceSpan[];

export function pageReferenceTokenMbt(page_id: string, block_id: string): string;

export function pageReferencesInMbt(body: string): string[];

export function pageEditGlimpsesMbt(before: string, after: string): RawPageEditGlimpse[];

export function topicsAlikeMbt(a_topic: string, b_topic: string): boolean;

export function leadTopicMbt(text: string): string;

export function pageEditWindowMbt(a: readonly string[], b: readonly string[]): RawPageEditWindow;

export function pageChangeGistMbt(before: string, after: string): RawPageChangeGist;

export function pageLineDiffMbt(before: string, after: string): RawPageLineDiffPart[];

export function mergePageConvergingMbt(base: string, ours: string, theirs: string, prefer_ours: boolean): RawPageConvergingMergeResult;

export function mergePageWordsMbt(base: string, ours: string, theirs: string, prefer_mode: number): RawPageMergeResult;

export function mergePageTextMbt(base: string, ours: string, theirs: string): RawPageMergeResult;

export function pageChangedBlocksMbt(before: string, after: string): string[];

export function pageBlockAtMbt(markdown: string, offset: number): string;

export function replacePageSectionAtMbt(markdown: string, sec_start: number, sec_end: number, tail_start_in_slice: number, text: string): string;

export function pageOutlineMbt(markdown: string): RawPageOutlineEntry[];

export function pageSectionMbt(markdown: string, id: string): RawPageSection | undefined;

export function pageRemovedSectionsMbt(before: string, after: string): string[];

export function pageBlocksMbt(markdown: string): RawPageBlock[];

export function sanitizePageTitleMbt(raw: string, stripped: string): string | undefined;

export function pageTitleLineMbt(markdown: string): RawPageTitleLine | undefined;

export function pageHeadingSlugMbt(text: string): string;

export function markdownLinesMbt(markdown: string): RawMarkdownLine[];

export function finishRichDiffReconcileJsonMbt(plan_json: string, allow_rewrite_pairing: boolean): string;

export function extractRichDiffRawJsonMbt(diff_doc_json: string, before_md: string, after_md: string): RawRichDiffPlan;

export function extractDiffSectionsJsonMbt(content_json: string): RawPageDocDiffSection[];

export function finalizeWordMergeJsonMbt(was_json: string, is_json: string, bridge_span_indices: readonly number[], bridge_decisions: readonly boolean[]): RawFinalizedWordMerge | undefined;

export function prepareWordMergeJsonMbt(was_json: string, is_json: string): RawPreparedWordMerge;

export function alignFromScoresMbt(removed_len: number, added_len: number, scores: readonly number[]): RawAlignPair[];

export function sharedWordsStatsJsonMbt(was_json: string, is_json: string): RawSharedWordsStats;

export function diffKeyIndicesMbt(old_keys: readonly string[], new_keys: readonly string[]): RawDiffKeyHunk[];

export function pageDiffNodePlainTextJsonMbt(node_json: string, include_deleted: boolean): string;

export function nornMatchSelectedPartsMbt(parts: readonly string[], option_values: readonly string[], option_labels: readonly string[]): string[];

export function nornInferSelectedSingleMbt(answer_text: string, option_values: readonly string[], option_labels: readonly string[]): string | undefined;

export function nornFormAnswersPlanMbt(answer_text: string, questions: readonly RawNornFormQuestionKey[], explicit_keys: readonly string[], explicit_vals: readonly readonly string[][]): RawNornFormAnswerPlanEntry[];

export function parseNornRequestCardMetadataJsonMbt(raw_json: string): string | undefined;

export function parseNornRequestResolutionJsonMbt(raw_json: string): string | undefined;

export function parseNornCardPresentationMbt(source: string): string | undefined;

export function serializeNornCardPresentationJsonMbt(raw_json: string): string | undefined;

export function normalizeNornCardPresentationJsonMbt(raw_json: string): string | undefined;

export function nornOptionFinalizeMbt(value: string, label: string, has_eq: boolean, description: string | undefined, recommended: boolean, label_rec_matched: boolean, label_rec_text: string): RawNornOption | undefined;

export function nornOptionSplitPartsMbt(text: string, recommended: boolean): RawNornOptionSplit;

export function nornOptionStripLeadingMbt(raw: string): RawNornOptionLeading | undefined;

export function parseCrystallizeRequestJsonMbt(raw_json: string, disallow_self: boolean, allow_channel_id: boolean): string | undefined;

export function classifyCrystallizeTargetMbt(has_raw: boolean, raw_to: string): RawClassifiedCrystallizeTarget;

export function formatPageDiscussionResolveMessageMbt(page_id: string, block_id: string, quote: string, link_id: string, resolver_agent_name: string, note: string): string;

export function formatPageCommentResolveMessageMbt(page_id: string, block_id: string, quote: string, comment_id: string, body: string, reply_authors: readonly string[], reply_bodies: readonly string[], resolver_agent_name: string, note: string): string;

export function formatChannelCommentResolveMessageMbt(comment_message_id: string, target_message_id: string, quote: string, resolver_agent_name: string, note: string): string;

export function selectPageDiscussionResolverMbt(candidates: readonly RawResolverCandidate[], listed: readonly RawListedAgent[], exclude_instance_id: string): string | undefined;

export function selectCommentResolverAgentMbt(candidates: readonly RawResolverCandidate[], thread_messages: readonly RawCommentAuthor[], has_target: boolean, target_sender_kind: string, target_sender_instance_id: string, target_author: string, exclude_instance_id: string): string | undefined;

export function parseChannelInlineCommentUpdateRequestJsonMbt(raw_json: string): string | undefined;

export function parseChannelInlineCommentReplyRequestJsonMbt(raw_json: string): string | undefined;

export function parseChannelInlineCommentCreateRequestJsonMbt(raw_json: string): string | undefined;

export function prepareCommentReplyOrderMbt(a_id: string, a_writing: boolean, a_has_seq: boolean, a_seq: number, a_has_time: boolean, a_time_ms: number, b_id: string, b_writing: boolean, b_has_seq: boolean, b_seq: number, b_has_time: boolean, b_time_ms: number): RawCommentReplyOrderInput;

export function withInlineCommentAnchorMbt(raw_body: string, has_quote: boolean, quote: string, has_range: boolean, range_start: number, range_end: number, clear_range: boolean): string;

export function withInlineCommentStatusMbt(raw_body: string, status: string): string;

export function formatInlineCommentBlockMbt(target_message_id: string, quote: string, has_range: boolean, range_start: number, range_end: number, status: string, content: string): string;

export function parseInlineCommentBlockMbt(body: string): RawParsedInlineComment | undefined;

export function sanitizeInlineCommentQuoteMbt(raw: string): string;

export function shouldAbsorbSmallHeadMbt(absorb_flag: boolean, start_index: number, floor_index: number, initial_start: number, target_visible: number, full_visible: number): boolean;

export function absorbConnectorStretchStartMbt(entries: readonly RawFoldClassifiedEntry[], start_index: number, floor_index: number): number;

export function foldWindowBoundsMbt(total_len: number, target_visible: number, has_min_raw: boolean, min_raw: number, has_max_raw: boolean, max_raw: number): RawFoldWindowBounds;

export function countFoldVisibleRowsMbt(base_row_count: number, pending_traces: readonly RawPendingFoldTrace[], is_unanchored: readonly boolean[]): number;

export function projectFoldSliceMbt(entries: readonly RawFoldClassifiedEntry[], start_index: number): RawFoldSliceProjection;

export function classifyFoldableHistoryRowMbt(input: RawFoldRowInput): string;

export function explicitSubjectMbt(activity_subject: string, meta_subject: string, after_id: string, parent_id: string): RawExplicitSubject;

export function actorKeyMbt(sender_kind: string, identity_id: string, instance_id: string): string | undefined;

export function visibleOwnedPrivateConnectorResultIdsMbt(messages: readonly RawOwnedPrivateConnectorMsg[], owner_user_id: string, has_max_ids: boolean, max_ids: number): string[];

export function commonAffixLengths(before: string, after: string): CommonAffixResult;

export function workingPresenceFromLiveFrameJson(frame_json: string, has_fallback_since: boolean, fallback_since: number, actor_name: string | undefined, verb: string, active: boolean, slot: string): string;

export function workingPresenceFromRuntimeWaitingJson(actor_json: string, waiting_json: string, options_json: string): string;

export function parseWorkingPresenceRecordJson(raw_json: string): string | undefined;

export function parseWorkingPresenceInputJson(raw_json: string): string | undefined;

export function workingPresenceActorKey(kind: string, id: string): string;

export function scanShareShortLinkCandidates(text: string, kind: string): ShareCandidateSpan[];

export function parsePublicShareSegment(raw_segment: string): ParsedPublicShareSegment | undefined;

export function formatPublicShareSegment(public_id: string, normalized_slug: string | undefined): string;

export function slugHasAsciiLetter(slug: string): boolean;

export function canDerivePublicSlugFromTitle(title: string): boolean;

export function collapsePublicSlugFromNfkd(nfkd: string): string;

export function isValidPublicShareIdJson(raw_json: string): boolean;

export function planPageDocHunksFlat(raw_hunks_flat: readonly number[], now_pos: readonly number[], now_size: readonly number[], prefix_pos: number, max_hunks: number): number[];

export function pageDocBuildWordHunkChangesJson(a_texts: readonly string[], b_texts: readonly string[], b_froms: readonly number[], b_tos: readonly number[], b_seps: readonly boolean[], merged_hunks_flat: readonly number[]): string;

export function pageDocMergeWordHunksFlat(raw_hunks_flat: readonly number[], prefix: number, b_sep: readonly boolean[], b_texts: readonly string[]): number[];

export function pageDocTrimCommonStringSpan(a: readonly string[], b: readonly string[]): CommonAffixResult;

export function pageDocRemovedTextFromTokens(texts: readonly string[]): string;

export function pageDocBlockAtIndex(positions: readonly number[], pos: number): number;

export function canSerializeTopLevelBlocksIndependently(type_names: readonly string[]): boolean;

export function pageDocPreprocessUnescapeLines(lines: readonly string[]): UnescapePreprocessResult;

export function pageDocSpanStarts(lines: readonly string[], run_start: number, run_end: number): number[];

export function pageDocRunAllowsLocal(lines: readonly string[], start: number, end: number): boolean;

export function pageDocBlockKey(line: string): string;

export function pageDocIsMarkupEscapeAt(line: string, at: number): boolean;

export function pageDocDropAllUnprotectedEscapes(line: string): string;

export function pageDocDropPlainEscapes(line: string): string;

export function pageDocIsOffsetProtected(spans_flat: readonly number[], offset: number): boolean;

export function pageDocProtectedInlineSpansFlat(line: string): number[];

export function pageDocLineRunsFlat(lines: readonly string[]): number[];

export function planPreserveLiveEmptyParagraphs(before_empty: readonly boolean[], target_empty: readonly boolean[], before_keys: readonly string[], target_keys: readonly string[]): number[];

export function computePageSourceTextSpans(source: string, node_type: string, start_pos: number, end_pos: number, text: string, fenced: boolean, decoded_refs_json: string): number[];

export function pageDocOriginalOffsets(markdown: string): number[];

export function measurePageWriteBudgetFromSizesJson(before_page_chars: number, after_page_chars: number, before_sections_json: string, after_sections_json: string): string;

export function pageProseLengthInRangeFromBlocksJson(blocks_json: string, norm_len: number, start: number, end: number): number;

export function listPageNornRunNamesFromBlocksJson(blocks_json: string): string[];

export function normalizePageMarkdownLf(markdown: string): string;

export function splitPageMarkdownToBlocksJson(normalized: string, children_json: string, sections_json: string): string;

export function literalMentionSourceOffsetsJson(raw: string, rendered: string, decoded_refs_json: string): string | undefined;

export function resolveAstCloseBoundaryPos(body: string, end: number, close_keys: readonly number[], close_vals: readonly number[]): number;

export function resolveAstOpenBoundaryPos(body: string, start: number, open_keys: readonly number[], open_vals: readonly number[]): number;

export function isOperationalMentionStart(start: number, range_starts: readonly number[], range_ends: readonly number[]): boolean;

export function extractOperationalContextFromAstJson(body: string, ast_json: string, launch_ranges_json: string): string;

export function mergeLaunchRangesOnlyJson(launch_ranges_json: string): string;

export function canHaveMarkdownLiteralOrEmphasis(body: string): boolean;

export function normalizeHubOpenTimingsUsJson(timings_json: string): number[];

export function compileChannelLoadPlanDagJson(plan_name: string, spec_json: string, options_json: string): CompiledLoadPlanResult;

export function scanInsertPlacementBounds(ordered_json: string, target_index: number, target_pos: string | undefined, subtree_parent_id: string | undefined, excluded: readonly string[], lo_position_override: string | undefined): BlockPlacementScanResult;

export function findInsertPlacementTarget(ordered_json: string, target_id: string, excluded: readonly string[]): BlockPlacementInsertTarget;

export function resolveAppendPlacementJson(ordered_json: string, excluded: readonly string[]): string;

export function compareBlockOrderCore(pos_a: string | undefined, pos_b: string | undefined, id_a: string, id_b: string, writing_a: boolean, writing_b: boolean, has_ms_a: boolean, ms_a: number, has_ms_b: boolean, ms_b: number): number;

export function effectiveBlockPosition(position: string | undefined, has_seq: boolean, seq: number): string | undefined;

export function buildAttentionDiffEventsJson(prev_json: string, next_json: string, next_at: number, diff_kind: string): string;

export function finalizeAttentionLocusJson(prev_json: string, input_json: string, prepared_json: string, emit_verb: string, since: number, keep_waiting_on: boolean, char_span_mode: string): string;

export function prepareAttentionStepJson(prev_json: string, input_json: string): string;

export function locusToWorkingPresenceRecordJson(locus_json: string): string;

export function sameAttentionLocusJson(a_json: string, b_json: string): boolean;

export function plainPreviewText(source: string): string;

export function inlinePreviewSegmentsCore(source: string): RawPreviewSegment[];

export function compactMessageBodyPreviewPlain(body: string): string;

export function finalizeLabeledPreview(labeled: string): string;

export function prepareBodyForPreviewLabel(body: string): string;

export function stripCommentHeaderForPreview(body: string): string;

export function parseNornMessageProgramIdCore(programId: string): NornMessageProgramRef;

export function nornMessageProgramId(messageId: string, blockIndex: number): string;

export function parseNornRunBlock(info: string): RawNornNamedBlock | undefined;

export function parseNornFactsBlock(info: string): RawNornFactsBlock | undefined;

export function parseNornLibBlock(info: string): RawNornNamedBlock | undefined;

export function isSupportedNornEdition(edition: string): boolean;

export function computePageBriefingWindow(now: number, key: string): PageBriefingWindowRange;

export function computePageAuthorColor(kind: string, id: string): string;

export function formatPageAuthorLabel(label: string, client_id: string | undefined, app_name: string | undefined): string;

export function isSpaceDreamProposalKind(kind: string): boolean;

export function spaceDreamProposalKinds(): string[];

export function isSpaceDreamSeverity(severity: string): boolean;

export function spaceDreamSeverities(): string[];

export function isSpaceDreamFindingKind(kind: string): boolean;

export function spaceDreamFindingKinds(): string[];

export function isPageCursorTrailScope(scope: string): boolean;

export function pageCursorTrailScopes(): string[];

export function isPageCursorTrailVerb(verb: string): boolean;

export function pageCursorTrailVerbs(): string[];

export function pageBriefingWindowSpecs(): PageBriefingWindowSpec[];

export function isPageBriefingTone(tone: string): boolean;

export function pageBriefingTones(): string[];

export function isPageResultKind(kind: string): boolean;

export function pageResultKinds(): string[];

export function spaceDreamChannelTitle(): string;

export function spaceDreamChannelCreatedBy(): string;

export function maxMessageNornPrograms(): number;

export function pageDocumentFragment(): string;

export function pageBriefingMaxDays(): number;

export function isWithinPageBodySafetyCeiling(utf8_byte_length: number): boolean;

export function pageBodySafetyMaxBytes(): number;

export function pageBodySafetyMaxMib(): number;

export function pmLogExcerptResultProblemJson(raw: string): string | undefined;

export function pmLogExcerptRequestIdValid(id: string): boolean;

export function pmSupportHandoffRequestProblemJson(raw: string): string | undefined;

export function pmCanCarrySignupSourceOnReturn(pathname: string): boolean;

export function pmHasExplicitSignupSource(host: string, refTag: string | undefined, utmSource: string | undefined, utmMedium: string | undefined, utmCampaign: string | undefined, utmContent: string | undefined, paidClick: string | undefined): boolean;

export function pmIsOwnSignupSourceHost(host: string): boolean;

export function pmNormalizeSignupPaidClick(value: string | undefined): string | undefined;

export function pmNormalizeSignupSourceUtm(value: string | undefined): string | undefined;

export function pmNormalizeSignupSourceRef(value: string | undefined): string | undefined;

export function pmNormalizeSignupSourceHost(value: string | undefined): string | undefined;

export function pmDiagnosticsDecision(build: string, hasConsent: boolean, accountRegime: string, requestRegime: string, hasChoice: boolean, choice: string, consentAgeMs: number, privacySignal: boolean): DiagnosticsDecision;

export function pmDiagnosticsRegimeForCountry(country: string | undefined): string;

export function pmMessagePositionBetween(lo: string, hi: string, maxLength: number): PositionBetweenResult;

export function pmCompareMessagePosition(leftPosition: string, leftMessageId: string, rightPosition: string, rightMessageId: string): number;

export function pmCompareBytewise(left: string, right: string): number;

export function pmIsValidMessagePosition(value: string): boolean;

export function pmHumanAvatarBytesMatchMimeType(bytes: Uint8Array, mimeType: string): boolean;

export function pmIsHumanAvatarObjectPath(value: string): boolean;

export function pmHumanAvatarObjectKey(userId: string, contentHash: string, mimeType: string): string;

export function pmHumanAvatarMimeTypeForObjectKey(key: string): string | undefined;

export function pmHumanAvatarExtension(mimeType: string): string;

export function pmHumanAvatarMimeType(value: string | undefined): string | undefined;

export function pmHumanHandleMintCandidates(displayName: string | undefined, userId: string): string[];

export function pmIsPlaceholderHumanName(displayName: string | undefined, userId: string): boolean;

export function pmHumanHandleShortCode(userId: string): string | undefined;

export function pmNeutralHumanIdentity(shortCode: string): NeutralHumanIdentity | undefined;

export function pmSuggestHumanHandle(displayName: string | undefined): string | undefined;

export function pmIsUnusableHumanIdentitySource(displayName: string | undefined): boolean;

export function pmHumanDisplayNameRefusal(value: string | undefined): string | undefined;

export function pmHumanHandleRefusal(value: string | undefined): string | undefined;

export function pmIsReservedHumanHandle(handle: string): boolean;

export function pmCanonicalHumanHandle(handle: string): string;

export function tailAuthoritySqlInList(values: readonly string[]): string;

export function tailHumanParseBrowserReadAnswerJson(value_json: string): string | undefined;

export function tailAdminNumericLimitJson(kind: string, value_json: string): number;

export function tailHarnessActionAvailableJson(management_json: string, action: string): boolean;

export function tailNotionSpliceAssetRewrites(markdown: string, starts: readonly number[], ends: readonly number[], replacements: readonly string[]): string;

export function tailCommentSelectPageDiscussionResolverJson(instances_json: string, listed_json: string, exclude_id: string): string | undefined;

export function tailCommentSelectResolverJson(instances_json: string, thread_json: string, target_json: string, exclude_id: string): string | undefined;

export function tailCborMakePrimitiveNode(kind: number, bool_val: boolean, num_val: number, str_val: string, int_val: number): CborNode;

export function tailCborParseArrayIndex(key: string): number;

export function tailCborApplicationTagsJson(): string;

export function tailMathPlanStandalonePromotionsJson(tree_json: string): string;

export function tailMathInlineTexFromRaw(raw: string): string;

export function tailMathTokenName(op: number): string;

export function tailPageDocPlanPreserveEmptyChecked(before_empty: readonly boolean[], target_empty: readonly boolean[], before_keys: readonly string[], target_keys: readonly string[]): number[];

export function tailPageDocPlanCarryTokenCopies(a_from: readonly number[], a_to: readonly number[], b_from: readonly number[], hunks_flat: readonly number[]): number[];

export function tailPageDocPlanCarryUnitCopies(old_unit_pos: readonly number[], old_unit_sizes: readonly number[], now_unit_pos: readonly number[], hunks_flat: readonly number[], prefix: number): number[];

export function tailPageDocOffsetChangesJson(changes_json: string, delta: number): string;

export function tailPageDocMapSourceSpans(doc_size: number, inline_pos: readonly number[], inline_sizes: readonly number[], raw_spans: readonly number[], has_crlf: boolean, orig_offsets: readonly number[]): MbtSourceSpanArrays;

export function tailPageDocNumberHeadings(bases: readonly string[], titles: readonly string[], depths: readonly number[], positions: readonly number[]): MbtPageDocBlock[];

export function tailPageDocChangedBlockSections(before: string, after: string): MbtChangedSectionPair[];

export function tailPageDocPmToMdastJson(pm_json: string): string;

export function tailCollabClassifySummonHead(body: string, summon_start: number, summon_text: string, is_condition: boolean, has_cond_end: boolean, cond_end: number): MbtSummonHeadInfo;

export function tailCollabScanBoundDeclarationHeads(body: string): MbtBoundDeclHead[];

export function tailCollabAssembleWrittenCommands(markdown: string, raw_kinds: readonly string[], raw_key_prefixes: readonly string[], raw_starts: readonly number[], raw_ends: readonly number[], raw_dedup_against_prior: readonly boolean[], lines: readonly string[], collab_spans: readonly MbtCollabFenceSpan[], norn_spans: readonly MbtCollabFenceSpan[]): MbtWrittenCommand[];

export function tailCollabFinalizeBirthplaceDeltaJson(born_instances_json: string, preps: readonly MbtBirthplacePrepItem[], reconcile_actions: readonly string[], allow_new_launches: readonly boolean[]): string;

export function tailCollabPrepareBirthplaceDelta(born_instances_json: string, prev_bound_json: string, next_bound_json: string, prev_unbound_json: string, next_unbound_json: string): MbtBirthplacePrepItem[];

export function tailCollabFinalizeReconcileJson(baseline_json: string, prev_declared_json: string | undefined, removable_ordinals: readonly number[], stop_transitions: readonly string[], next_json: string, next_transitions: readonly string[], preps: readonly MbtCollabTransitionPrep[], dedup_prev_spawns: boolean): string;

export function tailCollabPrepareReconcileTransitions(baseline_json: string, prev_declared_json: string | undefined, next_json: string): MbtCollabTransitionPrep[];

export function tailCollabFactsFromInstancesJson(instances_json: string, machines_json: string): string;

export function tailCollabFactsFromPresenceJson(presence_json: string, machines_json: string): string;

export function tailCollabFormatDeclarationJson(facts_json: string): string;

export function tailCollabParseReconcileDeclarationJson(text: string, scope: string, allowed_fields: readonly string[]): string;

export function tailCollabParseDeclarationJson(text: string): string;

export function tailQuotaProbeRebuildMergedWindowJson(window_json: string, used_percent: number, refused: boolean): string;

export function tailQuotaProbeAssembleRecordWithWindowsJson(observed_at: string, windows_json: string, scoped_json: string | undefined, account_json: string | undefined, quota_account_json: string | undefined, expires_at: string | undefined): string | undefined;

export function tailQuotaProbeBuildUsageForWindowsJson(observed_at: string, windows_json: string, scoped_json: string | undefined, quota_account_json: string | undefined): string;

export function tailQuotaProbeApplyRefusalUpdateJson(record_json: string, target_is_account: boolean, target_index: number): MbtRefusalWindowsUpdate;

export function tailQuotaProbeResolveRefusalTarget(mode: string, summary: MbtRefusalAttributionSummary): MbtRefusalTarget;

export function tailQuotaProbeExtractTargetHarness(target_id: string): string;

export function tailQuotaProbeAccountPartExpiry(account_expires_at: string | undefined, observed_at_ms: number): string;

export function tailQuotaProbeBuildRecordJson(row_json: string, observed_ms: number, now: number, account_json: string | undefined, scoped_expires_at: string | undefined, quota_account_json: string | undefined): string | undefined;

export function tailQuotaProbeIsVerdictOnly(row_json: string, account_allowed_is_true: boolean, has_balance: boolean): boolean;

export function tailQuotaProbeUsageWindowsJson(windows_json: string): string;

export function tailRoutingFormatProviderObservationJson(value: number, observed: number, expires: number): string;

export function tailRoutingFormatMaxExpiryIso(expires_list: readonly number[]): string | undefined;

export function tailRoutingEvaluateWindowlessFallbackJson(has_quota_usages_non_empty: boolean, observed: number, now: number, has_allowed: boolean, allowed: boolean, has_balance: boolean, balance_exhausted: boolean, exhausted_unitless: boolean, is_windowless: boolean): string | undefined;

export function tailRoutingModelCatalogObservationJson(cleaned_json: string, has_at: boolean, at_ms: number, now: number): string | undefined;

export function tailRoutingVisibleChoiceIndices(rows_json: string): number[];

export function tailRoutingBuildHarnessLabelEntries(presets_json: string): MbtHarnessLabelEntry[];

export function tailPageMdResolveBlockId(cleaned_fragment: string, is_section: boolean, target_slug: string, target_occurrence: number, outline_ids: readonly string[], raw_slugs: readonly string[], raw_occurrences: readonly number[], plain_slugs: readonly string[], plain_occurrences: readonly number[], all_block_ids: readonly string[]): string;

export function tailPageMdMediaRefId(prefix: string, owner_id: string, content_hash: string): string;

export function tailPageMdFileReferences(markdown: string, scheme: string): string[];

export function tailPageMdParseSchemeFile(src: string, scheme: string): RawPageFileAttachment | undefined;

export function tailPageMdMediaReferences(markdown: string, scheme: string, media_types: readonly MbtTailKv[]): string[];

export function tailPageMdMediaReference(scheme: string, content_hash: string, extension: string | undefined, media_types: readonly MbtTailKv[]): string | undefined;

export function tailPageMdParseSchemeMedia(src: string, scheme: string, media_types: readonly MbtTailKv[]): MbtTailPageMedia | undefined;

export function tailPageMdMediaFile(file: string, media_types: readonly MbtTailKv[]): MbtTailPageMedia | undefined;

export function tailPageMdGitHubFileReferences(markdown: string): string[];

export function tailPageMdGitHubFileFromUrlParts(protocol: string, hostname: string, trimmed_pathname: string): MbtTailGitHubFileRef | undefined;

export function tailPageMdGitHubFileUrl(repository: string, path: string, ref_name: string | undefined): string;

export function tailPageMdGitHubFileReferenceHref(repository: string, path: string, ref_name: string | undefined): string;

export function tailPageMdParseGitHubFileReference(href: string): MbtTailGitHubFileRef | undefined;

export function tailRoutesExpandTemplate(api: string, template: string, args: readonly string[]): string;

export function tailRoutesMaterializeStatic(api: string, entry: MbtRouteDescriptor): string;

export function tailRoutesWebProxyExtraCatalog(): MbtRouteDescriptor[];

export function tailRoutesHubExtraCatalog(): MbtRouteDescriptor[];

export function tailRoutesSharedCatalog(): MbtRouteDescriptor[];

export function serverErrorReportJson(event_json: string): string;

export function clientErrorReportJson(event_json: string, original_code: string | undefined): string | undefined;

export function scrubDiagnosticText(text: string): string;

export function redactAppShellLocation(location: string): string;

export function isCodeIdentifierListJson(raw_json: string): boolean;

export function agentInstanceContractConstants(): AgentInstanceContractConstants;

export function machineDaemonContractConstants(): MachineDaemonContractConstants;

export function parseHumanWorkspaceResourceChangedMessageJson(raw_json: string): string | undefined;

export function parseHumanChannelCatalogChangedMessageJson(raw_json: string): string | undefined;

export function parseHumanTraceAccessServerMessageJson(raw_json: string): string | undefined;

export function parseTraceAccessGrantJson(raw_json: string): string | undefined;

export function parseBrowserReadAnswerJson(raw_json: string): string | undefined;

export function agentInstanceCommandCompletionSchemaJson(): string;

export function mentionCommandCompletionSchemaJson(): string;

export function parseSecretAccessRequestCardJson(raw_json: string): string | undefined;

export function parseSecretRequestCardJson(raw_json: string): string | undefined;

export function isSpaceSecretAccessJson(raw_json: string): boolean;

export function isRunStatusJson(raw_json: string): boolean;

export function isTerminalRunStatusJson(raw_json: string): boolean;

export function isActiveRunStatusJson(raw_json: string): boolean;

export function formatAgentTurnFailureNoticeBody(agent_name: string, safe_detail: string, status_lines: readonly string[]): string;

export function boundAgentTurnFailureDetail(detail: string | undefined): string;

export function agentUsageLimitFromError(error: string | undefined): UsageLimitResult;

export function isScopedBillingRefusalError(error: string | undefined): boolean;

export function isAccountBillingRefusalError(error: string | undefined): boolean;

export function isHarnessCredentialRefusalError(error: string | undefined): boolean;

export function isAgentUsageLimitLifecycle(layer: string | undefined, status: string | undefined, reason: string | undefined): boolean;

export function isAgentTurnFailureLifecycle(layer: string | undefined, status: string | undefined, reason: string | undefined): boolean;

export function isChannelResidentInstanceJson(raw_json: string): boolean;

export function isAgentInstanceOfflineReasonJson(raw_json: string): boolean;

export function isAddressableAgentInstanceJson(raw_json: string): boolean;

export function isAgentInstanceRestJson(raw_json: string): boolean;

export function isAgentStatusJson(raw_json: string): boolean;

export function isLiveAgentStatusJson(raw_json: string): boolean;

export function agentAvatarUrlFromMetadataJson(metadata_json: string, agent_type: string | undefined): string | undefined;

export function resolveMachineSpawnHarnessJson(command_json: string): string | undefined;

export function agentHarnessSpecJson(preset_id: string | undefined, runtime: string | undefined): string | undefined;

export function agentAccessGrantJson(preset_json: string, mode: string): string;

export function registrationAccessAskCapability(backend: string | undefined): string;

export function agentAccessModesJson(preset_json: string): string[];

export function normalizeAgentPresetRuntime(runtime_or_type: string | undefined): string | undefined;

export function agentLaunchExecutable(runtime: string): string;

export function agentPresetIndexForLauncher(runtime_or_type: string | undefined): number;

export function agentPresetIndexById(id: string | undefined): number;

export function refusedAgentHarnessMessage(runtime_or_type: string | undefined): string | undefined;

export function refusedAgentHarnessId(runtime_or_type: string | undefined): string | undefined;

export function initAgentPresetsJson(raw_json: string): number;

export function adminUserDeleteWebRoute(user_id: string): string;

export function adminUserDeleteHubRoute(user_id: string): string;

export function adminUserDeletionWebRoute(user_id: string): string;

export function adminUserDeletionHubRoute(user_id: string): string;

export function adminUserDetailWebRoute(user_id: string): string;

export function adminUserDetailHubRoute(user_id: string): string;

export function adminAuditLimit(is_finite: boolean, parsed: number): number;

export function adminOverviewActivityDays(is_finite: boolean, parsed: number): number;

export function adminOverviewUserLimit(is_finite: boolean, parsed: number): number;

export function adminOverviewRowLimit(is_finite: boolean, parsed: number): number;

export function adminHandleBackfillLimit(is_finite: boolean, value: number): number;

export function projectStreamingVoiceFinalBody(body: string): MbtStreamingVoiceFinalPreview;

export function parseVoiceActionJson(raw: string): string | undefined;

export function parseVoiceHandoffJson(raw: string): string | undefined;

export function isVoiceHandoffId(id: string): boolean;

export function decideVoiceBlockPlacementCore(has_active: boolean, active_message_id: string, active_segment_index: number, active_last_turn_at: number, active_anchor_raw: string | undefined, external_write: boolean, explicit_anchor_raw: string | undefined, now_ms: number, silence_split_ms: number): MbtVoiceBlockPlacementDecision;

export function deriveVoiceBlockSummaryCore(roles: readonly string[], texts: readonly string[], has_segment_index: boolean, segment_index: number, has_duration_ms: boolean, duration_ms: number, max_excerpt_chars: number): string;

export function formatVoiceDuration(duration_ms: number): string;

export function parseVoiceTranscriptBlockJson(has_body: boolean, body: string, voice_block_raw: string): string | undefined;

export function isVoiceTranscriptBlockJson(has_body: boolean, body: string, voice_block_raw: string): boolean;

export function normalizeVoiceBlockMetadataJson(raw: string): string | undefined;

export function parameterFailureCodeFromDecisionRecordJson(raw: string): string | undefined;

export function preparationFailureSummaryJson(code: string, has_detail: boolean, detail_raw: string): string | undefined;

export function rejectionCause(message: string): string;

export function preparationRejectionMessageJson(code: string, has_detail: boolean, detail_raw: string): string | undefined;

export function harnessSignInRequestNoticeCore(program: string, machine_name: string | undefined, agent_name_raw: string, reason_raw: string | undefined): MbtSignInRequestNotice;

export function harnessSignedOutNoticeOfJson(raw: string): string | undefined;

export function harnessSignedOutSentenceCore(program: string, machine_name: string | undefined): string;

export function launchRejectionNoticeOfCore(kind: string | undefined, is_exact_launch_kind: boolean, code_field: string | undefined, source_mention: string | undefined, source_message_id: string | undefined, body: string | undefined): MbtLaunchRejectionNotice | undefined;

export function machineOfflineNoticeOfJson(raw: string): string | undefined;

export function launchRefusalJson(code: string, machine_tag: string | undefined, blocked_raw: string): string;

export function daemonOfflineRefusalJson(blocked_raw: string): string;

export function parseMachineAgentsJson(raw: string): string | undefined;

export function parseQuotaExhaustedJson(raw: string): string | undefined;

export function parseOfflineMachinesJson(raw: string): string | undefined;

export function parseHarnessSignedOutJson(raw: string): string | undefined;

export function parseHarnessTooOldJson(raw: string): string | undefined;

export function parseDecisionAnswerFailureJson(raw: string): string | undefined;

export function preparationRejectionMessagesJson(): string;

export function isLaunchHintRejectionCore(code: string): boolean;

export function isMentionOnlyRejectionCore(code: string): boolean;

export function harnessCommandLineCore(command: string, args: readonly string[]): string;

export function harnessCommandLabelCore(command: string, args: readonly string[]): string;

export function harnessTooOldSentenceCore(program: string, version: string, minimum_version: string, machine_name: string | undefined): string;

export function harnessDisplayVersion(version: string): string;

export function harnessTooOldCore(min_program: string, min_version: string, version: string): MbtHarnessTooOld | undefined;

export function compareHarnessVersions(left: string, right: string): number | undefined;

export function harnessActionAvailableCore(has_install: boolean, has_update: boolean, has_uninstall: boolean, has_login: boolean, has_account_login: boolean, has_logout: boolean, quota_read: string, quota_reset: boolean, auto_update_behavior: string, has_auto_update_controls: boolean, action: string): boolean;

export function parseHarnessActionResultJson(raw: string, issued_preset_id: string, issued_action: string, shielded_surrogates: boolean): MbtJsonParseResult;

export function harnessOutputTail(value: string): string;

export function parseHarnessActionRequestJson(raw: string): MbtJsonParseResult;

export function validHarnessLoginCode(value: string): boolean;

export function parseHarnessInventoryJson(raw: string, shielded_surrogates: boolean): string | undefined;

export function harnessItemObservedAtCore(captured_at: string, observed_at: string | undefined): number;

export function parseCodexVoiceResultJson(raw: string, has_expected: boolean, expected_session_id: string, expected_action: string): MbtJsonParseResult;

export function parseCodexVoiceRequestJson(raw: string): MbtJsonParseResult;

export function parseCodexVoicePreferenceJson(raw: string): MbtJsonParseResult;

export function isCodexVoiceSessionId(value: string): boolean;

export function isCodexVoiceRequestId(value: string): boolean;

export function isCodexVoiceName(value: string): boolean;

export function parseMulticaExportMbt(files: readonly MbtWorkspaceImportRawFile[], default_workspace_name: string): MbtWorkspaceImportResult;

export function parseRaftExportMbt(files: readonly MbtWorkspaceImportRawFile[], default_workspace_name: string): MbtWorkspaceImportResult;

export function parseSlackExportMbt(files: readonly MbtWorkspaceImportRawFile[], default_workspace_name: string): MbtWorkspaceImportResult;

export function parseOrcaExportMbt(files: readonly MbtWorkspaceImportRawFile[], default_workspace_name: string): MbtWorkspaceImportResult;

export function parseT3ExportMbt(files: readonly MbtWorkspaceImportRawFile[], default_workspace_name: string): MbtWorkspaceImportResult;

export function parseGenericDocsExportMbt(files: readonly MbtWorkspaceImportRawFile[], default_workspace_name: string): MbtWorkspaceImportResult;

export function parseDocxXmlToMarkdownMbt(document_xml: string, rels_xml: string, media_prefix: string, page_dir: string, media_paths: readonly string[]): string;

export function parseEvernoteExportMbt(files: readonly MbtWorkspaceImportRawFile[], default_workspace_name: string): MbtWorkspaceImportResult;

export function parseObsidianExportMbt(files: readonly MbtWorkspaceImportRawFile[], default_workspace_name: string): MbtWorkspaceImportResult;

export function htmlToMarkdown(html: string): string;

export function extractFirstMarkdownH1(markdown: string): MbtMarkdownH1Result | undefined;

export function extractFrontmatterTitle(yaml: string): string | undefined;
