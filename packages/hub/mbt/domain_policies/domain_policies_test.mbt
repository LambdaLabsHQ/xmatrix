///|
fn repeat_s(unit : String, count : Int) -> String {
  let buf = StringBuilder()
  for i = 0; i < count; i = i + 1 {
    buf.write_string(unit)
  }
  buf.to_string()
}

///|
test "attachment_refs: detection, fences, inline code, reconcile, canonicalize, remap" {
  // Fast path: no attachment refs
  assert_eq(@domain_policies.has_new_unresolved_attachment_ref("hello", "world"), false)
  assert_eq(@domain_policies.has_new_unresolved_attachment_ref("![a](attachment:1)", "![a](attachment:1)"), false)
  assert_eq(@domain_policies.has_new_unresolved_attachment_ref("", "![a](attachment:uuid-1)"), true)
  assert_eq(@domain_policies.has_new_unresolved_attachment_ref("![a](attachment:uuid-1)", "![a](attachment:uuid-1)"), false)

  // Fenced code blocks (``` and ~~~) and inline code spans (single and double backticks, unclosed ticks)
  let fenced = "```md\n![a](attachment:uuid-in-fence)\n```\n~~~\n![b](attachment:uuid-tilde)\n~~~\n`![c](attachment:uuid-inline)` ``![d](attachment:uuid-double)`` `unclosed ![e](attachment:uuid-unclosed)"
  assert_eq(@domain_policies.has_new_unresolved_attachment_ref("", fenced), true)
  let only_code = "   ```js\n![a](attachment:u1)\n   ```\n~~~txt\n![b](attachment:u2)\n~~~\n`![c](attachment:u3)` `` `![d](attachment:u4)` ``\n"
  assert_eq(@domain_policies.has_new_unresolved_attachment_ref("", only_code), false)
  // Backtick line with inline backtick is NOT a fence open
  let inline_triple = "```inline``` ![x](attachment:u5)"
  assert_eq(@domain_policies.has_new_unresolved_attachment_ref("", inline_triple), true)
  // Escaped chars in alt text and invalid trailing backslash
  assert_eq(@domain_policies.has_new_unresolved_attachment_ref("", "![a\\]b](attachment:u6)"), true)
  assert_eq(@domain_policies.has_new_unresolved_attachment_ref("", "![broken\\"), false)
  assert_eq(@domain_policies.has_new_unresolved_attachment_ref("", "![a](attachment:0bad)"), true)

  // Reconcile: fast paths, alt match, repeat ref binding, fallback positional match, unchanged base
  assert_eq(@domain_policies.reconcile_unresolved_attachment_refs("", "plain", "![a](attachment:1)"), "plain")
  assert_eq(@domain_policies.reconcile_unresolved_attachment_refs("![a](attachment:1)", "![a](attachment:u1)", "![a](attachment:1)"), "![a](attachment:u1)")
  assert_eq(
    @domain_policies.reconcile_unresolved_attachment_refs(
      "![old](attachment:1) ![kept](attachment:u0)",
      "![old](attachment:1) ![kept](attachment:u0) ![pic](attachment:u1) ![pic](attachment:u1) ![renamed](attachment:u2)",
      "![old](attachment:1) ![pic](attachment:2) ![other](attachment:3)",
    ),
    "![old](attachment:1) ![kept](attachment:u0) ![pic](attachment:2) ![pic](attachment:2) ![renamed](attachment:3)",
  )
  // Unmatched count skips fallback
  assert_eq(
    @domain_policies.reconcile_unresolved_attachment_refs(
      "",
      "![x](attachment:u1) ![y](attachment:u2)",
      "![z](attachment:1)",
    ),
    "![x](attachment:u1) ![y](attachment:u2)",
  )
  // No local unresolved
  assert_eq(
    @domain_policies.reconcile_unresolved_attachment_refs("", "![a](attachment:1)", "![a](attachment:2)"),
    "![a](attachment:1)",
  )

  // Canonicalize by list
  assert_eq(@domain_policies.canonicalize_attachment_refs_by_list("plain", ["a"]), "plain")
  assert_eq(@domain_policies.canonicalize_attachment_refs_by_list("![a](attachment:u1)", []), "![a](attachment:u1)")
  assert_eq(@domain_policies.canonicalize_attachment_refs_by_list("![a](attachment:1)", ["1", ""]), "![a](attachment:1)")
  assert_eq(
    @domain_policies.canonicalize_attachment_refs_by_list(
      "![a](attachment:u1) ![b](attachment:2) ![c](attachment:u2) ![d](attachment:missing)",
      ["u1", "u1", "u2"],
    ),
    "![a](attachment:1) ![b](attachment:2) ![c](attachment:3) ![d](attachment:missing)",
  )

  // Remap slots
  assert_eq(@domain_policies.remap_attachment_slot_refs("plain", [1], [2], 0, 5), "plain")
  assert_eq(@domain_policies.remap_attachment_slot_refs("![a](attachment:1)", [], [], 0, 18), "![a](attachment:1)")
  let body_remap = "prefix ![a](attachment:1) ![b](attachment:2) ![c](attachment:u1) ![d](attachment:3) suffix"
  let remapped = @domain_policies.remap_attachment_slot_refs(body_remap, [1, 2, 3], [1, 5, 6], 7, body_remap.length() - 7)
  assert_eq(remapped, "![a](attachment:1) ![b](attachment:5) ![c](attachment:u1) ![d](attachment:6)")
}

///|
test "x_article: full markdown compilation, unicode offsets, media, latex, errors" {
  // Title validation
  assert_eq(@domain_policies.compile_x_article_markdown({
    title: "   ",
    markdown: "hi",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: [], imageMediaIds: [], mediaItems: [],
    hasDeclaredImageKeys: false, declaredImageKeys: [], declaredMediaKeys: [],
  }).error, Some("article title must be 1 to 200 characters"))

  assert_eq(@domain_policies.compile_x_article_markdown({
    title: repeat_s("a", 201),
    markdown: "hi",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: [], imageMediaIds: [], mediaItems: [],
    hasDeclaredImageKeys: false, declaredImageKeys: [], declaredMediaKeys: [],
  }).error, Some("article title must be 1 to 200 characters"))

  // Full feature doc including CRLF, CR, escapes, inline code, bold (__ and **), italic, strike, links, emoji, control chars, tables, fences, dividers, quotes, lists, latex single & multi, media, post, cover
  let md = "# H1\r\n\r\n🚀 **Bold *nested*** __also__ ~~del~~ `code` \\*esc\\* [link](https://x.com) [bad](ftp://no)\r\nline2\r\n\r\n### H3\r\n- ul\r\n1. ol\r\n> q1\r\n> q2\r\n> \r\n\r\n---\r\n***\r\n___\r\n\r\n```ts\nconst s = \"a\\b\\t\\n\\r\\f\\u{0007}\";\n```\n\n| A | B |\n| :--- | ---: |\n| 1 | 2 |\n\n$$E = mc^2$$\n\n$$\na + b\n$$\n\n![cap](image:img1)\n![v](video:vid1)\n![g](gif:gif1)\n![m](media:vid1)\n![p](post:12345)\n"
  let res = @domain_policies.compile_x_article_markdown({
    title: "My Title",
    markdown: md,
    hasCover: true,
    coverMediaId: "999",
    coverMediaCategory: "tweet_image",
    imageMediaKeys: ["img1"],
    imageMediaIds: ["101"],
    mediaItems: [
      { key: "vid1", mediaId: "202", mediaCategory: "tweet_video" },
      { key: "gif1", mediaId: "303", mediaCategory: "tweet_gif" },
    ],
    hasDeclaredImageKeys: false,
    declaredImageKeys: [],
    declaredMediaKeys: [],
  })
  assert_eq(res.error, None)
  assert_eq(res.payloadJson is Some(_), true)
  assert_eq(res.referencedMediaKeys.length(), 3)

  // Validation mode (placeholder ids) + declaredImageKeys + declaredMediaKeys + media -> image upgrade
  let res2 = @domain_policies.compile_x_article_markdown({
    title: "Val",
    markdown: "![](media:k1)\n![c](image:k1)\n![](media:k2)",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: [], imageMediaIds: [], mediaItems: [],
    hasDeclaredImageKeys: true,
    declaredImageKeys: ["k1"],
    declaredMediaKeys: ["k2"],
  })
  assert_eq(res2.error, None)

  // Error branches
  assert_eq(@domain_policies.compile_x_article_markdown({
    title: "T", markdown: "   \n  ",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: [], imageMediaIds: [], mediaItems: [],
    hasDeclaredImageKeys: false, declaredImageKeys: [], declaredMediaKeys: [],
  }).error, Some("article markdown must contain at least one content block"))

  assert_eq(@domain_policies.compile_x_article_markdown({
    title: "T", markdown: "```js\nunclosed",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: [], imageMediaIds: [], mediaItems: [],
    hasDeclaredImageKeys: false, declaredImageKeys: [], declaredMediaKeys: [],
  }).error, Some("unclosed fenced code block in article markdown"))

  assert_eq(@domain_policies.compile_x_article_markdown({
    title: "T", markdown: "```\n" + repeat_s("x", 10005) + "\n```",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: [], imageMediaIds: [], mediaItems: [],
    hasDeclaredImageKeys: false, declaredImageKeys: [], declaredMediaKeys: [],
  }).error, Some("code blocks and tables exceed X Articles' 10,000-character markdown entity limit"))

  assert_eq(@domain_policies.compile_x_article_markdown({
    title: "T", markdown: "$$\nunclosed",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: [], imageMediaIds: [], mediaItems: [],
    hasDeclaredImageKeys: false, declaredImageKeys: [], declaredMediaKeys: [],
  }).error, Some("unclosed LaTeX block in article markdown"))

  assert_eq(@domain_policies.compile_x_article_markdown({
    title: "T", markdown: "$$\n   \n$$",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: [], imageMediaIds: [], mediaItems: [],
    hasDeclaredImageKeys: false, declaredImageKeys: [], declaredMediaKeys: [],
  }).error, Some("LaTeX block in article markdown must be nonempty"))

  assert_eq(@domain_policies.compile_x_article_markdown({
    title: "T", markdown: "| A | B |\n| --- | --- |\n| " + repeat_s("z", 10005) + " | 1 |",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: [], imageMediaIds: [], mediaItems: [],
    hasDeclaredImageKeys: false, declaredImageKeys: [], declaredMediaKeys: [],
  }).error, Some("code blocks and tables exceed X Articles' 10,000-character markdown entity limit"))

  assert_eq(@domain_policies.compile_x_article_markdown({
    title: "T", markdown: "![x](image:miss)",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: [], imageMediaIds: [], mediaItems: [],
    hasDeclaredImageKeys: true, declaredImageKeys: [], declaredMediaKeys: [],
  }).error, Some("article references undeclared image:miss; declare it in images or media"))

  assert_eq(@domain_policies.compile_x_article_markdown({
    title: "T", markdown: "![x](video:miss)",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: [], imageMediaIds: [], mediaItems: [],
    hasDeclaredImageKeys: true, declaredImageKeys: [], declaredMediaKeys: [],
  }).error, Some("article references undeclared video:miss; declare it in media"))

  assert_eq(@domain_policies.compile_x_article_markdown({
    title: "T", markdown: "![x](gif:img1)",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: [], imageMediaIds: [], mediaItems: [],
    hasDeclaredImageKeys: true, declaredImageKeys: ["img1"], declaredMediaKeys: [],
  }).error, Some("article references gif:img1, but \"img1\" is declared in images; declare GIFs and videos in media"))

  assert_eq(@domain_policies.compile_x_article_markdown({
    title: "T", markdown: "![x](image:m1)\n![y](video:m1)",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: [], imageMediaIds: [], mediaItems: [],
    hasDeclaredImageKeys: true, declaredImageKeys: [], declaredMediaKeys: ["m1"],
  }).error, Some("article references \"m1\" as both image: and video:"))

  assert_eq(@domain_policies.compile_x_article_markdown({
    title: "T", markdown: "![x](video:m1)",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: [], imageMediaIds: [],
    mediaItems: [{ key: "m1", mediaId: "1", mediaCategory: "tweet_image" }],
    hasDeclaredImageKeys: true, declaredImageKeys: [], declaredMediaKeys: ["m1"],
  }).error, Some("article references video:m1, but \"m1\" has category tweet_image (expected tweet_video)"))

  assert_eq(@domain_policies.compile_x_article_markdown({
    title: "T", markdown: "![x](https://evil.example/a.png)",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: [], imageMediaIds: [], mediaItems: [],
    hasDeclaredImageKeys: false, declaredImageKeys: [], declaredMediaKeys: [],
  }).error, Some("article media must reference declared Channel attachments or receipts as ![caption](image|gif|video|media:<key>), not external URLs"))
}

///|
test "postgres_observability: query, session, readiness, launch stage, sampling" {
  let ev : FixedArray[String] = ["QUERY_READ_TIMEOUT", "DATABASE_CIRCUIT_OPEN", "DATABASE_ERROR"]
  assert_eq(@domain_policies.postgres_sample_rate(None, 10), 10)
  assert_eq(@domain_policies.postgres_sample_rate(Some("25"), 10), 25)
  assert_eq(@domain_policies.postgres_sample_rate(Some("0"), 10), 10)
  assert_eq(@domain_policies.postgres_sample_rate(Some("99999"), 10), 10)
  assert_eq(@domain_policies.postgres_sample_rate(Some("abc"), 10), 10)

  // Dropped sampled point
  let dropped = @domain_policies.build_postgres_query_point({
    operation: "postgres.readiness", queryName: "postgres_health_v1",
    shardId: Some("shard-0"), outcome: "ok", errorCode: None,
    durationMs: 10.0, rowCount: 1.0, resultBytes: 100.0, slow: false,
    version: "v1", sampleRateRaw: Some("10"), sampled: false,
    hasConnectivity: false, connState: "", connFailureCode: None,
    connFailureOperation: "", connFailureQuery: "", connRetryAfterMs: 0.0,
    connFailureAgeMs: 0.0, connFailureCount: 0.0, evidenceCodes: ev,
  })
  assert_eq(dropped is None, true)

  // Kept sampled point + connectivity breaker + all stage families
  let ops : Array[(String, String, String, String)] = [
    ("postgres.readiness", "postgres_health_v1", "postgres.readiness", "postgres_health_v1"),
    ("channel-catalog.page", "channel_catalog_page_v1", "postgres.catalog", "catalog.sql"),
    ("channel-catalog.attention", "database_phase_begin_v1", "postgres.catalog", "phase.begin"),
    ("channel-catalog.resolve", "channel_catalog_resolve_v1", "postgres.resolve", "resolve.sql"),
    ("message.history", "message_history_v1", "postgres.history", "history.sql"),
    ("channel.direct-find", "channel_direct_find_v1", "postgres.direct", "direct.sql"),
    ("message.append", "message_append_v1", "postgres.message", "message.sql"),
    ("agent-profile.launch.find", "any_q", "postgres.launch", "launch_resolve"),
    ("runtime.summon", "runtime_summon_v2_profiles_exact_v1", "postgres.launch", "launch_resolve"),
    ("runtime.summon", "runtime_summon_other", "postgres.launch", "launch_prepare"),
    ("launch.directory-publish", "any_q", "postgres.launch", "directory_publish"),
    ("launch.other", "agent_launch_v1", "postgres.launch", "launch.sql"),
    ("machine-control.issue", "database_phase_commit_v1", "postgres.machine", "phase.commit"),
    ("machine-control.issue", "mc_q", "postgres.machine", "command_issue"),
    ("machine-control.claim", "mc_q", "postgres.machine", "daemon_claim"),
    ("runtime.machine-lifecycle.machine_spawn_result", "ml_q", "postgres.machine-lifecycle", "daemon_spawn"),
    ("runtime.machine-lifecycle.other", "machine_lifecycle_v1", "postgres.machine-lifecycle", "machine_lifecycle.sql"),
    ("runtime.instance_connect.x", "ric_q", "postgres.instance-connect", "instance_connect"),
    ("runtime.instance_connect_only", "runtime_instance_connect_v1", "postgres.instance-connect", "instance_connect"),
    ("runtime.other", "runtime_x_v1", "postgres.runtime", "runtime.sql"),
    ("machine.list", "machine_list_v1", "postgres.machine", "machine.sql"),
    ("billing.charge", "database_phase_pool_checkout_v1", "postgres.billing", "phase.pool_checkout"),
    ("billing.charge", "database_phase_configure_v1", "postgres.billing", "phase.configure"),
    ("billing.charge", "database_phase_rollback_v1", "postgres.billing", "phase.rollback"),
    ("billing.charge", "other_q", "postgres.billing", "sql"),
    ("secret-op", "SELECT 1", "other", "other"),
  ]
  for i = 0; i < ops.length(); i = i + 1 {
    let (op, q, exp_op, exp_st) = ops[i]
    let pt = @domain_policies.build_postgres_query_point({
      operation: op, queryName: q, shardId: Some("shard-0"),
      outcome: "ok", errorCode: None, durationMs: 5.0, rowCount: 1.0,
      resultBytes: 10.0, slow: false, version: "", sampleRateRaw: Some("1"),
      sampled: true, hasConnectivity: false, connState: "", connFailureCode: None,
      connFailureOperation: "", connFailureQuery: "", connRetryAfterMs: 0.0,
      connFailureAgeMs: 0.0, connFailureCount: 0.0, evidenceCodes: ev,
    })
    assert_eq(pt is Some(_), true)
    let p = pt.unwrap()
    assert_eq(p.blobs[1], exp_op)
    assert_eq(p.blobs[2], exp_st)
  }

  // Connectivity + hostile error + SQLSTATE + sampled=true
  let p_conn = @domain_policies.build_postgres_query_point({
    operation: "app.sentry.claim", queryName: "database_phase_pool_checkout_v1",
    shardId: Some("bad@shard"), outcome: "unexpected", errorCode: Some("57014"),
    durationMs: -1.0, rowCount: -5.0, resultBytes: 0.0 / 0.0, slow: true,
    version: "ver-1", sampleRateRaw: Some("5"), sampled: true,
    hasConnectivity: true, connState: "half_open", connFailureCode: Some("query_read_timeout"),
    connFailureOperation: "app.cleanup", connFailureQuery: "database_phase_begin_v1",
    connRetryAfterMs: 1000.0, connFailureAgeMs: 5000.0, connFailureCount: 3.0,
    evidenceCodes: ev,
  }).unwrap()
  assert_eq(p_conn.blobs[3], "other")
  assert_eq(p_conn.blobs[4], "error")
  assert_eq(p_conn.blobs[5], "57014")
  assert_eq(p_conn.blobs[11], "half_open")
  assert_eq(p_conn.blobs[12], "QUERY_READ_TIMEOUT")

  let p_conn_bad = @domain_policies.build_postgres_query_point({
    operation: "app.x", queryName: "q", shardId: None, outcome: "ok",
    errorCode: Some("   "), durationMs: 1.0, rowCount: 0.0, resultBytes: 0.0,
    slow: false, version: "v", sampleRateRaw: Some("5"), sampled: true,
    hasConnectivity: true, connState: "bad", connFailureCode: Some("secret=1"),
    connFailureOperation: "BAD", connFailureQuery: "BAD",
    connRetryAfterMs: -1.0, connFailureAgeMs: 0.0 / 0.0, connFailureCount: -1.0,
    evidenceCodes: ev,
  }).unwrap()
  assert_eq(p_conn_bad.blobs[9], "sampled")
  assert_eq(p_conn_bad.blobs[11], "other")
  assert_eq(p_conn_bad.blobs[12], "DATABASE_ERROR")

  // Session point: nested, slow, rollback, error, dropped
  let segs : FixedArray[Double] = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 10.0, 11.0, 12.0]
  let sess_nested = @domain_policies.build_postgres_session_point({
    operation: "message.append", shardId: Some("shard-1"), outcome: "rollback",
    errorCode: None, wallMs: 50.0, rows: 2.0, nestedIn: Some("channel.edit"),
    version: "v1", sampleRateRaw: Some("10"), sampled: false, segments: segs, evidenceCodes: ev,
  }).unwrap()
  assert_eq(sess_nested.blobs[9], "nested")
  assert_eq(sess_nested.blobs[11], "channel.edit")
  assert_eq(sess_nested.doubles.length(), 16)

  let sess_drop = @domain_policies.build_postgres_session_point({
    operation: "message.append", shardId: None, outcome: "ok",
    errorCode: None, wallMs: 50.0, rows: 0.0, nestedIn: None,
    version: "v1", sampleRateRaw: Some("10"), sampled: false, segments: segs, evidenceCodes: ev,
  })
  assert_eq(sess_drop is None, true)

  let sess_err = @domain_policies.build_postgres_session_point({
    operation: "message.append", shardId: None, outcome: "bad",
    errorCode: Some("database_circuit_open"), wallMs: 600.0, rows: 0.0, nestedIn: Some(""),
    version: "v1", sampleRateRaw: Some("10"), sampled: false, segments: segs, evidenceCodes: ev,
  }).unwrap()
  assert_eq(sess_err.blobs[4], "error")
  assert_eq(sess_err.blobs[5], "DATABASE_CIRCUIT_OPEN")
  assert_eq(sess_err.doubles[2], 1.0)

  // Readiness & agent launch stage
  let rd = @domain_policies.build_postgres_readiness_point("shard-0", "ok", 12.0, None, "v1", ev)
  assert_eq(rd.blobs[0], "readiness")
  let rd_bad = @domain_policies.build_postgres_readiness_point("BAD!", "error", -1.0, Some("bad"), "", ev)
  assert_eq(rd_bad.blobs[3], "other")
  assert_eq(rd_bad.blobs[5], "DATABASE_ERROR")

  assert_eq(@domain_policies.build_agent_launch_stage_point("invalid", "ok", 1.0, None, None, "v1", ev) is None, true)
  let ls = @domain_policies.build_agent_launch_stage_point("launch_resolve", "ok", 5.0, Some("shard-0"), Some("57014"), "v1", ev).unwrap()
  assert_eq(ls.blobs[2], "launch_resolve")
  assert_eq(ls.blobs[5], "57014")
}

///|
test "human_live_presence: visible ids, online filter, channel presence, index" {
  assert_eq(
    @domain_policies.visible_human_user_ids(["user:u1", "agent:a1", "user:u1", "user:"]),
    ["u1"],
  )
  assert_eq(@domain_policies.filter_online_human_user_ids([], ["u1"]), [])
  assert_eq(@domain_policies.filter_online_human_user_ids(["user:u1"], []), [])
  assert_eq(
    @domain_policies.filter_online_human_user_ids(["agent:a", "user:u1", "user:u2", "user:u1", "user:"], ["u1"]),
    ["u1"],
  )

  let sessions : FixedArray[@domain_policies.MbtLiveHumanSession] = [
    {
      userId: "user:u1", email: Some("a@b.com"), name: None, avatarUrl: None,
      lastSeenAt: "2026-08-03T08:00:00.000Z", focusedChannelId: Some("ch-1"),
      deviceClient: None, deviceLabel: Some("  MacBook  "), platform: Some("macos"),
    },
    {
      userId: "u1", email: Some("a@b.com"), name: Some("Alice"), avatarUrl: Some("https://a"),
      lastSeenAt: "2026-08-03T09:00:00.000Z", focusedChannelId: Some("ch-2"),
      deviceClient: Some("web"), deviceLabel: Some("Chrome"), platform: None,
    },
    {
      userId: "u2", email: Some("b@b.com"), name: Some(""), avatarUrl: None,
      lastSeenAt: "2026-08-03T07:00:00.000Z", focusedChannelId: None,
      deviceClient: None, deviceLabel: Some("   "), platform: None,
    },
  ]
  let pres = @domain_policies.build_human_member_presence_for_channel(["user:u1", "user:u3"], sessions, "ch-1")
  assert_eq(pres.length(), 1)
  assert_eq(pres[0].memberId, "user:u1")
  assert_eq(pres[0].focused, true)
  assert_eq(pres[0].label, Some("Alice"))
  assert_eq(pres[0].devices.length(), 2)
  assert_eq(pres[0].devices[0].id, "human:u1:device:0")
  assert_eq(pres[0].devices[0].hostName, "macos")
  assert_eq(pres[0].devices[1].id, "human:u1:web:1")
  assert_eq(pres[0].devices[1].hostName, "web")

  let idx = @domain_policies.build_encoded_human_presence_index(sessions)
  assert_eq(idx.length(), 2)
  assert_eq(idx[1].label, Some("b@b.com"))
  assert_eq(idx[1].devices.length(), 0)
}

///|
test "github_subscription_domain: commands, tokens, features, webhook body & cards" {
  assert_eq(@domain_policies.github_issue_source_ref("Org/Repo", 42), "github:issue:org/repo#42")
  assert_eq(@domain_policies.github_repository_is_public(true, false, ""), true)
  assert_eq(@domain_policies.github_repository_is_public(true, false, "public"), true)
  assert_eq(@domain_policies.github_repository_is_public(true, true, "public"), false)
  assert_eq(@domain_policies.github_repository_is_public(false, false, "public"), false)

  let id1 = @domain_policies.github_webhook_repository_identity("", "Org", "Repo", "").unwrap()
  assert_eq(id1.sourceRef, "github:repo:org/repo")
  assert_eq(id1.url, "https://github.com/Org/Repo")
  assert_eq(@domain_policies.github_webhook_repository_identity("", "", "Repo", "") is None, true)

  let sel1 = @domain_policies.github_subscription_selection_from_command("@github:subscribe:org/repo issues, pulls except:@dependabot[bot] except:alice unknown")
  assert_eq(sel1.features, ["issues", "pulls"])
  assert_eq(sel1.exceptions, ["alice", "dependabot[bot]"])
  let sel2 = @domain_policies.github_subscription_selection_from_command("hi ＠\u{200B}github:unsubscribe:org/repo all")
  assert_eq(sel2.features.length(), 9)
  let sel3 = @domain_policies.github_subscription_selection_from_command("@github:subscribe:org/repo except:alice")
  assert_eq(sel3.features, [])
  assert_eq(sel3.exceptions, ["alice"])
  let sel4 = @domain_policies.github_subscription_selection_from_command("@github:subscribe:org/repo")
  assert_eq(sel4.features, ["issues", "comments"])

  // Issue unsubscribe command patterns (all 3)
  assert_eq(@domain_policies.github_issue_unsubscribe_features_from_command("@github:unsubscribe:org/repo:#12 issues, comments"), ["issues", "comments"])
  assert_eq(@domain_policies.github_issue_unsubscribe_features_from_command("https://github.com/org/repo/pull/9 reviews stop"), ["reviews"])
  assert_eq(@domain_policies.github_issue_unsubscribe_features_from_command("https://github.com/org/repo/issues/9 all").length(), 9)
  assert_eq(@domain_policies.github_issue_unsubscribe_features_from_command("org/repo#7 checks"), ["checks"])
  assert_eq(@domain_policies.github_issue_unsubscribe_features_from_command("no match").length(), 9)

  // Tokens, subscribers, anchors, next features
  assert_eq(@domain_policies.github_subscription_exceptions(["issues", "except:Alice", "except:@bad_login!"]), ["alice"])
  assert_eq(@domain_policies.github_subscription_subscriber_token(Some(" inst-1 ")), Some("subscriber:inst-1"))
  assert_eq(@domain_policies.github_subscription_subscriber_token(None), None)
  assert_eq(@domain_policies.github_subscription_subscribers(["issues", "subscriber:inst-1", "subscriber:inst-1"]), ["inst-1"])
  assert_eq(@domain_policies.with_github_subscription_subscribers(["issues"], ["inst-1", ""]), ["issues", "subscriber:inst-1"])
  assert_eq(@domain_policies.with_github_subscription_subscribers(["issues"], [""]), ["issues"])
  assert_eq(@domain_policies.github_subscription_anchor_token(Some("m1"), None), Some("anchor:under:m1"))
  assert_eq(@domain_policies.github_subscription_anchor_token(None, Some("m2")), Some("anchor:after:m2"))
  assert_eq(@domain_policies.github_subscription_anchor_token(None, None), None)
  assert_eq(@domain_policies.github_subscription_anchor(["anchor:under:m1"]).unwrap().underMessageId, Some("m1"))
  assert_eq(@domain_policies.github_subscription_anchor(["anchor:after:m2"]).unwrap().afterMessageId, Some("m2"))
  assert_eq(@domain_policies.github_subscription_anchor(["issues"]) is None, true)
  assert_eq(@domain_policies.with_github_subscription_anchor(["issues", "anchor:under:old"], None, Some("new")), ["issues", "anchor:after:new"])
  assert_eq(@domain_policies.with_github_subscription_anchor(["issues"], None, None), ["issues"])

  assert_eq(@domain_policies.next_github_repository_features(["issues", "except:bob"], ["pulls"], "subscribe", ["alice"]), ["issues", "pulls", "except:alice", "except:bob"])
  assert_eq(@domain_policies.next_github_repository_features(["issues", "except:bob"], ["issues"], "unsubscribe", ["bob"]), [])

  // Delivery excepted + feature mapping
  assert_eq(@domain_policies.github_delivery_excepted("{}", []), false)
  assert_eq(@domain_policies.github_delivery_excepted("{\"pull_request\":{\"user\":{\"login\":\"Bot\"}}}", ["bot"]), true)
  assert_eq(@domain_policies.github_delivery_excepted("{\"issue\":{\"user\":{\"login\":\"Alice\"}}}", ["bob"]), false)
  assert_eq(@domain_policies.github_delivery_excepted("{\"sender\":{\"login\":\"Bob\"}}", ["bob"]), true)

  assert_eq(@domain_policies.github_feature_for_webhook_event("push", ""), Some("commits"))
  assert_eq(@domain_policies.github_feature_for_webhook_event("issues", ""), Some("issues"))
  assert_eq(@domain_policies.github_feature_for_webhook_event("pull_request", ""), Some("pulls"))
  assert_eq(@domain_policies.github_feature_for_webhook_event("issue_comment", ""), Some("comments"))
  assert_eq(@domain_policies.github_feature_for_webhook_event("pull_request_review", ""), Some("reviews"))
  assert_eq(@domain_policies.github_feature_for_webhook_event("check_run", ""), Some("checks"))
  assert_eq(@domain_policies.github_feature_for_webhook_event("release", ""), Some("releases"))
  assert_eq(@domain_policies.github_feature_for_webhook_event("code_scanning_alert", ""), Some("code-scanning"))
  assert_eq(@domain_policies.github_feature_for_webhook_event("workflow_run", ""), Some("status"))
  assert_eq(@domain_policies.github_feature_for_webhook_event("create", "branch"), Some("commits"))
  assert_eq(@domain_policies.github_feature_for_webhook_event("delete", "repository"), None)
  assert_eq(@domain_policies.github_feature_for_webhook_event("unknown", ""), None)

  // Webhook bodies & specs across all event branches
  let url = "https://github.com/org/repo"
  assert_eq(@domain_policies.github_webhook_message_body("code_scanning_alert", "{\"action\":\"ignored\",\"alert\":{\"number\":1}}", "org", "repo", url), "")
  let cs = @domain_policies.github_repository_webhook_event_spec("code_scanning_alert", "{\"action\":\"fixed\",\"alert\":{\"number\":5}}", "org", "repo", url).unwrap()
  assert_eq(cs.feature, Some("resolved"))
  assert_eq(cs.factRank, 30)

  let rel = @domain_policies.github_repository_webhook_event_spec("release", "{\"action\":\"published\",\"release\":{\"id\":99,\"tag_name\":\"v1.0.0\",\"name\":\"Release 1\",\"html_url\":\"https://gh/r\"}}", "org", "repo", url).unwrap()
  assert_eq(rel.factKey, Some("release:org/repo:99"))
  assert_eq(rel.factRank, 30)
  assert_eq(rel.details, ["Tag: v1.0.0"])

  let push = @domain_policies.github_repository_webhook_event_spec("push", "{\"pusher\":{\"name\":\"alice\"},\"ref\":\"refs/heads/main\",\"distinct_size\":2,\"compare\":\"https://gh/c\",\"commits\":[{\"id\":\"abcdef1234\",\"message\":\"feat: one\\nline2\",\"url\":\"https://gh/1\"}]}", "org", "repo", url).unwrap()
  assert_eq(push.details.length(), 2)

  let iss = @domain_policies.github_repository_webhook_event_spec("issue_comment", "{\"action\":\"created\",\"sender\":{\"login\":\"bob\"},\"issue\":{\"number\":7,\"title\":\"Bug\",\"html_url\":\"https://gh/7\"},\"comment\":{\"body\":\"Details\"}}", "org", "repo", url).unwrap()
  assert_eq(iss.excerpt, Some("Details"))
  assert_eq(iss.providerLabel, "GitHub · org/repo#7")

  let wf = @domain_policies.github_repository_webhook_event_spec("workflow_run", "{\"workflow_run\":{\"id\":555,\"name\":\"CI\",\"conclusion\":\"failure\",\"html_url\":\"https://gh/w\"}}", "org", "repo", url).unwrap()
  assert_eq(wf.factKey, Some("workflow_run:org/repo:555"))
  assert_eq(wf.factRank, 30)

  let dep = @domain_policies.github_repository_webhook_event_spec("deployment_status", "{\"deployment\":{\"id\":88},\"deployment_status\":{\"state\":\"in_progress\",\"environment_url\":\"https://app\"}}", "org", "repo", url).unwrap()
  assert_eq(dep.factKey, Some("deployment:org/repo:88"))
  assert_eq(dep.factRank, 20)
}

///|
test "github_fact_block_state: commit sha, tokens, PR & workflow transitions" {
  assert_eq(@domain_policies.commit_group_sha_for_workflow_run(Some("abcdef123456"), None, None, None, Some("push"), false), Some("abcdef1"))
  assert_eq(@domain_policies.commit_group_sha_for_workflow_run(Some("abcdef123456"), None, None, None, Some("push"), true), None)
  assert_eq(@domain_policies.commit_group_sha_for_workflow_run(Some("bad"), None, None, None, Some("push"), false), None)
  assert_eq(@domain_policies.commit_group_sha_for_workflow_run(Some("1234567"), None, None, Some("Deploy deadbeef123"), Some("workflow_dispatch"), false), Some("deadbee"))
  assert_eq(@domain_policies.commit_group_sha_for_workflow_run(Some("1234567"), Some("release/v1.2.3"), Some("main"), Some("no sha"), Some("workflow_dispatch"), false), Some("1234567"))
  assert_eq(@domain_policies.commit_group_sha_for_workflow_run(Some("1234567"), Some("main"), Some("main"), Some("no sha"), Some("workflow_dispatch"), false), None)

  assert_eq(@domain_policies.github_subscription_block_token(Some("msg-1")), Some("block:msg-1"))
  assert_eq(@domain_policies.github_subscription_block_token(None), None)
  assert_eq(@domain_policies.github_subscription_block_message_id(["issues", "block:msg-1"]), Some("msg-1"))
  assert_eq(@domain_policies.github_subscription_block_message_id(["issues"]), None)

  assert_eq(@domain_policies.workflow_run_conclusion_status("success"), "passed")
  assert_eq(@domain_policies.workflow_run_conclusion_status("cancelled"), "cancelled")
  assert_eq(@domain_policies.workflow_run_conclusion_status("failure"), "failed")

  // PR transitions: subscribed, ci_running, ci_settled, review, changes_requested, comment_opened/edited/deleted, thread_resolved/unresolved, approved, dismissed, closed, released
  let p_sub = @domain_policies.prepare_pr_status_transition(None, "{\"kind\":\"subscribed\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"title\":\"PR\"}")
  let f1 = @domain_policies.finalize_pr_status_transition(p_sub.draftFactJson, "", false, 0, None, false, "")
  let p_run = @domain_policies.prepare_pr_status_transition(Some(f1), "{\"kind\":\"ci_running\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"sha\":\"abcdef123\",\"startedAt\":\"2026-08-03T09:00:00.000Z\"}")
  let f2 = @domain_policies.finalize_pr_status_transition(p_run.draftFactJson, "ci_running", false, 0, None, false, "")
  // Earlier startedAt wins
  let p_run2 = @domain_policies.prepare_pr_status_transition(Some(f2), "{\"kind\":\"ci_running\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"sha\":\"abcdef1\",\"startedAt\":\"2026-08-03T08:00:00.000Z\"}")
  assert_eq(p_run2.sha, "abcdef1")
  let p_set = @domain_policies.prepare_pr_status_transition(Some(f2), "{\"kind\":\"ci_settled\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"sha\":\"abcdef1\",\"verdict\":\"failed\",\"failed\":[{\"name\":\"test\"}],\"more\":2,\"settledAt\":\"2026-08-03T09:05:00.000Z\"}")
  assert_eq(p_set.isFailure, true)
  let f3 = @domain_policies.finalize_pr_status_transition(p_set.draftFactJson, "ci_failed", false, 0, None, true, "abcdef1")

  let p_cr = @domain_policies.prepare_pr_status_transition(Some(f3), "{\"kind\":\"review_changes_requested\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"actor\":\"Alice\",\"summary\":\"fix\",\"reviewId\":10,\"reviewUrl\":\"https://gh/r10\",\"createdAt\":\"2026-08-03T10:00:00Z\"}")
  let f4 = @domain_policies.finalize_pr_status_transition(p_cr.draftFactJson, "", true, p_cr.pendingCount, Some("changes_requested"), false, "")
  let p_co = @domain_policies.prepare_pr_status_transition(Some(f4), "{\"kind\":\"review_comment_opened\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"actor\":\"Bob\",\"commentId\":20,\"summary\":\"nit\",\"threadId\":\"t1\",\"path\":\"a.ts\",\"line\":5,\"commentUrl\":\"https://gh/c20\",\"createdAt\":\"2026-08-03T10:01:00Z\"}")
  let f5 = @domain_policies.finalize_pr_status_transition(p_co.draftFactJson, "", true, p_co.pendingCount, Some("changes_requested"), false, "")
  let p_ce = @domain_policies.prepare_pr_status_transition(Some(f5), "{\"kind\":\"review_comment_edited\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"commentId\":20,\"summary\":\"updated nit\"}")
  let f6 = @domain_policies.finalize_pr_status_transition(p_ce.draftFactJson, "", true, p_ce.pendingCount, Some("changes_requested"), false, "")
  let p_tr = @domain_policies.prepare_pr_status_transition(Some(f6), "{\"kind\":\"review_thread_resolved\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"threadId\":\"t1\"}")
  let f7 = @domain_policies.finalize_pr_status_transition(p_tr.draftFactJson, "", true, p_tr.pendingCount, Some("changes_requested"), false, "")
  let p_tu = @domain_policies.prepare_pr_status_transition(Some(f7), "{\"kind\":\"review_thread_unresolved\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"actor\":\"Bob\",\"summary\":\"reopened\",\"rootCommentId\":20}")
  let f8 = @domain_policies.finalize_pr_status_transition(p_tu.draftFactJson, "", true, p_tu.pendingCount, Some("changes_requested"), false, "")
  let p_cd = @domain_policies.prepare_pr_status_transition(Some(f8), "{\"kind\":\"review_comment_deleted\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"commentId\":20}")
  let f9 = @domain_policies.finalize_pr_status_transition(p_cd.draftFactJson, "", true, p_cd.pendingCount, Some("changes_requested"), false, "")
  let p_dis = @domain_policies.prepare_pr_status_transition(Some(f9), "{\"kind\":\"review_dismissed\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"actor\":\"Alice\",\"reviewId\":10}")
  let f10 = @domain_policies.finalize_pr_status_transition(p_dis.draftFactJson, "", true, p_dis.pendingCount, None, false, "")
  let p_app = @domain_policies.prepare_pr_status_transition(Some(f10), "{\"kind\":\"review_approved\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"actor\":\"Carol\"}")
  let f11 = @domain_policies.finalize_pr_status_transition(p_app.draftFactJson, "", true, p_app.pendingCount, Some("approved"), false, "")
  let p_rev = @domain_policies.prepare_pr_status_transition(Some(f11), "{\"kind\":\"review\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"reviewState\":\"approved\"}")
  assert_eq(p_rev.explicitReviewState, Some("approved"))
  let p_cls = @domain_policies.prepare_pr_status_transition(Some(f11), "{\"kind\":\"closed\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"merged\":true,\"actor\":\"dan\",\"mergeCommitSha\":\"ABCDEF12\"}")
  let f12 = @domain_policies.finalize_pr_status_transition(p_cls.draftFactJson, "merged", false, 0, None, false, "")
  let p_rel = @domain_policies.prepare_pr_status_transition(Some(f12), "{\"kind\":\"released\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"releaseLabel\":\"v1.0\"}")
  let f13 = @domain_policies.finalize_pr_status_transition(p_rel.draftFactJson, "", false, 0, None, false, "")
  let p_rel2 = @domain_policies.prepare_pr_status_transition(Some(f13), "{\"kind\":\"released\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"releaseLabel\":\"v1.1\"}")
  assert_eq(p_rel2.kind, "released")

  // Workflow group transitions: insert, stale attempt rejection, successor, cross-commit removal
  let w1 = @domain_policies.prepare_workflow_run_group_transition(None, "{\"repository\":\"o/r\",\"commitSha\":\"abcdef12\",\"run\":{\"runId\":100,\"attempt\":2,\"name\":\"CI\",\"number\":5,\"url\":\"https://gh/100\",\"status\":\"failed\",\"verdict\":\"failure\",\"startedAt\":\"2026-08-03T09:00:00Z\"}}")
  assert_eq(w1.accepted, true)
  assert_eq(w1.failedCount, 1)
  let wf1 = @domain_policies.finalize_workflow_run_group_transition(w1.draftFactJson, "failed", true, w1.failureKey)
  // Stale attempt 1 rejected
  let w2 = @domain_policies.prepare_workflow_run_group_transition(Some(wf1), "{\"repository\":\"o/r\",\"run\":{\"runId\":100,\"attempt\":1,\"name\":\"CI\",\"url\":\"https://gh/100\",\"status\":\"running\"}}")
  assert_eq(w2.accepted, false)
  // Handed off + inline successor
  let w3 = @domain_policies.prepare_workflow_run_group_transition(Some(wf1), "{\"repository\":\"o/r\",\"run\":{\"runId\":100,\"attempt\":2,\"name\":\"CI\",\"url\":\"https://gh/100\",\"status\":\"handed_off\",\"replacedByRunId\":101},\"successor\":{\"runId\":101,\"name\":\"Deploy\",\"url\":\"https://gh/101\",\"status\":\"passed\"}}")
  assert_eq(w3.accepted, true)
  assert_eq(w3.passedCount, 1)
  let wf3 = @domain_policies.finalize_workflow_run_group_transition(w3.draftFactJson, "passed", false, w3.failureKey)
  // External handoff removes runId 101
  let w4 = @domain_policies.prepare_workflow_run_group_transition(Some(wf3), "{\"repository\":\"o/r\",\"run\":{\"runId\":100,\"attempt\":3,\"name\":\"CI\",\"url\":\"https://gh/100\",\"status\":\"handed_off\",\"replacedByRunId\":101}}")
  assert_eq(w4.activeCount, 0)
}

///|
test "memory_organizer_policy: requests, json, triage, reconcile, create, tree, page updates, activity" {
  assert_eq(@domain_policies.is_memory_organizer_excluded_channel(Some("space-dream"), None), true)
  assert_eq(@domain_policies.is_memory_organizer_excluded_channel(None, Some("global")), true)
  assert_eq(@domain_policies.is_memory_organizer_excluded_channel(Some("user"), Some("  ")), false)

  let req_t = @domain_policies.build_memory_organizer_request_id("ch1", "sp1", 10.0, 2.0, None, Some("a1b2c3d4"), "11112222-3333-4444-5555-666677778888", false)
  let parsed_t = @domain_policies.memory_organizer_request(req_t).unwrap()
  assert_eq(parsed_t.phase, "triage")
  assert_eq(parsed_t.throughSequence, 10.0)
  let req_r = @domain_policies.build_memory_organizer_request_id("ch1", "sp1", 10.0, 2.0, Some("pg1"), Some("short"), "11112222-3333-4444-5555-666677778888", true)
  let parsed_r = @domain_policies.memory_organizer_request(req_r).unwrap()
  assert_eq(parsed_r.phase, "reconcile")
  assert_eq(parsed_r.targetPageId, Some("pg1"))
  assert_eq(parsed_r.retried, true)
  assert_eq(@domain_policies.memory_organizer_request("bad") is None, true)
  assert_eq(@domain_policies.memory_organizer_request("memory-organizer:ch:sp:1:r2:x:pg:12345678") is None, true)

  // extractJsonObjectString & prepare answers
  assert_eq(@domain_policies.extract_json_object_string("```json\n{\"a\":1}\n```"), Some("{\"a\":1}"))
  assert_eq(@domain_policies.extract_json_object_string("```\n{\"a\":1}\n```"), Some("{\"a\":1}"))
  assert_eq(@domain_policies.extract_json_object_string("[1,2]"), None)
  assert_eq(@domain_policies.extract_json_object_string("not json"), None)

  let ans1 = @domain_policies.prepare_memory_organizer_answer("{\"action\":\"update_section\",\"pageId\":\"page:pg-1\",\"summary\":\"s\"}").unwrap()
  assert_eq(ans1.action, "update_page")
  assert_eq(ans1.pageId, Some("pg-1"))
  let ans2 = @domain_policies.prepare_memory_organizer_answer("{\"action\":\"create_page\",\"parentPageId\":\"root\",\"title\":\"T\",\"body\":\"B\"}").unwrap()
  assert_eq(ans2.parentPageId, None)
  assert_eq(@domain_policies.prepare_memory_organizer_answer("{\"action\":\"bad\"}") is None, true)

  let rec1 = @domain_policies.prepare_memory_organizer_reconcile_answer("{\"action\":\"apply_sections\",\"summary\":\"ok\",\"updates\":[{\"sectionId\":\"s1\",\"remove\":true},{\"sectionId\":\"s1\",\"remove\":true},{\"sectionId\":\"new\",\"remove\":true},{\"sectionId\":\"new\",\"body\":\"## New\"}]}").unwrap()
  assert_eq(rec1.updates.length(), 2)
  let rec2 = @domain_policies.prepare_memory_organizer_reconcile_answer("{\"action\":\"update_section\",\"sectionId\":\"s1\",\"body\":\"b\"}").unwrap()
  assert_eq(rec2.updates.length(), 1)
  assert_eq(@domain_policies.prepare_memory_organizer_reconcile_answer("{\"action\":\"bad\"}") is None, true)

  // Title normalization & create guard prep
  assert_eq(@domain_policies.normalize_memory_organizer_title("Hello — 世界 (v1)!"), "hello世界v1")
  let tree : FixedArray[@domain_policies.MbtMemoryTreePage] = [
    { pageId: "p1", parentPageId: None, title: "Engineering Guide", accessMode: "open", canEdit: true, summary: Some("A   summary  " + repeat_s("x", 80)) },
    { pageId: "p2", parentPageId: Some("p1"), title: "Deployment Plan", accessMode: "restricted", canEdit: true, summary: None },
    { pageId: "c1", parentPageId: Some("c2"), title: "Cycle 1", accessMode: "open", canEdit: true, summary: None },
    { pageId: "c2", parentPageId: Some("c1"), title: "Cycle 2", accessMode: "open", canEdit: true, summary: None },
  ]
  let linked : FixedArray[@domain_policies.MbtMemoryLinkedPage] = [
    { pageId: "l1", title: "Release Pipeline Notes", hasHeadRevision: true, headRevision: 1, updatedAt: Some("2026-08-03T09:00:00Z"), readOnly: false },
    { pageId: "l2", title: "Read Only", hasHeadRevision: false, headRevision: 0, updatedAt: None, readOnly: true },
  ]
  let cr1 = @domain_policies.prepare_memory_organizer_create(Some("open"), Some("p1"), "Engineering Guide", tree, linked, false, 0.0)
  assert_eq(cr1.duplicatePageId, Some("p1"))
  assert_eq(cr1.parentValidAndCompatible, true)
  let cr2 = @domain_policies.prepare_memory_organizer_create(Some("open"), Some("p2"), "Release Pipeline Notes Extended", tree, linked, false, 0.0)
  assert_eq(cr2.parentValidAndCompatible, false)
  assert_eq(cr2.duplicatePageId, Some("l1"))
  // Recent flow page grace window
  let cr3 = @domain_policies.prepare_memory_organizer_create(Some("closed"), Some("p2"), "Completely Different", tree, linked, true, 1785747600000.0)
  assert_eq(cr3.parentValidAndCompatible, true)
  assert_eq(cr3.duplicatePageId, Some("l1"))

  // Format tree: empty, summary fit, title-only fallback, BFS fallback
  assert_eq(@domain_policies.format_memory_organizer_tree([], 1000, 100), "(no existing Memory pages)")
  let t_full = @domain_policies.format_memory_organizer_tree(tree, 5000, 100)
  assert_eq(t_full.length() > 0, true)
  let t_title = @domain_policies.format_memory_organizer_tree(tree, 180, 100)
  assert_eq(t_title.length() > 0, true)
  let t_bfs = @domain_policies.format_memory_organizer_tree(tree, 40, 100)
  assert_eq(t_bfs.length() > 0, true)

  // Format page for reconcile: full and bounded
  let body_rec = "# Title\n\n## Sec1\n" + repeat_s("hello ", 100)
  let outline : FixedArray[@domain_policies.MbtReconcileOutlineItem] = [
    { id: "title", depth: 1, title: "Title", chars: 7 },
    { id: "sec1", depth: 2, title: "Sec1", chars: 600 },
  ]
  let blocks : FixedArray[@domain_policies.MbtReconcileBlockItem] = [
    { id: "title", depth: 1, title: "Title", start: 0, end: 7, childIds: ["sec1"] },
    { id: "sec1", depth: 2, title: "Sec1", start: 9, end: body_rec.length(), childIds: [] },
  ]
  let fp1 = @domain_policies.format_page_for_reconcile("pg1", "Title", "open", body_rec, outline, blocks, 50000)
  assert_eq(fp1.length() > 0, true)
  let fp2 = @domain_policies.format_page_for_reconcile("pg1", "Title", "open", body_rec, outline, blocks, 300)
  assert_eq(fp2.length() > 0, true)
  let fp3 = @domain_policies.format_page_for_reconcile("pg1", "Title", "open", "plain", [], [], 5000)
  assert_eq(fp3.length() > 0, true)

  // Section matching, removal, H1 check, H2 append
  assert_eq(@domain_policies.find_matching_memory_section_block(["s1", "s2"], [1, 2], ["Title", "My Sec"], "s2", None).unwrap().id, "s2")
  assert_eq(@domain_policies.find_matching_memory_section_block(["s1", "s2"], [1, 2], ["Title", "My Sec"], "my sec", None).unwrap().id, "s2")
  assert_eq(@domain_policies.find_matching_memory_section_block(["s1", "s2"], [1, 2], ["Title", "My Sec"], "new", Some("## My-Sec ###\nbody")).unwrap().id, "s2")
  assert_eq(@domain_policies.find_matching_memory_section_block(["s1"], [1], ["Title"], "new", Some("plain")) is None, true)
  assert_eq(@domain_policies.remove_page_section_slice("# T\n\n## A\nbody\n\n## B", 5, 15, 2), Some("# T\n\n## B\n"))
  assert_eq(@domain_policies.remove_page_section_slice("# T", 0, 3, 1), None)
  assert_eq(@domain_policies.is_h1_markdown_body("# Hello"), true)
  assert_eq(@domain_policies.is_h1_markdown_body("## Sub"), false)
  assert_eq(@domain_policies.append_h2_memory_section("# T", "## New\nbody"), Some("# T\n\n## New\nbody\n"))
  assert_eq(@domain_policies.append_h2_memory_section("# T", "plain"), None)

  // Flow activity window + ISO timezone parsing
  let win = @domain_policies.flow_activity_window(
    ["2026-08-03T09:00:00+02:00", "2026-08-03", "bad"],
    ["2026-08-03T10:30:00.123-01:00", "", "2024-02-29T00:00:00Z"],
  )
  assert_eq(win.firstActivityAtMs > 0.0, true)
  assert_eq(win.lastActivityAtMs >= win.firstActivityAtMs, true)
}

///|
test "agent_host_trace: wait, budget, cursor, sanitize ordering/paging/truncation" {
  assert_eq(@domain_policies.agent_host_trace_wait_ms(true, false, true, 5000.0), 5000)
  assert_eq(@domain_policies.agent_host_trace_wait_ms(true, false, true, 99999.0), 25000)
  assert_eq(@domain_policies.agent_host_trace_wait_ms(false, false, true, 5000.0), 0)
  assert_eq(@domain_policies.agent_host_trace_wait_ms(true, true, true, 5000.0), 0)

  assert_eq(@domain_policies.agent_host_trace_budget_can_start(false, 0, 0, 0), true)
  assert_eq(@domain_policies.agent_host_trace_budget_can_start(true, 0, 0, 0), false)
  assert_eq(@domain_policies.agent_host_trace_budget_can_join(true, 1, 10), true)
  assert_eq(@domain_policies.agent_host_trace_budget_can_join(false, 0, 0), false)

  let lc = @domain_policies.parse_agent_host_trace_legacy_cursor("2026-08-03T09:00:00Z|ev-1").unwrap()
  assert_eq(lc.id, "ev-1")
  assert_eq(@domain_policies.parse_agent_host_trace_legacy_cursor("nosp") is None, true)
  assert_eq(@domain_policies.parse_agent_host_trace_legacy_cursor(repeat_s("a", 245)) is None, true)

  // Invalid instanceId, unavailable, expired, paging unsupported, bad host cursor, too many events
  let empty_c : FixedArray[@domain_policies.MbtTraceCandidateInput] = []
  assert_eq(@domain_policies.sanitize_agent_host_trace_history({
    instanceIdMatches: false, maxEventsValid: true, maxEvents: 10, availability: "available",
    complete: true, rawEventCount: 0, pagingHost: true, hasHostNextCursor: false,
    hostNextCursorValid: true, hostNextCursor: "", receivedOrder: false,
    hasSince: false, hasSinceOrder: false, sinceOrderStreamId: "", sinceOrderSequence: 0, sinceEpochNsStr: "",
    hasBefore: false, hasBeforeOrder: false, beforeOrderStreamId: "", beforeOrderSequence: 0, beforeEpochNsStr: "", beforeId: "",
    allowedChannelIds: ["ch1"], deferChannelAuthorization: false, candidates: empty_c,
  }).valid, false)

  let r_exp = @domain_policies.sanitize_agent_host_trace_history({
    instanceIdMatches: true, maxEventsValid: true, maxEvents: 10, availability: "expired",
    complete: false, rawEventCount: 0, pagingHost: false, hasHostNextCursor: false,
    hostNextCursorValid: true, hostNextCursor: "", receivedOrder: false,
    hasSince: false, hasSinceOrder: false, sinceOrderStreamId: "", sinceOrderSequence: 0, sinceEpochNsStr: "",
    hasBefore: false, hasBeforeOrder: false, beforeOrderStreamId: "", beforeOrderSequence: 0, beforeEpochNsStr: "", beforeId: "",
    allowedChannelIds: ["ch1"], deferChannelAuthorization: false, candidates: empty_c,
  })
  assert_eq(r_exp.availability, "expired")
  assert_eq(r_exp.reason, Some("host_expired"))

  let r_unavail = @domain_policies.sanitize_agent_host_trace_history({
    instanceIdMatches: true, maxEventsValid: true, maxEvents: 10, availability: "unavailable",
    complete: false, rawEventCount: 0, pagingHost: false, hasHostNextCursor: false,
    hostNextCursorValid: true, hostNextCursor: "", receivedOrder: false,
    hasSince: false, hasSinceOrder: false, sinceOrderStreamId: "", sinceOrderSequence: 0, sinceEpochNsStr: "",
    hasBefore: false, hasBeforeOrder: false, beforeOrderStreamId: "", beforeOrderSequence: 0, beforeEpochNsStr: "", beforeId: "",
    allowedChannelIds: ["ch1"], deferChannelAuthorization: false, candidates: empty_c,
  })
  assert_eq(r_unavail.reason, Some("host_offline"))

  let r_nopage = @domain_policies.sanitize_agent_host_trace_history({
    instanceIdMatches: true, maxEventsValid: true, maxEvents: 10, availability: "available",
    complete: true, rawEventCount: 0, pagingHost: false, hasHostNextCursor: false,
    hostNextCursorValid: true, hostNextCursor: "", receivedOrder: false,
    hasSince: false, hasSinceOrder: false, sinceOrderStreamId: "", sinceOrderSequence: 0, sinceEpochNsStr: "",
    hasBefore: true, hasBeforeOrder: false, beforeOrderStreamId: "", beforeOrderSequence: 0, beforeEpochNsStr: "1000", beforeId: "e0",
    allowedChannelIds: ["ch1"], deferChannelAuthorization: false, candidates: empty_c,
  })
  assert_eq(r_nopage.reason, Some("host_paging_unsupported"))

  // Legacy sort, dedup, filtering, oversized single event skip + byte truncation
  let cands : FixedArray[@domain_policies.MbtTraceCandidateInput] = [
    { index: 0, id: "e1", timestamp: "t1", epochNsStr: "100", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: false, hasValidTraceOrder: false, traceOrderStreamId: "", traceOrderSequence: 0, encodedBytes: 500 },
    { index: 1, id: "e2", timestamp: "t2", epochNsStr: "200", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: false, hasValidTraceOrder: false, traceOrderStreamId: "", traceOrderSequence: 0, encodedBytes: 950000 },
    { index: 2, id: "e3", timestamp: "t3", epochNsStr: "150", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: false, hasValidTraceOrder: false, traceOrderStreamId: "", traceOrderSequence: 0, encodedBytes: 500 },
    { index: 3, id: "e1", timestamp: "t1", epochNsStr: "100", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: false, hasValidTraceOrder: false, traceOrderStreamId: "", traceOrderSequence: 0, encodedBytes: 500 },
    { index: 4, id: "e4", timestamp: "t4", epochNsStr: "50", channelId: "ch2", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: false, hasValidTraceOrder: false, traceOrderStreamId: "", traceOrderSequence: 0, encodedBytes: 500 },
  ]
  let r_leg = @domain_policies.sanitize_agent_host_trace_history({
    instanceIdMatches: true, maxEventsValid: true, maxEvents: 1, availability: "available",
    complete: true, rawEventCount: 5, pagingHost: true, hasHostNextCursor: false,
    hostNextCursorValid: true, hostNextCursor: "", receivedOrder: false,
    hasSince: true, hasSinceOrder: false, sinceOrderStreamId: "", sinceOrderSequence: 0, sinceEpochNsStr: "90",
    hasBefore: true, hasBeforeOrder: false, beforeOrderStreamId: "", beforeOrderSequence: 0, beforeEpochNsStr: "300", beforeId: "z",
    allowedChannelIds: ["ch1"], deferChannelAuthorization: false, candidates: cands,
  })
  assert_eq(r_leg.valid, true)
  assert_eq(r_leg.selectedIndices, [2])
  assert_eq(r_leg.useOldestEventCursor, true)

  // Received-order monotonicity check
  let ord_cands : FixedArray[@domain_policies.MbtTraceCandidateInput] = [
    { index: 0, id: "e2", timestamp: "t2", epochNsStr: "200", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: true, hasValidTraceOrder: true, traceOrderStreamId: "s1", traceOrderSequence: 5, encodedBytes: 100 },
    { index: 1, id: "e1", timestamp: "t1", epochNsStr: "100", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: true, hasValidTraceOrder: true, traceOrderStreamId: "s1", traceOrderSequence: 3, encodedBytes: 100 },
  ]
  let r_ord = @domain_policies.sanitize_agent_host_trace_history({
    instanceIdMatches: true, maxEventsValid: true, maxEvents: 10, availability: "available",
    complete: true, rawEventCount: 2, pagingHost: true, hasHostNextCursor: false,
    hostNextCursorValid: true, hostNextCursor: "", receivedOrder: true,
    hasSince: true, hasSinceOrder: true, sinceOrderStreamId: "s1", sinceOrderSequence: 1, sinceEpochNsStr: "",
    hasBefore: true, hasBeforeOrder: true, beforeOrderStreamId: "s1", beforeOrderSequence: 10, beforeEpochNsStr: "", beforeId: "",
    allowedChannelIds: ["ch1"], deferChannelAuthorization: false, candidates: ord_cands,
  })
  assert_eq(r_ord.valid, true)
  assert_eq(r_ord.complete, true)
  assert_eq(r_ord.selectedIndices, [0, 1])
}

///|
test "channel_message_frame: work targets, edit mention scope, summons, delivery intent, normalize" {
  assert_eq(@domain_policies.work_target_metadata_value("all_live", None), "all_live")
  assert_eq(@domain_policies.work_target_metadata_value("single", Some("inst-1")), "inst-1")
  assert_eq(@domain_policies.work_target_metadata_value("none", None), "none")
  assert_eq(@domain_policies.work_target_instance_id_of(Some(" inst-1 ")), Some("inst-1"))
  assert_eq(@domain_policies.work_target_instance_id_of(Some("   ")), None)

  // Edit mention scope
  let sc1 = @domain_policies.effective_edit_mention_scope("hi @a:1", false, false, false, [], ["a:1"], Some("user"))
  assert_eq(sc1.hasExact, true)
  let sc2 = @domain_policies.effective_edit_mention_scope("hi @all", true, false, true, [], ["a:1"], Some("user"))
  assert_eq(sc2.body, "@all")
  assert_eq(sc2.hasBroadcast, true)
  let sc3 = @domain_policies.effective_edit_mention_scope("hi @a:1 @b:2", true, false, false, ["a:1"], ["a:1", "b:2"], Some("agent"))
  assert_eq(sc3.body, "@b:2")
  let sc4 = @domain_policies.effective_edit_mention_scope("hi @a:1", true, false, false, ["a:1"], ["a:1"], Some("agent"))
  assert_eq(sc4.body, "")
  let sc5 = @domain_policies.effective_edit_mention_scope("hi @a:1", true, false, false, ["a:1"], ["a:1"], Some("user"))
  assert_eq(sc5.body, "hi @a:1")

  assert_eq(@domain_policies.canonical_edit_wake_mention_scope(true, false, []), "@all")
  assert_eq(@domain_policies.canonical_edit_wake_mention_scope(false, true, ["a:1", "a:1", "b:2"]), "@a:1 @b:2")
  assert_eq(@domain_policies.canonical_edit_wake_mention_scope(false, false, []), "")

  assert_eq(@domain_policies.added_summon_texts(["@claude", " "], ["@CLAUDE", "@codex", "@claude"]), ["@codex", "@claude"])

  // shouldResolveDefaultWorkTarget
  assert_eq(@domain_policies.should_resolve_default_work_target({
    hasContainerKind: false, containerKind: "", senderKind: "user",
    messageKind: "xmatrix.message.text", isQuietWithVoiceHandoff: false,
    messageId: "m1", isAgentContext: false, hasConnectorResultVisibility: false,
    isScheduledAutomation: false, hasCrossChannelReplyRelay: false,
    hasConnectorWakeTarget: false, hasAutoLaunch: false, hasStopCommand: false,
    hasInterruptCommand: false, hasControlCommands: false, hasGoalCommands: false,
    isOnlyCollaboratorDecl: false, hasBlockRevisionCommand: false,
    hasHandoffOrReborn: false, hasBroadcast: false, hasExact: false,
    hasHarnessCapability: false,
  }), true)
  assert_eq(@domain_policies.should_resolve_default_work_target({
    hasContainerKind: true, containerKind: "page", senderKind: "user",
    messageKind: "xmatrix.message.text", isQuietWithVoiceHandoff: false,
    messageId: "m1", isAgentContext: false, hasConnectorResultVisibility: false,
    isScheduledAutomation: false, hasCrossChannelReplyRelay: false,
    hasConnectorWakeTarget: false, hasAutoLaunch: false, hasStopCommand: false,
    hasInterruptCommand: false, hasControlCommands: false, hasGoalCommands: false,
    isOnlyCollaboratorDecl: false, hasBlockRevisionCommand: false,
    hasHandoffOrReborn: false, hasBroadcast: false, hasExact: false,
    hasHarnessCapability: false,
  }), false)

  // Structural context + delivery intents + interrupt + steer + edited wake
  assert_eq(@domain_policies.is_structural_context_message(true, "comment", "m1", false, false), true)
  assert_eq(@domain_policies.is_structural_context_message(false, "", "thread-root:1", false, false), true)
  assert_eq(@domain_policies.is_structural_context_message(false, "", "m1", false, false), false)
  assert_eq(@domain_policies.channel_message_delivery_intent(false, false, false), "work")
  assert_eq(@domain_policies.channel_message_delivery_intent(false, true, false), "context")

  assert_eq(@domain_policies.agent_channel_message_delivery_intent({
    senderKind: "app", hasConnectorWakeTarget: true, connectorWakeTargetInstanceId: Some("i1"),
    recipientInstanceId: Some("i1"), isStructuralContext: false, isControlPlaneCommand: false,
    hasBroadcast: false, hasExact: false, isScheduledAutomation: false,
    addressesRecipient: false, channelIntentIsContext: false, workTarget: None,
  }), "work")
  assert_eq(@domain_policies.agent_channel_message_delivery_intent({
    senderKind: "app", hasConnectorWakeTarget: false, connectorWakeTargetInstanceId: None,
    recipientInstanceId: Some("i1"), isStructuralContext: false, isControlPlaneCommand: false,
    hasBroadcast: false, hasExact: false, isScheduledAutomation: false,
    addressesRecipient: false, channelIntentIsContext: false, workTarget: None,
  }), "context")
  assert_eq(@domain_policies.agent_channel_message_delivery_intent({
    senderKind: "user", hasConnectorWakeTarget: false, connectorWakeTargetInstanceId: None,
    recipientInstanceId: Some("i1"), isStructuralContext: false, isControlPlaneCommand: false,
    hasBroadcast: false, hasExact: false, isScheduledAutomation: false,
    addressesRecipient: false, channelIntentIsContext: false, workTarget: Some("i2"),
  }), "context")
  assert_eq(@domain_policies.agent_channel_message_delivery_intent({
    senderKind: "user", hasConnectorWakeTarget: false, connectorWakeTargetInstanceId: None,
    recipientInstanceId: Some("i1"), isStructuralContext: false, isControlPlaneCommand: false,
    hasBroadcast: false, hasExact: false, isScheduledAutomation: false,
    addressesRecipient: false, channelIntentIsContext: false, workTarget: Some("none"),
  }), "context")
  assert_eq(@domain_policies.agent_channel_message_delivery_intent({
    senderKind: "user", hasConnectorWakeTarget: false, connectorWakeTargetInstanceId: None,
    recipientInstanceId: Some("i1"), isStructuralContext: false, isControlPlaneCommand: false,
    hasBroadcast: false, hasExact: false, isScheduledAutomation: false,
    addressesRecipient: false, channelIntentIsContext: false, workTarget: Some("all_live"),
  }), "work")
  assert_eq(@domain_policies.agent_channel_message_delivery_intent({
    senderKind: "user", hasConnectorWakeTarget: false, connectorWakeTargetInstanceId: None,
    recipientInstanceId: Some("i1"), isStructuralContext: false, isControlPlaneCommand: false,
    hasBroadcast: true, hasExact: false, isScheduledAutomation: false,
    addressesRecipient: false, channelIntentIsContext: false, workTarget: None,
  }), "work")
  assert_eq(@domain_policies.agent_channel_message_delivery_intent({
    senderKind: "user", hasConnectorWakeTarget: false, connectorWakeTargetInstanceId: None,
    recipientInstanceId: Some("i1"), isStructuralContext: false, isControlPlaneCommand: false,
    hasBroadcast: false, hasExact: true, isScheduledAutomation: false,
    addressesRecipient: true, channelIntentIsContext: false, workTarget: None,
  }), "work")
  assert_eq(@domain_policies.agent_channel_message_delivery_intent({
    senderKind: "user", hasConnectorWakeTarget: false, connectorWakeTargetInstanceId: None,
    recipientInstanceId: Some("i1"), isStructuralContext: false, isControlPlaneCommand: false,
    hasBroadcast: false, hasExact: false, isScheduledAutomation: true,
    addressesRecipient: false, channelIntentIsContext: false, workTarget: None,
  }), "context")

  assert_eq(@domain_policies.agent_channel_message_requests_interrupt("user", "work"), true)
  assert_eq(@domain_policies.agent_channel_message_may_steer(true, false), true)
  assert_eq(@domain_policies.agent_edited_message_may_steer("user", false), true)
  assert_eq(@domain_policies.agent_edited_message_should_wake({
    senderKind: "user", hasConnectorWakeTarget: false,
    editedByKind: Some("agent"), editedByInstanceId: Some("i1"), recipientInstanceId: Some("i1"),
    isStructuralContext: false, isControlPlaneCommand: false, isScheduledAutomation: false,
    scopeHasBroadcast: false, scopeHasExact: false, scopeAddressesRecipient: false,
  }), false)
  assert_eq(@domain_policies.agent_edited_message_should_wake({
    senderKind: "user", hasConnectorWakeTarget: false,
    editedByKind: Some("user"), editedByInstanceId: None, recipientInstanceId: Some("i1"),
    isStructuralContext: false, isControlPlaneCommand: false, isScheduledAutomation: false,
    scopeHasBroadcast: false, scopeHasExact: false, scopeAddressesRecipient: false,
  }), true)

  // normalizeChannelMessageFields
  let nf = @domain_policies.normalize_channel_message_fields({
    channelId: Some(" ch1 "), messageId: Some(" m1 "), sentAt: Some(" 2026-01-01T00:00:00Z "),
    hasBody: true, bodyLength: 10, hasSequence: true, sequence: 1.0, hasFrom: true,
    position: Some("a0"), parentMessageId: None, afterMessageId: None, replyToMessageId: None,
    hasEntityVersion: true, entityVersion: 2.0, editedAt: Some("2026-01-01T00:01:00Z"),
    hasPreviousBody: true, previousBodySameAsBody: false, previousBodyLength: 5,
    hasEditStart: true, editStart: 4.0, movedAt: None, recalledAt: None, deletedAt: None,
  }).unwrap()
  assert_eq(nf.channelId, "ch1")
  assert_eq(nf.keepPreviousBody, true)
  assert_eq(nf.hasValidEditStart, true)
  assert_eq(nf.editStart, 4)
  assert_eq(@domain_policies.normalize_channel_message_fields({
    channelId: None, messageId: Some("m1"), sentAt: Some("t"),
    hasBody: true, bodyLength: 1, hasSequence: true, sequence: 1.0, hasFrom: true,
    position: None, parentMessageId: None, afterMessageId: None, replyToMessageId: None,
    hasEntityVersion: false, entityVersion: 0.0, editedAt: None,
    hasPreviousBody: false, previousBodySameAsBody: false, previousBodyLength: 0,
    hasEditStart: false, editStart: 0.0, movedAt: None, recalledAt: None, deletedAt: None,
  }) is None, true)
}

///|
test "shared_and_edge_branches: utf8, json escapes, iso timestamps, attachment_refs, x_article" {
  // 2-byte (é), 3-byte (中), 4-byte (🚀), control chars (\b \f \r \t \u0007 \u001b)
  let x_ctrl = @domain_policies.compile_x_article_markdown({
    title: "T",
    markdown: "A\u{0008}B\u{000C}C\u{0009}D\u{0007}E\u{001B}F\r\n\rhello *italic* and [**boldlink**](http://example.com/ok) [empty](http://) [sp](https://a b)\r\n\r\n```\nline\rwith\rcr\n```\n\nA | B\n--- | ---\n1 | 2\n\nA | B\n-- | --\n\n```bad lang!\nnot a fence\n\n![a](image:bad!key)\n![a](image:)\n![a](post:abc)\n![a](post:)\n![a](nocat)\n#   \n- \n1. \n",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: ["k1"], imageMediaIds: [""], mediaItems: [],
    hasDeclaredImageKeys: true, declaredImageKeys: ["k1"], declaredMediaKeys: [],
  })
  // External image line (`![a](image:bad!key)` etc.) triggers error; verify each rejection cleanly
  assert_eq(x_ctrl.error is Some(_), true)

  let x_ok = @domain_policies.compile_x_article_markdown({
    title: "Esc",
    markdown: "A\u{0008}B\u{000C}C\u{0009}D\u{0007}E\u{001B}F *it* [**bl**](http://example.com/a) [no](http://) [sp](https://a b) \\_ \\~ \\! \\# \\+ \\- \\. \\{ \\} \\[ \\] \\( \\) \\` \\\\\rNext line\r\n\r\nA | B\n--- | ---\n1 | 2\n\n| X | Y |\n| -- | --- |\n| 1 | 2 |\n\n```bad lang!\nplain\n\n![cap](image:k1)\n",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: ["k1"], imageMediaIds: [""], mediaItems: [],
    hasDeclaredImageKeys: false, declaredImageKeys: [], declaredMediaKeys: [],
  })
  assert_eq(x_ok.error, None)
  // Trigger paragraph stopping on table, divider, fence, latex, external image
  let x_stop = @domain_policies.compile_x_article_markdown({
    title: "Stop",
    markdown: "para1\n---\npara2\n$$\nx\n$$\npara3\n```js\na\n```\npara4\nA | B\n--- | ---\n1 | 2\n",
    hasCover: false, coverMediaId: "", coverMediaCategory: "",
    imageMediaKeys: [], imageMediaIds: [], mediaItems: [],
    hasDeclaredImageKeys: false, declaredImageKeys: [], declaredMediaKeys: [],
  })
  assert_eq(x_stop.error, None)

  // UTF-8 byte lengths (1, 2, 3, 4 bytes) via format_memory_organizer_tree
  let utf8_pages : FixedArray[@domain_policies.MbtMemoryTreePage] = [
    { pageId: "p1", parentPageId: None, title: "café 中文 🚀", accessMode: "open", canEdit: true, summary: Some("   ") },
    { pageId: "p2", parentPageId: Some("p1"), title: "🚀🎉🔥", accessMode: "open", canEdit: true, summary: Some("🚀" + repeat_s("中", 75)) },
  ]
  assert_eq(@domain_policies.format_memory_organizer_tree(utf8_pages, 500, 10).length() > 0, true)
  assert_eq(@domain_policies.format_memory_organizer_tree(utf8_pages, 20, 1).length() > 0, true)

  // ISO timestamp error branches via flow_activity_window
  let iso_bad = @domain_policies.flow_activity_window(
    [
      "2026/08/03",
      "2026-13-01",
      "2026-04-31",
      "2025-02-29",
      "2026-08-03X09:00",
      "2026-08-03T09",
      "2026-08-03T25:00",
      "2026-08-03T09:00:6",
      "2026-08-03T09:00:61",
      "2026-08-03T09:00:00.Z",
      "2026-08-03T09:00:00.1Z",
      "2026-08-03T09:00:00.12Z",
      "2026-08-03T09:00:00Zx",
      "2026-08-03T09:00:00+25:00",
      "2026-08-03T09:00:00+02",
      "2026-08-03T09:00:00?",
      "2026-04-15T12:00:00",
    ],
    [],
  )
  assert_eq(iso_bad.firstActivityAtMs > 0.0, true)

  // Attachment refs extra edge cases: non-digit canonical, fence close with trailing text, multi-queue reconcile, remap len mismatch
  assert_eq(@domain_policies.has_new_unresolved_attachment_ref("", "![a](attachment:12a)"), true)
  assert_eq(@domain_policies.has_new_unresolved_attachment_ref("", "![a](attachment:)"), false)
  assert_eq(@domain_policies.has_new_unresolved_attachment_ref("", "```\n```notclose\n![a](attachment:u1)\n```\n"), false)
  assert_eq(@domain_policies.has_new_unresolved_attachment_ref("", "![a\\\r](attachment:u1)"), false)
  assert_eq(
    @domain_policies.reconcile_unresolved_attachment_refs(
      "",
      "![x](attachment:u2) ![a](attachment:u1)",
      "![a](attachment:u9) ![a](attachment:1) ![y](attachment:2)",
    ),
    "![x](attachment:2) ![a](attachment:1)",
  )
  assert_eq(@domain_policies.remap_attachment_slot_refs("![a](attachment:1) ![b](attachment:99)", [1, 2], [2], 0, 38), "![a](attachment:2) ![b](attachment:99)")
}

///|
test "github_fact_and_subscription_edge_branches" {
  // Commit group sha extra cases
  assert_eq(@domain_policies.commit_group_sha_for_workflow_run(Some("123456g"), None, None, None, Some("push"), false), None)
  assert_eq(@domain_policies.commit_group_sha_for_workflow_run(Some("1234567"), Some("v1.2.bad"), Some("main"), Some("nope"), Some("workflow_dispatch"), false), None)
  assert_eq(@domain_policies.commit_group_sha_for_workflow_run(Some("1234567"), Some("rel-v1.2.3"), Some("main"), None, Some("workflow_dispatch"), false), Some("1234567"))

  // PR transitions: earliestIsoTimestamp all branches, >20 pending reviews cap, upsert match by threadId & actor, dismiss by actor, resolve by rootCommentId, unresolve with threadId & without ids, duplicate release label
  let p_ci_a = @domain_policies.prepare_pr_status_transition(
    Some("{\"state\":\"open\",\"latestCi\":{\"sha\":\"abcdef1\",\"state\":\"running\",\"startedAt\":\"2026-08-03T08:00:00Z\"}}"),
    "{\"kind\":\"ci_running\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"sha\":\"abcdef1\",\"startedAt\":\"2026-08-03T09:00:00Z\"}",
  )
  assert_eq(p_ci_a.sha, "abcdef1")
  let p_ci_b = @domain_policies.prepare_pr_status_transition(
    Some("{\"state\":\"open\",\"latestCi\":{\"sha\":\"abcdef1\",\"state\":\"running\",\"startedAt\":\"2026-08-03T08:00:00Z\"}}"),
    "{\"kind\":\"ci_running\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"sha\":\"abcdef1\"}",
  )
  assert_eq(p_ci_b.sha, "abcdef1")
  let p_ci_c = @domain_policies.prepare_pr_status_transition(
    None,
    "{\"kind\":\"ci_running\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"sha\":\"abcdef1\"}",
  )
  assert_eq(p_ci_c.sha, "abcdef1")
  let p_ci_s = @domain_policies.prepare_pr_status_transition(
    Some("{\"state\":\"ci_running\",\"latestCi\":{\"sha\":\"abcdef1\",\"state\":\"running\",\"startedAt\":\"2026-08-03T08:00:00Z\"},\"lastAlertedCiSha\":\"abcdef1\"}"),
    "{\"kind\":\"ci_settled\",\"repository\":\"o/r\",\"number\":1,\"url\":\"https://gh/1\",\"sha\":\"abcdef1\",\"verdict\":\"failed\",\"failed\":[{\"n\":1},{\"n\":2},{\"n\":3},{\"n\":4},{\"n\":5},{\"n\":6},{\"n\":7},{\"n\":8},{\"n\":9},{\"n\":10},{\"n\":11}]}",
  )
  assert_eq(p_ci_s.sameSha, true)

  // Upsert >20 pending reviews + update existing by actor & threadId + resolve by rootCommentId + dismiss by actor
  let mut cur_fact : String? = None
  for i = 0; i < 22; i = i + 1 {
    let p = @domain_policies.prepare_pr_status_transition(
      cur_fact,
      "{\"kind\":\"review_comment_opened\",\"repository\":\"o/r\",\"number\":1,\"url\":\"u\",\"actor\":\"u" + i.to_string() + "\",\"commentId\":" + (i + 1).to_string() + ",\"summary\":\"\",\"reviewId\":1}",
    )
    cur_fact = Some(@domain_policies.finalize_pr_status_transition(p.draftFactJson, "", true, p.pendingCount, None, false, ""))
  }
  // Update existing comment by commentId & resolve by rootCommentId
  let p_upd = @domain_policies.prepare_pr_status_transition(
    cur_fact,
    "{\"kind\":\"review_comment_opened\",\"repository\":\"o/r\",\"number\":1,\"url\":\"u\",\"actor\":\"u20\",\"commentId\":21,\"summary\":\"edited\"}",
  )
  assert_eq(p_upd.pendingCount, 20)
  let p_res_rc = @domain_policies.prepare_pr_status_transition(
    cur_fact,
    "{\"kind\":\"review_thread_resolved\",\"repository\":\"o/r\",\"number\":1,\"url\":\"u\",\"rootCommentId\":21}",
  )
  assert_eq(p_res_rc.pendingCount, 19)
  // Unresolve with threadId and without threadId/rootCommentId
  let p_unr1 = @domain_policies.prepare_pr_status_transition(
    cur_fact,
    "{\"kind\":\"review_thread_unresolved\",\"repository\":\"o/r\",\"number\":1,\"url\":\"u\",\"actor\":\"bob\",\"summary\":\"s\",\"threadId\":\"t99\"}",
  )
  let f_unr1 = @domain_policies.finalize_pr_status_transition(p_unr1.draftFactJson, "", true, p_unr1.pendingCount, None, false, "")
  let p_unr2 = @domain_policies.prepare_pr_status_transition(
    Some(f_unr1),
    "{\"kind\":\"review_thread_unresolved\",\"repository\":\"o/r\",\"number\":1,\"url\":\"u\",\"actor\":\"bob\",\"summary\":\"s2\"}",
  )
  assert_eq(p_unr2.pendingCount, 20)
  // Dismiss by actor (no reviewId) & approve clearing actor's items
  let p_cr1 = @domain_policies.prepare_pr_status_transition(
    None,
    "{\"kind\":\"review_changes_requested\",\"repository\":\"o/r\",\"number\":1,\"url\":\"u\",\"actor\":\"Alice\",\"summary\":\"\"}",
  )
  let f_cr1 = @domain_policies.finalize_pr_status_transition(p_cr1.draftFactJson, "", true, p_cr1.pendingCount, Some("changes_requested"), false, "")
  let p_cr2 = @domain_policies.prepare_pr_status_transition(
    Some(f_cr1),
    "{\"kind\":\"review_changes_requested\",\"repository\":\"o/r\",\"number\":1,\"url\":\"u\",\"actor\":\"alice\",\"summary\":\"again\"}",
  )
  assert_eq(p_cr2.pendingCount, 1)
  let p_dis_a = @domain_policies.prepare_pr_status_transition(
    Some(f_cr1),
    "{\"kind\":\"review_dismissed\",\"repository\":\"o/r\",\"number\":1,\"url\":\"u\",\"actor\":\"alice\"}",
  )
  assert_eq(p_dis_a.pendingCount, 0)
  let p_app_a = @domain_policies.prepare_pr_status_transition(
    Some(f_cr1),
    "{\"kind\":\"review_approved\",\"repository\":\"o/r\",\"number\":1,\"url\":\"u\",\"actor\":\"bob\"}",
  )
  assert_eq(p_app_a.pendingCount, 1)
  // Duplicate release label
  let p_rel_dup = @domain_policies.prepare_pr_status_transition(
    Some("{\"state\":\"released\",\"releaseLabel\":\"v1.0\"}"),
    "{\"kind\":\"released\",\"repository\":\"o/r\",\"number\":1,\"url\":\"u\",\"releaseLabel\":\"v1.0\"}",
  )
  assert_eq(p_rel_dup.kind, "released")
  // Workflow running + invalid startedAt fallback
  let w_run = @domain_policies.prepare_workflow_run_group_transition(
    Some("{\"kind\":\"group\",\"repository\":\"o/r\",\"state\":\"running\",\"runs\":[{\"runId\":1,\"name\":\"CI\",\"url\":\"u\",\"status\":\"running\",\"startedAt\":\"2026-08-03T09:00:00Z\"}]}"),
    "{\"repository\":\"o/r\",\"run\":{\"runId\":1,\"name\":\"CI\",\"url\":\"u\",\"status\":\"running\",\"startedAt\":\"not-a-date\"}}",
  )
  assert_eq(w_run.runningCount, 1)

  // github_subscription_domain extra branches
  let _ = @domain_policies.github_subscription_selection_from_command("x@github:subscribe:o/r @github:subscribe:o/r. issues")
  let _ = @domain_policies.github_subscription_selection_from_command("no match here")
  let _ = @domain_policies.github_subscription_selection_from_command("@github:subscribe:o/r except: except:-bad except:a_b")
  let _ = @domain_policies.github_issue_unsubscribe_features_from_command("x@github:unsubscribe:o/r:1 @github:unsubscribe:o/r:0 @github:unsubscribe:o/r:1a")
  let _ = @domain_policies.github_issue_unsubscribe_features_from_command("https://github.com/o/r/other/1 https://github.com/o/r/issues/0")
  assert_eq(@domain_policies.github_delivery_excepted("not json", ["alice"]), false)
  assert_eq(@domain_policies.github_delivery_excepted("[1,2]", ["alice"]), false)
  assert_eq(@domain_policies.github_delivery_excepted("{}", ["alice"]), false)

  let url = "https://github.com/org/repo"
  assert_eq(@domain_policies.github_repository_webhook_event_spec("code_scanning_alert", "{\"action\":\"created\",\"alert\":{\"number\":1}}", "org", "repo", url).unwrap().factRank, 10)
  assert_eq(@domain_policies.github_repository_webhook_event_spec("code_scanning_alert", "{\"action\":\"reopened\",\"alert\":{\"number\":1}}", "org", "repo", url).unwrap().factRank, 20)
  assert_eq(@domain_policies.github_repository_webhook_event_spec("code_scanning_alert", "{\"action\":\"ignored\",\"alert\":{\"number\":1}}", "org", "repo", url) is None, true)
  for act in ["created", "prereleased", "edited", "unpublished", "deleted", "other"] {
    let _ = @domain_policies.github_repository_webhook_event_spec("release", "{\"action\":\"" + act + "\",\"release\":{\"tag_name\":\"untagged-1\",\"name\":\"R\"}}", "org", "repo", url)
  }
  let _ = @domain_policies.github_repository_webhook_event_spec("release", "{\"action\":\"published\",\"release\":{\"tag_name\":\"v2.0\"}}", "org", "repo", url)
  let _ = @domain_policies.github_repository_webhook_event_spec("push", "{\"ref\":\"refs/tags/v1\",\"size\":1,\"commits\":[{\"sha\":\"12345678\",\"message\":\"init\"}]}", "org", "repo", url)
  let _ = @domain_policies.github_repository_webhook_event_spec("push", "{\"commits\":[]}", "org", "repo", url)
  let _ = @domain_policies.github_repository_webhook_event_spec("pull_request", "{\"action\":\"opened\",\"pull_request\":{\"title\":\"PR\"},\"sender\":{\"login\":\"a\"}}", "org", "repo", url)
  let _ = @domain_policies.github_repository_webhook_event_spec("check_run", "{\"check_run\":{\"id\":1,\"name\":\"lint\",\"status\":\"queued\"}}", "org", "repo", url)
  let _ = @domain_policies.github_repository_webhook_event_spec("check_suite", "{\"check_suite\":{\"id\":2,\"status\":\"unknown\"}}", "org", "repo", url)
  let _ = @domain_policies.github_repository_webhook_event_spec("deployment", "{\"deployment\":{\"id\":3,\"state\":\"pending\"}}", "org", "repo", url)
  let _ = @domain_policies.github_repository_webhook_event_spec("status", "{\"context\":\"ci\",\"state\":\"success\"}", "org", "repo", url)
}

///|
test "memory_organizer_trace_and_frame_edge_branches" {
  // memory_organizer_policy extra branches
  let r_neg = @domain_policies.build_memory_organizer_request_id("ch", "sp", -5.0, 0.0 / 0.0, Some("pg"), Some("ABCDEF1234567890"), "11112222-3333-4444-5555-666677778888", false)
  assert_eq(@domain_policies.memory_organizer_request(r_neg).unwrap().nonce, "abcdef123456")
  assert_eq(@domain_policies.memory_organizer_request("memory-organizer:a:b:1:r2") is None, true)
  assert_eq(@domain_policies.memory_organizer_request("memory-organizer:a:b:1x:r2:12345678") is None, true)
  assert_eq(@domain_policies.memory_organizer_request("memory-organizer:a:b:1:r2:short") is None, true)
  assert_eq(@domain_policies.memory_organizer_request("memory-organizer:a:b:1:r2:ZZZZZZZZ") is None, true)
  assert_eq(@domain_policies.memory_organizer_request("memory-organizer:a:b:1:r2:p:pg:short") is None, true)
  assert_eq(@domain_policies.extract_json_object_string("{bad json}") is None, true)
  assert_eq(@domain_policies.prepare_memory_organizer_answer("nope") is None, true)
  assert_eq(@domain_policies.prepare_memory_organizer_reconcile_answer("nope") is None, true)
  // Bigram similarity >= 0.6 without containment
  let linked_sim : FixedArray[@domain_policies.MbtMemoryLinkedPage] = [
    { pageId: "ls1", title: "abcde", hasHeadRevision: false, headRevision: 0, updatedAt: None, readOnly: false },
  ]
  let cr_sim = @domain_policies.prepare_memory_organizer_create(None, None, "abcdx", [], linked_sim, false, 0.0)
  assert_eq(cr_sim.duplicatePageId, Some("ls1"))
  // Deep tree > 8 levels
  let deep_pages : Array[@domain_policies.MbtMemoryTreePage] = []
  for i = 0; i < 11; i = i + 1 {
    deep_pages.push({
      pageId: "d" + i.to_string(),
      parentPageId: if i == 0 { None } else { Some("d" + (i - 1).to_string()) },
      title: "Level " + i.to_string(),
      accessMode: "open",
      canEdit: true,
      summary: None,
    })
  }
  assert_eq(@domain_policies.format_memory_organizer_tree(FixedArray::from_array(deep_pages), 5000, 100).length() > 0, true)
  // Preamble block + budget break in format_page_for_reconcile
  let long_sec = repeat_s("word ", 600)
  let big_body = "preamble\n\n## A\n" + long_sec + "\n\n## B\n" + long_sec + "\n\n## C\n" + long_sec
  let big_out : FixedArray[@domain_policies.MbtReconcileOutlineItem] = [
    { id: "", depth: 0, title: "", chars: 8 },
    { id: "a", depth: 2, title: "A", chars: 3000 },
    { id: "b", depth: 2, title: "B", chars: 3000 },
    { id: "c", depth: 2, title: "C", chars: 3000 },
  ]
  let big_blk : FixedArray[@domain_policies.MbtReconcileBlockItem] = [
    { id: "", depth: 0, title: "", start: 0, end: 8, childIds: [] },
    { id: "a", depth: 2, title: "A", start: 10, end: 3015, childIds: [] },
    { id: "b", depth: 2, title: "B", start: 3017, end: 6022, childIds: [] },
    { id: "c", depth: 2, title: "C", start: 6024, end: big_body.length(), childIds: [] },
  ]
  assert_eq(@domain_policies.format_page_for_reconcile("pg", "T", "open", big_body, big_out, big_blk, 2200).length() > 0, true)
  assert_eq(@domain_policies.remove_page_section_slice("## A\nbody", 0, 9, 2), None)
  assert_eq(@domain_policies.remove_page_section_slice("# T\n\n## A\nbody", 5, 14, 2), Some("# T\n"))
  assert_eq(@domain_policies.append_h2_memory_section("", "## Only"), Some("## Only\n"))
  assert_eq(@domain_policies.append_h2_memory_section("# T", "##   "), None)

  // agent_host_trace extra branches
  assert_eq(@domain_policies.parse_agent_host_trace_legacy_cursor("|id") is None, true)
  assert_eq(@domain_policies.parse_agent_host_trace_legacy_cursor("ts|") is None, true)
  let ec : FixedArray[@domain_policies.MbtTraceCandidateInput] = []
  let base_req : @domain_policies.MbtTraceSanitizeInput = {
    instanceIdMatches: true, maxEventsValid: true, maxEvents: 10, availability: "available",
    complete: false, rawEventCount: 0, pagingHost: true, hasHostNextCursor: false,
    hostNextCursorValid: true, hostNextCursor: "", receivedOrder: false,
    hasSince: false, hasSinceOrder: false, sinceOrderStreamId: "", sinceOrderSequence: 0, sinceEpochNsStr: "",
    hasBefore: false, hasBeforeOrder: false, beforeOrderStreamId: "", beforeOrderSequence: 0, beforeEpochNsStr: "", beforeId: "",
    allowedChannelIds: ["ch1"], deferChannelAuthorization: false, candidates: ec,
  }
  assert_eq(@domain_policies.sanitize_agent_host_trace_history({ ..base_req, hasSince: true }).valid, false)
  assert_eq(@domain_policies.sanitize_agent_host_trace_history({ ..base_req, hasBefore: true }).valid, false)
  assert_eq(@domain_policies.sanitize_agent_host_trace_history({ ..base_req, availability: "expired", complete: true }).valid, false)
  assert_eq(@domain_policies.sanitize_agent_host_trace_history({ ..base_req, hasHostNextCursor: true, hostNextCursorValid: false }).valid, false)
  assert_eq(@domain_policies.sanitize_agent_host_trace_history({ ..base_req, rawEventCount: 501 }).valid, false)
  // Negative & equal timestamp tie-breaking + byte truncation after 1st event + non-llm_trace filter + before >= skip + since < skip
  let c_tie : FixedArray[@domain_policies.MbtTraceCandidateInput] = [
    { index: 0, id: "a", timestamp: "t", epochNsStr: "-10", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: false, hasValidTraceOrder: false, traceOrderStreamId: "", traceOrderSequence: 0, encodedBytes: 500000 },
    { index: 1, id: "b", timestamp: "t", epochNsStr: "100", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: false, hasValidTraceOrder: false, traceOrderStreamId: "", traceOrderSequence: 0, encodedBytes: 500000 },
    { index: 2, id: "c", timestamp: "t", epochNsStr: "100", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: false, hasValidTraceOrder: false, traceOrderStreamId: "", traceOrderSequence: 0, encodedBytes: 500000 },
    { index: 3, id: "d", timestamp: "t", epochNsStr: "1000", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: false, hasValidTraceOrder: false, traceOrderStreamId: "", traceOrderSequence: 0, encodedBytes: 100 },
    { index: 4, id: "e", timestamp: "t", epochNsStr: "-200", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: false, hasValidTraceOrder: false, traceOrderStreamId: "", traceOrderSequence: 0, encodedBytes: 100 },
    { index: 5, id: "f", timestamp: "t", epochNsStr: "50", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: false, hasTraceOrderField: false, hasValidTraceOrder: false, traceOrderStreamId: "", traceOrderSequence: 0, encodedBytes: 100 },
  ]
  let r_tie = @domain_policies.sanitize_agent_host_trace_history({
    ..base_req, rawEventCount: 6, maxEvents: 600,
    hasSince: true, sinceEpochNsStr: "-50",
    hasBefore: true, beforeEpochNsStr: "500", beforeId: "z",
    candidates: c_tie,
  })
  assert_eq(r_tie.valid, true)
  assert_eq(r_tie.selectedIndices, [2])
  // Ordered error cases: invalid traceOrder, wrong streamId on since/before, non-monotonic, hasSinceOrder with empty ordered
  assert_eq(@domain_policies.sanitize_agent_host_trace_history({
    ..base_req, receivedOrder: true, rawEventCount: 1,
    candidates: [{ index: 0, id: "e1", timestamp: "t", epochNsStr: "10", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: true, hasValidTraceOrder: false, traceOrderStreamId: "", traceOrderSequence: 0, encodedBytes: 10 }],
  }).valid, false)
  assert_eq(@domain_policies.sanitize_agent_host_trace_history({
    ..base_req, receivedOrder: true, hasSince: true, hasSinceOrder: true, sinceOrderStreamId: "s1", sinceOrderSequence: 5, rawEventCount: 1,
    candidates: [{ index: 0, id: "e1", timestamp: "t", epochNsStr: "10", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: true, hasValidTraceOrder: true, traceOrderStreamId: "s1", traceOrderSequence: 2, encodedBytes: 10 }],
  }).valid, false)
  assert_eq(@domain_policies.sanitize_agent_host_trace_history({
    ..base_req, receivedOrder: true, hasBefore: true, hasBeforeOrder: true, beforeOrderStreamId: "s1", beforeOrderSequence: 5, rawEventCount: 1,
    candidates: [{ index: 0, id: "e1", timestamp: "t", epochNsStr: "10", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: true, hasValidTraceOrder: true, traceOrderStreamId: "s2", traceOrderSequence: 2, encodedBytes: 10 }],
  }).valid, false)
  assert_eq(@domain_policies.sanitize_agent_host_trace_history({
    ..base_req, receivedOrder: true, rawEventCount: 2,
    candidates: [
      { index: 0, id: "e1", timestamp: "t", epochNsStr: "10", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: true, hasValidTraceOrder: true, traceOrderStreamId: "s1", traceOrderSequence: 2, encodedBytes: 10 },
      { index: 1, id: "e2", timestamp: "t", epochNsStr: "20", channelId: "ch1", eventType: "event_published", isLlmTraceWithPayload: true, hasTraceOrderField: true, hasValidTraceOrder: true, traceOrderStreamId: "s1", traceOrderSequence: 3, encodedBytes: 10 },
    ],
  }).valid, false)
  assert_eq(@domain_policies.sanitize_agent_host_trace_history({
    ..base_req, receivedOrder: true, hasSince: true, hasSinceOrder: true, sinceOrderStreamId: "s1", sinceOrderSequence: 1,
  }).valid, false)

  // channel_message_frame extra branches
  let dwt_ok : @domain_policies.MbtDefaultWorkTargetInput = {
    hasContainerKind: false, containerKind: "", senderKind: "user",
    messageKind: "xmatrix.message.text", isQuietWithVoiceHandoff: false,
    messageId: "m1", isAgentContext: false, hasConnectorResultVisibility: false,
    isScheduledAutomation: false, hasCrossChannelReplyRelay: false,
    hasConnectorWakeTarget: false, hasAutoLaunch: false, hasStopCommand: false,
    hasInterruptCommand: false, hasControlCommands: false, hasGoalCommands: false,
    isOnlyCollaboratorDecl: false, hasBlockRevisionCommand: false,
    hasHandoffOrReborn: false, hasBroadcast: false, hasExact: false,
    hasHarnessCapability: false,
  }
  assert_eq(@domain_policies.should_resolve_default_work_target({ ..dwt_ok, senderKind: "app" }), false)
  assert_eq(@domain_policies.should_resolve_default_work_target({ ..dwt_ok, messageKind: "other" }), false)
  assert_eq(@domain_policies.should_resolve_default_work_target({ ..dwt_ok, messageId: "thread-root:1" }), false)
  assert_eq(@domain_policies.should_resolve_default_work_target({ ..dwt_ok, isAgentContext: true }), false)
  assert_eq(@domain_policies.should_resolve_default_work_target({ ..dwt_ok, hasBroadcast: true }), false)

  let di_base : @domain_policies.MbtAgentDeliveryIntentInput = {
    senderKind: "user", hasConnectorWakeTarget: false, connectorWakeTargetInstanceId: None,
    recipientInstanceId: Some("i1"), isStructuralContext: false, isControlPlaneCommand: false,
    hasBroadcast: false, hasExact: false, isScheduledAutomation: false,
    addressesRecipient: false, channelIntentIsContext: false, workTarget: None,
  }
  assert_eq(@domain_policies.agent_channel_message_delivery_intent({ ..di_base, senderKind: "app", hasConnectorWakeTarget: true, connectorWakeTargetInstanceId: None }), "work")
  assert_eq(@domain_policies.agent_channel_message_delivery_intent({ ..di_base, senderKind: "app", hasConnectorWakeTarget: true, connectorWakeTargetInstanceId: Some("") }), "work")
  assert_eq(@domain_policies.agent_channel_message_delivery_intent({ ..di_base, senderKind: "app", hasConnectorWakeTarget: true, connectorWakeTargetInstanceId: Some("i2") }), "context")
  assert_eq(@domain_policies.agent_channel_message_delivery_intent({ ..di_base, senderKind: "app", hasConnectorWakeTarget: true, connectorWakeTargetInstanceId: Some("i2"), recipientInstanceId: None }), "context")
  assert_eq(@domain_policies.agent_channel_message_delivery_intent({ ..di_base, isStructuralContext: true }), "context")
  assert_eq(@domain_policies.agent_channel_message_delivery_intent({ ..di_base, channelIntentIsContext: true }), "context")
  assert_eq(@domain_policies.agent_channel_message_delivery_intent({ ..di_base, workTarget: Some("i1") }), "work")
  assert_eq(@domain_policies.agent_channel_message_delivery_intent({ ..di_base, workTarget: Some("i1"), recipientInstanceId: None }), "context")
  assert_eq(@domain_policies.agent_channel_message_delivery_intent(di_base), "work")

  let ew_base : @domain_policies.MbtEditedWakeInput = {
    senderKind: "user", hasConnectorWakeTarget: false,
    editedByKind: None, editedByInstanceId: None, recipientInstanceId: Some("i1"),
    isStructuralContext: false, isControlPlaneCommand: false, isScheduledAutomation: false,
    scopeHasBroadcast: false, scopeHasExact: false, scopeAddressesRecipient: false,
  }
  assert_eq(@domain_policies.agent_edited_message_should_wake({ ..ew_base, senderKind: "app" }), false)
  assert_eq(@domain_policies.agent_edited_message_should_wake({ ..ew_base, isStructuralContext: true }), false)
  assert_eq(@domain_policies.agent_edited_message_should_wake({ ..ew_base, scopeHasBroadcast: true }), true)
  assert_eq(@domain_policies.agent_edited_message_should_wake({ ..ew_base, scopeHasExact: true, scopeAddressesRecipient: false }), false)
  assert_eq(@domain_policies.agent_edited_message_should_wake({ ..ew_base, isScheduledAutomation: true, scopeAddressesRecipient: true }), true)

  let nf_base : @domain_policies.MbtChannelMessageFieldsInput = {
    channelId: Some("ch1"), messageId: Some("m1"), sentAt: Some("t"),
    hasBody: true, bodyLength: 10, hasSequence: true, sequence: 1.0, hasFrom: true,
    position: None, parentMessageId: None, afterMessageId: None, replyToMessageId: None,
    hasEntityVersion: false, entityVersion: 0.0, editedAt: None,
    hasPreviousBody: false, previousBodySameAsBody: false, previousBodyLength: 0,
    hasEditStart: false, editStart: 0.0, movedAt: None, recalledAt: None, deletedAt: None,
  }
  assert_eq(@domain_policies.normalize_channel_message_fields({ ..nf_base, messageId: None }) is None, true)
  assert_eq(@domain_policies.normalize_channel_message_fields({ ..nf_base, sentAt: None }) is None, true)
  assert_eq(@domain_policies.normalize_channel_message_fields({ ..nf_base, sequence: 0.0 }) is None, true)
  assert_eq(@domain_policies.normalize_channel_message_fields(nf_base).unwrap().hasEntityVersion, false)
}

///|
test "github PR event payload extraction and review summaries" {
  assert_eq(
    @domain_policies.github_webhook_issue_numbers_json(
      "pull_request",
      "{\"pull_request\":{\"number\":7}}",
    ),
    "[7]",
  )
  assert_eq(
    @domain_policies.github_webhook_issue_numbers_json(
      "check_suite",
      "{\"check_suite\":{\"pull_requests\":[{\"number\":7},{\"number\":8},{\"number\":7},{\"number\":\"x\"}]}}",
    ),
    "[7,8]",
  )
  assert_eq(
    @domain_policies.github_webhook_issue_numbers_json("check_suite", "{\"check_suite\":{}}"),
    "[]",
  )
  assert_true(@domain_policies.github_pull_request_closed("pull_request", "closed"))
  assert_false(@domain_policies.github_pull_request_closed("pull_request", "opened"))
  assert_eq(
    @domain_policies.github_settled_check_suite_sha(
      "check_suite",
      "{\"action\":\"completed\",\"check_suite\":{\"head_sha\":\" abc \"}}",
    ),
    Some("abc"),
  )
  assert_eq(
    @domain_policies.github_pull_request_running_ci_sha(
      "pull_request",
      "{\"action\":\"synchronize\",\"pull_request\":{\"head\":{\"sha\":\"def\"}}}",
    ),
    Some("def"),
  )
  assert_eq(
    @domain_policies.github_pull_request_running_ci_started_at(
      "check_suite",
      "{\"action\":\"requested\",\"check_suite\":{\"created_at\":\"t1\",\"updated_at\":\"t2\"}}",
    ),
    Some("t1"),
  )
  assert_true(
    @domain_policies.github_pull_request_event_by_author(
      "issue_comment",
      "{\"issue\":{\"user\":{\"login\":\"Opener\"}},\"sender\":{\"login\":\"opener\"}}",
    ),
  )
  assert_eq(@domain_policies.summarize_review_text("## **Handle** empty.\nmore", "fallback"), "Handle empty.")
  assert_eq(@domain_policies.summarize_review_text("   \n", "fallback"), "fallback")
}

///|
test "github PR event message formatting" {
  let payload = "{\"action\":\"closed\",\"pull_request\":{\"number\":7,\"title\":\"Fix it\",\"merged\":true,\"user\":{\"login\":\"opener\"},\"html_url\":\"https://github.com/acme/app/pull/7\"},\"sender\":{\"login\":\"xmatrix-connector[bot]\"}}"
  let raw = @domain_policies.github_pull_request_event_message_json(
    "pull_request", payload, "acme", "app", "https://github.com/acme/app", 7, "null",
  )
  assert_eq(
    raw,
    "{\"body\":\"Merged [acme/app#7](https://github.com/acme/app/pull/7): Fix it\",\"fact\":{\"repository\":\"acme/app\",\"number\":7,\"url\":\"https://github.com/acme/app/pull/7\",\"event\":\"merged\",\"title\":\"Fix it\"}}",
  )
  assert_eq(
    @domain_policies.github_pull_request_event_message_json(
      "pull_request", payload, "acme", "app", "https://github.com/acme/app", 7, "null",
    ),
    raw,
  )
  assert_eq(
    @domain_policies.github_pull_request_event_message_json(
      "issue_comment",
      "{\"action\":\"created\",\"issue\":{\"user\":{\"login\":\"opener\"}},\"comment\":{\"body\":\"Why?\",\"user\":{\"login\":\"yiming\"}},\"sender\":{\"login\":\"yiming\"}}",
      "acme", "app", "https://github.com/acme/app", 7, "null",
    ).contains("\"event\":\"commented\""),
    true,
  )
  assert_eq(
    @domain_policies.github_pull_request_event_message_json(
      "check_suite",
      "{\"action\":\"completed\",\"check_suite\":{\"head_sha\":\"abcdef1234567\"}}",
      "acme", "app", "https://github.com/acme/app", 7,
      "{\"state\":\"passed\",\"failed\":[]}",
    ),
    "{\"body\":\"CI passed on [acme/app#7](https://github.com/acme/app/pull/7) at abcdef1.\",\"fact\":{\"repository\":\"acme/app\",\"number\":7,\"url\":\"https://github.com/acme/app/pull/7\",\"event\":\"ci_passed\",\"sha\":\"abcdef1\"}}",
  )
  assert_eq(
    @domain_policies.github_pull_request_event_message_json(
      "pull_request", payload, "acme", "app", "https://github.com/acme/app", 7,
      "null",
    ).length() > 0,
    true,
  )
}
