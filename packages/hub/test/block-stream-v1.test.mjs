import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_MSG_AWARENESS,
  CHANNEL_BLOCK_YJS_MSG_NOTICE,
  CHANNEL_BLOCK_YJS_MSG_SYNC,
} from "@xmatrix/protocol";
import {
  markdownToPageDoc,
  pageDocToMarkdown,
  pageSchema,
} from "@xmatrix/protocol/page-document";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { updateYFragment, yXmlFragmentToProseMirrorRootNode } from "y-prosemirror";
import * as awarenessProtocol from "y-protocols/awareness";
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

function readClientMarkdown(doc) {
  const fragment = doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  if (fragment.length === 0) return "";
  return pageDocToMarkdown(yXmlFragmentToProseMirrorRootNode(fragment, pageSchema)).trim();
}

function makeYjsPeer(id, principal) {
  const doc = new Y.Doc();
  const fragment = doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  const awareness = new awarenessProtocol.Awareness(doc);
  clearInterval(awareness._checkInterval);
  const notices = [];
  const outbound = [];
  return {
    id,
    principal,
    canEdit: true,
    doc,
    fragment,
    awareness,
    notices,
    outbound,
    receiveFromServer(bytes) {
      const dec = decoding.createDecoder(bytes);
      const kind = decoding.readVarUint(dec);
      if (kind === CHANNEL_BLOCK_YJS_MSG_SYNC) {
        const reply = encoding.createEncoder();
        encoding.writeVarUint(reply, CHANNEL_BLOCK_YJS_MSG_SYNC);
        syncProtocol.readSyncMessage(dec, reply, doc, "server");
        if (encoding.length(reply) > 1) outbound.push(encoding.toUint8Array(reply));
      } else if (kind === CHANNEL_BLOCK_YJS_MSG_AWARENESS) {
        awarenessProtocol.applyAwarenessUpdate(awareness, decoding.readVarUint8Array(dec), "server");
      } else if (kind === CHANNEL_BLOCK_YJS_MSG_NOTICE) {
        notices.push(JSON.parse(decoding.readVarString(dec)));
      }
    },
    writeMarkdown(text) {
      let captured = null;
      const listener = (update, origin) => {
        if (origin === "local") captured = update;
      };
      doc.on("update", listener);
      try {
        const target = markdownToPageDoc(text);
        const meta = { mapping: new Map(), isOMark: new Map() };
        doc.transact(() => updateYFragment(doc, fragment, target, meta), "local");
      } finally {
        doc.off("update", listener);
      }
      assert.ok(captured, "expected local Yjs update");
      const enc = encoding.createEncoder();
      encoding.writeVarUint(enc, CHANNEL_BLOCK_YJS_MSG_SYNC);
      syncProtocol.writeUpdate(enc, captured);
      return encoding.toUint8Array(enc);
    },
    destroy() {
      awareness.destroy();
      doc.destroy();
    },
  };
}

function makeSession({ initialBody = "Initial text", initialVersion = 1 } = {}) {
  const peers = new Map();
  let loads = 0;
  let version = initialVersion;
  const session = new ChannelBlockSession({
    channelId: "chan-stream",
    blockId: "blk-stream",
    loadBlock: async () => {
      loads += 1;
      return { body: initialBody, entityVersion: version };
    },
    commitBlock: async ({ body }) => {
      version += 1;
      return { entityVersion: version, editedAt: "2026-12-07T18:30:00.000Z", body };
    },
    persist: async () => {},
    clearPersisted: async () => {},
    send: (connId, data) => peers.get(connId)?.receiveFromServer(data),
    broadcast: (data, except) => {
      for (const [id, peer] of peers) {
        if (id !== except) peer.receiveFromServer(data);
      }
    },
    close: () => {},
  });
  return {
    session,
    peers,
    get loads() {
      return loads;
    },
    connectPeer(peer) {
      peers.set(peer.id, peer);
      session.connect({ id: peer.id, principal: peer.principal, canEdit: peer.canEdit });
      const sync1 = encoding.createEncoder();
      encoding.writeVarUint(sync1, CHANNEL_BLOCK_YJS_MSG_SYNC);
      syncProtocol.writeSyncStep1(sync1, peer.doc);
      peer.outbound.push(encoding.toUint8Array(sync1));
      while (peer.outbound.length > 0) {
        const frame = peer.outbound.shift();
        session.receive(peer.id, frame);
      }
    },
  };
}

test("Option A unpersisted new block: 0 PG reads during stream, single checkpoint on close (0,k)->(1,0)", async () => {
  const harness = makeSession();
  const { session } = harness;
  session.ensureLoadedForCreate();
  assert.equal(harness.loads, 0);
  assert.equal(session.isUnpersisted, true);
  assert.equal(session.currentEntityVersion, 0);

  const opened = session.openAgentStream({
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

  // Delta 1 emits lightweight append frame relative to baseLiveRev=1
  const d1 = session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq: 1, append: " world" });
  assert.equal(d1.ok, true);
  assert.equal(d1.stateFrame?.entityVersion, 0);
  assert.equal(d1.stateFrame?.liveRev, 2);
  assert.equal(d1.stateFrame?.baseLiveRev, 1);
  assert.equal(d1.stateFrame?.append, " world");
  assert.equal(d1.stateFrame?.body, undefined);

  // Duplicate seq is strictly idempotent
  const dup = session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq: 1, append: " world" });
  assert.equal(dup.ok, true);
  assert.equal(dup.duplicate, true);
  assert.equal(dup.stateFrame, undefined);
  assert.equal(session.currentLiveRev, 2);

  // Another Agent is rejected by single-writer exclusivity
  const conflict = session.applyAgentStreamDelta({ ownerId: "chan-stream:2", seq: 2, append: "!" });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.code, "block_stream_conflict");

  // Close persists ONCE to PG and advances to (1, 0)
  let commitCalls = 0;
  const closed = await session.closeAgentStream({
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
  assert.equal(session.isUnpersisted, false);
  assert.equal(harness.loads, 0);
});

test("Option A unpersisted new block abort emits dominating (0, k+1) abandoned frame with 0 PG writes", () => {
  const { session } = makeSession();
  session.ensureLoadedForCreate();
  session.openAgentStream({
    ownerId: "chan-stream:1",
    authorLabel: "antigravity:1",
    mode: "create",
    initialText: "Half sentence",
  });
  const aborted = session.abortAgentStream({ ownerId: "chan-stream:1" });
  assert.equal(aborted.ok, true);
  assert.equal(aborted.stateFrame?.entityVersion, 0);
  assert.equal(aborted.stateFrame?.liveRev, 2);
  assert.equal(aborted.stateFrame?.status, "abandoned");
  assert.equal(session.loaded, false);
});

test("Existing block stream updates live Human Yjs editor in real time and reverts cleanly on commit error", async () => {
  const harness = makeSession({ initialBody: "Draft v1", initialVersion: 3 });
  const { session } = harness;
  await session.ensureLoaded({ id: "user-1", label: "Daniel" });

  const human = makeYjsPeer("conn-1", { id: "user-1", label: "Daniel" });
  harness.connectPeer(human);
  assert.equal(readClientMarkdown(human.doc), "Draft v1");

  const opened = session.openAgentStream({
    ownerId: "chan-stream:1",
    authorLabel: "antigravity:1",
    mode: "replace",
    initialText: "Streaming ",
  });
  assert.equal(opened.ok, true);
  assert.equal(opened.stateFrame?.entityVersion, 3);
  assert.equal(opened.stateFrame?.liveRev, 1);
  assert.equal(readClientMarkdown(human.doc), "Streaming");

  const d1 = session.applyAgentStreamDelta({ ownerId: "chan-stream:1", seq: 1, append: "update" });
  assert.equal(d1.ok, true);
  assert.equal(readClientMarkdown(human.doc), "Streaming update");

  // Commit refusal rolls back live Y.Doc to committed body and advances liveRev monotonically
  const failed = await session.closeAgentStream({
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
  assert.equal(readClientMarkdown(human.doc), "Draft v1");

  human.destroy();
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
  // Stale frame (0, 1) must not regress cached snapshot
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
  assert.equal(replay[0].entityVersion, 0);
  assert.equal(replay[0].liveRev, 2);
  assert.equal(replay[0].body, "Alpha Beta");

  // Persisted checkpoint clears streaming snapshot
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

  // Cross-cell delivery codec accepts channel_block_state frames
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
  const calls = [];
  const port = new PostgresAgentInstancePort({
    authenticate: async () => { throw new Error("unused"); },
    messages: {
      append: async () => ({ sequence: 1 }),
      acknowledge: async () => {},
    },
    runtime: {
      getRun: async () => ({}),
      transition: async () => ({}),
    },
    history: {
      join: async () => undefined,
      leave: async () => undefined,
      replay: async () => undefined,
      history: async () => undefined,
    },
    signals: {
      publish: async () => undefined,
    },
    blockStream: {
      open: async (req) => {
        calls.push({ op: "open", blockId: req.blockId, mode: req.mode });
        return {
          ok: true,
          stateFrame: {
            type: "channel_block_state",
            channelId: req.channelId,
            blockId: req.blockId,
            entityVersion: 0,
            liveRev: 1,
            status: "streaming",
            body: req.initialText ?? "",
          },
        };
      },
      delta: async (req) => {
        calls.push({ op: "delta", blockId: req.blockId, seq: req.seq });
        return {
          ok: true,
          stateFrame: {
            type: "channel_block_state",
            channelId: req.channelId,
            blockId: req.blockId,
            entityVersion: 0,
            liveRev: 2,
            status: "streaming",
            baseLiveRev: 1,
            append: req.append,
          },
        };
      },
      close: async (req) => {
        calls.push({ op: "close", blockId: req.blockId });
        return {
          ok: true,
          entityVersion: 1,
          sequence: 9,
          body: req.finalBody ?? "done",
          stateFrame: {
            type: "channel_block_state",
            channelId: req.channelId,
            blockId: req.blockId,
            entityVersion: 1,
            liveRev: 0,
            status: "persisted",
            body: req.finalBody ?? "done",
          },
        };
      },
      abort: async (req) => {
        calls.push({ op: "abort", blockId: req.blockId });
        return {
          ok: true,
          stateFrame: {
            type: "channel_block_state",
            channelId: req.channelId,
            blockId: req.blockId,
            entityVersion: 0,
            liveRev: 3,
            status: "abandoned",
          },
        };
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

  // Normal open -> delta -> close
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
  assert.equal(closeRes?.type, "block_stream_result");
  assert.equal(closeRes?.ok, true);
  assert.equal(closeRes?.entityVersion, 1);
  assert.equal(closeRes?.sequence, 9);

  // Open another stream and disconnect mid-flight -> auto-abort
  await port.execute(session, {
    type: "block_stream_open",
    channelId: "ch-1",
    blockId: "b-orphan",
    mode: "create",
    initialText: "Interrupted",
  });
  await port.disconnected(session);
  assert.deepEqual(
    calls.filter((c) => c.blockId === "b-orphan").map((c) => c.op),
    ["open", "abort"],
  );
  assert.equal(published.at(-1)?.blockId, "b-orphan");
  assert.equal(published.at(-1)?.status, "abandoned");
});
