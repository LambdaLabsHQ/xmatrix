const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { markdownToPageDoc, pageDocToMarkdown } = require("@xmatrix/protocol/page-document");
const { liveBlockCodeBlockView, toggleMarkdownTaskCheckbox } = require("./live-block-node-views.ts");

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

test("liveBlockCodeBlockView formats code language labels consistently with MarkdownPre", () => {
  const prevDocument = globalThis.document;
  const makeEl = (tag) => ({
    tagName: tag.toUpperCase(),
    dataset: {},
    children: [],
    append(child) {
      this.children.push(child);
    },
  });
  globalThis.document = { createElement: makeEl };
  try {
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
  } finally {
    globalThis.document = prevDocument;
  }
});
