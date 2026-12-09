const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  COEDIT_TRACE_ALPHA,
  COEDIT_TRACE_UNDERLINE_ALPHA,
  COLLABORATIVE_SELECTION_ALPHA,
  INLINE_COMMENT_SLOT_TAG,
  REDUCTION_ANCHOR_ALPHA,
  REDUCTION_ANCHOR_COLOR,
  REDUCTION_ANCHOR_UNDERLINE_ALPHA,
  READING_SELECTION_ALPHA,
  READING_SELECTION_DURATION_MS,
  READING_SELECTION_FADE_MS,
  applyCollaborativeSelectionsToHast,
  collectVisibleHastText,
  collaborativeSelectionBackground,
  extractReadingFocusRange,
  extractWorkingPresenceSelection,
  normalizeSelectionRange,
  resolveReadingSelectionPhase,
  sliceHastTextNode,
} = require("./collaborative-selection.ts");
const {
  extractCoEditInsertedRanges,
  isPendingHumanCoEdit,
  isSameHumanEditor,
  resolveCoEditBaselineBody,
} = require("./coedit-inline-trace.ts");
const {
  collaborativeSelectionsForBlock,
  createWorkingCursorStore,
  mapRawRangeToRendered,
} = require("./working-cursor-state.ts");

function textOf(node) {
  if (!node) return "";
  if (node.type === "text") return node.value || "";
  if (!Array.isArray(node.children)) return "";
  return node.children.map(textOf).join("");
}

function findSelectionSpans(node, out = []) {
  if (!node) return out;
  if (node.type === "element" && node.properties?.dataCollaborativeSelection === "true") {
    out.push(node);
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) findSelectionSpans(child, out);
  }
  return out;
}

test("collaborativeSelectionBackground turns cursor hex into ~22% translucent rgba", () => {
  assert.equal(COLLABORATIVE_SELECTION_ALPHA, 0.22);
  assert.equal(collaborativeSelectionBackground("#2563eb"), "rgba(37, 99, 235, 0.22)");
  assert.equal(collaborativeSelectionBackground("#0f8"), "rgba(0, 255, 136, 0.22)");
  assert.equal(
    collaborativeSelectionBackground("oklch(0.6 0.15 240)"),
    "color-mix(in srgb, oklch(0.6 0.15 240) 22%, transparent)",
  );
});

test("normalizeSelectionRange and extractWorkingPresenceSelection reject collapsed or invalid ranges", () => {
  assert.equal(normalizeSelectionRange(undefined, undefined), null);
  assert.equal(normalizeSelectionRange(5, 5), null);
  assert.equal(normalizeSelectionRange(8, 3), null);
  assert.equal(normalizeSelectionRange(5, 10, 5), null);
  assert.deepEqual(normalizeSelectionRange(2, 9, 20), { start: 2, end: 9 });
  assert.deepEqual(normalizeSelectionRange(2, 99, 12), { start: 2, end: 12 });

  assert.equal(extractWorkingPresenceSelection({ selectionStart: 4, selectionEnd: 4 }), undefined);
  assert.equal(extractWorkingPresenceSelection({ selectionStart: 9, selectionEnd: 3 }), undefined);
  assert.deepEqual(extractWorkingPresenceSelection({ selectionStart: 4, selectionEnd: 11 }), {
    selectionStart: 4,
    selectionEnd: 11,
  });
});

function paragraphTree(value) {
  return {
    type: "root",
    children: [{ type: "element", tagName: "p", properties: {}, children: [{ type: "text", value }] }],
  };
}

test("applyCollaborativeSelectionsToHast highlights only selectionStart < selectionEnd and skips collapsed typing", () => {
  const collapsedTree = paragraphTree("Hello collaborative world");
  assert.equal(
    applyCollaborativeSelectionsToHast(collapsedTree, [{ start: 6, end: 6, color: "#2563eb", label: "Bob" }]),
    false,
  );
  assert.equal(findSelectionSpans(collapsedTree).length, 0);

  const selectedTree = paragraphTree("Hello collaborative world");
  assert.equal(
    applyCollaborativeSelectionsToHast(selectedTree, [
      { start: 6, end: 19, color: "#2563eb", actorId: "u-bob", actorKind: "user", label: "Bob" },
    ]),
    true,
  );
  assert.equal(textOf(selectedTree), "Hello collaborative world");
  const spans = findSelectionSpans(selectedTree);
  assert.equal(spans.length, 1);
  assert.equal(textOf(spans[0]), "collaborative");
  assert.equal(spans[0].properties.dataSelectionActorId, "u-bob");
  assert.equal(spans[0].properties.dataSelectionColor, "#2563eb");
  assert.match(String(spans[0].properties.style), /rgba\(37, 99, 235, 0\.22\)/);
});

test("applyCollaborativeSelectionsToHast maps raw Markdown offsets and layers overlapping collaborator selections", () => {
  const raw = "Review **critical** rollout plan";
  const tree = {
    type: "root",
    children: [{
      type: "element",
      tagName: "p",
      properties: {},
      children: [
        { type: "text", value: "Review " },
        { type: "element", tagName: "strong", properties: {}, children: [{ type: "text", value: "critical" }] },
        { type: "text", value: " rollout plan" },
      ],
    }],
  };
  // Bob selects `**critical** rollout` (raw 7..27); Cara selects `rollout` (raw 20..27).
  const applied = applyCollaborativeSelectionsToHast(
    tree,
    [
      { start: 7, end: 27, color: "#2563eb", actorId: "u-bob", label: "Bob" },
      { start: 20, end: 27, color: "#d46a3c", actorId: "u-cara", label: "Cara" },
    ],
    { rawSource: raw, mapRawRange: mapRawRangeToRendered },
  );
  assert.equal(applied, true);
  assert.equal(textOf(tree), "Review critical rollout plan");
  const spans = findSelectionSpans(tree);
  assert.ok(spans.some((span) => textOf(span) === "critical" && span.properties.dataSelectionActorId === "u-bob"));
  assert.ok(spans.some((span) => textOf(span) === "rollout" && span.properties.dataSelectionActorId === "u-cara"));
});

test("working cursor store preserves optional selectionStart/selectionEnd for Channel highlight plumbing", () => {
  let clock = 1_000;
  const store = createWorkingCursorStore({ now: () => clock });
  store.focus("chan-1");
  store.receive({
    type: "working_presence",
    channelId: "chan-1",
    record: {
      actor: { kind: "user", id: "user-bob", name: "Bob" },
      verb: "editing",
      blockId: "msg-1",
      since: 1_000,
      selectionStart: 6,
      selectionEnd: 18,
    },
  });
  store.receive({
    type: "working_presence",
    channelId: "chan-1",
    record: {
      actor: { kind: "user", id: "user-cara", name: "Cara" },
      verb: "writing",
      blockId: "msg-1",
      since: 1_000,
      selectionStart: 12,
      selectionEnd: 12,
    },
  });

  const records = store.records();
  const selections = collaborativeSelectionsForBlock(records);
  assert.equal(selections.length, 1);
  assert.equal(selections[0].actorId, "user-bob");
  assert.equal(selections[0].start, 6);
  assert.equal(selections[0].end, 18);
});

test("extractReadingFocusRange selects explicit range, mention clause, or restrained opening phrase without plastering whole blocks", () => {
  const longBlock = [
    "## 光标体验优化记录",
    "今天实测反馈光标跳动偏生硬，而且阅读状态缺乏自然的视线落点。请 @claude:1 看一下这段防抖和丝滑滑移方案，确认没问题后直接合入并推进下一阶段验证。",
  ].join("\n");

  // 1. Explicit range always wins.
  assert.deepEqual(
    extractReadingFocusRange(longBlock, { actorName: "claude:1", explicit: { start: 3, end: 11 } }),
    { start: 3, end: 11 },
  );

  // 2. Prioritizes the sentence/clause containing @actorName, bounded <= 72 chars.
  const mentionSpan = extractReadingFocusRange(longBlock, { actorName: "claude:1" });
  assert.ok(mentionSpan);
  const mentionSlice = longBlock.slice(mentionSpan.start, mentionSpan.end);
  assert.ok(mentionSlice.includes("@claude:1"), `expected mention in "${mentionSlice}"`);
  assert.ok(mentionSlice.length <= 72, `expected restrained clause <= 72 chars, got ${mentionSlice.length}`);

  // 3. Without mention, skips Markdown heading markers (`## `) and takes the opening phrase.
  const proseSpan = extractReadingFocusRange(longBlock, { actorName: "codex:2" });
  assert.ok(proseSpan);
  assert.equal(longBlock.slice(proseSpan.start, proseSpan.end), "光标体验优化记录");

  // 4. Phase lifecycle transitions visible -> fading -> expired over 6.0s (650ms fade tail), skipping fade on reduced motion.
  assert.equal(READING_SELECTION_ALPHA, 0.15);
  assert.equal(READING_SELECTION_DURATION_MS, 6_000);
  assert.equal(READING_SELECTION_FADE_MS, 650);
  assert.equal(resolveReadingSelectionPhase(0), "visible");
  assert.equal(resolveReadingSelectionPhase(READING_SELECTION_DURATION_MS - READING_SELECTION_FADE_MS - 1), "visible");
  assert.equal(resolveReadingSelectionPhase(READING_SELECTION_DURATION_MS - READING_SELECTION_FADE_MS), "fading");
  assert.equal(resolveReadingSelectionPhase(READING_SELECTION_DURATION_MS), "expired");
  assert.equal(resolveReadingSelectionPhase(READING_SELECTION_DURATION_MS - 10, { reducedMotion: true }), "visible");
  assert.equal(resolveReadingSelectionPhase(READING_SELECTION_DURATION_MS, { reducedMotion: true }), "expired");

  // 5. Reading selection HAST spans carry data-reading-selection="true" with gentler 15% alpha and fade-to-transparent.
  const tree = paragraphTree("Review @claude:1 proposal carefully.");
  applyCollaborativeSelectionsToHast(tree, [{
    start: 0,
    end: 25,
    color: "#2563eb",
    actorId: "inst-1",
    actorKind: "agent",
    label: "claude:1",
    kind: "reading",
  }]);
  const readingSpans = findSelectionSpans(tree);
  assert.equal(readingSpans.length, 1);
  assert.equal(readingSpans[0].properties.dataReadingSelection, "true");
  assert.match(String(readingSpans[0].properties.style), /rgba\(37, 99, 235, 0\.15\)/);

  const fadingTree = paragraphTree("Review @claude:1 proposal carefully.");
  applyCollaborativeSelectionsToHast(fadingTree, [{
    start: 0,
    end: 25,
    color: "#2563eb",
    kind: "reading",
    fading: true,
  }]);
  assert.match(String(findSelectionSpans(fadingTree)[0].properties.style), /background-color: transparent/);

  // 6. Splitting HAST text nodes preserves 1:1 source offsets so downstream @mention chips stay stable.
  const fullText = "Ping @claude:1 first. Then @codex:2 next.";
  const positionedNode = {
    type: "text",
    value: fullText,
    position: { start: { offset: 10 }, end: { offset: 10 + fullText.length } },
  };
  const leftSlice = sliceHastTextNode(positionedNode, fullText, 0, 21);
  const rightSlice = sliceHastTextNode(positionedNode, fullText, 21, fullText.length);
  assert.equal(leftSlice.value, "Ping @claude:1 first.");
  assert.equal(leftSlice.position.start.offset, 10);
  assert.equal(leftSlice.position.end.offset, 31);
  assert.equal(rightSlice.value, " Then @codex:2 next.");
  assert.equal(rightSlice.position.start.offset, 31);
  assert.equal(rightSlice.position.end.offset, 10 + fullText.length);

  const positionedTree = {
    type: "root",
    children: [{ type: "element", tagName: "p", properties: {}, children: [positionedNode] }],
  };
  applyCollaborativeSelectionsToHast(positionedTree, [{ start: 0, end: 21, color: "#2563eb", kind: "reading" }]);
  const pChildren = positionedTree.children[0].children;
  assert.equal(pChildren[0].children[0].position.start.offset, 10);
  assert.equal(pChildren[0].children[0].position.end.offset, 31);
  assert.equal(pChildren[1].position.start.offset, 31);
  assert.equal(pChildren[1].position.end.offset, 10 + fullText.length);
});

test("isPendingHumanCoEdit highlights only cross-author human edits and dissolves on agent crystallization", () => {
  // Human inserting an inline question into an Agent block => pending co-edit.
  assert.equal(
    isPendingHumanCoEdit({
      senderKind: "agent",
      senderId: "agent:antigravity",
      author: "antigravity:2",
      editedAt: "2026-12-05T12:24:37Z",
      editedBy: { kind: "user", userId: "u-daniel", label: "Daniel" },
    }),
    true,
  );
  // Another human co-editing a human block => pending co-edit.
  assert.equal(
    isPendingHumanCoEdit({
      senderKind: "user",
      senderId: "u-alice",
      author: "Alice",
      editedAt: "2026-12-05T12:24:37Z",
      editedBy: { kind: "user", userId: "u-bob", label: "Bob" },
    }),
    true,
  );
  // Human editing their own block (including "user:" prefixed identityId) => zero highlight.
  assert.equal(
    isPendingHumanCoEdit({
      senderKind: "user",
      senderId: "u-daniel",
      author: "Daniel",
      editedAt: "2026-12-05T12:24:37Z",
      editedBy: { kind: "user", identityId: "user:u-daniel", label: "Daniel" },
    }),
    false,
  );
  // Agent reducing/crystallizing any block => dissolves pending highlight.
  assert.equal(
    isPendingHumanCoEdit({
      senderKind: "agent",
      senderId: "agent:antigravity",
      author: "antigravity:2",
      editedAt: "2026-12-05T15:25:44Z",
      editedBy: { kind: "agent", instanceId: "ch:3", label: "codex:3" },
    }),
    false,
  );
  assert.equal(
    isPendingHumanCoEdit({
      senderKind: "user",
      senderId: "u-daniel",
      author: "Daniel",
      editedAt: "2026-12-05T15:25:44Z",
      editedBy: { kind: "agent", instanceId: "ch:2", label: "antigravity:2" },
    }),
    false,
  );
  // Unedited or system blocks => false.
  assert.equal(isPendingHumanCoEdit({ senderKind: "agent", author: "antigravity:2" }), false);
  assert.equal(
    isSameHumanEditor(
      { kind: "user", userId: "u-daniel", label: "Daniel" },
      { kind: "user", identityId: "user:u-daniel", label: "Daniel" },
    ),
    true,
  );
  assert.equal(
    isSameHumanEditor(
      { kind: "user", userId: "u-daniel", label: "Daniel" },
      { kind: "agent", instanceId: "ch:2", label: "antigravity:2" },
    ),
    false,
  );
});

test("extractCoEditInsertedRanges isolates single and multi-spot inline questions while ignoring blank-line noise", () => {
  // 1. Exact single-spot mid-block question insertion.
  const prevSingle = "推到频道流里，新动静天然落在最新处，而锚点负责把人/Agent 带回原文定位。\n\n---";
  const currSingle = "推到频道流里，新动静天然落在最新处，而锚点负责把人/Agent 带回原文定位。这是什么意思？\n\n---";
  const singleSpans = extractCoEditInsertedRanges(prevSingle, currSingle);
  assert.equal(singleSpans.length, 1);
  assert.equal(currSingle.slice(singleSpans[0].start, singleSpans[0].end), "这是什么意思？");

  // 2. Two separate inline questions + ProseMirror blank-line normalization in between.
  const prevMulti = [
    "### 原因",
    "- 第一点：定位原文。",
    "- 第二点：保留上下文。",
    "- 第三点：不打断阅读。",
  ].join("\n");
  const currMulti = [
    "### 原因",
    "",
    "- 第一点：定位原文。这是什么意思？",
    "- 第二点：保留上下文。",
    "",
    "- 第三点：不打断阅读。如果能直接回复呢？",
  ].join("\n");
  const multiSpans = extractCoEditInsertedRanges(prevMulti, currMulti);
  assert.deepEqual(
    multiSpans.map((span) => currMulti.slice(span.start, span.end)),
    ["这是什么意思？", "如果能直接回复呢？"],
  );

  // 3. Pure ProseMirror blank-line formatting change => zero stray highlights.
  const blankOnlyCurr = [
    "### 原因",
    "",
    "- 第一点：定位原文。",
    "- 第二点：保留上下文。",
    "- 第三点：不打断阅读。",
  ].join("\n");
  assert.deepEqual(extractCoEditInsertedRanges(prevMulti, blankOnlyCurr), []);

  // 4. Pure deletion or empty baseline => zero highlights.
  assert.deepEqual(extractCoEditInsertedRanges("Keep this. Drop this.", "Keep this."), []);
  assert.deepEqual(extractCoEditInsertedRanges("", "Brand new message"), []);
});

test("applyCollaborativeSelectionsToHast renders kind='coedit' with subtle tint, underline, and tooltip", () => {
  assert.equal(COEDIT_TRACE_ALPHA, 0.12);
  assert.equal(COEDIT_TRACE_UNDERLINE_ALPHA, 0.65);
  const raw = "锚点负责带回原文定位。这是什么意思？";
  const spans = extractCoEditInsertedRanges("锚点负责带回原文定位。", raw);
  const tree = paragraphTree(raw);
  const applied = applyCollaborativeSelectionsToHast(
    tree,
    spans.map((span) => ({
      start: span.start,
      end: span.end,
      color: "#2563eb",
      actorId: "u-daniel",
      actorKind: "user",
      label: "Daniel",
      kind: "coedit",
    })),
    { rawSource: raw, mapRawRange: mapRawRangeToRendered },
  );
  assert.equal(applied, true);
  const highlighted = findSelectionSpans(tree);
  assert.equal(highlighted.length, 1);
  assert.equal(textOf(highlighted[0]), "这是什么意思？");
  assert.equal(highlighted[0].properties.dataCoeditTrace, "true");
  assert.equal(highlighted[0].properties.title, "Edited by Daniel");
  assert.deepEqual(highlighted[0].properties.className, [
    "app-collaborative-selection",
    "app-coedit-inline-trace",
  ]);
  assert.match(String(highlighted[0].properties.style), /rgba\(37, 99, 235, 0\.12\)/);
  assert.match(String(highlighted[0].properties.style), /border-bottom: 1\.5px solid rgba\(37, 99, 235, 0\.65\)/);
});

test("applyCollaborativeSelectionsToHast renders kind='anchor' with warm gold comment highlight", () => {
  assert.equal(REDUCTION_ANCHOR_ALPHA, 0.13);
  assert.equal(REDUCTION_ANCHOR_UNDERLINE_ALPHA, 0.64);
  const raw = "必须长得和正文不一样，用户心智上还是要像是批注。";
  const tree = paragraphTree(raw);
  const applied = applyCollaborativeSelectionsToHast(
    tree,
    [{ start: 0, end: 10, color: REDUCTION_ANCHOR_COLOR, label: "Daniel", kind: "anchor", commentId: "c-1", active: true }],
    { rawSource: raw, mapRawRange: mapRawRangeToRendered },
  );
  assert.equal(applied, true);
  const spans = findSelectionSpans(tree);
  assert.equal(spans.length, 1);
  assert.equal(textOf(spans[0]), "必须长得和正文不一样");
  assert.equal(spans[0].properties.dataReductionAnchor, "true");
  assert.equal(spans[0].properties.dataCommentId, "c-1");
  assert.equal(spans[0].properties.dataCommentActive, "true");
  assert.equal(spans[0].properties.title, "Daniel 的评论");
  assert.deepEqual(spans[0].properties.className, [
    "app-collaborative-selection",
    "app-reduction-anchor",
  ]);
  // In-flow comment slot is embedded immediately after the highlighted paragraph (always visible, never a popover pin).
  assert.equal(tree.children.length, 2);
  assert.equal(tree.children[1].tagName, INLINE_COMMENT_SLOT_TAG);
  assert.equal(tree.children[1].properties.dataCommentIds, "c-1");

  // AST-position exact mapping stays accurate even when Markdown links/URLs sit before and after the target passage.
  const rawWithLinks = "See [docs](https://example.com/very/long/path/target) first.\n\nSecond paragraph target phrase here with [more](https://example.com/target).";
  const targetStart = rawWithLinks.indexOf("target phrase");
  const targetEnd = targetStart + "target phrase".length;
  const p2Text = "Second paragraph target phrase here with ";
  const p2Start = rawWithLinks.indexOf(p2Text);
  const linkTree = {
    type: "root",
    children: [
      {
        type: "element",
        tagName: "p",
        properties: {},
        children: [
          { type: "text", value: "See ", position: { start: { offset: 0 }, end: { offset: 4 } } },
          {
            type: "element",
            tagName: "a",
            properties: { href: "https://example.com/very/long/path/target" },
            children: [{ type: "text", value: "docs", position: { start: { offset: 5 }, end: { offset: 9 } } }],
          },
          { type: "text", value: " first.", position: { start: { offset: 53 }, end: { offset: 60 } } },
        ],
      },
      {
        type: "element",
        tagName: "p",
        properties: {},
        children: [
          { type: "text", value: p2Text, position: { start: { offset: p2Start }, end: { offset: p2Start + p2Text.length } } },
          {
            type: "element",
            tagName: "a",
            properties: { href: "https://example.com/target" },
            children: [{ type: "text", value: "more", position: { start: { offset: rawWithLinks.indexOf("[more]") + 1 }, end: { offset: rawWithLinks.indexOf("[more]") + 5 } } }],
          },
          { type: "text", value: ".", position: { start: { offset: rawWithLinks.length - 1 }, end: { offset: rawWithLinks.length } } },
        ],
      },
    ],
  };
  const linkApplied = applyCollaborativeSelectionsToHast(
    linkTree,
    [{ start: targetStart, end: targetEnd, color: REDUCTION_ANCHOR_COLOR, label: "Daniel", kind: "anchor", commentId: "c-link" }],
    { rawSource: rawWithLinks, mapRawRange: mapRawRangeToRendered },
  );
  assert.equal(linkApplied, true);
  const linkSpans = findSelectionSpans(linkTree);
  assert.equal(linkSpans.length, 1);
  assert.equal(textOf(linkSpans[0]), "target phrase");
  // Slot is embedded directly after paragraph 2 (index 2), never after paragraph 1.
  assert.equal(linkTree.children.length, 3);
  assert.equal(linkTree.children[2].tagName, INLINE_COMMENT_SLOT_TAG);
  assert.equal(linkTree.children[2].properties.dataCommentIds, "c-link");

  // Completeness fallback: even if an anchor's raw span cannot be mapped onto visible text, its slot is still emitted.
  const emptyMapTree = paragraphTree("Short text");
  const fallbackApplied = applyCollaborativeSelectionsToHast(
    emptyMapTree,
    [{ start: 500, end: 510, color: REDUCTION_ANCHOR_COLOR, kind: "anchor", commentId: "c-fallback" }],
    { rawSource: "Short text", mapRawRange: () => ({ start: 0, end: 0 }) },
  );
  assert.equal(fallbackApplied, true);
  assert.equal(emptyMapTree.children[1].tagName, INLINE_COMMENT_SLOT_TAG);
  assert.equal(emptyMapTree.children[1].properties.dataCommentIds, "c-fallback");

  // Exact in-place positioning on inline `<code>`: highlights the code span inside paragraph 2
  // and injects the comment slot directly after paragraph 2 (NEVER at the bottom of the message).
  const rawInlineCode = [
    "第一段概览。",
    "",
    "初扫已暴露一批明显远离目标的仓库：`alpha-service`（PR 4.4m）、`beta-worker`（CI 3.1m）。",
    "",
    "下一步：精读 `xmatrix` 形式化验证实践。",
  ].join("\n");
  const icP1Start = 0;
  const icP1End = rawInlineCode.indexOf("\n\n");
  const icP2Start = icP1End + 2;
  const icP2End = rawInlineCode.indexOf("\n\n", icP2Start);
  const icP3Start = icP2End + 2;
  const codeStart = rawInlineCode.indexOf("`alpha-service`");
  const codeEnd = codeStart + "`alpha-service`".length;
  const codeTree = {
    type: "root",
    children: [
      {
        type: "element",
        tagName: "p",
        properties: {},
        position: { start: { offset: icP1Start }, end: { offset: icP1End } },
        children: [{ type: "text", value: "第一段概览。", position: { start: { offset: icP1Start }, end: { offset: icP1End } } }],
      },
      {
        type: "element",
        tagName: "p",
        properties: {},
        position: { start: { offset: icP2Start }, end: { offset: icP2End } },
        children: [
          {
            type: "text",
            value: "初扫已暴露一批明显远离目标的仓库：",
            position: { start: { offset: icP2Start }, end: { offset: codeStart } },
          },
          {
            type: "element",
            tagName: "code",
            properties: {},
            // Matches mdast-util-to-hast: `<code>` carries position including backticks; child text has no position.
            position: { start: { offset: codeStart }, end: { offset: codeEnd } },
            children: [{ type: "text", value: "alpha-service" }],
          },
          {
            type: "text",
            value: "（PR 4.4m）、",
            position: { start: { offset: codeEnd }, end: { offset: rawInlineCode.indexOf("`beta-worker`") } },
          },
          {
            type: "element",
            tagName: "code",
            properties: {},
            position: {
              start: { offset: rawInlineCode.indexOf("`beta-worker`") },
              end: { offset: rawInlineCode.indexOf("`beta-worker`") + "`beta-worker`".length },
            },
            children: [{ type: "text", value: "beta-worker" }],
          },
          {
            type: "text",
            value: "（CI 3.1m）。",
            position: {
              start: { offset: rawInlineCode.indexOf("（CI 3.1m）。") },
              end: { offset: icP2End },
            },
          },
        ],
      },
      {
        type: "element",
        tagName: "p",
        properties: {},
        position: { start: { offset: icP3Start }, end: { offset: rawInlineCode.length } },
        children: [{ type: "text", value: "下一步：精读 xmatrix 形式化验证实践。" }],
      },
    ],
  };
  // Exact in-place embedded slot on inline `<code>`: highlights the code span inside paragraph 2
  // and injects the always-visible comment slot directly after paragraph 2 (BEFORE paragraph 3).
  const settledCodeTree = structuredClone(codeTree);
  const inlineCodeApplied = applyCollaborativeSelectionsToHast(
    codeTree,
    [{
      start: codeStart + 1,
      end: codeEnd - 1,
      color: REDUCTION_ANCHOR_COLOR,
      label: "Daniel",
      kind: "anchor",
      commentId: "__draft__",
      active: true,
    }],
    { rawSource: rawInlineCode, mapRawRange: mapRawRangeToRendered },
  );
  assert.equal(inlineCodeApplied, true);
  const inlineCodeSpans = findSelectionSpans(codeTree);
  assert.equal(inlineCodeSpans.length, 1);
  assert.equal(textOf(inlineCodeSpans[0]), "alpha-service");
  assert.equal(inlineCodeSpans[0].properties.dataCommentId, "__draft__");
  // Draft composer slot MUST sit at index 2 (immediately after paragraph 2, BEFORE paragraph 3), NEVER at index 3!
  assert.equal(codeTree.children.length, 4);
  assert.equal(codeTree.children[2].tagName, INLINE_COMMENT_SLOT_TAG);
  assert.equal(codeTree.children[2].properties.dataCommentIds, "__draft__");
  assert.equal(codeTree.children[3].tagName, "p");

  // Settled comment on inline `<code>` also embeds its in-flow slot directly after paragraph 2 (BEFORE paragraph 3).
  const settledCodeApplied = applyCollaborativeSelectionsToHast(
    settledCodeTree,
    [{
      start: codeStart + 1,
      end: codeEnd - 1,
      color: REDUCTION_ANCHOR_COLOR,
      label: "Daniel",
      kind: "anchor",
      commentId: "c-code-1",
    }],
    { rawSource: rawInlineCode, mapRawRange: mapRawRangeToRendered },
  );
  assert.equal(settledCodeApplied, true);
  assert.equal(settledCodeTree.children.length, 4);
  assert.equal(settledCodeTree.children[2].tagName, INLINE_COMMENT_SLOT_TAG);
  assert.equal(settledCodeTree.children[2].properties.dataCommentIds, "c-code-1");
  assert.equal(settledCodeTree.children[3].tagName, "p");

  // Fenced `<pre>` code block comment also attaches directly after the `<pre>` block (never message bottom).
  const rawFenced = "Intro.\n\n```ts\nconst x = 1;\n```\n\nTrailing paragraph.";
  const fenceStart = rawFenced.indexOf("```ts");
  const fenceEnd = rawFenced.indexOf("\n\nTrailing");
  const fencedTree = {
    type: "root",
    children: [
      {
        type: "element",
        tagName: "p",
        properties: {},
        position: { start: { offset: 0 }, end: { offset: 6 } },
        children: [{ type: "text", value: "Intro.", position: { start: { offset: 0 }, end: { offset: 6 } } }],
      },
      {
        type: "element",
        tagName: "pre",
        properties: {},
        position: { start: { offset: fenceStart }, end: { offset: fenceEnd } },
        children: [{ type: "element", tagName: "code", properties: {}, children: [{ type: "text", value: "const x = 1;\n" }] }],
      },
      {
        type: "element",
        tagName: "p",
        properties: {},
        position: { start: { offset: fenceEnd + 2 }, end: { offset: rawFenced.length } },
        children: [{ type: "text", value: "Trailing paragraph.", position: { start: { offset: fenceEnd + 2 }, end: { offset: rawFenced.length } } }],
      },
    ],
  };
  const fencedApplied = applyCollaborativeSelectionsToHast(
    fencedTree,
    [{
      start: rawFenced.indexOf("const x = 1;"),
      end: rawFenced.indexOf("const x = 1;") + "const x = 1;".length,
      color: REDUCTION_ANCHOR_COLOR,
      kind: "anchor",
      commentId: "c-fence",
    }],
    { rawSource: rawFenced, mapRawRange: mapRawRangeToRendered },
  );
  assert.equal(fencedApplied, true);
  assert.equal(fencedTree.children.length, 4);
  assert.equal(fencedTree.children[2].tagName, INLINE_COMMENT_SLOT_TAG);
  assert.equal(fencedTree.children[2].properties.dataCommentIds, "c-fence");
  assert.equal(fencedTree.children[3].tagName, "p");
});

test("resolveCoEditBaselineBody walks back past consecutive edits by the same human editor", () => {
  const makeRevision = (revision, kind, basedOnRevision, authors, body, ts) => ({
    revision,
    kind,
    basedOnRevision,
    authors,
    body,
    createdAt: ts,
    updatedAt: ts,
  });
  const daniel = { kind: "user", userId: "user-1", label: "Daniel" };
  const humanAuthor = [{ kind: "user", id: "user-1", label: "Daniel" }];
  const agentAuthor = [{ kind: "agent", id: "agent:antigravity", label: "antigravity:2" }];
  const baseline = resolveCoEditBaselineBody(
    {
      revisions: [
        makeRevision(3, "edit", 2, humanAuthor, "Original sentence. Question one? Question two?", "2026-12-05T12:24:10.000Z"),
        makeRevision(2, "edit", 1, humanAuthor, "Original sentence. Question one?", "2026-12-05T12:24:00.000Z"),
        makeRevision(1, "create", null, agentAuthor, "Original sentence.", "2026-12-05T12:22:00.000Z"),
      ],
    },
    "Original sentence. Question one? Question two?",
    daniel,
  );
  assert.equal(baseline, "Original sentence.");

  // Returns null once an Agent reduces the block as the latest revision.
  assert.equal(
    resolveCoEditBaselineBody(
      {
        revisions: [
          makeRevision(4, "edit", 3, agentAuthor, "Clarified original sentence.", "2026-12-05T12:25:00.000Z"),
        ],
      },
      "Clarified original sentence.",
      daniel,
    ),
    null,
  );
});

test("visualLineBreaks splits multi-line paragraphs cleanly at exact visual line end without breaking inline tags or final lines", () => {
  const { commentInlineAnchorAlignment, commentVisualLineSlotPos } = require("@xmatrix/core-mbt");

  const line12 = "正在排查前端状态机、请求链路与 Hub 历史查询路径，确认卡死或超长";
  const line3 = "阻塞的根因。";
  const full = line12 + line3;
  const quoteStart = full.indexOf("前端状态机");
  const quoteEnd = quoteStart + "前端状态机".length;

  // 1. Mid-paragraph visual line break splits <p> into first + slot + cont siblings.
  const splitTree = paragraphTree(full);
  splitTree.children[0].position = { start: { offset: 0 }, end: { offset: full.length } };
  splitTree.children[0].children[0].position = { start: { offset: 0 }, end: { offset: full.length } };
  applyCollaborativeSelectionsToHast(
    splitTree,
    [{ start: quoteStart, end: quoteEnd, color: REDUCTION_ANCHOR_COLOR, kind: "anchor", commentId: "c-mid" }],
    { visualLineBreaks: new Map([["c-mid", line12.length]]) },
  );
  assert.equal(splitTree.children.length, 3);
  assert.equal(splitTree.children[0].tagName, "p");
  assert.equal(splitTree.children[0].properties.dataCommentSplitPart, "first");
  assert.equal(splitTree.children[0].properties.dataCommentSplitGroup, "g0");
  assert.equal(collectVisibleHastText(splitTree.children[0]), line12);
  assert.equal(splitTree.children[1].tagName, INLINE_COMMENT_SLOT_TAG);
  assert.equal(splitTree.children[1].properties.dataCommentIds, "c-mid");
  assert.equal(splitTree.children[2].tagName, "p");
  assert.equal(splitTree.children[2].properties.dataCommentSplitPart, "cont");
  assert.equal(splitTree.children[2].properties.dataCommentSplitGroup, "g0");
  assert.equal(collectVisibleHastText(splitTree.children[2]), line3);

  // 2. Final visual line (offset == full.length) leaves <p> unsplit and emits slot after <p>.
  const lastLineTree = paragraphTree(full);
  applyCollaborativeSelectionsToHast(
    lastLineTree,
    [{ start: quoteStart, end: quoteEnd, color: REDUCTION_ANCHOR_COLOR, kind: "anchor", commentId: "c-last" }],
    { visualLineBreaks: new Map([["c-last", full.length]]) },
  );
  assert.equal(lastLineTree.children.length, 2);
  assert.equal(lastLineTree.children[0].tagName, "p");
  assert.equal(lastLineTree.children[0].properties.dataCommentSplitPart, undefined);
  assert.equal(lastLineTree.children[1].tagName, INLINE_COMMENT_SLOT_TAG);

  // 3. Tight <li> splits inline children cleanly directly inside <li>.
  const tightLiTree = {
    type: "root",
    children: [
      {
        type: "element",
        tagName: "ul",
        properties: {},
        children: [
          {
            type: "element",
            tagName: "li",
            properties: {},
            children: [{ type: "text", value: full }],
          },
        ],
      },
    ],
  };
  applyCollaborativeSelectionsToHast(
    tightLiTree,
    [{ start: quoteStart, end: quoteEnd, color: REDUCTION_ANCHOR_COLOR, kind: "anchor", commentId: "c-li" }],
    { visualLineBreaks: new Map([["c-li", line12.length]]) },
  );
  const liChildren = tightLiTree.children[0].children[0].children;
  const slotIdx = liChildren.findIndex((n) => n.tagName === INLINE_COMMENT_SLOT_TAG);
  assert.ok(slotIdx > 0 && slotIdx < liChildren.length - 1, "tight li slot must sit between upper and lower inline halves");
  assert.equal(liChildren[slotIdx].properties.dataCommentIds, "c-li");

  // 4. Z3-proved horizontal alignment & pointer bounds.
  const midAlign = commentInlineAnchorAlignment({
    hasAnchor: true,
    anchorLeft: 325,
    anchorRight: 400,
    containerWidth: 760,
    cardWidth: 448,
    pointerInset: 18,
  });
  assert.equal(midAlign.cardLeft, 312);
  assert.equal(midAlign.pointerLeft, 50);
  assert.equal(midAlign.showPointer, true);

  const visualMid = commentVisualLineSlotPos({
    canSplitBlock: true,
    anchorEndPos: quoteEnd,
    lineEndPos: line12.length,
    blockEndPos: full.length,
    blockAfterPos: full.length + 1,
  });
  assert.equal(visualMid.splitInline, true);
  assert.equal(visualMid.slotPos, line12.length);
});

test("outer list item never steals comment slots from nested lists, blockquotes, or multi-block highlights", () => {
  const { unionLastVisualLineBoxes } = require("./inline-comment-anchor-layout.ts");
  const pos = (start, end) => ({ start: { offset: start }, end: { offset: end } });
  const el = (tagName, children, position) => ({
    type: "element",
    tagName,
    properties: {},
    ...(position ? { position } : {}),
    children,
  });
  const txt = (value, position) => ({ type: "text", value, ...(position ? { position } : {}) });

  // 1. Exact nested-list structure where outer <li> raw AST bounds enclose the nested <ol>.
  const outerLine = "最顺的方案（两者结合）：";
  const innerPrefix = "每条简报（尤其是 Your call 和 items）支持直接「讨论 / 拍板」：点条目上的轻量入口（或像 ";
  const innerQuoteText = "Page 一样选中文字出 ";
  const innerQuoteCode = "Discuss";
  const innerTail = "），直接在 Overview 右侧抽屉里拉出一条真实 Channel——自动带上这条涉及的 Page。";
  const raw = `- ${outerLine}\n  1. ${innerPrefix}${innerQuoteText}\`${innerQuoteCode}\`${innerTail}`;
  const outerTextStart = raw.indexOf(outerLine);
  const outerTextEnd = outerTextStart + outerLine.length;
  const innerLiStart = raw.indexOf("1. ");
  const innerPrefixStart = raw.indexOf(innerPrefix);
  const innerQuoteTextStart = raw.indexOf(innerQuoteText);
  const innerCodeStart = raw.indexOf("`" + innerQuoteCode + "`");
  const innerCodeEnd = innerCodeStart + innerQuoteCode.length + 2;

  const nestedTree = {
    type: "root",
    children: [
      el("ul", [
        el("li", [
          txt(outerLine, pos(outerTextStart, outerTextEnd)),
          txt("\n"),
          el("ol", [
            el("li", [
              txt(innerPrefix + innerQuoteText, pos(innerPrefixStart, innerCodeStart)),
              el("code", [txt(innerQuoteCode)], pos(innerCodeStart, innerCodeEnd)),
              txt(innerTail, pos(innerCodeEnd, raw.length)),
            ], pos(innerLiStart, raw.length)),
          ], pos(innerLiStart, raw.length)),
        ], pos(0, raw.length)),
      ], pos(0, raw.length)),
    ],
  };

  const splitOffset = (innerPrefix + innerQuoteText + innerQuoteCode + "），直接在 Overview 右侧抽屉里拉出一条真实 Channel——").length;
  applyCollaborativeSelectionsToHast(
    nestedTree,
    [{
      start: innerQuoteTextStart,
      end: innerCodeEnd - 1,
      color: REDUCTION_ANCHOR_COLOR,
      kind: "anchor",
      commentId: "c-nested",
    }],
    { rawSource: raw, mapRawRange: mapRawRangeToRendered, visualLineBreaks: new Map([["c-nested", splitOffset]]) },
  );

  const outerLi = nestedTree.children[0].children[0];
  assert.equal(
    outerLi.children.some((node) => node.tagName === INLINE_COMMENT_SLOT_TAG),
    false,
    "outer <li> MUST NOT steal the comment slot belonging to its nested <ol><li>",
  );
  const innerOl = outerLi.children.find((node) => node.tagName === "ol");
  const innerLi = innerOl.children[0];
  const innerSlotIdx = innerLi.children.findIndex((node) => node.tagName === INLINE_COMMENT_SLOT_TAG);
  assert.ok(innerSlotIdx > 0 && innerSlotIdx < innerLi.children.length - 1, "slot must split inside nested <li> right beneath the highlighted visual line");
  assert.equal(innerLi.children[innerSlotIdx].properties.dataCommentIds, "c-nested");

  // 2. <li> containing a <blockquote><p>...</p></blockquote> must place slot inside <blockquote> after <p>, never on outer <li>.
  const bqText = "Quoted line inside list item";
  const bqRaw = `- Intro\n  > ${bqText}`;
  const bqStart = bqRaw.indexOf(bqText);
  const bqTree = {
    type: "root",
    children: [
      el("ul", [
        el("li", [
          txt("Intro", pos(2, 7)),
          el("blockquote", [
            el("p", [txt(bqText, pos(bqStart, bqRaw.length))], pos(bqStart, bqRaw.length)),
          ]),
        ], pos(0, bqRaw.length)),
      ]),
    ],
  };
  applyCollaborativeSelectionsToHast(
    bqTree,
    [{ start: bqStart, end: bqStart + 11, color: REDUCTION_ANCHOR_COLOR, kind: "anchor", commentId: "c-bq" }],
    { rawSource: bqRaw, mapRawRange: mapRawRangeToRendered },
  );
  const bqOuterLi = bqTree.children[0].children[0];
  assert.equal(bqOuterLi.children.some((n) => n.tagName === INLINE_COMMENT_SLOT_TAG), false);
  const bqEl = bqOuterLi.children.find((n) => n.tagName === "blockquote");
  assert.equal(bqEl.children[1].tagName, INLINE_COMMENT_SLOT_TAG);
  assert.equal(bqEl.children[1].properties.dataCommentIds, "c-bq");

  // 3. Multi-paragraph highlight attaches beneath the FINAL highlighted paragraph (never cutting between paragraphs).
  const p1 = "First paragraph end";
  const p2 = "Second paragraph start";
  const multiRaw = `${p1}\n\n${p2}`;
  const multiTree = {
    type: "root",
    children: [
      el("p", [txt(p1, pos(0, p1.length))], pos(0, p1.length)),
      el("p", [txt(p2, pos(p1.length + 2, multiRaw.length))], pos(p1.length + 2, multiRaw.length)),
    ],
  };
  applyCollaborativeSelectionsToHast(
    multiTree,
    [{ start: 6, end: multiRaw.length - 6, color: REDUCTION_ANCHOR_COLOR, kind: "anchor", commentId: "c-multi" }],
    { rawSource: multiRaw, mapRawRange: mapRawRangeToRendered },
  );
  assert.equal(multiTree.children.length, 3);
  assert.equal(multiTree.children[0].tagName, "p");
  assert.equal(multiTree.children[1].tagName, "p");
  assert.equal(multiTree.children[2].tagName, INLINE_COMMENT_SLOT_TAG);
  assert.equal(multiTree.children[2].properties.dataCommentIds, "c-multi");

  // 4. Multi-span last-visual-line union merges prose + inline code on the same visual line while excluding earlier wrapped lines.
  const merged = unionLastVisualLineBoxes([
    { left: 420, right: 620, top: 100, bottom: 119 }, // line 1 tail
    { left: 48, right: 205, top: 124, bottom: 143 },  // line 2 prose ("Page 一样选中文字出 ")
    { left: 209, right: 270, top: 125, bottom: 142 }, // line 2 inline code ("Discuss")
  ]);
  assert.deepEqual(merged, { left: 48, right: 270, top: 124, bottom: 143 });

  // 5. Fenced code block `<pre>` maps inner code spans strictly inside `<pre>` without spilling into trailing paragraphs.
  const codeRaw = "```md\n使用 `code` 语法\n```\n\n第二段。";
  const codeStart = codeRaw.indexOf("使用 `code` 语法");
  const codeEnd = codeStart + "使用 `code` 语法".length;
  const codeTree = {
    type: "root",
    children: [
      el("pre", [el("code", [txt("使用 `code` 语法")])], pos(0, 22)),
      el("p", [txt("第二段。", pos(24, 28))], pos(24, 28)),
    ],
  };
  applyCollaborativeSelectionsToHast(
    codeTree,
    [{ start: codeStart, end: codeEnd, color: REDUCTION_ANCHOR_COLOR, kind: "anchor", commentId: "c-code" }],
    { rawSource: codeRaw },
  );
  assert.equal(codeTree.children.length, 3);
  assert.equal(codeTree.children[0].tagName, "pre");
  assert.equal(codeTree.children[1].tagName, INLINE_COMMENT_SLOT_TAG);
  assert.equal(codeTree.children[1].properties.dataCommentIds, "c-code");
  assert.equal(codeTree.children[2].tagName, "p");

  // 6. CRLF rawSource offsets align cleanly against LF-normalized pageSchema AST spans.
  const crlfRaw = "第一段话在这里。\r\n\r\n第二段话包含目标词组。\r\n\r\n第三段话。";
  const lfRaw = crlfRaw.replace(/\r\n?/gu, "\n");
  const crlfStart = crlfRaw.indexOf("目标词组");
  const crlfEnd = crlfStart + "目标词组".length;
  const p1LfEnd = lfRaw.indexOf("\n\n");
  const p2LfStart = p1LfEnd + 2;
  const p2LfEnd = lfRaw.indexOf("\n\n", p2LfStart);
  const p3LfStart = p2LfEnd + 2;
  const crlfTree = {
    type: "root",
    children: [
      el("p", [txt(lfRaw.slice(0, p1LfEnd), pos(0, p1LfEnd))], pos(0, p1LfEnd)),
      el("p", [txt(lfRaw.slice(p2LfStart, p2LfEnd), pos(p2LfStart, p2LfEnd))], pos(p2LfStart, p2LfEnd)),
      el("p", [txt(lfRaw.slice(p3LfStart), pos(p3LfStart, lfRaw.length))], pos(p3LfStart, lfRaw.length)),
    ],
  };
  applyCollaborativeSelectionsToHast(
    crlfTree,
    [{ start: crlfStart, end: crlfEnd, color: REDUCTION_ANCHOR_COLOR, kind: "anchor", commentId: "c-crlf" }],
    { rawSource: crlfRaw, mapRawRange: mapRawRangeToRendered },
  );
  assert.equal(crlfTree.children.length, 4);
  assert.equal(crlfTree.children[2].tagName, INLINE_COMMENT_SLOT_TAG);
  assert.equal(crlfTree.children[2].properties.dataCommentIds, "c-crlf");
  assert.equal(findSelectionSpans(crlfTree).map(textOf).join(""), "目标词组");
});
