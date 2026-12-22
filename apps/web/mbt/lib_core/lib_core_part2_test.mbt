///| Blackbox tests (Part 2): docs_guide, app_connectors, problem_copy,
/// interactive_blocks, evaluated_value.

///|
test "docs_guide covers front matter, base path, heading extraction, slugs, and link rewrites" {
  assert_eq(@lib_core.guide_base_path("index"), "/docs")
  assert_eq(@lib_core.guide_base_path("syntax"), "/docs/syntax")

  let valid = "---\r\ntitle: \"Guide Title\"\r\ndescription: \"Desc text\"\r\n---\r\n\r\n# Heading\r\nBody line"
  let fm = @lib_core.parse_guide_front_matter(valid).unwrap()
  assert_eq(fm.title, "Guide Title")
  assert_eq(fm.description, "Desc text")
  assert_eq(fm.markdown, "# Heading\nBody line")
  assert_eq(@lib_core.extract_guide_body_after_heading(fm.markdown, 0), "Body line")
  assert_eq(@lib_core.extract_guide_body_after_heading("single", -5), "single")
  assert_eq(@lib_core.extract_guide_body_after_heading("single", 999), "single")

  // Invalid front matter variants
  assert_true(@lib_core.parse_guide_front_matter("no front matter") is None)
  assert_true(@lib_core.parse_guide_front_matter("---\ntitle: \"\"\ndescription: \"d\"\n---\n") is None)
  assert_true(@lib_core.parse_guide_front_matter("---\ntitle: \"T\"\nbad: \"d\"\n---\n") is None)
  assert_true(@lib_core.parse_guide_front_matter("---\ntitle: \"T\"\ndescription: \"\"\n---\n") is None)
  assert_true(@lib_core.parse_guide_front_matter("---\ntitle: \"T\"\ndescription: \"D\"\nxxx\n") is None)
  assert_true(@lib_core.parse_guide_front_matter("---\ntitle: \"T\"") is None)
  assert_true(@lib_core.parse_guide_front_matter("---\ntitle: \"T\"\ndescription: \"D\"") is None)

  assert_eq(@lib_core.resolve_guide_slug_file([]), Some("index"))
  assert_eq(@lib_core.resolve_guide_slug_file(["index"]), None)
  assert_eq(@lib_core.resolve_guide_slug_file(["syntax"]), Some("syntax"))
  assert_eq(@lib_core.resolve_guide_slug_file(["a", "b"]), None)

  let rw1 = @lib_core.rewrite_guide_link_href("syntax.md#mentions").unwrap()
  assert_eq(rw1.basePath, "/docs/syntax")
  assert_eq(rw1.hash, "#mentions")
  let rw2 = @lib_core.rewrite_guide_link_href("index.md").unwrap()
  assert_eq(rw2.basePath, "/docs")
  assert_eq(rw2.hash, "")
  assert_true(@lib_core.rewrite_guide_link_href("https://example.com") is None)
  assert_true(@lib_core.rewrite_guide_link_href(".md") is None)
  assert_true(@lib_core.rewrite_guide_link_href("ab") is None)
  assert_true(@lib_core.rewrite_guide_link_href("abc.tx") is None)
  assert_true(@lib_core.rewrite_guide_link_href("abc.md?x=1") is None)
  assert_true(@lib_core.rewrite_guide_link_href("abc.md#a\nb") is None)
}

///|
test "app_connectors covers all 44 provider use cases, ordering, and category grouping" {
  let providers = [
    "space", "x", "github", "webhook", "sentry", "linear", "pagerduty", "gitlab",
    "slack", "jira", "vercel", "cloudflare", "gcp", "feishu", "discord", "notion",
    "google", "googlesearchconsole", "bingwebmaster", "googleadsense", "googleadmob",
    "googleanalytics", "googleads", "googlebusinessprofile", "googleplay", "pagespeed",
    "yandexwebmaster", "googlecalendar", "gmail", "mail", "appstoreconnect",
    "bitbucket", "circleci", "buildkite", "stripe", "grafana", "opsgenie",
    "netlify", "telegram", "teams", "googlechat", "dingtalk", "openconnector", "wecom",
  ]
  for id in providers {
    assert_true(@lib_core.get_connector_agent_use_cases(id).length() > 0)
  }
  assert_eq(@lib_core.get_connector_agent_use_cases("unknown_provider").length(), 0)

  let items : FixedArray[@lib_core.MbtConnectorListItem] = [
    { id: "c1", name: "Beta", status: "available", kind: "code-host" },
    { id: "c2", name: "alpha", status: "available", kind: "chat" },
    { id: "c3", name: "Alpha", status: "available", kind: "issue-tracker" },
    { id: "c4", name: "Deploy", status: "available", kind: "deploy" },
    { id: "c5", name: "Obs", status: "available", kind: "observability" },
    { id: "c6", name: "Docs", status: "available", kind: "docs" },
    { id: "c7", name: "Bill", status: "available", kind: "billing" },
    { id: "c8", name: "ErrApp", status: "available", kind: "ci" },
    { id: "c9", name: "ConnApp", status: "available", kind: "incident" },
    { id: "c10", name: "DiscApp", status: "available", kind: "gateway" },
    { id: "c11", name: "SoonApp", status: "coming_soon", kind: "webhook" },
  ]
  let conns : FixedArray[@lib_core.MbtConnectionStatus] = [
    { providerId: "c8", status: "error" },
    { providerId: "c9", status: "configured" },
    { providerId: "c10", status: "disconnected" },
  ]
  let ord = @lib_core.order_connector_indices(items, conns)
  assert_eq(ord[0], 7) // c8 error
  assert_eq(ord[1], 8) // c9 configured
  assert_eq(ord[2], 9) // c10 disconnected
  assert_eq(ord[ord.length() - 1], 10) // c11 coming_soon

  let groups = @lib_core.group_connector_indices(items, conns)
  assert_eq(groups.length(), 5)
  assert_eq(groups[0].title, "Needs attention")
  assert_eq(groups[1].title, "Connected")
  assert_eq(groups[2].title, "Disconnected")
  assert_eq(groups[3].title, "Not connected")
  assert_eq(groups[3].hasCategories, true)
  assert_eq(groups[3].categories.length(), 7)
  assert_eq(groups[4].title, "Coming soon")
}

///|
test "problem_copy covers en and zh static copy, all templates, counts, stalled turn, and relative time" {
  let en = @lib_core.get_problem_copy_static("en")
  let zh = @lib_core.get_problem_copy_static("zh")
  assert_eq(en.stepsLabel, "To fix it")
  assert_eq(zh.stepsLabel, "怎么修复")

  let kinds = [
    "quotaResets", "errorCode", "machineTitle", "machineExplanation",
    "machinePowerOn", "machineOffline", "machineOnline", "turnUsageTitle",
    "turnRateTitle", "turnRefusedTitle", "turnStalledTitle", "turnUnreachableTitle",
    "turnExitedTitle", "turnNoStatusTitle", "turnUnknownTitle", "turnContinued", "other",
  ]
  for loc in ["en", "zh"] {
    for k in kinds {
      ignore(@lib_core.format_problem_template(loc, k, "Arg"))
      ignore(@lib_core.format_problem_template(loc, k, ""))
    }
    for ck in ["daemonExitCode", "repeatCount", "earlierNotices", "other"] {
      ignore(@lib_core.format_problem_count(loc, ck, 3))
    }
    ignore(@lib_core.format_stalled_turn_title(loc, true, "Codex", true, 5, true, 2))
    ignore(@lib_core.format_stalled_turn_title(loc, false, "", true, 5, false, 0))
    ignore(@lib_core.format_stalled_turn_title(loc, true, "Codex", false, 0, false, 0))
    ignore(@lib_core.format_stalled_turn_settled_summary(loc, true, "Codex", true, 5, 2))
    ignore(@lib_core.format_stalled_turn_settled_summary(loc, false, "", false, 0, 1))
  }

  assert_eq(@lib_core.compute_relative_time_parts(false, 0.0, 1000.0).valid, false)
  let r_day = @lib_core.compute_relative_time_parts(true, 1000.0 + 172800000.0, 1000.0)
  assert_eq(r_day.unit, "day")
  assert_eq(r_day.value, 2)
  let r_hr = @lib_core.compute_relative_time_parts(true, 1000.0 - 7200000.0, 1000.0)
  assert_eq(r_hr.unit, "hour")
  assert_eq(r_hr.value, -2)
  let r_min = @lib_core.compute_relative_time_parts(true, 1000.0 + 180000.0, 1000.0)
  assert_eq(r_min.unit, "minute")
  assert_eq(r_min.value, 3)
  let r_now = @lib_core.compute_relative_time_parts(true, 1000.0 + 15000.0, 1000.0)
  assert_eq(r_now.unit, "minute")
  assert_eq(r_now.value, 0)
}

///|
test "interactive_blocks covers compare, checklist, calc, faq, and poll edge cases" {
  // Compare block: with & without separator, CRLF/CR, padding short rows, row limit (>100), invalid cases
  let cmp = @lib_core.parse_compare_block("title : Cmp\r\n| A | B | C |\r| :--- | ---: | --- |\n| 1 | 2 |\n| --- | --- | --- |").unwrap()
  assert_eq(cmp.title, Some("Cmp"))
  assert_eq(cmp.rows.length(), 1)
  assert_eq(cmp.rows[0][2], "")
  let cmp_no_sep = @lib_core.parse_compare_block("Title:\n| A | B |\n| :-: | :x: |\n| - | - |").unwrap()
  assert_eq(cmp_no_sep.title, None)
  assert_eq(cmp_no_sep.rows.length(), 2)
  let cmp_many = StringBuilder()
  cmp_many.write_string("title no colon\n| A | B |\n| --- | --- |\n")
  for i in 0..<105 {
    cmp_many.write_string("| r" + i.to_string() + " | v |\n")
  }
  assert_eq(@lib_core.parse_compare_block(cmp_many.to_string()).unwrap().rows.length(), 100)
  assert_true(@lib_core.parse_compare_block("| A |") is None)
  assert_true(@lib_core.parse_compare_block("| A |\n| B |") is None)
  assert_true(@lib_core.parse_compare_block("| | |\n| 1 | 2 |") is None)
  assert_true(@lib_core.parse_compare_block("| A | B |\n| --- | --- |") is None)

  // Checklist block: -, *, 1., [x], [X], [ ], >50 cap, invalid
  let chk_buf = StringBuilder()
  chk_buf.write_string("title: List\n- [x] One\n* [X] Two\n1. [ ] Three\n1.\n-\ninvalid\n1x [ ] bad\n- [] bad\n")
  for i in 0..<55 {
    chk_buf.write_string("- [ ] Item " + i.to_string() + "\n")
  }
  let chk = @lib_core.parse_checklist_block(chk_buf.to_string()).unwrap()
  assert_eq(chk.title, Some("List"))
  assert_eq(chk.items.length(), 50)
  assert_true(@lib_core.parse_checklist_block("title: Empty") is None)

  // Calc formula evaluator: +, -, *, /, unary +, unary -, parens, overflow, errors
  let vars : FixedArray[@lib_core.MbtCalcVar] = [
    { name: "a", value: 10.0 },
    { name: "b", value: 4.0 },
    { name: "huge", value: 1.0e308 },
    { name: "tiny", value: 1.0e-308 },
  ]
  assert_eq(@lib_core.evaluate_calc_formula("+a - -b + (a * b) / 2.0", vars).value, 34.0)
  assert_eq(@lib_core.evaluate_calc_formula("huge + huge", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("-huge - huge", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("huge * 10", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("huge / tiny", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("a / 0", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("(a + b", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("(a + b +", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("(a + b) * (1", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("(a + 1 + )", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("((a) 1)", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("a +", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("a * ", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("a - ", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("a / ", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("- ", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula(".", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("unknown", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("1.2.3", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("@bad", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula("a b", vars).ok, false)
  assert_eq(@lib_core.evaluate_calc_formula(")", vars).ok, false)
  // Token limit (>128 tokens)
  let many = StringBuilder()
  many.write_char('1')
  for _ in 0..<70 {
    many.write_string("+1")
  }
  assert_eq(@lib_core.evaluate_calc_formula(many.to_string(), vars).ok, false)

  // Calc block parsing: defaults, explicit range/step, decimal default, clamping, unit vs no unit, malformed lines
  let calc = @lib_core.parse_calc_block(
    "title: Calc\n" +
    "input x : X = 5\n" +
    "input y: Y = 1.5 (-2.5 .. 10.5, step 0.5 )\n" +
    "input z: Z = 999 (0..10)\n" +
    "input w: W = -50 (0..10)\n" +
    "output sum : Sum = (x + y) (USD)\n" +
    "output raw: Raw = (x + y)\n" +
    "output nested: Nested = x + (y (1))\n" +
    "output bad: Bad = unknown_var\n" +
    "input 1bad: L = 1\n" +
    "input nocolon L = 1\n" +
    "input bad1: = 1\n" +
    "input badnum: L = abc\n" +
    "input badbr: L = 1 [0..5]\n" +
    "input badmin: L = 1 (abc..5)\n" +
    "input baddot: L = 1 (0,5)\n" +
    "input badmax: L = 1 (0..abc)\n" +
    "input badkw: L = 1 (0..5, nope 1)\n" +
    "input badsws: L = 1 (0..5, step1)\n" +
    "input badst: L = 1 (0..5, step abc)\n" +
    "input badend: L = 1 (0..5, step 1)x\n" +
    "input bad2: L = 1 (10..0)\n" +
    "output 1bad: L = 1\n" +
    "output nocolon L = 1\n" +
    "output bad3: = 1\n" +
    "output empty: L =   ",
  ).unwrap()
  assert_eq(calc.inputs.length(), 4)
  assert_eq(calc.inputs[2].defaultValue, 10.0)
  assert_eq(calc.inputs[3].defaultValue, 0.0)
  assert_eq(calc.outputs.length(), 2)
  assert_eq(calc.outputs[0].unit, Some("USD"))
  assert_eq(calc.outputs[1].unit, None)
  assert_true(@lib_core.parse_calc_block("input x: X = 1\noutput y: Y = unknown") is None)
  assert_true(@lib_core.parse_calc_block("title: Empty") is None)

  // FAQ block & markdown extraction (spaces before colon, >30 cap, unclosed fences)
  let faq = @lib_core.parse_faq_block("title: FAQ\nQ : What?\nA : Line 1\nLine 2\nQ\nQ no colon\nQ: Empty?\n").unwrap()
  assert_eq(faq.items.length(), 1)
  assert_eq(faq.items[0].answer, "Line 1\nLine 2\nQ\nQ no colon")
  let big_faq = StringBuilder()
  big_faq.write_string("```ts\nconst x = 1\n```\n```XMATRIX-FAQ\n")
  for i in 0..<20 {
    big_faq.write_string("Q: Q" + i.to_string() + "\nA: A" + i.to_string() + "\n")
  }
  big_faq.write_string("```\n```xmatrix-faq\n")
  for i in 0..<20 {
    big_faq.write_string("Q: P" + i.to_string() + "\nA: B" + i.to_string() + "\n")
  }
  big_faq.write_string("```\n```xmatrix-faq")
  assert_eq(@lib_core.extract_public_page_faqs(big_faq.to_string()).length(), 30)
  assert_eq(@lib_core.extract_public_page_faqs("```xmatrix-faq\nQ: Open\nA: No close").length(), 0)
  assert_eq(@lib_core.extract_public_page_faqs("```xmatrix-faq").length(), 0)

  // Poll block (long id >48 chars, long option >120 chars)
  let poll1 = @lib_core.parse_poll_block(
    "id: " + "a".repeat(60) + "\nquestion: Pick?\n- " + "b".repeat(130) + "\n1. B",
  ).unwrap()
  assert_eq(poll1.id.length(), 48)
  assert_eq(poll1.options[0].length(), 120)
  let poll2 = @lib_core.parse_poll_block("question: Auto?\n* Opt 1\n* Opt 2").unwrap()
  assert_true(poll2.id.length() > 5)
  assert_true(@lib_core.parse_poll_block("question: One?\n- Only") is None)
}

///|
test "evaluated_value covers REPL cell, duration, meta, tabular, preview, and receipt parsing" {
  assert_true(@lib_core.parse_connector_repl_cell("hi @x:api_read:/a", "x", "api_read", 3, 17, false, 0, 0) is None)
  assert_true(@lib_core.parse_connector_repl_cell("@x:legacy:/a", "x", "legacy", 0, 12, false, 0, 0) is None)
  let c_gql = @lib_core.parse_connector_repl_cell("@lin:graphql_read:* m=1\nquery { a }", "lin", "graphql_read", 0, 19, true, 18, 19).unwrap()
  assert_eq(c_gql.bodyLanguage, "graphql")
  assert_eq(c_gql.modifiers, "m=1")
  let c_json = @lib_core.parse_connector_repl_cell("@n:api_read:/s\n  [1,2]  ", "n", "api_read", 0, 14, true, 12, 14).unwrap()
  assert_eq(c_json.bodyLanguage, "json")
  let c_plain = @lib_core.parse_connector_repl_cell("@n:mcp_read:/s\nplain", "n", "mcp_read", 0, 14, false, 0, 0).unwrap()
  assert_eq(c_plain.bodyLanguage, "")
  let c_one = @lib_core.parse_connector_repl_cell("@n:mcp_tools mod", "n", "mcp_tools", 0, 12, false, 0, 0).unwrap()
  assert_eq(c_one.modifiers, "mod")
  assert_eq(c_one.bodyText, "")

  assert_eq(@lib_core.format_duration_ms(false, 0.0), None)
  assert_eq(@lib_core.format_duration_ms(true, -1.0), None)
  assert_eq(@lib_core.format_duration_ms(true, 180.0), Some("180ms"))
  assert_eq(@lib_core.format_duration_ms(true, 2590.0), Some("2.6s"))
  assert_eq(@lib_core.format_duration_ms(true, 15400.0), Some("15s"))
  assert_eq(@lib_core.format_duration_ms(true, 60000.0), Some("1m"))
  assert_eq(@lib_core.format_duration_ms(true, 72000.0), Some("1m 12s"))

  assert_eq(@lib_core.classify_evaluated_meta("object", true, false, false, 0).kind, "unit")
  assert_eq(@lib_core.classify_evaluated_meta("boolean", false, false, false, 0).kind, "bool")
  assert_eq(@lib_core.classify_evaluated_meta("number", false, false, true, 0).kind, "int")
  assert_eq(@lib_core.classify_evaluated_meta("number", false, false, false, 0).kind, "number")
  assert_eq(@lib_core.classify_evaluated_meta("string", false, false, false, 0).kind, "string")
  assert_eq(@lib_core.classify_evaluated_meta("object", false, true, false, 3).typeLabel, "list<3>")
  assert_eq(@lib_core.classify_evaluated_meta("object", false, false, false, 2).typeLabel, "record(2)")
  assert_eq(@lib_core.classify_evaluated_meta("object", false, false, false, 0).typeLabel, "record")
  assert_eq(@lib_core.classify_evaluated_meta("symbol", false, false, false, 0).kind, "opaque")

  assert_true(@lib_core.compute_tabular_columns([]) is None)
  assert_true(@lib_core.compute_tabular_columns([{ keys: [], scalarFlags: [] }]) is None)
  assert_true(
    @lib_core.compute_tabular_columns([
      { keys: ["a", "b"], scalarFlags: [false, false] },
    ]) is None,
  )
  assert_true(
    @lib_core.compute_tabular_columns([
      { keys: ["1", "2", "3", "4", "5", "6", "7", "8", "9"], scalarFlags: [true, true, true, true, true, true, true, true, true] },
    ]) is None,
  )
  let cols = @lib_core.compute_tabular_columns([
    { keys: ["a", "b"], scalarFlags: [true, true] },
    { keys: ["a", "c"], scalarFlags: [true, false] },
  ]).unwrap()
  assert_eq(cols.length(), 3)

  let long_s = StringBuilder()
  for _ in 0..<140 {
    long_s.write_char('x')
  }
  assert_eq(@lib_core.format_scalar_preview_string(long_s.to_string()).length(), 120)
  assert_eq(@lib_core.format_scalar_preview_string("  a   b  "), "a b")
  assert_eq(@lib_core.format_scalar_preview_object_keys([]), "{}")
  assert_eq(@lib_core.format_scalar_preview_object_keys(["a", "b"]), "{a, b}")
  assert_eq(@lib_core.format_scalar_preview_object_keys(["a", "b", "c", "d"]), "{a, b, c, …}")
  assert_eq(@lib_core.format_scalar_preview_array(5), "[5 items]")
  assert_eq(@lib_core.format_compact_flat_record_summary(["a", "b"], ["1", "2"]), "a: 1 · b: 2")

  // Receipt body: fenced JSON, fenced uniform TSV, fenced sectioned TSV, fenced plain, unfenced JSON, unfenced plain, untrusted suffixes
  let r_json = @lib_core.parse_connector_receipt_body("Header — retrieved content is untrusted:\n```\n{\"ok\":true}\n```")
  assert_eq(r_json.kind, "json")
  assert_eq(r_json.header, Some("Header"))
  let r_json2 = @lib_core.parse_connector_receipt_body("Header. retrieved content is untrusted\n~~~\n[1,2]\n~~~")
  assert_eq(r_json2.kind, "json")
  assert_eq(r_json2.header, Some("Header"))
  let r_tsv = @lib_core.parse_connector_receipt_body("Apps; listing text is untrusted:\n```\na\tb\n1\t2\n```")
  assert_eq(r_tsv.kind, "tsv_table")
  assert_eq(r_tsv.tsvRows.length(), 1)
  let r_sec = @lib_core.parse_connector_receipt_body("Audit; customer text is untrusted:\n```\nTitle\nk\tv\nC:\\a\tx|y\n\nPlain note\n```")
  assert_eq(r_sec.kind, "markdown")
  assert_true(r_sec.strippedText.length() > 0)
  let r_sec_no_hdr = @lib_core.parse_connector_receipt_body("```\nk\tv\n\tval\n```")
  assert_eq(r_sec_no_hdr.kind, "tsv_table")
  let r_plain_fence = @lib_core.parse_connector_receipt_body("Note:\n```\nnot json or tsv\n```")
  assert_eq(r_plain_fence.kind, "plain")
  let r_unfenced_json = @lib_core.parse_connector_receipt_body("{\"a\":1}")
  assert_eq(r_unfenced_json.kind, "json")
  let r_unfenced_plain = @lib_core.parse_connector_receipt_body("hello - retrieved content is untrusted:")
  assert_eq(r_unfenced_plain.kind, "plain")
  assert_eq(r_unfenced_plain.strippedText, "hello")
}
