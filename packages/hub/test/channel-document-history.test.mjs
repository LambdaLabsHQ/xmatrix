import assert from "node:assert/strict";
import { test } from "node:test";
import { buildChannelDocumentHistory } from "../src/channel-document-history.ts";
import { agentRunAllowed } from "./support/agent-run-routes.mjs";

test("buildChannelDocumentHistory reconstructs chronological revisions and per-block edits", () => {
  const messages = [
    {
      messageId: "m1",
      sequence: 1,
      position: "a0",
      body: "# Architecture\n\nUpdated paragraph.",
      sentAt: "2026-12-09T08:00:00.000Z",
      editedAt: "2026-12-09T08:05:00.000Z",
      entityVersion: 2,
      from: { kind: "user", id: "u1", name: "Daniel" },
    },
    {
      messageId: "m2",
      sequence: 2,
      position: "a1",
      body: "Second block by Agent.",
      sentAt: "2026-12-09T08:02:00.000Z",
      from: { kind: "agent", id: "a1", name: "antigravity", instanceId: "ch:1" },
    },
    {
      messageId: "m-recalled",
      sequence: 3,
      position: "a2",
      body: "Removed block",
      recalledAt: "2026-12-09T08:03:00.000Z",
      sentAt: "2026-12-09T08:01:00.000Z",
      from: { kind: "user", id: "u1", name: "Daniel" },
    },
  ];
  const blockRevisions = new Map([
    [
      "m1",
      [
        {
          revision: 1,
          kind: "create",
          body: "# Architecture\n\nInitial draft.",
          authors: [{ kind: "user", id: "u1", label: "Daniel" }],
          createdAt: "2026-12-09T08:00:00.000Z",
        },
        {
          revision: 2,
          kind: "edit",
          body: "# Architecture\n\nUpdated paragraph.",
          authors: [{ kind: "agent", id: "a1", label: "antigravity" }],
          createdAt: "2026-12-09T08:05:00.000Z",
        },
      ],
    ],
  ]);

  const result = buildChannelDocumentHistory(messages, blockRevisions);
  assert.equal(result.headRevision, 3);
  assert.deepEqual(
    result.revisions.map((rev) => ({ revision: rev.revision, author: rev.authors[0]?.label })),
    [
      { revision: 3, author: "antigravity" },
      { revision: 2, author: "antigravity" },
      { revision: 1, author: "Daniel" },
    ],
  );
  assert.equal(result.snapshotBody(1)?.body, "# Architecture\n\nInitial draft.");
  assert.equal(result.snapshotBody(2)?.body, "# Architecture\n\nInitial draft.\n\nSecond block by Agent.");
  assert.equal(result.snapshotBody(3)?.body, "# Architecture\n\nUpdated paragraph.\n\nSecond block by Agent.");
  assert.equal(result.snapshotBody(4), null);
});

test("Agent Run read routes allow channel document history and revisions", () => {
  assert.equal(agentRunAllowed("GET", "/api/channels/ch-1/document/history"), true);
  assert.equal(agentRunAllowed("GET", "/api/channels/ch-1/document/revisions/2"), true);
  assert.equal(agentRunAllowed("POST", "/api/channels/ch-1/document/history"), false);
});
