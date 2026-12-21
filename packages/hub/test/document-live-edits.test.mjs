import assert from "node:assert/strict";
import test from "node:test";
import * as Y from "yjs";
import { openDocumentCrdt, sourceEdits } from "@xmatrix/db";
import { PAGE_DOCUMENT_FRAGMENT } from "@xmatrix/protocol";
import { passageTransition } from "../../db/src/document-crdt.ts";
import { LiveDocumentEdits, liveIdentity } from "../src/document-live-edits.ts";

function replica(saved) {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, saved.encode());
  const root = doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
  const text = root.get(0).get(0);
  return { doc, root, text };
}

test("disjoint concurrent edits preserve the same items between them through undo, redo and restart", () => {
  const before = "🐈 cat cat tail";
  const at = before.lastIndexOf("cat");
  let saved = openDocumentCrdt(before);
  const target = saved.pin({ start: at, end: at + 3 }).relative;
  const left = replica(saved);
  const right = replica(saved);
  const undo = new Y.UndoManager(left.text);
  let baseline = liveIdentity(left.root);
  left.text.delete(0, at);
  right.text.insert(before.length, "!");
  Y.applyUpdate(left.doc, Y.encodeStateAsUpdate(right.doc), "remote");
  for (const [step, body, start] of [
    [() => {}, "cat tail!", 0],
    [() => undo.undo(), before + "!", at],
    [() => undo.redo(), "cat tail!", 0],
  ]) {
    step();
    const next = liveIdentity(left.root);
    const { edits } = new LiveDocumentEdits(baseline, next);
    if (saved.source.doc.textContent === before) assert.equal(edits.length, 2);
    baseline = next;
    assert.equal(left.text.toString(), body);
    const committed = saved.advance(body, edits);
    saved = openDocumentCrdt(body, committed.encode());
    assert.deepEqual(saved.locate(target)?.range, { start, end: start + 3 });
  }
});

test("an exact insertion beside an equal occurrence preserves its item rather than its offset", () => {
  const saved = openDocumentCrdt("cat cat");
  const target = saved.pin({ start: 4, end: 7 }).relative;
  const committed = saved.advance("cat cat cat", sourceEdits(saved, "cat cat cat", [{ from: 4, to: 4, insert: "cat " }]));
  assert.deepEqual(committed.locate(target)?.range, { start: 8, end: 11 });
});

test("old compact tables acquire stable IDs, including when a separate paragraph changes", () => {
  const raw = "|A|B|\n|---|---|\n|x|y|\n\ncat cat\n\nend";
  const after = "| A | B |\n| --- | --- |\n| x | y |\n\ncat cat\n\nnew";
  const at = raw.lastIndexOf("cat");
  const doc = openDocumentCrdt(raw);
  const range = { start: at, end: at + 3 };
  const legacy = doc.pin(range);
  const updated = doc.advance(after);
  assert.equal(updated.move(range).range.start, after.lastIndexOf("cat"));
  assert.equal(updated.locate(legacy.relative)?.range.start, after.lastIndexOf("cat"));
  const oldWriter = openDocumentCrdt("entirely different", updated.encode());
  assert.notEqual(oldWriter.epoch, updated.epoch);
  assert.equal(oldWriter.locate(legacy.relative), null);
});

test("an explicit replacement keeps the discussion on the replacement, a deletion detaches", () => {
  const range = { start: 4, end: 7 };
  for (const insert of ["dog", ""]) {
    const original = openDocumentCrdt("cat cat.");
    const saved = original.advance("cat " + insert + ".", [{ from: 5, to: 8, insert }]);
    assert.deepEqual(saved.move(range)?.range ?? null, insert ? range : null);
  }
});

for (const [kind, raw, next, path] of [
  ["paragraph", "cat\n\ncat", "cat", []],
  ["list item", "- cat\n- cat", "- cat", [0]],
  ["table row", "|pet|\n|---|\n|cat|\n|cat|", "|pet|\n|---|\n|cat|", [0]],
]) test("surviving " + kind + " keeps its identity when an identical sibling is removed", () => {
  for (const first of [true, false]) {
    const saved = openDocumentCrdt(raw);
    const at = raw.lastIndexOf("cat");
    const target = saved.pin({ start: at, end: at + 3 }).relative;
    const { root } = replica(saved);
    const before = liveIdentity(root);
    const container = path.reduce((node, index) => node.get(index), root);
    const index = container.length - (first ? 2 : 1);
    container.delete(index, 1);
    const { edits } = new LiveDocumentEdits(before, liveIdentity(root));
    const committed = saved.advance(next, edits);
    const cold = openDocumentCrdt(next, committed.encode());
    assert.equal(cold.locate(target)?.range.start, first ? next.lastIndexOf("cat") : undefined);
  }
});

test("local undo before flush restores the selected items without moving to their neighbour", () => {
  const saved = openDocumentCrdt("cat cat");
  const { doc, text } = replica(saved);
  const undo = new Y.UndoManager(text);
  const point = Y.createRelativePositionFromTypeIndex(text, 4);
  const offset = () => Y.createAbsolutePositionFromRelativePosition(point, doc)?.index;
  text.delete(3, 4);
  assert.equal(offset(), 3);
  undo.undo();
  assert.equal(offset(), 4);
  assert.equal(text.toString(), "cat cat");
});

test("CLI source ranges keep the untouched paragraph ID on either side of a separator", () => {
  for (const [start, end] of [[0, 5], [3, 8]]) {
    const original = openDocumentCrdt("cat\n\ncat");
    const second = original.pin({ start: 5, end: 8 }).relative;
    const next = original.advance("cat", sourceEdits(original, "cat", [{ from: start, to: end, insert: "" }]));
    assert.equal(next.locate(second)?.range.start, start === 0 ? 0 : undefined);
    const remaining = next.pin({ start: 0, end: 3 }).relative;
    const restored = next.advance("cat\n\ncat", sourceEdits(next, "cat\n\ncat", [{ from: 0, to: 0, insert: "cat\n\n" }]));
    assert.equal(restored.locate(remaining)?.range.start, 5);
  }
});

test("independent paragraph insertions use final paths in either input order", () => {
  for (const offsets of [[0, 5], [5, 0]]) {
    const original = openDocumentCrdt("cat\n\ncat");
    const pins = [0, 5].map(start => original.pin({ start, end: start + 3 }).relative);
    const text = "cat\n\ncat\n\ncat\n\ncat";
    const edits = sourceEdits(original, text, offsets.map(from => ({ from, to: from, insert: "cat\n\n" })));
    const cold = openDocumentCrdt(text, original.advance(text, edits).encode());
    assert.deepEqual(pins.map(pin => cold.locate(pin)?.range.start), [5, 15]);
  }
});

test("a retained passage transfers to a newly created container, even with identical siblings", () => {
  const quote = "选中句子保留。";
  for (const [before, after] of [
    ["前文。" + quote, "改写前文。\n\n" + quote],
    ["第一段。\n\n" + quote, "第一段。" + quote],
    [quote, "> " + quote],
    [quote, "- " + quote],
    [quote, "## " + quote],
    [quote + quote, quote + "\n\n" + quote],
    [quote + "\n\n" + quote, quote + quote],
    ["🐈 " + quote.repeat(2), "> 🐈 " + quote + "**" + quote + "**"],
  ]) for (const live of [false, true]) {
    const original = openDocumentCrdt(before);
    const start = before.lastIndexOf(quote);
    const range = { start, end: start + quote.length };
    const pin = original.pin(range);
    const { root } = replica(original);
    const old = liveIdentity(root);
    const changed = replica(openDocumentCrdt(after));
    root.delete(0, root.length);
    root.insert(0, changed.root.toArray().map(node => node.clone()));
    const edits = new LiveDocumentEdits(old, liveIdentity(root)).edits;
    const next = original.advance(after, live ? edits : []);
    const moved = next.move(range, pin);
    const at = after.lastIndexOf(quote);
    assert.equal(moved?.range.start, at, JSON.stringify({ before, after, live }));
    const cold = openDocumentCrdt(after, next.encode());
    assert.deepEqual(cold.locate(moved.passage.relative)?.range, { start: at, end: at + quote.length });
  }
});

test("a deleted occurrence cannot adopt a surviving sibling during a simultaneous rewrite", () => {
  const saved = openDocumentCrdt("cat\n\ncat\n\nend");
  const range = { start: 0, end: 3 };
  const pin = saved.pin(range);
  const { root } = replica(saved);
  const old = liveIdentity(root);
  root.delete(0, 1);
  root.get(1).get(0).insert(3, "!");
  const next = saved.advance("cat\n\nend!", new LiveDocumentEdits(old, liveIdentity(root)).edits);
  assert.equal(next.locate(pin.relative), null);
  const move = passageTransition({ document: next, previousBody: saved.markdown, nextBody: next.markdown });
  assert.equal(move(range, pin), null);
});

test("a simultaneous prefix rewrite cannot disambiguate which of two lost copies survived", () => {
  const doc = openDocumentCrdt("old cat cat");
  const ranges = [4, 8].map(start => ({ start, end: start + 3 }));
  const pins = ranges.map(range => doc.pin(range));
  const next = doc.advance("new\n\ncat");
  for (const [i, range] of ranges.entries()) assert.equal(next.move(range, pins[i]), null);
});
