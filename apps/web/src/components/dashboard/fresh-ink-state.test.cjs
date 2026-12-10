"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  buildRippleReceipt,
  evaluateSwipeCommentGesture,
  extractFreshInkDiffLines,
  reconcileFreshInkState,
  SWIPE_COMMENT_THRESHOLD_PX,
} = require("./fresh-ink-state.ts");

test("reconcileFreshInkState stays silent on initial channel load and highlights later Agent edits", () => {
  const initialMessages = [
    {
      id: "m-1",
      messageId: "m-1",
      sequence: 1,
      body: "Price is $20.",
      entityVersion: 1,
      senderKind: "agent",
      author: "antigravity:2",
    },
  ];
  const seeded = reconcileFreshInkState({
    previousEntries: new Map(),
    previousBodies: new Map(),
    messages: initialMessages,
    viewerUserId: "user-1",
    nowMs: 1_000,
    initialized: false,
  });
  assert.equal(seeded.entries.size, 0);
  assert.equal(seeded.bodies.get("m-1").body, "Price is $20.");

  // Agent edits m-1 twice before reader acknowledges: earliest baseline must be preserved.
  const firstEdit = reconcileFreshInkState({
    previousEntries: seeded.entries,
    previousBodies: seeded.bodies,
    messages: [
      {
        ...initialMessages[0],
        body: "Price is $25.",
        entityVersion: 2,
        editedBy: { kind: "agent", label: "antigravity:2" },
        sourceExecutionId: "exec-1",
      },
    ],
    viewerUserId: "user-1",
    nowMs: 2_000,
    initialized: true,
  });
  assert.equal(firstEdit.entries.size, 1);
  assert.equal(firstEdit.entries.get("m-1").previousBody, "Price is $20.");
  assert.equal(firstEdit.entries.get("m-1").currentBody, "Price is $25.");

  const secondEdit = reconcileFreshInkState({
    previousEntries: firstEdit.entries,
    previousBodies: firstEdit.bodies,
    messages: [
      {
        ...initialMessages[0],
        body: "Price is $25/mo.",
        entityVersion: 3,
        editedBy: { kind: "agent", label: "antigravity:2" },
        sourceExecutionId: "exec-1",
      },
    ],
    viewerUserId: "user-1",
    nowMs: 2_500,
    initialized: true,
  });
  assert.equal(secondEdit.entries.get("m-1").previousBody, "Price is $20.");
  assert.equal(secondEdit.entries.get("m-1").currentBody, "Price is $25/mo.");

  // Viewer editing the same block clears Fresh Ink immediately.
  const selfEdited = reconcileFreshInkState({
    previousEntries: secondEdit.entries,
    previousBodies: secondEdit.bodies,
    messages: [
      {
        ...initialMessages[0],
        body: "Price is $29/mo.",
        entityVersion: 4,
        editedBy: { kind: "user", userId: "user:user-1", label: "Daniel" },
      },
    ],
    viewerUserId: "user-1",
    nowMs: 3_000,
    initialized: true,
  });
  assert.equal(selfEdited.entries.size, 0);
});

test("buildRippleReceipt groups by execution wave in reading order and marks only edited blocks undoable", () => {
  const entries = new Map([
    [
      "m-5",
      {
        blockId: "m-5",
        sequence: 5,
        previousBody: "old 5",
        currentBody: "new 5",
        entityVersion: 2,
        actorLabel: "antigravity:2",
        sourceExecutionId: "exec-9",
        updatedAt: 5_000,
        kind: "edited",
      },
    ],
    [
      "m-3",
      {
        blockId: "m-3",
        sequence: 3,
        previousBody: "old 3",
        currentBody: "new 3",
        entityVersion: 2,
        actorLabel: "antigravity:2",
        sourceExecutionId: "exec-9",
        updatedAt: 4_800,
        kind: "edited",
      },
    ],
    [
      "m-8",
      {
        blockId: "m-8",
        sequence: 8,
        previousBody: "",
        currentBody: "tail note",
        entityVersion: 1,
        actorLabel: "antigravity:2",
        sourceExecutionId: "exec-9",
        updatedAt: 5_200,
        kind: "added",
      },
    ],
    [
      "m-1",
      {
        blockId: "m-1",
        sequence: 1,
        previousBody: "old 1",
        currentBody: "new 1",
        entityVersion: 2,
        actorLabel: "claude:1",
        sourceExecutionId: "exec-old",
        updatedAt: 1_000,
        kind: "edited",
      },
    ],
  ]);

  const receipt = buildRippleReceipt(entries);
  assert.ok(receipt);
  assert.deepEqual(
    receipt.items.map((item) => item.label),
    ["#3", "#5", "#8"],
  );
  assert.deepEqual(receipt.undoableBlockIds, ["m-3", "m-5"]);
});

test("extractFreshInkDiffLines isolates changed lines cleanly", () => {
  const diff = extractFreshInkDiffLines(
    "Keep line\nPro plan is $20\nFooter",
    "Keep line\nPro plan is $25\nFooter",
  );
  assert.deepEqual(diff, [
    { kind: "removed", text: "Pro plan is $20" },
    { kind: "added", text: "Pro plan is $25" },
  ]);
});

test("evaluateSwipeCommentGesture ignores vertical scroll and triggers on deliberate right swipe", () => {
  assert.equal(evaluateSwipeCommentGesture(20, 40).active, false);
  assert.equal(evaluateSwipeCommentGesture(-60, 0).active, false);
  const partial = evaluateSwipeCommentGesture(30, 4);
  assert.equal(partial.active, true);
  assert.equal(partial.triggered, false);
  const full = evaluateSwipeCommentGesture(SWIPE_COMMENT_THRESHOLD_PX + 8, 6);
  assert.equal(full.active, true);
  assert.equal(full.triggered, true);
});
