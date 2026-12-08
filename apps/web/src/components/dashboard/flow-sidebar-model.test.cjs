const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  channelHasActiveWorkingAgent,
  DEFAULT_DESKTOP_FLOW_MAX_VISIBLE,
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

test("enforces maxVisible hard cap on desktop even when many Flows are unread, pinned, or waiting", () => {
  const channels = [
    makeChannel("needs-1", { attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
    makeChannel("needs-2", { attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
    makeChannel("working-1"),
    makeChannel("pinned-1"),
    makeChannel("unread-1"),
    makeChannel("unread-2"),
    makeChannel("unread-3"),
    makeChannel("quiet-1"),
    makeChannel("selected-deep"),
    makeChannel("needs-folded", { attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
  ];

  const collapsed = partitionFlowSidebarChannels({
    channels,
    pinnedChannelIds: new Set(["pinned-1"]),
    selectedChannelId: "selected-deep",
    unreadByChannelId: new Map([
      ["unread-1", 3],
      ["unread-2", 1],
      ["unread-3", 5],
    ]),
    activeAgentChannelIds: new Set(["working-1"]),
    expanded: false,
    maxVisible: DEFAULT_DESKTOP_FLOW_MAX_VISIBLE,
  });

  assert.equal(collapsed.visibleChannels.length, DEFAULT_DESKTOP_FLOW_MAX_VISIBLE);
  assert.deepEqual(
    collapsed.visibleChannels.map((c) => c.id),
    [
      "needs-1",
      "needs-2",
      "working-1",
      "pinned-1",
      "selected-deep",
      "needs-folded",
    ],
  );
  assert.equal(collapsed.foldedCount, 4);
  assert.equal(collapsed.foldedAttentionCount, 0);
  assert.equal(collapsed.foldedUnreadCount, 3);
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
