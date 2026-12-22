///|
test "document_plugins blockKind, setBlockKind, links, task shortcut, inline atom" {
  assert_eq(doc_resolve_block_kind(true, false, false, false, "paragraph", 0), "task")
  assert_eq(doc_resolve_block_kind(true, true, true, false, "paragraph", 0), "ordered")
  assert_eq(doc_resolve_block_kind(true, true, false, false, "paragraph", 0), "bullet")
  assert_eq(doc_resolve_block_kind(false, true, false, true, "paragraph", 0), "quote")
  assert_eq(doc_resolve_block_kind(false, true, false, false, "heading", 1), "h1")
  assert_eq(doc_resolve_block_kind(false, true, false, false, "heading", 2), "h2")
  assert_eq(doc_resolve_block_kind(false, true, false, false, "heading", 3), "h3")
  assert_eq(doc_resolve_block_kind(false, true, false, false, "code_block", 0), "code")
  assert_eq(doc_resolve_block_kind(false, true, false, false, "paragraph", 0), "paragraph")

  assert_eq(doc_plan_set_block_kind("bullet", "bullet").action, "lift_list_item")
  assert_eq(doc_plan_set_block_kind("quote", "quote").action, "lift_blockquote")
  assert_eq(doc_plan_set_block_kind("h1", "h1").action, "set_paragraph")
  assert_eq(doc_plan_set_block_kind("paragraph", "ordered").action, "lift_list_item")
  assert_eq(doc_plan_set_block_kind("paragraph", "h2").action, "set_paragraph")
  assert_eq(doc_plan_set_block_kind("h1", "paragraph").heading_level, 1)
  assert_eq(doc_plan_set_block_kind("h2", "paragraph").heading_level, 2)
  assert_eq(doc_plan_set_block_kind("h3", "paragraph").heading_level, 3)
  assert_eq(doc_plan_set_block_kind("code", "paragraph").action, "set_code")
  assert_eq(doc_plan_set_block_kind("quote", "paragraph").action, "wrap_blockquote")
  assert_eq(doc_plan_set_block_kind("task", "bullet").action, "set_task")
  assert_eq(doc_plan_set_block_kind("task", "paragraph").action, "wrap_task_list")
  let conv = doc_plan_set_block_kind("ordered", "bullet")
  assert_eq(conv.action, "convert_list")
  assert_eq(conv.list_is_ordered, true)
  let wrap = doc_plan_set_block_kind("bullet", "paragraph")
  assert_eq(wrap.action, "wrap_list")
  assert_eq(wrap.list_is_ordered, false)

  assert_eq(doc_plan_set_link("   ", true).action, "noop")
  assert_eq(doc_plan_set_link(" https://a.co ", true).action, "insert_text_link")
  assert_eq(doc_plan_set_link("https://a.co", false).action, "replace_mark")
  assert_eq(doc_plan_set_link("", false).action, "remove_mark")

  assert_eq(doc_plan_paste_link("https://x.co", true, false).should_link, false)
  assert_eq(doc_plan_paste_link("https://x.co", false, true).should_link, false)
  assert_eq(doc_plan_paste_link("ftp://x.co", false, false).should_link, false)
  assert_eq(doc_plan_paste_link("https://x.co a", false, false).should_link, false)
  let pl = doc_plan_paste_link("  http://x.co/path  ", false, false)
  assert_eq(pl.should_link, true)
  assert_eq(pl.trimmed_url, "http://x.co/path")

  assert_eq(doc_plan_task_shortcut(false, false, "[ ] ", 4).matched, false)
  assert_eq(doc_plan_task_shortcut(true, false, "[ ] ", 4).checked, false)
  assert_eq(doc_plan_task_shortcut(true, false, "[x] ", 4).checked, true)
  assert_eq(doc_plan_task_shortcut(true, false, "[a] ", 4).matched, false)

  assert_eq(doc_plan_delete_adjacent_inline_atom(false, true, true, true, false, 5, 1, true).should_delete, false)
  let del_back = doc_plan_delete_adjacent_inline_atom(true, true, true, true, false, 5, 1, true)
  assert_eq(del_back.from, 4)
  assert_eq(del_back.to, 5)
  let del_fwd = doc_plan_delete_adjacent_inline_atom(true, true, true, true, false, 5, 1, false)
  assert_eq(del_fwd.from, 5)
  assert_eq(del_fwd.to, 6)
}

///|
test "document_plugins task previews, awareness, cursors, glide prune, and remote changes" {
  assert_eq(doc_normalize_task_preview("  hello \n\t  world  "), "hello world")
  let long_buf = StringBuilder()
  for _i = 0; _i < 160; _i = _i + 1 {
    long_buf.write_char('a')
  }
  assert_eq(doc_normalize_task_preview(long_buf.to_string()).length(), 140)
  // Also trigger break when space hits boundary 140
  let edge_buf = StringBuilder()
  for _i = 0; _i < 139; _i = _i + 1 {
    edge_buf.write_char('a')
  }
  edge_buf.write_string(" b")
  assert_eq(doc_normalize_task_preview(edge_buf.to_string()).length(), 140)

  let previews : FixedArray[String] = ["p0", "p1"]
  let states : FixedArray[Int] = [1, 0]
  assert_eq(doc_resolve_task_preview_text(false, 0, states, FixedArray::make(0, "")), "")
  assert_eq(doc_resolve_task_preview_text(true, 1, states, previews), "p1")
  assert_eq(doc_resolve_task_preview_text(false, 0, states, previews), "p1")
  let all_done : FixedArray[Int] = [1, 1]
  assert_eq(doc_resolve_task_preview_text(false, 0, all_done, previews), "p0")

  assert_eq(doc_has_remote_awareness_change([1, 2], [], [], 1), true)
  assert_eq(doc_has_remote_awareness_change([1], [3], [], 1), true)
  assert_eq(doc_has_remote_awareness_change([1], [1], [4], 1), true)
  assert_eq(doc_has_remote_awareness_change([1], [1], [1], 1), false)

  assert_eq(is_valid_hex6_color("#12aB9f"), true)
  assert_eq(is_valid_hex6_color("#123"), false)
  assert_eq(is_valid_hex6_color("#12345g"), false)

  let c_inv = doc_plan_shared_yjs_cursor_deco(false, false, "", false, "", 5, false, 0, true, 1, 10)
  assert_eq(c_inv.valid, false)
  let c1 = doc_plan_shared_yjs_cursor_deco(false, false, "", false, "", 5, true, 2, true, 20, 10)
  assert_eq(c1.valid, true)
  assert_eq(c1.color, "#ffa500")
  assert_eq(c1.name, "User: 5")
  assert_eq(c1.has_selection, true)
  assert_eq(c1.sel_from, 2)
  assert_eq(c1.sel_to, 10)
  let c2 = doc_plan_shared_yjs_cursor_deco(true, true, "#2563eb", true, "Dan", 5, true, 3, true, 3, 10)
  assert_eq(c2.needs_user_patch, false)
  assert_eq(c2.has_selection, false)
  let c3 = doc_plan_shared_yjs_cursor_deco(true, true, "red", true, "Dan", 5, true, 3, true, 3, 10)
  assert_eq(c3.color, "red")

  assert_eq(doc_plan_local_cursor_publish_schedule(true, 0, 60, false).action, "publish_now")
  assert_eq(doc_plan_local_cursor_publish_schedule(false, 20, 60, false).delay_ms, 40)
  assert_eq(doc_plan_local_cursor_publish_schedule(false, 20, 60, true).action, "noop")

  assert_eq(doc_is_live_cursor_activity("editing", false), true)
  assert_eq(doc_is_live_cursor_activity("editing", true), false)
  assert_eq(doc_is_live_cursor_activity("idle", false), false)

  let pruned = doc_plan_cursor_glide_prune([1, 2, 3], [100, 9000, 100], [1], [1, 2], 5000)
  assert_eq(pruned.length(), 2)
  assert_eq(pruned[0], 2)
  assert_eq(pruned[1], 3)

  assert_eq(doc_plan_remote_change_deco(5000, 4000, "#fff", false, 1, false, true, 1, true, 2, 10, false, 0, 0, false, 0).kind, "none")
  let rn_words = doc_plan_remote_change_deco(100, 4000, "#fff", true, 1, true, true, 1, false, 0, 10, true, 2, 5, false, 0)
  assert_eq(rn_words.kind, "inline")
  assert_eq(rn_words.from, 2)
  let rn_node = doc_plan_remote_change_deco(100, 4000, "#fff", false, 1, true, true, 1, false, 0, 10, false, 0, 0, true, 3)
  assert_eq(rn_node.kind, "node")
  assert_eq(rn_node.to, 4)
  let rn_none = doc_plan_remote_change_deco(100, 4000, "#fff", false, 1, true, true, 1, false, 0, 10, false, 0, 0, false, 0)
  assert_eq(rn_none.kind, "none")
  let ri = doc_plan_remote_change_deco(100, 4000, "#fff", false, 1, false, true, 1, true, 5, 10, false, 0, 0, false, 0)
  assert_eq(ri.kind, "inline")
  let ri_none = doc_plan_remote_change_deco(100, 4000, "#fff", false, 1, false, true, 5, true, 2, 10, false, 0, 0, false, 0)
  assert_eq(ri_none.kind, "none")

  let exp = doc_plan_remote_change_expiry([1000, 3500, 5000], 4000)
  assert_eq(exp.keep_indices.length(), 2)
  assert_eq(exp.has_next_expiry, true)
  assert_eq(exp.next_expiry_delay_ms, 520)
  let exp_empty = doc_plan_remote_change_expiry([5000], 4000)
  assert_eq(exp_empty.has_next_expiry, false)

  assert_eq(doc_plan_shared_yjs_cursor_apply(true, false, false), "rebuild")
  assert_eq(doc_plan_shared_yjs_cursor_apply(false, false, true), "map")
  assert_eq(doc_plan_shared_yjs_cursor_apply(false, false, false), "keep")

  assert_eq(doc_compute_cursor_doc_coords(0.0, 0.0, 1.0, 2.0, false, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0).valid, false)
  let cs = doc_compute_cursor_doc_coords(10.0, 20.0, 100.0, 200.0, true, 10.0, 20.0, 5.0, 15.0, 0.0, 0.0)
  assert_eq(cs.valid, true)
  assert_eq(cs.doc_x, 95.0)
  assert_eq(cs.doc_y, 195.0)
  let cw = doc_compute_cursor_doc_coords(10.0, 20.0, 100.0, 200.0, false, 0.0, 0.0, 0.0, 0.0, 5.0, 10.0)
  assert_eq(cw.doc_x, 105.0)
  assert_eq(cw.doc_y, 210.0)

  assert_eq(doc_plan_bullet_list_update(false, true, true, false, false, true, true, "k1", "k2", true).accept, false)
  let bu = doc_plan_bullet_list_update(true, true, true, false, false, true, true, "k1", "k2", true)
  assert_eq(bu.accept, true)
  assert_eq(bu.migrate_fold_key, true)
}
