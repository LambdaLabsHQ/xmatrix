const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();
const {
  MERMAID_MAX_SOURCE_CHARS,
  getCachedMermaidSvg,
  isMermaidLanguage,
  normalizeMermaidSource,
  renderMermaidSvg,
} = require("./mermaid-renderer.ts");
const { codeLanguageLabel } = require("../dashboard/code-highlight.ts");

test("isMermaidLanguage and codeLanguageLabel classify mermaid fences as diagrams", () => {
  assert.equal(isMermaidLanguage("mermaid"), true);
  assert.equal(isMermaidLanguage("MERMAID"), true);
  assert.equal(isMermaidLanguage("  mmd "), true);
  assert.equal(isMermaidLanguage("ts"), false);
  assert.equal(isMermaidLanguage(""), false);

  assert.deepEqual(codeLanguageLabel("mermaid"), { name: "Mermaid", kind: "diagram" });
  assert.deepEqual(codeLanguageLabel("mmd"), { name: "Mermaid", kind: "diagram" });
});

test("renderMermaidSvg enforces empty, size-cap, and non-browser boundaries cleanly", async () => {
  assert.equal(normalizeMermaidSource("  graph TD\r\n  A-->B  "), "graph TD\n  A-->B");
  assert.equal(getCachedMermaidSvg("graph TD\nA-->B"), null);

  const empty = await renderMermaidSvg("   \n  ");
  assert.deepEqual(empty, { ok: false, error: "" });

  const oversized = await renderMermaidSvg("a".repeat(MERMAID_MAX_SOURCE_CHARS + 1));
  assert.equal(oversized.ok, false);
  assert.match(oversized.error, /maximum/i);

  const noBrowser = await renderMermaidSvg("graph TD\nA-->B");
  assert.equal(noBrowser.ok, false);
  assert.match(noBrowser.error, /browser/i);
});
