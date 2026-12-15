const test = require("node:test");
const assert = require("node:assert/strict");
const { planFlowSelectionDelete } = require("./flow-selection-delete-plan.ts");

test("planFlowSelectionDelete splices single-block partial selection and places caret cleanly", () => {
  const plan = planFlowSelectionDelete(
    [{
      blockId: "m1",
      body: "Hello world from xMatrix",
      editable: true,
      hasAttachments: false,
      startOffset: 6,
      endOffset: 12,
    }],
    "",
  );
  assert.ok(plan);
  assert.equal(plan.cutMarkdown, "world ");
  assert.deepEqual(plan.ops, [
    { kind: "edit", blockId: "m1", baseBody: "Hello world from xMatrix", nextBody: "Hello from xMatrix" },
  ]);
  assert.equal(plan.focusBlockId, "m1");
  assert.equal(plan.focusCaretOffset, 6);
  assert.equal(plan.focusBodyOverride, "Hello from xMatrix");
});

test("planFlowSelectionDelete recalls a single block emptied by full selection when it has no attachments", () => {
  const plan = planFlowSelectionDelete(
    [{
      blockId: "m1",
      body: "Delete me",
      editable: true,
      hasAttachments: false,
      startOffset: 0,
      endOffset: 9,
    }],
    "",
  );
  assert.ok(plan);
  assert.equal(plan.cutMarkdown, "Delete me");
  assert.deepEqual(plan.ops, [{ kind: "recall", blockId: "m1" }]);
  assert.equal(plan.focusBlockId, null);
});

test("planFlowSelectionDelete merges contiguous cross-block selections, recalls absorbed middle/last blocks, and places caret at seam", () => {
  const plan = planFlowSelectionDelete(
    [
      { blockId: "m1", body: "Alpha beta", editable: true, hasAttachments: false, startOffset: 6, endOffset: 10 },
      { blockId: "m2", body: "Middle line", editable: true, hasAttachments: false, startOffset: 0, endOffset: 11 },
      { blockId: "m3", body: "Gamma delta", editable: true, hasAttachments: false, startOffset: 0, endOffset: 6 },
    ],
    "X",
  );
  assert.ok(plan);
  assert.equal(plan.cutMarkdown, "beta\n\nMiddle line\n\nGamma ");
  assert.deepEqual(plan.ops, [
    { kind: "edit", blockId: "m1", baseBody: "Alpha beta", nextBody: "Alpha Xdelta" },
    { kind: "recall", blockId: "m2" },
    { kind: "recall", blockId: "m3" },
  ]);
  assert.equal(plan.focusBlockId, "m1");
  assert.equal(plan.movedSuffixFrom, "m3");
  assert.equal(plan.focusCaretOffset, 7);
});

test("planFlowSelectionDelete trims untouched boundary blocks (e.g. range ending at offset 0 of next block)", () => {
  const plan = planFlowSelectionDelete(
    [
      { blockId: "m1", body: "First block", editable: true, hasAttachments: false, startOffset: 6, endOffset: 11 },
      { blockId: "m2", body: "Untouched next", editable: true, hasAttachments: false, startOffset: 0, endOffset: 0 },
    ],
    "",
  );
  assert.ok(plan);
  assert.deepEqual(plan.ops, [
    { kind: "edit", blockId: "m1", baseBody: "First block", nextBody: "First " },
  ]);
  assert.equal(plan.focusBlockId, "m1");
  assert.equal(plan.focusCaretOffset, 6);
});

test("planFlowSelectionDelete never merges across or mutates a non-editable barrier block", () => {
  const plan = planFlowSelectionDelete(
    [
      { blockId: "m1", body: "Before card tail", editable: true, hasAttachments: false, startOffset: 7, endOffset: 16 },
      { blockId: "card-1", body: "Connector card", editable: false, hasAttachments: false, startOffset: 0, endOffset: 14 },
      { blockId: "m2", body: "After card keep", editable: true, hasAttachments: false, startOffset: 0, endOffset: 11 },
    ],
    "",
  );
  assert.ok(plan);
  assert.equal(plan.movedSuffixFrom, undefined);
  assert.deepEqual(plan.ops, [
    { kind: "edit", blockId: "m1", baseBody: "Before card tail", nextBody: "Before " },
    { kind: "edit", blockId: "m2", baseBody: "After card keep", nextBody: "keep" },
  ]);
  assert.equal(plan.focusBlockId, "m1");
  assert.equal(plan.focusCaretOffset, 7);
});

test("planFlowSelectionDelete returns null when only non-editable blocks are selected", () => {
  const plan = planFlowSelectionDelete(
    [{ blockId: "sys-1", body: "System event", editable: false, hasAttachments: false, startOffset: 0, endOffset: 12 }],
    "",
  );
  assert.equal(plan, null);
});
