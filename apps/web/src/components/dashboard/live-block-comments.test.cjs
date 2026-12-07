const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { DecorationSet } = require("prosemirror-view");
const { markdownToPageDoc } = require("@xmatrix/protocol/page-document");
const { editableMarkdownOf } = require("./live-block-editor-helpers.ts");
const { liveBlockCommentDecorationList } = require("./live-block-comments.tsx");

test("cached comment decorations can be applied twice on the same doc (WEB-18)", () => {
  const doc = markdownToPageDoc("hello world");
  const body = editableMarkdownOf(doc);
  const start = body.indexOf("hello");
  assert.ok(start >= 0);
  const cache = { current: null };
  const mounts = [{
    anchor: {
      commentMessageId: "c1",
      quote: "hello",
      range: { start, end: start + "hello".length },
    },
    element: { nodeType: 1 },
  }];

  const first = liveBlockCommentDecorationList(doc, mounts, cache);
  assert.equal(first.length, 2, "an inline passage draws a highlight and a slot widget");
  const consumed = first.slice();
  DecorationSet.create(doc, consumed);
  assert.throws(
    () => DecorationSet.create(doc, consumed),
    TypeError,
    "DecorationSet.create nulls slots it moves into child nodes",
  );

  const second = liveBlockCommentDecorationList(doc, mounts, cache);
  assert.equal(second.length, 2);
  assert.doesNotThrow(() => DecorationSet.create(doc, second));
  const drawn = DecorationSet.create(doc, liveBlockCommentDecorationList(doc, mounts, cache)).find();
  assert.equal(drawn.length, 2);
});
