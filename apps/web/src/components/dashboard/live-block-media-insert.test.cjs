const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { EditorState, TextSelection } = require("prosemirror-state");
const { pageSchema } = require("@xmatrix/protocol/page-document");
const { buildLiveBlockMediaInsertTransaction } = require("./live-block-media-insert.ts");
const { editableMarkdownOf } = require("./live-block-editor-helpers.ts");
const { sentPictures } = require("./inline-attachments.ts");

const p = (...content) => pageSchema.nodes.paragraph.create(null, content);
const t = (text) => pageSchema.text(text);
const h = (level, ...content) => pageSchema.nodes.heading.create({ level }, content);
const code = (text) => pageSchema.nodes.code_block.create(null, text ? [t(text)] : []);
const li = (...content) => pageSchema.nodes.list_item.create(null, content);
const ul = (...items) => pageSchema.nodes.bullet_list.create(null, items);
const bq = (...content) => pageSchema.nodes.blockquote.create(null, content);
const doc = (...content) => pageSchema.nodes.doc.create(null, content);

function stateWith(document, from, to = from) {
  const base = EditorState.create({ doc: document, schema: pageSchema });
  return base.apply(base.tr.setSelection(TextSelection.create(base.doc, from, to)));
}

function summarize(document) {
  const out = [];
  for (let i = 0; i < document.childCount; i += 1) {
    const child = document.child(i);
    if (child.type.name === "paragraph" && child.childCount > 0 && child.child(0).type.name === "image") {
      const srcs = [];
      child.forEach((n) => srcs.push(n.attrs.src));
      out.push(`img:${srcs.join(",")}`);
    } else if (child.type.name === "bullet_list") {
      const items = [];
      child.forEach((item) => items.push(item.textContent));
      out.push(`ul:[${items.join("|")}]`);
    } else if (child.type.name === "blockquote") {
      out.push(`bq:${child.textContent}`);
    } else if (child.type.name === "heading") {
      out.push(`h${child.attrs.level}:${child.textContent}`);
    } else {
      out.push(`${child.type.name}:${child.textContent}`);
    }
  }
  return out;
}

const IMG = [{ src: "attachment:u1", alt: "shot.png" }];
const TWO = [
  { src: "attachment:u1", alt: "a.png" },
  { src: "attachment:u2", alt: "b.png" },
];

test("inserting in the middle of a paragraph splits it at the caret instead of jumping to the end", () => {
  // <p>Hello world</p>: pos 1 = before 'H', pos 6 = after 'Hello'
  const state = stateWith(doc(p(t("Hello world"))), 6);
  const tr = buildLiveBlockMediaInsertTransaction(state, IMG);
  assert.ok(tr);
  const next = state.apply(tr);
  assert.deepEqual(summarize(next.doc), [
    "paragraph:Hello",
    "img:attachment:u1",
    "paragraph: world",
  ]);
  // Caret lands at the start of the trailing paragraph.
  assert.equal(next.selection.$from.parent.textContent, " world");
  assert.equal(next.selection.$from.parentOffset, 0);

  // Serialized markdown rewrites cleanly through sentPictures without falling back to underWords.
  const md = editableMarkdownOf(next.doc);
  const sent = sentPictures({ body: md, selections: [] }, (ref) => (ref === "u1" ? 1 : undefined));
  assert.equal(sent.body.includes("![shot.png](attachment:1)"), true);
  assert.ok(sent.body.indexOf("Hello") < sent.body.indexOf("attachment:1"));
  assert.ok(sent.body.indexOf("attachment:1") < sent.body.indexOf("world"));
});

test("inserting at the start of a paragraph places the image before it", () => {
  const state = stateWith(doc(p(t("First"))), 1);
  const next = state.apply(buildLiveBlockMediaInsertTransaction(state, IMG));
  assert.deepEqual(summarize(next.doc), ["img:attachment:u1", "paragraph:First"]);
  assert.equal(next.selection.$from.parent.textContent, "First");
  assert.equal(next.selection.$from.parentOffset, 0);
});

test("inserting at the end of the last paragraph appends the image and a trailing empty paragraph", () => {
  const state = stateWith(doc(p(t("Only"))), 5);
  const next = state.apply(buildLiveBlockMediaInsertTransaction(state, TWO));
  assert.deepEqual(summarize(next.doc), [
    "paragraph:Only",
    "img:attachment:u1,attachment:u2",
    "paragraph:",
  ]);
  assert.equal(next.selection.$from.parent.textContent, "");
});

test("inserting at the end of a paragraph before another paragraph reuses the gap without a stray blank paragraph", () => {
  const state = stateWith(doc(p(t("One")), p(t("Two"))), 4);
  const next = state.apply(buildLiveBlockMediaInsertTransaction(state, IMG));
  assert.deepEqual(summarize(next.doc), [
    "paragraph:One",
    "img:attachment:u1",
    "paragraph:Two",
  ]);
  assert.equal(next.selection.$from.parent.textContent, "Two");
  assert.equal(next.selection.$from.parentOffset, 0);
});

test("inserting in an empty paragraph replaces it (and keeps a trailing empty paragraph only at end)", () => {
  const alone = stateWith(doc(p()), 1);
  const nextAlone = alone.apply(buildLiveBlockMediaInsertTransaction(alone, IMG));
  assert.deepEqual(summarize(nextAlone.doc), ["img:attachment:u1", "paragraph:"]);

  const middle = stateWith(doc(p(t("A")), p(), p(t("B"))), 4);
  const nextMiddle = middle.apply(buildLiveBlockMediaInsertTransaction(middle, IMG));
  assert.deepEqual(summarize(nextMiddle.doc), [
    "paragraph:A",
    "img:attachment:u1",
    "paragraph:B",
  ]);
});

test("pasting over a non-empty selection replaces the selected text and places the image there", () => {
  // <p>Alpha [BETA] Gamma</p>: "Alpha " is 6 chars -> 1+6=7, "BETA" ends at 11
  const state = stateWith(doc(p(t("Alpha BETA Gamma"))), 7, 11);
  const next = state.apply(buildLiveBlockMediaInsertTransaction(state, IMG));
  assert.deepEqual(summarize(next.doc), [
    "paragraph:Alpha ",
    "img:attachment:u1",
    "paragraph: Gamma",
  ]);
});

test("explicit drop position `at` inserts at the drop point instead of the current selection", () => {
  // Selection is at the very end, but drop is at pos 4 ("Two" | " lines")
  const d = doc(p(t("Two lines")), p(t("Bottom")));
  const state = stateWith(d, d.content.size - 1);
  const next = state.apply(buildLiveBlockMediaInsertTransaction(state, IMG, 4));
  assert.deepEqual(summarize(next.doc), [
    "paragraph:Two",
    "img:attachment:u1",
    "paragraph: lines",
    "paragraph:Bottom",
  ]);
});

test("splitting inside a heading keeps the trailing text as a regular paragraph", () => {
  const state = stateWith(doc(h(2, t("TitleRest"))), 6);
  const next = state.apply(buildLiveBlockMediaInsertTransaction(state, IMG));
  assert.deepEqual(summarize(next.doc), [
    "h2:Title",
    "img:attachment:u1",
    "paragraph:Rest",
  ]);
});

test("inserting inside a code block places media outside without breaking code", () => {
  const d = doc(code("const x = 1;"));
  const atStart = stateWith(d, 1);
  assert.deepEqual(summarize(atStart.apply(buildLiveBlockMediaInsertTransaction(atStart, IMG)).doc), [
    "img:attachment:u1",
    "code_block:const x = 1;",
  ]);
  const inMiddle = stateWith(d, 6);
  assert.deepEqual(summarize(inMiddle.apply(buildLiveBlockMediaInsertTransaction(inMiddle, IMG)).doc), [
    "code_block:const x = 1;",
    "img:attachment:u1",
    "paragraph:",
  ]);
});

test("inserting between or inside bullet list items splits out to a top-level picture row", () => {
  // <ul><li><p>one</p></li><li><p>two</p></li><li><p>three</p></li></ul>
  const d = doc(ul(li(p(t("one"))), li(p(t("two"))), li(p(t("three")))));
  // End of "one": ul(0)->li(1)->p(2)->"one"(3..6) => 6
  const endOfOne = stateWith(d, 6);
  const nextBetween = endOfOne.apply(buildLiveBlockMediaInsertTransaction(endOfOne, IMG));
  assert.deepEqual(summarize(nextBetween.doc), [
    "ul:[one]",
    "img:attachment:u1",
    "ul:[two|three]",
  ]);

  // Middle of "two": ul(0) li1(1..8) li2(8)->p(9)->"t"(10..11) => 11
  const midTwo = stateWith(d, 11);
  const nextMid = midTwo.apply(buildLiveBlockMediaInsertTransaction(midTwo, IMG));
  assert.deepEqual(summarize(nextMid.doc), [
    "ul:[one|t]",
    "img:attachment:u1",
    "ul:[wo|three]",
  ]);
});

test("inserting inside a blockquote splits it so attachment renders inline instead of literal text", () => {
  // <blockquote><p>quote part</p></blockquote>: bq(0)->p(1)->"quote"(2..7)
  const d = doc(bq(p(t("quote part"))));
  const state = stateWith(d, 7);
  const next = state.apply(buildLiveBlockMediaInsertTransaction(state, IMG));
  assert.deepEqual(summarize(next.doc), [
    "bq:quote",
    "img:attachment:u1",
    "bq: part",
  ]);
});

test("returns null for empty item list", () => {
  const state = stateWith(doc(p(t("Hi"))), 2);
  assert.equal(buildLiveBlockMediaInsertTransaction(state, []), null);
});

test("structural wiring: drop coordinates and co-editable block routing avoid jumping to block end or tail", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const read = (rel) => fs.readFileSync(path.join(__dirname, rel), "utf8");
  const viewSrc = read("live-block-view.ts");
  assert.ok(viewSrc.includes("buildLiveBlockMediaInsertTransaction("), "live-block-view must delegate media insertion to buildLiveBlockMediaInsertTransaction");
  assert.ok(!viewSrc.includes("$from.after(1)"), "live-block-view must not jump media insertion to $from.after(1)");
  assert.ok(viewSrc.includes("dropView.posAtCoords({ left: event.clientX, top: event.clientY })"), "live-block-view handleDrop must resolve drop coordinates");
  const dropZoneSrc = read("composer-attachment-drop-zone.tsx");
  assert.ok(dropZoneSrc.includes("if (event.defaultPrevented)"), "AttachmentDropZoneProvider must reset and skip already-handled editor drops");
  assert.ok(dropZoneSrc.includes("entry.canAccept(event.target, point)"), "AttachmentDropZoneProvider must consult sink canAccept with drop coordinates");
  const shellSrc = read("workspace-shell-view.tsx");
  assert.ok(shellSrc.includes("resolveCoEditableBlockIdAtPoint(point)"), "ChannelAttachmentDropBridge must route drops over resting co-editable blocks");
});
