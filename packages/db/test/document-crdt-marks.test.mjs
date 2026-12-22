import assert from "node:assert/strict";
import test from "node:test";
import * as Y from "yjs";
import { markdownToPageDoc, pageSchema } from "@xmatrix/protocol/page-document";
import {
  prosemirrorToYXmlFragment,
  updateYFragment,
  yXmlFragmentToProseMirrorRootNode,
} from "y-prosemirror";
import { openDocumentCrdt } from "../dist/index.js";

function stateTree(state) {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, state);
  return yXmlFragmentToProseMirrorRootNode(doc.getXmlFragment("prosemirror"), pageSchema);
}

const MARKED_ATOMS = [
  "[![diagram](https://example.com/a.png)](https://example.com/report)",
  "**$a+b$**",
  "**<kbd>K</kbd>**",
  "*![diagram](https://example.com/a.png)*",
  "**[![diagram](https://example.com/a.png)](https://example.com/report)**",
];

test("XMATRIX-HUB-KA: document import preserves marks on inline leaf nodes", () => {
  for (const markdown of MARKED_ATOMS) {
    const document = openDocumentCrdt(markdown);
    const state = document.encode();
    assert.ok(state.length > 0, markdown);
    const reopened = openDocumentCrdt(markdown, state);
    assert.equal(reopened.markdown, markdown);
    assert.ok(stateTree(state).eq(markdownToPageDoc(markdown)), markdown);
  }
});

test("XMATRIX-HUB-KA: document advance updates marks on inline leaf nodes", () => {
  const steps = [
    ["![diagram](https://example.com/a.png)", "**![diagram](https://example.com/a.png)**"],
    ["**$a+b$**", "**$a+b$** and `x`"],
    ["[![diagram](https://example.com/a.png)](https://example.com/report)",
      "[![diagram](https://example.com/a.png)](https://example.com/report)\n\nmore"],
    ["**![diagram](https://example.com/a.png)**", "![diagram](https://example.com/a.png)"],
  ];
  for (const [first, second] of steps) {
    const reopened = openDocumentCrdt(first, openDocumentCrdt(first).encode());
    const next = reopened.advance(second);
    const state = next.encode();
    assert.equal(openDocumentCrdt(second, state).markdown, second);
    assert.ok(stateTree(state).eq(markdownToPageDoc(second)), `${first} -> ${second}`);
  }
});

test("XMATRIX-HUB-KA: updating a Yjs element syncs changed and removed marks", () => {
  const doc = new Y.Doc();
  const fragment = doc.getXmlFragment("prosemirror");
  const meta = { mapping: new Map(), isOMark: new Map() };
  prosemirrorToYXmlFragment(markdownToPageDoc("**$a+b$**"), fragment);
  const element = fragment.toArray()[0].toArray()[0];
  assert.ok(element.getAttribute("ymarks"));
  updateYFragment(doc, element, markdownToPageDoc("$a+b$").firstChild.firstChild, meta);
  assert.equal(element.getAttribute("ymarks"), undefined);
  assert.ok(yXmlFragmentToProseMirrorRootNode(fragment, pageSchema).eq(markdownToPageDoc("$a+b$")));
});
