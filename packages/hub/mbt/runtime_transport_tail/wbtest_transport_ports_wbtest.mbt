///|
/// White-box unit tests for `human_port.mbt`, `machine_daemon_port.mbt`, `product_port_factory.mbt`, and `relay_product_adapter.mbt`.

///|
test "human_port validation, capabilities, and delivery" {
  assert_eq(is_mobile_human_platform("ios"), true)
  assert_eq(is_mobile_human_platform("android"), true)
  assert_eq(is_mobile_human_platform("macos"), false)
  assert_eq(is_mobile_global_attention_event("channel_mention"), true)
  assert_eq(is_mobile_global_attention_event("other"), false)
  assert_eq(human_compatibility_component("xmatrix-cli-dev"), "cli")
  assert_eq(human_compatibility_component("web"), "app")
  assert_eq(human_compatibility_component("bot"), "")

  assert_eq(human_session_accepts_frame(CAP_BROWSER_READ, "browser_read_requested"), true)
  assert_eq(human_session_accepts_frame(0, "browser_read_requested"), false)
  assert_eq(human_session_accepts_frame(CAP_WORKING_PRESENCE, "working_presence"), true)
  assert_eq(human_session_accepts_frame(CAP_LIVE_BLOCK_DRAFT, "channel_live_block_draft"), true)
  assert_eq(human_session_accepts_frame(CAP_BLOCK_STREAM, "channel_block_state"), true)
  assert_eq(human_session_accepts_frame(CAP_INSTANCE_RECORDS, "instance_records"), true)
  assert_eq(human_session_accepts_frame(0, "instance_activity"), false)
  assert_eq(human_session_accepts_frame(0, "pong"), true)

  assert_eq(human_live_frame_deliverable(false, "c1", 511, "instance_live", "c1"), false)
  assert_eq(human_live_frame_deliverable(true, "c1", CAP_INSTANCE_LIVE, "instance_live", "c1"), true)
  assert_eq(human_live_frame_deliverable(true, "c1", CAP_WORKING_PRESENCE, "working_presence", "c1"), true)
  assert_eq(human_live_frame_deliverable(true, "c1", CAP_LIVE_BLOCK_DRAFT, "channel_live_block_draft", "c1"), true)
  assert_eq(human_live_frame_deliverable(true, "c1", CAP_BLOCK_STREAM, "channel_block_state", "c1"), true)
  assert_eq(human_live_frame_deliverable(true, "c1", 0, "other", "c1"), true)

  let dev_json = "{\"client\":\" web \",\"label\":\" My Tab \",\"version\":\" 1.0 \",\"protocolVersion\":2,\"capabilities\":[\"presence_digest\",\"presence_coverage_v1\",\"instance_records_v1\",\"browser_read_v1\",\"instance_live_v1\",\"working_presence_v1\",\"working_presence_char_span_v1\",\"live_block_draft_v1\",\"block_stream_v1\",123]}"
  let parsed_dev = parse_human_connect_device_json(dev_json)
  assert_true(parsed_dev.contains("\"capsMask\":511"))
  assert_true(build_human_runtime_session_json("{\"id\":\"u1\"}", "now", dev_json, "macos", "beta").contains("\"releaseChannel\":\"beta\""))
  assert_eq(refused_client_fields_json("bad"), "{}")
  assert_true(refused_client_fields_json("{\"client\":\"web\",\"protocolVersion\":2,\"other\":true}").contains("\"protocolVersion\":\"2\""))

  assert_eq(validate_human_authentication("tok", "human_connected", "u1", "u1", "r1", "r1"), true)
  assert_eq(validate_human_authentication("  ", "human_connected", "u1", "u1", "r1", "r1"), false)

  assert_eq(validate_focus_channel_message_json("{\"channelId\":null}").ok, true)
  assert_eq(validate_focus_channel_message_json("{\"channelId\":\"\"}").ok, false)
  assert_eq(validate_focus_channel_message_json("{\"channelId\":\"c1\",\"historyLimit\":0}").ok, false)
  assert_eq(validate_focus_channel_message_json("{\"channelId\":\"c1\",\"historyLimit\":10,\"order\":\"bad\"}").ok, false)
  assert_eq(validate_focus_channel_message_json("{\"channelId\":\"c1\",\"order\":\"sequence\",\"knownContentRevision\":-1}").ok, false)
  assert_eq(validate_focus_channel_message_json("{\"channelId\":\"c1\",\"knownContentRevision\":0,\"knownHeadSequence\":-1}").ok, false)
  assert_eq(validate_focus_channel_message_json("{\"channelId\":\"c1\",\"historyLimit\":50,\"order\":\"position\",\"knownContentRevision\":1,\"knownHeadSequence\":2}").ok, true)
  assert_eq(validate_human_channel_id(" c1 "), "c1")
  assert_eq(validate_human_channel_id("   "), "")

  assert_eq(plan_human_connect_failure_close("inv", "inv", 4001, false).action, "hold_auth_invalid")
  assert_eq(plan_human_connect_failure_close("human_rate_limited", "inv", 4001, false).action, "hold")
  assert_eq(plan_human_connect_failure_close("other", "inv", 4001, false).action, "close")
  assert_eq(plan_human_connect_failure_close("other", "inv", 4001, true).action, "none")

  assert_true(plan_human_channel_delivery_frame_json("bad", "{}", true, "").contains("\"ok\":false"))
  assert_true(plan_human_channel_delivery_frame_json("{}", "bad", true, "").contains("\"ok\":false"))
  assert_true(plan_human_channel_delivery_frame_json("{\"recipientUserIds\":[]}", "{}", true, "").contains("\"ok\":false"))
  assert_true(plan_human_channel_delivery_frame_json("{\"recipientUserIds\":[\"u1\"],\"deliveryKind\":\"update\"}", "{}", false, "").contains("\"ok\":false"))
  let upd = plan_human_channel_delivery_frame_json("{\"recipientUserIds\":[\"u1\"],\"deliveryKind\":\"update\",\"contentAuthority\":{\"protocolVersion\":1,\"contentRevision\":3}}", "{\"channelId\":\"c1\"}", true, "")
  assert_true(upd.contains("\"isEditOnlyUpdate\":true"))
  let recv = plan_human_channel_delivery_frame_json("{\"recipientUserIds\":[\"u1\"],\"clientMessageId\":\"cm1\",\"recipientNotifications\":[{\"userId\":\"u1\",\"notification\":{\"kind\":\"mention\"}}]}", "{\"channelId\":\"c1\"}", false, "u1")
  assert_true(recv.contains("\"clientMessageId\":\"cm1\""))
  assert_true(recv.contains("\"notification\""))
  let recv_null = plan_human_channel_delivery_frame_json("{\"recipientUserIds\":[\"u1\"],\"recipientNotifications\":[{\"userId\":\"u1\",\"notification\":null}]}", "{\"channelId\":\"c1\"}", false, "u1")
  assert_true(!recv_null.contains("\"notification\""))

  assert_eq(extract_recipient_user_ids("[\" u1 \",\"u1\",\"\",1]"), ["u1"])
  assert_eq(plan_human_live_block_draft_error("not_found"), "Channel not found")
  assert_eq(plan_human_live_block_draft_error("forbidden"), "Write access is required to edit this Channel")
  assert_eq(plan_human_live_block_draft_error("ok"), "")
  assert_true(plan_deliver_to_user_activity_split_json("[{\"channelId\":\"c1\"},{\"channelId\":\"c2\"},1]", true, "c1").contains("\"focused\":[{\"channelId\":\"c1\"}]"))
  assert_true(plan_human_deliver_records_filter_json("[{\"channelId\":\"c1\"},{\"channelId\":\"c2\"},1]", true, "c1").contains("\"unchanged\":false"))
}

///|
test "machine_daemon_port routes, capabilities, parsers, and command builders" {
  assert_eq(plan_machine_execute_route("machine_activation_begin", [], "", "", false, 0, 1).action, "activation_begin")
  assert_eq(plan_machine_execute_route("machine_activation_prepare", [], "", "", false, 0, 1).action, "activation_prepare")
  assert_eq(plan_machine_execute_route("machine_activation_advance", [], "", "", false, 0, 1).action, "activation_advance")
  assert_eq(plan_machine_execute_route("machine_command_lease_renew", [], "", "", false, 0, 1).route, "lease_renew")
  assert_eq(plan_machine_execute_route("machine_command_admitted", [], "", "", false, 0, 1).route, "command_admitted")
  let gated_msgs : FixedArray[String] = [
    "machine_harness_action_result", "machine_text_task_result", "machine_sleep_result",
    "machine_log_excerpt_result", "machine_codex_voice_result", "machine_worktree_action_result",
    "machine_quota_probe_result",
  ]
  for m in gated_msgs {
    assert_eq(plan_machine_execute_route(m, [], "r1", "r1", true, 1, 1).errorCode, "machine_report_unsupported")
  }
  assert_eq(plan_machine_execute_route("machine_quota_probe_result", ["machine_quota_probe_v2"], "r1", "r1", true, 1, 2).errorCode, "machine_quota_probe_stale")
  assert_eq(plan_machine_execute_route("machine_quota_probe_result", ["machine_quota_probe_v2"], "r1", "r1", true, 2, 2).action, "complete")
  assert_eq(plan_machine_execute_route("unregister", [], "", "", false, 0, 1).action, "unregister")
  assert_eq(plan_machine_execute_route("machine_spawn_result", [], "", "", false, 0, 1).isRunLifecycleReplica, true)
  assert_eq(plan_machine_execute_route("machine_run_snapshot", [], "", "", false, 0, 1).action, "report")

  assert_eq(claim_lease_ms(["machine_spawn_inline_auth_v1"]), 60000)
  assert_eq(claim_lease_ms(["machine_command_admission_ack_v1"]), 10000)
  assert_eq(claim_lease_ms([]), 30000)

  let eff = compute_effective_claim_command_types(["spawn", "quota_probe"], ["reply_recovery_v1", "machine_sleep_agent_v1"])
  assert_eq(eff, ["spawn", "recover_reply", "sleep"])
  assert_true(!redact_audit_payload_json("{\"token\":\"s\",\"ok\":true}").contains("token"))
  assert_eq(machine_lease_key("u", "m", "h", "r"), "[\"u\",\"m\",\"h\"]\u{0000}r")

  assert_true(extract_probe_changed_harnesses_json("{\"registrationQuotaProbeHarnesses\":[\"codex\",\"codex\",1],\"audit\":{\"at\":\"t1\"}}", "now").contains("\"readAfter\":\"t1\""))
  assert_true(extract_probe_changed_harnesses_json("{\"registrationQuotaProbeHarness\":\"claude\"}", "now").contains("claude"))

  // activation receipt parser
  assert_true(parse_activation_receipt_json("bad", "r").contains("\"ok\":false"))
  assert_true(parse_activation_receipt_json("{}", "r").contains("activation.phase"))
  assert_true(parse_activation_receipt_json("{\"phase\":\"bad\"}", "r").contains("invalid activation phase"))
  assert_true(parse_activation_receipt_json("{\"phase\":\"active\"}", "").contains("requestId"))
  assert_true(parse_activation_receipt_json("{\"phase\":\"active\"}", "r").contains("transactionId"))
  assert_true(parse_activation_receipt_json("{\"phase\":\"active\",\"transactionId\":\"t\"}", "r").contains("artifactSha256"))
  assert_true(parse_activation_receipt_json("{\"phase\":\"active\",\"transactionId\":\"t\",\"artifactSha256\":\"a\"}", "r").contains("connectionEpoch"))
  assert_true(parse_activation_receipt_json("{\"phase\":\"active\",\"transactionId\":\"t\",\"artifactSha256\":\"a\",\"connectionEpoch\":1}", "r").contains("receiptId"))
  assert_true(parse_activation_receipt_json("{\"phase\":\"active\",\"transactionId\":\"t\",\"artifactSha256\":\"a\",\"connectionEpoch\":1,\"receiptId\":\"rc\",\"expectedRunIds\":\"bad\"}", "r").contains("expectedRunIds"))
  assert_true(parse_activation_receipt_json("{\"phase\":\"active\",\"transactionId\":\"t\",\"artifactSha256\":\"a\",\"connectionEpoch\":1,\"receiptId\":\"rc\",\"expectedRunIds\":[1]}", "r").contains("expectedRunIds"))
  assert_true(parse_activation_receipt_json("{\"phase\":\"active\",\"transactionId\":\"t\",\"artifactSha256\":\"a\",\"connectionEpoch\":1,\"receiptId\":\"rc\",\"expectedRunIds\":[\"\"]}", "r").contains("expectedRunIds"))
  assert_true(parse_activation_receipt_json("{\"phase\":\"active\",\"transactionId\":\"t\",\"artifactSha256\":\"a\",\"connectionEpoch\":1,\"receiptId\":\"rc\",\"expectedRunIds\":[\"r1\",\"r1\"]}", "r").contains("duplicate"))
  let rec_ok = parse_activation_receipt_json("{\"phase\":\"active_fenced\",\"transactionId\":\"t\",\"artifactSha256\":\"a\",\"connectionEpoch\":2,\"receiptId\":\"rc\",\"runSetDigest\":\"d\",\"expectedRunIds\":[\"r1\"],\"preparedReceiptId\":\"p\",\"activeFencedReceiptId\":\"af\",\"activeReceiptId\":\"ar\"}", "r")
  assert_true(rec_ok.contains("\"ok\":true"))

  // serialized daemon parser
  assert_true(parse_serialized_daemon_json("bad").contains("\"ok\":false"))
  assert_true(parse_serialized_daemon_json("{}").contains("daemon.id"))
  assert_true(parse_serialized_daemon_json("{\"id\":\"1\"}").contains("daemon.userId"))
  assert_true(parse_serialized_daemon_json("{\"id\":\"1\",\"userId\":\"u\"}").contains("daemon.email"))
  assert_true(parse_serialized_daemon_json("{\"id\":\"1\",\"userId\":\"u\",\"email\":\"e\"}").contains("daemon.name"))
  assert_true(parse_serialized_daemon_json("{\"id\":\"1\",\"userId\":\"u\",\"email\":\"e\",\"name\":\"n\"}").contains("daemon.lastSeenAt"))
  assert_true(parse_serialized_daemon_json("{\"id\":\"1\",\"userId\":\"u\",\"email\":\"e\",\"name\":\"n\",\"lastSeenAt\":\"t\"}").contains("daemon.status"))
  assert_true(parse_serialized_daemon_json("{\"id\":\"1\",\"userId\":\"u\",\"email\":\"e\",\"name\":\"n\",\"lastSeenAt\":\"t\",\"status\":\"bad\"}").contains("invalid daemon.status"))
  let d_ok = parse_serialized_daemon_json("{\"id\":\"1\",\"userId\":\"u\",\"email\":\"e\",\"name\":\"n\",\"lastSeenAt\":\"t\",\"firstSeenAt\":\"f\",\"status\":\"online\",\"machineId\":\"m\",\"hostId\":\"h\",\"hostName\":\"hn\",\"hostname\":\"hh\",\"activeRuns\":2,\"metadata\":{\"k\":1}}")
  assert_true(d_ok.contains("\"activeRuns\":2"))

  assert_true(validate_terminal_instance_ids_json("{}").contains("\"ok\":true"))
  assert_true(validate_terminal_instance_ids_json("{\"terminalInstanceIds\":1}").contains("\"ok\":false"))
  assert_true(validate_terminal_instance_ids_json("{\"terminalInstanceIds\":[\"\"]}").contains("\"ok\":false"))
  assert_true(validate_terminal_instance_ids_json("{\"terminalInstanceIds\":[\"i1\"]}").contains("\"ids\":[\"i1\"]"))

  assert_true(plan_snapshot_channels_json("{\"runLifecycleChannelIds\":[\"c1\",1]}", ["c1", "c2"], true, true, 2, 5, "", "fb").contains("\"snapshotIdentity\":\"2:5\""))
  assert_true(plan_snapshot_channels_json("{}", [], false, false, 0, 0, "req1", "fb").contains("\"snapshotIdentity\":\"req1\""))
  assert_true(plan_snapshot_channels_json("{}", [], false, false, 0, 0, "", "fb").contains("\"snapshotIdentity\":\"fb\""))

  assert_true(plan_post_execute_ack_json("machine_request_notice", "report", "r", "", "c", false, "").contains("error"))
  assert_true(plan_post_execute_ack_json("machine_request_notice", "report", "r", "", "c", false, "m1").contains("machine_request_notice_accepted"))
  assert_true(plan_post_execute_ack_json("machine_spawn_result", "complete", "r", "", "", false, "").contains("machine_command_completion_acked"))
  assert_true(plan_post_execute_ack_json("machine_run_exited", "report", "r", "run1", "", false, "").contains("machine_run_report_acked"))
  assert_true(plan_post_execute_ack_json("machine_run_snapshot", "report", "", "", "", false, "").contains("machine_run_snapshot_acked"))
  assert_true(plan_post_execute_ack_json("unregister", "unregister", "r", "", "", false, "").contains("unregistered"))
  assert_true(plan_post_execute_ack_json("other", "report", "", "", "", false, "").contains("\"none\""))

  assert_true(build_machine_connect_command_json("cmd1", "connect", "{\"ownerUserId\":\"u\",\"ownerEmail\":\"e\",\"machineId\":\"m\",\"hostId\":\"h\",\"hostName\":\"hn\"}", "{\"kind\":\"m\"}", "{\"hostname\":\"hh\",\"displayName\":\"d\",\"requestId\":\"r\",\"activation\":{}}").contains("\"action\":\"connect\""))
  assert_true(build_machine_session_command_json("cmd1", "complete", "{}", "{}", false, "", false, "").contains("\"ok\":false"))
  assert_true(build_machine_session_command_json("cmd1", "complete", "{\"principal\":{\"ownerUserId\":\"u\",\"ownerEmail\":\"e\",\"machineId\":\"m\",\"hostId\":\"h\",\"hostName\":\"hn\"},\"connectionEpoch\":1,\"displayName\":\"d\"}", "{\"k\":1}", true, "{\"type\":\"machine_spawn_result\",\"requestId\":\"r1\",\"ok\":false,\"token\":\"secret\"}", true, "{\"leaseId\":\"l1\"}").contains("\"success\":false"))
  assert_true(build_machine_session_command_json("cmd1", "renew", "{\"principal\":{}}", "{}", true, "{\"type\":\"x\"}", true, "{\"leaseId\":\"l1\"}").contains("\"replayable\":false"))
  assert_eq(plan_positive_int_or_fallback(true, 3.0, 1), 3)
  assert_eq(plan_positive_int_or_fallback(false, 0.0, 5), 5)
  assert_true(build_spawn_launch_update_json("l", "c", "u", true, "s", "n", "", false).contains("\"state\":\"spawned\""))
  assert_true(build_spawn_launch_update_json("l", "c", "u", false, "", "n", "boom", true).contains("\"errorCode\":\"daemon_spawn_failed\""))
  assert_eq(plan_run_lifecycle_post_action(true, true, true, true, "machine_stop_result", ""), "wake_terminal")
  assert_eq(plan_run_lifecycle_post_action(false, false, true, true, "machine_stop_result", ""), "none")
  assert_eq(plan_run_lifecycle_post_action(false, true, true, true, "machine_stop_result", "reborn-predecessor"), "replica_reborn")
  assert_eq(plan_run_lifecycle_post_action(false, true, true, true, "machine_stop_result", ""), "replica_reg_stop")
  assert_eq(plan_run_lifecycle_post_action(false, true, true, true, "machine_run_exited", ""), "replica_exited")
  assert_eq(plan_run_lifecycle_post_action(false, true, true, true, "machine_spawn_result", ""), "replica_only")
}

///|
test "product_port_factory and relay_product_adapter planners" {
  assert_eq(is_supported_runtime_signal_type("presence_update"), true)
  assert_eq(is_supported_runtime_signal_type("unknown"), false)
  assert_eq(has_current_quota_reading("observed"), true)
  assert_eq(has_current_quota_reading("exhausted"), false)
  assert_eq(plan_audience_quota_decision(false, false, 0.0, 0.0, 0.0, 0.0, 60000.0), "no_registration")
  assert_eq(plan_audience_quota_decision(true, true, 100.0, 100.0, 1000.0, 2000.0, 60000.0), "use_held")
  assert_eq(plan_audience_quota_decision(true, true, 200.0, 100.0, 1000.0, 2000.0, 60000.0), "refresh")
  assert_eq(resolve_presence_shown_status("update", "online", true, false).offlineReason, "machine_offline")
  assert_eq(resolve_presence_shown_status("disconnect", "offline", true, false).offlineReason, "")
  assert_eq(dedupe_capped_owners(["u1", "u1", "", "u2", "u3"], 2), ["u1", "u2"])
  assert_true(normalize_control_result_json("{\"value\":\"v\",\"error\":\"e\",\"interruptedTurn\":true,\"queued\":true,\"interruptOutcome\":\"o\",\"executionId\":\"x\"}").contains("\"queued\":true"))

  assert_true(plan_disconnect_presence_json("ev1", "u1", "a1", "Agent", "c1", "i1", "", "now").contains("\"channelInstanceId\":\"1\""))
  let ls1 = build_live_agent_signal_message_json("{\"principal\":{\"agentId\":\"a\",\"agentName\":\"n\",\"channelId\":\"c\"},\"run\":{\"instanceId\":\"i\"}}", "{\"type\":\"agent_lifecycle\",\"layer\":\"l\",\"status\":\"s\",\"reason\":\"r\",\"detail\":\"d\",\"snapshot\":{}}", "now", "fb", false)
  assert_true(ls1.contains("\"type\":\"agent_lifecycle\""))
  let ls2 = build_live_agent_signal_message_json("{\"principal\":{\"ownerUserId\":\"u\",\"agentId\":\"a\",\"agentName\":\"n\"},\"run\":{\"instanceId\":\"i\",\"channelInstanceId\":\"2\"}}", "{\"type\":\"event_publish\",\"channelId\":\"c\",\"eventId\":\"e1\",\"timestamp\":\"t1\",\"eventType\":\"et\",\"payload\":{\"agent\":{\"x\":1}}}", "now", "fb", true)
  assert_true(ls2.contains("\"id\":\"e1\""))
  let ls3 = build_live_agent_signal_message_json("{\"principal\":{},\"run\":{\"instanceId\":\"i\"}}", "{\"type\":\"event_publish\",\"channelId\":\"c\"}", "now", "fb", false)
  assert_true(ls3.contains("\"id\":\"fb\""))
  assert_eq(build_live_agent_signal_message_json("{}", "{\"type\":\"other\"}", "now", "fb", false), "null")

  assert_true(normalize_presentable_sender_json("{\"from\":{\"identityId\":\"user:u1\",\"name\":\"N\"}}").contains("\"email\":\"u1@xmatrix.local\""))
  assert_true(normalize_presentable_sender_json("{\"from\":{\"identityId\":\"rawid\"}}").contains("\"userId\":\"rawid\""))
  assert_true(normalize_presentable_sender_json("{}").contains("\"userId\":\"unknown\""))
  assert_true(normalize_agent_channel_history_json("{\"messages\":[{\"sequence\":5,\"from\":{\"userId\":\"u1\",\"label\":\"L\",\"email\":\"e\"}}],\"principalAckedSequence\":2,\"contentAuthority\":{\"contentRevision\":4}}").contains("\"headSequence\":5"))
  assert_true(normalize_agent_channel_history_json("{\"messages\":[],\"historyHeadSequence\":9}").contains("\"headSequence\":9"))
  assert_true(normalize_agent_channel_history_json("{\"messages\":[],\"historyHeadSequence\":-1}").contains("\"headSequence\":0"))
  assert_true(plan_fast_presence_recipients_json("u1", ["u1", "u2"]).contains("u2"))
  assert_true(plan_full_presence_recipients_json(["u1", "u2"], "u1", "disconnect", true, true).contains("\"sendLifecycle\":true"))
  assert_true(normalize_edited_since_entries_json("[{\"message\":{\"from\":{}},\"notifyAgentsMaxVersion\":2},1]").contains("\"notifyAgentsMaxVersion\":2"))

  // relay_product_adapter
  assert_eq(is_relay_runtime_product_connect_path("/internal/product-connect/human"), true)
  assert_eq(is_relay_runtime_product_connect_path("/other"), false)
  assert_eq(is_product_hibernation_attachment_domain("human"), true)
  assert_eq(is_product_hibernation_attachment_domain("other"), false)
  assert_eq(plan_product_fetch_route("POST", "/internal/product-connect/human", "websocket").status, 404)
  assert_eq(plan_product_fetch_route("GET", "/internal/product-connect/human", "").status, 426)
  assert_eq(plan_product_fetch_route("GET", "/internal/product-connect/human", "WebSocket").domainKind, "human")
  assert_eq(plan_product_fetch_route("GET", "/internal/product-connect/agent-instance", "websocket").domainKind, "agent")
  assert_eq(plan_product_fetch_route("GET", "/internal/product-connect/machine-daemon", "websocket").domainKind, "daemon")
  assert_eq(format_agent_actor_name("", ""), "")
  assert_eq(format_agent_actor_name("Bot", ""), "Bot:1")
  assert_eq(format_agent_actor_name("Bot", "2"), "Bot:2")

  assert_eq(plan_agent_presence_live_output_action("disconnect", "offline", "", false, false, "", false), "clear_by_instance")
  assert_eq(plan_agent_presence_live_output_action("update", "busy", "", true, false, "", false), "resolve_waiting")
  assert_eq(plan_agent_presence_live_output_action("update", "idle", "busy", false, false, "", false), "clear_resting")
  assert_eq(plan_agent_presence_live_output_action("update", "idle", "idle", false, false, "", true), "seed_resting")
  assert_eq(plan_agent_presence_live_output_action("update", "idle", "idle", false, true, "reading", true), "noop")
  assert_eq(plan_agent_presence_live_output_action("connect", "online", "", false, false, "", true), "seed_resting")
  assert_eq(plan_agent_presence_live_output_action("update", "busy", "", false, false, "", false), "noop")

  assert_true(build_client_network_sample_event_json("u", "a", "n", "i", "{\"channelId\":\"c\",\"mode\":\"ws\"}", "e1", "now").contains("\"type\":\"observable_event\""))
  assert_true(plan_human_commit_draft_clear_json("{}").contains("\"clear\":false"))
  assert_true(plan_human_commit_draft_clear_json("{\"channelId\":\"c\",\"deliveryKind\":\"update\"}").contains("\"clear\":false"))
  assert_true(plan_human_commit_draft_clear_json("{\"channelId\":\"c\",\"deliveryKind\":\"update\",\"messageId\":\"m\",\"editedBy\":{\"kind\":\"user\",\"userId\":\"\"}}").contains("\"clear\":false"))
  assert_true(plan_human_commit_draft_clear_json("{\"channelId\":\"c\",\"deliveryKind\":\"update\",\"messageId\":\"m\",\"from\":{\"kind\":\"agent\"}}").contains("\"clear\":false"))
  assert_true(plan_human_commit_draft_clear_json("{\"channelId\":\"c\",\"deliveryKind\":\"update\",\"messageId\":\"m\",\"from\":{\"kind\":\"user\",\"userId\":\"u1\"}}").contains("\"mode\":\"edit\""))
  assert_true(plan_human_commit_draft_clear_json("{\"channelId\":\"c\",\"from\":{\"kind\":\"user\",\"userId\":\"\"}}").contains("\"clear\":false"))
  assert_true(plan_human_commit_draft_clear_json("{\"channelId\":\"c\",\"from\":{\"kind\":\"agent\"}}").contains("\"clear\":false"))
  assert_true(plan_human_commit_draft_clear_json("{\"channelId\":\"c\",\"from\":{\"kind\":\"user\",\"userId\":\"u1\"},\"afterMessageId\":\"a\",\"parentMessageId\":\"p\"}").contains("\"mode\":\"insert\""))
  assert_eq(plan_watch_grant_flags(true, false, true, false), [false, true, true])
  assert_eq(extract_offline_instance_record_ids("[{\"id\":\"i1\",\"status\":\"offline\"},{\"id\":\"i2\",\"status\":\"online\"},1]"), ["i1"])
  assert_true(plan_channel_agent_presence_delivery_json(true, true, true, true, "[{\"userId\":\"u1\",\"digest\":true,\"card\":true,\"channel\":true,\"immediate\":[\"lifecycle\",\"observable\"]},1]").contains("\"sendObservable\":true"))
  assert_true(plan_record_agent_attention_json("{\"instanceId\":\"i\",\"containerKind\":\"channel\",\"containerId\":\"c\",\"blockId\":\"b\",\"verb\":\"reading\",\"source\":\"s\"}", "Bot", "2", "hc").contains("\"actorName\":\"Bot:2\""))
  assert_true(plan_record_agent_attention_json("{\"instanceId\":\"i\",\"actorName\":\"Fallback\",\"containerKind\":\"channel\",\"containerId\":\"c\",\"blockId\":\"b\",\"verb\":\"reading\",\"source\":\"s\"}", "", "", "").contains("\"actorName\":\"Fallback\""))
}
