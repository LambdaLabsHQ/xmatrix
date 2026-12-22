///|
/// Comprehensive white-box unit tests for `shared.mbt`, `page_session_do.mbt`, and `channel_block_do_host.mbt`.

///|
test "shared helpers: whitespace, slice, utf8, normalize, safe int, json" {
  assert_true(is_js_ws(0x20))
  assert_true(is_js_ws(0x09))
  assert_true(is_js_ws(0x0A))
  assert_true(is_js_ws(0x0D))
  assert_true(is_js_ws(0x0B))
  assert_true(is_js_ws(0x0C))
  assert_true(is_js_ws(0xA0))
  assert_true(is_js_ws(0xFEFF))
  assert_true(is_js_ws(0x2028))
  assert_true(is_js_ws(0x2029))
  assert_true(is_js_ws(0x2005))
  assert_true(is_js_ws(0x3000))
  assert_false(is_js_ws(0x41))
  assert_eq(slice_str("abc", -5, 10), "abc")
  assert_eq(slice_str("abc", 10, 2), "")
  assert_eq(slice_str("abc", 2, 1), "")
  assert_eq(slice_str("abc", 1, 2), "b")
  assert_eq(trim_js(" \t\n hi \r\u3000"), "hi")
  assert_true(str_starts_with("hello", "he"))
  assert_false(str_starts_with("hi", "hello"))
  assert_false(str_starts_with("hello", "ha"))
  assert_eq(utf8_byte_length("a"), 1)
  assert_eq(utf8_byte_length("é"), 2)
  assert_eq(utf8_byte_length("中"), 3)
  assert_eq(utf8_byte_length("😀"), 4)
  // Lone high surrogate falls through to 3 bytes
  let lone_high = String::from_array([Int::unsafe_to_char(0xD800), 'a'])
  assert_eq(utf8_byte_length(lone_high), 4)
  assert_eq(normalize_lf_trim("  a\r\nb\rc  "), "a\nb\nc")
  assert_false(is_safe_integer_double(0.0 / 0.0))
  assert_false(is_safe_integer_double(9007199254740992.0))
  assert_false(is_safe_integer_double(-9007199254740992.0))
  assert_false(is_safe_integer_double(1.5))
  assert_true(is_safe_integer_double(42.0))
  assert_eq(bounded_id_str("  ", 10), None)
  assert_eq(bounded_id_str("abcdef", 3), None)
  assert_eq(bounded_id_str(" ok ", 10), Some("ok"))
  assert_eq(bounded_principal_id_str("  "), None)
  assert_eq(bounded_principal_id_str("user:1"), Some("user:1"))
  assert_true(parse_json_opt("{bad") is None)
  assert_true(parse_json_obj("[]") is None)
  assert_true(parse_json_arr("{}") is None)
  let obj = parse_json_obj("{\"s\":\" hi \",\"e\":\"  \",\"t\":true,\"f\":false,\"n\":3.5,\"i\":4,\"o\":{\"k\":1},\"a\":[1]}").unwrap()
  assert_eq(json_str_opt(obj, "s"), Some(" hi "))
  assert_eq(json_str_opt(obj, "n"), None)
  assert_eq(json_nonempty_str(obj, "s"), Some("hi"))
  assert_eq(json_nonempty_str(obj, "e"), None)
  assert_eq(json_nonempty_str(obj, "n"), None)
  assert_eq(json_bool_opt(obj, "t"), Some(true))
  assert_eq(json_bool_opt(obj, "f"), Some(false))
  assert_eq(json_bool_opt(obj, "s"), None)
  assert_true(json_bool_or(obj, "t", false))
  assert_true(json_bool_or(obj, "missing", true))
  assert_eq(json_num_opt(obj, "i"), Some(4.0))
  assert_eq(json_num_opt(obj, "s"), None)
  assert_eq(json_safe_int_opt(obj, "i"), Some(4.0))
  assert_eq(json_safe_int_opt(obj, "n"), None)
  assert_eq(json_safe_int_opt(obj, "s"), None)
  assert_true(json_obj_opt(obj, "o") is Some(_))
  assert_true(json_obj_opt(obj, "a") is None)
  assert_true(json_arr_opt(obj, "a") is Some(_))
  assert_true(json_arr_opt(obj, "o") is None)
  assert_true(is_exact_keys(parse_json_obj("{\"a\":1,\"b\":2}").unwrap(), ["a", "b"]))
  assert_false(is_exact_keys(parse_json_obj("{\"a\":1}").unwrap(), ["a", "b"]))
  assert_false(is_exact_keys(parse_json_obj("{\"a\":1,\"c\":2}").unwrap(), ["a", "b"]))
  assert_true(str_array_contains(["x", "y"], "y"))
  assert_false(str_array_contains(["x", "y"], "z"))
  assert_eq(pow2_int(0), 1)
  assert_eq(pow2_int(4), 16)
  assert_eq(int_min(2, 5), 2)
  assert_eq(int_min(5, 2), 2)
  assert_eq(int_max(2, 5), 5)
  assert_eq(int_max(5, 2), 5)
  assert_eq(double_max(1.0, 2.0), 2.0)
  assert_eq(double_max(3.0, 2.0), 3.0)
  assert_eq(double_min(1.0, 2.0), 1.0)
  assert_eq(double_min(3.0, 2.0), 2.0)
}

///|
test "page_session_do: routing, principals, block-view, chunks, shards, tickets" {
  assert_eq(page_session_route_request("POST", "/internal/channel-block/ticket"), "channel_block")
  assert_eq(page_session_route_request("GET", "/ws-channel-block"), "channel_block")
  assert_eq(page_session_route_request("POST", "/internal/channel-doc/ticket"), "channel_doc")
  assert_eq(page_session_route_request("GET", "/ws-channel-doc"), "channel_doc")
  assert_eq(page_session_route_request("GET", "/ws"), "ws")
  assert_eq(page_session_route_request("GET", "/internal/presence"), "presence")
  assert_eq(page_session_route_request("GET", "/internal/edit"), "not_found")
  for pair in [
    ("/internal/block-view-frame", "block_view_frame"),
    ("/internal/block-shard-sync", "block_shard_sync"),
    ("/internal/output", "output"),
    ("/internal/ticket", "ticket"),
    ("/internal/edit", "edit"),
    ("/internal/seed", "seed"),
    ("/internal/summary-ended", "summary_ended"),
    ("/internal/view", "view"),
    ("/internal/reload", "reload"),
    ("/internal/co-write-undo", "co_write_undo"),
    ("/internal/revalidate", "revalidate"),
    ("/internal/remove", "remove"),
    ("/internal/purge", "purge"),
    ("/internal/nope", "not_found"),
  ] {
    assert_eq(page_session_route_request("POST", pair.0), pair.1)
  }
  assert_eq(page_principal_from_session_json("invalid"), "{}")
  let ag_proof = parse_json_obj(page_principal_from_session_json(
    "{\"kind\":\"agent\",\"id\":\"a1\",\"label\":\"Claude\",\"harness\":\"claude\",\"runProof\":{\"runId\":\"r1\"}}",
  )).unwrap()
  assert_eq(json_str_opt(ag_proof, "harness"), Some("claude"))
  let ag_owner = parse_json_obj(page_principal_from_session_json(
    "{\"kind\":\"agent\",\"id\":\"a1\",\"label\":\"Claude\",\"harness\":\"claude\",\"ownerUserId\":\"u1\"}",
  )).unwrap()
  assert_eq(json_str_opt(ag_owner, "ownerUserId"), Some("u1"))
  let ag_owner_no_harness = parse_json_obj(page_principal_from_session_json(
    "{\"kind\":\"agent\",\"id\":\"a1\",\"label\":\"Claude\",\"ownerUserId\":\"u1\"}",
  )).unwrap()
  assert_true(json_str_opt(ag_owner_no_harness, "harness") is None)
  let ag_proof_no_harness = parse_json_obj(page_principal_from_session_json(
    "{\"kind\":\"agent\",\"id\":\"a1\",\"label\":\"Claude\",\"runProof\":{\"runId\":\"r1\"}}",
  )).unwrap()
  assert_true(json_str_opt(ag_proof_no_harness, "harness") is None)
  let usr = parse_json_obj(page_principal_from_session_json(
    "{\"kind\":\"user\",\"id\":\"u1\",\"label\":\"Dan\",\"application\":\"web\",\"system\":true,\"authorId\":\"au1\"}",
  )).unwrap()
  assert_eq(json_str_opt(usr, "application"), Some("web"))
  assert_eq(json_bool_opt(usr, "system"), Some(true))
  assert_eq(json_str_opt(usr, "authorId"), Some("au1"))
  let usr_empty = parse_json_obj(page_principal_from_session_json(
    "{\"kind\":\"user\",\"id\":\"u1\",\"label\":\"Dan\",\"application\":\"\",\"authorId\":\"\"}",
  )).unwrap()
  assert_true(usr_empty.get("application") is None)
  // Block view delivery
  let bv_bad = parse_json_obj(page_session_plan_block_view_delivery_json(false, "block_updated", "[]", "[]")).unwrap()
  assert_false(json_bool_or(bv_bad, "ok", true))
  let bv_bad2 = parse_json_obj(page_session_plan_block_view_delivery_json(true, "other", "[]", "[]")).unwrap()
  assert_false(json_bool_or(bv_bad2, "ok", true))
  let bv_ok = parse_json_obj(page_session_plan_block_view_delivery_json(
    true, "block_placement_changed",
    "[\"u1\",\"  \",123]",
    "[{\"coWriter\":true,\"principal\":{\"kind\":\"user\",\"id\":\"u1\"}},{\"principal\":{\"kind\":\"agent\",\"id\":\"u1\"}},{\"principal\":{\"kind\":\"user\",\"id\":\"u2\"}},{\"principal\":{\"kind\":\"user\",\"id\":\"u1\"}},{\"principal\":null},null]",
  )).unwrap()
  assert_true(json_bool_or(bv_ok, "ok", false))
  assert_eq(json_arr_opt(bv_ok, "targetIndices").unwrap().length(), 1)
  // Chunk cleanup & dirty shard
  let cc1 = parse_json_obj(page_session_plan_chunk_cleanup_json(3, true, "g1", 2, true, "g2", 3, true, "b1", 2, true, "b2", 3, true, "m1", 2, true, "m2")).unwrap()
  assert_eq(json_num_opt(cc1, "docDeleteFrom"), Some(0.0))
  let cc2 = parse_json_obj(page_session_plan_chunk_cleanup_json(3, true, "g1", 2, true, "g1", 3, true, "b1", 2, true, "b1", 3, true, "m1", 2, true, "m1")).unwrap()
  assert_eq(json_num_opt(cc2, "docDeleteFrom"), Some(2.0))
  let ds1 = parse_json_obj(page_session_plan_dirty_shard_json("b1", 50000, 20000, 65536, true, "old", 2, "new")).unwrap()
  assert_true(json_bool_or(ds1, "chunk", false))
  assert_true(json_bool_or(ds1, "deleteStale", false))
  let ds2 = parse_json_obj(page_session_plan_dirty_shard_json("b1", 10, 10, 65536, true, "old", 2, "new")).unwrap()
  assert_false(json_bool_or(ds2, "chunk", true))
  assert_true(json_bool_or(ds2, "deleteStale", false))
  let ds3 = parse_json_obj(page_session_plan_dirty_shard_json("b1", 10, 10, 65536, false, "", 0, "new")).unwrap()
  assert_false(json_bool_or(ds3, "deleteStale", true))
  // Ticket & attachment builders
  assert_eq(page_session_build_ticket_payload_json("bad"), "{}")
  let tk1 = parse_json_obj(page_session_build_ticket_payload_json(
    "{\"spaceId\":\"s1\",\"pageId\":\"p1\",\"principal\":{\"id\":\"u1\"},\"canEdit\":true,\"coWriter\":true,\"streams\":true,\"acknowledged\":true,\"initialInput\":\"hi\"}",
  )).unwrap()
  assert_true(json_bool_or(tk1, "streams", false))
  assert_eq(json_str_opt(tk1, "initialInput"), Some("hi"))
  let tk2 = parse_json_obj(page_session_build_ticket_payload_json(
    "{\"coWriter\":true,\"acknowledged\":true,\"reportsStart\":true}",
  )).unwrap()
  assert_true(json_bool_or(tk2, "acknowledged", false))
  assert_true(json_bool_or(tk2, "reportsStart", false))
  assert_eq(page_session_build_attachment_json("c1", "bad"), "{}")
  let att1 = parse_json_obj(page_session_build_attachment_json(
    "c1", "{\"spaceId\":\"s1\",\"pageId\":\"p1\",\"principal\":{\"id\":\"u1\"},\"canEdit\":true,\"coWriter\":true,\"streams\":true,\"acknowledged\":true,\"reportsStart\":true}",
  )).unwrap()
  assert_eq(json_str_opt(att1, "connectionId"), Some("c1"))
  let att2 = parse_json_obj(page_session_build_attachment_json("c2", "{}")).unwrap()
  assert_false(json_bool_or(att2, "canEdit", true))
}

///|
test "page_session_do: shard sync, commit classify, settle, summary, wake, revalidate, rehydrate, edit note" {
  assert_false(json_bool_or(parse_json_obj(page_session_validate_block_shard_sync_json("bad")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(page_session_validate_block_shard_sync_json("{\"spaceId\":\"s1\"}")).unwrap(), "ok", true))
  let sv1 = parse_json_obj(page_session_validate_block_shard_sync_json("{\"spaceId\":\"s1\",\"pageId\":\"p1\",\"blockId\":\"b1\",\"entityVersion\":1,\"contentHash\":\"h\",\"body\":\"x\",\"authorLabel\":\"Bob\"}")).unwrap()
  assert_eq(json_str_opt(sv1, "authorLabel"), Some("Bob"))
  let sv2 = parse_json_obj(page_session_validate_block_shard_sync_json("{\"spaceId\":\"s1\",\"pageId\":\"p1\",\"blockId\":\"b1\",\"entityVersion\":1,\"contentHash\":\"h\",\"body\":\"x\"}")).unwrap()
  assert_eq(json_str_opt(sv2, "authorLabel"), Some("external"))
  assert_eq(page_session_classify_commit_error(false, 400, "x"), "transient")
  assert_eq(page_session_classify_commit_error(true, 409, "page_revision_conflict"), "conflict")
  assert_eq(page_session_classify_commit_error(true, 402, "credits_exhausted"), "broadcast_refusal")
  assert_eq(page_session_classify_commit_error(true, 403, "forbidden"), "permanent")
  assert_eq(page_session_classify_commit_error(true, 503, "unavailable"), "transient")
  assert_eq(json_str_opt(parse_json_obj(page_session_plan_settle_json(1, true, true, 0, false)).unwrap(), "action"), Some("noop"))
  let st1 = parse_json_obj(page_session_plan_settle_json(0, true, true, 2, false)).unwrap()
  assert_eq(json_str_opt(st1, "action"), Some("schedule_retry"))
  assert_eq(json_num_opt(st1, "delayMs"), Some(60000.0))
  let st2 = parse_json_obj(page_session_plan_settle_json(0, true, true, 6, true)).unwrap()
  assert_eq(json_str_opt(st2, "action"), Some("clear_retries"))
  assert_false(json_bool_or(st2, "deleteAlarm", true))
  assert_eq(page_session_programs_retry_delay_ms(0), 30000)
  assert_eq(page_session_programs_retry_delay_ms(10), 900000)
  assert_false(json_bool_or(parse_json_obj(page_session_plan_summary_due_json(false, false, false, false, 0.0, 0.0, 100.0)).unwrap(), "shouldStart", true))
  assert_false(json_bool_or(parse_json_obj(page_session_plan_summary_due_json(true, false, true, false, 100.0, 2.0, 200.0)).unwrap(), "shouldStart", true))
  let sm = parse_json_obj(page_session_plan_summary_due_json(true, false, true, true, 100.0, 5.0, 200.0)).unwrap()
  assert_true(json_bool_or(sm, "shouldStart", false))
  assert_eq(json_num_opt(sm, "triedRevision"), Some(5.0))
  let wm = parse_json_arr(page_session_plan_wake_missing_json(
    "[\"c1\",1]", "[\"c1\",\"c2\",2]",
    "[{\"conversationId\":\"c1\"},{\"conversationId\":\"c2\"},{\"conversationId\":\"\"},{\"conversationId\":\"c3\"},{\"conversationId\":\"c3\"},null]",
  )).unwrap()
  assert_eq(wm.length(), 1)
  let rk = parse_json_obj(page_session_plan_revalidate_keys_json(
    "[{\"connectionId\":\"s0\",\"canEdit\":true,\"principal\":{\"kind\":\"user\",\"id\":\"u1\"}},{\"connectionId\":\"s1\",\"canEdit\":false,\"principal\":{\"kind\":\"agent\",\"id\":\"a1\",\"runProof\":{\"runId\":\"r1\"}}},{\"connectionId\":\"s2\",\"canEdit\":true,\"principal\":{\"kind\":\"user\",\"id\":\"u1\"}},{\"connectionId\":\"s3\"},null]",
  )).unwrap()
  assert_eq(json_arr_opt(rk, "checks").unwrap().length(), 2)
  assert_eq(page_session_plan_revalidate_actions_json("[]", "[]", "bad"), "[]")
  let ra = parse_json_arr(page_session_plan_revalidate_actions_json(
    "[{\"connectionId\":\"s0\",\"canEdit\":true},{\"connectionId\":\"s1\",\"canEdit\":false},{\"connectionId\":\"s2\",\"canEdit\":true},null]",
    "[\"u:1\",\"a:1\",\"missing\",\"\"]",
    "{\"u:1\":{\"canRead\":false,\"canEdit\":false},\"a:1\":{\"canRead\":true,\"canEdit\":true}}",
  )).unwrap()
  assert_eq(ra.length(), 2)
  let rl1 = parse_json_obj(page_session_plan_rehydrate_loader_json(true, false, "null", 1)).unwrap()
  assert_eq(json_str_opt(rl1, "loaderSource"), Some("first_socket"))
  let rl2 = parse_json_obj(page_session_plan_rehydrate_loader_json(false, true, "null", 0)).unwrap()
  assert_eq(json_str_opt(rl2, "loaderSource"), Some("arg"))
  assert_false(json_bool_or(rl2, "shouldLoad", true))
  let rl3 = parse_json_obj(page_session_plan_rehydrate_loader_json(
    false, false,
    "{\"docChunkCount\":1,\"docChunkGen\":\"g1\",\"baseBodyChunkGen\":\"g2\",\"blockManifestChunkGen\":\"g3\",\"editors\":[{\"principal\":{\"id\":\"u1\"}}]}",
    0,
  )).unwrap()
  assert_eq(json_str_opt(rl3, "loaderSource"), Some("persisted_editor"))
  assert_true(json_bool_or(rl3, "shouldLoad", false))
  let rl4 = parse_json_obj(page_session_plan_rehydrate_loader_json(false, false, "{\"editors\":[1]}", 0)).unwrap()
  assert_eq(json_str_opt(rl4, "loaderSource"), Some("system_rehydrate"))
  let rl5 = parse_json_obj(page_session_plan_rehydrate_loader_json(false, false, "null", 0)).unwrap()
  assert_eq(json_str_opt(rl5, "loaderSource"), Some("none"))
  assert_eq(json_str_opt(parse_json_obj(page_session_plan_edit_schedule_note_json(true, "oops", false, "", "", false)).unwrap(), "action"), Some("push_problem"))
  assert_eq(json_str_opt(parse_json_obj(page_session_plan_edit_schedule_note_json(false, "", true, "k1", "k1", true)).unwrap(), "action"), Some("push_found"))
  assert_eq(json_str_opt(parse_json_obj(page_session_plan_edit_schedule_note_json(false, "", false, "", "", false)).unwrap(), "action"), Some("none"))
  let cp = parse_json_obj(page_session_plan_commit_post_json("commit", true, 1, 2, "user", false, true, false, 1)).unwrap()
  assert_true(json_bool_or(cp, "awaitAgents", false))
  let cp2 = parse_json_obj(page_session_plan_commit_post_json("suggestion", true, 1, 2, "user", false, true, false, 1)).unwrap()
  assert_false(json_bool_or(cp2, "syncPrograms", true))
}

///|
test "channel_block_do_host: retry, routes, create command, persist, drift, validators, close, alarms" {
  assert_eq(channel_block_alarm_retry_delay_ms(-1.0), 6000)
  assert_eq(channel_block_alarm_retry_delay_ms(2.0), 24000)
  assert_eq(channel_block_alarm_retry_delay_ms(99.0), 192000)
  assert_eq(channel_block_route_request("GET", "/ws-channel-block"), "ws")
  assert_eq(channel_block_route_request("GET", "/internal/channel-block/ticket"), "not_found")
  for pair in [
    ("/internal/channel-block/ticket", "ticket"),
    ("/internal/channel-block/sync", "sync"),
    ("/internal/channel-block/sync-meta", "sync_meta"),
    ("/internal/channel-block/submit-edit", "submit_edit"),
    ("/internal/channel-block/stream-open", "stream_open"),
    ("/internal/channel-block/stream-delta", "stream_delta"),
    ("/internal/channel-block/stream-close", "stream_close"),
    ("/internal/channel-block/stream-abort", "stream_abort"),
    ("/internal/channel-block/close", "close"),
    ("/internal/channel-block/other", "not_found"),
  ] {
    assert_eq(channel_block_route_request("POST", pair.0), pair.1)
  }
  assert_eq(build_block_stream_create_command_json("bad"), "{}")
  let bc = parse_json_obj(build_block_stream_create_command_json(
    "{\"baseCommand\":{\"channelId\":\"c1\",\"residual\":{\"k\":1}},\"convergedBody\":\"hi\",\"placement\":{\"afterMessageId\":\" a1 \",\"underMessageId\":\" u1 \",\"replyToMessageId\":\" r1 \"}}",
  )).unwrap()
  assert_eq(json_str_opt(bc, "afterMessageId"), Some("a1"))
  assert_eq(json_str_opt(bc, "underMessageId"), Some("u1"))
  let bc2 = parse_json_obj(build_block_stream_create_command_json("{\"baseCommand\":{},\"convergedBody\":\"hi\"}")).unwrap()
  assert_true(bc2.get("residual") is None)
  let ps1 = parse_json_obj(channel_block_plan_persist_state_json(70000, 2, true, "g1", "g2")).unwrap()
  assert_true(json_bool_or(ps1, "chunked", false))
  assert_true(json_bool_or(ps1, "deletePrev", false))
  let ps2 = parse_json_obj(channel_block_plan_persist_state_json(100, 0, false, "", "g2")).unwrap()
  assert_false(json_bool_or(ps2, "chunked", true))
  let dr = parse_json_obj(channel_block_compute_dormant_drift_json(1.0, false, false, true, "a\r\n", "a", 2.0, "b")).unwrap()
  assert_true(json_bool_or(dr, "isStaleVersion", false))
  assert_true(json_bool_or(dr, "isCleanBodyDrift", false))
  assert_false(json_bool_or(parse_json_obj(channel_block_validate_ticket_json("bad")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(channel_block_validate_ticket_json("{\"ticket\":\"t\"}")).unwrap(), "ok", true))
  let vt = parse_json_obj(channel_block_validate_ticket_json(
    "{\"ticket\":\"t\",\"channelId\":\"c1\",\"blockId\":\"b1\",\"principal\":{\"id\":\"u1\"},\"canEdit\":true,\"head\":{\"body\":\"x\",\"entityVersion\":2,\"document\":\"abc\",\"hasAttachments\":true}}",
  )).unwrap()
  assert_true(json_bool_or(vt, "hasHead", false))
  let vt2 = parse_json_obj(channel_block_validate_ticket_json(
    "{\"ticket\":\"t\",\"channelId\":\"c1\",\"blockId\":\"b1\",\"principal\":{\"id\":\"u1\"},\"head\":{}}",
  )).unwrap()
  assert_false(json_bool_or(vt2, "hasHead", true))
  assert_false(json_bool_or(parse_json_obj(channel_block_validate_sync_json(false, "bad")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(channel_block_validate_sync_json(false, "{\"channelId\":\"c1\",\"blockId\":\"b1\"}")).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(channel_block_validate_sync_json(true, "{\"channelId\":\"c1\",\"blockId\":\"b1\",\"authorLabel\":\"A\"}")).unwrap(), "ok", false))
  assert_true(json_bool_or(parse_json_obj(channel_block_validate_sync_json(false, "{\"channelId\":\"c1\",\"blockId\":\"b1\",\"entityVersion\":1,\"body\":\"x\"}")).unwrap(), "ok", false))
  assert_false(json_bool_or(parse_json_obj(channel_block_validate_stream_open_json("bad")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(channel_block_validate_stream_open_json("{\"channelId\":\"c1\"}")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(channel_block_validate_stream_open_json("{\"channelId\":\"c1\",\"blockId\":\"b1\",\"ownerId\":\"o1\",\"mode\":\"replace\"}")).unwrap(), "ok", true))
  let so = parse_json_obj(channel_block_validate_stream_open_json(
    "{\"channelId\":\"c1\",\"blockId\":\"b1\",\"ownerId\":\"o1\",\"mode\":\"replace\",\"authorLabel\":\"Bot\",\"principal\":{\"id\":\"a1\"},\"initialText\":\"t\",\"baseBody\":\"b\",\"expectedEntityVersion\":2,\"placement\":{\"afterMessageId\":\"m1\"},\"from\":{\"kind\":\"agent\"},\"since\":10,\"minLiveRev\":3,\"initialSeq\":1}",
  )).unwrap()
  assert_true(json_bool_or(so, "ok", false))
  let so2 = parse_json_obj(channel_block_validate_stream_open_json(
    "{\"channelId\":\"c1\",\"blockId\":\"b1\",\"ownerId\":\"o1\",\"mode\":\"create\"}",
  )).unwrap()
  assert_true(json_bool_or(so2, "ok", false))
  assert_false(json_bool_or(parse_json_obj(channel_block_validate_submit_edit_json("bad")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(channel_block_validate_submit_edit_json("{\"channelId\":\"c1\",\"blockId\":\"b1\"}")).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(channel_block_validate_submit_edit_json("{\"channelId\":\"c1\",\"blockId\":\"b1\",\"authorLabel\":\"Dan\",\"command\":{\"body\":\"x\"}}")).unwrap(), "ok", false))
  assert_true(json_bool_or(parse_json_obj(channel_block_validate_submit_edit_json("{\"channelId\":\"c1\",\"blockId\":\"b1\",\"command\":{\"body\":\"x\"}}")).unwrap(), "ok", false))
  assert_eq(channel_block_merge_recovery_op_ids_json("[\"a\",\"b\",1]", "[\"b\",\"c\"]"), "[\"a\",\"b\",\"c\"]")
  let sc = parse_json_obj(channel_block_plan_stream_close_create_json(
    "c1", "b1", "hello",
    "{\"entityVersion\":2,\"sequence\":9,\"position\":\"p1\",\"parentMessageId\":\"pm1\",\"committedAt\":\"2026-01-01T00:00:00Z\",\"attachments\":[{\"id\":\"att1\"}]}",
    "{\"principal\":{\"kind\":\"agent\",\"id\":\"a1\"},\"launch\":false,\"residual\":{\"appMetadata\":{\"k\":1}}}",
    "{\"afterMessageId\":\"am1\",\"replyToMessageId\":\"rm1\"}",
    true, "{\"kind\":\"agent\"}", "null", "{\"ev\":1}", "u1", "inst1", "run1",
  )).unwrap()
  assert_true(json_bool_or(sc, "shouldPostCommit", false))
  let sc2 = parse_json_obj(channel_block_plan_stream_close_create_json(
    "c1", "b1", "hello", "{}", "{\"residual\":{\"afterMessageId\":\"am2\"}}", "{}", false, "null", "{\"kind\":\"user\"}", "null", "", "", "",
  )).unwrap()
  assert_false(json_bool_or(sc2, "shouldPostCommit", true))
  assert_eq(channel_block_plan_socket_message_alarm(true, true, false, false), "schedule_idle_reset")
  assert_eq(channel_block_plan_socket_message_alarm(false, true, false, false), "schedule_idle")
  assert_eq(channel_block_plan_socket_message_alarm(false, false, true, false), "schedule_unnotified")
  assert_eq(channel_block_plan_socket_message_alarm(false, false, false, false), "clear")
  assert_eq(json_str_opt(parse_json_obj(channel_block_plan_alarm_post_flush_json("flush_dirty_and_hibernate", "transient_error", true, false, false, false, 1, 0, 0, false)).unwrap(), "step"), Some("retry_backoff"))
  assert_eq(json_str_opt(parse_json_obj(channel_block_plan_alarm_post_flush_json("flush_dirty_and_hibernate", "transient_error", true, false, false, false, 6, 0, 0, false)).unwrap(), "step"), Some("exhausted_retries"))
  assert_eq(json_str_opt(parse_json_obj(channel_block_plan_alarm_post_flush_json("flush_dirty_and_hibernate", "committed", true, false, false, true, 0, 1, 1, false)).unwrap(), "step"), Some("reschedule_idle"))
  assert_eq(json_str_opt(parse_json_obj(channel_block_plan_alarm_post_flush_json("flush_dirty_and_hibernate", "committed", false, true, false, false, 0, 1, 1, false)).unwrap(), "step"), Some("reschedule_unnotified"))
  let fin = parse_json_obj(channel_block_plan_alarm_post_flush_json("flush_dirty_and_hibernate", "committed", false, false, false, false, 0, 0, 0, false)).unwrap()
  assert_eq(json_str_opt(fin, "step"), Some("finish"))
  assert_true(json_bool_or(fin, "hibernate", false))
  assert_eq(channel_block_build_tombstone_command_id("delete-message", " cmd1 ", "b1", "u1"), "product:delete-message:cmd1")
  assert_eq(channel_block_build_tombstone_command_id("recall-message", " ", "b1", "u1"), "yjs-tombstone:b1:u1")
  let fe1 = parse_json_obj(channel_block_format_submit_edit_error_json("{\"status\":409,\"code\":\"conflict\",\"message\":\"m\",\"retryable\":true,\"reason\":\"r\",\"details\":{\"a\":1}}", "fb")).unwrap()
  assert_true(json_bool_or(fe1, "handled", false))
  let fe2 = parse_json_obj(channel_block_format_submit_edit_error_json("{\"detail\":\"d\"}", "fb")).unwrap()
  assert_true(json_bool_or(fe2, "handled", false))
  let cr = parse_json_obj(channel_block_format_commit_receipt_json("{\"entityVersion\":3,\"editedAt\":\"t\",\"body\":\"b\",\"editedBy\":{\"id\":\"u1\"},\"wokenInstanceIds\":[\"i1\"],\"settledRecoveryOpIds\":[\"o1\"]}", "now")).unwrap()
  assert_eq(json_num_opt(cr, "entityVersion"), Some(3.0))
}
