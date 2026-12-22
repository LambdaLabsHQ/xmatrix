#export_name("buildAgentTraceResult")
pub fn dashboard_models__build_agent_trace_result(events : FixedArray[@dashboard_models.MbtRawTraceEvent], has_trace_order : Bool) -> @dashboard_models.MbtTraceBuildResult { @dashboard_models.build_agent_trace_result(events, has_trace_order) }
#export_name("buildChannelMessageTraceStream")
pub fn dashboard_models__build_channel_message_trace_stream(messages : FixedArray[@dashboard_models.MbtChannelTraceMessage], target : @dashboard_models.MbtTraceTarget, has_since : Bool, since_ms : Double) -> String { @dashboard_models.build_channel_message_trace_stream(messages, target, has_since, since_ms) }
#export_name("buildTraceStatusFallback")
pub fn dashboard_models__build_trace_status_fallback(status : String, activity : String) -> String { @dashboard_models.build_trace_status_fallback(status, activity) }
#export_name("capFilterTimelineForAttention")
pub fn dashboard_models__cap_filter_timeline_for_attention(items : FixedArray[@dashboard_models.MbtTimelineFilterItem], hosted_threads : FixedArray[@dashboard_models.MbtHostedThreadInput], hosted_message_ids : FixedArray[String]) -> @dashboard_models.MbtFilterTimelineResult { @dashboard_models.cap_filter_timeline_for_attention(items, hosted_threads, hosted_message_ids) }
#export_name("capIndexTimelineHosts")
pub fn dashboard_models__cap_index_timeline_hosts(rows : FixedArray[@dashboard_models.MbtHostIndexRowInput]) -> @dashboard_models.MbtHostIndexResult { @dashboard_models.cap_index_timeline_hosts(rows) }
#export_name("capAggregateEvalTraces")
pub fn dashboard_models__cap_aggregate_eval_traces(traces : FixedArray[@dashboard_models.MbtEvalTraceInput], legacy_work : FixedArray[@dashboard_models.MbtPersistedWorkRef]) -> @dashboard_models.MbtEvalTraceAggregationResult { @dashboard_models.cap_aggregate_eval_traces(traces, legacy_work) }
#export_name("capResolveAgentDisplayLabel")
pub fn dashboard_models__cap_resolve_agent_display_label(directory_name : String, online_agent_name : String, online_channel_instance_id : String, online_label : String, record_actor_name : String) -> String { @dashboard_models.cap_resolve_agent_display_label(directory_name, online_agent_name, online_channel_instance_id, online_label, record_actor_name) }
#export_name("capAgentVerbText")
pub fn dashboard_models__cap_agent_verb_text(active : Bool, verb : String, object_text : String, waiting_kind : String, waiting_id : String, current_user_id : String, is_comment_thread : Bool) -> String { @dashboard_models.cap_agent_verb_text(active, verb, object_text, waiting_kind, waiting_id, current_user_id, is_comment_thread) }
#export_name("capPlanVisibleRows")
pub fn dashboard_models__cap_plan_visible_rows(rows : FixedArray[@dashboard_models.MbtVisibleRowInput]) -> FixedArray[@dashboard_models.MbtVisibleRowAction] { @dashboard_models.cap_plan_visible_rows(rows) }
#export_name("capSelectProjectedRowCursors")
pub fn dashboard_models__cap_select_projected_row_cursors(row_id : String, host_row_id : String, inside_fold : Bool) -> Bool { @dashboard_models.cap_select_projected_row_cursors(row_id, host_row_id, inside_fold) }
#export_name("capResolveBlockCursorAssignment")
pub fn dashboard_models__cap_resolve_block_cursor_assignment(agent_slots : FixedArray[@dashboard_models.MbtBlockCursorSlotInput], human_reading_flags : FixedArray[Bool], row_writing : Bool, row_sender_instance_id : String) -> @dashboard_models.MbtBlockCursorAssignmentPlan { @dashboard_models.cap_resolve_block_cursor_assignment(agent_slots, human_reading_flags, row_writing, row_sender_instance_id) }
#export_name("carParseLegacyGitHubCiAlertBody")
pub fn dashboard_models__car_parse_legacy_github_ci_alert_body(body : String) -> @dashboard_models.MbtGitHubCiAlertFact? { @dashboard_models.car_parse_legacy_github_ci_alert_body(body) }
#export_name("carWorkflowRunIdKeyFromUrl")
pub fn dashboard_models__car_workflow_run_id_key_from_url(url : String) -> String { @dashboard_models.car_workflow_run_id_key_from_url(url) }
#export_name("carActorKey")
pub fn dashboard_models__car_actor_key(sender_id : String, sender_kind : String, sender_instance_id : String) -> String { @dashboard_models.car_actor_key(sender_id, sender_kind, sender_instance_id) }
#export_name("carSameTurn")
pub fn dashboard_models__car_same_turn(previous : @dashboard_models.MbtTurnCompatItem, item : @dashboard_models.MbtTurnCompatItem) -> Bool { @dashboard_models.car_same_turn(previous, item) }
#export_name("carCollectConnectorReceipts")
pub fn dashboard_models__car_collect_connector_receipts(items : FixedArray[@dashboard_models.MbtReceiptPrepassItem]) -> @dashboard_models.MbtConnectorReceiptPlan { @dashboard_models.car_collect_connector_receipts(items) }
#export_name("carCollectAnchoredReplyTargets")
pub fn dashboard_models__car_collect_anchored_reply_targets(items : FixedArray[@dashboard_models.MbtAnchorScanItem], ignored_indices : FixedArray[Int32]) -> FixedArray[String] { @dashboard_models.car_collect_anchored_reply_targets(items, ignored_indices) }
#export_name("carCollectOwnedNornCards")
pub fn dashboard_models__car_collect_owned_norn_cards(items : FixedArray[@dashboard_models.MbtNornCardScanItem], anchored_ids : FixedArray[String]) -> @dashboard_models.MbtOwnedNornCardPlan { @dashboard_models.car_collect_owned_norn_cards(items, anchored_ids) }
#export_name("carCollectAbsorbedFailureAlerts")
pub fn dashboard_models__car_collect_absorbed_failure_alerts(items : FixedArray[@dashboard_models.MbtAlertScanItem], anchored_ids : FixedArray[String], run_id_keys_per_item : FixedArray[FixedArray[String]]) -> @dashboard_models.MbtFailureAlertPlan { @dashboard_models.car_collect_absorbed_failure_alerts(items, anchored_ids, run_id_keys_per_item) }
#export_name("carPlanConversationPass1")
pub fn dashboard_models__car_plan_conversation_pass1(items : FixedArray[@dashboard_models.MbtPass1Item]) -> @dashboard_models.MbtPass1Plan { @dashboard_models.car_plan_conversation_pass1(items) }
#export_name("carPlanPass2Assembly")
pub fn dashboard_models__car_plan_pass2_assembly(row_count : Int32, decisions : FixedArray[@dashboard_models.MbtTraceDecisionInput]) -> FixedArray[@dashboard_models.MbtPass2OutputSlot] { @dashboard_models.car_plan_pass2_assembly(row_count, decisions) }
#export_name("carCoalesceContiguousAppFacts")
pub fn dashboard_models__car_coalesce_contiguous_app_facts(items : FixedArray[@dashboard_models.MbtAppFactRowInput]) -> FixedArray[@dashboard_models.MbtCoalescedRowGroup] { @dashboard_models.car_coalesce_contiguous_app_facts(items) }
#export_name("carPlanProseAbsorption")
pub fn dashboard_models__car_plan_prose_absorption(rows : FixedArray[@dashboard_models.MbtAbsorptionRowInput]) -> @dashboard_models.MbtAbsorptionPlan { @dashboard_models.car_plan_prose_absorption(rows) }
#export_name("mcMentionToken")
pub fn dashboard_models__mc_mention_token(value : String) -> String { @dashboard_models.mc_mention_token(value) }
#export_name("mcIsComposableAgentMentionName")
pub fn dashboard_models__mc_is_composable_agent_mention_name(value : String) -> Bool { @dashboard_models.mc_is_composable_agent_mention_name(value) }
#export_name("mcConnectorCompletionErrorMessage")
pub fn dashboard_models__mc_connector_completion_error_message(message : String) -> String { @dashboard_models.mc_connector_completion_error_message(message) }
#export_name("mcConnectorCompletionRecovery")
pub fn dashboard_models__mc_connector_completion_recovery(message : String) -> String? { @dashboard_models.mc_connector_completion_recovery(message) }
#export_name("mcLocalMentionContextFromDaemon")
pub fn dashboard_models__mc_local_mention_context_from_daemon(daemons : FixedArray[@dashboard_models.MbtMentionDaemonInput], has_desktop : Bool, desktop_machine_id : String, desktop_host_id : String, desktop_host_name : String) -> @dashboard_models.MbtMentionLocalContext? { @dashboard_models.mc_local_mention_context_from_daemon(daemons, has_desktop, desktop_machine_id, desktop_host_id, desktop_host_name) }
#export_name("mcLastMentionAtIndex")
pub fn dashboard_models__mc_last_mention_at_index(draft : String, cursor : Int32) -> Int32 { @dashboard_models.mc_last_mention_at_index(draft, cursor) }
#export_name("mcBuildActiveMention")
pub fn dashboard_models__mc_build_active_mention(draft : String, cursor : Int32, at : Int32) -> @dashboard_models.MbtActiveMention? { @dashboard_models.mc_build_active_mention(draft, cursor, at) }
#export_name("mcCompleteMention")
pub fn dashboard_models__mc_complete_mention(draft : String, start : Int32, token_end : Int32, mention_text : String, separator : String) -> @dashboard_models.MbtCompleteMentionResult { @dashboard_models.mc_complete_mention(draft, start, token_end, mention_text, separator) }
#export_name("mcFilterMentionCandidates")
pub fn dashboard_models__mc_filter_mention_candidates(candidates : FixedArray[@dashboard_models.MbtFilterCandidateInput], query : String, has_limit : Bool, limit : Int32) -> FixedArray[Int32] { @dashboard_models.mc_filter_mention_candidates(candidates, query, has_limit, limit) }
#export_name("mcGroupedMentionCandidates")
pub fn dashboard_models__mc_grouped_mention_candidates(candidates : FixedArray[@dashboard_models.MbtGroupCandidateInput], limit_per_kind : Int32, expanded_kinds : FixedArray[String], has_open_kinds : Bool, open_kinds : FixedArray[String]) -> FixedArray[@dashboard_models.MbtMentionSectionPlan] { @dashboard_models.mc_grouped_mention_candidates(candidates, limit_per_kind, expanded_kinds, has_open_kinds, open_kinds) }
#export_name("mcParseAppMentions")
pub fn dashboard_models__mc_parse_app_mentions(draft : String, apps : FixedArray[@dashboard_models.MbtAppConnectorInput]) -> FixedArray[@dashboard_models.MbtParsedAppMention] { @dashboard_models.mc_parse_app_mentions(draft, apps) }
#export_name("mcAppCompletionCacheKey")
pub fn dashboard_models__mc_app_completion_cache_key(space_id : String, channel_id : String, provider_id : String, source : String, parent : String) -> String { @dashboard_models.mc_app_completion_cache_key(space_id, channel_id, provider_id, source, parent) }
#export_name("mcAdvertisedInstanceCommands")
pub fn dashboard_models__mc_advertised_instance_commands(raw_commands : FixedArray[@dashboard_models.MbtRawInstanceCommand], has_parameters_field : Bool, param_count : Int32, has_fast_param : Bool) -> FixedArray[@dashboard_models.MbtAdvertisedCommand] { @dashboard_models.mc_advertised_instance_commands(raw_commands, has_parameters_field, param_count, has_fast_param) }
#export_name("mcAgentSupportsGoalCommand")
pub fn dashboard_models__mc_agent_supports_goal_command(agent_type : String, capabilities : FixedArray[String]) -> Bool { @dashboard_models.mc_agent_supports_goal_command(agent_type, capabilities) }
#export_name("mcAgentSupportsGoalControl")
pub fn dashboard_models__mc_agent_supports_goal_control(capabilities : FixedArray[String], control : String) -> Bool { @dashboard_models.mc_agent_supports_goal_control(capabilities, control) }
#export_name("mcInstanceCommandOptions")
pub fn dashboard_models__mc_instance_command_options(agent_type : String, capabilities : FixedArray[String], advertised : FixedArray[@dashboard_models.MbtAdvertisedCommand], schema_nodes : FixedArray[@dashboard_models.MbtSchemaCommandNode], has_models : Bool, has_efforts : Bool) -> FixedArray[@dashboard_models.MbtInstanceCommandOption] { @dashboard_models.mc_instance_command_options(agent_type, capabilities, advertised, schema_nodes, has_models, has_efforts) }
#export_name("mcInstanceEffortOptions")
pub fn dashboard_models__mc_instance_effort_options(sources : FixedArray[@dashboard_models.MbtModelEffortSource]) -> FixedArray[@dashboard_models.MbtEffortOption] { @dashboard_models.mc_instance_effort_options(sources) }
#export_name("mcAgentInstanceMentionLabel")
pub fn dashboard_models__mc_agent_instance_mention_label(agent_name : String, channel_instance_id : String, label : String) -> String { @dashboard_models.mc_agent_instance_mention_label(agent_name, channel_instance_id, label) }
#export_name("mcIsLocalAgentCandidate")
pub fn dashboard_models__mc_is_local_agent_candidate(local_machine_keys : FixedArray[String], has_instance : Bool, instance_machine_id : String, has_agent : Bool, agent_machine_id : String) -> Bool { @dashboard_models.mc_is_local_agent_candidate(local_machine_keys, has_instance, instance_machine_id, has_agent, agent_machine_id) }
#export_name("mcSortChannelTargetIndices")
pub fn dashboard_models__mc_sort_channel_target_indices(items : FixedArray[@dashboard_models.MbtTargetSortItem]) -> FixedArray[Int32] { @dashboard_models.mc_sort_channel_target_indices(items) }
#export_name("mcParseMentionQuery")
pub fn dashboard_models__mc_parse_mention_query(query : String) -> @dashboard_models.MbtMentionQueryParse { @dashboard_models.mc_parse_mention_query(query) }
#export_name("mcResolveAppArgumentStep")
pub fn dashboard_models__mc_resolve_app_argument_step(argument_tail : String, schemas : FixedArray[@dashboard_models.MbtAppArgSchemaStep]) -> @dashboard_models.MbtAppArgResolveResult { @dashboard_models.mc_resolve_app_argument_step(argument_tail, schemas) }
#export_name("wcIsWaitingOnViewer")
pub fn dashboard_models__wc_is_waiting_on_viewer(verb : String, waiting_kind : String, waiting_id : String, current_user_id : String) -> Bool { @dashboard_models.wc_is_waiting_on_viewer(verb, waiting_kind, waiting_id, current_user_id) }
#export_name("wcFormatAction")
pub fn dashboard_models__wc_format_action(verb : String, object_text : String, waiting_kind : String, waiting_id : String, current_user_id : String) -> String { @dashboard_models.wc_format_action(verb, object_text, waiting_kind, waiting_id, current_user_id) }
#export_name("wcIsOpaqueActorId")
pub fn dashboard_models__wc_is_opaque_actor_id(value : String) -> Bool { @dashboard_models.wc_is_opaque_actor_id(value) }
#export_name("wcCleanActorName")
pub fn dashboard_models__wc_clean_actor_name(value : String) -> String? { @dashboard_models.wc_clean_actor_name(value) }
#export_name("wcResolveActorDisplayName")
pub fn dashboard_models__wc_resolve_actor_display_name(resolved_name : String, actor_name : String, actor_id : String, is_user : Bool) -> String { @dashboard_models.wc_resolve_actor_display_name(resolved_name, actor_name, actor_id, is_user) }
#export_name("wcResolveCursorColor")
pub fn dashboard_models__wc_resolve_cursor_color(actor_key : String, actor_name : String) -> String { @dashboard_models.wc_resolve_cursor_color(actor_key, actor_name) }
#export_name("wcAssignCursorColors")
pub fn dashboard_models__wc_assign_cursor_colors(records : FixedArray[@dashboard_models.MbtCursorColorInput]) -> FixedArray[@dashboard_models.MbtCursorColorEntry] { @dashboard_models.wc_assign_cursor_colors(records) }
#export_name("wcMapRawRangeToRendered")
pub fn dashboard_models__wc_map_raw_range_to_rendered(raw_text : String, rendered_text : String, raw_start : Int32, raw_end : Int32) -> @dashboard_models.MbtInkRange { @dashboard_models.wc_map_raw_range_to_rendered(raw_text, rendered_text, raw_start, raw_end) }
#export_name("wcFormatElapsed")
pub fn dashboard_models__wc_format_elapsed(since : Double, now : Double) -> String { @dashboard_models.wc_format_elapsed(since, now) }
#export_name("wcResolveRecentOffscreenActor")
pub fn dashboard_models__wc_resolve_recent_offscreen_actor(input : @dashboard_models.MbtOffscreenActorInput) -> @dashboard_models.MbtResolvedOffscreenActor? { @dashboard_models.wc_resolve_recent_offscreen_actor(input) }
#export_name("wcLayoutOffscreenCursorOffsets")
pub fn dashboard_models__wc_layout_offscreen_cursor_offsets(entries : FixedArray[@dashboard_models.MbtLayoutCursorEntry], available_width : Double, gap : Double) -> @dashboard_models.MbtLayoutCursorResult { @dashboard_models.wc_layout_offscreen_cursor_offsets(entries, available_width, gap) }
#export_name("wcSortOffscreenItems")
pub fn dashboard_models__wc_sort_offscreen_items(items : FixedArray[@dashboard_models.MbtOffscreenSortEntry]) -> FixedArray[Int32] { @dashboard_models.wc_sort_offscreen_items(items) }
#export_name("wcReconcileEvictions")
pub fn dashboard_models__wc_reconcile_evictions(current_evicted : FixedArray[String], has_prev_ids : Bool, prev_ids : FixedArray[String], next_ids : FixedArray[String]) -> @dashboard_models.MbtEvictionReconcileResult { @dashboard_models.wc_reconcile_evictions(current_evicted, has_prev_ids, prev_ids, next_ids) }
