import test from "node:test";
import assert from "node:assert/strict";
import {
  diffTextEditHunks,
  formatInlineCommentBlock,
  parseInlineCommentBlock,
  reanchorCommentSpan,
  withInlineCommentAnchor,
} from "../dist/index.js";

test("reanchorCommentSpan keeps comment anchored on surviving text after deleting a trailing parenthetical", () => {
  const before = "- **模型网关头部用户**（`demo@example.com`）：昨夜调 1 次 `claude-fable-5-2`（Key `deepseek-v4.1-flash`），3h 前又调 4 次";
  const after = "- **模型网关头部用户**（`demo@example.com`）：昨夜调 1 次 `claude-fable-5-2`，3h 前又调 4 次";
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

test("reanchorCommentSpan preserves anchor and quote when inserting or deleting preceding lines/tokens sharing leading characters", () => {
  // 1. Inserting a paragraph sharing leading characters ("In") directly before an anchored paragraph under a heading
  const paraBefore = "# Heading\n\nInitial anchor passage for re-anchoring test.\n\nFooter";
  const paraAfter = "# Heading\n\nInserted paragraph before the anchored quote.\n\nInitial anchor passage for re-anchoring test.\n\nFooter";
  const paraQuote = "Initial anchor passage for re-anchoring test.";
  const paraStart = paraBefore.indexOf(paraQuote);
  const paraRes = reanchorCommentSpan({
    previousBody: paraBefore,
    nextBody: paraAfter,
    range: { start: paraStart, end: paraStart + paraQuote.length },
    quote: paraQuote,
  });
  assert.equal(paraRes.status, "preserved");
  assert.equal(paraRes.changed, true);
  assert.equal(paraRes.quote, paraQuote);
  assert.ok(paraRes.range);
  assert.equal(paraAfter.slice(paraRes.range.start, paraRes.range.end), paraQuote);

  // 2. Inserting a bullet item directly before an anchored bullet item (shared "- " prefix)
  const listBefore = "Section A\n- Existing item\n- Tail";
  const listAfter = "Section A\n- New item\n- Existing item\n- Tail";
  const listQuote = "- Existing item";
  const listStart = listBefore.indexOf(listQuote);
  const listRes = reanchorCommentSpan({
    previousBody: listBefore,
    nextBody: listAfter,
    range: { start: listStart, end: listStart + listQuote.length },
    quote: listQuote,
  });
  assert.equal(listRes.status, "preserved");
  assert.equal(listRes.changed, true);
  assert.equal(listRes.quote, listQuote);
  assert.ok(listRes.range);
  assert.equal(listAfter.slice(listRes.range.start, listRes.range.end), listQuote);

  // 3. Deleting a preceding bullet item sharing "- " prefix with the anchored bullet item
  const delBefore = "- First item\n- Second item";
  const delAfter = "- Second item";
  const delQuote = "- Second item";
  const delStart = delBefore.indexOf(delQuote);
  const delRes = reanchorCommentSpan({
    previousBody: delBefore,
    nextBody: delAfter,
    range: { start: delStart, end: delStart + delQuote.length },
    quote: delQuote,
  });
  assert.equal(delRes.status, "preserved");
  assert.equal(delRes.changed, true);
  assert.equal(delRes.quote, delQuote);
  assert.deepEqual(delRes.range, { start: 0, end: delQuote.length });

  // 4. Prepending a line sharing leading characters before a single-line anchored document
  const singleBefore = "Alpha.";
  const singleAfter = "All new.\nAlpha.";
  const singleRes = reanchorCommentSpan({
    previousBody: singleBefore,
    nextBody: singleAfter,
    range: { start: 0, end: singleBefore.length },
    quote: singleBefore,
  });
  assert.equal(singleRes.status, "preserved");
  assert.equal(singleRes.changed, true);
  assert.equal(singleRes.quote, singleBefore);
  assert.ok(singleRes.range);
  assert.equal(singleAfter.slice(singleRes.range.start, singleRes.range.end), singleBefore);

  // 5. Appending a line right after an anchored final line without a trailing newline
  const appendAfter = "Alpha.\nBeta.";
  const appendRes = reanchorCommentSpan({
    previousBody: singleBefore,
    nextBody: appendAfter,
    range: { start: 0, end: singleBefore.length },
    quote: singleBefore,
  });
  assert.equal(appendRes.status, "preserved");
  assert.equal(appendRes.quote, singleBefore);
  assert.deepEqual(appendRes.range, { start: 0, end: singleBefore.length });

  // 6. Prepending a word sharing leading characters on the same line before an anchored word
  const tokBefore = "Initial text";
  const tokAfter = "Inserted Initial text";
  const tokRes = reanchorCommentSpan({
    previousBody: tokBefore,
    nextBody: tokAfter,
    range: { start: 0, end: 7 },
    quote: "Initial",
  });
  assert.equal(tokRes.status, "preserved");
  assert.equal(tokRes.changed, true);
  assert.equal(tokRes.quote, "Initial");
  assert.ok(tokRes.range);
  assert.equal(tokAfter.slice(tokRes.range.start, tokRes.range.end), "Initial");
});

test("a legacy quote without coordinates cannot identify one of several originals", () => {
  assert.deepEqual(reanchorCommentSpan({ previousBody: "cat cat", nextBody: "cat", quote: "cat" }),
    { status: "unmatched", changed: false });
  assert.deepEqual(reanchorCommentSpan({ previousBody: "old cat", nextBody: "🐈 old cat", quote: "cat" }).range,
    { start: 7, end: 10 });
});

test("a shared high surrogate is never a retained character", () => {
  assert.deepEqual(diffTextEditHunks("a🐈b", "a🐕b"), [{ start: 1, delLen: 2, insLen: 2 }]);
});

test("a costly snapshot cannot expand a short selection to the whole changed area", () => {
  const previousBody = "prefix " + "甲".repeat(4000) + " suffix";
  const nextBody = "prefix " + "乙".repeat(4000) + " suffix";
  const move = range => reanchorCommentSpan({ previousBody, nextBody, range });
  assert.equal(move({ start: 1200, end: 1204 }).range, undefined);
  assert.deepEqual(move({ start: 0, end: 6 }).range, { start: 0, end: 6 });
  const end = { start: previousBody.length - 6, end: previousBody.length };
  assert.deepEqual(move(end).range, end);
});
