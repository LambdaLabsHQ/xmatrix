const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { mergePersistedAndLiveSteps, summarizeWorkSteps, workTallyLine } = require("./work-activity-summary.ts");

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

test("mergePersistedAndLiveSteps deduplicates continuous and post-refresh streams while enriching diffs", () => {
  const s1 = { tool: "Read", detail: "a.ts", at: "2026-12-01T18:00:01Z" };
  const s2 = { tool: "Edit", detail: "a.ts", at: "2026-12-01T18:00:03Z" };
  const s2WithDiff = { tool: "Edit", detail: "a.ts", diff: "-old\n+new", at: "2026-12-01T18:00:04Z" };
  const s3 = { tool: "Bash", detail: "pnpm test", at: "2026-12-01T18:00:06Z" };

  // Refresh before any live frame arrives: keeps persisted steps intact.
  assert.deepEqual(mergePersistedAndLiveSteps([s1, s2], []), [s1, s2]);

  // Continuous watcher: live holds all persisted steps + late diff + newer step.
  assert.deepEqual(
    mergePersistedAndLiveSteps([s1, s2], [s1, s2WithDiff, s3]),
    [s1, { ...s2, diff: "-old\n+new" }, s3],
  );

  // Refresh while s2 is active: resync live starts at s2 (with diff), then s3 arrives.
  assert.deepEqual(
    mergePersistedAndLiveSteps([s1, s2], [s2WithDiff, s3]),
    [s1, { ...s2, diff: "-old\n+new" }, s3],
  );

  // Refresh while thinking between s2 and s3: live starts at s3 (zero overlap).
  assert.deepEqual(
    mergePersistedAndLiveSteps([s1, s2], [s3]),
    [s1, s2, s3],
  );

  // Checkpoint catches up with s3 while post-refresh live still holds [s2, s3].
  assert.deepEqual(
    mergePersistedAndLiveSteps([s1, s2WithDiff, s3], [s2WithDiff, s3]),
    [s1, s2WithDiff, s3],
  );
});
