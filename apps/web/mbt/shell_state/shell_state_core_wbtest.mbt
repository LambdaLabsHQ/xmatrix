///| Comprehensive white-box tests for util, channel_high_water, channel_switch_planner,
///| shell_routing_state, and timeline_coordinator.

///|
test "util helpers: whitespace, case, index, ordinals, uuid, json" {
  assert_true(is_js_ws_cu(32))
  assert_true(is_js_ws_cu(9))
  assert_true(is_js_ws_cu(0x00A0))
  assert_true(is_js_ws_cu(0x2005))
  assert_true(is_js_ws_cu(0x3000))
  assert_false(is_js_ws_cu(65))
  assert_eq(trim_ws("hello"), "hello")
  assert_eq(trim_ws(" \t\r\nhello\u00A0 "), "hello")
  assert_eq(trim_ws("   "), "")
  assert_eq(to_ascii_lower("AbC-123_XYZ"), "abc-123_xyz")
  assert_true(starts_with_ascii_ci("Zh-CN", "zh"))
  assert_false(starts_with_ascii_ci("z", "zh"))
  assert_false(starts_with_ascii_ci("en-US", "zh"))
  assert_true(str_starts_with("/app/x", "/app"))
  assert_false(str_starts_with("/a", "/app"))
  assert_false(str_starts_with("/bpp/x", "/app"))
  assert_eq(str_index_of("abcabc", "cab", -5), 2)
  assert_eq(str_index_of("abc", "", 1), 1)
  assert_eq(str_index_of("abc", "", 99), 3)
  assert_eq(str_index_of("ab", "abcd", 0), -1)
  assert_eq(str_index_of("aabac", "ab", 0), 1)
  assert_eq(str_index_of("aaaa", "ab", 0), -1)
  assert_eq(str_last_index_of_cu("a/b/c", 47), 3)
  assert_eq(str_last_index_of_cu("abc", 47), -1)
  assert_eq(strip_leading_at("  @@＠codex "), "codex")
  assert_eq(strip_leading_hashes("  ###  general  "), "general")
  assert_eq(parse_positive_int_strict(""), -1)
  assert_eq(parse_positive_int_strict("1234567890"), -1)
  assert_eq(parse_positive_int_strict("01"), -1)
  assert_eq(parse_positive_int_strict("12a"), -1)
  assert_eq(parse_positive_int_strict("42"), 42)
  assert_eq(extract_trailing_ordinal("codex"), -1)
  assert_eq(extract_trailing_ordinal("codex:"), -1)
  assert_eq(extract_trailing_ordinal("codex:0"), -1)
  assert_eq(extract_trailing_ordinal("codex:3"), 3)
  assert_true(is_uuid_string("e3284238-170b-4a3a-B83C-d6bc07907367"))
  assert_false(is_uuid_string("short"))
  assert_false(is_uuid_string("e3284238x170b-4a3a-b83c-d6bc07907367"))
  assert_false(is_uuid_string("e3284238-170g-4a3a-b83c-d6bc07907367"))
  assert_eq(max_double(3.0, 2.0), 3.0)
  assert_eq(max_double(1.0, 4.0), 4.0)
  assert_eq(max_double3(1.0, 5.0, 3.0), 5.0)
  assert_eq(max_double4(1.0, 9.0, 3.0, 7.0), 9.0)
  assert_true(is_safe_nonneg_int_double(0.0))
  assert_false(is_safe_nonneg_int_double(-1.0))
  assert_false(is_safe_nonneg_int_double(1.5))
  assert_eq(dedup_non_empty_strings(["", "a", "b", "a"]), ["a", "b"])
  let escaped = json_escape_string("\"\\\b\f\n\r\t\u0001\u001aok")
  assert_eq(escaped, "\"\\\"\\\\\\b\\f\\n\\r\\t\\u0001\\u001aok\"")
  assert_eq(make_json_tuple_key(["u1", "c1"]), "[\"u1\",\"c1\"]")
  assert_true(is_permanent_http_outbox_refusal(true, 404))
  assert_false(is_permanent_http_outbox_refusal(true, 401))
  assert_false(is_permanent_http_outbox_refusal(true, 408))
  assert_false(is_permanent_http_outbox_refusal(true, 429))
  assert_false(is_permanent_http_outbox_refusal(true, 500))
  assert_false(is_permanent_http_outbox_refusal(false, 404))
}

///|
test "channel_high_water: merge, preload, sidecars, query scope, head updates" {
  let empty = ss_merge_channel_high_water({
    hasPrev: false, prevHeadSequence: 0.0, hasPrevRevision: false, prevContentRevision: 0.0,
    hasChannel: false, channelHeadSequence: 0.0, hasChannelRevision: false, channelContentRevision: 0.0,
    hasRealtime: false, realtimeHeadSequence: 0.0, hasRealtimeRevision: false, realtimeContentRevision: 0.0,
  })
  assert_false(empty.hasResult)
  assert_false(empty.shouldStore)
  let advanced = ss_merge_channel_high_water({
    hasPrev: true, prevHeadSequence: 5.0, hasPrevRevision: true, prevContentRevision: 2.0,
    hasChannel: true, channelHeadSequence: 10.0, hasChannelRevision: true, channelContentRevision: 3.0,
    hasRealtime: true, realtimeHeadSequence: 8.0, hasRealtimeRevision: true, realtimeContentRevision: 4.0,
  })
  assert_true(advanced.hasResult)
  assert_true(advanced.shouldStore)
  assert_eq(advanced.nextHeadSequence, 10.0)
  assert_true(advanced.hasNextRevision)
  assert_eq(advanced.nextContentRevision, 4.0)
  let keptPrevRev = ss_merge_channel_high_water({
    hasPrev: true, prevHeadSequence: 10.0, hasPrevRevision: true, prevContentRevision: 4.0,
    hasChannel: false, channelHeadSequence: 0.0, hasChannelRevision: false, channelContentRevision: 0.0,
    hasRealtime: false, realtimeHeadSequence: 0.0, hasRealtimeRevision: false, realtimeContentRevision: 0.0,
  })
  assert_true(keptPrevRev.hasResult)
  assert_false(keptPrevRev.shouldStore)
  assert_eq(keptPrevRev.nextContentRevision, 4.0)

  let skipPre = ss_plan_preload_channel_history({
    hasToken: false, hasUserId: true, hasHeldWindow: false, heldMessageCount: 0,
    heldIsStale: false, heldHasOlderMessages: false, heldNeedsMoreOpeningRows: false,
    isWarming: false, hasOpeningMemory: false, hasVerifiedEdits: false, hasHeldContentRevision: false,
  })
  assert_eq(skipPre.action, "skip")
  let warmHeld1 = ss_plan_preload_channel_history({
    hasToken: true, hasUserId: true, hasHeldWindow: true, heldMessageCount: 5,
    heldIsStale: false, heldHasOlderMessages: true, heldNeedsMoreOpeningRows: false,
    isWarming: false, hasOpeningMemory: true, hasVerifiedEdits: true, hasHeldContentRevision: true,
  })
  assert_eq(warmHeld1.action, "warm_from_held")
  assert_true(warmHeld1.prefetchMissingEdits)
  assert_false(warmHeld1.prefetchVerifiedEdits)
  let missingEditsNet = ss_plan_preload_channel_history({
    hasToken: true, hasUserId: true, hasHeldWindow: true, heldMessageCount: 5,
    heldIsStale: false, heldHasOlderMessages: false, heldNeedsMoreOpeningRows: true,
    isWarming: false, hasOpeningMemory: true, hasVerifiedEdits: false, hasHeldContentRevision: true,
  })
  assert_eq(missingEditsNet.action, "start_network")
  assert_false(missingEditsNet.prefetchVerifiedEdits)
  let netPre = ss_plan_preload_channel_history({
    hasToken: true, hasUserId: true, hasHeldWindow: true, heldMessageCount: 5,
    heldIsStale: true, heldHasOlderMessages: false, heldNeedsMoreOpeningRows: false,
    isWarming: false, hasOpeningMemory: true, hasVerifiedEdits: false, hasHeldContentRevision: false,
  })
  assert_eq(netPre.action, "start_network")

  let scNoUser = ss_plan_sidecar_application({
    hasUserId: false, openBundleSpaceId: Some("sp1"), fallbackSpaceId: Some("sp0"),
    hasOpenBundle: true, emptyMemoryContext: true, hasPageEdits: true, hasContentRevision: true,
    historyBookHasChannel: true, isOlderRegion: false,
  })
  assert_eq(scNoUser.resolvedSpaceId, Some("sp1"))
  assert_false(scNoUser.applyOpenBundle)
  assert_false(scNoUser.applyOlderRegionBundle)
  let scOk = ss_plan_sidecar_application({
    hasUserId: true, openBundleSpaceId: None, fallbackSpaceId: Some("sp0"),
    hasOpenBundle: false, emptyMemoryContext: true, hasPageEdits: true, hasContentRevision: true,
    historyBookHasChannel: true, isOlderRegion: false,
  })
  assert_eq(scOk.resolvedSpaceId, Some("sp0"))
  assert_false(scOk.applyOlderRegionBundle)
  assert_true(scOk.seedEmptyMemory)
  assert_true(scOk.seedBundledPageEdits)
  assert_true(scOk.schedulePersist)
  let scOlder = ss_plan_sidecar_application({
    hasUserId: true, openBundleSpaceId: Some("sp1"), fallbackSpaceId: Some("sp0"),
    hasOpenBundle: true, emptyMemoryContext: true, hasPageEdits: true, hasContentRevision: true,
    historyBookHasChannel: true, isOlderRegion: true,
  })
  assert_eq(scOlder.resolvedSpaceId, Some("sp1"))
  assert_false(scOlder.applyOpenBundle)
  assert_true(scOlder.applyOlderRegionBundle)
  assert_false(scOlder.seedEmptyMemory)
  assert_false(scOlder.seedBundledPageEdits)
  assert_false(scOlder.schedulePersist)
  let scNoSpace = ss_plan_sidecar_application({
    hasUserId: true, openBundleSpaceId: None, fallbackSpaceId: None,
    hasOpenBundle: false, emptyMemoryContext: true, hasPageEdits: false, hasContentRevision: false,
    historyBookHasChannel: true, isOlderRegion: false,
  })
  assert_false(scNoSpace.seedEmptyMemory)
  assert_false(scNoSpace.schedulePersist)

  let qBypass = ss_plan_history_query_scope({
    extendSnapshot: true, freshWindow: false, limit: 30, initialHistoryLimit: 30,
    hasBefore: false, hasBeforeSequence: false, hasBeforePosition: false, hasAfterSequence: false,
    hasCustomTimeout: false, knownHead: 10.0, heldContentRevisionScope: 1.0, catalogContentRevision: 2.0,
    olderHistoryFetchTimeoutMs: 15000,
  })
  assert_true(qBypass.bypassCache)
  let qInit = ss_plan_history_query_scope({
    extendSnapshot: false, freshWindow: false, limit: 30, initialHistoryLimit: 30,
    hasBefore: false, hasBeforeSequence: false, hasBeforePosition: false, hasAfterSequence: false,
    hasCustomTimeout: false, knownHead: 10.0, heldContentRevisionScope: 1.0, catalogContentRevision: 2.0,
    olderHistoryFetchTimeoutMs: 15000,
  })
  assert_true(qInit.isInitialTail)
  assert_true(qInit.tryTakePreload)
  assert_eq(qInit.staleTimeMs, 1000)
  let qSeq = ss_plan_history_query_scope({
    extendSnapshot: false, freshWindow: true, limit: 50, initialHistoryLimit: 30,
    hasBefore: false, hasBeforeSequence: true, hasBeforePosition: false, hasAfterSequence: false,
    hasCustomTimeout: false, knownHead: 10.0, heldContentRevisionScope: 3.0, catalogContentRevision: 2.0,
    olderHistoryFetchTimeoutMs: 15000,
  })
  assert_eq(qSeq.queryScopeHead, 0.0)
  assert_eq(qSeq.staleTimeMs, 0)
  assert_true(qSeq.useOlderTimeout)
  assert_eq(qSeq.timeoutMs, 15000)
  let qPos = ss_plan_history_query_scope({
    extendSnapshot: false, freshWindow: false, limit: 50, initialHistoryLimit: 30,
    hasBefore: false, hasBeforeSequence: false, hasBeforePosition: true, hasAfterSequence: false,
    hasCustomTimeout: true, knownHead: 10.0, heldContentRevisionScope: 3.0, catalogContentRevision: 5.0,
    olderHistoryFetchTimeoutMs: 15000,
  })
  assert_eq(qPos.queryScopeHead, 5.0)
  assert_eq(qPos.staleTimeMs, 300000)
  assert_false(qPos.useOlderTimeout)

  assert_false(ss_plan_authoritative_head_update({ hasPrev: false, prevHead: 0.0, hasCandidate: false, candidateHead: 1.0, consecutiveOnly: false }).shouldUpdate)
  assert_false(ss_plan_authoritative_head_update({ hasPrev: false, prevHead: 0.0, hasCandidate: true, candidateHead: 1.0, consecutiveOnly: true }).shouldUpdate)
  assert_true(ss_plan_authoritative_head_update({ hasPrev: true, prevHead: 5.0, hasCandidate: true, candidateHead: 6.0, consecutiveOnly: true }).shouldUpdate)
  assert_false(ss_plan_authoritative_head_update({ hasPrev: true, prevHead: 5.0, hasCandidate: true, candidateHead: 8.0, consecutiveOnly: true }).shouldUpdate)
  assert_true(ss_plan_authoritative_head_update({ hasPrev: true, prevHead: 5.0, hasCandidate: true, candidateHead: 8.0, consecutiveOnly: false }).shouldUpdate)
  assert_false(ss_plan_authoritative_head_update({ hasPrev: true, prevHead: 5.0, hasCandidate: true, candidateHead: 3.0, consecutiveOnly: false }).shouldUpdate)

  let post1 = ss_plan_history_page_post_process({
    provesSequenceHead: false, hasBeforeSequence: false, hasBeforePosition: false, hasAfterSequence: false,
    replacesWindow: false, hasBefore: false, alreadyHasAuthoritativeHead: false, hasPageHistoryHead: true,
    pageHistoryHead: 12.0, latestPageSequence: 12.0, hasFreshInkReadState: true, hasPrincipalAckedSequence: false,
  })
  assert_true(post1.shouldNoteAuthoritativeHead)
  assert_true(post1.shouldUpdateFreshInk)

  assert_eq(ss_plan_history_clear_or_invalidate({ mode: "clear", hasChannelId: false, channelId: "", bookHasChannel: false, isSelectedChannel: false, hasLocalChanges: false }).action, "clear_all")
  let clrCh = ss_plan_history_clear_or_invalidate({ mode: "clear", hasChannelId: true, channelId: "c1", bookHasChannel: false, isSelectedChannel: true, hasLocalChanges: false })
  assert_eq(clrCh.action, "clear_channel")
  assert_true(clrCh.requestRevalidation)
  let invClear = ss_plan_history_clear_or_invalidate({ mode: "invalidate", hasChannelId: true, channelId: "c1", bookHasChannel: true, isSelectedChannel: false, hasLocalChanges: false })
  assert_eq(invClear.action, "clear_channel")
  let invInPlace = ss_plan_history_clear_or_invalidate({ mode: "invalidate", hasChannelId: true, channelId: "c1", bookHasChannel: true, isSelectedChannel: true, hasLocalChanges: false })
  assert_eq(invInPlace.action, "invalidate_in_place")
  assert_true(invInPlace.requestRevalidation)

  let applyPlan = ss_plan_apply_channel_history({
    mode: "rebuild", windowChanged: true, hasMore: true, hasUserId: true,
    hasPrevRevision: true, prevRevision: 1.0, hasNextRevision: true, nextRevision: 2.0,
    messageCount: 3, isSelectedChannel: false,
  })
  assert_true(applyPlan.invalidateOlderPrefetch)
  assert_true(applyPlan.deleteAuthoritativeHead)
  assert_true(applyPlan.invalidateOpenBundle)
  assert_true(applyPlan.prewarmTimeline)

  let sumSync = ss_plan_channel_summary_sync({
    hasMessageCount: true, incomingMessageCount: 15, currentMessageCount: 10,
    hasUpdatedAt: true, incomingUpdatedAtMs: 200.0, currentUpdatedAtMs: 100.0,
    hasLastMessage: true, incomingPreviewTimeMs: 200.0, hasCurrentLastMessage: true,
    currentPreviewTimeMs: 150.0, lastMessageSameValue: false, currentLastMessageRemoved: false,
  })
  assert_true(sumSync.changed)
  assert_eq(sumSync.nextMessageCount, 15)
  assert_true(sumSync.useIncomingUpdatedAt)
  assert_true(sumSync.useIncomingLastMessage)
  assert_false(sumSync.clearLastMessage)
  let sumRollback = ss_plan_channel_summary_sync({
    hasMessageCount: false, incomingMessageCount: 0, currentMessageCount: 10,
    hasUpdatedAt: false, incomingUpdatedAtMs: 0.0, currentUpdatedAtMs: 200.0,
    hasLastMessage: true, incomingPreviewTimeMs: 100.0, hasCurrentLastMessage: true,
    currentPreviewTimeMs: 200.0, lastMessageSameValue: false, currentLastMessageRemoved: true,
  })
  assert_true(sumRollback.changed)
  assert_true(sumRollback.useIncomingLastMessage)
  assert_false(sumRollback.clearLastMessage)
  let sumClear = ss_plan_channel_summary_sync({
    hasMessageCount: false, incomingMessageCount: 0, currentMessageCount: 10,
    hasUpdatedAt: false, incomingUpdatedAtMs: 0.0, currentUpdatedAtMs: 200.0,
    hasLastMessage: false, incomingPreviewTimeMs: 0.0, hasCurrentLastMessage: true,
    currentPreviewTimeMs: 200.0, lastMessageSameValue: false, currentLastMessageRemoved: true,
  })
  assert_true(sumClear.changed)
  assert_false(sumClear.useIncomingLastMessage)
  assert_true(sumClear.clearLastMessage)
  let sumSame = ss_plan_channel_summary_sync({
    hasMessageCount: true, incomingMessageCount: 5, currentMessageCount: 10,
    hasUpdatedAt: false, incomingUpdatedAtMs: 0.0, currentUpdatedAtMs: 100.0,
    hasLastMessage: true, incomingPreviewTimeMs: 200.0, hasCurrentLastMessage: true,
    currentPreviewTimeMs: 150.0, lastMessageSameValue: true, currentLastMessageRemoved: false,
  })
  assert_false(sumSame.changed)
  let sumNoCount = ss_plan_channel_summary_sync({
    hasMessageCount: false, incomingMessageCount: 0, currentMessageCount: 10,
    hasUpdatedAt: false, incomingUpdatedAtMs: 0.0, currentUpdatedAtMs: 100.0,
    hasLastMessage: false, incomingPreviewTimeMs: 0.0, hasCurrentLastMessage: false,
    currentPreviewTimeMs: 0.0, lastMessageSameValue: false, currentLastMessageRemoved: false,
  })
  assert_false(sumNoCount.changed)

  assert_eq(ss_plan_apply_focus_history({ needsPrefix: true, hasHeldRevision: false, heldRevision: 0.0, hasContentRevision: false, contentRevision: 0.0 }).action, "revalidate")
  assert_eq(ss_plan_apply_focus_history({ needsPrefix: false, hasHeldRevision: true, heldRevision: 1.0, hasContentRevision: true, contentRevision: 2.0 }).action, "rebuild")
  assert_eq(ss_plan_apply_focus_history({ needsPrefix: false, hasHeldRevision: true, heldRevision: 2.0, hasContentRevision: true, contentRevision: 2.0 }).action, "merge")

  assert_eq(ss_plan_head_catch_up_step({ stillOpen: false, pageIndex: 0, maxPages: 5, deltaAccepted: true, hasMore: false, messageCount: 0, cursor: 1.0, latestPageSequence: 2.0 }).action, "abort")
  assert_eq(ss_plan_head_catch_up_step({ stillOpen: true, pageIndex: 0, maxPages: 5, deltaAccepted: false, hasMore: false, messageCount: 0, cursor: 1.0, latestPageSequence: 2.0 }).action, "rebuild")
  assert_eq(ss_plan_head_catch_up_step({ stillOpen: true, pageIndex: 0, maxPages: 5, deltaAccepted: true, hasMore: false, messageCount: 2, cursor: 1.0, latestPageSequence: 3.0 }).action, "done")
  assert_eq(ss_plan_head_catch_up_step({ stillOpen: true, pageIndex: 0, maxPages: 5, deltaAccepted: true, hasMore: true, messageCount: 1, cursor: 5.0, latestPageSequence: 5.0 }).action, "rebuild")
  assert_eq(ss_plan_head_catch_up_step({ stillOpen: true, pageIndex: 4, maxPages: 5, deltaAccepted: true, hasMore: true, messageCount: 1, cursor: 5.0, latestPageSequence: 8.0 }).action, "rebuild")
  assert_eq(ss_plan_head_catch_up_step({ stillOpen: true, pageIndex: 1, maxPages: 5, deltaAccepted: true, hasMore: true, messageCount: 1, cursor: 5.0, latestPageSequence: 8.0 }).action, "continue")
  assert_true(ss_should_revalidate_on_merge_revision({ hasIncomingRevision: true, incomingRevision: 3.0, hasHeldRevision: true, heldRevision: 2.0 }))
}

///|
test "channel_switch_planner: intent, checkpoint, opening state, pointer, fast switch, nav, purge" {
  let noAct = ss_plan_channel_switch_intent({
    channelId: "", hasPerf: true, currentSelectedId: None, rowPress: false, nowMs: 100.0,
    hasExistingTiming: false, existingChannelId: "", existingStartedAtMs: 0.0,
    cachedStale: false, cachedMessageCount: 0, underfilled: false, hasUserId: true,
    hasOpeningContext: false, hasToken: true, isWarming: false, hasPriorPreload: false,
    hasLocalChanges: false, hasSettledPreload: false, hasRevisionFloor: false, revisionFloor: 0.0,
    hasSettledRevision: false, settledRevision: 0.0, documentHidden: false,
  })
  assert_false(noAct.shouldAct)
  let sameCh = ss_plan_channel_switch_intent({
    channelId: "c1", hasPerf: true, currentSelectedId: Some("c1"), rowPress: true, nowMs: 100.0,
    hasExistingTiming: false, existingChannelId: "", existingStartedAtMs: 0.0,
    cachedStale: false, cachedMessageCount: 0, underfilled: false, hasUserId: true,
    hasOpeningContext: false, hasToken: true, isWarming: false, hasPriorPreload: false,
    hasLocalChanges: false, hasSettledPreload: false, hasRevisionFloor: false, revisionFloor: 0.0,
    hasSettledRevision: false, settledRevision: 0.0, documentHidden: false,
  })
  assert_false(sameCh.shouldAct)
  let debounced = ss_plan_channel_switch_intent({
    channelId: "c2", hasPerf: true, currentSelectedId: Some("c1"), rowPress: false, nowMs: 200.0,
    hasExistingTiming: true, existingChannelId: "c2", existingStartedAtMs: 100.0,
    cachedStale: false, cachedMessageCount: 0, underfilled: false, hasUserId: true,
    hasOpeningContext: false, hasToken: true, isWarming: false, hasPriorPreload: false,
    hasLocalChanges: false, hasSettledPreload: false, hasRevisionFloor: false, revisionFloor: 0.0,
    hasSettledRevision: false, settledRevision: 0.0, documentHidden: false,
  })
  assert_false(debounced.shouldAct)
  let hit = ss_plan_channel_switch_intent({
    channelId: "c2", hasPerf: true, currentSelectedId: None, rowPress: true, nowMs: 1000.0,
    hasExistingTiming: false, existingChannelId: "", existingStartedAtMs: 0.0,
    cachedStale: false, cachedMessageCount: 10, underfilled: false, hasUserId: true,
    hasOpeningContext: true, hasToken: true, isWarming: false, hasPriorPreload: false,
    hasLocalChanges: false, hasSettledPreload: false, hasRevisionFloor: false, revisionFloor: 0.0,
    hasSettledRevision: false, settledRevision: 0.0, documentHidden: false,
  })
  assert_true(hit.shouldAct)
  assert_eq(hit.cache, "hit")
  assert_true(hit.recordTiming)
  assert_true(hit.hasMessagesMsZero)
  let warming : MbtSwitchIntentInput = {
    channelId: "c2", hasPerf: true, currentSelectedId: Some("c1"), rowPress: true, nowMs: 1000.0,
    hasExistingTiming: false, existingChannelId: "", existingStartedAtMs: 0.0,
    cachedStale: false, cachedMessageCount: 20, underfilled: true, hasUserId: true,
    hasOpeningContext: false, hasToken: true, isWarming: true, hasPriorPreload: false,
    hasLocalChanges: false, hasSettledPreload: false, hasRevisionFloor: true, revisionFloor: 2.0,
    hasSettledRevision: false, settledRevision: 0.0, documentHidden: false,
  }
  let claimed = ss_plan_channel_switch_intent(warming)
  assert_true(claimed.triggerPreload)
  assert_eq(claimed.cache, "preload")
  assert_true(claimed.hasMessagesMsZero)
  assert_false(claimed.adoptSettledPreload)
  let ineligible = ss_plan_channel_switch_intent({ ..warming, hasUserId: false })
  assert_eq(ineligible.cache, "miss")
  assert_false(ineligible.triggerPreload)
  let preload = ss_plan_channel_switch_intent({
    channelId: "c2", hasPerf: true, currentSelectedId: Some("c1"), rowPress: true, nowMs: 1000.0,
    hasExistingTiming: false, existingChannelId: "", existingStartedAtMs: 0.0,
    cachedStale: true, cachedMessageCount: 0, underfilled: false, hasUserId: true,
    hasOpeningContext: false, hasToken: true, isWarming: true, hasPriorPreload: true,
    hasLocalChanges: false, hasSettledPreload: true, hasRevisionFloor: true, revisionFloor: 2.0,
    hasSettledRevision: true, settledRevision: 3.0, documentHidden: true,
  })
  assert_eq(preload.cache, "preload")
  assert_true(preload.triggerPreload)
  assert_true(preload.adoptSettledPreload)
  assert_false(preload.recordTiming)
  assert_true(preload.checkpointClosed)
  let miss = ss_plan_channel_switch_intent({
    channelId: "c2", hasPerf: true, currentSelectedId: Some("c1"), rowPress: true, nowMs: 1000.0,
    hasExistingTiming: false, existingChannelId: "", existingStartedAtMs: 0.0,
    cachedStale: true, cachedMessageCount: 0, underfilled: false, hasUserId: true,
    hasOpeningContext: false, hasToken: true, isWarming: false, hasPriorPreload: false,
    hasLocalChanges: false, hasSettledPreload: false, hasRevisionFloor: false, revisionFloor: 0.0,
    hasSettledRevision: false, settledRevision: 0.0, documentHidden: false,
  })
  assert_eq(miss.cache, "miss")
  assert_true(miss.recordTiming)

  assert_eq(ss_plan_switch_checkpoint_arm({ hasActive: false, activeChannelId: "c1", selectedChannelId: Some("c1"), checkpointClosed: false, view: "messages", hasToken: true, hasUserId: true, documentHidden: false, nowMs: 100.0, startedAtMs: 50.0, switchWaitMs: 3000.0 }).action, "skip")
  assert_eq(ss_plan_switch_checkpoint_arm({ hasActive: true, activeChannelId: "c1", selectedChannelId: None, checkpointClosed: false, view: "messages", hasToken: true, hasUserId: true, documentHidden: false, nowMs: 100.0, startedAtMs: 50.0, switchWaitMs: 3000.0 }).action, "skip")
  assert_eq(ss_plan_switch_checkpoint_arm({ hasActive: true, activeChannelId: "c1", selectedChannelId: Some("c1"), checkpointClosed: false, view: "messages", hasToken: true, hasUserId: true, documentHidden: true, nowMs: 100.0, startedAtMs: 50.0, switchWaitMs: 3000.0 }).action, "close_immediately")
  let arm = ss_plan_switch_checkpoint_arm({ hasActive: true, activeChannelId: "c1", selectedChannelId: Some("c1"), checkpointClosed: false, view: "messages", hasToken: true, hasUserId: true, documentHidden: false, nowMs: 100.0, startedAtMs: 50.0, switchWaitMs: 3000.0 })
  assert_eq(arm.action, "arm_timer")
  assert_eq(arm.waitMs, 2950)
  let armZero = ss_plan_switch_checkpoint_arm({ hasActive: true, activeChannelId: "c1", selectedChannelId: Some("c1"), checkpointClosed: false, view: "messages", hasToken: true, hasUserId: true, documentHidden: false, nowMs: 5000.0, startedAtMs: 50.0, switchWaitMs: 3000.0 })
  assert_eq(armZero.waitMs, 0)

  assert_eq(ss_plan_switch_stalled_stage({ hasMessagesMs: false, hasOpeningContext: false, nowMs: 400.0, startedAtMs: 100.0 }).stage, "messages")
  assert_eq(ss_plan_switch_stalled_stage({ hasMessagesMs: true, hasOpeningContext: true, nowMs: 400.0, startedAtMs: 100.0 }).stage, "frame")
  assert_eq(ss_plan_switch_stalled_stage({ hasMessagesMs: true, hasOpeningContext: false, nowMs: 50.0, startedAtMs: 100.0 }).stage, "context")

  let compMismatch = ss_plan_channel_switch_complete({ hasActive: true, activeChannelId: "c1", targetChannelId: "c2", hasPerf: true, documentHidden: false, view: "messages", nowMs: 250.0, startedAtMs: 100.0 })
  assert_false(compMismatch.shouldClear)
  assert_false(compMismatch.shouldReport)
  let compHidden = ss_plan_channel_switch_complete({ hasActive: true, activeChannelId: "c1", targetChannelId: "c1", hasPerf: true, documentHidden: true, view: "messages", nowMs: 250.0, startedAtMs: 100.0 })
  assert_true(compHidden.shouldClear)
  assert_false(compHidden.shouldReport)
  let compOffView = ss_plan_channel_switch_complete({ hasActive: true, activeChannelId: "c1", targetChannelId: "c1", hasPerf: true, documentHidden: false, view: "pages", nowMs: 250.0, startedAtMs: 100.0 })
  assert_true(compOffView.shouldClear)
  assert_false(compOffView.shouldReport)
  let compOk = ss_plan_channel_switch_complete({ hasActive: true, activeChannelId: "c1", targetChannelId: "c1", hasPerf: true, documentHidden: false, view: "messages", nowMs: 250.0, startedAtMs: 100.0 })
  assert_true(compOk.shouldClear)
  assert_true(compOk.shouldReport)
  assert_eq(compOk.visibleMs, 150.0)
  let compClamped = ss_plan_channel_switch_complete({ hasActive: true, activeChannelId: "c1", targetChannelId: "c1", hasPerf: true, documentHidden: false, view: "messages", nowMs: 80.0, startedAtMs: 100.0 })
  assert_true(compClamped.shouldReport)
  assert_eq(compClamped.visibleMs, 0.0)

  assert_eq(ss_compute_switch_approx_count({ hasCatalogMessageCount: true, catalogMessageCount: 4.0, hasCatalogHead: true, catalogHead: 9.0, hasHeldHead: false, heldHead: 0.0, hasHeldWindow: true, heldMessageCount: 6.0 }), 9.0)
  assert_eq(ss_compute_switch_approx_count({ hasCatalogMessageCount: false, catalogMessageCount: 0.0, hasCatalogHead: false, catalogHead: 0.0, hasHeldHead: true, heldHead: 2.0, hasHeldWindow: false, heldMessageCount: 0.0 }), 2.0)

  let openState = ss_derive_opening_frame_state({
    hasSelectedChannelId: true, selectedChannelId: "c1", hasAuthoritativeChannel: true, hasProvisionalChannel: false,
    hasMobileFixture: false, hasUserId: true, enteredChannelId: Some("c0"), cachedWindowStale: true,
    awaitingBundle: true, heldMessageCount: 4, heldIsProvisional: false, hasLocalChanges: false, hasOpeningContext: false,
  })
  assert_true(openState.enteringStaleCachedChannel)
  assert_false(openState.historyRenderAuthorized)
  assert_true(openState.awaitingOpeningMemory)
  let openState2 = ss_derive_opening_frame_state({
    hasSelectedChannelId: true, selectedChannelId: "c1", hasAuthoritativeChannel: true, hasProvisionalChannel: false,
    hasMobileFixture: false, hasUserId: true, enteredChannelId: None, cachedWindowStale: false,
    awaitingBundle: false, heldMessageCount: 0, heldIsProvisional: false, hasLocalChanges: false, hasOpeningContext: false,
  })
  assert_true(openState2.historyRenderAuthorized)
  assert_false(openState2.awaitingOpeningMemory)
  let openStateColdPending = ss_derive_opening_frame_state({
    hasSelectedChannelId: true, selectedChannelId: "c1", hasAuthoritativeChannel: true, hasProvisionalChannel: false,
    hasMobileFixture: false, hasUserId: true, enteredChannelId: None, cachedWindowStale: false,
    awaitingBundle: true, heldMessageCount: 0, heldIsProvisional: false, hasLocalChanges: false, hasOpeningContext: false,
  })
  assert_true(openStateColdPending.awaitingOpeningMemory)

  let over = ss_plan_pointer_row_intent({ eventKind: "over", channelId: "c1", pointerType: "mouse", button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, isRowAction: false, switchTimingIsHitForChannel: false })
  assert_true(over.scheduleDwellPreload)
  let downEmpty = ss_plan_pointer_row_intent({ eventKind: "down", channelId: "", pointerType: "mouse", button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, isRowAction: false, switchTimingIsHitForChannel: false })
  assert_false(downEmpty.preloadImmediately)
  let downRowAction = ss_plan_pointer_row_intent({ eventKind: "down", channelId: "c1", pointerType: "mouse", button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, isRowAction: true, switchTimingIsHitForChannel: false })
  assert_false(downRowAction.noteSwitchIntent)
  assert_false(downRowAction.preloadImmediately)
  let downHit = ss_plan_pointer_row_intent({ eventKind: "down", channelId: "c1", pointerType: "mouse", button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, isRowAction: false, switchTimingIsHitForChannel: true })
  assert_true(downHit.noteSwitchIntent)
  assert_false(downHit.preloadImmediately)

  assert_true(ss_can_stage_fast_frame0_switch({
    channelInState: true, isMobileViewport: false, hasMobileFixture: false, isExtensionCompanion: false,
    currentView: "messages", composingConversation: false, hasSelectedPageId: false,
    channelSpaceId: "sp1", currentSpaceId: Some("sp1"), nextRouteSpaceIdMatchesChannel: true,
    hasDocumentTarget: false, includeUrlHash: false, documentTargetKind: "none", hasNextHash: false,
    hasExistingTargetDraft: false, targetIsThread: false, currentIsThread: false, hasLocalChanges: false,
  }))
  assert_false(ss_can_stage_fast_frame0_switch({
    channelInState: true, isMobileViewport: false, hasMobileFixture: false, isExtensionCompanion: false,
    currentView: "messages", composingConversation: false, hasSelectedPageId: false,
    channelSpaceId: "sp1", currentSpaceId: None, nextRouteSpaceIdMatchesChannel: true,
    hasDocumentTarget: false, includeUrlHash: false, documentTargetKind: "none", hasNextHash: false,
    hasExistingTargetDraft: false, targetIsThread: false, currentIsThread: false, hasLocalChanges: false,
  }))

  assert_false(ss_fast_switch_target_matches_tail({ hasDocumentTarget: false, documentTargetKind: "none", documentTargetBlockId: "", hasTailMessageId: false, tailMessageId: "", hasEffectiveTargetId: false, effectiveTargetId: "" }))
  assert_true(ss_fast_switch_target_matches_tail({ hasDocumentTarget: true, documentTargetKind: "block", documentTargetBlockId: "m9", hasTailMessageId: true, tailMessageId: "m9", hasEffectiveTargetId: true, effectiveTargetId: "m9" }))

  let nav1 = ss_plan_channel_navigation({
    channelId: "c2", channelSpaceId: "sp1", currentSelectedChannelId: Some("c1"), composingConversation: true,
    resolvedAddressKind: "heading", resolvedBlockId: "m1", includeUrlHash: true, hasSequence: true, sequence: 1.0,
    hasChannelHead: true, channelHead: 5.0, lastMessageId: Some("m5"), hasImmediateHistory: true,
    nextRouteSpaceId: Some("sp1"), fastSwitchSnapshotChannelId: None, canStageFastFrame0: true,
  })
  assert_eq(nav1.jumpAction, "queue_heading")
  assert_eq(nav1.switchMode, "stage_fast_frame0")
  assert_eq(nav1.pendingExplicitSpaceId, None)
  let nav2 = ss_plan_channel_navigation({
    channelId: "c2", channelSpaceId: "sp1", currentSelectedChannelId: None, composingConversation: false,
    resolvedAddressKind: "block", resolvedBlockId: "m1", includeUrlHash: false, hasSequence: true, sequence: 1.0,
    hasChannelHead: true, channelHead: 5.0, lastMessageId: None, hasImmediateHistory: false,
    nextRouteSpaceId: None, fastSwitchSnapshotChannelId: None, canStageFastFrame0: false,
  })
  assert_eq(nav2.jumpAction, "cancel")
  assert_true(nav2.stalePreviewTarget)
  assert_eq(nav2.switchMode, "mobile_forward")
  assert_eq(nav2.pendingExplicitSpaceId, Some("sp1"))
  let nav3 = ss_plan_channel_navigation({
    channelId: "c1", channelSpaceId: "sp1", currentSelectedChannelId: Some("c1"), composingConversation: false,
    resolvedAddressKind: "block", resolvedBlockId: "m5", includeUrlHash: true, hasSequence: false, sequence: 0.0,
    hasChannelHead: false, channelHead: 0.0, lastMessageId: Some("m5"), hasImmediateHistory: true,
    nextRouteSpaceId: Some("sp1"), fastSwitchSnapshotChannelId: Some("c1"), canStageFastFrame0: false,
  })
  assert_eq(nav3.jumpAction, "queue_block_explicit")
  assert_eq(nav3.switchMode, "flush_fast_switch")
  let nav4 = ss_plan_channel_navigation({
    channelId: "c1", channelSpaceId: "sp1", currentSelectedChannelId: Some("c1"), composingConversation: false,
    resolvedAddressKind: "block", resolvedBlockId: "m5", includeUrlHash: false, hasSequence: false, sequence: 0.0,
    hasChannelHead: false, channelHead: 0.0, lastMessageId: Some("m5"), hasImmediateHistory: true,
    nextRouteSpaceId: Some("sp1"), fastSwitchSnapshotChannelId: None, canStageFastFrame0: false,
  })
  assert_eq(nav4.jumpAction, "queue_block_preview")
  assert_eq(nav4.switchMode, "direct_commit")
  let nav5 = ss_plan_channel_navigation({
    channelId: "c1", channelSpaceId: "sp1", currentSelectedChannelId: Some("c1"), composingConversation: false,
    resolvedAddressKind: "section", resolvedBlockId: "", includeUrlHash: true, hasSequence: false, sequence: 0.0,
    hasChannelHead: false, channelHead: 0.0, lastMessageId: None, hasImmediateHistory: true,
    nextRouteSpaceId: Some("sp1"), fastSwitchSnapshotChannelId: None, canStageFastFrame0: false,
  })
  assert_eq(nav5.jumpAction, "clear_for_section")
  let nav6 = ss_plan_channel_navigation({
    channelId: "c1", channelSpaceId: "sp1", currentSelectedChannelId: Some("c1"), composingConversation: false,
    resolvedAddressKind: "none", resolvedBlockId: "", includeUrlHash: true, hasSequence: false, sequence: 0.0,
    hasChannelHead: false, channelHead: 0.0, lastMessageId: None, hasImmediateHistory: true,
    nextRouteSpaceId: Some("sp1"), fastSwitchSnapshotChannelId: None, canStageFastFrame0: false,
  })
  assert_eq(nav6.jumpAction, "cancel")

  assert_eq(ss_find_stale_provisional_channels("", [], []), [])
  assert_eq(
    ss_find_stale_provisional_channels(
      "sp1",
      [
        { channelId: "c1", spaceId: "sp1", inRealtime: false },
        { channelId: "c2", spaceId: "sp1", inRealtime: true },
        { channelId: "c3", spaceId: "sp1", inRealtime: false },
      ],
      ["c1"],
    ),
    ["c3"],
  )

  let fg1 = ss_plan_forget_deleted_channel({ channelId: "c1", selectedChannelId: Some("c1"), isExtensionCompanion: true, routeNamedChannelId: Some("c1"), spaceAppPath: Some("/app/sp1") })
  assert_true(fg1.clearSelection)
  assert_true(fg1.announceEmbedClear)
  assert_eq(fg1.redirectPath, "/app/sp1/channels")
  let fg2 = ss_plan_forget_deleted_channel({ channelId: "c1", selectedChannelId: None, isExtensionCompanion: false, routeNamedChannelId: Some("c1"), spaceAppPath: None })
  assert_eq(fg2.redirectPath, "/app")
  let fg3 = ss_plan_forget_deleted_channel({ channelId: "c1", selectedChannelId: None, isExtensionCompanion: false, routeNamedChannelId: None, spaceAppPath: Some("") })
  assert_false(fg3.redirectRoute)

  assert_false(ss_plan_purge_revoked_space({ spaceId: "", channelIdsInSpace: [], cachedChannelIdsInSpace: [], selectedChannelId: None, isExtensionCompanion: false, hasUserId: false, hasActiveTailStore: false, broadcast: false }).shouldPurge)
  let pg = ss_plan_purge_revoked_space({ spaceId: "sp1", channelIdsInSpace: ["c1", "c2"], cachedChannelIdsInSpace: ["c2", "c3"], selectedChannelId: Some("c3"), isExtensionCompanion: true, hasUserId: true, hasActiveTailStore: false, broadcast: true })
  assert_true(pg.shouldPurge)
  assert_eq(pg.affectedChannelIds, ["c1", "c2", "c3"])
  assert_true(pg.clearSelection)
  assert_true(pg.useDirectSpaceCacheDelete)
  assert_false(ss_should_clear_selection_on_provisional_revoke({ channelId: "", selectedChannelId: Some("c1"), inRealtime: false, inChannelsList: false }))
  assert_true(ss_should_clear_selection_on_provisional_revoke({ channelId: "c1", selectedChannelId: Some("c1"), inRealtime: false, inChannelsList: false }))
  assert_false(ss_should_clear_selection_on_provisional_revoke({ channelId: "c1", selectedChannelId: None, inRealtime: false, inChannelsList: false }))
  assert_true(ss_can_prepare_fast_channel_switch({ hasMobileFixture: false, hasUserId: true, hasHeldWindow: true, heldMessageCount: 2, hasOpeningContext: true, cachedStale: false }))
}

///|
test "shell_routing_state: startup gate, focus, workspace load, routing, trace, embed" {
  let sg1 = ss_plan_startup_gate({
    hasToken: true, userId: Some("u1"), view: "messages", routeView: "messages",
    channelKey: Some("ck1"), legacyChannelId: None, exactRouteHistoryId: Some("c1"),
    routeChannelId: None, resolvedSpaceId: Some("sp1"), settledStartupCatalogKey: None,
    hasMobileFixture: false, hasSpacesError: false, spacesAuthorityReady: true, spaceCount: 1,
    hasHistoryError: false, selectedChannelId: Some("c1"), loadingHistory: false,
  })
  assert_true(sg1.isMessagesChannelRoute)
  assert_true(sg1.startupBackgroundReady)
  let sg2 = ss_plan_startup_gate({
    hasToken: true, userId: Some("u1"), view: "messages", routeView: "messages",
    channelKey: None, legacyChannelId: None, exactRouteHistoryId: None,
    routeChannelId: Some("c2"), resolvedSpaceId: Some("sp1"),
    settledStartupCatalogKey: Some("[\"u1\",\"sp1\"]"),
    hasMobileFixture: false, hasSpacesError: false, spacesAuthorityReady: true, spaceCount: 1,
    hasHistoryError: false, selectedChannelId: None, loadingHistory: false,
  })
  assert_true(sg2.startupBackgroundReady)
  let sg3 = ss_plan_startup_gate({
    hasToken: true, userId: Some("u1"), view: "pages", routeView: "pages",
    channelKey: None, legacyChannelId: Some("leg1"), exactRouteHistoryId: Some(""),
    routeChannelId: Some("c2"), resolvedSpaceId: None, settledStartupCatalogKey: None,
    hasMobileFixture: false, hasSpacesError: false, spacesAuthorityReady: true, spaceCount: 0,
    hasHistoryError: false, selectedChannelId: None, loadingHistory: false,
  })
  assert_true(sg3.startupBackgroundReady)
  let sg4 = ss_plan_startup_gate({
    hasToken: false, userId: None, view: "agents", routeView: "agents",
    channelKey: None, legacyChannelId: None, exactRouteHistoryId: None,
    routeChannelId: None, resolvedSpaceId: None, settledStartupCatalogKey: None,
    hasMobileFixture: false, hasSpacesError: false, spacesAuthorityReady: false, spaceCount: 0,
    hasHistoryError: false, selectedChannelId: None, loadingHistory: false,
  })
  assert_eq(sg4.startupGateKey, None)
  let sg5 = ss_plan_startup_gate({
    hasToken: true, userId: Some("u1"), view: "agents", routeView: "agents",
    channelKey: None, legacyChannelId: None, exactRouteHistoryId: None,
    routeChannelId: None, resolvedSpaceId: None, settledStartupCatalogKey: None,
    hasMobileFixture: false, hasSpacesError: false, spacesAuthorityReady: false, spaceCount: 0,
    hasHistoryError: false, selectedChannelId: None, loadingHistory: false,
  })
  assert_eq(sg5.startupGateKey, None)

  let fd1 = ss_plan_focus_dispatch({
    conversationViewOpen: true, selectedChannelCreating: false, selectedChannelId: Some("c1"),
    sameSocket: true, hasLastRequest: true, lastRequestChannelId: Some("c1"),
    relayConnected: true, isMobilePowerClient: false, nowMs: 20000.0, lastMobileLeaveReconcileAtMs: 0.0,
  })
  assert_true(fd1.skipDuplicate)
  assert_true(fd1.immediateDispatch)
  let fd2 = ss_plan_focus_dispatch({
    conversationViewOpen: false, selectedChannelCreating: false, selectedChannelId: Some("c1"),
    sameSocket: false, hasLastRequest: true, lastRequestChannelId: Some("c1"),
    relayConnected: true, isMobilePowerClient: true, nowMs: 20000.0, lastMobileLeaveReconcileAtMs: 0.0,
  })
  assert_true(fd2.leavingFocusedChannel)
  assert_true(fd2.shouldMobileLeaveReconcile)
  let fd3 = ss_plan_focus_dispatch({
    conversationViewOpen: false, selectedChannelCreating: true, selectedChannelId: None,
    sameSocket: true, hasLastRequest: true, lastRequestChannelId: None,
    relayConnected: false, isMobilePowerClient: false, nowMs: 1000.0, lastMobileLeaveReconcileAtMs: 0.0,
  })
  assert_true(fd3.skipDuplicate)

  assert_eq(ss_plan_workspace_load({ hasMobileFixture: true, hasToken: false, spacesPending: false, hasPrimaryError: false, hasProjectsData: false, hasEventsData: false, hasSpacesData: false }).mode, "mobile_fixture")
  assert_eq(ss_plan_workspace_load({ hasMobileFixture: false, hasToken: false, spacesPending: false, hasPrimaryError: false, hasProjectsData: false, hasEventsData: false, hasSpacesData: false }).mode, "signed_out")
  assert_eq(ss_plan_workspace_load({ hasMobileFixture: false, hasToken: true, spacesPending: false, hasPrimaryError: true, hasProjectsData: false, hasEventsData: false, hasSpacesData: false }).mode, "error")
  let wl = ss_plan_workspace_load({ hasMobileFixture: false, hasToken: true, spacesPending: false, hasPrimaryError: false, hasProjectsData: true, hasEventsData: true, hasSpacesData: true })
  assert_eq(wl.mode, "apply_data")
  assert_true(wl.applySpaces)

  let rd1 = ss_plan_route_selection_change({
    prevChannelId: Some("c1"), prevSpaceId: Some("sp1"), prevView: "messages",
    nextChannelId: None, nextSpaceId: None, nextView: "pages",
    hasChannelKey: true, hasLegacyChannelId: false, hasConversationKey: false,
    hasCachedRouteChannel: true, cachedRouteChannelId: Some("c9"),
  })
  assert_true(rd1.routeSelectionChanged)
  assert_true(rd1.appendCachedChannel)
  assert_eq(rd1.effectiveRouteChannelId, Some("c9"))
  let rd2 = ss_plan_route_selection_change({
    prevChannelId: None, prevSpaceId: None, prevView: "messages",
    nextChannelId: Some("c1"), nextSpaceId: None, nextView: "messages",
    hasChannelKey: false, hasLegacyChannelId: false, hasConversationKey: false,
    hasCachedRouteChannel: false, cachedRouteChannelId: None,
  })
  assert_false(rd2.appendCachedChannel)

  assert_false(ss_plan_last_conversation_reopen({ hasUserId: false, alreadyChecked: false, currentLocation: "/app", savedAddress: Some("/app/s/channels/c") }).markChecked)
  assert_false(ss_plan_last_conversation_reopen({ hasUserId: true, alreadyChecked: false, currentLocation: "/app?view=team", savedAddress: Some("/app/s/channels/c") }).shouldReopen)
  assert_true(ss_plan_last_conversation_reopen({ hasUserId: true, alreadyChecked: false, currentLocation: "/app", savedAddress: Some("/app/s/channels/c") }).shouldReopen)
  assert_false(ss_plan_last_conversation_reopen({ hasUserId: true, alreadyChecked: false, currentLocation: "/app", savedAddress: Some("") }).shouldReopen)
  assert_false(ss_plan_last_conversation_reopen({ hasUserId: true, alreadyChecked: false, currentLocation: "/app", savedAddress: None }).shouldReopen)

  assert_false(ss_plan_reopened_conversation_fallback({ reopenedAddress: None, hasHistoryError: true, browserPath: "/app" }).shouldFallback)
  assert_false(ss_plan_reopened_conversation_fallback({ reopenedAddress: Some("/app/s/channels/c"), hasHistoryError: false, browserPath: "/app/s/channels/c" }).shouldFallback)
  assert_eq(ss_plan_reopened_conversation_fallback({ reopenedAddress: Some("/app/s/channels/c"), hasHistoryError: true, browserPath: "/app/s/channels/c" }).listPath, "/app/s/channels")
  assert_eq(ss_plan_reopened_conversation_fallback({ reopenedAddress: Some("noslash"), hasHistoryError: true, browserPath: "noslash" }).listPath, "noslash")

  assert_false(ss_plan_working_space_redirect({ alreadyRedirected: true, spaceIds: ["sp1"], hasRouteSpaceId: false, hasLegacyChannelId: false, routeView: "messages", liveRouteView: "messages", workingSpaceId: Some("sp1"), workingSpaceLoaded: true }).markRedirected)
  assert_false(ss_plan_working_space_redirect({ alreadyRedirected: false, spaceIds: ["sp1"], hasRouteSpaceId: true, hasLegacyChannelId: false, routeView: "messages", liveRouteView: "messages", workingSpaceId: Some("sp1"), workingSpaceLoaded: true }).shouldRedirect)
  assert_false(ss_plan_working_space_redirect({ alreadyRedirected: false, spaceIds: ["sp1"], hasRouteSpaceId: false, hasLegacyChannelId: false, routeView: "messages", liveRouteView: "messages", workingSpaceId: None, workingSpaceLoaded: false }).markRedirected)
  assert_false(ss_plan_working_space_redirect({ alreadyRedirected: false, spaceIds: ["sp1"], hasRouteSpaceId: false, hasLegacyChannelId: false, routeView: "messages", liveRouteView: "messages", workingSpaceId: Some("sp9"), workingSpaceLoaded: true }).shouldRedirect)
  assert_true(ss_plan_working_space_redirect({ alreadyRedirected: false, spaceIds: ["sp1"], hasRouteSpaceId: false, hasLegacyChannelId: false, routeView: "messages", liveRouteView: "messages", workingSpaceId: Some("sp1"), workingSpaceLoaded: true }).shouldRedirect)

  assert_false(ss_plan_canonical_path_sync({ view: "messages", hasCurrentSpaceId: true, location: "/a", canonicalPath: "/a", liveHash: "#h", includeHash: true }).shouldReplace)
  assert_eq(ss_plan_canonical_path_sync({ view: "pages", hasCurrentSpaceId: true, location: "/a", canonicalPath: "/b", liveHash: "#h", includeHash: true }).replaceTarget, "/b#h")
  assert_eq(ss_plan_canonical_path_sync({ view: "agents", hasCurrentSpaceId: true, location: "/a", canonicalPath: "/b", liveHash: "#h", includeHash: false }).replaceTarget, "/b")
  assert_true(ss_view_preserves_return_location("admin"))
  assert_false(ss_view_preserves_return_location("messages"))
  assert_true(ss_should_auto_open_desktop_setup({ hasDesktopBridge: true, hasToken: true, hasSetupStatus: true, hasCompletedAt: false, alreadyAutoOpened: false, hasCurrentSpaceId: true }))

  assert_false(ss_audit_revoked_spaces({ spacesLoaded: false, authorizedSpaceIds: ["s1"], selectedChannelSpaceId: Some("s2"), cachedChannelSpaceIds: ["s2"] }).hasUnauthorizedSelectedSpace)
  assert_true(ss_audit_revoked_spaces({ spacesLoaded: true, authorizedSpaceIds: ["s1"], selectedChannelSpaceId: Some("s2"), cachedChannelSpaceIds: [] }).hasUnauthorizedSelectedSpace)
  assert_eq(ss_audit_revoked_spaces({ spacesLoaded: true, authorizedSpaceIds: ["s1"], selectedChannelSpaceId: None, cachedChannelSpaceIds: ["s1", "s2", "s2", "s3"] }).revokedCachedSpaceIds, ["s2", "s3"])

  assert_false(ss_is_history_cache_shown({ channelId: "c1", selectedChannelId: None, hasChannel: true, channelIsThread: false, channelThreadRootId: None, hasSelectedChannel: false, selectedThreadRootId: None }))
  assert_false(ss_is_history_cache_shown({ channelId: "c1", selectedChannelId: Some(""), hasChannel: true, channelIsThread: false, channelThreadRootId: None, hasSelectedChannel: false, selectedThreadRootId: None }))
  assert_true(ss_is_history_cache_shown({ channelId: "c1", selectedChannelId: Some("c1"), hasChannel: false, channelIsThread: false, channelThreadRootId: None, hasSelectedChannel: false, selectedThreadRootId: None }))
  assert_false(ss_is_history_cache_shown({ channelId: "c2", selectedChannelId: Some("c1"), hasChannel: false, channelIsThread: false, channelThreadRootId: None, hasSelectedChannel: false, selectedThreadRootId: None }))
  assert_true(ss_is_history_cache_shown({ channelId: "t1", selectedChannelId: Some("c1"), hasChannel: true, channelIsThread: true, channelThreadRootId: Some("c1"), hasSelectedChannel: true, selectedThreadRootId: None }))
  assert_false(ss_is_history_cache_shown({ channelId: "t1", selectedChannelId: Some("c1"), hasChannel: true, channelIsThread: true, channelThreadRootId: None, hasSelectedChannel: true, selectedThreadRootId: None }))
  assert_true(ss_is_history_cache_shown({ channelId: "c1", selectedChannelId: Some("t1"), hasChannel: true, channelIsThread: false, channelThreadRootId: None, hasSelectedChannel: false, selectedThreadRootId: None }))
  assert_true(ss_is_history_cache_shown({ channelId: "c1", selectedChannelId: Some("t1"), hasChannel: true, channelIsThread: false, channelThreadRootId: None, hasSelectedChannel: true, selectedThreadRootId: Some("c1") }))
  assert_false(ss_is_history_cache_shown({ channelId: "c1", selectedChannelId: Some("t1"), hasChannel: true, channelIsThread: false, channelThreadRootId: None, hasSelectedChannel: true, selectedThreadRootId: None }))

  assert_true(ss_plan_agent_trace_channel_reconcile({ allowedChannelIds: ["c1"], revalidateAll: false, hasCurrentTarget: true, targetChannelId: Some("c2") }).closeTarget)
  assert_true(ss_plan_agent_trace_channel_reconcile({ allowedChannelIds: ["c1"], revalidateAll: true, hasCurrentTarget: true, targetChannelId: Some("c1") }).bumpRevision)
  assert_false(ss_plan_agent_trace_channel_reconcile({ allowedChannelIds: ["c1"], revalidateAll: false, hasCurrentTarget: true, targetChannelId: None }).closeTarget)
  assert_false(ss_plan_agent_trace_channel_reconcile({ allowedChannelIds: ["c1"], revalidateAll: false, hasCurrentTarget: true, targetChannelId: Some("") }).closeTarget)

  assert_false(ss_plan_agent_trace_invalidate({ affectedChannelIds: [], currentTargetAction: "close", hasCurrentTarget: true, targetChannelId: Some("c1") }).shouldPurgeReplicas)
  assert_false(ss_plan_agent_trace_invalidate({ affectedChannelIds: ["c1"], currentTargetAction: "close", hasCurrentTarget: false, targetChannelId: None }).cancelBootstrap)
  assert_false(ss_plan_agent_trace_invalidate({ affectedChannelIds: ["c1"], currentTargetAction: "close", hasCurrentTarget: true, targetChannelId: Some("c2") }).cancelBootstrap)
  assert_true(ss_plan_agent_trace_invalidate({ affectedChannelIds: ["c1"], currentTargetAction: "close", hasCurrentTarget: true, targetChannelId: Some("c1") }).closeTarget)
  assert_true(ss_plan_agent_trace_invalidate({ affectedChannelIds: ["c1"], currentTargetAction: "reload", hasCurrentTarget: true, targetChannelId: None }).bumpRevision)
  assert_true(ss_plan_agent_trace_invalidate({ affectedChannelIds: ["c1"], currentTargetAction: "close", hasCurrentTarget: true, targetChannelId: Some("") }).bumpRevision)

  assert_true(ss_can_prewarm_older_history({ hasToken: true, hasSelectedChannelId: true, conversationViewOpen: true, loadingHistory: false, hasOlderMessages: true, hasBeforePosition: true, canPrefetchInBackground: true, historyChannelMatchesSelected: true, openingVisible: true, provisional: false, awaitingOpeningMemory: false }))
  assert_false(ss_can_prewarm_older_history({ hasToken: true, hasSelectedChannelId: true, conversationViewOpen: true, loadingHistory: false, hasOlderMessages: true, hasBeforePosition: true, canPrefetchInBackground: true, historyChannelMatchesSelected: true, openingVisible: false, provisional: false, awaitingOpeningMemory: false }))
  assert_false(ss_can_prewarm_older_history({ hasToken: true, hasSelectedChannelId: true, conversationViewOpen: true, loadingHistory: false, hasOlderMessages: true, hasBeforePosition: true, canPrefetchInBackground: true, historyChannelMatchesSelected: true, openingVisible: true, provisional: true, awaitingOpeningMemory: false }))
  assert_false(ss_can_prewarm_older_history({ hasToken: true, hasSelectedChannelId: true, conversationViewOpen: true, loadingHistory: false, hasOlderMessages: true, hasBeforePosition: true, canPrefetchInBackground: true, historyChannelMatchesSelected: true, openingVisible: true, provisional: false, awaitingOpeningMemory: true }))
  let ed = ss_derive_embed_display_state({ isExtensionCompanion: true, isExtensionInlinePopover: false, hasSelectedChannel: true, historyRenderAuthorized: true, historyLength: 0, hasOutgoingForSelected: false, creatingChannelCount: 1, pendingOutgoingCount: 2 })
  assert_eq(ed.pendingSendCount, 3)
  assert_true(ed.announceChannelDisplayed)

  let vc = ss_plan_app_view_change({ nextView: "agents", currentView: "messages", hasSelectedPageId: false, isMobileViewport: false })
  assert_true(vc.keepSelectedPage)
  assert_true(vc.clearSelectedChannel)

  assert_eq(ss_plan_open_human_profile({ targetUserId: Some("u2"), currentUserId: Some("u1"), targetSpaceId: Some("sp2"), currentSpaceId: Some("sp1") }).switchSpaceId, "sp2")
  assert_eq(ss_plan_open_human_profile({ targetUserId: Some("u1"), currentUserId: Some("u1"), targetSpaceId: Some("sp1"), currentSpaceId: Some("sp1") }).profileUserId, None)
  assert_eq(ss_plan_open_human_profile({ targetUserId: Some(""), currentUserId: None, targetSpaceId: Some(""), currentSpaceId: None }).useChangeAppView, true)
  assert_eq(ss_plan_open_human_profile({ targetUserId: Some("u2"), currentUserId: None, targetSpaceId: Some("sp2"), currentSpaceId: None }).profileUserId, Some("u2"))
  assert_eq(ss_plan_open_human_profile({ targetUserId: None, currentUserId: None, targetSpaceId: None, currentSpaceId: None }).useChangeAppView, true)

  assert_false(ss_plan_remote_history_apply({ incomingCount: 0, hasClientMessageId: false, hasFirstConfirmedId: false, hasUserId: true, isSelectedChannel: true, anyBeforeHeldCursor: false }).shouldApply)
  assert_true(ss_plan_remote_history_apply({ incomingCount: 1, hasClientMessageId: true, hasFirstConfirmedId: true, hasUserId: true, isSelectedChannel: true, anyBeforeHeldCursor: true }).mapClientMessageId)
}

///|
test "timeline_coordinator: refs, scroll, layout pre-jump, jump outcome, tail scroll, unsent, older" {
  let refs = ss_resolve_referenced_channel_indices(
    Some("c1"),
    [
      { isAgent: true, originChannelId: Some("c2"), relaySourceChannelId: Some("c3") },
      { isAgent: false, originChannelId: Some("c4"), relaySourceChannelId: None },
    ],
    [
      { id: "c1", isThread: false, threadRootChannelId: None },
      { id: "t1", isThread: true, threadRootChannelId: Some("c1") },
      { id: "c2", isThread: false, threadRootChannelId: None },
      { id: "c3", isThread: false, threadRootChannelId: None },
      { id: "c4", isThread: false, threadRootChannelId: None },
    ],
  )
  assert_eq(refs, [1, 2, 3])
  assert_eq(ss_resolve_referenced_channel_indices(None, [], [{ id: "t1", isThread: true, threadRootChannelId: None }]), [])

  assert_true(ss_plan_timeline_scroll_position_change({ timelineActive: false, pinned: false, standsWhereLanded: false, hasPendingChannelScroll: false, nowMs: 0.0, bottomStickUntilMs: 0.0 }).ignore)
  assert_true(ss_plan_timeline_scroll_position_change({ timelineActive: true, pinned: false, standsWhereLanded: true, hasPendingChannelScroll: false, nowMs: 0.0, bottomStickUntilMs: 0.0 }).ignore)
  assert_true(ss_plan_timeline_scroll_position_change({ timelineActive: true, pinned: true, standsWhereLanded: false, hasPendingChannelScroll: true, nowMs: 0.0, bottomStickUntilMs: 0.0 }).ignore)
  assert_true(ss_plan_timeline_scroll_position_change({ timelineActive: true, pinned: false, standsWhereLanded: false, hasPendingChannelScroll: true, nowMs: 0.0, bottomStickUntilMs: 0.0 }).clearBottomStick)
  assert_true(ss_plan_timeline_scroll_position_change({ timelineActive: true, pinned: false, standsWhereLanded: false, hasPendingChannelScroll: false, nowMs: 500.0, bottomStickUntilMs: 100.0 }).runStickCleanup)
  assert_true(ss_should_hold_timeline_bottom({ hasRoot: true, hasEditorAboveReplies: false, underfilledSpacerHeight: 0.0, selectedChannelMatches: true, hasHash: false, hasPendingJump: false, hasLiveDocAddress: false, pinnedToBottom: true }))

  assert_eq(ss_plan_timeline_layout_pre_jump({ hasSelectedChannelId: false, selectedChannelId: "", pendingChannelScrollChannelId: None, hasPendingJumpForChannel: false, pendingJumpMessageId: "", pendingJumpSource: "", liveDocAddressKind: "none", hasOpeningEditTarget: false, openingEditMessageId: "", hasOpeningEditSequence: false, hasOlderMessages: false, openingEditInTimeline: false, loadingWorkspace: false, loadingHistory: false, timelineLength: 1, hasScrollRoot: true, timelineBelongsToSelected: true, hasLatestTimelineItemId: true, lastTargetChannelId: None, lastTargetItemId: "", latestTimelineItemId: "m1", previousTimelineLength: 0, hasOpeningEditAttr: false, isTailMessage: false, isSupersededPreview: false }).action, "return_early")
  assert_eq(ss_plan_timeline_layout_pre_jump({ hasSelectedChannelId: true, selectedChannelId: "c1", pendingChannelScrollChannelId: None, hasPendingJumpForChannel: false, pendingJumpMessageId: "", pendingJumpSource: "", liveDocAddressKind: "section", hasOpeningEditTarget: false, openingEditMessageId: "", hasOpeningEditSequence: false, hasOlderMessages: false, openingEditInTimeline: false, loadingWorkspace: false, loadingHistory: false, timelineLength: 1, hasScrollRoot: true, timelineBelongsToSelected: true, hasLatestTimelineItemId: true, lastTargetChannelId: None, lastTargetItemId: "", latestTimelineItemId: "m1", previousTimelineLength: 0, hasOpeningEditAttr: false, isTailMessage: false, isSupersededPreview: false }).action, "return_early")
  assert_eq(ss_plan_timeline_layout_pre_jump({ hasSelectedChannelId: true, selectedChannelId: "c1", pendingChannelScrollChannelId: Some("c1"), hasPendingJumpForChannel: false, pendingJumpMessageId: "", pendingJumpSource: "", liveDocAddressKind: "none", hasOpeningEditTarget: true, openingEditMessageId: "m2", hasOpeningEditSequence: true, hasOlderMessages: true, openingEditInTimeline: false, loadingWorkspace: false, loadingHistory: false, timelineLength: 1, hasScrollRoot: true, timelineBelongsToSelected: true, hasLatestTimelineItemId: true, lastTargetChannelId: None, lastTargetItemId: "", latestTimelineItemId: "m1", previousTimelineLength: 0, hasOpeningEditAttr: false, isTailMessage: false, isSupersededPreview: false }).action, "queue_preview_edit")
  assert_eq(ss_plan_timeline_layout_pre_jump({ hasSelectedChannelId: true, selectedChannelId: "c1", pendingChannelScrollChannelId: Some("c1"), hasPendingJumpForChannel: false, pendingJumpMessageId: "", pendingJumpSource: "", liveDocAddressKind: "none", hasOpeningEditTarget: false, openingEditMessageId: "", hasOpeningEditSequence: false, hasOlderMessages: false, openingEditInTimeline: false, loadingWorkspace: true, loadingHistory: false, timelineLength: 1, hasScrollRoot: true, timelineBelongsToSelected: true, hasLatestTimelineItemId: true, lastTargetChannelId: None, lastTargetItemId: "", latestTimelineItemId: "m1", previousTimelineLength: 0, hasOpeningEditAttr: false, isTailMessage: false, isSupersededPreview: false }).action, "return_early")
  assert_eq(ss_plan_timeline_layout_pre_jump({ hasSelectedChannelId: true, selectedChannelId: "c1", pendingChannelScrollChannelId: None, hasPendingJumpForChannel: false, pendingJumpMessageId: "", pendingJumpSource: "", liveDocAddressKind: "none", hasOpeningEditTarget: false, openingEditMessageId: "", hasOpeningEditSequence: false, hasOlderMessages: false, openingEditInTimeline: false, loadingWorkspace: false, loadingHistory: false, timelineLength: 1, hasScrollRoot: true, timelineBelongsToSelected: true, hasLatestTimelineItemId: false, lastTargetChannelId: None, lastTargetItemId: "", latestTimelineItemId: "", previousTimelineLength: 0, hasOpeningEditAttr: false, isTailMessage: false, isSupersededPreview: false }).action, "return_early")
  assert_eq(ss_plan_timeline_layout_pre_jump({ hasSelectedChannelId: true, selectedChannelId: "c1", pendingChannelScrollChannelId: Some("c1"), hasPendingJumpForChannel: true, pendingJumpMessageId: "m1", pendingJumpSource: "preview", liveDocAddressKind: "none", hasOpeningEditTarget: false, openingEditMessageId: "", hasOpeningEditSequence: false, hasOlderMessages: false, openingEditInTimeline: false, loadingWorkspace: false, loadingHistory: false, timelineLength: 1, hasScrollRoot: true, timelineBelongsToSelected: true, hasLatestTimelineItemId: true, lastTargetChannelId: Some("c1"), lastTargetItemId: "m1", latestTimelineItemId: "m1", previousTimelineLength: 0, hasOpeningEditAttr: true, isTailMessage: false, isSupersededPreview: false }).action, "cancel_preview_and_continue")
  assert_eq(ss_plan_timeline_layout_pre_jump({ hasSelectedChannelId: true, selectedChannelId: "c1", pendingChannelScrollChannelId: None, hasPendingJumpForChannel: false, pendingJumpMessageId: "", pendingJumpSource: "", liveDocAddressKind: "none", hasOpeningEditTarget: false, openingEditMessageId: "", hasOpeningEditSequence: false, hasOlderMessages: false, openingEditInTimeline: false, loadingWorkspace: false, loadingHistory: false, timelineLength: 1, hasScrollRoot: true, timelineBelongsToSelected: true, hasLatestTimelineItemId: true, lastTargetChannelId: None, lastTargetItemId: "", latestTimelineItemId: "m1", previousTimelineLength: 0, hasOpeningEditAttr: false, isTailMessage: false, isSupersededPreview: false }).action, "try_land_jump")

  assert_eq(ss_plan_timeline_jump_outcome({ jumpOutcome: "opening", hasPendingJumpForChannel: true, pendingJumpMatchesCurrent: true, scrollMatchesSelected: true, hasJumpTargetMessageId: true, shouldHighlight: true, isHeadingTarget: false, targetIsLoaded: false, hasEvidenceSequence: false, evidenceSequence: 0.0, hasEarliestLoaded: false, earliestLoaded: 0.0, pendingJumpSource: "", seekState: "none", hasOlderMessages: false, olderLoading: false, olderLoadFailed: false, loadingHistory: false, loadingWorkspace: false, historyRefreshInFlight: false, timelineLength: 1 }).action, "return_early")
  assert_eq(ss_plan_timeline_jump_outcome({ jumpOutcome: "settling", hasPendingJumpForChannel: true, pendingJumpMatchesCurrent: true, scrollMatchesSelected: true, hasJumpTargetMessageId: true, shouldHighlight: true, isHeadingTarget: false, targetIsLoaded: false, hasEvidenceSequence: false, evidenceSequence: 0.0, hasEarliestLoaded: false, earliestLoaded: 0.0, pendingJumpSource: "", seekState: "none", hasOlderMessages: false, olderLoading: false, olderLoadFailed: false, loadingHistory: false, loadingWorkspace: false, historyRefreshInFlight: false, timelineLength: 1 }).action, "settle_jump")
  assert_eq(ss_plan_timeline_jump_outcome({ jumpOutcome: "settling", hasPendingJumpForChannel: false, pendingJumpMatchesCurrent: false, scrollMatchesSelected: false, hasJumpTargetMessageId: false, shouldHighlight: false, isHeadingTarget: false, targetIsLoaded: false, hasEvidenceSequence: false, evidenceSequence: 0.0, hasEarliestLoaded: false, earliestLoaded: 0.0, pendingJumpSource: "", seekState: "none", hasOlderMessages: false, olderLoading: false, olderLoadFailed: false, loadingHistory: false, loadingWorkspace: false, historyRefreshInFlight: false, timelineLength: 1 }).action, "return_early")
  assert_eq(ss_plan_timeline_jump_outcome({ jumpOutcome: "landed", hasPendingJumpForChannel: true, pendingJumpMatchesCurrent: true, scrollMatchesSelected: true, hasJumpTargetMessageId: true, shouldHighlight: true, isHeadingTarget: false, targetIsLoaded: true, hasEvidenceSequence: false, evidenceSequence: 0.0, hasEarliestLoaded: false, earliestLoaded: 0.0, pendingJumpSource: "", seekState: "none", hasOlderMessages: false, olderLoading: false, olderLoadFailed: false, loadingHistory: false, loadingWorkspace: false, historyRefreshInFlight: false, timelineLength: 1 }).armHighlight, true)
  assert_eq(ss_plan_timeline_jump_outcome({ jumpOutcome: "not_found", hasPendingJumpForChannel: false, pendingJumpMatchesCurrent: false, scrollMatchesSelected: false, hasJumpTargetMessageId: false, shouldHighlight: false, isHeadingTarget: false, targetIsLoaded: false, hasEvidenceSequence: false, evidenceSequence: 0.0, hasEarliestLoaded: false, earliestLoaded: 0.0, pendingJumpSource: "", seekState: "none", hasOlderMessages: false, olderLoading: false, olderLoadFailed: false, loadingHistory: false, loadingWorkspace: false, historyRefreshInFlight: false, timelineLength: 1 }).action, "fallthrough_scroll")
  assert_eq(ss_plan_timeline_jump_outcome({ jumpOutcome: "not_found", hasPendingJumpForChannel: true, pendingJumpMatchesCurrent: true, scrollMatchesSelected: false, hasJumpTargetMessageId: true, shouldHighlight: false, isHeadingTarget: false, targetIsLoaded: false, hasEvidenceSequence: true, evidenceSequence: 5.0, hasEarliestLoaded: true, earliestLoaded: 10.0, pendingJumpSource: "explicit", seekState: "none", hasOlderMessages: true, olderLoading: false, olderLoadFailed: false, loadingHistory: false, loadingWorkspace: false, historyRefreshInFlight: false, timelineLength: 1 }).action, "seek_sequence")
  assert_eq(ss_plan_timeline_jump_outcome({ jumpOutcome: "not_found", hasPendingJumpForChannel: true, pendingJumpMatchesCurrent: true, scrollMatchesSelected: false, hasJumpTargetMessageId: true, shouldHighlight: false, isHeadingTarget: false, targetIsLoaded: false, hasEvidenceSequence: true, evidenceSequence: 5.0, hasEarliestLoaded: true, earliestLoaded: 10.0, pendingJumpSource: "explicit", seekState: "in_flight", hasOlderMessages: true, olderLoading: false, olderLoadFailed: false, loadingHistory: false, loadingWorkspace: false, historyRefreshInFlight: false, timelineLength: 1 }).action, "return_early")
  assert_eq(ss_plan_timeline_jump_outcome({ jumpOutcome: "not_found", hasPendingJumpForChannel: true, pendingJumpMatchesCurrent: true, scrollMatchesSelected: false, hasJumpTargetMessageId: true, shouldHighlight: false, isHeadingTarget: false, targetIsLoaded: false, hasEvidenceSequence: false, evidenceSequence: 0.0, hasEarliestLoaded: false, earliestLoaded: 0.0, pendingJumpSource: "", seekState: "attempted", hasOlderMessages: true, olderLoading: false, olderLoadFailed: false, loadingHistory: false, loadingWorkspace: false, historyRefreshInFlight: false, timelineLength: 1 }).action, "load_older")
  assert_eq(ss_plan_timeline_jump_outcome({ jumpOutcome: "not_found", hasPendingJumpForChannel: true, pendingJumpMatchesCurrent: true, scrollMatchesSelected: false, hasJumpTargetMessageId: true, shouldHighlight: false, isHeadingTarget: false, targetIsLoaded: false, hasEvidenceSequence: false, evidenceSequence: 0.0, hasEarliestLoaded: false, earliestLoaded: 0.0, pendingJumpSource: "", seekState: "attempted", hasOlderMessages: true, olderLoading: true, olderLoadFailed: false, loadingHistory: false, loadingWorkspace: false, historyRefreshInFlight: false, timelineLength: 1 }).action, "return_early")
  assert_eq(ss_plan_timeline_jump_outcome({ jumpOutcome: "not_found", hasPendingJumpForChannel: true, pendingJumpMatchesCurrent: true, scrollMatchesSelected: false, hasJumpTargetMessageId: true, shouldHighlight: false, isHeadingTarget: false, targetIsLoaded: false, hasEvidenceSequence: false, evidenceSequence: 0.0, hasEarliestLoaded: false, earliestLoaded: 0.0, pendingJumpSource: "", seekState: "attempted", hasOlderMessages: false, olderLoading: false, olderLoadFailed: false, loadingHistory: true, loadingWorkspace: false, historyRefreshInFlight: false, timelineLength: 1 }).action, "return_early")
  assert_eq(ss_plan_timeline_jump_outcome({ jumpOutcome: "not_found", hasPendingJumpForChannel: true, pendingJumpMatchesCurrent: true, scrollMatchesSelected: false, hasJumpTargetMessageId: true, shouldHighlight: false, isHeadingTarget: false, targetIsLoaded: false, hasEvidenceSequence: false, evidenceSequence: 0.0, hasEarliestLoaded: false, earliestLoaded: 0.0, pendingJumpSource: "", seekState: "attempted", hasOlderMessages: false, olderLoading: false, olderLoadFailed: false, loadingHistory: false, loadingWorkspace: false, historyRefreshInFlight: false, timelineLength: 1 }).action, "abandon_jump")
  assert_eq(ss_plan_timeline_jump_outcome({ jumpOutcome: "not_found", hasPendingJumpForChannel: true, pendingJumpMatchesCurrent: true, scrollMatchesSelected: false, hasJumpTargetMessageId: true, shouldHighlight: false, isHeadingTarget: false, targetIsLoaded: true, hasEvidenceSequence: false, evidenceSequence: 0.0, hasEarliestLoaded: false, earliestLoaded: 0.0, pendingJumpSource: "", seekState: "none", hasOlderMessages: false, olderLoading: false, olderLoadFailed: false, loadingHistory: false, loadingWorkspace: false, historyRefreshInFlight: false, timelineLength: 1 }).action, "settle_jump")
  assert_eq(ss_plan_timeline_jump_outcome({ jumpOutcome: "not_found", hasPendingJumpForChannel: true, pendingJumpMatchesCurrent: true, scrollMatchesSelected: false, hasJumpTargetMessageId: true, shouldHighlight: false, isHeadingTarget: false, targetIsLoaded: true, hasEvidenceSequence: false, evidenceSequence: 0.0, hasEarliestLoaded: false, earliestLoaded: 0.0, pendingJumpSource: "", seekState: "none", hasOlderMessages: false, olderLoading: false, olderLoadFailed: false, loadingHistory: true, loadingWorkspace: false, historyRefreshInFlight: false, timelineLength: 1 }).action, "return_early")

  assert_eq(ss_plan_timeline_tail_scroll({ matchesOpeningFocusOrEditorAbove: true, nowMs: 0.0, bottomStickUntilMs: 0.0, scrollMatchesSelected: false, tailChanged: false, channelChanged: false, timelineRehydrated: false, pinnedToBottom: true, bottomStickMs: 1200.0 }).action, "yield_to_editor")
  assert_eq(ss_plan_timeline_tail_scroll({ matchesOpeningFocusOrEditorAbove: false, nowMs: 100.0, bottomStickUntilMs: 0.0, scrollMatchesSelected: true, tailChanged: false, channelChanged: false, timelineRehydrated: false, pinnedToBottom: true, bottomStickMs: 1200.0 }).action, "land_pending_open")
  let ftLive = ss_plan_timeline_tail_scroll({ matchesOpeningFocusOrEditorAbove: false, nowMs: 100.0, bottomStickUntilMs: 0.0, scrollMatchesSelected: false, tailChanged: true, channelChanged: false, timelineRehydrated: false, pinnedToBottom: true, bottomStickMs: 1200.0 })
  assert_eq(ftLive.action, "follow_tail")
  assert_false(ftLive.scrollBottomNow)
  let ftCold = ss_plan_timeline_tail_scroll({ matchesOpeningFocusOrEditorAbove: false, nowMs: 100.0, bottomStickUntilMs: 0.0, scrollMatchesSelected: false, tailChanged: true, channelChanged: true, timelineRehydrated: false, pinnedToBottom: true, bottomStickMs: 1200.0 })
  assert_true(ftCold.scrollBottomNow)
  assert_eq(ss_plan_timeline_tail_scroll({ matchesOpeningFocusOrEditorAbove: false, nowMs: 500.0, bottomStickUntilMs: 0.0, scrollMatchesSelected: false, tailChanged: false, channelChanged: false, timelineRehydrated: true, pinnedToBottom: false, bottomStickMs: 1200.0 }).action, "restore_scroll_top")
  assert_eq(ss_plan_timeline_tail_scroll({ matchesOpeningFocusOrEditorAbove: false, nowMs: 500.0, bottomStickUntilMs: 0.0, scrollMatchesSelected: false, tailChanged: false, channelChanged: false, timelineRehydrated: false, pinnedToBottom: false, bottomStickMs: 1200.0 }).action, "noop")

  assert_eq(ss_plan_timeline_unsent_action({ hasLocalSave: true, hasChannelId: true, hasMessageId: true, action: "retry", localStatus: "saving", localFailure: "", hasRecalledAt: false }).route, "ignore")
  assert_eq(ss_plan_timeline_unsent_action({ hasLocalSave: true, hasChannelId: true, hasMessageId: true, action: "discard", localStatus: "failed", localFailure: "merge", hasRecalledAt: false }).route, "discard_local")
  assert_eq(ss_plan_timeline_unsent_action({ hasLocalSave: true, hasChannelId: true, hasMessageId: true, action: "retry", localStatus: "failed", localFailure: "temporary", hasRecalledAt: true }).route, "retry_local_recall")
  assert_eq(ss_plan_timeline_unsent_action({ hasLocalSave: true, hasChannelId: true, hasMessageId: true, action: "retry", localStatus: "failed", localFailure: "temporary", hasRecalledAt: false }).route, "retry_local_edit")
  assert_eq(ss_plan_timeline_unsent_action({ hasLocalSave: false, hasChannelId: true, hasMessageId: true, action: "retry", localStatus: "", localFailure: "", hasRecalledAt: false }).route, "resolve_outgoing")

  assert_false(ss_plan_thread_root_context({ hasSelectedChannel: false, selectedIsThread: true, parentChannelId: Some("p"), rootMessageId: Some("r"), rootAlreadyInThreadHistory: false }).shouldBuild)
  assert_false(ss_plan_thread_root_context({ hasSelectedChannel: true, selectedIsThread: true, parentChannelId: None, rootMessageId: Some("r"), rootAlreadyInThreadHistory: false }).shouldBuild)
  assert_false(ss_plan_thread_root_context({ hasSelectedChannel: true, selectedIsThread: true, parentChannelId: Some(""), rootMessageId: Some("r"), rootAlreadyInThreadHistory: false }).shouldBuild)
  assert_false(ss_plan_thread_root_context({ hasSelectedChannel: true, selectedIsThread: true, parentChannelId: Some("p"), rootMessageId: None, rootAlreadyInThreadHistory: false }).shouldBuild)
  assert_false(ss_plan_thread_root_context({ hasSelectedChannel: true, selectedIsThread: true, parentChannelId: Some("p"), rootMessageId: Some(""), rootAlreadyInThreadHistory: false }).shouldBuild)
  assert_false(ss_plan_thread_root_context({ hasSelectedChannel: true, selectedIsThread: true, parentChannelId: Some("p"), rootMessageId: Some("r"), rootAlreadyInThreadHistory: true }).shouldBuild)
  assert_true(ss_plan_thread_root_context({ hasSelectedChannel: true, selectedIsThread: true, parentChannelId: Some("p"), rootMessageId: Some("r"), rootAlreadyInThreadHistory: false }).shouldBuild)

  assert_eq(ss_plan_timeline_row_overlay({ hasLocal: true, hasFlushId: true, localStatus: "saving", localFailure: "", hasBaseBody: false, rebaseConflict: false, isWriting: false }).localSave, "flushing")
  assert_true(ss_plan_timeline_row_overlay({ hasLocal: true, hasFlushId: false, localStatus: "failed", localFailure: "conflict", hasBaseBody: true, rebaseConflict: false, isWriting: false }).showConflictingBody)
  assert_eq(ss_plan_timeline_row_overlay({ hasLocal: false, hasFlushId: false, localStatus: "", localFailure: "", hasBaseBody: false, rebaseConflict: false, isWriting: true }).mode, "writing")
  assert_eq(ss_plan_timeline_row_overlay({ hasLocal: false, hasFlushId: false, localStatus: "", localFailure: "", hasBaseBody: false, rebaseConflict: false, isWriting: false }).mode, "none")

  assert_eq(ss_plan_older_history_load({ hasToken: false, hasSelectedChannel: true, historyLength: 1, hasOlderMessages: true, inFlightSameChannel: false, hasStagedPage: false, scrollingMovesNoRows: false, hasScrollRoot: false, olderLoadFailed: false }).action, "skip")
  assert_eq(ss_plan_older_history_load({ hasToken: true, hasSelectedChannel: true, historyLength: 1, hasOlderMessages: true, inFlightSameChannel: false, hasStagedPage: true, scrollingMovesNoRows: false, hasScrollRoot: true, olderLoadFailed: false }).action, "commit_staged_sync")
  assert_eq(ss_plan_older_history_load({ hasToken: true, hasSelectedChannel: true, historyLength: 1, hasOlderMessages: true, inFlightSameChannel: false, hasStagedPage: false, scrollingMovesNoRows: false, hasScrollRoot: true, olderLoadFailed: true }).action, "fetch_async")
  assert_true(ss_plan_older_page_commit({ hasOpenBundle: true, hasUserId: true, hasOlderCursor: true, hasMore: true, cursorAdvanced: false, hasServerContentRevision: false }).noProgress)
  let js = ss_plan_jump_seek({ hasToken: true, selectedMatchesChannel: true, hasPendingJump: true, pendingMatchesRequest: true, pendingMatchesChannel: true, pendingMatchesMessage: true, sequence: 41.0 })
  assert_true(js.canSeek)
  assert_eq(js.beforeSequence, 42.0)
}
