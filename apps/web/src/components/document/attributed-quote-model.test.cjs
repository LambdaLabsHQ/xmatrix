"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();
const {
  classifyAttributedQuoteSource,
  extractAttributedQuoteFromHastPair,
  hasAttributedQuoteForHref,
  isAttributionMarkdownLine,
  isSafeAttributionHref,
  matchAttributionPrefix,
} = require("./attributed-quote-model.ts");

test("isAttributionMarkdownLine matches discussionHead attribution lines and rejects prose", () => {
  assert.equal(
    isAttributionMarkdownLine("— [Pool notes](https://a.test/pool)"),
    true,
  );
  assert.equal(
    isAttributionMarkdownLine("— [X 上的 Sebastian Oliver：“What if…” / X](https://x.com/seb/status/123)"),
    true,
  );
  assert.equal(
    isAttributionMarkdownLine("— [Relay \\[ops\\] › Status](<https://xmatrix.sh/app/s/pages?page=p#a b>)"),
    true,
  );
  assert.equal(
    isAttributionMarkdownLine("— [Pool notes](https://a.test/pool) extra words"),
    false,
  );
  assert.equal(isAttributionMarkdownLine("Looks great, what product is this?"), false);
});

test("matchAttributionPrefix and isSafeAttributionHref enforce strict boundaries", () => {
  assert.equal(matchAttributionPrefix("— "), 2);
  assert.equal(matchAttributionPrefix("—   "), 4);
  assert.equal(matchAttributionPrefix("- "), null);
  assert.equal(matchAttributionPrefix("— hello"), null);

  assert.equal(isSafeAttributionHref("https://x.com/user/status/1"), true);
  assert.equal(isSafeAttributionHref("http://localhost:3000/docs"), true);
  assert.equal(isSafeAttributionHref("/app/space-1/channels/ch-1"), true);
  assert.equal(isSafeAttributionHref("//evil.example/phish"), false);
  assert.equal(isSafeAttributionHref("javascript:alert(1)"), false);
  assert.equal(isSafeAttributionHref("data:text/html,hi"), false);
});

test("classifyAttributedQuoteSource distinguishes external web, internal page, and channel sources", () => {
  const xSource = classifyAttributedQuoteSource(
    "https://www.x.com/seboliver/status/12345",
    "X 上的 Sebastian Oliver：“What if your day streamed into a unified inbox…” / X",
  );
  assert.equal(xSource.kind, "web");
  assert.equal(xSource.host, "x.com");
  assert.equal(xSource.showHost, true);

  const bareHost = classifyAttributedQuoteSource("https://x.com/home", "x.com");
  assert.equal(bareHost.kind, "web");
  assert.equal(bareHost.host, "x.com");
  assert.equal(bareHost.showHost, false);

  const pageSource = classifyAttributedQuoteSource(
    "https://xmatrix.sh/app/space-1/pages?page=page-123#section",
    "Chrome 插件 › 定位",
  );
  assert.equal(pageSource.kind, "page");
  assert.equal(pageSource.showHost, false);

  const shortPageSource = classifyAttributedQuoteSource(
    "https://xmatrix.page/p/design-abc123def456",
    "设计规范",
  );
  assert.equal(shortPageSource.kind, "page");

  const shortFlowSource = classifyAttributedQuoteSource(
    "https://xmatrix.page/f/launch-abc123def456",
    "Launch Flow",
  );
  assert.equal(shortFlowSource.kind, "channel");

  const channelSource = classifyAttributedQuoteSource(
    "https://xmatrix.sh/app/space-1/channels/ch-9#message:m1",
    "claude:1 in #general",
  );
  assert.equal(channelSource.kind, "channel");
  assert.equal(channelSource.showHost, false);
});

function blockquoteNode(value) {
  return {
    type: "element",
    tagName: "blockquote",
    properties: {},
    children: [
      {
        type: "element",
        tagName: "p",
        properties: {},
        children: [{ type: "text", value }],
      },
    ],
  };
}

test("extractAttributedQuoteFromHastPair pairs ordinary blockquote + attribution paragraph and ignores callouts or extra prose", () => {
  const bq = blockquoteNode("Chat with work your agents bring");
  const sourceP = {
    type: "element",
    tagName: "p",
    properties: {},
    children: [
      { type: "text", value: "— " },
      {
        type: "element",
        tagName: "a",
        properties: { href: "https://x.com/seb/status/1" },
        children: [{ type: "text", value: "X 上的 Sebastian Oliver：“…” / X" }],
      },
    ],
  };

  const matched = extractAttributedQuoteFromHastPair(bq, sourceP);
  assert.ok(matched);
  assert.equal(matched.source.kind, "web");
  assert.equal(matched.source.host, "x.com");
  assert.equal(matched.source.label, "X 上的 Sebastian Oliver：“…” / X");
  assert.equal(matched.trailingCursorNodes.length, 0);

  // GFM callouts must never be fused with a following attribution line.
  const calloutBq = blockquoteNode("[!NOTE]\nHeads up");
  assert.equal(extractAttributedQuoteFromHastPair(calloutBq, sourceP), null);

  // Paragraphs with extra trailing prose are not pure attribution lines.
  const proseAfterLink = {
    ...sourceP,
    children: [...sourceP.children, { type: "text", value: " is where I saw this" }],
  };
  assert.equal(extractAttributedQuoteFromHastPair(bq, proseAfterLink), null);

  // Preserves trailing collaborative cursor markers.
  const withCursor = {
    ...sourceP,
    children: [...sourceP.children, { type: "element", tagName: "xmatrix-cursor", properties: {}, children: [] }],
  };
  const cursorMatch = extractAttributedQuoteFromHastPair(bq, withCursor);
  assert.ok(cursorMatch);
  assert.equal(cursorMatch.trailingCursorNodes.length, 1);
});

test("hasAttributedQuoteForHref detects matching discussionHead URLs to deduplicate browserPage footers", () => {
  const body = "> Chat with work your agents bring\n\n— [Sebastian on X](https://x.com/seb/status/1)\n\n看起来很不错";
  assert.equal(hasAttributedQuoteForHref(body, "https://x.com/seb/status/1"), true);
  assert.equal(hasAttributedQuoteForHref(body, "https://x.com/other/status/2"), false);
  assert.equal(hasAttributedQuoteForHref("Just a plain page question without quote", "https://x.com/seb/status/1"), false);
});
