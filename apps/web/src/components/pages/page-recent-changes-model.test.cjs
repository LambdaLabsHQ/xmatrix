const assert = require("node:assert/strict");
const test = require("node:test");
const {
  INITIAL_VISIBLE_GLIMPSES_PER_ENTRY,
  flattenRecentChangeStops,
  groupRecentChangeSections,
  partitionRecentChanges,
  primaryJumpTargetForEntry,
  shouldOpenPageInRecentChanges,
  sliceRecentChangeSections,
  stepRecentChangeIndex,
} = require("./page-recent-changes-model.ts");

test("shouldOpenPageInRecentChanges opens vertical changes only from Recent with revision history", () => {
  assert.equal(shouldOpenPageInRecentChanges("recent", 2), true);
  assert.equal(shouldOpenPageInRecentChanges("recent", 146), true);
  assert.equal(shouldOpenPageInRecentChanges("recent", 1), false);
  assert.equal(shouldOpenPageInRecentChanges("recent", null), false);
  assert.equal(shouldOpenPageInRecentChanges("tree", 12), false);
  assert.equal(shouldOpenPageInRecentChanges("direct", 12), false);
});

test("groupRecentChangeSections groups glimpses by section and extracts non-removed focus texts", () => {
  const groups = groupRecentChangeSections([
    {
      blockId: "lists",
      section: "Lists",
      kind: "changed",
      segments: [
        { text: "Memory defaults to " },
        { text: "Tree", change: "removed" },
        { text: "Recent", change: "added" },
      ],
    },
    {
      blockId: "mobile",
      section: "Mobile",
      kind: "removed",
      segments: [{ text: "Old rule", change: "removed" }],
    },
    {
      blockId: "lists",
      section: "Lists",
      kind: "added",
      segments: [{ text: "Clicking opens recent changes", change: "added" }],
    },
  ]);

  assert.equal(groups.length, 2);
  assert.equal(groups[0].blockId, "lists");
  assert.equal(groups[0].glimpses.length, 2);
  assert.deepEqual(groups[0].focusTexts, [
    "Memory defaults to Recent",
    "Clicking opens recent changes",
  ]);
  assert.equal(groups[1].blockId, "mobile");
  assert.deepEqual(groups[1].focusTexts, ["Old rule"]);

  assert.deepEqual(primaryJumpTargetForEntry(groups), {
    blockId: "lists",
    focusTexts: ["Memory defaults to Recent", "Clicking opens recent changes"],
  });
});

test("sliceRecentChangeSections caps visible lines across sections and reports hidden count", () => {
  const groups = groupRecentChangeSections([
    { blockId: "a", section: "A", kind: "added", segments: [{ text: "Line 1", change: "added" }] },
    { blockId: "a", section: "A", kind: "added", segments: [{ text: "Line 2", change: "added" }] },
    { blockId: "b", section: "B", kind: "added", segments: [{ text: "Line 3", change: "added" }] },
    { blockId: "b", section: "B", kind: "added", segments: [{ text: "Line 4", change: "added" }] },
    { blockId: "b", section: "B", kind: "added", segments: [{ text: "Line 5", change: "added" }] },
    { blockId: "c", section: "C", kind: "added", segments: [{ text: "Line 6", change: "added" }] },
  ]);

  const sliced = sliceRecentChangeSections(groups, INITIAL_VISIBLE_GLIMPSES_PER_ENTRY);
  assert.equal(sliced.hiddenCount, 2);
  assert.equal(sliced.visible.length, 2);
  assert.equal(sliced.visible[0].glimpses.length, 2);
  assert.equal(sliced.visible[1].glimpses.length, 2);
});

test("partitionRecentChanges splits unread vs earlier without dropping entries when caught up", () => {
  const entries = [
    { revision: 5 },
    { revision: 4 },
    { revision: 3 },
  ];
  const withUnread = partitionRecentChanges(entries, 3);
  assert.deepEqual(withUnread.unread.map((e) => e.revision), [5, 4]);
  assert.deepEqual(withUnread.earlier.map((e) => e.revision), [3]);

  const caughtUp = partitionRecentChanges(entries, 5);
  assert.deepEqual(caughtUp.unread, []);
  assert.deepEqual(caughtUp.earlier.map((e) => e.revision), [5, 4, 3]);

  const firstVisit = partitionRecentChanges(entries, null);
  assert.deepEqual(firstVisit.unread, []);
  assert.deepEqual(firstVisit.earlier.map((e) => e.revision), [5, 4, 3]);
});

test("flattenRecentChangeStops produces per-section stops newest-first and stepRecentChangeIndex wraps cleanly", () => {
  const stops = flattenRecentChangeStops([
    {
      revision: 5,
      basedOnRevision: 4,
      kind: "edit",
      authors: [{ kind: "agent", id: "a-1", label: "antigravity" }],
      conversationIds: [],
      createdAt: "2026-12-11T01:00:00.000Z",
      addedLines: 2,
      removedLines: 0,
      glimpses: [
        { blockId: "lists", section: "Lists", kind: "added", segments: [{ text: "Alpha", change: "added" }] },
        { blockId: "mobile", section: "Mobile", kind: "added", segments: [{ text: "Beta", change: "added" }] },
      ],
    },
    {
      revision: 4,
      basedOnRevision: 3,
      kind: "edit",
      authors: [{ kind: "user", id: "u-1", label: "Daniel" }],
      conversationIds: [],
      createdAt: "2026-12-11T00:50:00.000Z",
      addedLines: 0,
      removedLines: 0,
      glimpses: [],
    },
  ], 4);

  assert.equal(stops.length, 3);
  assert.deepEqual(stops.map((s) => [s.id, s.blockId, s.unread]), [
    ["5:0", "lists", true],
    ["5:1", "mobile", true],
    ["4:0", "", false],
  ]);
  assert.equal(stepRecentChangeIndex(0, 1, 3), 1);
  assert.equal(stepRecentChangeIndex(2, 1, 3), 0);
  assert.equal(stepRecentChangeIndex(0, -1, 3), 2);
  assert.equal(stepRecentChangeIndex(0, 1, 0), 0);
});
