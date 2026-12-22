"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const ce = require("#mbt/component_engines");

test("component_engines: floating_cursor_flags & util coverage", () => {
  assert.equal(ce.fcfParsePixelLimit("120px"), 120);
  assert.equal(ce.fcfParsePixelLimit("  +42.5 "), 42.5);
  assert.equal(ce.fcfParsePixelLimit("1.5e2"), 150);
  assert.equal(ce.fcfParsePixelLimit("1.5e+1"), 15);
  assert.equal(ce.fcfParsePixelLimit("1.5e-1"), 0.15);
  assert.equal(ce.fcfParsePixelLimit("-5px"), -1);
  assert.equal(ce.fcfParsePixelLimit(""), -1);
  assert.equal(ce.fcfParsePixelLimit("abc"), -1);
  assert.equal(ce.fcfParsePixelLimit("12e"), 12);

  assert.deepEqual(ce.fcfComputeFlagLimits([], [], [], 400, 6), []);
  assert.deepEqual(ce.fcfComputeFlagLimits([80], [false], [0], 400, 6), [400]);
  assert.deepEqual(ce.fcfComputeFlagLimits([50, 300], [false, true], [0, 100], 400, 6).length, 2);
  assert.deepEqual(ce.fcfComputeFlagLimits([200, 200, 200], [false, false, false], [0, 0, 0], 10, 6), [0, 0, 0]);
  assert.deepEqual(ce.fcfComputeFlagLimits([30, 30, 30], [false, false, false], [0, 0, 0], 400, -1).length, 3);
  assert.deepEqual(ce.fcfComputeFlagLimits([100, 50], [false, false], [0, 0], -5, 6), [0, 0]);

  assert.equal(JSON.parse(ce.fcfResolveDesktopMarginMode(100, 300, 6)).mode, "label");
  assert.equal(JSON.parse(ce.fcfResolveDesktopMarginMode(100, 140, 6)).mode, "avatar");
  assert.equal(JSON.parse(ce.fcfResolveDesktopMarginMode(100, 110, 6)).mode, "avatar");

  assert.equal(JSON.parse(ce.fcfDecideMobileInlineRow(JSON.stringify({
    start: 10, rowRight: 300, outerRight: 350, flagCount: 1, isCardOrScroll: false, reserveRail: true, maxRightClamp: 290, gap: 6,
  }))).inline, true);
  assert.equal(JSON.parse(ce.fcfDecideMobileInlineRow(JSON.stringify({
    start: 250, rowRight: 280, outerRight: 350, flagCount: 2, isCardOrScroll: true, reserveRail: false, gap: 6,
  }))).inline, false);
  assert.equal(JSON.parse(ce.fcfDecideMobileInlineRow(JSON.stringify({
    start: 10, rowRight: 300, outerRight: 350, flagCount: 0, isCardOrScroll: false, reserveRail: false, gap: 6,
  }))).inline, false);

  // Mobile layout: inline + nearFallback forced to fallback + direct fallback + suggestion overlap
  const mob = JSON.parse(ce.fcfPlanLayout(JSON.stringify({
    isMobileRail: true, outerRight: 360, gap: 6, hasSuggestion: true,
    suggestionTop: 100, suggestionBottom: 140, suggestionLeft: 260,
    flags: [
      { clipId: 0, x: 10, y: 110, height: 20, width: 80, lineTextRight: 40, linePlacement: "single-line-end", rowLeft: 0, rowWidth: 300, isCardOrScroll: false, isStrip: false, inStrip: false },
      { clipId: 0, x: 20, y: 111, height: 20, width: 80, lineTextRight: 45, linePlacement: "single-line-end", rowLeft: 0, rowWidth: 300, isCardOrScroll: false, isStrip: false, inStrip: false },
      { clipId: 1, x: 280, y: 120, height: 20, width: 80, lineTextRight: 290, linePlacement: "mid-line", rowLeft: 0, rowWidth: 300, isCardOrScroll: false, isStrip: false, inStrip: false },
      { clipId: 2, x: 205, y: 125, height: 20, width: 80, lineTextRight: 215, linePlacement: "single-line-end", rowLeft: 0, rowWidth: 260, isCardOrScroll: false, isStrip: false, inStrip: false },
      { clipId: 3, x: 10, y: 250, height: 20, width: 80, lineTextRight: 40, linePlacement: "single-line-end", rowLeft: 0, rowWidth: 300, isCardOrScroll: false, isStrip: false, inStrip: false },
      "bad",
    ],
  })));
  assert.ok(mob.placeRows.length >= 1);
  assert.ok(mob.fallbackFlags.length >= 1);

  // Desktop layout: card-strip, card-non-strip, single-line-end, inline clearLeft, margin fallback
  const desk = JSON.parse(ce.fcfPlanLayout(JSON.stringify({
    isMobileRail: false, outerRight: 900, gap: 6,
    flags: [
      { clipId: 0, x: 10, y: 10, height: 20, width: 80, lineTextRight: 50, linePlacement: "single-line-end", rowLeft: 0, rowWidth: 400, isCardOrScroll: true, isStrip: false, inStrip: true },
      { clipId: 1, x: 10, y: 30, height: 20, width: 80, lineTextRight: 50, linePlacement: "single-line-end", rowLeft: 0, rowWidth: 400, isCardOrScroll: true, isStrip: false, inStrip: false },
      { clipId: 2, x: 10, y: 60, height: 20, width: 80, lineTextRight: 50, linePlacement: "single-line-end", rowLeft: 0, rowWidth: 400, isCardOrScroll: false, isStrip: false, inStrip: false },
      { clipId: 3, x: 10, y: 90, height: 20, width: 80, lineTextRight: 100, linePlacement: "wrapped-line-end", rowLeft: 0, rowWidth: 400, isCardOrScroll: false, isStrip: false, inStrip: false },
      { clipId: 4, x: 380, y: 120, height: 20, width: 80, lineTextRight: 410, linePlacement: "mid-line", rowLeft: 0, rowWidth: 400, isCardOrScroll: false, isStrip: false, inStrip: false },
      { clipId: 5, x: 10, y: 160, height: 20, width: 80, lineTextRight: 10, linePlacement: "mid-line", rowLeft: 0, rowWidth: 0, isCardOrScroll: false, isStrip: false, inStrip: false },
    ],
  })));
  assert.ok(desk.placeRows.length >= 3);
  assert.equal(desk.marginFlags.length, 1);
  // Invalid JSON root exercises ce_parse_obj error/non-object fallbacks
  assert.equal(JSON.parse(ce.fcfPlanLayout("not-json")).placeRows.length, 0);
  assert.equal(JSON.parse(ce.fcfPlanLayout("[]")).placeRows.length, 0);
});

test("component_engines: working_cursor_engine & channel_attention_projection coverage", () => {
  assert.deepEqual(JSON.parse(ce.wceParseTransformOffset("matrix(1, 0, 0, 1, 12.5, -8.25)")), { dx: 12.5, dy: -8.25 });
  assert.deepEqual(JSON.parse(ce.wceParseTransformOffset("matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,4,9,0,1)")), { dx: 4, dy: 9 });
  assert.deepEqual(JSON.parse(ce.wceParseTransformOffset("matrix(1,0,0,1,bad,bad)")), { dx: 0, dy: 0 });
  assert.deepEqual(JSON.parse(ce.wceParseTransformOffset("none")), { dx: 0, dy: 0 });

  assert.equal(JSON.parse(ce.wceShouldReportPresence("editing", "b1", "", true, "editing:b1:", 1000, 2000)).shouldSend, false);
  assert.equal(JSON.parse(ce.wceShouldReportPresence("editing", "b1", "", true, "editing:b1:", 1000, 40000)).shouldSend, true);

  for (const cfg of [
    { hasEl: true, hostTop: 100, hostHeight: 500, elTop: 20, elBottom: 80 },
    { hasEl: true, hostTop: 100, hostHeight: 500, elTop: 650, elBottom: 700 },
    { hasEl: true, hostTop: 100, hostHeight: 500, elTop: 150, elBottom: 200 },
    { hasEl: false, hasIdx: true, idx: 1, minVisibleIdx: 3, maxVisibleIdx: 5, hostHeight: 500 },
    { hasEl: false, hasIdx: true, idx: 8, minVisibleIdx: 3, maxVisibleIdx: 5, hostHeight: 500 },
    { hasEl: false, hasIdx: false, assumeUnloadedAbove: true, maxVisibleIdx: 5, hostHeight: 500 },
    { hasEl: false, hasIdx: false, assumeUnloadedBelow: true, maxVisibleIdx: 5, hostHeight: 500 },
    { hasEl: false, hasIdx: false, maxVisibleIdx: -1, hostHeight: 500 },
  ]) {
    assert.ok(JSON.parse(ce.wceMeasureBlockSide(JSON.stringify(cfg))).side);
  }

  const sig = ce.wcePartitionSignature(JSON.stringify({
    above: [
      { actorKey: "agent:1", actorName: "A", blockId: "b1", verb: "editing", anchorX: 12.4 },
      { actorKey: "user:2", actorName: "U", blockId: "b2", verb: "reading", anchorX: 3 },
      "skip",
    ],
    below: [], topClippedBlockIds: ["b1", "b2"], inViewCount: 2,
  }));
  assert.ok(sig.includes("agent:1|A|b1"));

  assert.equal(JSON.parse(ce.wceDiffRecentOffscreenRows(JSON.stringify({ initialized: false, rows: [] }))).firstRowId, "");
  assert.equal(JSON.parse(ce.wceDiffRecentOffscreenRows(JSON.stringify({
    initialized: false, rows: [{ id: "r1", messageId: "m1", body: "hi", editedAt: "" }, { id: "r2", body: "b2" }, "bad"],
  }))).candidates.length, 0);
  const diff = JSON.parse(ce.wceDiffRecentOffscreenRows(JSON.stringify({
    initialized: true, prevFirstRowId: "r1", prevById: { m1: { body: "hi", editedAt: "" }, r4: { body: "same", editedAt: "" } },
    rows: [
      { id: "r0", messageId: "m0", body: "old", editedAt: "" },
      { id: "r1", messageId: "m1", body: "hi2", editedAt: "t2" },
      { id: "r2", messageId: "m2", body: "new", editedAt: "" },
      { id: "r3", messageId: "m3", body: "sk", skip: true },
      { id: "r4", body: "same", editedAt: "" },
    ],
  })));
  assert.equal(diff.candidates.length, 2);

  const p1 = JSON.parse(ce.wceReconcileOffscreenPulses(JSON.stringify({
    now: 15000, ttlMs: 12000,
    pulses: [
      { key: "k1", actorKey: "a1", blockId: "b1", side: "below", kind: "sent", anchorX: 10, updatedAt: 5000 },
      { key: "k2", actorKey: "a2", blockId: "b2", side: "inView", kind: "sent", anchorX: 0, updatedAt: 9000 },
      { key: "k3", actorKey: "a3", blockId: "b3", side: "above", kind: "sent", anchorX: 0, updatedAt: 0 },
    ],
    prev: [{ actorKey: "a1", blockId: "b1", direction: "below", kind: "sent", anchorX: 10 }],
  })));
  assert.equal(p1.unchanged, true);
  assert.equal(JSON.parse(ce.wceReconcileOffscreenPulses(JSON.stringify({
    now: 15000, ttlMs: 12000, pulses: [{ key: "k1", actorKey: "a1", blockId: "b1", side: "below", kind: "sent", anchorX: 20, updatedAt: 5000 }],
    prev: [{ actorKey: "a1", blockId: "b1", direction: "below", kind: "sent", anchorX: 10 }],
  }))).unchanged, false);
  assert.equal(JSON.parse(ce.wceReconcileOffscreenPulses(JSON.stringify({ now: 15000, ttlMs: 12000, pulses: [], prev: [] }))).nextExpiryMs, 0);
  assert.equal(JSON.parse(ce.wceReconcileOffscreenPulses(JSON.stringify({
    now: 15000, ttlMs: 12000, pulses: [{ key: "k1", actorKey: "a1", blockId: "b1", side: "below", kind: "sent", anchorX: 10, updatedAt: 5000 }],
    prev: ["bad"],
  }))).unchanged, false);

  const cap = JSON.parse(ce.capPlanCursorPlacements(JSON.stringify({
    viewerUserId: "u0", hasOlderMessages: true, lastHostBlockId: "h1", rosterAuthoritative: true,
    hostBlockIds: ["h1"], knownNonHostIds: ["nh1"], loadedMessageIds: ["ld1"],
    onlineAgentIds: ["a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a10", "a11"], evictedAgentIds: ["a6"],
    memberToHostBlock: { m1: "h1" }, aliasToHostBlock: { h1: "h1" }, blockAliases: { al1: "h1", al2: "missing" },
    commentTargets: { c1: { threadId: "t1", blockId: "h1", entryId: "e1" }, c2: { threadId: "t2", blockId: "unmapped" } },
    workingCursors: [
      { actorKind: "user", actorId: "u0", verb: "editing", isActive: true, blockId: "h1" },
      { actorKind: "user", actorId: "u1", verb: "editing", isActive: true, blockId: "c1" },
      { actorKind: "user", actorId: "u2", verb: "editing", isActive: true, blockId: "m1" },
      { actorKind: "user", actorId: "u3", verb: "reading", isActive: false, blockId: "old1" },
      { actorKind: "user", actorId: "u4", verb: "reading", isActive: false, blockId: "" },
      { actorKind: "user", actorId: "u5", verb: "editing", isActive: true, blockId: "c2" },
      { actorKind: "agent", actorId: "a1", verb: "editing", isActive: true, blockId: "b", targetPageId: "p1", slot: "live_memory" },
      { actorKind: "agent", actorId: "a1", verb: "editing", isActive: true, blockId: "b", slot: "host_block" },
      { actorKind: "agent", actorId: "a2", verb: "editing", isActive: true, blockId: "c1", slot: "comment_thread" },
      { actorKind: "agent", actorId: "a3", verb: "writing", isActive: true, blockId: "al1", slot: "host_block" },
      { actorKind: "agent", actorId: "a4", verb: "thinking", isActive: true, blockId: "x", slot: "tail_slot" },
      { actorKind: "agent", actorId: "a7", verb: "reading", isActive: false, blockId: "old1", slot: "unloaded_older_offscreen" },
      { actorKind: "agent", actorId: "a8", verb: "idle", isActive: false, blockId: "", targetPageId: "p2", slot: "fallback_last_host" },
      { actorKind: "agent", actorId: "a10", verb: "idle", isActive: false, blockId: "al2", slot: "none" },
      { actorKind: "agent", actorId: "a9", verb: "thinking", isActive: true, blockId: "h1", slot: "host_block" },
    ],
    onlineFallbacks: [
      { instanceId: "a5", preferredBlockId: "h1", isRunning: true, slot: "host_block" },
      { instanceId: "a6", preferredBlockId: "h1", isRunning: false, slot: "host_block" },
      { instanceId: "a11", preferredBlockId: "", isRunning: false, slot: "fallback_last_host" },
      { instanceId: "a12", preferredBlockId: "", isRunning: false, slot: "tail_slot" },
      { instanceId: "a13", preferredBlockId: "", isRunning: false, slot: "none" },
    ],
  })));
  assert.ok(cap.liveMemoryPlacements.length === 1);
  assert.ok(cap.tailAgentPlacements.length >= 2);
});

test("component_engines: channel_catalog_paging, mention_invocation_state, flow_selection_delete coverage", () => {
  assert.equal(ce.ccpIsRevokedStatus(401), true);
  assert.equal(ce.ccpIsRevokedStatus(403), true);
  assert.equal(ce.ccpIsRevokedStatus(404), true);
  assert.equal(ce.ccpIsRevokedStatus(500), false);
  assert.equal(JSON.parse(ce.ccpPlanQueryCacheEvent(JSON.stringify({
    eventType: "updated", k0: "xmatrix", k1: "u1", k2: "h1", k3: "channels", k4: "s1", k5: "catalog", session: "xmatrix\u0000u1\u0000h1", readerSpaceIds: ["s1"],
  }))).accept, true);
  assert.equal(JSON.parse(ce.ccpPlanQueryCacheEvent(JSON.stringify({
    eventType: "removed", k0: "xmatrix", k1: "u1", k2: "h1", k3: "channels", k4: "s2", k5: "resolve", session: "xmatrix\u0000u1\u0000h1", readerSpaceIds: ["s1"],
  }))).accept, false);
  for (const cfg of [
    { hasToken: false, spaceId: "s1", userId: "u1" },
    { hasToken: true, spaceId: "s1", userId: "u1", append: false, force: false, hasCurrent: false },
    { hasToken: true, spaceId: "s1", userId: "u1", append: false, force: true, hasCurrent: true },
    { hasToken: true, spaceId: "s1", userId: "u1", append: false, force: false, hasCurrent: true },
    { hasToken: true, spaceId: "s1", userId: "u1", append: true, hasNextCursor: true },
    { hasToken: true, spaceId: "s1", userId: "u1", append: true, hasNextCursor: false },
  ]) assert.ok(JSON.parse(ce.ccpPlanLoadAction(JSON.stringify(cfg))).action);
  assert.deepEqual(ce.ccpDedupResolveIds(["a", "b", "a", "c"], 2), ["a", "b"]);
  assert.deepEqual(ce.ccpDedupResolveIds(["a"], -1), []);

  for (const cfg of [
    { hasToken: false },
    { routeChannelId: "c1", routeChannelKey: "k", hasToken: true, userId: "u1", routeSpaceId: "s1", session: "s", lastResolveKey: "u1\u0000s1\u0000k" },
    { routeChannelId: "c1", routeChannelKey: "k", hasToken: true, userId: "u1", routeSpaceId: "s1", session: "s", lastResolveKey: "", alreadyInCatalog: true, hasResolvedParticipants: true, hasWindow: true },
    { routeChannelId: "", routeChannelKey: "k", targetChannelId: "c1", hasToken: true, userId: "u1", routeSpaceId: "s1", session: "s", lastResolveKey: "", alreadyInCatalog: true, hasResolvedParticipants: true, hasWindow: true },
    { routeChannelId: "c1", routeChannelKey: "k", hasToken: true, userId: "u1", routeSpaceId: "s1", session: "s", lastResolveKey: "", alreadyInCatalog: true, hasResolvedParticipants: false, hasWindow: true },
    { routeChannelId: "", routeChannelKey: "k", targetRouteToken: "tok", hasToken: true, userId: "u1", routeSpaceId: "s1", session: "s", lastResolveKey: "" },
  ]) assert.ok(JSON.parse(ce.ccpPlanRouteResolve(JSON.stringify(cfg))).action);

  for (const cfg of [
    { active: false },
    { active: true, requestedChannelId: "c1", resolvedChannelId: "c1", participantKey: "pk", inResultChannels: true },
    { active: true, requestedChannelId: "c1", resolvedChannelId: "", inResultChannels: false },
    { active: true, requestedChannelId: "c1", resolvedChannelId: "", inResultChannels: true },
  ]) assert.ok(JSON.parse(ce.ccpPlanRouteOutcome(JSON.stringify(cfg))).action);

  assert.deepEqual(ce.ccpPlanCatalogChangeTargets("s1", ["s1", "s2"], ["s1", "s2"]), ["s1"]);
  assert.deepEqual(ce.ccpPlanCatalogChangeTargets("s9", ["s1"], ["s1"]), []);
  assert.deepEqual(ce.ccpPlanCatalogChangeTargets("", ["s1"], ["s1", "s2"]), ["s1", "s2"]);

  assert.equal(JSON.parse(ce.ccpPlanCatalogPageDiff(JSON.stringify({
    hasCached: true, prevRowCount: 2, metaSame: true,
    rows: [{ reusePrev: true, sameAsRaw: false, sameAtIndex: true }, { reusePrev: false, sameAsRaw: true, sameAtIndex: true }],
  }))).reusePage, true);
  assert.equal(JSON.parse(ce.ccpPlanCatalogPageDiff(JSON.stringify({
    hasCached: true, prevRowCount: 3, metaSame: true,
    rows: [{ reusePrev: true, sameAsRaw: false, sameAtIndex: false }, { reusePrev: false, sameAsRaw: true, sameAtIndex: false }, { reusePrev: false, sameAsRaw: false, sameAtIndex: false }],
  }))).reusePage, false);

  assert.equal(ce.misSegmentMessageInteraction(JSON.stringify({ text: "" })), "[]");
  const segs = JSON.parse(ce.misSegmentMessageInteraction(JSON.stringify({
    text: "xx ctrl stop intr cont ref hf norn bnd bnd2 auto auto2 rej ment all tail",
    controls: [{ text: "ctrl", allowedStarts: [3] }, { text: "", allowedStarts: [] }, { text: "missing", allowedStarts: [] }],
    stop: { text: "stop", allowedStarts: [8] },
    turnInterrupt: { text: "intr", allowedStarts: [13] },
    continuations: [{ start: 18, end: 22, recordIndex: 0, presentationRef: "reborn.v1" }, { start: 18, end: 20, recordIndex: 1 }],
    refused: [{ start: 23, end: 26, presentationRef: "handoff.v1", refIndex: 0 }],
    launchStatusUnavailable: false,
    handoffs: [{ start: 27, end: 29, refIndex: 0 }],
    nornInstance: { text: "norn", allowedStarts: [30] },
    rootLaunches: [{ launchId: "l1", ordinal: 2, createdAt: "2026-01-01" }, { launchId: "l2", ordinal: 2, createdAt: "2026-01-02" }],
    boundDecls: [
      { start: 35, end: 38, ordinal: 2, hasConditions: true, hasError: false },
      { start: 39, end: 43, ordinal: 9, hasConditions: false, hasError: true },
    ],
    reusedSourceMentions: ["auto"],
    autoMentions: [
      { start: 44, end: 48, text: "auto", hasError: false, launchIndex: -1, rejectionIndex: -1 },
      { start: 49, end: 54, text: "auto2", hasError: true, launchIndex: -1, rejectionIndex: -1 },
    ],
    nonRoutingRejections: [{ start: 55, end: 58, rejectionIndex: 0 }],
    mentions: [{ start: 59, end: 63, refIndex: 0 }],
    interrupts: [{ start: 64, end: 67 }],
  })));
  assert.ok(segs.length > 8);
  // Single reused fallback when sourceMention differs
  const segs2 = JSON.parse(ce.misSegmentMessageInteraction(JSON.stringify({
    text: "one two", reusedSourceMentions: ["other"],
    autoMentions: [{ start: 0, end: 3, text: "one", hasError: false, launchIndex: -1, rejectionIndex: -1 }, { start: 4, end: 7, text: "two", hasError: false, launchIndex: 0, rejectionIndex: -1 }],
  })));
  assert.equal(segs2[0].reusedIdx, 0);

  assert.equal(ce.fsdResolveRowMessageId(" m1 ", "message:m2"), "m1");
  assert.equal(ce.fsdResolveRowMessageId("", "message:m2"), "m2");
  assert.equal(ce.fsdResolveRowMessageId("", "raw"), "raw");
  assert.equal(JSON.parse(ce.fsdRestoreGesturePlan(JSON.stringify({ hasAnchor: true, hasNewIndex: true, anchorRowIndex: 2, focusRowIndex: 4, newAnchorIndex: 5, allSpanRowsIdentical: true }))).nextFocusRowIndex, 7);
  assert.equal(JSON.parse(ce.fsdRestoreGesturePlan(JSON.stringify({ hasAnchor: true, hasNewIndex: true, allSpanRowsIdentical: false }))).restored, false);
  assert.equal(JSON.parse(ce.fsdRestoreGesturePlan(JSON.stringify({ hasAnchor: false }))).restored, false);
  assert.equal(ce.fsdIsBackwardsSelection(1, 0, 2, 0), false);
  assert.equal(ce.fsdIsBackwardsSelection(3, 0, 2, 0), true);
  assert.equal(ce.fsdIsBackwardsSelection(2, 5, 2, 1), true);
  assert.equal(ce.fsdRowCoversUnderWordsGrid(1, 1, 1, 0, 0, false, false, true), true);
  assert.equal(ce.fsdRowCoversUnderWordsGrid(2, 1, 3, 0, 10, false, false, false), true);
  assert.equal(ce.fsdRowCoversUnderWordsGrid(1, 1, 3, 2, 10, false, false, false), true);
  assert.equal(ce.fsdRowCoversUnderWordsGrid(3, 1, 3, 0, 10, false, true, false), true);
  assert.equal(ce.fsdRowCoversUnderWordsGrid(3, 1, 3, 0, 10, false, false, false), false);

  assert.equal(JSON.parse(ce.fsdPlanCrossSelection(JSON.stringify({
    startRow: 0, endRow: 1, startOff: 1, endOff: 4, startBodyLen: 5,
    rows: [
      { rowIndex: 0, isProjected: false, coEditable: true, messageId: "m1", body: "hello", unplacedCount: 0, removedInlineCount: 0 },
      { rowIndex: 1, isProjected: true, coEditable: false, hasProjectedFragments: false, projectedSlice: "world", hasAttachments: true },
    ],
  }))).kind, "copy");
  for (const bad of [
    { startRow: 0, endRow: 0, rows: [{ rowIndex: 0, boundaryBodyMismatch: true }] },
    { startRow: 0, endRow: 0, rows: [{ rowIndex: 0, isProjected: true, snapshotMismatch: true }] },
    { startRow: 0, endRow: 0, rows: [{ rowIndex: 0, isProjected: false, staleProjectedOrPage: true }] },
    { startRow: 0, endRow: 0, singleRowAttachmentGrid: true, rows: [{ rowIndex: 0, isProjected: false, coEditable: true, messageId: "m1", body: "text", unplacedCount: 0 }] },
    { startRow: 0, endRow: 0, rows: [{ rowIndex: 0, isProjected: false, coEditable: true, messageId: "m1", body: "hi", mediaEdgeMismatch: true }] },
  ]) assert.equal(JSON.parse(ce.fsdPlanCrossSelection(JSON.stringify(bad))).kind, "null");

  for (const kd of [
    { isTrusted: false, key: "a" },
    { isTrusted: true, key: "ArrowRight", shiftKey: true },
    { isTrusted: true, key: "Tab", hasActiveCross: true },
    { isTrusted: true, key: "Escape", hasActiveCross: true },
    { isTrusted: true, key: "a", hasActiveCross: true, isReceiverTarget: true, receiverHasValue: true },
    { isTrusted: true, key: "c", metaKey: true, ctrlKey: true, hasActiveCross: true },
    { isTrusted: true, key: "x", metaKey: true, hasActiveCross: true, hasClipboard: true },
    { isTrusted: true, key: "z", metaKey: true, hasActiveCross: true, hasClipboard: true },
    { isTrusted: true, key: "Backspace" },
    { isTrusted: true, key: "a" },
    { isTrusted: true, key: "Enter" },
  ]) assert.ok(JSON.parse(ce.fsdPlanKeyDown(JSON.stringify(kd))).action);
  assert.equal(ce.fsdShouldDeleteSliceAttachments(true, false, true, true, 0, 0, 0), true);
  assert.equal(ce.fsdIsTransferable(true, false, false, true, true, false), true);
  assert.equal(ce.fsdIsTransferable(true, false, true, true, true, false), false);
  assert.equal(ce.fsdIsTransferable(false, false, false, false, false, false), false);
  assert.equal(ce.fsdIsTransferable(true, false, true, false, false, true), false);
});

test("component_engines: mention_complete, codex_voice_client, live_block_node_views coverage", () => {
  assert.equal(ce.mceNormalizeCandidateAction("agent-model-switch"), "agent-model-switch");
  assert.equal(ce.mceNormalizeCandidateAction("nope"), "");
  assert.ok(JSON.parse(ce.mcePlanChannelTargetEntries(JSON.stringify({
    instanceTargetScope: "none", broadcastNames: ["all"],
    humans: [
      { sourceIndex: 0, id: "u1", name: "Alice", handle: "alice", canonicalName: "alice", canonicalMention: "alice" },
      { sourceIndex: 1, id: "u1", name: "Dup", handle: "dup", canonicalName: "dup", canonicalMention: "dup" },
      { sourceIndex: 2, id: "u2", name: "", handle: "", canonicalName: "", canonicalMention: "" },
      { sourceIndex: 3, id: "u3", name: "all", handle: "", canonicalName: "all", canonicalMention: "" },
    ],
    agents: [
      { sourceIndex: 0, id: "a1", composable: true, canonicalName: "claude", nameKey: "claude" },
      { sourceIndex: 1, id: "a2", composable: false, canonicalName: "x", nameKey: "x" },
      { sourceIndex: 2, id: "a3", composable: true, canonicalName: "claude", nameKey: "claude" },
    ],
    apps: [{ sourceIndex: 0, id: "github" }, { sourceIndex: 1, id: "github" }],
  }))).length === 3);
  assert.equal(ce.mceFindMentionAgentIndex(["claude", "claude"], [false, true], "claude"), 1);
  assert.equal(ce.mceFindMentionAgentIndex(["claude", "claude"], [false, false], "claude"), 0);
  assert.equal(ce.mceFindMentionAgentIndex(["codex"], [false], "codex"), 0);
  assert.equal(ce.mceFindUniqueInstanceTargetIndex(["c:1", "c:2"], "c:2"), 1);
  assert.equal(ce.mceFindUniqueInstanceTargetIndex(["c:1", "c:1"], "c:1"), -1);

  for (const tail of ["mod", "config ", "config fast ", "fast o", "model ", "model a b", "effort ", "effort a b", "goal ", "goal a b", "unknown ", "free "]) {
    assert.ok(JSON.parse(ce.mcePlanAgentCommandCompletion(JSON.stringify({
      mention: "c:1", agentId: "a1", instanceId: "i1", commandTail: tail, supportsGoal: true,
      currentModel: "gpt-5", currentEffort: "high",
      advertised: [{ token: "/model", argumentSource: "agent-models" }, { token: "/effort", argumentSource: "agent-efforts" }, { token: "free", argumentSource: "" }],
      schemaNodes: [{ id: "model", token: "/model", nextSource: "agent-models" }, { id: "goal", token: "/goal", nextSource: "" }],
      parameters: [{ id: "fast", label: "Fast", summaryDesc: "On", options: [{ value: "on", label: "On", description: "Current" }] }],
      models: [{ id: "m1", model: "gpt-5", displayName: "GPT-5" }, { id: "", model: "gpt-4", displayName: "" }, { id: "", model: "", displayName: "" }],
      efforts: [{ effort: "high", description: "Deep" }, { effort: "low", description: "" }, { effort: "med", description: "Balanced" }],
    }))).stage);
  }

  assert.equal(ce.cvcStartsConversation("speech_started"), true);
  assert.equal(ce.cvcStartsConversation("other"), false);
  assert.equal(ce.cvcParseEntityVersion(true, 3, false, 0), 3);
  assert.equal(ce.cvcParseEntityVersion(false, 0, true, 2), 2);
  assert.equal(ce.cvcParseEntityVersion(false, 0, false, 0), -1);
  assert.ok(ce.cvcPlanCatalogError("unsupported", "Mac").includes("Mac"));
  assert.ok(ce.cvcPlanCatalogError("unsupported", "").includes("Codex machine"));
  assert.equal(ce.cvcPlanCatalogError("boom", ""), "boom");
  assert.equal(ce.cvcPlanCatalogError("", ""), "Couldn't load available Codex voices");
  assert.ok(JSON.parse(ce.cvcBuildSendMessagePayload(JSON.stringify({
    body: "hi", launch: true, clientMessageId: " c1 ", underMessageId: "m1", metadata: { a: 1 }, fold: { k: 1 }, voiceHandoff: { s: 1 },
  }))).clientMessageId === "c1");
  assert.ok(JSON.parse(ce.cvcBuildPatchMessagePayload(JSON.stringify({ body: "v2", baseBody: "v1", hasFold: true, fold: null, expectedEntityVersion: 2 }))).expectedEntityVersion === 2);
  assert.equal(JSON.parse(ce.cvcBuildMachineCandidates(JSON.stringify({
    machineId: "m1", machineName: "P", machineCandidates: [{ machineId: "", machineName: "" }, { machineId: "m2", machineName: "B" }, { machineId: "m2", machineName: "D" }],
  }))).length, 2);
  assert.equal(JSON.parse(ce.cvcBuildMachineCandidates(JSON.stringify({ machineId: "m1", machineName: "P", machineCandidates: [{ machineId: "m1", machineName: "P" }] }))).length, 1);
  assert.equal(ce.cvcIsPeerConnected("open", "new", "new"), true);
  assert.equal(ce.cvcIsPeerFailed("failed", "new"), true);
  assert.equal(ce.cvcPlanDisconnectState("failed", "new"), "end");
  assert.equal(ce.cvcPlanDisconnectState("disconnected", "new"), "arm_timer");
  assert.equal(ce.cvcPlanDisconnectState("connected", "connected"), "clear_timer");
  assert.equal(JSON.parse(ce.cvcPlanServerEvent("speech_started", true)).emitVoiceActivity, true);
  assert.equal(JSON.parse(ce.cvcPlanServerEvent("error", true)).errorAction, "transcript");
  assert.equal(JSON.parse(ce.cvcPlanServerEvent("error", false)).errorAction, "state_error");
  assert.equal(JSON.parse(ce.cvcPlanServerEvent("ignore", false)).sawEvent, false);
  assert.equal(JSON.parse(ce.cvcPlanSidebandOutcome(JSON.stringify({
    status: "events", currentSeq: 1, nextSeq: 3,
    events: [{ kind: "user_done", seq: 2, text: "hi" }, { kind: "delegation", seq: 3, text: "go", itemId: "" }, { kind: "tool_call", seq: 4, text: "{}", itemId: "t1", tool: "read" }, { kind: "closed", seq: 5, text: "" }],
  }))).control, "stop_remote_closed");
  assert.equal(JSON.parse(ce.cvcPlanSidebandOutcome(JSON.stringify({ status: "failed", error: "unsupported" }))).control, "exit");
  assert.equal(JSON.parse(ce.cvcPlanSidebandOutcome(JSON.stringify({ status: "failed", error: "no longer active" }))).control, "stop_remote_closed");
  assert.equal(JSON.parse(ce.cvcPlanSidebandOutcome(JSON.stringify({ status: "other" }))).control, "failure");
  for (const rt of [
    { closed: true },
    { hasContextAck: true, lastContextAckAt: 500, sentAt: 1000, now: 2000, expiryMs: 6000 },
    { hasContextAck: true, lastContextAckAt: 5000, sentAt: 1000, now: 8000, expiryMs: 6000 },
    { hasContextAck: true, lastContextAckAt: 2000, sentAt: 1000, now: 4000, expiryMs: 6000 },
    { hasContextAck: true, lastContextAckAt: 2000, sentAt: 1000, now: 5500, speechAvailableAt: 9000, expiryMs: 6000 },
    { hasContextAck: true, lastContextAckAt: 2000, sentAt: 1000, now: 5500, speechAvailableAt: 0, expiryMs: 6000 },
  ]) assert.ok(JSON.parse(ce.cvcPlanOpeningReminderTick(JSON.stringify(rt))).action);
  assert.equal(JSON.parse(ce.cvcPlanContextBatch("user", "developer", 100, 50, 4800)).flushBefore, true);
  assert.equal(JSON.parse(ce.cvcPlanContextBatch("user", "user", 100, 50, 4800)).flushBefore, false);
  assert.equal(ce.cvcShouldFallbackSpeakToContext("failed", "unsupported", false, false), "fallback_context");
  assert.equal(ce.cvcShouldFallbackSpeakToContext("failed", "other", false, false), "done");
  assert.equal(ce.cvcShouldFallbackSpeakToContext("failed", "err", true, true), "return_null");
  assert.equal(ce.cvcShouldFallbackSpeakToContext("ok", "", false, false), "done");

  assert.equal(ce.lbnvAttachmentIdFromSrc("attachment:abc", false), "abc");
  assert.equal(ce.lbnvAttachmentIdFromSrc("attachment:", false), "");
  assert.equal(ce.lbnvAttachmentIdFromSrc("attachment:a b", false), "");
  assert.equal(ce.lbnvAttachmentIdFromSrc("https://x", false), "");
  assert.equal(ce.lbnvAttachmentIdFromSrc("h1", true), "h1");
  assert.equal(ce.lbnvNormalizeCodeLanguage("  ts_1+2-3 foo"), "ts_1+2-3");
  assert.equal(ce.lbnvNormalizeCodeLanguage("  "), "");
  assert.equal(ce.lbnvIsAttachmentPictureRow("paragraph", ["attachment_image", "hard_break", "blank_text"]), true);
  assert.equal(ce.lbnvIsAttachmentPictureRow("paragraph", ["other"]), false);
  assert.equal(ce.lbnvIsAttachmentPictureRow("code_block", []), false);
  for (const ir of [
    { refId: "r1", hasPortals: true, canRenderViaPortal: true, portalKey: "" },
    { rawSrc: "https://x", rawAlt: "a", refId: "", hasPortals: true, canRenderMarkdownViaPortal: true, portalKey: "" },
    { refId: "r1", isVideo: true, layoutMode: "video", surfaceState: "media", effectiveUrl: "blob:1", hasProgress: true, progressPct: 40, progressMeasured: true, removable: true },
    { refId: "r1", isVideo: false, layoutMode: "image_tile", surfaceState: "media", effectiveUrl: "blob:1", lastFrame: "image_tile", lastSurfaceState: "media", lastUrl: "blob:1", hasMediaEl: true, mediaIsVideo: false, hasRemoveBtn: true, lastRemovable: false },
    { refId: "r1", isVideo: true, layoutMode: "video", surfaceState: "media", effectiveUrl: "blob:1", lastFrame: "video", lastSurfaceState: "media", lastUrl: "blob:1", hasMediaEl: true, mediaIsVideo: true, hasRemoveBtn: true, lastRemovable: true, removable: true },
    { refId: "r1", isVideo: false, layoutMode: "image_tile", surfaceState: "media", effectiveUrl: "blob:1", hasProgress: false, removable: false, hasRemoveBtn: true },
    { refId: "r1", surfaceState: "download_progress", lastFrame: "natural", layoutMode: "natural", hasDownloadRefs: false },
    { refId: "r1", surfaceState: "download_progress", lastFrame: "natural", layoutMode: "natural", lastSurfaceState: "download_progress", hasDownloadRefs: true },
    { refId: "r1", surfaceState: "unavailable", lastFrame: "natural", layoutMode: "natural" },
    { refId: "r1", surfaceState: "unavailable", lastFrame: "natural", layoutMode: "natural", lastSurfaceState: "unavailable" },
    { refId: "r1", surfaceState: "loading_skeleton", lastFrame: "natural", layoutMode: "natural" },
    { refId: "r1", surfaceState: "loading_skeleton", lastFrame: "natural", layoutMode: "natural", lastSurfaceState: "loading_skeleton" },
    { refId: "r1", surfaceState: "fallback_label", lastFrame: "natural", layoutMode: "natural", resolvedName: "pic" },
    { refId: "r1", surfaceState: "fallback_label", lastFrame: "natural", layoutMode: "natural", lastSurfaceState: "fallback_label", rawAlt: "pic", lastFallbackText: "pic" },
  ]) assert.ok(JSON.parse(ce.lbnvPlanImageRender(JSON.stringify(ir))).mode);
  assert.equal(JSON.parse(ce.lbnvPlanCodeBlockSync(JSON.stringify({
    isMermaid: true, normalizedMermaid: "graph TD; A-->B", showMermaidSource: false, mermaidError: "", lastRenderedMermaidSource: "", lineCount: 30, longThreshold: 20, shouldCollapseLong: true,
  }))).startMermaidRender, true);
});

test("component_engines: channel_block_yjs_client, image_viewer_controller, human_relay coverage", () => {
  assert.equal(ce.cbyFallbackReason(true, 403, ""), "http_403");
  assert.equal(ce.cbyFallbackReason(false, 0, "err"), "err");
  assert.equal(ce.cbyFallbackReason(false, 0, ""), "unavailable");
  assert.equal(ce.cbyCanTransmitSync(false, false, false, false, false), true);
  assert.equal(JSON.parse(ce.cbyPlanCloseDecision(true, false, 1000, 4090, true)).action, "stop");
  assert.equal(JSON.parse(ce.cbyPlanCloseDecision(false, false, 4090, 4090, true)).action, "fallback");
  assert.equal(JSON.parse(ce.cbyPlanCloseDecision(false, false, 4004, 4090, true)).reason, "deleted");
  assert.equal(JSON.parse(ce.cbyPlanCloseDecision(false, false, 4003, 4090, true)).reason, "forbidden");
  assert.equal(JSON.parse(ce.cbyPlanCloseDecision(false, false, 0, 4090, false)).reason, "ws_closed_1006");
  assert.equal(JSON.parse(ce.cbyPlanCloseDecision(false, false, 1006, 4090, true)).action, "reconnect");

  for (const tv of [
    { destroyed: true },
    { protocol: "bad", expectedPrefix: "x-" },
    { protocol: "x-1", expectedPrefix: "x-", canEdit: false, canAppend: false },
    { protocol: "x-1", expectedPrefix: "x-", canEdit: true, hasEntityVersion: true, entityVersion: 5, heartbeat: "p", expectedHeartbeat: "p" },
    { protocol: "x-1", expectedPrefix: "x-", canEdit: false, canAppend: true, hasEntityVersion: false, contentRevision: 9 },
  ]) assert.ok(typeof JSON.parse(ce.cbyPlanTicketValidation(JSON.stringify(tv))).ok === "boolean");

  for (const nt of [
    { draining: true, noticeType: "closed" },
    { draining: true, noticeType: "error", noticeMessage: "" },
    { draining: true, noticeType: "committed", pendingFlushCount: 1, noticeEntityVersion: 7 },
    { draining: true, noticeType: "committed", pendingFlushCount: 0, noticeEntityVersion: 7 },
    { draining: false, noticeType: "session", noticeEntityVersion: 3 },
    { draining: false, noticeType: "committed", pendingFlushCount: 1, noticeEntityVersion: 4 },
    { draining: false, noticeType: "error", noticeMessage: "fail" },
    { draining: false, noticeType: "closed" },
  ]) assert.ok(JSON.parse(ce.cbyPlanNoticeTransition(JSON.stringify(nt))).emitScope);

  const deltas = JSON.parse(ce.cbyComputeRecoveryDeltas(JSON.stringify({
    docClientId: 1, createdRange: [1, 10, 2], deletedIds: [[1, 2, 3]],
    textNodes: [[
      { client: 1, clock: 1, length: 1, deleted: false, countable: false, hasFmtKey: true, fmtKey: "bold", fmtVal: true },
      { client: 1, clock: 10, length: 1, deleted: false, countable: false, hasFmtKey: true, fmtKey: "bold", fmtVal: null },
      { client: 1, clock: 11, length: 1, deleted: false, countable: false, hasFmtKey: true, fmtKey: "italic", fmtVal: true },
      { client: 1, clock: 5, length: 4, deleted: false, countable: true, str: "abcd" },
      { client: 1, clock: 2, length: 3, deleted: true, countable: true, str: "xyz" },
      { client: 1, clock: 3, length: 1, deleted: true, countable: false, hasFmtKey: true, fmtKey: "bold", fmtVal: null },
    ]],
    elementAttrs: [
      { client: 1, clock: 10, entries: [] },
      { client: 1, clock: 0, entries: [{ key: "level", afterPresent: true, afterVal: 2, history: [{ client: 1, clock: 10, deleted: false, hasVal: true, val: 2 }, { client: 1, clock: 0, deleted: false, hasVal: true, val: 1 }] }] },
    ],
  })));
  assert.ok(deltas.formatChanges.length >= 1);
  assert.equal(deltas.deletedTextSlices.length, 1);
  assert.equal(deltas.attrChanges.length, 1);

  assert.equal(JSON.parse(ce.ivcPlanWillChange(JSON.stringify({ hasImage: true, hasTrack: true, gestureKind: "pan" }))).imageActive, true);
  assert.equal(ce.ivcPlanSpringAlreadyThere(1, 0, 0, 1, 0, 0, 0, 0, 0, 0.001, 0.5), true);
  assert.equal(JSON.parse(ce.ivcPlanRenderDiff(JSON.stringify({ x: 1, y: 2, scale: 2, opacity: 0.5, track: 3, backdrop: 0.8, fadeOut: true, heading: 2, zoomedScale: 1.02, naturalScale: 1 }))).zoomed, true);
  assert.equal(JSON.parse(ce.ivcPlanRenderDiff(JSON.stringify({ x: 0, y: 0, scale: 1, opacity: 1, track: 0, backdrop: 1, fadeOut: false, heading: 1, zoomedScale: 1.02, naturalScale: 0 }))).zoomed, false);
  for (const ot of [
    { reducedMotion: true },
    { reducedMotion: false, hasOrigin: true, sizeWidth: 200, sizeHeight: 100, elapsedMs: 50, originWidth: 50, originHeight: 50, fromScale: 0.5, backdropValue: 0 },
    { reducedMotion: false, hasOrigin: true, sizeWidth: 100, sizeHeight: 100, elapsedMs: 50, originWidth: 50, originHeight: 50, fromScale: 0.5, backdropValue: 1 },
    { reducedMotion: false, hasOrigin: false, backdropValue: 0 },
  ]) assert.ok(JSON.parse(ce.ivcPlanOpenTransition(JSON.stringify(ot))).mode);
  for (const ct of [
    { reducedMotion: true },
    { hasOrigin: true, trackValue: 0, trackVelocity: 0 },
    { hasOrigin: false, vy: 1, y: 10, scale: 1, viewportHeight: 800, trackValue: 2 },
    { hasOrigin: false, vy: -1, y: 10, scale: 1, viewportHeight: 800 },
    { hasOrigin: false, vy: 0, y: 10, scale: 1, viewportHeight: 800 },
  ]) assert.ok(JSON.parse(ce.ivcPlanCloseTransition(JSON.stringify(ct))).mode);
  assert.equal(JSON.parse(ce.ivcPlanNavigate(true, 3, 0, 1, false, 0)).action, "ignore");
  assert.equal(JSON.parse(ce.ivcPlanNavigate(false, 1, 0, 1, false, 0)).action, "nudge");
  assert.equal(JSON.parse(ce.ivcPlanNavigate(false, 3, 0, 1, true, 100)).action, "ignore");
  assert.equal(JSON.parse(ce.ivcPlanNavigate(false, 3, -1, 1, false, 0)).nextIndex, 1);
  assert.equal(ce.ivcPlanPressTransition(1, 1, "mouse", 1, 1.02), "stay");
  assert.equal(ce.ivcPlanPressTransition(2, 2, "touch", 1, 1.02), "stay");
  assert.equal(ce.ivcPlanPressTransition(10, 0, "mouse", 2, 1.02), "pan");
  assert.equal(ce.ivcPlanPressTransition(10, 2, "mouse", 1, 1.02), "swipe");
  assert.equal(ce.ivcPlanPressTransition(2, 10, "mouse", 1, 1.02), "dismiss");
  assert.ok(JSON.parse(ce.ivcPlanDismissStep(0, 0, 1, 5, 100, 500)).scale < 1);
  for (const tap of [
    { pressTime: 0, upTime: 600 },
    { pressTime: 100, upTime: 150, pointerType: "touch", hasPrevTap: true, prevPointerType: "touch", prevTime: 0, prevDistance: 5 },
    { pressTime: 100, upTime: 150, pointerType: "mouse", onImage: true, zoomed: false },
    { pressTime: 100, upTime: 150, pointerType: "mouse", onImage: false, zoomed: true },
    { pressTime: 100, upTime: 150, pointerType: "mouse", onImage: false, zoomed: false },
    { pressTime: 100, upTime: 150, pointerType: "touch", onImage: false, zoomed: true },
    { pressTime: 100, upTime: 150, pointerType: "touch", onImage: true, zoomed: true },
    { pressTime: 100, upTime: 150, pointerType: "touch", onImage: true, zoomed: false },
  ]) assert.ok(JSON.parse(ce.ivcPlanTapAction(JSON.stringify(tap))).action);
  for (const wh of [
    { deltaMode: 1, deltaX: 10, deltaY: 0, ctrlKey: false, baseScale: 2, zoomedScale: 1.02 },
    { deltaMode: 2, viewportHeight: 600, deltaX: 10, deltaY: 0, ctrlKey: false, baseScale: 1, zoomedScale: 1.02 },
    { deltaMode: 0, deltaX: 0, deltaY: 0, ctrlKey: false, baseScale: 1, zoomedScale: 1.02 },
    { deltaMode: 0, deltaX: 0, deltaY: 20, ctrlKey: true, baseScale: 1, zoomedScale: 1.02 },
    { deltaMode: 0, deltaX: 0, deltaY: 200, ctrlKey: false, baseScale: 1, zoomedScale: 1.02 },
  ]) assert.ok(JSON.parse(ce.ivcPlanWheelAction(JSON.stringify(wh))).action);
  for (const k of ["Escape", "ArrowLeft", "ArrowRight", "+", "=", "-", "_", "0", "x"]) assert.ok(ce.ivcPlanKeyDownAction(k));

  assert.equal(ce.hrClassifyPacketFrame("space_channel_catalog_changed", false, false), "skip");
  assert.equal(ce.hrClassifyPacketFrame("instance_live", false, false), "instance_live");
  assert.equal(ce.hrClassifyPacketFrame("other", false, false), "relay_batch");
  assert.equal(JSON.parse(ce.hrPlanChannelUpdatedEffects(JSON.stringify({
    hasPrevious: true, sameAsPrevious: false, prevMode: "a", nextMode: "b", prevHead: 1, nextHead: 2, channelId: "c1", selectedChannelId: "c1",
  }))).sidecarAction, "invalidate_sidecars");
  assert.equal(JSON.parse(ce.hrPlanChannelUpdatedEffects(JSON.stringify({
    hasPrevious: true, sameAsPrevious: true, prevHead: 1, nextHead: 2, channelId: "c1", selectedChannelId: "c2",
  }))).sidecarAction, "purge_page_edits");
  assert.equal(ce.hrEventsAffectShell("activity", []), true);
  assert.equal(ce.hrEventsAffectShell("messages", ["channel_mention"]), true);
  assert.equal(ce.hrEventsAffectShell("messages", ["other"]), false);
  for (const hg of [
    { channelId: "c1", selectedChannelId: "c2", isRequestedFocusPage: false },
    { channelId: "c1", selectedChannelId: "c1", hasFloor: true, floorRev: 10, hasSocketRev: true, socketRev: 5 },
    { channelId: "c1", selectedChannelId: "c1", unchanged: true, hasBookEntry: false },
    { channelId: "c1", selectedChannelId: "c1", unchanged: true, hasBookEntry: true, hasSocketRev: true, socketRev: 5, hasHeldRev: true, heldRev: 5, rawCount: 1, onlineCount: 1 },
    { channelId: "c1", selectedChannelId: "c1", unchanged: false, rawCount: 2, onlineCount: 1 },
  ]) assert.ok(JSON.parse(ce.hrPlanChannelHistoryGate(JSON.stringify(hg))).action);
  for (const wm of [
    { hasCurrentFloor: true, currentFloor: 5, hasSocketRev: true, socketRev: 3 },
    { provesSequenceHead: true, hasHistoryHeadSequence: true, historyHeadSequence: 10, onlineMaxSequence: 10 },
    { provesSequenceHead: false, hasHistoryHeadSequence: false, onlineMaxSequence: 10, hadBookEntry: false },
    { provesSequenceHead: false, hasHistoryHeadSequence: true, historyHeadSequence: 15, onlineMaxSequence: 10, hadBookEntry: true },
  ]) assert.ok(typeof JSON.parse(ce.hrPlanHistoryCommitWatermark(JSON.stringify(wm))).abort === "boolean");
  for (const sm of [
    { type: "space_updated", retainsAccess: true, hasGlobalTraceTarget: true },
    { type: "space_member_removed", retainsAccess: false, hasGlobalTraceTarget: true },
    { type: "space_updated", retainsAccess: true, hasGlobalTraceTarget: false },
  ]) assert.ok(JSON.parse(ce.hrPlanSpaceMembershipEffects(JSON.stringify(sm))).spaceAction);
  assert.equal(ce.hrPlanRegistrationQuotaRefetch(true, "agents"), "none");
  assert.equal(ce.hrPlanRegistrationQuotaRefetch(false, "agents"), "active");
  assert.equal(ce.hrPlanRegistrationQuotaRefetch(false, "messages"), "none_refetch");
  for (const mu of [
    { isAgent: true, sameChannel: false },
    { isAgent: true, sameChannel: true, hasRecalledAt: true },
    { isAgent: true, sameChannel: true, hasDeletedAt: true },
    { isAgent: true, sameChannel: true },
  ]) assert.ok(JSON.parse(ce.hrPlanMessageUpdated(JSON.stringify(mu))).mode);
  assert.equal(JSON.parse(ce.hrPlanFocusChannelSource("c1", "", "messages", "", "", "")).kind, "direct");
  assert.equal(JSON.parse(ce.hrPlanFocusChannelSource("", "r1", "messages", "", "", "")).kind, "direct");
  assert.equal(JSON.parse(ce.hrPlanFocusChannelSource("", "", "messages", "ck", "", "")).kind, "route_raw");
  assert.equal(JSON.parse(ce.hrPlanFocusChannelSource("", "", "messages", "", "leg", "")).kind, "route_raw");
  assert.equal(JSON.parse(ce.hrPlanFocusChannelSource("", "", "other", "", "", "")).kind, "none");
  assert.equal(ce.hrExtractNornRequestRef("norn:r12ab:9", "x:norn-request"), "r12ab");
  assert.equal(ce.hrExtractNornRequestRef("norn:r12ab:9", "x:other"), "");
  assert.equal(ce.hrExtractNornRequestRef("bad:r12ab:9", "x:norn-request"), "");
  assert.equal(ce.hrExtractNornRequestRef("norn:r:9", "x:norn-request"), "");
  assert.equal(ce.hrExtractNornRequestRef("norn:r1A:9", "x:norn-request"), "");
  assert.equal(ce.hrExtractNornRequestRef("norn:r12:ab", "x:norn-request"), "");
});
