#export_name("atodLiveSyncDelayMs")
pub fn cache_history_models__atod_live_sync_delay_ms(held : Bool, failed : Bool, refresh_interval_ms : Int32, prev_failures : Int32) -> @cache_history_models.MbtLiveSyncDelayResult { @cache_history_models.atod_live_sync_delay_ms(held, failed, refresh_interval_ms, prev_failures) }
#export_name("atodIsExactInstanceId")
pub fn cache_history_models__atod_is_exact_instance_id(value : String) -> Bool { @cache_history_models.atod_is_exact_instance_id(value) }
#export_name("atodBoundedReason")
pub fn cache_history_models__atod_bounded_reason(has_value : Bool, is_string : Bool, value : String) -> @cache_history_models.MbtBoundedReasonResult { @cache_history_models.atod_bounded_reason(has_value, is_string, value) }
#export_name("atodPlanHistoryRequests")
pub fn cache_history_models__atod_plan_history_requests(candidates : FixedArray[String], max_instances : Int32) -> @cache_history_models.MbtTraceRequestPlan { @cache_history_models.atod_plan_history_requests(candidates, max_instances) }
#export_name("atodValidateBootstrapConfig")
pub fn cache_history_models__atod_validate_bootstrap_config(limit : Double, head_limit : Double, wait_ms : Double, concurrency : Double, timeout_ms : Double) -> String? { @cache_history_models.atod_validate_bootstrap_config(limit, head_limit, wait_ms, concurrency, timeout_ms) }
#export_name("atodValidateResponseEnvelope")
pub fn cache_history_models__atod_validate_response_envelope(expected_instance_id : String, limit : Double, is_plain_record : Bool, availability : String, complete_is_bool : Bool, complete : Bool, cursor_is_null : Bool, events_is_array : Bool, events_len : Int32, reason_valid : Bool, has_next_cursor : Bool, next_cursor_is_string : Bool, next_cursor : String) -> @cache_history_models.MbtTraceEnvelopeResult { @cache_history_models.atod_validate_response_envelope(expected_instance_id, limit, is_plain_record, availability, complete_is_bool, complete, cursor_is_null, events_is_array, events_len, reason_valid, has_next_cursor, next_cursor_is_string, next_cursor) }
#export_name("atodMergeHistoryResponsesPlan")
pub fn cache_history_models__atod_merge_history_responses_plan(requested_ids : FixedArray[String], resp_instance_ids : FixedArray[String], resp_availabilities : FixedArray[String], resp_completes : FixedArray[Bool], resp_event_ids : FixedArray[FixedArray[String]]) -> @cache_history_models.MbtMergedTracePlan { @cache_history_models.atod_merge_history_responses_plan(requested_ids, resp_instance_ids, resp_availabilities, resp_completes, resp_event_ids) }
#export_name("atodStatusCopy")
pub fn cache_history_models__atod_status_copy(phase : String, complete : Bool, has_next_cursor : Bool, has_stale_since : Bool, reason : String) -> @cache_history_models.MbtTraceStatusCopy? { @cache_history_models.atod_status_copy(phase, complete, has_next_cursor, has_stale_since, reason) }
#export_name("atodHoldReadThroughFailure")
pub fn cache_history_models__atod_hold_read_through_failure(has_prev : Bool, prev_phase : String, prev_complete : Bool, prev_has_stale_since : Bool, prev_stale_since : Double, next_phase : String, next_reason : String, now : Double, grace_ms : Double) -> @cache_history_models.MbtHeldTraceFailure { @cache_history_models.atod_hold_read_through_failure(has_prev, prev_phase, prev_complete, prev_has_stale_since, prev_stale_since, next_phase, next_reason, now, grace_ms) }
#export_name("atodOlderPageErrorCopy")
pub fn cache_history_models__atod_older_page_error_copy(phase : String, reason : String) -> String { @cache_history_models.atod_older_page_error_copy(phase, reason) }
#export_name("atodBoundedHttpFailureCode")
pub fn cache_history_models__atod_bounded_http_failure_code(has_code : Bool, raw_code : String, status : Int32) -> String { @cache_history_models.atod_bounded_http_failure_code(has_code, raw_code, status) }
#export_name("atodPickNewestOrderWatermark")
pub fn cache_history_models__atod_pick_newest_order_watermark(stream_ids : FixedArray[String], sequences : FixedArray[Double], has_prior : Bool, prior_stream_id : String, prior_sequence : Double) -> @cache_history_models.MbtOrderWatermarkResult { @cache_history_models.atod_pick_newest_order_watermark(stream_ids, sequences, has_prior, prior_stream_id, prior_sequence) }
#export_name("ccrNextCatalogLeases")
pub fn cache_history_models__ccr_next_catalog_leases(held_key : String, held_session : String, held_space_ids : FixedArray[String], held_lease_ids : FixedArray[Int32], session : String, space_ids : FixedArray[String], serial_start : Int32) -> @cache_history_models.MbtCatalogLeasesPlan { @cache_history_models.ccr_next_catalog_leases(held_key, held_session, held_space_ids, held_lease_ids, session, space_ids, serial_start) }
#export_name("ccrCoalesceCatalogChanges")
pub fn cache_history_models__ccr_coalesce_catalog_changes(details : FixedArray[@cache_history_models.MbtCatalogChangeDetail]) -> FixedArray[@cache_history_models.MbtCatalogChangeDetail] { @cache_history_models.ccr_coalesce_catalog_changes(details) }
#export_name("ccrQueryCatalogRevision")
pub fn cache_history_models__ccr_query_catalog_revision(page_revisions : FixedArray[Double]) -> Double { @cache_history_models.ccr_query_catalog_revision(page_revisions) }
#export_name("ccrPlanObserveRevision")
pub fn cache_history_models__ccr_plan_observe_revision(revision : Double, current_watermark : Double, has_source : Bool, prev_stale_refetch : Double, is_source_search : Bool) -> @cache_history_models.MbtObserveRevisionPlan { @cache_history_models.ccr_plan_observe_revision(revision, current_watermark, has_source, prev_stale_refetch, is_source_search) }
#export_name("ccrIsSearchCatalogQuery")
pub fn cache_history_models__ccr_is_search_catalog_query(seg5 : String, seg6 : String) -> Bool { @cache_history_models.ccr_is_search_catalog_query(seg5, seg6) }
#export_name("ccrIsConversationList")
pub fn cache_history_models__ccr_is_conversation_list(seg6 : String, seg7 : String, seg8_is_null : Bool, seg9 : String) -> Bool { @cache_history_models.ccr_is_conversation_list(seg6, seg7, seg8_is_null, seg9) }
#export_name("ccrInConversationList")
pub fn cache_history_models__ccr_in_conversation_list(channel_space_id : String, space_id : String, has_intake_of : Bool, intake_of_is_string : Bool, intake_of : String, has_viewer : Bool, viewer_id : String) -> Bool { @cache_history_models.ccr_in_conversation_list(channel_space_id, space_id, has_intake_of, intake_of_is_string, intake_of, has_viewer, viewer_id) }
#export_name("ccrPlanMessageQueryMoves")
pub fn cache_history_models__ccr_plan_message_query_moves(messages : FixedArray[@cache_history_models.MbtCatalogMessageEvent], listed_ids : FixedArray[String], listed_own_activity_at : FixedArray[String], initial_first_id : String, is_flat : Bool, is_conversations : Bool, has_pages : Bool, awaited_ids : FixedArray[String], fallback_channel_ids : FixedArray[String], fallback_in_list : FixedArray[Bool], fallback_activity_at : FixedArray[String]) -> @cache_history_models.MbtCatalogMessageMovePlan { @cache_history_models.ccr_plan_message_query_moves(messages, listed_ids, listed_own_activity_at, initial_first_id, is_flat, is_conversations, has_pages, awaited_ids, fallback_channel_ids, fallback_in_list, fallback_activity_at) }
#export_name("ccrPlanResolveChunks")
pub fn cache_history_models__ccr_plan_resolve_chunks(unknown_ids : FixedArray[String], limit : Int32) -> FixedArray[FixedArray[String]] { @cache_history_models.ccr_plan_resolve_chunks(unknown_ids, limit) }
#export_name("ccrPlanCommitResolve")
pub fn cache_history_models__ccr_plan_commit_resolve(has_held : Bool, held_generation : Int32, generation : Int32, fresh : Bool, committed_size : Int32, max_size : Int32) -> @cache_history_models.MbtCommitResolvePlan { @cache_history_models.ccr_plan_commit_resolve(has_held, held_generation, generation, fresh, committed_size, max_size) }
#export_name("chCalendarDayNumber")
pub fn cache_history_models__ch_calendar_day_number(year : Int32, month : Int32, day : Int32) -> Int32 { @cache_history_models.ch_calendar_day_number(year, month, day) }
#export_name("chClassifyTimestampBucket")
pub fn cache_history_models__ch_classify_timestamp_bucket(msg_year : Int32, msg_month : Int32, msg_day : Int32, ref_year : Int32, ref_month : Int32, ref_day : Int32) -> String { @cache_history_models.ch_classify_timestamp_bucket(msg_year, msg_month, msg_day, ref_year, ref_month, ref_day) }
#export_name("chSamePositionCursor")
pub fn cache_history_models__ch_same_position_cursor(has_left : Bool, left_pos : String, left_has_id : Bool, left_id : String, has_right : Bool, right_pos : String, right_has_id : Bool, right_id : String) -> Bool { @cache_history_models.ch_same_position_cursor(has_left, left_pos, left_has_id, left_id, has_right, right_pos, right_has_id, right_id) }
#export_name("chComparePositionCursors")
pub fn cache_history_models__ch_compare_position_cursors(left_pos : String, left_id : String, right_pos : String, right_id : String) -> Int32 { @cache_history_models.ch_compare_position_cursors(left_pos, left_id, right_pos, right_id) }
#export_name("chEarliestPositionCursorIndex")
pub fn cache_history_models__ch_earliest_position_cursor_index(positions : FixedArray[String], message_ids : FixedArray[String]) -> Int32 { @cache_history_models.ch_earliest_position_cursor_index(positions, message_ids) }
#export_name("chPickPositionCursor")
pub fn cache_history_models__ch_pick_position_cursor(has_left : Bool, left_pos : String, left_id : String, has_right : Bool, right_pos : String, right_id : String, sign : Int32) -> Int32 { @cache_history_models.ch_pick_position_cursor(has_left, left_pos, left_id, has_right, right_pos, right_id, sign) }
#export_name("chHistoryPageProvesSequenceHead")
pub fn cache_history_models__ch_history_page_proves_sequence_head(has_more : Bool, has_after_seq : Bool, has_before_seq : Bool, has_before_pos : Bool, has_before : Bool) -> Bool { @cache_history_models.ch_history_page_proves_sequence_head(has_more, has_after_seq, has_before_seq, has_before_pos, has_before) }
#export_name("chResolveEffectivePresentedHead")
pub fn cache_history_models__ch_resolve_effective_presented_head(presented_head : Double, has_confirmed : Bool, confirmed_head : Double) -> Double { @cache_history_models.ch_resolve_effective_presented_head(presented_head, has_confirmed, confirmed_head) }
#export_name("chResolveIncrementalCatchUpWatermark")
pub fn cache_history_models__ch_resolve_incremental_catch_up_watermark(has_confirmed : Bool, confirmed_head : Double, has_gap : Bool, manifest_gap : Double, sparse_tail : Bool, force_refresh : Bool, tail_contiguous : Bool) -> @cache_history_models.MbtOptionalSafeInt { @cache_history_models.ch_resolve_incremental_catch_up_watermark(has_confirmed, confirmed_head, has_gap, manifest_gap, sparse_tail, force_refresh, tail_contiguous) }
#export_name("chPlanEditedHistoryMessage")
pub fn cache_history_models__ch_plan_edited_history_message(held_recalled_or_deleted : Bool, edit_has_moved_at : Bool, edit_moved_at : String, held_moved_at : String, edit_edited_at : String, held_edited_at : String, edit_timestamp_valid : Bool, has_held_version : Bool, held_version : Double, has_incoming_version : Bool, incoming_version : Double, can_apply_edit_by_time : Bool, same_human_editor : Bool, held_has_prev_body : Bool, held_prev_body_differs_from_edit : Bool, edit_has_prev_body : Bool, edit_prev_body_differs_from_edit : Bool, held_has_body : Bool, edit_has_body : Bool, held_body_differs_from_edit : Bool) -> @cache_history_models.MbtEditedHistoryPlan { @cache_history_models.ch_plan_edited_history_message(held_recalled_or_deleted, edit_has_moved_at, edit_moved_at, held_moved_at, edit_edited_at, held_edited_at, edit_timestamp_valid, has_held_version, held_version, has_incoming_version, incoming_version, can_apply_edit_by_time, same_human_editor, held_has_prev_body, held_prev_body_differs_from_edit, edit_has_prev_body, edit_prev_body_differs_from_edit, held_has_body, edit_has_body, held_body_differs_from_edit) }
#export_name("chPlanWithHeldJudgments")
pub fn cache_history_models__ch_plan_with_held_judgments(recall_winner : String, incoming_is_older_edit : Bool, held_has_moved_at : Bool, incoming_has_moved_at : Bool, held_has_pos : Bool, inc_has_pos : Bool, held_has_parent : Bool, inc_has_parent : Bool, held_has_after : Bool, inc_has_after : Bool, held_has_cmd : Bool, inc_has_cmd : Bool, held_has_qstate : Bool, inc_has_qstate : Bool, held_has_ann : Bool, inc_has_ann : Bool, held_has_att : Bool, inc_has_att : Bool, held_att_nonempty : Bool, inc_att_empty_array : Bool, inc_ver_lte_held_ver : Bool, held_has_prev_body_str : Bool, inc_has_prev_body : Bool, both_body_str_equal : Bool, held_prev_differs_from_inc_body : Bool) -> @cache_history_models.MbtHeldJudgmentsPlan { @cache_history_models.ch_plan_with_held_judgments(recall_winner, incoming_is_older_edit, held_has_moved_at, incoming_has_moved_at, held_has_pos, inc_has_pos, held_has_parent, inc_has_parent, held_has_after, inc_has_after, held_has_cmd, inc_has_cmd, held_has_qstate, inc_has_qstate, held_has_ann, inc_has_ann, held_has_att, inc_has_att, held_att_nonempty, inc_att_empty_array, inc_ver_lte_held_ver, held_has_prev_body_str, inc_has_prev_body, both_body_str_equal, held_prev_differs_from_inc_body) }
#export_name("chResolveAppliedChannelHasOlder")
pub fn cache_history_models__ch_resolve_applied_channel_has_older(has_held_older : Bool, held_has_older : Bool, incoming_has_older : Bool, has_held_rev : Bool, held_rev : Double, has_inc_rev : Bool, inc_rev : Double, has_held_cursor : Bool, held_cursor_pos : String, held_cursor_id : String, has_inc_cursor_id : Bool, inc_cursor_pos : String, inc_cursor_id : String, held_contains_inc_boundary : Bool) -> Bool { @cache_history_models.ch_resolve_applied_channel_has_older(has_held_older, held_has_older, incoming_has_older, has_held_rev, held_rev, has_inc_rev, inc_rev, has_held_cursor, held_cursor_pos, held_cursor_id, has_inc_cursor_id, inc_cursor_pos, inc_cursor_id, held_contains_inc_boundary) }
#export_name("chbHistoryRevisionFloor")
pub fn cache_history_models__chb_history_revision_floor(has_content_rev : Bool, content_rev : Double, has_pending_rev : Bool, pending_rev : Double) -> @cache_history_models.MbtOptionalSafeInt { @cache_history_models.chb_history_revision_floor(has_content_rev, content_rev, has_pending_rev, pending_rev) }
#export_name("chbCanAcceptDelta")
pub fn cache_history_models__chb_can_accept_delta(held_has_pending : Bool, held_has_rev : Bool, held_rev : Double, base_has_rev : Bool, base_rev : Double, page_has_rev : Bool, page_rev : Double) -> Bool { @cache_history_models.chb_can_accept_delta(held_has_pending, held_has_rev, held_rev, base_has_rev, base_rev, page_has_rev, page_rev) }
#export_name("chbPlanCommitMeta")
pub fn cache_history_models__chb_plan_commit_meta(has_held : Bool, held_has_rev : Bool, held_rev : Double, held_has_pending : Bool, held_pending : Double, held_has_older : Bool, held_has_head_seq : Bool, held_head_seq : Double, held_older_unverified : Bool, held_provisional : Bool, held_has_prov_rev : Bool, held_prov_rev : Double, is_replace : Bool, has_opt_older : Bool, opt_older : Bool, opt_rev_kind : Int32, opt_rev : Double, has_opt_pending : Bool, opt_pending : Double, has_opt_head_seq : Bool, opt_head_seq : Double, has_opt_unverified : Bool, opt_unverified : Bool, opt_prov_kind : Int32, has_opt_prov_rev : Bool, opt_prov_rev : Double, same_cursor : Bool, rows_unchanged : Bool) -> @cache_history_models.MbtHistoryBookCommitPlan { @cache_history_models.chb_plan_commit_meta(has_held, held_has_rev, held_rev, held_has_pending, held_pending, held_has_older, held_has_head_seq, held_head_seq, held_older_unverified, held_provisional, held_has_prov_rev, held_prov_rev, is_replace, has_opt_older, opt_older, opt_rev_kind, opt_rev, has_opt_pending, opt_pending, has_opt_head_seq, opt_head_seq, has_opt_unverified, opt_unverified, opt_prov_kind, has_opt_prov_rev, opt_prov_rev, same_cursor, rows_unchanged) }
#export_name("chbPlanApplyPage")
pub fn cache_history_models__chb_plan_apply_page(has_held : Bool, held_has_floor : Bool, held_has_rev : Bool, held_rev : Double, held_provisional : Bool, is_rebuild : Bool, has_content_rev : Bool, content_rev : Double, has_history_head_seq : Bool, history_head_seq : Double, newest_msg_seq : Double, has_coverage : Bool, coverage_head : Double, coverage_catalog : Double) -> @cache_history_models.MbtApplyPagePlan { @cache_history_models.chb_plan_apply_page(has_held, held_has_floor, held_has_rev, held_rev, held_provisional, is_rebuild, has_content_rev, content_rev, has_history_head_seq, history_head_seq, newest_msg_seq, has_coverage, coverage_head, coverage_catalog) }
#export_name("chbPlanWarmPage")
pub fn cache_history_models__chb_plan_warm_page(has_held : Bool, held_provisional : Bool, held_has_rev : Bool, held_rev : Double, held_head_seq : Double, incoming_has_rev : Bool, incoming_rev : Double, incoming_head_seq : Double) -> String { @cache_history_models.chb_plan_warm_page(has_held, held_provisional, held_has_rev, held_rev, held_head_seq, incoming_has_rev, incoming_rev, incoming_head_seq) }
#export_name("chbPlanSocketUpdate")
pub fn cache_history_models__chb_plan_socket_update(has_held : Bool, same_channel : Bool, held_has_floor : Bool, held_floor : Double, held_has_rev : Bool, held_rev : Double, incoming_has_rev : Bool, incoming_rev : Double, has_edit : Bool, has_prior : Bool, same_body : Bool) -> @cache_history_models.MbtSocketUpdatePlan { @cache_history_models.chb_plan_socket_update(has_held, same_channel, held_has_floor, held_floor, held_has_rev, held_rev, incoming_has_rev, incoming_rev, has_edit, has_prior, same_body) }
#export_name("chbPlanInvalidate")
pub fn cache_history_models__chb_plan_invalidate(has_held : Bool, removal_has_rev : Bool, removal_rev : Double, held_has_floor : Bool, held_floor : Double, remaining_len : Int32, held_has_older : Bool) -> @cache_history_models.MbtInvalidatePlan { @cache_history_models.chb_plan_invalidate(has_held, removal_has_rev, removal_rev, held_has_floor, held_floor, remaining_len, held_has_older) }
#export_name("chbCanProjectFlush")
pub fn cache_history_models__chb_can_project_flush(has_row : Bool, recalled_or_deleted : Bool, has_row_ver : Bool, row_ver : Double, version : Double, same_body : Bool) -> Bool { @cache_history_models.chb_can_project_flush(has_row, recalled_or_deleted, has_row_ver, row_ver, version, same_body) }
#export_name("chbPlanSettleFlush")
pub fn cache_history_models__chb_plan_settle_flush(has_change : Bool, is_saving : Bool, has_op_id : Bool, op_id : String, change_flush_id : String, has_failure : Bool, has_saved : Bool, change_recalled : Bool, saved_recalled : Bool, rebased_matches_saved : Bool) -> String { @cache_history_models.chb_plan_settle_flush(has_change, is_saving, has_op_id, op_id, change_flush_id, has_failure, has_saved, change_recalled, saved_recalled, rebased_matches_saved) }
#export_name("chbPlanCompactOrder")
pub fn cache_history_models__chb_plan_compact_order(ids : FixedArray[String], pinned_id : String, cached_ats : FixedArray[Double], msg_counts : FixedArray[Int32], max_channels : Int32, max_messages : Int32) -> FixedArray[@cache_history_models.MbtCompactChannelAction] { @cache_history_models.chb_plan_compact_order(ids, pinned_id, cached_ats, msg_counts, max_channels, max_messages) }
#export_name("cobcAdvanceOpeningFrameVisit")
pub fn cache_history_models__cobc_advance_opening_frame_visit(prev_channel_id : String?, prev_visit_id : Int32, prev_was_provisional : Bool, prev_has_head : Bool, prev_head : Double, prev_has_rev : Bool, prev_rev : Double, channel_id : String?, is_provisional : Bool, live_has_head : Bool, live_head : Double, live_has_rev : Bool, live_rev : Double) -> @cache_history_models.MbtOpeningFrameVisitNext { @cache_history_models.cobc_advance_opening_frame_visit(prev_channel_id, prev_visit_id, prev_was_provisional, prev_has_head, prev_head, prev_has_rev, prev_rev, channel_id, is_provisional, live_has_head, live_head, live_has_rev, live_rev) }
#export_name("cobcBundledPageEditsTtlMs")
pub fn cache_history_models__cobc_bundled_page_edits_ttl_ms(has_revision : Bool, versioned_ttl_ms : Double, unversioned_ttl_ms : Double) -> Double { @cache_history_models.cobc_bundled_page_edits_ttl_ms(has_revision, versioned_ttl_ms, unversioned_ttl_ms) }
#export_name("cobcCanApplySidecars")
pub fn cache_history_models__cobc_can_apply_sidecars(has_held : Bool, held_rev : Double, has_incoming : Bool, incoming_rev : Double) -> Bool { @cache_history_models.cobc_can_apply_sidecars(has_held, held_rev, has_incoming, incoming_rev) }
#export_name("cobcShouldRecordSidecarRevision")
pub fn cache_history_models__cobc_should_record_sidecar_revision(has_held : Bool, held_rev : Double, incoming_rev : Double) -> Bool { @cache_history_models.cobc_should_record_sidecar_revision(has_held, held_rev, incoming_rev) }
#export_name("cobcNormalizeContentRevision")
pub fn cache_history_models__cobc_normalize_content_revision(has_value : Bool, value : Double) -> @cache_history_models.MbtOptionalSafeInt { @cache_history_models.cobc_normalize_content_revision(has_value, value) }
#export_name("cobcParsePageRevisionKey")
pub fn cache_history_models__cobc_parse_page_revision_key(key : String, doc_page_id : String, doc_head_revision : Double) -> @cache_history_models.MbtParsedPageRevKey { @cache_history_models.cobc_parse_page_revision_key(key, doc_page_id, doc_head_revision) }
#export_name("cobcMergeKeyedOrder")
pub fn cache_history_models__cobc_merge_keyed_order(prev_keys : FixedArray[String], next_keys : FixedArray[String]) -> FixedArray[@cache_history_models.MbtMergeKeyedItem] { @cache_history_models.cobc_merge_keyed_order(prev_keys, next_keys) }
#export_name("cobcMergeUniqueStrings")
pub fn cache_history_models__cobc_merge_unique_strings(prev : FixedArray[String], next : FixedArray[String]) -> FixedArray[String] { @cache_history_models.cobc_merge_unique_strings(prev, next) }
#export_name("cobcPlanBundledLaunchesUpdate")
pub fn cache_history_models__cobc_plan_bundled_launches_update(now : Double, ttl_ms : Double, has_existing : Bool, existing_received_at : Double, existing_has_rev : Bool, existing_rev : Double, existing_source_ids : FixedArray[String], incoming_has_rev : Bool, incoming_rev : Double, incoming_source_ids : FixedArray[String]) -> @cache_history_models.MbtBundledLaunchesPlan { @cache_history_models.cobc_plan_bundled_launches_update(now, ttl_ms, has_existing, existing_received_at, existing_has_rev, existing_rev, existing_source_ids, incoming_has_rev, incoming_rev, incoming_source_ids) }
#export_name("cobcPlanBundledPageEditsSeed")
pub fn cache_history_models__cobc_plan_bundled_page_edits_seed(now : Double, unversioned_ttl_ms : Double, versioned_ttl_ms : Double, has_existing : Bool, existing_received_at : Double, existing_has_rev : Bool, existing_rev : Double, existing_message_ids : FixedArray[String], incoming_has_rev : Bool, incoming_rev : Double, incoming_message_ids : FixedArray[String]) -> @cache_history_models.MbtBundledPageEditsSeedPlan { @cache_history_models.cobc_plan_bundled_page_edits_seed(now, unversioned_ttl_ms, versioned_ttl_ms, has_existing, existing_received_at, existing_has_rev, existing_rev, existing_message_ids, incoming_has_rev, incoming_rev, incoming_message_ids) }
#export_name("cobcPlanPageEditsQueryAction")
pub fn cache_history_models__cobc_plan_page_edits_query_action(after_channel : FixedArray[String], has_normalized_rev : Bool, normalized_rev : Double, covered_ids : FixedArray[String]) -> @cache_history_models.MbtPageEditsQueryAction { @cache_history_models.cobc_plan_page_edits_query_action(after_channel, has_normalized_rev, normalized_rev, covered_ids) }
#export_name("cobcCanReadBundledLaunches")
pub fn cache_history_models__cobc_can_read_bundled_launches(now : Double, ttl_ms : Double, received_at : Double, cached_source_ids : FixedArray[String], requested_source_ids : FixedArray[String]) -> Bool { @cache_history_models.cobc_can_read_bundled_launches(now, ttl_ms, received_at, cached_source_ids, requested_source_ids) }
#export_name("cobcPlanReadBundledPageEdits")
pub fn cache_history_models__cobc_plan_read_bundled_page_edits(now : Double, unversioned_ttl_ms : Double, versioned_ttl_ms : Double, cached_received_at : Double, cached_has_rev : Bool, cached_rev : Double, cached_message_ids : FixedArray[String], cached_edit_message_ids : FixedArray[String], requested_message_ids : FixedArray[String], expected_has_rev : Bool, expected_rev : Double) -> @cache_history_models.MbtReadBundledPageEditsPlan { @cache_history_models.cobc_plan_read_bundled_page_edits(now, unversioned_ttl_ms, versioned_ttl_ms, cached_received_at, cached_has_rev, cached_rev, cached_message_ids, cached_edit_message_ids, requested_message_ids, expected_has_rev, expected_rev) }
#export_name("cobcPlanPrefetchEditSnapshots")
pub fn cache_history_models__cobc_plan_prefetch_edit_snapshots(candidate_page_ids : FixedArray[String], candidate_revisions : FixedArray[Int32], cached_keys : FixedArray[String], max_count : Int32) -> FixedArray[@cache_history_models.MbtPageRevRef] { @cache_history_models.cobc_plan_prefetch_edit_snapshots(candidate_page_ids, candidate_revisions, cached_keys, max_count) }
#export_name("cobcPlanMissingEmbedPageIds")
pub fn cache_history_models__cobc_plan_missing_embed_page_ids(candidate_page_ids : FixedArray[String], cached_page_ids : FixedArray[String], max_count : Int32) -> FixedArray[String] { @cache_history_models.cobc_plan_missing_embed_page_ids(candidate_page_ids, cached_page_ids, max_count) }
#export_name("cobcPlanPersistedBundleRefs")
pub fn cache_history_models__cobc_plan_persisted_bundle_refs(link_page_ids : FixedArray[String], link_needs_doc : FixedArray[Bool], trail_page_ids : FixedArray[String], trail_needs_doc : FixedArray[Bool], edit_page_ids : FixedArray[String], edit_rev_page_ids : FixedArray[String], edit_revs : FixedArray[Int32], msg_page_ids : FixedArray[String], msg_needs_doc : FixedArray[Bool], max_revs : Int32) -> @cache_history_models.MbtPersistedBundleRefsPlan { @cache_history_models.cobc_plan_persisted_bundle_refs(link_page_ids, link_needs_doc, trail_page_ids, trail_needs_doc, edit_page_ids, edit_rev_page_ids, edit_revs, msg_page_ids, msg_needs_doc, max_revs) }
#export_name("cobcPlanDiskOpenBundleAdmission")
pub fn cache_history_models__cobc_plan_disk_open_bundle_admission(admit_channel_metadata : Bool, admit_window_sidecars : Bool, admit_immutable_revisions : Bool, admit_page_documents : Bool, has_linked_pages : Bool, has_memory_cursor_trail : Bool, has_page_summaries : Bool, has_evaluation_traces : Bool, has_page_edits : Bool, has_agent_launches : Bool, has_page_documents : Bool, has_page_revisions : Bool) -> @cache_history_models.MbtDiskBundleAdmissionPlan { @cache_history_models.cobc_plan_disk_open_bundle_admission(admit_channel_metadata, admit_window_sidecars, admit_immutable_revisions, admit_page_documents, has_linked_pages, has_memory_cursor_trail, has_page_summaries, has_evaluation_traces, has_page_edits, has_agent_launches, has_page_documents, has_page_revisions) }
#export_name("fieParseConnectorEmbedHref")
pub fn cache_history_models__fie_parse_connector_embed_href(href : String) -> String? { @cache_history_models.fie_parse_connector_embed_href(href) }
#export_name("fieParseConnectorEmbedCode")
pub fn cache_history_models__fie_parse_connector_embed_code(text : String) -> String? { @cache_history_models.fie_parse_connector_embed_code(text) }
#export_name("fieNormalizeEmbedUrl")
pub fn cache_history_models__fie_normalize_embed_url(raw : String) -> String? { @cache_history_models.fie_normalize_embed_url(raw) }
#export_name("fieParseGitHubPullRequestUrlKey")
pub fn cache_history_models__fie_parse_github_pr_url_key(url : String) -> String? { @cache_history_models.fie_parse_github_pr_url_key(url) }
#export_name("fieParseGitHubWorkflowRunUrlKey")
pub fn cache_history_models__fie_parse_github_run_url_key(url : String) -> String? { @cache_history_models.fie_parse_github_run_url_key(url) }
#export_name("fieParseGitHubRunMessageId")
pub fn cache_history_models__fie_parse_github_run_message_id(message_id : String) -> String? { @cache_history_models.fie_parse_github_run_message_id(message_id) }
#export_name("fieExtractTextEmbedRefs")
pub fn cache_history_models__fie_extract_text_embed_refs(body : String, include_connector_refs : Bool) -> @cache_history_models.MbtExtractedTextEmbedRefs { @cache_history_models.fie_extract_text_embed_refs(body, include_connector_refs) }
#export_name("fieCollapsePlainText")
pub fn cache_history_models__fie_collapse_plain_text(raw : String) -> String { @cache_history_models.fie_collapse_plain_text(raw) }
#export_name("fiePlanParagraphEmbeds")
pub fn cache_history_models__fie_plan_paragraph_embeds(paragraphs : FixedArray[@cache_history_models.MbtParagraphEmbedInput], memory_keys : FixedArray[String], edit_page_ids_lower : FixedArray[String], edit_message_ids : FixedArray[String], edit_anchor_has : FixedArray[Bool], edit_anchor_block_ids : FixedArray[String], edit_anchor_excerpts : FixedArray[String], edit_anchor_has_offset : FixedArray[Bool], edit_anchor_offsets : FixedArray[Double], github_keys_by_item : FixedArray[FixedArray[String]], conn_providers_by_item : FixedArray[FixedArray[String]], conn_urls_by_item : FixedArray[FixedArray[String]]) -> @cache_history_models.MbtParagraphEmbedPlan { @cache_history_models.fie_plan_paragraph_embeds(paragraphs, memory_keys, edit_page_ids_lower, edit_message_ids, edit_anchor_has, edit_anchor_block_ids, edit_anchor_excerpts, edit_anchor_has_offset, edit_anchor_offsets, github_keys_by_item, conn_providers_by_item, conn_urls_by_item) }
#export_name("fieBuildSlotKey")
pub fn cache_history_models__fie_build_slot_key(edit_page_ids : FixedArray[String], memory_keys : FixedArray[String], github_first_keys : FixedArray[String], connector_group_ids : FixedArray[String]) -> String { @cache_history_models.fie_build_slot_key(edit_page_ids, memory_keys, github_first_keys, connector_group_ids) }
#export_name("pomFindSuggestedActionsIndex")
pub fn cache_history_models__pom_find_suggested_actions_index(is_written : FixedArray[Bool], call_counts : FixedArray[Int32]) -> Int32 { @cache_history_models.pom_find_suggested_actions_index(is_written, call_counts) }
#export_name("pomVisibleHarnessesCount")
pub fn cache_history_models__pom_visible_harnesses_count(total : Int32, limit : Int32) -> @cache_history_models.MbtVisibleCount { @cache_history_models.pom_visible_harnesses_count(total, limit) }
#export_name("pomFindResultAgentIndex")
pub fn cache_history_models__pom_find_result_agent_index(author_kinds : FixedArray[String]) -> Int32 { @cache_history_models.pom_find_result_agent_index(author_kinds) }
#export_name("pomPlanPhoneSummary")
pub fn cache_history_models__pom_plan_phone_summary(has_live_digest : Bool, has_briefing : Bool, call_urgencies : FixedArray[String], behind : String) -> @cache_history_models.MbtPhoneSummaryPlan { @cache_history_models.pom_plan_phone_summary(has_live_digest, has_briefing, call_urgencies, behind) }
#export_name("pomNormalizeSystemMachine")
pub fn cache_history_models__pom_normalize_system_machine(is_online : Bool, is_stalled : Bool, has_working_on : Bool, working_on : Int32, active_runs : Int32, has_load_alert : Bool) -> @cache_history_models.MbtNormalizedSystemMachine { @cache_history_models.pom_normalize_system_machine(is_online, is_stalled, has_working_on, working_on, active_runs, has_load_alert) }
#export_name("prdDiffClassFor")
pub fn cache_history_models__prd_diff_class_for(kind : String, is_block : Bool, is_current : Bool) -> String { @cache_history_models.prd_diff_class_for(kind, is_block, is_current) }
#export_name("prdComputeScrollTargetTop")
pub fn cache_history_models__prd_compute_scroll_target_top(container_top : Double, container_height : Double, target_top : Double, target_height : Double, target_width : Double, scroll_top : Double, scroll_height : Double, client_height : Double) -> @cache_history_models.MbtDiffScrollTarget { @cache_history_models.prd_compute_scroll_target_top(container_top, container_height, target_top, target_height, target_width, scroll_top, scroll_height, client_height) }
#export_name("prdOverlapsActiveRange")
pub fn cache_history_models__prd_overlaps_active_range(starts : FixedArray[Int32], ends : FixedArray[Int32], from : Int32, to : Int32) -> Bool { @cache_history_models.prd_overlaps_active_range(starts, ends, from, to) }
#export_name("prdPlanTextblockSegments")
pub fn cache_history_models__prd_plan_textblock_segments(content_start : Int32, content_end : Int32, added_froms : FixedArray[Int32], added_tos : FixedArray[Int32], added_indices : FixedArray[Int32], removed_ats : FixedArray[Int32]) -> FixedArray[@cache_history_models.MbtTextblockDiffSegment] { @cache_history_models.prd_plan_textblock_segments(content_start, content_end, added_froms, added_tos, added_indices, removed_ats) }
#export_name("prdClampDiffIndex")
pub fn cache_history_models__prd_clamp_diff_index(raw : Int32, count : Int32) -> Int32 { @cache_history_models.prd_clamp_diff_index(raw, count) }
#export_name("prdPlanViewUpdate")
pub fn cache_history_models__prd_plan_view_update(has_baseline : Bool, ready : Bool, hunk_count : Int32, prev_ready : Bool, doc_changed : Bool, visible : Bool, has_explicit_scroll : Bool, explicit_smooth : Bool, baseline_matches_scrolled : Bool, current : Int32, prev_sig : String) -> @cache_history_models.MbtDiffViewUpdatePlan { @cache_history_models.prd_plan_view_update(has_baseline, ready, hunk_count, prev_ready, doc_changed, visible, has_explicit_scroll, explicit_smooth, baseline_matches_scrolled, current, prev_sig) }
#export_name("prdPlanShowRecentDiff")
pub fn cache_history_models__prd_plan_show_recent_diff(same_baseline : Bool, has_baseline : Bool, has_initial_current : Bool, initial_current : Int32, prev_current : Int32, skip_initial_scroll : Bool) -> @cache_history_models.MbtShowRecentDiffPlan { @cache_history_models.prd_plan_show_recent_diff(same_baseline, has_baseline, has_initial_current, initial_current, prev_current, skip_initial_scroll) }
#export_name("traSelectAnchorCandidate")
pub fn cache_history_models__tra_select_anchor_candidate(root_top : Double, root_bottom : Double, scroll_top : Double, has_focused : Bool, focused_row_id : String, focused_top : Double, focused_bottom : Double, rows : FixedArray[@cache_history_models.MbtAnchorRowCandidate]) -> @cache_history_models.MbtAnchorSelection? { @cache_history_models.tra_select_anchor_candidate(root_top, root_bottom, scroll_top, has_focused, focused_row_id, focused_top, focused_bottom, rows) }
#export_name("traComputeScrollDeltaOutcome")
pub fn cache_history_models__tra_compute_scroll_delta_outcome(delta : Double, before : Double, after : Double, scroll_height : Double, client_height : Double) -> @cache_history_models.MbtScrollDeltaOutcome { @cache_history_models.tra_compute_scroll_delta_outcome(delta, before, after, scroll_height, client_height) }
#export_name("traCreditBrowserBottomClamp")
pub fn cache_history_models__tra_credit_browser_bottom_clamp(scroll_top : Double, scroll_height : Double, client_height : Double, held_scroll_top : Double, held_viewport_doc_top : Double, scroll_delta : Double, layout_delta : Double, is_prepend : Bool, user_input_during_prepend : Bool) -> @cache_history_models.MbtBottomClampResult { @cache_history_models.tra_credit_browser_bottom_clamp(scroll_top, scroll_height, client_height, held_scroll_top, held_viewport_doc_top, scroll_delta, layout_delta, is_prepend, user_input_during_prepend) }
#export_name("traPlanLayoutCorrectionState")
pub fn cache_history_models__tra_plan_layout_correction_state(correction : Double, applied : Double, clamped : Bool, hit_bound : Bool, is_prepend : Bool, prev_prepend_corrected : Bool, after_scroll_top : Double, prev_held_viewport_doc_top : Double) -> @cache_history_models.MbtLayoutCorrectionState { @cache_history_models.tra_plan_layout_correction_state(correction, applied, clamped, hit_bound, is_prepend, prev_prepend_corrected, after_scroll_top, prev_held_viewport_doc_top) }
#export_name("traComputeHeaderShift")
pub fn cache_history_models__tra_compute_header_shift(held_viewport_doc_top : Double, held_scroll_top : Double, current_content_top : Double) -> @cache_history_models.MbtHeaderShiftResult { @cache_history_models.tra_compute_header_shift(held_viewport_doc_top, held_scroll_top, current_content_top) }
#export_name("traComputeIdleRecaptureDelay")
pub fn cache_history_models__tra_compute_idle_recapture_delay(now : Double, ios_input_until : Double, pointer_held : Bool, touch_held : Bool, tail_ms : Double) -> Int32 { @cache_history_models.tra_compute_idle_recapture_delay(now, ios_input_until, pointer_held, touch_held, tail_ms) }
#export_name("traPlanSettleTick")
pub fn cache_history_models__tra_plan_settle_tick(now : Double, last_activity_at : Double, last_input_at : Double, max_ms : Double, settle_ms : Double, has_content : Bool, layout_delta : Double, ios_user_scrolling : Bool, input_needs_paint : Bool) -> @cache_history_models.MbtSettleTickPlan { @cache_history_models.tra_plan_settle_tick(now, last_activity_at, last_input_at, max_ms, settle_ms, has_content, layout_delta, ios_user_scrolling, input_needs_paint) }
#export_name("traPlanUserInput")
pub fn cache_history_models__tra_plan_user_input(event_type : String, pointer_buttons : Int32, now : Double, prev_pointer_held : Bool, prev_touch_held : Bool, prev_ios_input_until : Double, scrolling_moves_no_rows : Bool, is_prepend : Bool, tail_ms : Double) -> @cache_history_models.MbtUserInputPlan { @cache_history_models.tra_plan_user_input(event_type, pointer_buttons, now, prev_pointer_held, prev_touch_held, prev_ios_input_until, scrolling_moves_no_rows, is_prepend, tail_ms) }
#export_name("traPlanHoldLayoutDelta")
pub fn cache_history_models__tra_plan_hold_layout_delta(scroll_top : Double, content_top : Double, held_viewport_doc_top : Double) -> @cache_history_models.MbtHoldLayoutResult { @cache_history_models.tra_plan_hold_layout_delta(scroll_top, content_top, held_viewport_doc_top) }
#export_name("tvmCompactInvocationBodyKey")
pub fn cache_history_models__tvm_compact_invocation_body_key(body : String) -> String { @cache_history_models.tvm_compact_invocation_body_key(body) }
#export_name("tvmSelectInvocationPlaceholderIds")
pub fn cache_history_models__tvm_select_invocation_placeholder_ids(entries : FixedArray[@cache_history_models.MbtPlaceholderRevEntry]) -> @cache_history_models.MbtPlaceholderSelection { @cache_history_models.tvm_select_invocation_placeholder_ids(entries) }
#export_name("tvmHeldScopeReuse")
pub fn cache_history_models__tvm_held_scope_reuse(same_channel : Bool, prev_ids : FixedArray[String], next_ids : FixedArray[String]) -> Bool { @cache_history_models.tvm_held_scope_reuse(same_channel, prev_ids, next_ids) }
#export_name("tvmSelectPrioritizedScopeIds")
pub fn cache_history_models__tvm_select_prioritized_scope_ids(all_ids : FixedArray[String], visible_ids : FixedArray[String], previous_ids : FixedArray[String], prefetch_page_size : Int32, limit : Int32) -> FixedArray[String] { @cache_history_models.tvm_select_prioritized_scope_ids(all_ids, visible_ids, previous_ids, prefetch_page_size, limit) }
#export_name("tvmCollectVisibleRowScopes")
pub fn cache_history_models__tvm_collect_visible_row_scopes(items : FixedArray[@cache_history_models.MbtVisibleRowItem], valid_timeline_ids : FixedArray[String], max_invocation_ids : Int32) -> @cache_history_models.MbtVisibleRowScopes { @cache_history_models.tvm_collect_visible_row_scopes(items, valid_timeline_ids, max_invocation_ids) }
#export_name("tvmResolveNextFirstItemIndex")
pub fn cache_history_models__tvm_resolve_next_first_item_index(same_channel : Bool, prev_item_ids : FixedArray[String], prev_member_keys : FixedArray[FixedArray[String]], next_item_ids : FixedArray[String], next_member_keys : FixedArray[FixedArray[String]], current_first_item_index : Int32, default_index : Int32) -> @cache_history_models.MbtFirstItemIndexResult { @cache_history_models.tvm_resolve_next_first_item_index(same_channel, prev_item_ids, prev_member_keys, next_item_ids, next_member_keys, current_first_item_index, default_index) }
#export_name("tvmHasNonTailRowStructureChange")
pub fn cache_history_models__tvm_has_non_tail_row_structure_change(same_channel : Bool, prev_item_ids : FixedArray[String], next_item_ids : FixedArray[String]) -> Bool { @cache_history_models.tvm_has_non_tail_row_structure_change(same_channel, prev_item_ids, next_item_ids) }
#export_name("tvmAssignStableTimelineRowKeys")
pub fn cache_history_models__tvm_assign_stable_timeline_row_keys(rows : FixedArray[@cache_history_models.MbtRowKeyInput], prev_member_ids : FixedArray[String], prev_member_keys : FixedArray[String]) -> @cache_history_models.MbtStableRowKeysResult { @cache_history_models.tvm_assign_stable_timeline_row_keys(rows, prev_member_ids, prev_member_keys) }
#export_name("tvmEstimateTimelineRowHeight")
pub fn cache_history_models__tvm_estimate_timeline_row_height(recalled : Bool, is_work_activity : Bool, is_folded_or_connector : Bool, github_slip_visible_count : Int32, body : String, attachment_count : Int32) -> Int32 { @cache_history_models.tvm_estimate_timeline_row_height(recalled, is_work_activity, is_folded_or_connector, github_slip_visible_count, body, attachment_count) }
#export_name("tvmComputeExposedHighWater")
pub fn cache_history_models__tvm_compute_exposed_high_water(entries : FixedArray[@cache_history_models.MbtExposedSeqEntry], fallback_channel_id : String) -> FixedArray[@cache_history_models.MbtChannelHighWater] { @cache_history_models.tvm_compute_exposed_high_water(entries, fallback_channel_id) }
#export_name("tvmMessageAnchorId")
pub fn cache_history_models__tvm_message_anchor_id(message_id : String) -> String? { @cache_history_models.tvm_message_anchor_id(message_id) }
#export_name("tvmMessageCopyText")
pub fn cache_history_models__tvm_message_copy_text(body : String, is_event : Bool, author : String) -> String { @cache_history_models.tvm_message_copy_text(body, is_event, author) }
#export_name("tvmReactionReactorsSummary")
pub fn cache_history_models__tvm_reaction_reactors_summary(reactor_identity_ids : FixedArray[String], reactor_labels : FixedArray[String], current_user_identity_id : String) -> String { @cache_history_models.tvm_reaction_reactors_summary(reactor_identity_ids, reactor_labels, current_user_identity_id) }
#export_name("tvmAttachmentCopyLabel")
pub fn cache_history_models__tvm_attachment_copy_label(name : String, failed : Bool, copied : Bool) -> String { @cache_history_models.tvm_attachment_copy_label(name, failed, copied) }
#export_name("wnhNavPathBase")
pub fn cache_history_models__wnh_nav_path_base(normalized_path : String) -> String { @cache_history_models.wnh_nav_path_base(normalized_path) }
#export_name("wnhInferNavEntryMeta")
pub fn cache_history_models__wnh_infer_nav_entry_meta(pathname : String, search : String) -> @cache_history_models.MbtNavEntryMeta { @cache_history_models.wnh_infer_nav_entry_meta(pathname, search) }
#export_name("wnhCreateInitial")
pub fn cache_history_models__wnh_create_initial(normalized_path : String, inferred_title : String, inferred_kind : String, has_meta_title : Bool, meta_title : String, has_meta_kind : Bool, meta_kind : String) -> @cache_history_models.MbtNavHistoryState { @cache_history_models.wnh_create_initial(normalized_path, inferred_title, inferred_kind, has_meta_title, meta_title, has_meta_kind, meta_kind) }
#export_name("wnhPush")
pub fn cache_history_models__wnh_push(state : @cache_history_models.MbtNavHistoryState, normalized_path : String, inferred_title : String, inferred_kind : String, has_meta_title : Bool, meta_title : String, has_meta_kind : Bool, meta_kind : String, max_entries : Int32) -> @cache_history_models.MbtNavPushResult { @cache_history_models.wnh_push(state, normalized_path, inferred_title, inferred_kind, has_meta_title, meta_title, has_meta_kind, meta_kind, max_entries) }
#export_name("wnhReplace")
pub fn cache_history_models__wnh_replace(state : @cache_history_models.MbtNavHistoryState, normalized_path : String, inferred_title : String, inferred_kind : String, has_meta_title : Bool, meta_title : String, has_meta_kind : Bool, meta_kind : String, preserve_meta : Bool) -> @cache_history_models.MbtNavReplaceResult { @cache_history_models.wnh_replace(state, normalized_path, inferred_title, inferred_kind, has_meta_title, meta_title, has_meta_kind, meta_kind, preserve_meta) }
#export_name("wnhUpdateCurrentMeta")
pub fn cache_history_models__wnh_update_current_meta(state : @cache_history_models.MbtNavHistoryState, title : String, kind : String, has_path : Bool, normalized_meta_path : String) -> @cache_history_models.MbtNavStateUpdate { @cache_history_models.wnh_update_current_meta(state, title, kind, has_path, normalized_meta_path) }
#export_name("wnhUpdateCurrentScrollTop")
pub fn cache_history_models__wnh_update_current_scroll_top(state : @cache_history_models.MbtNavHistoryState, raw_scroll_top : Double) -> @cache_history_models.MbtNavStateUpdate { @cache_history_models.wnh_update_current_scroll_top(state, raw_scroll_top) }
#export_name("wnhNavShortcutDirection")
pub fn cache_history_models__wnh_nav_shortcut_direction(key : String, code : String, meta_key : Bool, ctrl_key : Bool, alt_key : Bool, shift_key : Bool, default_prevented : Bool, is_composing : Bool, apple : Bool) -> String? { @cache_history_models.wnh_nav_shortcut_direction(key, code, meta_key, ctrl_key, alt_key, shift_key, default_prevented, is_composing, apple) }
#export_name("wnhSyncOnPopState")
pub fn cache_history_models__wnh_sync_on_pop_state(state : @cache_history_models.MbtNavHistoryState, has_entry_id : Bool, entry_id : Int32, normalized_path : String, inferred_title : String, inferred_kind : String) -> @cache_history_models.MbtNavStateUpdate { @cache_history_models.wnh_sync_on_pop_state(state, has_entry_id, entry_id, normalized_path, inferred_title, inferred_kind) }
#export_name("wnhPlanScrollRestoreTick")
pub fn cache_history_models__wnh_plan_scroll_restore_tick(has_scroller : Bool, scroll_height : Double, client_height : Double, target_scroll_top : Int32, attempts : Int32, max_frames : Int32) -> @cache_history_models.MbtNavScrollRestoreTick { @cache_history_models.wnh_plan_scroll_restore_tick(has_scroller, scroll_height, client_height, target_scroll_top, attempts, max_frames) }
#export_name("wnhPlanJumpDelta")
pub fn cache_history_models__wnh_plan_jump_delta(target_index : Int32, current_index : Int32, entries_len : Int32) -> Int32 { @cache_history_models.wnh_plan_jump_delta(target_index, current_index, entries_len) }
#export_name("wsnMobileBackState")
pub fn cache_history_models__wsn_mobile_back_state(view : String, channel : Bool, page : Bool, composing : Bool, conversation_over_page_in : Bool) -> @cache_history_models.MbtMobileBackState { @cache_history_models.wsn_mobile_back_state(view, channel, page, composing, conversation_over_page_in) }
#export_name("wsnIsFleetView")
pub fn cache_history_models__wsn_is_fleet_view(view : String) -> Bool { @cache_history_models.wsn_is_fleet_view(view) }
#export_name("wsnDockTabOf")
pub fn cache_history_models__wsn_dock_tab_of(view : String) -> String { @cache_history_models.wsn_dock_tab_of(view) }
#export_name("wsnIsAppView")
pub fn cache_history_models__wsn_is_app_view(value : String) -> Bool { @cache_history_models.wsn_is_app_view(value) }
#export_name("wsnViewForRouteSegment")
pub fn cache_history_models__wsn_view_for_route_segment(value : String) -> String? { @cache_history_models.wsn_view_for_route_segment(value) }
#export_name("wsnConversationViewOpen")
pub fn cache_history_models__wsn_conversation_view_open(view : String) -> Bool { @cache_history_models.wsn_conversation_view_open(view) }
#export_name("wsnAppRouteInfo")
pub fn cache_history_models__wsn_app_route_info(decoded_segments : FixedArray[String], legacy_channel_id_raw : String, query_view : String, query_conversation_id_raw : String) -> @cache_history_models.MbtAppRouteInfo { @cache_history_models.wsn_app_route_info(decoded_segments, legacy_channel_id_raw, query_view, query_conversation_id_raw) }
#export_name("wsnAppViewPath")
pub fn cache_history_models__wsn_app_view_path(view : String, has_channel : Bool, channel_space_path : String, channel_path : String, has_route_space : Bool, route_space_path : String) -> String { @cache_history_models.wsn_app_view_path(view, has_channel, channel_space_path, channel_path, has_route_space, route_space_path) }
#export_name("wsnPathnameOnly")
pub fn cache_history_models__wsn_pathname_only(path : String) -> String { @cache_history_models.wsn_pathname_only(path) }
#export_name("wsnPlanBrowserPathPush")
pub fn cache_history_models__wsn_plan_browser_path_push(current_return_path : String, current_location : String, next_path : String, is_phone : Bool) -> String { @cache_history_models.wsn_plan_browser_path_push(current_return_path, current_location, next_path, is_phone) }
#export_name("wsnPlanPendingNavStatus")
pub fn cache_history_models__wsn_plan_pending_nav_status(now : Double, requested_at : Double, ttl_ms : Double, channel_present : Bool) -> String { @cache_history_models.wsn_plan_pending_nav_status(now, requested_at, ttl_ms, channel_present) }
