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

export function pomNormalizeSystemMachine(is_online: boolean, is_stalled: boolean, has_working_on: boolean, working_on: number, active_runs: number, has_load_alert: boolean): MbtNormalizedSystemMachine;

export function pomPlanPhoneSummary(has_live_digest: boolean, has_briefing: boolean, call_urgencies: readonly string[], behind: string): MbtPhoneSummaryPlan;

export function pomFindResultAgentIndex(author_kinds: readonly string[]): number;

export function pomVisibleHarnessesCount(total: number, limit: number): MbtVisibleCount;

export function pomFindSuggestedActionsIndex(is_written: readonly boolean[], call_counts: readonly number[]): number;

export function prdPlanShowRecentDiff(same_baseline: boolean, has_baseline: boolean, has_initial_current: boolean, initial_current: number, prev_current: number, skip_initial_scroll: boolean): MbtShowRecentDiffPlan;

export function prdPlanViewUpdate(has_baseline: boolean, ready: boolean, hunk_count: number, prev_ready: boolean, doc_changed: boolean, visible: boolean, has_explicit_scroll: boolean, explicit_smooth: boolean, baseline_matches_scrolled: boolean, current: number, prev_sig: string): MbtDiffViewUpdatePlan;

export function prdClampDiffIndex(raw: number, count: number): number;

export function prdPlanTextblockSegments(content_start: number, content_end: number, added_froms: readonly number[], added_tos: readonly number[], added_indices: readonly number[], removed_ats: readonly number[]): MbtTextblockDiffSegment[];

export function prdOverlapsActiveRange(starts: readonly number[], ends: readonly number[], from: number, to: number): boolean;

export function prdComputeScrollTargetTop(container_top: number, container_height: number, target_top: number, target_height: number, target_width: number, scroll_top: number, scroll_height: number, client_height: number): MbtDiffScrollTarget;

export function prdDiffClassFor(kind: string, is_block: boolean, is_current: boolean): string;

export function traPlanHoldLayoutDelta(scroll_top: number, content_top: number, held_viewport_doc_top: number): MbtHoldLayoutResult;

export function traPlanUserInput(event_type: string, pointer_buttons: number, now: number, prev_pointer_held: boolean, prev_touch_held: boolean, prev_ios_input_until: number, scrolling_moves_no_rows: boolean, is_prepend: boolean, tail_ms: number): MbtUserInputPlan;

export function traPlanSettleTick(now: number, last_activity_at: number, last_input_at: number, max_ms: number, settle_ms: number, has_content: boolean, layout_delta: number, ios_user_scrolling: boolean, input_needs_paint: boolean): MbtSettleTickPlan;

export function traComputeIdleRecaptureDelay(now: number, ios_input_until: number, pointer_held: boolean, touch_held: boolean, tail_ms: number): number;

export function traComputeHeaderShift(held_viewport_doc_top: number, held_scroll_top: number, current_content_top: number): MbtHeaderShiftResult;

export function traPlanLayoutCorrectionState(correction: number, applied: number, clamped: boolean, hit_bound: boolean, is_prepend: boolean, prev_prepend_corrected: boolean, after_scroll_top: number, prev_held_viewport_doc_top: number): MbtLayoutCorrectionState;

export function traCreditBrowserBottomClamp(scroll_top: number, scroll_height: number, client_height: number, held_scroll_top: number, held_viewport_doc_top: number, scroll_delta: number, layout_delta: number, is_prepend: boolean, user_input_during_prepend: boolean): MbtBottomClampResult;

export function traComputeScrollDeltaOutcome(delta: number, before: number, after: number, scroll_height: number, client_height: number): MbtScrollDeltaOutcome;

export function traSelectAnchorCandidate(root_top: number, root_bottom: number, scroll_top: number, has_focused: boolean, focused_row_id: string, focused_top: number, focused_bottom: number, rows: readonly MbtAnchorRowCandidate[]): MbtAnchorSelection | undefined;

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
