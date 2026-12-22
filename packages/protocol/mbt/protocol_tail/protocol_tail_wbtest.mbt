///| Comprehensive white-box unit tests for `packages/protocol/mbt/protocol_tail`,
/// targeting >= 95% V8 line coverage across every `.mbt` production file.

///|
fn sentinel(raw_val_json : String) -> String {
  "{\"v\":" + raw_val_json + "}"
}

///|
test "json_helpers edge cases and ISO formatting" {
  // Sentinel unwrapping: empty, invalid JSON, non-object, missing v, sentinel placeholder, valid value
  assert_true(unwrap_sentinel_json("") is None)
  assert_true(unwrap_sentinel_json("{bad") is None)
  assert_true(unwrap_sentinel_json("[]") is None)
  assert_true(unwrap_sentinel_json("{}") is None)
  assert_true(unwrap_sentinel_json("{\"v\":{\"\u0000$xm\":\"u\"}}") is None)
  assert_true(unwrap_sentinel_json("{\"v\":42}") is Some(_))
  assert_true(parse_raw_json("") is None)
  assert_true(parse_raw_json("{bad") is None)

  // obj_* accessors including sentinel filtering
  let m : Map[String, Json] = Map([])
  let sent_map : Map[String, Json] = Map([])
  sent_map[TAIL_JSON_SENTINEL] = j_str("u")
  m["undef"] = j_obj(sent_map)
  m["s"] = j_str("  hi  ")
  m["blank"] = j_str("   ")
  m["bt"] = j_bool(true)
  m["bf"] = j_bool(false)
  m["n"] = j_num(12.5)
  m["a"] = j_arr([j_int(1)])
  m["o"] = j_obj(Map([]))
  assert_true(obj_get(m, "undef") is None)
  assert_true(obj_get(m, "missing") is None)
  assert_eq(obj_trimmed_str(m, "s"), Some("hi"))
  assert_eq(obj_trimmed_str(m, "blank"), None)
  assert_eq(obj_trimmed_str(m, "n"), None)
  assert_eq(obj_bool(m, "bt"), Some(true))
  assert_eq(obj_bool(m, "bf"), Some(false))
  assert_eq(obj_bool(m, "s"), None)
  assert_eq(obj_num(m, "n"), Some(12.5))
  assert_eq(obj_num(m, "s"), None)
  assert_true(obj_arr(m, "a") is Some(_))
  assert_true(obj_arr(m, "s") is None)
  assert_true(obj_obj(m, "o") is Some(_))
  assert_true(obj_obj(m, "s") is None)

  // tail_slice clamping, trim_tail_ws, ascii_lower
  assert_eq(tail_slice("abc", -2, 10), "abc")
  assert_eq(tail_slice("abc", 5, 2), "")
  assert_eq(tail_slice("abc", 1, 2), "b")
  assert_eq(trim_tail_ws("\uFEFF\u00A0 hello \u3000\t"), "hello")
  assert_eq(trim_tail_ws("plain"), "plain")
  assert_eq(ascii_lower("already"), "already")
  assert_eq(ascii_lower("AbC-123-Z"), "abc-123-z")

  // format_iso_ms: positive, epoch 0, negative pre-1970, March/Feb boundary, pad_digits >= width
  assert_eq(pad_digits(12345, 4), "12345")
  assert_eq(format_iso_ms(0.0), "1970-01-01T00:00:00.000Z")
  assert_eq(format_iso_ms(1_700_000_000_123.0), "2023-11-14T22:13:20.123Z")
  assert_eq(format_iso_ms(-1.0), "1969-12-31T23:59:59.999Z")
  assert_eq(format_iso_ms(-86_400_500.0), "1969-12-30T23:59:59.500Z")
  assert_eq(format_iso_ms(-100_000_000_000_000.0).length() > 10, true)
}

///|
test "routes catalog and template expansion" {
  let shared = routes_shared_catalog()
  let hub = routes_hub_extra_catalog()
  let web = routes_web_proxy_extra_catalog()
  assert_true(shared.length() > 100)
  assert_true(hub.length() > 50)
  assert_true(web.length() > 10)
  assert_eq(
    routes_materialize_static("/api", { key: "k", template: "/me", is_static: true, is_absolute: false }),
    "/api/me",
  )
  assert_eq(
    routes_materialize_static("/api", { key: "k", template: "/ws/handoff-pipe", is_static: true, is_absolute: true }),
    "/ws/handoff-pipe",
  )
  assert_eq(routes_expand_template("/api", "/spaces/{0}/pages{?!1}", ["s1"]), "/api/spaces/s1/pages")
  assert_eq(routes_expand_template("/api", "/spaces/{0}/pages/{1}/{2}", ["s1", "p1", "f1"]), "/api/spaces/s1/pages/p1/f1")
}

///|
test "page_markdown_tail github refs, UTF-8 percent decoding, media, files, and hash resolution" {
  // UTF-8 percent decoding across 1/2/3/4-byte sequences and invalid inputs
  assert_eq(decode_uri_component_strict("plain"), Some("plain"))
  assert_eq(decode_uri_component_strict("a%20b%C3%A9%E4%B8%AD%F0%9F%98%80"), Some("a b\u00E9\u4E2D\u{1F600}"))
  assert_eq(decode_uri_component_strict("é中😀%21"), Some("é中😀!"))
  assert_eq(decode_uri_component_strict("%2"), None)
  assert_eq(decode_uri_component_strict("%ZZ"), None)
  assert_eq(decode_uri_component_strict("%C0%AF"), None) // overlong 2-byte
  assert_eq(decode_uri_component_strict("%C2"), None) // truncated 2-byte
  assert_eq(decode_uri_component_strict("%C2%20"), None) // bad cont 2-byte
  assert_eq(decode_uri_component_strict("%E0%80%AF"), None) // overlong 3-byte
  assert_eq(decode_uri_component_strict("%ED%A0%80"), None) // UTF-16 surrogate
  assert_eq(decode_uri_component_strict("%E4%B8"), None) // truncated 3-byte
  assert_eq(decode_uri_component_strict("%E4%20%AD"), None) // bad cont 3-byte
  assert_eq(decode_uri_component_strict("%F0%80%80%AF"), None) // overlong 4-byte
  assert_eq(decode_uri_component_strict("%F4%90%80%80"), None) // > 0x10FFFF
  assert_eq(decode_uri_component_strict("%F0%9F%98"), None) // truncated 4-byte
  assert_eq(decode_uri_component_strict("%F0%20%98%80"), None) // bad cont 4-byte
  assert_eq(decode_uri_component_strict("%FF"), None) // invalid lead byte
  assert_eq(decode_form_component("a+b%20c"), "a b c")
  assert_eq(decode_form_component("bad%ZZ"), "bad%ZZ")
  assert_eq(hex_nibble(0x35), 5)
  assert_eq(hex_nibble(0x41), 10)
  assert_eq(hex_nibble(0x66), 15)
  assert_eq(hex_nibble(0x20), -1)

  // GitHub file reference parsing & formatting
  assert_true(page_md_parse_github_file_reference("https://example.com") is None)
  assert_true(page_md_parse_github_file_reference("xmatrix:github-file/onlytwo") is None)
  assert_true(page_md_parse_github_file_reference("xmatrix:github-file/o/r/%ZZ") is None)
  assert_true(page_md_parse_github_file_reference("xmatrix:github-file/o/r/a.ts?foo=1") is None)
  assert_true(page_md_parse_github_file_reference("xmatrix:github-file/o/r/a.ts?&ref=main&ref=dev") is Some(_))
  assert_true(page_md_parse_github_file_reference("xmatrix:github-file/o/r/a.ts?ref") is Some(_))
  let parsed_gh = page_md_parse_github_file_reference("xmatrix:github-file/org/repo/dir/file%20(1).ts?ref=feat%2F1").unwrap()
  assert_eq(parsed_gh.repository, "org/repo")
  assert_eq(parsed_gh.path, "dir/file (1).ts")
  assert_eq(parsed_gh.ref_name, Some("feat/1"))
  assert_eq(
    page_md_github_file_reference_href("org/repo", "dir/file (1).ts", Some("feat/1")),
    "xmatrix:github-file/org/repo/dir/file%20%281%29.ts?ref=feat%2F1",
  )
  assert_eq(
    page_md_github_file_reference_href("org/repo", "a.ts", None),
    "xmatrix:github-file/org/repo/a.ts",
  )
  assert_eq(
    page_md_github_file_url("org/repo", "dir/a (1).ts", Some("feat/b")),
    "https://github.com/org/repo/blob/feat/b/dir/a%20%281%29.ts",
  )
  assert_eq(page_md_github_file_url("org/repo", "a.ts", Some("")), "https://github.com/org/repo/blob/HEAD/a.ts")
  assert_eq(page_md_github_file_url("org/repo", "a.ts", None), "https://github.com/org/repo/blob/HEAD/a.ts")

  assert_true(page_md_github_file_from_url_parts("http:", "github.com", "o/r/blob/main/a.ts") is None)
  assert_true(page_md_github_file_from_url_parts("https:", "example.com", "o/r/blob/main/a.ts") is None)
  assert_true(page_md_github_file_from_url_parts("https:", "github.com", "o/r/blob/main") is None)
  assert_true(page_md_github_file_from_url_parts("https:", "github.com", "o/r/tree/main/a.ts") is None)
  assert_true(page_md_github_file_from_url_parts("https:", "github.com", "o/r/blob/%ZZ/a.ts") is None)
  assert_true(page_md_github_file_from_url_parts("https:", "www.github.com", "o/r/blob/main/dir/a.ts") is Some(_))

  let refs = page_md_github_file_references(
    "[a](xmatrix:github-file/o/r/x.ts) [b](xmatrix:github-file/o/r/x.ts) [c](xmatrix:github-file/o/r/%ZZ)",
  )
  assert_eq(refs.length(), 1)

  // Media & file refs
  let sha = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  let mtypes : FixedArray[MbtTailKv] = [
    { key: "png", value: "image/png" },
    { key: "mp4", value: "video/mp4" },
  ]
  assert_true(page_md_media_file("notahash.png", mtypes) is None)
  assert_true(page_md_media_file(sha + ".xyz", mtypes) is None)
  let mf = page_md_media_file(sha + ".mp4", mtypes).unwrap()
  assert_eq(mf.video, true)
  assert_true(page_md_parse_scheme_media("other:" + sha + ".png", "xmatrix:page-media/", mtypes) is None)
  assert_true(page_md_parse_scheme_media("xmatrix:page-media/" + sha + ".png", "xmatrix:page-media/", mtypes) is Some(_))
  assert_eq(page_md_media_reference("xmatrix:page-media/", sha, Some("png"), mtypes), Some("xmatrix:page-media/" + sha + ".png"))
  assert_eq(page_md_media_reference("xmatrix:page-media/", sha, None, mtypes), None)
  assert_eq(page_md_media_reference("xmatrix:page-media/", "bad", Some("png"), mtypes), None)
  let mrefs = page_md_media_references(
    "![](xmatrix:page-media/" + sha + ".png) ![](xmatrix:page-media/" + sha + ".xyz)",
    "xmatrix:page-media/",
    mtypes,
  )
  assert_eq(mrefs.length(), 1)
  assert_true(page_md_parse_scheme_file("other:" + sha + ".pdf", "xmatrix:page-file/") is None)
  assert_true(page_md_parse_scheme_file("xmatrix:page-file/" + sha + ".pdf", "xmatrix:page-file/") is Some(_))
  let frefs = page_md_file_references(
    "[doc](xmatrix:page-file/" + sha + ".pdf)",
    "xmatrix:page-file/",
  )
  assert_eq(frefs.length(), 1)
  assert_eq(page_md_media_ref_id("page-media", "p1", sha), "page-media:p1:" + sha)

  // Block ID resolution across all 6 branches
  assert_eq(
    page_md_resolve_block_id("section:intro", true, "intro", 1, ["b1", "b2"], ["intro", "intro"], [0, 1], ["intro", "intro"], [0, 1], ["b1", "b2"]),
    "b2",
  )
  assert_eq(
    page_md_resolve_block_id("section:plain", true, "plain", 0, ["b1"], ["raw"], [0], ["plain"], [0], ["b1"]),
    "b1",
  )
  assert_eq(
    page_md_resolve_block_id("section:raw~5", true, "raw", 4, ["b1"], ["raw"], [0], ["other"], [0], ["b1"]),
    "b1",
  )
  assert_eq(
    page_md_resolve_block_id("section:plain~5", true, "plain", 4, ["b1"], ["raw"], [0], ["plain"], [0], ["b1"]),
    "b1",
  )
  assert_eq(
    page_md_resolve_block_id("section:missing", true, "missing", 0, ["b1"], ["raw"], [0], ["raw"], [0], ["b1"]),
    "missing",
  )
  assert_eq(
    page_md_resolve_block_id("B1", false, "", 0, [], [], [], [], [], ["b1"]),
    "b1",
  )
  assert_eq(
    page_md_resolve_block_id("custom-id", false, "", 0, [], [], [], [], [], ["b1"]),
    "custom-id",
  )
}

///|
test "routing_tail full branch coverage" {
  // Harness labels covering all short_routing_label branches + agentType + launcherNames + non-object
  let presets_json = "[{\"id\":\"grok\",\"displayName\":\"G\"},{\"id\":\"kimi\",\"displayName\":\"K\"},{\"id\":\"copilot\",\"displayName\":\"C\"},{\"id\":\"gemini\",\"displayName\":\"Ge\"},{\"id\":\"kiro\",\"displayName\":\"Ki\"},{\"id\":\"hermes\",\"displayName\":\"H\"},{\"id\":\"qoder\",\"displayName\":\"Q\"},{\"id\":\"codebuddy\",\"displayName\":\"CB\"},{\"id\":\"droid\",\"displayName\":\"D\"},{\"id\":\"trae\",\"displayName\":\"T\"},{\"id\":\"antigravity\",\"displayName\":\"A\"},{\"id\":\"autohand\",\"displayName\":\"Au\"},{\"id\":\"deepseek\",\"displayName\":\"DS\"},{\"id\":\"claude\",\"displayName\":\"Claude Code\",\"agentType\":\"claude-code\",\"launcherNames\":[\"claude\",\"cc\",123]},{\"displayName\":\"missingId\"},42]"
  let entries = routing_build_harness_label_entries(presets_json)
  assert_true(entries.length() >= 15)
  assert_eq(routing_build_harness_label_entries("not-json").length(), 0)

  // Visible choice indices
  let vis = routing_visible_choice_indices(
    sentinel("[{\"excluded\":[\"machine_mismatch\"]},{\"excluded\":[\"disabled\"]},{\"excluded\":[\"harness_mismatch\"]},42,{}]"),
  )
  assert_eq(vis.length(), 3)
  assert_eq(routing_visible_choice_indices(sentinel("null")).length(), 0)

  // Model catalog observation
  assert_true(routing_model_catalog_observation_json(sentinel("[]"), false, 0.0, 1000.0) is None)
  assert_true(routing_model_catalog_observation_json(sentinel("[]"), true, 2000.0, 1000.0) is None)
  assert_true(routing_model_catalog_observation_json(sentinel("[]"), true, 0.0, 86_400_000.0) is None)
  assert_true(routing_model_catalog_observation_json(sentinel("[]"), true, 1000.0, 2000.0) is None)
  let obs = routing_model_catalog_observation_json(
    sentinel("[{\"id\":\"m1\",\"model\":\"m1\",\"displayName\":\"M1\"}]"),
    true,
    1000.0,
    2000.0,
  )
  assert_true(obs is Some(_))

  // Windowless / balance fallback
  assert_true(routing_evaluate_windowless_fallback_json(true, 1000.0, 2000.0, true, true, false, false, false, true) is None)
  assert_true(routing_evaluate_windowless_fallback_json(false, 1000.0, 1_000_000.0, true, true, false, false, false, true) is None)
  assert_true(routing_evaluate_windowless_fallback_json(false, 1000.0, 2000.0, false, false, false, false, true, false) is Some(_))
  assert_true(routing_evaluate_windowless_fallback_json(false, 1000.0, 2000.0, true, false, false, false, false, true) is None)
  assert_true(routing_evaluate_windowless_fallback_json(false, 1000.0, 2000.0, true, true, false, false, false, true) is Some(_))
  assert_true(routing_evaluate_windowless_fallback_json(false, 1000.0, 2000.0, true, true, true, false, false, false) is Some(_))
  assert_true(routing_evaluate_windowless_fallback_json(false, 1000.0, 2000.0, true, true, true, true, false, false) is Some(_))

  // Max expiry & provider observation
  assert_eq(routing_format_max_expiry_iso([]), None)
  assert_eq(routing_format_max_expiry_iso([1000.0, 5000.0, 2000.0]), Some("1970-01-01T00:00:05.000Z"))
  assert_true(routing_format_provider_observation_json(50.0, 1000.0, 2000.0).contains("\"provider\""))

  // Quota probe usage windows normalization
  let norm_unscoped = quota_probe_normalize_usage_windows_json(
    sentinel("[{\"window\":\"5h\",\"percent\":25,\"reset_at\":\"2026-01-01T00:00:00Z\"},{\"label\":\"7d\",\"percent\":10,\"resetAt\":\"2026-01-02T00:00:00Z\"},42]"),
    false,
  )
  assert_true(norm_unscoped.contains("\"usedPercent\":25"))
  let norm_scoped = quota_probe_normalize_usage_windows_json(
    sentinel("[{\"percent\":10,\"scope\":\"  \"},{\"percent\":20,\"scope\":\"Opus\"}]"),
    true,
  )
  assert_true(norm_scoped.contains("\"scope\":\"Opus\""))
  assert_eq(quota_probe_normalize_usage_windows_json(sentinel("null"), false), "[]")
  let to_probe = quota_probe_usage_windows_json(
    sentinel("[{\"label\":\"5h\",\"usedPercent\":80,\"refused\":true},42]"),
  )
  assert_true(to_probe.contains("\"percent\":80") && !to_probe.contains("refused"))
  assert_eq(quota_probe_usage_windows_json(sentinel("null")), "[]")

  // Verdict only & build record
  assert_eq(quota_probe_is_verdict_only(sentinel("{}"), false, false), false)
  assert_eq(quota_probe_is_verdict_only(sentinel("{}"), true, true), false)
  assert_eq(quota_probe_is_verdict_only(sentinel("{\"quotaUsages\":[],\"scopedQuotaUsages\":[]}"), true, false), true)
  assert_eq(quota_probe_is_verdict_only(sentinel("{\"quotaUsages\":[1]}"), true, false), false)
  assert_eq(quota_probe_is_verdict_only(sentinel("{\"quotaUsages\":\"bad\"}"), true, false), false)
  assert_eq(quota_probe_is_verdict_only(sentinel("{\"scopedQuotaUsages\":\"bad\"}"), true, false), false)
  assert_eq(quota_probe_is_verdict_only(sentinel("null"), true, false), false)

  assert_true(quota_probe_build_record_json(sentinel("{}"), 1000.0, 2000.0, None, None, None) is None)
  assert_true(quota_probe_build_record_json(sentinel("null"), 1000.0, 2000.0, Some("{}"), None, None) is None)
  let rec_built = quota_probe_build_record_json(
    sentinel("{\"quotaUsages\":[{\"label\":\"5h\",\"percent\":20}],\"scopedQuotaUsages\":[{\"scope\":\"S\",\"percent\":30}]}"),
    1000.0,
    2000.0,
    Some("{\"value\":80}"),
    Some("2026-01-01T00:00:00.000Z"),
    Some("{\"allowed\":true}"),
  )
  assert_true(rec_built is Some(_))
  assert_true(
    quota_probe_build_record_json(
      sentinel("{\"scopedQuotaUsages\":[]}"),
      1000.0,
      2000.0,
      Some("{bad"),
      None,
      Some("{bad"),
    )
    is Some(_),
  )

  // Account part expiry & target harness
  assert_eq(quota_probe_account_part_expiry(Some("2026-01-01T00:00:00.000Z"), 0.0), "2026-01-01T00:00:00.000Z")
  assert_eq(quota_probe_account_part_expiry(None, 0.0), "1970-01-01T00:15:00.000Z")
  assert_eq(quota_probe_extract_target_harness("registration:claude"), "claude")
  assert_eq(quota_probe_extract_target_harness("other"), "")

  // Refusal target resolution
  let sum_ok : @collab_routing.MbtRefusalAttributionSummary = {
    wantedUnresolved: false,
    candidateCount: 1,
    usedUpCount: 1,
    hasAccountUsedUp: true,
    distinctUsedUpScopes: 1,
    soleCandidateIsAccount: true,
    soleCandidateIndex: 0,
    soleCandidateScope: "account",
    firstUsedUpIsAccount: false,
    firstUsedUpIndex: 1,
    firstUsedUpScope: "Opus",
    accountUsedUpIndex: 0,
  }
  let sum_neg : @collab_routing.MbtRefusalAttributionSummary = {
    ..sum_ok,
    soleCandidateIndex: -1,
    firstUsedUpIndex: -1,
    accountUsedUpIndex: -1,
  }
  assert_eq(quota_probe_resolve_refusal_target("sole_candidate", sum_ok).ok, true)
  assert_eq(quota_probe_resolve_refusal_target("sole_candidate", sum_neg).ok, false)
  assert_eq(quota_probe_resolve_refusal_target("sole_used_up", sum_ok).scope, "Opus")
  assert_eq(quota_probe_resolve_refusal_target("uniform_scope_used_up", sum_neg).ok, false)
  assert_eq(quota_probe_resolve_refusal_target("account_used_up", sum_ok).is_account, true)
  assert_eq(quota_probe_resolve_refusal_target("account_used_up", sum_neg).ok, false)
  assert_eq(quota_probe_resolve_refusal_target("none", sum_ok).ok, false)

  // Apply refusal update
  let upd1 = quota_probe_apply_refusal_update_json(
    sentinel("{\"windows\":[{\"label\":\"5h\",\"usedPercent\":50},42],\"scoped\":{\"windows\":[{\"scope\":\"S\",\"usedPercent\":10}]}}"),
    true,
    0,
  )
  assert_true(upd1.windows_json.contains("\"refused\":true"))
  assert_true(upd1.scoped_json is Some(_))
  let upd2 = quota_probe_apply_refusal_update_json(
    sentinel("{\"windows\":[42]}"),
    true,
    0,
  )
  assert_eq(upd2.scoped_json, None)
  let upd3 = quota_probe_apply_refusal_update_json(sentinel("null"), true, 0)
  assert_eq(upd3.windows_json, "[]")

  // Build usage & assemble record with windows & rebuild merged window
  let usage_json = quota_probe_build_usage_for_windows_json(
    "2026-01-01T00:00:00.000Z",
    sentinel("[{\"usedPercent\":50}]"),
    Some(sentinel("[{\"scope\":\"S\",\"usedPercent\":60}]")),
    Some(sentinel("{\"allowed\":true}")),
  )
  assert_true(usage_json.contains("\"scopedQuotaUsages\""))
  let _ = quota_probe_build_usage_for_windows_json(
    "2026-01-01T00:00:00.000Z",
    sentinel("[]"),
    None,
    Some(sentinel("{\"\u0000$xm\":\"u\"}")),
  )
  assert_true(
    quota_probe_assemble_record_with_windows_json("t", sentinel("[]"), None, None, None, None) is None,
  )
  assert_true(
    quota_probe_assemble_record_with_windows_json(
      "t",
      sentinel("[]"),
      Some(sentinel("[]")),
      Some(sentinel("{\"value\":50}")),
      Some(sentinel("{\"allowed\":true}")),
      Some("exp"),
    )
    is Some(_),
  )
  assert_true(
    quota_probe_assemble_record_with_windows_json(
      "t",
      sentinel("[]"),
      Some(sentinel("[]")),
      Some(sentinel("{\"\u0000$xm\":\"u\"}")),
      Some(sentinel("{\"\u0000$xm\":\"u\"}")),
      None,
    )
    is Some(_),
  )
  assert_true(
    quota_probe_rebuild_merged_window_json(sentinel("{\"label\":\"5h\",\"usedPercent\":10,\"refused\":true}"), 90.0, true)
      .contains("\"usedPercent\":90"),
  )
  assert_true(
    !quota_probe_rebuild_merged_window_json(sentinel("{\"label\":\"5h\",\"usedPercent\":10,\"refused\":true}"), 90.0, false)
      .contains("refused"),
  )
  assert_eq(quota_probe_rebuild_merged_window_json(sentinel("null"), 10.0, false), "{}")
}

///|
test "collaborator_tail parse, facts, reconcile, birthplace, written commands, and scanners" {
  // Parse declaration & reconcile (self & channel) + format
  let parsed_decl = collab_parse_declaration_json("@claude:1 machine:mac model:opus effort:high repo:a/b pwd:/tmp goal:\"ship\" param:x=1\n@bad line")
  assert_true(parsed_decl.contains("\"facts\""))
  let self_decl = collab_parse_reconcile_declaration_json(
    "self machine:mac model:opus effort:high repo:a/b pwd:/tmp goal:\"ship\"",
    "self",
    ["machine", "model", "effort", "repo", "pwd", "goal"],
  )
  assert_true(self_decl.contains("\"scope\":\"self\""))
  let chan_decl = collab_parse_reconcile_declaration_json(
    "@claude:1 model:opus",
    "self",
    ["model"],
  )
  assert_true(chan_decl.contains("\"scope\":\"channel\""))
  let fmt = collab_format_declaration_json(
    sentinel("[{\"agent\":\"claude\",\"ordinal\":1,\"instanceId\":\"i1\",\"machine\":\"m\",\"model\":\"opus\",\"effort\":\"high\",\"repo\":\"a/b\",\"pwd\":\"/tmp\",\"goal\":\"g\",\"parameters\":{\"k\":\"v\",\"bad\":1},\"sourceLine\":1},42]"),
  )
  assert_true(fmt.contains("@claude:1"))
  assert_eq(collab_format_declaration_json(sentinel("null")), "")

  // Facts from presence & instances (covering sorting, fallbacks, non-agent, non-resident, bad ordinal, hostname/machineId/goal/managedWorkspace/rest/working)
  let machines_j = sentinel("[{\"id\":\"m1\",\"displayName\":\"Laptop\"},{\"machineId\":\"m2\",\"name\":\"Server\"},{\"id\":\"\"},42]")
  let presence_j = sentinel("{\"h1\":{\"kind\":\"human\"},\"a1\":{\"kind\":\"agent\",\"label\":\"Claude\",\"instances\":[{\"id\":\"i2\",\"channelInstanceId\":\"2\",\"status\":\"busy\",\"machineId\":\"m1\",\"pendingModel\":\"opus\",\"pendingEffort\":\"high\",\"goal\":{\"active\":true,\"objective\":\"ship\"},\"repository\":\"o/r\",\"cwd\":\"/p\",\"managedWorkspace\":false},{\"id\":\"i1\",\"channelInstanceId\":\"1\",\"status\":\"offline\",\"rest\":\"sleeping\",\"hostname\":\"box\",\"model\":\"sonnet\",\"effort\":\"low\",\"goal\":{\"active\":false,\"objective\":\"no\"},\"managedWorkspace\":true,\"runtimeState\":{\"status\":\"running\"}},{\"id\":\"i3\",\"channelInstanceId\":\"0\",\"status\":\"online\"},{\"id\":\"i4\",\"channelInstanceId\":\"1\",\"status\":\"offline\"},42]},\"a2\":{\"kind\":\"agent\",\"label\":\"\",\"instances\":[{\"id\":\"i5\",\"channelInstanceId\":\"3\",\"label\":\"\",\"status\":\"online\",\"machineId\":\"\"}]},\"bad\":42}")
  let pfacts = collab_facts_from_presence_json(presence_j, machines_j)
  assert_true(pfacts.contains("\"ordinal\":1"))
  assert_eq(collab_facts_from_presence_json(sentinel("null"), sentinel("null")), "[]")

  let insts_j = sentinel("[{\"id\":\"i2\",\"channelInstanceId\":\"2\",\"agentName\":\"Codex\",\"status\":\"online\",\"machineId\":\"m3\",\"hostname\":\"h3\"},{\"id\":\"i1\",\"channelInstanceId\":\"1\",\"agentName\":\"\",\"label\":\"L1\",\"status\":\"online\"},{\"id\":\"i3\",\"channelInstanceId\":\"3\",\"agentName\":\"\",\"label\":\"\",\"status\":\"online\"},{\"id\":\"i4\",\"channelInstanceId\":\"bad\",\"status\":\"online\"},{\"id\":\"i5\",\"channelInstanceId\":\"4\",\"status\":\"offline\"},42]")
  let ifacts = collab_facts_from_instances_json(insts_j, machines_j)
  assert_true(ifacts.contains("\"ordinal\":1"))
  assert_eq(collab_facts_from_instances_json(sentinel("[]"), machines_j), "[]")
  assert_eq(collab_facts_from_instances_json(sentinel("null"), machines_j), "[]")

  // Reconcile transitions & finalize (spawn, dedup spawn, unknown slot error, handoff, reconfigure set/clear, stop)
  let base_j = sentinel("[{\"agent\":\"claude\",\"ordinal\":1,\"instanceId\":\"id1\",\"model\":\"sonnet\",\"effort\":\"low\",\"goal\":\"old\"},{\"agent\":\"codex\",\"ordinal\":2,\"instanceId\":\"id2\"}]")
  let prev_j = sentinel("[{\"agent\":\"claude\",\"ordinal\":1,\"model\":\"sonnet\",\"effort\":\"low\"},{\"agent\":\"gemini\"}]")
  let next_j = sentinel("[{\"agent\":\"gemini\"},{\"agent\":\"gemini\"},{\"agent\":\"codex\",\"ordinal\":1},{\"agent\":\"claude\",\"ordinal\":2,\"model\":\"opus\",\"effort\":\"high\",\"goal\":\"new\"},{\"agent\":\"claude\",\"ordinal\":99,\"sourceLine\":4}]")
  let preps = collab_prepare_reconcile_transitions(base_j, Some(prev_j), next_j)
  assert_eq(preps.length(), 5)
  let fin_err = collab_finalize_reconcile_json(
    base_j,
    Some(prev_j),
    [1, 2, 99],
    ["none", "stop", "stop"],
    next_j,
    ["spawn", "spawn", "handoff", "reconfigure", "error_unknown_slot"],
    preps,
    true,
  )
  assert_true(fin_err.contains("Unknown instance slot"))
  let next_ok_j = sentinel("[{\"agent\":\"gemini\"},{\"agent\":\"gemini\"},{\"agent\":\"codex\",\"ordinal\":1},{\"agent\":\"claude\",\"ordinal\":2}]")
  let preps_ok = collab_prepare_reconcile_transitions(base_j, None, next_ok_j)
  let clear_preps : FixedArray[MbtCollabTransitionPrep] = [
    preps_ok[0],
    preps_ok[1],
    preps_ok[2],
    {
      in_prev_scope: true,
      has_ordinal: true,
      identity_changed: false,
      config_changed: true,
      model_changed: true,
      model_cleared: true,
      effort_changed: true,
      effort_cleared: true,
      goal_changed: true,
    },
  ]
  let fin_ok = collab_finalize_reconcile_json(
    base_j,
    Some(prev_j),
    [1, 2],
    ["none", "stop"],
    next_ok_j,
    ["spawn", "spawn", "handoff", "reconfigure"],
    clear_preps,
    true,
  )
  assert_true(fin_ok.contains("\"handoff\"") && fin_ok.contains("\"reconfigure\"") && fin_ok.contains("\"stop\"") && fin_ok.contains("\"spawn\""))
  // Reconfigure non-cleared with explicit values + non-ordinal skip
  let next_set_j = sentinel("[{\"agent\":\"claude\",\"ordinal\":1,\"model\":\"opus\",\"effort\":\"high\",\"goal\":\"g2\"},{\"agent\":\"claude\",\"ordinal\":55},{\"agent\":\"claude\"}]")
  let preps_set = collab_prepare_reconcile_transitions(base_j, None, next_set_j)
  let _ = collab_finalize_reconcile_json(
    base_j,
    None,
    [],
    [],
    next_set_j,
    ["reconfigure", "reconfigure", "reconfigure"],
    preps_set,
    false,
  )

  // Birthplace prepare & finalize
  assert_eq(collab_prepare_birthplace_delta(sentinel("null"), sentinel("[]"), sentinel("[]"), sentinel("[]"), sentinel("[]")).length(), 0)
  let empty_bp = collab_prepare_birthplace_delta(sentinel("[{\"agent\":\"claude\",\"ordinal\":1}]"), sentinel("[]"), sentinel("[]"), sentinel("[]"), sentinel("[]"))
  assert_eq(empty_bp[0].skip, true)
  let born_j = sentinel("[{\"instanceId\":\"id1\",\"agent\":\"claude\",\"ordinal\":1,\"model\":\"sonnet\",\"effort\":\"low\",\"goal\":\"g1\"},{\"instanceId\":\"id2\",\"agent\":\"codex\",\"ordinal\":2,\"selectionIndex\":0,\"machine\":\"m1\"},{\"instanceId\":\"id3\",\"agent\":\"gemini\",\"ordinal\":3,\"selectionIndex\":1.5},{\"instanceId\":\"id4\",\"agent\":\"cursor\",\"ordinal\":4,\"selectionIndex\":0},42]")
  let prev_b = sentinel("[{\"ordinal\":1,\"text\":\"@claude:1 model:sonnet\",\"harness\":\"claude\",\"tags\":{\"model\":\"sonnet\"}},42]")
  let next_b = sentinel("[{\"ordinal\":1,\"text\":\"@claude:1 model:opus\",\"harness\":\"claude\",\"tags\":{\"model\":\"opus\",\"effort\":\"high\",\"goal\":\"g2\"}},42]")
  let prev_u = sentinel("[{\"text\":\"@codex\",\"harness\":\"codex\",\"tags\":{}},{\"text\":\"@cursor\",\"harness\":\"cursor\",\"tags\":{}},42]")
  let next_u = sentinel("[{\"text\":\"@codex model:o3\",\"harness\":\"codex\",\"tags\":{\"model\":\"o3\",\"machine\":\"m2\",\"effort\":\"max\",\"repo\":\"a/b\",\"pwd\":\"/p\",\"goal\":\"g\"},\"resolvedParameters\":{\"a\":\"b\"}},{\"text\":\"@cursor bad\",\"harness\":\"cursor\",\"tags\":{},\"hasError\":true},42]")
  let bp_preps = collab_prepare_birthplace_delta(born_j, prev_b, next_b, prev_u, next_u)
  assert_eq(bp_preps.length(), 5)
  let bp_fin = collab_finalize_birthplace_delta_json(
    born_j,
    bp_preps,
    ["reconfigure", "handoff", "none", "none", "none"],
    [false, false, false, false, false],
  )
  assert_true(bp_fin.contains("\"reconfigure\"") && bp_fin.contains("\"handoff\""))
  // Birthplace stop & cleared reconfigure & unbound removed & fallback locate
  let born2 = sentinel("[{\"instanceId\":\"i1\",\"agent\":\"claude\",\"ordinal\":1,\"selectionIndex\":0},{\"instanceId\":\"i2\",\"agent\":\"codex\",\"ordinal\":2,\"selectionIndex\":0}]")
  let bp2 = collab_prepare_birthplace_delta(
    born2,
    sentinel("[]"),
    sentinel("[]"),
    sentinel("[{\"text\":\"@claude\",\"harness\":\"claude\",\"tags\":{\"model\":\"m\"}},{\"text\":\"@codex\",\"harness\":\"codex\",\"tags\":{}}]"),
    sentinel("[{\"text\":\"@codex\",\"harness\":\"codex\",\"tags\":{}}]"),
  )
  let bp2_mod : FixedArray[MbtBirthplacePrepItem] = [
    bp2[0],
    {
      ..bp2[1],
      model_changed: true,
      model_cleared: true,
      effort_changed: true,
      effort_cleared: true,
      goal_changed: true,
      goal_cleared: true,
    },
  ]
  let bp2_fin = collab_finalize_birthplace_delta_json(born2, bp2_mod, ["stop", "reconfigure"], [false, false])
  assert_true(bp2_fin.contains("\"stop\"") && bp2_fin.contains("null"))
  assert_eq(collab_finalize_birthplace_delta_json(sentinel("null"), [], [], []), "{\"actions\":[],\"modifiedSummonTexts\":[]}")

  // Written block commands assembly with dedup + collab & norn fences
  let md = "@claude:1 model:opus\n```collaborators\n@claude:1\n@codex:2\n```\n```norn\nask @dan\n```"
  let lines : FixedArray[String] = ["@claude:1 model:opus", "```collaborators", "@claude:1", "@codex:2", "```", "```norn", "ask @dan", "```"]
  let cmds = collab_assemble_written_commands(
    md,
    ["summon", "summon"],
    ["summon", "summon"],
    [0, 5],
    [20, 15],
    [false, true],
    lines,
    [{ startLine: 1, endLine: 4 }],
    [{ startLine: 5, endLine: 7 }],
  )
  assert_eq(cmds.length(), 3)

  // Bound declaration head scanner & summon head classifier
  assert_eq(collab_scan_bound_declaration_heads("").length(), 0)
  let heads = collab_scan_bound_declaration_heads("@! @bad @claude:0 @claude:99999999999999 @claude:12 \uFF20codex_2.a-b:3 @")
  assert_eq(heads.length(), 2)
  assert_eq(heads[0].agent, "claude")
  assert_eq(heads[0].ordinal, 12)
  assert_eq(heads[1].ordinal, 3)

  let sh1 = collab_classify_summon_head("@auto? model:opus", 0, "@auto? model:opus", false, false, 0)
  assert_eq(sh1.is_auto, true)
  assert_eq(sh1.harness, None)
  let sh2 = collab_classify_summon_head("@claude? model:opus", 0, "@claude? model:opus", false, false, 0)
  assert_eq(sh2.harness, Some("claude"))
  let sh3 = collab_classify_summon_head("@model:opus", 0, "@model:opus", true, true, 11)
  assert_eq(sh3.head_end, 11)
  let sh4 = collab_classify_summon_head("@?", 0, "@?", false, false, 0)
  assert_eq(sh4.harness, None)
}

///|
test "page_doc_tail ProseMirror->mdast, sections, headings, spans, carry copies, empty paragraphs" {
  // Invalid JSON / unsupported block
  assert_eq(page_doc_pm_to_mdast_json(""), "")
  assert_eq(page_doc_pm_to_mdast_json("{\"type\":\"unknown\"}"), "")

  // Rich document covering all node types & mark run-length sorting & trimming
  let pm_doc = "{\"type\":\"doc\",\"content\":[{\"type\":\"heading\",\"attrs\":{\"level\":2},\"content\":[{\"type\":\"text\",\"text\":\"  Hello \",\"marks\":[{\"type\":\"strong\"},{\"type\":\"em\"},{\"type\":\"strong\"}]},{\"type\":\"text\",\"text\":\"world\",\"marks\":[{\"type\":\"em\"},{\"type\":\"link\",\"attrs\":{\"href\":\"https://a.test\",\"title\":\"T\"}}]},{\"type\":\"text\",\"text\":\"x\",\"marks\":[{\"type\":\"strike\"},{\"type\":\"code\"}]},{\"type\":\"image\",\"attrs\":{\"src\":\"i.png\",\"alt\":\"alt\",\"title\":\"it\"}},{\"type\":\"markdown_inline\",\"attrs\":{\"source\":\"<kbd>K</kbd>\"}},{\"type\":\"hard_break\"}]},{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"   \"},{\"type\":\"hard_break\"}]},{\"type\":\"horizontal_rule\"},{\"type\":\"blockquote\",\"content\":[{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"q  \"}]}]},{\"type\":\"code_block\",\"attrs\":{\"language\":\"ts meta1 meta2\"},\"content\":[{\"type\":\"text\",\"text\":\"let x = 1\"},{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"!\"}]}]},{\"type\":\"code_block\",\"attrs\":{\"language\":\"\"},\"content\":[]},{\"type\":\"markdown\",\"content\":[{\"type\":\"text\",\"text\":\"<div>raw</div>\"}]},{\"type\":\"bullet_list\",\"attrs\":{\"tight\":false},\"content\":[{\"type\":\"list_item\",\"attrs\":{\"checked\":true},\"content\":[{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"item\"}]}]}]},{\"type\":\"ordered_list\",\"attrs\":{\"order\":3,\"tight\":true},\"content\":[{\"type\":\"list_item\",\"attrs\":{},\"content\":[{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"three\"}]}]}]},{\"type\":\"table\",\"content\":[{\"type\":\"table_row\",\"content\":[{\"type\":\"table_header\",\"attrs\":{\"align\":\"center\"},\"content\":[{\"type\":\"text\",\"text\":\"H\"}]},{\"type\":\"table_header\",\"attrs\":{},\"content\":[{\"type\":\"text\",\"text\":\"H2\"}]}]},{\"type\":\"table_row\",\"content\":[{\"type\":\"table_cell\",\"content\":[{\"type\":\"text\",\"text\":\"C\"}]}]}]},{\"type\":\"unknown\"}]}"
  let mdast = page_doc_pm_to_mdast_json(pm_doc)
  assert_true(mdast.contains("\"thematicBreak\"") && mdast.contains("\"tableCell\"") && mdast.contains("\"inlineCode\""))
  // Single block serialization
  let single = page_doc_pm_to_mdast_json("{\"type\":\"paragraph\",\"content\":[{\"type\":\"text\",\"text\":\"  hi  \"}]}")
  assert_true(single.contains("\"hi\""))

  // Changed block sections (modified, added, removed)
  let ch = page_doc_changed_block_sections("# A\nold\n# B\nstay\n# C\ngone", "# A\nnew\n# B\nstay\n# D\nadded")
  assert_eq(ch.length(), 3)

  // Duplicate heading numbering
  let numbered = page_doc_number_headings(["a", "a", "b"], ["A", "A", "B"], [1, 2, 2], [0, 10, 20])
  assert_eq(numbered[0].id, "a")
  assert_eq(numbered[1].id, "a-1")

  // Source span mapping (LF & CRLF including out-of-range)
  let sp1 = page_doc_map_source_spans(4, [1], [2], [0, 1, 1, 2], false, [])
  assert_eq(sp1.sources[1], 0)
  assert_eq(sp1.ends[2], 2)
  let sp2 = page_doc_map_source_spans(4, [1], [2], [0, 1, 99, 100], true, [0, 2, 3])
  assert_eq(sp2.sources[1], 0)
  assert_eq(sp2.sources[2], -1)

  // Offset changes JSON
  let shifted = page_doc_offset_changes_json(
    "[{\"kind\":\"added\",\"from\":1,\"to\":3,\"block\":false},{\"kind\":\"removed\",\"at\":2,\"text\":\"x\",\"block\":false},42]",
    10,
  )
  assert_true(shifted.contains("\"from\":11") && shifted.contains("\"at\":12"))

  // Carry copies (units & tokens)
  let ucopies = page_doc_plan_carry_unit_copies([0, 10, 20], [10, 10, 5], [0, 12, 22], [1, 1, 1, 1], 1)
  assert_eq(ucopies.length(), 6)
  let tcopies = page_doc_plan_carry_token_copies([1, 5, 9], [4, 8, 12], [2, 6, 10], [1, 1, 1, 1])
  assert_eq(tcopies.length(), 6)

  // Empty paragraph preservation check
  assert_eq(page_doc_plan_preserve_empty_checked([false], [false], ["a"], ["a"]).length(), 0)
  assert_eq(page_doc_plan_preserve_empty_checked([true], [false], [""], ["a"]).length(), 0)
  assert_eq(page_doc_plan_preserve_empty_checked([false, true], [true], ["a", ""], [""]).length(), 0)
  assert_true(
    page_doc_plan_preserve_empty_checked([false, true, false], [false, false], ["a", "", "b"], ["a", "b"]).length() >= 3,
  )
}

///|
test "misc_tail math, cbor, comments, notion, harness, admin, human, authority" {
  // Math token names (all 11 + default)
  for op = 1; op <= 12; op = op + 1 {
    let name = math_token_name(op)
    if op <= 11 { assert_true(name.length() > 0) } else { assert_eq(name, "") }
  }
  assert_eq(math_inline_tex_from_raw("$x+1$"), "x+1")
  assert_eq(math_inline_tex_from_raw("plain"), "plain")
  assert_eq(math_plan_standalone_promotions_json("bad"), "[]")
  let math_tree = "{\"type\":\"root\",\"children\":[{\"type\":\"paragraph\",\"children\":[{\"type\":\"text\",\"value\":\"  \"},{\"type\":\"inlineMath\",\"value\":\"a+b\",\"data\":{\"hProperties\":{\"data-math-raw\":\"$$a+b$$\"}}}]},{\"type\":\"paragraph\",\"children\":[{\"type\":\"inlineMath\",\"value\":\"x\",\"data\":{\"hProperties\":{\"data-math-raw\":\"$x$\"}}},{\"type\":\"text\",\"value\":\"after\"}]},{\"type\":\"blockquote\",\"children\":[{\"type\":\"paragraph\",\"children\":[{\"type\":\"inlineMath\",\"value\":\"y\",\"data\":{}}]},42]},{\"type\":\"paragraph\",\"children\":[42]}]}"
  let promos = math_plan_standalone_promotions_json(math_tree)
  assert_true(promos.contains("\"tex\":\"a+b\""))

  // CBOR helpers
  assert_true(cbor_application_tags_json().contains("60011"))
  assert_eq(cbor_parse_array_index(""), -1.0)
  assert_eq(cbor_parse_array_index("00"), -1.0)
  assert_eq(cbor_parse_array_index("-0"), -1.0)
  assert_eq(cbor_parse_array_index("12a"), -1.0)
  assert_eq(cbor_parse_array_index("4294967295"), -1.0)
  assert_eq(cbor_parse_array_index("0"), 0.0)
  assert_eq(cbor_parse_array_index("4294967294"), 4294967294.0)
  let pnode = cbor_make_primitive_node(4, false, 3.5, "", 0)
  assert_eq(pnode.kind, 4)

  // Comment resolver selection
  let insts = sentinel("[{\"id\":\"i1\",\"label\":\"c1\",\"agentName\":\"claude:1\",\"status\":\"online\"},{\"id\":\"i2\",\"agentName\":\"codex:1\"},42]")
  let thread = sentinel("[{\"senderKind\":\"agent\",\"senderInstanceId\":\"i1\",\"author\":\"claude:1\"},42]")
  let target = sentinel("{\"senderKind\":\"human\",\"author\":\"dan\"}")
  assert_eq(comment_select_resolver_json(insts, thread, target, ""), Some("c1"))
  assert_true(comment_select_resolver_json(sentinel("null"), sentinel("null"), sentinel("null"), "") is None)
  let listed = sentinel("[{\"name\":\"claude\",\"status\":\"online\"},{\"name\":\"codex\"},42]")
  assert_eq(comment_select_page_discussion_resolver_json(sentinel("[]"), listed, ""), Some("claude"))
  assert_true(comment_select_page_discussion_resolver_json(sentinel("null"), sentinel("null"), "") is None)

  // Notion splice
  assert_eq(notion_splice_asset_rewrites("abc", [], [], []), "abc")
  assert_eq(notion_splice_asset_rewrites("hello [a](x) world", [6], [12], ["![a](u)"]), "hello ![a](u) world")

  // Harness action availability
  assert_eq(harness_action_available_json(sentinel("null"), "install"), false)
  let mgmt = sentinel("{\"install\":{\"unix\":{\"command\":\"c\",\"args\":[]},\"windows\":null},\"update\":{\"unix\":null,\"windows\":{\"command\":\"w\",\"args\":[]}},\"uninstall\":{\"unix\":null,\"windows\":null},\"login\":{\"flow\":\"device_code\",\"logout\":{\"command\":\"lo\",\"args\":[]}},\"accountLogin\":{\"flow\":\"device_code\"},\"quotaRead\":\"sign_in_grant\",\"quotaReset\":true,\"autoUpdate\":{\"behavior\":\"manual\",\"controls\":[{\"kind\":\"flag\",\"disabled\":\"--no\"}]}}")
  assert_eq(harness_action_available_json(mgmt, "install"), true)
  assert_eq(harness_action_available_json(mgmt, "update"), true)
  assert_eq(harness_action_available_json(mgmt, "uninstall"), false)
  assert_eq(harness_action_available_json(mgmt, "logout"), true)
  assert_eq(harness_action_available_json(mgmt, "quota_reset"), true)
  assert_eq(harness_action_available_json(sentinel("{}"), "install"), false)

  // Admin numeric limits
  assert_eq(admin_numeric_limit_json("handle_backfill", sentinel("25")), 25)
  assert_eq(admin_numeric_limit_json("handle_backfill", sentinel("\"  \"")), 100)
  assert_eq(admin_numeric_limit_json("handle_backfill", sentinel("\"40\"")), 40)
  assert_eq(admin_numeric_limit_json("handle_backfill", sentinel("null")), 100)
  assert_eq(admin_numeric_limit_json("handle_backfill", sentinel("false")), 100)
  assert_eq(admin_numeric_limit_json("handle_backfill", sentinel("true")), 1)
  assert_eq(admin_numeric_limit_json("overview_row", sentinel("\"50\"")), 50)
  assert_true(admin_numeric_limit_json("overview_row", sentinel("\"\"")) > 0)
  assert_true(admin_numeric_limit_json("overview_row", sentinel("\"Infinity\"")) > 0)
  assert_true(admin_numeric_limit_json("overview_row", sentinel("\"abc\"")) > 0)
  assert_true(admin_numeric_limit_json("overview_row", sentinel("null")) > 0)
  assert_true(admin_numeric_limit_json("overview_row", sentinel("false")) > 0)
  assert_true(admin_numeric_limit_json("overview_row", sentinel("true")) > 0)
  assert_eq(admin_numeric_limit_json("overview_user", sentinel("100")), 100)
  assert_eq(admin_numeric_limit_json("overview_activity_days", sentinel("7")), 7)
  assert_eq(admin_numeric_limit_json("audit", sentinel("10")), 10)
  assert_true(admin_numeric_limit_json("audit", sentinel("[]")) > 0)

  // Human browser read answer URL filtering
  assert_true(human_parse_browser_read_answer_json(sentinel("null")) is None)
  assert_true(human_parse_browser_read_answer_json(sentinel("{\"refusal\":\"no\"}")) is Some(_))
  let ans_good = human_parse_browser_read_answer_json(
    sentinel("{\"title\":\"T\",\"href\":\"https://a.test\",\"text\":\"hi\",\"pages\":[{\"title\":\"P1\",\"href\":\"https://b.test/p\"},{\"title\":\"P2\",\"href\":\"about:blank\"},{\"title\":\"Bad1\",\"href\":\"not-a-url\"},{\"title\":\"Bad2\",\"href\":\"1http://bad\"},{\"title\":\"Bad3\",\"href\":\"http://\"},{\"title\":\"Bad4\",\"href\":\"h!://x\"},{\"title\":\"Bad5\",\"href\":\"x\"}]}"),
  )
  assert_true(ans_good is Some(_) && ans_good.unwrap().contains("https://b.test/p") && !ans_good.unwrap().contains("not-a-url"))
  let ans_all_bad = human_parse_browser_read_answer_json(
    sentinel("{\"title\":\"T\",\"href\":\"https://a.test\",\"text\":\"hi\",\"pages\":[{\"title\":\"Bad\",\"href\":\"http:///bad\"}]}"),
  )
  assert_true(ans_all_bad is Some(_) && !ans_all_bad.unwrap().contains("\"pages\""))

  // SQL IN list
  assert_eq(authority_sql_in_list(["online", "busy", "idle"]), "'online','busy','idle'")
}
