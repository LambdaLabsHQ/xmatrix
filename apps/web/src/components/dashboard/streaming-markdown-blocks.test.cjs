const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { splitStreamingMarkdownBlocks } = require("./streaming-markdown-blocks.ts");

test("single paragraph stays entirely in activeTail", () => {
  const result = splitStreamingMarkdownBlocks("Hello streaming world");
  assert.deepEqual(result.stableBlocks, []);
  assert.deepEqual(result.stableBlockStarts, []);
  assert.equal(result.activeTail, "Hello streaming world");
  assert.equal(result.stableOffset, 0);
});

test("separates finalized paragraphs from the active trailing paragraph", () => {
  const body = "## Summary\n\nFirst paragraph settled.\n\nSecond paragraph still streaming";
  const result = splitStreamingMarkdownBlocks(body);
  assert.deepEqual(result.stableBlocks, ["## Summary", "First paragraph settled."]);
  assert.deepEqual(result.stableBlockStarts, [0, body.indexOf("First paragraph settled.")]);
  assert.equal(result.activeTail, "Second paragraph still streaming");
  assert.equal(body.slice(result.stableOffset), result.activeTail);
  assert.equal(result.stableBlocks.length, result.stableBlockStarts.length);
  for (let i = 0; i < result.stableBlocks.length; i += 1) {
    assert.equal(body.slice(result.stableBlockStarts[i], result.stableBlockStarts[i] + result.stableBlocks[i].length), result.stableBlocks[i]);
  }
});

test("does not split inside open or closed fenced code blocks containing blank lines", () => {
  const openFence = "Intro\n\n```ts\nconst a = 1;\n\nconst b = 2;";
  const r1 = splitStreamingMarkdownBlocks(openFence);
  assert.deepEqual(r1.stableBlocks, ["Intro"]);
  assert.deepEqual(r1.stableBlockStarts, [0]);
  assert.equal(r1.activeTail, "```ts\nconst a = 1;\n\nconst b = 2;");

  const closedFence = "Intro\n\n```ts\nconst a = 1;\n\nconst b = 2;\n```\n\nAfter fence";
  const r2 = splitStreamingMarkdownBlocks(closedFence);
  assert.deepEqual(r2.stableBlocks, ["Intro", "```ts\nconst a = 1;\n\nconst b = 2;\n```"]);
  assert.equal(r2.stableBlockStarts.length, 2);
  assert.equal(r2.activeTail, "After fence");
});

test("keeps loose multi-paragraph lists intact until a non-list block follows", () => {
  const looseList = "- first item\n\n  continuation paragraph\n\n- second item\n\nTrailing prose";
  const result = splitStreamingMarkdownBlocks(looseList);
  assert.deepEqual(result.stableBlocks, ["- first item\n\n  continuation paragraph\n\n- second item"]);
  assert.deepEqual(result.stableBlockStarts, [0]);
  assert.equal(result.activeTail, "Trailing prose");
});

test("bails out safely when reference link definitions or footnotes are present", () => {
  const withRef = "See [docs][1].\n\n[1]: https://example.com";
  const r1 = splitStreamingMarkdownBlocks(withRef);
  assert.deepEqual(r1.stableBlocks, []);
  assert.deepEqual(r1.stableBlockStarts, []);
  assert.equal(r1.activeTail, withRef);

  const withFootnote = "Claim[^1].\n\n[^1]: Source note";
  const r2 = splitStreamingMarkdownBlocks(withFootnote);
  assert.deepEqual(r2.stableBlocks, []);
  assert.deepEqual(r2.stableBlockStarts, []);
  assert.equal(r2.activeTail, withFootnote);
});

test("trailing blank lines keep the last block in activeTail", () => {
  const body = "Paragraph one.\n\nParagraph two.\n\n";
  const result = splitStreamingMarkdownBlocks(body);
  assert.deepEqual(result.stableBlocks, ["Paragraph one."]);
  assert.deepEqual(result.stableBlockStarts, [0]);
  assert.equal(result.activeTail, "Paragraph two.\n\n");
});

test("multi-paragraph summon keeps absolute offsets for the trailing @ line", () => {
  const body = "有没有什么做小红书 AI 搜索的站\n\n@antigravity:1 machine:devbox-alpha model:gemini-4-neon";
  const result = splitStreamingMarkdownBlocks(body);
  assert.deepEqual(result.stableBlocks, ["有没有什么做小红书 AI 搜索的站"]);
  assert.equal(result.activeTail, "@antigravity:1 machine:devbox-alpha model:gemini-4-neon");
  assert.equal(result.stableOffset, body.indexOf("@antigravity:1"));
  assert.equal(body.slice(result.stableOffset), result.activeTail);
});

test("leading blank lines and CRLF separators preserve exact stableBlockStarts and stableOffset", () => {
  const body = "\r\n\r\nFirst block\r\n\r\nSecond block\r\n\r\nTrailing block";
  const result = splitStreamingMarkdownBlocks(body);
  assert.deepEqual(result.stableBlocks, ["First block", "Second block"]);
  assert.deepEqual(result.stableBlockStarts, [body.indexOf("First block"), body.indexOf("Second block")]);
  assert.equal(result.activeTail, "Trailing block");
  assert.equal(result.stableOffset, body.indexOf("Trailing block"));
  assert.equal(body.slice(result.stableOffset), result.activeTail);
});

test("keeps attributed blockquotes and their source line in one chunk while splitting the question after", () => {
  const quote = "> Chat with work your agents bring, 1 click to complete.\n\n— [X 上的 Sebastian Oliver：“What if…” / X](https://x.com/seb/status/123)";
  const body = `${quote}\n\n看起来很不错，这是什么产品？`;
  const result = splitStreamingMarkdownBlocks(body);
  assert.deepEqual(result.stableBlocks, [quote]);
  assert.deepEqual(result.stableBlockStarts, [0]);
  assert.equal(result.activeTail, "看起来很不错，这是什么产品？");
  assert.equal(result.stableOffset, body.indexOf("看起来很不错"));
  assert.equal(body.slice(result.stableOffset), result.activeTail);

  // Two consecutive attributed quotes stay paired independently and split cleanly from trailing text.
  const second = "> Second excerpt\n\n— [Docs](https://docs.example.com/guide)";
  const multi = `${quote}\n\n${second}\n\nCompare these two.`;
  const multiRes = splitStreamingMarkdownBlocks(multi);
  assert.deepEqual(multiRes.stableBlocks, [quote, second]);
  assert.equal(multiRes.activeTail, "Compare these two.");
});
