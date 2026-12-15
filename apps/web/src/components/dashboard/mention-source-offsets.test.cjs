const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { splitStreamingMarkdownBlocks } = require("./streaming-markdown-blocks.ts");
const { commentPassageAttribute, mentionSourceAbsoluteOffsets } = require("./mention-source-offsets.ts");

const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const { markdownToPageJson } = require("@xmatrix/protocol");
const { pageJsonToHast } = require("./page-doc-hast.ts");
const { renderPageHastToReact } = require("./page-doc-react-renderer.tsx");
const {
  buildMentionReadMessageScope,
  MarkdownSourceBaseOffsetProvider,
  MentionReadMessageScopeProvider,
} = require("./mention-read-chip.tsx");

test("chunk-local AST offsets map back onto the full birthplace body", () => {
  const sourceBody = "有没有什么做小红书 AI 搜索的站\n\n@antigravity:1 machine:devbox-alpha model:gemini-4-neon";
  const split = splitStreamingMarkdownBlocks(sourceBody);
  assert.equal(split.activeTail, "@antigravity:1 machine:devbox-alpha model:gemini-4-neon");

  // A chunk-local markdown text node covering the whole summon line starts at 0.
  // Against the full sourceBody with base 0 that slice is the Chinese prose, so mapping fails.
  const withoutBase = mentionSourceAbsoluteOffsets(
    sourceBody,
    { start: 0, end: split.activeTail.length },
    split.activeTail,
    0,
  );
  assert.equal(withoutBase, undefined);

  const withBase = mentionSourceAbsoluteOffsets(
    sourceBody,
    { start: 0, end: split.activeTail.length },
    split.activeTail,
    split.stableOffset,
  );
  assert.ok(withBase);
  assert.equal(withBase.get(0), split.stableOffset);
  assert.equal(sourceBody.slice(withBase.get(0), withBase.get(0) + split.activeTail.length), split.activeTail);
});

test("full-document offsets stay identity-mapped when chunk base is 0", () => {
  const sourceBody = "@antigravity:1 machine:devbox-alpha model:gemini-4-neon";
  const mapped = mentionSourceAbsoluteOffsets(
    sourceBody,
    { start: 0, end: sourceBody.length },
    sourceBody,
    0,
  );
  assert.ok(mapped);
  assert.equal(mapped.get(0), 0);
});

test("CRLF and leading blank lines map middle and trailing chunk mentions to exact source offsets", () => {
  const sourceBody = "\r\n\r\nIntro prose\r\n\r\nMiddle @codex repo:LambdaLabsHQ/xmatrix\r\n\r\n@antigravity:1 machine:devbox-alpha";
  const split = splitStreamingMarkdownBlocks(sourceBody);
  assert.equal(split.stableBlocks.length, 2);

  const middleBlock = split.stableBlocks[1];
  const middleAt = middleBlock.indexOf("@codex");
  const middleMapped = mentionSourceAbsoluteOffsets(
    sourceBody,
    { start: 0, end: middleBlock.length },
    middleBlock,
    split.stableBlockStarts[1],
  );
  assert.ok(middleMapped);
  assert.equal(middleMapped.get(middleAt), sourceBody.indexOf("@codex"));

  const tailMapped = mentionSourceAbsoluteOffsets(
    sourceBody,
    { start: 0, end: split.activeTail.length },
    split.activeTail,
    split.stableOffset,
  );
  assert.ok(tailMapped);
  assert.equal(tailMapped.get(0), sourceBody.indexOf("@antigravity:1"));
});

test("commentPassageAttribute shifts chunk-local AST offsets by chunkBaseOffset", () => {
  const sourceBody = "Repeated paragraph\n\nSecond paragraph\n\nRepeated paragraph";
  const split = splitStreamingMarkdownBlocks(sourceBody);
  assert.equal(split.stableBlocks.length, 2);

  const first = commentPassageAttribute({ start: { offset: 0 }, end: { offset: split.stableBlocks[0].length } }, split.stableBlockStarts[0]);
  const second = commentPassageAttribute({ start: { offset: 0 }, end: { offset: split.stableBlocks[1].length } }, split.stableBlockStarts[1]);
  const third = commentPassageAttribute({ start: { offset: 0 }, end: { offset: split.activeTail.length } }, split.stableOffset);

  assert.equal(first["data-comment-passage"], `0:${"Repeated paragraph".length}`);
  assert.equal(second["data-comment-passage"], `${sourceBody.indexOf("Second paragraph")}:${sourceBody.indexOf("Second paragraph") + "Second paragraph".length}`);
  const thirdStart = sourceBody.lastIndexOf("Repeated paragraph");
  assert.equal(third["data-comment-passage"], `${thirdStart}:${thirdStart + "Repeated paragraph".length}`);
  assert.deepEqual({ ...commentPassageAttribute(undefined, 10) }, {});
  assert.deepEqual({ ...commentPassageAttribute({ start: { offset: 5 }, end: { offset: 5 } }, 10) }, {});
});

function renderChunk(body, start = 0, end = body.length, receipts = {}) {
  const scope = buildMentionReadMessageScope({ displayBody: body, ...receipts });
  const doc = markdownToPageJson(body.slice(start, end), { includeSourceSpans: true });
  return renderToStaticMarkup(
    createElement(MentionReadMessageScopeProvider, { scope },
      createElement(MarkdownSourceBaseOffsetProvider, { offset: start }, renderPageHastToReact(pageJsonToHast(doc)))),
  );
}

test("Markdown leaves cannot turn a partial name or a decoded character into a summon", () => {
  for (const source of ["@clau&#100;e", "@claude&#63;", "**@claude**？", String.raw`\@claude`]) {
    assert.doesNotMatch(renderChunk(source), /app-mention-chip/u, source);
  }
});

test("only the literal summon gets a chip across chunks with identical rendered names", () => {
  const first = "😀 @clau&#100;e";
  const body = first + "\n\n&amp; @claude review";
  const receipts = { reusedInstances: [{
    sourceMention: "@claude", instanceId: "ch:1", agentName: "claude", channelInstanceId: "1", mode: "live",
  }] };
  assert.doesNotMatch(renderChunk(body, 0, first.length, receipts), /app-mention-chip/u);
  const valid = renderChunk(body, first.length + 2, body.length, receipts);
  assert.match(valid, /data-reused-instance="ch:1"/u);
  assert.match(valid, /&amp; /u);
  assert.match(valid, / review/u);
});
