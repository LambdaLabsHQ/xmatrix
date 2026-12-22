///| Comprehensive whitebox tests for workspace_nav_history, channel_catalog_refresh,
/// channel_history_book, channel_history, workspace_shell_navigation,
/// page_recent_diff, and page_overview_model.

///|
test "workspace_nav_history state machine, shortcuts, and scroll restore" {
  assert_eq(wnh_nav_path_base("/app/s1/c/c1#doc:1"), "/app/s1/c/c1")
  assert_eq(wnh_nav_path_base("/app/s1"), "/app/s1")
  assert_eq(wnh_infer_nav_entry_meta("/other", "").title, "Workspace")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1/channels/c1", "").kind, "flow")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1/channels", "").kind, "view")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1/pages", "").kind, "overview")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1/pages", "?page=p1").kind, "page")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1/agents", "").title, "Agents")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1/machines", "").title, "Machines")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1/local", "").title, "This Machine")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1/apps", "").title, "App")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1/import", "").title, "Import")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1/activity", "").title, "Activity")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1/team", "").title, "Team")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1/profile", "").title, "Profile")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1/settings", "").title, "Settings")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1/admin", "").title, "Platform admin")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1/more", "").title, "More")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1", "?view=settings").title, "Settings")
  assert_eq(wnh_infer_nav_entry_meta("/app/s1", "?flag&view=unknown").title, "Flow")

  let s0 = wnh_create_initial("/app/s1/c/c1", "Flow", "flow", false, "", false, "")
  assert_eq(s0.entries.length(), 1)
  let p_empty = wnh_push({ entries: [], index: -1, nextId: 1 }, "/app", "Flow", "view", true, "Custom", true, "view", 10)
  assert_true(p_empty.pushed)
  let p_dup = wnh_push(s0, "/app/s1/c/c1", "Flow", "flow", false, "", false, "", 10)
  assert_false(p_dup.pushed)
  let p1 = wnh_push(s0, "/app/s1/pages?page=p1", "Memory", "page", false, "", false, "", 2)
  let p2 = wnh_push(p1.state, "/app/s1/settings", "Settings", "view", false, "", false, "", 2)
  assert_eq(p2.state.entries.length(), 2)
  assert_eq(p2.state.index, 1)

  let r_empty = wnh_replace({ entries: [], index: -1, nextId: 1 }, "/app", "Flow", "view", false, "", false, "", false)
  assert_true(r_empty.changed)
  let r_same = wnh_replace(s0, "/app/s1/c/c1", "Flow", "flow", false, "", false, "", false)
  assert_false(r_same.changed)
  let r_hash = wnh_replace(s0, "/app/s1/c/c1#doc:2", "Flow", "flow", false, "", false, "", false)
  assert_true(r_hash.changed)

  let um0 = wnh_update_current_meta({ entries: [], index: -1, nextId: 1 }, "X", "view", false, "")
  assert_false(um0.changed)
  let um_mismatch = wnh_update_current_meta(s0, "X", "flow", true, "/app/other")
  assert_false(um_mismatch.changed)
  let um_blank = wnh_update_current_meta(s0, "   ", "flow", false, "")
  assert_false(um_blank.changed)
  let um_same = wnh_update_current_meta(s0, "Flow", "flow", false, "")
  assert_false(um_same.changed)
  let um_ok = wnh_update_current_meta(s0, "Channel Alpha", "flow", true, "/app/s1/c/c1")
  assert_true(um_ok.changed)

  assert_false(wnh_update_current_scroll_top({ entries: [], index: -1, nextId: 1 }, 50.0).changed)
  assert_false(wnh_update_current_scroll_top(s0, 0.0).changed)
  let sc1 = wnh_update_current_scroll_top(s0, 123.6)
  assert_true(sc1.changed)
  assert_eq(sc1.state.entries[0].scrollTop, 124)

  assert_eq(wnh_nav_shortcut_direction("[", "BracketLeft", true, false, false, false, true, false, true), None)
  assert_eq(wnh_nav_shortcut_direction("[", "BracketLeft", true, false, false, false, false, false, true), Some("back"))
  assert_eq(wnh_nav_shortcut_direction("]", "BracketRight", true, false, false, false, false, false, true), Some("forward"))
  assert_eq(wnh_nav_shortcut_direction("-", "Minus", false, true, false, false, false, false, true), Some("back"))
  assert_eq(wnh_nav_shortcut_direction("_", "Minus", false, true, false, true, false, false, true), Some("forward"))
  assert_eq(wnh_nav_shortcut_direction("a", "KeyA", false, false, false, false, false, false, true), None)
  assert_eq(wnh_nav_shortcut_direction("ArrowLeft", "ArrowLeft", false, false, true, false, false, false, false), Some("back"))
  assert_eq(wnh_nav_shortcut_direction("ArrowRight", "ArrowRight", false, false, true, false, false, false, false), Some("forward"))
  assert_eq(wnh_nav_shortcut_direction("ArrowUp", "ArrowUp", false, false, true, false, false, false, false), None)
  assert_eq(wnh_nav_shortcut_direction("ArrowLeft", "ArrowLeft", false, false, false, false, false, false, false), None)

  let pop_same = wnh_sync_on_pop_state(p1.state, true, 2, "/app/s1/pages?page=p1", "Memory", "page")
  assert_false(pop_same.changed)
  let pop_back_id = wnh_sync_on_pop_state(p1.state, true, 1, "/app/s1/c/c1", "Flow", "flow")
  assert_true(pop_back_id.changed)
  assert_eq(pop_back_id.state.index, 0)
  let pop_hash = wnh_sync_on_pop_state(p1.state, true, 1, "/app/s1/c/c1#doc:1", "Flow", "flow")
  assert_true(pop_hash.changed)
  let pop_prev_path = wnh_sync_on_pop_state(p1.state, false, 0, "/app/s1/c/c1", "Flow", "flow")
  assert_eq(pop_prev_path.state.index, 0)
  let pop_next_path = wnh_sync_on_pop_state(pop_prev_path.state, false, 0, "/app/s1/pages?page=p1", "Memory", "page")
  assert_eq(pop_next_path.state.index, 1)
  let pop_reset = wnh_sync_on_pop_state(p1.state, true, 99, "/app/s1/admin", "Platform admin", "view")
  assert_eq(pop_reset.state.entries.length(), 1)
  assert_eq(pop_reset.state.nextId, 100)

  assert_eq(wnh_plan_scroll_restore_tick(true, 1000.0, 500.0, 300, 1, 12).action, "set_and_abort")
  assert_eq(wnh_plan_scroll_restore_tick(true, 600.0, 500.0, 300, 1, 12).action, "set_and_continue")
  assert_eq(wnh_plan_scroll_restore_tick(true, 600.0, 500.0, 300, 12, 12).action, "set_and_abort")
  assert_eq(wnh_plan_scroll_restore_tick(false, 0.0, 0.0, 300, 1, 12).action, "continue")
  assert_eq(wnh_plan_scroll_restore_tick(false, 0.0, 0.0, 300, 12, 12).action, "abort")
  assert_eq(wnh_plan_jump_delta(0, 2, 3), -2)
  assert_eq(wnh_plan_jump_delta(5, 2, 3), 0)
}

///|
test "channel_catalog_refresh leases, coalesce, observe, moves, chunks" {
  let l1 = ccr_next_catalog_leases("", "", [], [], "s1", ["sp1", "sp2"], 0)
  assert_false(l1.unchanged)
  assert_eq(l1.nextSerial, 2)
  let l2 = ccr_next_catalog_leases(l1.key, "s1", ["sp1", "sp2"], [1, 2], "s1", ["sp1", "sp2"], 2)
  assert_true(l2.unchanged)
  let l3 = ccr_next_catalog_leases(l1.key, "s1", ["sp1", "sp2"], [1, 2], "s1", ["sp1", "sp3"], 2)
  assert_true(l3.entries[0].reused)
  assert_false(l3.entries[1].reused)
  let l4 = ccr_next_catalog_leases(l1.key, "s1", ["sp1"], [1], "s2", [], 3)
  assert_eq(l4.key, "")

  let c1 = ccr_coalesce_catalog_changes([
    { kind: "revision", channelId: "", spaceId: "s", hasRevision: true, revision: 2.0, at: "" },
    { kind: "revision", channelId: "", spaceId: "s", hasRevision: true, revision: 5.0, at: "" },
    { kind: "message", channelId: "c1", spaceId: "s", hasRevision: false, revision: 0.0, at: "t1" },
    { kind: "presence", channelId: "c1", spaceId: "s", hasRevision: false, revision: 0.0, at: "" },
    { kind: "message", channelId: "c1", spaceId: "s", hasRevision: false, revision: 0.0, at: "t2" },
  ])
  assert_eq(c1.length(), 2)
  assert_eq(c1[0].revision, 5.0)
  assert_eq(c1[1].kind, "presence")
  let c2 = ccr_coalesce_catalog_changes([
    { kind: "message", channelId: "c1", spaceId: "s", hasRevision: false, revision: 0.0, at: "t1" },
    { kind: "created", channelId: "c2", spaceId: "s", hasRevision: false, revision: 0.0, at: "" },
  ])
  assert_eq(c2.length(), 1)
  assert_eq(c2[0].kind, "created")

  assert_eq(ccr_query_catalog_revision([]), 0.0)
  assert_eq(ccr_query_catalog_revision([5.0, 3.0, 9.0]), 3.0)
  assert_eq(ccr_query_catalog_revision([0.0 / 0.0, 3.0]), 0.0)

  assert_eq(ccr_plan_observe_revision(0.0, 0.0, false, 0.0, false).action, "noop")
  assert_eq(ccr_plan_observe_revision(5.0, 5.0, false, 0.0, false).action, "noop")
  assert_eq(ccr_plan_observe_revision(6.0, 5.0, false, 0.0, false).action, "advance_watermark")
  assert_eq(ccr_plan_observe_revision(5.0, 5.0, true, 0.0, false).action, "noop")
  assert_eq(ccr_plan_observe_revision(3.0, 5.0, true, 0.0, true).action, "remove_source")
  assert_eq(ccr_plan_observe_revision(3.0, 5.0, true, 0.0, false).action, "invalidate_source")
  assert_eq(ccr_plan_observe_revision(3.0, 5.0, true, 5.0, false).action, "noop")

  assert_true(ccr_is_search_catalog_query("catalog", "search"))
  assert_true(ccr_is_conversation_list("flat", "all", true, ""))
  assert_true(ccr_in_conversation_list("s1", "s1", false, false, "", false, ""))
  assert_true(ccr_in_conversation_list("s1", "s1", true, true, "u1", true, "u1"))
  assert_false(ccr_in_conversation_list("s2", "s1", false, false, "", false, ""))

  let mv = ccr_plan_message_query_moves(
    [
      { channelId: "c1", at: "2026-01-01T00:00:00Z" },
      { channelId: "c1", at: "2026-01-02T00:00:00Z" },
      { channelId: "c2", at: "2026-01-02T00:00:00Z" },
      { channelId: "c2", at: "2026-01-01T00:00:00Z" },
      { channelId: "c2", at: "" },
      { channelId: "c1", at: "2026-01-03T00:00:00Z" },
      { channelId: "c2", at: "2026-01-04T00:00:00Z" },
      { channelId: "c3", at: "" },
      { channelId: "c4", at: "" },
    ],
    ["c1", "c2"],
    ["2026-01-02T00:00:00Z", "2026-01-01T00:00:00Z"],
    "c1",
    true,
    true,
    true,
    [],
    ["c3"],
    [true],
    ["2026-01-01T12:00:00Z"],
  )
  assert_true(mv.lacking)
  assert_eq(mv.moves.length(), 3)

  let chunks = ccr_plan_resolve_chunks(["a", "b", "a", "c"], 2)
  assert_eq(chunks.length(), 2)
  assert_eq(chunks[0].length(), 2)
  assert_eq(chunks[1].length(), 1)

  assert_true(ccr_plan_commit_resolve(true, 10, 5, false, 1, 512).useHeld)
  assert_false(ccr_plan_commit_resolve(true, 10, 5, true, 1, 512).useHeld)
  assert_true(ccr_plan_commit_resolve(false, 0, 5, false, 512, 512).evictOldest)
}

///|
test "channel_history_book planners cover all transitions" {
  assert_eq(chb_history_revision_floor(true, 5.0, false, 0.0).value, 5.0)
  assert_eq(chb_history_revision_floor(false, 0.0, true, 4.0).value, 4.0)
  assert_false(chb_history_revision_floor(false, 0.0, false, 0.0).valid)

  assert_false(chb_can_accept_delta(true, false, 0.0, false, 0.0, false, 0.0))
  assert_false(chb_can_accept_delta(false, true, 5.0, false, 0.0, true, 5.0))
  assert_false(chb_can_accept_delta(false, true, 5.0, true, 4.0, true, 4.0))
  assert_true(chb_can_accept_delta(false, false, 0.0, false, 0.0, false, 0.0))
  assert_true(chb_can_accept_delta(false, true, 5.0, true, 5.0, true, 5.0))

  let cm_rej = chb_plan_commit_meta(
    true, true, 5.0, false, 0.0, false, false, 0.0, false, false, false, 0.0,
    false, false, false, 2, 4.0, false, 0.0, false, 0.0, false, false, 0, false, 0.0, true, true,
  )
  assert_true(cm_rej.rejectedByFloor)
  let cm_ok = chb_plan_commit_meta(
    true, true, 5.0, false, 0.0, true, true, 10.0, false, false, false, 0.0,
    false, false, false, 2, 6.0, false, 0.0, true, 12.0, true, true, 2, true, 6.0, false, false,
  )
  assert_false(cm_ok.rejectedByFloor)
  assert_eq(cm_ok.nextRev, 6.0)
  assert_eq(cm_ok.nextHeadSeq, 12.0)
  assert_true(cm_ok.nextProvisional)
  let cm_null_rev = chb_plan_commit_meta(
    true, false, 0.0, false, 0.0, false, false, 0.0, false, true, true, 3.0,
    true, true, true, 1, 0.0, true, 5.0, false, 0.0, false, false, 1, false, 0.0, true, true,
  )
  assert_true(cm_null_rev.nextHasPending)
  assert_false(cm_null_rev.nextProvisional)
  let cm_same = chb_plan_commit_meta(
    true, true, 5.0, false, 0.0, true, true, 10.0, true, true, true, 5.0,
    false, false, false, 0, 0.0, false, 0.0, false, 0.0, false, false, 0, false, 0.0, true, true,
  )
  assert_true(cm_same.unchanged)
  assert_true(cm_same.nextHasRev)
  assert_true(cm_same.nextHasHeadSeq)
  assert_true(cm_same.nextOlderUnverified)
  assert_true(cm_same.nextProvisional)

  assert_eq(chb_plan_apply_page(true, true, true, 5.0, false, false, false, 0.0, false, 0.0, 10.0, false, 0.0, 0.0).action, "ignore")
  assert_eq(chb_plan_apply_page(true, false, false, 0.0, true, false, true, 5.0, true, 20.0, 10.0, false, 0.0, 0.0).action, "commit_replace")
  let ap_merge = chb_plan_apply_page(true, true, true, 5.0, false, false, true, 5.0, false, 0.0, 10.0, true, 12.0, 15.0)
  assert_eq(ap_merge.action, "merge_rows")
  assert_eq(ap_merge.resolvedHeadSeq, 15.0)

  assert_eq(chb_plan_warm_page(false, false, false, 0.0, 0.0, true, 1.0, 5.0), "commit_init")
  assert_eq(chb_plan_warm_page(true, false, true, 5.0, 10.0, true, 4.0, 10.0), "reject")
  assert_eq(chb_plan_warm_page(true, false, true, 5.0, 10.0, true, 5.0, 10.0), "merge_missing")

  assert_false(chb_plan_socket_update(false, true, false, 0.0, false, 0.0, false, 0.0, false, false, false).apply)
  assert_false(chb_plan_socket_update(true, true, true, 5.0, true, 5.0, true, 4.0, true, true, true).apply)
  assert_false(chb_plan_socket_update(true, true, true, 5.0, true, 5.0, true, 6.0, false, true, false).apply)
  let su = chb_plan_socket_update(true, true, true, 5.0, true, 5.0, true, 6.0, true, true, false)
  assert_true(su.apply)
  assert_true(su.advanceRev)

  assert_false(chb_plan_invalidate(false, false, 0.0, false, 0.0, 0, false).apply)
  assert_false(chb_plan_invalidate(true, true, 4.0, true, 5.0, 0, false).apply)
  let inv = chb_plan_invalidate(true, true, 6.0, true, 5.0, 0, true)
  assert_true(inv.apply)
  assert_false(inv.useRemaining)
  assert_eq(inv.pendingRev, 6.0)

  assert_false(chb_can_project_flush(false, false, false, 0.0, 1.0, true))
  assert_false(chb_can_project_flush(true, false, true, 5.0, 4.0, true))
  assert_false(chb_can_project_flush(true, false, true, 5.0, 5.0, false))
  assert_true(chb_can_project_flush(true, false, true, 5.0, 6.0, false))

  assert_eq(chb_plan_settle_flush(false, false, false, "", "", false, false, false, false, false), "noop")
  assert_eq(chb_plan_settle_flush(true, true, true, "op1", "op2", false, true, false, false, true), "noop")
  assert_eq(chb_plan_settle_flush(true, true, false, "", "op1", false, true, false, false, true), "noop")
  assert_eq(chb_plan_settle_flush(true, true, false, "", "op1", true, true, false, false, true), "fail_explicit")
  assert_eq(chb_plan_settle_flush(true, true, true, "op1", "op1", false, true, false, false, false), "fail_conflict")
  assert_eq(chb_plan_settle_flush(true, true, true, "op1", "op1", false, true, true, true, false), "forget")

  let comp = chb_plan_compact_order(["c1", "c2", "c3"], "c2", [100.0, 50.0, 200.0], [50, 50, 50], 2, 20)
  assert_eq(comp.length(), 2)
  assert_eq(comp[0].index, 1)
  assert_false(comp[0].needsTrim)
  assert_eq(comp[1].index, 2)
  assert_true(comp[1].needsTrim)
}

///|
test "channel_history calendar, cursors, watermarks, edits, and judgments" {
  assert_eq(ch_calendar_day_number(1970, 1, 1), 0)
  assert_eq(ch_classify_timestamp_bucket(2026, 3, 10, 2026, 3, 10), "today")
  assert_eq(ch_classify_timestamp_bucket(2026, 3, 9, 2026, 3, 10), "yesterday")
  assert_eq(ch_classify_timestamp_bucket(2026, 3, 6, 2026, 3, 10), "within_week")
  assert_eq(ch_classify_timestamp_bucket(2026, 1, 1, 2026, 3, 10), "same_year")
  assert_eq(ch_classify_timestamp_bucket(2025, 12, 31, 2026, 3, 10), "other_year")

  assert_true(ch_same_position_cursor(false, "", false, "", false, "", false, ""))
  assert_false(ch_same_position_cursor(true, "a", false, "", false, "", false, ""))
  assert_true(ch_same_position_cursor(true, "a", true, "m1", true, "a", true, "m1"))
  assert_eq(ch_earliest_position_cursor_index(["", "002", "001", "001"], ["", "m2", "m3", "m1"]), 3)
  assert_eq(ch_pick_position_cursor(false, "", "", false, "", "", -1), 0)
  assert_eq(ch_pick_position_cursor(false, "", "", true, "a", "1", -1), 2)
  assert_eq(ch_pick_position_cursor(true, "a", "1", false, "", "", -1), 1)
  assert_eq(ch_pick_position_cursor(true, "a", "1", true, "b", "2", -1), 1)
  assert_eq(ch_pick_position_cursor(true, "a", "1", true, "b", "2", 1), 2)

  assert_false(ch_history_page_proves_sequence_head(true, true, false, false, false))
  assert_true(ch_history_page_proves_sequence_head(false, true, false, false, false))
  assert_true(ch_history_page_proves_sequence_head(false, false, false, false, false))
  assert_eq(ch_resolve_effective_presented_head(0.0, true, 5.0), 0.0)
  assert_eq(ch_resolve_effective_presented_head(10.0, true, 8.0), 8.0)
  assert_eq(ch_resolve_effective_presented_head(10.0, false, 0.0), 10.0)

  assert_false(ch_resolve_incremental_catch_up_watermark(true, 10.0, false, 0.0, true, true, true).valid)
  assert_eq(ch_resolve_incremental_catch_up_watermark(true, 10.0, true, 12.0, false, false, false).value, 10.0)
  assert_eq(ch_resolve_incremental_catch_up_watermark(false, 0.0, true, 12.0, false, false, false).value, 12.0)
  assert_eq(ch_resolve_incremental_catch_up_watermark(true, 10.0, false, 0.0, false, true, false).value, 10.0)
  assert_false(ch_resolve_incremental_catch_up_watermark(true, 10.0, false, 0.0, false, false, false).valid)

  assert_false(ch_plan_edited_history_message(true, false, "", "", "t", "", true, false, 0.0, false, 0.0, true, false, false, false, false, false, false, false, false).apply)
  assert_false(ch_plan_edited_history_message(false, false, "", "", "", "", false, false, 0.0, false, 0.0, true, false, false, false, false, false, false, false, false).apply)
  assert_false(ch_plan_edited_history_message(false, false, "", "", "t", "", true, true, 2.0, false, 0.0, true, false, false, false, false, false, false, false, false).apply)
  assert_false(ch_plan_edited_history_message(false, false, "", "", "t", "", true, true, 2.0, true, 1.0, true, false, false, false, false, false, false, false, false).apply)
  assert_false(ch_plan_edited_history_message(false, false, "", "", "t", "", true, true, 2.0, true, 2.0, false, false, false, false, false, false, false, false, false).apply)
  assert_false(ch_plan_edited_history_message(false, false, "", "", "t", "", true, false, 0.0, false, 0.0, false, false, false, false, false, false, false, false, false).apply)
  assert_eq(ch_plan_edited_history_message(false, true, "m2", "m1", "e1", "e1", true, true, 1.0, true, 2.0, true, true, true, true, false, false, true, true, true).previousBodyChoice, "held_prev")
  assert_eq(ch_plan_edited_history_message(false, false, "", "", "e2", "e1", true, false, 0.0, false, 0.0, true, false, false, false, true, true, true, true, true).previousBodyChoice, "edit_prev")
  assert_eq(ch_plan_edited_history_message(false, false, "", "", "e2", "e1", true, false, 0.0, false, 0.0, true, false, false, false, false, false, true, true, true).previousBodyChoice, "held_body")
  assert_eq(ch_plan_edited_history_message(false, false, "", "", "e2", "e1", true, false, 0.0, false, 0.0, true, false, true, false, false, false, true, true, false).previousBodyChoice, "held_prev")
  assert_eq(ch_plan_edited_history_message(false, false, "", "", "e2", "e1", true, false, 0.0, false, 0.0, true, false, false, false, false, false, false, false, false).previousBodyChoice, "none")

  assert_eq(ch_plan_with_held_judgments("held_recalled", false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false).action, "held_recalled")
  let hj = ch_plan_with_held_judgments("normal", false, false, false, true, false, true, false, true, false, true, true, true, false, true, false, true, true, true, true, true, true, false, true, true)
  assert_eq(hj.action, "merge")
  assert_true(hj.fillPosition)
  assert_true(hj.mergeCommandResult)
  assert_true(hj.keepAttachments)
  assert_true(hj.keepPreviousBody)

  assert_true(ch_resolve_applied_channel_has_older(true, true, false, false, 0.0, false, 0.0, false, "", "", false, "", "", false))
  assert_false(ch_resolve_applied_channel_has_older(false, false, false, false, 0.0, false, 0.0, false, "", "", false, "", "", false))
  assert_true(ch_resolve_applied_channel_has_older(true, false, true, true, 1.0, true, 2.0, false, "", "", false, "", "", false))
  assert_false(ch_resolve_applied_channel_has_older(true, false, true, true, 2.0, true, 2.0, true, "001", "m1", true, "002", "m2", true))
  assert_true(ch_resolve_applied_channel_has_older(true, false, true, true, 2.0, true, 2.0, true, "003", "m3", true, "002", "m2", true))
}

///|
test "workspace_shell_navigation, page_recent_diff, and page_overview_model" {
  let mb = wsn_mobile_back_state("pages", true, true, false, true)
  assert_true(mb.conversationOverPage)
  assert_true(mb.showBack)
  assert_true(wsn_is_fleet_view("agents"))
  assert_eq(wsn_dock_tab_of("pages"), "pages")
  assert_eq(wsn_dock_tab_of("machines"), "status")
  assert_eq(wsn_dock_tab_of("settings"), "more")
  assert_true(wsn_is_app_view("admin"))
  assert_false(wsn_is_app_view("nope"))
  assert_eq(wsn_view_for_route_segment(""), None)
  assert_eq(wsn_view_for_route_segment("direct"), Some("messages"))
  assert_eq(wsn_view_for_route_segment("memory"), Some("pages"))
  assert_eq(wsn_view_for_route_segment("roles"), Some("agents"))
  assert_eq(wsn_view_for_route_segment("settings"), Some("settings"))
  assert_eq(wsn_view_for_route_segment("bad"), None)
  assert_true(wsn_conversation_view_open("messages"))

  assert_eq(wsn_app_route_info(["other"], "", "settings", "").view, "settings")
  let r1 = wsn_app_route_info(["app", "settings"], "", "", "")
  assert_eq(r1.spaceKey, None)
  assert_eq(r1.view, "settings")
  let r2 = wsn_app_route_info(["app", "sp1", "c", "ch1"], "", "", "")
  assert_eq(r2.channelKey, Some("ch1"))
  assert_eq(r2.view, "messages")
  let r3 = wsn_app_route_info(["app", "sp1", "pages"], "", "", "conv1")
  assert_eq(r3.conversationKey, Some("conv1"))
  let r4 = wsn_app_route_info(["app", "sp1"], "", "", "")
  assert_eq(r4.view, "messages")
  let r5 = wsn_app_route_info(["app"], "leg1", "", "")
  assert_eq(r5.legacyChannelId, Some("leg1"))

  assert_eq(wsn_app_view_path("messages", true, "/app/s1", "/app/s1/c/c1", false, ""), "/app/s1/c/c1")
  assert_eq(wsn_app_view_path("messages", false, "", "", true, "/app/s1"), "/app/s1/channels")
  assert_eq(wsn_app_view_path("messages", false, "", "", false, ""), "/app")
  assert_eq(wsn_app_view_path("settings", true, "/app/s1", "/app/s1/c/c1", false, ""), "/app/s1/settings")
  assert_eq(wsn_pathname_only("/app/s1?a=1#h"), "/app/s1")
  assert_eq(wsn_pathname_only("?a=1"), "/")
  assert_eq(wsn_plan_browser_path_push("/a", "/a", "/a", false), "noop")
  assert_eq(wsn_plan_browser_path_push("/a#1", "/a", "/a", false), "noop")
  assert_eq(wsn_plan_browser_path_push("/a", "/a", "/b", true), "replace")
  assert_eq(wsn_plan_browser_path_push("/a", "/a", "/b", false), "push")
  assert_eq(wsn_plan_pending_nav_status(20000.0, 0.0, 15000.0, false), "expired")
  assert_eq(wsn_plan_pending_nav_status(1000.0, 0.0, 15000.0, true), "ready")
  assert_eq(wsn_plan_pending_nav_status(1000.0, 0.0, 15000.0, false), "wait")

  assert_true(prd_diff_class_for("added", true, true).contains("is-current"))
  assert_true(prd_diff_class_for("added", true, false).contains("is-block"))
  assert_true(prd_diff_class_for("added", false, true).contains("is-current"))
  assert_true(prd_diff_class_for("added", false, false).contains("page-diff-added"))
  assert_true(prd_diff_class_for("removed", true, true).contains("is-current"))
  assert_true(prd_diff_class_for("removed", true, false).contains("is-block"))
  assert_true(prd_diff_class_for("removed", false, true).contains("is-current"))
  assert_true(prd_diff_class_for("removed", false, false).contains("page-diff-removed"))
  assert_true(prd_diff_class_for("changed", true, true).contains("is-current"))
  assert_true(prd_diff_class_for("changed", true, false).contains("page-diff-changed-block"))

  assert_false(prd_compute_scroll_target_top(0.0, 0.0, 100.0, 20.0, 20.0, 0.0, 500.0, 200.0).useDirectScrollTop)
  let st = prd_compute_scroll_target_top(0.0, 400.0, 350.0, 20.0, 100.0, 100.0, 1000.0, 400.0)
  assert_true(st.useDirectScrollTop)
  assert_true(st.shouldAssign)
  assert_true(prd_overlaps_active_range([10], [20], 15, 25))
  assert_false(prd_overlaps_active_range([10], [20], 20, 25))
  let segs = prd_plan_textblock_segments(10, 30, [15], [22], [1], [12, 25])
  assert_eq(segs.length(), 5)
  assert_true(segs[2].isAdded)
  assert_eq(prd_clamp_diff_index(-1, 3), 0)
  assert_eq(prd_clamp_diff_index(5, 3), 2)
  assert_eq(prd_clamp_diff_index(1, 3), 1)
  assert_eq(prd_plan_view_update(true, true, 2, true, true, true, true, true, false, 0, "").scrollAction, "explicit_smooth")
  assert_eq(prd_plan_view_update(true, true, 2, false, false, true, true, false, false, 0, "").scrollAction, "explicit_instant")
  assert_eq(prd_plan_view_update(true, true, 2, false, false, true, false, false, false, 0, "").scrollAction, "initial_instant")
  assert_eq(prd_plan_view_update(false, false, 0, false, false, false, false, false, false, 0, "").scrollAction, "none")
  assert_eq(prd_plan_show_recent_diff(true, true, true, 2, 1, false).action, "set_current")
  assert_eq(prd_plan_show_recent_diff(true, true, false, 0, 0, false).action, "noop")
  assert_eq(prd_plan_show_recent_diff(false, true, false, 0, 0, true).pendingScrollAction, "delete")
  assert_eq(prd_plan_show_recent_diff(false, true, false, 0, 0, false).pendingScrollAction, "set_instant")
  assert_eq(prd_plan_show_recent_diff(false, false, false, 0, 0, false).pendingScrollAction, "keep")

  assert_eq(pom_find_suggested_actions_index([false, true, true], [2, 0, 3]), 2)
  assert_eq(pom_find_suggested_actions_index([false], [0]), -1)
  assert_eq(pom_visible_harnesses_count(3, 4).hiddenCount, 0)
  assert_eq(pom_visible_harnesses_count(6, 4).hiddenCount, 2)
  assert_eq(pom_find_result_agent_index(["user", "agent"]), 1)
  assert_eq(pom_find_result_agent_index(["user"]), -1)
  assert_eq(pom_plan_phone_summary(true, true, [], "").source, "live")
  assert_eq(pom_plan_phone_summary(false, false, [], "").source, "none")
  let ps = pom_plan_phone_summary(false, true, ["later", "now"], "writing")
  assert_eq(ps.source, "briefing")
  assert_eq(ps.topCallIndex, 1)
  assert_true(ps.updating)
  assert_false(pom_normalize_system_machine(false, true, true, 3, 2, true).online)
  let nm = pom_normalize_system_machine(true, true, false, 0, 4, true)
  assert_eq(nm.working, 4)
  assert_true(nm.includeLoadAlert)
}
