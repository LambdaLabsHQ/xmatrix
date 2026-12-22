///| Whitebox tests for `page_editor_models`.

///|
test "cursor glide covers reduced motion, stale, same-line, far clamp, and cross-block" {
  assert_true(compute_cursor_glide(10.0, 0.0, 100.0, true) is None)
  assert_true(compute_cursor_glide(10.0, 0.0, 2001.0, false) is None)
  assert_true(compute_cursor_glide(1.0, 0.0, 100.0, false) is None)
  let same = compute_cursor_glide(12.0, 1.0, 100.0, false)
  assert_true(same is Some(_))
  match same {
    Some(plan) => {
      assert_eq(plan.durationMs, 95)
      assert_eq(plan.fromOpacity, 1.0)
      assert_eq(plan.dx, 12.0)
    }
    None => assert_true(false)
  }
  match compute_cursor_glide(480.0, 0.0, 100.0, false) {
    Some(plan) => {
      assert_eq(plan.durationMs, 260)
    }
    None => assert_true(false)
  }
  match compute_cursor_glide(600.0, 0.0, 100.0, false) {
    Some(plan) => {
      assert_eq(plan.durationMs, 260)
      assert_true(plan.dx > 139.0 && plan.dx < 141.0)
      assert_eq(plan.fromOpacity, 0.35)
    }
    None => assert_true(false)
  }
  match compute_cursor_glide(0.0, 20.0, 100.0, false) {
    Some(plan) => {
      assert_eq(plan.durationMs, 260)
      assert_eq(plan.fromOpacity, 1.0)
      assert_eq(plan.dy, 20.0)
    }
    None => assert_true(false)
  }
}

///|
test "live block editor policies and text patches" {
  assert_true(is_live_block_ime_input_event(Some("insertCompositionText"), false))
  assert_false(is_live_block_ime_input_event(Some("insertText"), false))
  assert_true(is_live_block_ime_input_event(None, true))
  assert_true(is_live_block_ime_key_event(false, None, 229))
  assert_true(is_live_block_ime_key_event(false, Some("Process"), 0))
  assert_false(is_live_block_ime_key_event(false, Some("Enter"), 13))
  assert_true(should_defer_live_block_commit(false, true, false))
  assert_false(should_defer_live_block_commit(false, false, false))
  assert_true(should_keep_live_block_open_on_blur(true, true, true, true))
  assert_true(should_keep_live_block_open_on_blur(false, false, false, false))
  assert_false(should_keep_live_block_open_on_blur(true, true, false, false))

  let attach = decide_crdt_attach(false, false, 0.0, 1000.0, 120.0, false, "", "", false)
  assert_eq(attach.action, "attach")
  let composing = decide_crdt_attach(true, false, 0.0, 1000.0, 120.0, false, "", "", false)
  assert_eq(composing.action, "defer")
  assert_eq(composing.reason, "composing")
  let awaiting = decide_crdt_attach(false, false, 0.0, 1000.0, 120.0, true, "b", "c", false)
  assert_eq(awaiting.reason, "awaiting_http_sync")
  let quiet = decide_crdt_attach(false, false, 950.0, 1000.0, 120.0, false, "", "", false)
  assert_eq(quiet.reason, "quiet_window")
  assert_eq(quiet.waitMs, 86)

  let patch = minimal_text_patch("hello world", "hello brave world")
  assert_eq(patch.start, 6)
  assert_eq(patch.oldEnd, 6)
  assert_eq(patch.insert, "brave ")
  assert_eq(remap_markdown_offset_across_diff("abcdef", "abXYcdef", 1), 1)
  assert_eq(remap_markdown_offset_across_diff("abcdef", "abXYcdef", 3), 5)
  assert_eq(remap_markdown_offset_across_diff("abcdef", "abXYcdef", 6), 8)
  assert_eq(remap_markdown_offset_across_diff("same", "same", 2), 2)
}

///|
test "invocation span selection, stepping, deletion and markdown removal" {
  assert_true(selection_enters_invocation_span(10, 11, 10, 20))
  assert_false(selection_enters_invocation_span(10, 10, 10, 20))
  assert_true(selection_enters_invocation_span(11, 11, 10, 20))
  assert_false(selection_enters_invocation_span(20, 20, 10, 20))

  let starts : FixedArray[Int] = [10, 30]
  let ends : FixedArray[Int] = [20, 31]
  assert_eq(step_into_invocation_span(starts, ends, 20, true), Some(19))
  assert_eq(step_into_invocation_span(starts, ends, 10, false), Some(11))
  assert_eq(step_into_invocation_span(starts, ends, 15, true), None)
  assert_eq(adjacent_invocation_span_index(starts, ends, 20, true), Some(0))
  assert_eq(adjacent_invocation_span_index(starts, ends, 30, false), Some(1))
  assert_eq(adjacent_invocation_span_index(starts, ends, 15, true), None)

  assert_eq(
    remove_declaration_from_markdown("hello @agent:1 world", "@agent:1"),
    "hello world",
  )
  assert_eq(
    remove_declaration_from_markdown("line1\n\n@agent:1\n\nline2", "@agent:1"),
    "line1\n\n\nline2",
  )
  assert_eq(
    remove_declaration_from_markdown("@agent:1", "@agent:1"),
    "",
  )
  assert_eq(
    remove_declaration_from_markdown("hello, @agent:1.", "@agent:1"),
    "hello,.",
  )
  assert_eq(
    remove_declaration_from_markdown("hello @agent:1, ok", "@agent:1"),
    "hello, ok",
  )
  assert_eq(remove_declaration_from_markdown("body", "missing"), "body")
}

///|
test "media drag sweep geometry and selection span" {
  assert_false(rect_intersects_drag_sweep(10.0, 10.0, 10.0, 20.0, 0.0, 0.0, 50.0, 50.0))
  assert_false(rect_intersects_drag_sweep(10.0, 10.0, 20.0, 20.0, 30.0, 30.0, 40.0, 40.0))
  assert_true(rect_intersects_drag_sweep(10.0, 10.0, 20.0, 20.0, 0.0, 0.0, 15.0, 15.0))
  // A horizontal-only sweep expands to a 4px band.
  assert_true(rect_intersects_drag_sweep(10.0, 10.0, 20.0, 20.0, 5.0, 15.0, 25.0, 15.0))
  assert_false(rect_intersects_drag_sweep(10.0, 20.0, 20.0, 30.0, 5.0, 15.0, 25.0, 15.0))

  let nodes : FixedArray[MediaDragNode] = [
    { pos: 5, endPos: 7, left: 10.0, top: 10.0, right: 20.0, bottom: 20.0 },
    { pos: 12, endPos: 15, left: 50.0, top: 50.0, right: 60.0, bottom: 60.0 },
  ]
  let sweep : DragSweep = { startX: 0.0, startY: 0.0, endX: 25.0, endY: 25.0 }
  match compute_media_drag_selection_span(Some(2), Some(9), nodes, sweep) {
    Some(range) => {
      assert_eq(range.from, 2)
      assert_eq(range.to, 9)
    }
    None => assert_true(false)
  }
  match compute_media_drag_selection_span(None, None, nodes, sweep) {
    Some(range) => {
      assert_eq(range.from, 5)
      assert_eq(range.to, 7)
    }
    None => assert_true(false)
  }
  match compute_media_drag_selection_span(Some(3), Some(1), nodes, sweep) {
    Some(range) => {
      assert_eq(range.from, 1)
      assert_eq(range.to, 7)
    }
    None => assert_true(false)
  }
  let far : DragSweep = { startX: 100.0, startY: 100.0, endX: 120.0, endY: 120.0 }
  assert_true(compute_media_drag_selection_span(None, None, nodes, far) is None)
}

///|
test "older history planning and cursor comparison" {
  assert_eq(older_history_query_scope_key(true, 12.0), 12)
  assert_eq(older_history_query_scope_key(true, -1.0), 0)
  assert_eq(older_history_query_scope_key(true, 1.5), 0)
  assert_eq(older_history_query_scope_key(false, 12.0), 0)
  assert_true(older_page_advanced_cursor(true, "c", "m1", true, "b", "m1"))
  assert_false(older_page_advanced_cursor(true, "b", "m1", true, "b", "m1"))
  assert_true(older_page_advanced_cursor(false, "", "", true, "b", "m1"))
  assert_false(older_page_advanced_cursor(true, "c", "m1", false, "", ""))

  let pages : FixedArray[OlderPageEntry] = [
    {
      beforePosition: "c",
      beforeMessageId: Some("m3"),
      contentRevision: 7,
      fetchedAt: 1000.0,
      hasMore: true,
      hasNextCursor: true,
      nextBeforePosition: "b",
      nextBeforeMessageId: Some("m2"),
    },
    {
      beforePosition: "b",
      beforeMessageId: Some("m2"),
      contentRevision: 7,
      fetchedAt: 1000.0,
      hasMore: true,
      hasNextCursor: true,
      nextBeforePosition: "a",
      nextBeforeMessageId: Some("m1"),
    },
  ]
  let planned = plan_next_older_prefetch_cursor(
    true, "c", Some("m3"), pages, 7, 2000.0, 2, 300000.0,
  )
  assert_true(planned is None)
  let deeper = plan_next_older_prefetch_cursor(
    true, "c", Some("m3"), pages, 7, 2000.0, 3, 300000.0,
  )
  match deeper {
    Some(cursor) => {
      assert_eq(cursor.beforePosition, "a")
      assert_eq(cursor.beforeMessageId, Some("m1"))
    }
    None => assert_true(false)
  }
  let stale = plan_next_older_prefetch_cursor(
    true, "c", Some("m3"), pages, 7, 400000.0, 3, 300000.0,
  )
  match stale {
    Some(cursor) => {
      assert_eq(cursor.beforePosition, "c")
      assert_eq(cursor.beforeMessageId, Some("m3"))
    }
    None => assert_true(false)
  }
  let wrongRevision = plan_next_older_prefetch_cursor(
    true, "c", Some("m3"), pages, 8, 2000.0, 3, 300000.0,
  )
  match wrongRevision {
    Some(cursor) => {
      assert_eq(cursor.beforePosition, "c")
      assert_eq(cursor.beforeMessageId, Some("m3"))
    }
    None => assert_true(false)
  }
  assert_true(
    plan_next_older_prefetch_cursor(
      false, "", None, pages, 7, 2000.0, 3, 300000.0,
    ) is None,
  )
}

///|
test "message model helpers" {
  assert_eq(system_notice_tone("xMatrix could not start the agent"), "error")
  assert_eq(system_notice_tone("xMatrix could not start: queued"), "warning")
  assert_eq(system_notice_tone("Couldn't start @codex: no live daemon"), "warning")
  assert_eq(system_notice_tone("Agent launch failed: offline"), "error")
  assert_eq(system_notice_tone("xMatrix could not complete this turn"), "fact")
  assert_eq(system_notice_tone("USAGE LIMIT reached"), "error")
  assert_eq(system_notice_tone("ordinary system fact"), "fact")
  assert_eq(message_provenance(Some("system_fact")), Some("system_fact"))
  assert_eq(message_provenance(Some("other")), None)
  assert_eq(message_provenance(None), None)
  assert_eq(timeline_item_id(Some("c1"), Some("m1")), "client:c1")
  assert_eq(timeline_item_id(None, Some("m1")), "message:m1")
  assert_eq(timeline_item_id(Some(""), Some("")), "message:unknown")
  assert_eq(short_id("1234567890"), "12345678")
  assert_eq(short_id("123"), "123")
}
