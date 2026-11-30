const assert = require("node:assert/strict");
const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const {
  computeExposedHighWater,
  groupBySourceMessageId,
  heldScope,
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
  const previous = {
    launches: [{ launchId: "l1", sourceMessageId: "m1" }, { launchId: "l2", sourceMessageId: "m2" }],
    rejections: [{ invocationId: "r1", sourceMessageId: "m1" }],
    continuations: [{ runId: "c1", sourceMessageId: "m1" }],
    executions: [{ id: "e1", sourceMessageId: "m1" }],
    stops: [{ id: "s1", sourceMessageId: "m1" }],
    targets: [{ id: "t1", sourceMessageId: "m1" }, { id: "t2", sourceMessageId: "m2" }],
    launchChoices: [{ messageId: "m1", state: "open" }, { messageId: "m2", state: "open" }],
    asks: [{ messageId: "m1", canAsk: true }, { messageId: "m2", canAsk: true }],
    nextCursor: "cursor-1",
  };
  assert.equal(selectInvocationPlaceholderData(previous, new Set()), undefined);
  assert.equal(selectInvocationPlaceholderData(undefined, new Set(["m1"])), undefined);

  const retained = selectInvocationPlaceholderData(previous, new Set(["m1"]));
  assert.deepEqual(retained, {
    launches: [{ launchId: "l1", sourceMessageId: "m1" }],
    rejections: [{ invocationId: "r1", sourceMessageId: "m1" }],
    continuations: [{ runId: "c1", sourceMessageId: "m1" }],
    executions: [{ id: "e1", sourceMessageId: "m1" }],
    stops: [{ id: "s1", sourceMessageId: "m1" }],
    targets: [{ id: "t1", sourceMessageId: "m1" }],
    launchChoices: [{ messageId: "m1", state: "open" }],
    asks: [{ messageId: "m1", canAsk: true }],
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
