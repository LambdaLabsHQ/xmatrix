#export_name("blockStreamRegistryCreate")
pub fn agent_ports__block_stream_registry_create() -> @agent_ports.BlockStreamRegistry { @agent_ports.block_stream_registry_create() }
#export_name("blockStreamRecordLiveRev")
pub fn agent_ports__block_stream_record_live_rev(reg : @agent_ports.BlockStreamRegistry, block_id : String, live_rev : Int32) -> Unit { @agent_ports.block_stream_record_live_rev(reg, block_id, live_rev) }
#export_name("blockStreamHasActive")
pub fn agent_ports__block_stream_has_active(reg : @agent_ports.BlockStreamRegistry, instance_id : String) -> Bool { @agent_ports.block_stream_has_active(reg, instance_id) }
#export_name("blockStreamPrepareOpen")
pub fn agent_ports__block_stream_prepare_open(reg : @agent_ports.BlockStreamRegistry, instance_id : String, block_id : String, mode : String, now_ms : Double) -> @agent_ports.MbtBlockStreamOpenPrep { @agent_ports.block_stream_prepare_open(reg, instance_id, block_id, mode, now_ms) }
#export_name("blockStreamCommitOpen")
pub fn agent_ports__block_stream_commit_open(reg : @agent_ports.BlockStreamRegistry, input : @agent_ports.MbtBlockStreamOpenCommitInput) -> Unit { @agent_ports.block_stream_commit_open(reg, input) }
#export_name("blockStreamHandleDeltaResult")
pub fn agent_ports__block_stream_handle_delta_result(reg : @agent_ports.BlockStreamRegistry, input : @agent_ports.MbtBlockStreamDeltaInput) -> @agent_ports.MbtBlockStreamDeltaEffect { @agent_ports.block_stream_handle_delta_result(reg, input) }
#export_name("blockStreamCommitDeltaReopen")
pub fn agent_ports__block_stream_commit_delta_reopen(reg : @agent_ports.BlockStreamRegistry, instance_id : String, block_id : String, next_text : String, seq : Int32, has_live_rev : Bool, live_rev : Int32, min_live_rev : Int32) -> Unit { @agent_ports.block_stream_commit_delta_reopen(reg, instance_id, block_id, next_text, seq, has_live_rev, live_rev, min_live_rev) }
#export_name("blockStreamCheckCloseGuards")
pub fn agent_ports__block_stream_check_close_guards(has_final_body : Bool, has_raw_say_marker : Bool, launch_is_true : Bool, summon_mention_count : Int32) -> @agent_ports.MbtBlockStreamCloseGuard { @agent_ports.block_stream_check_close_guards(has_final_body, has_raw_say_marker, launch_is_true, summon_mention_count) }
#export_name("blockStreamPrepareCloseRecovery")
pub fn agent_ports__block_stream_prepare_close_recovery(reg : @agent_ports.BlockStreamRegistry, instance_id : String, block_id : String, channel_id : String, res_ok : Bool, res_code : String, has_final_body : Bool, final_body : String, max_body_bytes : Int32) -> @agent_ports.MbtBlockStreamCloseRecovery { @agent_ports.block_stream_prepare_close_recovery(reg, instance_id, block_id, channel_id, res_ok, res_code, has_final_body, final_body, max_body_bytes) }
#export_name("blockStreamUntrack")
pub fn agent_ports__block_stream_untrack(reg : @agent_ports.BlockStreamRegistry, instance_id : String, block_id : String) -> Bool { @agent_ports.block_stream_untrack(reg, instance_id, block_id) }
#export_name("blockStreamFinishClose")
pub fn agent_ports__block_stream_finish_close(reg : @agent_ports.BlockStreamRegistry, instance_id : String, block_id : String, ok : Bool, code : String, has_state_frame : Bool, state_frame_live_rev : Int32) -> @agent_ports.MbtBlockStreamCloseFinish { @agent_ports.block_stream_finish_close(reg, instance_id, block_id, ok, code, has_state_frame, state_frame_live_rev) }
#export_name("blockStreamTakeAllForInstance")
pub fn agent_ports__block_stream_take_all_for_instance(reg : @agent_ports.BlockStreamRegistry, instance_id : String) -> FixedArray[@agent_ports.MbtTrackedStreamRef] { @agent_ports.block_stream_take_all_for_instance(reg, instance_id) }
#export_name("buildBlockStreamResultJson")
pub fn agent_ports__build_block_stream_result_json(input : @agent_ports.MbtBlockStreamResultInput) -> String { @agent_ports.build_block_stream_result_json(input) }
#export_name("agentStreamAuthorLabel")
pub fn agent_ports__agent_stream_author_label(agent_name : String, channel_instance_id : String) -> String { @agent_ports.agent_stream_author_label(agent_name, channel_instance_id) }
#export_name("buildAgentStreamSenderJson")
pub fn agent_ports__build_agent_stream_sender_json(agent_id : String, agent_name : String, owner_user_id : String, instance_id : String, channel_instance_id : String, git_branch : String, model : String, effort : String) -> String { @agent_ports.build_agent_stream_sender_json(agent_id, agent_name, owner_user_id, instance_id, channel_instance_id, git_branch, model, effort) }
#export_name("liveOutputCreate")
pub fn agent_ports__live_output_create() -> @agent_ports.LiveOutputEngine { @agent_ports.live_output_create() }
#export_name("liveOutputForgetBlockState")
pub fn agent_ports__live_output_forget_block_state(engine : @agent_ports.LiveOutputEngine, channel_id : String, block_id : String) -> Bool { @agent_ports.live_output_forget_block_state(engine, channel_id, block_id) }
#export_name("liveOutputProbeBlockState")
pub fn agent_ports__live_output_probe_block_state(engine : @agent_ports.LiveOutputEngine, channel_id : String, block_id : String) -> @agent_ports.MbtBlockStateProbe { @agent_ports.live_output_probe_block_state(engine, channel_id, block_id) }
#export_name("liveOutputApplyBlockStateJson")
pub fn agent_ports__live_output_apply_block_state_json(engine : @agent_ports.LiveOutputEngine, watches : @agent_ports.LiveWatchesEngine, frame_json : String, merge_action : String, had_visible_text : Bool, now_ms : Double, extra_recipients : FixedArray[String]) -> @agent_ports.MbtBlockStatePublishEffect { @agent_ports.live_output_apply_block_state_json(engine, watches, frame_json, merge_action, had_visible_text, now_ms, extra_recipients) }
#export_name("liveOutputBlockStateSnapshotsJson")
pub fn agent_ports__live_output_block_state_snapshots_json(engine : @agent_ports.LiveOutputEngine, channel_id : String) -> FixedArray[String] { @agent_ports.live_output_block_state_snapshots_json(engine, channel_id) }
#export_name("liveOutputActiveHumanPresenceJson")
pub fn agent_ports__live_output_active_human_presence_json(engine : @agent_ports.LiveOutputEngine, channel_id : String, now_ms : Double) -> FixedArray[String] { @agent_ports.live_output_active_human_presence_json(engine, channel_id, now_ms) }
#export_name("liveOutputListDraftsForExpiry")
pub fn agent_ports__live_output_list_drafts_for_expiry(engine : @agent_ports.LiveOutputEngine, channel_id : String) -> FixedArray[@agent_ports.MbtDraftExpiryProbe] { @agent_ports.live_output_list_drafts_for_expiry(engine, channel_id) }
#export_name("liveOutputActiveDraftsJson")
pub fn agent_ports__live_output_active_drafts_json(engine : @agent_ports.LiveOutputEngine, channel_id : String, expired_keys : FixedArray[String]) -> FixedArray[String] { @agent_ports.live_output_active_drafts_json(engine, channel_id, expired_keys) }
#export_name("liveOutputActiveHumanEditingBlockIds")
pub fn agent_ports__live_output_active_human_editing_block_ids(engine : @agent_ports.LiveOutputEngine, channel_id : String, now_ms : Double, expired_draft_keys : FixedArray[String]) -> FixedArray[String] { @agent_ports.live_output_active_human_editing_block_ids(engine, channel_id, now_ms, expired_draft_keys) }
#export_name("liveOutputProbePrevHumanPresence")
pub fn agent_ports__live_output_probe_prev_human_presence(engine : @agent_ports.LiveOutputEngine, channel_id : String, actor_key : String) -> @agent_ports.MbtPrevHumanPresenceProbe { @agent_ports.live_output_probe_prev_human_presence(engine, channel_id, actor_key) }
#export_name("liveOutputApplyHumanPresenceJson")
pub fn agent_ports__live_output_apply_human_presence_json(engine : @agent_ports.LiveOutputEngine, watches : @agent_ports.LiveWatchesEngine, source_json : String, input_json : String, actor_key : String, resolved_since : Double, ttl_ms : Double, now_ms : Double, extra_recipients : FixedArray[String]) -> @agent_ports.MbtHumanPresenceApplyEffect { @agent_ports.live_output_apply_human_presence_json(engine, watches, source_json, input_json, actor_key, resolved_since, ttl_ms, now_ms, extra_recipients) }
#export_name("liveOutputApplyHumanDraftJson")
pub fn agent_ports__live_output_apply_human_draft_json(engine : @agent_ports.LiveOutputEngine, watches : @agent_ports.LiveWatchesEngine, source_json : String, input_json : String, draft_key : String, ttl_ms : Double, now_ms : Double, expired_draft_keys : FixedArray[String], extra_recipients : FixedArray[String]) -> @agent_ports.MbtHumanDraftApplyEffect { @agent_ports.live_output_apply_human_draft_json(engine, watches, source_json, input_json, draft_key, ttl_ms, now_ms, expired_draft_keys, extra_recipients) }
#export_name("liveOutputClearHumanDrafts")
pub fn agent_ports__live_output_clear_human_drafts(engine : @agent_ports.LiveOutputEngine, user_id : String, now_ms : Double) -> FixedArray[@agent_ports.MbtClearedChannelDrafts] { @agent_ports.live_output_clear_human_drafts(engine, user_id, now_ms) }
#export_name("liveOutputClearHumanDraftForCommit")
pub fn agent_ports__live_output_clear_human_draft_for_commit(engine : @agent_ports.LiveOutputEngine, watches : @agent_ports.LiveWatchesEngine, channel_id : String, user_id : String, mode : String, block_id : String, after_block_id : String, under_block_id : String, now_ms : Double, extra_recipients : FixedArray[String]) -> @agent_ports.MbtCommitDraftClearEffect { @agent_ports.live_output_clear_human_draft_for_commit(engine, watches, channel_id, user_id, mode, block_id, after_block_id, under_block_id, now_ms, extra_recipients) }
#export_name("liveOutputShouldReleaseEditing")
pub fn agent_ports__live_output_should_release_editing(engine : @agent_ports.LiveOutputEngine, channel_id : String, user_id : String, actor_key : String, block_id : String, expired_draft_keys : FixedArray[String]) -> Bool { @agent_ports.live_output_should_release_editing(engine, channel_id, user_id, actor_key, block_id, expired_draft_keys) }
#export_name("liveOutputSetAgentHostChannel")
pub fn agent_ports__live_output_set_agent_host_channel(engine : @agent_ports.LiveOutputEngine, instance_id : String, channel_id : String) -> Unit { @agent_ports.live_output_set_agent_host_channel(engine, instance_id, channel_id) }
#export_name("liveOutputGetAgentHostChannel")
pub fn agent_ports__live_output_get_agent_host_channel(engine : @agent_ports.LiveOutputEngine, instance_id : String) -> String { @agent_ports.live_output_get_agent_host_channel(engine, instance_id) }
#export_name("liveOutputSyncAgentLocus")
pub fn agent_ports__live_output_sync_agent_locus(engine : @agent_ports.LiveOutputEngine, instance_id : String, has_locus : Bool, container_kind : String, container_id : String, block_id : String, has_char_offset : Bool, char_offset : Int32, has_char_end : Bool, char_end : Int32) -> Unit { @agent_ports.live_output_sync_agent_locus(engine, instance_id, has_locus, container_kind, container_id, block_id, has_char_offset, char_offset, has_char_end, char_end) }
#export_name("liveOutputGetAgentAnchor")
pub fn agent_ports__live_output_get_agent_anchor(engine : @agent_ports.LiveOutputEngine, instance_id : String, filter_channel_id : String) -> @agent_ports.MbtAgentAnchorView { @agent_ports.live_output_get_agent_anchor(engine, instance_id, filter_channel_id) }
#export_name("liveOutputRouteAttentionEventJson")
pub fn agent_ports__live_output_route_attention_event_json(engine : @agent_ports.LiveOutputEngine, watches : @agent_ports.LiveWatchesEngine, instance_id : String, event_json : String, has_latest : Bool, now_ms : Double, extra_recipients : FixedArray[String]) -> @agent_ports.MbtAttentionRouteEffect { @agent_ports.live_output_route_attention_event_json(engine, watches, instance_id, event_json, has_latest, now_ms, extra_recipients) }
#export_name("liveOutputPrePlanFrameJson")
pub fn agent_ports__live_output_pre_plan_frame_json(engine : @agent_ports.LiveOutputEngine, source_json : String, frame_json : String, prev_locus_json : String) -> @agent_ports.MbtLiveFramePrePlan { @agent_ports.live_output_pre_plan_frame_json(engine, source_json, frame_json, prev_locus_json) }
#export_name("liveOutputSanitizeFrameJson")
pub fn agent_ports__live_output_sanitize_frame_json(engine : @agent_ports.LiveOutputEngine, source_json : String, frame_json : String, pre : @agent_ports.MbtLiveFramePrePlan, target_mode : String, prev_verb : String) -> @agent_ports.MbtLiveFrameSanitized { @agent_ports.live_output_sanitize_frame_json(engine, source_json, frame_json, pre, target_mode, prev_verb) }
#export_name("liveOutputBuildFrameAttention")
pub fn agent_ports__live_output_build_frame_attention(preserve_waiting : Bool, prev_same_channel : Bool, prev_verb : String, channel_id : String, sanitized : @agent_ports.MbtLiveFrameSanitized, derived_json : String, now_ms : Double) -> @agent_ports.MbtLiveFrameAttentionDecision { @agent_ports.live_output_build_frame_attention(preserve_waiting, prev_same_channel, prev_verb, channel_id, sanitized, derived_json, now_ms) }
#export_name("liveOutputBuildInstanceLiveJson")
pub fn agent_ports__live_output_build_instance_live_json(effective_frame_json : String, instance_id : String, actor_name : String, has_current_verb : Bool, current_verb : String, current_since : Double) -> String { @agent_ports.live_output_build_instance_live_json(effective_frame_json, instance_id, actor_name, has_current_verb, current_verb, current_since) }
#export_name("liveOutputPlanSeedResting")
pub fn agent_ports__live_output_plan_seed_resting(engine : @agent_ports.LiveOutputEngine, instance_id : String, channel_id : String, actor_name : String, default_block_id : String, has_existing_stream : Bool, now_ms : Double) -> @agent_ports.MbtAgentRestPlan { @agent_ports.live_output_plan_seed_resting(engine, instance_id, channel_id, actor_name, default_block_id, has_existing_stream, now_ms) }
#export_name("liveOutputPlanClearAgent")
pub fn agent_ports__live_output_plan_clear_agent(engine : @agent_ports.LiveOutputEngine, instance_id : String, channel_id : String, preserve_resting : Bool, has_prev_locus : Bool, prev_container_kind : String, prev_container_id : String, now_ms : Double) -> @agent_ports.MbtAgentRestPlan { @agent_ports.live_output_plan_clear_agent(engine, instance_id, channel_id, preserve_resting, has_prev_locus, prev_container_kind, prev_container_id, now_ms) }
#export_name("liveOutputPlanHydrateAttention")
pub fn agent_ports__live_output_plan_hydrate_attention(entries_json : FixedArray[String], parsed_records_json : FixedArray[String], has_live_filter : Bool, live_instance_ids : FixedArray[String]) -> @agent_ports.MbtHydrateAttentionPlan { @agent_ports.live_output_plan_hydrate_attention(entries_json, parsed_records_json, has_live_filter, live_instance_ids) }
#export_name("liveOutputRecordDrop")
pub fn agent_ports__live_output_record_drop(engine : @agent_ports.LiveOutputEngine, reason : String, now_ms : Double) -> @agent_ports.MbtDropReportEffect { @agent_ports.live_output_record_drop(engine, reason, now_ms) }
#export_name("liveOutputBuildAgentFocusJson")
pub fn agent_ports__live_output_build_agent_focus_json(engine : @agent_ports.LiveOutputEngine, instance_id : String, actor_name : String, container_kind : String, container_id : String, host_channel_id : String, block_id : String, has_char_offset : Bool, char_offset : Int32, has_char_end : Bool, char_end : Int32, verb : String, object_str : String, now_ms : Double) -> String { @agent_ports.live_output_build_agent_focus_json(engine, instance_id, actor_name, container_kind, container_id, host_channel_id, block_id, has_char_offset, char_offset, has_char_end, char_end, verb, object_str, now_ms) }
#export_name("liveOutputMergeRecipients")
pub fn agent_ports__live_output_merge_recipients(watchers : FixedArray[String], extra : FixedArray[String]) -> FixedArray[String] { @agent_ports.live_output_merge_recipients(watchers, extra) }
#export_name("liveWatchesCreate")
pub fn agent_ports__live_watches_create() -> @agent_ports.LiveWatchesEngine { @agent_ports.live_watches_create() }
#export_name("liveWatchesHydrateJson")
pub fn agent_ports__live_watches_hydrate_json(engine : @agent_ports.LiveWatchesEngine, stored_json : String, now_ms : Double) -> Int32 { @agent_ports.live_watches_hydrate_json(engine, stored_json, now_ms) }
#export_name("liveWatchesGrant")
pub fn agent_ports__live_watches_grant(engine : @agent_ports.LiveWatchesEngine, input : @agent_ports.MbtWatchGrantInput) -> @agent_ports.MbtWatchGrantEffect { @agent_ports.live_watches_grant(engine, input) }
#export_name("liveWatchesHas")
pub fn agent_ports__live_watches_has(engine : @agent_ports.LiveWatchesEngine, channel_id : String, user_id : String, now_ms : Double) -> Bool { @agent_ports.live_watches_has(engine, channel_id, user_id, now_ms) }
#export_name("liveWatchesCanWrite")
pub fn agent_ports__live_watches_can_write(engine : @agent_ports.LiveWatchesEngine, channel_id : String, user_id : String, now_ms : Double) -> Bool { @agent_ports.live_watches_can_write(engine, channel_id, user_id, now_ms) }
#export_name("liveWatchesCanRenewLocally")
pub fn agent_ports__live_watches_can_renew_locally(engine : @agent_ports.LiveWatchesEngine, channel_id : String, user_id : String, now_ms : Double) -> @agent_ports.MbtLocalRenewalResult { @agent_ports.live_watches_can_renew_locally(engine, channel_id, user_id, now_ms) }
#export_name("liveWatchesWatchers")
pub fn agent_ports__live_watches_watchers(engine : @agent_ports.LiveWatchesEngine, channel_id : String, now_ms : Double) -> FixedArray[String] { @agent_ports.live_watches_watchers(engine, channel_id, now_ms) }
#export_name("liveWatchesRemainingMs")
pub fn agent_ports__live_watches_remaining_ms(engine : @agent_ports.LiveWatchesEngine, channel_id : String, now_ms : Double) -> Double { @agent_ports.live_watches_remaining_ms(engine, channel_id, now_ms) }
#export_name("liveWatchesForgetSpace")
pub fn agent_ports__live_watches_forget_space(engine : @agent_ports.LiveWatchesEngine, space_id : String, now_ms : Double) -> @agent_ports.MbtWatchPersistEffect { @agent_ports.live_watches_forget_space(engine, space_id, now_ms) }
#export_name("boundedTextCheck")
pub fn agent_ports__bounded_text_check(value : String, limit : Int32) -> Bool { @agent_ports.bounded_text_check(value, limit) }
#export_name("parseChannelLiveWatchJson")
pub fn agent_ports__parse_channel_live_watch_json(raw_json : String) -> @agent_ports.MbtParsedChannelLiveWatch { @agent_ports.parse_channel_live_watch_json(raw_json) }
#export_name("parseLiveOutputFrameJson")
pub fn agent_ports__parse_live_output_frame_json(input : @agent_ports.MbtLiveOutputFrameParseInput) -> @agent_ports.MbtParsedLiveOutputFrame { @agent_ports.parse_live_output_frame_json(input) }
#export_name("postgresPortStateCreate")
pub fn agent_ports__postgres_port_state_create() -> @agent_ports.PostgresPortState { @agent_ports.postgres_port_state_create() }
#export_name("postgresPortStateCheckResting")
pub fn agent_ports__postgres_port_state_check_resting(state : @agent_ports.PostgresPortState, run_id : String, instance_id : String, resting : Bool, has_updated_at : Bool, updated_at : Double) -> Bool { @agent_ports.postgres_port_state_check_resting(state, run_id, instance_id, resting, has_updated_at, updated_at) }
#export_name("postgresPortStateClearResting")
pub fn agent_ports__postgres_port_state_clear_resting(state : @agent_ports.PostgresPortState, run_id : String, instance_id : String) -> Unit { @agent_ports.postgres_port_state_clear_resting(state, run_id, instance_id) }
#export_name("postgresPortStateForgetInstance")
pub fn agent_ports__postgres_port_state_forget_instance(state : @agent_ports.PostgresPortState, instance_id : String, clear_stall_notice : Bool) -> Unit { @agent_ports.postgres_port_state_forget_instance(state, instance_id, clear_stall_notice) }
#export_name("postgresPortStateGetStallNotice")
pub fn agent_ports__postgres_port_state_get_stall_notice(state : @agent_ports.PostgresPortState, instance_id : String) -> String { @agent_ports.postgres_port_state_get_stall_notice(state, instance_id) }
#export_name("postgresPortStateSetStallNotice")
pub fn agent_ports__postgres_port_state_set_stall_notice(state : @agent_ports.PostgresPortState, instance_id : String, notice_json : String) -> Unit { @agent_ports.postgres_port_state_set_stall_notice(state, instance_id, notice_json) }
#export_name("postgresPortStateTakeStallNotice")
pub fn agent_ports__postgres_port_state_take_stall_notice(state : @agent_ports.PostgresPortState, instance_id : String) -> String { @agent_ports.postgres_port_state_take_stall_notice(state, instance_id) }
#export_name("postgresPortStatePlanPresentationPersist")
pub fn agent_ports__postgres_port_state_plan_presentation_persist(state : @agent_ports.PostgresPortState, input : @agent_ports.MbtPresentationPersistInput) -> @agent_ports.MbtPresentationPersistPlan { @agent_ports.postgres_port_state_plan_presentation_persist(state, input) }
#export_name("postgresPortStateCommitPresentationDigest")
pub fn agent_ports__postgres_port_state_commit_presentation_digest(state : @agent_ports.PostgresPortState, instance_id : String, digest : String, recorded : Bool) -> Unit { @agent_ports.postgres_port_state_commit_presentation_digest(state, instance_id, digest, recorded) }
#export_name("shouldObserveQuotaFromUsageJson")
pub fn agent_ports__should_observe_quota_from_usage_json(has_usage : Bool, usage_json : String) -> Bool { @agent_ports.should_observe_quota_from_usage_json(has_usage, usage_json) }
#export_name("shouldClearActiveStallNotice")
pub fn agent_ports__should_clear_active_stall_notice(prev_status : String, next_status : String, prev_issue_kind : String) -> Bool { @agent_ports.should_clear_active_stall_notice(prev_status, next_status, prev_issue_kind) }
#export_name("classifyTransportOfflineError")
pub fn agent_ports__classify_transport_offline_error(is_circuit_open : Bool, is_control_error : Bool, error_code : String, error_retryable : Bool, attempt : Int32) -> String { @agent_ports.classify_transport_offline_error(is_circuit_open, is_control_error, error_code, error_retryable, attempt) }
#export_name("validateLiveRunStatus")
pub fn agent_ports__validate_live_run_status(status : String) -> Bool { @agent_ports.validate_live_run_status(status) }
#export_name("validateLiveInstanceStatus")
pub fn agent_ports__validate_live_instance_status(status : String) -> Bool { @agent_ports.validate_live_instance_status(status) }
#export_name("validateRefreshClaim")
pub fn agent_ports__validate_refresh_claim(has_conn_version : Bool, conn_version : Int32, session_instance_id : String, row_instance_id : String, has_row_version : Bool, row_version : Int32) -> Bool { @agent_ports.validate_refresh_claim(has_conn_version, conn_version, session_instance_id, row_instance_id, has_row_version, row_version) }
#export_name("shouldClaimConnectVersion")
pub fn agent_ports__should_claim_connect_version(has_connect_msg : Bool, atomic_connect : Bool, instance_status : String, run_status : String, instance_id : String) -> Bool { @agent_ports.should_claim_connect_version(has_connect_msg, atomic_connect, instance_status, run_status, instance_id) }
#export_name("classifyConnectTransitionError")
pub fn agent_ports__classify_connect_transition_error(is_control_error : Bool, error_code : String, error_status : Int32) -> @agent_ports.MbtConnectErrorPreDecision { @agent_ports.classify_connect_transition_error(is_control_error, error_code, error_status) }
#export_name("evaluateConnectErrorRecovery")
pub fn agent_ports__evaluate_connect_error_recovery(recovered_status : String, recovered_instance_id : String, orig_instance_id : String, recovered_instance_status : String, has_recovered_version : Bool, recovered_version : Int32, atomic_connect : Bool, expected_version : Int32) -> @agent_ports.MbtConnectRecoveryDecision { @agent_ports.evaluate_connect_error_recovery(recovered_status, recovered_instance_id, orig_instance_id, recovered_instance_status, has_recovered_version, recovered_version, atomic_connect, expected_version) }
#export_name("buildConnectedAgentJson")
pub fn agent_ports__build_connected_agent_json(input : @agent_ports.MbtConnectedAgentInput) -> String { @agent_ports.build_connected_agent_json(input) }
#export_name("validateBoundChannel")
pub fn agent_ports__validate_bound_channel(has_channel_id : Bool, msg_channel_id : String, bound_channel_id : String) -> Bool { @agent_ports.validate_bound_channel(has_channel_id, msg_channel_id, bound_channel_id) }
#export_name("validateAgentAppendEnvelopeKeys")
pub fn agent_ports__validate_agent_append_envelope_keys(keys : FixedArray[String]) -> Bool { @agent_ports.validate_agent_append_envelope_keys(keys) }
#export_name("validateChannelActivityEnvelope")
pub fn agent_ports__validate_channel_activity_envelope(input : @agent_ports.MbtActivityEnvelopeInput) -> @agent_ports.MbtActivityEnvelopeResult { @agent_ports.validate_channel_activity_envelope(input) }
#export_name("planActivityPlacement")
pub fn agent_ports__plan_activity_placement(activity_kind : String, explicit_after : String, explicit_under : String, has_active_channel : Bool, active_channel_id : String, msg_channel_id : String, active_message_id : String) -> @agent_ports.MbtActivityPlacementPlan { @agent_ports.plan_activity_placement(activity_kind, explicit_after, explicit_under, has_active_channel, active_channel_id, msg_channel_id, active_message_id) }
#export_name("validateWithdrawQuestionId")
pub fn agent_ports__validate_withdraw_question_id(card_request_id : String) -> Bool { @agent_ports.validate_withdraw_question_id(card_request_id) }
#export_name("validateSettleQueuedSwitch")
pub fn agent_ports__validate_settle_queued_switch(switch_request_id : String, kind : String, selected : String) -> Bool { @agent_ports.validate_settle_queued_switch(switch_request_id, kind, selected) }
#export_name("validateParameterControlInput")
pub fn agent_ports__validate_parameter_control_input(msg_channel_id : String, bound_channel_id : String, source_message_id : String) -> Bool { @agent_ports.validate_parameter_control_input(msg_channel_id, bound_channel_id, source_message_id) }
#export_name("validateInboxAckInput")
pub fn agent_ports__validate_inbox_ack_input(msg_channel_id : String, bound_channel_id : String, instance_id : String, inbox_id_raw : String) -> @agent_ports.MbtInboxAckValidation { @agent_ports.validate_inbox_ack_input(msg_channel_id, bound_channel_id, instance_id, inbox_id_raw) }
#export_name("planUsageLimitHold")
pub fn agent_ports__plan_usage_limit_hold(billing_refusal : Bool, scoped_billing_refusal : Bool, has_explicit_scope : Bool, explicit_scope : String, has_quota_scope_reason : Bool, quota_scope_reason : String, inferred_scope : String, has_resets_at : Bool, resets_at : String) -> @agent_ports.MbtUsageLimitHoldPlan { @agent_ports.plan_usage_limit_hold(billing_refusal, scoped_billing_refusal, has_explicit_scope, explicit_scope, has_quota_scope_reason, quota_scope_reason, inferred_scope, has_resets_at, resets_at) }
#export_name("planTurnFailurePostCommit")
pub fn agent_ports__plan_turn_failure_post_commit(usage_limited : Bool, used_up : String, has_target : Bool, holds_norn : Bool) -> String { @agent_ports.plan_turn_failure_post_commit(usage_limited, used_up, has_target, holds_norn) }
#export_name("shouldCheckRepeatBeforeAppend")
pub fn agent_ports__should_check_repeat_before_append(usage_limited : Bool, used_up : String) -> Bool { @agent_ports.should_check_repeat_before_append(usage_limited, used_up) }
#export_name("formatParameterControlNotice")
pub fn agent_ports__format_parameter_control_notice(input : @agent_ports.MbtParameterControlNoticeInput) -> String { @agent_ports.format_parameter_control_notice(input) }
#export_name("planJoinBirthMetricsJson")
pub fn agent_ports__plan_join_birth_metrics_json(has_after_sequence : Bool, history_limit : Int32, observability_json : String) -> FixedArray[String] { @agent_ports.plan_join_birth_metrics_json(has_after_sequence, history_limit, observability_json) }
#export_name("planReplayMetricJson")
pub fn agent_ports__plan_replay_metric_json(history_limit : Int32, after_sequence : Int32, observability_json : String, replayed_count : Int32, max_replayed_seq : Int32) -> String { @agent_ports.plan_replay_metric_json(history_limit, after_sequence, observability_json, replayed_count, max_replayed_seq) }
#export_name("buildBlockStreamOpenPlanJson")
pub fn agent_ports__build_block_stream_open_plan_json(reg : @agent_ports.BlockStreamRegistry, session_json : String, parsed_json : String, now_ms : Double) -> String { @agent_ports.build_block_stream_open_plan_json(reg, session_json, parsed_json, now_ms) }
#export_name("buildBlockStreamReopenRequestJson")
pub fn agent_ports__build_block_stream_reopen_request_json(owner_id : String, channel_id : String, block_id : String, author_label : String, mode : String, initial_text : String, has_initial_seq : Bool, initial_seq : Int32, has_base_body : Bool, base_body : String, has_expected_ver : Bool, expected_ver : Int32, placement_json : String, from_json : String, has_since : Bool, since : Double, min_live_rev : Int32, principal_json : String) -> String { @agent_ports.build_block_stream_reopen_request_json(owner_id, channel_id, block_id, author_label, mode, initial_text, has_initial_seq, initial_seq, has_base_body, base_body, has_expected_ver, expected_ver, placement_json, from_json, has_since, since, min_live_rev, principal_json) }
#export_name("buildBlockStreamClosePayloadJson")
pub fn agent_ports__build_block_stream_close_payload_json(session_json : String, parsed_json : String, presentation_snapshot_json : String, app_metadata_json : String, create_command_id : String, edit_command_id : String) -> String { @agent_ports.build_block_stream_close_payload_json(session_json, parsed_json, presentation_snapshot_json, app_metadata_json, create_command_id, edit_command_id) }
#export_name("buildAppendAsRunCommandJson")
pub fn agent_ports__build_append_as_run_command_json(command_id : String, message_id : String, channel_id : String, body : String, message_kind : String, after_message_id : String, under_message_id : String, agent_id : String, run_id : String, execution_key : String, instance_id : String, sender_snapshot_json : String, residual_json : String, waits_on_user_ids : FixedArray[String]) -> String { @agent_ports.build_append_as_run_command_json(command_id, message_id, channel_id, body, message_kind, after_message_id, under_message_id, agent_id, run_id, execution_key, instance_id, sender_snapshot_json, residual_json, waits_on_user_ids) }
#export_name("buildStallNoticePayloadsJson")
pub fn agent_ports__build_stall_notice_payloads_json(channel_id : String, instance_id : String, owner_user_id : String, notice_id : String, update_notice_id : String, update_command_id : String, append_command_id : String, address : String, body : String, since_millis : Double, last_since_millis : Double, minutes : Int32, stalled_turns : Int32, reply_to_message_id : String, sender_snapshot_json : String) -> String { @agent_ports.build_stall_notice_payloads_json(channel_id, instance_id, owner_user_id, notice_id, update_notice_id, update_command_id, append_command_id, address, body, since_millis, last_since_millis, minutes, stalled_turns, reply_to_message_id, sender_snapshot_json) }
#export_name("buildStallRecoveryCommandJson")
pub fn agent_ports__build_stall_recovery_command_json(state : @agent_ports.PostgresPortState, instance_id : String, owner_user_id : String, command_id_prefix : String, recovered_at : String) -> String { @agent_ports.build_stall_recovery_command_json(state, instance_id, owner_user_id, command_id_prefix, recovered_at) }
#export_name("buildActivityAppendPayloadsJson")
pub fn agent_ports__build_activity_append_payloads_json(message_id : String, channel_id : String, activity_line : String, message_kind : String, provenance : String, activity_json : String, effective_after : String, explicit_under : String) -> String { @agent_ports.build_activity_append_payloads_json(message_id, channel_id, activity_line, message_kind, provenance, activity_json, effective_after, explicit_under) }
#export_name("buildAuthRunBindingJson")
pub fn agent_ports__build_auth_run_binding_json(run_json : String, metadata_json : String, instance_status : String, has_connection_version : Bool, connection_version : Int32, has_refresh_seq : Bool, refresh_seq : Int32, refresh_conn_version : Int32, repo_ref : String, initial_join_since : String, initial_join_watermark_json : String) -> String { @agent_ports.build_auth_run_binding_json(run_json, metadata_json, instance_status, has_connection_version, connection_version, has_refresh_seq, refresh_seq, refresh_conn_version, repo_ref, initial_join_since, initial_join_watermark_json) }
#export_name("buildHistoryObservableEventJson")
pub fn agent_ports__build_history_observable_event_json(event_id : String, owner_user_id : String, agent_id : String, agent_name : String, channel_id : String, metadata_json : String, timestamp : String) -> String { @agent_ports.build_history_observable_event_json(event_id, owner_user_id, agent_id, agent_name, channel_id, metadata_json, timestamp) }
#export_name("buildParameterControlResultEntryJson")
pub fn agent_ports__build_parameter_control_result_entry_json(channel_id : String, space_id : String, source_message_id : String, instance_id : String, notice_text : String) -> String { @agent_ports.build_parameter_control_result_entry_json(channel_id, space_id, source_message_id, instance_id, notice_text) }
#export_name("buildWithdrawQuestionCommandJson")
pub fn agent_ports__build_withdraw_question_command_json(channel_id : String, card_message_id : String, instance_id : String, interrupted : Bool) -> String { @agent_ports.build_withdraw_question_command_json(channel_id, card_message_id, instance_id, interrupted) }
#export_name("buildUnregisterTransitionJson")
pub fn agent_ports__build_unregister_transition_json(command_id : String, actor_user_id : String, at : String, space_id : String, channel_id : String, instance_id : String, expected_version : Int32, terminal : Bool) -> String { @agent_ports.build_unregister_transition_json(command_id, actor_user_id, at, space_id, channel_id, instance_id, expected_version, terminal) }
#export_name("traceRegistryCreate")
pub fn agent_ports__trace_registry_create() -> @agent_ports.TraceRegistry { @agent_ports.trace_registry_create() }
#export_name("traceRegistryRememberTerminal")
pub fn agent_ports__trace_registry_remember_terminal(reg : @agent_ports.TraceRegistry, instance_id : String) -> Unit { @agent_ports.trace_registry_remember_terminal(reg, instance_id) }
#export_name("traceRegistryForgetTerminal")
pub fn agent_ports__trace_registry_forget_terminal(reg : @agent_ports.TraceRegistry, instance_id : String) -> Unit { @agent_ports.trace_registry_forget_terminal(reg, instance_id) }
#export_name("traceRegistryIsTerminal")
pub fn agent_ports__trace_registry_is_terminal(reg : @agent_ports.TraceRegistry, instance_id : String) -> Bool { @agent_ports.trace_registry_is_terminal(reg, instance_id) }
#export_name("traceRegistryPlanRequest")
pub fn agent_ports__trace_registry_plan_request(reg : @agent_ports.TraceRegistry, input : @agent_ports.MbtTraceRequestPlanInput) -> @agent_ports.MbtTraceRequestPlan { @agent_ports.trace_registry_plan_request(reg, input) }
#export_name("traceRegistryRegisterPending")
pub fn agent_ports__trace_registry_register_pending(reg : @agent_ports.TraceRegistry, request_id : String, key : String, socket_id : Int32, instance_id : String, machine_id : String, has_wait_ms : Bool) -> Unit { @agent_ports.trace_registry_register_pending(reg, request_id, key, socket_id, instance_id, machine_id, has_wait_ms) }
#export_name("traceRegistryFinishPending")
pub fn agent_ports__trace_registry_finish_pending(reg : @agent_ports.TraceRegistry, request_id : String) -> Bool { @agent_ports.trace_registry_finish_pending(reg, request_id) }
#export_name("traceRegistryValidateCompletion")
pub fn agent_ports__trace_registry_validate_completion(reg : @agent_ports.TraceRegistry, request_id : String, socket_id : Int32, msg_instance_id : String, has_session : Bool, session_machine_id : String) -> Bool { @agent_ports.trace_registry_validate_completion(reg, request_id, socket_id, msg_instance_id, has_session, session_machine_id) }
#export_name("traceRegistryFindOldestWait")
pub fn agent_ports__trace_registry_find_oldest_wait(reg : @agent_ports.TraceRegistry, instance_id : String) -> String { @agent_ports.trace_registry_find_oldest_wait(reg, instance_id) }
#export_name("traceRegistryFindRequestsForSocket")
pub fn agent_ports__trace_registry_find_requests_for_socket(reg : @agent_ports.TraceRegistry, socket_id : Int32) -> FixedArray[String] { @agent_ports.trace_registry_find_requests_for_socket(reg, socket_id) }
#export_name("matchControlSwitchTarget")
pub fn agent_ports__match_control_switch_target(channel_id : String, target : String, candidates : FixedArray[@agent_ports.MbtControlSwitchCandidate]) -> FixedArray[Int32] { @agent_ports.match_control_switch_target(channel_id, target, candidates) }
#export_name("resolveControlSwitchOption")
pub fn agent_ports__resolve_control_switch_option(kind : String, target : String, has_value : Bool, value : String, matched_model_option : String, options : FixedArray[String], has_await_control : Bool) -> @agent_ports.MbtControlSwitchSelection { @agent_ports.resolve_control_switch_option(kind, target, has_value, value, matched_model_option, options, has_await_control) }
#export_name("evaluateControlSwitchResultJson")
pub fn agent_ports__evaluate_control_switch_result_json(input : @agent_ports.MbtControlSwitchResultInput) -> String { @agent_ports.evaluate_control_switch_result_json(input) }
#export_name("planTurnInterruptTargets")
pub fn agent_ports__plan_turn_interrupt_targets(channel_id : String, requested_instance_ids : FixedArray[String], candidates : FixedArray[@agent_ports.MbtTurnInterruptCandidate], has_await_control : Bool) -> FixedArray[@agent_ports.MbtTurnInterruptPlan] { @agent_ports.plan_turn_interrupt_targets(channel_id, requested_instance_ids, candidates, has_await_control) }
#export_name("formatTurnInterruptTimeoutMessage")
pub fn agent_ports__format_turn_interrupt_timeout_message(mention_target : String) -> String { @agent_ports.format_turn_interrupt_timeout_message(mention_target) }
#export_name("evaluateTurnInterruptResult")
pub fn agent_ports__evaluate_turn_interrupt_result(has_outcome : Bool, outcome : String, execution_id : String, error_text : String) -> @agent_ports.MbtTurnInterruptResultEval { @agent_ports.evaluate_turn_interrupt_result(has_outcome, outcome, execution_id, error_text) }
#export_name("findUniqueTurnRetryTarget")
pub fn agent_ports__find_unique_turn_retry_target(action : String, has_input : Bool, run_id : String, instance_id : String, owner_user_id : String, channel_id : String, sessions : FixedArray[@agent_ports.MbtSocketTargetMeta]) -> Int32 { @agent_ports.find_unique_turn_retry_target(action, has_input, run_id, instance_id, owner_user_id, channel_id, sessions) }
#export_name("findUniqueSwitchContinuationTarget")
pub fn agent_ports__find_unique_switch_continuation_target(channel_id : String, instance_id : String, sessions : FixedArray[@agent_ports.MbtSocketTargetMeta]) -> Int32 { @agent_ports.find_unique_switch_continuation_target(channel_id, instance_id, sessions) }
#export_name("findInboxWakeTargets")
pub fn agent_ports__find_inbox_wake_targets(channel_id : String, instance_id : String, wake_channel_id : String, sessions : FixedArray[@agent_ports.MbtSocketTargetMeta]) -> FixedArray[Int32] { @agent_ports.find_inbox_wake_targets(channel_id, instance_id, wake_channel_id, sessions) }
#export_name("findWantLiveOutputTargets")
pub fn agent_ports__find_want_live_output_targets(channel_id : String, for_ms : Double, sessions : FixedArray[@agent_ports.MbtSocketTargetMeta]) -> FixedArray[Int32] { @agent_ports.find_want_live_output_targets(channel_id, for_ms, sessions) }
#export_name("buildTraceRequestWireJson")
pub fn agent_ports__build_trace_request_wire_json(request_id : String, instance_id : String, bounded_max_events : Int32, max_bytes : Int32, has_since : Bool, since : String, has_before : Bool, before : String, wait_ms : Int32, received_order : Bool, owner_user_id : String, agent_id : String, agent_name : String, channel_id : String, run_id : String, machine_id : String, host_id : String) -> String { @agent_ports.build_trace_request_wire_json(request_id, instance_id, bounded_max_events, max_bytes, has_since, since, has_before, before, wait_ms, received_order, owner_user_id, agent_id, agent_name, channel_id, run_id, machine_id, host_id) }
#export_name("planRehydrateAction")
pub fn agent_ports__plan_rehydrate_action(compatible : Bool, refused_by_cell : Bool, has_newer : Bool, target_instance_id : String, target_machine_id : String, live_instance_ids : FixedArray[String], live_machine_ids : FixedArray[String], is_same_socket : FixedArray[Bool]) -> @agent_ports.MbtRehydrateDecision { @agent_ports.plan_rehydrate_action(compatible, refused_by_cell, has_newer, target_instance_id, target_machine_id, live_instance_ids, live_machine_ids, is_same_socket) }
#export_name("editWakeTrackerCreate")
pub fn agent_ports__edit_wake_tracker_create() -> @agent_ports.EditWakeTracker { @agent_ports.edit_wake_tracker_create() }
#export_name("editWakeTrackerAccept")
pub fn agent_ports__edit_wake_tracker_accept(tracker : @agent_ports.EditWakeTracker, has_edited_at : Bool, has_wake_version : Bool, wake_version : Int32, has_msg_version : Bool, msg_version : Int32, channel_id : String, message_id : String) -> Bool { @agent_ports.edit_wake_tracker_accept(tracker, has_edited_at, has_wake_version, wake_version, has_msg_version, msg_version, channel_id, message_id) }
#export_name("planCatchupEditDedup")
pub fn agent_ports__plan_catchup_edit_dedup(tracker : @agent_ports.EditWakeTracker, frames : FixedArray[@agent_ports.MbtCatchupFrameMeta]) -> @agent_ports.MbtCatchupDedupDecision { @agent_ports.plan_catchup_edit_dedup(tracker, frames) }
#export_name("classifyInboundFrameLane")
pub fn agent_ports__classify_inbound_frame_lane(frame_type : String) -> String { @agent_ports.classify_inbound_frame_lane(frame_type) }
#export_name("shouldIgnoreDispatchFrame")
pub fn agent_ports__should_ignore_dispatch_frame(msg_type : String, event_type : String) -> Bool { @agent_ports.should_ignore_dispatch_frame(msg_type, event_type) }
#export_name("agentInstanceHasLiveReplacement")
pub fn agent_ports__agent_instance_has_live_replacement(live_instance_ids : FixedArray[String], target_instance_id : String) -> Bool { @agent_ports.agent_instance_has_live_replacement(live_instance_ids, target_instance_id) }
#export_name("hasNewerConnection")
pub fn agent_ports__has_newer_connection(live_runs : FixedArray[@agent_ports.MbtLiveRunVersion], target_instance_id : String, has_conn_ver : Bool, conn_ver : Int32) -> Bool { @agent_ports.has_newer_connection(live_runs, target_instance_id, has_conn_ver, conn_ver) }
#export_name("sameTraceHostSession")
pub fn agent_ports__same_trace_host_session(left_instance_id : String, left_machine_id : String, right_instance_id : String, right_machine_id : String) -> Bool { @agent_ports.same_trace_host_session(left_instance_id, left_machine_id, right_instance_id, right_machine_id) }
#export_name("agentInstanceMentionTarget")
pub fn agent_ports__agent_instance_mention_target(agent_name : String, channel_instance_id : String) -> String { @agent_ports.agent_instance_mention_target(agent_name, channel_instance_id) }
#export_name("validateRunBindingJson")
pub fn agent_ports__validate_run_binding_json(message_json : String, auth_json : String) -> @agent_ports.MbtBindingValidationResult { @agent_ports.validate_run_binding_json(message_json, auth_json) }
#export_name("deduplicateCatchupOutputJson")
pub fn agent_ports__deduplicate_catchup_output_json(tracker : @agent_ports.EditWakeTracker, output_json : String) -> String { @agent_ports.deduplicate_catchup_output_json(tracker, output_json) }
#export_name("validateRunBinding")
pub fn agent_ports__validate_run_binding(input : @agent_ports.MbtRunBindingCheckInput) -> @agent_ports.MbtBindingValidationResult { @agent_ports.validate_run_binding(input) }
#export_name("validateSamePrincipal")
pub fn agent_ports__validate_same_principal(expected : @agent_ports.MbtPrincipalFields, actual : @agent_ports.MbtPrincipalFields) -> @agent_ports.MbtBindingValidationResult { @agent_ports.validate_same_principal(expected, actual) }
#export_name("deliveryWasAuthoredBy")
pub fn agent_ports__delivery_was_authored_by(from_kind : String, from_instance_id : String, from_agent_id : String, from_identity_id : String, session_instance_id : String, session_agent_id : String) -> Bool { @agent_ports.delivery_was_authored_by(from_kind, from_instance_id, from_agent_id, from_identity_id, session_instance_id, session_agent_id) }
#export_name("planDocumentWindowRecipients")
pub fn agent_ports__plan_document_window_recipients(input : @agent_ports.MbtDocWindowRecipientsInput) -> FixedArray[String] { @agent_ports.plan_document_window_recipients(input) }
#export_name("planChannelMessageFanout")
pub fn agent_ports__plan_channel_message_fanout(input : @agent_ports.MbtFanoutPlanInput) -> FixedArray[@agent_ports.MbtFanoutRecipientPlan] { @agent_ports.plan_channel_message_fanout(input) }
#export_name("normalizeMessageSenderJson")
pub fn agent_ports__normalize_message_sender_json(raw_json : String) -> String? { @agent_ports.normalize_message_sender_json(raw_json) }
#export_name("parseInlineJoinChannelJson")
pub fn agent_ports__parse_inline_join_channel_json(input : @agent_ports.MbtInlineJoinParseInput) -> @agent_ports.MbtInlineJoinParseResult { @agent_ports.parse_inline_join_channel_json(input) }
