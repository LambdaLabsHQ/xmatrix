"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const ReactDOMServer = require("react-dom/server");
const React = require("react");
const { installTypeScriptRequire } = require("./typescript-require.cjs");

installTypeScriptRequire();

const { EditorState } = require("prosemirror-state");
const { DecorationSet } = require("prosemirror-view");
const Y = require("yjs");
const { markdownToPageJson } = require("@xmatrix/protocol");
const { markdownToPageDoc, pageSchema } = require("@xmatrix/protocol/page-document");
const { buildPageInlineCommentDecorations } = require("../pages/page-inline-comments.tsx");
const { ChannelRowPreview, channelLiveAttentionSummary, resolveChannelRowJumpTarget } = require("./channel-row-preview");
const { PullRequestSlip } = require("./conversation-activity-row");
const { RemoteLiveInsertBlock } = require("./live-block-slots");
const {
  CommentPromoteButton,
  CommentResolveControls,
  CommentThreadFoldToggle,
} = require("../ui/comment-thread-primitives");
const { SelectionToolbarPopover } = require("../ui/selection-toolbar-popover");
const { PendingCommentAttachmentsStrip } = require("./comment-attachments");
const { MemoryRichDiffBlock } = require("./memory-diff-lines");
const { PageResolvingBadge } = require("../pages/page-comment-card");
const { ReaderLocaleContext } = require("../../lib/onboarding-locale");
const { applyCollaborativeSelectionsToHast } = require("./collaborative-selection.ts");
const {
  collectCommentGalleryItems,
  collectInlineCommentAttachmentPlaces,
  commentAttachmentOriginKey,
  isCommentImageAttachment,
  unplacedCommentAttachments,
} = require("./comment-attachment-helpers.ts");
const {
  countUnplacedAttachments,
  documentFileReference,
  documentMediaUrl,
  draftPictures,
  hasUnplacedAttachments,
  mediaEdge,
  removedInlineAttachments,
  sentPictures,
  unplacedAttachments,
  withoutPendingPictures,
} = require("./inline-attachments.ts");
const { channelPreviewModel, inlinePreviewSegments } = require("./inline-preview-markdown");
const { createCommentSource } = require("./live-block-comment-source.ts");
const { liveBlockCommentDecorationList } = require("./live-block-comments.tsx");
const { editableMarkdownOf, markdownCursorOffsetsOf } = require("./live-block-editor-helpers.ts");
const { MessageReferenceCatalogProvider } = require("./message-reference-catalog");
const { PAGE_DOC_COLLABORATIVE_CURSOR_TAG, pageJsonToHast, pageJsonToReadonlyHast } = require("./page-doc-hast.ts");
const {
  PAGE_DOC_COLLABORATIVE_CURSOR_TAG: RENDERER_CURSOR_TAG,
  renderPageHastToReact,
} = require("./page-doc-react-renderer.tsx");
const {
  canSplitProseMirrorTextblock,
  findProseMirrorVisualLineEndPos,
  resolveEndTextblockForRange,
  resolveProseMirrorCommentHost,
  resolveProseMirrorCommentSlotContainer,
  resolveProseMirrorInlineCommentPlacement,
  resolveProseMirrorInlineCommentWidgetDom,
} = require("./prosemirror-inline-comment-layout.ts");
const { findAnchorQuoteRange } = require("./reduction-request.ts");
const {
  MAX_DISCUSSION_QUOTE_CHARS,
  discussionQuote,
  discussionTitle,
  foldedDiscussionBody,
  quotedMessage,
} = require("./selection-discussion.ts");
const { SWIPE_COMMENT_THRESHOLD_PX, evaluateSwipeCommentGesture } = require("./swipe-comment-gesture.ts");

function buildCommentDecs(doc, anchor, visualLinePosById, tracker) {
  const decs = DecorationSet.create(
    doc,
    liveBlockCommentDecorationList(doc, [{ anchor, element: { nodeType: 1 } }], { current: null }, visualLinePosById, tracker),
  ).find();
  return { highlight: decs.find((d) => d.from < d.to), widget: decs.find((d) => d.from === d.to) };
}

function buildAnchoredHast(sample, selections) {
  const doc = markdownToPageJson(sample, { includeSourceSpans: true });
  const hast = pageJsonToHast(doc, new Set(), { count: 0 });
  const applied = applyCollaborativeSelectionsToHast(hast, selections, { rawSource: sample });
  return { hast, applied };
}

function renderPreview(channel, catalog = null, locale = "en") {
  return ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      ReaderLocaleContext.Provider,
      { value: locale },
      React.createElement(MessageReferenceCatalogProvider, { catalog }, React.createElement(ChannelRowPreview, { channel })),
    ),
  );
}

test("live-block comment decorations cover cache reuse, visual-line splits, headings, nested lists, and table rows", () => {
  // 1) Cache reuse without DecorationSet mutation crash (WEB-18)
  const doc1 = markdownToPageDoc("hello world");
  const cache = { current: null };
  const mounts = [{ anchor: { commentMessageId: "c1", quote: "hello", range: { start: 0, end: 5 } }, element: { nodeType: 1 } }];
  const first = liveBlockCommentDecorationList(doc1, mounts, cache);
  assert.equal(first.length, 2);
  const consumed = first.slice();
  DecorationSet.create(doc1, consumed);
  assert.throws(() => DecorationSet.create(doc1, consumed), TypeError);
  assert.equal(DecorationSet.create(doc1, liveBlockCommentDecorationList(doc1, mounts, cache)).find().length, 2);

  // 2) Visual-line split vs unsplit paragraph + soft-wrap caret boundary
  const lineDoc = markdownToPageDoc("正在排查前端状态机、请求链路与 Hub 历史查询路径，确认卡死或超长阻塞的根因。");
  const lineBody = editableMarkdownOf(lineDoc);
  const vStart = lineBody.indexOf("前端状态机");
  const vEnd = vStart + 5;
  const lineEndPm = 1 + lineBody.indexOf("阻塞的根因");
  const vAnchor = { commentMessageId: "cv", quote: "前端状态机", range: { start: vStart, end: vEnd } };
  assert.equal(buildCommentDecs(lineDoc, vAnchor).widget.from, lineDoc.content.size);
  assert.equal(buildCommentDecs(lineDoc, vAnchor, new Map([["cv", lineEndPm]])).widget.from, lineEndPm);

  const wrapText = "示例可继续换行";
  const wrapDoc = markdownToPageDoc(wrapText);
  const rect = (top) => ({ top, bottom: top + 20, height: 20, left: 0, right: 14 });
  const textNode = {
    nodeType: 3,
    nodeValue: wrapText,
    ownerDocument: {
      createRange: () => ({
        setStart(_n, s) { this.s = s; },
        setEnd(_n, e) { this.e = e; },
        getClientRects() { return [rect(this.s < 3 ? 0 : 25)]; },
      }),
    },
  };
  const baseView = {
    state: { doc: wrapDoc },
    domAtPos: (pos) => ({ node: textNode, offset: pos - 1 }),
    coordsAtPos: (pos) => rect(pos <= 4 ? 0 : 25),
  };
  assert.equal(findProseMirrorVisualLineEndPos(baseView, 2, wrapText.length + 1, rect(0)), 4);
  const widgetView = {
    ...baseView,
    domAtPos: (pos, side) => (pos === 4 && side === 1 ? { node: { nodeType: 1 }, offset: 1 } : baseView.domAtPos(pos)),
  };
  assert.equal(findProseMirrorVisualLineEndPos(widgetView, 2, wrapText.length + 1, rect(0)), 4);

  // 3) Multi-paragraph, heading non-split, and deep nested lists
  const multiDoc = markdownToPageDoc("First alpha.\n\nSecond beta.");
  const multiBody = editableMarkdownOf(multiDoc);
  assert.equal(
    buildCommentDecs(multiDoc, {
      commentMessageId: "cm",
      quote: multiBody.slice(multiBody.indexOf("alpha"), multiBody.indexOf("beta") + 4),
      range: { start: multiBody.indexOf("alpha"), end: multiBody.indexOf("beta") + 4 },
    }).widget.from,
    multiDoc.content.size,
  );
  assert.ok(resolveEndTextblockForRange(multiDoc, 1, multiDoc.content.size - 1).parent.textContent.includes("Second"));
  assert.deepEqual(
    [canSplitProseMirrorTextblock("paragraph"), canSplitProseMirrorTextblock("heading"), canSplitProseMirrorTextblock("code_block")],
    [true, false, false],
  );
  const hDoc = markdownToPageDoc("# Long heading");
  assert.equal(
    buildCommentDecs(hDoc, { commentMessageId: "ch", quote: "Long", range: { start: 2, end: 6 } }, new Map([["ch", 10]])).widget.from,
    hDoc.content.size,
  );

  const listMd = "### 1. 做法\n\n- 一\n  - 二\n    1. **方案**：\n       - **独立域名**：正文。\n         1. 100ms 实测。\n\n### 2. 收尾";
  const listDoc = markdownToPageDoc(listMd);
  const listBody = editableMarkdownOf(listDoc);
  for (const needle of ["独立域名", "100ms"]) {
    let from = -1;
    let to = -1;
    listDoc.descendants((n, pos) => {
      if (from < 0 && n.isText && n.text?.includes(needle)) {
        from = pos + n.text.indexOf(needle);
        to = from + needle.length;
        return false;
      }
      return from < 0;
    });
    const off = markdownCursorOffsetsOf(listDoc, from, to, to);
    const range = findAnchorQuoteRange(off.markdown, needle, { start: off.selectionStart, end: off.selectionEnd });
    assert.equal(listBody.slice(range.start, range.end), needle);
    const { highlight, widget } = buildCommentDecs(listDoc, { commentMessageId: "__draft__", quote: needle, range });
    assert.deepEqual([highlight.from, highlight.to], [from, to]);
    assert.ok(widget.from >= to && widget.from < listDoc.content.size);
  }

  // 4) Table row comments, nested blockquote tables, sticky DOM wrapper, and slot container resolution
  const tableMd = "| 编码 | 类型 | 状态 |\n| --- | --- | --- |\n| `1` | 单位公章 | 已备案 |\n| `2` | 发票章 | 待确认 |\n\n- 支行";
  const tDoc = markdownToPageDoc(tableMd);
  const tBody = editableMarkdownOf(tDoc);
  const rowEnds = [];
  tDoc.descendants((n, pos) => {
    if (n.type.name === "table_row") {
      rowEnds.push(pos + n.nodeSize);
      return false;
    }
    return true;
  });
  for (const [needle, expectedAfter] of [["状态", rowEnds[0]], ["单位公章", rowEnds[1]], ["待确认", rowEnds[2]]]) {
    const start = tBody.indexOf(needle);
    const { highlight, widget } = buildCommentDecs(
      tDoc,
      { commentMessageId: `c-${needle}`, quote: needle, range: { start, end: start + needle.length } },
      new Map([[`c-${needle}`, 1]]),
    );
    assert.equal(widget.from, expectedAfter);
    assert.equal(tDoc.resolve(widget.from).parent.type.name, "table");
    const host = resolveProseMirrorCommentHost(tDoc, highlight.from, highlight.to);
    assert.deepEqual([host.inTable, host.tableColSpan, host.canSplit, host.hostAfterPos], [true, 3, false, expectedAfter]);
    const place = resolveProseMirrorInlineCommentPlacement(tDoc, { from: highlight.from, to: highlight.to }, highlight.to);
    assert.deepEqual([place.mode, place.splitInline, place.slotPos, place.tableRow], ["inline_passage", false, expectedAfter, { colSpan: 3 }]);
  }

  const nestedDoc = markdownToPageDoc("> | A | B |\n> | --- | --- |\n> | Cell | X |\n> | R2 | Y |");
  const nestedRows = [];
  let cFrom = -1;
  let cTo = -1;
  nestedDoc.descendants((n, pos) => {
    if (n.type.name === "table_row") nestedRows.push(pos + n.nodeSize);
    if (n.isText && n.text?.includes("Cell")) {
      cFrom = pos;
      cTo = pos + n.text.length;
    }
    return true;
  });
  assert.equal(resolveProseMirrorCommentHost(nestedDoc, cFrom, cTo).hostAfterPos, nestedRows[1]);

  const makeEl = (tag) => ({
    tagName: tag.toUpperCase(),
    dataset: {},
    attributes: {},
    children: [],
    parentNode: null,
    colSpan: 1,
    setAttribute(k, v) { this.attributes[k] = String(v); },
    appendChild(ch) {
      ch.parentNode = this;
      this.children.push(ch);
      return ch;
    },
  });
  const slotDiv = Object.assign(makeEl("div"), { ownerDocument: { createElement: makeEl } });
  const trEl = resolveProseMirrorInlineCommentWidgetDom(slotDiv, { colSpan: 3 });
  assert.deepEqual([trEl.tagName, trEl.dataset.tableCommentRow, trEl.children[0].colSpan], ["TR", "true", 3]);
  assert.equal(resolveProseMirrorInlineCommentWidgetDom(slotDiv, { colSpan: 4 }), trEl);
  assert.equal(trEl.children[0].colSpan, 4);

  const makeNode = (tagName, classList = [], parentElement = null) => {
    const cls = new Set(classList);
    const node = {
      tagName: tagName.toUpperCase(),
      parentElement,
      classList: { contains: (c) => cls.has(c) },
      contains(t) {
        for (let cur = t; cur; cur = cur.parentElement) if (cur === node) return true;
        return false;
      },
      closest(sel) {
        const tags = sel.split(",").map((s) => s.trim().toUpperCase());
        for (let cur = node; cur; cur = cur.parentElement) if (tags.includes(cur.tagName)) return cur;
        return null;
      },
    };
    return node;
  };
  const viewDom = makeNode("div", ["ProseMirror"]);
  const liScroll = makeNode("div", ["message-table-scroll"], makeNode("div", [], makeNode("li", [], makeNode("ul", [], viewDom))));
  const liSpan = makeNode("span", [], makeNode("td", [], makeNode("tr", [], makeNode("tbody", [], makeNode("table", ["message-table"], liScroll)))));
  const pEl = makeNode("p", [], viewDom);
  const pSpan = makeNode("span", [], pEl);
  assert.equal(resolveProseMirrorCommentSlotContainer(viewDom, liSpan, false), liScroll);
  assert.equal(resolveProseMirrorCommentSlotContainer(viewDom, pSpan, true), pEl);
  assert.equal(resolveProseMirrorCommentSlotContainer(viewDom, pSpan, false), viewDom);
});

test("live-block comments re-anchor across edit/delete/undo, preserve formatting-only drafts, and match Memory placements", () => {
  const tracker = new Map();
  const initial = "- **网关**：昨夜调 1 次 `claude-5`（Key `deepseek`），3h 前\n\nSecond.";
  const doc1 = markdownToPageDoc(initial);
  const md1 = editableMarkdownOf(doc1);
  const anchor = {
    commentMessageId: "c-re",
    quote: "夜调 1 次 claude-5（Key deepseek）",
    range: { start: md1.indexOf("夜调 1 次"), end: md1.indexOf("，3h 前") },
  };
  const d1 = buildCommentDecs(doc1, anchor, undefined, tracker);
  assert.ok(d1.highlight && d1.widget.from < doc1.content.size);

  const partial = initial.replace("（Key `deepseek`）", "");
  const doc2 = markdownToPageDoc(partial);
  const d2 = buildCommentDecs(doc2, anchor, undefined, tracker);
  assert.equal(doc2.textBetween(d2.highlight.from, d2.highlight.to, "", ""), "夜调 1 次 claude-5");
  assert.ok(d2.widget.from < doc2.content.size);

  const replaced = partial.replace("夜调 1 次 `claude-5`", "改用 `gemini-4`");
  const doc3 = markdownToPageDoc(replaced);
  const d3 = buildCommentDecs(doc3, anchor, undefined, tracker);
  assert.equal(doc3.textBetween(d3.highlight.from, d3.highlight.to, "", ""), "改用 gemini-4");

  const doc4 = markdownToPageDoc(replaced.replace("改用 `gemini-4`", ""));
  const d4 = buildCommentDecs(doc4, anchor, undefined, tracker);
  assert.equal(d4.highlight, undefined);
  assert.equal(d4.widget.from, doc4.content.size);

  const dUndo = buildCommentDecs(doc1, anchor, undefined, tracker);
  assert.ok(dUndo.highlight && dUndo.widget.from < doc1.content.size);

  // Formatting-only save draft projection + detached/stale exactRange guards
  const compact = "| A | B |\n|---|---|\n| 1 | 2 |\n\n**字字**";
  const normalized = compact.replace("|---|---|", "| --- | --- |");
  const cDoc = markdownToPageDoc(compact);
  const from = cDoc.content.size - 2;
  const draft = createCommentSource(compact)(cDoc).draft("block", from, from + 1, false);
  const saved = draft.projectSelection(normalized);
  assert.equal(saved.documentRange.anchor.charOffset, normalized.lastIndexOf("字"));
  assert.deepEqual(createCommentSource(normalized)(cDoc).editorRange(saved.range), { from, to: from + 1 });
  const edited = draft.projectSelection(compact.replace("字字", "字乙"));
  assert.ok(edited && !edited.detached);
  assert.equal(edited.quote, "乙");
  assert.equal(edited.documentRange.anchor.charOffset, compact.replace("字字", "字乙").indexOf("乙"));
  const removed = draft.projectSelection(compact.replace("**字字**", ""));
  assert.ok(removed && removed.detached === true);
  assert.equal(removed.quote, "字");
  assert.deepEqual(removed.range, { start: 0, end: 0 });
  const dupBefore = "alpha cat\n\nbeta cat";
  const dupDoc = markdownToPageDoc(dupBefore);
  const dupDraft = createCommentSource(dupBefore)(dupDoc).draft("block", dupDoc.content.size - 4, dupDoc.content.size - 1, false);
  const dupDeleted = dupDraft.projectSelection("alpha cat");
  assert.ok(dupDeleted && dupDeleted.detached === true);
  assert.equal(dupDeleted.quote, "cat");

  assert.equal(buildCommentDecs(markdownToPageDoc("second cat"), { commentMessageId: "c", quote: "cat", detached: true }).highlight, undefined);
  assert.equal(
    buildCommentDecs(markdownToPageDoc("cat"), {
      commentMessageId: "d",
      exactRange: true,
      quote: "cat",
      range: { start: 4, end: 7 },
    }).highlight,
    undefined,
  );

  // Flow vs Memory parity
  const parityMd = "| A | B |\n|---|---|\n| r1 | **JetBrains 续费** |\n\nFirst **target** trailing.";
  const pDoc = markdownToPageDoc(parityMd);
  const pBody = editableMarkdownOf(pDoc);
  const cellRange = { start: pBody.indexOf("JetBrains 续费"), end: pBody.indexOf("JetBrains 续费") + 12 };
  const proseRange = { start: pBody.indexOf("target"), end: pBody.indexOf("target") + 6 };
  const flowCell = buildCommentDecs(pDoc, { commentMessageId: "cc", quote: "JetBrains 续费", range: cellRange });
  const flowProse = buildCommentDecs(pDoc, { commentMessageId: "cp", quote: "target", range: proseRange }, new Map([["cp", pDoc.content.size - 10]]));
  const flowDet = buildCommentDecs(pDoc, { commentMessageId: "cd", quote: "target", detached: true });

  const state = EditorState.create({ doc: pDoc });
  const frag = new Y.Doc().getXmlFragment("prosemirror");
  const memDecs = (entry, lineMap = new Map()) => {
    const found = buildPageInlineCommentDecorations(state, frag, [{ entry, element: { nodeType: 1 } }], null, lineMap).find();
    return { highlight: found.find((d) => d.from < d.to), widget: found.find((d) => d.from === d.to) };
  };
  const memCell = memDecs({ id: "cc", key: "cc", isDraft: false, blockId: "", quote: "JetBrains 续费", anchor: { quote: "JetBrains 续费", range: cellRange } });
  const memProse = memDecs(
    { id: "cp", key: "cp", isDraft: false, blockId: "", quote: "target", anchor: { quote: "target", range: proseRange } },
    new Map([["cp", pDoc.content.size - 10]]),
  );
  const memDet = memDecs({ id: "cd", key: "cd", isDraft: false, blockId: "", quote: "target", anchor: { quote: "target", passage: { kind: "detached" } } });

  assert.deepEqual([flowCell.highlight.from, flowCell.widget.from], [memCell.highlight.from, memCell.widget.from]);
  assert.deepEqual([flowProse.highlight.from, flowProse.widget.from], [memProse.highlight.from, memProse.widget.from]);
  assert.deepEqual([flowDet.highlight, memDet.highlight, flowDet.widget.from], [undefined, undefined, memDet.widget.from]);
});

test("page-doc-hast and page-doc-react-renderer preserve GFM AST parity, diff marks, anchors, math, and table slots", () => {
  const fullGfm = [
    "# Title",
    "",
    "Visit https://example.com/a，继续 **bold *it*** ~~old~~ `code`",
    "",
    "- [x] done",
    "- [ ] open",
    "",
    "| H1 | H2 |",
    "| :--- | ---: |",
    "| left | right |",
    "",
    "```norn run hourly",
    'say(@a, "hi")',
    "```",
    "",
    "```ts",
    "const x = 1;",
    "```",
    "",
    "![v.mp4](attachment:1)",
    "![i.png](attachment:2)",
    "",
    "<custom-tag>",
  ].join("\n");
  assert.equal(pageSchema.nodeFromJSON(markdownToPageJson(fullGfm)).eq(markdownToPageDoc(fullGfm)), true);

  const places = new Set();
  const nornRuns = { count: 0 };
  const hast = pageJsonToHast(markdownToPageJson(fullGfm, { includeSourceSpans: true }), places, nornRuns);
  assert.deepEqual([...places].sort((a, b) => a - b), [1, 2]);
  assert.equal(nornRuns.count, 1);
  assert.deepEqual(hast.children.map((n) => n.tagName), ["h1", "p", "ul", "table", "pre", "pre", "p", "pre"]);
  assert.equal(hast.children[1].children.find((c) => c.tagName === "a").properties.href, "https://example.com/a");
  assert.deepEqual(hast.children[2].children.map((li) => li.properties.dataChecked), ["true", "false"]);
  assert.equal(hast.children[4].properties.dataNornRunIndex, "0");
  assert.equal(hast.children[6].properties.dataPictureRow, "true");
  assert.equal(hast.children[7].properties.dataMarkdown, "");

  // Diff marks + diff_elided + dataChange
  const diffDoc = {
    type: "doc",
    content: [{
      type: "paragraph",
      attrs: { change: "edited" },
      content: [
        { type: "text", text: "Topic: ", marks: [{ type: "strong" }] },
        { type: "diff_elided", attrs: { chars: 42 } },
        { type: "text", text: "old", marks: [{ type: "deleted" }, { type: "code" }] },
        { type: "text", text: "new", marks: [{ type: "inserted" }, { type: "code" }] },
      ],
    }],
  };
  const diffHast = pageJsonToReadonlyHast(diffDoc);
  assert.equal(pageJsonToReadonlyHast(diffDoc), diffHast, "pageJsonToReadonlyHast memoizes by doc reference");
  assert.equal(diffHast.children[0].properties.dataChange, "edited");
  assert.deepEqual(diffHast.children[0].children.map((c) => c.tagName), ["strong", "xmatrix-diff-elided", "del", "ins"]);

  // Anchors on inline code, fenced code, and table rows
  const refSample = "先看 `page:ff60e734-c13d-5ce8-a559-8c4f8e4aefc4` 的说明。\n\n```md\n使用 `code` 语法\n```\n\n尾段。";
  const rStart = refSample.indexOf("page:");
  const cStart = refSample.indexOf("使用 `code` 语法");
  const anchored = buildAnchoredHast(refSample, [
    { start: rStart, end: rStart + 41, color: "#f2b632", kind: "anchor", commentId: "c-ref" },
    { start: cStart, end: cStart + 12, color: "#f2b632", kind: "anchor", commentId: "c-code" },
  ]);
  assert.equal(anchored.applied, true);
  assert.deepEqual(
    anchored.hast.children.map((n) => (n.tagName === "xmatrix-comment-slot" ? `slot:${n.properties.dataCommentIds}` : n.tagName)),
    ["p", "slot:c-ref", "pre", "slot:c-code", "p"],
  );

  // Links, math, cursor tag export, and table-row comment slots in React SSR
  const linkHast = pageJsonToHast(
    markdownToPageJson("[改动](#doc:b10) · [节](#section:retry) · [x](#other) · [bad](javascript:alert(1))", { includeSourceSpans: true }),
    new Set(),
    { count: 0 },
  );
  const linkHtml = ReactDOMServer.renderToStaticMarkup(React.createElement("div", null, renderPageHastToReact(linkHast, {})));
  assert.match(linkHtml, /<a href="#doc:b10"[^>]*>改动<\/a>/u);
  assert.match(linkHtml, /<a href="#section:retry"[^>]*>节<\/a>/u);
  assert.doesNotMatch(linkHtml, /target="_blank"|#other|javascript:/u);

  const connectorHast = pageJsonToHast(
    markdownToPageJson("[重新授权](xmatrix:connector/bingwebmaster)", { includeSourceSpans: true }),
    new Set(),
    { count: 0 },
  );
  const connectorButtonHtml = ReactDOMServer.renderToStaticMarkup(React.createElement("div", null,
    renderPageHastToReact(connectorHast, { onOpenInternalAppLink: () => true })));
  assert.match(connectorButtonHtml, /<button type="button" data-connector-embed-ref="bingwebmaster"[^>]*>重新授权<\/button>/u);
  const connectorSpanHtml = ReactDOMServer.renderToStaticMarkup(React.createElement("div", null,
    renderPageHastToReact(connectorHast, {})));
  assert.match(connectorSpanHtml, /<span data-connector-embed-ref="bingwebmaster"[^>]*>重新授权<\/span>/u);

  const mathHast = pageJsonToHast(markdownToPageJson("Graph $G_m$ and `$raw$`.\n\n$$T(m)$$\n", { includeSourceSpans: true }), new Set(), { count: 0 });
  const mathHtml = ReactDOMServer.renderToStaticMarkup(React.createElement("div", null, renderPageHastToReact(mathHast, {})));
  assert.match(mathHtml, /data-math-formula="inline"/u);
  assert.match(mathHtml, /data-math-formula="block"/u);
  assert.match(mathHtml, /<code>\$raw\$<\/code>/u);

  assert.equal(PAGE_DOC_COLLABORATIVE_CURSOR_TAG, "xmatrix-cursor");
  assert.equal(RENDERER_CURSOR_TAG, "xmatrix-cursor");
  assert.match(
    fs.readFileSync(path.join(__dirname, "workspace-shell-rich-message.tsx"), "utf8"),
    /import\s*\{[^}]*\bPAGE_DOC_COLLABORATIVE_CURSOR_TAG\b[^}]*\}\s*from\s*["']\.\/page-doc-hast["']/u,
  );

  const tblSample = "| 门槛 | 收益 |\n| --- | --- |\n| 500 粉 | ¥0.10 |\n| 无门槛 | 无上限 |";
  const tStart = tblSample.indexOf("500 粉");
  const tblAnchored = buildAnchoredHast(tblSample, [{ start: tStart, end: tStart + 5, color: "#f2b632", kind: "anchor", commentId: "c-r1" }]);
  const seen = [];
  const tblHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      "div",
      null,
      renderPageHastToReact(tblAnchored.hast, {
        renderInlineCommentSlot: (rawIds, colSpan) => {
          seen.push({ rawIds, colSpan });
          return React.createElement("tr", { "data-table-comment-row": "true" }, React.createElement("td", { colSpan }, rawIds));
        },
      }),
    ),
  );
  assert.deepEqual(seen, [{ rawIds: "c-r1", colSpan: 2 }]);
  assert.match(tblHtml, /<tr data-table-comment-row="true"><td colspan="2">c-r1<\/td><\/tr>/iu);
});

test("inline-preview-markdown, channel-row-preview, and jump target resolution handle marks, references, and attention", () => {
  assert.deepEqual(inlinePreviewSegments("say __this__ and *that* and `**code**` and ~~old~~ [**notes**](https://x.test)"), [
    { mark: "text", text: "say " },
    { mark: "strong", text: "this" },
    { mark: "text", text: " and " },
    { mark: "em", text: "that" },
    { mark: "text", text: " and " },
    { mark: "code", text: "**code**" },
    { mark: "text", text: " and " },
    { mark: "strike", text: "old" },
    { mark: "text", text: " " },
    { mark: "strong", text: "notes" },
  ]);
  assert.deepEqual(inlinePreviewSegments("a \\* b"), [{ mark: "text", text: "a * b" }]);
  assert.deepEqual(inlinePreviewSegments("**unclosed"), [{ mark: "text", text: "**unclosed" }]);
  assert.deepEqual(inlinePreviewSegments("***both***"), [{ mark: "strong", text: "both" }]);

  assert.equal(
    renderPreview({ lastMessage: { from: { label: "**claude:3**" }, bodyPreview: "### 修复 `edit:self` 更新" } }),
    "**claude:3**: <strong>修复 </strong><code>edit:self</code><strong> 更新</strong>",
  );
  assert.equal(
    renderPreview({ lastMessage: { from: { label: "a" }, bodyPreview: "- [x] **已修复** `p`" } }),
    "a: ☑ <strong>已修复</strong> <code>p</code>",
  );

  const pid = "01234567-89ab-4cde-8fab-0123456789ab";
  const cid = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const catalog = { pages: [{ pageId: pid, title: "发布计划" }], channels: [{ id: cid, name: "Planning" }] };
  const prev = (bodyPreview, cat) => renderPreview({ lastMessage: { from: { label: "xMatrix" }, bodyPreview } }, cat);
  assert.equal(prev(`**page:${pid}#plan (r4)** and \`channel:${cid}\``, catalog), "xMatrix: <strong>发布计划 › Section (r4)</strong> and <code>Planning</code>");
  assert.equal(prev(`page:${pid} and channel:${cid}`, { pages: [], channels: [] }), "xMatrix: Page and Channel");
  assert.equal(prev(`\`page:${pid.slice(0, 19)}...`), "xMatrix: `Page");
  assert.equal(prev(`page:${pid}`, { ...catalog, pages: [{ pageId: pid, title: "**R** <script>" }] }), "xMatrix: **R** &lt;script&gt;");

  assert.deepEqual(channelPreviewModel({ lastMessage: { from: { label: "Y" }, bodyPreview: "" }, topic: "T" }), { kind: "plain", text: "Y" });
  assert.deepEqual(channelPreviewModel({ topic: "T" }), { kind: "plain", text: "T" });
  assert.deepEqual(channelPreviewModel({}), { kind: "plain", text: "No messages yet" });
  assert.deepEqual(
    channelPreviewModel({ lastMessage: { from: { label: "D" }, bodyPreview: "```comment\ntarget: m-1\n```\n批注正文" } }),
    { kind: "rich", label: "D", body: "批注正文" },
  );

  assert.deepEqual(
    resolveChannelRowJumpTarget({
      channel: { id: "c1", attention: { lastMessageId: "m-men", lastMessageSequence: 4 }, lastMessage: { messageId: "m-tail", sequence: 9 } },
      hasUnreadMention: true,
    }),
    { messageId: "m-men", sequence: 4, includeUrlHash: true },
  );
  assert.deepEqual(
    resolveChannelRowJumpTarget({
      channel: {
        id: "c2",
        attention: { unreadAttentionCount: 1, lastMessageId: "m-rep", lastMessageSequence: 3, primaryTriggerKind: "reply" },
        lastMessage: { messageId: "m-tail", sequence: 7 },
      },
      hasUnreadMention: false,
    }),
    { messageId: "m-rep", sequence: 3, includeUrlHash: false },
  );
  assert.deepEqual(
    resolveChannelRowJumpTarget({ channel: { id: "c3", lastMessage: { messageId: "m-gh", sequence: 12 } }, hasUnreadMention: false }),
    { messageId: "m-gh", sequence: 12, includeUrlHash: false },
  );
  assert.equal(
    resolveChannelRowJumpTarget({
      channel: {
        id: "c4",
        presence: { instances: new Map([["i1", { id: "i1", agentName: "codex", channelInstanceId: "2", status: "writing" }]]) },
        lastMessage: { messageId: "m-old", sequence: 2 },
      },
      hasUnreadMention: false,
    }),
    undefined,
  );
  assert.equal(resolveChannelRowJumpTarget({ channel: { id: "c5" }, hasUnreadMention: false }), undefined);

  const attentionOnly = { id: "c-att", attention: { unreadAttentionCount: 3 } };
  const workingOnly = {
    id: "c-work",
    presence: { instances: new Map([["i1", { id: "i1", agentName: "codex", channelInstanceId: "2", status: "writing" }]]) },
  };
  const bothActive = { ...attentionOnly, ...workingOnly };
  assert.equal(channelLiveAttentionSummary(attentionOnly), "3 pending");
  assert.equal(channelLiveAttentionSummary(workingOnly), "codex:2 working…");
  assert.equal(channelLiveAttentionSummary(bothActive), "3 pending · codex:2 working");
  assert.equal(channelLiveAttentionSummary(attentionOnly, "zh"), "待处理 3 项");
  assert.equal(channelLiveAttentionSummary(workingOnly, "zh"), "codex:2 正在工作…");
  assert.equal(channelLiveAttentionSummary(bothActive, "zh"), "待处理 3 项 · codex:2 正在处理");
  assert.match(renderPreview(attentionOnly, null, "en"), />3 pending</);
  assert.match(renderPreview(attentionOnly, null, "zh"), />待处理 3 项</);

  const prEntry = {
    kind: "pull_request",
    ref: { repository: "LambdaLabsHQ/xmatrix", number: 2500, url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2500" },
    title: "feat(github): reviews as pending items",
    items: [{
      id: "pr-2500",
      messageId: "pr-2500",
      author: "GitHub",
      senderKind: "app",
      body: "PR #2500",
      sentAt: "2026-12-24T16:00:00.000Z",
      metadata: {
        xmatrixGitHubPullRequest: {
          repository: "LambdaLabsHQ/xmatrix",
          number: 2500,
          url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2500",
          event: "status",
          state: "ci_passed",
          title: "feat(github): reviews as pending items",
          reviewState: "changes_requested",
          latestCi: { sha: "abc1234", state: "passed" },
          pendingReviews: [
            { id: "r1", kind: "changes_requested", actor: "alice", summary: "fix thread" },
            { id: "r2", kind: "review_comment", actor: "bob", summary: "check spacing" },
          ],
        },
      },
    }],
  };
  const renderPrSlip = (locale) => ReactDOMServer.renderToStaticMarkup(
    React.createElement(ReaderLocaleContext.Provider, { value: locale }, React.createElement(PullRequestSlip, { entries: [prEntry] })),
  );
  const prEn = renderPrSlip("en");
  assert.match(prEn, /Changes requested · 2 pending/);
  assert.match(prEn, /CI \(abc1234\) passed/);
  assert.match(prEn, />Changes requested</);
  assert.match(prEn, />Review comment</);
  assert.doesNotMatch(prEn, /待修改|通过|请求修改|审查意见/);
  const prZh = renderPrSlip("zh");
  assert.match(prZh, /待修改 · 2 项待定/);
  assert.match(prZh, /CI \(abc1234\) 通过/);
  assert.match(prZh, />请求修改</);
  assert.match(prZh, />审查意见</);

  const liveDraft = {
    draftId: "d1",
    body: "Peer draft line",
    caretOffset: 4,
    actor: { id: "u2", name: "Alice" },
  };
  const renderLiveDraft = (locale) => ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      ReaderLocaleContext.Provider,
      { value: locale },
      React.createElement(RemoteLiveInsertBlock, {
        draft: liveDraft,
        color: "#2563eb",
        label: "Alice",
        face: { kind: "user", name: "Alice" },
      }),
    ),
  );
  assert.match(renderLiveDraft("en"), /Writing/);
  assert.doesNotMatch(renderLiveDraft("en"), /正在写/);
  assert.match(renderLiveDraft("zh"), /正在写/);

  const renderInLocale = (locale, node) => ReactDOMServer.renderToStaticMarkup(
    React.createElement(ReaderLocaleContext.Provider, { value: locale }, node),
  );

  const commentChrome = React.createElement(
    React.Fragment,
    null,
    React.createElement(CommentThreadFoldToggle, {
      expanded: false,
      hiddenCount: 2,
      collapsibleCount: 2,
      onToggle: () => {},
    }),
    React.createElement(CommentResolveControls, {
      status: "open",
      busy: false,
      onInitiateResolve: () => {},
    }),
    React.createElement(CommentResolveControls, {
      status: "resolving",
      busy: false,
      onDismiss: () => {},
    }),
    React.createElement(CommentPromoteButton, {
      onPromote: () => {},
    }),
    React.createElement(PageResolvingBadge, {
      onForceResolve: () => {},
      forceLabel: "Force resolve",
    }),
    React.createElement(PendingCommentAttachmentsStrip, {
      attachments: [{ id: "a1", name: "spec.pdf", mimeType: "application/pdf" }],
      uploadingCount: 1,
      onRemove: () => {},
    }),
    React.createElement(SelectionToolbarPopover, {
      mobileQuote: "alpha",
      primaryAction: { label: "Comment", onClick: () => {} },
      onDismissMobile: () => {},
    }),
  );
  const commentEn = renderInLocale("en", commentChrome);
  assert.match(commentEn, /Show 2 earlier comments/);
  assert.match(commentEn, />Resolve</);
  assert.match(commentEn, />Crystallizing…</);
  assert.match(commentEn, />Dismiss now</);
  assert.match(commentEn, />Turn into channel</);
  assert.match(commentEn, /Remove spec\.pdf/);
  assert.match(commentEn, />Uploading…</);
  assert.match(commentEn, /Dismiss comment bar/);
  assert.doesNotMatch(commentEn, /[\u4e00-\u9fff]/);
  const commentZh = renderInLocale("zh", commentChrome);
  assert.match(commentZh, /展开更早 2 条评论/);
  assert.match(commentZh, />解决</);
  assert.match(commentZh, />AI 结晶中…</);
  assert.match(commentZh, />直接收起</);
  assert.match(commentZh, />拆出频道</);
  assert.match(commentZh, />结晶中…</);
  assert.match(commentZh, /移除 spec\.pdf/);
  assert.match(commentZh, />上传中…</);
  assert.match(commentZh, /关闭评论提示/);

  const rewriteEntry = {
    kind: "changed",
    plainText: "Updated paragraph text.",
    doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Updated paragraph text." }] }] },
    replacedPlainText: "Old paragraph text.",
    replacedDoc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Old paragraph text." }] }] },
  };
  const removedLong = "Removed line ".repeat(14).trim();
  const removedEntry = {
    kind: "removed",
    plainText: removedLong,
    doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: removedLong }] }] },
  };
  const diffNode = React.createElement(
    React.Fragment,
    null,
    React.createElement(MemoryRichDiffBlock, { entry: rewriteEntry }),
    React.createElement(MemoryRichDiffBlock, { entry: removedEntry }),
  );
  const diffEn = renderInLocale("en", diffNode);
  assert.match(diffEn, /Replaced original \(19 chars\)/);
  assert.match(diffEn, /Removed \d+ chars/);
  assert.doesNotMatch(diffEn, /[\u4e00-\u9fff]/);
  const diffZh = renderInLocale("zh", diffNode);
  assert.match(diffZh, /替换原段（19 字）/);
  assert.match(diffZh, /已删 \d+ 字/);
});

test("inline-attachments, comment-attachment-helpers, selection-discussion, and swipe-comment-gesture contracts", () => {
  // 1) inline-attachments: sentPictures, code/HTML preservation, withoutPendingPictures, multi-video, unplaced, media URLs
  const places = new Map([["r1", 1], ["r2", 2]]);
  const body = "@codex look\n![a.png](attachment:r1)\n![b.png](attachment:r2)\n![gone](attachment:r9)\nwhy?\n";
  const sent = sentPictures(
    { body, selections: [{ start: 0, end: 6 }, { start: body.indexOf("why"), end: body.indexOf("why") + 3 }] },
    (r) => places.get(r),
  );
  assert.equal(sent.body, "@codex look\n\n![a.png](attachment:1)\n![b.png](attachment:2)\n\nwhy?");
  assert.deepEqual(sent.selections.map(({ start, end }) => sent.body.slice(start, end)), ["@codex", "why"]);

  for (const literal of [
    "```md\n![ex.png](attachment:1)\n```",
    "~~~md\n![ex.png](attachment:r1)\n~~~",
    "`ex\n![ex.png](attachment:r1)\nend`",
    "<!--\n![ex.png](attachment:r1)\n-->",
  ]) {
    assert.deepEqual(draftPictures(literal), []);
    assert.equal(sentPictures({ body: literal, selections: [] }, () => 2).body, literal);
  }
  const pend = new Map([["t1", {}], ["t2", {}]]);
  assert.equal(
    withoutPendingPictures("📷 ![a\\[1\\]](attachment:t1)![ok](attachment:1)\n\n![](attachment:t2)\n\n`![d](attachment:t1)`", pend),
    "📷 ![ok](attachment:1)\n\n`![d](attachment:t1)`",
  );
  const twoVid = "![c1.mp4](attachment:r1)![c2.mp4](attachment:r2)\n\n剪辑";
  assert.equal(draftPictures(twoVid).length, 2);
  assert.equal(sentPictures({ body: twoVid, selections: [] }, (r) => places.get(r)).body, "![c1.mp4](attachment:1)![c2.mp4](attachment:2)\n\n剪辑");
  assert.equal(countUnplacedAttachments("![a](attachment:1)", 2), 1);
  assert.equal(hasUnplacedAttachments("![a](attachment:1)", 1), false);
  assert.equal(countUnplacedAttachments("```md\n![a](attachment:1)\n```", 1), 1);

  const img = { id: "i", mimeType: "image/png", contentHash: "a".repeat(64) };
  const pdf = { id: "f", name: "r.pdf", mimeType: "application/pdf", contentHash: "b".repeat(64) };
  const src = documentFileReference(img);
  const href = documentFileReference(pdf);
  const files = [img, pdf, { id: "grid" }];
  const one = "![one](attachment:1)";
  const rest = `![two](${src}) [read](${href})`;
  const full = `${one} ${rest}`;
  assert.deepEqual(removedInlineAttachments(full, files, 0, one.length), []);
  assert.deepEqual(removedInlineAttachments(full, files, one.length, full.length), ["f"]);
  assert.deepEqual(removedInlineAttachments(full, files, 0, full.length), ["i", "f"]);
  assert.deepEqual(unplacedAttachments(rest, files), [files[2]]);
  assert.equal(mediaEdge(full, full.length - 3, true), full.length);
  assert.ok(documentMediaUrl("c", src).endsWith(`/document/media/${img.contentHash}.png`));
  assert.ok(documentMediaUrl("c", href).endsWith(`/document/files/${pdf.contentHash}.pdf`));
  assert.equal(documentMediaUrl("c", `${href}/more`), undefined);

  // 2) comment-attachment-helpers
  assert.equal(isCommentImageAttachment({ kind: "image", mimeType: "application/octet-stream", name: "b" }), true);
  assert.equal(isCommentImageAttachment({ kind: "file", mimeType: "application/octet-stream", name: "p.webp" }), true);
  assert.equal(isCommentImageAttachment({ kind: "video", mimeType: "video/mp4", name: "c.mp4" }), false);
  assert.deepEqual([...collectInlineCommentAttachmentPlaces("![a](attachment:1) `![b](attachment:2)` ![c](attachment:5)", 3)], [1]);
  const atts = [
    { id: "a1", kind: "image", name: "1.png", mimeType: "image/png", size: 10 },
    { id: "a2", kind: "file", name: "2.txt", mimeType: "text/plain", size: 20 },
  ];
  assert.deepEqual(unplacedCommentAttachments(atts, new Set([1])).map((a) => a.id), ["a2"]);
  const gallery = collectCommentGalleryItems([
    {
      id: "r1",
      messageId: "m1",
      attachments: [
        { id: "i1", kind: "image", name: "s1.png", mimeType: "image/png", size: 1 },
        { id: "d1", kind: "file", name: "r.pdf", mimeType: "application/pdf", size: 2 },
      ],
    },
    {
      id: "r2",
      messageId: "m2",
      attachments: [
        { id: "i2", kind: "file", name: "s2.jpg", mimeType: "image/jpeg", size: 3 },
        { id: "i2", kind: "file", name: "dup.jpg", mimeType: "image/jpeg", size: 3 },
      ],
    },
  ]);
  assert.deepEqual(gallery.map((g) => g.key), [commentAttachmentOriginKey("r1", "i1"), commentAttachmentOriginKey("r2", "i2")]);

  // 3) selection-discussion + swipe-comment-gesture
  assert.equal(discussionTitle("  Ship the\n relay  "), "“Ship the relay”");
  assert.equal(discussionTitle("x".repeat(100)), `“${"x".repeat(59)}…”`);
  const quote = discussionQuote("L1\n\nL2", { label: "Y [ops]", href: "https://xmatrix.sh/app/s/channels/c#message:m1" }, false);
  const head = "> L1\n>\n> L2\n\n— [Y \\[ops\\]](https://xmatrix.sh/app/s/channels/c#message:m1)\n\n";
  const qMsg = quotedMessage(quote, { body: "@codex why?", selections: [{ start: 0, end: 6, text: "@codex" }] });
  assert.equal(qMsg.body, `${head}@codex why?`);
  assert.equal(qMsg.body.slice(qMsg.selections[0].start, qMsg.selections[0].end), "@codex");
  assert.equal(discussionQuote("y".repeat(MAX_DISCUSSION_QUOTE_CHARS + 50), { label: "p", href: "h" }, true).text.length, MAX_DISCUSSION_QUOTE_CHARS);

  const pageQ = discussionQuote("In progress", { label: "Relay", href: "https://xmatrix.sh/app/s/pages?page=p-relay#s" }, true);
  assert.equal(foldedDiscussionBody(quotedMessage(pageQ, { body: "@auto left", selections: [] }).body), "@auto left");
  const shortQ = discussionQuote("In progress", { label: "Relay", href: "https://xmatrix.page/p/a1b2c3d4e5f6#s" }, true);
  assert.equal(foldedDiscussionBody(quotedMessage(shortQ, { body: "@auto check", selections: [] }).body), "@auto check");
  assert.equal(foldedDiscussionBody(qMsg.body), qMsg.body);

  assert.equal(evaluateSwipeCommentGesture(20, 40).active, false);
  assert.equal(evaluateSwipeCommentGesture(-60, 0).active, false);
  assert.deepEqual([evaluateSwipeCommentGesture(30, 4).active, evaluateSwipeCommentGesture(30, 4).triggered], [true, false]);
  assert.equal(evaluateSwipeCommentGesture(SWIPE_COMMENT_THRESHOLD_PX + 8, 6).triggered, true);
});
