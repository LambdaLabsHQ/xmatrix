///|
/// White-box unit tests covering `cutover_and_cowriter.mbt` and `r2_and_notion.mbt`.

///|
test "cutover_and_cowriter covers parity, row normalization, selection, and cowriter" {
  assert_true(cutover_is_retryable_pg_code("40P01", ""))
  assert_true(cutover_is_retryable_pg_code("", "40001"))
  assert_false(cutover_is_retryable_pg_code("23505", ""))

  let row_json = "{\"blockId\":\"b1\",\"annotations\":[],\"legacySequence\":1,\"position\":\"a0\",\"entityVersion\":2,\"authorKind\":\"user\",\"blockKind\":\"prose\",\"body\":\"hi\",\"archivedAt\":null,\"attachments\":[{\"id\":\"att1\"}],\"metadata\":{}}"
  let hist = cutover_block_row_to_history_json("ch1", row_json)
  assert_true(str_contains(hist, "\"xmatrix.message.text\""))
  assert_true(str_contains(hist, "\"channelId\":\"ch1\""))
  let row_custom = "{\"blockId\":\"b2\",\"legacySequence\":null,\"position\":\"a1\",\"entityVersion\":1,\"authorKind\":\"agent\",\"blockKind\":\"custom\",\"body\":\"x\",\"archivedAt\":null,\"attachments\":[{\"id\":\"att1\",\"channelId\":\"chX\",\"messageId\":\"mX\"}],\"metadata\":{}}"
  assert_true(str_contains(cutover_block_row_to_history_json("ch1", row_custom), "\"custom\""))

  let exp = "[{\"blockId\":\"b1\",\"position\":\"a0\",\"legacySequence\":1,\"blockKind\":\"prose\",\"body\":\"hi\",\"entityVersion\":2,\"archivedAt\":null,\"attachments\":[{\"id\":\"att1\"}]},{\"blockId\":\"b2\",\"archivedAt\":\"2026-01-01\"}]"
  assert_true(str_contains(cutover_verify_full_blocks_parity_json(exp, "[" + row_json + "]"), "\"ok\":true"))
  assert_true(str_contains(cutover_verify_full_blocks_parity_json(exp, "[]"), "expected 1 active blocks"))
  assert_true(str_contains(cutover_verify_full_blocks_parity_json(exp, "[{\"blockId\":\"b1\",\"position\":\"a0\",\"legacySequence\":1,\"blockKind\":\"prose\",\"body\":\"diff\",\"entityVersion\":2,\"attachments\":[{\"id\":\"att1\"}]}]"), "parity mismatch at index 0"))
  assert_true(str_contains(cutover_verify_full_blocks_parity_json(exp, "[{\"blockId\":\"b1\",\"position\":\"a0\",\"legacySequence\":1,\"blockKind\":\"prose\",\"body\":\"hi\",\"entityVersion\":2,\"attachments\":[]}]"), "parity mismatch"))

  assert_true(str_contains(cutover_verify_persisted_batch_json("[{\"blockId\":\"b1\",\"position\":\"a0\",\"legacySequence\":1,\"blockKind\":\"prose\",\"body\":\"hi\",\"entityVersion\":2,\"attachments\":[{\"id\":\"att1\"}]}]", "[" + row_json + "]", false), "\"ok\":true"))
  assert_true(str_contains(cutover_verify_persisted_batch_json("[{\"blockId\":\"b1\"}]", "[]", true), "\"ok\":true"))
  assert_true(str_contains(cutover_verify_persisted_batch_json("[{\"blockId\":\"b1\"}]", "[]", false), "missing persisted block"))
  assert_true(str_contains(cutover_verify_persisted_batch_json("[{\"blockId\":\"b1\",\"body\":\"other\",\"position\":\"a0\",\"legacySequence\":1,\"entityVersion\":2}]", "[" + row_json + "]", false), "parity mismatch for b1"))

  assert_eq(cutover_verify_window_parity("a", "a", 1, 1, 1, 1, "{}", "{}"), "")
  assert_true(cutover_verify_window_parity("a", "b", 1, 1, 1, 1, "{}", "{}").length() > 0)

  assert_true(str_contains(cutover_normalize_legacy_row_json("{\"senderKind\":\"agent\",\"senderId\":\"a1\",\"messageKind\":\"xmatrix.message.text\",\"entityVersion\":2,\"updatedAt\":\"2026\"}", "{\"messageId\":\"m1\",\"sequence\":3,\"body\":\"hello\",\"attachments\":[],\"metadata\":{}}", "p1"), "\"blockKind\":\"prose\""))
  assert_true(str_contains(cutover_normalize_legacy_row_json("{}", "{\"messageId\":\"m2\",\"from\":{\"kind\":\"other\",\"userId\":\"u2\"},\"deletedAt\":\"2026\"}", "p2"), "\"authorKind\":\"user\""))
  assert_true(str_contains(cutover_normalize_legacy_row_json("{}", "{}", "p"), "\"ok\":false"))

  assert_eq(cutover_check_selection_earlier_page("document", 2, 1.0, 1.0, 5.0, 5.0, "b1", "b2", 100, 1000), "ok")
  assert_eq(cutover_check_selection_earlier_page("hybrid", 2, 1.0, 1.0, 5.0, 5.0, "b1", "b2", 100, 1000), "window_mismatch")
  assert_eq(cutover_check_selection_earlier_page("document", 2, 1.0, 1.0, 5.0, 5.0, "b1", "b2", 2000, 1000), "document_range_too_large")

  // PageCoWriter
  assert_eq(cowriter_turn_timeout_ms(true, false, false, 120000, 600000), 600000)
  assert_eq(cowriter_turn_timeout_ms(true, false, true, 120000, 600000), 120000)
  assert_true(str_contains(cowriter_stall_message(true), "two minutes"))
  assert_true(str_contains(cowriter_stall_message(false), "went quiet"))
  assert_eq(cowriter_pause_wait_ms(1000.0, 1200.0, 400.0, 1500.0), 400.0)
  assert_eq(cowriter_pause_wait_ms(1000.0, 2400.0, 400.0, 1500.0), 100.0)
  assert_eq(cowriter_refresh_wait_ms(1000.0, 1200.0, 1500.0), 1300.0)
  assert_eq(cowriter_write_wait_ms(1000.0, 1010.0, 32.0), 22.0)
  assert_eq(cowriter_caret_conflict_name("[0,2]", "[\"Alice\",\"Bob\"]", 2, 2), "Bob")
  assert_eq(cowriter_caret_conflict_name("[0]", "[\"Alice\"]", 2, 2), "")
  assert_true(str_contains(cowriter_plan_show_state_json("writing", "thinking", 100.0, 200.0, true, false, true), "\"stalled\":false"))
  assert_true(str_contains(cowriter_plan_show_state_json("thinking", "thinking", 100.0, 200.0, true, false, false), "\"activitySince\":100"))
  assert_eq(cowriter_plan_own_action(true, true, true, false, false, -1.0, false, 1.0), "refuse")
  assert_eq(cowriter_plan_own_action(false, true, true, true, false, 1.0, false, 1.0), "ignore")
  assert_eq(cowriter_plan_own_action(false, true, true, true, true, 1.0, false, 2.0), "queue")
  assert_eq(cowriter_plan_own_action(false, true, true, false, false, -1.0, false, 2.0), "activate")
  assert_true(str_contains(cowriter_format_local_image_refusal("file:///a.png"), "file:///a.png"))
  assert_eq(cowriter_format_failed_answer("oops"), "Your last answer failed: oops.")
  assert_eq(cowriter_format_failed_answer(""), "Your last answer failed.")
  assert_true(str_contains(cowriter_plan_receive_json(false, true, false, false, false, false, false, false, "write", false, 0.0, 0.0), "\"own\""))
  assert_true(str_contains(cowriter_plan_receive_json(true, true, false, true, false, false, false, true, "delta", false, 0.0, 0.0), "\"reject\""))
  assert_true(str_contains(cowriter_plan_receive_json(false, true, true, true, false, false, false, true, "started", false, 0.0, 0.0), "\"reject\""))
  assert_true(str_contains(cowriter_plan_receive_json(false, true, false, true, false, false, false, true, "started", false, 0.0, 0.0), "\"awaitTurn\":true"))
  assert_true(str_contains(cowriter_plan_receive_json(false, true, false, true, false, false, false, true, "delta", true, 5.0, 0.0), "\"checkPaced\":true"))
  assert_true(str_contains(cowriter_plan_receive_json(false, true, false, true, false, false, false, true, "done", true, 9.0, 5.0), "\"limited\""))
  assert_true(str_contains(cowriter_plan_receive_json(false, true, false, true, false, false, false, true, "failed", false, 0.0, 0.0), "\"failed\":true"))
  assert_eq(cowriter_plan_undo_activity(true, false), "thinking")
  assert_eq(cowriter_plan_undo_activity(false, true), "waiting")
  assert_eq(cowriter_plan_undo_activity(false, false), "watching")
}

///|
test "r2_and_notion covers r2 headers/validation/tickets and notion migration" {
  let sha = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  assert_true(r2_validate_content_type("application/json; charset=utf-8"))
  assert_false(r2_validate_content_type("text/plain"))
  assert_true(r2_validate_content_length(false, "", 100))
  assert_true(r2_validate_content_length(true, "50", 100))
  assert_false(r2_validate_content_length(true, "200", 100))
  assert_false(r2_validate_content_length(true, "bad", 100))

  assert_true(str_contains(r2_validate_product_media_request_json("{\"channelId\":\"c1\",\"messageId\":\"m1\",\"attachmentId\":\"a1\"}", true, "c2"), "\"authorityChannelId\":\"c2\""))
  assert_true(str_contains(r2_validate_product_media_request_json("{\"channelId\":\"c1\",\"messageId\":\"m1\",\"attachmentId\":\"a1\"}", false, ""), "\"authorityChannelId\":\"c1\""))
  assert_true(str_contains(r2_validate_product_media_request_json("bad", false, ""), "400"))
  assert_true(str_contains(r2_validate_product_media_request_json("{\"channelId\":\" c1 \",\"messageId\":\"m1\",\"attachmentId\":\"a1\"}", false, ""), "channelId is invalid"))
  assert_true(str_contains(r2_validate_product_media_request_json("{\"channelId\":\"c1\",\"messageId\":\"m\\u0007\",\"attachmentId\":\"a1\"}", false, ""), "messageId is invalid"))

  let auth_ok = "{\"channelId\":\"c1\",\"messageId\":\"m1\",\"visibilityScopeId\":\"v1\",\"attachment\":{\"id\":\"a1\",\"mimeType\":\"image/png\",\"name\":\"a.png\",\"size\":10,\"version\":1,\"width\":100},\"object\":{\"checksum\":\"sha256:x\",\"contentHash\":\"" + sha + "\",\"encodedBytes\":10,\"objectKey\":\"objects/" + sha + "\"}}"
  assert_true(str_contains(r2_validate_authority_response_json(true, 200, auth_ok, "c1", "m1", "a1", true, "v1"), "\"ok\":true"))
  assert_true(str_contains(r2_validate_authority_response_json(false, 503, "{\"retryable\":true}", "c1", "m1", "a1", false, ""), "\"retryable\":true"))
  assert_true(str_contains(r2_validate_authority_response_json(false, 403, "{}", "c1", "m1", "a1", false, ""), "not_authorized"))
  assert_true(str_contains(r2_validate_authority_response_json(true, 200, "{}", "c1", "m1", "a1", false, ""), "invalid response"))
  assert_true(str_contains(r2_validate_authority_response_json(true, 200, auth_ok, "c2", "m1", "a1", false, ""), "invalid binding"))
  assert_true(str_contains(r2_validate_authority_response_json(true, 200, auth_ok, "c1", "m1", "a1", true, "v2"), "scope changed"))

  assert_true(str_contains(r2_attachment_content_disposition("a\"b\\(c)!*'().png"), "%21%2A%27%28%29"))
  assert_true(str_contains(r2_attachment_content_disposition(""), "attachment"))
  assert_eq(r2_bare_mime_type("IMAGE/PNG; charset=utf-8"), "image/png")
  assert_true(str_contains(r2_build_product_media_headers_json("a1", "p.png", "image/png", true, false, 1.0, 10.0, sha, false), "\"forceAttachment\":false"))
  assert_true(str_contains(r2_build_product_media_headers_json("a1", "p.pdf", "application/pdf", false, true, 1.0, 10.0, sha, false), "content-disposition"))
  assert_true(str_contains(r2_build_product_media_headers_json("a1", "x.html", "text/html", false, false, 1.0, 10.0, sha, false), "application/octet-stream"))

  let ticket_ok = "{\"sub\":\"u1\",\"exp\":2000,\"media\":{\"attachmentId\":\"a1\",\"name\":\"a.png\",\"mimeType\":\"image/png\",\"contentHash\":\"" + sha + "\",\"objectKey\":\"objects/" + sha + "\",\"encodedBytes\":10,\"version\":1}}"
  assert_true(str_contains(r2_validate_stream_ticket_claims_json(ticket_ok), "\"ok\":true"))
  assert_true(str_contains(r2_validate_stream_ticket_claims_json("{}"), "\"ok\":false"))
  assert_true(str_contains(r2_validate_stream_ticket_claims_json("{\"sub\":\"u1\",\"media\":{\"attachmentId\":\"a1\"}}"), "\"ok\":false"))

  assert_true(r2_matches_if_none_match("W/\"abc\", \"def\"", "\"abc\""))
  assert_true(r2_matches_if_none_match("*", "\"abc\""))
  assert_false(r2_matches_if_none_match("", "\"abc\""))
  assert_true(str_contains(r2_plan_stream_cache_and_conditional_json("GET", false, 1500.0, 1000.0, false, "\"e1\"", "\"e1\""), "\"is304\":true"))
  assert_true(str_contains(r2_plan_stream_cache_and_conditional_json("HEAD", true, 1000.0, 1000.0, false, "", "\"e1\""), "\"isHead\":true"))

  assert_true(r2_validate_stored_object_metadata(true, 10.0, true, sha, false, "", "e1", 10.0, sha))
  assert_true(r2_validate_stored_object_metadata(true, 10.0, false, "", true, sha, "e1", 10.0, sha))
  assert_false(r2_validate_stored_object_metadata(true, 10.0, true, sha, true, "other", "e1", 10.0, sha))
  assert_false(r2_validate_stored_object_metadata(false, 10.0, true, sha, false, "", "e1", 10.0, sha))
  assert_true(r2_is_valid_signing_secret("12345678901234567890123456789012"))
  assert_false(r2_is_valid_signing_secret("short"))

  // Notion migration
  assert_eq(notion_normalize_id("0123456789ABCDEF0123456789ABCDEF"), "01234567-89ab-cdef-0123-456789abcdef")
  assert_eq(notion_normalize_id("bad"), "")
  assert_eq(notion_normalize_id("0123456789abcdef"), "")
  assert_true(str_contains(notion_validate_prepare_input_json("new_space", "My Space", "k1", ""), "\"spaceName\":\"My Space\""))
  assert_true(str_contains(notion_validate_prepare_input_json("new_space", "  ", "", ""), "400"))
  assert_true(str_contains(notion_validate_prepare_input_json("existing_space", "", "", "sp1"), "\"spaceId\":\"sp1\""))
  assert_true(str_contains(notion_validate_prepare_input_json("existing_space", "", "", ""), "400"))
  assert_true(str_contains(notion_validate_prepare_input_json("other", "", "", ""), "400"))

  assert_true(str_contains(notion_check_planned_budget_json(5, 2, 10, true, 6.0), "\"ok\":true"))
  assert_true(str_contains(notion_check_planned_budget_json(8, 1, 10, true, 6.0), "exceed the Space limit"))
  assert_true(str_contains(notion_check_planned_budget_json(8, 1, 10, false, 0.0), "\"ok\":true"))

  let search = "{\"results\":[{\"object\":\"page\",\"id\":\"0123456789abcdef0123456789abcdef\",\"parent\":{\"type\":\"workspace\"},\"url\":\"https://notion.so/1\",\"last_edited_time\":\"2026\"},{\"object\":\"database\",\"id\":\"abcdef0123456789abcdef0123456789\",\"parent\":{\"type\":\"page_id\",\"page_id\":\"0123456789abcdef0123456789abcdef\"}},{\"object\":\"page\",\"id\":\"0123456789abcdef0123456789abcdef\",\"parent\":{\"type\":\"database_id\",\"database_id\":\"abcdef0123456789abcdef0123456789\"}},{\"object\":\"page\",\"id\":\"0123456789abcdef0123456789abcdef\",\"parent\":{\"type\":\"block_id\",\"block_id\":\"abcdef0123456789abcdef0123456789\"}},{\"object\":\"page\",\"archived\":true}],\"has_more\":true,\"next_cursor\":\"c2\"}"
  let ws = notion_parse_discovered_workspace_json(false, "{\"bot\":{\"workspace_name\":\"Acme\"}}", "", search, "[\"P1\",\"DB1\",\"P2\",\"P3\"]")
  assert_true(str_contains(ws, "\"workspaceName\":\"Acme\""))
  assert_true(str_contains(ws, "\"nextCursor\":\"c2\""))
  assert_true(str_contains(notion_parse_discovered_workspace_json(false, "{\"name\":\"Fallback\"}", "", "{\"results\":[]}", "[]"), "\"Fallback\""))

  assert_eq(notion_format_media_replacement("image", "file", "pic", "https://u", true, "a.png", false), "![pic](https://u)")
  assert_eq(notion_format_media_replacement("file", "file", "doc", "https://u", false, "a.pdf", false), "[doc](https://u)")
  assert_eq(notion_format_media_replacement("image", "external", "pic", "https://u", false, "a.png", false), "![pic](https://u)")
  assert_true(str_contains(notion_format_media_replacement("image", "file", "pic", "", false, "a.png", true), "could not be migrated"))
  assert_eq(notion_extract_reload_page_ids_json("[{\"action\":\"updated\",\"pageId\":\"p1\"},{\"action\":\"created\",\"pageId\":\"p2\"}]"), "[\"p1\"]")
  assert_eq(notion_classify_sync_error(true, 429, "rate"), "Notion HTTP 429: rate")
  assert_eq(notion_classify_sync_error(false, 0, "boom"), "boom")
  assert_eq(notion_classify_sync_error(false, 0, ""), "Sync failed")
  assert_true(notion_block_needs_children("paragraph", true, "id1"))
  assert_false(notion_block_needs_children("child_page", true, "id1"))
  assert_true(str_contains(notion_resolve_token_plan_json("s1", "", ""), "\"session\""))
  assert_true(str_contains(notion_resolve_token_plan_json("", "sp1", ""), "\"space\""))
  assert_true(str_contains(notion_resolve_token_plan_json("", "", "tok"), "\"direct\""))
  assert_true(str_contains(notion_resolve_token_plan_json("", "", ""), "400"))
  assert_true(str_contains(notion_validate_sync_input_json("sp1", 2, 5), "\"targetSpaceId\":\"sp1\""))
  assert_true(str_contains(notion_validate_sync_input_json("", 2, 5), "targetSpaceId is required"))
  assert_true(str_contains(notion_validate_sync_input_json("sp1", 0, 5), "1-5"))
  assert_true(str_contains(r2_build_stream_ticket_media_json("c1", "m1", "{\"id\":\"a1\",\"mimeType\":\"image/png\",\"name\":\"a.png\",\"version\":1}", "{\"objectKey\":\"objects/x\",\"contentHash\":\"x\",\"encodedBytes\":5}"), "\"attachmentId\":\"a1\""))
}
