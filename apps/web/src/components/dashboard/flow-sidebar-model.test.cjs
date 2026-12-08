const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  channelHasActiveWorkingAgent,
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

test("desktop recencyFirstDesktop sorts by activity before folding so newest Flows are never crowded out by old Needs you or stale unreads", () => {
  const channels = [
    makeChannel("old-needs-1", { updatedAt: "2026-12-01T01:00:00.000Z", attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
    makeChannel("old-needs-2", { updatedAt: "2026-12-02T01:00:00.000Z", attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
    makeChannel("old-needs-3", { updatedAt: "2026-12-03T01:00:00.000Z", attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
    makeChannel("old-needs-4", { updatedAt: "2026-12-04T01:00:00.000Z", attention: { waitingOnUser: true, unreadAttentionCount: 1 } }),
    makeChannel("stale-unread-1", { updatedAt: "2026-12-05T01:00:00.000Z" }),
    makeChannel("stale-unread-2", { updatedAt: "2026-12-05T02:00:00.000Z" }),
    makeChannel("working-1", { updatedAt: "2026-12-06T01:00:00.000Z" }),
    makeChannel("pinned-1", { updatedAt: "2026-12-06T02:00:00.000Z" }),
    makeChannel("brand-new-1", { updatedAt: "2026-12-08T10:00:00.000Z" }),
    makeChannel("brand-new-2", { updatedAt: "2026-12-08T09:50:00.000Z" }),
    makeChannel("brand-new-3", { updatedAt: "2026-12-08T09:40:00.000Z" }),
    makeChannel("brand-new-4", { updatedAt: "2026-12-08T09:30:00.000Z" }),
    makeChannel("brand-new-5", { updatedAt: "2026-12-08T09:20:00.000Z" }),
    makeChannel("older-quiet", { updatedAt: "2026-12-07T01:00:00.000Z" }),
    makeChannel("selected-deep", { updatedAt: "2026-12-01T00:00:00.000Z" }),
  ];

  const collapsed = partitionFlowSidebarChannels({
    channels,
    pinnedChannelIds: new Set(["pinned-1"]),
    selectedChannelId: "selected-deep",
    unreadByChannelId: new Map([
      ["stale-unread-1", 3],
      ["stale-unread-2", 2],
    ]),
    activeAgentChannelIds: new Set(["working-1"]),
    expanded: false,
    recencyFirstDesktop: true,
  });

  const ids = collapsed.visibleChannels.map((c) => c.id);
  // All 5 brand-new Flows stay visible even though 4 old Needs you + 2 stale unreads + pinned + working exist.
  for (const fresh of ["brand-new-1", "brand-new-2", "brand-new-3", "brand-new-4", "brand-new-5"]) {
    assert.ok(ids.includes(fresh), `expected newest flow ${fresh} to stay visible`);
  }
  // Newest 3 Needs you stay visible; oldest Needs you folds with foldedAttentionCount === 1.
  assert.ok(ids.includes("old-needs-4"));
  assert.ok(ids.includes("old-needs-3"));
  assert.ok(ids.includes("old-needs-2"));
  assert.equal(ids.includes("old-needs-1"), false);
  // Selected, pinned, and working stay visible; stale unreads and older quiet fold.
  assert.ok(ids.includes("selected-deep"));
  assert.ok(ids.includes("pinned-1"));
  assert.ok(ids.includes("working-1"));
  assert.equal(ids.includes("stale-unread-1"), false);
  assert.equal(ids.includes("stale-unread-2"), false);
  assert.equal(ids.includes("older-quiet"), false);
  assert.equal(collapsed.foldedCount, 4);
  assert.equal(collapsed.foldedAttentionCount, 1);
  assert.equal(collapsed.foldedUnreadCount, 2);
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
