const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  buildPageCollaborators,
  extractPageSummaryExcerpt,
} = require("./page-details-model.ts");

test("extractPageSummaryExcerpt skips headings and code fences and returns clean lead prose", () => {
  const md = [
    "# Release Guide",
    "",
    "```bash",
    "echo should be skipped",
    "```",
    "",
    "## 1. Rollout",
    "",
    "Deploy **Hub** first and hold `5%` canary traffic for [2 hours](https://example.com).",
    "",
    "## 2. Rollback",
    "",
    "Revert on 5xx > 0.5%.",
  ].join("\n");
  assert.equal(
    extractPageSummaryExcerpt(md, 160),
    "Deploy Hub first and hold 5% canary traffic for 2 hours. Revert on 5xx > 0.5%.",
  );
  assert.equal(extractPageSummaryExcerpt("# Title Only\n\n## Empty", 120), null);
});

test("buildPageCollaborators prioritizes live presence, deduplicates recent editors, and falls back to members", () => {
  const rows = buildPageCollaborators({
    present: [
      { state: { user: { id: "u-1", name: "Daniel", color: "#111", kind: "user" }, activity: "editing" } },
      { state: { user: { id: "a-1", name: "antigravity:2", color: "#222", kind: "agent" }, activity: "writing" } },
    ],
    presentFace: (state) => ({ kind: state.user?.kind === "agent" ? "agent" : "human", name: state.user?.name ?? "" }),
    awarenessUpdates: [
      {
        revision: 4,
        createdAt: "2026-12-06T00:00:00Z",
        authors: [
          { kind: "agent", id: "a-1", label: "antigravity:2" },
          { kind: "agent", id: "a-2", label: "cursor:5" },
        ],
      },
    ],
    members: [
      { userId: "u-1", name: "Daniel", role: "owner" },
      { userId: "u-2", name: "Alex", role: "member" },
    ],
    currentUser: { id: "u-1", name: "Daniel" },
  });

  assert.deepEqual(
    rows.map((r) => ({ name: r.name, status: r.status, active: r.active })),
    [
      { name: "Daniel", status: "Editing", active: true },
      { name: "antigravity:2", status: "Writing", active: true },
      { name: "cursor:5", status: "Edited r4", active: false },
      { name: "Alex", status: "Member", active: false },
    ],
  );
});
