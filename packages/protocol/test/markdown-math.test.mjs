import assert from "node:assert/strict";
import { test } from "node:test";
import { markdownToPageJson, parseMarkdown, parseMathMarkdownSource } from "../dist/index.js";
import { canonicalPageMarkdown, markdownToPageDoc } from "../dist/page-document.js";

const SCREENSHOT_SAMPLE = [
  "把从用户 `pointerdown` 到首帧可见的完整执行定义为有向无环图 $G_m = (V_m, E_m)$（模式 $m \\in \\{\\text{hit},\\ \\text{preload},\\ \\text{miss}\\}$）。每个节点 $v \\in V_m$ 只能是受控原语（`NetHop`、`PgWave`、`R2Batch`、`IdbRead`、`ReactCommit`、`DomReflow`），在协议合法输入包络 $\\mathcal{E} = \\{P \\le 16,\\ B \\le 2000,\\ R \\le 24,\\ M \\le 100,\\ H_{\\text{vp}} \\le 2160\\}$ 上，端到端最坏延迟上界是关键路径上的热带代数（max-plus）求值：",
  "",
  "$$T_{\\max}(m, e) \\;:=\\; \\max_{\\pi \\in \\text{Paths}(G_m)} \\sum_{v \\in \\pi} \\Big( c_0(v) \\;+\\; c_{\\text{item}}(v)\\cdot N(v, e) \\;+\\; c_{\\text{byte}}(v)\\cdot B(v, e) \\Big)$$",
  "",
].join("\n");

test("parses inline and single-line display math from prose without stripping TeX backslashes", () => {
  const json = markdownToPageJson(SCREENSHOT_SAMPLE);
  assert.equal(json.content?.length, 2);

  const paragraph = json.content[0];
  assert.equal(paragraph.type, "paragraph");
  const inlineMathSources = (paragraph.content ?? [])
    .filter((node) => node.type === "markdown_inline")
    .map((node) => node.attrs?.source);
  assert.deepEqual(inlineMathSources, [
    "$G_m = (V_m, E_m)$",
    "$m \\in \\{\\text{hit},\\ \\text{preload},\\ \\text{miss}\\}$",
    "$v \\in V_m$",
    "$\\mathcal{E} = \\{P \\le 16,\\ B \\le 2000,\\ R \\le 24,\\ M \\le 100,\\ H_{\\text{vp}} \\le 2160\\}$",
  ]);

  const block = json.content[1];
  assert.equal(block.type, "markdown");
  const blockText = (block.content ?? []).map((n) => n.text ?? "").join("");
  assert.equal(
    blockText,
    "$$T_{\\max}(m, e) \\;:=\\; \\max_{\\pi \\in \\text{Paths}(G_m)} \\sum_{v \\in \\pi} \\Big( c_0(v) \\;+\\; c_{\\text{item}}(v)\\cdot N(v, e) \\;+\\; c_{\\text{byte}}(v)\\cdot B(v, e) \\Big)$$",
  );

  // Round-trip through ProseMirror doc and canonical serializer must be the identity.
  assert.equal(canonicalPageMarkdown(SCREENSHOT_SAMPLE), SCREENSHOT_SAMPLE);
  assert.ok(markdownToPageDoc(canonicalPageMarkdown(SCREENSHOT_SAMPLE)).eq(markdownToPageDoc(SCREENSHOT_SAMPLE)));
});

test("supports multi-line fenced display math, blockquotes, lists, and standalone multi-line $$ paragraphs", () => {
  const fenced = "$$\n\\begin{aligned}\na &= b \\\\\nc &= d\n\\end{aligned}\n$$\n";
  const fencedJson = markdownToPageJson(fenced);
  assert.equal(fencedJson.content?.length, 1);
  assert.equal(fencedJson.content[0].type, "markdown");
  const parsedFenced = parseMathMarkdownSource(fencedJson.content[0].content?.[0]?.text ?? "", true);
  assert.deepEqual(parsedFenced, {
    tex: "\\begin{aligned}\na &= b \\\\\nc &= d\n\\end{aligned}",
    displayMode: true,
    raw: fenced.trimEnd(),
  });
  assert.equal(canonicalPageMarkdown(fenced), fenced);

  const quoted = "> $$\n> x^2 + y^2 = z^2\n> $$\n";
  const quotedJson = markdownToPageJson(quoted);
  assert.equal(quotedJson.content?.[0]?.type, "blockquote");
  const quotedMath = quotedJson.content?.[0]?.content?.[0];
  assert.equal(quotedMath?.type, "markdown");
  assert.equal(
    parseMathMarkdownSource(quotedMath?.content?.[0]?.text ?? "", true)?.tex,
    "x^2 + y^2 = z^2",
  );
  assert.equal(canonicalPageMarkdown(quoted), quoted);

  const multiLinePara = "$$a +\nb$$\n";
  const multiLineJson = markdownToPageJson(multiLinePara);
  assert.equal(multiLineJson.content?.[0]?.type, "markdown");
  assert.equal(
    parseMathMarkdownSource(multiLineJson.content?.[0]?.content?.[0]?.text ?? "", true)?.tex,
    "a +\nb",
  );
});

test("does not falsely parse currency values, triple dollars, or unclosed $$ as math", () => {
  const currencySamples = [
    "Prices range from $5 to $10 per seat.",
    "Budget is $10-$20 or $100 and $200 USD.",
    "He paid 5$ and 10$ yesterday.",
    "Cash $$$ only.",
    "Cost: $ 5 $ not math.",
  ];
  for (const sample of currencySamples) {
    const json = markdownToPageJson(sample);
    const hasMath = JSON.stringify(json).includes("markdown_inline") || JSON.stringify(json).includes('"type":"markdown"');
    assert.equal(hasMath, false, `expected plain prose for currency sample: ${sample}`);
  }

  const unclosed = "$$\nnot closed\n\nNext paragraph stays normal.\n";
  const unclosedJson = markdownToPageJson(unclosed);
  assert.equal(unclosedJson.content?.length, 2);
  assert.equal(unclosedJson.content?.[0]?.type, "paragraph");
  assert.equal(unclosedJson.content?.[1]?.type, "paragraph");
});

test("preserves code spans, fenced code blocks, escaped dollars, and LaTeX \\$ / \\\\$", () => {
  const codeAndMath = [
    "Inline code `$G_m = (V_m, E_m)$` and real math $G_m$ and escaped \\$x\\$.",
    "",
    "```latex",
    "$$x^2 + y^2 = 1$$",
    "```",
    "",
  ].join("\n");
  const json = markdownToPageJson(codeAndMath);
  assert.equal(json.content?.length, 2);
  const para = json.content[0];
  const codeNodes = (para.content ?? []).filter((n) => n.marks?.some((m) => m.type === "code"));
  assert.deepEqual(codeNodes.map((n) => n.text), ["$G_m = (V_m, E_m)$"]);
  const inlineMath = (para.content ?? []).filter((n) => n.type === "markdown_inline");
  assert.deepEqual(inlineMath.map((n) => n.attrs?.source), ["$G_m$"]);
  assert.equal(json.content[1].type, "code_block");
  assert.equal(json.content[1].content?.[0]?.text, "$$x^2 + y^2 = 1$$");
  const once = canonicalPageMarkdown(codeAndMath);
  assert.equal(canonicalPageMarkdown(once), once);
  assert.ok(markdownToPageDoc(once).eq(markdownToPageDoc(codeAndMath)));
  assert.ok(!once.includes("escaped $x$."), "escaped dollars must not become unescaped math");

  // Escaped \$ inside math stays inside math; double backslash before closing $ closes math.
  const escapedInside = markdownToPageJson("Formula $\\$$ and $a + b\\\\$ done.");
  const sources = (escapedInside.content?.[0]?.content ?? [])
    .filter((n) => n.type === "markdown_inline")
    .map((n) => n.attrs?.source);
  assert.deepEqual(sources, ["$\\$$", "$a + b\\\\$"]);

  // Currency values before inline code or parenthesized math must never swallow them.
  const currencyBeforeCodeAndMath = markdownToPageJson("预算 $5 到 $10，行内代码 `$G_m$` 与（$x = 1$）。");
  const paraNodes = currencyBeforeCodeAndMath.content?.[0]?.content ?? [];
  assert.deepEqual(
    paraNodes.filter((n) => n.marks?.some((m) => m.type === "code")).map((n) => n.text),
    ["$G_m$"],
  );
  assert.deepEqual(
    paraNodes.filter((n) => n.type === "markdown_inline").map((n) => n.attrs?.source),
    ["$x = 1$"],
  );
});

test("parseMarkdown handles math inside headings, tables, and lists, and parseMathMarkdownSource ignores raw HTML", () => {
  const tree = parseMarkdown("## Complexity $O(n \\log n)$\n\n| Expr | Note |\n| --- | --- |\n| $a_1 + b_2$ | ok |\n");
  const heading = tree.children[0];
  assert.equal(heading.type, "heading");
  assert.ok(heading.children.some((c) => c.type === "inlineMath" && c.value === "O(n \\log n)"));

  assert.equal(parseMathMarkdownSource("<details><summary>x</summary></details>", true), null);
  assert.equal(parseMathMarkdownSource("<kbd>K</kbd>", false), null);
  assert.equal(parseMathMarkdownSource("[^1]", false), null);
  assert.equal(parseMathMarkdownSource("$$$", true), null);
  assert.equal(parseMathMarkdownSource("$$   $$", true), null);
});
