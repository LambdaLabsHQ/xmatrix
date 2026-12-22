///|
test "channel_history_fold core classification, projection, and window bounds" {
  // @page_diff_cards.visible_owned_private_connector_result_ids_mbt
  let empty_msgs : FixedArray[@page_diff_cards.RawOwnedPrivateConnectorMsg] = FixedArray::from_array(
    [],
  )
  assert_eq(
    @page_diff_cards.visible_owned_private_connector_result_ids_mbt(empty_msgs, "u1", false, 0).length(),
    0,
  )
  assert_eq(
    @page_diff_cards.visible_owned_private_connector_result_ids_mbt(empty_msgs, "", false, 0).length(),
    0,
  )
  let msgs : FixedArray[@page_diff_cards.RawOwnedPrivateConnectorMsg] = FixedArray::from_array([
    {
      message_id: "cmd-1",
      sender_kind: "agent",
      recalled: false,
      edited: false,
      has_connector_invocation: true,
      private_result_owner: "",
      reply_to_id: "",
      is_system_fact: false,
      has_connector_receipt: false,
      has_receipt_fixes: false,
    },
    {
      // Absorbed receipt
      message_id: "rcpt-1",
      sender_kind: "app",
      recalled: false,
      edited: false,
      has_connector_invocation: false,
      private_result_owner: "u1",
      reply_to_id: "cmd-1",
      is_system_fact: true,
      has_connector_receipt: true,
      has_receipt_fixes: false,
    },
    {
      // Visible fix receipt
      message_id: "rcpt-2",
      sender_kind: "app",
      recalled: false,
      edited: false,
      has_connector_invocation: false,
      private_result_owner: "u1",
      reply_to_id: "cmd-1",
      is_system_fact: true,
      has_connector_receipt: true,
      has_receipt_fixes: true,
    },
    {
      // Duplicate ID ignored
      message_id: "rcpt-2",
      sender_kind: "app",
      recalled: false,
      edited: false,
      has_connector_invocation: false,
      private_result_owner: "u1",
      reply_to_id: "",
      is_system_fact: false,
      has_connector_receipt: false,
      has_receipt_fixes: false,
    },
    {
      // Standalone visible card
      message_id: "card-3",
      sender_kind: "app",
      recalled: false,
      edited: false,
      has_connector_invocation: false,
      private_result_owner: "u1",
      reply_to_id: "",
      is_system_fact: false,
      has_connector_receipt: false,
      has_receipt_fixes: false,
    },
  ])
  let vis = @page_diff_cards.visible_owned_private_connector_result_ids_mbt(msgs, "u1", false, 0)
  assert_eq(vis.length(), 2)
  assert_eq(vis[0], "rcpt-2")
  assert_eq(vis[1], "card-3")
  let capped = @page_diff_cards.visible_owned_private_connector_result_ids_mbt(
    msgs, "u1", true, 1,
  )
  assert_eq(capped.length(), 1)
  assert_eq(capped[0], "card-3")
  assert_eq(
    @page_diff_cards.visible_owned_private_connector_result_ids_mbt(msgs, "u1", true, 0).length(),
    0,
  )

  // @page_diff_cards.actor_key_mbt & @page_diff_cards.explicit_subject_mbt
  assert_eq(@page_diff_cards.actor_key_mbt("agent", "", "i1"), None)
  assert_eq(@page_diff_cards.actor_key_mbt("agent", "a1", "i1"), Some("a1#i1"))
  assert_eq(@page_diff_cards.actor_key_mbt("user", "u1", ""), Some("user:u1"))
  assert_eq(@page_diff_cards.actor_key_mbt("", "u1", ""), Some("user:u1"))

  let s1 = @page_diff_cards.explicit_subject_mbt(" act ", "meta", "after", "parent")
  assert_eq(s1.id, Some("act"))
  assert_eq(s1.hard, true)
  let s2 = @page_diff_cards.explicit_subject_mbt("", " meta ", "after", "parent")
  assert_eq(s2.id, Some("meta"))
  assert_eq(s2.hard, true)
  let s3 = @page_diff_cards.explicit_subject_mbt("", "", " after ", "parent")
  assert_eq(s3.id, Some("after"))
  assert_eq(s3.hard, false)
  let s4 = @page_diff_cards.explicit_subject_mbt("", "", "", " parent ")
  assert_eq(s4.id, Some("parent"))
  assert_eq(s4.hard, false)
  let s5 = @page_diff_cards.explicit_subject_mbt("", "", "", "")
  assert_eq(s5.id, None)

  // @page_diff_cards.classify_foldable_history_row_mbt
  let base_row : @page_diff_cards.RawFoldRowInput = {
    is_document_block: true,
    recalled: false,
    edited: false,
    sender_kind: "agent",
    activity_kind: "",
    is_system_fact: false,
    has_reply_to: false,
    has_connector_receipt: false,
    has_receipt_fixes: false,
    pr_fact_event: "",
    has_workflow_run_fact: false,
    has_attachments: false,
    has_thread_replies: false,
    has_owned_connector_fixes: false,
    has_provenance: false,
    has_link_origin: false,
    has_connector_invocation: false,
    invocation_tail_blank: false,
    has_connector_result_visibility: false,
  }
  assert_eq(
    @page_diff_cards.classify_foldable_history_row_mbt({ ..base_row, is_document_block: false }),
    "zero",
  )
  assert_eq(
    @page_diff_cards.classify_foldable_history_row_mbt({ ..base_row, activity_kind: "work" }),
    "work_trace",
  )
  assert_eq(
    @page_diff_cards.classify_foldable_history_row_mbt({
      ..base_row,
      sender_kind: "app",
      is_system_fact: true,
      has_reply_to: true,
      has_connector_receipt: true,
    }),
    "zero",
  )
  assert_eq(
    @page_diff_cards.classify_foldable_history_row_mbt({
      ..base_row,
      activity_kind: "pull_request",
    }),
    "pr_activity",
  )
  for ev in ["status", "subscribed", "ci_passed", "ci_failed", "merged", "closed"] {
    assert_eq(
      @page_diff_cards.classify_foldable_history_row_mbt({
        ..base_row,
        sender_kind: "app",
        pr_fact_event: ev,
      }),
      "pr_activity",
    )
  }
  assert_eq(
    @page_diff_cards.classify_foldable_history_row_mbt({
      ..base_row,
      sender_kind: "app",
      has_workflow_run_fact: true,
    }),
    "pr_activity",
  )
  assert_eq(
    @page_diff_cards.classify_foldable_history_row_mbt({
      ..base_row,
      has_connector_invocation: true,
      invocation_tail_blank: true,
    }),
    "connector_call",
  )
  assert_eq(
    @page_diff_cards.classify_foldable_history_row_mbt({
      ..base_row,
      has_connector_invocation: true,
      has_connector_result_visibility: true,
    }),
    "readonly_connector_trace",
  )
  assert_eq(@page_diff_cards.classify_foldable_history_row_mbt(base_row), "block")

  // @page_diff_cards.project_fold_slice_mbt & @page_diff_cards.count_fold_visible_rows_mbt
  let entries : FixedArray[@page_diff_cards.RawFoldClassifiedEntry] = FixedArray::from_array([
    {
      kind: "zero",
      actor: None,
      message_id: Some("z1"),
      subject_id: None,
      subject_hard: false,
    },
    {
      kind: "connector_call",
      actor: Some("a#1"),
      message_id: Some("c1"),
      subject_id: None,
      subject_hard: false,
    },
    {
      kind: "connector_call",
      actor: Some("a#2"),
      message_id: Some("c2"),
      subject_id: None,
      subject_hard: false,
    },
    {
      kind: "pr_activity",
      actor: None,
      message_id: Some("pr1"),
      subject_id: None,
      subject_hard: false,
    },
    {
      kind: "work_trace",
      actor: Some("a#1"),
      message_id: Some("w1"),
      subject_id: Some("c1"),
      subject_hard: true,
    },
    {
      kind: "readonly_connector_trace",
      actor: Some("a#3"),
      message_id: Some("ro1"),
      subject_id: Some("missing"),
      subject_hard: false,
    },
    {
      kind: "readonly_connector_trace",
      actor: Some("a#3"),
      message_id: Some("ro2"),
      subject_id: None,
      subject_hard: false,
    },
    {
      kind: "work_trace",
      actor: Some("a#4"),
      message_id: Some("w2"),
      subject_id: None,
      subject_hard: false,
    },
    {
      kind: "block",
      actor: Some("a#1"),
      message_id: Some("b1"),
      subject_id: None,
      subject_hard: false,
    },
  ])
  let proj = @page_diff_cards.project_fold_slice_mbt(entries, -1)
  assert_eq(proj.base_row_count, 4)
  assert_eq(proj.pending_traces.length(), 4)
  assert_eq(proj.pending_traces[0].has_explicit_subject, true)
  let total = @page_diff_cards.count_fold_visible_rows_mbt(
    proj.base_row_count,
    proj.pending_traces,
    FixedArray::from_array([false, true, true, true]),
  )
  assert_eq(total, 6)

  // Window bounds, stretch absorption, small head
  let bounds = @page_diff_cards.fold_window_bounds_mbt(50, 10, false, 0, false, 0)
  assert_eq(bounds.floor_index, 0)
  assert_eq(bounds.initial_start, 40)
  let bounds2 = @page_diff_cards.fold_window_bounds_mbt(200, 10, true, 12, true, 80)
  assert_eq(bounds2.floor_index, 120)
  let stretch_entries : FixedArray[@page_diff_cards.RawFoldClassifiedEntry] = FixedArray::from_array([
    {
      kind: "block",
      actor: Some("a#1"),
      message_id: Some("b0"),
      subject_id: None,
      subject_hard: false,
    },
    {
      kind: "connector_call",
      actor: Some("a#1"),
      message_id: Some("c1"),
      subject_id: None,
      subject_hard: false,
    },
    {
      kind: "zero",
      actor: None,
      message_id: None,
      subject_id: None,
      subject_hard: false,
    },
    {
      kind: "readonly_connector_trace",
      actor: Some("a#1"),
      message_id: Some("c2"),
      subject_id: None,
      subject_hard: false,
    },
  ])
  assert_eq(@page_diff_cards.absorb_connector_stretch_start_mbt(stretch_entries, 3, 0), 2)
  let stretch_entries2 : FixedArray[@page_diff_cards.RawFoldClassifiedEntry] = FixedArray::from_array([
    { kind: "block", actor: Some("a#1"), message_id: Some("b0"), subject_id: None, subject_hard: false },
    { kind: "zero", actor: None, message_id: None, subject_id: None, subject_hard: false },
    { kind: "connector_call", actor: Some("a#1"), message_id: Some("c1"), subject_id: None, subject_hard: false },
    { kind: "readonly_connector_trace", actor: Some("a#1"), message_id: Some("c2"), subject_id: None, subject_hard: false },
  ])
  assert_eq(@page_diff_cards.absorb_connector_stretch_start_mbt(stretch_entries2, 3, 0), 1)
  assert_eq(@page_diff_cards.absorb_connector_stretch_start_mbt(stretch_entries, 0, 0), 0)
  assert_eq(@page_diff_cards.should_absorb_small_head_mbt(true, 4, 0, 10, 10, 15), true)
  assert_eq(@page_diff_cards.should_absorb_small_head_mbt(false, 4, 0, 10, 10, 15), false)
}

///|
test "norn_request_card parsers, presentation serialization, forms, and selection" {
  // Option shorthand helpers
  assert_true(@page_diff_cards.norn_option_strip_leading_mbt("   ") is None)
  for prefix in ["[推荐] A", "[RECOMMENDED] A", "推荐: A", "推荐：A", "recommended: A", "recommended：A"] {
    let l = @page_diff_cards.norn_option_strip_leading_mbt(prefix).unwrap()
    assert_eq(l.recommended, true)
    assert_eq(l.rest, "A")
  }
  let plain = @page_diff_cards.norn_option_strip_leading_mbt("Plain").unwrap()
  assert_eq(plain.recommended, false)

  let sp1 = @page_diff_cards.norn_option_split_parts_mbt("KeepOpen=保留 :: 说明", false)
  assert_eq(sp1.has_eq, true)
  assert_eq(sp1.value, "KeepOpen")
  assert_eq(sp1.label, "保留")
  assert_eq(sp1.description, Some("说明"))

  let sp2 = @page_diff_cards.norn_option_split_parts_mbt("Opt A | Tradeoff", true)
  assert_eq(sp2.has_eq, false)
  assert_eq(sp2.description, Some("Tradeoff"))

  let sp3 = @page_diff_cards.norn_option_split_parts_mbt("bad-key=val", false)
  assert_eq(sp3.has_eq, false)

  let fin = @page_diff_cards.norn_option_finalize_mbt(
    "High(why)",
    "High(why)",
    false,
    None,
    false,
    true,
    "High(why)",
  ).unwrap()
  assert_eq(fin.recommended, true)
  assert_eq(fin.takes_words, true)
  assert_true(
    @page_diff_cards.norn_option_finalize_mbt("", "", false, None, false, false, "") is None,
  )
  let long_str = "x".repeat(250)
  let fin_long = @page_diff_cards.norn_option_finalize_mbt(
    long_str,
    long_str,
    true,
    None,
    false,
    false,
    "",
  ).unwrap()
  assert_eq(fin_long.value.length(), 200)

  // Presentation normalize, serialize, parse
  assert_true(@page_diff_cards.normalize_norn_card_presentation_json_mbt("") is None)
  assert_true(@page_diff_cards.normalize_norn_card_presentation_json_mbt("bad") is None)
  assert_true(@page_diff_cards.normalize_norn_card_presentation_json_mbt("{\"v\":123}") is None)
  assert_true(@page_diff_cards.normalize_norn_card_presentation_json_mbt("{\"v\":{}}") is None)

  let pres_env =
    #|{"v":{"header":"方向","selectionMode":"single","allowOther":false,"richOptions":[{"value":"A","preview":"```md\nhi\n```","recommended":true,"takesWords":true},123,{}],"questions":[{"label":"Q1","header":"H1","selectionMode":"multiple","options":[{"label":"L1"}]},{"label":"Q2","options":[]},{}],"harnessBridge":{"requestKey":"rk-1","harness":"claude","source":"ask","cardMessageId":"m-1","instanceId":"i-1"},"suggestions":["Yes","",123]}}
  let ser = @page_diff_cards.serialize_norn_card_presentation_json_mbt(pres_env).unwrap()
  assert_true(ser.has_prefix("// @xmatrix-card "))
  let parsed_pres = @page_diff_cards.parse_norn_card_presentation_mbt(
    "\n// comment\n" + ser + "\nask(@u, \"q\")",
  )
  assert_true(parsed_pres is Some(_))
  assert_true(@page_diff_cards.parse_norn_card_presentation_mbt("ask(@u, \"q\")") is None)
  assert_true(@page_diff_cards.parse_norn_card_presentation_mbt("// @xmatrix-card bad-json") is None)
  assert_true(@page_diff_cards.parse_norn_card_presentation_mbt("// @xmatrix-card []") is None)
  assert_true(@page_diff_cards.parse_norn_card_presentation_mbt("// @xmatrix-card {}") is None)
  let huge_preview = "a".repeat(20000)
  assert_true(
    @page_diff_cards.serialize_norn_card_presentation_json_mbt(
      "{\"v\":{\"suggestions\":[" +
      "\"x\".repeat" +
      "]}}",
    ) is None,
  )
  let over_size = "{\"v\":{\"richOptions\":[{\"value\":\"a\",\"preview\":\"" +
    "x".repeat(4100) +
    "\"},{\"value\":\"b\",\"preview\":\"" +
    "y".repeat(4100) +
    "\"},{\"value\":\"c\",\"preview\":\"" +
    "z".repeat(4100) +
    "\"},{\"value\":\"d\",\"preview\":\"" +
    "w".repeat(4100) +
    "\"},{\"value\":\"e\",\"preview\":\"" +
    "v".repeat(4100) +
    "\"}]}}"
  assert_true(@page_diff_cards.serialize_norn_card_presentation_json_mbt(over_size) is None)
  assert_true(huge_preview.length() > 16384)

  // Resolution parser
  assert_true(@page_diff_cards.parse_norn_request_resolution_json_mbt("{\"v\":{\"status\":\"bad\",\"actorKind\":\"person\",\"actorLabel\":\"D\"}}") is None)
  assert_true(@page_diff_cards.parse_norn_request_resolution_json_mbt("{\"v\":{\"status\":\"answered\",\"actorKind\":\"bad\",\"actorLabel\":\"D\"}}") is None)
  assert_true(@page_diff_cards.parse_norn_request_resolution_json_mbt("{\"v\":{\"status\":\"answered\",\"actorKind\":\"system\",\"actorLabel\":\"\"}}") is None)
  let res_json =
    #|{"v":{"status":"delegated","actorKind":"system","actorLabel":"Sys","actorId":"s1","selectedValues":["A",""],"text":"T","delegatedBy":"@D","delegatedTo":"@C","answerMessageId":"m1","otherwise":"No","revised":true,"previousText":"Old","formAnswers":{"q1":["a",123],"q2":[],"q3":"bad"},"at":"2026-01-01T00:00:00Z"}}
  assert_true(@page_diff_cards.parse_norn_request_resolution_json_mbt(res_json) is Some(_))
  for st in ["answered", "refused", "broke", "no_reply", "cancelled", "revoked", "given_back"] {
    let j = "{\"v\":{\"status\":\"" + st + "\",\"actorKind\":\"agent\",\"actorLabel\":\"bot\"}}"
    assert_true(@page_diff_cards.parse_norn_request_resolution_json_mbt(j) is Some(_))
  }

  // Card metadata parser
  assert_true(@page_diff_cards.parse_norn_request_card_metadata_json_mbt("{\"v\":{}}") is None)
  assert_true(
    @page_diff_cards.parse_norn_request_card_metadata_json_mbt(
      "{\"v\":{\"nornRequest\":{\"ref\":\"r1\",\"verb\":\"ask\",\"holder\":\"@D\",\"holderKind\":\"person\",\"text\":\"hi\"}}}",
    ) is None,
  )
  let card_json =
    #|{"v":{"nornRequest":{"ref":"r1","verb":"choose","holder":"@D","holderUserId":"u1","holderInstanceId":"c:1","text":"Pick?","about":"ab","context":"ctx","options":["A",42],"by":"2026","asker":"@c:1","otherwise":"A","delegatedBy":"@x","header":"H"}}}
  assert_true(@page_diff_cards.parse_norn_request_card_metadata_json_mbt(card_json) is Some(_))
  let agent_card_json =
    #|{"v":{"nornRequest":{"ref":"r2","verb":"ask","holder":"@c:1","text":"Q?"}}}
  assert_true(@page_diff_cards.parse_norn_request_card_metadata_json_mbt(agent_card_json) is Some(_))

  // Form answers plan & selection inference
  let q1 : @page_diff_cards.RawNornFormQuestionKey = {
    id: "q1",
    label: "Env?",
    header: "Env",
    is_multiple: false,
  }
  let q2 : @page_diff_cards.RawNornFormQuestionKey = {
    id: "q2",
    label: "Pkgs?",
    header: "Pkgs",
    is_multiple: true,
  }
  let p_exp = @page_diff_cards.norn_form_answers_plan_mbt(
    "",
    FixedArray::from_array([q1, q2]),
    FixedArray::from_array(["q1"]),
    FixedArray::from_array([FixedArray::from_array([" prod ", ""])]),
  )
  assert_eq(p_exp.length(), 1)
  assert_eq(p_exp[0].values[0], "prod")

  assert_eq(
    @page_diff_cards.norn_form_answers_plan_mbt(
      "  ",
      FixedArray::from_array([q1]),
      FixedArray::from_array([]),
      FixedArray::from_array([]),
    ).length(),
    0,
  )
  let p_single = @page_diff_cards.norn_form_answers_plan_mbt(
    "beta",
    FixedArray::from_array([q1]),
    FixedArray::from_array([]),
    FixedArray::from_array([]),
  )
  assert_eq(p_single[0].values[0], "beta")
  let p_single_m = @page_diff_cards.norn_form_answers_plan_mbt(
    "a, b",
    FixedArray::from_array([q2]),
    FixedArray::from_array([]),
    FixedArray::from_array([]),
  )
  assert_eq(p_single_m[0].needs_multi_split, true)
  let p_multi = @page_diff_cards.norn_form_answers_plan_mbt(
    "\nno-colon\nEnv: prod\nPkgs: hub, web\nUnknown: x\nEnv: \n",
    FixedArray::from_array([q1, q2]),
    FixedArray::from_array([]),
    FixedArray::from_array([]),
  )
  assert_eq(p_multi.length(), 2)
  let p_fallback = @page_diff_cards.norn_form_answers_plan_mbt(
    "just free text",
    FixedArray::from_array([q1, q2]),
    FixedArray::from_array([]),
    FixedArray::from_array([]),
  )
  assert_eq(p_fallback.length(), 1)
  assert_eq(p_fallback[0].question_id, "q1")

  let ov = FixedArray::from_array(["A", "High(why)"])
  let ol = FixedArray::from_array(["Alpha", "High(why)"])
  assert_eq(@page_diff_cards.norn_infer_selected_single_mbt("", ov, ol), None)
  assert_eq(@page_diff_cards.norn_infer_selected_single_mbt("Alpha", ov, ol), Some("A"))
  assert_eq(
    @page_diff_cards.norn_infer_selected_single_mbt("High(\"x\")", ov, ol),
    Some("High(why)"),
  )
  assert_eq(@page_diff_cards.norn_infer_selected_single_mbt("low(\"x\")", ov, ol), None)
  let mp = @page_diff_cards.norn_match_selected_parts_mbt(
    FixedArray::from_array(["Alpha", "A", "Missing"]),
    ov,
    ol,
  )
  assert_eq(mp.length(), 1)
  assert_eq(mp[0], "A")
}

///|
test "channel_inline_comment block format, requests, resolvers, and crystallize" {
  // Sanitize quote
  assert_eq(
    @page_diff_cards.sanitize_inline_comment_quote_mbt("  a ``b``\n\tc  "),
    "a 'b' c",
  )
  let long_q = @page_diff_cards.sanitize_inline_comment_quote_mbt("x".repeat(300))
  assert_eq(long_q.length(), 240)

  // Block parse / format / update
  assert_true(@page_diff_cards.parse_inline_comment_block_mbt("plain") is None)
  assert_true(@page_diff_cards.parse_inline_comment_block_mbt("```comment") is None)
  assert_true(@page_diff_cards.parse_inline_comment_block_mbt("```comment\ntarget: m1\n") is None)
  assert_true(@page_diff_cards.parse_inline_comment_block_mbt("```comment\nquote: q\n```") is None)
  let crlf_block = "```comment \r\ntarget: m1\r\nquote: hi\r\nrange: 2:8\r\nstatus: resolving\r\nignored\r\n```\r\n\r\nBody"
  let parsed = @page_diff_cards.parse_inline_comment_block_mbt(crlf_block).unwrap()
  assert_eq(parsed.target_message_id, "m1")
  assert_eq(parsed.has_range, true)
  assert_eq(parsed.range_start, 2)
  assert_eq(parsed.range_end, 8)
  assert_eq(parsed.status, "resolving")
  assert_eq(parsed.content, "Body")
  let bad_range = @page_diff_cards.parse_inline_comment_block_mbt("```comment\ntarget: m1\nrange: 9:3\n```").unwrap()
  assert_eq(bad_range.has_range, false)
  let bad_range2 = @page_diff_cards.parse_inline_comment_block_mbt("```comment\ntarget: m1\nrange: x:3\n```").unwrap()
  assert_eq(bad_range2.has_range, false)

  let fmt = @page_diff_cards.format_inline_comment_block_mbt("m1", "q", true, 1, 5, "resolved", "")
  assert_eq(@page_diff_cards.with_inline_comment_status_mbt("plain", "resolved"), "plain")
  let st_upd = @page_diff_cards.with_inline_comment_status_mbt(fmt, "open")
  assert_eq(@page_diff_cards.parse_inline_comment_block_mbt(st_upd).unwrap().status, "open")
  assert_eq(@page_diff_cards.with_inline_comment_anchor_mbt("plain", true, "q2", false, 0, 0, false), "plain")
  let anc1 = @page_diff_cards.with_inline_comment_anchor_mbt(fmt, true, "new q", false, 0, 0, true)
  let p_anc1 = @page_diff_cards.parse_inline_comment_block_mbt(anc1).unwrap()
  assert_eq(p_anc1.quote, "new q")
  assert_eq(p_anc1.has_range, false)
  let anc2 = @page_diff_cards.with_inline_comment_anchor_mbt(anc1, false, "", true, 10, 20, false)
  assert_eq(@page_diff_cards.parse_inline_comment_block_mbt(anc2).unwrap().range_start, 10)

  // Reply order prep
  let o1 = @page_diff_cards.prepare_comment_reply_order_mbt("a", false, true, 2.0, true, 100.0, "b", true, true, 1.0, false, 0.0)
  assert_eq(o1.a_has_seq, true)
  assert_eq(o1.b_has_seq, false)
  assert_eq(o1.id_cmp, -1)
  let o2 = @page_diff_cards.prepare_comment_reply_order_mbt("b", false, false, 0.0, false, 0.0, "a", false, true, 3.0, true, 200.0)
  assert_eq(o2.id_cmp, 1)
  let o3 = @page_diff_cards.prepare_comment_reply_order_mbt("x", false, false, 0.0, false, 0.0, "x", false, false, 0.0, false, 0.0)
  assert_eq(o3.id_cmp, 0)

  // Request parsers
  let create_ok =
    #|{"v":{"targetMessageId":"m1","quote":"q","contextBefore":"pre","contextAfter":"post","body":"note","launch":false,"wait":true,"finalForExecutionId":"e1"}}
  assert_true(@page_diff_cards.parse_channel_inline_comment_create_request_json_mbt(create_ok) is Some(_))
  assert_true(@page_diff_cards.parse_channel_inline_comment_create_request_json_mbt("{\"v\":{\"quote\":\"   \",\"body\":\"x\"}}") is None)
  assert_true(@page_diff_cards.parse_channel_inline_comment_create_request_json_mbt("{\"v\":{\"quote\":\"q\",\"body\":\"x\",\"launch\":\"bad\"}}") is None)
  assert_true(@page_diff_cards.parse_channel_inline_comment_create_request_json_mbt("{\"v\":{\"quote\":\"q\",\"body\":\"x\",\"wait\":1}}") is None)
  assert_true(@page_diff_cards.parse_channel_inline_comment_create_request_json_mbt("{\"v\":{\"quote\":\"q\",\"body\":\"x\",\"contextBefore\":1}}") is None)
  assert_true(@page_diff_cards.parse_channel_inline_comment_create_request_json_mbt("{\"v\":{\"quote\":\"q\",\"body\":\"x\",\"contextAfter\":1}}") is None)
  assert_true(@page_diff_cards.parse_channel_inline_comment_create_request_json_mbt("{\"v\":{\"quote\":\"q\",\"body\":\"x\",\"targetMessageId\":1}}") is None)
  assert_true(@page_diff_cards.parse_channel_inline_comment_reply_request_json_mbt("{\"v\":{\"body\":\"ok\",\"launch\":true,\"wait\":false}}") is Some(_))
  assert_true(@page_diff_cards.parse_channel_inline_comment_reply_request_json_mbt("{\"v\":{\"body\":\"\"}}") is None)
  assert_true(@page_diff_cards.parse_channel_inline_comment_update_request_json_mbt("{\"v\":{\"status\":\"resolving\",\"note\":\"n\",\"finalForExecutionId\":\"f\"}}") is Some(_))
  assert_true(@page_diff_cards.parse_channel_inline_comment_update_request_json_mbt("{\"v\":{\"status\":\"bad\"}}") is None)
  assert_true(@page_diff_cards.parse_channel_inline_comment_update_request_json_mbt("{\"v\":{\"status\":\"open\",\"note\":1}}") is None)
  assert_true(@page_diff_cards.parse_channel_inline_comment_update_request_json_mbt("{\"v\":{\"status\":\"open\",\"finalForExecutionId\":1}}") is None)

  // Resolver selection
  let cands : FixedArray[@page_diff_cards.RawResolverCandidate] = FixedArray::from_array([
    {
      id: "i1",
      label: "claude:1",
      agent_name: "claude",
      status: "resting",
      is_addressable: true,
      is_live: false,
    },
    {
      id: "i2",
      label: "",
      agent_name: "codex",
      status: "busy",
      is_addressable: true,
      is_live: true,
    },
    {
      id: "i3",
      label: "gemini:1",
      agent_name: "gemini",
      status: "online",
      is_addressable: true,
      is_live: true,
    },
  ])
  assert_eq(
    @page_diff_cards.select_comment_resolver_agent_mbt(
      cands,
      FixedArray::from_array([
        { sender_kind: "agent", sender_instance_id: "", author: "CODEX" },
      ]),
      false,
      "",
      "",
      "",
      "",
    ),
    Some("codex"),
  )
  assert_eq(
    @page_diff_cards.select_comment_resolver_agent_mbt(
      cands,
      FixedArray::from_array([]),
      true,
      "agent",
      "i1",
      "",
      "",
    ),
    Some("claude:1"),
  )
  assert_eq(
    @page_diff_cards.select_comment_resolver_agent_mbt(
      cands,
      FixedArray::from_array([]),
      false,
      "",
      "",
      "",
      "i3",
    ),
    Some("codex"),
  )
  assert_eq(
    @page_diff_cards.select_comment_resolver_agent_mbt(
      FixedArray::from_array([cands[0]]),
      FixedArray::from_array([]),
      false,
      "",
      "",
      "",
      "",
    ),
    Some("claude:1"),
  )
  assert_eq(
    @page_diff_cards.select_page_discussion_resolver_mbt(
      FixedArray::from_array([]),
      FixedArray::from_array([
        { name: "busyBot", status: "busy", is_live: true },
        { name: "idleBot", status: "idle", is_live: true },
      ]),
      "",
    ),
    Some("idleBot"),
  )
  assert_eq(
    @page_diff_cards.select_page_discussion_resolver_mbt(
      FixedArray::from_array([]),
      FixedArray::from_array([
        { name: "busyBot", status: "busy", is_live: true },
      ]),
      "",
    ),
    Some("busyBot"),
  )
  assert_eq(
    @page_diff_cards.select_page_discussion_resolver_mbt(
      FixedArray::from_array([]),
      FixedArray::from_array([
        { name: "offBot", status: "offline", is_live: false },
      ]),
      "",
    ),
    None,
  )

  // Format resolve messages
  assert_true(
    @page_diff_cards.format_channel_comment_resolve_message_mbt("c1", "", "", "＠claude:1", "").has_prefix(
      "@claude:1",
    ),
  )
  assert_true(
    @page_diff_cards.format_page_comment_resolve_message_mbt(
      "P1",
      "sec",
      "q",
      "cm1",
      "body",
      FixedArray::from_array(["Alice"]),
      FixedArray::from_array(["Agreed"]),
      "",
      "extra",
    ).contains("原位回复"),
  )
  assert_true(
    @page_diff_cards.format_page_discussion_resolve_message_mbt("P1", "", "", "l1", "codex:1", "").contains(
      "page:p1",
    ),
  )

  // Crystallize target & request
  assert_eq(@page_diff_cards.classify_crystallize_target_mbt(false, "").mode, "auto_delegate")
  assert_eq(@page_diff_cards.classify_crystallize_target_mbt(true, "self").mode, "self_crystallize")
  let ca = @page_diff_cards.classify_crystallize_target_mbt(true, "@auto")
  assert_eq(ca.mode, "explicit_target")
  assert_eq(ca.is_auto, true)
  assert_eq(@page_diff_cards.classify_crystallize_target_mbt(true, "bad target").ok, false)
  assert_eq(@page_diff_cards.parse_crystallize_request_json_mbt("{\"v\":null}", false, false), Some("{}"))
  assert_true(@page_diff_cards.parse_crystallize_request_json_mbt("{\"v\":{\"to\":\"self\"}}", true, false) is None)
  assert_true(@page_diff_cards.parse_crystallize_request_json_mbt("{\"v\":{\"to\":\"@a:1\",\"channelId\":\"ch1\",\"note\":\"n\"}}", false, true) is Some(_))
  assert_true(@page_diff_cards.parse_crystallize_request_json_mbt("{\"v\":{\"channelId\":123}}", false, true) is None)
}

///|
test "page_markdown headings, blocks, merges, glimpses, refs, media, and corruption" {
  // Fences & titles & headings
  let md = "Lead\n\nTitle\n=====\n\nSub\n---\n\n> not setext\n---\n\n- item\n---\n\n1. ord\n---\n\n    code\n---\n\n\ttab\n---\n\n***\n---\n\n```js\n# fake\n```\n\n~~~md\n## fake2\n~~~\n\n```bad`tick\n# Real\n##\n"
  let blocks = @page_diff_cards.page_blocks_mbt(md)
  assert_true(blocks.length() >= 4)
  assert_eq(@page_diff_cards.page_heading_slug_mbt("<b>Éclair & Café!</b>"), "éclair--café")
  assert_true(@page_diff_cards.page_heading_slug_mbt("a".repeat(220)).length() == 180)
  assert_true(@page_diff_cards.page_title_line_mbt("no title") is None)
  assert_eq(@page_diff_cards.page_title_line_mbt("#\n").unwrap().title, "")
  assert_eq(@page_diff_cards.page_title_line_mbt("#   Hello \t\r\n").unwrap().title, "Hello")
  assert_eq(@page_diff_cards.sanitize_page_title_mbt("  Hi  ", "  Hi  "), Some("Hi"))
  assert_eq(@page_diff_cards.sanitize_page_title_mbt("![a](b)  Hi  There ", "  Hi  There "), Some("Hi There"))
  assert_eq(@page_diff_cards.sanitize_page_title_mbt("   ", "   "), None)

  // Outline, section, replace, blockAt, changed, removed
  let outline = @page_diff_cards.page_outline_mbt("# A\n😀\n## B\nx\n")
  assert_eq(outline.length(), 2)
  assert_true(@page_diff_cards.page_section_mbt("# A\n", "missing") is None)
  assert_eq(
    @page_diff_cards.replace_page_section_at_mbt("# A\nbody\n# B\n", 0, 9, 8, "# A\nnew"),
    "# A\nnew\n# B\n",
  )
  assert_eq(
    @page_diff_cards.replace_page_section_at_mbt("# A\nbody# B\n", 0, 8, 8, "# A\nnew"),
    "# A\nnew\n# B\n",
  )
  assert_eq(
    @page_diff_cards.replace_page_section_at_mbt("# A\nbody", 0, 8, 8, "# A\nnew"),
    "# A\nnew",
  )
  assert_eq(@page_diff_cards.page_block_at_mbt("# A\nhi\n## B\n", 4), "a")
  assert_eq(@page_diff_cards.page_changed_blocks_mbt("# A\nx\n", "# A\ny\n# B\nz\n").length(), 2)
  assert_eq(@page_diff_cards.page_removed_sections_mbt("# A\n## B\n", "# A\n").length(), 1)

  // Merges: text, words, converging (including monotonic edge cases & unbalanced fences)
  assert_eq(@page_diff_cards.merge_page_text_mbt("a\n", "b\n", "b\n").ok, true)
  assert_eq(@page_diff_cards.merge_page_text_mbt("a\n", "a\n", "c\n").text, "c\n")
  assert_eq(@page_diff_cards.merge_page_text_mbt("a\n", "b\n", "c\n").ok, false)
  assert_eq(@page_diff_cards.merge_page_words_mbt("a b\n", "x a b\n", "a b y\n", 0).text, "x a b y\n")
  assert_eq(@page_diff_cards.merge_page_words_mbt("a b\n", "a c\n", "a d\n", 2).text, "a d\n")
  assert_eq(@page_diff_cards.merge_page_words_mbt("prefix end\n", "mid end\n", "extra prefix end\n", 1).text, "extra mid end\n")
  assert_eq(@page_diff_cards.merge_page_words_mbt("abcd\n", "bcd\n", "cd\n", 0).text, "cd\n")
  assert_eq(@page_diff_cards.merge_page_words_mbt("abcd\n", "cd\n", "bcd\n", 0).text, "cd\n")
  assert_eq(@page_diff_cards.merge_page_words_mbt("abcd\n", "abc\n", "ab\n", 0).text, "ab\n")
  assert_eq(@page_diff_cards.merge_page_words_mbt("abcd\n", "ab\n", "abc\n", 0).text, "ab\n")
  assert_eq(@page_diff_cards.merge_page_words_mbt("head\n", "head a b c\n", "head a y b c\n", 0).text, "head a y b c\n")
  assert_eq(@page_diff_cards.merge_page_words_mbt("head\n", "head a y b c\n", "head a b c\n", 0).text, "head a y b c\n")
  let conv_fence = @page_diff_cards.merge_page_converging_mbt(
    "```ts\nlet x = 1;\n```\n",
    "```ts\nlet x = 2;\n```\n",
    "let y = 3;\n",
    true,
  )
  assert_true(conv_fence.text.length() > 0)

  // Line diff, gist, edit window, topics, glimpses
  let ldiff = @page_diff_cards.page_line_diff_mbt("a\nb\n", "a\nc\n")
  assert_eq(ldiff.length(), 3)
  let gist = @page_diff_cards.page_change_gist_mbt("| A | B |\n", "| A | B |\n| :---: | ---: |\n| 1 | 2 |\n")
  assert_eq(gist.gist, Some("1 · 2"))
  let gist_list = @page_diff_cards.page_change_gist_mbt("", "- [x] **Done** `<a>` [link](u) <span>x</span> __u__ ~~s~~\n")
  assert_eq(gist_list.gist, Some("Done <a> link x u s"))
  let gist_ord = @page_diff_cards.page_change_gist_mbt("", "1) item\n")
  assert_eq(gist_ord.gist, Some("item"))
  let win = @page_diff_cards.page_edit_window_mbt(
    FixedArray::from_array(["a", "b", "c"]),
    FixedArray::from_array(["a", "x", "c"]),
  )
  assert_eq(win.prefix, 1)
  assert_eq(win.suffix, 1)
  assert_eq(@page_diff_cards.lead_topic_mbt("Frontend (M2): details"), "Frontend")
  assert_eq(@page_diff_cards.lead_topic_mbt("no colon here"), "")
  assert_eq(@page_diff_cards.topics_alike_mbt("alpha beta gamma", "alpha beta delta"), true)
  assert_eq(@page_diff_cards.topics_alike_mbt("", "abc"), false)
  let gl = @page_diff_cards.page_edit_glimpses_mbt(
    "## S\n\n---\n\nAlpha one two three four.\n",
    "## S\n\n---\n\nAlpha one TWO three four.\n\nNew line.\n",
  )
  assert_eq(gl.length(), 2)
  let gl_over = @page_diff_cards.page_edit_glimpses_mbt("a ".repeat(700), "b ".repeat(700))
  assert_true(gl_over.length() >= 1)

  // Page refs & spans
  let uuid = "0b7c2a1e-4f3d-4c2b-9a8e-1d2c3b4a5f6e"
  assert_eq(@page_diff_cards.page_references_in_mbt("?page=" + uuid + " &page=" + uuid + " page:" + uuid).length(), 1)
  assert_eq(@page_diff_cards.page_reference_token_mbt("ABC", "sec"), "page:abc#sec")
  assert_eq(@page_diff_cards.page_reference_token_mbt("ABC", ""), "page:abc")
  let spans = @page_diff_cards.page_reference_spans_mbt("see page:" + uuid + "#intro (r12) end")
  assert_eq(spans.length(), 1)
  assert_eq(spans[0].block_id, Some("intro"))
  assert_eq(spans[0].revision, 12)

  // GitHub file refs
  assert_true(
    @page_diff_cards.validate_github_file_ref_mbt("org", "repo", FixedArray::from_array(["a", "b.md"]), Some("main")) is Some(_),
  )
  assert_true(
    @page_diff_cards.validate_github_file_ref_mbt("-bad", "repo", FixedArray::from_array(["a"]), None) is None,
  )
  assert_true(
    @page_diff_cards.validate_github_file_ref_mbt("org", "..", FixedArray::from_array(["a"]), None) is None,
  )
  assert_true(
    @page_diff_cards.validate_github_file_ref_mbt("org", "repo", FixedArray::from_array([]), None) is None,
  )
  assert_true(
    @page_diff_cards.validate_github_file_ref_mbt("org", "repo", FixedArray::from_array([".."]), None) is None,
  )
  assert_true(
    @page_diff_cards.validate_github_file_ref_mbt("org", "repo", FixedArray::from_array(["a\u0001b"]), None) is None,
  )
  assert_true(
    @page_diff_cards.validate_github_file_ref_mbt("org", "repo", FixedArray::from_array(["a"]), Some("a/../b")) is None,
  )
  let gh_links = @page_diff_cards.extract_github_file_raw_links_mbt(
    "[a](xmatrix:github-file/o/r/f.md \"t\") `[b](xmatrix:github-file/o/r/c.md)`",
  )
  assert_eq(gh_links.length(), 1)

  // Media / file refs & duplication detection
  let h = "a".repeat(64)
  assert_eq(@page_diff_cards.is_sha256_hex_mbt(h), true)
  assert_eq(@page_diff_cards.is_sha256_hex_mbt("short"), false)
  assert_true(@page_diff_cards.parse_hash_dot_ext_mbt(h + ".png") is Some(_))
  assert_true(@page_diff_cards.parse_hash_dot_ext_mbt("bad.png") is None)
  for ext in ["pdf", "txt", "md", "csv", "json", "zip", "mp3", "m4a", "aac", "wav", "flac", "ogg", "weba", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "bin"] {
    assert_true(@page_diff_cards.page_file_entry_mbt(h + "." + ext) is Some(_))
  }
  assert_true(@page_diff_cards.page_file_entry_mbt(h + ".exe") is None)
  assert_eq(
    @page_diff_cards.page_file_reference_mbt("xmatrix:page-file/", h, "application/pdf", "doc.pdf", ""),
    Some("xmatrix:page-file/" + h + ".pdf"),
  )
  assert_eq(
    @page_diff_cards.page_file_reference_mbt("xmatrix:page-file/", h, "text/plain; charset=utf-8", "", ""),
    Some("xmatrix:page-file/" + h + ".txt"),
  )
  assert_eq(
    @page_diff_cards.page_file_reference_mbt("xmatrix:page-file/", h, "application/x-unknown", "", "zip"),
    Some("xmatrix:page-file/" + h + ".zip"),
  )
  assert_eq(
    @page_diff_cards.page_file_reference_mbt("xmatrix:page-file/", h, "application/x-unknown", "", ""),
    Some("xmatrix:page-file/" + h + ".bin"),
  )
  assert_eq(@page_diff_cards.page_file_reference_mbt("xmatrix:page-file/", "bad", "text/plain", "", ""), None)
  for mime in [
    "application/pdf", "text/markdown", "text/csv", "application/json",
    "application/zip", "audio/mpeg", "audio/mp4", "audio/aac", "audio/wav",
    "audio/flac", "audio/ogg", "audio/webm", "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/octet-stream",
  ] {
    assert_true(@page_diff_cards.page_file_reference_mbt("xmatrix:page-file/", h, mime, "", "") is Some(_))
  }
  assert_eq(
    @page_diff_cards.extract_scheme_hash_files_mbt("xmatrix:page-file/" + h + ".pdf xmatrix:page-file/" + h + ".pdf", "xmatrix:page-file/").length(),
    1,
  )
  assert_eq(@page_diff_cards.is_duplicated_full_page_corruption_mbt("short", "short\nshort"), false)
}

///|
test "page_json_diff plain text, word merge, alignment, sections, and rich diff" {
  // Plain text
  let node_j =
    #|{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Keep "},{"type":"text","text":"Old","marks":[{"type":"deleted"}]},{"type":"text","text":" ","diffSeparator":true},{"type":"hard_break"},{"type":"markdown_inline","attrs":{"source":"$x$"}}]},{"type":"paragraph","attrs":{"change":"removed"},"content":[{"type":"text","text":"Gone"}]}]}
  assert_eq(@page_diff_cards.page_diff_node_plain_text_json_mbt(node_j, false), "Keep  $x$")
  assert_eq(@page_diff_cards.page_diff_node_plain_text_json_mbt(node_j, true), "Keep Old $x$\nGone")
  assert_eq(@page_diff_cards.page_diff_node_plain_text_json_mbt("invalid", false), "")

  // Key diff, shared words, align
  let hunks = @page_diff_cards.diff_key_indices_mbt(
    FixedArray::from_array(["a", "b", "c"]),
    FixedArray::from_array(["a", "x", "c"]),
  )
  assert_eq(hunks.length(), 1)
  let tr1 = "{\"type\":\"table_row\",\"content\":[{\"type\":\"table_cell\",\"content\":[{\"type\":\"text\",\"text\":\"K1\"}]}]}"
  let tr2 = "{\"type\":\"table_row\",\"content\":[{\"type\":\"table_cell\",\"content\":[{\"type\":\"text\",\"text\":\"K1\"}]}]}"
  assert_eq(@page_diff_cards.shared_words_stats_json_mbt(tr1, tr2).is_matching_table_row, true)
  assert_eq(@page_diff_cards.shared_words_stats_json_mbt("bad", tr2).shared, 0)
  let aligned = @page_diff_cards.align_from_scores_mbt(
    2,
    2,
    FixedArray::from_array([0.0, 0.8, 0.9, 0.0]),
  )
  assert_eq(aligned.length(), 1)
  assert_eq(@page_diff_cards.align_from_scores_mbt(0, 2, FixedArray::from_array([])).length(), 0)

  // Word merge prepare + finalize
  let p1 = "{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"Ship the old relay next week\"},{\"type\":\"image\",\"attrs\":{\"src\":\"a\"}}]}"
  let p2 = "{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"Ship the new relay this week\"},{\"type\":\"image\",\"attrs\":{\"src\":\"a\"}}]}"
  let prep = @page_diff_cards.prepare_word_merge_json_mbt(p1, p2)
  assert_true(prep.old_middle_len > 0)
  assert_true(prep.span_is_kept.length() >= 3)
  let fin = @page_diff_cards.finalize_word_merge_json_mbt(
    p1,
    p2,
    FixedArray::from_array([2]),
    FixedArray::from_array([true]),
  )
  assert_true(fin is Some(_))
  assert_true(@page_diff_cards.prepare_word_merge_json_mbt("bad", p2).old_middle_len == 0)
  assert_true(@page_diff_cards.finalize_word_merge_json_mbt("bad", p2, FixedArray::from_array([]), FixedArray::from_array([])) is None)
  let p_diff = "{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"Completely unrelated sentence alpha beta\"}]}"
  assert_true(
    @page_diff_cards.finalize_word_merge_json_mbt(
      p1,
      p_diff,
      FixedArray::from_array([]),
      FixedArray::from_array([]),
    ) is None,
  )

  // Extract diff sections
  let content_j =
    #|[{"type":"heading","attrs":{"level":1},"content":[{"type":"text","text":"Intro"}]},{"type":"paragraph","attrs":{"change":"edited"},"content":[{"type":"text","text":"Hi","marks":[{"type":"inserted"}]}]}]
  let secs = @page_diff_cards.extract_diff_sections_json_mbt(content_j)
  assert_eq(secs.length(), 1)
  assert_eq(secs[0].title, "Intro")
  assert_eq(@page_diff_cards.extract_diff_sections_json_mbt("bad").length(), 0)

  // Rich diff extraction & reconciliation (headings, removed+added list, table, cross-hunk rewrite)
  let diff_doc =
    #|{"type":"doc","content":[{"type":"heading","attrs":{"level":1,"change":"edited"},"content":[{"type":"text","text":"Title"}]},{"type":"heading","attrs":{"level":2,"change":"removed"},"content":[{"type":"text","text":"OldSec"}]},{"type":"heading","attrs":{"level":2,"change":"added"},"content":[{"type":"text","text":"NewSec"}]},{"type":"heading","attrs":{"level":2,"change":"added"},"content":[{"type":"text","text":"EmptyAdded"}]},{"type":"heading","attrs":{"level":2,"change":"removed"},"content":[{"type":"text","text":"GoneSec"}]},{"type":"bullet_list","attrs":{"change":"removed"},"content":[{"type":"list_item","content":[{"type":"paragraph","content":[{"type":"text","text":"Topic A: first detail one two three four five"}]}]}]},{"type":"bullet_list","attrs":{"change":"added"},"content":[{"type":"list_item","content":[{"type":"paragraph","content":[{"type":"text","text":"Topic A: updated detail one two three four five"}]}]}]},{"type":"table","attrs":{"change":"added"},"content":[{"type":"table_row","content":[{"type":"table_cell","content":[{"type":"text","text":"X"}]}]}]},{"type":"paragraph","attrs":{"change":"removed"},"content":[{"type":"text","text":"Section topic: alpha beta gamma delta epsilon zeta eta theta"}]},{"type":"paragraph","attrs":{"change":"edited"},"content":[{"type":"text","text":"Middle"}]},{"type":"paragraph","attrs":{"change":"added"},"content":[{"type":"text","text":"Section topic: alpha beta gamma delta epsilon zeta changed"}]}]}
  let plan = @page_diff_cards.extract_rich_diff_raw_json_mbt(
    diff_doc,
    "# Title\n## OldSec\n## GoneSec\n",
    "# Title\n## NewSec\n## EmptyAdded\n",
  )
  assert_true(plan.plan_json.length() > 2)
  let fin_no_pair = @page_diff_cards.finish_rich_diff_reconcile_json_mbt(plan.plan_json, false)
  assert_eq(fin_no_pair, plan.plan_json)
  let fin_paired = @page_diff_cards.finish_rich_diff_reconcile_json_mbt(plan.plan_json, true)
  assert_true(fin_paired.contains("replacedDoc"))
  assert_eq(@page_diff_cards.finish_rich_diff_reconcile_json_mbt("bad", true), "bad")
}

///|
test "page_markdown deep coverage: island coalescing, duplication, huge merges, and edge lines" {
  // Island coalescing with bridge, common boundary spaces, stop punctuation, pure-ws bridge, removed-only & added-only bridges
  let gl1 = @page_diff_cards.page_edit_glimpses_mbt(
    "## 进度\n\n前端正式进入单一文档合一。\n",
    "## 进度\n\n前端正在推进单一文档合一。\n",
  )
  assert_eq(gl1.length(), 1)
  // Pure-whitespace bridge between paired edits & common boundary spaces
  let gl2 = @page_diff_cards.page_edit_glimpses_mbt(
    "keep alpha beta gamma delta end\n",
    "keep ALPHA BETA gamma delta end\n",
  )
  assert_eq(gl2.length(), 1)
  // Bridge blocked by stop punctuation
  let gl3 = @page_diff_cards.page_edit_glimpses_mbt(
    "alpha. beta gamma delta epsilon\n",
    "ALPHA. BETA gamma delta epsilon\n",
  )
  assert_eq(gl3.length(), 1)
  // Heavy rewrite -> replaced_text, plus cross-hunk reorder & exact move suppression
  let gl4 = @page_diff_cards.page_edit_glimpses_mbt(
    "## S\n\n- 界面与壳层：左侧上 Flow 下 Memory，详情抽屉已统一。\n- 中间不变段落。\n- 会话底座：共用 WarmSessionLruPool 缓存与热切机制。\n",
    "## S\n\n- 会话底座：共用 WarmSessionLruPool 缓存与热切机制。\n- 中间不变段落。\n- 界面与壳层：左侧上 Flow 下 Memory，详情抽屉与顶栏已统一。\n",
  )
  assert_eq(gl4.length(), 1)
  let gl5 = @page_diff_cards.page_edit_glimpses_mbt(
    "## E\n\n- **前端合一 M2（待推进）**：将 Memory 与 Flow 正文合并，直接承接异质活块（PR/CI 事实卡、Norn 审批卡）与协作者控制，并在两边统一具备跨段连续编辑、共写建议与活程序块。\n",
    "## E\n\n- **前端合一 M2 余项**：继续收敛剩余单侧能力——包括跨段连续编辑、活程序块与共写建议模式，以及在 Memory 承接协作者控制与异质活块（PR/CI 事实卡、Norn 审批卡）。\n",
  )
  assert_eq(gl5.length(), 1)
  assert_true(gl5[0].replaced_text is Some(_))

  // Removed-only & added-only island bridges + blockquote gist + heading-only / removal-only gist
  let gl_rm = @page_diff_cards.page_edit_glimpses_mbt(
    "one two a three four five six seven eight\n",
    "one a four five six seven eight\n",
  )
  assert_eq(gl_rm.length(), 1)
  let gl_add = @page_diff_cards.page_edit_glimpses_mbt(
    "one a four five six seven eight\n",
    "one two a three four five six seven eight\n",
  )
  assert_eq(gl_add.length(), 1)
  assert_eq(
    @page_diff_cards.page_change_gist_mbt("Lead\n", "Lead\n> > quoted *line*\n").gist,
    Some("quoted line"),
  )
  assert_eq(
    @page_diff_cards.page_change_gist_mbt("# A\nline\n", "# A\n").gist,
    None,
  )
  assert_eq(
    @page_diff_cards.page_change_gist_mbt("", "x".repeat(300)).gist.unwrap().length(),
    160,
  )
  // HTML comment & unclosed tag + unclosed backtick
  assert_eq(
    @page_diff_cards.page_change_gist_mbt("", "a <!-- c --> `unclosed <tag> b <unclosed\n").gist,
    Some("a unclosed b <unclosed"),
  )

  // Oversized word merge (>24000 chars and >4000 CJK tokens) + surrogate emoji + unbalanced fence prefer_ours=false
  let big_a = "word ".repeat(3000) + "\n"
  let big_o = "base ".repeat(3000) + "\n"
  let big_b = "other ".repeat(3000) + "\n"
  assert_eq(@page_diff_cards.merge_page_words_mbt(big_o, big_a, big_b, 1).text, big_a)
  assert_eq(@page_diff_cards.merge_page_words_mbt(big_o, big_a, big_b, 2).text, big_b)
  assert_eq(@page_diff_cards.merge_page_words_mbt(big_o, big_a, big_b, 0).ok, false)
  let cjk_a = "甲".repeat(1500) + "\n"
  let cjk_o = "乙".repeat(1500) + "\n"
  let cjk_b = "丙".repeat(1500) + "\n"
  assert_eq(@page_diff_cards.merge_page_words_mbt(cjk_o, cjk_a, cjk_b, 1).text, cjk_a)
  assert_eq(@page_diff_cards.merge_page_words_mbt(cjk_o, cjk_a, cjk_b, 2).text, cjk_b)
  assert_eq(@page_diff_cards.merge_page_words_mbt(cjk_o, cjk_a, cjk_b, 0).ok, false)
  // Surrogate pair prefix/suffix guard in common_prefix_len_3 / common_suffix_len_3
  let emo = @page_diff_cards.merge_page_converging_mbt("当前 😀 尾\n", "当前 🚀 尾\n", "当前 🔥 尾\n", false)
  assert_eq(emo.text, "当前 🔥 尾\n")
  // Balanced fence restoration when prefer_ours = false
  let fence_b = @page_diff_cards.merge_page_converging_mbt(
    "```ts\nconst x = 1;\n```\n",
    "```ts\nconst x = 2;\n```\n",
    "```ts\nconst x = 3;\n```\n",
    false,
  )
  assert_true(fence_b.text.length() > 0)
  // Anchored suffix insertion subseq
  assert_eq(
    @page_diff_cards.merge_page_words_mbt("tail\n", "a b tail\n", "x a y b tail\n", 0).text,
    "x a y b tail\n",
  )

  // Full-page duplication detection (>=2048 chars, >=8 unique lines, >=80% duplicated vs non-duplicated)
  let base_sb = StringBuilder()
  base_sb.write_string("# BigPage\n\n")
  for idx = 0; idx < 45; idx = idx + 1 {
    base_sb.write_string("- Unique record number ")
    base_sb.write_string(idx.to_string())
    base_sb.write_string(": detailed information about city and workspace setup.\n")
  }
  base_sb.write_string("- Duplicate line in base appears twice for coverage.\n")
  base_sb.write_string("- Duplicate line in base appears twice for coverage.\n")
  let big_base = base_sb.to_string()
  assert_eq(
    @page_diff_cards.is_duplicated_full_page_corruption_mbt(
      big_base,
      big_base + "\n" + big_base,
    ),
    true,
  )
  let fresh_sb = StringBuilder()
  fresh_sb.write_string(big_base)
  for idx = 0; idx < 60; idx = idx + 1 {
    fresh_sb.write_string("- Brand new addition line ")
    fresh_sb.write_string(idx.to_string())
    fresh_sb.write_string(": completely unrelated new prose content here.\n")
  }
  assert_eq(
    @page_diff_cards.is_duplicated_full_page_corruption_mbt(
      big_base,
      fresh_sb.to_string(),
    ),
    false,
  )
  // Few unique lines (< 8)
  let rep_base = ("- Same repeated long line over and over again here.\n").repeat(60)
  assert_eq(
    @page_diff_cards.is_duplicated_full_page_corruption_mbt(
      rep_base,
      rep_base + rep_base,
    ),
    false,
  )
}

///|
test "page_json_diff deep coverage: lists, tables, cells, rewrites, pruning, and moves" {
  // 1. Removed list + added list exercising internal j_merge_children, j_merge_pair (worded, table_row, table_cell replaced/edited/added/removed, code_block, leaf, list_item checked toggle, type mismatch), j_all_marked, j_related, j_merge_words_internal with bridge!
  let removed_added_lists =
    #|{"type":"doc","content":[{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Details"}]},{"type":"bullet_list","attrs":{"change":"removed"},"content":[{"type":"list_item","attrs":{"checked":false},"content":[{"type":"paragraph","content":[{"type":"text","text":"Keep old word a next b end"}]},{"type":"table","content":[{"type":"table_row","content":[{"type":"table_header","content":[{"type":"text","text":"K1"}]},{"type":"table_cell","content":[{"type":"text","text":"Completely different old cell text"}]},{"type":"table_cell","content":[{"type":"text","text":"Extra old cell"}]}]},{"type":"table_row","content":[{"type":"table_cell","content":[{"type":"text","text":"K2"}]},{"type":"table_cell","content":[{"type":"text","text":"Stay same cell"}]}]}]},{"type":"code_block","content":[{"type":"text","text":"old code"}]}]},{"type":"list_item","content":[{"type":"paragraph","content":[{"type":"text","text":"Only in old item"}]}]},{"type":"list_item","content":[{"type":"horizontal_rule"}]}]},{"type":"bullet_list","attrs":{"change":"added"},"content":[{"type":"list_item","attrs":{"checked":true},"content":[{"type":"paragraph","content":[{"type":"text","text":"Keep new word a this b end"}]},{"type":"table","content":[{"type":"table_row","content":[{"type":"table_header","content":[{"type":"text","text":"K1"}]},{"type":"table_cell","content":[{"type":"text","text":"Brand shiny replacement value"}]},{"type":"table_cell","content":[{"type":"text","text":"Extra old cell"}]},{"type":"table_cell","content":[{"type":"text","text":"Added cell"}]}]},{"type":"table_row","content":[{"type":"table_cell","content":[{"type":"text","text":"K2"}]},{"type":"table_cell","content":[{"type":"text","text":"Stay same cell"}]}]}]},{"type":"code_block","content":[{"type":"text","text":"new code"}]}]},{"type":"list_item","content":[{"type":"paragraph","content":[{"type":"text","text":"Only in new item"}]}]},{"type":"list_item","content":[{"type":"paragraph","content":[{"type":"text","text":"Changed from hr to para"}]}]}]}]}
  let plan1 = @page_diff_cards.extract_rich_diff_raw_json_mbt(
    removed_added_lists,
    "## Details\n",
    "## Details\n",
  )
  assert_true(plan1.plan_json.contains("Details"))

  // 2. Ordered list with: unchanged item, removed+added rewrite pair, standalone removed, contiguous added batch, aligned [removedP, addedP], nested unchanged list pruning
  let rich_lists_and_tables =
    #|{"type":"doc","content":[{"type":"ordered_list","attrs":{"order":1},"content":[{"type":"list_item","content":[{"type":"paragraph","content":[{"type":"text","text":"Unchanged first"}]}]},{"type":"list_item","attrs":{"change":"removed"},"content":[{"type":"paragraph","content":[{"type":"text","text":"Long rewritten item alpha beta gamma delta epsilon zeta eta theta iota kappa"}]}]},{"type":"list_item","attrs":{"change":"added"},"content":[{"type":"paragraph","content":[{"type":"text","text":"Long rewritten item completely changed prose spanning well over forty characters here"}]}]},{"type":"list_item","attrs":{"change":"removed"},"content":[{"type":"paragraph","content":[{"type":"text","text":"Short gone"}]}]},{"type":"list_item","attrs":{"change":"added"},"content":[{"type":"paragraph","content":[{"type":"text","text":"Batch add 1"}]}]},{"type":"list_item","attrs":{"change":"added"},"content":[{"type":"paragraph","content":[{"type":"text","text":"Batch add 2"}]}]},{"type":"list_item","content":[{"type":"paragraph","attrs":{"change":"removed"},"content":[{"type":"text","text":"Inner old"}]},{"type":"paragraph","attrs":{"change":"added"},"content":[{"type":"text","text":"Inner new"}]}]},{"type":"list_item","content":[{"type":"paragraph","attrs":{"change":"edited"},"content":[{"type":"text","text":"Parent edited","marks":[{"type":"inserted"}]}]},{"type":"bullet_list","content":[{"type":"list_item","content":[{"type":"paragraph","content":[{"type":"text","text":"Unchanged child"}]}]},{"type":"list_item","attrs":{"change":"added"},"content":[{"type":"paragraph","content":[{"type":"text","text":"Changed child"}]}]}]}]}]},{"type":"table","content":[{"type":"table_row","content":[{"type":"table_header","content":[{"type":"text","text":"Col"}]}]},{"type":"table_row","content":[{"type":"table_cell","content":[{"type":"text","text":"Unchanged row"}]}]},{"type":"table_row","content":[{"type":"table_cell","attrs":{"change":"edited"},"content":[{"type":"text","text":"Changed row","marks":[{"type":"inserted"}]}]}]}]},{"type":"table","content":[{"type":"table_row","attrs":{"change":"edited"},"content":[{"type":"table_cell","content":[{"type":"text","text":"Single row table"}]}]}]},{"type":"paragraph","attrs":{"change":"removed"},"content":[{"type":"text","text":"Moved paragraph"}]} ,{"type":"paragraph","attrs":{"change":"added"},"content":[{"type":"text","text":"Moved paragraph"}]},{"type":"paragraph","attrs":{"change":"removed"},"content":[{"type":"text","text":"Adjacent rewrite paragraph with enough length to exceed forty characters easily"}]},{"type":"paragraph","attrs":{"change":"added"},"content":[{"type":"text","text":"Adjacent replacement paragraph also exceeding forty characters for rewrite pairing"}]}]}
  let plan2 = @page_diff_cards.extract_rich_diff_raw_json_mbt(
    rich_lists_and_tables,
    "",
    "",
  )
  assert_true(plan2.plan_json.contains("ordered_list"))
  assert_true(plan2.plan_json.contains("replacedDoc"))
  assert_true(!plan2.plan_json.contains("Unchanged row"))
  assert_true(!plan2.plan_json.contains("Unchanged child"))
  assert_true(!plan2.plan_json.contains("Moved paragraph"))

  // 3. Word merge with identical text + different marks (bolding), leading/trailing blanks, and >6000 budget overflow
  let bold_before =
    #|{"type":"paragraph","content":[{"type":"text","text":"Ship it now"}]}
  let bold_after =
    #|{"type":"paragraph","content":[{"type":"text","text":"Ship "},{"type":"text","text":"it","marks":[{"type":"strong"}]},{"type":"text","text":" now"}]}
  let fin_bold = @page_diff_cards.finalize_word_merge_json_mbt(
    bold_before,
    bold_after,
    FixedArray::from_array([]),
    FixedArray::from_array([]),
  )
  assert_true(fin_bold is Some(_))
  let huge_p1 = "{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"" + "a ".repeat(2000) + "\"}]}"
  let huge_p2 = "{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"" + "b ".repeat(2000) + "\"}]}"
  assert_true(@page_diff_cards.prepare_word_merge_json_mbt(huge_p1, huge_p2).old_middle_len > 3000)
  // Standalone markdown_inline without source & leaf nodes in plain text
  assert_eq(
    @page_diff_cards.page_diff_node_plain_text_json_mbt(
      "{\"type\":\"markdown_inline\",\"attrs\":{}}",
      false,
    ),
    "",
  )
  assert_eq(
    @page_diff_cards.page_diff_node_plain_text_json_mbt("{\"type\":\"image\"}", false),
    "",
  )
  // Shared words on non-worded container & empty text
  let empty_p = "{\"type\":\"paragraph\",\"content\":[]}"
  assert_eq(@page_diff_cards.shared_words_stats_json_mbt(empty_p, empty_p).both, 1.0)
  // Align DP right-move & down-move branches
  let al = @page_diff_cards.align_from_scores_mbt(
    3,
    3,
    FixedArray::from_array([0.0, 0.0, 0.5, 0.9, 0.0, 0.0, 0.0, 0.9, 0.0]),
  )
  assert_eq(al.length(), 2)
}

///|
test "standalone blackbox edge-case coverage across all 5 modules" {
  // channel_inline_comment edge branches
  let sentinel_u = "{\"\\u0000$xm\":\"u\"}"
  assert_true(
    @page_diff_cards.parse_channel_inline_comment_create_request_json_mbt(
      "{\"v\":{\"quote\":\"q\",\"body\":\"b\",\"targetMessageId\":" +
      sentinel_u +
      ",\"contextBefore\":" +
      sentinel_u +
      ",\"contextAfter\":null,\"launch\":" +
      sentinel_u +
      ",\"wait\":null,\"finalForExecutionId\":null}}",
    ) is None, // wait:null is invalid boolean
  )
  assert_true(
    @page_diff_cards.parse_channel_inline_comment_create_request_json_mbt(
      "{\"v\":{\"quote\":\"q\",\"body\":\"b\",\"targetMessageId\":" +
      sentinel_u +
      ",\"contextBefore\":" +
      sentinel_u +
      ",\"contextAfter\":null,\"launch\":" +
      sentinel_u +
      ",\"wait\":" +
      sentinel_u +
      ",\"finalForExecutionId\":" +
      sentinel_u +
      "}}",
    ) is Some(_),
  )
  assert_true(
    @page_diff_cards.parse_channel_inline_comment_create_request_json_mbt(
      "{\"v\":{\"quote\":\"q\",\"body\":\"" + "x".repeat(16005) + "\"}}",
    ) is None,
  )
  assert_true(
    @page_diff_cards.parse_channel_inline_comment_create_request_json_mbt(
      "{\"v\":{\"quote\":\"" + "q".repeat(1000) + "\",\"body\":\"b\"}}",
    ) is None,
  )
  assert_true(
    @page_diff_cards.parse_channel_inline_comment_reply_request_json_mbt("bad") is None,
  )
  assert_true(
    @page_diff_cards.parse_channel_inline_comment_reply_request_json_mbt("{\"v\":[]}") is None,
  )
  assert_true(
    @page_diff_cards.parse_channel_inline_comment_update_request_json_mbt("bad") is None,
  )
  assert_true(
    @page_diff_cards.parse_channel_inline_comment_update_request_json_mbt("{\"v\":1}") is None,
  )
  assert_true(
    @page_diff_cards.parse_crystallize_request_json_mbt("bad", false, false) is None,
  )
  assert_true(
    @page_diff_cards.parse_crystallize_request_json_mbt("{\"v\":1}", false, false) is None,
  )
  assert_true(
    @page_diff_cards.parse_crystallize_request_json_mbt("{\"v\":{\"to\":1}}", false, false) is None,
  )
  assert_true(
    @page_diff_cards.parse_crystallize_request_json_mbt("{\"v\":{\"to\":\"bad target\"}}", false, false) is None,
  )
  assert_true(
    @page_diff_cards.parse_crystallize_request_json_mbt("{\"v\":{\"note\":1}}", false, false) is None,
  )
  assert_true(
    @page_diff_cards.parse_crystallize_request_json_mbt("{\"v\":{\"launch\":1}}", false, false) is None,
  )
  assert_eq(
    @page_diff_cards.select_comment_resolver_agent_mbt(
      FixedArray::from_array([]),
      FixedArray::from_array([]),
      false,
      "",
      "",
      "",
      "",
    ),
    None,
  )
  assert_eq(
    @page_diff_cards.select_page_discussion_resolver_mbt(
      FixedArray::from_array([
        {
          id: "x1",
          label: "bot:1",
          agent_name: "bot",
          status: "idle",
          is_addressable: true,
          is_live: true,
        },
      ]),
      FixedArray::from_array([]),
      "",
    ),
    Some("bot:1"),
  )

  // norn_request_card edge branches
  assert_true(
    @page_diff_cards.normalize_norn_card_presentation_json_mbt(
      "{\"v\":{\"selectionMode\":\"multiple\",\"allowOther\":true,\"harnessBridge\":{\"harness\":\"x\"}}}",
    ) is Some(_),
  )
  assert_true(
    @page_diff_cards.parse_norn_request_card_metadata_json_mbt("bad") is None,
  )
  assert_true(
    @page_diff_cards.parse_norn_request_card_metadata_json_mbt("{\"v\":1}") is None,
  )
  assert_true(
    @page_diff_cards.parse_norn_request_card_metadata_json_mbt("{\"v\":{\"nornRequest\":{}}}") is None,
  )
  assert_true(
    @page_diff_cards.parse_norn_request_card_metadata_json_mbt("{\"v\":{\"nornRequest\":{\"ref\":\"r\"}}}") is None,
  )
  assert_true(
    @page_diff_cards.parse_norn_request_card_metadata_json_mbt("{\"v\":{\"nornRequest\":{\"ref\":\"r\",\"verb\":\"v\"}}}") is None,
  )
  assert_true(
    @page_diff_cards.parse_norn_request_card_metadata_json_mbt("{\"v\":{\"nornRequest\":{\"ref\":\"r\",\"verb\":\"v\",\"holder\":\"h\"}}}") is None,
  )
  assert_true(
    @page_diff_cards.parse_norn_request_resolution_json_mbt("bad") is None,
  )
  assert_true(
    @page_diff_cards.parse_norn_request_resolution_json_mbt("{\"v\":1}") is None,
  )
  assert_true(
    @page_diff_cards.parse_norn_card_presentation_mbt("// @xmatrix-card   ") is None,
  )

  // page_markdown edge branches
  let ml = @page_diff_cards.markdown_lines_mbt("```js\n```notclose\n```\nline")
  assert_eq(ml.length(), 4)
  assert_eq(ml[3].prose, true)
  assert_eq(@page_diff_cards.merge_page_text_mbt("a\n", "b\n", "a\n").text, "b\n")
  assert_eq(@page_diff_cards.merge_page_words_mbt("a\n", "a\n", "b\n", 0).text, "b\n")
  assert_eq(@page_diff_cards.merge_page_words_mbt("a\n", "b\n", "a\n", 0).text, "b\n")
  assert_eq(
    @page_diff_cards.page_reference_spans_mbt(
      "page:0b7c2a1e-4f3d-4c2b-9a8e-1d2c3b4a5f6e (rabc)",
    )[0].has_revision,
    false,
  )
  assert_true(
    @page_diff_cards.validate_github_file_ref_mbt(
      "org",
      "repo",
      FixedArray::from_array(["a".repeat(505)]),
      None,
    ) is None,
  )
  assert_true(
    @page_diff_cards.validate_github_file_ref_mbt(
      "org",
      "repo",
      FixedArray::from_array(["a.md"]),
      Some("bad ref!"),
    ) is None,
  )
  assert_eq(
    @page_diff_cards.extract_github_file_raw_links_mbt(
      "```\n[x](xmatrix:github-file/o/r/a.md)\n```\n[y](xmatrix:github-file/o/r/b.md \"unclosed)",
    ).length(),
    0,
  )

  // page_json_diff edge branches
  assert_eq(
    @page_diff_cards.extract_rich_diff_raw_json_mbt("bad", "", "").plan_json,
    "[]",
  )
  let del_hdg =
    #|[{"type":"heading","attrs":{"level":1,"change":"removed"},"content":[{"type":"text","text":"Old"}]},{"type":"heading","attrs":{"level":1,"change":"edited"},"content":[{"type":"text","text":"Del","marks":[{"type":"deleted"}]},{"type":"text","text":"Keep"}]},{"type":"paragraph","attrs":{"change":"added"},"content":[{"type":"text","text":"Body"}]}]
  let dsecs = @page_diff_cards.extract_diff_sections_json_mbt(del_hdg)
  assert_eq(dsecs.length(), 2)
  assert_eq(dsecs[1].title, "Keep")
  let whole_tbl_list =
    #|{"type":"doc","content":[{"type":"table","attrs":{"change":"removed"},"content":[{"type":"table_row","content":[{"type":"table_cell","content":[{"type":"text","text":"R"}]}]}]},{"type":"bullet_list","attrs":{"change":"added"},"content":[{"type":"list_item","content":[{"type":"paragraph","content":[{"type":"text","text":"A"}]}]}]}]}
  let plan_wt = @page_diff_cards.extract_rich_diff_raw_json_mbt(whole_tbl_list, "", "")
  assert_true(plan_wt.plan_json.contains("table"))
  assert_true(plan_wt.plan_json.contains("bullet_list"))
}
