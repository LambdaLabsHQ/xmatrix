const assert = require("node:assert/strict");
const { agentFaceUrl, staticFace, XMATRIX_FACE_URL } = require("@xmatrix/protocol");
const { test } = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  AGENT_LIVE_AWARENESS_FRESH_MS,
  buildPageCollaborators,
  extractPageSummaryExcerpt,
  resolvePageCursorPresence,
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

test("buildPageCollaborators keeps signed-in viewer online at top and deduplicates live agents against historical edits", () => {
  const rows = buildPageCollaborators({
    present: [
      // Mirrors live PageSession awareness without user.id while awarenessUpdates carries an agent UUID.
      { state: { user: { name: "antigravity", color: "#9333ea", kind: "agent" }, activity: "editing" } },
    ],
    presentFace: (state) => ({ kind: state.user?.kind === "agent" ? "agent" : "user", name: state.user?.name ?? "" }),
    awarenessUpdates: [
      {
        revision: 27,
        createdAt: "2026-12-09T08:00:00Z",
        authors: [{ kind: "user", id: "u-daniel", label: "Daniel" }],
      },
      {
        revision: 14,
        createdAt: "2026-12-09T07:00:00Z",
        authors: [{ kind: "agent", id: "agent-uuid-ag", label: "antigravity" }],
      },
      {
        revision: 9,
        createdAt: "2026-12-09T06:00:00Z",
        authors: [{ kind: "agent", id: "agent-uuid-grok", label: "grok" }],
      },
    ],
    members: [
      { userId: "u-daniel", name: "Daniel", role: "owner" },
    ],
    currentUser: { id: "u-daniel", name: "Daniel" },
    currentUserActivity: "viewing",
  });

  assert.deepEqual(
    rows.map((r) => ({ name: r.name, status: r.status, active: r.active, live: r.live, avatarStatus: r.avatarStatus })),
    [
      { name: "Daniel", status: "Online", active: true, live: false, avatarStatus: "online" },
      { name: "antigravity", status: "Editing", active: true, live: true, avatarStatus: "busy" },
      { name: "grok", status: "Edited r9", active: false, live: false, avatarStatus: undefined },
    ],
  );
});

test("resolvePageCursorPresence keeps freshly-updated Agent awareness active before liveOnPage catches up and hides stale resting cursors", () => {
  const now = 1_700_000_000_000;
  const freshAgent = {
    user: { id: "agent-1", name: "antigravity", color: "#9333ea", kind: "agent", conversationId: "conv-1" },
    activity: "editing",
    updatedAt: now - 3_000,
  };
  // Even before `usePageAgents` refreshes `liveOnPage`, fresh Yjs awareness renders active immediately.
  assert.equal(resolvePageCursorPresence(freshAgent, [], now), "active");

  // Once stale and absent from `liveOnPage`, resting Agent carets hide cleanly.
  const staleAgent = { ...freshAgent, updatedAt: now - AGENT_LIVE_AWARENESS_FRESH_MS - 5_000 };
  assert.equal(resolvePageCursorPresence(staleAgent, [], now), null);

  // When `liveOnPage` has a live idle Run, a fresh edit still shows active while an older resting state parks calmly as idle.
  const idleRun = [{ conversationId: "conv-1", instanceId: "inst-1", name: "antigravity:2", harness: "agy", status: "idle", activity: "viewing" }];
  assert.equal(resolvePageCursorPresence(freshAgent, idleRun, now), "active");
  assert.equal(resolvePageCursorPresence(staleAgent, idleRun, now), "idle");
});

test("buildPageCollaborators enriches live Agent rows with instanceId and conversationId for CursorInstancePopover", () => {
  const rows = buildPageCollaborators({
    present: [
      {
        state: {
          user: { name: "claude", color: "#ea580c", kind: "agent", conversationId: "conv-42" },
          activity: "editing",
        },
      },
    ],
    presentFace: (state) => ({ kind: "agent", name: state.user.name }),
    awarenessUpdates: [],
    members: [],
    liveOnPage: [
      { conversationId: "conv-42", instanceId: "inst-claude-42", name: "claude:1", status: "busy", activity: "editing" },
    ],
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].instanceId, "inst-claude-42");
  assert.equal(rows[0].conversationId, "conv-42");
  assert.equal(rows[0].color, "#ea580c");
});

test("buildPageCollaborators resolves delegated agent harness faces and system housekeeping faces without colliding with the owner", () => {
  const rows = buildPageCollaborators({
    present: [],
    presentFace: (state) => ({ kind: "user", id: state.user?.id ?? "", name: state.user?.name ?? "" }),
    awarenessUpdates: [
      {
        revision: 12,
        createdAt: "2026-12-12T20:00:00Z",
        authors: [{ kind: "agent", id: "memory-organizer:codex", label: "Memory Organizer (codex)", harness: "codex", ownerUserId: "u-daniel" }],
      },
      {
        revision: 11,
        createdAt: "2026-12-12T19:00:00Z",
        authors: [{ kind: "user", id: "system:norn-auto-retire", label: "Norn auto-retire", ownerUserId: "u-daniel", system: true }],
      },
    ],
    members: [],
    currentUser: { id: "u-daniel", name: "Daniel" },
  });

  const organizer = rows.find((row) => row.name === "Memory Organizer (codex)");
  assert.ok(organizer);
  assert.deepEqual(organizer.face, {
    kind: "agent",
    name: "Memory Organizer (codex)",
    harness: "codex",
    id: "memory-organizer:codex",
  });
  assert.equal(staticFace(organizer.face)?.imageUrl, agentFaceUrl("codex"));

  const systemRow = rows.find((row) => row.name === "Norn auto-retire");
  assert.ok(systemRow);
  assert.deepEqual(systemRow.face, { kind: "system", name: "Norn auto-retire" });
  assert.equal(staticFace(systemRow.face)?.imageUrl, XMATRIX_FACE_URL);
});
