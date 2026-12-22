#export_name("adminActivityUtcWindowMbt")
pub fn doc_connectors__admin_activity_utc_window_mbt(now_ms : Double, days : Double) -> @doc_connectors.AdminActivityWindowResult { @doc_connectors.admin_activity_utc_window_mbt(now_ms, days) }
#export_name("adminDayNumberMbt")
pub fn doc_connectors__admin_day_number_mbt(date : String) -> @doc_connectors.AdminDayNumberResult { @doc_connectors.admin_day_number_mbt(date) }
#export_name("adminDayAfterMbt")
pub fn doc_connectors__admin_day_after_mbt(date : String) -> @doc_connectors.AdminDayAfterResult { @doc_connectors.admin_day_after_mbt(date) }
#export_name("emptyAdminPlatformTotalsJson")
pub fn doc_connectors__empty_admin_platform_totals_json() -> String { @doc_connectors.empty_admin_platform_totals_json() }
#export_name("withActiveUsersJson")
pub fn doc_connectors__with_active_users_json(overview_json : String, user_days_json : String) -> String { @doc_connectors.with_active_users_json(overview_json, user_days_json) }
#export_name("withSignupsJson")
pub fn doc_connectors__with_signups_json(overview_json : String) -> String { @doc_connectors.with_signups_json(overview_json) }
#export_name("mergeAdminOverviewPartitionsJson")
pub fn doc_connectors__merge_admin_overview_partitions_json(now : String, space_limit : Int32, user_limit : Int32, activity_days : Int32, partitions_json : String) -> String { @doc_connectors.merge_admin_overview_partitions_json(now, space_limit, user_limit, activity_days, partitions_json) }
#export_name("scanTransclusionCandidateLinesJson")
pub fn doc_connectors__scan_transclusion_candidate_lines_json(body : String) -> String { @doc_connectors.scan_transclusion_candidate_lines_json(body) }
#export_name("isCollaborativeEditableChunkJson")
pub fn doc_connectors__is_collaborative_editable_chunk_json(chunk_sentinel_json : String, is_read_only_kind : Bool) -> Bool { @doc_connectors.is_collaborative_editable_chunk_json(chunk_sentinel_json, is_read_only_kind) }
#export_name("locateUniqueTextSpanMbt")
pub fn doc_connectors__locate_unique_text_span_mbt(text : String, needle : String, has_before : Bool, context_before : String, has_after : Bool, context_after : String) -> @doc_connectors.UniqueTextSpanResult { @doc_connectors.locate_unique_text_span_mbt(text, needle, has_before, context_before, has_after, context_after) }
#export_name("prepareWindowTokenAlignment")
pub fn doc_connectors__prepare_window_token_alignment(chunk_ids : FixedArray[String], chunk_starts : FixedArray[Int32], chunk_ends : FixedArray[Int32], total_chars : Int32, has_first_block : Bool, first_block_id : String, has_last_block : Bool, last_block_id : String) -> @doc_connectors.WindowTokenAlignmentPrep { @doc_connectors.prepare_window_token_alignment(chunk_ids, chunk_starts, chunk_ends, total_chars, has_first_block, first_block_id, has_last_block, last_block_id) }
#export_name("findChunkIndicesForSpan")
pub fn doc_connectors__find_chunk_indices_for_span(chunk_starts : FixedArray[Int32], chunk_ends : FixedArray[Int32], start_doc : Int32, end_doc : Int32) -> @doc_connectors.ChunkSpanIndices { @doc_connectors.find_chunk_indices_for_span(chunk_starts, chunk_ends, start_doc, end_doc) }
#export_name("projectChannelDocumentWindowJson")
pub fn doc_connectors__project_channel_document_window_json(channel_id : String, prepared_messages_json : String, has_older : Bool, has_history_head : Bool, history_head_seq : Double, has_content_rev : Bool, content_rev : Double) -> String { @doc_connectors.project_channel_document_window_json(channel_id, prepared_messages_json, has_older, has_history_head, history_head_seq, has_content_rev, content_rev) }
#export_name("planLocateDocumentAnchorJson")
pub fn doc_connectors__plan_locate_document_anchor_json(window_json : String, query_json : String, offset_shift : Int32, has_validated_token : Bool, slice_start : Int32, slice_end : Int32) -> String { @doc_connectors.plan_locate_document_anchor_json(window_json, query_json, offset_shift, has_validated_token, slice_start, slice_end) }
#export_name("planRangeEditsPrepareJson")
pub fn doc_connectors__plan_range_edits_prepare_json(window_json : String, raw_edits_json : String, has_clear_proof_prefix : Bool, clear_proof_prefix : String) -> String { @doc_connectors.plan_range_edits_prepare_json(window_json, raw_edits_json, has_clear_proof_prefix, clear_proof_prefix) }
#export_name("planRangeEditsExpandStepJson")
pub fn doc_connectors__plan_range_edits_expand_step_json(window_json : String, sorted_edits_json : String, groups_json : String, gi : Int32, expand_left : Bool, expand_right : Bool) -> String { @doc_connectors.plan_range_edits_expand_step_json(window_json, sorted_edits_json, groups_json, gi, expand_left, expand_right) }
#export_name("planRangeEditsFinalizeJson")
pub fn doc_connectors__plan_range_edits_finalize_json(window_json : String, sorted_edits_json : String, inverse_edits_json : String, groups_json : String, single_slices_json : String) -> String { @doc_connectors.plan_range_edits_finalize_json(window_json, sorted_edits_json, inverse_edits_json, groups_json, single_slices_json) }
#export_name("truncateCommentQuoteMbt")
pub fn doc_connectors__truncate_comment_quote_mbt(text : String) -> String { @doc_connectors.truncate_comment_quote_mbt(text) }
#export_name("buildChannelDocumentHistoryJson")
pub fn doc_connectors__build_channel_document_history_json(visible_messages_json : String, block_revisions_json : String) -> String { @doc_connectors.build_channel_document_history_json(visible_messages_json, block_revisions_json) }
#export_name("dingtalkStructuredJsonMbt")
pub fn doc_connectors__dingtalk_structured_json_mbt(source : String) -> String { @doc_connectors.dingtalk_structured_json_mbt(source) }
#export_name("parseDingTalkSyncHttpJson")
pub fn doc_connectors__parse_dingtalk_sync_http_json(source : String, suite_id : String, developer_corp_id : String, now : Double) -> String { @doc_connectors.parse_dingtalk_sync_http_json(source, suite_id, developer_corp_id, now) }
#export_name("diagnoseGoogleGrantValidationJson")
pub fn doc_connectors__diagnose_google_grant_validation_json(provider_id : String, initial : Bool, primary_scope : String, payload_sentinel_json : String, allowed_scopes_json : String, required_scopes_json : String) -> String { @doc_connectors.diagnose_google_grant_validation_json(provider_id, initial, primary_scope, payload_sentinel_json, allowed_scopes_json, required_scopes_json) }
#export_name("buildOAuthDiagnosticPayloadJson")
pub fn doc_connectors__build_oauth_diagnostic_payload_json(provider_id : String, has_diagnostic : Bool, diagnostic_json : String) -> String { @doc_connectors.build_oauth_diagnostic_payload_json(provider_id, has_diagnostic, diagnostic_json) }
#export_name("connectorOAuthFailureMetadataJson")
pub fn doc_connectors__connector_oauth_failure_metadata_json(extra_sentinel_json : String) -> String { @doc_connectors.connector_oauth_failure_metadata_json(extra_sentinel_json) }
#export_name("coWriterIsLocalImage")
pub fn doc_connectors__co_writer_is_local_image(src : String) -> Bool { @doc_connectors.co_writer_is_local_image(src) }
#export_name("coWriterShortened")
pub fn doc_connectors__co_writer_shortened(text : String) -> String { @doc_connectors.co_writer_shortened(text) }
#export_name("coWriterOccurrences")
pub fn doc_connectors__co_writer_occurrences(text : String, part : String) -> Int32 { @doc_connectors.co_writer_occurrences(text, part) }
#export_name("coWriterEvaluatePacedAllowance")
pub fn doc_connectors__co_writer_evaluate_paced_allowance(allowance : Double, allowance_at : Double, now : Double, burst_chars : Double, chars_per_second : Double, text : String, at : Int32, received : Int32) -> @doc_connectors.CoWriterAllowanceResult { @doc_connectors.co_writer_evaluate_paced_allowance(allowance, allowance_at, now, burst_chars, chars_per_second, text, at, received) }
#export_name("coWriterReplaceMarkdown")
pub fn doc_connectors__co_writer_replace_markdown(original : String, quote : String, text : String) -> String { @doc_connectors.co_writer_replace_markdown(original, quote, text) }
#export_name("coWriterPlanBeginAction")
pub fn doc_connectors__co_writer_plan_begin_action(kind : String, quote : String, block_markdowns : FixedArray[String], typing_block_indices : FixedArray[Int32], typing_names : FixedArray[String]) -> @doc_connectors.CoWriterBeginPlan { @doc_connectors.co_writer_plan_begin_action(kind, quote, block_markdowns, typing_block_indices, typing_names) }
#export_name("coWriterBuildTurnPromptJson")
pub fn doc_connectors__co_writer_build_turn_prompt_json(input_json : String) -> String { @doc_connectors.co_writer_build_turn_prompt_json(input_json) }
#export_name("coWriterRefusalMessage")
pub fn doc_connectors__co_writer_refusal_message(still_writing : Bool) -> String { @doc_connectors.co_writer_refusal_message(still_writing) }
#export_name("coWriterActionOutcomeMessage")
pub fn doc_connectors__co_writer_action_outcome_message(kind : String, written_count : Int32, quote : String) -> String { @doc_connectors.co_writer_action_outcome_message(kind, written_count, quote) }
#export_name("parseReplTargetJson")
pub fn doc_connectors__parse_repl_target_json(raw_target : String, allow_account_prefix : Bool) -> String { @doc_connectors.parse_repl_target_json(raw_target, allow_account_prefix) }
#export_name("parseModifierLineJson")
pub fn doc_connectors__parse_modifier_line_json(line : String) -> String { @doc_connectors.parse_modifier_line_json(line) }
#export_name("parseReplStatementJson")
pub fn doc_connectors__parse_repl_statement_json(target_raw : String, text : String, allow_account_prefix : Bool, is_graphql : Bool, extra_envelope_keys_json : String, require_intent : Bool, require_digest : Bool, allow_credentials_in_body : Bool) -> String { @doc_connectors.parse_repl_statement_json(target_raw, text, allow_account_prefix, is_graphql, extra_envelope_keys_json, require_intent, require_digest, allow_credentials_in_body) }
#export_name("sentryEventMetadataJson")
pub fn doc_connectors__sentry_event_metadata_json(event_sentinel_json : String, aux_json : String) -> String { @doc_connectors.sentry_event_metadata_json(event_sentinel_json, aux_json) }
#export_name("sentryIssueMetadataJson")
pub fn doc_connectors__sentry_issue_metadata_json(issue_sentinel_json : String) -> String { @doc_connectors.sentry_issue_metadata_json(issue_sentinel_json) }
#export_name("sentryExceptionMechanismStr")
pub fn doc_connectors__sentry_exception_mechanism_str(value_sentinel_json : String) -> String { @doc_connectors.sentry_exception_mechanism_str(value_sentinel_json) }
