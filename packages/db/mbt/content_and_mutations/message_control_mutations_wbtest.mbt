///|
test "message_control_mutations append, dingtalk, reservation, agent auth, receipt, thread root, move" {
  let uuid = "11111111-2222-3333-4444-555555555555"
  let hex64 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

  assert_true(validate_append_sender_and_final_reply("user", "u1", "user", "u1", false, None).ok)
  assert_false(validate_append_sender_and_final_reply("bad", "u1", "user", "u1", false, None).ok)
  assert_false(validate_append_sender_and_final_reply("agent", "a1", "agent", "a1", true, Some("bad")).ok)
  assert_false(validate_append_sender_and_final_reply("agent", "a1", "user", "u1", false, Some(uuid)).ok)
  assert_true(validate_append_sender_and_final_reply("agent", "a1", "agent", "a1", true, Some(uuid)).ok)

  assert_true(validate_append_attention_targets_json("[{\"subjectId\":\"user:u1\",\"kind\":\"mention\"},{\"subjectId\":\"agent:a1\",\"kind\":\"broadcast\"}]", 1000).ok)
  assert_true(validate_append_attention_targets_json("bad", 1000).ok)
  assert_false(validate_append_attention_targets_json("[123]", 1000).ok)
  assert_false(validate_append_attention_targets_json("[{\"subjectId\":\"bad\",\"kind\":\"mention\"}]", 1000).ok)
  assert_false(validate_append_attention_targets_json("[{\"subjectId\":\"user:u1\",\"kind\":\"mention\"},{\"subjectId\":\"user:u2\",\"kind\":\"mention\"}]", 1).ok)

  assert_true(validate_dingtalk_effect_append("user", "app", "dingtalk", false, false, false, false, false, false, "xmatrix.message.text", "m1", "m1").ok)
  assert_false(validate_dingtalk_effect_append("agent", "app", "dingtalk", false, false, false, false, false, false, "xmatrix.message.text", "m1", "m1").ok)

  assert_true(check_sequence_reservation("c1", Some("c1"), 5.0, 5.0, Some("reserved"), None, "d1").ok)
  assert_true(check_sequence_reservation("c1", Some("c1"), 5.0, 5.0, Some("committed"), Some("d1"), "d1").ok)
  assert_false(check_sequence_reservation("c1", Some("c1"), 5.0, 5.0, Some("committed"), Some("d2"), "d1").ok)

  let mem = evaluate_agent_append_membership_json(
    "[{\"user_id\":\"u1\",\"role\":\"participant\"},{\"user_id\":\"u2\",\"role\":\"member\"}]",
    "u1", "u1",
  )
  assert_true(mem.owner_is_member && mem.caller_may_launch)

  assert_true(validate_cross_channel_agent_append("s1", "s1", false, true, true, true, true).ok)
  assert_eq(validate_cross_channel_agent_append("s2", "s1", false, true, true, true, true).detail, "cross_space")
  assert_eq(validate_cross_channel_agent_append("s1", "s1", true, true, true, true, true).detail, "execution_cancelled")
  assert_eq(validate_cross_channel_agent_append("s1", "s1", false, false, true, true, true).status, 404)

  assert_true(can_certify_message_ask(true, "user", "xmatrix.message.text", "user", "u1", "u1", true, "hello", false, false, false))
  assert_false(can_certify_message_ask(true, "user", "xmatrix.message.text", "user", "u1", "u1", true, "   ", false, false, false))

  assert_false(project_sender_identity_row_json("user", "", false).ok)
  assert_false(project_sender_identity_row_json("user", "bad", true).ok)
  assert_true(project_sender_identity_row_json("user", "{\"user_id\":\"u1\",\"email\":\"a@b\",\"display_name\":\"A\",\"avatar_url\":null,\"version\":1}", true).ok)
  assert_true(project_sender_identity_row_json("agent", "{\"instance_id\":\"i1\",\"name\":\"N\",\"runtime\":\"r\",\"owner_user_id\":\"u1\",\"owner_email\":null,\"metadata_json\":{\"k\":1},\"version\":2}", true).ok)

  assert_false(project_thread_root_row_json("", false, None, None).ok)
  assert_false(project_thread_root_row_json("bad", true, None, None).ok)
  assert_false(project_thread_root_row_json("{\"recalled_at\":\"t\",\"author_kind\":\"user\",\"message_kind\":\"k\"}", true, None, None).ok)
  assert_true(project_thread_root_row_json(
    "{\"message_id\":\"m1\",\"channel_id\":\"c1\",\"timeline_sequence\":1,\"author_kind\":\"user\",\"author_id\":\"u1\",\"message_kind\":\"xmatrix.message.text\",\"entity_version\":1,\"payload_kind\":\"hot-inline\",\"payload_schema_version\":1,\"body_hash\":\"h\",\"sender_snapshot_digest\":\"s\",\"record_digest\":\"r\",\"record_encoded_bytes\":10,\"search_rank_sequence\":\"pg:1\",\"payload_bundle_base64\":\"abc\"}",
    true, Some("t1"), Some("t2"),
  ).ok)

  assert_false(validate_http_append_receipt_json("bad", "s1", "c1", "m1", "u1", false, None, None, "t").ok)
  assert_true(validate_http_append_receipt_json("{\"receipt\":null,\"message_exists\":false}", "s1", "c1", "m1", "u1", false, None, None, "t").ok)
  assert_true(validate_http_append_receipt_json("{\"receipt\":null,\"message_exists\":true}", "s1", "c1", "m1", "u1", false, None, None, "t").ok)
  assert_true(validate_http_append_receipt_json("{\"receipt\":123}", "s1", "c1", "m1", "u1", false, None, None, "t").ok)
  assert_true(validate_http_append_receipt_json("{\"receipt\":{},\"publication\":null}", "s1", "c1", "m1", "u1", false, None, None, "t").ok)
  let valid_row = "{\"receipt\":{\"spaceId\":\"s1\",\"channelId\":\"c1\",\"messageId\":\"m1\",\"bodyHash\":\"" + hex64 + "\",\"sequence\":1,\"agentSendFingerprint\":\"" + hex64 + "\",\"senderSnapshot\":{\"kind\":\"agent\",\"agentId\":\"a1\",\"instanceId\":\"i1\"}},\"publication\":{\"bodyHash\":\"" + hex64 + "\",\"sequence\":1,\"senderKind\":\"agent\",\"senderId\":\"a1\"}}"
  assert_true(validate_http_append_receipt_json(valid_row, "s1", "c1", "m1", "a1", true, Some("i1"), Some(hex64), "t").ok)
  assert_false(validate_http_append_receipt_json(valid_row, "s1", "c1", "m1", "a1", true, Some("i1"), Some("0000"), "t").ok)
  assert_true(validate_http_append_receipt_json(valid_row, "s1", "c1", "m1", "a2", true, Some("i1"), None, "t").ok)
  let bad_pub = "{\"receipt\":{\"spaceId\":\"s1\",\"channelId\":\"c1\",\"messageId\":\"m1\",\"bodyHash\":\"" + hex64 + "\",\"sequence\":1,\"senderSnapshot\":{\"kind\":\"user\",\"userId\":\"u1\"}},\"publication\":{\"bodyHash\":\"other\",\"sequence\":1,\"senderKind\":\"user\",\"senderId\":\"u1\"}}"
  assert_true(validate_http_append_receipt_json(bad_pub, "s1", "c1", "m1", "u1", false, None, None, "t").ok)

  assert_false(decide_move_message_prechecks("m1", "m1", "after", FixedArray::from_array([]), false).ok)
  assert_false(decide_move_message_prechecks("m1", "c1", "after", FixedArray::from_array(["c1"]), false).ok)
  assert_false(decide_move_message_prechecks("m1", "t1", "under", FixedArray::from_array(["c1"]), false).ok)
  assert_false(decide_move_message_prechecks("m1", "t1", "after", FixedArray::from_array(["c1"]), true).ok)
  assert_true(decide_move_message_prechecks("m1", "t1", "after", FixedArray::from_array(["c1"]), false).ok)

  assert_eq(clamp_message_move_list_limit(0.0, false), 50)
  assert_eq(clamp_message_move_list_limit(-5.0, true), 1)
  assert_eq(clamp_message_move_list_limit(500.0, true), 200)
  assert_eq(clamp_message_move_list_limit(25.0, true), 25)
}
