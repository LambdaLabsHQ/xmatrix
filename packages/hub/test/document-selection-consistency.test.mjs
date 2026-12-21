import assert from "node:assert/strict";
import test from "node:test";
import { openDocumentCrdt, sourceEdits } from "@xmatrix/db";
import { passageTransition } from "../../db/src/document-crdt.ts";

// Each case records an independently known deletion or retention. The
// snapshot path sees only the final body. It must not copy a sibling's pin.
function project(before, after, word, operations) {
  const doc = openDocumentCrdt(before);
  const start = before.lastIndexOf(word);
  const range = { start, end: start + word.length };
  const old = doc.pin(range);
  const edits = sourceEdits(doc, after, operations);
  const document = doc.advance(after, edits);
  const move = passageTransition({ previousBody: before, nextBody: after, document });
  const result = move(range, old);
  if (!result) return null;
  const cold = openDocumentCrdt(after, document.encode());
  assert.deepEqual(cold.locate(result.passage.relative)?.range, result.range);
  return result.range;
}

test("snapshots and range edits agree after a split changes the old paragraph index", () => {
  const errors = [];
  let wrong = 0, missed = 0, divergent = 0, cases = 0;
  for (const word of ["cat", "续费", "🐈", "a+b"]) {
    for (const prefix of ["", "## ", "> ", "- "]) {
      for (const suffix of ["", "\n\nclosing"]) {
        for (const remove of [true, false]) {
          const before = "alpha " + word + "\n\nbeta " + word + suffix;
          const at = before.lastIndexOf(word);
          const after = "alpha\n\n" + prefix + word + "\n\nbeta" + (remove ? "" : " " + word) + suffix;
          const operations = [{ from: 5, to: 6, insert: "\n\n" + prefix }];
          if (remove) operations.push({ from: at - 1, to: at + word.length, insert: "" });
          const expected = remove ? null : { start: after.lastIndexOf(word), end: after.lastIndexOf(word) + word.length };
          const pair = [[], operations].map(ops => project(before, after, word, ops));
          for (const actual of pair) {
            if (actual && (actual.start !== expected?.start || actual.end !== expected?.end)) wrong++;
            if (!actual && expected) missed++;
          }
          if (JSON.stringify(pair[0]) !== JSON.stringify(pair[1])) divergent++;
          if (pair.some(actual => JSON.stringify(actual) !== JSON.stringify(expected))) errors.push({ before, after, pair });
          cases++;
        }
      }
    }
  }
  assert.deepEqual({ cases, wrong, missed, divergent }, { cases: 64, wrong: 0, missed: 0, divergent: 0 },
    JSON.stringify({ cases, wrong, missed, divergent, example: errors[0] }));
});

test("distant edits leave the selected middle intact regardless of document length", () => {
  for (const text of ["段落文字内容。".repeat(5000), "a".repeat(14000), "long paragraph\n\n".repeat(2100)]) {
    const before = "old start\n\n" + text + "选中句子\n\nold end";
    const after = before.replace("old start", "changed start earlier").replace("old end", "new ending");
    const start = after.indexOf("选中句子");
    const changes = [{ from: 0, to: 9, insert: "changed start earlier" },
      { from: before.length - 7, to: before.length, insert: "new ending" }];
    for (const ops of [[], changes]) {
      assert.deepEqual(project(before, after, "选中句子", ops), { start, end: start + 4 });
    }
  }
});

test("a distinct surrounding paragraph identifies the surviving or replaced selection", () => {
  const before = "alpha cat\n\nbeta cat";
  for (const [after, change, expected] of [
    ["alpha \n\nbeta cat", { from: 6, to: 9, insert: "" }, { start: 13, end: 16 }],
    ["alpha cat\n\nbeta dog", { from: 16, to: 19, insert: "dog" }, { start: 16, end: 19 }],
    ["alpha cat\n\nbeta ", { from: 16, to: 19, insert: "" }, null],
  ]) {
    for (const ops of [[], [change]]) assert.deepEqual(project(before, after, "cat", ops), expected);
  }
  assert.equal(project("cat cat", "cat", "cat", []), null);
});
