// Generated from packages/db/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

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

export function connectivityBreakerReleaseProbe(snap: BreakerSnapshot, now: number): BreakerSnapshot;

export function connectivityBreakerFailure(snap: BreakerSnapshot, now: number, code: string, operation: string, query_name: string): BreakerSnapshot;

export function connectivityBreakerSuccess(): BreakerSnapshot;

export function connectivityBreakerAdmit(snap: BreakerSnapshot, now: number): BreakerAdmitResult;

export function connectivityBreakerInitial(): BreakerSnapshot;

export function classifyDatabaseErrorCodeFields(is_error: boolean, supplied_code: string | undefined, message: string, fallback: string): string;

export function isRetryablePlainDatabaseDriverMessage(message: string): boolean;

export function classifyHyperdriveProviderReasonFields(is_error: boolean, supplied_code: string | undefined, message: string): string | undefined;

export function isDatabaseRetryableEvidenceCode(code: string): boolean;

export function isDatabaseTransportCode(code: string): boolean;

export function isDatabaseConnectivityCode(code: string): boolean;

export function isSqlstateClass08(code: string): boolean;

export function databaseFailureCodeTables(): DatabaseFailureCodeTables;

export function databaseDriverErrorSpecs(): DatabaseDriverMessageSpecRow[];

export function parseDatabaseFailureExtrasJson(failure_slots: readonly string[], lock_wait_slots: readonly string[], read_wait_slots: readonly string[], legacy_attempts: string): string;

export function encodeDatabaseFailureExtrasJson(attempts_json: string): string;

export function normalizeDatabaseFailureEvidenceJson(sentinel_json: string, is_error: boolean, error_message: string, is_circuit_open: boolean, circuit_retry_after_ms: number): string;

export function parseDatabaseFailureEvidenceJson(sentinel_json: string): string;

export function summarizePageChangeGlimpses(kinds: readonly string[], max_glimpses: number): PageChangeGlimpseSummary;

export function baseRevisionForChange(revision: number, has_based_on: boolean, based_on: number): BaseRevisionResult;

export function clampRecentChangesLimit(has_raw: boolean, raw: number): number;

export function resolveChannelPublished(mode: string, has_published_at: boolean): boolean;

export function resolveChannelCreator(xmatrix_created_by: string | undefined, created_by: string | undefined, fallback: string | undefined): string | undefined;

export function resolveMessageRowScalars(timeline_seq_num: number, position: string | undefined, parent_message_id: string | undefined, entity_version_num: number, has_record_encoded_bytes: boolean, record_encoded_bytes_num: number): MessageRowScalars;

export function classifyReadMessagePreview(is_nullish: boolean, is_plain_obj: boolean, has_string_body: boolean, has_plain_snapshot: boolean): number;

export function encodeStoredMessagePreview(body_preview: string, snapshot_sentinel_json: string, has_shielded_surrogates: boolean): StoredMessagePreviewResult;

export function defaultBlockRevisionRetentionPolicy(): BlockRevisionRetentionPolicyData;

export function selectReusableChannelInstanceCandidate(candidates: readonly ReusableCandidateInput[], policy_is_any: boolean, space_id: string | undefined, target_owner_user_id: string | undefined, target_machine_id: string | undefined, target_harness: string | undefined, has_tag_machine: boolean, requested_repo: string | undefined, requested_pwd: string | undefined, requested_model: string | undefined, requested_effort: string | undefined): ReusableSelectionResult;

export function parseReusableInstanceRowJson(sentinel_json: string): string;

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
