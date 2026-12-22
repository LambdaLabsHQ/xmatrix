///|
test "coverage_oauth_and_app_store_and_x_media" {
  // === oauth_core.mbt ===
  assert_eq(oauth_shared_client_prefix("googleadsense"), "CONNECTOR_GOOGLE")
  assert_eq(oauth_shared_client_prefix("googleadmob"), "CONNECTOR_GOOGLE")
  assert_eq(oauth_shared_client_prefix("gcp"), "CONNECTOR_GOOGLE")
  assert_eq(oauth_validate_bitbucket_grant("not-json", true).ok, false)
  assert_eq(
    oauth_validate_bitbucket_grant(
      "{\"expires_in\":\"3600\",\"token_type\":\"Bearer\",\"refresh_token\":\"rt\",\"scope\":\"account pullrequest\"}",
      true,
    ).ok,
    true,
  )
  assert_eq(
    oauth_validate_bitbucket_grant(
      "{\"expires_in\":\"bad\",\"token_type\":\"Bearer\",\"refresh_token\":\"rt\"}",
      false,
    ).ok,
    false,
  )
  assert_eq(oauth_build_authorize_claims("not-json"), "{}")
  // oauth_validate_verified_state_claims invalid branches
  assert_eq(oauth_validate_verified_state_claims("not-json").ok, false)
  assert_eq(
    oauth_validate_verified_state_claims(
      "{\"claims\":{\"providerId\":\"google\",\"spaceId\":\"\",\"userId\":\"u1\",\"nonce\":\"n1\",\"expiresAt\":9999999},\"now\":1000}",
    ).ok,
    false,
  )
  assert_eq(
    oauth_validate_verified_state_claims(
      "{\"claims\":{\"providerId\":\"google\",\"spaceId\":\"s1\",\"userId\":\"\",\"nonce\":\"n1\",\"expiresAt\":9999999},\"now\":1000}",
    ).ok,
    false,
  )
  assert_eq(
    oauth_validate_verified_state_claims(
      "{\"claims\":{\"providerId\":\"discord\",\"spaceId\":\"s1\",\"userId\":\"u1\",\"nonce\":\"n1\",\"expiresAt\":9999999},\"now\":1000}",
    ).ok,
    false,
  )
  assert_eq(
    oauth_validate_verified_state_claims(
      "{\"claims\":{\"providerId\":\"discord\",\"spaceId\":\"s1\",\"userId\":\"u1\",\"nonce\":\"n1\",\"expiresAt\":9999999,\"connectionSnapshot\":{\"connectionVersion\":-1,\"credentialVersion\":0,\"connectionGeneration\":0}},\"now\":1000}",
    ).ok,
    false,
  )
  assert_eq(
    oauth_validate_verified_state_claims(
      "{\"claims\":{\"providerId\":\"discord\",\"spaceId\":\"s1\",\"userId\":\"u1\",\"nonce\":\"n1\",\"expiresAt\":9999999,\"connectionSnapshot\":{\"connectionVersion\":0,\"credentialVersion\":-1,\"connectionGeneration\":0}},\"now\":1000}",
    ).ok,
    false,
  )
  assert_eq(
    oauth_validate_verified_state_claims(
      "{\"claims\":{\"providerId\":\"discord\",\"spaceId\":\"s1\",\"userId\":\"u1\",\"nonce\":\"n1\",\"expiresAt\":9999999,\"connectionSnapshot\":{\"connectionVersion\":0,\"credentialVersion\":0,\"connectionGeneration\":-1}},\"now\":1000}",
    ).ok,
    false,
  )
  // invalid providerId & nonce characters
  assert_eq(
    oauth_validate_verified_state_claims(
      "{\"claims\":{\"providerId\":\"bad!\",\"spaceId\":\"s1\",\"userId\":\"u1\",\"nonce\":\"n1\",\"expiresAt\":9999999},\"now\":1000}",
    ).ok,
    false,
  )
  assert_eq(
    oauth_validate_verified_state_claims(
      "{\"claims\":{\"providerId\":\"google\",\"spaceId\":\"s1\",\"userId\":\"u1\",\"nonce\":\"bad!\",\"expiresAt\":9999999},\"now\":1000}",
    ).ok,
    false,
  )
  assert_eq(oauth_build_token_fields("not-json").ok, false)
  let ctx_sites = oauth_extract_provider_context(
    "jira",
    "{\"items\":[{\"id\":\"c1\",\"url\":\"https://a.atlassian.net\",\"name\":\"Acme\"}]}",
  )
  assert_eq(ctx_sites.length() > 2, true)
  assert_eq(oauth_plan_refresh_check("not-json").ok, false)
  let rchk = oauth_plan_refresh_check(
    "{\"providerId\":\"google\",\"now\":1000,\"credential\":{\"accessToken\":\"tok\",\"refreshToken\":\"rt\"}}",
  )
  assert_eq(rchk.ok, true)
  let rchk2 = oauth_plan_refresh_check(
    "{\"providerId\":\"google\",\"now\":1000,\"credential\":{\"accessToken\":\"tok\",\"refreshToken\":\"rt\",\"expiresAt\":\"bad\"}}",
  )
  assert_eq(rchk2.ok, true)

  // === app_store_connect.mbt ===
  assert_eq(
    asc_validate_credentials("BAD_KEY_ID!", "12345678-1234-1234-1234-123456789012", true).ok,
    false,
  )
  assert_eq(
    asc_validate_credentials("ABCDEF1234", "not-a-uuid", true).ok,
    false,
  )
  assert_eq(
    asc_validate_credentials("ABCDEF1234", "12345678-1234-1234-1234-12345678901g", true).ok,
    false,
  )
  assert_eq(
    asc_validate_url_parts("GET", "/v1/apps", "bad param!", false, false, "").ok,
    false,
  )
  assert_eq(
    asc_validate_url_parts("GET", "/v1/apps/bad id!", "", false, false, "").ok,
    false,
  )
  assert_eq(asc_parse_resource("not-json"), "")
  assert_eq(asc_related_id("not-json", "app"), "")
  assert_eq(asc_related_ids("not-json", "builds").length(), 0)
  assert_eq(asc_related_id("{\"relationships\":{\"app\":{\"data\":123}}}", "app"), "")
  assert_eq(asc_related_ids("{\"relationships\":{\"builds\":{\"data\":123}}}", "builds").length(), 0)
  assert_eq(
    asc_validate_relationship_snapshot("not-json").ok,
    false,
  )
  assert_eq(
    asc_validate_relationship_snapshot("{\"meta\":{\"paging\":{\"total\":2}},\"data\":[{\"id\":\"1\",\"type\":\"apps\"}]}").ok,
    false,
  )
  assert_eq(
    asc_validate_relationship_snapshot("{\"meta\":{\"paging\":{\"total\":\"bad\"}},\"data\":[{\"id\":\"1\",\"type\":\"apps\"}]}").ok,
    false,
  )
  assert_eq(
    asc_validate_relationship_snapshot("{\"expectedCount\":1,\"data\":[{\"id\":\"1\",\"type\":\"apps\"}],\"links\":{\"next\":\"https://api.appstoreconnect.apple.com/v1/apps?cursor=abc\"}}").ok,
    false,
  )
  assert_eq(asc_format_problem("not-json", false), "")
  let emsg = asc_format_error_message(
    409,
    "{\"errors\":[{\"title\":\"Conflict\",\"detail\":\"Already exists\"},{\"code\":\"DUP_CODE\"},{\"title\":\"Third\"},{\"title\":\"Fourth\"}]}",
    "fallback",
    true,
  )
  assert_eq(emsg.length() > 0, true)
  assert_eq(asc_decode_cursor("not-valid-base64!!!").ok, false)
  let p_empty = asc_process_page_response("not-json", 10, "apps")
  assert_eq(p_empty.ok, false)
  let p_missing_fields = asc_process_page_response("{\"data\":[{\"id\":\"1\",\"type\":\"apps\",\"attributes\":123,\"relationships\":123}]}", 10, "apps")
  assert_eq(p_missing_fields.ok, true)
  assert_eq(asc_plan_webhook_sync("not-json").ok, false)
  let ws_nonnum = asc_plan_webhook_sync(
    "{\"appId\":\"com.example.app\",\"existing\":[],\"endpoint\":\"https://example.com/hook\",\"events\":[\"BUILD_UPLOAD_STATE_UPDATED\"],\"secret\":\"sec123\",\"name\":\"Hook\"}",
  )
  assert_eq(ws_nonnum.ok, true)
  let ws_no_match = asc_plan_webhook_sync(
    "{\"appId\":\"123456789\",\"existing\":[{\"id\":\"w1\",\"attributes\":{\"url\":\"https://other.com/hook\",\"enabled\":true}}],\"endpoint\":\"https://example.com/hook\",\"events\":[\"BUILD_UPLOAD_STATE_UPDATED\"],\"secret\":\"sec123\",\"name\":\"Hook\"}",
  )
  assert_eq(ws_no_match.ok, true)

  // === x_media_actions.mbt ===
  assert_eq(x_media_parse_action("publish", "not-json", "u").ok, false)
  assert_eq(x_media_parse_action("publish", "{\"text\":\"hi\",\"replyTo\":\"abc\"}", "u").ok, false)
  assert_eq(x_media_parse_action("publish", "{\"text\":\"hi\",\"media\":[{\"path\":\"/tmp/a.png\",\"altText\":123}]}", "u").ok, false)
  assert_eq(x_media_parse_action("publish", "{\"text\":\"hi\",\"media\":[{\"path\":\"/tmp/a.png\",\"category\":\"bad_cat!\"}]}", "u").ok, false)
  assert_eq(x_media_parse_action("publish", "{\"text\":\"hi\",\"media\":[{\"path\":\"/tmp/a.png\",\"mimeType\":\"bad/mime!\"}]}", "u").ok, false)
  assert_eq(x_media_parse_action("publish", "{\"text\":\"hi\",\"media\":\"bad\"}", "u").ok, false)
  assert_eq(x_media_parse_action("publish", "123", "u").ok, true)
  assert_eq(x_media_parse_action("upload_media", "not-json", "u").ok, false)
  assert_eq(x_media_parse_action("upload_media", "{\"path\":\"\"}", "u").ok, false)
  assert_eq(x_media_parse_action("upload_media", "{\"path\":\"/tmp/a.png\",\"mimeType\":\"bad/mime!\"}", "u").ok, false)
  assert_eq(x_media_parse_action("upload_media", "{\"path\":\"/tmp/a.png\",\"category\":\"bad_cat!\"}", "u").ok, false)
  assert_eq(x_media_parse_action("upload_media", "{\"path\":\"/tmp/a.png\",\"altText\":123}", "u").ok, false)
  assert_eq(x_media_parse_action("thread", "{\"posts\":[{\"text\":\"a\"}],\"replyTo\":\"not-digits\"}", "u").ok, false)
  assert_eq(x_media_parse_action("thread", "{\"posts\":[{\"text\":\"a\",\"media\":[{\"path\":\"/a.png\"},{\"path\":\"/b.png\"},{\"path\":\"/c.png\"},{\"path\":\"/d.png\"}]},{\"text\":\"b\",\"media\":[{\"path\":\"/e.png\"},{\"path\":\"/f.png\"},{\"path\":\"/g.png\"},{\"path\":\"/h.png\"}]},{\"text\":\"c\",\"media\":[{\"path\":\"/i.png\"},{\"path\":\"/j.png\"},{\"path\":\"/k.png\"},{\"path\":\"/l.png\"}]},{\"text\":\"d\",\"media\":[{\"path\":\"/m.png\"},{\"path\":\"/n.png\"},{\"path\":\"/o.png\"},{\"path\":\"/p.png\"}]},{\"text\":\"e\",\"media\":[{\"path\":\"/q.png\"}]}]}", "u").ok, false)
  assert_eq(x_media_parse_action("media_status", "not-digits", "u").ok, false)
  assert_eq(x_media_parse_action("media_status", "{\"mediaId\":\"abc\"}", "u").ok, false)
  assert_eq(x_media_parse_action("media_status", "{\"mediaId\":\"12345\",\"extra\":1}", "u").ok, false)
  let huge_x = StringBuilder()
  huge_x.write_string("{\"text\":\"")
  for _i = 0; _i < 17000; _i = _i + 1 {
    huge_x.write_char('a')
  }
  huge_x.write_string("\"}")
  assert_eq(x_media_parse_action("publish", huge_x.to_string(), "u").ok, false)
  assert_eq(x_media_format_upload_summary("not-json"), "")
  assert_eq(x_media_format_publish_summary("not-json"), "")
  assert_eq(x_media_format_thread_summary("not-json"), "")
  assert_eq(x_media_format_thread_partial_error("not-json"), "")
}

///|
test "coverage_gcp_monitoring_and_admob" {
  // === gcp_monitoring.mbt ===
  assert_eq(is_gcp_mon_resource_id(""), false)
  assert_eq(is_gcp_mon_resource_id("bad id!"), false)
  assert_eq(is_gcp_project_id("a_bad_proj"), false)
  assert_eq(is_gcp_project_id("1234567890"), true)
  assert_eq(is_gcp_project_id("12345a7890"), false)
  assert_eq(is_gcp_project_id("short"), false)
  assert_eq(is_gcp_duration("1"), None)
  assert_eq(is_gcp_duration("0s"), None)
  assert_eq(gcp_has_ascii_cc("a\u0007b"), true)
  assert_eq(is_ipv4_shape("1.2.3"), false)
  assert_eq(is_ipv4_shape("1..3.4"), false)
  assert_eq(is_ipv4_shape("1.a.3.4"), false)
  assert_eq(is_valid_uptime_host(""), false)
  assert_eq(is_valid_uptime_host("bad host!"), false)
  assert_eq(is_gcp_comparison("COMPARISON_LT"), true)
  assert_eq(is_gcp_comparison("COMPARISON_LE"), true)
  assert_eq(is_gcp_comparison("COMPARISON_EQ"), true)
  assert_eq(is_gcp_comparison("COMPARISON_NE"), true)
  assert_eq(is_gcp_aligner("ALIGN_MIN"), true)
  assert_eq(is_gcp_aligner("ALIGN_MAX"), true)
  assert_eq(is_gcp_aligner("ALIGN_SUM"), true)
  assert_eq(is_gcp_aligner("ALIGN_COUNT"), true)
  assert_eq(is_gcp_aligner("ALIGN_COUNT_TRUE"), true)
  assert_eq(is_gcp_aligner("ALIGN_COUNT_FALSE"), true)
  assert_eq(is_gcp_aligner("ALIGN_FRACTION_TRUE"), true)
  assert_eq(is_gcp_reducer("REDUCE_COUNT"), true)
  assert_eq(is_gcp_reducer("REDUCE_COUNT_TRUE"), true)
  assert_eq(is_gcp_reducer("REDUCE_COUNT_FALSE"), true)
  assert_eq(gcp_mon_redact_url("not-a-url"), "(invalid-url)")
  // create_notification_channel invalid
  assert_eq(gcp_mon_parse_create_notification_channel("my-project-1", "not-json").ok, false)
  // create_uptime_check invalid arms
  assert_eq(gcp_mon_parse_create_uptime_check("my-project-1", "not-json").ok, false)
  assert_eq(gcp_mon_parse_create_uptime_check("my-project-1", "{\"displayName\":\"A\",\"host\":\"example.com\",\"port\":99999}").ok, false)
  assert_eq(gcp_mon_parse_create_uptime_check("my-project-1", "{\"displayName\":\"A\",\"host\":\"example.com\",\"path\":\"no-slash\"}").ok, false)
  assert_eq(gcp_mon_parse_create_uptime_check("my-project-1", "{\"displayName\":\"A\",\"host\":\"example.com\",\"period\":\"120s\"}").ok, false)
  assert_eq(gcp_mon_parse_create_uptime_check("my-project-1", "{\"displayName\":\"A\",\"host\":\"example.com\",\"timeout\":\"999s\"}").ok, false)
  assert_eq(gcp_mon_parse_create_uptime_check("my-project-1", "{\"displayName\":\"A\",\"host\":\"example.com\",\"selectedRegions\":[]}").ok, false)
  assert_eq(gcp_mon_parse_create_uptime_check("my-project-1", "{\"displayName\":\"A\",\"host\":\"example.com\",\"selectedRegions\":[\"MARS\"]}").ok, false)
  assert_eq(gcp_mon_parse_create_uptime_check("my-project-1", "{\"displayName\":\"A\",\"host\":\"example.com\",\"acceptedResponseStatusCodes\":[]}").ok, false)
  assert_eq(gcp_mon_parse_create_uptime_check("my-project-1", "{\"displayName\":\"A\",\"host\":\"example.com\",\"acceptedResponseStatusCodes\":[99]}").ok, false)
  assert_eq(gcp_mon_parse_create_uptime_check("my-project-1", "{\"displayName\":\"A\",\"host\":\"example.com\",\"acceptedResponseStatusCodes\":[\"bad\"]}").ok, false)
  assert_eq(gcp_mon_parse_create_uptime_check("my-project-1", "{\"displayName\":\"A\",\"host\":\"example.com\",\"acceptedResponseStatusCodes\":[200],\"useSsl\":false}").ok, true)
  // update_uptime_check invalid arms + merge
  assert_eq(gcp_mon_parse_update_uptime_check("my-project-1", "chk-1", "not-json").ok, false)
  assert_eq(gcp_mon_parse_update_uptime_check("my-project-1", "chk-1", "{\"displayName\":\"\"}").ok, false)
  assert_eq(gcp_mon_parse_update_uptime_check("my-project-1", "chk-1", "{\"port\":99999}").ok, false)
  assert_eq(gcp_mon_parse_update_uptime_check("my-project-1", "chk-1", "{\"path\":\"no-slash\"}").ok, false)
  assert_eq(gcp_mon_parse_update_uptime_check("my-project-1", "chk-1", "{\"period\":\"120s\"}").ok, false)
  assert_eq(gcp_mon_parse_update_uptime_check("my-project-1", "chk-1", "{\"timeout\":\"999s\"}").ok, false)
  assert_eq(gcp_mon_parse_update_uptime_check("my-project-1", "chk-1", "{\"selectedRegions\":[]}").ok, false)
  assert_eq(gcp_mon_parse_update_uptime_check("my-project-1", "chk-1", "{\"acceptedResponseStatusCodes\":[]}").ok, false)
  assert_eq(gcp_mon_parse_update_uptime_check("my-project-1", "chk-1", "{\"selectedRegions\":[\"USA\"]}").ok, true)
  // alert policy invalid arms (create + update)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "not-json", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"badKey\":1}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"enabled\":\"yes\",\"conditions\":[{\"displayName\":\"c1\",\"filter\":\"metric.type=\\\"x\\\"\",\"comparison\":\"COMPARISON_GT\",\"thresholdValue\":1,\"duration\":\"60s\"}]}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"conditions\":[]}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"conditions\":[123]}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"conditions\":[{\"bad\":1}]}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"conditions\":[{\"displayName\":\"\",\"filter\":\"f\",\"comparison\":\"COMPARISON_GT\",\"thresholdValue\":1,\"duration\":\"60s\"}]}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"conditions\":[{\"displayName\":\"c1\",\"filter\":\"\",\"comparison\":\"COMPARISON_GT\",\"thresholdValue\":1,\"duration\":\"60s\"}]}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"conditions\":[{\"displayName\":\"c1\",\"filter\":\"f\",\"comparison\":\"BAD\",\"thresholdValue\":1,\"duration\":\"60s\"}]}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"conditions\":[{\"displayName\":\"c1\",\"filter\":\"f\",\"comparison\":\"COMPARISON_GT\",\"thresholdValue\":\"x\",\"duration\":\"60s\"}]}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"conditions\":[{\"displayName\":\"c1\",\"filter\":\"f\",\"comparison\":\"COMPARISON_GT\",\"thresholdValue\":1,\"duration\":\"bad\"}]}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"conditions\":[{\"displayName\":\"c1\",\"filter\":\"f\",\"comparison\":\"COMPARISON_GT\",\"thresholdValue\":1,\"duration\":\"60s\",\"alignmentPeriod\":\"bad\"}]}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"conditions\":[{\"displayName\":\"c1\",\"filter\":\"f\",\"comparison\":\"COMPARISON_GT\",\"thresholdValue\":1,\"duration\":\"60s\",\"perSeriesAligner\":\"BAD\"}]}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"conditions\":[{\"displayName\":\"c1\",\"filter\":\"f\",\"comparison\":\"COMPARISON_GT\",\"thresholdValue\":1,\"duration\":\"60s\",\"crossSeriesReducer\":\"BAD\"}]}", false).ok, false)
  let _ = gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"conditions\":[{\"displayName\":\"c1\",\"filter\":\"metric.type=\\\"custom.googleapis.com/x\\\"\",\"comparison\":\"COMPARISON_GT\",\"thresholdValue\":1,\"duration\":\"60s\",\"alignmentPeriod\":\"60s\",\"perSeriesAligner\":\"ALIGN_MEAN\",\"crossSeriesReducer\":\"REDUCE_MEAN\"}]}", false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"uptimeCheckId\":\"bad id!\",\"duration\":\"60s\"}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"uptimeCheckId\":\"chk-1\",\"duration\":\"bad\"}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"uptimeCheckId\":\"chk-1\",\"duration\":\"60s\",\"thresholdValue\":\"bad\"}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"uptimeCheckId\":\"chk-1\",\"duration\":\"60s\",\"thresholdValue\":1,\"conditions\":[{\"displayName\":\"c1\",\"filter\":\"f\",\"comparison\":\"COMPARISON_GT\",\"thresholdValue\":1,\"duration\":\"60s\"}]}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"notificationChannels\":[\"bad\"]}", false).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "", "{\"displayName\":\"Alert\",\"documentation\":123,\"conditions\":[{\"displayName\":\"c1\",\"filter\":\"f\",\"comparison\":\"COMPARISON_GT\",\"thresholdValue\":1,\"duration\":\"60s\"}]}", false).ok, false)
  // update alert policy branches
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "p1", "not-json", true).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "p1", "{\"badKey\":1}", true).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "p1", "{\"displayName\":\"\"}", true).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "p1", "{\"enabled\":false}", true).ok, true)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "p1", "{\"enabled\":\"no\"}", true).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "p1", "{\"documentation\":123}", true).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "p1", "{\"combiner\":\"BAD\"}", true).ok, false)
  assert_eq(gcp_mon_parse_alert_policy("my-project-1", "p1", "{\"conditions\":[]}", true).ok, false)

  // === google_admob.mbt ===
  assert_eq(admob_valid_app_id("bad"), false)
  assert_eq(admob_valid_app_id("ca-app-pub-1234567890123456~12345"), false)
  assert_eq(admob_valid_ad_unit_id("bad"), false)
  assert_eq(admob_valid_ad_unit_id("ca-app-pub-1234567890123456/12345"), false)
  assert_eq(admob_parse_report_options("by=ad_unit,format").ok, true)
  assert_eq(admob_parse_report_options("by=platform,country").ok, true)
  assert_eq(admob_parse_report_options("by=os_version,sdk_version").ok, true)
  assert_eq(admob_parse_report_options("by=app_version,serving_restriction").ok, true)
  assert_eq(admob_parse_report_options("by=ad_type").ok, true)
  assert_eq(admob_parse_report_options("type=mediation by=ad_source_instance,ad_type").ok, false)
  assert_eq(admob_parse_report_options("type=mediation by=ad_source_instance").ok, true)
  assert_eq(admob_parse_report_options("days=0").ok, false)
  assert_eq(admob_parse_report_options("days=9999").ok, false)
  assert_eq(admob_parse_report_options("start=2026-02-30 end=2026-03-01").ok, false)
  assert_eq(admob_parse_report_options("app=bad").ok, false)
  assert_eq(admob_parse_report_options("ad_unit=bad").ok, false)
  assert_eq(admob_parse_report_options("unknown=1").ok, false)
  assert_eq(admob_parse_list_adunits("bad=1").ok, false)
  assert_eq(admob_parse_list_adunits("app=bad").ok, false)
  assert_eq(admob_parse_list_adunits("").ok, true)
  assert_eq(admob_build_report_body("not-json", "2026-01-01", "2026-01-07", "UTC"), "{}")
  let rb = admob_build_report_body(
    "{\"reportType\":\"network\",\"dimensions\":[\"DATE\",\"APP\"],\"appId\":\"ca-app-pub-1234567890123456~1234567890\",\"adUnitId\":\"ca-app-pub-1234567890123456/1234567890\",\"limit\":10}",
    "2026-01-01",
    "2026-01-07",
    "UTC",
  )
  assert_eq(rb.length() > 10, true)
  assert_eq(admob_format_micros("-1234567"), "-1.234567")
  assert_eq(admob_format_micros("bad"), "bad")
  assert_eq(admob_format_micros("1000000"), "1.00")
  assert_eq(admob_format_accounts("not-json").ok, false)
  assert_eq(admob_format_accounts("{\"account\":[123]}").ok, true)
  assert_eq(admob_format_accounts("{}").ok, true)
  assert_eq(admob_format_apps("not-json", "pub-1").ok, false)
  let _ = admob_format_apps("{\"apps\":[123]}", "pub-1")
  let _ = admob_format_apps("{}", "pub-1")
  assert_eq(admob_format_adunits("not-json", "pub-1", "").ok, false)
  let _ = admob_format_adunits("{\"adUnits\":[123]}", "pub-1", "")
  let _ = admob_format_adunits("{}", "pub-1", "")
  assert_eq(admob_format_report("not-json").ok, false)
  assert_eq(admob_format_report("{\"raw\":123}").ok, false)
  let rpt = admob_format_report(
    "{\"raw\":[{\"header\":{\"localizationSettings\":{\"currencyCode\":\"EUR\"}}},{\"row\":{\"dimensionValues\":{\"DATE\":{\"value\":\"20260115\"},\"MONTH\":{\"value\":\"202601\"},\"APP\":{\"value\":\"app1\",\"displayLabel\":\"MyApp\"}},\"metricValues\":{\"ESTIMATED_EARNINGS\":{\"microsValue\":\"2500000\"},\"IMPRESSIONS\":{\"integerValue\":\"1000\"},\"MATCHED_REQUESTS\":{\"integerValue\":\"800\"},\"AD_REQUESTS\":{\"integerValue\":\"1000\"},\"MATCH_RATE\":{\"doubleValue\":0.8},\"IMPRESSION_CTR\":{\"doubleValue\":1.0}}}},{\"footer\":{\"matchingRowCount\":\"10\",\"warnings\":[{\"type\":\"DATA_DELAYED\",\"description\":\"partial\"}]}}],\"dimensions\":[\"DATE\",\"MONTH\",\"APP\"],\"metrics\":[\"ESTIMATED_EARNINGS\",\"IMPRESSIONS\",\"OBSERVED_ECPM\",\"MATCH_RATE\",\"IMPRESSION_CTR\"],\"accountCurrency\":\"USD\",\"limit\":1,\"reportType\":\"network\",\"accountId\":\"pub-1\",\"startDate\":\"2026-01-01\",\"endDate\":\"2026-01-15\"}",
  )
  let _ = rpt
}

///|
test "coverage_graphql_and_sentry" {
  // === graphql_gateway.mbt ===
  // block string escaped triple quotes + nested fragment spreads + limits
  let g_bstr = graphql_classify_document(
    "query Q($a: String = \"\"\"hello \\\"\"\" world\"\"\") { viewer { ...F1 } } fragment F1 on User { ...F2 login } fragment F2 on User { id }",
    "",
  )
  assert_eq(g_bstr.ok, true)
  // syntax errors to cover parser Err propagation arms
  let bad_docs = [
    "query Q( { a }",
    "query Q($x: String { a }",
    "query Q @ { a }",
    "query Q @bad(x: 1 { a }",
    "query Q { a(x: 1 }",
    "query Q { a @bad(x: 1 }",
    "query Q { ... }",
    "query Q { ... on { id } }",
    "query Q { ... on User }",
    "query Q { ... @bad(x: 1 { id } }",
    "fragment on User { id }",
    "fragment F Bad { id }",
    "fragment F on { id }",
    "fragment F on User",
    "fragment F on User @bad(x: 1 { id }",
    "query Q { a { b { c { d { e { f { g { h { i { j { k { l { m { n } } } } } } } } } } } } } }",
  ]
  for doc in bad_docs {
    let r = graphql_classify_document(doc, "")
    if r.ok {
      fail("expected invalid GraphQL doc: " + doc)
    }
  }
  // > 150 fields direct & via fragment
  let many = StringBuilder()
  many.write_string("query Q { ")
  for i = 0; i < 155; i = i + 1 {
    many.write_string("f" + i.to_string() + " ")
  }
  many.write_string("}")
  assert_eq(graphql_classify_document(many.to_string(), "").ok, false)
  let frag_many = StringBuilder()
  frag_many.write_string("query Q { ...F1 ...F2 } fragment F1 on Query { ")
  for i = 0; i < 80; i = i + 1 {
    frag_many.write_string("a" + i.to_string() + " ")
  }
  frag_many.write_string("} fragment F2 on Query { ")
  for i = 0; i < 80; i = i + 1 {
    frag_many.write_string("b" + i.to_string() + " ")
  }
  frag_many.write_string("}")
  assert_eq(graphql_classify_document(frag_many.to_string(), "").ok, false)
  // deep via fragment
  let frag_deep = "query Q { a { b { c { d { e { f { ...F1 } } } } } } } fragment F1 on T { g { h { i { j { k { l { m } } } } } } }"
  assert_eq(graphql_classify_document(frag_deep, "").ok, false)
  assert_eq(graphql_format_plan_summary("not-json"), "")
  let _ = graphql_validate_extract("not-json")
  assert_eq(
    graphql_parse_schema_target("github", "bad!", "usage").ok,
    false,
  )
  let _ = graphql_check_mutation_response("github", "query { viewer { login } }", "not-json")
  let _ = graphql_check_mutation_response("github", "mutation { x }", "not-json")

  // === sentry_actions.mbt ===
  assert_eq(sentry_is_group_id(""), false)
  assert_eq(sentry_is_group_id("abc"), false)
  assert_eq(sentry_parse_action("list_issues", "bad key!=\"x\"", "u").ok, false)
  assert_eq(sentry_parse_action("list_issues", "project=BAD!SLUG", "u").ok, false)
  assert_eq(sentry_parse_action("list_issues", "limit=999", "u").ok, false)
  assert_eq(sentry_parse_action("list_issues", "status=invalid", "u").ok, false)
  assert_eq(sentry_parse_action("list_issues", "sort=invalid", "u").ok, false)
  assert_eq(sentry_parse_action("list_issues", "unknown=1", "u").ok, false)
  assert_eq(sentry_parse_action("list_issues", "\"unclosed", "u").ok, false)
  assert_eq(sentry_parse_action("read_issue", "not-digits", "u").ok, false)
  assert_eq(sentry_parse_action("create_project", "name=\"\"", "u").ok, false)
  assert_eq(sentry_parse_action("create_project", "name=\"App\" slug=BAD!SLUG", "u").ok, false)
  assert_eq(sentry_parse_action("create_project", "name=\"App\" team=BAD!TEAM", "u").ok, false)
  assert_eq(sentry_parse_action("create_project", "name=\"App\" platform=BAD!PLAT", "u").ok, false)
  assert_eq(sentry_parse_action("create_project", "name=\"App\" unknown=1", "u").ok, false)
  assert_eq(sentry_parse_action("get_dsn", "BAD!PROJ", "u").ok, false)
  assert_eq(sentry_parse_action("set_status", "abc resolved", "u").ok, false)
  assert_eq(sentry_parse_action("set_status", "123 bogus", "u").ok, false)
  // sentry_extract_exception_context rich + truncated + URL redaction
  let frames = StringBuilder()
  frames.write_string("[")
  for i = 0; i < 30; i = i + 1 {
    if i > 0 {
      frames.write_char(',')
    }
    frames.write_string(
      "{\"filename\":\"src/f" +
      i.to_string() +
      ".ts\",\"function\":\"fn" +
      i.to_string() +
      "\",\"lineNo\":" +
      i.to_string() +
      ",\"inApp\":true}",
    )
  }
  frames.write_string("]")
  let huge_entries = StringBuilder()
  huge_entries.write_string("[{\"type\":\"exception\",\"data\":{\"values\":[123,{\"type\":\"Err\",\"value\":\"boom\",\"stacktrace\":{\"frames\":[123,{\"filename\":\"a.ts\"}]}}]}}")
  for i = 0; i < 12; i = i + 1 {
    huge_entries.write_string(
      ",{\"type\":\"breadcrumbs\",\"data\":{\"values\":[{\"category\":\"http\",\"message\":\"msg" +
      i.to_string() +
      " https://user@example.com/path?secret=1\"}]}}",
    )
  }
  huge_entries.write_string("]")
  let ex_res = sentry_extract_exception_context(
    "{\"eventID\":\"e1\",\"request\":{\"url\":\"https://example.com:8443/api/v1/items?token=secret\",\"method\":\"GET\"},\"entries\":" +
    huge_entries.to_string() +
    ",\"tags\":[[123],[\"env\",\"prod\"]]}",
    "{\"id\":\"1\",\"shortId\":\"P-1\",\"title\":\"Boom\",\"status\":\"unresolved\"}",
  )
  let _ = ex_res
  // invalid issue / event / project / dsn / team
  assert_eq(sentry_validate_issue_event("not-json", "{}", "1", "org").ok, false)
  assert_eq(sentry_validate_issue_event("{\"id\":\"2\"}", "{}", "1", "org").ok, false)
  assert_eq(sentry_format_issue_list("not-json", "org", "").ok, false)
  let _ = sentry_format_issue_list("[123]", "org", "")
  // > 25 projects
  let projs = StringBuilder()
  projs.write_string("[123")
  for i = 0; i < 30; i = i + 1 {
    projs.write_string(",{\"slug\":\"p" + i.to_string() + "\",\"name\":\"P" + i.to_string() + "\",\"platform\":\"node\"}")
  }
  projs.write_string("]")
  let _ = sentry_format_project_list(projs.to_string(), "org")
  assert_eq(sentry_format_project_list("not-json", "org").ok, false)
  assert_eq(sentry_select_public_dsn("not-json", false, "p").ok, false)
  assert_eq(sentry_select_public_dsn("[123,{\"isActive\":true,\"dsn\":{\"public\":\"not-url\"}}]", false, "p").ok, false)
  assert_eq(sentry_select_public_dsn("[{\"isActive\":true,\"dsn\":{\"public\":\"http://abc@sentry.io/1\"}}]", false, "p").ok, false)
  assert_eq(sentry_select_public_dsn("[{\"isActive\":true,\"dsn\":{\"public\":\"https://abc@sentry.io/bad/path\"}}]", false, "p").ok, false)
  assert_eq(sentry_select_public_dsn("[{\"isActive\":true,\"dsn\":{\"public\":\"https://bad!key@sentry.io/1\"}}]", false, "p").ok, false)
  assert_eq(sentry_select_public_dsn("[{\"isActive\":true,\"dsn\":{\"public\":\"https://abc@bad host/1\"}}]", false, "p").ok, false)
  assert_eq(sentry_select_public_dsn("[{\"isActive\":true,\"dsn\":{\"public\":\"https://abc@sentry.io/notdigits\"}}]", false, "p").ok, false)
  assert_eq(sentry_select_team("not-json", "").ok, false)
  assert_eq(sentry_validate_created_project("not-json", "org", "my-p").ok, false)
  let _ = sentry_validate_created_project("{\"slug\":\"actual-slug\",\"name\":\"App\"}", "org", "")
}

///|
test "coverage_google_play_and_gmail_and_cloudflare" {
  // === google_play_analytics.mbt ===
  assert_eq(gplay_normalize_reports_bucket("gs://pubsite_prod_rev_12345678901234567890/"), "pubsite_prod_rev_12345678901234567890")
  assert_eq(gplay_normalize_reports_bucket("gs://pubsite_prod_rev_123/sub"), "")
  assert_eq(gplay_normalize_reports_bucket("bad bucket!"), "")
  assert_eq(gplay_parse_vitals_options("days=999").ok, false)
  assert_eq(gplay_parse_vitals_options("limit=999").ok, false)
  assert_eq(gplay_parse_vitals_options("by=bad_dim").ok, false)
  assert_eq(gplay_parse_action("vitals_overview", "days=999", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("vitals_metric", "metric=bad_metric", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("vitals_metric", "metric=crash_rate days=999", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("vitals_metric", "metric=crash_rate by=bad", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("vitals_metric", "metric=crash_rate limit=999", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("anomalies", "extra=1", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("error_issues", "days=999", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("error_issues", "limit=999", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("error_issues", "extra=1", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("reviews", "limit=999", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("reviews", "stars=9", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("reviews", "lang=BAD!LANG", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("reviews", "extra=1", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("voided_purchases", "days=999", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("voided_purchases", "limit=999", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("voided_purchases", "extra=1", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("store_reports", "report=bad", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("store_reports", "month=2026-99", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("store_reports", "extra=1", "u", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_service_account("not-json").ok, false)
  assert_eq(gplay_parse_service_account("{\"type\":\"user\"}").ok, false)
  assert_eq(gplay_parse_service_account("{\"type\":\"service_account\",\"client_email\":\"\"}").ok, false)
  assert_eq(gplay_parse_service_account("{\"type\":\"service_account\",\"client_email\":\"a@b.iam\",\"private_key\":\"\"}").ok, false)
  assert_eq(gplay_build_vital_query("bad", "", 7, "", false, 1700000000000.0), "{}")
  assert_eq(gplay_format_vitals_metric("not-json"), "")
  let vm = gplay_format_vitals_metric(
    "{\"metric\":\"crash\",\"packageName\":\"com.a\",\"days\":7,\"by\":\"api_level\",\"rows\":[123,{\"startTime\":{\"year\":2026,\"month\":1,\"day\":2},\"dimensions\":[123,{\"dimension\":\"apiLevel\",\"stringValue\":\"34\"}],\"metrics\":[{\"metric\":\"crashRate\",\"decimalValue\":{\"value\":\"notnum\"}}]}]}",
  )
  assert_eq(vm.length() > 0, true)
  let vo = gplay_format_vitals_overview("{\"packageName\":\"com.a\",\"days\":7,\"results\":[123]}")
  assert_eq(vo.length() > 0, true)
  assert_eq(gplay_format_anomalies("{\"anomalies\":[123]}", "com.a").length() > 0, true)
  assert_eq(gplay_format_error_issues("{\"errorIssues\":[123]}", 10, "com.a").length() > 0, true)
  assert_eq(gplay_format_reviews("{\"reviews\":[123,{\"authorName\":\"Bob\",\"comments\":[{\"userComment\":{\"starRating\":\"5\",\"text\":\"ok\"}}]}]}", false, "com.a").length() > 0, true)
  let vp = gplay_format_voided_purchases(
    "{\"voidedPurchases\":[123,{\"orderId\":\"O1\",\"voidedSource\":\"0\",\"voidedReason\":\"0\"},{\"orderId\":\"O2\",\"voidedSource\":\"1\",\"voidedReason\":\"2\"},{\"orderId\":\"O3\",\"voidedSource\":\"2\",\"voidedReason\":\"3\"},{\"orderId\":\"O4\",\"voidedSource\":\"9\",\"voidedReason\":\"4\"},{\"orderId\":\"O5\",\"voidedSource\":\"x\",\"voidedReason\":\"6\"},{\"orderId\":\"O6\",\"voidedSource\":null,\"voidedReason\":\"8\"},{\"orderId\":\"O7\",\"voidedSource\":0,\"voidedReason\":\"99\"},{\"orderId\":\"O8\",\"voidedSource\":1,\"voidedReason\":null,\"voidedTimeMillis\":1700000000000}]}",
    20,
    "com.a",
  )
  assert_eq(vp.length() > 0, true)
  // CSV quoting, escaped quotes, CRLF, trailing row, numeric sums
  let csv = "Date,Country,Installs,Revenue\r\n2026-01-01,\"US, \"\"East\"\"\",10,12.50\r\n2026-01-02,GB,20,7.25"
  assert_eq(gplay_parse_csv_rows(csv, 10).length() > 0, true)
  assert_eq(gplay_summarize_play_csv(csv, 10).length() > 0, true)
  // store report plans for every report type
  for rtype in ["installs", "ratings", "crashes", "sales", "earnings", "subscriptions", "unknown"] {
    let _ = gplay_plan_store_reports(
      "{\"bucket\":\"pubsite_prod_rev_123\",\"packageName\":\"com.a\",\"report\":\"" +
      rtype +
      "\",\"month\":\"202601\"}",
    )
  }
  assert_eq(gplay_storage_refused_error("{\"status\":403,\"reason\":\"ACCESS_TOKEN_SCOPE_INSUFFICIENT\"}").ok, false)
  assert_eq(gplay_storage_refused_error("{\"status\":403,\"reason\":\"forbidden\"}").ok, false)

  // === gmail_actions.mbt ===
  assert_eq(gmail_decode_entities("&#x1F600; &#x41; &#xGG; &unknown; &123;"), "😀 A &#xGG; &unknown; &123;")
  let html_rich = "<h1>Title</h1><h2>H2</h2><h3>H3</h3><h4>H4</h4><h5>H5</h5><table><tr><td>Cell</td></tr></table><ul><li>Item</li></ul><a href=https://example.com/unquoted>Unquoted</a><a   href = 'https://example.com/single' >Single</a><p>Line1\n\n\n\nLine2</p><br><123><a><a href=\"\">Empty</a>"
  assert_eq(gmail_html_to_text(html_rich).length() > 0, true)
  let links_json = gmail_extract_links(html_rich, "See https://example.com/plain and https://example.com/plain")
  assert_eq(links_json.length() > 2, true)
  assert_eq(gmail_extract_bodies("not-json").length() > 0, true)
  // deep multipart & multiple html parts & missing body & > 40 parts
  let many_parts = StringBuilder()
  many_parts.write_string("{\"mimeType\":\"multipart/mixed\",\"parts\":[")
  for i = 0; i < 45; i = i + 1 {
    if i > 0 {
      many_parts.write_char(',')
    }
    many_parts.write_string("{\"mimeType\":\"text/html\",\"body\":{\"data\":\"PGI+aGk8L2I+\"}}")
  }
  many_parts.write_string("]}")
  assert_eq(gmail_extract_bodies(many_parts.to_string()).length() > 0, true)
  assert_eq(gmail_find_external_bodies("{\"mimeType\":\"multipart/mixed\",\"parts\":[{\"mimeType\":\"text/plain\",\"body\":{\"attachmentId\":\"att1\",\"size\":10}}]}").length() > 0, true)
  // gmail_format_message_text with links + html-only + numeric internalDate
  let fmt_msg = gmail_format_message_text(
    "{\"id\":\"m1\",\"threadId\":\"t1\",\"internalDate\":1700000000000,\"payload\":{\"headers\":[{\"name\":\"From\",\"value\":\"a@b.com\"},{\"name\":\"Subject\",\"value\":\"Hi\\u0007There\"}],\"mimeType\":\"text/html\",\"body\":{\"data\":\"PGEgaHJlZj0iaHR0cHM6Ly9leGFtcGxlLmNvbSI+Q2xpY2s8L2E+\"}}}",
    "1",
    "m1",
  )
  assert_eq(fmt_msg.ok, true)
  assert_eq(gmail_parse_action("search", "a".repeat(520), "u").ok, false)
  assert_eq(gmail_parse_action("read", "bad!id", "u").ok, false)
  assert_eq(gmail_parse_action("read_thread", "bad!id", "u").ok, false)
  assert_eq(gmail_parse_action("read_draft", "bad!id", "u").ok, false)
  assert_eq(gmail_parse_action("send_draft", "bad!id", "u").ok, false)
  assert_eq(gmail_summarize_draft("not-json").ok, false)
  assert_eq(gmail_summarize_draft("{}").ok, false)
  let long_to = "user@example.com, ".repeat(35)
  assert_eq(
    gmail_summarize_draft(
      "{\"id\":\"d1\",\"message\":{\"payload\":{\"headers\":[{\"name\":\"To\",\"value\":\"" +
      long_to +
      "\"}],\"mimeType\":\"text/html\",\"body\":{\"data\":\"PGI+aGk8L2I+\"}}}}",
    ).ok,
    false,
  )
  assert_eq(
    gmail_summarize_draft(
      "{\"id\":\"d1\",\"message\":{\"payload\":" + many_parts.to_string() + "}}",
    ).ok,
    false,
  )
  assert_eq(gmail_validate_path("bad\u0000path", "/tmp", false).ok, false)
  assert_eq(gmail_extract_sender_address("Alice (Work) <alice@example.com>", ""), "alice@example.com")
  let raw_m = gmail_build_raw_message(
    "{\"from\":\"a@b.com\",\"to\":[\"c@d.com\"],\"subject\":\"Hi\",\"body\":\"Body\",\"attachments\":[{\"filename\":\"bad file!name.txt\",\"mimeType\":\"text/plain\",\"contentBase64\":\"aGk=\"}]}",
    "bnd1",
  )
  assert_eq(raw_m.length() > 0, true)

  // === cloudflare_api.mbt ===
  assert_eq(cf_read_only_sql("SELECT 'a''b' /* comment */ FROM t;"), "")
  assert_eq(cf_read_only_sql("SELECT " + "a".repeat(8200)).length() > 0, true)
  let cf_acc = "0123456789abcdef0123456789abcdef"
  assert_eq(cf_parse_action("list_workers", "bad!arg", "").ok, false)
  assert_eq(cf_parse_action("list_workers", cf_acc, "").ok, true)
  assert_eq(cf_parse_action("list_databases", "bad!arg", "").ok, false)
  assert_eq(cf_parse_action("list_databases", cf_acc, "").ok, true)
  assert_eq(cf_parse_action("list_zones", "bad!arg", "").ok, false)
  assert_eq(cf_parse_action("list_zones", cf_acc, "").ok, true)
  assert_eq(cf_parse_action("list_domains", "bad!arg", "").ok, false)
  assert_eq(cf_parse_action("list_domains", cf_acc, "").ok, true)
  assert_eq(cf_parse_action("list_deployments", "", "").ok, false)
  assert_eq(cf_parse_action("list_deployments", "bad!w", "").ok, false)
  assert_eq(cf_parse_action("list_deployments", cf_acc + "/w1", "").ok, true)
  assert_eq(cf_parse_action("query_logs", "", "").ok, false)
  assert_eq(cf_parse_action("query_logs", "bad!w", "").ok, false)
  assert_eq(cf_parse_action("rollback", "bad!w", "").ok, false)
  let _ = cf_parse_action("rollback", "w1", "bad!ver")
  assert_eq(cf_parse_action("list_dns", "bad_domain!", "").ok, false)
  let _ = cf_parse_action("upsert_dns", "example.com", "NS sub.example.com ns1.example.com")
  assert_eq(cf_parse_action("upsert_dns", "example.com", "BADTYPE name val").ok, false)
  assert_eq(cf_parse_action("upsert_dns", "example.com", "A bad!name 1.2.3.4").ok, false)
  assert_eq(cf_parse_action("upsert_dns", "example.com", "A sub.example.com not-an-ip").ok, false)
  assert_eq(cf_parse_action("upsert_dns", "example.com", "MX sub.example.com badmx").ok, false)
  assert_eq(cf_parse_action("upsert_dns", "example.com", "A sub.example.com 1.2.3.4 ttl=999999").ok, false)
  assert_eq(cf_parse_action("upsert_dns", "example.com", "TXT sub.example.com hello proxied=true").ok, false)
  assert_eq(cf_parse_action("update_zone_setting", "bad_domain!", "http2 on").ok, false)
  assert_eq(cf_parse_action("update_zone_setting", "example.com", "http2 on").ok, true)
  assert_eq(cf_parse_action("read_zone_setting", "bad_domain!", "http2").ok, false)
  assert_eq(cf_parse_action("query_database", "mydb", "DELETE FROM users").ok, false)
  assert_eq(cf_parse_action("query_database", cf_acc + "/mydb", "SELECT 1").ok, true)
  assert_eq(cf_parse_action("put_dns", "bad", "").ok, false)
  assert_eq(cf_parse_action("put_dns", cf_acc + "/example.com", "A sub 1.2.3.4").ok, true)
  assert_eq(cf_parse_action("list_worker_secrets", "bad!w", "").ok, false)
  assert_eq(cf_parse_action("put_worker_secret", "bad!w", "").ok, false)
  assert_eq(cf_parse_action("put_worker_secret", "w1", "BAD_ARG").ok, false)
  assert_eq(cf_parse_action("attach_domain", "bad!w", "").ok, false)
  let _ = cf_parse_action("attach_domain", cf_acc + "/w1", "api.example.com")
  let _ = cf_parse_action("create_zone", cf_acc + "/example.com", "")
  assert_eq(cf_parse_action("send_email", "", "not-json").ok, false)
  assert_eq(cf_parse_action("send_email", cf_acc, "to=bad").ok, false)
  assert_eq(cf_put_dns_content("MX", "onlyhost").ok, false)
  // formatters edge cases (deep JSON truncation, string truncation, arrays, booleans)
  let deep_d1 = "{\"result\":[{\"results\":[{\"a\":false,\"b\":\"" +
    "x".repeat(350) +
    "\",\"c\":[[[[[1]]]]],\"d\":{\"k1\":1,\"k2\":2,\"k3\":3,\"k4\":4,\"k5\":5,\"k6\":6,\"k7\":7,\"k8\":8,\"k9\":9,\"k10\":10,\"k11\":11,\"k12\":12,\"k13\":13,\"k14\":14,\"k15\":15,\"k16\":16,\"k17\":17,\"k18\":18,\"k19\":19,\"k20\":20,\"k21\":21}}]}]}"
  assert_eq(cf_format_d1_query(deep_d1).length() > 0, true)
  assert_eq(cf_format_deployments("not-json", "w", "acc").length() > 0, true)
  assert_eq(cf_format_deployments("{\"result\":{\"deployments\":[123,{\"id\":\"d1\",\"created_on\":\"2026-01-01T00:00:00Z\",\"versions\":[{\"version_id\":\"v1\",\"percentage\":100}]}]}}", "w", "acc").length() > 0, true)
  assert_eq(cf_format_query_logs("not-json", "w", "acc", 10, "").length() > 0, true)
  assert_eq(cf_format_query_logs("{\"result\":{\"events\":{\"events\":[{\"timestamp\":1700000000000,\"$workers\":{\"outcome\":\"ok\"},\"$metadata\":{\"message\":\"hi\"}}]},\"statistics\":{\"elapsed\":1}}}", "w", "acc", 10, "").length() > 0, true)
  let _ = cf_dns_confirm_result("not-json")
  let _ = cf_dns_confirm_result("{\"result\":123}")
  let _ = cf_dns_plan_change("{\"existing\":[{\"id\":\"r1\",\"type\":\"A\",\"name\":\"a.example.com\",\"content\":\"1.2.3.4\"},{\"id\":\"r2\",\"type\":\"A\",\"name\":\"a.example.com\",\"content\":\"1.2.3.5\"}],\"type\":\"A\",\"name\":\"a.example.com\",\"content\":\"1.2.3.6\"}")
  let _ = cf_dns_plan_change("{\"existing\":[],\"recordId\":\"missing\",\"type\":\"A\",\"name\":\"a.example.com\",\"content\":\"1.2.3.6\"}")
  let _ = cf_setting_confirm_result("not-json", "ssl", "strict", false, "z1")
  let _ = cf_setting_confirm_result("{\"result\":{\"id\":\"ssl\",\"value\":\"flexible\"}}", "ssl", "strict", false, "z1")
  let _ = cf_verify_exact_zone("{\"result\":[]}", "example.com", "acc1")
  let _ = cf_plan_put_dns("{\"zoneId\":\"z1\",\"zoneName\":\"example.com\",\"type\":\"MX\",\"name\":\"example.com\",\"content\":\"mail.example.com\",\"priority\":10,\"existing\":[{\"id\":\"r1\",\"type\":\"MX\",\"name\":\"example.com\",\"content\":\"mail.example.com\",\"priority\":10}]}")
  let _ = cf_plan_put_dns("{\"zoneId\":\"z1\",\"zoneName\":\"example.com\",\"type\":\"MX\",\"name\":\"example.com\",\"content\":\"mail.example.com\",\"priority\":10,\"existing\":[]}")
  assert_eq(cf_check_alert_type("incident_alert", "Incident").length() > 0, true)
  assert_eq(cf_check_alert_type("health_check_status_notification", "Health").length() > 0, true)
  assert_eq(cf_check_alert_type("billing_usage_alert", "Billing").length() > 0, true)
}

///|
test "coverage_final_95plus" {
  // === 1. x_media_actions.mbt ===
  assert_eq(x_media_parse_action("upload_video", "@bad!acct", "m1/a1").ok, false)
  assert_eq(x_media_parse_action("upload_media", "@alice", "m1/bad!att").ok, false)
  assert_eq(x_media_parse_action("upload_media", "@alice", "m1/a_1.2:3-4").ok, true)
  assert_eq(x_media_parse_action("publish_video", "@alice", "not-json").ok, false)
  assert_eq(x_media_parse_action("publish_video", "@alice", "{\"text\":\"hi\",\"video\":123}").ok, false)
  assert_eq(x_media_parse_action("publish_video", "@alice", "{\"text\":\"hi\",\"video\":\"bad\"}").ok, false)
  assert_eq(x_media_parse_action("publish_video", "@alice", "{\"text\":\"hi\",\"video\":\"m1/a1\",\"replyTo\":\"bad\"}").ok, false)
  assert_eq(x_media_parse_action("publish_media", "@alice", "{\"text\":\"hi\",\"media\":[\"m1/a1\"],\"replyTo\":\"bad\"}").ok, false)
  assert_eq(x_media_parse_action("publish_media", "@alice", "not-json").ok, false)
  assert_eq(x_media_parse_action("publish_media", "", "{\"text\":\"hi\",\"media\":[\"m1/a1\"]}").ok, false)
  let big_x = "{\"text\":\"" + "a".repeat(31000) + "\",\"media\":[\"m1/a1\"]}"
  assert_eq(x_media_parse_action("publish_media", "@alice", big_x).ok, false)
  let thread_too_many = "{\"posts\":[{\"text\":\"1\",\"media\":[\"m1/a1\",\"m1/a2\",\"m1/a3\",\"m1/a4\"]},{\"text\":\"2\",\"media\":[\"m2/a1\",\"m2/a2\",\"m2/a3\",\"m2/a4\"]},{\"text\":\"3\",\"media\":[\"m3/a1\",\"m3/a2\",\"m3/a3\",\"m3/a4\"]},{\"text\":\"4\",\"media\":[\"m4/a1\",\"m4/a2\",\"m4/a3\",\"m4/a4\"]},{\"text\":\"5\",\"media\":[\"m5/a1\"]}]}"
  assert_eq(x_media_parse_action("thread", "@alice", thread_too_many).ok, false)
  assert_eq(x_media_parse_action("publish_media", "@alice", "{\"text\":\"hi\",\"media\":[\"m1/a1\",\"m1/a2\",\"m1/a3\",\"m1/a4\",\"m1/a5\"]}").ok, false)
  assert_eq(x_media_parse_action("publish_media", "@alice", "{\"text\":\"hi\",\"media\":[\"bad\"]}").ok, false)

  // === 2. google_admob.mbt ===
  assert_eq(admob_valid_ad_unit_id("ca-app-pub-1234567890123456/123456789a"), false)
  assert_eq(admob_parse_report_options("start=2026-02-30 end=2026-03-01").ok, false)
  assert_eq(admob_parse_report_options("start=2026-01-01 end=2025-12-01").ok, false)
  let _ = admob_parse_report_options("limit=0")
  let _ = admob_parse_list_adunits("extra words here")
  let _ = admob_format_apps("{\"apps\":[{\"appId\":\"ca-app-pub-1234567890123456~1234567890\",\"platform\":\"IOS\"},123]}", "pub-1")
  let _ = admob_format_adunits("{\"adUnits\":[{\"adUnitId\":\"ca-app-pub-1234567890123456/1234567890\",\"appId\":\"a1\",\"displayName\":\"B\",\"adFormat\":\"BANNER\"},123]}", "pub-1", "")
  let rpt_ok = admob_format_report(
    "{\"account\":\"pub-1\",\"accountCurrency\":\"USD\",\"start\":\"2026-01-01\",\"end\":\"2026-01-15\",\"timeZone\":\"UTC\",\"options\":{\"type\":\"network\",\"dimensions\":[\"DATE\",\"MONTH\",\"APP\"],\"limit\":1},\"raw\":{\"items\":[{\"header\":{\"localizationSettings\":{\"currencyCode\":\"\"}}},{\"row\":{\"dimensionValues\":{\"DATE\":{\"value\":\"20260115\"},\"MONTH\":{\"value\":\"202601\"},\"APP\":{\"value\":\"app1\",\"displayLabel\":\"MyApp\"}},\"metricValues\":{\"ESTIMATED_EARNINGS\":{\"microsValue\":\"2500000\"},\"IMPRESSIONS\":{\"integerValue\":\"1000\"},\"MATCHED_REQUESTS\":{\"integerValue\":\"800\"},\"AD_REQUESTS\":{\"integerValue\":\"1000\"},\"MATCH_RATE\":{\"doubleValue\":0.8},\"IMPRESSION_CTR\":{\"doubleValue\":1.0},\"OBSERVED_ECPM\":{\"doubleValue\":2.5}}}},{\"row\":{\"dimensionValues\":{\"DATE\":{\"value\":\"20260116\"}},\"metricValues\":{\"ESTIMATED_EARNINGS\":{\"microsValue\":\"1000000\"},\"IMPRESSIONS\":{\"integerValue\":\"500\"},\"MATCHED_REQUESTS\":{\"integerValue\":\"400\"},\"AD_REQUESTS\":{\"integerValue\":\"500\"}}}},{\"footer\":{\"matchingRowCount\":\"10\",\"warnings\":[{\"type\":\"DATA_DELAYED\",\"description\":\"partial\"},{\"type\":\"ONLY_TYPE\"}]}}]}}",
  )
  assert_eq(rpt_ok.ok, true)
  let rpt_med = admob_format_report(
    "{\"account\":\"pub-1\",\"accountCurrency\":\"EUR\",\"start\":\"2026-01-01\",\"end\":\"2026-01-15\",\"timeZone\":\"UTC\",\"options\":{\"type\":\"mediation\",\"dimensions\":[\"DATE\"],\"limit\":5},\"raw\":{\"items\":[{\"row\":{\"dimensionValues\":{\"DATE\":{\"value\":\"bad\"}},\"metricValues\":{\"ESTIMATED_EARNINGS\":{\"microsValue\":\"-500\"},\"IMPRESSIONS\":{\"integerValue\":\"0\"}}}}]}}",
  )
  assert_eq(rpt_med.ok, true)

  // === 3. google_play_analytics.mbt ===
  assert_eq(gplay_parse_action("vitals_overview", "bad=1", "", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("vitals_metric", "crash", "days=0", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("vitals_metric", "crash", "limit=0", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("vitals_metric", "crash", "by=bogus", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("error_issues", "", "days=0", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("error_issues", "", "limit=0", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("reviews", "", "limit=0", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("reviews", "", "stars=9", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("reviews", "", "lang=bad!lang", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("voided_purchases", "", "days=0", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("voided_purchases", "", "limit=0", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("store_reports", "installs", "month=bad", 1700000000000.0).ok, false)
  assert_eq(gplay_parse_action("store_reports", "installs", "bucket=bad!", 1700000000000.0).ok, false)
  let vp_ok = gplay_format_voided_purchases(
    "com.a",
    30,
    "{\"voidedPurchases\":[123,{\"orderId\":\"O1\",\"voidedSource\":0,\"voidedReason\":0},{\"orderId\":\"O2\",\"voidedSource\":\"0\",\"voidedReason\":\"2\"},{\"orderId\":\"O3\",\"voidedSource\":\"1\",\"voidedReason\":\"3\"},{\"orderId\":\"O4\",\"voidedSource\":\"2\",\"voidedReason\":\"4\"},{\"orderId\":\"O5\",\"voidedSource\":\"9\",\"voidedReason\":\"6\"},{\"orderId\":\"O6\",\"voidedSource\":null,\"voidedReason\":\"8\"},{\"orderId\":\"O7\",\"voidedSource\":99,\"voidedReason\":\"99\",\"voidedTimeMillis\":1700000000000},{\"orderId\":\"O8\",\"voidedSource\":1,\"voidedReason\":null}]}",
  )
  assert_eq(vp_ok.length() > 0, true)
  for kind in ["installs", "store_performance", "ratings", "crashes", "sales", "earnings", "subscriptions", "unknown"] {
    let _ = gplay_plan_store_reports(
      "{\"packageName\":\"com.a\",\"kind\":\"" +
      kind +
      "\",\"month\":\"202601\",\"inputBucket\":\"pubsite_prod_rev_12345678901234567890\",\"oauthToken\":\"tok\",\"oauthScopes\":\"https://www.googleapis.com/auth/devstorage.read_only\",\"googlePlayStorageScope\":true}",
    )
  }
  assert_eq(
    gplay_plan_store_reports(
      "{\"packageName\":\"com.a\",\"kind\":\"installs\",\"month\":\"202601\",\"inputBucket\":\"pubsite_prod_rev_12345678901234567890\",\"oauthToken\":\"tok\",\"oauthScopes\":\"https://www.googleapis.com/auth/androidpublisher\",\"googlePlayStorageScope\":true}",
    ).ok,
    false,
  )
  assert_eq(
    gplay_plan_store_reports(
      "{\"packageName\":\"com.a\",\"kind\":\"installs\",\"month\":\"202601\",\"inputBucket\":\"\",\"oauthToken\":\"tok\",\"oauthScopes\":\"\",\"googlePlayStorageScope\":false}",
    ).ok,
    false,
  )
  assert_eq(
    gplay_plan_store_reports(
      "{\"packageName\":\"com.a\",\"kind\":\"installs\",\"month\":\"202601\",\"inputBucket\":\"pubsite_prod_rev_12345678901234567890\"}",
    ).ok,
    false,
  )
  // CSV with trailing quote / empty rows / max rows limit
  let _ = gplay_parse_csv_rows("a,b\n1,2\n3,4\n5,6", 2)
  let _ = gplay_summarize_play_csv("Date,Metric\n2026-01-01,10\n2026-01-02,\n2026-01-03,abc\n2026-01-04,20", 10)

  // === 4. app_store_connect.mbt ===
  assert_eq(asc_format_problem("{\"errors\":[{\"code\":\"C1\"},{\"code\":\"C2\"},{\"code\":\"C3\"},{\"code\":\"C4\"}]}", true).length() > 0, true)
  assert_eq(asc_format_problem("{\"errors\":[{\"title\":\"T1\"},{\"code\":\"C2\"},{\"detail\":\"D3\",\"meta\":{\"associatedErrors\":{\"f\":[{\"detail\":\"AD1\"}]}}}]}", false).length() > 0, true)
  assert_eq(asc_validate_url_parts("GET", "/v1/apps", "a=1", false, false, "bad!host").ok, false)
  assert_eq(asc_validate_url_parts("GET", "https://evil.com/v1/apps", "", true, false, "").ok, false)
  let _ = asc_plan_webhook_sync(
    "{\"appId\":\"com.example.app\",\"bundleId\":\"com.example.app\",\"ingressUrl\":\"https://hub.example.com/hook?x=1\",\"secret\":\"sec1234567890123456\",\"existing\":[]}",
  )
  let _ = asc_validate_relationship_snapshot("{\"data\":[{\"id\":\"1\",\"type\":\"apps\"}],\"meta\":{\"paging\":{\"total\":1,\"limit\":10}},\"links\":{\"next\":\"https://api.appstoreconnect.apple.com/v1/x\"}}")
  let _ = asc_decode_cursor("eyJ1cmwiOiJodHRwOi8vZXZpbC5jb20ifQ")

  // === 5. graphql_gateway.mbt ===
  assert_eq(graphql_validate_extract("{\"providerId\":\"github\",\"expectedKind\":\"query\",\"rawBodyText\":\"\"}").ok, false)
  assert_eq(graphql_validate_extract("{\"providerId\":\"github\",\"expectedKind\":\"mutation\",\"requireDigest\":true,\"rawBodyText\":\"\"}").ok, false)
  assert_eq(graphql_validate_extract("{\"providerId\":\"github\",\"expectedKind\":\"mutation\",\"requireDigest\":false,\"rawBodyText\":\"\"}").ok, false)
  assert_eq(graphql_validate_extract("{\"providerId\":\"github\",\"expectedKind\":\"query\",\"rawBodyText\":\"query { \"}").ok, false)
  assert_eq(graphql_validate_extract("{\"providerId\":\"github\",\"expectedKind\":\"mutation\",\"rawBodyText\":\"mutation { a }\",\"snapshot\":{\"query\":\"query { \"}}").ok, false)
  assert_eq(graphql_validate_extract("{\"providerId\":\"github\",\"expectedKind\":\"mutation\",\"rawBodyText\":\"mutation { a }\",\"snapshot\":{\"query\":\"mutation { b }\"}}").ok, false)
  // fragment spreading another fragment pushing field count > 150 and depth > 12
  let f_deep = "query Q { a { b { c { d { e { f { ...F1 } } } } } } } fragment F1 on T { ...F2 } fragment F2 on T { g { h { i { j { k { l { m } } } } } } }"
  assert_eq(graphql_classify_document(f_deep, "").ok, false)
  let f_wide = StringBuilder()
  f_wide.write_string("query Q { ...F1 } fragment F1 on Q { ...F2 ")
  for i = 0; i < 80; i = i + 1 {
    f_wide.write_string("x" + i.to_string() + " ")
  }
  f_wide.write_string("} fragment F2 on Q { ")
  for i = 0; i < 80; i = i + 1 {
    f_wide.write_string("y" + i.to_string() + " ")
  }
  f_wide.write_string("}")
  assert_eq(graphql_classify_document(f_wide.to_string(), "").ok, false)

  // === 6. sentry_actions.mbt ===
  assert_eq(sentry_parse_action("list_issues", "", "project=bad!slug").ok, false)
  assert_eq(sentry_parse_action("list_issues", "", "status=bogus").ok, false)
  assert_eq(sentry_parse_action("list_issues", "", "sort=bogus").ok, false)
  assert_eq(sentry_parse_action("list_issues", "", "limit=999").ok, false)
  assert_eq(sentry_parse_action("list_issues", "", "unknown=1").ok, false)
  assert_eq(sentry_parse_action("list_issues", "", "\"unclosed").ok, false)
  assert_eq(sentry_parse_action("create_project", "my-org", "name=\"App\" slug=BAD!").ok, false)
  assert_eq(sentry_parse_action("create_project", "my-org", "name=\"App\" team=BAD!").ok, false)
  assert_eq(sentry_parse_action("create_project", "my-org", "name=\"App\" platform=BAD!").ok, false)
  assert_eq(sentry_parse_action("create_project", "my-org", "name=\"App\" extra=1").ok, false)
  // DSN validation failure arms (valid 32-char hex key vs bad scheme/host/query/path/key)
  let k32 = "0123456789abcdef0123456789abcdef"
  let dsn_cases = [
    "[{\"isActive\":true,\"dsn\":{\"public\":\"https://" + k32 + "@sentry.io/1?q=1\"}}]",
    "[{\"isActive\":true,\"dsn\":{\"public\":\"https://" + k32 + "@sentry.io\"}}]",
    "[{\"isActive\":true,\"dsn\":{\"public\":\"https://short@sentry.io/1\"}}]",
    "[{\"isActive\":true,\"dsn\":{\"public\":\"https://0123456789abcdef0123456789abcdez@sentry.io/1\"}}]",
    "[{\"isActive\":true,\"dsn\":{\"public\":\"https://" + k32 + "@sentry.io/notnum\"}}]",
    "[{\"isActive\":true,\"dsn\":{\"public\":\"https://" + k32 + "@sentry.io/12345\"}}]",
  ]
  for dc in dsn_cases {
    let _ = sentry_select_public_dsn(dc, false, "proj")
  }
  let _ = sentry_validate_issue_event("{\"id\":\"1\",\"shortId\":\"P-1\",\"title\":\"T\",\"status\":\"unresolved\"}", "{\"eventID\":\"e1\",\"groupID\":\"999\"}", "1", "org")
  let projs_many = StringBuilder()
  projs_many.write_string("[")
  for i = 0; i < 30; i = i + 1 {
    if i > 0 {
      projs_many.write_char(',')
    }
    projs_many.write_string("{\"slug\":\"p" + i.to_string() + "\",\"name\":\"P" + i.to_string() + "\",\"platform\":\"node\"}")
  }
  projs_many.write_string("]")
  let _ = sentry_format_project_list(projs_many.to_string(), "org")
  // sentry_extract_exception_context with big exception/breadcrumbs/tags to hit partial=true + truncation
  let ex_big = StringBuilder()
  ex_big.write_string("{\"eventID\":\"e1\",\"request\":{\"url\":\"https://example.com\"},\"entries\":[{\"type\":\"exception\",\"data\":{\"values\":[123,{\"type\":\"E\",\"value\":\"v\",\"stacktrace\":{\"frames\":[123")
  for i = 0; i < 35; i = i + 1 {
    ex_big.write_string(",{\"filename\":\"src/f" + i.to_string() + ".ts\",\"function\":\"fn" + i.to_string() + "\",\"lineNo\":" + i.to_string() + ",\"inApp\":true}")
  }
  ex_big.write_string("]}}]}},{\"type\":\"breadcrumbs\",\"data\":{\"values\":[123")
  for i = 0; i < 25; i = i + 1 {
    ex_big.write_string(",{\"category\":\"http\",\"message\":\"req " + i.to_string() + " https://user@example.com/a?b=c\"}")
  }
  ex_big.write_string("]}},{\"type\":\"message\",\"data\":{\"formatted\":\"m\"}}]}")
  let _ = sentry_extract_exception_context(ex_big.to_string(), "my-org")

  // === 7. gmail_actions.mbt ===
  assert_eq(gmail_decode_entities("&#x61; &#x41; &#x; &bad;"), "a A &#x; &bad;")
  let _ = gmail_html_to_text("<div>a\u0007\u0008b</div><123><a><a href=https://ex.com/u>U</a><a href=\"\">E</a><p>x</p><")
  let _ = gmail_extract_links("<a href=https://ex.com/unquoted>U</a><a href='https://ex.com/single'>S</a><a href=\"https://ex.com/unquoted\">Dup</a><a href=\"mailto:a@b.com\">Mail</a><a name=\"x\">NoHref</a><a href=\"unclosed", "plain https://ex.com/unquoted https://ex.com/p2")
  assert_eq(gmail_parse_action("search", "bad-target", "q").ok, false)
  assert_eq(gmail_parse_action("search", "*", "a".repeat(520)).ok, false)
  assert_eq(gmail_parse_action("read", "bad!id", "").ok, false)
  assert_eq(gmail_parse_action("send_draft", "bad!id", "").ok, false)
  assert_eq(gmail_parse_action("reply", "bad!id", "hi").ok, false)
  assert_eq(gmail_parse_action("reply", "18f123456789abcd", "").ok, false)
  let draft_long_to = "{\"id\":\"d1\",\"message\":{\"id\":\"m1\",\"payload\":{\"mimeType\":\"text/html\",\"headers\":[{\"name\":\"To\",\"value\":\"" +
    "user@example.com, ".repeat(300) +
    "\"}],\"body\":{\"data\":\"PGI+aGk8L2I+\"}}}}"
  let _ = gmail_summarize_draft(draft_long_to)
  let draft_many_parts = StringBuilder()
  draft_many_parts.write_string("{\"id\":\"d1\",\"message\":{\"id\":\"m1\",\"payload\":{\"mimeType\":\"multipart/mixed\",\"parts\":[")
  for i = 0; i < 120; i = i + 1 {
    if i > 0 {
      draft_many_parts.write_char(',')
    }
    draft_many_parts.write_string("{\"mimeType\":\"application/pdf\",\"filename\":\"f" + i.to_string() + ".pdf\",\"body\":{\"attachmentId\":\"att" + i.to_string() + "\"}}")
  }
  draft_many_parts.write_string("]}}}")
  assert_eq(gmail_summarize_draft(draft_many_parts.to_string()).ok, false)
  let draft_html_only = "{\"id\":\"d1\",\"message\":{\"id\":\"m1\",\"payload\":{\"mimeType\":\"text/html\",\"headers\":[{\"name\":\"To\",\"value\":\"a@b.com\"},{\"name\":\"Subject\",\"value\":\"S\"}],\"body\":{\"data\":\"PGI+aGk8L2I+\"}}}}"
  assert_eq(gmail_summarize_draft(draft_html_only).ok, true)
  let _ = gmail_extract_bodies("{\"mimeType\":\"multipart/mixed\",\"parts\":[{\"mimeType\":\"multipart/alternative\",\"parts\":[{\"mimeType\":\"text/plain\",\"body\":{\"data\":\"aGk=\"}}]}]}")
  let _ = gmail_find_external_bodies("{\"mimeType\":\"multipart/mixed\",\"parts\":[{\"mimeType\":\"multipart/alternative\",\"parts\":[{\"mimeType\":\"text/plain\",\"body\":{\"attachmentId\":\"att1\",\"size\":10}}]}]}")
}

///|
test "coverage_last_three_96plus" {
  // === app_store_connect.mbt ===
  let _ = asc_freeze_app_input("not-json", "not-json", "not-json")
  assert_eq(asc_decode_cursor("").ok, false)
  assert_eq(asc_decode_cursor("abc").ok, false)
  assert_eq(asc_validate_relationship_snapshot("{\"data\":[{\"type\":\"bad!type\",\"id\":\"1\"}]}").ok, false)
  assert_eq(asc_validate_relationship_snapshot("{\"data\":[{\"type\":\"apps\",\"id\":\"bad!id\"}]}").ok, false)
  assert_eq(asc_validate_relationship_snapshot("{\"data\":{\"type\":\"apps\",\"id\":\"bad!id\"}}").ok, false)
  assert_eq(asc_validate_relationship_snapshot("{\"data\":123}").ok, false)

  // === sentry_actions.mbt ===
  assert_eq(sentry_parse_action("create_project", "proj", "noequals").ok, false)
  assert_eq(sentry_parse_action("create_project", "proj", "badkey=val").ok, false)
  assert_eq(sentry_parse_action("create_project", "proj", "platform=node platform=go").ok, false)
  assert_eq(sentry_parse_action("create_project", "proj", "platform=").ok, false)
  assert_eq(sentry_parse_action("create_project", "proj", "name=\"\"").ok, false)
  assert_eq(sentry_parse_action("create_project", "proj", "name='unclosed").ok, false)
  assert_eq(sentry_parse_action("create_project", "proj", "platform=BAD!SLUG").ok, false)
  assert_eq(sentry_parse_action("create_project", "proj", "team=BAD!TEAM").ok, false)
  assert_eq(sentry_parse_action("create_project", "proj", "name=bad\u0007name").ok, false)
  assert_eq(sentry_parse_action("create_project", "proj", "platform=node   ").ok, true)
  // > 50 projects to trigger "(first N of M)" truncation
  let projs_60 = StringBuilder()
  projs_60.write_string("[123")
  for i = 0; i < 65; i = i + 1 {
    projs_60.write_string(",{\"slug\":\"p" + i.to_string() + "\",\"name\":\"P" + i.to_string() + "\",\"platform\":\"node\"}")
  }
  projs_60.write_string("]")
  let _ = sentry_format_project_list(projs_60.to_string(), "org")
  // sentry_extract_exception_context bare origin URL, long path, non-object entries, many entries
  let _ = sentry_extract_exception_context("{\"eventID\":\"e1\",\"request\":{\"url\":\"https://example.com\"}}", "org")
  let _ = sentry_extract_exception_context("{\"eventID\":\"e1\",\"request\":{\"url\":\"/" + "a".repeat(520) + "\"}}", "org")
  let _ = sentry_extract_exception_context("{\"eventID\":\"e1\",\"request\":{\"url\":\"/a@b+c!bad\"}}", "org")
  let _ = sentry_extract_exception_context("{\"eventID\":\"e1\",\"entries\":[123,{\"type\":\"exception\",\"data\":{\"values\":[{\"type\":\"E\",\"value\":\"v\",\"stacktrace\":{\"frames\":[123,{\"filename\":\"a.ts\"}]}}]}},{\"type\":\"breadcrumbs\",\"data\":{\"values\":[123,{\"category\":\"http\",\"message\":\"m\"}]}}]}", "org")
  let many_ex = StringBuilder()
  many_ex.write_string("{\"eventID\":\"e1\",\"entries\":[{\"type\":\"exception\",\"data\":{\"values\":[")
  for i = 0; i < 10; i = i + 1 {
    if i > 0 {
      many_ex.write_char(',')
    }
    many_ex.write_string("{\"type\":\"Err" + i.to_string() + "\",\"value\":\"" + "x".repeat(400) + "\"}")
  }
  many_ex.write_string("]}},{\"type\":\"message\",\"data\":{\"formatted\":\"" + "y".repeat(2000) + "\"}}]}")
  let _ = sentry_extract_exception_context(many_ex.to_string(), "org")
  let _ = sentry_validate_created_project("{\"slug\":\"my-proj\",\"name\":\"My Proj\"}", "org", "other-slug")
  let _ = sentry_validate_issue_event("{\"id\":\"1\",\"shortId\":\"P-1\",\"title\":\"T\",\"status\":\"unresolved\"}", "not-json", "1", "org")

  // === gmail_actions.mbt ===
  assert_eq(gmail_decode_entities("&#x61; &#x41; &#x; &#;"), "a A &#x; &#;")
  let _ = gmail_html_to_text("<div>\u0007\u0008hi</div><123><a><p>x</p><")
  let _ = gmail_extract_links(
    "<a   href = https://ex.com/unq >U</a><a data-href=\"x\" href=\"https://ex.com/b\">B</a><a href=\"https://ex.com/c\">C</a><a href=\"https://ex.com/c\">Dup</a><a href=\"javascript:alert(1)\">JS</a><a >no</a><a href=\"https://ex.com/unclosed",
    "",
  )
  // > 100 MIME parts in gmail_extract_bodies to hit GMAIL_MAX_PARTS
  let parts_110 = StringBuilder()
  parts_110.write_string("{\"mimeType\":\"multipart/mixed\",\"parts\":[")
  for i = 0; i < 110; i = i + 1 {
    if i > 0 {
      parts_110.write_char(',')
    }
    parts_110.write_string("{\"mimeType\":\"text/plain\",\"body\":{\"data\":\"aGk=\"}}")
  }
  parts_110.write_string("]}")
  let _ = gmail_extract_bodies(parts_110.to_string())
  // plain stands in for html -> clears plain (L803)
  let _ = gmail_extract_bodies(
    "{\"mimeType\":\"multipart/alternative\",\"parts\":[{\"mimeType\":\"text/plain\",\"body\":{\"data\":\"aGk=\"}},{\"mimeType\":\"text/html\",\"body\":{\"data\":\"PGgxPkhlbGxvIFdvcmxkPC9oMT48cD5UaGlzIGlzIGEgbXVjaCBsb25nZXIgSFRNTCBtZXNzYWdlIHdpdGggbGlua3MgYW5kIGNvbnRlbnQuPC9wPg==\"}}]}",
  )
  // authentication-results edge cases + numeric internalDate
  let _ = gmail_format_message_text(
    "{\"id\":\"m1\",\"threadId\":\"t1\",\"internalDate\":1700000000000,\"payload\":{\"headers\":[{\"name\":\"Authentication-Results\",\"value\":\"mx.google.com   ; xspf=fail spf=pass dkim=pass dmarc=pass\"}],\"mimeType\":\"text/plain\",\"body\":{\"data\":\"aGk=\"}}}",
    "1",
    "m1",
  )
  let _ = gmail_format_message_text(
    "{\"id\":\"m1\",\"threadId\":\"t1\",\"payload\":{\"headers\":[{\"name\":\"Authentication-Results\",\"value\":\"mx.google.com   no-semicolon\"}],\"mimeType\":\"text/plain\",\"body\":{\"data\":\"aGk=\"}}}",
    "1",
    "m1",
  )
  let _ = gmail_extract_sender_address("Bob (work) (extra) <bob@example.com>", "")
  let _ = gmail_extract_sender_address("\"Escaped \\\"Name\\\"\" <esc@example.com>", "")
  let _ = gmail_build_raw_message(
    "{\"from\":\"a@b.com\",\"to\":[\"c@d.com\"],\"subject\":\"S\",\"body\":\"B\",\"attachments\":[{\"filename\":\"bad!!file  name.txt\",\"mimeType\":\"text/plain\",\"contentBase64\":\"aGk=\"}]}",
    "bnd1",
  )
  let _ = gmail_plan_reply_headers(
    "{\"message\":{\"id\":\"m1\",\"payload\":{\"headers\":[{\"name\":\"From\",\"value\":\"alice@example.com\"},{\"name\":\"To\",\"value\":\"me@example.com, bob@example.com\"},{\"name\":\"Cc\",\"value\":\"carol@example.com\"},{\"name\":\"Subject\",\"value\":\"Re: Hello\"}]}},\"mailbox\":\"me@example.com\",\"replyAll\":true}",
  )
}

///|
test "coverage_sentry_and_gmail_finish" {
  // === sentry_actions.mbt ===
  let entries_arr = "[123,{\"type\":\"exception\",\"data\":{\"values\":123}},{\"type\":\"exception\",\"data\":{\"values\":[123,{},{\"type\":\"E1\",\"value\":\"v1\"},{\"type\":\"E2\",\"value\":\"v2\"},{\"type\":\"E3\",\"value\":\"v3\"},{\"type\":\"E4\",\"value\":\"v4\"}]}},{\"type\":\"exception\",\"data\":{\"values\":[{\"type\":\"E5\",\"value\":\"v5\"}]}}]"
  assert_eq(sentry_extract_exception_context(entries_arr, "{}").ok, true)
  let projs_valid = StringBuilder()
  projs_valid.write_string("[")
  for i = 0; i < 65; i = i + 1 {
    if i > 0 {
      projs_valid.write_char(',')
    }
    projs_valid.write_string("{\"slug\":\"p" + i.to_string() + "\",\"name\":\"P" + i.to_string() + "\",\"platform\":\"node\"}")
  }
  projs_valid.write_string("]")
  assert_eq(sentry_format_project_list("org", projs_valid.to_string()).ok, true)
  let _ = sentry_format_project_list("org", "[123]")
  // === gmail_actions.mbt ===
  let html_links = "<article>x</article><a   href = https://ex.com/unq >U\n\tLabel</a><a data-href=\"x\" href=\"https://ex.com/b\">B</a><a href=\"https://ex.com/unq\">Dup</a><a href=\"javascript:alert(1)\">JS</a><a >no</a><a href=\"https://ex.com/c\">C</a"
  let plain_links = "https://ex.com/b https://ex.com/plain"
  assert_eq(gmail_extract_links(plain_links, html_links).length() > 2, true)
  assert_eq(gmail_extract_links("", "<a href=\"https://ex.com/unclosed").length() > 0, true)
  assert_eq(gmail_extract_links("", "<a href=\"https://ex.com/noclose\">X").length() > 0, true)
  // > 25 links to hit GMAIL_MAX_LINKS
  let many_links = StringBuilder()
  for i = 0; i < 30; i = i + 1 {
    many_links.write_string("<a href=\"https://ex.com/" + i.to_string() + "\">L" + i.to_string() + "</a>")
  }
  assert_eq(gmail_extract_links("", many_links.to_string()).length() > 2, true)
  let _ = gmail_file_headers("bad\n\"name\\.txt", "text/plain")
  let _ = gmail_decode_entities("&#x61;")
}
