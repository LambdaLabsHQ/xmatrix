const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  buildInitialDoc,
  docHasTable,
  resolveStaticInitialSelection,
} = require("./live-block-editor-utils.ts");
const { DocumentSessionPool } = require("../../lib/document/document-session-pool.ts");
const {
  HIGHLIGHT_INHERITANCE_ATTRIBUTE,
  HIGHLIGHT_INHERITANCE_MODE_SCRIPT,
} = require("../ui/highlight-inheritance-mode.ts");

test("buildInitialDoc reuses immutable DocNode via Space-scoped DocumentSessionPool and clears on scope switch", () => {
  const pool = new DocumentSessionPool();
  pool.setScope("space-a", "user-1", "tok-1");
  const md = "### Heading\n\nParagraph with **bold** and `code`.\n\n```ts\nexport const x = 1;\n```";
  const first = buildInitialDoc(md, pool);
  const second = buildInitialDoc(md, pool);
  assert.equal(first, second, "identical Markdown must reuse the immutable DocNode reference within the same Space scope");

  pool.setScope("space-b", "user-1", "tok-1");
  const afterScopeChange = buildInitialDoc(md, pool);
  assert.notEqual(afterScopeChange, first, "switching Space scope must clear cached live block docs");

  const withTrailingBreak = buildInitialDoc("Hello\n\n", pool);
  assert.equal(withTrailingBreak.childCount, 2);
  assert.equal(withTrailingBreak.lastChild.content.size, 0);

  const withTrailingSpaces = buildInitialDoc("Hello   ", pool);
  assert.equal(withTrailingSpaces.textBetween(0, withTrailingSpaces.content.size, "\n\n", "\n"), "Hello   ");
});

test("docHasTable detects tables and avoids scanning when none exist", () => {
  const proseDoc = buildInitialDoc("Just a paragraph\n\n- item 1\n- item 2");
  assert.equal(docHasTable(proseDoc), false);
  assert.equal(docHasTable(proseDoc), false);

  const tableDoc = buildInitialDoc("| A | B |\n| --- | --- |\n| 1 | 2 |");
  assert.equal(docHasTable(tableDoc), true);
  assert.equal(docHasTable(tableDoc), true);
});

test("resolveStaticInitialSelection resolves doc-only targets without layout and defers coords/edge", () => {
  const doc = buildInitialDoc("First line\n\nSecond line");
  const startSel = resolveStaticInitialSelection(doc, { kind: "start" });
  const endSel = resolveStaticInitialSelection(doc, { kind: "end" });
  const defaultStartSel = resolveStaticInitialSelection(doc, undefined, { defaultToStart: true });
  const defaultEndSel = resolveStaticInitialSelection(doc, undefined);
  const offsetSel = resolveStaticInitialSelection(doc, { kind: "offset", offset: 5 });

  assert.ok(startSel && endSel && defaultStartSel && defaultEndSel && offsetSel);
  assert.equal(defaultStartSel.from, startSel.from);
  assert.equal(defaultEndSel.from, endSel.from);
  assert.ok(offsetSel.from > startSel.from && offsetSel.from < endSel.from);
  const rangeSel = resolveStaticInitialSelection(doc, { kind: "range", start: 0, end: 5 });
  assert.ok(rangeSel);
  assert.equal(rangeSel.from, startSel.from);
  assert.ok(rangeSel.to > rangeSel.from);
  assert.equal(resolveStaticInitialSelection(doc, { kind: "coords", left: 10, top: 20 }), null);
  assert.equal(resolveStaticInitialSelection(doc, { kind: "edge", edge: "top", goalX: 40 }), null);
});

test("HIGHLIGHT_INHERITANCE_MODE_SCRIPT injects universal fallback sheet only on non-inheriting engines", () => {
  function runScript(inherits) {
    const attrs = new Map();
    const headChildren = [];
    const makeEl = (tag) => {
      const elAttrs = new Map();
      return {
        tag,
        textContent: "",
        setAttribute: (k, v) => elAttrs.set(k, v),
        getAttribute: (k) => elAttrs.get(k),
        appendChild: (child) => child,
        remove: () => {},
      };
    };
    const document = {
      documentElement: {
        setAttribute: (k, v) => attrs.set(k, v),
        append: () => {},
      },
      head: {
        appendChild: (node) => headChildren.push(node),
      },
      createElement: makeEl,
    };
    const getComputedStyle = () => ({ backgroundColor: inherits ? "rgb(1, 2, 3)" : "rgba(0, 0, 0, 0)" });
    vm.runInNewContext(HIGHLIGHT_INHERITANCE_MODE_SCRIPT, { document, getComputedStyle });
    return { attrs, headChildren };
  }

  const modern = runScript(true);
  assert.equal(modern.attrs.get(HIGHLIGHT_INHERITANCE_ATTRIBUTE), "");
  assert.equal(modern.headChildren.length, 0, "modern engines must not inject universal fallback sheet");

  const legacy = runScript(false);
  assert.equal(legacy.attrs.has(HIGHLIGHT_INHERITANCE_ATTRIBUTE), false);
  assert.equal(legacy.headChildren.length, 1, "non-inheriting engines must receive fallback sheet");
  assert.equal(legacy.headChildren[0].getAttribute("data-highlight-fallback"), "");
  assert.match(legacy.headChildren[0].textContent, /::highlight\(page-find\)/);
  assert.match(legacy.headChildren[0].textContent, /::selection/);
});
