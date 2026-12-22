#export_name("planAppendPreflightJson")
pub fn message_authority__plan_append_preflight_json(channel_id_raw : String, command_json : String, flags_json : String) -> @message_authority.MbtAuthorityDecision { @message_authority.plan_append_preflight_json(channel_id_raw, command_json, flags_json) }
#export_name("planAppendCommitJson")
pub fn message_authority__plan_append_commit_json(input_json : String) -> @message_authority.MbtAuthorityDecision { @message_authority.plan_append_commit_json(input_json) }
#export_name("finalizeAppendResultJson")
pub fn message_authority__finalize_append_result_json(result_json : String, actor_kind : String, actor_id : String, run_owner_user_id : String?, work_target_json : String, message_id : String, channel_id : String, body : String) -> String { @message_authority.finalize_append_result_json(result_json, actor_kind, actor_id, run_owner_user_id, work_target_json, message_id, channel_id, body) }
#export_name("planAcknowledgeJson")
pub fn message_authority__plan_acknowledge_json(channel_id : String, actor_json : String, input_json : String) -> @message_authority.MbtAuthorityDecision { @message_authority.plan_acknowledge_json(channel_id, actor_json, input_json) }
#export_name("extractContentAuthorityJson")
pub fn message_authority__extract_content_authority_json(receipt_json : String) -> String { @message_authority.extract_content_authority_json(receipt_json) }
#export_name("selectIdlestLiveInstanceIndex")
pub fn message_authority__select_idlest_live_instance_index(candidates_json : String) -> Int32 { @message_authority.select_idlest_live_instance_index(candidates_json) }
#export_name("planDocumentWorkJson")
pub fn message_authority__plan_document_work_json(has_scope : Bool, scope_has_broadcast : Bool, live_audience_mode : String, resting_audience_mode : String, exclude_instance_id : String?, instances_json : String, matched_instance_ids : FixedArray[String]) -> String { @message_authority.plan_document_work_json(has_scope, scope_has_broadcast, live_audience_mode, resting_audience_mode, exclude_instance_id, instances_json, matched_instance_ids) }
#export_name("selectRestingWakePlanJson")
pub fn message_authority__select_resting_wake_plan_json(instances_json : String, has_broadcast : Bool, has_exact : Bool, has_new_instance_summon : Bool, matched_ids : FixedArray[String]) -> String { @message_authority.select_resting_wake_plan_json(instances_json, has_broadcast, has_exact, has_new_instance_summon, matched_ids) }
#export_name("filterLaunchableEditSummons")
pub fn message_authority__filter_launchable_edit_summons(new_summons : FixedArray[String], modified_summons : FixedArray[String]) -> FixedArray[String] { @message_authority.filter_launchable_edit_summons(new_summons, modified_summons) }
#export_name("extractExternalEditRouteContextJson")
pub fn message_authority__extract_external_edit_route_context_json(input_json : String) -> String { @message_authority.extract_external_edit_route_context_json(input_json) }
#export_name("extractYjsEditSyncContextJson")
pub fn message_authority__extract_yjs_edit_sync_context_json(edited_json : String, actor_user_id : String?) -> String { @message_authority.extract_yjs_edit_sync_context_json(edited_json, actor_user_id) }
#export_name("planBroadcastUpdateFramesJson")
pub fn message_authority__plan_broadcast_update_frames_json(messages_json : String, wake_all : Bool, wake_subscriber_ids : FixedArray[String], has_attention_targets : Bool, attention_target_ids : FixedArray[String], content_authority_json : String) -> String { @message_authority.plan_broadcast_update_frames_json(messages_json, wake_all, wake_subscriber_ids, has_attention_targets, attention_target_ids, content_authority_json) }
#export_name("githubFactAttemptCommandId")
pub fn message_authority__github_fact_attempt_command_id(command_id : String, attempt : Int32) -> String { @message_authority.github_fact_attempt_command_id(command_id, attempt) }
#export_name("planAppFactWorkAudienceJson")
pub fn message_authority__plan_app_fact_work_audience_json(terminal : Bool, subscribers : FixedArray[String]) -> String { @message_authority.plan_app_fact_work_audience_json(terminal, subscribers) }
#export_name("planAppFactAppendFieldsJson")
pub fn message_authority__plan_app_fact_append_fields_json(outcome_metadata_json : String, include_activity_provenance : Bool, under_message_id : String?, after_message_id : String?) -> String { @message_authority.plan_app_fact_append_fields_json(outcome_metadata_json, include_activity_provenance, under_message_id, after_message_id) }
#export_name("isCommittedWorkTargetJson")
pub fn message_authority__is_committed_work_target_json(value_json : String) -> Bool { @message_authority.is_committed_work_target_json(value_json) }
#export_name("isLiveRoutingJson")
pub fn message_authority__is_live_routing_json(value_json : String) -> Bool { @message_authority.is_live_routing_json(value_json) }
#export_name("planDeliverChannelMessageJson")
pub fn message_authority__plan_deliver_channel_message_json(payload_json : String, routing_json : String, sanitized_metadata_json : String, metadata_unchanged : Bool, non_document_runtime_wake : Bool, fallback_wake_on_zero_work : Bool, work_target_metadata_val : String?) -> String { @message_authority.plan_deliver_channel_message_json(payload_json, routing_json, sanitized_metadata_json, metadata_unchanged, non_document_runtime_wake, fallback_wake_on_zero_work, work_target_metadata_val) }
#export_name("reduceDeliveryAgentResponsesJson")
pub fn message_authority__reduce_delivery_agent_responses_json(responses_json : String, collect_woken : Bool, collect_interrupted : Bool, collect_connected : Bool, is_update : Bool, allow_fallback_wake : Bool, target_instance_id : String?) -> String { @message_authority.reduce_delivery_agent_responses_json(responses_json, collect_woken, collect_interrupted, collect_connected, is_update, allow_fallback_wake, target_instance_id) }
#export_name("parseSpaceAttentionSubjectJson")
pub fn message_authority__parse_space_attention_subject_json(subject_id : String) -> String { @message_authority.parse_space_attention_subject_json(subject_id) }
#export_name("resolveAttachmentOwnerUserIdJson")
pub fn message_authority__resolve_attachment_owner_user_id_json(command_json : String) -> @message_authority.MbtAuthorityDecision { @message_authority.resolve_attachment_owner_user_id_json(command_json) }
#export_name("selectAgentRunWorkBlockId")
pub fn message_authority__select_agent_run_work_block_id(messages_json : String, instance_id : String, is_standalone_connector : FixedArray[Bool]) -> String? { @message_authority.select_agent_run_work_block_id(messages_json, instance_id, is_standalone_connector) }
#export_name("planChannelLiveDeliveryJson")
pub fn message_authority__plan_channel_live_delivery_json(payload_json : String, routing_notifications_json : String, non_document_runtime_wake : Bool, has_push_config : Bool) -> String { @message_authority.plan_channel_live_delivery_json(payload_json, routing_notifications_json, non_document_runtime_wake, has_push_config) }
#export_name("buildCardAnsweredCommandId")
pub fn message_authority__build_card_answered_command_id(channel_id : String, user_id : String, uuid : String) -> String { @message_authority.build_card_answered_command_id(channel_id, user_id, uuid) }
#export_name("planHistoryRequest")
pub fn message_authority__plan_history_request(has_after_sequence : Bool, has_after_position : Bool, order : String?, has_limit : Bool, limit : Int32, has_expand_folded_to : Bool, expand_folded_to : Double, max_fold_limit : Int32) -> @message_authority.MbtHistoryRequestPlan { @message_authority.plan_history_request(has_after_sequence, has_after_position, order, has_limit, limit, has_expand_folded_to, expand_folded_to, max_fold_limit) }
#export_name("selectHistoryPageByBudget")
pub fn message_authority__select_history_page_by_budget(candidate_wire_bytes : FixedArray[Int32], forward : Bool, page_byte_budget : Int32) -> @message_authority.MbtHistoryPageBudgetResult { @message_authority.select_history_page_by_budget(candidate_wire_bytes, forward, page_byte_budget) }
#export_name("planBatchTailByteTrimsJson")
pub fn message_authority__plan_batch_tail_byte_trims_json(channels_json : String, per_channel_budget : Int32, total_budget : Int32) -> String { @message_authority.plan_batch_tail_byte_trims_json(channels_json, per_channel_budget, total_budget) }
#export_name("planBatchTailsFoldPhase2")
pub fn message_authority__plan_batch_tails_fold_phase2(underfilled_count : Int32, phase1_estimated_bytes : Int32, total_byte_budget : Int32) -> @message_authority.MbtBatchFoldPhase2Plan { @message_authority.plan_batch_tails_fold_phase2(underfilled_count, phase1_estimated_bytes, total_byte_budget) }
#export_name("planMessageSearchQuery")
pub fn message_authority__plan_message_search_query(query : String, has_channel_id : Bool, has_from : Bool, has_resume_token : Bool) -> @message_authority.MbtSearchQueryPlan { @message_authority.plan_message_search_query(query, has_channel_id, has_from, has_resume_token) }
#export_name("matchSearchCandidateJson")
pub fn message_authority__match_search_candidate_json(candidate_json : String, needle_lower : String, agent_name_lower : String?) -> String { @message_authority.match_search_candidate_json(candidate_json, needle_lower, agent_name_lower) }
#export_name("planSearchLoopStep")
pub fn message_authority__plan_search_loop_step(scanned : Int32, budget : Int32, result_count : Int32, result_limit : Int32, candidate_page_size : Int32, last_batch_count : Int32, last_requested : Int32, is_initial : Bool) -> @message_authority.MbtSearchStepDecision { @message_authority.plan_search_loop_step(scanned, budget, result_count, result_limit, candidate_page_size, last_batch_count, last_requested, is_initial) }
#export_name("evaluateBlockAccessJson")
pub fn message_authority__evaluate_block_access_json(input_json : String) -> @message_authority.MbtAuthorityDecision { @message_authority.evaluate_block_access_json(input_json) }
#export_name("planEditCandidatePreflightJson")
pub fn message_authority__plan_edit_candidate_preflight_json(input_json : String) -> @message_authority.MbtAuthorityDecision { @message_authority.plan_edit_candidate_preflight_json(input_json) }
#export_name("planEditMetadataAndResidualJson")
pub fn message_authority__plan_edit_metadata_and_residual_json(input_json : String) -> @message_authority.MbtAuthorityDecision { @message_authority.plan_edit_metadata_and_residual_json(input_json) }
#export_name("planEditUpdateDispatchJson")
pub fn message_authority__plan_edit_update_dispatch_json(input_json : String) -> @message_authority.MbtAuthorityDecision { @message_authority.plan_edit_update_dispatch_json(input_json) }
#export_name("planCollectionMutationJson")
pub fn message_authority__plan_collection_mutation_json(family : String, actor_kind : String, actor_id : String, input_json : String) -> @message_authority.MbtAuthorityDecision { @message_authority.plan_collection_mutation_json(family, actor_kind, actor_id, input_json) }
#export_name("planMessageMoveJson")
pub fn message_authority__plan_message_move_json(kind : String, channel_id : String, actor_json : String, input_json : String) -> @message_authority.MbtAuthorityDecision { @message_authority.plan_message_move_json(kind, channel_id, actor_json, input_json) }
#export_name("planDocumentPatchTargetsJson")
pub fn message_authority__plan_document_patch_targets_json(operations_json : String) -> @message_authority.MbtAuthorityDecision { @message_authority.plan_document_patch_targets_json(operations_json) }
#export_name("planWorkActivityUpdateJson")
pub fn message_authority__plan_work_activity_update_json(candidate_message_kind : String, candidate_recalled : Bool, existing_activity_json : String, next_activity_json : String, bundle_residual_json : String, has_bundle_residual : Bool) -> @message_authority.MbtAuthorityDecision { @message_authority.plan_work_activity_update_json(candidate_message_kind, candidate_recalled, existing_activity_json, next_activity_json, bundle_residual_json, has_bundle_residual) }
#export_name("planSystemNoticeUpdateJson")
pub fn message_authority__plan_system_notice_update_json(candidate_message_kind : String, candidate_recalled : Bool, bundle_body : String, bundle_residual_json : String, has_bundle_residual : Bool, source : String, instance_id : String, next_body : String, incoming_app_metadata_json : String) -> @message_authority.MbtAuthorityDecision { @message_authority.plan_system_notice_update_json(candidate_message_kind, candidate_recalled, bundle_body, bundle_residual_json, has_bundle_residual, source, instance_id, next_body, incoming_app_metadata_json) }
#export_name("validateAppFactCandidate")
pub fn message_authority__validate_app_fact_candidate(is_xmatrix_author : Bool, expected_app_author_id : String, candidate_sender_kind : String, candidate_sender_id : String, candidate_recalled : Bool) -> @message_authority.MbtAuthorityDecision { @message_authority.validate_app_fact_candidate(is_xmatrix_author, expected_app_author_id, candidate_sender_kind, candidate_sender_id, candidate_recalled) }
#export_name("extractQuestionnaireRouteJson")
pub fn message_authority__extract_questionnaire_route_json(metadata_json : String, sender_snapshot_json : String, from_ledger : Bool) -> String { @message_authority.extract_questionnaire_route_json(metadata_json, sender_snapshot_json, from_ledger) }
#export_name("planSenderRepairRequestJson")
pub fn message_authority__plan_sender_repair_request_json(actor_kind : String, input_json : String) -> @message_authority.MbtAuthorityDecision { @message_authority.plan_sender_repair_request_json(actor_kind, input_json) }
#export_name("validateSenderRepairCandidateJson")
pub fn message_authority__validate_sender_repair_candidate_json(candidate_sender_kind : String, candidate_sender_id : String, candidate_record_digest : String, has_payload_bundle : Bool, existing_snapshot_json : String, expected_json : String) -> @message_authority.MbtAuthorityDecision { @message_authority.validate_sender_repair_candidate_json(candidate_sender_kind, candidate_sender_id, candidate_record_digest, has_payload_bundle, existing_snapshot_json, expected_json) }
#export_name("validateBlockUndoPreflight")
pub fn message_authority__validate_block_undo_preflight(block_id : String, revisions_enabled : Bool, has_expected_version : Bool, expected_version : Int32, current_version : Int32, has_requested_target_rev : Bool, requested_target_rev : Int32, has_target : Bool, target_rev : Int32, has_current_rev : Bool, current_rev : Int32, target_has_payload : Bool) -> @message_authority.MbtAuthorityDecision { @message_authority.validate_block_undo_preflight(block_id, revisions_enabled, has_expected_version, expected_version, current_version, has_requested_target_rev, requested_target_rev, has_target, target_rev, has_current_rev, current_rev, target_has_payload) }
#export_name("classifyAppFactAppendError")
pub fn message_authority__classify_app_fact_append_error(is_authority_error : Bool, error_code : String, has_placement : Bool, attempt : Int32) -> String { @message_authority.classify_app_fact_append_error(is_authority_error, error_code, has_placement, attempt) }
#export_name("planAppFactAboutScheduleKind")
pub fn message_authority__plan_app_fact_about_schedule_kind(schedule_about : Bool, include_activity_provenance : Bool, is_terminal : Bool, mode : String, has_valid_sequence : Bool, sequence : Int32) -> String { @message_authority.plan_app_fact_about_schedule_kind(schedule_about, include_activity_provenance, is_terminal, mode, has_valid_sequence, sequence) }
#export_name("buildAppFactInitialDeliveryPayloadJson")
pub fn message_authority__build_app_fact_initial_delivery_payload_json(channel_id : String, message_id : String, body : String, committed_json : String, pub_evidence_json : String, from_json : String, app_metadata_json : String, work_fields_json : String, now_iso : String) -> String { @message_authority.build_app_fact_initial_delivery_payload_json(channel_id, message_id, body, committed_json, pub_evidence_json, from_json, app_metadata_json, work_fields_json, now_iso) }
#export_name("planDocumentPatchPostEffectsJson")
pub fn message_authority__plan_document_patch_post_effects_json(channel_id : String, edits_json : String, tombstones_json : String, substantive_flags : FixedArray[Bool], woken_counts_json : String, actor_user_id : String?, now_iso : String) -> String { @message_authority.plan_document_patch_post_effects_json(channel_id, edits_json, tombstones_json, substantive_flags, woken_counts_json, actor_user_id, now_iso) }
#export_name("buildPrepareAppendWorkTargetJson")
pub fn message_authority__build_prepare_append_work_target_json(body : String, sender_kind : String, sender_id : String, run_proof_instance_id : String?, reply_to_message_id : String?) -> String { @message_authority.build_prepare_append_work_target_json(body, sender_kind, sender_id, run_proof_instance_id, reply_to_message_id) }
#export_name("shouldRetryMessageMutationConflict")
pub fn message_authority__should_retry_message_mutation_conflict(explicit_expected_version : Bool, is_authority_error : Bool, error_code : String, attempt : Int32, max_attempts : Int32) -> Bool { @message_authority.should_retry_message_mutation_conflict(explicit_expected_version, is_authority_error, error_code, attempt, max_attempts) }
#export_name("classifyAppendCoordinationErrorCode")
pub fn message_authority__classify_append_coordination_error_code(is_authority_error : Bool, authority_code : String, is_error : Bool, error_name : String) -> String { @message_authority.classify_append_coordination_error_code(is_authority_error, authority_code, is_error, error_name) }
#export_name("planBlockPlacementFanoutJson")
pub fn message_authority__plan_block_placement_fanout_json(placements_enabled : Bool, fanout_space_id : String?, message_json : String, tombstone : String?, fallback_at : String?, now_iso : String) -> String { @message_authority.plan_block_placement_fanout_json(placements_enabled, fanout_space_id, message_json, tombstone, fallback_at, now_iso) }
#export_name("planExternalEditRouteDecisionJson")
pub fn message_authority__plan_external_edit_route_decision_json(family : String, has_message_id : Bool, has_body : Bool, write_route : String, has_expected_version : Bool, skip_yjs_sync : Bool, has_page_session : Bool, diff_previous_body : String?, base_body : String?) -> String { @message_authority.plan_external_edit_route_decision_json(family, has_message_id, has_body, write_route, has_expected_version, skip_yjs_sync, has_page_session, diff_previous_body, base_body) }
#export_name("buildTargetedAgentWorkPayloadJson")
pub fn message_authority__build_targeted_agent_work_payload_json(channel_id : String, message_id : String, sequence : Double, body : String, from_json : String, sent_at : String, instance_id : String, sanitized_metadata_json : String) -> String { @message_authority.build_targeted_agent_work_payload_json(channel_id, message_id, sequence, body, from_json, sent_at, instance_id, sanitized_metadata_json) }
#export_name("projectProductMessageJson")
pub fn message_authority__project_product_message_json(input_json : String) -> String { @message_authority.project_product_message_json(input_json) }
#export_name("validateProductThreadSummaryJson")
pub fn message_authority__validate_product_thread_summary_json(summary_json : String) -> String { @message_authority.validate_product_thread_summary_json(summary_json) }
#export_name("buildTombstoneProductMessageJson")
pub fn message_authority__build_tombstone_product_message_json(candidate_json : String, from_json : String, input_json : String) -> String { @message_authority.build_tombstone_product_message_json(candidate_json, from_json, input_json) }
#export_name("buildMovedProductUpdateJson")
pub fn message_authority__build_moved_product_update_json(product_json : String, entity_version_json : String, actor_snapshot_json : String, after_message_id : String?) -> String { @message_authority.build_moved_product_update_json(product_json, entity_version_json, actor_snapshot_json, after_message_id) }
#export_name("projectMessageOutlineEntriesJson")
pub fn message_authority__project_message_outline_entries_json(candidates_json : String) -> String { @message_authority.project_message_outline_entries_json(candidates_json) }
#export_name("planDocumentPatchEditOpJson")
pub fn message_authority__plan_document_patch_edit_op_json(actor_kind : String, launch_not_false : Bool, operations_count : Int32, has_invocation_selections : Bool, body_matches_incoming : Bool, bundle_body : String, next_body : String, added_summons_count : Int32, force_record_rev : Bool, prepared_record_rev : Bool) -> String { @message_authority.plan_document_patch_edit_op_json(actor_kind, launch_not_false, operations_count, has_invocation_selections, body_matches_incoming, bundle_body, next_body, added_summons_count, force_record_rev, prepared_record_rev) }
#export_name("planDocumentPatchRecallOp")
pub fn message_authority__plan_document_patch_recall_op(expected_entity_version : Int32, has_op_expected_version : Bool, op_expected_version : Int32, force_record_rev : Bool, gate_record_rev : Bool) -> @message_authority.MbtAuthorityDecision { @message_authority.plan_document_patch_recall_op(expected_entity_version, has_op_expected_version, op_expected_version, force_record_rev, gate_record_rev) }
#export_name("planDocumentPatchRestoreFieldsJson")
pub fn message_authority__plan_document_patch_restore_fields_json(candidate_json : String, actor_kind : String, actor_id : String, actor_snapshot_json : String, xmatrix_snapshot_json : String, restored_at : String, force_record_rev : Bool, revisions_enabled : Bool) -> String { @message_authority.plan_document_patch_restore_fields_json(candidate_json, actor_kind, actor_id, actor_snapshot_json, xmatrix_snapshot_json, restored_at, force_record_rev, revisions_enabled) }
#export_name("shouldScanInlineComments")
pub fn message_authority__should_scan_inline_comments(previous_body : String, next_body : String, prev_is_comment : Bool, next_is_comment : Bool) -> Bool { @message_authority.should_scan_inline_comments(previous_body, next_body, prev_is_comment, next_is_comment) }
#export_name("shouldReanchorInlineComment")
pub fn message_authority__should_reanchor_inline_comment(parsed_exists : Bool, parsed_target_message_id : String, target_message_id : String, parsed_status : String, has_range : Bool) -> Bool { @message_authority.should_reanchor_inline_comment(parsed_exists, parsed_target_message_id, target_message_id, parsed_status, has_range) }
#export_name("buildRecoveryOpConflictDetailsJson")
pub fn message_authority__build_recovery_op_conflict_details_json(existing_details_json : String, current_entity_version : Int32, current_body : String, rejected_incoming_body : String) -> String { @message_authority.build_recovery_op_conflict_details_json(existing_details_json, current_entity_version, current_body, rejected_incoming_body) }
#export_name("buildHistoryResponseMetaJson")
pub fn message_authority__build_history_response_meta_json(channel_id : String, base_has_more : Bool, selected_count : Int32, candidates_count : Int32, history_head_sequence : Double, content_revision : Double, principal_acked_sequence_json : String, fresh_ink_read_state_json : String) -> String { @message_authority.build_history_response_meta_json(channel_id, base_has_more, selected_count, candidates_count, history_head_sequence, content_revision, principal_acked_sequence_json, fresh_ink_read_state_json) }
#export_name("buildEditMutationEnvelopeJson")
pub fn message_authority__build_edit_mutation_envelope_json(edit_result_json : String, candidate_json : String, edited_message_json : String, space_id : String, previous_body : String) -> String { @message_authority.build_edit_mutation_envelope_json(edit_result_json, candidate_json, edited_message_json, space_id, previous_body) }
#export_name("extractBatchTailAgentMessageIds")
pub fn message_authority__extract_batch_tail_agent_message_ids(messages_json : String) -> FixedArray[String] { @message_authority.extract_batch_tail_agent_message_ids(messages_json) }
#export_name("planEvaluationTraceUpsertJson")
pub fn message_authority__plan_evaluation_trace_upsert_json(command_id_or_uuid : String, evaluation_id_raw : String, actor_instance_id_raw : String, actor_name_raw : String) -> @message_authority.MbtAuthorityDecision { @message_authority.plan_evaluation_trace_upsert_json(command_id_or_uuid, evaluation_id_raw, actor_instance_id_raw, actor_name_raw) }
#export_name("planChannelEditCommandContextJson")
pub fn message_authority__plan_channel_edit_command_context_json(input_json : String, edited_json : String, stored_previous_body : String, has_edit_scope : Bool, scope_has_exact : Bool, scope_has_broadcast : Bool) -> String { @message_authority.plan_channel_edit_command_context_json(input_json, edited_json, stored_previous_body, has_edit_scope, scope_has_exact, scope_has_broadcast) }
#export_name("planChannelCommandMetaSyncJson")
pub fn message_authority__plan_channel_command_meta_sync_json(family : String, receipt_json : String, skip_yjs_sync : Bool) -> String { @message_authority.plan_channel_command_meta_sync_json(family, receipt_json, skip_yjs_sync) }
#export_name("planChannelMoveUpdatesJson")
pub fn message_authority__plan_channel_move_updates_json(moved_message_json : String, moved_children_json : String) -> String { @message_authority.plan_channel_move_updates_json(moved_message_json, moved_children_json) }
#export_name("buildDeliveryShareRequestJson")
pub fn message_authority__build_delivery_share_request_json(delivered_payload_json : String, share_owner : String, share_human : Bool, share_instances : Bool, notification_json : String, open_questions_json : String, has_open_questions : Bool, allow_fallback_wake : Bool) -> String { @message_authority.build_delivery_share_request_json(delivered_payload_json, share_owner, share_human, share_instances, notification_json, open_questions_json, has_open_questions, allow_fallback_wake) }
#export_name("buildFallbackWorkPayloadJson")
pub fn message_authority__build_fallback_work_payload_json(delivered_payload_json : String, sanitized_metadata_json : String, fallback_instance_id : String) -> String { @message_authority.build_fallback_work_payload_json(delivered_payload_json, sanitized_metadata_json, fallback_instance_id) }
#export_name("planMarkCardAnsweredResultJson")
pub fn message_authority__plan_mark_card_answered_result_json(result_json : String) -> String { @message_authority.plan_mark_card_answered_result_json(result_json) }
#export_name("isStreamingBlockMetadataJson")
pub fn message_authority__is_streaming_block_metadata_json(app_metadata_json : String) -> Bool { @message_authority.is_streaming_block_metadata_json(app_metadata_json) }
#export_name("isCollaborativelyEditableBlock")
pub fn message_authority__is_collaboratively_editable_block(message_id : String, sender_kind : String, message_kind : String, app_metadata_json : String) -> Bool { @message_authority.is_collaboratively_editable_block(message_id, sender_kind, message_kind, app_metadata_json) }
#export_name("validateBoundedText")
pub fn message_authority__validate_bounded_text(raw : String, has_string : Bool, field : String, maximum_bytes : Int32) -> @message_authority.MbtAuthorityDecision { @message_authority.validate_bounded_text(raw, has_string, field, maximum_bytes) }
#export_name("validatePrincipalJson")
pub fn message_authority__validate_principal_json(input_json : String) -> @message_authority.MbtAuthorityDecision { @message_authority.validate_principal_json(input_json) }
#export_name("buildImportedSenderSnapshotJson")
pub fn message_authority__build_imported_sender_snapshot_json(author_json : String, sender_id : String) -> @message_authority.MbtAuthorityDecision { @message_authority.build_imported_sender_snapshot_json(author_json, sender_id) }
#export_name("buildAgentSenderPresentationJson")
pub fn message_authority__build_agent_sender_presentation_json(value_json : String, resolved_model_label : String?) -> String { @message_authority.build_agent_sender_presentation_json(value_json, resolved_model_label) }
#export_name("buildPostgresSenderSnapshotJson")
pub fn message_authority__build_postgres_sender_snapshot_json(identity_json : String, run_identity_json : String, avatar_url : String?, resolved_model_label : String?) -> String { @message_authority.build_postgres_sender_snapshot_json(identity_json, run_identity_json, avatar_url, resolved_model_label) }
#export_name("stripCallerOriginJson")
pub fn message_authority__strip_caller_origin_json(snapshot_json : String) -> @message_authority.MbtAuthorityDecision { @message_authority.strip_caller_origin_json(snapshot_json) }
#export_name("classifyPostgresMessageFailure")
pub fn message_authority__classify_postgres_message_failure(is_authority_error : Bool, is_content_control_error : Bool, is_space_control_error : Bool, has_error_status : Bool, error_status : Int32, error_message : String, error_code : String, error_retryable : Bool, has_details : Bool, error_reason : String?, is_transaction_conflict : Bool, is_retryable_postgres : Bool, tx_conflict_error : String, tx_conflict_code : String) -> @message_authority.MbtFailureClassification { @message_authority.classify_postgres_message_failure(is_authority_error, is_content_control_error, is_space_control_error, has_error_status, error_status, error_message, error_code, error_retryable, has_details, error_reason, is_transaction_conflict, is_retryable_postgres, tx_conflict_error, tx_conflict_code) }
#export_name("isStaleChannelRoute")
pub fn message_authority__is_stale_channel_route(is_placement_stale_error : Bool, has_status : Bool, status : Int32, code : String?) -> Bool { @message_authority.is_stale_channel_route(is_placement_stale_error, has_status, status, code) }
#export_name("buildBoundedRequestId")
pub fn message_authority__build_bounded_request_id(prefix : String, id : String, max_len : Int32) -> String { @message_authority.build_bounded_request_id(prefix, id, max_len) }
