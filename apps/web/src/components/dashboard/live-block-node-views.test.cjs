const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { markdownToPageDoc, pageDocToMarkdown } = require("@xmatrix/protocol/page-document");
const {
  captureTableScrollOffsets,
  liveBlockCodeBlockView,
  liveBlockTableView,
  restoreTableScrollOffsets,
  toggleMarkdownTaskCheckbox,
} = require("./live-block-node-views.ts");

test("markdownToPageDoc splits CJK punctuation off bare autolinks identically to read view", () => {
  const source = "看 https://example.com/docs，然后继续处理。";
  const doc = markdownToPageDoc(source);
  const links = [];
  doc.descendants((node) => {
    if (!node.isText) return true;
    const linkMark = node.marks.find((mark) => mark.type.name === "link");
    if (linkMark) links.push({ text: node.text, href: linkMark.attrs.href });
    return true;
  });
  assert.deepEqual(links, [{ text: "https://example.com/docs", href: "https://example.com/docs" }]);
  assert.equal(pageDocToMarkdown(doc).trim(), "看 <https://example.com/docs>，然后继续处理。");
});

test("toggleMarkdownTaskCheckbox toggles only real GFM task items and ignores fenced code", () => {
  const markdown = [
    "```md",
    "- [ ] not a real task",
    "```",
    "",
    "- [ ] First task",
    "- [x] Second task",
    "  - [ ] Nested task",
  ].join("\n");

  const toggledFirst = toggleMarkdownTaskCheckbox(markdown, 0);
  assert.ok(toggledFirst);
  assert.ok(toggledFirst.includes("- [ ] not a real task"));
  assert.ok(toggledFirst.includes("- [x] First task"));
  assert.ok(toggledFirst.includes("- [x] Second task"));

  const toggledSecond = toggleMarkdownTaskCheckbox(markdown, 1);
  assert.ok(toggledSecond);
  assert.ok(toggledSecond.includes("- [ ] Second task"));

  const toggledNested = toggleMarkdownTaskCheckbox(markdown, 2);
  assert.ok(toggledNested);
  assert.ok(toggledNested.includes("  - [x] Nested task"));

  assert.equal(toggleMarkdownTaskCheckbox(markdown, 3), null);
});

function withMockDocument(run) {
  const prevDocument = globalThis.document;
  globalThis.document = {
    createElement: (tag) => ({
      tagName: tag.toUpperCase(),
      className: "",
      dataset: {},
      children: [],
      append(child) {
        this.children.push(child);
      },
    }),
  };
  try {
    return run();
  } finally {
    globalThis.document = prevDocument;
  }
}

test("liveBlockCodeBlockView formats code language labels consistently with MarkdownPre", () => {
  withMockDocument(() => {
    const createView = liveBlockCodeBlockView();
    const type = { name: "code_block" };
    const view = createView({ type, attrs: { language: "ts" } });
    assert.equal(view.dom.dataset.language, "ts");
    assert.equal(view.dom.dataset.languageLabel, "TypeScript");

    assert.equal(view.update({ type, attrs: { language: "sh" } }), true);
    assert.equal(view.dom.dataset.language, "sh");
    assert.equal(view.dom.dataset.languageLabel, "Shell");

    assert.equal(view.update({ type, attrs: { language: "" } }), true);
    assert.equal(view.dom.dataset.language, undefined);
    assert.equal(view.dom.dataset.languageLabel, undefined);

    assert.equal(view.update({ type: { name: "paragraph" }, attrs: {} }), false);
  });
});

test("liveBlockTableView omits tabIndex inside contenteditable and preserves clamped horizontal scroll offsets", () => {
  withMockDocument(() => {
    const view = liveBlockTableView()({ type: { name: "table" } });
    assert.equal(view.dom.tabIndex, undefined);
    assert.ok(view.dom.className.includes("message-table-scroll"));
    assert.ok(view.dom.className.includes("overflow-x-auto"));
    const table = view.dom.children[0];
    assert.ok(table.className.includes("table-auto"));
    assert.ok(table.className.includes("overflow-visible"));
    assert.ok(table.className.includes("min-w-max"));
    assert.equal(view.ignoreMutation({ type: "attributes", target: view.dom }), true);
    assert.equal(view.ignoreMutation({ type: "attributes", target: table }), true);
  });

  const scrollers = [
    { scrollLeft: 185, scrollWidth: 940, clientWidth: 760 },
    { scrollLeft: 0, scrollWidth: 600, clientWidth: 760 },
  ];
  assert.deepEqual(captureTableScrollOffsets({ querySelectorAll: () => scrollers }), [185, 0]);

  const targetScrollers = [
    { scrollLeft: 0, scrollWidth: 940, clientWidth: 760 },
    { scrollLeft: 0, scrollWidth: 600, clientWidth: 760 },
  ];
  restoreTableScrollOffsets({ querySelectorAll: () => targetScrollers }, [999, 50]);
  assert.equal(targetScrollers[0].scrollLeft, 180);
  assert.equal(targetScrollers[1].scrollLeft, 0);
});
