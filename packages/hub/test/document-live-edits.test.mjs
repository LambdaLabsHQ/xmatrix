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
  return { doc, root, text: root.get(0).get(0) };
}

function projectPassage(before, after, word, operations) {
  const doc = openDocumentCrdt(before);
  const start = before.lastIndexOf(word);
  const range = { start, end: start + word.length };
  const old = doc.pin(range);
  const document = doc.advance(after, sourceEdits(doc, after, operations));
  const result = passageTransition({ previousBody: before, nextBody: after, document })(range, old);
  if (!result) return null;
  assert.deepEqual(openDocumentCrdt(after, document.encode()).locate(result.passage.relative)?.range, result.range);
  return result.range;
}

test("LiveDocumentEdits preserves item identity across concurrent undo/redo, insertions, tables, sibling removals, and container transfers", () => {
  // Concurrent disjoint edits + undo/redo + cold restart.
  const before = "🐈 cat cat tail";
  const at = before.lastIndexOf("cat");
  let saved = openDocumentCrdt(before);
  const target = saved.pin({ start: at, end: at + 3 }).relative;
  const left = replica(saved); const right = replica(saved);
  const undo = new Y.UndoManager(left.text);
  let baseline = liveIdentity(left.root);
  left.text.delete(0, at);
  right.text.insert(before.length, "!");
  Y.applyUpdate(left.doc, Y.encodeStateAsUpdate(right.doc), "remote");
  for (const [step, body, start] of [[() => {}, "cat tail!", 0], [() => undo.undo(), `${before}!`, at], [() => undo.redo(), "cat tail!", 0]]) {
    step();
    const next = liveIdentity(left.root);
    const { edits } = new LiveDocumentEdits(baseline, next);
    if (saved.source.doc.textContent === before) assert.equal(edits.length, 2);
    baseline = next;
    assert.equal(left.text.toString(), body);
    saved = openDocumentCrdt(body, saved.advance(body, edits).encode());
    assert.deepEqual(saved.locate(target)?.range, { start, end: start + 3 });
  }

  // Exact insertion beside equal occurrence + local undo before flush.
  const insDoc = openDocumentCrdt("cat cat");
  const insPin = insDoc.pin({ start: 4, end: 7 }).relative;
  assert.deepEqual(insDoc.advance("cat cat cat", sourceEdits(insDoc, "cat cat cat", [{ from: 4, to: 4, insert: "cat " }])).locate(insPin)?.range, { start: 8, end: 11 });
  const localRep = replica(openDocumentCrdt("cat cat"));
  const localUndo = new Y.UndoManager(localRep.text);
  const point = Y.createRelativePositionFromTypeIndex(localRep.text, 4);
  localRep.text.delete(3, 4);
  assert.equal(Y.createAbsolutePositionFromRelativePosition(point, localRep.doc)?.index, 3);
  localUndo.undo();
  assert.deepEqual([Y.createAbsolutePositionFromRelativePosition(point, localRep.doc)?.index, localRep.text.toString()], [4, "cat cat"]);

  // Compact table formatting acquires stable IDs; foreign body gets new epoch.
  const rawTbl = "|A|B|\n|---|---|\n|x|y|\n\ncat cat\n\nend";
  const afterTbl = "| A | B |\n| --- | --- |\n| x | y |\n\ncat cat\n\nnew";
  const tblDoc = openDocumentCrdt(rawTbl);
  const tblRange = { start: rawTbl.lastIndexOf("cat"), end: rawTbl.lastIndexOf("cat") + 3 };
  const tblLegacy = tblDoc.pin(tblRange);
  const tblUpdated = tblDoc.advance(afterTbl);
  assert.equal(tblUpdated.move(tblRange).range.start, afterTbl.lastIndexOf("cat"));
  assert.equal(tblUpdated.locate(tblLegacy.relative)?.range.start, afterTbl.lastIndexOf("cat"));
  const foreign = openDocumentCrdt("entirely different", tblUpdated.encode());
  assert.notEqual(foreign.epoch, tblUpdated.epoch);
  assert.equal(foreign.locate(tblLegacy.relative), null);

  // Replacement keeps discussion, deletion detaches; CLI separator edits & independent insertions.
  for (const insert of ["dog", ""]) {
    assert.deepEqual(openDocumentCrdt("cat cat.").advance(`cat ${insert}.`, [{ from: 5, to: 8, insert }]).move({ start: 4, end: 7 })?.range ?? null, insert ? { start: 4, end: 7 } : null);
  }
  for (const [start, end] of [[0, 5], [3, 8]]) {
    const orig = openDocumentCrdt("cat\n\ncat");
    const second = orig.pin({ start: 5, end: 8 }).relative;
    const next = orig.advance("cat", sourceEdits(orig, "cat", [{ from: start, to: end, insert: "" }]));
    assert.equal(next.locate(second)?.range.start, start === 0 ? 0 : undefined);
    const rem = next.pin({ start: 0, end: 3 }).relative;
    assert.equal(next.advance("cat\n\ncat", sourceEdits(next, "cat\n\ncat", [{ from: 0, to: 0, insert: "cat\n\n" }])).locate(rem)?.range.start, 5);
  }
  for (const offsets of [[0, 5], [5, 0]]) {
    const orig = openDocumentCrdt("cat\n\ncat");
    const pins = [0, 5].map((s) => orig.pin({ start: s, end: s + 3 }).relative);
    const text = "cat\n\ncat\n\ncat\n\ncat";
    const cold = openDocumentCrdt(text, orig.advance(text, sourceEdits(orig, text, offsets.map((from) => ({ from, to: from, insert: "cat\n\n" })))).encode());
    assert.deepEqual(pins.map((p) => cold.locate(p)?.range.start), [5, 15]);
  }

  // Surviving sibling in paragraph/list/table keeps identity when identical sibling is deleted.
  for (const [raw, next, path] of [
    ["cat\n\ncat", "cat", []],
    ["- cat\n- cat", "- cat", [0]],
    ["|pet|\n|---|\n|cat|\n|cat|", "|pet|\n|---|\n|cat|", [0]],
  ]) {
    for (const first of [true, false]) {
      const sDoc = openDocumentCrdt(raw);
      const pin = sDoc.pin({ start: raw.lastIndexOf("cat"), end: raw.lastIndexOf("cat") + 3 }).relative;
      const { root } = replica(sDoc);
      const beforeId = liveIdentity(root);
      const container = path.reduce((node, idx) => node.get(idx), root);
      container.delete(container.length - (first ? 2 : 1), 1);
      const cold = openDocumentCrdt(next, sDoc.advance(next, new LiveDocumentEdits(beforeId, liveIdentity(root)).edits).encode());
      assert.equal(cold.locate(pin)?.range.start, first ? next.lastIndexOf("cat") : undefined);
    }
  }

  // Retained passage transfers across container types; deleted copy never adopts surviving sibling.
  const quote = "选中句子保留。";
  for (const [b, a] of [
    [`前文。${quote}`, `改写前文。\n\n${quote}`], [`第一段。\n\n${quote}`, `第一段。${quote}`],
    [quote, `> ${quote}`], [quote, `- ${quote}`], [quote, `## ${quote}`],
    [`${quote}${quote}`, `${quote}\n\n${quote}`], [`${quote}\n\n${quote}`, `${quote}${quote}`],
    [`🐈 ${quote.repeat(2)}`, `> 🐈 ${quote}**${quote}**`],
  ]) {
    for (const live of [false, true]) {
      const orig = openDocumentCrdt(b);
      const s = b.lastIndexOf(quote); const range = { start: s, end: s + quote.length }; const pin = orig.pin(range);
      const { root } = replica(orig); const oldId = liveIdentity(root);
      const changed = replica(openDocumentCrdt(a));
      root.delete(0, root.length); root.insert(0, changed.root.toArray().map((n) => n.clone()));
      const next = orig.advance(a, live ? new LiveDocumentEdits(oldId, liveIdentity(root)).edits : []);
      const moved = next.move(range, pin);
      const aAt = a.lastIndexOf(quote);
      assert.equal(moved?.range.start, aAt);
      assert.deepEqual(openDocumentCrdt(a, next.encode()).locate(moved.passage.relative)?.range, { start: aAt, end: aAt + quote.length });
    }
  }

  const delDoc = openDocumentCrdt("cat\n\ncat\n\nend");
  const delRange = { start: 0, end: 3 }; const delPin = delDoc.pin(delRange);
  const delRep = replica(delDoc); const delOld = liveIdentity(delRep.root);
  delRep.root.delete(0, 1); delRep.root.get(1).get(0).insert(3, "!");
  const delNext = delDoc.advance("cat\n\nend!", new LiveDocumentEdits(delOld, liveIdentity(delRep.root)).edits);
  assert.equal(delNext.locate(delPin.relative), null);
  assert.equal(passageTransition({ document: delNext, previousBody: delDoc.markdown, nextBody: delNext.markdown })(delRange, delPin), null);

  const ambig = openDocumentCrdt("old cat cat");
  const ambigRanges = [4, 8].map((start) => ({ start, end: start + 3 }));
  const ambigPins = ambigRanges.map((r) => ambig.pin(r));
  const ambigNext = ambig.advance("new\n\ncat");
  for (const [i, r] of ambigRanges.entries()) assert.equal(ambigNext.move(r, ambigPins[i]), null);
});

test("selection consistency across 64 paragraph-split matrices, long documents, and distinct surrounding paragraphs", () => {
  let cases = 0;
  for (const word of ["cat", "续费", "🐈", "a+b"]) {
    for (const prefix of ["", "## ", "> ", "- "]) {
      for (const suffix of ["", "\n\nclosing"]) {
        for (const remove of [true, false]) {
          const before = `alpha ${word}\n\nbeta ${word}${suffix}`;
          const at = before.lastIndexOf(word);
          const after = `alpha\n\n${prefix}${word}\n\nbeta${remove ? "" : ` ${word}`}${suffix}`;
          const operations = [{ from: 5, to: 6, insert: `\n\n${prefix}` }];
          if (remove) operations.push({ from: at - 1, to: at + word.length, insert: "" });
          const expected = remove ? null : { start: after.lastIndexOf(word), end: after.lastIndexOf(word) + word.length };
          const [snapRes, opsRes] = [[], operations].map((ops) => projectPassage(before, after, word, ops));
          assert.deepEqual(snapRes, expected);
          assert.deepEqual(opsRes, expected);
          cases += 1;
        }
      }
    }
  }
  assert.equal(cases, 64);

  for (const text of ["段落文字内容。".repeat(5000), "a".repeat(14000), "long paragraph\n\n".repeat(2100)]) {
    const before = `old start\n\n${text}选中句子\n\nold end`;
    const after = before.replace("old start", "changed start earlier").replace("old end", "new ending");
    const start = after.indexOf("选中句子");
    const changes = [{ from: 0, to: 9, insert: "changed start earlier" }, { from: before.length - 7, to: before.length, insert: "new ending" }];
    for (const ops of [[], changes]) assert.deepEqual(projectPassage(before, after, "选中句子", ops), { start, end: start + 4 });
  }

  for (const [after, change, expected] of [
    ["alpha \n\nbeta cat", { from: 6, to: 9, insert: "" }, { start: 13, end: 16 }],
    ["alpha cat\n\nbeta dog", { from: 16, to: 19, insert: "dog" }, { start: 16, end: 19 }],
    ["alpha cat\n\nbeta ", { from: 16, to: 19, insert: "" }, null],
  ]) {
    for (const ops of [[], [change]]) assert.deepEqual(projectPassage("alpha cat\n\nbeta cat", after, "cat", ops), expected);
  }
  assert.equal(projectPassage("cat cat", "cat", "cat", []), null);
});
