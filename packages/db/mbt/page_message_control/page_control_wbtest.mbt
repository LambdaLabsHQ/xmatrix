///|
test "page_control summary and revision validation" {
  let ok_set = validate_set_page_summary("  hello\t\nworld  ", 3.0)
  assert_eq(ok_set.ok, true)
  assert_eq(ok_set.text, "hello world")
  assert_eq(validate_set_page_summary("   ", 1.0).ok, false)
  assert_eq(validate_set_page_summary("ok", 0.0).ok, false)
  assert_eq(validate_set_page_summary("ok", 1.5).ok, false)
  // surrogate pair + >240 code points
  let long_s = String::make(241, 'a')
  assert_eq(validate_set_page_summary(long_s, 1.0).ok, false)
  assert_eq(validate_set_page_summary("hi 😀 there", 1.0).ok, true)
  assert_eq(utf8_byte_len("a\u{00E9}\u{4E2D}😀"), 10)
  assert_eq(utf8_byte_len(slice_str("😀", 0, 1) + "x"), 4)
  assert_eq(slice_str("abc", -1, 10), "abc")
  assert_eq(slice_str("abc", 5, 2), "")
  assert_eq(str_starts_with("a", "ab"), false)
  assert_eq(str_contains("abc", ""), true)
  assert_eq(str_contains("a", "ab"), false)
  assert_eq(is_nonneg_digits(""), false)
  assert_eq(is_positive_digits(""), false)
  assert_eq(is_positive_digits("01"), false)
  assert_eq(is_positive_digits("1a"), false)
  assert_eq(is_positive_digits("12"), true)
  assert_eq(parse_json_obj("") is None, true)
  assert_eq(parse_json_obj("[]") is None, true)
  assert_eq(parse_json_obj("{bad") is None, true)
  assert_eq(parse_json_arr("") is None, true)
  assert_eq(parse_json_arr("{}") is None, true)
  assert_eq(parse_json_arr("[bad") is None, true)

  let kinds : FixedArray[String] = ["decision", "action"]
  assert_eq(
    validate_record_page_summary("s", 1.0, false, "", "", kinds).ok,
    true,
  )
  assert_eq(
    validate_record_page_summary("", 1.0, false, "", "", kinds).ok,
    false,
  )
  assert_eq(
    validate_record_page_summary("s", 1.0, true, "decision", " done ", kinds).ok,
    true,
  )
  assert_eq(
    validate_record_page_summary("s", 1.0, true, "bad", "done", kinds).ok,
    false,
  )
  assert_eq(
    validate_record_page_summary("s", 1.0, true, "decision", "  ", kinds).ok,
    false,
  )
  assert_eq(compute_summary_result_from_revision(Some("4"), 6.0), 4.0)
  assert_eq(compute_summary_result_from_revision(Some("bad"), 6.0), 5.0)
  assert_eq(compute_summary_result_from_revision(None, 6.0), 5.0)
  assert_eq(clamp_page_list_limit(0.0, true, 12, 1, 50), 12)
  assert_eq(clamp_page_list_limit(99.0, true, 12, 1, 50), 50)
  assert_eq(clamp_page_list_limit(-5.0, true, 12, 1, 50), 1)
  assert_eq(clamp_page_list_limit(5.0, false, 12, 1, 50), 12)
  assert_eq(
    validate_human_revision_action("agent", "human_only", 2.0, false, "bad").error_status,
    403,
  )
  assert_eq(
    validate_human_revision_action("user", "human_only", 0.0, false, "bad").error_status,
    400,
  )
  assert_eq(
    validate_human_revision_action("user", "human_only", 3.9, true, "bad").revision,
    3.0,
  )
}

///|
test "page_control restricted filter, briefing, dream, pull request" {
  assert_eq(
    filter_personal_restricted_pages_json("bad", 0.0, 5, 10, "Untitled"),
    "[]",
  )
  let rows = "[{\"page_id\":\"p1\",\"parent_page_id\":null,\"access_mode\":\"restricted\",\"title\":\" Secret \",\"summary\":\" sum \",\"updated_at\":\"2026-01-02T00:00:00Z\",\"updated_ms\":200,\"head_revision\":2},{\"page_id\":\"p2\",\"parent_page_id\":\"p1\",\"access_mode\":\"open\",\"title\":\"\",\"summary\":\"\",\"updated_at\":\"2026-01-03T00:00:00Z\",\"updated_ms\":300,\"head_revision\":0},{\"page_id\":\"p3\",\"parent_page_id\":null,\"access_mode\":\"open\",\"title\":\"Open\",\"summary\":null,\"updated_at\":\"2026-01-04T00:00:00Z\",\"updated_ms\":400,\"head_revision\":1},123]"
  let filtered = filter_personal_restricted_pages_json(
    rows,
    100.0,
    2,
    10,
    "Untitled",
  )
  assert_eq(str_contains(filtered, "\"pageId\":\"p2\""), true)
  assert_eq(str_contains(filtered, "\"title\":\"Untitled\""), true)
  assert_eq(str_contains(filtered, "\"pageId\":\"p3\""), false)

  assert_eq(
    str_contains(
      plan_briefing_changes_json("bad", "[]", [], false, "Untitled"),
      "\"ends\":[]",
    ),
    true,
  )
  let btree = "[{\"page_id\":\"r\",\"parent_page_id\":null,\"title\":\"Root\",\"summary\":\"R sum\"},{\"page_id\":\"c\",\"parent_page_id\":\"r\",\"title\":null,\"summary\":null},99]"
  let bspans = "[{\"page_id\":\"c\",\"first\":2,\"last\":4},{\"page_id\":\"r\",\"first\":1,\"last\":1},99]"
  let bplan = plan_briefing_changes_json(btree, bspans, ["r", "c"], true, "Untitled")
  assert_eq(str_contains(bplan, "\"R sum\""), true)
  assert_eq(str_contains(bplan, "\"Untitled\""), true)

  assert_eq(
    str_contains(plan_dream_snapshot_selection_json("bad", 5, 10), "[]"),
    true,
  )
  let dtree = "[{\"page_id\":\"a\",\"parent_page_id\":null,\"access_mode\":\"open\",\"updated_ms\":10},{\"page_id\":\"b\",\"parent_page_id\":\"a\",\"access_mode\":\"open\",\"updated_ms\":20},{\"page_id\":\"c\",\"parent_page_id\":null,\"access_mode\":\"restricted\",\"updated_ms\":30},1]"
  let dplan = plan_dream_snapshot_selection_json(dtree, 1, 10)
  assert_eq(str_contains(dplan, "\"selectedIds\":[\"b\"]"), true)
  assert_eq(str_contains(dplan, "\"parentIds\":[\"a\"]"), true)

  let spent = collect_spent_one_shot_programs(["b", "a", "x"], ["a", "b"])
  assert_eq(spent.length(), 2)
  assert_eq(spent[0], "a")
  assert_eq(spent[1], "b")

  let pr_pages = "[{\"page_id\":\"p1\",\"parent_page_id\":null,\"access_mode\":\"open\",\"storage_mode\":\"blocks\",\"title\":null,\"public_id\":\"pub1\",\"public_slug\":\"s\",\"published_at\":\"2026-01-01T00:00:00Z\"},1]"
  let pr1 = evaluate_pull_request_page_plan(pr_pages, "p1", Some("section:intro"), 10)
  assert_eq(pr1.page_exists, true)
  assert_eq(pr1.needs_body, true)
  assert_eq(pr1.published, true)
  let pr2 = evaluate_pull_request_page_plan(pr_pages, "missing", None, 10)
  assert_eq(pr2.page_exists, false)
  assert_eq(pr2.restricted, true)
}

///|
test "page_control audience, public id, sharing, guests, links, agents" {
  let rows = "[{\"page_id\":\"pub\",\"parent_page_id\":null,\"access_mode\":\"open\",\"published_at\":\"2026-01-01\",\"public_id\":\"id1\",\"public_slug\":\"sl\"},{\"page_id\":\"mem\",\"parent_page_id\":null,\"access_mode\":\"restricted\",\"published_at\":null,\"public_id\":\"id2\",\"public_slug\":null},{\"page_id\":\"groot\",\"parent_page_id\":null,\"access_mode\":\"open\",\"published_at\":null,\"public_id\":\"id3\",\"public_slug\":null},{\"page_id\":\"gchild\",\"parent_page_id\":\"groot\",\"access_mode\":\"open\",\"published_at\":null,\"public_id\":\"id4\",\"public_slug\":null},{\"page_id\":\"gblock\",\"parent_page_id\":\"groot\",\"access_mode\":\"restricted\",\"published_at\":null,\"public_id\":\"id5\",\"public_slug\":null},1]"
  assert_eq(resolve_shared_read_audience(rows, "pub", [], [], 10).audience, "public")
  assert_eq(resolve_shared_read_audience(rows, "mem", ["mem"], [], 10).audience, "member")
  let gres = resolve_shared_read_audience(rows, "gchild", [], ["groot"], 10)
  assert_eq(gres.audience, "guest")
  assert_eq(gres.shared_through_page_id, Some("groot"))
  assert_eq(resolve_shared_read_audience(rows, "gblock", [], ["groot"], 10).audience, "none")

  assert_eq(decide_resolve_by_public_id(rows, "missing", "id1", false, [], 10).ok, false)
  assert_eq(decide_resolve_by_public_id(rows, "pub", "wrong", false, [], 10).ok, false)
  assert_eq(decide_resolve_by_public_id(rows, "mem", "id2", true, [], 10).audience, "member")
  assert_eq(decide_resolve_by_public_id(rows, "gchild", "id4", false, ["groot"], 10).audience, "guest")
  assert_eq(decide_resolve_by_public_id(rows, "pub", "id1", false, [], 10).audience, "public")
  assert_eq(decide_resolve_by_public_id(rows, "mem", "id2", false, [], 10).ok, false)

  assert_eq(project_page_sharing_json("bad", "p", "[]", "[]", 10, "Untitled") is None, true)
  assert_eq(project_page_sharing_json("[]", "p", "[]", "[]", 10, "Untitled") is None, true)
  let stree = "[{\"page_id\":\"p0\",\"parent_page_id\":null,\"access_mode\":\"restricted\",\"title\":\"Top\"},{\"page_id\":\"p1\",\"parent_page_id\":\"p0\",\"access_mode\":\"open\",\"title\":\"Mid\"},{\"page_id\":\"p2\",\"parent_page_id\":\"p1\",\"access_mode\":\"open\",\"title\":\"Leaf\",\"openToAll\":true,\"published_at\":\"2026-01-01\",\"public_id\":\"pid\",\"public_slug\":\"ps\",\"public_history_enabled\":true},1]"
  let people = "[{\"user_id\":\"u1\",\"access\":\"edit\",\"display_name\":\"Alice\",\"email\":\"a@b.c\"},{\"user_id\":\"u2\",\"access\":\"read\",\"display_name\":\"\",\"email\":\"b@b.c\"},{\"user_id\":\"u3\",\"access\":\"read\",\"display_name\":null,\"email\":null},1]"
  let guests = "[{\"email\":\"g@b.c\",\"created_at\":\"2026-01-01\",\"opened_at\":null},{\"email\":\"h@b.c\",\"created_at\":\"2026-01-01\",\"opened_at\":\"2026-01-02\"},1]"
  let sh = project_page_sharing_json(stree, "p2", people, guests, 10, "Untitled").unwrap()
  assert_eq(str_contains(sh, "\"pageId\":\"p0\""), true)
  assert_eq(str_contains(sh, "\"publicHistoryEnabled\":true"), true)

  assert_eq(validate_guest_emails_batch([], true, 20).ok, false)
  assert_eq(validate_guest_emails_batch(["not-email"], true, 20).error_code, Some("invalid_guest_email"))
  assert_eq(validate_guest_emails_batch(["a@b"], true, 20).ok, false)
  assert_eq(validate_guest_emails_batch(["a@@b.c"], true, 20).ok, false)
  assert_eq(validate_guest_emails_batch(["a b@c.d"], true, 20).ok, false)
  let gok = validate_guest_emails_batch([" Alice@Example.COM ", "alice@example.com"], true, 20)
  assert_eq(gok.ok, true)
  assert_eq(gok.emails.length(), 1)
  assert_eq(gok.emails[0], "alice@example.com")

  assert_eq(is_valid_page_link_source("jev"), true)
  assert_eq(is_valid_page_link_source("bad"), false)
  let refs = filter_link_reference_ids(
    ["01234567-89ab-cdef-0123-456789abcdef", "bad", "01234567-89ab-cdef-0123-456789abcdef"],
    ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "s9", "s10", "s11"],
  )
  assert_eq(refs.direct_page_ids.length(), 1)
  assert_eq(refs.short_page_ids.length(), 10)
  let merged = merge_unique_capped_ids(["a", "b"], ["b", "c", "d"], 3)
  assert_eq(merged.length(), 3)
  assert_eq(validate_page_links_query(true, true).ok, false)
  assert_eq(validate_page_links_query(true, false).ok, true)
  assert_eq(plan_comment_update_guard(true, "agent", true).include_agent_reader, true)

  let ph = project_public_history_revisions_json(
    5.0,
    "[{\"revision\":5,\"kind\":\"edit\",\"authors_json\":[{\"kind\":\"user\",\"label\":\"Al\"},1],\"based_on_revision\":4,\"created_at\":\"2026-01-01\"},{\"revision\":1,\"kind\":\"edit\",\"authors_json\":null,\"based_on_revision\":null,\"created_at\":\"2026-01-01\"},1]",
  )
  assert_eq(str_contains(ph, "\"id\":\"user:Al\""), true)

  let arows = "[{\"page_id\":\"p1\",\"conversation_id\":\"c1\",\"block_id\":\"b1\",\"last_seen_ms\":200,\"source\":\"edit\"},{\"page_id\":\"p1\",\"conversation_id\":\"c2\",\"block_id\":\"\",\"last_seen_ms\":100,\"source\":\"read\"},{\"page_id\":\"hidden\",\"conversation_id\":\"c1\",\"block_id\":\"\",\"last_seen_ms\":200,\"source\":\"edit\"},1]"
  let adisc = "[{\"page_id\":\"p1\",\"conversation_id\":\"d1\"},{\"page_id\":\"p2\",\"conversation_id\":\"d1\"},1]"
  let apres = "{\"c1\":[{\"agentId\":\"a1\",\"connectedAt\":\"t\",\"connectedAtMs\":150},{\"agentId\":\"a2\",\"connectedAt\":\"t\",\"connectedAtMs\":250},1],\"c2\":[{\"agentId\":\"a3\",\"connectedAt\":\"t\",\"connectedAtMs\":50}]}"
  let ares = assemble_agents_on_pages_json(arows, adisc, ["p1", "p2"], apres)
  assert_eq(str_contains(ares, "\"activity\":\"editing\""), true)
  assert_eq(str_contains(ares, "\"activity\":\"viewing\""), true)
  assert_eq(str_contains(ares, "\"a2\""), false)
  assert_eq(str_contains(ares, "\"sectionedPageIds\":[\"p1\"]"), true)
}
