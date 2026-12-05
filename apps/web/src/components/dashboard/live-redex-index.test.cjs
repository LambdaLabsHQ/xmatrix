const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { collectOpenRedexes } = require("./live-redex-index.ts");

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
