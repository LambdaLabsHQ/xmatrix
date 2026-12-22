///| Blackbox tests (Part 3): norn_trace_lines, public_page, xmatrix_proxy_routes.

///|
test "norn_trace_lines covers HTML splitting, line rows, offsets, inline summary, header stamps, and card matching" {
  let html = "<span class=\"a\">x\n<span class=\"b\">y</span>\nz</span><br/><!-- c --><unclosed"
  let split = @lib_core.split_highlighted_html_lines(html)
  assert_eq(split.length(), 3)
  assert_eq(split[0], "<span class=\"a\">x</span>")
  assert_eq(split[1], "<span class=\"a\"><span class=\"b\">y</span></span>")

  let rows = @lib_core.build_traced_line_rows(
    "l1\r\nl2\r\nl3",
    Some("<span>l1</span>\n<span>l2</span>"),
    [
      { startLine: 1, endLine: 2, anchorLine: 1, status: "done" },
      { startLine: 1, endLine: 1, anchorLine: 1, status: "failed" },
      { startLine: 2, endLine: 3, anchorLine: 2, status: "skipped" },
      { startLine: 3, endLine: 3, anchorLine: 3, status: "unreached" },
    ],
  )
  assert_eq(rows.length(), 3)
  assert_eq(rows[0].spanStatus, Some("failed"))
  assert_eq(rows[2].highlightedHtml, Some(""))

  assert_true(@lib_core.line_range_offsets("a\nb", 0, 1) is None)
  assert_true(@lib_core.line_range_offsets("a\nb", 5, 5) is None)
  let off = @lib_core.line_range_offsets("abc\ndef", 1, 9).unwrap()
  assert_eq(off.from, 0)
  assert_eq(off.to, 7)
  assert_eq(off.anchorEnd, 3)

  let base_e : @lib_core.MbtInlineTraceEntryInput = {
    kind: "binding",
    status: "done",
    hasRequest: false,
    hasHits: false,
    hits: 0,
    shape: "",
    note: "",
    isPrivate: false,
    hasInlineText: false,
    inlineText: "",
    hasPreview: false,
    previewKind: "",
  }
  let eff_req : @lib_core.MbtInlineTraceRequestInput = {
    holder: "@App",
    reply: "reply text",
    outcome: "answered",
    hasDurationMs: true,
    durationMs: 1200.0,
    hasEffect: true,
    effectMethod: "GET",
    effectTarget: "/sites",
    effectAction: "api_read",
    effectShape: "list<2>",
    effectPrivate: true,
    effectAppName: "GSC",
  }
  let human_req : @lib_core.MbtInlineTraceRequestInput = {
    ..eff_req,
    hasEffect: false,
    holder: "@Daniel",
    reply: "  Long   reply   " + "x".repeat(60),
  }
  // Loop (rounds=1, rounds=0, active vs waiting)
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, kind: "loop", status: "active", hasHits: true, hits: 1 }, None).unwrap().primary, "1 round · active")
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, kind: "loop", status: "waiting" }, Some(human_req)).unwrap().primary, "loop · waiting")
  // Effect request: done, waiting, failed (with entry.note, reply, outcome, default)
  let s_eff_wait = @lib_core.format_inline_trace_summary({ ..base_e, status: "waiting", hasHits: true, hits: 3 }, Some({ ..eff_req, effectMethod: "", effectTarget: "" })).unwrap()
  assert_eq(s_eff_wait.primary, "api_read")
  assert_eq(s_eff_wait.note, Some("running…"))
  assert_eq(s_eff_wait.hits, 3)
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, status: "failed", note: "err" }, Some(eff_req)).unwrap().note, Some("err"))
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, status: "failed" }, Some(eff_req)).unwrap().note, Some("reply text"))
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, status: "failed" }, Some({ ..eff_req, reply: "" })).unwrap().note, Some("answered"))
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, status: "failed" }, Some({ ..eff_req, reply: "", outcome: "" })).unwrap().note, Some("failed"))
  // Human request: waiting, failed variants, answered with long reply, answered without reply
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, status: "waiting" }, Some({ ..human_req, holder: "Plain" })).unwrap().primary, "@Plain")
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, status: "failed", note: "n" }, Some(human_req)).unwrap().note, Some("n"))
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, status: "failed" }, Some(human_req)).unwrap().note, Some(human_req.reply))
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, status: "failed" }, Some({ ..human_req, reply: "" })).unwrap().note, Some("answered"))
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, status: "failed" }, Some({ ..human_req, reply: "", outcome: "" })).unwrap().note, Some("failed"))
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, status: "done" }, Some(human_req)).unwrap().note.unwrap().length(), 60)
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, status: "done" }, Some({ ..human_req, reply: "" })).unwrap().note, Some("answered"))
  // Non-request branches: failed, waiting, return, private shape, inlineText, shape, silent null
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, status: "failed", note: "boom" }, None).unwrap().primary, "boom")
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, status: "waiting" }, None).unwrap().primary, "waiting…")
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, kind: "return", hasInlineText: true, inlineText: "ok", shape: "str" }, None).unwrap().shape, Some("str"))
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, kind: "return", shape: "int" }, None).unwrap().primary, "int")
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, kind: "return" }, None).unwrap().primary, "done")
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, isPrivate: true, shape: "list<5>" }, None).unwrap().isPrivate, true)
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, hasInlineText: true, inlineText: "19", shape: "int", hasPreview: true, previewKind: "record" }, None).unwrap().inspectable, true)
  assert_eq(@lib_core.format_inline_trace_summary({ ..base_e, shape: "record(2)", hasPreview: true }, None).unwrap().inspectable, true)
  assert_true(@lib_core.format_inline_trace_summary(base_e, None) is None)

  // Header stamps
  assert_true(@lib_core.summarize_trace_header("completed", false, 0.0, [], []) is None)
  assert_eq(@lib_core.summarize_trace_header("failed", false, 0.0, [{ anchorLine: 3, status: "failed", hasRequestIndex: false, requestIndex: -1 }], []).unwrap().label, "Failed · L3")
  assert_eq(@lib_core.summarize_trace_header("failed", false, 0.0, [{ anchorLine: 1, status: "done", hasRequestIndex: false, requestIndex: -1 }], []).unwrap().label, "Failed")
  assert_eq(@lib_core.summarize_trace_header("running", false, 0.0, [{ anchorLine: 2, status: "waiting", hasRequestIndex: true, requestIndex: 0 }], [{ hasEffect: true, effectAppName: "Linear", holder: "@L" }]).unwrap().label, "Waiting · Linear")
  assert_eq(@lib_core.summarize_trace_header("running", false, 0.0, [{ anchorLine: 2, status: "active", hasRequestIndex: false, requestIndex: -1 }], []).unwrap().label, "Waiting · L2")
  assert_eq(@lib_core.summarize_trace_header("draining", false, 0.0, [{ anchorLine: 1, status: "done", hasRequestIndex: false, requestIndex: -1 }], []).unwrap().label, "Running…")
  assert_eq(@lib_core.summarize_trace_header("completed", true, 500.0, [{ anchorLine: 1, status: "done", hasRequestIndex: false, requestIndex: -1 }], []).unwrap().label, "1 step · 500ms")
  assert_eq(@lib_core.summarize_trace_header("completed", false, 0.0, [{ anchorLine: 1, status: "skipped", hasRequestIndex: false, requestIndex: -1 }], []).unwrap().label, "Done")

  // Card matching
  assert_eq(@lib_core.match_owned_card_index_for_request("Q", "@A", "waiting", []), -1)
  assert_eq(@lib_core.match_owned_card_index_for_request("Missing", "@A", "waiting", [{ text: "Q", holder: "@a", settled: false }]), -1)
  assert_eq(@lib_core.match_owned_card_index_for_request("Q", "@A", "waiting", [{ text: "Q", holder: "@a", settled: true }]), 0)
  let dup_cards : FixedArray[@lib_core.MbtOwnedCardCandidateInput] = [
    { text: "Q", holder: "@a", settled: false },
    { text: "Q", holder: "@a", settled: true },
  ]
  assert_eq(@lib_core.match_owned_card_index_for_request("Q", "@A", "waiting", dup_cards), 0)
  assert_eq(@lib_core.match_owned_card_index_for_request("Q", "@A", "done", dup_cards), 1)
  let both_open : FixedArray[@lib_core.MbtOwnedCardCandidateInput] = [
    { text: "Q", holder: "@a", settled: false },
    { text: "Q", holder: "@a", settled: false },
  ]
  assert_eq(@lib_core.match_owned_card_index_for_request("Q", "@A", "done", both_open), 1)
}

///|
test "public_page covers summary, description, language, redirect, canonical/media, OG images, JSON-LD, and host" {
  let cands = @lib_core.extract_public_page_summary_candidates(
    "\n\n# Heading\n\n| a | b |\n\n```\ncode\n```\n\n~~~\ncode2\n~~~\n\n<!-- c -->\n\n---\n\n--x\n\n> Hello [world](https://x.test \"t\") and [plain](https://y.test) and [bad[1](https://z.test) *bold* `code`!\n\nSecond",
  )
  assert_eq(cands.length(), 3)
  assert_eq(@lib_core.finalize_public_page_summary_paragraph(cands[1]), "Hello world and plain and [bad1 bold code!")
  assert_eq(@lib_core.finalize_public_page_summary_paragraph("   ***   "), "")

  // >180 char sentence boundary (Chinese ？, English ". ") and space boundary with trailing comma
  let zh_q = "这是一段很长的中文介绍内容用于测试问号截断".repeat(5) + "吗？" + "后续内容".repeat(30)
  assert_true(@lib_core.finalize_public_page_summary_paragraph(zh_q).length() <= 180)
  let en_sent = "This is a clear English sentence that runs past ninety characters cleanly for summary testing. " + "More words follow here ".repeat(10)
  assert_true(@lib_core.finalize_public_page_summary_paragraph(en_sent).length() <= 180)
  let en_space = "word ".repeat(34) + "end," + " extra".repeat(20)
  let en_sum = @lib_core.finalize_public_page_summary_paragraph(en_space)
  assert_true(en_sum.length() > 100)
  let no_space = "a".repeat(200)
  assert_eq(@lib_core.finalize_public_page_summary_paragraph(no_space).length(), 180)

  assert_eq(@lib_core.public_page_description(true, "  Explicit  ", "fb"), "Explicit")
  assert_eq(@lib_core.public_page_description(true, "a".repeat(220), "fb").length(), 200)
  assert_eq(@lib_core.public_page_description(false, "", "fb"), "fb")

  assert_eq(@lib_core.public_page_language("标题", "hello"), "zh-CN")
  assert_eq(@lib_core.public_page_language("English", "body"), "en")

  assert_eq(@lib_core.extract_request_host("A.Com, b.com", "c.com"), "a.com")
  assert_eq(@lib_core.extract_request_host("", "C.Com"), "c.com")
  assert_eq(@lib_core.should_redirect_non_public_reader("", "app.com", "https://app.com", "site.com", "https://site.com", false), false)
  assert_eq(@lib_core.should_redirect_non_public_reader("app.com", "app.com", "https://app.com", "site.com", "https://site.com", false), false)
  assert_eq(@lib_core.should_redirect_non_public_reader("site.com", "app.com", "https://app.com", "site.com", "https://site.com", false), true)
  assert_eq(@lib_core.should_redirect_non_public_reader("old.com", "app.com", "https://app.com", "app.com", "https://app.com", true), true)

  assert_eq(@lib_core.public_page_legacy_canonical_path("s/1", "p 1", "page"), "/p/s%2F1/p%201")
  assert_eq(@lib_core.public_page_legacy_canonical_path("s", "c", "channel"), "/f/s/c")
  assert_eq(@lib_core.public_page_media_route("s", "p", "pub1", "a.png"), "/api/public/pages/pub1/media/a.png")
  assert_eq(@lib_core.public_page_media_route("s", "p", "", "a.png"), "/api/public/spaces/s/pages/p/media/a.png")

  assert_true(@lib_core.build_public_page_og_card_path("page", "id1", 2.0, true, 1700000000000.0).length() > 10)
  assert_eq(@lib_core.build_public_page_og_card_path("page", "id1", 1.0, true, 0.0), "/og/p/id1.png?v=1-0")
  assert_eq(@lib_core.build_public_page_og_card_path("page", "id1", 1.0, true, -5000.0), "/og/p/id1.png?v=1--5")
  assert_eq(@lib_core.build_public_page_og_card_path("channel", "id1", -1.0, false, 0.0), "/og/f/id1.png?v=0")

  let imgs = @lib_core.extract_public_page_image_matches(
    "![alt1](https://cdn.example/a.png \"title\") ![alt2](xmatrix:page-media/abc.png) ![bad[1](x)",
  )
  assert_eq(imgs.length(), 2)
  assert_eq(imgs[0].alt, "alt1")
  assert_eq(@lib_core.is_eligible_external_og_image_url("https://cdn.example/a.png?x=1#y"), true)
  assert_eq(@lib_core.is_eligible_external_og_image_url("https://cdn.example/a.png#frag"), true)
  assert_eq(@lib_core.is_eligible_external_og_image_url("http://cdn.example/a.png"), false)
  assert_eq(@lib_core.is_eligible_external_og_image_url("https://cdn.example/a.mp4?v=1"), false)
  assert_eq(@lib_core.is_eligible_external_og_image_url("https://cdn.example/a.svg"), false)

  let ld1 = @lib_core.build_public_page_json_ld(
    "Title </script>",
    "Desc",
    "https://xmatrix.page/p/1",
    "",
    "2026-12-01T00:00:00Z",
    "en",
    "https://xmatrix.page/og/p/1.png",
    [{ kind: "agent", label: "Bot" }, { kind: "user", label: "Dan" }],
    "https://xmatrix.page",
    "Plain body",
  )
  assert_true(ld1.length() > 50)
  let ld2 = @lib_core.build_public_page_json_ld(
    "FAQ",
    "Desc",
    "https://xmatrix.page/p/2",
    "2026-12-01T00:00:00Z",
    "2026-12-02T00:00:00Z",
    "en",
    "https://xmatrix.page/og/p/2.png",
    [],
    "https://xmatrix.page",
    "```xmatrix-faq\nQ: Q1\nA: A1\n```",
  )
  assert_true(ld2.length() > 50)
}

///|
test "xmatrix_proxy_routes resolves static, template, picked, all-search, raw-search, subpath, and all custom routes" {
  assert_true(@lib_core.get_xmatrix_proxy_route_meta("does/not/exist") is None)
  assert_eq(@lib_core.resolve_xmatrix_proxy_target(-1, "", [], [], "", []).ok, false)

  // Static route
  let m_me = @lib_core.get_xmatrix_proxy_route_meta("me").unwrap()
  assert_eq(m_me.hasStaticTarget, true)
  assert_eq(m_me.staticTarget, "/api/auth/me")
  assert_eq(@lib_core.resolve_xmatrix_proxy_target(m_me.routeId, "GET", [], [], "", []).route, "/api/auth/me")

  // Method-specific target (me/diagnostics GET vs PUT)
  let m_diag = @lib_core.get_xmatrix_proxy_route_meta("me/diagnostics").unwrap()
  assert_eq(
    @lib_core.resolve_xmatrix_proxy_target(m_diag.routeId, "GET", [], [{ key: "build", value: "a b!()'~" }], "", []).route,
    "/api/me/diagnostics?build=a+b%21%28%29%27%7E",
  )
  assert_eq(
    @lib_core.resolve_xmatrix_proxy_target(m_diag.routeId, "PUT", [], [], "", []).route,
    "/api/me/diagnostics",
  )

  // agent-instances/:instanceId/interrupt & agent-instances/:instanceId (400 & 200)
  let m_int = @lib_core.get_xmatrix_proxy_route_meta("agent-instances/:instanceId/interrupt").unwrap()
  assert_eq(@lib_core.resolve_xmatrix_proxy_target(m_int.routeId, "POST", [{ key: "instanceId", value: "i1" }], [], "", []).errorStatus, 400)
  assert_eq(
    @lib_core.resolve_xmatrix_proxy_target(
      m_int.routeId,
      "POST",
      [{ key: "instanceId", value: "i1" }],
      [{ key: "spaceId", value: "s1" }, { key: "channelId", value: "c1" }],
      "",
      [],
    ).route,
    "/api/spaces/s1/channels/c1/agent-instances/i1/interrupt",
  )
  let m_inst = @lib_core.get_xmatrix_proxy_route_meta("agent-instances/:instanceId").unwrap()
  assert_eq(
    @lib_core.resolve_xmatrix_proxy_target(
      m_inst.routeId,
      "PATCH",
      [{ key: "instanceId", value: "i1" }],
      [{ key: "spaceId", value: "s1" }, { key: "channelId", value: "c1" }],
      "",
      [],
    ).route,
    "/api/spaces/s1/channels/c1/agent-instances/i1",
  )

  // channels GET with catalogSyncToken
  let m_ch = @lib_core.get_xmatrix_proxy_route_meta("channels").unwrap()
  assert_eq(
    @lib_core.resolve_xmatrix_proxy_target(
      m_ch.routeId,
      "GET",
      [],
      [{ key: "spaceId", value: "s1" }, { key: "catalogSyncToken", value: "tok" }],
      "",
      [],
    ).route,
    "/api/channels?spaceId=s1&catalogSyncToken=tok",
  )

  // TemplateAllSearch (channels/:channelId/history)
  let m_hist = @lib_core.get_xmatrix_proxy_route_meta("channels/:channelId/history").unwrap()
  assert_eq(
    @lib_core.resolve_xmatrix_proxy_target(
      m_hist.routeId,
      "GET",
      [{ key: "channelId", value: "c/1" }],
      [{ key: "limit", value: "50" }],
      "?limit=50",
      [],
    ).route,
    "/api/channels/c%2F1/history?limit=50",
  )

  // TemplateRawSearch (channels/:channelId/settings-cards/:messageId)
  let m_sc = @lib_core.get_xmatrix_proxy_route_meta("channels/:channelId/settings-cards/:messageId").unwrap()
  assert_eq(
    @lib_core.resolve_xmatrix_proxy_target(
      m_sc.routeId,
      "GET",
      [{ key: "channelId", value: "c1" }, { key: "messageId", value: "m1" }],
      [],
      "?foo=bar",
      [],
    ).route,
    "/api/channels/c1/settings-cards/m1?foo=bar",
  )

  // share_resolve (channel vs page)
  let m_sr = @lib_core.get_xmatrix_proxy_route_meta("share/resolve/:kind/:publicId").unwrap()
  assert_eq(@lib_core.resolve_xmatrix_proxy_target(m_sr.routeId, "GET", [{ key: "kind", value: "channel" }, { key: "publicId", value: "p1" }], [], "", []).route, "/api/share/resolve/channel/p1")
  assert_eq(@lib_core.resolve_xmatrix_proxy_target(m_sr.routeId, "GET", [{ key: "kind", value: "page" }, { key: "publicId", value: "p1" }], [], "", []).route, "/api/share/resolve/page/p1")

  // decision_evidence
  let m_de = @lib_core.get_xmatrix_proxy_route_meta("channels/:channelId/messages/:messageId/decision-evidence").unwrap()
  assert_eq(
    @lib_core.resolve_xmatrix_proxy_target(
      m_de.routeId,
      "GET",
      [{ key: "channelId", value: "c1" }, { key: "messageId", value: "m1" }],
      [{ key: "refId", value: "r1" }, { key: "after", value: "" }],
      "",
      [],
    ).route,
    "/api/channels/c1/messages/m1/decision-evidence?refId=r1&after=",
  )

  // github_app_install
  let m_gh = @lib_core.get_xmatrix_proxy_route_meta("apps/github/install").unwrap()
  assert_eq(
    @lib_core.resolve_xmatrix_proxy_target(
      m_gh.routeId,
      "GET",
      [],
      [{ key: "spaceId", value: "s1" }, { key: "mode", value: "install" }, { key: "installationId", value: "42" }],
      "",
      [],
    ).route,
    "/api/apps/github/install?spaceId=s1&mode=install&installationId=42",
  )

  // observable_events (multi-value params)
  let m_obs = @lib_core.get_xmatrix_proxy_route_meta("observable/events").unwrap()
  assert_eq(
    @lib_core.resolve_xmatrix_proxy_target(
      m_obs.routeId,
      "GET",
      [],
      [{ key: "limit", value: "10" }, { key: "eventType", value: "a" }, { key: "eventType", value: "b" }],
      "",
      [],
    ).route,
    "/api/observable/events?limit=10&eventType=a&eventType=b",
  )

  // space_agent_registrations (quota=refresh vs none)
  let m_reg = @lib_core.get_xmatrix_proxy_route_meta("spaces/:spaceId/agent-registrations").unwrap()
  assert_eq(@lib_core.resolve_xmatrix_proxy_target(m_reg.routeId, "GET", [{ key: "spaceId", value: "s1" }], [{ key: "quota", value: "refresh" }], "", []).route, "/api/spaces/s1/agent-registrations?quota=refresh")
  assert_eq(@lib_core.resolve_xmatrix_proxy_target(m_reg.routeId, "GET", [{ key: "spaceId", value: "s1" }], [], "", []).route, "/api/spaces/s1/agent-registrations")

  // space_app_connections
  let m_ac = @lib_core.get_xmatrix_proxy_route_meta("spaces/:spaceId/app-connections").unwrap()
  assert_eq(@lib_core.resolve_xmatrix_proxy_target(m_ac.routeId, "GET", [{ key: "spaceId", value: "s1" }], [{ key: "channelId", value: "c1" }], "", []).route, "/api/spaces/s1/app-connections?channelId=c1")
  assert_eq(@lib_core.resolve_xmatrix_proxy_target(m_ac.routeId, "GET", [{ key: "spaceId", value: "s1" }], [], "", []).route, "/api/spaces/s1/app-connections")

  // space_app_completion (400 & 200 with/without parent)
  let m_comp = @lib_core.get_xmatrix_proxy_route_meta("spaces/:spaceId/app-connections/:providerId/completion").unwrap()
  assert_eq(@lib_core.resolve_xmatrix_proxy_target(m_comp.routeId, "GET", [{ key: "spaceId", value: "s1" }, { key: "providerId", value: "gh" }], [], "", []).errorStatus, 400)
  assert_eq(
    @lib_core.resolve_xmatrix_proxy_target(
      m_comp.routeId,
      "GET",
      [{ key: "spaceId", value: "s1" }, { key: "providerId", value: "gh" }],
      [{ key: "source", value: "folder" }, { key: "channelId", value: "c1" }, { key: "parent", value: "p1" }],
      "",
      [],
    ).route,
    "/api/spaces/s1/app-connections/gh/completion?source=folder&channelId=c1&parent=p1",
  )

  // Subpath (with & without search, empty & non-empty rest)
  let m_pages = @lib_core.get_xmatrix_proxy_route_meta("spaces/:spaceId/pages/*").unwrap()
  assert_eq(@lib_core.resolve_xmatrix_proxy_target(m_pages.routeId, "GET", [{ key: "spaceId", value: "s1" }], [], "?v=1", ["p1", "media", "a b.png"]).route, "/api/spaces/s1/pages/p1/media/a%20b.png?v=1")
  let m_gov = @lib_core.get_xmatrix_proxy_route_meta("spaces/:spaceId/governance/*").unwrap()
  assert_eq(@lib_core.resolve_xmatrix_proxy_target(m_gov.routeId, "GET", [{ key: "spaceId", value: "s1" }], [], "?v=1", []).route, "/api/spaces/s1/governance")

  // space_secrets (empty & nested rest)
  let m_sec = @lib_core.get_xmatrix_proxy_route_meta("spaces/:spaceId/secrets/*").unwrap()
  assert_eq(@lib_core.resolve_xmatrix_proxy_target(m_sec.routeId, "GET", [{ key: "spaceId", value: "s1" }], [], "", []).route, "/api/spaces/s1/secrets")
  assert_eq(@lib_core.resolve_xmatrix_proxy_target(m_sec.routeId, "GET", [{ key: "spaceId", value: "s1" }], [], "", ["a", "b"]).route, "/api/spaces/s1/secrets/a%2Fb")

  // support_handoff_part (known & custom part)
  let m_sh = @lib_core.get_xmatrix_proxy_route_meta("spaces/:spaceId/support-handoffs/:grantId/:part").unwrap()
  assert_eq(
    @lib_core.resolve_xmatrix_proxy_target(
      m_sh.routeId,
      "GET",
      [{ key: "spaceId", value: "s1" }, { key: "grantId", value: "g1" }, { key: "part", value: "logs" }],
      [{ key: "limit", value: "20" }],
      "",
      [],
    ).route,
    "/api/spaces/s1/support-handoffs/g1/logs?limit=20",
  )
  assert_eq(
    @lib_core.resolve_xmatrix_proxy_target(
      m_sh.routeId,
      "GET",
      [{ key: "spaceId", value: "s1" }, { key: "grantId", value: "g1" }, { key: "part", value: "a b" }],
      [],
      "",
      [],
    ).route,
    "/api/spaces/s1/support-handoffs/g1/a%20b",
  )

  // UTF-8 2-byte, 3-byte, and 4-byte URI component encoding via template
  let m_sp = @lib_core.get_xmatrix_proxy_route_meta("spaces/:spaceId").unwrap()
  assert_eq(
    @lib_core.resolve_xmatrix_proxy_target(m_sp.routeId, "GET", [{ key: "spaceId", value: "é中🚀" }], [], "", []).route,
    "/api/spaces/%C3%A9%E4%B8%AD%F0%9F%9A%80",
  )
}
