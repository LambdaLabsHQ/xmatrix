const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { cursorElementLookup } = require("./working-cursor-elements.ts");

function timeline(elements, message) {
  const scans = [];
  return {
    ownerDocument: { getElementById: id => id === "message:current" ? message : null },
    contains: el => elements.includes(el),
    querySelectorAll(selector) {
      scans.push(selector);
      return elements;
    },
    scans,
  };
}

test("a thousand unmounted cursor targets share one fallback scan per measurement", () => {
  const root = timeline([]);
  const lookup = cursorElementLookup(root, 1000);
  assert.equal(root.scans.length, 0);
  for (let i = 0; i < 1000; i++) {
    const row = lookup.block("missing-" + i);
    assert.equal(row, null);
    assert.equal(lookup.caret(row, "agent:" + i), null);
  }
  assert.equal(root.scans.length, 1);
});

test("mounted messages stay direct, and a local caret wins during a cross-block move", () => {
  const local = { dataset: { cursorActorKey: "agent:1" } };
  const other = { dataset: { cursorActorKey: "agent:1" } };
  const message = {
    dataset: {},
    contains: el => el === local,
    querySelectorAll: () => [local],
    querySelector: () => local,
  };
  const root = timeline([other, message, local], message);
  const lookup = cursorElementLookup(root, 100);
  assert.equal(lookup.block("current"), message);
  assert.equal(lookup.caret(message, "agent:1"), local);
  assert.equal(root.scans.length, 0);
  assert.equal(lookup.caret(null, "agent:1"), other);
  assert.equal(lookup.caret(message, "agent:1"), local);
  assert.equal(root.scans.length, 1);
});

test("row, card, entry and relocated cursor resolution follow the current scroll root", () => {
  const entry = { dataset: { commentEntryId: "target" } };
  const card = { dataset: { commentCardId: "target" } };
  const row = { dataset: { timelineRowId: "target" } };
  const actor = { dataset: { cursorActorKey: 'user:"特殊"' } };
  const elements = [entry, card, row, { ...row }, actor];
  const root = timeline(elements, { dataset: {} });
  const lookup = cursorElementLookup(root, 100);
  assert.equal(lookup.block("current"), null);
  assert.equal(lookup.block("target"), row);
  assert.equal(lookup.caret(null, 'user:"特殊"'), actor);
  elements.splice(2);
  assert.equal(cursorElementLookup(root, 100).block("target"), card);
  elements.pop();
  const next = cursorElementLookup(root, 100);
  assert.equal(next.block("target"), entry);
  assert.equal(next.caret(null, 'user:"特殊"'), null);
});

test("small groups reuse direct block and caret queries without a full index", (t) => {
  const original = globalThis.CSS;
  globalThis.CSS = { escape: (id) => id };
  t.after(() => {
    if (original === undefined) delete globalThis.CSS;
    else globalThis.CSS = original;
  });
  const row = { querySelector: () => null };
  const actor = {};
  const root = timeline([]);
  root.querySelector = (selector) => {
    if (selector === '[data-comment-entry-id="comment"]') return row;
    if (selector === '[data-cursor-actor-key="person"]') return actor;
    return null;
  };
  const lookup = cursorElementLookup(root, 2);
  assert.equal(lookup.block("comment"), row);
  assert.equal(lookup.block("absent"), null);
  assert.equal(lookup.caret(row, "person"), actor);
  assert.equal(lookup.caret(null, "absent"), null);
  assert.equal(root.scans.length, 0);
});
