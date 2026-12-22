#export_name("mathFlowInit")
pub fn markdown_ast__math_flow_init(is_interrupt : Bool) -> @markdown_ast.MathTokenState { @markdown_ast.math_flow_init(is_interrupt) }
#export_name("mathFlowStep")
pub fn markdown_ast__math_flow_step(st : @markdown_ast.MathTokenState, code : Int32) -> Int32 { @markdown_ast.math_flow_step(st, code) }
#export_name("mathCloseFenceInit")
pub fn markdown_ast__math_close_fence_init() -> @markdown_ast.MathTokenState { @markdown_ast.math_close_fence_init() }
#export_name("mathCloseFenceStep")
pub fn markdown_ast__math_close_fence_step(st : @markdown_ast.MathTokenState, code : Int32) -> Int32 { @markdown_ast.math_close_fence_step(st, code) }
#export_name("mathTextPrevious")
pub fn markdown_ast__math_text_previous(code : Int32) -> Bool { @markdown_ast.math_text_previous(code) }
#export_name("mathTextInit")
pub fn markdown_ast__math_text_init() -> @markdown_ast.MathTokenState { @markdown_ast.math_text_init() }
#export_name("mathTextStep")
pub fn markdown_ast__math_text_step(st : @markdown_ast.MathTokenState, code : Int32) -> Int32 { @markdown_ast.math_text_step(st, code) }
#export_name("finalizeMathFlow")
pub fn markdown_ast__finalize_math_flow(parts : FixedArray[String], is_multi_line : Bool) -> @markdown_ast.MathFlowFinalized { @markdown_ast.finalize_math_flow(parts, is_multi_line) }
#export_name("standaloneDisplayMathTex")
pub fn markdown_ast__standalone_display_math_tex(raw : String, value : String) -> String? { @markdown_ast.standalone_display_math_tex(raw, value) }
#export_name("parseMathMarkdownSource")
pub fn markdown_ast__parse_math_markdown_source(source : String, block_context : Bool) -> @markdown_ast.RawParsedMath? { @markdown_ast.parse_math_markdown_source(source, block_context) }
#export_name("coWriteParserInit")
pub fn markdown_ast__co_write_parser_init() -> @markdown_ast.CoWriteParserState { @markdown_ast.co_write_parser_init() }
#export_name("coWriteParserPush")
pub fn markdown_ast__co_write_parser_push(state : @markdown_ast.CoWriteParserState, text : String) -> @markdown_ast.CoWriteStepResult { @markdown_ast.co_write_parser_push(state, text) }
#export_name("coWriteParserFinish")
pub fn markdown_ast__co_write_parser_finish(state : @markdown_ast.CoWriteParserState) -> @markdown_ast.CoWriteStepResult { @markdown_ast.co_write_parser_finish(state) }
#export_name("parsePageCoWriteReplyJson")
pub fn markdown_ast__parse_page_co_write_reply_json(raw_json : String) -> @markdown_ast.RawCoWriteReply? { @markdown_ast.parse_page_co_write_reply_json(raw_json) }
#export_name("canBuildPlainParagraphFast")
pub fn markdown_ast__can_build_plain_paragraph_fast(markdown : String) -> Bool { @markdown_ast.can_build_plain_paragraph_fast(markdown) }
#export_name("normalizeLineEndings")
pub fn markdown_ast__normalize_line_endings(markdown : String) -> String { @markdown_ast.normalize_line_endings(markdown) }
#export_name("mdTreeToPageAst")
pub fn markdown_ast__md_tree_to_page_ast(markdown : String, root : @markdown_ast.RawMdNode, include_spans : Bool, collect_source_events : Bool) -> @markdown_ast.PageAstBuildResult { @markdown_ast.md_tree_to_page_ast(markdown, root, include_spans, collect_source_events) }
#export_name("normalizeCursorAnchorExcerpt")
pub fn markdown_ast__normalize_cursor_anchor_excerpt(text : String) -> String? { @markdown_ast.normalize_cursor_anchor_excerpt(text) }
#export_name("extractParagraphExcerptFromMd")
pub fn markdown_ast__extract_paragraph_excerpt_from_md(markdown : String, root : @markdown_ast.RawMdNode, has_char_offset : Bool, char_offset : Double) -> String? { @markdown_ast.extract_paragraph_excerpt_from_md(markdown, root, has_char_offset, char_offset) }
#export_name("isLiveOverviewChannel")
pub fn markdown_ast__is_live_overview_channel(has_channel : Bool, channel_id : String, created_by : String, bound_channel_id : String) -> Bool { @markdown_ast.is_live_overview_channel(has_channel, channel_id, created_by, bound_channel_id) }
#export_name("extractLiveOverviewDocumentBlocks")
pub fn markdown_ast__extract_live_overview_document_blocks(blocks : FixedArray[@markdown_ast.RawLiveOverviewSourceBlock], fallback_updated_at : String) -> FixedArray[@markdown_ast.RawLiveOverviewDocumentBlock] { @markdown_ast.extract_live_overview_document_blocks(blocks, fallback_updated_at) }
#export_name("extractLiveOverviewDigest")
pub fn markdown_ast__extract_live_overview_digest(blocks : FixedArray[@markdown_ast.RawLiveOverviewSourceBlock], fallback_updated_at : String) -> @markdown_ast.RawLiveOverviewDigest? { @markdown_ast.extract_live_overview_digest(blocks, fallback_updated_at) }
