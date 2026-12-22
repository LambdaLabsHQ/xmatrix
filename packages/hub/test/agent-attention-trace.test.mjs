import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import { MessageAuthorityError } from "@xmatrix/db";
import { CHANNEL_ACTIVITY_MESSAGE_KIND } from "@xmatrix/protocol";
import {
  AGENT_HOST_TRACE_MAX_RESPONSE_BYTES,
  AGENT_HOST_TRACE_MAX_WAIT_MS,
  agentHostTraceCursor,
  agentHostTraceWaitMs,
  parseAgentHostTraceCursor,
  sanitizeAgentHostTraceHistory,
} from "../src/agent-host-trace.ts";
import { selectAgentRunWorkBlockId } from "../src/channel-messages.ts";
import { registerBlockRevisionRoutes } from "../src/index-routes-block-revisions.ts";
import { RelayRuntimeLive } from "../src/relay-runtime.ts";
import {
  parseAgentAttentionDelivery,
  RELAY_RUNTIME_AGENT_ATTENTION_PATH,
} from "../src/runtime-transport/agent-attention.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { HumanRuntimeTransport } from "../src/runtime-transport/human-port.ts";
import { ChannelLiveOutput } from "../src/runtime-transport/live-output-watches.ts";
import { MachineDaemonRuntimeTransport } from "../src/runtime-transport/machine-daemon-port.ts";
import {
  createRelayRuntimeProductAdapter,
  RelayRuntimeProductCallbackAdapter,
} from "../src/runtime-transport/relay-runtime-product-adapter.ts";
import { recordingRuntimeNamespace } from "./support/runtime-namespace.mjs";
import { agentInstanceAttachment, AttachedSocket } from "./support/runtime-transport.mjs";

const SENT_AT = "2026-12-02T20:00:00.000Z";

function createLiveTracker() {
  const delivered = [];
  const live = new ChannelLiveOutput({
    want() {},
    deliverLocal(userId, frames) { delivered.push({ userId, frames }); },
  });
  return { delivered, live };
}

function makeAgentSocket(agentName, ordinal, instanceId, instanceStatus = "idle") {
  return new AttachedSocket(agentInstanceAttachment({
    principal: { ownerUserId: "owner-1", agentName, agentId: `agent:owner-1:${agentName}`, spaceId: "sp-1", channelId: "ch-1", runId: `run-${instanceId}`, executionKey: `exec-${instanceId}`, machineId: "m-1" },
    run: { channelId: "ch-1", instanceId, channelInstanceId: ordinal, status: "running", instanceStatus },
  }));
}

function makeHumanSocket(userId, focusedChannelId) {
  const at = new Date().toISOString();
  return new AttachedSocket({
    domain: "human", version: 1, expiresAt: new Date(Date.now() + 60_000).toISOString(),
    session: { user: { id: userId, email: `${userId}@example.test`, name: "Daniel" }, connectedAt: at, lastSeenAt: at, focusedChannelId, deviceClient: "web", clientVersion: "5.0.2", clientProtocolVersion: 2, instanceLive: true, workingPresence: true },
  });
}

function makeCallbackAdapter(live, sockets) {
  const noop = { async authenticate() { throw new Error("unused"); }, async execute() { return { frames: [] }; }, async focusChannel() {}, async disconnected() {} };
  const agentTransport = new AgentInstanceRuntimeTransport(noop);
  for (const s of sockets) assert.equal(agentTransport.rehydrate(s, s.deserializeAttachment()), true);
  return new RelayRuntimeProductCallbackAdapter(
    { getWebSockets: () => [], acceptWebSocket() {} },
    new HumanRuntimeTransport(noop),
    agentTransport,
    new MachineDaemonRuntimeTransport({ ...noop, async execute() { return {}; } }),
    undefined,
    live,
  );
}

function makeProductAdapter(sockets) {
  const noop = () => ({ async authenticate() { throw new Error("unused"); }, async execute() { return undefined; }, async focusChannel() {}, async disconnected() {} });
  return createRelayRuntimeProductAdapter({ getWebSockets: () => sockets, acceptWebSocket() {} }, { human: noop, agentInstance: noop, machineDaemon: noop });
}

test("Trace = Attention lifecycle, anchor precedence, atomic container migration, Page targetPageId, and cursor permanence", () => {
  const { delivered, live } = createLiveTracker();
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "viewer-1" }, 1_000);
  live.grant({ channelId: "ch-2", spaceId: "sp-1", userId: "viewer-2" }, 1_000);

  // reading -> thinking inherits block-A -> editing moves to block-B (no downgrade) -> idle rests -> late-joiner gets snapshot -> disconnect clears.
  const actor = { instanceId: "inst-1", channelId: "ch-1", hostChannelId: "ch-1", actorName: "claude:1" };
  assert.equal(live.updateAgentAttention(actor, { blockId: "block-A", verb: "reading", source: "explicit_read" }, 2_000)?.verb, "reading");
  live.frame(actor, { channelId: "ch-1", seq: 1, segmentId: "seg-1", state: "thinking" }, 2_500);
  assert.equal(delivered.flatMap((d) => d.frames).find((f) => f.type === "instance_live")?.anchorMessageId, "block-A");

  assert.equal(live.updateAgentAttention(actor, { blockId: "block-B", verb: "editing", source: "explicit_write" }, 3_000)?.verb, "editing");
  assert.equal(live.updateAgentAttention(actor, { blockId: "block-B", verb: "reading", source: "explicit_read" }, 3_200), undefined);

  // Ephemeral workMessageId never clobbers real block; replyMessageId never gets stale anchorMessageId; tool frame stays on latest attentionAnchor.
  delivered.length = 0;
  live.frame({ ...actor, activeMessageId: "block-1" }, { channelId: "ch-1", seq: 2, segmentId: "seg-1", state: "tool", toolName: "Bash" }, 3_300);
  assert.equal(delivered.flatMap((d) => d.frames).find((f) => f.type === "instance_live")?.anchorMessageId, "block-B");
  live.frame({ ...actor, activeMessageId: "block-1" }, { channelId: "ch-1", seq: 3, segmentId: "seg-1", state: "tool", toolName: "Read", workMessageId: "work-9", workingPresence: { blockId: "work-9", verb: "tool", object: "Read" } }, 3_400);
  assert.equal(live.agentTrace("inst-1")?.blockId, "block-B");
  delivered.length = 0;
  live.frame({ ...actor, activeMessageId: "block-1" }, { channelId: "ch-1", seq: 4, segmentId: "seg-2", state: "writing", replyMessageId: "reply-4", append: "Hi" }, 3_500);
  assert.equal(delivered.flatMap((d) => d.frames).find((f) => f.type === "instance_live")?.anchorMessageId, undefined);
  assert.equal(live.activeWorkingPresence("ch-1", 3_600)[0]?.blockId, "reply-4");

  // Resting trace + late-joiner replay + disconnect clear.
  live.clearAgent("inst-1", "ch-1", 4_000, { preserveRestingTrace: true });
  assert.deepEqual(live.activeWorkingPresence("ch-1", 4_100), [{ actor: { kind: "agent", id: "inst-1", name: "claude:1" }, blockId: "reply-4", verb: "idle", since: 4_000 }]);
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "late" }, 4_200);
  assert.equal(delivered.filter((d) => d.userId === "late").flatMap((d) => d.frames)[0]?.record.blockId, "reply-4");
  live.clearAgent("inst-1", "ch-1", 4_500, { preserveRestingTrace: false });
  assert.deepEqual([live.activeWorkingPresence("ch-1", 4_600), live.agentTrace("inst-1")], [[], undefined]);

  // Single-stream atomic migration across Channels and Pages (with hostChannelId -> targetPageId projection & charOffset permanence).
  live.seedAgentResting({ instanceId: "inst-p", channelId: "ch-1", actorName: "ag:1", blockId: "msg-1" }, 5_000);
  assert.equal(live.activeWorkingPresence("ch-1", 5_100)[0]?.verb, "idle");
  live.updateAgentAttention({ instanceId: "inst-p", channelId: "ch-1", hostChannelId: "ch-1", actorName: "ag:1" }, { blockId: "msg-2", charOffset: 18, charEnd: 24, verb: "editing", source: "explicit_write" }, 5_200);
  live.seedAgentResting({ instanceId: "inst-p", channelId: "ch-1", actorName: "ag:1", blockId: "msg-1" }, 5_300);
  assert.equal(live.activeWorkingPresence("ch-1", 5_350)[0]?.blockId, "msg-2");

  // Visit Page -> projects targetPageId on host ch-1 only; channel anchor stays readable; idle/rest returns to msg-2 with charOffset 18..24.
  delivered.length = 0;
  live.updateAgentAttention({ instanceId: "inst-p", containerKind: "page", containerId: "page-arch", hostChannelId: "ch-1", actorName: "ag:1" }, { blockId: "sec-1", verb: "reading", source: "explicit_read" }, 5_400);
  assert.equal(live.activeWorkingPresence("ch-1", 5_450)[0]?.targetPageId, "page-arch");
  assert.deepEqual(live.activeWorkingPresence("ch-2", 5_450), []);
  assert.deepEqual(live.agentChannelAnchor("inst-p", "ch-1"), { channelId: "ch-1", blockId: "msg-2", charOffset: 18, charEnd: 24 });
  assert.equal(live.agentChannelAnchor("inst-p", "ch-2"), undefined);

  live.clearAgent("inst-p", "ch-1", 5_500, { preserveRestingTrace: true });
  assert.deepEqual(live.activeWorkingPresence("ch-1", 5_550)[0], { actor: { kind: "agent", id: "inst-p", name: "ag:1" }, blockId: "msg-2", charOffset: 18, charEnd: 24, verb: "idle", since: 5_500 });

  live.updateAgentAttention({ instanceId: "inst-p", containerKind: "page", containerId: "page-2", hostChannelId: "ch-1", actorName: "ag:1" }, { blockId: "sec-2", verb: "reading", source: "explicit_read" }, 5_600);
  live.frame({ instanceId: "inst-p", channelId: "ch-1", actorName: "ag:1" }, { channelId: "ch-1", seq: 1, segmentId: "s", state: "idle" }, 5_700);
  assert.deepEqual([live.activeWorkingPresence("ch-1", 5_750)[0]?.targetPageId, live.activeWorkingPresence("ch-1", 5_750)[0]?.blockId, live.activeWorkingPresence("ch-1", 5_750)[0]?.charOffset], [undefined, "msg-2", 18]);

  // Moving to ch-2 evicts ch-1 cleanly; clock-skewed since does not expire watcher.
  live.updateAgentAttention({ instanceId: "inst-p", channelId: "ch-2", actorName: "ag:1" }, { blockId: "m-ch2", verb: "reading", source: "explicit_read" }, 6_000);
  assert.deepEqual([live.activeWorkingPresence("ch-1", 6_100), live.activeWorkingPresence("ch-2", 6_100)[0]?.blockId], [[], "m-ch2"]);
  delivered.length = 0;
  live.frame({ instanceId: "inst-skew", channelId: "ch-1", actorName: "ag:9" }, { channelId: "ch-1", seq: 1, segmentId: "sk", state: "thinking", workingPresence: { blockId: "b", verb: "thinking", since: 999_999_999 } }, 6_200);
  assert.ok(delivered.some((d) => d.frames.some((f) => f.type === "working_presence" && f.record.actor.id === "inst-skew")));
});

test("delivery wakes, cursor pull vs unmentioned zero-pull, interrupt/steer semantics, heartbeat preservation, stop/offline eviction, and HTTP 403 gating", async () => {
  const { delivered, live } = createLiveTracker();
  const now = Date.now();
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "viewer-1" }, now);
  const sockAg = makeAgentSocket("antigravity", "1", "inst-ag1", "busy");
  const sockCl = makeAgentSocket("claude", "2", "inst-cl2", "idle");
  const cb = makeCallbackAdapter(live, [sockAg, sockCl]);

  // Targeted edit wakes only @antigravity:1 with editedBy + interruptRequested (no steerAllowed) and pulls its cursor.
  const targeted = cb.deliverAgentChannelMessage({
    channelId: "ch-1", messageId: "msg-42", sequence: 12, entityVersion: 2, body: "Updated @antigravity:1 please review",
    sentAt: SENT_AT, editedAt: SENT_AT, from: { kind: "agent", agentName: "claude", instanceId: "inst-cl2", label: "claude:2" },
    editedBy: { kind: "user", userId: "user-daniel", label: "Daniel" }, deliveryKind: "update",
    wakeSubscriberInstanceIds: ["inst-ag1"], attentionTargetInstanceIds: ["inst-ag1"],
  });
  assert.deepEqual([targeted.wokenInstanceIds, targeted.interrupted], [["inst-ag1"], 1]);
  const wFrame = sockAg.sent.find((f) => f.type === "channel_message_received");
  assert.match(wFrame.prompt, /editedBy=Daniel \[user\]/);
  assert.deepEqual([wFrame.interruptRequested, wFrame.steerAllowed, sockCl.sent.filter((f) => f.type === "channel_message_received").length], [true, undefined, 0]);
  assert.deepEqual(live.activeWorkingPresence("ch-1", now + 10).map((r) => [r.actor.id, r.verb, r.blockId]), [["inst-ag1", "reading", "msg-42"]]);

  // Unmentioned wake-all message/edit & Agent self-edit wake peers with steerAllowed and ZERO cursor yanks; explicit @claude:2 pulls cursor.
  live.clearAgent("inst-ag1", "ch-1", now + 20, { preserveRestingTrace: false });
  sockAg.sent.length = 0; sockCl.sent.length = 0;
  cb.deliverAgentChannelMessage({ channelId: "ch-1", messageId: "m-all", sequence: 13, body: "unmentioned", sentAt: SENT_AT, from: { kind: "user", userId: "u", label: "Daniel" }, metadata: { xmatrixWorkTargetInstanceId: "all_live" } });
  cb.deliverAgentChannelMessage({ channelId: "ch-1", messageId: "m-ed", sequence: 14, entityVersion: 2, body: "stale @antigravity:1", sentAt: SENT_AT, editedAt: SENT_AT, from: { kind: "agent", agentName: "claude", instanceId: "inst-cl2", label: "claude:2" }, editedBy: { kind: "user", userId: "u", label: "Daniel" }, deliveryKind: "update", wakeAllLiveAgents: true, attentionTargetInstanceIds: [] });
  assert.equal(sockAg.sent.filter((f) => f.type === "channel_message_received" && f.steerAllowed === true).length, 2);
  assert.deepEqual(live.activeWorkingPresence("ch-1", now + 30), []);

  sockAg.sent.length = 0; sockCl.sent.length = 0;
  cb.deliverAgentChannelMessage({ channelId: "ch-1", messageId: "m-self", sequence: 15, entityVersion: 2, body: "self", sentAt: SENT_AT, editedAt: SENT_AT, from: { kind: "agent", agentId: "agent:owner-1:antigravity", identityId: "agent:owner-1:antigravity", instanceId: "inst-ag1", label: "antigravity:1" }, deliveryKind: "update", wakeAllLiveAgents: true });
  assert.deepEqual([sockAg.sent.filter((f) => f.type === "channel_message_received").length, sockCl.sent.filter((f) => f.type === "channel_message_received").length], [0, 1]);
  cb.deliverAgentChannelMessage({ channelId: "ch-1", messageId: "m-peer", sequence: 16, body: "@claude:2 check", sentAt: SENT_AT, from: { kind: "agent", agentId: "agent:owner-1:antigravity", identityId: "agent:owner-1:antigravity", instanceId: "inst-ag1", label: "antigravity:1" } });
  assert.deepEqual(live.activeWorkingPresence("ch-1", now + 40).map((r) => [r.actor.id, r.blockId]), [["inst-cl2", "m-peer"]]);

  // Terminal offline instance_records immediately evict resting attention cursors.
  live.clearAgent("inst-cl2", "ch-1", now + 50, { preserveRestingTrace: true });
  delivered.length = 0;
  cb.deliverChannelAgentPresence({
    channelId: "ch-1", reason: "update",
    records: [{ id: "inst-cl2", channelId: "ch-1", channelInstanceId: "2", label: "claude:2", agentName: "claude", status: "offline", registration: { ownerUserId: "owner-1", machineId: "m-1", harness: "claude" }, connectedAt: SENT_AT, lastSeenAt: SENT_AT, revision: { version: 2, sequence: 1 } }],
    recipients: [{ userId: "viewer-1", digest: false, card: false, channel: false, immediate: [] }],
  });
  assert.deepEqual(live.activeWorkingPresence("ch-1", now + 60), []);
  assert.equal(delivered.flatMap((d) => d.frames).find((f) => f.type === "working_presence")?.record.blockId, undefined);

  // idle->idle heartbeat preserves reading cursor; busy->idle rests it; disconnect evicts cross-container attention and rejects late HTTP attention.
  const sAgent = makeAgentSocket("antigravity", "2", "inst-ag2", "idle");
  const sH1 = makeHumanSocket("viewer-1", "ch-1");
  const sH2 = makeHumanSocket("viewer-2", "ch-2");
  const prod = makeProductAdapter([sAgent, sH1, sH2]);
  prod.grantChannelLiveWatch({ channelId: "ch-1", spaceId: "sp-1", userId: "viewer-1" });
  prod.grantChannelLiveWatch({ channelId: "ch-2", spaceId: "sp-1", userId: "viewer-2" });
  sH1.sent.length = 0; sH2.sent.length = 0;
  prod.deliverAgentChannelMessage({ channelId: "ch-1", messageId: "msg-32", sequence: 32, body: "hi @antigravity:2", sentAt: SENT_AT, from: { kind: "user", userId: "u", label: "Daniel" } });
  assert.equal(sH1.sent.at(-1)?.record.verb, "reading");
  sH1.sent.length = 0;
  await prod.webSocketMessage(sAgent, JSON.stringify({ type: "presence_update", status: "idle", requestId: "hb" }));
  assert.deepEqual(sH1.sent.filter((f) => f.type === "working_presence"), []);
  await prod.webSocketMessage(sAgent, JSON.stringify({ type: "presence_update", status: "busy", requestId: "b1" }));
  await prod.webSocketMessage(sAgent, JSON.stringify({ type: "presence_update", status: "idle", requestId: "d1" }));
  assert.equal(sH1.sent.filter((f) => f.type === "working_presence").at(-1)?.record.verb, "idle");

  const ch2Att = { instanceId: "inst-ag2", containerKind: "channel", containerId: "ch-2", blockId: "m-ch2", verb: "reading", source: "explicit_read", actorName: "antigravity:2" };
  assert.equal(prod.recordAgentAttention(ch2Att), true);
  sH2.sent.length = 0;
  await prod.webSocketClose(sAgent, 1000, "Stopped", true);
  assert.equal(sH2.sent.find((f) => f.type === "working_presence" && f.record.actor.id === "inst-ag2")?.record.blockId, undefined);
  assert.equal(prod.recordAgentAttention(ch2Att), false);

  // HTTP attention routes emit ONLY after permission check (403 -> zero requests).
  assert.equal(parseAgentAttentionDelivery({ containerKind: "channel", containerId: "ch-1", instanceId: "i1", blockId: "b1", verb: "reading", source: "explicit_read" })?.verb, "reading");
  assert.equal(parseAgentAttentionDelivery({ containerKind: "invalid", containerId: "ch-1", instanceId: "i1", blockId: "b1", verb: "reading", source: "explicit_read" }), undefined);
  const calls = [];
  const runtimeNs = recordingRuntimeNamespace(calls, () => Response.json({ ok: true, updated: true }));
  const agentRun = { ownerUserId: "owner-1", agentId: "agent:owner-1:claude", agentName: "claude", runId: "r1", executionKey: "e1", instanceId: "i1", spaceId: "sp-1", channelId: "ch-1", machineId: "m-1", hostId: "h-1", permissions: [] };
  let allow = true;
  const app = new Hono();
  registerBlockRevisionRoutes(app, {
    requireAuth: async () => ({ id: "owner-1", email: "o@e.test", agentRun }),
    mutationActor: async () => ({ principal: { kind: "agent", id: agentRun.agentId }, from: { kind: "agent", label: "claude:1" }, run: agentRun }),
    history: async () => { if (!allow) throw new MessageAuthorityError("forbidden", 403, "Denied"); return { blockId: "msg-77", channelId: "ch-1", homeContainerId: "ch-1", currentVersion: 2, recalledAt: null, revisions: [] }; },
    undo: async () => ({ messageId: "msg-77", entityVersion: 3 }),
  });
  assert.equal((await app.fetch(new Request("https://hub.test/api/channels/ch-1/messages/msg-77/revisions"), { RELAY_RUNTIME: runtimeNs })).status, 200);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(calls.filter((c) => new URL(c.request.url).pathname === RELAY_RUNTIME_AGENT_ATTENTION_PATH).length, 1);
  allow = false; calls.length = 0;
  assert.equal((await app.fetch(new Request("https://hub.test/api/channels/ch-1/messages/msg-77/revisions"), { RELAY_RUNTIME: runtimeNs })).status, 403);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(calls.length, 0);
  assert.equal(typeof RelayRuntimeLive.prototype.fetch, "function");
});

test("host trace paging sanitization, cursor validation, wait bounds, receive-order streams, and work-block inference", () => {
  const binding = { instanceId: "instance:1", ownerUserId: "o1", agentId: "a1", agentName: "claude", channelId: "channel-1", allowedChannelIds: ["channel-1"], runId: "r1", machineId: "m1", hostId: "h1" };
  const ev = (i, extra = {}) => ({
    id: `event:${String(i).padStart(4, "0")}`, type: "event_published", channelId: "channel-1",
    metadata: { eventType: "llm_trace", payload: { delta: `step ${i}`, ...extra } },
    timestamp: `2026-09-25T10:${String(Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}Z`,
  });
  const res = (events, extra = {}) => ({ type: "trace_history_result", requestId: "r1", instanceId: "instance:1", availability: "available", complete: true, events, nextCursor: null, ...extra });

  // Byte-bound cutting at event boundary, resuming next page seamlessly.
  const huge = Array.from({ length: 300 }, (_, i) => ev(i, { output: "x".repeat(4_000) })).reverse();
  const page = sanitizeAgentHostTraceHistory(res(huge), binding, { maxEvents: 500 });
  assert.ok(page.events.length > 0 && page.events.length < huge.length && JSON.stringify(page.events).length <= AGENT_HOST_TRACE_MAX_RESPONSE_BYTES);
  assert.deepEqual([page.complete, page.events[0].id, page.nextCursor], [false, "event:0299", agentHostTraceCursor(page.events.at(-1))]);
  const older = huge.filter((i) => i.timestamp < page.events.at(-1).timestamp);
  assert.equal(sanitizeAgentHostTraceHistory(res(older), binding, { maxEvents: 500, before: page.nextCursor }).events[0].id, older[0].id);

  // Paging passthrough, legacy host_paging_unsupported, cursor drop, equal-instant tie-break, cursor validation & waitMs bounds.
  const newest = sanitizeAgentHostTraceHistory(res([ev(3), ev(2)], { complete: false, nextCursor: agentHostTraceCursor(ev(2)) }), binding, { maxEvents: 2 });
  assert.deepEqual([newest.complete, newest.nextCursor], [false, agentHostTraceCursor(ev(2))]);
  const legacy = res([ev(3), ev(2)]); delete legacy.nextCursor;
  assert.equal(sanitizeAgentHostTraceHistory(legacy, binding, { maxEvents: 500, before: agentHostTraceCursor(ev(2)) }).reason, "host_paging_unsupported");
  assert.deepEqual(sanitizeAgentHostTraceHistory(res([ev(3), ev(2), ev(1)]), binding, { maxEvents: 500, before: agentHostTraceCursor(ev(2)) }).events.map((e) => e.id), ["event:0001"]);
  assert.deepEqual(sanitizeAgentHostTraceHistory(res(["event:c", "event:a", "event:b"].map((id) => ({ ...ev(0), id, timestamp: "2026-09-25T10:00:00Z" }))), binding, { maxEvents: 500, before: "2026-09-25T10:00:00Z|event:d" }).events.map((e) => e.id), ["event:c", "event:b", "event:a"]);
  assert.ok(parseAgentHostTraceCursor("2026-09-25T10:00:00.123Z|event:1"));
  for (const bad of ["event:1", "not-a-time|event:1", "2026-09-25T10:00:00Z|", 7]) assert.equal(parseAgentHostTraceCursor(bad), undefined);
  assert.equal(sanitizeAgentHostTraceHistory(res([ev(1)], { nextCursor: "garbage" }), binding, { maxEvents: 500 }), undefined);

  const since = "2026-09-25T10:00:00Z";
  assert.deepEqual(
    [agentHostTraceWaitMs({ since, waitMs: 5_000 }), agentHostTraceWaitMs({ since, waitMs: 10 * AGENT_HOST_TRACE_MAX_WAIT_MS }), agentHostTraceWaitMs({ waitMs: 5_000 }), agentHostTraceWaitMs({ since, before: agentHostTraceCursor(ev(1)), waitMs: 5_000 }), agentHostTraceWaitMs({ since, waitMs: -1 })],
    [5_000, AGENT_HOST_TRACE_MAX_WAIT_MS, 0, 0, 0],
  );

  // Receive-order reads preserve host positions through clock reversal & reject malformed stream order/mismatched streamId.
  const streamId = "11111111-1111-4111-8111-111111111111";
  const ordered = [3, 2, 1].map((seq) => ({ ...ev(4 - seq), traceOrder: { streamId, sequence: seq } }));
  const rp = sanitizeAgentHostTraceHistory(res(ordered), binding, { maxEvents: 2, receivedOrder: true });
  assert.deepEqual([rp.events.map((i) => i.traceOrder.sequence), rp.nextCursor], [[3, 2], `received:${streamId}:2`]);
  assert.equal(sanitizeAgentHostTraceHistory(res([...ordered].reverse()), binding, { maxEvents: 3, receivedOrder: true }), undefined);
  assert.equal(sanitizeAgentHostTraceHistory(res(ordered), binding, { maxEvents: 3, receivedOrder: true, since: "received:22222222-2222-4222-8222-222222222222:2" }), undefined);

  // selectAgentRunWorkBlockId picks newest non-recalled prose block and skips activities, connector calls, and commands.
  const msgs = [
    { messageId: "m-other", from: { kind: "agent", instanceId: "ch-1:2" }, body: "Other" },
    { messageId: "m-old", from: { kind: "agent", instanceId: "ch-1:1" }, body: "Initial" },
    { messageId: "m-cur", from: { kind: "agent", instanceId: "ch-1:1" }, body: "**iOS 1.0.7** submitted" },
    { messageId: "m-act", messageKind: CHANNEL_ACTIVITY_MESSAGE_KIND, from: { kind: "agent", instanceId: "ch-1:1" }, body: "PR" },
    { messageId: "m-read", from: { kind: "agent", instanceId: "ch-1:1" }, body: "@appstoreconnect:status:app", messageResidual: { appMetadata: { xmatrixConnectorResultVisibility: "public" } } },
    { messageId: "m-write", from: { kind: "agent", instanceId: "ch-1:1" }, body: "@appstoreconnect:submit:app 1.0.7" },
    { messageId: "m-del", from: { kind: "agent", instanceId: "ch-1:1" }, body: "Deleted", recalledAt: SENT_AT },
  ];
  assert.deepEqual([selectAgentRunWorkBlockId(msgs, "ch-1:1"), selectAgentRunWorkBlockId(msgs, "ch-1:2"), selectAgentRunWorkBlockId(msgs, "ch-1:99")], ["m-cur", "m-other", undefined]);
});
