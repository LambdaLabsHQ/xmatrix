// Generated from packages/db/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface AgentAppendMembership {
  readonly owner_is_member: boolean;
  readonly caller_may_launch: boolean;
}

export interface BilledAuthor {
  readonly owner_user_id: string;
  readonly name: string;
}

export interface ClaimDecisionKeyParts {
  readonly ok: boolean;
  readonly encoded_scope: string;
  readonly checksum: string;
}

export interface ConnectorEventRoutePlan {
  readonly ok: boolean;
  readonly code: string;
  readonly status: number;
  readonly message: string;
  readonly room_provider: string;
  readonly bounded: boolean;
  readonly has_chat: boolean;
}

export interface ContentBasicScope {
  readonly ok: boolean;
  readonly kind: string;
  readonly target_id: string;
}

export interface CrossChannelAgentDecision {
  readonly ok: boolean;
  readonly code: string;
  readonly status: number;
  readonly message: string;
  readonly detail: string;
}

export interface CutoverChunkRange {
  readonly start: number;
  readonly end: number;
}

export interface CutoverConfirmDecision {
  readonly confirmed: boolean;
  readonly content_revision: number;
}

export interface DocumentBlocksReadPlan {
  readonly mode: string;
  readonly query_name: string;
  readonly forward: boolean;
  readonly fetch_limit: number;
}

export interface GateError {
  readonly ok: boolean;
  readonly code: string;
  readonly status: number;
  readonly message: string;
  readonly retryable: boolean;
}

export interface JsonGateResult {
  readonly ok: boolean;
  readonly json: string;
  readonly code: string;
  readonly status: number;
  readonly message: string;
  readonly retryable: boolean;
}

export interface MultipartPartDecision {
  readonly ok: boolean;
  readonly noop: boolean;
  readonly code: string;
  readonly status: number;
  readonly message: string;
  readonly retryable: boolean;
}

export interface MutableMessageAuthDecision {
  readonly decision: string;
  readonly code: string;
  readonly status: number;
  readonly message: string;
}

export interface PagePrimaryAuthor {
  readonly kind: string;
  readonly id: string;
}

export interface SpaceFeedRefsPlan {
  readonly refs: string[];
  readonly limit: number;
}

export interface AcceptSpaceInviteDecision {
  readonly decision: string;
  readonly next_status: string;
  readonly next_use_count: number;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface ActivationAdvanceDecision {
  readonly decision: string;
  readonly next_phase: string;
  readonly needs_daemon_fence: boolean;
  readonly receipt_id: string;
  readonly receipt_column?: string | undefined;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface ActivationBeginDecision {
  readonly decision: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface ActivationPrepareDecision {
  readonly decision: string;
  readonly adopted_run_ids: string[];
  readonly terminal_run_ids: string[];
  readonly receipt_id?: string | undefined;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface BlockActorDecision {
  readonly ok: boolean;
  readonly actor_kind: string;
  readonly actor_id: string;
  readonly label?: string | undefined;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface ChannelAccessMutationDecision {
  readonly ok: boolean;
  readonly expected_version: number;
  readonly entity_version: number;
  readonly change_kind: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface ChannelMetadataPatchResult {
  readonly ok: boolean;
  readonly next_name: string;
  readonly metadata_json: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface ContainerPositionDecision {
  readonly ok: boolean;
  readonly position: string;
  readonly parent_block_id?: string | undefined;
  readonly local_sequence: number;
  readonly target_kind?: string | undefined;
  readonly target_block_id?: string | undefined;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface ControlGateResult {
  readonly ok: boolean;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
  readonly detail_json?: string | undefined;
}

export interface CreateChannelChecksDecision {
  readonly ok: boolean;
  readonly metadata_json: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface DaemonCommitPlan {
  readonly skip_update: boolean;
  readonly status: string;
  readonly updates_metadata: boolean;
  readonly increment_epoch: number;
  readonly ensure_machine_name: boolean;
  readonly replace_capabilities: boolean;
  readonly host_name?: string | undefined;
  readonly display_name?: string | undefined;
}

export interface EditBlockPolicyDecision {
  readonly ok: boolean;
  readonly mode: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
  readonly detail_json?: string | undefined;
}

export interface ExactResultCheck {
  readonly ok: boolean;
  readonly reason?: string | undefined;
  readonly message?: string | undefined;
}

export interface ExposureProfileResult {
  readonly level: string;
  readonly is_restricted: boolean;
  readonly is_published: boolean;
  readonly has_guests: boolean;
  readonly grantee_keys: string[];
}

export interface ExposureWideningResult {
  readonly widens: boolean;
  readonly reason?: string | undefined;
}

export interface HarnessCapabilityCheck {
  readonly query_name: string;
  readonly capability: string;
  readonly message: string;
}

export interface InlineLeaseDecision {
  readonly eligible: boolean;
  readonly connection_epoch: number;
  readonly lease_ms: number;
}

export interface JoinOpenSpaceDecision {
  readonly decision: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface LeaseFenceResult {
  readonly ok: boolean;
  readonly reason?: string | undefined;
  readonly message?: string | undefined;
  readonly command_type?: string | undefined;
  readonly has_timing: boolean;
  readonly lease_window_ms: number;
  readonly lease_expired_for_ms: number;
  readonly command_age_ms: number;
}

export interface MachineActionFlags {
  readonly valid: boolean;
  readonly is_daemon_record: boolean;
  readonly is_rehost: boolean;
  readonly is_retired_refused: boolean;
  readonly is_activation: boolean;
  readonly requires_epoch: boolean;
  readonly requires_registered_connect: boolean;
  readonly requires_registered_activation: boolean;
  readonly is_host_derived: boolean;
  readonly is_minted_upgrade_required: boolean;
}

export interface MemberCreationPolicyDecision {
  readonly ok: boolean;
  readonly expected_version: number;
  readonly next_version: number;
  readonly agent_creation: string;
  readonly automation_creation: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface MembershipRoutePayload {
  readonly ok: boolean;
  readonly role: string;
  readonly membership_version: number;
  readonly route_version: number;
  readonly state: string;
  readonly updated_at: string;
}

export interface PageRestrictionChainResult {
  readonly found: boolean;
  readonly open_chain: string[];
  readonly nearest_restricted_id?: string | undefined;
}

export interface PreCommitDaemonDecision {
  readonly decision: string;
  readonly host_id: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface ResourceHistoryBucketResult {
  readonly minute_ms: number[];
  readonly best_indices: number[];
}

export interface SerializeChannelResult {
  readonly ok: boolean;
  readonly json: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface SnapshotRoutesPlan {
  readonly reported_run_ids: string[];
  readonly reconcile_from_ms: number;
}

export interface SpaceMemberMutationDecision {
  readonly ok: boolean;
  readonly needs_admin: boolean;
  readonly needs_seat_admission: boolean;
  readonly expected_version: number;
  readonly entity_version: number;
  readonly change_kind: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface SpaceMutationPolicyDecision {
  readonly decision: string;
  readonly expected_version: number;
  readonly next_version: number;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface SpacePageLimitResult {
  readonly ok: boolean;
  readonly limit: number;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface SpaceRestoreDecision {
  readonly decision: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface TextTaskTargetBatch {
  readonly owner_ids: string[];
  readonly machine_ids: string[];
}

export interface TransferAccessDecision {
  readonly ok: boolean;
  readonly noop: boolean;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface TransferProposalReplayDecision {
  readonly ok: boolean;
  readonly reused: boolean;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface UnansweredSpawnReportsResult {
  readonly reports_json: string;
  readonly channel_ids: string[];
}

export interface BaseRevisionResult {
  readonly has_base: boolean;
  readonly base_revision: number;
}

export interface BlockRevisionRetentionPolicyData {
  readonly skip_work_activity_updates: boolean;
  readonly copy_on_first_edit: boolean;
  readonly coalesce_same_execution: boolean;
  readonly coalesce_window_seconds: number;
  readonly max_fact_block_revisions: number;
}

export interface BreakerAdmitResult {
  readonly admitted: boolean;
  readonly probe: boolean;
  readonly next_state: BreakerSnapshot;
  readonly rejection_state: string;
  readonly failure_code: string;
  readonly failure_operation: string;
  readonly failure_query: string;
  readonly failure_count: number;
  readonly failure_age_ms: number;
  readonly retry_after_ms: number;
}

export interface BreakerSnapshot {
  readonly kind: string;
  readonly failures: number;
  readonly streak_started_at: number;
  readonly until: number;
  readonly probe_deadline: number;
  readonly opens: number;
  readonly failure_count: number;
  readonly has_last_failure: boolean;
  readonly last_failure_code: string;
  readonly last_failure_operation: string;
  readonly last_failure_query: string;
  readonly last_failure_at: number;
}

export interface DatabaseDriverMessageSpecRow {
  readonly message: string;
  readonly code: string;
  readonly driver_reason?: string | undefined;
  readonly provider_reason?: string | undefined;
  readonly retryable_plain_message: boolean;
}

export interface DatabaseFailureCodeTables {
  readonly transport_codes: string[];
  readonly capacity_codes: string[];
  readonly transaction_conflict_codes: string[];
  readonly connectivity_codes: string[];
  readonly retryable_network_codes: string[];
  readonly evidence_codes: string[];
}

export interface DecodedInvocationCursor {
  readonly valid: boolean;
  readonly has_launch: boolean;
  readonly launch_ts: string;
  readonly launch_id: string;
  readonly has_rejection: boolean;
  readonly rejection_ts: string;
  readonly rejection_id: string;
  readonly rejection_ord: number;
  readonly has_continuation: boolean;
  readonly continuation_ts: string;
  readonly continuation_id: string;
  readonly has_execution: boolean;
  readonly execution_ts: string;
  readonly execution_id: string;
  readonly has_target: boolean;
  readonly target_ts: string;
  readonly target_id: string;
}

export interface MessageRowScalars {
  readonly sequence: number;
  readonly position?: string | undefined;
  readonly parent_message_id?: string | undefined;
  readonly entity_version: number;
  readonly has_record_encoded_bytes: boolean;
  readonly record_encoded_bytes: number;
}

export interface PageChangeGlimpseSummary {
  readonly added_lines: number;
  readonly removed_lines: number;
  readonly keep_count: number;
  readonly truncated_glimpses: number;
}

export interface ReusableCandidateInput {
  readonly index: number;
  readonly excluded: boolean;
  readonly binding_space_id?: string | undefined;
  readonly owner_is_member: boolean;
  readonly caller_may_launch: boolean;
  readonly grant_state?: string | undefined;
  readonly policy_state?: string | undefined;
  readonly execution_fence_valid: boolean;
  readonly owner_user_id: string;
  readonly machine_id?: string | undefined;
  readonly canonical_harness?: string | undefined;
  readonly machine_tag_matches: boolean;
  readonly normalized_repo?: string | undefined;
  readonly normalized_checked_out_repos: string[];
  readonly workspace_canonical_cwd?: string | undefined;
  readonly model?: string | undefined;
  readonly effort?: string | undefined;
  readonly instance_status: string;
  readonly has_active_exec: boolean;
  readonly is_live_eligible: boolean;
  readonly is_resting_eligible: boolean;
  readonly resting_machine_online: boolean;
  readonly has_last_completed_ms: boolean;
  readonly last_completed_ms: number;
  readonly updated_at_ms: number;
  readonly channel_instance_id: number;
}

export interface ReusableSelectionResult {
  readonly found: boolean;
  readonly selected_index: number;
  readonly mode: string;
}

export interface StoredMessagePreviewResult {
  readonly ok: boolean;
  readonly error_kind: string;
  readonly stored_json: string;
}

export interface TrimmedRepositoryCatalog {
  readonly repositories: string[];
  readonly has_descriptions: boolean;
  readonly desc_keys: string[];
  readonly desc_values: string[];
}

export interface AcknowledgeSequencePlan {
  readonly ok: boolean;
  readonly sequence: number;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface AgentLaunchUpdatePlan {
  readonly action: string;
  readonly fail_run: boolean;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
  readonly reason?: string | undefined;
}

export interface AllowedModelsResult {
  readonly disallowed: boolean;
  readonly models: string[];
}

export interface AnnotationMutationPlan {
  readonly ok: boolean;
  readonly is_remove: boolean;
  readonly existing_index: number;
  readonly collection_json: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface AttachmentAuthorityValidation {
  readonly ok: boolean;
  readonly encoded_bytes: number;
  readonly version: number;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface AttachmentMutationPlan {
  readonly ok: boolean;
  readonly is_remove: boolean;
  readonly collection_json: string;
  readonly upserts_json: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface CommentUpdateGuardPlan {
  readonly needs_edit: boolean;
  readonly include_agent_reader: boolean;
}

export interface CommitEditPlan {
  readonly ok: boolean;
  readonly conversation_ids: string[];
  readonly blocks: string[];
  readonly is_suggestion: boolean;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface CommitFenceDecision {
  readonly action: string;
}

export interface CommitStorageModePlan {
  readonly target_storage_mode: string;
  readonly action: string;
  readonly fallback_reason?: string | undefined;
  readonly mirror_body: boolean;
}

export interface ConnectInstancePlan {
  readonly ok: boolean;
  readonly advance_run: boolean;
  readonly advance_launch: boolean;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface ConversationPagesPlan {
  readonly page_ids: string[];
  readonly read_only_page_ids: string[];
}

export interface GuestEmailBatchValidation {
  readonly ok: boolean;
  readonly emails: string[];
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface HumanReadActorPlan {
  readonly ok: boolean;
  readonly label: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
}

export interface IdleSleepDecision {
  readonly action: string;
  readonly sleeps: boolean;
}

export interface InstanceTransitionPlan {
  readonly ok: boolean;
  readonly action: string;
  readonly live_run: boolean;
  readonly expire_trace: boolean;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface LaunchSimpleValidation {
  readonly ok: boolean;
  readonly error_code?: string | undefined;
  readonly error_status: number;
}

export interface LinkReferenceFilterResult {
  readonly direct_page_ids: string[];
  readonly short_page_ids: string[];
}

export interface LockedPatchCandidateCheck {
  readonly ok: boolean;
  readonly needs_clear_proof: boolean;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface MessageHistoryQueryPlan {
  readonly ok: boolean;
  readonly order: string;
  readonly limit: number;
  readonly forward: boolean;
  readonly direction: string;
  readonly expand_fold_cap: number;
  readonly use_single_query_fold_expand: boolean;
  readonly cursor_kind: string;
  readonly query_name: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface MutateRouteTargets {
  readonly publish_run: boolean;
  readonly publish_instance: boolean;
}

export interface NornRetrySource {
  readonly matched: boolean;
  readonly request_ref: string;
  readonly epoch: number;
}

export interface OpenBundlePrefetchPlan {
  readonly use_prefetched: boolean;
  readonly kept_indices: number[];
}

export interface PageAccessQueryPlan {
  readonly use_write_tx: boolean;
  readonly required_permission: string;
}

export interface PageDocumentValidation {
  readonly ok: boolean;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface PageLinksQueryValidation {
  readonly ok: boolean;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface PagePublishPlan {
  readonly ok: boolean;
  readonly next_published: boolean;
  readonly next_public_history: boolean;
  readonly write_slug: boolean;
  readonly lock_initial_slug: boolean;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface PageRevisionValidation {
  readonly ok: boolean;
  readonly revision: number;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface PageSummaryValidation {
  readonly ok: boolean;
  readonly text: string;
  readonly has_result: boolean;
  readonly result_kind: string;
  readonly result_text: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface PageUpdateValidation {
  readonly ok: boolean;
  readonly reposition: boolean;
  readonly effective_access_mode: string;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface PatchBatchOrderPlan {
  readonly ok: boolean;
  readonly lock_order_indices: number[];
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface PresentationReconcilePlan {
  readonly action: string;
}

export interface PromotePolicyPlan {
  readonly ok: boolean;
  readonly kind: string;
  readonly assemble_blocks: boolean;
  readonly include_co_authors: boolean;
  readonly error_code?: string | undefined;
  readonly error_status: number;
}

export interface PullRequestPagePlan {
  readonly page_exists: boolean;
  readonly needs_body: boolean;
  readonly is_blocks: boolean;
  readonly restricted: boolean;
  readonly published: boolean;
  readonly public_id?: string | undefined;
  readonly public_slug?: string | undefined;
  readonly stored_title?: string | undefined;
}

export interface QuestionnaireSettleDecision {
  readonly action: string;
}

export interface ReactionMutationPlan {
  readonly added: boolean;
  readonly identity_id: string;
  readonly collection_json: string;
  readonly result_json: string;
}

export interface RebornTargetDecision {
  readonly ok: boolean;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface ReconnectingPartitionPlan {
  readonly filter_to_ready: boolean;
  readonly offline_only: boolean;
}

export interface RecoverIntentDecision {
  readonly action: string;
}

export interface ResolvePublicIdDecision {
  readonly ok: boolean;
  readonly audience: string;
  readonly published: boolean;
  readonly public_slug?: string | undefined;
}

export interface RoutableLaunchPlan {
  readonly routable: boolean;
  readonly workspace_references: string[];
}

export interface RuntimeCursorResult {
  readonly ok: boolean;
  readonly has_cursor: boolean;
  readonly ordinal: number;
  readonly instance_id: string;
}

export interface RuntimeSimpleValidation {
  readonly ok: boolean;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface SearchCandidatesValidation {
  readonly ok: boolean;
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface SenderRepairPlan {
  readonly ok: boolean;
  readonly sorted_indices: number[];
  readonly error_code?: string | undefined;
  readonly error_status: number;
  readonly error_message?: string | undefined;
}

export interface SharedReadAudiencePlan {
  readonly audience: string;
  readonly shared_through_page_id?: string | undefined;
  readonly visible_page_ids: string[];
}

export function mergeSuccessorSpawnPayloadJson(current_payload_json: string, registration_binding_json: string, runtime_model: string | undefined): string;

export function buildResumeSuccessorMetadataJson(input_json: string): string;

export function buildActivePendingChoiceJson(kind: string, selected: string, source_message_id: string | undefined, has_receipt: boolean, switch_request_id: string | undefined, receipt_source_msg_id: string | undefined, receipt_target: string | undefined, receipt_previous_value: string | undefined): string | undefined;

export function buildWakeRefusedIdentityJson(ordinal: number, display_name: string | undefined, harness: string | undefined, agent_name: string | undefined, instance_id: string): string;

export function isCandidateSignedOut(harness_login: string | undefined, run_signed_out: boolean, has_run_signed_out_ms: boolean, run_signed_out_ms: number, has_item_observed_ms: boolean, item_observed_ms: number): boolean;

export function parsePendingSwitchReceiptJson(entry_json: string, fallback_selected: string): string | undefined;

export function validateWakeEffortValue(effort: string): GateError;

export function classifySwitchTargetState(run_status: string, rest_state: string | undefined): string;

export function projectPredecessorRowJson(row_json: string, placement_space_id: string, channel_id: string, instance_id: string): JsonGateResult;

export function buildContinuationSpawnWorkspaceJson(source_json: string, owner_user_id: string, machine_id: string, host_id: string, has_managed: boolean, managed_key: string | undefined, workspace_display_name: string | undefined, at: string): string;

export function planResumeModelSelectionJson(use_runtime_default: boolean, requested_runtime_model: string | undefined, model_resource: string | undefined, preferred_runtime_model: string | undefined, original_runtime_model: string | undefined, switched: string | undefined, returning: boolean, model_aliases_json: string, has_managed: boolean, managed_key: string | undefined, source_managed_key: string | undefined, source_canonical_cwd: string | undefined, has_remote_repo: boolean): JsonGateResult;

export function validateManagedWorkspaceRoute(managed_key: string, canonical_cwd: string | undefined): GateError;

export function validateHandoffPreconditions(same_harness: boolean, routed_as: string | undefined): GateError;

export function autoHandoffSuccessorOrderJson(candidates_json: string): string[];

export function validateContinuationInputJson(raw_json: string): JsonGateResult;

export function validateRetainedRepoPoolJson(metadata_json: string): JsonGateResult;

export function validateRebornBoundedText(value: string | undefined, code: string): GateError;

export function buildPageContainerManifestJson(ordered_blocks_json: string, changed_block_ids: readonly string[], max_blocks: number): string;

export function buildPageCreatedColumnsJson(created_json: string, next_timeline_seq: number, next_local_seq: number): string;

export function mapStoredPageBlockRowsJson(rows_json: string): string;

export function extractPageManifestPairsJson(order_json: string, revisions_json: string): string;

export function buildPageBlockPreviewJson(body: string): string;

export function resolvePrimaryPageAuthorJson(authors_json: string): PagePrimaryAuthor;

export function buildActiveBlocksAfterDiffJson(existing_json: string, plan_json: string, next_local_seq: number): string;

export function finalizePageBlockDiffJson(existing_json: string, incoming_json: string, matching_json: string, positions: readonly string[], allocated_ids: readonly string[]): string;

export function planPageBlockMatchingJson(existing_json: string, incoming_json: string): string;

export function checkPageBlocksLimits(block_count: number, max_blocks: number, bodies: readonly string[], max_bytes: number): string | undefined;

export function boundPageHeadingSlug(slug: string | undefined): string | undefined;

export function mapPageBlockKind(node_type: string, has_norn_kind: boolean): string;

export function projectNornOpenRequestsJson(rows_json: string): string;

export function projectNornPersonRequestsJson(rows_json: string): string;

export function projectNornRetirablePageProgramsJson(rows_json: string): string;

export function projectNornWaitingProgramsJson(rows_json: string): string;

export function projectNornPageProgramsJson(rows_json: string): string;

export function projectNornHoldingProgramsJson(rows_json: string, source_prefix: string): string;

export function prepareNornEventDeliveriesEnqueueJson(deliveries_json: string): string;

export function groupNornOpenQuestionCardsJson(rows_json: string): string;

export function projectNornHeldRequestJson(row_json: string, has_row: boolean): JsonGateResult;

export function projectNornChannelWorkJson(input_json: string): string;

export function prepareNornPassWriteJson(write_json: string, existing_request_ids: readonly string[]): string;

export function projectNornRequestRowsJson(rows_json: string): string;

export function normalizeNornPersonMention(label: string | undefined): string | undefined;

export function clampNornWaitingLimit(limit: number): number;

export function clampNornRescheduleDelayMs(delay_ms: number): number;

export function nornDeliveryMessageId(request_ref: string, epoch: number): string;

export function buildReplierPresentationJson(snapshot_json: string, has_registration: boolean, registration_json: string): string;

export function validateSuppliedMessagePlacement(space_id: string, supplied_space_id: string, placement_epoch: number): GateError;

export function validateActiveMessagePlacement(space_id: string, placement_space_id: string, state: string, shard_id: string | undefined): GateError;

export function extractAttachmentNamesJson(value_json: string): string[];

export function buildMessageLiveRoutingJson(channel_id: string, audience_json: string, attention_json: string, summaries_json: string, open_questions_json: string, has_open_questions: boolean): string;

export function projectRemainingAttentionJson(channel_id: string, unread_count: number, message_id: string | undefined, kind: string | undefined, timeline_sequence: number, created_at_iso: string | undefined, kinds: readonly string[]): string | undefined;

export function parseLiveAudienceRowJson(recipient_count: number, recipient_user_ids_json: string, instance_owner_user_ids_json: string): JsonGateResult;

export function buildPutMessageAnnotationJson(has_previous: boolean, previous_version: number, previous_created_at: string | undefined, annotation_id: string, namespace_str: string, message_id: string, author_user_id: string, author_label: string, payload_json: string, now: string): string;

export function decideMutableMessageAuthorization(access: string, principal_kind: string, principal_id: string, author_kind: string, author_id: string, message_kind: string, is_human_read_only: boolean, is_dismissible_problem: boolean): MutableMessageAuthDecision;

export function checkRecallUndoAuthor(is_recalled: boolean, author_kind: string, author_id: string, principal_kind: string, principal_id: string): GateError;

export function decidePlacementTargetIds(has_after: boolean, has_under: boolean, require_one: boolean): GateError;

export function isBillableMessageKind(sender_kind: string, message_kind: string, onboarding_kind: string): boolean;

export function computeBilledAuthorJson(sender_kind: string, sender_id: string, snapshot_json: string, run_owner_user_id: string | undefined): BilledAuthor;

export function clampMessageMoveListLimit(limit: number, has_limit: boolean): number;

export function decideMoveMessagePrechecks(message_id: string, target_id: string, mode: string, child_ids: readonly string[], has_resolved_parent: boolean): GateError;

export function validateHttpAppendReceiptJson(row_json: string, space_id: string, channel_id: string, message_id: string, principal_id: string, has_run_proof: boolean, run_proof_instance_id: string | undefined, expected_body_hash: string | undefined, observed_at: string): JsonGateResult;

export function projectThreadRootRowJson(row_json: string, has_row: boolean, sent_at: string | undefined, edited_at: string | undefined): JsonGateResult;

export function projectSenderIdentityRowJson(kind: string, row_json: string, has_row: boolean): JsonGateResult;

export function canCertifyMessageAsk(certify: boolean, sender_kind: string, message_kind: string, principal_kind: string, principal_id: string, sender_id: string, has_attention_body: boolean, attention_body: string, has_invocation_targets: boolean, has_user_attention: boolean, has_attachments: boolean): boolean;

export function validateCrossChannelAgentAppend(key_space_id: string, space_id: string, has_execution_cancellation: boolean, source_agent_ok: boolean, source_owner_ok: boolean, target_agent_ok: boolean, target_owner_ok: boolean): CrossChannelAgentDecision;

export function evaluateAgentAppendMembershipJson(members_json: string, owner_user_id: string, actor_user_id: string): AgentAppendMembership;

export function checkSequenceReservation(channel_id: string, res_channel_id: string | undefined, res_sequence: number, expected_sequence: number, res_state: string | undefined, res_fact_digest: string | undefined, expected_record_digest: string): GateError;

export function validateDingtalkEffectAppend(principal_kind: string, sender_kind: string, sender_id: string, has_run_proof: boolean, has_final_reply: boolean, has_invocation_selections: boolean, has_attachments: boolean, has_reply_to: boolean, has_attention_targets: boolean, message_kind: string, message_id: string, command_id: string): GateError;

export function validateAppendAttentionTargetsJson(targets_json: string, max_targets: number): JsonGateResult;

export function validateAppendSenderAndFinalReply(sender_kind: string, sender_id: string, principal_kind: string, principal_id: string, has_run_proof: boolean, final_reply_exec_id: string | undefined): GateError;

export function buildFlowCommentMoveBatchJson(changes_json: string): string;

export function validateCutoverHeadAndParity(has_head: boolean, storage_mode: string, head_revision: number, expected_revision: number, drifted_count: number, orphan_count: number): GateError;

export function prepareDocumentCommentPayloadJson(payload_json: string, native_doc: boolean): string;

export function extractAttachmentPresentationResidualJson(att_json: string): string | undefined;

export function mapDocumentBlockRowJson(row_json: string, archived_at: string | undefined, created_at: string, updated_at: string): string;

export function mapDocumentCommentRowJson(row_json: string, created_at: string, updated_at: string): string;

export function decideCutoverConfirm(has_row: boolean, storage_mode: string, has_content_revision: boolean, content_revision: number, has_cutover_revision: boolean, cutover_revision: number, current_xmin: string, expected_xmin: string, expected_revision: number): CutoverConfirmDecision;

export function selectDocumentBlocksReadPlan(limit: number, has_endpoints: boolean, has_before_sequence: boolean, has_before_position: boolean, has_before_block_id: boolean, has_after_position: boolean, has_after_block_id: boolean): DocumentBlocksReadPlan;

export function computeCutoverCursorPos(position: string | undefined, timeline_sequence: string): string;

export function computeCutoverChunkRanges(item_byte_lengths: readonly number[], max_rows: number, max_bytes: number): CutoverChunkRange[];

export function buildExpireRestrictedRefsTargetsJson(rows_json: string, now_iso: string, now_ms: number, gc_safety_ms: number, is_decision: boolean): string;

export function validateExistingRefForCommit(row_count: number, row_root_set_id: string, expected_scope_id: string, row_owner_kind: string, expected_owner_kind: string, row_owner_id: string, expected_owner_id: string, row_storage_key: string, expected_object_key: string, row_checksum: string, expected_checksum: string, row_bytes: number, expected_bytes: number): GateError;

export function validateSealedAttachmentDescriptorJson(existing_json: string, attachment_id: string, channel_id: string, message_id: string, actor_user_id: string, name: string, mime_type: string): GateError;

export function classifyAttachmentKind(mime_type: string): string;

export function computeNextAppResultsExpiryMs(now_ms: number, cutoff_ms: number, oldest_ms: number): number;

export function computeGcNotBeforeMs(requested_ms: number, now_ms: number, gc_safety_ms: number, row_gc_not_before_ms: number): number;

export function parseClaimDecisionObjectKey(object_key: string): ClaimDecisionKeyParts;

export function validateContentObjectImmutability(has_row: boolean, object_kind: string, storage_key: string, expected_key: string, checksum: string, expected_checksum: string, byte_length: number, expected_bytes: number, direct_child_count: number): GateError;

export function validateCommitRefIntentAndObject(has_intent: boolean, intent_status: string, intent_expires_ms: number, now_ms: number, intent_version: number, expected_intent_version: number, scope_covers: boolean, intent_object_key: string, expected_object_key: string, intent_checksum: string, expected_checksum: string, intent_bytes: number, expected_bytes: number): GateError;

export function validateCommitRefPreflight(verified_ms: number, now_ms: number, object_key: string, canonical_key: string): GateError;

export function decideMultipartPartSequential(row_upload_id: string | undefined, upload_id: string, etags: readonly string[], part_number: number, etag: string): MultipartPartDecision;

export function decideMultipartPartParallel(row_upload_id: string | undefined, upload_id: string, encoded_bytes: number, part_bytes: number, part_number: number, existing_parts_json: string, etag: string, in_state: string, sha256_state: string): MultipartPartDecision;

export function validateMultipartBegin(part_bytes: number, min_part_bytes: number, encoded_bytes: number, max_parts: number): GateError;

export function checkPrivateRecordAccess(kind: string, is_intent: boolean): GateError;

export function checkHeldOwnerRefJson(row_count: number, row_json: string, created_at: string, expected_scope_id: string, expected_object_key: string, expected_checksum: string, expected_bytes: number): JsonGateResult;

export function serializeContentRefJson(row_json: string, created_at: string): string;

export function serializeContentIntentJson(row_json: string, created_at: string, expires_at: string, sha256_hex: string | undefined): string;

export function checkExistingContentIntentMatch(row_space_id: string, expected_space_id: string, row_scope_id: string, expected_scope_id: string, row_content_hash: string, expected_content_hash: string, row_object_key: string, expected_object_key: string, row_purpose: string | undefined, expected_purpose: string | undefined, row_encoded_bytes: number, expected_encoded_bytes: number, row_status: string, row_expires_iso: string, expected_expires_iso: string): GateError;

export function validateCreateContentIntentWindow(expires_ms: number, now_ms: number, max_ttl_ms: number, purpose: string | undefined, has_reader_user: boolean): GateError;

export function parseContentBasicScope(scope_id: string): ContentBasicScope;

export function projectAppConnectorEventRoutesJson(rows_json: string): string;

export function projectAppOauthEventConnectionsJson(rows_json: string): string;

export function projectAppGithubSubscriptionRoutesJson(rows_json: string, installation_id: string): string;

export function projectAppRelationJson(row_json: string, created_at: string, updated_at: string): string;

export function projectAppConnectionViewsJson(input_json: string): string;

export function projectAppExecutionViewJson(row_json: string, id: string, created_at: string, updated_at: string): string;

export function validateAppExecutionVisibility(value: string | undefined): GateError;

export function validateAppFinalizeExecution(expected_version: number, current_version: number, dispatch_state: string, status: string, remedy: string | undefined): GateError;

export function planAppPutRelationJson(connection_id: string, channel_id: string, source_kind: string, source_ref: string, features_json: string, has_features: boolean, existing_relation_id: string | undefined, existing_features_json: string, existing_version: number): JsonGateResult;

export function planAppUpsertJson(provider_json: string, body_json: string, current_json: string, has_current: boolean): JsonGateResult;

export function normalizeAppSpaceFeedRefs(refs: readonly string[], limit: number): SpaceFeedRefsPlan;

export function validateAppConnectorEventRouteJson(connection_id: string, bindings_json: string): ConnectorEventRoutePlan;

export function validateAppRetirement(kind: string, installation_id: string, limit: number, event_scope_id: string | undefined): GateError;

export function validateAppVercelEventRoute(scope: string, limit: number): GateError;

export function validateAppOauthEventRoute(provider_id: string, limit: number): GateError;

export function collectGithubInstallationsTouched(provider_id: string, metadata_jsons: readonly string[]): string[];

export function extractGithubInstallationIdsJson(metadata_json: string): string[];

export function validateAppGithubLinksRecord(github_user_id: number, installation_ids_json: string): JsonGateResult;

export function validateAppGithubCatalogInvalidation(installation_id: string, limit: number): GateError;

export function validateAppLimit(limit: number, max_limit: number): GateError;

export function normalizeGithubSourceKind(kind: string | undefined): string;

export function checkAppSpaceRole(role: string | undefined, write: boolean, use_app: boolean): boolean;

export function parseAppPageCursor(raw: string | undefined, arity: number): readonly string[] | undefined;

export function appendAppMetadataListsJson(metadata_json: string, append_json: string, has_append: boolean): JsonGateResult;

export function normalizeAppStringArrayJson(raw_json: string, has_value: boolean, field: string, fallback_json: string): JsonGateResult;

export function projectSpaceFlowsJson(rows_json: string, include_null_summary: boolean): string;

export function projectJoinRequestsPageJson(rows_json: string, space_id: string, limit: number): string;

export function decideCrossSpaceTransferGate(has_proposal: boolean, proposal_status: string | undefined, proposal_channel_id: string | undefined, proposal_space_id: string | undefined, proposal_target_space_id: string | undefined, has_outbound: boolean, has_inbound: boolean, channel_id: string, root_space_id: string, target_space_id: string, actor_is_snapshot_admin: boolean, has_move_tree: boolean, move_tree_len: number): ControlGateResult;

export function decideCreateChannelChecks(has_check: boolean, has_space: boolean, channel_exists: boolean, role: string | undefined, requested_metadata_json: string | undefined, principal_id: string): CreateChannelChecksDecision;

export function serializeChannelJson(identity_json: string, metadata_json: string | undefined, created_by: string | undefined, mode: string, visibility_scope_id: string, history_head_sequence: number, content_revision: number, visible_human_ids: readonly string[], member_presence_json: string, created_at_iso: string, updated_at_iso: string): SerializeChannelResult;

export function extractDeletedChannelVersionsJson(deleted_ids: readonly string[], projection_mutations_json: string, fallback_version: number): string;

export function partitionChannelPublicRoutesJson(rows_json: string): string;

export function serializeSpaceJson(row_json: string, members_json: string, agent_creation_policy: string | undefined, automation_creation_policy: string | undefined, has_pending_count: boolean, pending_count: number): string;

export function buildArchiveStopTargetsJson(live_rows_json: string): string;

export function decideMembershipRoutePayload(has_source: boolean, commit_sequence: number, head_updated_at: string | undefined, role: string | undefined, has_membership_version: boolean, membership_version: number, membership_updated_at: string | undefined): MembershipRoutePayload;

export function decideTransferProposalReplay(has_existing: boolean, existing_channel_id: string | undefined, existing_target_space_id: string | undefined, existing_has_parent: boolean, existing_created_by_id: string | undefined, existing_created_by_kind: string | undefined, channel_id: string, target_space_id: string, principal_kind: string, principal_id: string): TransferProposalReplayDecision;

export function verifyMoveTreeSnapshot(actual_ids: readonly string[], actual_versions: readonly number[], expected_ids: readonly string[], expected_versions: readonly number[]): boolean;

export function applyChannelMetadataPatchJson(root_name: string, root_metadata_json: string, patch_json: string, restored_row_json: string | undefined, at: string): ChannelMetadataPatchResult;

export function decideChannelConfigurePreflight(has_root: boolean, root_mode: string | undefined, root_version: number, has_expected_version: boolean, expected_version_input: number, actor_role: string | undefined, has_summary_author: boolean, has_transfer: boolean, has_mode: boolean, has_topic: boolean, has_space_id: boolean, has_restore_rev: boolean, restore_rev: number, has_name: boolean, automatic_name: boolean, has_summary: boolean, has_expected_rev: boolean, expected_rev: number, current_metadata_rev: number): ControlGateResult;

export function decideJoinOpenSpace(has_space: boolean, deletion_pending: boolean, join_policy: string | undefined, has_existing_member: boolean): JoinOpenSpaceDecision;

export function decideAcceptSpaceInvite(invite_status: string, has_expires_at: boolean, expires_at_ms: number, now_ms: number, has_max_uses: boolean, max_uses: number, use_count: number, accepted_by_user_id: string | undefined, actor_user_id: string, requires_approval: boolean, has_member: boolean, has_profile_fields: boolean): AcceptSpaceInviteDecision;

export function decideChannelAccessMutation(kind: string, actor_user_id: string, subject_kind: string, subject_id: string, has_channel: boolean, channel_mode: string | undefined, actor_role: string | undefined, has_subject: boolean, has_grant: boolean, grant_version: number, has_expected: boolean, expected_input: number): ChannelAccessMutationDecision;

export function decideSpaceMemberMutation(kind: string, actor_user_id: string, target_user_id: string, has_expected: boolean, expected_input: number, has_current: boolean, current_role: string | undefined, current_version: number, reads_only_current: boolean, reads_only_next: boolean): SpaceMemberMutationDecision;

export function decideMemberCreationPolicy(agent_input: string | undefined, auto_input: string | undefined, has_expected: boolean, expected_input: number, has_current: boolean, current_agent: string | undefined, current_auto: string | undefined, current_version: number): MemberCreationPolicyDecision;

export function mergeSpaceDeletionsJson(per_shard_json: string): string;

export function decideSpaceRestorePolicy(has_deletion: boolean, deletion_owner_id: string | undefined, deletion_state: string | undefined, actor_user_id: string, required_user_ids: readonly string[], prefetched_user_ids: readonly string[], deleted_account_ids: readonly string[]): SpaceRestoreDecision;

export function collectSortedUniqueIds(owner_id: string, member_ids: readonly string[]): string[];

export function decideSpaceMutationPolicy(kind: string, has_expected_version: boolean, expected_version_input: number, current_version: number, actor_role: string | undefined, has_closure: boolean, closure_mode: string | undefined, current_owner_id: string, actor_user_id: string, has_other_members: boolean, scheduled_state: string | undefined, scheduled_owner_id: string | undefined): SpaceMutationPolicyDecision;

export function normalizeSpaceFlowLimit(has_limit: boolean, limit: number, default_val: number, max_val: number): number;

export function validateMetadataHistoryBounds(has_before: boolean, before_rev: number, has_rev: boolean, rev: number, limit: number): ControlGateResult;

export function validateSpaceInviteLimits(has_expires: boolean, expires_in_hours: number, has_max_uses: boolean, max_uses: number): ControlGateResult;

export function computeChannelNameStorageKey(portable_name: string, channel_id: string): string;

export function validateSpaceExpectedVersion(has_value: boolean, value: number, minimum: number): ControlGateResult;

export function validateSpacePageLimit(has_value: boolean, value: number, max_page: number): SpacePageLimitResult;

export function validateMachineIssueBatchUniqueness(control_ids: readonly string[], run_ids: readonly string[], max_batch: number): ControlGateResult;

export function validateMachineStatusBatchIds(control_ids: readonly string[], max_batch: number): ControlGateResult;

export function planMachineSnapshotRoutes(runs_json: string, received_ms: number, has_captured_ms: boolean, captured_ms: number, window_ms: number): SnapshotRoutesPlan;

export function buildUnansweredSpawnReportsJson(rows_json: string, owner_user_id: string, owner_email: string, machine_id: string, host_id: string, connection_epoch: number, spawn_detail: string): UnansweredSpawnReportsResult;

export function projectDaemonRowJson(row_json: string, created_at_iso: string, updated_at_iso: string, unanswered_since_iso: string | undefined, codex_voice_failed_at_iso: string | undefined): string;

export function mergeDaemonCommitMetadataJson(updates_metadata: boolean, input_metadata_json: string | undefined, existing_metadata_json: string | undefined, parsed_input_harnesses_json: string | undefined, parsed_existing_harnesses_json: string | undefined, input_harnesses_captured_ms: number, existing_harnesses_captured_ms: number): string;

export function projectActivationReceiptJson(row_json: string, explicit_receipt_id: string | undefined): string;

export function deduplicateResourceHistoryBuckets(observed_ms: readonly number[]): ResourceHistoryBucketResult;

export function normalizeTextTaskTargets(owner_ids: readonly string[], machine_ids: readonly string[], max_targets: number): TextTaskTargetBatch;

export function validateCommandStatusMatchJson(row_command_type: string, expected_command_type: string, payload_json: string, expected_json: string): boolean;

export function validateExactCommandResultJson(command_type: string, issued_json: string, event_type: string, payload_json: string, control_id: string, phase: string, allowed_keys: readonly string[], parsed_message: string | undefined): ExactResultCheck;

export function validateRenewExpectedJson(expected_json: string, issued_json: string): ControlGateResult;

export function evaluateMachineLeaseFence(action: string, fence: string, connection_epoch: number, lease_daemon_epoch_matches: boolean, lease_owner: string, lease_generation: number, entity_version: number, cmd_status: string, cmd_lease_owner: string | undefined, cmd_lease_gen: number, cmd_version: number, cmd_lease_live: boolean, cmd_type: string, lease_until_ms: number, updated_at_ms: number, created_at_ms: number, observed_at_ms: number, skew_ms: number): LeaseFenceResult;

export function validateIssueSleepOrRecoverPayload(command_type: string, payload_json: string): ControlGateResult;

export function requiredHarnessCapabilities(preset_id: string, action: string, is_login_action: boolean, is_quota_access_action: boolean): HarnessCapabilityCheck[];

export function prepareDaemonCommitPlan(action: string, has_current: boolean, current_status: string | undefined, has_capabilities: boolean, observed_hostname: string | undefined, display_name: string | undefined): DaemonCommitPlan;

export function decideActivationAdvance(row_json: string, payload_json: string, connection_epoch: number): ActivationAdvanceDecision;

export function verifyActivationDbEvidence(adopted_run_ids: readonly string[], terminal_run_ids: readonly string[], routes_json: string, runs_json: string, evidence_json: string): ControlGateResult;

export function decideActivationPrepare(row_json: string, payload_json: string, connection_epoch: number, max_limit: number): ActivationPrepareDecision;

export function decideActivationBegin(artifact_sha256: string, nonce_len: number, has_existing: boolean, existing_tx_id: string | undefined, existing_nonce_digest: string | undefined, existing_artifact: string | undefined, existing_source_epoch: number, existing_phase: string | undefined, tx_id: string, nonce_digest: string, source_epoch: number, daemon_epoch: number, rollback: boolean): ActivationBeginDecision;

export function activationMayClaimEpoch(has_row: boolean, phase: string | undefined, provisional_epoch: number, connection_epoch: number): boolean;

export function decideMachinePreCommitGuard(action: string, has_current: boolean, current_owner_id: string | undefined, current_machine_id: string | undefined, current_hostname: string | undefined, current_status: string | undefined, current_epoch: number, owner_user_id: string, machine_id: string, observed_host_id: string, host_derived: boolean, has_input_epoch: boolean, input_epoch: number, has_existing_enrollment: boolean, enrollment_daemon_id: string | undefined, enrollment_owner_id: string | undefined, enrollment_action: string | undefined, daemon_id: string, activation_phase: string | undefined): PreCommitDaemonDecision;

export function decideInlineLeaseTarget(action: string, has_inline_claim: boolean, has_requested_epoch: boolean, requested_epoch: number, has_requested_lease_ms: boolean, requested_lease_ms: number, has_current: boolean, current_status: string | undefined, current_epoch: number, capabilities: readonly string[]): InlineLeaseDecision;

export function shouldStoreMachineReplay(replayable_is_false: boolean, action: string, event_type: string | undefined, snapshot_complete_is_true: boolean): boolean;

export function validateMachinePrincipal(action: string, owner_user_id: string, machine_id: string, principal_kind: string | undefined, principal_id: string | undefined, principal_owner_user_id: string | undefined, principal_machine_id: string | undefined, principal_host_id: string | undefined): ControlGateResult;

export function isValidMachineCommandType(command_type: string): boolean;

export function classifyMachineAction(action: string, machine_id: string): MachineActionFlags;

export function isHostDerivedMachineId(machine_id: string): boolean;

export function isFullSha256Hex(value: string): boolean;

export function utf8PrefixUpperBound(prefix: string): string | undefined;

export function projectAuthorizedBlocksJson(rows_json: string, container_can_write: boolean, home_access_json: string, principal_kind: string, principal_id: string | undefined): string;

export function projectEventRowJson(row_json: string, occurred_at_iso: string): string;

export function projectPlacementRowJson(row_json: string, placed_at_iso: string, updated_at_iso: string, removed_at_iso: string | undefined): string;

export function intersectUserIds(left: readonly string[], right: readonly string[]): string[];

export function decideContainerPosition(after_block_id: string | undefined, under_block_id: string | undefined, local_sequence: number, max_pos: string | undefined, tail_pos: string, target_found: boolean, target_pos: string | undefined, target_parent_id: string | undefined, target_block_id_row: string | undefined, between_pos: string | undefined): ContainerPositionDecision;

export function decideEditBlockContentPolicy(view_can_read: boolean, home_can_read: boolean, is_home_container: boolean, is_placed_in_view: boolean, home_can_write: boolean, home_container_id: string, home_container_kind: string, block_kind: string, author_kind: string, author_id: string, actor_kind: string, actor_id: string, has_expected_version: boolean, expected_version: number, current_version: number, principal_kind: string, agent_suggest_only: boolean): EditBlockPolicyDecision;

export function decideTransferHomeWideningAndCap(widens: boolean, reason: string | undefined, from_level: string, to_level: string, old_is_admin: boolean, confirmed: boolean, keep_in_old_home: boolean, active_count: number, old_has_row: boolean, max_cross_placements: number): ControlGateResult;

export function decideTransferHomeAccess(old_can_read: boolean, old_can_write: boolean, new_can_read: boolean, new_can_write: boolean, is_same_container: boolean): TransferAccessDecision;

export function decidePlaceBlockPolicy(home_can_read: boolean, target_can_read: boolean, target_can_write: boolean, is_same_as_home: boolean, already_active: boolean, active_count: number, max_cross_placements: number): ControlGateResult;

export function resolvePageRestrictionChain(page_ids: readonly string[], parent_page_ids: readonly string[], access_modes: readonly string[], target_page_id: string): PageRestrictionChainResult;

export function classifyPageExposureProfile(is_open: boolean, is_published: boolean, has_nearest_restricted: boolean, grant_keys: readonly string[], guest_emails: readonly string[]): ExposureProfileResult;

export function evaluateTransferExposureWidening(from_level: string, from_kind: string, to_level: string, to_kind: string, to_published: boolean, to_has_guests: boolean, from_grantees: readonly string[], to_grantees: readonly string[]): ExposureWideningResult;

export function filterBlockSearchIndices(bodies: readonly string[], terms: readonly string[], limit: number): number[];

export function parseBlockSearchTerms(query: string, max_terms: number): string[];

export function clampBlockQueryLimit(has_limit: boolean, limit: number, default_limit: number, max_limit: number): number;

export function decideBlockActorRef(principal_kind: string, principal_id: string | undefined, principal_label: string | undefined): BlockActorDecision;

export function extractBlockBodyText(head_revision_body: string | undefined, preview_body: string | undefined, preview_body_preview: string | undefined): string;

export function normalizeBlockHeadingSlug(value: string | undefined): string | undefined;

export function normalizeBlockAuthorKind(value: string | undefined): string;

export function normalizeUnifiedBlockKind(value: string | undefined, container_kind: string): string;

export function normalizeBlockContainerKind(value: string | undefined): string;

export function normalizeBlockRole(has_role: boolean, role: string | undefined, container_kind: string): string | undefined;

export function validateBlockBoundedText(value: string, max_len: number): string | undefined;

export function resolvePublicLaunchFailureMessage(code: string | undefined, startup_failure_summary: string | undefined): string;

export function resolvePublicLaunchFailureCode(code: string | undefined, startup_failure_code: string | undefined): string | undefined;

export function isSpawnFailureCode(code: string): boolean;

export function publicRuntimeErrorCode(value: string): string | undefined;

export function computeRunEndRestState(resumable: boolean, has_stop_request: boolean, previous_run_status: string, next_run_status: string, rest_reason: string | undefined, run_id: string | undefined, status_phase_before_ready: boolean, wrapper_startup_failed: boolean): string | undefined;

export function isResumableChannelRun(resume_session_key: string | undefined, has_instance_deletion: boolean, has_instance_handoff: boolean, routed_as: string | undefined, has_automation_id: boolean): boolean;

export function validateContinuationSourceFields(has_schema_version: boolean, schema_version: number, kind: string | undefined, source_message_id: string | undefined, source_mention: string | undefined, source_instance_id: string | undefined, source_run_id: string | undefined, target_instance_id: string | undefined, source_name: string | undefined, has_source_ordinal: boolean, source_ordinal: number, has_source_message_version: boolean, source_message_version: number, handoff_source_agent_name: string | undefined, has_handoff_ordinal: boolean, handoff_ordinal: number): boolean;

export function stripContinuationMentionPrefix(source_mention: string): string | undefined;

export function resolveContinuationMachineConstraint(machine_id: string | undefined, has_source_message_id: boolean, has_selection_machine: boolean, selection_has_error: boolean, has_conditions_machine: boolean): string | undefined;

export function encodeInvocationPageCursorFields(scope: string, has_launch: boolean, launch_ts: string, launch_id: string, has_rejection: boolean, rejection_ts: string, rejection_id: string, rejection_ord: number, has_continuation: boolean, continuation_ts: string, continuation_id: string, has_execution: boolean, execution_ts: string, execution_id: string, has_target: boolean, target_ts: string, target_id: string): string | undefined;

export function decodeInvocationPageCursorStruct(raw: string, scope: string): DecodedInvocationCursor;

export function projectInvocationProgressJson(sentinel_json: string, observed_at: string, observed_at_ms: number, has_task_execution: boolean, has_operation_failure: boolean, operation_failure_code: string | undefined, operation_failure_diagnostic_id: string | undefined): string;

export function selectReusableChannelInstanceCandidate(candidates: readonly ReusableCandidateInput[], policy_is_any: boolean, space_id: string | undefined, target_owner_user_id: string | undefined, target_machine_id: string | undefined, target_harness: string | undefined, has_tag_machine: boolean, requested_repo: string | undefined, requested_pwd: string | undefined, requested_model: string | undefined, requested_effort: string | undefined): ReusableSelectionResult;

export function parseReusableInstanceRowJson(sentinel_json: string): string;

export function summarizePageChangeGlimpses(kinds: readonly string[], max_glimpses: number): PageChangeGlimpseSummary;

export function baseRevisionForChange(revision: number, has_based_on: boolean, based_on: number): BaseRevisionResult;

export function clampRecentChangesLimit(has_raw: boolean, raw: number): number;

export function resolveChannelPublished(mode: string, has_published_at: boolean): boolean;

export function resolveChannelCreator(xmatrix_created_by: string | undefined, created_by: string | undefined, fallback: string | undefined): string | undefined;

export function resolveMessageRowScalars(timeline_seq_num: number, position: string | undefined, parent_message_id: string | undefined, entity_version_num: number, has_record_encoded_bytes: boolean, record_encoded_bytes_num: number): MessageRowScalars;

export function classifyReadMessagePreview(is_nullish: boolean, is_plain_obj: boolean, has_string_body: boolean, has_plain_snapshot: boolean): number;

export function encodeStoredMessagePreview(body_preview: string, snapshot_sentinel_json: string, has_shielded_surrogates: boolean): StoredMessagePreviewResult;

export function defaultBlockRevisionRetentionPolicy(): BlockRevisionRetentionPolicyData;

export function parseDatabaseFailureExtrasJson(failure_slots: readonly string[], lock_wait_slots: readonly string[], read_wait_slots: readonly string[], legacy_attempts: string): string;

export function encodeDatabaseFailureExtrasJson(attempts_json: string): string;

export function normalizeDatabaseFailureEvidenceJson(sentinel_json: string, is_error: boolean, error_message: string, is_circuit_open: boolean, circuit_retry_after_ms: number): string;

export function parseDatabaseFailureEvidenceJson(sentinel_json: string): string;

export function classifyDatabaseErrorCodeFields(is_error: boolean, supplied_code: string | undefined, message: string, fallback: string): string;

export function isRetryablePlainDatabaseDriverMessage(message: string): boolean;

export function classifyHyperdriveProviderReasonFields(is_error: boolean, supplied_code: string | undefined, message: string): string | undefined;

export function isDatabaseRetryableEvidenceCode(code: string): boolean;

export function isDatabaseTransportCode(code: string): boolean;

export function isDatabaseConnectivityCode(code: string): boolean;

export function isSqlstateClass08(code: string): boolean;

export function databaseFailureCodeTables(): DatabaseFailureCodeTables;

export function databaseDriverErrorSpecs(): DatabaseDriverMessageSpecRow[];

export function connectivityBreakerReleaseProbe(snap: BreakerSnapshot, now: number): BreakerSnapshot;

export function connectivityBreakerFailure(snap: BreakerSnapshot, now: number, code: string, operation: string, query_name: string): BreakerSnapshot;

export function connectivityBreakerSuccess(): BreakerSnapshot;

export function connectivityBreakerAdmit(snap: BreakerSnapshot, now: number): BreakerAdmitResult;

export function connectivityBreakerInitial(): BreakerSnapshot;

export function isInventoryModelCatalogEligible(harness: string, env_enabled: boolean, has_inventory: boolean, item_installed: boolean, has_model_ids: boolean, has_launch: boolean, launch_runtime: string, item_path: string, launch_backend: string, runtime_args_len: number, acp_args_len: number, acp_arg0: string): boolean;

export function isBeforeOpenCodeSignIn(harness: string, has_observed: boolean, observed_ms: number, has_signed_in: boolean, signed_in_ms: number): boolean;

export function checkDirectoryCacheMode(cache_mode: string, directory_name: string): string | undefined;

export function checkDirectoryPlacementMatch(row_shard_id: string, row_placement_epoch: number, expected_shard_id: string, expected_placement_epoch: number, stale_message: string): string | undefined;

export function registrationKeyValuesArray(space_id: string, owner_user_id: string, machine_id: string, harness: string): string[];

export function effectiveExecutionRevision(revision: number, has_execution_revision: boolean, execution_revision: number): number;

export function normalizeRegistrationSpaceState(stored: string | undefined): string | undefined;

export function trimRepositoryCatalog(repositories: readonly string[], has_descriptions: boolean, desc_keys: readonly string[], desc_values: readonly string[]): TrimmedRepositoryCatalog;

export function stripRepoPrefix(reference: string): string;

export function isValidCommandPrincipalKind(kind: string): boolean;

export function validateCommandHexDigest(value: string): string | undefined;

export function validateCommandNonnegative(value: number): boolean;

export function validateCommandPositive(value: number, maximum: number): boolean;

export function validateCommandInteger(value: number, minimum: number, maximum: number): boolean;

export function validateCommandText(value: string, maximum: number): string | undefined;

export function checkPredecessorTerminalAndHandoff(prev_meta_json: string, source_kind: string, source_run_id: string, source_instance_id: string, source_message_id: string, target_instance_id: string): string;

export function validateTargetModelName(model: string | undefined): string | undefined;

export function projectAgentStopJson(row_json: string, target_harness: string | undefined): string | undefined;

export function projectSerializedInstanceJson(row_json: string): string;

export function projectPostgresRunJson(row_json: string): string;

export function projectKillTargetsPageJson(rows_json: string, limit: number, include_handoff_fields: boolean): string;

export function resolveEffectiveBirthplaceInstanceId(channel_id: string, instance_id: string | undefined, has_ordinal: boolean, ordinal: number): string | undefined;

export function projectBirthplaceFromRowJson(row_json: string): string | undefined;

export function evaluateRebornTargetSelection(authorized: boolean, target_count: number, has_deletion: boolean): RebornTargetDecision;

export function isAgentLaunchRetryEligible(state: string, retryable: boolean, run_status: string, error_stage: string): boolean;

export function planAgentLaunchUpdate(current_state: string, target_state: string, has_admitted_at: boolean, has_spawned_at: boolean, retryable: boolean, has_run_id: boolean): AgentLaunchUpdatePlan;

export function sanitizeDiagnosticsPageJson(page_json: string, run_id: string | undefined): string;

export function validateDiagnosticsInput(has_channel_id: boolean, has_run_id: boolean, limit: number, has_source_message_ids: boolean, source_message_ids_is_array: boolean, source_message_ids_len: number): RuntimeSimpleValidation;

export function planConnectInstance(same_channel: boolean, run_status: string, valid_instance_status: boolean, has_launch_id: boolean, launch_state: string): ConnectInstancePlan;

export function planInstanceTransition(version_matches: boolean, expected_run_matches: boolean, has_expected_run_id: boolean, expected_run_is_string: boolean, has_delete_phase: boolean, delete_phase: string, has_delete_control_id: boolean, delete_control_id_is_string: boolean, has_terminal: boolean, terminal: boolean, target_status: string, current_status: string, target_is_live: boolean, current_is_live: boolean, run_is_active: boolean, has_deletion: boolean, deletion_matches_commit: boolean): InstanceTransitionPlan;

export function planHandoffFence(has_deletion: boolean, has_existing_handoff: boolean, same_source_and_successor: boolean): RuntimeSimpleValidation;

export function decidePresentationReconcile(exact_xmin: boolean, superseded_or_applied: boolean, rolled_back: boolean): PresentationReconcilePlan;

export function validatePresentationWriteInput(at_valid: boolean, has_status: boolean, is_live_status: boolean, has_expected_version: boolean, has_run_id: boolean, has_presence_seq: boolean): RuntimeSimpleValidation;

export function validateRoutingRejectionItem(code: string, known_codes: readonly string[], source_mention: string): RuntimeSimpleValidation;

export function validateRecordRoutingRejectionsInput(command_prefix: string, is_array: boolean, count: number): RuntimeSimpleValidation;

export function evaluateIdleSleepTransition(resting: boolean, run_status: string, resumable: boolean, has_stop_request: boolean, has_previous_idle_sleep: boolean): IdleSleepDecision;

export function resolveMutateRouteTargets(kind: string): MutateRouteTargets;

export function isValidRuntimeMutateKind(kind: string): boolean;

export function isValidRebornState(state: string): boolean;

export function isDiagnosticOpaqueCode(code: string): boolean;

export function isTypedRegistrationRejectionCode(code: string): boolean;

export function classifyStopReceiptPhase(status: string, run_metadata_json: string): string;

export function parseRuntimeInstanceCursor(raw: string | undefined, is_string: boolean): RuntimeCursorResult;

export function isPresentationQuotaOutageCode(code: string): boolean;

export function planPagePublishTransition(gate_status: number, row_exists: boolean, currently_published: boolean, current_public_history: boolean, has_current_public_slug: boolean, has_requested_published: boolean, requested_published: boolean, has_requested_public_history: boolean, requested_public_history: boolean, has_slug_update: boolean): PagePublishPlan;

export function checkPageMoveCycle(ancestor_ids: readonly string[], page_id: string, max_depth: number): PageDocumentValidation;

export function validatePageUpdateInput(has_before: boolean, has_after: boolean, has_parent: boolean, parent_is_null: boolean, has_access_mode: boolean, has_access_list: boolean, access_list_len: number, actor_role: string, effective_access_mode: string): PageUpdateValidation;

export function collectBlameConversationIds(revisions_conv_ids_json: string, max_conversations: number): string[];

export function collectBlameNamedRevisions(runs: readonly number[]): string[];

export function planPromoteRevision(is_agent: boolean, agent_suggest_only: boolean, has_source: boolean, source_kind: string, storage_mode: string): PromotePolicyPlan;

export function planCommitEditTrailEntriesJson(space_id: string, page_id: string, conversation_ids: readonly string[], blocks: readonly string[], actor_kind: string, actor_id: string, actor_name: string, revision: number, base_revision: number, now: string): string;

export function planCommitStorageMode(is_suggestion: boolean, blocks_enabled: boolean, current_storage_mode: string, head_check_ok: boolean, head_check_reason: string, next_check_ok: boolean, next_check_reason: string, mirror_revisions: boolean): CommitStorageModePlan;

export function planCommitEdit(conversation_ids: readonly string[], block_ids: readonly string[], base_revision: number, head_revision: number, kind: string, is_agent: boolean, agent_suggest_only: boolean): CommitEditPlan;

export function validatePageCreateAccess(access_mode: string, has_parent: boolean, actor_role: string, root_count: number): PageDocumentValidation;

export function filterNornTaggedBlockBodiesJson(sql_rows_json: string, extra_bodies_json: string, keyword: string): string;

export function mergeSearchCandidatesJson(sql_rows_json: string, extra_rows_json: string, limit: number): string;

export function validatePageSearchQuery(raw: string): string | undefined;

export function decidePageAccessQuery(principal_kind: string, has_run_proof: boolean, write: boolean): PageAccessQueryPlan;

export function validateHumanReadActor(principal_id: string, principal_label: string | undefined, role: string | undefined, channel_authorized: boolean): HumanReadActorPlan;

export function planOpenBundlePrefetch(edited_ids: readonly string[], accessible_tree_ids: readonly string[], prefetched_row_page_ids: readonly string[], max_edit_revisions: number): OpenBundlePrefetchPlan;

export function checkBracketedEditWindowMatch(prev_revision: number, prev_ids: readonly string[], next_revision: number, next_ids: readonly string[]): boolean;

export function planConversationPages(accessible_page_ids: readonly string[], link_page_ids: readonly string[], link_sources: readonly string[], max_pages: number): ConversationPagesPlan;

export function assembleAgentsOnPagesJson(rows_json: string, open_discussions_json: string, readable_ids: readonly string[], presence_json: string): string;

export function projectPublicHistoryRevisionsJson(head_revision: number, rows_json: string): string;

export function planCommentUpdateGuard(has_status: boolean, principal_kind: string, has_run_proof: boolean): CommentUpdateGuardPlan;

export function validatePageLinksQuery(has_page_id: boolean, has_conversation_id: boolean): PageLinksQueryValidation;

export function mergeUniqueCappedIds(first: readonly string[], second: readonly string[], cap: number): string[];

export function filterLinkReferenceIds(page_ids: readonly string[], short_page_ids: readonly string[]): LinkReferenceFilterResult;

export function isValidPageLinkSource(source: string): boolean;

export function validateGuestEmailsBatch(raw_emails: readonly string[], is_array: boolean, max_per_request: number): GuestEmailBatchValidation;

export function projectPageSharingJson(tree_json: string, page_id: string, people_json: string, guests_json: string, max_depth: number, unnamed_title: string): string | undefined;

export function decideResolveByPublicId(rows_json: string, target_id: string, route_public_id: string, is_member_reader: boolean, guest_page_ids: readonly string[], max_depth: number): ResolvePublicIdDecision;

export function resolveSharedReadAudience(rows_json: string, page_id: string, member_page_ids: readonly string[], guest_page_ids: readonly string[], max_depth: number): SharedReadAudiencePlan;

export function evaluatePullRequestPagePlan(pages_json: string, page_id: string, block_id: string | undefined, max_depth: number): PullRequestPagePlan;

export function collectSpentOneShotPrograms(terminal_names: readonly string[], present_names: readonly string[]): string[];

export function planDreamSnapshotSelectionJson(tree_json: string, max_pages: number, max_depth: number): string;

export function planBriefingChangesJson(tree_json: string, spans_json: string, allowed_page_ids: readonly string[], has_allowed_filter: boolean, unnamed_title: string): string;

export function filterPersonalRestrictedPagesJson(rows_json: string, cutoff_ms: number, limit: number, max_depth: number, unnamed_title: string): string;

export function validateHumanRevisionAction(principal_kind: string, human_error_code: string, revision: number, trunc_first: boolean, invalid_msg: string): PageRevisionValidation;

export function clampPageListLimit(raw_limit: number, has_limit: boolean, default_val: number, min_val: number, max_val: number): number;

export function computeSummaryResultFromRevision(previous_revision: string | undefined, revision: number): number;

export function validateRecordPageSummary(summary: string, revision: number, has_result: boolean, result_kind: string, result_text: string, allowed_kinds: readonly string[]): PageSummaryValidation;

export function validateSetPageSummary(summary: string, base_revision: number): PageSummaryValidation;

export function planMessageHistoryQuery(order: string, raw_limit: number, max_history_page: number, has_before: boolean, before_time_valid: boolean, has_before_seq: boolean, has_after_seq: boolean, has_before_pos: boolean, has_after_pos: boolean, has_before_msg_id: boolean, has_after_msg_id: boolean, has_message_id: boolean, has_doc_endpoints: boolean, has_author_kind: boolean, author_kind: string, has_expand_folded_to: boolean, expand_folded_to: number, positions_valid: boolean): MessageHistoryQueryPlan;

export function validateSearchCandidatesInput(principal_kind: string, limit: number, max_limit: number, has_author_kind: boolean, author_kind: string): SearchCandidatesValidation;

export function validateAttachmentAuthorityRow(source_channel_id: string | undefined, source_mode: string | undefined, object_key: string | undefined, content_hash: string | undefined, has_encoded_bytes: boolean, encoded_bytes: number, is_inline_media: boolean, expected_inline_hash: string, has_mime_and_name: boolean, has_version: boolean, version: number, channel_id: string, message_id: string, channel_metadata_json: string): AttachmentAuthorityValidation;

export function projectInlineMediaSizesJson(rows_json: string): string;

export function filterValidSha256Hashes(hashes: readonly string[], cap: number): string[];

export function planAcknowledgeSequence(has_sequence: boolean, requested_sequence: number, has_message_id: boolean, message_found: boolean, message_sequence: number, has_fresh_ink_update: boolean, committed_sequence: number): AcknowledgeSequencePlan;

export function verifyLockedSenderRepairCandidatesJson(repairs_json: string, rows_json: string, agent_id: string): boolean;

export function planSenderSnapshotRepairs(principal_kind: string, message_ids: readonly string[]): SenderRepairPlan;

export function decideQuestionnaireSettlement(has_candidate: boolean, has_asked_by: boolean, asked_by_instance_id: string, author_kind: string, author_id: string, already_settled: boolean, settlement_state: string, has_route: boolean): QuestionnaireSettleDecision;

export function planAttachmentMutationJson(action: string, attachments_json: string, remove_attachment_id: string, sealed_json: string, sealed_is_array: boolean): AttachmentMutationPlan;

export function planAnnotationMutationJson(kind: string, action: string, principal_kind: string, annotations_json: string, annotation_id: string, expected_annotation_version: number, doc_comment_namespace: string, existing_ns_reserved: boolean, incoming_ns_reserved: boolean): AnnotationMutationPlan;

export function planReactionMutationJson(reactions_json: string, emoji: string, reactor_label: string, principal_kind: string, principal_id: string, message_id: string, channel_id: string): ReactionMutationPlan;

export function checkLockedPatchCandidate(op_kind: string, candidate_version: number, expected_version: number, has_recalled_at: boolean, has_payload_bundle: boolean): LockedPatchCandidateCheck;

export function planDocumentPatchBatchOrder(message_ids: readonly string[]): PatchBatchOrderPlan;

export function projectCandidateWorkspacesJson(workspace_references: readonly string[], valid_repo_refs: readonly string[], repo_descriptions_json: string, directories_json: string, machine_id: string): string;

export function buildDispatchedInferredConditionsJson(selection_index: number, has_tag_harness: boolean, has_tag_machine: boolean, has_tag_effort: boolean, has_tag_repo: boolean, has_tag_pwd: boolean, harness: string, machine_id: string, machine_name: string | undefined, resolved_model: string | undefined, selected_effort: string | undefined, workspace_repo: string | undefined, workspace_cwd: string | undefined): string | undefined;

export function buildMachineWorkspaceBatchJson(candidates_json: string): string;

export function evaluateRecheckEditedByActor(targets_json: string, actor_user_id: string, body_hash: string, input_version: number): boolean;

export function planReconnectingPartition(offered_count: number, waiting_count: number, blocked_count: number, dropped_other: boolean, all_blocked_offline: boolean): ReconnectingPartitionPlan;

export function resolveHarnessUpdatePlatform(platform: string): string | undefined;

export function evaluateRoutableLaunchPlan(daemon_count: number, runtime_default_only: boolean, supports_optional_model: boolean, workspace_references: readonly string[], registered_workspace_ids: readonly string[], managed_workspace: boolean, supports_managed: boolean): RoutableLaunchPlan;

export function evaluateAccountBillingRefusal(is_billing_refusal_row: boolean, has_replied_at_ms: boolean, replied_at_ms: number, has_fact_observed_ms: boolean, fact_observed_ms: number): boolean;

export function evaluateCandidateSignedOut(harness_login: string, has_inventory_observed_ms: boolean, inventory_observed_ms: number, has_signed_out_at_ms: boolean, signed_out_at_ms: number, has_replied_at_ms: boolean, replied_at_ms: number): boolean;

export function computeAllowedSummonSkipCountsJson(allowed_texts: readonly string[], selected_texts: readonly string[]): string;

export function evaluateRecoverIntentRow(same_channel: boolean, same_source_msg: boolean, same_selection_index: boolean, same_body_hash: boolean, state: string, valid_request_obj: boolean): RecoverIntentDecision;

export function evaluateCommitIntentFence(row_exists: boolean, same_run_id: boolean, same_request_digest: boolean, row_state: string, has_source: boolean, same_source_revision: boolean, same_source_body_hash: boolean): CommitFenceDecision;

export function validateLaunchConditionsMatch(has_options_error: boolean, use_runtime_default: boolean, has_tag_model: boolean, written_model_preferred: boolean, has_tag_repo: boolean, expected_repo_ref: string, workspace_ref: string | undefined, has_tag_pwd: boolean, has_tag_machine: boolean, machine_ok: boolean, has_tag_harness: boolean, canonical_tag_harness: string, key_harness: string, tag_model: string, req_model: string, model_resource: string, has_tag_effort: boolean, tag_effort: string, req_effort: string, params_match: boolean): boolean;

export function isBareSummonBurst(summon_text: string | undefined, has_source_message_id: boolean, has_quota_retry: boolean, has_handoff_source: boolean, has_launch_conditions: boolean, body: string): boolean;

export function validatePrepareLaunchRequest(harness_refused: boolean, space_matches: boolean, req_harness_matches: boolean, selection_index: number, has_use_runtime_default: boolean, use_runtime_default_is_true: boolean, has_req_model: boolean, has_model_resource: boolean, has_preferred_model: boolean, preferred_model_valid: boolean, has_oneshot: boolean): LaunchSimpleValidation;

export function sameHarnessParameterValuesJson(left_json: string, right_json: string): boolean;

export function validateSelectedModelSelection(has_preferred_model: boolean, use_runtime_default: boolean, candidate_models_len: number, supports_native_model: boolean, has_native_match: boolean, selected_model: string, has_model_resource: boolean, effective_model_in_candidate: boolean): boolean;

export function validateLaunchTextField(value: string, is_string: boolean, maximum: number): boolean;

export function parseNornRetrySourceMessageId(source_message_id: string): NornRetrySource;

export function computeRegistrationAllowedModels(routing_models: readonly string[], has_config_model: boolean, config_model: string, grant_models: readonly string[], policy_models: readonly string[]): AllowedModelsResult;
