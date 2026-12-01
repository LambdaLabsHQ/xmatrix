const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { agentWorkAnchorMessageId } = require("./agent-rail-helpers.ts");

test("agentWorkAnchorMessageId prefers an active live work row over earlier messages from the same instance", () => {
  const timeline = [
    { messageId: "m-1", senderInstanceId: "inst-1" },
    { messageId: "m-2", senderInstanceId: "inst-2" },
    { messageId: "live-work:inst-1", senderInstanceId: "inst-1", metadata: { liveWork: { instanceId: "inst-1" } } },
    { messageId: "m-3", senderInstanceId: "inst-1" },
  ];

  assert.equal(agentWorkAnchorMessageId(timeline, "inst-1"), "live-work:inst-1");
  assert.equal(agentWorkAnchorMessageId(timeline, "inst-2"), "m-2");
  assert.equal(agentWorkAnchorMessageId(timeline, "inst-3"), undefined);
});
