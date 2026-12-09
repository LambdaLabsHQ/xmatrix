const assert = require("node:assert/strict");
const test = require("node:test");

require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { markdownToPageDoc, pageSchema } = require("@xmatrix/protocol/page-document");
const { EditorState, TextSelection } = require("prosemirror-state");
const {
  computeMergedBlockBody,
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
