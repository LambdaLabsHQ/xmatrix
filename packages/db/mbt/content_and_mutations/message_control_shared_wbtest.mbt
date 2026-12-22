///|
test "message_control_shared billing, placement, auth, annotations, audience, live routing, replier" {
  let u = compute_billed_author_json("user", "u1", "{}", None)
  assert_eq(u.owner_user_id, "u1")
  assert_eq(u.name, "")
  let a1 = compute_billed_author_json("agent", "ag1", "{\"agentName\":\"Codex\",\"userId\":\"u2\"}", None)
  assert_eq(a1.owner_user_id, "u2")
  assert_eq(a1.name, "Codex")
  let a2 = compute_billed_author_json("agent", "ag1", "{\"name\":\"Bot\"}", Some("u3"))
  assert_eq(a2.owner_user_id, "u3")
  assert_eq(a2.name, "Bot")
  let a3 = compute_billed_author_json("agent", "ag1", "{}", None)
  assert_eq(a3.name, "ag1")
  let app = compute_billed_author_json("app", "github", "{}", None)
  assert_eq(app.name, "github")

  assert_true(is_billable_message_kind("user", "xmatrix.message.text", "xmatrix.onboarding"))
  assert_false(is_billable_message_kind("system", "xmatrix.message.text", "xmatrix.onboarding"))
  assert_false(is_billable_message_kind("user", "xmatrix.system.notice", "xmatrix.onboarding"))
  assert_false(is_billable_message_kind("user", "xmatrix.onboarding", "xmatrix.onboarding"))

  assert_true(decide_placement_target_ids(true, false, true).ok)
  assert_false(decide_placement_target_ids(true, true, false).ok)
  assert_false(decide_placement_target_ids(false, false, true).ok)

  assert_true(check_recall_undo_author(false, "user", "u1", "user", "u2").ok)
  assert_true(check_recall_undo_author(true, "user", "u1", "user", "u1").ok)
  assert_false(check_recall_undo_author(true, "user", "u1", "user", "u2").ok)

  assert_eq(decide_mutable_message_authorization("participant", "user", "u1", "app", "a1", "k", true, false).decision, "allow")
  assert_eq(decide_mutable_message_authorization("author", "user", "u1", "user", "u1", "k", true, false).decision, "deny")
  assert_eq(decide_mutable_message_authorization("author", "user", "u1", "user", "u1", "k", false, false).decision, "allow")
  assert_eq(decide_mutable_message_authorization("coedit", "user", "u2", "agent", "a1", "xmatrix.message.text", false, false).decision, "allow")
  assert_eq(decide_mutable_message_authorization("coedit", "user", "u2", "app", "a1", "xmatrix.message.text", false, false).decision, "deny")
  assert_eq(decide_mutable_message_authorization("coedit", "app", "a2", "user", "u1", "xmatrix.message.text", false, false).decision, "deny")
  assert_eq(decide_mutable_message_authorization("coedit_or_admin", "user", "u2", "system", "s", "prob", false, true).decision, "allow")
  assert_eq(decide_mutable_message_authorization("coedit_or_admin", "user", "u2", "app", "a", "k", false, false).decision, "need_admin")
  assert_eq(decide_mutable_message_authorization("author", "user", "u2", "user", "u1", "k", false, false).decision, "need_admin")
  assert_eq(decide_mutable_message_authorization("coedit_or_admin", "agent", "ag2", "app", "a", "k", false, false).decision, "deny")
  assert_eq(decide_mutable_message_authorization("author", "agent", "ag2", "user", "u1", "k", false, false).decision, "deny")

  let ann = build_put_message_annotation_json(true, 2.0, Some("t0"), "a1", "ns", "m1", "u1", "Alice", "{\"x\":1}", "t1")
  assert_true(ann.length() > 30)
  let ann2 = build_put_message_annotation_json(false, 0.0, None, "a2", "ns", "m1", "u1", "Alice", "{}", "t1")
  assert_true(ann2.length() > 30)

  assert_false(parse_live_audience_row_json(10_001.0, "[]", "[]").ok)
  let many_owners : Array[Json] = []
  for i = 0; i < 513; i = i + 1 {
    many_owners.push(jstr("u" + i.to_string()))
  }
  assert_false(parse_live_audience_row_json(1.0, "[\"u1\"]", jarr(many_owners).stringify()).ok)
  let aud = parse_live_audience_row_json(2.0, "[\"u1\",\"u2\"]", "[\"u1\"]")
  assert_true(aud.ok)

  assert_true(project_remaining_attention_json("c1", 0.0, Some("m1"), Some("mention"), 1.0, Some("t1"), FixedArray::from_array(["mention"])) is None)
  assert_true(project_remaining_attention_json("c1", 1.0, None, Some("mention"), 1.0, Some("t1"), FixedArray::from_array([])) is None)
  assert_true(project_remaining_attention_json("c1", 1.0, Some("m1"), None, 1.0, None, FixedArray::from_array([])) is None)
  assert_true(project_remaining_attention_json("c1", 2.0, Some("m1"), Some("mention"), 5.0, Some("t1"), FixedArray::from_array(["mention", "reply"])) is Some(_))

  let lr = build_message_live_routing_json(
    "c1",
    aud.json,
    "[{\"subject_id\":\"user:u1\",\"kind\":\"mention\"},{\"subject_id\":\"agent:a1\",\"kind\":\"mention\"},{\"subject_id\":\"user:u9\",\"kind\":\"mention\"}]",
    "[{\"subject_id\":\"user:u1\",\"unread_count\":1,\"message_id\":\"m1\",\"kind\":\"mention\",\"timeline_sequence\":1,\"created_at\":\"t1\",\"kinds\":[\"mention\"]}]",
    "[{\"asker_instance_id\":\"i1\",\"request_ref\":\"r1\",\"text\":\"q?\"}]",
    true,
  )
  assert_true(lr.length() > 40)

  assert_eq(extract_attachment_names_json("[{\"name\":\"a.png\"},{\"name\":\"  \"},123]").length(), 1)
  assert_eq(extract_attachment_names_json("bad").length(), 0)

  assert_true(validate_active_message_placement("s1", "s1", "active", Some("sh1")).ok)
  assert_false(validate_active_message_placement("s1", "s2", "active", Some("sh1")).ok)
  assert_false(validate_active_message_placement("s1", "s1", "active", None).ok)
  assert_true(validate_supplied_message_placement("s1", "s1", 1.0).ok)
  assert_false(validate_supplied_message_placement("s1", "s2", 1.0).ok)

  assert_true(build_replier_presentation_json(
    "{\"kind\":\"agent\",\"label\":\"A\",\"avatarUrl\":\"u\",\"agentId\":\"ag\",\"instanceId\":\"i1\"}",
    true,
    "{\"harness\":\"codex\"}",
  ).length() > 20)
  assert_true(build_replier_presentation_json("{\"name\":\"Bob\"}", false, "").length() > 10)
  assert_true(build_replier_presentation_json("{\"agentName\":\"Bot\"}", false, "").length() > 10)
  assert_true(build_replier_presentation_json("{}", false, "").length() > 10)
}
