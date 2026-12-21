require("./typescript-require.cjs").installTypeScriptRequire();
const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const { markdownToPageJson } = require("@xmatrix/protocol");
const { markdownToPageDoc, pageSchema } = require("@xmatrix/protocol/page-document");
const { pageJsonToHast } = require("./page-doc-hast.ts");
const { applyCollaborativeSelectionsToHast } = require("./collaborative-selection.ts");
const { renderPageHastToReact } = require("./page-doc-react-renderer.tsx");

test("markdownToPageJson and markdownToPageDoc produce identical pageSchema AST across all GFM constructs", () => {
  const sample = [
    "# Heading 1",
    "",
    "Visit https://example.com/a，继续写 **bold *italic*** ~~strike~~ `code`",
    "",
    "- [x] done item",
    "- [ ] open item",
    "",
    "3. third item",
    "",
    "> quoted line",
    "",
    "| Col A | Col B |",
    "| :--- | ---: |",
    "| alpha | beta |",
    "",
    "```norn run daily",
    "after(1h)->wait",
    "```",
    "",
    "![clip.mp4](attachment:1)",
    "![shot.png](attachment:2)",
    "",
    "---",
  ].join("\n");

  const json = markdownToPageJson(sample);
  const pmDoc = markdownToPageDoc(sample);
  assert.equal(pageSchema.nodeFromJSON(json).eq(pmDoc), true);
});

test("pageJsonToHast maps all pageSchema nodes/marks, picture rows, norn run indices, and task items identically to Edit", () => {
  const sample = [
    "# Title",
    "",
    "Check https://example.com/a，然后看 `page:abc` 和 ~~old~~",
    "",
    "- [x] completed",
    "- [ ] todo",
    "",
    "| H1 | H2 |",
    "| :--- | ---: |",
    "| left | right |",
    "",
    "```norn run hourly",
    "say(@a, \"hi\")",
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

  const doc = markdownToPageJson(sample, { includeSourceSpans: true });
  const picturedPlaces = new Set();
  const nornRunBlocks = { count: 0 };
  const hast = pageJsonToHast(doc, picturedPlaces, nornRunBlocks);

  assert.deepEqual([...picturedPlaces].sort((a, b) => a - b), [1, 2]);
  assert.equal(nornRunBlocks.count, 1);

  const tags = hast.children.map((node) => node.tagName);
  assert.deepEqual(tags, ["h1", "p", "ul", "table", "pre", "pre", "p", "pre"]);

  // CJK autolink split produces exact <a> + trailing Chinese text (same as Edit)
  const para = hast.children[1];
  const link = para.children.find((child) => child.tagName === "a");
  assert.equal(link.properties.href, "https://example.com/a");
  const strike = para.children.find((child) => child.tagName === "s");
  assert.equal(strike.children[0].value, "old");

  // Task list items carry dataChecked="true"/"false" and wrap paragraph children
  const listItems = hast.children[2].children;
  assert.equal(listItems[0].properties.dataChecked, "true");
  assert.equal(listItems[1].properties.dataChecked, "false");
  assert.equal(listItems[0].children[0].tagName, "p");

  // Table matches ProseMirror table > tbody > tr > th|td
  const table = hast.children[3];
  assert.equal(table.children[0].tagName, "tbody");
  assert.equal(table.children[0].children[0].children[0].tagName, "th");
  assert.equal(table.children[0].children[0].children[0].properties.dataAlign, "left");
  assert.equal(table.children[0].children[1].children[1].tagName, "td");
  assert.equal(table.children[0].children[1].children[1].properties.dataAlign, "right");

  // Norn run code block extracts language="norn" and dataNornRunIndex="0"
  assert.equal(hast.children[4].properties.dataLanguage, "norn");
  assert.equal(hast.children[4].properties.dataNornRunIndex, "0");
  assert.equal(hast.children[5].properties.dataLanguage, "ts");
  assert.equal(hast.children[5].properties.dataNornRunIndex, undefined);

  // Adjacent attachment images form a picture row
  assert.equal(hast.children[6].properties.dataPictureRow, "true");

  // Unmodeled raw HTML stays verbatim as markdown block (<pre data-markdown>)
  assert.equal(hast.children[7].properties.dataMarkdown, "");
});

test("pageJsonToHast maps diff marks (ins/del), diff_elided atoms, and dataChange attributes", () => {
  const diffDoc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        attrs: { change: "edited" },
        content: [
          { type: "text", text: "Topic: ", marks: [{ type: "strong" }] },
          { type: "diff_elided", attrs: { chars: 42 } },
          { type: "text", text: "old", marks: [{ type: "deleted" }, { type: "code" }] },
          { type: "text", text: " " },
          { type: "text", text: "new", marks: [{ type: "inserted" }, { type: "code" }] },
        ],
      },
    ],
  };
  const hast = pageJsonToHast(diffDoc, new Set(), { count: 0 });
  const p = hast.children[0];
  assert.equal(p.tagName, "p");
  assert.equal(p.properties.dataChange, "edited");
  assert.equal(p.children[0].tagName, "strong");
  assert.equal(p.children[1].tagName, "xmatrix-diff-elided");
  assert.equal(p.children[1].properties.dataElidedChars, "42");
  assert.equal(p.children[2].tagName, "del");
  assert.equal(p.children[2].children[0].tagName, "code");
  assert.equal(p.children[4].tagName, "ins");
  assert.equal(p.children[4].children[0].tagName, "code");
});

function buildAnchoredHast(sample, selections) {
  const doc = markdownToPageJson(sample, { includeSourceSpans: true });
  const hast = pageJsonToHast(doc, new Set(), { count: 0 });
  const applied = applyCollaborativeSelectionsToHast(hast, selections, { rawSource: sample });
  return { hast, applied };
}

test("pageJsonToHast preserves source offsets for collaborative selections and inline comment anchors", () => {
  const sample = "Hello `foo` world @alice";
  const { hast, applied } = buildAnchoredHast(sample, [
    { start: 6, end: 11, color: "#f2b632", kind: "anchor", commentId: "c1" },
  ]);
  assert.equal(applied, true);
  const slot = hast.children.find((node) => node.tagName === "xmatrix-comment-slot");
  assert.ok(slot, "Inline comment slot should be injected beneath the owning paragraph");
  assert.equal(slot.properties.dataCommentIds ?? slot.properties["data-comment-ids"], "c1");
});

test("pageJsonToHast anchors comments on backtick-wrapped page references and fenced code blocks beneath their owning blocks", () => {
  const sample = [
    "先看 `page:ff60e734-c13d-5ce8-a559-8c4f8e4aefc4` 的说明。",
    "",
    "```md",
    "使用 `code` 语法",
    "```",
    "",
    "尾段正文。",
  ].join("\n");
  const refText = "page:ff60e734-c13d-5ce8-a559-8c4f8e4aefc4";
  const refStart = sample.indexOf(refText);
  const codeText = "使用 `code` 语法";
  const codeStart = sample.indexOf(codeText);

  const { hast, applied } = buildAnchoredHast(sample, [
    { start: refStart, end: refStart + refText.length, color: "#f2b632", kind: "anchor", commentId: "c-ref" },
    { start: codeStart, end: codeStart + codeText.length, color: "#f2b632", kind: "anchor", commentId: "c-code" },
  ]);
  assert.equal(applied, true);
  assert.deepEqual(
    hast.children.map((node) => (node.tagName === "xmatrix-comment-slot" ? `slot:${node.properties.dataCommentIds}` : node.tagName)),
    ["p", "slot:c-ref", "pre", "slot:c-code", "p"],
  );
  const codeEl = hast.children[0].children.find((child) => child.tagName === "code");
  assert.equal(codeEl.children[0].tagName, "span");
  assert.equal(codeEl.children[0].properties.dataCommentId, "c-ref");
});

test("renderPageHastToReact renders canonical #doc: and #section: links in-place without target=_blank and strips unknown hashes", () => {
  const sample = "已在「重试策略」补上超时示例。[查看改动 ↗](#doc:b10) · [重试策略](#section:retry-policy) · [ignored](#arbitrary) · [bad](javascript:alert(1))";
  const doc = markdownToPageJson(sample, { includeSourceSpans: true });
  const hast = pageJsonToHast(doc, new Set(), { count: 0 });
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement("div", null, renderPageHastToReact(hast, {})));
  assert.match(html, /<a href="#doc:b10">查看改动 ↗<\/a>/u);
  assert.match(html, /<a href="#section:retry-policy">重试策略<\/a>/u);
  assert.doesNotMatch(html, /target="_blank"/u);
  assert.doesNotMatch(html, /#arbitrary/u);
  assert.doesNotMatch(html, /javascript:/u);
});

test("renderPageHastToReact renders inline and display math nodes via MathFormula while keeping code literal", () => {
  const sample = "Graph $G_m = (V_m, E_m)$ and `$raw$`.\n\n$$T_{\\max}(m, e) \\;:=\\; \\sum_{v \\in \\pi} c_0(v)$$\n";
  const doc = markdownToPageJson(sample, { includeSourceSpans: true });
  const hast = pageJsonToHast(doc, new Set(), { count: 0 });
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement("div", null, renderPageHastToReact(hast, {})));
  assert.match(html, /data-math-formula="inline"/u);
  assert.match(html, /data-math-formula="block"/u);
  assert.match(html, /<code>\$raw\$<\/code>/u);
});

test("PAGE_DOC_COLLABORATIVE_CURSOR_TAG lives in leaf page-doc-hast so cyclic bundle ordering cannot leave RichMessageContent cursor markers undefined", () => {
  const hastModule = require("./page-doc-hast.ts");
  const rendererModule = require("./page-doc-react-renderer.tsx");
  assert.equal(hastModule.PAGE_DOC_COLLABORATIVE_CURSOR_TAG, "xmatrix-cursor");
  assert.equal(rendererModule.PAGE_DOC_COLLABORATIVE_CURSOR_TAG, "xmatrix-cursor");
  const richMessageSrc = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "workspace-shell-rich-message.tsx"),
    "utf8",
  );
  assert.match(
    richMessageSrc,
    /import\s*\{[^}]*\bPAGE_DOC_COLLABORATIVE_CURSOR_TAG\b[^}]*\}\s*from\s*["']\.\/page-doc-hast["']/u,
  );
});

test("table row comments inject xmatrix-comment-slot directly after the owning <tr> with table column count", () => {
  const sample = [
    "| 开通门槛 | 收益参考 |",
    "| --- | --- |",
    "| 500 粉 | 约 ¥0.02-0.10 / 阅读 |",
    "| 稳定均阅 | 科技/AI 垂类常见 |",
    "| 无门槛 | 无固定上限 |",
  ].join("\n");
  const start = sample.indexOf("500 粉");
  assert.ok(start >= 0);
  const { hast, applied } = buildAnchoredHast(sample, [
    { start, end: start + "500 粉".length, color: "#f2b632", kind: "anchor", commentId: "c-row1" },
  ]);
  assert.equal(applied, true);
  assert.equal(hast.children.length, 1, "comment slot must stay inside tbody, not after table");
  const tbody = hast.children[0].children[0];
  assert.equal(tbody.tagName, "tbody");
  assert.deepEqual(
    tbody.children.map((node) =>
      node.tagName === "xmatrix-comment-slot"
        ? `slot:${node.properties.dataCommentIds}:colspan=${node.properties.dataTableRowColspan}`
        : node.tagName,
    ),
    ["tr", "tr", "slot:c-row1:colspan=2", "tr", "tr"],
  );
  const seenCalls = [];
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      "div",
      null,
      renderPageHastToReact(hast, {
        renderInlineCommentSlot: (rawIds, tableRowColSpan) => {
          seenCalls.push({ rawIds, tableRowColSpan });
          return React.createElement(
            "tr",
            { "data-table-comment-row": "true" },
            React.createElement("td", { colSpan: tableRowColSpan }, rawIds),
          );
        },
      }),
    ),
  );
  assert.deepEqual(seenCalls, [{ rawIds: "c-row1", tableRowColSpan: 2 }]);
  assert.match(html, /<tr data-table-comment-row="true"><td colspan="2">c-row1<\/td><\/tr>/iu);
});
