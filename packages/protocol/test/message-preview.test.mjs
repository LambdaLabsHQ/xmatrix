import assert from "node:assert/strict";
import test from "node:test";
import {
  compactMessageBodyPreview,
  inlinePreviewSegments,
  plainPreviewText,
  stripCommentHeaderForPreview,
} from "../dist/index.js";

test("compactMessageBodyPreview converts multiline headings, lists, quotes, code fences, and tables into balanced rich preview markdown", () => {
  const headingAndList = [
    "### 问题定位：为什么实时文档更新丢失",
    "",
    "- **根因**：`edit:self` 未广播",
    "- [x] 已修复",
    "- [ ] 待回归",
  ].join("\n");
  const compacted = compactMessageBodyPreview(headingAndList);
  assert.equal(compacted, "**问题定位：为什么实时文档更新丢失** • **根因**：`edit:self` 未广播 ☑ 已修复 ☐ 待回归");
  assert.deepEqual(inlinePreviewSegments(compacted), [
    { mark: "strong", text: "问题定位：为什么实时文档更新丢失" },
    { mark: "text", text: " • " },
    { mark: "strong", text: "根因" },
    { mark: "text", text: "：" },
    { mark: "code", text: "edit:self" },
    { mark: "text", text: " 未广播 ☑ 已修复 ☐ 待回归" },
  ]);
  assert.equal(
    plainPreviewText(compacted),
    "问题定位：为什么实时文档更新丢失 • 根因：edit:self 未广播 ☑ 已修复 ☐ 待回归",
  );

  assert.equal(
    compactMessageBodyPreview("```ts\nconst ok = true;\nreturn ok;\n```"),
    "`const ok = true; return ok;`",
  );
  assert.equal(
    compactMessageBodyPreview("> [!NOTE] 发布前检查\n> ### 先合并\n> ---\n> 再发 beta"),
    "发布前检查 **先合并** 再发 beta",
  );
  assert.equal(
    compactMessageBodyPreview("| 模块 | 状态 |\n| --- | --- |\n| Hub | 已修复 |"),
    "模块 · 状态 Hub · 已修复",
  );
  assert.equal(
    compactMessageBodyPreview("### **重复加粗** 与 `code`"),
    "**重复加粗 与 `code`**",
  );
});

test("compactMessageBodyPreview closes truncated inline formatting cleanly within 240 code units", () => {
  const longHeading = `### ${"长".repeat(250)}`;
  const preview = compactMessageBodyPreview(longHeading);
  assert.ok(preview.length <= 240, `expected <= 240 code units, got ${preview.length}`);
  assert.ok(preview.startsWith("**长") && preview.endsWith("...**"), `unexpected preview: ${preview}`);
  assert.deepEqual(inlinePreviewSegments(preview), [
    { mark: "strong", text: `${"长".repeat(233)}...` },
  ]);
});

test("inlinePreviewSegments renders legacy flattened database previews without raw markdown syntax", () => {
  assert.deepEqual(inlinePreviewSegments("### 问题定位：为什么..."), [
    { mark: "strong", text: "问题定位：为什么..." },
  ]);
  assert.deepEqual(inlinePreviewSegments("### 修复 `edit:self` 问题 ## 下一步 检查 CI"), [
    { mark: "strong", text: "修复 " },
    { mark: "code", text: "edit:self" },
    { mark: "strong", text: " 问题" },
    { mark: "text", text: " " },
    { mark: "strong", text: "下一步 检查 CI" },
  ]);
  assert.deepEqual(inlinePreviewSegments("```ts const x = 1; ``` 完成"), [
    { mark: "code", text: "const x = 1;" },
    { mark: "text", text: " 完成" },
  ]);
  assert.deepEqual(inlinePreviewSegments("```ts const truncated = 1..."), [
    { mark: "code", text: "const truncated = 1..." },
  ]);
  assert.deepEqual(inlinePreviewSegments("> 引用内容 **重点**"), [
    { mark: "text", text: "引用内容 " },
    { mark: "strong", text: "重点" },
  ]);
  assert.deepEqual(inlinePreviewSegments("- [x] 已完成"), [
    { mark: "text", text: "☑ 已完成" },
  ]);
  assert.deepEqual(inlinePreviewSegments("- 第一项"), [
    { mark: "text", text: "• 第一项" },
  ]);
  assert.deepEqual(inlinePreviewSegments("**[PR #123](https://example.test/pr/123)** & ![](https://example.test/a.png)"), [
    { mark: "strong", text: "PR #123" },
    { mark: "text", text: " & [Image]" },
  ]);
  assert.deepEqual(inlinePreviewSegments("See <https://xmatrix.sh> and <b>literal</b>"), [
    { mark: "text", text: "See https://xmatrix.sh and <b>literal</b>" },
  ]);
});

test("stripCommentHeaderForPreview strips both multiline and legacy flattened comment fences", () => {
  assert.equal(
    stripCommentHeaderForPreview("```comment\ntarget: m-1\nquote: 原文\n```\n批注正文"),
    "批注正文",
  );
  assert.equal(
    stripCommentHeaderForPreview("```comment target: m-1 quote: 原文 ``` 批注正文"),
    "批注正文",
  );
  assert.equal(
    compactMessageBodyPreview("```comment\ntarget: m-1\nquote: 原文\n```\n### 批注结论"),
    "**批注结论**",
  );
});

test("message-preview handles table separators, closing ATX hashes, and 25k-tab adversarial lines linearly", () => {
  assert.equal(compactMessageBodyPreview("Col A | Col B\n:--- | ---: \n| 1 | 2 |"), "Col A | Col B 1 · 2");
  assert.equal(compactMessageBodyPreview("## Heading ##"), "**Heading**");
  assert.equal(compactMessageBodyPreview("## C#"), "**C#**");

  const tabs = "\t".repeat(25_000);
  const start = performance.now();
  assert.equal(compactMessageBodyPreview(`${tabs}x`), "x");
  assert.equal(compactMessageBodyPreview(`--- | ---${tabs}x`), "--- | --- x");
  assert.equal(inlinePreviewSegments(`# ${tabs}x`).length, 1);
  assert.equal(plainPreviewText(`# a${tabs}x`), "a x");
  const elapsedMs = performance.now() - start;
  assert.ok(elapsedMs < 300, `expected linear preview parsing, took ${elapsedMs.toFixed(1)}ms`);
});
