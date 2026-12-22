#export_name("buildRootHealthPayload")
pub fn http_routes_core__build_root_health_payload(version_id_raw : String, tag_raw : String, hub_url : String, relay_url : String) -> String { @http_routes_core.build_root_health_payload(version_id_raw, tag_raw, hub_url, relay_url) }
#export_name("buildCliLoginRedirectUrl")
pub fn http_routes_core__build_cli_login_redirect_url(app_origin : String, redirect_uri : String, state : String, hub_url : String) -> String { @http_routes_core.build_cli_login_redirect_url(app_origin, redirect_uri, state, hub_url) }
#export_name("validateLoginEmailRequest")
pub fn http_routes_core__validate_login_email_request(body_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_login_email_request(body_json) }
#export_name("classifyBetterAuthRouteError")
pub fn http_routes_core__classify_better_auth_route_error(kind : String, status : Int32, message : String, is_email_config_err : Bool, is_transient : Bool, email_config_code : String, user_mismatch_msg : String) -> String { @http_routes_core.classify_better_auth_route_error(kind, status, message, is_email_config_err, is_transient, email_config_code, user_mismatch_msg) }
#export_name("formatRequestLocation")
pub fn http_routes_core__format_request_location(city : String, country : String) -> String { @http_routes_core.format_request_location(city, country) }
#export_name("validateLaunchPreviewRequest")
pub fn http_routes_core__validate_launch_preview_request(body_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_launch_preview_request(body_json) }
#export_name("validateMachineDaemonCredRequest")
pub fn http_routes_core__validate_machine_daemon_cred_request(body_json : String, owner_id : String, host_id : String, host_name : String, hostname : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_machine_daemon_cred_request(body_json, owner_id, host_id, host_name, hostname) }
#export_name("normalizeEnrolledDaemonJson")
pub fn http_routes_core__normalize_enrolled_daemon_json(daemon_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.normalize_enrolled_daemon_json(daemon_json) }
#export_name("validateMachineDaemonMigrationFence")
pub fn http_routes_core__validate_machine_daemon_migration_fence(body_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_machine_daemon_migration_fence(body_json) }
#export_name("parseMachineDaemonRepoBody")
pub fn http_routes_core__parse_machine_daemon_repo_body(body_json : String) -> String { @http_routes_core.parse_machine_daemon_repo_body(body_json) }
#export_name("planGithubRepoTokenRequest")
pub fn http_routes_core__plan_github_repo_token_request(channel_id : String, has_target : Bool, run_id : String, execution_key : String, legacy_enabled : Bool) -> @http_routes_core.RoutePlan { @http_routes_core.plan_github_repo_token_request(channel_id, has_target, run_id, execution_key, legacy_enabled) }
#export_name("classifyGithubMintError")
pub fn http_routes_core__classify_github_mint_error(reason : String) -> @http_routes_core.RoutePlan { @http_routes_core.classify_github_mint_error(reason) }
#export_name("validateRunCheckoutRequest")
pub fn http_routes_core__validate_run_checkout_request(channel_id : String, run_id : String, execution_key : String, repository : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_run_checkout_request(channel_id, run_id, execution_key, repository) }
#export_name("checkRunCheckoutBinding")
pub fn http_routes_core__check_run_checkout_binding(run_json : String, channel_id : String, execution_key : String, machine_id : String) -> @http_routes_core.RoutePlan { @http_routes_core.check_run_checkout_binding(run_json, channel_id, execution_key, machine_id) }
#export_name("planDaemonControlPoll")
pub fn http_routes_core__plan_daemon_control_poll(wait_ms_raw : String, wait_mode_raw : String, reply_recovery_raw : String) -> String { @http_routes_core.plan_daemon_control_poll(wait_ms_raw, wait_mode_raw, reply_recovery_raw) }
#export_name("validateDaemonLeaseRenew")
pub fn http_routes_core__validate_daemon_lease_renew(body_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_daemon_lease_renew(body_json) }
#export_name("planDaemonControlResultPost")
pub fn http_routes_core__plan_daemon_control_result_post(body_json : String, completed_json : String, is_spawn_route : Bool) -> String { @http_routes_core.plan_daemon_control_result_post(body_json, completed_json, is_spawn_route) }
#export_name("resolveCollaboratorRequestId")
pub fn http_routes_core__resolve_collaborator_request_id(body_json : String, uuid_fallback : String) -> String { @http_routes_core.resolve_collaborator_request_id(body_json, uuid_fallback) }
#export_name("planCollaboratorReconcile")
pub fn http_routes_core__plan_collaborator_reconcile(body_json : String, is_agent_run : Bool, uuid_fallback : String, single_write_code : String) -> @http_routes_core.RoutePlan { @http_routes_core.plan_collaborator_reconcile(body_json, is_agent_run, uuid_fallback, single_write_code) }
#export_name("validateLocalePreferencePatch")
pub fn http_routes_core__validate_locale_preference_patch(body_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_locale_preference_patch(body_json) }
#export_name("validateChannelViewPreferencePatch")
pub fn http_routes_core__validate_channel_view_preference_patch(body_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_channel_view_preference_patch(body_json) }
#export_name("parseChannelsListQuery")
pub fn http_routes_core__parse_channels_list_query(family_of_raw : String, find_raw : String) -> @http_routes_core.RoutePlan { @http_routes_core.parse_channels_list_query(family_of_raw, find_raw) }
#export_name("planChannelCreatePreSpace")
pub fn http_routes_core__plan_channel_create_pre_space(body_text : String) -> @http_routes_core.RoutePlan { @http_routes_core.plan_channel_create_pre_space(body_text) }
#export_name("planChannelCreatePostSpace")
pub fn http_routes_core__plan_channel_create_post_space(body_json : String, effective_space_id : String, run_created_by_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.plan_channel_create_post_space(body_json, effective_space_id, run_created_by_json) }
#export_name("validateChannelOpenRequest")
pub fn http_routes_core__validate_channel_open_request(body_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_channel_open_request(body_json) }
#export_name("validateChannelTailsRequest")
pub fn http_routes_core__validate_channel_tails_request(body_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_channel_tails_request(body_json) }
#export_name("planChannelPatch")
pub fn http_routes_core__plan_channel_patch(body_text : String) -> @http_routes_core.RoutePlan { @http_routes_core.plan_channel_patch(body_text) }
#export_name("planChannelHistoryQuery")
pub fn http_routes_core__plan_channel_history_query(query_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.plan_channel_history_query(query_json) }
#export_name("pickHistoryAttentionBlock")
pub fn http_routes_core__pick_history_attention_block(before_id : String, after_id : String, tail_id : String) -> String { @http_routes_core.pick_history_attention_block(before_id, after_id, tail_id) }
#export_name("planAnnotationCreate")
pub fn http_routes_core__plan_annotation_create(body_text : String, uuid_fallback : String) -> @http_routes_core.RoutePlan { @http_routes_core.plan_annotation_create(body_text, uuid_fallback) }
#export_name("validateChannelReadAckBody")
pub fn http_routes_core__validate_channel_read_ack_body(body_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_channel_read_ack_body(body_json) }
#export_name("planChannelReadPostAck")
pub fn http_routes_core__plan_channel_read_post_ack(payload_json : String, channel_id : String, user_id : String) -> String { @http_routes_core.plan_channel_read_post_ack(payload_json, channel_id, user_id) }
#export_name("parseDocumentGetQuery")
pub fn http_routes_core__parse_document_get_query(query_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.parse_document_get_query(query_json) }
#export_name("planOrderedWindowQuery")
pub fn http_routes_core__plan_ordered_window_query(has_limit : Bool, limit_val : Int32, max_chunks : Int32, has_before_pos : Bool, has_before_cursor : Bool) -> String { @http_routes_core.plan_ordered_window_query(has_limit, limit_val, max_chunks, has_before_pos, has_before_cursor) }
#export_name("validateDocumentSessionRequest")
pub fn http_routes_core__validate_document_session_request(is_agent : Bool, raw_body_json : String, expected_fragment : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_document_session_request(is_agent, raw_body_json, expected_fragment) }
#export_name("validateDocumentSessionWsUpgrade")
pub fn http_routes_core__validate_document_session_ws_upgrade(upgrade_header : String, protocol_header : String, scope_raw : String, prefix : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_document_session_ws_upgrade(upgrade_header, protocol_header, scope_raw, prefix) }
#export_name("validateLegacyLinkQuery")
pub fn http_routes_core__validate_legacy_link_query(block_id_raw : String, seq_raw : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_legacy_link_query(block_id_raw, seq_raw) }
#export_name("buildDocumentCursorPlanJson")
pub fn http_routes_core__build_document_cursor_plan_json(anchor_json : String, verb_raw : String, object_raw : String) -> String { @http_routes_core.build_document_cursor_plan_json(anchor_json, verb_raw, object_raw) }
#export_name("mergeAndSortDocumentCommentsJson")
pub fn http_routes_core__merge_and_sort_document_comments_json(legacy_json : String, cross_source_json : String) -> String { @http_routes_core.merge_and_sort_document_comments_json(legacy_json, cross_source_json) }
#export_name("buildDocumentCommentPayload")
pub fn http_routes_core__build_document_comment_payload(anchor_json : String, start_chunk_body_len : Int32, has_quote_override : Bool, quote_override : String, body_text : String, author_label : String, author_kind : String, now_iso : String) -> @http_routes_core.RoutePlan { @http_routes_core.build_document_comment_payload(anchor_json, start_chunk_body_len, has_quote_override, quote_override, body_text, author_label, author_kind, now_iso) }
#export_name("planDocumentCommentUpdateGuards")
pub fn http_routes_core__plan_document_comment_update_guards(action : String, principal_kind : String, has_attachments : Bool, phase : String) -> @http_routes_core.RoutePlan { @http_routes_core.plan_document_comment_update_guards(action, principal_kind, has_attachments, phase) }
#export_name("selectEditedHistoryBlockIds")
pub fn http_routes_core__select_edited_history_block_ids(messages_json : String) -> FixedArray[String] { @http_routes_core.select_edited_history_block_ids(messages_json) }
#export_name("parsePositiveRevisionParam")
pub fn http_routes_core__parse_positive_revision_param(raw : String) -> @http_routes_core.RoutePlan { @http_routes_core.parse_positive_revision_param(raw) }
#export_name("buildDocumentSessionTicketJson")
pub fn http_routes_core__build_document_session_ticket_json(input_json : String) -> String { @http_routes_core.build_document_session_ticket_json(input_json) }
#export_name("parsePlacementAnchorsJson")
pub fn http_routes_core__parse_placement_anchors_json(body_json : String, require_one : Bool) -> @http_routes_core.RoutePlan { @http_routes_core.parse_placement_anchors_json(body_json, require_one) }
#export_name("normalizeAppendMessageBody")
pub fn http_routes_core__normalize_append_message_body(raw_body_json : String, is_document : Bool) -> @http_routes_core.RoutePlan { @http_routes_core.normalize_append_message_body(raw_body_json, is_document) }
#export_name("validateAppendMessageGuards")
pub fn http_routes_core__validate_append_message_guards(body_json : String, has_principal : Bool) -> @http_routes_core.RoutePlan { @http_routes_core.validate_append_message_guards(body_json, has_principal) }
#export_name("resolveAttributedAgentRun")
pub fn http_routes_core__resolve_attributed_agent_run(run_json : String, body_agent_name : String, body_instance_id : String, body_run_id : String, body_exec_key : String) -> @http_routes_core.RoutePlan { @http_routes_core.resolve_attributed_agent_run(run_json, body_agent_name, body_instance_id, body_run_id, body_exec_key) }
#export_name("validateAgentAppendIdentity")
pub fn http_routes_core__validate_agent_append_identity(has_principal : Bool, principal_instance_id : String, body_instance_id : String, has_attributed_agent : Bool, has_raw_say_marker : Bool) -> @http_routes_core.RoutePlan { @http_routes_core.validate_agent_append_identity(has_principal, principal_instance_id, body_instance_id, has_attributed_agent, has_raw_say_marker) }
#export_name("planSpaceFlowSubscription")
pub fn http_routes_core__plan_space_flow_subscription(channel_id : String, has_forced_enabled : Bool, forced_enabled : Bool, body_json : String, default_source : String) -> @http_routes_core.RoutePlan { @http_routes_core.plan_space_flow_subscription(channel_id, has_forced_enabled, forced_enabled, body_json, default_source) }
#export_name("validateMessageEditBody")
pub fn http_routes_core__validate_message_edit_body(body_json : String, principal_kind : String, has_raw_say_marker : Bool) -> @http_routes_core.RoutePlan { @http_routes_core.validate_message_edit_body(body_json, principal_kind, has_raw_say_marker) }
#export_name("shapeMessageEditContentJson")
pub fn http_routes_core__shape_message_edit_content_json(payload_json : String, fallback_body : String) -> String { @http_routes_core.shape_message_edit_content_json(payload_json, fallback_body) }
#export_name("expandSettledOpIds")
pub fn http_routes_core__expand_settled_op_ids(raw_params : FixedArray[String]) -> FixedArray[String] { @http_routes_core.expand_settled_op_ids(raw_params) }
#export_name("validateBlockYjsRequest")
pub fn http_routes_core__validate_block_yjs_request(is_agent : Bool, body_json : String, expected_fragment : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_block_yjs_request(is_agent, body_json, expected_fragment) }
#export_name("validateBlockYjsWsUpgrade")
pub fn http_routes_core__validate_block_yjs_ws_upgrade(upgrade_header : String, protocol_header : String, prefix : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_block_yjs_ws_upgrade(upgrade_header, protocol_header, prefix) }
#export_name("validateMoveMessageRequest")
pub fn http_routes_core__validate_move_message_request(raw_body_json : String, query_expected_version : String, is_revert : Bool) -> @http_routes_core.RoutePlan { @http_routes_core.validate_move_message_request(raw_body_json, query_expected_version, is_revert) }
#export_name("validateDeleteMessageQuery")
pub fn http_routes_core__validate_delete_message_query(permanent_param : String, expected_version_param : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_delete_message_query(permanent_param, expected_version_param) }
#export_name("parsePositiveIntQuery")
pub fn http_routes_core__parse_positive_int_query(raw : String) -> Int32 { @http_routes_core.parse_positive_int_query(raw) }
#export_name("buildAppendCommandJson")
pub fn http_routes_core__build_append_command_json(input_json : String) -> String { @http_routes_core.build_append_command_json(input_json) }
#export_name("buildAppendCommitPlanJson")
pub fn http_routes_core__build_append_commit_plan_json(input_json : String) -> String { @http_routes_core.build_append_commit_plan_json(input_json) }
#export_name("planInlineMessagePrecheck")
pub fn http_routes_core__plan_inline_message_precheck(has_principal : Bool, has_instance_id : Bool, has_raw_say_marker : Bool, has_final_id : Bool, final_id : String) -> @http_routes_core.RoutePlan { @http_routes_core.plan_inline_message_precheck(has_principal, has_instance_id, has_raw_say_marker, has_final_id, final_id) }
#export_name("planInlineCommandOptions")
pub fn http_routes_core__plan_inline_command_options(has_run : Bool, has_final_id : Bool, final_id : String, has_raw_say_marker : Bool) -> @http_routes_core.RoutePlan { @http_routes_core.plan_inline_command_options(has_run, has_final_id, final_id, has_raw_say_marker) }
#export_name("parseOptionalInlineRequestJson")
pub fn http_routes_core__parse_optional_inline_request_json(raw_text : String, invalid_message : String) -> @http_routes_core.RoutePlan { @http_routes_core.parse_optional_inline_request_json(raw_text, invalid_message) }
#export_name("buildInlineAppendCommandJson")
pub fn http_routes_core__build_inline_append_command_json(input_json : String) -> String { @http_routes_core.build_inline_append_command_json(input_json) }
#export_name("buildInlinePostCommitPlanJson")
pub fn http_routes_core__build_inline_post_commit_plan_json(input_json : String) -> String { @http_routes_core.build_inline_post_commit_plan_json(input_json) }
#export_name("shapeInlineThreadUpdateResponse")
pub fn http_routes_core__shape_inline_thread_update_response(result_json : String, action : String, to_target : String) -> @http_routes_core.RoutePlan { @http_routes_core.shape_inline_thread_update_response(result_json, action, to_target) }
#export_name("scopeCrystallizeFinalId")
pub fn http_routes_core__scope_crystallize_final_id(final_id : String, channel_id : String, run_channel_id : String) -> String { @http_routes_core.scope_crystallize_final_id(final_id, channel_id, run_channel_id) }
#export_name("shapeInlineCrystallizeResponse")
pub fn http_routes_core__shape_inline_crystallize_response(is_delegated : Bool, comment_summary_json : String, resolver : String, effective_launch : Bool, has_reply : Bool, reply_message_id : String, reply_sequence : Double) -> String { @http_routes_core.shape_inline_crystallize_response(is_delegated, comment_summary_json, resolver, effective_launch, has_reply, reply_message_id, reply_sequence) }
#export_name("parsePageErrorPayload")
pub fn http_routes_core__parse_page_error_payload(payload_json : String, status : Int32) -> @http_routes_core.RoutePlan { @http_routes_core.parse_page_error_payload(payload_json, status) }
#export_name("checkCrystallizeAudienceContainment")
pub fn http_routes_core__check_crystallize_audience_containment(has_effectively_restricted : Bool, effectively_restricted : Bool, access_mode : String, channel_mode : String) -> @http_routes_core.RoutePlan { @http_routes_core.check_crystallize_audience_containment(has_effectively_restricted, effectively_restricted, access_mode, channel_mode) }
#export_name("checkPageMediaHolding")
pub fn http_routes_core__check_page_media_holding(referenced : Bool, unsaved : Bool, held_for_page : Bool, held_by_open_page : Bool) -> Bool { @http_routes_core.check_page_media_holding(referenced, unsaved, held_for_page, held_by_open_page) }
#export_name("etagMatchesIfNoneMatch")
pub fn http_routes_core__etag_matches_if_none_match(has_range : Bool, if_none_match : String, content_hash : String) -> Bool { @http_routes_core.etag_matches_if_none_match(has_range, if_none_match, content_hash) }
#export_name("buildPageFileHeadersJson")
pub fn http_routes_core__build_page_file_headers_json(entry_file : String, entry_mime : String, content_hash : String, has_query_name : Bool, query_name : String, cache_control : String) -> String { @http_routes_core.build_page_file_headers_json(entry_file, entry_mime, content_hash, has_query_name, query_name, cache_control) }
#export_name("validatePageOutputRequest")
pub fn http_routes_core__validate_page_output_request(has_bound : Bool, bound_instance_id : String, bound_channel_id : String, param_channel_id : String, raw_text : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_page_output_request(has_bound, bound_instance_id, bound_channel_id, param_channel_id, raw_text) }
#export_name("validateOverviewBriefingBody")
pub fn http_routes_core__validate_overview_briefing_body(body_json : String) -> String { @http_routes_core.validate_overview_briefing_body(body_json) }
#export_name("validateDreamRulesBody")
pub fn http_routes_core__validate_dream_rules_body(body_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_dream_rules_body(body_json) }
#export_name("validateDreamProposalStateBody")
pub fn http_routes_core__validate_dream_proposal_state_body(body_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_dream_proposal_state_body(body_json) }
#export_name("validateLiveOverviewPutBody")
pub fn http_routes_core__validate_live_overview_put_body(body_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_live_overview_put_body(body_json) }
#export_name("validateLiveOverviewInitBody")
pub fn http_routes_core__validate_live_overview_init_body(body_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_live_overview_init_body(body_json) }
#export_name("planPageGetQuery")
pub fn http_routes_core__plan_page_get_query(query_json : String, run_channel_id : String) -> String { @http_routes_core.plan_page_get_query(query_json, run_channel_id) }
#export_name("planPageLiveTicketRequest")
pub fn http_routes_core__plan_page_live_ticket_request(request_json : String, is_agent : Bool, can_edit : Bool, agent_suggest_only : Bool, expected_fragment : String) -> @http_routes_core.RoutePlan { @http_routes_core.plan_page_live_ticket_request(request_json, is_agent, can_edit, agent_suggest_only, expected_fragment) }
#export_name("validatePageWsUpgrade")
pub fn http_routes_core__validate_page_ws_upgrade(upgrade_header : String, protocol_header : String, prefix : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_page_ws_upgrade(upgrade_header, protocol_header, prefix) }
#export_name("planPagePatchBody")
pub fn http_routes_core__plan_page_patch_body(body_json : String) -> String { @http_routes_core.plan_page_patch_body(body_json) }
#export_name("collectPageSubtreeIds")
pub fn http_routes_core__collect_page_subtree_ids(root_page_id : String, tree_pages_json : String) -> FixedArray[String] { @http_routes_core.collect_page_subtree_ids(root_page_id, tree_pages_json) }
#export_name("validatePageChangesQuery")
pub fn http_routes_core__validate_page_changes_query(since_raw : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_page_changes_query(since_raw) }
#export_name("filterSortPageChangesRevisions")
pub fn http_routes_core__filter_sort_page_changes_revisions(revisions_json : String, since : Int32) -> String { @http_routes_core.filter_sort_page_changes_revisions(revisions_json, since) }
#export_name("validateRevisionMomentQuery")
pub fn http_routes_core__validate_revision_moment_query(revision_raw : String, conversation_raw : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_revision_moment_query(revision_raw, conversation_raw) }
#export_name("validatePreReviewRequest")
pub fn http_routes_core__validate_pre_review_request(is_matching_run : Bool, body_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_pre_review_request(is_matching_run, body_json) }
#export_name("buildPageAwarenessJson")
pub fn http_routes_core__build_page_awareness_json(page_id : String, head_revision : Int32, scope : String, order_json : String, updates_json : String, present_json : String, links_json : String, working_json : String) -> String { @http_routes_core.build_page_awareness_json(page_id, head_revision, scope, order_json, updates_json, present_json, links_json, working_json) }
#export_name("analyzePageCommentCreateAnchor")
pub fn http_routes_core__analyze_page_comment_create_anchor(body_json : String) -> String { @http_routes_core.analyze_page_comment_create_anchor(body_json) }
#export_name("validatePageCommentPatch")
pub fn http_routes_core__validate_page_comment_patch(body_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_page_comment_patch(body_json) }
#export_name("validatePageEditsQuery")
pub fn http_routes_core__validate_page_edits_query(body_json : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_page_edits_query(body_json) }
#export_name("parseMemoryCursorTrailLimit")
pub fn http_routes_core__parse_memory_cursor_trail_limit(raw : String) -> Int32 { @http_routes_core.parse_memory_cursor_trail_limit(raw) }
#export_name("validateUnlinkPageQuery")
pub fn http_routes_core__validate_unlink_page_query(page_id : String, conversation_id : String) -> @http_routes_core.RoutePlan { @http_routes_core.validate_unlink_page_query(page_id, conversation_id) }
#export_name("mergePageCommentAnchorJson")
pub fn http_routes_core__merge_page_comment_anchor_json(existing_anchor_json : String, located_json : String, has_yjs_positions : Bool, has_range : Bool) -> String { @http_routes_core.merge_page_comment_anchor_json(existing_anchor_json, located_json, has_yjs_positions, has_range) }
