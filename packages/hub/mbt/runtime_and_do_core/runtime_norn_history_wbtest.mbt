///|
/// Comprehensive white-box unit tests for `norn_host_engine.mbt`, `norn_programs.mbt`, and `agent_channel_history.mbt`.

///|
test "norn_host_engine: diagnostics, tags, guard plan, options, read answer, undeliverable, drain, finalize" {
  assert_eq(norn_format_diagnostics_str("Lib: ", "bad"), "")
  assert_eq(norn_format_diagnostics_str("Lib: ", "[{\"severity\":\"warning\",\"message\":\"w\"}]"), "")
  assert_eq(
    norn_format_diagnostics_str("Lib: ", "[{\"severity\":\"error\",\"message\":\"bad\",\"span\":{\"start\":{\"line\":2,\"column\":3}}},{\"severity\":\"error\",\"message\":\"bad2\",\"span\":{}},{\"severity\":\"error\",\"message\":\"bad3\"},null]"),
    "Lib: 2:3 bad\n0:0 bad2\n0:0 bad3",
  )
  // > 20 cap
  let many = StringBuilder()
  many.write_char('[')
  for i = 0; i < 25; i = i + 1 {
    if i > 0 { many.write_char(',') }
    many.write_string("{\"severity\":\"error\",\"message\":\"e\"}")
  }
  many.write_char(']')
  assert_true(norn_format_diagnostics_str("", many.to_string()).length() > 0)
  assert_eq(norn_block_tag_str("lib", "Foo", true, "1"), "```norn 1 lib Foo")
  assert_eq(norn_block_tag_str("facts", "Bar", false, ""), "```norn facts Bar")
  let gp = parse_json_arr(norn_guard_running_blocks_plan_json(
    "[{\"name\":\"a\",\"source\":\"1\"},{\"name\":\"b\",\"source\":\"2\"},{\"name\":\"c\",\"source\":\"3\",\"problem\":\"p\"},{\"name\":\"d\",\"source\":\"4\"},null]",
    "[{\"name\":\"a\",\"source\":\"1x\"},{\"name\":\"c\",\"source\":\"3x\",\"problem\":\"p2\"},{\"name\":\"d\",\"source\":\"4\"},null]",
    "[\"a\",\"a\",\"missing\",\"b\",\"c\",\"d\",1]",
    "[\"x\"]",
    false,
  )).unwrap()
  assert_eq(gp.length(), 2)
  let gp2 = parse_json_arr(norn_guard_running_blocks_plan_json(
    "[{\"name\":\"p\",\"source\":\"1\"}]",
    "[{\"name\":\"p\",\"source\":\"1\",\"problem\":\"bad\",\"unsupportedEdition\":false}]",
    "[\"p\"]", "[]", true,
  )).unwrap()
  assert_eq(gp2.length(), 1)
  assert_eq(norn_normalize_option_obj_json("bad"), "null")
  assert_eq(norn_normalize_option_obj_json("{\"label\":\"  \",\"value\":\"\"}"), "null")
  let no1 = parse_json_obj(norn_normalize_option_obj_json("{\"value\":\"Why(text)\",\"description\":\"desc\",\"preview\":\"prev\",\"recommended\":true}")).unwrap()
  assert_true(json_bool_or(no1, "takesWords", false))
  assert_eq(json_str_opt(no1, "label"), Some("Why(text)"))
  let no2 = parse_json_obj(norn_normalize_option_obj_json("{\"label\":\"Yes\"}")).unwrap()
  assert_eq(json_str_opt(no2, "value"), Some("Yes"))
  assert_eq(norn_classify_read_answer("run", false, "", "", "", false, ""), "host_record")
  assert_eq(norn_classify_read_answer("ask", true, "base", "string", "", true, "string"), "use_eval")
  assert_eq(norn_classify_read_answer("ask", true, "base", "string", "", false, ""), "wrap_text")
  assert_eq(norn_classify_read_answer("decide", true, "named", "X", "enum", true, "variant"), "use_eval")
  assert_eq(norn_classify_read_answer("decide", true, "named", "X", "enum", false, ""), "refusal")
  assert_true(norn_passes_undeliverable_reason(false, "@x", false, false, "", false, 0, false, "", 10, 100).length() > 0)
  assert_eq(norn_passes_undeliverable_reason(true, "app:gh", true, true, "bad app", false, 0, false, "", 10, 100), "bad app")
  assert_eq(norn_passes_undeliverable_reason(true, "app:gh", true, false, "", false, 0, false, "", 10, 100), "")
  assert_true(norn_passes_undeliverable_reason(true, "@dan", false, false, "", true, 1, false, "", 10, 100).length() > 0)
  assert_eq(norn_passes_undeliverable_reason(true, "@claude", false, false, "", false, 0, true, "bad cond", 10, 100), "bad cond")
  assert_true(norn_passes_undeliverable_reason(true, "@claude", false, false, "", false, 0, false, "", 200, 100).length() > 0)
  assert_eq(norn_passes_undeliverable_reason(true, "@claude", false, false, "", false, 0, false, "", 50, 100), "")
  let dr = parse_json_obj(norn_step_plan_draining_json(
    "[{\"id\":\"r0\",\"verb\":\"spawn\",\"hasReply\":false},{\"id\":\"r1\",\"verb\":\"prepare\",\"hasReply\":false,\"isApp\":true},{\"id\":\"r2\",\"verb\":\"ask\",\"hasReply\":false,\"isApp\":false,\"hasDelegatedBy\":false},{\"id\":\"r3\",\"verb\":\"ask\",\"hasReply\":false,\"isApp\":false,\"hasDelegatedBy\":true,\"by\":500},{\"id\":\"r4\",\"verb\":\"ask\",\"hasReply\":false,\"isApp\":false,\"hasDelegatedBy\":false,\"by\":200},null]",
    "[\"r4\"]", "[\"r3\"]",
  )).unwrap()
  assert_eq(json_arr_opt(dr, "cancelIds").unwrap().length(), 2)
  assert_eq(json_num_opt(dr, "inFlightCount"), Some(2.0))
  assert_eq(json_num_opt(dr, "nextDue"), Some(200.0))
  let fin = parse_json_obj(norn_step_finalize_write_json(
    "completed", "ch-main",
    "[{\"id\":\"s\",\"verb\":\"spawn\"},{\"id\":\"r1\",\"verb\":\"ask\",\"epoch\":1,\"holder\":\"@a\",\"settled\":true,\"delegated\":false},{\"id\":\"r2\",\"verb\":\"ask\",\"epoch\":2,\"holder\":\"@b\",\"settled\":false,\"delegated\":true},{\"id\":\"r3\",\"verb\":\"ask\",\"epoch\":1,\"holder\":\"@c\",\"settled\":true,\"delegated\":false},null]",
    "[{\"requestId\":\"r2\",\"requestRef\":\"ref2\",\"epoch\":1,\"settled\":false,\"delivered\":false},{\"requestId\":\"r3\",\"requestRef\":\"ref3\",\"epoch\":1,\"settled\":true,\"delivered\":true},null]",
    "{\"r2\":\"b1\"}",
    "{\"b1\":{\"key\":\"b1\",\"label\":\"B1\",\"scope\":\"s1\",\"channelId\":\"ch-b1\"},\"bad\":1}",
    "[\"ch-other\"]",
    1,
  )).unwrap()
  assert_eq(json_arr_opt(fin, "indexedRequests").unwrap().length(), 2)
  assert_eq(json_arr_opt(fin, "extraBranches").unwrap().length(), 1)
}

///|
test "norn_programs: replyTo, say payload, start problems, sync diff, retry, delegate, reopen, notes, harness" {
  assert_eq(norn_program_reply_to_id("p1", true, "ask:", "h:", "m1"), "")
  assert_eq(norn_program_reply_to_id("ask:1", false, "ask:", "h:", "m1"), "")
  assert_eq(norn_program_reply_to_id("p1", false, "ask:", "h:", "m1"), "m1")
  assert_eq(norn_program_build_say_payload_json("bad"), "{}")
  let sp1 = parse_json_obj(norn_program_build_say_payload_json(
    "{\"messageId\":\"m1\",\"channelId\":\"c1\",\"body\":\"hi\",\"authorityUserId\":\"u1\",\"replyTo\":\"r1\",\"card\":{\"holderUserId\":\"u2\"}}",
  )).unwrap()
  assert_eq(json_str_opt(sp1, "messageKind"), Some("xmatrix.system.norn-request"))
  let sp2 = parse_json_obj(norn_program_build_say_payload_json(
    "{\"messageId\":\"m2\",\"channelId\":\"c1\",\"body\":\"hi\",\"authorityUserId\":\"u1\",\"waitsOn\":[\"u2\"],\"answerFrom\":5,\"agentCard\":{\"k\":1}}",
  )).unwrap()
  assert_true(sp2.contains("waitsOnUserIds"))
  assert_eq(norn_program_format_start_problems(1, "none_started", 0, "[{\"index\":0,\"name\":\"a\",\"text\":\"err\",\"isCheckError\":true}]"), "The program was not started:\n\n```text\nerr\n```")
  assert_eq(norn_program_format_start_problems(1, "none_started", 0, "[{\"index\":0,\"name\":\"a\",\"text\":\"bad\",\"isCheckError\":false}]"), "The program was not started: bad")
  assert_true(norn_program_format_start_problems(2, "partial_started", 1, "[{\"index\":0,\"name\":\"a\",\"text\":\"e1\",\"isCheckError\":true}]").length() > 0)
  assert_true(norn_program_format_start_problems(2, "none_started", 0, "[{\"index\":0,\"name\":\"a\",\"text\":\"e1\",\"isCheckError\":false},{\"index\":1,\"name\":\"b\",\"text\":\"e2\",\"isCheckError\":true}]").length() > 0)
  let sd = parse_json_obj(norn_program_plan_sync_diff_json(
    "[{\"index\":0,\"source\":\"same\"},{\"index\":1,\"source\":\"old\"},{\"index\":2,\"source\":\"del\"},null]",
    "[{\"index\":0,\"source\":\"same\"},{\"index\":1,\"source\":\"new\"},{\"index\":3,\"source\":\"add\"},null]",
  )).unwrap()
  assert_eq(json_arr_opt(sd, "removeIndices").unwrap().length(), 1)
  assert_eq(json_arr_opt(sd, "changedIndices").unwrap().length(), 2)
  assert_eq(norn_program_event_retry_delay_ms(0), 1000)
  assert_eq(norn_program_event_retry_delay_ms(10), 60000)
  assert_false(json_bool_or(parse_json_obj(norn_program_validate_delegate_syntax_json("bad")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(norn_program_validate_delegate_syntax_json("@a b")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(norn_program_validate_delegate_syntax_json("@:1")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(norn_program_validate_delegate_syntax_json("@a:0")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(norn_program_validate_delegate_syntax_json("@a:1x")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(norn_program_validate_delegate_syntax_json("@a:1234567890")).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(norn_program_validate_delegate_syntax_json(" @claude:2 ")).unwrap(), "ok", false))
  assert_true(json_bool_or(parse_json_obj(norn_program_validate_delegate_syntax_json("@dan")).unwrap(), "ok", false))
  assert_true(norn_program_delegate_target_refusal("@dan", true, 2, "u1", true, "u1", false, false, false).length() > 0)
  assert_true(norn_program_delegate_target_refusal("@dan", true, 0, "", true, "u1", false, false, false).length() > 0)
  assert_true(norn_program_delegate_target_refusal("@dan", true, 1, "u1", true, "u1", false, false, false).length() > 0)
  assert_eq(norn_program_delegate_target_refusal("@dan", true, 1, "u2", true, "u1", false, false, false), "")
  assert_true(norn_program_delegate_target_refusal("@c:1", false, 0, "", false, "", true, false, false).length() > 0)
  assert_eq(norn_program_delegate_target_refusal("@c:1", false, 0, "", false, "", true, true, false), "")
  assert_true(norn_program_delegate_target_refusal("@x", false, 0, "", false, "", false, false, false).length() > 0)
  assert_eq(norn_program_delegate_target_refusal("@claude", false, 0, "", false, "", false, false, true), "")
  let rp = parse_json_obj(norn_program_build_reopen_plan_json("@claude", "r1", "@dan", true, "old", "new", true, "why", "{\"status\":\"answered\"}", "[\"new\"]")).unwrap()
  assert_true(rp.contains("reviseBody"))
  let n1 = parse_json_obj(norn_program_build_card_note_json("given_back", "person", "You", "u1", "no", "@bob", "")).unwrap()
  assert_eq(json_str_opt(n1, "text"), Some("Given back to bob: no"))
  let n2 = parse_json_obj(norn_program_build_card_note_json("delegated", "person", "Delegated", "u1", "pls", "@bob", "Delegated to ")).unwrap()
  assert_eq(json_str_opt(n2, "text"), Some("Delegated to bob: pls"))
  let n2b = parse_json_obj(norn_program_build_card_note_json("delegated", "person", "Delegated", "u1", "", "@bob", "Delegated to ")).unwrap()
  assert_eq(json_str_opt(n2b, "text"), Some("Delegated to bob"))
  let n3 = parse_json_obj(norn_program_build_card_note_json("reclaimed", "person", "Delegator", "u1", "", "", "")).unwrap()
  assert_true(json_str_opt(n3, "text").unwrap().length() > 0)
  assert_false(json_bool_or(parse_json_obj(norn_program_extract_harness_answer_json("bad")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(norn_program_extract_harness_answer_json("{\"status\":\"failed\"}")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(norn_program_extract_harness_answer_json("{\"status\":\"completed\"}")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(norn_program_extract_harness_answer_json("{\"status\":\"completed\",\"result\":{\"type\":\"string\"}}")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(norn_program_extract_harness_answer_json("{\"status\":\"completed\",\"result\":{\"type\":\"variant\",\"name\":\"Answered\",\"args\":[]}}")).unwrap(), "ok", true))
  let ha = parse_json_obj(norn_program_extract_harness_answer_json("{\"status\":\"completed\",\"result\":{\"type\":\"variant\",\"name\":\"Answered\",\"args\":[{\"type\":\"string\",\"value\":\"yes\"}]}}")).unwrap()
  assert_eq(json_str_opt(ha, "answerText"), Some("yes"))
}

///|
test "agent_channel_history: limits, seq, binding, query, join, replay, page, patch, metrics, edit catchup" {
  assert_eq(agent_history_validate_limit(50.0, false), "")
  assert_true(agent_history_validate_limit(0.0, false).length() > 0)
  assert_eq(agent_history_validate_limit(0.0, true), "")
  assert_eq(agent_history_validate_sequence(true, 0.0, "seq"), "")
  assert_true(agent_history_validate_sequence(false, 0.0, "seq").length() > 0)
  assert_eq(agent_history_validate_binding("c1", "c1", "c1"), "")
  assert_true(agent_history_validate_binding("c1", "c2", "c1").length() > 0)
  // Query builder
  assert_false(json_bool_or(parse_json_obj(agent_history_build_query_json("bad", false, false, false)).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"limit\":\"bad\"}", false, false, false)).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"order\":\"bad\"}", false, false, false)).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"order\":1}", false, false, false)).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"before\":\"t\",\"afterSequence\":1}", false, false, true)).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"order\":\"position\",\"beforeSequence\":1}", false, false, false)).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"order\":\"position\",\"beforeMessageId\":\"m1\"}", false, false, false)).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"order\":\"position\",\"beforePosition\":\"p\"}", false, false, false)).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"order\":\"position\",\"beforePosition\":\"p\",\"beforeMessageId\":\"\"}", true, false, false)).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"order\":\"position\",\"beforePosition\":\"p\",\"beforeMessageId\":\"m1\"}", true, false, false)).unwrap(), "ok", false))
  assert_false(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"order\":\"position\",\"afterPosition\":\"p\"}", false, false, false)).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"order\":\"position\",\"afterPosition\":\"p\",\"afterMessageId\":\"\"}", false, true, false)).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"order\":\"position\",\"afterPosition\":\"p\",\"afterMessageId\":\"m2\"}", false, true, false)).unwrap(), "ok", false))
  assert_true(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"order\":\"position\"}", false, false, false)).unwrap(), "ok", false))
  assert_false(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"beforePosition\":\"p\"}", true, false, false)).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"afterSequence\":\"x\"}", false, false, false)).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"afterSequence\":5}", false, false, false)).unwrap(), "ok", false))
  assert_false(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"beforeSequence\":\"x\"}", false, false, false)).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"beforeSequence\":5}", false, false, false)).unwrap(), "ok", false))
  assert_false(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"before\":\"bad\"}", false, false, false)).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(agent_history_build_query_json("{\"before\":\"2026-01-01T00:00:00Z\"}", false, false, true)).unwrap(), "ok", false))
  assert_true(json_bool_or(parse_json_obj(agent_history_build_query_json("{}", false, false, false)).unwrap(), "ok", false))
  // Join & replay plans
  assert_eq(json_str_opt(parse_json_obj(agent_history_plan_join_json(10, true, 5.0, true, 3.0, 10.0, 2.0)).unwrap(), "action"), Some("join_after_replay"))
  assert_eq(json_str_opt(parse_json_obj(agent_history_plan_join_json(0, false, 0.0, false, 0.0, 10.0, 0.0)).unwrap(), "action"), Some("return_joined_only"))
  assert_eq(json_str_opt(parse_json_obj(agent_history_plan_join_json(0, true, 20.0, false, 0.0, 10.0, 2.0)).unwrap(), "action"), Some("join_after_replay"))
  assert_eq(json_str_opt(parse_json_obj(agent_history_plan_join_json(10, false, 0.0, false, 0.0, 10.0, 4.0)).unwrap(), "action"), Some("acked_catchup"))
  assert_eq(json_str_opt(parse_json_obj(agent_history_plan_join_json(10, false, 0.0, false, 0.0, 10.0, 0.0)).unwrap(), "action"), Some("join_birth"))
  assert_true(json_bool_or(parse_json_obj(agent_history_plan_replay_json(0, false, 0.0, false, 0.0, 0.0)).unwrap(), "empty", false))
  assert_eq(json_num_opt(parse_json_obj(agent_history_plan_replay_json(0, true, 5.0, false, 0.0, 2.0)).unwrap(), "limit"), Some(50.0))
  assert_eq(json_num_opt(parse_json_obj(agent_history_plan_replay_json(10, false, 0.0, true, 4.0, 2.0)).unwrap(), "requestedAfter"), Some(4.0))
  assert_eq(json_num_opt(parse_json_obj(agent_history_plan_replay_json(10, false, 0.0, false, 0.0, 3.0)).unwrap(), "requestedAfter"), Some(3.0))
  // Page validator
  assert_true(agent_history_validate_page_json("c1", 1, "sequence", "[{},{}]", true, 10).length() > 0)
  assert_true(agent_history_validate_page_json("c1", 5, "sequence", "[{\"channelId\":\"c2\",\"sequence\":1}]", true, 10).length() > 0)
  assert_true(agent_history_validate_page_json("c1", 5, "sequence", "[{\"channelId\":\"c1\",\"sequence\":\"bad\"}]", true, 10).length() > 0)
  assert_true(agent_history_validate_page_json("c1", 5, "sequence", "[{\"channelId\":\"c1\",\"sequence\":2},{\"channelId\":\"c1\",\"sequence\":2}]", true, 10).length() > 0)
  assert_true(agent_history_validate_page_json("c1", 5, "sequence", "[null]", true, 10).length() > 0)
  assert_true(agent_history_validate_page_json("c1", 5, "position", "[{\"channelId\":\"c1\",\"sequence\":1}]", false, 10).length() > 0)
  assert_true(agent_history_validate_page_json("c1", 5, "sequence", "[{\"channelId\":\"c1\",\"sequence\":1}]", true, 2000000).length() > 0)
  assert_eq(agent_history_validate_page_json("c1", 5, "sequence", "[{\"channelId\":\"c1\",\"sequence\":1},{\"channelId\":\"c1\",\"sequence\":2}]", true, 100), "")
  // Patch joined & metrics
  assert_eq(agent_history_patch_joined_frame_json("bad", 1, false, false, "null"), "bad")
  assert_eq(agent_history_patch_joined_frame_json("{\"type\":\"other\"}", 1, false, false, "null"), "{\"type\":\"other\"}")
  let pj1 = parse_json_obj(agent_history_patch_joined_frame_json("{\"type\":\"channel_joined\",\"serverTime\":\"t\"}", 2, true, true, "{\"editedAt\":\"e\",\"sequence\":1}")).unwrap()
  assert_true(pj1.get("serverTime") is None)
  assert_eq(json_num_opt(pj1, "pendingEditCatchupCount"), Some(2.0))
  let pj2 = parse_json_obj(agent_history_patch_joined_frame_json("{\"type\":\"channel_joined\",\"serverTime\":\"t\"}", 1, false, false, "null")).unwrap()
  assert_eq(json_num_opt(pj2, "pendingEditCatchupCount"), Some(1.0))
  let pm1 = parse_json_obj(agent_history_plan_replay_metrics_json("after", 2, 2, "[1,2,3,\"x\"]", true, 3.0, 5.0, "afterSequence", 0.0, 0.0)).unwrap()
  assert_eq(json_num_opt(pm1, "seenThrough"), Some(3.0))
  let pm2 = parse_json_obj(agent_history_plan_replay_metrics_json("latest", 10, 0, "[]", false, 0.0, 5.0, "join_birth", 0.0, 0.0)).unwrap()
  assert_eq(json_num_opt(pm2, "seenThrough"), Some(5.0))
  // Edit catchup init, editor normalize, excluded editor, gate, unseen candidate
  assert_true(json_bool_or(parse_json_obj(agent_history_plan_edit_catchup_init_json(0.0, false, 0.0, false, 0.0, false, 0.0, false, 0.0, false, 0.0, false, 0.0, false)).unwrap(), "skip", false))
  assert_true(json_bool_or(parse_json_obj(agent_history_plan_edit_catchup_init_json(5.0, true, 3.0, false, 0.0, true, 3.0, false, 0.0, false, 0.0, false, 0.0, false)).unwrap(), "skip", false))
  assert_true(json_bool_or(parse_json_obj(agent_history_plan_edit_catchup_init_json(5.0, false, 0.0, false, 0.0, false, 0.0, false, 0.0, false, 0.0, false, 0.0, false)).unwrap(), "skip", false))
  assert_false(json_bool_or(parse_json_obj(agent_history_plan_edit_catchup_init_json(5.0, false, 0.0, false, 0.0, false, 0.0, true, 20000.0, false, 0.0, true, 2.0, true)).unwrap(), "skip", true))
  assert_false(json_bool_or(parse_json_obj(agent_history_plan_edit_catchup_init_json(5.0, false, 0.0, false, 0.0, false, 0.0, false, 0.0, true, 20000.0, false, 0.0, false)).unwrap(), "skip", true))
  assert_false(json_bool_or(parse_json_obj(agent_history_plan_edit_catchup_init_json(5.0, false, 0.0, true, 20000.0, false, 0.0, false, 0.0, false, 0.0, false, 0.0, false)).unwrap(), "skip", true))
  assert_eq(agent_history_normalize_edited_by_json("bad", "null", "null"), "null")
  let eb1 = parse_json_obj(agent_history_normalize_edited_by_json("{\"kind\":\"user\",\"label\":\"Dan\",\"userId\":\"u1\"}", "null", "null")).unwrap()
  assert_eq(json_str_opt(eb1, "label"), Some("Dan"))
  let eb2 = parse_json_obj(agent_history_normalize_edited_by_json("{\"kind\":\"user\",\"label\":\"u1\",\"userId\":\"u1\"}", "{\"kind\":\"user\",\"userId\":\"u1\",\"label\":\"Daniel\"}", "null")).unwrap()
  assert_eq(json_str_opt(eb2, "label"), Some("Daniel"))
  let eb3 = parse_json_obj(agent_history_normalize_edited_by_json("{\"kind\":\"agent\",\"identityId\":\"a1\"}", "null", "{\"kind\":\"agent\",\"identityId\":\"agent:a1\",\"label\":\"Claude\"}")).unwrap()
  assert_eq(json_str_opt(eb3, "label"), Some("Claude"))
  let eb4 = parse_json_obj(agent_history_normalize_edited_by_json("{\"kind\":\"agent\",\"instanceId\":\"i1\"}", "{\"kind\":\"agent\",\"instanceId\":\"i1\",\"label\":\"C1\"}", "null")).unwrap()
  assert_eq(json_str_opt(eb4, "label"), Some("C1"))
  let eb5 = parse_json_obj(agent_history_normalize_edited_by_json("{\"kind\":\"system\"}", "{\"kind\":\"system\"}", "{\"kind\":\"user\"}")).unwrap()
  assert_eq(json_str_opt(eb5, "label"), Some("system"))
  assert_false(agent_history_is_excluded_editor_json("bad", "i1", "a1", "u1", "claude"))
  assert_true(agent_history_is_excluded_editor_json("{\"kind\":\"app\"}", "i1", "a1", "u1", "claude"))
  assert_false(agent_history_is_excluded_editor_json("{\"kind\":\"user\"}", "i1", "a1", "u1", "claude"))
  assert_true(agent_history_is_excluded_editor_json("{\"kind\":\"agent\",\"instanceId\":\"i1\"}", "i1", "a1", "u1", "claude"))
  assert_true(agent_history_is_excluded_editor_json("{\"kind\":\"agent\",\"identityId\":\"agent:a1\"}", "i1", "a1", "u1", "claude"))
  assert_true(agent_history_is_excluded_editor_json("{\"kind\":\"agent\",\"userId\":\"u1\",\"agentName\":\"claude\"}", "i1", "a1", "u1", "claude"))
  assert_true(json_bool_or(parse_json_obj(agent_history_plan_edit_entry_gate_json(true, 10.0, 5.0, 2.0, false, 0.0, false, 0.0, false, true, 100.0, 50.0, 40.0, false, true, false)).unwrap(), "skip", false))
  assert_true(json_bool_or(parse_json_obj(agent_history_plan_edit_entry_gate_json(true, 5.0, 5.0, 1.0, false, 0.0, true, 2.0, true, true, 100.0, 50.0, 40.0, false, true, false)).unwrap(), "skip", false))
  assert_true(json_bool_or(parse_json_obj(agent_history_plan_edit_entry_gate_json(true, 1.0, 5.0, 2.0, true, 2.0, false, 0.0, true, true, 100.0, 50.0, 40.0, false, true, false)).unwrap(), "skip", false))
  assert_true(json_bool_or(parse_json_obj(agent_history_plan_edit_entry_gate_json(true, 1.0, 5.0, 2.0, false, 0.0, false, 0.0, false, true, 50.0, 50.0, 40.0, false, true, false)).unwrap(), "skip", false))
  assert_true(json_bool_or(parse_json_obj(agent_history_plan_edit_entry_gate_json(true, 1.0, 5.0, 2.0, false, 0.0, false, 0.0, true, true, 100.0, 50.0, 40.0, true, true, false)).unwrap(), "skip", false))
  assert_false(json_bool_or(parse_json_obj(agent_history_plan_edit_entry_gate_json(true, 3.0, 5.0, 3.0, true, 1.0, true, 2.0, true, true, 100.0, 50.0, 40.0, false, true, true)).unwrap(), "skip", true))
  assert_false(json_bool_or(parse_json_obj(agent_history_plan_edit_entry_gate_json(true, 1.0, 5.0, 3.0, true, 1.0, false, 0.0, true, true, 100.0, 50.0, 40.0, false, true, true)).unwrap(), "skip", true))
  assert_false(agent_history_is_unseen_candidate(2.0, true, 2.0, true, 100.0, 50.0, false))
  assert_false(agent_history_is_unseen_candidate(3.0, false, 0.0, true, 40.0, 50.0, true))
  assert_true(agent_history_is_unseen_candidate(3.0, true, 2.0, true, 60.0, 50.0, true))
}
