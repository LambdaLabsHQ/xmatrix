#export_name("extractUnlockablePendingIndicesJson")
pub fn session_core__extract_unlockable_pending_indices_json(input_json : String) -> String { @session_core.extract_unlockable_pending_indices_json(input_json) }
#export_name("planOooQueueAdmissionJson")
pub fn session_core__plan_ooo_queue_admission_json(input_json : String) -> String { @session_core.plan_ooo_queue_admission_json(input_json) }
#export_name("planPostSyncWriteTransitionJson")
pub fn session_core__plan_post_sync_write_transition_json(input_json : String) -> String { @session_core.plan_post_sync_write_transition_json(input_json) }
#export_name("planSyncFrameFlagsJson")
pub fn session_core__plan_sync_frame_flags_json(input_json : String) -> String { @session_core.plan_sync_frame_flags_json(input_json) }
#export_name("decodeRecoveryAnchorCandidatesJson")
pub fn session_core__decode_recovery_anchor_candidates_json(input_json : String) -> String { @session_core.decode_recovery_anchor_candidates_json(input_json) }
#export_name("hydratePersistedRecoveryStateJson")
pub fn session_core__hydrate_persisted_recovery_state_json(input_json : String) -> String { @session_core.hydrate_persisted_recovery_state_json(input_json) }
#export_name("resolveIncomingRevokedAnchorMatchesJson")
pub fn session_core__resolve_incoming_revoked_anchor_matches_json(input_json : String) -> String { @session_core.resolve_incoming_revoked_anchor_matches_json(input_json) }
#export_name("buildPreSyncXmlNodeJson")
pub fn session_core__build_presync_xml_node_json(input_json : String) -> String { @session_core.build_presync_xml_node_json(input_json) }
#export_name("buildPreSyncTextRangesJson")
pub fn session_core__build_presync_text_ranges_json(input_json : String) -> String { @session_core.build_presync_text_ranges_json(input_json) }
#export_name("partitionIntegratedCandidatesJson")
pub fn session_core__partition_integrated_candidates_json(input_json : String) -> String { @session_core.partition_integrated_candidates_json(input_json) }
#export_name("filterRevokedDeletedRangesJson")
pub fn session_core__filter_revoked_deleted_ranges_json(input_json : String) -> String { @session_core.filter_revoked_deleted_ranges_json(input_json) }
#export_name("buildRevokedRestoreContextJson")
pub fn session_core__build_revoked_restore_context_json(input_json : String) -> String { @session_core.build_revoked_restore_context_json(input_json) }
#export_name("planExciseYjsItemsJson")
pub fn session_core__plan_excise_yjs_items_json(input_json : String) -> String { @session_core.plan_excise_yjs_items_json(input_json) }
#export_name("planRestoreDroppedChildrenJson")
pub fn session_core__plan_restore_dropped_children_json(input_json : String) -> String { @session_core.plan_restore_dropped_children_json(input_json) }
#export_name("planRestoreElementAttrsJson")
pub fn session_core__plan_restore_element_attrs_json(input_json : String) -> String { @session_core.plan_restore_element_attrs_json(input_json) }
#export_name("planRestoreTextInsertionsJson")
pub fn session_core__plan_restore_text_insertions_json(input_json : String) -> String { @session_core.plan_restore_text_insertions_json(input_json) }
#export_name("planRestoreTextFormatsJson")
pub fn session_core__plan_restore_text_formats_json(input_json : String) -> String { @session_core.plan_restore_text_formats_json(input_json) }
#export_name("classifyYjsRecoveryOpsJson")
pub fn session_core__classify_yjs_recovery_ops_json(input_json : String) -> String { @session_core.classify_yjs_recovery_ops_json(input_json) }
#export_name("collectLiveRecoveryOpIdsJson")
pub fn session_core__collect_live_recovery_op_ids_json(input_json : String) -> String { @session_core.collect_live_recovery_op_ids_json(input_json) }
#export_name("clearSettledRecoveryOpIdsJson")
pub fn session_core__clear_settled_recovery_op_ids_json(input_json : String) -> String { @session_core.clear_settled_recovery_op_ids_json(input_json) }
#export_name("readYjsRangeTextJson")
pub fn session_core__read_yjs_range_text_json(input_json : String) -> String { @session_core.read_yjs_range_text_json(input_json) }
#export_name("planDeleteYjsRangeJson")
pub fn session_core__plan_delete_yjs_range_json(input_json : String) -> String { @session_core.plan_delete_yjs_range_json(input_json) }
#export_name("shouldDeleteLegacyFallbackAnchor")
pub fn session_core__should_delete_legacy_fallback_anchor(excised_by_identity : Bool, has_created_range : Bool, has_pre_existing_on_start : Bool, start_item_differs_from_anchor : Bool, has_live_text : Bool, live_text : String, anchor_text : String) -> Bool { @session_core.should_delete_legacy_fallback_anchor(excised_by_identity, has_created_range, has_pre_existing_on_start, start_item_differs_from_anchor, has_live_text, live_text, anchor_text) }
#export_name("blockStreamKeyframeDue")
pub fn session_core__block_stream_keyframe_due(since_keyframe_ms : Int32, revs_since_keyframe : Int32) -> Bool { @session_core.block_stream_keyframe_due(since_keyframe_ms, revs_since_keyframe) }
#export_name("isPermanentFlushError")
pub fn session_core__is_permanent_flush_error(is_fail_closed_conflict : Bool, has_retryable : Bool, retryable : Bool, has_status : Bool, status : Int32) -> Bool { @session_core.is_permanent_flush_error(is_fail_closed_conflict, has_retryable, retryable, has_status, status) }
#export_name("combineAgentStreamBody")
pub fn session_core__combine_agent_stream_body(mode : String, base_body : String, streamed_text : String) -> String { @session_core.combine_agent_stream_body(mode, base_body, streamed_text) }
#export_name("isAgentStreamExpired")
pub fn session_core__is_agent_stream_expired(now_ms : Double, last_activity_at : Double) -> Bool { @session_core.is_agent_stream_expired(now_ms, last_activity_at) }
#export_name("evaluateAgentStreamGuardJson")
pub fn session_core__evaluate_agent_stream_guard_json(input_json : String) -> String { @session_core.evaluate_agent_stream_guard_json(input_json) }
#export_name("planAgentStreamOpenJson")
pub fn session_core__plan_agent_stream_open_json(input_json : String) -> String { @session_core.plan_agent_stream_open_json(input_json) }
#export_name("planAgentStreamDeltaJson")
pub fn session_core__plan_agent_stream_delta_json(input_json : String) -> String { @session_core.plan_agent_stream_delta_json(input_json) }
#export_name("buildStreamingStateFrameJson")
pub fn session_core__build_streaming_state_frame_json(input_json : String) -> String { @session_core.build_streaming_state_frame_json(input_json) }
#export_name("planAgentStreamClosePreJson")
pub fn session_core__plan_agent_stream_close_pre_json(input_json : String) -> String { @session_core.plan_agent_stream_close_pre_json(input_json) }
#export_name("planAgentStreamRollbackJson")
pub fn session_core__plan_agent_stream_rollback_json(input_json : String) -> String { @session_core.plan_agent_stream_rollback_json(input_json) }
#export_name("planFlushPolicyJson")
pub fn session_core__plan_flush_policy_json(input_json : String) -> String { @session_core.plan_flush_policy_json(input_json) }
#export_name("planFlushCommitErrorJson")
pub fn session_core__plan_flush_commit_error_json(input_json : String) -> String { @session_core.plan_flush_commit_error_json(input_json) }
#export_name("shouldHibernateAfterSettle")
pub fn session_core__should_hibernate_after_settle(clients_count : Int32, has_active_agent_stream : Bool, last_flush_outcome : String, dirty : Bool, unnotified_commit : Bool, after_flush : Bool) -> Bool { @session_core.should_hibernate_after_settle(clients_count, has_active_agent_stream, last_flush_outcome, dirty, unnotified_commit, after_flush) }
#export_name("buildChannelBlockNoticeJson")
pub fn session_core__build_channel_block_notice_json(input_json : String) -> String { @session_core.build_channel_block_notice_json(input_json) }
#export_name("planExternalMetadataJson")
pub fn session_core__plan_external_metadata_json(input_json : String) -> String { @session_core.plan_external_metadata_json(input_json) }
#export_name("mergeSavedWithRecordedXmlNodeJson")
pub fn session_core__merge_saved_with_recorded_xml_node_json(input_json : String) -> String { @session_core.merge_saved_with_recorded_xml_node_json(input_json) }
#export_name("updateSeenCoWritersJson")
pub fn session_core__update_seen_co_writers_json(input_json : String) -> String { @session_core.update_seen_co_writers_json(input_json) }
#export_name("isCoWriterUnchangedReconnect")
pub fn session_core__is_cowriter_unchanged_reconnect(has_seen : Bool, seen_at_ms : Double, seen_body_hash : String, now_ms : Double, current_markdown : String) -> Bool { @session_core.is_cowriter_unchanged_reconnect(has_seen, seen_at_ms, seen_body_hash, now_ms, current_markdown) }
#export_name("nextAgentAwarenessClock")
pub fn session_core__next_agent_awareness_clock(prev_clock : Double, now_ms : Double) -> Double { @session_core.next_agent_awareness_clock(prev_clock, now_ms) }
#export_name("planRenewAgentsJson")
pub fn session_core__plan_renew_agents_json(input_json : String) -> String { @session_core.plan_renew_agents_json(input_json) }
#export_name("planDropOutdatedAwarenessJson")
pub fn session_core__plan_drop_outdated_awareness_json(input_json : String) -> String { @session_core.plan_drop_outdated_awareness_json(input_json) }
#export_name("mergeAgentAwarenessStateJson")
pub fn session_core__merge_agent_awareness_state_json(input_json : String) -> String { @session_core.merge_agent_awareness_state_json(input_json) }
#export_name("planCoWriterDisconnectAwarenessJson")
pub fn session_core__plan_cowriter_disconnect_awareness_json(input_json : String) -> String { @session_core.plan_cowriter_disconnect_awareness_json(input_json) }
#export_name("buildAgentAwarenessPayloadJson")
pub fn session_core__build_agent_awareness_payload_json(input_json : String) -> String { @session_core.build_agent_awareness_payload_json(input_json) }
#export_name("computePagePresentJson")
pub fn session_core__compute_page_present_json(input_json : String) -> String { @session_core.compute_page_present_json(input_json) }
#export_name("planPageOutputPrecheckJson")
pub fn session_core__plan_page_output_precheck_json(input_json : String) -> String { @session_core.plan_page_output_precheck_json(input_json) }
#export_name("isNativeOutputConnectionJson")
pub fn session_core__is_native_output_connection_json(input_json : String) -> Bool { @session_core.is_native_output_connection_json(input_json) }
#export_name("planCoWriterSendJson")
pub fn session_core__plan_cowriter_send_json(input_json : String) -> String { @session_core.plan_cowriter_send_json(input_json) }
#export_name("shouldDispatchCoWriterSocketReply")
pub fn session_core__should_dispatch_cowriter_socket_reply(acknowledged : Bool, reply_type : String) -> Bool { @session_core.should_dispatch_cowriter_socket_reply(acknowledged, reply_type) }
#export_name("filterPagePeopleJson")
pub fn session_core__filter_page_people_json(input_json : String) -> String { @session_core.filter_page_people_json(input_json) }
#export_name("planPageOutputApplyPreJson")
pub fn session_core__plan_page_output_apply_pre_json(input_json : String) -> String { @session_core.plan_page_output_apply_pre_json(input_json) }
#export_name("principalSubjectToWriteBudget")
pub fn session_core__principal_subject_to_write_budget(kind : String, label : String) -> Bool { @session_core.principal_subject_to_write_budget(kind, label) }
#export_name("formatProgramGuardMessageJson")
pub fn session_core__format_program_guard_message_json(violations_json : String) -> String { @session_core.format_program_guard_message_json(violations_json) }
#export_name("formatBloatGrowthErrorMessageJson")
pub fn session_core__format_bloat_growth_error_message_json(detail_json : String) -> String { @session_core.format_bloat_growth_error_message_json(detail_json) }
#export_name("buildBloatHygieneWarningsJson")
pub fn session_core__build_bloat_hygiene_warnings_json(input_json : String) -> String { @session_core.build_bloat_hygiene_warnings_json(input_json) }
#export_name("planPageCommitAttributionJson")
pub fn session_core__plan_page_commit_attribution_json(input_json : String) -> String { @session_core.plan_page_commit_attribution_json(input_json) }
#export_name("planPageReloadJson")
pub fn session_core__plan_page_reload_json(input_json : String) -> String { @session_core.plan_page_reload_json(input_json) }
#export_name("buildPageScheduleProblemsJson")
pub fn session_core__build_page_schedule_problems_json(schedules_json : String) -> String { @session_core.build_page_schedule_problems_json(schedules_json) }
#export_name("buildPageNoticeJson")
pub fn session_core__build_page_notice_json(input_json : String) -> String { @session_core.build_page_notice_json(input_json) }
#export_name("planPageSubmitEditBloatJson")
pub fn session_core__plan_page_submit_edit_bloat_json(input_json : String) -> String { @session_core.plan_page_submit_edit_bloat_json(input_json) }
#export_name("pagePrincipalKey")
pub fn session_core__page_principal_key(kind : String, id : String) -> String { @session_core.page_principal_key(kind, id) }
#export_name("pageCoWriterRunKey")
pub fn session_core__page_co_writer_run_key(kind : String, id : String, has_run_proof : Bool, run_id : String, execution_key : String, has_conversation_id : Bool, conversation_id : String) -> String { @session_core.page_co_writer_run_key(kind, id, has_run_proof, run_id, execution_key, has_conversation_id, conversation_id) }
#export_name("pageMarkdownFingerprint")
pub fn session_core__page_markdown_fingerprint(text : String) -> String { @session_core.page_markdown_fingerprint(text) }
#export_name("pageAgentClientId")
pub fn session_core__page_agent_client_id(key : String) -> Int32 { @session_core.page_agent_client_id(key) }
#export_name("classifyPageUpdateLineage")
pub fn session_core__classify_page_update_lineage(input_json : String) -> String { @session_core.classify_page_update_lineage(input_json) }
#export_name("planPageSyncReceiveJson")
pub fn session_core__plan_page_sync_receive_json(input_json : String) -> String { @session_core.plan_page_sync_receive_json(input_json) }
#export_name("planPagePersistChunkingJson")
pub fn session_core__plan_page_persist_chunking_json(input_json : String) -> String { @session_core.plan_page_persist_chunking_json(input_json) }
#export_name("filterPersistedPageAgentsJson")
pub fn session_core__filter_persisted_page_agents_json(input_json : String) -> String { @session_core.filter_persisted_page_agents_json(input_json) }
#export_name("planPageRestoreMigration")
pub fn session_core__plan_page_restore_migration(has_legacy_markdown : Bool, has_typing : Bool, has_writing : Bool, editors_count : Int32, live_equals_base : Bool) -> String { @session_core.plan_page_restore_migration(has_legacy_markdown, has_typing, has_writing, editors_count, live_equals_base) }
#export_name("planPagePgHeadReconcile")
pub fn session_core__plan_page_pg_head_reconcile(has_pg_meta : Bool, principal_id : String, pg_revision : Int32, base_revision : Int32, pg_agent_suggest_only : Bool, base_agent_suggest_only : Bool) -> String { @session_core.plan_page_pg_head_reconcile(has_pg_meta, principal_id, pg_revision, base_revision, pg_agent_suggest_only, base_agent_suggest_only) }
#export_name("planPageShardRestoreJson")
pub fn session_core__plan_page_shard_restore_json(input_json : String) -> String { @session_core.plan_page_shard_restore_json(input_json) }
