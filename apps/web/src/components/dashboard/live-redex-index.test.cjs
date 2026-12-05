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

test("collectOpenRedexes unifies all open card families, live PRs, and alerts while ignoring settled prose and resolved cards", () => {
  const openReduction = [
    "```comment",
    "target: m-1",
    "quote: hello",
    "status: open",
    "```",
    "Is this number net of refunds?",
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
    row("red-done", { body: resolvedReduction }),
    row("norn-open", {
      senderKind: "system",
      provenance: "system_fact",
      metadata: {
        xmatrixSystemNotice: true,
        nornRequest: { ref: "req-1", verb: "ask", text: "Choose mode", header: "Wave 确认", holder: "@Daniel", holderKind: "person", holderUserId: "u-1" },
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
    row("fix-receipt", {
      senderKind: "app",
      provenance: "system_fact",
      metadata: { xmatrixConnectorFixes: [{ providerId: "gmail", actionId: "read", remedy: { kind: "reconnect" } }] },
    }),
    row("gh-live", {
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
    row("gh-settled", {
      senderKind: "app",
      githubSlip: [{
        kind: "pull_request",
        ref: { repository: "a/b", number: 2721, url: "https://github.com/a/b/pull/2721" },
        items: [row("pr-2721", {
          senderKind: "app",
          metadata: { xmatrixGitHubPullRequest: { repository: "a/b", number: 2721, url: "https://github.com/a/b/pull/2721", event: "status", state: "merged" } },
        })],
      }],
    }),
  ];

  const redexes = collectOpenRedexes(rows);
  assert.deepEqual(
    redexes.map((r) => [r.blockId, r.kind, r.rowIndex]),
    [
      ["red-open", "reduction_request", 1],
      ["norn-open", "norn_request", 3],
      ["fix-receipt", "settings", 5],
      ["gh-live", "github_live", 6],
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
      openRedexes: [{ blockId: "b-3", rowIndex: 3, kind: "github_live", label: "PR #1" }],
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
});
