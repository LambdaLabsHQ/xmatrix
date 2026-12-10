"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  buildRippleReceipt,
  evaluateSwipeCommentGesture,
  extractFreshInkDiffLines,
  projectFreshInkState,
  resolveFreshInkRevisionBaselineBody,
  SWIPE_COMMENT_THRESHOLD_PX,
} = require("./fresh-ink-state.ts");

test("projectFreshInkState stays silent without server read baseline and never flags already-read paginated history", () => {
  const historicalMessages = Array.from({ length: 9 }, (_, index) => ({
    id: `m-${index + 3}`,
    messageId: `m-${index + 3}`,
    sequence: index + 3,
    body: `Historical block #${index + 3}`,
    entityVersion: 1,
    senderKind: "agent",
    author: "claude:1",
    sentAt: `2026-12-10T17:0${index}:00.000Z`,
  }));

  // First-ever visit with no delivery_cursors baseline: silent.
  assert.equal(
    projectFreshInkState({
      messages: historicalMessages,
      readState: undefined,
      readSequence: 0,
      viewerUserId: "user-1",
    }).size,
    0,
  );

  // Opening on another device or scrolling up to load #3..#11 after already reading up to #20: silent.
  assert.equal(
    projectFreshInkState({
      messages: historicalMessages,
      readState: {
        seenAt: "2026-12-10T18:00:00.000Z",
        readAt: "2026-12-10T18:00:00.000Z",
      },
      readSequence: 20,
      viewerUserId: "user-1",
    }).size,
    0,
  );
});

test("projectFreshInkState syncs edits and per-block seen state across devices from server watermarks", () => {
  const messages = [
    {
      id: "m-3",
      messageId: "m-3",
      sequence: 3,
      body: "Price is $25/mo.",
      previousBody: "Price is $20/mo.",
      entityVersion: 3,
      senderKind: "agent",
      author: "antigravity:2",
      sentAt: "2026-12-10T17:00:00.000Z",
      editedAt: "2026-12-10T18:10:00.000Z",
      editedBy: { kind: "agent", label: "antigravity:2" },
      sourceExecutionId: "exec-1",
    },
    {
      id: "m-4",
      messageId: "m-4",
      sequence: 4,
      body: "Annual plan is $250/yr.",
      entityVersion: 2,
      senderKind: "agent",
      author: "antigravity:2",
      sentAt: "2026-12-10T17:01:00.000Z",
      editedAt: "2026-12-10T18:10:05.000Z",
      editedBy: { kind: "agent", label: "antigravity:2" },
      sourceExecutionId: "exec-1",
    },
    {
      id: "m-11",
      messageId: "m-11",
      sequence: 11,
      body: "Final reply after self-edits.",
      entityVersion: 4,
      senderKind: "agent",
      author: "antigravity:2",
      sentAt: "2026-12-10T18:09:00.000Z",
      editedAt: "2026-12-10T18:10:10.000Z",
      editedBy: { kind: "agent", label: "antigravity:2" },
      sourceExecutionId: "exec-1",
    },
  ];

  // Device B opens fresh after being away since 18:00 (readSequence=10):
  // sees edited #3, #4 AND newly added #11.
  const onOpen = projectFreshInkState({
    messages,
    readState: {
      seenAt: "2026-12-10T18:00:00.000Z",
      readAt: "2026-12-10T18:00:00.000Z",
    },
    readSequence: 10,
    viewerUserId: "user-1",
    livePreviousBodies: new Map([["m-3", "Price is $18/mo."]]),
  });
  assert.deepEqual([...onOpen.keys()], ["m-3", "m-4", "m-11"]);
  assert.equal(onOpen.get("m-3").previousBody, "Price is $18/mo.");
  assert.equal(onOpen.get("m-3").kind, "edited");
  assert.equal(onOpen.get("m-4").kind, "edited");

  // User views tail #11 on screen at 18:11 (readSequence advances 10 -> 11, readAt -> 18:11, seenAt stays 18:00):
  // newly created #11 (even though Agent used edit:self at 18:10:10 <= 18:11) clears on all devices,
  // while older in-place edits #3 and #4 remain highlighted until explicitly marked seen.
  const afterTailRead = projectFreshInkState({
    messages,
    readState: {
      seenAt: "2026-12-10T18:00:00.000Z",
      readAt: "2026-12-10T18:11:00.000Z",
    },
    readSequence: 11,
    viewerUserId: "user-1",
  });
  assert.deepEqual([...afterTailRead.keys()], ["m-3", "m-4"]);

  const reEditedMessages = messages.map((m) => (m.id === "m-4"
    ? { ...m, body: "Annual plan is $240/yr.", editedAt: "2026-12-10T18:12:00.000Z" }
    : m));
  const projectForViewer = (list, readState, readSequence = 11) =>
    projectFreshInkState({ messages: list, readState, readSequence, viewerUserId: "user-1" });

  // User taps "已读" on #4 on Phone -> synced seenBlocks removes #4 on Desktop too while keeping #3.
  const afterSingleBlockSeen = projectForViewer(messages, {
    seenAt: "2026-12-10T18:00:00.000Z",
    readAt: "2026-12-10T18:11:00.000Z",
    seenBlocks: { "m-4": "2026-12-10T18:10:05.000Z" },
  });
  assert.deepEqual([...afterSingleBlockSeen.keys()], ["m-3"]);

  // Agent edits #4 again later -> #4 lights up again on all devices.
  const afterReEdit = projectForViewer(reEditedMessages, {
    seenAt: "2026-12-10T18:00:00.000Z",
    readAt: "2026-12-10T18:11:00.000Z",
    seenBlocks: { "m-4": "2026-12-10T18:10:05.000Z" },
  });
  assert.deepEqual([...afterReEdit.keys()], ["m-3", "m-4"]);

  // User dismisses pill (seenAt advances to 18:12:00Z) -> clears everywhere.
  const afterDismiss = projectForViewer(reEditedMessages, {
    seenAt: "2026-12-10T18:12:00.000Z",
    readAt: "2026-12-10T18:12:00.000Z",
  });
  assert.equal(afterDismiss.size, 0);

  // Viewer editing #3 themselves clears #3 immediately without waiting for seenAt.
  const selfEdited = projectForViewer([
    {
      ...messages[0],
      body: "Price is $29/mo.",
      editedAt: "2026-12-10T18:15:00.000Z",
      editedBy: { kind: "user", userId: "user:user-1", label: "Daniel" },
    },
  ], {
    seenAt: "2026-12-10T18:00:00.000Z",
    readAt: "2026-12-10T18:00:00.000Z",
  }, 10);
  assert.equal(selfEdited.size, 0);
});

test("buildRippleReceipt covers all active entries in document order and scopes undo to newest edited wave", () => {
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
        updatedAt: Date.parse("2026-12-10T18:10:05.000Z"),
        changeAtIso: "2026-12-10T18:10:05.000Z",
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
        updatedAt: Date.parse("2026-12-10T18:10:02.000Z"),
        changeAtIso: "2026-12-10T18:10:02.000Z",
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
        updatedAt: Date.parse("2026-12-10T18:10:08.000Z"),
        changeAtIso: "2026-12-10T18:10:08.000Z",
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
        updatedAt: Date.parse("2026-12-10T18:05:00.000Z"),
        changeAtIso: "2026-12-10T18:05:00.000Z",
        kind: "edited",
      },
    ],
  ]);

  const receipt = buildRippleReceipt(entries);
  assert.ok(receipt);
  assert.deepEqual(
    receipt.items.map((item) => item.label),
    ["#1", "#3", "#5", "#8"],
  );
  assert.deepEqual(receipt.undoableBlockIds, ["m-3", "m-5"]);
  assert.equal(receipt.latestChangeAtIso, "2026-12-10T18:10:08.000Z");
});

test("resolveFreshInkRevisionBaselineBody selects last revision at or before seenAtIso", () => {
  const payload = {
    revisions: [
      { revision: 4, kind: "edit", body: "v4 final", createdAt: "2026-12-10T18:12:00.000Z", updatedAt: "2026-12-10T18:12:00.000Z", authors: [] },
      { revision: 3, kind: "edit", body: "v3 intermediate", createdAt: "2026-12-10T18:10:00.000Z", updatedAt: "2026-12-10T18:10:00.000Z", authors: [] },
      { revision: 2, kind: "edit", body: "v2 last seen", createdAt: "2026-12-10T17:55:00.000Z", updatedAt: "2026-12-10T17:55:00.000Z", authors: [] },
      { revision: 1, kind: "create", body: "v1 original", createdAt: "2026-12-10T17:00:00.000Z", updatedAt: "2026-12-10T17:00:00.000Z", authors: [] },
    ],
  };

  assert.equal(
    resolveFreshInkRevisionBaselineBody(payload, "v4 final", "2026-12-10T18:00:00.000Z"),
    "v2 last seen",
  );
  assert.equal(
    resolveFreshInkRevisionBaselineBody(payload, "v4 final"),
    "v3 intermediate",
  );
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
