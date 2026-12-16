import assert from "node:assert/strict";
import test from "node:test";

import { wakeMachineChannels, wakeRegistrationChannels } from "../src/registration-authority-wake.ts";

const database = channelIds => ({ transaction: async (_context, work) =>
  work({ query: async () => channelIds.map(channel_id => ({ channel_id })) }) });
const channels = reply => ({ idFromName: name => name, get: name => ({ fetch: async () => reply(name) }) });

test("every affected Channel is told, and a Channel that cannot be told is a retryable 503", async () => {
  const told = [];
  assert.equal(await wakeRegistrationChannels({ RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: channels(name => {
    told.push(name); return new Response(null, { status: 202 });
  }) }, database(["c1", "c2"]), { spaceId: "space" }), 2);
  assert.deepEqual(told.sort(), ["c1", "c2"]);

  for (const reply of [() => new Response(null, { status: 500 }), () => { throw new Error("coordinator reset"); }]) {
    await assert.rejects(wakeRegistrationChannels({ RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: channels(name =>
      name === "c2" ? reply() : new Response(null, { status: 202 })) }, database(["c1", "c2"]), { spaceId: "space" }),
    error => error.status === 503 && error.retryable === true && error.code === "agent_launch_handover_unavailable");
  }
});

// A wake names the work it may have moved, so the Channel's pass runs that and
// whatever is due — not every step (2026-10-08: woken passes ran ~15
// transactions each).
function recordingChannels(bodies) {
  return { idFromName: name => name, get: () => ({ fetch: async (_url, init) => {
    bodies.push(JSON.parse(init.body)); return new Response(null, { status: 202 }); } }) };
}

test("an authority change names the registration re-check", async () => {
  const bodies = [];
  await wakeRegistrationChannels({ RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: recordingChannels(bodies) }, database(["c1"]),
    { spaceId: "space" });
  assert.deepEqual(bodies.map(body => [body.channelId, body.work]), [["c1", ["registrationStop"]]]);
});

// 2026-10-09: every reconnect woke each Channel with a Run on the Machine into
// a full registration re-check, about eight transactions apiece.
test("a returning Machine tells only the Channels whose work waited on it, with that work and its shard", async () => {
  const bodies = [], asked = [];
  const shard = (shardId, rows) => ({ shardId, database: { transaction: async (_context, work) => work({
    query: async ({ values }) => { asked.push([shardId, ...values]); return rows; } }) } });
  const woken = await wakeMachineChannels({ RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: recordingChannels(bodies) },
    { ownerUserId: "owner", machineId: "machine" }, [
      shard("shard-0", [{ channel_id: "queued", work: "launch" }, { channel_id: "both", work: "launch" },
        { channel_id: "both", work: "registrationStop" }]),
      shard("shard-1", [{ channel_id: "parked", work: "registrationStop" }]),
    ]);
  assert.equal(woken, 3);
  assert.deepEqual(asked, [["shard-0", "owner", "machine"], ["shard-1", "owner", "machine"]]);
  assert.deepEqual(bodies.map(body => [body.channelId, body.shardId, body.work]).sort(), [
    ["both", "shard-0", ["launch", "registrationStop"]],
    ["parked", "shard-1", ["registrationStop"]],
    ["queued", "shard-0", ["launch"]],
  ]);
  bodies.length = 0;
  assert.equal(await wakeMachineChannels({ RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: recordingChannels(bodies) },
    { ownerUserId: "owner", machineId: "idle" }, [shard("shard-0", [])]), 0);
  assert.deepEqual(bodies, [], "nothing waited on the Machine, so no Channel is woken");
});

// 2026-10-24: a returning user's machine dropped; their next messages tried to
// wake its interrupted Instance, were refused as offline, and nothing woke it
// when the machine came back.
test("a returning Machine wakes each Instance a message could not wake while it was away", async () => {
  const { wakeInstancesAwaitingMachine } = await import("../src/registration-launch-dispatch.ts");
  const asked = [], woken = [];
  const shard = rows => ({ database: { transaction: async (_context, work) => work({
    query: async ({ values }) => { asked.push(values); return rows; } }) } });
  const count = await wakeInstancesAwaitingMachine({}, { ownerUserId: "owner", machineId: "machine" }, {
    shards: [shard([{ channel_id: "c1", instance_id: "c1:1" }]), shard([{ channel_id: "c2", instance_id: "c2:1" }])],
    newest: async (_env, { channelId }) => channelId === "c1" ? { messageId: "m9", body: "hello" } : undefined,
    wake: async (_env, input) => { woken.push(input); return { woken: [], refused: [] }; },
  });
  assert.equal(count, 2);
  assert.deepEqual(asked, [["owner", "machine", "machine_offline"], ["owner", "machine", "machine_offline"]]);
  assert.deepEqual(woken, [{ commandId: "machine-wake:m9:c1:1", channelId: "c1", sourceMessageId: "m9",
    targetInstanceId: "c1:1", prompt: "hello" }], "the newest message wakes it; a Channel with none to answer wakes nobody");
});

// 2026-12-01: a daemon restarting for an update refused the wakes of five
// Norn requests sent to interrupted Instances. The requests are xMatrix's own
// messages, so the reconnect found no message to wake them with, woke nobody,
// and each request expired unanswered eight hours later.
test("a returning Machine wakes an Instance with the message its absence refused, whoever wrote it", async () => {
  const { machineWakePrompt, wakeInstancesAwaitingMachine } = await import("../src/registration-launch-dispatch.ts");
  const asked = [];
  await wakeInstancesAwaitingMachine({}, { ownerUserId: "owner", machineId: "machine" }, {
    shards: [{ database: { transaction: async (_context, work) => work({ query: async () =>
      [{ channel_id: "c1", instance_id: "c1:1", awaiting_message_id: "norn:req-1" }] }) } }],
    newest: async (_env, item) => { asked.push(item); return undefined; },
    wake: async () => ({ woken: [], refused: [] }) });
  assert.deepEqual(asked, [{ channelId: "c1", instanceId: "c1:1", ownerUserId: "owner", awaitingMessageId: "norn:req-1" }]);

  const { prepareRelayV2MessageRecord } = await import("../src/relay-v2-message-record.ts");
  const { base64UrlEncodeBytes } = await import("../src/relay-v2-primitives.ts");
  const row = async (messageId, sequence, senderKind, senderId, body, extra = {}) => {
    const prepared = await prepareRelayV2MessageRecord({ messageId, channelId: "c1", timelineSequence: sequence,
      senderKind, senderId, messageKind: "xmatrix.message.text", payloadSchemaVersion: 1, entityVersion: 1,
      sentAt: "2026-12-01T01:00:00.000Z", body, senderSnapshot: { identityId: `${senderKind}:${senderId}`, label: senderId } });
    return { messageId, channelId: "c1", sequence, senderKind, senderId, messageKind: "xmatrix.message.text",
      payloadSchemaVersion: 1, payloadBundleBase64: base64UrlEncodeBytes(prepared.payloadBundleBytes),
      sentAt: "2026-12-01T01:00:00.000Z", ...extra };
  };
  const request = await row("norn:req-1", 3, "system", "xmatrix", "@claude:1 please review the release notes");
  const ownReply = await row("m2", 2, "agent", "c1:1", "done");
  const page = [ownReply, request];
  const fact = await row("fact", 1, "system", "xmatrix", "updated", { entityVersion: 8 });
  assert.deepEqual(machineWakePrompt([...page, fact], { instanceId: "c1:1", awaitingMessageId: "fact" }),
    { messageId: "fact", body: "updated", entityVersion: 8 });

  assert.deepEqual(machineWakePrompt(page, { instanceId: "c1:1", awaitingMessageId: "norn:req-1" }),
    { messageId: "norn:req-1", body: "@claude:1 please review the release notes" });
  assert.equal(machineWakePrompt(page, { instanceId: "c1:1" }), undefined,
    "without the refused message, xMatrix's own messages and the Instance's own replies wake nobody");

  const person = await row("m4", 4, "user", "owner", "and the changelog");
  assert.deepEqual(machineWakePrompt([...page, person], { instanceId: "c1:1", awaitingMessageId: "gone" }),
    { messageId: "m4", body: "and the changelog" }, "a refused message no longer there falls back to the newest one");
});
