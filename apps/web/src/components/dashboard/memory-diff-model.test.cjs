"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { pageRichDiffBlocks } = require("@xmatrix/protocol");
const {
  clipRichDiffPreviewDoc,
  compactRichDiffDoc,
  formatFoldedTextPreview,
  shouldAwaitRevisionSummary,
  shouldFoldRemovedRichDiff,
} = require("./memory-diff-model.ts");

function flattenInline(node, out = []) {
  if (!node) return out;
  if (node.type === "text" || node.type === "diff_elided") {
    out.push(node);
    return out;
  }
  for (const child of node.content ?? []) flattenInline(child, out);
  return out;
}

test("compactRichDiffDoc leaves short changed lines untouched", () => {
  const [entry] = pageRichDiffBlocks("每月预算 1.5 万人民币。\n", "每月预算 2 万人民币。\n");
  const result = compactRichDiffDoc(entry.doc);
  assert.equal(result.elidedChars, 0);
  assert.deepEqual(result.doc, entry.doc);
});

test("compactRichDiffDoc trims long unchanged stretches while preserving bold topic label and inline code marks", () => {
  const before = [
    "**界面与壳层**：桌面最左侧合并为单一 Workspace 入口，左侧上 Flow / 下 Memory，移除频道顶部重复书签栏；",
    "`OldShell` 组件负责旧外层壳；这里还有很长一段完全没有改动过的中间桥接文字用来验证中间未改长文会被折叠为省略号；",
    "旧底栏组件；页面常驻顶栏，划词评论嵌在正文行下，右侧详情与反链全部保留且手机底栏为 Memory 与 Flow 双向切换。",
  ].join("");
  const after = [
    "**界面与壳层**：桌面最左侧合并为单一 Workspace 入口，左侧上 Flow / 下 Memory，移除频道顶部重复书签栏；",
    "`DocumentSurface` 组件负责统一外层壳；这里还有很长一段完全没有改动过的中间桥接文字用来验证中间未改长文会被折叠为省略号；",
    "新底栏组件；页面常驻顶栏，划词评论嵌在正文行下，右侧详情与反链全部保留且手机底栏为 Memory 与 Flow 双向切换。",
  ].join("");
  const [entry] = pageRichDiffBlocks(before, after);
  const result = compactRichDiffDoc(entry.doc);
  assert.ok(result.elidedChars >= 60, `expected >= 60 elided chars, got ${result.elidedChars}`);

  const inlines = flattenInline(result.doc);
  // Topic label stays bold at the very start.
  assert.equal(inlines[0].text, "界面与壳层");
  assert.ok(inlines[0].marks?.some((m) => m.type === "strong"));
  // Elided markers appear in leading, middle, and trailing stretches.
  assert.ok(inlines.filter((n) => n.type === "diff_elided").length >= 2);
  // Inline code mark on the inserted identifier stays intact.
  assert.ok(
    inlines.some((n) => n.text === "DocumentSurface" && n.marks?.some((m) => m.type === "inserted") && n.marks?.some((m) => m.type === "code")),
  );
});

test("compactRichDiffDoc never slices through channel:<uuid> or page:<uuid> tokens", () => {
  const ref = "channel:2a7621cd-2891-cfb3-1e76-b6b48ccc9081";
  const before = `很长的前置背景说明文字用来触发裁切，包含关联频道 ${ref} 与更多上下文 旧值 后续还有很长的未改内容提到 ${ref} 以及其他未变更条款与验收细则说明。`;
  const after = `很长的前置背景说明文字用来触发裁切，包含关联频道 ${ref} 与更多上下文 新值 后续还有很长的未改内容提到 ${ref} 以及其他未变更条款与验收细则说明。`;
  const [entry] = pageRichDiffBlocks(before, after);
  const result = compactRichDiffDoc(entry.doc);
  assert.ok(result.elidedChars > 0);
  for (const node of flattenInline(result.doc)) {
    if (node.type !== "text") continue;
    assert.doesNotMatch(node.text, /[0-9a-f]{4}-b6b48ccc9081/u);
    assert.doesNotMatch(node.text, /channel:[0-9a-f]{1,8}$/u);
  }
});

test("clipRichDiffPreviewDoc keeps rich marks and clips long leading context before the first edit", () => {
  const before = "This is a fairly long introductory sentence explaining the **setup** before the actual value is set to `alpha`.\n";
  const after = "This is a fairly long introductory sentence explaining the **setup** before the actual value is set to `beta`.\n";
  const [entry] = pageRichDiffBlocks(before, after);
  const clipped = clipRichDiffPreviewDoc(entry.doc, 24);
  const inlines = flattenInline(clipped);
  assert.equal(inlines[0].text, "…");
  assert.ok(
    inlines.some((n) => n.text === "beta" && n.marks?.some((m) => m.type === "inserted") && n.marks?.some((m) => m.type === "code")),
  );
});

test("shouldFoldRemovedRichDiff folds only long standalone deletions", () => {
  assert.equal(shouldFoldRemovedRichDiff({ kind: "removed", plainText: "待定。" }), false);
  assert.equal(shouldFoldRemovedRichDiff({ kind: "removed", plainText: "会话与共写底座：".repeat(20) }), true);
  assert.equal(shouldFoldRemovedRichDiff({ kind: "added", plainText: "新增正文：".repeat(30) }), false);
  assert.equal(formatFoldedTextPreview("a  b\nc", 10), "a b c");
});

test("shouldAwaitRevisionSummary only polls briefly for fresh updated revisions awaiting Hub summary", () => {
  const now = Date.parse("2026-12-09T12:20:00Z");
  const freshDoc = {
    headRevision: 155,
    summary: { text: "old", revision: 154, at: "2026-12-09T12:10:00Z" },
    revisionInfo: {
      revision: 155,
      kind: "edit",
      authors: [],
      conversationIds: [],
      basedOnRevision: 154,
      createdAt: "2026-12-09T12:19:50Z",
    },
  };
  assert.equal(shouldAwaitRevisionSummary(freshDoc, "updated", now), true);
  assert.equal(shouldAwaitRevisionSummary(freshDoc, "read", now), false);
  assert.equal(
    shouldAwaitRevisionSummary({ ...freshDoc, summary: { text: "now", revision: 155, at: "2026-12-09T12:19:55Z" } }, "updated", now),
    false,
  );
  assert.equal(
    shouldAwaitRevisionSummary({
      ...freshDoc,
      revisionInfo: { ...freshDoc.revisionInfo, result: { kind: "shipped", text: "M2 core unified" } },
    }, "updated", now),
    false,
  );
  assert.equal(shouldAwaitRevisionSummary(freshDoc, "updated", now + 60_000), false);
});
