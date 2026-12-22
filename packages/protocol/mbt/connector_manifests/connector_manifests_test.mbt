///|
test "manifests: scopes, features, capabilities, preview resolution, and catalog integrity" {
  assert_eq(@connector_manifests.google_identity_scopes().length(), 2)
  assert_eq(@connector_manifests.sentry_public_integration_scopes().length(), 4)
  assert_eq(
    @connector_manifests.sentry_public_integration_project_write_scopes().length(),
    6,
  )
  assert_eq(
    @connector_manifests.sentry_public_integration_project_admin_scopes().length(),
    7,
  )

  // normalize_sentry_public_integration_scopes_json
  assert_eq(
    @connector_manifests.normalize_sentry_public_integration_scopes_json(
      "{\"v\":\"project:read  org:read event:write event:read\"}",
    ),
    Some("event:read event:write org:read project:read"),
  )
  assert_eq(
    @connector_manifests.normalize_sentry_public_integration_scopes_json(
      "{\"v\":[\"team:read\",\"project:write\",\"project:read\",\"org:read\",\"event:write\",\"event:read\"]}",
    ),
    Some("event:read event:write org:read project:read project:write team:read"),
  )
  assert_eq(
    @connector_manifests.normalize_sentry_public_integration_scopes_json(
      "{\"v\":[\"project:admin\",\"team:read\",\"project:write\",\"project:read\",\"org:read\",\"event:write\",\"event:read\"]}",
    ),
    Some(
      "event:read event:write org:read project:admin project:read project:write team:read",
    ),
  )
  // Equal length mismatch and prefix comparison
  assert_eq(
    @connector_manifests.normalize_sentry_public_integration_scopes_json(
      "{\"v\":[\"event:read\",\"event:write\",\"org:read\",\"project:re\"]}",
    ),
    None,
  )
  assert_eq(
    @connector_manifests.normalize_sentry_public_integration_scopes_json(
      "{\"v\":[\"event:read\",123]}",
    ),
    None,
  )
  assert_eq(
    @connector_manifests.normalize_sentry_public_integration_scopes_json(
      "{\"v\":42}",
    ),
    None,
  )
  assert_eq(
    @connector_manifests.normalize_sentry_public_integration_scopes_json(""),
    None,
  )
  assert_eq(
    @connector_manifests.normalize_sentry_public_integration_scopes_json(
      "not json",
    ),
    None,
  )
  assert_eq(
    @connector_manifests.normalize_sentry_public_integration_scopes_json("{}"),
    None,
  )
  assert_eq(
    @connector_manifests.normalize_sentry_public_integration_scopes_json(
      "{\"v\":{\"\\u0000$xm\":\"u\"}}",
    ),
    None,
  )

  // GitHub repository features, labels, and required capabilities
  let features = @connector_manifests.github_repository_features()
  assert_eq(features.length(), 9)
  assert_eq(
    @connector_manifests.github_default_repository_features().length(),
    2,
  )
  for f in features {
    assert_true(@connector_manifests.github_repository_feature_label(f) is Some(_))
  }
  assert_eq(
    @connector_manifests.github_repository_feature_label("unknown"),
    None,
  )
  assert_eq(
    @connector_manifests.github_required_capabilities(features).length(),
    5,
  )
  assert_eq(@connector_manifests.github_required_capabilities([]).length(), 0)
  assert_eq(
    @connector_manifests.github_required_capabilities(["releases", "status"]).length(),
    0,
  )

  // Catalog manifests
  let events = @connector_manifests.event_connector_manifests()
  let providers = @connector_manifests.app_connector_provider_manifests()
  let space = @connector_manifests.space_connector_manifest()
  assert_eq(events.length(), 42)
  assert_eq(providers.length(), 43)
  assert_eq(providers[0].id, "github")
  assert_eq(space.id, "space")
  assert_true(space.builtIn)

  // Preview resolution
  assert_eq(
    @connector_manifests.resolve_connector_result_preview(
      Some("excerpt"),
      Some("status"),
      Some("write"),
    ),
    "excerpt",
  )
  assert_eq(
    @connector_manifests.resolve_connector_result_preview(
      None,
      Some("status"),
      Some("read"),
    ),
    "status",
  )
  assert_eq(
    @connector_manifests.resolve_connector_result_preview(
      None,
      None,
      Some("write"),
    ),
    "title",
  )
  assert_eq(
    @connector_manifests.resolve_connector_result_preview(
      None,
      None,
      Some("read"),
    ),
    "lines",
  )
  assert_eq(
    @connector_manifests.connector_result_preview_of("github", "merge"),
    "title",
  )
  assert_eq(
    @connector_manifests.connector_result_preview_of("github", "subscribe"),
    "lines",
  )
  assert_eq(
    @connector_manifests.connector_result_preview_of("github", "nonexistent"),
    "lines",
  )
  assert_eq(
    @connector_manifests.connector_result_preview_of("unknown", "any"),
    "lines",
  )
}

///|
test "connector_receipt: ids, retention, body formatting, parsing, and previews" {
  assert_eq(
    @connector_manifests.connector_receipt_message_id("cmd-1", "gmail"),
    "system:cmd-1:gmail",
  )
  let long_id = "x".repeat(220)
  assert_eq(
    @connector_manifests.connector_receipt_message_id(long_id, "x").length(),
    200,
  )

  assert_eq(@connector_manifests.app_result_retention_days("gmail"), Some(29))
  assert_eq(@connector_manifests.app_result_retention_days("gcp"), Some(29))
  assert_eq(@connector_manifests.app_result_retention_days("github"), None)
  assert_true(
    @connector_manifests.app_result_retention_notice("gmail") is Some(_),
  )
  assert_eq(@connector_manifests.app_result_retention_notice("github"), None)

  // connector_receipt_body + parse_connector_receipt across all statuses, CRLF, private, lists, retention notices
  assert_true(@connector_manifests.parse_connector_receipt("nope") is None)
  assert_true(
    @connector_manifests.parse_connector_receipt("App connector command status:")
    is None,
  )
  assert_true(
    @connector_manifests.parse_connector_receipt(
      "App connector command status:\nno dash",
    )
    is None,
  )

  let notice_cur = match
    @connector_manifests.app_result_retention_notice("gmail") {
    Some(n) => n
    None => fail("expected notice")
  }
  let body1 = @connector_manifests.connector_receipt_body([
    "Google Search Console inspect_url: completed; Result: [hidden — private call].",
    "GitHub merge: failed; conflict on main.\nsecond line",
    "GitHub unknown_action: blocked; missing auth",
    "Slack denied; no permission!",
    "Jira queued;pending",
    ": ignored",
    "Unmatched freeform line",
    "Gmail read: completed; ok.\n" + notice_cur,
  ])
  match @connector_manifests.parse_connector_receipt(body1) {
    Some(entries) => {
      assert_eq(entries.length(), 8)
      assert_eq(entries[0].subject, "Inspect URL")
      assert_eq(entries[0].status, Some("completed"))
      assert_eq(entries[0].detail, "")
      assert_true(entries[0].isPrivate)
      assert_eq(entries[1].subject, "Merge pull request")
      assert_eq(entries[1].status, Some("failed"))
      assert_eq(entries[1].detail, "conflict on main.\nsecond line")
      assert_eq(entries[2].subject, "GitHub unknown_action")
      assert_eq(entries[2].status, Some("blocked"))
      assert_eq(entries[3].subject, "Slack")
      assert_eq(entries[3].status, Some("denied"))
      assert_eq(entries[3].detail, "no permission!")
      assert_eq(entries[4].subject, "Jira")
      assert_eq(entries[4].status, Some("queued"))
      assert_eq(entries[4].detail, "pending")
      assert_eq(entries[5].subject, ":")
      assert_eq(entries[5].status, Some("ignored"))
      assert_eq(entries[6].subject, "")
      assert_eq(entries[6].status, None)
      assert_eq(entries[7].subject, "Read message")
      assert_eq(entries[7].detail, "ok")
    }
    None => fail("expected parsed entries")
  }

  // Legacy retention notices & near-misses & CRLF & flush lists
  let legacy_keep = "Under the provider's terms this result is deleted after 29 days, and at once when the connection is disconnected; Pages, memory and other lasting notes may keep only business facts."
  let legacy_nocopy = "Under the provider's terms this result is deleted after 14 days, and at once when the connection is disconnected; do not copy it into Pages, memory or other lasting notes."
  let bad_zero = "Under the provider's terms this result is deleted after 0 days, and at once when the connection is disconnected; do not copy it into Pages, memory or other lasting notes."
  let bad_keep_nl = "Under the provider's terms this result is deleted after 29 days, and at once when the connection is disconnected; Pages, memory and other lasting notes may keep only line1\rline2."
  let bad_cur_non_digit = "The original result is deleted after x days, and at once when the connection is disconnected. Whether records you keep from it comply with the provider's terms is your responsibility."

  match
    @connector_manifests.parse_connector_receipt(
      "App connector command status:\r\n- Gmail read: completed; ok.\r\n  " +
      legacy_keep,
    ) {
    Some(e) => assert_eq(e[0].detail, "ok")
    None => fail("expected Some")
  }
  match
    @connector_manifests.parse_connector_receipt(
      "App connector command status:\n- Gmail read: completed; ok.\n  " +
      legacy_nocopy,
    ) {
    Some(e) => assert_eq(e[0].detail, "ok")
    None => fail("expected Some")
  }
  for bad in [bad_zero, bad_keep_nl, bad_cur_non_digit] {
    match
      @connector_manifests.parse_connector_receipt(
        "App connector command status:\n- Gmail read: completed; ok.\n  " + bad,
      ) {
      Some(e) => assert_true(e[0].detail.length() > 2)
      None => fail("expected Some")
    }
  }

  // Flush list inside statement followed by another statement naming a connector
  let flush_body = "App connector command status:\n- Sentry list_issues: completed; Issues:\n- ITEM-1: first\n- ITEM-2: completed; not a connector\nplain continuation\n- Sentry resolve: failed; 403"
  match @connector_manifests.parse_connector_receipt(flush_body) {
    Some(e) => {
      assert_eq(e.length(), 2)
      assert_eq(e[0].subject, "List issues")
      assert_true(e[0].detail.contains("ITEM-2"))
      assert_eq(e[1].subject, "Resolve issue")
      assert_eq(e[1].status, Some("failed"))
    }
    None => fail("expected Some")
  }

  // Line with newline right after status does not match receipt line
  match
    @connector_manifests.parse_connector_receipt(
      "App connector command status:\n- Foo completed\n  bar",
    ) {
    Some(e) => assert_eq(e[0].status, None)
    None => fail("expected Some")
  }

  // connector_receipt_preview
  assert_eq(@connector_manifests.connector_receipt_preview("Other text"), None)
  assert_eq(
    @connector_manifests.connector_receipt_preview(
      "App connector command status: - Google Search Console inspect_url: completed; Result: [hid...",
    ),
    Some("Inspect URL · Completed"),
  )
  assert_eq(
    @connector_manifests.connector_receipt_preview(
      "App connector command status: • GitHub merge: failed; x.   • GitHub subscribe: blocked; y.",
    ),
    Some("Merge pull request · Failed"),
  )
  assert_eq(
    @connector_manifests.connector_receipt_preview(
      "App connector command status: plain unmatched text   still same",
    ),
    Some("plain unmatched text   still same"),
  )
}

///|
test "connector_receipt: proposedValue, fixes, settingAddress, and connectorFixSettled" {
  assert_eq(@connector_manifests.proposed_value_str("  12345  "), Some("12345"))
  assert_eq(@connector_manifests.proposed_value_str("   "), None)
  assert_eq(@connector_manifests.proposed_value_str("a".repeat(201)), None)
  assert_eq(@connector_manifests.proposed_value_str("bad\nline"), None)
  assert_eq(@connector_manifests.proposed_value_str("bad\u{007f}del"), None)
  assert_eq(
    @connector_manifests.proposed_value_json("{\"v\":\" ok \"}"),
    Some("ok"),
  )
  assert_eq(@connector_manifests.proposed_value_json("{\"v\":123}"), None)

  // connector_receipt_fixes_of_json covering reconnect, credential, plain proposed, generated/managed/unknown rejections, 8-item cap
  let fixes_json =
    #|{"v":{"xmatrixConnectorFixes":[
    #|  {"providerId":"gmail","actionId":"read","executionId":"exec-1","remedy":{"kind":"reconnect"}},
    #|  {"providerId":"appstoreconnect","actionId":"sales","remedy":{"kind":"credential","field":"vendorNumber"},"proposed":"  85012345  "},
    #|  {"providerId":"appstoreconnect","actionId":"sales","remedy":{"kind":"credential","field":"vendorNumber"},"proposed":"bad\nval"},
    #|  {"providerId":"appstoreconnect","actionId":"sales","remedy":{"kind":"credential","field":"vendorNumber"}},
    #|  {"providerId":"appstoreconnect","actionId":"sales","remedy":{"kind":"credential","field":"keyId"},"proposed":"ignored"},
    #|  {"providerId":"appstoreconnect","actionId":"sales","remedy":{"kind":"credential","field":"webhookSecret"}},
    #|  {"providerId":"gmail","actionId":"read","remedy":{"kind":"credential","field":"mailboxes"}},
    #|  {"providerId":"github","actionId":"merge","remedy":{"kind":"credential","field":"token"}},
    #|  {"providerId":"gmail","actionId":"read","remedy":{"kind":"reconnect"}}
    #|]}}
  let parsed_fixes = @connector_manifests.connector_receipt_fixes_of_json(
    fixes_json,
  )
  assert_true(parsed_fixes.contains("\"executionId\":\"exec-1\""))
  assert_true(parsed_fixes.contains("\"proposed\":\"85012345\""))
  assert_true(!parsed_fixes.contains("webhookSecret"))
  assert_true(!parsed_fixes.contains("mailboxes"))
  assert_true(!parsed_fixes.contains("ignored"))

  // Malformed fix inputs
  let bad_fixes =
    #|{"v":{"xmatrixConnectorFixes":[
    #|  "not-an-object",
    #|  {"actionId":"a","remedy":{"kind":"reconnect"}},
    #|  {"providerId":"unknown","actionId":"a","remedy":{"kind":"reconnect"}},
    #|  {"providerId":"gmail","actionId":"bad id!","remedy":{"kind":"reconnect"}},
    #|  {"providerId":"gmail","actionId":"","remedy":{"kind":"reconnect"}},
    #|  {"providerId":"gmail","actionId":"a","remedy":"nope"},
    #|  {"providerId":"gmail","actionId":"a"},
    #|  {"providerId":"gmail","actionId":"a","executionId":123,"remedy":{"kind":"reconnect"}}
    #|]}}
  assert_eq(@connector_manifests.connector_receipt_fixes_of_json(bad_fixes), "[]")
  let bad_fixes2 =
    #|{"v":{"xmatrixConnectorFixes":[
    #|  {"providerId":"gmail","actionId":"a","executionId":"bad id","remedy":{"kind":"reconnect"}},
    #|  {"providerId":"gmail","actionId":"a","remedy":{}},
    #|  {"providerId":"gmail","actionId":"a","remedy":{"kind":"other"}},
    #|  {"providerId":"gmail","actionId":"a","remedy":{"kind":"credential"}},
    #|  {"providerId":"appstoreconnect","actionId":"a","remedy":{"kind":"credential","field":"nonexistent"}},
    #|  {"providerId":"appstoreconnect","actionId":"a","executionId":"ex:1","remedy":{"kind":"credential","field":"keyId"}}
    #|]}}
  assert_true(
    @connector_manifests.connector_receipt_fixes_of_json(bad_fixes2).contains(
      "\"executionId\":\"ex:1\"",
    ),
  )
  assert_eq(@connector_manifests.connector_receipt_fixes_of_json(""), "[]")
  assert_eq(
    @connector_manifests.connector_receipt_fixes_of_json("{\"v\":123}"),
    "[]",
  )
  assert_eq(
    @connector_manifests.connector_receipt_fixes_of_json("{\"v\":{}}"),
    "[]",
  )

  // setting_address & setting_address_fix_json
  assert_eq(
    @connector_manifests.setting_address("gmail", "reconnect", None),
    "connector:gmail/connect",
  )
  assert_eq(
    @connector_manifests.setting_address(
      "appstoreconnect",
      "credential",
      Some("vendorNumber"),
    ),
    "connector:appstoreconnect/vendorNumber",
  )
  assert_eq(
    @connector_manifests.setting_address("gmail", "credential", None),
    "connector:gmail/connect",
  )
  assert_true(
    @connector_manifests.setting_address_fix_json("  connector:gmail/connect  ")
    is Some(_),
  )
  assert_true(
    @connector_manifests.setting_address_fix_json(
      "connector:appstoreconnect/vendorNumber",
    )
    is Some(_),
  )
  for
    bad_addr in [
      "other:gmail/connect", "connector:gmail", "connector:/connect", "connector:BAD/connect",
      "connector:gmail/bad-field!", "connector:gmail/mailboxes",
      "connector:" + "a".repeat(81) + "/connect",
      "connector:gmail/" + "a".repeat(81),
    ] {
    assert_eq(@connector_manifests.setting_address_fix_json(bad_addr), None)
  }

  // connector_fix_settled + ISO date parsing branches (leap years, 6-digit years, offsets, fractional seconds, invalid)
  assert_true(
    !@connector_manifests.connector_fix_settled(
      "reconnect",
      None,
      false,
      "configured",
      Some("2026-12-01T00:00:00Z"),
      false,
      [],
      "2026-11-01T00:00:00Z",
    ),
  )
  assert_true(
    !@connector_manifests.connector_fix_settled(
      "reconnect",
      None,
      true,
      "unconfigured",
      Some("2026-12-01T00:00:00Z"),
      false,
      [],
      "2026-11-01T00:00:00Z",
    ),
  )
  assert_true(
    !@connector_manifests.connector_fix_settled(
      "reconnect",
      None,
      true,
      "configured",
      None,
      false,
      [],
      "2026-11-01T00:00:00Z",
    ),
  )
  assert_true(
    !@connector_manifests.connector_fix_settled(
      "reconnect",
      None,
      true,
      "configured",
      Some(""),
      false,
      [],
      "2026-11-01T00:00:00Z",
    ),
  )
  assert_true(
    !@connector_manifests.connector_fix_settled(
      "reconnect",
      None,
      true,
      "configured",
      Some("2026-11-01T00:00:00Z"),
      false,
      [],
      "2026-12-01T00:00:00Z",
    ),
  )
  assert_true(
    @connector_manifests.connector_fix_settled(
      "reconnect",
      None,
      true,
      "configured",
      Some("2026-12-01T00:00:00.123+02:00"),
      false,
      [],
      "2026-11-01t00:00:00,5-0500",
    ),
  )
  assert_true(
    @connector_manifests.connector_fix_settled(
      "credential",
      Some("apiKey"),
      true,
      "configured",
      Some("2024-02-29 24:00:00z"),
      false,
      [],
      "2024-02-28",
    ),
  )
  assert_true(
    @connector_manifests.connector_fix_settled(
      "credential",
      Some("apiKey"),
      true,
      "configured",
      Some("+002026-04-30T12:34:56.7Z"),
      true,
      ["other", "apiKey"],
      "2026-04",
    ),
  )
  assert_true(
    !@connector_manifests.connector_fix_settled(
      "credential",
      Some("apiKey"),
      true,
      "configured",
      Some("2026-12-01T00:00:00Z"),
      true,
      ["other"],
      "2026-11-01T00:00:00Z",
    ),
  )
  assert_true(
    !@connector_manifests.connector_fix_settled(
      "credential",
      None,
      true,
      "configured",
      Some("2026-12-01T00:00:00Z"),
      true,
      ["other"],
      "2026-11-01T00:00:00Z",
    ),
  )
  // NaN ISO comparison returns true (matching JS `NaN <= x === false`)
  assert_true(
    @connector_manifests.connector_fix_settled(
      "reconnect",
      None,
      true,
      "configured",
      Some("not-a-date"),
      false,
      [],
      "also-bad",
    ),
  )
  // Exercise negative year & JS whitespace trim variants via parse_iso_ms
  assert_true(
    @connector_manifests.connector_fix_settled(
      "reconnect",
      None,
      true,
      "configured",
      Some("\u{00A0}\u{1680}\u{2003}\u{202F}\u{205F}\u{3000}\u{FEFF}2026\u{2028}"),
      false,
      [],
      "-000100-01-01T00:00Z",
    ),
  )
}

///|
test "github_facts: PR message ids, status labels, body formatting, and metadata parsing" {
  assert_eq(
    @connector_manifests.github_pull_request_block_message_id(
      "Org/Repo", 42.0, " chan-1 ",
    ),
    "app:github:pr:org/repo#42:chan-1",
  )
  assert_eq(
    @connector_manifests.github_pull_request_block_message_id(
      "o/" + "r".repeat(200),
      1.5,
      "c".repeat(200),
    ).length(),
    200,
  )

  // All status labels
  assert_eq(
    @connector_manifests.github_pull_request_status_label("open", None, None, 0),
    "已开启",
  )
  assert_eq(
    @connector_manifests.github_pull_request_status_label("open", None, None, 2),
    "已开启 · 2 项待定",
  )
  assert_eq(
    @connector_manifests.github_pull_request_status_label(
      "ci_running",
      None,
      None,
      1,
    ),
    "CI 运行中 · 1 项待定",
  )
  assert_eq(
    @connector_manifests.github_pull_request_status_label(
      "ci_failed",
      None,
      None,
      0,
    ),
    "CI 失败",
  )
  assert_eq(
    @connector_manifests.github_pull_request_status_label(
      "ci_passed",
      Some("approved"),
      None,
      0,
    ),
    "CI 通过 · 已批准",
  )
  assert_eq(
    @connector_manifests.github_pull_request_status_label(
      "ci_passed",
      Some("changes_requested"),
      None,
      0,
    ),
    "CI 通过 · 待修改",
  )
  assert_eq(
    @connector_manifests.github_pull_request_status_label(
      "ci_passed",
      Some("pending_review"),
      None,
      0,
    ),
    "CI 通过 · 待评审",
  )
  assert_eq(
    @connector_manifests.github_pull_request_status_label(
      "ci_passed",
      Some("approved"),
      None,
      3,
    ),
    "CI 通过 · 待修改 (3 项待定)",
  )
  assert_eq(
    @connector_manifests.github_pull_request_status_label(
      "merged",
      None,
      None,
      0,
    ),
    "已合并",
  )
  assert_eq(
    @connector_manifests.github_pull_request_status_label(
      "closed",
      None,
      None,
      0,
    ),
    "已关闭",
  )
  assert_eq(
    @connector_manifests.github_pull_request_status_label(
      "released",
      None,
      Some("beta.1"),
      0,
    ),
    "已发布 beta.1",
  )
  assert_eq(
    @connector_manifests.github_pull_request_status_label(
      "released",
      None,
      Some(""),
      0,
    ),
    "已发布",
  )
  assert_eq(
    @connector_manifests.github_pull_request_status_label(
      "released",
      None,
      None,
      0,
    ),
    "已发布",
  )

  // format_github_pull_request_status_body across running, passed, failed (>10 checks, no-url, empty-url, no checks), pending reviews, settled
  let body_failed = @connector_manifests.format_github_pull_request_status_body({
    repository: "org/repo",
    number: 10.0,
    url: "https://github.com/org/repo/pull/10",
    state: "ci_failed",
    title: Some("  My PR  "),
    reviewState: None,
    latestCi: Some({
      sha: "abcdef1234567",
      state: "failed",
      failed: Some([
        { name: "c1", url: Some("https://ci.example/1") },
        { name: "c2", url: Some("") },
        { name: "c3", url: None },
        { name: "c4", url: None },
        { name: "c5", url: None },
        { name: "c6", url: None },
        { name: "c7", url: None },
        { name: "c8", url: None },
        { name: "c9", url: None },
        { name: "c10", url: None },
        { name: "c11", url: None },
      ]),
      more: 2.0,
    }),
    releaseLabel: None,
    actor: Some("alice"),
    pendingReviews: Some([
      {
        actor: "bob",
        summary: "fix it",
        path: Some("a.ts"),
        line: 12.0,
        url: Some("https://github.com/org/repo/pull/10#r1"),
      },
      {
        actor: "carol",
        summary: "nits",
        path: Some("b.ts"),
        line: 0.0,
        url: Some(""),
      },
      { actor: "dave", summary: "ok", path: Some(""), line: 0.0, url: None },
      { actor: "eve", summary: "hmm", path: None, line: 5.0, url: None },
    ]),
  })
  assert_true(body_failed.contains("[c1](https://ci.example/1), c2, c3"))
  assert_true(!body_failed.contains("c11"))
  assert_true(body_failed.contains("，另有 2 项"))
  assert_true(body_failed.contains("- [待定] bob (a.ts:12): fix it ([查看]"))
  assert_true(body_failed.contains("- [待定] carol (b.ts): nits"))

  let body_running = @connector_manifests.format_github_pull_request_status_body({
    repository: "org/repo",
    number: 11.0,
    url: "https://github.com/org/repo/pull/11",
    state: "ci_running",
    title: Some("   "),
    reviewState: None,
    latestCi: Some({ sha: "1234567", state: "running", failed: None, more: 0.0 }),
    releaseLabel: None,
    actor: None,
    pendingReviews: None,
  })
  assert_true(body_running.contains("CI (1234567): 运行中"))

  let body_passed_merged = @connector_manifests.format_github_pull_request_status_body({
    repository: "org/repo",
    number: 12.0,
    url: "https://github.com/org/repo/pull/12",
    state: "merged",
    title: None,
    reviewState: None,
    latestCi: Some({ sha: "7654321", state: "passed", failed: None, more: 0.0 }),
    releaseLabel: None,
    actor: Some("alice"),
    pendingReviews: Some([
      { actor: "bob", summary: "hidden", path: None, line: 0.0, url: None },
    ]),
  })
  assert_true(body_passed_merged.contains("已合并 (alice)"))
  assert_true(body_passed_merged.contains("CI (7654321): 通过"))
  assert_true(!body_passed_merged.contains("[待定]"))

  let body_closed_empty = @connector_manifests.format_github_pull_request_status_body({
    repository: "org/repo",
    number: 13.0,
    url: "https://github.com/org/repo/pull/13",
    state: "closed",
    title: None,
    reviewState: None,
    latestCi: Some({ sha: "aaaaaaa", state: "failed", failed: None, more: 0.0 }),
    releaseLabel: None,
    actor: Some(""),
    pendingReviews: None,
  })
  assert_true(body_closed_empty.contains("CI (aaaaaaa): 失败"))

  // github_pull_request_fact_of_json: status + all legacy events + invalid inputs
  let pr_status_json =
    #|{"v":{"xmatrixGitHubPullRequest":{
    #|  "repository":"o/r","number":7,"url":"https://github.com/o/r/pull/7","event":"status","state":"ci_passed",
    #|  "title":"T","reviewState":"approved",
    #|  "latestCi":{"sha":"abcdef1","state":"failed","failed":[{"name":"job1","url":"https://ci.test/1"},{"name":"job2","url":"http://bad"},{"name":""},123],"more":2,"startedAt":"2026-12-01T10:00:00Z","settledAt":"2026-12-01T10:05:00Z"},
    #|  "mergeCommitSha":"ABCDEF1234","releaseLabel":"v1","lastAlertedCiSha":"1234567","lastCiState":"passed","actor":"alice",
    #|  "pendingReviews":[
    #|    {"id":"r:1","kind":"changes_requested","actor":"bob","summary":"s","path":"p.ts","line":3,"url":"https://github.com/o/r/pull/7#r1","reviewId":11,"commentId":22,"threadId":"t1","createdAt":"2026-12-01T10:00:00Z"},
    #|    {"id":"r:2","kind":"bad_kind","actor":"bob","summary":"s"},
    #|    {"id":"r:3","kind":"review_comment","actor":"bob","summary":"s","url":"https://evil.test/1"},
    #|    123
    #|  ],
    #|  "resolvedReviewCount":4
    #|}}}
  let parsed_pr = @connector_manifests.github_pull_request_fact_of_json(
    pr_status_json,
  )
  assert_true(parsed_pr is Some(_))

  // Legacy PR events
  let legacy_events : FixedArray[String] = [
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"subscribed\",\"title\":\"Hi\"}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"subscribed\"}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"ci_passed\",\"sha\":\"abc\"}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"ci_failed\",\"failed\":[{\"name\":\"ci\"}],\"more\":3}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"ci_failed\",\"failed\":\"bad\",\"more\":-1}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"merged\",\"title\":\"T\",\"actor\":\"a\"}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"closed\"}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"reviewed\",\"actor\":\"a\",\"verdict\":\"approved\",\"words\":\"lgtm\"}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"reviewed\",\"actor\":\"a\",\"verdict\":\"\"}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"commented\",\"actor\":\"a\",\"words\":\"hi\",\"path\":\"a.ts\",\"commentUrl\":\"https://github.com/o/r/pull/1#c1\"}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"commented\",\"actor\":\"a\",\"commentUrl\":\"https://evil.test\"}}}",
  ]
  for ev in legacy_events {
    assert_true(
      @connector_manifests.github_pull_request_fact_of_json(ev) is Some(_),
    )
  }

  // Invalid PR inputs + ISO edge rejections inside latestCi.startedAt
  let bad_prs : FixedArray[String] = [
    "",
    "{\"v\":1}",
    "{\"v\":{}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":1}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"subscribed\"}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://evil.test/1\",\"event\":\"subscribed\"}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1.5,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"subscribed\"}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\"}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"status\",\"state\":\"bad\"}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"status\"}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"reviewed\",\"actor\":\"\"}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"reviewed\"}}}",
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"unknown\",\"actor\":\"a\"}}}",
  ]
  for bp in bad_prs {
    assert_eq(@connector_manifests.github_pull_request_fact_of_json(bp), None)
  }

  // Exercise bad ISO dates through latestCi.startedAt & cap pendingReviews at 20
  let bad_isos : FixedArray[String] = [
    "20", "-000000-01-01", "2026-00-01", "2026-13-01", "2025-02-29", "2026-04-31",
    "2026-01-01X00:00", "2026-01-01T00", "2026-01-01T00-00", "2026-01-01T00:60",
    "2026-01-01T00:00:60", "2026-01-01T00:00:00.", "2026-01-01T24:01:00Z", "2026-01-01T25:00:00Z",
    "2026-01-01T00:00:00+24:00", "2026-01-01T00:00:00+00:60", "2026-01-01T00:00:00Q",
    "2026-01-01T00:00:00Zextra", "+999999-01-01T00:00:00Z", "2026-ab-01", "2026-01-ab",
    "2026-01-01Tab:00", "2026-01-01T00:ab", "2026-01-01T00:00:ab", "2026-01-01T00:00:00+ab:00",
    "2026-01-01T00:00:00+00:ab", "2026-01-01T00:00:00+00ab",
  ]
  for iso in bad_isos {
    let j = "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"status\",\"state\":\"open\",\"latestCi\":{\"sha\":\"1234567\",\"state\":\"running\",\"startedAt\":\"" +
      iso +
      "\"},\"mergeCommitSha\":\"notsha!\",\"lastAlertedCiSha\":\"short\",\"lastCiState\":\"bad\",\"reviewState\":\"bad\"}}}"
    match @connector_manifests.github_pull_request_fact_of_json(j) {
      Some(s) => assert_true(!s.contains("startedAt"))
      None => fail("expected Some")
    }
  }
  // Bad latestCi shapes + 21 pendingReviews cap
  let pr_bad_ci =
    #|{"v":{"xmatrixGitHubPullRequest":{"repository":"o/r","number":1,"url":"https://github.com/o/r/pull/1","event":"status","state":"open","latestCi":{"sha":"abc","state":"bogus"}}}}
  match @connector_manifests.github_pull_request_fact_of_json(pr_bad_ci) {
    Some(s) => assert_true(!s.contains("latestCi"))
    None => fail("expected Some")
  }
  let pr_cap_buf = StringBuilder()
  pr_cap_buf.write_string(
    "{\"v\":{\"xmatrixGitHubPullRequest\":{\"repository\":\"o/r\",\"number\":1,\"url\":\"https://github.com/o/r/pull/1\",\"event\":\"status\",\"state\":\"open\",\"latestCi\":123,\"pendingReviews\":[",
  )
  for i = 0; i < 22; i = i + 1 {
    if i > 0 {
      pr_cap_buf.write_char(',')
    }
    pr_cap_buf.write_string(
      "{\"id\":\"r:" +
      i.to_string() +
      "\",\"kind\":\"review_comment\",\"actor\":\"a\",\"summary\":\"s\"}",
    )
  }
  pr_cap_buf.write_string("]}}}")
  match
    @connector_manifests.github_pull_request_fact_of_json(pr_cap_buf.to_string()) {
    Some(s) => assert_true(!s.contains("r:20"))
    None => fail("expected Some")
  }
}

///|
test "github_facts: workflow run names, ids, labels, formatting, parsing, and legacy body" {
  assert_eq(@connector_manifests.normalize_github_workflow_run_name("   "), "Workflow run")
  assert_eq(
    @connector_manifests.normalize_github_workflow_run_name(
      "Deploy 0123456789abcdef0123456789abcdef01234567 now",
    ),
    "Deploy 0123456 now",
  )
  assert_eq(
    @connector_manifests.normalize_github_workflow_run_name(
      "Keep 0123456789abcdef0123456789abcdef012345678 and 0123456789ABCDEF0123456789abcdef01234567",
    ),
    "Keep 0123456789abcdef0123456789abcdef012345678 and 0123456789ABCDEF0123456789abcdef01234567",
  )

  assert_eq(
    @connector_manifests.github_commit_run_block_message_id(
      "Org/Repo", "ABCDEF1234567890", " chan-1 ",
    ),
    "app:github:commit:org/repo@abcdef1:chan-1",
  )
  assert_eq(
    @connector_manifests.github_standalone_run_block_message_id(42.0, " c1 "),
    "app:github:run:42:c1",
  )

  // Group state labels
  assert_eq(
    @connector_manifests.github_workflow_run_group_state_label("running"),
    "运行中",
  )
  assert_eq(
    @connector_manifests.github_workflow_run_group_state_label("passed"),
    "已通过",
  )
  assert_eq(
    @connector_manifests.github_workflow_run_group_state_label("failed"),
    "失败",
  )
  assert_eq(
    @connector_manifests.github_workflow_run_group_state_label("cancelled"),
    "已取消",
  )

  // Entry status labels (all statuses + all failure verdicts + handed_off variants)
  assert_eq(
    @connector_manifests.github_workflow_run_entry_status_label(
      "running",
      None,
      0.0,
    ),
    "运行中",
  )
  assert_eq(
    @connector_manifests.github_workflow_run_entry_status_label(
      "passed",
      None,
      0.0,
    ),
    "通过",
  )
  assert_eq(
    @connector_manifests.github_workflow_run_entry_status_label(
      "failed",
      None,
      0.0,
    ),
    "失败",
  )
  assert_eq(
    @connector_manifests.github_workflow_run_entry_status_label(
      "failed",
      Some("failed"),
      0.0,
    ),
    "失败",
  )
  assert_eq(
    @connector_manifests.github_workflow_run_entry_status_label(
      "failed",
      Some("timed_out"),
      0.0,
    ),
    "失败（超时）",
  )
  assert_eq(
    @connector_manifests.github_workflow_run_entry_status_label(
      "failed",
      Some("action_required"),
      0.0,
    ),
    "失败（需要处理）",
  )
  assert_eq(
    @connector_manifests.github_workflow_run_entry_status_label(
      "failed",
      Some("startup_failure"),
      0.0,
    ),
    "启动失败",
  )
  assert_eq(
    @connector_manifests.github_workflow_run_entry_status_label(
      "failed",
      Some("stale"),
      0.0,
    ),
    "失败（已过期）",
  )
  assert_eq(
    @connector_manifests.github_workflow_run_entry_status_label(
      "failed",
      Some("other"),
      0.0,
    ),
    "失败（other）",
  )
  assert_eq(
    @connector_manifests.github_workflow_run_entry_status_label(
      "cancelled",
      None,
      0.0,
    ),
    "已取消",
  )
  assert_eq(
    @connector_manifests.github_workflow_run_entry_status_label(
      "handed_off",
      None,
      99.0,
    ),
    "已取消（由 #99 接替）",
  )
  assert_eq(
    @connector_manifests.github_workflow_run_entry_status_label(
      "handed_off",
      None,
      0.0,
    ),
    "已取消（已接替）",
  )

  // format_github_workflow_run_fact_json: all variants + empty/multi/standalone/invalid
  let fmt_cases : FixedArray[String] = [
    "{\"v\":{\"kind\":\"group\",\"repository\":\"o/r\",\"commitSha\":\"abcdef123\",\"state\":\"running\",\"runs\":[]}}",
    "{\"v\":{\"kind\":\"group\",\"repository\":\"o/r\",\"commitSha\":\"abcdef123\",\"state\":\"passed\",\"runs\":[{\"name\":\"CI\",\"number\":5,\"url\":\"https://github.com/o/r/actions/runs/5\",\"status\":\"passed\"}]}}",
    "{\"v\":{\"kind\":\"group\",\"repository\":\"o/r\",\"state\":\"cancelled\",\"runs\":[]}}",
    "{\"v\":{\"kind\":\"group\",\"repository\":\"o/r\",\"state\":\"running\",\"runs\":[{\"name\":\"CI\",\"url\":\"https://github.com/o/r/actions/runs/5\",\"status\":\"running\"}]}}",
    "{\"v\":{\"kind\":\"group\",\"repository\":\"o/r\",\"state\":\"failed\",\"runs\":[{\"name\":\"CI\",\"number\":1,\"url\":\"https://github.com/o/r/actions/runs/1\",\"status\":\"handed_off\",\"replacedByRunId\":2},{\"name\":\"CI\",\"number\":2,\"url\":\"https://github.com/o/r/actions/runs/2\",\"status\":\"failed\",\"verdict\":\"timed_out\"}]}}",
    "{\"v\":{\"kind\":\"completed\",\"repository\":\"o/r\",\"run\":{\"name\":\"CI\",\"number\":3,\"url\":\"https://github.com/o/r/actions/runs/3\"},\"verdict\":\"passed\"}}",
    "{\"v\":{\"kind\":\"handed_off\",\"repository\":\"o/r\",\"run\":{\"name\":\"CI\",\"url\":\"https://github.com/o/r/actions/runs/3\"},\"replacedBy\":{\"name\":\"CI\",\"number\":4,\"url\":\"https://github.com/o/r/actions/runs/4\"}}}",
    "{\"v\":{\"kind\":\"replaced_and_completed\",\"repository\":\"o/r\",\"run\":{\"name\":\"CI\",\"number\":3,\"url\":\"https://github.com/o/r/actions/runs/3\"},\"replacedBy\":{\"name\":\"CI\",\"number\":4,\"url\":\"https://github.com/o/r/actions/runs/4\"},\"verdict\":\"failed\"}}",
  ]
  for fc in fmt_cases {
    assert_true(
      @connector_manifests.format_github_workflow_run_fact_json(fc) is Some(_),
    )
  }
  let bad_fmts : FixedArray[String] = [
    "",
    "{\"v\":1}",
    "{\"v\":{}}",
    "{\"v\":{\"kind\":\"group\"}}",
    "{\"v\":{\"kind\":\"group\",\"repository\":\"o/r\"}}",
    "{\"v\":{\"kind\":\"completed\",\"repository\":\"o/r\"}}",
    "{\"v\":{\"kind\":\"completed\",\"repository\":\"o/r\",\"run\":1}}",
    "{\"v\":{\"kind\":\"completed\",\"repository\":\"o/r\",\"run\":{\"name\":\"x\"}}}",
    "{\"v\":{\"kind\":\"completed\",\"repository\":\"o/r\",\"run\":{\"name\":\"x\",\"url\":\"u\"}}}",
    "{\"v\":{\"kind\":\"handed_off\",\"repository\":\"o/r\",\"run\":{\"name\":\"x\",\"url\":\"u\"}}}",
    "{\"v\":{\"kind\":\"handed_off\",\"repository\":\"o/r\",\"run\":{\"name\":\"x\",\"url\":\"u\"},\"replacedBy\":1}}",
    "{\"v\":{\"kind\":\"handed_off\",\"repository\":\"o/r\",\"run\":{\"name\":\"x\",\"url\":\"u\"},\"replacedBy\":{}}}",
    "{\"v\":{\"kind\":\"replaced_and_completed\",\"repository\":\"o/r\",\"run\":{\"name\":\"x\",\"url\":\"u\"},\"replacedBy\":{\"name\":\"y\",\"url\":\"u\"}}}",
    "{\"v\":{\"kind\":\"unknown\",\"repository\":\"o/r\",\"run\":{\"name\":\"x\",\"url\":\"u\"}}}",
  ]
  for bf in bad_fmts {
    assert_eq(
      @connector_manifests.format_github_workflow_run_fact_json(bf),
      None,
    )
  }

  // github_workflow_run_fact_of_json: group + completed + handed_off + replaced_and_completed + bad inputs
  let wf_valid_cases : FixedArray[String] = [
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":{\"kind\":\"group\",\"repository\":\"o/r\",\"commitSha\":\"ABCDEF1234\",\"state\":\"passed\",\"lastAlertedFailureKey\":\"1:1\",\"runs\":[{\"runId\":1,\"attempt\":2,\"name\":\"CI\",\"number\":3,\"url\":\"https://github.com/o/r/actions/runs/1\",\"status\":\"passed\",\"verdict\":\"passed\",\"replacedByRunId\":2,\"startedAt\":\"2026-12-01T00:00:00Z\"},{\"runId\":0,\"name\":\"bad\",\"url\":\"https://github.com/o/r/actions/runs/0\",\"status\":\"passed\"},{\"runId\":2,\"name\":\"bad\",\"url\":\"https://github.com/o/r/actions/runs/2\",\"status\":\"bad\"},123]}}}",
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":{\"kind\":\"completed\",\"repository\":\"o/r\",\"run\":{\"name\":\"CI\",\"number\":1,\"url\":\"https://github.com/o/r/actions/runs/1\"},\"verdict\":\"passed\"}}}",
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":{\"kind\":\"handed_off\",\"repository\":\"o/r\",\"run\":{\"name\":\"CI\",\"url\":\"https://github.com/o/r/actions/runs/1\"},\"replacedBy\":{\"name\":\"CI\",\"number\":2,\"url\":\"https://github.com/o/r/actions/runs/2\"}}}}",
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":{\"kind\":\"replaced_and_completed\",\"repository\":\"o/r\",\"run\":{\"name\":\"CI\",\"number\":1,\"url\":\"https://github.com/o/r/actions/runs/1\"},\"replacedBy\":{\"name\":\"CI\",\"number\":2,\"url\":\"https://github.com/o/r/actions/runs/2\"},\"verdict\":\"failed\"}}}",
  ]
  for wv in wf_valid_cases {
    assert_true(
      @connector_manifests.github_workflow_run_fact_of_json(wv) is Some(_),
    )
  }
  let wf_bad_cases : FixedArray[String] = [
    "",
    "{\"v\":1}",
    "{\"v\":{}}",
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":1}}",
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":{\"repository\":\"\"}}}",
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":{\"repository\":\"o/r\"}}}",
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":{\"kind\":\"group\",\"repository\":\"o/r\",\"state\":\"bad\",\"runs\":[]}}}",
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":{\"kind\":\"group\",\"repository\":\"o/r\",\"state\":\"running\",\"runs\":[]}}}",
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":{\"kind\":\"completed\",\"repository\":\"o/r\",\"run\":1}}}",
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":{\"kind\":\"completed\",\"repository\":\"o/r\",\"run\":{\"name\":\"CI\",\"number\":0,\"url\":\"https://github.com/o/r/actions/runs/1\"},\"verdict\":\"passed\"}}}",
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":{\"kind\":\"completed\",\"repository\":\"o/r\",\"run\":{\"name\":\"CI\",\"url\":\"https://evil.test/1\"},\"verdict\":\"passed\"}}}",
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":{\"kind\":\"completed\",\"repository\":\"o/r\",\"run\":{\"name\":\"CI\",\"url\":\"https://github.com/o/r/actions/runs/1\"}}}}",
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":{\"kind\":\"handed_off\",\"repository\":\"o/r\",\"run\":{\"name\":\"CI\",\"url\":\"https://github.com/o/r/actions/runs/1\"}}}}",
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":{\"kind\":\"handed_off\",\"repository\":\"o/r\",\"run\":{\"name\":\"CI\",\"url\":\"https://github.com/o/r/actions/runs/1\"},\"replacedBy\":1}}}",
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":{\"kind\":\"replaced_and_completed\",\"repository\":\"o/r\",\"run\":{\"name\":\"CI\",\"url\":\"https://github.com/o/r/actions/runs/1\"},\"replacedBy\":{\"name\":\"CI\",\"url\":\"https://github.com/o/r/actions/runs/2\"}}}}",
    "{\"v\":{\"xmatrixGitHubWorkflowRun\":{\"kind\":\"other\",\"repository\":\"o/r\",\"run\":{\"name\":\"CI\",\"url\":\"https://github.com/o/r/actions/runs/1\"},\"replacedBy\":{\"name\":\"CI\",\"url\":\"https://github.com/o/r/actions/runs/2\"}}}}",
  ]
  for wb in wf_bad_cases {
    assert_eq(@connector_manifests.github_workflow_run_fact_of_json(wb), None)
  }

  // parse_legacy_github_workflow_run_body_json
  assert_true(
    @connector_manifests.parse_legacy_github_workflow_run_body_json(
      "Workflow run [CI #12](https://github.com/o/r/actions/runs/12) in o/r passed.",
    )
    is Some(_),
  )
  assert_true(
    @connector_manifests.parse_legacy_github_workflow_run_body_json(
      "Workflow run [CI #0](https://github.com/o/r/actions/runs/12) in o/r timed-out.",
    )
    is Some(_),
  )
  assert_true(
    @connector_manifests.parse_legacy_github_workflow_run_body_json(
      "Workflow run [CI #99999999999999999](https://github.com/o/r/actions/runs/12) in o/r passed.",
    )
    is Some(_),
  )
  assert_true(
    @connector_manifests.parse_legacy_github_workflow_run_body_json(
      "Workflow run [CI #1](https://github.com/o/r/actions/runs/1) in o/r was cancelled; [CI #2](https://github.com/o/r/actions/runs/2) took its place, and this conversation follows it now.",
    )
    is Some(_),
  )
  assert_true(
    @connector_manifests.parse_legacy_github_workflow_run_body_json(
      "Workflow run [CI](https://github.com/o/r/actions/runs/1) in o/r was cancelled; [CI #2](https://github.com/o/r/actions/runs/2) took its place and failed.",
    )
    is Some(_),
  )
  // Retry later ](https://github.com/ when first one is inside title
  assert_true(
    @connector_manifests.parse_legacy_github_workflow_run_body_json(
      "Workflow run [Fix ](https://github.com/x) #9](https://github.com/o/r/actions/runs/9) in o/r passed.",
    )
    is Some(_),
  )
  for
    bad_leg in [
      "Not a workflow run.",
      "Workflow run [CI](https://github.com/o/r/actions/runs/1) in o/r passed",
      "Workflow run bad in o/r passed.",
      "Workflow run [CI\n2](https://github.com/o/r/actions/runs/1) in o/r passed.",
      "Workflow run [CI](https://github.com/) in o/r passed.",
      "Workflow run [CI](https://github.com/o/r/actions/runs/1) in o/r bad verdict!.",
      "Workflow run [CI](https://github.com/o/r/actions/runs/1) in o/r was cancelled; [CI](https://github.com/o/r/actions/runs/2) took its place.",
      "Workflow run [CI](https://github.com/o/r/actions/runs/1) in o/r was cancelled; [CI](https://github.com/o/r/actions/runs/2) took its place and bad!.",
      "Workflow run [CI](https://github.com/o/r/actions/runs/1) in o/r was cancelled; nope.",
    ] {
    assert_eq(
      @connector_manifests.parse_legacy_github_workflow_run_body_json(bad_leg),
      None,
    )
  }
}
