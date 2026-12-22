#export_name("deriveWindowTokenJson")
pub fn runtime_transport_tail__derive_window_token_json(has_token : Bool, content_revision : Int32, first_chunk_id : String, last_chunk_id : String, total_chars : Int32) -> String { @runtime_transport_tail.derive_window_token_json(has_token, content_revision, first_chunk_id, last_chunk_id, total_chars) }
#export_name("planTailAppendValidationJson")
pub fn runtime_transport_tail__plan_tail_append_validation_json(edits_json : String, total_chars : Int32) -> String { @runtime_transport_tail.plan_tail_append_validation_json(edits_json, total_chars) }
#export_name("planTailAppendFinalJson")
pub fn runtime_transport_tail__plan_tail_append_final_json(appended_body : String, window_total_chars : Int32, window_has_chunks : Bool, has_prefix : Bool, prefix_json : String) -> String { @runtime_transport_tail.plan_tail_append_final_json(appended_body, window_total_chars, window_has_chunks, has_prefix, prefix_json) }
#export_name("planChannelDocPatchPrelimJson")
pub fn runtime_transport_tail__plan_channel_doc_patch_prelim_json(has_expected_rev : Bool, expected_rev : Int32, has_actual_rev : Bool, actual_rev : Int32, mode : String, total_chars : Int32, append_text : String) -> String { @runtime_transport_tail.plan_channel_doc_patch_prelim_json(has_expected_rev, expected_rev, has_actual_rev, actual_rev, mode, total_chars, append_text) }
#export_name("formatLocateTextErrorMbt")
pub fn runtime_transport_tail__format_locate_text_error(code : String) -> String { @runtime_transport_tail.format_locate_text_error(code) }
#export_name("buildDocumentCommentViewJson")
pub fn runtime_transport_tail__build_document_comment_view_json(id : String, chunk_start : Int32, start_span_start : Int32, start_span_end : Int32, payload_json : String, has_end_chunk : Bool, end_chunk_id : String, end_chunk_start : Int32, end_clamped_end : Int32, start_block_id : String) -> String { @runtime_transport_tail.build_document_comment_view_json(id, chunk_start, start_span_start, start_span_end, payload_json, has_end_chunk, end_chunk_id, end_chunk_start, end_clamped_end, start_block_id) }
#export_name("extractRawCommentAnnotationsJson")
pub fn runtime_transport_tail__extract_raw_comment_annotations_json(chunks_json : String) -> String { @runtime_transport_tail.extract_raw_comment_annotations_json(chunks_json) }
#export_name("transformZeroSpanCommentEditMbt")
pub fn runtime_transport_tail__transform_zero_span_comment_edit(pos : Int32, undo : Bool, is_detached : Bool, edit_from : Int32, del_len : Int32, ins_len : Int32, expected_matches_quote : Bool) -> @runtime_transport_tail.ZeroSpanEditTransform { @runtime_transport_tail.transform_zero_span_comment_edit(pos, undo, is_detached, edit_from, del_len, ins_len, expected_matches_quote) }
#export_name("isEnclosingRewriteEditMbt")
pub fn runtime_transport_tail__is_enclosing_rewrite_edit(start : Int32, end : Int32, edit_from : Int32, del_len : Int32, ins_len : Int32) -> Bool { @runtime_transport_tail.is_enclosing_rewrite_edit(start, end, edit_from, del_len, ins_len) }
#export_name("planWindowTokenAlignVerdictJson")
pub fn runtime_transport_tail__plan_window_token_align_verdict_json(verdict : String, is_empty_token : Bool, valid_subslice : Bool, offset_shift : Int32, first_chunk_index : Int32, last_chunk_index : Int32) -> String { @runtime_transport_tail.plan_window_token_align_verdict_json(verdict, is_empty_token, valid_subslice, offset_shift, first_chunk_index, last_chunk_index) }
#export_name("planWholeBlockConflictMbt")
pub fn runtime_transport_tail__plan_whole_block_conflict(has_block : Bool, block_body : String, quote : String, has_quote : Bool, anchor_doc_start : Int32, block_start : Int32, anchor_doc_end : Int32, block_end : Int32, focus_block_id : String, block_chunk_id : String) -> Bool { @runtime_transport_tail.plan_whole_block_conflict(has_block, block_body, quote, has_quote, anchor_doc_start, block_start, anchor_doc_end, block_end, focus_block_id, block_chunk_id) }
#export_name("buildCommentMoveResultJson")
pub fn runtime_transport_tail__build_comment_move_result_json(id : String, has_version : Bool, version : Int32, chunk_id : String, payload_json : String, point_start_chunk_id : String, point_start_char_offset : Int32, point_char_end : Int32, point_end_chunk_id : String, point_end_char_offset : Int32, start_eq_end : Bool, same_block : Bool, next_quote : String, has_passage : Bool, passage_json : String) -> String { @runtime_transport_tail.build_comment_move_result_json(id, has_version, version, chunk_id, payload_json, point_start_chunk_id, point_start_char_offset, point_char_end, point_end_chunk_id, point_end_char_offset, start_eq_end, same_block, next_quote, has_passage, passage_json) }
#export_name("buildResolvedAnchorJson")
pub fn runtime_transport_tail__build_resolved_anchor_json(start_chunk_id : String, start_char_offset : Int32, end_chunk_id : String, end_char_offset : Int32, doc_start : Int32, doc_end : Int32, backwards : Bool, single_chunk : Bool, text : String, window_token_json : String, char_end : Int32) -> String { @runtime_transport_tail.build_resolved_anchor_json(start_chunk_id, start_char_offset, end_chunk_id, end_char_offset, doc_start, doc_end, backwards, single_chunk, text, window_token_json, char_end) }
#export_name("planSessionConnectActionMbt")
pub fn runtime_transport_tail__plan_session_connect_action(has_head : Bool, head_ids : FixedArray[String], head_rev : Int32, has_prefetched : Bool, prefetched_ids : FixedArray[String], prefetched_rev : Int32) -> String { @runtime_transport_tail.plan_session_connect_action(has_head, head_ids, head_rev, has_prefetched, prefetched_ids, prefetched_rev) }
#export_name("allowsSectionYjsUpdateMbt")
pub fn runtime_transport_tail__allows_section_yjs_update(block_id : String, tail_block_id : String, can_append : Bool, can_edit : Bool, is_block_editable : Bool) -> Bool { @runtime_transport_tail.allows_section_yjs_update(block_id, tail_block_id, can_append, can_edit, is_block_editable) }
#export_name("computeFlushGateInputsMbt")
pub fn runtime_transport_tail__compute_flush_gate_inputs(mode : String, has_block_id : Bool, client_can_edit : Bool, target_block_editable : Bool, raw_tail : String, tail_body : String, tail_same_as_current : Bool, has_expected_rev : Bool, expected_rev : Int32, current_rev : Int32, tail_since_rev : Int32, has_op_id : Bool, draft_matches_covered : Bool, edit_base_matches_expected : Bool, covered_block_matches : Bool, has_launch : Bool, has_wait : Bool, has_invocation_selections : Bool) -> @runtime_transport_tail.FlushPlanGateInputs { @runtime_transport_tail.compute_flush_gate_inputs(mode, has_block_id, client_can_edit, target_block_editable, raw_tail, tail_body, tail_same_as_current, has_expected_rev, expected_rev, current_rev, tail_since_rev, has_op_id, draft_matches_covered, edit_base_matches_expected, covered_block_matches, has_launch, has_wait, has_invocation_selections) }
#export_name("planFlushVerdictMbt")
pub fn runtime_transport_tail__plan_flush_verdict(plan_str : String, stale : Bool, client_can_append : Bool, client_can_edit : Bool, all_edits_editable : Bool) -> @runtime_transport_tail.FlushVerdictPlan { @runtime_transport_tail.plan_flush_verdict(plan_str, stale, client_can_append, client_can_edit, all_edits_editable) }
#export_name("canReanchorStaleAppendMbt")
pub fn runtime_transport_tail__can_reanchor_stale_append(mode : String, has_op_id : Bool, stale_window : Bool, expected_rev : Int32, fresh_rev : Int32, head_ids : FixedArray[String], fresh_ids : FixedArray[String]) -> Bool { @runtime_transport_tail.can_reanchor_stale_append(mode, has_op_id, stale_window, expected_rev, fresh_rev, head_ids, fresh_ids) }
#export_name("planExternalSyncSectionsJson")
pub fn runtime_transport_tail__plan_external_sync_sections_json(head_rev : Int32, incoming_rev : Int32, current_hash : String, incoming_hash : String, prev_json : String, incoming_json : String) -> String { @runtime_transport_tail.plan_external_sync_sections_json(head_rev, incoming_rev, current_hash, incoming_hash, prev_json, incoming_json) }
#export_name("buildFailureNoticeJson")
pub fn runtime_transport_tail__build_failure_notice_json(has_op_id : Bool, op_id : String, outcome : String, code : String, message : String) -> String { @runtime_transport_tail.build_failure_notice_json(has_op_id, op_id, outcome, code, message) }
#export_name("buildSessionNoticeJson")
pub fn runtime_transport_tail__build_session_notice_json(channel_id : String, window_scope_hash : String, can_edit : Bool, can_append : Bool, content_revision : Int32, has_older : Bool, window_token_json : String, blocks_json : String, crdt_epoch : String) -> String { @runtime_transport_tail.build_session_notice_json(channel_id, window_scope_hash, can_edit, can_append, content_revision, has_older, window_token_json, blocks_json, crdt_epoch) }
#export_name("buildCoveredCommittedNoticeJson")
pub fn runtime_transport_tail__build_covered_committed_notice_json(channel_id : String, op_id : String, content_revision : Int32, window_token_json : String, blocks_json : String, edited_at : String) -> String { @runtime_transport_tail.build_covered_committed_notice_json(channel_id, op_id, content_revision, window_token_json, blocks_json, edited_at) }
#export_name("buildExternalSyncNoticeJson")
pub fn runtime_transport_tail__build_external_sync_notice_json(channel_id : String, content_revision : Int32, window_token_json : String, blocks_json : String, author_label : String, had_conflict : Bool) -> String { @runtime_transport_tail.build_external_sync_notice_json(channel_id, content_revision, window_token_json, blocks_json, author_label, had_conflict) }
#export_name("resolveFlushLaunchOptionMbt")
pub fn runtime_transport_tail__resolve_flush_launch_option(want_tail_append : Bool, tail_plan_is_commit : Bool, tail_plan_allow_auto_summon : Bool, has_option_launch : Bool, option_launch : Bool) -> Int32 { @runtime_transport_tail.resolve_flush_launch_option(want_tail_append, tail_plan_is_commit, tail_plan_allow_auto_summon, has_option_launch, option_launch) }
#export_name("buildCommittedNoticesJson")
pub fn runtime_transport_tail__build_committed_notices_json(channel_id : String, op_id : String, committed_json : String) -> String { @runtime_transport_tail.build_committed_notices_json(channel_id, op_id, committed_json) }
#export_name("planDeviceAuthRouteMbt")
pub fn runtime_transport_tail__plan_device_auth_route(http_method : String, pathname : String) -> @runtime_transport_tail.DeviceAuthRoutePlan { @runtime_transport_tail.plan_device_auth_route(http_method, pathname) }
#export_name("normalizeDeviceUserCodeMbt")
pub fn runtime_transport_tail__normalize_device_user_code(value : String) -> String { @runtime_transport_tail.normalize_device_user_code(value) }
#export_name("formatUserCodeFromBytesMbt")
pub fn runtime_transport_tail__format_user_code_from_bytes(bytes : FixedArray[Int32]) -> String { @runtime_transport_tail.format_user_code_from_bytes(bytes) }
#export_name("planAttemptAdmitJson")
pub fn runtime_transport_tail__plan_attempt_admit_json(body_json : String, default_window_ms : Double, max_window_ms : Double) -> String { @runtime_transport_tail.plan_attempt_admit_json(body_json, default_window_ms, max_window_ms) }
#export_name("attemptWindowOfStorageKeyMbt")
pub fn runtime_transport_tail__attempt_window_of_storage_key(storage_key : String, default_window_ms : Double, max_window_ms : Double) -> Double { @runtime_transport_tail.attempt_window_of_storage_key(storage_key, default_window_ms, max_window_ms) }
#export_name("planDeviceStartSessionJson")
pub fn runtime_transport_tail__plan_device_start_session_json(body_json : String, client_location : String, device_code : String, user_code : String, created_at_iso : String, expires_at_iso : String) -> String { @runtime_transport_tail.plan_device_start_session_json(body_json, client_location, device_code, user_code, created_at_iso, expires_at_iso) }
#export_name("buildDeviceDescribeJson")
pub fn runtime_transport_tail__build_device_describe_json(session_json : String) -> String { @runtime_transport_tail.build_device_describe_json(session_json) }
#export_name("computeDeclinedExpiryMsMbt")
pub fn runtime_transport_tail__compute_declined_expiry_ms(session_expires_ms : Double, now_ms : Double) -> Double { @runtime_transport_tail.compute_declined_expiry_ms(session_expires_ms, now_ms) }
#export_name("isValidHexIdMbt")
pub fn runtime_transport_tail__is_valid_hex_id(value : String, exact_len : Int32) -> Bool { @runtime_transport_tail.is_valid_hex_id(value, exact_len) }
#export_name("stripSetupIntentDeviceCodeJson")
pub fn runtime_transport_tail__strip_setup_intent_device_code_json(intent_json : String) -> String { @runtime_transport_tail.strip_setup_intent_device_code_json(intent_json) }
#export_name("buildSetupIntentReadJson")
pub fn runtime_transport_tail__build_setup_intent_read_json(intent_json : String, has_active_terminal : Bool, terminal_json : String) -> String { @runtime_transport_tail.build_setup_intent_read_json(intent_json, has_active_terminal, terminal_json) }
#export_name("planSetupIntentCreateJson")
pub fn runtime_transport_tail__plan_setup_intent_create_json(body_json : String, intent_id : String, created_at_iso : String, expires_at_iso : String) -> String { @runtime_transport_tail.plan_setup_intent_create_json(body_json, intent_id, created_at_iso, expires_at_iso) }
#export_name("planAppSignInStartJson")
pub fn runtime_transport_tail__plan_app_sign_in_start_json(body_json : String, flow_id : String, created_at_iso : String, expires_at_iso : String) -> String { @runtime_transport_tail.plan_app_sign_in_start_json(body_json, flow_id, created_at_iso, expires_at_iso) }
#export_name("planPruneDeviceAuthKeysJson")
pub fn runtime_transport_tail__plan_prune_device_auth_keys_json(input_json : String) -> String { @runtime_transport_tail.plan_prune_device_auth_keys_json(input_json) }
#export_name("planDeviceApproveGateResponseJson")
pub fn runtime_transport_tail__plan_device_approve_gate_response_json(stage : String, gate_status : Int32, has_declined : Bool) -> String { @runtime_transport_tail.plan_device_approve_gate_response_json(stage, gate_status, has_declined) }
#export_name("planSetupIntentAttachErrorJson")
pub fn runtime_transport_tail__plan_setup_intent_attach_error_json(attach_status : Int32) -> String { @runtime_transport_tail.plan_setup_intent_attach_error_json(attach_status) }
#export_name("planWaitingRequestErrorJson")
pub fn runtime_transport_tail__plan_waiting_request_error_json(wait_status : Int32) -> String { @runtime_transport_tail.plan_waiting_request_error_json(wait_status) }
#export_name("planAppSignInAuthorizeJson")
pub fn runtime_transport_tail__plan_app_sign_in_authorize_json(challenge_valid : Bool, state_valid : Bool, challenge : String, state : String, user_json : String, session_label_in : String, extension_label : String, app_label : String, callback_uri : String, flow_id : String, code : String, created_at_iso : String, expires_at_iso : String) -> String { @runtime_transport_tail.plan_app_sign_in_authorize_json(challenge_valid, state_valid, challenge, state, user_json, session_label_in, extension_label, app_label, callback_uri, flow_id, code, created_at_iso, expires_at_iso) }
#export_name("planIntentMachineValidationMbt")
pub fn runtime_transport_tail__plan_intent_machine_validation(has_machine_id : Bool, machine_id : String, terminal_approved : Bool) -> String { @runtime_transport_tail.plan_intent_machine_validation(has_machine_id, machine_id, terminal_approved) }
#export_name("planDeviceTokenStepJson")
pub fn runtime_transport_tail__plan_device_token_step_json(has_device_code : Bool, rate_limited : Bool, has_session : Bool, expired : Bool, has_declined : Bool, session_json : String, now_iso : String) -> String { @runtime_transport_tail.plan_device_token_step_json(has_device_code, rate_limited, has_session, expired, has_declined, session_json, now_iso) }
#export_name("buildDeviceTokenApprovedJson")
pub fn runtime_transport_tail__build_device_token_approved_json(issued_session_json : String, hub_url : String, relay_url : String) -> String { @runtime_transport_tail.build_device_token_approved_json(issued_session_json, hub_url, relay_url) }
#export_name("planAppSignInAnswerJson")
pub fn runtime_transport_tail__plan_app_sign_in_answer_json(has_flow : Bool, flow_json : String, flow_expires_ms : Double, now_ms : Double, now_iso : String, code_expires_iso : String, has_user : Bool, user_json : String, generated_code : String) -> String { @runtime_transport_tail.plan_app_sign_in_answer_json(has_flow, flow_json, flow_expires_ms, now_ms, now_iso, code_expires_iso, has_user, user_json, generated_code) }
#export_name("planDeviceStartResponseJson")
pub fn runtime_transport_tail__plan_device_start_response_json(device_code : String, user_code : String, verification_uri : String, verification_uri_complete : String, expires_in : Int32, interval : Int32) -> String { @runtime_transport_tail.plan_device_start_response_json(device_code, user_code, verification_uri, verification_uri_complete, expires_in, interval) }
#export_name("isMobileHumanPlatformMbt")
pub fn runtime_transport_tail__is_mobile_human_platform(platform : String) -> Bool { @runtime_transport_tail.is_mobile_human_platform(platform) }
#export_name("isMobileGlobalAttentionEventMbt")
pub fn runtime_transport_tail__is_mobile_global_attention_event(event_type : String) -> Bool { @runtime_transport_tail.is_mobile_global_attention_event(event_type) }
#export_name("humanCompatibilityComponentMbt")
pub fn runtime_transport_tail__human_compatibility_component(client : String) -> String { @runtime_transport_tail.human_compatibility_component(client) }
#export_name("humanSessionAcceptsFrameMbt")
pub fn runtime_transport_tail__human_session_accepts_frame(caps_mask : Int32, message_type : String) -> Bool { @runtime_transport_tail.human_session_accepts_frame(caps_mask, message_type) }
#export_name("humanLiveFrameDeliverableMbt")
pub fn runtime_transport_tail__human_live_frame_deliverable(has_focus : Bool, focused_channel_id : String, caps_mask : Int32, frame_type : String, frame_channel_id : String) -> Bool { @runtime_transport_tail.human_live_frame_deliverable(has_focus, focused_channel_id, caps_mask, frame_type, frame_channel_id) }
#export_name("parseHumanConnectDeviceJson")
pub fn runtime_transport_tail__parse_human_connect_device_json(device_json : String) -> String { @runtime_transport_tail.parse_human_connect_device_json(device_json) }
#export_name("refusedClientFieldsJson")
pub fn runtime_transport_tail__refused_client_fields_json(device_json : String) -> String { @runtime_transport_tail.refused_client_fields_json(device_json) }
#export_name("validateHumanAuthenticationMbt")
pub fn runtime_transport_tail__validate_human_authentication(token : String, connected_type : String, user_id : String, connected_user_id : String, message_request_id : String, connected_request_id : String) -> Bool { @runtime_transport_tail.validate_human_authentication(token, connected_type, user_id, connected_user_id, message_request_id, connected_request_id) }
#export_name("validateFocusChannelMessageJson")
pub fn runtime_transport_tail__validate_focus_channel_message_json(msg_json : String) -> @runtime_transport_tail.FocusChannelValidation { @runtime_transport_tail.validate_focus_channel_message_json(msg_json) }
#export_name("validateHumanChannelIdMbt")
pub fn runtime_transport_tail__validate_human_channel_id(raw : String) -> String { @runtime_transport_tail.validate_human_channel_id(raw) }
#export_name("planHumanConnectFailureCloseMbt")
pub fn runtime_transport_tail__plan_human_connect_failure_close(failure_code : String, auth_invalid_code : String, auth_required_close_code : Int32, has_session : Bool) -> @runtime_transport_tail.ConnectFailureClosePlan { @runtime_transport_tail.plan_human_connect_failure_close(failure_code, auth_invalid_code, auth_required_close_code, has_session) }
#export_name("planHumanChannelDeliveryFrameJson")
pub fn runtime_transport_tail__plan_human_channel_delivery_frame_json(input_json : String, message_json : String, is_valid_update : Bool, recipient_user_id : String) -> String { @runtime_transport_tail.plan_human_channel_delivery_frame_json(input_json, message_json, is_valid_update, recipient_user_id) }
#export_name("extractRecipientUserIdsMbt")
pub fn runtime_transport_tail__extract_recipient_user_ids(raw_json : String) -> FixedArray[String] { @runtime_transport_tail.extract_recipient_user_ids(raw_json) }
#export_name("planHumanLiveBlockDraftErrorMbt")
pub fn runtime_transport_tail__plan_human_live_block_draft_error(outcome : String) -> String { @runtime_transport_tail.plan_human_live_block_draft_error(outcome) }
#export_name("planDeliverToUserActivitySplitJson")
pub fn runtime_transport_tail__plan_deliver_to_user_activity_split_json(activities_json : String, has_focus : Bool, focused_channel_id : String) -> String { @runtime_transport_tail.plan_deliver_to_user_activity_split_json(activities_json, has_focus, focused_channel_id) }
#export_name("planHumanDeliverRecordsFilterJson")
pub fn runtime_transport_tail__plan_human_deliver_records_filter_json(records_json : String, has_focus : Bool, focused_channel_id : String) -> String { @runtime_transport_tail.plan_human_deliver_records_filter_json(records_json, has_focus, focused_channel_id) }
#export_name("buildHumanRuntimeSessionJson")
pub fn runtime_transport_tail__build_human_runtime_session_json(user_json : String, now_iso : String, device_json : String, platform : String, release_channel : String) -> String { @runtime_transport_tail.build_human_runtime_session_json(user_json, now_iso, device_json, platform, release_channel) }
#export_name("mergeVaryHeaderMbt")
pub fn runtime_transport_tail__merge_vary_header(existing : String, value : String) -> String { @runtime_transport_tail.merge_vary_header(existing, value) }
#export_name("normalizeInviteEmailsJson")
pub fn runtime_transport_tail__normalize_invite_emails_json(raw_json : String) -> String { @runtime_transport_tail.normalize_invite_emails_json(raw_json) }
#export_name("formatCountMbt")
pub fn runtime_transport_tail__format_count(has_value : Bool, value : Double, noun : String) -> String { @runtime_transport_tail.format_count(has_value, value, noun) }
#export_name("buildSpaceInviteEmailJson")
pub fn runtime_transport_tail__build_space_invite_email_json(payload_json : String) -> String { @runtime_transport_tail.build_space_invite_email_json(payload_json) }
#export_name("isLoopbackHostMbt")
pub fn runtime_transport_tail__is_loopback_host(hostname : String) -> Bool { @runtime_transport_tail.is_loopback_host(hostname) }
#export_name("evaluateAgentRunHttpRouteMbt")
pub fn runtime_transport_tail__evaluate_agent_run_http_route(http_method : String, path : String, has_attachment_write_perm : Bool) -> String { @runtime_transport_tail.evaluate_agent_run_http_route(http_method, path, has_attachment_write_perm) }
#export_name("isValidBlobVisibilityScopeMbt")
pub fn runtime_transport_tail__is_valid_blob_visibility_scope(scope : String) -> Bool { @runtime_transport_tail.is_valid_blob_visibility_scope(scope) }
#export_name("isValidRelayChannelIdMbt")
pub fn runtime_transport_tail__is_valid_relay_channel_id(value : String) -> Bool { @runtime_transport_tail.is_valid_relay_channel_id(value) }
#export_name("buildProductCommandIdMbt")
pub fn runtime_transport_tail__build_product_command_id(family : String, stable_id : String, idempotency_key : String, request_id : String, fallback_uuid : String) -> String { @runtime_transport_tail.build_product_command_id(family, stable_id, idempotency_key, request_id, fallback_uuid) }
#export_name("shieldLeadingMentionTokenMbt")
pub fn runtime_transport_tail__shield_leading_mention_token(token : String) -> String { @runtime_transport_tail.shield_leading_mention_token(token) }
#export_name("legacyAppConnectorActionLabelMbt")
pub fn runtime_transport_tail__legacy_app_connector_action_label(app_id : String, action_id : String) -> String { @runtime_transport_tail.legacy_app_connector_action_label(app_id, action_id) }
#export_name("parseLeadingAppMentionTokenMbt")
pub fn runtime_transport_tail__parse_leading_app_mention_token(body : String) -> @runtime_transport_tail.LeadingAppMentionParsed { @runtime_transport_tail.parse_leading_app_mention_token(body) }
#export_name("resolveClientKeyMbt")
pub fn runtime_transport_tail__resolve_client_key(cf_connecting_ip : String, x_forwarded_for : String) -> String { @runtime_transport_tail.resolve_client_key(cf_connecting_ip, x_forwarded_for) }
#export_name("extractRouteReportIdsJson")
pub fn runtime_transport_tail__extract_route_report_ids_json(params_json : String) -> String { @runtime_transport_tail.extract_route_report_ids_json(params_json) }
#export_name("trimHubOriginMbt")
pub fn runtime_transport_tail__trim_hub_origin(configured : String) -> String { @runtime_transport_tail.trim_hub_origin(configured) }
#export_name("planAuthCorsHeadersJson")
pub fn runtime_transport_tail__plan_auth_cors_headers_json(allowed_origin : String, request_headers : String, existing_vary : String) -> String { @runtime_transport_tail.plan_auth_cors_headers_json(allowed_origin, request_headers, existing_vary) }
#export_name("planRelayR2PrivateErrorJson")
pub fn runtime_transport_tail__plan_relay_r2_private_error_json(status : Int32, error_msg : String, reference : String) -> String { @runtime_transport_tail.plan_relay_r2_private_error_json(status, error_msg, reference) }
#export_name("planPrivateUploadScopeCheckMbt")
pub fn runtime_transport_tail__plan_private_upload_scope_check(requested_scope_id : String, expected_space_scope : String) -> String { @runtime_transport_tail.plan_private_upload_scope_check(requested_scope_id, expected_space_scope) }
#export_name("matchKnownAppMentionMbt")
pub fn runtime_transport_tail__match_known_app_mention(app_id : String, action_id : String, mentions_json : String) -> Bool { @runtime_transport_tail.match_known_app_mention(app_id, action_id, mentions_json) }
#export_name("planRequestFailureJson")
pub fn runtime_transport_tail__plan_request_failure_json(kind : String, message : String, reference : String) -> String { @runtime_transport_tail.plan_request_failure_json(kind, message, reference) }
#export_name("buildInferredAppMentionJson")
pub fn runtime_transport_tail__build_inferred_app_mention_json(canonical_token : String, provider_id : String, provider_name : String, provider_status : String, action_id : String, action_label : String, shielded_body : String) -> String { @runtime_transport_tail.build_inferred_app_mention_json(canonical_token, provider_id, provider_name, provider_status, action_id, action_label, shielded_body) }
#export_name("planMachineExecuteRouteMbt")
pub fn runtime_transport_tail__plan_machine_execute_route(message_type : String, capabilities : FixedArray[String], probe_request_id : String, message_request_id : String, has_probe_epoch : Bool, probe_epoch : Int32, session_epoch : Int32) -> @runtime_transport_tail.MachineExecutePlan { @runtime_transport_tail.plan_machine_execute_route(message_type, capabilities, probe_request_id, message_request_id, has_probe_epoch, probe_epoch, session_epoch) }
#export_name("claimLeaseMsMbt")
pub fn runtime_transport_tail__claim_lease_ms(capabilities : FixedArray[String]) -> Int32 { @runtime_transport_tail.claim_lease_ms(capabilities) }
#export_name("computeEffectiveClaimCommandTypesMbt")
pub fn runtime_transport_tail__compute_effective_claim_command_types(command_types : FixedArray[String], capabilities : FixedArray[String]) -> FixedArray[String] { @runtime_transport_tail.compute_effective_claim_command_types(command_types, capabilities) }
#export_name("redactAuditPayloadJson")
pub fn runtime_transport_tail__redact_audit_payload_json(message_json : String) -> String { @runtime_transport_tail.redact_audit_payload_json(message_json) }
#export_name("routeIdentityKeyMbt")
pub fn runtime_transport_tail__route_identity_key(owner_user_id : String, machine_id : String, host_id : String) -> String { @runtime_transport_tail.route_identity_key(owner_user_id, machine_id, host_id) }
#export_name("machineLeaseKeyMbt")
pub fn runtime_transport_tail__machine_lease_key(owner_user_id : String, machine_id : String, host_id : String, request_id : String) -> String { @runtime_transport_tail.machine_lease_key(owner_user_id, machine_id, host_id, request_id) }
#export_name("extractProbeChangedHarnessesJson")
pub fn runtime_transport_tail__extract_probe_changed_harnesses_json(result_json : String, now_iso : String) -> String { @runtime_transport_tail.extract_probe_changed_harnesses_json(result_json, now_iso) }
#export_name("parseActivationReceiptJson")
pub fn runtime_transport_tail__parse_activation_receipt_json(value_json : String, request_id : String) -> String { @runtime_transport_tail.parse_activation_receipt_json(value_json, request_id) }
#export_name("parseSerializedDaemonJson")
pub fn runtime_transport_tail__parse_serialized_daemon_json(value_json : String) -> String { @runtime_transport_tail.parse_serialized_daemon_json(value_json) }
#export_name("validateTerminalInstanceIdsJson")
pub fn runtime_transport_tail__validate_terminal_instance_ids_json(result_json : String) -> String { @runtime_transport_tail.validate_terminal_instance_ids_json(result_json) }
#export_name("planSnapshotChannelsJson")
pub fn runtime_transport_tail__plan_snapshot_channels_json(result_json : String, active_channels : FixedArray[String], snapshot_complete : Bool, has_causal : Bool, causal_epoch : Int32, causal_seq : Int32, request_id : String, fallback_uuid : String) -> String { @runtime_transport_tail.plan_snapshot_channels_json(result_json, active_channels, snapshot_complete, has_causal, causal_epoch, causal_seq, request_id, fallback_uuid) }
#export_name("planPostExecuteAckJson")
pub fn runtime_transport_tail__plan_post_execute_ack_json(message_type : String, action : String, request_id : String, run_id : String, channel_id : String, snapshot_complete : Bool, request_notice_message_id : String) -> String { @runtime_transport_tail.plan_post_execute_ack_json(message_type, action, request_id, run_id, channel_id, snapshot_complete, request_notice_message_id) }
#export_name("buildMachineConnectCommandJson")
pub fn runtime_transport_tail__build_machine_connect_command_json(command_id : String, action : String, principal_json : String, command_principal_json : String, message_json : String) -> String { @runtime_transport_tail.build_machine_connect_command_json(command_id, action, principal_json, command_principal_json, message_json) }
#export_name("buildMachineSessionCommandJson")
pub fn runtime_transport_tail__build_machine_session_command_json(command_id : String, action : String, session_json : String, command_principal_json : String, has_message : Bool, message_json : String, has_relay_lease : Bool, relay_lease_json : String) -> String { @runtime_transport_tail.build_machine_session_command_json(command_id, action, session_json, command_principal_json, has_message, message_json, has_relay_lease, relay_lease_json) }
#export_name("planPositiveIntOrFallbackMbt")
pub fn runtime_transport_tail__plan_positive_int_or_fallback(has_value : Bool, value : Double, fallback : Int32) -> Int32 { @runtime_transport_tail.plan_positive_int_or_fallback(has_value, value, fallback) }
#export_name("buildSpawnLaunchUpdateJson")
pub fn runtime_transport_tail__build_spawn_launch_update_json(launch_id : String, channel_id : String, owner_user_id : String, ok : Bool, spawned_at : String, now_iso : String, error_message : String, retryable : Bool) -> String { @runtime_transport_tail.build_spawn_launch_update_json(launch_id, channel_id, owner_user_id, ok, spawned_at, now_iso, error_message, retryable) }
#export_name("planRunLifecyclePostActionMbt")
pub fn runtime_transport_tail__plan_run_lifecycle_post_action(terminal_recorded : Bool, has_channel_id : Bool, has_run_id : Bool, is_replica_type : Bool, message_type : String, stop_purpose : String) -> String { @runtime_transport_tail.plan_run_lifecycle_post_action(terminal_recorded, has_channel_id, has_run_id, is_replica_type, message_type, stop_purpose) }
#export_name("isSupportedRuntimeSignalTypeMbt")
pub fn runtime_transport_tail__is_supported_runtime_signal_type(signal_type : String) -> Bool { @runtime_transport_tail.is_supported_runtime_signal_type(signal_type) }
#export_name("hasCurrentQuotaReadingMbt")
pub fn runtime_transport_tail__has_current_quota_reading(quota_state : String) -> Bool { @runtime_transport_tail.has_current_quota_reading(quota_state) }
#export_name("planAudienceQuotaDecisionMbt")
pub fn runtime_transport_tail__plan_audience_quota_decision(has_registration : Bool, has_held : Bool, reported_at_ms : Double, quota_checked_through_ms : Double, held_read_at_ms : Double, now_ms : Double, ttl_ms : Double) -> String { @runtime_transport_tail.plan_audience_quota_decision(has_registration, has_held, reported_at_ms, quota_checked_through_ms, held_read_at_ms, now_ms, ttl_ms) }
#export_name("resolvePresenceShownStatusMbt")
pub fn runtime_transport_tail__resolve_presence_shown_status(reason : String, reported_status : String, has_machine_check : Bool, machine_is_reachable : Bool) -> @runtime_transport_tail.PresenceShownStatus { @runtime_transport_tail.resolve_presence_shown_status(reason, reported_status, has_machine_check, machine_is_reachable) }
#export_name("dedupeCappedOwnersMbt")
pub fn runtime_transport_tail__dedupe_capped_owners(owners : FixedArray[String], max_count : Int32) -> FixedArray[String] { @runtime_transport_tail.dedupe_capped_owners(owners, max_count) }
#export_name("normalizeControlResultJson")
pub fn runtime_transport_tail__normalize_control_result_json(result_json : String) -> String { @runtime_transport_tail.normalize_control_result_json(result_json) }
#export_name("buildAgentLifecycleOfflineFrameJson")
pub fn runtime_transport_tail__build_agent_lifecycle_offline_frame_json(agent_id : String, agent_name : String, channel_id : String, instance_id : String, channel_instance_id : String, now_iso : String) -> String { @runtime_transport_tail.build_agent_lifecycle_offline_frame_json(agent_id, agent_name, channel_id, instance_id, channel_instance_id, now_iso) }
#export_name("buildAgentDisconnectedObservableJson")
pub fn runtime_transport_tail__build_agent_disconnected_observable_json(event_id : String, owner_user_id : String, agent_id : String, agent_name : String, channel_id : String, instance_id : String, now_iso : String) -> String { @runtime_transport_tail.build_agent_disconnected_observable_json(event_id, owner_user_id, agent_id, agent_name, channel_id, instance_id, now_iso) }
#export_name("buildLiveAgentSignalMessageJson")
pub fn runtime_transport_tail__build_live_agent_signal_message_json(session_json : String, message_json : String, now_iso : String, fallback_event_id : String, has_valid_timestamp : Bool) -> String { @runtime_transport_tail.build_live_agent_signal_message_json(session_json, message_json, now_iso, fallback_event_id, has_valid_timestamp) }
#export_name("normalizePresentableSenderJson")
pub fn runtime_transport_tail__normalize_presentable_sender_json(entry_json : String) -> String { @runtime_transport_tail.normalize_presentable_sender_json(entry_json) }
#export_name("normalizeAgentChannelHistoryJson")
pub fn runtime_transport_tail__normalize_agent_channel_history_json(payload_json : String) -> String { @runtime_transport_tail.normalize_agent_channel_history_json(payload_json) }
#export_name("planFastPresenceRecipientsJson")
pub fn runtime_transport_tail__plan_fast_presence_recipients_json(owner_user_id : String, viewers : FixedArray[String]) -> String { @runtime_transport_tail.plan_fast_presence_recipients_json(owner_user_id, viewers) }
#export_name("planFullPresenceRecipientsJson")
pub fn runtime_transport_tail__plan_full_presence_recipients_json(visible_user_ids : FixedArray[String], owner_user_id : String, reason : String, has_enhanced_presence : Bool, has_lifecycle : Bool) -> String { @runtime_transport_tail.plan_full_presence_recipients_json(visible_user_ids, owner_user_id, reason, has_enhanced_presence, has_lifecycle) }
#export_name("normalizeEditedSinceEntriesJson")
pub fn runtime_transport_tail__normalize_edited_since_entries_json(entries_json : String) -> String { @runtime_transport_tail.normalize_edited_since_entries_json(entries_json) }
#export_name("planDisconnectPresenceJson")
pub fn runtime_transport_tail__plan_disconnect_presence_json(event_id : String, owner_user_id : String, agent_id : String, agent_name : String, channel_id : String, instance_id : String, channel_instance_id : String, now_iso : String) -> String { @runtime_transport_tail.plan_disconnect_presence_json(event_id, owner_user_id, agent_id, agent_name, channel_id, instance_id, channel_instance_id, now_iso) }
#export_name("isRelayRuntimeProductConnectPathMbt")
pub fn runtime_transport_tail__is_relay_runtime_product_connect_path(path : String) -> Bool { @runtime_transport_tail.is_relay_runtime_product_connect_path(path) }
#export_name("isProductHibernationAttachmentDomainMbt")
pub fn runtime_transport_tail__is_product_hibernation_attachment_domain(domain : String) -> Bool { @runtime_transport_tail.is_product_hibernation_attachment_domain(domain) }
#export_name("planProductFetchRouteMbt")
pub fn runtime_transport_tail__plan_product_fetch_route(http_method : String, path : String, upgrade_header : String) -> @runtime_transport_tail.ProductFetchRoutePlan { @runtime_transport_tail.plan_product_fetch_route(http_method, path, upgrade_header) }
#export_name("formatAgentActorNameMbt")
pub fn runtime_transport_tail__format_agent_actor_name(agent_name : String, channel_instance_id : String) -> String { @runtime_transport_tail.format_agent_actor_name(agent_name, channel_instance_id) }
#export_name("planAgentPresenceLiveOutputActionMbt")
pub fn runtime_transport_tail__plan_agent_presence_live_output_action(reason : String, status : String, previous_status : String, has_waiting : Bool, has_current_verb : Bool, current_verb : String, has_active_message_id : Bool) -> String { @runtime_transport_tail.plan_agent_presence_live_output_action(reason, status, previous_status, has_waiting, has_current_verb, current_verb, has_active_message_id) }
#export_name("buildClientNetworkSampleEventJson")
pub fn runtime_transport_tail__build_client_network_sample_event_json(owner_user_id : String, agent_id : String, agent_name : String, instance_id : String, message_json : String, event_id : String, now_iso : String) -> String { @runtime_transport_tail.build_client_network_sample_event_json(owner_user_id, agent_id, agent_name, instance_id, message_json, event_id, now_iso) }
#export_name("planHumanCommitDraftClearJson")
pub fn runtime_transport_tail__plan_human_commit_draft_clear_json(input_json : String) -> String { @runtime_transport_tail.plan_human_commit_draft_clear_json(input_json) }
#export_name("planWatchGrantFlagsMbt")
pub fn runtime_transport_tail__plan_watch_grant_flags(has_cells : Bool, all_owners_local : Bool, has_direct_send : Bool, skip_local_replay : Bool) -> FixedArray[Bool] { @runtime_transport_tail.plan_watch_grant_flags(has_cells, all_owners_local, has_direct_send, skip_local_replay) }
#export_name("extractOfflineInstanceRecordIdsMbt")
pub fn runtime_transport_tail__extract_offline_instance_record_ids(records_json : String) -> FixedArray[String] { @runtime_transport_tail.extract_offline_instance_record_ids(records_json) }
#export_name("planChannelAgentPresenceDeliveryJson")
pub fn runtime_transport_tail__plan_channel_agent_presence_delivery_json(has_card : Bool, has_channel : Bool, has_lifecycle : Bool, has_observable : Bool, recipients_json : String) -> String { @runtime_transport_tail.plan_channel_agent_presence_delivery_json(has_card, has_channel, has_lifecycle, has_observable, recipients_json) }
#export_name("planRecordAgentAttentionJson")
pub fn runtime_transport_tail__plan_record_agent_attention_json(delivery_json : String, live_agent_name : String, live_channel_instance_id : String, live_channel_id : String) -> String { @runtime_transport_tail.plan_record_agent_attention_json(delivery_json, live_agent_name, live_channel_instance_id, live_channel_id) }
#export_name("selectFirstUndeletedChannelIdMbt")
pub fn runtime_transport_tail__select_first_undeleted_channel_id(candidates : FixedArray[String], deleted : FixedArray[String]) -> String { @runtime_transport_tail.select_first_undeleted_channel_id(candidates, deleted) }
#export_name("buildSpaceDreamInputJson")
pub fn runtime_transport_tail__build_space_dream_input_json(pages_json : String, entropy_json : String, now_iso : String) -> String { @runtime_transport_tail.build_space_dream_input_json(pages_json, entropy_json, now_iso) }
#export_name("planReadSpaceDreamJson")
pub fn runtime_transport_tail__plan_read_space_dream_json(input_json : String) -> String { @runtime_transport_tail.plan_read_space_dream_json(input_json) }
#export_name("computeDreamScheduleInputsMbt")
pub fn runtime_transport_tail__compute_dream_schedule_inputs(has_last_completed : Bool, last_completed_started_ms : Double, last_completed_tree_hash : String, current_hash : String, latest_state : String, latest_started_ms : Double, latest_updated_ms : Double, active_agent_count : Int32, now_ms : Double, min_interval_ms : Double, stale_running_ms : Double, retry_backoff_ms : Double) -> @runtime_transport_tail.DreamScheduleInputs { @runtime_transport_tail.compute_dream_schedule_inputs(has_last_completed, last_completed_started_ms, last_completed_tree_hash, current_hash, latest_state, latest_started_ms, latest_updated_ms, active_agent_count, now_ms, min_interval_ms, stale_running_ms, retry_backoff_ms) }
#export_name("buildRunningDreamReadJson")
pub fn runtime_transport_tail__build_running_dream_read_json(input_json : String) -> String { @runtime_transport_tail.build_running_dream_read_json(input_json) }
#export_name("parseDreamAppendHeaderJson")
pub fn runtime_transport_tail__parse_dream_append_header_json(body_json : String, now_iso : String) -> @runtime_transport_tail.DreamAppendHeaderParsed { @runtime_transport_tail.parse_dream_append_header_json(body_json, now_iso) }
#export_name("buildDreamReuseEntryJson")
pub fn runtime_transport_tail__build_dream_reuse_entry_json(instance_id : String, agent_name : String, harness : String, channel_instance_id : String, mode : String) -> String { @runtime_transport_tail.build_dream_reuse_entry_json(instance_id, agent_name, harness, channel_instance_id, mode) }
#export_name("mapDreamProposalGuardErrorMbt")
pub fn runtime_transport_tail__map_dream_proposal_guard_error(guard_verdict : String) -> @runtime_transport_tail.DreamGuardError { @runtime_transport_tail.map_dream_proposal_guard_error(guard_verdict) }
#export_name("planApplyDreamProposalPrecheckJson")
pub fn runtime_transport_tail__plan_apply_dream_proposal_precheck_json(input_json : String) -> String { @runtime_transport_tail.plan_apply_dream_proposal_precheck_json(input_json) }
#export_name("buildDreamProposalResolutionJson")
pub fn runtime_transport_tail__build_dream_proposal_resolution_json(status : String, at : String, by_user_id : String, conversation_id : String, note : String) -> String { @runtime_transport_tail.build_dream_proposal_resolution_json(status, at, by_user_id, conversation_id, note) }
#export_name("normalizeDreamRulesPageIdMbt")
pub fn runtime_transport_tail__normalize_dream_rules_page_id(raw : String) -> String { @runtime_transport_tail.normalize_dream_rules_page_id(raw) }
#export_name("buildDreamFlowLinkJson")
pub fn runtime_transport_tail__build_dream_flow_link_json(channel_id : String, channel_exists : Bool, active_agent_count : Int32, baseline_prompt : String, rules_page_id : String, rules_page_title : String, can_manage_rules : Bool) -> String { @runtime_transport_tail.build_dream_flow_link_json(channel_id, channel_exists, active_agent_count, baseline_prompt, rules_page_id, rules_page_title, can_manage_rules) }
#export_name("validateDreamRulesPageOpenMbt")
pub fn runtime_transport_tail__validate_dream_rules_page_open(access_mode : String, effectively_restricted : Bool) -> Bool { @runtime_transport_tail.validate_dream_rules_page_open(access_mode, effectively_restricted) }
#export_name("findDreamProposalJson")
pub fn runtime_transport_tail__find_dream_proposal_json(dream_json : String, proposal_id : String) -> String { @runtime_transport_tail.find_dream_proposal_json(dream_json, proposal_id) }
#export_name("planDreamApplyMutationJson")
pub fn runtime_transport_tail__plan_dream_apply_mutation_json(kind : String, suggested_title : String, has_suggested_parent : Bool, suggested_parent : String) -> String { @runtime_transport_tail.plan_dream_apply_mutation_json(kind, suggested_title, has_suggested_parent, suggested_parent) }
