const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { partitionFlowSidebarChannels } = require("./flow-sidebar-model.ts");

function makeChannel(id, overrides = {}) {
  return {
    id,
    spaceId: "space-1",
    name: id,
    updatedAt: "2026-12-07T20:00:00.000Z",
    attention: null,
    ...overrides,
  };
}

test("keeps active, pinned, selected, unread, and top quiet recent Flows visible while folding older quiet Flows", () => {
  const channels = [
    makeChannel("needs-you", { attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
    makeChannel("pinned-1"),
    makeChannel("unread-1"),
    makeChannel("agent-live"),
    makeChannel("quiet-1"),
    makeChannel("quiet-2"),
    makeChannel("quiet-3"),
    makeChannel("quiet-4"),
    makeChannel("quiet-5"),
    makeChannel("quiet-6"),
    makeChannel("quiet-selected"),
    makeChannel("quiet-7"),
  ];

  const baseInput = {
    channels,
    pinnedChannelIds: new Set(["pinned-1"]),
    selectedChannelId: "quiet-selected",
    unreadByChannelId: new Map([["unread-1", 2]]),
    activeAgentChannelIds: new Set(["agent-live"]),
    maxRecentQuiet: 5,
  };
  const collapsed = partitionFlowSidebarChannels({ ...baseInput, expanded: false });

  assert.deepEqual(
    collapsed.visibleChannels.map((c) => c.id),
    [
      "needs-you",
      "pinned-1",
      "unread-1",
      "agent-live",
      "quiet-1",
      "quiet-2",
      "quiet-3",
      "quiet-4",
      "quiet-5",
      "quiet-selected",
    ],
  );
  assert.equal(collapsed.foldedCount, 2);

  const expanded = partitionFlowSidebarChannels({ ...baseInput, expanded: true });

  assert.equal(expanded.visibleChannels.length, channels.length);
  assert.equal(expanded.foldedCount, 0);
});

test("never folds when quiet Flows are within the active limit", () => {
  const channels = [makeChannel("a"), makeChannel("b"), makeChannel("c")];
  const result = partitionFlowSidebarChannels({
    channels,
    pinnedChannelIds: new Set(),
    selectedChannelId: "a",
    expanded: false,
  });
  assert.deepEqual(result.visibleChannels.map((c) => c.id), ["a", "b", "c"]);
  assert.equal(result.foldedCount, 0);
});
