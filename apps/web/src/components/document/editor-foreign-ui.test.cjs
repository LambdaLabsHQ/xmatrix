const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();
const {
  FOREIGN_EDITOR_UI_ATTR,
  isElementOwnedByEditorRoot,
  isNodeInsideForeignEditorUi,
  isTargetOwnedByEditorDom,
  markForeignEditorUiRoot,
} = require("./editor-foreign-ui.ts");
const { createDocumentImeGuard } = require("./document-ime-guard.ts");
const {
  lookupLiveBlockEditorViewInside,
  registerLiveBlockEditorView,
} = require("../dashboard/live-block-view-registry.ts");
const { isLocalHumanEditorSurfaceFocus } = require("../pages/local-human-cursor-layout.ts");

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
    matches: (sel) => {
      if (sel === ".ProseMirror[data-live-block-editor]") {
        return classSet.has("ProseMirror") && attrMap.has("data-live-block-editor");
      }
      return false;
    },
    querySelectorAll(sel) {
      const results = [];
      const walk = (node) => {
        for (const child of node.children ?? []) {
          if (child.nodeType === 1) {
            if (child.matches(sel)) results.push(child);
            walk(child);
          }
        }
      };
      walk(el);
      return results;
    },
    contains(target) {
      let cur = target;
      while (cur) {
        if (cur === el) return true;
        cur = cur.parentNode;
      }
      return false;
    },
    append(child) {
      child.parentNode = el;
      const prev = el.children[el.children.length - 1];
      if (prev) prev.nextSibling = child;
      else el.firstChild = child;
      el.children.push(child);
      return child;
    },
  };
  return el;
}

test("editor-foreign-ui isolates comment slots, Norn cards, GitHub embeds, and nested Memory editors", () => {
  const outerDom = makeMockEl("DIV", { contenteditable: "true" }, ["ProseMirror"]);
  const ownP = outerDom.append(makeMockEl("P"));
  const ownCursor = ownP.append(makeMockEl("SPAN", { "data-client": "42", contenteditable: "false" }, ["ProseMirror-yjs-cursor", "ProseMirror-widget"]));
  const extCursor = ownP.append(makeMockEl("SPAN", { "data-client": "0", "data-external-working-cursor": "true", contenteditable: "false" }, ["ProseMirror-yjs-cursor", "ProseMirror-widget"]));

  const commentSlot = markForeignEditorUiRoot(outerDom.append(makeMockEl("DIV", { "data-inline-comment-slot": "true" })));
  const commentTextarea = commentSlot.append(makeMockEl("TEXTAREA"));

  const programSurface = markForeignEditorUiRoot(outerDom.append(makeMockEl("DIV", { "data-testid": "page-program-open-cards" })));
  const programInput = programSurface.append(makeMockEl("INPUT", { type: "text" }));
  const programBtn = programSurface.append(makeMockEl("BUTTON"));

  const githubCard = markForeignEditorUiRoot(outerDom.append(makeMockEl("DIV", {}, ["page-github-file"])));
  const githubLink = githubCard.append(makeMockEl("A", { href: "https://github.com/example" }));

  const embedSlot = markForeignEditorUiRoot(outerDom.append(makeMockEl("DIV", { "data-flow-embed-slot-key": "s1" })));
  const memoryWrap = embedSlot.append(makeMockEl("DIV", { "data-memory-embed": "true" }));
  const innerEditor = memoryWrap.append(makeMockEl("DIV", { contenteditable: "true", "data-live-block-editor": "true" }, ["ProseMirror"]));
  const innerP = innerEditor.append(makeMockEl("P"));
  const innerCursor = innerP.append(makeMockEl("SPAN", { "data-client": "7", contenteditable: "false" }, ["ProseMirror-yjs-cursor", "ProseMirror-widget"]));

  assert.equal(commentSlot.getAttribute(FOREIGN_EDITOR_UI_ATTR), "true");
  assert.equal(isTargetOwnedByEditorDom(outerDom, ownP), true);
  assert.equal(isTargetOwnedByEditorDom(outerDom, commentTextarea), false);
  assert.equal(isTargetOwnedByEditorDom(outerDom, programInput), false);
  assert.equal(isTargetOwnedByEditorDom(outerDom, programBtn), false);
  assert.equal(isTargetOwnedByEditorDom(outerDom, githubLink), false);
  assert.equal(isTargetOwnedByEditorDom(outerDom, innerEditor), false);
  assert.equal(isTargetOwnedByEditorDom(outerDom, innerP), false);
  assert.equal(isTargetOwnedByEditorDom(innerEditor, innerP), true);

  assert.equal(isNodeInsideForeignEditorUi(outerDom, ownP), false);
  assert.equal(isNodeInsideForeignEditorUi(outerDom, commentTextarea), true);
  assert.equal(isNodeInsideForeignEditorUi(outerDom, programBtn), true);
  assert.equal(isNodeInsideForeignEditorUi(outerDom, githubLink), true);
  assert.equal(isNodeInsideForeignEditorUi(outerDom, innerP), true);

  // Scoped Yjs cursor ownership: outer editor owns ownCursor, NOT innerCursor
  assert.equal(isElementOwnedByEditorRoot(outerDom, ownCursor), true);
  assert.equal(isElementOwnedByEditorRoot(outerDom, innerCursor), false);
  assert.equal(isElementOwnedByEditorRoot(innerEditor, innerCursor), true);
  assert.equal(extCursor.hasAttribute("data-external-working-cursor"), true);

  // Local human cursor surface focus rejects buttons inside foreign widgets
  assert.equal(isLocalHumanEditorSurfaceFocus(outerDom, outerDom), true);
  assert.equal(isLocalHumanEditorSurfaceFocus(outerDom, programBtn), false);
  assert.equal(isLocalHumanEditorSurfaceFocus(outerDom, githubLink), false);
  assert.equal(isLocalHumanEditorSurfaceFocus(outerDom, commentTextarea), false);
});

test("DocumentImeGuard ignores bubbling input/composition/keydown from nested comment textareas and embedded editors", () => {
  const outerDom = makeMockEl("DIV", { contenteditable: "true" }, ["ProseMirror"]);
  const commentSlot = markForeignEditorUiRoot(outerDom.append(makeMockEl("DIV", { "data-inline-comment-slot": "true" })));
  const commentTextarea = commentSlot.append(makeMockEl("TEXTAREA"));
  const embedSlot = markForeignEditorUiRoot(outerDom.append(makeMockEl("DIV", { "data-flow-embed-slot-key": "m1" })));
  const innerEditor = embedSlot.append(makeMockEl("DIV", { contenteditable: "true" }, ["ProseMirror"]));

  const fakeView = { dom: outerDom, isDestroyed: false, composing: false };
  const guard = createDocumentImeGuard({ getView: () => fakeView });

  // Regression for prosemirror-view stopEvent bypass on `input`:
  // bubbling `insertCompositionText` from a nested comment textarea or embedded Memory
  // editor MUST NOT lock outer `DocumentImeGuard` into `composing`.
  guard.domEvents.input(fakeView, { isComposing: true, inputType: "insertCompositionText", target: commentTextarea });
  assert.equal(guard.isComposing(), false);
  assert.equal(guard.isBusy(fakeView), false);

  guard.domEvents.input(fakeView, { isComposing: true, inputType: "insertCompositionText", target: innerEditor });
  assert.equal(guard.isComposing(), false);
  assert.equal(guard.isBusy(fakeView), false);

  guard.domEvents.beforeinput(fakeView, { isComposing: true, inputType: "insertCompositionText", target: commentTextarea });
  guard.domEvents.compositionstart(fakeView, { target: commentTextarea });
  guard.domEvents.compositionupdate(fakeView, { target: commentTextarea });
  assert.equal(guard.isComposing(), false);
  assert.equal(guard.handleKeyDown({ key: "Process", isComposing: true, target: commentTextarea }), false);
  assert.equal(guard.isBusy(fakeView), false);

  // Genuine composition on the outer editor itself still enters composing normally
  guard.domEvents.compositionstart(fakeView, { target: outerDom });
  assert.equal(guard.isComposing(), true);
  assert.equal(guard.isBusy(fakeView), true);
  guard.destroy();
});

test("lookupLiveBlockEditorViewInside ignores embedded Memory editors inside Read-mode Flow rows", () => {
  const rowEl = makeMockEl("DIV", { "data-timeline-row-id": "message:m1" });
  const embedSlot = markForeignEditorUiRoot(rowEl.append(makeMockEl("DIV", { "data-flow-embed-slot-key": "e1" })));
  const memoryWrap = embedSlot.append(makeMockEl("DIV", { "data-memory-embed": "true" }));
  const innerPm = memoryWrap.append(makeMockEl("DIV", { contenteditable: "true", "data-live-block-editor": "true" }, ["ProseMirror"]));
  const innerView = { dom: innerPm, isDestroyed: false };
  const unregisterInner = registerLiveBlockEditorView(innerPm, innerView);

  try {
    assert.equal(
      lookupLiveBlockEditorViewInside(rowEl),
      null,
      "Read-mode Flow row must never hijack an embedded Memory LiveBlockEditor as its own view",
    );
    assert.equal(
      lookupLiveBlockEditorViewInside(memoryWrap),
      innerView,
      "Memory wrapper itself still resolves its own LiveBlockEditor",
    );

    const ownPm = rowEl.append(makeMockEl("DIV", { contenteditable: "true", "data-live-block-editor": "true" }, ["ProseMirror"]));
    const ownView = { dom: ownPm, isDestroyed: false };
    const unregisterOwn = registerLiveBlockEditorView(ownPm, ownView);
    try {
      assert.equal(lookupLiveBlockEditorViewInside(rowEl), ownView);
    } finally {
      unregisterOwn();
    }
  } finally {
    unregisterInner();
  }
});
