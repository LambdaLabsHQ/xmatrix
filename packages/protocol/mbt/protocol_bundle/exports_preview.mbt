#export_name("pageBodySafetyMaxMib")
pub fn preview__page_body_safety_max_mib() -> Int32 { @preview.page_body_safety_max_mib() }
#export_name("pageBodySafetyMaxBytes")
pub fn preview__page_body_safety_max_bytes() -> Int32 { @preview.page_body_safety_max_bytes() }
#export_name("isWithinPageBodySafetyCeiling")
pub fn preview__is_within_page_body_safety_ceiling(utf8_byte_length : Double) -> Bool { @preview.is_within_page_body_safety_ceiling(utf8_byte_length) }
#export_name("pageBriefingMaxDays")
pub fn preview__page_briefing_max_days() -> Int32 { @preview.page_briefing_max_days() }
#export_name("pageDocumentFragment")
pub fn preview__page_document_fragment() -> String { @preview.page_document_fragment() }
#export_name("maxMessageNornPrograms")
pub fn preview__max_message_norn_programs() -> Int32 { @preview.max_message_norn_programs() }
#export_name("spaceDreamChannelCreatedBy")
pub fn preview__space_dream_channel_created_by() -> String { @preview.space_dream_channel_created_by() }
#export_name("spaceDreamChannelTitle")
pub fn preview__space_dream_channel_title() -> String { @preview.space_dream_channel_title() }
#export_name("pageResultKinds")
pub fn preview__page_result_kinds() -> FixedArray[String] { @preview.page_result_kinds() }
#export_name("isPageResultKind")
pub fn preview__is_page_result_kind(kind : String) -> Bool { @preview.is_page_result_kind(kind) }
#export_name("pageBriefingTones")
pub fn preview__page_briefing_tones() -> FixedArray[String] { @preview.page_briefing_tones() }
#export_name("isPageBriefingTone")
pub fn preview__is_page_briefing_tone(tone : String) -> Bool { @preview.is_page_briefing_tone(tone) }
#export_name("pageBriefingWindowSpecs")
pub fn preview__page_briefing_window_specs() -> FixedArray[@preview.PageBriefingWindowSpec] { @preview.page_briefing_window_specs() }
#export_name("pageCursorTrailVerbs")
pub fn preview__page_cursor_trail_verbs() -> FixedArray[String] { @preview.page_cursor_trail_verbs() }
#export_name("isPageCursorTrailVerb")
pub fn preview__is_page_cursor_trail_verb(verb : String) -> Bool { @preview.is_page_cursor_trail_verb(verb) }
#export_name("pageCursorTrailScopes")
pub fn preview__page_cursor_trail_scopes() -> FixedArray[String] { @preview.page_cursor_trail_scopes() }
#export_name("isPageCursorTrailScope")
pub fn preview__is_page_cursor_trail_scope(scope : String) -> Bool { @preview.is_page_cursor_trail_scope(scope) }
#export_name("spaceDreamFindingKinds")
pub fn preview__space_dream_finding_kinds() -> FixedArray[String] { @preview.space_dream_finding_kinds() }
#export_name("isSpaceDreamFindingKind")
pub fn preview__is_space_dream_finding_kind(kind : String) -> Bool { @preview.is_space_dream_finding_kind(kind) }
#export_name("spaceDreamSeverities")
pub fn preview__space_dream_severities() -> FixedArray[String] { @preview.space_dream_severities() }
#export_name("isSpaceDreamSeverity")
pub fn preview__is_space_dream_severity(severity : String) -> Bool { @preview.is_space_dream_severity(severity) }
#export_name("spaceDreamProposalKinds")
pub fn preview__space_dream_proposal_kinds() -> FixedArray[String] { @preview.space_dream_proposal_kinds() }
#export_name("isSpaceDreamProposalKind")
pub fn preview__is_space_dream_proposal_kind(kind : String) -> Bool { @preview.is_space_dream_proposal_kind(kind) }
#export_name("formatPageAuthorLabel")
pub fn preview__format_page_author_label(label : String, client_id : String?, app_name : String?) -> String { @preview.format_page_author_label(label, client_id, app_name) }
#export_name("computePageAuthorColor")
pub fn preview__compute_page_author_color(kind : String, id : String) -> String { @preview.compute_page_author_color(kind, id) }
#export_name("computePageBriefingWindow")
pub fn preview__compute_page_briefing_window(now : Double, key : String) -> @preview.PageBriefingWindowRange { @preview.compute_page_briefing_window(now, key) }
#export_name("isSupportedNornEdition")
pub fn preview__is_supported_norn_edition(edition : String) -> Bool { @preview.is_supported_norn_edition(edition) }
#export_name("parseNornLibBlock")
pub fn preview__parse_norn_lib_block(info : String) -> @preview.RawNornNamedBlock? { @preview.parse_norn_lib_block(info) }
#export_name("parseNornFactsBlock")
pub fn preview__parse_norn_facts_block(info : String) -> @preview.RawNornFactsBlock? { @preview.parse_norn_facts_block(info) }
#export_name("parseNornRunBlock")
pub fn preview__parse_norn_run_block(info : String) -> @preview.RawNornNamedBlock? { @preview.parse_norn_run_block(info) }
#export_name("nornMessageProgramId")
pub fn preview__norn_message_program_id(messageId : String, blockIndex : Double) -> String { @preview.norn_message_program_id(messageId, blockIndex) }
#export_name("parseNornMessageProgramIdCore")
pub fn preview__parse_norn_message_program_id_core(programId : String) -> @preview.NornMessageProgramRef { @preview.parse_norn_message_program_id_core(programId) }
#export_name("stripCommentHeaderForPreview")
pub fn preview__strip_comment_header_for_preview(body : String) -> String { @preview.strip_comment_header_for_preview(body) }
#export_name("prepareBodyForPreviewLabel")
pub fn preview__prepare_body_for_preview_label(body : String) -> String { @preview.prepare_body_for_preview_label(body) }
#export_name("finalizeLabeledPreview")
pub fn preview__finalize_labeled_preview(labeled : String) -> String { @preview.finalize_labeled_preview(labeled) }
#export_name("compactMessageBodyPreviewPlain")
pub fn preview__compact_message_body_preview_plain(body : String) -> String { @preview.compact_message_body_preview_plain(body) }
#export_name("inlinePreviewSegmentsCore")
pub fn preview__inline_preview_segments_core(source : String) -> FixedArray[@preview.RawPreviewSegment] { @preview.inline_preview_segments_core(source) }
#export_name("plainPreviewText")
pub fn preview__plain_preview_text(source : String) -> String { @preview.plain_preview_text(source) }
