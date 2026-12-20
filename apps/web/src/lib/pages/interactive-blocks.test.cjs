const assert = require("node:assert/strict");
const { test } = require("node:test");
const { installTypeScriptRequire } = require("../../components/dashboard/typescript-require.cjs");

installTypeScriptRequire();

const {
  evaluateCalcFormula,
  extractPublicPageFaqs,
  parseCalcBlock,
  parseChecklistBlock,
  parseCompareBlock,
  parseFaqBlock,
  parsePollBlock,
} = require("./interactive-blocks.ts");

test("parseCompareBlock parses optional title and GFM table rows cleanly", () => {
  const block = parseCompareBlock([
    "title: Multi-Agent Workspace Comparison",
    "| Tool | Living Docs | Multi-Agent |",
    "| --- | --- | --- |",
    "| xMatrix | Yes | Yes |",
    "| Chat App | No | Partial |",
  ].join("\n"));
  assert.equal(block?.title, "Multi-Agent Workspace Comparison");
  assert.deepEqual(block?.headers, ["Tool", "Living Docs", "Multi-Agent"]);
  assert.equal(block?.rows.length, 2);
  assert.deepEqual(block?.rows[0], ["xMatrix", "Yes", "Yes"]);
});

test("parseChecklistBlock parses checked and unchecked items", () => {
  const block = parseChecklistBlock([
    "title: Launch Checklist",
    "- [x] Verify canonical xmatrix.page URL",
    "- [ ] Publish X thread",
  ].join("\n"));
  assert.equal(block?.title, "Launch Checklist");
  assert.deepEqual(block?.items, [
    { checked: true, text: "Verify canonical xmatrix.page URL" },
    { checked: false, text: "Publish X thread" },
  ]);
});

test("evaluateCalcFormula safely evaluates arithmetic and rejects unsafe syntax or division by zero", () => {
  assert.equal(evaluateCalcFormula("agents * hours * rate * 22", { agents: 4, hours: 6, rate: 1.5 }), 792);
  assert.equal(evaluateCalcFormula("(a + b) / 2", { a: 10, b: 20 }), 15);
  assert.equal(evaluateCalcFormula("-a + 5", { a: 3 }), 2);
  assert.equal(evaluateCalcFormula("a / 0", { a: 10 }), null);
  assert.equal(evaluateCalcFormula("process.exit(1)", { process: 1 }), null);
  assert.equal(evaluateCalcFormula("unknownVar + 1", { a: 1 }), null);

  const calc = parseCalcBlock([
    "title: Token Cost Estimator",
    "input agents: Active Agents = 4 (1..20, step 1)",
    "input rate: Daily Cost = 10 (1..100, step 1)",
    "output monthly: Monthly Spend = agents * rate * 30 ($/mo)",
  ].join("\n"));
  assert.equal(calc?.title, "Token Cost Estimator");
  assert.equal(calc?.inputs.length, 2);
  assert.equal(calc?.outputs[0]?.unit, "$/mo");
});

test("parseFaqBlock and extractPublicPageFaqs extract Q&A pairs for FAQPage JSON-LD", () => {
  const faq = parseFaqBlock([
    "title: Frequently Asked",
    "Q: How does live co-editing work?",
    "A: People and agents edit the same page with revision history.",
    "Q: 支持中文吗？",
    "A: 支持中英双语。",
  ].join("\n"));
  assert.equal(faq?.title, "Frequently Asked");
  assert.equal(faq?.items.length, 2);

  const md = "# Guide\n\n```xmatrix-faq\nQ: Question one?\nA: Answer one.\n```\n";
  assert.deepEqual(extractPublicPageFaqs(md), [{ question: "Question one?", answer: "Answer one." }]);
});

test("parsePollBlock parses explicit or derived poll ids and requires at least 2 options", () => {
  const poll = parsePollBlock([
    "id: workflow-poll",
    "question: How do you run coding agents?",
    "- One terminal per task",
    "- Shared living workspace",
  ].join("\n"));
  assert.equal(poll?.id, "workflow-poll");
  assert.equal(poll?.options.length, 2);

  const derived = parsePollBlock("question: Best model?\n- Option A\n- Option B");
  assert.match(derived?.id ?? "", /^poll-[a-z0-9]+$/u);
  assert.equal(parsePollBlock("question: Too few?\n- Only one"), null);
});
