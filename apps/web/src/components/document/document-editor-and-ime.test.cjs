"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();
const { patchGlobals } = require("../../lib/test-fixtures.cjs");

const { EditorState, TextSelection } = require("prosemirror-state");
const { yCursorPluginKey } = require("y-prosemirror");
const { Awareness } = require("y-protocols/awareness");
const Y = require("yjs");
const { markdownToPageDoc, pageDocBlockAt, pageDocBlocks, pageSchema } = require("@xmatrix/protocol/page-document");

const { attributedQuotePlugin } = require("./attributed-quote-dom.ts");
const { calloutMarkerPlugin } = require("./callout-dom.ts");
const {
  REMOTE_CHANGE_MS,
  buildSharedFormattingBindings,
  buildSharedYjsCursorPlugins,
  deleteAdjacentInlineAtom,
} = require("./document-editor-plugins.ts");
const {
  createDocumentImeGuard,
  dispatchDeferredImeMetas,
  flushViewDomObserver,
} = require("./document-ime-guard.ts");
const {
  activeTextblockSnapshot,
  isTextblockSummonLanded,
  planTextblockCompletionEdit,
} = require("./document-textblock-completion.ts");
const {
  FOREIGN_EDITOR_UI_ATTR,
  isElementOwnedByEditorRoot,
  isNodeInsideForeignEditorUi,
  isTargetOwnedByEditorDom,
  markForeignEditorUiRoot,
} = require("./editor-foreign-ui.ts");
const {
  editableMarkdownOf,
  markdownCursorOffsetsOf,
  textblockMayActivateCompletion,
} = require("../dashboard/live-block-editor-helpers.ts");
const {
  lookupLiveBlockEditorViewInside,
  registerLiveBlockEditorView,
} = require("../dashboard/live-block-view-registry.ts");
const { completeReference, findActiveReference } = require("../dashboard/reference-complete.ts");
const { isLocalHumanEditorSurfaceFocus } = require("../pages/local-human-cursor-layout.ts");
const { syntaxPlugin } = require("../pages/page-editor-syntax.ts");
const { pageMentions, referenceChips } = require("../pages/page-reference-chips.ts");

function fakeTransaction(metas = {}, docChanged = false) {
  return {
    docChanged,
    selectionSet: false,
    storedMarksSet: false,
    getMeta: (key) => (Object.prototype.hasOwnProperty.call(metas, key) ? metas[key] : undefined),
  };
}

function makeMockEl(tagName, attrs = {}, classes = []) {
  const attrMap = new Map(Object.entries(attrs));
  const classSet = new Set(classes);
  const el = {
    nodeType: 1,
    tagName,
    parentNode: null,
    children: [],
    firstChild: null,
    nextSibling: null,
    type: attrs.type ?? "",
    contentEditable: attrs.contenteditable ?? "inherit",
    isContentEditable: attrs.contenteditable === "true",
    getAttribute: (k) => (attrMap.has(k) ? attrMap.get(k) : null),
    setAttribute: (k, v) => { attrMap.set(k, String(v)); },
    hasAttribute: (k) => attrMap.has(k),
    classList: { contains: (c) => classSet.has(c) },
    matches: (sel) =>
      sel === ".ProseMirror[data-live-block-editor]" &&
      classSet.has("ProseMirror") &&
      attrMap.has("data-live-block-editor"),
    querySelectorAll(sel) {
      const results = [];
      const walk = (n) => {
        for (const c of n.children ?? []) {
          if (c.nodeType === 1) {
            if (c.matches(sel)) results.push(c);
            walk(c);
          }
        }
      };
      walk(el);
      return results;
    },
    contains(target) {
      for (let cur = target; cur; cur = cur.parentNode) if (cur === el) return true;
      return false;
    },
    append(child) {
      child.parentNode = el;
      const prev = el.children.at(-1);
      if (prev) prev.nextSibling = child;
      else el.firstChild = child;
      el.children.push(child);
      return child;
    },
  };
  return el;
}

test("document-ime-guard: composition deferral, Process/229 grace, voice dictation, and settleNow", async () => {
  const view = { isDestroyed: false, composing: false };
  const busyRef = { current: false };
  const flushed = [];
  let entered = 0;
  let bareCalled = 0;
  const bareViews = [];
  const guard = createDocumentImeGuard({
    getView: () => view,
    busyRef,
    settleMs: 12,
    onEnterComposition: () => { entered += 1; },
    onBareImeKey: () => { bareCalled += 1; },
    onBareImeKeySettled: (v) => { bareViews.push(v); },
    onSettled: (_v, metas) => { flushed.push(new Map(metas)); },
  });

  guard.domEvents.compositionstart();
  assert.equal(entered, 1);
  assert.equal(guard.deferTransaction(fakeTransaction({ cursorKey: { awarenessUpdated: true } }), view, ["cursorKey"]), true);
  assert.equal(guard.deferTransaction(fakeTransaction({ cursorKey: { awarenessUpdated: true } }, true), view, ["cursorKey"]), false);
  guard.domEvents.compositionend();
  assert.equal(guard.isBusy(), true);
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual([guard.isBusy(), busyRef.current], [false, false]);
  assert.deepEqual(flushed[0].get("cursorKey"), { awarenessUpdated: true });

  guard.handleKeyDown({ key: "Process", isComposing: false, keyCode: 229 });
  assert.equal(bareCalled, 1);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(bareViews[0], view);

  for (const inputType of ["insertText", "deleteContentBackward", "deleteContentForward", "insertLineBreak", "insertReplacementText"]) {
    guard.handleKeyDown({ key: "Process", isComposing: false, keyCode: 229 });
    assert.equal(guard.deferTransaction(fakeTransaction({ cursor: inputType }), view, ["cursor"]), true);
    guard.domEvents.beforeinput(view, { inputType, isComposing: false });
    assert.equal(guard.isBusy(), false);
  }
  guard.domEvents.compositionstart();
  guard.handleKeyDown({ key: "Process", keyCode: 229, isComposing: false });
  guard.domEvents.beforeinput(view, { inputType: "deleteContentBackward", isComposing: false });
  assert.equal(guard.isComposing(), true);
  guard.destroy();

  // Stuck view.composing dictation flush + settleNow + ordered deferred metas
  const counts = { forceFlushes: 0, flushes: 0 };
  const dispatched = [];
  const cView = {
    isDestroyed: false,
    composing: true,
    domObserver: { forceFlush: () => { counts.forceFlushes += 1; }, flush: () => { counts.flushes += 1; } },
    state: {
      get tr() {
        const metas = new Map();
        const tr = { metas, setMeta(k, v) { metas.set(k, v); return tr; } };
        return tr;
      },
    },
    dispatch: (tr) => dispatched.push(Array.from(tr.metas.entries())),
  };
  let resolveDictationSettle;
  const dictationSettled = new Promise((resolve) => { resolveDictationSettle = resolve; });
  const g2 = createDocumentImeGuard({
    getView: () => cView,
    settleMs: 10,
    onSettled: (v, metas) => {
      dispatchDeferredImeMetas(v, metas);
      resolveDictationSettle();
    },
  });
  g2.domEvents.compositionstart();
  g2.domEvents.input(cView, { inputType: "insertReplacementText", isComposing: false });
  await dictationSettled;
  assert.ok(!g2.isBusy(cView) && counts.forceFlushes >= 1 && counts.flushes >= 1);

  g2.domEvents.compositionstart();
  g2.deferTransaction(fakeTransaction({ dKey: { d: 1 }, cKey: { x: 1 } }), cView, ["dKey", "cKey"]);
  g2.deferTransaction(fakeTransaction({ dKey: { d: 2 } }), cView, ["dKey", "cKey"]);
  g2.settleNow(cView);
  assert.deepEqual(dispatched, [[["dKey", { d: 1 }], ["cKey", { x: 1 }]], [["dKey", { d: 2 }]]]);
  flushViewDomObserver(null);
  flushViewDomObserver({ isDestroyed: true, domObserver: { forceFlush() { throw new Error("destroyed"); } } });
  g2.destroy();

  // Dictation protection + releaseInputProtection + candidate phase
  const idleFlushes = [];
  let phase = "composing";
  const pView = { isDestroyed: false, composing: false, hasFocus: () => true };
  const g3 = createDocumentImeGuard({
    getView: () => pView,
    settleMs: 10,
    inputProtectMs: 20,
    dictationProtectMs: 50,
    getCandidatePhase: () => phase,
    onInputIdle: (_v, metas) => idleFlushes.push([...metas]),
  });
  assert.equal(g3.isComposing(), true);
  phase = "uncertain_candidate";
  assert.equal(g3.isBusy(), true);
  phase = "idle";
  assert.equal(g3.isBusy(), false);
  g3.domEvents.beforeinput(pView, { inputType: "insertFromDictation", isComposing: false });
  assert.equal(g3.isInputProtected(pView), true);
  g3.deferTransaction(fakeTransaction({ ov: 1 }), pView, ["ov"]);
  await new Promise((r) => setTimeout(r, 65));
  assert.deepEqual([g3.isInputProtected(pView), idleFlushes], [false, [[["ov", 1]]]]);
  g3.domEvents.beforeinput(pView, { inputType: "insertText", isComposing: false });
  g3.deferTransaction(fakeTransaction({ ov: 2 }), pView, ["ov"]);
  g3.releaseInputProtection(pView);
  assert.deepEqual(idleFlushes[1], [["ov", 2]]);
  g3.destroy();
});

test("editor-foreign-ui: ownership isolation, bubbling IME ignore, and LiveBlockEditor registry", () => {
  const outerDom = makeMockEl("DIV", { contenteditable: "true" }, ["ProseMirror"]);
  const ownP = outerDom.append(makeMockEl("P"));
  const ownCursor = ownP.append(makeMockEl("SPAN", { "data-client": "42", contenteditable: "false" }, ["ProseMirror-yjs-cursor"]));
  const commentSlot = markForeignEditorUiRoot(outerDom.append(makeMockEl("DIV", { "data-inline-comment-slot": "true" })));
  const commentArea = commentSlot.append(makeMockEl("TEXTAREA"));
  const progSurface = markForeignEditorUiRoot(outerDom.append(makeMockEl("DIV", { "data-testid": "page-program-open-cards" })));
  const programBtn = progSurface.append(makeMockEl("BUTTON"));
  const embedSlot = markForeignEditorUiRoot(outerDom.append(makeMockEl("DIV", { "data-flow-embed-slot-key": "s1" })));
  const memoryWrap = embedSlot.append(makeMockEl("DIV", { "data-memory-embed": "true" }));
  const innerEditor = memoryWrap.append(makeMockEl("DIV", { contenteditable: "true", "data-live-block-editor": "true" }, ["ProseMirror"]));
  const innerP = innerEditor.append(makeMockEl("P"));
  const innerCursor = innerP.append(makeMockEl("SPAN", { "data-client": "7", contenteditable: "false" }, ["ProseMirror-yjs-cursor"]));

  assert.equal(commentSlot.getAttribute(FOREIGN_EDITOR_UI_ATTR), "true");
  assert.deepEqual(
    [
      isTargetOwnedByEditorDom(outerDom, ownP),
      isTargetOwnedByEditorDom(outerDom, commentArea),
      isTargetOwnedByEditorDom(outerDom, innerP),
      isTargetOwnedByEditorDom(innerEditor, innerP),
    ],
    [true, false, false, true],
  );
  assert.deepEqual([isNodeInsideForeignEditorUi(outerDom, ownP), isNodeInsideForeignEditorUi(outerDom, commentArea)], [false, true]);
  assert.deepEqual(
    [
      isElementOwnedByEditorRoot(outerDom, ownCursor),
      isElementOwnedByEditorRoot(outerDom, innerCursor),
      isElementOwnedByEditorRoot(innerEditor, innerCursor),
    ],
    [true, false, true],
  );
  assert.deepEqual([isLocalHumanEditorSurfaceFocus(outerDom, outerDom), isLocalHumanEditorSurfaceFocus(outerDom, programBtn)], [true, false]);

  const fakeView = { dom: outerDom, isDestroyed: false, composing: false };
  const guard = createDocumentImeGuard({ getView: () => fakeView });
  guard.domEvents.input(fakeView, { isComposing: true, inputType: "insertCompositionText", target: commentArea });
  guard.domEvents.input(fakeView, { isComposing: true, inputType: "insertCompositionText", target: innerEditor });
  guard.domEvents.compositionstart(fakeView, { target: commentArea });
  assert.equal(guard.handleKeyDown({ key: "Process", isComposing: true, target: commentArea }), false);
  assert.equal(guard.isBusy(fakeView), false);
  guard.domEvents.compositionstart(fakeView, { target: outerDom });
  assert.equal(guard.isComposing(), true);
  guard.destroy();

  const rowEl = makeMockEl("DIV", { "data-timeline-row-id": "message:m1" });
  const rowEmbed = markForeignEditorUiRoot(rowEl.append(makeMockEl("DIV", { "data-flow-embed-slot-key": "e1" })));
  const wrap = rowEmbed.append(makeMockEl("DIV", { "data-memory-embed": "true" }));
  const innerPm = wrap.append(makeMockEl("DIV", { contenteditable: "true", "data-live-block-editor": "true" }, ["ProseMirror"]));
  const innerView = { dom: innerPm, isDestroyed: false };
  const unregInner = registerLiveBlockEditorView(innerPm, innerView);
  try {
    assert.deepEqual([lookupLiveBlockEditorViewInside(rowEl), lookupLiveBlockEditorViewInside(wrap)], [null, innerView]);
    const ownPm = rowEl.append(makeMockEl("DIV", { contenteditable: "true", "data-live-block-editor": "true" }, ["ProseMirror"]));
    const ownView = { dom: ownPm, isDestroyed: false };
    const unregOwn = registerLiveBlockEditorView(ownPm, ownView);
    try {
      assert.equal(lookupLiveBlockEditorViewInside(rowEl), ownView);
    } finally {
      unregOwn();
    }
  } finally {
    unregInner();
  }
});

test("document-editor-plugins, cursor-navigation-perf, and document-textblock-completion", () => {
  const bindings = buildSharedFormattingBindings({ "Mod-Enter": () => true });
  for (const key of ["Mod-b", "Mod-i", "Mod-e", "Mod-Shift-s", "Mod-Alt-1", "Shift-Mod-8", "Tab", "Mod-Enter"]) {
    assert.equal(typeof bindings[key], "function");
  }
  assert.equal(REMOTE_CHANGE_MS, 4000);

  const runDelete = (md, pos, back) => {
    const doc = markdownToPageDoc(md);
    const st = EditorState.create({ schema: pageSchema, doc, selection: TextSelection.create(doc, pos) });
    let tr = null;
    const handled = deleteAdjacentInlineAtom(back)(st, (t) => { tr = t; });
    return { handled, size: tr ? st.apply(tr).doc.child(0).content.size : null };
  };
  assert.deepEqual(runDelete("![clip.mp4](attachment:1)", 2, true), { handled: true, size: 0 });
  assert.deepEqual(runDelete("![clip.mp4](attachment:1)", 1, false), { handled: true, size: 0 });
  assert.deepEqual(runDelete("hello", 6, true), { handled: false, size: null });

  const findPos = (doc, needle) => {
    let found = 0;
    doc.descendants((n, pos) => {
      if (!found && n.isText && n.text.includes(needle)) found = pos + n.text.indexOf(needle);
    });
    return found;
  };
  const checkReuse = (plugin, md, plainNeedle, enterNeedle, steps = 6) => {
    const doc = markdownToPageDoc(md);
    let st = EditorState.create({ doc, schema: pageSchema, plugins: [plugin] });
    const start = findPos(doc, plainNeedle);
    st = st.apply(st.tr.setSelection(TextSelection.create(st.doc, start)));
    const base = plugin.props.decorations(st);
    for (let i = 1; i <= steps; i += 1) {
      st = st.apply(st.tr.setSelection(TextSelection.create(st.doc, start + i)));
      assert.equal(plugin.props.decorations(st), base);
    }
    st = st.apply(st.tr.setSelection(TextSelection.create(st.doc, findPos(doc, enterNeedle) + 1)));
    assert.notEqual(plugin.props.decorations(st), base);
  };
  checkReuse(calloutMarkerPlugin(), "Plain paragraph text.\n\n> [!NOTE]\n> Body.", "Plain paragraph", "[!NOTE]");
  checkReuse(attributedQuotePlugin(), "Intro paragraph words.\n\n> Quote.\n\n— [Spec](https://e.co)", "Intro paragraph", "Spec");
  checkReuse(syntaxPlugin(), "Plain text before **bold span words** after.", "Plain text", "bold span");

  let summonCalls = 0;
  const refPlugin = referenceChips(() => ({
    pageTitle: () => "Spec",
    channelName: () => "General",
    openPage: () => {},
    openChannel: () => {},
    mentions: pageMentions([], ["claude"]),
    summonAt: () => { summonCalls += 1; return null; },
  }));
  refPlugin.spec.view({ editable: true });
  checkReuse(refPlugin, "Start plain words then @claude and page:11111111-1111-1111-1111-111111111111.", "Start plain", "@claude");
  assert.equal(summonCalls, 1);

  // Shared Yjs cursor plugin perf + observeFloatingFlags: false
  const ydoc = new Y.Doc();
  const fragment = ydoc.getXmlFragment("document");
  const awareness = new Awareness(ydoc);
  awareness.setLocalStateField("user", { id: "u1", name: "Daniel", color: "#2563eb", kind: "user" });
  const cursorPlugin = buildSharedYjsCursorPlugins(fragment, awareness).find((p) => p.spec.key === yCursorPluginKey);
  let yState = EditorState.create({ doc: markdownToPageDoc("Hello world."), schema: pageSchema, plugins: [cursorPlugin] });
  const metas = [];
  const view = {
    isDestroyed: false,
    docView: {},
    state: yState,
    hasFocus: () => true,
    dom: { addEventListener() {}, removeEventListener() {} },
    dispatch(tr) { metas.push(tr.getMeta(yCursorPluginKey)); yState = yState.apply(tr); view.state = yState; },
  };
  const pv = cursorPlugin.spec.view(view);
  awareness.setLocalStateField("cursor", { anchor: { type: null, tname: "document" }, head: { type: null, tname: "document" } });
  assert.equal(metas.length, 0);
  awareness.emit("change", [{ added: [], updated: [ydoc.clientID + 42], removed: [] }, "remote"]);
  assert.deepEqual(metas, [{ awarenessUpdated: true }]);
  const decoBefore = yCursorPluginKey.getState(yState);
  assert.equal(yCursorPluginKey.getState(yState.apply(yState.tr.setSelection(TextSelection.create(yState.doc, 5)))), decoBefore);
  pv.destroy();

  let obsCreations = 0;
  const restoreObs = patchGlobals({
    window: { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) },
    ResizeObserver: class { constructor() { obsCreations += 1; } observe() {} disconnect() {} },
    MutationObserver: class { constructor() { obsCreations += 1; } observe() {} disconnect() {} },
  });
  try {
    const glide = buildSharedYjsCursorPlugins(fragment, awareness, { observeFloatingFlags: false }).at(-1);
    const gv = glide.spec.view({ dom: { closest: () => null, getElementsByClassName: () => [] } });
    assert.equal(obsCreations, 0);
    gv.destroy();
  } finally {
    restoreObs();
    awareness.destroy();
    ydoc.destroy();
  }

  // pageDocBlockAt binary search + textblockMayActivateCompletion + textblock completion
  const hDoc = markdownToPageDoc("Preamble\n\n# First\n\nBody 1\n\n## Second\n\nBody 2");
  const blocks = pageDocBlocks(hDoc);
  for (let pos = 0; pos <= hDoc.content.size; pos += 1) {
    let expected = "";
    for (const b of blocks) if (b.pos <= pos) expected = b.id;
    assert.equal(pageDocBlockAt(hDoc, pos), expected);
  }
  for (const [md, needle, ok] of [
    ["Plain https://xmatrix.sh/docs", "docs", false],
    ["Ask @cl", "@cl", true],
    ["See [[pag", "[[pag", true],
    ["/mod", "/mod", true],
    ["Line 1\n\n/not-first", "first", false],
  ]) {
    const d = markdownToPageDoc(md);
    const sel = TextSelection.create(d, findPos(d, needle) + needle.length);
    assert.equal(textblockMayActivateCompletion(EditorState.create({ doc: d, schema: pageSchema, selection: sel })), ok);
  }
  const tDoc = markdownToPageDoc("Intro.\n\n- one\n\n| A | B |\n| --- | --- |\n| 1 | 2 |");
  assert.ok(markdownCursorOffsetsOf(tDoc, 5, 5, 5).caretOffset >= 0);

  const p = (...nodes) => pageSchema.node("paragraph", null, nodes);
  const sDoc = pageSchema.node("doc", null, [
    p(pageSchema.text("first")),
    p(pageSchema.text("hello"), pageSchema.node("hard_break"), pageSchema.text("#", [pageSchema.marks.strong.create()])),
  ]);
  const snap = activeTextblockSnapshot(EditorState.create({ doc: sDoc, selection: TextSelection.create(sDoc, sDoc.content.size - 1) }));
  assert.deepEqual([snap?.text, snap?.isFirstTopLevelBlock], ["hello\n#", false]);
  const codeDoc = pageSchema.node("doc", null, [p(pageSchema.text("#", [pageSchema.marks.code.create()]))]);
  assert.equal(activeTextblockSnapshot(EditorState.create({ doc: codeDoc, selection: TextSelection.create(codeDoc, 2) })), null);

  const CH = "2493668a-86ef-5d07-6422-a5ecd9cbc2b3";
  const TOKEN = `channel:${CH}`;
  const targets = { pageTitle: () => null, channelName: (id) => (id === CH ? "核实" : null), openPage: () => {}, openChannel: () => {} };
  const applyPick = (d, pos, staleBase) => {
    const plugin = referenceChips(() => targets);
    let st = EditorState.create({ doc: d, schema: pageSchema, selection: TextSelection.create(d, pos ?? d.content.size - 1), plugins: [plugin] });
    const sp = activeTextblockSnapshot(st);
    const base = staleBase ?? sp.text;
    const active = findActiveReference(base, staleBase !== undefined ? base.length : sp.start);
    const next = completeReference(base, active, TOKEN);
    const nextCursor = next.cursor === next.end && /^[ \t]/u.test(next.value.slice(next.end)) ? next.end + 1 : next.cursor;
    const planned = planTextblockCompletionEdit({ snap: sp, nextBlockText: next.value, nextCursor, baseBlockText: base });
    assert.equal(planned.kind, "apply");
    const tr = st.tr.insertText(planned.insert, planned.pmFrom, planned.pmTo);
    if (planned.targetCaretPos !== null) tr.setSelection(TextSelection.near(tr.doc.resolve(planned.targetCaretPos)));
    st = st.apply(tr);
    return { markdown: editableMarkdownOf(st.doc), keys: plugin.props.decorations(st).find().map((x) => x.spec.key).filter(Boolean) };
  };
  const bulletDoc = pageSchema.node("doc", null, [
    pageSchema.node("bullet_list", { tight: true }, [pageSchema.node("list_item", null, [p(pageSchema.text("#"))])]),
  ]);
  const headingDoc = pageSchema.node("doc", null, [pageSchema.node("heading", { level: 2 }, [pageSchema.text("foo #")])]);
  for (const [d, pos, staleBase, expectedMd] of [
    [pageSchema.node("doc", null, [p(pageSchema.text("#"))]), undefined, undefined, `${TOKEN} `],
    [pageSchema.node("doc", null, [p(pageSchema.text("# 这"))]), 2, undefined, `${TOKEN} 这`],
    [bulletDoc, 4, undefined, `- ${TOKEN} `],
    [headingDoc, undefined, undefined, `## foo ${TOKEN} `],
    [pageSchema.node("doc", null, [p(pageSchema.text("新增前缀 #"))]), undefined, "#", `新增前缀 ${TOKEN} `],
  ]) {
    const res = applyPick(d, pos, staleBase);
    assert.deepEqual([res.markdown, res.keys], [expectedMd, [`reference:${TOKEN}:核实`]]);
  }
  const delDoc = pageSchema.node("doc", null, [p(pageSchema.text("纯正文"))]);
  assert.equal(
    planTextblockCompletionEdit({
      snap: activeTextblockSnapshot(EditorState.create({ doc: delDoc, selection: TextSelection.create(delDoc, 4) })),
      nextBlockText: "@agy ",
      baseBlockText: "@ag",
    }).kind,
    "rejected",
  );
  const twoPara = pageSchema.node("doc", null, [p(pageSchema.text("第一行 @codex ")), p(pageSchema.text("第二行 @codex "))]);
  const s1 = activeTextblockSnapshot(EditorState.create({ doc: twoPara, selection: TextSelection.create(twoPara, 12) }));
  const s2 = activeTextblockSnapshot(EditorState.create({ doc: twoPara, selection: TextSelection.create(twoPara, twoPara.content.size - 1) }));
  assert.equal(isTextblockSummonLanded(twoPara, "第一行 @codex", s1.blockStart, s1.text, { start: 4, end: 10 }), true);
  assert.equal(isTextblockSummonLanded(twoPara, "第一行 @codex", s2.blockStart, s2.text, { start: 4, end: 10 }), false);
});
