#export_name("invocationChipStatusJson")
pub fn ui_models__invocation_chip_status_json(label : String, detail : String, animate : Bool) -> String { @ui_models.invocation_chip_status_json(label, detail, animate) }
#export_name("invocationWorkingFor")
pub fn ui_models__invocation_working_for(started_at_ms : Double, now_ms : Double) -> String { @ui_models.invocation_working_for(started_at_ms, now_ms) }
#export_name("invocationInstanceCallViewJson")
pub fn ui_models__invocation_instance_call_view_json(input_json : String) -> String { @ui_models.invocation_instance_call_view_json(input_json) }
#export_name("invocationFailureStageLabel")
pub fn ui_models__invocation_failure_stage_label(stage : String) -> String { @ui_models.invocation_failure_stage_label(stage) }
#export_name("invocationFailureDescription")
pub fn ui_models__invocation_failure_description(code : String) -> String { @ui_models.invocation_failure_description(code) }
#export_name("invocationSummonViewJson")
pub fn ui_models__invocation_summon_view_json(launch_json : String, records_json : String, unavailable : Bool, failure_detail : String?) -> String { @ui_models.invocation_summon_view_json(launch_json, records_json, unavailable, failure_detail) }
#export_name("invocationContinuationViewJson")
pub fn ui_models__invocation_continuation_view_json(record_json : String, unavailable : Bool, failure_detail : String?, reborn_failure_message : String?) -> String { @ui_models.invocation_continuation_view_json(record_json, unavailable, failure_detail, reborn_failure_message) }
#export_name("invocationHandoffViewJson")
pub fn ui_models__invocation_handoff_view_json(record_json : String?, auto : Bool, fresh : Bool, unavailable : Bool, failure_detail : String?, reborn_failure_message : String?) -> String { @ui_models.invocation_handoff_view_json(record_json, auto, fresh, unavailable, failure_detail, reborn_failure_message) }
#export_name("invocationHandoffSuccessorLaunchIndex")
pub fn ui_models__invocation_handoff_successor_launch_index(source_mentions : FixedArray[String], created_ats : FixedArray[String], mention_text : String, head_text : String?) -> Int32 { @ui_models.invocation_handoff_successor_launch_index(source_mentions, created_ats, mention_text, head_text) }
#export_name("invocationStopViewJson")
pub fn ui_models__invocation_stop_view_json(receipts_json : String, summary_phase : String, summary_accepted : Int32, fresh : Bool, unavailable : Bool, notices_json : String?) -> String { @ui_models.invocation_stop_view_json(receipts_json, summary_phase, summary_accepted, fresh, unavailable, notices_json) }
#export_name("invocationTurnInterruptViewJson")
pub fn ui_models__invocation_turn_interrupt_view_json(notices_json : String?, fresh : Bool) -> String { @ui_models.invocation_turn_interrupt_view_json(notices_json, fresh) }
#export_name("invocationControlViewJson")
pub fn ui_models__invocation_control_view_json(invocation_json : String, outcome_json : String?, notice_json : String?, fresh : Bool) -> String { @ui_models.invocation_control_view_json(invocation_json, outcome_json, notice_json, fresh) }
#export_name("invocationControlNextStepJson")
pub fn ui_models__invocation_control_next_step_json(target : String, text : String, outcome_json : String?, handoff_body : String?) -> String? { @ui_models.invocation_control_next_step_json(target, text, outcome_json, handoff_body) }
#export_name("invocationLifecycleRefusalViewJson")
pub fn ui_models__invocation_lifecycle_refusal_view_json(bodies : FixedArray[String], first_sent_at : String?, kind : String) -> String { @ui_models.invocation_lifecycle_refusal_view_json(bodies, first_sent_at, kind) }
#export_name("invocationStartupDuration")
pub fn ui_models__invocation_startup_duration(times_ms : FixedArray[Double]) -> String? { @ui_models.invocation_startup_duration(times_ms) }
#export_name("invocationLaunchInstanceOrdinal")
pub fn ui_models__invocation_launch_instance_ordinal(instance_id : String?) -> Int32 { @ui_models.invocation_launch_instance_ordinal(instance_id) }
#export_name("invocationMatchMessageLaunchesJson")
pub fn ui_models__invocation_match_message_launches_json(input_json : String) -> String { @ui_models.invocation_match_message_launches_json(input_json) }
#export_name("mentionChipLabel")
pub fn ui_models__mention_chip_label(text : String, target_label : String, token : String?) -> String { @ui_models.mention_chip_label(text, target_label, token) }
#export_name("mentionAgentSubjectId")
pub fn ui_models__mention_agent_subject_id(id : String) -> String { @ui_models.mention_agent_subject_id(id) }
#export_name("mentionStatusSubjectId")
pub fn ui_models__mention_status_subject_id(target_id : String, target_kind : String) -> String { @ui_models.mention_status_subject_id(target_id, target_kind) }
#export_name("mentionHasOrdinalSuffix")
pub fn ui_models__mention_has_ordinal_suffix(text : String) -> Bool { @ui_models.mention_has_ordinal_suffix(text) }
#export_name("mentionExtractWrittenLaunchToken")
pub fn ui_models__mention_extract_written_launch_token(source_mention : String?, instance_id : String) -> String? { @ui_models.mention_extract_written_launch_token(source_mention, instance_id) }
#export_name("mentionDirectoryPartitionJson")
pub fn ui_models__mention_directory_partition_json(by_token_keys : FixedArray[String], all_tokens : FixedArray[String], broadcast_names : FixedArray[String]) -> String { @ui_models.mention_directory_partition_json(by_token_keys, all_tokens, broadcast_names) }
#export_name("mentionSplitSegmentsPlanJson")
pub fn ui_models__mention_split_segments_plan_json(text_len : Int32, matches_json : String) -> String { @ui_models.mention_split_segments_plan_json(text_len, matches_json) }
#export_name("mentionMergeInvocationTargetsJson")
pub fn ui_models__mention_merge_invocation_targets_json(input_json : String) -> String { @ui_models.mention_merge_invocation_targets_json(input_json) }
#export_name("mentionPlanComposerSpansJson")
pub fn ui_models__mention_plan_composer_spans_json(input_json : String) -> String { @ui_models.mention_plan_composer_spans_json(input_json) }
#export_name("overviewIsVirtualPageId")
pub fn ui_models__overview_is_virtual_page_id(page_id : String?) -> Bool { @ui_models.overview_is_virtual_page_id(page_id) }
#export_name("overviewResultKey")
pub fn ui_models__overview_result_key(page_id : String, revision : Int32) -> String { @ui_models.overview_result_key(page_id, revision) }
#export_name("overviewListsIndicesJson")
pub fn ui_models__overview_lists_indices_json(results_json : String, handled_json : String) -> String { @ui_models.overview_lists_indices_json(results_json, handled_json) }
#export_name("overviewChangesIndicesJson")
pub fn ui_models__overview_changes_indices_json(updated_at_ms : FixedArray[Double], has_seen : Bool, seen_ms : Double, now_ms : Double) -> String { @ui_models.overview_changes_indices_json(updated_at_ms, has_seen, seen_ms, now_ms) }
#export_name("overviewSeenThroughIndex")
pub fn ui_models__overview_seen_through_index(has_seen : Bool, seen_ms : Double, created_at_ms : FixedArray[Double]) -> Int32 { @ui_models.overview_seen_through_index(has_seen, seen_ms, created_at_ms) }
#export_name("overviewNeedsByAgeIndicesJson")
pub fn ui_models__overview_needs_by_age_indices_json(at_ms : FixedArray[Double], now_ms : Double) -> String { @ui_models.overview_needs_by_age_indices_json(at_ms, now_ms) }
#export_name("overviewKeptOrderJson")
pub fn ui_models__overview_kept_order_json(current_keys : FixedArray[String], handled_keys : FixedArray[String], handled_afters : FixedArray[String?]) -> String { @ui_models.overview_kept_order_json(current_keys, handled_keys, handled_afters) }
#export_name("overviewNeedsOrderJson")
pub fn ui_models__overview_needs_order_json(request_refs : FixedArray[String], request_ats : FixedArray[String], request_ms : FixedArray[Double], wait_ids : FixedArray[String], wait_ats : FixedArray[String], wait_ms : FixedArray[Double]) -> String { @ui_models.overview_needs_order_json(request_refs, request_ats, request_ms, wait_ids, wait_ats, wait_ms) }
#export_name("overviewWaitsIndicesJson")
pub fn ui_models__overview_waits_indices_json(channels_json : String, requests_json : String) -> String { @ui_models.overview_waits_indices_json(channels_json, requests_json) }
#export_name("overviewAttentionKeyJson")
pub fn ui_models__overview_attention_key_json(channels_json : String) -> String { @ui_models.overview_attention_key_json(channels_json) }
#export_name("overviewDigestSignalsJson")
pub fn ui_models__overview_digest_signals_json(input_json : String, limit : Int32) -> String { @ui_models.overview_digest_signals_json(input_json, limit) }
#export_name("overviewTreeKey")
pub fn ui_models__overview_tree_key(head_revs : FixedArray[Int32], summary_revs : FixedArray[Int32]) -> String { @ui_models.overview_tree_key(head_revs, summary_revs) }
#export_name("overviewBriefingDiscussionPlanJson")
pub fn ui_models__overview_briefing_discussion_plan_json(window_label : String, part_label : String?, page_ids : FixedArray[String], readable_ids : FixedArray[String]) -> String { @ui_models.overview_briefing_discussion_plan_json(window_label, part_label, page_ids, readable_ids) }
#export_name("overviewSystemHarnessShortName")
pub fn ui_models__overview_system_harness_short_name(harness : String) -> String { @ui_models.overview_system_harness_short_name(harness) }
#export_name("overviewSystemCellAttention")
pub fn ui_models__overview_system_cell_attention(brief : String) -> String { @ui_models.overview_system_cell_attention(brief) }
#export_name("overviewSystemVisibleMachinesIndicesJson")
pub fn ui_models__overview_system_visible_machines_indices_json(machines_json : String, limit : Int32) -> String { @ui_models.overview_system_visible_machines_indices_json(machines_json, limit) }
#export_name("overviewSystemStatusJson")
pub fn ui_models__overview_system_status_json(input_json : String) -> String? { @ui_models.overview_system_status_json(input_json) }
#export_name("overviewCanShowLiveControl")
pub fn ui_models__overview_can_show_live_control(can_manage : Bool, enabled : Bool, has_channel_id : Bool, hostname : String?) -> Bool { @ui_models.overview_can_show_live_control(can_manage, enabled, has_channel_id, hostname) }
#export_name("overviewRankLiveFlowCandidatesJson")
pub fn ui_models__overview_rank_live_flow_candidates_json(channels_json : String, space_id : String, bound_channel_id : String?) -> String { @ui_models.overview_rank_live_flow_candidates_json(channels_json, space_id, bound_channel_id) }
#export_name("tcbReduceImeEnvelopePlan")
pub fn ui_models__tcb_reduce_ime_envelope_plan(kind : String, is_trusted : Bool, has_data : Bool, data : String, prev_phase : String, next_phase : String, emit_write : Bool, prev_candidate : String, prev_from : Int32, prev_to : Int32, event_from : Int32, event_to : Int32, prev_focus_gesture : Bool) -> @ui_models.TcbImeEnvelopeDecision { @ui_models.tcb_reduce_ime_envelope_plan(kind, is_trusted, has_data, data, prev_phase, next_phase, emit_write, prev_candidate, prev_from, prev_to, event_from, event_to, prev_focus_gesture) }
#export_name("tcbAnalyzeStaleSafeCompletion")
pub fn ui_models__tcb_analyze_stale_safe_completion(current_doc : String, base_draft : String, proposed_next : String) -> @ui_models.TcbStaleCompletionAnalysis { @ui_models.tcb_analyze_stale_safe_completion(current_doc, base_draft, proposed_next) }
#export_name("tcbPrepareSemanticLedger")
pub fn ui_models__tcb_prepare_semantic_ledger(op_id : String, prev_op_id : String?, depends_on_op_id : String?, settled_ids : FixedArray[String], settled_disps : FixedArray[String]) -> @ui_models.TcbLedgerPrep { @ui_models.tcb_prepare_semantic_ledger(op_id, prev_op_id, depends_on_op_id, settled_ids, settled_disps) }
#export_name("tcbLedgerContextMatches")
pub fn ui_models__tcb_ledger_context_matches(current_doc : String, transformed_pos : Int32, left_ctx : String, right_ctx : String) -> Bool { @ui_models.tcb_ledger_context_matches(current_doc, transformed_pos, left_ctx, right_ctx) }
#export_name("timelinePrFactKey")
pub fn ui_models__timeline_pr_fact_key(repository : String, number : Int32) -> String { @ui_models.timeline_pr_fact_key(repository, number) }
#export_name("timelinePrReviewBadgeCopyJson")
pub fn ui_models__timeline_pr_review_badge_copy_json(badge_kind : String, pending_count : Int32) -> String? { @ui_models.timeline_pr_review_badge_copy_json(badge_kind, pending_count) }
#export_name("timelineExtractCommitSha")
pub fn ui_models__timeline_extract_commit_sha(candidates : FixedArray[String], body : String) -> String? { @ui_models.timeline_extract_commit_sha(candidates, body) }
#export_name("timelineParsePrRefFromTextJson")
pub fn ui_models__timeline_parse_pr_ref_from_text_json(text : String) -> String? { @ui_models.timeline_parse_pr_ref_from_text_json(text) }
#export_name("timelineParseWorkflowPrEventJson")
pub fn ui_models__timeline_parse_workflow_pr_event_json(run_names : String, body : String, run_commit_sha : String?, fallback_sha : String?, is_running_or_handed_off : Bool, verdict : String?, known_by_num_json : String, known_by_sha_json : String) -> String? { @ui_models.timeline_parse_workflow_pr_event_json(run_names, body, run_commit_sha, fallback_sha, is_running_or_handed_off, verdict, known_by_num_json, known_by_sha_json) }
#export_name("timelineFormatPrStatusLabel")
pub fn ui_models__timeline_format_pr_status_label(status : String, release_label : String?) -> String { @ui_models.timeline_format_pr_status_label(status, release_label) }
#export_name("timelineFoldPlanJson")
pub fn ui_models__timeline_fold_plan_json(input_json : String) -> String { @ui_models.timeline_fold_plan_json(input_json) }
#export_name("voiceNormalizePeerStateTag")
pub fn ui_models__voice_normalize_peer_state_tag(raw : String?) -> String? { @ui_models.voice_normalize_peer_state_tag(raw) }
#export_name("voiceExtractTrackSettingsJson")
pub fn ui_models__voice_extract_track_settings_json(raw_json : String, content_hint : String?) -> String { @ui_models.voice_extract_track_settings_json(raw_json, content_hint) }
#export_name("voiceClassifyDataChannelEventJson")
pub fn ui_models__voice_classify_dc_event_json(raw : String) -> String? { @ui_models.voice_classify_dc_event_json(raw) }
#export_name("voiceClassifySidebandEvent")
pub fn ui_models__voice_classify_sideband_event(kind : String) -> String? { @ui_models.voice_classify_sideband_event(kind) }
#export_name("voiceSamplePeerStatsJson")
pub fn ui_models__voice_sample_peer_stats_json(entries_json : String, seq : Int32, elapsed_ms : Double, at_ms : Double, local_track_id : String?, previous_json : String?) -> String { @ui_models.voice_sample_peer_stats_json(entries_json, seq, elapsed_ms, at_ms, local_track_id, previous_json) }
#export_name("voiceCollectorReduceEventJson")
pub fn ui_models__voice_collector_reduce_event_json(agg_json : String, kind : String, tag : String?, has_value : Bool, value : Double, started_at_ms : Double, at_ms : Double, max_events : Int32, current_events_len : Int32) -> String { @ui_models.voice_collector_reduce_event_json(agg_json, kind, tag, has_value, value, started_at_ms, at_ms, max_events, current_events_len) }
#export_name("voiceCollectorReduceSampleJson")
pub fn ui_models__voice_collector_reduce_sample_json(agg_json : String, sample_json : String, max_samples : Int32, current_samples_len : Int32) -> String { @ui_models.voice_collector_reduce_sample_json(agg_json, sample_json, max_samples, current_samples_len) }
#export_name("voiceFormatDiagnosticsSummaryJson")
pub fn ui_models__voice_format_diagnostics_summary_json(snapshot_json : String) -> String { @ui_models.voice_format_diagnostics_summary_json(snapshot_json) }
