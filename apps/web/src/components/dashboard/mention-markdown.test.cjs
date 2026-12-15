const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
require("./typescript-require.cjs").installTypeScriptRequire();

const { markdownToPageJson } = require("@xmatrix/protocol");
const { pageJsonToHast } = require("./page-doc-hast.ts");
const { renderPageHastToReact } = require("./page-doc-react-renderer.tsx");
const {
  buildMentionReadMessageScope,
  MarkdownSourceBaseOffsetProvider,
  MentionReadMessageScopeProvider,
} = require("./mention-read-chip.tsx");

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
