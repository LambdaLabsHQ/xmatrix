const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { channelAgentAttentionCount, NO_BUSY_INSTANCES, withBusyInstance } = require("./agent-work-view.ts");

function channelWithInstances(instances) {
  return {
    id: "channel-1",
    presence: {
      humans: new Map(),
      instances: new Map(instances.map((instance) => [instance.id, instance])),
    },
    members: instances.map((instance) => ({
      memberId: instance.id,
      kind: "agent",
      registration: { harness: "claude", name: instance.agentName },
    })),
  };
}

test("channelAgentAttentionCount counts only resident instances asking for attention", () => {
  const quiet = {
    id: "instance-quiet",
    channelInstanceId: "1",
    agentName: "claude",
    status: "online",
  };
  const waiting = {
    id: "instance-waiting",
    channelInstanceId: "2",
    agentName: "codex",
    status: "busy",
    runtimeState: { status: "running", waiting: { kind: "background", count: 2, sinceMillis: 1_000 } },
  };
  const failedWake = {
    id: "instance-failed",
    channelInstanceId: "3",
    agentName: "gemini",
    status: "offline",
    rest: "wake_failed",
    restReason: "Machine offline",
  };
  const stopped = {
    id: "instance-stopped",
    channelInstanceId: "4",
    agentName: "claude",
    status: "offline",
    offlineReason: "stopped",
  };

  assert.equal(channelAgentAttentionCount(null), 0);
  assert.equal(channelAgentAttentionCount(channelWithInstances([quiet, stopped])), 0);
  assert.equal(channelAgentAttentionCount(channelWithInstances([quiet, waiting, failedWake, stopped])), 2);
});

test("a second Instance can be stopped while the first stop is still being sent", () => {
  const first = withBusyInstance(NO_BUSY_INSTANCES, "instance-claude-1", true);
  // The first request holds only its own Instance.
  assert.equal(first.has("instance-claude-1"), true);
  assert.equal(first.has("instance-codex-1"), false);
  const both = withBusyInstance(first, "instance-codex-1", true);
  assert.deepEqual([...both].sort(), ["instance-claude-1", "instance-codex-1"]);
  // The first finishing leaves the second still marked as being sent.
  const second = withBusyInstance(both, "instance-claude-1", false);
  assert.deepEqual([...second], ["instance-codex-1"]);
  assert.equal(withBusyInstance(second, "instance-codex-1", true), second);
  assert.equal(withBusyInstance(second, "instance-codex-1", false), NO_BUSY_INSTANCES);
});
