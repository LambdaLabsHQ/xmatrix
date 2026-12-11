const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  channelHasActiveWorkingAgent,
  orderUnifiedDesktopFlowChannels,
  partitionFlowSidebarChannels,
} = require("./flow-sidebar-model.ts");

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

test("orderUnifiedDesktopFlowChannels pins only the 3 newest Needs you at the top and interleaves older Needs you by recency without hiding any Flows", () => {
  const channels = [
    makeChannel("pinned-1", { updatedAt: "2026-12-06T02:00:00.000Z" }),
    makeChannel("pinned-needs", { updatedAt: "2026-12-08T08:00:00.000Z", attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
    makeChannel("old-needs-1", { updatedAt: "2026-12-01T01:00:00.000Z", attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
    makeChannel("old-needs-2", { updatedAt: "2026-12-07T02:00:00.000Z", attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
    makeChannel("new-needs-1", { updatedAt: "2026-12-08T11:00:00.000Z", attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
    makeChannel("new-needs-2", { updatedAt: "2026-12-08T09:00:00.000Z", attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
    makeChannel("brand-new-1", { updatedAt: "2026-12-08T10:00:00.000Z" }),
    makeChannel("brand-new-2", { updatedAt: "2026-12-08T09:30:00.000Z" }),
    makeChannel("older-quiet", { updatedAt: "2026-12-07T01:00:00.000Z" }),
    makeChannel("selected-deep", { updatedAt: "2026-12-01T00:00:00.000Z" }),
  ];

  const result = orderUnifiedDesktopFlowChannels({
    channels,
    pinnedChannelIds: new Set(["pinned-1", "pinned-needs"]),
  });

  // Top 3 newest Needs you (new-needs-1, new-needs-2, pinned-needs) come first,
  // followed by remaining pinned (pinned-1), then ALL remaining Flows (including older
  // Needs you old-needs-2 and old-needs-1) strictly by latest activity descending.
  assert.deepEqual(
    result.orderedChannels.map((c) => c.id),
    [
      "new-needs-1",
      "new-needs-2",
      "pinned-needs",
      "pinned-1",
      "brand-new-1",
      "brand-new-2",
      "old-needs-2",
      "older-quiet",
      "old-needs-1",
      "selected-deep",
    ],
  );
  // waitingChannels tracks every waiting Flow so "Mark all done" clears all of them.
  assert.deepEqual(
    result.waitingChannels.map((c) => c.id),
    ["new-needs-1", "new-needs-2", "pinned-needs", "old-needs-2", "old-needs-1"],
  );
  // Boundary divider sits on the last pinned Flow before the unpinned recency stream.
  assert.equal(result.lastPinnedBoundaryChannelId, "pinned-1");
});

test("orderUnifiedDesktopFlowChannels reports lastPinnedBoundaryChannelId only when unpinned Flows follow the pinned band", () => {
  const twoPinned = orderUnifiedDesktopFlowChannels({
    channels: [makeChannel("p1"), makeChannel("p2"), makeChannel("r1")],
    pinnedChannelIds: new Set(["p1", "p2"]),
  });
  assert.equal(twoPinned.lastPinnedBoundaryChannelId, "p2");

  const pinnedOnly = orderUnifiedDesktopFlowChannels({
    channels: [makeChannel("p1"), makeChannel("p2")],
    pinnedChannelIds: new Set(["p1", "p2"]),
  });
  assert.equal(pinnedOnly.lastPinnedBoundaryChannelId, null);

  const noPinned = orderUnifiedDesktopFlowChannels({
    channels: [makeChannel("r1"), makeChannel("r2")],
    pinnedChannelIds: new Set(),
  });
  assert.equal(noPinned.lastPinnedBoundaryChannelId, null);

  const pinnedOnlyInNeedsYou = orderUnifiedDesktopFlowChannels({
    channels: [
      makeChannel("p-needs", { attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
      makeChannel("r1"),
    ],
    pinnedChannelIds: new Set(["p-needs"]),
  });
  assert.equal(pinnedOnlyInNeedsYou.lastPinnedBoundaryChannelId, null);
});

test("channelHasActiveWorkingAgent ignores idle and sleeping resident agents", () => {
  const liveChannelWith = (instance) => ({
    ...makeChannel("ch-1"),
    messages: [],
    presence: {
      members: new Map(),
      instances: new Map([[instance.id, instance]]),
    },
  });

  assert.equal(
    channelHasActiveWorkingAgent(liveChannelWith({
      id: "inst-idle",
      agentName: "antigravity",
      status: "idle",
      connectedAt: "2026-12-07T00:00:00.000Z",
    })),
    false,
  );
  assert.equal(
    channelHasActiveWorkingAgent(liveChannelWith({
      id: "inst-sleep",
      agentName: "antigravity",
      status: "offline",
      rest: "sleeping",
      connectedAt: "2026-12-07T00:00:00.000Z",
    })),
    false,
  );
  assert.equal(
    channelHasActiveWorkingAgent(liveChannelWith({
      id: "inst-online-quiet",
      agentName: "antigravity",
      status: "online",
      connectedAt: "2026-12-07T00:00:00.000Z",
    })),
    false,
  );
  assert.equal(
    channelHasActiveWorkingAgent(liveChannelWith({
      id: "inst-busy",
      agentName: "antigravity",
      status: "busy",
      connectedAt: "2026-12-07T00:00:00.000Z",
    })),
    true,
  );
  assert.equal(
    channelHasActiveWorkingAgent(liveChannelWith({
      id: "inst-running",
      agentName: "antigravity",
      status: "online",
      runtimeState: { status: "running" },
      connectedAt: "2026-12-07T00:00:00.000Z",
    })),
    true,
  );
  assert.equal(
    channelHasActiveWorkingAgent(liveChannelWith({
      id: "inst-waking",
      agentName: "antigravity",
      status: "offline",
      rest: "waking",
      connectedAt: "2026-12-07T00:00:00.000Z",
    })),
    true,
  );
});
