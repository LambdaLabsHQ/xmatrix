const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { collectOpenRedexes, resolveDocumentOpeningAnchor } = require("./live-redex-index.ts");

function row(id, overrides = {}) {
  return {
    id: `message:${id}`,
    messageId: id,
    channelId: "ch-1",
    author: "Daniel",
    body: "Settled prose.",
    sentAt: "2026-12-05T18:00:00.000Z",
    face: { kind: "user", label: "Daniel" },
    senderKind: "user",
    ...overrides,
  };
}

test("collectOpenRedexes includes only viewer-actionable open items and ignores live GitHub facts, agent cards, and unverified historical alerts", () => {
  const openReduction = [
    "```comment",
    "target: m-1",
    "quote: hello",
    "status: open",
    "```",
    "Is this number net of refunds?",
  ].join("\n");
  const resolvingReduction = [
    "```comment",
    "target: m-1",
    "quote: hello",
    "status: resolving",
    "```",
    "Waiting for AI to summarize and crystallize.",
  ].join("\n");
  const resolvedReduction = [
    "```comment",
    "target: m-1",
    "quote: hello",
    "status: resolved",
    "```",
    "Confirmed.",
  ].join("\n");

  const rows = [
    row("prose-1", { body: "Normal settled prose." }),
    row("red-open", { body: openReduction }),
    row("red-resolving", { body: resolvingReduction }),
    row("red-done", { body: resolvedReduction }),
    row("norn-open-me", {
      senderKind: "system",
      provenance: "system_fact",
      metadata: {
        xmatrixSystemNotice: true,
        nornRequest: { ref: "req-1", verb: "ask", text: "Choose mode", header: "Wave 确认", holder: "@Daniel", holderKind: "person", holderUserId: "u-1" },
      },
    }),
    row("norn-open-other", {
      senderKind: "system",
      provenance: "system_fact",
      metadata: {
        xmatrixSystemNotice: true,
        nornRequest: { ref: "req-other", verb: "ask", text: "Choose mode", header: "他人确认", holder: "@Alice", holderKind: "person", holderUserId: "u-2" },
      },
    }),
    row("norn-open-agent", {
      senderKind: "system",
      provenance: "system_fact",
      metadata: {
        xmatrixSystemNotice: true,
        nornRequest: { ref: "req-agent", verb: "ask", text: "Check CI", header: "Agent 决策", holder: "@codex:1", holderKind: "agent", holderUserId: null },
      },
    }),
    row("norn-done", {
      senderKind: "system",
      provenance: "system_fact",
      metadata: {
        xmatrixSystemNotice: true,
        nornRequest: { ref: "req-2", verb: "ask", text: "Done", holder: "@Daniel", holderKind: "person", holderUserId: "u-1" },
      },
      commandNotices: [{ messageId: "n-1", body: "@Daniel answered: Yes", sentAt: "2026-12-05T18:01:00.000Z" }],
    }),
    row("cross-space-pending", {
      senderKind: "system",
      provenance: "system_fact",
      metadata: {
        crossSpaceRead: { grantId: "grant-open", spaceId: "space-1", ownerUserId: "u-1" },
      },
    }),
    row("cross-space-settled", {
      senderKind: "system",
      provenance: "system_fact",
      metadata: {
        crossSpaceRead: { grantId: "grant-approved", spaceId: "space-1", ownerUserId: "u-1" },
      },
    }),
    row("fix-receipt-static", {
      senderKind: "app",
      provenance: "system_fact",
      metadata: { xmatrixConnectorFixes: [{ providerId: "gmail", actionId: "read", remedy: { kind: "reconnect" } }] },
    }),
    row("gh-commit-running", {
      senderKind: "app",
      githubSlip: [{
        kind: "workflow_run",
        item: row("wf-a8919f4", {
          senderKind: "app",
          metadata: {
            xmatrixGitHubWorkflowRun: {
              kind: "group",
              repository: "LambdaLabsHQ/xmatrix",
              sha: "a8919f4",
              state: "running",
              runs: [],
            },
          },
        }),
      }],
    }),
    row("gh-pr-live", {
      senderKind: "app",
      githubSlip: [{
        kind: "pull_request",
        ref: { repository: "a/b", number: 2732, url: "https://github.com/a/b/pull/2732" },
        items: [row("pr-2732", {
          senderKind: "app",
          metadata: { xmatrixGitHubPullRequest: { repository: "a/b", number: 2732, url: "https://github.com/a/b/pull/2732", event: "status", state: "ci_running" } },
        })],
      }],
    }),
    row("gh-pr-autofold", {
      senderKind: "app",
      autoFold: {
        kind: "pr_lifecycle",
        id: "fold-pr:a/b#2758",
        ref: { repository: "a/b", number: 2758, url: "https://github.com/a/b/pull/2758" },
        needsAttention: true,
        pendingReview: true,
      },
    }),
    row("turn-failure-old", {
      senderKind: "agent",
      metadata: {
        xmatrixTurnFailure: true,
        xmatrixFailureEvidence: { version: 1, category: "http", httpStatuses: [502], codes: [], requestIds: [], websocketCloseCodes: [], exitCodes: [] },
      },
    }),
  ];

  const redexes = collectOpenRedexes(rows, {
    viewerUserId: "u-1",
    pendingCrossSpaceGrantIds: new Set(["grant-open"]),
  });
  assert.deepEqual(
    redexes.map((r) => [r.blockId, r.kind, r.rowIndex]),
    [
      ["red-open", "reduction_request", 1],
      ["norn-open-me", "norn_request", 4],
      ["cross-space-pending", "cross_space_read", 8],
    ],
  );
});

test("resolveDocumentOpeningAnchor lands on non-tail open Redex or active cursor, else opens at the document frontier", () => {
  const rows = [row("b-0"), row("b-1"), row("b-2"), row("b-3")];

  // 1. Open Redex mid-document -> anchors directly on that Redex.
  assert.deepEqual(
    resolveDocumentOpeningAnchor({
      rows,
      openRedexes: [{ blockId: "b-1", rowIndex: 1, kind: "norn_request", label: "待定" }],
    }),
    { index: 1, align: "center", useTailOpening: false },
  );

  // 2. Active working cursor on an earlier block -> anchors on that block.
  assert.deepEqual(
    resolveDocumentOpeningAnchor({
      rows,
      openRedexes: [],
      activeCursorBlockIds: new Set(["b-2"]),
    }),
    { index: 2, align: "center", useTailOpening: false },
  );

  // 3. Open Redex or active cursor on tail block -> instant tail opening.
  assert.deepEqual(
    resolveDocumentOpeningAnchor({
      rows,
      openRedexes: [{ blockId: "b-3", rowIndex: 3, kind: "norn_request", label: "待定" }],
    }),
    { index: "LAST", align: "end", useTailOpening: true },
  );

  // 4. Settled document with no non-tail redex or active cursor -> opens at the latest frontier.
  assert.deepEqual(
    resolveDocumentOpeningAnchor({
      rows,
      openRedexes: [],
    }),
    { index: "LAST", align: "end", useTailOpening: true },
  );

  // 5. Explicit jump target row (Flow row line-2 preview click) paints directly at that row on frame 1,
  // taking precedence over earlier open redexes / active cursors.
  assert.deepEqual(
    resolveDocumentOpeningAnchor({
      rows,
      openRedexes: [{ blockId: "b-0", rowIndex: 0, kind: "norn_request", label: "待定" }],
      activeCursorBlockIds: new Set(["b-1"]),
      targetRowIndex: 2,
    }),
    { index: 2, align: "center", useTailOpening: false },
  );

  // 6. Explicit jump target on the tail row keeps instant tail opening.
  assert.deepEqual(
    resolveDocumentOpeningAnchor({
      rows,
      openRedexes: [{ blockId: "b-0", rowIndex: 0, kind: "norn_request", label: "待定" }],
      targetRowIndex: 3,
      targetSource: "explicit",
    }),
    { index: "LAST", align: "end", useTailOpening: true },
  );

  // 7. Preview jump target on the tail row yields to a mid-document open Redex,
  // while still beating a stray earlier working cursor when no Redex is open.
  assert.deepEqual(
    resolveDocumentOpeningAnchor({
      rows,
      openRedexes: [{ blockId: "b-1", rowIndex: 1, kind: "norn_request", label: "待定" }],
      targetRowIndex: 3,
      targetSource: "preview",
    }),
    { index: 1, align: "center", useTailOpening: false },
  );
  assert.deepEqual(
    resolveDocumentOpeningAnchor({
      rows,
      openRedexes: [],
      activeCursorBlockIds: new Set(["b-1"]),
      targetRowIndex: 3,
      targetSource: "preview",
    }),
    { index: "LAST", align: "end", useTailOpening: true },
  );

  // 8. A sidebar preview target superseded by newer appended tail rows opens at LAST,
  // while a mid-document insert (higher sequence) or mid-document edit (newer editedAt) still focuses directly.
  const timedRows = [
    row("m-1", { sequence: 1, sentAt: "2026-12-05T18:00:00.000Z" }),
    row("m-2", { sequence: 2, sentAt: "2026-12-05T18:01:00.000Z" }),
    row("m-3", { sequence: 3, sentAt: "2026-12-05T18:02:00.000Z" }),
  ];
  assert.deepEqual(
    resolveDocumentOpeningAnchor({ rows: timedRows, openRedexes: [], targetRowIndex: 1, targetSource: "preview" }),
    { index: "LAST", align: "end", useTailOpening: true },
  );
  const editedMidRows = [
    row("m-1", { sequence: 1, sentAt: "2026-12-05T18:00:00.000Z", editedAt: "2026-12-05T18:05:00.000Z" }),
    row("m-2", { sequence: 2, sentAt: "2026-12-05T18:01:00.000Z" }),
  ];
  assert.deepEqual(
    resolveDocumentOpeningAnchor({ rows: editedMidRows, openRedexes: [], targetRowIndex: 0, targetSource: "preview" }),
    { index: 0, align: "center", useTailOpening: false },
  );
  const insertedMidRows = [
    row("m-1", { sequence: 1, sentAt: "2026-12-05T18:00:00.000Z" }),
    row("m-4", { sequence: 4, sentAt: "2026-12-05T18:04:00.000Z" }),
    row("m-2", { sequence: 2, sentAt: "2026-12-05T18:01:00.000Z" }),
  ];
  assert.deepEqual(
    resolveDocumentOpeningAnchor({ rows: insertedMidRows, openRedexes: [], targetRowIndex: 1, targetSource: "preview" }),
    { index: 1, align: "center", useTailOpening: false },
  );
});
