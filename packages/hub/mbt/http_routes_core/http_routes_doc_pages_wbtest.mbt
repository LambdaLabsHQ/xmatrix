///|
/// Whitebox tests for `routes_channel_document.mbt` and `routes_pages.mbt`.

///|
test "channel-document query, session, ws, legacy-link, cursor, comments, history" {
  assert_eq(parse_document_get_query("{\"beforeMessageId\":\"m1\"}").status, 400)
  assert_eq(parse_document_get_query("{\"anchorBlockId\":\"a1\"}").status, 400)
  assert_eq(parse_document_get_query("{\"anchorBlockId\":\"a1\",\"focusBlockId\":\"f1\",\"beforePosition\":\"p1\"}").status, 400)
  let dq1 = parse_document_get_query("{\"anchorBlockId\":\"a1\",\"focusBlockId\":\"f1\",\"limit\":\"50\"}")
  assert_eq(dq1.ok, true)
  assert_true(dq1.payload_json.contains("documentEndpoints"))
  let dq2 = parse_document_get_query("{\"beforePosition\":\"p1\",\"beforeMessageId\":\"m1\"}")
  assert_eq(dq2.ok, true)
  let dq3 = parse_document_get_query("{\"beforeCursor\":\"12\"}")
  assert_eq(dq3.ok, true)
  assert_true(dq3.payload_json.contains("\"beforeCursor\":12"))

  assert_true(plan_ordered_window_query(false, 0, 200, false, true).contains("\"order\":\"sequence\""))
  assert_true(plan_ordered_window_query(true, 0, 200, true, false).contains("\"limit\":1"))
  assert_true(plan_ordered_window_query(true, 999, 200, false, false).contains("\"limit\":200"))
  assert_true(plan_ordered_window_query(true, 40, 200, false, false).contains("\"limit\":40"))

  assert_eq(validate_document_session_request(true, "{}", "frag").status, 403)
  assert_eq(validate_document_session_request(false, "{\"document\":\"old\"}", "frag").status, 409)
  assert_eq(validate_document_session_request(false, "{\"document\":\"frag\"}", "frag").ok, true)
  assert_eq(validate_document_session_request(false, "bad", "frag").ok, true)

  let tk = build_document_session_ticket_json(
    "{\"chunks\":[{\"chunkId\":\"c1\",\"body\":\"b1\",\"editable\":true,\"entityVersion\":2},123],\"contentRevision\":5,\"hasOlder\":true,\"windowToken\":\"wt\",\"blocks\":[],\"userId\":\"u1\",\"label\":\"L\",\"canWrite\":true,\"actorSnapshot\":{\"id\":1},\"ticket\":\"tk\",\"channelId\":\"ch1\",\"windowScopeHash\":\"h1\",\"canAppend\":true,\"subprotocolPrefix\":\"p.\",\"socketPath\":\"/ws\",\"fragment\":\"f\",\"heartbeat\":\"hb\"}",
  )
  assert_true(tk.contains("\"protocol\":\"p.tk\""))
  assert_true(tk.contains("\"actorSnapshot\""))

  assert_eq(validate_document_session_ws_upgrade("http", "", "s1", "p.").status, 426)
  assert_eq(validate_document_session_ws_upgrade("websocket", "p.tk", "", "p.").status, 400)
  assert_true(validate_document_session_ws_upgrade("websocket", "p.tk", "s1", "p.").payload_json.contains("s1"))

  assert_eq(validate_legacy_link_query(" b1 ", "").ok, true)
  assert_eq(validate_legacy_link_query("", "5").ok, true)
  assert_eq(validate_legacy_link_query("", "0").status, 400)
  assert_eq(validate_legacy_link_query("", "abc").status, 400)

  let cur1 = build_document_cursor_plan_json(
    "{\"singleChunk\":true,\"startChunkId\":\"c1\",\"endChunkId\":\"c1\",\"startCharOffset\":1,\"endCharOffset\":4,\"docStart\":1,\"docEnd\":4}",
    "",
    "obj",
  )
  assert_true(cur1.contains("explicit_read"))
  assert_true(cur1.contains("\"object\":\"obj\""))
  let cur2 = build_document_cursor_plan_json(
    "{\"singleChunk\":false,\"startChunkId\":\"c1\",\"endChunkId\":\"c2\",\"startCharOffset\":1,\"endCharOffset\":2,\"charEnd\":9,\"docStart\":1,\"docEnd\":10}",
    "editing",
    "",
  )
  assert_true(cur2.contains("explicit_write"))

  let merged = merge_and_sort_document_comments_json(
    "[{\"id\":\"b\",\"docStart\":5,\"createdAt\":\"2026-01-02\"},{\"id\":\"a\",\"docStart\":1,\"createdAt\":\"2026-01-02\"},123,{}]",
    "[{\"id\":\"b\",\"docStart\":1,\"createdAt\":\"2026-01-01\"},{\"id\":\"c\",\"docStart\":1,\"createdAt\":\"2026-01-02\"}]",
  )
  assert_true(merged.contains("\"id\":\"b\""))

  let mut long_q = ""
  for i = 0; i < 4001; i = i + 1 { long_q = long_q + "a" }
  assert_eq(build_document_comment_payload("{}", 10, true, long_q, "b", "L", "user", "t").status, 413)
  let cp1 = build_document_comment_payload(
    "{\"singleChunk\":true,\"startCharOffset\":0,\"endCharOffset\":3,\"text\":\"abc\"}",
    10,
    false,
    "",
    "body",
    "L",
    "user",
    "t",
  )
  assert_eq(cp1.ok, true)
  let cp2 = build_document_comment_payload(
    "{\"singleChunk\":false,\"startCharOffset\":0,\"endChunkId\":\"c2\",\"endCharOffset\":2,\"text\":\"abc\"}",
    10,
    true,
    "ov",
    "body",
    "L",
    "user",
    "t",
  )
  assert_true(cp2.payload_json.contains("\"endChunkId\":\"c2\""))

  assert_eq(plan_document_comment_update_guards("delete", "agent", false, "pre").status, 403)
  assert_eq(plan_document_comment_update_guards("delete", "user", false, "pre").ok, true)
  assert_eq(plan_document_comment_update_guards("crystallize", "user", false, "post").status, 404)
  assert_eq(plan_document_comment_update_guards("reply", "user", true, "post").status, 404)
  assert_eq(plan_document_comment_update_guards("reply", "user", false, "post").ok, true)

  let mut msgs = "["
  for i = 0; i < 25; i = i + 1 {
    if i > 0 { msgs = msgs + "," }
    msgs = msgs + "{\"messageId\":\"m" + i.to_string() + "\",\"entityVersion\":2}"
  }
  msgs = msgs + ",{\"messageId\":\"rec\",\"recalledAt\":\"t\",\"entityVersion\":2},{\"messageId\":\"del\",\"deletedAt\":\"t\",\"editedAt\":\"t\"},{\"messageId\":\"ed\",\"editedAt\":\"t\"},123]"
  let edited = select_edited_history_block_ids(msgs)
  assert_eq(edited.length(), 20)
  assert_eq(select_edited_history_block_ids("[{\"messageId\":\"m1\",\"entityVersion\":2}]").length(), 1)

  assert_eq(parse_positive_revision_param("3").ok, true)
  assert_eq(parse_positive_revision_param("0").status, 400)
  assert_eq(parse_positive_revision_param("x").status, 400)
}

///|
test "pages error, containment, media, files, output, overview, dream, live" {
  let pe1 = parse_page_error_payload("{\"code\":\" c1 \",\"error\":\" e1 \"}", 403)
  assert_eq(pe1.code, "c1")
  assert_eq(pe1.status, 403)
  let pe2 = parse_page_error_payload("{}", 0)
  assert_eq(pe2.code, "channel_dispatch_failed")
  assert_eq(pe2.status, 400)

  assert_eq(check_crystallize_audience_containment(true, false, "restricted", "open").ok, true)
  assert_eq(check_crystallize_audience_containment(false, false, "restricted", "").ok, true)
  assert_eq(check_crystallize_audience_containment(true, true, "restricted", "open").status, 403)
  assert_eq(check_crystallize_audience_containment(true, true, "restricted", "closed").ok, true)

  assert_eq(check_page_media_holding(false, false, true, true), false)
  assert_eq(check_page_media_holding(true, false, false, true), true)
  assert_eq(check_page_media_holding(false, true, true, false), true)

  assert_eq(etag_matches_if_none_match(true, "*", "abc"), false)
  assert_eq(etag_matches_if_none_match(false, "", "abc"), false)
  assert_eq(etag_matches_if_none_match(false, "\"other\", W/\"abc\"", "abc"), true)
  assert_eq(etag_matches_if_none_match(false, "*", "abc"), true)
  assert_eq(etag_matches_if_none_match(false, "\"other\"", "abc"), false)

  let fh1 = build_page_file_headers_json("abc.pdf", "application/pdf", "h1", true, "my\"file\n\u{4E2D}", "private")
  assert_true(fh1.contains("my_file__.pdf"))
  let fh2 = build_page_file_headers_json("noext", "text/plain", "h2", false, "", "private")
  assert_true(fh2.contains("filename=\\\"noext\\\""))
  let fh3 = build_page_file_headers_json("abc.txt", "text/plain", "h3", true, "   ", "private")
  assert_true(fh3.contains("abc.txt"))

  assert_eq(validate_page_output_request(false, "", "", "c1", "{}").status, 403)
  let mut huge = ""
  for i = 0; i < 32800; i = i + 1 { huge = huge + "a" }
  assert_eq(validate_page_output_request(true, "i1", "c1", "c1", huge).status, 413)
  assert_eq(validate_page_output_request(true, "i1", "c1", "c1", "{bad").status, 400)
  assert_eq(validate_page_output_request(true, "i1", "c1", "c1", "{\"type\":\"text\"}").ok, true)

  assert_true(validate_overview_briefing_body("{\"offsetMinutes\":-480,\"from\":\"a\",\"to\":\"b\"}").contains("-480"))
  assert_true(validate_overview_briefing_body("{\"offsetMinutes\":9999}").contains("\"offsetMinutes\":0"))
  assert_true(validate_overview_briefing_body("{}").contains("\"offsetMinutes\":0"))

  assert_eq(validate_dream_rules_body("{\"pageId\":null}").ok, true)
  assert_eq(validate_dream_rules_body("{\"pageId\":\"p1\"}").ok, true)
  assert_eq(validate_dream_rules_body("{\"pageId\":123}").status, 400)

  assert_eq(validate_dream_proposal_state_body("{\"status\":\"bad\"}").status, 400)
  assert_eq(validate_dream_proposal_state_body("{\"status\":\"delegated\",\"conversationId\":\"c1\",\"note\":\"n\"}").ok, true)
  assert_eq(validate_dream_proposal_state_body("{\"status\":\"dismissed\"}").ok, true)

  assert_eq(validate_live_overview_put_body("{\"enabled\":\"x\"}").status, 400)
  assert_eq(validate_live_overview_put_body("{\"channelId\":1}").status, 400)
  assert_eq(validate_live_overview_put_body("{\"enabled\":true,\"channelId\":null,\"rulesPageId\":\"p1\"}").ok, true)
  assert_eq(validate_live_overview_init_body("{\"channelId\":1}").status, 400)
  assert_eq(validate_live_overview_init_body("{\"launchAgent\":1}").status, 400)
  assert_eq(validate_live_overview_init_body("{\"channelId\":\"c1\",\"launchAgent\":true}").ok, true)
  assert_eq(validate_live_overview_init_body("{\"channelId\":null}").ok, true)
}

///|
test "pages query, live ticket, patch, subtree, changes, awareness, comments, unlink" {
  let g1 = plan_page_get_query("{\"revision\":\"5\",\"outline\":\"1\",\"conversationId\":\"c1\"}", "r1")
  assert_true(g1.contains("\"cursorScope\":\"outline\""))
  let g2 = plan_page_get_query("{\"section\":\"sec1\",\"blockId\":\"\"}", "r1")
  assert_true(g2.contains("\"cursorScope\":\"section\""))
  let g3 = plan_page_get_query("{\"blockId\":\"b1\"}", "")
  assert_true(g3.contains("\"effectiveBlockId\":\"b1\""))
  let g4 = plan_page_get_query("{\"revision\":\"bad\"}", "")
  assert_true(g4.contains("\"cursorScope\":\"full\""))

  assert_eq(plan_page_live_ticket_request("{\"document\":\"old\"}", false, true, false, "doc").status, 409)
  assert_eq(plan_page_live_ticket_request("{\"document\":\"doc\",\"initialInput\":\"hi\"}", true, true, false, "doc").status, 400)
  assert_eq(plan_page_live_ticket_request("{\"document\":\"doc\",\"coWrite\":true,\"acknowledged\":true,\"initialInput\":123}", true, true, false, "doc").status, 400)
  assert_eq(plan_page_live_ticket_request("{\"document\":\"doc\"}", true, true, false, "doc").status, 403)
  assert_eq(plan_page_live_ticket_request("{\"document\":\"doc\",\"coWrite\":true}", false, true, false, "doc").status, 403)
  assert_eq(plan_page_live_ticket_request("{\"document\":\"doc\",\"coWrite\":true}", true, true, true, "doc").status, 409)
  let lt1 = plan_page_live_ticket_request("{\"document\":\"doc\",\"coWrite\":true,\"acknowledged\":true,\"reportsStart\":true,\"initialInput\":\"hi\"}", true, true, false, "doc")
  assert_eq(lt1.ok, true)
  assert_true(lt1.payload_json.contains("reportsStart"))
  let lt2 = plan_page_live_ticket_request("{\"document\":\"doc\",\"coWrite\":true,\"stream\":true}", true, true, false, "doc")
  assert_true(lt2.payload_json.contains("\"streams\":true"))

  assert_eq(validate_page_ws_upgrade("http", "", "p.").status, 426)
  assert_eq(validate_page_ws_upgrade("websocket", "p.abc", "p.").ok, true)

  let pp = plan_page_patch_body("{\"title\":\"T\",\"parentPageId\":\"p0\",\"beforePageId\":\"b0\",\"agentSuggestOnly\":true,\"access\":[]}")
  assert_true(pp.contains("\"needsSubtree\":true"))
  let pp2 = plan_page_patch_body("{\"agentSuggestOnly\":\"bad\",\"access\":\"bad\"}")
  assert_true(pp2.contains("\"structural\":true"))

  let sub = collect_page_subtree_ids("p1", "[{\"pageId\":\"p2\",\"parentPageId\":\"p1\"},{\"pageId\":\"p3\",\"parentPageId\":\"p2\"},{\"pageId\":\"p4\",\"parentPageId\":\"p1\"},123]")
  assert_eq(sub.length(), 4)

  assert_eq(validate_page_changes_query("0").status, 400)
  assert_eq(validate_page_changes_query("999999999999999999").status, 400)
  assert_eq(validate_page_changes_query("5").ok, true)
  let sorted = filter_sort_page_changes_revisions(
    "[{\"revision\":5,\"kind\":\"edit\"},{\"revision\":8,\"kind\":\"edit\"},{\"revision\":6,\"kind\":\"suggestion\"},{\"revision\":7,\"kind\":\"edit\"},123]",
    5,
  )
  assert_true(sorted.contains("\"revision\":7"))

  assert_eq(validate_revision_moment_query("0", "c1").status, 400)
  assert_eq(validate_revision_moment_query("999999999999999999", "c1").status, 400)
  assert_eq(validate_revision_moment_query("2", "c1").ok, true)

  assert_eq(validate_pre_review_request(false, "{}").status, 403)
  assert_eq(validate_pre_review_request(true, "{\"verdict\":\"bad\"}").status, 400)
  assert_eq(validate_pre_review_request(true, "{\"verdict\":\"pass\",\"summary\":\"\"}").status, 400)
  assert_eq(validate_pre_review_request(true, "{\"verdict\":\"changes\",\"summary\":\"fix\"}").ok, true)

  let aw1 = build_page_awareness_json("p1", 3, "sections", "[\"b1\",1]", "{\"b1\":{\"rev\":3}}", "[]", "[]", "{}")
  assert_true(aw1.contains("\"blockId\":\"b1\""))
  let aw2 = build_page_awareness_json(
    "p1",
    3,
    "",
    "[\"b1\"]",
    "{\"b1\":{\"rev\":3}}",
    "[{\"name\":\"A\",\"kind\":\"user\",\"activity\":\"editing\",\"blockId\":\"b1\",\"conversationId\":\"c1\"},123]",
    "[{\"linkId\":\"l1\",\"conversationId\":\"c1\",\"blockId\":\"b2\",\"anchor\":{\"quote\":\"q\"}},{\"linkId\":\"l2\",\"resolvedAt\":\"t\",\"anchor\":{\"quote\":\"q\"}},123]",
    "{\"b3\":[{\"a\":1}]}",
  )
  assert_true(aw2.contains("\"linkId\":\"l1\""))
  assert_true(aw2.contains("\"blockId\":\"b3\""))

  let anc1 = analyze_page_comment_create_anchor("{\"blockId\":\" b1 \",\"anchor\":{\"quote\":\"q\",\"from\":{},\"to\":{},\"range\":{\"start\":0,\"end\":5}}}")
  assert_true(anc1.contains("\"needsPageRead\":false"))
  let anc2 = analyze_page_comment_create_anchor("{\"quote\":\"q\",\"anchor\":{\"range\":{\"start\":5,\"end\":2}}}")
  assert_true(anc2.contains("\"needsPageRead\":true"))
  let m1 = merge_page_comment_anchor_json("{\"quote\":\"eq\",\"from\":{\"a\":1},\"to\":{\"b\":2},\"range\":{\"start\":0,\"end\":2}}", "{\"quote\":\"lq\",\"range\":{\"start\":1,\"end\":3}}", true, true)
  assert_true(m1.contains("\"quote\":\"eq\""))
  let m2 = merge_page_comment_anchor_json("{}", "{\"quote\":\"lq\",\"range\":{\"start\":1,\"end\":3}}", false, false)
  assert_true(m2.contains("\"quote\":\"lq\""))

  assert_eq(validate_page_comment_patch("{\"status\":\"bad\"}").status, 400)
  assert_eq(validate_page_comment_patch("{\"status\":\"open\"}").ok, true)
  assert_eq(validate_page_comment_patch("{\"status\":\"resolving\"}").ok, true)
  assert_eq(validate_page_comment_patch("{\"status\":\"resolved\",\"promotedConversationId\":\"c1\"}").ok, true)

  assert_eq(validate_page_edits_query("{}").status, 400)
  assert_eq(validate_page_edits_query("{\"messageIds\":[1]}").status, 400)
  assert_eq(validate_page_edits_query("{\"messageIds\":[\"m1\"]}").ok, true)

  assert_eq(parse_memory_cursor_trail_limit("10"), 10)
  assert_eq(parse_memory_cursor_trail_limit("abc"), -1)
  assert_eq(parse_memory_cursor_trail_limit("99999999999"), -1)
  assert_eq(parse_memory_cursor_trail_limit("999999999999999999"), -1)

  assert_eq(validate_unlink_page_query("", "c1").status, 400)
  assert_eq(validate_unlink_page_query("p1", "c1").ok, true)
}
