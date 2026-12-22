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
