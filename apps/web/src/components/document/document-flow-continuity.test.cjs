const assert = require("node:assert/strict");
const test = require("node:test");

require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { markdownToPageDoc, pageSchema } = require("@xmatrix/protocol/page-document");
const { EditorState, TextSelection } = require("prosemirror-state");
const {
  canOpenFlowBlockEditor,
  computeMergedBlockBody,
  findAdjacentCoEditableRow,
  findLastCoEditableRow,
  isCoEditableFlowRow,
  isFullBlockSelected,
  serializeFlowBlocksForCopy,
} = require("./document-flow-continuity.ts");

test("computeMergedBlockBody preserves exact join seam offset across non-empty and empty merges", () => {
  assert.deepEqual(computeMergedBlockBody("First line  ", "Second line"), {
    merged: "First line\nSecond line",
    joinOffset: 10,
  });
  assert.deepEqual(computeMergedBlockBody("Only first", "   "), {
    merged: "Only first",
    joinOffset: 10,
  });
  assert.deepEqual(computeMergedBlockBody("   ", "Second only"), {
    merged: "Second only",
    joinOffset: 0,
  });
});

test("isFullBlockSelected distinguishes partial vs full block selection for escalating Mod-a", () => {
  const doc = markdownToPageDoc("Hello world\n\nSecond paragraph");
  const partial = EditorState.create({
    schema: pageSchema,
    doc,
    selection: TextSelection.create(doc, 1, 6),
  });
  assert.equal(isFullBlockSelected(partial), false);

  const full = EditorState.create({
    schema: pageSchema,
    doc,
    selection: TextSelection.create(doc, 1, doc.content.size - 1),
  });
  assert.equal(isFullBlockSelected(full), true);

  const emptyDoc = markdownToPageDoc("");
  const emptyState = EditorState.create({ schema: pageSchema, doc: emptyDoc });
  assert.equal(isFullBlockSelected(emptyState), true);
});

test("serializeFlowBlocksForCopy joins non-empty non-recalled blocks cleanly", () => {
  const text = serializeFlowBlocksForCopy([
    { body: "First block" },
    { body: "Recalled block", recalledAt: "2026-12-09T00:00:00Z" },
    { body: "   " },
    { body: "Second block\nwith line" },
  ]);
  assert.equal(text, "First block\n\nSecond block\nwith line");
});

test("co-editable navigation and tail focus skip blocks that are actively streaming in place", () => {
  const rows = [
    { id: "message:m-1", messageId: "m-1", body: "Human block", senderKind: "user", entityVersion: 1 },
    { id: "message:m-2", messageId: "m-2", body: "AI block streaming edit:self", senderKind: "agent", entityVersion: 1 },
    { id: "message:m-3", messageId: "m-3", body: "Idle AI block", senderKind: "agent", entityVersion: 1 },
  ];
  const streamingIds = new Set(["m-2"]);
  const isStreaming = (item) => Boolean(item.messageId && streamingIds.has(item.messageId));

  assert.equal(isCoEditableFlowRow(rows[1], isStreaming), false);
  assert.equal(findAdjacentCoEditableRow(rows, "m-1", "down", isStreaming)?.messageId, "m-3");
  assert.equal(findAdjacentCoEditableRow(rows, "m-3", "up", isStreaming)?.messageId, "m-1");

  // When the tail block itself is actively streaming in place, ArrowUp/Backspace from tail skips it.
  streamingIds.add("m-3");
  assert.equal(findLastCoEditableRow(rows, isStreaming)?.messageId, "m-1");
});

test("human selection and Backspace skip guide blocks even when attributed to the owner", () => {
  const row = { messageId: "guide", body: "Setup", senderKind: "user", own: true,
    provenance: "system_fact", metadata: { kind: "xmatrix.onboarding.v1", stage: "bring-agents" } };
  assert.equal(isCoEditableFlowRow(row), false);
  assert.equal(canOpenFlowBlockEditor(row, false, () => false), false);
  assert.equal(canOpenFlowBlockEditor(row, true, () => false), false);
  assert.equal(canOpenFlowBlockEditor({ ...row, metadata: {} }, true, () => false), true);
  assert.equal(findLastCoEditableRow([row]), undefined);
  assert.equal(isCoEditableFlowRow({ ...row, provenance: undefined }), true);
});
