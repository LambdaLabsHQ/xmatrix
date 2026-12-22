///|
test "mention chip label, subject ids, ordinal suffix, launch token, directory partition" {
  assert_eq(
    @ui_models.mention_chip_label("@yiming-hu", "Yiming Hu", Some("yiming-hu")),
    "Yiming Hu",
  )
  assert_eq(
    @ui_models.mention_chip_label(
      "@yiming-hu:new:org/repo",
      "Yiming Hu",
      Some("yiming-hu"),
    ),
    "Yiming Hu:new:org/repo",
  )
  assert_eq(
    @ui_models.mention_chip_label("@other", "Yiming Hu", Some("yiming-hu")),
    "other",
  )
  assert_eq(@ui_models.mention_chip_label("@other", "Yiming Hu", None), "other")
  assert_eq(@ui_models.mention_chip_label("  ", "Yiming Hu", Some("x")), "Yiming Hu")
  assert_eq(@ui_models.mention_chip_label("@a", "", Some("a")), "a")
  assert_eq(@ui_models.mention_chip_label("@a", "Long", Some("abc")), "a")

  assert_eq(@ui_models.mention_agent_subject_id("agent:1"), "agent:1")
  assert_eq(@ui_models.mention_agent_subject_id("ch:1"), "agent:ch:1")
  assert_eq(@ui_models.mention_status_subject_id("user:u1", "user"), "user:u1")
  assert_eq(@ui_models.mention_status_subject_id("u1", "user"), "user:u1")
  assert_eq(@ui_models.mention_status_subject_id("a1", "agent"), "agent:a1")

  assert_eq(@ui_models.mention_has_ordinal_suffix("@codex:1"), true)
  assert_eq(@ui_models.mention_has_ordinal_suffix("@codex\uFF1A12!"), true)
  assert_eq(@ui_models.mention_has_ordinal_suffix("@codex:0"), false)
  assert_eq(@ui_models.mention_has_ordinal_suffix("@codex:1abc"), false)
  assert_eq(@ui_models.mention_has_ordinal_suffix("@codex:"), false)

  assert_eq(
    @ui_models.mention_extract_written_launch_token(
      Some("@agent:1:2:once:org/repo"),
      "agent:1:2",
    ),
    Some("agent:1:2"),
  )
  assert_eq(
    @ui_models.mention_extract_written_launch_token(
      Some("@codex:new:org/repo"),
      "inst:1",
    ),
    Some("codex"),
  )
  assert_eq(
    @ui_models.mention_extract_written_launch_token(Some("@:bad"), "inst:1"),
    None,
  )
  assert_eq(@ui_models.mention_extract_written_launch_token(None, "inst:1"), None)

  let part = @ui_models.mention_directory_partition_json(
    ["codex:1", "codex", "bad:0", "bad:1x", ":1"],
    ["codex:1", "codex", "ambig", "all"],
    ["all"],
  )
  assert_true(part.contains("\"instanceKeys\":[\"codex:1\"]"))
  assert_true(part.contains("\"ambiguousNames\":[\"ambig\"]"))
}

///|
test "mention split segments, merge invocation targets, and plan composer spans" {
  let segs = @ui_models.mention_split_segments_plan_json(
    15,
    wrap_v(
      "[{\"start\":0,\"end\":2,\"valid\":false},{\"start\":3,\"end\":8,\"valid\":true},123]",
    ),
  )
  assert_eq(
    segs,
    "[{\"kind\":\"text\",\"start\":0,\"end\":3},{\"kind\":\"mention\",\"start\":3,\"end\":8,\"matchIndex\":1},{\"kind\":\"text\",\"start\":8,\"end\":15}]",
  )
  assert_eq(@ui_models.mention_split_segments_plan_json(0, ""), "[]")

  let merged = @ui_models.mention_merge_invocation_targets_json(
    wrap_v(
      "{\"entries\":[{\"launchIndex\":0,\"profile\":\"p1\",\"tokens\":[\"codex\",\"c1\"]},{\"launchIndex\":1,\"profile\":\"p2\",\"tokens\":[\"codex\",\"c2\"]},{\"launchIndex\":2,\"profile\":\"p3\",\"tokens\":[\"codex\"]},{\"launchIndex\":3,\"profile\":\"p1\",\"tokens\":[\"c1\"]}]}",
    ),
  )
  assert_true(merged.contains("\"conflicts\":[\"codex\"]"))
  assert_true(merged.contains("\"token\":\"c1\""))
  assert_true(merged.contains("\"token\":\"c2\""))
  assert_eq(
    @ui_models.mention_merge_invocation_targets_json(""),
    "{\"conflicts\":[],\"bound\":[]}",
  )

  let spans = @ui_models.mention_plan_composer_spans_json(
    wrap_v(
      "{\"handoffs\":[{\"start\":10,\"end\":25,\"kind\":\"summon\"}],\"autoLaunches\":[{\"start\":12,\"end\":18,\"kind\":\"summon\"},{\"start\":0,\"end\":5,\"kind\":\"summon\"}],\"boundDeclarations\":[{\"start\":15,\"end\":20,\"kind\":\"summon\"},{\"start\":30,\"end\":40,\"kind\":\"summon\"}],\"memberSpans\":[{\"start\":1,\"end\":4,\"kind\":\"agent\"},{\"start\":6,\"end\":9,\"kind\":\"user\"}],\"broadcastSpans\":[{\"start\":6,\"end\":9,\"kind\":\"agent\"},{\"start\":50,\"end\":54,\"kind\":\"agent\"}]}",
    ),
  )
  assert_true(spans.contains("\"start\":0"))
  assert_true(spans.contains("\"start\":6"))
  assert_true(spans.contains("\"start\":10"))
  assert_true(spans.contains("\"start\":30"))
  assert_true(spans.contains("\"start\":50"))
  assert_eq(@ui_models.mention_plan_composer_spans_json(""), "[]")
}
