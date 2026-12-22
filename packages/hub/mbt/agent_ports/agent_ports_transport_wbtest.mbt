///|
/// Comprehensive unit tests for `transport_delivery.mbt` and `transport_control.mbt`.

///|
test "transport_delivery: edit wake tracker, catchup dedup, lanes, fencing, bindings" {
  let tr = edit_wake_tracker_create()
  assert_true(edit_wake_tracker_accept(tr, false, false, 0, false, 0, "c1", "m1"))
  assert_true(edit_wake_tracker_accept(tr, true, false, 0, false, 0, "c1", "m1"))
  assert_true(edit_wake_tracker_accept(tr, true, true, 2, true, 1, "c1", "m1"))
  assert_false(edit_wake_tracker_accept(tr, true, true, 2, true, 2, "c1", "m1"))
  assert_true(edit_wake_tracker_accept(tr, true, false, 0, true, 3, "c1", "m1"))
  // Eviction beyond 256 keys
  for i = 0; i < 260; i = i + 1 {
    assert_true(edit_wake_tracker_accept(tr, true, true, 1, false, 0, "c1", "k" + i.to_string()))
  }
  // planCatchupEditDedup & deduplicateCatchupOutputJson
  let tr2 = edit_wake_tracker_create()
  let d = plan_catchup_edit_dedup(tr2, [
    { frameType: "channel_joined", hasEditedAt: false, hasWakeEntityVersion: false, wakeEntityVersion: 0, hasMsgEntityVersion: false, msgEntityVersion: 0, channelId: "c1", messageId: "", hasPendingEditCatchupCount: true },
    { frameType: "channel_message_received", hasEditedAt: true, hasWakeEntityVersion: true, wakeEntityVersion: 2, hasMsgEntityVersion: true, msgEntityVersion: 2, channelId: "c1", messageId: "m1", hasPendingEditCatchupCount: false },
    { frameType: "channel_message_received", hasEditedAt: true, hasWakeEntityVersion: true, wakeEntityVersion: 2, hasMsgEntityVersion: true, msgEntityVersion: 2, channelId: "c1", messageId: "m1", hasPendingEditCatchupCount: false },
    { frameType: "channel_message_updated", hasEditedAt: true, hasWakeEntityVersion: false, wakeEntityVersion: 0, hasMsgEntityVersion: true, msgEntityVersion: 2, channelId: "c1", messageId: "m2", hasPendingEditCatchupCount: false },
  ])
  assert_true(d.keepFlags[0])
  assert_true(d.keepFlags[1])
  assert_false(d.keepFlags[2])
  assert_true(d.keepFlags[3])
  assert_true(d.updateFirstJoinedCount)
  assert_eq(d.newPendingEditCatchupCount, 2)
  let tr3 = edit_wake_tracker_create()
  let dedup_arr = deduplicate_catchup_output_json(
    tr3,
    "[{\"type\":\"channel_joined\",\"pendingEditCatchupCount\":2},{\"type\":\"channel_message_received\",\"wakeEntityVersion\":2,\"message\":{\"channelId\":\"c1\",\"messageId\":\"m1\",\"editedAt\":\"2026-01-01T00:00:00Z\",\"entityVersion\":2}},{\"type\":\"channel_message_received\",\"wakeEntityVersion\":2,\"message\":{\"channelId\":\"c1\",\"messageId\":\"m1\",\"editedAt\":\"2026-01-01T00:00:00Z\",\"entityVersion\":2}}]",
  )
  assert_true(parse_json_arr(dedup_arr).unwrap().length() == 2)
  // Duplicate single frame dropped to ""
  let dup_single = deduplicate_catchup_output_json(
    tr3,
    "{\"type\":\"channel_message_received\",\"message\":{\"channelId\":\"c1\",\"messageId\":\"m1\",\"editedAt\":\"2026-01-01T00:00:00Z\",\"entityVersion\":2}}",
  )
  assert_eq(dup_single, "")
  // Single frame accepted when version advances
  let ok_single = deduplicate_catchup_output_json(
    tr3,
    "{\"type\":\"channel_message_received\",\"message\":{\"channelId\":\"c1\",\"messageId\":\"m1\",\"editedAt\":\"2026-01-01T00:00:00Z\",\"entityVersion\":3}}",
  )
  assert_true(ok_single.length() > 0)
  // Lanes, dispatch ignore, live replacement, newer connection, same host, mention target
  assert_eq(classify_inbound_frame_lane("block_stream_open"), "preview")
  assert_eq(classify_inbound_frame_lane("block_stream_delta"), "preview")
  assert_eq(classify_inbound_frame_lane("live_output"), "preview")
  assert_eq(classify_inbound_frame_lane("channel_activity"), "report")
  assert_eq(classify_inbound_frame_lane("presence_update"), "report")
  assert_eq(classify_inbound_frame_lane("channel_message"), "ordered")
  assert_true(should_ignore_dispatch_frame("event_publish", "llm_trace"))
  assert_false(should_ignore_dispatch_frame("event_publish", "other"))
  assert_true(agent_instance_has_live_replacement(["i1", "i2"], " i2 "))
  assert_false(agent_instance_has_live_replacement(["i1"], ""))
  assert_false(agent_instance_has_live_replacement(["i1"], "i9"))
  assert_true(has_newer_connection([{ instanceId: "i1", hasConnectionVersion: true, connectionVersion: 5 }], "i1", true, 3))
  assert_true(has_newer_connection([{ instanceId: "i1", hasConnectionVersion: true, connectionVersion: 5 }], "i1", false, 0))
  assert_false(has_newer_connection([{ instanceId: "i1", hasConnectionVersion: true, connectionVersion: 5 }], "i1", true, 5))
  assert_true(same_trace_host_session("i1", "m1", "i1", "m1"))
  assert_false(same_trace_host_session("i1", "m1", "i1", "m2"))
  assert_eq(agent_instance_mention_target("claude", "2"), "claude:2")
  assert_eq(agent_instance_mention_target("", ""), "agent:1")
  // validateRunBindingJson & validateRunBinding all 15 mismatch branches
  let ok_msg = "{\"token\":\"tok\",\"identityId\":\"a1\",\"name\":\"claude\",\"runContext\":{\"runId\":\"r1\",\"executionKey\":\"ek1\",\"autoJoinChannelId\":\"c1\",\"machineId\":\"m1\"}}"
  let ok_auth = "{\"principal\":{\"agentId\":\"a1\",\"agentName\":\"claude\",\"runId\":\"r1\",\"executionKey\":\"ek1\",\"channelId\":\"c1\",\"machineId\":\"m1\"},\"run\":{\"runId\":\"r1\",\"agentId\":\"a1\",\"executionKey\":\"ek1\",\"channelId\":\"c1\",\"machineId\":\"m1\",\"instanceId\":\"i1\",\"status\":\"running\",\"instanceStatus\":\"online\"}}"
  assert_true(validate_run_binding_json(ok_msg, ok_auth).ok)
  let base : MbtRunBindingCheckInput = {
    token: "tok", identityId: "a1", name: "claude", ctxRunId: "r1", ctxExecutionKey: "ek1", ctxAutoJoinChannelId: "c1", ctxMachineId: "m1",
    principalAgentId: "a1", principalAgentName: "claude", principalRunId: "r1", principalExecutionKey: "ek1", principalChannelId: "c1", principalMachineId: "m1",
    runRunId: "r1", runAgentId: "a1", runExecutionKey: "ek1", runChannelId: "c1", runMachineId: "m1", runInstanceId: "i1", runStatus: "starting", runInstanceStatus: "busy",
  }
  assert_eq(validate_run_binding({ ..base, token: "  " }).field, "token")
  assert_eq(validate_run_binding({ ..base, identityId: "x" }).field, "agentId")
  assert_eq(validate_run_binding({ ..base, name: "x" }).field, "agentName")
  assert_eq(validate_run_binding({ ..base, ctxRunId: "x" }).field, "runId")
  assert_eq(validate_run_binding({ ..base, ctxExecutionKey: "x" }).field, "executionKey")
  assert_eq(validate_run_binding({ ..base, ctxAutoJoinChannelId: "x" }).field, "channelId")
  assert_eq(validate_run_binding({ ..base, ctxMachineId: "x" }).field, "machineId")
  assert_eq(validate_run_binding({ ..base, runRunId: "x" }).field, "runId")
  assert_eq(validate_run_binding({ ..base, runAgentId: "x" }).field, "agentId")
  assert_eq(validate_run_binding({ ..base, runExecutionKey: "x" }).field, "executionKey")
  assert_eq(validate_run_binding({ ..base, runChannelId: "x" }).field, "channelId")
  assert_eq(validate_run_binding({ ..base, runMachineId: "x" }).field, "machineId")
  assert_eq(validate_run_binding({ ..base, runInstanceId: "" }).field, "instanceId")
  assert_eq(validate_run_binding({ ..base, runStatus: "stopped" }).field, "status")
  assert_eq(validate_run_binding({ ..base, runInstanceStatus: "offline" }).field, "instanceStatus")
  // validateSamePrincipal all 8 mismatch branches
  let p : MbtPrincipalFields = { ownerUserId: "u1", agentId: "a1", agentName: "c", spaceId: "s1", runId: "r1", executionKey: "ek1", channelId: "ch1", machineId: "m1" }
  assert_true(validate_same_principal(p, p).ok)
  assert_eq(validate_same_principal(p, { ..p, ownerUserId: "x" }).field, "ownerUserId")
  assert_eq(validate_same_principal(p, { ..p, agentId: "x" }).field, "agentId")
  assert_eq(validate_same_principal(p, { ..p, agentName: "x" }).field, "agentName")
  assert_eq(validate_same_principal(p, { ..p, spaceId: "x" }).field, "spaceId")
  assert_eq(validate_same_principal(p, { ..p, runId: "x" }).field, "runId")
  assert_eq(validate_same_principal(p, { ..p, executionKey: "x" }).field, "executionKey")
  assert_eq(validate_same_principal(p, { ..p, channelId: "x" }).field, "channelId")
  assert_eq(validate_same_principal(p, { ..p, machineId: "x" }).field, "machineId")
}

///|
test "transport_delivery: fanout planner, doc windows, sender normalization, inline join" {
  assert_true(delivery_was_authored_by("agent", "i1", "a1", "", "i1", "a1"))
  assert_true(delivery_was_authored_by("agent", "i1", "", "agent:a1", "i1", "a1"))
  assert_false(delivery_was_authored_by("user", "i1", "a1", "", "i1", "a1"))
  assert_false(delivery_was_authored_by("agent", "i2", "a1", "", "i1", "a1"))
  let s1 : MbtFanoutSessionMeta = {
    index: 0, channelId: "ch1", instanceId: "i1", agentId: "a1", agentName: "claude", channelInstanceId: "1",
    instanceStatus: "busy", runtimeStatus: "running", lastSeenAt: "t1", connectedAt: "t0",
    defaultDeliveryIntent: "work", defaultRequestsInterrupt: true, defaultMaySteer: false, addressesRecipient: true,
  }
  let s2 : MbtFanoutSessionMeta = {
    index: 1, channelId: "ch1", instanceId: "i2", agentId: "a2", agentName: "codex", channelInstanceId: "",
    instanceStatus: "online", runtimeStatus: "idle", lastSeenAt: "t1", connectedAt: "t0",
    defaultDeliveryIntent: "work", defaultRequestsInterrupt: false, defaultMaySteer: true, addressesRecipient: false,
  }
  let s_other : MbtFanoutSessionMeta = { ..s2, index: 2, channelId: "ch2", instanceId: "i3", agentId: "a3" }
  // Document windows recipients (normal + update)
  let dw1 = plan_document_window_recipients({
    channelId: "ch1", isUpdate: false, wakeAllLiveAgents: false, wakeOnlyTargetedSubscribers: false,
    hasWakeSubscribers: false, wakeSubscriberInstanceIds: [],
    fromKind: "user", fromInstanceId: "", fromAgentId: "", fromIdentityId: "",
    hasEditedBy: false, editedByKind: "", editedByInstanceId: "", editedByAgentId: "", editedByIdentityId: "",
    sessions: [s1, s2, s_other],
  })
  assert_eq(dw1.length(), 2)
  let dw2 = plan_document_window_recipients({
    channelId: "ch1", isUpdate: true, wakeAllLiveAgents: false, wakeOnlyTargetedSubscribers: true,
    hasWakeSubscribers: true, wakeSubscriberInstanceIds: ["i1"],
    fromKind: "user", fromInstanceId: "", fromAgentId: "", fromIdentityId: "",
    hasEditedBy: true, editedByKind: "agent", editedByInstanceId: "i2", editedByAgentId: "a2", editedByIdentityId: "",
    sessions: [s1, s2],
  })
  assert_eq(dw2.length(), 1)
  // Fanout: normal message with cross-channel relay (requester live -> peer gets context)
  let f_relay = plan_channel_message_fanout({
    channelId: "ch1", isUpdate: false, fromKind: "user", fromInstanceId: "", fromAgentId: "", fromIdentityId: "",
    hasEditedBy: false, editedByKind: "", editedByInstanceId: "", editedByAgentId: "", editedByIdentityId: "",
    relayRequesterInstanceId: "i1", relayReplierInstanceId: "",
    isQuiet: false, isSpaceLiveSource: false,
    hasWakeSubscribers: false, wakeSubscriberInstanceIds: [],
    hasAttentionTargets: false, attentionTargetInstanceIds: [],
    wakeAllLiveAgents: false, wakeOnlyTargetedSubscribers: false,
    sessions: [s1, s2, s_other],
  })
  assert_eq(f_relay.length(), 2)
  assert_eq(f_relay[0].deliveryIntent, "work")
  assert_true(f_relay[0].cancelsActiveTurn)
  assert_true(f_relay[0].emitAttentionOnWork)
  assert_eq(f_relay[1].deliveryIntent, "context")
  // Fanout: update with wakeSubscribers + attentionTargets + editedBy
  let f_upd = plan_channel_message_fanout({
    channelId: "ch1", isUpdate: true, fromKind: "user", fromInstanceId: "", fromAgentId: "", fromIdentityId: "",
    hasEditedBy: true, editedByKind: "agent", editedByInstanceId: "i2", editedByAgentId: "a2", editedByIdentityId: "",
    relayRequesterInstanceId: "", relayReplierInstanceId: "i3",
    isQuiet: false, isSpaceLiveSource: false,
    hasWakeSubscribers: true, wakeSubscriberInstanceIds: ["i1", "i2"],
    hasAttentionTargets: true, attentionTargetInstanceIds: ["i1"],
    wakeAllLiveAgents: false, wakeOnlyTargetedSubscribers: false,
    sessions: [s1, s2],
  })
  assert_eq(f_upd.length(), 2)
  assert_true(f_upd[0].shouldWakeOnUpdate)
  assert_true(f_upd[0].emitAttentionOnWork)
  assert_false(f_upd[1].shouldWakeOnUpdate)
  // Sender normalization
  assert_true(normalize_message_sender_json("{\"kind\":\"agent\",\"agentName\":\"claude\",\"identityId\":\"a1\",\"instanceId\":\"i1\",\"avatarUrl\":\"https://x\"}") is Some(_))
  assert_true(normalize_message_sender_json("{\"kind\":\"user\",\"name\":\"Alice\",\"userId\":\"u1\",\"email\":\"a@b\"}") is Some(_))
  assert_true(normalize_message_sender_json("{\"kind\":\"bad\",\"label\":\"x\"}") is None)
  assert_true(normalize_message_sender_json("{\"kind\":\"user\"}") is None)
  assert_true(normalize_message_sender_json("[]") is None)
  // Inline join channel parser
  let j_ok = parse_inline_join_channel_json({
    rawJson: "{\"requestId\":\"req1\",\"channelId\":\"ch1\",\"historyLimit\":50,\"afterSequence\":10,\"afterContentRevision\":3,\"editedAfter\":\"2026-01-01T00:00:00Z\",\"snapshotFromSequence\":5,\"editedVersions\":{\"m1\":2},\"editCatchupCursor\":{\"editedAt\":\"2026-01-01T00:00:00Z\",\"sequence\":10}}",
    editedAfterDateValid: true,
    cursorEditedAtDateValid: true,
    cursorEditedAtIso: "2026-01-01T00:00:00.000Z",
  })
  assert_true(j_ok.valid)
  assert_false(parse_inline_join_channel_json({ rawJson: "[]", editedAfterDateValid: false, cursorEditedAtDateValid: false, cursorEditedAtIso: "" }).valid)
  assert_false(parse_inline_join_channel_json({ rawJson: "{\"channelId\":\"ch1\",\"historyLimit\":1,\"extra\":1}", editedAfterDateValid: false, cursorEditedAtDateValid: false, cursorEditedAtIso: "" }).valid)
  assert_false(parse_inline_join_channel_json({ rawJson: "{\"channelId\":\"ch1\",\"historyLimit\":1,\"afterContentRevision\":-1}", editedAfterDateValid: false, cursorEditedAtDateValid: false, cursorEditedAtIso: "" }).valid)
  assert_false(parse_inline_join_channel_json({ rawJson: "{\"channelId\":\"ch1\",\"historyLimit\":1,\"editedAfter\":\"bad\"}", editedAfterDateValid: false, cursorEditedAtDateValid: false, cursorEditedAtIso: "" }).valid)
  assert_false(parse_inline_join_channel_json({ rawJson: "{\"channelId\":\"ch1\",\"historyLimit\":1,\"editedVersions\":{\"m1\":0}}", editedAfterDateValid: false, cursorEditedAtDateValid: false, cursorEditedAtIso: "" }).valid)
  assert_false(parse_inline_join_channel_json({ rawJson: "{\"channelId\":\"ch1\",\"historyLimit\":1,\"editCatchupCursor\":{\"editedAt\":\"2026\",\"sequence\":1,\"x\":2}}", editedAfterDateValid: false, cursorEditedAtDateValid: true, cursorEditedAtIso: "2026-01-01T00:00:00.000Z" }).valid)
}

///|
test "transport_control: trace registry, control switches, turn interrupts, matchers, rehydrate" {
  let reg = trace_registry_create()
  // Terminal ring buffer (remember, dedup, forget, eviction > 256)
  trace_registry_remember_terminal(reg, "t0")
  trace_registry_remember_terminal(reg, "t0")
  assert_true(trace_registry_is_terminal(reg, "t0"))
  trace_registry_forget_terminal(reg, "t0")
  assert_false(trace_registry_is_terminal(reg, "t0"))
  trace_registry_forget_terminal(reg, "missing")
  for i = 0; i < 260; i = i + 1 {
    trace_registry_remember_terminal(reg, "term" + i.to_string())
  }
  assert_false(trace_registry_is_terminal(reg, "term0"))
  assert_true(trace_registry_is_terminal(reg, "term259"))
  // Plan request: expired, offline, start, coalesce, socket mismatch invalidation
  assert_eq(trace_registry_plan_request(reg, { instanceId: "term259", matchingCount: 1, socketId: 1, maxEvents: 10, maxAllowedEvents: 100, hasSince: false, since: "", hasBefore: false, before: "", waitMs: 0, receivedOrder: false }).action, "expired")
  assert_eq(trace_registry_plan_request(reg, { instanceId: "live1", matchingCount: 0, socketId: 1, maxEvents: 10, maxAllowedEvents: 100, hasSince: false, since: "", hasBefore: false, before: "", waitMs: 0, receivedOrder: false }).action, "offline")
  let p1 = trace_registry_plan_request(reg, { instanceId: "live1", matchingCount: 1, socketId: 7, maxEvents: 500, maxAllowedEvents: 100, hasSince: true, since: "s1", hasBefore: false, before: "", waitMs: 5000, receivedOrder: true })
  assert_eq(p1.action, "start")
  assert_eq(p1.boundedMaxEvents, 100)
  trace_registry_register_pending(reg, "req1", p1.coalesceKey, 7, "live1", "mach1", true)
  let p_coal = trace_registry_plan_request(reg, { instanceId: "live1", matchingCount: 1, socketId: 7, maxEvents: 500, maxAllowedEvents: 100, hasSince: true, since: "s1", hasBefore: false, before: "", waitMs: 5000, receivedOrder: true })
  assert_eq(p_coal.action, "coalesce")
  assert_eq(p_coal.coalescedRequestId, "req1")
  assert_true(trace_registry_validate_completion(reg, "req1", 7, "live1", true, "mach1"))
  assert_false(trace_registry_validate_completion(reg, "req1", 7, "live1", true, "mach_other"))
  assert_eq(trace_registry_find_oldest_wait(reg, "live1"), "req1")
  assert_eq(trace_registry_find_requests_for_socket(reg, 7).length(), 1)
  assert_true(trace_registry_finish_pending(reg, "req1"))
  assert_false(trace_registry_finish_pending(reg, "req1"))
  assert_eq(trace_registry_find_oldest_wait(reg, "live1"), "")
  // buildTraceRequestWireJson
  let wire = build_trace_request_wire_json("r1", "i1", 50, 65536, true, "s1", true, "b1", 1000, true, "u1", "a1", "claude", "ch1", "run1", "m1", "h1")
  assert_true(parse_json_obj(wire) is Some(_))
  // Control switch target matching, option resolution, result evaluation
  let matched = match_control_switch_target("ch1", " CLAUDE:1 ", [
    { sessionIndex: 0, channelId: "ch1", agentId: "a1", agentName: "claude", channelInstanceId: "1" },
    { sessionIndex: 1, channelId: "ch2", agentId: "a2", agentName: "claude", channelInstanceId: "1" },
  ])
  assert_eq(matched.length(), 1)
  assert_eq(resolve_control_switch_option("model", "claude:1", false, "", "", ["opus"], true).outcome, "catalog")
  assert_eq(resolve_control_switch_option("model", "claude:1", true, "opus", "claude-opus", ["claude-opus"], true).selected, "claude-opus")
  assert_eq(resolve_control_switch_option("model", "claude:1", true, "bad", "", ["claude-opus", "sonnet"], true).outcome, "error")
  assert_eq(resolve_control_switch_option("effort", "claude:1", true, "HIGH", "", ["low", "high"], true).selected, "high")
  assert_eq(resolve_control_switch_option("effort", "claude:1", true, "high", "", [], false).outcome, "error")
  let sw_ok = evaluate_control_switch_result_json({ instanceId: "i1", requestId: "r1", selected: "opus", current: "sonnet", hasOptions: true, includeSwitchReceipt: true, hasValue: true, value: "opus", hasError: false, error: "", interruptedTurn: true, queued: false })
  assert_true(parse_json_obj(sw_ok) is Some(_))
  let sw_q = evaluate_control_switch_result_json({ instanceId: "i1", requestId: "r1", selected: "opus", current: "sonnet", hasOptions: true, includeSwitchReceipt: false, hasValue: true, value: "opus", hasError: false, error: "", interruptedTurn: false, queued: true })
  assert_true(parse_json_obj(sw_q) is Some(_))
  let sw_err = evaluate_control_switch_result_json({ instanceId: "i1", requestId: "r1", selected: "opus", current: "", hasOptions: true, includeSwitchReceipt: false, hasValue: false, value: "", hasError: true, error: "denied", interruptedTurn: false, queued: false })
  assert_eq(json_get_str(parse_json_obj(sw_err).unwrap(), "status"), Some("error"))
  let sw_empty = evaluate_control_switch_result_json({ instanceId: "i1", requestId: "r1", selected: "opus", current: "", hasOptions: true, includeSwitchReceipt: false, hasValue: true, value: "  ", hasError: false, error: "", interruptedTurn: false, queued: false })
  assert_eq(json_get_str(parse_json_obj(sw_empty).unwrap(), "status"), Some("error"))
  let sw_mismatch = evaluate_control_switch_result_json({ instanceId: "i1", requestId: "r1", selected: "opus", current: "", hasOptions: true, includeSwitchReceipt: false, hasValue: true, value: "haiku", hasError: false, error: "", interruptedTurn: false, queued: false })
  assert_eq(json_get_str(parse_json_obj(sw_mismatch).unwrap(), "status"), Some("error"))
  // Turn interrupt planning & evaluation
  let ip = plan_turn_interrupt_targets("ch1", ["i1", "i2"], [
    { sessionIndex: 0, channelId: "ch1", instanceId: "i1", agentName: "claude", channelInstanceId: "1", supportsInterrupt: true },
    { sessionIndex: 1, channelId: "ch1", instanceId: "i2", agentName: "codex", channelInstanceId: "1", supportsInterrupt: false },
  ], true)
  assert_eq(ip.length(), 2)
  assert_eq(ip[0].action, "send")
  assert_eq(ip[1].action, "unsupported")
  assert_eq(plan_turn_interrupt_targets("ch1", ["i1"], [{ sessionIndex: 0, channelId: "ch1", instanceId: "i1", agentName: "claude", channelInstanceId: "1", supportsInterrupt: true }], false)[0].action, "error")
  assert_eq(plan_turn_interrupt_targets("ch1", ["  "], [], true).length(), 0)
  assert_true(format_turn_interrupt_timeout_message("claude:1").length() > 0)
  assert_true(evaluate_turn_interrupt_result(true, "interrupted", "ex1", "").shouldClearLiveOutput)
  assert_false(evaluate_turn_interrupt_result(false, "", "", "fail").shouldClearLiveOutput)
  // Unique target & fanout matchers + rehydrate planner
  let metas : FixedArray[MbtSocketTargetMeta] = [
    { sessionIndex: 0, runId: "r1", instanceId: "i1", ownerUserId: "u1", channelId: "ch1", hasCapability: true },
  ]
  assert_eq(find_unique_turn_retry_target("stop", false, "r1", "i1", "u1", "ch1", metas), 0)
  assert_eq(find_unique_turn_retry_target("retry", false, "r1", "i1", "u1", "ch1", metas), -1)
  assert_eq(find_unique_switch_continuation_target("ch1", "i1", metas), 0)
  assert_eq(find_inbox_wake_targets("ch1", "i1", "ch1", metas).length(), 1)
  assert_eq(find_inbox_wake_targets("ch1", "i1", "ch2", metas).length(), 0)
  assert_eq(find_want_live_output_targets("ch1", 5000.0, metas).length(), 1)
  assert_eq(find_want_live_output_targets("ch1", 0.0, metas).length(), 0)
  assert_eq(plan_rehydrate_action(false, false, false, "i1", "m1", [], [], []).action, "close_upgrade")
  assert_eq(plan_rehydrate_action(true, true, false, "i1", "m1", [], [], []).action, "refused")
  assert_eq(plan_rehydrate_action(true, false, true, "i1", "m1", [], [], []).action, "close_superseded")
  let rh = plan_rehydrate_action(true, false, false, "i1", "m1", ["i1", "i1"], ["m1", "m2"], [false, false])
  assert_eq(rh.action, "restore")
  assert_eq(rh.replaceIndices.length(), 1)
}

///|
test "transport_delivery & transport_control: edge cases for high coverage" {
  // deduplicateCatchupOutputJson: invalid json, non-object item, pendingEditCatchupCount -> 0 removed, missing versions, non-array non-object
  let tr = edit_wake_tracker_create()
  assert_eq(deduplicate_catchup_output_json(tr, "{bad"), "{bad")
  assert_eq(deduplicate_catchup_output_json(tr, "123"), "123")
  assert_true(edit_wake_tracker_accept(tr, true, true, 5, false, 0, "c1", "m1"))
  let zero_left = deduplicate_catchup_output_json(
    tr,
    "[{\"type\":\"channel_joined\",\"pendingEditCatchupCount\":1},123,{\"type\":\"channel_message_received\",\"message\":{\"channelId\":\"c1\",\"messageId\":\"m1\",\"editedAt\":\"2026\",\"entityVersion\":5}}]",
  )
  let arr0 = parse_json_arr(zero_left).unwrap()
  assert_eq(arr0.length(), 2)
  let single_no_ver = deduplicate_catchup_output_json(
    tr,
    "{\"type\":\"channel_message_received\",\"message\":{\"channelId\":\"c1\",\"messageId\":\"m9\",\"editedAt\":\"2026\"}}",
  )
  assert_true(single_no_ver.length() > 0)
  // planDocumentWindowRecipients & planChannelMessageFanout: isUpdate without editedBy, wakeOnlyTargetedSubscribers, self-authored skip, relayReplier skip
  let s1 : MbtFanoutSessionMeta = {
    index: 0, channelId: "ch1", instanceId: "i1", agentId: "a1", agentName: "claude", channelInstanceId: "1",
    instanceStatus: "online", runtimeStatus: "idle", lastSeenAt: "t1", connectedAt: "t0",
    defaultDeliveryIntent: "work", defaultRequestsInterrupt: true, defaultMaySteer: true, addressesRecipient: false,
  }
  let s2 : MbtFanoutSessionMeta = { ..s1, index: 1, instanceId: "i2", agentId: "a2", agentName: "" }
  assert_eq(
    plan_document_window_recipients({
      channelId: "ch1", isUpdate: true, wakeAllLiveAgents: true, wakeOnlyTargetedSubscribers: false,
      hasWakeSubscribers: false, wakeSubscriberInstanceIds: [],
      fromKind: "agent", fromInstanceId: "i1", fromAgentId: "a1", fromIdentityId: "",
      hasEditedBy: false, editedByKind: "", editedByInstanceId: "", editedByAgentId: "", editedByIdentityId: "",
      sessions: [s1, s2],
    }).length(),
    1,
  )
  let f_upd_no_ed = plan_channel_message_fanout({
    channelId: "ch1", isUpdate: true,
    fromKind: "agent", fromInstanceId: "i1", fromAgentId: "a1", fromIdentityId: "",
    hasEditedBy: false, editedByKind: "", editedByInstanceId: "", editedByAgentId: "", editedByIdentityId: "",
    relayRequesterInstanceId: "", relayReplierInstanceId: "",
    isQuiet: false, isSpaceLiveSource: false,
    hasWakeSubscribers: false, wakeSubscriberInstanceIds: [],
    hasAttentionTargets: false, attentionTargetInstanceIds: [],
    wakeAllLiveAgents: true, wakeOnlyTargetedSubscribers: false,
    sessions: [s1, s2],
  })
  assert_eq(f_upd_no_ed.length(), 2)
  assert_false(f_upd_no_ed[0].shouldWakeOnUpdate)
  assert_true(f_upd_no_ed[1].shouldWakeOnUpdate)
  // Self-authored normal message skipped + relay replier skipped + wakeOnlyTargetedSubscribers skip
  let f_skips = plan_channel_message_fanout({
    channelId: "ch1", isUpdate: false,
    fromKind: "agent", fromInstanceId: "i1", fromAgentId: "a1", fromIdentityId: "",
    hasEditedBy: false, editedByKind: "", editedByInstanceId: "", editedByAgentId: "", editedByIdentityId: "",
    relayRequesterInstanceId: "", relayReplierInstanceId: "i2",
    isQuiet: false, isSpaceLiveSource: false,
    hasWakeSubscribers: true, wakeSubscriberInstanceIds: ["i1", "i2"],
    hasAttentionTargets: true, attentionTargetInstanceIds: ["i2"],
    wakeAllLiveAgents: false, wakeOnlyTargetedSubscribers: true,
    sessions: [s1, s2, { ..s1, index: 2, instanceId: "i3", agentId: "a3" }],
  })
  assert_eq(f_skips.length(), 0)
  // normalizeMessageSenderJson non-string kind
  assert_true(normalize_message_sender_json("{\"kind\":123,\"label\":\"x\"}") is None)
  // parseInlineJoinChannelJson error paths
  let bad_joins : FixedArray[String] = [
    "{\"historyLimit\":1}",
    "{\"channelId\":\"ch1\"}",
    "{\"channelId\":\"ch1\",\"historyLimit\":1,\"requestId\":123}",
    "{\"channelId\":\"ch1\",\"historyLimit\":1,\"afterSequence\":\"bad\"}",
    "{\"channelId\":\"ch1\",\"historyLimit\":1,\"afterContentRevision\":\"bad\"}",
    "{\"channelId\":\"ch1\",\"historyLimit\":1,\"editedAfter\":123}",
    "{\"channelId\":\"ch1\",\"historyLimit\":1,\"snapshotFromSequence\":\"bad\"}",
    "{\"channelId\":\"ch1\",\"historyLimit\":1,\"snapshotFromSequence\":-1}",
    "{\"channelId\":\"ch1\",\"historyLimit\":1,\"editedVersions\":123}",
    "{\"channelId\":\"ch1\",\"historyLimit\":1,\"editedVersions\":{\" \":1}}",
    "{\"channelId\":\"ch1\",\"historyLimit\":1,\"editedVersions\":{\"m1\":\"bad\"}}",
    "{\"channelId\":\"ch1\",\"historyLimit\":1,\"editCatchupCursor\":123}",
    "{\"channelId\":\"ch1\",\"historyLimit\":1,\"editCatchupCursor\":{\"editedAt\":\"2026\"}}",
    "{\"channelId\":\"ch1\",\"historyLimit\":1,\"editCatchupCursor\":{\"editedAt\":\"2026\",\"sequence\":-1}}",
  ]
  for i = 0; i < bad_joins.length(); i = i + 1 {
    assert_false(
      parse_inline_join_channel_json({
        rawJson: bad_joins[i],
        editedAfterDateValid: false,
        cursorEditedAtDateValid: true,
        cursorEditedAtIso: "2026-01-01T00:00:00.000Z",
      }).valid,
    )
  }
  // >256 editedVersions keys rejected
  let big_ev = StringBuilder()
  big_ev.write_string("{\"channelId\":\"ch1\",\"historyLimit\":1,\"editedVersions\":{")
  for i = 0; i < 257; i = i + 1 {
    if i > 0 { big_ev.write_string(",") }
    big_ev.write_string("\"k" + i.to_string() + "\":1")
  }
  big_ev.write_string("}}")
  assert_false(parse_inline_join_channel_json({ rawJson: big_ev.to_string(), editedAfterDateValid: false, cursorEditedAtDateValid: false, cursorEditedAtIso: "" }).valid)
  // Trace registry socket mismatch invalidates coalesce key; maxEvents < 1 clamps to 1
  let reg = trace_registry_create()
  let p_min = trace_registry_plan_request(reg, { instanceId: "i1", matchingCount: 1, socketId: 1, maxEvents: 0, maxAllowedEvents: 50, hasSince: false, since: "", hasBefore: false, before: "", waitMs: 0, receivedOrder: false })
  assert_eq(p_min.boundedMaxEvents, 1)
  trace_registry_register_pending(reg, "r1", p_min.coalesceKey, 1, "i1", "m1", false)
  let p_diff_sock = trace_registry_plan_request(reg, { instanceId: "i1", matchingCount: 1, socketId: 2, maxEvents: 0, maxAllowedEvents: 50, hasSince: false, since: "", hasBefore: false, before: "", waitMs: 0, receivedOrder: false })
  assert_eq(p_diff_sock.action, "start")
  assert_false(trace_registry_validate_completion(reg, "missing", 1, "i1", true, "m1"))
  // resolveControlSwitchOption: model free-text when options empty & unmatched effort error
  assert_eq(resolve_control_switch_option("model", "ag:1", true, " custom ", "", [], true).selected, "custom")
  assert_eq(resolve_control_switch_option("effort", "ag:1", true, "bad", "", ["low", "high"], true).outcome, "error")
}
