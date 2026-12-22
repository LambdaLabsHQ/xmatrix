///| Whitebox tests for `util`, `floating_cursor_flags`, `working_cursor_engine`,
///| `channel_attention_projection`, `channel_catalog_paging`, `mention_invocation_state`,
///| and `flow_selection_delete`.

///|
test "floating_cursor_flags covers pixel limits, flag limits, margin modes, mobile and desktop layout" {
  assert_eq(fcf_parse_pixel_limit("120px"), 120.0)
  assert_eq(fcf_parse_pixel_limit("-5px"), -1.0)
  assert_eq(fcf_parse_pixel_limit(""), -1.0)
  assert_eq(fcf_parse_pixel_limit("1.5e2"), 150.0)
  assert_eq(fcf_parse_pixel_limit("1.5e-1"), 0.15)
  assert_eq(fcf_parse_pixel_limit("+10.5"), 10.5)
  assert_eq(fcf_parse_pixel_limit("abc"), -1.0)

  let empty_lim = fcf_compute_flag_limits([], [], [], 400.0, 6.0)
  assert_eq(empty_lim.length(), 0)
  let one_lim = fcf_compute_flag_limits([100.0], [false], [0.0], 400.0, 6.0)
  assert_eq(one_lim[0], 400.0)
  let two_lim = fcf_compute_flag_limits([50.0, 300.0], [false, true], [0.0, 100.0], 400.0, 6.0)
  assert_eq(two_lim.length(), 2)
  assert_true(two_lim[1] > 200.0)

  let lbl = fcf_resolve_desktop_margin_mode(100.0, 300.0, 6.0)
  assert_true(ce_contains(lbl, "\"label\""))
  let av1 = fcf_resolve_desktop_margin_mode(100.0, 140.0, 6.0)
  assert_true(ce_contains(av1, "\"avatar\""))
  let av2 = fcf_resolve_desktop_margin_mode(100.0, 110.0, 6.0)
  assert_true(ce_contains(av2, "\"avatar\""))

  let mob_ok = fcf_decide_mobile_inline_row("{\"start\":10,\"rowRight\":300,\"outerRight\":350,\"flagCount\":1,\"isCardOrScroll\":false,\"reserveRail\":true,\"maxRightClamp\":290,\"gap\":6}")
  assert_true(ce_contains(mob_ok, "\"inline\":true"))
  let mob_card = fcf_decide_mobile_inline_row("{\"start\":250,\"rowRight\":280,\"outerRight\":350,\"flagCount\":2,\"isCardOrScroll\":true,\"reserveRail\":false,\"gap\":6}")
  assert_true(ce_contains(mob_card, "\"inline\":false"))

  // Mobile layout with fallback + nearFallback + suggestion overlap + inline candidate
  let mob_plan = fcf_plan_layout("{\"isMobileRail\":true,\"outerRight\":360,\"gap\":6,\"hasSuggestion\":true,\"suggestionTop\":100,\"suggestionBottom\":140,\"suggestionLeft\":260,\"flags\":[{\"clipId\":0,\"x\":10,\"y\":110,\"height\":20,\"width\":80,\"lineTextRight\":40,\"linePlacement\":\"single-line-end\",\"rowLeft\":0,\"rowWidth\":300,\"isCardOrScroll\":false,\"isStrip\":false,\"inStrip\":false},{\"clipId\":0,\"x\":20,\"y\":111,\"height\":20,\"width\":80,\"lineTextRight\":45,\"linePlacement\":\"single-line-end\",\"rowLeft\":0,\"rowWidth\":300,\"isCardOrScroll\":false,\"isStrip\":false,\"inStrip\":false},{\"clipId\":1,\"x\":280,\"y\":120,\"height\":20,\"width\":80,\"lineTextRight\":290,\"linePlacement\":\"mid-line\",\"rowLeft\":0,\"rowWidth\":300,\"isCardOrScroll\":false,\"isStrip\":false,\"inStrip\":false},{\"clipId\":2,\"x\":10,\"y\":250,\"height\":20,\"width\":80,\"lineTextRight\":40,\"linePlacement\":\"single-line-end\",\"rowLeft\":0,\"rowWidth\":300,\"isCardOrScroll\":false,\"isStrip\":false,\"inStrip\":false}]}")
  assert_true(ce_contains(mob_plan, "placeRows"))
  assert_true(ce_contains(mob_plan, "fallbackFlags"))

  // Desktop layout with card/strip, single-line-end, inline clearLeft, and margin fallback
  let desk_plan = fcf_plan_layout("{\"isMobileRail\":false,\"outerRight\":900,\"gap\":6,\"flags\":[{\"clipId\":0,\"x\":10,\"y\":10,\"height\":20,\"width\":80,\"lineTextRight\":50,\"linePlacement\":\"single-line-end\",\"rowLeft\":0,\"rowWidth\":400,\"isCardOrScroll\":true,\"isStrip\":false,\"inStrip\":true},{\"clipId\":1,\"x\":10,\"y\":40,\"height\":20,\"width\":80,\"lineTextRight\":50,\"linePlacement\":\"single-line-end\",\"rowLeft\":0,\"rowWidth\":400,\"isCardOrScroll\":false,\"isStrip\":false,\"inStrip\":false},{\"clipId\":2,\"x\":10,\"y\":80,\"height\":20,\"width\":80,\"lineTextRight\":100,\"linePlacement\":\"wrapped-line-end\",\"rowLeft\":0,\"rowWidth\":400,\"isCardOrScroll\":false,\"isStrip\":false,\"inStrip\":false},{\"clipId\":3,\"x\":380,\"y\":120,\"height\":20,\"width\":80,\"lineTextRight\":410,\"linePlacement\":\"mid-line\",\"rowLeft\":0,\"rowWidth\":400,\"isCardOrScroll\":false,\"isStrip\":false,\"inStrip\":false}]}")
  assert_true(ce_contains(desk_plan, "placeRows"))
  assert_true(ce_contains(desk_plan, "marginFlags"))
}

///|
test "working_cursor_engine covers transform offset, presence dedup, block side, signature, diff and pulses" {
  assert_true(ce_contains(wce_parse_transform_offset("matrix(1, 0, 0, 1, 12.5, -8.25)"), "12.5"))
  assert_true(ce_contains(wce_parse_transform_offset("matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,4,9,0,1)"), "9"))
  assert_true(ce_contains(wce_parse_transform_offset("none"), "0"))

  assert_true(ce_contains(wce_should_report_presence("editing", "b1", "", true, "editing:b1:", 1000.0, 2000.0), "false"))
  assert_true(ce_contains(wce_should_report_presence("editing", "b1", "", true, "editing:b1:", 1000.0, 40000.0), "true"))

  assert_true(ce_contains(wce_measure_block_side("{\"hasEl\":true,\"hostTop\":100,\"hostHeight\":500,\"elTop\":20,\"elBottom\":80}"), "above"))
  assert_true(ce_contains(wce_measure_block_side("{\"hasEl\":true,\"hostTop\":100,\"hostHeight\":500,\"elTop\":650,\"elBottom\":700}"), "below"))
  assert_true(ce_contains(wce_measure_block_side("{\"hasEl\":true,\"hostTop\":100,\"hostHeight\":500,\"elTop\":150,\"elBottom\":200}"), "inView"))
  assert_true(ce_contains(wce_measure_block_side("{\"hasEl\":false,\"hasIdx\":true,\"idx\":1,\"minVisibleIdx\":3,\"maxVisibleIdx\":5,\"hostHeight\":500}"), "above"))
  assert_true(ce_contains(wce_measure_block_side("{\"hasEl\":false,\"hasIdx\":true,\"idx\":8,\"minVisibleIdx\":3,\"maxVisibleIdx\":5,\"hostHeight\":500}"), "below"))
  assert_true(ce_contains(wce_measure_block_side("{\"hasEl\":false,\"hasIdx\":false,\"assumeUnloadedAbove\":true,\"maxVisibleIdx\":5,\"hostHeight\":500}"), "above"))
  assert_true(ce_contains(wce_measure_block_side("{\"hasEl\":false,\"hasIdx\":false,\"assumeUnloadedBelow\":true,\"maxVisibleIdx\":5,\"hostHeight\":500}"), "below"))
  assert_true(ce_contains(wce_measure_block_side("{\"hasEl\":false,\"hasIdx\":false,\"maxVisibleIdx\":-1,\"hostHeight\":500}"), "inView"))

  let sig = wce_partition_signature("{\"above\":[{\"actorKey\":\"agent:1\",\"actorName\":\"A\",\"blockId\":\"b1\",\"verb\":\"editing\",\"anchorX\":12.4},{\"actorKey\":\"user:2\",\"actorName\":\"U\",\"blockId\":\"b2\",\"verb\":\"reading\",\"anchorX\":3}],\"below\":[],\"topClippedBlockIds\":[\"b1\",\"b2\"],\"inViewCount\":2}")
  assert_true(ce_contains(sig, "agent:1|A|b1"))

  let init_diff = wce_diff_recent_offscreen_rows("{\"initialized\":false,\"rows\":[{\"id\":\"r1\",\"messageId\":\"m1\",\"body\":\"hi\",\"editedAt\":\"\"}]}")
  assert_true(ce_contains(init_diff, "\"candidates\":[]"))
  let upd_diff = wce_diff_recent_offscreen_rows("{\"initialized\":true,\"prevFirstRowId\":\"r1\",\"prevById\":{\"m1\":{\"body\":\"hi\",\"editedAt\":\"\"}},\"rows\":[{\"id\":\"r0\",\"messageId\":\"m0\",\"body\":\"old\",\"editedAt\":\"\"},{\"id\":\"r1\",\"messageId\":\"m1\",\"body\":\"hi2\",\"editedAt\":\"t2\"},{\"id\":\"r2\",\"messageId\":\"m2\",\"body\":\"new\",\"editedAt\":\"\"},{\"id\":\"r3\",\"messageId\":\"m3\",\"body\":\"sk\",\"skip\":true}]}")
  assert_true(ce_contains(upd_diff, "\"edited\""))
  assert_true(ce_contains(upd_diff, "\"sent\""))

  let pulses = wce_reconcile_offscreen_pulses("{\"now\":15000,\"ttlMs\":12000,\"pulses\":[{\"key\":\"k1\",\"actorKey\":\"a1\",\"blockId\":\"b1\",\"side\":\"below\",\"kind\":\"sent\",\"anchorX\":10,\"updatedAt\":5000},{\"key\":\"k2\",\"actorKey\":\"a2\",\"blockId\":\"b2\",\"side\":\"inView\",\"kind\":\"sent\",\"anchorX\":0,\"updatedAt\":9000},{\"key\":\"k3\",\"actorKey\":\"a3\",\"blockId\":\"b3\",\"side\":\"above\",\"kind\":\"sent\",\"anchorX\":0,\"updatedAt\":0}],\"prev\":[{\"actorKey\":\"a1\",\"blockId\":\"b1\",\"direction\":\"below\",\"kind\":\"sent\",\"anchorX\":10}]}")
  assert_true(ce_contains(pulses, "\"unchanged\":true"))
  let pulses2 = wce_reconcile_offscreen_pulses("{\"now\":10000,\"ttlMs\":12000,\"pulses\":[{\"key\":\"k1\",\"actorKey\":\"a1\",\"blockId\":\"b1\",\"side\":\"below\",\"kind\":\"sent\",\"anchorX\":20,\"updatedAt\":5000}],\"prev\":[{\"actorKey\":\"a1\",\"blockId\":\"b1\",\"direction\":\"below\",\"kind\":\"sent\",\"anchorX\":10}]}")
  assert_true(ce_contains(pulses2, "\"unchanged\":false"))
}

///|
test "channel_attention_projection covers human, comment, memory, agent, tail, and fallback placements" {
  let res = cap_plan_cursor_placements("{\"viewerUserId\":\"u0\",\"hasOlderMessages\":true,\"lastHostBlockId\":\"h1\",\"rosterAuthoritative\":true,\"hostBlockIds\":[\"h1\"],\"knownNonHostIds\":[\"nh1\"],\"loadedMessageIds\":[],\"onlineAgentIds\":[\"a1\",\"a2\",\"a3\",\"a4\",\"a5\",\"a6\"],\"evictedAgentIds\":[\"a6\"],\"memberToHostBlock\":{\"m1\":\"h1\"},\"aliasToHostBlock\":{\"h1\":\"h1\"},\"blockAliases\":{\"al1\":\"h1\"},\"commentTargets\":{\"c1\":{\"threadId\":\"t1\",\"blockId\":\"h1\",\"entryId\":\"e1\"}},\"workingCursors\":[{\"actorKind\":\"user\",\"actorId\":\"u0\",\"verb\":\"editing\",\"isActive\":true,\"blockId\":\"h1\"},{\"actorKind\":\"user\",\"actorId\":\"u1\",\"verb\":\"editing\",\"isActive\":true,\"blockId\":\"c1\"},{\"actorKind\":\"user\",\"actorId\":\"u2\",\"verb\":\"editing\",\"isActive\":true,\"blockId\":\"m1\"},{\"actorKind\":\"user\",\"actorId\":\"u3\",\"verb\":\"reading\",\"isActive\":false,\"blockId\":\"old1\"},{\"actorKind\":\"agent\",\"actorId\":\"a1\",\"verb\":\"editing\",\"isActive\":true,\"blockId\":\"b\",\"targetPageId\":\"p1\",\"slot\":\"live_memory\"},{\"actorKind\":\"agent\",\"actorId\":\"a2\",\"verb\":\"editing\",\"isActive\":true,\"blockId\":\"c1\",\"slot\":\"comment_thread\"},{\"actorKind\":\"agent\",\"actorId\":\"a3\",\"verb\":\"writing\",\"isActive\":true,\"blockId\":\"al1\",\"slot\":\"host_block\"},{\"actorKind\":\"agent\",\"actorId\":\"a4\",\"verb\":\"thinking\",\"isActive\":true,\"blockId\":\"x\",\"slot\":\"tail_slot\"},{\"actorKind\":\"agent\",\"actorId\":\"a9\",\"verb\":\"thinking\",\"isActive\":true,\"blockId\":\"h1\",\"slot\":\"host_block\"}],\"onlineFallbacks\":[{\"instanceId\":\"a5\",\"preferredBlockId\":\"h1\",\"isRunning\":true,\"slot\":\"host_block\"},{\"instanceId\":\"a6\",\"preferredBlockId\":\"h1\",\"isRunning\":false,\"slot\":\"host_block\"}]}")
  assert_true(ce_contains(res, "liveMemoryPlacements"))
  assert_true(ce_contains(res, "commentPlacements"))
  assert_true(ce_contains(res, "tailAgentPlacements"))
  assert_true(ce_contains(res, "\"fallback\""))
}

///|
test "channel_catalog_paging covers status, cache events, load, route, targets, and page diff" {
  assert_true(ccp_is_revoked_status(401))
  assert_true(ccp_is_revoked_status(403))
  assert_true(ccp_is_revoked_status(404))
  assert_false(ccp_is_revoked_status(500))

  assert_true(ce_contains(ccp_plan_query_cache_event("{\"eventType\":\"updated\",\"k0\":\"xmatrix\",\"k1\":\"u1\",\"k2\":\"h1\",\"k3\":\"channels\",\"k4\":\"s1\",\"k5\":\"catalog\",\"session\":\"xmatrix\\u0000u1\\u0000h1\",\"readerSpaceIds\":[\"s1\"]}"), "\"accept\":true"))
  assert_true(ce_contains(ccp_plan_query_cache_event("{\"eventType\":\"updated\",\"k0\":\"xmatrix\",\"k1\":\"u1\",\"k2\":\"h1\",\"k3\":\"channels\",\"k4\":\"s2\",\"k5\":\"resolve\",\"session\":\"xmatrix\\u0000u1\\u0000h1\",\"readerSpaceIds\":[\"s1\"]}"), "\"accept\":false"))

  assert_true(ce_contains(ccp_plan_load_action("{\"hasToken\":false,\"spaceId\":\"s1\",\"userId\":\"u1\"}"), "noop"))
  assert_true(ce_contains(ccp_plan_load_action("{\"hasToken\":true,\"spaceId\":\"s1\",\"userId\":\"u1\",\"append\":false,\"force\":false,\"hasCurrent\":false}"), "prefetch"))
  assert_true(ce_contains(ccp_plan_load_action("{\"hasToken\":true,\"spaceId\":\"s1\",\"userId\":\"u1\",\"append\":false,\"force\":true,\"hasCurrent\":true}"), "invalidate"))
  assert_true(ce_contains(ccp_plan_load_action("{\"hasToken\":true,\"spaceId\":\"s1\",\"userId\":\"u1\",\"append\":false,\"force\":false,\"hasCurrent\":true}"), "noop"))
  assert_true(ce_contains(ccp_plan_load_action("{\"hasToken\":true,\"spaceId\":\"s1\",\"userId\":\"u1\",\"append\":true,\"hasNextCursor\":true}"), "fetch_next"))
  assert_true(ce_contains(ccp_plan_load_action("{\"hasToken\":true,\"spaceId\":\"s1\",\"userId\":\"u1\",\"append\":true,\"hasNextCursor\":false}"), "noop"))

  let deduped = ccp_dedup_resolve_ids(["a", "b", "a", "c"], 2)
  assert_eq(deduped.length(), 2)

  assert_true(ce_contains(ccp_plan_route_resolve("{\"routeChannelId\":\"c1\",\"routeChannelKey\":\"k\",\"hasToken\":true,\"userId\":\"u1\",\"routeSpaceId\":\"s1\",\"session\":\"sec\",\"lastResolveKey\":\"\",\"alreadyInCatalog\":true,\"hasResolvedParticipants\":false,\"hasWindow\":true}"), "defer_resolve"))
  assert_true(ce_contains(ccp_plan_route_resolve("{\"routeChannelId\":\"\",\"routeChannelKey\":\"k\",\"targetChannelId\":\"c1\",\"hasToken\":true,\"userId\":\"u1\",\"routeSpaceId\":\"s1\",\"session\":\"sec\",\"lastResolveKey\":\"\",\"alreadyInCatalog\":true,\"hasResolvedParticipants\":true,\"hasWindow\":true}"), "select_only"))
  assert_true(ce_contains(ccp_plan_route_resolve("{\"routeChannelId\":\"\",\"routeChannelKey\":\"k\",\"targetRouteToken\":\"tok\",\"hasToken\":true,\"userId\":\"u1\",\"routeSpaceId\":\"s1\",\"session\":\"sec\",\"lastResolveKey\":\"\"}"), "resolve_now"))

  assert_true(ce_contains(ccp_plan_route_outcome("{\"active\":true,\"requestedChannelId\":\"c1\",\"resolvedChannelId\":\"c1\",\"participantKey\":\"pk\",\"inResultChannels\":true}"), "select"))
  assert_true(ce_contains(ccp_plan_route_outcome("{\"active\":true,\"requestedChannelId\":\"c1\",\"resolvedChannelId\":\"\",\"inResultChannels\":false}"), "missing"))
  assert_true(ce_contains(ccp_plan_route_outcome("{\"active\":false}"), "noop"))

  assert_eq(ccp_plan_catalog_change_targets("s1", ["s1", "s2"], ["s1", "s2"]).length(), 1)
  assert_eq(ccp_plan_catalog_change_targets("s9", ["s1"], ["s1"]).length(), 0)
  assert_eq(ccp_plan_catalog_change_targets("", ["s1"], ["s1", "s2"]).length(), 2)

  assert_true(ce_contains(ccp_plan_catalog_page_diff("{\"hasCached\":true,\"prevRowCount\":2,\"metaSame\":true,\"rows\":[{\"reusePrev\":true,\"sameAsRaw\":false,\"sameAtIndex\":true},{\"reusePrev\":false,\"sameAsRaw\":true,\"sameAtIndex\":true}]}"), "\"reusePage\":true"))
  assert_true(ce_contains(ccp_plan_catalog_page_diff("{\"hasCached\":true,\"prevRowCount\":1,\"metaSame\":true,\"rows\":[{\"reusePrev\":false,\"sameAsRaw\":false,\"sameAtIndex\":false}]}"), "\"reusePage\":false"))
}

///|
test "mention_invocation_state covers full multi-pass segmentation and coalescing" {
  assert_eq(mis_segment_message_interaction("{\"text\":\"\"}"), "[]")
  let segs = mis_segment_message_interaction("{\"text\":\"ctrl stop intr cont ref hf norn bnd auto rej ment all tail\",\"controls\":[{\"text\":\"ctrl\",\"allowedStarts\":[0]}],\"stop\":{\"text\":\"stop\",\"allowedStarts\":[5]},\"turnInterrupt\":{\"text\":\"intr\",\"allowedStarts\":[10]},\"continuations\":[{\"start\":15,\"end\":19,\"recordIndex\":0,\"presentationRef\":\"reborn.v1\"}],\"refused\":[{\"start\":20,\"end\":23,\"presentationRef\":\"handoff.v1\",\"refIndex\":0}],\"launchStatusUnavailable\":false,\"handoffs\":[{\"start\":24,\"end\":26,\"refIndex\":0}],\"nornInstance\":{\"text\":\"norn\",\"allowedStarts\":[27]},\"rootLaunches\":[{\"launchId\":\"l1\",\"ordinal\":2,\"createdAt\":\"2026-01-01\"}],\"boundDecls\":[{\"start\":32,\"end\":35,\"ordinal\":2,\"hasConditions\":true,\"hasError\":false}],\"reusedSourceMentions\":[\"auto\"],\"autoMentions\":[{\"start\":36,\"end\":40,\"text\":\"auto\",\"hasError\":false,\"launchIndex\":-1,\"rejectionIndex\":-1}],\"nonRoutingRejections\":[{\"start\":41,\"end\":44,\"rejectionIndex\":0}],\"mentions\":[{\"start\":45,\"end\":49,\"refIndex\":0}],\"interrupts\":[{\"start\":50,\"end\":53}]}")
  assert_true(ce_contains(segs, "runtime-control.v1"))
  assert_true(ce_contains(segs, "stop.v1"))
  assert_true(ce_contains(segs, "turn-interrupt.v1"))
  assert_true(ce_contains(segs, "bound.v1"))
  assert_true(ce_contains(segs, "auto.v1"))
  assert_true(ce_contains(segs, "interrupt.v1"))
}

///|
test "flow_selection_delete covers id strip, gesture restore, grid, cross selection, keydown and transferability" {
  assert_eq(fsd_resolve_row_message_id(" m1 ", "message:m2"), "m1")
  assert_eq(fsd_resolve_row_message_id("", "message:m2"), "m2")
  assert_eq(fsd_resolve_row_message_id("", "raw"), "raw")

  assert_true(ce_contains(fsd_restore_gesture_plan("{\"hasAnchor\":true,\"hasNewIndex\":true,\"anchorRowIndex\":2,\"focusRowIndex\":4,\"newAnchorIndex\":5,\"allSpanRowsIdentical\":true}"), "\"nextFocusRowIndex\":7"))
  assert_true(ce_contains(fsd_restore_gesture_plan("{\"hasAnchor\":false}"), "\"restored\":false"))

  assert_false(fsd_is_backwards_selection(1, 0, 2, 0))
  assert_true(fsd_is_backwards_selection(3, 0, 2, 0))
  assert_true(fsd_is_backwards_selection(2, 5, 2, 1))

  assert_true(fsd_row_covers_under_words_grid(1, 1, 1, 0, 0, false, false, true))
  assert_true(fsd_row_covers_under_words_grid(2, 1, 3, 0, 10, false, false, false))
  assert_true(fsd_row_covers_under_words_grid(1, 1, 3, 2, 10, false, false, false))
  assert_true(fsd_row_covers_under_words_grid(3, 1, 3, 0, 10, false, true, false))
  assert_false(fsd_row_covers_under_words_grid(3, 1, 3, 0, 10, false, false, false))

  let cs = fsd_plan_cross_selection("{\"startRow\":0,\"endRow\":1,\"startOff\":1,\"endOff\":4,\"startBodyLen\":5,\"rows\":[{\"rowIndex\":0,\"isProjected\":false,\"coEditable\":true,\"messageId\":\"m1\",\"body\":\"hello\",\"unplacedCount\":0,\"removedInlineCount\":0},{\"rowIndex\":1,\"isProjected\":true,\"coEditable\":true,\"hasProjectedFragments\":true,\"projectedSlice\":\"world\",\"hasAttachments\":true}]}")
  assert_true(ce_contains(cs, "\"kind\":\"range\""))
  assert_true(ce_contains(cs, "\"includesMedia\":true"))
  let cs_null = fsd_plan_cross_selection("{\"startRow\":0,\"endRow\":0,\"rows\":[{\"rowIndex\":0,\"boundaryBodyMismatch\":true}]}")
  assert_true(ce_contains(cs_null, "\"kind\":\"null\""))

  assert_true(ce_contains(fsd_plan_key_down("{\"isTrusted\":true,\"key\":\"ArrowRight\",\"shiftKey\":true}"), "extend"))
  assert_true(ce_contains(fsd_plan_key_down("{\"isTrusted\":true,\"key\":\"Escape\",\"hasActiveCross\":true}"), "clear"))
  assert_true(ce_contains(fsd_plan_key_down("{\"isTrusted\":true,\"key\":\"Tab\",\"hasActiveCross\":true}"), "clear"))
  assert_true(ce_contains(fsd_plan_key_down("{\"isTrusted\":true,\"key\":\"x\",\"metaKey\":true,\"hasActiveCross\":true,\"hasClipboard\":true}"), "clipboard"))
  assert_true(ce_contains(fsd_plan_key_down("{\"isTrusted\":true,\"key\":\"Backspace\"}"), "edit"))
  assert_true(ce_contains(fsd_plan_key_down("{\"isTrusted\":true,\"key\":\"a\"}"), "edit"))
  assert_true(ce_contains(fsd_plan_key_down("{\"isTrusted\":false,\"key\":\"a\"}"), "ignore"))

  assert_true(fsd_should_delete_slice_attachments(true, false, true, true, 0, 0, 0))
  assert_true(fsd_is_transferable(true, false, false, true, true, false))
  assert_false(fsd_is_transferable(true, false, true, true, true, false))
}
