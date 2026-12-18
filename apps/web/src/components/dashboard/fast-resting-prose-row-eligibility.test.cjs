const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  parseConnectorInvocation,
  writtenBlockCommands,
} = require("@xmatrix/protocol");
const { markdownToPageDoc } = require("@xmatrix/protocol/page-document");
const { isFastPlainSingleLineRowBody } = require("./fast-resting-prose-row-eligibility.ts");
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
