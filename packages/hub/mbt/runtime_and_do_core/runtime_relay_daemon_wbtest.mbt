///|
/// Comprehensive white-box unit tests for `relay_runtime.mbt` and `machine_daemon_port.mbt`.

///|
test "relay_runtime: admit, bounded id, presence, trace, retry, switch, inbox, control, interrupt, observable" {
  assert_eq(relay_runtime_admit_cell(false, "", ""), "upgrade_required")
  assert_eq(relay_runtime_admit_cell(true, "user-1", "user-1"), "admitted")
  assert_eq(relay_runtime_admit_cell(true, "user-1", "user-2"), "foreign_cell")
  assert_eq(relay_runtime_bounded_id(" abc ", 10), "abc")
  assert_eq(relay_runtime_bounded_id("   ", 10), "")
  // Agent presence query
  assert_false(json_bool_or(parse_json_obj(relay_runtime_parse_agent_presence_query_json(true, "a1", false, "", false, "", false, "")).unwrap(), "ok", true))
  let pq1 = parse_json_obj(relay_runtime_parse_agent_presence_query_json(true, "a1", true, "r1", true, "i1", true, "c1")).unwrap()
  assert_true(json_bool_or(pq1, "ok", false))
  let pq2 = parse_json_obj(relay_runtime_parse_agent_presence_query_json(false, "", false, "", false, "", true, "c1")).unwrap()
  assert_true(json_bool_or(pq2, "ok", false))
  let pq3 = parse_json_obj(relay_runtime_parse_agent_presence_query_json(false, "", false, "", false, "", false, "")).unwrap()
  assert_true(json_bool_or(pq3, "ok", false))
  // Agent trace query
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_agent_trace_query_json("i1", 10.0, 100, true, "received", true, true, true, true, true, 500.0, 5000)).unwrap(), "ok", false))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_agent_trace_query_json("i1", 0.0, 100, false, "", false, false, false, false, false, 0.0, 5000)).unwrap(), "ok", true))
  // Turn retry
  assert_false(relay_runtime_validate_turn_retry_json("bad"))
  assert_false(relay_runtime_validate_turn_retry_json("{\"runId\":\"r\"}"))
  assert_false(relay_runtime_validate_turn_retry_json("{\"runId\":\"r\",\"instanceId\":\"i\",\"ownerUserId\":\"u\",\"channelId\":\"c\"}"))
  assert_false(relay_runtime_validate_turn_retry_json("{\"runId\":\"r\",\"instanceId\":\"i\",\"ownerUserId\":\"u\",\"channelId\":\"c\",\"message\":{\"type\":\"x\"}}"))
  assert_false(relay_runtime_validate_turn_retry_json("{\"runId\":\"r\",\"instanceId\":\"i\",\"ownerUserId\":\"u\",\"channelId\":\"c\",\"message\":{\"type\":\"agent_turn_retry_decision\",\"action\":\"stop\",\"requestId\":\"r\"}}"))
  assert_true(relay_runtime_validate_turn_retry_json("{\"runId\":\"r\",\"instanceId\":\"i\",\"ownerUserId\":\"u\",\"channelId\":\"c\",\"message\":{\"type\":\"agent_turn_retry_decision\",\"action\":\"stop\",\"requestId\":\"r\",\"operationId\":\"o\",\"threadId\":\"t\",\"turnId\":\"tu\",\"attemptToken\":\"at\"}}"))
  // Switch continuation
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_switch_continuation_json("bad")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_switch_continuation_json("{\"channelId\":\"c\",\"instanceId\":\"i\",\"prompt\":\"hi\",\"requestIds\":[\"\",1]}")).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_switch_continuation_json("{\"channelId\":\"c\",\"instanceId\":\"i\",\"prompt\":\"hi\",\"requestIds\":[\"r1\"]}")).unwrap(), "ok", false))
  // Inbox wake
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_inbox_wake_json("bad")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_inbox_wake_json("{\"channelId\":\"c\",\"instanceId\":\"i\"}")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_inbox_wake_json("{\"channelId\":\"c\",\"instanceId\":\"i\",\"wake\":{\"type\":\"other\"}}")).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_inbox_wake_json("{\"channelId\":\"c\",\"instanceId\":\"i\",\"wake\":{\"type\":\"agent_inbox_wake\",\"channelId\":\"c\",\"inboxId\":\"in1\",\"wakeKind\":\"wk\",\"sourceBlockId\":\"sb1\",\"payload\":{\"a\":1}}}")).unwrap(), "ok", false))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_inbox_wake_json("{\"channelId\":\"c\",\"instanceId\":\"i\",\"wake\":{\"type\":\"agent_inbox_wake\",\"channelId\":\"c\",\"inboxId\":\"in1\",\"wakeKind\":\"wk\",\"payload\":{\"a\":1}}}")).unwrap(), "ok", false))
  // Control switch
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_control_switch_json("bad")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_control_switch_json("{\"channelId\":\"c\",\"target\":\"t\",\"kind\":\"bad\"}")).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_control_switch_json("{\"channelId\":\"c\",\"target\":\"t\",\"kind\":\"model\",\"value\":\"sonnet\",\"reportedModels\":[\"sonnet\"],\"awaitStarting\":true,\"includeSwitchReceipt\":true}")).unwrap(), "ok", false))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_control_switch_json("{\"channelId\":\"c\",\"target\":\"t\",\"kind\":\"effort\"}")).unwrap(), "ok", false))
  // Turn interrupt
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_turn_interrupt_json("bad")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_turn_interrupt_json("{\"channelId\":\"c\",\"instanceIds\":[\"\",1]}")).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_turn_interrupt_json("{\"channelId\":\"c\",\"instanceIds\":[\"i1\"],\"reason\":\"stop\"}")).unwrap(), "ok", false))
  // Observable event
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_observable_event_json(false, "bad")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_observable_event_json(false, "{}")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_observable_event_json(false, "{\"event\":{\"type\":\"t\",\"id\":\"1\"}}")).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_observable_event_json(false, "{\"userId\":\"u1\",\"event\":{\"type\":\"t\",\"id\":\"1\"}}")).unwrap(), "ok", false))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_observable_event_json(true, "{\"event\":{\"type\":\"t\",\"id\":\"1\"}}")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_observable_event_json(true, "{\"recipientUserIds\":[\"u1\",\"\"],\"event\":{\"type\":\"t\",\"id\":\"1\"}}")).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_observable_event_json(true, "{\"recipientUserIds\":[\"u1\",\"u1\",\"u2\"],\"event\":{\"type\":\"t\",\"id\":\"1\"}}")).unwrap(), "ok", false))
}

///|
test "relay_runtime: machine control validators, committed event planner, human fanout" {
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("claim", "bad")).unwrap(), "ok", true))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("claim", "{}")).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("claim", "{\"ownerUserId\":\"u1\",\"machineId\":\"m1\",\"hostId\":\"h1\"}")).unwrap(), "ok", false))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("deliver", "{\"ownerUserId\":\"u1\",\"machineId\":\"m1\",\"connectionEpoch\":1,\"commands\":[1]}")).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("deliver", "{\"ownerUserId\":\"u1\",\"machineId\":\"m1\",\"connectionEpoch\":1,\"commands\":[{\"type\":\"x\"}]}")).unwrap(), "ok", false))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("wait", "{\"ownerUserId\":\"u1\",\"machineId\":\"m1\",\"waitMs\":0}")).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("wait", "{\"ownerUserId\":\"u1\",\"machineId\":\"m1\",\"waitMs\":100}")).unwrap(), "ok", false))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("cli_update", "{}")).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("cli_update", "{\"ownerUserId\":\"u1\",\"machineId\":\"m1\",\"requestId\":\"r1\"}")).unwrap(), "ok", false))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("standby_status", "{}")).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("standby_status", "{\"ownerUserId\":\"u1\",\"machineIds\":[\"m1\",\"\",1]}")).unwrap(), "ok", false))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("standby_status", "{\"ownerUserId\":\"u1\"}")).unwrap(), "ok", false))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("warm_standby", "{}")).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("warm_standby", "{\"ownerUserId\":\"u1\",\"machineId\":\"m1\",\"command\":{\"type\":\"machine_warm_standby\"}}")).unwrap(), "ok", false))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("handoff_relay", "{}")).unwrap(), "ok", true))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("handoff_relay", "{\"ownerUserId\":\"u1\",\"machineId\":\"m1\",\"transferId\":\"t1\",\"pipePath\":\"/p\",\"pipeToken\":\"tok\"}")).unwrap(), "ok", false))
  assert_true(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("browser_read_wait", "{\"ownerUserId\":\"u1\",\"requestId\":\"r1\",\"channelId\":\"c1\",\"target\":\"t\",\"agentName\":\"a\"}")).unwrap(), "ok", false))
  assert_false(json_bool_or(parse_json_obj(relay_runtime_validate_machine_control_json("unknown", "{}")).unwrap(), "ok", true))
  // Committed event planner
  assert_eq(json_num_opt(parse_json_obj(relay_runtime_plan_committed_event_json(0, "{}", false, 0.0, false, 0.0, "unknown", false, 0.0, "", "")).unwrap(), "status"), Some(413.0))
  assert_eq(json_num_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "bad", false, 0.0, false, 0.0, "unknown", false, 0.0, "", "")).unwrap(), "status"), Some(400.0))
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{}", false, 0.0, false, 0.0, "unknown", false, 0.0, "", "")).unwrap(), "error"), Some("Invalid committed event envelope"))
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"c1\",\"changeSeq\":1,\"event\":{\"type\":\"trace_access_requested\"}}", false, 0.0, false, 0.0, "unknown", false, 0.0, "", "")).unwrap(), "error"), Some("Invalid trace access committed event"))
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"c1\",\"changeSeq\":1,\"event\":{\"type\":\"space_channel_catalog_changed\"}}", false, 0.0, false, 0.0, "unknown", false, 0.0, "", "")).unwrap(), "error"), Some("Invalid Channel catalog committed event"))
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"c1\",\"changeSeq\":1,\"event\":{\"type\":\"workspace_resource_changed\"}}", false, 0.0, false, 0.0, "pages", false, 0.0, "", "")).unwrap(), "reason"), Some("message"))
  // Bad recipients (empty, non-string, blank)
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"workspace-resource\",\"changeSeq\":1,\"event\":{},\"recipientPrincipalIds\":[]}", false, 0.0, true, 1.0, "pages", false, 0.0, "", "")).unwrap(), "reason"), Some("recipients"))
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"c1\",\"changeSeq\":1,\"event\":{},\"recipientPrincipalIds\":[\"\"]}", false, 0.0, false, 0.0, "unknown", false, 0.0, "", "")).unwrap(), "error"), Some("Invalid committed event recipients"))
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"c1\",\"changeSeq\":1,\"event\":{},\"recipientPrincipalIds\":[1]}", false, 0.0, false, 0.0, "unknown", false, 0.0, "", "")).unwrap(), "error"), Some("Invalid committed event recipients"))
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"c1\",\"changeSeq\":1,\"event\":{},\"recipientPrincipalIds\":\"bad\"}", false, 0.0, false, 0.0, "unknown", false, 0.0, "", "")).unwrap(), "error"), Some("Invalid committed event recipients"))
  // Catalog publish & fail
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"space-channel-catalog\",\"changeSeq\":2,\"event\":{},\"recipientPrincipalIds\":[\"u1\"]}", true, 2.0, false, 0.0, "unknown", false, 0.0, "", "")).unwrap(), "action"), Some("publish_catalog"))
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"wrong\",\"changeSeq\":2,\"event\":{},\"recipientPrincipalIds\":[\"u1\"]}", true, 2.0, false, 0.0, "unknown", false, 0.0, "", "")).unwrap(), "action"), Some("error"))
  // Workspace publish & each rejection branch
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"workspace-resource\",\"changeSeq\":2,\"event\":{},\"recipientPrincipalIds\":[\"u1\"],\"extra\":1}", false, 0.0, true, 2.0, "pages", false, 0.0, "", "")).unwrap(), "reason"), Some("envelope"))
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"wrong\",\"changeSeq\":2,\"event\":{},\"recipientPrincipalIds\":[\"u1\"]}", false, 0.0, true, 2.0, "pages", false, 0.0, "", "")).unwrap(), "reason"), Some("channel"))
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"workspace-resource\",\"changeSeq\":1,\"event\":{},\"recipientPrincipalIds\":[\"u1\"]}", false, 0.0, true, 2.0, "pages", false, 0.0, "", "")).unwrap(), "reason"), Some("revision"))
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"workspace-resource\",\"changeSeq\":2,\"event\":{},\"recipientPrincipalIds\":[\"u1\"]}", false, 0.0, true, 2.0, "pages", false, 0.0, "", "")).unwrap(), "action"), Some("publish_workspace"))
  // Trace publish & fail
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"trace-access\",\"changeSeq\":3,\"event\":{},\"recipientPrincipalIds\":[\"u1\",\"u2\"]}", false, 0.0, false, 0.0, "unknown", true, 3.0, "u1", "u2")).unwrap(), "action"), Some("publish_trace"))
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"trace-access\",\"changeSeq\":3,\"event\":{},\"recipientPrincipalIds\":[\"u1\"]}", false, 0.0, false, 0.0, "unknown", true, 3.0, "u1", "u1")).unwrap(), "action"), Some("publish_trace"))
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"trace-access\",\"changeSeq\":3,\"event\":{},\"recipientPrincipalIds\":[\"u1\",\"u1\"]}", false, 0.0, false, 0.0, "unknown", true, 3.0, "u1", "u1")).unwrap(), "action"), Some("error"))
  // Unsupported
  assert_eq(json_str_opt(parse_json_obj(relay_runtime_plan_committed_event_json(10, "{\"channelId\":\"c1\",\"changeSeq\":1,\"event\":{}}", false, 0.0, false, 0.0, "unknown", false, 0.0, "", "")).unwrap(), "error"), Some("Unsupported committed event"))
  // Human fanout
  assert_eq(json_num_opt(parse_json_obj(relay_runtime_plan_human_fanout_json("X", false, "fanout_limit", 0, 0, false)).unwrap(), "status"), Some(429.0))
  assert_eq(json_num_opt(parse_json_obj(relay_runtime_plan_human_fanout_json("X", false, "bad", 0, 0, false)).unwrap(), "status"), Some(400.0))
  assert_eq(json_num_opt(parse_json_obj(relay_runtime_plan_human_fanout_json("X", true, "", 1, 1, true)).unwrap(), "status"), Some(503.0))
  assert_eq(json_num_opt(parse_json_obj(relay_runtime_plan_human_fanout_json("X", true, "", 2, 0, true)).unwrap(), "status"), Some(200.0))
}

///|
test "machine_daemon_port: route identity, offline, recency, binding, caps, heal, silence, rehydrate, sole, standby, dispatch, gate" {
  assert_true(machine_daemon_same_route_identity("u1", "m1", "u1", "m1"))
  assert_false(machine_daemon_same_route_identity("u1", "m1", "u1", "m2"))
  assert_eq(machine_daemon_route_key("u1", "m1"), "[\"u1\",\"m1\"]")
  assert_true(machine_daemon_should_persist_offline(4004, 0))
  assert_true(machine_daemon_should_persist_offline(4005, 0))
  assert_false(machine_daemon_should_persist_offline(4001, 0))
  assert_false(machine_daemon_should_persist_offline(4004, 1))
  assert_eq(machine_daemon_compare_recency(1.0, 5.0, 2.0, 5.0), -1)
  assert_eq(machine_daemon_compare_recency(2.0, 5.0, 1.0, 5.0), 1)
  assert_eq(machine_daemon_compare_recency(2.0, 1.0, 2.0, 5.0), -1)
  assert_eq(machine_daemon_compare_recency(2.0, 6.0, 2.0, 5.0), 1)
  assert_eq(machine_daemon_compare_recency(2.0, 5.0, 2.0, 5.0), 0)
  assert_true(machine_daemon_validate_connect_binding("tok", "Mac", "m1", "u1", "a@b", "m1", "u1", "a@b", "m1"))
  assert_false(machine_daemon_validate_connect_binding(" ", "Mac", "m1", "u1", "a@b", "m1", "u1", "a@b", "m1"))
  assert_eq(machine_daemon_clean_capabilities_json("[\" b \",\"a\",\"b\",\"\",1]"), "[\"a\",\"b\"]")
  assert_eq(machine_daemon_clean_capabilities_json("bad"), "[]")
  assert_false(json_bool_or(parse_json_obj(machine_daemon_plan_catalog_heal_json(false, true, false, false, 0.0, 100.0, 60.0)).unwrap(), "shouldHeal", true))
  assert_false(json_bool_or(parse_json_obj(machine_daemon_plan_catalog_heal_json(true, true, false, true, 200.0, 100.0, 60.0)).unwrap(), "shouldHeal", true))
  let ch = parse_json_obj(machine_daemon_plan_catalog_heal_json(true, true, false, true, 50.0, 100.0, 60.0)).unwrap()
  assert_true(json_bool_or(ch, "shouldHeal", false))
  assert_eq(json_num_opt(ch, "nextNotBeforeMs"), Some(160.0))
  let es = parse_json_arr(machine_daemon_plan_evict_silent_json(
    "[{\"index\":0,\"skip\":true},{\"index\":1,\"skip\":false,\"answeredMs\":900,\"connectedMs\":800},{\"index\":2,\"skip\":false,\"answeredMs\":100,\"connectedMs\":100},null]",
    1000.0, 200.0,
  )).unwrap()
  assert_eq(es.length(), 1)
  assert_eq(json_str_opt(parse_json_obj(machine_daemon_plan_rehydrate_route_json(100.0, 100.0, "[{\"seenMs\":50,\"connMs\":50},{\"seenMs\":200,\"connMs\":200},null]")).unwrap(), "action"), Some("evict_incoming"))
  assert_eq(json_str_opt(parse_json_obj(machine_daemon_plan_rehydrate_route_json(300.0, 300.0, "[{\"seenMs\":50,\"connMs\":50}]")).unwrap(), "action"), Some("install_incoming"))
  let sr0 = parse_json_obj(machine_daemon_plan_resolve_sole_route_json("[]")).unwrap()
  assert_eq(json_num_opt(sr0, "winnerIndex"), Some(-1.0))
  let sr1 = parse_json_obj(machine_daemon_plan_resolve_sole_route_json("[{\"index\":7}]")).unwrap()
  assert_eq(json_num_opt(sr1, "winnerIndex"), Some(7.0))
  let sr2 = parse_json_obj(machine_daemon_plan_resolve_sole_route_json("[{\"index\":1,\"seenMs\":10,\"connMs\":10},{\"index\":2,\"seenMs\":50,\"connMs\":10},{\"index\":3,\"seenMs\":20,\"connMs\":10},null]")).unwrap()
  assert_eq(json_num_opt(sr2, "winnerIndex"), Some(2.0))
  assert_eq(json_arr_opt(sr2, "evictIndices").unwrap().length(), 2)
  let sb = parse_json_obj(machine_daemon_plan_standby_slots_json(
    "[{\"hasActivationPhase\":true,\"isOpen\":true,\"ownerUserId\":\"u1\",\"machineId\":\"m1\"},{\"hasActivationPhase\":false,\"isOpen\":true,\"ownerUserId\":\"u2\",\"machineId\":\"m1\"},{\"hasActivationPhase\":false,\"isOpen\":true,\"ownerUserId\":\"u1\",\"machineId\":\"m2\"},{\"hasActivationPhase\":false,\"isOpen\":true,\"ownerUserId\":\"u1\",\"machineId\":\"m1\",\"connectionEpoch\":2,\"warmCapable\":true,\"slots\":[{\"k\":1}]},{\"hasActivationPhase\":false,\"isOpen\":true,\"ownerUserId\":\"u1\",\"machineId\":\"m1\",\"connectionEpoch\":1,\"warmCapable\":false,\"slots\":null},null]",
    "u1", "[\"m1\"]",
  )).unwrap()
  assert_true(sb.contains("m1"))
  assert_false(sb.contains("m2"))
  assert_eq(json_str_opt(parse_json_obj(machine_daemon_plan_dispatch_gate_json(true, "unregister")).unwrap(), "code"), Some("machine_activation_fenced"))
  assert_eq(json_str_opt(parse_json_obj(machine_daemon_plan_dispatch_gate_json(false, "machine_activation_prepare")).unwrap(), "code"), Some("machine_activation_context_required"))
  assert_eq(json_str_opt(parse_json_obj(machine_daemon_plan_dispatch_gate_json(false, "machine_standby_status")).unwrap(), "action"), Some("standby_status"))
  assert_true(json_bool_or(parse_json_obj(machine_daemon_plan_dispatch_gate_json(false, "machine_text_task_result")).unwrap(), "needsDeferredCompletion", false))
  let dp1 = parse_json_obj(machine_daemon_plan_dispatch_post_json(true, "machine_activation_advance", false, false, "", true, "stable_granted", true)).unwrap()
  assert_true(json_bool_or(dp1, "clearPhase", false))
  assert_true(json_bool_or(dp1, "installSoleAndCatchup", false))
  let dp2 = parse_json_obj(machine_daemon_plan_dispatch_post_json(true, "machine_stop_result", false, true, " inst-1 ", false, "", false)).unwrap()
  assert_true(json_bool_or(dp2, "catchupAfter", false))
  assert_eq(json_str_opt(dp2, "confirmedStopInstanceId"), Some("inst-1"))
  let dp3 = parse_json_obj(machine_daemon_plan_dispatch_post_json(true, "unregister", false, false, "", false, "", false)).unwrap()
  assert_true(json_bool_or(dp3, "removeSocket", false))
  assert_eq(machine_daemon_plan_deliver_prepared_gate(false, false, 1.0, 1.0), "no_owner")
  assert_eq(machine_daemon_plan_deliver_prepared_gate(true, false, 1.0, 1.0), "evict_closed")
  assert_eq(machine_daemon_plan_deliver_prepared_gate(true, true, 2.0, 1.0), "epoch_mismatch")
  assert_eq(machine_daemon_plan_deliver_prepared_gate(true, true, 2.0, 2.0), "proceed")
}
