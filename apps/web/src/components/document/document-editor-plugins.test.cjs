const assert = require("node:assert/strict");
const test = require("node:test");

require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { EditorState, TextSelection } = require("prosemirror-state");
const { markdownToPageDoc, pageSchema } = require("@xmatrix/protocol/page-document");
const {
  buildSharedFormattingBindings,
  deleteAdjacentInlineAtom,
  REMOTE_CHANGE_MS,
} = require("./document-editor-plugins.ts");

test("buildSharedFormattingBindings supplies unified mark/block/table shortcuts and lets hosts override bindings", () => {
  const bindings = buildSharedFormattingBindings();
  for (const key of [
    "Mod-b",
    "Mod-i",
    "Mod-e",
    "Mod-Shift-s",
    "Shift-Mod-x",
    "Mod-Alt-0",
    "Mod-Alt-1",
    "Mod-Alt-2",
    "Mod-Alt-3",
    "Shift-Mod-7",
    "Shift-Mod-8",
    "Shift-Mod-9",
    "Shift-Enter",
    "Tab",
    "Shift-Tab",
  ]) {
    assert.equal(typeof bindings[key], "function", `missing shared binding for ${key}`);
  }

  let overridden = false;
  const custom = buildSharedFormattingBindings({
    "Mod-Enter": () => {
      overridden = true;
      return true;
    },
  });
  assert.equal(custom["Mod-Enter"](), true);
  assert.equal(overridden, true);
});

test("REMOTE_CHANGE_MS keeps remote edit tint transient (4s) with no 5-minute persistent wash", () => {
  assert.equal(REMOTE_CHANGE_MS, 4000);
});

test("deleteAdjacentInlineAtom deletes inline image/video nodes on hardware Backspace and Delete while leaving text untouched", () => {
  const runDelete = (markdown, pos, backward) => {
    const doc = markdownToPageDoc(markdown);
    const state = EditorState.create({
      schema: pageSchema,
      doc,
      selection: TextSelection.create(doc, pos),
    });
    let dispatched = null;
    const handled = deleteAdjacentInlineAtom(backward)(state, (tr) => { dispatched = tr; });
    return { handled, nextSize: dispatched ? state.apply(dispatched).doc.child(0).content.size : null };
  };

  assert.deepEqual(runDelete("![clip.mp4](attachment:1)", 2, true), { handled: true, nextSize: 0 });
  assert.deepEqual(runDelete("![clip.mp4](attachment:1)", 1, false), { handled: true, nextSize: 0 });
  assert.deepEqual(runDelete("hello", 6, true), { handled: false, nextSize: null });
});
