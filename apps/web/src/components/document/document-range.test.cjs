const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();
const { documentRequest, directedRange, selectedText, pinDocumentRange } = require("./document-range.ts");
const { parseDocumentTransactionRequest } = require("@xmatrix/protocol");

function fixture(parts) {
  let offset = 0;
  const fragments = parts.map((body, i) => ({ kind: "flow", body, blockId: "b" + i, from: 0, to: body.length }));
  const blocks = fragments.map(({ blockId, body }) => {
    const start = offset;
    const end = start + body.length;
    offset = end + 2;
    return { blockId, start, end, editable: true, hasAttachments: false };
  });
  const text = parts.join("\n\n");
  const windowToken = { firstBlockId: "b0", lastBlockId: blocks.at(-1).blockId, totalChars: text.length, contentRevision: 2 };
  const view = { text, totalChars: text.length, channelId: "flow-a", blocks, contentRevision: 2, windowToken };
  return { view, fragments };
}

test("equivalent UTF-16 selections over different storage boundaries produce the same edit", () => {
  const paras = ["甲乙", "丙丁", "e\u0301🙌", "Z"];
  const source = paras.join("\n\n");
  for (let mask = 0; mask < 8; ++mask) {
    const pieces = [paras[0]];
    for (let i = 1; i < paras.length; ++i) {
      if (mask & (1 << (i - 1))) pieces.push(paras[i]);
      else pieces[pieces.length - 1] += "\n\n" + paras[i];
    }
    const { view, fragments } = fixture(pieces);
    const offsets = view.blocks.flatMap(b => Array.from({ length: b.end - b.start + 1 }, (_, i) => b.start + i));
    for (const from of offsets) for (const to of offsets) {
      if (to <= from) continue;
      const selection = fragments.flatMap((frag, i) => {
        const { start, end } = view.blocks[i];
        return end < from || start > to ? [] : [{ ...frag, from: Math.max(0, from - start), to: Math.min(end, to) - start }];
      });
      for (const backwards of [true, false]) {
        const data = { fragments: selection, backwards };
        const req = documentRequest(view, data, "X", "op");
        assert.deepEqual(parseDocumentTransactionRequest(req), req);
        assert.equal(req.spans.length, 1);
        const [span] = req.spans;
        assert.equal(span.from, from);
        assert.equal(span.to, to);
        assert.equal(span.expectedText, source.slice(from, to));
        assert.equal(directedRange(data).quote, source.slice(from, to));
        assert.equal(directedRange(data).anchor.blockId, backwards ? selection.at(-1).blockId : selection[0].blockId);
      }
    }
  }
});

test("a changed, omitted, protected or ambiguous source cannot generate a partial edit", () => {
  const { view, fragments } = fixture(["A", "B", "C"]);
  const data = { fragments, backwards: false };
  for (const change of [{ editable: false }, { hasAttachments: true }, { transclusions: [{ tokenStart: 0, tokenEnd: 1 }] }]) {
    const blocks = view.blocks.map((block, i) => i === 1 ? { ...block, ...change } : block);
    assert.equal(documentRequest({ ...view, blocks }, data, "!", "op"), null);
  }
  assert.equal(documentRequest(view, { fragments: [fragments[0], fragments[2]] }, "!", "op"), null);
  for (const mismatch of [{ firstBlockId: "old" }, { lastBlockId: "old" }, { totalChars: 1 }]) {
    assert.equal(documentRequest({ ...view, windowToken: { ...view.windowToken, ...mismatch } }, data, "!", "op"), null);
  }
  assert.equal(documentRequest({ ...view, contentRevision: 3 }, data, "!", "op"), null);
  assert.equal(documentRequest({ ...view, text: view.text.replace("B", "D") }, data, "!", "op"), null);
});

test("only the exact quoted range can be pinned for a directed comment", () => {
  const { view, fragments } = fixture(["ab", "cd", "ab", "cd"]);
  const range = directedRange({ fragments: fragments.slice(2), backwards: true });
  assert.deepEqual(pinDocumentRange(view, range), { ...range, windowToken: view.windowToken });
  assert.equal(pinDocumentRange({ ...view, text: view.text.slice(0, -1) + "x" }, range), null);
  assert.equal(pinDocumentRange(view, { ...range, anchor: { blockId: "b2", charOffset: 8 } }), null);
});

test("the Page remains a distinct source with absolute offsets, including multiple placements", () => {
  const hostBody = "Hello page:page page:page";
  const { view, fragments } = fixture([hostBody]);
  fragments[0].to = 5;
  view.blocks[0].transclusions = [
    { pageId: "page", tokenStart: 6, tokenEnd: 15 }, { pageId: "page", tokenStart: 16, tokenEnd: hostBody.length },
  ];
  const page = { kind: "page", pageId: "page", spaceId: "space", placementId: "one", hostBlockId: "b0", hostBody,
    sourceStart: 18, body: "A😀B", from: 1, to: 3, revision: 7 };
  const data = { fragments: [...fragments, page, { ...page, occurrence: 1, placementId: "two", from: 3, to: 4 }], backwards: true };
  assert.equal(selectedText(data), "Hello\n\n😀\n\nB");
  assert.equal(directedRange(data), null);
  for (const changed of [{ hostBlockId: "missing" }, { pageId: "another" }, { occurrence: 2 }, { section: "other" }, { hostBody: "Other" }, { sourceStart: -1 }]) {
    assert.equal(documentRequest(view, { ...data, fragments: [...fragments, { ...page, ...changed }] }, "x", "op"), null);
  }
  const request = documentRequest(view, data, "x", "op");
  assert.deepEqual(parseDocumentTransactionRequest(request), request);
  assert.deepEqual(request.spans.slice(1).map(s => s.placement.tokenStart), [6, 16]);
  assert.deepEqual(request.spans.map(s => [s.placementId, s.from, s.to, s.expectedText]),
    [[undefined, 0, 5, "Hello"], ["one", 19, 21, "😀"], ["two", 21, 22, "B"]]);
});
