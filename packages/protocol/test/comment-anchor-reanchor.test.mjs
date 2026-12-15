import test from "node:test";
import assert from "node:assert/strict";
import {
  diffTextEditHunks,
  formatInlineCommentBlock,
  parseInlineCommentBlock,
  reanchorCommentSpan,
  withInlineCommentAnchor,
} from "../dist/index.js";

test("reanchorCommentSpan reproduces Daniel's exact case: deleting trailing parenthetical keeps comment anchored on surviving text", () => {
  const before = "- **Agent Router 头部大户**（`lirikego@gmail.com`）：昨夜调 1 次 `claude-fable-5-2`（Key `deepseek-v4.1-flash`），3h 前又调 4 次";
  const after = "- **Agent Router 头部大户**（`lirikego@gmail.com`）：昨夜调 1 次 `claude-fable-5-2`，3h 前又调 4 次";
  const start = before.indexOf("夜调 1 次");
  const end = before.indexOf("，3h 前");
  const res = reanchorCommentSpan({
    previousBody: before,
    nextBody: after,
    range: { start, end },
    quote: "夜调 1 次 claude-fable-5-2（Key deepseek-v4.1-flash）",
  });
  assert.equal(res.status, "updated");
  assert.equal(res.changed, true);
  assert.ok(res.range);
  assert.equal(after.slice(res.range.start, res.range.end), "夜调 1 次 `claude-fable-5-2`");
  assert.equal(res.quote, "夜调 1 次 'claude-fable-5-2'");
});

test("reanchorCommentSpan handles insertion inside, replacement inside, full replacement, and enclosing replacement", () => {
  // Inner insertion
  const ins = reanchorCommentSpan({
    previousBody: "Deploy beta now.",
    nextBody: "Deploy beta 26 now.",
    range: { start: 7, end: 11 },
    quote: "beta",
  });
  assert.equal(ins.status, "preserved"); // insertion right at end boundary (index 11) stays outside
  assert.deepEqual(ins.range, { start: 7, end: 11 });

  const innerIns = reanchorCommentSpan({
    previousBody: "Deploy beta-now please.",
    nextBody: "Deploy beta-26-now please.",
    range: { start: 7, end: 15 },
    quote: "beta-now",
  });
  assert.equal(innerIns.status, "updated");
  assert.ok(innerIns.range);
  assert.equal("Deploy beta-26-now please.".slice(innerIns.range.start, innerIns.range.end), "beta-26-now");

  // Exact full replacement pins comment right on replacement text
  const fullRep = reanchorCommentSpan({
    previousBody: "Using deepseek-v4.1-flash for triage.",
    nextBody: "Using claude-fable-5-2 for triage.",
    range: { start: 6, end: 25 },
    quote: "deepseek-v4.1-flash",
  });
  assert.equal(fullRep.status, "updated");
  assert.ok(fullRep.range);
  assert.equal("Using claude-fable-5-2 for triage.".slice(fullRep.range.start, fullRep.range.end), "claude-fable-5-2");
  assert.equal(fullRep.quote, "claude-fable-5-2");

  // Enclosing rewrite where token diff aligns "draft" -> "revised"
  const encRep = reanchorCommentSpan({
    previousBody: "Header\nOld draft sentence here.\nFooter",
    nextBody: "Header\nCompletely revised conclusion.\nFooter",
    range: { start: 11, end: 16 },
    quote: "draft",
  });
  assert.equal(encRep.status, "updated");
  assert.ok(encRep.range);
  assert.equal(
    "Header\nCompletely revised conclusion.\nFooter".slice(encRep.range.start, encRep.range.end),
    "revised",
  );

  // Full single-token enclosing rewrite with zero shared tokens pins onto the replacement
  const noSharedTok = reanchorCommentSpan({
    previousBody: "Header\nOldDraft\nFooter",
    nextBody: "Header\nRevisedConclusion\nFooter",
    range: { start: 7, end: 15 },
    quote: "OldDraft",
  });
  assert.equal(noSharedTok.status, "updated");
  assert.ok(noSharedTok.range);
  assert.equal(
    "Header\nRevisedConclusion\nFooter".slice(noSharedTok.range.start, noSharedTok.range.end),
    "RevisedConclusion",
  );
});

test("reanchorCommentSpan degrades to deleted only when anchor is completely removed with zero replacement", () => {
  const fullDel = reanchorCommentSpan({
    previousBody: "Keep this.\nRemove this obsolete note.\nKeep tail.",
    nextBody: "Keep this.\nKeep tail.",
    range: { start: 11, end: 37 },
    quote: "Remove this obsolete note.",
  });
  assert.equal(fullDel.status, "deleted");
  assert.equal(fullDel.range, undefined);
  assert.equal(fullDel.changed, true);

  // Whitespace-only remnant also degrades cleanly to deleted
  const wsOnly = reanchorCommentSpan({
    previousBody: "alpha beta gamma",
    nextBody: "alpha  gamma",
    range: { start: 5, end: 10 }, // " beta"
    quote: "beta",
  });
  assert.equal(wsOnly.status, "deleted");
});

test("reanchorCommentSpan shifts disjoint anchors accurately across multi-hunk edits and locates quote-only comments", () => {
  const before = "Line 1: old title\nLine 2: keep target phrase here\nLine 3: trailing note";
  const after = "Line 1: brand new expanded title\nLine 2: keep target phrase here\nLine 3: done";
  const targetStart = before.indexOf("target phrase");
  const targetEnd = targetStart + "target phrase".length;

  const shifted = reanchorCommentSpan({
    previousBody: before,
    nextBody: after,
    range: { start: targetStart, end: targetEnd },
    quote: "target phrase",
  });
  assert.equal(shifted.status, "preserved");
  assert.equal(shifted.changed, true);
  assert.ok(shifted.range);
  assert.equal(after.slice(shifted.range.start, shifted.range.end), "target phrase");
  assert.equal(shifted.quote, "target phrase");

  // Quote-only (no persisted range, e.g. Agent/CLI Page comment)
  const quoteOnly = reanchorCommentSpan({
    previousBody: before,
    nextBody: after.replace("target phrase", "updated target wording"),
    quote: "target phrase",
  });
  assert.equal(quoteOnly.status, "updated");
  assert.ok(quoteOnly.range);
  assert.equal(
    after.replace("target phrase", "updated target wording").slice(quoteOnly.range.start, quoteOnly.range.end),
    "target wording",
  );
});

test("reanchorCommentSpan isolates multiple independent edits on the same line and clamps single-line anchors against multi-paragraph replacements", () => {
  const before = "12-15 20:15 UTC: 调 1 次 claude-fable-5-2（Key deepseek-v4.1-flash），3h 前";
  const after = "12-15 20:49 UTC: 调 1 次 claude-fable-5-2，4h 前";
  const hunks = diffTextEditHunks(before, after);
  assert.ok(hunks.length >= 3, `expected 3 isolated hunks, got ${JSON.stringify(hunks)}`);

  const start = before.indexOf("调 1 次");
  const end = before.indexOf("，3h 前");
  const res = reanchorCommentSpan({
    previousBody: before,
    nextBody: after,
    range: { start, end },
    quote: "调 1 次 claude-fable-5-2（Key deepseek-v4.1-flash）",
  });
  assert.equal(res.status, "updated");
  assert.ok(res.range);
  assert.equal(after.slice(res.range.start, res.range.end), "调 1 次 claude-fable-5-2");

  // Single-line anchor with zero shared tokens replaced by multi-paragraph block clamps to first non-empty line
  const multiPara = reanchorCommentSpan({
    previousBody: "OldSingleToken",
    nextBody: "First new line\n\nSecond unrelated paragraph",
    range: { start: 3, end: 9 },
    quote: "Single",
  });
  assert.equal(multiPara.status, "updated");
  assert.ok(multiPara.range);
  assert.equal(
    "First new line\n\nSecond unrelated paragraph".slice(multiPara.range.start, multiPara.range.end),
    "First new line",
  );
});

test("withInlineCommentAnchor rewrites only quote and range while preserving target, status, and body", () => {
  const raw = formatInlineCommentBlock({
    targetMessageId: "239361df-81ec-4d88-81cc-f6d70d6bab6e",
    quote: "夜调 1 次 claude-fable-5-2（Key deepseek-v4.1-flash）",
    range: { start: 85, end: 137 },
    status: "open",
    content: "到底是哪个模型？",
  });

  const updated = withInlineCommentAnchor(raw, {
    quote: "夜调 1 次 'claude-fable-5-2'",
    range: { start: 85, end: 109 },
  });
  const parsed = parseInlineCommentBlock(updated);
  assert.ok(parsed);
  assert.equal(parsed.targetMessageId, "239361df-81ec-4d88-81cc-f6d70d6bab6e");
  assert.equal(parsed.quote, "夜调 1 次 'claude-fable-5-2'");
  assert.deepEqual(parsed.range, { start: 85, end: 109 });
  assert.equal(parsed.status, "open");
  assert.equal(parsed.content, "到底是哪个模型？");

  const cleared = withInlineCommentAnchor(raw, { clearRange: true });
  const parsedCleared = parseInlineCommentBlock(cleared);
  assert.ok(parsedCleared);
  assert.equal(parsedCleared.range, undefined);
  assert.equal(parsedCleared.quote, "夜调 1 次 claude-fable-5-2（Key deepseek-v4.1-flash）");
  assert.equal(parsedCleared.content, "到底是哪个模型？");
});
