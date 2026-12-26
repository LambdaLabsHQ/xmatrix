///|
test "admin_overview_merge window, day math, totals" {
  let w = @doc_connectors.admin_activity_utc_window_mbt(
    1756609200000.0, 14.0,
  )
  assert_true(w.ok)
  assert_eq(w.firstDay, "2025-08-18")
  assert_eq(w.lastDay, "2025-08-31")
  assert_eq(w.since, "2025-08-18T00:00:00.000Z")
  assert_eq(w.before, "2025-09-01T00:00:00.000Z")

  // Invalid windows
  assert_false(@doc_connectors.admin_activity_utc_window_mbt(0.0 / 0.0, 7.0).ok)
  assert_false(@doc_connectors.admin_activity_utc_window_mbt(1.0e20, 7.0).ok)
  assert_false(@doc_connectors.admin_activity_utc_window_mbt(0.0, 0.0).ok)
  assert_false(@doc_connectors.admin_activity_utc_window_mbt(0.0, 1.5).ok)

  // Negative epoch and extended years
  let neg = @doc_connectors.admin_activity_utc_window_mbt(-86400000.0, 1.0)
  assert_true(neg.ok)
  assert_eq(neg.firstDay, "1969-12-31")

  let dnum = @doc_connectors.admin_day_number_mbt("2026-08-31")
  assert_true(dnum.ok)
  assert_eq(dnum.day, 20696)
  assert_false(@doc_connectors.admin_day_number_mbt("bad").ok)
  assert_false(@doc_connectors.admin_day_number_mbt("2026-13-01").ok)
  assert_false(@doc_connectors.admin_day_number_mbt("2026-00-01").ok)
  assert_false(@doc_connectors.admin_day_number_mbt("2026-01-32").ok)
  assert_false(@doc_connectors.admin_day_number_mbt("2026-xx-01").ok)

  let next = @doc_connectors.admin_day_after_mbt("2026-08-31")
  assert_true(next.ok)
  assert_eq(next.date, "2026-09-01")
  assert_false(@doc_connectors.admin_day_after_mbt("invalid").ok)

  // Leap year Jan/Feb boundary
  let leap = @doc_connectors.admin_day_after_mbt("2024-02-28")
  assert_true(leap.ok)
  assert_eq(leap.date, "2024-02-29")

  let totals = @doc_connectors.empty_admin_platform_totals_json()
  assert_true(totals.contains("\"storageLogicalBytes\":0"))
}

///|
test "admin_overview_merge withActiveUsers, withSignups, mergeAdminOverviewPartitions" {
  // Empty/invalid activity
  assert_eq(@doc_connectors.with_active_users_json("not-json", "[]"), "")
  assert_eq(
    @doc_connectors.with_active_users_json("{\"activity\":[]}", "[]"),
    "{\"activity\":[]}",
  )
  assert_eq(
    @doc_connectors.with_active_users_json("{}", "[]"),
    "{}",
  )
  assert_true(
    @doc_connectors.with_active_users_json(
      "{\"activity\":[{\"date\":\"bad\"}]}",
      "[]",
    ).has_prefix("ERR:"),
  )

  let d0 = @doc_connectors.admin_day_number_mbt("2026-08-30").day
  let d1 = d0 + 1
  let d_prev = d0 - 6
  let ov = "{\"totals\":{\"users\":1},\"activity\":[{\"date\":\"2026-08-30\",\"messages\":1},{\"date\":\"2026-08-31\",\"messages\":2}],\"users\":[{\"userId\":\"u1\",\"spaces\":1},{\"userId\":\"u-idle\",\"spaces\":1}]}"
  let ud = "[{\"userId\":\"u1\",\"days\":[" +
    d_prev.to_string() +
    "," +
    d0.to_string() +
    "]},{\"userId\":\"u1\",\"days\":[" +
    d0.to_string() +
    "]},{\"userId\":\"u-unlisted\",\"days\":[" +
    d1.to_string() +
    "]}]"
  let merged_active = @doc_connectors.with_active_users_json(ov, ud)
  assert_true(merged_active.contains("\"activeUsers\":1"))
  assert_true(merged_active.contains("\"activeUsers7d\":2"))
  assert_true(merged_active.contains("\"userId\":\"u-unlisted\""))
  assert_true(merged_active.contains("\"users\":2"))

  // withSignups branches
  assert_eq(@doc_connectors.with_signups_json("bad"), "bad")
  let no_access = "{\"activity\":[{\"date\":\"2026-08-30\"}],\"users\":[],\"truncated\":{\"users\":false}}"
  assert_eq(@doc_connectors.with_signups_json(no_access), no_access)
  let trunc_users = "{\"userAccess\":{\"registeredUsers\":1},\"activity\":[{\"date\":\"2026-08-30\"}],\"users\":[],\"truncated\":{\"users\":true}}"
  assert_eq(@doc_connectors.with_signups_json(trunc_users), trunc_users)
  let empty_act = "{\"userAccess\":true,\"activity\":[],\"users\":[],\"truncated\":{\"users\":false}}"
  assert_eq(@doc_connectors.with_signups_json(empty_act), empty_act)

  let with_reg = "{\"userAccess\":{\"registeredUsers\":3},\"truncated\":{\"users\":false},\"activity\":[{\"date\":\"2026-08-30\"},{\"date\":\"2026-08-31\"}],\"users\":[{\"userId\":\"a\",\"registeredAt\":\"2026-08-30T23:59:00.000Z\"},{\"userId\":\"b\",\"registeredAt\":\"2026-08-31T01:00:00+02:00\"},{\"userId\":\"c\",\"registeredAt\":\"2026-08-31\"},{\"userId\":\"d\",\"registeredAt\":\"invalid\"},{\"userId\":\"e\"}]}"
  let signups = @doc_connectors.with_signups_json(with_reg)
  assert_true(signups.contains("\"signups\":2"))
  assert_true(signups.contains("\"signups\":1"))

  // mergeAdminOverviewPartitions with multiple shards, ties, limits
  let part1 = "{\"totals\":{\"spaces\":2,\"messages\":5},\"spaces\":[{\"id\":\"sp-b\",\"createdAt\":\"2026-08-30T00:00:00Z\"},{\"id\":\"sp-a\",\"createdAt\":\"2026-08-30T00:00:00Z\"}],\"users\":[{\"userId\":\"u1\",\"spaces\":1,\"ownedSpaces\":1,\"agentRegistrations\":0,\"machines\":0,\"messages\":2,\"firstSeenAt\":\"2026-08-29T00:00:00Z\",\"lastMessageAt\":\"2026-08-30T00:00:00Z\"},{\"userId\":\"u2\",\"spaces\":1,\"ownedSpaces\":0,\"agentRegistrations\":0,\"machines\":1,\"messages\":1,\"firstSeenAt\":\"\",\"lastMessageAt\":\"\"}],\"activity\":[{\"date\":\"2026-08-30\",\"messages\":1,\"humanMessages\":1,\"agentMessages\":0,\"ownMessages\":1,\"activeSpaces\":1,\"runsStarted\":1}],\"storage\":[{\"category\":\"messages\",\"rows\":1,\"logicalBytes\":100,\"updatedAt\":\"2026-08-30T01:00:00Z\"},{\"category\":\"blobs\",\"rows\":2,\"logicalBytes\":100,\"updatedAt\":\"2026-08-30T01:00:00Z\"}]}"
  let part2 = "{\"totals\":{\"spaces\":1,\"messages\":3},\"spaces\":[{\"id\":\"sp-c\",\"createdAt\":\"2026-08-31T00:00:00Z\"}],\"users\":[{\"userId\":\"u1\",\"spaces\":2,\"ownedSpaces\":1,\"agentRegistrations\":1,\"machines\":0,\"messages\":3,\"firstSeenAt\":\"2026-08-28T00:00:00Z\",\"lastMessageAt\":\"2026-08-31T00:00:00Z\",\"email\":\"u1@test.com\"},{\"userId\":\"u3\",\"spaces\":1,\"ownedSpaces\":0,\"agentRegistrations\":0,\"machines\":0,\"messages\":0,\"firstSeenAt\":\"2026-08-27T00:00:00Z\"}],\"activity\":[{\"date\":\"2026-08-30\",\"messages\":2,\"humanMessages\":1,\"agentMessages\":1},{\"date\":\"2026-08-29\",\"messages\":1,\"humanMessages\":1,\"agentMessages\":0}],\"storage\":[{\"category\":\"messages\",\"rows\":2,\"logicalBytes\":200,\"updatedAt\":\"2026-08-31T01:00:00Z\"}]}"
  let merged = @doc_connectors.merge_admin_overview_partitions_json(
    "2026-08-31T03:00:00.000Z",
    2,
    2,
    14,
    "[" + part1 + "," + part2 + "]",
  )
  assert_true(merged.contains("\"users\":3"))
  assert_true(merged.contains("\"u1@test.com\""))
  assert_true(merged.contains("\"truncated\":{\"spaces\":true,\"users\":true}"))
}

///|
test "oauth_grant_failure diagnosis, payload builder, and metadata extraction" {
  // Valid grant returns empty string
  let valid_payload = "{\"v\":{\"expires_in\":3600,\"token_type\":\"Bearer\",\"refresh_token\":\"rt\",\"scope\":\"openid email https://www.googleapis.com/auth/drive.file\"}}"
  let allowed = "[\"openid\",\"email\",\"https://www.googleapis.com/auth/drive.file\"]"
  let required = "[\"openid\",\"email\"]"
  assert_eq(
    @doc_connectors.diagnose_google_grant_validation_json(
      "google", true, "https://www.googleapis.com/auth/drive.file", valid_payload, allowed, required,
    ),
    "",
  )

  // Granular consent incomplete
  let granular_payload = "{\"v\":{\"expires_in\":\"3600\",\"token_type\":\"bearer\",\"refresh_token\":\"rt\",\"scope\":\"openid email\"}}"
  let g_res = @doc_connectors.diagnose_google_grant_validation_json(
    "google", true, "https://www.googleapis.com/auth/drive.file", granular_payload, allowed, required,
  )
  assert_true(g_res.contains("\"granularConsentIncomplete\":true"))
  assert_true(g_res.contains("\"missing_required_scope\""))

  // Multiple failure modes: too_long, other token_type, missing refresh, duplicates, unexpected scopes, unknown provider
  let bad_payload = "{\"v\":{\"expires_in\":100000,\"token_type\":\"MAC\",\"refresh_token\":\"\",\"scope\":\"openid openid https://www.googleapis.com/auth/webmasters https://evil.example/secret profile https://www.googleapis.com/auth/a https://www.googleapis.com/auth/b https://www.googleapis.com/auth/c\"}}"
  let b_res = @doc_connectors.diagnose_google_grant_validation_json(
    "BAD PROVIDER!", true, "https://www.googleapis.com/auth/drive.file", bad_payload, allowed, required,
  )
  assert_true(b_res.contains("\"providerId\":\"unknown\""))
  assert_true(b_res.contains("\"too_long\""))
  assert_true(b_res.contains("\"duplicate_scope\""))
  assert_true(b_res.contains("\"unexpected_scope\""))
  assert_true(b_res.contains("\"unrecognized\""))

  // Non-positive, null, bool, invalid expires_in and refresh phase without scope (sentinel undefined)
  let nonpos_payload = "{\"v\":{\"expires_in\":0,\"token_type\":\"\",\"scope\":{\"\\u0000$xm\":\"u\"}}}"
  let np_res = @doc_connectors.diagnose_google_grant_validation_json(
    "googlesearchconsole", false, "https://www.googleapis.com/auth/webmasters", nonpos_payload, allowed, required,
  )
  assert_true(np_res.contains("\"non_positive\""))
  assert_true(np_res.contains("\"missing\""))
  assert_true(np_res.contains("\"refresh\""))

  let invalid_exp = "{\"v\":{\"expires_in\":null,\"token_type\":\"Bearer\",\"refresh_token\":\"rt\",\"scope\":\"\"}}"
  assert_true(
    @doc_connectors.diagnose_google_grant_validation_json(
      "google", true, "openid", invalid_exp, allowed, required,
    ).contains("\"missing_scope\""),
  )

  let str_empty_exp = "{\"v\":{\"expires_in\":\"\",\"token_type\":\"Bearer\"}}"
  assert_true(
    @doc_connectors.diagnose_google_grant_validation_json(
      "google", false, "openid", str_empty_exp, allowed, required,
    ).contains("\"non_positive\""),
  )

  let bool_exp = "{\"v\":{\"expires_in\":true,\"token_type\":\"Bearer\"}}"
  assert_eq(
    @doc_connectors.diagnose_google_grant_validation_json(
      "google", false, "openid", bool_exp, allowed, required,
    ),
    "",
  )

  // Payload builder
  assert_eq(
    @doc_connectors.build_oauth_diagnostic_payload_json("BAD!", false, ""),
    "{\"provider\":\"unknown\"}",
  )
  let built = @doc_connectors.build_oauth_diagnostic_payload_json("google", true, b_res)
  assert_true(built.contains("\"provider\":\"google\""))
  assert_true(built.contains("\"unexpectedScopes\""))

  // connectorOAuthFailureMetadataJson
  let extra_ok = "{\"v\":{\"connector_oauth_failure\":" + Json::string(built).stringify() + "}}"
  let meta_ok = @doc_connectors.connector_oauth_failure_metadata_json(extra_ok)
  assert_true(meta_ok.contains("Connector OAuth callback failure: provider=google"))
  assert_true(meta_ok.contains("unexpected_scopes="))

  // Provider-only metadata
  let extra_min = "{\"v\":{\"connector_oauth_failure\":\"{\\\"provider\\\":\\\"discord\\\"}\"}}"
  assert_true(
    @doc_connectors.connector_oauth_failure_metadata_json(extra_min).contains(
      "Connector OAuth callback failure: provider=discord",
    ),
  )

  // Reject invalid metadata payloads
  for bad in [
    "{\"v\":{}}",
    "{\"v\":{\"connector_oauth_failure\":\"not-json\"}}",
    "{\"v\":{\"connector_oauth_failure\":\"{\\\"provider\\\":\\\"BAD!\\\"}\"}}",
    "{\"v\":{\"connector_oauth_failure\":\"{\\\"provider\\\":\\\"google\\\",\\\"phase\\\":\\\"bad\\\",\\\"reasons\\\":[\\\"missing_scope\\\"]}\"}}",
    "{\"v\":{\"connector_oauth_failure\":\"{\\\"provider\\\":\\\"google\\\",\\\"phase\\\":\\\"initial\\\",\\\"reasons\\\":[]}\"}}",
    "{\"v\":{\"connector_oauth_failure\":\"{\\\"provider\\\":\\\"google\\\",\\\"phase\\\":\\\"initial\\\",\\\"reasons\\\":[\\\"bad_reason\\\"]}\"}}",
    "{\"v\":{\"connector_oauth_failure\":\"{\\\"provider\\\":\\\"google\\\",\\\"phase\\\":\\\"initial\\\",\\\"reasons\\\":[\\\"missing_scope\\\"],\\\"tokenType\\\":\\\"bad\\\",\\\"expiresIn\\\":\\\"valid\\\",\\\"refreshToken\\\":\\\"present\\\",\\\"grantedScopes\\\":1,\\\"missingRequired\\\":0,\\\"unexpectedCount\\\":0}\"}}",
    "{\"v\":{\"connector_oauth_failure\":\"{\\\"provider\\\":\\\"google\\\",\\\"phase\\\":\\\"initial\\\",\\\"reasons\\\":[\\\"missing_scope\\\"],\\\"tokenType\\\":\\\"bearer\\\",\\\"expiresIn\\\":\\\"valid\\\",\\\"refreshToken\\\":\\\"present\\\",\\\"grantedScopes\\\":99,\\\"missingRequired\\\":0,\\\"unexpectedCount\\\":0}\"}}",
    "{\"v\":{\"connector_oauth_failure\":\"{\\\"provider\\\":\\\"google\\\",\\\"phase\\\":\\\"initial\\\",\\\"reasons\\\":[\\\"unexpected_scope\\\"],\\\"tokenType\\\":\\\"bearer\\\",\\\"expiresIn\\\":\\\"valid\\\",\\\"refreshToken\\\":\\\"present\\\",\\\"grantedScopes\\\":1,\\\"missingRequired\\\":0,\\\"unexpectedCount\\\":1,\\\"unexpectedScopes\\\":[\\\"BAD!\\\"]}\"}}",
  ] {
    assert_eq(@doc_connectors.connector_oauth_failure_metadata_json(bad), "[]")
  }
}

///|
test "dingtalk_synchttp structured json and event parsing" {
  // Structured JSON happy paths (objects, arrays, escapes, surrogate pair, primitives, ints)
  let ok_json = @doc_connectors.dingtalk_structured_json_mbt(
    "{\"a\":1,\"b\":-42,\"c\":0,\"d\":true,\"e\":false,\"f\":null,\"g\":[],\"h\":{},\"s\":\"hi\\n\\t\\r\\b\\f\\/\\\\\\\"\\u0041\\ud83d\\ude00\"}",
  )
  assert_true(ok_json.contains("\"ok\":true"))

  // Structured JSON rejection paths
  for bad in [
    "",
    "{\"a\":1,\"a\":2}",
    "{\"a\":1,\"\\u0061\":2}",
    "{\"n\":9007199254740993}",
    "{\"a\":1.5}",
    "{\"a\":[1,]}",
    "{\"a\":\"\\ud800\"}",
    "{\"a\":\"\\udc00\"}",
    "{\"a\":\"\\ud800\\u0041\"}",
    "{\"a\":\"\\u0000\"}",
    "{\"a\":\"\\ufeff\"}",
    "{\"a\":\"\\x\"}",
    "{\"a\":\"\\u123g\"}",
    "{\"a\":\"unterminated",
    "{\"a\":\"\u{0001}\"}",
    "{\"a\":true} extra",
    "[[[[[[[[[1]]]]]]]]]",
    "{\"a\":}",
    "{\"a\" 1}",
    "[1 2]",
    "{\"a\":1 \"b\":2}",
  ] {
    let res = @doc_connectors.dingtalk_structured_json_mbt(bad)
    assert_true(res.contains("\"ok\":false"))
  }

  // Size bound > 64KB -> 413
  let sb = StringBuilder()
  sb.write_string("\"")
  for _i = 0; _i < 66000; _i = _i + 1 {
    sb.write_char('a')
  }
  sb.write_string("\"")
  let big = @doc_connectors.dingtalk_structured_json_mbt(sb.to_string())
  assert_true(big.contains("\"status\":413"))

  let now = 1756609200000.0
  let now_str = "1756609200000"
  let now_sec = "1756609200"

  // Invalid binding -> 503
  assert_true(
    @doc_connectors.parse_dingtalk_sync_http_json("{}", "bad", "dingDev123", now).contains(
      "\"status\":503",
    ),
  )

  // Ticket event (biz_type 2)
  let ticket_src = "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"id\":1,\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingDev123\",\"biz_id\":\"12345\",\"biz_type\":2,\"gmt_modified\":" +
    now_sec +
    ",\"biz_data\":\"{\\\"syncAction\\\":\\\"suite_ticket\\\",\\\"suiteTicket\\\":\\\"tk-abc\\\"}\"}]}"
  let ticket_res = @doc_connectors.parse_dingtalk_sync_http_json(
    ticket_src, "12345", "dingDev123", now,
  )
  assert_true(ticket_res.contains("\"kind\":\"ticket\""))
  assert_true(ticket_res.contains("\"ticket\":\"tk-abc\""))

  // Visibility scope update (biz_type 7)
  let vis_src = "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"id\":2,\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"biz_id\":\"999\",\"biz_type\":7,\"gmt_modified\":" +
    now_str +
    ",\"biz_data\":\"{\\\"syncAction\\\":\\\"org_micro_app_scope_update\\\",\\\"agentId\\\":55,\\\"eventId\\\":\\\"ev1\\\",\\\"syncSeq\\\":\\\"sq1\\\",\\\"userVisibleScopes\\\":\\\"[\\\\\\\"u1\\\\\\\"]\\\",\\\"deptVisibleScopes\\\":\\\"[\\\\\\\"10\\\\\\\"]\\\"}\"}]}"
  let vis_res = @doc_connectors.parse_dingtalk_sync_http_json(
    vis_src, "12345", "dingDev123", now,
  )
  assert_true(vis_res.contains("\"kind\":\"visibility\""))
  assert_true(vis_res.contains("\"appId\":999"))

  // Micro-app stop retirement (biz_type 7)
  let stop_src = "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"id\":3,\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"biz_id\":\"999\",\"biz_type\":7,\"gmt_modified\":" +
    now_str +
    ",\"biz_data\":\"{\\\"syncAction\\\":\\\"org_micro_app_stop\\\",\\\"agentId\\\":55}\"}]}"
  assert_true(
    @doc_connectors.parse_dingtalk_sync_http_json(
      stop_src, "12345", "dingDev123", now,
    ).contains("\"kind\":\"retirement\""),
  )

  // Suite auth retirement (biz_type 4)
  let suite_src = "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"id\":4,\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"biz_id\":\"12345\",\"biz_type\":4,\"gmt_modified\":" +
    now_str +
    ",\"biz_data\":\"{\\\"syncAction\\\":\\\"org_suite_auth\\\",\\\"auth_corp_info\\\":{\\\"corpid\\\":\\\"dingCorp1\\\"}}\"}]}"
  assert_true(
    @doc_connectors.parse_dingtalk_sync_http_json(
      suite_src, "12345", "dingDev123", now,
    ).contains("\"kind\":\"retirement\""),
  )

  // Membership change retirement (biz_type 13, MEDIUM)
  let mem_src = "{\"EventType\":\"SYNC_HTTP_PUSH_MEDIUM\",\"bizData\":[{\"id\":5,\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"biz_id\":\"member_1\",\"biz_type\":13,\"gmt_modified\":" +
    now_str +
    ",\"biz_data\":\"{\\\"syncAction\\\":\\\"user_leave_org\\\"}\"}]}"
  assert_true(
    @doc_connectors.parse_dingtalk_sync_http_json(
      mem_src, "12345", "dingDev123", now,
    ).contains("\"kind\":\"retirement\""),
  )

  // Unsupported biz_type -> 503
  let unsup_src = "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"id\":6,\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"biz_id\":\"12345\",\"biz_type\":99,\"gmt_modified\":" +
    now_str +
    ",\"biz_data\":\"{}\"}]}"
  assert_true(
    @doc_connectors.parse_dingtalk_sync_http_json(
      unsup_src, "12345", "dingDev123", now,
    ).contains("\"status\":503"),
  )

  // Duplicate row id, wrong subscribe_id, stale timestamp, mismatched corpid, @all member
  let dup_src = "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"id\":1,\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"biz_id\":\"12345\",\"biz_type\":4,\"gmt_modified\":" +
    now_str +
    ",\"biz_data\":\"{\\\"syncAction\\\":\\\"org_suite_auth\\\"}\"},{\"id\":1,\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"biz_id\":\"12345\",\"biz_type\":4,\"gmt_modified\":" +
    now_str +
    ",\"biz_data\":\"{\\\"syncAction\\\":\\\"org_suite_auth\\\"}\"}]}"
  assert_true(
    @doc_connectors.parse_dingtalk_sync_http_json(
      dup_src, "12345", "dingDev123", now,
    ).contains("\"status\":401"),
  )

  let stale_src = "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"id\":1,\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"biz_id\":\"12345\",\"biz_type\":4,\"gmt_modified\":1000000000,\"biz_data\":\"{\\\"syncAction\\\":\\\"org_suite_auth\\\"}\"}]}"
  assert_true(
    @doc_connectors.parse_dingtalk_sync_http_json(
      stale_src, "12345", "dingDev123", now,
    ).contains("\"status\":401"),
  )
}

///|
test "repl_statement target, modifier line, and statement parsing" {
  // Target parsing with account prefix, method, and URL-encoded query (including UTF-8 + plus)
  let t1 = @doc_connectors.parse_repl_target_json(
    "acct1:post:/v1/items?a=1+2&b=%E2%9C%93&c=%F0%9F%98%80&a=3&d=%C3%A9&bad=%ZZ",
    true,
  )
  assert_true(t1.contains("\"account\":\"acct1\""))
  assert_true(t1.contains("\"method\":\"POST\""))
  assert_true(t1.contains("\"resource\":\"/v1/items\""))
  assert_true(t1.contains("1 2"))

  // Unsupported HTTP method and forbidden query param
  assert_true(
    @doc_connectors.parse_repl_target_json("FOO:/v1", false).contains(
      "Unsupported HTTP method",
    ),
  )
  assert_true(
    @doc_connectors.parse_repl_target_json("/v1?__proto__=1", false).contains(
      "Invalid query parameter",
    ),
  )

  // Modifier lines
  assert_true(@doc_connectors.parse_modifier_line_json("").contains("\"present\":true"))
  assert_true(@doc_connectors.parse_modifier_line_json("{}").contains("\"present\":false"))
  assert_true(@doc_connectors.parse_modifier_line_json("hello").contains("\"present\":false"))
  let m1 = @doc_connectors.parse_modifier_line_json(
    "select=items.id intent=\"fix\\n\\t\\\"bug\\\"\" digest='abc'",
  )
  assert_true(m1.contains("\"present\":true"))
  assert_true(m1.contains("\"select\":\"items.id\""))
  assert_true(
    @doc_connectors.parse_modifier_line_json("__proto__=1").contains("Invalid modifier"),
  )
  assert_true(
    @doc_connectors.parse_modifier_line_json("a=1 a=2").contains("Duplicate modifier"),
  )
  assert_true(
    @doc_connectors.parse_modifier_line_json("a=\"unterminated").contains("Unterminated"),
  )
  assert_true(
    @doc_connectors.parse_modifier_line_json("a=\"x\"y").contains("Expected whitespace"),
  )

  // Full statement: JSON envelope
  let hex64 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  let env_text = "{\"path\":{\"id\":1},\"query\":{\"k\":\"v\"},\"body\":{\"title\":\"hi\"},\"variables\":{\"x\":2},\"operationName\":\"Op\",\"snapshot\":true,\"select\":\"id\",\"intent\":\"update\",\"digest\":\"" +
    hex64 +
    "\",\"custom\":\"ok\"}"
  let st1 = @doc_connectors.parse_repl_statement_json(
    "GET:/v1/items?a=1&a=2&a=3",
    env_text,
    false,
    false,
    "[\"custom\"]",
    true,
    true,
    false,
  )
  assert_true(st1.contains("\"ok\":true"))
  assert_true(st1.contains("\"custom\":\"ok\""))

  // GraphQL with divider and modifiers
  let gql_text = "select=data.id query.env=prod operationName=MyOp custom=val\nquery MyOp { viewer { id } }\n---\n{\"limit\":10}"
  let st2 = @doc_connectors.parse_repl_statement_json(
    "/graphql",
    gql_text,
    false,
    true,
    "[\"custom\"]",
    false,
    false,
    false,
  )
  assert_true(st2.contains("\"ok\":true"))
  assert_true(st2.contains("\"rawBodyText\""))
  assert_true(st2.contains("\"limit\":10"))

  // GraphQL envelope with string query
  let st_gql_env = @doc_connectors.parse_repl_statement_json(
    "/graphql",
    "{\"query\":\"{ viewer { id } }\"}",
    false,
    true,
    "[]",
    false,
    false,
    false,
  )
  assert_true(st_gql_env.contains("\"rawBodyText\":\"{ viewer { id } }\""))

  // Plain JSON body (not an envelope)
  let st3 = @doc_connectors.parse_repl_statement_json(
    "POST:/v1/items",
    "{\"name\":\"test\"}",
    false,
    false,
    "[]",
    false,
    false,
    false,
  )
  assert_true(st3.contains("\"name\":\"test\""))

  // Validation errors: secret key, missing intent/digest, bad digest, bad modifier, forbidden key, nesting depth
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "POST:/v1",
      "{\"api_key\":\"secret\"}",
      false,
      false,
      "[]",
      false,
      false,
      false,
    ).contains("Credentials and secret fields"),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "POST:/v1", "", false, false, "[]", true, false, false,
    ).contains("Include intent"),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "POST:/v1", "", false, false, "[]", false, true, false,
    ).contains("supply its digest"),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "POST:/v1", "digest=short", false, false, "[]", false, false, false,
    ).contains("64-character SHA-256"),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "POST:/v1", "unknown=1", false, false, "[]", false, false, false,
    ).contains("Unknown REPL modifier"),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "POST:/v1", "query.__proto__=1", false, false, "[]", false, false, false,
    ).contains("Invalid query modifier"),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "POST:/v1", "{\"__proto__\":1}", false, false, "[]", false, false, false,
    ).contains("Invalid object field"),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "POST:/v1", "{\"path\":1}", false, false, "[]", false, false, false,
    ).contains("path must be a JSON object"),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "POST:/v1", "{\"query\":1}", false, false, "[]", false, false, false,
    ).contains("query must be a JSON object"),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "POST:/v1", "{\"variables\":1}", false, false, "[]", false, false, false,
    ).contains("variables must be a JSON object"),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "POST:/v1", "{\"select\":\"   \"}", false, false, "[]", false, false, false,
    ).contains("select must be"),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "POST:/v1", "{\"intent\":\"\"}", false, false, "[]", false, false, false,
    ).contains("intent must be"),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "POST:/v1", "{\"operationName\":\"\"}", false, false, "[]", false, false, false,
    ).contains("operationName must be"),
  )
}

///|
test "sentry_event_metadata event, issue, and mechanism formatting" {
  let ev = "{\"v\":{\"dateCreated\":\"2026-08-31T10:00:00.123Z\",\"release\":{\"version\":\"1.2.3\"},\"tags\":[{\"key\":\"component\",\"value\":\"hub\"},{\"key\":\"environment\",\"value\":\"prod\"},{\"key\":\"operation\",\"value\":\"connector.oauth.callback\"},{\"key\":\"operation\",\"value\":\"GET /api/spaces/:id\"},{\"key\":\"operation\",\"value\":\"scheduled: Scheduled minute\"},{\"key\":\"operation\",\"value\":\"browser: click_send\"}],\"context\":{\"isMobileViewport\":true,\"view\":\"messages\",\"client\":\"web\",\"script\":\"/app/sp123/channels/ch456/chunk.js\",\"line\":42,\"column\":7,\"resourceTag\":\"SCRIPT\",\"boundary\":\"route\",\"buildCheck\":\"stale\",\"buildCheckStatus\":200,\"assetCheck\":\"bad_mime\",\"assetCheckStatus\":404,\"errorName\":\"TypeError\",\"causeName\":\"null\",\"hasError\":true,\"messageLen\":12,\"stackFrames\":3,\"digest\":\"diag_123\",\"componentTrail\":\"LiveBlockEditor/WorkspaceMessageRow\"},\"sdk\":{\"name\":\"sentry.js\",\"version\":\"8.0.0\"},\"contexts\":{\"browser\":{\"name\":\"Chrome\",\"version\":\"125.0\"},\"runtime\":{\"name\":\"Cloudflare Workers\"}}}}"
  let aux = "{\"safeHttpOps\":[\"GET /api/spaces/:id\"],\"defectActions\":{\"click_send\":\"Send message\"},\"preExtraLines\":[\"Pre line\"],\"postExtraLines\":[\"Post line\"],\"appleCommerce\":[{\"phase\":\"sync\",\"kind\":\"http\",\"status\":502,\"code\":\"bad_gw\",\"retryRecorded\":true}],\"cliRelease\":[{\"channel\":\"stable\",\"phase\":\"fetch\",\"attempt\":2,\"durationMs\":150,\"responseStatus\":503}],\"harnessWatch\":{\"phase\":\"poll\",\"durationMs\":99,\"responseStatus\":0,\"retryable\":true,\"overloaded\":false},\"scheduledMinute\":{\"phase\":\"tick\",\"durationMs\":45,\"responseStatus\":500,\"retryable\":false,\"overloaded\":true,\"remote\":true},\"dbFailures\":[{\"operation\":\"write\",\"shardId\":\"s0\",\"statement\":\"insert\",\"phase\":\"exec\",\"queryName\":\"q1\",\"code\":\"40001\",\"durationMs\":80,\"retryAfterMs\":250,\"driverReason\":\"deadlock\",\"session\":{\"wallMs\":90,\"queueMs\":5,\"checkoutMs\":3,\"beginMs\":2,\"sqlMs\":70,\"sqlMaxMs\":40,\"commitMs\":10,\"roundTrips\":4,\"queries\":3},\"lockWait\":{\"status\":\"blocked\",\"waiter\":{\"owner\":\"hub\",\"state\":\"active\",\"wait\":\"Lock\",\"ageMs\":50,\"queryName\":\"q1\",\"queryAgeMs\":30,\"stateAgeMs\":20},\"blockers\":[{\"owner\":\"worker\",\"state\":\"idle\",\"wait\":\"Client\",\"ageMs\":100}]}}]}"
  let res = @doc_connectors.sentry_event_metadata_json(ev, aux)
  assert_true(res.contains("Event time: 2026-08-31T10:00:00.123Z"))
  assert_true(res.contains("Release: 1.2.3"))
  assert_true(res.contains("Component: hub"))
  assert_true(res.contains("Environment: prod"))
  assert_true(res.contains("Capture operation: connector.oauth.callback"))
  assert_true(res.contains("Capture operation: GET /api/spaces/:id"))
  assert_true(res.contains("Scheduled task: Scheduled minute"))
  assert_true(res.contains("Capture boundary: browser defect endpoint"))
  assert_true(res.contains("Browser action: Send message"))
  assert_true(res.contains("Conversation push conditions: isMobileViewport=true"))
  assert_true(res.contains("Browser script: /app/*/channels/*/chunk.js:42:7"))
  assert_true(res.contains("Browser error facts: resourceTag=SCRIPT"))
  assert_true(res.contains("componentTrail=LiveBlockEditor/WorkspaceMessageRow"))
  assert_true(res.contains("Apple commerce watch failure: sync"))
  assert_true(res.contains("CLI release notice failure: stable"))
  assert_true(res.contains("Harness release watch failure: poll"))
  assert_true(res.contains("Scheduled minute failure: tick"))
  assert_true(res.contains("Database failure 1: write"))
  assert_true(res.contains("Database driver reason 1: deadlock"))
  assert_true(res.contains("Database session 1: wall=90 ms"))
  assert_true(res.contains("Database lock wait 1: blocked"))
  assert_true(res.contains("SDK: sentry.js 8.0.0"))
  assert_true(res.contains("browser: Chrome 125.0"))
  assert_true(res.contains("runtime: Cloudflare Workers"))

  // HTTP script via aux + app-shell redaction
  let ev_http = "{\"v\":{\"context\":{\"script\":\"https://app.xmatrix.test/app/sp1/channels/ch2/main.js\",\"line\":10}}}"
  let aux_http = "{\"resolvedHttpScript\":\"https://app.xmatrix.test/app/*/channels/*/main.js\"}"
  assert_true(
    @doc_connectors.sentry_event_metadata_json(ev_http, aux_http).contains(
      "Browser script: https://app.xmatrix.test/app/*/channels/*/main.js:10",
    ),
  )

  // Issue metadata
  let iss = @doc_connectors.sentry_issue_metadata_json(
    "{\"v\":{\"count\":\"42\",\"firstSeen\":\"2026-08-30T00:00:00Z\",\"lastSeen\":\"2026-08-31T00:00:00.5Z\"}}",
  )
  assert_true(iss.contains("Occurrences: 42"))
  assert_true(iss.contains("First seen: 2026-08-30T00:00:00Z"))
  let iss_num = @doc_connectors.sentry_issue_metadata_json("{\"v\":{\"count\":7,\"firstSeen\":\"2026-02-30T00:00:00Z\"}}")
  assert_true(iss_num.contains("Occurrences: 7"))
  assert_false(iss_num.contains("First seen"))

  // Exception mechanism
  let mech = @doc_connectors.sentry_exception_mechanism_str(
    "{\"v\":{\"mechanism\":{\"type\":\"generic\",\"handled\":false,\"synthetic\":true,\"data\":{\"stack_origin\":\"capture_boundary\"}}}}",
  )
  assert_eq(
    mech,
    "Mechanism: generic \u{00b7} handled=false \u{00b7} synthetic=true \u{00b7} stack=capture boundary (origin unavailable)",
  )
  assert_eq(@doc_connectors.sentry_exception_mechanism_str("{\"v\":{}}"), "")
}

///|
test "channel_document_history chronological projection and cap folding" {
  assert_eq(
    @doc_connectors.build_channel_document_history_json("[]", "{}"),
    "{\"headRevision\":0,\"revisions\":[],\"snapshots\":[]}",
  )

  let msgs = "[{\"messageId\":\"m1\",\"body\":\"Head v3\",\"sentAt\":\"2026-12-09T08:00:00.000Z\",\"editedAt\":\"2026-12-09T08:06:00.000Z\",\"from\":{\"kind\":\"user\",\"id\":\"u1\",\"name\":\"Daniel\"}},{\"messageId\":\"m2\",\"body\":\"Block two\",\"sentAt\":\"2026-12-09T08:02:00.000Z\",\"from\":{\"kind\":\"agent\",\"id\":\"a1\",\"name\":\"bot\",\"instanceId\":\"inst:1\"}}]"
  let revs = "{\"m1\":[{\"revision\":2,\"kind\":\"restore\",\"body\":\"Draft v2\",\"authors\":[{\"kind\":\"agent\",\"id\":\"a1\",\"label\":\"bot\"}],\"createdAt\":\"2026-12-09T08:04:00.000Z\"},{\"revision\":1,\"kind\":\"delete\",\"body\":\"Draft v1\",\"authors\":[],\"createdAt\":\"2026-12-09T08:00:00.000Z\"}]}"
  let hist = @doc_connectors.build_channel_document_history_json(msgs, revs)
  assert_true(hist.contains("\"headRevision\":4"))
  assert_true(hist.contains("\"kind\":\"purge\""))
  assert_true(hist.contains("\"kind\":\"restore\""))
  assert_true(hist.contains("Head v3\\n\\nBlock two"))

  // Cap folding > 100 mutations
  let rev_items : Array[String] = []
  for i = 1; i <= 105; i = i + 1 {
    rev_items.push(
      "{\"revision\":" +
      i.to_string() +
      ",\"kind\":\"edit\",\"body\":\"v" +
      i.to_string() +
      "\",\"authors\":[{\"kind\":\"user\",\"id\":\"u1\"}],\"createdAt\":\"2026-12-09T08:00:00.000Z\"}",
    )
  }
  let many_msgs = "[{\"messageId\":\"m1\",\"body\":\"v105\"}]"
  let many_revs = "{\"m1\":[" + rev_items.join(",") + "]}"
  let capped = @doc_connectors.build_channel_document_history_json(
    many_msgs, many_revs,
  )
  assert_true(capped.contains("\"headRevision\":100"))
}

///|
test "page_co_writer helpers, rate limiter, begin planner, and prompt builder" {
  // Local image detection
  assert_false(@doc_connectors.co_writer_is_local_image(""))
  assert_false(@doc_connectors.co_writer_is_local_image("#anchor"))
  assert_false(@doc_connectors.co_writer_is_local_image("//cdn.test/a.png"))
  assert_false(@doc_connectors.co_writer_is_local_image("https://cdn.test/a.png"))
  assert_false(@doc_connectors.co_writer_is_local_image("data:image/png;base64,AA=="))
  assert_true(@doc_connectors.co_writer_is_local_image("file:///tmp/a.png"))
  assert_true(@doc_connectors.co_writer_is_local_image("./img.png"))
  assert_true(@doc_connectors.co_writer_is_local_image("img.png"))

  // Shortened & occurrences
  assert_eq(@doc_connectors.co_writer_shortened("  hello\n\tworld  "), "hello world")
  let long_s = StringBuilder()
  for _i = 0; _i < 100; _i = _i + 1 {
    long_s.write_char('x')
  }
  let sh = @doc_connectors.co_writer_shortened(long_s.to_string())
  assert_eq(sh.length(), 81)
  assert_eq(@doc_connectors.co_writer_occurrences("ababa", "aba"), 1)
  assert_eq(@doc_connectors.co_writer_occurrences("abc", ""), 0)

  // Paced allowance (including astral emoji code point count)
  let al1 = @doc_connectors.co_writer_evaluate_paced_allowance(
    10.0, 1000.0, 1500.0, 20.0, 10.0, "hi\u{1F600}", 0, 0,
  )
  assert_true(al1.allowed)
  assert_eq(al1.nextReceived, 3)
  let al2 = @doc_connectors.co_writer_evaluate_paced_allowance(
    1.0, 1000.0, 1000.0, 20.0, 10.0, "12345", 0, 0,
  )
  assert_false(al2.allowed)
  assert_eq(al2.retryAfterMs, 400)

  // Replace markdown
  assert_eq(
    @doc_connectors.co_writer_replace_markdown("Hello world!", "world", "  there"),
    "Hello there!",
  )
  assert_eq(
    @doc_connectors.co_writer_replace_markdown("Hello", "missing", "x"),
    "Hello",
  )

  // Begin action planner
  let blocks : FixedArray[String] = ["Alpha beta", "Gamma alpha", "Delta"]
  let t_idx : FixedArray[Int] = [2]
  let t_names : FixedArray[String] = ["Alice"]
  assert_eq(
    @doc_connectors.co_writer_plan_begin_action("after", "nope", blocks, t_idx, t_names).status,
    "not_found",
  )
  assert_eq(
    @doc_connectors.co_writer_plan_begin_action("after", "lpha", blocks, t_idx, t_names).status,
    "ambiguous",
  )
  assert_eq(
    @doc_connectors.co_writer_plan_begin_action("note", "Delta", blocks, t_idx, t_names).status,
    "note",
  )
  let conflict = @doc_connectors.co_writer_plan_begin_action(
    "replace", "Delta", blocks, t_idx, t_names,
  )
  assert_eq(conflict.status, "typing_conflict")
  assert_true(conflict.message.contains("Alice"))
  let ok_begin = @doc_connectors.co_writer_plan_begin_action(
    "after", "Delta", blocks, t_idx, t_names,
  )
  assert_eq(ok_begin.status, "ok")
  assert_eq(ok_begin.blockIndex, 2)

  // Turn prompt builder: initial full, diff with removed+updated sections, nothing changed
  let p_first = @doc_connectors.co_writer_build_turn_prompt_json(
    "{\"refreshed\":false,\"readCount\":0,\"nowTrimmed\":\"# Title\",\"changedSections\":[],\"outcomes\":[],\"typing\":[]}",
  )
  assert_true(p_first.contains("You joined this page."))
  assert_true(p_first.contains("<<<PAGE"))
  assert_true(p_first.contains("Nobody is typing now."))

  let p_diff = @doc_connectors.co_writer_build_turn_prompt_json(
    "{\"refreshed\":false,\"readCount\":2,\"nowTrimmed\":\"# Title\",\"changedSections\":[{\"id\":\"\",\"removed\":false,\"bodyTrimmed\":\"Top\"},{\"id\":\"s1\",\"removed\":true,\"title\":\"Old\"}],\"outcomes\":[\"Done.\"],\"typing\":[\"Bob in \\\"Top\\\"\"]}",
  )
  assert_true(p_diff.contains("<<<SECTION (top of the page)"))
  assert_true(p_diff.contains("- Removed: the section \"Old\"."))
  assert_true(p_diff.contains("Typing now: Bob"))

  let p_none = @doc_connectors.co_writer_build_turn_prompt_json(
    "{\"refreshed\":false,\"readCount\":3,\"nowTrimmed\":\"# Title\",\"changedSections\":[],\"outcomes\":[],\"typing\":[]}",
  )
  assert_true(p_none.contains("Nothing changed in the text"))

  // Messages
  assert_true(@doc_connectors.co_writer_refusal_message(true).contains("still writing"))
  assert_true(@doc_connectors.co_writer_refusal_message(false).contains("page edit"))
  assert_true(
    @doc_connectors.co_writer_action_outcome_message("after", 2, "hello").contains(
      "2 block(s)",
    ),
  )
  assert_true(
    @doc_connectors.co_writer_action_outcome_message("after", 0, "hello").contains(
      "nothing",
    ),
  )
  assert_true(
    @doc_connectors.co_writer_action_outcome_message("replace", 1, "hello").contains(
      "You replaced",
    ),
  )
}

///|
test "deep branch coverage: admin, oauth, dingtalk, repl, sentry, history, co_writer, utils" {
  // --- admin_overview_merge remaining branches ---
  let tie_part = "{\"totals\":{\"spaces\":1},\"spaces\":[],\"users\":[{\"userId\":\"u-b\",\"spaces\":1,\"ownedSpaces\":0,\"agentRegistrations\":0,\"machines\":0,\"messages\":0,\"firstSeenAt\":\"2026-08-30\"},{\"userId\":\"u-a\",\"spaces\":1,\"ownedSpaces\":0,\"agentRegistrations\":0,\"machines\":0,\"messages\":0,\"firstSeenAt\":\"2026-08-30\"},{\"userId\":\"u-b\",\"spaces\":0,\"ownedSpaces\":0,\"agentRegistrations\":0,\"machines\":0,\"messages\":0}],\"activity\":[],\"storage\":[{\"category\":\"z\",\"rows\":1,\"logicalBytes\":10,\"updatedAt\":\"2026-08-30\"},{\"category\":\"a\",\"rows\":1,\"logicalBytes\":10,\"updatedAt\":\"2026-08-30\"}]}"
  let tie_merged = @doc_connectors.merge_admin_overview_partitions_json(
    "2026-08-31T00:00:00Z", 10, 10, 7, "[" + tie_part + ",123]",
  )
  assert_true(tie_merged.contains("\"u-a\""))
  assert_true(
    @doc_connectors.merge_admin_overview_partitions_json(
      "2026-08-31T00:00:00Z", -1, -1, 7, "bad",
    ).contains("\"spaces\":[]"),
  )
  let wa_weird = @doc_connectors.with_active_users_json(
    "{\"activity\":[{\"date\":\"2026-08-30\"},123],\"users\":[123]}",
    "[]",
  )
  assert_true(wa_weird.contains("\"activeUsers\":0"))
  let ws_weird = @doc_connectors.with_signups_json(
    "{\"userAccess\":true,\"truncated\":{\"users\":false},\"activity\":[{\"date\":\"2026-08-30\"},123]}",
  )
  assert_true(ws_weird.contains("\"signups\":0"))
  let ws_no_act = @doc_connectors.with_signups_json("{\"userAccess\":true}")
  assert_eq(ws_no_act, "{\"userAccess\":true}")

  // --- oauth_grant_failure remaining branches ---
  assert_true(
    @doc_connectors.diagnose_google_grant_validation_json(
      "", true, "openid", "bad-json", "bad", "bad",
    ).contains("\"providerId\":\"unknown\""),
  )
  assert_true(
    @doc_connectors.diagnose_google_grant_validation_json(
      "google",
      true,
      "openid",
      "{\"v\":{\"expires_in\":\"notnum\",\"token_type\":\"Bearer\",\"refresh_token\":\"r\",\"scope\":\"https://www.googleapis.com/auth/BAD!\"}}",
      "[]",
      "[]",
    ).contains("\"invalid_expires_in\""),
  )
  assert_true(
    @doc_connectors.diagnose_google_grant_validation_json(
      "google",
      false,
      "openid",
      "{\"v\":{\"expires_in\":false,\"token_type\":\"Bearer\"}}",
      "[]",
      "[]",
    ).contains("\"non_positive\""),
  )
  assert_true(
    @doc_connectors.diagnose_google_grant_validation_json(
      "google",
      false,
      "openid",
      "{\"v\":{\"expires_in\":{},\"token_type\":\"Bearer\"}}",
      "[]",
      "[]",
    ).contains("\"invalid_expires_in\""),
  )
  assert_eq(
    @doc_connectors.build_oauth_diagnostic_payload_json("google", true, "bad"),
    "{\"provider\":\"google\"}",
  )
  for bad_meta in [
    "bad",
    "{\"v\":{\"connector_oauth_failure\":\"\"}}",
    "{\"v\":{\"connector_oauth_failure\":\"{}\"}}",
    "{\"v\":{\"connector_oauth_failure\":\"{\\\"provider\\\":\\\"google\\\",\\\"phase\\\":\\\"initial\\\",\\\"reasons\\\":[123]}\"}}",
    "{\"v\":{\"connector_oauth_failure\":\"{\\\"provider\\\":\\\"google\\\",\\\"phase\\\":\\\"initial\\\",\\\"reasons\\\":[\\\"missing_scope\\\"],\\\"tokenType\\\":\\\"bearer\\\",\\\"expiresIn\\\":\\\"bad\\\",\\\"refreshToken\\\":\\\"present\\\",\\\"grantedScopes\\\":0,\\\"missingRequired\\\":0,\\\"unexpectedCount\\\":0}\"}}",
    "{\"v\":{\"connector_oauth_failure\":\"{\\\"provider\\\":\\\"google\\\",\\\"phase\\\":\\\"initial\\\",\\\"reasons\\\":[\\\"missing_scope\\\"],\\\"tokenType\\\":\\\"bearer\\\",\\\"expiresIn\\\":\\\"valid\\\",\\\"refreshToken\\\":\\\"bad\\\",\\\"grantedScopes\\\":0,\\\"missingRequired\\\":0,\\\"unexpectedCount\\\":0}\"}}",
    "{\"v\":{\"connector_oauth_failure\":\"{\\\"provider\\\":\\\"google\\\",\\\"phase\\\":\\\"initial\\\",\\\"reasons\\\":[\\\"missing_scope\\\"],\\\"tokenType\\\":\\\"bearer\\\",\\\"expiresIn\\\":\\\"valid\\\",\\\"refreshToken\\\":\\\"present\\\",\\\"grantedScopes\\\":0,\\\"missingRequired\\\":0,\\\"unexpectedCount\\\":0,\\\"unexpectedScopes\\\":[]}\"}}",
    "{\"v\":{\"connector_oauth_failure\":\"{\\\"provider\\\":\\\"google\\\",\\\"phase\\\":\\\"initial\\\",\\\"reasons\\\":[\\\"missing_scope\\\"],\\\"tokenType\\\":\\\"bearer\\\",\\\"expiresIn\\\":\\\"valid\\\",\\\"refreshToken\\\":\\\"present\\\",\\\"grantedScopes\\\":0,\\\"missingRequired\\\":0,\\\"unexpectedCount\\\":0,\\\"unexpectedScopes\\\":[123]}\"}}",
    "{\"v\":{\"connector_oauth_failure\":\"{\\\"provider\\\":\\\"google\\\",\\\"phase\\\":\\\"initial\\\",\\\"reasons\\\":[\\\"missing_scope\\\"],\\\"tokenType\\\":\\\"bearer\\\",\\\"expiresIn\\\":\\\"valid\\\",\\\"refreshToken\\\":\\\"present\\\",\\\"grantedScopes\\\":0,\\\"missingRequired\\\":0,\\\"unexpectedCount\\\":0,\\\"unexpectedScopes\\\":\\\"notarr\\\"}\"}}",
  ] {
    assert_eq(@doc_connectors.connector_oauth_failure_metadata_json(bad_meta), "[]")
  }

  // --- dingtalk_synchttp & utils UTF-8 byte length remaining branches ---
  // UTF-8 2-byte, 3-byte, 4-byte chars inside structured JSON
  assert_true(
    @doc_connectors.dingtalk_structured_json_mbt("{\"u\":\"\u{00E9}\u{4E2D}\u{1F600}\"}").contains(
      "\"ok\":true",
    ),
  )
  // Edge syntax errors in dingtalk structured JSON
  for bad_dt in [
    "{\"a\":\"\\u12\"}",
    "{\"a\":1,}",
    "{\"a\":1",
    "[1",
    "-",
    "-a",
    "\"\\",
    "{1:2}",
  ] {
    assert_true(
      @doc_connectors.dingtalk_structured_json_mbt(bad_dt).contains("\"ok\":false"),
    )
  }
  // 65 fields object exceeds 64-field cap
  let obj65 = StringBuilder()
  obj65.write_string("{")
  for i = 0; i < 65; i = i + 1 {
    if i > 0 { obj65.write_string(",") }
    obj65.write_string("\"k" + i.to_string() + "\":1")
  }
  obj65.write_string("}")
  assert_true(
    @doc_connectors.dingtalk_structured_json_mbt(obj65.to_string()).contains(
      "\"status\":401",
    ),
  )
  // 1001-element array exceeds 1000-entry cap
  let arr1001 = StringBuilder()
  arr1001.write_string("[")
  for i = 0; i < 1001; i = i + 1 {
    if i > 0 { arr1001.write_string(",") }
    arr1001.write_string("1")
  }
  arr1001.write_string("]")
  assert_true(
    @doc_connectors.dingtalk_structured_json_mbt(arr1001.to_string()).contains(
      "\"status\":401",
    ),
  )

  let now = 1756609200000.0
  let now_str = "1756609200000"
  // Invalid developerCorpId
  assert_true(
    @doc_connectors.parse_dingtalk_sync_http_json("{}", "12345", "bad!", now).contains(
      "\"status\":503",
    ),
  )
  assert_true(
    @doc_connectors.parse_dingtalk_sync_http_json("{}", "12345", "ding$$$", now).contains(
      "\"status\":503",
    ),
  )
  // Wrapper failures
  for bad_wrap in [
    "[]",
    "not-json",
    "{\"EventType\":\"BAD\",\"bizData\":[]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[],\"extra\":1}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":1}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[123]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\"}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":0}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_data\":\"{}\",\"gmt_modified\":null}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_data\":\"{}\",\"gmt_modified\":true}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_data\":\"{}\",\"gmt_modified\":false}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_data\":\"{}\",\"gmt_modified\":{}}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_data\":\"{}\",\"gmt_modified\":\"123456789a\"}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_data\":\"bad-json\",\"gmt_modified\":" + now_str + "}]}",
    // Ticket failures (wrong corp, bad ticket, extra key)
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingOther\",\"id\":1,\"biz_id\":\"12345\",\"biz_type\":2,\"biz_data\":\"{\\\"syncAction\\\":\\\"suite_ticket\\\",\\\"suiteTicket\\\":\\\"tk\\\"}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingDev123\",\"id\":1,\"biz_id\":\"12345\",\"biz_type\":2,\"biz_data\":\"{\\\"syncAction\\\":\\\"suite_ticket\\\",\\\"suiteTicket\\\":\\\"bad space\\\"}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingDev123\",\"id\":1,\"biz_id\":\"12345\",\"biz_type\":2,\"biz_data\":\"{\\\"syncAction\\\":\\\"suite_ticket\\\",\\\"suiteTicket\\\":\\\"tk\\\",\\\"x\\\":1}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingDev123\",\"id\":1,\"biz_id\":\"12345\",\"biz_type\":2,\"biz_data\":\"{\\\"syncAction\\\":\\\"suite_ticket\\\"}\",\"gmt_modified\":" + now_str + "}]}",
    // Biz type 7 failures
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"bad\",\"biz_type\":7,\"biz_data\":\"{\\\"syncAction\\\":\\\"org_micro_app_stop\\\",\\\"agentId\\\":1}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"99\",\"biz_type\":7,\"biz_data\":\"{\\\"syncAction\\\":\\\"org_micro_app_stop\\\",\\\"agentId\\\":0}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"99\",\"biz_type\":7,\"biz_data\":\"{\\\"syncAction\\\":\\\"unknown\\\"}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"bad\",\"biz_type\":7,\"biz_data\":\"{\\\"syncAction\\\":\\\"org_micro_app_scope_update\\\"}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"99\",\"biz_type\":7,\"biz_data\":\"{\\\"syncAction\\\":\\\"org_micro_app_scope_update\\\",\\\"agentId\\\":0}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"99\",\"biz_type\":7,\"biz_data\":\"{\\\"syncAction\\\":\\\"org_micro_app_scope_update\\\",\\\"agentId\\\":1,\\\"eventId\\\":\\\"\\\"}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"99\",\"biz_type\":7,\"biz_data\":\"{\\\"syncAction\\\":\\\"org_micro_app_scope_update\\\",\\\"agentId\\\":1,\\\"eventId\\\":\\\"e1\\\",\\\"syncSeq\\\":\\\"\\\"}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"99\",\"biz_type\":7,\"biz_data\":\"{\\\"syncAction\\\":\\\"org_micro_app_scope_update\\\",\\\"agentId\\\":1,\\\"eventId\\\":\\\"e1\\\",\\\"syncSeq\\\":\\\"s1\\\",\\\"userVisibleScopes\\\":1}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"99\",\"biz_type\":7,\"biz_data\":\"{\\\"syncAction\\\":\\\"org_micro_app_scope_update\\\",\\\"agentId\\\":1,\\\"eventId\\\":\\\"e1\\\",\\\"syncSeq\\\":\\\"s1\\\",\\\"userVisibleScopes\\\":\\\"{}\\\"}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"99\",\"biz_type\":7,\"biz_data\":\"{\\\"syncAction\\\":\\\"org_micro_app_scope_update\\\",\\\"agentId\\\":1,\\\"eventId\\\":\\\"e1\\\",\\\"syncSeq\\\":\\\"s1\\\",\\\"userVisibleScopes\\\":\\\"bad\\\"}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"99\",\"biz_type\":7,\"biz_data\":\"{\\\"syncAction\\\":\\\"org_micro_app_scope_update\\\",\\\"agentId\\\":1,\\\"eventId\\\":\\\"e1\\\",\\\"syncSeq\\\":\\\"s1\\\",\\\"userVisibleScopes\\\":\\\"[1]\\\"}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"99\",\"biz_type\":7,\"biz_data\":\"{\\\"syncAction\\\":\\\"org_micro_app_scope_update\\\",\\\"agentId\\\":1,\\\"eventId\\\":\\\"e1\\\",\\\"syncSeq\\\":\\\"s1\\\",\\\"userVisibleScopes\\\":\\\"[\\\\\\\"@all\\\\\\\"]\\\"}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"99\",\"biz_type\":7,\"biz_data\":\"{\\\"syncAction\\\":\\\"org_micro_app_scope_update\\\",\\\"agentId\\\":1,\\\"eventId\\\":\\\"e1\\\",\\\"syncSeq\\\":\\\"s1\\\",\\\"userVisibleScopes\\\":\\\"[\\\\\\\"u1\\\\\\\"]\\\",\\\"deptVisibleScopes\\\":\\\"[\\\\\\\"0bad\\\\\\\"]\\\"}\",\"gmt_modified\":" + now_str + "}]}",
    // Biz type 4 & 13 failures
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"12345\",\"biz_type\":4,\"biz_data\":\"{\\\"syncAction\\\":\\\"org_suite_auth\\\",\\\"auth_corp_info\\\":{\\\"corpid\\\":\\\"dingOther\\\"}}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"12345\",\"biz_type\":4,\"biz_data\":\"{\\\"syncAction\\\":\\\"org_suite_auth\\\",\\\"auth_corp_info\\\":{\\\"corpid\\\":1}}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_HIGH\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"12345\",\"biz_type\":4,\"biz_data\":\"{\\\"syncAction\\\":\\\"bad\\\"}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_MEDIUM\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"@ALL\",\"biz_type\":13,\"biz_data\":\"{\\\"syncAction\\\":\\\"user_leave_org\\\"}\",\"gmt_modified\":" + now_str + "}]}",
    "{\"EventType\":\"SYNC_HTTP_PUSH_MEDIUM\",\"bizData\":[{\"subscribe_id\":\"12345_0\",\"corp_id\":\"dingCorp1\",\"id\":1,\"biz_id\":\"bad!member\",\"biz_type\":13,\"biz_data\":\"{\\\"syncAction\\\":\\\"user_leave_org\\\"}\",\"gmt_modified\":" + now_str + "}]}",
  ] {
    assert_true(
      @doc_connectors.parse_dingtalk_sync_http_json(
        bad_wrap, "12345", "dingDev123", now,
      ).contains("\"ok\":false"),
    )
  }

  // --- repl_statement remaining branches ---
  // > 32000 chars
  let big_repl = StringBuilder()
  for _i = 0; _i < 32005; _i = _i + 1 {
    big_repl.write_char('a')
  }
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "/v1", big_repl.to_string(), false, false, "[]", false, false, false,
    ).contains("exceeds 32000"),
  )
  // Deeply nested JSON (>24)
  let deep = StringBuilder()
  for _i = 0; _i < 27; _i = _i + 1 { deep.write_string("[") }
  deep.write_string("1")
  for _i = 0; _i < 27; _i = _i + 1 { deep.write_string("]") }
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "/v1", deep.to_string(), false, false, "[]", false, false, false,
    ).contains("too deeply nested"),
  )
  // Forbidden key inside nested array & object, secret inside nested array
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "/v1", "[{\"a\":{\"__proto__\":1}}]", false, false, "[]", false, false, false,
    ).contains("Invalid object field"),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "/v1", "[{\"nested\":{\"access_token\":\"x\"}}]", false, false, "[]", false, false, false,
    ).contains("Credentials and secret fields"),
  )
  // Invalid UTF-8 sequences in query string (%41 ASCII, overlong %C0%AF, surrogate %ED%A0%80, >10FFFF %F4%90%80%80, stray %80)
  let t_utf = @doc_connectors.parse_repl_target_json(
    "/v1?k=%41%C0%AF%ED%A0%80%F4%90%80%80%80", false,
  )
  assert_true(t_utf.contains("\"ok\":true"))
  // Bad target in parseReplStatement
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "BADMETHOD:/v1", "", false, false, "[]", false, false, false,
    ).contains("Unsupported HTTP method"),
  )
  // CRLF GraphQL divider + non-object vars + bad JSON body + non-string envelope fields
  let gql_crlf = "intent=go\nquery { a }\r\n---\r\n{\"x\":1}"
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "/gql", gql_crlf, false, true, "[]", false, false, false,
    ).contains("\"intent\":\"go\""),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "/gql", "query { a }\n---\n[1]", false, true, "[]", false, false, false,
    ).contains("must be a JSON object"),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "/v1", "not-json", false, false, "[]", false, false, false,
    ).contains("must be valid JSON"),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "/v1", "{\"query\":\"str\"}", false, false, "[]", false, false, false,
    ).contains("query must be a JSON object"),
  )
  assert_true(
    @doc_connectors.parse_repl_statement_json(
      "/gql", "{\"query\":123}", false, true, "[]", false, false, false,
    ).contains("query must be a GraphQL string"),
  )
  for bad_field in [
    "{\"select\":123}",
    "{\"intent\":123}",
    "{\"digest\":123}",
    "{\"digest\":\"zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz\"}",
    "{\"operationName\":123}",
  ] {
    assert_true(
      @doc_connectors.parse_repl_statement_json(
        "/v1", bad_field, false, false, "[]", false, false, false,
      ).contains("\"ok\":false"),
    )
  }

  // --- sentry_event_metadata remaining branches ---
  let ev_bad = "{\"v\":{\"dateCreated\":\"2026-04-30T10:00:00.badZ\",\"release\":\"bad release!\",\"tags\":[123,{\"key\":\"environment\",\"value\":\"\"},{\"key\":\"component\",\"value\":\"other\"},{\"key\":\"operation\",\"value\":\"scheduled: unknown\"}],\"context\":{\"script\":\"//evil.com/a.js\",\"resourceTag\":\"bad\",\"errorName\":\"123bad\",\"causeName\":\"bad!\",\"digest\":\"!bad\",\"hasError\":false},\"sdk\":{\"name\":\"bad!\",\"version\":\"bad!\"},\"contexts\":{\"browser\":{\"name\":\"bad!name!\"},\"runtime\":{\"name\":\"Node\",\"version\":\"bad!\"}}}}"
  let aux_db_empty = "{\"dbFailures\":[{\"operation\":\"read\",\"shardId\":\"s0\",\"statement\":\"sel\",\"phase\":\"p\",\"queryName\":\"q\",\"code\":\"c\",\"durationMs\":5,\"queryWait\":{\"status\":\"ok\",\"waiter\":{\"owner\":\"o\",\"state\":\"s\",\"wait\":\"w\",\"ageMs\":1},\"blockers\":[]}}]}"
  let s_res = @doc_connectors.sentry_event_metadata_json(ev_bad, aux_db_empty)
  assert_true(s_res.contains("Database read wait 1: ok"))
  assert_true(s_res.contains("blockers=none"))
  assert_true(s_res.contains("runtime: Node"))
  assert_false(s_res.contains("Browser script"))
  // Valid 30-day month timestamp & invalid timestamp variants
  let ev_dates = "{\"v\":{\"dateCreated\":\"2026-04-30T10:00:00Z\",\"context\":{\"script\":\"/bad\\tchar\",\"resourceTag\":\"A!\",\"errorName\":\"\",\"digest\":\"\"}}}"
  assert_true(
    @doc_connectors.sentry_event_metadata_json(ev_dates, "{}").contains(
      "Event time: 2026-04-30T10:00:00Z",
    ),
  )
  assert_false(
    @doc_connectors.sentry_event_metadata_json(
      "{\"v\":{\"dateCreated\":\"2026-04-30T10:00:00.Z\"}}",
      "{}",
    ).contains("Event time"),
  )
  assert_false(
    @doc_connectors.sentry_event_metadata_json(
      "{\"v\":{\"dateCreated\":\"2026-04-30T10:00:00X\"}}",
      "{}",
    ).contains("Event time"),
  )
  assert_false(
    @doc_connectors.sentry_event_metadata_json(
      "{\"v\":{\"dateCreated\":\"2026-04-30T10:00:00!\"}}",
      "{}",
    ).contains("Event time"),
  )
  // Valid mechanism with handled=true, synthetic=false
  assert_true(
    @doc_connectors.sentry_exception_mechanism_str(
      "{\"v\":{\"mechanism\":{\"type\":\"onerror\",\"handled\":true,\"synthetic\":false}}}",
    ).contains("handled=true"),
  )
  assert_eq(@doc_connectors.sentry_exception_mechanism_str("bad"), "")

  // --- channel_document_history remaining branches ---
  assert_true(
    @doc_connectors.build_channel_document_history_json(
      "[{\"messageId\":\"m1\",\"body\":\"b1\"},123]",
      "{\"m1\":[{\"revision\":1,\"kind\":\"edit\",\"body\":\"b1\",\"createdAt\":\"2026-08-30T00:00:00-05:00\"}]}",
    ).contains("\"headRevision\":1"),
  )
  assert_eq(
    @doc_connectors.build_channel_document_history_json("bad", "bad"),
    "{\"headRevision\":0,\"revisions\":[],\"snapshots\":[]}",
  )

  // --- page_co_writer remaining branch ---
  assert_eq(@doc_connectors.co_writer_build_turn_prompt_json("bad"), "")

  // --- doc_connectors_utils ISO datetime edge cases via with_signups_json ---
  let iso_edges = "{\"userAccess\":true,\"truncated\":{\"users\":false},\"activity\":[{\"date\":\"2026-08-30\"}],\"users\":[{\"userId\":\"1\",\"registeredAt\":\"2026-13-01\"},{\"userId\":\"2\",\"registeredAt\":\"2026-xx-01\"},{\"userId\":\"3\",\"registeredAt\":\"2026-08-30T24:00:01Z\"},{\"userId\":\"4\",\"registeredAt\":\"2026-08-30T24:00:00.1Z\"},{\"userId\":\"5\",\"registeredAt\":\"2026-08-30T10:00:00.Z\"},{\"userId\":\"6\",\"registeredAt\":\"2026-08-30T10:00:00+25:00\"},{\"userId\":\"7\",\"registeredAt\":\"2026-08-30T10:00:00+xx:00\"},{\"userId\":\"8\",\"registeredAt\":\"2026-08-30T10:00:00Q\"},{\"userId\":\"9\",\"registeredAt\":\"2026-xx-30T10:00:00Z\"}]}"
  assert_true(@doc_connectors.with_signups_json(iso_edges).contains("\"signups\":0"))
}
