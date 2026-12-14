const assert = require("node:assert/strict");
const test = require("node:test");

require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { parseCalloutMarker } = require("./callout-model.ts");

test("parseCalloutMarker recognizes all five GFM alert kinds case-insensitively and strips the marker line", () => {
  assert.deepEqual(parseCalloutMarker("[!NOTE]\nBackground details"), {
    kind: "note",
    label: "Note",
    remainder: "Background details",
  });
  assert.deepEqual(parseCalloutMarker("[!tip] Inline tip text"), {
    kind: "tip",
    label: "Tip",
    remainder: "Inline tip text",
  });
  assert.deepEqual(parseCalloutMarker("[!IMPORTANT]\r\nMust read"), {
    kind: "important",
    label: "Important",
    remainder: "Must read",
  });
  assert.deepEqual(parseCalloutMarker("[!WARNING]"), {
    kind: "warning",
    label: "Warning",
    remainder: "",
  });
  assert.deepEqual(parseCalloutMarker("  [!CAUTION] Irreversible action"), {
    kind: "caution",
    label: "Caution",
    remainder: "Irreversible action",
  });
});

test("parseCalloutMarker leaves ordinary blockquotes and unknown tags untouched", () => {
  assert.equal(parseCalloutMarker("Just a normal quote"), null);
  assert.equal(parseCalloutMarker("[!UNKNOWN] Nope"), null);
  assert.equal(parseCalloutMarker("Prefix [!NOTE] mid-line"), null);
  assert.equal(parseCalloutMarker(""), null);
});
