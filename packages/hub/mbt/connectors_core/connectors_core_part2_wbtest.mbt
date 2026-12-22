///|
/// White-box unit tests covering `oauth_core.mbt`, `sentry_actions.mbt`,
/// `gcp_monitoring.mbt`, and `connector_commands.mbt`.

///|
test "oauth_core: grants, scopes, claims, state validation, tokens, refresh" {
  assert_true(oauth_google_grant_info("google").ok)
  assert_true(oauth_google_grant_info("googlesearchconsole").ok)
  assert_true(oauth_google_grant_info("googleadsense").ok)
  assert_true(oauth_google_grant_info("googleadmob").ok)
  assert_true(oauth_google_grant_info("googlecalendar").ok)
  assert_true(oauth_google_grant_info("googleanalytics").ok)
  assert_true(oauth_google_grant_info("googleads").ok)
  assert_true(oauth_google_grant_info("googlebusinessprofile").ok)
  assert_true(oauth_google_grant_info("gcp").ok)
  assert_true(oauth_google_grant_info("googleplay").ok)
  assert_false(oauth_google_grant_info("github").ok)
  assert_eq(oauth_shared_client_prefix("googleplay"), "CONNECTOR_GOOGLE")
  assert_eq(oauth_shared_client_prefix("github"), "CONNECTOR_GITHUB")
  assert_eq(oauth_additional_scopes("googleplay", true, false).length(), 1)
  assert_eq(oauth_additional_scopes("cloudflare", false, true).length(), 2)
  assert_eq(oauth_additional_scopes("github", false, false).length(), 0)
  assert_true(oauth_should_forget_on_disconnect("google", ""))
  assert_true(oauth_should_forget_on_disconnect("gmail", "composio"))
  assert_true(oauth_should_forget_on_disconnect("stripe", "stripe-app"))
  assert_false(oauth_should_forget_on_disconnect("github", ""))
  assert_true(oauth_validate_bitbucket_grant("{\"expires_in\":3600,\"token_type\":\"Bearer\",\"refresh_token\":\"rt\",\"scope\":\"account pullrequest\"}", true).ok)
  assert_false(oauth_validate_bitbucket_grant("{\"expires_in\":0,\"token_type\":\"Bearer\",\"refresh_token\":\"rt\"}", true).ok)
  assert_false(oauth_validate_bitbucket_grant("{\"expires_in\":3600,\"token_type\":\"Bearer\",\"refresh_token\":\"rt\",\"scope\":\"account\"}", true).ok)
  let c1 = oauth_build_authorize_claims("{\"providerId\":\"x\",\"spaceId\":\"s1\",\"userId\":\"u1\",\"nonce\":\"n1\",\"now\":1000,\"pkce\":true,\"clientId\":\"cid\",\"redirectUri\":\"https://r\",\"connectionSnapshot\":{\"connectionVersion\":1,\"credentialVersion\":0,\"connectionGeneration\":\"g\"},\"accountId\":\"123\",\"desktop\":true,\"beta\":true,\"storageScope\":false}")
  assert_true(str_contains(c1, "\"d\":1"))
  let c2 = oauth_build_authorize_claims("{\"providerId\":\"googleplay\",\"spaceId\":\"s1\",\"userId\":\"u1\",\"nonce\":\"n1\",\"now\":1000,\"pkce\":false,\"storageScope\":true}")
  assert_true(str_contains(c2, "\"ss\":1"))
  let c3 = oauth_build_authorize_claims("{\"providerId\":\"stripe\",\"spaceId\":\"s1\",\"userId\":\"u1\",\"nonce\":\"n1\",\"now\":1000,\"pkce\":false,\"clientId\":\"cid\",\"redirectUri\":\"https://r\"}")
  assert_true(str_contains(c3, "authorizationStartedAt"))
  assert_true(oauth_validate_verified_state_claims("{\"providerId\":\"stripe\",\"now\":2000,\"claims\":{\"providerId\":\"stripe\",\"spaceId\":\"s1\",\"userId\":\"u1\",\"connectionSnapshot\":{\"connectionVersion\":1,\"credentialVersion\":0,\"connectionGeneration\":\"g\"},\"authorizationStartedAt\":1500,\"d\":1,\"b\":1}}").ok)
  assert_true(oauth_validate_verified_state_claims("{\"providerId\":\"x\",\"now\":2000,\"claims\":{\"providerId\":\"x\",\"spaceId\":\"s1\",\"userId\":\"u1\",\"connectionSnapshot\":{\"connectionVersion\":1,\"credentialVersion\":0,\"connectionGeneration\":\"g\"},\"accountId\":\"12345\"}}").ok)
  assert_false(oauth_validate_verified_state_claims("{\"providerId\":\"x\",\"now\":2000,\"claims\":{\"providerId\":\"x\",\"spaceId\":\"s1\",\"userId\":\"u1\",\"connectionSnapshot\":{\"connectionVersion\":1,\"credentialVersion\":0,\"connectionGeneration\":\"g\"},\"accountId\":\"0bad\"}}").ok)
  assert_false(oauth_validate_verified_state_claims("{\"providerId\":\"x\",\"now\":2000,\"claims\":{\"purpose\":\"other\",\"providerId\":\"x\",\"spaceId\":\"s1\",\"userId\":\"u1\"}}").ok)
  assert_false(oauth_validate_verified_state_claims("{\"providerId\":\"x\",\"now\":2000,\"claims\":{\"providerId\":\"y\",\"spaceId\":\"s1\",\"userId\":\"u1\"}}").ok)
  assert_false(oauth_validate_verified_state_claims("{\"providerId\":\"stripe\",\"now\":2000,\"claims\":{\"providerId\":\"stripe\",\"spaceId\":\"s1\",\"userId\":\"u1\",\"connectionSnapshot\":{\"connectionVersion\":1,\"credentialVersion\":0,\"connectionGeneration\":\"g\"},\"authorizationStartedAt\":9999}}").ok)
  assert_true(str_contains(oauth_describe_google_token_error("gcp", "{\"error\":\"invalid_grant\",\"error_subtype\":\"invalid_rapt\"}"), "invalid_rapt"))
  assert_true(str_contains(oauth_describe_google_token_error("gcp", "{\"error\":\"invalid_grant\"}"), "expired"))
  assert_true(str_contains(oauth_describe_google_token_error("gcp", "{\"error\":\"invalid_client\"}"), "credentials"))
  assert_true(str_contains(oauth_describe_google_token_error("gcp", "{}"), "failed"))
  assert_eq(oauth_describe_google_token_error("github", "{}"), "")
  assert_true(oauth_build_token_fields("{\"providerId\":\"googleplay\",\"tokenField\":\"oauthToken\",\"managedRefresh\":true,\"managedExpires\":true,\"now\":1000,\"payload\":{\"access_token\":\"t\",\"refresh_token\":\"r\",\"expires_in\":3600,\"scope\":\"s1\"}}").ok)
  assert_true(oauth_build_token_fields("{\"providerId\":\"pagerduty\",\"tokenField\":\"oauthToken\",\"managedRefresh\":true,\"managedExpires\":true,\"now\":1000,\"payload\":{\"access_token\":\"t\",\"scope\":\"read\"}}").ok)
  assert_eq(oauth_extract_provider_context("sentry", "{\"items\":[{\"slug\":\"org1\"}]}"), "{\"organization\":\"org1\"}")
  assert_eq(oauth_extract_provider_context("jira", "{\"items\":[{\"id\":\"c1\",\"url\":\"https://x\"}]}"), "{\"cloudId\":\"c1\",\"siteUrl\":\"https://x\"}")
  assert_eq(oauth_extract_provider_context("other", "{}"), "{}")
  assert_true(oauth_validate_routed_installation("slack", "{\"team\":{\"id\":\"T123\"}}").ok)
  assert_false(oauth_validate_routed_installation("slack", "{\"is_enterprise_install\":true}").ok)
  assert_true(oauth_validate_routed_installation("linear", "{\"data\":{\"organization\":{\"id\":\"org_1\"}}}").ok)
  assert_false(oauth_validate_routed_installation("linear", "{\"errors\":[{}]}").ok)
  assert_false(oauth_validate_routed_installation("slack", "{}").ok)
  assert_false(oauth_plan_refresh_check("{\"providerId\":\"gcp\",\"values\":{\"oauthToken\":\"t\"},\"now\":1000,\"unauthorized\":false,\"hasClient\":true}").ok)
  assert_false(oauth_plan_refresh_check("{\"providerId\":\"bitbucket\",\"values\":{\"oauthToken\":\"t\"},\"now\":1000,\"unauthorized\":false,\"hasClient\":true}").ok)
  assert_false(oauth_plan_refresh_check("{\"providerId\":\"stripe\",\"values\":{\"oauthToken\":\"t\"},\"now\":1000,\"unauthorized\":false,\"hasClient\":true}").ok)
  assert_true(str_contains(oauth_plan_refresh_check("{\"providerId\":\"gcp\",\"values\":{\"oauthToken\":\"t\",\"oauthRefreshToken\":\"r\",\"oauthExpiresAt\":\"99999999\"},\"now\":1000,\"unauthorized\":false,\"hasClient\":true}").payload_json, "skip"))
  assert_true(str_contains(oauth_plan_refresh_check("{\"providerId\":\"notion\",\"values\":{\"oauthRefreshToken\":\"r\"},\"now\":1000,\"unauthorized\":true,\"hasClient\":true}").payload_json, "refresh"))
  assert_false(oauth_plan_refresh_check("{\"providerId\":\"gcp\",\"values\":{\"oauthToken\":\"t\",\"oauthRefreshToken\":\"r\",\"oauthExpiresAt\":\"1000\"},\"now\":1000,\"unauthorized\":false,\"hasClient\":false}").ok)
  assert_false(oauth_plan_refresh_check("{\"providerId\":\"bitbucket\",\"values\":{\"oauthToken\":\"t\",\"oauthRefreshToken\":\"r\",\"oauthExpiresAt\":\"1000\"},\"now\":1000,\"unauthorized\":false,\"hasClient\":false}").ok)
  assert_false(oauth_plan_refresh_check("{\"providerId\":\"stripe\",\"values\":{\"oauthToken\":\"t\",\"oauthRefreshToken\":\"r\",\"stripeUserId\":\"acct_1\",\"oauthExpiresAt\":\"1000\"},\"now\":1000,\"unauthorized\":false,\"hasClient\":false}").ok)
  assert_false(oauth_plan_refresh_check("{\"providerId\":\"sentry\",\"values\":{\"oauthRefreshToken\":\"r\",\"oauthExpiresAt\":\"1000\"},\"now\":1000,\"unauthorized\":false,\"hasClient\":false}").ok)
  assert_true(oauth_plan_refresh_check("{\"providerId\":\"github\",\"values\":{\"oauthRefreshToken\":\"r\",\"oauthExpiresAt\":\"1000\"},\"now\":1000,\"unauthorized\":false,\"hasClient\":false}").ok)
  assert_true(str_contains(oauth_build_authorize_params("{\"flow\":\"vercel-integration\",\"state\":\"st\"}"), "state"))
  assert_true(str_contains(oauth_build_authorize_params("{\"flow\":\"stripe-app\",\"state\":\"st\",\"clientId\":\"c\",\"redirectUri\":\"u\"}"), "client_id"))
  assert_true(str_contains(oauth_build_authorize_params("{\"flow\":\"\",\"state\":\"st\",\"clientId\":\"c\",\"redirectUri\":\"u\",\"scopes\":[\"a\",\"b\"],\"scopeSeparator\":\" \",\"extraAuthorizeParams\":{\"access_type\":\"offline\"},\"codeChallenge\":\"cc\"}"), "code_challenge"))
  assert_true(oauth_check_token_payload("github", "GitHub", "{\"access_token\":\"tok\"}").ok)
  assert_false(oauth_check_token_payload("github", "GitHub", "{\"error\":\"bad\"}").ok)
  assert_false(oauth_check_token_payload("x", "X", "{\"ok\":false}").ok)
}

///|
test "sentry_actions: parsing, stack frames, lists, dsn, teams, projects" {
  assert_true(sentry_is_group_id("12345"))
  assert_false(sentry_is_group_id("0123"))
  assert_true(sentry_parse_action("read_issue", "web-1a", "").ok)
  assert_false(sentry_parse_action("read_issue", "0123", "").ok)
  assert_true(sentry_parse_action("list_issues", "*", "is:unresolved").ok)
  assert_true(sentry_parse_action("list_issues", "web", "is:unresolved").ok)
  assert_false(sentry_parse_action("list_issues", "BAD!", "").ok)
  assert_true(sentry_parse_action("list_projects", "*", "").ok)
  assert_false(sentry_parse_action("list_projects", "web", "").ok)
  assert_true(sentry_parse_action("get_dsn", "billing-api", "").ok)
  assert_false(sentry_parse_action("get_dsn", "bad", "extra").ok)
  assert_true(sentry_parse_action("create_project", "billing-api", "platform=rust team=core name=\"Billing API\"").ok)
  assert_true(sentry_parse_action("create_project", "billing-api", "name='Billing'").ok)
  assert_true(sentry_parse_action("create_project", "billing-api", "").ok)
  assert_false(sentry_parse_action("create_project", "BAD!", "").ok)
  assert_false(sentry_parse_action("create_project", "billing-api", "bad=1").ok)
  assert_false(sentry_parse_action("create_project", "billing-api", "platform=rust platform=node").ok)
  assert_false(sentry_parse_action("create_project", "billing-api", "platform=BAD!").ok)
  assert_false(sentry_parse_action("create_project", "billing-api", "team=BAD!").ok)
  assert_true(sentry_parse_action("resolve", "web-1a", "").ok)
  assert_false(sentry_parse_action("resolve", "!bad", "").ok)
  // Exception context with mapped + raw frames + source callers
  let frames_arr : Array[Json] = []
  for i = 0; i < 25; i = i + 1 {
    let fname = if i == 1 { "src/app.ts" } else { "node_modules/pkg/index.js" }
    frames_arr.push(
      Json::object(
        Map([
          ("module", Json::string("mod")),
          ("function", Json::string("fn" + i.to_string())),
          ("filename", Json::string(fname)),
          ("lineNo", Json::number((i + 1).to_double())),
          ("colNo", Json::number(2.0)),
        ]),
      ),
    )
  }
  let raw_frames = Json::array([
    Json::object(
      Map([
        ("absPath", Json::string("https://cdn.example.com/app.js?tok=1#h")),
        ("lineno", Json::number(10.0)),
        ("colno", Json::number(5.0)),
      ]),
    ),
    Json::object(Map([("filename", Json::string("app:///dist/main.js"))])),
    Json::object(Map([("filename", Json::string("relative/path.js"))])),
    Json::object(Map([("filename", Json::string("https://user:pass@evil.com/a.js"))])),
  ])
  let entries = Json::array([
    Json::object(Map([("type", Json::string("breadcrumbs"))])),
    Json::object(
      Map([
        ("type", Json::string("exception")),
        (
          "data",
          Json::object(
            Map([
              (
                "values",
                Json::array([
                  Json::object(
                    Map([
                      ("type", Json::string("TypeError")),
                      ("value", Json::object(Map([("", Json::string("boom"))]))),
                      ("stacktrace", Json::object(Map([("frames", Json::array(frames_arr))]))),
                      ("rawStacktrace", Json::object(Map([("frames", raw_frames)]))),
                    ]),
                  ),
                  Json::object(
                    Map([
                      ("type", Json::string("Err2")),
                      ("rawStacktrace", Json::object(Map([("frames", raw_frames)]))),
                    ]),
                  ),
                ]),
              ),
            ]),
          ),
        ),
      ]),
    ),
  ]).stringify()
  let exc = sentry_extract_exception_context(entries, "{\"1:0\":\"Mechanism: unhandled\"}")
  assert_true(exc.ok)
  assert_true(str_contains(exc.payload_json, "Generated frame:"))
  assert_false(sentry_extract_exception_context("{}", "{}").ok)
  // Validate issue/event
  assert_true(sentry_validate_issue_event("123", "WEB-1", "{\"id\":\"123\",\"shortId\":\"WEB-1\",\"title\":\"T\",\"status\":\"unresolved\",\"culprit\":\"c\"}", "{\"groupID\":\"123\",\"eventID\":\"0123456789abcdef0123456789abcdef\",\"platform\":\"node\"}").ok)
  assert_false(sentry_validate_issue_event("123", "WEB-1", "{\"id\":\"999\",\"title\":\"T\",\"status\":\"ok\"}", "{}").ok)
  assert_false(sentry_validate_issue_event("123", "WEB-1", "{\"id\":\"123\",\"shortId\":\"WEB-1\",\"title\":\"T\",\"status\":\"ok\"}", "{\"groupID\":\"123\",\"eventID\":\"short\"}").ok)
  // Issue/project lists, DSN, team, created project
  assert_true(sentry_format_issue_list("*", "q", "[{\"shortId\":\"WEB-1\",\"title\":\"Crash\",\"level\":\"error\",\"status\":\"unresolved\",\"count\":\"5\",\"userCount\":2,\"firstSeen\":\"t1\",\"lastSeen\":\"t2\"}]").ok)
  assert_true(sentry_format_issue_list("web", "q", "[]").ok)
  assert_false(sentry_format_issue_list("web", "q", "[{\"bad\":1}]").ok)
  assert_false(sentry_format_issue_list("web", "q", "{}").ok)
  assert_true(sentry_format_project_list("org1", "[{\"slug\":\"web\",\"name\":\"Web\",\"platform\":\"javascript\"}]").ok)
  assert_true(sentry_format_project_list("org1", "[]").ok)
  assert_false(sentry_format_project_list("org1", "[{\"slug\":\"!\"}]").ok)
  assert_false(sentry_format_project_list("org1", "{}").ok)
  assert_true(sentry_select_public_dsn("[{\"isActive\":false},{\"isActive\":true,\"label\":\"Default\",\"dsn\":{\"public\":\"https://0123456789abcdef@o1.ingest.sentry.io/42\"}}]", false, "web").ok)
  assert_true(sentry_select_public_dsn("[{\"dsn\":{\"public\":\"http://0123456789abcdef@localhost:9000/42\"}}]", true, "web").ok)
  assert_false(sentry_select_public_dsn("[{\"dsn\":{\"public\":\"https://user:pass@o1.ingest.sentry.io/42\"}}]", false, "web").ok)
  assert_false(sentry_select_public_dsn("{}", false, "web").ok)
  assert_true(sentry_select_team("[{\"slug\":\"core\"}]", "org1").ok)
  assert_false(sentry_select_team("[]", "org1").ok)
  assert_false(sentry_select_team("[{\"slug\":\"a\"},{\"slug\":\"b\"}]", "org1").ok)
  assert_false(sentry_select_team("{}", "org1").ok)
  assert_true(sentry_validate_created_project("{\"slug\":\"web\",\"name\":\"Web\"}", "web", "").ok)
  assert_false(sentry_validate_created_project("{\"slug\":\"other\"}", "web", "").ok)
}

///|
test "gcp_monitoring and connector_commands" {
  // GCP uptime checks
  let cu_http = gcp_mon_parse_create_uptime_check("my-proj-1", "{\"displayName\":\"Home\",\"host\":\"example.com\",\"protocol\":\"https\",\"port\":443,\"path\":\"/health\",\"period\":\"60s\",\"timeout\":\"10s\",\"selectedRegions\":[\"USA\",\"EUROPE\"],\"acceptedResponseStatusCodes\":[200,204]}")
  assert_true(cu_http.ok)
  let cu_tcp = gcp_mon_parse_create_uptime_check("my-proj-1", "{\"displayName\":\"DB\",\"host\":\"8.8.8.8\",\"protocol\":\"tcp\",\"port\":5432}")
  assert_true(cu_tcp.ok)
  assert_false(gcp_mon_parse_create_uptime_check("my-proj-1", "{\"displayName\":\"\",\"host\":\"example.com\"}").ok)
  assert_false(gcp_mon_parse_create_uptime_check("my-proj-1", "{\"displayName\":\"H\",\"host\":\"127.0.0.1\"}").ok)
  assert_false(gcp_mon_parse_create_uptime_check("my-proj-1", "{\"displayName\":\"H\",\"host\":\"example.com\",\"protocol\":\"ftp\"}").ok)
  assert_false(gcp_mon_parse_create_uptime_check("my-proj-1", "{\"displayName\":\"H\",\"host\":\"example.com\",\"port\":99999}").ok)
  assert_false(gcp_mon_parse_create_uptime_check("my-proj-1", "{\"displayName\":\"H\",\"host\":\"example.com\",\"period\":\"15s\"}").ok)
  assert_false(gcp_mon_parse_create_uptime_check("my-proj-1", "{\"displayName\":\"H\",\"host\":\"example.com\",\"timeout\":\"90s\"}").ok)
  assert_false(gcp_mon_parse_create_uptime_check("my-proj-1", "{\"displayName\":\"H\",\"host\":\"example.com\",\"path\":\"no-slash\"}").ok)
  assert_false(gcp_mon_parse_create_uptime_check("my-proj-1", "{\"displayName\":\"H\",\"host\":\"example.com\",\"acceptedResponseStatusCodes\":[99]}").ok)
  assert_false(gcp_mon_parse_create_uptime_check("my-proj-1", "{\"displayName\":\"H\",\"host\":\"example.com\",\"selectedRegions\":[\"MARS\"]}").ok)
  // Update uptime check + merge
  assert_true(gcp_mon_parse_update_uptime_check("my-proj-1", "c1", "{\"displayName\":\"New\",\"port\":8443,\"path\":\"/ok\",\"period\":\"300s\",\"timeout\":\"20s\",\"selectedRegions\":[\"USA\"],\"acceptedResponseStatusCodes\":[200]}").ok)
  assert_false(gcp_mon_parse_update_uptime_check("my-proj-1", "c1", "{}").ok)
  assert_true(gcp_mon_merge_update_uptime_check("{\"httpCheck\":{\"port\":443,\"path\":\"/\"}}", "{\"displayName\":\"N\",\"period\":\"60s\",\"timeout\":\"10s\",\"selectedRegions\":[\"USA\"],\"port\":8080,\"path\":\"/h\",\"acceptedResponseStatusCodes\":[{\"statusValue\":200}]}").ok)
  assert_true(gcp_mon_merge_update_uptime_check("{\"tcpCheck\":{\"port\":443}}", "{\"port\":5432}").ok)
  assert_false(gcp_mon_merge_update_uptime_check("{\"tcpCheck\":{\"port\":443}}", "{\"path\":\"/\"}").ok)
  assert_false(gcp_mon_merge_update_uptime_check("{}", "{\"port\":80}").ok)
  // Notification channels
  assert_true(gcp_mon_parse_create_notification_channel("my-proj-1", "{\"type\":\"webhook_tokenauth\",\"displayName\":\"X\",\"target\":\"xmatrix\",\"enabled\":true}").ok)
  assert_true(gcp_mon_parse_create_notification_channel("my-proj-1", "{\"type\":\"webhook_tokenauth\",\"displayName\":\"X\",\"url\":\"https://hooks.example.com/a\"}").ok)
  assert_true(gcp_mon_parse_create_notification_channel("my-proj-1", "{\"type\":\"email\",\"displayName\":\"E\",\"emailAddress\":\"ops@example.com\",\"enabled\":false}").ok)
  assert_false(gcp_mon_parse_create_notification_channel("my-proj-1", "{\"type\":\"sms\",\"displayName\":\"E\"}").ok)
  assert_false(gcp_mon_parse_create_notification_channel("my-proj-1", "{\"type\":\"webhook_tokenauth\",\"displayName\":\"X\",\"emailAddress\":\"a@b.c\"}").ok)
  assert_false(gcp_mon_parse_create_notification_channel("my-proj-1", "{\"type\":\"webhook_tokenauth\",\"displayName\":\"X\",\"target\":\"other\"}").ok)
  assert_false(gcp_mon_parse_create_notification_channel("my-proj-1", "{\"type\":\"webhook_tokenauth\",\"displayName\":\"X\",\"target\":\"xmatrix\",\"url\":\"https://a.com\"}").ok)
  assert_false(gcp_mon_parse_create_notification_channel("my-proj-1", "{\"type\":\"email\",\"displayName\":\"E\",\"url\":\"https://a.com\"}").ok)
  assert_false(gcp_mon_parse_create_notification_channel("my-proj-1", "{\"type\":\"email\",\"displayName\":\"E\",\"emailAddress\":\"bad\"}").ok)
  // Alert policies
  assert_true(gcp_mon_parse_alert_policy("my-proj-1", "", "{\"displayName\":\"P\",\"combiner\":\"AND\",\"enabled\":true,\"notificationChannels\":[\"projects/my-proj-1/notificationChannels/ch1\"],\"documentation\":\"doc\",\"autoClose\":\"1800s\",\"uptimeCheckId\":\"chk1\",\"duration\":\"60s\",\"thresholdValue\":1,\"comparison\":\"COMPARISON_GT\"}", false).ok)
  assert_true(gcp_mon_parse_alert_policy("my-proj-1", "p1", "{\"conditions\":[{\"displayName\":\"C\",\"filter\":\"metric.type=\\\"x\\\"\",\"comparison\":\"COMPARISON_GE\",\"thresholdValue\":5,\"duration\":\"60s\",\"alignmentPeriod\":\"60s\",\"perSeriesAligner\":\"ALIGN_MEAN\",\"crossSeriesReducer\":\"REDUCE_SUM\"}]}", true).ok)
  assert_false(gcp_mon_parse_alert_policy("my-proj-1", "", "{\"displayName\":\"P\"}", false).ok)
  assert_false(gcp_mon_parse_alert_policy("my-proj-1", "p1", "{}", true).ok)
  assert_false(gcp_mon_parse_alert_policy("my-proj-1", "", "{\"displayName\":\"P\",\"uptimeCheckId\":\"c\",\"conditions\":[]}", false).ok)
  assert_false(gcp_mon_parse_alert_policy("my-proj-1", "", "{\"displayName\":\"P\",\"autoClose\":\"60s\",\"uptimeCheckId\":\"c\"}", false).ok)
  assert_false(gcp_mon_parse_alert_policy("my-proj-1", "", "{\"displayName\":\"P\",\"notificationChannels\":[\"bad\"]}", false).ok)
  // Redact URL & format list rows
  assert_eq(gcp_mon_redact_url("https://hub.example.com/api/connectors/gcp/events/k1?auth_token=sec"), "https://hub.example.com/api/connectors/gcp/events/[redacted]?[redacted]")
  assert_eq(gcp_mon_redact_url("https://a.com/p"), "https://a.com/p")
  assert_eq(gcp_mon_redact_url(""), "-")
  assert_eq(gcp_mon_redact_url("not-a-url"), "(invalid-url)")
  assert_true(str_contains(gcp_mon_format_list_row("uptimeCheckConfigs", "{\"name\":\"n\",\"displayName\":\"d\",\"monitoredResource\":{\"labels\":{\"host\":\"h\"}},\"httpCheck\":{\"useSsl\":true,\"port\":443,\"path\":\"/\"}}"), "https:443/"))
  assert_true(str_contains(gcp_mon_format_list_row("uptimeCheckConfigs", "{\"tcpCheck\":{\"port\":80}}"), "tcp:80"))
  assert_true(str_contains(gcp_mon_format_list_row("notificationChannels", "{\"name\":\"n\",\"enabled\":false,\"labels\":{\"url\":\"https://a.com/x?k=1\"}}"), "disabled"))
  assert_true(str_contains(gcp_mon_format_list_row("notificationChannels", "{\"name\":\"n\",\"labels\":{\"email_address\":\"a@b.c\"}}"), "a@\u{200B}b.c"))
  // Connector commands
  assert_eq(cmd_resolve_action_policy(false, "read", "", ""), "disallow")
  assert_eq(cmd_resolve_action_policy(true, "read", "", ""), "allow")
  assert_eq(cmd_resolve_action_policy(true, "write", "read", ""), "disallow")
  assert_eq(cmd_resolve_action_policy(true, "write", "ask", ""), "ask")
  assert_eq(cmd_resolve_action_policy(true, "write", "", "write"), "allow")
  assert_true(str_contains(cmd_action_refusal("send", "disallow"), "denied"))
  assert_true(str_contains(cmd_action_refusal("send", "ask"), "approval"))
  assert_eq(cmd_action_refusal("send", "allow"), "")
  assert_eq(cmd_action_authority_failure("slack_taken", "msg", "slack_taken"), "msg")
  assert_true(str_contains(cmd_action_authority_failure("credential_changed", "", "slack_taken"), "changed"))
  assert_true(str_contains(cmd_action_authority_failure("action_request_expired", "", "slack_taken"), "executable"))
  assert_true(str_contains(cmd_action_authority_failure("action_request_forbidden", "", "slack_taken"), "permits"))
  assert_eq(cmd_action_authority_failure("other", "", "slack_taken"), "")
  assert_true(str_contains(cmd_approval_receipt("X", "post", "r1", "pending"), "awaiting approval"))
  assert_true(str_contains(cmd_approval_receipt("X", "post", "r1", "approved"), "approved"))
  assert_true(str_contains(cmd_format_queued_receipt("X", "post", "r1"), "queued"))
  assert_true(str_contains(cmd_action_preview("x", "accounts", "{}", "", ""), "Connected X"))
  assert_true(str_contains(cmd_action_preview("x", "edit_post", "{\"accountUsername\":\"u\",\"accountId\":\"1\",\"postId\":\"9\",\"text\":\"hi\"}", "", ""), "editPost"))
  assert_true(str_contains(cmd_action_preview("x", "delete_post", "{\"accountUsername\":\"u\",\"accountId\":\"1\",\"postId\":\"9\"}", "", ""), "deletePost"))
  assert_true(str_contains(cmd_action_preview("x", "thread", "{\"accountUsername\":\"u\",\"accountId\":\"1\",\"postCount\":\"2\",\"mediaCount\":\"1\",\"replyTo\":\"5\",\"threadPosts\":\"[{\\\"text\\\":\\\"p1\\\",\\\"media\\\":[{}]}]\"}", "", ""), "mediaCount"))
  assert_true(str_contains(cmd_action_preview("x", "draft_article", "{\"accountUsername\":\"u\",\"accountId\":\"1\",\"draftId\":\"d1\"}", "", ""), "draftId"))
  assert_true(str_contains(cmd_action_preview("x", "publish_article", "{\"accountUsername\":\"u\",\"accountId\":\"1\",\"title\":\"T\",\"imageCount\":\"2\",\"markdown\":\"md\"}", "", ""), "images"))
  assert_true(str_contains(cmd_action_preview("x", "post", "{\"accountUsername\":\"u\",\"accountId\":\"1\",\"text\":\"hi\",\"postId\":\"p\",\"replyTo\":\"r\",\"mediaReceipt\":\"mr\",\"mediaReceipts\":\"mrs\",\"mediaNames\":\"a.png\",\"sourceName\":\"s.mp4\",\"sourceSize\":\"1\",\"sourceHash\":\"h\",\"messageId\":\"m\",\"attachmentId\":\"a\"}", "", ""), "quotedPost"))
  assert_true(str_contains(cmd_action_preview("gmail", "send", "{\"from\":\"a@b.c\",\"to\":\"d@e.f\",\"subject\":\"S\",\"body\":\"B\",\"cc\":\"c\",\"via\":\"v@b.c\",\"fromName\":\"N\",\"mailbox\":\"m\",\"draftId\":\"d1\"}", "", ""), "through v@b.c"))
  assert_true(str_contains(cmd_action_preview("cloudflare", "put_worker_secret", "{\"script\":\"w\",\"name\":\"KEY\",\"value\":\"secret\"}", "", ""), "<redacted, 6 chars>"))
  assert_true(str_contains(cmd_action_preview("cloudflare", "send_email", "{\"account\":\"a\",\"accountName\":\"Acc\",\"from\":\"f\",\"to\":\"t\",\"replyTo\":\"r\",\"subject\":\"s\",\"body\":\"b\"}", "", ""), "replyTo"))
  assert_true(str_contains(cmd_action_preview("other", "act", "{\"preview\":\"{\\\"k\\\":\\\"v\\\"}\"}", "", ""), "\"k\":\"v\""))
  assert_true(str_contains(cmd_action_preview("other", "act", "{}", "t", "txt"), "\"target\":\"t\""))
  assert_true(cmd_check_missing_credentials("CF", "[\"a|b\"]", "{\"b\":\"1\"}", "[]").ok)
  assert_false(cmd_check_missing_credentials("CF", "[\"apiToken\"]", "{}", "[{\"id\":\"apiToken\",\"generated\":false,\"managed\":false}]").ok)
  assert_false(cmd_check_missing_credentials("CF", "[\"oauthToken\",\"org\"]", "{}", "[]").ok)
  assert_true(str_contains(cmd_format_call_outcome("public", true, "ok", "https://u", false, 0, false, "", "[mask]").payload_json, "https://u"))
  assert_true(str_contains(cmd_format_call_outcome("private", true, "ok", "", false, 0, false, "", "[mask]").payload_json, "[mask]"))
  assert_true(str_contains(cmd_format_call_outcome("private", false, "", "", true, 403, true, "remedy", "[mask]").payload_json, "blocked"))
  assert_true(str_contains(cmd_format_call_outcome("private", false, "", "", true, 500, false, "secret", "[mask]").payload_json, "[mask]"))
  assert_true(str_contains(cmd_format_call_outcome("public", false, "", "", false, 0, false, "", "[mask]").payload_json, "failed"))
}
