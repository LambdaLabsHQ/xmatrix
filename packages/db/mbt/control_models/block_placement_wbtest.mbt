///|
test "common helpers: whitespace, hex, uuid, digits, snake_case, utf8, json, sort" {
  assert_true(is_js_ws(0x20))
  assert_true(is_js_ws(0x09))
  assert_true(is_js_ws(0x0A))
  assert_true(is_js_ws(0x0D))
  assert_true(is_js_ws(0x0B))
  assert_true(is_js_ws(0x0C))
  assert_true(is_js_ws(0xA0))
  assert_true(is_js_ws(0x1680))
  assert_true(is_js_ws(0x2000))
  assert_true(is_js_ws(0x200A))
  assert_true(is_js_ws(0x2028))
  assert_true(is_js_ws(0x2029))
  assert_true(is_js_ws(0x202F))
  assert_true(is_js_ws(0x205F))
  assert_true(is_js_ws(0x3000))
  assert_true(is_js_ws(0xFEFF))
  assert_false(is_js_ws(0x41))

  assert_eq(slice_str("abc", -2, 10), "abc")
  assert_eq(slice_str("abc", 10, 1), "")
  assert_eq(slice_str("abc", 2, 1), "")
  assert_eq(slice_str("abcdef", 1, 4), "bcd")
  assert_eq(trim_js("  hi \t\n"), "hi")
  assert_eq(trim_js("   "), "")
  assert_eq(ascii_to_lower("AbC123!"), "abc123!")
  assert_true(str_starts_with("machine:1", "machine:"))
  assert_false(str_starts_with("mach", "machine:"))
  assert_false(str_starts_with("maxhine:1", "machine:"))
  assert_true(str_contains("hello world", ""))
  assert_true(str_contains("hello world", "world"))
  assert_false(str_contains("hi", "hello"))
  assert_false(str_contains("hello world", "xyz"))

  assert_eq(utf8_byte_len("abc"), 3)
  assert_eq(utf8_byte_len("\u{00E9}"), 2)
  assert_eq(utf8_byte_len("\u{4E2D}"), 3)
  assert_eq(utf8_byte_len("🚀"), 4)
  let lone_high = String::from_array([Int::unsafe_to_char(0xD83D)])
  let lone_high_x = String::from_array([Int::unsafe_to_char(0xD83D), 'a'])
  assert_eq(utf8_byte_len(lone_high), 3)
  assert_eq(utf8_byte_len(lone_high_x), 4)

  assert_true(is_safe_int(42.0))
  assert_false(is_safe_int(1.5))
  assert_false(is_safe_int(0.0 / 0.0))
  assert_true(is_finite(1.0))
  assert_false(is_finite(1.0 / 0.0))

  let h64 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  assert_true(is_hex_lower_64(h64))
  assert_false(is_hex_lower_64("abc"))
  assert_false(is_hex_lower_64("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdeG"))

  assert_true(is_uuid_36("12345678-9abc-DEF0-1234-56789abcdef0"))
  assert_false(is_uuid_36("short"))
  assert_false(is_uuid_36("12345678_9abc-def0-1234-56789abcdef0"))
  assert_false(is_uuid_36("12345678-9abc-def0-1234-56789abcdezg"))

  assert_true(is_digits_1_to_20("12345"))
  assert_false(is_digits_1_to_20(""))
  assert_false(is_digits_1_to_20("123456789012345678901"))
  assert_false(is_digits_1_to_20("12a4"))

  assert_eq(snake_case_ascii("executionKey"), "execution_key")
  assert_eq(snake_case_ascii("runId"), "run_id")

  assert_true(parse_json_obj("") is None)
  assert_true(parse_json_obj("{bad") is None)
  assert_true(parse_json_obj("[]") is None)
  assert_true(parse_json_obj("{\"a\":1}") is Some(_))
  assert_true(parse_json_arr("") is None)
  assert_true(parse_json_arr("[bad") is None)
  assert_true(parse_json_arr("{}") is None)
  assert_true(parse_json_arr("[1,2]") is Some(_))

  let obj = parse_json_obj("{\"s\":\" hi \",\"e\":\"  \",\"b\":true,\"f\":false,\"n\":3,\"o\":{},\"a\":[],\"u\":null}").unwrap()
  assert_eq(json_get_str(obj, "s"), Some(" hi "))
  assert_eq(json_get_str(obj, "n"), None)
  assert_eq(json_get_nonempty_trimmed(obj, "s"), Some("hi"))
  assert_eq(json_get_nonempty_trimmed(obj, "e"), None)
  assert_eq(json_get_nonempty_trimmed(obj, "n"), None)
  assert_true(json_get_bool(obj, "b"))
  assert_false(json_get_bool(obj, "f"))
  assert_eq(json_get_num(obj, "n"), Some(3.0))
  assert_eq(json_get_num(obj, "s"), None)
  assert_true(json_get_obj(obj, "o") is Some(_))
  assert_true(json_get_obj(obj, "a") is None)
  assert_true(json_get_arr(obj, "a") is Some(_))
  assert_true(json_get_arr(obj, "o") is None)
  assert_true(json_has_non_null(obj, "s"))
  assert_false(json_has_non_null(obj, "u"))
  assert_false(json_has_non_null(obj, "missing"))

  assert_true(arr_contains_str(["a", "b"], "b"))
  assert_false(arr_contains_str(["a", "b"], "c"))
  assert_true(fixed_contains_str(FixedArray::from_array(["x", "y"]), "x"))
  assert_false(fixed_contains_str(FixedArray::from_array(["x", "y"]), "z"))
  assert_eq(str_compare_lex("ab", "abc"), -1)
  assert_eq(str_compare_lex("abc", "ab"), 1)
  assert_eq(str_compare_lex("ab", "ab"), 0)
  assert_eq(str_compare_lex("a", "b"), -1)
  assert_eq(str_compare_lex("b", "a"), 1)
  assert_eq(sort_strings_lex(["c", "a", "b"]), ["a", "b", "c"])
}

///|
test "block_placement: normalization, search, actor, exposure widening, restriction chain" {
  assert_eq(validate_block_bounded_text("  ok  ", 10), Some("ok"))
  assert_eq(validate_block_bounded_text("   ", 10), None)
  assert_eq(validate_block_bounded_text("123456", 5), None)

  assert_eq(normalize_block_role(false, None, "page"), Some("body"))
  assert_eq(normalize_block_role(false, None, "channel"), Some("stream"))
  assert_eq(normalize_block_role(true, Some("body"), "channel"), Some("body"))
  assert_eq(normalize_block_role(true, Some("stream"), "page"), Some("stream"))
  assert_eq(normalize_block_role(true, Some("pinned"), "page"), Some("pinned"))
  assert_eq(normalize_block_role(true, Some("bogus"), "page"), None)

  assert_eq(normalize_block_container_kind(Some("page")), "page")
  assert_eq(normalize_block_container_kind(Some("channel")), "channel")
  assert_eq(normalize_block_container_kind(None), "channel")

  assert_eq(normalize_unified_block_kind(Some("prose"), "channel"), "prose")
  assert_eq(normalize_unified_block_kind(Some("heading"), "channel"), "heading")
  assert_eq(normalize_unified_block_kind(Some("turn"), "page"), "turn")
  assert_eq(normalize_unified_block_kind(Some("fact"), "page"), "fact")
  assert_eq(normalize_unified_block_kind(Some("ask"), "page"), "ask")
  assert_eq(normalize_unified_block_kind(Some("command"), "page"), "command")
  assert_eq(normalize_unified_block_kind(Some("program"), "page"), "program")
  assert_eq(normalize_unified_block_kind(None, "page"), "prose")
  assert_eq(normalize_unified_block_kind(Some("other"), "channel"), "turn")

  assert_eq(normalize_block_author_kind(Some("agent")), "agent")
  assert_eq(normalize_block_author_kind(Some("app")), "app")
  assert_eq(normalize_block_author_kind(Some("system")), "system")
  assert_eq(normalize_block_author_kind(Some("user")), "user")
  assert_eq(normalize_block_author_kind(None), "user")

  assert_eq(normalize_block_heading_slug(Some("  intro  ")), Some("intro"))
  assert_eq(normalize_block_heading_slug(Some("   ")), None)
  assert_eq(normalize_block_heading_slug(None), None)

  assert_eq(extract_block_body_text(Some("head"), Some("b"), Some("bp")), "head")
  assert_eq(extract_block_body_text(None, Some("b"), Some("bp")), "b")
  assert_eq(extract_block_body_text(None, None, Some("bp")), "bp")
  assert_eq(extract_block_body_text(None, None, None), "")

  let a_bad = decide_block_actor_ref("guest", None, None)
  assert_false(a_bad.ok)
  assert_eq(a_bad.error_code, Some("forbidden"))
  let a_user = decide_block_actor_ref("user", Some("u1"), Some("Alice"))
  assert_true(a_user.ok)
  assert_eq(a_user.actor_kind, "user")
  assert_eq(a_user.label, Some("Alice"))
  let a_agent = decide_block_actor_ref("agent", None, Some(""))
  assert_true(a_agent.ok)
  assert_eq(a_agent.actor_id, "")
  assert_eq(a_agent.label, None)

  assert_eq(clamp_block_query_limit(false, 0.0, 200, 500), 200)
  assert_eq(clamp_block_query_limit(true, -5.0, 200, 500), 1)
  assert_eq(clamp_block_query_limit(true, 999.0, 200, 500), 500)
  assert_eq(clamp_block_query_limit(true, 42.9, 200, 500), 42)

  let terms = parse_block_search_terms("  Hello   WORLD  extra ", 2)
  assert_eq(terms.length(), 2)
  assert_eq(terms[0], "hello")
  assert_eq(terms[1], "world")
  let hits = filter_block_search_indices(
    FixedArray::from_array(["hello world!", "hello only", "WORLD hello"]),
    terms,
    10,
  )
  assert_eq(hits.length(), 2)
  assert_eq(hits[0], 0)
  assert_eq(hits[1], 2)

  // Exposure widening matrix
  let empty = FixedArray::from_array([])
  assert_true(evaluate_transfer_exposure_widening("restricted", "channel", "open", "channel", false, false, empty, empty).widens)
  assert_true(evaluate_transfer_exposure_widening("restricted", "channel", "restricted", "page", false, false, empty, empty).widens)
  assert_true(evaluate_transfer_exposure_widening("restricted", "page", "restricted", "page", true, false, empty, empty).widens)
  assert_true(evaluate_transfer_exposure_widening("restricted", "page", "restricted", "page", false, true, empty, empty).widens)
  assert_true(evaluate_transfer_exposure_widening("restricted", "channel", "restricted", "channel", false, false, FixedArray::from_array(["u:1"]), FixedArray::from_array(["u:1", "u:2"])).widens)
  assert_false(evaluate_transfer_exposure_widening("restricted", "channel", "restricted", "channel", false, false, FixedArray::from_array(["u:1", "u:2"]), FixedArray::from_array(["u:1"])).widens)
  assert_true(evaluate_transfer_exposure_widening("guest_shared", "page", "guest_shared", "page", false, true, FixedArray::from_array(["g:a"]), FixedArray::from_array(["g:b"])).widens)
  assert_false(evaluate_transfer_exposure_widening("guest_shared", "page", "guest_shared", "page", false, true, FixedArray::from_array(["g:a"]), FixedArray::from_array(["g:a"])).widens)
  assert_false(evaluate_transfer_exposure_widening("public", "page", "open", "channel", false, false, empty, empty).widens)
  assert_eq(exposure_level_rank("unknown"), 3)

  // Classify page exposure
  let p_rest = classify_page_exposure_profile(false, false, true, FixedArray::from_array(["user:1"]), FixedArray::from_array(["a@b.c"]))
  assert_eq(p_rest.level, "restricted")
  assert_eq(p_rest.grantee_keys.length(), 2)
  let p_pub = classify_page_exposure_profile(true, true, false, empty, empty)
  assert_eq(p_pub.level, "public")
  let p_guest = classify_page_exposure_profile(true, false, false, empty, FixedArray::from_array(["a@b.c"]))
  assert_eq(p_guest.level, "guest_shared")
  let p_open = classify_page_exposure_profile(true, false, false, empty, empty)
  assert_eq(p_open.level, "open")

  // Restriction chain
  let chain_miss = resolve_page_restriction_chain(FixedArray::from_array(["p1"]), FixedArray::from_array([""]), FixedArray::from_array(["open"]), "p9")
  assert_false(chain_miss.found)
  let chain_hit = resolve_page_restriction_chain(
    FixedArray::from_array(["p1", "p2", "p3"]),
    FixedArray::from_array(["", "p1", "p2"]),
    FixedArray::from_array(["restricted", "open", "open"]),
    "p3",
  )
  assert_true(chain_hit.found)
  assert_eq(chain_hit.nearest_restricted_id, Some("p1"))
  assert_eq(chain_hit.open_chain.length(), 3)
  let chain_open = resolve_page_restriction_chain(
    FixedArray::from_array(["p1", "p2"]),
    FixedArray::from_array(["", "p1"]),
    FixedArray::from_array(["open", "open"]),
    "p2",
  )
  assert_eq(chain_open.nearest_restricted_id, None)
}

///|
test "block_placement: policy gates, position, intersection, and JSON projections" {
  assert_eq(decide_place_block_policy(false, true, true, false, false, 0, 32).error_code, Some("block_not_found"))
  assert_eq(decide_place_block_policy(true, false, true, false, false, 0, 32).error_code, Some("container_not_found"))
  assert_eq(decide_place_block_policy(true, true, false, false, false, 0, 32).error_code, Some("container_write_forbidden"))
  assert_eq(decide_place_block_policy(true, true, true, false, false, 32, 32).error_code, Some("block_placement_limit_exceeded"))
  assert_true(decide_place_block_policy(true, true, true, false, true, 32, 32).ok)

  assert_eq(decide_transfer_home_access(false, true, true, true, false).error_code, Some("block_not_found"))
  assert_eq(decide_transfer_home_access(true, false, true, true, false).error_code, Some("home_write_forbidden"))
  assert_eq(decide_transfer_home_access(true, true, false, true, false).error_code, Some("container_not_found"))
  assert_eq(decide_transfer_home_access(true, true, true, false, false).error_code, Some("target_write_forbidden"))
  assert_true(decide_transfer_home_access(true, true, true, true, true).noop)

  assert_eq(decide_transfer_home_widening_and_cap(true, Some("r"), "restricted", "open", false, false, true, 0, false, 32).error_code, Some("transfer_home_admin_required"))
  assert_eq(decide_transfer_home_widening_and_cap(true, None, "restricted", "open", true, false, true, 0, false, 32).error_code, Some("transfer_home_confirmation_required"))
  assert_eq(decide_transfer_home_widening_and_cap(false, None, "open", "open", true, true, true, 32, false, 32).error_code, Some("block_placement_limit_exceeded"))
  assert_true(decide_transfer_home_widening_and_cap(true, Some("r"), "restricted", "open", true, true, true, 32, true, 32).ok)

  assert_eq(decide_edit_block_content_policy(false, true, true, true, true, "h", "page", "prose", "user", "u1", "user", "u1", false, 0.0, 1.0, "user", false).error_code, Some("container_not_found"))
  assert_eq(decide_edit_block_content_policy(true, false, true, true, true, "h", "page", "prose", "user", "u1", "user", "u1", false, 0.0, 1.0, "user", false).error_code, Some("block_not_found"))
  assert_eq(decide_edit_block_content_policy(true, true, false, false, true, "h", "page", "prose", "user", "u1", "user", "u1", false, 0.0, 1.0, "user", false).error_code, Some("block_placement_not_found"))
  assert_eq(decide_edit_block_content_policy(true, true, true, true, false, "h", "page", "prose", "user", "u1", "user", "u1", false, 0.0, 1.0, "user", false).error_code, Some("block_home_write_forbidden"))
  assert_eq(decide_edit_block_content_policy(true, true, true, true, true, "h", "channel", "turn", "user", "u1", "user", "u2", false, 0.0, 1.0, "user", false).error_code, Some("block_turn_author_only"))
  assert_eq(decide_edit_block_content_policy(true, true, true, true, true, "h", "page", "prose", "user", "u1", "user", "u1", true, 2.0, 1.0, "user", false).error_code, Some("block_version_conflict"))
  assert_eq(decide_edit_block_content_policy(true, true, true, true, true, "h", "page", "prose", "user", "u1", "agent", "a1", false, 0.0, 1.0, "agent", true).mode, "suggestion")
  assert_eq(decide_edit_block_content_policy(true, true, true, true, true, "h", "page", "prose", "user", "u1", "user", "u1", true, 1.0, 1.0, "user", false).mode, "edit")

  // Position
  assert_false(decide_container_position(Some("a"), Some("u"), 1.0, None, "0001", false, None, None, None, None).ok)
  assert_eq(decide_container_position(None, None, 2.0, Some("0005"), "0002", false, None, None, None, None).position, "0005.5")
  assert_eq(decide_container_position(None, None, 2.0, Some("0001"), "0002", false, None, None, None, None).position, "0002")
  assert_eq(decide_container_position(Some("a"), None, 2.0, None, "0002", false, None, None, None, None).error_code, Some("invalid_position_target"))
  let under_d = decide_container_position(None, Some("b1"), 3.0, None, "0003", true, Some("0005"), None, Some("b1"), None)
  assert_eq(under_d.position, "0005.5")
  assert_eq(under_d.parent_block_id, Some("b1"))
  let under_nested = decide_container_position(None, Some("b2"), 5.0, None, "0009", true, Some("0002"), Some("b1"), Some("b2"), None)
  assert_eq(under_nested.position, "0009")
  assert_eq(under_nested.parent_block_id, Some("b1"))
  let after_mid = decide_container_position(Some("b1"), None, 3.0, None, "0003", true, Some("0001"), Some("p0"), Some("b1"), Some("0001.5"))
  assert_eq(after_mid.position, "0001.5")
  assert_eq(after_mid.parent_block_id, Some("p0"))

  assert_false(can_edit_placed_block_content(false, "prose", "user", Some("u1"), "user", "u1"))
  assert_true(can_edit_placed_block_content(true, "prose", "user", Some("u1"), "user", "u2"))
  assert_true(can_edit_placed_block_content(true, "turn", "user", Some("u1"), "user", "u1"))
  assert_false(can_edit_placed_block_content(true, "turn", "public", None, "user", "u1"))

  let inter = intersect_user_ids(FixedArray::from_array(["u1", "u2", "u3"]), FixedArray::from_array(["u2", "u4"]))
  assert_eq(inter.length(), 1)
  assert_eq(inter[0], "u2")

  // Projections
  assert_eq(project_placement_row_json("", "t1", "t2", None), "{}")
  let p_json = project_placement_row_json("{\"space_id\":\"s1\",\"container_id\":\"c1\",\"container_kind\":\"page\",\"block_id\":\"b1\",\"home_container_id\":\"c1\",\"position\":\"0001\",\"parent_block_id\":\"p0\",\"role\":\"body\",\"local_sequence\":1,\"heading_slug\":\"h\"}", "t1", "t2", Some("t3"))
  assert_true(str_contains(p_json, "\"removedAt\":\"t3\""))
  assert_eq(project_event_row_json("", "t1"), "{}")
  let e_json = project_event_row_json("{\"space_id\":\"s1\",\"event_id\":\"e1\",\"container_id\":\"c1\",\"container_kind\":\"channel\",\"block_id\":\"b1\",\"event_kind\":\"move\",\"actor_kind\":\"user\",\"actor_id\":\"u1\",\"from_position\":\"0001\",\"moved_children_json\":[\"c2\"]}", "t1")
  assert_true(str_contains(e_json, "\"eventKind\":\"move\""))

  assert_eq(project_authorized_blocks_json("", true, "{}", "user", Some("u1")), "[]")
  let rows_json = "[{\"block_id\":\"b1\",\"container_id\":\"c2\",\"container_kind\":\"page\",\"home_container_id\":\"c1\",\"block_container_kind\":\"channel\",\"block_kind\":\"turn\",\"entity_version\":2,\"content_hash\":\"h\",\"head_revision_body\":\"hello\",\"author_kind\":\"user\",\"author_id\":\"u1\",\"position\":\"0001\",\"role\":\"body\",\"local_sequence\":1,\"placed_at\":\"t1\",\"updated_at\":\"t2\",\"edited_at\":\"t3\"},{\"block_id\":\"b2\",\"container_id\":\"c2\",\"container_kind\":\"page\",\"home_container_id\":\"c9\",\"entity_version\":1,\"content_hash\":\"h2\",\"preview_json\":{\"body\":\"priv\"},\"author_kind\":\"user\",\"author_id\":\"u1\",\"position\":\"0002\",\"role\":\"body\",\"local_sequence\":2,\"placed_at\":\"t1\",\"updated_at\":\"t2\"},{\"block_id\":\"b3\",\"container_id\":\"c2\",\"container_kind\":\"page\",\"home_container_id\":\"c3\",\"entity_version\":1,\"content_hash\":\"h3\",\"preview_json\":{\"bodyPreview\":\"p3\"},\"author_kind\":\"agent\",\"author_id\":\"a1\",\"position\":\"0003\",\"role\":\"body\",\"local_sequence\":3,\"placed_at\":\"t1\",\"updated_at\":\"t2\"}]"
  let access_json = "{\"c1\":{\"canRead\":true,\"canWrite\":true,\"containerKind\":\"channel\"},\"c9\":{\"canRead\":false,\"canWrite\":false,\"containerKind\":\"channel\"},\"c3\":{\"canRead\":true,\"canWrite\":false,\"containerKind\":\"page\"}}"
  let proj = project_authorized_blocks_json(rows_json, true, access_json, "user", Some("u1"))
  assert_true(str_contains(proj, "\"blockId\":\"b1\""))
  assert_true(str_contains(proj, "\"blockId\":\"b3\""))
  assert_false(str_contains(proj, "\"blockId\":\"b2\""))
}
