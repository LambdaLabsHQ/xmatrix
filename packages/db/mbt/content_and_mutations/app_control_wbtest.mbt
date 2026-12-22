///|
test "app_control string arrays, metadata lists, cursors, roles, limits" {
  assert_eq(
    normalize_app_string_array_json("", false, "scopes", "[\"a\"]").json,
    "[\"a\"]",
  )
  assert_eq(
    normalize_app_string_array_json("[\" b \",\"a\",\"b\"]", true, "scopes", "[]").json,
    "[\"a\",\"b\"]",
  )
  assert_false(normalize_app_string_array_json("{}", true, "scopes", "[]").ok)
  assert_false(normalize_app_string_array_json("[\"\"]", true, "scopes", "[]").ok)
  assert_false(normalize_app_string_array_json("[123]", true, "scopes", "[]").ok)

  let long_arr : Array[Json] = []
  for i = 0; i < 201; i = i + 1 {
    long_arr.push(jstr("x" + i.to_string()))
  }
  assert_false(
    normalize_app_string_array_json(jarr(long_arr).stringify(), true, "f", "[]").ok,
  )

  assert_eq(append_app_metadata_lists_json("{\"a\":1}", "", false).json, "{\"a\":1}")
  let merged = append_app_metadata_lists_json(
    "{\"orgs\":[\"o1\",123]}",
    "{\"orgs\":\" o2 \"}",
    true,
  )
  assert_true(merged.ok)
  assert_eq(merged.json, "{\"orgs\":[\"o1\",\"o2\"]}")
  let dup = append_app_metadata_lists_json("{\"orgs\":[\"o1\"]}", "{\"orgs\":\"o1\"}", true)
  assert_true(dup.ok)
  let fresh = append_app_metadata_lists_json("invalid", "{\"orgs\":\"o1\"}", true)
  assert_true(fresh.ok)
  assert_false(append_app_metadata_lists_json("{}", "[]", true).ok)
  assert_false(append_app_metadata_lists_json("{}", "{\"orgs\":123}", true).ok)
  assert_false(append_app_metadata_lists_json("{\"orgs\":\"str\"}", "{\"orgs\":\"a\"}", true).ok)

  assert_true(parse_app_page_cursor(None, 2) is None)
  assert_true(parse_app_page_cursor(Some(""), 2) is None)
  assert_true(parse_app_page_cursor(Some("bad"), 2) is None)
  assert_true(parse_app_page_cursor(Some("[\"a\"]"), 2) is None)
  assert_true(parse_app_page_cursor(Some("[\"a\",1]"), 2) is None)
  assert_eq(parse_app_page_cursor(Some("[\"a\",\"b\"]"), 2).unwrap().length(), 2)

  assert_false(check_app_space_role(None, false, false))
  assert_false(check_app_space_role(Some("member"), true, false))
  assert_true(check_app_space_role(Some("admin"), true, true))
  assert_true(check_app_space_role(Some("owner"), true, true))
  assert_false(check_app_space_role(Some("viewer"), false, true))
  assert_false(check_app_space_role(Some("participant"), false, true))
  assert_true(check_app_space_role(Some("viewer"), false, false))

  assert_eq(normalize_github_source_kind(Some("issue")), "issue")
  assert_eq(normalize_github_source_kind(Some("workflow_run")), "workflow_run")
  assert_eq(normalize_github_source_kind(Some("other")), "repository")
  assert_eq(normalize_github_source_kind(None), "repository")

  assert_true(validate_app_limit(10.0, 500).ok)
  assert_false(validate_app_limit(0.0, 500).ok)
  assert_false(validate_app_limit(501.0, 500).ok)
  assert_false(validate_app_limit(1.5, 500).ok)

  assert_true(validate_app_github_catalog_invalidation("12345", 50.0).ok)
  assert_false(validate_app_github_catalog_invalidation("0123", 50.0).ok)
  assert_false(validate_app_github_catalog_invalidation("12a", 50.0).ok)
  assert_false(validate_app_github_catalog_invalidation("123", 1001.0).ok)

  assert_true(validate_app_github_links_record(42.0, "[\"123\",\"123\",\"456\"]").ok)
  assert_false(validate_app_github_links_record(0.0, "[\"123\"]").ok)
  assert_false(validate_app_github_links_record(1.0, "{}").ok)
  assert_false(validate_app_github_links_record(1.0, "[\"0\"]").ok)
  assert_false(validate_app_github_links_record(1.0, "[123]").ok)
  let too_many_links : Array[Json] = []
  for i = 0; i < 101; i = i + 1 {
    too_many_links.push(jstr((i + 1).to_string()))
  }
  assert_false(validate_app_github_links_record(1.0, jarr(too_many_links).stringify()).ok)

  assert_eq(
    collect_github_installations_touched("slack", FixedArray::from_array(["{}"])).length(),
    0,
  )
  let touched = collect_github_installations_touched(
    "github",
    FixedArray::from_array([
      "{\"installationId\":\"1\",\"installationIds\":[\"2\",\"1\",3]}",
      "bad",
    ]),
  )
  assert_eq(touched.length(), 2)
  assert_eq(touched[0], "1")
  assert_eq(touched[1], "2")
}

///|
test "app_control routes, retirements, connector bindings, feed refs" {
  assert_true(validate_app_oauth_event_route("slack", 10.0).ok)
  assert_true(validate_app_oauth_event_route("linear", 100.0).ok)
  assert_false(validate_app_oauth_event_route("github", 10.0).ok)
  assert_false(validate_app_oauth_event_route("slack", 101.0).ok)

  assert_true(validate_app_vercel_event_route("team_abc-1", 10.0).ok)
  assert_true(validate_app_vercel_event_route("user_abc_1", 10.0).ok)
  assert_false(validate_app_vercel_event_route("org_abc", 10.0).ok)
  assert_false(validate_app_vercel_event_route("team_", 10.0).ok)
  assert_false(validate_app_vercel_event_route("team_a$b", 10.0).ok)

  assert_true(validate_app_retirement("vercel", "icfg_abc123", 10.0, Some("team_1")).ok)
  assert_false(validate_app_retirement("vercel", "bad", 10.0, Some("team_1")).ok)
  assert_false(validate_app_retirement("vercel", "icfg_a-b", 10.0, Some("team_1")).ok)
  assert_false(validate_app_retirement("vercel", "icfg_", 10.0, Some("team_1")).ok)
  assert_false(validate_app_retirement("vercel", "icfg_abc", 10.0, None).ok)
  assert_true(validate_app_retirement("slack", "T123_abc-1", 50.0, None).ok)
  assert_false(validate_app_retirement("slack", "", 50.0, None).ok)
  assert_false(validate_app_retirement("slack", "T123$", 50.0, None).ok)

  let uuid = "11111111-2222-3333-4444-555555555555"
  let hex64 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  assert_false(validate_app_connector_event_route_json("s:github", "bad").ok)
  let r_gchat = validate_app_connector_event_route_json(
    "s:googlechat",
    "{\"googleChatBinding\":{\"appIdentity\":\"app\",\"chatSpace\":\"spaces/AAA_1\",\"grantGeneration\":\"" + uuid + "\"}}",
  )
  assert_true(r_gchat.ok && r_gchat.bounded && r_gchat.has_chat && r_gchat.room_provider == "googlechat")
  assert_false(validate_app_connector_event_route_json(
    "s:googlechat",
    "{\"googleChatBinding\":{\"appIdentity\":\"app\",\"chatSpace\":\"bad\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).ok)
  assert_false(validate_app_connector_event_route_json(
    "s:googlechat",
    "{\"googleChatBinding\":{\"appIdentity\":\"app\",\"chatSpace\":\"spaces/\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).ok)
  assert_false(validate_app_connector_event_route_json(
    "s:googlechat",
    "{\"googleChatBinding\":{\"appIdentity\":\"app\",\"chatSpace\":\"spaces/a$b\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).ok)

  let r_teams = validate_app_connector_event_route_json(
    "s:teams",
    "{\"teamsBinding\":{\"appIdentity\":\"app\",\"chatSpace\":\"room-" + hex64 + "\",\"grantGeneration\":\"" + uuid + "\"}}",
  )
  assert_true(r_teams.ok && r_teams.room_provider == "teams")

  let r_tg = validate_app_connector_event_route_json(
    "s:telegram",
    "{\"telegramBinding\":{\"appIdentity\":\"app\",\"chatSpace\":\"-100123456\",\"grantGeneration\":\"" + uuid + "\"}}",
  )
  assert_true(r_tg.ok && r_tg.room_provider == "telegram")
  assert_false(validate_app_connector_event_route_json(
    "s:telegram",
    "{\"telegramBinding\":{\"appIdentity\":\"app\",\"chatSpace\":\"100\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).ok)
  assert_false(validate_app_connector_event_route_json(
    "s:telegram",
    "{\"telegramBinding\":{\"appIdentity\":\"app\",\"chatSpace\":\"-01\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).ok)

  let r_feishu = validate_app_connector_event_route_json(
    "s:feishu",
    "{\"feishuBinding\":{\"appIdentity\":\"app\",\"chatSpace\":\"ten_1/oc_abcd1234\",\"grantGeneration\":\"" + uuid + "\"}}",
  )
  assert_true(r_feishu.ok && r_feishu.room_provider == "feishu")
  assert_false(validate_app_connector_event_route_json(
    "s:feishu",
    "{\"feishuBinding\":{\"appIdentity\":\"app\",\"chatSpace\":\"a/b/oc_abcd\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).ok)
  assert_false(validate_app_connector_event_route_json(
    "s:feishu",
    "{\"feishuBinding\":{\"appIdentity\":\"app\",\"chatSpace\":\"/oc_abcd\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).ok)
  assert_false(validate_app_connector_event_route_json(
    "s:feishu",
    "{\"feishuBinding\":{\"appIdentity\":\"app\",\"chatSpace\":\"ten$/oc_abcd\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).ok)
  assert_false(validate_app_connector_event_route_json(
    "s:feishu",
    "{\"feishuBinding\":{\"appIdentity\":\"app\",\"chatSpace\":\"ten/xx_abcd\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).ok)
  assert_false(validate_app_connector_event_route_json(
    "s:feishu",
    "{\"feishuBinding\":{\"appIdentity\":\"app\",\"chatSpace\":\"ten/oc_ab\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).ok)
  assert_false(validate_app_connector_event_route_json(
    "s:feishu",
    "{\"feishuBinding\":{\"appIdentity\":\"app\",\"chatSpace\":\"ten/oc_ab$d\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).ok)

  let r_wecom = validate_app_connector_event_route_json(
    "s:wecom",
    "{\"wecomBinding\":{\"appIdentity\":\"wecom|ww12345678|" + hex64 + "\",\"companyDigest\":\"" + hex64 + "\",\"grantGeneration\":\"" + uuid + "\"}}",
  )
  assert_true(r_wecom.ok && r_wecom.bounded)
  assert_false(validate_app_connector_event_route_json(
    "s:wecom",
    "{\"wecomBinding\":{\"appIdentity\":\"bad\",\"companyDigest\":\"" + hex64 + "\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).ok)
  assert_false(validate_app_connector_event_route_json(
    "s:wecom",
    "{\"wecomBinding\":{\"appIdentity\":\"wecom|ww12345678|a|b\",\"companyDigest\":\"" + hex64 + "\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).ok)
  assert_false(validate_app_connector_event_route_json(
    "s:wecom",
    "{\"wecomBinding\":{\"appIdentity\":\"wecom|zz12345678|" + hex64 + "\",\"companyDigest\":\"" + hex64 + "\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).ok)
  assert_false(validate_app_connector_event_route_json(
    "s:wecom",
    "{\"wecomBinding\":{\"appIdentity\":\"wecom|ww123|" + hex64 + "\",\"companyDigest\":\"" + hex64 + "\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).ok)
  assert_false(validate_app_connector_event_route_json(
    "s:wecom",
    "{\"wecomBinding\":{\"appIdentity\":\"wecom|wx1234567$|" + hex64 + "\",\"companyDigest\":\"" + hex64 + "\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).ok)

  assert_true(validate_app_connector_event_route_json(
    "s:stripe",
    "{\"oauthBinding\":{\"providerId\":\"stripe\",\"grantGeneration\":\"" + uuid + "\"}}",
  ).bounded)
  assert_false(validate_app_connector_event_route_json(
    "s:stripe",
    "{\"oauthBinding\":{\"providerId\":\"stripe\",\"grantGeneration\":\"bad\"}}",
  ).ok)
  assert_true(validate_app_connector_event_route_json(
    "s:vercel",
    "{\"oauthBinding\":{\"providerId\":\"vercel\",\"credentialVersion\":2}}",
  ).ok)
  assert_false(validate_app_connector_event_route_json(
    "s:vercel",
    "{\"oauthBinding\":{\"providerId\":\"vercel\",\"credentialVersion\":0}}",
  ).ok)
  assert_true(validate_app_connector_event_route_json(
    "s:sentry",
    "{\"oauthBinding\":{\"providerId\":\"sentry\",\"credentialVersion\":1,\"grantGeneration\":\"" + uuid + "\"}}",
  ).bounded)
  assert_false(validate_app_connector_event_route_json(
    "s:sentry",
    "{\"oauthBinding\":{\"providerId\":\"sentry\",\"credentialVersion\":1}}",
  ).ok)

  let feed = normalize_app_space_feed_refs(FixedArray::from_array([" Repo/A ", "", "repo/a"]), 0.0)
  assert_eq(feed.refs.length(), 1)
  assert_eq(feed.refs[0], "repo/a")
  assert_eq(feed.limit, 50)
  assert_eq(normalize_app_space_feed_refs(FixedArray::from_array(["a"]), 500.0).limit, 200)
  assert_eq(normalize_app_space_feed_refs(FixedArray::from_array(["a"]), -5.0).limit, 1)
}

///|
test "app_control upsert, put_relation, finalize_execution, views" {
  let provider = "{\"authMode\":\"oauth\",\"scopes\":[\"read\",\"write\"],\"secretRefs\":[\"tok\"],\"capabilities\":[{\"id\":\"cap1\",\"scopes\":[\"read\"]},{\"id\":\"cap2\",\"scopes\":[\"write\"]}],\"metadataFields\":[\"org\",\"tags\"]}"
  let up1 = plan_app_upsert_json(
    provider,
    "{\"scopes\":[\"read\"],\"secretRefs\":[\"tok\"],\"metadata\":{\"org\":\"x\",\"connectedAccount\":\"forged\"},\"metadataAppend\":{\"tags\":\"t1\"}}",
    "{\"status\":\"configured\",\"auth_mode\":\"oauth\",\"version\":2,\"metadata_json\":{\"connectedAccount\":\"real\"}}",
    true,
  )
  assert_true(up1.ok)
  let up_init = plan_app_upsert_json(provider, "{\"initializeOnly\":true}", "{\"status\":\"configured\"}", true)
  assert_true(up_init.ok)
  assert_false(plan_app_upsert_json("bad", "{}", "", false).ok)
  assert_false(plan_app_upsert_json(provider, "bad", "", false).ok)
  assert_false(plan_app_upsert_json(provider, "{\"initializeOnly\":1}", "", false).ok)
  assert_false(plan_app_upsert_json(provider, "{\"status\":\"bogus\"}", "", false).ok)
  assert_false(plan_app_upsert_json(provider, "{\"status\":1}", "", false).ok)
  assert_false(plan_app_upsert_json(provider, "{\"authMode\":\"api-token\"}", "", false).ok)
  assert_false(plan_app_upsert_json(provider, "{\"authMode\":1}", "", false).ok)
  assert_false(plan_app_upsert_json(provider, "{\"scopes\":[\"bad\"]}", "", false).ok)
  assert_false(plan_app_upsert_json(provider, "{\"secretRefs\":[\"bad\"]}", "", false).ok)
  assert_false(plan_app_upsert_json(provider, "{\"capabilities\":[\"bad\"]}", "", false).ok)
  assert_false(plan_app_upsert_json(provider, "{\"metadata\":1}", "", false).ok)
  assert_false(plan_app_upsert_json(provider, "{\"metadata\":{\"bad\":1}}", "", false).ok)
  assert_false(plan_app_upsert_json(provider, "{\"agentId\":\"a1\"}", "", false).ok)
  assert_true(plan_app_upsert_json(provider, "{\"status\":\"error\",\"error\":\"boom\",\"initializeOnly\":false}", "", false).ok)
  assert_true(plan_app_upsert_json(provider, "{\"status\":\"error\"}", "", false).ok)

  let rel = plan_app_put_relation_json(
    "c1", "ch1", "issue", "org/repo#1", "[\"comments\"]", true, None, "[\"subscriber:u1\",\"other\"]", 1.0,
  )
  assert_true(rel.ok)
  assert_false(plan_app_put_relation_json("c1", "ch1", "bad", "r", "[]", true, None, "[]", 0.0).ok)
  assert_false(plan_app_put_relation_json("c1", "ch1", "repository", "r", "{}", true, None, "[]", 0.0).ok)
  let rel_existing = plan_app_put_relation_json(
    "c1", "ch1", "repository", "r", "[\"push\"]", true, Some("rel-1"), "[]", 2.0,
  )
  assert_true(rel_existing.ok)

  assert_true(validate_app_finalize_execution(1.0, 1.0, "pending", "completed", Some("reconnect")).ok)
  assert_true(validate_app_finalize_execution(1.0, 1.0, "pending", "failed", Some("credential:api_key")).ok)
  assert_false(validate_app_finalize_execution(2.0, 1.0, "pending", "completed", None).ok)
  assert_false(validate_app_finalize_execution(1.0, 1.0, "terminal", "completed", None).ok)
  assert_false(validate_app_finalize_execution(1.0, 1.0, "pending", "bogus", None).ok)
  assert_false(validate_app_finalize_execution(1.0, 1.0, "pending", "failed", Some("bad")).ok)
  assert_false(validate_app_finalize_execution(1.0, 1.0, "pending", "failed", Some("credential:")).ok)
  assert_false(validate_app_finalize_execution(1.0, 1.0, "pending", "failed", Some("credential:a$b")).ok)

  assert_true(validate_app_execution_visibility(Some("public")).ok)
  assert_true(validate_app_execution_visibility(Some("private")).ok)
  assert_false(validate_app_execution_visibility(Some("other")).ok)
  assert_false(validate_app_execution_visibility(None).ok)

  let ev = project_app_execution_view_json(
    "{\"space_id\":\"s1\",\"channel_id\":\"c1\",\"message_id\":\"m1\",\"provider_id\":\"gh\",\"provider_name\":\"GH\",\"action_id\":\"a\",\"action_label\":\"A\",\"status\":\"completed\",\"reason\":\"ok\",\"connection_id\":\"conn\",\"result_channel_id\":\"rc\",\"result_summary\":\"sum\",\"requested_by\":\"u1\",\"requested_by_label\":\"U\",\"requested_by_agent\":\"ag\",\"requested_by_harness\":\"h\",\"remedy\":\"credential:tok\",\"retry_command\":\"cmd\",\"result_visibility\":\"private\",\"version\":\"3\"}",
    "e1", "2026-01-01T00:00:00Z", "2026-01-02T00:00:00Z",
  )
  assert_true(ev.length() > 20)
  let ev2 = project_app_execution_view_json(
    "{\"space_id\":\"s1\",\"channel_id\":\"c1\",\"message_id\":\"m1\",\"provider_id\":\"gh\",\"provider_name\":\"GH\",\"status\":\"failed\",\"requested_by\":\"u1\",\"remedy\":\"reconnect\",\"version\":1}",
    "e2", "2026-01-01T00:00:00Z", "2026-01-02T00:00:00Z",
  )
  assert_true(ev2.length() > 20)

  let cv = project_app_connection_views_json(
    "{\"rows\":[{\"connection_id\":\"s:github\",\"space_id\":\"s\",\"provider_id\":\"github\",\"provider_name\":\"GitHub\",\"status\":\"configured\",\"auth_mode\":\"oauth\",\"scopes_json\":[],\"secret_refs_json\":[],\"capabilities_json\":[],\"created_by\":\"u1\",\"created_at\":\"t1\",\"updated_at\":\"t2\",\"last_checked_at\":\"t3\",\"error\":\"e\",\"metadata_json\":{\"k\":\"v\"},\"version\":2},{\"connection_id\":\"s:stripe\",\"space_id\":\"s\",\"provider_id\":\"stripe\",\"provider_name\":\"Stripe\",\"status\":\"configured\",\"auth_mode\":\"oauth\",\"created_by\":\"u1\",\"created_at\":\"t1\",\"updated_at\":\"t2\",\"version\":1}],\"subscriptions\":{\"s:github\":[{\"id\":\"r1\"}]},\"credentialMeta\":{\"s:github\":{\"fields\":[\"token\"],\"updatedAt\":\"t4\",\"version\":5}},\"nativeStripeIds\":[\"s:stripe\"],\"githubLinks\":{\"s:github\":[{\"installationId\":\"1\",\"githubUserId\":2}]},\"channelId\":\"ch1\"}",
  )
  assert_true(cv.length() > 20)
  assert_eq(project_app_connection_views_json("bad"), "[]")
}

///|
test "app_control pass 2 relation, github routes, oauth/connector event routes" {
  let rel = project_app_relation_json(
    "{\"relation_id\":\"r1\",\"connection_id\":\"c1\",\"space_id\":\"s1\",\"channel_id\":\"ch1\",\"source_kind\":\"repository\",\"source_ref\":\"o/r\",\"features_json\":[\"push\"],\"version\":1,\"created_by\":\"u1\"}",
    "t1", "t2",
  )
  assert_true(rel.length() > 20)
  let gh = project_app_github_subscription_routes_json(
    "[{\"relation_id\":\"r1\",\"source_ref\":\"o/r\",\"source_kind\":\"issue\",\"created_at\":\"t1\",\"space_id\":\"s1\",\"channel_id\":\"ch1\",\"connection_id\":\"c1\",\"created_by\":\"u1\",\"features_json\":[\"issues\"]}]",
    "inst1",
  )
  assert_true(gh.length() > 20)
  let oa = project_app_oauth_event_connections_json(
    "[{\"connection_id\":\"c1\",\"space_id\":\"s1\",\"credential_version\":2,\"grant_generation\":\"g1\",\"owned\":true,\"status\":\"configured\"},{\"connection_id\":\"c2\",\"owned\":false,\"status\":\"configured\"},{\"connection_id\":\"c3\",\"space_id\":\"s1\",\"credential_version\":1,\"grant_generation\":null,\"owned\":true,\"status\":\"configured\"}]",
  )
  assert_true(oa.length() > 20)
  let cr = project_app_connector_event_routes_json(
    "[{\"space_id\":\"s1\",\"channel_id\":\"ch1\",\"created_by\":\"u1\",\"space_metadata_json\":{\"lang\":\"en\"},\"features_json\":[\"f1\"]},{\"space_id\":\"s2\",\"channel_id\":\"ch2\",\"created_by\":\"u2\",\"space_metadata_json\":null,\"features_json\":null}]",
  )
  assert_true(cr.length() > 20)
}
