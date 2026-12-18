import assert from "node:assert/strict";
import { test } from "node:test";
import { pageBlocks } from "../dist/index.js";
import { canonicalPageMarkdown, markdownToPageDoc, pageDocToMarkdown, pageSchema } from "../dist/page-document.js";
import { assertRoundTrip } from "./page-document-corpus.mjs";

const CANONICAL = `# Relay

Status: **shipping** \`v0.16.444\`, see [the PR](https://github.com/o/r/pull/1 "PR") and snake_case_names.

## Next steps

- [ ] migrate the *Lambda* Space
- [x] ship ~~Phase 4~~
  - nested item

1. first
2. second

> A quote
>
> over two paragraphs

| Area | State | Count |
| :--- | :---: | ---: |
| Search | **Shipped** | 3 |
| Sync | | 4 |

\`\`\`ts title
const x = 1;
\`\`\`

---

line one\\
line two

<details><summary>raw</summary>kept</details>

![diagram](https://example.com/a.png "A")
`;

test("canonical page markdown is the identity through the document", () => {
  assert.equal(canonicalPageMarkdown(CANONICAL), CANONICAL);
});

test("the document models GFM structure, not markup", () => {
  const doc = markdownToPageDoc(CANONICAL).toJSON();
  const types = doc.content.map((node) => node.type);
  assert.deepEqual(types, ["heading", "paragraph", "heading", "bullet_list", "ordered_list", "blockquote", "table",
    "code_block", "horizontal_rule", "paragraph", "markdown", "paragraph"]);
  const tasks = doc.content[3].content.map((item) => item.attrs.checked);
  assert.deepEqual(tasks, [false, true]);
  assert.equal(doc.content[7].attrs.language, "ts title");
  assert.deepEqual(doc.content[6].content[0].content.map((cell) => cell.attrs.align), ["left", "center", "right"]);
});

test("focused syntax converts once to canonical form and then stays put", () => {
  const inputs = [
    ["syntax:star", "* star bullets\n* two\n\n__strong__ and _em_\n\nSetext\n======\n"],
    ["syntax:reference", "Text with [a ref][r] and ![img][r].\n\n[r]: https://example.com \"T\"\n"],
    ["syntax:footnote", "Footnote[^1].\n\n[^1]: The note.\n"],
    ["syntax:soft-break", "**bold `code` inside** and a\nsoft break\n"],
    ["syntax:table", "| a | b |\n|---|---|\n| 1 | 2 | 3 |\n| 4 |\n"],
    ["syntax:empty", ""],
    ["syntax:blank", "\n\n"],
  ];
  for (const [label, input] of inputs) assertRoundTrip(input, label);
});

test("canonical form keeps readable markdown", () => {
  assert.equal(canonicalPageMarkdown("See `C:\\\\Users\\\\<user>\\\\.local\\\\bin\\\\xmatrix.exe` and a note \\(about\\) ~1.\n"),
    "See `C:\\\\Users\\\\<user>\\\\.local\\\\bin\\\\xmatrix.exe` and a note (about) ~1.\n");
  assert.equal(canonicalPageMarkdown("RELAY_POSTGRES_CACHED and RelayPostgres*Coordinator ~1,100\n"),
    "RELAY_POSTGRES_CACHED and RelayPostgres*Coordinator ~1,100\n");
  assert.equal(canonicalPageMarkdown("#2737 split the suite\n"), "#2737 split the suite\n");
  assert.equal(canonicalPageMarkdown("\\# not a heading\n"), "\\# not a heading\n");
  assert.equal(canonicalPageMarkdown("**bold `code` inside**\n"), "**bold `code` inside**\n");
  assert.equal(canonicalPageMarkdown("| a | b |\n|---|---|\n| 1 | 2 |\n"), "| a | b |\n| --- | --- |\n| 1 | 2 |\n");
});

function assertBoundedCanonical(input) {
  const started = performance.now();
  const once = canonicalPageMarkdown(input);
  const elapsed = performance.now() - started;
  assert.equal(canonicalPageMarkdown(once), once);
  assert.ok(markdownToPageDoc(once).eq(markdownToPageDoc(input)));
  assert.ok(elapsed < 3_000, `canonicalized in ${elapsed.toFixed(0)} ms`);
  return once;
}

test("a long page whose lines carry escapes canonicalizes in bounded time", () => {
  // Each escape is checked within its own lines, not by reparsing the page: a
  // 40 KB page used to take seconds, past what a page session can spend.
  const sections = Array.from({ length: 120 }, (_, index) =>
    `## Section ${index}\n\nA *note* about [link](https://example.com/${index}) and RelayPostgres*Coordinator.\n\n` +
    `- item with snake_case_name and a_b\n- \\# not a heading ${index}\n`);
  assertBoundedCanonical(sections.join("\n"));
});

test("a tight list whose lines carry escapes canonicalizes in bounded time", () => {
  // Blank lines split a page into runs. A tight list has none, so the list is
  // one run; judging each escaped line against that whole run reparsed a
  // 400-item list hundreds of times (about 10s). Each item is its own block.
  const input = `${Array.from({ length: 400 }, (_, index) =>
    `- item ${index} snake_case_name and RelayPostgres*Coordinator`).join("\n")}\n`;
  const once = assertBoundedCanonical(input);
  assert.doesNotMatch(once, /\\_/);
});

test("markdown the schema does not model is kept verbatim", () => {
  const out = canonicalPageMarkdown("Footnote[^1] and <kbd>K</kbd>.\n\n[^1]: The note.\n");
  assert.equal(out, "Footnote[^1] and <kbd>K</kbd>.\n\n[^1]: The note.\n");
});

test("canonical form deduplicates nested strong marks around CJK punctuation and links", () => {
  // CommonMark flanking rules parse `**foo（bar）**baz**qux**` with nested
  // `strong` nodes; ProseMirror's nodeFromJSON does not deduplicate same-rank
  // marks on its own, which previously multiplied `****` across passes.
  const input =
    "低估了**混淆代理人（confused deputy）**风险：波及 **23,000 个仓库**，在权限下窃密（[GHSA-mrrh-fwg8-r2c3](https://github.com/advisories/GHSA-mrrh-fwg8-r2c3)）与**第二处**。\n";
  const once = canonicalPageMarkdown(input);
  assert.doesNotMatch(once, /\*{4}/);
  assert.equal(canonicalPageMarkdown(once), once);
  assert.ok(markdownToPageDoc(once).eq(markdownToPageDoc(input)));
});

test("an empty page is an empty document", () => {
  assert.equal(pageDocToMarkdown(markdownToPageDoc("")), "");
  assert.equal(markdownToPageDoc("").childCount, 1);
});

test("section ids survive conversion", () => {
  const ids = (text) => pageBlocks(text).map((block) => block.id);
  assert.deepEqual(ids(canonicalPageMarkdown(CANONICAL)), ids(CANONICAL));
});

test("a revision's change reads as lines kept, removed and added", async () => {
  const { pageLineDiff } = await import("../dist/index.js");
  assert.deepEqual(pageLineDiff("# P\n\nIn progress\n", "# P\n\nShipped\n\nNotes\n"), [
    { kind: "same", lines: ["# P", ""] },
    { kind: "removed", lines: ["In progress"] },
    { kind: "added", lines: ["Shipped", "", "Notes"] },
  ]);
});

test("changed document blocks ignore a change of markdown style", async () => {
  const { pageChangedDocBlocksAsync } = await import("../dist/page-document.js");
  const before = "# Status\n* one\n* two\n\n# Notes\nkept\n";
  const changed = (before, after) => pageChangedDocBlocksAsync(before, after, async (section) => canonicalPageMarkdown(section));
  assert.deepEqual(await changed(before, "# Status\n- one\n- two\n\n# Notes\nkept\n"), []);
  assert.deepEqual(await changed(before, "# Status\n- one\n- three\n\n# Notes\nkept\n"), ["status"]);
  assert.deepEqual(await changed(before, "# Status\n* one\n* two\n\n# Next\nnew\n"), ["next", "notes"]);
});

test("changed document blocks parse only the sections whose text differs", async () => {
  const { canonicalPageMarkdown, pageChangedDocBlocksAsync } = await import("../dist/page-document.js");
  // A long page whose one section changed: the rest must never be parsed (XMATRIX-HUB-68/69).
  const untouched = Array.from({ length: 200 }, (_, index) => `## Part ${index}\n${"text ".repeat(200)}\n`).join("\n");
  const before = `# Status\nold\n\n${untouched}`;
  const after = `# Status\nnew\n\n${untouched}`;
  const parsed = [];
  const canonical = async (section) => {
    parsed.push(section);
    return canonicalPageMarkdown(section);
  };
  assert.deepEqual(await pageChangedDocBlocksAsync(before, after, canonical), ["status"]);
  assert.deepEqual(parsed, ["# Status\nold\n\n", "# Status\nnew\n\n"]);
});

test("preserveLiveEmptyParagraphs keeps pending trailing, leading, and interior empty lines", async () => {
  const { Fragment } = await import("prosemirror-model");
  const { pageSchema, preserveLiveEmptyParagraphs } = await import("../dist/page-document.js");
  const p = (text) => (text ? pageSchema.nodes.paragraph.create(null, pageSchema.text(text)) : pageSchema.nodes.paragraph.create());
  const doc = (...children) => pageSchema.topNodeType.create(null, Fragment.fromArray(children));

  // Trailing single & double empty paragraphs survive an edit to an earlier paragraph.
  const trailingBefore = doc(p("Line 1"), p(""), p(""));
  const trailingTarget = doc(p("Line 1 edited"));
  const trailingPreserved = preserveLiveEmptyParagraphs(trailingBefore, trailingTarget);
  assert.equal(trailingPreserved.childCount, 3);
  assert.equal(trailingPreserved.child(0).textContent, "Line 1 edited");
  assert.equal(trailingPreserved.child(1).content.size, 0);
  assert.equal(trailingPreserved.child(2).content.size, 0);
  assert.equal(pageDocToMarkdown(trailingPreserved), pageDocToMarkdown(trailingTarget));

  // Interior empty paragraph survives when either the preceding or following paragraph changes.
  const midBefore = doc(p("First"), p(""), p("Second"));
  const midAfterSecondEdit = preserveLiveEmptyParagraphs(midBefore, doc(p("First"), p("Second edited")));
  assert.equal(midAfterSecondEdit.childCount, 3);
  assert.equal(midAfterSecondEdit.child(1).content.size, 0);
  assert.equal(midAfterSecondEdit.child(2).textContent, "Second edited");

  const midAfterFirstEdit = preserveLiveEmptyParagraphs(midBefore, doc(p("First edited"), p("Second")));
  assert.equal(midAfterFirstEdit.childCount, 3);
  assert.equal(midAfterFirstEdit.child(0).textContent, "First edited");
  assert.equal(midAfterFirstEdit.child(1).content.size, 0);

  // Leading empty paragraph survives an edit below it.
  const leadingPreserved = preserveLiveEmptyParagraphs(doc(p(""), p("Body")), doc(p("Body edited")));
  assert.equal(leadingPreserved.childCount, 2);
  assert.equal(leadingPreserved.child(0).content.size, 0);
  assert.equal(leadingPreserved.child(1).textContent, "Body edited");

  // An initially empty placeholder doc does not keep a spurious empty paragraph once populated.
  const fromEmpty = preserveLiveEmptyParagraphs(doc(p("")), doc(p("Hello")));
  assert.equal(fromEmpty.childCount, 1);
  assert.equal(fromEmpty.child(0).textContent, "Hello");

  // Clearing a document to empty does not multiply empty paragraphs.
  const cleared = preserveLiveEmptyParagraphs(doc(p("Hello"), p("")), doc(p("")));
  assert.equal(cleared.childCount, 1);
  assert.equal(cleared.child(0).content.size, 0);
});

test("pageDocToMarkdown fast path and per-block WeakMap cache stay identical across plain, escaped, and empty-paragraph documents", () => {
  const plainDoc = markdownToPageDoc(
    "# Heading\n\nNormal prose with **bold** and [link](https://xmatrix.sh).\n\n- item 1\n- item 2\n\n> quote\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n```ts\nconst x = 1;\n```\n\n---\n\nTail paragraph.\n",
  );
  const firstPlain = pageDocToMarkdown(plainDoc);
  const secondPlain = pageDocToMarkdown(plainDoc);
  assert.equal(firstPlain, secondPlain);
  assert.ok(markdownToPageDoc(firstPlain).eq(plainDoc));

  // Mutating one top-level block while sharing all sibling nodes preserves exact round-trip semantics,
  // including when the edited block introduces markdown-significant escapes (`**`, `---`, `[ref]: url`).
  const p = (text) => (text ? pageSchema.nodes.paragraph.create(null, pageSchema.text(text)) : pageSchema.nodes.paragraph.create());
  const editedChildren = [];
  for (let i = 0; i < plainDoc.childCount; i += 1) {
    editedChildren.push(i === 1 ? p("Literal **not bold** and --- and [foo]: /bar") : plainDoc.child(i));
  }
  const editedDoc = pageSchema.topNodeType.create(null, editedChildren);
  const editedMd = pageDocToMarkdown(editedDoc);
  assert.ok(markdownToPageDoc(editedMd).eq(editedDoc));

  // Empty paragraphs at leading, interior, trailing, and empty-only positions stay canonical.
  assert.equal(pageDocToMarkdown(pageSchema.topNodeType.create(null, [p(""), p("")])), "");
  assert.equal(pageDocToMarkdown(pageSchema.topNodeType.create(null, [p(""), p("hello")])), "\n\nhello\n");
  assert.equal(pageDocToMarkdown(pageSchema.topNodeType.create(null, [p("hello"), p("")])), "hello\n");
  assert.equal(pageDocToMarkdown(pageSchema.topNodeType.create(null, [p("a"), p(""), p("b")])), "a\n\n\n\nb\n");

  const escapedDoc = markdownToPageDoc("Literal \\*not italic\\* and 1\\. not a list and a_b_c.\n");
  const firstEscaped = pageDocToMarkdown(escapedDoc);
  const secondEscaped = pageDocToMarkdown(escapedDoc);
  assert.equal(firstEscaped, secondEscaped);
  assert.ok(markdownToPageDoc(firstEscaped).eq(escapedDoc));

  // Nested strong inside emphasis must keep the continuing outer emphasis mark open
  // across siblings rather than splitting into quadruple stars / HTML space entities.
  for (const nestedSample of [
    "*只对**确实受此变更影响**的块*\n",
    "*a **text** b*\n",
    "*a **text***\n",
    "***text** b*\n",
    "**a *text* b**\n",
  ]) {
    const firstDoc = markdownToPageDoc(nestedSample);
    const once = pageDocToMarkdown(firstDoc);
    const twice = pageDocToMarkdown(markdownToPageDoc(once));
    assert.equal(once, nestedSample);
    assert.equal(twice, nestedSample);
    assert.ok(!once.includes("****"));
    assert.ok(!once.includes("&#x20;"));
  }
});

test("pageDocToMarkdown strips trailing hard_break inside paragraphs and headings without emitting trailing backslash", () => {
  const docWithTrailingBreak = pageSchema.topNodeType.create(null, [
    pageSchema.nodes.paragraph.create(null, [
      pageSchema.text("@codex "),
      pageSchema.nodes.hard_break.create(),
    ]),
  ]);
  assert.equal(pageDocToMarkdown(docWithTrailingBreak), "@codex\n");
});

test("markdownToPageJson plain-paragraph fast path matches full parser across autolinks, bare list markers, BOM, NUL, and prose", async () => {
  const { markdownToPageJson } = await import("../dist/page-document-ast.js");
  const cases = [
    "",
    "Note mail-40-1-15009",
    "Reading channel-warm-1",
    "刚拉完线上遥测，确认 P95 已压到 43.2 ms。",
    "Issue #12 mid-line hash and 2 + 2 = 4",
    "WWW.example.com",
    "Www.Example.com",
    "Visit WWW.example.com/docs today",
    "www.example.com",
    "1.",
    "42)",
    "1. item",
    "42) item",
    "\uFEFF# Title",
    "\uFEFFPlain with BOM",
    "Embedded\u0000NUL",
    "\u00A0# Heading after NBSP",
    "\u3000Ideographic space",
    "   Indented line",
    "Trailing spaces   ",
    "---",
    "===",
    "- bullet",
    "+ bullet",
    "> quote",
    "# Heading",
    "foo@bar.com",
    "https://xmatrix.page",
    "&amp; entity",
    "a\\*escaped",
  ];
  for (const sample of cases) {
    const fastOrDefault = markdownToPageJson(sample);
    const forcedFull = markdownToPageJson(sample, { onSourceText: () => {} });
    assert.deepEqual(
      fastOrDefault,
      forcedFull,
      `fast path diverged from full parser for ${JSON.stringify(sample)}`,
    );
  }

  // Multi-megabyte single-line CJK & emoji inputs (matching page-session 16 MiB UTF-8 ceiling tests)
  // must scan linearly with zero V8 RegExp stack recursion, and still fall back on trailing NUL.
  const hugeCjk = "页".repeat(5_600_000);
  assert.equal(markdownToPageJson(hugeCjk).content?.[0]?.content?.[0]?.text?.length, 5_600_000);
  const hugeEmoji = "🚀".repeat(2_800_000);
  assert.equal(markdownToPageJson(hugeEmoji).content?.[0]?.content?.[0]?.text?.length, 5_600_000);
  const trailingNul = `${"页".repeat(4_096)}\u0000`;
  assert.deepEqual(markdownToPageJson(trailingNul), markdownToPageJson(trailingNul, { onSourceText: () => {} }));
});
