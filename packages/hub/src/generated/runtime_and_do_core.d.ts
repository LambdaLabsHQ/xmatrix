// Generated from packages/hub/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export function agentHistoryIsUnseenCandidate(candidate_ver: number, has_seen_ver: boolean, seen_ver: number, occurred_ms_valid: boolean, occurred_ms: number, exact_since_ms: number, use_strict_cutoff: boolean): boolean;

export function agentHistoryPlanEditEntryGateJson(has_seq: boolean, seq: number, effective_after: number, current_ver: number, has_recorded_ver: boolean, recorded_ver: number, has_snapshot_from_seq: boolean, snapshot_from_seq: number, has_explicit_snapshot: boolean, edited_at_valid: boolean, edited_at_ms: number, exact_since_ms: number, query_since_ms: number, is_own_relay: boolean, latest_editor_allowed: boolean, has_notifying_edits: boolean): string;

export function agentHistoryIsExcludedEditorJson(editor_json: string, session_instance_id: string, session_agent_id: string, session_owner_user_id: string, session_agent_name: string): boolean;

export function agentHistoryNormalizeEditedByJson(raw_json: string, msg_edited_by_json: string, msg_from_json: string): string;

export function agentHistoryPlanEditCatchupInitJson(effective_after: number, has_head_rev: boolean, head_rev: number, has_initial_cursor: boolean, initial_cursor_ms: number, has_client_after_rev: boolean, client_after_rev: number, has_client_edited_after: boolean, client_edited_after_ms: number, has_fallback_since: boolean, fallback_since_ms: number, has_snapshot_from_seq: boolean, snapshot_from_seq: number, has_edited_versions: boolean): string;

export function agentHistoryPlanReplayMetricsJson(query_mode: string, query_limit: number, frame_count: number, page_sequences_json: string, has_frame_seq: boolean, max_frame_seq: number, tail: number, metric_mode: string, requested_after: number, effective_after: number): string;

export function agentHistoryPatchJoinedFrameJson(joined_json: string, edit_frame_count: number, truncated: boolean, has_next_cursor: boolean, next_cursor_json: string): string;

export function agentHistoryValidatePageJson(channel_id: string, limit: number, order: string, messages_meta_json: string, position_order_valid: boolean, byte_length: number): string;

export function agentHistoryPlanReplayJson(requested_limit: number, has_client_after: boolean, client_after: number, has_socket_cursor: boolean, socket_cursor: number, acked_floor: number): string;

export function agentHistoryPlanJoinJson(requested_limit: number, has_client_after: boolean, client_after: number, has_socket_cursor: boolean, socket_cursor: number, tail: number, acked_floor: number): string;

export function agentHistoryBuildQueryJson(message_json: string, before_pos_valid: boolean, after_pos_valid: boolean, before_ms_valid: boolean): string;

export function agentHistoryValidateBinding(channel_id: string, principal_channel_id: string, run_channel_id: string): string;

export function agentHistoryValidateSequence(is_number: boolean, value: number, field: string): string;

export function agentHistoryValidateLimit(value: number, allow_zero: boolean): string;

export function channelBlockFormatCommitReceiptJson(receipt_json: string, now_iso: string): string;

export function channelBlockFormatSubmitEditErrorJson(err_json: string, fallback_message: string): string;

export function channelBlockBuildCommandId(command_kind: string, caller_command_id: string, block_id: string, uuid: string): string;

export function channelBlockPlanAlarmPostFlushJson(action: string, outcome: string, has_pending_edits: boolean, has_unnotified_commit: boolean, has_incomplete_decl: boolean, epoch_changed: boolean, retries: number, active_clients_before: number, current_clients_after: number, has_active_agent_stream: boolean): string;

export function channelBlockPlanSocketMessageAlarm(epoch_changed: boolean, has_pending_edits: boolean, has_unnotified_commit: boolean, has_incomplete_decl: boolean): string;

export function channelBlockPlanStreamCloseCreateJson(channel_id: string, block_id: string, published_body: string, committed_json: string, create_cmd_json: string, placement_json: string, has_committed_sender: boolean, committed_sender_json: string, fallback_sender_json: string, evidence_json: string, actor_user_id: string, sender_instance_id: string, sender_run_id: string): string;

export function channelBlockMergeRecoveryOpIdsJson(cmd_ids_json: string, folded_ids_json: string): string;

export function channelBlockValidateSubmitEditJson(payload_json: string): string;

export function channelBlockValidateStreamOpenJson(payload_json: string): string;

export function channelBlockValidateSyncJson(is_meta_only: boolean, body_json: string): string;

export function channelBlockValidateTicketJson(body_json: string): string;

export function channelBlockComputeDormantDriftJson(persisted_entity_version: number, persisted_dirty: boolean, persisted_unnotified: boolean, has_last_notified_body: boolean, last_notified_body: string, persisted_committed_body: string, head_entity_version: number, head_body: string): string;

export function channelBlockPlanPersistStateJson(encoded_bytes: number, prev_count: number, has_prev_gen: boolean, prev_gen: string, next_gen: string): string;

export function buildBlockStreamCreateCommandJson(input_json: string): string;

export function channelBlockRouteRequest(method_str: string, pathname: string): string;

export function channelBlockAlarmRetryDelayMs(attempt_index: number): number;

export function machineDaemonPlanDeliverPreparedGate(has_owner: boolean, socket_open: boolean, session_epoch: number, input_epoch: number): string;

export function machineDaemonPlanDispatchPostJson(delivered: boolean, msg_type: string, snapshot_complete: boolean, msg_ok: boolean, msg_instance_id: string, has_receipt: boolean, receipt_phase: string, had_activation_phase: boolean): string;

export function machineDaemonPlanDispatchGateJson(has_activation_phase: boolean, msg_type: string): string;

export function machineDaemonPlanStandbySlotsJson(sessions_json: string, owner_user_id: string, filter_ids_json: string): string;

export function machineDaemonPlanResolveSoleRouteJson(candidates_json: string): string;

export function machineDaemonPlanRehydrateRouteJson(incoming_seen_ms: number, incoming_conn_ms: number, peers_json: string): string;

export function machineDaemonPlanEvictSilentJson(candidates_json: string, now_ms: number, silence_ms: number): string;

export function machineDaemonPlanCatalogHealJson(has_confirm: boolean, has_session: boolean, has_activation_phase: boolean, has_not_before: boolean, not_before_ms: number, now_ms: number, interval_ms: number): string;

export function machineDaemonCleanCapabilitiesJson(caps_json: string): string;

export function machineDaemonValidateConnectBinding(msg_token: string, msg_display_name: string, msg_machine_id: string, principal_owner_id: string, principal_owner_email: string, principal_machine_id: string, daemon_user_id: string, daemon_email: string, daemon_machine_id: string): boolean;

export function machineDaemonCompareRecency(left_seen_ms: number, left_conn_ms: number, right_seen_ms: number, right_conn_ms: number): number;

export function machineDaemonShouldPersistOffline(close_code: number, remaining_owners: number): boolean;

export function machineDaemonRouteKey(owner_user_id: string, machine_id: string): string;

export function machineDaemonSameRouteIdentity(left_owner: string, left_machine: string, right_owner: string, right_machine: string): boolean;

export function nornStepFinalizeWriteJson(status: string, channel_id: string, requests_json: string, prev_requests_json: string, request_branches_json: string, branch_meta_json: string, active_branch_ids_json: string, said_count: number): string;

export function nornStepPlanDrainingJson(requests_json: string, delivered_ids_json: string, delegated_ids_json: string): string;

export function nornPassesUndeliverableReason(deliverable_ok: boolean, holder: string, is_app: boolean, has_app_refusal: boolean, app_refusal: string, is_person: boolean, cond_count: number, has_cond_refusal: boolean, cond_refusal: string, delivery_bytes: number, max_bytes: number): string;

export function nornClassifyReadAnswer(verb: string, has_form: boolean, form_kind: string, form_name: string, form_def_kind: string, has_eval_value: boolean, eval_value_type: string): string;

export function nornNormalizeOptionObjJson(item_json: string): string;

export function nornGuardRunningBlocksPlanJson(current_blocks_json: string, target_blocks_json: string, running_names_json: string, remove_names_json: string, libs_changed: boolean): string;

export function nornBlockTagStr(kind: string, name: string, has_edition: boolean, edition: string): string;

export function nornFormatDiagnosticsStr(prefix: string, diagnostics_json: string): string;

export function nornProgramExtractHarnessAnswerJson(ended_json: string): string;

export function nornProgramBuildCardNoteJson(kind: string, actor_kind: string, actor_label: string, actor_id: string, text: string, target_ref: string, prefix: string): string;

export function nornProgramBuildReopenPlanJson(author_mention: string, request_ref: string, actor_label: string, has_previous_text: boolean, previous_text: string, answer: string, has_reason: boolean, reason: string, base_resolution_json: string, selected_values_json: string): string;

export function nornProgramDelegateTargetRefusal(to: string, is_person: boolean, people_count: number, first_person_id: string, delegator_is_person: boolean, delegator_user_id: string, is_instance: boolean, has_instance_at: boolean, is_agent: boolean): string;

export function nornProgramValidateDelegateSyntaxJson(raw_to: string): string;

export function nornProgramEventRetryDelayMs(attempts: number): number;

export function nornProgramPlanSyncDiffJson(prev_blocks_json: string, next_blocks_json: string): string;

export function nornProgramFormatStartProblems(total: number, partition_outcome: string, partition_started: number, problems_json: string): string;

export function nornProgramBuildSayPayloadJson(input_json: string): string;

export function nornProgramReplyToId(program_id: string, on_page: boolean, ask_prefix: string, harness_prefix: string, parsed_message_id: string): string;

export function pageSessionPlanCommitPostJson(revision_kind: string, facts_changed: boolean, reanchored_count: number, edited_blocks_count: number, principal_kind: string, principal_system: boolean, has_previous_body: boolean, from_live_socket: boolean, conversation_ids_count: number): string;

export function pageSessionPlanEditScheduleNoteJson(has_programs_problem: boolean, programs_problem: string, has_programs_found: boolean, found_key: string, synced_key: string, has_synced_key: boolean): string;

export function pageSessionPlanRehydrateLoaderJson(has_first_principal: boolean, has_arg_principal: boolean, persisted_json: string, socket_count: number): string;

export function pageSessionPlanRevalidateActionsJson(sockets_json: string, socket_keys_json: string, verdicts_json: string): string;

export function pageSessionPlanRevalidateKeysJson(sockets_json: string): string;

export function pageSessionPlanWakeMissingJson(connected_json: string, waking_json: string, due_json: string): string;

export function pageSessionPlanSummaryDueJson(has_identity: boolean, has_people: boolean, has_last: boolean, last_ended: boolean, last_started_at: number, last_revision: number, now_ms: number): string;

export function pageSessionProgramsRetryDelayMs(attempt: number): number;

export function pageSessionPlanSettleJson(socket_count: number, has_pending_edits: boolean, retry_transient: boolean, retries: number, has_programs_due: boolean): string;

export function pageSessionClassifyCommitError(is_page_control_error: boolean, status: number, code: string): string;

export function pageSessionValidateBlockShardSyncJson(body_json: string): string;

export function pageSessionBuildAttachmentJson(connection_id: string, ticket_json: string): string;

export function pageSessionBuildTicketPayloadJson(body_json: string): string;

export function pageSessionPlanDirtyShardJson(block_id: string, body_bytes_len: number, update_bytes_len: number, max_inline_bytes: number, has_prev_chunk: boolean, prev_chunk_gen: string, prev_chunk_count: number, new_chunk_gen: string): string;

export function pageSessionPlanChunkCleanupJson(prev_doc_count: number, has_prev_doc_gen: boolean, prev_doc_gen: string, next_doc_count: number, has_next_doc_gen: boolean, next_doc_gen: string, prev_base_count: number, has_prev_base_gen: boolean, prev_base_gen: string, next_base_count: number, has_next_base_gen: boolean, next_base_gen: string, prev_manifest_count: number, has_prev_manifest_gen: boolean, prev_manifest_gen: string, next_manifest_count: number, has_next_manifest_gen: boolean, next_manifest_gen: string): string;

export function pageSessionPlanBlockViewDeliveryJson(frame_valid: boolean, frame_type: string, allowed_ids_json: string, sockets_json: string): string;

export function pagePrincipalFromSessionJson(principal_json: string): string;

export function pageSessionRouteRequest(method_str: string, pathname: string): string;

export function relayRuntimePlanHumanFanoutJson(label: string, accepted: boolean, reason: string, delivered: number, failed: number, fail_on_partial: boolean): string;

export function relayRuntimePlanCommittedEventJson(byte_length: number, payload_json: string, has_catalog_event: boolean, catalog_revision: number, has_workspace_event: boolean, workspace_revision: number, workspace_resource_safe: string, has_trace_event: boolean, trace_version: number, trace_owner_id: string, trace_viewer_id: string): string;

export function relayRuntimeValidateMachineControlJson(kind: string, body_json: string): string;

export function relayRuntimeValidateObservableEventJson(is_channel: boolean, body_json: string): string;

export function relayRuntimeValidateTurnInterruptJson(body_json: string): string;

export function relayRuntimeValidateControlSwitchJson(body_json: string): string;

export function relayRuntimeValidateInboxWakeJson(body_json: string): string;

export function relayRuntimeValidateSwitchContinuationJson(body_json: string): string;

export function relayRuntimeValidateTurnRetryJson(body_json: string): boolean;

export function relayRuntimeValidateAgentTraceQueryJson(raw_instance_id: string, max_events: number, limit_cap: number, has_order: boolean, order_val: string, has_since: boolean, since_valid: boolean, has_before: boolean, before_valid: boolean, has_wait_ms: boolean, wait_ms: number, wait_cap: number): string;

export function relayRuntimeParseAgentPresenceQueryJson(has_agent_id: boolean, raw_agent_id: string, has_run_id: boolean, raw_run_id: string, has_instance_id: boolean, raw_instance_id: string, has_channel_id: boolean, raw_channel_id: string): string;

export function relayRuntimeBoundedId(raw: string, max_len: number): string;

export function relayRuntimeAdmitCell(has_owner_cell: boolean, owner_cell: string, computed_owner_cell: string): string;
