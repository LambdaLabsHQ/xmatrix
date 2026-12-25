"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { renderToStaticMarkup } = require("react-dom/server");
const { createElement } = require("react");
require("./typescript-require.cjs").installTypeScriptRequire();

const { FleetCellAgentReadout, FleetMatrix, cellDetailLine } = require("./fleet-matrix.tsx");
const {
  FLEET_MATRIX_COLUMN_WIDTH_CLASS, FLEET_MATRIX_TABLE_CLASS, FLEET_MATRIX_MACHINE_TH_CLASS,
} = require("./fleet-matrix-frames.ts");

test("FleetMatrix cell shows every quota window and the activity detail beyond the label", () => {
  const cell = {
    kind: "agent", state: "running", label: "2 working", detail: "2 working in #release, #design",
    working: 2, account: "owner@example.com",
    usage: [
      { key: "5h", label: "5h", percent: 12, detail: "5-hour window: 12% used · resets in 2h 10m" },
      { key: "1w", label: "1w", percent: 86, detail: "Weekly: 86% used · resets in 3d 1h" },
    ],
  };
  const html = renderToStaticMarkup(createElement(FleetCellAgentReadout, { cell }));
  assert.match(html, /5h/);
  assert.match(html, /12%/);
  assert.match(html, /1w/);
  assert.match(html, /86%/);
  assert.match(html, /in #release, #design/);

  assert.equal(cellDetailLine({ ...cell, state: "running", working: 1, label: "1 working", detail: "Working in #release" }), "in #release");
  assert.equal(cellDetailLine({ ...cell, state: "running", working: 0, label: "Ready", detail: "Ready" }), null);
  assert.equal(cellDetailLine({ ...cell, state: "running", working: 0, label: "Ready", detail: "Ready · 12% quota left" }), null);
  assert.equal(cellDetailLine({ ...cell, state: "attention", label: "Refused", detail: "Provider refusing requests" }), "Provider refusing requests");
  assert.equal(cellDetailLine({ ...cell, state: "attention", label: "Sign in", detail: "Not signed in" }), "Not signed in");
  assert.equal(cellDetailLine({ ...cell, state: "offline", label: "On", detail: "Offline · seen 2d ago" }), "Offline · seen 2d ago");
});

test("FleetMatrix keeps column widths fixed so long cell text wraps vertically instead of widening columns", () => {
  assert.match(FLEET_MATRIX_TABLE_CLASS, /\btable-fixed\b/);
  assert.equal(FLEET_MATRIX_COLUMN_WIDTH_CLASS, "w-[9.5rem]");
  const columns = Array.from({ length: 8 }, (_, i) => ({ harness: `agent-${i}`, summary: "Ready" }));
  const rows = [{
    key: "machine", name: "machine", heading: "machine", dimmed: false,
    cells: {
      "agent-0": {
        kind: "agent", state: "running", label: "1 working", working: 1,
        detail: "1 working in #a-very-long-channel-name-that-used-to-widen-the-column, #another-long-channel",
        usage: [{ key: "1w", label: "Claude & GPT · 1w", percent: 22 }],
      },
    },
  }];
  const html = renderToStaticMarkup(createElement(FleetMatrix, {
    columns, rows, selected: null, onSelect: () => {}, editors: [],
  }));
  // One fixed-width heading for every agent column (even beyond the old six-column fill cutoff).
  assert.equal((html.match(/<th scope="col"/g) ?? []).length, 9);
  assert.equal((html.match(/<th scope="col" class="[^"]*\bw-\[9\.5rem\]/g) ?? []).length, 8);
  assert.match(FLEET_MATRIX_MACHINE_TH_CLASS, /\bw-56\b/);
  // A trailing auto-width filler column absorbs spare width; every body row carries it too.
  assert.match(html, /<th aria-hidden="true" class="border-b border-foreground\/10"><\/th>/);
  assert.match(html, /<td aria-hidden="true" class="border-b border-foreground\/10"><\/td>/);
  // Long activity detail wraps within the fixed cell width instead of setting a nowrap min width.
  const detail = /<span data-testid="fleet-cell-detail"[^>]*>/.exec(html)?.[0] ?? "";
  assert.match(detail, /whitespace-normal/);
  assert.match(detail, /overflow-wrap:anywhere/);
  assert.doesNotMatch(detail, /\btruncate\b/);
});
