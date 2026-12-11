import assert from "node:assert/strict";
import { test } from "node:test";
import { CHANNEL_BLOCK_YJS_FRAGMENT, CHANNEL_BLOCK_YJS_MSG_SYNC } from "@xmatrix/protocol";
import { pageDocToMarkdown, pageSchema } from "@xmatrix/protocol/page-document";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { yXmlFragmentToProseMirrorRootNode } from "y-prosemirror";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { ChannelBlockSession } from "../src/channel-block-session.ts";
import {
  parseHumanHibernationAttachment,
  serializeHumanHibernationAttachment,
} from "../src/runtime-transport/human-hibernation.ts";
import { readInstanceLiveDelivery } from "../src/runtime-transport/live-output-delivery.ts";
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

test("PostgresAgentInstancePort routes block_stream_open/delta/close and auto-aborts open streams on disconnect", async () => {
  const published = [];
  const ops = [];
  const noop = async () => undefined;
  const stateFrame = (req, extra) => ({
    type: "channel_block_state",
    channelId: req.channelId,
    blockId: req.blockId,
    ...extra,
  });
  const port = new PostgresAgentInstancePort({
    authenticate: async () => { throw new Error("unused"); },
    messages: { append: async () => ({ sequence: 1 }), acknowledge: noop },
    runtime: { getRun: async () => ({}), transition: async () => ({}) },
    history: { join: noop, leave: noop, replay: noop, history: noop },
    signals: { publish: noop },
    blockStream: {
      open: async (req) => {
        ops.push(`open:${req.blockId}`);
        return { ok: true, stateFrame: stateFrame(req, { entityVersion: 0, liveRev: 1, status: "streaming", body: req.initialText ?? "" }) };
      },
      delta: async (req) => {
        ops.push(`delta:${req.blockId}:${req.seq}`);
        return { ok: true, stateFrame: stateFrame(req, { entityVersion: 0, liveRev: 2, status: "streaming", baseLiveRev: 1, append: req.append }) };
      },
      close: async (req) => {
        ops.push(`close:${req.blockId}`);
        const body = req.finalBody ?? "done";
        return { ok: true, entityVersion: 1, sequence: 9, body, stateFrame: stateFrame(req, { entityVersion: 1, liveRev: 0, status: "persisted", body }) };
      },
      abort: async (req) => {
        ops.push(`abort:${req.blockId}`);
        return { ok: true, stateFrame: stateFrame(req, { entityVersion: 0, liveRev: 3, status: "abandoned" }) };
      },
    },
  });
  port.observeBlockStatePublisher((frame) => published.push(frame));

  const session = {
    principal: {
      agentId: "agent-1",
      agentName: "antigravity",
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
    },
  };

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
  await port.disconnected(session);
  assert.deepEqual(
    ops.filter((entry) => entry.includes("b-orphan")),
    ["open:b-orphan", "abort:b-orphan"],
  );
  assert.equal(published.at(-1)?.blockId, "b-orphan");
  assert.equal(published.at(-1)?.status, "abandoned");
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
    notifyAgents: true,
    reason: "blur",
  });
  assert.equal(noopFlush, null);
  assert.deepEqual(committedBodies, [], "Human blur flush must NEVER commit unclosed AI draft");

  // Even when Human edits their own text and blurs, ONLY Human text commits (0 bytes of AI draft).
  await syncReplicaInsert(h, 9, " + human edit");
  await h.session.flush({
    principal: { id: "user-1", label: "Daniel" },
    notifyAgents: true,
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
  await h1.session.flush({ principal: { id: "user-1", label: "Daniel" }, notifyAgents: true, reason: "blur" });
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
  await h2.session.flush({ principal: { id: "user-1", label: "Daniel" }, notifyAgents: true, reason: "blur" });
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
