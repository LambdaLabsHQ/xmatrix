import assert from "node:assert/strict";
import { test } from "node:test";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { agentInstanceAttachment, FakeSocket } from "./support/runtime-transport.mjs";

test("Hub retry delivery selects the stop receipts to the exact owner, Run, Instance and Channel, never private retry input", () => {
  const transport = new AgentInstanceRuntimeTransport({});
  const socket = new FakeSocket();
  transport.rehydrate(socket, agentInstanceAttachment({ session: { clientCapabilities: ["agent_turn_retry"] } }));
  const input = { ownerUserId: "user-1", runId: "run-1", instanceId: "instance-1", channelId: "channel-1",
    message: { type: "agent_turn_retry_decision", requestId: "request", operationId: "operation", threadId: "thread",
      turnId: "turn", attemptToken: "permit", action: "stop", reason: "cancelled" } };
  for (const key of ["ownerUserId", "runId", "instanceId", "channelId"])
    assert.equal(transport.deliverTurnRetry({ ...input, [key]: "foreign" }), false);
  assert.deepEqual(socket.sent, []);
  assert.equal(transport.deliverTurnRetry({ ...input, message: { ...input.message, action: "retry", input: "Hidden retry" } }), false);
  assert.equal(transport.deliverTurnRetry(input), true);
  assert.deepEqual(socket.sent, [input.message]);
  const old = new AgentInstanceRuntimeTransport({});
  const oldSocket = new FakeSocket();
  old.rehydrate(oldSocket, agentInstanceAttachment());
  assert.equal(old.deliverTurnRetry(input), false);
  assert.deepEqual(oldSocket.sent, []);
});

test("an inbox retry cannot reach a successor Run, a different owner, or an expired attempt", () => {
  for (const capabilities of [["agent_inbox_instructions_v1"], ["agent_inbox_frame"]]) {
    const transport = new AgentInstanceRuntimeTransport({});
    const socket = new FakeSocket();
    transport.rehydrate(socket, agentInstanceAttachment({ session: { clientCapabilities: capabilities } }));
    const recipient = { instanceId: "instance-1", channelId: "channel-1" };
    const send = overrides => transport.deliverAgentInboxWake({ ...recipient, wake: {
      type: "agent_inbox_wake", channelId: recipient.channelId, inboxId: "instruction:capacity-retry:test",
      wakeKind: "capacity-retry", payload: { body: "continue", sentAt: new Date().toISOString(),
        metadata: { xmatrixTurnRetry: { instanceId: recipient.instanceId, runId: "run-1", ownerUserId: "user-1",
          expiresAt: Date.now() + 60_000, ...overrides } } },
    } });
    for (const overrides of [{ runId: "old" }, { ownerUserId: "foreign" }, { instanceId: "other" }, { expiresAt: 1 }])
      assert.equal(send(overrides).delivered, false);
    assert.deepEqual(socket.sent, []);
    assert.equal(send({}).delivered, true);
    assert.equal(socket.sent.length, 1);
  }
});
