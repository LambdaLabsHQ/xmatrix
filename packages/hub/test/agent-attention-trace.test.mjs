import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import { MessageAuthorityError } from "@xmatrix/db";
import { ChannelLiveOutput } from "../src/runtime-transport/live-output-watches.ts";
import {
  parseAgentAttentionDelivery,
  RELAY_RUNTIME_AGENT_ATTENTION_PATH,
} from "../src/runtime-transport/agent-attention.ts";
import { RelayRuntimeLive } from "../src/relay-runtime.ts";
import { RelayRuntimeProductCallbackAdapter } from "../src/runtime-transport/relay-runtime-product-adapter.ts";
import { HumanRuntimeTransport } from "../src/runtime-transport/human-port.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { MachineDaemonRuntimeTransport } from "../src/runtime-transport/machine-daemon-port.ts";
import { registerBlockRevisionRoutes } from "../src/index-routes-block-revisions.ts";
import { agentInstanceAttachment, AttachedSocket } from "./support/runtime-transport.mjs";
import { recordingRuntimeNamespace } from "./support/runtime-namespace.mjs";

const SENT_AT = "2026-12-02T20:00:00.000Z";

function createLiveTracker() {
  const delivered = [];
  const live = new ChannelLiveOutput({
    want() {},
    deliverLocal(userId, frames) {
      delivered.push({ userId, frames });
    },
  });
  return { delivered, live };
}

function makeAgentSocket(agentName, ordinal, instanceId, instanceStatus = "idle") {
  return new AttachedSocket(agentInstanceAttachment({
    principal: {
      ownerUserId: "owner-1",
      agentName,
      agentId: `agent:owner-1:${agentName}`,
      spaceId: "sp-1",
      channelId: "ch-1",
      runId: `run-${instanceId}`,
      executionKey: `exec-${instanceId}`,
      machineId: "m-1",
    },
    run: { channelId: "ch-1", instanceId, channelInstanceId: ordinal, status: "running", instanceStatus },
  }));
}

function makeCallbackAdapter(live, sockets) {
  const noop = { async authenticate() { throw new Error("not used"); }, async execute() { return { frames: [] }; }, async focusChannel() {}, async disconnected() {} };
  const agentTransport = new AgentInstanceRuntimeTransport(noop);
  for (const sock of sockets) {
    assert.equal(agentTransport.rehydrate(sock, sock.deserializeAttachment()), true);
  }
  return new RelayRuntimeProductCallbackAdapter(
    { getWebSockets: () => [], acceptWebSocket() {} },
    new HumanRuntimeTransport(noop),
    agentTransport,
    new MachineDaemonRuntimeTransport({ ...noop, async execute() { return {}; } }),
    undefined,
    live,
  );
}

test("Trace = Attention lifecycle: reading -> thinking (inherits block) -> editing (no downgrade) -> idle resting trace -> disconnect clear", () => {
  const { delivered, live } = createLiveTracker();
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "viewer-1" }, 1_000);

  // 1) Read boundary moves Agent cursor to block-A with verb: reading.
  const readRec = live.updateAgentAttention(
    { instanceId: "inst-1", channelId: "ch-1", actorName: "claude:1" },
    { blockId: "block-A", verb: "reading", source: "explicit_read" },
    2_000,
  );
  assert.equal(readRec?.verb, "reading");
  assert.equal(readRec?.blockId, "block-A");

  // 2) Live thinking frame without explicit anchor seamlessly inherits block-A from attention trace.
  live.frame(
    { instanceId: "inst-1", channelId: "ch-1", actorName: "claude:1" },
    { channelId: "ch-1", seq: 1, segmentId: "seg-1", state: "thinking" },
    2_500,
  );
  const thinkingFrames = delivered.flatMap((d) => d.frames).filter((f) => f.type === "instance_live");
  assert.equal(thinkingFrames[0]?.anchorMessageId, "block-A");

  // 3) Write boundary moves Agent cursor to block-B with verb: editing; subsequent reading on block-B never downgrades.
  const editRec = live.updateAgentAttention(
    { instanceId: "inst-1", channelId: "ch-1", actorName: "claude:1" },
    { blockId: "block-B", verb: "editing", source: "explicit_write" },
    3_000,
  );
  assert.equal(editRec?.verb, "editing");
  assert.equal(editRec?.blockId, "block-B");
  assert.equal(
    live.updateAgentAttention(
      { instanceId: "inst-1", channelId: "ch-1", actorName: "claude:1" },
      { blockId: "block-B", verb: "reading", source: "explicit_read" },
      3_200,
    ),
    undefined,
    "reading the same block must not downgrade active editing cursor",
  );

  // 4) Going idle preserves lastAttendedBlockId (block-B) as a resting trace and replays it to late-joiners.
  live.clearAgent("inst-1", "ch-1", 4_000, { preserveRestingTrace: true });
  const idlePresence = live.activeWorkingPresence("ch-1", 4_100);
  assert.deepEqual(idlePresence, [{
    actor: { kind: "agent", id: "inst-1", name: "claude:1" },
    blockId: "block-B",
    verb: "idle",
    since: 4_000,
  }]);

  // Late-joiner immediately receives the resting trace snapshot.
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "late-viewer" }, 4_500);
  const lateFrames = delivered.filter((d) => d.userId === "late-viewer").flatMap((d) => d.frames);
  assert.equal(lateFrames.length, 1);
  assert.equal(lateFrames[0].type, "working_presence");
  assert.equal(lateFrames[0].record.verb, "idle");
  assert.equal(lateFrames[0].record.blockId, "block-B");

  // 5) Disconnect removes the resting trace completely and emits unanchored idle.
  live.clearAgent("inst-1", "ch-1", 5_000, { preserveRestingTrace: false });
  assert.deepEqual(live.activeWorkingPresence("ch-1", 5_100), []);
  assert.equal(live.agentTrace("inst-1"), undefined);
});

test("ChannelLiveOutput.frame prefers latest attentionAnchor over frozen activeMessageId, never injects stale anchor on reply/edit streams, and keeps content block across ephemeral workMessageId", () => {
  const { delivered, live } = createLiveTracker();
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "viewer-1" }, 1_000);

  // Agent wrote block-3 after being triggered by block-1.
  live.updateAgentAttention(
    { instanceId: "inst-1", channelId: "ch-1", actorName: "antigravity:1" },
    { blockId: "block-3", verb: "writing", source: "explicit_write" },
    2_000,
  );

  // Subsequent tool frame without explicit anchor must stay on block-3, NOT snap back to trigger block-1.
  delivered.length = 0;
  live.frame(
    { instanceId: "inst-1", channelId: "ch-1", actorName: "antigravity:1", activeMessageId: "block-1" },
    { channelId: "ch-1", seq: 1, segmentId: "seg-1", state: "tool", toolName: "Bash", toolDetail: "pnpm test" },
    2_500,
  );
  const toolFrame = delivered.flatMap((d) => d.frames).find((f) => f.type === "instance_live");
  assert.equal(toolFrame?.anchorMessageId, "block-3");
  assert.equal(live.activeWorkingPresence("ch-1", 2_600)[0]?.blockId, "block-3");

  // Ephemeral workMessageId on a tool frame must not clobber agentTraceLocation's real content block.
  live.frame(
    { instanceId: "inst-1", channelId: "ch-1", actorName: "antigravity:1", activeMessageId: "block-1" },
    {
      channelId: "ch-1",
      seq: 2,
      segmentId: "seg-1",
      state: "tool",
      toolName: "Read",
      workMessageId: "ephemeral-work-9",
      workingPresence: { blockId: "ephemeral-work-9", verb: "tool", object: "Read" },
    },
    2_700,
  );
  assert.equal(live.agentTrace("inst-1")?.blockId, "block-3");

  // Streaming a new reply (replyMessageId) must NEVER receive an injected stale anchorMessageId.
  delivered.length = 0;
  live.frame(
    { instanceId: "inst-1", channelId: "ch-1", actorName: "antigravity:1", activeMessageId: "block-1" },
    { channelId: "ch-1", seq: 3, segmentId: "seg-2", state: "writing", replyMessageId: "reply-new-4", append: "Hi" },
    3_000,
  );
  const replyFrame = delivered.flatMap((d) => d.frames).find((f) => f.type === "instance_live");
  assert.equal(replyFrame?.anchorMessageId, undefined);
  assert.equal(live.activeWorkingPresence("ch-1", 3_100)[0]?.blockId, "reply-new-4");
});

test("Single-stream atomic migration: moving across Channels or to a Page evicts the old Channel cleanly with zero split-brain", () => {
  const { delivered, live } = createLiveTracker();
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "viewer-ch1" }, 1_000);
  live.grant({ channelId: "ch-2", spaceId: "sp-1", userId: "viewer-ch2" }, 1_000);

  live.updateAgentAttention(
    { instanceId: "inst-1", channelId: "ch-1", actorName: "claude:1" },
    { blockId: "m-1", verb: "reading", source: "explicit_read" },
    2_000,
  );
  assert.deepEqual(live.agentTrace("inst-1"), { containerKind: "channel", containerId: "ch-1", blockId: "m-1" });

  // Move to ch-2: ch-1 is evicted immediately with unanchored idle; ch-2 receives reading on m-2.
  live.updateAgentAttention(
    { instanceId: "inst-1", channelId: "ch-2", actorName: "claude:1" },
    { blockId: "m-2", verb: "reading", source: "explicit_read" },
    3_000,
  );
  assert.deepEqual(live.activeWorkingPresence("ch-1", 3_100), []);
  assert.equal(live.activeWorkingPresence("ch-2", 3_100)[0]?.blockId, "m-2");
  const ch1Eviction = delivered
    .filter((d) => d.userId === "viewer-ch1")
    .flatMap((d) => d.frames)
    .find((f) => f.type === "working_presence" && f.record.verb === "idle");
  assert.ok(ch1Eviction, "old Channel watcher receives immediate eviction");
  assert.equal(ch1Eviction.record.blockId, undefined, "evicted cursor has no resting blockId in old Channel");

  // Move to a Page: ch-2 is evicted cleanly and single trace points solely to page-9.
  live.updateAgentAttention(
    { instanceId: "inst-1", containerKind: "page", containerId: "page-9", actorName: "claude:1" },
    { blockId: "sec-intro", verb: "reading", source: "explicit_read" },
    4_000,
  );
  assert.deepEqual(live.activeWorkingPresence("ch-2", 4_100), []);
  assert.deepEqual(live.agentTrace("inst-1"), { containerKind: "page", containerId: "page-9", blockId: "sec-intro" });
});

test("Edited block adding @antigravity:1 wakes ONLY targeted Agent with editedBy prompt and moves its cursor to reading; unwoken bystanders never move", () => {
  const { delivered, live } = createLiveTracker();
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "viewer-1" }, Date.now());

  const sockTarget = makeAgentSocket("antigravity", "1", "inst-ag1");
  const sockBystander = makeAgentSocket("claude", "2", "inst-cl2");
  const adapter = makeCallbackAdapter(live, [sockTarget, sockBystander]);

  const res = adapter.deliverAgentChannelMessage({
    channelId: "ch-1",
    messageId: "msg-edited-42",
    sequence: 12,
    entityVersion: 2,
    body: "Updated paragraph @antigravity:1 please review",
    sentAt: SENT_AT,
    editedAt: SENT_AT,
    from: { kind: "agent", agentName: "claude", instanceId: "inst-cl2", label: "claude:2" },
    editedBy: { kind: "user", userId: "user-daniel", label: "Daniel" },
    deliveryKind: "update",
    wakeSubscriberInstanceIds: ["inst-ag1"],
  });

  assert.deepEqual(res.wokenInstanceIds, ["inst-ag1"]);
  const wakeFrames = sockTarget.sent.filter((f) => f.type === "channel_message_received");
  assert.equal(wakeFrames.length, 1);
  assert.match(wakeFrames[0].prompt, /editedBy=Daniel \[user\]/);
  assert.equal(sockBystander.sent.filter((f) => f.type === "channel_message_received").length, 0);

  // ONLY woken antigravity:1 moved its cursor to msg-edited-42 (reading); unwoken claude:2 did NOT grab cursor.
  const active = live.activeWorkingPresence("ch-1", Date.now() + 10);
  assert.equal(active.length, 1);
  assert.equal(active[0].actor.id, "inst-ag1");
  assert.equal(active[0].actor.name, "antigravity:1");
  assert.equal(active[0].verb, "reading");
  assert.equal(active[0].blockId, "msg-edited-42");
  assert.ok(delivered.some((d) => d.frames.some((f) => f.type === "working_presence" && f.record.actor.id === "inst-ag1")));

  // Decoupled push/wake: unmentioned wake-all message and unmentioned wake-all block edit
  // wake BOTH live Agents as work without moving either cursor (only explicit @ pulls cursor).
  live.clearAgent("inst-ag1", "ch-1", Date.now() + 20, { preserveRestingTrace: false });
  delivered.length = 0;
  sockTarget.sent.length = 0;
  sockBystander.sent.length = 0;

  adapter.deliverAgentChannelMessage({
    channelId: "ch-1",
    messageId: "msg-unmentioned-all-1",
    sequence: 13,
    body: "Unmentioned message wakes everyone with zero cursor trace",
    sentAt: SENT_AT,
    from: { kind: "user", userId: "user-daniel", label: "Daniel" },
    metadata: { xmatrixWorkTargetInstanceId: "all_live" },
  });
  assert.equal(sockTarget.sent.filter((f) => f.type === "channel_message_received" && f.deliveryIntent !== "context").length, 1);
  assert.equal(sockBystander.sent.filter((f) => f.type === "channel_message_received" && f.deliveryIntent !== "context").length, 1);
  assert.deepEqual(live.activeWorkingPresence("ch-1", Date.now() + 30), [], "unmentioned new message emits zero attention trace");

  adapter.deliverAgentChannelMessage({
    channelId: "ch-1",
    messageId: "msg-unmentioned-edit-2",
    sequence: 14,
    entityVersion: 2,
    body: "Unmentioned edit wakes everyone with zero cursor trace",
    sentAt: SENT_AT,
    editedAt: SENT_AT,
    from: { kind: "user", userId: "user-daniel", label: "Daniel" },
    deliveryKind: "update",
    wakeAllLiveAgents: true,
  });
  assert.equal(sockTarget.sent.filter((f) => f.type === "channel_message_received" && f.deliveryIntent !== "context").length, 2);
  assert.equal(sockBystander.sent.filter((f) => f.type === "channel_message_received" && f.deliveryIntent !== "context").length, 2);
  assert.deepEqual(live.activeWorkingPresence("ch-1", Date.now() + 40), [], "unmentioned edit wake emits zero attention trace");

  // Human-and-Agent parity: an Agent editing its own block with wakeAllLiveAgents
  // wakes peer claude:2 without waking itself and with zero cursor trace unless @mentioned.
  sockTarget.sent.length = 0;
  sockBystander.sent.length = 0;
  adapter.deliverAgentChannelMessage({
    channelId: "ch-1",
    messageId: "msg-agent-self-edit-3",
    sequence: 15,
    entityVersion: 2,
    body: "Agent edited its own block to wake peer",
    sentAt: SENT_AT,
    editedAt: SENT_AT,
    from: {
      kind: "agent",
      agentId: "agent:owner-1:antigravity",
      identityId: "agent:owner-1:antigravity",
      instanceId: "inst-ag1",
      label: "antigravity:1",
    },
    deliveryKind: "update",
    wakeAllLiveAgents: true,
  });
  assert.equal(sockTarget.sent.filter((f) => f.type === "channel_message_received").length, 0, "editing Agent never wakes itself");
  assert.equal(sockBystander.sent.filter((f) => f.type === "channel_message_received" && f.deliveryIntent !== "context").length, 1);
  assert.deepEqual(live.activeWorkingPresence("ch-1", Date.now() + 50), [], "unmentioned Agent self-edit emits zero cursor trace");

  // Explicit @claude:2 from an Agent wakes claude:2 AND pulls its cursor to reading.
  adapter.deliverAgentChannelMessage({
    channelId: "ch-1",
    messageId: "msg-agent-mention-peer-4",
    sequence: 16,
    body: "@claude:2 please double-check this line",
    sentAt: SENT_AT,
    from: {
      kind: "agent",
      agentId: "agent:owner-1:antigravity",
      identityId: "agent:owner-1:antigravity",
      instanceId: "inst-ag1",
      label: "antigravity:1",
    },
  });
  const peerActive = live.activeWorkingPresence("ch-1", Date.now() + 60);
  assert.equal(peerActive.length, 1);
  assert.equal(peerActive[0].actor.id, "inst-cl2");
  assert.equal(peerActive[0].blockId, "msg-agent-mention-peer-4");
  assert.equal(peerActive[0].verb, "reading");
});

test("HTTP read/write attention routes emit trace ONLY after permission check succeeds (403 emits zero trace)", async () => {
  assert.equal(parseAgentAttentionDelivery({ containerKind: "channel", containerId: "ch-1", instanceId: "i1", blockId: "b1", verb: "reading", source: "explicit_read" })?.verb, "reading");
  assert.equal(parseAgentAttentionDelivery({ containerKind: "invalid", containerId: "ch-1", instanceId: "i1", blockId: "b1", verb: "reading", source: "explicit_read" }), undefined);

  const calls = [];
  const runtimeNs = recordingRuntimeNamespace(calls, () => Response.json({ ok: true, updated: true }));
  const agentRun = {
    ownerUserId: "owner-1",
    agentId: "agent:owner-1:claude",
    agentName: "claude",
    runId: "run-1",
    executionKey: "exec-1",
    instanceId: "inst-1",
    spaceId: "sp-1",
    channelId: "ch-1",
    machineId: "m-1",
    hostId: "h-1",
    permissions: [],
  };

  // Authorized revision read emits reading attention to owner cell; 403 emits zero requests.
  let allowRead = true;
  const app = new Hono();
  registerBlockRevisionRoutes(app, {
    requireAuth: async () => ({ id: "owner-1", email: "o@example.test", agentRun }),
    mutationActor: async () => ({
      principal: { kind: "agent", id: agentRun.agentId },
      from: { kind: "agent", label: "claude:1" },
      run: agentRun,
    }),
    history: async () => {
      if (!allowRead) throw new MessageAuthorityError("forbidden", 403, "Denied");
      return {
        blockId: "msg-77",
        channelId: "ch-1",
        homeContainerId: "ch-1",
        currentVersion: 2,
        recalledAt: null,
        revisions: [],
      };
    },
    undo: async () => ({ messageId: "msg-77", entityVersion: 3 }),
  });

  const env = { RELAY_RUNTIME: runtimeNs };
  const okRes = await app.fetch(new Request("https://hub.test/api/channels/ch-1/messages/msg-77/revisions"), env);
  assert.equal(okRes.status, 200);
  await new Promise((r) => setTimeout(r, 10));
  const okCalls = calls.filter((c) => new URL(c.request.url).pathname === RELAY_RUNTIME_AGENT_ATTENTION_PATH);
  assert.equal(okCalls.length, 1);
  assert.equal(okCalls[0].cell, "user-owner-1");

  // Denied read (403) must produce ZERO attention calls.
  allowRead = false;
  calls.length = 0;
  const deniedRes = await app.fetch(new Request("https://hub.test/api/channels/ch-1/messages/msg-77/revisions"), env);
  assert.equal(deniedRes.status, 403);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(calls.length, 0, "403 unauthorized read must emit zero attention trace");
  assert.equal(typeof RelayRuntimeLive.prototype.fetch, "function");
});

test("Edited block wake carries interrupt/steer semantics, respects explicit attentionTargetInstanceIds, and ignores clock-skewed since on watch expiry", () => {
  const { delivered, live } = createLiveTracker();
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "viewer-1" }, 10_000);

  // Clock-skewed `workingPresence.since` far in the future must NOT falsely expire active watchers.
  live.frame(
    { instanceId: "inst-skew", channelId: "ch-1", actorName: "antigravity:9" },
    {
      channelId: "ch-1",
      seq: 1,
      segmentId: "seg-skew",
      state: "thinking",
      workingPresence: { blockId: "msg-skew", verb: "thinking", since: 999_999_999 },
    },
    11_000,
  );
  assert.ok(
    delivered.some((d) => d.frames.some((f) => f.type === "working_presence" && f.record.actor.id === "inst-skew")),
    "watcher validity checks current Hub time rather than remote clock-skewed record.since",
  );
  live.clearAgent("inst-skew", "ch-1", 11_500, { preserveRestingTrace: false });
  delivered.length = 0;

  const sockAg1 = makeAgentSocket("antigravity", "1", "inst-ag1", "busy");
  const sockAg2 = makeAgentSocket("antigravity", "2", "inst-ag2", "idle");
  const adapter = makeCallbackAdapter(live, [sockAg1, sockAg2]);

  // 1) Explicit @antigravity:1 on edit wakes busy target with interruptRequested=true and NO steerAllowed (cancels active turn).
  const targetedRes = adapter.deliverAgentChannelMessage({
    channelId: "ch-1",
    messageId: "msg-edit-interrupt",
    sequence: 20,
    entityVersion: 2,
    body: "Stop and answer @antigravity:1",
    sentAt: SENT_AT,
    editedAt: SENT_AT,
    from: { kind: "user", userId: "user-daniel", label: "Daniel" },
    editedBy: { kind: "user", userId: "user-daniel", label: "Daniel" },
    deliveryKind: "update",
    wakeSubscriberInstanceIds: ["inst-ag1"],
    attentionTargetInstanceIds: ["inst-ag1"],
  });
  assert.deepEqual(targetedRes.wokenInstanceIds, ["inst-ag1"]);
  assert.equal(targetedRes.interrupted, 1);
  assert.equal(targetedRes.interruptedInstances?.length, 1);
  const targetWake = sockAg1.sent.find((f) => f.type === "channel_message_received");
  assert.equal(targetWake?.interruptRequested, true);
  assert.equal(targetWake?.steerAllowed, undefined);

  // 2) Unmentioned prose edit on an Agent block that happens to contain stale `@antigravity:1`
  //    wakes BOTH peers with steerAllowed=true and emits ZERO cursor yanks when attentionTargetInstanceIds=[].
  live.clearAgent("inst-ag1", "ch-1", Date.now() + 20, { preserveRestingTrace: false });
  sockAg1.sent.length = 0;
  sockAg2.sent.length = 0;
  adapter.deliverAgentChannelMessage({
    channelId: "ch-1",
    messageId: "msg-edit-stale-mention",
    sequence: 21,
    entityVersion: 2,
    body: "Follow-up prose question (older paragraph mentions @antigravity:1)",
    sentAt: SENT_AT,
    editedAt: SENT_AT,
    from: { kind: "agent", agentName: "antigravity", instanceId: "inst-ag2", label: "antigravity:2" },
    editedBy: { kind: "user", userId: "user-daniel", label: "Daniel" },
    deliveryKind: "update",
    wakeAllLiveAgents: true,
    attentionTargetInstanceIds: [],
  });
  const ag1Wake = sockAg1.sent.find((f) => f.type === "channel_message_received");
  const ag2Wake = sockAg2.sent.find((f) => f.type === "channel_message_received");
  assert.equal(ag1Wake?.interruptRequested, true);
  assert.equal(ag1Wake?.steerAllowed, true);
  assert.equal(ag2Wake?.interruptRequested, true);
  assert.equal(ag2Wake?.steerAllowed, true);
  assert.deepEqual(
    live.activeWorkingPresence("ch-1", Date.now() + 30),
    [],
    "unmentioned prose edit with stale @peer:N must not yank that peer's attention cursor",
  );
});

function makeHumanSocket(userId, focusedChannelId) {
  const at = new Date().toISOString();
  return new AttachedSocket({
    domain: "human",
    version: 1,
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    session: {
      user: { id: userId, email: `${userId}@example.test`, name: "Daniel" },
      connectedAt: at,
      lastSeenAt: at,
      focusedChannelId,
      deviceClient: "web",
      clientVersion: "5.0.2",
      clientProtocolVersion: 2,
      instanceLive: true,
      workingPresence: true,
    },
  });
}

async function makeProductAdapter(sockets) {
  const { createRelayRuntimeProductAdapter } = await import("../src/runtime-transport/relay-runtime-product-adapter.ts");
  return createRelayRuntimeProductAdapter(
    { getWebSockets: () => sockets, acceptWebSocket() {} },
    {
      human: () => ({ async authenticate() { throw new Error(); }, async focusChannel() {}, async disconnected() {} }),
      agentInstance: () => ({
        async authenticate() { throw new Error(); },
        async execute() { return undefined; },
        async disconnected() {},
      }),
      machineDaemon: () => ({ async authenticate() { throw new Error(); }, async execute() { return {}; }, async disconnected() {} }),
    },
  );
}

test("idle->idle presence_update heartbeat never clobbers a freshly delivered reading attention cursor, while busy->idle rests it cleanly", async () => {
  const sockAgent = makeAgentSocket("antigravity", "2", "inst-ag2", "idle");
  const sockHuman = makeHumanSocket("viewer-1", "ch-1");
  const adapter = await makeProductAdapter([sockAgent, sockHuman]);
  adapter.grantChannelLiveWatch({ channelId: "ch-1", spaceId: "sp-1", userId: "viewer-1" });
  sockHuman.sent.length = 0;

  // Explicit @antigravity:2 pulls cursor to msg-32 with verb: reading.
  adapter.deliverAgentChannelMessage({
    channelId: "ch-1",
    messageId: "msg-32",
    sequence: 32,
    body: "React JSX 主要问题是什么 @antigravity:2",
    sentAt: SENT_AT,
    from: { kind: "user", userId: "user-daniel", label: "Daniel" },
  });
  const readPresence = sockHuman.sent.filter((f) => f.type === "working_presence");
  assert.equal(readPresence.length, 1);
  assert.equal(readPresence[0].record.verb, "reading");
  assert.equal(readPresence[0].record.blockId, "msg-32");
  sockHuman.sent.length = 0;

  // Periodic idle->idle presence heartbeat before the turn starts must NOT downgrade reading -> idle.
  await adapter.webSocketMessage(
    sockAgent,
    JSON.stringify({ type: "presence_update", status: "idle", requestId: "hb-1" }),
  );
  assert.deepEqual(
    sockHuman.sent.filter((f) => f.type === "working_presence"),
    [],
    "idle->idle heartbeat must preserve freshly delivered reading attention cursor",
  );

  // Once the Agent enters busy and then completes its turn (busy->idle), cursor rests cleanly on msg-32 as idle.
  await adapter.webSocketMessage(
    sockAgent,
    JSON.stringify({ type: "presence_update", status: "busy", requestId: "busy-1" }),
  );
  await adapter.webSocketMessage(
    sockAgent,
    JSON.stringify({ type: "presence_update", status: "idle", requestId: "done-1" }),
  );
  const idlePresence = sockHuman.sent.filter((f) => f.type === "working_presence");
  assert.equal(idlePresence.length, 1);
  assert.equal(idlePresence[0].record.verb, "idle");
  assert.equal(idlePresence[0].record.blockId, "msg-32");
});

test("Stopping/disconnecting an Agent clears cross-container attention, rejects late HTTP attention, and evicts resting cursors on terminal offline instance_records", async () => {
  const sockAgent = makeAgentSocket("claude", "1", "inst-cl1", "idle");
  const sockHumanCh2 = makeHumanSocket("viewer-ch2", "ch-2");
  const sockHumanCh1 = makeHumanSocket("viewer-ch1", "ch-1");
  const adapter = await makeProductAdapter([sockAgent, sockHumanCh1, sockHumanCh2]);
  adapter.grantChannelLiveWatch({ channelId: "ch-1", spaceId: "sp-1", userId: "viewer-ch1" });
  adapter.grantChannelLiveWatch({ channelId: "ch-2", spaceId: "sp-1", userId: "viewer-ch2" });
  sockHumanCh1.sent.length = 0;
  sockHumanCh2.sent.length = 0;

  const ch2Attention = {
    instanceId: "inst-cl1",
    containerKind: "channel",
    containerId: "ch-2",
    blockId: "msg-ch2-9",
    verb: "reading",
    source: "explicit_read",
    actorName: "claude:1",
  };

  // 1) Agent's home channel is ch-1, but its attention moved to ch-2.
  assert.equal(adapter.recordAgentAttention(ch2Attention), true);
  assert.equal(sockHumanCh2.sent.filter((f) => f.type === "working_presence" && f.record.blockId === "msg-ch2-9").length, 1);
  sockHumanCh2.sent.length = 0;

  // 2) Disconnecting the Agent evicts its attention even from non-home channel ch-2.
  await adapter.webSocketClose(sockAgent, 1000, "Stopped", true);
  const ch2Evictions = sockHumanCh2.sent.filter((f) => f.type === "working_presence" && f.record.actor.id === "inst-cl1");
  assert.equal(ch2Evictions.length, 1, "disconnecting Agent must evict cursor on non-home channel");
  assert.equal(ch2Evictions[0].record.verb, "idle");
  assert.equal(ch2Evictions[0].record.blockId, undefined);

  // 3) Late HTTP recordAgentAttention after disconnect/stop must be rejected (zero ghost cursor resurrection).
  sockHumanCh2.sent.length = 0;
  assert.equal(
    adapter.recordAgentAttention(ch2Attention),
    false,
    "stopped/disconnected Agent must not resurrect attention cursor via late HTTP delivery",
  );
  assert.equal(sockHumanCh2.sent.filter((f) => f.type === "working_presence").length, 0);

  // 4) Terminal offline instance_records (e.g. stopResting / cross-owner stop) evicts a resting cursor immediately.
  const { delivered, live } = createLiveTracker();
  const baseNow = Date.now();
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "viewer-ch1" }, baseNow);
  live.updateAgentAttention(
    { instanceId: "inst-resting", channelId: "ch-1", actorName: "codex:1" },
    { blockId: "msg-rest-1", verb: "editing", source: "explicit_write" },
    baseNow + 100,
  );
  live.clearAgent("inst-resting", "ch-1", baseNow + 200, { preserveRestingTrace: true });
  assert.equal(live.activeWorkingPresence("ch-1", baseNow + 300).length, 1);
  delivered.length = 0;

  const restingAdapter = makeCallbackAdapter(live, []);
  restingAdapter.deliverChannelAgentPresence({
    channelId: "ch-1",
    reason: "update",
    records: [{
      id: "inst-resting",
      channelId: "ch-1",
      channelInstanceId: "1",
      label: "codex:1",
      agentName: "codex",
      status: "offline",
      registration: { ownerUserId: "owner-1", machineId: "m-1", harness: "codex" },
      connectedAt: SENT_AT,
      lastSeenAt: SENT_AT,
      revision: { version: 2, sequence: 1 },
    }],
    recipients: [{ userId: "viewer-ch1", digest: false, card: false, channel: false, immediate: [] }],
  });
  assert.deepEqual(live.activeWorkingPresence("ch-1", baseNow + 400), [], "offline instance_records must clear resting attention");
  const eviction = delivered.flatMap((d) => d.frames).find((f) => f.type === "working_presence");
  assert.ok(eviction, "watchers must receive unanchored idle eviction when offline record lands");
  assert.equal(eviction.record.verb, "idle");
  assert.equal(eviction.record.blockId, undefined);
});

test("Page attention with hostChannelId projects live targetPageId cursor to host Flow watchers without leaking to other Channels", () => {
  const { delivered, live } = createLiveTracker();
  live.grant({ channelId: "ch-host", spaceId: "sp-1", userId: "viewer-host" }, 1_000);
  live.grant({ channelId: "ch-other", spaceId: "sp-1", userId: "viewer-other" }, 1_000);

  // Agent starts working in its host Flow.
  live.updateAgentAttention(
    { instanceId: "inst-mem", containerKind: "channel", containerId: "ch-host", hostChannelId: "ch-host", actorName: "antigravity:1" },
    { blockId: "msg-1", verb: "reading", source: "explicit_read" },
    2_000,
  );
  delivered.length = 0;

  // Agent reads a Memory Page section: host Flow watchers receive targetPageId cursor; non-host receives nothing.
  live.updateAgentAttention(
    { instanceId: "inst-mem", containerKind: "page", containerId: "page-arch", hostChannelId: "ch-host", actorName: "antigravity:1" },
    { blockId: "sec-cursor", verb: "reading", source: "explicit_read" },
    3_000,
  );
  const hostFrames = delivered
    .filter((d) => d.userId === "viewer-host")
    .flatMap((d) => d.frames)
    .filter((f) => f.type === "working_presence");
  const lastHostFrame = hostFrames.at(-1);
  assert.equal(lastHostFrame?.record.targetPageId, "page-arch");
  assert.equal(lastHostFrame?.record.blockId, "sec-cursor");
  assert.equal(lastHostFrame?.record.verb, "reading");
  assert.equal(delivered.filter((d) => d.userId === "viewer-other").length, 0);

  // Late-joiner snapshot on ch-host replays the live Memory cursor immediately.
  const snapshot = live.activeWorkingPresence("ch-host", 3_100);
  assert.equal(snapshot.length, 1);
  assert.equal(snapshot[0]?.targetPageId, "page-arch");
  assert.equal(snapshot[0]?.blockId, "sec-cursor");
  assert.deepEqual(live.activeWorkingPresence("ch-other", 3_100), []);

  // Moving back to ch-host clears targetPageId cleanly.
  live.updateAgentAttention(
    { instanceId: "inst-mem", containerKind: "channel", containerId: "ch-host", hostChannelId: "ch-host", actorName: "antigravity:1" },
    { blockId: "msg-2", verb: "writing", source: "explicit_write" },
    4_000,
  );
  const backSnapshot = live.activeWorkingPresence("ch-host", 4_100);
  assert.equal(backSnapshot.length, 1);
  assert.equal(backSnapshot[0]?.targetPageId, undefined);
  assert.equal(backSnapshot[0]?.blockId, "msg-2");
  assert.equal(backSnapshot[0]?.verb, "writing");
});

test("Agent cursor permanence: seedAgentResting on connect, charOffset preserved on rest, and Page visits return cleanly to last Channel block on idle", () => {
  const { live } = createLiveTracker();
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "viewer-1" }, 1_000);

  // 1. Newly connected Agent immediately gets a resting cursor via seedAgentResting.
  live.seedAgentResting(
    { instanceId: "inst-perm", channelId: "ch-1", actorName: "antigravity:1", blockId: "msg-1" },
    1_500,
  );
  assert.deepEqual(live.activeWorkingPresence("ch-1", 1_600), [{
    actor: { kind: "agent", id: "inst-perm", name: "antigravity:1" },
    blockId: "msg-1",
    verb: "idle",
    since: 1_500,
  }]);

  // 2. Active mid-block edit at charOffset 18..24 preserves its exact charOffset when resting.
  live.updateAgentAttention(
    { instanceId: "inst-perm", channelId: "ch-1", hostChannelId: "ch-1", actorName: "antigravity:1" },
    { blockId: "msg-2", charOffset: 18, charEnd: 24, verb: "editing", source: "explicit_write" },
    2_000,
  );
  // seedAgentResting must never overwrite an existing active locus.
  live.seedAgentResting(
    { instanceId: "inst-perm", channelId: "ch-1", actorName: "antigravity:1", blockId: "msg-1" },
    2_100,
  );
  assert.equal(live.activeWorkingPresence("ch-1", 2_200)[0]?.blockId, "msg-2");

  live.clearAgent("inst-perm", "ch-1", 2_500, { preserveRestingTrace: true });
  const rested = live.activeWorkingPresence("ch-1", 2_600);
  assert.equal(rested.length, 1);
  assert.equal(rested[0]?.verb, "idle");
  assert.equal(rested[0]?.blockId, "msg-2");
  assert.equal(rested[0]?.charOffset, 18);
  assert.equal(rested[0]?.charEnd, 24);

  // 3. Agent reads a Memory Page, then finishes its turn (`clearAgent(..., { preserveRestingTrace: true })`):
  //    cursor returns cleanly to its last Channel block (msg-2, charOffset 18..24) instead of vanishing or sticking on the Page.
  live.updateAgentAttention(
    { instanceId: "inst-perm", containerKind: "page", containerId: "page-1", hostChannelId: "ch-1", actorName: "antigravity:1" },
    { blockId: "sec-1", verb: "reading", source: "explicit_read" },
    3_000,
  );
  assert.equal(live.activeWorkingPresence("ch-1", 3_100)[0]?.targetPageId, "page-1");

  live.clearAgent("inst-perm", "ch-1", 3_500, { preserveRestingTrace: true });
  const returnedAfterRest = live.activeWorkingPresence("ch-1", 3_600);
  assert.equal(returnedAfterRest.length, 1);
  assert.equal(returnedAfterRest[0]?.targetPageId, undefined);
  assert.equal(returnedAfterRest[0]?.verb, "idle");
  assert.equal(returnedAfterRest[0]?.blockId, "msg-2");
  assert.equal(returnedAfterRest[0]?.charOffset, 18);
  assert.equal(returnedAfterRest[0]?.charEnd, 24);

  // 4. Same when a turn-end `live_output` `state: "idle"` frame without explicit blockId arrives after a Page read.
  live.updateAgentAttention(
    { instanceId: "inst-perm", containerKind: "page", containerId: "page-2", hostChannelId: "ch-1", actorName: "antigravity:1" },
    { blockId: "sec-2", verb: "reading", source: "explicit_read" },
    4_000,
  );
  live.frame(
    { instanceId: "inst-perm", channelId: "ch-1", actorName: "antigravity:1" },
    { channelId: "ch-1", seq: 1, segmentId: "seg-1", state: "idle" },
    4_500,
  );
  const returnedAfterFrame = live.activeWorkingPresence("ch-1", 4_600);
  assert.equal(returnedAfterFrame.length, 1);
  assert.equal(returnedAfterFrame[0]?.targetPageId, undefined);
  assert.equal(returnedAfterFrame[0]?.verb, "idle");
  assert.equal(returnedAfterFrame[0]?.blockId, "msg-2");
  assert.equal(returnedAfterFrame[0]?.charOffset, 18);

  // 5. Channel cursor anchor remains readable for page edit commits even while Agent is inspecting a Page.
  assert.deepEqual(live.agentChannelAnchor("inst-perm", "ch-1"), {
    channelId: "ch-1",
    blockId: "msg-2",
    charOffset: 18,
    charEnd: 24,
  });
  assert.equal(live.agentChannelAnchor("inst-perm", "ch-other"), undefined);
});
