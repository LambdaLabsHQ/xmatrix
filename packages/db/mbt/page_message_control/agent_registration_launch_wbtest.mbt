///|
test "agent_registration_launch models, norn, text, selection, prepare, burst" {
  let m1 = compute_registration_allowed_models(["a", "a", "b"], true, "c", ["a", "c"], ["c"])
  assert_eq(m1.disallowed, false)
  assert_eq(m1.models.length(), 1)
  assert_eq(m1.models[0], "c")
  assert_eq(compute_registration_allowed_models(["a"], false, "", ["b"], ["b"]).disallowed, true)
  assert_eq(compute_registration_allowed_models([], false, "", [], []).disallowed, false)

  assert_eq(parse_norn_retry_source_message_id("other").matched, false)
  assert_eq(parse_norn_retry_source_message_id("norn:a:b:1").matched, false)
  assert_eq(parse_norn_retry_source_message_id("norn:only").matched, false)
  assert_eq(parse_norn_retry_source_message_id("norn:req:0").matched, false)
  assert_eq(parse_norn_retry_source_message_id("norn:req:99999999999999999").matched, false)
  let nr = parse_norn_retry_source_message_id("norn:req1:2")
  assert_eq(nr.matched, true)
  assert_eq(nr.request_ref, "req1")
  assert_eq(nr.epoch, 2.0)

  assert_eq(validate_launch_text_field("", true, 10), false)
  assert_eq(validate_launch_text_field(" a", true, 10), false)
  assert_eq(validate_launch_text_field("abcd", true, 3), false)
  assert_eq(validate_launch_text_field("a\u{0007}", true, 10), false)
  assert_eq(validate_launch_text_field("ok", true, 10), true)

  assert_eq(validate_selected_model_selection(true, false, 0, true, true, "m", false, true), false)
  assert_eq(validate_selected_model_selection(false, true, 0, false, false, "nonempty", false, false), false)
  assert_eq(validate_selected_model_selection(false, false, 1, false, false, "m", false, false), false)
  assert_eq(validate_selected_model_selection(true, true, 0, true, true, "", false, false), true)
  assert_eq(validate_selected_model_selection(false, false, 1, false, false, "m", false, true), true)

  assert_eq(same_harness_parameter_values_json("{\"a\":\"1\"}", "{\"a\":\"1\"}"), true)
  assert_eq(same_harness_parameter_values_json("{\"a\":\"1\"}", "{\"a\":\"2\"}"), false)
  assert_eq(same_harness_parameter_values_json("{\"a\":\"1\"}", "{\"b\":\"1\"}"), false)
  assert_eq(same_harness_parameter_values_json("{\"a\":\"1\"}", "{}"), false)

  assert_eq(validate_prepare_launch_request(true, true, true, 0.0, false, false, true, false, false, true, false).error_status, 409)
  assert_eq(validate_prepare_launch_request(false, false, true, 0.0, false, false, true, false, false, true, false).error_status, 400)
  assert_eq(validate_prepare_launch_request(false, true, true, 0.0, true, false, true, false, false, true, false).error_status, 400)
  assert_eq(validate_prepare_launch_request(false, true, true, 0.0, false, false, false, false, false, true, false).error_status, 400)
  assert_eq(validate_prepare_launch_request(false, true, true, 0.0, true, true, false, false, true, false, false).error_status, 400)
  assert_eq(validate_prepare_launch_request(false, true, true, 0.0, true, true, false, false, false, true, true).error_status, 400)
  assert_eq(validate_prepare_launch_request(false, true, true, 0.0, true, true, false, false, true, true, false).ok, true)

  assert_eq(is_bare_summon_burst(None, true, false, false, false, "@bot"), false)
  assert_eq(is_bare_summon_burst(Some("@bot"), true, false, false, false, " @bot "), true)
}

///|
test "agent_registration_launch conditions, fences, skips, signedOut, routable, batch" {
  assert_eq(validate_launch_conditions_match(true, false, false, false, false, "", None, false, false, true, false, "", "h", "", "", "", false, "", "", true), false)
  assert_eq(validate_launch_conditions_match(false, true, true, false, false, "", None, false, false, true, false, "", "h", "m", "", "", false, "", "", true), false)
  assert_eq(validate_launch_conditions_match(false, false, false, false, true, "repo:a/b", Some("other"), false, false, true, false, "", "h", "", "", "", false, "", "", true), false)
  assert_eq(validate_launch_conditions_match(false, false, false, false, false, "", None, true, false, true, false, "", "h", "", "", "", false, "", "", true), false)
  assert_eq(validate_launch_conditions_match(false, false, false, false, false, "", None, false, true, false, false, "", "h", "", "", "", false, "", "", true), false)
  assert_eq(validate_launch_conditions_match(false, false, false, false, false, "", None, false, false, true, true, "h2", "h1", "", "", "", false, "", "", true), false)
  assert_eq(validate_launch_conditions_match(false, false, true, false, false, "", None, false, false, true, false, "", "h", "m1", "m2", "m3", false, "", "", true), false)
  assert_eq(validate_launch_conditions_match(false, false, false, false, false, "", None, false, false, true, false, "", "h", "", "", "", true, "high", "low", true), false)
  assert_eq(validate_launch_conditions_match(false, false, true, false, true, "repo:a/b", Some("repo:a/b"), true, true, true, true, "h1", "h1", "m1", "m1", "", true, "high", "high", true), true)

  assert_eq(evaluate_commit_intent_fence(false, true, true, "preparing", false, true, true).action, "changed")
  assert_eq(evaluate_commit_intent_fence(true, true, true, "committed", false, true, true).action, "reused")
  assert_eq(evaluate_commit_intent_fence(true, true, true, "preparing", true, true, true).action, "commit")

  assert_eq(evaluate_recover_intent_row(false, true, true, true, "preparing", true).action, "idempotency_mismatch")
  assert_eq(evaluate_recover_intent_row(true, true, true, true, "aborted", true).action, "aborted")
  assert_eq(evaluate_recover_intent_row(true, true, true, true, "preparing", false).action, "unavailable")
  assert_eq(evaluate_recover_intent_row(true, true, true, true, "preparing", true).action, "ok")

  let skips = compute_allowed_summon_skip_counts_json([" @bot "], ["@bot", "@bot", "@other", " "])
  assert_eq(str_contains(skips, "\"@bot\":1"), true)
  assert_eq(str_contains(skips, "\"@other\":1"), true)

  assert_eq(evaluate_candidate_signed_out("signed_out", true, 100.0, false, 0.0, true, 200.0), false)
  assert_eq(evaluate_candidate_signed_out("signed_out", true, 100.0, false, 0.0, false, 0.0), true)
  assert_eq(evaluate_candidate_signed_out("signed_in", true, 200.0, true, 100.0, false, 0.0), false)
  assert_eq(evaluate_candidate_signed_out("", false, 0.0, true, 100.0, true, 50.0), true)
  assert_eq(evaluate_account_billing_refusal(true, true, 200.0, true, 100.0), false)
  assert_eq(evaluate_account_billing_refusal(true, false, 0.0, true, 100.0), true)

  assert_eq(evaluate_routable_launch_plan(2, false, true, [], [], true, true).routable, false)
  assert_eq(evaluate_routable_launch_plan(1, true, false, [], [], true, true).routable, false)
  assert_eq(evaluate_routable_launch_plan(1, false, true, ["w1"], ["w2"], false, false).routable, false)
  let rp = evaluate_routable_launch_plan(1, false, true, ["repo:o/r", "w1", "w2"], ["w1"], false, false)
  assert_eq(rp.routable, true)
  assert_eq(rp.workspace_references.length(), 2)

  assert_eq(resolve_harness_update_platform("win32"), Some("windows"))
  assert_eq(resolve_harness_update_platform("darwin"), Some("unix"))
  assert_eq(resolve_harness_update_platform("other"), None)

  assert_eq(plan_reconnecting_partition(3, 1, 0, false, true).filter_to_ready, true)
  assert_eq(plan_reconnecting_partition(0, 0, 1, false, true).offline_only, true)

  assert_eq(evaluate_recheck_edited_by_actor("bad", "u1", "h", 1.0), false)
  assert_eq(evaluate_recheck_edited_by_actor("{\"editorUserId\":\"u1\",\"bodyHash\":\"h\",\"entityVersion\":2}", "u1", "h", 2.0), true)

  let batch = build_machine_workspace_batch_json("[{\"owner\":\"u1\",\"machine\":\"m1\",\"refs\":[\"w1\",\"w1\",1]},{\"owner\":\"u1\",\"machine\":\"m1\",\"refs\":[\"w2\"]},{\"owner\":\"u2\",\"machine\":\"m2\",\"refs\":[]},1]")
  assert_eq(str_contains(batch, "\"workspaceRequests\":[{\"owner\":\"u1\""), true)

  assert_eq(build_dispatched_inferred_conditions_json(0, true, true, true, true, true, "h", "m", None, None, None, None, None), None)
  let inf1 = build_dispatched_inferred_conditions_json(0, false, false, false, false, false, "codex", "m1", Some("Mac"), Some("gpt-5"), Some("high"), Some("o/r"), Some("/cwd")).unwrap()
  assert_eq(str_contains(inf1, "\"repo\":\"o/r\""), true)
  let inf2 = build_dispatched_inferred_conditions_json(1, false, false, false, false, false, "codex", "m1", None, None, None, None, Some("/cwd")).unwrap()
  assert_eq(str_contains(inf2, "\"pwd\":\"/cwd\""), true)

  let ws = project_candidate_workspaces_json(["repo:o/r", "repo:o/r2"], ["o/r", "o/r2"], "{\"o/r\":\"Desc\",\"o/r2\":\"\"}", "[{\"workspace_id\":\"w1\",\"canonical_cwd\":\"/a\",\"metadata_json\":{\"displayName\":\"D\"}},{\"workspace_id\":\"w2\",\"canonical_cwd\":\"/b\",\"metadata_json\":{}},1]", "m1")
  assert_eq(str_contains(ws, "\"description\":\"Desc\""), true)
  assert_eq(str_contains(ws, "\"description\":\"Registered workspace\""), true)
}
