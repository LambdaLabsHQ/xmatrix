const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
require("./typescript-require.cjs").installTypeScriptRequire();

const { markdownToPageJson } = require("@xmatrix/protocol");
const { pageJsonToHast } = require("./page-doc-hast.ts");
const { renderPageHastToReact } = require("./page-doc-react-renderer.tsx");
const {
  STREAMING_PENDING_LINK_HREF,
  stabilizeStreamingMarkdownLinks,
} = require("./streaming-markdown-links.ts");

test("stabilizes incomplete trailing Markdown link across progressive URL prefixes", () => {
  const prefixes = [
    "保留沿河的步道，傍晚去看落日。[步行地图](",
    "保留沿河的步道，傍晚去看落日。[步行地图](ht",
    "保留沿河的步道，傍晚去看落日。[步行地图](https://example.org/riverside/walk/sunset",
    "保留沿河的步道，傍晚去看落日。[步行地图](https://example.org/riverside/walk/sunset \"河边路线",
    "保留沿河的步道，傍晚去看落日。[步行地图](<https://example.org/riverside walk",
    "保留沿河的步道，傍晚去看落日。[设计规范](page:267f5468-ba71-5e2d",
  ];
  for (const sample of prefixes) {
    const res = stabilizeStreamingMarkdownLinks(sample);
    assert.equal(res.stabilized, true, `expected stabilized for: ${sample}`);
    assert.ok(
      res.text.endsWith(`](${STREAMING_PENDING_LINK_HREF})`),
      `unexpected rewrite for ${sample}: ${res.text}`,
    );
  }
});

test("stabilizes an incomplete link at the end of an earlier paragraph during multi-paragraph stream edits", () => {
  const body = [
    "## 周末散步路线",
    "",
    "保留沿河的步道，傍晚去看落日。[步行地图](https://example.org/riverside/walk/sunset",
    "",
    "在桥下集合，沿着河往东走。",
    "",
    "下一站是旧书店。",
  ].join("\n");

  const res = stabilizeStreamingMarkdownLinks(body);
  assert.equal(res.stabilized, true);
  assert.equal(
    res.text,
    [
      "## 周末散步路线",
      "",
      `保留沿河的步道，傍晚去看落日。[步行地图](${STREAMING_PENDING_LINK_HREF})`,
      "",
      "在桥下集合，沿着河往东走。",
      "",
      "下一站是旧书店。",
    ].join("\n"),
  );
});

test("tracks balanced nested parentheses in URLs and leaves closed links untouched", () => {
  const stillOpen = "See [Wikipedia](https://en.wikipedia.org/wiki/Foo_(bar)";
  const openRes = stabilizeStreamingMarkdownLinks(stillOpen);
  assert.equal(openRes.stabilized, true);
  assert.equal(openRes.text, `See [Wikipedia](${STREAMING_PENDING_LINK_HREF})`);

  const closed = "See [Wikipedia](https://en.wikipedia.org/wiki/Foo_(bar))";
  const closedRes = stabilizeStreamingMarkdownLinks(closed);
  assert.equal(closedRes.stabilized, false);
  assert.equal(closedRes.text, closed);
});

test("preserves earlier closed links and skips non-link prose before a trailing streaming link", () => {
  const twoLinks = "先看 [首页](https://example.com) 再看 [步行地图](https://example.org/riverside/walk/sunset";
  const res1 = stabilizeStreamingMarkdownLinks(twoLinks);
  assert.equal(res1.stabilized, true);
  assert.equal(
    res1.text,
    `先看 [首页](https://example.com) 再看 [步行地图](${STREAMING_PENDING_LINK_HREF})`,
  );

  const proseThenLink = "Compare [a](b + c) or [x](plain words and [步行地图](https://example.org/walk";
  const res2 = stabilizeStreamingMarkdownLinks(proseThenLink);
  assert.equal(res2.stabilized, true);
  assert.equal(
    res2.text,
    `Compare [a](b + c) or [x](plain words and [步行地图](${STREAMING_PENDING_LINK_HREF})`,
  );
});

test("ignores images, inline code, fenced code blocks, escapes, empty labels, non-URL prose, and literal sentinel text", () => {
  const untouchedSamples = [
    "![sunset](https://example.org/sunset.png",
    "Inline `[步行地图](https://example.org/riverside` code",
    "```md\n[步行地图](https://example.org/riverside\n```",
    "~~~\n[步行地图](https://example.org/riverside",
    "Escaped \\[步行地图](https://example.org/riverside",
    "Empty label [](https://example.org/riverside",
    "Math [x](a + b + c",
    `Literal [spoof](${STREAMING_PENDING_LINK_HREF})`,
  ];
  for (const sample of untouchedSamples) {
    const res = stabilizeStreamingMarkdownLinks(sample);
    assert.equal(res.stabilized, false, `should not stabilize: ${sample}`);
    assert.equal(res.text, sample);
  }
});

test("renders pending streaming link as non-clickable medium-weight span, activates <a> on close, and restores raw text when uncommitted", () => {
  const incomplete = "保留沿河的步道，傍晚去看落日。[**步行**地图](https://example.org/riverside/walk/sunset";
  const stabilized = stabilizeStreamingMarkdownLinks(incomplete);
  assert.equal(stabilized.stabilized, true);

  // While streaming: non-clickable pending span with matching font-medium typography, no raw URL.
  const pendingDoc = markdownToPageJson(stabilized.text, { includeSourceSpans: true });
  const pendingHast = pageJsonToHast(pendingDoc, new Set(), { count: 0 }, { allowPendingStreamingLink: true });
  const pendingHtml = renderToStaticMarkup(createElement("div", null, renderPageHastToReact(pendingHast, {})));
  assert.match(pendingHtml, /data-streaming-link="pending"/);
  assert.match(pendingHtml, /font-medium/);
  assert.match(pendingHtml, /<strong>步行<\/strong>地图/);
  assert.doesNotMatch(pendingHtml, /<a\b/);
  assert.doesNotMatch(pendingHtml, /example\.org/);

  // Once `)` arrives: becomes a real clickable <a>.
  const closedDoc = markdownToPageJson(`${incomplete})`, { includeSourceSpans: true });
  const closedHast = pageJsonToHast(closedDoc, new Set(), { count: 0 });
  const closedHtml = renderToStaticMarkup(createElement("div", null, renderPageHastToReact(closedHast, {})));
  assert.match(closedHtml, /<a[^>]+href="https:\/\/example\.org\/riverside\/walk\/sunset"/);
  assert.doesNotMatch(closedHtml, /data-streaming-link/);

  // If stream ends without `)`: raw verbatim Markdown is restored (brackets + URL visible).
  const rawDoc = markdownToPageJson(incomplete, { includeSourceSpans: true });
  const rawHast = pageJsonToHast(rawDoc, new Set(), { count: 0 });
  const rawHtml = renderToStaticMarkup(createElement("div", null, renderPageHastToReact(rawHast, {})));
  assert.doesNotMatch(rawHtml, /data-streaming-link/);
  assert.match(rawHtml, /\[<strong>步行<\/strong>地图\]\(/);
  assert.match(rawHtml, /https:\/\/example\.org\/riverside\/walk\/sunset/);

  // Untrusted literal sentinel href without allowPendingStreamingLink must never emit pending link or <a>.
  const spoofDoc = markdownToPageJson(`[spoof](${STREAMING_PENDING_LINK_HREF})`, { includeSourceSpans: true });
  const spoofHast = pageJsonToHast(spoofDoc, new Set(), { count: 0 });
  const spoofHtml = renderToStaticMarkup(createElement("div", null, renderPageHastToReact(spoofHast, {})));
  assert.doesNotMatch(spoofHtml, /data-streaming-link/);
  assert.doesNotMatch(spoofHtml, /<a\b/);
});
