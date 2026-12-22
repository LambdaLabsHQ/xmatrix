#export_name("sameAttentionLocusJson")
pub fn page_presence_contracts__same_attention_locus_json(a_json : String, b_json : String) -> Bool { @page_presence_contracts.same_attention_locus_json(a_json, b_json) }
#export_name("locusToWorkingPresenceRecordJson")
pub fn page_presence_contracts__locus_to_working_presence_record_json(locus_json : String) -> String { @page_presence_contracts.locus_to_working_presence_record_json(locus_json) }
#export_name("prepareAttentionStepJson")
pub fn page_presence_contracts__prepare_attention_step_json(prev_json : String, input_json : String) -> String { @page_presence_contracts.prepare_attention_step_json(prev_json, input_json) }
#export_name("finalizeAttentionLocusJson")
pub fn page_presence_contracts__finalize_attention_locus_json(prev_json : String, input_json : String, prepared_json : String, emit_verb : String, since : Double, keep_waiting_on : Bool, char_span_mode : String) -> String { @page_presence_contracts.finalize_attention_locus_json(prev_json, input_json, prepared_json, emit_verb, since, keep_waiting_on, char_span_mode) }
#export_name("buildAttentionDiffEventsJson")
pub fn page_presence_contracts__build_attention_diff_events_json(prev_json : String, next_json : String, next_at : Double, diff_kind : String) -> String { @page_presence_contracts.build_attention_diff_events_json(prev_json, next_json, next_at, diff_kind) }
#export_name("effectiveBlockPosition")
pub fn page_presence_contracts__effective_block_position(position : String?, has_seq : Bool, seq : Double) -> String? { @page_presence_contracts.effective_block_position(position, has_seq, seq) }
#export_name("compareBlockOrderCore")
pub fn page_presence_contracts__compare_block_order_core(pos_a : String?, pos_b : String?, id_a : String, id_b : String, writing_a : Bool, writing_b : Bool, has_ms_a : Bool, ms_a : Double, has_ms_b : Bool, ms_b : Double) -> Double { @page_presence_contracts.compare_block_order_core(pos_a, pos_b, id_a, id_b, writing_a, writing_b, has_ms_a, ms_a, has_ms_b, ms_b) }
#export_name("resolveAppendPlacementJson")
pub fn page_presence_contracts__resolve_append_placement_json(ordered_json : String, excluded : FixedArray[String]) -> String { @page_presence_contracts.resolve_append_placement_json(ordered_json, excluded) }
#export_name("findInsertPlacementTarget")
pub fn page_presence_contracts__find_insert_placement_target(ordered_json : String, target_id : String, excluded : FixedArray[String]) -> @page_presence_contracts.BlockPlacementInsertTarget { @page_presence_contracts.find_insert_placement_target(ordered_json, target_id, excluded) }
#export_name("scanInsertPlacementBounds")
pub fn page_presence_contracts__scan_insert_placement_bounds(ordered_json : String, target_index : Int32, target_pos : String?, subtree_parent_id : String?, excluded : FixedArray[String], lo_position_override : String?) -> @page_presence_contracts.BlockPlacementScanResult { @page_presence_contracts.scan_insert_placement_bounds(ordered_json, target_index, target_pos, subtree_parent_id, excluded, lo_position_override) }
#export_name("compileChannelLoadPlanDagJson")
pub fn page_presence_contracts__compile_channel_load_plan_dag_json(plan_name : String, spec_json : String, options_json : String) -> @page_presence_contracts.CompiledLoadPlanResult { @page_presence_contracts.compile_channel_load_plan_dag_json(plan_name, spec_json, options_json) }
#export_name("normalizeHubOpenTimingsUsJson")
pub fn page_presence_contracts__normalize_hub_open_timings_us_json(timings_json : String) -> FixedArray[Int32] { @page_presence_contracts.normalize_hub_open_timings_us_json(timings_json) }
#export_name("canHaveMarkdownLiteralOrEmphasis")
pub fn page_presence_contracts__can_have_markdown_literal_or_emphasis(body : String) -> Bool { @page_presence_contracts.can_have_markdown_literal_or_emphasis(body) }
#export_name("mergeLaunchRangesOnlyJson")
pub fn page_presence_contracts__merge_launch_ranges_only_json(launch_ranges_json : String) -> String { @page_presence_contracts.merge_launch_ranges_only_json(launch_ranges_json) }
#export_name("extractOperationalContextFromAstJson")
pub fn page_presence_contracts__extract_operational_context_from_ast_json(body : String, ast_json : String, launch_ranges_json : String) -> String { @page_presence_contracts.extract_operational_context_from_ast_json(body, ast_json, launch_ranges_json) }
#export_name("isOperationalMentionStart")
pub fn page_presence_contracts__is_operational_mention_start(start : Int32, range_starts : FixedArray[Int32], range_ends : FixedArray[Int32]) -> Bool { @page_presence_contracts.is_operational_mention_start(start, range_starts, range_ends) }
#export_name("resolveAstOpenBoundaryPos")
pub fn page_presence_contracts__resolve_ast_open_boundary_pos(body : String, start : Int32, open_keys : FixedArray[Int32], open_vals : FixedArray[Int32]) -> Int32 { @page_presence_contracts.resolve_ast_open_boundary_pos(body, start, open_keys, open_vals) }
#export_name("resolveAstCloseBoundaryPos")
pub fn page_presence_contracts__resolve_ast_close_boundary_pos(body : String, end : Int32, close_keys : FixedArray[Int32], close_vals : FixedArray[Int32]) -> Int32 { @page_presence_contracts.resolve_ast_close_boundary_pos(body, end, close_keys, close_vals) }
#export_name("literalMentionSourceOffsetsJson")
pub fn page_presence_contracts__literal_mention_source_offsets_json(raw : String, rendered : String, decoded_refs_json : String) -> String? { @page_presence_contracts.literal_mention_source_offsets_json(raw, rendered, decoded_refs_json) }
#export_name("splitPageMarkdownToBlocksJson")
pub fn page_presence_contracts__split_page_markdown_to_blocks_json(normalized : String, children_json : String, sections_json : String) -> String { @page_presence_contracts.split_page_markdown_to_blocks_json(normalized, children_json, sections_json) }
#export_name("normalizePageMarkdownLf")
pub fn page_presence_contracts__normalize_page_markdown_lf(markdown : String) -> String { @page_presence_contracts.normalize_page_markdown_lf(markdown) }
#export_name("listPageNornRunNamesFromBlocksJson")
pub fn page_presence_contracts__list_page_norn_run_names_from_blocks_json(blocks_json : String) -> FixedArray[String] { @page_presence_contracts.list_page_norn_run_names_from_blocks_json(blocks_json) }
#export_name("pageProseLengthInRangeFromBlocksJson")
pub fn page_presence_contracts__page_prose_length_in_range_from_blocks_json(blocks_json : String, norm_len : Int32, start : Int32, end : Int32) -> Int32 { @page_presence_contracts.page_prose_length_in_range_from_blocks_json(blocks_json, norm_len, start, end) }
#export_name("measurePageWriteBudgetFromSizesJson")
pub fn page_presence_contracts__measure_page_write_budget_from_sizes_json(before_page_chars : Int32, after_page_chars : Int32, before_sections_json : String, after_sections_json : String) -> String { @page_presence_contracts.measure_page_write_budget_from_sizes_json(before_page_chars, after_page_chars, before_sections_json, after_sections_json) }
#export_name("pageDocOriginalOffsets")
pub fn page_presence_contracts__page_doc_original_offsets(markdown : String) -> FixedArray[Int32] { @page_presence_contracts.page_doc_original_offsets(markdown) }
#export_name("computePageSourceTextSpans")
pub fn page_presence_contracts__compute_page_source_text_spans(source : String, node_type : String, start_pos : Int32, end_pos : Int32, text : String, fenced : Bool, decoded_refs_json : String) -> FixedArray[Int32] { @page_presence_contracts.compute_page_source_text_spans(source, node_type, start_pos, end_pos, text, fenced, decoded_refs_json) }
#export_name("planPreserveLiveEmptyParagraphs")
pub fn page_presence_contracts__plan_preserve_live_empty_paragraphs(before_empty : FixedArray[Bool], target_empty : FixedArray[Bool], before_keys : FixedArray[String], target_keys : FixedArray[String]) -> FixedArray[Int32] { @page_presence_contracts.plan_preserve_live_empty_paragraphs(before_empty, target_empty, before_keys, target_keys) }
#export_name("pageDocLineRunsFlat")
pub fn page_presence_contracts__page_doc_line_runs_flat(lines : FixedArray[String]) -> FixedArray[Int32] { @page_presence_contracts.page_doc_line_runs_flat(lines) }
#export_name("pageDocProtectedInlineSpansFlat")
pub fn page_presence_contracts__page_doc_protected_inline_spans_flat(line : String) -> FixedArray[Int32] { @page_presence_contracts.page_doc_protected_inline_spans_flat(line) }
#export_name("pageDocIsOffsetProtected")
pub fn page_presence_contracts__page_doc_is_offset_protected(spans_flat : FixedArray[Int32], offset : Int32) -> Bool { @page_presence_contracts.page_doc_is_offset_protected(spans_flat, offset) }
#export_name("pageDocDropPlainEscapes")
pub fn page_presence_contracts__page_doc_drop_plain_escapes(line : String) -> String { @page_presence_contracts.page_doc_drop_plain_escapes(line) }
#export_name("pageDocDropAllUnprotectedEscapes")
pub fn page_presence_contracts__page_doc_drop_all_unprotected_escapes(line : String) -> String { @page_presence_contracts.page_doc_drop_all_unprotected_escapes(line) }
#export_name("pageDocIsMarkupEscapeAt")
pub fn page_presence_contracts__page_doc_is_markup_escape_at(line : String, at : Int32) -> Bool { @page_presence_contracts.page_doc_is_markup_escape_at(line, at) }
#export_name("pageDocBlockKey")
pub fn page_presence_contracts__page_doc_block_key(line : String) -> String { @page_presence_contracts.page_doc_block_key(line) }
#export_name("pageDocRunAllowsLocal")
pub fn page_presence_contracts__page_doc_run_allows_local(lines : FixedArray[String], start : Int32, end : Int32) -> Bool { @page_presence_contracts.page_doc_run_allows_local(lines, start, end) }
#export_name("pageDocSpanStarts")
pub fn page_presence_contracts__page_doc_span_starts(lines : FixedArray[String], run_start : Int32, run_end : Int32) -> FixedArray[Int32] { @page_presence_contracts.page_doc_span_starts(lines, run_start, run_end) }
#export_name("pageDocPreprocessUnescapeLines")
pub fn page_presence_contracts__page_doc_preprocess_unescape_lines(lines : FixedArray[String]) -> @page_presence_contracts.UnescapePreprocessResult { @page_presence_contracts.page_doc_preprocess_unescape_lines(lines) }
#export_name("canSerializeTopLevelBlocksIndependently")
pub fn page_presence_contracts__can_serialize_top_level_blocks_independently(type_names : FixedArray[String]) -> Bool { @page_presence_contracts.can_serialize_top_level_blocks_independently(type_names) }
#export_name("pageDocBlockAtIndex")
pub fn page_presence_contracts__page_doc_block_at_index(positions : FixedArray[Int32], pos : Int32) -> Int32 { @page_presence_contracts.page_doc_block_at_index(positions, pos) }
#export_name("pageDocRemovedTextFromTokens")
pub fn page_presence_contracts__page_doc_removed_text_from_tokens(texts : FixedArray[String]) -> String { @page_presence_contracts.page_doc_removed_text_from_tokens(texts) }
#export_name("pageDocTrimCommonStringSpan")
pub fn page_presence_contracts__page_doc_trim_common_string_span(a : FixedArray[String], b : FixedArray[String]) -> @page_presence_contracts.CommonAffixResult { @page_presence_contracts.page_doc_trim_common_string_span(a, b) }
#export_name("pageDocMergeWordHunksFlat")
pub fn page_presence_contracts__page_doc_merge_word_hunks_flat(raw_hunks_flat : FixedArray[Int32], prefix : Int32, b_sep : FixedArray[Bool], b_texts : FixedArray[String]) -> FixedArray[Int32] { @page_presence_contracts.page_doc_merge_word_hunks_flat(raw_hunks_flat, prefix, b_sep, b_texts) }
#export_name("pageDocBuildWordHunkChangesJson")
pub fn page_presence_contracts__page_doc_build_word_hunk_changes_json(a_texts : FixedArray[String], b_texts : FixedArray[String], b_froms : FixedArray[Int32], b_tos : FixedArray[Int32], b_seps : FixedArray[Bool], merged_hunks_flat : FixedArray[Int32]) -> String { @page_presence_contracts.page_doc_build_word_hunk_changes_json(a_texts, b_texts, b_froms, b_tos, b_seps, merged_hunks_flat) }
#export_name("planPageDocHunksFlat")
pub fn page_presence_contracts__plan_page_doc_hunks_flat(raw_hunks_flat : FixedArray[Int32], now_pos : FixedArray[Int32], now_size : FixedArray[Int32], prefix_pos : Int32, max_hunks : Int32) -> FixedArray[Int32] { @page_presence_contracts.plan_page_doc_hunks_flat(raw_hunks_flat, now_pos, now_size, prefix_pos, max_hunks) }
#export_name("isValidPublicShareIdJson")
pub fn page_presence_contracts__is_valid_public_share_id_json(raw_json : String) -> Bool { @page_presence_contracts.is_valid_public_share_id_json(raw_json) }
#export_name("collapsePublicSlugFromNfkd")
pub fn page_presence_contracts__collapse_public_slug_from_nfkd(nfkd : String) -> String { @page_presence_contracts.collapse_public_slug_from_nfkd(nfkd) }
#export_name("canDerivePublicSlugFromTitle")
pub fn page_presence_contracts__can_derive_public_slug_from_title(title : String) -> Bool { @page_presence_contracts.can_derive_public_slug_from_title(title) }
#export_name("slugHasAsciiLetter")
pub fn page_presence_contracts__slug_has_ascii_letter(slug : String) -> Bool { @page_presence_contracts.slug_has_ascii_letter(slug) }
#export_name("formatPublicShareSegment")
pub fn page_presence_contracts__format_public_share_segment(public_id : String, normalized_slug : String?) -> String { @page_presence_contracts.format_public_share_segment(public_id, normalized_slug) }
#export_name("parsePublicShareSegment")
pub fn page_presence_contracts__parse_public_share_segment(raw_segment : String) -> @page_presence_contracts.ParsedPublicShareSegment? { @page_presence_contracts.parse_public_share_segment(raw_segment) }
#export_name("scanShareShortLinkCandidates")
pub fn page_presence_contracts__scan_share_short_link_candidates(text : String, kind : String) -> FixedArray[@page_presence_contracts.ShareCandidateSpan] { @page_presence_contracts.scan_share_short_link_candidates(text, kind) }
#export_name("workingPresenceActorKey")
pub fn page_presence_contracts__working_presence_actor_key(kind : String, id : String) -> String { @page_presence_contracts.working_presence_actor_key(kind, id) }
#export_name("parseWorkingPresenceInputJson")
pub fn page_presence_contracts__parse_working_presence_input_json(raw_json : String) -> String? { @page_presence_contracts.parse_working_presence_input_json(raw_json) }
#export_name("parseWorkingPresenceRecordJson")
pub fn page_presence_contracts__parse_working_presence_record_json(raw_json : String) -> String? { @page_presence_contracts.parse_working_presence_record_json(raw_json) }
#export_name("workingPresenceFromRuntimeWaitingJson")
pub fn page_presence_contracts__working_presence_from_runtime_waiting_json(actor_json : String, waiting_json : String, options_json : String) -> String { @page_presence_contracts.working_presence_from_runtime_waiting_json(actor_json, waiting_json, options_json) }
#export_name("workingPresenceFromLiveFrameJson")
pub fn page_presence_contracts__working_presence_from_live_frame_json(frame_json : String, has_fallback_since : Bool, fallback_since : Double, actor_name : String?, verb : String, active : Bool, slot : String) -> String { @page_presence_contracts.working_presence_from_live_frame_json(frame_json, has_fallback_since, fallback_since, actor_name, verb, active, slot) }
#export_name("commonAffixLengths")
pub fn page_presence_contracts__common_affix_lengths(before : String, after : String) -> @page_presence_contracts.CommonAffixResult { @page_presence_contracts.common_affix_lengths(before, after) }
