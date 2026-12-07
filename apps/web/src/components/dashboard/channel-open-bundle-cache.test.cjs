const assert = require("node:assert/strict");
const test = require("node:test");
const { QueryClient } = require("@tanstack/react-query");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  applyChannelOpenBundleToCaches,
  invalidateChannelOpenBundleSidecars,
  readBundledAgentLaunches,
  readBundledPageEdits,
} = require("./channel-open-bundle-cache.ts");

test("applyChannelOpenBundleToCaches hydrates sidecar caches and serves covered launch/page-edit reads", () => {
  const queryClient = new QueryClient();
  const page = {
    invocations: [{ invocationId: "inv-1", sourceMessageId: "m1" }],
    hasMore: false,
  };
  applyChannelOpenBundleToCaches(queryClient, "user-1", {
    channelId: "ch-1",
    spaceId: "sp-1",
    evaluationTraces: [{ id: "tr-1", messageId: "m1" }],
    pendingCrossSpaceReads: [
      { id: "grant-1", spaceId: "sp-2", ownerUserId: "user-1", agentName: "helper" },
      { id: "bad-grant" },
    ],
    connectorActionRequests: [{ requestId: "req-1", providerId: "github", actionId: "pr.create" }],
    outline: {
      entries: [{ messageId: "m1", sequence: 1, title: "Intro" }],
    },
    agentLaunches: {
      sourceMessageIds: ["m1", "m2"],
      page,
    },
    pageEdits: {
      spaceId: "sp-1",
      messageIds: ["m1", "m2"],
      edits: [
        { messageId: "m1", pageId: "p1", title: "Spec" },
        { messageId: "m2", pageId: "p2", title: "Notes" },
      ],
    },
  });

  assert.deepEqual(queryClient.getQueryData(["channel-evaluation-traces", "ch-1"]), [{ id: "tr-1", messageId: "m1" }]);
  assert.deepEqual(queryClient.getQueryData(["channel-pending-cross-space-reads", "user-1", "ch-1"]), [
    { grantId: "grant-1", spaceId: "sp-2", ownerUserId: "user-1", agentName: "helper" },
  ]);
  assert.deepEqual(queryClient.getQueryData(["cross-space-read-grant", "user-1", "sp-2", "grant-1"]), {
    id: "grant-1",
    spaceId: "sp-2",
    ownerUserId: "user-1",
    agentName: "helper",
  });
  assert.deepEqual(queryClient.getQueryData(["connector-action-approvals", "user-1", "ch-1"]), [
    { requestId: "req-1", providerId: "github", actionId: "pr.create" },
  ]);
  assert.deepEqual(queryClient.getQueryData(["channel-outline", "ch-1"]), [
    { messageId: "m1", sequence: 1, title: "Intro" },
  ]);

  // Covered subset hits in 0ms; uncovered IDs miss so React Query falls back to HTTP.
  assert.equal(readBundledAgentLaunches(queryClient, "user-1", "ch-1", ["m1"]), page);
  assert.equal(readBundledAgentLaunches(queryClient, "user-1", "ch-1", ["m1", "m3"]), undefined);
  assert.equal(readBundledAgentLaunches(queryClient, "user-2", "ch-1", ["m1"]), undefined);

  assert.deepEqual(readBundledPageEdits(queryClient, "user-1", "ch-1", ["m1"]), {
    edits: [{ messageId: "m1", pageId: "p1", title: "Spec" }],
  });
  assert.equal(readBundledPageEdits(queryClient, "user-1", "ch-1", ["m1", "m3"]), undefined);

  // Live message arrival invalidates message-scoped sidecars immediately.
  invalidateChannelOpenBundleSidecars(queryClient, "user-1", "ch-1");
  assert.equal(readBundledAgentLaunches(queryClient, "user-1", "ch-1", ["m1"]), undefined);
  assert.equal(readBundledPageEdits(queryClient, "user-1", "ch-1", ["m1"]), undefined);
});
