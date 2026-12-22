#export_name("agentHistoryValidateLimit")
pub fn runtime_and_do_core__agent_history_validate_limit(value : Double, allow_zero : Bool) -> String { @runtime_and_do_core.agent_history_validate_limit(value, allow_zero) }
#export_name("agentHistoryValidateSequence")
pub fn runtime_and_do_core__agent_history_validate_sequence(is_number : Bool, value : Double, field : String) -> String { @runtime_and_do_core.agent_history_validate_sequence(is_number, value, field) }
#export_name("agentHistoryValidateBinding")
pub fn runtime_and_do_core__agent_history_validate_binding(channel_id : String, principal_channel_id : String, run_channel_id : String) -> String { @runtime_and_do_core.agent_history_validate_binding(channel_id, principal_channel_id, run_channel_id) }
#export_name("agentHistoryBuildQueryJson")
pub fn runtime_and_do_core__agent_history_build_query_json(message_json : String, before_pos_valid : Bool, after_pos_valid : Bool, before_ms_valid : Bool) -> String { @runtime_and_do_core.agent_history_build_query_json(message_json, before_pos_valid, after_pos_valid, before_ms_valid) }
#export_name("agentHistoryPlanJoinJson")
pub fn runtime_and_do_core__agent_history_plan_join_json(requested_limit : Int32, has_client_after : Bool, client_after : Double, has_socket_cursor : Bool, socket_cursor : Double, tail : Double, acked_floor : Double) -> String { @runtime_and_do_core.agent_history_plan_join_json(requested_limit, has_client_after, client_after, has_socket_cursor, socket_cursor, tail, acked_floor) }
#export_name("agentHistoryPlanReplayJson")
pub fn runtime_and_do_core__agent_history_plan_replay_json(requested_limit : Int32, has_client_after : Bool, client_after : Double, has_socket_cursor : Bool, socket_cursor : Double, acked_floor : Double) -> String { @runtime_and_do_core.agent_history_plan_replay_json(requested_limit, has_client_after, client_after, has_socket_cursor, socket_cursor, acked_floor) }
#export_name("agentHistoryValidatePageJson")
pub fn runtime_and_do_core__agent_history_validate_page_json(channel_id : String, limit : Int32, order : String, messages_meta_json : String, position_order_valid : Bool, byte_length : Int32) -> String { @runtime_and_do_core.agent_history_validate_page_json(channel_id, limit, order, messages_meta_json, position_order_valid, byte_length) }
#export_name("agentHistoryPatchJoinedFrameJson")
pub fn runtime_and_do_core__agent_history_patch_joined_frame_json(joined_json : String, edit_frame_count : Int32, truncated : Bool, has_next_cursor : Bool, next_cursor_json : String) -> String { @runtime_and_do_core.agent_history_patch_joined_frame_json(joined_json, edit_frame_count, truncated, has_next_cursor, next_cursor_json) }
#export_name("agentHistoryPlanReplayMetricsJson")
pub fn runtime_and_do_core__agent_history_plan_replay_metrics_json(query_mode : String, query_limit : Int32, frame_count : Int32, page_sequences_json : String, has_frame_seq : Bool, max_frame_seq : Double, tail : Double, metric_mode : String, requested_after : Double, effective_after : Double) -> String { @runtime_and_do_core.agent_history_plan_replay_metrics_json(query_mode, query_limit, frame_count, page_sequences_json, has_frame_seq, max_frame_seq, tail, metric_mode, requested_after, effective_after) }
#export_name("agentHistoryPlanEditCatchupInitJson")
pub fn runtime_and_do_core__agent_history_plan_edit_catchup_init_json(effective_after : Double, has_head_rev : Bool, head_rev : Double, has_initial_cursor : Bool, initial_cursor_ms : Double, has_client_after_rev : Bool, client_after_rev : Double, has_client_edited_after : Bool, client_edited_after_ms : Double, has_fallback_since : Bool, fallback_since_ms : Double, has_snapshot_from_seq : Bool, snapshot_from_seq : Double, has_edited_versions : Bool) -> String { @runtime_and_do_core.agent_history_plan_edit_catchup_init_json(effective_after, has_head_rev, head_rev, has_initial_cursor, initial_cursor_ms, has_client_after_rev, client_after_rev, has_client_edited_after, client_edited_after_ms, has_fallback_since, fallback_since_ms, has_snapshot_from_seq, snapshot_from_seq, has_edited_versions) }
#export_name("agentHistoryNormalizeEditedByJson")
pub fn runtime_and_do_core__agent_history_normalize_edited_by_json(raw_json : String, msg_edited_by_json : String, msg_from_json : String) -> String { @runtime_and_do_core.agent_history_normalize_edited_by_json(raw_json, msg_edited_by_json, msg_from_json) }
#export_name("agentHistoryIsExcludedEditorJson")
pub fn runtime_and_do_core__agent_history_is_excluded_editor_json(editor_json : String, session_instance_id : String, session_agent_id : String, session_owner_user_id : String, session_agent_name : String) -> Bool { @runtime_and_do_core.agent_history_is_excluded_editor_json(editor_json, session_instance_id, session_agent_id, session_owner_user_id, session_agent_name) }
#export_name("agentHistoryPlanEditEntryGateJson")
pub fn runtime_and_do_core__agent_history_plan_edit_entry_gate_json(has_seq : Bool, seq : Double, effective_after : Double, current_ver : Double, has_recorded_ver : Bool, recorded_ver : Double, has_snapshot_from_seq : Bool, snapshot_from_seq : Double, has_explicit_snapshot : Bool, edited_at_valid : Bool, edited_at_ms : Double, exact_since_ms : Double, query_since_ms : Double, is_own_relay : Bool, latest_editor_allowed : Bool, has_notifying_edits : Bool) -> String { @runtime_and_do_core.agent_history_plan_edit_entry_gate_json(has_seq, seq, effective_after, current_ver, has_recorded_ver, recorded_ver, has_snapshot_from_seq, snapshot_from_seq, has_explicit_snapshot, edited_at_valid, edited_at_ms, exact_since_ms, query_since_ms, is_own_relay, latest_editor_allowed, has_notifying_edits) }
#export_name("agentHistoryIsUnseenCandidate")
pub fn runtime_and_do_core__agent_history_is_unseen_candidate(candidate_ver : Double, has_seen_ver : Bool, seen_ver : Double, occurred_ms_valid : Bool, occurred_ms : Double, exact_since_ms : Double, use_strict_cutoff : Bool) -> Bool { @runtime_and_do_core.agent_history_is_unseen_candidate(candidate_ver, has_seen_ver, seen_ver, occurred_ms_valid, occurred_ms, exact_since_ms, use_strict_cutoff) }
#export_name("channelBlockAlarmRetryDelayMs")
pub fn runtime_and_do_core__channel_block_alarm_retry_delay_ms(attempt_index : Double) -> Int32 { @runtime_and_do_core.channel_block_alarm_retry_delay_ms(attempt_index) }
#export_name("channelBlockRouteRequest")
pub fn runtime_and_do_core__channel_block_route_request(method_str : String, pathname : String) -> String { @runtime_and_do_core.channel_block_route_request(method_str, pathname) }
#export_name("buildBlockStreamCreateCommandJson")
pub fn runtime_and_do_core__build_block_stream_create_command_json(input_json : String) -> String { @runtime_and_do_core.build_block_stream_create_command_json(input_json) }
#export_name("channelBlockPlanPersistStateJson")
pub fn runtime_and_do_core__channel_block_plan_persist_state_json(encoded_bytes : Int32, prev_count : Int32, has_prev_gen : Bool, prev_gen : String, next_gen : String) -> String { @runtime_and_do_core.channel_block_plan_persist_state_json(encoded_bytes, prev_count, has_prev_gen, prev_gen, next_gen) }
#export_name("channelBlockComputeDormantDriftJson")
pub fn runtime_and_do_core__channel_block_compute_dormant_drift_json(persisted_entity_version : Double, persisted_dirty : Bool, persisted_unnotified : Bool, has_last_notified_body : Bool, last_notified_body : String, persisted_committed_body : String, head_entity_version : Double, head_body : String) -> String { @runtime_and_do_core.channel_block_compute_dormant_drift_json(persisted_entity_version, persisted_dirty, persisted_unnotified, has_last_notified_body, last_notified_body, persisted_committed_body, head_entity_version, head_body) }
#export_name("channelBlockValidateTicketJson")
pub fn runtime_and_do_core__channel_block_validate_ticket_json(body_json : String) -> String { @runtime_and_do_core.channel_block_validate_ticket_json(body_json) }
#export_name("channelBlockValidateSyncJson")
pub fn runtime_and_do_core__channel_block_validate_sync_json(is_meta_only : Bool, body_json : String) -> String { @runtime_and_do_core.channel_block_validate_sync_json(is_meta_only, body_json) }
#export_name("channelBlockValidateStreamOpenJson")
pub fn runtime_and_do_core__channel_block_validate_stream_open_json(payload_json : String) -> String { @runtime_and_do_core.channel_block_validate_stream_open_json(payload_json) }
#export_name("channelBlockValidateSubmitEditJson")
pub fn runtime_and_do_core__channel_block_validate_submit_edit_json(payload_json : String) -> String { @runtime_and_do_core.channel_block_validate_submit_edit_json(payload_json) }
#export_name("channelBlockMergeRecoveryOpIdsJson")
pub fn runtime_and_do_core__channel_block_merge_recovery_op_ids_json(cmd_ids_json : String, folded_ids_json : String) -> String { @runtime_and_do_core.channel_block_merge_recovery_op_ids_json(cmd_ids_json, folded_ids_json) }
#export_name("channelBlockPlanStreamCloseCreateJson")
pub fn runtime_and_do_core__channel_block_plan_stream_close_create_json(channel_id : String, block_id : String, published_body : String, committed_json : String, create_cmd_json : String, placement_json : String, has_committed_sender : Bool, committed_sender_json : String, fallback_sender_json : String, evidence_json : String, actor_user_id : String, sender_instance_id : String, sender_run_id : String) -> String { @runtime_and_do_core.channel_block_plan_stream_close_create_json(channel_id, block_id, published_body, committed_json, create_cmd_json, placement_json, has_committed_sender, committed_sender_json, fallback_sender_json, evidence_json, actor_user_id, sender_instance_id, sender_run_id) }
#export_name("channelBlockPlanSocketMessageAlarm")
pub fn runtime_and_do_core__channel_block_plan_socket_message_alarm(epoch_changed : Bool, has_pending_edits : Bool, has_unnotified_commit : Bool, has_incomplete_decl : Bool) -> String { @runtime_and_do_core.channel_block_plan_socket_message_alarm(epoch_changed, has_pending_edits, has_unnotified_commit, has_incomplete_decl) }
#export_name("channelBlockPlanAlarmPostFlushJson")
pub fn runtime_and_do_core__channel_block_plan_alarm_post_flush_json(action : String, outcome : String, has_pending_edits : Bool, has_unnotified_commit : Bool, has_incomplete_decl : Bool, epoch_changed : Bool, retries : Int32, active_clients_before : Int32, current_clients_after : Int32, has_active_agent_stream : Bool) -> String { @runtime_and_do_core.channel_block_plan_alarm_post_flush_json(action, outcome, has_pending_edits, has_unnotified_commit, has_incomplete_decl, epoch_changed, retries, active_clients_before, current_clients_after, has_active_agent_stream) }
#export_name("channelBlockBuildCommandId")
pub fn runtime_and_do_core__channel_block_build_tombstone_command_id(command_kind : String, caller_command_id : String, block_id : String, uuid : String) -> String { @runtime_and_do_core.channel_block_build_tombstone_command_id(command_kind, caller_command_id, block_id, uuid) }
#export_name("channelBlockFormatSubmitEditErrorJson")
pub fn runtime_and_do_core__channel_block_format_submit_edit_error_json(err_json : String, fallback_message : String) -> String { @runtime_and_do_core.channel_block_format_submit_edit_error_json(err_json, fallback_message) }
#export_name("channelBlockFormatCommitReceiptJson")
pub fn runtime_and_do_core__channel_block_format_commit_receipt_json(receipt_json : String, now_iso : String) -> String { @runtime_and_do_core.channel_block_format_commit_receipt_json(receipt_json, now_iso) }
#export_name("machineDaemonSameRouteIdentity")
pub fn runtime_and_do_core__machine_daemon_same_route_identity(left_owner : String, left_machine : String, right_owner : String, right_machine : String) -> Bool { @runtime_and_do_core.machine_daemon_same_route_identity(left_owner, left_machine, right_owner, right_machine) }
#export_name("machineDaemonRouteKey")
pub fn runtime_and_do_core__machine_daemon_route_key(owner_user_id : String, machine_id : String) -> String { @runtime_and_do_core.machine_daemon_route_key(owner_user_id, machine_id) }
#export_name("machineDaemonShouldPersistOffline")
pub fn runtime_and_do_core__machine_daemon_should_persist_offline(close_code : Int32, remaining_owners : Int32) -> Bool { @runtime_and_do_core.machine_daemon_should_persist_offline(close_code, remaining_owners) }
#export_name("machineDaemonCompareRecency")
pub fn runtime_and_do_core__machine_daemon_compare_recency(left_seen_ms : Double, left_conn_ms : Double, right_seen_ms : Double, right_conn_ms : Double) -> Int32 { @runtime_and_do_core.machine_daemon_compare_recency(left_seen_ms, left_conn_ms, right_seen_ms, right_conn_ms) }
#export_name("machineDaemonValidateConnectBinding")
pub fn runtime_and_do_core__machine_daemon_validate_connect_binding(msg_token : String, msg_display_name : String, msg_machine_id : String, principal_owner_id : String, principal_owner_email : String, principal_machine_id : String, daemon_user_id : String, daemon_email : String, daemon_machine_id : String) -> Bool { @runtime_and_do_core.machine_daemon_validate_connect_binding(msg_token, msg_display_name, msg_machine_id, principal_owner_id, principal_owner_email, principal_machine_id, daemon_user_id, daemon_email, daemon_machine_id) }
#export_name("machineDaemonCleanCapabilitiesJson")
pub fn runtime_and_do_core__machine_daemon_clean_capabilities_json(caps_json : String) -> String { @runtime_and_do_core.machine_daemon_clean_capabilities_json(caps_json) }
#export_name("machineDaemonPlanCatalogHealJson")
pub fn runtime_and_do_core__machine_daemon_plan_catalog_heal_json(has_confirm : Bool, has_session : Bool, has_activation_phase : Bool, has_not_before : Bool, not_before_ms : Double, now_ms : Double, interval_ms : Double) -> String { @runtime_and_do_core.machine_daemon_plan_catalog_heal_json(has_confirm, has_session, has_activation_phase, has_not_before, not_before_ms, now_ms, interval_ms) }
#export_name("machineDaemonPlanEvictSilentJson")
pub fn runtime_and_do_core__machine_daemon_plan_evict_silent_json(candidates_json : String, now_ms : Double, silence_ms : Double) -> String { @runtime_and_do_core.machine_daemon_plan_evict_silent_json(candidates_json, now_ms, silence_ms) }
#export_name("machineDaemonPlanRehydrateRouteJson")
pub fn runtime_and_do_core__machine_daemon_plan_rehydrate_route_json(incoming_seen_ms : Double, incoming_conn_ms : Double, peers_json : String) -> String { @runtime_and_do_core.machine_daemon_plan_rehydrate_route_json(incoming_seen_ms, incoming_conn_ms, peers_json) }
#export_name("machineDaemonPlanResolveSoleRouteJson")
pub fn runtime_and_do_core__machine_daemon_plan_resolve_sole_route_json(candidates_json : String) -> String { @runtime_and_do_core.machine_daemon_plan_resolve_sole_route_json(candidates_json) }
#export_name("machineDaemonPlanStandbySlotsJson")
pub fn runtime_and_do_core__machine_daemon_plan_standby_slots_json(sessions_json : String, owner_user_id : String, filter_ids_json : String) -> String { @runtime_and_do_core.machine_daemon_plan_standby_slots_json(sessions_json, owner_user_id, filter_ids_json) }
#export_name("machineDaemonPlanDispatchGateJson")
pub fn runtime_and_do_core__machine_daemon_plan_dispatch_gate_json(has_activation_phase : Bool, msg_type : String) -> String { @runtime_and_do_core.machine_daemon_plan_dispatch_gate_json(has_activation_phase, msg_type) }
#export_name("machineDaemonPlanDispatchPostJson")
pub fn runtime_and_do_core__machine_daemon_plan_dispatch_post_json(delivered : Bool, msg_type : String, snapshot_complete : Bool, msg_ok : Bool, msg_instance_id : String, has_receipt : Bool, receipt_phase : String, had_activation_phase : Bool) -> String { @runtime_and_do_core.machine_daemon_plan_dispatch_post_json(delivered, msg_type, snapshot_complete, msg_ok, msg_instance_id, has_receipt, receipt_phase, had_activation_phase) }
#export_name("machineDaemonPlanDeliverPreparedGate")
pub fn runtime_and_do_core__machine_daemon_plan_deliver_prepared_gate(has_owner : Bool, socket_open : Bool, session_epoch : Double, input_epoch : Double) -> String { @runtime_and_do_core.machine_daemon_plan_deliver_prepared_gate(has_owner, socket_open, session_epoch, input_epoch) }
#export_name("nornFormatDiagnosticsStr")
pub fn runtime_and_do_core__norn_format_diagnostics_str(prefix : String, diagnostics_json : String) -> String { @runtime_and_do_core.norn_format_diagnostics_str(prefix, diagnostics_json) }
#export_name("nornBlockTagStr")
pub fn runtime_and_do_core__norn_block_tag_str(kind : String, name : String, has_edition : Bool, edition : String) -> String { @runtime_and_do_core.norn_block_tag_str(kind, name, has_edition, edition) }
#export_name("nornGuardRunningBlocksPlanJson")
pub fn runtime_and_do_core__norn_guard_running_blocks_plan_json(current_blocks_json : String, target_blocks_json : String, running_names_json : String, remove_names_json : String, libs_changed : Bool) -> String { @runtime_and_do_core.norn_guard_running_blocks_plan_json(current_blocks_json, target_blocks_json, running_names_json, remove_names_json, libs_changed) }
#export_name("nornNormalizeOptionObjJson")
pub fn runtime_and_do_core__norn_normalize_option_obj_json(item_json : String) -> String { @runtime_and_do_core.norn_normalize_option_obj_json(item_json) }
#export_name("nornClassifyReadAnswer")
pub fn runtime_and_do_core__norn_classify_read_answer(verb : String, has_form : Bool, form_kind : String, form_name : String, form_def_kind : String, has_eval_value : Bool, eval_value_type : String) -> String { @runtime_and_do_core.norn_classify_read_answer(verb, has_form, form_kind, form_name, form_def_kind, has_eval_value, eval_value_type) }
#export_name("nornPassesUndeliverableReason")
pub fn runtime_and_do_core__norn_passes_undeliverable_reason(deliverable_ok : Bool, holder : String, is_app : Bool, has_app_refusal : Bool, app_refusal : String, is_person : Bool, cond_count : Int32, has_cond_refusal : Bool, cond_refusal : String, delivery_bytes : Int32, max_bytes : Int32) -> String { @runtime_and_do_core.norn_passes_undeliverable_reason(deliverable_ok, holder, is_app, has_app_refusal, app_refusal, is_person, cond_count, has_cond_refusal, cond_refusal, delivery_bytes, max_bytes) }
#export_name("nornStepPlanDrainingJson")
pub fn runtime_and_do_core__norn_step_plan_draining_json(requests_json : String, delivered_ids_json : String, delegated_ids_json : String) -> String { @runtime_and_do_core.norn_step_plan_draining_json(requests_json, delivered_ids_json, delegated_ids_json) }
#export_name("nornStepFinalizeWriteJson")
pub fn runtime_and_do_core__norn_step_finalize_write_json(status : String, channel_id : String, requests_json : String, prev_requests_json : String, request_branches_json : String, branch_meta_json : String, active_branch_ids_json : String, said_count : Int32) -> String { @runtime_and_do_core.norn_step_finalize_write_json(status, channel_id, requests_json, prev_requests_json, request_branches_json, branch_meta_json, active_branch_ids_json, said_count) }
#export_name("nornProgramReplyToId")
pub fn runtime_and_do_core__norn_program_reply_to_id(program_id : String, on_page : Bool, ask_prefix : String, harness_prefix : String, parsed_message_id : String) -> String { @runtime_and_do_core.norn_program_reply_to_id(program_id, on_page, ask_prefix, harness_prefix, parsed_message_id) }
#export_name("nornProgramBuildSayPayloadJson")
pub fn runtime_and_do_core__norn_program_build_say_payload_json(input_json : String) -> String { @runtime_and_do_core.norn_program_build_say_payload_json(input_json) }
#export_name("nornProgramFormatStartProblems")
pub fn runtime_and_do_core__norn_program_format_start_problems(total : Int32, partition_outcome : String, partition_started : Int32, problems_json : String) -> String { @runtime_and_do_core.norn_program_format_start_problems(total, partition_outcome, partition_started, problems_json) }
#export_name("nornProgramPlanSyncDiffJson")
pub fn runtime_and_do_core__norn_program_plan_sync_diff_json(prev_blocks_json : String, next_blocks_json : String) -> String { @runtime_and_do_core.norn_program_plan_sync_diff_json(prev_blocks_json, next_blocks_json) }
#export_name("nornProgramEventRetryDelayMs")
pub fn runtime_and_do_core__norn_program_event_retry_delay_ms(attempts : Int32) -> Int32 { @runtime_and_do_core.norn_program_event_retry_delay_ms(attempts) }
#export_name("nornProgramValidateDelegateSyntaxJson")
pub fn runtime_and_do_core__norn_program_validate_delegate_syntax_json(raw_to : String) -> String { @runtime_and_do_core.norn_program_validate_delegate_syntax_json(raw_to) }
#export_name("nornProgramDelegateTargetRefusal")
pub fn runtime_and_do_core__norn_program_delegate_target_refusal(to : String, is_person : Bool, people_count : Int32, first_person_id : String, delegator_is_person : Bool, delegator_user_id : String, is_instance : Bool, has_instance_at : Bool, is_agent : Bool) -> String { @runtime_and_do_core.norn_program_delegate_target_refusal(to, is_person, people_count, first_person_id, delegator_is_person, delegator_user_id, is_instance, has_instance_at, is_agent) }
#export_name("nornProgramBuildReopenPlanJson")
pub fn runtime_and_do_core__norn_program_build_reopen_plan_json(author_mention : String, request_ref : String, actor_label : String, has_previous_text : Bool, previous_text : String, answer : String, has_reason : Bool, reason : String, base_resolution_json : String, selected_values_json : String) -> String { @runtime_and_do_core.norn_program_build_reopen_plan_json(author_mention, request_ref, actor_label, has_previous_text, previous_text, answer, has_reason, reason, base_resolution_json, selected_values_json) }
#export_name("nornProgramBuildCardNoteJson")
pub fn runtime_and_do_core__norn_program_build_card_note_json(kind : String, actor_kind : String, actor_label : String, actor_id : String, text : String, target_ref : String, prefix : String) -> String { @runtime_and_do_core.norn_program_build_card_note_json(kind, actor_kind, actor_label, actor_id, text, target_ref, prefix) }
#export_name("nornProgramExtractHarnessAnswerJson")
pub fn runtime_and_do_core__norn_program_extract_harness_answer_json(ended_json : String) -> String { @runtime_and_do_core.norn_program_extract_harness_answer_json(ended_json) }
#export_name("pageSessionRouteRequest")
pub fn runtime_and_do_core__page_session_route_request(method_str : String, pathname : String) -> String { @runtime_and_do_core.page_session_route_request(method_str, pathname) }
#export_name("pagePrincipalFromSessionJson")
pub fn runtime_and_do_core__page_principal_from_session_json(principal_json : String) -> String { @runtime_and_do_core.page_principal_from_session_json(principal_json) }
#export_name("pageSessionPlanBlockViewDeliveryJson")
pub fn runtime_and_do_core__page_session_plan_block_view_delivery_json(frame_valid : Bool, frame_type : String, allowed_ids_json : String, sockets_json : String) -> String { @runtime_and_do_core.page_session_plan_block_view_delivery_json(frame_valid, frame_type, allowed_ids_json, sockets_json) }
#export_name("pageSessionPlanChunkCleanupJson")
pub fn runtime_and_do_core__page_session_plan_chunk_cleanup_json(prev_doc_count : Int32, has_prev_doc_gen : Bool, prev_doc_gen : String, next_doc_count : Int32, has_next_doc_gen : Bool, next_doc_gen : String, prev_base_count : Int32, has_prev_base_gen : Bool, prev_base_gen : String, next_base_count : Int32, has_next_base_gen : Bool, next_base_gen : String, prev_manifest_count : Int32, has_prev_manifest_gen : Bool, prev_manifest_gen : String, next_manifest_count : Int32, has_next_manifest_gen : Bool, next_manifest_gen : String) -> String { @runtime_and_do_core.page_session_plan_chunk_cleanup_json(prev_doc_count, has_prev_doc_gen, prev_doc_gen, next_doc_count, has_next_doc_gen, next_doc_gen, prev_base_count, has_prev_base_gen, prev_base_gen, next_base_count, has_next_base_gen, next_base_gen, prev_manifest_count, has_prev_manifest_gen, prev_manifest_gen, next_manifest_count, has_next_manifest_gen, next_manifest_gen) }
#export_name("pageSessionPlanDirtyShardJson")
pub fn runtime_and_do_core__page_session_plan_dirty_shard_json(block_id : String, body_bytes_len : Int32, update_bytes_len : Int32, max_inline_bytes : Int32, has_prev_chunk : Bool, prev_chunk_gen : String, prev_chunk_count : Int32, new_chunk_gen : String) -> String { @runtime_and_do_core.page_session_plan_dirty_shard_json(block_id, body_bytes_len, update_bytes_len, max_inline_bytes, has_prev_chunk, prev_chunk_gen, prev_chunk_count, new_chunk_gen) }
#export_name("pageSessionBuildTicketPayloadJson")
pub fn runtime_and_do_core__page_session_build_ticket_payload_json(body_json : String) -> String { @runtime_and_do_core.page_session_build_ticket_payload_json(body_json) }
#export_name("pageSessionBuildAttachmentJson")
pub fn runtime_and_do_core__page_session_build_attachment_json(connection_id : String, ticket_json : String) -> String { @runtime_and_do_core.page_session_build_attachment_json(connection_id, ticket_json) }
#export_name("pageSessionValidateBlockShardSyncJson")
pub fn runtime_and_do_core__page_session_validate_block_shard_sync_json(body_json : String) -> String { @runtime_and_do_core.page_session_validate_block_shard_sync_json(body_json) }
#export_name("pageSessionClassifyCommitError")
pub fn runtime_and_do_core__page_session_classify_commit_error(is_page_control_error : Bool, status : Int32, code : String) -> String { @runtime_and_do_core.page_session_classify_commit_error(is_page_control_error, status, code) }
#export_name("pageSessionPlanSettleJson")
pub fn runtime_and_do_core__page_session_plan_settle_json(socket_count : Int32, has_pending_edits : Bool, retry_transient : Bool, retries : Int32, has_programs_due : Bool) -> String { @runtime_and_do_core.page_session_plan_settle_json(socket_count, has_pending_edits, retry_transient, retries, has_programs_due) }
#export_name("pageSessionProgramsRetryDelayMs")
pub fn runtime_and_do_core__page_session_programs_retry_delay_ms(attempt : Int32) -> Int32 { @runtime_and_do_core.page_session_programs_retry_delay_ms(attempt) }
#export_name("pageSessionPlanSummaryDueJson")
pub fn runtime_and_do_core__page_session_plan_summary_due_json(has_identity : Bool, has_people : Bool, has_last : Bool, last_ended : Bool, last_started_at : Double, last_revision : Double, now_ms : Double) -> String { @runtime_and_do_core.page_session_plan_summary_due_json(has_identity, has_people, has_last, last_ended, last_started_at, last_revision, now_ms) }
#export_name("pageSessionPlanWakeMissingJson")
pub fn runtime_and_do_core__page_session_plan_wake_missing_json(connected_json : String, waking_json : String, due_json : String) -> String { @runtime_and_do_core.page_session_plan_wake_missing_json(connected_json, waking_json, due_json) }
#export_name("pageSessionPlanRevalidateKeysJson")
pub fn runtime_and_do_core__page_session_plan_revalidate_keys_json(sockets_json : String) -> String { @runtime_and_do_core.page_session_plan_revalidate_keys_json(sockets_json) }
#export_name("pageSessionPlanRevalidateActionsJson")
pub fn runtime_and_do_core__page_session_plan_revalidate_actions_json(sockets_json : String, socket_keys_json : String, verdicts_json : String) -> String { @runtime_and_do_core.page_session_plan_revalidate_actions_json(sockets_json, socket_keys_json, verdicts_json) }
#export_name("pageSessionPlanRehydrateLoaderJson")
pub fn runtime_and_do_core__page_session_plan_rehydrate_loader_json(has_first_principal : Bool, has_arg_principal : Bool, persisted_json : String, socket_count : Int32) -> String { @runtime_and_do_core.page_session_plan_rehydrate_loader_json(has_first_principal, has_arg_principal, persisted_json, socket_count) }
#export_name("pageSessionPlanEditScheduleNoteJson")
pub fn runtime_and_do_core__page_session_plan_edit_schedule_note_json(has_programs_problem : Bool, programs_problem : String, has_programs_found : Bool, found_key : String, synced_key : String, has_synced_key : Bool) -> String { @runtime_and_do_core.page_session_plan_edit_schedule_note_json(has_programs_problem, programs_problem, has_programs_found, found_key, synced_key, has_synced_key) }
#export_name("pageSessionPlanCommitPostJson")
pub fn runtime_and_do_core__page_session_plan_commit_post_json(revision_kind : String, facts_changed : Bool, reanchored_count : Int32, edited_blocks_count : Int32, principal_kind : String, principal_system : Bool, has_previous_body : Bool, from_live_socket : Bool, conversation_ids_count : Int32) -> String { @runtime_and_do_core.page_session_plan_commit_post_json(revision_kind, facts_changed, reanchored_count, edited_blocks_count, principal_kind, principal_system, has_previous_body, from_live_socket, conversation_ids_count) }
#export_name("relayRuntimeAdmitCell")
pub fn runtime_and_do_core__relay_runtime_admit_cell(has_owner_cell : Bool, owner_cell : String, computed_owner_cell : String) -> String { @runtime_and_do_core.relay_runtime_admit_cell(has_owner_cell, owner_cell, computed_owner_cell) }
#export_name("relayRuntimeBoundedId")
pub fn runtime_and_do_core__relay_runtime_bounded_id(raw : String, max_len : Int32) -> String { @runtime_and_do_core.relay_runtime_bounded_id(raw, max_len) }
#export_name("relayRuntimeParseAgentPresenceQueryJson")
pub fn runtime_and_do_core__relay_runtime_parse_agent_presence_query_json(has_agent_id : Bool, raw_agent_id : String, has_run_id : Bool, raw_run_id : String, has_instance_id : Bool, raw_instance_id : String, has_channel_id : Bool, raw_channel_id : String) -> String { @runtime_and_do_core.relay_runtime_parse_agent_presence_query_json(has_agent_id, raw_agent_id, has_run_id, raw_run_id, has_instance_id, raw_instance_id, has_channel_id, raw_channel_id) }
#export_name("relayRuntimeValidateAgentTraceQueryJson")
pub fn runtime_and_do_core__relay_runtime_validate_agent_trace_query_json(raw_instance_id : String, max_events : Double, limit_cap : Int32, has_order : Bool, order_val : String, has_since : Bool, since_valid : Bool, has_before : Bool, before_valid : Bool, has_wait_ms : Bool, wait_ms : Double, wait_cap : Int32) -> String { @runtime_and_do_core.relay_runtime_validate_agent_trace_query_json(raw_instance_id, max_events, limit_cap, has_order, order_val, has_since, since_valid, has_before, before_valid, has_wait_ms, wait_ms, wait_cap) }
#export_name("relayRuntimeValidateTurnRetryJson")
pub fn runtime_and_do_core__relay_runtime_validate_turn_retry_json(body_json : String) -> Bool { @runtime_and_do_core.relay_runtime_validate_turn_retry_json(body_json) }
#export_name("relayRuntimeValidateSwitchContinuationJson")
pub fn runtime_and_do_core__relay_runtime_validate_switch_continuation_json(body_json : String) -> String { @runtime_and_do_core.relay_runtime_validate_switch_continuation_json(body_json) }
#export_name("relayRuntimeValidateInboxWakeJson")
pub fn runtime_and_do_core__relay_runtime_validate_inbox_wake_json(body_json : String) -> String { @runtime_and_do_core.relay_runtime_validate_inbox_wake_json(body_json) }
#export_name("relayRuntimeValidateControlSwitchJson")
pub fn runtime_and_do_core__relay_runtime_validate_control_switch_json(body_json : String) -> String { @runtime_and_do_core.relay_runtime_validate_control_switch_json(body_json) }
#export_name("relayRuntimeValidateTurnInterruptJson")
pub fn runtime_and_do_core__relay_runtime_validate_turn_interrupt_json(body_json : String) -> String { @runtime_and_do_core.relay_runtime_validate_turn_interrupt_json(body_json) }
#export_name("relayRuntimeValidateObservableEventJson")
pub fn runtime_and_do_core__relay_runtime_validate_observable_event_json(is_channel : Bool, body_json : String) -> String { @runtime_and_do_core.relay_runtime_validate_observable_event_json(is_channel, body_json) }
#export_name("relayRuntimeValidateMachineControlJson")
pub fn runtime_and_do_core__relay_runtime_validate_machine_control_json(kind : String, body_json : String) -> String { @runtime_and_do_core.relay_runtime_validate_machine_control_json(kind, body_json) }
#export_name("relayRuntimePlanCommittedEventJson")
pub fn runtime_and_do_core__relay_runtime_plan_committed_event_json(byte_length : Int32, payload_json : String, has_catalog_event : Bool, catalog_revision : Double, has_workspace_event : Bool, workspace_revision : Double, workspace_resource_safe : String, has_trace_event : Bool, trace_version : Double, trace_owner_id : String, trace_viewer_id : String) -> String { @runtime_and_do_core.relay_runtime_plan_committed_event_json(byte_length, payload_json, has_catalog_event, catalog_revision, has_workspace_event, workspace_revision, workspace_resource_safe, has_trace_event, trace_version, trace_owner_id, trace_viewer_id) }
#export_name("relayRuntimePlanHumanFanoutJson")
pub fn runtime_and_do_core__relay_runtime_plan_human_fanout_json(label : String, accepted : Bool, reason : String, delivered : Int32, failed : Int32, fail_on_partial : Bool) -> String { @runtime_and_do_core.relay_runtime_plan_human_fanout_json(label, accepted, reason, delivered, failed, fail_on_partial) }
