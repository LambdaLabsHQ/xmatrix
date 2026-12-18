const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();
const {
  MATH_MAX_SOURCE_CHARS,
  getCachedMathHtml,
  normalizeMathSource,
  renderMathHtml,
} = require("./math-renderer.ts");

test("renderMathHtml renders inline and display LaTeX including CJK text and caches synchronously", async () => {
  assert.equal(normalizeMathSource("  x^2 +\r\n  y^2  "), "x^2 +\n  y^2");

  const inline = await renderMathHtml("G_m = (V_m, E_m)", false);
  assert.equal(inline.ok, true);
  assert.ok(inline.html.includes('class="katex"'));
  assert.equal(getCachedMathHtml("G_m = (V_m, E_m)", false), inline.html);

  const display = await renderMathHtml(
    "T_{\\max}(m, e) \\;:=\\; \\max_{\\pi \\in \\text{Paths}(G_m)} \\sum_{v \\in \\pi} \\Big( c_0(v) \\;+\\; c_{\\text{item}}(v)\\cdot N(v, e) \\Big)",
    true,
  );
  assert.equal(display.ok, true);
  assert.ok(display.html.includes("katex-display"));

  const cjk = await renderMathHtml("\\text{延迟上界} = \\alpha + \\beta", false);
  assert.equal(cjk.ok, true);
  assert.ok(cjk.html.includes("延迟上界"));
});

test("renderMathHtml enforces size caps, rejects invalid syntax cleanly, and disables untrusted TeX commands", async () => {
  const empty = await renderMathHtml("   \n  ", false);
  assert.deepEqual(empty, { ok: false, error: "" });

  const oversized = await renderMathHtml("x".repeat(MATH_MAX_SOURCE_CHARS + 1), false);
  assert.equal(oversized.ok, false);
  assert.match(oversized.error, /maximum/i);

  const invalid = await renderMathHtml("\\frac{1}{", false);
  assert.equal(invalid.ok, false);

  // Security boundary: trust:false must never emit an interactive <a>/href from \href{javascript:...}.
  const untrustedHref = await renderMathHtml("\\href{javascript:alert(1)}{click}", false);
  if (untrustedHref.ok) {
    assert.ok(!/<a\b/iu.test(untrustedHref.html), "trust:false must not render <a> elements");
    assert.ok(!/\bhref\s*=/iu.test(untrustedHref.html), "trust:false must not render href attributes");
  }
});
