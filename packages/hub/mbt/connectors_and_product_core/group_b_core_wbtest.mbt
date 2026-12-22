///|
/// White-box unit tests covering `product_post_commit.mbt`, `better_auth_policy.mbt`,
/// `app_connectors_plan.mbt`, and `memory_organizer_plan.mbt`.

///|
test "product_post_commit covers about events, notices, launch gate, wake, diff" {
  assert_eq(post_commit_channel_about_event(false, 1.0, false), "")
  assert_eq(post_commit_channel_about_event(true, 0.0, false), "")
  assert_eq(post_commit_channel_about_event(true, 1.0, false), "first_message")
  assert_eq(post_commit_channel_about_event(true, 2.0, true), "final_turn")
  assert_eq(post_commit_channel_about_event(true, 2.0, false), "new_message")

  assert_eq(post_commit_public_error_code("ok_code.1-a"), "ok_code.1-a")
  assert_eq(post_commit_public_error_code(""), "")
  assert_eq(post_commit_public_error_code("Bad"), "")
  assert_eq(post_commit_public_error_code("bad!"), "")

  assert_true(str_contains(post_commit_unconfirmed_launch_notice("d1", true, 3, true, false, "", ""), "No Agent was started"))
  assert_true(str_contains(post_commit_unconfirmed_launch_notice("d1", true, 3, false, false, "", ""), "Check which summons"))
  assert_true(str_contains(post_commit_unconfirmed_launch_notice("d1", false, 0, false, true, "No env", "registration_not_found"), "No env (registration_not_found)"))
  assert_true(str_contains(post_commit_unconfirmed_launch_notice("d1", false, 0, false, false, "", "some_err"), "(some_err)"))
  assert_true(str_contains(post_commit_unconfirmed_launch_notice("d1", false, 0, false, false, "", ""), "Diagnostic reference: d1"))

  assert_true(post_commit_control_finishes_before_response("retired_control_syntax", false, false, false, 0, 0, 0, 0, 0, false))
  assert_true(post_commit_control_finishes_before_response("", false, false, false, 0, 0, 0, 0, 0, true))
  assert_false(post_commit_control_finishes_before_response("", false, false, false, 0, 0, 0, 0, 0, false))
  assert_true(post_commit_wakes_resting_instances(false, false, false, false, 0, false, 0, 0, 0))
  assert_false(post_commit_wakes_resting_instances(true, false, false, false, 0, false, 0, 0, 0))

  let rej = "[{\"mentionOnly\":true,\"origCode\":\"x\"},{\"mentionOnly\":false,\"origCode\":\"registration_not_found\",\"resolvedCode\":\"registration_not_found\",\"reason\":\"no\"},{\"mentionOnly\":false,\"origCode\":\"registration_quota_exhausted\",\"resolvedCode\":\"registration_quota_exhausted\",\"reason\":\"quota\",\"sourceMention\":\"@a\",\"quotaRetryId\":\"q1\",\"selectionIndex\":0},{\"mentionOnly\":false,\"origCode\":\"registration_daemon_offline\",\"resolvedCode\":\"registration_daemon_offline\",\"reason\":\"off\",\"sourceMention\":\"@b\",\"offline\":[\"m1\"]},{\"mentionOnly\":false,\"origCode\":\"registration_daemon_offline\",\"resolvedCode\":\"registration_daemon_offline\",\"reason\":\"off2\",\"sourceMention\":\"@c\"},{\"mentionOnly\":false,\"origCode\":\"other\",\"resolvedCode\":\"other\",\"reason\":\"r\",\"sourceMention\":\"@d\"},{\"mentionOnly\":false,\"origCode\":\"other\",\"resolvedCode\":\"other\",\"reason\":\"r\",\"sourceMention\":\"@e\"}]"
  let notices = post_commit_plan_rejection_notices_json(rej, true, "user", "m1", "qkind", "okind", "lkind")
  assert_true(str_contains(notices, "xmatrixQuotaRetryId"))
  assert_true(str_contains(notices, "receiptTarget"))

  assert_true(str_contains(post_commit_plan_launch_gate_json("{\"hasStop\":true}"), "\"skip\""))
  assert_true(str_contains(post_commit_plan_launch_gate_json("{\"lifecycleCount\":1,\"launchesLen\":0,\"remainingInstanceMentions\":0}"), "\"skip\""))
  assert_true(str_contains(post_commit_plan_launch_gate_json("{\"hasRetiredLaunch\":true}"), "\"retired_notice\""))
  assert_true(str_contains(post_commit_plan_launch_gate_json("{\"directMention\":false,\"senderKind\":\"agent\",\"sequence\":2}"), "\"skip\""))
  assert_true(str_contains(post_commit_plan_launch_gate_json("{\"directMention\":true,\"senderKind\":\"user\",\"sequence\":2}"), "\"proceed\""))

  assert_true(str_contains(post_commit_plan_resting_wake_json(false, false, "", "", "m1"), "\"wake\":false"))
  assert_true(str_contains(post_commit_plan_resting_wake_json(true, true, "live", "", "m1"), "\"wake\":false"))
  assert_true(str_contains(post_commit_plan_resting_wake_json(true, true, "resting", "inst1", "m1"), "\"targetInstanceId\":\"inst1\""))
  assert_true(str_contains(post_commit_plan_resting_wake_json(true, false, "", "", "m1"), "\"wake\":true"))

  assert_true(str_contains(post_commit_plan_post_launch_fallback_json("{\"selectionCount\":1}"), "\"earlyReturn\":true"))
  assert_true(str_contains(post_commit_plan_post_launch_fallback_json("{\"selectionCount\":0,\"hasSequence\":true,\"sequence\":2,\"senderKind\":\"user\",\"workTargetMode\":\"none\",\"isAutoSummonCandidate\":true}"), "\"autoSummon\":true"))

  assert_true(str_contains(post_commit_build_norn_refusal_wake_json("m1", "", "user", "", "req"), "\"wake\":false"))
  assert_true(str_contains(post_commit_build_norn_refusal_wake_json("m1", "2026-01-01", "agent", "inst1", "reqKey"), "\"reqKey\":\"inst1\""))
  assert_true(str_contains(post_commit_build_first_summon_cmd_json("ch1", "m1", "sm1", "u1", "claude", ""), "@claude"))
  assert_true(str_contains(post_commit_build_first_summon_cmd_json("ch1", "m1", "sm1", "u1", "claude", " @claude model:x "), "@claude model:x"))
  assert_eq(post_commit_diff_string_arrays_json("[\"a\",\"b\"]", "[\"b\",\"c\"]"), "[\"c\"]")
  assert_true(str_contains(post_commit_plan_message_dispatch_json("{\"voiceHandoff\":true}"), "\"mode\":\"voice\""))
  assert_true(str_contains(post_commit_plan_message_dispatch_json("{\"messageKind\":\"xmatrix.other\"}"), "\"mode\":\"skip\""))
  let normal_msg = post_commit_plan_message_dispatch_json("{\"senderKind\":\"agent\",\"senderRunId\":\"r1\",\"hasSequence\":true,\"sequence\":1,\"pageRefsLen\":0,\"hasReplyOrigin\":true,\"hasConnectorCommands\":true,\"hasNornRun\":true,\"refused\":\"retired_control_syntax\",\"actorUserId\":\"u1\",\"collabBlocksLen\":1}")
  assert_true(str_contains(normal_msg, "\"firstReply\":true"))
  assert_true(str_contains(normal_msg, "\"nameDiscussion\":true"))
  let edit_msg = post_commit_plan_edit_dispatch_json("{\"messageId\":\"m1\",\"editedAt\":\"t1\",\"hasLaunchRejections\":false,\"prevCollabLen\":1,\"hasBirthplace\":true,\"nextNorn\":true,\"nextRefused\":\"retired_control_syntax\",\"wokenCount\":0,\"summonMentionsLen\":0,\"isAutoSummonCandidate\":true}")
  assert_true(str_contains(edit_msg, "\"autoSummon\":true"))
  assert_true(str_contains(edit_msg, "\"retiredControl\":true"))
}

///|
test "better_auth_policy covers callbacks, errors, apple hook, sessions, email" {
  assert_true(better_auth_is_social_callback_path("/api/auth/callback/google"))
  assert_true(better_auth_is_social_callback_path("/api/auth/callback/github"))
  assert_false(better_auth_is_social_callback_path("/api/auth/callback/apple"))

  assert_true(str_contains(better_auth_classify_error_json("email_config", 0, "no key", "EMAIL_BAD"), "EMAIL_BAD"))
  assert_true(str_contains(better_auth_classify_error_json("api_error", 401, "", "BAD"), "Better Auth request failed"))
  assert_true(str_contains(better_auth_classify_error_json("unknown", 0, "", ""), "temporarily unavailable"))

  assert_true(str_contains(better_auth_normalize_http_error_json(502, "{}"), "temporarily unavailable"))
  assert_true(str_contains(better_auth_normalize_http_error_json(400, "{\"message\":\"bad\",\"code\":\"C\"}"), "\"code\":\"C\""))
  assert_true(str_contains(better_auth_normalize_http_error_json(400, "{\"error\":\"err\"}"), "\"err\""))
  assert_true(str_contains(better_auth_normalize_http_error_json(400, "{}"), "Better Auth request failed"))

  assert_true(str_contains(better_auth_apple_hook_decision_json("/sign-in/social", "apple", false, "", "https://app"), "APPLE_REDIRECT_NOT_SUPPORTED"))
  assert_true(str_contains(better_auth_apple_hook_decision_json("/callback/:id", "", false, "apple", "https://app"), "oauth_provider_not_found"))
  assert_true(str_contains(better_auth_apple_hook_decision_json("/sign-in/social", "apple", true, "", "https://app"), "\"allow\""))

  assert_eq(better_auth_dedup_origins_json("[\"https://a\",\"https://b\"]", "https://b", "[\"https://c\"]"), "[\"https://a\",\"https://b\",\"https://c\"]")

  assert_true(str_contains(better_auth_validate_otp_response_json("{\"twoFactorRedirect\":true}", "TWO_FACTOR_REQUIRED"), "403"))
  assert_true(str_contains(better_auth_validate_otp_response_json("{\"token\":\"t1\",\"user\":{\"id\":\"u1\",\"email\":\"a@b.c\",\"name\":\"Al\",\"image\":\"https://img\"}}", "2FA"), "\"avatarUrl\":\"https://img\""))
  assert_true(str_contains(better_auth_validate_otp_response_json("{}", "2FA"), "503"))

  assert_true(str_contains(better_auth_validate_refresh_response_json("null", "fb"), "401"))
  assert_true(str_contains(better_auth_validate_refresh_response_json("{\"user\":{}}", "fb"), "401"))
  assert_true(str_contains(better_auth_validate_refresh_response_json("{\"user\":{\"id\":\"u1\",\"email\":\"a@b.c\"}}", "fb"), "\"sessionToken\":\"fb\""))
  assert_true(str_contains(better_auth_validate_refresh_response_json("{\"user\":{\"id\":\"u1\",\"email\":\"a@b.c\"},\"session\":{\"token\":\"new\"}}", "fb"), "\"sessionToken\":\"new\""))

  assert_true(str_contains(better_auth_validate_cookie_session_json("null"), "\"ok\":false"))
  assert_true(str_contains(better_auth_validate_cookie_session_json("{\"user\":{\"id\":\"u1\",\"email\":\"a@b.c\",\"createdAt\":\"2026-01-01\"}}"), "\"createdAtRaw\""))
  assert_true(str_contains(better_auth_validate_cookie_session_json("{\"user\":{}}"), "\"ok\":false"))

  assert_true(str_contains(better_auth_resolve_exchanged_user_json("{\"id\":\"u1\",\"email\":\"a@b.c\"}", true, "{\"id\":\"u2\",\"email\":\"a@b.c\"}"), "mismatch"))
  assert_true(str_contains(better_auth_resolve_exchanged_user_json("{\"id\":\"u1\",\"email\":\"a@b.c\"}", true, "{\"id\":\"u1\",\"email\":\"a@b.c\",\"name\":\"N\"}"), "\"ok\":true"))
  assert_true(str_contains(better_auth_resolve_exchanged_user_json("{\"id\":\"u1\",\"email\":\"a@b.c\"}", false, "null"), "\"ok\":true"))

  let mail = better_auth_build_login_code_email_json("a+b@x.com", "123456", "https://app/login")
  assert_true(str_contains(mail, "Your xMatrix sign-in code"))
  assert_true(str_contains(mail, "123456"))
  assert_true(str_contains(better_auth_build_social_providers_json("gid", "gsec", "ghid", "ghsec", "sh.xmatrix.app"), "\"google\""))
  assert_false(str_contains(better_auth_build_social_providers_json("", "", "", "", "sh.xmatrix.app"), "\"google\""))
  assert_eq(better_auth_validate_redirect_url("{\"url\":\"https://x\"}"), "https://x")
  assert_eq(better_auth_validate_redirect_url("{}"), "")
  assert_eq(better_auth_validate_jwt_token("{\"token\":\"jwt1\"}"), "jwt1")
  assert_eq(better_auth_validate_jwt_token("{}"), "")
  assert_true(str_contains(better_auth_session_exchange_meta_json(1000.0, "Alice", "a@b.c"), "\"name\":\"Alice\""))
  assert_true(str_contains(better_auth_session_exchange_meta_json(1000.0, "", "a@b.c"), "\"name\":\"a@b.c\""))
}

///|
test "app_connectors_plan covers github paths, urls, tokens, admin checks, action http" {
  assert_true(str_contains(app_conn_sender_snapshot_json("github", "GitHub"), "app:github"))
  assert_eq(app_conn_repo_path("o/1", "r 2"), "/repos/o%2F1/r%202")
  assert_eq(app_conn_contents_path("o", "r", "docs/a b.md", true, "main"), "/repos/o/r/contents/docs/a%20b.md?ref=main")
  assert_eq(app_conn_contents_path("o", "r", "a.md", false, ""), "/repos/o/r/contents/a.md")
  assert_eq(app_conn_build_fetch_url("https://api.github.com/", "/user"), "https://api.github.com/user")
  assert_eq(app_conn_build_fetch_url("", "user"), "https://api.github.com/user")
  assert_eq(app_conn_build_fetch_url("", "https://other/x"), "https://other/x")
  assert_eq(app_conn_extract_installation_id("{\"id\":123}"), "123")
  assert_eq(app_conn_extract_installation_id("{\"id\":\"456\"}"), "456")
  assert_eq(app_conn_extract_installation_id("{}"), "")
  assert_eq(app_conn_extract_target_id("{\"account\":{\"id\":99}}"), "99")
  assert_eq(app_conn_extract_target_id("{}"), "")
  assert_true(str_contains(app_conn_parse_access_token_json("{\"token\":\"t1\",\"expires_at\":\"2026\",\"repositories\":[{\"full_name\":\"o/r\"}]}"), "o/r"))
  assert_true(str_contains(app_conn_parse_access_token_json("{}"), "github_installation_token_missing"))
  assert_true(app_conn_check_linker_admin("{\"user\":{\"id\":7},\"permission\":\"admin\"}", 7.0))
  assert_false(app_conn_check_linker_admin("{\"user\":{\"id\":7},\"permission\":\"write\"}", 7.0))
  assert_true(str_contains(app_conn_check_admin_repos_page_json("{\"repositories\":[{\"id\":1,\"permissions\":{\"admin\":true}}]}"), "\"count\":1"))
  assert_true(str_contains(app_conn_check_admin_repos_page_json("{\"repositories\":[{\"id\":1,\"permissions\":{\"admin\":false}}]}"), "\"ok\":false"))
  assert_true(str_contains(app_conn_check_admin_repos_page_json("{\"repositories\":[{}]}"), "\"ok\":false"))
  assert_true(app_conn_check_repo_probe_match("[\"Org/Repo\"]", "org", "repo"))
  assert_false(app_conn_check_repo_probe_match("[\"Org/Other\"]", "org", "repo"))
  assert_true(str_contains(app_conn_extract_pr_facts_json("{\"head\":{\"sha\":\"abc\"},\"title\":\"PR\",\"state\":\"open\",\"pull_request\":{\"url\":\"u\"},\"default_branch\":\"dev\",\"description\":\"desc\"}"), "\"isPullRequest\":true"))
  assert_true(str_contains(app_conn_build_action_http_json("{\"kind\":\"create_issue\",\"repository\":{\"owner\":\"o\",\"repo\":\"r\"},\"title\":\"T\",\"body\":\"B\"}"), "/repos/o/r/issues"))
  assert_true(str_contains(app_conn_build_action_http_json("{\"kind\":\"rerun_failed_jobs\",\"repository\":{\"owner\":\"o\",\"repo\":\"r\"},\"runId\":9}"), "rerun-failed-jobs"))
  assert_true(str_contains(app_conn_build_action_http_json("{\"kind\":\"dispatch_workflow\",\"repository\":{\"owner\":\"o\",\"repo\":\"r\"},\"workflowId\":\"ci.yml\",\"ref\":\"main\",\"inputs\":{\"a\":\"1\"}}"), "dispatches"))
  assert_true(str_contains(app_conn_build_action_http_json("{\"kind\":\"merge\",\"issueRef\":{\"owner\":\"o\",\"repo\":\"r\",\"issueNumber\":3},\"method\":\"squash\"}"), "squash"))
  assert_true(str_contains(app_conn_build_action_http_json("{\"kind\":\"review\",\"issueRef\":{\"owner\":\"o\",\"repo\":\"r\",\"issueNumber\":3},\"event\":\"APPROVE\",\"body\":\"LGTM\"}"), "APPROVE"))
  assert_true(str_contains(app_conn_build_action_http_json("{\"kind\":\"update_issue_state\",\"issueRef\":{\"owner\":\"o\",\"repo\":\"r\",\"issueNumber\":3},\"state\":\"closed\"}"), "PATCH"))
  assert_true(str_contains(app_conn_build_action_http_json("{\"kind\":\"comment\",\"issueRef\":{\"owner\":\"o\",\"repo\":\"r\",\"issueNumber\":3},\"commentBody\":\"hi\"}"), "/comments"))
  assert_true(str_contains(app_conn_build_action_http_json("{\"kind\":\"unknown\"}"), "\"ok\":false"))
  assert_true(str_contains(app_conn_build_jwt_parts_json("12345", 1000.0), "RS256"))
  assert_eq(app_conn_validate_completion_source("linear", "github-organizations", ""), "connector_completion_source_unsupported")
  assert_eq(app_conn_validate_completion_source("github", "github-repositories", "  "), "connector_completion_parent_required")
  assert_eq(app_conn_validate_completion_source("github", "github-organizations", ""), "")
  assert_true(str_contains(app_conn_build_token_request_json("[\"r1\",\"\"]", "{\"contents\":\"read\"}"), "repositories"))
  assert_eq(app_conn_build_token_request_json("[]", "{}"), "")
  assert_true(str_contains(app_conn_build_delegated_perms_json("code-scanning"), "security_events"))
  assert_false(str_contains(app_conn_build_delegated_perms_json(""), "security_events"))
}

///|
test "memory_organizer_plan covers instructions, fitting, filtering, eligibility, access" {
  assert_true(str_contains(memory_org_triage_instruction("zh", true), "Simplified Chinese"))
  assert_true(str_contains(memory_org_triage_instruction("en", false), "English"))
  assert_true(str_contains(memory_org_reconcile_instruction("zh"), "Simplified Chinese"))
  assert_true(str_contains(memory_org_reconcile_instruction("en"), "English"))
  assert_eq(memory_org_fit_recent_lines("HDR", "[\"line1\",\"line2\",\"line3\"]", 18), "HDR\nline2\nline3")
  assert_true(str_contains(memory_org_format_flow_messages_json("[{\"body\":\"  \",\"sequence\":1},{\"body\":\"hello world\",\"sequence\":2,\"who\":\"Alice\"}]", 5), "hello …"))
  assert_true(str_contains(memory_org_format_flow_messages_json("[{\"body\":\"\"}]", 50), "\"ok\":false"))
  let hdr = memory_org_build_triage_header_json("general", "open", "[{\"pageId\":\"p1\",\"accessMode\":\"open\",\"readOnly\":true,\"parentPageId\":null,\"title\":\"Docs\",\"headings\":[\"Intro (#h1)\"]}]", "- p1")
  assert_true(str_contains(hdr, "read-only-ref"))
  assert_true(str_contains(hdr, "Sections: Intro (#h1)"))

  assert_true(str_contains(memory_org_plan_eligibility_outcome_json("run_organizer", 60000.0, 70000.0, 60000.0, 70000.0, false, 5000.0, 30000.0), "\"run\":true"))
  assert_true(str_contains(memory_org_plan_eligibility_outcome_json("defer_in_flight", 60000.0, 1000.0, 60000.0, 70000.0, false, 5000.0, 30000.0), "5000"))
  assert_true(str_contains(memory_org_plan_eligibility_outcome_json("defer_active_churn", 60000.0, 50000.0, 60000.0, 70000.0, true, 5000.0, 30000.0), "30000"))
  assert_true(str_contains(memory_org_plan_eligibility_outcome_json("defer_active_churn", 60000.0, 50000.0, 60000.0, 70000.0, false, 5000.0, 30000.0), "10000"))
  assert_true(str_contains(memory_org_plan_eligibility_outcome_json("defer_cooldown", 60000.0, 70000.0, 60000.0, 20000.0, false, 5000.0, 30000.0), "40000"))
  assert_true(str_contains(memory_org_plan_eligibility_outcome_json("skip", 60000.0, 70000.0, 60000.0, 70000.0, false, 5000.0, 30000.0), "not_eligible"))

  let pages = "[{\"pageId\":\"p1\",\"parentPageId\":null,\"title\":\"Open\",\"accessMode\":\"open\",\"canEdit\":true,\"summary\":{\"text\":\"s\"}},{\"pageId\":\"p2\",\"parentPageId\":\"p1\",\"title\":\"Priv\",\"accessMode\":\"restricted\",\"effectivelyRestricted\":true,\"canEdit\":true,\"headRevision\":2,\"updatedAt\":\"2026\",\"body\":\"b\"}]"
  assert_false(str_contains(memory_org_filter_visible_pages_json("open", pages, "[]", false), "p2"))
  assert_true(str_contains(memory_org_filter_visible_pages_json("closed", pages, "[\"p2\"]", true), "\"readOnly\":true"))
  assert_eq(memory_org_order_machine_indices_json("[{\"ownerUserId\":\"u1\",\"machineId\":\"m1\"},{\"ownerUserId\":\"u2\",\"machineId\":\"m2\"}]", "u2", "m2"), "[1,0]")
  assert_eq(memory_org_build_initial_access_json("open", "u1", "[\"user:u2\"]"), "[]")
  assert_true(str_contains(memory_org_build_initial_access_json("restricted", "u1", "[\"user:u1\",\"user:u2\",\"agent:a1\"]"), "\"u2\""))
}
