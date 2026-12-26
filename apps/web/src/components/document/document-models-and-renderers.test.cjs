"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();
const { bool, forAll, int } = require("../dashboard/test-pbt.cjs");

const { EditorState, TextSelection } = require("prosemirror-state");
const { parseDocumentTransactionRequest } = require("@xmatrix/protocol");
const { markdownToPageDoc, pageSchema } = require("@xmatrix/protocol/page-document");

const {
  classifyAttributedQuoteSource,
  extractAttributedQuoteFromHastPair,
  hasAttributedQuoteForHref,
  isAttributionMarkdownLine,
  isSafeAttributionHref,
  matchAttributionPrefix,
} = require("./attributed-quote-model.ts");
const { parseCalloutMarker } = require("./callout-model.ts");
const {
  canOpenFlowBlockEditor,
  computeMergedBlockBody,
  findAdjacentCoEditableRow,
  findLastCoEditableRow,
  isCoEditableFlowRow,
  isFullBlockSelected,
  readWholeFlowForCopy,
  serializeFlowBlocksForCopy,
} = require("./document-flow-continuity.ts");
const { directedRange, documentRequest, pinSourceComment, selectedText } = require("./document-range.ts");
const {
  computeMediaDragSelectionSpan,
  isFlowMediaDragClickSuppressed,
  rectIntersectsDragSweep,
  resetFlowMediaDragClickSuppression,
  suppressFlowMediaClickAfterDrag,
} = require("./flow-media-selection.ts");
const { planFlowSelectionDelete } = require("./flow-selection-delete-plan.ts");
const {
  MATH_MAX_SOURCE_CHARS,
  getCachedMathHtml,
  normalizeMathSource,
  renderMathHtml,
} = require("./math-renderer.ts");
const {
  MERMAID_MAX_SOURCE_CHARS,
  getCachedMermaidSvg,
  isMermaidLanguage,
  normalizeMermaidSource,
  renderMermaidSvg,
} = require("./mermaid-renderer.ts");
const {
  findFocusedTaskItemIndex,
  formatTaskFraction,
  formatTaskHeaderLabel,
  resolveLiveTaskCursorSignal,
  resolveTaskHeaderTone,
  resolveTaskStepState,
  summarizeTaskItems,
} = require("./task-list-model.ts");
const { codeLanguageLabel } = require("../dashboard/code-highlight.ts");
const {
  EDITABLE_LINK_CLASS,
  isDirectOpenDocumentLink,
  isExternalDocumentLinkProtocol,
  isInternalDocumentLinkProtocol,
  isOpenableDocumentLinkProtocol,
  resolveDocumentLinkHref,
} = require("./document-link.ts");
const {
  editableMarkdownOf,
  markdownCursorOffsetsOf,
  proseMirrorPosOfMarkdownOffset,
} = require("../dashboard/live-block-editor-helpers.ts");

test("document link protocols follow browser links or internal app schemes", () => {
  for (const protocol of ["http:", "https:", "mailto:", "tel:"]) {
    assert.equal(isExternalDocumentLinkProtocol(protocol), true);
    assert.equal(isInternalDocumentLinkProtocol(protocol), false);
    assert.equal(isOpenableDocumentLinkProtocol(protocol), true);
  }
  for (const protocol of ["channel:", "page:", "xmatrix:"]) {
    assert.equal(isExternalDocumentLinkProtocol(protocol), false);
    assert.equal(isInternalDocumentLinkProtocol(protocol), true);
    assert.equal(isOpenableDocumentLinkProtocol(protocol), true);
  }
  for (const protocol of ["javascript:", "data:", "file:", ""]) {
    assert.equal(isExternalDocumentLinkProtocol(protocol), false);
    assert.equal(isInternalDocumentLinkProtocol(protocol), false);
    assert.equal(isOpenableDocumentLinkProtocol(protocol), false);
  }
  const fakeAnchor = (rawHref, protocol, resolvedHref = rawHref) => ({
    protocol,
    href: resolvedHref,
    getAttribute: (name) => (name === "href" ? rawHref : null),
  });
  assert.equal(isDirectOpenDocumentLink(fakeAnchor("channel:11111111-1111-4111-8111-111111111111", "channel:")), true);
  assert.equal(isDirectOpenDocumentLink(fakeAnchor("page:11111111-1111-4111-8111-111111111111", "page:")), true);
  assert.equal(isDirectOpenDocumentLink(fakeAnchor("xmatrix:connector/bingwebmaster", "xmatrix:")), true);
  assert.equal(isDirectOpenDocumentLink(fakeAnchor("https://example.test", "https:")), false);
  assert.equal(isDirectOpenDocumentLink(fakeAnchor("#section:retry", "https:", "https://xmatrix.sh/app#section:retry")), false);
  assert.equal(resolveDocumentLinkHref(fakeAnchor("#section:retry", "https:", "https://xmatrix.sh/app#section:retry")), "#section:retry");
  assert.equal(resolveDocumentLinkHref(fakeAnchor("channel:abc", "channel:", "channel:abc")), "channel:abc");
  assert.equal(resolveDocumentLinkHref(fakeAnchor("/app/space", "https:", "https://xmatrix.sh/app/space")), "https://xmatrix.sh/app/space");
  assert.match(EDITABLE_LINK_CLASS, /\[href\^='channel:'\]/u);
  assert.match(EDITABLE_LINK_CLASS, /\[href\^='page:'\]/u);
  assert.match(EDITABLE_LINK_CLASS, /\[href\^='xmatrix:'\]/u);
});

test("attributed-quote-model and callout-model: parsing, href safety, classification, and HAST", () => {
  for (const [line, ok] of [
    ["— [Pool notes](https://a.test/pool)", true],
    ["— [Relay \\[ops\\] › Status](<https://xmatrix.sh/app/s/pages?page=p#a b>)", true],
    ["— [Pool notes](https://a.test/pool) extra", false],
    ["Ordinary prose", false],
  ]) {
    assert.equal(isAttributionMarkdownLine(line), ok);
  }
  assert.deepEqual([matchAttributionPrefix("—   "), matchAttributionPrefix("- ")], [4, null]);
  for (const [href, ok] of [
    ["https://x.com/user/status/1", true],
    ["/app/space-1/channels/ch-1", true],
    ["//evil.example/phish", false],
    ["javascript:alert(1)", false],
  ]) {
    assert.equal(isSafeAttributionHref(href), ok);
  }
  for (const [href, label, kind, showHost] of [
    ["https://www.x.com/s/1", "Title / X", "web", true],
    ["https://x.com/home", "x.com", "web", false],
    ["https://xmatrix.page/p/design-abc123def456", "规范", "page", false],
    ["https://xmatrix.page/f/launch-abc123def456", "Launch", "channel", false],
    ["https://xmatrix.sh/app/s/channels/ch-9", "#general", "channel", false],
  ]) {
    const s = classifyAttributedQuoteSource(href, label);
    assert.deepEqual([s.kind, s.showHost], [kind, showHost]);
  }

  const bq = (value) => ({
    type: "element",
    tagName: "blockquote",
    properties: {},
    children: [{ type: "element", tagName: "p", properties: {}, children: [{ type: "text", value }] }],
  });
  const sourceP = {
    type: "element",
    tagName: "p",
    properties: {},
    children: [
      { type: "text", value: "— " },
      { type: "element", tagName: "a", properties: { href: "https://x.com/s/1" }, children: [{ type: "text", value: "Post" }] },
    ],
  };
  assert.equal(extractAttributedQuoteFromHastPair(bq("Quote"), sourceP)?.source.host, "x.com");
  assert.equal(extractAttributedQuoteFromHastPair(bq("[!NOTE]\nHeads up"), sourceP), null);
  const cursorP = {
    ...sourceP,
    children: [...sourceP.children, { type: "element", tagName: "xmatrix-cursor", properties: {}, children: [] }],
  };
  assert.equal(extractAttributedQuoteFromHastPair(bq("Quote"), cursorP)?.trailingCursorNodes.length, 1);
  const body = "> Quote\n\n— [Post](https://x.com/s/1)\n\nNice";
  assert.deepEqual([hasAttributedQuoteForHref(body, "https://x.com/s/1"), hasAttributedQuoteForHref(body, "https://x.com/s/2")], [true, false]);

  for (const [raw, expected] of [
    ["[!NOTE]\nDetails", { kind: "note", label: "Note", remainder: "Details" }],
    ["[!tip] Inline", { kind: "tip", label: "Tip", remainder: "Inline" }],
    ["[!IMPORTANT]\r\nMust", { kind: "important", label: "Important", remainder: "Must" }],
    ["[!WARNING]", { kind: "warning", label: "Warning", remainder: "" }],
    ["  [!CAUTION] Irreversible", { kind: "caution", label: "Caution", remainder: "Irreversible" }],
    ["Normal quote", null],
    ["[!UNKNOWN] Nope", null],
  ]) {
    assert.deepEqual(parseCalloutMarker(raw), expected);
  }
});

test("document-flow-continuity and document-range: continuity, copy, UTF-16 range, and transclusions", async () => {
  assert.deepEqual(computeMergedBlockBody("First  ", "Second"), { merged: "First\nSecond", joinOffset: 5 });
  assert.deepEqual(computeMergedBlockBody("   ", "Second"), { merged: "Second", joinOffset: 0 });
  const doc = markdownToPageDoc("Hello world\n\nSecond");
  assert.equal(isFullBlockSelected(EditorState.create({ schema: pageSchema, doc, selection: TextSelection.create(doc, 1, 6) })), false);
  assert.equal(isFullBlockSelected(EditorState.create({ schema: pageSchema, doc, selection: TextSelection.create(doc, 1, doc.content.size - 1) })), true);
  assert.equal(serializeFlowBlocksForCopy([{ body: "First" }, { body: "R", recalledAt: "2026-12-09T00:00:00Z" }, { body: "Second" }]), "First\n\nSecond");

  const rows = [
    { id: "message:m-1", messageId: "m-1", body: "Human", senderKind: "user", entityVersion: 1 },
    { id: "message:m-2", messageId: "m-2", body: "AI streaming", senderKind: "agent", entityVersion: 1 },
    { id: "message:m-3", messageId: "m-3", body: "AI idle", senderKind: "agent", entityVersion: 1 },
  ];
  const streaming = new Set(["m-2"]);
  const isStreaming = (r) => Boolean(r.messageId && streaming.has(r.messageId));
  assert.equal(isCoEditableFlowRow(rows[1], isStreaming), false);
  assert.equal(findAdjacentCoEditableRow(rows, "m-1", "down", isStreaming)?.messageId, "m-3");
  streaming.add("m-3");
  assert.equal(findLastCoEditableRow(rows, isStreaming)?.messageId, "m-1");

  const guide = {
    messageId: "g",
    body: "Setup",
    senderKind: "user",
    own: true,
    provenance: "system_fact",
    metadata: { kind: "xmatrix.onboarding.v1" },
  };
  assert.deepEqual(
    [canOpenFlowBlockEditor(guide, true, () => false), canOpenFlowBlockEditor({ ...guide, metadata: {} }, true, () => false)],
    [false, true],
  );

  const mkSrc = (id, text, before = false) => ({
    text,
    totalChars: text.length,
    historyHeadSequence: 7,
    contentRevision: 4,
    channelId: "demo",
    windowToken: { contentRevision: 4, totalChars: text.length, firstBlockId: id, lastBlockId: id },
    blocks: [{ blockId: id, start: 0, end: text.length, editable: true }],
    ...(before && { hasOlder: true, beforePosition: "V", beforeMessageId: id }),
  });
  const last = mkSrc("tail", "host page:notes", true);
  const hidden = mkSrc("receipt", "internal", true);
  hidden.blocks[0].editable = false;
  const pages = [last, mkSrc("b", "Alpha", true), hidden, mkSrc("a", "Alpha")];
  const copied = await readWholeFlowForCopy(
    async () => pages.shift(),
    [{ id: "row", messageId: "tail", senderKind: "user", body: last.text }],
    new Map([["row", "host\n\nBravo"]]),
  );
  assert.equal(copied, "Alpha\n\nAlpha\n\nhost\n\nBravo");
  for (const bad of [{ contentRevision: 5 }, { historyHeadSequence: 8 }, { channelId: "other" }, { blocks: [] }]) {
    const badPages = [mkSrc("b", "tail", true), { ...mkSrc("a", "head"), ...bad }];
    await assert.rejects(readWholeFlowForCopy(async () => badPages.shift(), [], new Map()), /complete revision/);
  }

  // document-range UTF-16 equivalence + guards + transclusions
  const makeFixture = (parts) => {
    let offset = 0;
    const fragments = parts.map((body, i) => ({ kind: "flow", body, blockId: `b${i}`, from: 0, to: body.length }));
    const blocks = fragments.map(({ blockId, body }) => {
      const start = offset;
      const end = start + body.length;
      offset = end + 2;
      return { blockId, start, end, editable: true, hasAttachments: false };
    });
    const text = parts.join("\n\n");
    const windowToken = { firstBlockId: "b0", lastBlockId: blocks.at(-1).blockId, totalChars: text.length, contentRevision: 2 };
    return { view: { text, totalChars: text.length, channelId: "flow-a", blocks, contentRevision: 2, windowToken }, fragments };
  };
  const paras = ["甲乙", "丙丁", "e\u0301🙌", "Z"];
  const source = paras.join("\n\n");
  forAll(
    4042,
    40,
    (rng) => ({ mask: int(rng, 0, 7), backwards: bool(rng), a: int(rng, 0, source.length), b: int(rng, 0, source.length) }),
    ({ mask, backwards, a, b }) => {
      const pieces = [paras[0]];
      for (let i = 1; i < paras.length; i += 1) {
        if (mask & (1 << (i - 1))) pieces.push(paras[i]);
        else pieces[pieces.length - 1] += `\n\n${paras[i]}`;
      }
      const { view, fragments } = makeFixture(pieces);
      const offsets = view.blocks.flatMap((blk) => Array.from({ length: blk.end - blk.start + 1 }, (_, i) => blk.start + i));
      const from = offsets[a % offsets.length];
      const to = offsets[b % offsets.length];
      if (to <= from) return;
      const selection = fragments.flatMap((frag, i) => {
        const { start, end } = view.blocks[i];
        return end < from || start > to ? [] : [{ ...frag, from: Math.max(0, from - start), to: Math.min(end, to) - start }];
      });
      const data = { fragments: selection, backwards };
      const req = documentRequest(view, data, "X", "op");
      assert.deepEqual(parseDocumentTransactionRequest(req), req);
      assert.equal(req.spans[0].expectedText, source.slice(from, to));
      assert.equal(directedRange(data).anchor.blockId, backwards ? selection.at(-1).blockId : selection[0].blockId);
    },
  );
  const fx = makeFixture(["A", "B", "C"]);
  for (const ch of [{ editable: false }, { hasAttachments: true }, { transclusions: [{ tokenStart: 0, tokenEnd: 1 }] }]) {
    const blocks = fx.view.blocks.map((blk, i) => (i === 1 ? { ...blk, ...ch } : blk));
    assert.equal(documentRequest({ ...fx.view, blocks }, { fragments: fx.fragments }, "!", "op"), null);
  }
  assert.equal(documentRequest(fx.view, { fragments: [fx.fragments[0], fx.fragments[2]] }, "!", "op"), null);
  for (const mismatch of [{ firstBlockId: "old" }, { lastBlockId: "old" }, { totalChars: 1 }]) {
    assert.equal(documentRequest({ ...fx.view, windowToken: { ...fx.view.windowToken, ...mismatch } }, { fragments: fx.fragments }, "!", "op"), null);
  }
  assert.equal(documentRequest({ ...fx.view, contentRevision: 3 }, { fragments: fx.fragments }, "!", "op"), null);

  const hostBody = "Hello page:page page:page";
  const hostFx = makeFixture([hostBody]);
  hostFx.fragments[0].to = 5;
  hostFx.view.blocks[0].transclusions = [
    { pageId: "page", tokenStart: 6, tokenEnd: 15 },
    { pageId: "page", tokenStart: 16, tokenEnd: hostBody.length },
  ];
  const pg = {
    kind: "page",
    pageId: "page",
    spaceId: "space",
    placementId: "one",
    hostBlockId: "b0",
    hostBody,
    sourceStart: 18,
    body: "A😀B",
    from: 1,
    to: 3,
    revision: 7,
  };
  const data = { fragments: [...hostFx.fragments, pg, { ...pg, occurrence: 1, placementId: "two", from: 3, to: 4 }], backwards: true };
  assert.deepEqual([selectedText(data), directedRange(data)], ["Hello\n\n😀\n\nB", null]);
  for (const bad of [{ hostBlockId: "missing" }, { pageId: "other" }, { occurrence: 2 }, { section: "s" }, { hostBody: "x" }, { sourceStart: -1 }]) {
    assert.equal(documentRequest(hostFx.view, { ...data, fragments: [...hostFx.fragments, { ...pg, ...bad }] }, "x", "op"), null);
  }
  assert.deepEqual(
    documentRequest(hostFx.view, data, "x", "op").spans.map((s) => [s.placementId, s.from, s.to, s.expectedText]),
    [[undefined, 0, 5, "Hello"], ["one", 19, 21, "😀"], ["two", 21, 22, "B"]],
  );
  // Comment submission still preserves embedded Page sourceSpans even after the host block or placement changed.
  const changedHostView = {
    ...hostFx.view,
    text: "Edited page:page",
    totalChars: "Edited page:page".length,
    blocks: [{ ...hostFx.view.blocks[0], end: "Edited page:page".length, transclusions: [{ pageId: "page", tokenStart: 7, tokenEnd: 16 }] }],
  };
  const fallbackComment = pinSourceComment(changedHostView, data, "still submits");
  assert.ok(fallbackComment && fallbackComment.sourceSpans.length === 3);
  assert.equal(fallbackComment.sourceSpans[1].source.kind, "page");
  assert.equal(fallbackComment.sourceSpans[1].placement.tokenStart, 7);
  const removedRefView = {
    ...changedHostView,
    blocks: [{ ...changedHostView.blocks[0], transclusions: [] }],
  };
  const detachedComment = pinSourceComment(removedRefView, data, "after ref removed");
  assert.ok(detachedComment && detachedComment.sourceSpans[1].passage?.kind === "detached");
});

test("flow-media-selection, delete-plan, math/mermaid renderers, and task-list-model", async () => {
  const rect = { left: 100, top: 200, right: 420, bottom: 380 };
  assert.equal(rectIntersectsDragSweep(rect, { startX: 500, startY: 290, endX: 350, endY: 290 }), true);
  assert.equal(rectIntersectsDragSweep(rect, { startX: 100, startY: 50, endX: 420, endY: 120 }), false);
  const mediaNodes = [
    { pos: 1, endPos: 2, rect: { left: 20, top: 100, right: 212, bottom: 292 } },
    { pos: 2, endPos: 3, rect: { left: 220, top: 100, right: 412, bottom: 292 } },
  ];
  assert.deepEqual(
    computeMediaDragSelectionSpan({ anchorPos: 3, focusPos: 1, mediaNodes, sweep: { startX: 480, startY: 180, endX: 40, endY: 180 } }),
    { from: 1, to: 3 },
  );
  assert.equal(
    computeMediaDragSelectionSpan({ anchorPos: 1, focusPos: 1, mediaNodes, sweep: { startX: 450, startY: 120, endX: 520, endY: 180 } }),
    null,
  );
  resetFlowMediaDragClickSuppression();
  suppressFlowMediaClickAfterDrag(1000);
  assert.deepEqual([isFlowMediaDragClickSuppressed(1100), isFlowMediaDragClickSuppressed(1500)], [true, false]);
  resetFlowMediaDragClickSuppression();

  const md = "Hello\n\n![clip.mp4](attachment:1)\n\nWorld";
  const doc = markdownToPageDoc(md);
  assert.equal(editableMarkdownOf(doc), md);
  let imgPos = -1;
  doc.descendants((n, pos) => { if (n.type.name === "image") { imgPos = pos; return false; } return true; });
  const imgStart = md.indexOf("![clip.mp4](attachment:1)");
  const imgEnd = imgStart + "![clip.mp4](attachment:1)".length;
  assert.deepEqual([proseMirrorPosOfMarkdownOffset(doc, imgStart, md), proseMirrorPosOfMarkdownOffset(doc, imgEnd, md)], [imgPos, imgPos + 1]);
  assert.equal(markdownCursorOffsetsOf(doc, imgPos, imgPos + 1, imgPos + 1).selectionEnd, imgEnd);

  const blk = (blockId, body, startOffset, endOffset, extra = {}) => ({
    blockId,
    body,
    editable: true,
    hasAttachments: false,
    startOffset,
    endOffset,
    ...extra,
  });
  assert.equal(planFlowSelectionDelete([blk("m1", "Hello world", 6, 11)], "")?.ops[0].nextBody, "Hello ");
  assert.equal(planFlowSelectionDelete([blk("m1", "Delete", 0, 6)], "")?.ops[0].kind, "recall");
  const merged = planFlowSelectionDelete(
    [blk("m1", "Alpha beta", 6, 10), blk("m2", "Mid", 0, 3), blk("m3", "Gamma delta", 0, 6)],
    "X",
  );
  assert.deepEqual([merged?.ops.map((o) => o.kind), merged?.focusCaretOffset], [["edit", "recall", "recall"], 7]);
  const barrier = planFlowSelectionDelete(
    [blk("m1", "A tail", 2, 6), blk("c1", "Card", 0, 4, { editable: false }), blk("m2", "Drop keep", 0, 5)],
    "",
  );
  assert.equal(barrier?.movedSuffixFrom, undefined);
  assert.equal(planFlowSelectionDelete([blk("s1", "Sys", 0, 3, { editable: false })], ""), null);
  assert.equal(planFlowSelectionDelete([blk("m", "Cap", 0, 3, { hasAttachments: true, deleteAttachments: false })], "")?.ops[0].kind, "edit");
  const mediaFirst = planFlowSelectionDelete(
    [blk("m", "![c](attachment:1)", 0, 18, { hasAttachments: true, deleteAttachments: true }), blk("t", "drop Keep", 0, 5)],
    "",
  );
  assert.deepEqual(mediaFirst?.ops.map((o) => o.kind), ["recall", "edit"]);

  // Math & Mermaid renderers
  assert.equal(normalizeMathSource("  x^2 +\r\n  y^2  "), "x^2 +\n  y^2");
  const inline = await renderMathHtml("G_m = (V_m, E_m)", false);
  assert.deepEqual([inline.ok, getCachedMathHtml("G_m = (V_m, E_m)", false) === inline.html], [true, true]);
  assert.equal((await renderMathHtml("\\text{延迟} = \\alpha", true)).html.includes("katex-display"), true);
  assert.equal((await renderMathHtml("x".repeat(MATH_MAX_SOURCE_CHARS + 1), false)).ok, false);
  assert.equal((await renderMathHtml("\\frac{1}{", false)).ok, false);
  const href = await renderMathHtml("\\href{javascript:alert(1)}{click}", false);
  if (href.ok) assert.ok(!/<a\b|\bhref\s*=/iu.test(href.html));

  assert.deepEqual([isMermaidLanguage("MERMAID"), isMermaidLanguage("  mmd "), isMermaidLanguage("ts")], [true, true, false]);
  assert.deepEqual(codeLanguageLabel("mermaid"), { name: "Mermaid", kind: "diagram" });
  assert.equal(normalizeMermaidSource("  graph TD\r\n  A-->B  "), "graph TD\n  A-->B");
  assert.equal(getCachedMermaidSvg("graph TD\nA-->B"), null);
  assert.equal((await renderMermaidSvg("a".repeat(MERMAID_MAX_SOURCE_CHARS + 1))).ok, false);
  assert.match((await renderMermaidSvg("graph TD\nA-->B")).error, /browser/i);

  // Task list model
  assert.equal(summarizeTaskItems([true, null]).isTaskList, false);
  const multi = summarizeTaskItems([true, false, false, false]);
  assert.deepEqual(
    [multi.progressPercent, resolveTaskHeaderTone(multi), formatTaskHeaderLabel(multi), formatTaskFraction(multi)],
    [25, "idle", "Tasks", "1/4"],
  );
  const working = summarizeTaskItems([true, false, false], { liveWorking: true });
  assert.deepEqual([working.activeIndex, resolveTaskHeaderTone(working), formatTaskHeaderLabel(working)], [1, "active", "In progress"]);
  assert.deepEqual(
    [resolveTaskStepState(true, 0, 1), resolveTaskStepState(false, 1, 1), resolveTaskStepState(false, 2, 1)],
    ["done", "active", "pending"],
  );
  assert.equal(summarizeTaskItems([true, false, false], { liveWorking: true, preferredActiveIndex: 2 }).activeIndex, 2);
  assert.equal(summarizeTaskItems([true, false], { liveWorking: true, nested: true }).showHeader, false);
  assert.deepEqual(
    resolveLiveTaskCursorSignal([{ live: true, actorKind: "user", editEndOffset: 10 }], 100),
    { liveWorking: false, focusedAgentOffset: null },
  );
  assert.deepEqual(
    resolveLiveTaskCursorSignal(
      [{ live: true, actorKind: "user", editEndOffset: 5 }, { live: true, actorKind: "agent", editEndOffset: 42 }],
      120,
    ),
    { liveWorking: true, focusedAgentOffset: 42 },
  );
  const ranges = [{ start: 10, end: 30 }, { start: 30, end: 55 }, { start: 55, end: 80 }];
  assert.deepEqual([null, 5, 40, 80, 81].map((p) => findFocusedTaskItemIndex(ranges, p)), [null, null, 1, 2, null]);
});
