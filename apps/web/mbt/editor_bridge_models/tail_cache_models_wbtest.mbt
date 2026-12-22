///|
test "tail_cache_models startup boot, render1, pre-auth reset, max sequence, preload sort" {
  let cats : FixedArray[String] = ["c1", "c2"]
  assert_eq(tail_plan_sync_startup_boot(true, true, "messages", "u1", "c1", cats, "c2").should_run, false)
  let sb1 = tail_plan_sync_startup_boot(false, true, "messages", "u1", "c1", cats, "c2")
  assert_eq(sb1.should_run, true)
  assert_eq(sb1.boot_target_id, "c1")
  let sb2 = tail_plan_sync_startup_boot(false, true, "messages", "u1", "missing", cats, "c2")
  assert_eq(sb2.should_run, true)
  assert_eq(sb2.boot_target_id, "c2")
  let sb3 = tail_plan_sync_startup_boot(false, true, "messages", "u1", "", cats, "missing")
  assert_eq(sb3.should_run, false)

  assert_eq(tail_plan_render1_boot(true, true, "u1", "c1", "", "", "", false).should_check, false)
  assert_eq(tail_plan_render1_boot(false, true, "u1", "", "", "", "", false).should_check, false)
  assert_eq(tail_plan_render1_boot(false, true, "u1", "c1", "", "", "u1:c1", false).should_check, false)
  let r1 = tail_plan_render1_boot(false, true, "u1", "", "c2", "c3", "", false)
  assert_eq(r1.should_check, true)
  assert_eq(r1.boot_key, "u1:c2")
  let r1b = tail_plan_render1_boot(false, true, "u1", "", "", "c3", "", false)
  assert_eq(r1b.boot_target_id, "c3")

  let pr = tail_plan_pre_auth_reset(true, "u1", "u2", "u1")
  assert_eq(pr.clear_store_before_close, true)
  assert_eq(pr.close_page_store, true)
  assert_eq(pr.clear_cached_catalog, true)
  let pr2 = tail_plan_pre_auth_reset(false, "", "", "")
  assert_eq(pr2.clear_cached_catalog, false)

  assert_eq(tail_compute_max_sequence([0, 5, 3, 12, 7]), 12)

  assert_eq(tail_select_snapshot_preload_indices(["c1"], [1.0], [false], "c1", 6).length(), 0)
  let sorted = tail_select_snapshot_preload_indices(
    ["c1", "c2", "c3", "c4"],
    [100.0, 300.0, 200.0, 50.0],
    [true, true, true, true],
    "c4",
    3,
  )
  assert_eq(sorted.length(), 3)
  assert_eq(sorted[0], 3) // selected first
  assert_eq(sorted[1], 1) // 300.0
  assert_eq(sorted[2], 2) // 200.0
}

///|
test "tail_cache_models broadcast, outgoing lattice, stamps, commit guard, post-hydration, eviction" {
  assert_eq(tail_should_apply_peer_snapshot_messages(false, 0, false, 0, 0), false)
  assert_eq(tail_should_apply_peer_snapshot_messages(true, 5, true, 4, 2), false)
  assert_eq(tail_should_apply_peer_snapshot_messages(true, 5, true, 5, 2), true)
  assert_eq(tail_should_apply_peer_snapshot_messages(false, 0, false, 0, 2), true)

  let filtered = tail_filter_new_peer_outgoing_indices(
    ["u1", "u2", "u1", "u1", "u1"],
    ["m1", "m2", "m3", "m4", "m5"],
    "u1",
    ["m3"],
    ["m4"],
  )
  assert_eq(filtered.length(), 2)
  assert_eq(filtered[0], 0)
  assert_eq(filtered[1], 4)

  // Outgoing lattice D3-F12
  let app = tail_plan_outgoing_upsert_merge(["m1"], ["pending"], [""], [false], "m2", "pending", "")
  assert_eq(app.mode, "append")
  let rep_keep = tail_plan_outgoing_upsert_merge(["m1"], ["failed"], ["net err"], [true], "m1", "pending", "")
  assert_eq(rep_keep.mode, "replace")
  assert_eq(rep_keep.merged_status, "failed")
  assert_eq(rep_keep.merged_error, "net err")
  assert_eq(rep_keep.keep_existing_attachments, true)
  let rep_up = tail_plan_outgoing_upsert_merge(["m1"], ["unconfirmed"], ["old"], [false], "m1", "failed", "new err")
  assert_eq(rep_up.merged_status, "failed")
  assert_eq(rep_up.merged_error, "new err")
  let rep_fallback = tail_plan_outgoing_upsert_merge(["m1"], ["pending"], ["old"], [false], "m1", "unconfirmed", "")
  assert_eq(rep_fallback.merged_error, "old")

  let inv = tail_plan_stale_stamp_invalidations(
    ["c1", "c2", "c3"],
    [1, 2, 3],
    [true, true, false],
    [true, true, false],
    [1, 5, 0],
  )
  assert_eq(inv.length(), 1)
  assert_eq(inv[0], "c2")

  let cg_no = tail_plan_commit_hydrated_guard(true, false, "u1", "u1", true, true, 1, 1, true, 10, 10)
  assert_eq(cg_no.can_commit, false)
  let cg_ok = tail_plan_commit_hydrated_guard(true, true, "u1", "u1", true, false, 0, 5, false, 0, 12)
  assert_eq(cg_ok.can_commit, true)
  assert_eq(cg_ok.should_hydrate_bundle, false)
  assert_eq(cg_ok.catalog_revision, 5)
  assert_eq(cg_ok.catalog_head_seq, 12)
  let cg_ok2 = tail_plan_commit_hydrated_guard(false, false, "u1", "u1", true, true, 5, 5, true, 20, 12)
  assert_eq(cg_ok2.should_hydrate_bundle, true)
  assert_eq(cg_ok2.catalog_head_seq, 20)

  let ui_no = tail_plan_post_hydration_ui(false, "c1", "c1", false, 5)
  assert_eq(ui_no.bump_tick, false)
  let ui_yes = tail_plan_post_hydration_ui(true, "c1", "c1", false, 5)
  assert_eq(ui_yes.clear_loading, true)
  assert_eq(ui_yes.bump_tick, true)

  assert_eq(tail_plan_evict_cached_channel("", "", [], []).valid, false)
  let ev1 = tail_plan_evict_cached_channel("c1", "s-exp", ["c1"], ["s1"])
  assert_eq(ev1.resolved_space_id, "s-exp")
  let ev2 = tail_plan_evict_cached_channel("c1", "", ["c1"], ["s1"])
  assert_eq(ev2.found_in_cache, true)
  assert_eq(ev2.resolved_space_id, "s1")
  let ev3 = tail_plan_evict_cached_channel("c9", "", ["c1"], ["s1"])
  assert_eq(ev3.found_in_cache, false)
  assert_eq(ev3.resolved_space_id, "")

  assert_eq(tail_plan_catalog_sync_action(2, true, false, 0, 0), "put_authoritative")
  assert_eq(tail_plan_catalog_sync_action(0, false, true, 2, 0), "merge_space")
  assert_eq(tail_plan_catalog_sync_action(0, false, false, 0, 3), "set_cached")
  assert_eq(tail_plan_catalog_sync_action(0, false, false, 0, 0), "noop")

  assert_eq(tail_plan_candidate_admission_action("closed", false, false), "skip_closed")
  assert_eq(tail_plan_candidate_admission_action("purge", false, false), "purge")
  assert_eq(tail_plan_candidate_admission_action("admit", true, false), "skip_non_provisional")
  assert_eq(tail_plan_candidate_admission_action("admit", true, true), "commit")

  assert_eq(tail_has_page_bundle_refs(true, 1, 0), true)
  assert_eq(tail_has_page_bundle_refs(false, 1, 0), false)
}
