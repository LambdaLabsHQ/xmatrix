///| Comprehensive whitebox tests for util, channel_open_bundle_cache,
/// timeline_reading_anchor, timeline_view_model, flow_inline_embeds_model,
/// and agent_trace_on_demand.

///|
test "util helpers cover all branches" {
  assert_eq(trim_str("  hello\t\n "), "hello")
  assert_eq(trim_str("plain"), "plain")
  assert_eq(trim_str("   "), "")
  assert_eq(ascii_lower("Hello-WORLD_123"), "hello-world_123")
  assert_eq(ascii_lower("already_lower"), "already_lower")
  assert_true(is_safe_int_double(0.0))
  assert_true(is_safe_int_double(42.0))
  assert_false(is_safe_int_double(1.5))
  assert_false(is_safe_int_double(0.0 / 0.0))
  assert_false(is_safe_int_double(1.0 / 0.0))
  assert_eq(parse_positive_int_str("42"), 42)
  assert_eq(parse_positive_int_str("0"), -1)
  assert_eq(parse_positive_int_str(""), -1)
  assert_eq(parse_positive_int_str("12a"), -1)
  assert_eq(parse_positive_int_str("1234567890"), -1)
  assert_eq(str_cmp_code_units("a", "b"), -1)
  assert_eq(str_cmp_code_units("b", "a"), 1)
  assert_eq(str_cmp_code_units("a", "ab"), -1)
  assert_eq(str_cmp_code_units("ab", "a"), 1)
  assert_eq(str_cmp_code_units("ab", "ab"), 0)
  assert_eq(int64_to_base36(0L), "0")
  assert_eq(int64_to_base36(35L), "z")
  assert_eq(int64_to_base36(36L), "10")
  assert_eq(collapse_whitespace("  a \t\n  b   c  "), "a b c")
  assert_eq(collapse_whitespace("   "), "")
}

///|
test "channel_open_bundle_cache opening frame, sidecars, and key parsing" {
  let v1 = cobc_advance_opening_frame_visit(
    None, 0, false, false, 0.0, false, 0.0, Some("c1"), true, true, 10.0, true, 2.0,
  )
  assert_true(v1.changed)
  assert_eq(v1.visitId, 1)
  assert_eq(v1.channelId, Some("c1"))
  assert_true(v1.wasProvisional)
  let v2 = cobc_advance_opening_frame_visit(
    Some("c1"), 1, true, true, 10.0, true, 2.0, Some("c1"), false, true, 12.0, true, 3.0,
  )
  assert_true(v2.changed)
  assert_eq(v2.visitId, 1)
  assert_false(v2.wasProvisional)
  let v3 = cobc_advance_opening_frame_visit(
    Some("c1"), 1, false, true, 12.0, true, 3.0, Some("c1"), false, true, 15.0, true, 4.0,
  )
  assert_false(v3.changed)
  let v4 = cobc_advance_opening_frame_visit(
    Some("c1"), 1, false, false, 0.0, false, 0.0, Some("c1"), false, false, 0.0, true, 5.0,
  )
  assert_true(v4.changed)

  assert_eq(cobc_bundled_page_edits_ttl_ms(true, 300000.0, 60000.0), 300000.0)
  assert_eq(cobc_bundled_page_edits_ttl_ms(false, 300000.0, 60000.0), 60000.0)
  assert_true(cobc_can_apply_sidecars(false, 0.0, false, 0.0))
  assert_false(cobc_can_apply_sidecars(true, 5.0, false, 0.0))
  assert_false(cobc_can_apply_sidecars(true, 5.0, true, 4.0))
  assert_true(cobc_can_apply_sidecars(true, 5.0, true, 5.0))
  assert_true(cobc_should_record_sidecar_revision(false, 0.0, 5.0))
  assert_false(cobc_should_record_sidecar_revision(true, 5.0, 5.0))
  assert_true(cobc_should_record_sidecar_revision(true, 4.0, 5.0))

  assert_true(cobc_normalize_content_revision(true, 0.0).valid)
  assert_false(cobc_normalize_content_revision(true, -1.0).valid)
  assert_false(cobc_normalize_content_revision(false, 5.0).valid)

  let pk1 = cobc_parse_page_revision_key("p1:7", "p1", 3.0)
  assert_true(pk1.valid)
  assert_eq(pk1.pageId, "p1")
  assert_eq(pk1.revision, 7.0)
  let pk2 = cobc_parse_page_revision_key("p1", "p1", 3.0)
  assert_true(pk2.valid)
  assert_eq(pk2.revision, 3.0)
  let pk3 = cobc_parse_page_revision_key("p1:7", "p2", 3.0)
  assert_false(pk3.valid)
  let pk4 = cobc_parse_page_revision_key("p1:bad", "p1", 0.0)
  assert_false(pk4.valid)
}

///|
test "channel_open_bundle_cache merge, sidecar plans, and disk refs" {
  let merged = cobc_merge_keyed_order(["a", "b", "a"], ["b", "c", "c"])
  assert_eq(merged.length(), 3)
  assert_eq(merged[0].fromNext, false)
  assert_eq(merged[0].index, 2)
  assert_eq(merged[1].fromNext, true)
  assert_eq(merged[1].index, 0)
  assert_eq(merged[2].fromNext, true)
  assert_eq(merged[2].index, 2)

  let uniq = cobc_merge_unique_strings(["a", "b", "a"], ["b", "c"])
  assert_eq(uniq.length(), 3)

  let lp1 = cobc_plan_bundled_launches_update(
    1000.0, 60000.0, true, 500.0, true, 2.0, ["m1"], true, 2.0, ["m2"],
  )
  assert_true(lp1.canMergeExisting)
  assert_eq(lp1.mergedSourceIds.length(), 2)
  let lp2 = cobc_plan_bundled_launches_update(
    1000.0, 60000.0, true, 500.0, true, 2.0, ["m1"], true, 3.0, ["m2"],
  )
  assert_false(lp2.canMergeExisting)
  assert_eq(lp2.mergedSourceIds.length(), 1)

  let sp1 = cobc_plan_bundled_page_edits_seed(
    1000.0, 60000.0, 300000.0, true, 500.0, true, 5.0, ["m1"], false, 0.0, ["m2"],
  )
  assert_false(sp1.accept)
  let sp2 = cobc_plan_bundled_page_edits_seed(
    1000.0, 60000.0, 300000.0, true, 500.0, true, 5.0, ["m1"], true, 4.0, ["m2"],
  )
  assert_false(sp2.accept)
  let sp3 = cobc_plan_bundled_page_edits_seed(
    1000.0, 60000.0, 300000.0, true, 500.0, true, 5.0, ["m1"], true, 5.0, ["m2"],
  )
  assert_true(sp3.accept)
  assert_true(sp3.canMergeExisting)
  assert_eq(sp3.mergedMessageIds.length(), 2)
  let sp4 = cobc_plan_bundled_page_edits_seed(
    1000.0, 60000.0, 300000.0, true, 500.0, true, 5.0, ["m1"], true, 6.0, ["m2"],
  )
  assert_true(sp4.accept)
  assert_false(sp4.canMergeExisting)

  let qa1 = cobc_plan_page_edits_query_action(["rev:5", "m1", "m2"], true, 5.0, ["m1", "m2"])
  assert_eq(qa1.action, "update")
  assert_eq(qa1.requestedIds.length(), 2)
  let qa2 = cobc_plan_page_edits_query_action(["rev:4", "m1"], true, 5.0, ["m1"])
  assert_eq(qa2.action, "skip")
  let qa3 = cobc_plan_page_edits_query_action(["rev:5"], true, 5.0, ["m1"])
  assert_eq(qa3.action, "remove")
  let qa4 = cobc_plan_page_edits_query_action(["m1", "m3"], false, 0.0, ["m1"])
  assert_eq(qa4.action, "remove")

  assert_true(cobc_can_read_bundled_launches(1000.0, 60000.0, 500.0, ["m1", "m2"], ["m1"]))
  assert_false(cobc_can_read_bundled_launches(1000.0, 60000.0, 500.0, ["m1"], ["m2"]))
  assert_false(cobc_can_read_bundled_launches(70000.0, 60000.0, 500.0, ["m1"], ["m1"]))

  let r1 = cobc_plan_read_bundled_page_edits(
    1000.0, 60000.0, 300000.0, 500.0, true, 5.0, ["m1", "m2"], ["m1", "m2"], ["m2"], true, 5.0,
  )
  assert_true(r1.hit)
  assert_eq(r1.matchingEditIndices.length(), 1)
  assert_eq(r1.matchingEditIndices[0], 1)
  assert_false(
    cobc_plan_read_bundled_page_edits(
      1000.0, 60000.0, 300000.0, 500.0, true, 5.0, ["m1"], ["m1"], [], true, 5.0,
    ).hit,
  )
  assert_false(
    cobc_plan_read_bundled_page_edits(
      1000.0, 60000.0, 300000.0, 500.0, true, 4.0, ["m1"], ["m1"], ["m1"], true, 5.0,
    ).hit,
  )
  assert_false(
    cobc_plan_read_bundled_page_edits(
      1000.0, 60000.0, 300000.0, 500.0, true, 4.0, ["m1"], ["m1"], ["m1"], false, 0.0,
    ).hit,
  )
  assert_false(
    cobc_plan_read_bundled_page_edits(
      100.0, 60000.0, 300000.0, 500.0, false, 0.0, ["m1"], ["m1"], ["m1"], false, 0.0,
    ).hit,
  )
  assert_false(
    cobc_plan_read_bundled_page_edits(
      1000.0, 60000.0, 300000.0, 500.0, false, 0.0, ["m1"], ["m1"], ["m2"], false, 0.0,
    ).hit,
  )

  let pref = cobc_plan_prefetch_edit_snapshots(["p1", "p1", "p2", "p3"], [1, 1, 2, 3], ["p2:2"], 2)
  assert_eq(pref.length(), 2)
  assert_eq(pref[0].pageId, "p1")
  assert_eq(pref[1].pageId, "p3")

  let miss = cobc_plan_missing_embed_page_ids(["p1", "p1", "p2", "p3"], ["p2"], 2)
  assert_eq(miss.length(), 2)
  assert_eq(miss[0], "p1")
  assert_eq(miss[1], "p3")

  let refs = cobc_plan_persisted_bundle_refs(
    ["p1"], [true], ["p2"], [true], ["p3"], ["p3", "", "p3"], [2, 1, 2], ["p4"], [true], 2,
  )
  assert_eq(refs.summaryPageIds.length(), 4)
  assert_eq(refs.docPageIds.length(), 4)
  assert_eq(refs.revRefs.length(), 1)

  let adm = cobc_plan_disk_open_bundle_admission(
    true, true, true, true, true, true, true, true, true, true, true, true,
  )
  assert_true(adm.admitAny)
  assert_true(adm.includePageDocuments)
  let adm0 = cobc_plan_disk_open_bundle_admission(
    false, false, false, false, true, true, true, true, true, true, true, true,
  )
  assert_false(adm0.admitAny)
}

///|
test "timeline_reading_anchor selection, clamp, correction, settle, and input" {
  let foc = tra_select_anchor_candidate(100.0, 500.0, 200.0, true, "m0", 120.0, 180.0, [])
  assert_eq(foc.unwrap().rowId, "m0")

  let rows : FixedArray[MbtAnchorRowCandidate] = [
    { rowId: "above", contentTop: 10.0, contentBottom: 80.0, rowTop: 10.0 },
    { rowId: "clip", contentTop: 80.0, contentBottom: 200.0, rowTop: 75.0 },
    { rowId: "vis", contentTop: 210.0, contentBottom: 260.0, rowTop: 205.0 },
    { rowId: "bak", contentTop: 270.0, contentBottom: 320.0, rowTop: 265.0 },
  ]
  let s1 = tra_select_anchor_candidate(100.0, 500.0, 50.0, false, "", 0.0, 0.0, rows).unwrap()
  assert_eq(s1.rowId, "vis")
  assert_true(s1.hasBackup)
  assert_eq(s1.backupRowId, "bak")

  let tall : FixedArray[MbtAnchorRowCandidate] = [
    { rowId: "tall", contentTop: 50.0, contentBottom: 600.0, rowTop: 40.0 },
    { rowId: "below", contentTop: 610.0, contentBottom: 650.0, rowTop: 610.0 },
  ]
  let s2 = tra_select_anchor_candidate(100.0, 500.0, 50.0, false, "", 0.0, 0.0, tall).unwrap()
  assert_eq(s2.rowId, "tall")
  assert_eq(s2.offset, -60.0)
  assert_true(tra_select_anchor_candidate(100.0, 500.0, 0.0, false, "", 0.0, 0.0, []) is None)

  let d1 = tra_compute_scroll_delta_outcome(-100.0, 10.0, 0.0, 1000.0, 500.0)
  assert_true(d1.clamped)
  assert_true(d1.hitBound)
  let d2 = tra_compute_scroll_delta_outcome(50.0, 480.0, 500.0, 1000.0, 500.0)
  assert_true(d2.hitBound)
  let d3 = tra_compute_scroll_delta_outcome(10.0, 0.0, 10.0, 0.0, 0.0)
  assert_false(d3.hitBound)

  let c1 = tra_credit_browser_bottom_clamp(400.0, 900.0, 500.0, 450.0, 550.0, -50.0, -60.0, true, false)
  assert_true(c1.credited)
  assert_eq(c1.nextLayoutDelta, -10.0)
  let c2 = tra_credit_browser_bottom_clamp(100.0, 900.0, 500.0, 100.0, 200.0, 0.0, -10.0, false, false)
  assert_false(c2.credited)

  let lc = tra_plan_layout_correction_state(20.0, 20.0, false, false, true, false, 120.0, 300.0)
  assert_true(lc.nextPrependCorrected)
  assert_true(lc.advanceByApplied)
  assert_eq(lc.nextHeldViewportDocTop, 320.0)

  let hs1 = tra_compute_header_shift(300.0, 100.0, 220.0)
  assert_true(hs1.shouldApply)
  assert_eq(hs1.viewportShift, 20.0)
  assert_false(tra_compute_header_shift(300.0, 100.0, 200.1).shouldApply)

  assert_eq(tra_compute_idle_recapture_delay(100.0, 400.0, true, false, 200.0), 200)
  assert_eq(tra_compute_idle_recapture_delay(100.0, 400.0, false, false, 200.0), 302)
  assert_eq(tra_compute_idle_recapture_delay(500.0, 400.0, false, false, 200.0), 200)

  assert_eq(tra_plan_settle_tick(1000.0, 100.0, 100.0, 10000.0, 750.0, true, 12.0, false, false).action, "reconcile_and_reschedule")
  assert_eq(tra_plan_settle_tick(500.0, 100.0, 100.0, 10000.0, 750.0, false, 0.0, false, false).action, "reschedule")
  assert_eq(tra_plan_settle_tick(1000.0, 100.0, 100.0, 10000.0, 750.0, false, 0.0, false, true).action, "paint_then_reschedule")
  assert_eq(tra_plan_settle_tick(1000.0, 100.0, 100.0, 10000.0, 750.0, false, 0.0, false, false).action, "release")

  assert_true(tra_plan_user_input("pointermove", 0, 100.0, false, false, 0.0, false, false, 200.0).ignore)
  let ui1 = tra_plan_user_input("pointerdown", 1, 100.0, false, false, 0.0, true, true, 200.0)
  assert_true(ui1.nextPointerHeld)
  assert_true(ui1.shouldReleasePrepend)
  let ui2 = tra_plan_user_input("touchstart", 1, 100.0, false, false, 0.0, false, true, 200.0)
  assert_true(ui2.nextTouchHeld)
  assert_true(ui2.markPrependInput)

  assert_true(tra_plan_hold_layout_delta(100.0, 210.0, 300.0).shouldApply)
  assert_false(tra_plan_hold_layout_delta(100.0, 200.1, 300.0).shouldApply)
}

///|
test "timeline_view_model hash, scopes, firstItemIndex, keys, height, high-water" {
  assert_eq(tvm_compact_invocation_body_key("short"), "short")
  let long_body = "01234567890123456789012345678901234567890123456789abcdef"
  let key = tvm_compact_invocation_body_key(long_body)
  assert_true(key.has_prefix("\u{0000}"))

  let ph = tvm_select_invocation_placeholder_ids([
    { id: "m1", hasPrior: false, sameRevision: false, priorRecalled: false, currentRecalled: false, priorSummons: "", currentSummons: "" },
    { id: "m2", hasPrior: true, sameRevision: true, priorRecalled: false, currentRecalled: false, priorSummons: "", currentSummons: "" },
    { id: "m3", hasPrior: true, sameRevision: false, priorRecalled: false, currentRecalled: false, priorSummons: "@a", currentSummons: "@a" },
  ])
  assert_eq(ph.selectedIds.length(), 1)
  assert_eq(ph.sameSummonsIds.length(), 1)

  assert_true(tvm_held_scope_reuse(true, ["a", "b"], ["a"]))
  assert_false(tvm_held_scope_reuse(false, ["a"], ["a"]))
  assert_false(tvm_held_scope_reuse(true, ["a"], []))
  assert_false(tvm_held_scope_reuse(true, ["a"], ["b"]))

  let scope = tvm_select_prioritized_scope_ids(["m1", "m2", "m3", "m4", "m2"], ["m1"], ["m2"], 1, 3)
  assert_eq(scope.length(), 3)
  assert_eq(tvm_select_prioritized_scope_ids([], [], [], 10, 10).length(), 0)

  let vis = tvm_collect_visible_row_scopes(
    [
      { id: "m1", isInvocationSource: true, isEligibleAgent: true, agentMessageId: "m1", parentId: "p1", parentIsInvocationSource: true, isSecondaryFold: false },
      { id: "m2", isInvocationSource: true, isEligibleAgent: false, agentMessageId: "", parentId: "", parentIsInvocationSource: false, isSecondaryFold: true },
    ],
    ["m1", "p1", "m2"],
    2,
  )
  assert_eq(vis.invocationIds.length(), 2)
  assert_eq(vis.agentIds.length(), 1)

  assert_eq(tvm_resolve_next_first_item_index(false, ["a"], [["a"]], ["b"], [["b"]], 999, 1000).nextFirstItemIndex, 1000)
  assert_eq(tvm_resolve_next_first_item_index(true, [], [], ["b"], [["b"]], 999, 1000).prependedCount, 0)
  let exact = tvm_resolve_next_first_item_index(true, ["a", "b"], [["a"], ["b"]], ["x", "y", "a", "b"], [["x"], ["y"], ["a"], ["b"]], 1000, 1000)
  assert_eq(exact.prependedCount, 2)
  assert_eq(exact.nextFirstItemIndex, 998)
  let fallback = tvm_resolve_next_first_item_index(
    true, ["f1", "f2"], [["k1"], ["k2"]], ["p0", "g1", "g2"], [["p0"], ["k1"], ["k2"]], 1000, 1000,
  )
  assert_eq(fallback.prependedCount, 1)
  let mid_gap = tvm_resolve_next_first_item_index(
    true, ["f1", "f2"], [["k1"], ["k2"]], ["f1", "mid", "g2"], [["k1"], ["mid"], ["k2"]], 1000, 1000,
  )
  assert_eq(mid_gap.prependedCount, 0)
  let no_surv = tvm_resolve_next_first_item_index(true, ["a", "b", "c"], [["a"], ["b"], ["c"]], ["x"], [["x"]], 1000, 1000)
  assert_eq(no_surv.prependedCount, 0)

  assert_false(tvm_has_non_tail_row_structure_change(false, ["a"], ["b"]))
  assert_false(tvm_has_non_tail_row_structure_change(true, ["a"], ["a", "b"]))
  assert_true(tvm_has_non_tail_row_structure_change(true, ["a", "b"], ["x", "b"]))

  let keys = tvm_assign_stable_timeline_row_keys(
    [
      { id: "r1", hasConnectorCalls: false, firstCallId: "", lastCallId: "" },
      { id: "g1", hasConnectorCalls: true, firstCallId: "c1", lastCallId: "c2" },
      { id: "r1", hasConnectorCalls: true, firstCallId: "c3", lastCallId: "c4" },
      { id: "r1", hasConnectorCalls: true, firstCallId: "c5", lastCallId: "c4" },
    ],
    ["c1"],
    ["prev-k"],
  )
  assert_eq(keys.rowKeys.length(), 4)
  assert_eq(keys.rowKeys[1].value, "prev-k")
  assert_eq(keys.rowKeys[2].value, "r1:c4")
  assert_eq(keys.rowKeys[3].value, "r1:c4:1")

  assert_eq(tvm_estimate_timeline_row_height(true, false, false, 0, "", 0), 32)
  assert_eq(tvm_estimate_timeline_row_height(false, true, false, 0, "", 0), 26)
  assert_eq(tvm_estimate_timeline_row_height(false, false, true, 0, "", 0), 38)
  assert_eq(tvm_estimate_timeline_row_height(false, false, false, 3, "", 0), 160)
  assert_eq(tvm_estimate_timeline_row_height(false, false, false, 0, "line1\nline2", 1), 232)

  let hw = tvm_compute_exposed_high_water(
    [
      { channelId: "", sequence: 5.0 },
      { channelId: "c1", sequence: 10.0 },
      { channelId: "c1", sequence: 3.0 },
      { channelId: "c1", sequence: 0.0 },
    ],
    "c1",
  )
  assert_eq(hw.length(), 1)
  assert_eq(hw[0].sequence, 10.0)

  assert_eq(tvm_message_anchor_id("m1"), Some("message:m1"))
  assert_eq(tvm_message_anchor_id(""), None)
  assert_eq(tvm_message_copy_text("hi", true, "Alice"), "Alice - hi")
  assert_eq(tvm_message_copy_text("hi", true, "xMatrix"), "hi")
  assert_eq(tvm_reaction_reactors_summary([], [], "u1"), "")
  assert_eq(tvm_reaction_reactors_summary(["u1"], ["Alice"], "u1"), "You")
  assert_eq(tvm_reaction_reactors_summary(["u1", "u2", "u3"], ["A", "B", "C"], "u1"), "You, B and C")
  assert_eq(tvm_attachment_copy_label("a.png", true, false), "Could not copy a.png")
  assert_eq(tvm_attachment_copy_label("a.png", false, true), "Copied a.png")
  assert_eq(tvm_attachment_copy_label("a.png", false, false), "Copy a.png")
}

///|
test "flow_inline_embeds_model parsing, URL normalization, and 2-pass planning" {
  assert_eq(fie_parse_connector_embed_href("xmatrix:connector/GitHub"), Some("github"))
  assert_eq(fie_parse_connector_embed_href("https://x.com"), None)
  assert_eq(fie_parse_connector_embed_href("xmatrix:connector/"), None)
  assert_eq(fie_parse_connector_embed_href("xmatrix:connector/_bad"), None)
  assert_eq(fie_parse_connector_embed_href("xmatrix:connector/bad space"), None)
  assert_eq(fie_parse_connector_embed_code("Connector:appstore_1"), Some("appstore_1"))
  assert_eq(fie_parse_connector_embed_code("other:foo"), None)

  assert_eq(fie_normalize_embed_url("https://Example.COM:443/a/b/?q=1#frag。"), Some("https://example.com/a/b?q=1"))
  assert_eq(fie_normalize_embed_url("http://user@Ex.com:80/?"), Some("http://ex.com/"))
  assert_eq(fie_normalize_embed_url("ftp://example.com/a"), None)
  assert_eq(fie_normalize_embed_url("https://bad host/a"), None)
  assert_eq(fie_normalize_embed_url("https:///a"), None)
  assert_eq(fie_normalize_embed_url("https://user@/a"), None)
  assert_eq(fie_normalize_embed_url("https://:443/a"), None)
  assert_eq(fie_normalize_embed_url("..."), None)

  assert_eq(fie_parse_github_pr_url_key("https://github.com/Org/Repo/pull/42/files"), Some("pr:org/repo#42"))
  assert_eq(fie_parse_github_pr_url_key("https://github.com/Org/Repo/pull/0"), None)
  assert_eq(fie_parse_github_pr_url_key("https://github.com/Org/Repo/pull/42x"), None)
  assert_eq(fie_parse_github_pr_url_key("https://github.com/Org/Repo/pull/42)"), None)
  assert_eq(fie_parse_github_pr_url_key("https://github.com//pull/1"), None)
  assert_eq(fie_parse_github_pr_url_key("https://github.com/Org//pull/1"), None)
  assert_eq(fie_parse_github_pr_url_key("https://github.com/Org/Repo/pull/"), None)
  assert_eq(fie_parse_github_pr_url_key("not-a-url"), None)
  assert_eq(fie_parse_github_run_url_key("https://github.com/Org/Repo/actions/runs/99?a=1"), Some("run:99"))
  assert_eq(fie_parse_github_run_url_key("https://github.com/Org/Repo/actions/runs/99)"), None)
  assert_eq(fie_parse_github_run_url_key("https://example.com/actions/runs/99"), None)
  assert_eq(fie_parse_github_run_message_id("app:github:run:12345:abc"), Some("run:12345"))
  assert_eq(fie_parse_github_run_message_id("app:github:run:0:abc"), None)
  assert_eq(fie_parse_github_run_message_id("app:github:run:"), None)
  assert_eq(fie_parse_github_run_message_id("app:github:run:123"), None)
  assert_eq(fie_parse_github_run_message_id("other"), None)

  let ext = fie_extract_text_embed_refs(
    "See https://github.com/Org/Repo/pull/7 and https://github.com/Org/Repo/actions/runs/88 [c](xmatrix:connector/linear) `connector:stripe`",
    true,
  )
  assert_eq(ext.githubKeys.length(), 2)
  assert_eq(ext.connectorProviders.length(), 2)
  assert_eq(ext.urls.length(), 2)
  assert_eq(fie_collapse_plain_text(" a\n  b "), "a b")

  let paras : FixedArray[MbtParagraphEmbedInput] = [
    {
      offset: 0, hasSourceEnd: true, sourceEnd: 30, paraIndex: 0, textStart: 0, textEnd: 30,
      plainText: "",
      memoryKeys: ["p1#b1"], pageIds: ["p1"], githubKeys: ["pr:o/r#1"],
      connectorProviders: ["linear"], urls: [],
    },
    {
      offset: 32, hasSourceEnd: true, sourceEnd: 70, paraIndex: 1, textStart: 32, textEnd: 70,
      plainText: "First paragraph with unique excerpt text",
      memoryKeys: [], pageIds: [], githubKeys: ["pr:o/r#1"],
      connectorProviders: [], urls: ["https://x.test/r"],
    },
    {
      offset: 75, hasSourceEnd: true, sourceEnd: 110, paraIndex: 2, textStart: 75, textEnd: 110,
      plainText: "Second paragraph with shared excerpt text and only-here-token",
      memoryKeys: [], pageIds: [], githubKeys: [],
      connectorProviders: [], urls: [],
    },
    {
      offset: 115, hasSourceEnd: true, sourceEnd: 150, paraIndex: 3, textStart: 115, textEnd: 150,
      plainText: "Third paragraph with shared excerpt text",
      memoryKeys: [], pageIds: [], githubKeys: [],
      connectorProviders: [], urls: [],
    },
  ]
  let plan = fie_plan_paragraph_embeds(
    paras,
    ["p1#b1", "p2#b2"],
    ["p1", "p2", "p3", "p4", "p5", "p6", "p7"],
    ["m1", "m1", "m1", "m1", "m1", "m1", "m1"],
    [false, true, true, true, true, true, true],
    ["", "m1", "m1", "m1", "m1", "other", "m1"],
    ["", "only-here-token", "shared excerpt text", "shared excerpt text", "", "", ""],
    [false, false, false, true, true, true, false],
    [0.0, 0.0, 0.0, 120.0, 72.0, 10.0, 0.0],
    [["pr:o/r#1"], ["run:9"]],
    [["linear"], ["other"], ["unmatched"]],
    [[], ["https://x.test/r"], []],
  )
  assert_true(plan.slots.length() >= 3)
  assert_eq(plan.unplacedMemoryIndices.length(), 1)
  assert_eq(plan.unplacedGitHubIndices.length(), 1)
  assert_eq(plan.unplacedEditIndices.length(), 2)
  assert_eq(plan.unplacedConnectorIndices.length(), 1)

  // Empty paragraphs edge case
  let empty_plan = fie_plan_paragraph_embeds([], [], ["p1"], ["m1"], [true], ["m1"], ["x"], [true], [0.0], [], [], [])
  assert_eq(empty_plan.unplacedEditIndices.length(), 1)

  // Also test ProseMirror-mode (hasSourceEnd=false) cursor anchor resolution
  let pm_paras : FixedArray[MbtParagraphEmbedInput] = [
    { offset: 0, hasSourceEnd: false, sourceEnd: 0, paraIndex: 0, textStart: 0, textEnd: 10, plainText: "alpha beta", memoryKeys: [], pageIds: [], githubKeys: [], connectorProviders: [], urls: [] },
    { offset: 12, hasSourceEnd: false, sourceEnd: 12, paraIndex: 1, textStart: 12, textEnd: 22, plainText: "gamma delta", memoryKeys: [], pageIds: [], githubKeys: [], connectorProviders: [], urls: [] },
  ]
  let pm_plan = fie_plan_paragraph_embeds(
    pm_paras, [], ["p1", "p2", "p3"], ["m1", "m1", "m1"], [true, true, true], ["m1", "m1", "m1"], ["", "", ""], [true, true, true], [15.0, 99.0, 11.0], [], [], [],
  )
  assert_eq(pm_plan.slots.length(), 2)

  assert_eq(fie_build_slot_key(["p1"], ["p1#b1"], ["pr:o/r#1", ""], ["g1"]), "edit:p1|mem:p1#b1|gh:pr:o/r#1|gh:slip|conn:g1")
}

///|
test "agent_trace_on_demand planning, validation, merging, copy, and watermarks" {
  let d1 = atod_live_sync_delay_ms(false, true, 1000, 0)
  assert_eq(d1.nextFailures, 1)
  assert_eq(d1.delayMs, 2000)
  let d2 = atod_live_sync_delay_ms(false, true, 1000, 10)
  assert_eq(d2.delayMs, 30000)
  let d3 = atod_live_sync_delay_ms(true, false, 1000, 3)
  assert_eq(d3.nextFailures, 0)
  assert_eq(d3.delayMs, 0)
  let d4 = atod_live_sync_delay_ms(false, false, 1000, 0)
  assert_eq(d4.delayMs, 1000)

  assert_true(atod_is_exact_instance_id("inst-1"))
  assert_false(atod_is_exact_instance_id(" inst-1"))
  assert_false(atod_is_exact_instance_id(""))
  assert_true(atod_bounded_reason(false, false, "").valid)
  assert_false(atod_bounded_reason(true, false, "").valid)
  assert_true(atod_bounded_reason(true, true, "ok").hasReason)
  assert_false(atod_bounded_reason(true, true, "   ").valid)

  let req = atod_plan_history_requests(["i1", "i1", " bad ", "i2", "i3"], 2)
  assert_eq(req.instanceIds.length(), 2)
  assert_eq(req.omittedCount, 1)

  assert_eq(atod_validate_bootstrap_config(100.0, 50.0, 1000.0, 4.0, 5000.0), None)
  assert_true(atod_validate_bootstrap_config(0.0, 1.0, 0.0, 1.0, 1000.0) is Some(_))
  assert_true(atod_validate_bootstrap_config(10.0, 20.0, 0.0, 1.0, 1000.0) is Some(_))
  assert_true(atod_validate_bootstrap_config(10.0, 10.0, 0.0, 9.0, 1000.0) is Some(_))
  assert_true(atod_validate_bootstrap_config(10.0, 10.0, 0.0, 1.0, 70000.0) is Some(_))
  assert_true(atod_validate_bootstrap_config(10.0, 10.0, 30000.0, 1.0, 1000.0) is Some(_))

  assert_false(atod_validate_response_envelope("", 10.0, true, "available", true, true, true, true, 0, true, false, false, "").valid)
  assert_false(atod_validate_response_envelope("i1", 0.0, true, "available", true, true, true, true, 0, true, false, false, "").valid)
  assert_false(atod_validate_response_envelope("i1", 10.0, false, "available", true, true, true, true, 0, true, false, false, "").valid)
  assert_false(atod_validate_response_envelope("i1", 10.0, true, "weird", true, true, true, true, 0, true, false, false, "").valid)
  assert_false(atod_validate_response_envelope("i1", 10.0, true, "available", false, true, true, true, 0, true, false, false, "").valid)
  assert_false(atod_validate_response_envelope("i1", 10.0, true, "available", true, true, true, true, 0, false, false, false, "").valid)
  assert_false(atod_validate_response_envelope("i1", 10.0, true, "available", true, true, true, true, 0, true, true, true, "").valid)
  assert_false(atod_validate_response_envelope("i1", 10.0, true, "unavailable", true, true, true, true, 0, true, false, false, "").valid)
  assert_true(atod_validate_response_envelope("i1", 10.0, true, "unavailable", true, false, true, true, 0, true, false, false, "").valid)
  assert_false(atod_validate_response_envelope("i1", 2.0, true, "available", true, true, true, true, 3, true, false, false, "").valid)
  let ok_env = atod_validate_response_envelope("i1", 10.0, true, "available", true, true, true, true, 2, true, false, false, "")
  assert_true(ok_env.valid)
  assert_true(ok_env.normalizedComplete)

  let m1 = atod_merge_history_responses_plan(
    ["i1", "i2"], ["i1", "i2", "other"], ["available", "available", "available"], [true, true, true], [["e1", "e2"], ["e2", "e3"], ["e9"]],
  )
  assert_true(m1.complete)
  assert_eq(m1.eventRefs.length(), 3)
  let m2 = atod_merge_history_responses_plan(["i1", "i2"], ["i1", "i1"], ["unavailable", "available"], [false, false], [[], ["e1"]])
  assert_false(m2.complete)

  assert_true(atod_status_copy("loading", false, false, false, "") is None)
  assert_true(atod_status_copy("available", true, false, false, "") is None)
  assert_true(atod_status_copy("available", false, false, false, "") is Some(_))
  assert_true(atod_status_copy("expired", false, false, false, "") is Some(_))
  assert_true(atod_status_copy("unavailable", false, false, false, "request_timeout") is Some(_))
  assert_true(atod_status_copy("unavailable", false, false, false, "host_overloaded") is Some(_))
  assert_true(atod_status_copy("unavailable", false, false, false, "host_offline") is Some(_))
  assert_true(atod_status_copy("unavailable", false, false, false, "other") is Some(_))
  assert_true(atod_status_copy("error", false, false, false, "http_403") is Some(_))
  assert_true(atod_status_copy("error", false, false, false, "http_401") is Some(_))
  assert_true(atod_status_copy("error", false, false, false, "unknown") is Some(_))

  assert_false(atod_hold_read_through_failure(false, "", false, false, 0.0, "unavailable", "", 100.0, 30000.0).hold)
  assert_false(atod_hold_read_through_failure(true, "available", true, false, 0.0, "error", "http_403", 100.0, 30000.0).hold)
  assert_true(atod_hold_read_through_failure(true, "available", true, false, 0.0, "unavailable", "timeout", 100.0, 30000.0).hold)
  assert_false(atod_hold_read_through_failure(true, "available", true, true, 100.0, "unavailable", "timeout", 40000.0, 30000.0).hold)

  assert_true(atod_older_page_error_copy("error", "host_paging_unsupported").contains("predates"))
  assert_true(atod_older_page_error_copy("error", "http_403").contains("no longer view"))
  assert_true(atod_older_page_error_copy("expired", "").contains("no longer retains"))
  assert_true(atod_older_page_error_copy("unavailable", "").contains("did not answer"))
  assert_true(atod_older_page_error_copy("error", "other").contains("could not be loaded"))

  assert_eq(atod_bounded_http_failure_code(true, "trace_denied", 403), "trace_denied")
  assert_eq(atod_bounded_http_failure_code(false, "", 502), "http_502")

  let w1 = atod_pick_newest_order_watermark(["", "s1", "s1"], [0.0, 5.0, 9.0], true, "s1", 12.0)
  assert_true(w1.usePrior)
  assert_eq(w1.bestIndex, 2)
  let w2 = atod_pick_newest_order_watermark(["s1"], [15.0], true, "s1", 12.0)
  assert_false(w2.usePrior)
  let w3 = atod_pick_newest_order_watermark([""], [0.0], false, "", 0.0)
  assert_eq(w3.bestIndex, -1)
}
