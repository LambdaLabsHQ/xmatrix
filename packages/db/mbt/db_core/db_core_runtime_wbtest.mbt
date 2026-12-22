///|
test "runtime_state: invocation progress, cursor, continuation, rest state, public failure" {
  let obs_iso = "2026-09-12T15:00:00Z"
  let obs_ms = 1789225200000.0

  // Invocation progress: bad envelope / non-object / empty -> ""
  assert_eq(
    project_invocation_progress_json("", obs_iso, obs_ms, false, false, None, None),
    "",
  )
  assert_eq(
    project_invocation_progress_json(
      "{\"v\":1}",
      obs_iso,
      obs_ms,
      false,
      false,
      None,
      None,
    ),
    "",
  )
  assert_eq(
    project_invocation_progress_json(
      "{\"v\":{\"statusPhase\":\"unknown_phase\"}}",
      obs_iso,
      obs_ms,
      false,
      false,
      None,
      None,
    ),
    "",
  )

  // Rich projection: app alias, startup steps dedup + bounds + >16 cap, wrapper version, retry, diag id
  let rich = project_invocation_progress_json(
    "{\"v\":{\"statusPhase\":\"codex_app_ready\",\"wrapperVersion\":\"0.16.224-rc.1+build.2\",\"wrapperReadyAtMillis\":1789225200000,\"startupSteps\":[{\"phase\":\"relay_registered\",\"atMillis\":1789225197000},{\"phase\":\"codex_app_ready\",\"atMillis\":1789225199000},{\"phase\":\"runtime_ready\",\"atMillis\":1789225200000},{\"phase\":\"acp_app_starting\",\"atMillis\":1789225196000},{\"phase\":\"turn_completed\",\"atMillis\":1789225200000},{\"phase\":\"cwd_ready\",\"atMillis\":1789226200000},123,{\"phase\":1}],\"connectionRetry\":{\"attempt\":3,\"kind\":\"channel_join\",\"nextAttemptAtMillis\":1789225230000},\"runStatusDetail\":\"failed with diag_11111111-1111-4111-8111-111111111111 ok\"}}",
    obs_iso,
    obs_ms,
    false,
    false,
    None,
    None,
  )
  assert_true(rich.contains("\"phase\":\"runtime_ready\""))
  assert_true(rich.contains("\"wrapperVersion\":\"0.16.224-rc.1+build.2\""))
  assert_true(rich.contains("\"kind\":\"channel_join\""))
  assert_true(
    rich.contains("\"diagnosticId\":\"diag_11111111-1111-4111-8111-111111111111\""),
  )

  // All phase error code branches + operationFailure overrides
  let phases : FixedArray[(String, String)] = [
    ("wrapper_startup_failed", "runtime.startup_failed"),
    ("channel_join_retrying", "relay.channel_join_retrying"),
    ("relay_register_retrying", "relay.registration_retrying"),
    ("relay_auth_refresh_retrying", "relay.credential_refresh_retrying"),
    ("turn_unknown", "runtime.turn_outcome_unknown"),
    ("turn_failed", "runtime.turn_failed"),
    ("run_delivery_failed", "reply.delivery_failed"),
  ]
  for i = 0; i < phases.length(); i = i + 1 {
    let (ph, expected_err) = phases[i]
    let out = project_invocation_progress_json(
      "{\"v\":{\"statusPhase\":\"" + ph + "\"}}",
      obs_iso,
      obs_ms,
      false,
      false,
      None,
      None,
    )
    assert_true(out.contains(expected_err))
  }
  let with_op_fail = project_invocation_progress_json(
    "{\"v\":{\"connectionRetry\":1,\"runStatusDetail\":\"xdiag_11111111-1111-4111-8111-111111111111\"}}",
    obs_iso,
    obs_ms,
    true,
    true,
    Some("op_err"),
    Some("diag_22222222-2222-4222-8222-222222222222"),
  )
  assert_true(with_op_fail.contains("op_err"))
  assert_true(
    with_op_fail.contains("diag_22222222-2222-4222-8222-222222222222"),
  )

  // Wrapper version & diagnosticId edge cases
  assert_false(is_valid_wrapper_version(""))
  assert_false(is_valid_wrapper_version("1.2"))
  assert_false(is_valid_wrapper_version("1..3"))
  assert_false(is_valid_wrapper_version("1.2.3-"))
  assert_false(is_valid_wrapper_version("1.2.3-!"))
  assert_false(is_valid_wrapper_version("1.2.3+"))
  assert_false(is_valid_wrapper_version("1.2.3+!"))
  assert_eq(extract_diagnostic_id("short"), None)
  assert_eq(
    extract_diagnostic_id("diag_11111111-1111-4111-8111-111111111111x"),
    None,
  )
  assert_eq(
    extract_diagnostic_id("diag_11111111X1111-4111-8111-111111111111"),
    None,
  )
  assert_eq(
    extract_diagnostic_id("diag_11111111-1111-4111-8111-11111111111Z"),
    None,
  )

  // Invocation cursor encode & decode
  assert_eq(
    encode_invocation_page_cursor_fields(
      "scope",
      false,
      "",
      "",
      false,
      "",
      "",
      0,
      false,
      "",
      "",
      false,
      "",
      "",
      false,
      "",
      "",
    ),
    None,
  )
  let enc_all = encode_invocation_page_cursor_fields(
    "scope",
    true,
    "2026-09-13T00:00:00Z",
    "l1",
    true,
    "2026-09-13T00:00:00Z",
    "r1",
    2,
    true,
    "2026-09-13T00:00:00Z",
    "c1",
    true,
    "2026-09-13T00:00:00Z",
    "e1",
    true,
    "2026-09-13T00:00:00Z",
    "t1",
  )
  let raw_all = match enc_all {
    Some(s) => s
    None => panic()
  }
  let dec_all = decode_invocation_page_cursor_struct(raw_all, "scope")
  assert_true(dec_all.valid)
  assert_true(dec_all.has_launch)
  assert_true(dec_all.has_rejection)
  assert_eq(dec_all.rejection_ord, 2)
  assert_true(dec_all.has_continuation)
  assert_true(dec_all.has_execution)
  assert_true(dec_all.has_target)

  // Legacy cursor without optional lanes
  let dec_legacy = decode_invocation_page_cursor_struct(
    "{\"version\":1,\"scope\":\"scope\",\"launch\":[\"2026-09-13\",\"l1\"],\"rejection\":null}",
    "scope",
  )
  assert_true(dec_legacy.valid)
  assert_false(dec_legacy.has_continuation)

  // Invalid cursors
  let too_long = StringBuilder(capacity=2005)
  for _i = 0; _i < 2005; _i = _i + 1 {
    too_long.write_char('x')
  }
  assert_false(
    decode_invocation_page_cursor_struct(too_long.to_string(), "scope").valid,
  )
  let bad_cursors : FixedArray[String] = [
    "{bad",
    "[]",
    "{\"version\":2,\"scope\":\"scope\",\"launch\":null,\"rejection\":null}",
    "{\"version\":1,\"scope\":\"other\",\"launch\":null,\"rejection\":null}",
    "{\"version\":1,\"scope\":\"scope\",\"rejection\":null}",
    "{\"version\":1,\"scope\":\"scope\",\"launch\":1,\"rejection\":null}",
    "{\"version\":1,\"scope\":\"scope\",\"launch\":[\"a\"],\"rejection\":null}",
    "{\"version\":1,\"scope\":\"scope\",\"launch\":[\"a\",\"\"],\"rejection\":null}",
    "{\"version\":1,\"scope\":\"scope\",\"launch\":null}",
    "{\"version\":1,\"scope\":\"scope\",\"launch\":null,\"rejection\":1}",
    "{\"version\":1,\"scope\":\"scope\",\"launch\":null,\"rejection\":[\"a\",\"b\"]}",
    "{\"version\":1,\"scope\":\"scope\",\"launch\":null,\"rejection\":[\"a\",\"b\",51]}",
    "{\"version\":1,\"scope\":\"scope\",\"launch\":null,\"rejection\":null,\"continuation\":1}",
    "{\"version\":1,\"scope\":\"scope\",\"launch\":null,\"rejection\":null,\"execution\":1}",
    "{\"version\":1,\"scope\":\"scope\",\"launch\":null,\"rejection\":null,\"target\":1}",
    "{\"version\":1,\"scope\":\"scope\",\"launch\":null,\"rejection\":null}",
  ]
  for i = 0; i < bad_cursors.length(); i = i + 1 {
    assert_false(
      decode_invocation_page_cursor_struct(bad_cursors[i], "scope").valid,
    )
  }

  // Continuation machine constraint & source validation
  assert_eq(
    resolve_continuation_machine_constraint(Some("m1"), true, true, false, false),
    Some("m1"),
  )
  assert_eq(
    resolve_continuation_machine_constraint(Some("m1"), false, false, false, true),
    Some("m1"),
  )
  assert_eq(
    resolve_continuation_machine_constraint(Some("m1"), true, true, true, false),
    None,
  )
  assert_eq(
    resolve_continuation_machine_constraint(None, true, true, false, true),
    None,
  )

  assert_eq(strip_continuation_mention_prefix(""), None)
  assert_eq(strip_continuation_mention_prefix("Alpha"), None)
  assert_eq(strip_continuation_mention_prefix("@Alpha"), Some("Alpha"))
  assert_eq(strip_continuation_mention_prefix("＠Alpha"), Some("Alpha"))

  assert_true(
    validate_continuation_source_fields(
      true,
      1.0,
      Some("reborn"),
      Some("m1"),
      Some("＠Alpha:1:reborn"),
      Some("inst-a"),
      Some("run-a"),
      Some("inst-a"),
      Some("Alpha"),
      true,
      1.0,
      true,
      1.0,
      None,
      false,
      0.0,
    ),
  )
  assert_true(
    validate_continuation_source_fields(
      true,
      1.0,
      Some("handoff"),
      Some("m1"),
      Some("@inst-a:1:handoff:@Beta"),
      Some("inst-a"),
      Some("run-a"),
      Some("inst-b"),
      Some("Alpha"),
      true,
      1.0,
      true,
      1.0,
      Some("inst-a"),
      true,
      1.0,
    ),
  )
  // Negative continuation branches
  assert_false(
    validate_continuation_source_fields(
      false, 0.0, Some("reborn"), Some("m1"), Some("@a:1"), Some("i"), Some("r"), Some("i"), Some("a"), true, 1.0, true, 1.0, None, false, 0.0,
    ),
  )
  assert_false(
    validate_continuation_source_fields(
      true, 1.0, Some("other"), Some("m1"), Some("@a:1"), Some("i"), Some("r"), Some("i"), Some("a"), true, 1.0, true, 1.0, None, false, 0.0,
    ),
  )
  assert_false(
    validate_continuation_source_fields(
      true, 1.0, Some("reborn"), None, Some("@a:1"), Some("i"), Some("r"), Some("i"), Some("a"), true, 1.0, true, 1.0, None, false, 0.0,
    ),
  )
  assert_false(
    validate_continuation_source_fields(
      true, 1.0, Some("reborn"), Some("m1"), None, Some("i"), Some("r"), Some("i"), Some("a"), true, 1.0, true, 1.0, None, false, 0.0,
    ),
  )
  assert_false(
    validate_continuation_source_fields(
      true, 1.0, Some("reborn"), Some("m1"), Some("@a:1"), None, Some("r"), Some("i"), Some("a"), true, 1.0, true, 1.0, None, false, 0.0,
    ),
  )
  assert_false(
    validate_continuation_source_fields(
      true, 1.0, Some("reborn"), Some("m1"), Some("@a:1"), Some("i"), None, Some("i"), Some("a"), true, 1.0, true, 1.0, None, false, 0.0,
    ),
  )
  assert_false(
    validate_continuation_source_fields(
      true, 1.0, Some("reborn"), Some("m1"), Some("@a:1"), Some("i"), Some("r"), None, Some("a"), true, 1.0, true, 1.0, None, false, 0.0,
    ),
  )
  assert_false(
    validate_continuation_source_fields(
      true, 1.0, Some("reborn"), Some("m1"), Some("@a:1"), Some("i"), Some("r"), Some("i"), Some("!bad"), true, 1.0, true, 1.0, None, false, 0.0,
    ),
  )
  assert_false(
    validate_continuation_source_fields(
      true, 1.0, Some("reborn"), Some("m1"), Some("@a:1"), Some("i"), Some("r"), Some("i"), Some("a!"), true, 1.0, true, 1.0, None, false, 0.0,
    ),
  )
  assert_false(
    validate_continuation_source_fields(
      true, 1.0, Some("reborn"), Some("m1"), Some("@a:1"), Some("i"), Some("r"), Some("i"), Some("a"), true, 0.0, true, 1.0, None, false, 0.0,
    ),
  )
  assert_false(
    validate_continuation_source_fields(
      true, 1.0, Some("reborn"), Some("m1"), Some("@a:1"), Some("i"), Some("r"), Some("i"), Some("a"), true, 1.0, true, 0.0, None, false, 0.0,
    ),
  )
  assert_false(
    validate_continuation_source_fields(
      true, 1.0, Some("reborn"), Some("m1"), Some("noat:1"), Some("i"), Some("r"), Some("i"), Some("a"), true, 1.0, true, 1.0, None, false, 0.0,
    ),
  )
  assert_false(
    validate_continuation_source_fields(
      true, 1.0, Some("reborn"), Some("m1"), Some("@a:1"), Some("i"), Some("r"), Some("other"), Some("a"), true, 1.0, true, 1.0, None, false, 0.0,
    ),
  )
  assert_false(
    validate_continuation_source_fields(
      true, 1.0, Some("handoff"), Some("m1"), Some("@a:1:handoff:@b"), Some("i"), Some("r"), Some("i"), Some("a"), true, 1.0, true, 1.0, Some("a"), true, 1.0,
    ),
  )
  assert_false(
    validate_continuation_source_fields(
      true, 1.0, Some("handoff"), Some("m1"), Some("@a:1:handoff:@b"), Some("i"), Some("r"), Some("j"), Some("a"), true, 1.0, true, 1.0, None, true, 1.0,
    ),
  )

  // Instance rest state
  assert_true(is_resumable_channel_run(Some("k"), false, false, None, false))
  assert_false(is_resumable_channel_run(Some(" "), false, false, None, false))
  assert_false(is_resumable_channel_run(Some("k"), true, false, None, false))
  assert_false(
    is_resumable_channel_run(
      Some("k"),
      false,
      false,
      Some("management_about"),
      false,
    ),
  )
  assert_false(is_resumable_channel_run(Some("k"), false, false, None, true))

  assert_eq(
    compute_run_end_rest_state(false, false, "running", "exited", None, None, false, false),
    None,
  )
  assert_eq(
    compute_run_end_rest_state(true, false, "stopping", "exited", Some("sleeping"), None, false, false),
    Some("stopped"),
  )
  assert_eq(
    compute_run_end_rest_state(true, false, "running", "exited", None, None, false, true),
    Some("wake_failed"),
  )
  assert_eq(
    compute_run_end_rest_state(true, false, "starting", "exited", None, None, false, false),
    None,
  )
  assert_eq(
    compute_run_end_rest_state(true, false, "running", "exited", None, Some("ch:1#1"), true, false),
    None,
  )
  assert_eq(
    compute_run_end_rest_state(true, false, "running", "exited", Some("sleeping"), None, false, false),
    Some("sleeping"),
  )
  assert_eq(
    compute_run_end_rest_state(true, false, "running", "exited", None, None, false, false),
    Some("interrupted"),
  )

  // Public runtime failures
  assert_eq(public_runtime_error_code("runtime_sql_contract_error"), Some("runtime_sql_contract_error"))
  assert_eq(public_runtime_error_code("BAD"), None)
  assert_eq(public_runtime_error_code("a!b"), None)
  assert_true(is_spawn_failure_code("daemon_spawn_failed"))
  assert_true(is_spawn_failure_code("machine_spawn_failed"))
  assert_false(is_spawn_failure_code("other"))
  assert_eq(
    resolve_public_launch_failure_code(Some("daemon_spawn_failed"), Some("repo_err")),
    Some("repo_err"),
  )
  assert_eq(
    resolve_public_launch_failure_code(Some("daemon_spawn_failed"), Some("startup_failed")),
    Some("daemon_spawn_failed"),
  )
  assert_eq(resolve_public_launch_failure_code(None, None), None)
  assert_eq(
    resolve_public_launch_failure_message(Some("daemon_spawn_failed"), Some("custom summary")),
    "custom summary",
  )
  let msg_codes : FixedArray[String] = [
    "machine_command_missing",
    "daemon_spawn_failed",
    "machine_spawn_failed",
    "directory_publish_unavailable",
    "postgres_runtime_unavailable",
    "transaction_conflict",
    "runtime_transaction_retry_exhausted",
    "runtime_sql_contract_error",
    "machine_offline",
    "machine_reconnect_expired",
    "unknown_code",
  ]
  for i = 0; i < msg_codes.length(); i = i + 1 {
    assert_true(
      resolve_public_launch_failure_message(Some(msg_codes[i]), None).length() > 0,
    )
  }
}

///|
test "command_and_registration: fields, repo catalog, registration rows, directory fence, model catalog" {
  assert_eq(validate_command_text("  hi  ", 10), Some("hi"))
  assert_eq(validate_command_text("   ", 10), None)
  assert_eq(validate_command_text("abcd", 3), None)
  assert_true(validate_command_integer(5.0, 0.0, 10.0))
  assert_false(validate_command_integer(-1.0, 0.0, 10.0))
  assert_true(validate_command_positive(1.0, 10.0))
  assert_false(validate_command_positive(0.0, 10.0))
  assert_true(validate_command_nonnegative(0.0))
  assert_false(validate_command_nonnegative(-1.0))

  let good_hex = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  assert_eq(validate_command_hex_digest(good_hex), Some(good_hex))
  assert_eq(validate_command_hex_digest("   "), None)
  assert_eq(validate_command_hex_digest("abc"), None)
  assert_eq(
    validate_command_hex_digest(
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdeG",
    ),
    None,
  )
  assert_true(is_valid_command_principal_kind("user"))
  assert_true(is_valid_command_principal_kind("agent"))
  assert_false(is_valid_command_principal_kind("system"))

  assert_eq(strip_repo_prefix("repo:org/r"), "org/r")
  assert_eq(strip_repo_prefix("org/r"), "org/r")
  let many : Array[String] = []
  for i = 0; i < 120; i = i + 1 {
    many.push("o/r" + i.to_string())
  }
  let cat_no_desc = trim_repository_catalog(
    FixedArray::from_array(many),
    false,
    [],
    [],
  )
  assert_eq(cat_no_desc.repositories.length(), 100)
  assert_false(cat_no_desc.has_descriptions)
  let cat_desc = trim_repository_catalog(
    ["o/a", "o/b"],
    true,
    ["o/a", "o/b", "o/extra"],
    ["desc-a", ""],
  )
  assert_eq(cat_desc.desc_keys.length(), 1)
  assert_eq(cat_desc.desc_values[0], "desc-a")

  assert_eq(normalize_registration_space_state(Some("enabled")), Some("enabled"))
  assert_eq(normalize_registration_space_state(Some("paused")), Some("disabled"))
  assert_eq(normalize_registration_space_state(Some("disabled")), Some("disabled"))
  assert_eq(normalize_registration_space_state(Some("other")), None)
  assert_eq(normalize_registration_space_state(None), None)
  assert_eq(effective_execution_revision(2.0, true, 5.0), 5.0)
  assert_eq(effective_execution_revision(2.0, false, 0.0), 2.0)
  let kv = registration_key_values_array("s", "u", "m", "h")
  assert_eq(kv.length(), 4)
  assert_eq(kv[3], "h")

  assert_eq(
    check_directory_placement_match("s1", 1.0, "s1", 1.0, "stale"),
    None,
  )
  assert_eq(
    check_directory_placement_match("s1", 1.0, "s2", 1.0, "stale"),
    Some("stale"),
  )
  assert_eq(check_directory_cache_mode("disabled", "dir"), None)
  assert_eq(
    check_directory_cache_mode("enabled", "space"),
    Some("space directory requires a cache-disabled database"),
  )

  assert_true(is_before_opencode_sign_in("opencode", true, 100.0, true, 200.0))
  assert_false(is_before_opencode_sign_in("codex", true, 100.0, true, 200.0))
  assert_false(is_before_opencode_sign_in("opencode", true, 300.0, true, 200.0))

  assert_true(
    is_inventory_model_catalog_eligible(
      "opencode", true, true, true, true, false, "", "", "", 0, 0, "",
    ),
  )
  assert_true(
    is_inventory_model_catalog_eligible(
      "opencode", true, true, true, true, true, "/usr/bin/opencode", "/usr/bin/opencode", "acp", 0, 1, "acp",
    ),
  )
  assert_false(
    is_inventory_model_catalog_eligible(
      "codex", true, true, true, true, false, "", "", "", 0, 0, "",
    ),
  )
  assert_false(
    is_inventory_model_catalog_eligible(
      "opencode", true, true, true, true, true, "custom", "/usr/bin/opencode", "", 0, 0, "",
    ),
  )
  assert_false(
    is_inventory_model_catalog_eligible(
      "opencode", true, true, true, true, true, "opencode", "", "other", 0, 0, "",
    ),
  )
  assert_false(
    is_inventory_model_catalog_eligible(
      "opencode", true, true, true, true, true, "opencode", "", "", 1, 0, "",
    ),
  )
  assert_false(
    is_inventory_model_catalog_eligible(
      "opencode", true, true, true, true, true, "opencode", "", "", 0, 1, "bad",
    ),
  )
}

///|
test "reusable_channel_instance: row parsing and candidate ranking" {
  assert_eq(parse_reusable_instance_row_json(""), "")
  assert_eq(parse_reusable_instance_row_json("{\"v\":1}"), "")
  assert_eq(parse_reusable_instance_row_json("{\"v\":{}}"), "")
  assert_eq(
    parse_reusable_instance_row_json("{\"v\":{\"instance_id\":\"i1\"}}"),
    "",
  )
  assert_eq(
    parse_reusable_instance_row_json(
      "{\"v\":{\"instance_id\":\"i1\",\"run_id\":\"r1\"}}",
    ),
    "",
  )

  let parsed = parse_reusable_instance_row_json(
    "{\"v\":{\"instance_id\":\"i1\",\"run_id\":\"r1\",\"owner_user_id\":\"u1\",\"channel_instance_id\":\"3\",\"updated_at_ms\":\"5000\",\"last_completed_ms\":\"4500\",\"instance_status\":\"idle\",\"rest_state\":null,\"workspace_machine_id\":\"m1\",\"workspace_canonical_cwd\":\"/w\",\"presentation_json\":{},\"metadata_json\":{\"checkedOutRepos\":[\"org/a\",1,\"  \"],\"routingDecision\":{\"parameters\":{\"selections\":{\"effort\":\"high\"}}}},\"requested_json\":{\"workspaceReference\":\"repo:org/b\",\"workspaces\":[\"local\",\"repo:org/c\"],\"models\":[\"m-default\"]},\"binding_space_id\":\"s1\",\"grant_state\":\"active\",\"policy_state\":\"enabled\",\"owner_is_member\":true,\"caller_may_launch\":true,\"execution_fence_valid\":true,\"has_active_exec\":false,\"is_live_eligible\":true,\"is_resting_eligible\":false}}",
  )
  assert_true(parsed.contains("\"agentName\":\"i1\""))
  assert_true(parsed.contains("\"machineId\":\"m1\""))
  assert_true(parsed.contains("\"repo\":\"org/a\""))
  assert_true(parsed.contains("\"model\":\"m-default\""))
  assert_true(parsed.contains("\"effort\":\"high\""))

  // Coercions for non-standard types (null/bool/empty/bad numeric strings)
  let parsed_edge = parse_reusable_instance_row_json(
    "{\"v\":{\"instance_id\":\"i2\",\"run_id\":\"r2\",\"owner_user_id\":\"u2\",\"channel_instance_id\":null,\"updated_at_ms\":\"bad\",\"last_completed_ms\":true,\"instance_status\":42,\"requested_json\":{\"workspaceReference\":\"repo:org/ref\",\"workspaces\":[\"repo:org/ws\"]}}}",
  )
  assert_true(parsed_edge.contains("\"channelInstanceId\":1"))
  assert_true(parsed_edge.contains("\"updatedAtMs\":0"))
  assert_true(parsed_edge.contains("\"lastCompletedMs\":1"))
  assert_true(parsed_edge.contains("\"repo\":\"repo:org/ref\""))
  assert_eq(json_to_number_or_nan(Some(Json::string(""))), 0.0)
  assert_eq(json_to_number_or_nan(Some(Json::boolean(false))), 0.0)
  assert_eq(json_to_string_fallback(Some(Json::boolean(true)), "x"), "true")
  assert_eq(json_to_string_fallback(Some(Json::boolean(false)), "x"), "false")
  assert_eq(json_to_string_fallback(Some(Json::array([])), "x"), "x")
  let sent_u = @json.parse("{\"\\u0000$xm\":\"u\"}") catch { _ => Json::null() }
  assert_eq(json_to_string_fallback(Some(sent_u), "fb"), "fb")
  let parsed_undef_last = parse_reusable_instance_row_json(
    "{\"v\":{\"instance_id\":\"i3\",\"run_id\":\"r3\",\"owner_user_id\":\"u3\",\"last_completed_ms\":{\"\\u0000$xm\":\"u\"}}}",
  )
  assert_true(parsed_undef_last.contains("\"lastCompletedMs\":null"))

  let base : ReusableCandidateInput = {
    index: 0,
    excluded: false,
    binding_space_id: Some("space-1"),
    owner_is_member: true,
    caller_may_launch: true,
    grant_state: Some("active"),
    policy_state: Some("enabled"),
    execution_fence_valid: true,
    owner_user_id: "u-1",
    machine_id: Some("m-1"),
    canonical_harness: Some("antigravity"),
    machine_tag_matches: true,
    normalized_repo: Some("org/a"),
    normalized_checked_out_repos: ["org/b"],
    workspace_canonical_cwd: Some("/work"),
    model: Some("Gemini-Pro"),
    effort: Some("High"),
    instance_status: "idle",
    has_active_exec: false,
    is_live_eligible: true,
    is_resting_eligible: false,
    resting_machine_online: true,
    has_last_completed_ms: true,
    last_completed_ms: 900.0,
    updated_at_ms: 1000.0,
    channel_instance_id: 1,
  }
  let busy : ReusableCandidateInput = {
    ..base,
    index: 1,
    instance_status: "busy",
    has_active_exec: true,
    updated_at_ms: 3000.0,
    channel_instance_id: 3,
  }
  let resting : ReusableCandidateInput = {
    ..base,
    index: 2,
    instance_status: "offline",
    is_live_eligible: false,
    is_resting_eligible: true,
    has_last_completed_ms: false,
    last_completed_ms: -1.0,
    updated_at_ms: 2000.0,
    channel_instance_id: 2,
  }
  let idle2 : ReusableCandidateInput = {
    ..base,
    index: 3,
    last_completed_ms: 1200.0,
    updated_at_ms: 1000.0,
    channel_instance_id: 4,
  }
  let idle3 : ReusableCandidateInput = {
    ..base,
    index: 4,
    last_completed_ms: 1200.0,
    updated_at_ms: 2000.0,
    channel_instance_id: 5,
  }
  let idle4 : ReusableCandidateInput = {
    ..base,
    index: 5,
    last_completed_ms: 1200.0,
    updated_at_ms: 2000.0,
    channel_instance_id: 6,
  }

  let sel_best = select_reusable_channel_instance_candidate(
    [busy, resting, base, idle2, idle3, idle4],
    false,
    Some("space-1"),
    Some("u-1"),
    Some("m-1"),
    Some("antigravity"),
    true,
    Some("org/b"),
    Some(" /work "),
    Some("gemini-pro"),
    Some("high"),
  )
  assert_true(sel_best.found)
  assert_eq(sel_best.selected_index, 5)
  assert_eq(sel_best.mode, "live")

  let sel_rest = select_reusable_channel_instance_candidate(
    [busy, resting],
    false,
    None,
    None,
    None,
    None,
    false,
    None,
    None,
    None,
    None,
  )
  assert_true(sel_rest.found)
  assert_eq(sel_rest.mode, "resting")

  let sel_busy_any = select_reusable_channel_instance_candidate(
    [busy],
    true,
    None,
    None,
    None,
    None,
    false,
    None,
    None,
    None,
    None,
  )
  assert_true(sel_busy_any.found)
  assert_eq(sel_busy_any.selected_index, 1)

  // Fail-closed filter rejections
  let rejected : FixedArray[ReusableCandidateInput] = [
    { ..base, excluded: true },
    { ..base, binding_space_id: None },
    { ..base, binding_space_id: Some("other") },
    { ..base, owner_is_member: false },
    { ..base, grant_state: Some("revoked") },
    { ..base, policy_state: Some("disabled") },
    { ..base, owner_user_id: "u-2" },
    { ..base, machine_id: Some("m-2") },
    { ..base, canonical_harness: Some("codex") },
    { ..base, machine_tag_matches: false },
    { ..base, normalized_repo: None, normalized_checked_out_repos: [] },
    { ..base, workspace_canonical_cwd: Some("/other") },
    { ..base, model: Some("other") },
    { ..base, effort: Some("low") },
    { ..base, is_live_eligible: false, is_resting_eligible: false },
  ]
  let sel_none = select_reusable_channel_instance_candidate(
    rejected,
    false,
    Some("space-1"),
    Some("u-1"),
    Some("m-1"),
    Some("antigravity"),
    true,
    Some("org/a"),
    Some("/work"),
    Some("gemini-pro"),
    Some("high"),
  )
  assert_false(sel_none.found)
}
