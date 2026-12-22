///| Comprehensive whitebox tests for `socket_and_worker_model.mbt`,
///| `error_reporting_model.mbt`, `auth_and_release_model.mbt`, and
///| `migration_and_page_model.mbt`.

///|
test "socket worker, reconnecting socket, and warm session pool models" {
  assert_eq(sw_pool_key("u1", "wss://h", "c1"), "u1\u0000wss://h\u0000c1")
  assert_eq(sw_normalize_focus_key(false, "x"), "__default__")
  assert_eq(sw_normalize_focus_key(true, "  "), "__default__")
  assert_eq(sw_normalize_focus_key(true, " ch1 "), "ch1")

  assert_false(sw_parse_client_prefix("bad").valid)
  assert_false(sw_parse_client_prefix("x1:req").valid)
  assert_false(sw_parse_client_prefix("c1a:req").valid)
  let cp = sw_parse_client_prefix("c12:req:9")
  assert_true(cp.valid && cp.client_id == "c12" && cp.original_request_id == "req:9")

  assert_true(sw_should_immediate_idle_close("__default__", "authenticated", 1))
  assert_true(sw_should_immediate_idle_close("c1", "pending", 1))
  assert_true(sw_should_immediate_idle_close("c1", "authenticated", 3))
  assert_false(sw_should_immediate_idle_close("c1", "authenticated", 1))
  assert_true(sw_should_force_destroy_on_detach(4000, 0, "authenticated"))
  assert_true(sw_should_force_destroy_on_detach(4000, 2, "pending"))
  assert_false(sw_should_force_destroy_on_detach(1000, 0, "authenticated"))

  assert_eq(sw_plan_focus_switch("c1", "c1", false, 1), "noop")
  assert_eq(sw_plan_focus_switch("c1", "c2", false, 1), "rekey_in_place")
  assert_eq(sw_plan_focus_switch("c1", "c2", true, 1), "move_to_target")

  assert_eq(sw_classify_server_frame("human_connected", true, "a1", true, "a1", true, "u2", "u1", false).action, "auth_user_mismatch")
  assert_eq(sw_classify_server_frame("human_connected", true, "a1", true, "a1", true, "u1", "u1", false).action, "auth_connected")
  assert_eq(sw_classify_server_frame("agent_list", true, "a1", true, "a1", false, "", "u1", false).action, "auth_agent_list")
  assert_eq(sw_classify_server_frame("error", true, "a1", true, "a1", false, "", "u1", false).action, "auth_error")
  assert_eq(sw_classify_server_frame("pong", false, "", false, "", false, "", "u1", false).action, "pong")
  assert_eq(sw_classify_server_frame("reply", true, "r1", false, "", false, "", "u1", true).action, "mapped_reply")
  let pf = sw_classify_server_frame("reply", true, "c3:orig", false, "", false, "", "u1", false)
  assert_eq(pf.action, "prefixed_reply")
  assert_eq(pf.client_id, "c3")
  assert_eq(pf.original_request_id, "orig")
  let br = sw_classify_server_frame("browser_read_requested", true, "br1", false, "", false, "", "u1", false)
  assert_eq(br.action, "browser_read")
  assert_eq(br.read_id, "br1")
  assert_eq(sw_classify_server_frame("browser_read_requested", false, "", false, "", false, "", "u1", false).read_id, "")
  assert_eq(sw_classify_server_frame("event", false, "", false, "", false, "", "u1", false).action, "broadcast")

  assert_eq(sw_classify_ping_send(0, false, 0.0, 5000.0), "ignore")
  assert_eq(sw_classify_ping_send(1, false, 4500.0, 5000.0), "coalesced_pong")
  assert_eq(sw_classify_ping_send(1, false, 1000.0, 5000.0), "send_ping")
  assert_eq(sw_classify_ping_send(1, true, 1000.0, 5000.0), "wait_in_flight")

  // Browser read client selection across all 4 tiers + skip closed/wrong user/no entry
  assert_eq(sw_select_browser_read_client("u1", [true, false, false, false, false, false], ["u1", "u2", "u1", "u1", "u1", "u1"], ["panel", "panel", "app", "app", "panel", "panel"], [true, true, false, false, false, true], [true, true, false, true, true, true]), 5)
  assert_eq(sw_select_browser_read_client("u1", [false, false], ["u1", "u1"], ["app", "app"], [false, true], [true, true]), 1)
  assert_eq(sw_select_browser_read_client("u1", [false, false], ["u1", "u1"], ["app", "panel"], [false, false], [true, true]), 1)
  assert_eq(sw_select_browser_read_client("u1", [false], ["u1"], ["app"], [false], [true]), 0)
  assert_eq(sw_select_browser_read_client("u1", [true], ["u1"], ["app"], [false], [false]), -1)

  assert_eq(sw_find_expired_timestamps([100.0, 900.0, 200.0], 1000.0, 500.0).length(), 2)
  let pq = sw_plan_pending_queue(["other", "user_watch_channel_live"], ["", "c1"], "user_watch_channel_live", "c1", 32)
  assert_eq(pq.remove_index, 1)
  assert_true(pq.should_push)
  let pq2 = sw_plan_pending_queue(["a"], [""], "b", "", 1)
  assert_eq(pq2.remove_index, -1)
  assert_false(pq2.should_push)
  let lc = sw_plan_liveness_clients([true, false, false], [0, 2, 1])
  assert_eq(lc[0], "skip")
  assert_eq(lc[1], "evict")
  assert_eq(lc[2], "ping")

  // ReconnectingSocket
  assert_eq(rs_reconnect_delay_ms(-1, 1000.0, 30000.0, 0.0), 500.0)
  assert_eq(rs_reconnect_delay_ms(20, 1000.0, 30000.0, 1.0), 30000.0)
  assert_eq(rs_plan_resume_action(false, true, true, 1, false), "none")
  assert_eq(rs_plan_resume_action(true, true, true, 1, false), "replace")
  assert_eq(rs_plan_resume_action(true, true, false, 1, false), "probe")
  assert_eq(rs_plan_resume_action(true, false, false, -1, true), "replace")
  assert_eq(rs_plan_resume_action(true, false, false, -1, false), "none")
  assert_eq(rs_close_socket_action(true, 1), "dispose")
  assert_eq(rs_close_socket_action(false, 0), "close_on_open")
  assert_eq(rs_close_socket_action(false, 1), "close_now")
  assert_eq(rs_close_socket_action(false, 3), "none")

  // WarmSessionLruPool
  assert_eq(wp_session_pool_budget(true).max_parked, 2)
  assert_eq(wp_session_pool_budget(false).max_parked, 6)
  let cfg = wp_normalize_pool_config(0, 100)
  assert_eq(cfg.max_parked, 1)
  assert_eq(cfg.idle_ttl_ms, 1000)
  assert_eq(wp_normalize_pool_config(5, 5000).max_parked, 5)
  assert_eq(wp_plan_lru_evictions(["a", "b"], "b", 3).length(), 0)
  let ev = wp_plan_lru_evictions(["a", "b", "c"], "c", 1)
  assert_eq(ev.length(), 2)
  assert_eq(wp_plan_lru_evictions(["c", "b"], "c", 1).length(), 0)
  assert_eq(wp_plan_acquire_action(true, true, false, false), "reuse_active")
  assert_eq(wp_plan_acquire_action(true, false, true, true), "discard_active_reuse_parked")
  assert_eq(wp_plan_acquire_action(false, false, true, true), "reuse_parked")
  assert_eq(wp_plan_acquire_action(true, false, true, false), "discard_both_create")
  assert_eq(wp_plan_acquire_action(true, false, false, false), "discard_active_create")
  assert_eq(wp_plan_acquire_action(false, false, true, false), "discard_parked_create")
  assert_eq(wp_plan_acquire_action(false, false, false, false), "create_fresh")
  assert_eq(wp_plan_prewarm_action(true, false, false), "noop")
  assert_eq(wp_plan_prewarm_action(false, true, true), "touch")
  assert_eq(wp_plan_prewarm_action(false, true, false), "evict_and_park")
  assert_eq(wp_plan_prewarm_action(false, false, false), "park")
}

///|
test "browser error reporting models" {
  assert_true(er_is_versioned_static_asset_path("/assets/app.js"))
  assert_true(er_is_versioned_static_asset_path("/_astro/page.css"))
  assert_true(er_is_versioned_static_asset_path("/static/mermaid/m.mjs"))
  assert_false(er_is_versioned_static_asset_path("/app/home"))

  assert_true(er_has_expected_static_asset_mime("/assets/a.css", "text/css; charset=utf-8"))
  assert_true(er_has_expected_static_asset_mime("/assets/a.js", "application/javascript"))
  assert_true(er_has_expected_static_asset_mime("/assets/a.mjs", "text/javascript"))
  assert_false(er_has_expected_static_asset_mime("/assets/a.png", "text/html"))
  assert_true(er_has_expected_static_asset_mime("/assets/a.png", "image/png"))

  assert_eq(er_classify_asset_probe_response(404, false, "b1", "b2", "/assets/a.js", "text/html").status, "stale")
  assert_eq(er_classify_asset_probe_response(500, false, "b1", "b1", "/assets/a.js", "text/html").status, "http_error")
  assert_eq(er_classify_asset_probe_response(200, true, "b1", "b1", "/assets/a.js", "text/html").status, "bad_mime")
  assert_eq(er_classify_asset_probe_response(200, true, "b1", "b1", "/assets/a.js", "text/javascript").status, "ok")

  assert_eq(er_classify_live_build_payload("b1", "b2"), "stale")
  assert_eq(er_classify_live_build_payload("b1", "b1"), "current")
  assert_eq(er_classify_resource_tag("script").code, "resource_script_load_failed")
  assert_eq(er_classify_resource_tag("link").code, "resource_link_load_failed")
  assert_false(er_classify_resource_tag("img").valid)

  assert_true(er_is_screen_boundary_event(true, ""))
  assert_true(er_is_screen_boundary_event(false, "screen.route_error"))
  assert_true(er_is_screen_boundary_event(false, "screen.global_error"))
  assert_false(er_is_screen_boundary_event(false, "other"))

  assert_true(er_should_drop_resource_by_build("network_error", false))
  assert_true(er_should_drop_resource_by_build("stale", true))
  assert_false(er_should_drop_resource_by_build("current", true))
  assert_eq(er_classify_resource_probe_outcome("stale"), "drop_and_mark_stale")
  assert_eq(er_classify_resource_probe_outcome("ok"), "drop")
  assert_eq(er_classify_resource_probe_outcome("bad_mime"), "report")

  assert_false(er_should_accept_resource_error(true, true, true, 0, false, 0.0, 1000.0))
  assert_false(er_should_accept_resource_error(false, true, true, 5, false, 0.0, 1000.0))
  assert_false(er_should_accept_resource_error(false, true, true, 0, true, 500.0, 1000.0))
  assert_true(er_should_accept_resource_error(false, true, true, 0, true, 0.0, 70000.0))

  let sw1 = er_normalize_service_worker_error("sw_nav_err", "/app/x?a=1#h")
  assert_eq(sw1.code, "sw_nav_err")
  assert_eq(sw1.stripped_path, "/app/x")
  assert_eq(er_normalize_service_worker_error("A", "/x#h?q").code, "sw_fetch_failed")
  assert_eq(er_normalize_service_worker_error("a!b", "/x#h").stripped_path, "/x")
  assert_eq(er_normalize_service_worker_error("bad_1!", "/plain").code, "sw_fetch_failed")
  let long_path = StringBuilder()
  for _i = 0; _i < 310; _i = _i + 1 {
    long_path.write_char('a')
  }
  assert_eq(er_normalize_service_worker_error("valid_code", long_path.to_string()).stripped_path.length(), 300)
  assert_eq(er_normalize_service_worker_error("a1_b", "/x?q").stripped_path, "/x")
  assert_eq(er_classify_delivery_status(true, 200), "sent")
  assert_eq(er_classify_delivery_status(true, 500), "failed")
  assert_eq(er_clamp_stack_frames(-1), 0)
  assert_eq(er_clamp_stack_frames(20), 20)
  assert_eq(er_clamp_stack_frames(80), 50)
  assert_true(er_is_recent_window(100.0, 500.0, 1000.0))
  assert_eq(er_decide_boundary_delivery("sent"), "return_id")
  assert_eq(er_decide_boundary_delivery("policy-dropped"), "drop_null")
  assert_eq(er_decide_boundary_delivery("failed"), "fallback")
}

///|
test "auth client and github release models" {
  assert_eq(ar_resolve_account_url("https://other/x", "https://hub", false, false, "", false, "/n", "/b"), "https://other/x")
  assert_eq(ar_resolve_account_url("https://hub/api/auth/me", "https://hub", true, false, "", false, "/n", "/b"), "/n/me")
  assert_eq(ar_resolve_account_url("https://hub/api/auth/me", "https://hub", false, true, "https://app", true, "/n", "/b"), "https://app/b/me")
  assert_eq(ar_resolve_account_url("https://hub/api/auth/me", "https://hub", false, true, "https://app", false, "/n", "/b"), "https://hub/api/auth/me")
  assert_eq(ar_sign_in_step(true), "two_factor")
  assert_eq(ar_sign_in_step(false), "signed_in")
  assert_true(ar_is_passkey_cancel_code("AUTH_CANCELLED"))
  assert_true(ar_is_passkey_cancel_code("ERROR_CEREMONY_ABORTED"))
  assert_false(ar_is_passkey_cancel_code("OTHER"))
  assert_true(ar_emails_match(" Alice@Test.COM ", "alice@test.com"))
  assert_eq(ar_expires_at_seconds(0.0 / 0.0), -1.0)
  assert_eq(ar_expires_at_seconds(12345.0), 12.0)
  assert_eq(ar_classify_session_check(false, true, true, false), "empty_user")
  assert_eq(ar_classify_session_check(true, true, false, true), "missing_jwt_app")
  assert_eq(ar_classify_session_check(true, true, false, false), "missing_jwt_throw")
  assert_eq(ar_classify_session_check(true, true, true, false), "ok")
  assert_eq(ar_filter_oauth_prompt("login consent  select_account"), "consent select_account")
  assert_eq(ar_split_oauth_scopes("read,write  admin").length(), 3)

  // Semver comparison & release selection
  assert_true(ar_compare_release_versions("1.2.3", "1.2.10") < 0)
  assert_true(ar_compare_release_versions("v1.2.0-beta.2", "v1.2.0-beta.10") < 0)
  assert_true(ar_compare_release_versions("1.2.0-beta.1", "1.2.0") < 0)
  assert_true(ar_compare_release_versions("1.2.0", "1.2.0-beta.1") > 0)
  assert_eq(ar_compare_release_versions("1.2", "1.2.0+build1"), 0)
  assert_true(ar_compare_release_versions("1.2.0-1", "1.2.0-alpha") < 0)
  assert_true(ar_compare_release_versions("1.2.0-alpha", "1.2.0-1") > 0)
  assert_true(ar_compare_release_versions("1.2.0-alpha", "1.2.0-beta") < 0)
  assert_true(ar_compare_release_versions("1.2.0-alpha", "1.2.0-alpha.1") < 0)
  assert_true(ar_compare_release_versions("bad", "1.0.0") > 0)
  assert_true(ar_compare_release_versions("1.x", "1.0.0") > 0)

  let idx = ar_select_latest_published_release_index(
    ["cli-v1.0.0", "cli-v1.2.0-beta.1", "cli-v1.1.0", "desktop-v2.0.0", "cli-v1.3.0", "v0.9.0", "raw"],
    [false, false, false, false, true, false, false],
    [false, false, false, false, false, false, false],
    [true, true, true, true, true, true, true],
    "cli-v",
  )
  assert_eq(idx, 2)
  assert_eq(ar_select_latest_published_release_index(["v1.0.0"], [false], [false], [true], "v"), 0)
  assert_eq(ar_select_latest_published_release_index(["1.0.0"], [false], [false], [true], "1"), 0)

  assert_eq(ar_parse_stable_wave_number("1.0.0", "refs/tags/other"), -1)
  assert_eq(ar_parse_stable_wave_number("1.0.0", "refs/tags/xmatrix-v1.0.0+wave.01"), -1)
  assert_eq(ar_parse_stable_wave_number("1.0.0", "refs/tags/xmatrix-v1.0.0+wave.1"), -1)
  assert_eq(ar_parse_stable_wave_number("1.0.0", "refs/tags/xmatrix-v1.0.0+wave.3"), 3)
  let waves = ar_sort_stable_wave_tags("1.0.0", [
    "refs/tags/xmatrix-v1.0.0+wave.2",
    "refs/tags/xmatrix-v1.0.0+wave.4",
    "refs/tags/xmatrix-v1.0.0+wave.3",
    "refs/tags/xmatrix-v1.0.0+wave.1",
  ])
  assert_eq(waves.length(), 3)
  assert_eq(waves[0], "xmatrix-v1.0.0+wave.4")

  assert_false(ar_has_complete_desktop_mac_assets("cli-v1.0.0", []))
  assert_false(ar_has_complete_desktop_mac_assets("desktop-v", []))
  assert_false(ar_has_complete_desktop_mac_assets("desktop-v1.0.0", ["latest-mac.yml"]))
  assert_true(ar_has_complete_desktop_mac_assets("desktop-v1.0.0", [
    "latest-mac.yml", "xMatrix-1.0.0-arm64.dmg", "xMatrix-1.0.0-arm64.zip",
    "xMatrix-1.0.0-arm64.dmg.blockmap", "xMatrix-1.0.0-arm64.zip.blockmap",
  ]))

  let ordered = ar_ordered_release_note_files(["notes.md", "summary.md", "ios.md", "android.md", "web.md", "desktop.md", "cli.md", "hub.md", "extra.md"])
  assert_eq(ordered.length(), 8)
  let assembled = ar_assemble_authored_release_notes(
    ["summary.md", "ios.md", "android.md", "web.md", "desktop.md", "cli.md", "hub.md", "notes.md"],
    ["Summary\r\nline", "iOS fix", "## Android\n\nDroid", "Web", "Desk", "CLI", "Hub", "Compat"],
  )
  assert_true(assembled.length() > 0)
  assert_eq(ar_assemble_authored_release_notes([], []), "")
  assert_eq(ar_assemble_authored_release_notes(["summary.md"], ["# Bad H1"]), "")
  assert_eq(ar_assemble_authored_release_notes(["summary.md"], ["<!-- xmatrix-release-meta -->\nBody"]), "")
  assert_true(ar_assemble_authored_release_notes(["summary.md"], ["<!-- ok -->\nBody"]).length() > 0)
  let huge = StringBuilder()
  for _i = 0; _i < 33000; _i = _i + 1 {
    huge.write_char('a')
  }
  assert_eq(ar_assemble_authored_release_notes(["summary.md"], [huge.to_string()]), "")
}

///|
test "migration, workspace import, page ordering, and live session models" {
  // Notion session
  assert_false(mp_parse_pending_notion_session("bad", 1000.0).valid)
  assert_false(mp_parse_pending_notion_session("{\"importSession\":\" \",\"savedAt\":1000}", 1000.0).valid)
  assert_false(mp_parse_pending_notion_session("{\"importSession\":\"s1\",\"savedAt\":0}", 8000000.0).valid)
  let ns = mp_parse_pending_notion_session("{\"importSession\":\"s1\",\"workspaceId\":\"w1\",\"workspaceName\":\"WS\",\"savedAt\":1000}", 2000.0)
  assert_true(ns.valid && ns.has_workspace_id && ns.workspace_name == "WS")
  let ns2 = mp_parse_pending_notion_session("{\"importSession\":\"s1\",\"savedAt\":1000}", 2000.0)
  assert_true(ns2.valid && !ns2.has_workspace_id && !ns2.has_workspace_name)

  assert_eq(mp_build_wrap_source_key("p1", "  "), "")
  assert_eq(mp_build_wrap_source_key("", "Root"), "notion-root:top:root")
  assert_eq(mp_build_wrap_source_key("p1", "Root"), "notion-root:p1:root")

  assert_eq(mp_format_migration_finish("Imported", 2, 0, 0, 0, 0).phase, "error")
  assert_eq(mp_format_migration_finish("Imported", 1, 1, 0, 0, 0).phase, "done")
  assert_eq(mp_format_migration_finish("Synced", 0, 2, 1, 1, 0).detail, "Synced 2 created, 1 updated, 1 skipped/unchanged")

  assert_eq(mp_plan_export_batch_sizes([600, 600, 300], 2, 1000).length(), 2)
  assert_eq(mp_plan_export_batch_sizes([100, 100, 100], 2, 1000).length(), 2)

  assert_eq(mp_default_workspace_name("MyFolder/a.md", "a.md", "FB"), "MyFolder")
  assert_eq(mp_default_workspace_name("", "Export-Part-1.zip", "FB"), "Export")
  assert_eq(mp_default_workspace_name("", ".zip", "FB"), "FB")
  assert_true(mp_should_skip_import_path(""))
  assert_true(mp_should_skip_import_path("a/__MACOSX/b"))
  assert_false(mp_should_skip_import_path("docs/readme.md"))
  assert_true(mp_is_import_text_path("a/b.MD"))
  assert_false(mp_is_import_text_path("a/b.png"))

  let paths = mp_plan_bucket_entry_paths(
    [true, true, false],
    ["arch", "arch", ""],
    [2, 1, 2],
    ["a.md", "a.md", "a.md", "a.md", "dir/noext"],
  )
  assert_eq(paths.length(), 5)
  assert_eq(paths[0], "arch/a.md")
  assert_eq(paths[1], "arch/a (2).md")
  assert_eq(paths[2], "arch (2)/a.md")
  assert_eq(paths[3], "a.md")
  // Test triple collision on same path + empty stem fallback
  let p2 = mp_plan_bucket_entry_paths([true, false], ["", ""], [1, 3], ["x", "x", "x", "x"])
  assert_eq(p2[0], "archive/x")
  assert_eq(p2[3], "x (3)")

  assert_false(mp_plan_docx_media("a.docx", ["other.xml"]).valid)
  let dx = mp_plan_docx_media("dir/Report.docx", ["word/document.xml", "word/_rels/document.xml.rels", "word/media/img1.png"])
  assert_true(dx.valid && dx.doc_index == 0 && dx.rels_index == 1 && dx.media_indices.length() == 1)
  assert_eq(dx.media_target_paths[0], "dir/Report__media/media/img1.png")
  let dx2 = mp_plan_docx_media("Report", ["word/document.xml"])
  assert_true(dx2.valid && dx2.storage_media_prefix == "Report__media")

  // Page children ordering
  let ord = mp_order_page_children(["p2", "p1", "p3", "p4"], ["missing", "", "p1", "p1"], ["b", "a", "a", "a"])
  assert_eq(ord.length(), 4)
  assert_eq(ord[0], 1)

  // Live session helpers
  assert_true(mp_session_can_transmit_sync(true, false, false, false))
  assert_false(mp_session_can_transmit_sync(true, true, false, false))
  assert_true(mp_session_can_park(false, false, false, false, true, false, false))
  assert_false(mp_session_can_park(true, false, false, false, true, false, false))
  assert_eq(mp_session_close_action(4010, 4010), "lineage_reset")
  assert_eq(mp_session_close_action(4003, 4010), "access_revoked")
  assert_eq(mp_session_close_action(1006, 4010), "reconnect")
  assert_eq(mp_session_verified_epoch_action(true, "e1", false, ""), "keep")
  assert_eq(mp_session_verified_epoch_action(true, "e1", true, "e2"), "lineage_reset")
  assert_eq(mp_session_verified_epoch_action(false, "", true, "e1"), "set_epoch")
  assert_true(mp_session_user_changed("u1", "A", "#1", "u1", "B", "#1"))
  assert_false(mp_session_user_changed("u1", "A", "#1", "u1", "A", "#1"))
  assert_true(mp_should_retry_make(false, 2000.0, 1500.0))
  assert_false(mp_should_retry_make(true, 2000.0, 1500.0))

  // Discovered children & import limits
  let dc = mp_plan_discovered_children(["c1", "c2", "c2", "c3"], ["T1", "T2", "T2", "T3"], [true, false, false, false], 0, 1, 10)
  assert_eq(dc.enqueue_indices.length(), 1)
  assert_eq(dc.warnings.length(), 1)
  assert_eq(mp_check_import_limits(10, 100.0, 5, 1000.0), "Import exceeds the 5 file safety limit")
  assert_eq(mp_check_import_limits(1, 2000.0, 5, 1000.0), "Import exceeds the 512 MiB unpacked safety limit")
  assert_eq(mp_check_import_limits(1, 100.0, 5, 1000.0), "")
}
