///|
test "runtime_control codes, cursors, phases, validation, idle sleep, reconcile" {
  assert_eq(is_presentation_quota_outage_code("53300"), true)
  assert_eq(is_presentation_quota_outage_code("57p03"), true)
  assert_eq(is_presentation_quota_outage_code("database_circuit_open"), true)
  assert_eq(is_presentation_quota_outage_code("40001"), false)

  assert_eq(parse_runtime_instance_cursor(None, false).has_cursor, false)
  assert_eq(parse_runtime_instance_cursor(Some(""), true).ok, false)
  assert_eq(parse_runtime_instance_cursor(Some("bad"), true).ok, false)
  assert_eq(parse_runtime_instance_cursor(Some("[1]"), true).ok, false)
  assert_eq(parse_runtime_instance_cursor(Some("[\"x\",\"i\"]"), true).ok, false)
  assert_eq(parse_runtime_instance_cursor(Some("[1,2]"), true).ok, false)
  assert_eq(parse_runtime_instance_cursor(Some("[0,\"i\"]"), true).ok, false)
  let c = parse_runtime_instance_cursor(Some("[2,\"inst1\"]"), true)
  assert_eq(c.ok, true)
  assert_eq(c.ordinal, 2.0)
  assert_eq(c.instance_id, "inst1")

  assert_eq(classify_stop_receipt_phase("stopped", "{\"daemonStopEvidence\":{\"schemaVersion\":1,\"kind\":\"stop_succeeded\"}}"), "confirmed")
  assert_eq(classify_stop_receipt_phase("stopping", "{}"), "accepted")
  assert_eq(classify_stop_receipt_phase("failed", "{}"), "failed")
  assert_eq(classify_stop_receipt_phase("stopped", "{}"), "unconfirmed")

  assert_eq(is_typed_registration_rejection_code("ab"), false)
  assert_eq(is_typed_registration_rejection_code("1abc"), false)
  assert_eq(is_typed_registration_rejection_code("abc-1"), false)
  assert_eq(is_typed_registration_rejection_code("reg_code_1"), true)

  assert_eq(is_diagnostic_opaque_code(""), false)
  assert_eq(is_diagnostic_opaque_code("1a"), false)
  assert_eq(is_diagnostic_opaque_code("a!"), false)
  assert_eq(is_diagnostic_opaque_code("a.b-c_1"), true)

  assert_eq(is_valid_reborn_state("waiting"), true)
  assert_eq(is_valid_reborn_state("other"), false)
  assert_eq(is_valid_runtime_mutate_kind("run_transition"), true)
  assert_eq(is_valid_runtime_mutate_kind("bad"), false)
  assert_eq(resolve_mutate_route_targets("natural_key_reserve").publish_run, false)
  assert_eq(resolve_mutate_route_targets("run_transition").publish_run, true)
  assert_eq(resolve_mutate_route_targets("instance_connect").publish_instance, true)

  assert_eq(evaluate_idle_sleep_transition(true, "running", true, false, true).action, "keep_existing")
  assert_eq(evaluate_idle_sleep_transition(false, "running", true, false, false).action, "noop_null")
  assert_eq(evaluate_idle_sleep_transition(true, "running", true, false, false).action, "update")

  assert_eq(validate_record_routing_rejections_input("bad", true, 1).ok, false)
  assert_eq(validate_record_routing_rejections_input("routing-preflight", true, 0).ok, false)
  assert_eq(validate_record_routing_rejections_input("resting-wake-rejections", true, 1).ok, true)

  assert_eq(validate_routing_rejection_item("bad!", ["k1"], "@a").ok, false)
  assert_eq(validate_routing_rejection_item("k1", ["k1"], "no_at").ok, false)
  assert_eq(validate_routing_rejection_item("k1", ["k1"], "＠bot").ok, true)

  assert_eq(validate_presentation_write_input(false, false, false, false, false, false).ok, false)
  assert_eq(validate_presentation_write_input(true, true, false, false, false, false).ok, false)
  assert_eq(validate_presentation_write_input(true, true, true, true, false, false).ok, false)
  assert_eq(validate_presentation_write_input(true, true, true, true, true, true).ok, true)

  assert_eq(decide_presentation_reconcile(true, false, false).action, "keep")
  assert_eq(decide_presentation_reconcile(false, true, false).action, "noop")
  assert_eq(decide_presentation_reconcile(false, false, true).action, "retry")
  assert_eq(decide_presentation_reconcile(false, false, false).action, "throw")
}

///|
test "runtime_control handoff, transition, connect, diagnostics, launch update, projections" {
  assert_eq(plan_handoff_fence(true, false, false).ok, false)
  assert_eq(plan_handoff_fence(false, true, true).error_code, Some("idempotent"))
  assert_eq(plan_handoff_fence(false, true, false).ok, false)
  assert_eq(plan_handoff_fence(false, false, false).ok, true)

  assert_eq(plan_instance_transition(false, true, false, false, false, "", false, false, false, false, "online", "offline", true, false, true, false, false).ok, false)
  assert_eq(plan_instance_transition(true, false, false, false, false, "", false, false, false, false, "online", "offline", true, false, true, false, false).ok, false)
  assert_eq(plan_instance_transition(true, true, true, true, true, "bad", false, false, false, false, "online", "offline", true, false, true, false, false).ok, false)
  assert_eq(plan_instance_transition(true, true, false, false, false, "", false, false, false, false, "online", "offline", true, false, true, true, false).ok, false)
  assert_eq(plan_instance_transition(true, true, true, true, true, "prepare", true, true, false, false, "offline", "online", false, true, true, false, false).ok, false)
  assert_eq(plan_instance_transition(true, true, true, true, true, "prepare", true, true, false, false, "busy", "online", true, true, true, false, false).action, "prepare")
  assert_eq(plan_instance_transition(true, true, true, true, true, "commit", true, true, true, true, "offline", "online", false, true, true, true, false).ok, false)
  assert_eq(plan_instance_transition(true, true, true, true, true, "commit", true, true, true, true, "offline", "online", false, true, true, true, true).action, "commit")
  assert_eq(plan_instance_transition(true, true, false, false, false, "", false, false, true, true, "online", "offline", true, false, true, false, false).ok, false)
  assert_eq(plan_instance_transition(true, true, false, false, false, "", false, false, false, false, "online", "offline", true, false, false, false, false).ok, false)
  assert_eq(plan_instance_transition(true, true, false, false, false, "", false, false, false, false, "online", "online", true, true, true, false, false).ok, false)
  assert_eq(plan_instance_transition(true, true, false, false, false, "", false, false, true, true, "offline", "online", false, true, true, false, false).expire_trace, true)

  assert_eq(plan_connect_instance(false, "starting", true, false, "").error_code, Some("conflict"))
  assert_eq(plan_connect_instance(true, "stopped", true, false, "").error_code, Some("agent_run_not_live"))
  assert_eq(plan_connect_instance(true, "starting", false, false, "").error_code, Some("agent_instance_not_live"))
  let conn = plan_connect_instance(true, "starting", true, true, "spawned")
  assert_eq(conn.advance_run, true)
  assert_eq(conn.advance_launch, true)

  assert_eq(validate_diagnostics_input(true, true, 10.0, false, false, 0).ok, false)
  assert_eq(validate_diagnostics_input(true, false, 0.0, false, false, 0).ok, false)
  assert_eq(validate_diagnostics_input(true, false, 10.0, true, true, 101).ok, false)
  assert_eq(validate_diagnostics_input(true, false, 10.0, true, true, 2).ok, true)

  let dpage = "{\"launches\":[{\"runId\":\"r1\",\"sourceMention\":\"@a\",\"errorMessage\":\"msg\",\"targetHarness\":\"h\",\"errorCode\":\"ok_code\",\"errorStage\":\"bad!\",\"ok\":1},{\"runId\":\"r2\"},1],\"rejections\":[{\"sourceMention\":\"@a\",\"code\":\"c\"},1],\"continuations\":[{\"sourceMention\":\"@a\",\"targetHarness\":\"h\",\"id\":\"c1\"},1],\"targets\":[{\"sourceBodyHash\":\"h\",\"sourceMention\":\"@a\",\"id\":\"t1\"},1],\"executions\":[{\"sourceBodyHash\":\"h\",\"id\":\"e1\"},1]}"
  let san1 = sanitize_diagnostics_page_json(dpage, None)
  assert_eq(str_contains(san1, "\"errorCode\":\"ok_code\""), true)
  assert_eq(str_contains(san1, "sourceMention"), false)
  let san2 = sanitize_diagnostics_page_json(dpage, Some("r1"))
  assert_eq(str_contains(san2, "\"rejections\":[]"), true)

  assert_eq(plan_agent_launch_update("connected", "admitted", true, true, false, true).action, "noop")
  assert_eq(plan_agent_launch_update("connected", "spawned", true, false, false, true).action, "late_evidence")
  assert_eq(plan_agent_launch_update("prepared", "queued", false, false, false, true).action, "update")
  assert_eq(plan_agent_launch_update("queued", "admitted", false, false, false, true).action, "update")
  assert_eq(plan_agent_launch_update("admitted", "spawned", false, false, false, true).action, "update")
  assert_eq(plan_agent_launch_update("spawned", "failed", false, false, false, true).fail_run, true)
  assert_eq(plan_agent_launch_update("failed", "prepared", false, false, false, true).action, "update")
  assert_eq(plan_agent_launch_update("connected", "connected", false, false, false, true).action, "noop")
  assert_eq(plan_agent_launch_update("cancelled", "prepared", false, false, false, true).action, "conflict")

  assert_eq(is_agent_launch_retry_eligible("failed", true, "starting", "daemon_spawn"), true)
  assert_eq(is_agent_launch_retry_eligible("queued", true, "starting", "daemon_spawn"), false)
  assert_eq(is_agent_launch_retry_eligible("failed", true, "starting", "other"), false)

  assert_eq(evaluate_reborn_target_selection(false, 1, false).error_code, Some("channel_not_found"))
  assert_eq(evaluate_reborn_target_selection(true, 2, false).error_code, Some("ambiguous_agent_name"))
  assert_eq(evaluate_reborn_target_selection(true, 0, false).error_code, Some("instance_not_found"))
  assert_eq(evaluate_reborn_target_selection(true, 1, true).error_code, Some("instance_not_found"))
  assert_eq(evaluate_reborn_target_selection(true, 1, false).ok, true)

  assert_eq(project_birthplace_from_row_json("bad") is None, true)
  assert_eq(project_birthplace_from_row_json("{\"instance_id\":\"i1\",\"source_message_id\":\"  \"}") is None, true)
  let bp = project_birthplace_from_row_json("{\"instance_id\":\"i1\",\"source_message_id\":\"m1\",\"selection_index\":\"0\",\"agent_name\":\" Bot \",\"channel_instance_id\":\"2\"}").unwrap()
  assert_eq(str_contains(bp, "\"ordinal\":2"), true)
  let bp2 = project_birthplace_from_row_json("{\"instance_id\":\"i1\",\"source_message_id\":\"m1\",\"selection_index\":1,\"channel_instance_id\":3}").unwrap()
  assert_eq(str_contains(bp2, "\"selectionIndex\":1"), true)

  assert_eq(resolve_effective_birthplace_instance_id("c1", Some(" i1 "), false, 0.0), Some("i1"))
  assert_eq(resolve_effective_birthplace_instance_id("c1", None, true, 3.0), Some("c1:3"))
  assert_eq(resolve_effective_birthplace_instance_id("c1", None, false, 0.0), None)

  let kt = project_kill_targets_page_json(
    "[{\"instance_id\":\"i1\",\"run_id\":\"r1\",\"channel_instance_id\":1,\"owner_user_id\":\"u1\",\"machine_owner_user_id\":\"u1\",\"agent_name\":\"Bot\",\"metadata_json\":{\"machineId\":\"m1\",\"hostId\":\"h1\",\"executionKey\":\"ek\",\"resumeSessionKey\":\"rk\",\"repoPool\":\"rp\",\"routedAs\":\"ra\",\"stopRequest\":{\"sourceMessageId\":\"sm1\"}}},{\"instance_id\":\"i2\",\"run_id\":\"r2\",\"channel_instance_id\":2,\"owner_user_id\":\"u1\",\"machine_owner_user_id\":\"u1\",\"agent_name\":\"Bot\",\"metadata_json\":{\"hostname\":\"hn\"}},{\"instance_id\":null},1]",
    1,
    true,
  )
  assert_eq(str_contains(kt, "\"resumeSessionKey\":\"rk\""), true)
  assert_eq(str_contains(kt, "\"cursor\":\"[1,\\\"i1\\\"]\""), true)
  let kt2 = project_kill_targets_page_json("[]", 1, false)
  assert_eq(str_contains(kt2, "\"cursor\":null"), true)

  let run_json = project_postgres_run_json("{\"run_id\":\"r1\",\"owner_user_id\":\"u1\",\"channel_id\":\"c1\",\"workspace_machine_id\":\"m1\",\"workspace_canonical_cwd\":\"/w\",\"status\":\"running\",\"version\":2,\"metadata_json\":{\"terminalError\":\" err \"},\"instance_id\":\"i1\",\"instance_status\":\"online\",\"instance_version\":3,\"instance_channel_instance_id\":4,\"created_at\":\"t1\",\"updated_at\":\"t2\",\"finished_at\":\"t3\"}")
  assert_eq(str_contains(run_json, "\"error\":\"err\""), true)
  let inst_json = project_serialized_instance_json("{\"instance_id\":\"i1\",\"run_id\":\"r1\",\"channel_id\":\"c1\",\"channel_instance_id\":1,\"workspace_machine_id\":\"m1\",\"workspace_canonical_cwd\":\"/w\",\"status\":\"online\",\"version\":1,\"run_status\":\"running\",\"has_run_metadata\":true,\"run_metadata_json\":{\"a\":1},\"agent_name\":\"Bot\",\"agent_harness\":\"codex\",\"created_at\":\"t1\",\"updated_at\":\"t2\"}")
  assert_eq(str_contains(inst_json, "\"agentHarness\":\"codex\""), true)

  assert_eq(project_agent_stop_json("bad", None) is None, true)
  assert_eq(project_agent_stop_json("{\"metadata_json\":{}}", None) is None, true)
  assert_eq(project_agent_stop_json("{\"metadata_json\":{\"stopRequest\":{\"sourceMessageId\":\"\"}}}", None) is None, true)
  assert_eq(project_agent_stop_json("{\"metadata_json\":{\"stopRequest\":{\"sourceMessageId\":\"m1\"}},\"requested_at\":\"\"}", None) is None, true)
  let stop_json = project_agent_stop_json("{\"run_id\":\"r1\",\"channel_id\":\"c1\",\"status\":\"stopped\",\"target_name\":\"\",\"channel_instance_id_str\":\"2\",\"machine_name\":\" Mac \",\"requested_at\":\"t1\",\"confirmed_at\":\"t2\",\"metadata_json\":{\"stopRequest\":{\"sourceMessageId\":\"m1\"},\"daemonStopEvidence\":{\"schemaVersion\":1,\"kind\":\"stop_succeeded\"}}}", Some("codex")).unwrap()
  assert_eq(str_contains(stop_json, "\"confirmedAt\":\"t2\""), true)

  assert_eq(validate_target_model_name(None), None)
  assert_eq(validate_target_model_name(Some("gpt-5")), Some("gpt-5"))
  assert_eq(validate_target_model_name(Some("bad\n")), None)

  let prev = check_predecessor_terminal_and_handoff(
    "{\"daemonTerminalEvidence\":{\"schemaVersion\":1,\"runId\":\"r1\",\"kind\":\"run_exited\",\"completedAt\":\"t1\"},\"instanceHandoff\":{\"schemaVersion\":1,\"runId\":\"r1\",\"instanceId\":\"i1\",\"sourceMessageId\":\"m1\",\"successorInstanceId\":\"i2\",\"transferredAt\":\"t2\"}}",
    "handoff",
    "r1",
    "i1",
    "m1",
    "i2",
  )
  assert_eq(str_contains(prev, "\"terminalAt\":\"t1\""), true)
  assert_eq(str_contains(prev, "\"handoffAt\":\"t2\""), true)
}
