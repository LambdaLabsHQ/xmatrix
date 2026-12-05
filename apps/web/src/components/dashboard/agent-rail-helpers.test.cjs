const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { agentWorkAnchorMessageId, humanWorkAnchorMessageId } = require("./agent-rail-helpers.ts");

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

test("humanWorkAnchorMessageId returns the most recent message authored by the human collaborator", () => {
  const timeline = [
    { messageId: "m-1", senderKind: "user", senderId: "user:u-1", face: { kind: "user", id: "u-1", name: "Daniel" } },
    { messageId: "m-2", senderKind: "agent", senderInstanceId: "inst-1", face: { kind: "agent", id: "inst-1", name: "codex" } },
    { messageId: "m-3", senderKind: "user", senderId: "u-1", face: { kind: "user", id: "u-1", name: "Daniel" } },
    { messageId: "m-4", senderKind: "user", senderId: "u-2", face: { kind: "user", id: "u-2", name: "Alice" } },
  ];

  assert.equal(humanWorkAnchorMessageId(timeline, "u-1"), "m-3");
  assert.equal(humanWorkAnchorMessageId(timeline, "u-2"), "m-4");
  assert.equal(humanWorkAnchorMessageId(timeline, "u-3"), undefined);
});
