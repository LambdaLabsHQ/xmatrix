"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  compactChangedSegments,
  formatFoldedTextPreview,
  shouldAwaitRevisionSummary,
  shouldFoldRemovedGlimpse,
} = require("./memory-diff-model.ts");

test("compactChangedSegments leaves short changed lines untouched", () => {
  const input = [
    { text: "每月预算 " },
    { text: "1.5", change: "removed" },
    { text: "2", change: "added" },
    { text: " 万人民币。" },
  ];
  const result = compactChangedSegments(input);
  assert.equal(result.elidedChars, 0);
  assert.deepEqual(result.segments, input);
});

test("compactChangedSegments trims long unchanged prefix, bridge, and suffix while keeping topic label", () => {
  const input = [
    { text: "界面与壳层：桌面最左侧合并为单一 Workspace 入口，左侧上 Flow / 下 Memory，移除频道顶部重复书签栏；" },
    { text: "旧外层壳", change: "removed" },
    { text: "统一 DocumentSurface 外层壳", change: "added" },
    { text: "；这里还有很长一段完全没有改动过的中间桥接文字用来验证中间未改长文会被折叠为省略号；" },
    { text: "旧底栏", change: "removed" },
    { text: "新底栏", change: "added" },
    { text: "；页面常驻顶栏，划词评论嵌在正文行下，右侧详情与反链全部保留且手机底栏为 Memory 与 Flow 双向切换。" },
  ];
  const result = compactChangedSegments(input);
  assert.ok(result.elidedChars >= 60, `expected >= 60 elided chars, got ${result.elidedChars}`);
  // Topic label preserved at start of leading unchanged stretch.
  assert.equal(result.segments[0].text, "界面与壳层：");
  assert.equal(result.segments[1].elided, true);
  // Every edit segment is preserved verbatim.
  assert.ok(result.segments.some((s) => s.change === "removed" && s.text === "旧外层壳"));
  assert.ok(result.segments.some((s) => s.change === "added" && s.text === "统一 DocumentSurface 外层壳"));
  assert.ok(result.segments.some((s) => s.change === "removed" && s.text === "旧底栏"));
  assert.ok(result.segments.some((s) => s.change === "added" && s.text === "新底栏"));
  // Trailing unchanged stretch ends with an elided pill.
  assert.equal(result.segments.at(-1).elided, true);
});

test("compactChangedSegments never slices through channel:<uuid> or page:<uuid> tokens", () => {
  const ref = "channel:2a7621cd-2891-cfb3-1e76-b6b48ccc9081";
  const input = [
    { text: `很长的前置背景说明文字用来触发裁切，包含关联频道 ${ref} 与更多上下文 ` },
    { text: "旧值", change: "removed" },
    { text: "新值", change: "added" },
    { text: ` 后续还有很长的未改内容提到 ${ref} 以及其他未变更条款与验收细则说明。` },
  ];
  const result = compactChangedSegments(input);
  assert.ok(result.elidedChars > 0);
  for (const seg of result.segments) {
    assert.doesNotMatch(seg.text, /[0-9a-f]{4}-b6b48ccc9081/u);
    assert.doesNotMatch(seg.text, /channel:[0-9a-f]{1,8}$/u);
  }
});

test("shouldFoldRemovedGlimpse folds only long standalone deletions", () => {
  const shortRemoved = {
    blockId: "s",
    section: "S",
    kind: "removed",
    segments: [{ text: "待定。", change: "removed" }],
  };
  const longRemoved = {
    blockId: "s",
    section: "S",
    kind: "removed",
    segments: [{ text: "会话与共写底座：".repeat(20), change: "removed" }],
  };
  const longAdded = {
    blockId: "s",
    section: "S",
    kind: "added",
    segments: [{ text: "新增正文：".repeat(30), change: "added" }],
  };
  assert.equal(shouldFoldRemovedGlimpse(shortRemoved), false);
  assert.equal(shouldFoldRemovedGlimpse(longRemoved), true);
  assert.equal(shouldFoldRemovedGlimpse(longAdded), false);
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
  // Once Hub records a summary for headRevision (even if result was `none`), stop polling.
  assert.equal(
    shouldAwaitRevisionSummary({ ...freshDoc, summary: { text: "now", revision: 155, at: "2026-12-09T12:19:55Z" } }, "updated", now),
    false,
  );
  // Once result is present, stop polling.
  assert.equal(
    shouldAwaitRevisionSummary({
      ...freshDoc,
      revisionInfo: { ...freshDoc.revisionInfo, result: { kind: "shipped", text: "M2 core unified" } },
    }, "updated", now),
    false,
  );
  // Past 45s window, stop polling.
  assert.equal(shouldAwaitRevisionSummary(freshDoc, "updated", now + 60_000), false);
});
