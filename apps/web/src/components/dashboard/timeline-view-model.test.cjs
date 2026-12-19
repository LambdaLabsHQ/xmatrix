const assert = require("node:assert/strict");
const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const {
  assignStableTimelineRowKeys,
  collectVisibleRowScopes,
  computeExposedHighWater,
  estimateTimelineRowHeight,
  expandInvocationScope,
  groupBySourceMessageId,
  hasNonTailRowStructureChange,
  heldScope,
  invocationRevisionOf,
  MAX_VISIBLE_INVOCATION_SCOPE_IDS,
  reactionReactorsSummary,
  resolveNextFirstItemIndex,
  selectInvocationPlaceholderData,
  shareMapValues,
  timelineBelongsToChannel,
  timelineRowMemberKeys,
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

  // Pure tail append/pop is NOT a non-tail structural change; prepend or mid-list mutation is.
  assert.equal(hasNonTailRowStructureChange({ channelId: "ch-1", itemIds: ["m1", "m2"] }, "ch-1", rows(["m1", "m2", "m3"])), false);
  assert.equal(hasNonTailRowStructureChange({ channelId: "ch-1", itemIds: ["m1", "m2", "m3"] }, "ch-1", rows(["m1", "m2"])), false);
  assert.equal(hasNonTailRowStructureChange({ channelId: "ch-1", itemIds: ["m2", "m3"] }, "ch-1", rows(["m1", "m2", "m3"])), true);
  assert.equal(hasNonTailRowStructureChange({ channelId: "ch-1", itemIds: ["m1", "m2", "m3"] }, "ch-1", rows(["m1", "m9", "m3"])), true);
  assert.equal(hasNonTailRowStructureChange({ channelId: "ch-1", itemIds: ["m1", "m2"] }, "ch-2", rows(["m9", "m8"])), false);

  // Compact work rows estimate near 26px while long markdown blocks scale proportionally.
  const workHeight = estimateTimelineRowHeight({
    id: "w1",
    body: "Worked for 24s · 1 action",
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: { kind: "work", startedAt: "2026-12-03T00:00:00Z", endedAt: "2026-12-03T00:00:24Z", steps: [] },
    },
  });
  const docHeight = estimateTimelineRowHeight({
    id: "d1",
    body: Array.from({ length: 25 }, (_, i) => `- Line ${i + 1}: detailed specification paragraph`).join("\n"),
  });
  assert.equal(workHeight, 26);
  assert.ok(docHeight > 400 && docHeight <= 960, `unexpected docHeight=${docHeight}`);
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
  const selected = new Map([["m1", invocationRevisionOf({ body: "@codex" })]]);
  assert.equal(selectInvocationPlaceholderData(previous, selected, new Map()), undefined);
  assert.equal(selectInvocationPlaceholderData(undefined, selected, selected), undefined);

  assert.deepEqual(selectInvocationPlaceholderData(previous, selected, selected), {
    ...kept,
    nextCursor: null,
  });
});

test("prose autosaves preserve launches only while the exact operational summons are unchanged", () => {
  const revision = (body, recalledAt) => new Map([["m1", invocationRevisionOf({ body, recalledAt })]]);
  const address = "@antigravity model:Demo";
  const prior = revision(address);
  const launch = { launchId: "l1", sourceMessageId: "m1", sourceMention: address };
  const previous = {
    launches: [launch],
    executions: [{ id: "old-turn", sourceMessageId: "m1" }],
    asks: [{ messageId: "m1", canAsk: true }],
  };
  const edit = (body, recalledAt) => selectInvocationPlaceholderData(previous, prior, revision(body, recalledAt));
  const pending = edit(address + " 你好");
  assert.deepEqual(pending.launches, [launch]);
  assert.deepEqual(pending.executions, []);
  assert.deepEqual(pending.asks, []);
  assert.equal(edit(address, "2026-12-16T00:00:00Z"), undefined);
  for (const body of ["@antigravity model:demo", "@codex", "hello", "`" + address + "`", address + " " + address]) {
    assert.equal(edit(body), undefined, body);
  }
});

test("invocationRevisionOf keeps serialized TanStack queryKey compact while preserving lazy summon comparison on long prose", () => {
  const longProse = " prose segment".repeat(1200);
  const items = Array.from({ length: 24 }, (_, idx) => ({
    id: `m-${idx}`,
    messageId: `m-${idx}`,
    body: `@antigravity model:Demo step ${idx}${longProse}`,
    editedAt: "2026-12-18T16:00:00Z",
  }));
  const revisions = items.map(invocationRevisionOf);
  const serialized = JSON.stringify(["agent-launches", "ch-1", "user:u1", items.map((m) => m.messageId), revisions]);
  assert.ok(serialized.length < 3000, `expected compact queryKey (<3000 B), got ${serialized.length} B`);

  const prior = new Map([[items[0].messageId, revisions[0]]]);
  const editedSameSummon = new Map([[
    items[0].messageId,
    invocationRevisionOf({ ...items[0], body: `${items[0].body} trailing edit`, editedAt: "2026-12-18T16:01:00Z" }),
  ]]);
  const preserved = selectInvocationPlaceholderData(
    { launches: [{ launchId: "l1", sourceMessageId: "m-0", sourceMention: "@antigravity model:Demo" }] },
    prior,
    editedSameSummon,
  );
  assert.equal(preserved?.launches.length, 1);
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

test("Law 9: collectVisibleRowScopes expands autoFold items and visible reply parent invocation sources", () => {
  const t1Src = { id: "message:t1-src", messageId: "t1-src", senderKind: "agent", body: "@antigravity:1 fix it", sentAt: "2026-12-02T01:00:00.000Z" };
  const t1Fin = { id: "message:t1-fin", messageId: "t1-fin", senderKind: "agent", replyToMessageId: "t1-src", body: "done", sentAt: "2026-12-02T01:05:00.000Z" };
  const t3Src = { id: "message:t3-src", messageId: "t3-src", senderKind: "agent", body: "@antigravity:2 clean css", sentAt: "2026-12-02T01:20:00.000Z" };
  const t3Fin = { id: "message:t3-fin", messageId: "t3-fin", senderKind: "agent", replyToMessageId: "t3-src", body: "cleaned", sentAt: "2026-12-02T01:25:00.000Z" };

  const timelineById = new Map([t1Src, t1Fin, t3Src, t3Fin].map((m) => [m.messageId, m]));

  const foldedPrRow = {
    id: "fold-pr:lambdalabshq/xmatrix#2402",
    messageId: "fold-pr:lambdalabshq/xmatrix#2402",
    senderKind: "app",
    body: "PR #2402",
    sentAt: t1Fin.sentAt,
    autoFold: { kind: "pr_lifecycle", items: [t1Src, t1Fin] },
  };
  // t3Fin is visible while t3Src is just above the viewport: t3Src must still be included via replyTo parent!
  const scopes = collectVisibleRowScopes(
    [{ data: foldedPrRow }, { data: t3Fin }],
    timelineById,
  );
  assert.deepEqual(scopes.invocationIds, ["t1-src", "t3-src"]);
  assert.deepEqual(scopes.agentIds, ["t1-src", "t3-fin", "t1-fin"]);
});

test("Law 9b: collectVisibleRowScopes caps invocationIds at maxInvocationIds prioritizing unfolded rows and fold roots over secondary children", () => {
  assert.equal(MAX_VISIBLE_INVOCATION_SCOPE_IDS, 1_000);
  const items = [];
  const rows = [];
  for (let group = 0; group < 30; group += 1) {
    const foldChildren = [];
    for (let child = 0; child < 40; child += 1) {
      const msg = {
        id: `message:f${group}-c${child}`,
        messageId: `f${group}-c${child}`,
        senderKind: "user",
        body: `group ${group} msg ${child}`,
        sentAt: "2026-12-02T01:00:00.000Z",
      };
      items.push(msg);
      foldChildren.push(msg);
    }
    rows.push({
      data: {
        id: `fold-pr:lambdalabshq/xmatrix#${2400 + group}`,
        messageId: `fold-pr:lambdalabshq/xmatrix#${2400 + group}`,
        senderKind: "app",
        body: "summary",
        sentAt: "2026-12-02T01:00:00.000Z",
        autoFold: { kind: "pr_lifecycle", items: foldChildren },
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
  for (let group = 0; group < 30; group += 1) {
    assert.ok(scopes.invocationIds.includes(`f${group}-c0`), `missing root f${group}-c0`);
  }
  assert.ok(scopes.invocationIds.includes("live-tail"));
  assert.equal(scopes.invocationIds.includes("f29-c39"), false);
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

test("Law 12: resolveNextFirstItemIndex preserves exact prepend shift across boundary merges, PR auto-fold, absorbed receipts, and position interleaves", () => {
  const olderPrefix = Array.from({ length: 48 }, (_, i) => ({ id: `m-${i + 1}`, messageId: `m-${i + 1}` }));
  const row = (n, extra = {}) => ({ id: `m-${n}`, messageId: `m-${n}`, ...extra });
  const assertShift = (prevRows, nextRows, expectedCount) => {
    assert.deepEqual(
      resolveNextFirstItemIndex(
        {
          channelId: "ch-1",
          itemIds: prevRows.map((r) => r.id),
          itemMemberKeys: prevRows.map(timelineRowMemberKeys),
        },
        "ch-1",
        nextRows,
        1_000_000,
      ),
      { prependedCount: expectedCount, nextFirstItemIndex: 1_000_000 - expectedCount },
    );
  };

  // 1. Boundary GitHub slip merge: old first row `pull:m-50` absorbs older `m-49` and renames to `pull:m-49`.
  assertShift(
    [{ id: "pull:m-50", messageId: "m-50", folded: [row(50)] }, row(51), row(52)],
    [...olderPrefix, { id: "pull:m-49", messageId: "m-50", folded: [row(49), row(50)] }, row(51), row(52)],
    48,
  );

  // 2. Boundary connector receipt absorbed into newly prepended command (`m-50` moves into `m-49.connectorResults`).
  assertShift(
    [row(50), row(51), row(52)],
    [...olderPrefix, row(49, { connectorResults: [row(50)] }), row(51), row(52)],
    48,
  );

  // 3. Mid-window PR event collapses into multi-event `autoFold` once an earlier event for the same PR loads.
  assertShift(
    [row(50), { id: "pull:m-51", messageId: "m-51", folded: [row(51)] }, row(52)],
    [
      ...olderPrefix,
      row(50),
      { id: "fold-pr:org/repo#42", messageId: "fold-pr:org/repo#42", autoFold: { items: [row(10), row(51)] } },
      row(52),
    ],
    48,
  );

  // 4. Document-placed block (`m-53`) interleaves earlier while the rest of the previous window shifts by +49.
  assertShift(
    [row(50), row(51), row(52), row(53)],
    [...olderPrefix.slice(0, 20), row(53), ...olderPrefix.slice(20), row(50), row(51), row(52)],
    49,
  );

  // 5. Simultaneous prepend (+2 rows) + tail connector-call fold (-2 rows) keeps total length unchanged,
  //    yet `firstItemIndex` must still shift down by +2 so Virtuoso preserves the reader's scroll anchor.
  assertShift(
    [row(50), row(51), row(52), row(53), row(54)],
    [
      row(48),
      row(49),
      row(50),
      row(51),
      { id: "connector-calls:m-52", messageId: "m-52", connectorCalls: [row(52), row(53), row(54)] },
    ],
    2,
  );

  // 6. Pure shrinks/deletions without a prepend still leave `firstItemIndex` unchanged.
  assertShift([row(50), row(51), row(52)], [row(51), row(52)], 0);
  assertShift([row(50), row(51), row(52)], [row(50), row(52)], 0);

  // 7. Mid-document gap fill after distant seek (`[1..5, 37..61] -> [1..61]`) keeps
  //    `rows[0]` at index 0 and must NOT shift `firstItemIndex` by the +31 tail shift.
  const seekPrefix = Array.from({ length: 5 }, (_, i) => row(i + 1));
  const gapMiddle = Array.from({ length: 31 }, (_, i) => row(i + 6));
  const tailWindow = Array.from({ length: 25 }, (_, i) => row(i + 37));
  assertShift([...seekPrefix, ...tailWindow], [...seekPrefix, ...gapMiddle, ...tailWindow], 0);
});

test("assignStableTimelineRowKeys preserves fold keys across prepends/appends and never duplicates keys on mid-fold splits", () => {
  const call = (n) => ({ id: `call-${n}` });
  const fold = (nums) => ({
    id: `connector-calls:call-${nums[0]}`,
    connectorCalls: nums.map(call),
  });

  // 1. Initial 8-call fold group.
  const pass1 = assignStableTimelineRowKeys(
    [fold([1, 2, 3, 4, 5, 6, 7, 8])],
    new Map(),
  );
  assert.equal(pass1.rowKeyById.get("connector-calls:call-1"), "connector-calls:call-1");

  // 2. Older prepend merges calls 0 into the same fold group -> retains original key.
  const pass2 = assignStableTimelineRowKeys(
    [fold([0, 1, 2, 3, 4, 5, 6, 7, 8])],
    pass1.nextByMemberId,
  );
  assert.equal(pass2.rowKeyById.get("connector-calls:call-0"), "connector-calls:call-1");

  // 3. Live append adds call 9 -> retains original key.
  const pass3 = assignStableTimelineRowKeys(
    [fold([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])],
    pass2.nextByMemberId,
  );
  assert.equal(pass3.rowKeyById.get("connector-calls:call-0"), "connector-calls:call-1");

  // 4. Editing call-3 into prose splits [0..9] into [0..2], prose(call-3), [4..9]:
  //    at most one group inherits the prior key; all three rows get strictly distinct keys.
  const splitRows = [fold([0, 1, 2]), { id: "call-3" }, fold([4, 5, 6, 7, 8, 9])];
  const pass4 = assignStableTimelineRowKeys(splitRows, pass3.nextByMemberId);
  const splitKeys = splitRows.map((r) => pass4.rowKeyById.get(r.id));
  assert.equal(new Set(splitKeys).size, 3);
  assert.equal(pass4.rowKeyById.get("connector-calls:call-0"), "connector-calls:call-1");
  assert.equal(pass4.rowKeyById.get("call-3"), "call-3");
  assert.equal(pass4.rowKeyById.get("connector-calls:call-4"), "connector-calls:call-4");
});
