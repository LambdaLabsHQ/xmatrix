#export_name("validateDocumentWindowTokenJson")
pub fn channel_doc__validate_document_window_token_json(raw_json : String) -> String? { @channel_doc.validate_document_window_token_json(raw_json) }
#export_name("validateUnifiedDocumentRefJson")
pub fn channel_doc__validate_unified_document_ref_json(raw_json : String) -> String? { @channel_doc.validate_unified_document_ref_json(raw_json) }
#export_name("validateDocumentEndpointJson")
pub fn channel_doc__validate_document_endpoint_json(raw_json : String) -> String? { @channel_doc.validate_document_endpoint_json(raw_json) }
#export_name("validateDirectedDocumentRangeJson")
pub fn channel_doc__validate_directed_document_range_json(raw_json : String) -> String? { @channel_doc.validate_directed_document_range_json(raw_json) }
#export_name("validateChannelDocumentPatchRequestJson")
pub fn channel_doc__validate_channel_document_patch_request_json(raw_json : String) -> String? { @channel_doc.validate_channel_document_patch_request_json(raw_json) }
#export_name("validateChannelDocumentCursorRequestJson")
pub fn channel_doc__validate_channel_document_cursor_request_json(raw_json : String) -> String? { @channel_doc.validate_channel_document_cursor_request_json(raw_json) }
#export_name("validateCrossSourceCommentSpanJson")
pub fn channel_doc__validate_cross_source_comment_span_json(raw_json : String) -> String? { @channel_doc.validate_cross_source_comment_span_json(raw_json) }
#export_name("validateChannelDocumentCommentPayloadJson")
pub fn channel_doc__validate_channel_document_comment_payload_json(raw_json : String) -> String? { @channel_doc.validate_channel_document_comment_payload_json(raw_json) }
#export_name("validateChannelDocumentCommentCreateRequestJson")
pub fn channel_doc__validate_channel_document_comment_create_request_json(raw_json : String) -> String? { @channel_doc.validate_channel_document_comment_create_request_json(raw_json) }
#export_name("validateChannelDocumentCommentUpdateRequestJson")
pub fn channel_doc__validate_channel_document_comment_update_request_json(raw_json : String) -> String? { @channel_doc.validate_channel_document_comment_update_request_json(raw_json) }
#export_name("validateDocumentTransactionRequestJson")
pub fn channel_doc__validate_document_transaction_request_json(raw_json : String) -> String? { @channel_doc.validate_document_transaction_request_json(raw_json) }
#export_name("validateDocumentTransactionUndoRequestJson")
pub fn channel_doc__validate_document_transaction_undo_request_json(raw_json : String) -> String? { @channel_doc.validate_document_transaction_undo_request_json(raw_json) }
#export_name("scanMarkdownHeadingStep")
pub fn channel_doc__scan_markdown_heading_step(raw_line : String, active_fence_char : String?, active_fence_len : Int32) -> @channel_doc.ScannedHeadingStep { @channel_doc.scan_markdown_heading_step(raw_line, active_fence_char, active_fence_len) }
#export_name("extractChannelDocumentOutlineMbt")
pub fn channel_doc__extract_channel_document_outline_mbt(text : String) -> FixedArray[@channel_doc.ExtractedOutlineHeading] { @channel_doc.extract_channel_document_outline_mbt(text) }
#export_name("plainOutlineHeadingText")
pub fn channel_doc__plain_outline_heading_text(raw : String) -> String { @channel_doc.plain_outline_heading_text(raw) }
#export_name("isOutlineEligibleChannelBodyMbt")
pub fn channel_doc__is_outline_eligible_channel_body_mbt(body : String, metadata_json : String) -> Bool { @channel_doc.is_outline_eligible_channel_body_mbt(body, metadata_json) }
