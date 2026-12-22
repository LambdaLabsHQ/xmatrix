import assert from "node:assert/strict";
import { test } from "node:test";
import { buildBlockStreamCreateCommand } from "../src/channel-block-do-host.ts";
import { BLOCK_STREAM_KEYFRAME_REVS, blockStreamKeyframeDue } from "../src/channel-block-session.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { parseHumanHibernationAttachment, serializeHumanHibernationAttachment } from "../src/runtime-transport/human-hibernation.ts";
import { HumanRuntimeTransport } from "../src/runtime-transport/human-port.ts";
import { InstanceLiveOutbox, readInstanceLiveDelivery } from "../src/runtime-transport/live-output-delivery.ts";
import { ChannelLiveOutput } from "../src/runtime-transport/live-output-watches.ts";
import { PostgresAgentInstancePort } from "../src/runtime-transport/postgres-agent-instance-port.ts";
import { forAll } from "./support/property.mjs";
import { FakeSocket, agentInstanceAttachment, socketFrame } from "./support/runtime-transport.mjs";
import { createChannelBlockHarness, DANIEL, makeYjsPeer, readClientMarkdown } from "./support/yjs-harness.mjs";

const buildStateFrame = (req, extra) => ({ type: "channel_block_state", channelId: req.channelId, blockId: req.blockId, ...extra });

function createStreamSession({ initialBody = "Initial text", initialVersion = 1 } = {}) {
  const h = createChannelBlockHarness({ channelId: "chan-stream", blockId: "blk-stream", initialBody, initialVersion });
  const replica = makeYjsPeer("viewer-1", DANIEL);
  return {
    ...h,
    replica,
    attachReplica: () => h.join(replica),
    replicaMarkdown: () => readClientMarkdown(replica.doc),
    insertAt: (offset, text) => h.session.receive(replica.id, replica.mutate((_d, f) => f.get(0).get(0).insert(offset, text))),
    destroy: () => replica.destroy(),
  };
}

function createAgentStreamPort({ blockStream, disconnectStreamAbortGraceMs }) {
  const noop = async () => undefined;
  return new PostgresAgentInstancePort({
    authenticate: async () => { throw new Error("unused"); },
    messages: { append: async () => ({ sequence: 1 }), acknowledge: noop },
    runtime: {
      getRun: async () => ({ run: { status: "running", instanceStatus: "busy", metadata: {} } }),
      transition: async () => ({ run: { status: "stopped", instanceStatus: "offline", metadata: {} } }),
    },
    history: { join: noop, leave: noop, replay: noop, history: noop },
    signals: { publish: noop },
    disconnectStreamAbortGraceMs,
    blockStream,
  });
}

const agentSession = (agentName = "antigravity") => ({
  principal: { agentId: "agent-1", agentName, ownerUserId: "user-1", spaceId: "space-1", channelId: "ch-1", runId: "run-1", executionKey: "exec-1" },
  run: { runId: "run-1", channelId: "ch-1", instanceId: "ch-1:1", channelInstanceId: "1", instanceStatus: "busy", connectionVersion: 1 },
});

test("Option A unpersisted create, reconnect prefix alignment, conflict, abort, minLiveRev, and keyframe cadence", async () => {
  const h = createStreamSession();
  try {
    h.session.ensureLoadedForCreate();
    assert.deepEqual([h.loadCount, h.session.isUnpersisted, h.session.currentEntityVersion], [0, true, 0]);
    const opened = h.session.openAgentStream({
      ownerId: "chan-stream:1", authorLabel: "antigravity:1", mode: "create", initialText: "Hello",
      placement: { underMessageId: "parent-1" },
      from: { kind: "agent", identityId: "ag-1", label: "antigravity", userId: "u-1", email: "" }, since: 1_700_000_000_000,
    });
    assert.deepEqual([opened.ok, opened.stateFrame?.entityVersion, opened.stateFrame?.liveRev, opened.stateFrame?.status, opened.stateFrame?.body], [true, 0, 1, "streaming", "Hello"]);
    assert.deepEqual(opened.stateFrame?.placement, { underMessageId: "parent-1" });

    const d1 = h.session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq: 1, append: " world" });
    assert.deepEqual([d1.ok, d1.stateFrame?.liveRev, d1.stateFrame?.baseLiveRev, d1.stateFrame?.append, d1.stateFrame?.body], [true, 2, 1, " world", undefined]);
    const dup = h.session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq: 1, append: " world" });
    assert.deepEqual([dup.ok, dup.duplicate, dup.stateFrame, h.session.currentLiveRev], [true, true, undefined, 2]);
    const conflict = h.session.applyAgentStreamDelta({ ownerId: "chan-stream:2", seq: 2, append: "!" });
    assert.deepEqual([conflict.ok, conflict.code], [false, "block_stream_conflict"]);

    let commitCalls = 0;
    const closed = await h.session.closeAgentStream({
      ownerId: "chan-stream:1",
      commitStream: async ({ isCreate, convergedBody, placement }) => {
        commitCalls += 1;
        assert.deepEqual([isCreate, convergedBody, placement], [true, "Hello world", { underMessageId: "parent-1" }]);
        return { entityVersion: 1, sequence: 42, body: convergedBody };
      },
    });
    assert.deepEqual([commitCalls, closed.ok, closed.entityVersion, closed.sequence, closed.stateFrame?.status, h.session.isUnpersisted, h.loadCount], [1, true, 1, 42, "persisted", false, 0]);
  } finally {
    h.destroy();
  }

  // Reconnect prefix alignment & abort.
  const h2 = createStreamSession();
  try {
    h2.session.ensureLoadedForCreate();
    const ownerId = "chan-stream:1";
    const open = (initialText) => h2.session.openAgentStream({ ownerId, authorLabel: "agent", mode: "create", initialText });
    const delta = (seq, append) => h2.session.applyAgentStreamDelta({ ownerId, seq, append });
    const first = open("已显示的正文");
    for (const stale of ["", "已显示", "不同的内容"]) {
      assert.equal(open(stale).ok, false);
      assert.equal(delta(1, "的正文").stateFrame, undefined);
      assert.equal((await h2.session.closeAgentStream({ ownerId, finalBody: stale, commitStream: async () => ({ entityVersion: 1 }) })).ok, false);
      assert.equal(h2.session.currentLiveRev, first.stateFrame.liveRev);
    }
    const resumed = open("已显示的正文，继续");
    assert.equal(resumed.stateFrame.since, first.stateFrame.since);
    assert.equal(delta(1, "写").ok, true);
    assert.equal(delta(1, "写").duplicate, true);
    assert.equal(delta(4, "跳过").stateFrame, undefined);
    const closed = await h2.session.closeAgentStream({ ownerId, commitStream: async ({ convergedBody }) => ({ entityVersion: 1, body: convergedBody }) });
    assert.equal(closed.body, "已显示的正文，继续写");
  } finally {
    h2.destroy();
  }

  // Abort & minLiveRev & keyframes.
  const h3 = createStreamSession();
  try {
    h3.session.ensureLoadedForCreate();
    h3.session.openAgentStream({ ownerId: "chan-stream:1", authorLabel: "ag", mode: "create", initialText: "Half" });
    const aborted = h3.session.abortAgentStream({ ownerId: "chan-stream:1" });
    assert.deepEqual([aborted.ok, aborted.stateFrame?.entityVersion, aborted.stateFrame?.liveRev, aborted.stateFrame?.status, h3.session.loaded], [true, 0, 2, "abandoned", false]);

    h3.session.ensureLoadedForCreate();
    const rec = h3.session.openAgentStream({ ownerId: "chan-stream:1", authorLabel: "ag", mode: "create", initialText: "Recovered", minLiveRev: 17, initialSeq: 6 });
    assert.equal(rec.stateFrame?.liveRev, 18);
    assert.equal(h3.session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq: 7, append: "!" }).stateFrame?.liveRev, 19);
  } finally {
    h3.destroy();
  }

  assert.deepEqual([
    blockStreamKeyframeDue({ sinceKeyframeMs: 999, revsSinceKeyframe: 1 }),
    blockStreamKeyframeDue({ sinceKeyframeMs: 1_000, revsSinceKeyframe: 1 }),
    blockStreamKeyframeDue({ sinceKeyframeMs: 0, revsSinceKeyframe: BLOCK_STREAM_KEYFRAME_REVS }),
  ], [false, true, true]);
  const hk = createStreamSession();
  try {
    hk.session.ensureLoadedForCreate();
    hk.session.openAgentStream({ ownerId: "chan-stream:1", authorLabel: "ag", mode: "create", initialText: "a" });
    const kinds = [];
    for (let seq = 1; seq <= BLOCK_STREAM_KEYFRAME_REVS * 2; seq += 1) {
      const step = hk.session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq, append: "b" });
      kinds.push(typeof step.stateFrame?.body === "string" ? "full" : "delta");
      if (kinds.at(-1) === "full") assert.equal(step.stateFrame.body, `a${"b".repeat(seq)}`);
    }
    assert.deepEqual([kinds.filter((k) => k === "full").length, kinds[BLOCK_STREAM_KEYFRAME_REVS - 1]], [2, "full"]);
  } finally {
    hk.destroy();
  }
});

test("Property: block stream delta lattice stays strictly monotonic under duplicates, gaps, and random chunk sequences", async () => {
  await forAll(0x57ea1001, 20, async (rng) => {
    const h = createStreamSession();
    try {
      h.session.ensureLoadedForCreate();
      const seedText = rng.text(rng.int(1, 5));
      const open = h.session.openAgentStream({ ownerId: "chan-stream:1", authorLabel: "ag", mode: "create", initialText: seedText });
      let expected = seedText;
      let lastRev = open.stateFrame.liveRev;
      let seq = 1;
      for (let step = 0; step < 8; step += 1) {
        const action = rng.pick(["append", "dup", "gap"]);
        if (action === "append") {
          const chunk = rng.text(rng.int(1, 4));
          const res = h.session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq, append: chunk });
          assert.equal(res.ok, true);
          assert.ok(res.stateFrame.liveRev > lastRev);
          lastRev = res.stateFrame.liveRev;
          expected += chunk;
          seq += 1;
        } else if (action === "dup" && seq > 1) {
          const res = h.session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq: seq - 1, append: "x" });
          assert.equal(res.duplicate, true);
          assert.equal(h.session.currentLiveRev, lastRev);
        } else {
          const res = h.session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq: seq + 3, append: "skip" });
          assert.equal(res.stateFrame, undefined);
          assert.equal(h.session.currentLiveRev, lastRev);
        }
      }
      const closed = await h.session.closeAgentStream({
        ownerId: "chan-stream:1",
        commitStream: async ({ convergedBody }) => ({ entityVersion: 1, body: convergedBody }),
      });
      assert.equal(closed.body, expected);
    } finally {
      h.destroy();
    }
  });
});

test("Existing block stream isolates ephemeral AI preview, preserves dirty or saved Human edits, and rolls back on conflict/error", async () => {
  // 1) Rollback on commit error keeps Yjs fragment clean.
  const h1 = createStreamSession({ initialBody: "Draft v1", initialVersion: 3 });
  try {
    await h1.attachReplica();
    h1.session.openAgentStream({ ownerId: "chan-stream:1", authorLabel: "ag", mode: "replace", initialText: "Streaming " });
    h1.session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq: 1, append: "update" });
    assert.equal(h1.replicaMarkdown(), "Draft v1");
    const failed = await h1.session.closeAgentStream({
      ownerId: "chan-stream:1",
      commitStream: async () => { throw Object.assign(new Error("Unread"), { code: "unread_messages_present" }); },
    });
    assert.deepEqual([failed.ok, failed.code, failed.stateFrame?.entityVersion, failed.stateFrame?.liveRev, failed.stateFrame?.status, h1.replicaMarkdown()], [false, "unread_messages_present", 3, 3, "persisted", "Draft v1"]);
  } finally {
    h1.destroy();
  }

  // 2) Dirty Human edit survives empty open, delta+abort, and converges on replace close.
  const h2 = createStreamSession({ initialBody: "Line 1\n\nLine 2", initialVersion: 2 });
  try {
    await h2.attachReplica();
    await h2.insertAt(6, " [human]");
    h2.session.openAgentStream({ ownerId: "chan-stream:1", authorLabel: "codex:1", mode: "replace", baseBody: "Line 1\n\nLine 2", initialText: "" });
    h2.session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq: 1, append: "Line 1\n\nLine 2 (AI)" });
    h2.session.abortAgentStream({ ownerId: "chan-stream:1" });
    assert.deepEqual([h2.session.currentMarkdown(), h2.session.hasPendingEdits], ["Line 1 [human]\n\nLine 2", true]);

    h2.session.openAgentStream({ ownerId: "chan-stream:1", authorLabel: "codex:1", mode: "replace", baseBody: "Line 1\n\nLine 2", initialText: "Line 1\n\nLine 2 finalized" });
    const closed = await h2.session.closeAgentStream({ ownerId: "chan-stream:1", finalBody: "Line 1\n\nLine 2 finalized", commitStream: async ({ convergedBody }) => ({ entityVersion: 3, body: convergedBody }) });
    assert.deepEqual([closed.ok, closed.body], [true, "Line 1 [human]\n\nLine 2 finalized"]);
  } finally {
    h2.destroy();
  }

  // 3) #110-1: Human blur flush never commits unclosed AI append draft; #115-1: saved Human edit merges on append and conflicts on overlapping replace.
  const h3 = createStreamSession({ initialBody: "User body", initialVersion: 1 });
  try {
    await h3.attachReplica();
    h3.session.openAgentStream({ ownerId: "chan-stream:1", authorLabel: "codex:1", mode: "append", initialText: "UNCLOSED_AI" });
    assert.equal(await h3.session.flush({ principal: DANIEL, reason: "blur" }), null);
    await h3.insertAt(9, " + human");
    await h3.session.flush({ principal: DANIEL, reason: "blur" });
    assert.deepEqual(h3.commits.map((c) => c.body), ["User body + human"]);
    const closedAppend = await h3.session.closeAgentStream({ ownerId: "chan-stream:1", finalBody: "Agent para.", commitStream: async ({ baseBody, convergedBody }) => { assert.equal(baseBody, "User body + human"); return { entityVersion: 3, body: convergedBody }; } });
    assert.equal(closedAppend.body, "User body + human\n\nAgent para.");

    h3.session.openAgentStream({ ownerId: "chan-stream:2", authorLabel: "codex:1", mode: "replace", baseBody: "User body + human\n\nAgent para.", initialText: "Rewrite" });
    await h3.insertAt(0, "Prefix: ");
    await h3.session.flush({ principal: DANIEL, reason: "blur" });
    const overlap = await h3.session.closeAgentStream({ ownerId: "chan-stream:2", finalBody: "Rewrite", commitStream: async () => { throw new Error("must not commit"); } });
    assert.deepEqual([overlap.ok, overlap.code], [false, "edit_conflict_unmerged"]);
  } finally {
    h3.destroy();
  }
});

test("ChannelLiveOutput folds/flushes block_state, InstanceLiveOutbox prioritizes block_state, Human focus/hibernation and create command placement", async () => {
  const immediate = [];
  const batched = [];
  const live = new ChannelLiveOutput({
    want: () => {},
    deliverLocal: () => {},
    remote: {
      holds: (u) => u === "remote-user",
      deliver: (userId, encoded) => batched.push({ userId, frame: JSON.parse(encoded) }),
      deliverImmediate: (userId, encoded) => immediate.push({ userId, frames: encoded.map((f) => JSON.parse(f)) }),
    },
  });
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "u-1" }, 1_000);
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "remote-user" }, 1_000, { skipDeliver: true });

  live.publishBlockState({ type: "channel_block_state", channelId: "ch-1", blockId: "b-1", entityVersion: 0, liveRev: 1, status: "streaming", body: "" }, 1_010);
  assert.deepEqual([immediate.length, batched.length], [0, 1]);
  live.publishBlockState({ type: "channel_block_state", channelId: "ch-1", blockId: "b-1", entityVersion: 0, liveRev: 2, status: "streaming", baseLiveRev: 1, append: "首行" }, 1_020);
  live.publishBlockState({ type: "channel_block_state", channelId: "ch-1", blockId: "b-1", entityVersion: 0, liveRev: 3, status: "streaming", baseLiveRev: 2, append: "继续" }, 1_030);
  assert.deepEqual([immediate.length, batched.length], [1, 2]);
  live.publishBlockState({ type: "channel_block_state", channelId: "ch-1", blockId: "b-1", entityVersion: 0, liveRev: 1, status: "streaming", body: "Stale" }, 1_032);
  assert.equal(live.snapshotFrames("ch-1", 1_035)[0].body, "首行继续");
  live.publishBlockState({ type: "channel_block_state", channelId: "ch-1", blockId: "b-1", entityVersion: 1, liveRev: 0, status: "persisted", body: "首行继续" }, 1_040);
  assert.deepEqual([live.snapshotFrames("ch-1", 1_050), immediate.length], [[], 2]);

  const parsedBatch = await readInstanceLiveDelivery(new Request("https://relay-runtime/internal/product/instance-live", {
    method: "POST",
    body: JSON.stringify({ userId: "u-2", frames: [{ type: "channel_block_state", channelId: "ch-1", blockId: "b-1", entityVersion: 0, liveRev: 2, status: "streaming", baseLiveRev: 1, append: " Beta" }] }),
  }));
  assert.equal(parsedBatch?.frames[0]?.type, "channel_block_state");

  // Hibernation capability round-trip.
  const restored = parseHumanHibernationAttachment(serializeHumanHibernationAttachment({
    user: { id: "u-1", email: "d@example.com", name: "Daniel" }, connectedAt: "2026-12-07T18:00:00.000Z", lastSeenAt: "2026-12-07T18:00:00.000Z", focusedChannelId: "ch-1", blockStream: true,
  }));
  assert.equal(restored?.session.blockStream, true);

  // Fast focus replay promotes focusedChannelId immediately.
  const focusDeferred = Promise.withResolvers();
  const ws = new FakeSocket();
  const human = new HumanRuntimeTransport(
    {
      authenticate: async () => ({ user: { id: "u-1", email: "d@example.com", name: "Daniel" }, connected: { type: "human_connected", user: { id: "u-1", email: "d@example.com", name: "Daniel" }, capabilities: ["block_stream_v1", "instance_live"] } }),
      focusChannel: async () => { await focusDeferred.promise; },
      disconnected: async () => {},
    },
    { onFastFocusReplay: ({ send }) => { send({ type: "channel_block_state", channelId: "ch-1", blockId: "b-1", entityVersion: 0, liveRev: 1, status: "streaming", body: "Snapshot" }); return true; } },
  );
  human.accept(ws);
  await human.handleFrame(ws, JSON.stringify({ type: "human_connect", token: "tok", device: { client: "web", version: "5.1.6", protocolVersion: 2, capabilities: ["block_stream_v1", "instance_live"] } }));
  const focusPromise = human.handleFrame(ws, JSON.stringify({ type: "user_focus_channel", channelId: "ch-1" }));
  await new Promise((r) => setImmediate(r));
  human.deliverInstanceLive("u-1", [{ type: "channel_block_state", channelId: "ch-1", blockId: "b-1", entityVersion: 0, liveRev: 2, status: "streaming", baseLiveRev: 1, append: " + delta" }]);
  assert.equal(ws.sent.filter((f) => f.type === "channel_block_state").length, 2);
  focusDeferred.resolve();
  await focusPromise;

  // Outbox prioritizes channel_block_state over noisy telemetry when 64-frame cap fills.
  const batches = [];
  const tasks = [];
  const outbox = new InstanceLiveOutbox(async (_u, body) => batches.push(JSON.parse(body)), (t) => tasks.push(t), 5);
  for (let i = 0; i < 64; i += 1) assert.equal(outbox.add("u-1", JSON.stringify({ type: "instance_live", channelId: "ch-1", instanceId: `i-${i}`, seq: i })), true);
  assert.equal(outbox.add("u-1", JSON.stringify({ type: "channel_block_state", channelId: "ch-1", blockId: "b-imp", entityVersion: 0, liveRev: 12, status: "streaming", body: "Keep" })), true);
  await Promise.all(tasks);
  assert.equal(batches[0].frames.find((f) => f.type === "channel_block_state")?.blockId, "b-imp");

  // Create command placement persistence.
  const afterCmd = buildBlockStreamCreateCommand({
    baseCommand: { commandId: "cmd-1", messageId: "r-18", channelId: "ch-1", residual: { appMetadata: { source: "stream" } } },
    convergedBody: "Done",
    placement: { afterMessageId: "c-16", replyToMessageId: "orig-1" },
  });
  assert.deepEqual([afterCmd.afterMessageId, afterCmd.underMessageId, afterCmd.residual.afterMessageId, afterCmd.residual.replyToMessageId], ["c-16", undefined, "c-16", "orig-1"]);
  const underCmd = buildBlockStreamCreateCommand({ baseCommand: { commandId: "cmd-2", messageId: "c-1", channelId: "ch-1" }, convergedBody: "Top", placement: { underMessageId: "p-1" } });
  assert.deepEqual([underCmd.underMessageId, underCmd.afterMessageId, underCmd.residual], ["p-1", undefined, undefined]);
});

test("PostgresAgentInstancePort & AgentInstanceRuntimeTransport: fast-lane previews, refresh barrier, disconnect grace, and DO eviction self-heal", async () => {
  // 1) Fast-lane bypasses blocked channel_activity while durable close waits & drains before disconnected.
  const activity = Promise.withResolvers();
  const closing = Promise.withResolvers();
  const events = [];
  const liveFrames = [];
  const ws = new FakeSocket();
  const transport = new AgentInstanceRuntimeTransport(
    {
      authenticate: async () => ({
        principal: { ownerUserId: "u-1", agentId: "ch-1:1", agentName: "ag", spaceId: "sp-1", runId: "r-1", executionKey: "e-1", channelId: "ch-1", machineId: "m-1", hostId: "h-1" },
        run: { runId: "r-1", agentId: "ch-1:1", instanceId: "ch-1:1", executionKey: "e-1", channelId: "ch-1", machineId: "m-1", hostId: "h-1", status: "running", instanceStatus: "busy", connectionVersion: 1 },
        connected: { type: "agent_instance_connected", agent: { id: "ch-1:1", name: "ag", agentType: "ag", status: "online" }, peers: [] },
      }),
      refresh: async (_t, s) => s.principal,
      execute: async (_s, m) => {
        events.push(`start:${m.type}`);
        if (m.type === "channel_activity") await activity.promise;
        if (m.type === "block_stream_close") await closing.promise;
        events.push(`end:${m.type}`);
      },
      disconnected: async () => { events.push("disconnected"); },
    },
    undefined, undefined, undefined, undefined,
    { frame: (_s, m) => liveFrames.push(m), wantedForMs: () => 60_000 },
  );
  transport.accept(ws);
  await transport.handleFrame(ws, JSON.stringify({ type: "agent_instance_connect", token: "tok", identityId: "ch-1:1", name: "ag", runtime: { kind: "ag", clientVersion: "5.1.5", protocolVersion: 2 }, runContext: { runId: "r-1", executionKey: "e-1", autoJoinChannelId: "ch-1", machineId: "m-1", hostId: "h-1" } }));
  const actP = transport.handleFrame(ws, JSON.stringify({ type: "channel_activity", channelId: "ch-1", messageId: "w-1", activity: { kind: "work", startedAt: "2026-12-12T17:00:00Z", endedAt: "2026-12-12T17:00:01Z", steps: [] } }));
  await transport.handleFrame(ws, JSON.stringify({ type: "live_output", channelId: "ch-1", seq: 1, segmentId: "s-1", state: "writing" }));
  await transport.handleFrame(ws, JSON.stringify({ type: "block_stream_open", channelId: "ch-1", blockId: "blk-1", mode: "create", initialText: "A" }));
  await transport.handleFrame(ws, JSON.stringify({ type: "block_stream_delta", channelId: "ch-1", blockId: "blk-1", seq: 1, append: "B" }));
  assert.equal(liveFrames.length, 1);
  assert.deepEqual(events, ["start:channel_activity", "start:block_stream_open", "end:block_stream_open", "start:block_stream_delta", "end:block_stream_delta"]);
  const closeP = transport.handleFrame(ws, JSON.stringify({ type: "block_stream_close", requestId: "rc", channelId: "ch-1", blockId: "blk-1", finalBody: "AB" }));
  await new Promise((r) => setImmediate(r));
  assert.equal(events.includes("start:block_stream_close"), false);
  activity.resolve();
  await actP;
  const sockCloseP = transport.handleClose(ws, 1000, "done", true);
  await Promise.resolve();
  assert.equal(events.includes("disconnected"), false);
  closing.resolve();
  await Promise.all([closeP, sockCloseP]);
  assert.ok(events.indexOf("end:block_stream_close") < events.indexOf("disconnected"));

  // 2) Refresh barrier & unregister fence.
  const refreshing = Promise.withResolvers();
  const seen = [];
  const t2 = new AgentInstanceRuntimeTransport({
    async refresh(_t, s) { seen.push("refresh"); await refreshing.promise; return s.principal; },
    async execute(_s, m) { seen.push(m.type); },
  });
  const ws2 = new FakeSocket();
  assert.equal(t2.rehydrate(ws2, agentInstanceAttachment()), true);
  const pending = [
    t2.handleFrame(ws2, socketFrame("refresh_auth", { token: "f" })),
    t2.handleFrame(ws2, socketFrame("block_stream_open", { channelId: "channel-1", mode: "create", blockId: "first", initialText: "Hi" })),
    t2.handleFrame(ws2, socketFrame("unregister")),
    t2.handleFrame(ws2, socketFrame("block_stream_open", { channelId: "channel-1", mode: "create", blockId: "late", initialText: "Hi" })),
  ];
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(seen, ["refresh"]);
  refreshing.resolve();
  await Promise.all(pending);
  assert.deepEqual(seen, ["refresh", "block_stream_open", "unregister"]);

  // 3) Grace period, DO eviction self-heal, grace expiry, and immediate unregister abort.
  const published = [], openCalls = [], abortCalls = [];
  let doAlive = true, liveRev = 0, doBody = "";
  const port = createAgentStreamPort({
    disconnectStreamAbortGraceMs: 40,
    blockStream: {
      open: async (req) => { openCalls.push(req); doAlive = true; liveRev = Math.max(liveRev, req.minLiveRev ?? 0) + 1; doBody = req.initialText ?? ""; return { ok: true, stateFrame: buildStateFrame(req, { entityVersion: 0, liveRev, status: "streaming", body: doBody }) }; },
      delta: async (req) => { if (!doAlive) return { ok: false, code: "block_stream_not_open", error: "none" }; const prev = liveRev; liveRev += 1; doBody += req.append; return { ok: true, stateFrame: buildStateFrame(req, { entityVersion: 0, liveRev, status: "streaming", baseLiveRev: prev, append: req.append }) }; },
      close: async (req) => { if (!doAlive) return { ok: false, code: "block_stream_not_open", error: "none" }; const body = req.finalBody ?? doBody; doAlive = false; return { ok: true, entityVersion: 1, sequence: 12, body, stateFrame: buildStateFrame(req, { entityVersion: 1, liveRev: 0, status: "persisted", body }) }; },
      abort: async (req) => { abortCalls.push(req.blockId); doAlive = false; liveRev += 1; return { ok: true, stateFrame: buildStateFrame(req, { entityVersion: 0, liveRev, status: "abandoned" }) }; },
    },
  });
  const live = new ChannelLiveOutput({ want: () => {}, deliverLocal: () => {} });
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "user-1" });
  port.observeBlockStatePublisher((f) => { published.push(f); live.publishBlockState(f); }, (c, b) => live.forgetBlockState(c, b));
  const sess = agentSession("codex");

  await port.execute(sess, { type: "block_stream_open", channelId: "ch-1", blockId: "b-heal", mode: "create", initialText: "P1" });
  await port.execute(sess, { type: "block_stream_delta", channelId: "ch-1", blockId: "b-heal", seq: 1, append: "P2" });
  await port.disconnected(sess);
  await port.connected(sess, async () => undefined);
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(abortCalls, []);

  const revBefore = published.at(-1).liveRev;
  doAlive = false; liveRev = 0;
  await port.execute(sess, { type: "block_stream_delta", channelId: "ch-1", blockId: "b-heal", seq: 9, append: "gap" });
  assert.equal(published.at(-1).liveRev, revBefore);
  await port.execute(sess, { type: "block_stream_delta", channelId: "ch-1", blockId: "b-heal", seq: 2, append: "P3" });
  assert.deepEqual([openCalls.length, openCalls[1].minLiveRev, openCalls[1].initialSeq, published.at(-1).body], [2, revBefore, 2, "P1P2P3"]);
  doAlive = false; liveRev = 0;
  const closed = await port.execute(sess, { type: "block_stream_close", requestId: "rc", channelId: "ch-1", blockId: "b-heal", finalBody: "P1P2P3!" });
  assert.deepEqual([closed?.ok, published.at(-1).status, published.at(-1).body], [true, "persisted", "P1P2P3!"]);

  await port.execute(sess, { type: "block_stream_open", channelId: "ch-1", blockId: "b-exp", mode: "create", initialText: "Lost" });
  await port.disconnected(sess);
  await new Promise((r) => setTimeout(r, 70));
  assert.deepEqual([abortCalls, published.at(-1).status, live.snapshotFrames("ch-1")], [["b-exp"], "streaming", []]);

  await port.execute(sess, { type: "block_stream_open", channelId: "ch-1", blockId: "b-unreg", mode: "create", initialText: "Stop" });
  await port.execute(sess, { type: "unregister", requestId: "ru" });
  assert.deepEqual([abortCalls, published.at(-1).status], [["b-exp", "b-unreg"], "abandoned"]);
});

test("PostgresAgentInstancePort block_stream_close attaches Run writeProof to editCommand.principal", async () => {
  const closePayloads = [];
  const port = createAgentStreamTestPort({
    blockStream: {
      open: async (req) => ({
        ok: true,
        stateFrame: buildStateFrame(req, { entityVersion: 1, liveRev: 1, status: "streaming", body: req.initialText ?? "" }),
      }),
      delta: async () => ({ ok: true }),
      close: async (req) => {
        closePayloads.push(req);
        return {
          ok: true,
          entityVersion: 2,
          sequence: 5,
          body: req.finalBody ?? "updated",
          stateFrame: buildStateFrame(req, { entityVersion: 2, liveRev: 0, status: "persisted", body: req.finalBody ?? "updated" }),
        };
      },
      abort: async () => ({ ok: true }),
    },
  });
  const session = createAgentStreamTestSession("codex");
  await port.execute(session, {
    type: "block_stream_open",
    channelId: "ch-1",
    blockId: "b-edit-proof",
    mode: "replace",
    initialText: "updated",
  });
  const res = await port.execute(session, {
    type: "block_stream_close",
    requestId: "req-edit-proof",
    channelId: "ch-1",
    blockId: "b-edit-proof",
    finalBody: "updated",
  });
  assert.equal(res?.ok, true);
  assert.equal(closePayloads.length, 1);
  assert.deepEqual(closePayloads[0].editCommand.principal.writeProof, {
    runId: session.principal.runId,
    instanceId: session.run.instanceId,
    executionKey: session.principal.executionKey,
  });
});

test("ChannelBlockSession treats ProseMirror-canonicalized non-canonical Markdown as clean across Agent stream, flush, and external edits", async () => {
  const nonCanonicalInitial = [
    "### Phase 1",
    "- Wave 1",
    "- Wave 2",
    "",
    "### Phase 2",
    "1. Item 1",
  ].join("\n");
  const updatedAgentBody = [
    "### Phase 1 (done)",
    "- Wave 1",
    "- Wave 2",
    "",
    "### Phase 2 (done)",
    "1. Item 1",
  ].join("\n");

  // 1) Clean non-canonical block: Agent replace stream MUST commit without false edit_conflict_unmerged.
  const h1 = createStreamSession({ initialBody: nonCanonicalInitial, initialVersion: 1 });
  await h1.session.ensureLoaded({ id: "user-1", label: "Daniel" });
  const opened1 = h1.session.openAgentStream({
    ownerId: "chan-stream:non-canonical-1",
    authorLabel: "antigravity:2",
    mode: "replace",
    initialText: updatedAgentBody,
  });
  assert.equal(opened1.ok, true);
  let committed1 = "";
  const closed1 = await h1.session.closeAgentStream({
    ownerId: "chan-stream:non-canonical-1",
    finalBody: updatedAgentBody,
    commitStream: async ({ convergedBody }) => {
      committed1 = convergedBody;
      return { entityVersion: 2, body: convergedBody };
    },
  });
  assert.equal(closed1.ok, true);
  assert.equal(committed1, updatedAgentBody);
  assert.equal(h1.session.hasPendingEdits, false);

  // 2) Abort stream + idle flush + applyExternalEdit + submitExternalEdit on clean non-canonical block stay clean.
  h1.session.openAgentStream({
    ownerId: "chan-stream:non-canonical-abort",
    authorLabel: "antigravity:2",
    mode: "replace",
    initialText: "aborted draft",
  });
  const aborted = h1.session.abortAgentStream({ ownerId: "chan-stream:non-canonical-abort" });
  assert.equal(aborted.ok, true);
  assert.equal(h1.session.hasPendingEdits, false);
  const noopFlush = await h1.session.flush({
    principal: { id: "user-1", label: "Daniel" },
    reason: "blur",
  });
  assert.equal(noopFlush, null);
  assert.equal(h1.session.hasPendingEdits, false);

  const extApplied = await h1.session.applyExternalEdit({
    entityVersion: 3,
    body: "### Phase 3\n- Item A",
    authorLabel: "antigravity:2",
  });
  assert.equal(extApplied.applied, true);
  assert.equal(extApplied.body, "### Phase 3\n- Item A");
  assert.equal(h1.session.hasPendingEdits, false);

  const extSubmitted = await h1.session.submitExternalEdit({
    incomingBody: "### Phase 4\n- Item B",
    authorLabel: "antigravity:2",
    commitExternal: async (convergedBody) => ({ entityVersion: 4, body: convergedBody }),
  });
  assert.equal(extSubmitted.body, "### Phase 4\n- Item B");
  assert.equal(h1.session.hasPendingEdits, false);

  // 3) Real non-overlapping Human edit on non-canonical block merges cleanly via canonical fallback,
  //    while a true overlapping Human edit on the SAME line still fails closed with edit_conflict_unmerged.
  const h2 = createStreamSession({
    initialBody: "### Heading\n- First item\n- Second item\n\nFooter line",
    initialVersion: 1,
  });
  await h2.session.ensureLoaded({ id: "user-1", label: "Daniel" });
  h2.attachReplica();
  h2.session.openAgentStream({
    ownerId: "chan-stream:canonical-merge",
    authorLabel: "antigravity:2",
    mode: "replace",
    baseBody: "### Heading\n- First item\n- Second item\n\nFooter line",
    initialText: "### Heading (updated)\n- First item\n- Second item\n\nFooter line",
  });
  // Human edits the final paragraph ("Footer line") while Agent rewrites the heading.
  const replicaFrag = h2.replicaDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  const footerNode = replicaFrag.get(replicaFrag.length - 1);
  h2.replicaDoc.transact(() => {
    footerNode.get(0).insert(11, " [human]");
  }, "human");
  const syncEnc = encoding.createEncoder();
  encoding.writeVarUint(syncEnc, CHANNEL_BLOCK_YJS_MSG_SYNC);
  syncProtocol.writeUpdate(syncEnc, Y.encodeStateAsUpdate(h2.replicaDoc));
  await h2.session.receive("viewer-1", encoding.toUint8Array(syncEnc));
  assert.equal(h2.session.hasPendingEdits, true);

  let mergedBody = "";
  const closed2 = await h2.session.closeAgentStream({
    ownerId: "chan-stream:canonical-merge",
    finalBody: "### Heading (updated)\n- First item\n- Second item\n\nFooter line",
    commitStream: async ({ convergedBody }) => {
      mergedBody = convergedBody;
      return { entityVersion: 2, body: convergedBody };
    },
  });
  assert.equal(closed2.ok, true);
  assert.match(mergedBody, /### Heading \(updated\)/u);
  assert.match(mergedBody, /Footer line \[human\]/u);

  // Overlapping Human + Agent edit rewriting the exact same heading word still fails closed with edit_conflict_unmerged.
  const h3 = createStreamSession({
    initialBody: "### Heading\n- First item",
    initialVersion: 1,
  });
  await h3.session.ensureLoaded({ id: "user-1", label: "Daniel" });
  h3.attachReplica();
  h3.session.openAgentStream({
    ownerId: "chan-stream:canonical-conflict",
    authorLabel: "antigravity:2",
    mode: "replace",
    baseBody: "### Heading\n- First item",
    initialText: "### AgentTitle\n- First item",
  });
  const h3Heading = h3.replicaDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT).get(0);
  h3.replicaDoc.transact(() => {
    const textNode = h3Heading.get(0);
    textNode.delete(0, textNode.length);
    textNode.insert(0, "HumanTitle");
  }, "human");
  const h3Enc = encoding.createEncoder();
  encoding.writeVarUint(h3Enc, CHANNEL_BLOCK_YJS_MSG_SYNC);
  syncProtocol.writeUpdate(h3Enc, Y.encodeStateAsUpdate(h3.replicaDoc));
  await h3.session.receive("viewer-1", encoding.toUint8Array(h3Enc));
  const closed3 = await h3.session.closeAgentStream({
    ownerId: "chan-stream:canonical-conflict",
    finalBody: "### AgentTitle\n- First item",
    commitStream: async ({ convergedBody }) => ({ entityVersion: 2, body: convergedBody }),
  });
  assert.equal(closed3.ok, false);
  assert.equal(closed3.code, "edit_conflict_unmerged");
  h2.replicaDoc.destroy();
  h3.replicaDoc.destroy();
});
