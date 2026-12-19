const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  parseConnectorInvocation,
  writtenBlockCommands,
} = require("@xmatrix/protocol");
const { markdownToPageDoc } = require("@xmatrix/protocol/page-document");
const {
  isFastPlainSingleLineRowBody,
  isFastRestingMarkdownRowBody,
} = require("./fast-resting-prose-row-eligibility.ts");
const { PLAIN_TEXT_MESSAGE_LENGTH } = require("./workspace-shell-constants.ts");

test("isFastPlainSingleLineRowBody accepts ordinary multi-script single-line prose and proves AST equivalence", () => {
  const accepted = [
    "Note mail-40-1 15047",
    "Reading channel-warm-1",
    "把当前加载频道速度提高100倍",
    "普通频道 4 项基准均通过现行发布门槛。每组 30 次，P50 为 26 ms。",
    "Hello, world? Yes — 100% ready (v5.1.29-beta.24).",
    "Emoji check 🚀🔥✅ and CJK 汉字テスト한국어",
    "Mid-sentence # not followed by tag and ## double hash mid-line",
  ];
  for (const sample of accepted) {
    assert.equal(isFastPlainSingleLineRowBody(sample), true, `expected fast path for: ${sample}`);
    const fullAst = markdownToPageDoc(sample, { onSourceText: () => {} }).toJSON();
    assert.deepEqual(
      fullAst,
      { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: sample }] }] },
      `AST mismatch for: ${sample}`,
    );
    assert.equal(parseConnectorInvocation(sample), undefined);
    assert.deepEqual(writtenBlockCommands(sample), []);
  }
});

test("isFastPlainSingleLineRowBody rejects Markdown syntax, mentions, commands, URLs, tags, control chars, and oversized bodies", () => {
  const rejected = [
    "",
    " leading space",
    "trailing space ",
    "two\nlines",
    "carriage\rreturn",
    "tab\there",
    "\uFEFFHello",
    "Hello\0world",
    "@codex check this",
    "＠codex check this",
    "@gmail:read:1a22e0",
    "/goal speed up 100x",
    "#general",
    "see #general please",
    "# Heading",
    "> quote",
    "- bullet",
    "+ bullet",
    "1.",
    "1. ordered",
    "42)",
    "42) ordered",
    "**bold**",
    "_italic_",
    "`code`",
    "~~strike~~",
    "[link](https://example.com)",
    "https://example.com",
    "WWW.example.com/test",
    "www.example.com",
    "foo &amp; bar",
    "a < b",
    "col1 | col2",
    "escaped \\* star",
    "页".repeat(PLAIN_TEXT_MESSAGE_LENGTH + 1),
  ];
  for (const sample of rejected) {
    assert.equal(isFastPlainSingleLineRowBody(sample), false, `expected fallback for: ${JSON.stringify(sample.slice(0, 60))}`);
  }
});

test("isFastRestingMarkdownRowBody accepts standard resting Markdown prose while rejecting interactive block syntax", () => {
  const acceptedMarkdown = [
    "### Batch 4 verification summary\n- Verified `POST /api/channels/open` DAG latency and Frame-0 commit isolation.\n- SQL wire bytes stayed below `1,024 KiB`.",
    "1. First item with **bold** and *italic*\n2. Second item with [PR #3721](https://github.com/LambdaLabsHQ/xmatrix/pull/3721)",
  ];
  for (const sample of acceptedMarkdown) {
    assert.equal(isFastRestingMarkdownRowBody(sample), true, `expected fast markdown path for: ${sample}`);
    assert.equal(parseConnectorInvocation(sample), undefined);
    assert.deepEqual(writtenBlockCommands(sample), []);
  }

  const rejectedMarkdown = [
    "",
    "@codex review this",
    "/goal speed up 100x",
    "See page:657c5bf7-ffef-5a4a-84e8-d2f3f1185c95#section",
    "Check channel:961d0afe-14f0-0e46-50b4-1ef5e547a342",
    "```ts\nconst x = 1;\n```",
    "- [x] task checkbox",
    "| a | b |\n|---|---|",
    "> quoted block",
    "![screenshot](https://example.com/a.png)",
    "https://example.com/video.mp4",
    "Inline math $x + y$",
    "<!-- xmatrix:superseded -->",
  ];
  for (const sample of rejectedMarkdown) {
    assert.equal(isFastRestingMarkdownRowBody(sample), false, `expected full row fallback for: ${sample}`);
  }
});
