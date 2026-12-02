const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { formatMobileProvenanceTime } = require("./mobile-run-status.ts");

test("formatMobileProvenanceTime formats ISO timestamp with explicit UTC offset", () => {
  const out = formatMobileProvenanceTime("2026-12-01T23:18:00Z");
  assert.match(out, /UTC(?:[+-]\d+(?::\d{2})?)?$/);
  assert.match(out, /\d{2}:\d{2}/);
});
