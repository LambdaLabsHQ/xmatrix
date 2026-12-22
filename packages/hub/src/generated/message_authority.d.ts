// Generated from packages/hub/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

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

export function planAcknowledgeJson(channel_id: string, actor_json: string, input_json: string): MbtAuthorityDecision;

export function finalizeAppendResultJson(result_json: string, actor_kind: string, actor_id: string, run_owner_user_id: string | undefined, work_target_json: string, message_id: string, channel_id: string, body: string): string;

export function planAppendCommitJson(input_json: string): MbtAuthorityDecision;

export function planAppendPreflightJson(channel_id_raw: string, command_json: string, flags_json: string): MbtAuthorityDecision;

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

export function planSearchLoopStep(scanned: number, budget: number, result_count: number, result_limit: number, candidate_page_size: number, last_batch_count: number, last_requested: number, is_initial: boolean): MbtSearchStepDecision;

export function matchSearchCandidateJson(candidate_json: string, needle_lower: string, agent_name_lower: string | undefined): string;

export function planMessageSearchQuery(query: string, has_channel_id: boolean, has_from: boolean, has_resume_token: boolean): MbtSearchQueryPlan;

export function planBatchTailsFoldPhase2(underfilled_count: number, phase1_estimated_bytes: number, total_byte_budget: number): MbtBatchFoldPhase2Plan;

export function planBatchTailByteTrimsJson(channels_json: string, per_channel_budget: number, total_budget: number): string;

export function selectHistoryPageByBudget(candidate_wire_bytes: readonly number[], forward: boolean, page_byte_budget: number): MbtHistoryPageBudgetResult;

export function planHistoryRequest(has_after_sequence: boolean, has_after_position: boolean, order: string | undefined, has_limit: boolean, limit: number, has_expand_folded_to: boolean, expand_folded_to: number, max_fold_limit: number): MbtHistoryRequestPlan;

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

export function projectMessageOutlineEntriesJson(candidates_json: string): string;

export function buildMovedProductUpdateJson(product_json: string, entity_version_json: string, actor_snapshot_json: string, after_message_id: string | undefined): string;

export function buildTombstoneProductMessageJson(candidate_json: string, from_json: string, input_json: string): string;

export function validateProductThreadSummaryJson(summary_json: string): string;

export function projectProductMessageJson(input_json: string): string;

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
