#export_name("getConnectorAgentUseCases")
pub fn lib_core__get_connector_agent_use_cases(provider_id : String) -> FixedArray[String] { @lib_core.get_connector_agent_use_cases(provider_id) }
#export_name("orderConnectorIndices")
pub fn lib_core__order_connector_indices(connectors : FixedArray[@lib_core.MbtConnectorListItem], connections : FixedArray[@lib_core.MbtConnectionStatus]) -> FixedArray[Int32] { @lib_core.order_connector_indices(connectors, connections) }
#export_name("groupConnectorIndices")
pub fn lib_core__group_connector_indices(connectors : FixedArray[@lib_core.MbtConnectorListItem], connections : FixedArray[@lib_core.MbtConnectionStatus]) -> FixedArray[@lib_core.MbtConnectorGroupIndices] { @lib_core.group_connector_indices(connectors, connections) }
#export_name("guideBasePath")
pub fn lib_core__guide_base_path(file : String) -> String { @lib_core.guide_base_path(file) }
#export_name("parseGuideFrontMatter")
pub fn lib_core__parse_guide_front_matter(raw : String) -> @lib_core.MbtGuideFrontMatter? { @lib_core.parse_guide_front_matter(raw) }
#export_name("extractGuideBodyAfterHeading")
pub fn lib_core__extract_guide_body_after_heading(markdown : String, title_start : Int32) -> String { @lib_core.extract_guide_body_after_heading(markdown, title_start) }
#export_name("resolveGuideSlugFile")
pub fn lib_core__resolve_guide_slug_file(slug : FixedArray[String]) -> String? { @lib_core.resolve_guide_slug_file(slug) }
#export_name("rewriteGuideLinkHref")
pub fn lib_core__rewrite_guide_link_href(href : String) -> @lib_core.MbtGuideLinkRewrite? { @lib_core.rewrite_guide_link_href(href) }
#export_name("parseConnectorReplCell")
pub fn lib_core__parse_connector_repl_cell(body : String, provider : String, action : String, start : Int32, command_end : Int32, has_target : Bool, target_start : Int32, target_end : Int32) -> @lib_core.MbtParsedConnectorReplCell? { @lib_core.parse_connector_repl_cell(body, provider, action, start, command_end, has_target, target_start, target_end) }
#export_name("formatDurationMs")
pub fn lib_core__format_duration_ms(has_ms : Bool, ms : Double) -> String? { @lib_core.format_duration_ms(has_ms, ms) }
#export_name("classifyEvaluatedMeta")
pub fn lib_core__classify_evaluated_meta(js_type : String, is_null_or_undef : Bool, is_array : Bool, is_integer : Bool, item_or_key_count : Int32) -> @lib_core.MbtEvaluatedMeta { @lib_core.classify_evaluated_meta(js_type, is_null_or_undef, is_array, is_integer, item_or_key_count) }
#export_name("computeTabularColumns")
pub fn lib_core__compute_tabular_columns(rows : FixedArray[@lib_core.MbtTabularRowShape]) -> FixedArray[String]? { @lib_core.compute_tabular_columns(rows) }
#export_name("formatScalarPreviewString")
pub fn lib_core__format_scalar_preview_string(value : String) -> String { @lib_core.format_scalar_preview_string(value) }
#export_name("formatScalarPreviewObjectKeys")
pub fn lib_core__format_scalar_preview_object_keys(keys : FixedArray[String]) -> String { @lib_core.format_scalar_preview_object_keys(keys) }
#export_name("formatScalarPreviewArray")
pub fn lib_core__format_scalar_preview_array(length : Int32) -> String { @lib_core.format_scalar_preview_array(length) }
#export_name("formatCompactFlatRecordSummary")
pub fn lib_core__format_compact_flat_record_summary(keys : FixedArray[String], previews : FixedArray[String]) -> String { @lib_core.format_compact_flat_record_summary(keys, previews) }
#export_name("parseConnectorReceiptBody")
pub fn lib_core__parse_connector_receipt_body(body : String) -> @lib_core.MbtReceiptBodyResult { @lib_core.parse_connector_receipt_body(body) }
#export_name("planHubTransportAttempt")
pub fn lib_core__plan_hub_transport_attempt(input : @lib_core.MbtHubTransportAttemptInput) -> @lib_core.MbtHubTransportPlan { @lib_core.plan_hub_transport_attempt(input) }
#export_name("decideHubRenewalOutcome")
pub fn lib_core__decide_hub_renewal_outcome(result : String) -> String { @lib_core.decide_hub_renewal_outcome(result) }
#export_name("decideHubHopError")
pub fn lib_core__decide_hub_hop_error(transport : String, aborted : Bool) -> String { @lib_core.decide_hub_hop_error(transport, aborted) }
#export_name("decideHubHopResponse")
pub fn lib_core__decide_hub_hop_response(hop : String, status : Int32, has_edge_proxy_marker : Bool, is_extension : Bool, renewed_after_401 : Bool) -> @lib_core.MbtHubHopResponseDecision { @lib_core.decide_hub_hop_response(hop, status, has_edge_proxy_marker, is_extension, renewed_after_401) }
#export_name("isDeferredHumanFrame")
pub fn lib_core__is_deferred_human_frame(frame_type : String, status : String, has_live_rev : Bool, live_rev : Int32, has_visible_text : Bool) -> Bool { @lib_core.is_deferred_human_frame(frame_type, status, has_live_rev, live_rev, has_visible_text) }
#export_name("resolveHumanPacketMs")
pub fn lib_core__resolve_human_packet_ms(has_explicit : Bool, explicit_ms : Double, is_mobile : Bool) -> Double { @lib_core.resolve_human_packet_ms(has_explicit, explicit_ms, is_mobile) }
#export_name("createHumanPacketState")
pub fn lib_core__create_human_packet_state() -> @lib_core.MbtHumanPacketState { @lib_core.create_human_packet_state() }
#export_name("humanPacketPush")
pub fn lib_core__human_packet_push(state : @lib_core.MbtHumanPacketState, is_json : Bool, frame_type : String, block_id : String, status : String, has_live_rev : Bool, live_rev : Int32, has_visible_text : Bool, char_len : Int32) -> String { @lib_core.human_packet_push(state, is_json, frame_type, block_id, status, has_live_rev, live_rev, has_visible_text, char_len) }
#export_name("humanPacketTake")
pub fn lib_core__human_packet_take(state : @lib_core.MbtHumanPacketState) -> Bool { @lib_core.human_packet_take(state) }
#export_name("humanPacketDispose")
pub fn lib_core__human_packet_dispose(state : @lib_core.MbtHumanPacketState) -> Bool { @lib_core.human_packet_dispose(state) }
#export_name("parseCompareBlock")
pub fn lib_core__parse_compare_block(raw : String) -> @lib_core.MbtCompareBlockData? { @lib_core.parse_compare_block(raw) }
#export_name("parseChecklistBlock")
pub fn lib_core__parse_checklist_block(raw : String) -> @lib_core.MbtChecklistBlockData? { @lib_core.parse_checklist_block(raw) }
#export_name("evaluateCalcFormula")
pub fn lib_core__evaluate_calc_formula(expr : String, vars : FixedArray[@lib_core.MbtCalcVar]) -> @lib_core.MbtCalcEvalResult { @lib_core.evaluate_calc_formula(expr, vars) }
#export_name("parseCalcBlock")
pub fn lib_core__parse_calc_block(raw : String) -> @lib_core.MbtCalcBlockData? { @lib_core.parse_calc_block(raw) }
#export_name("parseFaqBlock")
pub fn lib_core__parse_faq_block(raw : String) -> @lib_core.MbtFaqBlockData? { @lib_core.parse_faq_block(raw) }
#export_name("extractPublicPageFaqs")
pub fn lib_core__extract_public_page_faqs(body : String) -> FixedArray[@lib_core.MbtFaqItemData] { @lib_core.extract_public_page_faqs(body) }
#export_name("parsePollBlock")
pub fn lib_core__parse_poll_block(raw : String) -> @lib_core.MbtPollBlockData? { @lib_core.parse_poll_block(raw) }
#export_name("splitHighlightedHtmlLines")
pub fn lib_core__split_highlighted_html_lines(html : String) -> FixedArray[String] { @lib_core.split_highlighted_html_lines(html) }
#export_name("buildTracedLineRows")
pub fn lib_core__build_traced_line_rows(source : String, highlighted_html : String?, trace : FixedArray[@lib_core.MbtTraceSpanInput]) -> FixedArray[@lib_core.MbtTracedLineRowPlan] { @lib_core.build_traced_line_rows(source, highlighted_html, trace) }
#export_name("lineRangeOffsets")
pub fn lib_core__line_range_offsets(source : String, start_line : Int32, end_line : Int32) -> @lib_core.MbtLineRangeOffsets? { @lib_core.line_range_offsets(source, start_line, end_line) }
#export_name("formatInlineTraceSummary")
pub fn lib_core__format_inline_trace_summary(entry : @lib_core.MbtInlineTraceEntryInput, req : @lib_core.MbtInlineTraceRequestInput?) -> @lib_core.MbtInlineTraceSummary? { @lib_core.format_inline_trace_summary(entry, req) }
#export_name("summarizeTraceHeader")
pub fn lib_core__summarize_trace_header(state : String, has_duration_ms : Bool, duration_ms : Double, trace : FixedArray[@lib_core.MbtHeaderTraceEntry], requests : FixedArray[@lib_core.MbtHeaderRequestInfo]) -> @lib_core.MbtTraceHeaderStamp? { @lib_core.summarize_trace_header(state, has_duration_ms, duration_ms, trace, requests) }
#export_name("matchOwnedCardIndexForRequest")
pub fn lib_core__match_owned_card_index_for_request(want_text : String, want_holder : String, status : String, candidates : FixedArray[@lib_core.MbtOwnedCardCandidateInput]) -> Int32 { @lib_core.match_owned_card_index_for_request(want_text, want_holder, status, candidates) }
#export_name("computeRelativeTimeParts")
pub fn lib_core__compute_relative_time_parts(has_then : Bool, then_ms : Double, now_ms : Double) -> @lib_core.MbtRelativeTimeParts { @lib_core.compute_relative_time_parts(has_then, then_ms, now_ms) }
#export_name("getProblemCopyStatic")
pub fn lib_core__get_problem_copy_static(locale : String) -> @lib_core.MbtProblemCopyStatic { @lib_core.get_problem_copy_static(locale) }
#export_name("formatProblemTemplate")
pub fn lib_core__format_problem_template(locale : String, kind : String, arg : String) -> String { @lib_core.format_problem_template(locale, kind, arg) }
#export_name("formatProblemCount")
pub fn lib_core__format_problem_count(locale : String, kind : String, count : Int32) -> String { @lib_core.format_problem_count(locale, kind, count) }
#export_name("formatStalledTurnTitle")
pub fn lib_core__format_stalled_turn_title(locale : String, has_agent : Bool, agent : String, has_minutes : Bool, minutes : Int32, has_turns : Bool, turns : Int32) -> String { @lib_core.format_stalled_turn_title(locale, has_agent, agent, has_minutes, minutes, has_turns, turns) }
#export_name("formatStalledTurnSettledSummary")
pub fn lib_core__format_stalled_turn_settled_summary(locale : String, has_agent : Bool, agent : String, has_minutes : Bool, minutes : Int32, count : Int32) -> String { @lib_core.format_stalled_turn_settled_summary(locale, has_agent, agent, has_minutes, minutes, count) }
#export_name("createPersistQueueState")
pub fn lib_core__create_persist_queue_state(debounce_ms : Double) -> @lib_core.MbtPersistQueueState { @lib_core.create_persist_queue_state(debounce_ms) }
#export_name("persistQueueShouldDeleteMissing")
pub fn lib_core__persist_queue_should_delete_missing(has_known_key_state : Int32) -> Bool { @lib_core.persist_queue_should_delete_missing(has_known_key_state) }
#export_name("persistQueueSchedule")
pub fn lib_core__persist_queue_schedule(state : @lib_core.MbtPersistQueueState, channel_id : String, immediate : Bool, now_ms : Double, has_store : Bool) -> @lib_core.MbtPersistSchedulePlan { @lib_core.persist_queue_schedule(state, channel_id, immediate, now_ms, has_store) }
#export_name("persistQueueOnImmediateTimerFired")
pub fn lib_core__persist_queue_on_immediate_timer_fired(state : @lib_core.MbtPersistQueueState, channel_id : String) -> Unit { @lib_core.persist_queue_on_immediate_timer_fired(state, channel_id) }
#export_name("persistQueueOnBatchTimerFired")
pub fn lib_core__persist_queue_on_batch_timer_fired(state : @lib_core.MbtPersistQueueState, has_store : Bool) -> FixedArray[String] { @lib_core.persist_queue_on_batch_timer_fired(state, has_store) }
#export_name("persistQueueRecordPersisted")
pub fn lib_core__persist_queue_record_persisted(state : @lib_core.MbtPersistQueueState, channel_id : String, stamp_ms : Double) -> Unit { @lib_core.persist_queue_record_persisted(state, channel_id, stamp_ms) }
#export_name("persistQueueHoldTimers")
pub fn lib_core__persist_queue_hold_timers(state : @lib_core.MbtPersistQueueState) -> @lib_core.MbtPersistHoldResult { @lib_core.persist_queue_hold_timers(state) }
#export_name("persistQueueFlushPending")
pub fn lib_core__persist_queue_flush_pending(state : @lib_core.MbtPersistQueueState, has_store : Bool) -> @lib_core.MbtPersistFlushResult { @lib_core.persist_queue_flush_pending(state, has_store) }
#export_name("persistQueuePurgeAll")
pub fn lib_core__persist_queue_purge_all(state : @lib_core.MbtPersistQueueState) -> @lib_core.MbtPersistCancelResult { @lib_core.persist_queue_purge_all(state) }
#export_name("persistQueuePurgeChannel")
pub fn lib_core__persist_queue_purge_channel(state : @lib_core.MbtPersistQueueState, channel_id : String) -> Bool { @lib_core.persist_queue_purge_channel(state, channel_id) }
#export_name("persistQueueCancelTimers")
pub fn lib_core__persist_queue_cancel_timers(state : @lib_core.MbtPersistQueueState) -> @lib_core.MbtPersistCancelResult { @lib_core.persist_queue_cancel_timers(state) }
#export_name("extractPublicPageSummaryCandidates")
pub fn lib_core__extract_public_page_summary_candidates(body : String) -> FixedArray[String] { @lib_core.extract_public_page_summary_candidates(body) }
#export_name("finalizePublicPageSummaryParagraph")
pub fn lib_core__finalize_public_page_summary_paragraph(without_images : String) -> String { @lib_core.finalize_public_page_summary_paragraph(without_images) }
#export_name("publicPageDescription")
pub fn lib_core__public_page_description(has_summary : Bool, summary : String, fallback_summary : String) -> String { @lib_core.public_page_description(has_summary, summary, fallback_summary) }
#export_name("publicPageLanguage")
pub fn lib_core__public_page_language(title : String, body : String) -> String { @lib_core.public_page_language(title, body) }
#export_name("extractRequestHost")
pub fn lib_core__extract_request_host(x_forwarded_host : String, host_header : String) -> String { @lib_core.extract_request_host(x_forwarded_host, host_header) }
#export_name("shouldRedirectNonPublicReader")
pub fn lib_core__should_redirect_non_public_reader(request_host_header : String, app_host : String, app_origin : String, site_host : String, site_origin : String, is_legacy : Bool) -> Bool { @lib_core.should_redirect_non_public_reader(request_host_header, app_host, app_origin, site_host, site_origin, is_legacy) }
#export_name("publicPageLegacyCanonicalPath")
pub fn lib_core__public_page_legacy_canonical_path(space_id : String, page_id : String, kind : String) -> String { @lib_core.public_page_legacy_canonical_path(space_id, page_id, kind) }
#export_name("publicPageMediaRoute")
pub fn lib_core__public_page_media_route(space_id : String, page_id : String, public_id : String, file : String) -> String { @lib_core.public_page_media_route(space_id, page_id, public_id, file) }
#export_name("buildPublicPageOgCardPath")
pub fn lib_core__build_public_page_og_card_path(kind : String, public_id : String, head_revision : Double, has_updated_ms : Bool, updated_ms : Double) -> String { @lib_core.build_public_page_og_card_path(kind, public_id, head_revision, has_updated_ms, updated_ms) }
#export_name("extractPublicPageImageMatches")
pub fn lib_core__extract_public_page_image_matches(body : String) -> FixedArray[@lib_core.MbtMarkdownImageMatch] { @lib_core.extract_public_page_image_matches(body) }
#export_name("isEligibleExternalOgImageUrl")
pub fn lib_core__is_eligible_external_og_image_url(raw_url : String) -> Bool { @lib_core.is_eligible_external_og_image_url(raw_url) }
#export_name("buildPublicPageJsonLd")
pub fn lib_core__build_public_page_json_ld(title : String, description : String, canonical_url : String, published_at : String, updated_at : String, language : String, og_image_url : String, authors : FixedArray[@lib_core.MbtPublicPageAuthor], site_origin : String, body : String) -> String { @lib_core.build_public_page_json_ld(title, description, canonical_url, published_at, updated_at, language, og_image_url, authors, site_origin, body) }
#export_name("computeAttributedShareParams")
pub fn lib_core__compute_attributed_share_params(source : String, medium : String, content : String, section_hash : String) -> @lib_core.MbtAttributedShareParams { @lib_core.compute_attributed_share_params(source, medium, content, section_hash) }
#export_name("computeXIntentPlan")
pub fn lib_core__compute_x_intent_plan(title : String, quote : String, explicit_content : String) -> @lib_core.MbtXIntentPlan { @lib_core.compute_x_intent_plan(title, quote, explicit_content) }
#export_name("buildPublicOgPreviewPath")
pub fn lib_core__build_public_og_preview_path(origin : String, kind : String, public_id : String) -> String? { @lib_core.build_public_og_preview_path(origin, kind, public_id) }
#export_name("buildPublicSignupPath")
pub fn lib_core__build_public_signup_path(kind : String, public_id_or_target_id : String) -> String { @lib_core.build_public_signup_path(kind, public_id_or_target_id) }
#export_name("broadcastChannelName")
pub fn lib_core__broadcast_channel_name(hub_origin : String, user_id : String, client_profile_id : String) -> String { @lib_core.broadcast_channel_name(hub_origin, user_id, client_profile_id) }
#export_name("formatFallbackBroadcastSenderId")
pub fn lib_core__format_fallback_broadcast_sender_id(now_ms : Double, random_chunk : String) -> String { @lib_core.format_fallback_broadcast_sender_id(now_ms, random_chunk) }
#export_name("shouldDeliverBroadcastEvent")
pub fn lib_core__should_deliver_broadcast_event(has_valid_type : Bool, event_type : String, event_sender_id : String, target_sender_id : String, self_sender_id : String) -> Bool { @lib_core.should_deliver_broadcast_event(has_valid_type, event_type, event_sender_id, target_sender_id, self_sender_id) }
#export_name("isAbortErrorName")
pub fn lib_core__is_abort_error_name(name : String) -> Bool { @lib_core.is_abort_error_name(name) }
#export_name("isSessionEndedMessage")
pub fn lib_core__is_session_ended_message(message : String) -> Bool { @lib_core.is_session_ended_message(message) }
#export_name("classifyApiError")
pub fn lib_core__classify_api_error(status : Int32, code : String, message : String, persistent : Bool, transient : Bool, hub_reference : String, specific : String) -> @lib_core.MbtUserFacingError { @lib_core.classify_api_error(status, code, message, persistent, transient, hub_reference, specific) }
#export_name("formatUserFacingProblem")
pub fn lib_core__format_user_facing_problem(problem_message : String, specific : String, retryable : Bool, requires_sign_in : Bool) -> @lib_core.MbtUserFacingError { @lib_core.format_user_facing_problem(problem_message, specific, retryable, requires_sign_in) }
#export_name("classifyNonApiError")
pub fn lib_core__classify_non_api_error(action : String, specific : String, is_ios_client : Bool, is_error_instance : Bool, error_name : String, error_message : String, is_send_deadline : Bool) -> @lib_core.MbtNonApiErrorDecision { @lib_core.classify_non_api_error(action, specific, is_ios_client, is_error_instance, error_name, error_message, is_send_deadline) }
#export_name("getXMatrixProxyRouteMeta")
pub fn lib_core__get_xmatrix_proxy_route_meta(pattern : String) -> @lib_core.MbtProxyRouteMeta? { @lib_core.get_xmatrix_proxy_route_meta(pattern) }
#export_name("resolveXMatrixProxyTarget")
pub fn lib_core__resolve_xmatrix_proxy_target(route_id : Int32, method_name : String, params : FixedArray[@lib_core.MbtKeyValue], query : FixedArray[@lib_core.MbtKeyValue], raw_search : String, rest : FixedArray[String]) -> @lib_core.MbtProxyTargetResolution { @lib_core.resolve_xmatrix_proxy_target(route_id, method_name, params, query, raw_search, rest) }
