"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { renderToStaticMarkup } = require("react-dom/server");
const { createElement } = require("react");
require("./typescript-require.cjs").installTypeScriptRequire();

const { FleetCellAgentReadout, cellDetailLine } = require("./fleet-matrix.tsx");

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
