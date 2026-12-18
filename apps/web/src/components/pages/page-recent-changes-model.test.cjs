const assert = require("node:assert/strict");
const test = require("node:test");
const { markdownToPageDoc } = require("@xmatrix/protocol/page-document");
const {
  computeRecentDiffHunks,
  resolveRecentDiffBaselineRevision,
  stepRecentDiffIndex,
} = require("./page-recent-changes-model.ts");
const { shouldOpenPageInRecentChanges } = require("./page-open-source.ts");

test("shouldOpenPageInRecentChanges opens inline diff only from Recent with revision history", () => {
  assert.equal(shouldOpenPageInRecentChanges("recent", 2), true);
  assert.equal(shouldOpenPageInRecentChanges("recent", 146), true);
  assert.equal(shouldOpenPageInRecentChanges("recent", 1), false);
  assert.equal(shouldOpenPageInRecentChanges("recent", null), false);
  assert.equal(shouldOpenPageInRecentChanges("tree", 12), false);
  assert.equal(shouldOpenPageInRecentChanges("direct", 12), false);
});

test("resolveRecentDiffBaselineRevision prefers visitSince when unread, else headRevision - 1", () => {
  assert.deepEqual(
    resolveRecentDiffBaselineRevision({ headRevision: 10, visitSince: 7 }),
    { baselineRevision: 7, unread: true },
  );
  assert.deepEqual(
    resolveRecentDiffBaselineRevision({ headRevision: 10, visitSince: 10 }),
    { baselineRevision: 9, unread: false },
  );
  assert.deepEqual(
    resolveRecentDiffBaselineRevision({ headRevision: 10, visitSince: null }),
    { baselineRevision: 9, unread: false },
  );
  assert.deepEqual(
    resolveRecentDiffBaselineRevision({ headRevision: 1, visitSince: null }),
    { baselineRevision: null, unread: false },
  );
});

test("stepRecentDiffIndex wraps cleanly in both directions", () => {
  assert.equal(stepRecentDiffIndex(0, 1, 3), 1);
  assert.equal(stepRecentDiffIndex(2, 1, 3), 0);
  assert.equal(stepRecentDiffIndex(0, -1, 3), 2);
  assert.equal(stepRecentDiffIndex(1, 0, 3), 1);
  assert.equal(stepRecentDiffIndex(0, 1, 0), 0);
});

test("computeRecentDiffHunks produces inline added/removed changes and guards unhydrated empty docs", () => {
  const baseline = [
    "# Design Guidelines",
    "",
    "Unchanged opening paragraph.",
    "",
    "## Lists",
    "",
    "Memory defaults to Tree view.",
    "",
    "Deprecated rule to remove.",
  ].join("\n");

  const current = [
    "# Design Guidelines",
    "",
    "Unchanged opening paragraph.",
    "",
    "## Lists",
    "",
    "Memory defaults to Recent view.",
    "",
    "Brand new added paragraph.",
  ].join("\n");

  const baseDoc = markdownToPageDoc(baseline);
  const liveDoc = markdownToPageDoc(current);

  const emptyDoc = markdownToPageDoc("");
  assert.deepEqual(computeRecentDiffHunks(emptyDoc, baseDoc, baseline), { hunks: [], ready: false });

  const { hunks, ready } = computeRecentDiffHunks(liveDoc, baseDoc, baseline);
  assert.equal(ready, true);
  assert.equal(hunks.length, 2);

  // Hunk 0: inline word replacement ("Tree" removed, "Recent" added)
  const firstChanges = hunks[0].changes;
  assert.ok(firstChanges.some((c) => c.kind === "added" && !c.block));
  assert.ok(firstChanges.some((c) => c.kind === "removed" && c.text.includes("Tree")));

  // Hunk 1: replaced paragraph ("Deprecated rule..." removed, "Brand new added..." added)
  const secondChanges = hunks[1].changes;
  assert.ok(secondChanges.some((c) => c.kind === "added"));
  assert.ok(secondChanges.some((c) => c.kind === "removed" && c.text.includes("Deprecated")));

  // Memoized repeat call for the same (liveDoc, baseDoc) returns the cached hunks instance directly.
  const cached = computeRecentDiffHunks(liveDoc, baseDoc, baseline);
  assert.equal(cached.ready, true);
  assert.equal(cached.hunks, hunks);
});
