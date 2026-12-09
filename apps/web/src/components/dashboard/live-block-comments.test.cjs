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

test("multi-paragraph and heading comment anchors mount beneath the final textblock without splitting headings", () => {
  const { canSplitProseMirrorTextblock, resolveEndTextblockForRange } = require("./prosemirror-inline-comment-layout.ts");

  const multiDoc = markdownToPageDoc("First paragraph alpha.\n\nSecond paragraph beta.");
  const multiBody = editableMarkdownOf(multiDoc);
  const start = multiBody.indexOf("alpha");
  const end = multiBody.indexOf("beta") + "beta".length;
  const multiMounts = [{
    anchor: { commentMessageId: "c-multi", quote: multiBody.slice(start, end), range: { start, end } },
    element: { nodeType: 1 },
  }];
  const multiDecs = DecorationSet.create(
    multiDoc,
    liveBlockCommentDecorationList(multiDoc, multiMounts, { current: null }),
  ).find();
  const multiWidget = multiDecs.find((d) => d.from === d.to);
  assert.ok(multiWidget);
  assert.equal(multiWidget.from, multiDoc.content.size, "multi-paragraph comment must mount after the second paragraph, not between paragraphs");

  const endResolved = resolveEndTextblockForRange(multiDoc, 1, multiDoc.content.size - 1);
  assert.ok(endResolved && endResolved.parent.textContent.includes("Second paragraph"));

  assert.equal(canSplitProseMirrorTextblock("paragraph"), true);
  assert.equal(canSplitProseMirrorTextblock("heading"), false);
  assert.equal(canSplitProseMirrorTextblock("code_block"), false);

  const headingDoc = markdownToPageDoc("# Long heading with comment target");
  const headingBody = editableMarkdownOf(headingDoc);
  const hStart = headingBody.indexOf("Long");
  const hEnd = hStart + "Long".length;
  const headingDecs = DecorationSet.create(
    headingDoc,
    liveBlockCommentDecorationList(
      headingDoc,
      [{ anchor: { commentMessageId: "c-h1", quote: "Long", range: { start: hStart, end: hEnd } }, element: { nodeType: 1 } }],
      { current: null },
      new Map([["c-h1", 10]]),
    ),
  ).find();
  const headingWidget = headingDecs.find((d) => d.from === d.to);
  assert.ok(headingWidget);
  assert.equal(headingWidget.from, headingDoc.content.size, "heading comments stay intact beneath the heading");
});
