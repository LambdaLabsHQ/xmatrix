const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { markdownToPageDoc } = require("@xmatrix/protocol/page-document");
const { resolveExternalCursorPmPos } = require("./live-block-external-cursors.ts");

function parseDoc(markdown) {
  return markdownToPageDoc(markdown);
}

test("resolveExternalCursorPmPos lands at end of last textblock when charOffset is absent", () => {
  const md = "First paragraph.\n\nSecond paragraph.";
  const doc = parseDoc(md);
  const pos = resolveExternalCursorPmPos(doc, md);
  assert.equal(doc.textBetween(pos - "Second paragraph.".length, pos), "Second paragraph.");
});

test("resolveExternalCursorPmPos maps mid-block charOffset accurately across Markdown links", () => {
  const md = "Read [the spec](https://example.com/target) target now";
  const doc = parseDoc(md);
  const rawTargetEnd = md.indexOf("target now") + "target".length;
  const pos = resolveExternalCursorPmPos(doc, md, rawTargetEnd, rawTargetEnd);
  const textBefore = doc.textBetween(0, pos, "\n");
  assert.equal(textBefore, "Read the spec target");
});
