const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { summarizeWorkSteps, workTallyLine } = require("./work-activity-summary.ts");

test("workTallyLine names elapsed time and cumulative action count cleanly", () => {
  assert.equal(workTallyLine("5s", 0), "working 5s");
  assert.equal(workTallyLine("12s", 1), "working 12s · 1 action");
  assert.equal(workTallyLine("2m 12s", 20), "working 2m 12s · 20 actions");
});

test("summarizeWorkSteps groups steps by frequency, breaks ties by first appearance, and bounds wide stretches", () => {
  assert.equal(summarizeWorkSteps([]), "");
  assert.equal(summarizeWorkSteps([{ tool: "Read" }]), "Read");
  assert.equal(
    summarizeWorkSteps([
      { tool: "Bash" },
      { tool: "Read" },
      { tool: "Edit" },
      { tool: "Read" },
      { tool: "Bash" },
      { tool: "Read" },
    ]),
    "Read ×3 · Bash ×2 · Edit",
  );
  assert.equal(
    summarizeWorkSteps([
      { tool: "Read" },
      { tool: "Grep" },
      { tool: "Edit" },
      { tool: "Bash" },
      { tool: "Write" },
      { tool: "WebSearch" },
    ], 4),
    "Read · Grep · Edit · Bash · +2 more",
  );
});
