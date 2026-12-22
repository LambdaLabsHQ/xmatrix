///|
/// White-box tests for `shared.mbt`, `app_connectors.mbt`,
/// `collaborators_reconcile.mbt`, `document_transactions.mbt`, and `launch_dispatch.mbt`.

///|
test "shared helpers cover utf8, uri encoding, iso timestamps, and string utilities" {
  assert_eq(sub_str("abc", -1, 2), "ab")
  assert_eq(sub_str("abc", 5, 10), "")
  assert_eq(sub_str("abc", 0, 3), "abc")
  assert_eq(js_trim(" \t\n\u00A0\u2000\u3000\uFEFFhi\r\u2028 "), "hi")
  assert_eq(js_trim_end("hi  \t"), "hi")
  assert_eq(to_ascii_lower("abc"), "abc")
  assert_eq(to_ascii_lower("AbC-1"), "abc-1")
  assert_eq(starts_with_str("ab", "abc"), false)
  assert_eq(ends_with_str("ab", "abc"), false)
  assert_eq(index_of_str_from("abc", "", -2), 0)
  assert_eq(index_of_str_from("abc", "", 9), 3)
  assert_eq(index_of_str_from("abc", "abcd", 0), -1)
  assert_eq(replace_all_str("abc", "", "x"), "abc")
  assert_eq(replace_all_str("abc", "z", "x"), "abc")
  assert_eq(replace_all_str("a-b-c", "-", "_"), "a_b_c")
  assert_eq(join_strings([], ","), "")
  assert_eq(join_strings(["x"], ","), "x")
  assert_eq(join_strings(["x", "y"], ","), "x,y")
  assert_eq(parse_pos_int_str("01"), None)
  assert_eq(parse_pos_int_str("1a"), None)
  assert_eq(parse_pos_int_str("999999999999"), None)
  assert_eq(parse_pos_int_str("42"), Some(42))
  assert_eq(parse_safe_pos_int_double("0"), None)
  assert_eq(parse_safe_pos_int_double("1x"), None)
  assert_eq(parse_safe_pos_int_double("9007199254740999"), None)
  assert_eq(parse_safe_pos_int_double("9007199254740991"), Some(9007199254740991.0))

  // UTF-8 byte lengths: ASCII (1), 2-byte é (2), 3-byte 中 (3), 4-byte 😀 (4), lone surrogate (3)
  assert_eq(utf8_byte_length("aé中😀"), 10)
  let lone_hi = String::from_array([Int::unsafe_to_char(0xD800)])
  assert_eq(utf8_byte_length(lone_hi), 3)
  assert_eq(utf8_byte_length(lone_hi + "a"), 4)

  // URI encoding across all byte classes
  assert_eq(encode_uri_component("a-_.!~*'()"), "a-_.!~*'()")
  assert_eq(encode_uri_component(" /é中😀" + lone_hi + lone_hi + "a"), "%20%2F%C3%A9%E4%B8%AD%F0%9F%98%80%EF%BF%BD%EF%BF%BDa")

  // ISO-8601 parsing & UTC formatting
  assert_eq(parse_iso_ms("bad"), None)
  assert_eq(parse_iso_ms("2026/01/01"), None)
  assert_eq(parse_iso_ms("2026-13-01"), None)
  assert_eq(parse_iso_ms("2026-01-01"), Some(1767225600000.0))
  assert_eq(parse_iso_ms("2026-01-01X00:00Z"), None)
  assert_eq(parse_iso_ms("2026-01-01T12"), None)
  assert_eq(parse_iso_ms("2026-01-01Taa:00Z"), None)
  assert_eq(parse_iso_ms("2026-01-01T12:34:aaZ"), None)
  assert_eq(parse_iso_ms("2026-01-01T12:34:56.Z"), None)
  assert_eq(parse_iso_ms("2026-01-01T12:34:56.789Z") is Some(_), true)
  assert_eq(parse_iso_ms("2026-01-01T12:34:56.789ZZ"), None)
  assert_eq(parse_iso_ms("2026-01-01T12:34+02:00") is Some(_), true)
  assert_eq(parse_iso_ms("2026-01-01T12:34-0200") is Some(_), true)
  assert_eq(parse_iso_ms("2026-01-01T12:34+bad"), None)
  assert_eq(parse_iso_ms("2026-01-01T12:34+aa:00"), None)
  assert_eq(parse_iso_ms("2026-01-01T12:34-aabb"), None)
  assert_eq(parse_iso_ms("2026-01-01T12:34Q"), None)
  assert_eq(format_utc_yyyy_mm_dd_hh_mm(1767270840000.0), "2026-01-01 12:34")
  assert_eq(format_utc_yyyy_mm_dd_hh_mm(-1000.0), "1969-12-31 23:59")
  assert_eq(format_utc_yyyy_mm_dd_hh_mm(-62100000000000.0).length() >= 16, true)
  assert_eq(js_str_cmp("a", "ab"), -1)
  assert_eq(js_str_cmp("ab", "a"), 1)
  assert_eq(js_str_cmp("a", "a"), 0)
  assert_eq(ascii_case_cmp("a", "A") != 0, true)
  assert_eq(parse_json_obj_opt("not-json") is None, true)
  assert_eq(j_read_str_array(parse_json_opt("[1,\"a\"]")).length(), 1)
}

///|
test "app_connectors action planner covers all github actions and failure paths" {
  // Invalid/planned/unsupported
  assert_eq(plan_github_connector_action_json("bad").contains("unsupported_provider"), true)
  assert_eq(plan_github_connector_action_json("{\"hasProvider\":false}").contains("unsupported_provider"), true)
  assert_eq(plan_github_connector_action_json("{\"hasProvider\":true,\"providerStatus\":\"planned\"}").contains("planned_connector"), true)
  assert_eq(plan_github_connector_action_json("{\"hasProvider\":true,\"providerStatus\":\"available\",\"providerId\":\"slack\",\"appId\":\"slack\"}").contains("unsupported_action"), true)

  let conn = "{\"metadata\":{\"repository\":\"org/repo\",\"actionsWorkflowIds\":[\"ci.yml\",\"123\",\"bad!\"]}}"
  let make_in = fn(act : String, body : String) -> String {
    "{\"hasProvider\":true,\"providerStatus\":\"available\",\"providerId\":\"github\",\"appId\":\"github\",\"actionId\":\"" +
    act + "\",\"messageBody\":" + Json::string(body).stringify() + ",\"connection\":" + conn + "}"
  }

  // create_issue
  assert_eq(plan_github_connector_action_json(make_in("create_issue", "@github:create_issue:myrepo Bug title\r\nDetails\r\nLine2")).contains("\"kind\":\"create_issue\""), true)
  assert_eq(plan_github_connector_action_json(make_in("create_issue", "@github:create_issue OnlyTitle")).contains("\"title\":\"OnlyTitle\""), true)
  assert_eq(plan_github_connector_action_json(make_in("create_issue", "no mention")).contains("missing_github_issue_title"), true)
  assert_eq(plan_github_connector_action_json("{\"hasProvider\":true,\"providerStatus\":\"available\",\"providerId\":\"github\",\"appId\":\"github\",\"actionId\":\"create_issue\",\"messageBody\":\"@github:create_issue Title\",\"connection\":{}}").contains("missing_github_repository"), true)

  // rerun_failed_jobs
  assert_eq(plan_github_connector_action_json(make_in("rerun_failed_jobs", "@github:rerun_failed_jobs:org/repo:999")).contains("\"runId\":999"), true)
  assert_eq(plan_github_connector_action_json(make_in("rerun_failed_jobs", "@github:rerun_failed_jobs:org/repo:0")).contains("missing_github_repository"), true)

  // dispatch_workflow
  assert_eq(plan_github_connector_action_json(make_in("dispatch_workflow", "@github:dispatch_workflow:org/repo:ci.yml:main {\"env\":\"prod\",\"ok\":true,\"n\":2}")).contains("\"kind\":\"dispatch_workflow\""), true)
  assert_eq(plan_github_connector_action_json(make_in("dispatch_workflow", "@github:dispatch_workflow:org/repo:123:release/v1")).contains("\"workflowId\":\"123\""), true)
  assert_eq(plan_github_connector_action_json(make_in("dispatch_workflow", "@github:dispatch_workflow:org/repo:other.yml:main")).contains("github_workflow_not_allowed"), true)
  assert_eq(plan_github_connector_action_json(make_in("dispatch_workflow", "@github:dispatch_workflow:org/repo:bad.txt:main")).contains("invalid_github_workflow_id"), true)
  assert_eq(plan_github_connector_action_json(make_in("dispatch_workflow", "@github:dispatch_workflow:org/repo:ci.yml:main..dev")).contains("invalid_github_workflow_ref"), true)
  assert_eq(plan_github_connector_action_json(make_in("dispatch_workflow", "@github:dispatch_workflow:org/repo:ci.yml:-bad")).contains("invalid_github_workflow_ref"), true)
  assert_eq(plan_github_connector_action_json(make_in("dispatch_workflow", "@github:dispatch_workflow:org/repo:ci.yml:main [1,2]")).contains("invalid_github_workflow_inputs"), true)
  assert_eq(plan_github_connector_action_json(make_in("dispatch_workflow", "@github:dispatch_workflow:org/repo:ci.yml:main {\"1bad\":\"x\"}")).contains("invalid_github_workflow_inputs"), true)
  assert_eq(plan_github_connector_action_json(make_in("dispatch_workflow", "@github:dispatch_workflow:org/repo:ci.yml:main {\"a\":null}")).contains("invalid_github_workflow_inputs"), true)
  assert_eq(plan_github_connector_action_json(make_in("dispatch_workflow", "no mention")).contains("invalid_github_workflow_dispatch"), true)
  assert_eq(plan_github_connector_action_json("{\"hasProvider\":true,\"providerStatus\":\"available\",\"providerId\":\"github\",\"appId\":\"github\",\"actionId\":\"dispatch_workflow\",\"messageBody\":\"@github:dispatch_workflow:badrepo:ci.yml:main\",\"connection\":{}}").contains("missing_github_repository"), true)

  // subscribe / unsubscribe repo & issue
  assert_eq(plan_github_connector_action_json(make_in("", "https://github.com/org/repo")).contains("\"kind\":\"subscribe_repository\""), true)
  assert_eq(plan_github_connector_action_json(make_in("unsubscribe", "@github:unsubscribe:myrepo")).contains("\"kind\":\"unsubscribe_repository\""), true)
  assert_eq(plan_github_connector_action_json(make_in("subscribe", "@github:subscribe")).contains("\"kind\":\"subscribe_repository\""), true)
  assert_eq(plan_github_connector_action_json("{\"hasProvider\":true,\"providerStatus\":\"available\",\"providerId\":\"github\",\"appId\":\"github\",\"actionId\":\"subscribe\",\"messageBody\":\"nothing\",\"connection\":{}}").contains("missing_github_issue_or_repository"), true)
  assert_eq(plan_github_connector_action_json(make_in("unsubscribe", "org/repo#12")).contains("\"kind\":\"unsubscribe_issue\""), true)
  assert_eq(plan_github_connector_action_json(make_in("issue_to_channel", "https://github.com/org/repo/pull/7")).contains("github_issue_to_channel"), true)
  assert_eq(plan_github_connector_action_json(make_in("issue_to_thread", "#7")).contains("github_issue_to_thread"), true)
  assert_eq(plan_github_connector_action_json(make_in("subscribe", "@\u200Bgithub:subscribe:org/repo:#7")).contains("github_subscribe_issue"), true)
  assert_eq(plan_github_connector_action_json(make_in("comment", "no issue")).contains("missing_github_issue_url"), true)

  // merge / review / close / reopen / comment
  assert_eq(plan_github_connector_action_json(make_in("merge", "@github:merge:org/repo:5 squash")).contains("\"method\":\"squash\""), true)
  assert_eq(plan_github_connector_action_json(make_in("merge", "@github:merge:org/repo:5 merge")).contains("\"method\":\"merge\""), true)
  assert_eq(plan_github_connector_action_json(make_in("merge", "@github:merge:org/repo:5 rebase")).contains("\"method\":\"rebase\""), true)
  assert_eq(plan_github_connector_action_json(make_in("merge", "@github:merge:org/repo:5")).contains("\"kind\":\"merge\""), true)
  assert_eq(plan_github_connector_action_json(make_in("review", "@github:review:org/repo:5 approve")).contains("\"event\":\"APPROVE\""), true)
  assert_eq(plan_github_connector_action_json(make_in("review", "@github:review:org/repo:5 request-changes Fix it")).contains("\"event\":\"REQUEST_CHANGES\""), true)
  assert_eq(plan_github_connector_action_json(make_in("review", "@github:review:org/repo:5 comment")).contains("missing_github_review_body"), true)
  assert_eq(plan_github_connector_action_json(make_in("review", "@github:review:org/repo:5 nope")).contains("missing_github_review_event"), true)
  assert_eq(plan_github_connector_action_json(make_in("close_issue", "org/repo#5")).contains("\"state\":\"closed\""), true)
  assert_eq(plan_github_connector_action_json(make_in("reopen_issue", "org/repo#5")).contains("\"state\":\"open\""), true)
  assert_eq(plan_github_connector_action_json(make_in("comment", "@github:comment:org/repo:5 LGTM")).contains("\"commentBody\":\"LGTM\""), true)
  assert_eq(plan_github_connector_action_json(make_in("comment", "https://github.com/org/repo/issues/5 Nice")).contains("\"commentBody\":\"Nice\""), true)
  assert_eq(plan_github_connector_action_json(make_in("comment", "org/repo#5 Great")).contains("\"commentBody\":\"Great\""), true)
  assert_eq(plan_github_connector_action_json(make_in("comment", "#5 Short")).contains("\"commentBody\":\"Short\""), true)
  assert_eq(plan_github_connector_action_json(make_in("comment", "#5")).contains("missing_github_comment_body"), true)
}

///|
test "app_connectors policy, normalizers, checks, repos, and pem/der wrapping" {
  let ids = github_connection_installation_ids("{\"installationIds\":[\" 10 \",\"20\",\"10\",\"\"],\"installationId\":\"30\"}")
  assert_eq(ids.length(), 3)
  assert_eq(github_connection_has_installation("{\"installationId\":\"30\"}", "30"), true)
  assert_eq(github_connection_has_installation("{\"installationId\":\"30\"}", " "), false)

  let caps = github_installation_capabilities("{\"permissions\":{\"metadata\":\"read\",\"contents\":\"write\",\"actions\":\"read\",\"workflows\":\"write\"}}")
  assert_eq(caps.length() >= 4, true)
  assert_eq(github_auth_has_capability(["github.issues.read"], [], [], "github.issues.read"), true)
  assert_eq(github_auth_has_capability([], ["github.actions.write"], [], "github.actions.write"), false)
  assert_eq(github_auth_has_capability([], ["github.issues.read"], [], "github.issues.read"), true)
  assert_eq(github_auth_has_capability([], ["github.issues.read"], [], "github.checks.read"), false)
  assert_eq(github_auth_has_capability([], [], ["issues:write", "metadata:read", "issues:read", "pull_requests:read", "pull_requests:write", "checks:read"], "github.issues.write"), true)
  assert_eq(github_auth_has_capability([], [], ["checks:read"], "github.checks.read"), true)
  assert_eq(github_auth_has_capability([], [], ["metadata:read"], "github.metadata.read"), true)
  assert_eq(github_auth_has_capability([], [], ["issues:read"], "github.issues.read"), true)
  assert_eq(github_auth_has_capability([], [], ["pull_requests:read"], "github.pull_requests.read"), true)
  assert_eq(github_auth_has_capability([], [], ["pull_requests:write"], "github.pull_requests.write"), true)
  assert_eq(github_auth_has_capability([], [], ["unknown"], "github.unknown"), false)

  assert_eq(github_connector_terminal_failure_json("missing_capabilities:github.issues.write", true, true, "o", "r").contains("\"blocked\""), true)
  assert_eq(github_connector_terminal_failure_json("github_api_404", true, false, "", "").contains("github_api_404"), true)
  assert_eq(github_connector_terminal_failure_json("github_custom", true, false, "", "").contains("github_custom"), true)
  assert_eq(github_connector_terminal_failure_json("boom", true, false, "", "").contains("github_issue_fetch_failed"), true)
  assert_eq(is_github_rate_limited("0", false, ""), true)
  assert_eq(is_github_rate_limited("10", true, ""), true)
  assert_eq(is_github_rate_limited("10", false, "API rate limit exceeded"), true)
  assert_eq(is_github_rate_limited("10", false, "pirate limited"), false)
  assert_eq(classify_github_file_auth_error("missing_capabilities:github.contents.read"), "github_repository_not_covered")
  assert_eq(classify_github_file_auth_error("other"), "github_read_failed")

  assert_eq(build_github_install_url_plan_json("", "st", "", "").contains("\"ok\":false"), true)
  assert_eq(build_github_install_url_plan_json("my-app", "st", "", "12").contains("\"needsTargetLookup\":true"), true)
  assert_eq(build_github_install_url_plan_json("my-app", "st", "add", "").contains("\"mode\":\"add\""), true)
  assert_eq(build_github_install_url_plan_json("my-app", "st", "", "").contains("\"mode\":\"install\""), true)

  assert_eq(build_space_launch_repo_cache_key_url("", "c1", "{}", "[]", 1), None)
  let cache_url = build_space_launch_repo_cache_key_url("https://hub.example.com/path", "s:gh", "{\"installationId\":\"1\"}", "[{\"installationId\":\"1\",\"githubUserId\":9}]", 2)
  assert_eq(cache_url.unwrap_or("").contains("https://hub.example.com/__internal/launch-target-repositories/"), true)
  assert_eq(build_space_launch_repo_cache_key_url("invalid", "s:gh", "{\"installationId\":\"1\"}", "[]", 0).unwrap_or("").contains("https://xmatrix-hub.xmatrix.sh"), true)

  assert_eq(normalize_github_installation_account_json("{}"), None)
  assert_eq(normalize_github_installation_account_json("{\"id\":5,\"account\":{\"slug\":\"my-org\",\"type\":\"Organization\",\"avatar_url\":\"https://a.test/i.png\"},\"repository_selection\":\"selected\"}").unwrap_or("").contains("my-org"), true)
  assert_eq(normalize_github_installation_account_json("{\"id\":6,\"account\":{\"name\":\"Alice\"}}").unwrap_or("").contains("Alice"), true)

  // Issue snapshot, created, updated, comment, review, merge, PR review, workflow runs
  let ref_j = "{\"owner\":\"o\",\"repo\":\"r\",\"issueNumber\":1,\"htmlUrl\":\"https://github.com/o/r/issues/1\"}"
  let snap = normalize_github_issue_snapshot_json(
    ref_j,
    "{\"title\":\"T\",\"state\":\"open\",\"user\":{\"login\":\"u\"},\"body\":\"B\",\"pull_request\":{\"url\":\"x\"},\"labels\":[\"bug\",{\"name\":\"p1\"}]}",
    "{\"html_url\":\"https://github.com/o/r/pull/1\",\"base\":{\"ref\":\"main\",\"sha\":\"a\"},\"head\":{\"ref\":\"feat\",\"sha\":\"b\"},\"draft\":false,\"merged\":false,\"mergeable\":true,\"additions\":3,\"deletions\":1,\"changed_files\":1,\"commits\":1}",
    "[{\"filename\":\"f.ts\",\"status\":\"modified\",\"additions\":3,\"deletions\":1,\"changes\":4,\"blob_url\":\"https://b\"}]",
    "[{\"user\":{\"login\":\"c\"},\"body\":\"hi\",\"html_url\":\"https://c\",\"created_at\":\"2026-01-01T00:00:00Z\"}]",
  )
  assert_eq(snap.contains("\"kind\":\"pull_request\""), true)
  assert_eq(normalize_github_issue_snapshot_json(ref_j, "{}", "{}", "[]", "[]").contains("\"kind\":\"issue\""), true)
  assert_eq(normalize_github_created_issue_json("o", "r", "Fallback", "{\"number\":8}").contains("\"issueNumber\":8"), true)
  assert_eq(normalize_github_created_issue_json("o", "r", "Fallback", "{}").contains("github_issue_create_missing_number"), true)
  assert_eq(normalize_github_updated_issue_json(snap, "closed", "{\"state\":\"closed\",\"title\":\"T2\",\"body\":\"B2\",\"html_url\":\"https://u\",\"labels\":[]}").contains("\"T2\""), true)
  assert_eq(normalize_github_comment_json("{\"user\":{\"login\":\"u\"},\"body\":\"hi\"}").contains("\"author\":\"u\""), true)
  assert_eq(normalize_github_review_json("{\"user\":{\"login\":\"u\"},\"state\":\"APPROVED\"}").contains("APPROVED"), true)
  assert_eq(normalize_github_merge_json(snap, "squash", "{\"merged\":true,\"sha\":\"abc\"}").contains("\"merged\":true"), true)
  assert_eq(normalize_github_merge_json(snap, "", "{\"merged\":false,\"message\":\"conflict\"}").contains("github_pull_request_not_merged:conflict"), true)
  assert_eq(normalize_github_merge_json(snap, "", "{\"merged\":false}").contains("github_pull_request_not_merged"), true)

  let pr_rev = normalize_github_pull_request_for_review_json(
    10,
    "{\"title\":\"PR\",\"body\":\"B\",\"draft\":true,\"head\":{\"sha\":\"s\"},\"user\":{\"login\":\"a\"}}",
    "[{\"filename\":\"a.ts\",\"status\":\"added\",\"additions\":1,\"deletions\":0,\"patch\":\"+x\"}]",
    "{\"check_runs\":[{\"name\":\"xmatrix/pre\",\"status\":\"completed\",\"conclusion\":\"success\"},{\"name\":\"ci\",\"status\":\"completed\",\"conclusion\":\"success\"}]}",
    "[{\"number\":10,\"title\":\"self\"},{\"number\":11,\"title\":\"other\",\"html_url\":\"https://o\"}]",
    true,
  )
  assert_eq(pr_rev.contains("\"ci\""), true)
  assert_eq(pr_rev.contains("xmatrix/pre"), false)
  assert_eq(normalize_github_workflow_run_json("{\"status\":\"completed\",\"conclusion\":\"success\",\"display_title\":\"CI\",\"run_number\":4,\"run_attempt\":2,\"html_url\":\"https://r\",\"head_sha\":\"s\",\"head_branch\":\"main\",\"event\":\"push\",\"pull_requests\":[{\"number\":3}],\"created_at\":\"2026-01-01T00:00:00Z\"}").contains("\"attempt\":2"), true)
  assert_eq(normalize_github_workflow_runs_list_json("{\"workflow_runs\":[{\"id\":9,\"name\":\"w\"},{\"id\":0}]}").contains("\"id\":9"), true)

  // Commit check suites & verdict
  assert_eq(evaluate_github_commit_check_suites_json("sha1", "{\"head\":{\"sha\":\"sha2\"}}", "{}").contains("pending"), true)
  assert_eq(evaluate_github_commit_check_suites_json("sha1", "{\"head\":{\"sha\":\"sha1\"}}", "{\"total_count\":2,\"check_suites\":[]}").contains("pending"), true)
  assert_eq(evaluate_github_commit_check_suites_json("sha1", "{\"head\":{\"sha\":\"sha1\"}}", "{\"total_count\":1,\"check_suites\":[{\"status\":\"in_progress\",\"latest_check_runs_count\":1}]}").contains("pending"), true)
  let se = evaluate_github_commit_check_suites_json(
    "sha1",
    "{\"head\":{\"sha\":\"sha1\"}}",
    "{\"total_count\":3,\"check_suites\":[{\"latest_check_runs_count\":0,\"app\":{\"slug\":\"other\"}},{\"id\":101,\"status\":\"completed\",\"latest_check_runs_count\":0,\"app\":{\"slug\":\"github-actions\"},\"conclusion\":\"startup_failure\",\"updated_at\":\"2026-01-01T00:00:00Z\"},{\"status\":\"completed\",\"latest_check_runs_count\":0,\"app\":{\"slug\":\"github-actions\"},\"conclusion\":\"failure\",\"updated_at\":\"2026-01-01T00:01:00Z\"}]}",
  )
  assert_eq(se.contains("\"ready\""), true)
  let v_fail = evaluate_github_commit_check_verdict_json(
    se,
    "{\"101\":{\"workflow_runs\":[{\"event\":\"pull_request_target\"}]}}",
    "{\"total_count\":1,\"check_runs\":[{\"status\":\"completed\",\"conclusion\":\"success\",\"name\":\"build\"}]}",
  )
  assert_eq(v_fail.contains("\"failed\""), true)
  let se_pass = evaluate_github_commit_check_suites_json(
    "sha1",
    "{\"head\":{\"sha\":\"sha1\"}}",
    "{\"total_count\":1,\"check_suites\":[{\"id\":102,\"status\":\"completed\",\"latest_check_runs_count\":0,\"app\":{\"slug\":\"github-actions\"},\"conclusion\":\"failure\",\"updated_at\":\"2026-01-01T00:01:00Z\"}]}",
  )
  let v_wf = evaluate_github_commit_check_verdict_json(
    se_pass,
    "{\"102\":{\"workflow_runs\":[{\"event\":\"pull_request\",\"name\":\"CI\",\"html_url\":\"https://ci\"}]}}",
    "{\"total_count\":2,\"check_runs\":[{\"status\":\"completed\",\"conclusion\":\"neutral\",\"name\":\"n\"},{\"status\":\"completed\",\"conclusion\":\"failure\",\"name\":\"test\",\"html_url\":\"https://t\"}]}",
  )
  assert_eq(v_wf.contains("\"CI\""), true)
  assert_eq(evaluate_github_commit_check_verdict_json("{\"settledAt\":\"2026-01-01T00:01:00Z\",\"failed\":[],\"lookupSuites\":[]}", "{}", "{\"total_count\":1,\"check_runs\":[{\"status\":\"completed\",\"conclusion\":\"neutral\"}]}").contains("pending"), true)
  assert_eq(evaluate_github_commit_check_verdict_json("{\"settledAt\":\"2026-01-01T00:01:00Z\",\"failed\":[],\"lookupSuites\":[]}", "{}", "{\"total_count\":1,\"check_runs\":[{\"status\":\"completed\",\"conclusion\":\"success\"}]}").contains("passed"), true)
  assert_eq(evaluate_github_commit_check_verdict_json("{\"settledAt\":\"2026-01-01T00:01:00Z\",\"failed\":[],\"lookupSuites\":[]}", "{}", "{\"total_count\":1,\"check_runs\":[{\"status\":\"in_progress\"}]}").contains("pending"), true)
  assert_eq(evaluate_github_commit_check_verdict_json("{\"settledAt\":\"2026-01-01T00:01:00Z\",\"failed\":[],\"lookupSuites\":[]}", "{}", "{\"total_count\":1,\"check_runs\":[{\"status\":\"completed\",\"conclusion\":\"stale\"}]}").contains("pending"), true)
  assert_eq(evaluate_github_commit_check_verdict_json("{\"settledAt\":\"\",\"failed\":[],\"lookupSuites\":[]}", "{}", "{\"total_count\":0,\"check_runs\":[]}").contains("pending"), true)

  // Import paths, issues, repos page, project, merge, administered, file response
  let md_paths = select_github_import_markdown_paths("{\"tree\":[{\"type\":\"tree\",\"path\":\"docs\"},{\"type\":\"blob\",\"path\":\"README.md\"},{\"type\":\"blob\",\"path\":\"node_modules/a.md\"},{\"type\":\"blob\",\"path\":\"docs/b.mdx\"},{\"type\":\"blob\",\"path\":\"a.md\"}]}", "README.md")
  assert_eq(md_paths.length(), 2)
  assert_eq(md_paths[0], "a.md")
  assert_eq(normalize_github_import_open_issues_json("[{\"number\":1,\"title\":\"T\",\"html_url\":\"https://i\",\"pull_request\":{},\"labels\":[\"x\"],\"body\":\"hi\"}]").contains("\"pullRequest\":true"), true)
  let rpage = normalize_github_installation_repos_page_json("{\"repositories\":[{\"id\":1,\"owner\":{\"login\":\"Org\",\"type\":\"User\",\"id\":7},\"name\":\"b\",\"private\":true,\"archived\":false,\"description\":\"d\",\"pushed_at\":\"2026-01-02T00:00:00Z\"},{\"owner\":{\"login\":\"Org\"},\"name\":\"a\",\"updated_at\":\"2026-01-01T00:00:00Z\"},{\"owner\":{}}]}")
  assert_eq(rpage.contains("\"ownerUserId\":7"), true)
  let repos_arr = "[{\"id\":\"1\",\"owner\":\"Org\",\"name\":\"b\",\"private\":true,\"archived\":false,\"activityAtMs\":200},{\"id\":\"2\",\"owner\":\"org\",\"name\":\"a\",\"private\":false,\"archived\":false,\"activityAtMs\":200},{\"id\":\"3\",\"owner\":\"Z\",\"name\":\"c\",\"private\":false,\"archived\":true,\"activityAtMs\":300}]"
  assert_eq(project_github_repositories_json(repos_arr, "github-organizations", "").contains("Org"), true)
  assert_eq(project_github_repositories_json(repos_arr, "github-repositories", "org").contains("Private repository"), true)
  assert_eq(project_github_repositories_json(repos_arr, "launch-targets", "").contains("Org/b"), true)
  assert_eq(merge_github_installation_repos_json("[[{\"id\":\"1\",\"activityAtMs\":10}],[{\"id\":\"1\",\"activityAtMs\":20},{\"id\":\"2\",\"activityAtMs\":5}]]").contains("20"), true)
  assert_eq(plan_github_administered_accounts_json("{\"login\":\"Alice\",\"id\":1}", "[{\"installationId\":\"1\",\"login\":\"alice\",\"type\":\"User\"},{\"installationId\":\"2\",\"login\":\"org\",\"type\":\"Organization\"}]").contains("\"orgInstallationIds\":[\"2\"]"), true)
  assert_eq(plan_github_administered_accounts_json("{}", "[]").contains("\"ok\":false"), true)
  assert_eq(normalize_github_file_response_json("o", "r", "a.ts", true, "main", "{\"type\":\"file\",\"sha\":\"s\",\"size\":10,\"html_url\":\"https://f\"}", true, "abcdef", 3).contains("\"truncated\":true"), true)
  assert_eq(normalize_github_file_response_json("o", "r", "a.ts", false, "", "{\"type\":\"dir\"}", false, "", 10).contains("github_file_not_a_file"), true)
  assert_eq(normalize_github_file_response_json("o", "r", "a.ts", false, "", "[]", false, "", 10).contains("github_file_not_a_file"), true)

  // PEM & PKCS#1 -> PKCS#8 DER
  assert_eq(extract_pem_key_spec_json("-----BEGIN PRIVATE KEY-----\\nQUJD\\n-----END PRIVATE KEY-----").contains("\"pkcs8\""), true)
  assert_eq(extract_pem_key_spec_json("-----BEGIN RSA PRIVATE KEY-----\nQUJD\n-----END RSA PRIVATE KEY-----").contains("\"pkcs1\""), true)
  assert_eq(extract_pem_key_spec_json("not a pem").contains("\"invalid\""), true)
  assert_eq(wrap_pkcs1_rsa_private_key_in_pkcs8(Bytes::make(10, b'\x01')).length() > 20, true)
  assert_eq(wrap_pkcs1_rsa_private_key_in_pkcs8(Bytes::make(300, b'\x02')).length() > 320, true)
  assert_eq(build_github_check_run_payload_json("ci", "sha", "success", "T", "S", "https://d").contains("details_url"), true)
}

///|
test "collaborators_reconcile covers birthplace matching, direct actions, and port planners" {
  assert_eq(build_handoff_birthplace_update_mode_json("{\"agent\":\"codex\",\"machine\":\"M\",\"model\":\"m\",\"effort\":\"high\",\"repo\":\"o/r\",\"pwd\":\"/p\",\"goal\":\"g\"}").contains("\"clearOrdinal\":true"), true)
  assert_eq(build_handoff_birthplace_update_mode_json("{\"agent\":\"auto\"}").contains("\"agent\""), false)

  let born = "[{\"instanceId\":\"i1\",\"selectionIndex\":0},{\"instanceId\":\"i2\",\"ordinal\":2},{\"instanceId\":\"i2b\",\"ordinal\":2}]"
  let facts = "[{\"instanceId\":\"i1\",\"agent\":\"codex\",\"ordinal\":1,\"machine\":\"M\",\"model\":\"m\",\"effort\":\"e\",\"repo\":\"r\",\"pwd\":\"p\",\"goal\":\"g\"},{\"instanceId\":\"i2\",\"agent\":\"claude\",\"ordinal\":2}]"
  assert_eq(build_birthplace_live_instances_json(born, facts).contains("\"selectionIndex\":0"), true)
  assert_eq(build_birthplace_delete_stop_actions_json(born, facts).contains("claude:2"), true)

  // Direct action planner
  assert_eq(plan_direct_collaborator_action_json("bad", facts, false, false, false).contains("\"error\""), true)
  assert_eq(plan_direct_collaborator_action_json("{\"kind\":\"stop_all\",\"reason\":\"done\"}", facts, true, false, false).contains("stop_all_port"), true)
  assert_eq(plan_direct_collaborator_action_json("{\"kind\":\"stop_all\"}", facts, false, false, false).contains("execute_actions"), true)
  assert_eq(plan_direct_collaborator_action_json("{\"kind\":\"stop\",\"target\":\"\"}", facts, false, false, false).contains("\"error\""), true)
  assert_eq(plan_direct_collaborator_action_json("{\"kind\":\"interrupt\",\"target\":\"@codex:1\"}", facts, false, false, false).contains("unavailable"), true)
  assert_eq(plan_direct_collaborator_action_json("{\"kind\":\"interrupt\",\"target\":\"@codex:1\",\"reason\":\"r\"}", facts, false, true, false).contains("\"plan\":\"interrupt\""), true)
  assert_eq(plan_direct_collaborator_action_json("{\"kind\":\"reborn\",\"target\":\"＠claude:2\"}", facts, false, false, false).contains("unavailable"), true)
  assert_eq(plan_direct_collaborator_action_json("{\"kind\":\"reborn\",\"target\":\"\",\"instanceId\":\"i2\"}", facts, false, false, true).contains("\"target\":\"claude:2\""), true)
  assert_eq(plan_direct_collaborator_action_json("{\"kind\":\"stop\",\"target\":\"codex\"}", "[]", false, false, false).contains("ordinal is required"), true)
  assert_eq(plan_direct_collaborator_action_json("{\"kind\":\"stop\",\"target\":\"codex:1\"}", facts, false, false, false).contains("\"plan\":\"stop\""), true)
  assert_eq(plan_direct_collaborator_action_json("{\"kind\":\"handoff\",\"target\":\"codex\"}", "[]", false, false, false).contains("ordinal is required"), true)
  assert_eq(plan_direct_collaborator_action_json("{\"kind\":\"handoff\",\"target\":\"codex:1\",\"to\":{\"agent\":\"\"}}", facts, false, false, false).contains("\"agent\":\"auto\""), true)
  assert_eq(plan_direct_collaborator_action_json("{\"kind\":\"handoff\",\"target\":\"codex:1\"}", facts, false, false, false).contains("\"agent\":\"auto\""), true)
  assert_eq(plan_direct_collaborator_action_json("{\"kind\":\"reconfigure\",\"target\":\"codex:1\",\"model\":\"m2\",\"effort\":\"high\",\"goal\":null}", facts, false, false, false).contains("\"model\":\"m2\""), true)

  assert_eq(plan_stop_all_birthplace_syncs_json("[{\"target\":\"codex:1\",\"status\":\"applied\",\"instanceId\":\"i1\"},{\"target\":\"claude:2\",\"status\":\"skipped\"}]", facts).contains("\"ordinal\":2"), true)
  assert_eq(plan_self_scope_diff_inputs_json("", facts, "{}").contains("\"ok\":false"), true)
  assert_eq(plan_self_scope_diff_inputs_json("missing", facts, "{}").contains("\"ok\":false"), true)
  assert_eq(plan_self_scope_diff_inputs_json("i1", "[{\"instanceId\":\"i1\"}]", "{}").contains("\"ok\":false"), true)
  assert_eq(plan_self_scope_diff_inputs_json("i1", facts, "{\"effort\":\"high\"}").contains("\"effort\":\"high\""), true)

  assert_eq(build_collaborator_machines_json("[{\"machineId\":\"m1\",\"displayName\":\"Mac\",\"hostname\":\"mac\"}]").contains("m1"), true)
  assert_eq(plan_collaborator_spawn_json("{\"agent\":\"codex\",\"goal\":\"fix\"}", "r1", 0).contains("/goal fix"), true)
  assert_eq(plan_collaborator_spawn_json("{\"agent\":\"auto\"}", "r1", 1).contains("Joined Channel"), true)
  assert_eq(normalize_switch_control_outcome_json("c:1", "model", "gpt", "{\"status\":\"switched\",\"selected\":\"gpt\",\"switchRequestId\":\"sr1\",\"instanceId\":\"i1\"}").contains("\"changed\":true"), true)
  assert_eq(normalize_switch_control_outcome_json("c:1", "effort", "high", "{\"status\":\"switched\",\"selected\":\"high\",\"nextTurn\":true}").contains("\"queued\""), true)
  assert_eq(normalize_switch_control_outcome_json("c:1", "model", "gpt", "{\"status\":\"no_instance\"}").contains("No live instance"), true)
  assert_eq(normalize_switch_control_outcome_json("c:1", "model", "gpt", "{\"status\":\"error\",\"message\":\"bad\"}").contains("bad"), true)
  assert_eq(normalize_switch_control_outcome_json("c:1", "model", "gpt", "{\"status\":\"other\"}").contains("Could not set"), true)

  assert_eq(plan_collaborator_handoff_json("codex:2", 2, "req", "sm", "{\"agent\":\"claude\",\"goal\":\"go\",\"model\":\"m\"}", "{\"agentName\":\"codex\",\"metadata\":{\"remoteRepo\":\"o/r\"},\"launchMachineId\":\"m1\"}", "bp1", "claude").contains("\"repository\":\"o/r\""), true)
  assert_eq(plan_collaborator_handoff_json("codex:2", 2, "req", "sm", "{\"agent\":\"auto\"}", "{\"agentName\":\"codex\",\"metadata\":{},\"workspace\":{\"canonicalCwd\":\"/d\"}}", "", "").contains("\"directory\":\"/d\""), true)
  assert_eq(select_collaborator_stop_target_json("codex:1", 1, true, "", "ch", "[{\"instanceId\":\"i1\",\"mentionTarget\":\"CODEX:1\"}]").contains("\"matchedIndex\":0"), true)
  assert_eq(select_collaborator_stop_target_json("codex:1", 1, true, "", "ch", "[]").contains("ch:1"), true)
  assert_eq(select_collaborator_stop_target_json("codex:1", 0, false, "i9", "ch", "[]").contains("i9"), true)
  assert_eq(normalize_interrupt_outcome_json("c:1", "i1", "{\"status\":\"idle\"}").contains("already idle"), true)
  assert_eq(normalize_interrupt_outcome_json("c:1", "i1", "{\"status\":\"interrupted\"}").contains("turn interrupted"), true)
  assert_eq(normalize_interrupt_outcome_json("c:1", "i1", "{\"status\":\"error\",\"message\":\"nope\"}").contains("nope"), true)
  assert_eq(strip_collaborator_ordinal_suffix("codex:12"), "codex")
  assert_eq(strip_collaborator_ordinal_suffix("codex:abc"), "codex:abc")
  assert_eq(strip_collaborator_ordinal_suffix("codex"), "codex")

  let re_eff = build_reconfigure_effects_json("{\"instanceId\":\"i1\",\"controlSteps\":[{\"kind\":\"model\",\"target\":\"c:1\",\"cleared\":true},{\"kind\":\"effort\",\"target\":\"c:1\",\"cleared\":false,\"value\":\"high\",\"result\":{\"kind\":\"reconfigure\",\"target\":\"c:1\",\"status\":\"applied\",\"instanceId\":\"i2\",\"switchRequestId\":\"r1\",\"changed\":true}}],\"hasGoalResult\":true,\"goalResult\":{\"kind\":\"reconfigure\",\"target\":\"c:1\",\"status\":\"applied\"},\"goalValue\":\"g\"}")
  assert_eq(re_eff.contains("\"shouldContinue\":true"), true)
  let re_fail = build_reconfigure_effects_json("{\"controlSteps\":[{\"kind\":\"effort\",\"target\":\"c:1\",\"cleared\":true},{\"kind\":\"model\",\"target\":\"c:1\",\"cleared\":false,\"value\":\"m\",\"result\":{\"status\":\"error\"}}]}")
  assert_eq(re_fail.contains("\"shouldContinue\":false"), true)
}

///|
test "document_transactions covers errors, prep, offsets, page edits, and flow receipts" {
  assert_eq(status_for_anchor_error("document_readonly"), 403)
  assert_eq(status_for_anchor_error("target_not_found"), 404)
  assert_eq(status_for_anchor_error("window_mismatch"), 409)

  assert_eq(normalize_authority_failure_json("page", 403, "page_agent_suggest_only", "ro").contains("page_agent_suggest_only"), true)
  assert_eq(normalize_authority_failure_json("page", 409, "page_revision_conflict", "c").contains("revision_conflict"), true)
  assert_eq(normalize_authority_failure_json("page", 404, "not_found", "nf").contains("target_not_found"), true)
  assert_eq(normalize_authority_failure_json("page", 503, "", "down").contains("service_unavailable"), true)
  assert_eq(normalize_authority_failure_json("page", 400, "", "bad").contains("invalid_request"), true)
  assert_eq(normalize_authority_failure_json("message", 400, "message_not_editable", "ro").contains("document_readonly"), true)
  assert_eq(normalize_authority_failure_json("message", 409, "idempotency_conflict", "ic").contains("idempotency_conflict"), true)
  assert_eq(normalize_authority_failure_json("message", 409, "window_mismatch", "wm").contains("window_mismatch"), true)
  assert_eq(normalize_authority_failure_json("message", 409, "other", "o").contains("revision_conflict"), true)

  assert_eq(document_actor_snapshot_json("{\"principal\":{\"kind\":\"user\",\"id\":\"u1\"},\"from\":{\"name\":\"N\"}}").contains("\"userId\":\"u1\""), true)
  assert_eq(document_actor_snapshot_json("{\"principal\":{\"kind\":\"agent\",\"id\":\"a1\"},\"from\":{},\"run\":{\"instanceId\":\"i1\"}}").contains("\"instanceId\":\"i1\""), true)

  // Prep: cross-flow error & multi-source media transfer + placements + restoreAttachments
  assert_eq(plan_document_transaction_prep_json("{\"hostChannelId\":\"c1\",\"spans\":[{\"spanIndex\":0,\"span\":{\"source\":{\"kind\":\"flow\",\"channelId\":\"c2\"}}}]}").contains("cross_flow_transaction_unsupported"), true)
  let h = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef.png"
  let prep = plan_document_transaction_prep_json(
    "{\"hostChannelId\":\"c1\",\"hasPatch\":false,\"spans\":[" +
    "{\"spanIndex\":0,\"span\":{\"source\":{\"kind\":\"flow\",\"channelId\":\"c1\"},\"expectedRevision\":1,\"expectedText\":\"xmatrix:channel-media/" + h + "\"},\"insertText\":\"\",\"restoreAttachments\":[{\"id\":\"a1\"}]}," +
    "{\"spanIndex\":1,\"span\":{\"source\":{\"kind\":\"page\",\"spaceId\":\"s1\",\"pageId\":\"p1\"},\"expectedRevision\":2,\"expectedText\":\"\",\"placement\":{\"blockId\":\"b1\",\"tokenStart\":0}},\"insertText\":\"xmatrix:channel-media/" + h + "\"}" +
    "],\"spanMediaRefs\":[{\"media\":[],\"file\":[]},{\"media\":[\"" + h + "\"],\"file\":[]}]}",
  )
  assert_eq(prep.contains("xmatrix:page-media/"), true)
  assert_eq(prep.contains("\"toPage\":true"), true)
  assert_eq(plan_document_transaction_prep_json("{\"hostChannelId\":\"c1\",\"hasPatch\":true,\"spans\":[]}").contains("0:flow:c1"), true)

  // Flow span offset validation
  assert_eq(validate_flow_span_offsets_json("{\"actualRevision\":2,\"expectedRevision\":1}").contains("revision_conflict"), true)
  assert_eq(validate_flow_span_offsets_json("{\"actualRevision\":1,\"expectedRevision\":1,\"hasWindowToken\":true,\"tokenContentRevision\":2}").contains("window_mismatch"), true)
  assert_eq(validate_flow_span_offsets_json("{\"actualRevision\":1,\"expectedRevision\":1,\"hasWindowToken\":true,\"tokenContentRevision\":1,\"chunkCount\":0,\"tokenFirstBlockNull\":true,\"from\":0,\"to\":0}").contains("\"ok\":true"), true)
  assert_eq(validate_flow_span_offsets_json("{\"actualRevision\":1,\"expectedRevision\":1,\"hasWindowToken\":true,\"tokenContentRevision\":1,\"chunkCount\":1,\"alignedOk\":false}").contains("window_mismatch"), true)
  assert_eq(validate_flow_span_offsets_json("{\"actualRevision\":1,\"expectedRevision\":1,\"hasWindowToken\":true,\"tokenContentRevision\":1,\"chunkCount\":1,\"alignedOk\":true,\"alignedOffsetShift\":5,\"alignedSubEnd\":10,\"from\":0,\"to\":9}").contains("window_mismatch"), true)
  assert_eq(validate_flow_span_offsets_json("{\"actualRevision\":1,\"expectedRevision\":1,\"hasWindowToken\":true,\"tokenContentRevision\":1,\"chunkCount\":1,\"alignedOk\":true,\"alignedOffsetShift\":0,\"alignedSubEnd\":10,\"from\":1,\"to\":4,\"hasStartBlockId\":true,\"locatedOk\":false,\"locatedCode\":\"target_not_found\"}").contains("target_not_found"), true)
  assert_eq(validate_flow_span_offsets_json("{\"actualRevision\":1,\"expectedRevision\":1,\"hasWindowToken\":true,\"tokenContentRevision\":1,\"chunkCount\":1,\"alignedOk\":true,\"alignedOffsetShift\":0,\"alignedSubEnd\":10,\"from\":1,\"to\":4,\"hasStartBlockId\":true,\"locatedOk\":true,\"locatedDocStart\":2,\"locatedDocEnd\":4}").contains("disagree"), true)
  assert_eq(validate_flow_span_offsets_json("{\"actualRevision\":1,\"expectedRevision\":1,\"hasWindowToken\":true,\"tokenContentRevision\":1,\"chunkCount\":1,\"alignedOk\":true,\"alignedOffsetShift\":0,\"alignedSubEnd\":10,\"from\":1,\"to\":4,\"hasStartBlockId\":true,\"locatedOk\":true,\"locatedDocStart\":1,\"locatedDocEnd\":4}").contains("\"ok\":true"), true)
  assert_eq(validate_flow_span_offsets_json("{\"actualRevision\":1,\"expectedRevision\":1,\"hasWindowToken\":false,\"hasStartBlockId\":true,\"locatedOk\":false,\"locatedCode\":\"document_readonly\"}").contains("document_readonly"), true)
  assert_eq(validate_flow_span_offsets_json("{\"actualRevision\":1,\"expectedRevision\":1,\"hasWindowToken\":false,\"hasStartBlockId\":true,\"locatedOk\":true,\"locatedDocStart\":2,\"locatedDocEnd\":5}").contains("\"from\":2"), true)
  assert_eq(validate_flow_span_offsets_json("{\"actualRevision\":1,\"expectedRevision\":1,\"hasWindowToken\":false,\"hasStartBlockId\":false,\"hasOlder\":true}").contains("Paginated"), true)
  assert_eq(validate_flow_span_offsets_json("{\"actualRevision\":1,\"expectedRevision\":1,\"hasWindowToken\":false,\"hasStartBlockId\":false,\"hasOlder\":false,\"from\":0,\"to\":12,\"totalChars\":10}").contains("exceed"), true)
  assert_eq(validate_flow_span_offsets_json("{\"actualRevision\":1,\"expectedRevision\":1,\"hasWindowToken\":false,\"hasStartBlockId\":false,\"hasOlder\":false,\"from\":1,\"to\":5,\"totalChars\":10}").contains("\"to\":5"), true)

  // Page range edits
  assert_eq(apply_page_range_edits_json("{\"headBody\":\"hello\",\"headRevision\":1,\"edits\":[]}").contains("invalid_request"), true)
  assert_eq(apply_page_range_edits_json("{\"headBody\":\"hello\",\"headRevision\":1,\"edits\":[{\"spanIndex\":0,\"span\":{\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"h\"},\"insertText\":\"H\"},{\"spanIndex\":1,\"span\":{\"expectedRevision\":2,\"from\":1,\"to\":2,\"expectedText\":\"e\"},\"insertText\":\"E\"}]}").contains("Conflicting"), true)
  assert_eq(apply_page_range_edits_json("{\"headBody\":\"hello\",\"headRevision\":1,\"isAgent\":true,\"agentSuggestOnly\":true,\"edits\":[{\"spanIndex\":0,\"span\":{\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"h\"},\"insertText\":\"H\"}]}").contains("document_readonly"), true)
  assert_eq(apply_page_range_edits_json("{\"headBody\":\"hello\",\"headRevision\":2,\"edits\":[{\"spanIndex\":0,\"span\":{\"expectedRevision\":1,\"from\":0,\"to\":1,\"expectedText\":\"h\"},\"insertText\":\"H\"}]}").contains("Page revision changed"), true)
  assert_eq(apply_page_range_edits_json("{\"headBody\":\"hello\",\"headRevision\":1,\"edits\":[{\"spanIndex\":0,\"span\":{\"expectedRevision\":1,\"from\":0,\"to\":9,\"expectedText\":\"h\"},\"insertText\":\"H\"}]}").contains("window_mismatch"), true)
  assert_eq(apply_page_range_edits_json("{\"headBody\":\"hello\",\"headRevision\":1,\"edits\":[{\"spanIndex\":0,\"span\":{\"expectedRevision\":1,\"from\":0,\"to\":3,\"expectedText\":\"hel\"},\"insertText\":\"a\"},{\"spanIndex\":1,\"span\":{\"expectedRevision\":1,\"from\":2,\"to\":4,\"expectedText\":\"ll\"},\"insertText\":\"b\"}]}").contains("overlapping_spans"), true)
  assert_eq(apply_page_range_edits_json("{\"headBody\":\"hello\",\"headRevision\":1,\"edits\":[{\"spanIndex\":0,\"span\":{\"expectedRevision\":1,\"from\":0,\"to\":2,\"expectedText\":\"xx\"},\"insertText\":\"H\"}]}").contains("Page text changed"), true)
  assert_eq(apply_page_range_edits_json("{\"headBody\":\"hello world\",\"headRevision\":1,\"edits\":[{\"spanIndex\":1,\"span\":{\"expectedRevision\":1,\"from\":6,\"to\":11,\"expectedText\":\"world\"},\"insertText\":\"moon\"},{\"spanIndex\":0,\"span\":{\"expectedRevision\":1,\"from\":0,\"to\":5,\"expectedText\":\"hello\"},\"insertText\":\"hi\"}]}").contains("\"nextPageBody\":\"hi moon\""), true)

  // Flow post-commit raw messages, changed chunks, undo spans, patch response, flow receipt
  let post = plan_flow_post_commit_raw_messages_json("{\"rawMessages\":[{\"messageId\":\"m1\",\"body\":\"old\",\"attachments\":null},{\"messageId\":\"m2\",\"body\":\"del\"},{\"messageId\":\"m3\",\"body\":\"stay\"},{\"messageId\":\"m4\",\"body\":\"old4\",\"attachments\":[\"a\"]}],\"editedMessages\":[{\"message\":{\"messageId\":\"m1\",\"body\":\"new\",\"entityVersion\":2,\"sequence\":1,\"position\":\"a\",\"attachments\":[\"x\"]}},{\"message\":{\"messageId\":\"m4\",\"body\":\"new4\"}},{\"message\":{}}],\"removedBlockIds\":[\"m2\"],\"committedAt\":\"2026-01-01T00:00:00Z\",\"fallbackNowIso\":\"2026-01-01T00:00:00Z\"}")
  assert_eq(post.contains("\"new\""), true)
  let changed = plan_flow_changed_chunks_json("[{\"chunkId\":\"b1\",\"body\":\"old\",\"start\":0,\"end\":3},{\"chunkId\":\"b2\",\"body\":\"same\",\"start\":4,\"end\":8}]", "[{\"chunkId\":\"b1\",\"body\":\"new\"},{\"chunkId\":\"b2\",\"body\":\"same\"}]", "[{\"from\":0,\"to\":3,\"insertText\":\"new\"}]")
  assert_eq(changed.contains("\"blockId\":\"b1\""), true)
  let undo = normalize_undo_transaction_spans_json("{\"undo\":{\"transactionGroupId\":\"g1\",\"inverseSpans\":[{\"source\":{\"kind\":\"flow\",\"channelId\":\"c1\"},\"expectedRevision\":2,\"from\":0,\"to\":1,\"windowToken\":{\"contentRevision\":2},\"startBlockId\":\"b1\",\"endBlockId\":\"b1\",\"expectedText\":\"x\",\"removeAttachmentIds\":[\"a1\"],\"restoreText\":\"y\",\"restoreAttachments\":[{\"id\":\"a1\"}]}]}}")
  assert_eq(undo.contains("tx-clear:g1"), true)
  assert_eq(format_unified_patch_response_json("replace", "{\"results\":[{\"source\":{\"kind\":\"flow\"},\"appliedFrom\":1,\"appliedTo\":2,\"newRevision\":3,\"evictBlockIds\":[\"b1\"]}],\"undo\":{}}").contains("\"mutatedChunks\":1"), true)
  assert_eq(build_flow_receipt_and_inverses_json("{\"source\":{\"kind\":\"flow\"},\"newRevision\":4,\"appliedFrom\":0,\"appliedTo\":2,\"totalChars\":5,\"windowToken\":{\"contentRevision\":4},\"blocks\":[],\"updatedBlocks\":[{\"blockId\":\"b1\"}],\"removedBlockIds\":[\"b2\",\"b1\"],\"appendedBlockId\":\"b3\",\"appendedBodyLength\":5,\"inverseEdits\":[{\"from\":0,\"to\":5}],\"spanIndices\":[0],\"isPatch\":false,\"clearsEntireWindow\":true,\"clearedAnchorBlockId\":\"b1\"}").contains("\"focusBlockId\":\"b3\""), true)
  assert_eq(build_flow_receipt_and_inverses_json("{\"source\":{\"kind\":\"flow\"},\"newRevision\":4,\"updatedBlocks\":[],\"removedBlockIds\":[],\"cursorAnchor\":{\"startChunkId\":\"b1\",\"startCharOffset\":2},\"inverseEdits\":[{\"from\":0,\"to\":1}],\"isPatch\":true}").contains("\"focusCharOffset\":2"), true)
}

///|
test "launch_dispatch covers rejections, wake prompts, reuse steps, and command ids" {
  let rej = plan_dispatch_rejections_json(
    "[{\"sourceMention\":\"@a\",\"code\":\"registration_quota_exhausted\",\"selectionIndex\":0,\"quotaTargets\":[{\"machineId\":\"m1\"}],\"tooOld\":{},\"offline\":[],\"machineAgents\":{},\"quotaExhausted\":{}},{\"sourceMention\":\"@b\",\"code\":\"BAD CODE!\"}]",
    "[\"registration_quota_exhausted\"]",
    false,
    "2026-01-01T00:00:00Z",
  )
  assert_eq(rej.contains("\"quotaOffers\""), true)
  assert_eq(rej.contains("registration_launch_rejected"), true)
  assert_eq(build_auto_summon_tags_json("{\"harness\":\"codex\",\"machineId\":\"m1\",\"model\":\"o3\",\"effort\":\"high\",\"pwd\":\"/d\",\"parameters\":{\"k\":\"v\"}}").contains("\"machine\":\"m1\""), true)
  assert_eq(build_auto_summon_tags_json("{\"harness\":\"codex\",\"machineName\":\"Mac\",\"repo\":\"o/r\"}").contains("\"repo\":\"o/r\""), true)
  assert_eq(classify_auto_summon_preview_error("start_intent_declined", 409, false, false), "declined")
  assert_eq(classify_auto_summon_preview_error("registration_daemon_offline", 409, true, true), "defer_offline")
  assert_eq(classify_auto_summon_preview_error("registration_not_found", 404, false, false), "unavailable")
  assert_eq(classify_auto_summon_preview_error("other", 500, false, false), "rethrow")
  assert_eq(plan_addressed_resting_wake_rejections_json("[{\"address\":\"@c:1\",\"targetRef\":\"c\",\"code\":\"valid_code\",\"offline\":[{\"machineId\":\"m\"}],\"quotaExhausted\":{}},{\"address\":\"@c:1\",\"targetRef\":\"c\",\"code\":\"dup\"}]", "[]").contains("\"valid_code\""), true)
  assert_eq(build_dropped_wake_model_note_json("i1", "gpt", 1767270840000.0).contains("2026-01-01 12:34 UTC"), true)

  // Wake prompt selection
  let rows = "[{\"isLive\":false,\"messageId\":\"m0\",\"body\":\"dead\"},{\"isLive\":true,\"messageId\":\"m1\",\"messageKind\":\"xmatrix.message.text\",\"senderKind\":\"user\",\"senderId\":\"u1\",\"sequence\":1,\"entityVersion\":2,\"body\":\"\",\"attachmentCount\":1},{\"isLive\":true,\"messageId\":\"m2\",\"messageKind\":\"xmatrix.message.text\",\"senderKind\":\"app\",\"senderId\":\"app\",\"sequence\":2,\"entityVersion\":1,\"body\":\"\",\"attachmentCount\":2,\"appWakeEligible\":true},{\"isLive\":true,\"messageId\":\"m3\",\"messageKind\":\"xmatrix.message.text\",\"senderKind\":\"agent\",\"senderId\":\"i1\",\"sequence\":3,\"body\":\"self\"}]"
  assert_eq(select_machine_wake_prompt_json(rows, "i1", "").unwrap_or("").contains("2 attachments"), true)
  assert_eq(select_machine_wake_prompt_json(rows, "i1", "m1").unwrap_or("").contains("1 attachment"), true)
  assert_eq(select_machine_wake_prompt_json("[]", "i1", ""), None)

  assert_eq(needs_hashed_message_command_id("p", "short"), false)
  let mut long_id = ""
  for i = 0; i < 210; i = i + 1 {
    let _ = i
    long_id = long_id + "a"
  }
  assert_eq(needs_hashed_message_command_id("p", long_id), true)
  assert_eq(build_launch_command_key("m1", true, 3), "m1:v3")
  assert_eq(build_launch_command_key("m1", false, 0), "m1")

  assert_eq(extract_waiting_instances_page_json("[{\"channel_id\":\"c1\",\"instance_id\":\"i1\",\"awaiting_message_id\":\"m1\"}]", "u1", 1).contains("\"hasMore\":true"), true)
  assert_eq(build_reuse_result_entry_json("[{\"sourceMention\":\"@c\",\"instanceId\":\"i1\",\"agentName\":\"codex\",\"harness\":\"codex\",\"channelInstanceId\":2,\"mode\":\"live\"}]").contains("\"channelInstanceId\":\"2\""), true)
  assert_eq(plan_reuse_fallback_step_json("{\"prepared\":[{\"launchId\":\"l1\"}],\"shardId\":\"s1\"}", "[]").contains("\"prepared\""), true)
  assert_eq(plan_reuse_fallback_step_json("{\"reused\":[{\"instanceId\":\"i2\"}]}", "[\"i1\"]").contains("\"try_reuse\""), true)
  assert_eq(plan_reuse_fallback_step_json("{\"reused\":[{\"instanceId\":\"i1\"}],\"rejected\":[{\"code\":\"x\"}]}", "[\"i1\"]").contains("\"rejected\""), true)
  assert_eq(plan_reuse_fallback_step_json("{}", "[]").contains("\"stop\""), true)
  assert_eq(extract_first_message_body_json("[{\"sequence\":1,\"messageId\":\"m1\",\"body\":\"hi\",\"from\":{\"kind\":\"agent\"}}]", "m1", 1).unwrap_or("").contains("\"agent\""), true)
  assert_eq(extract_first_message_body_json("[{\"sequence\":1,\"messageId\":\"m2\",\"body\":\"hi\"}]", "m1", 1), None)
  assert_eq(extract_reuse_envelope_json("[{\"messageId\":\"m1\",\"sequence\":5,\"from\":{\"kind\":\"user\"}}]", "m1", "2026-01-01T00:00:00Z").unwrap_or("").contains("\"sequence\":5"), true)
  assert_eq(extract_reuse_envelope_json("[]", "m1", "2026-01-01T00:00:00Z"), None)
}
