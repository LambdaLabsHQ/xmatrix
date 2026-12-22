///|
fn wrap_v(inner : String) -> String {
  "{\"v\":" + inner + "}"
}

///|
test "common helpers and rfc3339 + uri encoding" {
  // Exercise admin routes with ASCII, multi-byte UTF-8, surrogate pair, and lone surrogate
  assert_eq(admin_user_detail_hub_route("u/1 a"), "/api/admin/users/u%2F1%20a")
  assert_eq(admin_user_detail_web_route("café"), "/api/xmatrix/admin/users/caf%C3%A9")
  assert_eq(admin_user_deletion_hub_route("中"), "/api/admin/users/%E4%B8%AD/deletion")
  assert_eq(admin_user_deletion_web_route("😀"), "/api/xmatrix/admin/users/%F0%9F%98%80/deletion")
  assert_eq(admin_user_delete_hub_route("a-_.!~*'()"), "/api/admin/users/a-_.!~*'()/delete")
  assert_eq(admin_user_delete_web_route("a+b"), "/api/xmatrix/admin/users/a%2Bb/delete")

  // Admin limits
  assert_eq(admin_handle_backfill_limit(false, 0.0), 100)
  assert_eq(admin_handle_backfill_limit(true, 0.5), 100)
  assert_eq(admin_handle_backfill_limit(true, 42.9), 42)
  assert_eq(admin_handle_backfill_limit(true, 9999.0), 500)
  assert_eq(admin_overview_row_limit(false, 0.0), 50)
  assert_eq(admin_overview_row_limit(true, -5.0), 1)
  assert_eq(admin_overview_row_limit(true, 250.0), 200)
  assert_eq(admin_overview_row_limit(true, 75.8), 75)
  assert_eq(admin_overview_user_limit(true, 20000.0), 10000)
  assert_eq(admin_overview_activity_days(true, 30.0), 30)
  assert_eq(admin_audit_limit(true, 250.0), 250)
}

///|
test "agent presets registry and lookup" {
  let sample = "[{\"id\":\"claude\",\"runtime\":\"claude\",\"agentType\":\"claude_code\",\"avatarUrl\":\"/faces/claude.svg\",\"backend\":\"claude-print\",\"defaultArgs\":[\"--print\"],\"acpArgs\":[\"acp\"],\"launcherNames\":[\"claude\",\"claude.exe\"],\"classicConfigDirs\":[\".claude\"],\"installHint\":\"npm i -g claude\",\"access\":{\"full\":{\"args\":[\"--dangerously-skip-permissions\"],\"env\":{},\"session\":{\"approval\":\"never\"}}}},{\"id\":\"deepseek\",\"runtime\":\"deepseek\",\"avatarUrl\":\"/faces/ds.svg\",\"backend\":\"acp\",\"defaultArgs\":[],\"launcherNames\":[\"deepseek\"],\"classicConfigDirs\":[],\"access\":{\"full\":{\"args\":[],\"env\":{\"SANDBOX\":\"0\"}}}},{\"id\":\"codex\",\"runtime\":\"codex\",\"avatarUrl\":\"/faces/codex.svg\",\"backend\":\"codex-app\",\"defaultArgs\":[],\"launcherNames\":[\"codex\"],\"classicConfigDirs\":[]},{\"id\":\"custom\",\"runtime\":\"custom\",\"backend\":\"pty\",\"defaultArgs\":[],\"launcherNames\":[],\"classicConfigDirs\":[]}]"
  assert_eq(init_agent_presets_json(sample), 4)
  assert_eq(init_agent_presets_json("invalid"), 0)
  assert_eq(init_agent_presets_json(sample), 4)

  assert_eq(refused_agent_harness_id(None), None)
  assert_eq(refused_agent_harness_id(Some("   ")), None)
  assert_eq(refused_agent_harness_id(Some("/usr/bin/ZCode.exe")), Some("zcode"))
  assert_eq(refused_agent_harness_id(Some("zcode-app")), Some("zcode"))
  assert_eq(refused_agent_harness_id(Some("claude")), None)
  assert_true(refused_agent_harness_message(Some("zcode-acp")) is Some(_))
  assert_eq(refused_agent_harness_message(Some("claude")), None)

  assert_eq(agent_preset_index_by_id(Some("claude")), 0)
  assert_eq(agent_preset_index_by_id(Some("missing")), -1)
  assert_eq(agent_preset_index_by_id(None), -1)

  assert_eq(agent_preset_index_for_launcher(Some("C:\\bin\\claude.CMD")), 0)
  assert_eq(agent_preset_index_for_launcher(Some("claude_code")), 0)
  assert_eq(agent_preset_index_for_launcher(Some("custom")), -1)
  assert_eq(agent_preset_index_for_launcher(Some("  ")), -1)
  assert_eq(agent_preset_index_for_launcher(None), -1)

  assert_eq(agent_launch_executable("claude_code"), "claude")
  assert_eq(agent_launch_executable("custom"), "custom")
  assert_eq(agent_launch_executable("/opt/my-agent"), "/opt/my-agent")

  assert_eq(normalize_agent_preset_runtime(Some("claude_code")), Some("claude"))
  assert_eq(normalize_agent_preset_runtime(Some("my-bot")), Some("my-bot"))
  assert_eq(normalize_agent_preset_runtime(Some("  ")), None)
  assert_eq(normalize_agent_preset_runtime(None), None)

  assert_eq(
    agent_access_modes_json(wrap_v("{\"backend\":\"claude-print\",\"access\":{\"full\":{\"env\":{}}}}")),
    ["full", "ask"],
  )
  assert_eq(
    agent_access_modes_json(wrap_v("{\"backend\":\"acp\",\"access\":{\"full\":{\"env\":{\"K\":\"1\"}}}}")),
    ["full"],
  )
  assert_eq(agent_access_modes_json(wrap_v("{\"backend\":\"pty\"}")), ["full"])
  assert_eq(agent_access_modes_json(wrap_v("null")), ["full"])
  assert_eq(agent_access_modes_json(""), ["full"])

  assert_eq(
    registration_access_ask_capability(Some("codex-app")),
    "registration_access_ask_codex_v1",
  )
  assert_eq(
    registration_access_ask_capability(Some("acp")),
    "registration_access_ask_v1",
  )
  assert_eq(
    registration_access_ask_capability(None),
    "registration_access_ask_v1",
  )

  let g1 = agent_access_grant_json(
    wrap_v(
      "{\"backend\":\"claude-print\",\"access\":{\"full\":{\"args\":[\"-y\"],\"env\":{\"A\":\"1\"},\"session\":{\"S\":\"2\"}}}}",
    ),
    "full",
  )
  assert_true(contains_sub(g1, "\"approvesRequests\":true"))
  assert_true(contains_sub(g1, "\"-y\""))
  let g2 = agent_access_grant_json(wrap_v("null"), "ask")
  assert_true(contains_sub(g2, "\"approvesRequests\":false"))

  let h1 = agent_harness_spec_json(Some("claude"), None)
  assert_true(h1 is Some(_))
  assert_eq(agent_harness_spec_json(Some("custom"), None), None)
  assert_eq(agent_harness_spec_json(None, Some("claude_code")) is Some(_), true)
  assert_eq(agent_harness_spec_json(None, None), None)

  let sp1 = resolve_machine_spawn_harness_json(
    wrap_v("{\"type\":\"machine_spawn_agent\",\"agentPresetId\":\"claude\"}"),
  )
  assert_true(sp1 is Some(_))
  let sp2 = resolve_machine_spawn_harness_json(
    wrap_v("{\"type\":\"machine_warm_standby\",\"runtime\":\"codex\",\"harness\":{\"\\u0000$xm\":\"u\"}}"),
  )
  assert_true(sp2 is Some(_))
  assert_eq(
    resolve_machine_spawn_harness_json(
      wrap_v("{\"type\":\"machine_spawn_agent\",\"harness\":{}}"),
    ),
    None,
  )
  assert_eq(
    resolve_machine_spawn_harness_json(wrap_v("{\"type\":\"other\"}")),
    None,
  )
  assert_eq(resolve_machine_spawn_harness_json(wrap_v("123")), None)
}

///|
test "authority foundation predicates, usage limits, cards, schemas" {
  let sample = "[{\"id\":\"claude\",\"runtime\":\"claude\",\"agentType\":\"claude_code\",\"avatarUrl\":\"/faces/claude.svg\",\"backend\":\"claude-print\",\"defaultArgs\":[],\"launcherNames\":[\"claude\"],\"classicConfigDirs\":[]},{\"id\":\"custom\",\"runtime\":\"custom\",\"backend\":\"pty\",\"defaultArgs\":[],\"launcherNames\":[],\"classicConfigDirs\":[]}]"
  let _ = init_agent_presets_json(sample)

  assert_eq(
    agent_avatar_url_from_metadata_json(wrap_v("{\"avatarUrl\":\" https://a/b.png \"}"), None),
    Some("https://a/b.png"),
  )
  assert_eq(
    agent_avatar_url_from_metadata_json(wrap_v("{\"avatar_url\":\"/x.png\"}"), None),
    Some("/x.png"),
  )
  assert_eq(
    agent_avatar_url_from_metadata_json(wrap_v("{\"backend\":\"claude-print\"}"), None),
    Some("/faces/claude.svg"),
  )
  assert_eq(
    agent_avatar_url_from_metadata_json(wrap_v("{\"backend\":\"acp\"}"), Some("claude_code")),
    Some("/faces/claude.svg"),
  )
  assert_eq(
    agent_avatar_url_from_metadata_json(wrap_v("null"), Some("unknown")),
    None,
  )

  assert_true(is_live_agent_status_json(wrap_v("\"online\"")))
  assert_false(is_live_agent_status_json(wrap_v("\"offline\"")))
  assert_true(is_agent_status_json(wrap_v("\"offline\"")))
  assert_false(is_agent_status_json(wrap_v("\"bogus\"")))
  assert_true(is_agent_instance_rest_json(wrap_v("\"sleeping\"")))
  assert_false(is_agent_instance_rest_json(wrap_v("\"none\"")))
  assert_true(is_addressable_agent_instance_json(wrap_v("{\"status\":\"idle\"}")))
  assert_true(is_addressable_agent_instance_json(wrap_v("{\"status\":\"offline\",\"rest\":\"waking\"}")))
  assert_false(is_addressable_agent_instance_json(wrap_v("{\"status\":\"offline\",\"rest\":\"wake_failed\"}")))
  assert_false(is_addressable_agent_instance_json(wrap_v("null")))
  assert_true(is_agent_instance_offline_reason_json(wrap_v("\"machine_offline\"")))
  assert_false(is_agent_instance_offline_reason_json(wrap_v("\"other\"")))
  assert_true(is_channel_resident_instance_json(wrap_v("{\"status\":\"busy\"}")))
  assert_true(is_channel_resident_instance_json(wrap_v("{\"status\":\"offline\",\"rest\":\"wake_failed\"}")))
  assert_true(is_channel_resident_instance_json(wrap_v("{\"status\":\"offline\",\"offlineReason\":\"machine_offline\"}")))
  assert_false(is_channel_resident_instance_json(wrap_v("{\"status\":\"offline\"}")))
  assert_false(is_channel_resident_instance_json(wrap_v("1")))

  assert_true(is_agent_turn_failure_lifecycle(Some("application"), Some("failed"), Some("turn_failed")))
  assert_true(is_agent_usage_limit_lifecycle(Some("application"), Some("failed"), Some("usage_limited")))
  assert_false(is_agent_usage_limit_lifecycle(Some("transport"), Some("failed"), Some("usage_limited")))

  assert_true(is_harness_credential_refusal_error(Some("API Error: 401 unauthorized")))
  assert_true(is_harness_credential_refusal_error(Some("Your API key: ****ABCD is invalid!")))
  assert_false(is_harness_credential_refusal_error(Some("Your api key:\nis invalid")))
  assert_false(is_harness_credential_refusal_error(None))
  assert_true(is_account_billing_refusal_error(Some("余额不足")))
  assert_false(is_account_billing_refusal_error(None))
  assert_true(is_scoped_billing_refusal_error(Some("Please ADD A PAYMENT METHOD TO CONTINUE.")))
  assert_false(is_scoped_billing_refusal_error(None))

  let ul0 = agent_usage_limit_from_error(None)
  assert_false(ul0.matched)
  let ul1 = agent_usage_limit_from_error(Some("Claude AI usage limit reached|1700000000"))
  assert_true(ul1.matched)
  assert_true(ul1.has_resets_at)
  assert_eq(ul1.resets_at, "2023-11-14T22:13:20Z")
  let ul2 = agent_usage_limit_from_error(Some("Claude AI usage limit reached|999999999999"))
  assert_true(ul2.matched && ul2.has_resets_at)
  let ul3 = agent_usage_limit_from_error(Some("quota reached, resets tomorrow"))
  assert_true(ul3.matched && !ul3.has_resets_at)
  let ul4 = agent_usage_limit_from_error(Some("transient network blip"))
  assert_false(ul4.matched)

  assert_eq(bound_agent_turn_failure_detail(None), "")
  assert_eq(bound_agent_turn_failure_detail(Some("   \n\t ")), "")
  assert_eq(bound_agent_turn_failure_detail(Some("  hello \n\t world  ")), "hello world")
  assert_eq(
    format_agent_turn_failure_notice_body(" ", "", ["Failure category: provider."]),
    "xMatrix could not complete this agent turn.\nThe harness supplied no error detail.\nFailure category: provider.",
  )
  assert_eq(
    format_agent_turn_failure_notice_body("codex", "boom", []),
    "xMatrix could not complete this codex turn: boom",
  )

  assert_true(is_active_run_status_json(wrap_v("\"running\"")))
  assert_false(is_active_run_status_json(wrap_v("\"stopped\"")))
  assert_true(is_terminal_run_status_json(wrap_v("\"completed\"")))
  assert_false(is_terminal_run_status_json(wrap_v("\"starting\"")))
  assert_true(is_run_status_json(wrap_v("\"exited\"")))
  assert_false(is_run_status_json(wrap_v("\"nope\"")))
  assert_true(is_space_secret_access_json(wrap_v("\"auto\"")))
  assert_false(is_space_secret_access_json(wrap_v("\"deny\"")))

  let sr1 = parse_secret_request_card_json(
    wrap_v("{\"secretRef\":\"s1\",\"envName\":\"MY_KEY_1\",\"description\":\"d\",\"reason\":\"r\",\"agentName\":\"a\",\"runId\":\"run1\",\"channelId\":\"ch1\"}"),
  )
  assert_true(sr1 is Some(_))
  assert_eq(
    parse_secret_request_card_json(
      wrap_v("{\"secretRef\":\"s1\",\"envName\":\"1BAD\",\"runId\":\"run1\",\"channelId\":\"ch1\"}"),
    ),
    None,
  )
  assert_eq(parse_secret_request_card_json(wrap_v("null")), None)

  let sa1 = parse_secret_access_request_card_json(
    wrap_v("{\"secretRefs\":[\"s1\",\"s2\"],\"reason\":\"r\",\"agentName\":\"a\",\"runId\":\"run1\",\"channelId\":\"ch1\"}"),
  )
  assert_true(sa1 is Some(_))
  assert_eq(
    parse_secret_access_request_card_json(
      wrap_v("{\"secretRefs\":[\"s1\",\"s1\"],\"runId\":\"run1\",\"channelId\":\"ch1\"}"),
    ),
    None,
  )
  assert_eq(
    parse_secret_access_request_card_json(
      wrap_v("{\"secretRefs\":[],\"runId\":\"run1\",\"channelId\":\"ch1\"}"),
    ),
    None,
  )

  assert_true(contains_sub(mention_command_completion_schema_json(), "\"mention\""))
  assert_true(contains_sub(agent_instance_command_completion_schema_json(), "\"/goal\""))
}

///|
test "connections parsers and constants" {
  let mc = machine_daemon_contract_constants()
  assert_eq(mc.cli_update_check_coalesce_ms, 60000)
  let ac = agent_instance_contract_constants()
  assert_eq(ac.live_output_states.length(), 4)

  // BrowserReadAnswer
  assert_true(parse_browser_read_answer_json(wrap_v("{\"refusal\":\"denied\"}")) is Some(_))
  let ok_ans = parse_browser_read_answer_json(
    wrap_v("{\"title\":\"T\",\"href\":\"https://x.test/p\",\"text\":\"hi\",\"pages\":[{\"title\":\" P1 \",\"href\":\"https://x.test/1\"},{\"href\":\"ftp://bad\"}]}"),
  )
  assert_true(ok_ans is Some(_))
  assert_eq(parse_browser_read_answer_json(wrap_v("{\"title\":\"T\",\"href\":\"ftp://x\",\"text\":\"hi\"}")), None)
  assert_eq(parse_browser_read_answer_json(wrap_v("123")), None)

  // Catalog & workspace changed
  assert_true(
    parse_human_channel_catalog_changed_message_json(
      wrap_v("{\"type\":\"space_channel_catalog_changed\",\"spaceId\":\"sp1\",\"revision\":3}"),
    ) is Some(_),
  )
  assert_eq(
    parse_human_channel_catalog_changed_message_json(
      wrap_v("{\"type\":\"space_channel_catalog_changed\",\"spaceId\":\"sp1\",\"revision\":0}"),
    ),
    None,
  )
  assert_eq(
    parse_human_channel_catalog_changed_message_json(
      wrap_v("{\"type\":\"space_channel_catalog_changed\",\"spaceId\":\"sp1\",\"revision\":1,\"extra\":1}"),
    ),
    None,
  )
  assert_true(
    parse_human_workspace_resource_changed_message_json(
      wrap_v("{\"type\":\"workspace_resource_changed\",\"spaceId\":\"sp1\",\"resource\":\"page_comments\",\"channelId\":\"ch1\",\"revision\":2}"),
    ) is Some(_),
  )
  assert_true(
    parse_human_workspace_resource_changed_message_json(
      wrap_v("{\"type\":\"workspace_resource_changed\",\"spaceId\":\"sp1\",\"resource\":\"launch_targets\",\"channelId\":{\"\\u0000$xm\":\"u\"},\"revision\":2}"),
    ) is Some(_),
  )
  assert_eq(
    parse_human_workspace_resource_changed_message_json(
      wrap_v("{\"type\":\"workspace_resource_changed\",\"spaceId\":\"sp1\",\"resource\":\"bad\",\"revision\":2}"),
    ),
    None,
  )

  // Trace access grant & server message
  let pending_grant = "{\"id\":\"g1\",\"ownerUserId\":\"u1\",\"ownerLabel\":\"Owner\",\"viewerUserId\":\"u2\",\"viewerLabel\":\"Viewer\",\"agentId\":\"a1\",\"agentName\":\"Codex\",\"instanceId\":\"i1\",\"channelId\":\"c1\",\"duration\":\"once\",\"status\":\"pending\",\"reason\":\"help\",\"requestedAt\":\"2026-01-02T03:04:05.123456Z\",\"expiresAt\":\"2026-01-02T04:04:05+00:00\",\"version\":1}"
  assert_true(parse_trace_access_grant_json(wrap_v(pending_grant)) is Some(_))
  assert_true(
    parse_human_trace_access_server_message_json(
      wrap_v("{\"type\":\"trace_access_requested\",\"grant\":" + pending_grant + "}"),
    ) is Some(_),
  )
  assert_eq(
    parse_human_trace_access_server_message_json(
      wrap_v("{\"type\":\"trace_access_updated\",\"grant\":" + pending_grant + "}"),
    ),
    None,
  )
  let approved_grant = "{\"id\":\"g1\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a1\",\"duration\":\"channel\",\"status\":\"approved\",\"requestedAt\":\"2024-02-29T10:00:00-02:00\",\"decidedAt\":\"2024-02-29T12:00:01Z\",\"expiresAt\":\"2024-02-29T13:00:00Z\",\"version\":2}"
  assert_true(
    parse_human_trace_access_server_message_json(
      wrap_v("{\"type\":\"trace_access_updated\",\"grant\":" + approved_grant + "}"),
    ) is Some(_),
  )
  // Self-grant, invalid date, decided before requested, expired equal requested
  let self_grant = "{\"id\":\"g1\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u1\",\"agentId\":\"a1\",\"duration\":\"once\",\"status\":\"pending\",\"requestedAt\":\"2026-01-02T03:04:05Z\",\"version\":1}"
  assert_eq(parse_trace_access_grant_json(wrap_v(self_grant)), None)
  let bad_date = "{\"id\":\"g1\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a1\",\"duration\":\"once\",\"status\":\"pending\",\"requestedAt\":\"2025-02-29T03:04:05Z\",\"version\":1}"
  assert_eq(parse_trace_access_grant_json(wrap_v(bad_date)), None)
  let expired_eq = "{\"id\":\"g1\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a1\",\"duration\":\"once\",\"status\":\"expired\",\"requestedAt\":\"2026-01-02T03:04:05Z\",\"expiresAt\":\"2026-01-02T03:04:05Z\",\"version\":1}"
  assert_true(parse_trace_access_grant_json(wrap_v(expired_eq)) is Some(_))
}

///|
test "error report contract scrubbing and rebuilding" {
  assert_eq(
    redact_app_shell_location("https://xmatrix.page/app/space-123/channels/ch-456"),
    "https://xmatrix.page/app/*/channels/*",
  )
  assert_eq(
    redact_app_shell_location("/_next/static/chunks/app.js"),
    "/_next/static/chunks/app.js",
  )

  assert_true(is_code_identifier_list_json(wrap_v("\"a.b,c.d\"")))
  assert_false(is_code_identifier_list_json(wrap_v("\"onlyone\"")))
  assert_false(is_code_identifier_list_json(wrap_v("123")))

  let scrubbed = scrub_diagnostic_text(
    "Error \"secret val\" Detail (id)=(123) user@example.com https://a.b/c?token=1 /home/alice/x C:\\Users\\Bob\\y bearer abc123 token: xyz999 a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6==",
  )
  assert_true(contains_sub(scrubbed, "\"…\""))
  assert_true(contains_sub(scrubbed, "(…)=(…)"))
  assert_true(contains_sub(scrubbed, "<email>"))
  assert_true(contains_sub(scrubbed, "https://a.b/c?…"))
  assert_true(contains_sub(scrubbed, "/home/…/x"))
  assert_true(contains_sub(scrubbed, "C:\\Users\\…\\y"))
  assert_true(contains_sub(scrubbed, "bearer …"))
  assert_true(contains_sub(scrubbed, "token: …"))

  // Client error report
  assert_eq(client_error_report_json(wrap_v("{\"message\":\"hi\"}"), None), None)
  let client_ev = "{\"event_id\":\"e1\",\"logger\":\"app.ui\",\"fingerprint\":[\"{{ default }}\",\"op1\"],\"tags\":{\"component\":\"web\",\"ignored\":\"x\"},\"extra\":{\"ok\":true,\"n\":5,\"id\":\"abc_1\",\"script\":\"https://xmatrix.page/app/sp1/chunk.js?v=1\",\"bad\":\"has spaces\"},\"contexts\":{\"os\":{\"name\":\"Linux\",\"version\":\"6.1\"}},\"request\":{\"headers\":{\"user-agent\":\"Chrome/120.0\"}},\"exception\":{\"values\":[{\"type\":\"TypeError\",\"value\":\"secret msg\",\"mechanism\":{\"type\":\"onerror\",\"handled\":false,\"synthetic\":true,\"data\":{\"stack_origin\":\"capture_boundary\"}},\"stacktrace\":{\"frames\":[{\"filename\":\"https://xmatrix.page/app/s1/channels/c1?q=1\",\"abs_path\":\"/srv/index.js\",\"function\":\"Object.load\",\"lineno\":10,\"colno\":20,\"in_app\":true}]}}]}}"
  let cr = client_error_report_json(wrap_v(client_ev), Some("rate_limited"))
  assert_true(cr is Some(_))
  match cr {
    Some(s) => {
      assert_true(contains_sub(s, "\"value\":\"rate_limited\""))
      assert_false(contains_sub(s, "secret msg"))
      assert_true(contains_sub(s, "/app/*/channels/*"))
    }
    None => fail("expected Some")
  }

  // Server error report with all structured extra schemas
  let server_ev = "{\"message\":\"failed for alice@example.com\",\"exception\":{\"values\":[{\"type\":\"123Bad\",\"value\":\"bad 'secret'\"}]},\"extra\":{\"postgres_conflict_locks\":\"1>2:ShareLock:transaction;2>1:ExclusiveLock:tuple\",\"database_failure_1\":\"{\\\"operation\\\":\\\"Op.run\\\",\\\"shardId\\\":\\\"s1\\\",\\\"statement\\\":\\\"select\\\",\\\"phase\\\":\\\"exec\\\",\\\"queryName\\\":\\\"q1\\\",\\\"code\\\":\\\"40P01\\\",\\\"durationMs\\\":12,\\\"retryAfterMs\\\":5,\\\"driverReason\\\":\\\"timeout\\\",\\\"lockWait\\\":{\\\"status\\\":\\\"ok\\\",\\\"waiter\\\":{\\\"state\\\":\\\"active\\\",\\\"wait\\\":\\\"Lock\\\",\\\"owner\\\":\\\"o\\\",\\\"ageMs\\\":10,\\\"queryName\\\":\\\"q\\\",\\\"queryAgeMs\\\":5,\\\"stateAgeMs\\\":5},\\\"blockers\\\":[]},\\\"session\\\":{\\\"wallMs\\\":10,\\\"queries\\\":2}}\",\"database_failure_attempts\":\"[{\\\"operation\\\":\\\"Op.a\\\",\\\"durationMs\\\":1}]\",\"message_search_failure\":\"{\\\"channelFiltered\\\":true,\\\"authorFilter\\\":\\\"all\\\",\\\"resumed\\\":false,\\\"cursorPresent\\\":true,\\\"scanned\\\":10,\\\"requested\\\":5}\",\"cli_release_notice_failure\":\"[{\\\"channel\\\":\\\"beta\\\",\\\"phase\\\":\\\"fetch\\\",\\\"attempt\\\":1,\\\"durationMs\\\":20,\\\"responseStatus\\\":503}]\",\"apple_commerce_watch_failure\":\"[{\\\"phase\\\":\\\"poll\\\",\\\"status\\\":500,\\\"kind\\\":\\\"http\\\",\\\"code\\\":\\\"E500\\\",\\\"retryRecorded\\\":true}]\",\"harness_release_watch_failure\":\"{\\\"phase\\\":\\\"poll\\\",\\\"durationMs\\\":10,\\\"responseStatus\\\":200,\\\"retryable\\\":false,\\\"overloaded\\\":false}\",\"scheduled_minute_failure\":\"{\\\"phase\\\":\\\"tick\\\",\\\"durationMs\\\":10,\\\"responseStatus\\\":500,\\\"retryable\\\":true,\\\"overloaded\\\":false,\\\"remote\\\":\\\"unavailable\\\"}\",\"durable_object_failure\":\"{\\\"operation\\\":\\\"POST /api/spaces/:id\\\",\\\"retryable\\\":true,\\\"overloaded\\\":false,\\\"socket\\\":{\\\"cell\\\":\\\"c1\\\",\\\"durationMs\\\":5,\\\"remote\\\":true,\\\"reason\\\":\\\"closed\\\"}}\",\"platform_failure\":\"{\\\"operation\\\":\\\"GET /.well-known/openid\\\",\\\"retryable\\\":false,\\\"overloaded\\\":true,\\\"remote\\\":false,\\\"socket\\\":{\\\"cell\\\":\\\"c1\\\",\\\"durationMs\\\":5,\\\"remote\\\":\\\"unavailable\\\",\\\"reason\\\":\\\"err\\\"}}\",\"connector_oauth_failure\":\"{\\\"provider\\\":\\\"github\\\",\\\"phase\\\":\\\"refresh\\\",\\\"reasons\\\":[\\\"expired\\\"],\\\"tokenType\\\":\\\"bearer\\\",\\\"expiresIn\\\":\\\"valid\\\",\\\"refreshToken\\\":\\\"present\\\",\\\"grantedScopes\\\":2,\\\"missingRequired\\\":0,\\\"unexpectedCount\\\":1,\\\"unexpectedScopes\\\":[\\\"extra.scope\\\"]}\"}}"
  let sr = server_error_report_json(wrap_v(server_ev))
  assert_true(contains_sub(sr, "<email>"))
  assert_true(contains_sub(sr, "postgres_conflict_locks"))
  assert_true(contains_sub(sr, "connector_oauth_failure"))
  assert_true(contains_sub(sr, "durable_object_failure"))
  assert_true(contains_sub(sr, "platform_failure"))
}

///|
test "runtime_contracts deep branch coverage" {
  // common.mbt edge cases
  assert_eq(find_sub("abc", "", 1), 1)
  assert_eq(slice_str("abc", -1, 10), "abc")
  assert_eq(slice_str("abc", 2, 1), "")
  assert_eq(codepoint_slice("a😀b", 2), "a😀")
  assert_eq(utf8_byte_len("aé中😀"), 10)
  let lone_hi = String::from_array([Int::unsafe_to_char(0xD800)])
  assert_eq(utf8_byte_len(lone_hi), 3)
  assert_eq(utf8_byte_len(lone_hi + "x"), 4)
  assert_eq(encode_uri_component_utf8(lone_hi), "%EF%BF%BD")
  assert_eq(encode_uri_component_utf8(lone_hi + "x"), "%EF%BF%BDx")
  assert_false(is_safe_int_double(0.0 / 0.0))
  assert_false(is_safe_int_double(1.0e20))
  assert_false(is_safe_int_double(1.5))
  assert_eq(parse_digits_int("12", 0, 4), None)
  assert_eq(parse_digits_int("1a", 0, 2), None)
  assert_eq(days_in_month(2024, 4), 30)
  assert_eq(days_in_month(2024, 13), 0)
  assert_eq(format_unix_seconds_iso(-1L), "1969-12-31T23:59:59Z")
  // parse_rfc3339_instant rejection branches
  for bad_ts in [
    "short",
    "2026/01/02T03:04:05Z",
    "2026-01-02X03:04:05Z",
    "2026-01-02T03-04-05Z",
    "abcd-01-02T03:04:05Z",
    "2026-ab-02T03:04:05Z",
    "2026-01-abT03:04:05Z",
    "2026-01-02Tab:04:05Z",
    "2026-01-02T03:ab:05Z",
    "2026-01-02T03:04:abZ",
    "2026-13-02T03:04:05Z",
    "2026-01-02T03:04:05.1234567890Z",
    "2026-01-02T03:04:05.Z",
    "2026-01-02T03:04:05",
    "2026-01-02T03:04:05ZZ",
    "2026-01-02T03:04:05+01",
    "2026-01-02T03:04:05+ab:00",
    "2026-01-02T03:04:05+00:ab",
    "2026-01-02T03:04:05+25:00",
    "2026-01-02T03:04:05Q",
  ] {
    assert_eq(parse_rfc3339_instant(bad_ts), None)
  }
  assert_true(
    cmp_rfc3339_instant((100L, 1), (100L, 2)) < 0 &&
    cmp_rfc3339_instant((100L, 2), (100L, 1)) > 0 &&
    cmp_rfc3339_instant((100L, 1), (100L, 1)) == 0,
  )

  // authority_foundation.mbt missing branches
  assert_false(is_addressable_agent_instance_json(""))
  assert_false(is_channel_resident_instance_json(""))
  assert_false(is_channel_resident_instance_json(wrap_v("{\"status\":\"bogus\"}")))
  assert_false(is_secret_env_name(""))
  assert_false(is_secret_env_name("BAD-CHAR"))
  let long_161 = String::make(161, 'a')
  assert_eq(
    parse_secret_request_card_json(wrap_v("{\"secretRef\":\"" + long_161 + "\",\"runId\":\"r\",\"channelId\":\"c\"}")),
    None,
  )
  assert_eq(parse_secret_request_card_json(""), None)
  assert_eq(parse_secret_request_card_json(wrap_v("{\"secretRef\":\"s\",\"channelId\":\"c\"}")), None)
  assert_eq(parse_secret_request_card_json(wrap_v("{\"secretRef\":\"s\",\"runId\":\"r\"}")), None)
  assert_eq(parse_secret_access_request_card_json(""), None)
  assert_eq(parse_secret_access_request_card_json(wrap_v("null")), None)
  assert_eq(parse_secret_access_request_card_json(wrap_v("{\"secretRefs\":[\"\"],\"runId\":\"r\",\"channelId\":\"c\"}")), None)
  assert_eq(parse_secret_access_request_card_json(wrap_v("{\"secretRefs\":[\"s\"],\"channelId\":\"c\"}")), None)
  assert_eq(parse_secret_access_request_card_json(wrap_v("{\"secretRefs\":[\"s\"],\"runId\":\"r\"}")), None)

  // connections.mbt rejection branches
  assert_eq(parse_browser_read_answer_json(""), None)
  assert_eq(parse_browser_read_answer_json(wrap_v("{\"refusal\":\"" + String::make(501, 'a') + "\"}")), None)
  assert_eq(parse_browser_read_answer_json(wrap_v("{\"href\":\"https://a.b\",\"text\":\"t\"}")), None)
  assert_eq(parse_browser_read_answer_json(wrap_v("{\"title\":\"t\",\"href\":\"https://a.b\"}")), None)
  assert_eq(parse_browser_read_answer_json(wrap_v("{\"title\":\"\",\"href\":\"\",\"text\":\"\"}")), None)
  assert_eq(parse_browser_read_answer_json(wrap_v("{\"title\":\"" + String::make(301, 'a') + "\",\"href\":\"https://a.b\",\"text\":\"\"}")), None)

  assert_eq(parse_trace_access_grant_json(""), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("123")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"extra\":1}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"ownerUserId\":\"u1\"}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\"}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"ownerLabel\":123}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\"}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"viewerLabel\":1}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\"}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a\",\"agentName\":1}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a\",\"instanceId\":1}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a\",\"channelId\":1}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a\",\"duration\":\"bad\"}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a\",\"duration\":\"once\",\"status\":\"bad\"}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a\",\"duration\":\"once\",\"status\":\"pending\",\"reason\":1}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a\",\"duration\":\"once\",\"status\":\"pending\"}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a\",\"duration\":\"once\",\"status\":\"pending\",\"requestedAt\":\"2026-01-02T00:00:00Z\",\"decidedAt\":1}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a\",\"duration\":\"once\",\"status\":\"pending\",\"requestedAt\":\"2026-01-02T00:00:00Z\",\"expiresAt\":\"bad\"}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a\",\"duration\":\"once\",\"status\":\"pending\",\"requestedAt\":\"2026-01-02T00:00:00Z\",\"version\":0}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a\",\"duration\":\"once\",\"status\":\"pending\",\"requestedAt\":\"2026-01-02T00:00:00Z\",\"decidedAt\":\"2026-01-02T01:00:00Z\",\"version\":1}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a\",\"duration\":\"once\",\"status\":\"approved\",\"requestedAt\":\"2026-01-02T00:00:00Z\",\"version\":1}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a\",\"duration\":\"once\",\"status\":\"pending\",\"requestedAt\":\"2026-01-02T01:00:00Z\",\"expiresAt\":\"2026-01-02T00:00:00Z\",\"version\":1}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a\",\"duration\":\"once\",\"status\":\"approved\",\"requestedAt\":\"2026-01-02T02:00:00Z\",\"decidedAt\":\"2026-01-02T01:00:00Z\",\"version\":1}")), None)
  assert_eq(parse_trace_access_grant_json(wrap_v("{\"id\":\"g\",\"ownerUserId\":\"u1\",\"viewerUserId\":\"u2\",\"agentId\":\"a\",\"duration\":\"once\",\"status\":\"approved\",\"requestedAt\":\"2026-01-02T01:00:00Z\",\"decidedAt\":\"2026-01-02T03:00:00Z\",\"expiresAt\":\"2026-01-02T02:00:00Z\",\"version\":1}")), None)

  assert_eq(parse_human_trace_access_server_message_json(""), None)
  assert_eq(parse_human_trace_access_server_message_json(wrap_v("1")), None)
  assert_eq(parse_human_trace_access_server_message_json(wrap_v("{\"type\":\"trace_access_requested\",\"x\":1}")), None)
  assert_eq(parse_human_trace_access_server_message_json(wrap_v("{\"type\":\"bad\"}")), None)
  assert_eq(parse_human_trace_access_server_message_json(wrap_v("{\"type\":\"trace_access_requested\"}")), None)
  assert_eq(parse_human_trace_access_server_message_json(wrap_v("{\"type\":\"trace_access_requested\",\"grant\":null}")), None)
  assert_eq(parse_human_channel_catalog_changed_message_json(""), None)
  assert_eq(parse_human_channel_catalog_changed_message_json(wrap_v("1")), None)
  assert_eq(parse_human_channel_catalog_changed_message_json(wrap_v("{\"type\":\"bad\",\"spaceId\":\"s\",\"revision\":1}")), None)
  assert_eq(parse_human_channel_catalog_changed_message_json(wrap_v("{\"type\":\"space_channel_catalog_changed\",\"spaceId\":\"\",\"revision\":1}")), None)
  assert_eq(parse_human_workspace_resource_changed_message_json(""), None)
  assert_eq(parse_human_workspace_resource_changed_message_json(wrap_v("1")), None)
  assert_eq(parse_human_workspace_resource_changed_message_json(wrap_v("{\"type\":\"workspace_resource_changed\",\"extra\":1}")), None)
  assert_eq(parse_human_workspace_resource_changed_message_json(wrap_v("{\"type\":\"bad\"}")), None)
  assert_eq(parse_human_workspace_resource_changed_message_json(wrap_v("{\"type\":\"workspace_resource_changed\",\"spaceId\":\"\",\"resource\":\"page_comments\",\"revision\":1}")), None)
  assert_eq(parse_human_workspace_resource_changed_message_json(wrap_v("{\"type\":\"workspace_resource_changed\",\"spaceId\":\"s\",\"resource\":\"page_comments\",\"channelId\":\"\",\"revision\":1}")), None)
  assert_eq(parse_human_workspace_resource_changed_message_json(wrap_v("{\"type\":\"workspace_resource_changed\",\"spaceId\":\"s\",\"resource\":\"page_comments\",\"revision\":0}")), None)

  // error_report_contract.mbt deep edge cases
  assert_false(is_diag_code(""))
  assert_false(is_diag_code("BAD"))
  assert_false(is_diag_id(""))
  assert_false(is_diag_id("!bad"))
  assert_false(is_error_class_str(""))
  assert_false(is_frame_function_str(""))
  assert_false(is_frame_function_str("a\nb"))
  assert_true(is_code_location_str("native"))
  assert_true(is_code_location_str("<anonymous>"))
  assert_false(is_code_location_str("a"))
  assert_false(is_code_location_str("/" + String::make(401, 'a')))
  assert_false(is_code_location_str("/bad space"))
  assert_false(is_code_location_str("1bad:x"))
  assert_false(is_code_location_str("aB:x"))
  assert_false(is_code_location_str("abc"))
  assert_false(is_code_location_str("abc:"))
  assert_false(is_code_location_str("abc:bad space"))
  assert_true(is_label_str("a .:/@#*()'-"))
  assert_false(is_label_str(""))
  assert_false(is_label_str("a!"))
  assert_true(is_environment_fact_str("OS 1.0 (a/b+c,d;e-f)"))
  assert_false(is_environment_fact_str(""))
  assert_false(is_environment_fact_str("bad!"))
  assert_false(is_code_identifier_str(""))
  assert_false(is_code_identifier_str("bad!"))
  assert_false(is_code_id_list_item("", 0, 0))
  assert_false(is_code_id_list_item("1bad", 0, 4))
  assert_false(is_code_id_list_item("a!", 0, 2))
  assert_true(is_route_template_str("GET /"))
  assert_true(is_route_template_str("POST *"))
  assert_true(is_route_template_str("GET /a/:id/*"))
  assert_false(is_route_template_str("nospace"))
  assert_false(is_route_template_str("TRACE /"))
  assert_false(is_route_template_str("GET /.well-known/"))
  assert_false(is_route_template_str("GET /.well-known/BAD"))
  assert_false(is_route_template_str("GET nope"))
  assert_false(is_route_template_str("GET //a"))
  assert_false(is_route_template_str("GET /:"))
  assert_false(is_route_template_str("GET /:1"))
  assert_false(is_route_template_str("GET /aB"))
  assert_false(is_route_template_str("GET /1a"))
  assert_true(is_postgres_conflict_locks_str("unavailable"))
  assert_false(is_postgres_conflict_locks_str("short"))
  assert_false(is_postgres_conflict_locks_str("9>1:A:tuple"))
  assert_false(is_postgres_conflict_locks_str("1>2::tuple"))
  assert_false(is_postgres_conflict_locks_str("1>2:A:bad"))
  assert_false(is_unexpected_scope_str(""))
  assert_false(is_unexpected_scope_str("BAD!"))
  assert_eq(project_backend(Some(Json::null())), None)
  assert_eq(project_lock_wait(Some(Json::null())), None)
  assert_eq(project_socket_failure(Some(Json::null())), None)
  assert_eq(project_database_failure_item(Some(Json::null())), None)
  assert_eq(project_server_extra_value("message_search_failure", Json::null()), None)
  assert_eq(project_server_extra_value("harness_release_watch_failure", Json::null()), None)
  assert_eq(project_server_extra_value("scheduled_minute_failure", Json::null()), None)
  assert_eq(project_server_extra_value("durable_object_failure", Json::null()), None)
  assert_eq(project_server_extra_value("platform_failure", Json::null()), None)
  assert_eq(project_server_extra_value("connector_oauth_failure", Json::null()), None)
  assert_eq(project_server_extra_value("unknown_key", Json::null()), None)
  assert_eq(project_server_extra_value("cli_release_notice_failure", Json::array([Json::null()])), None)
  assert_eq(project_server_extra_value("apple_commerce_watch_failure", Json::array([Json::null()])), None)
  assert_eq(project_server_extra_value("database_failure_attempts", Json::array([])), None)
  assert_eq(project_enum(Some(Json::string("x")), ["a"]), None)
  assert_eq(project_operation_target(Some(Json::string("!!!"))), None)
  assert_eq(project_remote_flag(Some(Json::string("nope"))), None)
  assert_eq(project_int_range(Some(Json::number(999.0)), 0, 10), None)
  assert_eq(scrub_diagnostic_text("/Users/bob/f key=\"v\" 'unclosed"), "/Users/…/f key=\"…\" 'unclosed")
  assert_eq(client_error_report_json("", None), None)
  assert_eq(server_error_report_json(""), "{}")
  let multi_exc = "{\"sdk\":{\"a\":{\"\\u0000$xm\":\"u\"},\"b\":[{\"\\u0000$xm\":\"u\"},1]},\"fingerprint\":[\"bad!\"],\"exception\":{\"values\":[null,{\"type\":\"Error\",\"value\":\"v\"}]}}"
  assert_true(client_error_report_json(wrap_v(multi_exc), Some("BAD!")) is Some(_))
  assert_true(
    contains_sub(
      server_error_report_json(
        wrap_v("{\"extra\":{\"1bad\":1,\"database_lock_wait_1\":\"bad\",\"postgres_conflict_locks\":\"bad\",\"script\":\"not a url\",\"database_failure_1\":123}}"),
      ),
      "{}",
    ),
  )
}
