///|
test "machine_control: prefix bounds, actions, principal, replay, inline lease, pre-commit guard" {
  assert_eq(utf8_prefix_upper_bound("abc"), Some("abd"))
  assert_eq(utf8_prefix_upper_bound("a\u{D7FF}"), Some("a\u{E000}"))
  assert_eq(utf8_prefix_upper_bound("🚀"), Some("\u{1F681}"))
  assert_eq(utf8_prefix_upper_bound("\u{10FFFF}"), None)
  assert_eq(utf8_prefix_upper_bound(""), None)

  let h64 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  assert_true(is_full_sha256_hex(h64))
  assert_true(is_host_derived_machine_id("machine:\{h64}"))
  assert_false(is_host_derived_machine_id("machine:short"))

  let f_enroll = classify_machine_action("enroll", "machine:\{h64}")
  assert_true(f_enroll.valid && f_enroll.is_daemon_record && f_enroll.is_host_derived && !f_enroll.requires_epoch)
  let f_minted = classify_machine_action("connect", "machine:12345678-1234-1234-1234-123456789abc")
  assert_true(f_minted.is_minted_upgrade_required)
  let f_report = classify_machine_action("report", "machine:\{h64}")
  assert_true(f_report.requires_epoch && f_report.requires_registered_connect)
  let f_act = classify_machine_action("activation_prepare", "machine:\{h64}")
  assert_true(f_act.is_activation && f_act.requires_epoch)
  assert_false(classify_machine_action("bogus", "m1").valid)

  assert_true(is_valid_machine_command_type("spawn"))
  assert_true(is_valid_machine_command_type("codex_voice"))
  assert_false(is_valid_machine_command_type("unknown"))
  assert_eq(machine_result_event_type("spawn"), Some("machine_spawn_result"))
  assert_eq(machine_result_event_type("stop"), Some("machine_stop_result"))
  assert_eq(machine_result_event_type("recover_reply"), Some("machine_recover_reply_result"))
  assert_eq(machine_result_event_type("quota_probe"), Some("machine_quota_probe_result"))
  assert_eq(machine_result_event_type("harness_action"), Some("machine_harness_action_result"))
  assert_eq(machine_result_event_type("worktree_action"), Some("machine_worktree_action_result"))
  assert_eq(machine_result_event_type("text_task"), Some("machine_text_task_result"))
  assert_eq(machine_result_event_type("sleep"), Some("machine_sleep_result"))
  assert_eq(machine_result_event_type("log_excerpt"), Some("machine_log_excerpt_result"))
  assert_eq(machine_result_event_type("codex_voice"), Some("machine_codex_voice_result"))
  assert_eq(machine_result_event_type("cleanup"), Some("machine_worktree_cleanup_result"))
  assert_eq(machine_result_event_type("request_resolve"), Some("machine_request_resolve_result"))
  assert_eq(machine_result_event_type("other"), None)

  assert_true(validate_machine_principal("issue", "u1", "m1", Some("user"), Some("u1"), None, None, None).ok)
  assert_false(validate_machine_principal("issue", "u1", "m1", Some("machine"), Some("u1"), None, None, None).ok)
  assert_true(validate_machine_principal("report", "u1", "m1", Some("machine"), Some("machine-daemon:u1:m1"), Some("u1"), Some("m1"), None).ok)
  assert_true(validate_machine_principal("report", "u1", "m1", Some("machine"), Some("machine-daemon:u1:m1:h1"), Some("u1"), Some("m1"), Some("h1")).ok)
  assert_false(validate_machine_principal("report", "u1", "m1", Some("machine"), Some("wrong"), Some("u1"), Some("m1"), Some("h1")).ok)

  assert_true(should_store_machine_replay(false, "confirm-online", None, false))
  assert_false(should_store_machine_replay(true, "confirm-online", None, false))
  assert_false(should_store_machine_replay(true, "report", Some("machine_run_snapshot"), false))
  assert_true(should_store_machine_replay(true, "report", Some("machine_run_snapshot"), true))
  assert_true(should_store_machine_replay(true, "report", Some("other"), false))

  assert_eq(default_machine_inline_lease_ms(FixedArray::from_array(["machine_spawn_inline_auth_v1"])), 60000)
  assert_eq(default_machine_inline_lease_ms(FixedArray::from_array(["machine_command_admission_ack_v1"])), 10000)
  assert_eq(default_machine_inline_lease_ms(FixedArray::from_array([])), 30000)

  let caps = FixedArray::from_array(["machine_command_admission_ack_v1"])
  assert_false(decide_inline_lease_target("issue", true, false, 0.0, false, 0, true, Some("online"), 2.0, caps).eligible)
  assert_false(decide_inline_lease_target("issue_batch", true, false, 0.0, false, 0, true, Some("offline"), 2.0, caps).eligible)
  assert_false(decide_inline_lease_target("issue_batch", true, true, 1.0, false, 0, true, Some("online"), 2.0, caps).eligible)
  let ok_inline = decide_inline_lease_target("issue_batch", true, false, 0.0, false, 0, true, Some("online"), 2.0, caps)
  assert_true(ok_inline.eligible && ok_inline.lease_ms == 10000)
  let custom_inline = decide_inline_lease_target("issue_batch", true, true, 2.0, true, 5000, true, Some("online"), 2.0, caps)
  assert_true(custom_inline.eligible && custom_inline.lease_ms == 5000)

  // Pre-commit guard
  assert_eq(decide_machine_pre_commit_guard("report", true, Some("u2"), Some("m1"), Some("h1"), Some("online"), 1.0, "u1", "m1", "", true, false, 0.0, false, None, None, None, "d1", None).error_code, Some("machine_identity_conflict"))
  assert_eq(decide_machine_pre_commit_guard("failed-deliver", false, None, None, None, None, 0.0, "u1", "m1", "h1", true, false, 0.0, false, None, None, None, "d1", None).decision, "return_undeliverable")
  assert_eq(decide_machine_pre_commit_guard("failed-deliver", true, Some("u1"), Some("m1"), Some("h1"), Some("online"), 3.0, "u1", "m1", "h1", true, true, 2.0, false, None, None, None, "d1", None).decision, "return_stale_failed_deliver")
  assert_eq(decide_machine_pre_commit_guard("failed-deliver", true, Some("u1"), Some("m1"), Some("h1"), Some("online"), 3.0, "u1", "m1", "h1", true, true, 3.0, false, None, None, None, "d1", None).decision, "commit_failed_deliver")
  assert_eq(decide_machine_pre_commit_guard("enroll", true, Some("u1"), Some("m1"), Some("h1"), Some("online"), 1.0, "u1", "m1", "h1", true, false, 0.0, true, Some("d1"), Some("u1"), Some("enroll"), "d1", None).decision, "return_recovered_enrollment")
  assert_eq(decide_machine_pre_commit_guard("enroll", true, Some("u1"), Some("m1"), Some("h1"), Some("online"), 1.0, "u1", "m1", "h1", true, false, 0.0, true, Some("d2"), Some("u1"), Some("enroll"), "d1", None).error_code, Some("idempotency_mismatch"))
  assert_eq(decide_machine_pre_commit_guard("report", false, None, None, None, None, 0.0, "u1", "m1", "h1", true, false, 0.0, false, None, None, None, "d1", None).error_code, Some("machine_daemon_not_registered"))
  assert_eq(decide_machine_pre_commit_guard("activation_begin", false, None, None, None, None, 0.0, "u1", "m1", "h1", true, false, 0.0, false, None, None, None, "d1", None).error_code, Some("machine_daemon_not_registered"))
  assert_eq(decide_machine_pre_commit_guard("connect", true, Some("u1"), Some("m1"), Some("h1"), Some("online"), 1.0, "u1", "m1", "h1", true, false, 0.0, false, None, None, None, "d1", Some("recovering")).error_code, Some("machine_daemon_activation_in_progress"))
  assert_eq(decide_machine_pre_commit_guard("report", true, Some("u1"), Some("m1"), Some("h1"), Some("online"), 2.0, "u1", "m1", "h2", true, true, 1.0, false, None, None, None, "d1", None).error_code, Some("machine_daemon_stale_epoch"))
  assert_eq(decide_machine_pre_commit_guard("confirm-online", true, Some("u1"), Some("m1"), Some("h1"), Some("online"), 2.0, "u1", "m1", "h1", true, true, 2.0, false, None, None, None, "d1", None).decision, "return_confirm_online")
  assert_eq(decide_machine_pre_commit_guard("report", true, Some("u1"), Some("m1"), Some("h1"), Some("online"), 2.0, "u1", "m1", "h2", true, true, 2.0, false, None, None, None, "d1", None).host_id, "h1")
}

///|
test "machine_control: activation state machine, evidence, and receipt" {
  let h64 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  assert_true(activation_may_claim_epoch(false, None, 0.0, 1.0))
  assert_true(activation_may_claim_epoch(true, Some("aborted"), 5.0, 1.0))
  assert_true(activation_may_claim_epoch(true, Some("stable_granted"), 5.0, 5.0))
  assert_false(activation_may_claim_epoch(true, Some("recovering"), 5.0, 5.0))

  // beginActivation
  assert_eq(decide_activation_begin("bad", 10, false, None, None, None, 0.0, None, "tx1", "nd", 1.0, 1.0, false).error_code, Some("machine_activation_identity_invalid"))
  assert_eq(decide_activation_begin(h64, 10, true, Some("tx1"), Some("nd"), Some(h64), 1.0, Some("recovering"), "tx1", "nd", 1.0, 1.0, false).decision, "reuse")
  assert_eq(decide_activation_begin(h64, 10, false, None, None, None, 0.0, None, "tx2", "nd", 1.0, 1.0, true).error_code, Some("machine_activation_rollback_unavailable"))
  assert_eq(decide_activation_begin(h64, 10, true, Some("tx1"), Some("nd2"), Some(h64), 1.0, Some("recovering"), "tx2", "nd", 1.0, 1.0, false).error_code, Some("machine_activation_conflict"))
  assert_eq(decide_activation_begin(h64, 10, true, Some("tx1"), Some("nd2"), Some(h64), 1.0, Some("stable_granted"), "tx2", "nd", 1.0, 2.0, false).error_code, Some("machine_activation_source_epoch_mismatch"))
  assert_eq(decide_activation_begin(h64, 10, true, Some("tx1"), Some("nd2"), Some(h64), 1.0, Some("stable_granted"), "tx2", "nd", 2.0, 2.0, false).decision, "replace_and_insert")
  assert_eq(decide_activation_begin(h64, 10, false, None, None, None, 0.0, None, "tx2", "nd", 2.0, 2.0, false).decision, "insert")

  // activationPrepare
  let nonce32 = "01234567890123456789012345678901"
  let row_rec = "{\"transaction_id\":\"tx1\",\"artifact_sha256\":\"\{h64}\",\"provisional_connection_epoch\":2,\"phase\":\"recovering\",\"expected_run_ids_json\":[\"r1\",\"r2\"],\"expected_run_set_digest\":\"\{h64}\"}"
  let valid_payload = "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[\"r1\",\"r2\"],\"adoptedRunIds\":[\"r1\"],\"naturalTerminalRunIds\":[\"r2\"],\"runSetDigest\":\"\{h64}\",\"adoptedRuns\":[{\"runId\":\"r1\",\"adoptionKeyHash\":\"\{h64}\",\"executableSha256\":\"\{h64}\",\"wrapperNonce\":\"\{nonce32}\",\"processBirthId\":\"12345\"}]}"
  assert_eq(decide_activation_prepare("", valid_payload, 2.0, 10).error_code, Some("machine_activation_identity_mismatch"))
  assert_eq(decide_activation_prepare(row_rec, "", 2.0, 10).error_code, Some("invalid_machine_command"))
  assert_eq(decide_activation_prepare(row_rec, valid_payload, 9.0, 10).error_code, Some("machine_activation_identity_mismatch"))
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[\"r1\",\"r1\"]}", 2.0, 10).error_code, Some("machine_activation_invalid"))
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[123]}", 2.0, 10).error_code, Some("invalid_machine_command"))
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[\"r1\"],\"adoptedRunIds\":[\"r1\"],\"naturalTerminalRunIds\":[\"r1\"],\"runSetDigest\":\"\{h64}\"}", 2.0, 10).error_code, Some("machine_activation_run_accounting_incomplete"))
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[\"r1\",\"r2\"],\"adoptedRunIds\":[\"r1\"],\"naturalTerminalRunIds\":[\"r2\"],\"runSetDigest\":\"\{h64}\",\"adoptedRuns\":\"bad\"}", 2.0, 10).error_code, Some("machine_activation_invalid"))
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[\"r1\",\"r2\"],\"adoptedRunIds\":[\"r1\"],\"naturalTerminalRunIds\":[\"r2\"],\"runSetDigest\":\"\{h64}\",\"adoptedRuns\":[]}", 2.0, 10).error_code, Some("machine_activation_run_evidence_conflict"))
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[\"r1\",\"r2\"],\"adoptedRunIds\":[\"r1\"],\"naturalTerminalRunIds\":[\"r2\"],\"runSetDigest\":\"\{h64}\",\"adoptedRuns\":[{\"runId\":\"r1\",\"adoptionKeyHash\":\"bad\",\"wrapperNonce\":\"\{nonce32}\",\"processBirthId\":\"12345\"}]}", 2.0, 10).error_code, Some("machine_activation_run_evidence_conflict"))
  let prep_ok = decide_activation_prepare(row_rec, valid_payload, 2.0, 10)
  assert_eq(prep_ok.decision, "prepare")
  assert_eq(prep_ok.receipt_id, Some("prepared:tx1:\{h64}"))
  let row_prep = "{\"transaction_id\":\"tx1\",\"artifact_sha256\":\"\{h64}\",\"provisional_connection_epoch\":2,\"phase\":\"activation_prepared\",\"run_set_digest\":\"\{h64}\",\"expected_run_ids_json\":[\"r1\",\"r2\"],\"expected_run_set_digest\":\"\{h64}\"}"
  assert_eq(decide_activation_prepare(row_prep, valid_payload, 2.0, 10).decision, "idempotent")
  let row_other = "{\"transaction_id\":\"tx1\",\"artifact_sha256\":\"\{h64}\",\"provisional_connection_epoch\":2,\"phase\":\"active\",\"expected_run_ids_json\":[\"r1\",\"r2\"],\"expected_run_set_digest\":\"\{h64}\"}"
  assert_eq(decide_activation_prepare(row_other, valid_payload, 2.0, 10).error_code, Some("machine_activation_phase_conflict"))

  // verifyActivationDbEvidence
  let a_ids = FixedArray::from_array(["r1"])
  let t_ids = FixedArray::from_array(["r2"])
  let routes_ok = "[{\"run_id\":\"r1\",\"terminal_at\":null},{\"run_id\":\"r2\",\"terminal_at\":\"2026-01-01T00:00:00Z\"}]"
  let runs_ok = "[{\"run_id\":\"r1\",\"metadata_json\":{\"continuity\":{\"adoptionKeyHash\":\"\{h64}\",\"wrapperNonce\":\"\{nonce32}\",\"processBirthId\":\"12345\",\"executableSha256\":\"\{h64}\"}}}]"
  let ev_ok = "[{\"runId\":\"r1\",\"adoptionKeyHash\":\"\{h64}\",\"wrapperNonce\":\"\{nonce32}\",\"processBirthId\":\"12345\",\"executableSha256\":\"\{h64}\"}]"
  assert_true(verify_activation_db_evidence(a_ids, t_ids, routes_ok, runs_ok, ev_ok).ok)
  assert_false(verify_activation_db_evidence(a_ids, t_ids, "[{\"run_id\":\"r1\",\"terminal_at\":\"2026-01-01\"}]", runs_ok, ev_ok).ok)
  assert_false(verify_activation_db_evidence(a_ids, t_ids, "[{\"run_id\":\"r1\",\"terminal_at\":null}]", runs_ok, ev_ok).ok)
  assert_false(verify_activation_db_evidence(a_ids, t_ids, routes_ok, "[]", ev_ok).ok)
  assert_true(verify_activation_db_evidence(FixedArray::from_array([]), t_ids, routes_ok, "[]", "[]").ok)

  // activationAdvance
  assert_eq(decide_activation_advance("", "{}", 2.0).error_code, Some("machine_activation_identity_mismatch"))
  assert_eq(decide_activation_advance(row_prep, "", 2.0).error_code, Some("invalid_machine_command"))
  assert_eq(decide_activation_advance(row_prep, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"phase\":\"\"}", 2.0).error_code, Some("invalid_machine_command"))
  assert_eq(decide_activation_advance(row_prep, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"phase\":\"bogus\"}", 2.0).error_code, Some("machine_activation_invalid"))
  assert_eq(decide_activation_advance(row_prep, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"phase\":\"active\"}", 2.0).error_code, Some("machine_activation_phase_conflict"))
  let adv_fenced = decide_activation_advance(row_prep, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"phase\":\"active_fenced\"}", 2.0)
  assert_eq(adv_fenced.decision, "advance")
  assert_true(adv_fenced.needs_daemon_fence)
  assert_eq(adv_fenced.receipt_column, Some("active_fenced_receipt_id"))
  let row_fenced = "{\"transaction_id\":\"tx1\",\"artifact_sha256\":\"\{h64}\",\"provisional_connection_epoch\":2,\"phase\":\"active_fenced\",\"active_fenced_receipt_id\":\"af1\"}"
  assert_eq(decide_activation_advance(row_fenced, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"phase\":\"active_fenced\"}", 2.0).decision, "idempotent")
  assert_eq(decide_activation_advance(row_fenced, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"phase\":\"active\"}", 2.0).receipt_column, Some("active_receipt_id"))
  let row_active = "{\"transaction_id\":\"tx1\",\"artifact_sha256\":\"\{h64}\",\"provisional_connection_epoch\":2,\"phase\":\"active\",\"active_receipt_id\":\"a1\"}"
  assert_eq(decide_activation_advance(row_active, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"phase\":\"stable_granted\"}", 2.0).receipt_column, None)
  assert_eq(decide_activation_advance(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"phase\":\"abort\"}", 2.0).next_phase, "aborted")

  // Receipt projection
  assert_eq(project_activation_receipt_json("", None), "{}")
  assert_true(str_contains(project_activation_receipt_json(row_rec, None), "expectedRunIds"))
  assert_true(str_contains(project_activation_receipt_json(row_prep, Some("explicit")), "explicit"))
  assert_true(str_contains(project_activation_receipt_json(row_fenced, None), "af1"))
  assert_true(str_contains(project_activation_receipt_json(row_active, None), "a1"))
}

///|
test "machine_control: commit plan, metadata merge, lease fence, renew, exact result, daemon, batches" {
  // Commit plan & metadata merge
  let p_conn = prepare_daemon_commit_plan("connect", true, Some("offline"), true, Some("host1"), Some("My Host"))
  assert_eq(p_conn.status, "online")
  assert_eq(p_conn.increment_epoch, 1)
  assert_true(p_conn.ensure_machine_name && p_conn.replace_capabilities)
  let p_unreg = prepare_daemon_commit_plan("unregister", true, Some("online"), false, None, Some("  "))
  assert_eq(p_unreg.status, "offline")
  assert_false(p_unreg.skip_update)
  let p_rep = prepare_daemon_commit_plan("report", true, Some("online"), false, None, None)
  assert_true(p_rep.skip_update)
  let p_new = prepare_daemon_commit_plan("enroll", false, None, false, Some(""), None)
  assert_eq(p_new.status, "enrolled")

  let merged1 = merge_daemon_commit_metadata_json(true, Some("{\"opencodeSignedInAt\":\"fake\",\"k\":1,\"harnesses\":{\"capturedAt\":\"2026-01-01\"}}"), Some("{\"opencodeSignedInAt\":\"real\",\"machineResources\":{\"cpu\":1}}"), Some("{\"capturedAt\":\"2026-01-01\"}"), Some("{\"capturedAt\":\"2026-01-02\"}"), 100.0, 200.0)
  assert_true(str_contains(merged1, "\"opencodeSignedInAt\":\"real\""))
  assert_true(str_contains(merged1, "\"2026-01-02\""))
  assert_true(str_contains(merged1, "\"machineResources\""))
  let merged2 = merge_daemon_commit_metadata_json(true, Some("{\"k\":1,\"harnesses\":\"bad\"}"), None, None, Some("{\"capturedAt\":\"2026-01-02\"}"), 0.0, 200.0)
  assert_true(str_contains(merged2, "\"2026-01-02\""))
  let merged3 = merge_daemon_commit_metadata_json(true, Some("{\"k\":1,\"harnesses\":\"bad\"}"), None, None, None, 0.0, 0.0)
  assert_false(str_contains(merged3, "harnesses"))
  let merged4 = merge_daemon_commit_metadata_json(true, Some("{\"k\":1}"), None, None, Some("{\"capturedAt\":\"2026-01-02\"}"), 0.0, 200.0)
  assert_true(str_contains(merged4, "\"2026-01-02\""))
  let merged5 = merge_daemon_commit_metadata_json(false, Some("{\"k\":1}"), None, None, None, 0.0, 0.0)
  assert_eq(merged5, "{}")

  // Required harness capabilities
  assert_true(required_harness_capabilities("cursor", "update", false, false).length() == 2)
  assert_true(required_harness_capabilities("codex", "uninstall", false, false).length() == 2)
  assert_true(required_harness_capabilities("codex", "login_start_account", true, false).length() == 3)
  assert_true(required_harness_capabilities("codex", "logout", false, false).length() == 2)
  assert_true(required_harness_capabilities("codex", "quota_access_allow", false, true).length() == 2)
  assert_true(required_harness_capabilities("codex", "quota_reset", false, false).length() == 2)
  assert_true(required_harness_capabilities("codex", "check", false, false).length() == 2)
  assert_true(required_harness_capabilities("codex", "release", false, false).length() == 2)

  // Issue sleep / recover_reply
  assert_false(validate_issue_sleep_or_recover_payload("sleep", "").ok)
  assert_true(validate_issue_sleep_or_recover_payload("sleep", "{\"type\":\"machine_sleep_agent\",\"requestId\":\"c1\",\"runId\":\"r1\",\"executionKey\":\"e1\",\"instanceId\":\"i1\",\"idleForMillis\":100}").ok)
  assert_false(validate_issue_sleep_or_recover_payload("sleep", "{\"type\":\"machine_sleep_agent\",\"runId\":\"r1\",\"executionKey\":\"e1\",\"instanceId\":\"i1\",\"idleForMillis\":-1}").ok)
  assert_true(validate_issue_sleep_or_recover_payload("recover_reply", "{\"type\":\"machine_recover_reply\",\"requestId\":\"c1\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"e1\",\"channelId\":\"ch1\",\"executionId\":\"ex1\"}").ok)
  assert_false(validate_issue_sleep_or_recover_payload("recover_reply", "{\"type\":\"machine_recover_reply\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"e1\",\"channelId\":\"ch1\",\"executionId\":\"ex1\",\"extra\":1}").ok)
  assert_false(validate_issue_sleep_or_recover_payload("recover_reply", "{\"type\":\"bad\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"e1\",\"channelId\":\"ch1\",\"executionId\":\"ex1\"}").ok)
  assert_false(validate_issue_sleep_or_recover_payload("recover_reply", "{\"type\":\"machine_recover_reply\"}").ok)

  // Lease fence
  assert_eq(evaluate_machine_lease_fence("renew", "live", 2.0, false, "o1", 1.0, 2.0, "leased", Some("o1"), 1.0, 2.0, true, "spawn", 1000.0, 500.0, 100.0, 900.0, 1000.0).reason, Some("renew.epoch"))
  assert_eq(evaluate_machine_lease_fence("renew", "live", 2.0, true, "o1", 1.0, 2.0, "pending", Some("o1"), 1.0, 2.0, true, "spawn", 1000.0, 500.0, 100.0, 900.0, 1000.0).reason, Some("renew.status"))
  assert_eq(evaluate_machine_lease_fence("renew", "live", 2.0, true, "o1", 1.0, 2.0, "leased", Some("o2"), 1.0, 2.0, true, "spawn", 1000.0, 500.0, 100.0, 900.0, 1000.0).reason, Some("renew.owner"))
  assert_eq(evaluate_machine_lease_fence("renew", "live", 2.0, true, "o1", 1.0, 2.0, "leased", Some("o1"), 2.0, 2.0, true, "spawn", 1000.0, 500.0, 100.0, 900.0, 1000.0).reason, Some("renew.generation"))
  assert_eq(evaluate_machine_lease_fence("renew", "live", 2.0, true, "o1", 1.0, 2.0, "leased", Some("o1"), 1.0, 3.0, true, "spawn", 1000.0, 500.0, 100.0, 900.0, 1000.0).reason, Some("renew.version"))
  // Within skew -> ok
  assert_true(evaluate_machine_lease_fence("renew", "live", 2.0, true, "o1", 1.0, 2.0, "leased", Some("o1"), 1.0, 2.0, false, "spawn", 1000.0, 500.0, 100.0, 1500.0, 1000.0).ok)
  // Beyond skew -> expired with timing
  let exp = evaluate_machine_lease_fence("renew", "live", 2.0, true, "o1", 1.0, 2.0, "leased", Some("o1"), 1.0, 2.0, false, "spawn", 1000.0, 500.0, 100.0, 3500.0, 1000.0)
  assert_eq(exp.reason, Some("renew.expired"))
  assert_true(exp.has_timing && exp.lease_window_ms == 500 && exp.lease_expired_for_ms == 2500)

  // Renew expected
  let issued_sp = "{\"launchId\":\"l1\",\"spaceId\":\"s1\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"ek1\",\"channelId\":\"ch1\",\"identityId\":\"ag1\",\"workspace\":{\"canonicalCwd\":\"/repo\"}}"
  let exp_sp = "{\"launchId\":\"l1\",\"spaceId\":\"s1\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"ek1\",\"channelId\":\"ch1\",\"agentId\":\"ag1\",\"workspaceCanonicalCwd\":\"/repo\"}"
  assert_true(validate_renew_expected_json(exp_sp, issued_sp).ok)
  assert_false(validate_renew_expected_json("", issued_sp).ok)
  assert_false(validate_renew_expected_json(exp_sp, "").ok)
  assert_false(validate_renew_expected_json(exp_sp, "{}").ok)
  assert_eq(validate_renew_expected_json("{\"spaceId\":\"s1\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"ek1\",\"channelId\":\"ch1\",\"agentId\":\"ag1\",\"workspaceCanonicalCwd\":\"/repo\"}", issued_sp).error_code, Some("machine_command_payload_mismatch"))
  assert_eq(validate_renew_expected_json("{\"launchId\":\"l2\",\"spaceId\":\"s1\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"ek1\",\"channelId\":\"ch1\",\"agentId\":\"ag1\",\"workspaceCanonicalCwd\":\"/repo\"}", issued_sp).error_code, Some("machine_command_payload_mismatch"))
  assert_eq(validate_renew_expected_json("{\"launchId\":\"l1\",\"spaceId\":\"s2\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"ek1\",\"channelId\":\"ch1\",\"agentId\":\"ag1\",\"workspaceCanonicalCwd\":\"/repo\"}", issued_sp).error_code, Some("machine_command_payload_mismatch"))
  assert_eq(validate_renew_expected_json("{\"launchId\":\"l1\",\"spaceId\":\"s1\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"ek1\",\"channelId\":\"ch1\",\"agentId\":\"ag2\",\"workspaceCanonicalCwd\":\"/repo\"}", issued_sp).error_code, Some("machine_command_payload_mismatch"))

  // Exact result check
  let empty = FixedArray::from_array([])
  assert_eq(validate_exact_command_result_json("spawn", "{}", "wrong", "{}", "c1", "complete", empty, None).reason, Some("complete.type"))
  assert_eq(validate_exact_command_result_json("spawn", "{}", "machine_spawn_result", "{\"requestId\":\"c2\"}", "c1", "complete", empty, None).reason, Some("complete.request_id"))
  assert_eq(validate_exact_command_result_json("quota_probe", "{}", "machine_quota_probe_result", "{\"requestId\":\"c1\",\"extra\":1}", "c1", "complete", FixedArray::from_array(["requestId"]), Some("bad")).reason, Some("complete.quota_probe.envelope"))
  assert_eq(validate_exact_command_result_json("text_task", "{}", "machine_text_task_result", "{\"requestId\":\"c1\",\"extra\":1}", "c1", "complete", FixedArray::from_array(["requestId"]), None).reason, Some("complete.text_task"))
  assert_eq(validate_exact_command_result_json("sleep", "{}", "machine_sleep_result", "{\"requestId\":\"c1\",\"slept\":\"no\"}", "c1", "complete", empty, None).reason, Some("complete.sleep"))
  assert_true(validate_exact_command_result_json("sleep", "{}", "machine_sleep_result", "{\"requestId\":\"c1\",\"slept\":true,\"reason\":\"not_idle\"}", "c1", "complete", empty, None).ok)
  assert_eq(validate_exact_command_result_json("recover_reply", "{\"messageId\":\"m1\"}", "machine_recover_reply_result", "{\"requestId\":\"c1\",\"result\":{\"status\":\"committed\",\"messageId\":\"m2\"}}", "c1", "complete", empty, None).reason, Some("complete.recover_reply"))
  assert_eq(validate_exact_command_result_json("recover_reply", "{\"messageId\":\"m1\"}", "machine_recover_reply_result", "{\"requestId\":\"c1\"}", "c1", "complete", empty, None).reason, Some("complete.recover_reply"))
  assert_eq(validate_exact_command_result_json("spawn", "{\"executionKey\":\"ek1\"}", "machine_spawn_result", "{\"requestId\":\"c1\"}", "c1", "complete", empty, None).reason, Some("complete.target.execution_key.missing"))
  assert_eq(validate_exact_command_result_json("spawn", "{\"executionKey\":\"ek1\"}", "machine_spawn_result", "{\"requestId\":\"c1\",\"executionKey\":\"ek2\"}", "c1", "complete", empty, None).reason, Some("complete.target.execution_key"))
  assert_true(validate_exact_command_result_json("stop", "{\"runId\":\"r1\"}", "machine_stop_result", "{\"requestId\":\"c1\",\"runId\":\"r1\"}", "c1", "replay", empty, None).ok)

  // Command status match, text task targets, resource history, daemon row, unanswered reports, snapshot routes, batch validation
  assert_true(validate_command_status_match_json("spawn", "spawn", "{\"runId\":\"r1\"}", "{\"runId\":\"r1\"}"))
  assert_false(validate_command_status_match_json("stop", "spawn", "{}", "{}"))
  assert_false(validate_command_status_match_json("spawn", "spawn", "{\"runId\":\"r1\"}", "{\"runId\":\"r2\"}"))
  assert_false(validate_command_status_match_json("spawn", "spawn", "", "{}"))

  let ttb = normalize_text_task_targets(FixedArray::from_array(["u1", "u1", "u2"]), FixedArray::from_array(["m1", "m1", "m2"]), 2)
  assert_eq(ttb.owner_ids.length(), 2)

  let rh = deduplicate_resource_history_buckets(FixedArray::from_array([120_500.0, 60_100.0, 60_900.0, 0.0 / 0.0]))
  assert_eq(rh.minute_ms.length(), 2)
  assert_eq(rh.best_indices[0], 2)
  assert_eq(rh.best_indices[1], 0)

  assert_eq(project_daemon_row_json("", "t1", "t2", None, None), "{}")
  let d_json = project_daemon_row_json("{\"daemon_id\":\"d1\",\"owner_user_id\":\"u1\",\"owner_email\":\"a@b.c\",\"hostname\":\"h1\",\"display_name\":null,\"status\":\"online\",\"machine_id\":\"m1\",\"machine_name\":\"Mac\",\"parent_machine_id\":\"pm1\",\"auto_assign\":false,\"active_runs\":2,\"capabilities_json\":[\"c1\"],\"metadata_json\":{},\"version\":3}", "t1", "t2", Some("u_since"), Some("cv_fail"))
  assert_true(str_contains(d_json, "\"unansweredSince\":\"u_since\""))
  assert_true(str_contains(d_json, "\"autoAssign\":false"))

  let unans = build_unanswered_spawn_reports_json("[{\"command_id\":\"c1\",\"command_type\":\"spawn\",\"payload_json\":{\"launchId\":\"l1\",\"runId\":\"r1\",\"channelId\":\"ch1\",\"executionKey\":\"ek1\",\"instanceId\":\"i1\"}},{\"command_id\":\"c2\",\"command_type\":\"stop\",\"payload_json\":{}}]", "u1", "a@b.c", "m1", "h1", 2.0, "silent")
  assert_eq(unans.channel_ids.length(), 1)
  assert_true(str_contains(unans.reports_json, "\"unanswered\":true"))

  let sr = plan_machine_snapshot_routes("[{\"runId\":\" r1 \"},{\"runId\":\"\"}]", 100000.0, true, 90000.0, 15000.0)
  assert_eq(sr.reported_run_ids.length(), 1)
  assert_eq(sr.reconcile_from_ms, 75000.0)
  let sr2 = plan_machine_snapshot_routes("[]", 100000.0, false, 0.0, 15000.0)
  assert_eq(sr2.reconcile_from_ms, 85000.0)

  assert_false(validate_machine_status_batch_ids(FixedArray::from_array([]), 100).ok)
  assert_false(validate_machine_status_batch_ids(FixedArray::from_array(["c1", "c1"]), 100).ok)
  assert_true(validate_machine_status_batch_ids(FixedArray::from_array(["c1", "c2"]), 100).ok)

  assert_false(validate_machine_issue_batch_uniqueness(FixedArray::from_array([]), FixedArray::from_array([]), 100).ok)
  assert_false(validate_machine_issue_batch_uniqueness(FixedArray::from_array(["c1", "c1"]), FixedArray::from_array(["r1", "r2"]), 100).ok)
  assert_true(validate_machine_issue_batch_uniqueness(FixedArray::from_array(["c1", "c2"]), FixedArray::from_array(["r1", "r2"]), 100).ok)
}

///|
test "machine_control: additional edge-case coverage for activation, renew, result, receipt, metadata, daemon" {
  let h64 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  let row_rec = "{\"transaction_id\":\"tx1\",\"artifact_sha256\":\"\{h64}\",\"provisional_connection_epoch\":2,\"phase\":\"recovering\",\"expected_run_ids_json\":[\"r1\"],\"expected_run_set_digest\":\"\{h64}\"}"

  // parse_activation_run_id_array error branches
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\"}", 2.0, 10).error_code, Some("machine_activation_invalid"))
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[\"a\",\"b\"]}", 2.0, 1).error_code, Some("machine_activation_invalid"))
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[\"   \"]}", 2.0, 10).error_code, Some("invalid_machine_command"))
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[\"r1\"],\"adoptedRunIds\":\"bad\"}", 2.0, 10).error_code, Some("machine_activation_invalid"))
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[\"r1\"],\"adoptedRunIds\":[\"r1\"],\"naturalTerminalRunIds\":\"bad\"}", 2.0, 10).error_code, Some("machine_activation_invalid"))
  // adoptedRuns element validation
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[\"r1\"],\"adoptedRunIds\":[\"r1\"],\"naturalTerminalRunIds\":[],\"runSetDigest\":\"\{h64}\",\"adoptedRuns\":[123]}", 2.0, 10).error_code, Some("invalid_machine_command"))
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[\"r1\"],\"adoptedRunIds\":[\"r1\"],\"naturalTerminalRunIds\":[],\"runSetDigest\":\"\{h64}\",\"adoptedRuns\":[{\"runId\":\"\"}]}", 2.0, 10).error_code, Some("invalid_machine_command"))
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[\"r1\"],\"adoptedRunIds\":[\"r1\"],\"naturalTerminalRunIds\":[],\"runSetDigest\":\"\{h64}\",\"adoptedRuns\":[{\"runId\":\"r1\",\"adoptionKeyHash\":\"\{h64}\",\"executableSha256\":123}]}", 2.0, 10).error_code, Some("machine_activation_run_evidence_conflict"))
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[\"r1\"],\"adoptedRunIds\":[\"r1\"],\"naturalTerminalRunIds\":[],\"runSetDigest\":\"\{h64}\",\"adoptedRuns\":[{\"runId\":\"r1\",\"adoptionKeyHash\":\"\{h64}\",\"executableSha256\":null}]}", 2.0, 10).error_code, Some("machine_activation_run_evidence_conflict"))
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[\"r1\"],\"adoptedRunIds\":[\"r1\"],\"naturalTerminalRunIds\":[],\"runSetDigest\":\"\{h64}\",\"adoptedRuns\":[{\"runId\":\"r1\",\"adoptionKeyHash\":\"\{h64}\",\"wrapperNonce\":\"01234567890123456789012345678901\"}]}", 2.0, 10).error_code, Some("machine_activation_run_evidence_conflict"))
  // same_str_set unequal elements of equal length
  assert_eq(decide_activation_prepare(row_rec, "{\"transactionId\":\"tx1\",\"artifactSha256\":\"\{h64}\",\"expectedRunIds\":[\"r9\"],\"adoptedRunIds\":[\"r9\"],\"naturalTerminalRunIds\":[],\"runSetDigest\":\"\{h64}\",\"adoptedRuns\":[]}", 2.0, 10).error_code, Some("machine_activation_run_accounting_incomplete"))

  // verify_activation_db_evidence fallback branches
  assert_false(verify_activation_db_evidence(FixedArray::from_array(["r1"]), FixedArray::from_array([]), "bad", "bad", "bad").ok)
  assert_true(verify_activation_db_evidence(FixedArray::from_array(["r1"]), FixedArray::from_array([]), "[123,{\"run_id\":\"r1\",\"terminal_at\":null}]", "[123,{\"run_id\":\"r1\",\"metadata_json\":{}}]", "[123,{\"runId\":\"r1\"}]").ok)
  assert_eq(decide_activation_advance(row_rec, "{\"transactionId\":\"tx2\",\"artifactSha256\":\"\{h64}\",\"phase\":\"abort\"}", 2.0).error_code, Some("machine_activation_identity_mismatch"))

  // sleep & renew invalid field branches
  assert_false(validate_issue_sleep_or_recover_payload("sleep", "{\"type\":\"wrong\",\"runId\":\"\",\"idleForMillis\":\"no\",\"extra\":1}").ok)
  assert_false(validate_issue_sleep_or_recover_payload("sleep", "{\"type\":\"machine_sleep_agent\",\"runId\":\"r1\",\"executionKey\":\"ek\",\"instanceId\":\"i1\",\"idleForMillis\":1,\"extra\":1}").ok)
  assert_true(evaluate_machine_lease_fence("complete", "generation", 1.0, false, "o1", 1.0, 2.0, "leased", Some("o1"), 1.0, 2.0, false, "spawn", 100.0, 100.0, 100.0, 100.0, 1000.0).ok)
  let exp_clamped = evaluate_machine_lease_fence("renew", "live", 1.0, true, "o1", 1.0, 2.0, "leased", Some("o1"), 1.0, 2.0, false, "spawn", 100.0, 500.0, 500.0, 999999999.0, 1000.0)
  assert_true(exp_clamped.has_timing && exp_clamped.lease_window_ms == 0 && exp_clamped.lease_expired_for_ms == 86400000)

  let valid_iss = "{\"launchId\":\"l1\",\"spaceId\":\"s1\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"ek1\",\"channelId\":\"ch1\",\"identityId\":\"ag1\",\"workspace\":{\"canonicalCwd\":\"/repo\"}}"
  assert_eq(validate_renew_expected_json("{\"launchId\":\"\"}", valid_iss).error_code, Some("invalid_machine_command"))
  assert_eq(validate_renew_expected_json("{\"launchId\":\"l1\"}", "{\"launchId\":\"\",\"workspace\":{}}").error_code, Some("invalid_machine_command"))
  assert_eq(validate_renew_expected_json("{\"launchId\":\"l1\",\"spaceId\":\"\"}", valid_iss).error_code, Some("invalid_machine_command"))
  assert_eq(validate_renew_expected_json("{\"launchId\":\"l1\",\"spaceId\":\"s1\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"ek1\",\"channelId\":\"ch1\",\"agentId\":\"ag1\",\"workspaceCanonicalCwd\":\"/repo\"}", "{\"launchId\":\"l1\",\"spaceId\":\"\",\"workspace\":{}}").error_code, Some("invalid_machine_command"))
  assert_eq(validate_renew_expected_json("{\"launchId\":\"l1\",\"spaceId\":\"s1\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"ek1\",\"channelId\":\"ch1\",\"agentId\":\"\"}", valid_iss).error_code, Some("invalid_machine_command"))
  assert_eq(validate_renew_expected_json("{\"launchId\":\"l1\",\"spaceId\":\"s1\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"ek1\",\"channelId\":\"ch1\",\"agentId\":\"ag1\",\"workspaceCanonicalCwd\":\"/repo\"}", "{\"launchId\":\"l1\",\"spaceId\":\"s1\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"ek1\",\"channelId\":\"ch1\",\"identityId\":\"\",\"workspace\":{\"canonicalCwd\":\"/repo\"}}").error_code, Some("invalid_machine_command"))
  assert_eq(validate_renew_expected_json("{\"launchId\":\"l1\",\"spaceId\":\"s1\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"ek1\",\"channelId\":\"ch1\",\"agentId\":\"ag1\",\"workspaceCanonicalCwd\":\"\"}", valid_iss).error_code, Some("invalid_machine_command"))
  assert_eq(validate_renew_expected_json("{\"launchId\":\"l1\",\"spaceId\":\"s1\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"ek1\",\"channelId\":\"ch1\",\"agentId\":\"ag1\",\"workspaceCanonicalCwd\":\"/repo\"}", "{\"launchId\":\"l1\",\"spaceId\":\"s1\",\"runId\":\"r1\",\"instanceId\":\"i1\",\"executionKey\":\"ek1\",\"channelId\":\"ch1\",\"identityId\":\"ag1\",\"workspace\":{\"canonicalCwd\":\"\"}}").error_code, Some("invalid_machine_command"))

  // exact result extra branches
  let empty = FixedArray::from_array([])
  assert_eq(validate_exact_command_result_json("spawn", "bad", "machine_spawn_result", "bad", "c1", "complete", empty, None).reason, Some("complete.request_id"))
  assert_eq(validate_exact_command_result_json("sleep", "bad", "machine_sleep_result", "{\"requestId\":\"c1\",\"slept\":true,\"reason\":\"bad_r\",\"extra\":1}", "c1", "complete", empty, None).reason, Some("complete.sleep"))
  assert_true(validate_exact_command_result_json("recover_reply", "{\"channelId\":\"ch1\",\"executionId\":\"ex1\"}", "machine_recover_reply_result", "{\"requestId\":\"c1\",\"channelId\":\"ch1\",\"executionId\":\"ex1\",\"result\":{\"status\":\"committed\"}}", "c1", "complete", empty, None).ok)

  assert_true(validate_command_status_match_json("spawn", "spawn", "{}", "bad"))
  assert_eq(normalize_text_task_targets(FixedArray::from_array(["u1"]), FixedArray::from_array(["m1", "m2"]), 10).owner_ids.length(), 1)
  assert_eq(deduplicate_resource_history_buckets(FixedArray::from_array([60_000.0, 60_000.0, 120_000.0])).minute_ms.length(), 2)

  // Receipt fallbacks + metadata merge newer input harnesses + daemon offline
  assert_true(str_contains(project_activation_receipt_json("{\"transaction_id\":\"t1\",\"artifact_sha256\":\"a\",\"provisional_connection_epoch\":1,\"phase\":\"activation_prepared\",\"prepared_receipt_id\":\"pr1\"}", None), "pr1"))
  assert_true(str_contains(project_activation_receipt_json("{\"transaction_id\":\"t1\",\"artifact_sha256\":\"a\",\"provisional_connection_epoch\":1,\"phase\":\"activation_prepared\"}", None), "activation_prepared:t1"))
  assert_true(str_contains(project_activation_receipt_json("{\"transaction_id\":\"t1\",\"artifact_sha256\":\"a\",\"provisional_connection_epoch\":1,\"phase\":\"active_fenced\"}", None), "active_fenced:t1"))
  assert_true(str_contains(project_activation_receipt_json("{\"transaction_id\":\"t1\",\"artifact_sha256\":\"a\",\"provisional_connection_epoch\":1,\"phase\":\"active\"}", None), "active:t1"))
  assert_true(str_contains(project_activation_receipt_json("{\"transaction_id\":\"t1\",\"artifact_sha256\":\"a\",\"provisional_connection_epoch\":1,\"phase\":\"aborted\",\"run_set_digest\":\"d\"}", None), "aborted:t1"))

  let m_newer = merge_daemon_commit_metadata_json(true, Some("bad"), Some("{\"opencodeSignedInAt\":null}"), Some("{\"capturedAt\":\"2026-01-03\"}"), Some("null"), 300.0, 100.0)
  assert_eq(m_newer, "{}")
  let m_newer2 = merge_daemon_commit_metadata_json(true, Some("{\"harnesses\":{}}"), Some("{}"), Some("{\"capturedAt\":\"2026-01-03\"}"), Some("{\"capturedAt\":\"2026-01-02\"}"), 300.0, 100.0)
  assert_true(str_contains(m_newer2, "2026-01-03"))

  let d_off = project_daemon_row_json("{\"daemon_id\":\"d1\",\"owner_user_id\":\"u1\",\"owner_email\":\"e\",\"hostname\":null,\"display_name\":\"Custom\",\"status\":\"offline\",\"machine_id\":\"m1\",\"version\":1}", "t1", "t2", Some("u"), Some("c"))
  assert_true(str_contains(d_off, "\"name\":\"Custom\"") && !str_contains(d_off, "unansweredSince"))
  let u2 = build_unanswered_spawn_reports_json("[123,{\"command_id\":\"c1\",\"command_type\":\"spawn\",\"payload_json\":{\"launchId\":\"l1\",\"runId\":\"r1\",\"channelId\":\"ch1\"}}]", "u1", "e", "m1", "h1", 1.0, "err")
  assert_eq(u2.channel_ids.length(), 1)
  assert_eq(plan_machine_snapshot_routes("[123]", 100.0, false, 0.0, 10.0).reported_run_ids.length(), 0)
}
