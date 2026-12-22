#export_name("wvmPlanCursorBaseline")
pub fn workspace_view_models__wvm_plan_cursor_baseline(input : @workspace_view_models.WvmCursorBaselineInput) -> @workspace_view_models.WvmCursorBaselinePlan { @workspace_view_models.wvm_plan_cursor_baseline(input) }
#export_name("wvmResolveCollaborativeCursorTree")
pub fn workspace_view_models__wvm_resolve_collaborative_cursor_tree(input : @workspace_view_models.WvmResolveCursorTreeInput) -> @workspace_view_models.WvmResolvedCursorTree { @workspace_view_models.wvm_resolve_collaborative_cursor_tree(input) }
#export_name("wvmCanRenderFastRestingProseRow")
pub fn workspace_view_models__wvm_can_render_fast_resting_prose_row(input : @workspace_view_models.WvmFastRestingProseInput) -> Bool { @workspace_view_models.wvm_can_render_fast_resting_prose_row(input) }
#export_name("wvmCanRenderFastGitHubSlipRow")
pub fn workspace_view_models__wvm_can_render_fast_github_slip_row(input : @workspace_view_models.WvmFastGitHubSlipInput) -> Bool { @workspace_view_models.wvm_can_render_fast_github_slip_row(input) }
#export_name("wvmFastRowClassVariant")
pub fn workspace_view_models__wvm_fast_row_class_variant(compact_layout : Bool, is_write_target : Bool) -> String { @workspace_view_models.wvm_fast_row_class_variant(compact_layout, is_write_target) }
#export_name("wvmResolveCardBodyRoute")
pub fn workspace_view_models__wvm_resolve_card_body_route(input : @workspace_view_models.WvmCardBodyRouteInput) -> @workspace_view_models.WvmCardBodyRoutePlan { @workspace_view_models.wvm_resolve_card_body_route(input) }
#export_name("wvmPlanRowCapabilities")
pub fn workspace_view_models__wvm_plan_row_capabilities(input : @workspace_view_models.WvmRowCapabilitiesInput) -> @workspace_view_models.WvmRowCapabilities { @workspace_view_models.wvm_plan_row_capabilities(input) }
#export_name("wvmPlanLiveEditCommit")
pub fn workspace_view_models__wvm_plan_live_edit_commit(input : @workspace_view_models.WvmLiveEditCommitInput) -> @workspace_view_models.WvmLiveEditCommitPlan { @workspace_view_models.wvm_plan_live_edit_commit(input) }
#export_name("wvmBuildLocalSaveFailureModel")
pub fn workspace_view_models__wvm_build_local_save_failure_model(local_failure : String?, has_conflicting_body : Bool, recalled : Bool) -> @workspace_view_models.WvmLocalSaveFailureModel { @workspace_view_models.wvm_build_local_save_failure_model(local_failure, has_conflicting_body, recalled) }
#export_name("wvmResolveRowContextMenuPoint")
pub fn workspace_view_models__wvm_resolve_row_context_menu_point(client_x : Double, client_y : Double, rect_left : Double, rect_top : Double) -> @workspace_view_models.WvmRowContextMenuPoint { @workspace_view_models.wvm_resolve_row_context_menu_point(client_x, client_y, rect_left, rect_top) }
#export_name("wvmResolveFastContextMenuReturnFocus")
pub fn workspace_view_models__wvm_resolve_fast_context_menu_return_focus(on_gutter : Bool, on_resting_block : Bool, has_active_element : Bool, active_is_body : Bool, active_inside_row : Bool) -> String { @workspace_view_models.wvm_resolve_fast_context_menu_return_focus(on_gutter, on_resting_block, has_active_element, active_is_body, active_inside_row) }
#export_name("wvmFastContextMenuExcludedSelector")
pub fn workspace_view_models__wvm_fast_context_menu_excluded_selector(has_card_body : Bool) -> String { @workspace_view_models.wvm_fast_context_menu_excluded_selector(has_card_body) }
#export_name("wvmBuildAttachmentTileModel")
pub fn workspace_view_models__wvm_build_attachment_tile_model(kind : String, name : String, mime_type : String?, has_source : Bool, has_upload : Bool, has_media_progress : Bool) -> @workspace_view_models.WvmAttachmentTileModel { @workspace_view_models.wvm_build_attachment_tile_model(kind, name, mime_type, has_source, has_upload, has_media_progress) }
#export_name("wvmResolveAuthorClickAction")
pub fn workspace_view_models__wvm_resolve_author_click_action(writing : Bool, sender_kind : String, reserved_system_agent : Bool, has_human_sender_user_id : Bool) -> String { @workspace_view_models.wvm_resolve_author_click_action(writing, sender_kind, reserved_system_agent, has_human_sender_user_id) }
#export_name("wvmStripUserPrefix")
pub fn workspace_view_models__wvm_strip_user_prefix(identity_id : String) -> String { @workspace_view_models.wvm_strip_user_prefix(identity_id) }
#export_name("wvmShouldShowRowProvenanceBadge")
pub fn workspace_view_models__wvm_should_show_row_provenance_badge(base_show : Bool, has_onboarding : Bool, has_connector_receipt : Bool, has_norn_request : Bool, has_signed_out : Bool, has_offline : Bool, has_launch_rejection : Bool, has_turn_failure : Bool, has_quota_retry : Bool) -> Bool { @workspace_view_models.wvm_should_show_row_provenance_badge(base_show, has_onboarding, has_connector_receipt, has_norn_request, has_signed_out, has_offline, has_launch_rejection, has_turn_failure, has_quota_retry) }
#export_name("wvmPlanRemoveDeclaration")
pub fn workspace_view_models__wvm_plan_remove_declaration(current_body : String, after_removal : String, has_attachments : Bool, can_recall : Bool) -> @workspace_view_models.WvmRemoveDeclarationPlan { @workspace_view_models.wvm_plan_remove_declaration(current_body, after_removal, has_attachments, can_recall) }
#export_name("wvmIsPositiveAttachmentIndex")
pub fn workspace_view_models__wvm_is_positive_attachment_index(ref_id : String) -> Bool { @workspace_view_models.wvm_is_positive_attachment_index(ref_id) }
#export_name("wvmSelectRichMessageBody")
pub fn workspace_view_models__wvm_select_rich_message_body(has_card_body : Bool, reduction_content : String?, block_fold_display_body : String?, display_body : String) -> String { @workspace_view_models.wvm_select_rich_message_body(has_card_body, reduction_content, block_fold_display_body, display_body) }
#export_name("wvmBuildRebornButtonModel")
pub fn workspace_view_models__wvm_build_reborn_button_model(author : String, armed : Bool) -> @workspace_view_models.WvmRebornButtonModel { @workspace_view_models.wvm_build_reborn_button_model(author, armed) }
#export_name("wvmIsFastRestingEditKey")
pub fn workspace_view_models__wvm_is_fast_resting_edit_key(key : String) -> Bool { @workspace_view_models.wvm_is_fast_resting_edit_key(key) }
#export_name("wvmFullRowHighlightVariant")
pub fn workspace_view_models__wvm_full_row_highlight_variant(is_jump_highlighted : Bool, has_card_body : Bool, has_context_menu : Bool, is_write_target : Bool) -> String { @workspace_view_models.wvm_full_row_highlight_variant(is_jump_highlighted, has_card_body, has_context_menu, is_write_target) }
#export_name("wvmCanOpenFullRowContextMenu")
pub fn workspace_view_models__wvm_can_open_full_row_context_menu(has_hover : Bool, recalled : Bool, is_outbound_pending : Bool, live_edit_active : Bool, has_open_context_menu : Bool, is_excluded_target : Bool, has_non_collapsed_selection : Bool) -> Bool { @workspace_view_models.wvm_can_open_full_row_context_menu(has_hover, recalled, is_outbound_pending, live_edit_active, has_open_context_menu, is_excluded_target, has_non_collapsed_selection) }
#export_name("wvmCanStartProseInteraction")
pub fn workspace_view_models__wvm_can_start_prose_interaction(can_co_edit : Bool, editing : Bool, is_voice_block : Bool, has_message_id : Bool, button : Int32) -> Bool { @workspace_view_models.wvm_can_start_prose_interaction(can_co_edit, editing, is_voice_block, has_message_id, button) }
#export_name("wvmShouldCheckEventCard")
pub fn workspace_view_models__wvm_should_check_event_card(sender_kind : String, is_system_fact : Bool, private_event_owner : Bool, has_github_slip : Bool, has_github_fact : Bool, has_work_activity : Bool) -> Bool { @workspace_view_models.wvm_should_check_event_card(sender_kind, is_system_fact, private_event_owner, has_github_slip, has_github_fact, has_work_activity) }
#export_name("wvmCanSwipeCommentRow")
pub fn workspace_view_models__wvm_can_swipe_comment_row(has_quick_comment : Bool, editing : Bool, recalled : Bool, has_card_body : Bool, has_parsed_reduction : Bool, has_block_fold : Bool, is_block_fold_open : Bool, has_message_id : Bool) -> Bool { @workspace_view_models.wvm_can_swipe_comment_row(has_quick_comment, editing, recalled, has_card_body, has_parsed_reduction, has_block_fold, is_block_fold_open, has_message_id) }
#export_name("wvmShouldShowBrowserPageFooter")
pub fn workspace_view_models__wvm_should_show_browser_page_footer(recalled : Bool, has_browser_page : Bool, folds_discussion_head : Bool, has_attributed_quote : Bool) -> Bool { @workspace_view_models.wvm_should_show_browser_page_footer(recalled, has_browser_page, folds_discussion_head, has_attributed_quote) }
#export_name("wvmIsCoEditTraceEnabled")
pub fn workspace_view_models__wvm_is_co_edit_trace_enabled(recalled : Bool, editing : Bool, is_always_live_surface : Bool, has_card_body : Bool, writing : Bool, has_editor_color : Bool, is_pending_human_co_edit : Bool) -> Bool { @workspace_view_models.wvm_is_co_edit_trace_enabled(recalled, editing, is_always_live_surface, has_card_body, writing, has_editor_color, is_pending_human_co_edit) }
#export_name("wvmShouldShowFullAuthorGutter")
pub fn workspace_view_models__wvm_should_show_full_author_gutter(compact_layout : Bool, folds_discussion_head : Bool, hide_author_gutter : Bool, recalled : Bool, has_work_activity : Bool, is_event : Bool, has_author : Bool) -> Bool { @workspace_view_models.wvm_should_show_full_author_gutter(compact_layout, folds_discussion_head, hide_author_gutter, recalled, has_work_activity, is_event, has_author) }
#export_name("wvmPlanTimelineTailState")
pub fn workspace_view_models__wvm_plan_timeline_tail_state(input : @workspace_view_models.WvmTimelineTailStateInput) -> @workspace_view_models.WvmTimelineTailState { @workspace_view_models.wvm_plan_timeline_tail_state(input) }
#export_name("wvmPlanComposeMentionInsert")
pub fn workspace_view_models__wvm_plan_compose_mention_insert(existing_body : String, mention : String) -> @workspace_view_models.WvmComposeInsertResult { @workspace_view_models.wvm_plan_compose_mention_insert(existing_body, mention) }
#export_name("wvmPlanPrefillCommandInsert")
pub fn workspace_view_models__wvm_plan_prefill_command_insert(existing_body : String, command_prefix : String) -> @workspace_view_models.WvmComposeInsertResult { @workspace_view_models.wvm_plan_prefill_command_insert(existing_body, command_prefix) }
#export_name("wvmPlanChannelTailKeydown")
pub fn workspace_view_models__wvm_plan_channel_tail_keydown(default_prevented : Bool, meta_key : Bool, ctrl_key : Bool, alt_key : Bool, is_composing : Bool, key : String, should_ignore_target : Bool) -> String { @workspace_view_models.wvm_plan_channel_tail_keydown(default_prevented, meta_key, ctrl_key, alt_key, is_composing, key, should_ignore_target) }
#export_name("wvmShouldBumpInlinePopoverEditing")
pub fn workspace_view_models__wvm_should_bump_inline_popover_editing(key : String, meta_key : Bool, ctrl_key : Bool, alt_key : Bool, inside_live_editor : Bool) -> Bool { @workspace_view_models.wvm_should_bump_inline_popover_editing(key, meta_key, ctrl_key, alt_key, inside_live_editor) }
#export_name("wvmShouldMinimizeInlinePopoverOnEscape")
pub fn workspace_view_models__wvm_should_minimize_inline_popover_on_escape(key : String, default_prevented : Bool, meta_key : Bool, ctrl_key : Bool, alt_key : Bool, inside_overlay : Bool, inside_live_editor : Bool, live_editor_text : String) -> Bool { @workspace_view_models.wvm_should_minimize_inline_popover_on_escape(key, default_prevented, meta_key, ctrl_key, alt_key, inside_overlay, inside_live_editor, live_editor_text) }
#export_name("wvmPlanStageQuote")
pub fn workspace_view_models__wvm_plan_stage_quote(input : @workspace_view_models.WvmStageQuoteInput) -> @workspace_view_models.WvmStageQuotePlan { @workspace_view_models.wvm_plan_stage_quote(input) }
#export_name("wvmPlanUnstageQuote")
pub fn workspace_view_models__wvm_plan_unstage_quote(input : @workspace_view_models.WvmUnstageQuoteInput) -> @workspace_view_models.WvmUnstageQuotePlan { @workspace_view_models.wvm_plan_unstage_quote(input) }
#export_name("wvmUpdateInlineQuoteFollow")
pub fn workspace_view_models__wvm_update_inline_quote_follow(prev_follow : Bool, is_near_bottom : Bool, current_scroll_top : Double, last_scroll_top : Double, ms_since_user_gesture : Double) -> Bool { @workspace_view_models.wvm_update_inline_quote_follow(prev_follow, is_near_bottom, current_scroll_top, last_scroll_top, ms_since_user_gesture) }
#export_name("wvmPlanInlineHeightReport")
pub fn workspace_view_models__wvm_plan_inline_height_report(natural_height : Int32, last_reported : Int32, has_staged_quote : Bool, follow_quote : Bool, scroll_height : Double, scroll_top : Double, client_height : Double) -> @workspace_view_models.WvmInlineHeightReportPlan { @workspace_view_models.wvm_plan_inline_height_report(natural_height, last_reported, has_staged_quote, follow_quote, scroll_height, scroll_top, client_height) }
#export_name("wvmPlanDraftFirstSaveFailure")
pub fn workspace_view_models__wvm_plan_draft_first_save_failure(has_committed_id : Bool, silent_pending : Bool, has_described_error : Bool, requires_sign_in : Bool, retryable : Bool, first_save_failure : String?) -> @workspace_view_models.WvmFirstSaveFailurePlan { @workspace_view_models.wvm_plan_draft_first_save_failure(has_committed_id, silent_pending, has_described_error, requires_sign_in, retryable, first_save_failure) }
#export_name("wvmPlanChannelMediaIntakeActive")
pub fn workspace_view_models__wvm_plan_channel_media_intake_active(view : String, has_selected_channel : Bool, can_use_selected_channel : Bool, composing_conversation : Bool, timeline_loading : Bool, is_main_draft_channel : Bool, has_current_space : Bool, has_token : Bool, workspace_search_open : Bool, has_deleting_channel : Bool) -> Bool { @workspace_view_models.wvm_plan_channel_media_intake_active(view, has_selected_channel, can_use_selected_channel, composing_conversation, timeline_loading, is_main_draft_channel, has_current_space, has_token, workspace_search_open, has_deleting_channel) }
#export_name("wvmResolveBoundTailTargetChannel")
pub fn workspace_view_models__wvm_resolve_bound_tail_target_channel(mapped_channel_id : String?, created_channel_id : String?, selected_channel_id : String?) -> String? { @workspace_view_models.wvm_resolve_bound_tail_target_channel(mapped_channel_id, created_channel_id, selected_channel_id) }
#export_name("wvmPlanInlineOutboxChange")
pub fn workspace_view_models__wvm_plan_inline_outbox_change(full_body : String, has_bound_channel : Bool, has_current_space_id : Bool) -> String { @workspace_view_models.wvm_plan_inline_outbox_change(full_body, has_bound_channel, has_current_space_id) }
#export_name("wvmShouldSuppressInlineTailPresence")
pub fn workspace_view_models__wvm_should_suppress_inline_tail_presence(is_inline_popover : Bool, inline_engaged : Bool, has_staged_lead_markdown : Bool, has_bound_block_id : Bool) -> Bool { @workspace_view_models.wvm_should_suppress_inline_tail_presence(is_inline_popover, inline_engaged, has_staged_lead_markdown, has_bound_block_id) }
#export_name("wvmPlanDropFilesRoute")
pub fn workspace_view_models__wvm_plan_drop_files_route(is_main_draft_channel : Bool, has_selected_channel : Bool, has_target_block_id : Bool) -> String { @workspace_view_models.wvm_plan_drop_files_route(is_main_draft_channel, has_selected_channel, has_target_block_id) }
#export_name("wvmDeriveTimelineLoadingState")
pub fn workspace_view_models__wvm_derive_timeline_loading_state(awaiting_opening_memory : Bool, resolving_conversation : Bool, loading_workspace : Bool, has_selected_channel : Bool, has_selected_channel_id : Bool, timeline_length : Int32, renderable_history_length : Int32, has_thread_root_message : Bool, channel_count : Int32, catalog_pending : Bool, has_history_error : Bool, loading_history : Bool, history_render_authorized : Bool, is_mobile_viewport : Bool, is_companion : Bool, view : String, has_active_surface_channel : Bool, show_space_agent_setup : Bool, show_space_first_task : Bool) -> @workspace_view_models.WvmTimelineLoadingState { @workspace_view_models.wvm_derive_timeline_loading_state(awaiting_opening_memory, resolving_conversation, loading_workspace, has_selected_channel, has_selected_channel_id, timeline_length, renderable_history_length, has_thread_root_message, channel_count, catalog_pending, has_history_error, loading_history, history_render_authorized, is_mobile_viewport, is_companion, view, has_active_surface_channel, show_space_agent_setup, show_space_first_task) }
#export_name("wvmPlanCompanionState")
pub fn workspace_view_models__wvm_plan_companion_state(input : @workspace_view_models.WvmCompanionStateInput) -> @workspace_view_models.WvmCompanionState { @workspace_view_models.wvm_plan_companion_state(input) }
#export_name("wvmDeriveActiveNavMeta")
pub fn workspace_view_models__wvm_derive_active_nav_meta(input : @workspace_view_models.WvmActiveNavMetaInput) -> @workspace_view_models.WvmActiveNavMeta { @workspace_view_models.wvm_derive_active_nav_meta(input) }
#export_name("wvmIsNavRouteSettled")
pub fn workspace_view_models__wvm_is_nav_route_settled(input : @workspace_view_models.WvmNavRouteSettledInput) -> Bool { @workspace_view_models.wvm_is_nav_route_settled(input) }
#export_name("wvmPlanMobileDockState")
pub fn workspace_view_models__wvm_plan_mobile_dock_state(input : @workspace_view_models.WvmMobileDockStateInput) -> @workspace_view_models.WvmMobileDockState { @workspace_view_models.wvm_plan_mobile_dock_state(input) }
#export_name("wvmPlanChangeDockTab")
pub fn workspace_view_models__wvm_plan_change_dock_tab(input : @workspace_view_models.WvmChangeDockTabInput) -> @workspace_view_models.WvmChangeDockTabPlan { @workspace_view_models.wvm_plan_change_dock_tab(input) }
#export_name("wvmPlanLeavePageAction")
pub fn workspace_view_models__wvm_plan_leave_page_action(selected_page_id : String?, page_from_overview : String?, is_mobile_viewport : Bool, overview_page_id : String) -> String { @workspace_view_models.wvm_plan_leave_page_action(selected_page_id, page_from_overview, is_mobile_viewport, overview_page_id) }
#export_name("wvmPlanMobileBackAction")
pub fn workspace_view_models__wvm_plan_mobile_back_action(input : @workspace_view_models.WvmMobileBackActionInput) -> String { @workspace_view_models.wvm_plan_mobile_back_action(input) }
#export_name("wvmResolveOpenedPageBar")
pub fn workspace_view_models__wvm_resolve_opened_page_bar(phone_page_open : Bool, selected_page_id : String?, selected_page_title : String?, phone_page_conversation : Bool, page_from_overview : String?, overview_page_id : String, overview_title : String, dream_page_id : String, dream_title : String) -> @workspace_view_models.WvmOpenedPageBarModel? { @workspace_view_models.wvm_resolve_opened_page_bar(phone_page_open, selected_page_id, selected_page_title, phone_page_conversation, page_from_overview, overview_page_id, overview_title, dream_page_id, dream_title) }
#export_name("wvmPlanSpaceOnboardingVisibility")
pub fn workspace_view_models__wvm_plan_space_onboarding_visibility(input : @workspace_view_models.WvmOnboardingVisibilityInput) -> @workspace_view_models.WvmOnboardingVisibility { @workspace_view_models.wvm_plan_space_onboarding_visibility(input) }
#export_name("wvmPlanVoiceActiveSurface")
pub fn workspace_view_models__wvm_plan_voice_active_surface(input : @workspace_view_models.WvmVoiceActiveSurfaceInput) -> @workspace_view_models.WvmVoiceActiveSurface { @workspace_view_models.wvm_plan_voice_active_surface(input) }
#export_name("wvmDeriveOverviewRegRow")
pub fn workspace_view_models__wvm_derive_overview_reg_row(input : @workspace_view_models.WvmOverviewRegInput) -> @workspace_view_models.WvmOverviewRegDerived { @workspace_view_models.wvm_derive_overview_reg_row(input) }
#export_name("wvmBuildIssueReportClientLabel")
pub fn workspace_view_models__wvm_build_issue_report_client_label(has_desktop_bridge : Bool, bridge_client : String?, context_platform : String?, bridge_platform : String?, context_version : String?, web_build_id : String) -> String { @workspace_view_models.wvm_build_issue_report_client_label(has_desktop_bridge, bridge_client, context_platform, bridge_platform, context_version, web_build_id) }
#export_name("wvmBuildInlineMentionCandidates")
pub fn workspace_view_models__wvm_build_inline_mention_candidates(agents : FixedArray[@workspace_view_models.WvmMentionAgentInput], members : FixedArray[@workspace_view_models.WvmMentionMemberInput]) -> FixedArray[@workspace_view_models.WvmMentionCandidate] { @workspace_view_models.wvm_build_inline_mention_candidates(agents, members) }
#export_name("wvmCollectOwnWebPages")
pub fn workspace_view_models__wvm_collect_own_web_pages(items : FixedArray[@workspace_view_models.WvmOwnWebPageInput], max_count : Int32) -> FixedArray[@workspace_view_models.WvmOwnWebPageItem] { @workspace_view_models.wvm_collect_own_web_pages(items, max_count) }
#export_name("wvmPlanConversationSurfaceLayout")
pub fn workspace_view_models__wvm_plan_conversation_surface_layout(input : @workspace_view_models.WvmConversationSurfaceLayoutInput) -> @workspace_view_models.WvmConversationSurfaceLayout { @workspace_view_models.wvm_plan_conversation_surface_layout(input) }
#export_name("wvmPlanChannelPermissions")
pub fn workspace_view_models__wvm_plan_channel_permissions(input : @workspace_view_models.WvmChannelPermissionsInput) -> @workspace_view_models.WvmChannelPermissions { @workspace_view_models.wvm_plan_channel_permissions(input) }
#export_name("wvmIsNewFlowShortcut")
pub fn workspace_view_models__wvm_is_new_flow_shortcut(default_prevented : Bool, is_composing : Bool, meta_key : Bool, ctrl_key : Bool, shift_key : Bool, alt_key : Bool, key : String) -> Bool { @workspace_view_models.wvm_is_new_flow_shortcut(default_prevented, is_composing, meta_key, ctrl_key, shift_key, alt_key, key) }
#export_name("wvmPlanEditorPreloadSchedule")
pub fn workspace_view_models__wvm_plan_editor_preload_schedule(composing_conversation : Bool, startup_background_ready : Bool, has_selected_channel_id : Bool, timeline_loading : Bool, is_mobile_viewport : Bool) -> @workspace_view_models.WvmEditorPreloadSchedule { @workspace_view_models.wvm_plan_editor_preload_schedule(composing_conversation, startup_background_ready, has_selected_channel_id, timeline_loading, is_mobile_viewport) }
#export_name("wvmPlanStartupReportDelayMs")
pub fn workspace_view_models__wvm_plan_startup_report_delay_ms(has_selected_channel_id : Bool, resolving_conversation : Bool, timeline_loading : Bool, has_history_error : Bool, settle_ms : Int32) -> Int32 { @workspace_view_models.wvm_plan_startup_report_delay_ms(has_selected_channel_id, resolving_conversation, timeline_loading, has_history_error, settle_ms) }
#export_name("wvmResolveIosNativeActiveView")
pub fn workspace_view_models__wvm_resolve_ios_native_active_view(pending_view : String?, is_mobile_viewport : Bool, view : String, selected_page_id : String?, overview_page_id : String, is_fleet_view : Bool) -> String { @workspace_view_models.wvm_resolve_ios_native_active_view(pending_view, is_mobile_viewport, view, selected_page_id, overview_page_id, is_fleet_view) }
#export_name("wvmShouldOfferCreateForView")
pub fn workspace_view_models__wvm_should_offer_create_for_view(target_view : String, can_create_channel : Bool) -> Bool { @workspace_view_models.wvm_should_offer_create_for_view(target_view, can_create_channel) }
#export_name("wvmDeriveCatalogLoadState")
pub fn workspace_view_models__wvm_derive_catalog_load_state(has_token : Bool, has_current_space_id : Bool, loading_workspace : Bool, startup_root_loaded : Bool, has_startup_root_error : Bool) -> @workspace_view_models.WvmCatalogLoadState { @workspace_view_models.wvm_derive_catalog_load_state(has_token, has_current_space_id, loading_workspace, startup_root_loaded, has_startup_root_error) }
#export_name("wvmDeriveHarnessSetupFlags")
pub fn workspace_view_models__wvm_derive_harness_setup_flags(has_token : Bool, loading_workspace : Bool, registration_success : Bool, installed_enabling_all : Bool, bringing_local : Bool, has_installed_error : Bool, installed_candidate_count : Int32) -> @workspace_view_models.WvmHarnessSetupFlags { @workspace_view_models.wvm_derive_harness_setup_flags(has_token, loading_workspace, registration_success, installed_enabling_all, bringing_local, has_installed_error, installed_candidate_count) }
#export_name("wvmIsWorkspaceAppPath")
pub fn workspace_view_models__wvm_is_workspace_app_path(pathname : String) -> Bool { @workspace_view_models.wvm_is_workspace_app_path(pathname) }
#export_name("wvmHasPageSectionFocus")
pub fn workspace_view_models__wvm_has_page_section_focus(block_id : String?, has_from : Bool, focus_text_count : Int32, has_initial_mode : Bool) -> Bool { @workspace_view_models.wvm_has_page_section_focus(block_id, has_from, focus_text_count, has_initial_mode) }
#export_name("wvmResolveToolSurfaceViews")
pub fn workspace_view_models__wvm_resolve_tool_surface_views(view : String, dock_tab : String, is_fleet : Bool) -> FixedArray[String] { @workspace_view_models.wvm_resolve_tool_surface_views(view, dock_tab, is_fleet) }
#export_name("wvmChannelActivityAt")
pub fn workspace_view_models__wvm_channel_activity_at(input : @workspace_view_models.WvmChannelActivityInput) -> String? { @workspace_view_models.wvm_channel_activity_at(input) }
#export_name("wvmPartitionChannelListSections")
pub fn workspace_view_models__wvm_partition_channel_list_sections(channels : FixedArray[@workspace_view_models.WvmSidebarSectionChannelInput], needs_you_label : String, recent_label : String) -> FixedArray[@workspace_view_models.WvmSidebarSectionBucket] { @workspace_view_models.wvm_partition_channel_list_sections(channels, needs_you_label, recent_label) }
#export_name("wvmSliceDirectSectionCounts")
pub fn workspace_view_models__wvm_slice_direct_section_counts(section_counts : FixedArray[Int32], max_rows : Int32) -> FixedArray[Int32] { @workspace_view_models.wvm_slice_direct_section_counts(section_counts, max_rows) }
#export_name("wvmDeriveSidebarViewState")
pub fn workspace_view_models__wvm_derive_sidebar_view_state(input : @workspace_view_models.WvmSidebarViewStateInput) -> @workspace_view_models.WvmSidebarViewState { @workspace_view_models.wvm_derive_sidebar_view_state(input) }
#export_name("wvmClampChannelContextMenuPoint")
pub fn workspace_view_models__wvm_clamp_channel_context_menu_point(input : @workspace_view_models.WvmContextMenuPositionInput) -> @workspace_view_models.WvmContextMenuPoint { @workspace_view_models.wvm_clamp_channel_context_menu_point(input) }
#export_name("wvmBuildChannelContextMenuModel")
pub fn workspace_view_models__wvm_build_channel_context_menu_model(channel_title : String, waits_on_reader : Bool, copy_state : String) -> @workspace_view_models.WvmChannelContextMenuModel { @workspace_view_models.wvm_build_channel_context_menu_model(channel_title, waits_on_reader, copy_state) }
#export_name("wvmBuildCreateButtonTitle")
pub fn workspace_view_models__wvm_build_create_button_title(label : String, shortcut_label : String?) -> String { @workspace_view_models.wvm_build_create_button_title(label, shortcut_label) }
#export_name("wvmBuildSpaceSwitcherViewModel")
pub fn workspace_view_models__wvm_build_space_switcher_view_model(spaces : FixedArray[@workspace_view_models.WvmSpaceSwitcherInputItem], current_space_id : String?, renaming_space_id : String?, has_open_in_own_window : Bool, is_mac_platform : Bool) -> @workspace_view_models.WvmSpaceSwitcherViewModel { @workspace_view_models.wvm_build_space_switcher_view_model(spaces, current_space_id, renaming_space_id, has_open_in_own_window, is_mac_platform) }
#export_name("wvmValidateSpaceRename")
pub fn workspace_view_models__wvm_validate_space_rename(has_current_space : Bool, current_name : String, draft_name : String, renaming_current_space : Bool) -> @workspace_view_models.WvmSpaceRenameValidation { @workspace_view_models.wvm_validate_space_rename(has_current_space, current_name, draft_name, renaming_current_space) }
#export_name("wvmPlanSpaceRowClickAction")
pub fn workspace_view_models__wvm_plan_space_row_click_action(has_open_in_own_window : Bool, meta_key : Bool, ctrl_key : Bool) -> String { @workspace_view_models.wvm_plan_space_row_click_action(has_open_in_own_window, meta_key, ctrl_key) }
#export_name("wvmBuildChannelSecondLineModel")
pub fn workspace_view_models__wvm_build_channel_second_line_model(attention_count : Int32, has_mention : Bool, badge_count : Int32, human_member_count : Int32, avatar_item_count : Int32) -> @workspace_view_models.WvmChannelSecondLineModel { @workspace_view_models.wvm_build_channel_second_line_model(attention_count, has_mention, badge_count, human_member_count, avatar_item_count) }
#export_name("wvmBuildChannelNavItemModel")
pub fn workspace_view_models__wvm_build_channel_nav_item_model(input : @workspace_view_models.WvmChannelNavItemInput) -> @workspace_view_models.WvmChannelNavItemModel { @workspace_view_models.wvm_build_channel_nav_item_model(input) }
#export_name("wvmMobilePointerExceededTolerance")
pub fn workspace_view_models__wvm_mobile_pointer_exceeded_tolerance(dx : Double, dy : Double, tolerance : Double) -> Bool { @workspace_view_models.wvm_mobile_pointer_exceeded_tolerance(dx, dy, tolerance) }
#export_name("wvmClassifyMobileRowKeydown")
pub fn workspace_view_models__wvm_classify_mobile_row_keydown(key : String, shift_key : Bool, inside_action : Bool) -> String { @workspace_view_models.wvm_classify_mobile_row_keydown(key, shift_key, inside_action) }
#export_name("wvmBuildMobileInlineActionsModel")
pub fn workspace_view_models__wvm_build_mobile_inline_actions_model(channel_title : String, pinned : Bool, has_mark_done : Bool, copy_state : String) -> @workspace_view_models.WvmMobileInlineActionsModel { @workspace_view_models.wvm_build_mobile_inline_actions_model(channel_title, pinned, has_mark_done, copy_state) }
#export_name("wvmShouldShowMobileChannelSkeleton")
pub fn workspace_view_models__wvm_should_show_mobile_channel_skeleton(painted_confirmed : Bool, conversation_count : Int32, page_loading : Bool, pins_ready : Bool) -> Bool { @workspace_view_models.wvm_should_show_mobile_channel_skeleton(painted_confirmed, conversation_count, page_loading, pins_ready) }
#export_name("wvmResolveMobileRowBadgeCount")
pub fn workspace_view_models__wvm_resolve_mobile_row_badge_count(same_channel : Bool, has_baseline_ready : Bool, listed_badge_count : Int32, computed_unread : Int32, attention_unread : Int32) -> Int32 { @workspace_view_models.wvm_resolve_mobile_row_badge_count(same_channel, has_baseline_ready, listed_badge_count, computed_unread, attention_unread) }
#export_name("wvmShouldStartLongPress")
pub fn workspace_view_models__wvm_should_start_long_press(is_primary : Bool, pointer_type : String, button : Int32) -> Bool { @workspace_view_models.wvm_should_start_long_press(is_primary, pointer_type, button) }
#export_name("wvmBuildMobileRowModel")
pub fn workspace_view_models__wvm_build_mobile_row_model(channel_title : String, has_mention : Bool) -> @workspace_view_models.WvmMobileRowModel { @workspace_view_models.wvm_build_mobile_row_model(channel_title, has_mention) }
#export_name("wvmDeriveMobileChannelListState")
pub fn workspace_view_models__wvm_derive_mobile_channel_list_state(input : @workspace_view_models.WvmMobileChannelListStateInput) -> @workspace_view_models.WvmMobileChannelListState { @workspace_view_models.wvm_derive_mobile_channel_list_state(input) }
#export_name("wvmPlanStartupShellLayout")
pub fn workspace_view_models__wvm_plan_startup_shell_layout(input : @workspace_view_models.WvmStartupShellLayoutInput) -> @workspace_view_models.WvmStartupShellLayout { @workspace_view_models.wvm_plan_startup_shell_layout(input) }
