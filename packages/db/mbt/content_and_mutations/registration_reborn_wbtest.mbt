///|
test "registration_reborn pool, continuation input, ordering, model selection, predecessor, wake" {
  let hex64 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  let hex32 = "0123456789abcdef0123456789abcdef"

  assert_true(validate_reborn_bounded_text(Some("abc"), "err").ok)
  assert_false(validate_reborn_bounded_text(Some(" abc "), "err").ok)
  assert_false(validate_reborn_bounded_text(None, "err").ok)

  assert_eq(validate_retained_repo_pool_json("{}").json, "null")
  assert_eq(validate_retained_repo_pool_json("bad").json, "null")
  assert_true(validate_retained_repo_pool_json(
    "{\"repoPool\":{\"repoIdentity\":\"org/repo\",\"repoKeyId\":\"" + hex64 + "\",\"slotId\":\"" + hex32 + "\"}}",
  ).ok)
  assert_false(validate_retained_repo_pool_json("{\"repoPool\":123}").ok)
  assert_false(validate_retained_repo_pool_json("{\"repoPool\":{\"extra\":1}}").ok)
  assert_false(validate_retained_repo_pool_json("{\"repoPool\":{\"repoIdentity\":1}}").ok)
  assert_false(validate_retained_repo_pool_json(
    "{\"repoPool\":{\"repoIdentity\":\"a\\nb\",\"repoKeyId\":\"" + hex64 + "\",\"slotId\":\"" + hex32 + "\"}}",
  ).ok)

  let ci = validate_continuation_input_json(
    "{\"commandId\":\"c1\",\"actorUserId\":\"u1\",\"channelId\":\"ch1\",\"sourceMessageId\":\"m1\",\"sourceInstanceId\":\"i1\",\"declarationRequestId\":\"d1\",\"sourceMention\":\"@a:1\",\"prompt\":\"hi\",\"quotaRetry\":{\"id\":1},\"preferredRuntimeModel\":\"gpt-5\"}",
  )
  assert_true(ci.ok)
  assert_false(validate_continuation_input_json("bad").ok)
  assert_false(validate_continuation_input_json("{\"preferredRuntimeModel\":1}").ok)
  assert_false(validate_continuation_input_json("{\"preferredRuntimeModel\":\" x\"}").ok)
  assert_false(validate_continuation_input_json("{\"commandId\":\"\"}").ok)
  assert_false(validate_continuation_input_json("{\"commandId\":\"c\",\"actorUserId\":\"\"}").ok)
  assert_false(validate_continuation_input_json("{\"commandId\":\"c\",\"actorUserId\":\"u\",\"channelId\":\"\"}").ok)
  assert_false(validate_continuation_input_json("{\"commandId\":\"c\",\"actorUserId\":\"u\",\"channelId\":\"ch\",\"sourceMessageId\":\"\"}").ok)
  assert_false(validate_continuation_input_json("{\"commandId\":\"c\",\"actorUserId\":\"u\",\"channelId\":\"ch\",\"sourceMessageId\":\"m\",\"sourceInstanceId\":\"\"}").ok)
  assert_false(validate_continuation_input_json("{\"commandId\":\"c\",\"actorUserId\":\"u\",\"channelId\":\"ch\",\"sourceMessageId\":\"m\",\"sourceInstanceId\":\"i\",\"declarationRequestId\":\"\"}").ok)

  let ord = auto_handoff_successor_order_json(
    "[{\"harness\":\"codex\",\"sharesSourcePool\":false,\"quotaPace\":0.5},{\"harness\":\"claude\",\"sharesSourcePool\":false,\"quotaPace\":1.0},{\"harness\":\"gemini\",\"sharesSourcePool\":false},{\"harness\":\"same\",\"sharesSourcePool\":true,\"quotaPace\":2.0},{\"harness\":\"empty\",\"sharesSourcePool\":false,\"quotaPace\":0.0}]",
  )
  assert_eq(ord.length(), 3)
  assert_eq(ord[0], "claude")
  assert_eq(ord[1], "gemini")
  assert_eq(ord[2], "codex")

  assert_true(validate_handoff_preconditions(false, Some("agent_mention")).ok)
  assert_false(validate_handoff_preconditions(true, None).ok)
  assert_false(validate_handoff_preconditions(false, Some("management_space")).ok)
  assert_false(validate_handoff_preconditions(false, Some("direct_conversation")).ok)

  assert_true(validate_managed_workspace_route("sp:1", Some(".xmatrix-management/sp:1")).ok)
  assert_false(validate_managed_workspace_route("bad$key", Some(".xmatrix-management/bad$key")).ok)
  assert_false(validate_managed_workspace_route("", Some(".xmatrix-management/")).ok)
  assert_false(validate_managed_workspace_route("sp:1", Some("/other")).ok)

  assert_false(plan_resume_model_selection_json(
    false, Some("m1"), None, None, None, Some(""), false, "{}", false, None, None, None, false,
  ).ok)
  assert_true(plan_resume_model_selection_json(
    false, Some("m1"), Some("mr1"), None, None, Some("m2"), false, "{\"m2\":\"alias-m2\"}", false, None, None, None, false,
  ).ok)
  assert_true(plan_resume_model_selection_json(
    false, Some("m1"), None, None, None, None, false, "{}", false, None, None, None, false,
  ).ok)
  assert_true(plan_resume_model_selection_json(
    true, None, None, Some("p1"), Some("orig"), Some("p2"), true, "{}", false, None, None, None, false,
  ).ok)
  assert_true(plan_resume_model_selection_json(
    true, None, None, Some("p1"), None, Some(""), false, "{}", false, None, None, None, false,
  ).ok)
  assert_true(plan_resume_model_selection_json(
    true, None, None, Some("p1"), None, None, false, "{}", false, None, None, None, false,
  ).ok)
  assert_false(plan_resume_model_selection_json(
    true, None, None, None, None, None, false, "{}", true, Some("mk1"), Some("mk2"), Some(".xmatrix-management/mk1"), false,
  ).ok)

  let sw1 = build_continuation_spawn_workspace_json(
    "{\"canonicalCwd\":\".xmatrix-management/k1\"}", "u1", "m1", "h1", true, Some("k1"), None, "t1",
  )
  assert_true(sw1.length() > 20)
  let sw2 = build_continuation_spawn_workspace_json(
    "{\"remoteRepo\":\"org/r\",\"managedWorkspaceKey\":\"k1\",\"repoPool\":{\"slotId\":\"s1\"}}",
    "u1", "m1", "h1", false, None, None, "t1",
  )
  assert_true(sw2.length() > 20)
  let sw3 = build_continuation_spawn_workspace_json(
    "{\"canonicalCwd\":\"/tmp/ws\"}", "u1", "m1", "", false, None, Some("WS"), "t1",
  )
  assert_true(sw3.length() > 20)

  let pred = project_predecessor_row_json(
    "{\"b_space\":\"sp1\",\"b_owner\":\"u1\",\"b_machine\":\"m1\",\"b_harness\":\"codex\",\"owner_user_id\":\"u1\",\"run_id\":\"r1\",\"channel_instance_id\":1,\"workspace_canonical_cwd\":\"/ws\",\"instance_model\":\"m\",\"instance_models\":[],\"metadata_json\":{\"useRuntimeDefaultModel\":true,\"requestedRuntimeModel\":\"rm\",\"preferredRuntimeModel\":\"pm\",\"originalRuntimeModel\":\"om\",\"wakeRuntimeModel\":\"wm\",\"wakeRuntimeEffort\":\"high\",\"modelResource\":\"mr\",\"hostname\":\"hn\",\"hostId\":\"hi\",\"managedWorkspaceKey\":\"mk\",\"checkedOutRepos\":[\"r1\",\"\"],\"remoteRepo\":\"org/r\",\"routedAs\":\"a\",\"agentName\":\"ag\",\"instanceHandoff\":{\"successorInstanceId\":\"i2\"},\"repoPool\":{\"repoIdentity\":\"org/r\",\"repoKeyId\":\"" + hex64 + "\",\"slotId\":\"" + hex32 + "\"}}}",
    "sp1", "ch1", "i1",
  )
  assert_true(pred.ok)
  assert_false(project_predecessor_row_json("bad", "sp1", "ch1", "i1").ok)
  assert_false(project_predecessor_row_json("{\"b_space\":\"other\"}", "sp1", "ch1", "i1").ok)
  assert_false(project_predecessor_row_json("{\"b_space\":\"sp1\",\"metadata_json\":{\"repoPool\":1}}", "sp1", "ch1", "i1").ok)

  assert_eq(classify_switch_target_state("starting", None), "starting")
  assert_eq(classify_switch_target_state("running", None), "running")
  assert_eq(classify_switch_target_state("stopping", None), "running")
  assert_eq(classify_switch_target_state("completed", Some("sleeping")), "asleep")
  assert_eq(classify_switch_target_state("completed", Some("interrupted")), "asleep")
  assert_eq(classify_switch_target_state("completed", None), "stopped")

  assert_true(validate_wake_effort_value("high").ok)
  assert_false(validate_wake_effort_value("   ").ok)
  assert_false(validate_wake_effort_value("a\nb").ok)

  assert_true(parse_pending_switch_receipt_json("{\"sourceMessageId\":\"m1\",\"target\":\"t1\",\"kind\":\"effort\",\"selected\":\"high\",\"previousValue\":\"low\"}", "x") is Some(_))
  assert_true(parse_pending_switch_receipt_json("{\"sourceMessageId\":\"m1\",\"target\":\"t1\"}", "x") is Some(_))
  assert_true(parse_pending_switch_receipt_json("bad", "x") is None)
  assert_true(parse_pending_switch_receipt_json("{\"target\":\"t1\"}", "x") is None)
  assert_true(parse_pending_switch_receipt_json("{\"sourceMessageId\":\"m1\"}", "x") is None)

  assert_true(is_candidate_signed_out(Some("signed_out"), false, false, 0.0, false, 0.0))
  assert_true(is_candidate_signed_out(Some("signed_in"), true, true, 100.0, true, 50.0))
  assert_false(is_candidate_signed_out(Some("signed_in"), true, true, 100.0, true, 150.0))

  let wid = build_wake_refused_identity_json(2.0, Some("Codex"), Some("codex"), Some("Codex"), "i1")
  assert_true(wid.length() > 10)
}

///|
test "registration_reborn pass 2 pending choice, successor metadata, spawn payload merge" {
  assert_true(build_active_pending_choice_json("model", "  ", None, false, None, None, None, None) is None)
  let pc1 = build_active_pending_choice_json("model", "gpt-5", Some("m1"), true, Some("sw1"), Some("m1"), Some("@a:1"), Some("gpt-4"))
  assert_true(pc1 is Some(_))
  let pc2 = build_active_pending_choice_json("effort", "high", None, false, None, None, None, None)
  assert_true(pc2 is Some(_))

  let sm1 = build_resume_successor_metadata_json(
    "{\"model\":\"m1\",\"hostId\":\"h1\",\"machineId\":\"mc1\",\"executionKey\":\"ek\",\"resumeSessionKey\":\"rs\",\"spawnControlId\":\"sc\",\"sourceInstanceId\":\"i1\",\"displayName\":\"A\",\"actorUserId\":\"u1\",\"sourceMessageId\":\"m1\",\"modelResource\":\"mr\",\"preferredRuntimeModel\":\"pm\",\"originalRuntimeModel\":\"om\",\"handedOff\":true,\"managedWorkspaceKey\":\"mk\",\"checkedOutRepos\":[\"r1\"],\"wakeRuntimeEffort\":\"high\"}",
  )
  assert_true(sm1.length() > 50)
  let sm2 = build_resume_successor_metadata_json(
    "{\"model\":\"\",\"hostId\":\"\",\"machineId\":\"mc1\",\"executionKey\":\"ek\",\"spawnControlId\":\"sc\",\"sourceInstanceId\":\"i1\",\"displayName\":\"A\",\"actorUserId\":\"u1\",\"sourceMessageId\":\"m1\",\"preferredRuntimeModel\":\"pm\",\"remoteRepo\":\"org/r\"}",
  )
  assert_true(sm2.length() > 50)

  let mp1 = merge_successor_spawn_payload_json("{\"a\":1,\"context\":{\"requestedModel\":\"old\"}}", "{\"k\":1}", Some("new"))
  assert_true(mp1.length() > 20)
  let mp2 = merge_successor_spawn_payload_json("{\"a\":1,\"context\":{\"requestedModel\":\"old\"}}", "{\"k\":1}", None)
  assert_true(mp2.length() > 20)
}
