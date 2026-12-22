///|
/// Comprehensive unit tests for `postgres_auth_lifecycle.mbt`, `postgres_commands.mbt`, and `block_stream_state.mbt`.

///|
test "postgres_auth_lifecycle: resting, presentation digest, stall notices, offline errors, connect recovery" {
  let st = postgres_port_state_create()
  // Resting edge-triggered dedup + clear
  assert_true(postgres_port_state_check_resting(st, "r1", "i1", true, true, 100.0))
  assert_false(postgres_port_state_check_resting(st, "r1", "i1", true, true, 100.0))
  assert_true(postgres_port_state_check_resting(st, "r1", "i1", false, false, 0.0))
  postgres_port_state_clear_resting(st, "r1", "i1")
  assert_true(postgres_port_state_check_resting(st, "r1", "i1", false, false, 0.0))
  // Stall notice storage
  assert_eq(postgres_port_state_get_stall_notice(st, "i1"), "")
  postgres_port_state_set_stall_notice(st, "i1", "{\"noticeId\":\"n1\"}")
  assert_eq(postgres_port_state_get_stall_notice(st, "i1"), "{\"noticeId\":\"n1\"}")
  assert_eq(postgres_port_state_take_stall_notice(st, "i1"), "{\"noticeId\":\"n1\"}")
  assert_eq(postgres_port_state_get_stall_notice(st, "i1"), "")
  // Presentation persist planning & digest dedup
  let skip_non_atomic = postgres_port_state_plan_presentation_persist(st, {
    atomicInstanceConnect: false, instanceId: "i1", durableSnapshotJson: "{}",
    machineOffline: false, parametersReported: false, catalogReported: false,
    hasCanonicalModels: false, hasCanonicalModelsObservedAt: false,
    status: "online", hasConnectionVersion: false, connectionVersion: 0,
    hasPresenceSequence: false, presenceSequence: 0, runId: "r1",
  })
  assert_false(skip_non_atomic.shouldPersist)
  let p1 = postgres_port_state_plan_presentation_persist(st, {
    atomicInstanceConnect: true, instanceId: "i1", durableSnapshotJson: "{\"models\":[\"m1\"],\"modelsObservedAt\":\"2026\"}",
    machineOffline: true, parametersReported: true, catalogReported: true,
    hasCanonicalModels: false, hasCanonicalModelsObservedAt: false,
    status: "busy", hasConnectionVersion: true, connectionVersion: 3,
    hasPresenceSequence: true, presenceSequence: 7, runId: "r1",
  })
  assert_true(p1.shouldPersist)
  assert_true(p1.hasOrdering)
  assert_eq(p1.liveStatus, "busy")
  postgres_port_state_commit_presentation_digest(st, "i1", p1.digest, false)
  postgres_port_state_commit_presentation_digest(st, "i1", p1.digest, true)
  // Duplicate digest skipped
  let p_dup = postgres_port_state_plan_presentation_persist(st, {
    atomicInstanceConnect: true, instanceId: "i1", durableSnapshotJson: "{\"models\":[\"m1\"],\"modelsObservedAt\":\"2026\"}",
    machineOffline: true, parametersReported: true, catalogReported: true,
    hasCanonicalModels: false, hasCanonicalModelsObservedAt: false,
    status: "busy", hasConnectionVersion: true, connectionVersion: 3,
    hasPresenceSequence: true, presenceSequence: 7, runId: "r1",
  })
  assert_false(p_dup.shouldPersist)
  // Forget clears digest and stall notice
  postgres_port_state_set_stall_notice(st, "i1", "{\"a\":1}")
  postgres_port_state_forget_instance(st, "i1", true)
  assert_eq(postgres_port_state_get_stall_notice(st, "i1"), "")
  // Catalog not reported removes models; invalid status yields empty liveStatus
  let p_nocat = postgres_port_state_plan_presentation_persist(st, {
    atomicInstanceConnect: true, instanceId: "i1", durableSnapshotJson: "{\"models\":[\"m1\"]}",
    machineOffline: false, parametersReported: false, catalogReported: false,
    hasCanonicalModels: false, hasCanonicalModelsObservedAt: false,
    status: "offline", hasConnectionVersion: false, connectionVersion: 0,
    hasPresenceSequence: false, presenceSequence: 0, runId: "r1",
  })
  assert_true(p_nocat.shouldPersist)
  assert_eq(p_nocat.liveStatus, "")
  assert_false(p_nocat.hasOrdering)
  // Quota observation & stall clear
  assert_true(should_observe_quota_from_usage_json(true, "{\"quotaSource\":\"provider_api\"}"))
  assert_false(should_observe_quota_from_usage_json(true, "{\"quotaSource\":\"cached\"}"))
  assert_false(should_observe_quota_from_usage_json(false, ""))
  assert_false(should_observe_quota_from_usage_json(true, "bad"))
  assert_true(should_clear_active_stall_notice("running", "idle", ""))
  assert_false(should_clear_active_stall_notice("running", "idle", "stalled"))
  // Offline error classification
  assert_eq(classify_transport_offline_error(false, true, "conflict", false, 0), "ignore_expected_fence")
  assert_eq(classify_transport_offline_error(false, true, "not_found", false, 0), "ignore_expected_fence")
  assert_eq(classify_transport_offline_error(false, true, "space_not_found", false, 0), "ignore_expected_fence")
  assert_eq(classify_transport_offline_error(true, false, "", false, 0), "report")
  assert_eq(classify_transport_offline_error(false, true, "unavailable", true, 0), "retry")
  assert_eq(classify_transport_offline_error(false, true, "unavailable", true, 1), "report")
  assert_eq(classify_transport_offline_error(false, false, "", false, 0), "retry")
  // Live statuses, refresh claim, connect claim & error recovery
  assert_true(validate_live_run_status("starting"))
  assert_true(validate_live_run_status("running"))
  assert_false(validate_live_run_status("stopped"))
  assert_true(validate_live_instance_status("online"))
  assert_false(validate_live_instance_status("offline"))
  assert_true(validate_refresh_claim(true, 4, "i1", "i1", true, 4))
  assert_false(validate_refresh_claim(false, 0, "i1", "i1", true, 4))
  assert_true(should_claim_connect_version(true, true, "online", "starting", "i1"))
  assert_true(should_claim_connect_version(true, false, "offline", "running", "i1"))
  assert_false(should_claim_connect_version(false, true, "online", "running", "i1"))
  assert_eq(classify_connect_transition_error(true, "agent_run_not_live", 409).action, "client_error")
  assert_eq(classify_connect_transition_error(true, "agent_instance_not_live", 409).action, "client_error")
  assert_eq(classify_connect_transition_error(true, "forbidden", 403).action, "rethrow")
  assert_eq(classify_connect_transition_error(true, "conflict", 409).action, "retry_read")
  assert_eq(classify_connect_transition_error(false, "", 0).action, "retry_read")
  assert_eq(evaluate_connect_error_recovery("stopped", "i1", "i1", "online", true, 2, true, 1).action, "client_error")
  let rec_ok = evaluate_connect_error_recovery("running", "i1", "i1", "online", true, 2, true, 1)
  assert_eq(rec_ok.action, "recover")
  assert_true(rec_ok.setRunStatusRunning)
  assert_eq(evaluate_connect_error_recovery("running", "i1", "i1", "online", true, 1, true, 1).action, "rethrow")
  assert_eq(evaluate_connect_error_recovery("running", "i1", "i1", "online", true, 1, false, 1).action, "recover")
  // Connected agent builder
  let ca = build_connected_agent_json({
    agentId: "a1", instanceId: "i1", channelInstanceId: "2", ownerUserId: "u1", agentName: "claude",
    runtimeKind: "claude-code", email: "a@b", runId: "r1", executionKey: "ek1", channelId: "ch1",
    machineId: "m1", hostId: "h1", cwd: "/repo", instanceStatus: "online", nowIso: "2026-01-01T00:00:00Z",
    runContextJson: "{\"k\":1}", summaryPresentationJson: "{\"model\":\"opus\"}", presentationJson: "{\"effort\":\"high\"}",
  })
  assert_true(parse_json_obj(ca) is Some(_))
}

///|
test "postgres_auth_lifecycle: validators, usage limits, parameter notices, history metrics" {
  assert_true(validate_bound_channel(true, "ch1", "ch1"))
  assert_true(validate_bound_channel(false, "", "ch1"))
  assert_false(validate_bound_channel(true, "ch2", "ch1"))
  assert_true(validate_agent_append_envelope_keys(["type", "channelId", "body", "requestId"]))
  assert_false(validate_agent_append_envelope_keys(["type", "forged"]))
  // Activity envelope validation
  assert_false(validate_channel_activity_envelope({ keys: ["bad"], hasAfter: false, afterRaw: "", hasUnder: false, underRaw: "", hasMessageId: false, messageIdRaw: "" }).ok)
  assert_eq(validate_channel_activity_envelope({ keys: ["afterMessageId"], hasAfter: true, afterRaw: "bad id", hasUnder: false, underRaw: "", hasMessageId: false, messageIdRaw: "" }).errorReason, "after_message_id")
  assert_eq(validate_channel_activity_envelope({ keys: ["underMessageId"], hasAfter: false, afterRaw: "", hasUnder: true, underRaw: "", hasMessageId: false, messageIdRaw: "" }).errorReason, "under_message_id")
  assert_eq(validate_channel_activity_envelope({ keys: ["afterMessageId", "underMessageId"], hasAfter: true, afterRaw: "a1", hasUnder: true, underRaw: "u1", hasMessageId: false, messageIdRaw: "" }).errorReason, "placement_conflict")
  assert_eq(validate_channel_activity_envelope({ keys: ["messageId"], hasAfter: false, afterRaw: "", hasUnder: false, underRaw: "", hasMessageId: true, messageIdRaw: "bad:id" }).errorReason, "activity_message_id")
  let act_ok = validate_channel_activity_envelope({ keys: ["type", "channelId", "afterMessageId", "messageId"], hasAfter: true, afterRaw: " a1 ", hasUnder: false, underRaw: "", hasMessageId: true, messageIdRaw: "m1" })
  assert_true(act_ok.ok)
  assert_eq(act_ok.afterMessageId, "a1")
  assert_eq(act_ok.clientMessageId, "m1")
  // Activity placement
  let pl = plan_activity_placement("work", "", "", true, "ch1", "ch1", "active1")
  assert_eq(pl.inferredAfterMessageId, "active1")
  assert_eq(pl.effectiveAfterMessageId, "active1")
  assert_eq(pl.prAnchorUnder, "active1")
  let pl_u = plan_activity_placement("pull_request", "", "u1", false, "", "ch1", "active1")
  assert_eq(pl_u.prAnchorUnder, "u1")
  // Withdraw, queued switch, parameter control, inbox ack
  assert_true(validate_withdraw_question_id("card_1-A"))
  assert_false(validate_withdraw_question_id("bad:id"))
  assert_true(validate_settle_queued_switch("req1", "model", "opus"))
  assert_true(validate_settle_queued_switch("req1", "effort", "high"))
  assert_false(validate_settle_queued_switch("req1", "bad", "high"))
  assert_true(validate_parameter_control_input("ch1", "ch1", "m1"))
  assert_false(validate_parameter_control_input("ch2", "ch1", "m1"))
  assert_true(validate_inbox_ack_input("ch1", "ch1", "i1", " inb1 ").ok)
  assert_false(validate_inbox_ack_input("ch2", "ch1", "i1", "inb1").ok)
  // Usage limit hold & post commit
  let h1 = plan_usage_limit_hold(true, true, false, "", true, "reason1", "model-scope", true, "2026-01-01")
  assert_true(h1.hasQuotaScope)
  assert_eq(h1.quotaScope, "model-scope")
  assert_true(h1.scopedBillingRefusal)
  let h2 = plan_usage_limit_hold(false, false, true, "explicit-scope", false, "", "", false, "")
  assert_eq(h2.quotaScope, "explicit-scope")
  assert_eq(plan_turn_failure_post_commit(false, "", true, false), "none")
  assert_eq(plan_turn_failure_post_commit(true, "scope", true, false), "offer_retry")
  assert_eq(plan_turn_failure_post_commit(true, "unresolved", true, false), "offer_retry")
  assert_eq(plan_turn_failure_post_commit(true, "account", true, false), "handoff")
  assert_eq(plan_turn_failure_post_commit(true, "account", true, true), "none")
  assert_true(should_check_repeat_before_append(false, ""))
  assert_true(should_check_repeat_before_append(true, "scope"))
  assert_false(should_check_repeat_before_append(true, "account"))
  // Parameter control notice formatting (all branches)
  assert_true(format_parameter_control_notice({ label: "@ag:1", action: "query", parameter: "fast", current: "", pending: "", choices: [], notice: "", error: "nope @u" }).length() > 0)
  assert_true(format_parameter_control_notice({ label: "ag:1", action: "set", parameter: "", current: "", pending: "", choices: [], notice: "", error: "err" }).length() > 0)
  assert_true(format_parameter_control_notice({ label: "ag:1", action: "query", parameter: "fast", current: "on", pending: "off", choices: ["on", "off"], notice: "beta", error: "" }).length() > 0)
  assert_true(format_parameter_control_notice({ label: "ag:1", action: "set", parameter: "fast", current: "on", pending: "off", choices: [], notice: "", error: "" }).length() > 0)
  assert_true(format_parameter_control_notice({ label: "ag:1", action: "set", parameter: "fast", current: "", pending: "", choices: [], notice: "", error: "" }).length() > 0)
  assert_true(format_parameter_control_notice({ label: "ag:1", action: "set", parameter: "fast", current: "on", pending: "", choices: [], notice: "", error: "" }).length() > 0)
  // Join birth & replay metrics
  let obs = "{\"mode\":\"afterSequence\",\"limit\":50,\"entryCount\":3,\"afterSequence\":1,\"cursorSequence\":1,\"effectiveAfterSequence\":1,\"replayedSequence\":4,\"tailSequence\":4,\"truncated\":false}"
  assert_eq(plan_join_birth_metrics_json(true, 50, obs).length(), 0)
  assert_eq(plan_join_birth_metrics_json(false, 50, obs).length(), 2)
  assert_eq(plan_join_birth_metrics_json(false, 50, "{}").length(), 1)
  assert_true(parse_json_obj(plan_replay_metric_json(50, 1, obs, 0, 0)) is Some(_))
  assert_true(parse_json_obj(plan_replay_metric_json(50, 1, "", 2, 9)) is Some(_))
}

///|
test "block_stream_state & postgres_commands: full open/delta/reopen/close/recovery/abort & command builders" {
  let reg = block_stream_registry_create()
  assert_false(block_stream_has_active(reg, "i1"))
  // Live rev watermark ring buffer (> 512 entries)
  block_stream_record_live_rev(reg, "b0", 0)
  block_stream_record_live_rev(reg, "b0", 5)
  block_stream_record_live_rev(reg, "b0", 3)
  for i = 0; i < 520; i = i + 1 {
    block_stream_record_live_rev(reg, "rev_" + i.to_string(), 1)
  }
  // Open plan + commit open
  let sess = "{\"principal\":{\"agentId\":\"a1\",\"agentName\":\"claude\",\"ownerUserId\":\"u1\",\"spaceId\":\"sp1\",\"runId\":\"r1\",\"executionKey\":\"ek1\"},\"run\":{\"instanceId\":\"i1\",\"channelInstanceId\":\"1\"},\"presentation\":{\"gitBranch\":\"main\",\"model\":\"opus\",\"effort\":\"high\"}}"
  let parsed_open = "{\"channelId\":\"ch1\",\"blockId\":\"blk1\",\"mode\":\"create\",\"initialText\":\"hi\",\"baseBody\":\"base\",\"expectedEntityVersion\":1,\"placement\":{\"mode\":\"append\"}}"
  let open_plan = build_block_stream_open_plan_json(reg, sess, parsed_open, 1000.0)
  assert_true(parse_json_obj(open_plan) is Some(_))
  let prep_edit = block_stream_prepare_open(reg, "i1", "blk_edit", "edit", 1000.0)
  assert_false(prep_edit.hasSince)
  block_stream_commit_open(reg, {
    instanceId: "i1", channelId: "ch1", blockId: "blk1", mode: "create", authorLabel: "claude:1",
    placementJson: "{\"mode\":\"append\"}", fromJson: "{\"kind\":\"agent\"}",
    hasSince: true, since: 1000.0, hasBaseBody: true, baseBody: "base",
    hasExpectedEntityVersion: true, expectedEntityVersion: 1,
    principalJson: "{\"kind\":\"agent\"}", initialText: "hi",
    hasStateFrameLiveRev: true, stateFrameLiveRev: 2, minLiveRev: 0, maxBodyBytes: 10,
  })
  assert_true(block_stream_has_active(reg, "i1"))
  // Delta ok -> publish
  let d_ok = block_stream_handle_delta_result(reg, {
    instanceId: "i1", channelId: "ch1", blockId: "blk1", seq: 1, appendText: "!",
    resOk: true, resDuplicate: false, resCode: "", hasStateFrame: true, stateFrameLiveRev: 3, maxBodyBytes: 10,
  })
  assert_eq(d_ok.action, "publish")
  // Delta DO eviction -> reopen self-heal
  let d_reopen = block_stream_handle_delta_result(reg, {
    instanceId: "i1", channelId: "ch1", blockId: "blk1", seq: 2, appendText: "?",
    resOk: false, resDuplicate: false, resCode: "block_stream_not_open", hasStateFrame: false, stateFrameLiveRev: 0, maxBodyBytes: 10,
  })
  assert_eq(d_reopen.action, "reopen")
  assert_eq(d_reopen.reopenInitialText, "hi!?")
  let reopen_req = build_block_stream_reopen_request_json(
    "i1", d_reopen.reopenChannelId, d_reopen.reopenBlockId, d_reopen.reopenAuthorLabel, d_reopen.reopenMode,
    d_reopen.reopenInitialText, true, d_reopen.reopenInitialSeq, d_reopen.hasBaseBody, d_reopen.reopenBaseBody,
    d_reopen.hasExpectedEntityVersion, d_reopen.reopenExpectedEntityVersion, d_reopen.reopenPlacementJson,
    d_reopen.reopenFromJson, d_reopen.hasSince, d_reopen.reopenSince, d_reopen.reopenMinLiveRev, d_reopen.reopenPrincipalJson,
  )
  assert_true(parse_json_obj(reopen_req) is Some(_))
  block_stream_commit_delta_reopen(reg, "i1", "blk1", "hi!?", 2, true, 4, 3)
  // Delta exceeding maxBodyBytes marks mirror incomplete
  let _ = block_stream_handle_delta_result(reg, {
    instanceId: "i1", channelId: "ch1", blockId: "blk1", seq: 3, appendText: "1234567890",
    resOk: true, resDuplicate: false, resCode: "", hasStateFrame: true, stateFrameLiveRev: 5, maxBodyBytes: 10,
  })
  // Close guards
  assert_eq(block_stream_check_close_guards(true, true, false, 0).code, "raw_say_marker_in_message_body")
  assert_eq(block_stream_check_close_guards(true, false, false, 1).code, "agent_instance_required")
  assert_true(block_stream_check_close_guards(true, false, true, 1).allowed)
  // Close recovery (not open with explicit finalBody)
  let rec = block_stream_prepare_close_recovery(reg, "i1", "blk1", "ch1", false, "block_stream_not_open", true, "final", 100)
  assert_true(rec.shouldReopen)
  assert_eq(rec.initialText, "final")
  assert_false(block_stream_prepare_close_recovery(reg, "i1", "blk1", "ch1", true, "", false, "", 100).shouldReopen)
  // Finish close: prefix mismatch keeps stream; ok removes stream
  let f_mis = block_stream_finish_close(reg, "i1", "blk1", false, "block_stream_prefix_mismatch", true, 6)
  assert_false(f_mis.cancelDisconnectAbort)
  assert_true(block_stream_has_active(reg, "i1"))
  let f_ok = block_stream_finish_close(reg, "i1", "blk1", true, "", true, 7)
  assert_true(f_ok.cancelDisconnectAbort)
  assert_true(f_ok.recoverStallNotice)
  assert_false(block_stream_has_active(reg, "i1"))
  // Take all for instance on disconnect
  block_stream_commit_open(reg, {
    instanceId: "i2", channelId: "ch1", blockId: "blk2", mode: "create", authorLabel: "claude",
    placementJson: "", fromJson: "", hasSince: false, since: 0.0, hasBaseBody: false, baseBody: "",
    hasExpectedEntityVersion: false, expectedEntityVersion: 0, principalJson: "{}", initialText: "",
    hasStateFrameLiveRev: false, stateFrameLiveRev: 0, minLiveRev: 0, maxBodyBytes: 100,
  })
  assert_eq(block_stream_take_all_for_instance(reg, "i2").length(), 1)
  assert_eq(block_stream_take_all_for_instance(reg, "i2").length(), 0)
  // Result builder & author label
  assert_eq(agent_stream_author_label("claude", "2"), "claude:2")
  assert_eq(agent_stream_author_label("claude", ""), "claude")
  let res_json = build_block_stream_result_json({
    requestId: "rq1", channelId: "ch1", blockId: "blk1", action: "close", ok: true,
    hasEntityVersion: true, entityVersion: 2, hasSequence: true, sequence: 9,
    hasBody: true, body: "done", hasNotice: true, notice: "ok", code: "", error: "",
  })
  assert_true(parse_json_obj(res_json) is Some(_))
  // Postgres command builders
  let close_pl = build_block_stream_close_payload_json(
    sess,
    "{\"channelId\":\"ch1\",\"blockId\":\"blk1\",\"finalBody\":\"done\",\"finalReplyExecutionId\":\"ex1\",\"readThroughSequence\":5,\"wait\":true,\"launch\":false,\"attachments\":[{\"id\":\"att1\"}]}",
    "{\"model\":\"opus\"}",
    "{\"kind\":\"x\"}",
    "cmd-c",
    "cmd-e",
  )
  assert_true(parse_json_obj(close_pl) is Some(_))
  let app_cmd = build_append_as_run_command_json("c1", "m1", "ch1", "hello", "kind", "a1", "u1", "ag1", "r1", "ek1", "i1", "{}", "{\"k\":1}", ["u1"])
  assert_true(parse_json_obj(app_cmd) is Some(_))
  let stall_pl = build_stall_notice_payloads_json("ch1", "i1", "u1", "n1", "n0", "cu", "ca", "@claude:1", "stalled", 1000.0, 2000.0, 5, 2, "rep1", "{}")
  assert_true(parse_json_obj(stall_pl) is Some(_))
  let st2 = postgres_port_state_create()
  assert_eq(build_stall_recovery_command_json(st2, "i1", "u1", "cmd", "2026"), "")
  postgres_port_state_set_stall_notice(st2, "i1", "{\"noticeId\":\"n1\",\"channelId\":\"ch1\",\"body\":\"b\",\"appMetadata\":{\"source\":\"turn_stalled\"}}")
  assert_true(parse_json_obj(build_stall_recovery_command_json(st2, "i1", "u1", "cmd", "2026")) is Some(_))
  let act_pl = build_activity_append_payloads_json("m1", "ch1", "line", "kind", "prov", "{\"kind\":\"work\"}", "aft1", "und1")
  assert_true(parse_json_obj(act_pl) is Some(_))
  // buildAuthRunBindingJson: valid + every error path
  let auth_ok = build_auth_run_binding_json(
    "{\"runId\":\"r1\",\"instanceId\":\"i1\",\"channelId\":\"ch1\",\"status\":\"running\",\"channelInstanceId\":2}",
    "{\"executionKey\":\"ek1\",\"machineId\":\"m1\",\"hostId\":\"h1\",\"cwd\":\"/app\"}",
    "online", true, 5, true, 9, 5, "org/repo", "2026-01-01", "{\"snapshotAt\":\"2026-01-01\"}",
  )
  assert_eq(json_get_bool(parse_json_obj(auth_ok).unwrap(), "ok"), Some(true))
  assert_eq(json_get_bool(parse_json_obj(build_auth_run_binding_json("{}", "{}", "online", false, 0, false, 0, -1, "", "", "")).unwrap(), "ok"), Some(false))
  assert_eq(json_get_bool(parse_json_obj(build_auth_run_binding_json("{\"runId\":\"r1\"}", "{}", "online", false, 0, false, 0, -1, "", "", "")).unwrap(), "ok"), Some(false))
  assert_eq(json_get_bool(parse_json_obj(build_auth_run_binding_json("{\"runId\":\"r1\",\"instanceId\":\"i1\"}", "{}", "online", false, 0, false, 0, -1, "", "", "")).unwrap(), "ok"), Some(false))
  assert_eq(json_get_bool(parse_json_obj(build_auth_run_binding_json("{\"runId\":\"r1\",\"instanceId\":\"i1\"}", "{\"executionKey\":\"e\"}", "online", false, 0, false, 0, -1, "", "", "")).unwrap(), "ok"), Some(false))
  assert_eq(json_get_bool(parse_json_obj(build_auth_run_binding_json("{\"runId\":\"r1\",\"instanceId\":\"i1\",\"channelId\":\"c1\"}", "{\"executionKey\":\"e\"}", "online", false, 0, false, 0, -1, "", "", "")).unwrap(), "ok"), Some(false))
  assert_eq(json_get_bool(parse_json_obj(build_auth_run_binding_json("{\"runId\":\"r1\",\"instanceId\":\"i1\",\"channelId\":\"c1\",\"status\":\"stopped\"}", "{\"executionKey\":\"e\",\"machineId\":\"m\"}", "online", false, 0, false, 0, -1, "", "", "")).unwrap(), "ok"), Some(false))
  assert_eq(json_get_bool(parse_json_obj(build_auth_run_binding_json("{\"runId\":\"r1\",\"instanceId\":\"i1\",\"channelId\":\"c1\",\"status\":\"running\"}", "{\"executionKey\":\"e\",\"machineId\":\"m\"}", "offline", false, 0, false, 0, -1, "", "", "")).unwrap(), "ok"), Some(false))
  assert_true(parse_json_obj(build_history_observable_event_json("e1", "u1", "a1", "claude", "ch1", "{}", "2026")) is Some(_))
  assert_true(parse_json_obj(build_parameter_control_result_entry_json("ch1", "sp1", "m1", "i1", "note")) is Some(_))
  assert_true(parse_json_obj(build_withdraw_question_command_json("ch1", "m1", "i1", true)) is Some(_))
  assert_true(parse_json_obj(build_unregister_transition_json("cmd1", "u1", "2026", "sp1", "ch1", "i1", 3, true)) is Some(_))
}

///|
test "block_stream_state & postgres_commands & postgres_auth_lifecycle: extra edge cases" {
  let reg = block_stream_registry_create()
  block_stream_commit_open(reg, {
    instanceId: "i1", channelId: "ch1", blockId: "b1", mode: "create", authorLabel: "c:1",
    placementJson: "", fromJson: "", hasSince: true, since: 500.0, hasBaseBody: false, baseBody: "",
    hasExpectedEntityVersion: false, expectedEntityVersion: 0, principalJson: "{}", initialText: "abc",
    hasStateFrameLiveRev: true, stateFrameLiveRev: 4, minLiveRev: 0, maxBodyBytes: 5,
  })
  // Prepare open on already-open stream preserves since & uses existing last_live_rev
  let prep = block_stream_prepare_open(reg, "i1", "b1", "create", 900.0)
  assert_eq(prep.since, 500.0)
  assert_eq(prep.minLiveRev, 4)
  // Duplicate delta -> "none"
  assert_eq(
    block_stream_handle_delta_result(reg, {
      instanceId: "i1", channelId: "ch1", blockId: "b1", seq: 1, appendText: "x",
      resOk: true, resDuplicate: true, resCode: "", hasStateFrame: true, stateFrameLiveRev: 5, maxBodyBytes: 5,
    }).action,
    "none",
  )
  // Close recovery: missing instance, missing block, wrong channel, uses streamed_text when no finalBody, exceeds maxBodyBytes, mirror incomplete
  assert_false(block_stream_prepare_close_recovery(reg, "missing", "b1", "ch1", false, "block_stream_not_open", false, "", 10).shouldReopen)
  assert_false(block_stream_prepare_close_recovery(reg, "i1", "missing", "ch1", false, "block_stream_not_open", false, "", 10).shouldReopen)
  assert_false(block_stream_prepare_close_recovery(reg, "i1", "b1", "wrong_ch", false, "block_stream_not_open", false, "", 10).shouldReopen)
  let rec_streamed = block_stream_prepare_close_recovery(reg, "i1", "b1", "ch1", false, "block_stream_not_open", false, "", 10)
  assert_true(rec_streamed.shouldReopen)
  assert_eq(rec_streamed.initialText, "abc")
  assert_false(block_stream_prepare_close_recovery(reg, "i1", "b1", "ch1", false, "block_stream_not_open", true, "123456", 5).shouldReopen)
  // Make mirror incomplete then test recovery without finalBody
  let _ = block_stream_handle_delta_result(reg, {
    instanceId: "i1", channelId: "ch1", blockId: "b1", seq: 1, appendText: "123456",
    resOk: true, resDuplicate: false, resCode: "", hasStateFrame: true, stateFrameLiveRev: 6, maxBodyBytes: 5,
  })
  assert_false(block_stream_prepare_close_recovery(reg, "i1", "b1", "ch1", false, "block_stream_not_open", false, "", 100).shouldReopen)
  // Untrack missing instance & untrack 1 of 2 streams
  assert_false(block_stream_untrack(reg, "missing", "b1"))
  block_stream_commit_open(reg, {
    instanceId: "i1", channelId: "ch1", blockId: "b2", mode: "edit", authorLabel: "c:1",
    placementJson: "", fromJson: "", hasSince: false, since: 0.0, hasBaseBody: false, baseBody: "",
    hasExpectedEntityVersion: false, expectedEntityVersion: 0, principalJson: "{}", initialText: "",
    hasStateFrameLiveRev: false, stateFrameLiveRev: 0, minLiveRev: 0, maxBodyBytes: 100,
  })
  assert_false(block_stream_untrack(reg, "i1", "b1"))
  assert_true(block_stream_untrack(reg, "i1", "b2"))
  // History observability invalid numeric fields
  assert_eq(plan_join_birth_metrics_json(false, 10, "{\"entryCount\":1}").length(), 1)
  assert_eq(plan_join_birth_metrics_json(false, 10, "{\"entryCount\":1,\"afterSequence\":1}").length(), 1)
  assert_eq(plan_join_birth_metrics_json(false, 10, "{\"entryCount\":1,\"afterSequence\":1,\"cursorSequence\":1}").length(), 1)
  assert_eq(plan_join_birth_metrics_json(false, 10, "{\"entryCount\":1,\"afterSequence\":1,\"cursorSequence\":1,\"effectiveAfterSequence\":1}").length(), 1)
  assert_eq(plan_join_birth_metrics_json(false, 10, "{\"entryCount\":1,\"afterSequence\":1,\"cursorSequence\":1,\"effectiveAfterSequence\":1,\"replayedSequence\":1}").length(), 1)
  assert_eq(plan_join_birth_metrics_json(false, 10, "{\"entryCount\":1,\"afterSequence\":1,\"cursorSequence\":1,\"effectiveAfterSequence\":1,\"replayedSequence\":1,\"tailSequence\":1}").length(), 1)
  // Stall recovery bad JSON & missing body/metadata
  let st = postgres_port_state_create()
  postgres_port_state_set_stall_notice(st, "i_bad", "{bad")
  assert_eq(build_stall_recovery_command_json(st, "i_bad", "u1", "c", "2026"), "")
  postgres_port_state_set_stall_notice(st, "i_nob", "{\"noticeId\":\"n1\",\"channelId\":\"ch1\",\"appMetadata\":{}}")
  assert_eq(build_stall_recovery_command_json(st, "i_nob", "u1", "c", "2026"), "")
  postgres_port_state_set_stall_notice(st, "i_nom", "{\"noticeId\":\"n1\",\"channelId\":\"ch1\",\"body\":\"x\"}")
  assert_eq(build_stall_recovery_command_json(st, "i_nom", "u1", "c", "2026"), "")
  // buildAuthRunBindingJson with id fallback, string channelInstanceId, canonicalCwd
  let auth_fb = build_auth_run_binding_json(
    "{\"id\":\"r_fb\",\"instanceId\":\"i1\",\"channelId\":\"ch1\",\"status\":\"starting\",\"channelInstanceId\":\"3\"}",
    "{\"executionKey\":\"ek1\",\"machineId\":\"m1\",\"canonicalCwd\":\"/canon\"}",
    "busy", false, 0, false, 0, -1, "", "", "",
  )
  assert_eq(json_get_bool(parse_json_obj(auth_fb).unwrap(), "ok"), Some(true))
}
