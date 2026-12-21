const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { DecorationSet } = require("prosemirror-view");
const { markdownToPageDoc } = require("@xmatrix/protocol/page-document");
const { editableMarkdownOf, markdownCursorOffsetsOf } = require("./live-block-editor-helpers.ts");
const { findAnchorQuoteRange } = require("./reduction-request.ts");
const { liveBlockCommentDecorationList } = require("./live-block-comments.tsx");

function buildCommentDecorations(doc, anchor, visualLinePosById) {
  const decs = DecorationSet.create(
    doc,
    liveBlockCommentDecorationList(
      doc,
      [{ anchor, element: { nodeType: 1 } }],
      { current: null },
      visualLinePosById,
    ),
  ).find();
  return {
    highlight: decs.find((d) => d.from < d.to),
    widget: decs.find((d) => d.from === d.to),
  };
}

test("cached comment decorations can be applied twice on the same doc (WEB-18)", () => {
  const doc = markdownToPageDoc("hello world");
  const body = editableMarkdownOf(doc);
  const start = body.indexOf("hello");
  assert.ok(start >= 0);
  const cache = { current: null };
  const mounts = [{
    anchor: {
      commentMessageId: "c1",
      quote: "hello",
      range: { start, end: start + "hello".length },
    },
    element: { nodeType: 1 },
  }];

  const first = liveBlockCommentDecorationList(doc, mounts, cache);
  assert.equal(first.length, 2, "an inline passage draws a highlight and a slot widget");
  const consumed = first.slice();
  DecorationSet.create(doc, consumed);
  assert.throws(
    () => DecorationSet.create(doc, consumed),
    TypeError,
    "DecorationSet.create nulls slots it moves into child nodes",
  );

  const second = liveBlockCommentDecorationList(doc, mounts, cache);
  assert.equal(second.length, 2);
  assert.doesNotThrow(() => DecorationSet.create(doc, second));
  const drawn = DecorationSet.create(doc, liveBlockCommentDecorationList(doc, mounts, cache)).find();
  assert.equal(drawn.length, 2);
});

test("liveBlockCommentDecorationList mounts mid-paragraph widgets at the exact visual line end", () => {
  const bodyText = "正在排查前端状态机、请求链路与 Hub 历史查询路径，确认卡死或超长阻塞的根因。";
  const doc = markdownToPageDoc(bodyText);
  const body = editableMarkdownOf(doc);
  const start = body.indexOf("前端状态机");
  const end = start + "前端状态机".length;
  const lineEndMarkdownOffset = body.indexOf("阻塞的根因");
  assert.ok(start >= 0 && lineEndMarkdownOffset > end);

  const mounts = [{
    anchor: {
      commentMessageId: "c-visual",
      quote: "前端状态机",
      range: { start, end },
    },
    element: { nodeType: 1 },
  }];

  // Without visual-line break -> mounts after the paragraph (doc.content.size).
  const unsplit = DecorationSet.create(
    doc,
    liveBlockCommentDecorationList(doc, mounts, { current: null }),
  ).find();
  const unsplitWidget = unsplit.find((d) => d.from === d.to);
  assert.ok(unsplitWidget);
  assert.equal(unsplitWidget.from, doc.content.size);

  // With measured mid-paragraph visual-line break -> mounts inside <p> right at lineEndPos.
  const lineEndPmPos = 1 + lineEndMarkdownOffset;
  const split = DecorationSet.create(
    doc,
    liveBlockCommentDecorationList(doc, mounts, { current: null }, new Map([["c-visual", lineEndPmPos]])),
  ).find();
  const splitWidget = split.find((d) => d.from === d.to);
  assert.ok(splitWidget);
  assert.equal(splitWidget.from, lineEndPmPos);
  assert.ok(splitWidget.from < doc.content.size - 1);
});

test("multi-paragraph and heading comment anchors mount beneath the final textblock without splitting headings", () => {
  const { canSplitProseMirrorTextblock, resolveEndTextblockForRange } = require("./prosemirror-inline-comment-layout.ts");

  const multiDoc = markdownToPageDoc("First paragraph alpha.\n\nSecond paragraph beta.");
  const multiBody = editableMarkdownOf(multiDoc);
  const start = multiBody.indexOf("alpha");
  const end = multiBody.indexOf("beta") + "beta".length;
  const multiMounts = [{
    anchor: { commentMessageId: "c-multi", quote: multiBody.slice(start, end), range: { start, end } },
    element: { nodeType: 1 },
  }];
  const multiDecs = DecorationSet.create(
    multiDoc,
    liveBlockCommentDecorationList(multiDoc, multiMounts, { current: null }),
  ).find();
  const multiWidget = multiDecs.find((d) => d.from === d.to);
  assert.ok(multiWidget);
  assert.equal(multiWidget.from, multiDoc.content.size, "multi-paragraph comment must mount after the second paragraph, not between paragraphs");

  const endResolved = resolveEndTextblockForRange(multiDoc, 1, multiDoc.content.size - 1);
  assert.ok(endResolved && endResolved.parent.textContent.includes("Second paragraph"));

  assert.equal(canSplitProseMirrorTextblock("paragraph"), true);
  assert.equal(canSplitProseMirrorTextblock("heading"), false);
  assert.equal(canSplitProseMirrorTextblock("code_block"), false);

  const headingDoc = markdownToPageDoc("# Long heading with comment target");
  const headingBody = editableMarkdownOf(headingDoc);
  const hStart = headingBody.indexOf("Long");
  const hEnd = hStart + "Long".length;
  const headingDecs = DecorationSet.create(
    headingDoc,
    liveBlockCommentDecorationList(
      headingDoc,
      [{ anchor: { commentMessageId: "c-h1", quote: "Long", range: { start: hStart, end: hEnd } }, element: { nodeType: 1 } }],
      { current: null },
      new Map([["c-h1", 10]]),
    ),
  ).find();
  const headingWidget = headingDecs.find((d) => d.from === d.to);
  assert.ok(headingWidget);
  assert.equal(headingWidget.from, headingDoc.content.size, "heading comments stay intact beneath the heading");
});

test("inline comments after numbered/bulleted headings and inside deep nested lists highlight and mount inline instead of falling back to doc_end", () => {
  const md = [
    "### 1. 我们其他业务目前的做法",
    "",
    "- 第一层项目",
    "  - 第二层项目",
    "    1. **全链路方案**：",
    "       - **省钱 CF Business 月费（独立域名 + 免费 Cloudflare for SaaS + L4 透传）**：说明正文。",
    "         1. 100ms 延迟实测。",
    "  - 后续同级项目",
    "",
    "### 2. 收尾说明",
    "",
    "（以上分析仅读取 Memory，未修改任何 Page。）",
  ].join("\n");
  const doc = markdownToPageDoc(md);
  const body = editableMarkdownOf(doc);

  for (const needle of ["独立域名", "100ms"]) {
    let from = -1;
    let to = -1;
    doc.descendants((node, pos) => {
      if (from >= 0) return false;
      if (node.isText && node.text?.includes(needle)) {
        const idx = node.text.indexOf(needle);
        from = pos + idx;
        to = from + needle.length;
        return false;
      }
    });
    assert.ok(from > 0 && to > from, `expected ProseMirror range for ${needle}`);

    const offsets = markdownCursorOffsetsOf(doc, from, to, to);
    assert.ok(offsets.selectionEnd > offsets.selectionStart, `markdownCursorOffsetsOf collapsed for ${needle}`);
    const range = findAnchorQuoteRange(offsets.markdown, needle, {
      start: offsets.selectionStart,
      end: offsets.selectionEnd,
    });
    assert.ok(range, `findAnchorQuoteRange failed for ${needle}`);
    assert.equal(body.slice(range.start, range.end), needle);

    const { highlight, widget } = buildCommentDecorations(doc, { commentMessageId: "__draft__", quote: needle, range });
    assert.ok(highlight, `expected inline highlight decoration for ${needle}`);
    assert.equal(highlight.from, from);
    assert.equal(highlight.to, to);
    assert.ok(widget, `expected comment slot widget for ${needle}`);
    assert.ok(
      widget.from < doc.content.size,
      `comment widget for ${needle} must mount beneath its owning list item, not fall back to doc_end (${doc.content.size})`,
    );
    assert.ok(widget.from >= to, `comment widget must mount after highlighted passage for ${needle}`);
  }
});

test("table header/body cell comments mount directly after the owning table_row as a full-width comment row", () => {
  const {
    resolveProseMirrorCommentHost,
    resolveProseMirrorCommentSlotContainer,
    resolveProseMirrorInlineCommentPlacement,
    resolveProseMirrorInlineCommentWidgetDom,
  } = require("./prosemirror-inline-comment-layout.ts");

  const md = [
    "| 公章编码（13 位） | 公章类型 | 当前状态 |",
    "| --- | --- | --- |",
    "| `3101040363511` | 单位公章 | 已备案 |",
    "| `3101040363513` | 发票专用章 | 已备案（待本人确认是否随同遗失） |",
    "",
    "- **招行开户支行**：招商银行上海分行上海徐家汇支行。",
  ].join("\n");
  const doc = markdownToPageDoc(md);
  const body = editableMarkdownOf(doc);

  const rowAfterPositions = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "table_row") {
      rowAfterPositions.push(pos + node.nodeSize);
      return false;
    }
  });
  assert.equal(rowAfterPositions.length, 3, "expected header + 2 body rows");

  const cases = [
    { needle: "当前状态", expectedRowAfter: rowAfterPositions[0] },
    { needle: "单位公章", expectedRowAfter: rowAfterPositions[1] },
    { needle: "（待本人确认是否随同遗失）", expectedRowAfter: rowAfterPositions[2] },
  ];

  for (const { needle, expectedRowAfter } of cases) {
    const start = body.indexOf(needle);
    assert.ok(start >= 0, `expected ${needle} in markdown body`);
    const end = start + needle.length;
    const { highlight, widget } = buildCommentDecorations(
      doc,
      { commentMessageId: `c-${needle}`, quote: needle, range: { start, end } },
      new Map([[`c-${needle}`, 1]]),
    );
    assert.ok(highlight, `expected inline highlight for ${needle}`);
    assert.ok(widget, `expected comment widget for ${needle}`);
    assert.equal(
      widget.from,
      expectedRowAfter,
      `table cell comment for ${needle} must mount directly after its owning table_row (${expectedRowAfter}), not at table end`,
    );
    assert.equal(
      doc.resolve(widget.from).parent.type.name,
      "table",
      `comment widget parent for ${needle} must be table (<tbody>), never table_row or table_cell`,
    );

    // Direct PageEditor placement contract (same shared resolver).
    const host = resolveProseMirrorCommentHost(doc, highlight.from, highlight.to);
    assert.ok(host);
    assert.equal(host.inTable, true);
    assert.equal(host.tableColSpan, 3);
    assert.equal(host.canSplit, false);
    assert.equal(host.hostAfterPos, expectedRowAfter);
    const placement = resolveProseMirrorInlineCommentPlacement(
      doc,
      { from: highlight.from, to: highlight.to },
      highlight.to,
    );
    assert.equal(placement.mode, "inline_passage");
    assert.equal(placement.splitInline, false);
    assert.equal(placement.slotPos, expectedRowAfter);
    assert.deepEqual(placement.tableRow, { colSpan: 3 });
  }

  // Table nested inside a blockquote mounts directly after its owning table_row inside table.
  const nestedDoc = markdownToPageDoc("> | Col A | Col B |\n> | --- | --- |\n> | Cell text | Other |\n> | Row 2 | End |\n>\n> Trailing quote line.");
  const nestedRowAfter = [];
  let cellFrom = -1;
  let cellTo = -1;
  nestedDoc.descendants((node, pos) => {
    if (node.type.name === "table_row") nestedRowAfter.push(pos + node.nodeSize);
    if (node.isText && node.text?.includes("Cell text")) {
      cellFrom = pos;
      cellTo = pos + node.text.length;
    }
  });
  assert.equal(nestedRowAfter.length, 3);
  assert.ok(cellFrom > 0 && cellTo > cellFrom);
  const nestedHost = resolveProseMirrorCommentHost(nestedDoc, cellFrom, cellTo);
  assert.ok(nestedHost);
  assert.equal(nestedHost.inTable, true);
  assert.equal(nestedHost.tableColSpan, 2);
  assert.equal(nestedHost.hostAfterPos, nestedRowAfter[1]);
  assert.equal(nestedDoc.resolve(nestedHost.hostAfterPos).parent.type.name, "table");

  // Widget DOM helper wraps a persistent portal slotDiv in <tr data-table-comment-row><td colspan=N><div data-table-comment-sticky>.
  const makeFakeEl = (tag) => {
    const el = {
      tagName: tag.toUpperCase(),
      dataset: {},
      attributes: {},
      children: [],
      parentNode: null,
      colSpan: 1,
      setAttribute(k, v) { this.attributes[k] = String(v); },
      appendChild(child) {
        child.parentNode = el;
        this.children.push(child);
        return child;
      },
    };
    return el;
  };
  const fakeDoc = { createElement: (tag) => makeFakeEl(tag) };
  const slotDiv = Object.assign(makeFakeEl("div"), { ownerDocument: fakeDoc });
  const trEl = resolveProseMirrorInlineCommentWidgetDom(slotDiv, { colSpan: 3 });
  assert.equal(trEl.tagName, "TR");
  assert.equal(trEl.dataset.inlineCommentSlot, "true");
  assert.equal(trEl.dataset.tableCommentRow, "true");
  assert.equal(trEl.children[0].tagName, "TD");
  assert.equal(trEl.children[0].colSpan, 3);
  assert.equal(trEl.children[0].dataset.tableCommentCell, "true");
  assert.equal(trEl.children[0].children[0].dataset.tableCommentSticky, "true");
  assert.equal(trEl.children[0].children[0].children[0], slotDiv);
  // Updating colSpan reuses the exact same shell and never re-appends slotDiv (preserving focus/IME).
  const trEl2 = resolveProseMirrorInlineCommentWidgetDom(slotDiv, { colSpan: 4 });
  assert.equal(trEl2, trEl);
  assert.equal(trEl2.children[0].colSpan, 4);
  assert.equal(trEl2.children[0].children[0].children.length, 1);

  // Container frame resolution for scrolled tables (top-level, inside blockquote, and inside list item).
  const makeNode = (tagName, classList = [], parentElement = null) => {
    const classSet = new Set(classList);
    const node = {
      tagName: tagName.toUpperCase(),
      parentElement,
      classList: { contains: (cls) => classSet.has(cls) },
      contains(target) {
        let cur = target;
        while (cur) {
          if (cur === node) return true;
          cur = cur.parentElement;
        }
        return false;
      },
      closest(selector) {
        const tags = selector.split(",").map((s) => s.trim().toUpperCase());
        let cur = node;
        while (cur) {
          if (tags.includes(cur.tagName)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
    };
    return node;
  };

  const viewDom = makeNode("div", ["ProseMirror"]);
  const topScroll = makeNode("div", ["message-table-scroll"], viewDom);
  const topTable = makeNode("table", ["message-table"], topScroll);
  const topSpan = makeNode("span", [], makeNode("td", [], makeNode("tr", [], makeNode("tbody", [], topTable))));
  assert.equal(resolveProseMirrorCommentSlotContainer(viewDom, topSpan, false), topScroll);

  const ul = makeNode("ul", [], viewDom);
  const li = makeNode("li", [], ul);
  const liContent = makeNode("div", [], li);
  const liScroll = makeNode("div", ["message-table-scroll"], liContent);
  const liTable = makeNode("table", ["message-table"], liScroll);
  const liSpan = makeNode("span", [], makeNode("td", [], makeNode("tr", [], makeNode("tbody", [], liTable))));
  assert.equal(
    resolveProseMirrorCommentSlotContainer(viewDom, liSpan, false),
    liScroll,
    "table inside list_item must align against its scroll viewport frame",
  );

  const p = makeNode("p", [], viewDom);
  const pSpan = makeNode("span", [], p);
  assert.equal(resolveProseMirrorCommentSlotContainer(viewDom, pSpan, true), p);
  assert.equal(resolveProseMirrorCommentSlotContainer(viewDom, pSpan, false), viewDom);
});

test("a caret on the previous line at a soft wrap does not add a glyph above the comment", () => {
  const { findProseMirrorVisualLineEndPos } = require("./prosemirror-inline-comment-layout.ts");
  const text = "示例可继续换行";
  const doc = markdownToPageDoc(text);
  const line = (top) => ({ top, bottom: top + 20, height: 20, left: 0, right: 14 });
  // The text starts at PM position 1. 继 is the first glyph of line two.
  const node = {
    nodeType: 3,
    nodeValue: text,
    ownerDocument: {
      createRange: () => ({
        setStart(_node, start) { this.start = start; },
        setEnd(_node, end) { this.end = end; },
        getClientRects() { return [line(this.start < 3 ? 0 : 25)]; },
      }),
    },
  };
  const view = {
    state: { doc },
    domAtPos: (pos) => ({ node, offset: pos - 1 }),
    coordsAtPos: (pos) => line(pos <= 4 ? 0 : 25),
  };
  assert.equal(findProseMirrorVisualLineEndPos(view, 2, text.length + 1, line(0)), 4);
  // On remeasurement the widget sits at the split. ProseMirror resolves
  // its forward edge to the paragraph, where the caret is on line one.
  const withWidget = {
    ...view,
    domAtPos: (pos, side) => pos === 4 && side === 1
      ? { node: { nodeType: 1 }, offset: 1 }
      : view.domAtPos(pos),
  };
  assert.equal(findProseMirrorVisualLineEndPos(withWidget, 2, text.length + 1, line(0)), 4);
});

test("liveBlockCommentDecorationList re-anchors inline across live partial delete, replacement, undo, and only drops on complete deletion", () => {
  const tracker = new Map();
  const initialBody = "- **模型网关**：昨夜调 1 次 `claude-fable-5-2`（Key `deepseek-v4.1-flash`），3h 前\n\nSecond paragraph.";
  const doc1 = markdownToPageDoc(initialBody);
  const md1 = editableMarkdownOf(doc1);
  const start = md1.indexOf("夜调 1 次");
  const end = md1.indexOf("，3h 前");
  const anchor = {
    commentMessageId: "c-reanchor",
    quote: "夜调 1 次 claude-fable-5-2（Key deepseek-v4.1-flash）",
    range: { start, end },
  };
  const mounts = [{ anchor, element: { nodeType: 1 } }];

  const decs1 = DecorationSet.create(doc1, liveBlockCommentDecorationList(doc1, mounts, { current: null }, undefined, tracker)).find();
  const hl1 = decs1.find((d) => d.from < d.to);
  const w1 = decs1.find((d) => d.from === d.to);
  assert.ok(hl1 && w1, "initial anchor must be highlighted inline");
  assert.ok(w1.from < doc1.content.size, "initial comment must sit under first paragraph, not bottom");

  // Step 1: Partial suffix delete (Daniel's exact repro) keeps comment pinned to surviving text under first paragraph.
  const partialBody = initialBody.replace("（Key `deepseek-v4.1-flash`）", "");
  const doc2 = markdownToPageDoc(partialBody);
  const decs2 = DecorationSet.create(doc2, liveBlockCommentDecorationList(doc2, mounts, { current: null }, undefined, tracker)).find();
  const hl2 = decs2.find((d) => d.from < d.to);
  const w2 = decs2.find((d) => d.from === d.to);
  assert.ok(hl2 && w2, "partial deletion must retain inline highlight and widget");
  assert.equal(doc2.textBetween(hl2.from, hl2.to, "", ""), "夜调 1 次 claude-fable-5-2");
  assert.ok(w2.from < doc2.content.size, "re-anchored comment must NOT fall to bottom of message block");

  // Step 2: Replace surviving phrase with new wording keeps comment pinned directly to the replacement text.
  const replacedBody = partialBody.replace("夜调 1 次 `claude-fable-5-2`", "改用 `gemini-4-neon`");
  const doc3 = markdownToPageDoc(replacedBody);
  const decs3 = DecorationSet.create(doc3, liveBlockCommentDecorationList(doc3, mounts, { current: null }, undefined, tracker)).find();
  const hl3 = decs3.find((d) => d.from < d.to);
  const w3 = decs3.find((d) => d.from === d.to);
  assert.ok(hl3 && w3, "full replacement must keep comment highlighted on replacement text");
  assert.equal(doc3.textBetween(hl3.from, hl3.to, "", ""), "改用 gemini-4-neon");
  assert.ok(w3.from < doc3.content.size, "replaced anchor must stay under first paragraph");

  // Step 3: Complete deletion with zero replacement gracefully falls back to doc end.
  const deletedBody = replacedBody.replace("改用 `gemini-4-neon`", "");
  const doc4 = markdownToPageDoc(deletedBody);
  const decs4 = DecorationSet.create(doc4, liveBlockCommentDecorationList(doc4, mounts, { current: null }, undefined, tracker)).find();
  assert.equal(decs4.find((d) => d.from < d.to), undefined, "complete deletion with zero replacement clears inline highlight");
  const w4 = decs4.find((d) => d.from === d.to);
  assert.ok(w4 && w4.from === doc4.content.size, "complete deletion falls back cleanly to block end");

  // Step 4: Undo back to original text immediately restores inline highlight & slot position.
  const decsUndo = DecorationSet.create(doc1, liveBlockCommentDecorationList(doc1, mounts, { current: null }, undefined, tracker)).find();
  const hlUndo = decsUndo.find((d) => d.from < d.to);
  const wUndo = decsUndo.find((d) => d.from === d.to);
  assert.ok(hlUndo && wUndo && wUndo.from < doc1.content.size, "undo must restore inline anchor immediately");
});

test("a draft keeps its tree selection through a formatting-only save, never another copy of the text", () => {
  const { createCommentSource } = require("./live-block-comment-source.ts");
  const compact = "| A | B |\n|---|---|\n| 1 | 2 |\n\n**字字**";
  const normalized = compact.replace("|---|---|", "| --- | --- |");
  const doc = markdownToPageDoc(compact);
  const from = doc.content.size - 2;
  const draft = createCommentSource(compact)(doc).draft("block", from, from + 1, false);
  assert.equal(draft.documentRange.anchor.charOffset, compact.lastIndexOf("字"));
  const saved = draft.projectSelection(normalized);
  assert.equal(saved.documentRange.anchor.charOffset, normalized.lastIndexOf("字"));
  assert.equal(saved.documentRange.quote, "字");
  assert.deepEqual(createCommentSource(normalized)(doc).editorRange(saved.range), { from, to: from + 1 });
  assert.equal(draft.projectSelection(compact.replace("字字", "字乙")), null);
});

test("a detached comment mounts its card without highlighting a surviving duplicate", () => {
  const doc = markdownToPageDoc("second cat");
  const { highlight, widget } = buildCommentDecorations(doc, { commentMessageId: "c", quote: "cat", detached: true });
  assert.ok(widget);
  assert.equal(highlight, undefined);
});

test("a durable highlight never searches the text when its revision is stale", () => {
  const doc = markdownToPageDoc("cat");
  const { highlight, widget } = buildCommentDecorations(doc, {
    commentMessageId: "durable", exactRange: true, quote: "cat", range: { start: 4, end: 7 },
  });
  assert.equal(highlight, undefined);
  assert.ok(widget);
});

test("Flow and Memory share identical inline highlight, table-row, visual-line split, and detached fallback placements", () => {
  const { EditorState } = require("prosemirror-state");
  const Y = require("yjs");
  const { buildPageInlineCommentDecorations } = require("../pages/page-inline-comments.tsx");
  const md = "| A | B |\n|---|---|\n| row1 | **JetBrains 续费** |\n\nFirst paragraph with **target** word and trailing text.";
  const doc = markdownToPageDoc(md);
  const body = editableMarkdownOf(doc);
  const cellRange = { start: body.indexOf("JetBrains 续费"), end: body.indexOf("JetBrains 续费") + "JetBrains 续费".length };
  const proseRange = { start: body.indexOf("target"), end: body.indexOf("target") + "target".length };

  const flowCell = buildCommentDecorations(doc, { commentMessageId: "c-cell", quote: "JetBrains 续费", range: cellRange });
  const flowProse = buildCommentDecorations(doc, { commentMessageId: "c-prose", quote: "target", range: proseRange }, new Map([["c-prose", flowCell.widget ? doc.content.size - 10 : 0]]));
  const flowDetached = buildCommentDecorations(doc, { commentMessageId: "c-det", quote: "target", detached: true });

  const state = EditorState.create({ doc });
  const fragment = new Y.Doc().getXmlFragment("prosemirror");
  const memDecs = (entry, lineMap = new Map()) => {
    const found = buildPageInlineCommentDecorations(state, fragment, [{ entry, element: { nodeType: 1 } }], null, lineMap).find();
    return { highlight: found.find((d) => d.from < d.to), widget: found.find((d) => d.from === d.to) };
  };
  const memCell = memDecs({ id: "c-cell", key: "c-cell", isDraft: false, blockId: "", quote: "JetBrains 续费", anchor: { quote: "JetBrains 续费", range: cellRange } });
  const memProse = memDecs({ id: "c-prose", key: "c-prose", isDraft: false, blockId: "", quote: "target", anchor: { quote: "target", range: proseRange } }, new Map([["c-prose", doc.content.size - 10]]));
  const memDetached = memDecs({ id: "c-det", key: "c-det", isDraft: false, blockId: "", quote: "target", anchor: { quote: "target", passage: { kind: "detached" } } });

  assert.deepEqual([flowCell.highlight.from, flowCell.highlight.to, flowCell.widget.from], [memCell.highlight.from, memCell.highlight.to, memCell.widget.from]);
  assert.deepEqual([flowProse.highlight.from, flowProse.highlight.to, flowProse.widget.from], [memProse.highlight.from, memProse.highlight.to, memProse.widget.from]);
  assert.equal(flowDetached.highlight, undefined);
  assert.equal(memDetached.highlight, undefined);
  assert.equal(flowDetached.widget.from, memDetached.widget.from);
});
