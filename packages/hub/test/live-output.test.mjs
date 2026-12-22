import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isRetriableLiveDeliveryFailure,
  LIVE_DELIVERY_MAX_ATTEMPTS,
  LIVE_DELIVERY_RETRY_DELAYS_MS,
  LiveDeliveryRejectedError,
  publishWithLiveDeliveryRetry,
} from "../src/relay-authority-live-delivery-retry.ts";
import { RelayRuntimeLive } from "../src/relay-runtime.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { HumanRuntimeTransport } from "../src/runtime-transport/human-port.ts";
import {
  INSTANCE_LIVE_BATCH_FRAMES,
  InstanceLiveOutbox,
  RELAY_RUNTIME_CHANNEL_LIVE_WATCH_PATH,
  RELAY_RUNTIME_INSTANCE_LIVE_PATH,
} from "../src/runtime-transport/live-output-delivery.ts";
import {
  ChannelLiveOutput,
  LIVE_WATCHERS_PER_CHANNEL,
  parseLiveOutputFrame,
} from "../src/runtime-transport/live-output-watches.ts";
import { createProductionRelayRuntimeProductPortFactory } from "../src/runtime-transport/production-product-port-factory.ts";
import { createRelayRuntimeProductAdapter } from "../src/runtime-transport/relay-runtime-product-adapter.ts";
import { RUNTIME_COMMITTED_EVENT_URL, runtimeJsonRequest } from "../src/runtime-transport/runtime-principal-delivery.ts";
import {
  extractWaitingAgentTarget,
  resolveAgentWaitingPresence,
} from "../src/runtime-transport/working-presence-waiting.ts";
import {
  createRuntimeCells,
  instanceSocket,
  memoryLiveWatchStorage,
  personSocket,
  silentAuthority,
} from "./support/runtime-cells-harness.mjs";
import { AttachedSocket } from "./support/runtime-transport.mjs";

const WATCH_MS = 60_000;
const ofType = (socket, type) => socket.sent.filter((f) => f.type === type);
const sendCatalogChanged = (target, spaceId, revision = 7) =>
  target.cell.fetch(runtimeJsonRequest(RUNTIME_COMMITTED_EVENT_URL, {
    channelId: "space-channel-catalog", changeSeq: revision, recipientPrincipalIds: ["owner-1"],
    event: { type: "space_channel_catalog_changed", spaceId, revision },
  }));

async function connectAndRehydrateHuman(capabilities) {
  const user = { id: "viewer-1", email: "viewer-1@example.test" };
  const backend = { ...silentAuthority(), authenticate: async (m) => ({ user, connected: { type: "human_connected", requestId: m.requestId, user } }), focusChannel: async () => undefined };
  const awake = new HumanRuntimeTransport(backend);
  const socket = new AttachedSocket();
  awake.accept(socket);
  await awake.handleFrame(socket, JSON.stringify({ type: "human_connect", requestId: "c", token: "t", device: { client: "web", version: "5.0.2", protocolVersion: 2, capabilities } }));
  await awake.handleFrame(socket, JSON.stringify({ type: "user_focus_channel", requestId: "f", channelId: "channel-1" }));
  const woken = new HumanRuntimeTransport(backend);
  assert.equal(woken.rehydrate(socket, awake.hibernationAttachment(socket)), true);
  return { socket, woken };
}

test("cross-cell watch grant, frame relay, access denial, bounds filtering, catalog eviction, and zero-rewrite renewals", async () => {
  const hub = createRuntimeCells();
  const reporting = instanceSocket("owner-1", "instance-1");
  const silent = instanceSocket("owner-1", "instance-2", { capable: false });
  const owner = hub.cell("owner-1", [reporting, silent]);
  const screen = personSocket("viewer-1");
  const viewer = hub.cell("viewer-1", [screen]);

  await viewer.watch(screen);
  await hub.settled();
  assert.deepEqual([hub.reads, hub.cellsAsked(), hub.requests(RELAY_RUNTIME_CHANNEL_LIVE_WATCH_PATH).length], [[["channel-1", "viewer-1", "live-output"]], ["user-owner-1"], 1]);
  assert.deepEqual(ofType(reporting, "live_output_wanted"), [{ type: "live_output_wanted", channelId: "channel-1", forMs: WATCH_MS }]);
  assert.deepEqual(silent.sent, []);

  await owner.write(reporting, { seq: 1, append: "Hel", instanceId: "forged", toolInput: { secret: true } });
  await owner.write(reporting, { seq: 2, append: "lo" });
  await hub.settled();
  const relayed = ofType(screen, "instance_live");
  assert.equal(relayed.length, 2);
  assert.equal(relayed[1].phaseSince, relayed[0].phaseSince);
  assert.deepEqual(relayed.map(({ phaseSince: _, ...r }) => r), [
    { type: "instance_live", channelId: "channel-1", seq: 1, segmentId: "segment-1", state: "writing", append: "Hel", instanceId: "instance-1", actorName: "Agent:1" },
    { type: "instance_live", channelId: "channel-1", seq: 2, segmentId: "segment-1", state: "writing", append: "lo", instanceId: "instance-1", actorName: "Agent:1" },
  ]);
  assert.equal(hub.requests(RELAY_RUNTIME_INSTANCE_LIVE_PATH).length, 1);

  // Unauthorized viewer denied without notifying owner cell.
  const deniedHub = createRuntimeCells({ readers: ["owner-1"] });
  const dRep = instanceSocket("owner-1", "instance-1");
  const dOwn = deniedHub.cell("owner-1", [dRep]);
  const dScreen = personSocket("viewer-1");
  await deniedHub.cell("viewer-1", [dScreen]).watch(dScreen);
  await dOwn.write(dRep, { append: "private" });
  await deniedHub.settled();
  assert.deepEqual([dScreen.sent, deniedHub.cellsAsked(), dRep.sent], [[{ type: "error", requestId: "watch", message: "Channel not found" }], [], []]);

  // Same-cell filtering, malformed frame drops, catalog eviction, cached renewals, and zero attachment rewrites.
  const local = createRuntimeCells();
  const rep = instanceSocket("owner-1", "instance-1");
  const showing = personSocket("owner-1");
  const elsewhere = personSocket("owner-1", { focusedChannelId: "channel-2" });
  const old = personSocket("owner-1", { capable: false });
  let serializes = 0;
  for (const s of [rep, showing]) {
    const orig = s.serializeAttachment.bind(s);
    s.serializeAttachment = (v) => { serializes += 1; orig(v); };
  }
  const oCell = local.cell("owner-1", [rep, showing, elsewhere, old]);
  await oCell.watch(old);
  assert.equal(old.sent[0].type, "error");
  assert.equal(local.reads.length, 0);

  await oCell.watch(showing);
  await oCell.watch(showing);
  assert.equal(local.reads.length, 1, "active same-cell renewals skip PG reads");
  assert.equal(ofType(rep, "live_output_wanted").length, 2);

  await oCell.write(rep, { seq: 3, append: "ok", workMessageId: "w1" });
  await oCell.write(rep, { seq: 4, state: "tool", toolName: "Edit", toolDetail: "a.ts", toolDiff: "-a\n+b", workMessageId: "w1" });
  for (const bad of [
    { seq: 5, state: "thinking", toolDetail: "bad" },
    { seq: 6, state: "thinking", toolDiff: "+bad" },
    { seq: 7, state: "tool", toolName: "Read", toolDetail: "x".repeat(161) },
    { seq: 8, state: "tool", toolName: "Read", toolDetail: "a\nb" },
    { seq: 9, state: "tool", toolName: "Edit", toolDiff: "+".repeat(4_001) },
    { seq: 10, state: "tool", toolName: "Edit", toolDiff: "+a\r\n+b" },
    { seq: 11, channelId: "channel-2", append: "other" },
    { seq: 12, append: "x".repeat(4_001) },
    { seq: 13, state: "dreaming" },
    { seq: 2 ** 53 },
  ]) await oCell.write(rep, bad);
  await oCell.send(rep, "ping", { requestId: "p1" });
  await oCell.send(showing, "ping", { requestId: "p2" });
  assert.deepEqual([ofType(showing, "instance_live").map((f) => f.seq), elsewhere.sent, serializes], [[3, 4], [], 0]);

  assert.equal((await sendCatalogChanged(oCell, "space-2")).status, 200);
  await oCell.write(rep, { seq: 14 });
  assert.equal(ofType(showing, "instance_live").length, 3);
  assert.equal((await sendCatalogChanged(oCell, "space-1")).status, 200);
  await oCell.write(rep, { seq: 15 });
  assert.equal(ofType(showing, "instance_live").length, 3);
  await oCell.watch(showing);
  assert.equal(local.reads.length, 2);
});

test("ChannelLiveOutput watch bounds, outbox backpressure/urgent FIFO, parseLiveOutputFrame, and hibernation persistence", async (t) => {
  // Watch expiry & LIVE_WATCHERS_PER_CHANNEL cap.
  const del = []; const wants = [];
  const live = new ChannelLiveOutput({
    want: (c, ms) => wants.push([c, ms]),
    deliverLocal: (u, fs) => del.push(...fs.filter((f) => f.type === "instance_live").map((f) => [u, f.seq])),
  });
  const src = { instanceId: "i1", channelId: "channel-1" };
  const mkF = (seq) => ({ channelId: "channel-1", seq, segmentId: "s", state: "thinking" });
  assert.equal(live.grant({ channelId: "channel-1", spaceId: "space-1", userId: "v1" }, 1_000), true);
  assert.equal(live.wantedForMs("channel-1", 21_000), WATCH_MS - 20_000);
  live.frame(src, mkF(1), 1_000 + WATCH_MS - 1);
  live.frame(src, mkF(2), 1_000 + WATCH_MS);
  assert.deepEqual([del, live.wantedForMs("channel-1", 1_000 + WATCH_MS)], [[["v1", 1]], 0]);
  for (let i = 0; i < LIVE_WATCHERS_PER_CHANNEL; i += 1) assert.equal(live.grant({ channelId: "channel-1", spaceId: "space-1", userId: `c-${i}` }, 100_000), true);
  assert.deepEqual([live.grant({ channelId: "channel-1", spaceId: "space-1", userId: "extra" }, 100_001), live.grant({ channelId: "channel-1", spaceId: "space-1", userId: "c-0" }, 100_002), live.grant({ channelId: "channel-1", spaceId: "space-1", userId: "extra" }, 100_000 + WATCH_MS)], [false, true, true]);
  assert.deepEqual(wants.at(-1), ["channel-1", WATCH_MS]);

  // InstanceLiveOutbox: in-flight ordering, batch drop cap, and urgent flushImmediate surviving full cursor batch.
  const sent = []; const tasks = [];
  const held = Promise.withResolvers(); const started = Promise.withResolvers();
  const outbox = new InstanceLiveOutbox(async (_u, body) => {
    sent.push(JSON.parse(body).frames);
    if (sent.length === 1) { started.resolve(); await held.promise; }
  }, (fn) => tasks.push(fn), 5_000);
  assert.equal(outbox.flushImmediate("r", ["0"]), true);
  await started.promise;
  const cursors = Array.from({ length: INSTANCE_LIVE_BATCH_FRAMES }, (_, i) => i + 1);
  for (const n of cursors) assert.equal(outbox.add("r", String(n)), true);
  assert.equal(outbox.add("r", "overflow"), false);
  const firstWord = { type: "channel_block_state", body: "首字" };
  assert.equal(outbox.flushImmediate("r", [JSON.stringify(firstWord)]), true);
  for (const n of cursors.slice(1)) outbox.flushImmediate("r", [String(n)]);
  assert.equal(outbox.flushImmediate("r", ["999"]), false);
  held.resolve();
  await Promise.all(tasks);
  assert.deepEqual(sent, [[0], cursors, [firstWord, ...cursors.slice(1)]]);

  // parseLiveOutputFrame: anchor, workingPresence, reply placement mutual exclusion, editMode.
  const fBase = { channelId: "c1", seq: 1, segmentId: "s", state: "thinking" };
  assert.equal(parseLiveOutputFrame({ ...fBase, anchorMessageId: "m-9" })?.anchorMessageId, "m-9");
  assert.equal(parseLiveOutputFrame({ ...fBase, workingPresence: { verb: "speaking", blockId: "m-9" } })?.workingPresence?.verb, "speaking");
  for (const bad of [{ workingPresence: { verb: "BAD VERB" } }, { anchorMessageId: "" }, { anchorMessageId: " bad " }, { replyMessageId: "r", replyAfterMessageId: "a", replyUnderMessageId: "b" }, { editMode: "replace" }, { editMessageId: "m", editMode: "merge" }]) {
    assert.equal(parseLiveOutputFrame({ ...fBase, ...bad }), undefined);
  }
  assert.equal(parseLiveOutputFrame({ ...fBase, state: "writing", editMessageId: "m", editMode: "append", append: "x" })?.editMode, "append");

  // AgentInstanceRuntimeTransport connect notifies live_output_wanted; Human hibernation keeps all 3 capabilities.
  const principal = { ownerUserId: "o1", agentId: "a1", agentName: "A", spaceId: "s1", runId: "r1", executionKey: "e1", channelId: "channel-1", machineId: "m1", hostId: "h1" };
  const agentFrames = [];
  const at = new AgentInstanceRuntimeTransport({
    ...silentAuthority(),
    authenticate: async (m) => ({ principal, run: { runId: "r1", agentId: "a1", instanceId: `i-${m.requestId}`, executionKey: "e1", channelId: "channel-1", machineId: "m1", hostId: "h1", status: "running", instanceStatus: "idle" }, connected: { type: "agent_instance_connected", requestId: m.requestId } }),
  }, undefined, undefined, undefined, undefined, { frame: (s, m) => agentFrames.push([s.run.instanceId, m.seq]), wantedForMs: (c) => (c === "channel-1" ? 42_000 : 0) });
  const conn = async (id, caps) => {
    const s = new AttachedSocket(); at.accept(s);
    await at.handleFrame(s, JSON.stringify({ type: "agent_instance_connect", requestId: id, token: "t", identityId: "a1", name: "A", runtime: { kind: "codex", clientVersion: "0.16.698", protocolVersion: 2, capabilities: caps }, runContext: { runId: "r1", executionKey: "e1", autoJoinChannelId: "channel-1", machineId: "m1" } }));
    return s;
  };
  const sLive = await conn("a", ["live_output_v1"]); const sNo = await conn("b", []);
  assert.deepEqual([ofType(sLive, "live_output_wanted")[0].forMs, ofType(sNo, "live_output_wanted").length, at.wantLiveOutput("channel-1", WATCH_MS)], [42_000, 0, 1]);
  await at.handleFrame(sLive, JSON.stringify({ type: "live_output", channelId: "channel-1", seq: 9, segmentId: "s", state: "idle" }));
  assert.deepEqual(agentFrames, [["i-a", 9]]);

  const { socket: hSock, woken: hWoken } = await connectAndRehydrateHuman(["instance_live_v1", "working_presence_v1", "live_block_draft_v1"]);
  hSock.sent.length = 0;
  assert.equal(hWoken.deliverInstanceLive("viewer-1", [
    { type: "instance_live", instanceId: "i1", channelId: "channel-1", seq: 1, segmentId: "s", state: "tool", toolName: "Read" },
    { type: "working_presence", channelId: "channel-1", record: { actor: { kind: "agent", id: "i1" }, blockId: "m1", verb: "editing", since: 1 } },
    { type: "channel_live_block_draft", channelId: "channel-1", draft: { draftId: "d", mode: "insert", afterBlockId: "m1", body: "hi", caretOffset: 2, active: true, actor: { kind: "user", id: "u2" }, updatedAt: 1, expiresAt: 16_000 } },
    { type: "instance_live", instanceId: "i1", channelId: "channel-2", seq: 2, segmentId: "s", state: "thinking" },
  ]), 3);
  assert.equal(hSock.sent.length, 3);

  // Persisted watches + attention loci + charOffset survive DO hibernation and prune offline instances; inactive DO sync throws do not crash.
  const storage = memoryLiveWatchStorage(); const pending = [];
  const before = new ChannelLiveOutput({ want() {}, deliverLocal() {}, storage, keepAlive: (p) => pending.push(p) });
  before.grant({ channelId: "channel-1", spaceId: "space-1", userId: "v1" }, 10_000, { authAt: 10_000, localOnly: true });
  before.updateAgentAttention({ instanceId: "i-alive", channelId: "channel-1", actorName: "ag:1" }, { blockId: "b2", charOffset: 1200, charEnd: 1200, verb: "editing", source: "explicit_write" }, 11_000);
  // Legacy trigger fallback in tool frame must not snap back from b2 to activeMessageId b1.
  before.frame({ instanceId: "i-alive", channelId: "channel-1", actorName: "ag:1", activeMessageId: "b1" }, { channelId: "channel-1", seq: 1, segmentId: "s", state: "tool", toolName: "Bash", workingPresence: { blockId: "b1", verb: "tool" } }, 11_500);
  before.clearAgent("i-alive", "channel-1", 12_000, { preserveRestingTrace: true });
  before.updateAgentAttention({ instanceId: "i-gone", channelId: "channel-1", actorName: "cx:2" }, { blockId: "b3", verb: "reading", source: "explicit_read" }, 12_500);
  await Promise.all(pending.splice(0));

  const replayed = [];
  const after = new ChannelLiveOutput({ want() {}, deliverLocal: (u, fs) => replayed.push([u, fs]), storage, keepAlive: (p) => pending.push(p) });
  await after.hydrate(25_000, new Set(["i-alive"]));
  assert.ok(after.canRenewLocally("channel-1", "v1", 55_000));
  assert.deepEqual(after.activeWorkingPresence("channel-1", 25_000).map((r) => [r.actor.id, r.blockId, r.charOffset, r.verb]), [["i-alive", "b2", 1200, "idle"]]);

  const warned = t.mock.method(console, "warn", () => {});
  let throwSync = false;
  const doErr = () => new Error("Connection closed: this Durable Object instance is no longer active.");
  const flaky = new ChannelLiveOutput({
    want() {}, deliverLocal() {},
    storage: { async get() { return undefined; }, put() { if (throwSync) throw doErr(); return Promise.resolve(); }, delete() { if (throwSync) throw doErr(); return Promise.resolve(true); } },
    keepAlive(p) { pending.push(p); if (throwSync) throw doErr(); },
  });
  flaky.seedAgentResting({ instanceId: "i1", channelId: "channel-1", actorName: "A:1", blockId: "b1" });
  flaky.grant({ userId: "v1", channelId: "channel-1", spaceId: "space-1" });
  await Promise.all(pending.splice(0));
  throwSync = true;
  assert.doesNotThrow(() => flaky.clearAgentByInstanceId("i1"));
  assert.doesNotThrow(() => flaky.forgetSpace("space-1"));
  await Promise.all(pending.splice(0));
  assert.ok(warned.mock.calls.some((c) => c.arguments[0] === "Live agent attention could not be persisted"));
  assert.ok(warned.mock.calls.some((c) => c.arguments[0] === "Live output watches could not be persisted"));
});

test("working presence snapshots, per-phase since, waiting resolution, live block drafts, focusChannel fast-path, and live delivery retry", async () => {
  // Working presence late-joiner snapshots, human-only TTL, and authoritative per-phase since.
  const del = [];
  const live = new ChannelLiveOutput({ want() {}, deliverLocal: (u, fs) => del.push([u, fs]) });
  live.grant({ channelId: "channel-1", spaceId: "space-1", userId: "v1" }, 1_000);
  live.updateAgentAttention({ instanceId: "i1", channelId: "channel-1", actorName: "ag:2" }, { blockId: "m1", verb: "reading", source: "work_delivery" }, 1_000);
  del.length = 0;
  live.frame({ instanceId: "i1", channelId: "channel-1", actorName: "ag:2" }, { channelId: "channel-1", seq: 1, segmentId: "s", state: "thinking", workingPresence: { blockId: "m1", verb: "thinking", since: 1_000 } }, 10_000);
  live.frame({ instanceId: "i1", channelId: "channel-1", actorName: "ag:2" }, { channelId: "channel-1", seq: 2, segmentId: "s", state: "thinking" }, 11_000);
  live.frame({ instanceId: "i1", channelId: "channel-1", actorName: "ag:2" }, { channelId: "channel-1", seq: 3, segmentId: "s", state: "tool", toolName: "Bash", toolDetail: "test", workingPresence: { blockId: "m1", verb: "tool", object: "Bash · test", since: 10_000 } }, 15_000);
  live.frame({ instanceId: "i1", channelId: "channel-1", actorName: "ag:2" }, { channelId: "channel-1", seq: 4, segmentId: "s", state: "thinking", workingPresence: { blockId: "m1", verb: "thinking", since: 10_000 } }, 45_000);
  const flat = del.flatMap(([, fs]) => fs);
  assert.deepEqual(flat.filter((f) => f.type === "working_presence").map((f) => [f.record.verb, f.record.since]), [["thinking", 10_000], ["tool", 15_000], ["thinking", 45_000]]);
  assert.deepEqual(flat.filter((f) => f.type === "instance_live").map((f) => [f.state, f.phaseSince]), [["thinking", 10_000], ["thinking", 10_000], ["tool", 15_000], ["thinking", 45_000]]);

  live.updateHumanPresence({ userId: "daniel", userName: "Daniel", channelId: "channel-1" }, { blockId: "m10", verb: "reading" }, 2_000);
  del.length = 0;
  live.grant({ channelId: "channel-1", spaceId: "space-1", userId: "late" }, 1_201_000);
  assert.deepEqual(del[0][1].map((f) => f.record.actor.kind), ["agent"], "Human expires at 60s; Agent stays alive");

  // resolveAgentWaitingPresence priority + waiting Agent (busy & idle+background waiting) across live and late-joiners.
  assert.equal(resolveAgentWaitingPresence({ pendingCards: [{ blockId: "c1", userId: "uA", object: "Approve" }], pendingWaits: [{ blockId: "w1", agentId: "i2" }], ciSubscriptions: [{ sourceKind: "workflow_run", sourceRef: "github:run:o/r#9" }] }, "fb").waitingOn.id, "uA");
  assert.equal(resolveAgentWaitingPresence({ pendingWaits: [{ blockId: "w2", agentId: "i2", object: "@claude:7" }] }).waitingOn.kind, "agent");
  assert.equal(resolveAgentWaitingPresence({ ciSubscriptions: [{ sourceKind: "issue", sourceRef: "github:issue:o/r#2402" }] }, "p").waitingOn.kind, "ci");
  assert.deepEqual(extractWaitingAgentTarget({ targets: [{ instanceId: "i9", agentName: "claude", channelInstanceId: "7" }] }), { id: "i9", label: "@claude:7" });

  const wHub = createRuntimeCells({
    owners: ["owner-1"], readers: ["user-A", "user-B", "owner-1"],
    resolveAgentWaiting: async ({ activeMessageId }) => resolveAgentWaitingPresence({ ciSubscriptions: [{ sourceKind: "workflow_run", sourceRef: "github:run:LambdaLabsHQ/xmatrix#5903" }] }, activeMessageId),
  });
  const wRep = instanceSocket("owner-1", "instance-1");
  const wOwn = wHub.cell("owner-1", [wRep]);
  const sA = personSocket("user-A", { workingPresence: true });
  await wHub.cell("user-A", [sA]).watch(sA);
  await wHub.settled();
  await wOwn.send(wRep, "presence_update", { status: "busy", runtimeState: { status: "running", activeMessageId: "block-9" } });
  await wOwn.write(wRep, { seq: 1, editMessageId: "block-9" });
  await wHub.settled();
  sA.sent.length = 0;
  await wOwn.send(wRep, "presence_update", { status: "idle", runtimeState: { status: "idle", waiting: { kind: "background", count: 1, sinceMillis: 60_000 } } });
  await new Promise((r) => setTimeout(r, 25));
  await wHub.settled();
  assert.deepEqual([ofType(sA, "working_presence")[0].record.verb, ofType(sA, "working_presence")[0].record.blockId, ofType(sA, "working_presence")[0].record.waitingOn.kind], ["waiting", "block-9", "ci"]);
  sA.sent.length = 0;
  await wOwn.write(wRep, { seq: 2, state: "idle" });
  await wHub.settled();
  assert.deepEqual([ofType(sA, "working_presence"), ofType(sA, "instance_live").some((f) => f.state === "idle")], [[], true]);
  const sB = personSocket("user-B", { workingPresence: true });
  await wHub.cell("user-B", [sB]).watch(sB);
  await wHub.settled();
  assert.equal(ofType(sB, "working_presence")[0].record.verb, "waiting");
  sA.sent.length = 0;
  await wOwn.send(wRep, "presence_update", { status: "idle", runtimeState: { status: "idle" } });
  await wHub.settled();
  assert.deepEqual([ofType(sA, "working_presence")[0].record.verb, ofType(sA, "working_presence")[0].record.blockId], ["idle", "block-9"]);

  // Live block drafts: cross-cell fanout, actor stamping, read-only refusal, disconnect cleanup, TTL & commit clear, never wakes Agents.
  const dHub = createRuntimeCells({ owners: ["owner-1"], readers: ["owner-1", "viewer-1", "ro-viewer"], readOnlyReaders: ["ro-viewer"] });
  const dAgent = instanceSocket("owner-1", "instance-1");
  const dOwnerS = personSocket("owner-1", { workingPresence: true, liveBlockDraft: true });
  const dOwner = dHub.cell("owner-1", [dAgent, dOwnerS]);
  const dViewS = personSocket("viewer-1", { workingPresence: true, liveBlockDraft: true });
  const dLegS = personSocket("viewer-1", { workingPresence: false, liveBlockDraft: false });
  await dHub.cell("viewer-1", [dViewS, dLegS]).watch(dViewS);
  const roS = personSocket("ro-viewer", { workingPresence: true, liveBlockDraft: true });
  const roCell = dHub.cell("ro-viewer", [roS]);
  await roCell.watch(roS);
  await dHub.settled();
  await dOwner.send(dOwnerS, "user_live_block_draft", { channelId: "channel-1", draft: { draftId: "d1", mode: "edit", blockId: "m99", body: "Live", caretOffset: 4, selectionStart: 1, selectionEnd: 4, active: true, actor: { kind: "user", id: "spoof" } } });
  await roCell.send(roS, "user_live_block_draft", { requestId: "ro-1", channelId: "channel-1", draft: { draftId: "dro", mode: "edit", blockId: "m1", body: "no", caretOffset: 1, active: true } });
  await dHub.settled();
  assert.deepEqual([ofType(dViewS, "channel_live_block_draft")[0].draft.actor.id, ofType(dLegS, "channel_live_block_draft").length, ofType(dAgent, "channel_message_received").length, ofType(roS, "error")[0].requestId], ["owner-1", 0, 0, "ro-1"]);
  await dOwner.cell.productAdapter.webSocketClose(dOwnerS, 1000, "closed", true);
  await dHub.settled();
  assert.ok(ofType(dViewS, "channel_live_block_draft").some((f) => f.draft.active === false));
  assert.ok(ofType(dViewS, "working_presence").some((f) => f.record.actor.id === "owner-1" && f.record.verb === "idle"));

  live.updateHumanLiveBlockDraft({ userId: "e1", userName: "D", channelId: "channel-1" }, { draftId: "dc", mode: "edit", blockId: "m5", body: "x", caretOffset: 1, active: true }, 2_000);
  assert.deepEqual(live.activeHumanEditingBlockIds("channel-1", 2_500), ["m5"]);
  live.clearHumanLiveBlockDraftForCommit("channel-1", "e1", { mode: "edit", blockId: "m5" }, 3_000);
  assert.deepEqual(live.activeHumanEditingBlockIds("channel-1", 3_000), []);
  live.updateHumanLiveBlockDraft({ userId: "e1", channelId: "channel-1" }, { draftId: "dt", mode: "insert", afterBlockId: "m5", body: "x", caretOffset: 1, active: true }, 10_000);
  assert.deepEqual([live.activeLiveBlockDrafts("channel-1", 24_999).length, live.activeLiveBlockDrafts("channel-1", 25_000).length], [1, 0]);

  // focusChannel replays working_presence in 0ms before pending history resolves, and re-focus skips PG readChannel.
  const fRep = instanceSocket("owner-1", "instance-1");
  const fScr = personSocket("owner-1", { focusedChannelId: null, workingPresence: true });
  const gate = Promise.withResolvers();
  let focusReads = 0;
  const fCell = Object.create(RelayRuntimeLive.prototype);
  const fProd = createProductionRelayRuntimeProductPortFactory({}, {
    readChannel: async (c, u) => { focusReads += 1; return c === "channel-1" && u === "owner-1" ? { canWrite: true, openChannelHumanMemberIdsBySpace: {}, channel: { id: c, spaceId: "space-1", name: "c", mode: "open", memberPresence: {} } } : undefined; },
    readHistory: async () => { throw new Error("unused"); },
    analytics: { writeDataPoint() {} },
    runtimeSelf: { cellName: () => "user-owner-1", fetch: () => { throw new Error("unused"); } },
  });
  fCell.productAdapter = createRelayRuntimeProductAdapter({ getWebSockets: () => [fRep, fScr], acceptWebSocket() {} }, {
    ...fProd,
    human: () => ({ ...silentAuthority(), async focusChannel(_s, m) { await gate.promise; return { type: "channel_history", requestId: m.requestId, channelId: m.channelId, messages: [], hasMore: false }; } }),
    agentInstance: silentAuthority,
    machineDaemon: silentAuthority,
  });
  fCell.productAdapter.recordAgentAttention({ instanceId: "instance-1", containerKind: "channel", containerId: "channel-1", blockId: "b42", verb: "editing", source: "explicit_write", actorName: "codex:1" });
  const cold = fCell.productAdapter.webSocketMessage(fScr, JSON.stringify({ type: "user_focus_channel", requestId: "f1", channelId: "channel-1", historyLimit: 10 }));
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual([ofType(fScr, "channel_history").length, ofType(fScr, "working_presence")[0].record.blockId], [0, "b42"]);
  gate.resolve(); await cold;
  const rBefore = focusReads; fScr.sent.length = 0;
  await fCell.productAdapter.webSocketMessage(fScr, JSON.stringify({ type: "user_focus_channel", requestId: "f2", channelId: "channel-1", historyLimit: 10 }));
  assert.deepEqual([focusReads, ofType(fScr, "working_presence")[0].record.blockId], [rBefore, "b42"]);

  // Live delivery retry policy: bounded 3 attempts, overload-only retries, never replays HTTP refusals.
  const OVERLOAD = "Durable Object is overloaded. Requests queued for too long.";
  assert.equal(LIVE_DELIVERY_MAX_ATTEMPTS, 3);
  assert.equal(LIVE_DELIVERY_RETRY_DELAYS_MS.length, 2);
  assert.equal(isRetriableLiveDeliveryFailure(new Error(OVERLOAD)), true);
  assert.equal(isRetriableLiveDeliveryFailure(new LiveDeliveryRejectedError(500, "500")), false);
  assert.equal(isRetriableLiveDeliveryFailure(new Error("Network connection lost")), false);
  const delays = []; let tries = 0;
  assert.equal(await publishWithLiveDeliveryRetry(() => (++tries < 3 ? Promise.reject(new Error(OVERLOAD)) : Promise.resolve("ok")), { sleep: (ms) => { delays.push(ms); return Promise.resolve(); } }), "ok");
  assert.deepEqual([tries, delays], [3, [...LIVE_DELIVERY_RETRY_DELAYS_MS]]);
  let refusalTries = 0;
  await assert.rejects(publishWithLiveDeliveryRetry(() => { refusalTries += 1; return Promise.reject(new LiveDeliveryRejectedError(500, "refused")); }, { sleep: () => Promise.resolve() }), /refused/);
  assert.equal(refusalTries, 1);
});
