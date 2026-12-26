///|
test "live_block_view uploads, inline attachment sync, paste files, escape, nav, scope key" {
  assert_eq(view_default_upload_name("pic.png", "image"), "pic.png")
  assert_eq(view_default_upload_name("", "video"), "video")
  assert_eq(view_default_upload_name("", "image"), "image")
  assert_eq(view_default_upload_name("", "file"), "attachment")

  let uc = view_plan_upload_complete(true, true, false, false, "image", true, "blob:1", "blob:2")
  assert_eq(uc.reuse_preview_url, true)
  assert_eq(uc.should_remove_inline, false)
  assert_eq(uc.revoke_uploaded_blob, true)
  assert_eq(uc.fallback_alt, "image")
  let uc2 = view_plan_upload_complete(false, false, true, false, "video", false, "", "")
  assert_eq(uc2.should_remove_inline, true)
  assert_eq(uc2.fallback_alt, "video")

  let sync = view_plan_inline_attachment_sync(
    ["a1", "a2"],
    [true, false],
    ["a3", "a4"],
    ["a3", "a4"],
    ["a4"],
  )
  assert_eq(sync.changed, true)
  assert_eq(sync.removed_ids.length(), 1)
  assert_eq(sync.removed_ids[0], "a1")
  assert_eq(sync.restored_ids.length(), 1)
  assert_eq(sync.restored_ids[0], "a3")

  assert_eq(view_should_paste_transfer_files(["a.png"], ["image/png"], ""), true)
  assert_eq(view_should_paste_transfer_files(["a.png", "b.pdf"], ["image/png", "application/pdf"], "a.png\r\nb.pdf"), true)
  assert_eq(view_should_paste_transfer_files(["a.png"], ["image/png"], "unrelated text"), true)
  assert_eq(view_should_paste_transfer_files(["a.pdf"], ["application/pdf"], "unrelated text"), false)
  assert_eq(view_should_paste_transfer_files([], [], "unrelated text"), false)

  assert_eq(view_plan_escape_key(true, false, false, false, false, "edit", false, false, false).action, "ignore")
  assert_eq(view_plan_escape_key(false, true, false, false, false, "edit", false, false, false).action, "clear_armed_delete")
  assert_eq(view_plan_escape_key(false, false, true, true, false, "edit", false, false, false).action, "dismiss_completion")
  assert_eq(view_plan_escape_key(false, false, false, false, true, "edit", false, false, false).action, "dismiss_mention")
  assert_eq(view_plan_escape_key(false, false, false, false, false, "insert", false, true, false).action, "consume_insert_draft")
  assert_eq(view_plan_escape_key(false, false, false, false, false, "insert", true, true, false).action, "bound_insert_escape")
  assert_eq(view_plan_escape_key(false, false, false, false, false, "edit", false, false, false).action, "escape_editing")

  assert_eq(view_plan_vertical_nav_index(0, 0, true), 0)
  assert_eq(view_plan_vertical_nav_index(1, 3, true), 2)
  assert_eq(view_plan_vertical_nav_index(0, 3, false), 2)

  assert_eq(view_build_invocation_scope_key(false, 0, 0, 0, 0, 0, 0, 0, 0, false, false), "")
  assert_eq(view_build_invocation_scope_key(true, 5, 1, 0, 0, 0, 0, 0, 0, true, false), "5:1:0:0:0:0:0:0:1:0")
  assert_eq(view_build_invocation_scope_key(true, 5, 1, 0, 0, 0, 0, 0, 0, false, true), "5:1:0:0:0:0:0:0:0:1")

  assert_eq(view_plan_crdt_user_display_name("  Alice ", "a@b.com"), "Alice")
  assert_eq(view_plan_crdt_user_display_name("", "bob@example.com"), "bob")
  assert_eq(view_plan_crdt_user_display_name("", "noat"), "noat")
  assert_eq(view_plan_crdt_user_display_name("", "   "), "You")
}

///|
test "live_block_view CRDT events, dispatch doc change, click link, caret scroll" {
  assert_eq(view_can_mount_crdt_frame_zero(true, false, 5, 5, 3, false, false), true)
  assert_eq(view_can_mount_crdt_frame_zero(true, false, 5, 3, 3, false, false), false)

  let sg = view_plan_crdt_schedule_guard(5, 3, "old", "new", true, false, true, 0)
  assert_eq(sg.is_lagging_version, true)
  assert_eq(sg.is_fresh_tail, true)

  let ce = view_plan_crdt_committed_event(true, false, "old", "new", false, "new", "new", false, true, 0, 0)
  assert_eq(ce.is_stale_notice, true)
  assert_eq(ce.land_new_baseline, false)
  assert_eq(ce.mark_post_commit_sync, false)
  assert_eq(ce.should_schedule_attach, true)
  let ce2 = view_plan_crdt_committed_event(false, false, "ok", "ok", false, "ok", "ok", true, false, 0, 0)
  assert_eq(ce2.land_new_baseline, true)

  let es1 = view_plan_crdt_external_sync_event(true, false, false, "", "", false)
  assert_eq(es1.land_current_as_baseline, true)
  let es2 = view_plan_crdt_external_sync_event(false, false, true, "same", "same", true)
  assert_eq(es2.mark_post_commit_sync, true)
  assert_eq(es2.should_schedule_attach, true)

  let fb = view_plan_crdt_fallback_event(true, "crdt_epoch_reset", true, true, "edit", false)
  assert_eq(fb.recreate_base_state, true)
  assert_eq(fb.evict_and_destroy, true)
  assert_eq(fb.retry_ensure_session, true)

  assert_eq(view_plan_crdt_error_event(true, "op2", "op1", true, true).ignore, true)
  assert_eq(view_plan_crdt_error_event(false, "", "", false, true).set_fallback, true)
  assert_eq(view_plan_crdt_error_event(true, "op1", "op1", true, true).set_retryable_error, true)

  let dc1 = view_plan_dispatch_doc_change(true, false, false, false, false, false, false, false, false, true, false, false, true, false, true)
  assert_eq(dc1.route, "remote_or_reconcile")
  assert_eq(dc1.land_remote_baseline, true)
  let dc2 = view_plan_dispatch_doc_change(false, false, false, true, false, false, false, false, false, false, false, false, false, false, true)
  assert_eq(dc2.route, "idle_refresh")
  let dc3 = view_plan_dispatch_doc_change(false, false, false, false, false, false, false, true, true, false, true, false, true, false, false)
  assert_eq(dc3.route, "local_edit")
  assert_eq(dc3.commit_task_toggle_pause, true)
  assert_eq(dc3.should_schedule_crdt_attach, true)

  assert_eq(view_plan_click_link(true, false, false, false, 0, true, "").action, "download")
  assert_eq(view_plan_click_link(false, true, true, false, 0, true, "").action, "blur_cross_doc")
  assert_eq(view_plan_click_link(false, false, false, false, 0, true, "").action, "ignore")
  assert_eq(view_plan_click_link(false, false, false, true, 2, true, "https:").action, "consume_only")
  assert_eq(view_plan_click_link(false, false, false, true, 0, true, "https:").action, "open_link")
  assert_eq(view_plan_click_link(false, false, false, true, 0, true, "channel:").action, "open_link")
  assert_eq(view_plan_click_link(false, false, false, true, 0, true, "page:").action, "open_link")
  assert_eq(view_plan_click_link(false, false, false, true, 0, true, "xmatrix:").action, "open_link")
  assert_eq(view_plan_click_link(false, false, false, true, 0, true, "javascript:").action, "consume_only")
  assert_eq(view_plan_click_link(false, false, false, true, 0, true, "data:").action, "consume_only")

  let sc1 = view_plan_anchored_caret_scroll(110.0, 100.0, 50.0)
  assert_eq(sc1.should_scroll, true)
  assert_eq(sc1.next_scroll_top, 60.0)
  let sc2 = view_plan_anchored_caret_scroll(10.0, 100.0, 50.0)
  assert_eq(sc2.should_scroll, true)
  assert_eq(sc2.next_scroll_top, 0.0)
  let sc3 = view_plan_anchored_caret_scroll(100.1, 100.0, 50.0)
  assert_eq(sc3.should_scroll, false)

  let kd = view_plan_key_down(true, "Enter", false, false, false, false, true, false)
  assert_eq(kd.is_plain_enter, true)
  assert_eq(kd.can_settle_ime_shortcut, true)

  assert_eq(view_plan_land_command_on_enter(0, false, false, false, "", "hi", "edit", false, false).should_commit, false)
  assert_eq(view_plan_land_command_on_enter(1, false, true, true, "hi", "hi", "edit", false, false).should_commit, false)
  let lc = view_plan_land_command_on_enter(1, false, true, false, "", "hi", "insert", false, false)
  assert_eq(lc.should_commit, true)
  assert_eq(lc.sends_message, true)

  assert_eq(view_plan_backspace_guard("insert", true, 0, 0), true)
  assert_eq(view_plan_backspace_guard("edit", true, 0, 0), false)

  let ds = view_plan_dispatch_selection(false, false, false, false, false, false)
  assert_eq(ds.update_mention, true)
  assert_eq(ds.emit_draft, true)

  let mf = view_plan_mount_focus(true, "insert", false, false, false, false)
  assert_eq(mf.should_set_editor_view, true)
  assert_eq(mf.should_auto_focus, true)

  assert_eq(view_plan_initial_draft_emit(true, false, true, "edit", true, "a"), false)
  assert_eq(view_plan_initial_draft_emit(false, true, true, "edit", false, ""), true)
  assert_eq(view_plan_initial_draft_emit(false, false, false, "insert", false, "hi"), true)

  assert_eq(view_plan_detach_crdt_idle(false, false, true, false, false, false, true, true, true, true, true, false, false).should_detach, false)
  assert_eq(view_plan_detach_crdt_idle(true, false, true, false, false, false, true, true, true, true, true, false, true).pool_action, "park")
  assert_eq(view_plan_detach_crdt_idle(true, false, true, false, false, false, true, true, true, false, false, false, false).pool_action, "evict_and_destroy")
  assert_eq(view_plan_detach_crdt_idle(true, false, true, false, false, false, false, false, false, false, false, false, false).pool_action, "destroy")

  assert_eq(view_plan_mention_menu_route(true, true, true, false, false, false, true), "skip")
  assert_eq(view_plan_mention_menu_route(true, false, false, false, false, false, true), "clear_completion")
  assert_eq(view_plan_mention_menu_route(true, false, true, false, true, false, false), "sync_completion")
  assert_eq(view_plan_mention_menu_route(false, true, true, false, false, false, false), "clear_mention")
  assert_eq(view_plan_mention_menu_route(false, false, true, false, false, false, false), "detect_mention")

  assert_eq(view_plan_crdt_closed_action(true, false), "lock_readonly")
  assert_eq(view_plan_crdt_closed_action(false, true), "detach_idle")
  assert_eq(view_plan_crdt_closed_action(false, false), "dismiss_cancel")

  let fc = view_plan_crdt_flush_confirmed("op1", "op1", true, true)
  assert_eq(fc.matches_inline, true)
  assert_eq(fc.land_in_flight, true)
  assert_eq(fc.schedule_auto_commit, true)
}
