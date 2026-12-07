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

test("liveBlockCommentDecorationList mounts mid-paragraph widgets at the exact visual line end", () => {
  const bodyText = "正在排查前端状态机、请求链路与 Hub 历史查询路径，确认卡死或超长阻塞的根因。";
  const doc = markdownToPageDoc(bodyText);
  const body = editableMarkdownOf(doc);
  const start = body.indexOf("前端状态机");
  const end = start + "前端状态机".length;
  const lineEndMarkdownOffset = body.indexOf("阻塞的根因");
  assert.ok(start >= 0 && lineEndMarkdownOffset > end);

  const mounts = [{
    anchor: {
      commentMessageId: "c-visual",
      quote: "前端状态机",
      range: { start, end },
    },
    element: { nodeType: 1 },
  }];

  // Without visual-line break -> mounts after the paragraph (doc.content.size).
  const unsplit = DecorationSet.create(
    doc,
    liveBlockCommentDecorationList(doc, mounts, { current: null }),
  ).find();
  const unsplitWidget = unsplit.find((d) => d.from === d.to);
  assert.ok(unsplitWidget);
  assert.equal(unsplitWidget.from, doc.content.size);

  // With measured mid-paragraph visual-line break -> mounts inside <p> right at lineEndPos.
  const lineEndPmPos = 1 + lineEndMarkdownOffset;
  const split = DecorationSet.create(
    doc,
    liveBlockCommentDecorationList(doc, mounts, { current: null }, new Map([["c-visual", lineEndPmPos]])),
  ).find();
  const splitWidget = split.find((d) => d.from === d.to);
  assert.ok(splitWidget);
  assert.equal(splitWidget.from, lineEndPmPos);
  assert.ok(splitWidget.from < doc.content.size - 1);
});
