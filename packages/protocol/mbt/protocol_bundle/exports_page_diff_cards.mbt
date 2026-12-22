#export_name("visibleOwnedPrivateConnectorResultIdsMbt")
pub fn page_diff_cards__visible_owned_private_connector_result_ids_mbt(messages : FixedArray[@page_diff_cards.RawOwnedPrivateConnectorMsg], owner_user_id : String, has_max_ids : Bool, max_ids : Int32) -> FixedArray[String] { @page_diff_cards.visible_owned_private_connector_result_ids_mbt(messages, owner_user_id, has_max_ids, max_ids) }
#export_name("actorKeyMbt")
pub fn page_diff_cards__actor_key_mbt(sender_kind : String, identity_id : String, instance_id : String) -> String? { @page_diff_cards.actor_key_mbt(sender_kind, identity_id, instance_id) }
#export_name("explicitSubjectMbt")
pub fn page_diff_cards__explicit_subject_mbt(activity_subject : String, meta_subject : String, after_id : String, parent_id : String) -> @page_diff_cards.RawExplicitSubject { @page_diff_cards.explicit_subject_mbt(activity_subject, meta_subject, after_id, parent_id) }
#export_name("classifyFoldableHistoryRowMbt")
pub fn page_diff_cards__classify_foldable_history_row_mbt(input : @page_diff_cards.RawFoldRowInput) -> String { @page_diff_cards.classify_foldable_history_row_mbt(input) }
#export_name("projectFoldSliceMbt")
pub fn page_diff_cards__project_fold_slice_mbt(entries : FixedArray[@page_diff_cards.RawFoldClassifiedEntry], start_index : Int32) -> @page_diff_cards.RawFoldSliceProjection { @page_diff_cards.project_fold_slice_mbt(entries, start_index) }
#export_name("countFoldVisibleRowsMbt")
pub fn page_diff_cards__count_fold_visible_rows_mbt(base_row_count : Int32, pending_traces : FixedArray[@page_diff_cards.RawPendingFoldTrace], is_unanchored : FixedArray[Bool]) -> Int32 { @page_diff_cards.count_fold_visible_rows_mbt(base_row_count, pending_traces, is_unanchored) }
#export_name("foldWindowBoundsMbt")
pub fn page_diff_cards__fold_window_bounds_mbt(total_len : Int32, target_visible : Int32, has_min_raw : Bool, min_raw : Int32, has_max_raw : Bool, max_raw : Int32) -> @page_diff_cards.RawFoldWindowBounds { @page_diff_cards.fold_window_bounds_mbt(total_len, target_visible, has_min_raw, min_raw, has_max_raw, max_raw) }
#export_name("absorbConnectorStretchStartMbt")
pub fn page_diff_cards__absorb_connector_stretch_start_mbt(entries : FixedArray[@page_diff_cards.RawFoldClassifiedEntry], start_index : Int32, floor_index : Int32) -> Int32 { @page_diff_cards.absorb_connector_stretch_start_mbt(entries, start_index, floor_index) }
#export_name("shouldAbsorbSmallHeadMbt")
pub fn page_diff_cards__should_absorb_small_head_mbt(absorb_flag : Bool, start_index : Int32, floor_index : Int32, initial_start : Int32, target_visible : Int32, full_visible : Int32) -> Bool { @page_diff_cards.should_absorb_small_head_mbt(absorb_flag, start_index, floor_index, initial_start, target_visible, full_visible) }
#export_name("sanitizeInlineCommentQuoteMbt")
pub fn page_diff_cards__sanitize_inline_comment_quote_mbt(raw : String) -> String { @page_diff_cards.sanitize_inline_comment_quote_mbt(raw) }
#export_name("parseInlineCommentBlockMbt")
pub fn page_diff_cards__parse_inline_comment_block_mbt(body : String) -> @page_diff_cards.RawParsedInlineComment? { @page_diff_cards.parse_inline_comment_block_mbt(body) }
#export_name("formatInlineCommentBlockMbt")
pub fn page_diff_cards__format_inline_comment_block_mbt(target_message_id : String, quote : String, has_range : Bool, range_start : Int32, range_end : Int32, status : String, content : String) -> String { @page_diff_cards.format_inline_comment_block_mbt(target_message_id, quote, has_range, range_start, range_end, status, content) }
#export_name("withInlineCommentStatusMbt")
pub fn page_diff_cards__with_inline_comment_status_mbt(raw_body : String, status : String) -> String { @page_diff_cards.with_inline_comment_status_mbt(raw_body, status) }
#export_name("withInlineCommentAnchorMbt")
pub fn page_diff_cards__with_inline_comment_anchor_mbt(raw_body : String, has_quote : Bool, quote : String, has_range : Bool, range_start : Int32, range_end : Int32, clear_range : Bool) -> String { @page_diff_cards.with_inline_comment_anchor_mbt(raw_body, has_quote, quote, has_range, range_start, range_end, clear_range) }
#export_name("prepareCommentReplyOrderMbt")
pub fn page_diff_cards__prepare_comment_reply_order_mbt(a_id : String, a_writing : Bool, a_has_seq : Bool, a_seq : Double, a_has_time : Bool, a_time_ms : Double, b_id : String, b_writing : Bool, b_has_seq : Bool, b_seq : Double, b_has_time : Bool, b_time_ms : Double) -> @page_diff_cards.RawCommentReplyOrderInput { @page_diff_cards.prepare_comment_reply_order_mbt(a_id, a_writing, a_has_seq, a_seq, a_has_time, a_time_ms, b_id, b_writing, b_has_seq, b_seq, b_has_time, b_time_ms) }
#export_name("parseChannelInlineCommentCreateRequestJsonMbt")
pub fn page_diff_cards__parse_channel_inline_comment_create_request_json_mbt(raw_json : String) -> String? { @page_diff_cards.parse_channel_inline_comment_create_request_json_mbt(raw_json) }
#export_name("parseChannelInlineCommentReplyRequestJsonMbt")
pub fn page_diff_cards__parse_channel_inline_comment_reply_request_json_mbt(raw_json : String) -> String? { @page_diff_cards.parse_channel_inline_comment_reply_request_json_mbt(raw_json) }
#export_name("parseChannelInlineCommentUpdateRequestJsonMbt")
pub fn page_diff_cards__parse_channel_inline_comment_update_request_json_mbt(raw_json : String) -> String? { @page_diff_cards.parse_channel_inline_comment_update_request_json_mbt(raw_json) }
#export_name("selectCommentResolverAgentMbt")
pub fn page_diff_cards__select_comment_resolver_agent_mbt(candidates : FixedArray[@page_diff_cards.RawResolverCandidate], thread_messages : FixedArray[@page_diff_cards.RawCommentAuthor], has_target : Bool, target_sender_kind : String, target_sender_instance_id : String, target_author : String, exclude_instance_id : String) -> String? { @page_diff_cards.select_comment_resolver_agent_mbt(candidates, thread_messages, has_target, target_sender_kind, target_sender_instance_id, target_author, exclude_instance_id) }
#export_name("selectPageDiscussionResolverMbt")
pub fn page_diff_cards__select_page_discussion_resolver_mbt(candidates : FixedArray[@page_diff_cards.RawResolverCandidate], listed : FixedArray[@page_diff_cards.RawListedAgent], exclude_instance_id : String) -> String? { @page_diff_cards.select_page_discussion_resolver_mbt(candidates, listed, exclude_instance_id) }
#export_name("formatChannelCommentResolveMessageMbt")
pub fn page_diff_cards__format_channel_comment_resolve_message_mbt(comment_message_id : String, target_message_id : String, quote : String, resolver_agent_name : String, note : String) -> String { @page_diff_cards.format_channel_comment_resolve_message_mbt(comment_message_id, target_message_id, quote, resolver_agent_name, note) }
#export_name("formatPageCommentResolveMessageMbt")
pub fn page_diff_cards__format_page_comment_resolve_message_mbt(page_id : String, block_id : String, quote : String, comment_id : String, body : String, reply_authors : FixedArray[String], reply_bodies : FixedArray[String], resolver_agent_name : String, note : String) -> String { @page_diff_cards.format_page_comment_resolve_message_mbt(page_id, block_id, quote, comment_id, body, reply_authors, reply_bodies, resolver_agent_name, note) }
#export_name("formatPageDiscussionResolveMessageMbt")
pub fn page_diff_cards__format_page_discussion_resolve_message_mbt(page_id : String, block_id : String, quote : String, link_id : String, resolver_agent_name : String, note : String) -> String { @page_diff_cards.format_page_discussion_resolve_message_mbt(page_id, block_id, quote, link_id, resolver_agent_name, note) }
#export_name("classifyCrystallizeTargetMbt")
pub fn page_diff_cards__classify_crystallize_target_mbt(has_raw : Bool, raw_to : String) -> @page_diff_cards.RawClassifiedCrystallizeTarget { @page_diff_cards.classify_crystallize_target_mbt(has_raw, raw_to) }
#export_name("parseCrystallizeRequestJsonMbt")
pub fn page_diff_cards__parse_crystallize_request_json_mbt(raw_json : String, disallow_self : Bool, allow_channel_id : Bool) -> String? { @page_diff_cards.parse_crystallize_request_json_mbt(raw_json, disallow_self, allow_channel_id) }
#export_name("nornOptionStripLeadingMbt")
pub fn page_diff_cards__norn_option_strip_leading_mbt(raw : String) -> @page_diff_cards.RawNornOptionLeading? { @page_diff_cards.norn_option_strip_leading_mbt(raw) }
#export_name("nornOptionSplitPartsMbt")
pub fn page_diff_cards__norn_option_split_parts_mbt(text : String, recommended : Bool) -> @page_diff_cards.RawNornOptionSplit { @page_diff_cards.norn_option_split_parts_mbt(text, recommended) }
#export_name("nornOptionFinalizeMbt")
pub fn page_diff_cards__norn_option_finalize_mbt(value : String, label : String, has_eq : Bool, description : String?, recommended : Bool, label_rec_matched : Bool, label_rec_text : String) -> @page_diff_cards.RawNornOption? { @page_diff_cards.norn_option_finalize_mbt(value, label, has_eq, description, recommended, label_rec_matched, label_rec_text) }
#export_name("normalizeNornCardPresentationJsonMbt")
pub fn page_diff_cards__normalize_norn_card_presentation_json_mbt(raw_json : String) -> String? { @page_diff_cards.normalize_norn_card_presentation_json_mbt(raw_json) }
#export_name("serializeNornCardPresentationJsonMbt")
pub fn page_diff_cards__serialize_norn_card_presentation_json_mbt(raw_json : String) -> String? { @page_diff_cards.serialize_norn_card_presentation_json_mbt(raw_json) }
#export_name("parseNornCardPresentationMbt")
pub fn page_diff_cards__parse_norn_card_presentation_mbt(source : String) -> String? { @page_diff_cards.parse_norn_card_presentation_mbt(source) }
#export_name("parseNornRequestResolutionJsonMbt")
pub fn page_diff_cards__parse_norn_request_resolution_json_mbt(raw_json : String) -> String? { @page_diff_cards.parse_norn_request_resolution_json_mbt(raw_json) }
#export_name("parseNornRequestCardMetadataJsonMbt")
pub fn page_diff_cards__parse_norn_request_card_metadata_json_mbt(raw_json : String) -> String? { @page_diff_cards.parse_norn_request_card_metadata_json_mbt(raw_json) }
#export_name("nornFormAnswersPlanMbt")
pub fn page_diff_cards__norn_form_answers_plan_mbt(answer_text : String, questions : FixedArray[@page_diff_cards.RawNornFormQuestionKey], explicit_keys : FixedArray[String], explicit_vals : FixedArray[FixedArray[String]]) -> FixedArray[@page_diff_cards.RawNornFormAnswerPlanEntry] { @page_diff_cards.norn_form_answers_plan_mbt(answer_text, questions, explicit_keys, explicit_vals) }
#export_name("nornInferSelectedSingleMbt")
pub fn page_diff_cards__norn_infer_selected_single_mbt(answer_text : String, option_values : FixedArray[String], option_labels : FixedArray[String]) -> String? { @page_diff_cards.norn_infer_selected_single_mbt(answer_text, option_values, option_labels) }
#export_name("nornMatchSelectedPartsMbt")
pub fn page_diff_cards__norn_match_selected_parts_mbt(parts : FixedArray[String], option_values : FixedArray[String], option_labels : FixedArray[String]) -> FixedArray[String] { @page_diff_cards.norn_match_selected_parts_mbt(parts, option_values, option_labels) }
#export_name("pageDiffNodePlainTextJsonMbt")
pub fn page_diff_cards__page_diff_node_plain_text_json_mbt(node_json : String, include_deleted : Bool) -> String { @page_diff_cards.page_diff_node_plain_text_json_mbt(node_json, include_deleted) }
#export_name("diffKeyIndicesMbt")
pub fn page_diff_cards__diff_key_indices_mbt(old_keys : FixedArray[String], new_keys : FixedArray[String]) -> FixedArray[@page_diff_cards.RawDiffKeyHunk] { @page_diff_cards.diff_key_indices_mbt(old_keys, new_keys) }
#export_name("sharedWordsStatsJsonMbt")
pub fn page_diff_cards__shared_words_stats_json_mbt(was_json : String, is_json : String) -> @page_diff_cards.RawSharedWordsStats { @page_diff_cards.shared_words_stats_json_mbt(was_json, is_json) }
#export_name("alignFromScoresMbt")
pub fn page_diff_cards__align_from_scores_mbt(removed_len : Int32, added_len : Int32, scores : FixedArray[Double]) -> FixedArray[@page_diff_cards.RawAlignPair] { @page_diff_cards.align_from_scores_mbt(removed_len, added_len, scores) }
#export_name("prepareWordMergeJsonMbt")
pub fn page_diff_cards__prepare_word_merge_json_mbt(was_json : String, is_json : String) -> @page_diff_cards.RawPreparedWordMerge { @page_diff_cards.prepare_word_merge_json_mbt(was_json, is_json) }
#export_name("finalizeWordMergeJsonMbt")
pub fn page_diff_cards__finalize_word_merge_json_mbt(was_json : String, is_json : String, bridge_span_indices : FixedArray[Int32], bridge_decisions : FixedArray[Bool]) -> @page_diff_cards.RawFinalizedWordMerge? { @page_diff_cards.finalize_word_merge_json_mbt(was_json, is_json, bridge_span_indices, bridge_decisions) }
#export_name("extractDiffSectionsJsonMbt")
pub fn page_diff_cards__extract_diff_sections_json_mbt(content_json : String) -> FixedArray[@page_diff_cards.RawPageDocDiffSection] { @page_diff_cards.extract_diff_sections_json_mbt(content_json) }
#export_name("extractRichDiffRawJsonMbt")
pub fn page_diff_cards__extract_rich_diff_raw_json_mbt(diff_doc_json : String, before_md : String, after_md : String) -> @page_diff_cards.RawRichDiffPlan { @page_diff_cards.extract_rich_diff_raw_json_mbt(diff_doc_json, before_md, after_md) }
#export_name("finishRichDiffReconcileJsonMbt")
pub fn page_diff_cards__finish_rich_diff_reconcile_json_mbt(plan_json : String, allow_rewrite_pairing : Bool) -> String { @page_diff_cards.finish_rich_diff_reconcile_json_mbt(plan_json, allow_rewrite_pairing) }
#export_name("markdownLinesMbt")
pub fn page_diff_cards__markdown_lines_mbt(markdown : String) -> FixedArray[@page_diff_cards.RawMarkdownLine] { @page_diff_cards.markdown_lines_mbt(markdown) }
#export_name("pageHeadingSlugMbt")
pub fn page_diff_cards__page_heading_slug_mbt(text : String) -> String { @page_diff_cards.page_heading_slug_mbt(text) }
#export_name("pageTitleLineMbt")
pub fn page_diff_cards__page_title_line_mbt(markdown : String) -> @page_diff_cards.RawPageTitleLine? { @page_diff_cards.page_title_line_mbt(markdown) }
#export_name("sanitizePageTitleMbt")
pub fn page_diff_cards__sanitize_page_title_mbt(raw : String, stripped : String) -> String? { @page_diff_cards.sanitize_page_title_mbt(raw, stripped) }
#export_name("pageBlocksMbt")
pub fn page_diff_cards__page_blocks_mbt(markdown : String) -> FixedArray[@page_diff_cards.RawPageBlock] { @page_diff_cards.page_blocks_mbt(markdown) }
#export_name("pageRemovedSectionsMbt")
pub fn page_diff_cards__page_removed_sections_mbt(before : String, after : String) -> FixedArray[String] { @page_diff_cards.page_removed_sections_mbt(before, after) }
#export_name("pageSectionMbt")
pub fn page_diff_cards__page_section_mbt(markdown : String, id : String) -> @page_diff_cards.RawPageSection? { @page_diff_cards.page_section_mbt(markdown, id) }
#export_name("pageOutlineMbt")
pub fn page_diff_cards__page_outline_mbt(markdown : String) -> FixedArray[@page_diff_cards.RawPageOutlineEntry] { @page_diff_cards.page_outline_mbt(markdown) }
#export_name("replacePageSectionAtMbt")
pub fn page_diff_cards__replace_page_section_at_mbt(markdown : String, sec_start : Int32, sec_end : Int32, tail_start_in_slice : Int32, text : String) -> String { @page_diff_cards.replace_page_section_at_mbt(markdown, sec_start, sec_end, tail_start_in_slice, text) }
#export_name("pageBlockAtMbt")
pub fn page_diff_cards__page_block_at_mbt(markdown : String, offset : Int32) -> String { @page_diff_cards.page_block_at_mbt(markdown, offset) }
#export_name("pageChangedBlocksMbt")
pub fn page_diff_cards__page_changed_blocks_mbt(before : String, after : String) -> FixedArray[String] { @page_diff_cards.page_changed_blocks_mbt(before, after) }
#export_name("mergePageTextMbt")
pub fn page_diff_cards__merge_page_text_mbt(base : String, ours : String, theirs : String) -> @page_diff_cards.RawPageMergeResult { @page_diff_cards.merge_page_text_mbt(base, ours, theirs) }
#export_name("mergePageWordsMbt")
pub fn page_diff_cards__merge_page_words_mbt(base : String, ours : String, theirs : String, prefer_mode : Int32) -> @page_diff_cards.RawPageMergeResult { @page_diff_cards.merge_page_words_mbt(base, ours, theirs, prefer_mode) }
#export_name("mergePageConvergingMbt")
pub fn page_diff_cards__merge_page_converging_mbt(base : String, ours : String, theirs : String, prefer_ours : Bool) -> @page_diff_cards.RawPageConvergingMergeResult { @page_diff_cards.merge_page_converging_mbt(base, ours, theirs, prefer_ours) }
#export_name("pageLineDiffMbt")
pub fn page_diff_cards__page_line_diff_mbt(before : String, after : String) -> FixedArray[@page_diff_cards.RawPageLineDiffPart] { @page_diff_cards.page_line_diff_mbt(before, after) }
#export_name("pageChangeGistMbt")
pub fn page_diff_cards__page_change_gist_mbt(before : String, after : String) -> @page_diff_cards.RawPageChangeGist { @page_diff_cards.page_change_gist_mbt(before, after) }
#export_name("pageEditWindowMbt")
pub fn page_diff_cards__page_edit_window_mbt(a : FixedArray[String], b : FixedArray[String]) -> @page_diff_cards.RawPageEditWindow { @page_diff_cards.page_edit_window_mbt(a, b) }
#export_name("leadTopicMbt")
pub fn page_diff_cards__lead_topic_mbt(text : String) -> String { @page_diff_cards.lead_topic_mbt(text) }
#export_name("topicsAlikeMbt")
pub fn page_diff_cards__topics_alike_mbt(a_topic : String, b_topic : String) -> Bool { @page_diff_cards.topics_alike_mbt(a_topic, b_topic) }
#export_name("pageEditGlimpsesMbt")
pub fn page_diff_cards__page_edit_glimpses_mbt(before : String, after : String) -> FixedArray[@page_diff_cards.RawPageEditGlimpse] { @page_diff_cards.page_edit_glimpses_mbt(before, after) }
#export_name("pageReferencesInMbt")
pub fn page_diff_cards__page_references_in_mbt(body : String) -> FixedArray[String] { @page_diff_cards.page_references_in_mbt(body) }
#export_name("pageReferenceTokenMbt")
pub fn page_diff_cards__page_reference_token_mbt(page_id : String, block_id : String) -> String { @page_diff_cards.page_reference_token_mbt(page_id, block_id) }
#export_name("pageReferenceSpansMbt")
pub fn page_diff_cards__page_reference_spans_mbt(text : String) -> FixedArray[@page_diff_cards.RawPageReferenceSpan] { @page_diff_cards.page_reference_spans_mbt(text) }
#export_name("validateGitHubFileRefMbt")
pub fn page_diff_cards__validate_github_file_ref_mbt(owner : String, repo : String, path_parts : FixedArray[String], ref_name : String?) -> @page_diff_cards.RawGitHubFileRef? { @page_diff_cards.validate_github_file_ref_mbt(owner, repo, path_parts, ref_name) }
#export_name("extractGitHubFileRawLinksMbt")
pub fn page_diff_cards__extract_github_file_raw_links_mbt(markdown : String) -> FixedArray[String] { @page_diff_cards.extract_github_file_raw_links_mbt(markdown) }
#export_name("pageFileEntryMbt")
pub fn page_diff_cards__page_file_entry_mbt(file : String) -> @page_diff_cards.RawPageFileAttachment? { @page_diff_cards.page_file_entry_mbt(file) }
#export_name("pageFileReferenceMbt")
pub fn page_diff_cards__page_file_reference_mbt(scheme : String, content_hash : String, mime_type : String, filename : String, ext_from_mime_helper : String) -> String? { @page_diff_cards.page_file_reference_mbt(scheme, content_hash, mime_type, filename, ext_from_mime_helper) }
#export_name("extractSchemeHashFilesMbt")
pub fn page_diff_cards__extract_scheme_hash_files_mbt(markdown : String, scheme : String) -> FixedArray[String] { @page_diff_cards.extract_scheme_hash_files_mbt(markdown, scheme) }
#export_name("parseHashDotExtMbt")
pub fn page_diff_cards__parse_hash_dot_ext_mbt(file : String) -> @page_diff_cards.RawPageMedia? { @page_diff_cards.parse_hash_dot_ext_mbt(file) }
#export_name("isSha256HexMbt")
pub fn page_diff_cards__is_sha256_hex_mbt(s : String) -> Bool { @page_diff_cards.is_sha256_hex_mbt(s) }
#export_name("isDuplicatedFullPageCorruptionMbt")
pub fn page_diff_cards__is_duplicated_full_page_corruption_mbt(base : String, live : String) -> Bool { @page_diff_cards.is_duplicated_full_page_corruption_mbt(base, live) }
