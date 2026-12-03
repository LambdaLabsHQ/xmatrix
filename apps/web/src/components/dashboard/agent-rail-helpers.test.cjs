const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { agentWorkAnchorMessageId } = require("./agent-rail-helpers.ts");

test("agentWorkAnchorMessageId returns the most recent message authored by the instance", () => {
  const timeline = [
    { messageId: "m-1", senderInstanceId: "inst-1" },
    { messageId: "m-2", senderInstanceId: "inst-2" },
    { messageId: "m-3", senderInstanceId: "inst-1" },
  ];

  assert.equal(agentWorkAnchorMessageId(timeline, "inst-1"), "m-3");
  assert.equal(agentWorkAnchorMessageId(timeline, "inst-2"), "m-2");
  assert.equal(agentWorkAnchorMessageId(timeline, "inst-3"), undefined);
});
