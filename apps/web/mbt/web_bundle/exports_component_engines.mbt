#export_name("capPlanCursorPlacements")
pub fn component_engines__cap_plan_cursor_placements(input_json : String) -> String { @component_engines.cap_plan_cursor_placements(input_json) }
#export_name("cbyFallbackReason")
pub fn component_engines__cby_fallback_reason(has_status : Bool, status : Int32, error_message : String) -> String { @component_engines.cby_fallback_reason(has_status, status, error_message) }
#export_name("cbyCanTransmitSync")
pub fn component_engines__cby_can_transmit_sync(destroyed : Bool, draining : Bool, fallback : Bool, awaiting_epoch : Bool, composing : Bool) -> Bool { @component_engines.cby_can_transmit_sync(destroyed, draining, fallback, awaiting_epoch, composing) }
#export_name("cbyPlanCloseDecision")
pub fn component_engines__cby_plan_close_decision(destroyed : Bool, draining : Bool, code : Int32, lineage_reset_code : Int32, has_synced_once : Bool) -> String { @component_engines.cby_plan_close_decision(destroyed, draining, code, lineage_reset_code, has_synced_once) }
#export_name("cbyPlanTicketValidation")
pub fn component_engines__cby_plan_ticket_validation(input_json : String) -> String { @component_engines.cby_plan_ticket_validation(input_json) }
#export_name("cbyPlanNoticeTransition")
pub fn component_engines__cby_plan_notice_transition(input_json : String) -> String { @component_engines.cby_plan_notice_transition(input_json) }
#export_name("cbyComputeRecoveryDeltas")
pub fn component_engines__cby_compute_recovery_deltas(input_json : String) -> String { @component_engines.cby_compute_recovery_deltas(input_json) }
#export_name("ccpIsRevokedStatus")
pub fn component_engines__ccp_is_revoked_status(status : Int32) -> Bool { @component_engines.ccp_is_revoked_status(status) }
#export_name("ccpPlanQueryCacheEvent")
pub fn component_engines__ccp_plan_query_cache_event(input_json : String) -> String { @component_engines.ccp_plan_query_cache_event(input_json) }
#export_name("ccpPlanLoadAction")
pub fn component_engines__ccp_plan_load_action(input_json : String) -> String { @component_engines.ccp_plan_load_action(input_json) }
#export_name("ccpDedupResolveIds")
pub fn component_engines__ccp_dedup_resolve_ids(ids : FixedArray[String], limit : Int32) -> FixedArray[String] { @component_engines.ccp_dedup_resolve_ids(ids, limit) }
#export_name("ccpPlanRouteResolve")
pub fn component_engines__ccp_plan_route_resolve(input_json : String) -> String { @component_engines.ccp_plan_route_resolve(input_json) }
#export_name("ccpPlanRouteOutcome")
pub fn component_engines__ccp_plan_route_outcome(input_json : String) -> String { @component_engines.ccp_plan_route_outcome(input_json) }
#export_name("ccpPlanCatalogChangeTargets")
pub fn component_engines__ccp_plan_catalog_change_targets(detail_space_id : String, reader_space_ids : FixedArray[String], loaded_space_ids : FixedArray[String]) -> FixedArray[String] { @component_engines.ccp_plan_catalog_change_targets(detail_space_id, reader_space_ids, loaded_space_ids) }
#export_name("ccpPlanCatalogPageDiff")
pub fn component_engines__ccp_plan_catalog_page_diff(input_json : String) -> String { @component_engines.ccp_plan_catalog_page_diff(input_json) }
#export_name("cvcStartsConversation")
pub fn component_engines__cvc_starts_conversation(kind : String) -> Bool { @component_engines.cvc_starts_conversation(kind) }
#export_name("cvcParseEntityVersion")
pub fn component_engines__cvc_parse_entity_version(has_msg : Bool, msg_v : Double, has_root : Bool, root_v : Double) -> Int32 { @component_engines.cvc_parse_entity_version(has_msg, msg_v, has_root, root_v) }
#export_name("cvcPlanCatalogError")
pub fn component_engines__cvc_plan_catalog_error(raw_error : String, machine_name : String) -> String { @component_engines.cvc_plan_catalog_error(raw_error, machine_name) }
#export_name("cvcBuildSendMessagePayload")
pub fn component_engines__cvc_build_send_message_payload(input_json : String) -> String { @component_engines.cvc_build_send_message_payload(input_json) }
#export_name("cvcBuildPatchMessagePayload")
pub fn component_engines__cvc_build_patch_message_payload(input_json : String) -> String { @component_engines.cvc_build_patch_message_payload(input_json) }
#export_name("cvcBuildMachineCandidates")
pub fn component_engines__cvc_build_machine_candidates(input_json : String) -> String { @component_engines.cvc_build_machine_candidates(input_json) }
#export_name("cvcIsPeerConnected")
pub fn component_engines__cvc_is_peer_connected(dc_state : String, conn_state : String, ice_state : String) -> Bool { @component_engines.cvc_is_peer_connected(dc_state, conn_state, ice_state) }
#export_name("cvcIsPeerFailed")
pub fn component_engines__cvc_is_peer_failed(conn_state : String, ice_state : String) -> Bool { @component_engines.cvc_is_peer_failed(conn_state, ice_state) }
#export_name("cvcPlanDisconnectState")
pub fn component_engines__cvc_plan_disconnect_state(conn_state : String, ice_state : String) -> String { @component_engines.cvc_plan_disconnect_state(conn_state, ice_state) }
#export_name("cvcPlanServerEvent")
pub fn component_engines__cvc_plan_server_event(kind : String, peer_connected : Bool) -> String { @component_engines.cvc_plan_server_event(kind, peer_connected) }
#export_name("cvcPlanSidebandOutcome")
pub fn component_engines__cvc_plan_sideband_outcome(input_json : String) -> String { @component_engines.cvc_plan_sideband_outcome(input_json) }
#export_name("cvcPlanOpeningReminderTick")
pub fn component_engines__cvc_plan_opening_reminder_tick(input_json : String) -> String { @component_engines.cvc_plan_opening_reminder_tick(input_json) }
#export_name("cvcPlanContextBatch")
pub fn component_engines__cvc_plan_context_batch(pending_role : String, next_role : String, pending_chars : Int32, added_chars : Int32, max_chars : Int32) -> String { @component_engines.cvc_plan_context_batch(pending_role, next_role, pending_chars, added_chars, max_chars) }
#export_name("cvcShouldFallbackSpeakToContext")
pub fn component_engines__cvc_should_fallback_speak_to_context(status : String, raw_error : String, is_opening : Bool, conversation_started : Bool) -> String { @component_engines.cvc_should_fallback_speak_to_context(status, raw_error, is_opening, conversation_started) }
#export_name("fcfParsePixelLimit")
pub fn component_engines__fcf_parse_pixel_limit(raw : String) -> Double { @component_engines.fcf_parse_pixel_limit(raw) }
#export_name("fcfComputeFlagLimits")
pub fn component_engines__fcf_compute_flag_limits(widths : FixedArray[Double], has_prev : FixedArray[Bool], prev_limits : FixedArray[Double], avail_width : Double, gap : Double) -> FixedArray[Double] { @component_engines.fcf_compute_flag_limits(widths, has_prev, prev_limits, avail_width, gap) }
#export_name("fcfResolveDesktopMarginMode")
pub fn component_engines__fcf_resolve_desktop_margin_mode(row_right : Double, outer_right : Double, gap : Double) -> String { @component_engines.fcf_resolve_desktop_margin_mode(row_right, outer_right, gap) }
#export_name("fcfDecideMobileInlineRow")
pub fn component_engines__fcf_decide_mobile_inline_row(input_json : String) -> String { @component_engines.fcf_decide_mobile_inline_row(input_json) }
#export_name("fcfPlanLayout")
pub fn component_engines__fcf_plan_layout(input_json : String) -> String { @component_engines.fcf_plan_layout(input_json) }
#export_name("fsdResolveRowMessageId")
pub fn component_engines__fsd_resolve_row_message_id(body_attr : String, timeline_row_id : String) -> String { @component_engines.fsd_resolve_row_message_id(body_attr, timeline_row_id) }
#export_name("fsdRestoreGesturePlan")
pub fn component_engines__fsd_restore_gesture_plan(input_json : String) -> String { @component_engines.fsd_restore_gesture_plan(input_json) }
#export_name("fsdIsBackwardsSelection")
pub fn component_engines__fsd_is_backwards_selection(anchor_row : Int32, anchor_offset : Int32, focus_row : Int32, focus_offset : Int32) -> Bool { @component_engines.fsd_is_backwards_selection(anchor_row, anchor_offset, focus_row, focus_offset) }
#export_name("fsdRowCoversUnderWordsGrid")
pub fn component_engines__fsd_row_covers_under_words_grid(row_index : Int32, start_row : Int32, end_row : Int32, start_offset : Int32, start_body_len : Int32, start_in_grid : Bool, end_in_grid : Bool, single_row_grid : Bool) -> Bool { @component_engines.fsd_row_covers_under_words_grid(row_index, start_row, end_row, start_offset, start_body_len, start_in_grid, end_in_grid, single_row_grid) }
#export_name("fsdPlanCrossSelection")
pub fn component_engines__fsd_plan_cross_selection(input_json : String) -> String { @component_engines.fsd_plan_cross_selection(input_json) }
#export_name("fsdPlanKeyDown")
pub fn component_engines__fsd_plan_key_down(input_json : String) -> String { @component_engines.fsd_plan_key_down(input_json) }
#export_name("fsdShouldDeleteSliceAttachments")
pub fn component_engines__fsd_should_delete_slice_attachments(has_attachments : Bool, all_inline : Bool, grid_touched : Bool, body_empty_trimmed : Bool, start_offset : Int32, end_offset : Int32, body_len : Int32) -> Bool { @component_engines.fsd_should_delete_slice_attachments(has_attachments, all_inline, grid_touched, body_empty_trimmed, start_offset, end_offset, body_len) }
#export_name("fsdIsTransferable")
pub fn component_engines__fsd_is_transferable(has_cut_markdown : Bool, single_row_attachment_grid : Bool, cut : Bool, is_range : Bool, includes_media : Bool, recalls_with_attachments : Bool) -> Bool { @component_engines.fsd_is_transferable(has_cut_markdown, single_row_attachment_grid, cut, is_range, includes_media, recalls_with_attachments) }
#export_name("hrClassifyPacketFrame")
pub fn component_engines__hr_classify_packet_frame(claimed_type : String, catalog_valid : Bool, workspace_valid : Bool) -> String { @component_engines.hr_classify_packet_frame(claimed_type, catalog_valid, workspace_valid) }
#export_name("hrPlanChannelUpdatedEffects")
pub fn component_engines__hr_plan_channel_updated_effects(input_json : String) -> String { @component_engines.hr_plan_channel_updated_effects(input_json) }
#export_name("hrEventsAffectShell")
pub fn component_engines__hr_events_affect_shell(view : String, event_types : FixedArray[String]) -> Bool { @component_engines.hr_events_affect_shell(view, event_types) }
#export_name("hrPlanChannelHistoryGate")
pub fn component_engines__hr_plan_channel_history_gate(input_json : String) -> String { @component_engines.hr_plan_channel_history_gate(input_json) }
#export_name("hrPlanHistoryCommitWatermark")
pub fn component_engines__hr_plan_history_commit_watermark(input_json : String) -> String { @component_engines.hr_plan_history_commit_watermark(input_json) }
#export_name("hrPlanSpaceMembershipEffects")
pub fn component_engines__hr_plan_space_membership_effects(input_json : String) -> String { @component_engines.hr_plan_space_membership_effects(input_json) }
#export_name("hrPlanRegistrationQuotaRefetch")
pub fn component_engines__hr_plan_registration_quota_refetch(patched_any : Bool, view : String) -> String { @component_engines.hr_plan_registration_quota_refetch(patched_any, view) }
#export_name("hrPlanMessageUpdated")
pub fn component_engines__hr_plan_message_updated(input_json : String) -> String { @component_engines.hr_plan_message_updated(input_json) }
#export_name("hrPlanFocusChannelSource")
pub fn component_engines__hr_plan_focus_channel_source(selected_id : String, requested_live_id : String, route_view : String, route_channel_key : String, route_legacy_id : String, route_conversation_key : String) -> String { @component_engines.hr_plan_focus_channel_source(selected_id, requested_live_id, route_view, route_channel_key, route_legacy_id, route_conversation_key) }
#export_name("hrExtractNornRequestRef")
pub fn component_engines__hr_extract_norn_request_ref(message_id : String, annotation_id : String) -> String { @component_engines.hr_extract_norn_request_ref(message_id, annotation_id) }
#export_name("ivcPlanWillChange")
pub fn component_engines__ivc_plan_will_change(input_json : String) -> String { @component_engines.ivc_plan_will_change(input_json) }
#export_name("ivcPlanSpringAlreadyThere")
pub fn component_engines__ivc_plan_spring_already_there(scale : Double, x : Double, y : Double, t_scale : Double, t_x : Double, t_y : Double, vs : Double, vx : Double, vy : Double, eps_scale : Double, eps_pos : Double) -> Bool { @component_engines.ivc_plan_spring_already_there(scale, x, y, t_scale, t_x, t_y, vs, vx, vy, eps_scale, eps_pos) }
#export_name("ivcPlanRenderDiff")
pub fn component_engines__ivc_plan_render_diff(input_json : String) -> String { @component_engines.ivc_plan_render_diff(input_json) }
#export_name("ivcPlanOpenTransition")
pub fn component_engines__ivc_plan_open_transition(input_json : String) -> String { @component_engines.ivc_plan_open_transition(input_json) }
#export_name("ivcPlanCloseTransition")
pub fn component_engines__ivc_plan_close_transition(input_json : String) -> String { @component_engines.ivc_plan_close_transition(input_json) }
#export_name("ivcPlanNavigate")
pub fn component_engines__ivc_plan_navigate(closing : Bool, count : Int32, active_index : Int32, direction : Int32, has_pending : Bool, pending_elapsed_ms : Double) -> String { @component_engines.ivc_plan_navigate(closing, count, active_index, direction, has_pending, pending_elapsed_ms) }
#export_name("ivcPlanPressTransition")
pub fn component_engines__ivc_plan_press_transition(dx : Double, dy : Double, pointer_type : String, scale : Double, zoomed_scale : Double) -> String { @component_engines.ivc_plan_press_transition(dx, dy, pointer_type, scale, zoomed_scale) }
#export_name("ivcPlanDismissStep")
pub fn component_engines__ivc_plan_dismiss_step(from_x : Double, from_y : Double, from_scale : Double, dx : Double, dy : Double, viewport_height : Double) -> String { @component_engines.ivc_plan_dismiss_step(from_x, from_y, from_scale, dx, dy, viewport_height) }
#export_name("ivcPlanTapAction")
pub fn component_engines__ivc_plan_tap_action(input_json : String) -> String { @component_engines.ivc_plan_tap_action(input_json) }
#export_name("ivcPlanWheelAction")
pub fn component_engines__ivc_plan_wheel_action(input_json : String) -> String { @component_engines.ivc_plan_wheel_action(input_json) }
#export_name("ivcPlanKeyDownAction")
pub fn component_engines__ivc_plan_key_down_action(key : String) -> String { @component_engines.ivc_plan_key_down_action(key) }
#export_name("lbnvAttachmentIdFromSrc")
pub fn component_engines__lbnv_attachment_id_from_src(src : String, is_channel_hash : Bool) -> String { @component_engines.lbnv_attachment_id_from_src(src, is_channel_hash) }
#export_name("lbnvNormalizeCodeLanguage")
pub fn component_engines__lbnv_normalize_code_language(raw_info : String) -> String { @component_engines.lbnv_normalize_code_language(raw_info) }
#export_name("lbnvIsAttachmentPictureRow")
pub fn component_engines__lbnv_is_attachment_picture_row(node_type : String, child_kinds : FixedArray[String]) -> Bool { @component_engines.lbnv_is_attachment_picture_row(node_type, child_kinds) }
#export_name("lbnvPlanImageRender")
pub fn component_engines__lbnv_plan_image_render(input_json : String) -> String { @component_engines.lbnv_plan_image_render(input_json) }
#export_name("lbnvPlanCodeBlockSync")
pub fn component_engines__lbnv_plan_code_block_sync(input_json : String) -> String { @component_engines.lbnv_plan_code_block_sync(input_json) }
#export_name("mceNormalizeCandidateAction")
pub fn component_engines__mce_normalize_candidate_action(action : String) -> String { @component_engines.mce_normalize_candidate_action(action) }
#export_name("mcePlanChannelTargetEntries")
pub fn component_engines__mce_plan_channel_target_entries(input_json : String) -> String { @component_engines.mce_plan_channel_target_entries(input_json) }
#export_name("mceFindMentionAgentIndex")
pub fn component_engines__mce_find_mention_agent_index(agent_name_keys : FixedArray[String], agent_is_local : FixedArray[Bool], target_key : String) -> Int32 { @component_engines.mce_find_mention_agent_index(agent_name_keys, agent_is_local, target_key) }
#export_name("mceFindUniqueInstanceTargetIndex")
pub fn component_engines__mce_find_unique_instance_target_index(mention_keys : FixedArray[String], target_key : String) -> Int32 { @component_engines.mce_find_unique_instance_target_index(mention_keys, target_key) }
#export_name("mcePlanAgentCommandCompletion")
pub fn component_engines__mce_plan_agent_command_completion(input_json : String) -> String { @component_engines.mce_plan_agent_command_completion(input_json) }
#export_name("misSegmentMessageInteraction")
pub fn component_engines__mis_segment_message_interaction(input_json : String) -> String { @component_engines.mis_segment_message_interaction(input_json) }
#export_name("wceParseTransformOffset")
pub fn component_engines__wce_parse_transform_offset(transform : String) -> String { @component_engines.wce_parse_transform_offset(transform) }
#export_name("wceShouldReportPresence")
pub fn component_engines__wce_should_report_presence(verb : String, block_id : String, object_name : String, has_prev : Bool, prev_key : String, prev_at : Double, now : Double) -> String { @component_engines.wce_should_report_presence(verb, block_id, object_name, has_prev, prev_key, prev_at, now) }
#export_name("wceMeasureBlockSide")
pub fn component_engines__wce_measure_block_side(input_json : String) -> String { @component_engines.wce_measure_block_side(input_json) }
#export_name("wcePartitionSignature")
pub fn component_engines__wce_partition_signature(input_json : String) -> String { @component_engines.wce_partition_signature(input_json) }
#export_name("wceDiffRecentOffscreenRows")
pub fn component_engines__wce_diff_recent_offscreen_rows(input_json : String) -> String { @component_engines.wce_diff_recent_offscreen_rows(input_json) }
#export_name("wceReconcileOffscreenPulses")
pub fn component_engines__wce_reconcile_offscreen_pulses(input_json : String) -> String { @component_engines.wce_reconcile_offscreen_pulses(input_json) }
