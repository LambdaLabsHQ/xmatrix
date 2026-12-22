// Generated from packages/db/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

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
