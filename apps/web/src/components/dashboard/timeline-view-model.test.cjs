const assert = require("node:assert/strict");
const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const {
  collectVisibleRowScopes,
  computeExposedHighWater,
  EMPTY_RETAINED_EXECUTIONS,
  expandInvocationScope,
  groupBySourceMessageId,
  heldScope,
  MAX_VISIBLE_INVOCATION_SCOPE_IDS,
  mergeRetainedExecutions,
  reactionReactorsSummary,
  resolveNextFirstItemIndex,
  selectInvocationPlaceholderData,
  shareMapValues,
  timelineBelongsToChannel,
} = require("./timeline-view-model.ts");

test("Law 1: groupBySourceMessageId partitions records preserving order per message", () => {
  const empty = groupBySourceMessageId(undefined);
  assert.equal(empty.size, 0);

  const grouped = groupBySourceMessageId([
    { sourceMessageId: "m1", v: 1 },
    { sourceMessageId: "m2", v: 2 },
    { sourceMessageId: "m1", v: 3 },
  ]);
  assert.deepEqual(grouped.get("m1"), [{ sourceMessageId: "m1", v: 1 }, { sourceMessageId: "m1", v: 3 }]);
  assert.deepEqual(grouped.get("m2"), [{ sourceMessageId: "m2", v: 2 }]);
});

test("Law 2: heldScope keeps referential identity while covering every visible id in same channel", () => {
  const initial = heldScope(null, "ch-1", ["m1", "m2", "m3"]);
  assert.equal(heldScope(initial, "ch-1", ["m2", "m3"]), initial);

  const expanded = heldScope(initial, "ch-1", ["m2", "m4"]);
  assert.notEqual(expanded, initial);
  assert.deepEqual(expanded, { channelId: "ch-1", ids: ["m2", "m4"] });

  const emptied = heldScope(initial, "ch-1", []);
  assert.deepEqual(emptied, { channelId: "ch-1", ids: [] });
  assert.equal(heldScope(emptied, "ch-1", []), emptied);

  const switched = heldScope(initial, "ch-2", ["m1"]);
  assert.deepEqual(switched, { channelId: "ch-2", ids: ["m1"] });
});

test("Law 3: resolveNextFirstItemIndex shifts solely by exact prepended prefix and resets on channel switch", () => {
  const rows = (ids) => ids.map((id) => ({ id }));
  assert.deepEqual(
    resolveNextFirstItemIndex({ channelId: "ch-1", itemIds: ["m3", "m4"] }, "ch-2", rows(["m1", "m2"]), 999_990),
    { prependedCount: 0, nextFirstItemIndex: 1_000_000 },
  );

  assert.deepEqual(
    resolveNextFirstItemIndex({ channelId: "ch-1", itemIds: ["m3", "m4"] }, "ch-1", rows(["m1", "m2", "m3", "m4"]), 1_000_000),
    { prependedCount: 2, nextFirstItemIndex: 999_998 },
  );

  // Append does not count as prepend
  assert.deepEqual(
    resolveNextFirstItemIndex({ channelId: "ch-1", itemIds: ["m3", "m4"] }, "ch-1", rows(["m3", "m4", "m5"]), 999_998),
    { prependedCount: 0, nextFirstItemIndex: 999_998 },
  );

  // Replaced/reordered middle does not shift firstItemIndex
  assert.deepEqual(
    resolveNextFirstItemIndex({ channelId: "ch-1", itemIds: ["m3", "m4"] }, "ch-1", rows(["m1", "m3", "m9"]), 999_998),
    { prependedCount: 0, nextFirstItemIndex: 999_998 },
  );
});

test("Law 4: computeExposedHighWater tracks max positive finite sequence per channel", () => {
  const hw = computeExposedHighWater([
    { data: { channelId: "c1", sequence: 4 } },
    { data: { channelId: "c1", sequence: 9 } },
    { data: { channelId: "c1", sequence: 7 } },
    { data: { sequence: 12 } },
    { data: { channelId: "c2", sequence: 0 } },
    { data: { channelId: "c2", sequence: Number.NaN } },
  ], "c-fallback");
  assert.equal(hw.get("c1"), 9);
  assert.equal(hw.get("c-fallback"), 12);
  assert.equal(hw.has("c2"), false);
});

test("Law 5: timelineBelongsToChannel rejects foreign rows and accepts same or untagged rows", () => {
  assert.equal(timelineBelongsToChannel([{ channelId: "c1" }, {}], "c1"), true);
  assert.equal(timelineBelongsToChannel([{ channelId: "c1" }, { channelId: "c2" }], "c1"), false);
});

test("Law 6: reactionReactorsSummary formats current user as You with Oxford-free conjunction", () => {
  const r = (reactors) => ({ emoji: "👍", reactors });
  assert.equal(reactionReactorsSummary(r([]), "u1"), "");
  assert.equal(reactionReactorsSummary(r([{ identityId: "u1", label: "Alice" }]), "u1"), "You");
  assert.equal(
    reactionReactorsSummary(r([{ identityId: "u1", label: "Alice" }, { identityId: "u2", label: "Bob" }, { identityId: "u3", label: "Cara" }]), "u1"),
    "You, Bob and Cara",
  );
});

test("Law 7: selectInvocationPlaceholderData preserves launchChoices, asks, and targets alongside launches so message rows do not vanish while a wider scope loads", () => {
  const kept = {
    launches: [{ launchId: "l1", sourceMessageId: "m1" }],
    rejections: [{ invocationId: "r1", sourceMessageId: "m1" }],
    continuations: [{ runId: "c1", sourceMessageId: "m1" }],
    executions: [{ id: "e1", sourceMessageId: "m1" }],
    stops: [{ id: "s1", sourceMessageId: "m1" }],
    targets: [{ id: "t1", sourceMessageId: "m1" }],
    launchChoices: [{ messageId: "m1", state: "open" }],
    asks: [{ messageId: "m1", canAsk: true }],
  };
  const previous = {
    ...kept,
    launches: [...kept.launches, { launchId: "l2", sourceMessageId: "m2" }],
    targets: [...kept.targets, { id: "t2", sourceMessageId: "m2" }],
    launchChoices: [...kept.launchChoices, { messageId: "m2", state: "open" }],
    asks: [...kept.asks, { messageId: "m2", canAsk: true }],
    nextCursor: "cursor-1",
  };
  assert.equal(selectInvocationPlaceholderData(previous, new Set()), undefined);
  assert.equal(selectInvocationPlaceholderData(undefined, new Set(["m1"])), undefined);

  assert.deepEqual(selectInvocationPlaceholderData(previous, new Set(["m1"])), {
    ...kept,
    nextCursor: null,
  });
});

test("Law 8: shareMapValues preserves identical map and per-key references across refreshes", () => {
  const m1List = [{ id: "l1" }];
  const m2List = [{ id: "l2" }];
  const prev = new Map([["m1", m1List], ["m2", m2List]]);

  // Structurally equal refresh returns the exact previous Map instance
  const equalNext = new Map([["m1", [{ id: "l1" }]], ["m2", [{ id: "l2" }]]]);
  assert.equal(shareMapValues(prev, equalNext), prev);

  // Updating one message keeps the untouched message's exact array reference
  const partialNext = new Map([["m1", [{ id: "l1" }]], ["m2", [{ id: "l2" }, { id: "l3" }]]]);
  const merged = shareMapValues(prev, partialNext);
  assert.notEqual(merged, prev);
  assert.equal(merged.get("m1"), m1List);
  assert.deepEqual(merged.get("m2"), [{ id: "l2" }, { id: "l3" }]);
});

test("Law 9: collectVisibleRowScopes expands autoFold items, documentProvenance, and visible reply parent invocation sources", () => {
  const t1Src = { id: "message:t1-src", messageId: "t1-src", senderKind: "agent", body: "@antigravity:1 fix it", sentAt: "2026-12-02T01:00:00.000Z" };
  const t1Fin = { id: "message:t1-fin", messageId: "t1-fin", senderKind: "agent", replyToMessageId: "t1-src", body: "done", sentAt: "2026-12-02T01:05:00.000Z" };
  const t2Req = { id: "message:t2-req", messageId: "t2-req", senderKind: "user", body: "review", sentAt: "2026-12-02T01:10:00.000Z" };
  const t2Dual = { id: "message:t2-dual", messageId: "t2-dual", senderKind: "agent", replyToMessageId: "t2-req", body: "@antigravity:8 take over", sentAt: "2026-12-02T01:11:00.000Z" };
  const t3Src = { id: "message:t3-src", messageId: "t3-src", senderKind: "agent", body: "@antigravity:2 clean css", sentAt: "2026-12-02T01:20:00.000Z" };
  const t3Fin = { id: "message:t3-fin", messageId: "t3-fin", senderKind: "agent", replyToMessageId: "t3-src", body: "cleaned", sentAt: "2026-12-02T01:25:00.000Z" };

  const timelineById = new Map([t1Src, t1Fin, t2Req, t2Dual, t3Src, t3Fin].map((m) => [m.messageId, m]));

  const foldedTaskRow = {
    id: "fold-task:t1-src",
    messageId: "fold-task:t1-src",
    senderKind: "agent",
    body: "summary",
    sentAt: t1Fin.sentAt,
    autoFold: { kind: "completed_task", items: [t1Src, t1Fin] },
  };
  const provenanceRow = {
    ...t2Dual,
    documentProvenance: t2Req,
  };
  // t3Fin is visible while t3Src is just above the viewport: t3Src must still be included via replyTo parent!
  const scopes = collectVisibleRowScopes(
    [{ data: foldedTaskRow }, { data: provenanceRow }, { data: t3Fin }],
    timelineById,
  );
  assert.deepEqual(scopes.invocationIds, ["t1-src", "t2-dual", "t2-req", "t3-src"]);
  assert.deepEqual(scopes.agentIds, ["t1-src", "t2-dual", "t3-fin", "t1-fin"]);
});

test("Law 9b: collectVisibleRowScopes caps invocationIds at maxInvocationIds prioritizing unfolded rows and fold roots over secondary children", () => {
  assert.equal(MAX_VISIBLE_INVOCATION_SCOPE_IDS, 1_000);
  const items = [];
  const rows = [];
  // Build 30 folded tasks each containing 40 human invocation sources (1,200 total > 1,000 cap) + 1 unfolded live row.
  for (let task = 0; task < 30; task += 1) {
    const foldChildren = [];
    for (let child = 0; child < 40; child += 1) {
      const msg = {
        id: `message:f${task}-c${child}`,
        messageId: `f${task}-c${child}`,
        senderKind: "user",
        body: `task ${task} msg ${child}`,
        sentAt: "2026-12-02T01:00:00.000Z",
      };
      items.push(msg);
      foldChildren.push(msg);
    }
    rows.push({
      data: {
        id: `fold-task:f${task}-c0`,
        messageId: `fold-task:f${task}-c0`,
        senderKind: "agent",
        body: "summary",
        sentAt: "2026-12-02T01:00:00.000Z",
        autoFold: { kind: "completed_task", items: foldChildren },
      },
    });
  }
  const liveUnfolded = {
    id: "message:live-tail",
    messageId: "live-tail",
    senderKind: "user",
    body: "active tail request",
    sentAt: "2026-12-02T02:00:00.000Z",
  };
  items.push(liveUnfolded);
  rows.push({ data: liveUnfolded });

  const timelineById = new Map(items.map((m) => [m.messageId, m]));
  const scopes = collectVisibleRowScopes(rows, timelineById);
  assert.equal(scopes.invocationIds.length, MAX_VISIBLE_INVOCATION_SCOPE_IDS);
  // Every folded task root AND the unfolded live tail row must be included ahead of secondary children.
  for (let task = 0; task < 30; task += 1) {
    assert.ok(scopes.invocationIds.includes(`f${task}-c0`), `missing root f${task}-c0`);
  }
  assert.ok(scopes.invocationIds.includes("live-tail"));

  // Truncated secondary IDs that were previously fetched stay retained by mergeRetainedExecutions.
  const droppedId = "f29-c39";
  assert.equal(scopes.invocationIds.includes(droppedId), false);
  const droppedExec = { id: "e-dropped", sourceMessageId: droppedId, state: "completed" };
  const retained = mergeRetainedExecutions(
    mergeRetainedExecutions(EMPTY_RETAINED_EXECUTIONS, {
      channelId: "ch-1",
      timelineIdSet: timelineById,
      freshExecutions: [droppedExec],
      settledSourceIds: [droppedId],
    }),
    {
      channelId: "ch-1",
      timelineIdSet: timelineById,
      freshExecutions: [],
      settledSourceIds: scopes.invocationIds,
    },
  );
  assert.deepEqual(retained.executions, [droppedExec]);
});

test("Law 10: mergeRetainedExecutions preserves off-screen executions across transient scopes, refreshes settled sources, and resets on channel switch or error", () => {
  const e1 = { id: "e1", sourceMessageId: "t1-src", state: "completed" };
  const e2Running = { id: "e2", sourceMessageId: "t2-src", state: "running" };
  const e2Done = { id: "e2", sourceMessageId: "t2-src", state: "completed" };
  const timelineIds = new Set(["t1-src", "t2-src"]);

  // Initial bottom query loads e2Running.
  const s1 = mergeRetainedExecutions(EMPTY_RETAINED_EXECUTIONS, {
    channelId: "ch-1",
    timelineIdSet: timelineIds,
    freshExecutions: [e2Running],
    settledSourceIds: ["t2-src"],
  });
  assert.deepEqual(s1.executions, [e2Running]);

  // Transient Virtuoso opening measurement only queries t1-src: e2Running is retained alongside e1.
  const s2 = mergeRetainedExecutions(s1, {
    channelId: "ch-1",
    timelineIdSet: timelineIds,
    freshExecutions: [e1],
    settledSourceIds: ["t1-src"],
  });
  assert.deepEqual(s2.executions, [e2Running, e1]);

  // Settled refresh for t2-src replaces running with completed while keeping e1.
  const s3 = mergeRetainedExecutions(s2, {
    channelId: "ch-1",
    timelineIdSet: timelineIds,
    freshExecutions: [e2Done],
    settledSourceIds: ["t2-src"],
  });
  assert.deepEqual(s3.executions, [e2Done, e1]);

  // Identical repeat keeps referential identity.
  assert.equal(
    mergeRetainedExecutions(s3, {
      channelId: "ch-1",
      timelineIdSet: timelineIds,
      freshExecutions: [e2Done],
      settledSourceIds: ["t2-src"],
    }),
    s3,
  );

  // Access revocation or channel switch clears retained state.
  const reset = mergeRetainedExecutions(s3, { channelId: "ch-1", reset: true, timelineIdSet: timelineIds });
  assert.deepEqual(reset.executions, []);
  const switched = mergeRetainedExecutions(s3, { channelId: "ch-2", timelineIdSet: timelineIds });
  assert.deepEqual(switched.executions, []);
});

test("Law 11: expandInvocationScope prefetches trailing sources in one page and retains previous ids monotonically without oscillation", () => {
  const timeline = Array.from({ length: 120 }, (_, i) => ({
    id: `message:m-${i}`,
    messageId: `m-${i}`,
    senderKind: "user",
    body: `Prompt ${i}`,
    sentAt: `2026-12-01T10:00:${String(i % 60).padStart(2, "0")}Z`,
  }));

  // Initial open with only last 6 visible still prefetches the trailing 100 sources in one pass.
  const initial = expandInvocationScope(timeline, ["m-114", "m-115", "m-116", "m-117", "m-118", "m-119"], undefined);
  assert.equal(initial.length, 100);
  assert.equal(initial[0], "m-20");
  assert.equal(initial.at(-1), "m-119");

  // Scrolling up into older messages adds m-5..m-10 while retaining m-20..m-119 (no drop/oscillation).
  const scrolled = expandInvocationScope(timeline, ["m-5", "m-6", "m-10"], initial);
  assert.equal(scrolled.length, 103);
  assert.equal(scrolled[0], "m-5");
  assert.equal(scrolled.at(-1), "m-119");

  // Respects explicit max cap while keeping visible rows prioritized.
  const capped = expandInvocationScope(timeline, ["m-0", "m-1"], scrolled, 5);
  assert.equal(capped.length, 5);
  assert.equal(capped.includes("m-0"), true);
  assert.equal(capped.includes("m-1"), true);
});
