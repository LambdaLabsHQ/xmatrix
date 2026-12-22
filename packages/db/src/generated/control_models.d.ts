// Generated from packages/db/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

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

export function projectSpaceFlowsJson(rows_json: string, include_null_summary: boolean): string;

export function projectJoinRequestsPageJson(rows_json: string, space_id: string, limit: number): string;

export function decideCrossSpaceTransferGate(has_proposal: boolean, proposal_status: string | undefined, proposal_channel_id: string | undefined, proposal_space_id: string | undefined, proposal_target_space_id: string | undefined, has_outbound: boolean, has_inbound: boolean, channel_id: string, root_space_id: string, target_space_id: string, actor_is_snapshot_admin: boolean, has_move_tree: boolean, move_tree_len: number): ControlGateResult;

export function decideCreateChannelChecks(has_check: boolean, has_space: boolean, channel_exists: boolean, role: string | undefined, requested_metadata_json: string | undefined, principal_id: string): CreateChannelChecksDecision;

export function serializeChannelJson(identity_json: string, metadata_json: string | undefined, created_by_json: string | undefined, mode: string, visibility_scope_id: string, history_head_sequence: number, content_revision: number, visible_human_ids: readonly string[], member_presence_json: string, created_at_iso: string, updated_at_iso: string): SerializeChannelResult;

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
