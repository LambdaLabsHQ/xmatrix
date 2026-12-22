///|
/// Whitebox tests for `shared.mbt`, `routes_inline_comments.mbt`, and `routes_auth_space.mbt`.

///|
test "shared primitives and helpers coverage" {
  // sub_str edge clamping
  inspect(sub_str("abc", -2, 10), content="abc")
  inspect(sub_str("abc", 5, 2), content="")
  inspect(sub_str("abc", 1, 2), content="b")
  // trim_str & ws
  inspect(trim_str(" \t\n\r\u{00A0}\u{FEFF}\u{2028}\u{2029}\u{3000}hi "), content="hi")
  inspect(to_ascii_lower("AbC-123Z"), content="abc-123z")
  inspect(has_control_char("ok"), content="false")
  inspect(has_control_char("a\u{0007}b"), content="true")
  inspect(has_control_char("a\u{007F}b"), content="true")
  inspect(is_lower_hex_exact("0123456789abcdef", 16), content="true")
  inspect(is_lower_hex_exact("0123456789abcde", 16), content="false")
  inspect(is_lower_hex_exact("0123456789abcdeG", 16), content="false")
  inspect(is_canonical_uuid("123e4567-e89b-12d3-a456-426614174000"), content="true")
  inspect(is_canonical_uuid("short"), content="false")
  inspect(is_canonical_uuid("123e4567Xe89b-12d3-a456-426614174000"), content="false")
  inspect(is_canonical_uuid("123e4567-e89b-12d3-a456-42661417400Z"), content="false")
  inspect(is_ascii_digits(""), content="false")
  inspect(is_ascii_digits("12a"), content="false")
  inspect(is_ascii_digits("0129"), content="true")
  inspect(is_positive_int_str(""), content="false")
  inspect(is_positive_int_str("0"), content="false")
  inspect(is_positive_int_str("1a"), content="false")
  inspect(is_positive_int_str("42"), content="true")
  assert_eq(parse_nonneg_int_str("abc"), None)
  assert_eq(parse_nonneg_int_str("999999999999999999"), None)
  assert_eq(parse_nonneg_int_str("123"), Some(123L))
  assert_eq(parse_int_prefix(""), None)
  assert_eq(parse_int_prefix("+"), None)
  assert_eq(parse_int_prefix("-15abc"), Some(-15))
  assert_eq(parse_int_prefix("+42"), Some(42))
  assert_eq(parse_int_prefix("9999999999"), None)
  assert_eq(parse_int_prefix("-2147483649"), None)
  inspect(starts_with_str("ab", "abc"), content="false")
  inspect(starts_with_str("abc", "abd"), content="false")
  inspect(ends_with_str("ab", "abc"), content="false")
  inspect(ends_with_str("abc", "bd"), content="false")
  inspect(ends_with_str("abc", "bc"), content="true")
  inspect(join_strings([], ","), content="")
  inspect(join_strings(["a", "b"], ","), content="a,b")
  // utf8_byte_len across 1, 2, 3, 4 byte sequences & lone surrogate
  inspect(utf8_byte_len("a\u{00E9}\u{4E2D}\u{1F600}"), content="10")
  // lone high surrogate via JSON escape? Build with code unit via string? Use Int::unsafe_to_char?
  // url_encode_component across ASCII, 2-byte, 3-byte, 4-byte
  inspect(url_encode_component("a-z_0.9!~*'() "), content="a-z_0.9!~*'()%20")
  inspect(url_encode_component("\u{00E9}\u{4E2D}\u{1F600}"), content="%C3%A9%E4%B8%AD%F0%9F%98%80")
  // ws ticket helper
  let ws_bad = first_ws_subprotocol_ticket("http", "p.abc", "p.", "bad")
  assert_eq(ws_bad.ok, false)
  assert_eq(ws_bad.status, 426)
  let ws_ok = first_ws_subprotocol_ticket("websocket", "p.tok123, other", "p.", "bad")
  assert_eq(ws_ok.ok, true)
  assert_true(ws_ok.payload_json.contains("tok123"))
}

///|
test "inline comments precheck, command options, and optional json" {
  let r1 = plan_inline_message_precheck(true, true, true, false, "")
  assert_eq(r1.ok, false)
  assert_eq(r1.status, 400)
  assert_eq(r1.code, "raw_say_marker_in_message_body")

  let r2 = plan_inline_message_precheck(false, false, false, true, "bad")
  assert_eq(r2.ok, false)
  assert_eq(r2.status, 403)

  let r3 = plan_inline_message_precheck(true, true, false, true, "not-a-uuid")
  assert_eq(r3.ok, false)
  assert_eq(r3.status, 400)

  let r4 = plan_inline_message_precheck(true, false, false, false, "")
  assert_eq(r4.ok, false)
  assert_eq(r4.status, 403)

  let r5 = plan_inline_message_precheck(
    true,
    true,
    false,
    true,
    "123e4567-e89b-12d3-a456-426614174000",
  )
  assert_eq(r5.ok, true)

  let o1 = plan_inline_command_options(false, true, "123e4567-e89b-12d3-a456-426614174000", false)
  assert_eq(o1.ok, false)
  assert_eq(o1.status, 403)
  let o2 = plan_inline_command_options(true, false, "", true)
  assert_eq(o2.ok, false)
  assert_eq(o2.status, 400)
  let o3 = plan_inline_command_options(true, true, "123e4567-e89b-12d3-a456-426614174000", false)
  assert_eq(o3.ok, true)

  let p1 = parse_optional_inline_request_json("   ", "bad")
  assert_eq(p1.ok, true)
  assert_eq(p1.payload_json, "{\"hasValue\":false}")
  let p2 = parse_optional_inline_request_json("{\"a\":1}", "bad")
  assert_eq(p2.ok, true)
  assert_true(p2.payload_json.contains("\"hasValue\":true"))
  let p3 = parse_optional_inline_request_json("{bad", "invalid msg")
  assert_eq(p3.ok, false)
  assert_eq(p3.status, 400)
}

///|
test "inline comments append command, post commit, thread update, and crystallize shaping" {
  assert_eq(build_inline_append_command_json("not-json"), "{}")
  let cmd_agent = build_inline_append_command_json(
    "{\"commandId\":\"c1\",\"messageId\":\"m1\",\"channelId\":\"ch1\",\"body\":\"hi\",\"principal\":{\"kind\":\"agent\",\"id\":\"a1\"},\"afterMessageId\":\"a0\",\"underMessageId\":\"u0\",\"finalForExecutionId\":\"f1\",\"wait\":true,\"launch\":true,\"agentInstanceId\":\"inst1\",\"agentRun\":{\"agentId\":\"a1\",\"agentName\":\"Bot\",\"ownerUserId\":\"u1\",\"runId\":\"r1\",\"executionKey\":\"ek1\"}}",
  )
  assert_true(cmd_agent.contains("\"awaitsResponse\":true"))
  assert_true(cmd_agent.contains("\"agentRunProof\""))
  assert_true(cmd_agent.contains("\"residual\":{\"afterMessageId\":\"a0\"}"))

  let cmd_pres = build_inline_append_command_json(
    "{\"commandId\":\"c2\",\"messageId\":\"m2\",\"channelId\":\"ch1\",\"body\":\"hi\",\"principal\":{\"kind\":\"agent\",\"id\":\"a1\"},\"agentInstanceId\":\"inst1\",\"agentRun\":{\"agentId\":\"a1\",\"agentName\":\"Bot\",\"ownerUserId\":\"u1\",\"runId\":\"r1\",\"executionKey\":\"ek1\"},\"liveMessagePresentation\":{\"identityId\":\"a1\",\"label\":\"LiveBot\"}}",
  )
  assert_true(cmd_pres.contains("LiveBot"))

  let cmd_user = build_inline_append_command_json(
    "{\"commandId\":\"c3\",\"messageId\":\"m3\",\"channelId\":\"ch1\",\"body\":\"hi\",\"principal\":{\"kind\":\"user\",\"id\":\"u1\"},\"authUserId\":\"u1\",\"authUserEmail\":\"a@b.c\",\"senderName\":\"Alice\",\"avatarUrl\":\"https://x/a.png\"}",
  )
  assert_true(cmd_user.contains("\"identityId\":\"user:u1\""))
  assert_true(cmd_user.contains("avatarUrl"))

  assert_eq(build_inline_post_commit_plan_json("bad"), "{}")
  let post1 = build_inline_post_commit_plan_json(
    "{\"committed\":{\"sequence\":7,\"position\":\"p1\",\"parentMessageId\":\"pm1\",\"committedAt\":\"2026-01-01T00:00:00Z\"},\"channelId\":\"ch1\",\"messageId\":\"m1\",\"body\":\"hi\",\"afterMessageId\":\"a0\",\"publicationEvidence\":{\"pub\":true},\"hasPrincipal\":true,\"agentId\":\"a1\",\"agentName\":\"Bot\",\"authUserId\":\"u1\",\"authUserEmail\":\"a@b.c\",\"senderName\":\"Alice\",\"actorUserId\":\"u1\",\"senderKind\":\"agent\",\"senderId\":\"a1\",\"committedAt\":\"2026-01-01T00:00:01Z\",\"agentInstanceId\":\"inst1\",\"senderRunId\":\"r1\",\"replyOrigin\":{\"ch\":\"c0\"},\"workTarget\":{\"id\":\"w1\"},\"hasFinalForExecutionId\":true}",
  )
  assert_true(post1.contains("\"isFinalReply\":true"))
  assert_true(post1.contains("\"pub\":true"))

  let post2 = build_inline_post_commit_plan_json(
    "{\"committed\":{},\"channelId\":\"ch1\",\"messageId\":\"m1\",\"body\":\"hi\",\"committedSender\":{\"identityId\":\"user:u1\"},\"hasPrincipal\":false,\"authUserId\":\"u1\",\"authUserEmail\":\"a@b.c\",\"senderName\":\"Alice\",\"actorUserId\":\"u1\",\"senderKind\":\"user\",\"senderId\":\"u1\",\"committedAt\":\"t\",\"replyOrigin\":null,\"workTarget\":null}",
  )
  assert_true(post2.contains("\"identityId\":\"user:u1\""))

  let post3 = build_inline_post_commit_plan_json(
    "{\"committed\":{\"sequence\":2},\"channelId\":\"ch1\",\"messageId\":\"m1\",\"body\":\"hi\",\"hasPrincipal\":false,\"agentId\":\"\",\"agentName\":\"\",\"authUserId\":\"u1\",\"authUserEmail\":\"a@b.c\",\"senderName\":\"Alice\",\"actorUserId\":\"u1\",\"senderKind\":\"user\",\"senderId\":\"u1\",\"committedAt\":\"t\"}",
  )
  assert_true(post3.contains("\"kind\":\"user\""))

  assert_eq(shape_inline_thread_update_response("bad", "reply", "").ok, false)
  assert_eq(shape_inline_thread_update_response("{}", "reply", "").ok, false)
  let t1 = shape_inline_thread_update_response(
    "{\"comment\":{\"id\":\"c1\",\"startBlockId\":\"b1\",\"replyId\":\"r1\",\"replies\":[{\"id\":\"r0\",\"body\":\"x\"},{\"id\":\"r1\",\"body\":\"yo\"},123]}}",
    "reply",
    "",
  )
  assert_eq(t1.ok, true)
  assert_eq(t1.status, 201)
  assert_true(t1.payload_json.contains("\"reply\":{"))
  let t2 = shape_inline_thread_update_response(
    "{\"comment\":{\"id\":\"c1\",\"startBlockId\":\"b1\",\"replyId\":\"r1\",\"replies\":[{\"id\":\"r1\",\"body\":\"yo\"}]}}",
    "crystallize",
    "self",
  )
  assert_eq(t2.status, 200)
  assert_true(t2.payload_json.contains("\"noteReply\":{"))
  assert_true(t2.payload_json.contains("\"mode\":\"self\""))
  let t3 = shape_inline_thread_update_response(
    "{\"comment\":{\"id\":\"c1\",\"startBlockId\":\"b1\"}}",
    "crystallize",
    "codex",
  )
  assert_true(t3.payload_json.contains("\"mode\":\"delegated\""))
  assert_true(t3.payload_json.contains("\"resolver\":\"codex\""))

  inspect(scope_crystallize_final_id("f1", "ch1", "ch1"), content="f1")
  inspect(scope_crystallize_final_id("f1", "ch1", "ch2"), content="")

  let c_self = shape_inline_crystallize_response(false, "{\"id\":1}", "", false, true, "m1", 3.0)
  assert_true(c_self.contains("\"noteReply\""))
  let c_self_no_note = shape_inline_crystallize_response(false, "bad", "", false, false, "", 0.0)
  assert_true(c_self_no_note.contains("\"mode\":\"self\""))
  let c_del = shape_inline_crystallize_response(true, "{\"id\":1}", "", true, true, "m2", 4.0)
  assert_true(c_del.contains("\"resolver\":\"auto\""))
  let c_del2 = shape_inline_crystallize_response(true, "{\"id\":1}", "codex", false, true, "m2", 4.0)
  assert_true(c_del2.contains("\"resolver\":\"codex\""))
}

///|
test "auth-space root, login, error classification, and location" {
  let h1 = build_root_health_payload(
    " v1 ",
    "0123456789abcdef0123456789abcdef01234567",
    "https://hub",
    "wss://hub",
  )
  assert_true(h1.contains("\"versionId\":\"v1\""))
  assert_true(h1.contains("\"revision\":\"0123456789abcdef0123456789abcdef01234567\""))
  let h2 = build_root_health_payload("", "not-a-sha", "https://hub", "wss://hub")
  assert_true(h2.contains("\"versionId\":null"))
  assert_true(h2.contains("\"revision\":null"))

  inspect(
    build_cli_login_redirect_url("https://app.x/", "http://127.0.0.1:9/cb", "st 1", "https://hub"),
    content="https://app.x/login?cli_callback=http%3A%2F%2F127.0.0.1%3A9%2Fcb&cli_state=st%201&cli_hub=https%3A%2F%2Fhub",
  )
  inspect(
    build_cli_login_redirect_url("https://app.x", "http://127.0.0.1/cb", "s", "https://h"),
    content="https://app.x/login?cli_callback=http%3A%2F%2F127.0.0.1%2Fcb&cli_state=s&cli_hub=https%3A%2F%2Fh",
  )

  assert_eq(validate_login_email_request("bad").ok, false)
  assert_eq(validate_login_email_request("{\"email\":\"bad@\"}").ok, false)
  assert_eq(validate_login_email_request("{\"email\":\"a b@c.com\"}").ok, false)
  assert_eq(validate_login_email_request("{\"email\":\"a@b@c.com\"}").ok, false)
  let ok_em = validate_login_email_request("{\"email\":\"  user@example.com  \"}")
  assert_eq(ok_em.ok, true)
  assert_true(ok_em.payload_json.contains("user@example.com"))

  assert_true(classify_better_auth_route_error("login_code_send", 500, "", true, false, "cfg_err", "mis").contains("cfg_err"))
  assert_true(classify_better_auth_route_error("login_code_send", 503, "", false, true, "cfg_err", "mis").contains("temporarily_unavailable"))
  assert_true(classify_better_auth_route_error("login_code_send", 400, "", false, false, "cfg_err", "mis").contains("Failed to send login code"))
  assert_true(classify_better_auth_route_error("exchange_session", 500, "mis", false, false, "cfg_err", "mis").contains("409"))
  assert_true(classify_better_auth_route_error("exchange_session", 500, "other", false, false, "cfg_err", "mis").contains("session_create_failed"))
  assert_true(classify_better_auth_route_error("otp_verify", 503, "", false, true, "cfg", "mis").contains("temporarily unavailable"))
  assert_true(classify_better_auth_route_error("otp_verify", 401, "Expired", false, false, "cfg", "mis").contains("Expired"))
  assert_true(classify_better_auth_route_error("otp_verify", 401, "", false, false, "cfg", "mis").contains("Invalid verification code"))
  assert_true(classify_better_auth_route_error("refresh", 503, "", false, true, "cfg", "mis").contains("\"retryable\":true"))
  assert_true(classify_better_auth_route_error("refresh", 401, "Bad ref", false, false, "cfg", "mis").contains("Bad ref"))
  assert_true(classify_better_auth_route_error("refresh", 401, "", false, false, "cfg", "mis").contains("Failed to refresh session"))

  inspect(format_request_location("SF", "US"), content="SF, US")
  inspect(format_request_location("SF", ""), content="SF")
  inspect(format_request_location("", "US"), content="US")
}

///|
test "auth-space launch preview, machine daemon, github token, checkout, and control" {
  assert_eq(validate_launch_preview_request("null").ok, false)
  assert_eq(validate_launch_preview_request("{\"body\":\"hi\",\"extra\":1}").ok, false)
  assert_eq(validate_launch_preview_request("{}").ok, false)
  assert_eq(validate_launch_preview_request("{\"body\":\"   \"}").ok, false)
  assert_eq(validate_launch_preview_request("{\"body\":\"hi\",\"channelId\":123}").ok, false)
  assert_eq(validate_launch_preview_request("{\"body\":\"hi\",\"channelId\":\"\"}").ok, false)
  assert_eq(validate_launch_preview_request("{\"body\":\"hi\",\"askToStart\":\"yes\"}").ok, false)
  let lp = validate_launch_preview_request("{\"body\":\"go\",\"channelId\":\" ch1 \",\"askToStart\":true,\"tags\":{}}")
  assert_eq(lp.ok, true)
  assert_true(lp.payload_json.contains("\"askToStart\":true"))

  assert_eq(validate_machine_daemon_cred_request("bad", "u1", "h1", "hn", "host").ok, false)
  assert_eq(validate_machine_daemon_cred_request("{\"machineId\":\"\"}", "u1", "h1", "hn", "host").ok, false)
  let mc = validate_machine_daemon_cred_request("{\"machineId\":\" m1 \"}", "u1", "h1", "hn", "host")
  assert_eq(mc.ok, true)
  assert_true(mc.payload_json.contains("enroll:u1:m1:h1:hn:host"))

  assert_eq(normalize_enrolled_daemon_json("null").ok, false)
  assert_true(normalize_enrolled_daemon_json("{\"id\":\"d1\"}").payload_json.contains("\"connectedAt\":\"\""))
  assert_true(normalize_enrolled_daemon_json("{\"id\":\"d1\",\"connectedAt\":\"2026\"}").payload_json.contains("\"connectedAt\":\"2026\""))

  let sha = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  let nonce = "12345678901234567890123456789012"
  assert_eq(validate_machine_daemon_migration_fence("bad").ok, false)
  assert_eq(validate_machine_daemon_migration_fence("{\"machineId\":\"m1\"}").ok, false)
  assert_eq(
    validate_machine_daemon_migration_fence(
      "{\"machineId\":\"m1\",\"artifactSha256\":\"" + sha + "\",\"transactionId\":\"t1\",\"transactionNonce\":\"" + nonce + "\",\"fence\":true,\"sourceConnectionEpoch\":0}",
    ).ok,
    false,
  )
  assert_eq(
    validate_machine_daemon_migration_fence(
      "{\"machineId\":\"m1\",\"artifactSha256\":\"" + sha + "\",\"transactionId\":\"t1\",\"transactionNonce\":\"" + nonce + "\",\"fence\":true}",
    ).ok,
    false,
  )
  let mf1 = validate_machine_daemon_migration_fence(
    "{\"machineId\":\"m1\",\"artifactSha256\":\"" + sha + "\",\"transactionId\":\"t1\",\"transactionNonce\":\"" + nonce + "\",\"fence\":true,\"sourceConnectionEpoch\":3}",
  )
  assert_eq(mf1.ok, true)
  assert_true(mf1.payload_json.contains("migration_fence"))
  let mf2 = validate_machine_daemon_migration_fence(
    "{\"machineId\":\"m1\",\"artifactSha256\":\"" + sha + "\",\"transactionId\":\"t1\",\"transactionNonce\":\"" + nonce + "\",\"fence\":false}",
  )
  assert_eq(mf2.ok, true)
  assert_true(mf2.payload_json.contains("migration_preflight"))

  let rb = parse_machine_daemon_repo_body("{\"channelId\":\" c1 \",\"repository\":\" o/r \",\"runId\":\" r1 \",\"executionKey\":\" ek1 \",\"deferCheckoutRecord\":true}")
  assert_true(rb.contains("\"deferCheckoutRecord\":true"))

  assert_eq(plan_github_repo_token_request("", true, "", "", false).status, 400)
  assert_eq(plan_github_repo_token_request("c1", false, "", "", false).status, 400)
  assert_eq(plan_github_repo_token_request("c1", true, "r1", "", false).status, 400)
  assert_eq(plan_github_repo_token_request("c1", true, "r1", "ek1", false).ok, true)
  assert_eq(plan_github_repo_token_request("c1", true, "", "", false).status, 403)
  assert_eq(plan_github_repo_token_request("c1", true, "", "", true).ok, true)

  assert_eq(classify_github_mint_error("bad!").status, 503)
  assert_eq(classify_github_mint_error("github_api_429").status, 503)
  assert_eq(classify_github_mint_error("github_api_502").status, 503)
  assert_eq(classify_github_mint_error("github_api_50x").ok, true)
  assert_eq(classify_github_mint_error("github_repo_not_in_installation").ok, true)
  assert_eq(classify_github_mint_error("github_BAD").status, 503)

  assert_eq(validate_run_checkout_request("", "r1", "e1", "o/r").ok, false)
  assert_eq(validate_run_checkout_request("c1", "r1", "e1", "o/r").ok, true)
  assert_eq(check_run_checkout_binding("bad", "c1", "e1", "m1").ok, false)
  assert_eq(check_run_checkout_binding("{\"channelId\":\"c1\",\"status\":\"stopped\",\"metadata\":{\"executionKey\":\"e1\",\"machineId\":\"m1\"}}", "c1", "e1", "m1").ok, false)
  assert_eq(check_run_checkout_binding("{\"channelId\":\"c1\",\"status\":\"running\",\"metadata\":{\"executionKey\":\"e1\",\"machineId\":\"m1\"}}", "c1", "e1", "m1").ok, true)

  assert_true(plan_daemon_control_poll("5000", "signal_v1", "1").contains("recover_reply"))
  assert_true(plan_daemon_control_poll("999999", "", "").contains("25000"))
  assert_true(plan_daemon_control_poll("-5", "", "").contains("25000"))
  assert_true(plan_daemon_control_poll("abc", "", "").contains("25000"))

  assert_eq(validate_daemon_lease_renew("{}").ok, false)
  assert_eq(validate_daemon_lease_renew("{\"requestId\":\"r1\",\"launchId\":\"l1\"}").ok, false)
  assert_eq(validate_daemon_lease_renew("{\"requestId\":\"r1\",\"channelId\":\"c1\"}").ok, false)
  assert_eq(validate_daemon_lease_renew("{\"requestId\":\"r1\",\"launchId\":\"l1\",\"channelId\":\"c1\"}").ok, true)

  assert_true(plan_daemon_control_result_post("{\"channelId\":\"c1\",\"runId\":\"r1\"}", "{}", true).contains("\"dispatchKind\":\"spawn\""))
  assert_true(plan_daemon_control_result_post("{\"runId\":\"r1\",\"type\":\"machine_spawn_result\"}", "{\"runLifecycleChannelId\":\"c2\",\"runTerminalReportRecorded\":true}", false).contains("runTerminal"))
  assert_true(plan_daemon_control_result_post("{\"runId\":\"r1\",\"type\":\"machine_stop_result\"}", "{\"runLifecycleChannelId\":\"c2\",\"runLifecycleStopPurpose\":\"reborn-predecessor\"}", false).contains("\"reborn\""))
  assert_true(plan_daemon_control_result_post("{\"runId\":\"r1\",\"type\":\"machine_stop_result\"}", "{\"runLifecycleChannelId\":\"c2\"}", false).contains("registrationStop"))
  assert_true(plan_daemon_control_result_post("{\"runId\":\"r1\",\"type\":\"machine_run_exited\"}", "{\"runLifecycleChannelId\":\"c2\"}", false).contains("\"dispatchKind\":\"terminal\""))
}
