///|
test "page_document_control conversation pages, windows, prefetch, search, norn" {
  let cp = plan_conversation_pages(
    ["p1", "p2", "p3"],
    ["p1", "p2", "p1", "p3", "hidden"],
    ["read", "edit", "read", "read", "edit"],
    2,
  )
  assert_eq(cp.page_ids.length(), 2)
  assert_eq(cp.page_ids[0], "p2")
  assert_eq(cp.page_ids[1], "p1")
  assert_eq(cp.read_only_page_ids.length(), 1)
  assert_eq(cp.read_only_page_ids[0], "p1")
  assert_eq(plan_conversation_pages(["p1"], ["p1", "p2"], ["read"], 10).page_ids.length(), 1)

  assert_eq(check_bracketed_edit_window_match(1.0, ["a"], 1.0, ["a"]), true)
  assert_eq(check_bracketed_edit_window_match(1.0, ["a"], 2.0, ["a"]), false)
  assert_eq(check_bracketed_edit_window_match(1.0, ["a"], 1.0, ["b"]), false)

  let pf1 = plan_open_bundle_prefetch(["p1", "p2"], ["p1"], ["p1", "p2", "p1"], 2)
  assert_eq(pf1.use_prefetched, false)
  let pf2 = plan_open_bundle_prefetch(["p1"], ["p1"], ["p1", "p2", "p1"], 1)
  assert_eq(pf2.use_prefetched, false)
  let pf3 = plan_open_bundle_prefetch(["p1"], ["p1"], ["p1", "p1"], 1)
  assert_eq(pf3.use_prefetched, true)
  assert_eq(pf3.kept_indices.length(), 1)

  assert_eq(validate_human_read_actor("u1", None, None, true).error_code, Some("space_not_found"))
  assert_eq(validate_human_read_actor("u1", None, Some("member"), false).error_code, Some("channel_not_found"))
  assert_eq(validate_human_read_actor("u1", Some("Alice"), Some("member"), true).label, "Alice")
  assert_eq(validate_human_read_actor("u1", None, Some("member"), true).label, "u1")

  assert_eq(decide_page_access_query("agent", true, true).use_write_tx, true)
  assert_eq(decide_page_access_query("user", false, false).required_permission, "read")
  assert_eq(validate_page_search_query("  "), None)
  assert_eq(validate_page_search_query(" hello "), Some("hello"))

  let merged_s = merge_search_candidates_json(
    "[{\"page_id\":\"a\",\"phrase\":false,\"updatedAt\":300},{\"page_id\":\"b\",\"phrase\":true,\"updatedAt\":100},1]",
    "[{\"page_id\":\"c\",\"phrase\":true,\"updatedAt\":200},{\"page_id\":\"d\",\"phrase\":false,\"updatedAt\":100}]",
    3,
  )
  assert_eq(str_contains(merged_s, "\"page_id\":\"c\""), true)

  let norn = filter_norn_tagged_block_bodies_json(
    "[{\"page_id\":\"z\",\"body\":\"norn lib\"},1]",
    "[{\"page_id\":\"a\",\"body\":\"norn lib here\"},{\"page_id\":\"b\",\"body\":\"other\"},1]",
    "lib",
  )
  assert_eq(str_contains(norn, "\"page_id\":\"a\""), true)
  assert_eq(str_contains(norn, "\"page_id\":\"b\""), false)
}

///|
test "page_document_control create, commit, storage, promote, blame, update, publish" {
  assert_eq(validate_page_create_access("bad", false, "owner", 0).ok, false)
  assert_eq(validate_page_create_access("open", false, "member", 1).error_code, Some("page_root_admin_only"))
  assert_eq(validate_page_create_access("restricted", true, "member", 2).ok, true)

  let many : Array[String] = []
  for i = 0; i < 65; i = i + 1 {
    many.push("c" + i.to_string())
  }
  assert_eq(plan_commit_edit(fixed_from_array(many), [], 1.0, 1.0, "edit", false, false).ok, false)
  assert_eq(plan_commit_edit([], [], 0.0, 1.0, "edit", false, false).ok, false)
  assert_eq(plan_commit_edit([], [], 1.0, 2.0, "edit", false, false).error_code, Some("page_revision_conflict"))
  let cp_ok = plan_commit_edit(["c1", "c1"], ["b1", "b2"], 1.0, 2.0, "edit", true, true)
  assert_eq(cp_ok.ok, true)
  assert_eq(cp_ok.is_suggestion, true)
  let many_b : Array[String] = []
  for i = 0; i < 55; i = i + 1 {
    many_b.push("b" + i.to_string())
  }
  assert_eq(plan_commit_edit([], fixed_from_array(many_b), 2.0, 2.0, "edit", false, false).blocks.length(), 50)

  assert_eq(plan_commit_storage_mode(true, true, "legacy", true, "", true, "", false).action, "suggestion")
  assert_eq(plan_commit_storage_mode(false, false, "blocks", true, "", true, "", false).action, "legacy")
  assert_eq(plan_commit_storage_mode(false, true, "legacy", true, "", true, "", false).action, "upgrade_and_diff")
  assert_eq(plan_commit_storage_mode(false, true, "legacy", false, "hfail", true, "", false).fallback_reason, Some("head:hfail"))
  assert_eq(plan_commit_storage_mode(false, true, "legacy", true, "", false, "nfail", false).fallback_reason, Some("next:nfail"))
  assert_eq(plan_commit_storage_mode(false, true, "blocks", true, "", true, "", true).action, "diff_blocks")
  assert_eq(plan_commit_storage_mode(false, true, "blocks", true, "", false, "bfail", true).fallback_reason, Some("bfail"))

  let t1 = plan_commit_edit_trail_entries_json("s", "p", ["c1"], ["b1"], "user", "u1", "Al", 2.0, 1.0, "now")
  assert_eq(str_contains(t1, "\"scope\":\"section\""), true)
  let t2 = plan_commit_edit_trail_entries_json("s", "p", ["c1"], [], "user", "u1", "Al", 2.0, 1.0, "now")
  assert_eq(str_contains(t2, "\"scope\":\"full\""), true)

  assert_eq(plan_promote_revision(true, true, true, "edit", "legacy").error_code, Some("page_suggest_only"))
  assert_eq(plan_promote_revision(false, false, false, "", "legacy").error_code, Some("page_revision_not_found"))
  assert_eq(plan_promote_revision(false, false, true, "purge", "legacy").error_code, Some("page_revision_not_found"))
  assert_eq(plan_promote_revision(false, false, true, "suggestion", "blocks").kind, "accepted")
  assert_eq(plan_promote_revision(false, false, true, "edit", "blocks").assemble_blocks, true)

  let bnames = collect_blame_named_revisions([10.0, 2.0, 5.0, 2.0, 3.0, 4.0])
  assert_eq(bnames.length(), 2)
  let bcids = collect_blame_conversation_ids("[[\"c1\",\"c2\",1],[\"c2\",\"c3\"],1]", 2)
  assert_eq(bcids.length(), 2)
  assert_eq(bcids[0], "c2")
  assert_eq(bcids[1], "c3")

  assert_eq(validate_page_update_input(true, true, false, false, false, false, 0, "owner", "open").ok, false)
  assert_eq(validate_page_update_input(false, false, true, true, false, false, 0, "member", "open").error_code, Some("page_root_admin_only"))
  assert_eq(validate_page_update_input(false, false, false, false, true, false, 0, "member", "open").error_code, Some("page_access_admin_only"))
  assert_eq(validate_page_update_input(false, false, false, false, true, false, 0, "admin", "bad").ok, false)
  assert_eq(validate_page_update_input(false, false, false, false, false, true, 501, "owner", "open").ok, false)
  assert_eq(validate_page_update_input(false, true, true, false, true, true, 2, "owner", "restricted").ok, true)

  assert_eq(check_page_move_cycle(["p1", "p2"], "p2", 10).error_code, Some("page_move_cycle"))
  assert_eq(check_page_move_cycle(["a", "b", "c"], "z", 2).error_code, Some("page_tree_too_deep"))
  assert_eq(check_page_move_cycle(["a"], "z", 2).ok, true)

  assert_eq(plan_page_publish_transition(404, false, false, false, false, false, false, false, false, false).error_code, Some("page_not_found"))
  assert_eq(plan_page_publish_transition(409, true, false, false, false, true, true, false, false, false).error_code, Some("page_not_publishable"))
  assert_eq(plan_page_publish_transition(200, true, false, false, false, true, false, true, true, false).error_code, Some("page_history_requires_publication"))
  let pub1 = plan_page_publish_transition(200, true, false, false, false, true, true, false, false, false)
  assert_eq(pub1.lock_initial_slug, true)
  assert_eq(pub1.write_slug, true)
  let pub2 = plan_page_publish_transition(200, true, true, true, true, false, false, false, false, false)
  assert_eq(pub2.next_published, true)
  assert_eq(pub2.next_public_history, true)
  let pub3 = plan_page_publish_transition(200, true, true, true, true, true, true, true, false, true)
  assert_eq(pub3.next_public_history, false)
  let pub4 = plan_page_publish_transition(200, true, true, true, true, true, false, false, false, false)
  assert_eq(pub4.next_public_history, false)
}
