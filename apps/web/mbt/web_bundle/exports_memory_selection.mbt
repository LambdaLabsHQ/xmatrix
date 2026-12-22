#export_name("alcHasLeadingHorizontalSpace")
pub fn memory_selection__alc_has_leading_horizontal_space(text : String) -> Bool { @memory_selection.alc_has_leading_horizontal_space(text) }
#export_name("alcSelectSummonAtCompletion")
pub fn memory_selection__alc_select_summon_at_completion(body : String, token_start : Int32, summons : FixedArray[@memory_selection.MbtSummonSpan]) -> Int32 { @memory_selection.alc_select_summon_at_completion(body, token_start, summons) }
#export_name("alcMatchLaunchFieldCandidate")
pub fn memory_selection__alc_match_launch_field_candidate(body : String, cursor : Int32) -> @memory_selection.MbtActiveLaunchField? { @memory_selection.alc_match_launch_field_candidate(body, cursor) }
#export_name("alcLaunchFieldPrefix")
pub fn memory_selection__alc_launch_field_prefix(word : String) -> Bool { @memory_selection.alc_launch_field_prefix(word) }
#export_name("alcFilterLaunchCandidateIndices")
pub fn memory_selection__alc_filter_launch_candidate_indices(candidates : FixedArray[@memory_selection.MbtLaunchCandidateFilterInput], query : String) -> FixedArray[Int32] { @memory_selection.alc_filter_launch_candidate_indices(candidates, query) }
#export_name("alcLaunchFieldCandidateIndices")
pub fn memory_selection__alc_launch_field_candidate_indices(candidates : FixedArray[@memory_selection.MbtLaunchCandidateFilterInput], query : String) -> FixedArray[Int32] { @memory_selection.alc_launch_field_candidate_indices(candidates, query) }
#export_name("alcInterleaveFieldIndices")
pub fn memory_selection__alc_interleave_field_indices(keys : FixedArray[String]) -> FixedArray[Int32] { @memory_selection.alc_interleave_field_indices(keys) }
#export_name("alcSummonStartIndices")
pub fn memory_selection__alc_summon_start_indices(candidates : FixedArray[@memory_selection.MbtLaunchCandidateFilterInput]) -> FixedArray[Int32] { @memory_selection.alc_summon_start_indices(candidates) }
#export_name("alcSummonConditionIndices")
pub fn memory_selection__alc_summon_condition_indices(candidates : FixedArray[@memory_selection.MbtLaunchCandidateFilterInput], query : String) -> FixedArray[Int32] { @memory_selection.alc_summon_condition_indices(candidates, query) }
#export_name("alcCompleteLaunchFragment")
pub fn memory_selection__alc_complete_launch_fragment(body : String, active_start : Int32, active_token_end : Int32, has_summon : Bool, summon_start : Int32, has_picked_harness : Bool, has_conditions : Bool, formatted_canonical : String) -> @memory_selection.MbtLaunchCompletionEdit { @memory_selection.alc_complete_launch_fragment(body, active_start, active_token_end, has_summon, summon_start, has_picked_harness, has_conditions, formatted_canonical) }
#export_name("alcIsSummonAlreadyLanded")
pub fn memory_selection__alc_is_summon_already_landed(summon_start : Int32, summon_end : Int32, pending_summons : FixedArray[@memory_selection.MbtPendingSummonSpan]) -> Bool { @memory_selection.alc_is_summon_already_landed(summon_start, summon_end, pending_summons) }
#export_name("csSelectionBackground")
pub fn memory_selection__cs_selection_background(color : String, alpha : Double) -> String { @memory_selection.cs_selection_background(color, alpha) }
#export_name("csCommentAnchorStyle")
pub fn memory_selection__cs_comment_anchor_style(color : String, active : Bool) -> String { @memory_selection.cs_comment_anchor_style(color, active) }
#export_name("csExtractReadingFocusRange")
pub fn memory_selection__cs_extract_reading_focus_range(body : String, actor_name : String) -> @memory_selection.MbtTextRange? { @memory_selection.cs_extract_reading_focus_range(body, actor_name) }
#export_name("csNormalizeRawOffsetForLf")
pub fn memory_selection__cs_normalize_raw_offset_for_lf(raw : String, offset : Int32) -> Int32 { @memory_selection.cs_normalize_raw_offset_for_lf(raw, offset) }
#export_name("csSliceHastTextNodeJson")
pub fn memory_selection__cs_slice_hast_text_node_json(node_json : String, text : String, from : Int32, to : Int32) -> String { @memory_selection.cs_slice_hast_text_node_json(node_json, text, from, to) }
#export_name("csCollectVisibleHastTextJson")
pub fn memory_selection__cs_collect_visible_hast_text_json(node_json : String) -> String { @memory_selection.cs_collect_visible_hast_text_json(node_json) }
#export_name("csExtractRunsAndCodeSpansJson")
pub fn memory_selection__cs_extract_runs_and_code_spans_json(tree_json : String, raw_source : String?) -> String { @memory_selection.cs_extract_runs_and_code_spans_json(tree_json, raw_source) }
#export_name("csWrapSelectionsAndCollectHostsJson")
pub fn memory_selection__cs_wrap_selections_and_collect_hosts_json(tree_json : String, mapped_ranges_json : String) -> @memory_selection.MbtWrapAndHostsResult { @memory_selection.cs_wrap_selections_and_collect_hosts_json(tree_json, mapped_ranges_json) }
#export_name("csCollectSplittableHostAnchorEndsJson")
pub fn memory_selection__cs_collect_splittable_host_anchor_ends_json(tree_json : String, ids_by_host_json : String) -> String { @memory_selection.cs_collect_splittable_host_anchor_ends_json(tree_json, ids_by_host_json) }
#export_name("csEmitInlineCommentSlotsJson")
pub fn memory_selection__cs_emit_inline_comment_slots_json(tree_json : String, ids_by_host_json : String, unowned_ids_json : String, split_plans_json : String) -> String { @memory_selection.cs_emit_inline_comment_slots_json(tree_json, ids_by_host_json, unowned_ids_json, split_plans_json) }
#export_name("dspStripVersionPrefix")
pub fn memory_selection__dsp_strip_version_prefix(version : String) -> String { @memory_selection.dsp_strip_version_prefix(version) }
#export_name("dspPollIntervalMs")
pub fn memory_selection__dsp_poll_interval_ms(elapsed_ms : Double) -> Int32 { @memory_selection.dsp_poll_interval_ms(elapsed_ms) }
#export_name("dspInferDaemonPhase")
pub fn memory_selection__dsp_infer_daemon_phase(has_status : Bool, phase : String, state : String, message : String) -> String? { @memory_selection.dsp_infer_daemon_phase(has_status, phase, state, message) }
#export_name("dspDeriveSetupProgress")
pub fn memory_selection__dsp_derive_setup_progress(input : @memory_selection.MbtDesktopSetupInput, strings : @memory_selection.MbtDesktopSetupStrings) -> @memory_selection.MbtDesktopSetupProgress { @memory_selection.dsp_derive_setup_progress(input, strings) }
#export_name("dssCollaboratorKeyOf")
pub fn memory_selection__dss_collaborator_key_of(collaborator : @memory_selection.MbtStandbyCollaborator) -> @memory_selection.MbtStandbyCollaboratorKey { @memory_selection.dss_collaborator_key_of(collaborator) }
#export_name("dssParseResponseJson")
pub fn memory_selection__dss_parse_response_json(raw_json : String) -> @memory_selection.MbtParsedStandbyResponse { @memory_selection.dss_parse_response_json(raw_json) }
#export_name("dssSummarizeRegistrations")
pub fn memory_selection__dss_summarize_registrations(is_success : Bool, is_error : Bool, registrations : FixedArray[@memory_selection.MbtStandbyRegistrationFact]) -> @memory_selection.MbtSpaceAgentCatalogSnapshot { @memory_selection.dss_summarize_registrations(is_success, is_error, registrations) }
#export_name("dssBuildStandbyQuerySnapshot")
pub fn memory_selection__dss_build_standby_query_snapshot(collaborator : @memory_selection.MbtStandbyCollaborator?, candidates : FixedArray[@memory_selection.MbtStandbyCollaborator], loading : Bool, error : Bool, loaded : Bool) -> @memory_selection.MbtStandbyQuerySnapshot { @memory_selection.dss_build_standby_query_snapshot(collaborator, candidates, loading, error, loaded) }
#export_name("dssProjectCollaboratorHint")
pub fn memory_selection__dss_project_collaborator_hint(collaborator : @memory_selection.MbtStandbyCollaborator?) -> @memory_selection.MbtStandbyCollaboratorHint? { @memory_selection.dss_project_collaborator_hint(collaborator) }
#export_name("dssResolvePanelState")
pub fn memory_selection__dss_resolve_panel_state(standby : @memory_selection.MbtStandbyQuerySnapshot, catalog : @memory_selection.MbtSpaceAgentCatalogSnapshot, allow_switch : Bool) -> @memory_selection.MbtDraftStandbyPanelState { @memory_selection.dss_resolve_panel_state(standby, catalog, allow_switch) }
#export_name("dssSnapshotHasReadySlot")
pub fn memory_selection__dss_snapshot_has_ready_slot(collaborator : @memory_selection.MbtStandbyCollaborator?, candidates : FixedArray[@memory_selection.MbtStandbyCollaborator]) -> Bool { @memory_selection.dss_snapshot_has_ready_slot(collaborator, candidates) }
#export_name("dssIsReadyExpired")
pub fn memory_selection__dss_is_ready_expired(has_ready_observed_at : Bool, ready_observed_at : Double, now_ms : Double, ttl_ms : Double) -> Bool { @memory_selection.dss_is_ready_expired(has_ready_observed_at, ready_observed_at, now_ms, ttl_ms) }
#export_name("dssDowngradeExpiredReady")
pub fn memory_selection__dss_downgrade_expired_ready(collaborator : @memory_selection.MbtStandbyCollaborator?, candidates : FixedArray[@memory_selection.MbtStandbyCollaborator]) -> @memory_selection.MbtDowngradedStandbySnapshot { @memory_selection.dss_downgrade_expired_ready(collaborator, candidates) }
#export_name("dssResolveCommittedRollback")
pub fn memory_selection__dss_resolve_committed_rollback(committed : @memory_selection.MbtCommittedStandbySnapshot, now_ms : Double, ttl_ms : Double) -> @memory_selection.MbtCommittedStandbySnapshot { @memory_selection.dss_resolve_committed_rollback(committed, now_ms, ttl_ms) }
#export_name("dssApplyOptimisticSwitch")
pub fn memory_selection__dss_apply_optimistic_switch(candidate : @memory_selection.MbtStandbyCollaborator, candidates : FixedArray[@memory_selection.MbtStandbyCollaborator]) -> @memory_selection.MbtOptimisticSwitchResult { @memory_selection.dss_apply_optimistic_switch(candidate, candidates) }
#export_name("dssDecodeStandbyCommitJson")
pub fn memory_selection__dss_decode_standby_commit_json(raw_json : String, requested_preferred : @memory_selection.MbtStandbyCollaboratorKey?, now_ms : Double) -> @memory_selection.MbtDecodedStandbyCommit { @memory_selection.dss_decode_standby_commit_json(raw_json, requested_preferred, now_ms) }
#export_name("dssCreateEmptyScopedView")
pub fn memory_selection__dss_create_empty_scoped_view(scope_key : String, loading : Bool) -> @memory_selection.MbtScopedStandbyView { @memory_selection.dss_create_empty_scoped_view(scope_key, loading) }
#export_name("dssProjectScopedView")
pub fn memory_selection__dss_project_scoped_view(view : @memory_selection.MbtScopedStandbyView, scope_key : String, will_fetch : Bool) -> @memory_selection.MbtScopedStandbyView { @memory_selection.dss_project_scoped_view(view, scope_key, will_fetch) }
#export_name("flmEarliestMessageMs")
pub fn memory_selection__flm_earliest_message_ms(timed : FixedArray[@memory_selection.MbtTimedFlowMemoryMessage]) -> @memory_selection.MbtEarliestMsResult { @memory_selection.flm_earliest_message_ms(timed) }
#export_name("flmResolveOwnerMessageId")
pub fn memory_selection__flm_resolve_owner_message_id(has_timestamp : Bool, timestamp_ms : Double, timed : FixedArray[@memory_selection.MbtTimedFlowMemoryMessage], last_message_id : String?, actor_kind : String, actor_id : String, has_older_messages : Bool, has_explicit_window_start : Bool, has_window_start_ms : Bool, window_start_ms : Double) -> String? { @memory_selection.flm_resolve_owner_message_id(has_timestamp, timestamp_ms, timed, last_message_id, actor_kind, actor_id, has_older_messages, has_explicit_window_start, has_window_start_ms, window_start_ms) }
#export_name("flmAssignEntries")
pub fn memory_selection__flm_assign_entries(entries : FixedArray[@memory_selection.MbtFlowMemoryEntryInput], timed : FixedArray[@memory_selection.MbtTimedFlowMemoryMessage], edited_page_ids : FixedArray[String], referenced_page_ids : FixedArray[String], embedded_section_keys : FixedArray[String], exclude_page_id : String?, has_older_messages : Bool) -> @memory_selection.MbtFlowMemoryAssignResult { @memory_selection.flm_assign_entries(entries, timed, edited_page_ids, referenced_page_ids, embedded_section_keys, exclude_page_id, has_older_messages) }
#export_name("mdmCompactRichDiffDocJson")
pub fn memory_selection__mdm_compact_rich_diff_doc_json(doc_json : String, min_line_chars : Int32, lead_context : Int32, tail_context : Int32, bridge_side : Int32, min_saved_chars : Int32) -> @memory_selection.MbtCompactRichDiffResult { @memory_selection.mdm_compact_rich_diff_doc_json(doc_json, min_line_chars, lead_context, tail_context, bridge_side, min_saved_chars) }
#export_name("mdmClipRichDiffPreviewDocJson")
pub fn memory_selection__mdm_clip_rich_diff_preview_doc_json(doc_json : String, lead_chars : Int32) -> String { @memory_selection.mdm_clip_rich_diff_preview_doc_json(doc_json, lead_chars) }
#export_name("mdmShouldFoldRemovedRichDiff")
pub fn memory_selection__mdm_should_fold_removed_rich_diff(kind : String, plain_text : String) -> Bool { @memory_selection.mdm_should_fold_removed_rich_diff(kind, plain_text) }
#export_name("mdmFormatFoldedTextPreview")
pub fn memory_selection__mdm_format_folded_text_preview(text : String, max_chars : Int32) -> String { @memory_selection.mdm_format_folded_text_preview(text, max_chars) }
#export_name("mdmShouldAwaitRevisionSummary")
pub fn memory_selection__mdm_should_await_revision_summary(activity : String, has_doc : Bool, has_revision_result : Bool, summary_revision : Int32, head_revision : Int32, has_created_ms : Bool, created_ms : Double, now_ms : Double) -> Bool { @memory_selection.mdm_should_await_revision_summary(activity, has_doc, has_revision_result, summary_revision, head_revision, has_created_ms, created_ms, now_ms) }
#export_name("msmNormalizeMemoryMatchText")
pub fn memory_selection__msm_normalize_memory_match_text(text : String) -> String { @memory_selection.msm_normalize_memory_match_text(text) }
#export_name("msmSplitSectionProseBlocks")
pub fn memory_selection__msm_split_section_prose_blocks(full_body : String, body_start : Int32, body_end : Int32) -> FixedArray[@memory_selection.MbtSectionProseBlock] { @memory_selection.msm_split_section_prose_blocks(full_body, body_start, body_end) }
#export_name("msmFindMemoryProseBlockRange")
pub fn memory_selection__msm_find_memory_prose_block_range(markdown : String, query_text : String) -> @memory_selection.MbtTextRange? { @memory_selection.msm_find_memory_prose_block_range(markdown, query_text) }
#export_name("msmResolveDiffFocusTexts")
pub fn memory_selection__msm_resolve_diff_focus_texts(entries : FixedArray[@memory_selection.MbtDiffFocusEntry], has_target_section : Bool, target_section_id : String, has_clicked_index : Bool, clicked_index : Int32) -> FixedArray[String] { @memory_selection.msm_resolve_diff_focus_texts(entries, has_target_section, target_section_id, has_clicked_index, clicked_index) }
#export_name("msmPrepareSectionSlice")
pub fn memory_selection__msm_prepare_section_slice(body : String, is_preamble : Bool, block_id : String, block_title : String, block_depth : Int32, block_start : Int32, block_end : Int32, section_start : Int32, section_end : Int32, focus_texts : FixedArray[String], has_max_blocks : Bool, max_blocks : Int32, has_context_blocks : Bool, context_blocks : Int32) -> @memory_selection.MbtSliceWindowPrep { @memory_selection.msm_prepare_section_slice(body, is_preamble, block_id, block_title, block_depth, block_start, block_end, section_start, section_end, focus_texts, has_max_blocks, max_blocks, has_context_blocks, context_blocks) }
#export_name("msmFinalizeSectionSlice")
pub fn memory_selection__msm_finalize_section_slice(body : String, is_preamble : Bool, block_id : String, block_title : String, block_start : Int32, section_start : Int32, section_end : Int32, heading_line : String?, prose_blocks : FixedArray[@memory_selection.MbtSectionProseBlock], start_block : Int32, end_block : Int32, omitted_before : Int32, omitted_after : Int32) -> @memory_selection.MbtMemorySectionSlice { @memory_selection.msm_finalize_section_slice(body, is_preamble, block_id, block_title, block_start, section_start, section_end, heading_line, prose_blocks, start_block, end_block, omitted_before, omitted_after) }
#export_name("msmFormatSectionForSave")
pub fn memory_selection__msm_format_section_for_save(heading_line : String?, edited_text : String) -> String { @memory_selection.msm_format_section_for_save(heading_line, edited_text) }
#export_name("msmBuildSavePayload")
pub fn memory_selection__msm_build_save_payload(page_body : String, slice : @memory_selection.MbtMemorySectionSlice, edited_text : String) -> @memory_selection.MbtSliceSavePayload { @memory_selection.msm_build_save_payload(page_body, slice, edited_text) }
#export_name("msmAdvanceSliceAfterSave")
pub fn memory_selection__msm_advance_slice_after_save(page_body : String, slice : @memory_selection.MbtMemorySectionSlice, edited_text : String) -> @memory_selection.MbtAdvanceSliceResult { @memory_selection.msm_advance_slice_after_save(page_body, slice, edited_text) }
#export_name("msmReconcileSlice")
pub fn memory_selection__msm_reconcile_slice(server_body : String, expected_page_body : String, next_slice : @memory_selection.MbtMemorySectionSlice, has_sec : Bool, sec_start : Int32, sec_end : Int32) -> @memory_selection.MbtMemorySectionSlice? { @memory_selection.msm_reconcile_slice(server_body, expected_page_body, next_slice, has_sec, sec_start, sec_end) }
#export_name("msmExtractEditedSlices")
pub fn memory_selection__msm_extract_edited_slices(glimpses : FixedArray[@memory_selection.MbtEditedGlimpseInput]) -> FixedArray[@memory_selection.MbtEditedMemorySliceTarget] { @memory_selection.msm_extract_edited_slices(glimpses) }
#export_name("msmStripRedundantLeadingHeading")
pub fn memory_selection__msm_strip_redundant_leading_heading(markdown : String, page_title : String, section_title : String?) -> String { @memory_selection.msm_strip_redundant_leading_heading(markdown, page_title, section_title) }
#export_name("msmCompactPreviewText")
pub fn memory_selection__msm_compact_preview_text(markdown : String) -> @memory_selection.MbtCompactPreviewResult { @memory_selection.msm_compact_preview_text(markdown) }
#export_name("pdhAttachmentPlaceFromSrc")
pub fn memory_selection__pdh_attachment_place_from_src(src : String, media_hash : String?) -> @memory_selection.MbtAttachmentPlace { @memory_selection.pdh_attachment_place_from_src(src, media_hash) }
#export_name("pdhMessageUrlTransform")
pub fn memory_selection__pdh_message_url_transform(url : String, is_media_hash : Bool, is_valid_github_ref : Bool) -> String { @memory_selection.pdh_message_url_transform(url, is_media_hash, is_valid_github_ref) }
#export_name("pdhIsAttachmentPictureRowJson")
pub fn memory_selection__pdh_is_attachment_picture_row_json(node_json : String, media_hashes_json : String) -> Bool { @memory_selection.pdh_is_attachment_picture_row_json(node_json, media_hashes_json) }
#export_name("pdhPageJsonToHastJson")
pub fn memory_selection__pdh_page_json_to_hast_json(doc_json : String, allow_pending_streaming_link : Bool, initial_norn_run_count : Int32, media_hashes_json : String, valid_github_urls_json : String, lone_ref_urls_json : String, norn_run_infos_json : String) -> @memory_selection.MbtPageJsonToHastResult { @memory_selection.pdh_page_json_to_hast_json(doc_json, allow_pending_streaming_link, initial_norn_run_count, media_hashes_json, valid_github_urls_json, lone_ref_urls_json, norn_run_infos_json) }
#export_name("scNormalizeSlashToken")
pub fn memory_selection__sc_normalize_slash_token(token : String) -> String { @memory_selection.sc_normalize_slash_token(token) }
#export_name("scFindActiveSlashCommand")
pub fn memory_selection__sc_find_active_slash_command(draft : String, cursor : Int32) -> @memory_selection.MbtActiveSlashCommand? { @memory_selection.sc_find_active_slash_command(draft, cursor) }
#export_name("scBuildSlashCommands")
pub fn memory_selection__sc_build_slash_commands(targets : FixedArray[@memory_selection.MbtSlashTargetSortKey], options : FixedArray[@memory_selection.MbtRawSlashOption]) -> FixedArray[@memory_selection.MbtBuiltSlashCommand] { @memory_selection.sc_build_slash_commands(targets, options) }
#export_name("scFilterSlashCommandIndices")
pub fn memory_selection__sc_filter_slash_command_indices(commands : FixedArray[@memory_selection.MbtSlashFilterCommandInput], query : String) -> FixedArray[Int32] { @memory_selection.sc_filter_slash_command_indices(commands, query) }
#export_name("scFilterSlashTargetIndices")
pub fn memory_selection__sc_filter_slash_target_indices(targets : FixedArray[@memory_selection.MbtSlashFilterTargetInput], query : String) -> FixedArray[Int32] { @memory_selection.sc_filter_slash_target_indices(targets, query) }
#export_name("scCompleteSlashCommandToken")
pub fn memory_selection__sc_complete_slash_command_token(draft : String, cursor : Int32, token : String) -> @memory_selection.MbtSlashCompletionEdit { @memory_selection.sc_complete_slash_command_token(draft, cursor, token) }
#export_name("scCompleteSlashCommandTarget")
pub fn memory_selection__sc_complete_slash_command_target(draft : String, cursor : Int32, token : String, mention : String) -> @memory_selection.MbtSlashCompletionEdit { @memory_selection.sc_complete_slash_command_target(draft, cursor, token, mention) }
#export_name("stabilizeStreamingMarkdownLinks")
pub fn memory_selection__stabilize_streaming_markdown_links(markdown : String) -> @memory_selection.MbtStabilizedStreamingLinks { @memory_selection.stabilize_streaming_markdown_links(markdown) }
