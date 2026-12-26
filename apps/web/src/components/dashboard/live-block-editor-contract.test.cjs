"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { test } = require("node:test");
const vm = require("node:vm");
const { installTypeScriptRequire } = require("./typescript-require.cjs");
const { flushMicrotasks, makeTimelineRow } = require("./test-fixtures.cjs");

installTypeScriptRequire();

const { EditorState, Plugin, Selection } = require("prosemirror-state");
const Y = require("yjs");
const { setMeta, yCursorPluginKey, ySyncPlugin, ySyncPluginKey } = require("y-prosemirror");
const { markdownToPageDoc, pageDocToMarkdown, pageSchema } = require("@xmatrix/protocol/page-document");
const {
  liveInsertAcceptsDraftChange,
  liveInsertCommitResolvedAction,
  liveInsertCommitStart,
  liveInsertPostCommitAction,
  liveInsertUnmountFlushAction,
  liveInsertWindowKeydownEligible,
  liveMediaCanRevokeLocalUrl,
  liveMediaShouldClearEditorBuffer,
} = require("@xmatrix/core-mbt");
const { applyDocumentTransaction } = require("../document/document-transaction.ts");
const { createDocumentBlockFoldStore } = require("../document/block-fold-store.ts");
const { DocumentSessionPool } = require("../../lib/document/document-session-pool.ts");
const {
  HIGHLIGHT_INHERITANCE_ATTRIBUTE,
  HIGHLIGHT_INHERITANCE_MODE_SCRIPT,
} = require("../ui/highlight-inheritance-mode.ts");
const {
  clipRangeToProseTextNodes,
  collectRestingProseRuns,
  restingMarkdownPoint,
  restingProseHighlightRanges,
} = require("./resting-markdown-point.ts");
const { resolveMarkdownCaretOffsetInSlice } = require("./live-block-dom-helpers.ts");
const { commitSent, editText, emptyDraft } = require("./composer-draft-algebra.ts");
const { selectComposerReference } = require("./composer-invocation-bindings.ts");
const {
  buildInlineBlockCommitInput,
  buildNewConversationSendSnapshotSync,
  isTimelineItemSuppressedByLiveInsert,
  splitLiveTailRows,
} = require("./document-block-controls.tsx");
const {
  caretLineHoldsEditingCommand,
  commandFenceDecorations,
  liveBlockCommandState,
  pendingCommandActionCopy,
  resolvePendingCommandAction,
} = require("./live-block-command-state.ts");
const { computeCaretPopoverPosition, findActiveCompletionAnchorPos } = require("./live-block-completion-position.ts");
const { isInlineEditBypassTarget } = require("./live-block-dom-helpers.ts");
const {
  decideCrdtAttach,
  editableMarkdownOf,
  isDeferrableImeDecorationTransaction,
  isLiveBlockImeInputEvent,
  isLiveBlockImeKeyEvent,
  liveBlockPauseLanding,
  markdownCursorOffsetsOf,
  minimalDocDiffTransaction,
  planReferenceBindingRewrites,
  proseMirrorPosOfMarkdownOffset,
  reconcileCrdtAttachBody,
  shouldBufferLiveBlockAutoCommit,
  shouldDeferLiveBlockCommit,
  shouldIgnoreChannelTailKeydown,
  shouldKeepLiveBlockOpenOnBlur,
} = require("./live-block-editor-helpers.ts");
const { buildInitialDoc, docHasTable, resolveStaticInitialSelection } = require("./live-block-editor-utils.ts");
const { resolveExternalCursorPmPos } = require("./live-block-external-cursors.ts");
const {
  adjacentInvocationSpanForDelete,
  collectLiveBlockInvocationSegments,
  computeInvocationSpanRemovalRange,
  computeLiveBlockInvocationSpans,
  invocationSpanTargetSummary,
  liveBlockInvocationSpanSignature,
  removeDeclarationFromMarkdown,
  selectionEntersInvocationSpan,
  stepIntoInvocationSpan,
} = require("./live-block-invocation-spans.ts");
const {
  captureTableScrollOffsets,
  inlineImageAttachmentIdsOfDoc,
  liveBlockCodeBlockView,
  liveBlockImageView,
  liveBlockTableView,
  pageMermaidCodeBlockView,
  restoreTableScrollOffsets,
} = require("./live-block-node-views.ts");
const {
  collectOpenRedexes,
  formatOpenRedexPillLabel,
  resolveDocumentOpeningAnchor,
} = require("./live-redex-index.ts");
const { buildMentionReadMessageScope, buildMessageInteractionRecords } = require("./mention-invocation-scope.ts");

function createFakeEditor() {
  const doc = new Y.Doc();
  const state = EditorState.create({
    schema: pageSchema,
    doc: markdownToPageDoc("hello"),
    plugins: [ySyncPlugin(doc.getXmlFragment("prosemirror"))],
  });
  const view = {
    isDestroyed: false,
    state,
    updates: 0,
    dispatches: 0,
    updateState(next) {
      if (this.isDestroyed) throw new TypeError("destroyed");
      this.updates += 1;
      this.state = next;
    },
    dispatch(tr) {
      this.dispatches += 1;
      this.lastMeta = tr.getMeta(yCursorPluginKey);
      applyDocumentTransaction(this, tr);
    },
  };
  return { doc, view };
}

function withMockDom(run) {
  const prev = [globalThis.document, globalThis.HTMLVideoElement, globalThis.HTMLImageElement];
  class MockEl {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.className = "";
      this.dataset = {};
      this.children = [];
      this.attributes = new Map();
      this.textContent = "";
      this.hidden = false;
      this.parentNode = null;
      this.listeners = new Map();
      this.style = {
        values: new Map(),
        setProperty(k, v) { this.values.set(k, v); this[k] = v; },
        removeProperty(k) { this.values.delete(k); delete this[k]; },
      };
    }
    append(...nodes) {
      for (const n of nodes) {
        if (n && typeof n === "object") n.parentNode = this;
        this.children.push(n);
      }
    }
    insertBefore(node, ref) {
      if (node && typeof node === "object") node.parentNode = this;
      const i = this.children.indexOf(ref);
      if (i >= 0) this.children.splice(i, 0, node);
      else this.children.push(node);
    }
    replaceChildren(...nodes) {
      for (const child of this.children) {
        if (child && typeof child === "object" && child.parentNode === this) child.parentNode = null;
      }
      this.children = [];
      this.append(...nodes);
    }
    removeChild(node) {
      const i = this.children.indexOf(node);
      if (i < 0) {
        const err = new Error("Failed to execute 'removeChild' on 'Node': The node to be removed is not a child of this node.");
        err.name = "NotFoundError";
        throw err;
      }
      this.children.splice(i, 1);
      if (node && typeof node === "object") node.parentNode = null;
      return node;
    }
    setAttribute(k, v) { this.attributes.set(k, String(v)); }
    getAttribute(k) { return this.attributes.get(k) ?? null; }
    removeAttribute(k) { this.attributes.delete(k); }
    remove() {
      const i = this.parentNode?.children.indexOf(this) ?? -1;
      if (i >= 0) this.parentNode.children.splice(i, 1);
      this.parentNode = null;
    }
    addEventListener(type, fn) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]); }
    click() { for (const fn of this.listeners.get("click") ?? []) fn({ preventDefault() {}, stopPropagation() {} }); }
    contains(t) { return t === this || this.children.some((c) => c?.contains?.(t)); }
  }
  class MockVideo extends MockEl {
    constructor() { super("video"); this.pausedCount = 0; this.loadCount = 0; }
    pause() { this.pausedCount += 1; }
    load() { this.loadCount += 1; }
    removeAttribute(k) { super.removeAttribute(k); if (k === "src") delete this.src; }
    dispatchEvent(type) { for (const fn of this.listeners.get(type) ?? []) fn(); }
  }
  class MockImage extends MockEl { constructor() { super("img"); } }
  globalThis.HTMLVideoElement = MockVideo;
  globalThis.HTMLImageElement = MockImage;
  globalThis.document = {
    createElement: (tag) => (tag === "video" ? new MockVideo() : tag === "img" ? new MockImage() : new MockEl(tag)),
  };
  try {
    return run();
  } finally {
    [globalThis.document, globalThis.HTMLVideoElement, globalThis.HTMLImageElement] = prev;
  }
}

const makeLaunch = (overrides = {}) => ({
  launchId: "launch:1",
  runId: "run:1",
  channelId: "ch:1",
  sourceMessageId: "msg:1",
  sourceMention: "@antigravity",
  targetName: "antigravity",
  state: "dispatched",
  attempt: 0,
  retryable: false,
  createdAt: "2026-12-10T19:40:00.000Z",
  updatedAt: "2026-12-10T19:40:01.000Z",
  activity: { runStatus: "starting", phase: "spawning", updatedAt: "2026-12-10T19:40:01.000Z", hostName: "build-box" },
  ...overrides,
});

function caretAtLine(doc, lineIndex) {
  let idx = 0;
  let found = null;
  doc.forEach((node, offset) => {
    if (idx++ === lineIndex) found = { lineStart: offset + 1, lineEnd: offset + 1 + node.content.size, inCode: node.type.spec.code === true };
  });
  return found;
}

test("applyDocumentTransaction receipts, queued cursor timers, IME guards, offsets, CRDT attach, and rewrites", async () => {
  // 1) Transactions & y-prosemirror queued timers
  const { doc: d1, view: v1 } = createFakeEditor();
  v1.state = EditorState.create({ doc: markdownToPageDoc("你好"), plugins: [new Plugin({ filterTransaction: () => false })] });
  assert.equal(applyDocumentTransaction(v1, v1.state.tr.delete(2, 3)), null);
  v1.state = EditorState.create({
    doc: markdownToPageDoc("a"),
    plugins: [new Plugin({ appendTransaction: (trs, _o, s) => (trs.some((t) => t.selectionSet) ? s.tr.insertText("b", 2) : null) })],
  });
  const r = applyDocumentTransaction(v1, v1.state.tr.setSelection(Selection.atEnd(v1.state.doc)));
  assert.deepEqual(r.transactions.map((t) => t.doc.textContent), ["a", "ab"]);
  d1.destroy();

  for (const destroyed of [false, true]) {
    const { doc, view } = createFakeEditor();
    assert.notEqual(ySyncPluginKey.getState(view.state).binding, null);
    setMeta(view, yCursorPluginKey, { awarenessUpdated: true });
    if (destroyed) view.isDestroyed = true;
    await flushMicrotasks(25);
    assert.deepEqual([view.dispatches, view.updates], [1, destroyed ? 0 : 1]);
    doc.destroy();
  }

  // 2) IME guards
  const { doc: d2, view: v2 } = createFakeEditor();
  const awTr = v2.state.tr.setMeta(yCursorPluginKey, { awarenessUpdated: true });
  assert.equal(isDeferrableImeDecorationTransaction(awTr, true), true);
  assert.equal(isDeferrableImeDecorationTransaction(awTr, false), false);
  assert.equal(isDeferrableImeDecorationTransaction(v2.state.tr.insertText("世界"), true), false);
  d2.destroy();
  assert.equal(isLiveBlockImeInputEvent({ isComposing: false, inputType: "insertCompositionText" }), true);
  assert.equal(isLiveBlockImeInputEvent({ isComposing: false, inputType: "insertText" }), false);
  assert.equal(isLiveBlockImeKeyEvent({ isComposing: false, key: "Enter", keyCode: 229 }), true);
  assert.equal(isLiveBlockImeKeyEvent({ isComposing: false, key: "Enter", keyCode: 13 }), false);
  assert.equal(shouldDeferLiveBlockCommit({ composing: false, viewComposing: false, settling: true }), true);
  assert.equal(shouldDeferLiveBlockCommit({ composing: false, viewComposing: false, settling: false }), false);

  // 3) Syntax-aware offset mapping across constructs
  const offsetCases = [
    ["See [docs](https://example.com/hello) hello world", "hello world"],
    ["Before ![photo](attachment:1) after", "after"],
    ["```typescript\nconst type = 1;\n```\n\nnext line", "next line"],
    ["- [x] fix x-ray\n- [ ] second", "x-ray"],
    ["1. 100 items\n2. 200 items", "100 items"],
    ["Use `[a](b)` here", "here"],
    ["### 1. Heading one\n\nBody text here", "Body text"],
    ["- outer\n  - inner\n    - deep\n      1. 100ms test", "100ms"],
    ["> ```ts\n> const x = 1;\n> ```\n>\n> after quote fence", "after quote fence"],
    ["**bold** text and ~~strike~~ word and line1\\\nline2", "line2"],
  ];
  for (const [md, anchor] of offsetCases) {
    const doc = markdownToPageDoc(md);
    const canon = editableMarkdownOf(doc);
    const idx = canon.lastIndexOf(anchor);
    const pm = proseMirrorPosOfMarkdownOffset(doc, idx, canon);
    assert.equal(doc.textBetween(pm, doc.content.size, "\n\n", "\n").startsWith(anchor), true);
    const mapped = markdownCursorOffsetsOf(doc, pm, pm + anchor.length, pm);
    assert.deepEqual([mapped.selectionStart, mapped.selectionEnd], [idx, idx + anchor.length]);
  }

  // 4) Pause landing & auto-commit buffering
  for (const trig of ["@", "hello @", "＠", "[[", "【【", "#", "看看＃", "/", "a\n/"]) {
    assert.equal(liveBlockPauseLanding("edit", "", trig), null);
  }
  assert.equal(liveBlockPauseLanding("edit", "", "fix it @antigravity machine:srv model:"), "fix it");
  assert.equal(liveBlockPauseLanding("edit", "", "hello world"), "hello world");
  const oldS = "@antigravity machine:srv model:claude-opus-5-5";
  const newS = "@antigravity machine:srv model:gemini-4-neon";
  assert.equal(shouldBufferLiveBlockAutoCommit("edit", oldS, newS), true);
  assert.equal(shouldBufferLiveBlockAutoCommit("edit", `${oldS} 看`, `${oldS} 紧急看`), false);
  assert.equal(shouldBufferLiveBlockAutoCommit("insert", "", '```norn run\nask(@claude, "x")->wait\n```'), true);
  assert.equal(liveBlockPauseLanding("edit", `${oldS} 看`, `${newS} 紧急看`), `${oldS} 紧急看`);

  // 5) CRDT attach decision, reconcileCrdtAttachBody, minimalDocDiffTransaction, planReferenceBindingRewrites
  const baseAtt = {
    composing: false,
    committing: false,
    lastUserInputAt: 0,
    now: 10_000,
    quietMs: 350,
    hasLocalHttpCommit: false,
    preHttpCommitServerBody: "当前",
    lastConfirmedServerBody: "当前",
    syncedMd: "当前",
    hasReceivedPostCommitSync: false,
  };
  assert.deepEqual(decideCrdtAttach(baseAtt), { action: "attach" });
  assert.deepEqual(decideCrdtAttach({ ...baseAtt, committing: true }), { action: "defer", reason: "committing" });
  assert.deepEqual(
    decideCrdtAttach({ ...baseAtt, hasLocalHttpCommit: true, lastConfirmedServerBody: "新", syncedMd: "当前" }),
    { action: "defer", reason: "awaiting_http_sync" },
  );

  const rec = (base, ov) => ({
    initialOpenBody: base,
    preSyncBaseline: base,
    preHttpCommitServerBody: base,
    preSyncMd: base,
    syncedMd: base,
    hasUserDocChange: false,
    hasLocalHttpCommit: false,
    ...ov,
  });
  assert.deepEqual(
    reconcileCrdtAttachBody(rec("旧", { preSyncBaseline: "新", preSyncMd: "新", hasLocalHttpCommit: true })),
    { action: "restore_local", body: "新" },
  );
  assert.deepEqual(reconcileCrdtAttachBody(rec("旧", { syncedMd: "远端" })), { action: "keep_synced" });
  assert.deepEqual(
    reconcileCrdtAttachBody(rec("a", { preSyncMd: "a\n\n", hasUserDocChange: true, hasStructuralLocalDiff: true })),
    { action: "restore_local", body: "a\n\n" },
  );
  assert.deepEqual(reconcileCrdtAttachBody(rec("打字了", { syncedMd: "" })), { action: "restore_local", body: "打字了" });
  const merged = reconcileCrdtAttachBody(rec("p1\n\np2", { preSyncMd: "p1\n\np2-local", syncedMd: "p1-remote\n\np2", hasUserDocChange: true }));
  assert.equal(merged.action === "merge" && merged.body.includes("p1-remote") && merged.body.includes("p2-local"), true);
  // After a CRDT flush cleared hasUserDocChange, reconnecting to a lagging/diverged snapshot must still preserve/merge local edits.
  assert.deepEqual(
    reconcileCrdtAttachBody(rec("旧", { preSyncBaseline: "旧+已发", preSyncMd: "旧+已发", syncedMd: "旧", hasUserDocChange: false, hasLocalSessionEdits: true })),
    { action: "restore_local", body: "旧+已发" },
  );
  // Bound tail block (initialOpenBody === "") merges cleanly against preSyncBaseline rather than empty initialOpenBody.
  const boundMerged = reconcileCrdtAttachBody(rec("", {
    preSyncBaseline: "第一行\n\n第二行",
    preSyncMd: "第一行\n\n第二行本地",
    syncedMd: "第一行远端\n\n第二行",
    hasUserDocChange: true,
    hasLocalSessionEdits: true,
  }));
  assert.equal(boundMerged.action === "merge" && boundMerged.body.includes("第一行远端") && boundMerged.body.includes("第二行本地"), true);

  const docA = markdownToPageDoc("一\n\n二原文\n\n三");
  const st = EditorState.create({ schema: pageSchema, doc: docA });
  assert.equal(minimalDocDiffTransaction(st, markdownToPageDoc("一\n\n二原文\n\n三")), null);
  const tr = minimalDocDiffTransaction(st, markdownToPageDoc("一\n\n二改写\n\n三"));
  assert.equal(pageDocToMarkdown(st.apply(tr).doc).trim(), "一\n\n二改写\n\n三");

  const body = "看 #xmatrix 和 [[文档]] 请 @claude";
  let refDraft = selectComposerReference(undefined, body, { start: 2, end: 10, text: "#xmatrix", reference: "channel:2493668a-86ef-5d07-6422-a5ecd9cbc2b3" });
  refDraft = selectComposerReference(refDraft, body, { start: 13, end: 19, text: "[[文档]]", reference: "page:b9323189-d819-444b-ba62-626d01a1a74d" });
  const planned = planReferenceBindingRewrites(body, refDraft);
  assert.equal(planned.rewritesDescending.length, 2);
  assert.equal(planned.nextDraft, undefined);
});

test("live-insert/media MoonBit algebra, blur/tail-keydown guards, and new-conversation snapshot rawText", () => {
  assert.equal(liveInsertCommitStart(false).dismissEditorNow, true);
  assert.equal(liveInsertCommitStart(true).suppressTimelineRow, true);
  const sup = new Set(["cid-1", "m-1"]);
  assert.equal(isTimelineItemSuppressedByLiveInsert({ id: "client:cid-1", messageId: "m-1" }, sup), true);
  const rows = [
    { id: "message:prior", messageId: "prior" },
    { id: "client:cid-1", messageId: "m-1" },
    { id: "message:m-1", messageId: "m-1" },
    { id: "message:ans", messageId: "ans" },
  ];
  assert.deepEqual(splitLiveTailRows(rows, sup), { items: [rows[0], rows[3]], editorIndex: 1 });

  const baseRes = { isInsert: true, closeAfter: false, dismissed: false, queuedCloseAfter: false, hasBlockId: true, hasBindHandler: true };
  assert.equal(liveInsertCommitResolvedAction(baseRes), "bind_in_place");
  assert.equal(liveInsertCommitResolvedAction({ ...baseRes, queuedCloseAfter: true }), "dismiss");
  assert.equal(liveInsertCommitResolvedAction({ ...baseRes, dismissed: true }), "noop");
  assert.deepEqual([liveInsertAcceptsDraftChange(false, false), liveInsertAcceptsDraftChange(true, false)], [true, false]);
  assert.deepEqual([liveInsertWindowKeydownEligible(false, false, false, false), liveInsertWindowKeydownEligible(true, false, false, false)], [true, false]);
  assert.deepEqual([liveMediaShouldClearEditorBuffer(false, false), liveMediaCanRevokeLocalUrl(false, false)], [false, true]);

  const basePost = {
    dismissed: false,
    hasQueuedCommit: false,
    hasUnmountSnapshot: false,
    docDiverged: true,
    hasUnsentAttachments: false,
    hasBoundOrEditTarget: true,
  };
  assert.equal(liveInsertPostCommitAction(basePost), "schedule_auto_commit");
  assert.equal(liveInsertPostCommitAction({ ...basePost, dismissed: true, hasUnmountSnapshot: true }), "flush_unmount_snapshot");
  const baseUnm = {
    dismissed: false,
    activeImeComposing: false,
    uploading: false,
    hasDirtyContent: true,
    isBoundOrEdit: false,
    committing: false,
    shouldCommitOnUnmount: false,
  };
  const unmountCases = [
    [{ committing: true }, "capture_for_inflight"],
    [{ isBoundOrEdit: true }, "commit_now"],
    [{ shouldCommitOnUnmount: true }, "commit_now"],
    [{}, "skip"],
    [{ activeImeComposing: true, isBoundOrEdit: true }, "skip"],
  ];
  for (const [ov, exp] of unmountCases) {
    assert.equal(liveInsertUnmountFlushAction({ ...baseUnm, ...ov }), exp);
  }

  assert.equal(shouldKeepLiveBlockOpenOnBlur({ hasDocumentFocus: false, hasRelatedTarget: false, pointerDownOutside: false }), true);
  assert.equal(shouldKeepLiveBlockOpenOnBlur({ hasDocumentFocus: true, hasRelatedTarget: false, pointerDownOutside: false }), false);
  assert.equal(shouldKeepLiveBlockOpenOnBlur({ hasDocumentFocus: true, hasRelatedTarget: false, pointerDownOutside: true, attachmentPickerOpen: true }), true);

  const prevEl = globalThis.Element;
  class FakeEl {
    constructor(m) { this._m = m ? [m] : []; }
    closest(sel) { return this._m.some((x) => sel.split(",").map((s) => s.trim()).includes(x)) ? this : null; }
  }
  globalThis.Element = FakeEl;
  try {
    const bodyEl = new FakeEl(null);
    const edEl = new FakeEl("[data-live-block-editor]");
    assert.equal(shouldIgnoreChannelTailKeydown(bodyEl, { activeElement: edEl, querySelector: () => null }), true);
    assert.equal(shouldIgnoreChannelTailKeydown(bodyEl, { activeElement: bodyEl, querySelector: () => null }), false);
    assert.equal(isInlineEditBypassTarget(new FakeEl(".message-video-attachment")), true);
    assert.equal(isInlineEditBypassTarget(new FakeEl("p")), false);
  } finally {
    globalThis.Element = prevEl;
  }

  const attId = "19e59124-9663-4819-80c0-5de47d65ddaa";
  const att = { id: attId, kind: "image", name: "i.png", mimeType: "image/png", size: 100 };
  const raw = `![i.png](attachment:${attId})\n\n正文`;
  const ci = buildInlineBlockCommitInput(raw.trim(), { attachments: [att], rawText: raw }, { channelId: "ch-1" });
  const { snapshot } = buildNewConversationSendSnapshotSync({ channelId: "ch-1", body: ci.body, rawText: ci.rawText, attachments: ci.attachments ?? [] });
  assert.deepEqual([snapshot.body, snapshot.rawText], ["![i.png](attachment:1)\n\n正文", raw]);
  assert.equal(commitSent(editText(emptyDraft(), `${raw}补充`), { text: snapshot.rawText, attachmentIds: [attId] }).text, "补充");
});

test("live-block node views cover autolinks, dedup bindings, code/mermaid/table views, and image lifecycles", () => {
  assert.equal(pageDocToMarkdown(markdownToPageDoc("看 https://example.com/docs，继续。")).trim(), "看 <https://example.com/docs>，继续。");

  const hash = "a".repeat(64);
  const src = `xmatrix:channel-media/${hash}.png`;
  const files = ["one", "two"].map((id) => ({ id, name: `${id}.png`, contentHash: hash }));
  const ids = (t) => [...inlineImageAttachmentIdsOfDoc(markdownToPageDoc(t), files)];
  assert.deepEqual(ids(`![one.png](${src})![two.png](${src})`), ["one", "two"]);
  assert.deepEqual(ids(`![two.png](${src})`), ["two"]);
  assert.deepEqual(ids("![legacy](attachment:2)"), ["2"]);

  withMockDom(() => {
    const codeType = { name: "code_block" };
    const cv = liveBlockCodeBlockView()({ type: codeType, attrs: { language: "ts" } });
    assert.equal(cv.dom.dataset.languageLabel, "TypeScript");
    assert.equal(cv.update({ type: codeType, attrs: { language: "sh" } }), true);
    assert.equal(cv.dom.dataset.languageLabel, "Shell");
    assert.equal(cv.update({ type: { name: "paragraph" }, attrs: {} }), false);

    const foldStore = createDocumentBlockFoldStore();
    const mv = liveBlockCodeBlockView(() => foldStore)({
      type: codeType,
      attrs: { language: "mermaid" },
      textContent: "xychart-beta\n  x-axis [a, b]\n  line [1, 2]",
    });
    const modeBtn = mv.dom.children[0].children[1].children[0];
    modeBtn.click();
    assert.equal(foldStore.sourceViewMermaidBlocks.size, 1);
    modeBtn.click();
    assert.equal(foldStore.sourceViewMermaidBlocks.size, 0);
    mv.destroy();

    const pmCreate = pageMermaidCodeBlockView();
    const tsPm = pmCreate({ type: codeType, attrs: { language: "ts" }, textContent: "x" }, {}, () => 0);
    assert.equal(tsPm.dom.tagName, "PRE");
    const mmdPm = pmCreate({ type: codeType, attrs: { language: "mermaid" }, textContent: "graph TD" }, {}, () => 0);
    assert.equal(mmdPm.dom.tagName, "DIV");
    mmdPm.destroy();

    const tv = liveBlockTableView()({ type: { name: "table" } });
    assert.equal(tv.ignoreMutation({ type: "attributes", target: tv.dom }), true);
    const scrollers = [{ scrollLeft: 185, scrollWidth: 940, clientWidth: 760 }, { scrollLeft: 0, scrollWidth: 600, clientWidth: 760 }];
    assert.deepEqual(captureTableScrollOffsets({ querySelectorAll: () => scrollers }), [185, 0]);
    const targets = [{ scrollLeft: 0, scrollWidth: 940, clientWidth: 760 }, { scrollLeft: 0, scrollWidth: 600, clientWidth: 760 }];
    restoreTableScrollOffsets({ querySelectorAll: () => targets }, [999, 50]);
    assert.deepEqual(targets.map((s) => s.scrollLeft), [180, 0]);

    const imgType = { name: "image" };
    let res = { name: "d.mp4", kind: "video", width: 1280, height: 720, downloadProgress: { received: 11 * 1024 * 1024, total: 40 * 1024 * 1024 } };
    const iv = liveBlockImageView(() => ({ resolve: () => res }))(
      { type: imgType, attrs: { src: "attachment:1", alt: "d.mp4" } },
      { isDestroyed: false },
      () => 0,
    );
    const prog = iv.dom.children[0];
    assert.equal(prog.getAttribute("aria-valuenow"), "27");
    res = { ...res, downloadProgress: { received: 28 * 1024 * 1024, total: 40 * 1024 * 1024 } };
    iv.refresh();
    assert.equal(iv.dom.children[0] === prog && prog.children[0].textContent === "Downloading video 70%", true);
    res = { ...res, url: "blob:v", poster: "blob:p", downloadProgress: undefined };
    iv.refresh();
    assert.equal(iv.dom.children[0].tagName, "VIDEO");
    res = { name: "d.mp4", kind: "video", loadFailed: true };
    iv.refresh();
    assert.equal(iv.dom.children[0].textContent, "Attachment unavailable");
    res = { name: "s.png", kind: "image" };
    iv.refresh();
    assert.equal(iv.dom.children[0].getAttribute("aria-label"), "Loading image");

    const mounted = new Map();
    const portals = { mount: (el, t) => mounted.set(el, t), unmount: (el) => mounted.delete(el) };
    let allowPortal = true;
    const pv = liveBlockImageView(
      () => ({
        canRenderViaPortal: (id) => allowPortal && (id === "1" || id === "2"),
        canRenderMarkdownImageViaPortal: (u) => allowPortal && u.startsWith("https://"),
        resolve: () => ({ url: "blob:fallback", name: "d.png", kind: "image" }),
      }),
      undefined,
      portals,
    )({ type: imgType, attrs: { src: "attachment:1", alt: "d" } }, { isDestroyed: false }, () => 0);
    const firstPortalHost = pv.dom.children[0];
    assert.notEqual(firstPortalHost, pv.dom);
    assert.equal(firstPortalHost.dataset.liveBlockMediaPortalHost, "true");
    assert.deepEqual(mounted.get(firstPortalHost), { kind: "attachment", refId: "1" });
    pv.update({ type: imgType, attrs: { src: "https://example.com/c.png", alt: "C" } });
    assert.equal(pv.dom.children[0], firstPortalHost);
    assert.deepEqual(mounted.get(firstPortalHost), { kind: "markdown_image", src: "https://example.com/c.png", alt: "C" });

    // XMATRIX-WEB-1Y regression: simulate React's portal-mounted child inside firstPortalHost, then
    // transition synchronously to inline mode (resetBody -> dom.replaceChildren) before React's microtask
    // commits the portal unmount. firstPortalHost must remain intact so React's removeChild succeeds.
    const reactPortalChild = document.createElement("img");
    firstPortalHost.append(reactPortalChild);
    allowPortal = false;
    pv.refresh();
    assert.equal(mounted.has(firstPortalHost), false);
    assert.equal(firstPortalHost.parentNode, null);
    assert.equal(pv.dom.children[0].tagName, "IMG");
    assert.doesNotThrow(() => firstPortalHost.removeChild(reactPortalChild));

    // Re-entering portal mode allocates a fresh portalHost so delayed unmounts never collide.
    allowPortal = true;
    pv.refresh();
    const secondPortalHost = pv.dom.children[0];
    assert.notEqual(secondPortalHost, firstPortalHost);
    assert.deepEqual(mounted.get(secondPortalHost), { kind: "markdown_image", src: "https://example.com/c.png", alt: "C" });
    const reactPortalChild2 = document.createElement("img");
    secondPortalHost.append(reactPortalChild2);
    pv.destroy();
    assert.equal(mounted.size, 0);
    assert.equal(secondPortalHost.parentNode, null);
    assert.doesNotThrow(() => secondPortalHost.removeChild(reactPortalChild2));

    let up = { name: "c.mov", kind: "video", url: "blob:v1", removable: true, progress: { label: "Uploading 10%", pct: 10, measured: true } };
    const meta = [];
    const uv = liveBlockImageView(() => ({ resolve: () => up, onVideoMetadata: (s, d) => meta.push({ s, d }) }))(
      { type: imgType, attrs: { src: "attachment:p1", alt: "c" } },
      { isDestroyed: false },
      () => 0,
    );
    const [vid, ov] = uv.dom.children;
    vid.videoWidth = 1080;
    vid.videoHeight = 1920;
    vid.dispatchEvent("loadedmetadata");
    up = { ...up, progress: { label: "Uploading 75%", pct: 75, measured: true } };
    uv.refresh();
    assert.deepEqual([meta.length, ov.children[0].textContent], [1, "Uploading 75%"]);
    uv.destroy();
    assert.deepEqual([vid.pausedCount, vid.loadCount, vid.src], [1, 1, undefined]);

    let committed = false;
    const sv = liveBlockImageView(
      () => ({
        canRenderViaPortal: (id) => id === "1" && !committed,
        resolve: (s) => ({ url: "blob:shot", name: "shot.png", kind: "image", removable: s !== "attachment:1" }),
        onOpen: () => {},
      }),
      undefined,
      portals,
    )({ type: imgType, attrs: { src: "attachment:p1", alt: "shot.png" } }, { isDestroyed: false }, () => 0);
    const imgEl = sv.dom.children[0].children[0];
    sv.update({ type: imgType, attrs: { src: "attachment:att-1", alt: "shot.png" } });
    committed = true;
    sv.update({ type: imgType, attrs: { src: "attachment:1", alt: "shot.png" } });
    assert.equal(sv.dom.children[0].children[0], imgEl);
  });
});

test("command state, invocation spans, editor utils, completion position, external cursors, and redex anchors", () => {
  // 1) Command state
  assert.deepEqual(liveBlockCommandState("", "just prose"), { inline: [], fences: [], hasDeletedCommand: false });
  assert.deepEqual(liveBlockCommandState("@antigravity model:opus x", "@antigravity model:sonnet x").inline.map((c) => c.kind), ["summon"]);
  assert.deepEqual(liveBlockCommandState("", "@github:create_issue Fix").inline.map((c) => c.kind), ["connector"]);
  const cmdDoc = markdownToPageDoc("intro\n\n@antigravity model:sonnet fix");
  const cmdText = editableMarkdownOf(cmdDoc);
  const cmdPos = (o) => proseMirrorPosOfMarkdownOffset(cmdDoc, o, cmdText);
  const cmdSt = liveBlockCommandState("intro", cmdText);
  assert.equal(caretLineHoldsEditingCommand(caretAtLine(cmdDoc, 0), cmdSt.inline, cmdPos), true);
  assert.equal(caretLineHoldsEditingCommand(caretAtLine(cmdDoc, 1), cmdSt.inline, cmdPos), true);
  assert.equal(caretLineHoldsEditingCommand({ lineStart: 1, lineEnd: 5, inCode: true }, cmdSt.inline, cmdPos), false);
  const topCmdDoc = markdownToPageDoc("@antigravity\n\n这是什么问题?");
  const topCmdText = editableMarkdownOf(topCmdDoc);
  const topCmdSt = liveBlockCommandState("", topCmdText);
  assert.equal(caretLineHoldsEditingCommand(caretAtLine(topCmdDoc, 1), topCmdSt.inline), true);
  assert.deepEqual(resolvePendingCommandAction(cmdSt), { kind: "inline", shortcutGlyph: "↵" });

  const fDoc = markdownToPageDoc('```norn run\nask(@claude, "b")->wait\n```');
  const fText = editableMarkdownOf(fDoc);
  const fSt = liveBlockCommandState('```norn run\nask(@claude, "a")->wait\n```', fText);
  assert.equal(commandFenceDecorations(fDoc, fText, fSt.fences).length, 1);
  assert.equal(pendingCommandActionCopy(resolvePendingCommandAction(fSt), "zh").desktopHint, "按 Ctrl+Enter 应用");

  const delSt = liveBlockCommandState("修 bug @antigravity", "修 bug");
  assert.equal(delSt.hasDeletedCommand && pendingCommandActionCopy(resolvePendingCommandAction(delSt), "zh").tone === "destructive", true);
  assert.equal(pendingCommandActionCopy({ kind: "inline", shortcutGlyph: "↵" }, "en").desktopHint, "Press Enter to confirm");

  // 2) Invocation spans: entities, unlanded/landed, signature stability, deletion, handoff+reborn
  const rawB = "😀 @clau&#100;e\n\n&amp; @claude review";
  const decT = editableMarkdownOf(markdownToPageDoc(rawB));
  const cL = makeLaunch({ sourceMention: "@claude", targetName: "claude" });
  const decSp = collectLiveBlockInvocationSegments(decT, buildMentionReadMessageScope({ rawBody: rawB, displayBody: decT, launches: [cL] }));
  assert.equal(decSp.length === 1 && decSp[0].segment.launch?.launchId === cL.launchId, true);

  const doc = markdownToPageDoc("查一下 @antigravity");
  const text = editableMarkdownOf(doc);
  const posOf = (o) => proseMirrorPosOfMarkdownOffset(doc, o, text);
  const end = posOf(text.length);
  const sc0 = buildMentionReadMessageScope({ displayBody: text, localLandedAt: "2026-12-10T19:40:00Z" });
  const comp = (sc, ed = []) =>
    computeLiveBlockInvocationSpans({ doc, text, posOf, scope: sc, editingCommands: ed, selection: { from: end, to: end }, editable: true });
  assert.equal(comp(sc0, liveBlockCommandState("", text).inline).length, 0);
  const ls = comp(sc0);
  assert.equal(selectionEntersInvocationSpan({ from: ls[0].to - 1, to: ls[0].to - 1 }, ls[0].from, ls[0].to), true);
  assert.equal(stepIntoInvocationSpan(ls, ls[0].to, "left"), ls[0].to - 1);
  assert.equal(stepIntoInvocationSpan(ls, ls[0].from, "right"), ls[0].from + 1);
  const sc1 = buildMentionReadMessageScope({ displayBody: text, sentAt: "2026-12-10T19:40:00Z", launches: [makeLaunch({ state: "spawned" })] });
  assert.equal(liveBlockInvocationSpanSignature(ls), liveBlockInvocationSpanSignature(comp(sc1)));
  assert.deepEqual(buildMessageInteractionRecords(sc0).launches, []);

  const sp = { key: "s1", from: 4, to: 16 };
  assert.equal(adjacentInvocationSpanForDelete([sp], 16, "backward"), sp);
  assert.equal(adjacentInvocationSpanForDelete([sp], 4, "forward"), sp);
  const mDoc = markdownToPageDoc("第一段\n\n@antigravity:2 machine:box");
  const mText = editableMarkdownOf(mDoc);
  const remRange = computeInvocationSpanRemovalRange(
    mDoc,
    proseMirrorPosOfMarkdownOffset(mDoc, mText.indexOf("@"), mText),
    proseMirrorPosOfMarkdownOffset(mDoc, mText.length, mText),
  );
  assert.equal(editableMarkdownOf(mDoc.cut(0, remRange.from)), "第一段");
  assert.equal(removeDeclarationFromMarkdown("请看 @antigravity:2 box 谢谢", "@antigravity:2 box"), "请看 谢谢");
  const connSum = invocationSpanTargetSummary({
    presentationRef: "launch.v1",
    text: "@antigravity:2",
    boundOrdinal: 2,
    launch: makeLaunch({ state: "connected" }),
  });
  const failSum = invocationSpanTargetSummary({
    presentationRef: "launch.v1",
    text: "@antigravity",
    launch: makeLaunch({ state: "failed" }),
  });
  assert.deepEqual([connSum.stopsInstance, failSum.stopsInstance], [true, false]);

  const l1 = makeLaunch({ sourceMention: "@codex model:before", targetName: "codex", instanceId: "ch:1:1" });
  const succ = makeLaunch({
    launchId: "succ",
    runId: "s:1",
    sourceMention: undefined,
    handoffSourceInstanceId: l1.instanceId,
    instanceId: "ch:1:2",
    createdAt: "2026-12-10T19:40:02Z",
  });
  const reb = {
    kind: "reborn",
    channelId: l1.channelId,
    sourceMessageId: l1.sourceMessageId,
    sourceMention: "@antigravity:2",
    sourceInstanceId: succ.instanceId,
    targetInstanceId: succ.instanceId,
    targetName: "antigravity",
    sourceName: "antigravity",
    sourceOrdinal: 2,
    sourceRunId: succ.runId,
    runId: "s:2",
    createdAt: "2026-12-10T19:40:04Z",
    targetModel: "after",
  };
  const disp = "@codex model:before\n\n@antigravity";
  const rebScope = buildMentionReadMessageScope({ displayBody: disp, editedAt: l1.createdAt, launches: [succ, l1], continuations: [reb] });
  const [resumed] = collectLiveBlockInvocationSegments(disp, rebScope);
  assert.equal(resumed.segment.record.runId, "s:2");

  // 3) Editor utils, highlight script, completion position, external cursor, redex index
  const pool = new DocumentSessionPool();
  pool.setScope("a", "u", "t");
  const dA = buildInitialDoc("### H\n\nBody", pool);
  assert.equal(buildInitialDoc("### H\n\nBody", pool), dA);
  pool.setScope("b", "u", "t");
  assert.notEqual(buildInitialDoc("### H\n\nBody", pool), dA);
  assert.deepEqual([docHasTable(buildInitialDoc("p")), docHasTable(buildInitialDoc("| A |\n| - |\n| 1 |"))], [false, true]);
  const sDoc = buildInitialDoc("First\n\nSecond");
  assert.ok(resolveStaticInitialSelection(sDoc, { kind: "range", start: 0, end: 5 }).to > resolveStaticInitialSelection(sDoc, { kind: "start" }).from);
  assert.equal(resolveStaticInitialSelection(sDoc, { kind: "coords", left: 1, top: 2 }), null);

  const runHl = (inherits) => {
    const attrs = new Map();
    const head = [];
    vm.runInNewContext(HIGHLIGHT_INHERITANCE_MODE_SCRIPT, {
      document: {
        documentElement: { setAttribute: (k, v) => attrs.set(k, v), append: () => {} },
        head: { appendChild: (n) => head.push(n) },
        createElement: () => ({ textContent: "", setAttribute: () => {}, getAttribute: () => "", appendChild: (c) => c, remove: () => {} }),
      },
      getComputedStyle: () => ({ backgroundColor: inherits ? "rgb(1, 2, 3)" : "rgba(0, 0, 0, 0)" }),
    });
    return { attrs, head };
  };
  assert.equal(runHl(true).attrs.get(HIGHLIGHT_INHERITANCE_ATTRIBUTE), "");
  assert.equal(runHl(false).head.length, 1);

  for (const [sample, needle] of [["Hello @anti", "@anti"], ["See [[design", "[[design"], ["帮我看下@anti", "@anti"], ["（＠cod", "＠cod"]]) {
    const d = markdownToPageDoc(sample);
    let anchor = -1;
    let e = -1;
    d.descendants((n, p) => { if (n.isText && n.text?.includes(needle)) { anchor = p + n.text.indexOf(needle); e = p + n.text.length; } return true; });
    assert.equal(findActiveCompletionAnchorPos(d, e), anchor);
  }
  const t0 = performance.now();
  const adv = `@!${"\t".repeat(25_000)}\r`;
  const advDoc = {
    content: { size: adv.length + 2 },
    resolve: () => ({ parent: { isTextblock: true, textBetween: () => adv }, parentOffset: adv.length, start: () => 1 }),
  };
  findActiveCompletionAnchorPos(advDoc, adv.length + 1);
  assert.ok(performance.now() - t0 < 250);
  assert.equal(computeCaretPopoverPosition({ left: 1120, top: 200, bottom: 224 }, { width: 1280, height: 800 }).placement, "below");
  assert.equal(computeCaretPopoverPosition({ left: 320, top: 690, bottom: 714 }, { width: 1280, height: 800 }).placement, "above");
  assert.equal(computeCaretPopoverPosition({ left: 80, top: 180, bottom: 202 }, { width: 360, height: 740 }).maxWidth, 336);

  const linkMd = "Read [the spec](https://example.com/target) target now";
  const linkDoc = markdownToPageDoc(linkMd);
  const rawEnd = linkMd.indexOf("target now") + 6;
  assert.equal(linkDoc.textBetween(0, resolveExternalCursorPmPos(linkDoc, linkMd, rawEnd, rawEnd), "\n"), "Read the spec target");

  const redexRows = [
    makeTimelineRow("p1"),
    makeTimelineRow("r1", { body: "```comment\ntarget: m-1\nquote: hi\nstatus: open\n```\nQ?" }),
    makeTimelineRow("n1", {
      senderKind: "system",
      provenance: "system_fact",
      metadata: {
        xmatrixSystemNotice: true,
        nornRequest: { ref: "r1", verb: "ask", text: "C", holder: "@D", holderKind: "person", holderUserId: "u-1" },
      },
    }),
    makeTimelineRow("c1", {
      senderKind: "system",
      provenance: "system_fact",
      metadata: { crossSpaceRead: { grantId: "g1", spaceId: "s", ownerUserId: "u-1" } },
    }),
  ];
  const enRedexes = collectOpenRedexes(redexRows, { viewerUserId: "u-1", pendingCrossSpaceGrantIds: new Set(["g1"]) });
  assert.deepEqual(enRedexes.map((x) => x.kind), ["reduction_request", "norn_request", "cross_space_read"]);
  assert.deepEqual(enRedexes.map((x) => x.label), ["Comment", "Pending decision", "Cross-space access"]);
  assert.deepEqual(
    collectOpenRedexes(redexRows, { viewerUserId: "u-1", pendingCrossSpaceGrantIds: new Set(["g1"]), locale: "zh" }).map((x) => x.label),
    ["批注", "待定决策", "跨空间授权"],
  );
  assert.equal(formatOpenRedexPillLabel(1, "en"), "1 need you");
  assert.equal(formatOpenRedexPillLabel(2, "zh"), "2 项待处理");
  const four = ["b0", "b1", "b2", "b3"].map((id) => makeTimelineRow(id));
  const tailA = { index: "LAST", align: "end", useTailOpening: true };
  const centerAt = (index) => ({ index, align: "center", useTailOpening: false });
  assert.deepEqual(
    resolveDocumentOpeningAnchor({ rows: four, openRedexes: [{ blockId: "b1", rowIndex: 1, kind: "norn_request", label: "待定" }] }),
    centerAt(1),
  );
  assert.deepEqual(resolveDocumentOpeningAnchor({ rows: four, openRedexes: [], activeCursorBlockIds: new Set(["b2"]) }), centerAt(2));
  assert.deepEqual(resolveDocumentOpeningAnchor({ rows: four, openRedexes: [] }), tailA);
  const editedMid = [
    makeTimelineRow("m1", { sequence: 1, sentAt: "2026-12-05T18:00:00Z", editedAt: "2026-12-05T18:05:00Z" }),
    makeTimelineRow("m2", { sequence: 2, sentAt: "2026-12-05T18:01:00Z" }),
  ];
  assert.deepEqual(
    resolveDocumentOpeningAnchor({ rows: editedMid, openRedexes: [], targetRowIndex: 0, targetSource: "preview" }),
    centerAt(0),
  );
});

test("cross-block highlight uses visible selection wash and excludes working cursors / foreign UI from endpoint mapping", () => {
  const globalsCss = fs.readFileSync(path.resolve(__dirname, "../../app/globals.css"), "utf8");
  const highlightRule = globalsCss.match(/::highlight\(flow-cross-select\)\s*\{[^}]*\}/u)?.[0] ?? "";
  assert.ok(highlightRule.includes("var(--local-human-selection-bg, oklch(0.3 0 0 / 0.18))"), highlightRule);
  assert.ok(!highlightRule.includes("var(--accent"), "flow-cross-select must not use near-paper --accent token");

  const fallbackMatch = HIGHLIGHT_INHERITANCE_MODE_SCRIPT.match(/::highlight\(flow-cross-select\)\{[^}]*\}/u)?.[0] ?? "";
  assert.ok(fallbackMatch.includes("var(--local-human-selection-bg,oklch(0.3 0 0 / 0.18))"), fallbackMatch);
  assert.ok(!fallbackMatch.includes("var(--accent"), "fallback flow-cross-select must not use --accent");

  const prevNodeFilter = globalThis.NodeFilter;
  globalThis.NodeFilter = { SHOW_TEXT: 4 };
  try {
    const createMockTree = () => {
      const textNode = (data, parent) => ({
        nodeType: 3,
        data,
        length: data.length,
        parentElement: parent,
      });
      const elNode = (tag, attrs = {}, parent = null) => {
        const el = {
          nodeType: 1,
          tagName: tag.toUpperCase(),
          attrs,
          parentElement: parent,
          children: [],
          matches(selector) {
            return selector.split(",").map((s) => s.trim()).some((part) => {
              if (part.startsWith("[") && part.endsWith("]")) {
                const inner = part.slice(1, -1);
                const eq = inner.indexOf("=");
                if (eq < 0) return Object.prototype.hasOwnProperty.call(this.attrs, inner);
                const key = inner.slice(0, eq);
                const val = inner.slice(eq + 1).replace(/^['"]|['"]$/gu, "");
                return this.attrs[key] === val;
              }
              if (part.startsWith(".")) {
                const classes = (this.attrs.class ?? "").split(/\s+/u);
                return classes.includes(part.slice(1));
              }
              return this.tagName === part.toUpperCase();
            });
          },
          append(...nodes) {
            for (const n of nodes) {
              n.parentElement = this;
              this.children.push(n);
            }
            return this;
          },
        };
        return el;
      };
      const walkText = (root, out = []) => {
        for (const child of root.children ?? []) {
          if (child.nodeType === 3) out.push(child);
          else walkText(child, out);
        }
        return out;
      };
      const orderIndex = (root) => {
        const list = [];
        const visit = (n) => {
          list.push(n);
          for (const c of n.children ?? []) visit(c);
        };
        visit(root);
        return list;
      };
      const makeRange = (root) => {
        const range = {
          startContainer: root,
          startOffset: 0,
          endContainer: root,
          endOffset: 0,
          setStart(node, offset) { this.startContainer = node; this.startOffset = offset; },
          setEnd(node, offset) { this.endContainer = node; this.endOffset = offset; },
          toString() {
            if (this.startContainer === this.endContainer && this.startContainer.nodeType === 3) {
              return this.startContainer.data.slice(this.startOffset, this.endOffset);
            }
            return "";
          },
          comparePoint(node, offset) {
            const list = orderIndex(root);
            const posOf = (n, off) => {
              if (n.nodeType === 3) return [list.indexOf(n), off];
              const child = n.children?.[off];
              return child ? [list.indexOf(child), -1] : [list.indexOf(n) + 10_000, off];
            };
            const cmp = (a, b) => (a[0] !== b[0] ? Math.sign(a[0] - b[0]) : Math.sign(a[1] - b[1]));
            const p = posOf(node, offset);
            const s = posOf(this.startContainer, this.startOffset);
            const e = posOf(this.endContainer, this.endOffset);
            if (cmp(p, s) < 0) return -1;
            if (cmp(p, e) > 0) return 1;
            return 0;
          },
        };
        return range;
      };

      const root = elNode("div", { "data-message-body": "b3" });
      const doc = {
        createTreeWalker(target) {
          const texts = walkText(target);
          let idx = 0;
          return { nextNode: () => (idx < texts.length ? texts[idx++] : null) };
        },
        createRange: () => makeRange(root),
      };
      root.ownerDocument = doc;

      const p = elNode("p");
      const proseText = textNode("Echo foxtrot", p);
      const cursorCaret = elNode("span", { "data-working-cursor-caret": "true", class: "ProseMirror-widget" });
      const cursorFlag = elNode("span", { "data-working-cursor-flag": "true" });
      cursorFlag.append(textNode("codex:3 · Thinking", cursorFlag));
      cursorCaret.append(cursorFlag);
      const foreignCard = elNode("div", { "data-pm-foreign-ui": "true" });
      foreignCard.append(textNode("Foreign widget text", foreignCard));
      const hiddenBadge = elNode("span", { "aria-hidden": "true" });
      hiddenBadge.append(textNode("Swipe", hiddenBadge));
      p.append(proseText, cursorCaret);
      root.append(hiddenBadge, p, foreignCard);
      return { root, p, proseText, cursorCaret, doc };
    };

    const { root, p, proseText, cursorCaret, doc } = createMockTree();
    const collected = collectRestingProseRuns(root);
    assert.equal(collected.text, "Echo foxtrot");
    assert.equal(collected.runs.length, 1);
    assert.equal(collected.runs[0].node, proseText);

    // Partial end selection "Ech" on block with active Agent working cursor must stop at offset 3.
    const endPt = restingMarkdownPoint(root, "Echo foxtrot", 3, "end");
    assert.deepEqual(endPt, { node: proseText, offset: 3 });

    const partialRanges = restingProseHighlightRanges(root, "Echo foxtrot", 0, 3);
    assert.deepEqual(partialRanges.map((r) => r.toString()), ["Ech"]);

    // Full block highlight must cover only prose and exclude working cursor + foreign UI.
    const fullRanges = restingProseHighlightRanges(root, "Echo foxtrot", 0, "Echo foxtrot".length);
    assert.deepEqual(fullRanges.map((r) => r.toString()), ["Echo foxtrot"]);

    // Live ProseMirror boundary range spanning prose + trailing widget clips strictly to prose.
    const fullBoundary = doc.createRange();
    fullBoundary.setStart(p, 0);
    fullBoundary.setEnd(p, p.children.length);
    assert.deepEqual(clipRangeToProseTextNodes(root, fullBoundary).map((r) => r.toString()), ["Echo foxtrot"]);

    const partialBoundary = doc.createRange();
    partialBoundary.setStart(proseText, 0);
    partialBoundary.setEnd(proseText, 3);
    assert.deepEqual(clipRangeToProseTextNodes(root, partialBoundary).map((r) => r.toString()), ["Ech"]);

    // Boundary ending inside the working cursor widget still clips cleanly to prose only.
    const cursorBoundary = doc.createRange();
    cursorBoundary.setStart(proseText, 5);
    cursorBoundary.setEnd(cursorCaret, 1);
    assert.deepEqual(clipRangeToProseTextNodes(root, cursorBoundary).map((r) => r.toString()), ["foxtrot"]);

    // Trailing space boundary at offset 5 ("Echo " | "foxtrot") with active working cursor preserves offset 5.
    const beforeSpace = doc.createRange();
    beforeSpace.setStart(root, 0);
    beforeSpace.setEnd(proseText, 5);
    const afterSpace = doc.createRange();
    afterSpace.setStart(proseText, 5);
    afterSpace.setEnd(root, root.children.length);
    const beforeProse = clipRangeToProseTextNodes(root, beforeSpace).map((r) => r.toString()).join("");
    const afterProse = clipRangeToProseTextNodes(root, afterSpace).map((r) => r.toString()).join("");
    assert.equal(beforeProse, "Echo ");
    assert.equal(afterProse, "foxtrot");
    assert.equal(resolveMarkdownCaretOffsetInSlice("Echo foxtrot", 0, "Echo foxtrot".length, beforeProse, afterProse), 5);
    assert.deepEqual(restingProseHighlightRanges(root, "Echo foxtrot", 0, 5).map((r) => r.toString()), ["Echo "]);
  } finally {
    globalThis.NodeFilter = prevNodeFilter;
  }
});
