// Generated from packages/hub/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface ConnectFailureClosePlan {
  readonly action: string;
  readonly closeCode: number;
  readonly reason: string;
}

export interface DeviceAuthRoutePlan {
  readonly action: string;
  readonly status: number;
  readonly error: string;
  readonly rateScope: string;
  readonly rateLimit: number;
  readonly rateError: string;
  readonly rateMetricRouteGroup: string;
}

export interface DreamAppendHeaderParsed {
  readonly sequence: number;
  readonly committedAt: string;
}

export interface DreamGuardError {
  readonly blocked: boolean;
  readonly code: string;
  readonly status: number;
  readonly message: string;
}

export interface DreamScheduleInputs {
  readonly treeChanged: boolean;
  readonly elapsedSinceLastMs: number;
  readonly hasInFlight: boolean;
  readonly retryBackoffElapsed: boolean;
}

export interface FlushPlanGateInputs {
  readonly stale: boolean;
  readonly hasTail: boolean;
  readonly sameTail: boolean;
  readonly coveredEdit: boolean;
  readonly blockReadOnly: boolean;
}

export interface FlushVerdictPlan {
  readonly action: string;
  readonly errorCode: string;
  readonly errorMessage: string;
  readonly wantTailAppend: boolean;
  readonly writeEdits: boolean;
}

export interface FocusChannelValidation {
  readonly ok: boolean;
  readonly error: string;
}

export interface LeadingAppMentionParsed {
  readonly found: boolean;
  readonly appId: string;
  readonly actionId: string;
  readonly canonicalToken: string;
  readonly shieldedBody: string;
}

export interface MachineExecutePlan {
  readonly route: string;
  readonly errorCode: string;
  readonly action: string;
  readonly isRunLifecycleReplica: boolean;
}

export interface PresenceShownStatus {
  readonly status: string;
  readonly offlineReason: string;
}

export interface ProductFetchRoutePlan {
  readonly status: number;
  readonly domainKind: string;
  readonly error: string;
}

export interface ZeroSpanEditTransform {
  readonly nextStart: number;
  readonly nextEnd: number;
  readonly touched: boolean;
}

export function buildResolvedAnchorJson(start_chunk_id: string, start_char_offset: number, end_chunk_id: string, end_char_offset: number, doc_start: number, doc_end: number, backwards: boolean, single_chunk: boolean, text: string, window_token_json: string, char_end: number): string;

export function buildCommentMoveResultJson(id: string, has_version: boolean, version: number, chunk_id: string, payload_json: string, point_start_chunk_id: string, point_start_char_offset: number, point_char_end: number, point_end_chunk_id: string, point_end_char_offset: number, start_eq_end: boolean, same_block: boolean, next_quote: string, has_passage: boolean, passage_json: string): string;

export function planWholeBlockConflictMbt(has_block: boolean, block_body: string, quote: string, has_quote: boolean, anchor_doc_start: number, block_start: number, anchor_doc_end: number, block_end: number, focus_block_id: string, block_chunk_id: string): boolean;

export function planWindowTokenAlignVerdictJson(verdict: string, is_empty_token: boolean, valid_subslice: boolean, offset_shift: number, first_chunk_index: number, last_chunk_index: number): string;

export function isEnclosingRewriteEditMbt(start: number, end: number, edit_from: number, del_len: number, ins_len: number): boolean;

export function transformZeroSpanCommentEditMbt(pos: number, undo: boolean, is_detached: boolean, edit_from: number, del_len: number, ins_len: number, expected_matches_quote: boolean): ZeroSpanEditTransform;

export function extractRawCommentAnnotationsJson(chunks_json: string): string;

export function buildDocumentCommentViewJson(id: string, chunk_start: number, start_span_start: number, start_span_end: number, payload_json: string, has_end_chunk: boolean, end_chunk_id: string, end_chunk_start: number, end_clamped_end: number, start_block_id: string): string;

export function formatLocateTextErrorMbt(code: string): string;

export function planChannelDocPatchPrelimJson(has_expected_rev: boolean, expected_rev: number, has_actual_rev: boolean, actual_rev: number, mode: string, total_chars: number, append_text: string): string;

export function planTailAppendFinalJson(appended_body: string, window_total_chars: number, window_has_chunks: boolean, has_prefix: boolean, prefix_json: string): string;

export function planTailAppendValidationJson(edits_json: string, total_chars: number): string;

export function deriveWindowTokenJson(has_token: boolean, content_revision: number, first_chunk_id: string, last_chunk_id: string, total_chars: number): string;

export function buildCommittedNoticesJson(channel_id: string, op_id: string, committed_json: string): string;

export function resolveFlushLaunchOptionMbt(want_tail_append: boolean, tail_plan_is_commit: boolean, tail_plan_allow_auto_summon: boolean, has_option_launch: boolean, option_launch: boolean): number;

export function buildExternalSyncNoticeJson(channel_id: string, content_revision: number, window_token_json: string, blocks_json: string, author_label: string, had_conflict: boolean): string;

export function buildCoveredCommittedNoticeJson(channel_id: string, op_id: string, content_revision: number, window_token_json: string, blocks_json: string, edited_at: string): string;

export function buildSessionNoticeJson(channel_id: string, window_scope_hash: string, can_edit: boolean, can_append: boolean, content_revision: number, has_older: boolean, window_token_json: string, blocks_json: string, crdt_epoch: string): string;

export function buildFailureNoticeJson(has_op_id: boolean, op_id: string, outcome: string, code: string, message: string): string;

export function planExternalSyncSectionsJson(head_rev: number, incoming_rev: number, current_hash: string, incoming_hash: string, prev_json: string, incoming_json: string): string;

export function canReanchorStaleAppendMbt(mode: string, has_op_id: boolean, stale_window: boolean, expected_rev: number, fresh_rev: number, head_ids: readonly string[], fresh_ids: readonly string[]): boolean;

export function planFlushVerdictMbt(plan_str: string, stale: boolean, client_can_append: boolean, client_can_edit: boolean, all_edits_editable: boolean): FlushVerdictPlan;

export function computeFlushGateInputsMbt(mode: string, has_block_id: boolean, client_can_edit: boolean, target_block_editable: boolean, raw_tail: string, tail_body: string, tail_same_as_current: boolean, has_expected_rev: boolean, expected_rev: number, current_rev: number, tail_since_rev: number, has_op_id: boolean, draft_matches_covered: boolean, edit_base_matches_expected: boolean, covered_block_matches: boolean, has_launch: boolean, has_wait: boolean, has_invocation_selections: boolean): FlushPlanGateInputs;

export function allowsSectionYjsUpdateMbt(block_id: string, tail_block_id: string, can_append: boolean, can_edit: boolean, is_block_editable: boolean): boolean;

export function planSessionConnectActionMbt(has_head: boolean, head_ids: readonly string[], head_rev: number, has_prefetched: boolean, prefetched_ids: readonly string[], prefetched_rev: number): string;

export function planDeviceStartResponseJson(device_code: string, user_code: string, verification_uri: string, verification_uri_complete: string, expires_in: number, interval: number): string;

export function planAppSignInAnswerJson(has_flow: boolean, flow_json: string, flow_expires_ms: number, now_ms: number, now_iso: string, code_expires_iso: string, has_user: boolean, user_json: string, generated_code: string): string;

export function buildDeviceTokenApprovedJson(issued_session_json: string, hub_url: string, relay_url: string): string;

export function planDeviceTokenStepJson(has_device_code: boolean, rate_limited: boolean, has_session: boolean, expired: boolean, has_declined: boolean, session_json: string, now_iso: string): string;

export function planIntentMachineValidationMbt(has_machine_id: boolean, machine_id: string, terminal_approved: boolean): string;

export function planAppSignInAuthorizeJson(challenge_valid: boolean, state_valid: boolean, challenge: string, state: string, user_json: string, session_label_in: string, extension_label: string, app_label: string, callback_uri: string, flow_id: string, code: string, created_at_iso: string, expires_at_iso: string): string;

export function planWaitingRequestErrorJson(wait_status: number): string;

export function planSetupIntentAttachErrorJson(attach_status: number): string;

export function planDeviceApproveGateResponseJson(stage: string, gate_status: number, has_declined: boolean): string;

export function planPruneDeviceAuthKeysJson(input_json: string): string;

export function planAppSignInStartJson(body_json: string, flow_id: string, created_at_iso: string, expires_at_iso: string): string;

export function planSetupIntentCreateJson(body_json: string, intent_id: string, created_at_iso: string, expires_at_iso: string): string;

export function buildSetupIntentReadJson(intent_json: string, has_active_terminal: boolean, terminal_json: string): string;

export function stripSetupIntentDeviceCodeJson(intent_json: string): string;

export function isValidHexIdMbt(value: string, exact_len: number): boolean;

export function computeDeclinedExpiryMsMbt(session_expires_ms: number, now_ms: number): number;

export function buildDeviceDescribeJson(session_json: string): string;

export function planDeviceStartSessionJson(body_json: string, client_location: string, device_code: string, user_code: string, created_at_iso: string, expires_at_iso: string): string;

export function attemptWindowOfStorageKeyMbt(storage_key: string, default_window_ms: number, max_window_ms: number): number;

export function planAttemptAdmitJson(body_json: string, default_window_ms: number, max_window_ms: number): string;

export function formatUserCodeFromBytesMbt(bytes: readonly number[]): string;

export function normalizeDeviceUserCodeMbt(value: string): string;

export function planDeviceAuthRouteMbt(http_method: string, pathname: string): DeviceAuthRoutePlan;

export function buildHumanRuntimeSessionJson(user_json: string, now_iso: string, device_json: string, platform: string, release_channel: string): string;

export function planHumanDeliverRecordsFilterJson(records_json: string, has_focus: boolean, focused_channel_id: string): string;

export function planDeliverToUserActivitySplitJson(activities_json: string, has_focus: boolean, focused_channel_id: string): string;

export function planHumanLiveBlockDraftErrorMbt(outcome: string): string;

export function extractRecipientUserIdsMbt(raw_json: string): string[];

export function planHumanChannelDeliveryFrameJson(input_json: string, message_json: string, is_valid_update: boolean, recipient_user_id: string): string;

export function planHumanConnectFailureCloseMbt(failure_code: string, auth_invalid_code: string, auth_required_close_code: number, has_session: boolean): ConnectFailureClosePlan;

export function validateHumanChannelIdMbt(raw: string): string;

export function validateFocusChannelMessageJson(msg_json: string): FocusChannelValidation;

export function validateHumanAuthenticationMbt(token: string, connected_type: string, user_id: string, connected_user_id: string, message_request_id: string, connected_request_id: string): boolean;

export function refusedClientFieldsJson(device_json: string): string;

export function parseHumanConnectDeviceJson(device_json: string): string;

export function humanLiveFrameDeliverableMbt(has_focus: boolean, focused_channel_id: string, caps_mask: number, frame_type: string, frame_channel_id: string): boolean;

export function humanSessionAcceptsFrameMbt(caps_mask: number, message_type: string): boolean;

export function humanCompatibilityComponentMbt(client: string): string;

export function isMobileGlobalAttentionEventMbt(event_type: string): boolean;

export function isMobileHumanPlatformMbt(platform: string): boolean;

export function buildInferredAppMentionJson(canonical_token: string, provider_id: string, provider_name: string, provider_status: string, action_id: string, action_label: string, shielded_body: string): string;

export function planRequestFailureJson(kind: string, message: string, reference: string): string;

export function matchKnownAppMentionMbt(app_id: string, action_id: string, mentions_json: string): boolean;

export function planPrivateUploadScopeCheckMbt(requested_scope_id: string, expected_space_scope: string): string;

export function planRelayR2PrivateErrorJson(status: number, error_msg: string, reference: string): string;

export function planAuthCorsHeadersJson(allowed_origin: string, request_headers: string, existing_vary: string): string;

export function trimHubOriginMbt(configured: string): string;

export function extractRouteReportIdsJson(params_json: string): string;

export function resolveClientKeyMbt(cf_connecting_ip: string, x_forwarded_for: string): string;

export function parseLeadingAppMentionTokenMbt(body: string): LeadingAppMentionParsed;

export function legacyAppConnectorActionLabelMbt(app_id: string, action_id: string): string;

export function shieldLeadingMentionTokenMbt(token: string): string;

export function buildProductCommandIdMbt(family: string, stable_id: string, idempotency_key: string, request_id: string, fallback_uuid: string): string;

export function isValidRelayChannelIdMbt(value: string): boolean;

export function isValidBlobVisibilityScopeMbt(scope: string): boolean;

export function evaluateAgentRunHttpRouteMbt(http_method: string, path: string, has_attachment_write_perm: boolean): string;

export function isLoopbackHostMbt(hostname: string): boolean;

export function buildSpaceInviteEmailJson(payload_json: string): string;

export function formatCountMbt(has_value: boolean, value: number, noun: string): string;

export function normalizeInviteEmailsJson(raw_json: string): string;

export function mergeVaryHeaderMbt(existing: string, value: string): string;

export function planRunLifecyclePostActionMbt(terminal_recorded: boolean, has_channel_id: boolean, has_run_id: boolean, is_replica_type: boolean, message_type: string, stop_purpose: string): string;

export function buildSpawnLaunchUpdateJson(launch_id: string, channel_id: string, owner_user_id: string, ok: boolean, spawned_at: string, now_iso: string, error_message: string, retryable: boolean): string;

export function planPositiveIntOrFallbackMbt(has_value: boolean, value: number, fallback: number): number;

export function buildMachineSessionCommandJson(command_id: string, action: string, session_json: string, command_principal_json: string, has_message: boolean, message_json: string, has_relay_lease: boolean, relay_lease_json: string): string;

export function buildMachineConnectCommandJson(command_id: string, action: string, principal_json: string, command_principal_json: string, message_json: string): string;

export function planPostExecuteAckJson(message_type: string, action: string, request_id: string, run_id: string, channel_id: string, snapshot_complete: boolean, request_notice_message_id: string): string;

export function planSnapshotChannelsJson(result_json: string, active_channels: readonly string[], snapshot_complete: boolean, has_causal: boolean, causal_epoch: number, causal_seq: number, request_id: string, fallback_uuid: string): string;

export function validateTerminalInstanceIdsJson(result_json: string): string;

export function parseSerializedDaemonJson(value_json: string): string;

export function parseActivationReceiptJson(value_json: string, request_id: string): string;

export function extractProbeChangedHarnessesJson(result_json: string, now_iso: string): string;

export function machineLeaseKeyMbt(owner_user_id: string, machine_id: string, host_id: string, request_id: string): string;

export function routeIdentityKeyMbt(owner_user_id: string, machine_id: string, host_id: string): string;

export function redactAuditPayloadJson(message_json: string): string;

export function computeEffectiveClaimCommandTypesMbt(command_types: readonly string[], capabilities: readonly string[]): string[];

export function claimLeaseMsMbt(capabilities: readonly string[]): number;

export function planMachineExecuteRouteMbt(message_type: string, capabilities: readonly string[], probe_request_id: string, message_request_id: string, has_probe_epoch: boolean, probe_epoch: number, session_epoch: number): MachineExecutePlan;

export function planDisconnectPresenceJson(event_id: string, owner_user_id: string, agent_id: string, agent_name: string, channel_id: string, instance_id: string, channel_instance_id: string, now_iso: string): string;

export function normalizeEditedSinceEntriesJson(entries_json: string): string;

export function planFullPresenceRecipientsJson(visible_user_ids: readonly string[], owner_user_id: string, reason: string, has_enhanced_presence: boolean, has_lifecycle: boolean): string;

export function planFastPresenceRecipientsJson(owner_user_id: string, viewers: readonly string[]): string;

export function normalizeAgentChannelHistoryJson(payload_json: string): string;

export function normalizePresentableSenderJson(entry_json: string): string;

export function buildLiveAgentSignalMessageJson(session_json: string, message_json: string, now_iso: string, fallback_event_id: string, has_valid_timestamp: boolean): string;

export function buildAgentDisconnectedObservableJson(event_id: string, owner_user_id: string, agent_id: string, agent_name: string, channel_id: string, instance_id: string, now_iso: string): string;

export function buildAgentLifecycleOfflineFrameJson(agent_id: string, agent_name: string, channel_id: string, instance_id: string, channel_instance_id: string, now_iso: string): string;

export function normalizeControlResultJson(result_json: string): string;

export function dedupeCappedOwnersMbt(owners: readonly string[], max_count: number): string[];

export function resolvePresenceShownStatusMbt(reason: string, reported_status: string, has_machine_check: boolean, machine_is_reachable: boolean): PresenceShownStatus;

export function planAudienceQuotaDecisionMbt(has_registration: boolean, has_held: boolean, reported_at_ms: number, quota_checked_through_ms: number, held_read_at_ms: number, now_ms: number, ttl_ms: number): string;

export function hasCurrentQuotaReadingMbt(quota_state: string): boolean;

export function isSupportedRuntimeSignalTypeMbt(signal_type: string): boolean;

export function planRecordAgentAttentionJson(delivery_json: string, live_agent_name: string, live_channel_instance_id: string, live_channel_id: string): string;

export function planChannelAgentPresenceDeliveryJson(has_card: boolean, has_channel: boolean, has_lifecycle: boolean, has_observable: boolean, recipients_json: string): string;

export function extractOfflineInstanceRecordIdsMbt(records_json: string): string[];

export function planWatchGrantFlagsMbt(has_cells: boolean, all_owners_local: boolean, has_direct_send: boolean, skip_local_replay: boolean): boolean[];

export function planHumanCommitDraftClearJson(input_json: string): string;

export function buildClientNetworkSampleEventJson(owner_user_id: string, agent_id: string, agent_name: string, instance_id: string, message_json: string, event_id: string, now_iso: string): string;

export function planAgentPresenceLiveOutputActionMbt(reason: string, status: string, previous_status: string, has_waiting: boolean, has_current_verb: boolean, current_verb: string, has_active_message_id: boolean): string;

export function formatAgentActorNameMbt(agent_name: string, channel_instance_id: string): string;

export function planProductFetchRouteMbt(http_method: string, path: string, upgrade_header: string): ProductFetchRoutePlan;

export function isProductHibernationAttachmentDomainMbt(domain: string): boolean;

export function isRelayRuntimeProductConnectPathMbt(path: string): boolean;

export function planDreamApplyMutationJson(kind: string, suggested_title: string, has_suggested_parent: boolean, suggested_parent: string): string;

export function findDreamProposalJson(dream_json: string, proposal_id: string): string;

export function validateDreamRulesPageOpenMbt(access_mode: string, effectively_restricted: boolean): boolean;

export function buildDreamFlowLinkJson(channel_id: string, channel_exists: boolean, active_agent_count: number, baseline_prompt: string, rules_page_id: string, rules_page_title: string, can_manage_rules: boolean): string;

export function normalizeDreamRulesPageIdMbt(raw: string): string;

export function buildDreamProposalResolutionJson(status: string, at: string, by_user_id: string, conversation_id: string, note: string): string;

export function planApplyDreamProposalPrecheckJson(input_json: string): string;

export function mapDreamProposalGuardErrorMbt(guard_verdict: string): DreamGuardError;

export function buildDreamReuseEntryJson(instance_id: string, agent_name: string, harness: string, channel_instance_id: string, mode: string): string;

export function parseDreamAppendHeaderJson(body_json: string, now_iso: string): DreamAppendHeaderParsed;

export function buildRunningDreamReadJson(input_json: string): string;

export function computeDreamScheduleInputsMbt(has_last_completed: boolean, last_completed_started_ms: number, last_completed_tree_hash: string, current_hash: string, latest_state: string, latest_started_ms: number, latest_updated_ms: number, active_agent_count: number, now_ms: number, min_interval_ms: number, stale_running_ms: number, retry_backoff_ms: number): DreamScheduleInputs;

export function planReadSpaceDreamJson(input_json: string): string;

export function buildSpaceDreamInputJson(pages_json: string, entropy_json: string, now_iso: string): string;

export function selectFirstUndeletedChannelIdMbt(candidates: readonly string[], deleted: readonly string[]): string;
