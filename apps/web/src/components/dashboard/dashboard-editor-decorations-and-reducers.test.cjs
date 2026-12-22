"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { flushMicrotasks } = require("./test-fixtures.cjs");
const { forAll, int, bool, pick } = require("./test-pbt.cjs");
const { installTypeScriptRequire } = require("./typescript-require.cjs");

installTypeScriptRequire();

const { QueryClient } = require("@tanstack/react-query");
const { EditorState } = require("prosemirror-state");
const { markdownToPageDoc, pageSchema } = require("@xmatrix/protocol/page-document");
const {
  applySemanticInsertWithLedger,
  createInitialIfcDocState,
  createInitialImeEnvelopeState,
  planPinnedCompletion,
  planStaleSafeCompletionPatch,
  reduceImeEnvelope,
  stepUnidirectionalKernel,
} = require("./tcb-editor-pure-reducers.ts");
const {
  COMMAND_EDITING_CLASS,
  buildMentionSpanDecorations,
  keyEvent,
} = require("./editor-mention-decorations.ts");
const {
  buildLiveBlockInvocationDecorations,
  flowInlineEmbedsKey,
  flowInlineEmbedsPlugin,
  liveBlockPictureRowDecorations,
} = require("./live-block-decorations.ts");
const {
  DEFAULT_INLINE_COMMENT_ALIGNMENT,
  EMPTY_READ_COMMENT_LAYOUT,
  areReadCommentLayoutsEqual,
  compareVisualLineBoxes,
  computeInlineCommentAlignment,
  escapeAttributeValue,
  findVisualLineEndOffsetInElement,
  mapsEqualAlignments,
  mapsEqualNumbers,
  measureAnchorLastVisualLine,
  measureElementContentBox,
  measureReadMessageCommentLayout,
  observeCommentBoxResize,
  observeCommentTableScroll,
  unionLastVisualLineBoxes,
} = require("./inline-comment-anchor-layout.ts");
const {
  extractCoEditInsertedRanges,
  isPendingHumanCoEdit,
  isSameHumanEditor,
  normalizeUserActorId,
  resolveCoEditBaselineBody,
} = require("./coedit-inline-trace.ts");
const {
  createRecentFlowEditSyncPool,
  prefetchVerifiedOpeningPageEdits,
  watchDepartedFlowEdits,
} = require("./departed-flow-edits.ts");
const { createHistoryBook } = require("./channel-history-book.ts");
const { rebuild } = require("./history-input-fixtures.cjs");
const { pageEditsQueryKey, pageEditsScopeKey } = require("./page-message-edits-hold.ts");
const { pageApi } = require("../../lib/pages/page-client.ts");
const { xmatrixQueryKeys } = require("../../lib/query/query-keys.ts");

function nextSiblingOf(node) {
  const list = node.parentElement?.children;
  const idx = list ? list.indexOf(node) : -1;
  return idx >= 0 ? list[idx + 1] ?? null : null;
}

class MockTextNode {
  constructor(data, parentElement, ownerDocument) {
    this.nodeType = 3;
    this.data = data;
    this.parentElement = parentElement ?? null;
    this.ownerDocument = ownerDocument ?? null;
  }
  get nextSibling() { return nextSiblingOf(this); }
  cloneNode() { return new MockTextNode(this.data, null, this.ownerDocument); }
}

class MockElement {
  constructor(tagName, attrs = {}) {
    this.nodeType = 1;
    this.tagName = tagName.toUpperCase();
    this._attrs = new Map(Object.entries(attrs));
    this._listeners = new Map();
    this.children = [];
    this.className = attrs.class ?? "";
    this.contentEditable = "inherit";
    this.dataset = {};
    this.style = {};
    this.parentElement = null;
    this.ownerDocument = null;
    this.classList = {
      add: (cls) => { this.className = `${this.className} ${cls}`.trim(); },
      contains: (cls) => this.className.split(/\s+/).includes(cls),
    };
  }
  get firstChild() { return this.children[0] ?? null; }
  get firstElementChild() { return this.children.find((c) => c.nodeType === 1) ?? null; }
  get nextSibling() { return nextSiblingOf(this); }
  get nextElementSibling() {
    const list = this.parentElement?.children ?? [];
    const idx = list.indexOf(this);
    return idx >= 0 ? list.slice(idx + 1).find((c) => c.nodeType === 1) ?? null : null;
  }
  setAttribute(k, v) {
    this._attrs.set(k, String(v));
    if (k === "class") this.className = String(v);
  }
  getAttribute(k) { return this._attrs.has(k) ? this._attrs.get(k) : null; }
  append(...nodes) { for (const n of nodes) this.appendChild(n); }
  replaceChildren(...nodes) {
    this.children.length = 0;
    this.append(...nodes);
  }
  appendChild(child) {
    const node = typeof child === "string"
      ? new MockTextNode(child, this, this.ownerDocument)
      : child;
    node.parentElement = this;
    node.ownerDocument = this.ownerDocument;
    this.children.push(node);
    return node;
  }
  remove() {
    const list = this.parentElement?.children;
    const idx = list ? list.indexOf(this) : -1;
    if (idx >= 0) list.splice(idx, 1);
    this.parentElement = null;
  }
  cloneNode(deep) {
    const copy = new MockElement(this.tagName, Object.fromEntries(this._attrs));
    Object.assign(copy, {
      className: this.className,
      dataset: { ...this.dataset },
      ownerDocument: this.ownerDocument,
      _rects: this._rects,
      _bbox: this._bbox,
    });
    if (deep) for (const ch of this.children) copy.appendChild(ch.cloneNode(true));
    return copy;
  }
  contains(target) {
    return target === this
      || this.children.some((c) => c === target || (c.nodeType === 1 && c.contains(target)));
  }
  matches(selector) {
    return selector.split(",").some((part) => {
      const s = part.trim();
      if (s.startsWith(".")) return this.classList.contains(s.slice(1));
      const attr = /^\[([a-z0-9-]+)=['"]?([^'"\]]+)['"]?\]$/i.exec(s);
      return attr
        ? this.getAttribute(attr[1]) === attr[2]
        : this.tagName.toLowerCase() === s.toLowerCase();
    });
  }
  querySelectorAll(selector) {
    const out = [];
    const directOnly = selector.startsWith(":scope");
    const clean = selector.replace(/^:scope\s*>\s*/, "");
    const tagAttr = /^([a-z0-9]+)\[([a-z0-9-]+)="([^"]+)"\]$/i.exec(clean);
    const walk = (node) => {
      for (const ch of node.children) {
        if (ch.nodeType !== 1) continue;
        const ok = tagAttr
          ? ch.tagName.toLowerCase() === tagAttr[1] && ch.getAttribute(tagAttr[2]) === tagAttr[3]
          : ch.matches(clean);
        if (ok) out.push(ch);
        if (!directOnly) walk(ch);
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  addEventListener(type, fn) {
    this._listeners.set(type, [...(this._listeners.get(type) ?? []), fn]);
  }
  removeEventListener(type, fn) {
    this._listeners.set(type, (this._listeners.get(type) ?? []).filter((f) => f !== fn));
  }
  dispatch(type, evt) { for (const fn of this._listeners.get(type) ?? []) fn(evt); }
  getClientRects() { return this._rects ?? []; }
  getBoundingClientRect() {
    return this._bbox ?? { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
  }
}

// ============================================================================
// 1. tcb-editor-pure-reducers.ts (unit + seeded PBT)
// ============================================================================

test("tcb-editor-pure-reducers covers IFC kernel, IME, stale-safe completion, and OT ledger", () => {
  let docState = createInitialIfcDocState();
  docState = stepUnidirectionalKernel(docState, {
    kind: "authored_op",
    opBodyHash: 42n,
    opCommitNow: false,
  }).next;
  assert.equal(docState.authoredBodyHash, 42n);
  docState = stepUnidirectionalKernel(docState, {
    kind: "verified_checkpoint",
    checkpointBodyHash: 42n,
    checkpointVersion: 2n,
    checkpointSettledCount: 1,
  }).next;
  docState = stepUnidirectionalKernel(docState, {
    kind: "history_warmup",
    pageBodyHash: 11n,
    pageVersion: 1n,
  }).next;
  docState = stepUnidirectionalKernel(docState, { kind: "persistence_ack", ackSeq: 5n }).next;
  const proj = stepUnidirectionalKernel(docState, {
    kind: "runtime_projection",
    chipTag: 3,
    branchFlag: true,
    candidateHash: 99n,
  }).next;
  assert.equal(proj.runtimeChipTag, 3);
  assert.equal(proj.imeCandidateHash, 99n);

  const evt = (kind, extra = {}) => ({
    kind,
    isTrusted: true,
    isComposing: false,
    data: null,
    targetFrom: 0,
    targetTo: 0,
    ...extra,
  });
  let ime = createInitialImeEnvelopeState();
  assert.equal(reduceImeEnvelope(ime, evt("rebase_anchor", { targetFrom: 4, targetTo: 4 })).next, ime);
  assert.deepEqual(
    reduceImeEnvelope(ime, evt("history_intent", { isTrusted: false, historyDirection: "undo" })).effects,
    [],
  );
  assert.deepEqual(
    reduceImeEnvelope(ime, evt("history_intent", { historyDirection: "redo" })).effects,
    [{ kind: "emit_history_intent", direction: "redo" }],
  );
  ime = reduceImeEnvelope(ime, evt("user_focus_leave_gesture")).next;
  ime = reduceImeEnvelope(
    ime,
    evt("composition_start", { isComposing: true, data: "", targetFrom: 2, targetTo: 2 }),
  ).next;
  ime = reduceImeEnvelope(ime, evt("rebase_anchor", { isComposing: true, targetFrom: 5, targetTo: 5 })).next;
  ime = reduceImeEnvelope(
    ime,
    evt("composition_update", { isComposing: true, data: "你好", targetFrom: 5, targetTo: 5 }),
  ).next;
  assert.equal(ime.candidateText, "你好");
  const commitOut = reduceImeEnvelope(ime, evt("composition_end", { data: "你好世界", targetFrom: 5, targetTo: 5 }));
  assert.equal(commitOut.effects[0]?.text, "你好世界");
  let ime2 = reduceImeEnvelope(
    createInitialImeEnvelopeState(),
    evt("composition_start", { isComposing: true, data: "" }),
  ).next;
  ime2 = reduceImeEnvelope(ime2, evt("composition_cancel")).next;
  const blurred = reduceImeEnvelope({ ...ime2, userFocusGesturePending: true }, evt("blur"));
  assert.equal(blurred.next.userFocusGesturePending, false);

  const deletedPin = planPinnedCompletion(
    { itemDeleted: true, startPos: 0, endPos: 4, firstItemMatches: true, expectedTriggerText: "@cod" },
    "@cod",
    "@codex",
  );
  assert.equal(deletedPin.allowed, false);
  assert.equal(planStaleSafeCompletionPatch("@codex", "@cod", "@codex").allowed, false);
  assert.equal(planStaleSafeCompletionPatch("hello ", "hello ", "hello @codex").nextText, "hello @codex");
  assert.equal(
    planStaleSafeCompletionPatch("hi @cod_tail world", "hi @cod_tail world", "hi @codex_tail world").nextText,
    "hi @codex_tail world",
  );
  assert.equal(planStaleSafeCompletionPatch("保留新写入 @cod", "@cod", "@codex").nextText, "保留新写入 @codex");
  assert.equal(planStaleSafeCompletionPatch("new text ", " ", " @codex").allowed, false);
  assert.equal(planStaleSafeCompletionPatch("@cod and @cod", "@cod", "@codex").allowed, false);
  assert.equal(planStaleSafeCompletionPatch("deleted", "@cod", "@codex").allowed, false);

  const baseOp = {
    opId: "op-1",
    clientSeq: 1,
    prevOpId: null,
    dependsOnOpId: null,
    basePos: 5,
    insertText: "!",
    leftCtx: "hello",
    rightCtx: " world",
    anchorItemLive: true,
  };
  const runOp = (overrides) => applySemanticInsertWithLedger({
    currentDoc: "hello world",
    currentVersion: 1,
    settled: [],
    op: baseOp,
    remoteDiffsSinceBase: [],
    hasCausalDiff: true,
    targetSpanOverlapped: false,
    undoOccurredLater: false,
    ...overrides,
  });
  const applied = runOp({});
  assert.equal(applied.status, "applied");
  assert.equal(applied.nextDoc, "hello! world");
  const rebased = runOp({
    currentDoc: "XXhello world",
    op: { ...baseOp, opId: "op-2" },
    remoteDiffsSinceBase: [{ pos: 0, text: "XX" }],
  });
  assert.equal(rebased.nextSettled[0].disposition, "rebased_and_applied");
  assert.equal(
    runOp({ currentDoc: applied.nextDoc, currentVersion: applied.nextVersion, settled: applied.nextSettled }).status,
    "idempotent_skip",
  );
  const dropped = runOp({
    settled: [{ opId: "op-d", disposition: "discarded_by_user", appliedVersion: 1 }],
    op: { ...baseOp, opId: "op-d" },
    undoOccurredLater: true,
  });
  assert.equal(dropped.status, "dropped_discarded");
  assert.equal(runOp({ op: { ...baseOp, opId: "op-3", prevOpId: "op-missing" } }).status, "blocked_fifo");
  const orphaned = runOp({
    settled: [{ opId: "op-dep", disposition: "discarded_by_user", appliedVersion: 1 }],
    op: { ...baseOp, opId: "op-4", dependsOnOpId: "op-dep" },
  });
  assert.equal(orphaned.status, "orphaned_pending");

  forAll(
    20261222,
    40,
    (rng) => ({
      prefix: pick(rng, ["", "新前缀 ", "alpha beta "]),
      suffix: pick(rng, ["", " tail", " 结束"]),
      dup: bool(rng, 0.35),
      trigger: pick(rng, ["@cl", "@cod", "@gem"]),
      replacement: pick(rng, ["@claude", "@codex", "@gemini"]),
      step: int(rng, 1, 3),
    }),
    ({ prefix, suffix, dup, trigger, replacement }) => {
      const current = dup ? `${prefix}${trigger} ${trigger}${suffix}` : `${prefix}${trigger}${suffix}`;
      const patch = planStaleSafeCompletionPatch(current, trigger, replacement);
      assert.equal(patch.allowed, !dup);
      assert.equal(patch.nextText, dup ? current : `${prefix}${replacement}${suffix}`);
    },
  );
});

// ============================================================================
// 2. editor-mention-decorations.ts & live-block-decorations.ts
// ============================================================================

test("editor-mention-decorations and live-block-decorations build widgets and plugins", () => {
  let prevented = false;
  const wrapped = keyEvent({
    key: "Enter",
    shiftKey: true,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    get defaultPrevented() { return prevented; },
    preventDefault() { prevented = true; },
  });
  assert.equal(wrapped.key, "Enter");
  wrapped.preventDefault();
  assert.equal(wrapped.defaultPrevented, true);
  assert.ok(COMMAND_EDITING_CLASS.includes("app-command-editing"));

  const prevDoc = globalThis.document;
  const prevHtmlEl = globalThis.HTMLElement;
  globalThis.HTMLElement = MockElement;
  const fakeDocObj = {
    createElement: (tag) => {
      const el = new MockElement(tag);
      el.ownerDocument = fakeDocObj;
      return el;
    },
  };
  globalThis.document = fakeDocObj;
  try {
    const text = "@alice @claude:1 @auto [[Doc]] /github list plain";
    const doc = markdownToPageDoc(text);
    const posOf = (offset) => 1 + offset;
    const mentionIndex = {
      tokens: ["alice", "claude:1"],
      byToken: new Map([
        [
          "alice",
          {
            subjectId: "user:alice",
            kind: "user",
            label: "Alice",
            face: { kind: "user", id: "user:alice", name: "Alice" },
          },
        ],
        [
          "claude:1",
          {
            subjectId: "agent:c1",
            kind: "agent",
            label: "claude:1",
            face: { kind: "agent", id: "c1", name: "claude" },
          },
        ],
      ]),
    };
    const mounted = [];
    const unmounted = [];
    const portals = {
      mount: (el, face) => mounted.push([el, face]),
      unmount: (el) => unmounted.push(el),
    };
    const refStart = text.indexOf("[[Doc]]");
    assert.equal(buildMentionSpanDecorations(doc, "", posOf, { mentionIndex }).find().length, 0);

    const set = buildMentionSpanDecorations(
      doc,
      text,
      posOf,
      {
        mentionIndex,
        currentUserIdentityId: "user:alice",
        busyInstances: [{ id: "c1", agentName: "claude", channelInstanceId: "1" }],
        references: [{ start: refStart, end: refStart + 7, text: "[[Doc]]" }],
      },
      [
        { start: text.indexOf("@auto"), end: text.indexOf("@auto") + 5 },
        { start: text.indexOf("/github list"), end: text.indexOf("/github list") + 12 },
        { start: text.indexOf("plain"), end: text.indexOf("plain") + 5 },
      ],
      [],
      portals,
    );
    for (const dec of set.find()) {
      if (dec.type && typeof dec.type.toDOM === "function") {
        dec.type.spec.destroy?.(dec.type.toDOM());
      }
    }
    assert.ok(mounted.length >= 3);
    assert.equal(unmounted.length, mounted.length);

    const staticSet = buildMentionSpanDecorations(doc, text, posOf, { mentionIndex }, [], [{ start: 0, end: 6 }]);
    for (const dec of staticSet.find()) {
      if (dec.type && typeof dec.type.toDOM === "function") dec.type.toDOM();
    }
    assert.ok(staticSet.find().length > 0);

    const linkMark = (href) => pageSchema.mark("link", { href });
    const embedDoc = pageSchema.node("doc", null, [
      pageSchema.node("paragraph", null, [
        pageSchema.text("GH", [linkMark("xmatrix:connector/github")]),
        pageSchema.text("Bad", [linkMark("xmatrix:connector/bad!")]),
        pageSchema.text("Spec", [linkMark("page:11111111-1111-4111-8111-111111111111#b1")]),
        pageSchema.text("Room", [linkMark("channel:22222222-2222-4222-8222-222222222222")]),
      ]),
    ]);
    const hostEl = new MockElement("div");
    const plugin = flowInlineEmbedsPlugin(() => ({
      items: { memoryEmbeds: [{ pageId: "11111111-1111-4111-8111-111111111111", blockId: "b1" }] },
      getSlotHost: (key) => (key ? hostEl : null),
    }));
    const state = EditorState.create({ schema: pageSchema, doc: embedDoc, plugins: [plugin] });
    const decs = plugin.props.decorations(state);
    assert.ok(decs.find().length >= 4);
    for (const dec of decs.find()) {
      if (dec.type && typeof dec.type.toDOM === "function") {
        assert.equal(dec.type.toDOM(), hostEl);
        assert.equal(dec.type.spec.stopEvent(), true);
      }
    }
    assert.equal(flowInlineEmbedsKey.getState(state.apply(state.tr)), decs);
    const metaState = state.apply(state.tr.setMeta(flowInlineEmbedsKey, true));
    assert.ok(flowInlineEmbedsKey.getState(metaState).find().length >= 4);

    const picPlugin = liveBlockPictureRowDecorations();
    const picDoc = pageSchema.node("doc", null, [
      pageSchema.node("paragraph", null, [
        pageSchema.node("image", { src: "attachment:att-1", alt: "p" }),
        pageSchema.node("hard_break"),
        pageSchema.text(" "),
      ]),
      pageSchema.node("paragraph", null, [pageSchema.text("prose")]),
    ]);
    const picState = EditorState.create({ schema: pageSchema, doc: picDoc, plugins: [picPlugin] });
    assert.equal(picPlugin.props.decorations(picState).find().length, 1);
    const editedPic = picState.apply(picState.tr.insertText("!", 1));
    assert.equal(picPlugin.props.decorations(editedPic).find().length, 0);

    assert.deepEqual(buildLiveBlockInvocationDecorations([], { mount: () => {}, unmount: () => {} }), []);
    const invMounted = [];
    const invUnmounted = [];
    const invDecs = buildLiveBlockInvocationDecorations(
      [
        { from: 1, to: 6, key: "inv-1", segment: { presentationRef: "launch.v1" } },
        { from: 8, to: 12, key: "inv-2", segment: { presentationRef: "launch.v1", boundOrdinal: 1 } },
      ],
      { mount: (el, key) => invMounted.push([el, key]), unmount: (el) => invUnmounted.push(el) },
    );
    for (const dec of invDecs) {
      if (dec.type && typeof dec.type.toDOM === "function") {
        const el = dec.type.toDOM();
        let mdPrev = false;
        el.dispatch("mousedown", { preventDefault: () => { mdPrev = true; } });
        assert.equal(mdPrev, true);
        assert.equal(dec.type.spec.stopEvent(), true);
        dec.type.spec.destroy(el);
      }
    }
    assert.equal(invMounted.length, 2);
    assert.equal(invUnmounted.length, 2);
    assert.ok(invMounted[0][0].className.includes("app-summon-fill"));
    assert.ok(!invMounted[1][0].className.includes("app-summon-fill"));
  } finally {
    globalThis.document = prevDoc;
    globalThis.HTMLElement = prevHtmlEl;
  }
});

// ============================================================================
// 3. inline-comment-anchor-layout.ts
// ============================================================================

test("inline-comment-anchor-layout covers boxes, observers, line breaks, split blocks, and tables", () => {
  const prevCss = globalThis.CSS;
  const prevRo = globalThis.ResizeObserver;
  const prevNode = globalThis.Node;
  globalThis.Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 };
  try {
    globalThis.CSS = undefined;
    assert.equal(escapeAttributeValue('a"b\\c'), 'a\\"b\\\\c');
    globalThis.CSS = { escape: (v) => `esc:${v}` };
    assert.equal(escapeAttributeValue("id"), "esc:id");

    const boxA = { left: 0, right: 50, top: 0, bottom: 20 };
    assert.equal(compareVisualLineBoxes(boxA, { left: 60, right: 90, top: 1, bottom: 20 }), 0);
    assert.equal(compareVisualLineBoxes(boxA, { left: 0, right: 50, top: 24, bottom: 44 }), 1);
    const al = computeInlineCommentAlignment({
      hasAnchor: true,
      anchorLeft: 40,
      anchorRight: 120,
      containerWidth: 500,
    });
    assert.equal(al.showPointer, true);
    assert.equal(unionLastVisualLineBoxes([]), null);
    assert.deepEqual(
      unionLastVisualLineBoxes([
        { left: 10, right: 40, top: 0, bottom: 20 },
        { left: 5, right: 30, top: 24, bottom: 44 },
        { left: 30, right: 80, top: 24, bottom: 44 },
      ]),
      { left: 5, right: 80, top: 24, bottom: 44 },
    );
    assert.equal(mapsEqualNumbers(new Map([["a", 1]]), new Map([["a", 2]])), false);
    assert.equal(
      mapsEqualAlignments(new Map([["a", al]]), new Map([["a", DEFAULT_INLINE_COMMENT_ALIGNMENT]])),
      false,
    );
    assert.equal(
      areReadCommentLayoutsEqual(EMPTY_READ_COMMENT_LAYOUT, { lineBreaks: new Map(), alignments: new Map() }),
      true,
    );

    const rafQueue = new Map();
    let rafId = 0;
    const fakeWin = {
      Element: MockElement,
      requestAnimationFrame: (cb) => (rafQueue.set(++rafId, cb), rafId),
      cancelAnimationFrame: (id) => rafQueue.delete(id),
      getComputedStyle: () => ({
        borderLeftWidth: "2px",
        paddingLeft: "8px",
        borderRightWidth: "2px",
        paddingRight: "8px",
        fontSize: "14px",
      }),
    };
    const root = new MockElement("div");
    root.ownerDocument = { defaultView: fakeWin };
    let scrollMeasures = 0;
    const stopScroll = observeCommentTableScroll(root, () => { scrollMeasures += 1; });
    const tableWrap = new MockElement("div", { class: "message-table-scroll" });
    root.dispatch("scroll", { target: tableWrap });
    root.dispatch("scroll", { target: tableWrap });
    assert.equal(rafQueue.size, 1);
    for (const cb of rafQueue.values()) cb();
    rafQueue.clear();
    assert.equal(scrollMeasures, 1);
    root.dispatch("scroll", { target: tableWrap });
    stopScroll();
    assert.equal(rafQueue.size, 0);

    let roCb;
    let disconnected = false;
    globalThis.ResizeObserver = class {
      constructor(cb) { roCb = cb; }
      observe() {}
      disconnect() { disconnected = true; }
    };
    let resizes = 0;
    const boxEl = new MockElement("div");
    boxEl._bbox = { left: 10, right: 310, top: 0, bottom: 40, width: 300, height: 40 };
    boxEl.ownerDocument = { defaultView: fakeWin };
    assert.deepEqual(measureElementContentBox(boxEl), { left: 20, width: 280 });
    const stopRo = observeCommentBoxResize(boxEl, () => { resizes += 1; });
    roCb([{ contentRect: { width: 301 } }]);
    roCb([{ contentRect: { width: 320 } }]);
    assert.equal(resizes, 1);
    stopRo();
    assert.equal(disconnected, true);

    globalThis.CSS = undefined;
    const fakeDoc = {
      defaultView: fakeWin,
      createElement: (tag) => {
        const el = new MockElement(tag);
        el.ownerDocument = fakeDoc;
        el._bbox = { left: 10, right: 410, top: 0, bottom: 40, width: 400, height: 40 };
        return el;
      },
      createRange: () => {
        let node;
        let start = 0;
        const rect = () => {
          const line2 = node.data.slice(start, start + 1) === "B" || start >= 6;
          return {
            left: 10 + start * 8,
            right: 18 + start * 8,
            top: line2 ? 24 : 0,
            bottom: line2 ? 44 : 20,
            width: 8,
            height: 20,
          };
        };
        return {
          setStart(n, s) { node = n; start = s; },
          setEnd() {},
          getClientRects: () => [rect()],
          getBoundingClientRect: () => rect(),
        };
      },
    };
    const msgRoot = fakeDoc.createElement("div");
    const p1 = fakeDoc.createElement("p");
    p1.dataset.commentSplitGroup = "g1";
    p1.setAttribute("data-comment-split-group", "g1");
    const spanA = fakeDoc.createElement("span");
    spanA.setAttribute("data-comment-id", "c1");
    spanA._rects = [{ left: 20, right: 60, top: 0, bottom: 20, width: 40, height: 20 }];
    spanA.appendChild("AAAAA");
    const atomicChip = fakeDoc.createElement("span");
    atomicChip.setAttribute("data-hast-len", "3");
    atomicChip._rects = [{ left: 65, right: 95, top: 24, bottom: 44, width: 30, height: 20 }];
    const slotWidget = fakeDoc.createElement("div");
    slotWidget.setAttribute("data-inline-comment-slot", "true");
    p1.append(spanA, atomicChip, slotWidget);
    const p2 = fakeDoc.createElement("p");
    p2.dataset.commentSplitGroup = "g1";
    p2.setAttribute("data-comment-split-group", "g1");
    p2.appendChild(" BBBBB");

    const h2 = fakeDoc.createElement("h2");
    const h2Span = fakeDoc.createElement("span");
    h2Span.setAttribute("data-comment-id", "c-h2");
    h2Span._rects = [{ left: 20, right: 80, top: 0, bottom: 20, width: 60, height: 20 }];
    h2.appendChild(h2Span);

    const tableScroll = fakeDoc.createElement("div");
    tableScroll.className = "message-table-scroll";
    const tableEl = fakeDoc.createElement("table");
    const sticky = fakeDoc.createElement("div");
    sticky.setAttribute("data-table-comment-sticky", "true");
    const tableSpan = fakeDoc.createElement("span");
    tableSpan.setAttribute("data-comment-id", "c-tbl");
    tableSpan._bbox = { left: 30, right: 90, top: 0, bottom: 20, width: 60, height: 20 };
    tableEl.append(sticky, tableSpan);
    tableScroll.appendChild(tableEl);

    const orphanSpan = fakeDoc.createElement("span");
    orphanSpan.setAttribute("data-comment-id", "c-orphan");
    orphanSpan._rects = [{ left: 15, right: 55, top: 0, bottom: 20, width: 40, height: 20 }];
    msgRoot.append(p1, p2, h2, tableScroll, orphanSpan);

    assert.equal(measureAnchorLastVisualLine([tableSpan])?.left, 30);
    assert.equal(findVisualLineEndOffsetInElement(p1, [spanA], spanA._rects[0])?.totalLength, 8);
    const layout = measureReadMessageCommentLayout(msgRoot, ["c1", "c-h2", "c-tbl", "c-orphan", "c-missing"]);
    assert.equal(layout.lineBreaks.has("c1"), true);
    assert.equal(layout.alignments.get("c-h2")?.showPointer, true);
    assert.equal(layout.alignments.get("c-tbl")?.showPointer, true);
    assert.equal(layout.alignments.get("c-orphan")?.showPointer, true);
    assert.deepEqual(layout.alignments.get("c-missing"), DEFAULT_INLINE_COMMENT_ALIGNMENT);
    assert.ok(sticky.style.width.endsWith("px"));
  } finally {
    globalThis.CSS = prevCss;
    globalThis.ResizeObserver = prevRo;
    globalThis.Node = prevNode;
  }
});

// ============================================================================
// 4. coedit-inline-trace.ts & departed-flow-edits.ts
// ============================================================================

test("coedit-inline-trace covers identity checks, LCS diff, and baseline walking", () => {
  assert.equal(normalizeUserActorId(" user:u1 "), "u1");
  assert.equal(normalizeUserActorId(undefined), "");
  assert.equal(isSameHumanEditor({ kind: "user", userId: "user:u1" }, { kind: "user", identityId: "u1" }), true);
  assert.equal(isSameHumanEditor({ kind: "user", label: "Alice" }, { kind: "user", label: " alice " }), true);
  assert.equal(isSameHumanEditor({ kind: "agent", userId: "u1" }, { kind: "user", userId: "u1" }), false);

  const editMeta = (extra) => ({ editedAt: "t", ...extra });
  const u1 = { kind: "user", userId: "u1" };
  const u2 = { kind: "user", userId: "u2" };
  assert.equal(isPendingHumanCoEdit(editMeta({ senderKind: "agent", editedBy: u1 })), true);
  assert.equal(isPendingHumanCoEdit(editMeta({ senderKind: "user", senderId: "user:u1", editedBy: u2 })), true);
  assert.equal(isPendingHumanCoEdit(editMeta({ senderKind: "user", senderId: "user:u1", editedBy: u1 })), false);
  assert.equal(
    isPendingHumanCoEdit(editMeta({ senderKind: "user", author: "Alice", editedBy: { kind: "user", label: "Bob" } })),
    true,
  );
  assert.equal(isPendingHumanCoEdit(editMeta({ senderKind: "system", editedBy: u1 })), false);

  assert.deepEqual(extractCoEditInsertedRanges("", "abc"), []);
  assert.deepEqual(extractCoEditInsertedRanges("same", "same"), []);
  assert.deepEqual(extractCoEditInsertedRanges("abc def", "abc"), []);
  assert.equal(extractCoEditInsertedRanges("Hello world", "Hello brave world").length, 1);
  assert.deepEqual(extractCoEditInsertedRanges("a\nb", "a\n\nb"), []);
  assert.deepEqual(extractCoEditInsertedRanges("a\nb\nc", "a\nc"), []);

  const multiPrev = "Alpha\nBeta cat\nGamma\nDelta";
  const multiCurr = "Alpha\nBeta dog\nExtra row\nGamma\nDelta";
  const spans = extractCoEditInsertedRanges(multiPrev, multiCurr);
  assert.equal(spans.length, 2);
  assert.equal(multiCurr.slice(spans[0].start, spans[0].end), "dog");
  assert.equal(multiCurr.slice(spans[1].start, spans[1].end), "Extra row");

  const bigPrev = Array.from({ length: 405 }, (_, i) => `p${i}`).join("\n");
  const bigCurr = Array.from({ length: 405 }, (_, i) => `c${i}`).join("\n");
  assert.equal(extractCoEditInsertedRanges(bigPrev, bigCurr).length, 1);

  const editor = { kind: "user", userId: "u1", label: "Alice" };
  const rev = (revision, kind, basedOnRevision, authors, body) => ({
    revision,
    kind,
    basedOnRevision,
    authors,
    body,
    createdAt: "t",
    updatedAt: "t",
  });
  const revisions = [
    rev(1, "create", null, [{ kind: "agent", id: "a1" }], "Orig"),
    rev(2, "edit", null, [{ kind: "user", id: "u1" }], "S1"),
    rev(3, "edit", 2, [{ kind: "user", id: "u1" }], "S2"),
  ];
  assert.equal(resolveCoEditBaselineBody({ revisions }, "S2", editor), "Orig");
  assert.equal(resolveCoEditBaselineBody({ revisions: [] }, "x", editor), null);
  const loopRevs = [rev(1, "edit", 1, [{ kind: "user", id: "u1" }], "L")];
  assert.equal(resolveCoEditBaselineBody({ revisions: loopRevs }, "L", editor), null);
});

test("departed-flow-edits prefetches verified edits, refreshes on push, and manages LRU pool", async () => {
  const prevFetch = globalThis.fetch;
  const origTrail = pageApi.conversationCursorTrail;
  const origRead = pageApi.read;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const book = createHistoryBook({ maxMessages: 50, maxChannels: 10, maxAgeMs: 60_000 });
  const userId = "u1";
  const spaceId = "sp-1";
  const synced = [];
  const trailCalls = [];

  pageApi.conversationCursorTrail = async (cid) => (trailCalls.push(cid), { entries: [] });
  pageApi.read = async (_sp, pid, _tok, rev) => ({
    page: { pageId: pid, headRevision: rev ?? 2, body: "snap" },
  });
  let serverRev = 3;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        contentAuthority: { protocolVersion: 1, contentRevision: serverRev },
        edits: [{ messageId: "ch1-m1", pageId: "p-1", revisions: [2], fromRevision: 1, toRevision: 2 }],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );

  try {
    prefetchVerifiedOpeningPageEdits({
      client: qc,
      userId,
      spaceId,
      channelId: "ch1",
      revision: 3,
      ids: ["ch1-m1"],
      token: "tok",
      onSynced: (c) => synced.push(c),
    });
    await flushMicrotasks(25);
    assert.deepEqual(synced, ["ch1"]);
    assert.equal(qc.getQueryData(pageEditsScopeKey(userId, "ch1"))?.revision, 3);

    serverRev = 2;
    prefetchVerifiedOpeningPageEdits({
      client: qc,
      userId,
      channelId: "ch-lag",
      revision: 5,
      ids: ["m-lag"],
      token: "tok",
    });
    await flushMicrotasks(25);
    assert.equal(qc.getQueryState(pageEditsQueryKey(userId, "ch-lag", 5, ["m-lag"]))?.status, "error");

    serverRev = 4;
    const seed = (cid, rev, body = "hi") => {
      rebuild(
        book,
        cid,
        [
          {
            messageId: `${cid}-m1`,
            channelId: cid,
            sequence: 1,
            body,
            from: { kind: "agent", label: "bot" },
            sentAt: "2026-12-05T00:00:00Z",
          },
        ],
        false,
        { contentRevision: rev, historyHeadSequence: 1 },
      );
    };
    for (const cid of ["ch-a", "ch-b", "ch-c"]) {
      seed(cid, 3);
      qc.setQueryData(pageEditsQueryKey(userId, cid, 3, [`${cid}-m1`]), { contentRevision: 3, edits: [] });
    }
    const trailKeyA = xmatrixQueryKeys.domain({ userId }, "conversation-memory-cursor-trail", ["ch-a"]);
    qc.setQueryData(trailKeyA, { entries: [] });

    const pool = createRecentFlowEditSyncPool({
      book,
      client: qc,
      userId,
      token: () => "tok",
      maxFlows: 2,
      onSynced: (c) => synced.push(c),
    });
    pool.onChannelChange("ch-a", "ch-b", () => spaceId);
    assert.equal(pool.has("ch-a"), true);

    qc.removeQueries({ queryKey: trailKeyA, exact: true });
    seed("ch-a", 4, "updated");
    await flushMicrotasks(200);
    assert.ok(trailCalls.includes("ch-a"));
    assert.ok(synced.includes("ch-a"));

    pool.onChannelChange("ch-b", "ch-c", () => spaceId);
    pool.onChannelChange("ch-c", "ch-d", () => spaceId);
    assert.equal(pool.size(), 2);
    assert.equal(pool.has("ch-a"), false);
    assert.equal(watchDepartedFlowEdits(book, qc, userId, "ch-unknown", () => "tok"), undefined);
    pool.dispose();
    assert.equal(pool.size(), 0);
  } finally {
    globalThis.fetch = prevFetch;
    pageApi.conversationCursorTrail = origTrail;
    pageApi.read = origRead;
    qc.clear();
  }
});
