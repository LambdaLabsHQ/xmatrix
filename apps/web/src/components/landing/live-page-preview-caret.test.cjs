const assert = require("node:assert/strict");
const { test } = require("node:test");
const Y = require("yjs");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { caretAfterInFragment, yXmlPlainText } = require("./live-page-preview-caret.ts");

function makeHeading(text, attrs) {
  const heading = new Y.XmlElement("heading");
  heading.setAttribute("level", 2);
  const xmlText = new Y.XmlText();
  xmlText.insert(0, text, attrs);
  heading.insert(0, [xmlText]);
  return heading;
}

function makeParagraph(parts) {
  const paragraph = new Y.XmlElement("paragraph");
  const xmlText = new Y.XmlText();
  let offset = 0;
  for (const part of parts) {
    xmlText.insert(offset, part.text, part.attrs);
    offset += part.text.length;
  }
  paragraph.insert(0, [xmlText]);
  return paragraph;
}

test("yXmlPlainText reads formatted and nested Yjs XML nodes without XML tag stripping", () => {
  const doc = new Y.Doc();
  const root = doc.getXmlFragment("doc");
  const heading = new Y.XmlElement("heading");
  const lead = new Y.XmlText();
  lead.insert(0, "Overview", { bold: {} });
  lead.insert(8, " · ");
  const nested = new Y.XmlElement("span");
  const tail = new Y.XmlText();
  tail.insert(0, "24h", { code: {} });
  nested.insert(0, [tail]);
  heading.insert(0, [lead, nested]);
  root.insert(0, [heading]);

  assert.equal(yXmlPlainText(heading), "Overview · 24h");
});

test("yXmlPlainText preserves angle-bracket text verbatim and stays O(n) on adversarial '<' runs", () => {
  const doc = new Y.Doc();
  const root = doc.getXmlFragment("doc");
  const payload = `<scr<script>ipt>${"<".repeat(25_000)}`;
  const heading = makeHeading(payload);
  root.insert(0, [heading]);

  const start = performance.now();
  const plain = yXmlPlainText(heading);
  const elapsedMs = performance.now() - start;

  assert.equal(plain, payload);
  assert.ok(elapsedMs < 200, `expected linear-time Yjs text read, took ${elapsedMs.toFixed(1)}ms`);
});

test("caretAfterInFragment scopes to the matching section heading and computes exact plain-text offsets", () => {
  const doc = new Y.Doc();
  const root = doc.getXmlFragment("doc");
  const firstPara = makeParagraph([{ text: "ready to ship" }]);
  const secondPara = makeParagraph([
    { text: "Flow editor", attrs: { bold: {} } },
    { text: " — ready to ship " },
    { text: "5.0", attrs: { code: {} } },
  ]);
  root.insert(0, [
    makeHeading("Overview · 24h"),
    firstPara,
    makeHeading("Workstreams", { bold: {} }),
    secondPara,
  ]);

  const pos = caretAfterInFragment(root, "to ship 5.0", "Workstreams");
  assert.ok(pos);
  const abs = Y.createAbsolutePositionFromRelativePosition(
    Y.createRelativePositionFromJSON(pos.anchor),
    doc,
  );
  assert.ok(abs);
  assert.equal(abs.type, secondPara.get(0));
  assert.equal(abs.index, "Flow editor — ready to ship 5.0".length);
});
