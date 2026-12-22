///|
/// White-box tests for `launch_choice.mbt`.

///|
test "launch_choice budget truncation, model pairs, defaults, and quota recovery" {
  // Within budget -> None
  assert_eq(fit_routing_state_to_input_budget_json("{\"message\":\"hi\"}", "{}", 10000), None)
  assert_eq(fit_routing_state_to_input_budget_json("bad", "{}", 100), None)
  assert_eq(fit_routing_state_to_input_budget_json("[]", "{}", 1), None)

  // Drop channelContext messages then whole channelContext, then head+tail truncate message
  let mut big_msg = ""
  for i = 0; i < 600; i = i + 1 {
    let _ = i
    big_msg = big_msg + "hello world😀 "
  }
  let mut big_topic = ""
  for i = 0; i < 200; i = i + 1 {
    let _ = i
    big_topic = big_topic + "topictext!"
  }
  let ctx_state = "{\"message\":" + Json::string(big_msg).stringify() + ",\"channelContext\":{\"messages\":[\"m1\",\"m2\"],\"topic\":" + Json::string(big_topic).stringify() + "}}"
  let trimmed = fit_routing_state_to_input_budget_json(ctx_state, "{}", 5000).unwrap_or("")
  assert_eq(trimmed.contains("truncated for routing"), true)
  assert_eq(trimmed.contains("channelContextTruncated"), true)

  // Fits after dropping context messages only
  let mut big_hist = ""
  for i = 0; i < 600; i = i + 1 {
    let _ = i
    big_hist = big_hist + "abcdefghij"
  }
  let hist_state = "{\"message\":\"short\",\"channelContext\":{\"messages\":[" + Json::string(big_hist).stringify() + ",\"recent\"]}}"
  let trimmed_hist = fit_routing_state_to_input_budget_json(hist_state, "{}", 5000).unwrap_or("")
  assert_eq(trimmed_hist.contains("historyTruncated"), true)

  // Tiny budget -> empty message; small budget -> prefix ellipsis
  assert_eq(fit_routing_state_to_input_budget_json("{\"message\":\"abcdef\"}", "{}", 10).unwrap_or("").contains("\"message\":\"\""), true)
  assert_eq(fit_routing_state_to_input_budget_json("{\"message\":\"abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz0123456789\"}", "{}", 80).unwrap_or("").contains("…"), true)

  // Surrogate boundary helpers directly
  assert_eq(safe_utf16_prefix("ab", 0), "")
  assert_eq(safe_utf16_prefix("ab", 5), "ab")
  assert_eq(safe_utf16_prefix("a😀b", 2), "a")
  assert_eq(safe_utf16_suffix("ab", 0), "")
  assert_eq(safe_utf16_suffix("ab", 5), "ab")
  assert_eq(safe_utf16_suffix("a😀b", 2), "b")
  assert_eq(head_tail_routing_slice("abc", 5), "abc")

  // Model pairs & defaults & quota recovery
  let cand_declared = "{\"models\":[\"fast\",\"big\"],\"modelAliases\":{\"big\":\"big-v2\"},\"supportsRequestedEffort\":true,\"modelCatalog\":[{\"model\":\"big-v2\",\"description\":\"Big\",\"efforts\":[{\"value\":\"high\",\"description\":\"H\"}],\"quotaScopes\":[\"pro\"]},{\"model\":\"fast\",\"description\":\"Fast\",\"efforts\":[],\"isDefault\":true}]}"
  assert_eq(compute_model_pairs_json(cand_declared, "{}").contains("\"big\""), true)
  assert_eq(compute_model_pairs_json(cand_declared, "{\"model\":\"big\",\"effort\":\"high\"}").contains("\"high\""), true)
  assert_eq(compute_model_pairs_json("{\"models\":[\"m1\"]}", "{\"effort\":\"high\"}"), "[]")
  assert_eq(compute_model_pairs_json("{\"models\":[\"m1\",\"m2\"]}", "{\"model\":\"m1\"}").contains("Owner-declared"), true)

  let cand_native = "{\"models\":[],\"supportsNativeModel\":true,\"supportsDefaultModelEffort\":true,\"parameterModel\":\"def\",\"modelCatalog\":[{\"model\":\"def\",\"isDefault\":true,\"efforts\":[{\"value\":\"med\",\"description\":\"M\"}]},{\"model\":\"alt\",\"names\":[\"Alt\"],\"description\":\"AltDesc\",\"efforts\":[{\"value\":\"med\",\"description\":\"M\"}],\"quotaScopes\":[\"other\"]}]}"
  assert_eq(uses_runtime_defaults_json(cand_native, "{}"), true)
  assert_eq(uses_runtime_defaults_json(cand_native, "{\"effort\":\"med\"}"), true)
  assert_eq(uses_runtime_defaults_json("{\"models\":[],\"supportsDefaultModelEffort\":false}", "{\"effort\":\"med\"}"), false)
  assert_eq(uses_runtime_defaults_json(cand_declared, "{}"), false)
  assert_eq(compute_model_pairs_json(cand_native, "{}").contains("\"Alt: AltDesc\""), true)
  assert_eq(compute_model_pairs_json(cand_native, "{\"model\":\"Alt\",\"effort\":\"med\"}").contains("\"alt\""), true)
  assert_eq(compute_model_pairs_json("{\"models\":[],\"supportsNativeModel\":false}", "{}"), "[]")
  assert_eq(compute_model_pairs_json("{\"models\":[],\"supportsNativeModel\":true,\"supportsDefaultModelEffort\":false}", "{\"effort\":\"high\"}"), "[]")
  let cand_cat_set = "{\"models\":[],\"supportsNativeModel\":true,\"catalogModels\":[\"alt\"],\"modelCatalog\":[{\"model\":\"alt\",\"efforts\":[]}]}"
  assert_eq(compute_model_pairs_json(cand_cat_set, "{}").contains("Runtime model"), true)

  // Quota recovery
  assert_eq(select_quota_recovery_model_json(cand_native, "{\"model\":\"\",\"quotaScopes\":[\"blocked\"]}", "{\"def\":true,\"alt\":false}"), Some("alt"))
  assert_eq(select_quota_recovery_model_json(cand_native, "{\"model\":\"alt\",\"quotaScopes\":[\"other\"]}", "{\"def\":true,\"alt\":false}"), None)
  assert_eq(select_quota_recovery_model_json(cand_declared, "{\"model\":\"fast\",\"quotaScopes\":[\"pro\"]}", "{\"fast\":true,\"big-v2\":false}"), None)
}

///|
test "launch_choice headroom, joint ranking, first responder, waves, narrowing, and evidence" {
  // Headroom
  let hr0 = compute_environment_headroom(false, 0.0, false, 0.0, false, 0.0, false, 0.0, 0.0, 1.0)
  assert_eq(hr0.has_value, false)
  let hr1 = compute_environment_headroom(true, 2.0, true, 4.0, true, 20.0, true, 400.0, 1000.0, 0.3)
  assert_eq(hr1.has_value, true)
  assert_eq(hr1.value, 0.3)

  // Weigh joint ranking (both with hub and without hub, shortSample, unmeasured, startup)
  let w_in = "{\"items\":[" +
    "{\"harness\":\"codex\",\"fit\":1.0,\"hasHeadroom\":true,\"headroom\":0.8,\"quotaPace\":1.0,\"freshnessFactor\":0.9,\"startupLatencyMs\":200,\"network\":{\"attempts\":10,\"failures\":1,\"latencyP95Ms\":50,\"download\":{\"mbps\":100,\"loadedLatencyMs\":60,\"shortSample\":false},\"upload\":{\"mbps\":50,\"loadedLatencyMs\":40,\"shortSample\":false},\"hub\":{\"attempts\":10,\"failures\":0,\"latencyP95Ms\":20},\"harnesses\":{\"codex\":{\"attempts\":10,\"failures\":0,\"latencyP95Ms\":30}}}}," +
    "{\"harness\":\"codex\",\"fit\":0.8,\"hasHeadroom\":false,\"headroom\":0.0,\"quotaPace\":0.5,\"freshnessFactor\":1.0,\"startupLatencyMs\":400}," +
    "{\"harness\":\"claude\",\"fit\":0.9,\"hasHeadroom\":true,\"headroom\":0.7,\"quotaPace\":0.9,\"freshnessFactor\":1.0,\"network\":{\"attempts\":10,\"failures\":0,\"latencyP95Ms\":40,\"download\":{\"mbps\":20,\"shortSample\":true},\"upload\":{\"mbps\":20,\"shortSample\":false}}}" +
    "]}"
  let w_out = weigh_joint_ranking_json(w_in)
  assert_eq(w_out.contains("\"anyMeasured\":true"), true)
  assert_eq(weigh_joint_ranking_json("{\"items\":[{\"harness\":\"codex\",\"fit\":1.0,\"hasHeadroom\":true,\"headroom\":0.5,\"quotaPace\":1.0,\"freshnessFactor\":1.0,\"network\":{\"attempts\":10,\"failures\":0,\"latencyP95Ms\":10,\"hub\":{\"attempts\":10,\"failures\":0,\"latencyP95Ms\":10}}}]}").contains("\"anyMeasured\":true"), true)
  assert_eq(weigh_joint_ranking_json("{\"items\":[{\"harness\":\"codex\",\"fit\":1.0,\"hasHeadroom\":false,\"headroom\":0.0,\"quotaPace\":1.0,\"freshnessFactor\":1.0}]}").contains("\"anyMeasured\":false"), true)

  // Every tie-break level
  assert_eq(compare_joint_ranking_tie_break(0.1, 0.2, 0.3, 0.4, 0.5, 0.5, 0.5, 0.5, 1.0, 0, 0.2, 0.2, 0.3, 0.4, 0.5, 0.5, 0.5, 0.5, 1.0, 1) > 0.0, true)
  assert_eq(compare_joint_ranking_tie_break(0.2, 0.1, 0.3, 0.4, 0.5, 0.5, 0.5, 0.5, 1.0, 0, 0.2, 0.2, 0.3, 0.4, 0.5, 0.5, 0.5, 0.5, 1.0, 1) > 0.0, true)
  assert_eq(compare_joint_ranking_tie_break(0.2, 0.2, 0.1, 0.4, 0.5, 0.5, 0.5, 0.5, 1.0, 0, 0.2, 0.2, 0.3, 0.4, 0.5, 0.5, 0.5, 0.5, 1.0, 1) > 0.0, true)
  assert_eq(compare_joint_ranking_tie_break(0.2, 0.2, 0.3, 0.1, 0.5, 0.5, 0.5, 0.5, 1.0, 0, 0.2, 0.2, 0.3, 0.4, 0.5, 0.5, 0.5, 0.5, 1.0, 1) > 0.0, true)
  assert_eq(compare_joint_ranking_tie_break(0.2, 0.2, 0.3, 0.4, 0.4, 0.5, 0.5, 0.5, 1.0, 0, 0.2, 0.2, 0.3, 0.4, 0.5, 0.5, 0.5, 0.5, 1.0, 1) > 0.0, true)
  assert_eq(compare_joint_ranking_tie_break(0.2, 0.2, 0.3, 0.4, 0.5, 0.4, 0.5, 0.5, 1.0, 0, 0.2, 0.2, 0.3, 0.4, 0.5, 0.5, 0.5, 0.5, 1.0, 1) > 0.0, true)
  assert_eq(compare_joint_ranking_tie_break(0.2, 0.2, 0.3, 0.4, 0.5, 0.5, 0.4, 0.5, 1.0, 0, 0.2, 0.2, 0.3, 0.4, 0.5, 0.5, 0.5, 0.5, 1.0, 1) > 0.0, true)
  assert_eq(compare_joint_ranking_tie_break(0.2, 0.2, 0.3, 0.4, 0.5, 0.5, 0.5, 0.4, 1.0, 0, 0.2, 0.2, 0.3, 0.4, 0.5, 0.5, 0.5, 0.5, 1.0, 1) > 0.0, true)
  assert_eq(compare_joint_ranking_tie_break(0.2, 0.2, 0.3, 0.4, 0.5, 0.5, 0.5, 0.5, 2.0, 0, 0.2, 0.2, 0.3, 0.4, 0.5, 0.5, 0.5, 0.5, 1.0, 1) > 0.0, true)
  assert_eq(compare_joint_ranking_tie_break(0.2, 0.2, 0.3, 0.4, 0.5, 0.5, 0.5, 0.5, 1.0, 0, 0.2, 0.2, 0.3, 0.4, 0.5, 0.5, 0.5, 0.5, 1.0, 1) < 0.0, true)

  // First responder options
  let fr = plan_first_responder_options_json(
    "{\"supportsNativeModel\":true,\"supportsDefaultModelEffort\":true,\"modelCatalog\":[{\"model\":\"def\",\"isDefault\":true,\"efforts\":[{\"value\":\"high\"}]}],\"firstReplyLatencies\":[{\"model\":\"def\",\"effort\":\"high\",\"ms\":400},{\"model\":\"other\",\"effort\":\"\",\"ms\":100}]}",
    "[{\"model\":\"\",\"native\":true,\"description\":\"d\",\"effortDescription\":\"e\"}]",
  )
  assert_eq(fr.contains("\"replyMs\":400"), true)

  // Workspaces & waves: fastReply, error, single harness, multi-harness + chunking
  assert_eq(plan_launch_workspaces_and_waves_json("{\"candidates\":[],\"tags\":{},\"managedWorkspace\":false}").contains("\"error\""), true)
  assert_eq(plan_launch_workspaces_and_waves_json("{\"candidates\":[{\"key\":{\"harness\":\"codex\",\"machineId\":\"m1\"},\"supportsRepoCheckout\":true,\"workspaceReferences\":[],\"workspaces\":[]}],\"tags\":{},\"hasAnyTag\":false,\"managedWorkspace\":true,\"judgeStart\":true,\"preferFastReply\":true,\"automaticHarness\":true}").contains("\"fastReply\":true"), true)

  let mut many_cands = "["
  for i = 0; i < 6; i = i + 1 {
    if i > 0 { many_cands = many_cands + "," }
    let h = "h" + i.to_string()
    let model_fld = if i == 0 { "\"models\":[\"m1\"]" } else if i == 1 { "\"models\":[],\"catalogModels\":[\"c1\"]" } else { "\"models\":[],\"fitDefaultModelName\":\"obs1\"" }
    many_cands = many_cands + "{\"key\":{\"harness\":\"" + h + "\",\"machineId\":\"m" + i.to_string() + "\"},\"description\":\"d" + i.to_string() + "\",\"machineName\":\"Mac\"," + model_fld + ",\"workspaceReferences\":[\"w1\"],\"workspaces\":[{\"reference\":\"w1\",\"machineId\":\"m" + i.to_string() + "\",\"canonicalCwd\":\"/p\",\"description\":\"P\"}],\"supportsRepoCheckout\":false,\"runsDefault\":true,\"availablePairs\":[{\"model\":\"a\",\"native\":true},{\"model\":\"b\",\"native\":true}]}"
  }
  many_cands = many_cands + "]"
  let wave_out = plan_launch_workspaces_and_waves_json("{\"candidates\":" + many_cands + ",\"tags\":{},\"managedWorkspace\":true,\"judgeStart\":true,\"fitInstructions\":\"F:\",\"fitLevels\":[\"L0\",\"L1\"],\"startIntentInstructions\":\"I\",\"startIntentCategories\":{\"summon\":\"S\"},\"baseState\":{\"message\":\"hi\"}}")
  assert_eq(wave_out.contains("modelEffort_0"), true)
  assert_eq(wave_out.contains("fit_5"), true)

  // Single harness + repo workspace
  let single_out = plan_launch_workspaces_and_waves_json("{\"candidates\":[{\"key\":{\"harness\":\"codex\",\"machineId\":\"m1\"},\"workspaceReferences\":[\"w1\"],\"workspaces\":[{\"reference\":\"w1\",\"machineId\":\"m1\",\"repo\":\"o/r\",\"description\":\"R\"}],\"runsDefault\":false,\"availablePairs\":[{\"model\":\"m1\"}]}],\"tags\":{\"repoNormalized\":\"o/r\"},\"managedWorkspace\":false}")
  assert_eq(single_out.contains("\"modelEffort\""), true)

  // Placement evidence ranking
  let ev = build_placement_evidence_ranking_json("[{\"candidate\":{\"key\":{\"harness\":\"a\",\"machineId\":\"m1\"},\"machineName\":\"Mac\",\"description\":\"d\",\"startupLatencyMs\":100,\"startupFailedAt\":\"2026-01-01\"},\"fit\":0.5,\"headroom\":-0.1234,\"quotaPace\":0.8888,\"frontier\":true,\"utility\":0.5,\"network\":{},\"networkQuality\":0.9,\"startupQuality\":1.0},{\"candidate\":{\"key\":{\"harness\":\"b\",\"machineId\":\"m2\"},\"description\":\"\"},\"fit\":1.0,\"quotaPace\":1.0,\"frontier\":true,\"utility\":1.0}]", 1)
  assert_eq(ev.contains("\"harness\":\"b\""), true)
  assert_eq(ev.contains("-0.123"), true)

  // Narrowing cascade & text task partitioning
  assert_eq(plan_launch_candidate_narrowing_json("{\"tagHarnessRefused\":true}").contains("registration_harness_refused"), true)
  assert_eq(plan_launch_candidate_narrowing_json("{\"candidates\":[{\"harnessRefused\":true}]}").contains("registration_harness_refused"), true)
  assert_eq(plan_launch_candidate_narrowing_json("{\"hasMachine\":true,\"candidates\":[{\"machineId\":\"m1\",\"machineMatched\":true},{\"machineId\":\"m2\",\"machineMatched\":true}]}").contains("registration_machine_ambiguous"), true)
  assert_eq(plan_launch_candidate_narrowing_json("{\"hasMachine\":true,\"candidates\":[{\"machineId\":\"m1\",\"machineMatched\":false}]}").contains("registration_machine_unavailable"), true)
  assert_eq(plan_launch_candidate_narrowing_json("{\"hasMachine\":false,\"candidates\":[{\"autoAssignAllowed\":false}]}").contains("registration_machine_not_auto_assigned"), true)
  assert_eq(plan_launch_candidate_narrowing_json("{\"hasParameters\":true,\"candidates\":[{\"autoAssignAllowed\":true,\"paramsValid\":false}]}").contains("registration_parameter_unavailable"), true)
  assert_eq(plan_launch_candidate_narrowing_json("{\"hasHarness\":true,\"candidates\":[{\"autoAssignAllowed\":true,\"harnessMatched\":false}]}").contains("registration_harness_unavailable"), true)
  assert_eq(plan_launch_candidate_narrowing_json("{\"automaticHarness\":true,\"candidates\":[{\"autoAssignAllowed\":true,\"availableForAuto\":false}]}").contains("registration_harness_unavailable"), true)
  assert_eq(plan_launch_candidate_narrowing_json("{\"hasEffort\":true,\"candidates\":[{\"autoAssignAllowed\":true,\"modelOrDefaultValid\":false}]}").contains("registration_effort_unavailable"), true)
  assert_eq(plan_launch_candidate_narrowing_json("{\"hasRepo\":true,\"candidates\":[{\"autoAssignAllowed\":true,\"modelOrDefaultValid\":true,\"repoMatched\":false}]}").contains("invalid_registration_repository"), true)
  assert_eq(plan_launch_candidate_narrowing_json("{\"hasPwd\":true,\"candidates\":[{\"autoAssignAllowed\":true,\"modelOrDefaultValid\":true,\"pwdMatched\":false}]}").contains("registration_directory_unavailable"), true)
  assert_eq(plan_launch_candidate_narrowing_json("{\"nowMs\":1000,\"candidates\":[{\"autoAssignAllowed\":true,\"modelOrDefaultValid\":true,\"usedUp\":true,\"observedMs\":500,\"backMs\":900,\"retryRegistration\":{\"machineId\":\"m1\"}}]}").contains("\"quota_exhausted\""), true)
  assert_eq(plan_launch_candidate_narrowing_json("{\"applyPreferredCollaborator\":true,\"candidates\":[{\"index\":0,\"autoAssignAllowed\":true,\"modelOrDefaultValid\":true,\"usedUp\":false,\"matchesPreferred\":false},{\"index\":1,\"autoAssignAllowed\":true,\"modelOrDefaultValid\":true,\"usedUp\":false,\"matchesPreferred\":true}]}").contains("[1]"), true)

  let part = partition_automatic_text_task_indices_json("[{\"index\":0,\"eligible\":false},{\"index\":1,\"eligible\":true,\"tripped\":false,\"quotaVerified\":true},{\"index\":2,\"eligible\":true,\"tripped\":false,\"quotaVerified\":false},{\"index\":3,\"eligible\":true,\"tripped\":true,\"quotaVerified\":false}]")
  assert_eq(part.contains("\"verified\":[1]"), true)
  assert_eq(part.contains("\"unverified\":[2]"), true)
  assert_eq(part.contains("\"degraded\":[3]"), true)
}
