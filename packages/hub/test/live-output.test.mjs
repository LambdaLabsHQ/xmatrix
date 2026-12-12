import assert from "node:assert/strict";
import { test } from "node:test";

import { RelayRuntimeLive } from "../src/relay-runtime.ts";
import { createRelayRuntimeProductAdapter } from "../src/runtime-transport/relay-runtime-product-adapter.ts";
import { HumanRuntimeTransport } from "../src/runtime-transport/human-port.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { createProductionRelayRuntimeProductPortFactory } from "../src/runtime-transport/production-product-port-factory.ts";
import { RUNTIME_COMMITTED_EVENT_URL, runtimeJsonRequest } from "../src/runtime-transport/runtime-principal-delivery.ts";
import { ChannelLiveOutput, LIVE_WATCHERS_PER_CHANNEL, parseLiveOutputFrame } from "../src/runtime-transport/live-output-watches.ts";
import {
  extractWaitingAgentTarget,
  resolveAgentWaitingPresence,
} from "../src/runtime-transport/working-presence-waiting.ts";
import {
  INSTANCE_LIVE_BATCH_FRAMES,
  InstanceLiveOutbox,
  RELAY_RUNTIME_CHANNEL_LIVE_WATCH_PATH,
  RELAY_RUNTIME_INSTANCE_LIVE_PATH,
} from "../src/runtime-transport/live-output-delivery.ts";
import { agentInstanceAttachment, AttachedSocket } from "./support/runtime-transport.mjs";
import { recordingRuntimeNamespace } from "./support/runtime-namespace.mjs";

const LIVE = "live_output_v1";
const SHOWS_LIVE = "instance_live_v1";
const SHOWS_WORKING_PRESENCE = "working_presence_v1";
const SHOWS_LIVE_BLOCK_DRAFT = "live_block_draft_v1";
const WATCH_MS = 60_000;

const authority = () => ({
  async authenticate() { throw new Error("unexpected authenticate"); },
  async execute() { throw new Error("unexpected execute"); },
  async disconnected() {} });

/** A person's socket back from hibernation, showing `focusedChannelId`. */
function personSocket(
  userId,
  { focusedChannelId = "channel-1", capable = true, workingPresence = false, liveBlockDraft = false } = {},
) {
  const at = new Date().toISOString();
  return new AttachedSocket({ version: 1, domain: "human", expiresAt: new Date(Date.now() + 60_000).toISOString(),
    session: { user: { id: userId, email: `${userId}@example.test` }, connectedAt: at, lastSeenAt: at, focusedChannelId,
      deviceClient: "web", clientVersion: "5.0.2", clientProtocolVersion: 2,
      ...(capable ? { instanceLive: true } : {}),
      ...(workingPresence ? { workingPresence: true } : {}),
      ...(liveBlockDraft ? { liveBlockDraft: true } : {}) } });
}

/** An Instance socket of `ownerUserId` running in channel-1, back from hibernation. */
function instanceSocket(ownerUserId, instanceId, { capable = true } = {}) {
  return new AttachedSocket(agentInstanceAttachment({ principal: { ownerUserId, runId: `run-${instanceId}` },
    run: { instanceId }, session: capable ? { clientCapabilities: [LIVE] } : {} }));
}

/**
 * Runtime cells over the real product adapter and the production live output
 * port. channel-1 is in space-1, its Instances belong to `owners`, and only the
 * people in `readers` may read it.
 */
function runtime({ owners = ["owner-1"], readers = ["viewer-1", "owner-1"], readOnlyReaders = [], resolveAgentWaiting } = {}) {
  const cells = new Map();
  const calls = [];
  const reads = [];
  const background = [];
  const env = { RELAY_RUNTIME: recordingRuntimeNamespace(calls,
    (name, request) => cells.get(name)?.fetch(request) ?? Response.json({ granted: false })) };
  return {
    reads,
    /** The cell of `ownerUserId`, holding `sockets`. */
    cell(ownerUserId, sockets) {
      const cell = Object.create(RelayRuntimeLive.prototype);
      const production = createProductionRelayRuntimeProductPortFactory(env, {
        readChannel: async (channelId, userId, purpose) => {
          reads.push([channelId, userId, purpose]);
          if (channelId !== "channel-1" || !readers.includes(userId)) return undefined;
          return {
            canWrite: !readOnlyReaders.includes(userId),
            openChannelHumanMemberIdsBySpace: {},
            channel: { id: channelId, spaceId: "space-1", name: "c", mode: "open",
            memberPresence: Object.fromEntries(owners.map((owner) => [`agent-of-${owner}`, { kind: "agent", label: "Agent",
              registration: { ownerUserId: owner, machineId: "machine-1", harness: "codex" },
              instances: [{ id: `instance-of-${owner}`, channelId, status: "idle" }] }])) } };
        },
        readHistory: async () => { throw new Error("unexpected history"); },
        readViewers: async (channelId) => (channelId === "channel-1" ? readers : []),
        analytics: { writeDataPoint() {} },
        scheduleBackground: (task) => background.push(task),
        runtimeSelf: { cellName: () => `user-${ownerUserId}`, fetch: () => { throw new Error("unexpected self request"); } },
        ...(resolveAgentWaiting ? { resolveAgentWaiting } : {}),
      });
      cell.productAdapter = createRelayRuntimeProductAdapter({ getWebSockets: () => sockets, acceptWebSocket() {} }, {
        ...production,
        human: () => authority(),
        agentInstance: () => ({
          ...authority(),
          async execute(_session, message) {
            return message.type === "presence_update" ? { frames: [] } : { frames: [] };
          },
        }),
        machineDaemon: () => authority(),
      });
      cells.set(`user-${ownerUserId}`, cell);
      return {
        cell,
        send: (socket, type, fields) => cell.productAdapter.webSocketMessage(socket, JSON.stringify({ type, ...fields })),
        watch(socket, channelId = "channel-1") { return this.send(socket, "user_watch_channel_live", { requestId: "watch", channelId }); },
        write(socket, fields) {
          return this.send(socket, "live_output", { channelId: "channel-1", seq: 1, segmentId: "segment-1", state: "writing", ...fields });
        },
      };
    },
    /** Waits for everything a cell left to its background, batches in flight included. */
    async settled() { while (background.length) await background.shift(); },
    requests: (path) => calls.filter((call) => new URL(call.request.url).pathname === path),
    cellsAsked: () => calls.map((call) => call.cell),
  };
}

const of = (socket, type) => socket.sent.filter((frame) => frame.type === type);

const sendCatalogChanged = (target, spaceId, revision = 7) => target.cell.fetch(runtimeJsonRequest(RUNTIME_COMMITTED_EVENT_URL, {
  channelId: "space-channel-catalog", changeSeq: revision, recipientPrincipalIds: ["owner-1"],
  event: { type: "space_channel_catalog_changed", spaceId, revision },
}));

function ownerCell() {
  const hub = runtime();
  const reporting = instanceSocket("owner-1", "instance-1");
  const showing = personSocket("owner-1");
  return { hub, reporting, showing, owner: hub.cell("owner-1", [reporting, showing]) };
}

test("a watch granted in the watcher's cell reaches the owner's cell, and the Instance's frames come back as its own", async () => {
  const hub = runtime();
  const reporting = instanceSocket("owner-1", "instance-1");
  const silent = instanceSocket("owner-1", "instance-2", { capable: false });
  const owner = hub.cell("owner-1", [reporting, silent]);
  const screen = personSocket("viewer-1");
  const viewer = hub.cell("viewer-1", [screen]);

  await viewer.watch(screen);
  await hub.settled();
  assert.deepEqual(hub.reads, [["channel-1", "viewer-1", "live-output"]], "the watcher's cell read the Channel as the watcher, once");
  assert.deepEqual(hub.cellsAsked(), ["user-owner-1"], "only the cell holding the Channel's Instances is told");
  assert.equal(hub.requests(RELAY_RUNTIME_CHANNEL_LIVE_WATCH_PATH).length, 1);
  assert.deepEqual(screen.sent, [], "a granted watch is answered by the frames, not by a frame of its own");
  assert.deepEqual(of(reporting, "live_output_wanted"), [{ type: "live_output_wanted", channelId: "channel-1", forMs: WATCH_MS }]);
  assert.deepEqual(silent.sent, [], "a runtime that did not declare live output is told nothing");

  await owner.write(reporting, { seq: 1, append: "Hel", instanceId: "instance-forged", toolInput: { secret: true } });
  await owner.write(reporting, { seq: 2, append: "lo" });
  await hub.settled();
  const relayedLive = of(screen, "instance_live");
  assert.equal(relayedLive.length, 2);
  assert.equal(typeof relayedLive[0].phaseSince, "number");
  assert.equal(relayedLive[1].phaseSince, relayedLive[0].phaseSince, "same writing phase preserves Hub-stamped phaseSince");
  assert.deepEqual(relayedLive.map(({ phaseSince: _phaseSince, ...rest }) => rest), [
    { type: "instance_live", channelId: "channel-1", seq: 1, segmentId: "segment-1", state: "writing", append: "Hel", instanceId: "instance-1", actorName: "Agent:1" },
    { type: "instance_live", channelId: "channel-1", seq: 2, segmentId: "segment-1", state: "writing", append: "lo", instanceId: "instance-1", actorName: "Agent:1" },
  ], "the Instance is the session's, and a field the protocol does not name goes no further");
  assert.equal(hub.requests(RELAY_RUNTIME_INSTANCE_LIVE_PATH).length, 1, "frames of one moment travel in one request");
  assert.equal(hub.reads.length, 1, "a frame reads nothing");
});

test("a person who may not read the Channel is refused and granted nothing", async () => {
  const hub = runtime({ readers: ["owner-1"] });
  const reporting = instanceSocket("owner-1", "instance-1");
  const owner = hub.cell("owner-1", [reporting]);
  const screen = personSocket("viewer-1");
  const viewer = hub.cell("viewer-1", [screen]);

  await viewer.watch(screen);
  await owner.write(reporting, { append: "private" });
  await hub.settled();
  assert.deepEqual(screen.sent, [{ type: "error", requestId: "watch", message: "Channel not found" }]);
  assert.deepEqual(hub.cellsAsked(), [], "no cell is told of a watch that was not granted");
  assert.deepEqual(reporting.sent, []);
});

test("frames reach only a socket that reads them and shows their Channel", async () => {
  const hub = runtime();
  const reporting = instanceSocket("owner-1", "instance-1");
  const showing = personSocket("owner-1");
  const elsewhere = personSocket("owner-1", { focusedChannelId: "channel-2" });
  const old = personSocket("owner-1", { capable: false });
  const owner = hub.cell("owner-1", [reporting, showing, elsewhere, old]);

  await owner.write(reporting, { append: "unwatched" });
  assert.deepEqual([showing.sent, elsewhere.sent, old.sent], [[], [], []], "without a watch a frame reaches no one");

  await owner.watch(old);
  assert.deepEqual(old.sent, [{ type: "error", requestId: "watch", message: "Live output is not available on this connection" }]);
  assert.deepEqual(hub.reads, [], "a socket that cannot show frames costs no read");
  await owner.write(reporting, { append: "still unwatched" });
  assert.deepEqual(showing.sent, []);

  await owner.watch(showing);
  await owner.write(reporting, { seq: 3, append: "watched", workMessageId: "work-1" });
  await owner.write(reporting, {
    seq: 4, state: "tool", toolName: "Edit", toolDetail: "packages/hub/src/index.ts",
    toolDiff: "@@ -1 +1 @@\n-old\n+new", workMessageId: "work-1",
  });
  await owner.write(reporting, { seq: 5, state: "thinking", toolDetail: "must not appear outside tool state" });
  await owner.write(reporting, { seq: 6, state: "thinking", toolDiff: "+must not appear outside tool state" });
  await owner.write(reporting, { seq: 7, state: "tool", toolName: "Read", toolDetail: "x".repeat(161) });
  await owner.write(reporting, { seq: 8, state: "tool", toolName: "Read", toolDetail: "line1\nline2" });
  await owner.write(reporting, { seq: 9, state: "tool", toolName: "Edit", toolDiff: "+".repeat(4_001) });
  await owner.write(reporting, { seq: 10, state: "tool", toolName: "Edit", toolDiff: "+a\r\n+b" });
  await owner.write(reporting, { seq: 11, channelId: "channel-2", append: "another Channel" });
  await owner.write(reporting, { seq: 12, append: "x".repeat(4_001) });
  await owner.write(reporting, { seq: 13, state: "dreaming" });
  await owner.write(reporting, { seq: 2 ** 53 });
  await hub.settled();
  assert.deepEqual(of(showing, "instance_live").map((frame) => [frame.seq, frame.toolDetail, frame.toolDiff, frame.workMessageId]), [
    [3, undefined, undefined, "work-1"],
    [4, "packages/hub/src/index.ts", "@@ -1 +1 @@\n-old\n+new", "work-1"],
  ], "a frame for another Channel than the Run's, and a frame past the protocol's bounds, are dropped");
  assert.deepEqual([elsewhere.sent, of(old, "instance_live")], [[], []]);
  assert.deepEqual(hub.cellsAsked(), [], "a person's own Instances are served in their own cell, with no request");
});

test("a catalog change in the Channel's Space ends its watches at once", async () => {
  const { hub, reporting, showing, owner } = ownerCell();

  await owner.watch(showing);
  assert.equal((await sendCatalogChanged(owner, "space-2")).status, 200);
  await owner.write(reporting, { seq: 1 });
  assert.equal(of(showing, "instance_live").length, 1, "another Space's change ends nothing here");

  assert.equal((await sendCatalogChanged(owner, "space-1")).status, 200);
  await owner.write(reporting, { seq: 2 });
  assert.equal(of(showing, "instance_live").length, 1, "who may read the Channel may have changed: the frame reaches no one");

  await owner.watch(showing);
  await owner.write(reporting, { seq: 3 });
  assert.deepEqual(of(showing, "instance_live").map((frame) => frame.seq), [1, 3], "asking again reads again and grants again");
  assert.equal(hub.reads.length, 2);
});

test("a watch ends by itself, and a Channel holds a bounded number of them", () => {
  const delivered = [];
  const wants = [];
  const live = new ChannelLiveOutput({
    want: (channelId, forMs) => wants.push([channelId, forMs]),
    deliverLocal: (userId, frames) =>
      delivered.push(...frames.filter((frame) => frame.type === "instance_live").map((frame) => [userId, frame.seq])),
  });
  const source = { instanceId: "instance-1", channelId: "channel-1" };
  const frame = (seq) => ({ channelId: "channel-1", seq, segmentId: "segment-1", state: "thinking" });
  const watch = (userId) => ({ channelId: "channel-1", spaceId: "space-1", userId });

  assert.equal(live.grant(watch("viewer-1"), 1_000), true);
  assert.equal(live.wantedForMs("channel-1", 21_000), WATCH_MS - 20_000, "an Instance that joins later is told what is left");
  live.frame(source, frame(1), 1_000 + WATCH_MS - 1);
  live.frame(source, frame(2), 1_000 + WATCH_MS);
  assert.deepEqual(delivered, [["viewer-1", 1]], "a frame after the watch ended reaches no one");
  assert.equal(live.wantedForMs("channel-1", 1_000 + WATCH_MS), 0);

  for (let index = 0; index < LIVE_WATCHERS_PER_CHANNEL; index += 1) assert.equal(live.grant(watch(`crowd-${index}`), 100_000), true);
  assert.equal(live.grant(watch("one-more"), 100_001), false, "a watch past the bound is not held");
  assert.equal(live.grant(watch("crowd-0"), 100_002), true, "a held watch is still renewed");
  assert.equal(live.grant(watch("one-more"), 100_000 + WATCH_MS), true, "an ended watch leaves its place");
  assert.deepEqual(wants.at(-1), ["channel-1", WATCH_MS]);
});

test("a person's frames cross cells in order, one request at a time, and a full batch drops what follows", async () => {
  const bodies = [];
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  const tasks = [];
  const outbox = new InstanceLiveOutbox(async (userId, body) => {
    bodies.push(JSON.parse(body).frames);
    if (bodies.length === 1) await held;
  }, (task) => tasks.push(task), 1);
  assert.equal(outbox.add("viewer-1", "1"), true);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(bodies, [[1]], "the first batch is in flight");

  const taken = [];
  for (let seq = 2; seq <= INSTANCE_LIVE_BATCH_FRAMES + 3; seq += 1) taken.push(outbox.add("viewer-1", String(seq)));
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(bodies.length, 1, "the next batch waits for the request in flight");
  assert.deepEqual(taken.filter((accepted) => !accepted).length, 2, "frames past a full batch are dropped, never queued without bound");
  release();
  await Promise.all(tasks);
  assert.deepEqual(bodies[1], Array.from({ length: INSTANCE_LIVE_BATCH_FRAMES }, (_, index) => index + 2));
});

test("an Instance that connects to a watched Channel is told so, if its runtime reports live output", async () => {
  const principal = { ownerUserId: "owner-1", agentId: "agent-1", agentName: "Agent", spaceId: "space-1", runId: "run-1",
    executionKey: "execution-1", channelId: "channel-1", machineId: "machine-1", hostId: "host-1" };
  const frames = [];
  const transport = new AgentInstanceRuntimeTransport({
    ...authority(),
    authenticate: async (message) => ({ principal,
      run: { runId: "run-1", agentId: "agent-1", instanceId: `instance-${message.requestId}`, executionKey: "execution-1",
        channelId: "channel-1", machineId: "machine-1", hostId: "host-1", status: "running", instanceStatus: "idle" },
      connected: { type: "agent_instance_connected", requestId: message.requestId } }),
  }, undefined, undefined, undefined, undefined, {
    frame: (session, message) => frames.push([session.run.instanceId, message.seq]),
    wantedForMs: (channelId) => channelId === "channel-1" ? 42_000 : 0,
  });
  const connect = async (requestId, capabilities) => {
    const socket = new AttachedSocket();
    transport.accept(socket);
    await transport.handleFrame(socket, JSON.stringify({ type: "agent_instance_connect", requestId, token: "test-token",
      identityId: "agent-1", name: "Agent", runtime: { kind: "codex", clientVersion: "0.16.698", protocolVersion: 2, capabilities },
      runContext: { runId: "run-1", executionKey: "execution-1", autoJoinChannelId: "channel-1", machineId: "machine-1" } }));
    return socket;
  };
  const reporting = await connect("a", [LIVE]);
  const silent = await connect("b", []);
  assert.deepEqual(of(reporting, "live_output_wanted"), [{ type: "live_output_wanted", channelId: "channel-1", forMs: 42_000 }]);
  assert.deepEqual(of(silent, "live_output_wanted"), []);
  assert.equal(transport.wantLiveOutput("channel-1", WATCH_MS), 1);
  assert.equal(transport.wantLiveOutput("channel-2", WATCH_MS), 0);

  await transport.handleFrame(reporting, JSON.stringify({ type: "live_output", channelId: "channel-1", seq: 9, segmentId: "s", state: "idle" }));
  assert.deepEqual(frames, [["instance-a", 9]], "a frame is handed over with its authenticated session");
});

async function connectAndRehydrateHuman(capabilities) {
  const user = { id: "viewer-1", email: "viewer-1@example.test" };
  const backend = { ...authority(),
    authenticate: async (message) => ({ user, connected: { type: "human_connected", requestId: message.requestId, user } }),
    focusChannel: async () => undefined };
  const awake = new HumanRuntimeTransport(backend);
  const socket = new AttachedSocket();
  awake.accept(socket);
  await awake.handleFrame(socket, JSON.stringify({ type: "human_connect", requestId: "connect", token: "test-token",
    device: { client: "web", version: "5.0.2", protocolVersion: 2, capabilities } }));
  await awake.handleFrame(socket, JSON.stringify({ type: "user_focus_channel", requestId: "focus", channelId: "channel-1" }));
  const woken = new HumanRuntimeTransport(backend);
  assert.equal(woken.rehydrate(socket, awake.hibernationAttachment(socket)), true);
  return { socket, woken };
}

test("a client that declares it shows live output keeps reading it across hibernation", async () => {
  const { socket, woken } = await connectAndRehydrateHuman([SHOWS_LIVE]);
  const frame = { type: "instance_live", instanceId: "instance-1", channelId: "channel-1", seq: 1, segmentId: "s",
    state: "tool", toolName: "Read", anchorMessageId: "block-42" };
  assert.equal(woken.deliverInstanceLive("viewer-1", [frame, { ...frame, channelId: "channel-2" }]), 1);
  assert.deepEqual(of(socket, "instance_live"), [frame]);
});

test("live_output and user_watch_channel_live frames do not rewrite WebSocket hibernation attachments", async () => {
  const hub = runtime();
  const reporting = instanceSocket("owner-1", "instance-1");
  const showing = personSocket("owner-1");
  let instanceSerializations = 0;
  let humanSerializations = 0;
  const origInst = reporting.serializeAttachment.bind(reporting);
  reporting.serializeAttachment = (v) => { instanceSerializations += 1; origInst(v); };
  const origHuman = showing.serializeAttachment.bind(showing);
  showing.serializeAttachment = (v) => { humanSerializations += 1; origHuman(v); };
  const owner = hub.cell("owner-1", [reporting, showing]);

  await owner.watch(showing);
  await owner.write(reporting, { seq: 1, append: "a" });
  await owner.write(reporting, { seq: 2, append: "b" });
  await owner.send(reporting, "ping", { requestId: "p1" });
  await owner.send(showing, "ping", { requestId: "p2" });
  assert.equal(instanceSerializations, 0, "live_output and ping must not rewrite hibernation attachments");
  assert.equal(humanSerializations, 0, "user_watch_channel_live and ping must not rewrite hibernation attachments");
  assert.equal(of(showing, "instance_live").length, 2);
});

test("same-cell watch renewals reuse active authorization without re-reading PostgreSQL until catalog changes", async () => {
  const { hub, reporting, showing, owner } = ownerCell();

  await owner.watch(showing);
  assert.equal(hub.reads.length, 1);
  await owner.watch(showing);
  await owner.watch(showing);
  assert.equal(hub.reads.length, 1, "active same-cell renewals skip redundant PostgreSQL reads");
  assert.equal(of(reporting, "live_output_wanted").length, 3, "each renewal still extends the Instance's watch window");

  assert.equal((await sendCatalogChanged(owner, "space-1", 9)).status, 200);

  await owner.watch(showing);
  assert.equal(hub.reads.length, 2, "Space catalog change forces fresh authorization on next watch");
});

function memoryLiveWatchStorage() {
  const store = new Map();
  return {
    async get(key) { return store.get(key); },
    async put(key, value) { store.set(key, structuredClone(value)); },
    async delete(key) { return store.delete(key); },
  };
}

test("persisted live watches survive Durable Object hibernation without dropping frames", async () => {
  const storage = memoryLiveWatchStorage();
  const pending = [];
  const deliveredBefore = [];
  const deliveredAfter = [];
  const before = new ChannelLiveOutput({
    want() {},
    deliverLocal: (userId, frames) => deliveredBefore.push(...frames.map((f) => [userId, f.seq])),
    storage,
    keepAlive: (task) => pending.push(task),
  });
  const now = 10_000;
  assert.equal(before.grant({ channelId: "channel-1", spaceId: "space-1", userId: "viewer-1" }, now, { authAt: now, localOnly: true }), true);
  await Promise.all(pending.splice(0));

  // Simulate DO hibernation: brand-new ChannelLiveOutput hydrates from storage.
  const after = new ChannelLiveOutput({
    want() {},
    deliverLocal: (userId, frames) =>
      deliveredAfter.push(...frames.filter((f) => f.type === "instance_live").map((f) => [userId, f.seq])),
    storage,
    keepAlive: (task) => pending.push(task),
  });
  await after.hydrate(now + 15_000);
  after.frame({ instanceId: "instance-1", channelId: "channel-1" },
    { channelId: "channel-1", seq: 1, segmentId: "seg-1", state: "thinking" }, now + 15_000);
  assert.deepEqual(deliveredAfter, [["viewer-1", 1]], "frames after hibernation still reach active watchers");
  assert.ok(after.canRenewLocally("channel-1", "viewer-1", now + 45_000), "local auth metadata survives hibernation");

  // Once expired, hydration drops the watch.
  const expired = new ChannelLiveOutput({ want() {}, deliverLocal() {}, storage });
  await expired.hydrate(now + WATCH_MS + 1);
  assert.equal(expired.wantedForMs("channel-1", now + WATCH_MS + 1), 0);
});

test("parseLiveOutputFrame accepts a bounded anchorMessageId and workingPresence, rejecting malformed ones", () => {
  const base = { channelId: "channel-1", seq: 1, segmentId: "s-1", state: "thinking" };
  const workingPresence = {
    blockId: "msg-99",
    verb: "waiting",
    object: "CI",
    waitingOn: { kind: "ci", id: "run-7" },
    since: 12_345,
  };
  assert.deepEqual(parseLiveOutputFrame({ ...base, anchorMessageId: "msg-99" }), { ...base, anchorMessageId: "msg-99" });
  assert.deepEqual(parseLiveOutputFrame({ ...base, workingPresence }), { ...base, workingPresence });
  // Forward-compatible unknown verb is preserved without dropping the frame.
  assert.equal(
    parseLiveOutputFrame({ ...base, workingPresence: { verb: "speaking", blockId: "msg-99" } })?.workingPresence?.verb,
    "speaking",
  );
  assert.equal(parseLiveOutputFrame({ ...base, workingPresence: { verb: "BAD VERB" } }), undefined);
  assert.equal(parseLiveOutputFrame({ ...base, anchorMessageId: "" }), undefined);
  assert.equal(parseLiveOutputFrame({ ...base, anchorMessageId: 42 }), undefined);
  assert.equal(parseLiveOutputFrame({ ...base, anchorMessageId: " bad " }), undefined);
});

test("parseLiveOutputFrame validates explicit stream placement and in-place edit fields", () => {
  const base = { channelId: "channel-1", seq: 1, segmentId: "seg-1", state: "writing", replyMessageId: "r-1" };
  assert.deepEqual(
    parseLiveOutputFrame({ ...base, replyAfterMessageId: "m-1" }),
    { ...base, replyAfterMessageId: "m-1" },
  );
  assert.deepEqual(
    parseLiveOutputFrame({ ...base, replyUnderMessageId: "m-1" }),
    { ...base, replyUnderMessageId: "m-1" },
  );
  // Mutual exclusivity of replyAfterMessageId and replyUnderMessageId.
  assert.equal(parseLiveOutputFrame({ ...base, replyAfterMessageId: "m-1", replyUnderMessageId: "m-2" }), undefined);

  const editBase = { channelId: "channel-1", seq: 2, segmentId: "seg-2", state: "writing", append: "hello" };
  assert.deepEqual(
    parseLiveOutputFrame({ ...editBase, editMessageId: "m-9", editMode: "replace" }),
    { ...editBase, editMessageId: "m-9", editMode: "replace" },
  );
  assert.deepEqual(
    parseLiveOutputFrame({ ...editBase, editMessageId: "m-9", editMode: "append" }),
    { ...editBase, editMessageId: "m-9", editMode: "append" },
  );
  // editMode without editMessageId or invalid editMode is rejected.
  assert.equal(parseLiveOutputFrame({ ...editBase, editMode: "replace" }), undefined);
  assert.equal(parseLiveOutputFrame({ ...editBase, editMessageId: "m-9", editMode: "merge" }), undefined);
});

function createLocalLiveOutput() {
  const delivered = [];
  const live = new ChannelLiveOutput({
    want: () => {},
    deliverLocal: (userId, frames) => delivered.push([userId, frames]),
  });
  return { delivered, live };
}

test("ChannelLiveOutput replays active working-presence snapshot to late joiners and applies TTL only to humans", () => {
  const { delivered, live } = createLocalLiveOutput();
  const watch = (userId) => ({ channelId: "channel-1", spaceId: "space-1", userId });

  // Agent starts working at t=1_000 and switches tools at t=5_000 (phase clock resets to 5_000).
  live.frame({ instanceId: "inst-1", channelId: "channel-1", actorName: "claude:7" }, {
    channelId: "channel-1", seq: 1, segmentId: "seg-1", state: "tool", toolName: "Read", toolDetail: "foo.ts", workMessageId: "work-1",
  }, 1_000);
  live.frame({ instanceId: "inst-1", channelId: "channel-1", actorName: "claude:7" }, {
    channelId: "channel-1", seq: 2, segmentId: "seg-1", state: "tool", toolName: "Bash", toolDetail: "pnpm test", workMessageId: "work-1",
  }, 5_000);

  // Human publishes presence at t=2_000 (60s TTL expires at t=62_000).
  live.updateHumanPresence({ userId: "daniel", userName: "Daniel", channelId: "channel-1" }, {
    blockId: "msg-10", verb: "reading",
  }, 2_000);

  const expectedAgentFrame = {
    type: "working_presence",
    channelId: "channel-1",
    record: {
      actor: { kind: "agent", id: "inst-1", name: "claude:7" },
      blockId: "work-1",
      verb: "tool",
      object: "Bash · pnpm test",
      since: 5_000,
    },
  };

  // Late-joiner 1 opens channel at t=30_000: receives BOTH Agent (since 1_000) and Human (since 2_000).
  live.grant(watch("viewer-early"), 30_000);
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0][0], "viewer-early");
  assert.deepEqual(delivered[0][1], [
    expectedAgentFrame,
    {
      type: "working_presence",
      channelId: "channel-1",
      record: {
        actor: { kind: "user", id: "daniel", name: "Daniel" },
        blockId: "msg-10",
        verb: "reading",
        since: 2_000,
      },
    },
  ]);

  // Late-joiner 2 opens channel 20 minutes later (t=1_201_000): Human expired, Agent STILL alive!
  delivered.length = 0;
  live.grant(watch("viewer-late"), 1_201_000);
  assert.equal(delivered.length, 1);
  assert.deepEqual(delivered[0][1], [expectedAgentFrame]);

  // Agent stops/disconnects: cleared and idle frame broadcast to current watcher.
  delivered.length = 0;
  live.clearAgent("inst-1", "channel-1", 1_202_000);
  assert.deepEqual(delivered, [[
    "viewer-late",
    [{
      type: "working_presence",
      channelId: "channel-1",
      record: { actor: { kind: "agent", id: "inst-1", name: "claude:7" }, verb: "idle", since: 1_202_000 },
    }],
  ]]);
  assert.deepEqual(live.activeWorkingPresence("channel-1", 1_202_000), []);
});

test("ChannelLiveOutput stamps authoritative per-phase since on both working_presence and instance_live, ignoring legacy stretch since", () => {
  const { delivered, live } = createLocalLiveOutput();
  live.grant({ channelId: "channel-1", spaceId: "space-1", userId: "viewer-1" }, 1_000);
  // Message delivery starts a `reading` cursor at t=1_000 (simulating startup/queue time).
  live.updateAgentAttention(
    { instanceId: "inst-1", channelId: "channel-1", actorName: "antigravity:2" },
    { blockId: "msg-1", verb: "reading", source: "work_delivery" },
    1_000,
  );
  delivered.length = 0;

  // Legacy CLI enters Thinking at t=10_000 carrying an old workingPresence.since=1_000 (startup/stretch).
  live.frame({ instanceId: "inst-1", channelId: "channel-1", actorName: "antigravity:2" }, {
    channelId: "channel-1", seq: 1, segmentId: "seg-1", state: "thinking",
    workingPresence: { blockId: "msg-1", verb: "thinking", since: 1_000 },
  }, 10_000);
  // Same-phase tool runs starting at t=15_000, then returns to Thinking at t=45_000
  // while still carrying legacy workingPresence.since=10_000.
  live.frame({ instanceId: "inst-1", channelId: "channel-1", actorName: "antigravity:2" }, {
    channelId: "channel-1", seq: 2, segmentId: "seg-1", state: "tool", toolName: "Bash", toolDetail: "cargo test",
    workingPresence: { blockId: "msg-1", verb: "tool", object: "Bash · cargo test", since: 10_000 },
  }, 15_000);
  live.frame({ instanceId: "inst-1", channelId: "channel-1", actorName: "antigravity:2" }, {
    channelId: "channel-1", seq: 3, segmentId: "seg-1", state: "thinking",
    workingPresence: { blockId: "msg-1", verb: "thinking", since: 10_000 },
  }, 45_000);

  const flat = delivered.flatMap(([, frames]) => frames);
  const presenceFrames = flat.filter((f) => f.type === "working_presence");
  const liveFrames = flat.filter((f) => f.type === "instance_live");
  assert.deepEqual(
    presenceFrames.map((f) => [f.record.verb, f.record.since]),
    [["thinking", 10_000], ["tool", 15_000], ["thinking", 45_000]],
  );
  assert.deepEqual(
    liveFrames.map((f) => [f.state, f.phaseSince]),
    [["thinking", 10_000], ["tool", 15_000], ["thinking", 45_000]],
  );
});

test("late-joining cross-cell watcher receives active Agent working_presence snapshot, and human updates bind authenticated actor", async () => {
  const hub = runtime({ owners: ["owner-1"], readers: ["viewer-1", "owner-1"] });
  const reporting = instanceSocket("owner-1", "instance-1");
  const ownerScreen = personSocket("owner-1", { workingPresence: true });
  const owner = hub.cell("owner-1", [reporting, ownerScreen]);

  // Agent works before viewer-1 opens the channel.
  await owner.write(reporting, {
    seq: 1,
    state: "writing",
    anchorMessageId: "old-block-7",
    phaseSince: 10_000,
    workingPresence: { blockId: "old-block-7", verb: "editing", since: 10_000 },
  });

  // Late-joining viewer-1 in another cell opens the channel with working_presence_v1 capability.
  const viewerScreen = personSocket("viewer-1", { workingPresence: true });
  const viewerLegacy = personSocket("viewer-1", { workingPresence: false });
  const viewer = hub.cell("viewer-1", [viewerScreen, viewerLegacy]);
  await viewer.watch(viewerScreen);
  await hub.settled();

  assert.deepEqual(of(viewerScreen, "working_presence"), [
    {
      type: "working_presence",
      channelId: "channel-1",
      record: {
        actor: { kind: "agent", id: "instance-1", name: "Agent:1" },
        blockId: "old-block-7",
        verb: "editing",
        since: 10_000,
      },
    },
  ], "late-joining viewer gets the active working_presence snapshot from the Agent's cell");
  assert.deepEqual(of(viewerLegacy, "working_presence"), [], "sockets without working_presence_v1 receive no working_presence frames");

  // Human sends user_working_presence with a spoofed actor field; Hub ignores spoofed actor and stamps owner-1.
  await owner.watch(ownerScreen);
  await owner.send(ownerScreen, "user_working_presence", {
    channelId: "channel-1",
    presence: { blockId: "old-block-7", verb: "reading", actor: { kind: "user", id: "spoofed" } },
  });
  await hub.settled();
  const ownerPresenceFrames = of(ownerScreen, "working_presence").filter((f) => f.record.actor.kind === "user");
  assert.equal(ownerPresenceFrames.length, 1);
  assert.equal(ownerPresenceFrames[0].record.actor.id, "owner-1");
  assert.equal(ownerPresenceFrames[0].record.blockId, "old-block-7");
  assert.equal(ownerPresenceFrames[0].record.verb, "reading");
});

test("working_presence_v1 capability survives human socket hibernation", async () => {
  const { socket, woken } = await connectAndRehydrateHuman([SHOWS_LIVE, SHOWS_WORKING_PRESENCE]);
  const frame = {
    type: "working_presence",
    channelId: "channel-1",
    record: { actor: { kind: "agent", id: "inst-1" }, blockId: "msg-1", verb: "editing", since: 123 },
  };
  assert.equal(woken.deliverInstanceLive("viewer-1", [frame]), 1);
  assert.deepEqual(of(socket, "working_presence"), [frame]);
});

test("resolveAgentWaitingPresence prioritizes user card > admin card > agent wait > user wait > GitHub CI", () => {
  assert.deepEqual(
    resolveAgentWaitingPresence({
      pendingCards: [{ blockId: "card-1", userId: "user-A", object: "Approve beta deploy" }],
      pendingWaits: [{ blockId: "wait-1", agentId: "inst-2", object: "@claude:7" }],
      ciSubscriptions: [{ sourceKind: "workflow_run", sourceRef: "github:run:LambdaLabsHQ/xmatrix#99" }],
    }, "fallback-msg"),
    { waitingOn: { kind: "user", id: "user-A" }, blockId: "card-1", object: "Approve beta deploy" },
  );

  assert.deepEqual(
    resolveAgentWaitingPresence({
      pendingCards: [{ object: "github · merge_pr" }],
    }, "active-msg"),
    { waitingOn: { kind: "user" }, blockId: "active-msg", object: "github · merge_pr" },
  );

  assert.deepEqual(
    resolveAgentWaitingPresence({
      pendingWaits: [{ blockId: "wait-2", agentId: "inst-claude-7", object: "@claude:7" }],
      ciSubscriptions: [{ sourceKind: "issue", sourceRef: "github:issue:LambdaLabsHQ/xmatrix#2402" }],
    }),
    { waitingOn: { kind: "agent", id: "inst-claude-7" }, blockId: "wait-2", object: "@claude:7" },
  );

  assert.deepEqual(
    resolveAgentWaitingPresence({
      pendingWaits: [{ blockId: "wait-3", userId: "user-B" }],
    }),
    { waitingOn: { kind: "user", id: "user-B" }, blockId: "wait-3" },
  );

  assert.deepEqual(
    resolveAgentWaitingPresence({
      ciSubscriptions: [{ sourceKind: "issue", sourceRef: "github:issue:LambdaLabsHQ/xmatrix#2402" }],
    }, "pr-msg"),
    { waitingOn: { kind: "ci", id: "LambdaLabsHQ/xmatrix#2402" }, blockId: "pr-msg", object: "PR #2402" },
  );

  assert.equal(resolveAgentWaitingPresence({}), undefined);
  assert.deepEqual(
    extractWaitingAgentTarget({ targets: [{ instanceId: "inst-9", agentName: "claude", channelInstanceId: "7" }] }),
    { id: "inst-9", label: "@claude:7" },
  );
});

async function watchWaitingChannel(hub, userId, capabilities = { workingPresence: true }) {
  const screen = personSocket(userId, capabilities);
  const cell = hub.cell(userId, [screen]);
  await cell.watch(screen);
  await hub.settled();
  return screen;
}

function waitingRuntime(signals) {
  const hub = runtime({
    owners: ["owner-1"],
    readers: ["user-A", "user-B", "owner-1"],
    resolveAgentWaiting: async ({ activeMessageId }) => resolveAgentWaitingPresence(signals, activeMessageId),
  });
  const reporting = instanceSocket("owner-1", "instance-1");
  const owner = hub.cell("owner-1", [reporting]);
  return { hub, reporting, owner };
}

test("waiting Agent with pending card to user A sends waitingOn { kind: user, id: A } in BOTH incremental and late-joiner snapshot", async () => {
  const { hub, reporting, owner } = waitingRuntime({
    pendingCards: [{ blockId: "card-msg-42", userId: "user-A", object: "Confirm production release" }],
  });

  // Live watcher user-A is already watching BEFORE the Agent enters waiting state.
  const screenA = await watchWaitingChannel(hub, "user-A");

  // Agent enters waiting state via presence_update.
  await owner.send(reporting, "presence_update", {
    status: "busy",
    runtimeState: {
      status: "running",
      activeMessageId: "trigger-msg-1",
      waiting: { kind: "tool", label: "awaiting confirmation", sinceMillis: 55_000 },
    },
  });
  await new Promise((resolve) => setTimeout(resolve, 25));
  await hub.settled();

  const expectedRecord = {
    actor: { kind: "agent", id: "instance-1", name: "Agent:1" },
    blockId: "card-msg-42",
    verb: "waiting",
    object: "Confirm production release",
    waitingOn: { kind: "user", id: "user-A" },
    since: 55_000,
  };

  assert.deepEqual(
    of(screenA, "working_presence"),
    [{ type: "working_presence", channelId: "channel-1", record: expectedRecord }],
    "live watcher receives incremental working_presence with structured waitingOn { kind: user, id: user-A }",
  );

  // Late-joining watcher user-B opens the Channel AFTER the Agent is already waiting.
  const screenB = await watchWaitingChannel(hub, "user-B");

  assert.deepEqual(
    of(screenB, "working_presence"),
    [{ type: "working_presence", channelId: "channel-1", record: expectedRecord }],
    "late-joining watcher receives snapshot working_presence with structured waitingOn { kind: user, id: user-A }",
  );
});

test("relayed live frames emit deduplicated authoritative working_presence and Hub-stamped instance_live", () => {
  const { delivered, live } = createLocalLiveOutput();
  live.grant({ channelId: "channel-1", spaceId: "space-1", userId: "viewer-1" }, 1_000);
  const source = { instanceId: "d2efd7ec-f81b-21e8-0d96-169886005dad:8", channelId: "channel-1", actorName: "antigravity:8", activeMessageId: "block-42" };
  live.frame(source, { channelId: "channel-1", seq: 1, segmentId: "seg-1", state: "thinking" }, 1_100);
  // Repeating the same state/block deduplicates working_presence while forwarding instance_live.
  live.frame(source, { channelId: "channel-1", seq: 2, segmentId: "seg-1", state: "thinking" }, 1_200);
  const frames = delivered.flatMap(([, list]) => list);
  const presenceFrames = frames.filter((f) => f.type === "working_presence");
  const liveFrames = frames.filter((f) => f.type === "instance_live");
  assert.equal(presenceFrames.length, 1);
  assert.equal(presenceFrames[0].record.actor.name, "antigravity:8");
  assert.equal(presenceFrames[0].record.blockId, "block-42");
  assert.equal(presenceFrames[0].record.verb, "thinking");
  assert.equal(liveFrames.length, 2);
  assert.equal(liveFrames[0].actorName, "antigravity:8");
  assert.equal(liveFrames[0].anchorMessageId, "block-42");
});

test("real-time user_live_block_draft fans out across cells with selection ranges, stamps actor, syncs working_presence, and never wakes Agents", async () => {
  const hub = runtime({ owners: ["owner-1"], readers: ["owner-1", "viewer-1"] });
  const agentSock = instanceSocket("owner-1", "instance-1");
  const ownerScreen = personSocket("owner-1", { workingPresence: true, liveBlockDraft: true });
  const owner = hub.cell("owner-1", [agentSock, ownerScreen]);

  const viewerScreen = personSocket("viewer-1", { workingPresence: true, liveBlockDraft: true });
  const viewerLegacy = personSocket("viewer-1", { workingPresence: false, liveBlockDraft: false });
  const viewer = hub.cell("viewer-1", [viewerScreen, viewerLegacy]);
  await viewer.watch(viewerScreen);
  await hub.settled();

  const readsBeforeTyping = hub.reads.length;
  // Owner types into an existing block with selectionStart/selectionEnd and a spoofed actor.
  await owner.send(ownerScreen, "user_live_block_draft", {
    channelId: "channel-1",
    draft: {
      draftId: "draft-edit-1",
      mode: "edit",
      blockId: "msg-99",
      body: "Live collaborative prose",
      caretOffset: 4,
      selectionStart: 5,
      selectionEnd: 18,
      active: true,
      actor: { kind: "user", id: "spoofed-actor" },
    },
  });
  // Second keystroke within cache TTL must trigger zero additional PostgreSQL channel reads.
  await owner.send(ownerScreen, "user_live_block_draft", {
    channelId: "channel-1",
    draft: {
      draftId: "draft-edit-1",
      mode: "edit",
      blockId: "msg-99",
      body: "Live collaborative prose!",
      caretOffset: 25,
      active: true,
    },
  });
  await hub.settled();

  // Only the first uncached watch check should have read channel authorization; second keystroke used cached watch.
  assert.equal(hub.reads.length, readsBeforeTyping + 1);

  const viewerDrafts = of(viewerScreen, "channel_live_block_draft");
  assert.equal(viewerDrafts.length, 2, "remote viewer in another cell receives both real-time draft frames");
  assert.equal(viewerDrafts[0].draft.actor.id, "owner-1", "Hub stamps authenticated actor, ignoring spoofed actor");
  assert.equal(viewerDrafts[0].draft.blockId, "msg-99");
  assert.equal(viewerDrafts[0].draft.caretOffset, 4);
  assert.equal(viewerDrafts[0].draft.selectionStart, 5);
  assert.equal(viewerDrafts[0].draft.selectionEnd, 18);
  assert.equal(viewerDrafts[1].draft.body, "Live collaborative prose!");
  assert.equal(viewerDrafts[1].draft.selectionStart, undefined);

  // Legacy client without live_block_draft_v1 receives zero draft frames.
  assert.deepEqual(of(viewerLegacy, "channel_live_block_draft"), []);

  // Agent receives ZERO channel_message_received / channel_message_updated wakes while human is typing.
  assert.deepEqual(of(agentSock, "channel_message_received"), []);
  assert.deepEqual(of(agentSock, "channel_message_updated"), []);

  // Active edit draft mirrors working_presence (verb: "editing", blockId: "msg-99") to remote viewers.
  const viewerEditingPresence = of(viewerScreen, "working_presence").filter(
    (frame) => frame.record.actor.kind === "user" && frame.record.actor.id === "owner-1",
  );
  assert.ok(
    viewerEditingPresence.some((frame) => frame.record.verb === "editing" && frame.record.blockId === "msg-99"),
    "active edit draft updates Human working_presence to editing blockId",
  );

  // Disconnecting owner's socket automatically clears held live drafts and broadcasts active: false + idle presence.
  await owner.cell.productAdapter.webSocketClose(ownerScreen, 1000, "tab closed", true);
  await hub.settled();

  const clearedDrafts = of(viewerScreen, "channel_live_block_draft").filter((frame) => frame.draft.active === false);
  assert.equal(clearedDrafts.length, 1);
  assert.equal(clearedDrafts[0].draft.draftId, "draft-edit-1");
  const idlePresence = of(viewerScreen, "working_presence").filter(
    (frame) => frame.record.actor.kind === "user" && frame.record.actor.id === "owner-1" && frame.record.verb === "idle",
  );
  assert.equal(idlePresence.length, 1, "disconnect releases Human editing working_presence back to idle");
});

test("ChannelLiveOutput enforces live draft TTL, tracks activeHumanEditingBlockIds, and auto-clears on canonical commit", () => {
  const { delivered, live } = createLocalLiveOutput();
  live.grant({ channelId: "channel-1", spaceId: "space-1", userId: "viewer-1" }, 1_000);
  live.updateHumanLiveBlockDraft(
    { userId: "editor-1", userName: "Daniel", channelId: "channel-1" },
    { draftId: "d-1", mode: "edit", blockId: "msg-5", body: "drafting", caretOffset: 8, active: true },
    2_000,
  );
  assert.deepEqual(live.activeHumanEditingBlockIds("channel-1", 2_500), ["msg-5"]);

  // Auto-clear on canonical commit releases both the live draft and editing working_presence.
  live.clearHumanLiveBlockDraftForCommit("channel-1", "editor-1", { mode: "edit", blockId: "msg-5" }, 3_000);
  assert.deepEqual(live.activeLiveBlockDrafts("channel-1", 3_000), []);
  assert.deepEqual(live.activeHumanEditingBlockIds("channel-1", 3_000), []);
  const clearFrame = delivered.flatMap(([, frames]) => frames).find(
    (f) => f.type === "channel_live_block_draft" && f.draft.active === false,
  );
  assert.ok(clearFrame, "canonical commit broadcasts active: false clear frame");

  // Soft TTL expiry prunes abandoned drafts after 15_000 ms without explicit clear.
  live.updateHumanLiveBlockDraft(
    { userId: "editor-1", channelId: "channel-1" },
    { draftId: "d-ttl", mode: "insert", afterBlockId: "msg-5", body: "new block", caretOffset: 9, active: true },
    10_000,
  );
  assert.equal(live.activeLiveBlockDrafts("channel-1", 24_999).length, 1);
  assert.equal(live.activeLiveBlockDrafts("channel-1", 25_000).length, 0);
});

test("live_block_draft_v1 capability survives human socket hibernation", async () => {
  const { socket, woken } = await connectAndRehydrateHuman([SHOWS_LIVE, SHOWS_LIVE_BLOCK_DRAFT]);
  const frame = {
    type: "channel_live_block_draft",
    channelId: "channel-1",
    draft: {
      draftId: "d-hib",
      mode: "insert",
      afterBlockId: "msg-1",
      body: "hi",
      caretOffset: 2,
      active: true,
      actor: { kind: "user", id: "user-2", name: "Alex" },
      updatedAt: 1_000,
      expiresAt: 16_000,
    },
  };
  assert.equal(woken.deliverInstanceLive("viewer-1", [frame]), 1);
  assert.deepEqual(of(socket, "channel_live_block_draft"), [frame]);
});

test("read-only viewer is refused user_live_block_draft and broadcasts zero drafts or editing presence", async () => {
  const hub = runtime({
    owners: ["owner-1"],
    readers: ["owner-1", "ro-viewer"],
    readOnlyReaders: ["ro-viewer"],
  });
  const ownerScreen = personSocket("owner-1", { workingPresence: true, liveBlockDraft: true });
  const owner = hub.cell("owner-1", [ownerScreen]);
  await owner.watch(ownerScreen);

  const roScreen = personSocket("ro-viewer", { workingPresence: true, liveBlockDraft: true });
  const roCell = hub.cell("ro-viewer", [roScreen]);
  await roCell.watch(roScreen);
  await hub.settled();

  await roCell.send(roScreen, "user_live_block_draft", {
    requestId: "draft-ro-1",
    channelId: "channel-1",
    draft: {
      draftId: "d-ro",
      mode: "edit",
      blockId: "msg-1",
      body: "Unauthorized live draft",
      caretOffset: 5,
      active: true,
    },
  });
  await hub.settled();

  assert.deepEqual(of(roScreen, "error"), [{
    type: "error",
    requestId: "draft-ro-1",
    message: "Write access is required to edit this Channel",
  }]);
  assert.deepEqual(of(ownerScreen, "channel_live_block_draft"), []);
  assert.deepEqual(
    of(ownerScreen, "working_presence").filter((f) => f.record.actor.id === "ro-viewer"),
    [],
    "refused read-only viewer must not emit editing working_presence",
  );
});

test("focusChannel replays working_presence in 0ms before history resolves (fast-path & parallel cold focus) and on same-channel re-focus", async () => {
  const hub = runtime({ owners: ["owner-1"], readers: ["owner-1"] });
  const reporting = instanceSocket("owner-1", "instance-1");
  const screen = personSocket("owner-1", { focusedChannelId: null, workingPresence: true });
  let releaseHistory;
  const historyGate = new Promise((resolve) => { releaseHistory = resolve; });

  const cell = Object.create(RelayRuntimeLive.prototype);
  const reads = [];
  const production = createProductionRelayRuntimeProductPortFactory({}, {
    readChannel: async (channelId, userId, purpose) => {
      reads.push([channelId, userId, purpose]);
      if (channelId !== "channel-1" || userId !== "owner-1") return undefined;
      return {
        canWrite: true,
        openChannelHumanMemberIdsBySpace: {},
        channel: {
          id: channelId,
          spaceId: "space-1",
          name: "c",
          mode: "open",
          memberPresence: {
            "agent-of-owner-1": {
              kind: "agent",
              label: "Agent",
              registration: { ownerUserId: "owner-1", machineId: "machine-1", harness: "codex" },
              instances: [{ id: "instance-1", channelId, status: "busy" }],
            },
          },
        },
      };
    },
    readHistory: async () => { throw new Error("unexpected history"); },
    analytics: { writeDataPoint() {} },
    runtimeSelf: { cellName: () => "user-owner-1", fetch: () => { throw new Error("unexpected self"); } },
  });
  cell.productAdapter = createRelayRuntimeProductAdapter(
    { getWebSockets: () => [reporting, screen], acceptWebSocket() {} },
    {
      ...production,
      human: () => ({
        ...authority(),
        async focusChannel(_session, message) {
          await historyGate;
          return { type: "channel_history", requestId: message.requestId, channelId: message.channelId, messages: [], hasMore: false };
        },
      }),
      agentInstance: () => authority(),
      machineDaemon: () => authority(),
    },
  );

  // Seed an active Agent cursor in memory before the user opens channel-1.
  cell.productAdapter.recordAgentAttention({
    instanceId: "instance-1",
    containerKind: "channel",
    containerId: "channel-1",
    blockId: "block-42",
    verb: "editing",
    source: "explicit_write",
    actorName: "codex:1",
  });

  // 1) Cold focus: history is still blocked on PG, yet parallel onChannelFocus delivers working_presence BEFORE channel_history!
  const coldFocus = cell.productAdapter.webSocketMessage(
    screen,
    JSON.stringify({ type: "user_focus_channel", requestId: "focus-1", channelId: "channel-1", historyLimit: 10 }),
  );
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(of(screen, "channel_history").length, 0, "history query is still pending");
  assert.equal(of(screen, "working_presence").length, 1, "working_presence arrives before pending history query resolves");
  assert.equal(of(screen, "working_presence")[0].record.blockId, "block-42");

  releaseHistory();
  await coldFocus;
  assert.equal(of(screen, "channel_history").length, 1);

  // 2) Same-channel re-focus (e.g. SharedWorker socket reuse / reload): 0ms local fast-path replays working_presence with ZERO extra readChannel!
  const readsBefore = reads.length;
  screen.sent.length = 0;
  await cell.productAdapter.webSocketMessage(
    screen,
    JSON.stringify({ type: "user_focus_channel", requestId: "focus-2", channelId: "channel-1", historyLimit: 10 }),
  );
  assert.equal(reads.length, readsBefore, "locally authorized re-focus skips redundant PG readChannel");
  assert.equal(of(screen, "working_presence").length, 1, "same-channel re-focus replays cursor snapshot immediately");
  assert.equal(of(screen, "working_presence")[0].record.blockId, "block-42");
  void hub;
});

test("persisted Agent attention loci survive Durable Object hibernation and prune offline instances on wake", async () => {
  const storage = memoryLiveWatchStorage();
  const pending = [];
  const before = new ChannelLiveOutput({
    want() {},
    deliverLocal() {},
    storage,
    keepAlive: (task) => pending.push(task),
  });
  before.updateAgentAttention(
    { instanceId: "inst-alive", channelId: "channel-1", actorName: "antigravity:1" },
    { blockId: "msg-10", verb: "editing", source: "explicit_write" },
    2_000,
  );
  before.clearAgent("inst-alive", "channel-1", 3_000, { preserveRestingTrace: true });
  before.updateAgentAttention(
    { instanceId: "inst-gone", channelId: "channel-1", actorName: "codex:2" },
    { blockId: "msg-11", verb: "reading", source: "explicit_read" },
    3_500,
  );
  await Promise.all(pending.splice(0));

  const replayed = [];
  const after = new ChannelLiveOutput({
    want() {},
    deliverLocal: (userId, frames) => replayed.push([userId, frames]),
    storage,
    keepAlive: (task) => pending.push(task),
  });
  await after.hydrate(4_000, new Set(["inst-alive"]));
  const active = after.activeWorkingPresence("channel-1", 4_000);
  assert.equal(active.length, 1, "only surviving live Agent loci are restored after hibernation");
  assert.equal(active[0].actor.id, "inst-alive");
  assert.equal(active[0].blockId, "msg-10");
  assert.equal(active[0].verb, "idle");
  after.grant({ channelId: "channel-1", spaceId: "space-1", userId: "viewer-1" }, 4_100);
  assert.equal(replayed.length, 1);
  assert.equal(replayed[0][1][0].record.blockId, "msg-10");
});

test("InstanceLiveOutbox.flushImmediate dispatches urgent cursor snapshots without sleeping batchMs while preserving FIFO order", async () => {
  const sent = [];
  const tasks = [];
  // Intentionally huge batchMs (5s) so any accidental batch sleep would fail immediately.
  const outbox = new InstanceLiveOutbox(async (_userId, body) => {
    sent.push(JSON.parse(body).frames);
  }, (task) => tasks.push(task), 5_000);

  outbox.add("viewer-1", JSON.stringify({ seq: 1 }));
  assert.equal(outbox.flushImmediate("viewer-1", [JSON.stringify({ seq: 2 })]), true);
  await Promise.all(tasks);
  assert.deepEqual(sent, [[{ seq: 1 }, { seq: 2 }]], "urgent flush drains pending batch immediately in FIFO order");
});

test("an urgent first word survives a full cursor batch and stays behind the in-flight delivery", async () => {
  const sent = [];
  const tasks = [];
  const held = Promise.withResolvers();
  const started = Promise.withResolvers();
  const outbox = new InstanceLiveOutbox(async (_user, body) => {
    sent.push(JSON.parse(body).frames);
    if (sent.length === 1) {
      started.resolve();
      await held.promise;
    }
  }, (task) => tasks.push(task), 5_000);
  outbox.flushImmediate("reader", ["0"]);
  await started.promise;
  const cursors = Array.from({ length: INSTANCE_LIVE_BATCH_FRAMES }, (_, i) => i + 1);
  for (const n of cursors) outbox.add("reader", String(n));
  const first = { type: "channel_block_state", body: "首字" };
  const accepted = outbox.flushImmediate("reader", [JSON.stringify(first)]);
  const tail = cursors.slice(1);
  for (const n of tail) outbox.flushImmediate("reader", [String(n)]);
  assert.equal(outbox.flushImmediate("reader", ["999"]), false, "a stalled cell cannot accumulate unbounded urgent batches");
  assert.deepEqual(sent, [[0]]);
  held.resolve();
  await Promise.all(tasks);
  assert.equal(accepted, true);
  assert.deepEqual(sent, [[0], cursors, [first, ...tail]]);
});

test("idle Agent with runtimeState.waiting emits verb=waiting (not idle), resists late live_output idle frames, and rests when waiting clears", async () => {
  const { hub, reporting, owner } = waitingRuntime({
    ciSubscriptions: [{ sourceKind: "workflow_run", sourceRef: "github:run:LambdaLabsHQ/xmatrix#5903" }],
  });
  const screenA = await watchWaitingChannel(hub, "user-A", { workingPresence: true, instanceLive: true });

  // Agent is busy working on block-9.
  await owner.send(reporting, "presence_update", {
    status: "busy",
    runtimeState: { status: "running", activeMessageId: "block-9" },
  });
  await owner.send(reporting, "live_output", {
    channelId: "channel-1",
    seq: 1,
    segmentId: "seg-1",
    state: "writing",
    editMessageId: "block-9",
  });
  await hub.settled();
  screenA.sent.length = 0;

  // Turn finishes with a background task still running: status is "idle" with runtimeState.waiting.
  await owner.send(reporting, "presence_update", {
    status: "idle",
    runtimeState: {
      status: "idle",
      waiting: { kind: "background", count: 1, sinceMillis: 60_000 },
    },
  });
  await new Promise((resolve) => setTimeout(resolve, 25));
  await hub.settled();

  const expectedWaiting = {
    actor: { kind: "agent", id: "instance-1", name: "Agent:1" },
    blockId: "block-9",
    verb: "waiting",
    object: "CI run #5903",
    waitingOn: { kind: "ci", id: "LambdaLabsHQ/xmatrix#run-5903" },
    since: 60_000,
  };
  assert.deepEqual(
    of(screenA, "working_presence"),
    [{ type: "working_presence", channelId: "channel-1", record: expectedWaiting }],
    "status=idle with runtimeState.waiting must emit waiting (preserving prior block anchor), not idle",
  );

  // A racing turn-end live_output(state=idle) must clear live progress without clobbering verb=waiting.
  screenA.sent.length = 0;
  await owner.send(reporting, "live_output", {
    channelId: "channel-1",
    seq: 2,
    segmentId: "seg-1",
    state: "idle",
  });
  await hub.settled();
  assert.deepEqual(
    of(screenA, "working_presence"),
    [],
    "late live_output idle frame must not downgrade active waiting cursor to idle",
  );
  assert.equal(
    of(screenA, "instance_live").some((frame) => frame.state === "idle"),
    true,
    "instance_live idle frame still forwards so turn streaming progress clears",
  );

  // Late-joining watcher sees verb=waiting in snapshot.
  const screenB = await watchWaitingChannel(hub, "user-B");
  assert.deepEqual(
    of(screenB, "working_presence"),
    [{ type: "working_presence", channelId: "channel-1", record: expectedWaiting }],
    "late-joining watcher receives waiting snapshot for idle+background-waiting Agent",
  );

  // When the background task finishes while still idle, cursor transitions cleanly to resting idle.
  screenA.sent.length = 0;
  await owner.send(reporting, "presence_update", {
    status: "idle",
    runtimeState: { status: "idle" },
  });
  await hub.settled();
  const rested = of(screenA, "working_presence");
  assert.equal(rested.length, 1);
  assert.equal(rested[0].record.verb, "idle");
  assert.equal(rested[0].record.blockId, "block-9");
});

test("inactive Durable Object synchronous storage throws do not crash live output or attention persistence", async () => {
  const inactiveError = () => new Error(
    "Connection closed: this Durable Object instance is no longer active. Reconnect or retry the request.",
  );
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  try {
    let throwSync = false;
    const background = [];
    const output = new ChannelLiveOutput({
      want() {},
      deliverLocal() {},
      storage: {
        async get() { return undefined; },
        put() {
          if (throwSync) throw inactiveError();
          return Promise.resolve();
        },
        delete() {
          if (throwSync) throw inactiveError();
          return Promise.resolve(true);
        },
      },
      keepAlive(task) {
        background.push(task);
        if (throwSync) throw inactiveError();
      },
    });
    output.seedAgentResting({
      instanceId: "instance-1",
      channelId: "channel-1",
      actorName: "Agent:1",
      blockId: "block-1",
    });
    output.grant({ userId: "viewer-1", channelId: "channel-1", spaceId: "space-1", expiresAt: Date.now() + WATCH_MS });
    await Promise.all(background.splice(0));

    // Simulate DO inactivation during socket disconnect cleanup: storage.delete/put
    // and keepAlive throw synchronously instead of returning a rejected promise.
    throwSync = true;
    assert.doesNotThrow(() => output.clearAgentByInstanceId("instance-1"));
    assert.doesNotThrow(() => output.forgetSpace("space-1"));
    await Promise.all(background.splice(0));

    assert.equal(
      warnings.some(([msg]) => msg === "Live agent attention could not be persisted"),
      true,
    );
    assert.equal(
      warnings.some(([msg]) => msg === "Live output watches could not be persisted"),
      true,
    );
  } finally {
    console.warn = originalWarn;
  }
});

test("monotonic live trace resists legacy trigger fallback and preserves charOffset across DO hydration", async () => {
  const store = new Map();
  const background = [];
  const makeOutput = () => new ChannelLiveOutput({
    want() {},
    deliverLocal() {},
    storage: {
      async get(key) { return store.get(key); },
      async put(key, value) { store.set(key, structuredClone(value)); },
      async delete(key) { return store.delete(key); },
    },
    keepAlive(task) { background.push(task); },
  });

  const out1 = makeOutput();
  // Agent edits block-2 near the bottom (char 1200).
  out1.updateAgentAttention(
    { instanceId: "inst-1", channelId: "ch-1", actorName: "antigravity:1" },
    { blockId: "block-2", charOffset: 1200, charEnd: 1200, verb: "editing", source: "explicit_write" },
    1_000,
  );
  // Legacy CLI emits a tool frame whose workingPresence.blockId falls back to activeMessageId ("block-1").
  out1.frame(
    { instanceId: "inst-1", channelId: "ch-1", actorName: "antigravity:1", activeMessageId: "block-1" },
    {
      channelId: "ch-1",
      seq: 1,
      segmentId: "seg-1",
      state: "tool",
      toolName: "Bash",
      toolDetail: "playwright",
      workingPresence: { blockId: "block-1", verb: "tool", object: "Bash · playwright" },
    },
    2_000,
  );
  const traceAfterTool = out1.activeWorkingPresence("ch-1", 2_000).find((r) => r.actor.id === "inst-1");
  assert.equal(traceAfterTool?.blockId, "block-2");
  assert.equal(traceAfterTool?.charOffset, 1200);
  assert.equal(traceAfterTool?.charEnd, 1200);
  assert.equal(traceAfterTool?.verb, "tool");

  // Transition to resting idle preserves block-2 and charOffset 1200.
  out1.clearAgent("inst-1", "ch-1", 3_000, { preserveRestingTrace: true });
  await Promise.all(background.splice(0));

  // Hydrate into a fresh DO instance: charOffset/charEnd must survive restart!
  const out2 = makeOutput();
  await out2.hydrate(4_000, new Set(["inst-1"]));
  const hydrated = out2.activeWorkingPresence("ch-1", 4_000).find((r) => r.actor.id === "inst-1");
  assert.equal(hydrated?.blockId, "block-2");
  assert.equal(hydrated?.charOffset, 1200);
  assert.equal(hydrated?.charEnd, 1200);
  assert.equal(hydrated?.verb, "idle");
});
