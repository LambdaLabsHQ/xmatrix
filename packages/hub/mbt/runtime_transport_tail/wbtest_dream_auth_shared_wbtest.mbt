///|
/// White-box unit tests for `shared.mbt`, `space_dream.mbt`, `device_auth.mbt`, and `index_shared.mbt`.

///|
test "shared helpers edge cases" {
  assert_eq(sub_str("abc", -2, 10), "abc")
  assert_eq(sub_str("abc", 5, 1), "")
  assert_eq(sub_str("abc", 2, 1), "")
  assert_eq(sub_str("abc", 1, 2), "b")
  assert_eq(trim_str(" \t\r\n\u{00A0}\u{FEFF}\u{2028}\u{2029}\u{3000}hi "), "hi")
  assert_eq(trim_start_str("  hi "), "hi ")
  assert_eq(trim_end_char("https://a.com///", 0x2F), "https://a.com")
  assert_eq(to_ascii_lower("AbC-123"), "abc-123")
  assert_eq(is_lower_hex_exact("0123456789abcdef", 16), true)
  assert_eq(is_lower_hex_exact("0123456789abcde", 16), false)
  assert_eq(is_lower_hex_exact("0123456789abcdeZ", 16), false)
  assert_eq(is_ascii_digits(""), false)
  assert_eq(is_ascii_digits("12a"), false)
  assert_eq(is_ascii_digits("12345"), true)
  assert_eq(parse_nonneg_int_str(""), None)
  assert_eq(parse_nonneg_int_str("999999999999999999"), None)
  assert_eq(parse_nonneg_int_str("42"), Some(42L))
  assert_eq(utf8_byte_len("a\u{00E9}\u{4E2D}\u{1F600}"), 1 + 2 + 3 + 4)
  // Lone high surrogate -> 3 bytes
  let lone_high = sub_str("\u{1F600}", 0, 1) + "a"
  assert_eq(utf8_byte_len(lone_high), 4)
  assert_eq(parse_json_opt("{bad"), None)
  assert_eq(parse_json_obj("[]"), None)
  assert_eq(parse_json_arr("{}"), None)
  let m = parse_json_obj("{\"a\":1,\"b\":\" hi \",\"c\":\"   \",\"d\":true,\"e\":false,\"f\":1.5,\"g\":9007199254740991}").unwrap()
  assert_eq(obj_trimmed_nonempty(m, "b"), Some("hi"))
  assert_eq(obj_trimmed_nonempty(m, "c"), None)
  assert_eq(obj_trimmed_nonempty(m, "a"), None)
  assert_eq(obj_bool(m, "d"), Some(true))
  assert_eq(obj_bool(m, "e"), Some(false))
  assert_eq(obj_bool(m, "a"), None)
  assert_eq(obj_bool_or(m, "missing", true), true)
  assert_eq(obj_safe_int(m, "a"), Some(1))
  assert_eq(obj_safe_int(m, "f"), None)
  assert_eq(obj_safe_int(m, "g"), None)
  assert_eq(obj_safe_int(m, "missing"), None)
  assert_eq(starts_with("a", "ab"), false)
  assert_eq(ends_with("a", "ab"), false)
  assert_eq(collapse_whitespace("  a \n\t b  c "), "a b c")
  assert_eq(json_arr_to_str_array([j_str("x"), j_int(1)]), ["x"])
}

///|
test "space_dream builders, filtering, schedule, and guard mapping" {
  assert_eq(select_first_undeleted_channel_id(["c1", "c2"], ["c1"]), "c2")
  assert_eq(select_first_undeleted_channel_id(["c1", "c2"], ["c1", "c2"]), "c2")
  assert_eq(select_first_undeleted_channel_id([], []), "")

  let pages_json = "[{\"pageId\":\"p1\",\"title\":\"\",\"parentPageId\":\"p2\",\"headRevision\":2,\"charLength\":10,\"updatedAt\":\"2026-01-02T00:00:00Z\",\"governance\":\"core\",\"agentSuggestOnly\":true,\"hasChildren\":true,\"summary\":\"\",\"bodyPreview\":\"  hello\\nworld  \"},{\"pageId\":\"p2\",\"title\":\"Root\",\"parentPageId\":\"p1\",\"headRevision\":1,\"charLength\":30000,\"updatedAt\":\"2026-01-01T00:00:00Z\",\"governance\":false,\"summary\":\"sum\",\"bodyPreview\":\"\"},{\"pageId\":\"p3\",\"title\":\"Empty\",\"parentPageId\":\"\",\"headRevision\":1,\"charLength\":0,\"updatedAt\":\"2026-01-01T00:00:00Z\",\"governance\":\"\",\"bodyPreview\":\"   \"},123]"
  let entropy_json = "{\"emptyOrphanPageIds\":[\"p3\",\"missing\"],\"untitledPageIds\":[\"p1\"],\"bloatedPageIds\":[\"p2\",\"missing\"],\"duplicateClusters\":[[\"p1\",\"p2\"],1],\"stalePageIds\":[\"p2\"],\"spentOneShotEntries\":[[\"p1\",[\"f1\",\"f2\"]],[\"bad\"],1],\"metrics\":{\"pageCount\":3,\"totalChars\":30010}}"
  let out = build_space_dream_input_json(pages_json, entropy_json, "2026-02-01T00:00:00Z")
  assert_true(out.contains("<dream-context now=\"2026-02-01T00:00:00Z\""))
  assert_true(out.contains("Empty leaf pages"))
  assert_true(out.contains("Untitled or image-titled pages"))
  assert_true(out.contains("Bloated pages"))
  assert_true(out.contains("Duplicate title clusters"))
  assert_true(out.contains("Stale (>14d)"))
  assert_true(out.contains("Spent one-shot Norn fences"))
  assert_true(out.contains("[governance,suggest-only,has-children]"))
  assert_true(out.contains("(empty)"))
  // Empty signals fallback + invalid JSON fallback
  let out_empty = build_space_dream_input_json("bad", "bad", "2026-02-01T00:00:00Z")
  assert_true(out_empty.contains("- None detected deterministically."))
  // Byte-cap truncation loop break
  let big_preview = String::make(220, 'x')
  let many : Array[Json] = []
  for i = 0; i < 800; i = i + 1 {
    let m : Map[String, Json] = Map([])
    m.set("pageId", j_str("page-\{i}"))
    m.set("title", j_str("Title \{i}"))
    m.set("headRevision", j_int(1))
    m.set("charLength", j_int(220))
    m.set("updatedAt", j_str("2026-01-01"))
    m.set("summary", j_str(big_preview))
    many.push(j_obj(m))
  }
  let capped = build_space_dream_input_json(j_arr(many).stringify(), "{}", "2026-02-01")
  assert_true(utf8_byte_len(capped) <= 185000)

  let flow_link = build_dream_flow_link_json("ch-1", true, 1, "base", "rp-1", "Rules", true)
  assert_true(flow_link.contains("\"rulesPageId\":\"rp-1\""))
  let flow_link_null = build_dream_flow_link_json("ch-1", false, 0, "base", "", "", false)
  assert_true(flow_link_null.contains("\"rulesPageId\":null"))

  // plan_read_space_dream_json across all branches
  assert_eq(plan_read_space_dream_json("bad"), "{}")
  let base_read_none = "{\"flowLink\":\{flow_link},\"metrics\":{\"pageCount\":1},\"readablePageIds\":[\"p1\",1],\"activeAgentCount\":0,\"currentHash\":\"h1\",\"nowMs\":10000,\"staleRunningMs\":5000,\"latestStartedAtMs\":0}"
  assert_true(plan_read_space_dream_json(base_read_none).contains("\"state\":\"none\""))
  let dream_with_report = "{\"state\":\"done\",\"treeHash\":\"h0\",\"report\":{\"lead\":\"ok\",\"findings\":[{\"pages\":[\"p1\",\"p2\"]},{\"pages\":[\"p2\"]},1],\"proposals\":[{\"id\":\"pr1\",\"targetPageId\":\"p1\",\"sourcePageIds\":[\"p1\",\"p2\"],\"suggestedParentPageId\":\"p2\"},{\"id\":\"pr2\",\"targetPageId\":\"p2\",\"sourcePageIds\":[]},1]}}"
  let dream_no_report = "{\"state\":\"failed\",\"treeHash\":\"h0\"}"
  let read_done = "{\"flowLink\":\{flow_link},\"metrics\":{},\"readablePageIds\":[\"p1\"],\"activeAgentCount\":0,\"currentHash\":\"h1\",\"nowMs\":10000,\"staleRunningMs\":5000,\"latestStartedAtMs\":0,\"latest\":\{dream_with_report}}"
  assert_true(plan_read_space_dream_json(read_done).contains("\"behind\":true"))
  let read_active_done = "{\"flowLink\":\{flow_link},\"metrics\":{},\"readablePageIds\":[\"p1\"],\"activeAgentCount\":2,\"currentHash\":\"h1\",\"nowMs\":10000,\"staleRunningMs\":5000,\"latestStartedAtMs\":0,\"latest\":\{dream_with_report}}"
  assert_true(plan_read_space_dream_json(read_active_done).contains("\"state\":\"running\""))
  let read_active_failed = "{\"flowLink\":\{flow_link},\"metrics\":{},\"readablePageIds\":[\"p1\"],\"activeAgentCount\":1,\"currentHash\":\"h1\",\"nowMs\":10000,\"staleRunningMs\":5000,\"latestStartedAtMs\":0,\"latest\":\{dream_no_report},\"earlierDone\":\{dream_with_report}}"
  assert_true(plan_read_space_dream_json(read_active_failed).contains("\"state\":\"running\""))
  let read_running_fresh = "{\"flowLink\":\{flow_link},\"metrics\":{},\"readablePageIds\":[\"p1\"],\"activeAgentCount\":0,\"currentHash\":\"h1\",\"nowMs\":10000,\"staleRunningMs\":5000,\"latestStartedAtMs\":8000,\"latest\":{\"state\":\"running\"}}"
  assert_true(plan_read_space_dream_json(read_running_fresh).contains("\"state\":\"running\""))
  let read_running_stale_earlier = "{\"flowLink\":\{flow_link},\"metrics\":{},\"readablePageIds\":[\"p1\"],\"activeAgentCount\":0,\"currentHash\":\"h1\",\"nowMs\":10000,\"staleRunningMs\":5000,\"latestStartedAtMs\":1000,\"latest\":{\"state\":\"running\"},\"earlierDone\":\{dream_with_report}}"
  assert_true(plan_read_space_dream_json(read_running_stale_earlier).contains("\"state\":\"done\""))
  let read_running_stale_none = "{\"flowLink\":\{flow_link},\"metrics\":{},\"readablePageIds\":[\"p1\"],\"activeAgentCount\":0,\"currentHash\":\"h1\",\"nowMs\":10000,\"staleRunningMs\":5000,\"latestStartedAtMs\":1000,\"latest\":{\"state\":\"running\"}}"
  assert_true(plan_read_space_dream_json(read_running_stale_none).contains("\"state\":\"none\""))
  let read_failed = "{\"flowLink\":\{flow_link},\"metrics\":{},\"readablePageIds\":[\"p1\"],\"activeAgentCount\":0,\"currentHash\":\"h1\",\"nowMs\":10000,\"staleRunningMs\":5000,\"latestStartedAtMs\":1000,\"latest\":\{dream_no_report}}"
  assert_true(plan_read_space_dream_json(read_failed).contains("\"state\":\"failed\""))

  // schedule inputs
  let s1 = compute_dream_schedule_inputs(true, 1000.0, "h1", "h1", "running", 2000.0, 2000.0, 0, 5000.0, 86400000.0, 10000.0, 60000.0)
  assert_eq(s1.hasInFlight, true)
  assert_eq(s1.treeChanged, false)
  let s2 = compute_dream_schedule_inputs(true, 6000.0, "h1", "h2", "failed", 1000.0, 1000.0, 0, 5000.0, 86400000.0, 1000.0, 60000.0)
  assert_eq(s2.elapsedSinceLastMs, 0.0)
  assert_eq(s2.retryBackoffElapsed, false)
  let s3 = compute_dream_schedule_inputs(false, 0.0, "", "h2", "", 0.0, 0.0, 0, 5000.0, 86400000.0, 1000.0, 60000.0)
  assert_eq(s3.elapsedSinceLastMs, 86400000.0)
  assert_eq(s3.treeChanged, true)

  assert_eq(build_running_dream_read_json("bad"), "{}")
  assert_true(build_running_dream_read_json("{\"readablePageIds\":[\"p1\"],\"dream\":\{dream_with_report},\"earlierDone\":\{dream_with_report},\"flowLink\":\{flow_link}}").contains("\"state\":\"running\""))
  assert_true(build_running_dream_read_json("{\"readablePageIds\":[],\"flowLink\":{}}").contains("\"dream\":null"))

  let ah1 = parse_dream_append_header_json("{\"sequence\":7,\"committedAt\":\"t1\"}", "now")
  assert_eq(ah1.sequence, 7)
  assert_eq(ah1.committedAt, "t1")
  let ah2 = parse_dream_append_header_json("{\"message\":{\"sequence\":3,\"sentAt\":\"t2\"}}", "now")
  assert_eq(ah2.sequence, 3)
  assert_eq(ah2.committedAt, "t2")
  let ah3 = parse_dream_append_header_json("{\"message\":{\"sequence\":0}}", "now")
  assert_eq(ah3.sequence, 1)
  assert_eq(ah3.committedAt, "now")
  let ah4 = parse_dream_append_header_json("{}", "now")
  assert_eq(ah4.sequence, 1)

  assert_true(build_dream_reuse_entry_json("i1", "Agent", "codex", "1", "live").contains("\"harness\":\"codex\""))
  assert_true(!build_dream_reuse_entry_json("i1", "Agent", "", "1", "resting").contains("harness"))

  assert_eq(map_dream_proposal_guard_error("block_unauthorized").status, 403)
  assert_eq(map_dream_proposal_guard_error("block_privacy_boundary").status, 403)
  assert_eq(map_dream_proposal_guard_error("block_destructive_precondition").status, 409)
  assert_eq(map_dream_proposal_guard_error("require_agent_consolidation").status, 409)
  assert_eq(map_dream_proposal_guard_error("allow").blocked, false)

  assert_true(plan_apply_dream_proposal_precheck_json("bad").contains("\"ok\":false"))
  let pre_ok = plan_apply_dream_proposal_precheck_json("{\"target\":{\"pageId\":\"p1\",\"accessMode\":\"restricted\",\"governance\":\"x\"},\"proposal\":{\"kind\":\"reparent_page\",\"suggestedParentPageId\":\"p2\"},\"treePages\":[{\"pageId\":\"p2\",\"parentPageId\":\"p1\",\"accessMode\":\"open\"}],\"dreamScope\":\"open\"}")
  assert_true(pre_ok.contains("\"parentAccessWidens\":true"))
  let pre_miss = plan_apply_dream_proposal_precheck_json("{\"target\":{\"pageId\":\"p1\",\"accessMode\":\"open\",\"governance\":\"\"},\"proposal\":{\"kind\":\"reparent_page\",\"suggestedParentPageId\":\"missing\"},\"treePages\":[],\"dreamScope\":\"open\"}")
  assert_true(pre_miss.contains("page_not_found"))
  let pre_root = plan_apply_dream_proposal_precheck_json("{\"target\":{\"pageId\":\"p1\",\"accessMode\":\"restricted\",\"governance\":false},\"proposal\":{\"kind\":\"reparent_page\"},\"treePages\":[],\"dreamScope\":\"open\"}")
  assert_true(pre_root.contains("\"parentAccessWidens\":true"))

  assert_true(build_dream_proposal_resolution_json("delegated", "t", "u1", "c1", "n1").contains("\"conversationId\":\"c1\""))
  assert_true(!build_dream_proposal_resolution_json("dismissed", "t", "u1", "", "").contains("note"))
  assert_eq(normalize_dream_rules_page_id("  p1 "), "p1")
  assert_eq(validate_dream_rules_page_open("open", false), true)
  assert_eq(validate_dream_rules_page_open("open", true), false)

  assert_true(find_dream_proposal_json("bad", "p").contains("dream_not_found"))
  assert_true(find_dream_proposal_json("{\"state\":\"running\"}", "p").contains("dream_not_found"))
  assert_true(find_dream_proposal_json("{\"state\":\"done\"}", "p").contains("dream_not_found"))
  assert_true(find_dream_proposal_json("{\"state\":\"done\",\"report\":{\"proposals\":[{\"id\":\"pr1\"}]}}", "pr1").contains("\"ok\":true"))
  assert_true(find_dream_proposal_json("{\"state\":\"done\",\"report\":{\"proposals\":[]}}", "pr1").contains("dream_proposal_not_found"))

  assert_true(plan_dream_apply_mutation_json("delete_empty", "", false, "").contains("\"action\":\"remove\""))
  assert_true(plan_dream_apply_mutation_json("rename_page", "  ", false, "").contains("invalid_request"))
  assert_true(plan_dream_apply_mutation_json("rename_page", " New ", false, "").contains("Renamed to New"))
  assert_true(plan_dream_apply_mutation_json("reparent_page", "", true, "p2").contains("\"parentPageId\":\"p2\""))
  assert_true(plan_dream_apply_mutation_json("reparent_page", "", false, "").contains("\"parentPageId\":null"))
  assert_true(plan_dream_apply_mutation_json("other", "", false, "").contains("\"action\":\"noop\""))
}

///|
test "device_auth routes, codes, attempts, start, token, app-sign-in, setup-intent, and prune" {
  assert_eq(plan_device_auth_route("GET", "/internal/device-auth/start").status, 405)
  let routes : FixedArray[String] = [
    "/internal/device-auth/start", "/internal/setup-intent/create", "/internal/setup-intent/read",
    "/internal/setup-intent/approve", "/internal/setup-intent/decline", "/internal/setup-intent/machine",
    "/internal/device-auth/approve", "/internal/device-auth/describe", "/internal/device-auth/decline",
    "/internal/device-auth/token", "/internal/attempts/admit", "/internal/app-sign-in/start",
    "/internal/app-sign-in/answer", "/internal/app-sign-in/authorize", "/internal/app-sign-in/redeem",
    "/unknown",
  ]
  for r in routes {
    let p = plan_device_auth_route("POST", r)
    if r == "/unknown" {
      assert_eq(p.status, 404)
    } else {
      assert_eq(p.status, 200)
    }
  }

  assert_eq(normalize_device_user_code(" ab-12_cd "), "AB12CD")
  assert_eq(format_user_code_from_bytes([0, 1, 2, 3, 4, 5, 6, 7]), "ABCD-EFGH")
  assert_eq(format_user_code_from_bytes([0, 1]), "AB")

  assert_true(plan_attempt_admit_json("{}", 60000.0, 86400000.0).contains("\"ok\":false"))
  assert_true(plan_attempt_admit_json("{\"limits\":[1]}", 60000.0, 86400000.0).contains("\"ok\":false"))
  assert_true(plan_attempt_admit_json("{\"limits\":[{\"key\":\"\",\"max\":5}]}", 60000.0, 86400000.0).contains("\"ok\":false"))
  assert_true(plan_attempt_admit_json("{\"limits\":[{\"key\":\"k\",\"max\":0}]}", 60000.0, 86400000.0).contains("\"ok\":false"))
  assert_true(plan_attempt_admit_json("{\"limits\":[{\"key\":\"k\",\"max\":1,\"windowMs\":0}]}", 60000.0, 86400000.0).contains("\"ok\":false"))
  assert_true(plan_attempt_admit_json("{\"limits\":[{\"key\":\"k\",\"max\":1,\"windowMs\":\"bad\"}]}", 60000.0, 86400000.0).contains("\"ok\":false"))
  let adm_ok = plan_attempt_admit_json("{\"limits\":[{\"key\":\"a\",\"max\":2},{\"key\":\"b\",\"max\":3,\"windowMs\":60000},{\"key\":\"c\",\"max\":4,\"windowMs\":120000}]}", 60000.0, 86400000.0)
  assert_true(adm_ok.contains("attempts:120000ms:c"))

  assert_eq(attempt_window_of_storage_key("other:k", 60000.0, 86400000.0), 60000.0)
  assert_eq(attempt_window_of_storage_key("attempts:k", 60000.0, 86400000.0), 60000.0)
  assert_eq(attempt_window_of_storage_key("attempts:abms:k", 60000.0, 86400000.0), 60000.0)
  assert_eq(attempt_window_of_storage_key("attempts:5000ms:k", 60000.0, 86400000.0), 5000.0)
  assert_eq(attempt_window_of_storage_key("attempts:999999999ms:k", 60000.0, 86400000.0), 86400000.0)

  let start_s = plan_device_start_session_json("{\"hostname\":\" h\\u0001ost \",\"platform\":\"darwin\",\"setupIntentId\":\"s1\"}", "SF, US", "dc", "uc", "c", "e")
  assert_true(start_s.contains("\"hostname\":\"host\""))
  assert_true(start_s.contains("\"hasSetupIntentField\":true"))
  let start_empty = plan_device_start_session_json("{}", "", "dc", "uc", "c", "e")
  assert_true(start_empty.contains("\"hasSetupIntentField\":false"))

  assert_true(build_device_describe_json("{\"createdAt\":\"c\",\"hostname\":\"h\",\"platform\":\"p\",\"requestedFrom\":\"r\"}").contains("\"requestedFrom\":\"r\""))
  assert_eq(compute_declined_expiry_ms(500.0, 1000.0), 500.0)
  assert_eq(compute_declined_expiry_ms(9999999.0, 1000.0), 121000.0)
  assert_eq(is_valid_hex_id("0123456789abcdef0123456789abcdef", 32), true)
  assert_true(!strip_setup_intent_device_code_json("{\"intentId\":\"i\",\"deviceCode\":\"d\"}").contains("deviceCode"))
  assert_true(build_setup_intent_read_json("{\"intentId\":\"i\",\"deviceCode\":\"d\"}", true, "{\"userCode\":\"u\",\"hostname\":\"h\",\"platform\":\"p\",\"status\":\"approved\",\"issuedSession\":{}}").contains("\"signedIn\":true"))
  assert_true(!build_setup_intent_read_json("{\"intentId\":\"i\"}", false, "{}").contains("terminal"))

  assert_true(plan_setup_intent_create_json("{}", "id", "c", "e").contains("\"ok\":false"))
  assert_true(plan_setup_intent_create_json("{\"ownerUserId\":\"u\",\"spaceId\":\"s\"}", "id", "c", "e").contains("\"ok\":true"))
  assert_true(plan_app_sign_in_start_json("{}", "f", "c", "e").contains("\"ok\":false"))
  assert_true(plan_app_sign_in_start_json("{\"challenge\":\"ch\",\"redirectUri\":\"r\",\"state\":\"st\"}", "f", "c", "e").contains("\"ok\":true"))

  assert_true(plan_device_approve_gate_response_json("pre", 410, true).contains("declined"))
  assert_true(plan_device_approve_gate_response_json("pre", 410, false).contains("expired"))
  assert_true(plan_device_approve_gate_response_json("pre", 403, false).contains("code_mismatch"))
  assert_true(plan_device_approve_gate_response_json("pre", 200, false).contains("\"blocked\":false"))
  assert_true(plan_device_approve_gate_response_json("post", 404, false).contains("setup_intent_owner_mismatch"))
  assert_true(plan_device_approve_gate_response_json("post", 409, false).contains("already_approved_other_user"))
  assert_true(plan_device_approve_gate_response_json("post", 200, false).contains("\"blocked\":false"))
  assert_true(plan_setup_intent_attach_error_json(404).contains("setup_intent_expired"))
  assert_true(plan_setup_intent_attach_error_json(409).contains("setup_intent_busy"))
  assert_true(plan_setup_intent_attach_error_json(200).contains("\"blocked\":false"))
  assert_true(plan_waiting_request_error_json(404).contains("unknown_device_code"))
  assert_true(plan_waiting_request_error_json(409).contains("device_login_approved"))
  assert_true(plan_waiting_request_error_json(200).contains("\"blocked\":false"))

  assert_true(plan_app_sign_in_authorize_json(false, true, "c", "s", "{}", "", "ext", "app", "cb", "f", "cd", "cr", "ex").contains("\"ok\":false"))
  assert_true(plan_app_sign_in_authorize_json(true, true, "c", "s", "bad", "", "ext", "app", "cb", "f", "cd", "cr", "ex").contains("\"ok\":false"))
  assert_true(plan_app_sign_in_authorize_json(true, true, "c", "s", "{\"id\":\"u\",\"email\":\"e\"}", "ext", "ext", "app", "cb", "f", "cd", "cr", "ex").contains("\"sessionLabel\":\"ext\""))
  assert_true(plan_app_sign_in_authorize_json(true, true, "c", "s", "{\"id\":\"u\",\"email\":\"e\"}", "other", "ext", "app", "cb", "f", "cd", "cr", "ex").contains("\"sessionLabel\":\"app\""))

  assert_true(plan_intent_machine_validation(false, "", true).contains("400"))
  assert_true(plan_intent_machine_validation(true, "m1", false).contains("409"))
  assert_true(plan_intent_machine_validation(true, "m1", true).contains("\"ok\":true"))

  assert_true(plan_device_token_step_json(false, false, false, false, false, "{}", "now").contains("400"))
  assert_true(plan_device_token_step_json(true, true, false, false, false, "{}", "now").contains("429"))
  assert_true(plan_device_token_step_json(true, false, false, false, false, "{}", "now").contains("404"))
  assert_true(plan_device_token_step_json(true, false, true, true, true, "{}", "now").contains("declined"))
  assert_true(plan_device_token_step_json(true, false, true, true, false, "{}", "now").contains("expired"))
  assert_true(plan_device_token_step_json(true, false, true, false, false, "{\"status\":\"pending\"}", "now").contains("\"kind\":\"pending\""))
  assert_true(plan_device_token_step_json(true, false, true, false, false, "{\"status\":\"approved\",\"user\":{\"id\":\"u1\"}}", "now").contains("\"kind\":\"redeem\""))
  assert_true(build_device_token_approved_json("{\"token\":\"t\",\"refreshToken\":\"r\",\"authProvider\":\"p\",\"user\":{\"id\":\"u\"}}", "https://h", "wss://h").contains("\"refreshToken\":\"r\""))
  assert_true(!build_device_token_approved_json("{\"token\":\"t\",\"authProvider\":\"p\",\"user\":{\"id\":\"u\"}}", "https://h", "wss://h").contains("refreshToken"))

  assert_true(plan_app_sign_in_answer_json(false, "{}", 0.0, 100.0, "n", "e", false, "{}", "c").contains("404"))
  assert_true(plan_app_sign_in_answer_json(true, "{\"answeredAt\":\"x\"}", 999.0, 100.0, "n", "e", false, "{}", "c").contains("404"))
  assert_true(plan_app_sign_in_answer_json(true, "{\"flowId\":\"f\",\"redirectUri\":\"r\",\"state\":\"s\"}", 999.0, 100.0, "n", "e", true, "{\"id\":\"u\"}", "cd").contains("\"code\":\"cd\""))
  assert_true(plan_app_sign_in_answer_json(true, "{\"flowId\":\"f\",\"redirectUri\":\"r\",\"state\":\"s\"}", 999.0, 100.0, "n", "e", false, "{}", "cd").contains("\"code\":\"\""))
  assert_true(plan_device_start_response_json("d", "u", "v", "vc", 600, 5).contains("\"expiresIn\":600"))

  assert_eq(plan_prune_device_auth_keys_json("bad"), "{\"expiredKeys\":[]}")
  let att_128 : Array[Json] = []
  for i = 0; i < 128; i = i + 1 {
    let m : Map[String, Json] = Map([])
    m.set("key", j_str("attempts:k\{i}"))
    m.set("lastAttemptMs", j_num(if i == 0 { 1.0 } else { 999999.0 }))
    att_128.push(j_obj(m))
  }
  let prune_in = "{\"nowMs\":100000,\"defaultWindowMs\":60000,\"maxWindowMs\":86400000,\"expirableEntries\":[{\"key\":\"k1\",\"expiresAtMs\":50000,\"extraKey\":\"c1\"},{\"key\":\"k2\",\"expiresAtMs\":200000},1],\"attemptEntries\":\{j_arr(att_128).stringify()},\"legacyKeys\":[\"rate:1\",2]}"
  let pruned = plan_prune_device_auth_keys_json(prune_in)
  assert_true(pruned.contains("\"nextCursor\":\"attempts:k127\""))
  assert_true(pruned.contains("\"c1\""))
  assert_true(pruned.contains("\"rate:1\""))
}

///|
test "index_shared cors, emails, routes, scopes, mentions, and errors" {
  assert_eq(merge_vary_header("", "Origin"), "Origin")
  assert_eq(merge_vary_header("Origin, Accept", "Origin, X-Test"), "Origin, Accept, X-Test")
  assert_eq(normalize_invite_emails_json("bad"), "[]")
  assert_eq(normalize_invite_emails_json("[\" A@B.COM \",\"a@b.com\",\"bad\",\"a b@c.com\",\"a@b@c.com\",\"@a.com\",\"a@.com\",1]"), "[\"a@b.com\"]")
  assert_eq(format_count(false, 0.0, "channel"), "")
  assert_eq(format_count(true, -5.0, "channel"), "0 channels")
  assert_eq(format_count(true, 1.0, "channel"), "1 channel")
  assert_eq(format_count(true, 1234567.0, "message"), "1,234,567 messages")

  let em1 = build_space_invite_email_json("{\"spaceName\":\"S<1>\",\"workspaceName\":\"W&\\\"2\\\"\",\"inviteUrl\":\"https://x\",\"channelCount\":2,\"messageCount\":10,\"historyMode\":\"all\"}")
  assert_true(em1.contains("&amp;"))
  assert_true(em1.contains("&lt;"))
  assert_true(em1.contains("&gt;"))
  assert_true(em1.contains("&quot;"))
  assert_true(em1.contains("2 channels and 10 messages"))
  let em2 = build_space_invite_email_json("{\"spaceName\":\"S\",\"inviteUrl\":\"https://x\",\"channelCount\":1,\"historyMode\":\"free\"}")
  assert_true(em2.contains("1 channel"))
  let em3 = build_space_invite_email_json("{\"spaceName\":\"S\",\"inviteUrl\":\"https://x\",\"messageCount\":3}")
  assert_true(em3.contains("3 messages"))
  let em4 = build_space_invite_email_json("{\"spaceName\":\"S\",\"inviteUrl\":\"https://x\"}")
  assert_true(em4.contains("历史消息已导入。"))

  assert_eq(is_loopback_host("LOCALHOST"), true)
  assert_eq(is_loopback_host("example.com"), false)

  // Agent run HTTP route matching across exact, channel, space, automation, transfer, and attachment routes
  let allow_cases : FixedArray[(String, String, Bool)] = [
    ("GET", "/api/spaces", false),
    ("POST", "/api/channels", false),
    ("DELETE", "/api/admin/internal-email-addresses", false),
    ("PATCH", "/api/channels/c1", false),
    ("GET", "/api/channels/c1/document", false),
    ("GET", "/api/channels/c1/document/comments", false),
    ("GET", "/api/channels/c1/document/revisions/r1", false),
    ("GET", "/api/channels/c1/document/comments/cm1/attachments/a1", false),
    ("GET", "/api/channels/c1/messages/m1/moves", false),
    ("POST", "/api/channels/c1/messages", false),
    ("POST", "/api/channels/c1/messages/receipt", false),
    ("POST", "/api/channels/c1/collaborators/reconcile", false),
    ("POST", "/api/channels/c1/document/patch", false),
    ("POST", "/api/channels/c1/document/append/receipt", false),
    ("POST", "/api/channels/c1/document/transactions/undo", false),
    ("POST", "/api/channels/c1/document/comments/cm1", false),
    ("POST", "/api/channels/c1/inline-comments/ic1/replies", false),
    ("POST", "/api/channels/c1/messages/m1/reactions", false),
    ("POST", "/api/channels/c1/messages/m1/move/revert", false),
    ("DELETE", "/api/channels/c1/subscriptions", false),
    ("DELETE", "/api/channels/c1/messages/m1", false),
    ("PATCH", "/api/channels/c1/messages/m1", false),
    ("PUT", "/api/channels/c1/memory/k1", false),
    ("GET", "/api/spaces/s1/pages", false),
    ("PUT", "/api/spaces/s1/pages/p1", false),
    ("GET", "/api/spaces/s1/pages/p1/automations", false),
    ("DELETE", "/api/spaces/s1/pages/p1/automations/a1/pause", false),
    ("GET", "/api/spaces/s1/pages/p1/history", false),
    ("GET", "/api/spaces/s1/pages/p1/media/m1", false),
    ("POST", "/api/spaces/s1/pages/p1/live", false),
    ("POST", "/api/spaces/s1/pages/p1/revisions/r1/promote", false),
    ("POST", "/api/spaces/s1/pages/p1/comments/c1/replies", false),
    ("PUT", "/api/spaces/s1/pages/p1/summary", false),
    ("PATCH", "/api/spaces/s1/pages/p1/comments/c1", false),
    ("DELETE", "/api/spaces/s1/pages/p1/claims/cl1", false),
    ("GET", "/api/spaces/s1/containers/c1/blocks", false),
    ("GET", "/api/spaces/s1/containers/c1/blocks/b1", false),
    ("POST", "/api/spaces/s1/containers/c1/blocks/place", false),
    ("POST", "/api/spaces/s1/containers/c1/blocks/b1/move", false),
    ("PATCH", "/api/spaces/s1/containers/c1/blocks/b1", false),
    ("GET", "/api/spaces/s1/page-links", false),
    ("POST", "/api/spaces/s1/page-links/l1/crystallize", false),
    ("PUT", "/api/spaces/s1/page-links/l1/resolution", false),
    ("GET", "/api/spaces/s1/page-migration", false),
    ("POST", "/api/spaces/s1/page-migration/apply", false),
    ("PUT", "/api/spaces/s1/page-migration/draft", false),
    ("GET", "/api/spaces/s1/agent-registrations", false),
    ("POST", "/api/spaces/s1/agent-registrations/query", false),
    ("GET", "/api/spaces/s1/support-handoffs/h1", false),
    ("GET", "/api/spaces/s1/support-handoffs/h1/logs", false),
    ("POST", "/api/spaces/s1/support-handoffs/h1/replies", false),
    ("GET", "/api/spaces/s1/launch-targets", false),
    ("GET", "/api/spaces/s1/cross-space-read-grants/g1", false),
    ("POST", "/api/spaces/s1/blocks/b1/transfer-home", false),
    ("POST", "/api/spaces/s1/channels/c1/agent-instances/i1/interrupt", false),
    ("GET", "/api/machine-daemons/harness-actions/a1", false),
    ("POST", "/api/admin/email-campaigns/e1/send", false),
    ("GET", "/api/automations/a1", false),
    ("POST", "/api/automations/a1/pause", false),
    ("POST", "/api/relay-v2/private-r2/upload-intents", true),
    ("POST", "/api/channels/c1/messages/m1/attachments", true),
    ("PUT", "/api/relay-v2/private-r2/uploads/u1", true),
    ("PUT", "/api/relay-v2/private-r2/uploads/u1/staging/scope/s1", true),
    ("PUT", "/api/relay-v2/private-r2/uploads/u1/multipart/parts/12", true),
    ("POST", "/api/relay-v2/private-r2/uploads/u1/verify", true),
    ("POST", "/api/relay-v2/private-r2/uploads/u1/multipart/complete", true),
  ]
  for c in allow_cases {
    assert_eq(evaluate_agent_run_http_route(c.0, c.1, c.2), "allow")
  }
  assert_eq(evaluate_agent_run_http_route("POST", "/api/channels/ch-1/transfer-proposals", false), "check_transfer:ch-1")
  let deny_cases : FixedArray[(String, String, Bool)] = [
    ("GET", "no-slash", false),
    ("GET", "/api//double", false),
    ("GET", "/api/channels/c1/unknown/x", false),
    ("POST", "/api/channels/c1/unknown", false),
    ("DELETE", "/api/channels/c1/unknown", false),
    ("PATCH", "/api/channels/c1/unknown", false),
    ("PUT", "/api/channels/c1/unknown", false),
    ("HEAD", "/api/channels/c1/memory", false),
    ("GET", "/api/channels", false), // ok skip below
  ]
  ignore(deny_cases)
  assert_eq(evaluate_agent_run_http_route("GET", "no-slash", false), "deny")
  assert_eq(evaluate_agent_run_http_route("GET", "/api//double", false), "deny")
  assert_eq(evaluate_agent_run_http_route("GET", "/api/channels/c1", false), "deny")
  assert_eq(evaluate_agent_run_http_route("GET", "/api/channels/c1/unknown", false), "deny")
  assert_eq(evaluate_agent_run_http_route("POST", "/api/channels/c1/unknown", false), "deny")
  assert_eq(evaluate_agent_run_http_route("DELETE", "/api/channels/c1/unknown", false), "deny")
  assert_eq(evaluate_agent_run_http_route("PATCH", "/api/channels/c1/unknown", false), "deny")
  assert_eq(evaluate_agent_run_http_route("PUT", "/api/channels/c1/unknown", false), "deny")
  assert_eq(evaluate_agent_run_http_route("HEAD", "/api/channels/c1/memory", false), "deny")
  assert_eq(evaluate_agent_run_http_route("GET", "/api/spaces/s1", false), "deny")
  assert_eq(evaluate_agent_run_http_route("GET", "/api/spaces/s1/pages/p1/automations/a1/bad/extra", false), "deny")
  assert_eq(evaluate_agent_run_http_route("GET", "/api/spaces/s1/pages/p1/unknown", false), "deny")
  assert_eq(evaluate_agent_run_http_route("POST", "/api/spaces/s1/pages/p1/unknown", false), "deny")
  assert_eq(evaluate_agent_run_http_route("HEAD", "/api/spaces/s1/pages/p1/unknown", false), "deny")
  assert_eq(evaluate_agent_run_http_route("GET", "/api/spaces/s1/containers/c1/unknown", false), "deny")
  assert_eq(evaluate_agent_run_http_route("HEAD", "/api/spaces/s1/page-links/l1/unknown", false), "deny")
  assert_eq(evaluate_agent_run_http_route("DELETE", "/api/spaces/s1/page-migration", false), "deny")
  assert_eq(evaluate_agent_run_http_route("DELETE", "/api/spaces/s1/agent-registrations", false), "deny")
  assert_eq(evaluate_agent_run_http_route("DELETE", "/api/spaces/s1/support-handoffs/h1", false), "deny")
  assert_eq(evaluate_agent_run_http_route("GET", "/api/spaces/s1/unknown", false), "deny")
  assert_eq(evaluate_agent_run_http_route("PUT", "/api/relay-v2/private-r2/uploads/u1/multipart/parts/0", true), "deny")
  assert_eq(evaluate_agent_run_http_route("PUT", "/api/relay-v2/private-r2/uploads/u1/multipart/parts/1a", true), "deny")
  assert_eq(evaluate_agent_run_http_route("PUT", "/api/relay-v2/private-r2/uploads/u1/other", true), "deny")
  assert_eq(evaluate_agent_run_http_route("POST", "/api/relay-v2/private-r2/uploads/u1/other", true), "deny")
  assert_eq(evaluate_agent_run_http_route("DELETE", "/api/relay-v2/private-r2/uploads/u1", true), "deny")
  assert_eq(evaluate_agent_run_http_route("GET", "/api/other", true), "deny")

  assert_eq(is_valid_blob_visibility_scope("bad"), false)
  assert_eq(is_valid_blob_visibility_scope("channel:c1"), true)
  assert_eq(is_valid_blob_visibility_scope("space:s1"), true)
  assert_eq(is_valid_relay_channel_id("c1"), true)
  assert_eq(build_product_command_id("fam", "s1", "", "", "u"), "product:fam:s1")
  assert_eq(build_product_command_id("fam", "", "ik", "", "u"), "product:fam:ik")
  assert_eq(build_product_command_id("fam", "", "", "rk", "u"), "product:fam:rk")
  assert_eq(build_product_command_id("fam", "", "", "", "u"), "product:fam:u")

  assert_eq(shield_leading_mention_token("@gh"), "@\u{200B}gh")
  assert_eq(shield_leading_mention_token("gh"), "gh")
  assert_eq(legacy_app_connector_action_label("slack", "x"), "")
  assert_eq(legacy_app_connector_action_label("github", "issue_to_channel"), "Issue to channel")
  assert_eq(legacy_app_connector_action_label("github", "issue_to_thread"), "Issue to thread")
  assert_eq(legacy_app_connector_action_label("github", "other"), "")

  assert_eq(parse_leading_app_mention_token("   ").found, false)
  assert_eq(parse_leading_app_mention_token("hello").found, false)
  assert_eq(parse_leading_app_mention_token("@ ").found, false)
  assert_eq(parse_leading_app_mention_token("@gh!").found, false)
  let m1 = parse_leading_app_mention_token("\u{200B}＠\u{FEFF}GitHub:issue_to_channel:arg1  hello")
  assert_eq(m1.found, true)
  assert_eq(m1.appId, "github")
  assert_eq(m1.actionId, "issue_to_channel")
  assert_eq(m1.canonicalToken, "@github:issue_to_channel")
  let m2 = parse_leading_app_mention_token("@linear")
  assert_eq(m2.found, true)
  assert_eq(m2.canonicalToken, "@linear")

  assert_eq(resolve_client_key("1.2.3.4", ""), "1.2.3.4")
  assert_eq(resolve_client_key("", "5.6.7.8, 9.9.9.9"), "5.6.7.8")
  assert_eq(resolve_client_key("", "5.6.7.8"), "5.6.7.8")
  assert_eq(resolve_client_key("", "   "), "unknown")
  assert_true(extract_route_report_ids_json("{\"spaceId\":\"s1\",\"other\":\"x\",\"badId\":1}").contains("\"spaceId\":\"s1\""))
  assert_eq(trim_hub_origin(" https://a.com/ "), "https://a.com")

  assert_true(plan_auth_cors_headers_json("", "", "").contains("\"apply\":false"))
  assert_true(plan_auth_cors_headers_json("https://a.com", "x-a", "Origin").contains("\"allowHeaders\":\"x-a\""))
  assert_true(plan_auth_cors_headers_json("https://a.com", "", "").contains("authorization, content-type"))
  assert_true(plan_relay_r2_private_error_json(401, "nope", "").contains("not_authenticated"))
  assert_true(plan_relay_r2_private_error_json(403, "nope", "").contains("forbidden"))
  assert_true(plan_relay_r2_private_error_json(503, "down", "ref1").contains("\"retryable\":true"))
  assert_true(plan_relay_r2_private_error_json(500, "err", "").contains("\"retryable\":false"))
  assert_eq(plan_private_upload_scope_check("bad", "space:s1"), "invalid")
  assert_eq(plan_private_upload_scope_check("space:s1", "space:s1"), "ok:")
  assert_eq(plan_private_upload_scope_check("channel:c1", "space:s1"), "ok:c1")
  assert_eq(match_known_app_mention("github", "act", "[{\"appId\":\"GitHub\",\"actionId\":\"ACT\"}]"), true)
  assert_eq(match_known_app_mention("github", "act", "[1,{\"appId\":\"other\"}]"), false)
  assert_true(plan_request_failure_json("auth", "m", "").contains("401"))
  assert_true(plan_request_failure_json("permission", "m", "").contains("403"))
  assert_true(plan_request_failure_json("internal", "", "ref1").contains("\"reference\":\"ref1\""))
  assert_true(build_inferred_app_mention_json("@github:issue_to_channel", "github", "GitHub", "connected", "issue_to_channel", "", "body").contains("Issue to channel"))
  assert_true(build_inferred_app_mention_json("@gh", "gh", "GH", "connected", "", "Custom", "body").contains("Custom"))
}
