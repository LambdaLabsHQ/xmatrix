///|
/// Whitebox tests for `routes_channel_agent.mbt` and `routes_channel_messages.mbt`.

///|
test "channel-agent collaborators, preferences, list query, create, open, tails, patch" {
  // collaborators reconcile
  assert_eq(plan_collaborator_reconcile("null", false, "u1", "code").status, 400)
  assert_eq(plan_collaborator_reconcile("{}", false, "u1", "code").status, 400)
  let dec = plan_collaborator_reconcile("{\"requestId\":\" r1 \",\"declaration\":\"self effort:high\"}", true, "u1", "code")
  assert_eq(dec.ok, true)
  assert_true(dec.payload_json.contains("\"requestId\":\"r1\""))
  assert_eq(plan_collaborator_reconcile("{\"action\":{\"kind\":\"stop_all\"}}", true, "u1", "code").status, 403)
  assert_eq(plan_collaborator_reconcile("{\"action\":{\"kind\":\"stop\"}}", false, "u1", "code").status, 400)
  let act1 = plan_collaborator_reconcile("{\"action\":{\"kind\":\"stop_all\"}}", false, "u1", "code")
  assert_eq(act1.ok, true)
  let act2 = plan_collaborator_reconcile("{\"requestId\":\"\",\"action\":{\"kind\":\"handoff\",\"target\":\"@codex:1\"}}", false, "u1", "code")
  assert_eq(act2.ok, true)

  // locale preference
  assert_eq(validate_locale_preference_patch("bad").ok, false)
  assert_eq(validate_locale_preference_patch("{\"expectedVersion\":1,\"bad\":1}").ok, false)
  assert_eq(validate_locale_preference_patch("{\"expectedVersion\":\"x\"}").ok, false)
  assert_eq(validate_locale_preference_patch("{\"expectedVersion\":1,\"displayLocale\":123}").ok, false)
  assert_eq(validate_locale_preference_patch("{\"expectedVersion\":1}").ok, false)
  assert_eq(validate_locale_preference_patch("{\"expectedVersion\":1,\"displayLocale\":null,\"editingLocale\":\"en\"}").ok, true)

  // channel view preference
  assert_eq(validate_channel_view_preference_patch("bad").ok, false)
  assert_eq(validate_channel_view_preference_patch("{\"expectedVersion\":1,\"x\":1}").ok, false)
  assert_eq(validate_channel_view_preference_patch("{\"expectedVersion\":\"x\"}").ok, false)
  assert_eq(validate_channel_view_preference_patch("{\"expectedVersion\":1,\"followUpReviewSchedule\":1}").ok, false)
  assert_eq(validate_channel_view_preference_patch("{\"expectedVersion\":1,\"pinnedChannelIds\":\"bad\"}").ok, false)
  assert_eq(validate_channel_view_preference_patch("{\"expectedVersion\":1}").ok, false)
  assert_eq(validate_channel_view_preference_patch("{\"expectedVersion\":2,\"followUpReviewSchedule\":\"daily\",\"pinnedChannelIds\":[\"c1\"]}").ok, true)

  // channels list query
  let q_ok = parse_channels_list_query(" f1 ", "hello world")
  assert_eq(q_ok.ok, true)
  assert_true(q_ok.payload_json.contains("\"familyOfChannelId\":\"f1\""))
  assert_eq(parse_channels_list_query("", "a b c d e f g h i j k l m n o p q r s t u").ok, false)
  let mut long_word = ""
  for i = 0; i < 201; i = i + 1 {
    long_word = long_word + "x"
  }
  assert_eq(parse_channels_list_query("", long_word).ok, false)

  // channel create
  assert_eq(plan_channel_create_pre_space("  ").status, 400)
  assert_eq(plan_channel_create_pre_space("{bad").status, 400)
  assert_eq(plan_channel_create_pre_space("[]").status, 400)
  assert_eq(plan_channel_create_pre_space("{\"summary\":\"x\"}").status, 403)
  assert_eq(plan_channel_create_pre_space("{\"metadata\":{\"summary\":\"x\"}}").status, 403)
  assert_eq(plan_channel_create_pre_space("{\"spaceId\":\" s1 \"}").ok, true)

  assert_eq(plan_channel_create_post_space("bad", "s1", "").status, 400)
  assert_eq(plan_channel_create_post_space("{\"name\":\"\"}", "s1", "").status, 400)
  assert_eq(plan_channel_create_post_space("{\"name\":\"n\",\"members\":[\"a\"]}", "s1", "").status, 410)
  assert_eq(plan_channel_create_post_space("{\"name\":\"n\",\"members\":[],\"senderRunId\":{\"a\":1}}", "s1", "").status, 410)
  assert_eq(plan_channel_create_post_space("{\"name\":\"n\",\"senderAgentId\":true}", "s1", "").status, 410)
  assert_eq(plan_channel_create_post_space("{\"name\":\"n\",\"mode\":\"bad\"}", "s1", "").status, 400)
  assert_eq(plan_channel_create_post_space("{\"name\":\"n\",\"access\":[\"u1\"]}", "s1", "").status, 400)
  assert_eq(plan_channel_create_post_space("{\"name\":\"n\",\"access\":[1,\"\"],\"parentChannelId\":\"p\"}", "s1", "").status, 410)
  assert_eq(plan_channel_create_post_space("{\"name\":\"n\",\"metadata\":{\"kind\":\"thread\"}}", "s1", "").status, 410)
  let cc = plan_channel_create_post_space(
    "{\"name\":\" Dev \",\"mode\":\"closed\",\"topic\":\" t \",\"metadata\":{\"k\":1}}",
    "s1",
    "{\"createdByRun\":\"r1\"}",
  )
  assert_eq(cc.ok, true)
  assert_true(cc.payload_json.contains("createdByRun"))

  // open channel
  assert_eq(validate_channel_open_request("{}").ok, false)
  assert_eq(validate_channel_open_request("{\"channelId\":\"c1\",\"historyLimit\":0}").ok, false)
  assert_eq(validate_channel_open_request("{\"channelId\":\"c1\",\"historyLimit\":\"x\"}").ok, false)
  assert_eq(validate_channel_open_request("{\"channelId\":\"c1\",\"order\":\"bad\"}").ok, false)
  assert_eq(validate_channel_open_request("{\"channelId\":\"c1\",\"afterSequence\":-1}").ok, false)
  assert_eq(validate_channel_open_request("{\"channelId\":\"c1\",\"afterSequence\":\"x\"}").ok, false)
  assert_eq(validate_channel_open_request("{\"channelId\":\"c1\",\"ifContentRevision\":-1}").ok, false)
  assert_eq(validate_channel_open_request("{\"channelId\":\"c1\",\"ifContentRevision\":\"x\"}").ok, false)
  let co = validate_channel_open_request(
    "{\"channelId\":\"c1\",\"historyLimit\":10,\"order\":\"position\",\"afterSequence\":5,\"ifContentRevision\":2,\"beforePosition\":\"p1\",\"beforeMessageId\":\"m1\",\"includeOpenBundle\":false,\"includeOutline\":true}",
  )
  assert_eq(co.ok, true)
  assert_eq(validate_channel_open_request("{\"channelId\":\"c1\",\"order\":\"sequence\"}").ok, true)

  // tails
  assert_eq(validate_channel_tails_request("{}").ok, false)
  assert_eq(validate_channel_tails_request("{\"spaceId\":\"s1\"}").ok, false)
  assert_eq(validate_channel_tails_request("{\"spaceId\":\"s1\",\"channelIds\":[]}").ok, false)
  assert_eq(validate_channel_tails_request("{\"spaceId\":\"s1\",\"channelIds\":[\"\"]}").ok, false)
  assert_eq(validate_channel_tails_request("{\"spaceId\":\"s1\",\"channelIds\":[1]}").ok, false)
  assert_eq(validate_channel_tails_request("{\"spaceId\":\"s1\",\"channelIds\":[\"c1\"],\"limit\":0}").ok, false)
  assert_eq(validate_channel_tails_request("{\"spaceId\":\"s1\",\"channelIds\":[\"c1\"],\"limit\":\"x\"}").ok, false)
  assert_eq(validate_channel_tails_request("{\"spaceId\":\"s1\",\"channelIds\":[\"c1\"],\"limit\":10}").ok, true)

  // patch
  assert_eq(plan_channel_patch("{bad").status, 400)
  assert_eq(plan_channel_patch("{\"archived\":true}").status, 410)
  assert_eq(plan_channel_patch("{\"summary\":\"x\"}").status, 403)
  assert_eq(plan_channel_patch("{\"expectedRevision\":-1}").status, 400)
  assert_eq(plan_channel_patch("{\"expectedRevision\":\"x\"}").status, 400)
  let cp1 = plan_channel_patch("{\"expectedRevision\":3,\"spaceId\":\"s2\",\"name\":\"n\",\"mode\":\"open\"}")
  assert_eq(cp1.ok, true)
  let cp2 = plan_channel_patch("{\"spaceId\":123,\"mode\":\"closed\"}")
  assert_eq(cp2.ok, true)
  assert_true(cp2.payload_json.contains("\"spaceIdInvalid\":true"))
}

///|
test "channel-agent history, annotations, and read ack" {
  assert_eq(plan_channel_history_query("{\"before\":\"x\"}").status, 400)
  let hq = plan_channel_history_query(
    "{\"messageId\":\"m1\",\"limit\":\"20\",\"beforeSequence\":\"10\",\"afterSequence\":\"-1\",\"order\":\"position\",\"beforePosition\":\"p1\",\"beforeMessageId\":\"b1\",\"afterPosition\":\"p2\",\"afterMessageId\":\"a1\",\"senderKind\":\"user\"}",
  )
  assert_eq(hq.ok, true)
  assert_true(hq.payload_json.contains("\"limit\":20"))
  assert_eq(plan_channel_history_query("{\"limit\":\"bad\"}").ok, true)

  inspect(pick_history_attention_block(" b1 ", "a1", "t1"), content="b1")
  inspect(pick_history_attention_block("", " a1 ", "t1"), content="a1")
  inspect(pick_history_attention_block("", "", " t1 "), content="t1")

  assert_eq(plan_annotation_create("bad", "u1").status, 400)
  assert_eq(plan_annotation_create("{}", "u1").status, 400)
  assert_eq(plan_annotation_create("{\"namespace\":\"\"}", "u1").status, 400)
  assert_eq(plan_annotation_create("{\"namespace\":\"ns\",\"target\":{\"kind\":\"channel\"}}", "u1").status, 410)
  assert_eq(plan_annotation_create("{\"namespace\":\"ns\"}", "u1").status, 410)
  let ann1 = plan_annotation_create("{\"namespace\":\"ns\",\"target\":{\"kind\":\"message\",\"messageId\":\"m1\"},\"id\":\" a1 \",\"payload\":{\"x\":1}}", "u1")
  assert_eq(ann1.ok, true)
  assert_true(ann1.payload_json.contains("\"annotationId\":\"a1\""))
  let ann2 = plan_annotation_create("{\"namespace\":\"ns\",\"target\":{\"kind\":\"message\",\"messageId\":\"m1\"}}", "u1")
  assert_true(ann2.payload_json.contains("\"annotationId\":\"u1\""))

  assert_eq(validate_channel_read_ack_body("{\"sequence\":-1}").ok, false)
  assert_eq(validate_channel_read_ack_body("{\"sequence\":\"x\"}").ok, false)
  assert_eq(validate_channel_read_ack_body("{\"freshInkSeenAt\":123}").ok, false)
  assert_eq(validate_channel_read_ack_body("{\"freshInkSeenBlocks\":[]}").ok, false)
  assert_eq(validate_channel_read_ack_body("{\"freshInkSeenBlocks\":{\"\": \"t\"}}").ok, false)
  assert_eq(validate_channel_read_ack_body("{\"freshInkSeenBlocks\":{\"b1\": 123}}").ok, false)
  let mut big_blocks = "{"
  for i = 0; i < 65; i = i + 1 {
    if i > 0 { big_blocks = big_blocks + "," }
    big_blocks = big_blocks + "\"b" + i.to_string() + "\":\"2026-01-01T00:00:00Z\""
  }
  big_blocks = big_blocks + "}"
  assert_eq(validate_channel_read_ack_body("{\"freshInkSeenBlocks\":" + big_blocks + "}").ok, false)
  let ra = validate_channel_read_ack_body(
    "{\"sequence\":5,\"responded\":true,\"freshInkSeenAt\":\"2026-01-01T00:00:00Z\",\"freshInkSeenBlocks\":{\" b1 \":\"2026-01-01T00:00:00Z\"}}",
  )
  assert_eq(ra.ok, true)

  let pa1 = plan_channel_read_post_ack(
    "{\"ackedSequence\":9,\"advanced\":true,\"attention\":{\"a\":1},\"freshInkReadState\":{\"f\":1}}",
    "c1",
    "u1",
  )
  assert_true(pa1.contains("\"notifyViewer\":true"))
  let pa2 = plan_channel_read_post_ack(
    "{\"ackedSequence\":9,\"freshInkUpdated\":true}",
    "c1",
    "u1",
  )
  assert_true(pa2.contains("\"viewerOnly\":true"))
  let pa3 = plan_channel_read_post_ack("{}", "c1", "u1")
  assert_true(pa3.contains("\"notifyViewer\":false"))
}

///|
test "channel-messages anchors, normalize, guards, attribution, command & commit builders" {
  assert_eq(parse_placement_anchors_json("{\"afterMessageId\":123}", false).ok, false)
  assert_eq(parse_placement_anchors_json("{\"underMessageId\":\"\"}", false).ok, false)
  assert_eq(parse_placement_anchors_json("{\"afterMessageId\":\"a\",\"underMessageId\":\"u\"}", false).ok, false)
  assert_eq(parse_placement_anchors_json("{}", true).ok, false)
  assert_eq(parse_placement_anchors_json("{\"afterMessageId\":\" a \"}", true).ok, true)
  assert_eq(parse_placement_anchors_json("{\"underMessageId\":\" u \"}", true).ok, true)

  // normalize append
  assert_eq(normalize_append_message_body("[]", false).ok, false)
  assert_eq(normalize_append_message_body("{}", true).ok, false)
  assert_eq(normalize_append_message_body("{\"opId\":\"  \"}", true).ok, false)
  assert_eq(normalize_append_message_body("{\"opId\":\"o1\"}", true).ok, false)
  assert_eq(normalize_append_message_body("{\"opId\":\"o1\",\"insertText\":\"hi\",\"body\":\"dup\"}", true).ok, false)
  let doc_norm = normalize_append_message_body(
    "{\"opId\":\"o1\",\"insertText\":\"hi\",\"afterBlockId\":\"b1\",\"underBlockId\":\"u1\",\"replyToBlockId\":\"r1\",\"launch\":true}",
    true,
  )
  assert_eq(doc_norm.ok, true)
  assert_true(doc_norm.payload_json.contains("\"clientMessageId\":\"o1\""))
  assert_eq(normalize_append_message_body("{\"body\":\"hi\",\"unknownField\":1}", false).ok, false)
  assert_eq(normalize_append_message_body("{\"body\":\"hi\"}", false).ok, true)

  // guards
  assert_eq(validate_append_message_guards("{\"invocationSelections\":[]}", true).status, 403)
  assert_eq(validate_append_message_guards("{\"invocationSelections\":[],\"senderAgentId\":\"a\"}", false).status, 403)
  assert_eq(validate_append_message_guards("{\"launch\":\"yes\"}", false).status, 400)
  assert_eq(validate_append_message_guards("{\"awaitsResponse\":\"yes\"}", false).status, 400)
  assert_eq(validate_append_message_guards("{\"afterMessageId\":\"a\",\"underMessageId\":\"u\"}", false).status, 400)
  assert_eq(validate_append_message_guards("{\"finalReplyExecutionId\":\"x\"}", false).status, 403)
  assert_eq(validate_append_message_guards("{\"finalReplyExecutionId\":\"bad\"}", true).status, 400)
  assert_eq(validate_append_message_guards("{\"finalReplyExecutionId\":123}", true).status, 400)
  let g_ok = validate_append_message_guards(
    "{\"launch\":true,\"awaitsResponse\":true,\"afterMessageId\":\"a1\",\"finalReplyExecutionId\":\"123e4567-e89b-12d3-a456-426614174000\"}",
    true,
  )
  assert_eq(g_ok.ok, true)

  // attribution & identity
  assert_eq(resolve_attributed_agent_run("bad", "", "", "r1", "e1").status, 403)
  assert_eq(resolve_attributed_agent_run("{}", "", "", "r1", "e1").status, 403)
  assert_eq(resolve_attributed_agent_run("{\"instanceId\":\"i1\"}", "", "i2", "r1", "e1").status, 403)
  assert_true(resolve_attributed_agent_run("{\"instanceId\":\"i1\"}", "Custom", "i1", "r1", "e1").payload_json.contains("Custom"))
  assert_true(resolve_attributed_agent_run("{\"instanceId\":\"i1\",\"metadata\":{\"agentName\":\"Meta\"}}", "", "", "r1", "e1").payload_json.contains("Meta"))
  assert_true(resolve_attributed_agent_run("{\"instanceId\":\"i1\"}", "", "", "r1", "e1").payload_json.contains("\"agentName\":\"i1\""))

  assert_eq(validate_agent_append_identity(true, "", "", false, false).status, 403)
  assert_eq(validate_agent_append_identity(true, "i1", "", false, true).status, 400)
  assert_eq(validate_agent_append_identity(true, "", " i2 ", false, false).ok, true)
  assert_eq(validate_agent_append_identity(false, "", "", false, true).ok, true)

  // buildAppendCommandJson (principal, live pres, attributed, user)
  let c_princ = build_append_command_json(
    "{\"commandId\":\"c1\",\"messageId\":\"m1\",\"channelId\":\"ch1\",\"messageBody\":\"hi\",\"appendPrincipal\":{\"kind\":\"agent\",\"id\":\"a1\"},\"body\":{\"replyToMessageId\":\"r0\",\"invocationSelections\":[],\"finalReplyExecutionId\":\"f1\",\"awaitsResponse\":true,\"readThroughSequence\":5,\"attachments\":[]},\"afterMessageId\":\"a0\",\"underMessageId\":\"u0\",\"launch\":true,\"callerMetadata\":{\"k\":1},\"voiceMetadata\":{\"v\":1},\"transcript\":true,\"normalizedFold\":{\"defaultCollapsed\":true},\"foldMetadataKey\":\"fold\",\"mcpApplication\":\"mcp1\",\"appMentions\":[{\"id\":\"app\"}],\"finalReplyVoiceAction\":\"bye\",\"principal\":{\"agentId\":\"a1\",\"agentName\":\"Bot\",\"ownerUserId\":\"u1\",\"runId\":\"r1\",\"executionKey\":\"e1\"},\"agentInstanceId\":\"i1\"}",
  )
  assert_true(c_princ.contains("\"agentRunProof\""))
  let c_pres = build_append_command_json(
    "{\"principal\":{\"agentId\":\"a1\",\"agentName\":\"Bot\",\"ownerUserId\":\"u1\",\"runId\":\"r1\",\"executionKey\":\"e1\"},\"liveMessagePresentation\":{\"label\":\"L\"}}",
  )
  assert_true(c_pres.contains("\"label\":\"L\""))
  let c_attr = build_append_command_json(
    "{\"attributedAgent\":{\"agentId\":\"a1\",\"agentName\":\"Bot\",\"instanceId\":\"i1\"},\"authUserId\":\"u1\",\"authUserEmail\":\"a@b\"}",
  )
  assert_true(c_attr.contains("\"instanceId\":\"i1\""))
  let c_user = build_append_command_json(
    "{\"authUserId\":\"u1\",\"senderName\":\"Alice\",\"authUserEmail\":\"a@b\",\"avatarUrl\":\"http://a\"}",
  )
  assert_true(c_user.contains("\"avatarUrl\":\"http://a\""))

  // buildAppendCommitPlanJson
  let p1 = build_append_commit_plan_json(
    "{\"committed\":{\"sequence\":4,\"position\":\"p1\",\"parentMessageId\":\"pm1\",\"committedAt\":\"t\",\"changeSeq\":2,\"contentRevision\":9,\"reused\":false,\"entityVersion\":1,\"attachments\":[{\"id\":\"att1\"}]},\"body\":{\"replyToMessageId\":\"r0\",\"clientMessageId\":\"cm1\",\"launch\":false,\"finalReplyExecutionId\":\"f1\",\"metadata\":{\"m\":1}},\"appMetadata\":{\"k\":1},\"channelId\":\"ch1\",\"messageId\":\"m1\",\"messageBody\":\"hi\",\"afterMessageId\":\"a0\",\"publicationEvidence\":{\"ev\":1},\"senderAgentId\":\"\",\"senderAgentName\":\"\",\"authUserId\":\"u1\",\"authUserName\":\"Alice\",\"authUserEmail\":\"a@b\",\"authAvatarUrl\":\"http://av\",\"actorUserId\":\"u1\",\"senderKind\":\"user\",\"senderId\":\"u1\",\"senderInstanceId\":\"i1\",\"postCommitAt\":\"t2\",\"senderRunId\":\"r1\",\"isVoice\":true,\"replyOrigin\":{\"o\":1},\"workTarget\":{\"w\":1},\"appMentions\":[],\"voiceMetadata\":{\"vm\":1},\"isDocument\":true}",
  )
  assert_true(p1.contains("\"updatedBlocks\""))
  assert_true(p1.contains("\"voiceHandoff\":true"))
  let p2 = build_append_commit_plan_json(
    "{\"committed\":{\"sequence\":4,\"reused\":true},\"body\":{},\"committedSender\":{\"label\":\"CS\"},\"senderAgentId\":\"a1\",\"senderAgentName\":\"Bot\",\"authUserId\":\"u1\",\"authUserName\":\"\",\"authUserEmail\":\"a@b\",\"isVoice\":false,\"isDocument\":false}",
  )
  assert_true(p2.contains("\"label\":\"CS\""))
  let p3 = build_append_commit_plan_json(
    "{\"committed\":{},\"body\":{\"metadata\":{\"m\":1}},\"senderAgentId\":\"\",\"senderAgentName\":\"Bot\",\"authUserId\":\"u1\",\"authUserName\":\"\",\"authUserEmail\":\"a@b\"}",
  )
  assert_true(p3.contains("\"agentName\":\"Bot\""))
}

///|
test "channel-messages space-flows, edit, settled-ops, yjs, move, and delete" {
  assert_eq(plan_space_flow_subscription("", false, false, "{}", "flows").status, 400)
  assert_eq(plan_space_flow_subscription("c1", false, false, "{\"enabled\":\"yes\"}", "flows").status, 400)
  assert_eq(plan_space_flow_subscription("c1", false, false, "{\"source\":\"bad\"}", "flows").status, 400)
  assert_true(plan_space_flow_subscription("c1", false, false, "{}", "flows").payload_json.contains("subscribed"))
  assert_true(plan_space_flow_subscription("c1", true, false, "{\"source\":\"PAGES\"}", "flows").payload_json.contains("unsubscribed"))
  assert_true(plan_space_flow_subscription("c1", false, false, "{\"enabled\":false,\"source\":\"pages\"}", "flows").payload_json.contains("unsubscribe"))

  // edit
  assert_eq(validate_message_edit_body("{\"fold\":[]}", "user", false).status, 400)
  assert_eq(validate_message_edit_body("{\"expectedEntityVersion\":0}", "user", false).status, 400)
  assert_eq(validate_message_edit_body("{\"expectedEntityVersion\":\"x\"}", "user", false).status, 400)
  assert_eq(validate_message_edit_body("{\"voiceTranscript\":\"hi\"}", "agent", false).status, 400)
  assert_eq(validate_message_edit_body("{\"body\":\"x\"}", "agent", true).status, 400)
  let ed_ok = validate_message_edit_body(
    "{\"fold\":null,\"expectedEntityVersion\":2,\"voiceTranscript\":\"ok\",\"sourceExecutionId\":\" s1 \"}",
    "user",
    false,
  )
  assert_eq(ed_ok.ok, true)

  let sh1 = shape_message_edit_content_json(
    "{\"body\":\"b\",\"from\":{\"id\":1},\"entityVersion\":3,\"position\":\"p\",\"parentMessageId\":\"pm\",\"editedBy\":{\"u\":1},\"attachments\":[],\"wokenInstanceIds\":[],\"settledRecoveryOpIds\":[],\"sentAt\":\"s\",\"editedAt\":\"e\"}",
    "fb",
  )
  assert_true(sh1.contains("\"committedBody\":\"b\""))
  let sh2 = shape_message_edit_content_json("{\"editedAt\":\"e\"}", "  fb  ")
  assert_true(sh2.contains("\"committedBody\":\"fb\""))

  let ops = expand_settled_op_ids(FixedArray::from_array(["a, b", " , c "]))
  assert_eq(ops.length(), 3)

  // yjs
  assert_eq(validate_block_yjs_request(true, "{}", "frag").status, 403)
  assert_eq(validate_block_yjs_request(false, "{\"document\":\"old\"}", "frag").status, 409)
  assert_eq(validate_block_yjs_request(false, "{\"document\":\"frag\"}", "frag").ok, true)
  assert_eq(validate_block_yjs_ws_upgrade("http", "", "p.").status, 426)
  assert_eq(validate_block_yjs_ws_upgrade("websocket", "p.tk", "p.").ok, true)

  // move & delete & positive int
  assert_eq(validate_move_message_request("[]", "", false).status, 400)
  assert_eq(validate_move_message_request("{}", "", false).status, 400)
  assert_eq(validate_move_message_request("{\"afterMessageId\":\"a\",\"expectedEntityVersion\":0}", "", false).status, 400)
  assert_eq(validate_move_message_request("{\"afterMessageId\":\"a\",\"expectedEntityVersion\":\"bad\"}", "", false).status, 400)
  assert_eq(validate_move_message_request("{\"afterMessageId\":\"a\",\"expectedEntityVersion\":true}", "", false).status, 400)
  assert_eq(validate_move_message_request("{\"afterMessageId\":\"a\",\"expectedEntityVersion\":\"999999999999999999\"}", "", false).status, 400)
  assert_eq(validate_move_message_request("{\"afterMessageId\":\"a\",\"expectedEntityVersion\":2}", "", false).ok, true)
  assert_eq(validate_move_message_request("{\"underMessageId\":\"u\"}", "3", false).ok, true)
  assert_eq(validate_move_message_request("null", "", true).ok, true)
  assert_eq(validate_move_message_request("{\"expectedEntityVersion\":null}", "", true).ok, true)
  assert_eq(validate_move_message_request("{\"expectedEntityVersion\":\"\"}", "", true).ok, true)

  assert_eq(validate_delete_message_query("true", "bad").status, 400)
  assert_true(validate_delete_message_query("true", "4").payload_json.contains("delete-message"))
  assert_true(validate_delete_message_query("false", "").payload_json.contains("recall-message"))
  assert_eq(parse_positive_int_query("5"), 5)
  assert_eq(parse_positive_int_query("0"), 0)
  assert_eq(parse_positive_int_query("abc"), 0)
}
