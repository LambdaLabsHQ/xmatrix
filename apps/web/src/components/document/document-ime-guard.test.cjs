const test = require("node:test");
const assert = require("node:assert/strict");

require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { createDocumentImeGuard } = require("./document-ime-guard.ts");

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
