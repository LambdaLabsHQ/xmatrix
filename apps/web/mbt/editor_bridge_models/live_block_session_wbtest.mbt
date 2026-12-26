///|
test "live_block_session staged append, draft report, early input, emit throttle, attachments" {
  assert_eq(session_combine_staged_append("hello  ", "world", "!"), "hello\n\nworld!")
  assert_eq(session_combine_staged_append("   ", "world", "!"), "world!")

  assert_eq(session_plan_staged_append_after_ime("", true, "a", "ab").should_consume, false)
  assert_eq(session_plan_staged_append_after_ime("app", true, "abc", "xyz").should_consume, false)
  assert_eq(session_plan_staged_append_after_ime("app", true, "abc", "abc   ").should_consume, false)
  let sa = session_plan_staged_append_after_ime("app", true, "abc", "abcX")
  assert_eq(sa.should_consume, true)
  assert_eq(sa.combined, "abc\n\nappX")

  assert_eq(session_plan_confirmed_draft_report(true, false, "insert", false, false, false, true, "hi", "").should_emit, false)
  let cd1 = session_plan_confirmed_draft_report(false, false, "insert", false, false, false, true, "  ", "")
  assert_eq(cd1.should_emit, true)
  assert_eq(cd1.body, "")
  let cd2 = session_plan_confirmed_draft_report(false, false, "insert", false, false, false, true, "hi", "lead:")
  assert_eq(cd2.body, "lead:hi")
  let cd3 = session_plan_confirmed_draft_report(false, false, "insert", false, false, false, true, "hi", "")
  assert_eq(cd3.body, "hi")

  let ei1 = session_plan_early_input_insert(true, 1, 10, 5, 5, 2, 3, false)
  assert_eq(ei1.selection_mode, "after_insert")
  assert_eq(ei1.insert_pos, 5)
  assert_eq(ei1.next_early_count, 2)
  let ei2 = session_plan_early_input_insert(false, 1, 10, 10, 10, 2, 3, false)
  assert_eq(ei2.selection_mode, "at_end")
  assert_eq(ei2.insert_pos, 3)
  assert_eq(ei2.next_early_count, 5)
  let ei3 = session_plan_early_input_insert(false, 1, 10, 2, 2, 0, 1, false)
  assert_eq(ei3.selection_mode, "keep")

  assert_eq(session_plan_emit_draft_throttle(true, true, false, false, 0, 100, 200, false).action, "skip")
  assert_eq(session_plan_emit_draft_throttle(false, false, false, false, 0, 100, 200, false).action, "send_immediate")
  assert_eq(session_plan_emit_draft_throttle(false, true, false, true, 250, 100, 200, false).action, "send_now")
  assert_eq(session_plan_emit_draft_throttle(false, true, false, false, 40, 100, 200, false).delay_ms, 60)
  assert_eq(session_plan_emit_draft_throttle(false, true, false, false, 40, 100, 200, true).action, "noop")

  let pm = session_build_attachment_place_map(["e1", ""], [3, 2], ["c3", "e1"], ["n1", "c3"])
  assert_eq(pm.total_count, 4)
  assert_eq(pm.ids.length(), 3)
  assert_eq(pm.places[0], 1)
  assert_eq(pm.places[1], 3)
  assert_eq(pm.places[2], 4)

  assert_eq(session_is_positive_decimal_ref(""), false)
  assert_eq(session_is_positive_decimal_ref("0"), false)
  assert_eq(session_is_positive_decimal_ref("12a"), false)
  assert_eq(session_is_positive_decimal_ref("42"), true)
}

///|
test "live_block_session commit precheck, landing, transport route, auto-commit, unmount, blur" {
  assert_eq(session_plan_commit_precheck(true, 0, false, false, "pause", false, false).allowed, false)
  assert_eq(session_plan_commit_precheck(false, 0, false, true, "pause", false, false).allowed, false)
  let cp = session_plan_commit_precheck(false, 0, false, false, "shortcut", true, true)
  assert_eq(cp.allowed, true)
  assert_eq(cp.close_after, false)
  assert_eq(cp.settle_persistent_after, true)

  assert_eq(session_should_record_command_landing(true, false, false, true, "@a"), false)
  assert_eq(session_should_record_command_landing(false, false, false, false, "hello"), false)
  assert_eq(session_should_record_command_landing(false, false, false, false, "@codex"), true)

  let tr_wait = session_plan_commit_transport_route(true, false, "insert", true, true, true, false, false, false, false, false, true, true)
  assert_eq(tr_wait.route, "wait_crdt")
  assert_eq(tr_wait.should_queue_pending_confirm, true)
  let tr_flush = session_plan_commit_transport_route(false, false, "edit", true, true, false, true, false, false, false, true, false, false)
  assert_eq(tr_flush.route, "crdt_flush")
  let tr_http = session_plan_commit_transport_route(false, false, "insert", false, false, false, false, false, false, false, false, false, false)
  assert_eq(tr_http.route, "http_or_append")

  assert_eq(session_plan_auto_commit_trigger_check("hi", false, false).needs_at_check, false)
  let tc1 = session_plan_auto_commit_trigger_check("ask @codex ", true, false)
  assert_eq(tc1.needs_at_check, true)
  assert_eq(tc1.at_index, 4)
  assert_eq(tc1.has_ws_after_at, false)
  let tc2 = session_plan_auto_commit_trigger_check("plain", false, true)
  assert_eq(tc2.at_index, -1)
  assert_eq(tc2.has_ws_after_at, true)

  let ud = session_plan_unmount_dirty(
    false, "", "", false, true, 1, true, 0, 0, 0, 0, 0, 0, false, false, true, false, false, "edit", false, false,
  )
  assert_eq(ud.untouched_clean, true)
  assert_eq(ud.has_dirty_on_unmount, false)
  let ud2 = session_plan_unmount_dirty(
    true, "old", "  ", false, true, 1, true, 2, 2, 2, 0, 0, 0, false, false, true, false, false, "edit", false, true,
  )
  assert_eq(ud2.has_empty_delete_on_unmount, true)
  assert_eq(ud2.has_dirty_on_unmount, true)

  let ut_none = session_plan_unmount_teardown(true, false, 0, true, false, true, false, false, false, false, false, false, false, false, false)
  assert_eq(ut_none.defer_view_destroy, true)
  assert_eq(ut_none.crdt_action, "none")
  let ut_park = session_plan_unmount_teardown(true, true, 0, false, false, false, false, true, true, true, true, false, true, true, false)
  assert_eq(ut_park.crdt_action, "park")
  assert_eq(ut_park.drain_flush, true)
  let ut_evict = session_plan_unmount_teardown(true, true, 0, false, false, false, true, true, true, true, true, false, true, false, false)
  assert_eq(ut_evict.crdt_action, "evict_and_destroy")
  let ut_dest = session_plan_unmount_teardown(false, true, 0, false, false, false, false, false, false, false, false, false, false, false, false)
  assert_eq(ut_dest.crdt_action, "destroy")

  assert_eq(session_plan_blur_commit(true, false, false, false, false, false, 0, false, false, false, false).action, "ignore")
  assert_eq(session_plan_blur_commit(false, false, false, false, true, true, 0, false, false, false, false).action, "ignore")
  assert_eq(session_plan_blur_commit(false, false, false, false, true, false, 0, false, false, false, false).action, "keep_open_pause")
  assert_eq(session_plan_blur_commit(false, false, false, false, true, false, 1, false, false, false, false).action, "keep_open_restore")
  assert_eq(session_plan_blur_commit(false, false, false, false, false, false, 1, false, false, false, false).action, "clear_menus_only")
  let bc = session_plan_blur_commit(false, false, false, false, false, false, 0, true, false, false, false)
  assert_eq(bc.action, "commit_blur")
  assert_eq(bc.detach_after_blur, true)

  assert_eq(session_can_resume_confirmation(true, true, true, false, false, true, true, false, true, true, true), true)
  assert_eq(session_can_resume_confirmation(false, true, true, false, false, true, true, false, true, true, true), false)

  let cr1 = session_plan_commit_receipt("insert", false, true, "b1", "hello", "hello", false, true, "hello", false)
  assert_eq(cr1.is_opening_replay, true)
  assert_eq(cr1.queued_close_clean, true)
  assert_eq(cr1.has_block_id, true)
  let cr2 = session_plan_commit_receipt("edit", false, false, "", "", "hello", false, false, "hello", false)
  assert_eq(cr2.is_opening_replay, false)
  assert_eq(cr2.has_committed_id, false)

  let cf1 = session_plan_commit_failure("insert", false, true, true, false)
  assert_eq(cf1.clear_committed_once, true)
  assert_eq(cf1.mark_opening_retry, true)
  assert_eq(cf1.failure_action, "Couldn't save the new block")
  let cf2 = session_plan_commit_failure("edit", true, false, false, true)
  assert_eq(cf2.failure_action, "That didn't work")

  assert_eq(session_can_auto_commit_precheck(false, false, false, false, false, false, 0, false, false, false), true)
  assert_eq(session_can_auto_commit_precheck(true, false, false, false, false, false, 0, false, false, false), false)

  assert_eq(session_plan_escape_editing(false, true, "a", "b", false), "cancel_revert")
  assert_eq(session_plan_escape_editing(true, true, "a", "b", true), "commit_and_blur")
  assert_eq(session_plan_escape_editing(true, true, "a", "b", false), "commit_only")
  assert_eq(session_plan_escape_editing(true, false, "a", "a", false), "dismiss")

  assert_eq(session_plan_defer_commit_ime("pause", true, false).should_defer, false)
  let df = session_plan_defer_commit_ime("blur", true, false)
  assert_eq(df.should_defer, true)
  assert_eq(df.next_close_after, true)

  assert_eq(session_can_flush_unmount_snapshot("  ", "a", 0, false), false)
  assert_eq(session_can_flush_unmount_snapshot("a", "a", 0, false), false)
  assert_eq(session_can_flush_unmount_snapshot("b", "a", 0, false), true)
}
