const test = require("node:test");
const assert = require("node:assert/strict");

require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { createDocumentImeGuard, dispatchDeferredImeMetas, flushViewDomObserver } = require("./document-ime-guard.ts");

function fakeTransaction(metas = {}, docChanged = false, selectionSet = false) {
  return {
    docChanged,
    selectionSet,
    storedMarksSet: false,
    getMeta(key) {
      return Object.prototype.hasOwnProperty.call(metas, key) ? metas[key] : undefined;
    },
  };
}

test("createDocumentImeGuard defers decoration-only metas during composition and flushes once settled", async () => {
  const view = { isDestroyed: false, composing: false };
  const busyRef = { current: false };
  const flushed = [];
  let entered = 0;

  const guard = createDocumentImeGuard({
    getView: () => view,
    busyRef,
    settleMs: 15,
    onEnterComposition: () => { entered += 1; },
    onSettled: (_view, metas) => { flushed.push(new Map(metas)); },
  });

  assert.equal(guard.isBusy(), false);
  guard.domEvents.compositionstart();
  assert.equal(entered, 1);
  assert.equal(guard.isBusy(), true);
  assert.equal(busyRef.current, true);

  const deferred = guard.deferTransaction(
    fakeTransaction({ cursorKey: { awarenessUpdated: true } }),
    view,
    ["cursorKey", "refsKey"],
  );
  assert.equal(deferred, true);

  // Document edits are never deferred even while composing.
  const docEditDeferred = guard.deferTransaction(
    fakeTransaction({ cursorKey: { awarenessUpdated: true } }, true),
    view,
    ["cursorKey"],
  );
  assert.equal(docEditDeferred, false);

  guard.domEvents.compositionend();
  assert.equal(guard.isBusy(), true, "remains busy during settle grace window");

  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(guard.isBusy(), false);
  assert.equal(busyRef.current, false);
  assert.equal(flushed.length, 1);
  assert.deepEqual(flushed[0].get("cursorKey"), { awarenessUpdated: true });

  guard.destroy();
});

test("createDocumentImeGuard handles bare Process keydown with grace timer and cleans up on destroy", async () => {
  const view = { isDestroyed: false, composing: false };
  const busyRef = { current: false };
  let bareCalled = 0;
  let bareSettled = 0;

  const guard = createDocumentImeGuard({
    getView: () => view,
    busyRef,
    settleMs: 15,
    onBareImeKey: () => { bareCalled += 1; },
    onBareImeKeySettled: () => { bareSettled += 1; },
  });

  const handled = guard.handleKeyDown({ key: "Process", isComposing: false, keyCode: 229 });
  assert.equal(handled, true);
  assert.equal(bareCalled, 1);
  assert.equal(guard.isBusy(), true);
  assert.equal(busyRef.current, true);

  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(guard.isBusy(), false);
  assert.equal(bareSettled, 1);

  // Start another grace timer and destroy immediately; callback must not fire.
  guard.handleKeyDown({ key: "Process", isComposing: false, keyCode: 229 });
  guard.destroy();
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(bareSettled, 1);
  assert.equal(busyRef.current, false);
});

test("createDocumentImeGuard clears bare Process key grace immediately on direct non-composing insertText and passes view on timer settle", async () => {
  const view = { isDestroyed: false, composing: false };
  const busyRef = { current: false };
  const settledViews = [];

  const guard = createDocumentImeGuard({
    getView: () => view,
    busyRef,
    settleMs: 25,
    onBareImeKeySettled: (activeView) => { settledViews.push(activeView); },
  });

  // Chinese IME Shift+2 emits bare Process/229 followed immediately by plain insertText "@".
  assert.equal(guard.handleKeyDown({ key: "Process", isComposing: false, keyCode: 229 }), true);
  assert.equal(guard.isBusy(), true);

  guard.domEvents.beforeinput(view, { inputType: "insertText", isComposing: false });
  assert.equal(guard.isBusy(), false, "direct non-composing insertText clears speculative grace immediately");
  assert.equal(busyRef.current, false);

  // Without a beforeinput event, the timer fallback still delivers the live view to onBareImeKeySettled.
  guard.handleKeyDown({ key: "Process", isComposing: false, keyCode: 229 });
  assert.equal(guard.isBusy(), true);
  await new Promise((resolve) => setTimeout(resolve, 45));
  assert.equal(guard.isBusy(), false);
  assert.equal(settledViews.length, 1);
  assert.equal(settledViews[0], view);

  guard.destroy();
});

test("Android Backspace releases a Process key before key bindings run but preserves active composition", () => {
  const view = { isDestroyed: false, composing: false };
  const guard = createDocumentImeGuard({ getView: () => view });
  const event = { inputType: "deleteContentBackward", isComposing: false };
  guard.handleKeyDown({ key: "Process", keyCode: 229, isComposing: false });
  guard.domEvents.beforeinput(view, event);
  assert.equal(guard.isBusy(), false);
  guard.domEvents.compositionstart();
  guard.handleKeyDown({ key: "Process", keyCode: 229, isComposing: false });
  guard.domEvents.beforeinput(view, event);
  assert.equal(guard.isComposing(), true);
  guard.destroy();
});

test("createDocumentImeGuard defers composition settle until an overlapping bare Process key grace finishes", async () => {
  const view = { isDestroyed: false, composing: false };
  const busyRef = { current: false };
  const settledStates = [];

  const guard = createDocumentImeGuard({
    getView: () => view,
    busyRef,
    settleMs: 20,
    onSettled: (activeView, metas) => {
      settledStates.push({ busy: guard.isBusy(activeView), size: metas.length });
    },
  });

  guard.domEvents.compositionstart();
  guard.deferTransaction(fakeTransaction({ cursorKey: { awarenessUpdated: true } }), view, ["cursorKey"]);
  guard.domEvents.compositionend();

  // Mid-settle, user presses `@` under CJK IME (bare Process keydown extending the grace window).
  await new Promise((resolve) => setTimeout(resolve, 10));
  guard.handleKeyDown({ key: "Process", isComposing: false, keyCode: 229 });

  // Original settle timer expires around t=20ms while bare key grace is still active until t=30ms.
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(settledStates.length, 0, "must not fire onSettled while keyGraceTimer still keeps isBusy() true");

  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(settledStates.length, 1);
  assert.deepEqual(settledStates[0], { busy: false, size: 1 });

  guard.destroy();
});

function createFlushingComposingView() {
  const counts = { forceFlushes: 0, flushes: 0 };
  const view = {
    isDestroyed: false,
    composing: true,
    domObserver: {
      forceFlush() { counts.forceFlushes += 1; },
      flush() { counts.flushes += 1; },
    },
  };
  return { view, counts };
}

test("createDocumentImeGuard settles voice-dictation non-composing input even when view.composing lags or omits compositionend", async () => {
  const { view, counts } = createFlushingComposingView();
  const busyRef = { current: false };
  const settledBusyStates = [];
  const guard = createDocumentImeGuard({
    getView: () => view,
    busyRef,
    settleMs: 10,
    onSettled: (activeView) => {
      settledBusyStates.push(guard.isBusy(activeView));
    },
  });

  // Voice dictation enters composition, then delivers finalized non-composing text without
  // firing compositionend while ProseMirror's view.composing remains stuck true.
  guard.domEvents.compositionstart();
  assert.equal(guard.isBusy(view), true);
  guard.domEvents.input(view, { inputType: "insertReplacementText", isComposing: false });

  await new Promise((resolve) => setTimeout(resolve, 90));
  assert.deepEqual(settledBusyStates, [false], "must settle and report non-busy after retry ceiling");
  assert.equal(guard.isBusy(view), false);
  assert.equal(busyRef.current, false);
  assert.ok(counts.forceFlushes >= 1 && counts.flushes >= 1, "must flush DOMObserver before settling stale composition");

  // Starting a fresh composition clears the stale override cleanly; destroy releases busy lock immediately.
  guard.domEvents.compositionstart();
  assert.equal(guard.isBusy(view), true);
  guard.destroy();
  assert.equal(guard.isBusy(view), false);
});

test("createDocumentImeGuard.settleNow synchronously flushes DOMObserver and releases stuck composition on blur", () => {
  const { view, counts } = createFlushingComposingView();
  const busyRef = { current: false };
  const settled = [];
  const guard = createDocumentImeGuard({
    getView: () => view,
    busyRef,
    settleMs: 50,
    onSettled: (activeView, metas) => {
      settled.push([guard.isBusy(activeView), metas.length]);
    },
  });

  guard.domEvents.compositionstart();
  guard.deferTransaction(fakeTransaction({ cursorKey: { x: 1 } }), view, ["cursorKey"]);
  guard.settleNow(view);

  assert.deepEqual(counts, { forceFlushes: 1, flushes: 1 });
  assert.equal(guard.isBusy(view), false);
  assert.equal(busyRef.current, false);
  assert.deepEqual(settled, [[false, 1]]);

  flushViewDomObserver(null);
  flushViewDomObserver({ isDestroyed: true, domObserver: { forceFlush() { throw new Error("should not flush destroyed"); } } });
  guard.destroy();
});

test("dispatchDeferredImeMetas preserves distinct payloads for the same PluginKey in arrival order without clobbering", () => {
  const dispatched = [];
  const view = {
    isDestroyed: false,
    state: {
      get tr() {
        const metas = new Map();
        const tr = {
          metas,
          setMeta(key, value) {
            metas.set(key, value);
            return tr;
          },
        };
        return tr;
      },
    },
    dispatch(tr) {
      dispatched.push(Array.from(tr.metas.entries()));
    },
  };
  const guard = createDocumentImeGuard({
    getView: () => view,
    settleMs: 10,
    onSettled: (activeView, metas) => dispatchDeferredImeMetas(activeView, metas),
  });

  guard.domEvents.compositionstart();
  guard.deferTransaction(fakeTransaction({ discussionsKey: { discussions: ["d1"] }, cursorKey: { x: 1 } }), view, ["discussionsKey", "cursorKey"]);
  guard.deferTransaction(fakeTransaction({ discussionsKey: { focused: "d1", read: true } }), view, ["discussionsKey", "cursorKey"]);
  guard.settleNow(view);

  assert.deepEqual(dispatched, [
    [["discussionsKey", { discussions: ["d1"] }], ["cursorKey", { x: 1 }]],
    [["discussionsKey", { focused: "d1", read: true }]],
  ]);
  guard.destroy();
});

test("direct mobile edits resolve 229 and drain queued decorations even when a binding consumes beforeinput", async () => {
  const view = { composing: false, isDestroyed: false };
  const flushed = [];
  const guard = createDocumentImeGuard({ getView: () => view, onSettled: (_, entries) => flushed.push(...entries) });
  for (const inputType of ["deleteContentForward", "deleteWordBackward", "deleteSoftLineBackward",
    "deleteHardLineForward", "insertLineBreak", "insertParagraph", "insertReplacementText"]) {
    guard.handleKeyDown({ key: "Process", keyCode: 229 });
    assert.equal(guard.deferTransaction(fakeTransaction({ cursor: inputType }), view, ["cursor"]), true);
    guard.domEvents.beforeinput(view, { inputType });
    assert.equal(guard.isBusy(), false, inputType);
    await Promise.resolve();
    assert.deepEqual(flushed.splice(0), [["cursor", inputType]]);
  }
  guard.destroy();
});

test("createDocumentImeGuard protects focused active typing and mobile voice dictation, defers remote decorations, and flushes on idle or blur", async () => {
  let focused = true;
  const view = {
    isDestroyed: false,
    composing: false,
    hasFocus: () => focused,
  };
  const idleFlushes = [];
  const guard = createDocumentImeGuard({
    getView: () => view,
    settleMs: 10,
    inputProtectMs: 25,
    dictationProtectMs: 60,
    onInputIdle: (activeView, metas) => {
      idleFlushes.push({ view: activeView, metas: [...metas] });
    },
  });

  // Non-composing iOS/mobile voice dictation arms the longer dictation protection window.
  assert.equal(guard.isInputProtected(view), false);
  guard.domEvents.beforeinput(view, { inputType: "insertFromDictation", isComposing: false });
  assert.equal(guard.isBusy(view), false, "non-composing dictation does not lock composing isBusy");
  assert.equal(guard.isInputProtected(view), true, "dictation must arm active input protection");

  // Remote AI cursor / overlay decoration transactions defer during dictation protection.
  const deferred = guard.deferTransaction(
    fakeTransaction({ overlayKey: { cursor: "ai" }, taskPlanKey: { active: true } }),
    view,
    ["overlayKey", "taskPlanKey"],
  );
  assert.equal(deferred, true);

  // Mid-dictation follow-up word extends the protection window without flushing early.
  await new Promise((resolve) => setTimeout(resolve, 35));
  assert.equal(guard.isInputProtected(view), true, "dictation window must stay open past short pause");
  guard.domEvents.input(view, { inputType: "insertReplacementText", isComposing: false });
  assert.equal(idleFlushes.length, 0);

  // After dictation pauses past dictationProtectMs, onInputIdle flushes deferred metas.
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(guard.isInputProtected(view), false);
  assert.equal(idleFlushes.length, 1);
  assert.equal(idleFlushes[0].view, view);
  assert.deepEqual(idleFlushes[0].metas, [
    ["overlayKey", { cursor: "ai" }],
    ["taskPlanKey", { active: true }],
  ]);

  // Blur / releaseInputProtection immediately ends protection and flushes buffered work.
  guard.domEvents.beforeinput(view, { inputType: "insertText", isComposing: false });
  assert.equal(guard.isInputProtected(view), true);
  assert.equal(guard.deferTransaction(fakeTransaction({ overlayKey: { cursor: "ai2" } }), view, ["overlayKey"]), true);
  focused = false;
  guard.releaseInputProtection(view);
  assert.equal(guard.isInputProtected(view), false);
  assert.equal(idleFlushes.length, 2);
  assert.deepEqual(idleFlushes[1].metas, [["overlayKey", { cursor: "ai2" }]]);

  guard.destroy();
});

test("the shared guard keeps an unsettled editor candidate busy until confirmation", () => {
  let phase = "composing";
  const guard = createDocumentImeGuard({ getView: () => null, getCandidatePhase: () => phase });
  assert.equal(guard.isComposing(), true);
  phase = "uncertain_candidate";
  assert.equal(guard.isComposing(), false);
  assert.equal(guard.isBusy(), true);
  phase = "idle";
  assert.equal(guard.isBusy(), false);
  guard.destroy();
});
