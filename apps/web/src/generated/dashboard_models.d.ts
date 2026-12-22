// Generated from apps/web/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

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

export function buildTraceStatusFallback(status: string, activity: string): string;

export function buildChannelMessageTraceStream(messages: readonly MbtChannelTraceMessage[], target: MbtTraceTarget, has_since: boolean, since_ms: number): string;

export function buildAgentTraceResult(events: readonly MbtRawTraceEvent[], has_trace_order: boolean): MbtTraceBuildResult;

export function capResolveBlockCursorAssignment(agent_slots: readonly MbtBlockCursorSlotInput[], human_reading_flags: readonly boolean[], row_writing: boolean, row_sender_instance_id: string): MbtBlockCursorAssignmentPlan;

export function capSelectProjectedRowCursors(row_id: string, host_row_id: string, inside_fold: boolean): boolean;

export function capPlanVisibleRows(rows: readonly MbtVisibleRowInput[]): MbtVisibleRowAction[];

export function capAgentVerbText(active: boolean, verb: string, object_text: string, waiting_kind: string, waiting_id: string, current_user_id: string, is_comment_thread: boolean): string;

export function capResolveAgentDisplayLabel(directory_name: string, online_agent_name: string, online_channel_instance_id: string, online_label: string, record_actor_name: string): string;

export function capAggregateEvalTraces(traces: readonly MbtEvalTraceInput[], legacy_work: readonly MbtPersistedWorkRef[]): MbtEvalTraceAggregationResult;

export function capIndexTimelineHosts(rows: readonly MbtHostIndexRowInput[]): MbtHostIndexResult;

export function capFilterTimelineForAttention(items: readonly MbtTimelineFilterItem[], hosted_threads: readonly MbtHostedThreadInput[], hosted_message_ids: readonly string[]): MbtFilterTimelineResult;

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
