///| Comprehensive unit tests covering common, channel_links, instance_live_state,
/// image_viewer_motion, platform_admin_analytics, flow_selection_delete_plan,
/// workspace_shell_presence, memory_cursor_trail_model, and proof_term_model.

///|
fn wrap_v(inner : String) -> String {
  "{\"v\":" + inner + "}"
}

///|
test "common helpers edge cases" {
  assert_eq(vw_trim("  \u00A0\u3000hello\t\n "), "hello")
  assert_eq(vw_trim_end("abc  \r\n"), "abc")
  assert_eq(vw_slice("abc", -2, 10), "abc")
  assert_eq(vw_slice("abc", 5, 2), "")
  assert_eq(vw_lower_ascii("ABCxyz123"), "abcxyz123")
  assert_eq(vw_lower_ascii("already"), "already")
  assert_eq(vw_collapse_ws("  a \t\n b   c "), "a b c")
  assert_eq(vw_clip_text("hello", 10), "hello")
  assert_eq(vw_clip_text("hello world", 5), "hell…")
  assert_eq(vw_clip_text("hello", 1), "h…")
  assert_eq(vw_compact_text("  a  b  ", 10), "a b")
  assert_eq(vw_compact_text("hello   world", 6), "hello…")
  assert_eq(vw_starts_with("abc", "abcd"), false)
  assert_eq(vw_starts_with("abc", "ab"), true)
  assert_eq(vw_starts_with("abc", "ax"), false)
  assert_eq(vw_index_of("abc", "", -1), 0)
  assert_eq(vw_index_of("abc", "", 5), -1)
  assert_eq(vw_index_of("abc", "abcd", 0), -1)
  assert_eq(vw_index_of("abcabc", "bc", 2), 4)
  assert_eq(vw_index_of("abc", "z", 0), -1)
  assert_eq(vw_last_index_of_cu("a-b-c", 0x2D, 10), 3)
  assert_eq(vw_last_index_of_cu("abc", 0x2D, 2), -1)
  assert_eq(vw_cmp_cu("ab", "ab"), 0)
  assert_eq(vw_cmp_cu("ab", "abc"), -1)
  assert_eq(vw_cmp_cu("abc", "ab"), 1)
  assert_eq(vw_cmp_cu("a", "b"), -1)
  assert_eq(vw_cmp_cu("b", "a"), 1)
  assert_eq(vw_cmp_locale("a", "A"), 1)
  assert_eq(vw_cmp_locale("a", "b"), -1)
  assert_eq(vw_join([], ","), "")
  assert_eq(vw_join(["a", "b"], ","), "a,b")
  assert_eq(vw_parse_sentinel(""), None)
  assert_eq(vw_parse_sentinel("not json"), None)
  assert_eq(vw_parse_sentinel("123"), None)
  assert_eq(vw_parse_sentinel("{}"), None)
  assert_eq(vw_parse_sentinel("{\"v\":{\"\\u0000$xm\":\"u\"}}"), None)
  let sentinel_map : Map[String, Json] = Map([])
  sentinel_map["\u0000$xm"] = Json::string("x")
  assert_eq(vw_as_obj(Json::object(sentinel_map)), None)
  assert_eq(vw_as_obj(Json::null()), None)
  assert_eq(vw_is_undef_sentinel(Json::null()), false)
  assert_eq(vw_is_undef_sentinel(Json::object(sentinel_map)), false)
  assert_eq(vw_get_str(Map([]), "k"), None)
  assert_eq(vw_get_num(Map([]), "k"), None)
  assert_eq(vw_get_bool(Map([("t", Json::boolean(true)), ("f", Json::boolean(false))]), "f"), Some(false))
  assert_eq(vw_get_bool(Map([]), "k"), None)
  assert_eq(vw_get_arr(Map([]), "k"), None)
  assert_eq(vw_get_obj(Map([]), "k"), None)
  assert_eq(vw_json_opt_str(None), Json::null())
  assert_eq(vw_json_opt_str(Some("x")), Json::string("x"))
  assert_eq(vw_is_ws(0x1680), true)
  assert_eq(vw_is_ws(0x2005), true)
  assert_eq(vw_is_ws(0x2028), true)
  assert_eq(vw_is_ws(0x2029), true)
  assert_eq(vw_is_ws(0x202F), true)
  assert_eq(vw_is_ws(0x205F), true)
  assert_eq(vw_is_ws(0xFEFF), true)
}

///|
test "channel_links full coverage" {
  assert_eq(cl_share_snapshot_tag("3", "2026-01-01", "open", true, false, ""), "3|2026-01-01|open|1|null")
  assert_eq(cl_share_snapshot_tag("", "", "closed", false, true, "my-slug"), "||closed|0|s:my-slug")

  let s1 = cl_effective_share_state(true, true, "pub1", true, false, "slug1", true, true, true, "open", false, "", false, "", false, "closed")
  assert_eq(s1.publicId, Some("pub1"))
  assert_eq(s1.publicSlug, Some("slug1"))
  assert_eq(s1.published, true)
  let s2 = cl_effective_share_state(true, false, "", true, true, "", false, false, false, "", true, "basePub", true, "baseSlug", true, "closed")
  assert_eq(s2.publicId, Some("basePub"))
  assert_eq(s2.publicSlug, None)
  assert_eq(s2.published, false)
  let s3 = cl_effective_share_state(false, false, "", false, false, "", false, false, false, "", false, "", false, "", false, "open")
  assert_eq(s3.publicId, None)
  assert_eq(s3.publicSlug, None)
  let s4 = cl_effective_share_state(false, false, "", false, false, "", false, false, false, "", false, "", true, "bs", true, "open")
  assert_eq(s4.publicSlug, Some("bs"))
  assert_eq(s4.published, true)

  assert_eq(cl_entity_token("!!!", "s"), "sunknown")
  assert_eq(cl_entity_token("0000", "c"), "c0")
  assert_eq(cl_entity_token("001a", "s"), "sq")
  assert_eq(cl_entity_token("ABCDEF0123", "c").length() > 1, true)
  assert_eq(cl_entity_token("non-hex-xyz-123456", "s"), "snonhexxyz1")

  assert_eq(cl_sanitize_route_slug("  ##Hello World!  "), "hello-world-")
  assert_eq(cl_channel_title("#General", "ch-1"), "General")
  assert_eq(cl_channel_title("", "1234567890abcdef"), "1234567890")
  assert_eq(cl_space_route_key(true, "My Space", "deadbeef", "fb"), "my-space-" + cl_entity_token("deadbeef", "s"))
  assert_eq(cl_space_route_key(false, "", "", "fb"), "space-" + cl_entity_token("fb", "s"))
  assert_eq(cl_channel_route_key("", "id1"), "id1--id1")
  assert_eq(cl_channel_route_key("---", "id2"), "untitled--id2")
  assert_eq(cl_channel_route_key("#", "id3"), "channel--id3")

  assert_eq(cl_exact_channel_id_from_decoded_key("no-sep"), None)
  assert_eq(cl_exact_channel_id_from_decoded_key("foo--  "), None)
  assert_eq(cl_exact_channel_id_from_decoded_key("foo--ch-9"), Some("ch-9"))

  assert_eq(cl_route_entity_token_from_key("bad", "cc"), None)
  assert_eq(cl_route_entity_token_from_key("foo-c123", "c"), None)
  assert_eq(cl_route_entity_token_from_key("foo-x12345678", "c"), None)
  assert_eq(cl_route_entity_token_from_key("foo-c1234567A", "c"), None)
  assert_eq(cl_route_entity_token_from_key("foo-c12345678", "c"), Some("c12345678"))
  assert_eq(cl_route_entity_token_from_key("c123456789ab", "c"), Some("c123456789ab"))

  assert_eq(cl_route_channel_target("  ", "  ").found, false)
  assert_eq(cl_route_channel_target("slug--id-1", "slug--id-1").channelId, Some("id-1"))
  let uuid = "12345678-1234-1234-1234-123456789abc"
  assert_eq(cl_route_channel_target(uuid, uuid).channelId, Some(uuid))
  assert_eq(cl_route_channel_target("12345678x1234-1234-1234-123456789abc", "x").found, true)
  assert_eq(cl_route_channel_target("12345678-1234-1234-1234-123456789abz", "z").found, true)
  assert_eq(cl_route_channel_target("legacy-c12345678", "legacy-c12345678").routeToken, Some("c12345678"))
  assert_eq(cl_route_channel_target("barekey", "barekey").channelId, Some("barekey"))

  assert_eq(cl_parse_internal_path([], "").matched, false)
  assert_eq(cl_parse_internal_path(["channels", "  "], "").matched, false)
  assert_eq(cl_parse_internal_path(["c", "ch1"], "").channelKey, "ch1")
  assert_eq(cl_parse_internal_path(["other", "ch1"], "").matched, false)
  assert_eq(cl_parse_internal_path(["app"], "").matched, false)
  assert_eq(cl_parse_internal_path(["app", "sp1", "channels"], "").matched, false)
  let p1 = cl_parse_internal_path(["app", "sp1", "channels", "ch2"], "")
  assert_eq(p1.spaceKey, Some("sp1"))
  assert_eq(p1.channelKey, "ch2")
  let p2 = cl_parse_internal_path(["app", "sp1"], "ch3")
  assert_eq(p2.channelKey, "ch3")
  assert_eq(cl_parse_internal_path(["app", "", "c", "ch4"], "").spaceKey, None)

  let sp_id = "sp-id-12345678"
  let sp_tok = cl_entity_token(sp_id, "s")
  assert_eq(cl_resolve_space_route_key([], [], [], [], "k", "k"), None)
  assert_eq(cl_resolve_space_route_key([sp_id], ["S"], [sp_id], ["s-" + sp_tok], sp_id, sp_id), Some(sp_id))
  assert_eq(cl_resolve_space_route_key([sp_id], ["S"], [sp_id], ["s-" + sp_tok], "S-" + sp_tok, "s-" + sp_tok), Some(sp_id))
  assert_eq(cl_resolve_space_route_key([sp_id], ["S"], [sp_id], ["other"], "x-" + sp_tok, "x-" + sp_tok), Some(sp_id))
  assert_eq(cl_resolve_space_route_key([sp_id], ["S"], [sp_id], ["other"], "miss-s00000000", "miss-s00000000"), None)
  assert_eq(cl_resolve_space_route_key([sp_id], ["S"], [sp_id], ["other"], "no-tok", "no-tok"), None)

  assert_eq(cl_resolve_cached_space_id([], [], "k", "k"), None)
  assert_eq(cl_resolve_cached_space_id([sp_id], [sp_id], sp_id, sp_id), Some(sp_id))
  assert_eq(cl_resolve_cached_space_id([sp_id], [sp_id], "x-" + sp_tok, "x-" + sp_tok), Some(sp_id))
  assert_eq(cl_resolve_cached_space_id([sp_id], [sp_id], "x-s00000000", "x-s00000000"), None)
  assert_eq(cl_resolve_cached_space_id([sp_id], [sp_id], "notok", "notok"), None)

  let ch_id = "ch-1234567890"
  let ch_tok = cl_entity_token(ch_id, "c")
  assert_eq(cl_resolve_channel_route_index([], [], [], [], [], "k", "k", "k", ""), -1)
  assert_eq(cl_resolve_channel_route_index([ch_id, "ch-2"], ["sp1", "sp2"], [ch_id, "ch-2"], ["pub1", ""], ["rk1", "rk2"], "pub1", "pub1", "pub1", "sp1"), 0)
  assert_eq(cl_resolve_channel_route_index([ch_id, "ch-2"], ["sp1", "sp2"], [ch_id, "ch-2"], ["", ""], ["rk1", "rk2"], "slug--ch-2", "slug--ch-2", "slug--ch-2", "sp2"), 1)
  assert_eq(cl_resolve_channel_route_index([ch_id, "ch-2"], ["sp1", "sp2"], [ch_id, "ch-2"], ["", ""], ["rk1", "rk2"], "RK2", "RK2", "rk2", "sp2"), 1)
  assert_eq(cl_resolve_channel_route_index([ch_id, "ch-2"], ["sp1", "sp2"], [ch_id, "ch-2"], ["", ""], ["rk1", "rk2"], "old-" + ch_tok, "old-" + ch_tok, "old-" + ch_tok, "sp1"), 0)
  assert_eq(cl_resolve_channel_route_index([ch_id], ["sp1"], [ch_id], [""], ["rk1"], "old-c00000000", "old-c00000000", "old-c00000000", "sp2"), -1)
  assert_eq(cl_resolve_channel_route_index([ch_id], ["sp1"], [ch_id], [""], ["rk1"], "old-c00000000", "old-c00000000", "old-c00000000", ""), -1)
  assert_eq(cl_resolve_channel_route_index([ch_id], ["sp1"], [ch_id], [""], ["rk1"], "none", "none", "none", ""), -1)
}

///|
test "instance_live_state full coverage" {
  assert_eq(il_is_valid_frame_json("", 100), false)
  assert_eq(il_is_valid_frame_json(wrap_v("null"), 100), false)
  assert_eq(il_is_valid_frame_json(wrap_v("{\"type\":\"other\"}"), 100), false)
  assert_eq(il_is_valid_frame_json(wrap_v("{\"type\":\"instance_live\",\"instanceId\":\"\"}"), 100), false)
  assert_eq(il_is_valid_frame_json(wrap_v("{\"type\":\"instance_live\",\"instanceId\":\"i\",\"channelId\":\"\"}"), 100), false)
  assert_eq(il_is_valid_frame_json(wrap_v("{\"type\":\"instance_live\",\"instanceId\":\"i\",\"channelId\":\"c\",\"segmentId\":\"\"}"), 100), false)
  assert_eq(il_is_valid_frame_json(wrap_v("{\"type\":\"instance_live\",\"instanceId\":\"i\",\"channelId\":\"c\",\"segmentId\":\"s\",\"seq\":1.5}"), 100), false)
  assert_eq(il_is_valid_frame_json(wrap_v("{\"type\":\"instance_live\",\"instanceId\":\"i\",\"channelId\":\"c\",\"segmentId\":\"s\",\"seq\":1,\"state\":\"bad\"}"), 100), false)
  assert_eq(il_is_valid_frame_json(wrap_v("{\"type\":\"instance_live\",\"instanceId\":\"i\",\"channelId\":\"c\",\"segmentId\":\"s\",\"seq\":1,\"state\":\"thinking\",\"append\":123}"), 100), false)
  assert_eq(il_is_valid_frame_json(wrap_v("{\"type\":\"instance_live\",\"instanceId\":\"i\",\"channelId\":\"c\",\"segmentId\":\"s\",\"seq\":1,\"state\":\"thinking\",\"append\":\"abcdef\"}"), 3), false)
  assert_eq(il_is_valid_frame_json(wrap_v("{\"type\":\"instance_live\",\"instanceId\":\"i\",\"channelId\":\"c\",\"segmentId\":\"s\",\"seq\":1,\"state\":\"thinking\",\"phaseSince\":-1}"), 100), false)
  assert_eq(il_is_valid_frame_json(wrap_v("{\"type\":\"instance_live\",\"instanceId\":\"i\",\"channelId\":\"c\",\"segmentId\":\"s\",\"seq\":1,\"state\":\"tool\",\"append\":{\"\\u0000$xm\":\"u\"},\"phaseSince\":100}"), 100), true)
  assert_eq(il_is_valid_frame_json(wrap_v("{\"type\":\"instance_live\",\"instanceId\":\"i\",\"channelId\":\"c\",\"segmentId\":\"s\",\"seq\":1,\"state\":\"idle\",\"phaseSince\":{\"\\u0000$xm\":\"u\"}}"), 100), true)

  assert_eq(il_apply_frame_json("", "", 1000.0, 200), "{\"action\":\"noop\"}")
  assert_eq(il_apply_frame_json(wrap_v("null"), wrap_v("null"), 1000.0, 200), "{\"action\":\"noop\"}")
  let idle_f = wrap_v("{\"instanceId\":\"i1\",\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":1,\"state\":\"idle\"}")
  assert_eq(il_apply_frame_json(wrap_v("{\"\\u0000$xm\":\"u\"}"), idle_f, 1000.0, 200), "{\"action\":\"noop\"}")
  assert_eq(il_apply_frame_json(wrap_v("{\"segmentId\":\"s1\"}"), idle_f, 1000.0, 200), "{\"action\":\"delete\"}")

  // Tool begin with detail & diff, then enrich, then unchanged, then target change, then cap > 50, then clear
  let f1 = wrap_v("{\"instanceId\":\"i1\",\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":1,\"state\":\"tool\",\"toolName\":\"\",\"toolDetail\":\"  \",\"toolDiff\":\"   \",\"workMessageId\":\"w1\",\"anchorMessageId\":\"a1\",\"phaseSince\":900}")
  let r1 = il_apply_frame_json(wrap_v("{\"\\u0000$xm\":\"u\"}"), f1, 1000.0, 100)
  assert_eq(vw_contains(r1, "\"tool\":\"tool\""), true)

  let held1 = wrap_v("{\"instanceId\":\"i1\",\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":1,\"state\":\"tool\",\"toolName\":\"Read\",\"phaseSince\":900,\"authoritativePhaseSince\":true,\"workSince\":1000,\"actions\":1,\"steps\":[{\"tool\":\"Read\",\"at\":1000}],\"workMessageId\":\"w1\",\"anchorMessageId\":\"a1\",\"workEnded\":\"w0\"}")
  let f_enrich = wrap_v("{\"instanceId\":\"i1\",\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":2,\"state\":\"tool\",\"toolName\":\"Read\",\"toolDetail\":\"a.ts\",\"toolDiff\":\"+1\",\"workMessageId\":\"w1\"}")
  let r_enrich = il_apply_frame_json(held1, f_enrich, 1010.0, 100)
  assert_eq(vw_contains(r_enrich, "\"detail\":\"a.ts\""), true)
  assert_eq(vw_contains(r_enrich, "\"diff\":\"+1\""), true)

  let held2 = wrap_v("{\"instanceId\":\"i1\",\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":2,\"state\":\"tool\",\"toolName\":\"Read\",\"phaseSince\":900,\"authoritativePhaseSince\":true,\"workSince\":1000,\"actions\":1,\"steps\":[{\"tool\":\"Read\",\"detail\":\"a.ts\",\"diff\":\"+1\",\"at\":1000}],\"workMessageId\":\"w1\"}")
  let r_same = il_apply_frame_json(held2, f_enrich, 1020.0, 100)
  assert_eq(vw_contains(r_same, "\"stepsUnchanged\":true"), true)

  let f_target = wrap_v("{\"instanceId\":\"i1\",\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":3,\"state\":\"tool\",\"toolName\":\"Read\",\"toolDetail\":\"b.ts\",\"workMessageId\":\"w1\"}")
  let r_target = il_apply_frame_json(held2, f_target, 1030.0, 100)
  assert_eq(vw_contains(r_target, "\"actions\":2"), true)

  // New stretch clears previous steps
  let f_new = wrap_v("{\"instanceId\":\"i1\",\"channelId\":\"c1\",\"segmentId\":\"s2\",\"seq\":4,\"state\":\"writing\",\"workMessageId\":\"w2\"}")
  let r_new = il_apply_frame_json(held2, f_new, 2000.0, 100)
  assert_eq(vw_contains(r_new, "\"workMessageId\":\"w2\""), true)

  // Step cap at 50
  let fifty_steps = Array::make(50, "{\"tool\":\"T\",\"at\":1}")
  let held50 = wrap_v("{\"instanceId\":\"i1\",\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":50,\"state\":\"thinking\",\"phaseSince\":1,\"authoritativePhaseSince\":false,\"workSince\":1,\"actions\":50,\"steps\":[" + vw_join(fifty_steps, ",") + "]}")
  let r51 = il_apply_frame_json(held50, wrap_v("{\"instanceId\":\"i1\",\"channelId\":\"c1\",\"segmentId\":\"s1\",\"seq\":51,\"state\":\"tool\",\"toolName\":\"Bash\",\"toolDetail\":\"ok\",\"toolDiff\":\"diff\"}"), 3000.0, 100)
  assert_eq(vw_contains(r51, "\"actions\":51"), true)

  assert_eq(il_clear_live_work_json("", "w1", 5000.0), "null")
  assert_eq(il_clear_live_work_json(wrap_v("null"), "w1", 5000.0), "null")
  let cleared = il_clear_live_work_json(held1, "w1", 5000.0)
  assert_eq(vw_contains(cleared, "\"workEnded\":\"w1\""), true)
  assert_eq(vw_contains(cleared, "workMessageId"), false)

  assert_eq(il_live_label(false, "thinking", ""), None)
  assert_eq(il_live_label(true, "thinking", ""), Some("Thinking"))
  assert_eq(il_live_label(true, "writing", ""), Some("Writing"))
  assert_eq(il_live_label(true, "tool", "Read"), Some("Read"))
  assert_eq(il_live_label(true, "tool", ""), Some("Using a tool"))
  assert_eq(il_live_label(true, "idle", ""), None)

  assert_eq(il_resolve_phase_since(true, "thinking", 100.0, true, true, true, "thinking", 200.0).value, 100.0)
  assert_eq(il_resolve_phase_since(true, "writing", 100.0, false, true, true, "editing", 200.0).value, 200.0)
  assert_eq(il_resolve_phase_since(false, "", 0.0, false, true, true, "thinking", 250.0).value, 250.0)
  assert_eq(il_resolve_phase_since(true, "tool", 100.0, false, true, true, "thinking", 200.0).value, 100.0)
  assert_eq(il_resolve_phase_since(false, "", 0.0, false, false, false, "", 0.0).hasValue, false)

  assert_eq(il_format_progress(false, "a", "b"), None)
  assert_eq(il_format_progress(true, "status", " Checking "), Some("Checking"))
  assert_eq(il_format_progress(true, "Read", "file.ts"), Some("Read · file.ts"))
  assert_eq(il_format_progress(true, "Thinking", "  "), Some("Thinking"))
}

///|
test "image_viewer_motion full coverage" {
  assert_eq(ivm_clamp(5.0, 0.0, 3.0), 3.0)
  assert_eq(ivm_clamp(-1.0, 0.0, 3.0), 0.0)
  assert_eq(ivm_clamp(2.0, 0.0, 3.0), 2.0)

  let lim = ivm_pan_limits(200.0, 100.0, 150.0, 200.0, 2.0)
  assert_eq(lim.x, 125.0)
  assert_eq(lim.y, 0.0)

  let pv = ivm_pinch_view(1.0, 0.0, 0.0, 10.0, 20.0, 10.0, 20.0, 2.0)
  assert_eq(pv.x, -10.0)
  assert_eq(pv.y, -20.0)

  let sv1 = ivm_settle_view(2.0, 500.0, -500.0, 200.0, 200.0, 300.0, 300.0, 8.0, 0.0, 0.0)
  assert_eq(sv1.x, 50.0)
  let sv2 = ivm_settle_view(0.5, 10.0, 10.0, 200.0, 200.0, 300.0, 300.0, 8.0, 0.0, 0.0)
  assert_eq(sv2.scale, 1.0)
  assert_eq(sv2.x, 0.0)

  assert_eq(ivm_rubberband(10.0, 0.0, 0.55), 0.0)
  assert_eq(ivm_resist(-20.0, 0.0, 100.0, 200.0) < 0.0, true)
  assert_eq(ivm_resist(120.0, 0.0, 100.0, 200.0) > 100.0, true)
  assert_eq(ivm_resist(50.0, 0.0, 100.0, 200.0), 50.0)

  let ev = ivm_elastic_view(1.0, 100.0, -100.0, 200.0, 200.0, 300.0, 300.0)
  assert_eq(ev.x > 0.0, true)
  assert_eq(ivm_elastic_scale(0.5, 4.0) < 1.0, true)
  assert_eq(ivm_elastic_scale(6.0, 4.0) > 4.0, true)
  assert_eq(ivm_elastic_scale(2.0, 4.0), 2.0)

  let tv0 = ivm_thumbnail_view(10.0, 20.0, 50.0, 50.0, 0.0, 100.0)
  assert_eq(tv0.scale, 1.0)
  let tv1 = ivm_thumbnail_view(10.0, 20.0, 50.0, 100.0, 200.0, 200.0)
  assert_eq(tv1.scale, 0.25)
  let tv2 = ivm_thumbnail_view(10.0, 20.0, 100.0, 50.0, 200.0, 200.0)
  assert_eq(tv2.scale, 0.25)

  assert_eq(ivm_release_velocity_plan([], 100.0).isBurst, false)
  let burst = ivm_release_velocity_plan([{ x: 0.0, y: 0.0, time: 10.0 }, { x: 20.0, y: -5.0, time: 10.0 }], 100.0)
  assert_eq(burst.isBurst, true)
  assert_eq(burst.dx, 20.0)
  let vel = ivm_release_velocity_plan([{ x: 0.0, y: 0.0, time: 0.0 }, { x: 50.0, y: 0.0, time: 50.0 }, { x: 100.0, y: 0.0, time: 100.0 }], 100.0)
  assert_eq(vel.isBurst, false)
  assert_eq(vel.vx, 1.0)

  assert_eq(ivm_project(1.0, 0.998) > 400.0, true)

  let sp_crit = ivm_step_spring(0.0, 0.0, 100.0, 16.0, 300.0, 1.0)
  assert_eq(sp_crit.value > 0.0, true)
  let sp_under = ivm_step_spring(0.0, 0.0, 100.0, 16.0, 300.0, 0.7)
  assert_eq(sp_under.value > 0.0, true)

  let c_in = ivm_step_coast(10.0, 1.0, 0.0, 100.0, 16.0, 300.0, 1.0)
  assert_eq(c_in.value > 10.0, true)
  let c_lo = ivm_step_coast(-10.0, -1.0, 0.0, 100.0, 16.0, 300.0, 1.0)
  assert_eq(c_lo.value > -10.0 || c_lo.velocity > -1.0, true)
  let c_hi = ivm_step_coast(110.0, 1.0, 0.0, 100.0, 16.0, 300.0, 1.0)
  assert_eq(c_hi.velocity < 1.0, true)

  assert_eq(ivm_landing_velocity(0.0, 100.0, 999.0, 400.0) < 999.0, true)

  assert_eq(ivm_advance_channel(0.0, 0.0, "rest", 0.0, 0.0, 0.0, 300.0, 1.0, 0.1, 16.0).active, false)
  assert_eq(ivm_advance_channel(99.99, 0.0, "spring", 100.0, 0.0, 100.0, 300.0, 1.0, 0.5, 16.0).active, false)
  assert_eq(ivm_advance_channel(0.0, 0.0, "spring", 100.0, 0.0, 100.0, 300.0, 1.0, 0.1, 16.0).active, true)
  assert_eq(ivm_advance_channel(10.0, 0.5, "coast", 0.0, 0.0, 100.0, 300.0, 1.0, 0.1, 16.0).active, true)

  assert_eq(ivm_evaluate_spring(5.0, 1.0, 100.0, 0.0, 300.0, 1.0).value, 5.0)
  assert_eq(ivm_evaluate_spring(5.0, 1.0, 100.0, 16.0, 300.0, 1.0).value > 5.0, true)

  let track : MbtSpringTrackInput = { fromValue: 0.0, fromVelocity: 0.0, target: 100.0, response: 300.0, damping: 1.0, epsilon: 0.5 }
  let dur = ivm_spring_duration_ms([track], 800.0)
  assert_eq(dur >= 120.0, true)
  let short_track : MbtSpringTrackInput = { fromValue: 0.0, fromVelocity: 0.0, target: 0.0, response: 300.0, damping: 1.0, epsilon: 0.5 }
  assert_eq(ivm_spring_duration_ms([short_track], 800.0), 120.0)

  let kf1 = ivm_sample_image_keyframes(track, track, track, true, track, dur, 4)
  assert_eq(kf1.length(), 5)
  assert_eq(kf1[4].hasOpacity, true)
  let kf2 = ivm_sample_image_keyframes(track, track, track, false, track, dur, 2)
  assert_eq(kf2[0].hasOpacity, false)
  let okf = ivm_sample_opacity_keyframes(track, dur, 4)
  assert_eq(okf.length(), 5)
}

///|
test "platform_admin_analytics full coverage" {
  assert_eq(pa_day_number("1970-01-01"), 0)
  assert_eq(pa_day_number("2025-10-27"), 20388)
  assert_eq(pa_day_number("short"), 0)
  assert_eq(pa_day_number("xxxx-yy-zz"), 0)
  assert_eq(pa_date_of(0), "1970-01-01")
  assert_eq(pa_date_of(20388), "2025-10-27")
  assert_eq(pa_date_of(-719468), "0000-03-01")
  assert_eq(pa_date_of(-700000).length(), 10)
  assert_eq(pa_format_admin_day("2025-10-27"), "Oct 27")
  assert_eq(pa_format_admin_day("bad"), "bad")
  assert_eq(pa_range_days("7d"), 7)
  assert_eq(pa_range_days("30d"), 30)
  assert_eq(pa_range_days("90d"), 90)
  assert_eq(pa_range_days("all"), -1)
  assert_eq(pa_range_days("other"), 30)

  assert_eq(pa_first_active_date_json(""), None)
  let act = wrap_v("[{\"date\":\"2025-10-20\",\"messages\":0},{\"date\":\"2025-10-21\",\"messages\":5},{\"date\":\"2025-10-22\",\"messages\":5,\"ownMessages\":1,\"signups\":1,\"activeUsers\":2,\"activeSpaces\":1,\"agentMessages\":3,\"humanMessages\":2,\"runsStarted\":1,\"activeUsers30d\":4}]")
  assert_eq(pa_first_active_date_json(act), Some("2025-10-22"))
  let act_msg_only = wrap_v("[{\"date\":\"2025-10-20\",\"messages\":0},{\"date\":\"2025-10-21\",\"messages\":2}]")
  assert_eq(pa_first_active_date_json(act_msg_only), Some("2025-10-21"))
  assert_eq(pa_first_active_date_json(wrap_v("[{\"date\":\"2025-10-20\",\"messages\":0}]")), None)

  assert_eq(pa_period_bounds_json("", "7d").endDay, 0)
  let pb1 = pa_period_bounds_json(act, "all")
  assert_eq(pb1.currentStart, 2)
  assert_eq(pb1.hasPrevious, false)
  let pb2 = pa_period_bounds_json(wrap_v("[{\"date\":\"2025-10-20\",\"messages\":0}]"), "all")
  assert_eq(pb2.currentStart, 0)
  let pb3 = pa_period_bounds_json(act, "7d")
  assert_eq(pb3.currentEnd, 3)

  assert_eq(pa_recent_active_days([10, 20, 30, 35], 30, 15), 2)
  assert_eq(pa_active_people_json("", 0, 10), 0)
  let users = wrap_v("[{\"registeredAt\":\"2025-10-22T01:00:00-05:00\",\"spaces\":1,\"machines\":1,\"agentRegistrations\":1,\"activeDays\":[20383]},{\"registeredAt\":\"2025-10-22T23:00:00+05:00\",\"spaces\":0,\"machines\":0,\"agentRegistrations\":0,\"activeDays\":[]},{\"registeredAt\":\"2025-10-22T00:00:00+0500\",\"spaces\":0,\"machines\":0,\"agentRegistrations\":0},{\"registeredAt\":\"2025-10-22\",\"spaces\":0,\"machines\":0,\"agentRegistrations\":0},{\"registeredAt\":\"bad\",\"spaces\":0},{\"spaces\":1}]")
  assert_eq(pa_active_people_json(users, 20380, 20390), 1)

  let figs = pa_period_figures_json(act, users, 20380, 20390)
  assert_eq(vw_contains(figs, "\"activePeople\":1"), true)
  let figs_empty = pa_period_figures_json("", "", 0, 1)
  assert_eq(vw_contains(figs_empty, "\"stickiness\":null"), true)

  assert_eq(pa_change(false, 0.0, true, 1.0).hasValue, false)
  assert_eq(pa_change(true, 10.0, true, 0.0).hasValue, false)
  assert_eq(pa_change(true, 15.0, true, 10.0).value, 0.5)
  assert_eq(pa_format_change(false, 0.0), None)
  assert_eq(pa_format_change(true, 0.001), Some("no change"))
  assert_eq(pa_format_change(true, 0.25), Some("+25%"))
  assert_eq(pa_format_change(true, -0.25), Some("−25%"))
  assert_eq(pa_format_percent(false, 0.0), "—")
  assert_eq(pa_format_percent(true, 0.5), "50%")

  assert_eq(pa_registered_series_json("", 10.0), "null")
  assert_eq(pa_registered_series_json(act, 10.0), "null")
  let reg_pts = wrap_v("[{\"signups\":2},{\"signups\":3}]")
  assert_eq(pa_registered_series_json(reg_pts, 10.0), "[7,10]")

  let funnel = pa_activation_funnel_json(users, false, 20380, 20390)
  assert_eq(vw_contains(funnel, "\"registered\""), true)
  let _ = pa_activation_funnel_json("", true, 0, 1)

  let ret = pa_weekly_retention_json(users, 20390, 3)
  assert_eq(vw_contains(ret, "\"week\""), true)
  let _ = pa_weekly_retention_json("", 20390, 2)

  let b1 = pa_bucket_groups_json(["2025-10-20", "2025-10-21"], 10)
  assert_eq(b1, "[[0],[1]]")
  let b2 = pa_bucket_groups_json(["2025-10-20", "2025-10-21", "2025-10-27"], 2)
  assert_eq(b2, "[[0,1],[2]]")

  assert_eq(pa_nice_ceiling(0.0), 2.0)
  assert_eq(pa_nice_ceiling(1.0), 2.0)
  assert_eq(pa_nice_ceiling(13.0), 16.0)
  assert_eq(pa_nice_ceiling(0.5), 2.0)
}

///|
test "flow_selection_delete_plan full coverage" {
  assert_eq(fsd_prepare_selection_json("", 0), "{\"kind\":\"none\"}")
  assert_eq(fsd_prepare_selection_json(wrap_v("[]"), 0), "{\"kind\":\"none\"}")
  assert_eq(fsd_prepare_selection_json(wrap_v("[{\"blockId\":\"b1\",\"body\":\"hi\",\"editable\":true,\"hasAttachments\":false,\"startOffset\":0,\"endOffset\":0}]"), 0), "{\"kind\":\"none\"}")
  assert_eq(fsd_prepare_selection_json(wrap_v("[{\"blockId\":\"b1\",\"body\":\"hi\",\"editable\":false,\"hasAttachments\":false,\"startOffset\":0,\"endOffset\":2}]"), 0), "{\"kind\":\"none\"}")

  // Direct single empty attachment recall
  let att = wrap_v("[{\"blockId\":\"b1\",\"body\":\"\",\"editable\":true,\"hasAttachments\":true,\"deleteAttachments\":true,\"startOffset\":0,\"endOffset\":0}]")
  assert_eq(vw_contains(fsd_prepare_selection_json(att, 0), "\"kind\":\"direct\""), true)
  assert_eq(fsd_prepare_selection_json(att, 3), "{\"kind\":\"none\"}")

  // Single block with outer non-editable trimmed
  let outer = wrap_v("[{\"blockId\":\"b0\",\"body\":\"x\",\"editable\":false,\"hasAttachments\":false,\"startOffset\":0,\"endOffset\":1},{\"blockId\":\"b1\",\"body\":\"hello\",\"editable\":true,\"hasAttachments\":false,\"startOffset\":1,\"endOffset\":4}]")
  assert_eq(vw_contains(fsd_prepare_selection_json(outer, 0), "\"kind\":\"single\""), true)
  let outer_untouched = wrap_v("[{\"blockId\":\"b0\",\"body\":\"x\",\"editable\":false,\"hasAttachments\":false,\"startOffset\":0,\"endOffset\":1},{\"blockId\":\"b1\",\"body\":\"hello\",\"editable\":true,\"hasAttachments\":false,\"startOffset\":0,\"endOffset\":0},{\"blockId\":\"b2\",\"body\":\"y\",\"editable\":false,\"hasAttachments\":false,\"startOffset\":0,\"endOffset\":1}]")
  assert_eq(fsd_prepare_selection_json(outer_untouched, 0), "{\"kind\":\"none\"}")

  // Single plan build
  assert_eq(fsd_build_single_plan_json("", false, 0, 1, 0, ""), "null")
  assert_eq(fsd_build_single_plan_json("", true, 0, 1, 0, ""), "null")
  let only_j = wrap_v("{\"blockId\":\"b1\",\"body\":\"hello\",\"editable\":true,\"hasAttachments\":false,\"startOffset\":0,\"endOffset\":5}")
  assert_eq(vw_contains(fsd_build_single_plan_json(only_j, true, 0, 5, 0, ""), "\"recall\""), true)
  assert_eq(vw_contains(fsd_build_single_plan_json(only_j, true, 1, 4, 2, "i"), "\"hio\""), true)

  // Multi block prepare & build (contiguous, attachment-first recall, empty merge recall, barrier, invalid fallback)
  let multi_in = wrap_v("[{\"blockId\":\"b1\",\"body\":\"aa\",\"editable\":true,\"hasAttachments\":false,\"startOffset\":1,\"endOffset\":2},{\"blockId\":\"b2\",\"body\":\"mid\",\"editable\":true,\"hasAttachments\":true,\"deleteAttachments\":false,\"startOffset\":0,\"endOffset\":3},{\"blockId\":\"b3\",\"body\":\"bar\",\"editable\":false,\"hasAttachments\":false,\"startOffset\":0,\"endOffset\":3},{\"blockId\":\"b4\",\"body\":\"bb\",\"editable\":true,\"hasAttachments\":false,\"startOffset\":0,\"endOffset\":1}]")
  let prep_m = fsd_prepare_selection_json(multi_in, 0)
  assert_eq(vw_contains(prep_m, "\"hasMiddleBarrier\":true"), true)
  assert_eq(vw_contains(prep_m, "\"hasMiddleEditable\":true"), true)

  assert_eq(fsd_build_multi_plan_json("", false, true, 0, 0, 0, ""), "null")
  assert_eq(fsd_build_multi_plan_json(wrap_v("[{}]"), false, true, 0, 0, 0, ""), "null")
  assert_eq(fsd_build_multi_plan_json(multi_in, false, false, 0, 0, 0, "x"), "null")
  assert_eq(fsd_build_multi_plan_json(multi_in, false, false, 0, 0, 0, ""), "null")
  let att_span = wrap_v("[{\"blockId\":\"b1\",\"body\":\"\",\"editable\":true,\"hasAttachments\":true,\"deleteAttachments\":true,\"startOffset\":0,\"endOffset\":0},{\"blockId\":\"b2\",\"body\":\"tail\",\"editable\":true,\"hasAttachments\":false,\"startOffset\":0,\"endOffset\":0}]")
  assert_eq(vw_contains(fsd_build_multi_plan_json(att_span, false, false, 0, 0, 0, ""), "\"recall\""), true)
  assert_eq(vw_contains(fsd_build_multi_plan_json(att_span, false, true, 0, 0, 0, "X"), "\"Xtail\""), true)

  let two_edit = wrap_v("[{\"blockId\":\"b1\",\"body\":\"hello\",\"editable\":true,\"hasAttachments\":false,\"startOffset\":0,\"endOffset\":5},{\"blockId\":\"b2\",\"body\":\"mid\",\"editable\":true,\"hasAttachments\":false,\"startOffset\":0,\"endOffset\":3},{\"blockId\":\"b3\",\"body\":\"world\",\"editable\":true,\"hasAttachments\":false,\"startOffset\":0,\"endOffset\":5}]")
  assert_eq(vw_contains(fsd_build_multi_plan_json(two_edit, false, true, 0, 5, 0, ""), "\"focusBlockId\":null"), true)
  assert_eq(vw_contains(fsd_build_multi_plan_json(two_edit, false, true, 2, 3, 2, ""), "\"movedSuffixFrom\":\"b3\""), true)

  // Barrier cases: both first recalled and first edited, last recalled and last edited
  assert_eq(vw_contains(fsd_build_multi_plan_json(multi_in, true, true, 0, 1, 0, ""), "\"focusBlockId\":\"b4\""), true)
  assert_eq(vw_contains(fsd_build_multi_plan_json(multi_in, true, true, 1, 2, 1, ""), "\"focusBlockId\":\"b1\""), true)
}

///|
test "workspace_shell_presence full coverage" {
  assert_eq(wsp_is_older_than(@double.not_a_number, 1000.0, 100.0), false)
  assert_eq(wsp_is_older_than(500.0, 1000.0, 100.0), true)
  assert_eq(wsp_is_machine_offline("offline", "machine_offline"), true)
  assert_eq(wsp_presence_display_status("offline", "", "machine_offline"), "machine offline")
  assert_eq(wsp_presence_display_status("offline", "sleeping", ""), "sleeping")
  assert_eq(wsp_presence_display_status("", "", ""), "offline")
  assert_eq(wsp_presence_status_label("offline", "", "", "machine_offline"), "Machine offline")
  assert_eq(wsp_presence_status_label("offline", "waking", "", ""), "Starting")
  assert_eq(wsp_presence_status_label("offline", "wake_failed", "", ""), "Wake failed")
  assert_eq(wsp_presence_status_label("offline", "sleeping", "", ""), "Sleeping")
  assert_eq(wsp_presence_status_label("offline", "interrupted", "", ""), "Interrupted")
  assert_eq(wsp_presence_status_label("online", "", "Reading", ""), "Reading")
  assert_eq(wsp_presence_status_label("busy", "", "", ""), "Busy")
  assert_eq(wsp_presence_status_label("waiting", "", "", ""), "Waiting")
  assert_eq(wsp_presence_status_label("online", "", "", ""), "online")
  assert_eq(wsp_agent_instance_presence_label("online", "", "", "", "limit"), "Limit")
  assert_eq(wsp_agent_instance_presence_label("online", "", "", "", "warning"), "online")

  assert_eq(wsp_is_trace_delta_phase("assistant_delta"), true)
  assert_eq(wsp_is_trace_delta_phase("output_delta"), true)
  assert_eq(wsp_is_trace_delta_phase("other"), false)

  assert_eq(wsp_is_agent_trace_event("c1", "", "", "", "", "c2", false, [], [], "", "A", false), false)
  assert_eq(wsp_is_agent_trace_event("c1", "i1", "", "", "", "c1", true, [], [], "", "A", false), false)
  assert_eq(wsp_is_agent_trace_event("c1", "i2", "", "", "", "c1", true, ["i1"], [], "", "A", false), false)
  assert_eq(wsp_is_agent_trace_event("c1", "i1", "", "", "", "c1", true, ["i1"], ["i1"], "", "A", false), true)
  assert_eq(wsp_is_agent_trace_event("c1", "i1", "ag1", "", "", "c1", true, ["i1"], [], "ag1", "A", false), true)
  assert_eq(wsp_is_agent_trace_event("c1", "", "", "", " alpha ", "c1", false, [], [], "", "Alpha", false), true)
  assert_eq(wsp_is_agent_trace_event("c1", "", "", "", "other", "c1", false, [], [], "ag1", "Alpha", false), false)

  let sorted = wsp_sort_work_event_indices([true, false, true, true], [100.0, 999.0, 200.0, 200.0])
  assert_eq(sorted.length(), 3)
  assert_eq(sorted[0], 2)
  assert_eq(sorted[1], 3)
  assert_eq(sorted[2], 0)

  assert_eq(wsp_agent_instance_display_status(true, "offline", "sleeping", "", false, false, false, "", true, ""), "sleeping")
  assert_eq(wsp_agent_instance_display_status(true, "online", "", "", true, true, false, "", true, ""), "waiting")
  assert_eq(wsp_agent_instance_display_status(true, "busy", "", "", true, false, false, "", true, ""), "busy")
  assert_eq(wsp_agent_instance_display_status(false, "", "", "", false, false, false, "idle", false, ""), "idle")
  assert_eq(wsp_agent_instance_display_status(true, "online", "", "", true, false, false, "", false, ""), "online")
  assert_eq(wsp_agent_instance_display_status(false, "", "", "", false, false, false, "", false, ""), "offline")
  assert_eq(wsp_agent_instance_display_status(true, "online", "", "", true, false, false, "", true, "turn_started"), "busy")
  assert_eq(wsp_agent_instance_display_status(true, "online", "", "", true, false, false, "", true, ""), "online")
  assert_eq(wsp_agent_instance_display_status(true, "", "", "", false, false, false, "idle", true, ""), "idle")
  assert_eq(wsp_agent_instance_display_status(true, "", "", "", false, false, false, "", true, ""), "offline")

  let part = wsp_partition_channel_event_indices_json(["c1", "", "c2", "c1"], ["c1", "c3", "c1"])
  assert_eq(vw_contains(part, "\"c1\":[0,3,1]"), true)
  assert_eq(vw_contains(part, "\"c3\":[1]"), true)
}

///|
test "memory_cursor_trail_model and proof_term_model full coverage" {
  assert_eq(mct_project_json(""), "{}")
  let mct_in = wrap_v("{\"hasOlderMessages\":false,\"excludePageId\":\"p-ex\",\"editedSectionKeys\":[\"p-ed#sec1\"],\"editedWholePageIds\":[\"p-whole\"],\"editedPageIdsByMessage\":{\"m1\":[\"p-msg\"]},\"embeddedSectionKeys\":[\"p-emb#s1\"],\"pageTitleLookup\":{\"p1\":\"Page One\"},\"messages\":[{\"id\":\"m0\",\"recalled\":true,\"sentAtMs\":1000,\"isAgent\":false,\"canOwnMemory\":true},{\"id\":\"m1\",\"recalled\":false,\"sentAtMs\":2000,\"editedAtMs\":2500,\"isAgent\":true,\"senderInstanceId\":\"inst-1\",\"canOwnMemory\":true},{\"id\":\"m2\",\"recalled\":false,\"sentAtMs\":80000,\"isAgent\":false,\"canOwnMemory\":true},{\"id\":\"m3\",\"recalled\":false,\"sentAtMs\":90000,\"isAgent\":true,\"senderInstanceId\":\"inst-1\",\"canOwnMemory\":true}],\"trailEntries\":[{\"pageId\":\"p-ex\",\"pageTitle\":\"Ex\",\"blockId\":\"b\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"agent\",\"actorId\":\"inst-1\",\"createdAt\":\"2026-01-01T00:00:02Z\",\"createdAtMs\":2100},{\"pageId\":\"p1\",\"pageTitle\":\"Page One\",\"blockId\":\"b1\",\"verb\":\"reading\",\"scope\":\"section\",\"actorKind\":\"agent\",\"actorId\":\"inst-1\",\"createdAt\":\"2026-01-01T00:00:02Z\",\"createdAtMs\":2100},{\"pageId\":\"p1\",\"pageTitle\":\"Page One\",\"blockId\":\"b1\",\"verb\":\"editing\",\"scope\":\"section\",\"focusText\":\"f1\",\"actorKind\":\"agent\",\"actorId\":\"inst-1\",\"createdAt\":\"2026-01-01T00:00:02Z\",\"createdAtMs\":2100},{\"pageId\":\"p1\",\"pageTitle\":\"Page One\",\"blockId\":\"b1\",\"verb\":\"editing\",\"scope\":\"section\",\"focusText\":\"f2\",\"actorKind\":\"agent\",\"actorId\":\"inst-1\",\"createdAt\":\"2026-01-01T00:00:03Z\",\"createdAtMs\":2200},{\"pageId\":\"p-emb\",\"pageTitle\":\"Emb\",\"blockId\":\"s1\",\"verb\":\"editing\",\"scope\":\"section\",\"focusText\":\"fe\",\"actorKind\":\"user\",\"actorId\":\"u1\",\"createdAt\":\"2026-01-01T00:00:02Z\",\"createdAtMs\":2100},{\"pageId\":\"p-ed\",\"pageTitle\":\"Ed\",\"blockId\":\"sec1\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"agent\",\"actorId\":\"inst-2\",\"createdAt\":\"2026-01-01T00:00:02Z\",\"createdAtMs\":2100},{\"pageId\":\"p2\",\"pageTitle\":\"P2\",\"blockId\":\"\",\"verb\":\"editing\",\"scope\":\"full\",\"actorKind\":\"agent\",\"actorId\":\"inst-1\",\"createdAt\":\"2026-01-01T00:00:05Z\",\"createdAtMs\":50000}],\"liveMemoryCursors\":[{\"pageId\":\"p-ex\",\"blockId\":\"b\",\"verb\":\"editing\",\"object\":\"\",\"sinceIso\":\"2026-01-01T00:00:02Z\"},{\"pageId\":\"p1\",\"blockId\":\"b1\",\"verb\":\"reading\",\"object\":\"\",\"sinceIso\":\"2026-01-01T00:00:02Z\"},{\"pageId\":\"p1\",\"blockId\":\"b1\",\"verb\":\"editing\",\"object\":\"\",\"sinceIso\":\"2026-01-01T00:00:02Z\"},{\"pageId\":\"p-emb\",\"blockId\":\"s1\",\"verb\":\"writing\",\"object\":\"\",\"sinceIso\":\"2026-01-01T00:00:02Z\"},{\"pageId\":\"p-whole\",\"blockId\":\"\",\"verb\":\"editing\",\"object\":\"\",\"sinceIso\":\"2026-01-01T00:00:02Z\"},{\"pageId\":\"p-live\",\"blockId\":\"b9\",\"verb\":\"editing\",\"object\":\"focus\",\"sinceIso\":\"2026-01-01T00:00:02Z\"},{\"pageId\":\"p-live\",\"blockId\":\"b9\",\"verb\":\"writing\",\"object\":\"\",\"sinceIso\":\"2026-01-01T00:00:03Z\"}]}")
  let mct_out = mct_project_json(mct_in)
  assert_eq(vw_contains(mct_out, "\"p-live\""), true)
  assert_eq(vw_contains(mct_out, "\"p1#b1\""), true)

  // Older messages window guard & owner fallback branches
  let mct_older = wrap_v("{\"hasOlderMessages\":true,\"messages\":[{\"id\":\"m1\",\"recalled\":false,\"sentAtMs\":10000,\"isAgent\":false,\"canOwnMemory\":true},{\"id\":\"m2\",\"recalled\":false,\"sentAtMs\":20000,\"isAgent\":true,\"senderInstanceId\":\"inst-2\",\"canOwnMemory\":true}],\"trailEntries\":[{\"pageId\":\"p1\",\"pageTitle\":\"P1\",\"blockId\":\"b1\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"agent\",\"actorId\":\"inst-unknown\",\"createdAt\":\"2026-01-01T00:00:01Z\",\"createdAtMs\":1000},{\"pageId\":\"p1\",\"pageTitle\":\"P1\",\"blockId\":\"b2\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u1\",\"createdAt\":\"2026-01-01T00:00:01Z\",\"createdAtMs\":1000},{\"pageId\":\"p1\",\"pageTitle\":\"P1\",\"blockId\":\"b3\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u1\",\"createdAt\":\"2026-01-01T00:00:15Z\",\"createdAtMs\":15000},{\"pageId\":\"p1\",\"pageTitle\":\"P1\",\"blockId\":\"b4\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"agent\",\"actorId\":\"inst-2\",\"createdAt\":\"2026-01-01T00:00:25Z\",\"createdAtMs\":25000},{\"pageId\":\"p1\",\"pageTitle\":\"P1\",\"blockId\":\"b5\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"agent\",\"actorId\":\"inst-2\",\"createdAt\":\"2026-01-01T00:00:01Z\",\"createdAtMs\":1000},{\"pageId\":\"p1\",\"pageTitle\":\"P1\",\"blockId\":\"b6\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"agent\",\"actorId\":\"inst-2\",\"createdAt\":\"\"},{\"pageId\":\"p1\",\"pageTitle\":\"P1\",\"blockId\":\"b7\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u1\",\"createdAt\":\"\"}]}")
  let mct_older_out = mct_project_json(mct_older)
  assert_eq(vw_contains(mct_older_out, "\"m2\""), true)

  // Additional owner resolution branches: empty messages, canOwnMemory:false, intervening human, discussion head slack, 7 slices cap, multi live cursors on embedded key
  assert_eq(vw_contains(mct_project_json(wrap_v("null")), "{}"), true)
  let mct_extra = wrap_v("{\"hasOlderMessages\":false,\"embeddedSectionKeys\":[\"pe#k\"],\"messages\":[{\"id\":\"m0\",\"recalled\":false,\"isAgent\":true,\"senderInstanceId\":\"i1\",\"canOwnMemory\":true},{\"id\":\"m1\",\"recalled\":false,\"sentAtMs\":10000,\"isAgent\":true,\"senderInstanceId\":\"i1\",\"canOwnMemory\":true},{\"id\":\"m2\",\"recalled\":false,\"sentAtMs\":20000,\"isAgent\":false,\"canOwnMemory\":true},{\"id\":\"m3\",\"recalled\":false,\"sentAtMs\":40000,\"isAgent\":true,\"senderInstanceId\":\"i2\",\"canOwnMemory\":true},{\"id\":\"m4\",\"recalled\":false,\"sentAtMs\":200000,\"isAgent\":false,\"canOwnMemory\":true},{\"id\":\"m5\",\"recalled\":false,\"sentAtMs\":210000,\"isAgent\":false,\"canOwnMemory\":false}],\"trailEntries\":[{\"pageId\":\"pa\",\"pageTitle\":\"A\",\"blockId\":\"b1\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u\",\"createdAt\":\"t1\",\"createdAtMs\":11000},{\"pageId\":\"pa\",\"pageTitle\":\"A\",\"blockId\":\"b2\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u\",\"createdAt\":\"t2\",\"createdAtMs\":30000},{\"pageId\":\"pa\",\"pageTitle\":\"A\",\"blockId\":\"b3\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u\",\"createdAt\":\"t3\",\"createdAtMs\":50000},{\"pageId\":\"pa\",\"pageTitle\":\"A\",\"blockId\":\"b4\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u\",\"createdAt\":\"t4\",\"createdAtMs\":190000},{\"pageId\":\"pa\",\"pageTitle\":\"A\",\"blockId\":\"b5\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u\",\"createdAt\":\"t5\",\"createdAtMs\":250000},{\"pageId\":\"pa\",\"pageTitle\":\"A\",\"blockId\":\"b6\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u\",\"createdAt\":\"t6\",\"createdAtMs\":250000},{\"pageId\":\"pa\",\"pageTitle\":\"A\",\"blockId\":\"b7\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u\",\"createdAt\":\"t7\",\"createdAtMs\":250000},{\"pageId\":\"pa\",\"pageTitle\":\"A\",\"blockId\":\"b8\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u\",\"createdAt\":\"t8\",\"createdAtMs\":250000},{\"pageId\":\"pa\",\"pageTitle\":\"A\",\"blockId\":\"b9\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u\",\"createdAt\":\"t9\",\"createdAtMs\":250000},{\"pageId\":\"pa\",\"pageTitle\":\"A\",\"blockId\":\"b10\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u\",\"createdAt\":\"t10\",\"createdAtMs\":250000},{\"pageId\":\"pa\",\"pageTitle\":\"A\",\"blockId\":\"b11\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u\",\"createdAt\":\"t11\",\"createdAtMs\":250000},{\"pageId\":\"pa\",\"pageTitle\":\"A\",\"blockId\":\"b12\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"agent\",\"actorId\":\"i1\",\"createdAt\":\"t12\",\"createdAtMs\":9000},{\"pageId\":\"pa\",\"pageTitle\":\"A\",\"blockId\":\"b13\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u\",\"createdAt\":\"t13\",\"createdAtMs\":20000},{\"pageId\":\"pa\",\"pageTitle\":\"A\",\"blockId\":\"b14\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"agent\",\"actorId\":\"i1\",\"createdAt\":\"\"}],\"liveMemoryCursors\":[{\"pageId\":\"pe\",\"blockId\":\"k\",\"verb\":\"editing\",\"object\":\"\",\"sinceIso\":\"t1\"},{\"pageId\":\"pe\",\"blockId\":\"k\",\"verb\":\"writing\",\"object\":\"\",\"sinceIso\":\"t2\"}]}")
  let _ = mct_project_json(mct_extra)
  let mct_no_owner = wrap_v("{\"hasOlderMessages\":false,\"messages\":[{\"id\":\"m1\",\"recalled\":false,\"sentAtMs\":1000,\"isAgent\":false,\"canOwnMemory\":false}],\"trailEntries\":[{\"pageId\":\"p1\",\"pageTitle\":\"P1\",\"blockId\":\"b1\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u\",\"createdAt\":\"t\",\"createdAtMs\":1000}]}")
  let _ = mct_project_json(mct_no_owner)
  let mct_empty_msgs = wrap_v("{\"hasOlderMessages\":false,\"messages\":[],\"trailEntries\":[{\"pageId\":\"p1\",\"pageTitle\":\"P1\",\"blockId\":\"b1\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u\",\"createdAt\":\"t\",\"createdAtMs\":1000}]}")
  let _ = mct_project_json(mct_empty_msgs)
  let mct_older_agent_human = wrap_v("{\"hasOlderMessages\":true,\"messages\":[{\"id\":\"m1\",\"recalled\":false,\"sentAtMs\":20000,\"isAgent\":false,\"canOwnMemory\":true},{\"id\":\"m2\",\"recalled\":false,\"sentAtMs\":30000,\"isAgent\":true,\"senderInstanceId\":\"i1\",\"canOwnMemory\":true}],\"trailEntries\":[{\"pageId\":\"p1\",\"pageTitle\":\"P1\",\"blockId\":\"b1\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"user\",\"actorId\":\"u\",\"createdAt\":\"t\",\"createdAtMs\":19000},{\"pageId\":\"p1\",\"pageTitle\":\"P1\",\"blockId\":\"b2\",\"verb\":\"editing\",\"scope\":\"section\",\"actorKind\":\"agent\",\"actorId\":\"i1\",\"createdAt\":\"t\",\"createdAtMs\":19000}]}")
  let _ = mct_project_json(mct_older_agent_human)

  // Proof term model
  assert_eq(ptm_format_duration(-1000.0), "0s")
  assert_eq(ptm_format_duration(45000.0), "45s")
  assert_eq(ptm_format_duration(120000.0), "2m")
  assert_eq(ptm_format_duration(125000.0), "2m 5s")
  assert_eq(ptm_format_duration(3600000.0), "1h")
  assert_eq(ptm_format_duration(3660000.0), "1h 1m")

  assert_eq(ptm_actor_key("inst-1", "", "", ""), "instance:inst-1")
  assert_eq(ptm_actor_key("", "", "s1", ""), "agent:s1")
  assert_eq(ptm_actor_key("", "user", "u1", ""), "user:u1")
  assert_eq(ptm_actor_key("", "", "", ""), "author:agent")
  assert_eq(ptm_actor_key("", "", "", "Bot"), "author:Bot")

  assert_eq(ptm_resolve_explicit_subject_block_id(" a ", "", "", ""), Some("a"))
  assert_eq(ptm_resolve_explicit_subject_block_id("", " b ", "", ""), Some("b"))
  assert_eq(ptm_resolve_explicit_subject_block_id("", "", " c ", ""), Some("c"))
  assert_eq(ptm_resolve_explicit_subject_block_id("", "", "", " d "), Some("d"))
  assert_eq(ptm_resolve_explicit_subject_block_id("", "", "", ""), None)

  assert_eq(ptm_plan_merge_trace(["e1", "e2"], "e2").replaceIndex, 1)
  assert_eq(ptm_plan_merge_trace(["e1", "e2"], "e3").replaceIndex, -1)

  assert_eq(ptm_plan_actor_groups_json(""), "[]")
  let grp = ptm_plan_actor_groups_json(wrap_v("{\"ledgerTurns\":[{\"actorInstanceId\":\"i1\",\"actorName\":\"A\",\"turnId\":\"t1\",\"recordIndex\":0,\"turnIndex\":0},{\"actorInstanceId\":\"i1\",\"actorName\":\"A\",\"turnId\":\"t1\",\"recordIndex\":0,\"turnIndex\":1}],\"workItems\":[{\"senderInstanceId\":\"i1\",\"senderKind\":\"agent\",\"senderId\":\"a1\",\"author\":\"A\",\"turnId\":\"t1\",\"itemIndex\":0},{\"senderInstanceId\":\"\",\"senderKind\":\"agent\",\"senderId\":\"a2\",\"author\":\"\",\"turnId\":\"t2\",\"itemIndex\":1}],\"connectorItems\":[{\"senderInstanceId\":\"i1\",\"senderKind\":\"agent\",\"senderId\":\"a1\",\"author\":\"A\",\"itemIndex\":0}]}"))
  assert_eq(vw_contains(grp, "\"actorKey\":\"instance:i1\""), true)

  assert_eq(ptm_format_actor_proof_line(2, 5000.0, 1, 1, "1 GitHub"), "2 turns · 5s · 1 action · 1 read (1 GitHub)")
  assert_eq(ptm_format_actor_proof_line(1, 5000.0, 2, 2, "2 Slack"), "5s · 2 actions · 2 reads (2 Slack)")

  let s_one = ptm_build_summary_labels(1, 5000.0, 2, 0, ["Bot"], ["5s · 2 actions"])
  assert_eq(s_one.compactLabel, "5s · 2")
  assert_eq(s_one.fullLabel, "Bot · 5s · 2 actions")
  let s_reads = ptm_build_summary_labels(0, 0.0, 0, 1, ["A", "B"], ["1 read", "0"])
  assert_eq(s_reads.compactLabel, "1 read")
  assert_eq(s_reads.fullLabel, "A (1 read); B (0)")
  let s_empty = ptm_build_summary_labels(0, 0.0, 0, 0, [], [])
  assert_eq(s_empty.compactLabel, "proof")
}
