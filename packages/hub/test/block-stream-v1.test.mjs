import assert from "node:assert/strict";
import { test } from "node:test";
import { CHANNEL_BLOCK_YJS_FRAGMENT, CHANNEL_BLOCK_YJS_MSG_SYNC } from "@xmatrix/protocol";
import { pageDocToMarkdown, pageSchema } from "@xmatrix/protocol/page-document";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { yXmlFragmentToProseMirrorRootNode } from "y-prosemirror";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { buildBlockStreamCreateCommand } from "../src/channel-block-do-host.ts";
import { ChannelBlockSession } from "../src/channel-block-session.ts";
import { FakeSocket, agentInstanceAttachment, socketFrame } from "./support/runtime-transport.mjs";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import {
  parseHumanHibernationAttachment,
  serializeHumanHibernationAttachment,
} from "../src/runtime-transport/human-hibernation.ts";
import { HumanRuntimeTransport } from "../src/runtime-transport/human-port.ts";
import { InstanceLiveOutbox, readInstanceLiveDelivery } from "../src/runtime-transport/live-output-delivery.ts";
import { ChannelLiveOutput } from "../src/runtime-transport/live-output-watches.ts";
import { PostgresAgentInstancePort } from "../src/runtime-transport/postgres-agent-instance-port.ts";

function createStreamSession({ initialBody = "Initial text", initialVersion = 1 } = {}) {
  const replicaDoc = new Y.Doc();
  const replicaReplies = [];
  let loadCalls = 0;
  let version = initialVersion;
  const applyWireToReplica = (bytes) => {
    const dec = decoding.createDecoder(bytes);
    if (decoding.readVarUint(dec) !== CHANNEL_BLOCK_YJS_MSG_SYNC) return;
    const reply = encoding.createEncoder();
    encoding.writeVarUint(reply, CHANNEL_BLOCK_YJS_MSG_SYNC);
    syncProtocol.readSyncMessage(dec, reply, replicaDoc, "hub");
    if (encoding.length(reply) > 1) replicaReplies.push(encoding.toUint8Array(reply));
  };
  const session = new ChannelBlockSession({
    channelId: "chan-stream",
    blockId: "blk-stream",
    loadBlock: async () => {
      loadCalls += 1;
      return { body: initialBody, entityVersion: version };
    },
    commitBlock: async ({ body }) => {
      version += 1;
      return { entityVersion: version, editedAt: "2026-12-07T18:30:00.000Z", body };
    },
    persist: async () => {},
    clearPersisted: async () => {},
    send: (_id, bytes) => applyWireToReplica(bytes),
    broadcast: (bytes) => applyWireToReplica(bytes),
    close: () => {},
  });
  return {
    session,
    replicaDoc,
    get loadCalls() {
      return loadCalls;
    },
    attachReplica() {
      session.connect({ id: "viewer-1", principal: { id: "user-1", label: "Daniel" }, canEdit: true });
      const step1 = encoding.createEncoder();
      encoding.writeVarUint(step1, CHANNEL_BLOCK_YJS_MSG_SYNC);
      syncProtocol.writeSyncStep1(step1, replicaDoc);
      replicaReplies.push(encoding.toUint8Array(step1));
      while (replicaReplies.length > 0) {
        session.receive("viewer-1", replicaReplies.shift());
      }
    },
    replicaMarkdown() {
      const frag = replicaDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
      return frag.length === 0 ? "" : pageDocToMarkdown(yXmlFragmentToProseMirrorRootNode(frag, pageSchema)).trim();
    },
  };
}

test("Option A unpersisted new block: 0 PG reads during stream, single checkpoint on close (0,k)->(1,0)", async () => {
  const h = createStreamSession();
  h.session.ensureLoadedForCreate();
  assert.equal(h.loadCalls, 0);
  assert.equal(h.session.isUnpersisted, true);
  assert.equal(h.session.currentEntityVersion, 0);

  const opened = h.session.openAgentStream({
    ownerId: "chan-stream:1",
    authorLabel: "antigravity:1",
    mode: "create",
    initialText: "Hello",
    placement: { underMessageId: "parent-1" },
    from: { kind: "agent", identityId: "ag-1", label: "antigravity", userId: "u-1", email: "" },
    since: 1_700_000_000_000,
  });
  assert.equal(opened.ok, true);
  assert.equal(opened.stateFrame?.entityVersion, 0);
  assert.equal(opened.stateFrame?.liveRev, 1);
  assert.equal(opened.stateFrame?.status, "streaming");
  assert.equal(opened.stateFrame?.body, "Hello");
  assert.deepEqual(opened.stateFrame?.placement, { underMessageId: "parent-1" });

  const d1 = h.session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq: 1, append: " world" });
  assert.equal(d1.ok, true);
  assert.equal(d1.stateFrame?.liveRev, 2);
  assert.equal(d1.stateFrame?.baseLiveRev, 1);
  assert.equal(d1.stateFrame?.append, " world");
  assert.equal(d1.stateFrame?.body, undefined);

  const dup = h.session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq: 1, append: " world" });
  assert.equal(dup.ok, true);
  assert.equal(dup.duplicate, true);
  assert.equal(dup.stateFrame, undefined);
  assert.equal(h.session.currentLiveRev, 2);

  const conflict = h.session.applyAgentStreamDelta({ ownerId: "chan-stream:2", seq: 2, append: "!" });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.code, "block_stream_conflict");

  let commitCalls = 0;
  const closed = await h.session.closeAgentStream({
    ownerId: "chan-stream:1",
    commitStream: async ({ isCreate, convergedBody, placement }) => {
      commitCalls += 1;
      assert.equal(isCreate, true);
      assert.equal(convergedBody, "Hello world");
      assert.deepEqual(placement, { underMessageId: "parent-1" });
      return { entityVersion: 1, sequence: 42, body: convergedBody };
    },
  });
  assert.equal(commitCalls, 1);
  assert.equal(closed.ok, true);
  assert.equal(closed.entityVersion, 1);
  assert.equal(closed.sequence, 42);
  assert.equal(closed.stateFrame?.entityVersion, 1);
  assert.equal(closed.stateFrame?.liveRev, 0);
  assert.equal(closed.stateFrame?.status, "persisted");
  assert.equal(closed.stateFrame?.body, "Hello world");
  assert.equal(h.session.isUnpersisted, false);
  assert.equal(h.loadCalls, 0);
  h.replicaDoc.destroy();
});

test("a reconnect must align with the open writer's prefix before deltas can advance it", async () => {
  const h = createStreamSession();
  h.session.ensureLoadedForCreate();
  const ownerId = "chan-stream:1";
  const open = (initialText) => h.session.openAgentStream({ ownerId, authorLabel: "agent", mode: "create", initialText });
  const delta = (seq, append) => h.session.applyAgentStreamDelta({ ownerId, seq, append });
  const first = open("已显示的正文");
  for (const stale of ["", "已显示", "不同的内容"]) {
    assert.equal(open(stale).ok, false);
    assert.equal(delta(1, "的正文").stateFrame, undefined);
    const staleClose = await h.session.closeAgentStream({
      ownerId, finalBody: stale,
      commitStream: async () => ({ entityVersion: 1 }),
    });
    assert.equal(staleClose.ok, false);
    assert.equal(h.session.currentLiveRev, first.stateFrame.liveRev);
  }
  const resumed = open("已显示的正文，继续");
  assert.equal(resumed.stateFrame.body, "已显示的正文，继续");
  assert.ok(resumed.stateFrame.liveRev > first.stateFrame.liveRev);
  assert.equal(resumed.stateFrame.since, first.stateFrame.since);
  assert.equal(delta(1, "写").ok, true);
  assert.equal(delta(1, "写").duplicate, true);
  assert.equal(delta(4, "跳过两段").stateFrame, undefined);
  const closed = await h.session.closeAgentStream({
    ownerId,
    commitStream: async ({ convergedBody }) => ({ entityVersion: 1, body: convergedBody }),
  });
  assert.equal(closed.body, "已显示的正文，继续写");
  h.replicaDoc.destroy();
});

test("Option A unpersisted new block abort emits dominating (0, k+1) abandoned frame with 0 PG writes", () => {
  const h = createStreamSession();
  h.session.ensureLoadedForCreate();
  h.session.openAgentStream({
    ownerId: "chan-stream:1",
    authorLabel: "antigravity:1",
    mode: "create",
    initialText: "Half sentence",
  });
  const aborted = h.session.abortAgentStream({ ownerId: "chan-stream:1" });
  assert.equal(aborted.ok, true);
  assert.equal(aborted.stateFrame?.entityVersion, 0);
  assert.equal(aborted.stateFrame?.liveRev, 2);
  assert.equal(aborted.stateFrame?.status, "abandoned");
  assert.equal(h.session.loaded, false);
  h.replicaDoc.destroy();
});

test("Existing block stream isolates ephemeral AI preview from Human Yjs fragment and rolls back stateFrame on commit error", async () => {
  const h = createStreamSession({ initialBody: "Draft v1", initialVersion: 3 });
  await h.session.ensureLoaded({ id: "user-1", label: "Daniel" });
  h.attachReplica();
  assert.equal(h.replicaMarkdown(), "Draft v1");

  const opened = h.session.openAgentStream({
    ownerId: "chan-stream:1",
    authorLabel: "antigravity:1",
    mode: "replace",
    initialText: "Streaming ",
  });
  assert.equal(opened.ok, true);
  assert.equal(opened.stateFrame?.entityVersion, 3);
  assert.equal(opened.stateFrame?.liveRev, 1);
  assert.equal(opened.stateFrame?.body, "Streaming ");
  assert.equal(h.replicaMarkdown(), "Draft v1", "unclosed AI stream must never pollute Human Y.XmlFragment");

  const d1 = h.session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq: 1, append: "update" });
  assert.equal(d1.ok, true);
  assert.equal(d1.stateFrame?.append, "update");
  assert.equal(h.replicaMarkdown(), "Draft v1", "AI stream delta must stay isolated from Human Y.XmlFragment");

  const failed = await h.session.closeAgentStream({
    ownerId: "chan-stream:1",
    commitStream: async () => {
      throw Object.assign(new Error("Unread messages"), { code: "unread_messages_present" });
    },
  });
  assert.equal(failed.ok, false);
  assert.equal(failed.code, "unread_messages_present");
  assert.equal(failed.stateFrame?.entityVersion, 3);
  assert.equal(failed.stateFrame?.liveRev, 3);
  assert.equal(failed.stateFrame?.status, "persisted");
  assert.equal(failed.stateFrame?.body, "Draft v1");
  assert.equal(h.replicaMarkdown(), "Draft v1");
  h.replicaDoc.destroy();
});

test("ChannelLiveOutput folds channel_block_state deltas into focus snapshot and clears on persisted", async () => {
  const delivered = [];
  const live = new ChannelLiveOutput({
    want: () => {},
    deliverLocal: (userId, frames) => delivered.push({ userId, frames }),
  });
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "u-1" }, 1_000);

  live.publishBlockState({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "b-1",
    entityVersion: 0,
    liveRev: 1,
    status: "streaming",
    body: "Alpha",
    since: 1_000,
  }, 1_010);
  live.publishBlockState({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "b-1",
    entityVersion: 0,
    liveRev: 2,
    status: "streaming",
    baseLiveRev: 1,
    append: " Beta",
  }, 1_020);
  live.publishBlockState({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "b-1",
    entityVersion: 0,
    liveRev: 1,
    status: "streaming",
    body: "Stale",
  }, 1_030);

  const replay = live.snapshotFrames("ch-1", 1_050);
  assert.equal(replay.length, 1);
  assert.equal(replay[0].type, "channel_block_state");
  assert.equal(replay[0].liveRev, 2);
  assert.equal(replay[0].body, "Alpha Beta");

  live.publishBlockState({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "b-1",
    entityVersion: 1,
    liveRev: 0,
    status: "persisted",
    body: "Alpha Beta",
  }, 1_060);
  assert.deepEqual(live.snapshotFrames("ch-1", 1_070), []);

  const parsedBatch = await readInstanceLiveDelivery(new Request("https://relay-runtime/internal/product/instance-live", {
    method: "POST",
    body: JSON.stringify({
      userId: "u-2",
      frames: [
        {
          type: "channel_block_state",
          channelId: "ch-1",
          blockId: "b-1",
          entityVersion: 0,
          liveRev: 2,
          status: "streaming",
          baseLiveRev: 1,
          append: " Beta",
        },
      ],
    }),
  }));
  assert.ok(parsedBatch);
  assert.equal(parsedBatch.frames.length, 1);
  assert.equal(parsedBatch.frames[0].type, "channel_block_state");
});

test("Human hibernation attachment preserves blockStream capability flag", () => {
  const serialized = serializeHumanHibernationAttachment({
    user: { id: "u-1", email: "d@example.com", name: "Daniel" },
    connectedAt: "2026-12-07T18:00:00.000Z",
    lastSeenAt: "2026-12-07T18:00:00.000Z",
    focusedChannelId: "ch-1",
    blockStream: true,
  });
  const restored = parseHumanHibernationAttachment(serialized);
  assert.ok(restored);
  assert.equal(restored.session.blockStream, true);
});

function createAgentStreamTestPort({ blockStream, disconnectStreamAbortGraceMs }) {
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

function createAgentStreamTestSession(agentName = "antigravity") {
  return {
    principal: {
      agentId: "agent-1",
      agentName,
      ownerUserId: "user-1",
      spaceId: "space-1",
      channelId: "ch-1",
      runId: "run-1",
      executionKey: "exec-1",
    },
    run: {
      runId: "run-1",
      channelId: "ch-1",
      instanceId: "ch-1:1",
      channelInstanceId: "1",
      instanceStatus: "busy",
      connectionVersion: 1,
    },
  };
}

function buildStateFrame(req, extra) {
  return { type: "channel_block_state", channelId: req.channelId, blockId: req.blockId, ...extra };
}

test("disconnect releases the writer and its replay snapshot without erasing the reader's preview", async () => {
  const published = [];
  const ops = [];
  const port = createAgentStreamTestPort({
    disconnectStreamAbortGraceMs: 0,
    blockStream: {
      open: async (req) => {
        ops.push(`open:${req.blockId}`);
        return { ok: true, stateFrame: buildStateFrame(req, { entityVersion: 0, liveRev: 1, status: "streaming", body: req.initialText ?? "" }) };
      },
      delta: async (req) => {
        ops.push(`delta:${req.blockId}:${req.seq}`);
        return { ok: true, stateFrame: buildStateFrame(req, { entityVersion: 0, liveRev: 2, status: "streaming", baseLiveRev: 1, append: req.append }) };
      },
      close: async (req) => {
        ops.push(`close:${req.blockId}`);
        const body = req.finalBody ?? "done";
        return { ok: true, entityVersion: 1, sequence: 9, body, stateFrame: buildStateFrame(req, { entityVersion: 1, liveRev: 0, status: "persisted", body }) };
      },
      abort: async (req) => {
        ops.push(`abort:${req.blockId}`);
        return { ok: true, stateFrame: buildStateFrame(req, { entityVersion: 0, liveRev: 3, status: "abandoned" }) };
      },
    },
  });
  const live = new ChannelLiveOutput({
    want: () => {},
    deliverLocal: (_userId, frames) => published.push(...frames),
  });
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "user-1" });
  port.observeBlockStatePublisher(
    (frame) => live.publishBlockState(frame),
    (channelId, blockId) => live.forgetBlockState(channelId, blockId),
  );

  const session = createAgentStreamTestSession("antigravity");

  const openRes = await port.execute(session, {
    type: "block_stream_open",
    requestId: "r-open",
    channelId: "ch-1",
    blockId: "b-closed",
    mode: "create",
    initialText: "Hi",
  });
  assert.equal(openRes?.type, "block_stream_result");
  assert.equal(openRes?.ok, true);
  await port.execute(session, {
    type: "block_stream_delta",
    channelId: "ch-1",
    blockId: "b-closed",
    seq: 1,
    append: "!",
  });
  const closeRes = await port.execute(session, {
    type: "block_stream_close",
    requestId: "r-close",
    channelId: "ch-1",
    blockId: "b-closed",
    finalBody: "Hi!",
  });
  assert.equal(closeRes?.ok, true);
  assert.equal(closeRes?.entityVersion, 1);
  assert.equal(closeRes?.sequence, 9);

  await port.execute(session, {
    type: "block_stream_open",
    channelId: "ch-1",
    blockId: "b-orphan",
    mode: "create",
    initialText: "Interrupted",
  });
  assert.equal(live.snapshotFrames("ch-1").at(-1)?.body, "Interrupted");
  await port.disconnected(session);
  assert.deepEqual(
    ops.filter((entry) => entry.includes("b-orphan")),
    ["open:b-orphan", "abort:b-orphan"],
  );
  assert.equal(published.at(-1)?.blockId, "b-orphan");
  assert.equal(published.at(-1)?.body, "Interrupted");
  assert.deepEqual(live.snapshotFrames("ch-1"), []);
});

async function syncReplicaInsert(h, offset, text) {
  h.replicaDoc.transact(() => {
    const frag = h.replicaDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
    frag.get(0).get(0).insert(offset, text);
  });
  const syncEnc = encoding.createEncoder();
  encoding.writeVarUint(syncEnc, CHANNEL_BLOCK_YJS_MSG_SYNC);
  syncProtocol.writeUpdate(syncEnc, Y.encodeStateAsUpdate(h.replicaDoc));
  await h.session.receive("viewer-1", encoding.toUint8Array(syncEnc));
}

test("Phase 2 openAgentStream/abortAgentStream/closeAgentStream preserve dirty Human edits without wipes or baked stream residue", async () => {
  const h = createStreamSession({ initialBody: "Line 1\n\nLine 2", initialVersion: 2 });
  await h.session.ensureLoaded({ id: "user-1", label: "Daniel" });
  h.attachReplica();

  // Human edits Line 1 locally (dirty, uncommitted).
  await syncReplicaInsert(h, 6, " [human]");
  assert.equal(h.session.currentMarkdown(), "Line 1 [human]\n\nLine 2");

  // 1) Agent opens replace stream with empty initialText -> MUST NOT wipe Human's dirty edits!
  const opened = h.session.openAgentStream({
    ownerId: "chan-stream:1",
    authorLabel: "codex:1",
    mode: "replace",
    baseBody: "Line 1\n\nLine 2",
    initialText: "",
  });
  assert.equal(opened.ok, true);
  assert.equal(h.session.currentMarkdown(), "Line 1 [human]\n\nLine 2");

  // 2) Agent streams delta onto Line 2, then ABORTS -> exact Human pre-stream text is restored (zero AI residue)!
  const delta = h.session.applyAgentStreamDelta({
    ownerId: "chan-stream:1",
    seq: 1,
    append: "Line 1\n\nLine 2 (AI draft)",
  });
  assert.equal(delta.ok, true);
  const aborted = h.session.abortAgentStream({ ownerId: "chan-stream:1" });
  assert.equal(aborted.ok, true);
  assert.equal(h.session.currentMarkdown(), "Line 1 [human]\n\nLine 2");
  assert.equal(h.session.hasPendingEdits, true);

  // 3) Agent reopens, edits Line 2, and CLOSES -> converged commit preserves Human's Line 1 AND Agent's Line 2!
  h.session.openAgentStream({
    ownerId: "chan-stream:1",
    authorLabel: "codex:1",
    mode: "replace",
    baseBody: "Line 1\n\nLine 2",
    initialText: "Line 1\n\nLine 2 finalized",
  });
  let committedBody = "";
  const closed = await h.session.closeAgentStream({
    ownerId: "chan-stream:1",
    finalBody: "Line 1\n\nLine 2 finalized",
    commitStream: async ({ convergedBody }) => {
      committedBody = convergedBody;
      return { entityVersion: 3, body: convergedBody };
    },
  });
  assert.equal(closed.ok, true);
  assert.equal(committedBody, "Line 1 [human]\n\nLine 2 finalized");
  h.replicaDoc.destroy();
});

test("Phase 2 (#110-1): Human blur flush during open Agent append stream NEVER persists unclosed AI draft", async () => {
  const committedBodies = [];
  const h = createStreamSession({ initialBody: "User body", initialVersion: 1 });
  const origCommit = h.session["ports"].commitBlock;
  h.session["ports"].commitBlock = async (input) => {
    committedBodies.push(input.body);
    return origCommit(input);
  };
  await h.session.ensureLoaded({ id: "user-1", label: "Daniel" });
  h.attachReplica();

  // Agent opens append stream with unclosed draft.
  const opened = h.session.openAgentStream({
    ownerId: "chan-stream:1",
    authorLabel: "codex:1",
    mode: "append",
    initialText: "UNCLOSED_AI_DRAFT",
  });
  assert.equal(opened.ok, true);
  assert.equal(h.session.currentMarkdown(), "User body");

  // Human did NOT edit and triggers blur flush -> 0 commits, ZERO AI draft written!
  const noopFlush = await h.session.flush({
    principal: { id: "user-1", label: "Daniel" },
    reason: "blur",
  });
  assert.equal(noopFlush, null);
  assert.deepEqual(committedBodies, [], "Human blur flush must NEVER commit unclosed AI draft");

  // Even when Human edits their own text and blurs, ONLY Human text commits (0 bytes of AI draft).
  await syncReplicaInsert(h, 9, " + human edit");
  await h.session.flush({
    principal: { id: "user-1", label: "Daniel" },
    reason: "blur",
  });
  assert.deepEqual(committedBodies, ["User body + human edit"]);

  // Agent aborts stream -> Human edit stays persisted cleanly and zero AI residue exists.
  const aborted = h.session.abortAgentStream({ ownerId: "chan-stream:1" });
  assert.equal(aborted.ok, true);
  assert.equal(h.session.currentMarkdown(), "User body + human edit");
  h.replicaDoc.destroy();
});

test("Phase 2 (#115-1): Human saves first (dirty=false), Agent closes append/replace stream without clobbering saved Human text", async () => {
  // 1) Append stream: Human edits & SAVES (`dirty === false`) before Agent closes append stream.
  const h1 = createStreamSession({ initialBody: "First paragraph.", initialVersion: 1 });
  await h1.session.ensureLoaded({ id: "user-1", label: "Daniel" });
  h1.attachReplica();
  h1.session.openAgentStream({
    ownerId: "chan-stream:append",
    authorLabel: "codex:1",
    mode: "append",
    initialText: "Agent paragraph.",
  });
  await syncReplicaInsert(h1, 0, "Human changed: ");
  await h1.session.flush({ principal: { id: "user-1", label: "Daniel" }, reason: "blur" });
  assert.equal(h1.session.hasPendingEdits, false);
  assert.equal(h1.session.currentMarkdown(), "Human changed: First paragraph.");

  let appendCommitArgs = null;
  const closedAppend = await h1.session.closeAgentStream({
    ownerId: "chan-stream:append",
    finalBody: "Agent paragraph.",
    commitStream: async (args) => {
      appendCommitArgs = args;
      return { entityVersion: 3, body: args.convergedBody };
    },
  });
  assert.equal(closedAppend.ok, true);
  assert.equal(appendCommitArgs.baseBody, "Human changed: First paragraph.");
  assert.equal(appendCommitArgs.convergedBody, "Human changed: First paragraph.\n\nAgent paragraph.");
  h1.replicaDoc.destroy();

  // 2) Replace stream overlapping the SAME paragraph Human already saved -> fails closed with edit_conflict_unmerged!
  const h2 = createStreamSession({ initialBody: "First paragraph.", initialVersion: 1 });
  await h2.session.ensureLoaded({ id: "user-1", label: "Daniel" });
  h2.attachReplica();
  h2.session.openAgentStream({
    ownerId: "chan-stream:replace",
    authorLabel: "codex:1",
    mode: "replace",
    baseBody: "First paragraph.",
    initialText: "Agent rewrote first paragraph.",
  });
  await syncReplicaInsert(h2, 0, "Human changed: ");
  await h2.session.flush({ principal: { id: "user-1", label: "Daniel" }, reason: "blur" });
  assert.equal(h2.session.hasPendingEdits, false);

  let replaceCommitCalls = 0;
  const closedOverlap = await h2.session.closeAgentStream({
    ownerId: "chan-stream:replace",
    finalBody: "Agent rewrote first paragraph.",
    commitStream: async (args) => {
      replaceCommitCalls += 1;
      return { entityVersion: 3, body: args.convergedBody };
    },
  });
  assert.equal(closedOverlap.ok, false);
  assert.equal(closedOverlap.code, "edit_conflict_unmerged");
  assert.equal(replaceCommitCalls, 0, "overlapping stale Agent replace must not overwrite saved Human edit");
  assert.equal(h2.session.currentMarkdown(), "Human changed: First paragraph.");
  h2.replicaDoc.destroy();
});

test("AgentInstanceRuntimeTransport fast-lanes block_stream and live_output ahead of blocked channel_activity and drains before close", async () => {
  let releaseActivity;
  const activityBlocked = new Promise((resolve) => { releaseActivity = resolve; });
  let releaseCloseStream;
  const closeStreamBlocked = new Promise((resolve) => { releaseCloseStream = resolve; });
  const events = [];
  const liveFrames = [];
  const sent = [];
  const ws = {
    readyState: 1,
    send: (raw) => sent.push(JSON.parse(raw)),
    close: () => {},
  };

  const transport = new AgentInstanceRuntimeTransport(
    {
      authenticate: async () => ({
        principal: {
          ownerUserId: "u-1",
          agentId: "ch-1:1",
          agentName: "antigravity",
          spaceId: "sp-1",
          runId: "run-1",
          executionKey: "exec-1",
          channelId: "ch-1",
          machineId: "m-1",
          hostId: "h-1",
        },
        run: {
          runId: "run-1",
          agentId: "ch-1:1",
          instanceId: "ch-1:1",
          executionKey: "exec-1",
          channelId: "ch-1",
          machineId: "m-1",
          hostId: "h-1",
          status: "running",
          instanceStatus: "busy",
          connectionVersion: 1,
        },
        connected: {
          type: "agent_instance_connected",
          agent: { id: "ch-1:1", name: "antigravity", agentType: "antigravity", status: "online" },
          peers: [],
        },
      }),
      refresh: async (_token, session) => session.principal,
      execute: async (_session, message) => {
        events.push(`start:${message.type}`);
        if (message.type === "channel_activity") {
          await activityBlocked;
        } else if (message.type === "block_stream_close") {
          await closeStreamBlocked;
        }
        events.push(`end:${message.type}`);
        return undefined;
      },
      disconnected: async () => {
        events.push("disconnected");
      },
    },
    undefined,
    undefined,
    undefined,
    undefined,
    {
      frame: (_session, message) => { liveFrames.push(message); },
      wantedForMs: () => 60_000,
    },
  );

  transport.accept(ws);
  await transport.handleFrame(ws, JSON.stringify({
    type: "agent_instance_connect",
    token: "tok",
    identityId: "ch-1:1",
    name: "antigravity",
    runtime: { kind: "antigravity", clientVersion: "5.1.5", protocolVersion: 2 },
    runContext: { runId: "run-1", executionKey: "exec-1", autoJoinChannelId: "ch-1", machineId: "m-1", hostId: "h-1" },
  }));
  assert.equal(transport.controller.socket.isConnected(ws), true, "agent socket must be connected");

  // 1) Start a slow PostgreSQL-backed channel_activity frame that blocks sockets.ordered.
  const activityPromise = transport.handleFrame(ws, JSON.stringify({
    type: "channel_activity",
    channelId: "ch-1",
    messageId: "work-1",
    activity: { kind: "work", startedAt: "2026-12-12T17:00:00Z", endedAt: "2026-12-12T17:00:01Z", steps: [] },
  }));

  // 2) Send live_output + block_stream_open + block_stream_delta while channel_activity is STILL blocked.
  await transport.handleFrame(ws, JSON.stringify({
    type: "live_output",
    channelId: "ch-1",
    seq: 1,
    segmentId: "seg-1",
    state: "writing",
  }));
  assert.equal(liveFrames.length, 1, "live_output must bypass blocked sockets.ordered");

  await transport.handleFrame(ws, JSON.stringify({
    type: "block_stream_open",
    channelId: "ch-1",
    blockId: "blk-1",
    mode: "create",
    initialText: "第一行",
  }));
  await transport.handleFrame(ws, JSON.stringify({
    type: "block_stream_delta",
    channelId: "ch-1",
    blockId: "blk-1",
    seq: 1,
    append: "续写",
  }));
  assert.deepEqual(
    events,
    [
      "start:channel_activity",
      "start:block_stream_open",
      "end:block_stream_open",
      "start:block_stream_delta",
      "end:block_stream_delta",
    ],
    "block_stream_open and delta must execute in strict FIFO order without waiting behind channel_activity",
  );

  // 3) Start a slow block_stream_close and trigger handleClose: disconnect must wait for block_stream_close to settle.
  const closeStreamPromise = transport.handleFrame(ws, JSON.stringify({
    type: "block_stream_close",
    requestId: "req-close",
    channelId: "ch-1",
    blockId: "blk-1",
    finalBody: "第一行续写",
  }));
  await new Promise((resolve) => setImmediate(resolve));
  const closeBeforeActivity = events.includes("start:block_stream_close");
  releaseActivity();
  await activityPromise;
  const socketClosePromise = transport.handleClose(ws, 1000, "done", true);
  await Promise.resolve();
  assert.equal(events.includes("disconnected"), false, "disconnected must wait for in-flight block_stream_close");
  releaseCloseStream();
  await Promise.all([closeStreamPromise, socketClosePromise]);
  assert.ok(events.indexOf("end:block_stream_close") < events.indexOf("disconnected"));
  assert.equal(closeBeforeActivity, false, "only previews bypass activity writes, the durable close must stay ordered");
});

test("ChannelLiveOutput flushes first visible channel_block_state immediately across cells without wasting fast path on empty open", () => {
  const immediateDeliveries = [];
  const batchedDeliveries = [];
  const live = new ChannelLiveOutput({
    want: () => {},
    deliverLocal: () => {},
    remote: {
      holds: (userId) => userId === "remote-user",
      deliver: (userId, encoded) => batchedDeliveries.push({ userId, frame: JSON.parse(encoded) }),
      deliverImmediate: (userId, encodedFrames) =>
        immediateDeliveries.push({ userId, frames: encodedFrames.map((f) => JSON.parse(f)) }),
    },
  });
  live.grant({ channelId: "ch-1", spaceId: "sp-1", userId: "remote-user" }, 1_000, { skipDeliver: true });

  // Empty open shell stays batched so it never burns the immediate flush before real text arrives.
  live.publishBlockState({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "b-empty-open",
    entityVersion: 0,
    liveRev: 1,
    status: "streaming",
    body: "",
  }, 1_010);
  assert.equal(immediateDeliveries.length, 0);
  assert.equal(batchedDeliveries.length, 1);

  // First non-empty visible text flushes immediately across cells.
  live.publishBlockState({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "b-empty-open",
    entityVersion: 0,
    liveRev: 2,
    status: "streaming",
    baseLiveRev: 1,
    append: "首行正文",
  }, 1_020);
  assert.equal(immediateDeliveries.length, 1);
  assert.equal(immediateDeliveries[0].frames[0].append, "首行正文");

  // Steady-state delta stays batched.
  live.publishBlockState({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "b-empty-open",
    entityVersion: 0,
    liveRev: 3,
    status: "streaming",
    baseLiveRev: 2,
    append: "继续",
  }, 1_030);
  assert.equal(immediateDeliveries.length, 1);
  assert.equal(batchedDeliveries.length, 2);

  // Terminal persisted frame flushes immediately.
  live.publishBlockState({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "b-empty-open",
    entityVersion: 1,
    liveRev: 0,
    status: "persisted",
    body: "首行正文继续",
  }, 1_040);
  assert.equal(immediateDeliveries.length, 2);
  assert.equal(immediateDeliveries[1].frames[0].status, "persisted");
});

test("a preview cannot overtake a pending session refresh or run after unregister", async () => {
  const refreshing = Promise.withResolvers();
  const seen = [];
  const transport = new AgentInstanceRuntimeTransport({
    async refresh(_token, session) {
      seen.push("refresh");
      await refreshing.promise;
      return session.principal;
    },
    async execute(_session, message) { seen.push(message.type); },
  });
  const ws = new FakeSocket();
  assert.equal(transport.rehydrate(ws, agentInstanceAttachment()), true);
  const send = (type, extra) => transport.handleFrame(ws, socketFrame(type, extra));
  const open = (blockId) => send("block_stream_open", { channelId: "channel-1", mode: "create", blockId, initialText: "Hello" });
  const pending = [send("refresh_auth", { token: "fixture" }), open("first"), send("unregister"), open("late")];
  await new Promise((resolve) => setImmediate(resolve));
  const beforeRefresh = [...seen];
  refreshing.resolve();
  await Promise.all(pending);
  assert.deepEqual(beforeRefresh, ["refresh"]);
  assert.deepEqual(seen, ["refresh", "block_stream_open", "unregister"]);
});

test("streaming deltas carry a periodic full-body keyframe so a viewer that missed frames heals before close", async () => {
  const { BLOCK_STREAM_KEYFRAME_REVS, blockStreamKeyframeDue } = await import("../src/channel-block-session.ts");
  assert.equal(blockStreamKeyframeDue({ sinceKeyframeMs: 999, revsSinceKeyframe: 1 }), false);
  assert.equal(blockStreamKeyframeDue({ sinceKeyframeMs: 1_000, revsSinceKeyframe: 1 }), true);
  assert.equal(blockStreamKeyframeDue({ sinceKeyframeMs: 0, revsSinceKeyframe: BLOCK_STREAM_KEYFRAME_REVS }), true);

  const h = createStreamSession();
  h.session.ensureLoadedForCreate();
  const opened = h.session.openAgentStream({
    ownerId: "chan-stream:1",
    authorLabel: "antigravity:1",
    mode: "create",
    initialText: "a",
    from: { kind: "agent", identityId: "ag-1", label: "antigravity", userId: "u-1", email: "" },
  });
  assert.equal(opened.ok, true);
  let expected = "a";
  const kinds = [];
  for (let seq = 1; seq <= BLOCK_STREAM_KEYFRAME_REVS * 2; seq += 1) {
    expected += "b";
    const step = h.session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq, append: "b" });
    assert.equal(step.ok, true);
    if (typeof step.stateFrame?.body === "string") {
      kinds.push("full");
      assert.equal(step.stateFrame.body, expected);
      assert.equal(step.stateFrame.append, undefined);
    } else {
      kinds.push("delta");
    }
  }
  assert.equal(kinds.filter((kind) => kind === "full").length, 2);
  assert.equal(kinds[BLOCK_STREAM_KEYFRAME_REVS - 1], "full");
});

test("PostgresAgentInstancePort defers disconnect abort across transient WS reconnect, aborts on grace expiry or unregister, and self-heals DO eviction with dominating minLiveRev", async () => {
  const published = [];
  const openCalls = [];
  const abortCalls = [];
  const noop = async () => undefined;
  let doAlive = true;
  let liveRev = 0;
  let doBody = "";
  const port = createAgentStreamTestPort({
    disconnectStreamAbortGraceMs: 60,
    blockStream: {
      open: async (req) => {
        openCalls.push(req);
        doAlive = true;
        liveRev = Math.max(liveRev, req.minLiveRev ?? 0) + 1;
        doBody = req.initialText ?? "";
        return {
          ok: true,
          stateFrame: buildStateFrame(req, { entityVersion: 0, liveRev, status: "streaming", body: doBody }),
        };
      },
      delta: async (req) => {
        if (!doAlive) {
          return { ok: false, code: "block_stream_not_open", error: "No active stream" };
        }
        const prev = liveRev;
        liveRev += 1;
        doBody += req.append;
        return {
          ok: true,
          stateFrame: buildStateFrame(req, { entityVersion: 0, liveRev, status: "streaming", baseLiveRev: prev, append: req.append }),
        };
      },
      close: async (req) => {
        if (!doAlive) {
          return { ok: false, code: "block_stream_not_open", error: "No active stream" };
        }
        const body = req.finalBody ?? doBody;
        doAlive = false;
        return {
          ok: true,
          entityVersion: 1,
          sequence: 12,
          body,
          stateFrame: buildStateFrame(req, { entityVersion: 1, liveRev: 0, status: "persisted", body }),
        };
      },
      abort: async (req) => {
        abortCalls.push(req.blockId);
        doAlive = false;
        liveRev += 1;
        return {
          ok: true,
          stateFrame: buildStateFrame(req, { entityVersion: 0, liveRev, status: "abandoned" }),
        };
      },
    },
  });
  port.observeBlockStatePublisher((frame) => published.push(frame), () => {});

  const session = createAgentStreamTestSession("codex");

  // 1) Open + delta, then transient WS disconnect followed by fast reconnect within grace window -> zero abort!
  await port.execute(session, {
    type: "block_stream_open",
    channelId: "ch-1",
    blockId: "b-heal",
    mode: "create",
    initialText: "第一段",
  });
  await port.execute(session, {
    type: "block_stream_delta",
    channelId: "ch-1",
    blockId: "b-heal",
    seq: 1,
    append: "第二段",
  });
  await port.disconnected(session);
  assert.deepEqual(abortCalls, [], "transient disconnect must not immediately abort active block stream");

  // Reconnect cancels grace timer.
  await port.connected(session, noop);
  await new Promise((resolve) => setTimeout(resolve, 90));
  assert.deepEqual(abortCalls, [], "reconnect within grace window must cancel pending stream abort");

  // 2) Simulate block DO eviction mid-stream (`doAlive = false`, fresh DO resets liveRev to 0).
  const revBeforeEviction = published.at(-1).liveRev;
  doAlive = false;
  liveRev = 0;
  await port.execute(session, {
    type: "block_stream_delta", channelId: "ch-1", blockId: "b-heal", seq: 9, append: "missing base",
  });
  assert.equal(published.at(-1).liveRev, revBeforeEviction);
  await port.execute(session, {
    type: "block_stream_delta",
    channelId: "ch-1",
    blockId: "b-heal",
    seq: 2,
    append: "第三段",
  });
  assert.equal(openCalls.length, 2, "block_stream_not_open on delta must transparently reopen DO");
  assert.equal(openCalls[1].minLiveRev, revBeforeEviction);
  assert.equal(openCalls[1].initialSeq, 2);
  assert.equal(published.at(-1).body, "第一段第二段第三段");
  assert.ok(published.at(-1).liveRev > revBeforeEviction, "reopened DO frame must strictly dominate prior liveRev");

  // 3) Simulate another DO eviction right before close -> close self-heals via reopen + close!
  doAlive = false;
  liveRev = 0;
  const closed = await port.execute(session, {
    type: "block_stream_close",
    requestId: "r-heal-close",
    channelId: "ch-1",
    blockId: "b-heal",
    finalBody: "第一段第二段第三段终稿",
  });
  assert.equal(closed?.ok, true);
  assert.equal(closed?.entityVersion, 1);
  assert.equal(published.at(-1).status, "persisted");
  assert.equal(published.at(-1).body, "第一段第二段第三段终稿");

  // 4) Timeout frees the DO but cannot tell current readers to remove their row.
  await port.execute(session, {
    type: "block_stream_open",
    channelId: "ch-1",
    blockId: "b-expire",
    mode: "create",
    initialText: "Lost agent",
  });
  await port.disconnected(session);
  assert.deepEqual(abortCalls, []);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(abortCalls, ["b-expire"]);
  assert.equal(published.at(-1).blockId, "b-expire");
  assert.equal(published.at(-1).status, "streaming");
  assert.equal(published.at(-1).body, "Lost agent");

  // 5) Explicit unregister aborts immediately without waiting for grace period.
  await port.execute(session, {
    type: "block_stream_open",
    channelId: "ch-1",
    blockId: "b-unreg",
    mode: "create",
    initialText: "Stopping",
  });
  await port.execute(session, { type: "unregister", requestId: "r-unreg" });
  assert.deepEqual(abortCalls, ["b-expire", "b-unreg"]);
  assert.equal(published.at(-1).blockId, "b-unreg");
  assert.equal(published.at(-1).status, "abandoned");
});

test("ChannelBlockSession.openAgentStream respects minLiveRev so reopened DO strictly dominates viewers", () => {
  const h = createStreamSession();
  h.session.ensureLoadedForCreate();
  const opened = h.session.openAgentStream({
    ownerId: "chan-stream:1",
    authorLabel: "antigravity:1",
    mode: "create",
    initialText: "Recovered body",
    minLiveRev: 17,
    initialSeq: 6,
  });
  assert.equal(opened.ok, true);
  assert.equal(opened.stateFrame?.liveRev, 18);
  assert.equal(opened.stateFrame?.body, "Recovered body");
  const next = h.session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq: 7, append: " continues" });
  assert.equal(next.stateFrame?.liveRev, 19);
  h.replicaDoc.destroy();
});

test("HumanRuntimeTransport promotes focusedChannelId immediately on fast replay/grantLiveWatch before slow PG focus completes", async () => {
  const focusDeferred = Promise.withResolvers();
  const ws = new FakeSocket();
  const transport = new HumanRuntimeTransport(
    {
      authenticate: async () => ({
        user: { id: "u-1", email: "daniel@example.com", name: "Daniel" },
        connected: {
          type: "human_connected",
          user: { id: "u-1", email: "daniel@example.com", name: "Daniel" },
          capabilities: ["block_stream_v1", "instance_live"],
        },
      }),
      focusChannel: async () => {
        await focusDeferred.promise;
        return undefined;
      },
      disconnected: async () => {},
    },
    {
      onFastFocusReplay: ({ send }) => {
        send({
          type: "channel_block_state",
          channelId: "ch-1",
          blockId: "b-1",
          entityVersion: 0,
          liveRev: 1,
          status: "streaming",
          body: "Snapshot",
        });
        return true;
      },
    },
  );
  transport.accept(ws);
  await transport.handleFrame(ws, JSON.stringify({
    type: "human_connect",
    token: "tok",
    device: {
      client: "web",
      version: "5.1.6",
      protocolVersion: 2,
      capabilities: ["block_stream_v1", "instance_live"],
    },
  }));

  // Start slow focusChannel (simulating 500ms PG read under multi-AI load).
  const focusPromise = transport.handleFrame(ws, JSON.stringify({
    type: "user_focus_channel",
    channelId: "ch-1",
  }));
  await new Promise((resolve) => setImmediate(resolve));

  // While backend.focusChannel is still awaiting PG, a live delta arrives for ch-1.
  // Because onFastFocusReplay already confirmed access & promoted focusedChannelId, the delta MUST be delivered!
  transport.deliverInstanceLive("u-1", [{
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "b-1",
    entityVersion: 0,
    liveRev: 2,
    status: "streaming",
    baseLiveRev: 1,
    append: " + live delta",
  }]);
  const blockFrames = ws.sent.filter((f) => f.type === "channel_block_state");
  assert.equal(blockFrames.length, 2);
  assert.equal(blockFrames[1].liveRev, 2);
  assert.equal(blockFrames[1].append, " + live delta");

  focusDeferred.resolve();
  await focusPromise;
});

test("InstanceLiveOutbox evicts non-block-state telemetry instead of dropping channel_block_state under multi-AI burst", async () => {
  const deliveredBatches = [];
  const tasks = [];
  const outbox = new InstanceLiveOutbox(
    async (_userId, body) => {
      deliveredBatches.push(JSON.parse(body));
    },
    (task) => tasks.push(task),
    5,
  );

  // Fill batch to the 64-frame cap with noisy working_presence / instance_live frames from many AIs.
  for (let i = 0; i < 64; i += 1) {
    assert.equal(outbox.add("u-1", JSON.stringify({
      type: "instance_live",
      channelId: "ch-1",
      instanceId: `inst-${i}`,
      seq: i,
    })), true);
  }
  // Now enqueue a critical channel_block_state frame beyond the 64 cap.
  assert.equal(outbox.add("u-1", JSON.stringify({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "b-important",
    entityVersion: 0,
    liveRev: 12,
    status: "streaming",
    body: "Must not be dropped",
  })), true);

  await Promise.all(tasks);
  assert.equal(deliveredBatches.length, 1);
  assert.equal(deliveredBatches[0].frames.length, 64);
  const retained = deliveredBatches[0].frames.find((f) => f.type === "channel_block_state");
  assert.ok(retained, "channel_block_state must survive multi-AI burst by evicting non-block telemetry");
  assert.equal(retained.blockId, "b-important");
  assert.equal(retained.body, "Must not be dropped");
});

test("buildBlockStreamCreateCommand persists placement.afterMessageId in both command and residual so inline comment replies stay hosted after reload", () => {
  const afterCmd = buildBlockStreamCreateCommand({
    baseCommand: {
      commandId: "cmd-1",
      messageId: "reply-18",
      channelId: "ch-1",
      residual: { appMetadata: { source: "stream" } },
    },
    convergedBody: "非常对，我立刻改掉。",
    placement: { afterMessageId: "comment-reply-16", replyToMessageId: "origin-1" },
  });
  assert.equal(afterCmd.body, "非常对，我立刻改掉。");
  assert.equal(afterCmd.afterMessageId, "comment-reply-16");
  assert.equal(afterCmd.underMessageId, undefined);
  assert.deepEqual(afterCmd.residual, {
    appMetadata: { source: "stream" },
    replyToMessageId: "origin-1",
    afterMessageId: "comment-reply-16",
  });

  const underCmd = buildBlockStreamCreateCommand({
    baseCommand: { commandId: "cmd-2", messageId: "child-1", channelId: "ch-1" },
    convergedBody: "Top-level child reply",
    placement: { underMessageId: "parent-1" },
  });
  assert.equal(underCmd.underMessageId, "parent-1");
  assert.equal(underCmd.afterMessageId, undefined);
  assert.equal(underCmd.residual, undefined);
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
