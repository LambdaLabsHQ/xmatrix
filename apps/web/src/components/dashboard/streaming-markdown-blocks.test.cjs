const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { splitStreamingMarkdownBlocks } = require("./streaming-markdown-blocks.ts");

test("single paragraph stays entirely in activeTail", () => {
  const result = splitStreamingMarkdownBlocks("Hello streaming world");
  assert.deepEqual(result.stableBlocks, []);
  assert.equal(result.activeTail, "Hello streaming world");
  assert.equal(result.stableOffset, 0);
});

test("separates finalized paragraphs from the active trailing paragraph", () => {
  const body = "## Summary\n\nFirst paragraph settled.\n\nSecond paragraph still streaming";
  const result = splitStreamingMarkdownBlocks(body);
  assert.deepEqual(result.stableBlocks, ["## Summary", "First paragraph settled."]);
  assert.equal(result.activeTail, "Second paragraph still streaming");
  assert.equal(body.slice(result.stableOffset), result.activeTail);
});

test("does not split inside open or closed fenced code blocks containing blank lines", () => {
  const openFence = "Intro\n\n```ts\nconst a = 1;\n\nconst b = 2;";
  const r1 = splitStreamingMarkdownBlocks(openFence);
  assert.deepEqual(r1.stableBlocks, ["Intro"]);
  assert.equal(r1.activeTail, "```ts\nconst a = 1;\n\nconst b = 2;");

  const closedFence = "Intro\n\n```ts\nconst a = 1;\n\nconst b = 2;\n```\n\nAfter fence";
  const r2 = splitStreamingMarkdownBlocks(closedFence);
  assert.deepEqual(r2.stableBlocks, ["Intro", "```ts\nconst a = 1;\n\nconst b = 2;\n```"]);
  assert.equal(r2.activeTail, "After fence");
});

test("keeps loose multi-paragraph lists intact until a non-list block follows", () => {
  const looseList = "- first item\n\n  continuation paragraph\n\n- second item\n\nTrailing prose";
  const result = splitStreamingMarkdownBlocks(looseList);
  assert.deepEqual(result.stableBlocks, ["- first item\n\n  continuation paragraph\n\n- second item"]);
  assert.equal(result.activeTail, "Trailing prose");
});

test("bails out safely when reference link definitions or footnotes are present", () => {
  const withRef = "See [docs][1].\n\n[1]: https://example.com";
  const r1 = splitStreamingMarkdownBlocks(withRef);
  assert.deepEqual(r1.stableBlocks, []);
  assert.equal(r1.activeTail, withRef);

  const withFootnote = "Claim[^1].\n\n[^1]: Source note";
  const r2 = splitStreamingMarkdownBlocks(withFootnote);
  assert.deepEqual(r2.stableBlocks, []);
  assert.equal(r2.activeTail, withFootnote);
});

test("trailing blank lines keep the last block in activeTail", () => {
  const body = "Paragraph one.\n\nParagraph two.\n\n";
  const result = splitStreamingMarkdownBlocks(body);
  assert.deepEqual(result.stableBlocks, ["Paragraph one."]);
  assert.equal(result.activeTail, "Paragraph two.\n\n");
});
