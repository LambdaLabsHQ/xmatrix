const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { Selection } = require("prosemirror-state");
const { EditorState } = require("prosemirror-state");
const Y = require("yjs");
const { setMeta, yCursorPluginKey, ySyncPlugin, ySyncPluginKey } = require("y-prosemirror");
const { markdownToPageDoc, pageSchema } = require("@xmatrix/protocol/page-document");
const {
  applyLiveBlockTransaction,
  isDeferrableImeDecorationTransaction,
} = require("./live-block-editor-helpers.ts");

function editor() {
  const doc = new Y.Doc();
  const fragment = doc.getXmlFragment("prosemirror");
  const state = EditorState.create({
    schema: pageSchema,
    doc: markdownToPageDoc("hello"),
    plugins: [ySyncPlugin(fragment)],
  });
  const view = {
    isDestroyed: false,
    state,
    updates: 0,
    dispatches: 0,
    updateState(next) {
      // ProseMirror throws here once destroy() has cleared docView.
      if (this.isDestroyed) {
        throw new TypeError("Cannot read properties of null (reading 'matchesNode')");
      }
      this.updates += 1;
      this.state = next;
    },
    dispatch(transaction) {
      this.dispatches += 1;
      this.lastMeta = transaction.getMeta(yCursorPluginKey);
      applyLiveBlockTransaction(this, transaction);
    },
  };
  return { doc, view };
}

function flushTimers() {
  return new Promise((resolve) => {
    setTimeout(resolve, 20);
  });
}

test("a live editor still applies the cursor update y-prosemirror queues on a timer", async () => {
  const { doc, view } = editor();
  const binding = ySyncPluginKey.getState(view.state).binding;
  assert.notEqual(binding, null);
  assert.notEqual(binding.isDestroyed, true, "y-prosemirror's binding guard does not mean the view is gone");
  setMeta(view, yCursorPluginKey, { awarenessUpdated: true });
  await flushTimers();
  assert.equal(view.dispatches, 1);
  assert.deepEqual(view.lastMeta, { awarenessUpdated: true });
  assert.equal(view.updates, 1);
  doc.destroy();
});

test("a cursor update queued before unmount does not update a destroyed live block editor", async () => {
  const { doc, view } = editor();
  setMeta(view, yCursorPluginKey, { awarenessUpdated: true });
  view.isDestroyed = true;
  await flushTimers();
  assert.equal(view.dispatches, 1, "y-prosemirror still delivers the queued transaction");
  assert.equal(view.updates, 0);
  doc.destroy();
});

test("remote reading/cursor awareness transactions defer during active IME composition without blocking real edits", () => {
  const { doc, view } = editor();
  const awarenessTr = view.state.tr.setMeta(yCursorPluginKey, { awarenessUpdated: true });
  assert.equal(isDeferrableImeDecorationTransaction(awarenessTr, true), true);
  assert.equal(isDeferrableImeDecorationTransaction(awarenessTr, false), false);

  const editTr = view.state.tr.insertText("世界");
  assert.equal(isDeferrableImeDecorationTransaction(editTr, true), false);

  const selectionTr = view.state.tr.setSelection(Selection.atEnd(view.state.doc));
  assert.equal(isDeferrableImeDecorationTransaction(selectionTr, true), false);
  doc.destroy();
});
