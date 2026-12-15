import assert from "node:assert/strict";
import { test } from "node:test";
import { MessageAuthorityError, SpaceControlError } from "@xmatrix/db";
import {
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_MSG_AWARENESS,
  CHANNEL_BLOCK_YJS_MSG_FLUSH,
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
import {
  CHANNEL_BLOCK_ALARM_RETRY_MAX_ATTEMPTS,
  CHANNEL_BLOCK_IDLE_COMMIT_MS,
  CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS,
  channelBlockAlarmRetryDelayMs,
  ChannelBlockDoHost,
} from "../src/channel-block-do-host.ts";
import { ChannelBlockSession } from "../src/channel-block-session.ts";
import { channelBlockSessionId, pageSessionId } from "../src/page-session-id.ts";
import { postgresReadCollaborativeChannelBlock } from "../src/postgres-message-authority.ts";
import {
  prepareRelayV2MessageRecord,
  RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
} from "../src/relay-v2-message-record.ts";
import { base64UrlEncodeBytes } from "../src/relay-v2-primitives.ts";
import { activePlacementRow, sessionAuthorityDatabase } from "./support/postgres-database.mjs";

function encodeFlushFrame(payload) {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, CHANNEL_BLOCK_YJS_MSG_FLUSH);
  encoding.writeVarString(enc, JSON.stringify(payload));
  return encoding.toUint8Array(enc);
}

function readClientMarkdown(doc) {
  const fragment = doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  if (fragment.length === 0) return "";
  return pageDocToMarkdown(yXmlFragmentToProseMirrorRootNode(fragment, pageSchema)).trim();
}

function makeYjsPeer(id, principal, { canEdit = true } = {}) {
  const doc = new Y.Doc();
  const fragment = doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  const awareness = new awarenessProtocol.Awareness(doc);
  const notices = [];
  const outboundQueue = [];
  let closed = null;

  const peer = {
    id,
    principal,
    canEdit,
    doc,
    fragment,
    awareness,
    notices,
    outboundQueue,
    get closed() {
      return closed;
    },
    markClosed(code, reason) {
      closed = { code, reason };
    },
    receiveFromServer(bytes) {
      const dec = decoding.createDecoder(bytes);
      const kind = decoding.readVarUint(dec);
      if (kind === CHANNEL_BLOCK_YJS_MSG_SYNC) {
        const reply = encoding.createEncoder();
        encoding.writeVarUint(reply, CHANNEL_BLOCK_YJS_MSG_SYNC);
        syncProtocol.readSyncMessage(dec, reply, doc, "server");
        if (encoding.length(reply) > 1) {
          outboundQueue.push(encoding.toUint8Array(reply));
        }
        return;
      }
      if (kind === CHANNEL_BLOCK_YJS_MSG_AWARENESS) {
        awarenessProtocol.applyAwarenessUpdate(awareness, decoding.readVarUint8Array(dec), "server");
        return;
      }
      if (kind === CHANNEL_BLOCK_YJS_MSG_NOTICE) {
        notices.push(JSON.parse(decoding.readVarString(dec)));
      }
    },
    mutate(fn) {
      let captured = null;
      const listener = (update, origin) => {
        if (origin === "local") captured = update;
      };
      doc.on("update", listener);
      try {
        doc.transact(() => fn(doc, fragment), "local");
      } finally {
        doc.off("update", listener);
      }
      assert.ok(captured, "expected local Y.Doc update");
      const enc = encoding.createEncoder();
      encoding.writeVarUint(enc, CHANNEL_BLOCK_YJS_MSG_SYNC);
      syncProtocol.writeUpdate(enc, captured);
      return encoding.toUint8Array(enc);
    },
    setAwareness(state) {
      awareness.setLocalState(state);
      const enc = encoding.createEncoder();
      encoding.writeVarUint(enc, CHANNEL_BLOCK_YJS_MSG_AWARENESS);
      encoding.writeVarUint8Array(
        enc,
        awarenessProtocol.encodeAwarenessUpdate(awareness, [doc.clientID]),
      );
      return encoding.toUint8Array(enc);
    },
    destroy() {
      awareness.destroy();
      doc.destroy();
    },
  };
  return peer;
}

function createHarness({ initialBody = "Hello world", initialVersion = 1, onCommit, onTombstone } = {}) {
  const peers = new Map();
  let loadCount = 0;
  let clearCount = 0;
  let persisted = null;
  let version = initialVersion;
  const commits = [];
  const tombstones = [];

  const session = new ChannelBlockSession({
    channelId: "chan-crdt",
    blockId: "blk-1",
    loadBlock: async () => {
      loadCount += 1;
      return { body: initialBody, entityVersion: version };
    },
    commitBlock: async (input) => {
      if (onCommit) {
        const result = await onCommit(input);
        version = result.entityVersion;
        commits.push({ ...input, entityVersion: version });
        return result;
      }
      version += 1;
      commits.push({ ...input, entityVersion: version });
      return {
        entityVersion: version,
        editedAt: "2026-12-02T21:55:00.000Z",
        editedBy: { kind: "user", userId: input.principal.id, label: input.principal.label },
        ...(input.notifyAgents ? { wokenInstanceIds: ["chan-crdt:1"] } : {}),
      };
    },
    ...(onTombstone
      ? {
          tombstoneBlock: async (input) => {
            await onTombstone(input);
            tombstones.push(input);
          },
        }
      : {}),
    persist: async (state) => {
      persisted = state;
    },
    clearPersisted: async () => {
      clearCount += 1;
      persisted = null;
    },
    send: (connId, bytes) => {
      peers.get(connId)?.receiveFromServer(bytes);
    },
    broadcast: (bytes, except) => {
      for (const [connId, peer] of peers) {
        if (connId !== except) peer.receiveFromServer(bytes);
      }
    },
    close: (connId, code, reason) => {
      peers.get(connId)?.markClosed(code, reason);
    },
  });

  const drainPeer = async (peer) => {
    while (peer.outboundQueue.length > 0) {
      const next = peer.outboundQueue.shift();
      await session.receive(peer.id, next);
    }
  };

  const join = async (peer) => {
    peers.set(peer.id, peer);
    await session.ensureLoaded(peer.principal);
    session.connect({ id: peer.id, principal: peer.principal, canEdit: peer.canEdit });
    await drainPeer(peer);
    // Client sends SyncStep1 to fetch server state.
    const step1 = encoding.createEncoder();
    encoding.writeVarUint(step1, CHANNEL_BLOCK_YJS_MSG_SYNC);
    syncProtocol.writeSyncStep1(step1, peer.doc);
    await session.receive(peer.id, encoding.toUint8Array(step1));
    await drainPeer(peer);
  };

  return {
    session,
    peers,
    commits,
    tombstones,
    join,
    get loadCount() {
      return loadCount;
    },
    get clearCount() {
      return clearCount;
    },
    get persisted() {
      return persisted;
    },
  };
}

test("channelBlockSessionId stays strictly disjoint from pageSessionId", () => {
  assert.notEqual(channelBlockSessionId("sp-1", "p-1"), pageSessionId("sp-1", "p-1"));
  assert.ok(channelBlockSessionId("ch-1", "blk-1").startsWith("channel-block\u0000"));
});

test("two humans concurrently edit the same block via Yjs CRDT with zero character loss, zero DB writes while typing, and 1.5s pause flush", async () => {
  const h = createHarness({ initialBody: "Hello world", initialVersion: 2 });
  const alice = makeYjsPeer("c-alice", { id: "u-alice", label: "Alice" });
  const bob = makeYjsPeer("c-bob", { id: "u-bob", label: "Bob" });

  await h.join(alice);
  await h.join(bob);
  assert.equal(h.loadCount, 1, "hydrates strictly once on demand");
  assert.equal(readClientMarkdown(alice.doc), "Hello world");
  assert.equal(readClientMarkdown(bob.doc), "Hello world");
  assert.equal(alice.notices[0]?.type, "session");
  assert.equal(alice.notices[0]?.entityVersion, 2);

  // Awareness cursor/selection broadcasts from Alice to Bob.
  const awarenessFrame = alice.setAwareness({ user: { name: "Alice" }, cursor: { anchor: 1, head: 5 } });
  await h.session.receive(alice.id, awarenessFrame);
  assert.equal(bob.awareness.getStates().get(alice.doc.clientID)?.user?.name, "Alice");

  // True concurrent character-level edits before either peer sees the other's update:
  // Alice prepends "[A] " at start of paragraph; Bob appends " [B] @antigravity:1" at end.
  const aliceUpdate = alice.mutate((_doc, frag) => {
    const p = frag.get(0);
    const text = p.get(0);
    text.insert(0, "[A] ");
  });
  const bobUpdate = bob.mutate((_doc, frag) => {
    const p = frag.get(0);
    const text = p.get(0);
    text.insert(text.length, " [B] @antigravity:1");
  });

  await h.session.receive(alice.id, aliceUpdate);
  await h.session.receive(bob.id, bobUpdate);

  // Zero PostgreSQL writes during typing!
  assert.equal(h.commits.length, 0);
  assert.equal(h.session.hasPendingEdits, true);

  // Both peers and the Hub converge to the exact combined text with zero dropped characters.
  const expected = "[A] Hello world [B] @antigravity:1";
  assert.equal(h.session.currentMarkdown(), expected);
  assert.equal(readClientMarkdown(alice.doc), expected);
  assert.equal(readClientMarkdown(bob.doc), expected);

  // 1.5s pause flush commits once with notifyAgents: true and broadcasts committed notice.
  await h.session.receive(bob.id, encodeFlushFrame({ notifyAgents: true, reason: "pause" }));
  assert.equal(h.commits.length, 1);
  assert.equal(h.commits[0].body, expected);
  assert.equal(h.commits[0].notifyAgents, true);
  assert.equal(h.commits[0].reason, "pause");
  assert.equal(h.session.hasPendingEdits, false);
  assert.equal(h.session.currentEntityVersion, 3);
  const committedNotice = alice.notices.find((n) => n.type === "committed");
  assert.equal(committedNotice?.entityVersion, 3);
  assert.deepEqual(committedNotice?.wokenInstanceIds, ["chan-crdt:1"]);

  // Redundant flush with no new changes and notifyAgents=false is a zero-DB-write no-op.
  await h.session.receive(alice.id, encodeFlushFrame({ notifyAgents: false, reason: "pause" }));
  assert.equal(h.commits.length, 1);

  // Alice disconnects -> Bob's awareness drops Alice immediately, session remains alive for Bob.
  await h.session.disconnect(alice.id);
  h.peers.delete(alice.id);
  assert.equal(bob.awareness.getStates().has(alice.doc.clientID), false);
  assert.equal(h.session.loaded, true);

  // Bob disconnects clean -> in-memory Y.Doc hibernates while persisted CRDT snapshot stays intact for future reconnects.
  await h.session.disconnect(bob.id);
  h.peers.delete(bob.id);
  alice.destroy();
  bob.destroy();
  assert.equal(h.session.loaded, false);
  assert.equal(h.clearCount, 0, "ordinary disconnect hibernates CRDT snapshot instead of clearing ancestry");
  assert.ok(h.persisted, "persisted CRDT snapshot stays available for reconnects");
  assert.equal(h.persisted.committedBody, expected);
  assert.equal(h.persisted.entityVersion, 3);
  assert.equal(h.persisted.dirty, false);
});

test("external Agent PATCH merges live into active Y.Doc without overwriting uncommitted human edits", async () => {
  const h = createHarness({
    initialBody: "Paragraph one.\n\nParagraph two.",
    initialVersion: 4,
  });
  const alice = makeYjsPeer("c-alice", { id: "u-alice", label: "Alice" });
  await h.join(alice);

  // Stale external version is ignored.
  const stale = await h.session.applyExternalEdit({
    entityVersion: 4,
    body: "Stale body",
    authorLabel: "claude:1",
  });
  assert.deepEqual(stale, { applied: false, reason: "stale_version" });

  // Case A: clean open session receives Agent edit incrementally.
  const cleanSync = await h.session.applyExternalEdit({
    entityVersion: 5,
    body: "Paragraph one.\n\nParagraph two updated by Agent.",
    authorLabel: "claude:1",
  });
  assert.equal(cleanSync.applied, true);
  assert.equal(cleanSync.hadConflict, false);
  assert.equal(readClientMarkdown(alice.doc), "Paragraph one.\n\nParagraph two updated by Agent.");
  assert.equal(alice.notices.at(-1)?.type, "external_sync");

  // Case B: Alice starts typing in Paragraph one (uncommitted) while Agent edits Paragraph two!
  const aliceEdit = alice.mutate((doc, frag) => {
    const target = markdownToPageDoc("Paragraph one edited by Alice.\n\nParagraph two updated by Agent.");
    updateYFragment(doc, frag, target, { mapping: new Map(), isOMark: new Map() });
  });
  await h.session.receive(alice.id, aliceEdit);
  assert.equal(h.session.hasPendingEdits, true);

  const mergedSync = await h.session.applyExternalEdit({
    entityVersion: 6,
    body: "Paragraph one.\n\nParagraph two finalized by Agent.",
    authorLabel: "claude:1",
  });
  assert.equal(mergedSync.applied, true);
  assert.equal(mergedSync.hadConflict, false);
  // BOTH Alice's uncommitted edit AND Agent's edit survive cleanly in the live Y.Doc!
  assert.equal(
    readClientMarkdown(alice.doc),
    "Paragraph one edited by Alice.\n\nParagraph two finalized by Agent.",
  );
  assert.equal(h.session.hasPendingEdits, true);

  // When Alice disconnects as the last editor, the merged dirty state auto-flushes to DB, persists CRDT snapshot, and hibernates!
  await h.session.disconnect(alice.id);
  h.peers.delete(alice.id);
  assert.equal(h.commits.length, 1);
  assert.equal(
    h.commits[0].body,
    "Paragraph one edited by Alice.\n\nParagraph two finalized by Agent.",
  );
  assert.equal(h.commits[0].notifyAgents, true);
  assert.equal(h.session.loaded, false);
  assert.equal(h.clearCount, 0, "ordinary disconnect preserves persisted CRDT ancestry across hibernation");
  assert.equal(h.persisted?.committedBody, "Paragraph one edited by Alice.\n\nParagraph two finalized by Agent.");
  assert.equal(h.persisted?.dirty, false);

  // Subsequent external edit short-circuits with session_inactive and zero DB load.
  const inactive = await h.session.applyExternalEdit({
    entityVersion: 8,
    body: "After close",
    authorLabel: "claude:1",
  });
  alice.destroy();
  assert.deepEqual(inactive, { applied: false, reason: "session_inactive" });
  assert.equal(h.loadCount, 1);
});

test("read-only sockets cannot mutate Y.Doc or flush, and external recall closes active editors", async () => {
  const h = createHarness({ initialBody: "Protected paragraph", initialVersion: 1 });
  const viewer = makeYjsPeer("c-viewer", { id: "u-viewer", label: "Viewer" }, { canEdit: false });
  await h.join(viewer);
  assert.equal(readClientMarkdown(viewer.doc), "Protected paragraph");

  const forbiddenUpdate = viewer.mutate((_doc, frag) => {
    const p = frag.get(0);
    p.get(0).insert(0, "HACK ");
  });
  await h.session.receive(viewer.id, forbiddenUpdate);
  assert.equal(h.session.currentMarkdown(), "Protected paragraph");
  assert.equal(h.session.hasPendingEdits, false);
  assert.equal(viewer.notices.at(-1)?.type, "error");
  assert.equal(viewer.notices.at(-1)?.code, "channel_write_forbidden");

  await h.session.receive(viewer.id, encodeFlushFrame({ notifyAgents: true }));
  assert.equal(h.commits.length, 0);
  assert.equal(viewer.notices.at(-1)?.code, "channel_write_forbidden");

  // External recall broadcasts closed notice, closes socket, and reclaims memory.
  await h.session.applyExternalTombstone("recalled");
  viewer.destroy();
  assert.equal(viewer.notices.at(-1)?.type, "closed");
  assert.equal(viewer.notices.at(-1)?.reason, "recalled");
  assert.equal(viewer.closed?.code, 1000);
  assert.equal(h.session.loaded, false);
  assert.equal(h.clearCount, 1);
});

test("postgresReadCollaborativeChannelBlock enforces channel_get_v5 canWrite and rejects non-editable/streaming/recalled blocks", async () => {
  const buildDb = async ({
    canWrite = true,
    channelVisible = true,
    authorKind = "agent",
    messageKind = "xmatrix.message.text",
    appMetadata = undefined,
    recalledAt = null,
    messageId = "blk-agent-1",
  } = {}) => {
    const prepared = await prepareRelayV2MessageRecord({
      messageId,
      channelId: "ch-1",
      timelineSequence: 7,
      senderKind: authorKind,
      senderId: authorKind === "agent" ? "agent:owner:claude" : "u-author",
      messageKind,
      payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
      entityVersion: 3,
      sentAt: "2026-12-02T21:00:00.000Z",
      body: "Editable prose block",
      senderSnapshot: { kind: authorKind, label: authorKind === "agent" ? "claude:1" : "Author" },
      ...(appMetadata ? { residual: { appMetadata } } : {}),
    });
    const row = {
      message_id: messageId,
      channel_id: "ch-1",
      timeline_sequence: 7,
      entity_version: 3,
      author_kind: authorKind,
      author_id: authorKind === "agent" ? "agent:owner:claude" : "u-author",
      message_kind: messageKind,
      sent_at: "2026-12-02T21:00:00.000Z",
      created_at: "2026-12-02T21:00:00.000Z",
      updated_at: "2026-12-02T21:00:00.000Z",
      edited_at: null,
      recalled_at: recalledAt,
      deleted_at: null,
      codec_id: prepared.codecId,
      payload_schema_version: prepared.payloadSchemaVersion,
      payload_kind: "hot-inline",
      field_presence_base64: base64UrlEncodeBytes(prepared.fieldPresenceBytes),
      record_encoded_bytes: prepared.recordEncodedBytes,
      content_hash: prepared.bodyHash,
      payload_bundle_base64: base64UrlEncodeBytes(prepared.payloadBundleBytes),
      body_hash: prepared.bodyHash,
      sender_snapshot_digest: prepared.senderSnapshotDigest,
      record_digest: prepared.recordDigest,
      reactions_json: [],
      annotations_json: [],
      attachments_json: [],
    };
    const placement = activePlacementRow("shard-0", "sp-1");
    return sessionAuthorityDatabase((spec) => {
      if (spec.name === "space_placement_resolve_v1") return [placement];
      if (spec.name?.startsWith("channel_space_directory_resolve_")) {
        return [{
          channel_id: "ch-1",
          space_id: "sp-1",
          shard_id: "shard-0",
          placement_epoch: 1,
          entity_version: 1,
          placement_space_id: placement.space_id,
          placement_shard_id: placement.shard_id,
          placement_placement_epoch: placement.placement_epoch,
          placement_state: placement.state,
          placement_target_shard_id: placement.target_shard_id,
          placement_plan_class: placement.plan_class,
        }];
      }
      if (spec.name === "channel_get_v7") {
        return channelVisible
          ? [{
              channel_id: "ch-1",
              space_id: "sp-1",
              name: "general",
              mode: "open",
              metadata_json: {},
              version: 1,
              created_at: "2026-12-02T00:00:00.000Z",
              updated_at: "2026-12-02T00:00:00.000Z",
              created_by_fallback: "u-owner",
              content_revision: 1,
              can_write: canWrite,
            }]
          : [];
      }
      if (spec.name?.includes("channel_instances") || spec.name?.includes("space_members")) return [];
      if (spec.name === "message_active_command_preflight" || spec.text?.includes("FROM data.channels")) {
        return channelVisible ? [{ channel_id: "ch-1", space_id: "sp-1", mode: "open", metadata_json: {}, authorized: true }] : [];
      }
      if (spec.name === "message_mutation_candidate_read_v1") return [row];
      return [];
    });
  };

  const env = { RELAY_POSTGRES_SHARD_ID: "shard-0" };

  // 1. Human with canWrite=true can open Y.Doc session on an Agent prose block.
  const ok = await postgresReadCollaborativeChannelBlock(
    env,
    { channelId: "ch-1", blockId: "blk-agent-1", principal: { kind: "user", id: "u-editor" } },
    { database: await buildDb({ canWrite: true, authorKind: "agent" }) },
  );
  assert.equal(ok.canEdit, true);
  assert.equal(ok.body, "Editable prose block");
  assert.equal(ok.entityVersion, 3);

  const expectDenied = async (dbOpts, userId, check) => {
    const db = await buildDb(dbOpts);
    await assert.rejects(
      () => postgresReadCollaborativeChannelBlock(
        env,
        { channelId: "ch-1", blockId: "blk-agent-1", principal: { kind: "user", id: userId } },
        { database: db },
      ),
      check,
    );
  };

  // 2. Read-only viewer (channel_get_v5 can_write=false) is refused 403.
  await expectDenied(
    { canWrite: false },
    "u-readonly",
    (err) => err instanceof MessageAuthorityError && err.status === 403 && err.code === "channel_write_forbidden",
  );

  // 3. Non-member / hidden channel is refused 404 (fail-closed).
  await expectDenied(
    { channelVisible: false },
    "u-outsider",
    (err) => err instanceof SpaceControlError && err.status === 404,
  );

  // 4. Streaming live work block is refused 409 block_streaming.
  await expectDenied(
    { appMetadata: { xmatrixLiveWork: { instanceId: "ch-1:1" } } },
    "u-editor",
    (err) => err instanceof MessageAuthorityError && err.status === 409 && err.code === "block_streaming",
  );

  // 5. Recalled block is refused 409 message_recalled.
  await expectDenied(
    { recalledAt: "2026-12-02T21:10:00.000Z" },
    "u-editor",
    (err) => err instanceof MessageAuthorityError && err.status === 409 && err.code === "message_recalled",
  );

  // 6. System / app / card blocks are refused 409 message_not_editable.
  await expectDenied(
    { authorKind: "system" },
    "u-editor",
    (err) => err instanceof MessageAuthorityError && err.status === 409 && err.code === "message_not_editable",
  );
  await expectDenied(
    { appMetadata: { questionnaire: { id: "q-1" } } },
    "u-editor",
    (err) => err instanceof MessageAuthorityError && err.status === 409 && err.code === "message_not_editable",
  );
});

test("no-op flush with notifyAgents: true skips spurious commit and double-wake on unchanged block, while still waking once after a silent flush", async () => {
  const h = createHarness({ initialBody: "测试", initialVersion: 1 });
  const alice = makeYjsPeer("c-alice", { id: "u-alice", label: "Alice" });
  await h.join(alice);

  // 1) Freshly opened/promoted unchanged block flushed with notifyAgents: true -> ZERO commits / ZERO double-wake.
  await h.session.receive(alice.id, encodeFlushFrame({ notifyAgents: true, reason: "blur" }));
  assert.equal(h.commits.length, 0, "unchanged block must not emit a spurious edit or double-wake");

  // 2) Typing then reverting back to committedBody before flush -> still ZERO commits.
  const typed = alice.mutate((_doc, frag) => {
    const text = frag.get(0).get(0);
    text.insert(text.length, "!");
  });
  const reverted = alice.mutate((_doc, frag) => {
    const text = frag.get(0).get(0);
    text.delete(text.length - 1, 1);
  });
  await h.session.receive(alice.id, typed);
  await h.session.receive(alice.id, reverted);
  await h.session.receive(alice.id, encodeFlushFrame({ notifyAgents: true, reason: "pause" }));
  assert.equal(h.commits.length, 0, "reverted block identical to committedBody must not commit or wake");
  assert.equal(h.session.hasPendingEdits, false);

  // 3) Real edit flushed silently (notifyAgents: false) followed by handoff flush (notifyAgents: true) wakes ONCE,
  //    and a subsequent redundant notifyAgents: true flush with no further change produces ZERO extra commits.
  const edited = alice.mutate((_doc, frag) => {
    const text = frag.get(0).get(0);
    text.insert(text.length, " 新内容");
  });
  await h.session.receive(alice.id, edited);
  await h.session.receive(alice.id, encodeFlushFrame({ notifyAgents: false, reason: "pause" }));
  assert.equal(h.commits.length, 1);
  assert.equal(h.commits[0].notifyAgents, false);

  await h.session.receive(alice.id, encodeFlushFrame({ notifyAgents: true, reason: "blur" }));
  assert.equal(h.commits.length, 2, "unnotified silent commit still hands off once when notifyAgents: true arrives");
  assert.equal(h.commits[1].notifyAgents, true);

  await h.session.receive(alice.id, encodeFlushFrame({ notifyAgents: true, reason: "blur" }));
  assert.equal(h.commits.length, 2, "redundant notifyAgents: true flush after handoff must not double-wake");

  await h.session.disconnect(alice.id);
  h.peers.delete(alice.id);
  alice.destroy();
  assert.equal(h.commits.length, 2, "disconnecting cleanly after handoff must not emit another commit");
  assert.equal(h.session.loaded, false);
});

test("flush forwards baseBody and invocationSelections and reconciles server-merged body into live Y.Doc", async () => {
  const baseBody = "Line 1\n\nLine 2";
  const h = createHarness({
    initialBody: baseBody,
    initialVersion: 2,
    onCommit: async (input) => ({
      entityVersion: 4,
      editedAt: "2026-12-03T12:00:00.000Z",
      body: `${input.body}\n\nLine 3 added by Agent`,
      wokenInstanceIds: ["chan-crdt:1"],
    }),
  });
  const alice = makeYjsPeer("c-alice", { id: "u-alice", label: "Alice" });
  await h.join(alice);
  try {
    const editUpdate = alice.mutate((_doc, frag) => {
      const first = frag.get(0).get(0);
      first.insert(first.length, " edited");
    });
    await h.session.receive(alice.id, editUpdate);

    const selections = { version: 1, spaceId: "sp-1", selections: [] };
    await h.session.receive(
      alice.id,
      encodeFlushFrame({ notifyAgents: true, reason: "blur", invocationSelections: selections }),
    );

    assert.equal(h.commits.length, 1);
    assert.equal(h.commits[0].baseBody, baseBody);
    assert.deepEqual(h.commits[0].invocationSelections, selections);
    assert.equal(h.session.currentMarkdown(), "Line 1 edited\n\nLine 2\n\nLine 3 added by Agent");
    assert.equal(readClientMarkdown(alice.doc), "Line 1 edited\n\nLine 2\n\nLine 3 added by Agent");
    const committed = alice.notices.find((n) => n.type === "committed");
    assert.equal(committed?.entityVersion, 4);
    assert.equal(committed?.body, "Line 1 edited\n\nLine 2\n\nLine 3 added by Agent");
  } finally {
    await h.session.disconnect(alice.id);
    h.peers.delete(alice.id);
    alice.destroy();
  }
});

test("applyExternalEdit serializes behind in-flight flush and cleanly merges monotonic prefix sync", async () => {
  let resolveCommit;
  const commitStarted = new Promise((resolve) => {
    resolveCommit = resolve;
  });
  let finishCommit;
  const commitGate = new Promise((resolve) => {
    finishCommit = resolve;
  });

  const h = createHarness({
    initialBody: "当前",
    initialVersion: 1,
    onCommit: async (input) => {
      resolveCommit();
      await commitGate;
      return {
        entityVersion: 3,
        editedAt: "2026-12-03T16:23:19.000Z",
        body: input.body,
      };
    },
  });
  const daniel = makeYjsPeer("c-daniel", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);
  try {
    const full = "当前 web/hub 加载异常慢 @antigravity machine:dev-box";
    const typed = daniel.mutate((doc, frag) => {
      const target = markdownToPageDoc(full);
      updateYFragment(doc, frag, target, { mapping: new Map(), isOMark: new Map() });
    });
    await h.session.receive(daniel.id, typed);

    // 1) An earlier HTTP PATCH external sync (v2) arriving while flush (v3) is in flight waits and is dropped as stale.
    const flushPromise = h.session.receive(daniel.id, encodeFlushFrame({ notifyAgents: true, reason: "pause" }));
    await commitStarted;
    const staleSyncPromise = h.session.applyExternalEdit({
      entityVersion: 2,
      body: "当前 web/hub",
      authorLabel: "Daniel",
    });
    finishCommit();
    await flushPromise;
    const staleOutcome = await staleSyncPromise;
    assert.deepEqual(staleOutcome, { applied: false, reason: "stale_version" });
    assert.equal(h.session.currentMarkdown(), full);
    assert.equal(readClientMarkdown(daniel.doc), full);
  } finally {
    await h.session.disconnect(daniel.id);
    h.peers.delete(daniel.id);
    daniel.destroy();
  }

  // 2) An earlier HTTP PATCH prefix arriving before flush converges cleanly without conflict markers.
  const h2 = createHarness({ initialBody: "当前", initialVersion: 1 });
  const daniel2 = makeYjsPeer("c-daniel-2", { id: "u-daniel", label: "Daniel" });
  await h2.join(daniel2);
  try {
    const full = "当前 web/hub 加载异常慢 @antigravity machine:dev-box";
    const typed = daniel2.mutate((doc, frag) => {
      const target = markdownToPageDoc(full);
      updateYFragment(doc, frag, target, { mapping: new Map(), isOMark: new Map() });
    });
    await h2.session.receive(daniel2.id, typed);

    const outcome = await h2.session.applyExternalEdit({
      entityVersion: 2,
      body: "当前 web/hub",
      authorLabel: "Daniel",
    });
    assert.deepEqual(outcome, { applied: true, hadConflict: false, body: full });
    assert.equal(h2.session.currentMarkdown(), full);
    assert.equal(readClientMarkdown(daniel2.doc), full);

    await h2.session.receive(daniel2.id, encodeFlushFrame({ notifyAgents: true, reason: "pause" }));
    assert.equal(h2.commits.length, 1);
    assert.equal(h2.commits[0].baseBody, "当前 web/hub");
    // A pause lands the prose; the new summon stays held in place in the live document until it lands.
    assert.equal(h2.commits[0].body, "当前 web/hub 加载异常慢");
    assert.equal(h2.session.currentMarkdown(), full);

    // 3) Same sole editor correcting words locally while an earlier HTTP PATCH with different wording syncs
    //    keeps the live editor's text cleanly with zero `[Concurrent edit by Daniel]` injection.
    const corrected = "当前 api 加载异常慢 @antigravity machine:dev-box";
    const rewrite = daniel2.mutate((doc, frag) => {
      const target = markdownToPageDoc(corrected);
      updateYFragment(doc, frag, target, { mapping: new Map(), isOMark: new Map() });
    });
    await h2.session.receive(daniel2.id, rewrite);
    const sameEditorSync = await h2.session.applyExternalEdit({
      entityVersion: 4,
      body: "当前 hub 加载异常慢",
      authorLabel: "Daniel",
      authorId: "u-daniel",
    });
    assert.deepEqual(sameEditorSync, { applied: true, hadConflict: false, body: corrected });
    assert.equal(h2.session.currentMarkdown(), corrected);
    assert.equal(readClientMarkdown(daniel2.doc), corrected);
  } finally {
    await h2.session.disconnect(daniel2.id);
    h2.peers.delete(daniel2.id);
    daniel2.destroy();
  }
});

function createDoHostFixture({ channelId, blockId, connectionId = "conn-1", persistedState = null, connected = true }) {
  const storageMap = new Map([["channelBlockIdentity", { channelId, blockId }]]);
  if (persistedState) storageMap.set("channelBlockState", persistedState);
  let scheduledAlarm = null;
  let deleteAlarmCalls = 0;
  let closedCode = null;
  const attachment = {
    kind: "channel-block",
    connectionId,
    channelId,
    blockId,
    principal: { id: "u-daniel", label: "Daniel" },
    canEdit: true,
  };
  const fakeSocket = {
    deserializeAttachment: () => attachment,
    send: () => {},
    close: (code) => { closedCode = code; },
  };
  let isConnected = connected;
  const fakeCtx = {
    storage: {
      get: async (key) => storageMap.get(key),
      put: async (key, value) => { storageMap.set(key, value); },
      delete: async (key) => { storageMap.delete(key); },
      getAlarm: async () => scheduledAlarm,
      setAlarm: async (at) => { scheduledAlarm = at; },
      deleteAlarm: async () => {
        deleteAlarmCalls += 1;
        scheduledAlarm = null;
      },
      deleteAll: async () => { storageMap.clear(); },
    },
    getWebSockets: () => (isConnected ? [fakeSocket] : []),
  };
  return {
    host: new ChannelBlockDoHost(fakeCtx, {}),
    attachment,
    fakeSocket,
    storageMap,
    setConnected(next) { isConnected = next; },
    get scheduledAlarm() { return scheduledAlarm; },
    get deleteAlarmCalls() { return deleteAlarmCalls; },
    get closedCode() { return closedCode; },
  };
}

function createSeededDoHostPeer({ channelId, blockId, initialBody, lastNotifiedBody }) {
  const seedDoc = new Y.Doc();
  const seedFrag = seedDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  updateYFragment(seedDoc, seedFrag, markdownToPageDoc(initialBody), { mapping: new Map(), isOMark: new Map() });
  const initialUpdate = Y.encodeStateAsUpdate(seedDoc);
  seedDoc.destroy();
  const fixture = createDoHostFixture({
    channelId,
    blockId,
    persistedState: {
      update: initialUpdate,
      committedBody: initialBody,
      ...(lastNotifiedBody !== undefined ? { lastNotifiedBody } : {}),
      entityVersion: 1,
      dirty: false,
    },
  });
  const peer = makeYjsPeer("conn-1", fixture.attachment.principal);
  Y.applyUpdate(peer.doc, initialUpdate, "server");
  return { fixture, peer };
}

test("ChannelBlockDoHost debounces idle commit alarm forward on real edits, ignores awareness-only frames, and clears alarm when clean", async (t) => {
  const { fixture, peer } = createSeededDoHostPeer({
    channelId: "chan-debounce",
    blockId: "blk-debounce",
    initialBody: "不是命令",
  });
  const { host, fakeSocket } = fixture;

  let fakeNow = 1_700_000_000_000;
  t.mock.method(Date, "now", () => fakeNow);
  try {
    // First edit arms the idle commit alarm at T0 + CHANNEL_BLOCK_IDLE_COMMIT_MS.
    const edit1 = peer.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(text.length, "式");
    });
    await host.onSocketMessage(fakeSocket, edit1.buffer.slice(edit1.byteOffset, edit1.byteOffset + edit1.byteLength));
    const alarmAfterEdit1 = fixture.scheduledAlarm;
    assert.equal(alarmAfterEdit1, fakeNow + CHANNEL_BLOCK_IDLE_COMMIT_MS);

    // Awareness-only cursor update 3s later does NOT reset the edit idle deadline.
    fakeNow += 3_000;
    const awareness = peer.setAwareness({ user: { name: "Daniel" }, cursor: { anchor: 1, head: 1 } });
    await host.onSocketMessage(
      fakeSocket,
      awareness.buffer.slice(awareness.byteOffset, awareness.byteOffset + awareness.byteLength),
    );
    assert.equal(fixture.scheduledAlarm, alarmAfterEdit1, "awareness frames must not starve idle commit");

    // Second real edit 4s later DOES push the alarm forward (true debounce, no 5s guillotine).
    fakeNow += 4_000;
    const edit2 = peer.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(text.length, "吗");
    });
    await host.onSocketMessage(fakeSocket, edit2.buffer.slice(edit2.byteOffset, edit2.byteOffset + edit2.byteLength));
    assert.equal(fixture.scheduledAlarm, fakeNow + CHANNEL_BLOCK_IDLE_COMMIT_MS);
    assert.ok(fixture.scheduledAlarm > alarmAfterEdit1, "subsequent edit must push idle alarm forward");

    // External sync matching live content clears pending edits and cancels the armed alarm.
    const syncRes = await host.onRequest(new Request("https://hub.internal/internal/channel-block/sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        channelId: "chan-debounce",
        blockId: "blk-debounce",
        entityVersion: 2,
        body: "不是命令式吗",
        authorLabel: "Daniel",
        authorId: "u-daniel",
      }),
    }));
    assert.equal(syncRes.status, 200);
    assert.equal(fixture.scheduledAlarm, null, "clean session must cancel stale idle commit alarm");
    assert.ok(fixture.deleteAlarmCalls >= 1);
  } finally {
    await host.onSocketClose(fakeSocket);
    peer.destroy();
  }
});

test("ChannelBlockSession persists initial hydrated crdtEpoch immediately so DO hibernation keeps one CRDT ancestry", async () => {
  const h = createHarness({ initialBody: "全部执行\n\nxmatrix 不是 ade", initialVersion: 1 });
  const daniel = makeYjsPeer("c-daniel", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);

  // Even before any dirty keystroke, initial hydration persisted the Y.Doc and minted a crdtEpoch.
  assert.ok(h.persisted, "initial hydration must persist CRDT snapshot immediately");
  const initialEpoch = h.persisted.crdtEpoch;
  assert.equal(typeof initialEpoch, "string");
  assert.ok(initialEpoch.length > 0);
  assert.equal(daniel.notices[0]?.type, "session");
  assert.equal(daniel.notices[0]?.crdtEpoch, initialEpoch);

  // Simulate DO hibernation + wake using the persisted snapshot: same crdtEpoch, zero text duplication.
  const resumedSession = new ChannelBlockSession({
    channelId: "chan-crdt",
    blockId: "blk-1",
    loadBlock: async () => {
      throw new Error("must not cold-rehydrate from PG when persisted snapshot exists");
    },
    commitBlock: async () => {
      throw new Error("unexpected commit");
    },
    persist: async () => {},
    clearPersisted: async () => {},
    send: () => {},
    broadcast: () => {},
    close: () => {},
  });
  await resumedSession.ensureLoaded(daniel.principal, h.persisted);
  resumedSession.connect({ id: daniel.id, principal: daniel.principal, canEdit: true }, { resumed: true });

  const editFrame = daniel.mutate((_doc, frag) => {
    const secondPara = frag.get(1);
    const text = secondPara.get(0);
    text.insert(text.length, " 这个可以作为文章标题");
  });
  await resumedSession.receive(daniel.id, editFrame);
  assert.equal(
    resumedSession.currentMarkdown(),
    "全部执行\n\nxmatrix 不是 ade 这个可以作为文章标题",
    "hibernation resume must merge cleanly without duplicating block paragraphs",
  );
  await resumedSession.destroy();
  await h.session.disconnect(daniel.id);
  daniel.destroy();
});

test("ChannelBlockDoHost closes stale pre-upgrade hibernated sockets if persisted Y.Doc state is missing", async () => {
  const fixture = createDoHostFixture({
    channelId: "chan-legacy",
    blockId: "blk-legacy",
    connectionId: "conn-legacy",
  });
  await fixture.host.onSocketMessage(
    fixture.fakeSocket,
    new Uint8Array([CHANNEL_BLOCK_YJS_MSG_SYNC, 0, 1, 0]).buffer,
  );
  assert.equal(
    fixture.closedCode,
    4010,
    "stale hibernated socket without persisted Y.Doc must be closed for clean epoch reset",
  );
});

test("ChannelBlockSession preserves diffPreviousBody across silent-then-notify flush and broadcasts committed before persist settles", async () => {
  const order = [];
  let releasePersist;
  const h = createHarness({ initialBody: "Initial spec", initialVersion: 1 });
  const origPersist = h.session["ports"].persist;
  h.session["ports"].persist = async (state) => {
    order.push("persist_start");
    if (releasePersist) await releasePersist;
    await origPersist(state);
    order.push("persist_end");
  };
  const daniel = makeYjsPeer("c-daniel", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);
  try {
    const editFrame = daniel.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(text.length, " + fast diff");
    });
    await h.session.receive(daniel.id, editFrame);

    // 1) Silent flush persists new body without waking Agents.
    await h.session.receive(daniel.id, encodeFlushFrame({ notifyAgents: false, reason: "pause" }));
    assert.equal(h.commits.length, 1);
    assert.equal(h.commits[0].notifyAgents, false);
    assert.equal(h.commits[0].diffPreviousBody, undefined);

    // 2) Subsequent notify flush must carry diffPreviousBody = "Initial spec" so Agents get the real diff,
    //    and broadcast `committed` before waiting on persist().
    order.length = 0;
    let resolvePersist;
    releasePersist = new Promise((resolve) => { resolvePersist = resolve; });
    const noticesBefore = daniel.notices.length;
    const flushPromise = h.session.receive(daniel.id, encodeFlushFrame({ notifyAgents: true, reason: "pause" }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(
      daniel.notices.length,
      noticesBefore + 1,
      "committed notice must reach clients before DO persistSnapshot completes",
    );
    assert.equal(daniel.notices.at(-1)?.type, "committed");
    resolvePersist();
    await flushPromise;

    assert.equal(h.commits.length, 2);
    assert.equal(h.commits[1].notifyAgents, true);
    assert.equal(h.commits[1].body, "Initial spec + fast diff");
    assert.equal(h.commits[1].diffPreviousBody, "Initial spec");
  } finally {
    await h.session.disconnect(daniel.id);
    daniel.destroy();
  }
});

test("ChannelBlockSession pause flush lands prose live and holds the summon being edited in place", async () => {
  const h = createHarness({ initialBody: "@antigravity machine:srv-demo model:opus fix", initialVersion: 2 });
  const editor = makeYjsPeer("c-editor", { id: "u-editor", label: "Editor" });
  await h.join(editor);
  const daniel = editor;
  try {
    const frame = daniel.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      const at = text.toString().indexOf("opus");
      text.delete(at, "opus".length);
      text.insert(at, "sonnet");
      text.insert(text.length, " the login bug");
    });
    await h.session.receive(daniel.id, frame);
    assert.equal(h.session.currentMarkdown(), "@antigravity machine:srv-demo model:sonnet fix the login bug");
    // The prose changed, so an idle flush has something to land.
    assert.equal(h.session.shouldDeferIdleFlush(), false);

    await h.session.receive(daniel.id, encodeFlushFrame({ notifyAgents: true, reason: "pause" }));
    assert.equal(h.commits.at(-1).body, "@antigravity machine:srv-demo model:opus fix the login bug");
    // The edited summon is still held in the live document, waiting to land.
    assert.equal(h.session.hasPendingEdits, true);
    assert.equal(h.session.currentMarkdown(), "@antigravity machine:srv-demo model:sonnet fix the login bug");
    assert.equal(h.session.shouldDeferIdleFlush(), true);

    await h.session.receive(daniel.id, encodeFlushFrame({ notifyAgents: true, reason: "shortcut" }));
    assert.equal(h.commits.at(-1).body, "@antigravity machine:srv-demo model:sonnet fix the login bug");
    assert.equal(h.session.hasPendingEdits, false);
  } finally {
    await h.session.disconnect(daniel.id);
    daniel.destroy();
  }
});

test("ChannelBlockSession defers idle auto-flush while editing an agent collaboration declaration and suppresses notify on incomplete disconnect", async () => {
  const h = createHarness({
    initialBody: "@antigravity machine:srv-demo model:claude-opus-5-5",
    initialVersion: 1,
  });
  const daniel = makeYjsPeer("c-daniel", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);
  try {
    // User backspaces model value leaving incomplete `model:`
    const incompleteFrame = daniel.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      const cur = text.toString();
      text.delete(cur.indexOf("claude-opus-5-5"), "claude-opus-5-5".length);
    });
    await h.session.receive(daniel.id, incompleteFrame);
    assert.equal(h.session.currentMarkdown(), "@antigravity machine:srv-demo model:");
    assert.equal(h.session.shouldDeferIdleFlush(), true);
    assert.equal(h.session.hasIncompleteDeclaration(), true);

    // User finishes typing complete new model -> the summon is still held in place for the idle alarm until it lands
    const completeFrame = daniel.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(text.length, "gemini-4-neon");
    });
    await h.session.receive(daniel.id, completeFrame);
    assert.equal(h.session.currentMarkdown(), "@antigravity machine:srv-demo model:gemini-4-neon");
    assert.equal(h.session.shouldDeferIdleFlush(), true);
    assert.equal(h.session.hasIncompleteDeclaration(), false);

    // Non-explicit blur flush holds unlanded declarative commands in draft (only explicit `shortcut` lands them).
    await h.session.receive(daniel.id, encodeFlushFrame({ notifyAgents: true, reason: "blur" }));
    assert.equal(h.commits.length, 0);
    assert.equal(h.session.shouldDeferIdleFlush(), true);

    // Explicit shortcut flush (`Enter` / `⌘↵`) commits atomically with notifyAgents: true.
    await h.session.receive(daniel.id, encodeFlushFrame({ notifyAgents: true, reason: "shortcut" }));
    assert.equal(h.commits.length, 1);
    assert.equal(h.commits[0].body, "@antigravity machine:srv-demo model:gemini-4-neon");
    assert.equal(h.commits[0].notifyAgents, true);
    assert.equal(h.session.shouldDeferIdleFlush(), false);

    // Editing into an incomplete declaration alongside prose and disconnecting persists ONLY the prose while holding the unlanded command.
    const abandonedFrame = daniel.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      const cur = text.toString();
      text.delete(cur.indexOf("gemini-4-neon"), "gemini-4-neon".length);
      text.insert(text.length, " 补充说明");
    });
    await h.session.receive(daniel.id, abandonedFrame);
    assert.equal(h.session.hasIncompleteDeclaration(), true);
  } finally {
    await h.session.disconnect(daniel.id);
    daniel.destroy();
  }
  assert.equal(h.commits.length, 2);
  assert.equal(h.commits[1].body, "@antigravity machine:srv-demo model:gemini-4-neon 补充说明");
  assert.equal(h.commits[1].notifyAgents, false);
});

test("ChannelBlockSession non-shortcut flush preserves unlanded live edits even when commitBlock returns a normalized persistedBody", async () => {
  const h = createHarness({
    initialBody: "@antigravity machine:srv-demo model:opus old text",
    initialVersion: 2,
    onCommit: async (input) => ({
      entityVersion: 3,
      editedAt: "2026-12-06T12:00:00.000Z",
      body: `${input.body} (server note)`,
    }),
  });
  const peer = makeYjsPeer("c-hold", { id: "u-hold", label: "Daniel" });
  await h.join(peer);
  try {
    const update = peer.mutate((_doc, frag) => {
      const node = frag.get(0).get(0);
      const next = node.toString().replace("model:opus", "model:sonnet") + " + new prose";
      node.delete(0, node.length);
      node.insert(0, next);
    });
    await h.session.receive(peer.id, update);
    await h.session.flush({ notifyAgents: true, reason: "pause" });
    assert.match(h.session.currentMarkdown(), /model:sonnet/);
    assert.match(h.session.currentMarkdown(), /\+ new prose/);
    assert.match(h.session.currentMarkdown(), /\(server note\)/);
  } finally {
    await h.session.disconnect(peer.id);
    peer.destroy();
  }
});

test("ChannelBlockDoHost sync updates or clears dormant persisted snapshot with zero sockets so stale text cannot revive", async () => {
  const seedDoc = new Y.Doc();
  updateYFragment(seedDoc, seedDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT), markdownToPageDoc("旧消息"), {
    mapping: new Map(),
    isOMark: new Map(),
  });
  const fixture = createDoHostFixture({
    channelId: "chan-dormant",
    blockId: "blk-dormant",
    connected: false,
    persistedState: {
      update: Y.encodeStateAsUpdate(seedDoc),
      committedBody: "旧消息",
      entityVersion: 1,
      dirty: false,
    },
  });
  const response = await fixture.host.onRequest(new Request("https://do.internal/internal/channel-block/sync", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      channelId: "chan-dormant",
      blockId: "blk-dormant",
      entityVersion: 2,
      body: "新消息",
      authorLabel: "Daniel",
      authorId: "u-daniel",
    }),
  }));
  assert.equal(response.status, 200);
  const json = await response.json();
  assert.equal(json.applied, true);
  assert.equal(json.body, "新消息");
  const persisted = fixture.storageMap.get("channelBlockState");
  assert.ok(persisted, "dormant DO preserves compacted CRDT snapshot across hibernation");
  assert.equal(persisted.committedBody, "新消息", "dormant CRDT snapshot advances to latest external body so stale text cannot revive");
  assert.equal(persisted.entityVersion, 2);
  assert.equal(persisted.dirty, false);
  seedDoc.destroy();
});

test("ChannelBlockSession never flushes unresolved client attachment UUIDs and reconciles them cleanly on external HTTP commit", async () => {
  const initialBody = "本频道此前规划的所有整改项至此已全部闭环。";
  const uploadUuid = "869b08e2-87b2-408e-a70b-5396cfe21b0e";
  const h = createHarness({ initialBody, initialVersion: 1 });
  const daniel = makeYjsPeer("c-daniel-img", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);
  try {
    // 1) User pastes an image into an Agent's block -> Y.Doc receives temporary/uploaded UUID.
    const withUuid = `${initialBody}\n\n![image.png](attachment:${uploadUuid})`;
    const pasteUpdate = daniel.mutate((doc, frag) => {
      updateYFragment(doc, frag, markdownToPageDoc(withUuid), { mapping: new Map(), isOMark: new Map() });
    });
    await h.session.receive(daniel.id, pasteUpdate);
    assert.equal(h.session.hasPendingEdits, true);
    assert.equal(
      h.session.shouldDeferIdleFlush(),
      true,
      "idle alarm must defer flushing while an unresolved client attachment UUID is in the Y.Doc",
    );

    // Explicit flush while unresolved UUID is present must also skip instead of writing raw UUID to Postgres.
    const skippedFlush = await h.session.flush({ notifyAgents: true, reason: "pause" });
    assert.equal(skippedFlush, null);
    assert.equal(h.commits.length, 0);

    // 2) User keeps typing while HTTP PATCH is in flight; HTTP PATCH lands canonical `attachment:1`.
    const withTyping = `${withUuid}\n\n这个一直在文档末尾，其实还是违背了设计`;
    const typeUpdate = daniel.mutate((doc, frag) => {
      updateYFragment(doc, frag, markdownToPageDoc(withTyping), { mapping: new Map(), isOMark: new Map() });
    });
    await h.session.receive(daniel.id, typeUpdate);

    const synced = await h.session.applyExternalEdit({
      entityVersion: 2,
      body: `${initialBody}\n\n![image.png](attachment:1)`,
      authorLabel: "Daniel",
      authorId: "u-daniel",
    });
    assert.equal(synced.applied, true);
    assert.equal(synced.hadConflict, false);
    const expectedMerged = `${initialBody}\n\n![image.png](attachment:1)\n\n这个一直在文档末尾，其实还是违背了设计`;
    assert.equal(synced.body, expectedMerged);
    assert.equal(h.session.currentMarkdown(), expectedMerged);
    assert.equal(readClientMarkdown(daniel.doc), expectedMerged);
    assert.equal(h.session.currentMarkdown().includes("Concurrent edit"), false);
    assert.equal(h.session.currentMarkdown().includes(uploadUuid), false);

    // 3) Now that the UUID was reconciled to `attachment:1`, the trailing prose flushes cleanly.
    assert.equal(h.session.shouldDeferIdleFlush(), false);
    await h.session.flush({ notifyAgents: true, reason: "pause" });
    assert.equal(h.commits.length, 1);
    assert.equal(h.commits[0].body, expectedMerged);
  } finally {
    await h.session.disconnect(daniel.id);
    h.peers.delete(daniel.id);
    daniel.destroy();
  }

  // 4) Blur/close race: user pastes image and immediately closes editor while HTTP PATCH is in flight.
  //    Socket disconnect must NOT flush raw `attachment:<uuid>` to PostgreSQL.
  const h2 = createHarness({ initialBody, initialVersion: 1 });
  const danielBlur = makeYjsPeer("c-daniel-blur", { id: "u-daniel", label: "Daniel" });
  await h2.join(danielBlur);
  const blurUpdate = danielBlur.mutate((doc, frag) => {
    updateYFragment(doc, frag, markdownToPageDoc(`${initialBody}\n\n![image.png](attachment:${uploadUuid})`), {
      mapping: new Map(),
      isOMark: new Map(),
    });
  });
  await h2.session.receive(danielBlur.id, blurUpdate);
  await h2.session.disconnect(danielBlur.id);
  h2.peers.delete(danielBlur.id);
  danielBlur.destroy();
  assert.equal(h2.commits.length, 0, "disconnect must never persist unresolved client attachment UUIDs");

  // 5) Literal attachment examples inside code fences or inline code never block flushing.
  const h3 = createHarness({ initialBody: "Docs", initialVersion: 1 });
  const docsPeer = makeYjsPeer("c-docs", { id: "u-daniel", label: "Daniel" });
  await h3.join(docsPeer);
  try {
    const withCodeExample = "Docs\n\nUse `![example.png](attachment:tmp-1)` in code.";
    const codeUpdate = docsPeer.mutate((doc, frag) => {
      updateYFragment(doc, frag, markdownToPageDoc(withCodeExample), { mapping: new Map(), isOMark: new Map() });
    });
    await h3.session.receive(docsPeer.id, codeUpdate);
    assert.equal(h3.session.shouldDeferIdleFlush(), false);
    await h3.session.flush({ notifyAgents: true, reason: "pause" });
    assert.equal(h3.commits.length, 1);
    assert.equal(h3.commits[0].body, withCodeExample);
  } finally {
    await h3.session.disconnect(docsPeer.id);
    h3.peers.delete(docsPeer.id);
    docsPeer.destroy();
  }
});

test("ChannelBlockSession.submitExternalEdit single-writer path serializes behind flush, merges cleanly with zero conflict markers, and handles idle/active editors", async () => {
  const h = createHarness({ initialBody: "Paragraph A original\n\nParagraph B", initialVersion: 1 });
  const daniel = makeYjsPeer("c-daniel", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);
  try {
    // 1) Parked cursor (clean session): external Agent edit lands cleanly in Y.Doc.
    const parkedReceipt = await h.session.submitExternalEdit({
      incomingBody: "Paragraph A original\n\nParagraph B refined by Agent",
      baseBody: "Paragraph A original\n\nParagraph B",
      authorLabel: "claude:1",
      commitExternal: async (convergedBody) => ({
        entityVersion: 2,
        body: convergedBody,
        editedAt: "2026-12-07T08:30:00.000Z",
      }),
    });
    assert.equal(parkedReceipt.body, "Paragraph A original\n\nParagraph B refined by Agent");
    assert.equal(h.session.currentMarkdown(), "Paragraph A original\n\nParagraph B refined by Agent");
    assert.equal(readClientMarkdown(daniel.doc), "Paragraph A original\n\nParagraph B refined by Agent");

    // 2) Active dirty human typing in Paragraph A + overlapping Agent edit in Paragraph A & B:
    //    Non-overlapping Paragraph B change lands, human's live typing in Paragraph A stays intact,
    //    and ZERO conflict markers are ever injected!
    const typing = replacePeerMarkdown(daniel, "Paragraph A edited by Daniel\n\nParagraph B refined by Agent");
    await h.session.receive(daniel.id, typing);
    assert.equal(h.session.hasPendingEdits, true);

    const activeReceipt = await h.session.submitExternalEdit({
      incomingBody: "Paragraph A rewritten by Agent\n\nParagraph B finalized by Agent",
      baseBody: "Paragraph A original\n\nParagraph B refined by Agent",
      authorLabel: "claude:1",
      commitExternal: async (convergedBody) => ({
        entityVersion: 3,
        body: convergedBody,
        editedAt: "2026-12-07T08:31:00.000Z",
      }),
    });
    assert.equal(activeReceipt.body, "Paragraph A edited by Daniel\n\nParagraph B finalized by Agent");
    assert.equal(activeReceipt.body.includes("Concurrent edit"), false);
    assert.equal(h.session.currentMarkdown(), "Paragraph A edited by Daniel\n\nParagraph B finalized by Agent");
    assert.equal(readClientMarkdown(daniel.doc), "Paragraph A edited by Daniel\n\nParagraph B finalized by Agent");
    assert.equal(daniel.notices.at(-1)?.type, "external_sync");
    assert.equal(daniel.notices.at(-1)?.hadConflict, false);
  } finally {
    await h.session.disconnect(daniel.id);
    h.peers.delete(daniel.id);
    daniel.destroy();
  }

  // 3) ChannelBlockDoHost /internal/channel-block/submit-edit fast-paths with { handled: false } when no live sockets exist.
  const dormantFixture = createDoHostFixture({
    channelId: "chan-fastpath",
    blockId: "blk-fastpath",
    connected: false,
  });
  const fastRes = await dormantFixture.host.onRequest(new Request("https://do.internal/internal/channel-block/submit-edit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      channelId: "chan-fastpath",
      blockId: "blk-fastpath",
      authorLabel: "claude:1",
      command: { body: "Updated externally" },
    }),
  }));
  assert.equal(fastRes.status, 200);
  const fastJson = await fastRes.json();
  assert.deepEqual(fastJson, { handled: false, reason: "no_live_editors" });
});

function replacePeerMarkdown(peer, markdown) {
  return peer.mutate((doc, frag) => {
    updateYFragment(doc, frag, markdownToPageDoc(markdown), { mapping: new Map(), isOMark: new Map() });
  });
}

test("ChannelBlockSession.submitExternalEdit never lets a stale same-author REST PATCH truncate newer live Yjs typing", async () => {
  const h = createHarness({ initialBody: "Initial note", initialVersion: 1 });
  const daniel = makeYjsPeer("c-daniel-sole", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);
  try {
    // Daniel types a full sentence over Yjs while an earlier REST PATCH carrying only the prefix is still in flight.
    const fullLiveSentence = "Initial note — channel:2493668a-86ef-5d07-6422-a5ecd9cbc2b3 full follow-up typed after pause";
    await h.session.receive(daniel.id, replacePeerMarkdown(daniel, fullLiveSentence));
    assert.equal(h.session.hasPendingEdits, true);

    const receipt = await h.session.submitExternalEdit({
      incomingBody: "Initial note — channel:2493668a-86ef-5d07-6422-a5ecd9cbc2b3",
      baseBody: "Initial note",
      authorLabel: "Daniel",
      authorId: "u-daniel",
      commitExternal: async (convergedBody) => ({
        entityVersion: 2,
        body: convergedBody,
        editedAt: "2026-12-07T11:32:45.000Z",
      }),
    });

    assert.equal(receipt.body, fullLiveSentence);
    assert.equal(readClientMarkdown(daniel.doc), fullLiveSentence);
  } finally {
    await h.session.disconnect(daniel.id);
    h.peers.delete(daniel.id);
    daniel.destroy();
  }
});

test("ChannelBlockSession.applyExternalEdit preserves a connected human's pending empty paragraph", async () => {
  const h = createHarness({ initialBody: "Line one", initialVersion: 1 });
  const daniel = makeYjsPeer("c-daniel-empty-line", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);
  try {
    // Human hits Enter at end of block and pauses before typing/dictating.
    const enterUpdate = daniel.mutate((_doc, frag) => {
      frag.insert(frag.length, [new Y.XmlElement("paragraph")]);
    });
    await h.session.receive(daniel.id, enterUpdate);

    const outcome = await h.session.applyExternalEdit({
      entityVersion: 2,
      body: "Line one updated by agent",
      authorLabel: "claude:1",
    });
    assert.equal(outcome.applied, true);

    const liveDoc = yXmlFragmentToProseMirrorRootNode(daniel.fragment, pageSchema);
    assert.equal(liveDoc.childCount, 2, "human's waiting blank paragraph must not be swallowed");
    assert.equal(liveDoc.child(0).textContent, "Line one updated by agent");
    assert.equal(liveDoc.child(1).content.size, 0);
  } finally {
    await h.session.disconnect(daniel.id);
    h.peers.delete(daniel.id);
    daniel.destroy();
  }
});

test("ChannelBlockSession.ensureLoaded hydrates directly from prefetchedHead without duplicate loadBlock PG reads", async () => {
  let loadBlockCalls = 0;
  const session = new ChannelBlockSession({
    channelId: "ch-prefetch",
    blockId: "blk-prefetch",
    loadBlock: async () => {
      loadBlockCalls += 1;
      return { body: "Should not be called", entityVersion: 99 };
    },
    commitBlock: async ({ body }) => ({
      entityVersion: 5,
      editedAt: "2026-12-07T21:30:00.000Z",
      body,
    }),
    send: () => {},
    broadcast: () => {},
    close: () => {},
  });
  try {
    await session.ensureLoaded(
      { id: "u-daniel", label: "Daniel" },
      null,
      { body: "Prefetched authoritative body", entityVersion: 4 },
    );
    assert.equal(loadBlockCalls, 0, "prefetchedHead must eliminate the duplicate Postgres read");
    assert.equal(session.currentMarkdown(), "Prefetched authoritative body");
    assert.equal(session.currentEntityVersion, 4);
  } finally {
    session.hibernate();
  }
});

test("ChannelBlockSession emptying a block stays quiet on pause/idle and tombstones unidirectionally on blur/disconnect", async () => {
  const h = createHarness({
    initialBody: "这是 Stripe Payment Links 的产品介绍 @antigravity",
    initialVersion: 1,
    onTombstone: async () => {},
  });
  const daniel = makeYjsPeer("c-daniel-del", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);

  try {
    // 1. User clears the entire Agent block (including an @mention).
    const clearUpdate = daniel.mutate((_doc, frag) => {
      frag.delete(0, frag.length);
      frag.insert(0, [new Y.XmlElement("paragraph")]);
    });
    await h.session.receive(daniel.id, clearUpdate);
    assert.equal(h.session.currentMarkdown(), "");
    assert.equal(h.session.hasPendingEdits, true);

    // 2. While still editing, pause & idle defer silently without error notices or premature deletion.
    assert.equal(h.session.shouldDeferIdleFlush(), true);
    assert.equal(h.session.shouldDeferIdleFlush({ allowTombstoneEmpty: true }), false);
    await h.session.receive(daniel.id, encodeFlushFrame({ notifyAgents: false, reason: "pause" }));
    assert.equal(h.tombstones.length, 0);
    assert.equal(h.commits.length, 0);
    assert.equal(daniel.notices.filter((n) => n.type === "error").length, 0);

    // 3. Explicit blur flushes empty Y.Doc with shared commandId + expectedEntityVersion -> single-writer DO tombstones in PG, broadcasts `closed`, clears DO storage.
    await h.session.receive(daniel.id, encodeFlushFrame({
      notifyAgents: false,
      reason: "blur",
      commandId: "op-cursor-del-1",
      expectedEntityVersion: 1,
    }));
    assert.equal(h.commits.length, 0, "empty block must tombstone rather than commit blank body");
    assert.equal(h.tombstones.length, 1);
    assert.equal(h.tombstones[0].principal.id, "u-daniel");
    assert.equal(h.tombstones[0].reason, "recalled");
    assert.equal(h.tombstones[0].commandId, "op-cursor-del-1");
    assert.equal(h.tombstones[0].expectedEntityVersion, 1);
    assert.equal(daniel.notices.at(-1)?.type, "closed");
    assert.equal(daniel.notices.at(-1)?.reason, "recalled");
    assert.equal(daniel.closed?.code, 1000);
    assert.equal(h.session.loaded, false);
    assert.equal(h.clearCount, 1);
    assert.equal(h.persisted, null);
  } finally {
    daniel.destroy();
  }
});

test("ChannelBlockSession rejects stale expectedEntityVersion empty-block delete when a concurrent edit already advanced version", async () => {
  const h = createHarness({
    initialBody: "Cursor reply v1",
    initialVersion: 1,
    onTombstone: async () => {},
  });
  const alice = makeYjsPeer("c-alice-stale", { id: "u-alice", label: "Alice" });
  await h.join(alice);

  try {
    // Collaborator B commits v2 before Alice's stale v1 empty-delete flush arrives.
    const ext = await h.session.applyExternalEdit({
      entityVersion: 2,
      body: "Cursor reply edited by B",
      authorLabel: "Bob",
    });
    assert.equal(ext.applied, true);
    assert.equal(h.session.currentEntityVersion, 2);

    const clearUpdate = alice.mutate((_doc, frag) => {
      frag.delete(0, frag.length);
      frag.insert(0, [new Y.XmlElement("paragraph")]);
    });
    await h.session.receive(alice.id, clearUpdate);
    await h.session.receive(alice.id, encodeFlushFrame({
      notifyAgents: false,
      reason: "blur",
      commandId: "op-stale-v1",
      expectedEntityVersion: 1,
    }));

    assert.equal(h.tombstones.length, 0, "stale v1 delete must not tombstone v2 block");
    assert.equal(alice.notices.at(-1)?.type, "error");
    assert.equal(alice.notices.at(-1)?.code, "message_version_conflict");
    assert.equal(h.session.currentMarkdown(), "Cursor reply edited by B");
    assert.equal(readClientMarkdown(alice.doc), "Cursor reply edited by B");
    assert.equal(h.session.hasPendingEdits, false);
  } finally {
    await h.session.disconnect(alice.id);
    h.peers.delete(alice.id);
    alice.destroy();
  }
});

async function joinClearAndBlurEmptyBlock(h, peer) {
  await h.join(peer);
  const clearUpdate = peer.mutate((_doc, frag) => {
    frag.delete(0, frag.length);
    frag.insert(0, [new Y.XmlElement("paragraph")]);
  });
  await h.session.receive(peer.id, clearUpdate);
  await h.session.receive(peer.id, encodeFlushFrame({ notifyAgents: false, reason: "blur" }));
}

test("ChannelBlockSession rolls back empty Y.Doc to committedBody when tombstoneBlock is rejected (zero split-brain)", async () => {
  const originalBody = "Protected block content";
  const h = createHarness({
    initialBody: originalBody,
    initialVersion: 1,
    onTombstone: async () => {
      throw Object.assign(new Error("Forbidden"), { code: "forbidden", status: 403 });
    },
  });
  const user = makeYjsPeer("c-user-reject", { id: "u-viewer", label: "Viewer" });

  try {
    await joinClearAndBlurEmptyBlock(h, user);

    assert.equal(user.notices.at(-1)?.type, "error");
    assert.equal(user.notices.at(-1)?.code, "forbidden");
    assert.equal(h.session.currentMarkdown(), originalBody, "DO memory must revert to committedBody on tombstone error");
    assert.equal(readClientMarkdown(user.doc), originalBody, "peer Y.Doc must receive rollback so memory and PG match");
    assert.equal(h.session.hasPendingEdits, false);
    assert.equal(h.persisted?.dirty, false);
  } finally {
    await h.session.disconnect(user.id);
    h.peers.delete(user.id);
    user.destroy();
  }
});

test("ChannelBlockSession preserves emptied Y.Doc across transient 503 tombstone failure and settles on retry after hibernation", async () => {
  const originalBody = "Draft block being deleted during outage";
  let tombstoneAttempts = 0;
  const h = createHarness({
    initialBody: originalBody,
    initialVersion: 1,
    onTombstone: async () => {
      tombstoneAttempts += 1;
      if (tombstoneAttempts === 1) {
        throw Object.assign(new Error("Database temporarily unavailable"), {
          code: "postgres_unavailable",
          status: 503,
        });
      }
    },
  });
  const user = makeYjsPeer("c-user-503-tomb", { id: "u-daniel", label: "Daniel" });

  try {
    await joinClearAndBlurEmptyBlock(h, user);

    assert.equal(tombstoneAttempts, 1);
    assert.equal(user.notices.at(-1)?.type, "error");
    assert.equal(user.notices.at(-1)?.code, "postgres_unavailable");
    assert.equal(h.session.lastFlushOutcome, "transient_error");
    assert.equal(h.session.currentMarkdown(), "", "transient 503 must NEVER roll back emptied Y.Doc to old committedBody");
    assert.equal(readClientMarkdown(user.doc), "", "peer Y.Doc must stay empty on transient 503");
    assert.equal(h.session.hasPendingEdits, true, "dirty flag must remain true so alarm/disconnect retries");
    assert.equal(h.persisted?.dirty, true, "persisted DO snapshot must preserve pending empty deletion across hibernation");

    // Simulate DO hibernation + reload + retry flush once PG recovers.
    const persistedDuringOutage = h.persisted;
    h.session.hibernate();
    await h.session.ensureLoaded(user.principal, persistedDuringOutage);
    h.session.connect({ id: user.id, principal: user.principal, canEdit: true }, { resumed: true });
    await h.session.flush({ notifyAgents: false, reason: "disconnect" });

    assert.equal(tombstoneAttempts, 2, "retry after hibernation must invoke tombstoneBlock again");
    assert.equal(h.session.lastFlushOutcome, "committed");
    assert.equal(h.tombstones.length, 1, "second attempt succeeds and records the single committed tombstone");
  } finally {
    await h.session.disconnect(user.id);
    h.peers.delete(user.id);
    user.destroy();
  }
});

test("ChannelBlockSession preserves unnotifiedCommit across DO hibernation and flushes notifyAgents on settle or disconnect", async () => {
  const h = createHarness({ initialBody: "Initial spec", initialVersion: 1 });
  const daniel = makeYjsPeer("c-daniel-hib", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);

  try {
    // 1) User appends a question and Stage 1 (450ms pause) commits silently (`notifyAgents: false`).
    const editFrame = daniel.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(text.length, "\n\n我想知道有没有一些例子可以验收？");
    });
    await h.session.receive(daniel.id, editFrame);
    await h.session.receive(daniel.id, encodeFlushFrame({ notifyAgents: false, reason: "pause" }));
    assert.equal(h.commits.length, 1);
    assert.equal(h.commits[0].notifyAgents, false);
    assert.equal(h.session.hasPendingEdits, false);
    assert.equal(h.session.hasUnnotifiedCommit, true);
    assert.equal(h.persisted?.unnotifiedCommit, true);
    assert.equal(h.persisted?.lastNotifiedBody, "Initial spec");

    // 2) Simulate Cloudflare DO hibernation between the 450ms silent save and the 3.5s settle flush.
    const persistedBeforeHibernate = h.persisted;
    h.session.hibernate();
    await h.session.ensureLoaded(daniel.principal, persistedBeforeHibernate);
    h.session.connect({ id: daniel.id, principal: daniel.principal, canEdit: true }, { resumed: true });
    assert.equal(h.session.hasUnnotifiedCommit, true, "rehydrated DO must retain unnotifiedCommit across hibernation");

    // 3) Stage 2 settle flush (`notifyAgents: true`) must commit and carry diffPreviousBody = "Initial spec".
    await h.session.receive(daniel.id, encodeFlushFrame({ notifyAgents: true, reason: "pause" }));
    assert.equal(h.commits.length, 2, "settle flush after hibernation must NOT be skipped");
    assert.equal(h.commits[1].notifyAgents, true);
    assert.equal(h.commits[1].diffPreviousBody, "Initial spec");
    assert.equal(h.session.hasUnnotifiedCommit, false);
    assert.equal(h.persisted?.unnotifiedCommit, false);

    // 4) Backwards-compat: a pre-upgrade persisted snapshot without `unnotifiedCommit` boolean
    //    still recovers unnotified state from `lastNotifiedBody !== committedBody`, and
    //    disconnecting before the settle flush still delivers `notifyAgents: true`.
    const edit2 = daniel.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(text.length, " 补充一个问题");
    });
    await h.session.receive(daniel.id, edit2);
    await h.session.receive(daniel.id, encodeFlushFrame({ notifyAgents: false, reason: "pause" }));
    assert.equal(h.commits.length, 3);
    assert.equal(h.commits[2].notifyAgents, false);
    const { unnotifiedCommit: _legacyOmitted, ...legacyPersisted } = h.persisted;
    h.session.hibernate();
    await h.session.ensureLoaded(daniel.principal, legacyPersisted);
    h.session.connect({ id: daniel.id, principal: daniel.principal, canEdit: true }, { resumed: true });
    assert.equal(h.session.hasUnnotifiedCommit, true, "lastNotifiedBody !== committedBody must recover unnotifiedCommit");

    await h.session.disconnect(daniel.id);
    assert.equal(h.commits.length, 4, "last-client disconnect after silent save must still wake Agents");
    assert.equal(h.commits[3].notifyAgents, true);
    assert.equal(h.commits[3].diffPreviousBody, "Initial spec\n\n我想知道有没有一些例子可以验收？");
    assert.equal(h.persisted?.unnotifiedCommit, false);
  } finally {
    h.peers.delete(daniel.id);
    daniel.destroy();
  }
});

test("ChannelBlockDoHost arms safety-net unnotified settle alarm after silent flush and wakes Agents on alarm", async (t) => {
  const { fixture, peer } = createSeededDoHostPeer({
    channelId: "chan-unnotified-alarm",
    blockId: "blk-unnotified-alarm",
    initialBody: "Initial note",
    lastNotifiedBody: "Initial note",
  });
  const { host, attachment, fakeSocket } = fixture;

  const commits = [];
  let version = 1;
  // Stub commitBlock on the DO session so we observe the exact silent -> alarm-notify transition.
  const readySession = await host["ready"](attachment.principal);
  assert.ok(readySession);
  readySession["ports"].commitBlock = async (input) => {
    commits.push(input);
    version += 1;
    return { entityVersion: version, editedAt: "2026-12-10T22:30:00.000Z", body: input.body };
  };

  let fakeNow = 1_700_000_000_000;
  t.mock.method(Date, "now", () => fakeNow);
  try {
    const edit = peer.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(text.length, "\n\n后续提问");
    });
    await host.onSocketMessage(fakeSocket, edit.buffer.slice(edit.byteOffset, edit.byteOffset + edit.byteLength));
    assert.equal(fixture.scheduledAlarm, fakeNow + CHANNEL_BLOCK_IDLE_COMMIT_MS);

    // Stage 1 silent flush persists body and re-arms the longer safety-net unnotified alarm.
    fakeNow += 450;
    const silentFlush = encodeFlushFrame({ notifyAgents: false, reason: "pause" });
    await host.onSocketMessage(fakeSocket, silentFlush.buffer.slice(silentFlush.byteOffset, silentFlush.byteOffset + silentFlush.byteLength));
    assert.equal(commits.length, 1);
    assert.equal(commits[0].notifyAgents, false);
    assert.equal(fixture.scheduledAlarm, fakeNow + CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS);

    // If the browser tab freezes before sending Stage 2, the DO alarm wakes Agents with diffPreviousBody.
    await host.onAlarm();
    assert.equal(commits.length, 2, "DO safety-net alarm must wake Agents for unnotified silent commit");
    assert.equal(commits[1].notifyAgents, true);
    assert.equal(commits[1].diffPreviousBody, "Initial note");
  } finally {
    peer.destroy();
  }
});

test("Phase 2 ChannelBlockSession forwards recoveryOpIds on FLUSH and broadcasts authoritative settledRecoveryOpIds on committed", async () => {
  const h = createHarness({ initialBody: "abef", initialVersion: 1 });
  const originalCommit = h.session["ports"].commitBlock;
  h.session["ports"].commitBlock = async (input) => {
    const base = await originalCommit(input);
    return {
      ...base,
      ...(input.recoveryOpIds?.length ? { settledRecoveryOpIds: [...input.recoveryOpIds] } : {}),
    };
  };
  const daniel = makeYjsPeer("c-rec", { id: "u-rec", label: "Daniel" });
  await h.join(daniel);
  try {
    await h.session.receive(daniel.id, replacePeerMarkdown(daniel, "ab字ef"));
    await h.session.receive(
      daniel.id,
      encodeFlushFrame({ notifyAgents: true, reason: "blur", recoveryOpIds: ["orph-1", "orph-2"] }),
    );
    assert.equal(h.commits.length, 1);
    assert.deepEqual(h.commits[0].recoveryOpIds, ["orph-1", "orph-2"]);
    const committedNotice = [...daniel.notices].reverse().find((n) => n.type === "committed");
    assert.ok(committedNotice);
    assert.deepEqual(committedNotice.settledRecoveryOpIds, ["orph-1", "orph-2"]);
  } finally {
    await h.session.disconnect(daniel.id);
    h.peers.delete(daniel.id);
    daniel.destroy();
  }
});

test("Phase 2 silent external edit (notifyAgents: false) preserves pending human unnotifiedCommit", async () => {
  const h = createHarness({ initialBody: "@antigravity 修一下", initialVersion: 1 });
  const daniel = makeYjsPeer("c-silent-ext", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);
  try {
    await h.session.receive(daniel.id, replacePeerMarkdown(daniel, "@antigravity 修一下 补充说明"));
    await h.session.receive(daniel.id, encodeFlushFrame({ notifyAgents: false, reason: "pause" }));
    assert.equal(h.session.hasUnnotifiedCommit, true);

    // Silent birthplace backfill arrives with notifyAgents: false — MUST NOT clear human's pending wake!
    await h.session.applyExternalEdit({
      entityVersion: 3,
      body: "@antigravity:2 machine:srv1 修一下 补充说明",
      authorLabel: "system",
      notifyAgents: false,
    });
    assert.equal(h.session.hasUnnotifiedCommit, true, "silent backfill must keep human unnotifiedCommit armed");
  } finally {
    await h.session.disconnect(daniel.id);
    h.peers.delete(daniel.id);
    daniel.destroy();
  }
});

test("Phase 2 ChannelBlockDoHost self-reloads dormant dirty state on 0-socket onAlarm and retries on transient PG failure", async (t) => {
  const { fixture, peer } = createSeededDoHostPeer({
    channelId: "chan-alarm-retry",
    blockId: "blk-alarm-retry",
    initialBody: "Start",
    lastNotifiedBody: "Start",
  });
  const { host, attachment, fakeSocket } = fixture;
  const readySession = await host["ready"](attachment.principal);
  assert.ok(readySession);

  let attempts = 0;
  let version = 1;
  readySession["ports"].commitBlock = async (input) => {
    attempts += 1;
    if (attempts === 1) {
      throw new Error("transient_pg_unavailable");
    }
    version += 1;
    return { entityVersion: version, editedAt: "2026-12-11T03:30:00.000Z", body: input.body };
  };

  let fakeNow = 1_700_000_000_000;
  t.mock.method(Date, "now", () => fakeNow);
  try {
    const edit = replacePeerMarkdown(peer, "Start + unsaved typing");
    await host.onSocketMessage(fakeSocket, edit.buffer.slice(edit.byteOffset, edit.byteOffset + edit.byteLength));
    assert.equal(readySession.hasPendingEdits, true);

    // Simulate 0 sockets + in-memory hibernation while dirty snapshot sits in DO storage.
    fixture.setConnected(false);
    readySession.hibernate();
    assert.equal(readySession.loaded, false);

    // First alarm tick self-reloads persisted dirty snapshot; commitBlock fails once -> alarm MUST stay armed!
    fakeNow += 3_000;
    await host.onAlarm();
    assert.equal(attempts, 1);
    assert.equal(readySession.hasPendingEdits, true);
    assert.equal(
      fixture.scheduledAlarm,
      fakeNow + CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS,
      "transient flush failure must reschedule retry alarm instead of hibernating/dropping edits",
    );

    // Second alarm tick succeeds -> edits persisted, cleanly hibernates, alarm cleared!
    fakeNow += CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS;
    await host.onAlarm();
    assert.equal(attempts, 2);
    assert.equal(readySession.loaded, false);
    assert.equal(fixture.scheduledAlarm, null);
  } finally {
    peer.destroy();
  }
});

function createSettledOpRejectHandler(settledOps, getBody, setBody, onCall) {
  return async (input) => {
    onCall?.(input);
    const dupes = (input.recoveryOpIds ?? []).filter((id) => settledOps.has(id));
    if (dupes.length > 0) {
      throw Object.assign(new Error("Recovery operation was already settled"), {
        code: "recovery_op_already_settled",
        status: 409,
        details: { settledRecoveryOpIds: dupes, currentBody: getBody() },
      });
    }
    setBody(input.body);
    return { entityVersion: 3, editedAt: "2026-12-11T04:40:00.000Z", body: input.body };
  };
}

test("Phase 2 (#117): CRDT 409 recovery_op_already_settled + immediate disconnect never bypasses opId dedup, and transient failure preserves recoveryOpIds across alarm", async () => {
  // 1) Authoritative body is "a字bc"; client flushes "a字字bc" with settled recoveryOpId -> 409 -> immediate disconnect.
  const settledOps = new Set(["orph-1"]);
  let authoritativeBody = "a字bc";
  let commitAttempts = 0;
  const h = createHarness({
    initialBody: authoritativeBody,
    initialVersion: 2,
    onCommit: createSettledOpRejectHandler(
      settledOps,
      () => authoritativeBody,
      (next) => { authoritativeBody = next; },
      () => { commitAttempts += 1; },
    ),
  });
  const peer = makeYjsPeer("c-dup-disc", { id: "u-daniel", label: "Daniel" });
  await h.join(peer);
  await h.session.receive(peer.id, replacePeerMarkdown(peer, "a字字bc"));
  await h.session.receive(
    peer.id,
    encodeFlushFrame({ notifyAgents: true, reason: "blur", recoveryOpIds: ["orph-1"] }),
  );
  // Immediately disconnect last client after 409!
  await h.session.disconnect(peer.id);
  h.peers.delete(peer.id);
  peer.destroy();

  assert.equal(commitAttempts, 1, "immediate disconnect after 409 must NOT re-submit rejected duplicate with empty recoveryOpIds");
  assert.equal(authoritativeBody, "a字bc", "authoritative body must remain a字bc, never a字字bc");
  const errNotice = [...peer.notices].reverse().find((n) => n.type === "error");
  assert.equal(errNotice?.code, "recovery_op_already_settled");
  assert.deepEqual(errNotice?.settledRecoveryOpIds, ["orph-1"]);
  assert.equal(errNotice?.rejectedIncomingBody, "a字字bc");
  assert.equal(errNotice?.currentBody, "a字bc");

  // 2) Transient 503 failure keeps pendingRecoveryOpIds in persisted DO snapshot so disconnect/alarm retry STILL carries them!
  const retryInputs = [];
  let retryAttempt = 0;
  const hRetry = createHarness({
    initialBody: "a字bc",
    initialVersion: 2,
    onCommit: async (input) => {
      retryInputs.push(input);
      retryAttempt += 1;
      if (retryAttempt === 1) {
        throw Object.assign(new Error("postgres_unavailable"), { code: "postgres_unavailable", status: 503 });
      }
      throw Object.assign(new Error("Recovery operation was already settled"), {
        code: "recovery_op_already_settled",
        status: 409,
        details: { settledRecoveryOpIds: ["orph-1"], currentBody: "a字bc" },
      });
    },
  });
  const peer2 = makeYjsPeer("c-503-disc", { id: "u-daniel", label: "Daniel" });
  await hRetry.join(peer2);
  await hRetry.session.receive(peer2.id, replacePeerMarkdown(peer2, "a字字bc"));
  await hRetry.session.receive(
    peer2.id,
    encodeFlushFrame({ notifyAgents: true, reason: "pause", recoveryOpIds: ["orph-1"] }),
  );
  assert.deepEqual(hRetry.persisted?.pendingFlushRecoveryOps, {
    body: "a字字bc",
    opIds: ["orph-1"],
  });
  // Simulate DO hibernation + reload + disconnect flush: recoveryOpIds MUST survive and still be sent!
  const snap = hRetry.persisted;
  hRetry.session.hibernate();
  await hRetry.session.ensureLoaded(peer2.principal, snap);
  hRetry.session.connect({ id: peer2.id, principal: peer2.principal, canEdit: true }, { resumed: true });
  await hRetry.session.disconnect(peer2.id);
  peer2.destroy();
  assert.equal(retryInputs.length, 2);
  assert.deepEqual(retryInputs[1].recoveryOpIds, ["orph-1"], "disconnect retry after hibernation must still carry pendingFlushRecoveryOps");
});

test("Phase 2 (#118-1, #118-2, #121-1, #121-2): atomic Yjs recovery ops survive pre-FLUSH disconnect, drop on undo or partial delete, and unicast 409 to initiator only", async () => {
  const setRecoveryAnchor = (
    doc,
    textNode,
    opId,
    start,
    end,
    snippet,
    tr,
    formatChanges,
    attrChanges,
    deletedTextSlices,
    deletedChildren,
  ) => {
    let deletedIds;
    let createdRange;
    if (tr) {
      deletedIds = [];
      tr.deleteSet.clients.forEach((items, client) => {
        for (const it of items) deletedIds.push([client, it.clock, it.len]);
      });
      const startClock = tr.beforeState?.get(doc.clientID) ?? 0;
      const endClock = Y.decodeStateVector(Y.encodeStateVector(doc)).get(doc.clientID) ?? startClock;
      if (endClock > startClock) createdRange = [doc.clientID, startClock, endClock - startClock];
    }
    doc.getMap("xmatrix_recovery_ops").set(opId, {
      ...(snippet.length > 0
        ? {
            startRel: Array.from(Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(textNode, start, 0))),
            endRel: Array.from(Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(textNode, end, -1))),
          }
        : {}),
      text: snippet,
      ...(deletedIds !== undefined ? { deletedIds } : {}),
      ...(createdRange !== undefined ? { createdRange } : {}),
      ...(formatChanges !== undefined ? { formatChanges } : {}),
      ...(attrChanges !== undefined ? { attrChanges } : {}),
      ...(deletedTextSlices !== undefined ? { deletedTextSlices } : {}),
      ...(deletedChildren !== undefined ? { deletedChildren } : {}),
    });
  };
  const replaceLeadingParagraphWith = (frag, deleteCount, text) => {
    frag.delete(0, deleteCount);
    const nextP = new Y.XmlElement("paragraph");
    const nextText = new Y.XmlText();
    nextText.insert(0, text);
    nextP.insert(0, [nextText]);
    frag.insert(0, [nextP]);
    return nextText;
  };
  const echoCommitReceipt = (commits, baseVersion, editedAt) => async (input) => {
    commits.push(input);
    return {
      entityVersion: baseVersion + commits.length - 1,
      editedAt,
      body: input.body,
      ...(input.recoveryOpIds?.length ? { settledRecoveryOpIds: [...input.recoveryOpIds] } : {}),
    };
  };
  const observePeerSyncFrames = (peer) => {
    const frames = [];
    const orig = peer.receiveFromServer.bind(peer);
    peer.receiveFromServer = (bytes) => {
      orig(bytes);
      const dec = decoding.createDecoder(bytes);
      if (decoding.readVarUint(dec) === CHANNEL_BLOCK_YJS_MSG_SYNC) {
        frames.push(peer.fragment.get(0).get(0).toString());
      }
    };
    return frames;
  };
  // 1) #118-1: Disconnect BEFORE FLUSH arrives — Yjs SYNC frame atomically carried `xmatrix_recovery_ops["orph-1"]`.
  let authBody1 = "a字bc";
  const settled1 = new Set(["orph-1"]);
  const commits1 = [];
  const h1 = createHarness({
    initialBody: authBody1,
    initialVersion: 2,
    onCommit: createSettledOpRejectHandler(
      settled1,
      () => authBody1,
      (next) => { authBody1 = next; },
      (input) => commits1.push(input),
    ),
  });
  const peer1 = makeYjsPeer("c-preflush", { id: "u-daniel", label: "Daniel" });
  await h1.join(peer1);
  const atomicFrame = peer1.mutate((doc, frag) => {
    const text = frag.get(0).get(0);
    text.insert(2, "字");
    doc.getMap("xmatrix_recovery_ops").set("orph-1", {
      startRel: Array.from(Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(text, 2, 0))),
      endRel: Array.from(Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(text, 3, -1))),
      text: "字",
    });
  });
  await h1.session.receive(peer1.id, atomicFrame);
  // Disconnect immediately WITHOUT ever sending a FLUSH frame!
  await h1.session.disconnect(peer1.id);
  peer1.destroy();
  assert.equal(commits1.length, 1);
  assert.deepEqual(commits1[0].recoveryOpIds, ["orph-1"], "disconnect before FLUSH must carry atomic Yjs recoveryOpId");
  assert.equal(authBody1, "a字bc", "authoritative body must stay a字bc, never a字字bc");

  // 2) #118-2: 503 failure on "a字bc" (with orph-2) -> Undo "字" + type "." -> FLUSH "abc." with recoveryOpIds: []
  //    MUST NOT reuse stale "orph-2"!
  const commits2 = [];
  let attempt2 = 0;
  const h2 = createHarness({
    initialBody: "abc",
    initialVersion: 1,
    onCommit: async (input) => {
      commits2.push(input);
      attempt2 += 1;
      if (attempt2 === 1) {
        throw Object.assign(new Error("transient_503"), { code: "postgres_unavailable", status: 503 });
      }
      return {
        entityVersion: 2,
        editedAt: "2026-12-11T04:41:00.000Z",
        body: input.body,
        ...(input.recoveryOpIds?.length ? { settledRecoveryOpIds: [...input.recoveryOpIds] } : {}),
      };
    },
  });
  const peer2 = makeYjsPeer("c-503-undo", { id: "u-daniel", label: "Daniel" });
  await h2.join(peer2);
  await h2.session.receive(peer2.id, replacePeerMarkdown(peer2, "a字bc"));
  await h2.session.receive(peer2.id, encodeFlushFrame({ notifyAgents: true, reason: "blur", recoveryOpIds: ["orph-2"] }));
  // Undo "字" and type "." -> flush "abc." with explicit recoveryOpIds: []
  await h2.session.receive(peer2.id, replacePeerMarkdown(peer2, "abc."));
  await h2.session.receive(peer2.id, encodeFlushFrame({ notifyAgents: true, reason: "blur", recoveryOpIds: [] }));
  await h2.session.disconnect(peer2.id);
  peer2.destroy();
  assert.equal(commits2.length, 2);
  assert.deepEqual(commits2[0].recoveryOpIds, ["orph-2"]);
  assert.equal(commits2[1].body, "abc.");
  assert.equal(commits2[1].recoveryOpIds, undefined, "undone recovery op after 503 must NEVER be settled on later abc. commit");

  // 3) #121-1: Partial deletion of recovered snippet ("你好世界" -> delete "世界" leaving "你好")
  //    MUST NOT include "orph-part" even though the start anchor is still live!
  const commits3 = [];
  const h3 = createHarness({
    initialBody: "ab",
    initialVersion: 1,
    onCommit: async (input) => {
      commits3.push(input);
      return { entityVersion: 2, editedAt: "2026-12-11T04:42:00.000Z", body: input.body };
    },
  });
  const peer3 = makeYjsPeer("c-partial-del", { id: "u-daniel", label: "Daniel" });
  await h3.join(peer3);
  const insertRec = peer3.mutate((doc, frag) => {
    const text = frag.get(0).get(0);
    text.insert(1, "你好世界");
    setRecoveryAnchor(doc, text, "orph-part", 1, 5, "你好世界");
  });
  await h3.session.receive(peer3.id, insertRec);
  // Delete only "世界" (indices 3..5), leaving "a你好b"!
  const partialDel = peer3.mutate((_doc, frag) => {
    const text = frag.get(0).get(0);
    text.delete(3, 2);
  });
  await h3.session.receive(peer3.id, partialDel);
  // #123-2: even a LATE FLUSH still carrying the invalidated "orph-part" MUST NOT resurrect it!
  await h3.session.receive(peer3.id, encodeFlushFrame({ notifyAgents: true, reason: "blur", recoveryOpIds: ["orph-part"] }));
  await h3.session.disconnect(peer3.id);
  peer3.destroy();
  assert.equal(commits3.length, 1);
  assert.equal(commits3[0].body, "a你好b");
  assert.equal(commits3[0].recoveryOpIds, undefined, "late FLUSH after partial delete must NOT resurrect invalidated opId");

  // 4) #121-2 + #123-4: Two windows open on same block; Window A triggers 409 (both explicit FLUSH AND automatic idle flush)
  //    -> ONLY Window A receives error notices; sibling Window B receives ZERO error notices!
  const h4 = createHarness({
    initialBody: "base",
    initialVersion: 1,
    onCommit: async () => {
      throw Object.assign(new Error("conflict"), {
        code: "edit_conflict_unmerged",
        status: 409,
        details: { currentBody: "base" },
      });
    },
  });
  const winA = makeYjsPeer("c-win-a", { id: "u-daniel", label: "Daniel" });
  const winB = makeYjsPeer("c-win-b", { id: "u-daniel", label: "Daniel" });
  await h4.join(winA);
  await h4.join(winB);
  await h4.session.receive(winA.id, replacePeerMarkdown(winA, "winA edit"));
  await h4.session.receive(winA.id, encodeFlushFrame({ notifyAgents: true, reason: "blur" }));
  assert.equal(winA.notices.filter((n) => n.type === "error").length, 1, "initiating Window A must receive 409 notice");
  assert.equal(winB.notices.filter((n) => n.type === "error").length, 0, "sibling Window B must NOT receive Window A's 409 notice");
  // Automatic idle flush without explicit initiatorConnectionId still unicasts to lastEditorConnectionId (Window A):
  await h4.session.receive(winA.id, replacePeerMarkdown(winA, "winA edit 2"));
  await h4.session.flush({ notifyAgents: true, reason: "idle" });
  assert.equal(winA.notices.filter((n) => n.type === "error").length, 2, "automatic flush 409 must unicast to lastEditorConnectionId");
  assert.equal(winB.notices.filter((n) => n.type === "error").length, 0, "automatic flush 409 must NEVER broadcast to sibling Window B");
  await h4.session.disconnect(winA.id);
  await h4.session.disconnect(winB.id);
  winA.destroy();
  winB.destroy();

  // 5) #125-1: Formatted Y.XmlText (`a**字**b` with strong mark) MUST verify plain text "字", NEVER XML tag "<"!
  const commits5 = [];
  const h5 = createHarness({
    initialBody: "ab",
    initialVersion: 1,
    onCommit: async (input) => {
      commits5.push(input);
      return { entityVersion: 2, editedAt: "2026-12-11T05:00:00.000Z", body: input.body };
    },
  });
  const peer5 = makeYjsPeer("c-fmt-anchor", { id: "u-daniel", label: "Daniel" });
  await h5.join(peer5);
  const fmtUpdate = peer5.mutate((doc, frag) => {
    const text = frag.get(0).get(0);
    text.insert(1, "字", { strong: {} });
    setRecoveryAnchor(doc, text, "orph-bold", 1, 2, "字");
  });
  await h5.session.receive(peer5.id, fmtUpdate);
  await h5.session.disconnect(peer5.id);
  peer5.destroy();
  assert.equal(commits5.length, 1);
  assert.deepEqual(commits5[0].recoveryOpIds, ["orph-bold"], "formatted bold anchor must read plain text '字', never '<strong>'");

  // 6) #127-1 + #129: Revoked/deleted Y.Map recovery op MUST NEVER be resurrected by late FLUSH
  //    (even after map.delete + hibernation), while a subsequent explicit re-recovery with a FRESH
  //    recoveryOpId settles cleanly!
  const commits6 = [];
  const h6 = createHarness({
    initialBody: "ab",
    initialVersion: 1,
    onCommit: echoCommitReceipt(commits6, 2, "2026-12-11T05:06:00.000Z"),
  });
  const peer6 = makeYjsPeer("c-revoked-del", { id: "u-daniel", label: "Daniel" });
  await h6.join(peer6);
  const insert6 = peer6.mutate((doc, frag) => {
    const text = frag.get(0).get(0);
    text.insert(1, "你好世界");
    setRecoveryAnchor(doc, text, "orph-rev-del", 1, 5, "你好世界");
  });
  await h6.session.receive(peer6.id, insert6);
  // Simulate partial delete + direct Y.Map.delete (as tested in #127-1):
  const partialAndDelete = peer6.mutate((doc, frag) => {
    const text = frag.get(0).get(0);
    text.delete(3, 2);
    doc.getMap("xmatrix_recovery_ops").delete("orph-rev-del");
  });
  await h6.session.receive(peer6.id, partialAndDelete);
  // Late FLUSH carrying revoked "orph-rev-del" MUST NOT resurrect it:
  await h6.session.receive(peer6.id, encodeFlushFrame({ notifyAgents: true, reason: "blur", recoveryOpIds: ["orph-rev-del"] }));
  assert.equal(commits6.length, 1);
  assert.equal(commits6[0].body, "a你好b");
  assert.equal(commits6[0].recoveryOpIds, undefined, "late FLUSH after Y.Map.delete must NOT resurrect revoked opId");

  // Even after hibernation + reload, revoked opId stays blocked; a FRESH recoveryOpId ("orph-rev-retry2") settles cleanly (#129)!
  await h6.session.disconnect(peer6.id);
  peer6.destroy();
  const snap6 = h6.persisted;
  assert.ok(snap6 && snap6.revokedRecoveryOpIds?.includes("orph-rev-del"), "revoked opId must survive DO hibernation");
  const h6b = createHarness({
    initialBody: "a你好b",
    initialVersion: 2,
    onCommit: echoCommitReceipt(commits6, 3, "2026-12-11T05:07:00.000Z"),
  });
  await h6b.session.ensureLoaded({ id: "u-daniel", label: "Daniel" }, snap6);
  const peer6b = makeYjsPeer("c-revoked-retry", { id: "u-daniel", label: "Daniel" });
  await h6b.join(peer6b);
  const reRecover = peer6b.mutate((doc, frag) => {
    const text = frag.get(0).get(0);
    text.delete(1, 2);
    text.insert(1, "你好世界");
    setRecoveryAnchor(doc, text, "orph-rev-retry2", 1, 5, "你好世界");
  });
  await h6b.session.receive(peer6b.id, reRecover);
  await h6b.session.receive(
    peer6b.id,
    encodeFlushFrame({ notifyAgents: true, reason: "blur", recoveryOpIds: ["orph-rev-del", "orph-rev-retry2"] }),
  );
  await h6b.session.disconnect(peer6b.id);
  peer6b.destroy();
  assert.equal(commits6.length, 2);
  assert.equal(commits6[1].body, "a你好世界b");
  assert.deepEqual(
    commits6[1].recoveryOpIds,
    ["orph-rev-retry2"],
    "revoked old opId stays permanently blocked while fresh re-recovery opId settles cleanly (#129)",
  );

  // 7) #131-1: Undo back to committedBody ("abc" -> "a字bc" -> undo to "abc") + immediate DO restart
  //    MUST persist clean snapshot ("abc", dirty=false, revokedRecoveryOpIds) so restart idle flush commits NOTHING!
  const commits7 = [];
  const h7 = createHarness({
    initialBody: "abc",
    initialVersion: 1,
    onCommit: echoCommitReceipt(commits7, 2, "2026-12-11T05:15:00.000Z"),
  });
  const peer7 = makeYjsPeer("c-undo-restart", { id: "u-daniel", label: "Daniel" });
  await h7.join(peer7);
  await h7.session.receive(peer7.id, peer7.mutate((doc, frag) => {
    const text = frag.get(0).get(0);
    text.insert(1, "字");
    setRecoveryAnchor(doc, text, "orph-undo-restart", 1, 2, "字");
  }));
  assert.equal(h7.session.hasPendingEdits, true);
  // Undo "字" back to "abc" AND revoke opId:
  await h7.session.receive(peer7.id, peer7.mutate((doc, frag) => {
    frag.get(0).get(0).delete(1, 1);
    doc.getMap("xmatrix_recovery_ops").set("orph-undo-restart", { revoked: true });
  }));
  assert.equal(h7.session.hasPendingEdits, false, "undoing back to committedBody must clear dirty");
  const snap7 = h7.persisted;
  assert.ok(snap7, "undo back to committedBody must persist clean snapshot");
  assert.equal(snap7.dirty, false, "persisted snapshot after undo must have dirty=false");
  assert.ok(snap7.revokedRecoveryOpIds?.includes("orph-undo-restart"), "persisted snapshot must retain revoked opId");
  // Simulate immediate crash/restart (hibernate without disconnect flush) + reload + idle flush:
  h7.session.hibernate();
  peer7.destroy();
  const h7Restarted = createHarness({
    initialBody: "abc",
    initialVersion: 1,
    onCommit: echoCommitReceipt(commits7, 2, "2026-12-11T05:15:01.000Z"),
  });
  await h7Restarted.session.ensureLoaded({ id: "u-daniel", label: "Daniel" }, snap7);
  assert.equal(h7Restarted.session.currentMarkdown(), "abc", "restarted DO must NOT resurrect undone a字bc");
  assert.equal(h7Restarted.session.hasPendingEdits, false);
  await h7Restarted.session.flush({ notifyAgents: true, reason: "idle" });
  assert.equal(commits7.length, 0, "idle flush after undo+restart must NOT commit undone text");

  // 8) #131-2 + #134-1: Sibling Window B's late Yjs update carrying already-revoked opId MUST excise
  //    BOTH the revoked opId AND its anchored text (while preserving any unrelated legitimate edit)!
  const commits8 = [];
  const h8 = createHarness({
    initialBody: "abc",
    initialVersion: 1,
    onCommit: echoCommitReceipt(commits8, 2, "2026-12-11T05:16:00.000Z"),
  });
  const win8A = makeYjsPeer("c-rev-win-a", { id: "u-daniel", label: "Daniel" });
  const win8B = makeYjsPeer("c-rev-win-b", { id: "u-daniel", label: "Daniel" });
  try {
    await h8.join(win8A);
    await h8.join(win8B);
    // Window B creates a recovery op update BEFORE knowing Window A revoked it:
    const lateUpdateFromB = win8B.mutate((doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(1, "字");
      setRecoveryAnchor(doc, text, "orph-cross-win", 1, 2, "字");
    });
    // Window A revokes "orph-cross-win" first on the server:
    await h8.session.receive(win8A.id, win8A.mutate((doc) => {
      doc.getMap("xmatrix_recovery_ops").set("orph-cross-win", { revoked: true });
    }));
    // Now Window B's stale Yjs SYNC frame arrives: BOTH "字" AND "orph-cross-win" MUST be excised!
    await h8.session.receive(win8B.id, lateUpdateFromB);
    assert.equal(h8.session.currentMarkdown(), "abc", "revoked op text from stale Window B must be excised back to 'abc' (#134-1)");
    assert.equal(h8.session.hasPendingEdits, false, "pure revoked late update must leave session clean");
    await h8.session.flush({ notifyAgents: true, reason: "idle" });
    assert.equal(commits8.length, 0, "idle flush must NOT commit excised revoked text");
    // Also verify: if Window B sends a second stale update containing BOTH a revoked op ("字") AND legitimate typing ("!"),
    // ONLY the revoked text is excised and "abc!" commits cleanly with recoveryOpIds: undefined!
    const mixedLateFromB = win8B.mutate((doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(1, "字");
      setRecoveryAnchor(doc, text, "orph-cross-win", 1, 2, "字");
      text.insert(text.length, "!");
    });
    await h8.session.receive(win8B.id, mixedLateFromB);
    assert.equal(h8.session.currentMarkdown(), "abc!", "excising revoked op must preserve concurrent legitimate edit '!'");
    await h8.session.flush({ notifyAgents: true, reason: "idle" });
    await h8.session.disconnect(win8A.id);
    await h8.session.disconnect(win8B.id);
    assert.equal(commits8.length, 1);
    assert.equal(commits8[0].body, "abc!", "authoritative commit must contain only legitimate 'abc!', never revoked '字'");
    assert.equal(commits8[0].recoveryOpIds, undefined, "revoked opId must never enter commit");
  } finally {
    win8A.destroy();
    win8B.destroy();
  }

  // 9) #134-2: Mid-flight undo during in-flight first commit ("abc" -> "a字bc" committing -> user undoes back to "abc"
  //    BEFORE commit resolves -> commit resolves with "a字bc") MUST stay dirty so disconnect commits the undo ("abc")!
  const commits9 = [];
  let releaseFirstCommit;
  const firstCommitStarted = new Promise((resolve) => {
    releaseFirstCommit = resolve;
  });
  let unblockFirstCommit;
  const firstCommitGate = new Promise((resolve) => {
    unblockFirstCommit = resolve;
  });
  const h9 = createHarness({
    initialBody: "abc",
    initialVersion: 1,
    onCommit: async (input) => {
      commits9.push(input);
      if (commits9.length === 1) {
        releaseFirstCommit();
        await firstCommitGate;
      }
      return {
        entityVersion: 1 + commits9.length,
        editedAt: "2026-12-11T05:19:00.000Z",
        body: input.body,
      };
    },
  });
  const peer9 = makeYjsPeer("c-inflight-undo", { id: "u-daniel", label: "Daniel" });
  try {
    await h9.join(peer9);
    await h9.session.receive(peer9.id, peer9.mutate((_doc, frag) => {
      frag.get(0).get(0).insert(1, "字");
    }));
    const firstFlushPromise = h9.session.flush({ notifyAgents: true, reason: "pause" });
    await firstCommitStarted;
    // While first commit ("a字bc") is STILL in flight, user undoes back to "abc":
    await h9.session.receive(peer9.id, peer9.mutate((_doc, frag) => {
      frag.get(0).get(0).delete(1, 1);
    }));
    assert.equal(h9.session.currentMarkdown(), "abc");
    // Now let first commit ("a字bc") resolve:
    unblockFirstCommit();
    await firstFlushPromise;
    assert.equal(
      h9.session.hasPendingEdits,
      true,
      "session MUST remain dirty after in-flight commit advances committedBody to a字bc while live doc is abc (#134-2)",
    );
    // Disconnect MUST flush the pending undo back to "abc"!
    await h9.session.disconnect(peer9.id);
    assert.equal(commits9.length, 2, "disconnect must commit the mid-flight undo");
    assert.equal(commits9[0].body, "a字bc");
    assert.equal(commits9[1].body, "abc", "authoritative body must converge to undone 'abc'");
  } finally {
    unblockFirstCommit?.();
    peer9.destroy();
  }

  // 10) #137: Out-of-order Yjs delivery — Window B generates Update 1 (normal "!") then Update 2
  //     (revoked recovery "字" with "orph-ooo"). Server receives revocation (with higher clientID so
  //     Yjs LWW GCs Update 2's map content!), then Update 2 FIRST (queued in pendingStructs), then
  //     Update 1 (unlocking BOTH!). Revoked "字" MUST be excised while normal "!" is preserved -> "abc!"!
  const commits10 = [];
  const h10 = createHarness({
    initialBody: "abc",
    initialVersion: 1,
    onCommit: echoCommitReceipt(commits10, 2, "2026-12-11T05:29:00.000Z"),
  });
  const win10A = makeYjsPeer("c-ooo-a", { id: "u-daniel", label: "Daniel" });
  const win10B = makeYjsPeer("c-ooo-b", { id: "u-daniel", label: "Daniel" });
  // Force win10A.clientID > win10B.clientID so win10A wins LWW and Yjs GCs win10B's map item on integration:
  win10A.doc.clientID = win10B.doc.clientID + 100;
  try {
    await h10.join(win10A);
    await h10.join(win10B);
    // Window B generates Update 1 (normal "!") followed by Update 2 (recovery "字" for "orph-ooo"):
    const oooNormalFrame = win10B.mutate((_doc, frag) => {
      frag.get(0).get(0).insert(3, "!");
    });
    const oooRevokedRecoveryFrame = win10B.mutate((doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(1, "字");
      setRecoveryAnchor(doc, text, "orph-ooo", 1, 2, "字");
    });
    // Server receives revocation from Window A first:
    await h10.session.receive(win10A.id, win10A.mutate((doc) => {
      doc.getMap("xmatrix_recovery_ops").set("orph-ooo", { revoked: true });
    }));
    // #143: Record Window A's document text after EVERY SINGLE Yjs frame received from server!
    const winAObservedFrames = observePeerSyncFrames(win10A);
    // Out-of-order delivery: Update 2 arrives BEFORE Update 1 (queued in Yjs pendingStructs):
    await h10.session.receive(win10B.id, oooRevokedRecoveryFrame);
    // Now Update 1 arrives, unlocking BOTH updates at once:
    await h10.session.receive(win10B.id, oooNormalFrame);
    assert.equal(
      h10.session.currentMarkdown(),
      "abc!",
      "out-of-order unlocked recovery op MUST excise revoked '字' while keeping normal '!' (#137)",
    );
    assert.ok(
      winAObservedFrames.every((text) => !text.includes("字")),
      `sibling Window A MUST NEVER observe transient revoked '字' on any frame (#143), saw: ${JSON.stringify(winAObservedFrames)}`,
    );
    assert.equal(
      winAObservedFrames[winAObservedFrames.length - 1],
      "abc!",
      "sibling Window A must converge directly to 'abc!'",
    );
    assert.equal(
      win10B.fragment.get(0).get(0).toString(),
      "abc!",
      "initiating Window B must also receive the compensating excision update and converge to 'abc!' (#143)",
    );
    await h10.session.flush({ notifyAgents: true, reason: "idle" });
    await h10.session.disconnect(win10A.id);
    await h10.session.disconnect(win10B.id);
    assert.equal(commits10.length, 1);
    assert.equal(commits10[0].body, "abc!", "authoritative commit must be 'abc!' without revoked '字'");
    assert.equal(commits10[0].recoveryOpIds, undefined, "revoked opId must never be settled");
  } finally {
    win10A.destroy();
    win10B.destroy();
  }

  // 11) #140: Out-of-order Update 2 arrives FIRST (queued in pendingStructs) -> Window A revokes
  //     (persisting snapshot) -> DO restarts (hibernate + reload from persisted snapshot) ->
  //     Update 1 ("!") arrives AFTER restart, unlocking Update 2! MUST still excise "字" -> "abc!"!
  const commits11 = [];
  const h11 = createHarness({
    initialBody: "abc",
    initialVersion: 1,
    onCommit: echoCommitReceipt(commits11, 2, "2026-12-11T05:33:00.000Z"),
  });
  const win11A = makeYjsPeer("c-ooo-restart-a", { id: "u-daniel", label: "Daniel" });
  const win11B = makeYjsPeer("c-ooo-restart-b", { id: "u-daniel", label: "Daniel" });
  win11A.doc.clientID = win11B.doc.clientID + 100;
  try {
    await h11.join(win11A);
    await h11.join(win11B);
    const oooRestartNormal = win11B.mutate((_doc, frag) => {
      frag.get(0).get(0).insert(3, "!");
    });
    const oooRestartRevoked = win11B.mutate((doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(1, "字");
      setRecoveryAnchor(doc, text, "orph-ooo-restart", 1, 2, "字");
    });
    // 1. Out-of-order Update 2 arrives FIRST (queued in Yjs pendingStructs):
    await h11.session.receive(win11B.id, oooRestartRevoked);
    // 2. Window A revokes "orph-ooo-restart" (triggers snapshot persistence):
    await h11.session.receive(win11A.id, win11A.mutate((doc) => {
      doc.getMap("xmatrix_recovery_ops").set("orph-ooo-restart", { revoked: true });
    }));
    const snap11 = h11.persisted;
    assert.ok(snap11 && snap11.pendingRevokedAnchorCandidates?.length === 1, "snapshot must persist queued anchor candidate");
    // 3. DO restarts from persisted snapshot BEFORE Update 1 arrives:
    h11.session.hibernate();
    const h11Restarted = createHarness({
      initialBody: "abc",
      initialVersion: 1,
      onCommit: echoCommitReceipt(commits11, 2, "2026-12-11T05:33:01.000Z"),
    });
    await h11Restarted.session.ensureLoaded({ id: "u-daniel", label: "Daniel" }, snap11);
    h11Restarted.session.connect({ id: win11B.id, principal: win11B.principal, canEdit: true }, { resumed: true });
    // 4. Prerequisite Update 1 ("!") arrives AFTER restart, unlocking Update 2:
    await h11Restarted.session.receive(win11B.id, oooRestartNormal);
    assert.equal(
      h11Restarted.session.currentMarkdown(),
      "abc!",
      "restarted DO must excise unlocked revoked '字' while preserving '!' (#140)",
    );
    await h11Restarted.session.disconnect(win11B.id);
    assert.equal(commits11.length, 1);
    assert.equal(commits11[0].body, "abc!");
    assert.equal(commits11[0].recoveryOpIds, undefined);
  } finally {
    win11A.destroy();
    win11B.destroy();
  }

  // 12) #146: Normal user typing ("!") inserted INSIDE a revoked recovery span ("复原" -> "复!原")
  //     MUST excise ONLY the CRDT character items of "复原" while preserving "!" -> "a!bc"
  //     (both in authoritative commit AND frame-by-frame for sibling Window A + initiator Window B)!
  const commits12 = [];
  const h12 = createHarness({
    initialBody: "abc",
    initialVersion: 1,
    onCommit: echoCommitReceipt(commits12, 2, "2026-12-11T05:40:00.000Z"),
  });
  const win12A = makeYjsPeer("c-inside-a", { id: "u-daniel", label: "Daniel" });
  const win12B = makeYjsPeer("c-inside-b", { id: "u-daniel", label: "Daniel" });
  try {
    await h12.join(win12A);
    await h12.join(win12B);
    // Window B recovers "复原" and then types "!" INSIDE it ("复!原"):
    const recoverAndTypeInside = win12B.mutate((doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(1, "复原");
      setRecoveryAnchor(doc, text, "orph-inside", 1, 3, "复原");
      text.insert(2, "!");
    });
    // Window A revokes "orph-inside" first:
    await h12.session.receive(win12A.id, win12A.mutate((doc) => {
      doc.getMap("xmatrix_recovery_ops").set("orph-inside", { revoked: true });
    }));
    const win12AFrames = observePeerSyncFrames(win12A);
    await h12.session.receive(win12B.id, recoverAndTypeInside);
    assert.equal(h12.session.currentMarkdown(), "a!bc", "excising revoked '复原' must preserve inner user edit '!' -> 'a!bc' (#146)");
    assert.ok(
      win12AFrames.every((text) => !text.includes("复") && !text.includes("原")),
      `sibling Window A must never observe '复' or '原', saw: ${JSON.stringify(win12AFrames)}`,
    );
    assert.equal(win12AFrames[win12AFrames.length - 1], "a!bc");
    assert.equal(win12B.fragment.get(0).get(0).toString(), "a!bc", "initiating Window B must also converge to 'a!bc'");
    await h12.session.flush({ notifyAgents: true, reason: "idle" });
    await h12.session.disconnect(win12A.id);
    await h12.session.disconnect(win12B.id);
    assert.equal(commits12.length, 1);
    assert.equal(commits12[0].body, "a!bc");
    assert.equal(commits12[0].recoveryOpIds, undefined);
  } finally {
    win12A.destroy();
    win12B.destroy();
  }

  // 13) #149: Revoked whole-doc replacement ("abc" -> "xyz") MUST reject BOTH the insertion of
  //     "xyz" AND the deletion of "abc" — covering (a) in-place Y.XmlText delete+insert,
  //     (b) y-prosemirror paragraph-level replaceWith, and (c) whole-doc replace + legitimate "!"!
  //     Neither window sees blank "", blur triggers ZERO tombstones, and legitimate "!" survives!
  const runWholeReplaceRevocationCheck = async (label, mutateWinB, expectedBody, expectedCommits) => {
    const commits13 = [];
    let tombstones13 = 0;
    const h13 = createHarness({
      initialBody: "abc",
      initialVersion: 1,
      onCommit: echoCommitReceipt(commits13, 2, "2026-12-11T05:45:00.000Z"),
      onTombstone: async () => {
        tombstones13 += 1;
      },
    });
    const win13A = makeYjsPeer(`c-wr-a-${label}`, { id: "u-daniel", label: "Daniel" });
    const win13B = makeYjsPeer(`c-wr-b-${label}`, { id: "u-daniel", label: "Daniel" });
    try {
      await h13.join(win13A);
      await h13.join(win13B);
      const opId = `orph-wr-${label}`;
      const staleWholeReplace = win13B.mutate((doc, frag) => mutateWinB(doc, frag, opId));
      // Window A revokes the whole-doc recovery op first:
      await h13.session.receive(win13A.id, win13A.mutate((doc) => {
        doc.getMap("xmatrix_recovery_ops").set(opId, { revoked: true });
      }));
      const win13AFrames = observePeerSyncFrames(win13A);
      await h13.session.receive(win13B.id, staleWholeReplace);
      assert.equal(h13.session.currentMarkdown(), expectedBody, `${label}: server must restore 'abc' without 'xyz' (#149)`);
      assert.ok(
        win13AFrames.every((text) => text.trim().length > 0 && !text.includes("xyz")),
        `${label}: sibling Window A must NEVER see blank or 'xyz', saw ${JSON.stringify(win13AFrames)}`,
      );
      assert.equal(win13B.fragment.get(0).get(0).toString(), expectedBody, `${label}: initiating Window B must converge to '${expectedBody}'`);
      // Blur flush MUST NEVER trigger tombstoneBlock!
      await h13.session.receive(win13B.id, encodeFlushFrame({ notifyAgents: true, reason: "blur" }));
      await h13.session.disconnect(win13A.id);
      await h13.session.disconnect(win13B.id);
      assert.equal(tombstones13, 0, `${label}: revoked whole-doc replace must NEVER tombstone the block (#149)`);
      assert.equal(commits13.length, expectedCommits, `${label}: commit count mismatch`);
      if (expectedCommits > 0) {
        assert.equal(commits13[0].body, expectedBody);
        assert.equal(commits13[0].recoveryOpIds, undefined);
      }
    } finally {
      win13A.destroy();
      win13B.destroy();
    }
  };
  const replaceInlineTextWithRecovery = (doc, frag, opId, trailingText = "") => {
    const text = frag.get(0).get(0);
    text.delete(0, text.length);
    text.insert(0, "xyz");
    setRecoveryAnchor(doc, text, opId, 0, 3, "xyz");
    if (trailingText) text.insert(3, trailingText);
  };
  await runWholeReplaceRevocationCheck("inline-text", (doc, frag, opId) => replaceInlineTextWithRecovery(doc, frag, opId), "abc", 0);
  await runWholeReplaceRevocationCheck(
    "paragraph-replace",
    (doc, frag, opId) => {
      const nextText = replaceLeadingParagraphWith(frag, frag.length, "xyz");
      setRecoveryAnchor(doc, nextText, opId, 0, 3, "xyz");
    },
    "abc",
    0,
  );
  await runWholeReplaceRevocationCheck("replace-plus-legit", (doc, frag, opId) => replaceInlineTextWithRecovery(doc, frag, opId, "!"), "abc!", 1);

  const encodeLocalTransactionFrame = (peer, fn) => {
    const rawUpdates = [];
    const onUp = (u, origin) => {
      if (origin === "local") rawUpdates.push(u);
    };
    peer.doc.on("update", onUp);
    try {
      fn(peer.doc, peer.fragment);
    } finally {
      peer.doc.off("update", onUp);
    }
    const mergedUpdate = rawUpdates.length === 1 ? rawUpdates[0] : Y.mergeUpdates(rawUpdates);
    const enc = encoding.createEncoder();
    encoding.writeVarUint(enc, CHANNEL_BLOCK_YJS_MSG_SYNC);
    syncProtocol.writeUpdate(enc, mergedUpdate);
    return encoding.toUint8Array(enc);
  };
  // 14) #152: Merged sync frame carrying BOTH a revoked replacement ("bc" -> "xy") AND an
  //     independent user deletion MUST restore ONLY "bc" while keeping the user's deletion!
  //     (a) Explicit deletedIds (production recordYjsRecoveryOp): even an ADJACENT deletion
  //         ("d" right next to "bc") plus trailing "e" stay deleted -> "abc"!
  //     (b) Legacy raw Yjs update without deletedIds: trailing "e" stays deleted -> "abcd"!
  const runSelectiveDeleteMergeCheck = async (label, initialBody, withExplicitDeletedIds, mutateFn, expectedBody) => {
    const commits14 = [];
    const h14 = createHarness({
      initialBody,
      initialVersion: 1,
      onCommit: echoCommitReceipt(commits14, 2, "2026-12-11T05:51:00.000Z"),
    });
    const win14A = makeYjsPeer(`c-sel-a-${label}`, { id: "u-daniel", label: "Daniel" });
    const win14B = makeYjsPeer(`c-sel-b-${label}`, { id: "u-daniel", label: "Daniel" });
    try {
      await h14.join(win14A);
      await h14.join(win14B);
      const opId = `orph-sel-${label}`;
      // Capture two separate local transactions on win14B and merge into ONE single sync update!
      const mergedFrame = encodeLocalTransactionFrame(win14B, (doc, frag) =>
        mutateFn(doc, frag, opId, withExplicitDeletedIds),
      );

      // Window A revokes opId first:
      await h14.session.receive(win14A.id, win14A.mutate((doc) => {
        doc.getMap("xmatrix_recovery_ops").set(opId, { revoked: true });
      }));
      const win14AFrames = observePeerSyncFrames(win14A);
      await h14.session.receive(win14B.id, mergedFrame);
      assert.equal(h14.session.currentMarkdown(), expectedBody, `${label}: server must keep user deletion and restore only revoked replacement (#152)`);
      assert.ok(win14AFrames.every((t) => !t.includes("xy")), `${label}: Window A must never observe 'xy'`);
      assert.equal(win14AFrames[win14AFrames.length - 1], expectedBody, `${label}: Window A must converge to '${expectedBody}'`);
      assert.equal(win14B.fragment.get(0).get(0).toString(), expectedBody, `${label}: Window B must converge to '${expectedBody}'`);
      await h14.session.disconnect(win14A.id);
      await h14.session.disconnect(win14B.id);
      assert.equal(commits14.length, 1);
      assert.equal(commits14[0].body, expectedBody);
      assert.equal(commits14[0].recoveryOpIds, undefined);
    } finally {
      win14A.destroy();
      win14B.destroy();
    }
  };
  await runSelectiveDeleteMergeCheck(
    "explicit-adjacent-and-trailing",
    "abcde",
    true,
    (doc, frag, opId) => {
      doc.transact((tr) => {
        const text = frag.get(0).get(0);
        text.delete(1, 2); // delete "bc"
        text.insert(1, "xy");
        setRecoveryAnchor(doc, text, opId, 1, 3, "xy", tr);
      }, "local");
      // Separate user edit deletes BOTH adjacent "d" AND trailing "e"!
      doc.transact(() => {
        frag.get(0).get(0).delete(3, 2);
      }, "local");
    },
    "abc",
  );
  await runSelectiveDeleteMergeCheck(
    "legacy-no-deletedIds-trailing",
    "abcde",
    false,
    (doc, frag, opId) => {
      doc.transact(() => {
        const text = frag.get(0).get(0);
        text.delete(1, 2); // delete "bc"
        text.insert(1, "xy");
        setRecoveryAnchor(doc, text, opId, 1, 3, "xy");
      }, "local");
      // Separate user edit deletes trailing "e":
      doc.transact(() => {
        frag.get(0).get(0).delete(4, 1);
      }, "local");
    },
    "abcd",
  );

  // 15) #155 + #158: Revoked replacement MUST preserve inline formatting (`a**bc**de`),
  //     per-paragraph restoration (`abc\n\ndef`), same-frame non-text leaf (`horizontal_rule`),
  //     AND nested list_item restoration (`- abc\n- def`)!
  const runFormatOrParagraphRevocationCheck = async (
    label,
    initialBody,
    opId,
    mutateB,
    verifyPeer,
    expectedBody = initialBody,
    expectedCommits = 0,
  ) => {
    const commits15 = [];
    const h15 = createHarness({
      initialBody,
      initialVersion: 1,
      onCommit: echoCommitReceipt(commits15, 2, "2026-12-11T05:56:00.000Z"),
    });
    const winA = makeYjsPeer(`c-15-a-${label}`, { id: "u-daniel", label: "Daniel" });
    const winB = makeYjsPeer(`c-15-b-${label}`, { id: "u-daniel", label: "Daniel" });
    try {
      await h15.join(winA);
      await h15.join(winB);
      const frameB = encodeLocalTransactionFrame(winB, (doc, frag) => {
        mutateB(doc, frag, opId);
      });
      await h15.session.receive(winA.id, winA.mutate((doc) => {
        doc.getMap("xmatrix_recovery_ops").set(opId, { revoked: true });
      }));
      await h15.session.receive(winB.id, frameB);
      assert.equal(h15.session.currentMarkdown(), expectedBody, `${label}: server must restore exact '${expectedBody}' (#155/#158)`);
      verifyPeer(winA);
      verifyPeer(winB);
      await h15.session.disconnect(winA.id);
      await h15.session.disconnect(winB.id);
      assert.equal(commits15.length, expectedCommits);
      if (expectedCommits > 0) {
        assert.equal(commits15[0].body, expectedBody);
        assert.equal(commits15[0].recoveryOpIds, undefined);
      }
    } finally {
      winA.destroy();
      winB.destroy();
    }
  };
  const replacePara1RevokedXyz = (doc, frag, opId) => {
    doc.transact((tr) => {
      const nextText = replaceLeadingParagraphWith(frag, 1, "xyz");
      setRecoveryAnchor(doc, nextText, opId, 0, 3, "xyz", tr);
    }, "local");
  };
  await runFormatOrParagraphRevocationCheck(
    "inline-bold",
    "a**bc**de",
    "orph-bold-rep",
    (doc, frag, opId) => {
      doc.transact((tr) => {
        const text = frag.get(0).get(0);
        text.delete(1, 2); // delete bold "bc"
        text.insert(1, "xy");
        setRecoveryAnchor(doc, text, opId, 1, 3, "xy", tr);
      }, "local");
    },
    (peer) => {
      assert.ok(peer.fragment.get(0).get(0).toString().includes("<strong>bc</strong>"), "peer must keep bold on 'bc'");
    },
  );
  await runFormatOrParagraphRevocationCheck(
    "para1-only",
    "abc\n\ndef",
    "orph-p1-rep",
    replacePara1RevokedXyz,
    (peer) => {
      assert.equal(peer.fragment.length, 2, "peer must keep exactly 2 paragraphs");
      assert.equal(peer.fragment.get(1).get(0).toString(), "def", "paragraph 2 must remain 'def'");
    },
  );
  // #158-1: Same-frame horizontal_rule appended after revoked paragraph 1 replacement MUST NOT be deleted!
  await runFormatOrParagraphRevocationCheck(
    "para1-plus-hr",
    "abc\n\ndef",
    "orph-p1-hr",
    (doc, frag, opId) => {
      replacePara1RevokedXyz(doc, frag, opId);
      doc.transact(() => frag.insert(frag.length, [new Y.XmlElement("horizontal_rule")]), "local");
    },
    (peer) => {
      assert.equal(peer.fragment.length, 3, "peer must preserve horizontal_rule (#158-1)");
      assert.equal(peer.fragment.get(2).nodeName, "horizontal_rule");
    },
    "abc\n\ndef\n\n---",
    1,
  );
  // #158-2: Nested bullet_list replacing ONLY list_item 1 MUST restore `- abc\n- def` without blank item 1!
  await runFormatOrParagraphRevocationCheck(
    "nested-list-item",
    "- abc\n- def",
    "orph-li1-rep",
    (doc, frag, opId) => {
      doc.transact((tr) => {
        const bulletList = frag.get(0);
        bulletList.delete(0, 1);
        const nextLi = new Y.XmlElement("list_item");
        const nextText = replaceLeadingParagraphWith(nextLi, 0, "xyz");
        bulletList.insert(0, [nextLi]);
        setRecoveryAnchor(doc, nextText, opId, 0, 3, "xyz", tr);
      }, "local");
    },
    (peer) => {
      const list = peer.fragment.get(0);
      assert.equal(list.length, 2, "peer must keep 2 list items (#158-2)");
      assert.equal(list.get(0).get(0).get(0).toString(), "abc");
      assert.equal(list.get(1).get(0).get(0).toString(), "def");
    },
  );
  // #161: Structural node (`horizontal_rule`) created INSIDE the revoked recovery transaction MUST
  // be removed, while an independent user-inserted `horizontal_rule` (before OR after!) stays!
  await runFormatOrParagraphRevocationCheck(
    "recovery-owned-hr-removed",
    "abc\n\ndef",
    "orph-rec-hr",
    (doc, frag, opId) => {
      doc.transact((tr) => {
        const nextText = replaceLeadingParagraphWith(frag, 1, "xyz");
        frag.insert(frag.length, [new Y.XmlElement("horizontal_rule")]);
        setRecoveryAnchor(doc, nextText, opId, 0, 3, "xyz", tr);
      }, "local");
    },
    (peer) => {
      assert.equal(peer.fragment.length, 2, "recovery-owned horizontal_rule MUST be removed (#161)");
      assert.equal(peer.fragment.get(0).get(0).toString(), "abc");
      assert.equal(peer.fragment.get(1).get(0).toString(), "def");
    },
    "abc\n\ndef",
    0,
  );
  await runFormatOrParagraphRevocationCheck(
    "recovery-hr-removed-user-hr-kept",
    "abc\n\ndef",
    "orph-mixed-hr",
    (doc, frag, opId) => {
      // Recovery transaction creates BOTH xyz AND a recovery-owned horizontal_rule:
      doc.transact((tr) => {
        const nextText = replaceLeadingParagraphWith(frag, 1, "xyz");
        frag.insert(1, [new Y.XmlElement("horizontal_rule")]);
        setRecoveryAnchor(doc, nextText, opId, 0, 3, "xyz", tr);
      }, "local");
      // Separate user transaction appends an independent horizontal_rule at the end:
      doc.transact(() => frag.insert(frag.length, [new Y.XmlElement("horizontal_rule")]), "local");
    },
    (peer) => {
      assert.equal(peer.fragment.length, 3, "only recovery-owned HR removed, user HR preserved (#161)");
      assert.equal(peer.fragment.get(0).get(0).toString(), "abc");
      assert.equal(peer.fragment.get(1).get(0).toString(), "def");
      assert.equal(peer.fragment.get(2).nodeName, "horizontal_rule");
    },
    "abc\n\ndef\n\n---",
    1,
  );
  // #163: Text-less structural-only recovery (`---` horizontal_rule, 0 plain text):
  //  (a) When NOT revoked, disconnect before FLUSH still carries recoveryOpId via createdRange!
  //  (b) When revoked by Window A, stale structural-only replacement `abc -> ---` is excised & restored to `abc`!
  const replaceWholeWithTextlessHr = (doc, frag, opId) => {
    doc.transact((tr) => {
      const startClock = tr.beforeState?.get(doc.clientID) ?? 0;
      frag.delete(0, frag.length);
      frag.insert(0, [new Y.XmlElement("horizontal_rule")]);
      const endClock = Y.decodeStateVector(Y.encodeStateVector(doc)).get(doc.clientID) ?? startClock;
      const deletedIds = [];
      tr.deleteSet.clients.forEach((items, client) => {
        for (const it of items) deletedIds.push([client, it.clock, it.len]);
      });
      doc.getMap("xmatrix_recovery_ops").set(opId, {
        text: "",
        deletedIds,
        createdRange: [doc.clientID, startClock, endClock - startClock],
      });
    }, "local");
  };
  {
    const commits16a = [];
    const h16a = createHarness({
      initialBody: "abc",
      initialVersion: 1,
      onCommit: echoCommitReceipt(commits16a, 2, "2026-12-11T06:14:00.000Z"),
    });
    const peer16a = makeYjsPeer("c-hr-only-live", { id: "u-daniel", label: "Daniel" });
    try {
      await h16a.join(peer16a);
      const hrFrame = encodeLocalTransactionFrame(peer16a, (doc, frag) =>
        replaceWholeWithTextlessHr(doc, frag, "orph-hr-only"),
      );
      await h16a.session.receive(peer16a.id, hrFrame);
      await h16a.session.disconnect(peer16a.id);
      assert.equal(commits16a.length, 1);
      assert.equal(commits16a[0].body, "---");
      assert.deepEqual(commits16a[0].recoveryOpIds, ["orph-hr-only"], "text-less structural recovery must still carry recoveryOpId on pre-FLUSH disconnect (#163)");
    } finally {
      peer16a.destroy();
    }
  }
  await runFormatOrParagraphRevocationCheck(
    "textless-hr-only-revoked",
    "abc",
    "orph-hr-only-rev",
    replaceWholeWithTextlessHr,
    (peer) => {
      assert.equal(peer.fragment.length, 1, "revoked text-less HR must be removed and 'abc' restored (#163)");
      assert.equal(peer.fragment.get(0).get(0).toString(), "abc");
    },
    "abc",
    0,
  );
  // #167: Format-only recovery (`abc -> **abc**`, 0 chars inserted/deleted) MUST revert ONLY
  // the revoked bold mark while keeping `abc` intact (and preserving any independent user edit)!
  const formatAbcBoldRevoked = (doc, frag, opId) => {
    doc.transact((tr) => {
      const text = frag.get(0).get(0);
      text.format(0, 3, { strong: {} });
      setRecoveryAnchor(doc, text, opId, 0, 3, "abc", tr);
    }, "local");
  };
  await runFormatOrParagraphRevocationCheck(
    "format-only-bold-revoked",
    "abc",
    "orph-fmt-only",
    formatAbcBoldRevoked,
    (peer) => {
      assert.equal(peer.fragment.get(0).get(0).toString(), "abc", "format-only revocation must revert bold and preserve 'abc' (#167)");
    },
    "abc",
    0,
  );
  await runFormatOrParagraphRevocationCheck(
    "format-only-revoked-keep-user-em-and-bang",
    "abc",
    "orph-fmt-only-mixed",
    (doc, frag, opId) => {
      formatAbcBoldRevoked(doc, frag, opId);
      // Separate user edit italicizes 'c' and appends '!':
      doc.transact(() => {
        const text = frag.get(0).get(0);
        text.format(2, 1, { em: {} });
        text.insert(3, "!", { strong: null, em: null });
      }, "local");
    },
    (peer) => {
      const xml = peer.fragment.get(0).get(0).toString();
      assert.ok(!xml.includes("<strong>"), `revoked bold must be removed, saw: ${xml}`);
      assert.ok(xml.includes("<em>c</em>") && xml.endsWith("!"), `user em and '!' must be preserved, saw: ${xml}`);
    },
    "ab*c*!",
    1,
  );
  // #170: Same-attribute format ownership per position — revoked bold on `b` + independent user
  // bold on `e` in `abcde` MUST revert ONLY `b` and preserve `e`'s bold (`abcd**e**`)!
  await runFormatOrParagraphRevocationCheck(
    "same-attr-bold-per-position",
    "abcde",
    "orph-fmt-b-only",
    (doc, frag, opId) => {
      doc.transact((tr) => {
        const text = frag.get(0).get(0);
        text.format(1, 1, { strong: {} }); // revoked op bolds 'b'
        setRecoveryAnchor(doc, text, opId, 1, 2, "b", tr);
      }, "local");
      doc.transact(() => {
        frag.get(0).get(0).format(4, 1, { strong: {} }); // independent user bolds 'e'
      }, "local");
    },
    (peer) => {
      assert.equal(
        peer.fragment.get(0).get(0).toString(),
        "abcd<strong>e</strong>",
        "only revoked bold on 'b' must revert while user bold on 'e' stays (#170)",
      );
    },
    "abcd**e**",
    1,
  );
  // #173-1 & #173-2: Adjacent user bold (`b` revoked + adjacent `c` user bold -> `ab**c**de`,
  // both tx orders & explicit/legacy anchors) AND revoking unbold (`a**b**cde` -> `a**b**cde`,
  // explicit/legacy + `a**bc**de` keeping user unbold on `c` -> `a**b**cde`)!
  const findCharIdAt = (textNode, charIndex) => {
    let cur = textNode._start;
    let offset = 0;
    while (cur) {
      if (!cur.deleted && cur.countable) {
        if (charIndex >= offset && charIndex < offset + cur.length) {
          return [cur.id.client, cur.id.clock + (charIndex - offset), 1];
        }
        offset += cur.length;
      }
      cur = cur.right;
    }
    throw new Error(`char index ${charIndex} not found`);
  };
  const formatDeltaCases = [
    {
      label: "adjacent-bold-b-then-user-c-explicit",
      initial: "abcde",
      opId: "orph-adj-bc-exp",
      revokedVal: {},
      userFormat: { pos: 2, val: {}, before: false },
      explicit: true,
      wholeSpan: true,
      expectedXml: "ab<strong>c</strong>de",
      expectedMd: "ab**c**de",
      commits: 1,
    },
    {
      label: "adjacent-bold-b-then-user-c-legacy",
      initial: "abcde",
      opId: "orph-adj-bc-leg",
      revokedVal: {},
      userFormat: { pos: 2, val: {}, before: false },
      explicit: false,
      wholeSpan: false,
      expectedXml: "ab<strong>c</strong>de",
      expectedMd: "ab**c**de",
      commits: 1,
    },
    {
      label: "adjacent-bold-user-c-then-revoked-b",
      initial: "abcde",
      opId: "orph-adj-cb",
      revokedVal: {},
      userFormat: { pos: 2, val: {}, before: true },
      explicit: true,
      wholeSpan: true,
      expectedXml: "ab<strong>c</strong>de",
      expectedMd: "ab**c**de",
      commits: 1,
    },
    {
      label: "unbold-b-revoked-explicit",
      initial: "a**b**cde",
      opId: "orph-unbold-b-exp",
      revokedVal: null,
      userFormat: null,
      explicit: true,
      wholeSpan: false,
      emptySnippet: true,
      expectedXml: "a<strong>b</strong>cde",
      expectedMd: "a**b**cde",
      commits: 0,
    },
    {
      label: "unbold-b-revoked-legacy-deleted-ids",
      initial: "a**b**cde",
      opId: "orph-unbold-b-leg",
      revokedVal: null,
      userFormat: null,
      explicit: false,
      wholeSpan: false,
      expectedXml: "a<strong>b</strong>cde",
      expectedMd: "a**b**cde",
      commits: 0,
    },
    {
      label: "unbold-b-revoked-keep-user-unbold-c",
      initial: "a**bc**de",
      opId: "orph-unbold-b-keep-c",
      revokedVal: null,
      userFormat: { pos: 2, val: null, before: false },
      explicit: true,
      wholeSpan: true,
      expectedXml: "a<strong>b</strong>cde",
      expectedMd: "a**b**cde",
      commits: 1,
    },
  ];
  for (const tc of formatDeltaCases) {
    await runFormatOrParagraphRevocationCheck(
      tc.label,
      tc.initial,
      tc.opId,
      (doc, frag, opId) => {
        const text = frag.get(0).get(0);
        if (tc.userFormat?.before) {
          doc.transact(() => text.format(tc.userFormat.pos, 1, { strong: tc.userFormat.val }), "local");
        }
        const bId = findCharIdAt(text, 1);
        doc.transact((tr) => {
          text.format(1, 1, { strong: tc.revokedVal });
          const spanStart = tc.emptySnippet ? 0 : tc.wholeSpan ? 0 : 1;
          const spanEnd = tc.emptySnippet ? 0 : tc.wholeSpan ? 5 : 2;
          const snippet = tc.emptySnippet ? "" : tc.wholeSpan ? "abcde" : "b";
          setRecoveryAnchor(
            doc,
            text,
            opId,
            spanStart,
            spanEnd,
            snippet,
            tr,
            tc.explicit ? [[...bId, "strong", tc.revokedVal]] : undefined,
          );
        }, "local");
        if (tc.userFormat && !tc.userFormat.before) {
          doc.transact(() => text.format(tc.userFormat.pos, 1, { strong: tc.userFormat.val }), "local");
        }
      },
      (peer) => {
        assert.equal(peer.fragment.get(0).get(0).toString(), tc.expectedXml, `mismatch for ${tc.label} (#173)`);
      },
      tc.expectedMd,
      tc.commits,
    );
  }
  // #175: Y.XmlElement attribute revocation (`## abc` -> `### abc` in-place `heading.level` update):
  // reverts `level` back to 2 (0 commits) both with explicit `attrChanges` and legacy fallback,
  // preserves concurrent same-frame user typing (`## abc!`), AND preserves subsequent user level overwrite (`#### abc`)!
  const headingAttrCases = [
    {
      label: "heading-level-2-to-3-explicit",
      opId: "orph-h-lvl-exp",
      explicit: true,
      afterUserEdit: null,
      expectedLevel: 2,
      expectedText: "abc",
      expectedMd: "## abc",
      commits: 0,
    },
    {
      label: "heading-level-2-to-3-legacy",
      opId: "orph-h-lvl-leg",
      explicit: false,
      afterUserEdit: null,
      expectedLevel: 2,
      expectedText: "abc",
      expectedMd: "## abc",
      commits: 0,
    },
    {
      label: "heading-level-revoked-keep-user-typing",
      opId: "orph-h-lvl-bang",
      explicit: true,
      afterUserEdit: (el) => el.get(0).insert(3, "!"),
      expectedLevel: 2,
      expectedText: "abc!",
      expectedMd: "## abc!",
      commits: 1,
    },
    {
      label: "heading-level-revoked-keep-user-level-4",
      opId: "orph-h-lvl-4",
      explicit: true,
      afterUserEdit: (el) => el.setAttribute("level", 4),
      expectedLevel: 4,
      expectedText: "abc",
      expectedMd: "#### abc",
      commits: 1,
    },
    {
      label: "heading-level-prior-user-level-4-then-revoked-3",
      opId: "orph-h-4-then-3",
      explicit: true,
      beforeUserEdit: (el) => el.setAttribute("level", 4),
      expectedLevel: 4,
      expectedText: "abc",
      expectedMd: "#### abc",
      commits: 1,
    },
  ];
  for (const hc of headingAttrCases) {
    await runFormatOrParagraphRevocationCheck(
      hc.label,
      "## abc",
      hc.opId,
      (doc, frag, opId) => {
        const heading = frag.get(0);
        const text = heading.get(0);
        const hId = heading._item.id;
        if (hc.beforeUserEdit) {
          doc.transact(() => hc.beforeUserEdit(heading), "local");
        }
        const beforeHead = heading._map.get("level");
        const beforeMark = beforeHead ? [beforeHead.id.client, beforeHead.id.clock] : null;
        const beforeVal = beforeHead && !beforeHead.deleted ? beforeHead.content.arr[0] : null;
        doc.transact((tr) => {
          heading.setAttribute("level", 3);
          setRecoveryAnchor(
            doc,
            text,
            opId,
            0,
            3,
            "abc",
            tr,
            undefined,
            hc.explicit ? [[hId.client, hId.clock, "level", true, 3, beforeVal !== null, beforeVal, beforeMark]] : undefined,
          );
        }, "local");
        if (hc.afterUserEdit) {
          doc.transact(() => hc.afterUserEdit(heading), "local");
        }
      },
      (peer) => {
        const h = peer.fragment.get(0);
        assert.equal(h.getAttribute("level"), hc.expectedLevel, `heading level mismatch for ${hc.label} (#175/#177)`);
        assert.equal(h.get(0).toString(), hc.expectedText, `heading text mismatch for ${hc.label} (#175/#177)`);
      },
      hc.expectedMd,
      hc.commits,
    );
  }
  // #177 generalization:
  //  (a) Same-frame prior user bold on `b` overwritten by revoked recovery unbold -> restores `a**b**cde`!
  //  (b) Same-frame prior user text `!` deleted by revoked replacement `abc! -> xyz` -> restores `abc!`!
  //  (c) Concurrent sibling Window A edit (`## abc -> ##### abc`) MUST NOT be clobbered to `## abc` by Window B's stale `beforeVal=2`!
  await runFormatOrParagraphRevocationCheck(
    "prior-user-bold-then-revoked-unbold",
    "abcde",
    "orph-prior-bold-unbold",
    (doc, frag, opId) => {
      const text = frag.get(0).get(0);
      let boldMarkClock = 0;
      doc.transact((tr) => {
        boldMarkClock = tr.beforeState?.get(doc.clientID) ?? 0;
        text.format(1, 1, { strong: {} });
      }, "local");
      const bId = findCharIdAt(text, 1);
      doc.transact((tr) => {
        text.format(1, 1, { strong: null });
        setRecoveryAnchor(doc, text, opId, 0, 5, "abcde", tr, [[...bId, "strong", null, {}, [doc.clientID, boldMarkClock]]]);
      }, "local");
    },
    (peer) => {
      assert.equal(peer.fragment.get(0).get(0).toString(), "a<strong>b</strong>cde", "prior same-frame user bold must survive revoked unbold (#177)");
    },
    "a**b**cde",
    1,
  );
  await runFormatOrParagraphRevocationCheck(
    "prior-user-bang-deleted-by-revoked-replace",
    "abc",
    "orph-prior-bang-rep",
    (doc, frag, opId) => {
      const text = frag.get(0).get(0);
      let bangClock = 0;
      doc.transact((tr) => {
        bangClock = tr.beforeState?.get(doc.clientID) ?? 0;
        text.insert(3, "!");
      }, "local");
      doc.transact((tr) => {
        text.delete(0, 4);
        text.insert(0, "xyz");
        setRecoveryAnchor(doc, text, opId, 0, 3, "xyz", tr, undefined, undefined, [[doc.clientID, bangClock, 1, "!", null]]);
      }, "local");
    },
    (peer) => {
      assert.equal(peer.fragment.get(0).get(0).toString(), "abc!", "prior same-frame user '!' deleted by revoked replace must be restored (#177)");
    },
    "abc!",
    1,
  );
  {
    const commitsConc = [];
    const hConc = createHarness({
      initialBody: "## abc",
      initialVersion: 1,
      onCommit: echoCommitReceipt(commitsConc, 2, "2026-12-11T06:50:00.000Z"),
    });
    const peerConcA = makeYjsPeer("c-conc-h-a", { id: "u-daniel", label: "Daniel" });
    const peerConcB = makeYjsPeer("c-conc-h-b", { id: "u-daniel", label: "Daniel" });
    try {
      await hConc.join(peerConcA);
      await hConc.join(peerConcB);
      // Window B generates stale recovery `## abc -> ### abc` (beforeVal=2, pre-sync markId):
      const staleFrameB = encodeLocalTransactionFrame(peerConcB, (doc, frag) => {
        const heading = frag.get(0);
        const hId = heading._item.id;
        const oldHead = heading._map.get("level");
        doc.transact((tr) => {
          heading.setAttribute("level", 3);
          setRecoveryAnchor(doc, heading.get(0), "orph-conc-h", 0, 3, "abc", tr, undefined, [
            [hId.client, hId.clock, "level", true, 3, true, 2, [oldHead.id.client, oldHead.id.clock]],
          ]);
        }, "local");
      });
      // Window A concurrently sets heading to level 5 (`##### abc`) AND revokes the recovery op:
      await hConc.session.receive(peerConcA.id, peerConcA.mutate((doc, frag) => {
        frag.get(0).setAttribute("level", 5);
        doc.getMap("xmatrix_recovery_ops").set("orph-conc-h", { revoked: true });
      }));
      // Stale Window B arrives: MUST preserve Window A's level 5, NEVER clobber to level 2!
      await hConc.session.receive(peerConcB.id, staleFrameB);
      assert.equal(hConc.session.currentMarkdown(), "##### abc", "concurrent sibling level=5 must not be clobbered to stale beforeVal=2 (#177)");
      await hConc.session.disconnect(peerConcA.id);
      await hConc.session.disconnect(peerConcB.id);
      assert.equal(commitsConc.length, 1);
      assert.equal(commitsConc[0].body, "##### abc");
    } finally {
      peerConcA.destroy();
      peerConcB.destroy();
    }
  }
  const replaceWholeWithDeletedChild = (doc, frag, opId, itemId, maxClock, runs) => {
    doc.transact((tr) => {
      const nextText = replaceLeadingParagraphWith(frag, frag.length, "xyz");
      setRecoveryAnchor(doc, nextText, opId, 0, 3, "xyz", tr, undefined, undefined, undefined, [
        [itemId.client, itemId.clock, doc.clientID, maxClock, { t: "el", name: "paragraph", attrs: null, children: [{ t: "text", runs }] }],
      ]);
    }, "local");
  };
  // #179: Brand-new paragraph added in tx 1 (`abc` -> `abc\n\n保留**这一段**`) then wiped out by
  // revoked whole-doc replacement (`xyz`) in the SAME merged sync frame MUST be restored intact!
  await runFormatOrParagraphRevocationCheck(
    "prior-new-paragraph-deleted-by-revoked-whole-replace",
    "abc",
    "orph-prior-p2-rep",
    (doc, frag, opId) => {
      let p2ItemId;
      let p2EndClock = 0;
      doc.transact(() => {
        const p2 = new Y.XmlElement("paragraph");
        const t2 = new Y.XmlText();
        t2.applyDelta([{ insert: "保留" }, { insert: "这一段", attributes: { strong: {} } }]);
        p2.insert(0, [t2]);
        frag.insert(1, [p2]);
        p2ItemId = p2._item.id;
        p2EndClock = (Y.decodeStateVector(Y.encodeStateVector(doc)).get(doc.clientID) ?? 1) - 1;
      }, "local");
      replaceWholeWithDeletedChild(doc, frag, opId, p2ItemId, p2EndClock, [["保留", null], ["这一段", { strong: {} }]]);
    },
    (peer) => {
      assert.equal(peer.fragment.length, 2, "same-frame new paragraph must be restored after whole-doc replacement revocation (#179)");
      assert.equal(peer.fragment.get(0).get(0).toString(), "abc");
      assert.equal(peer.fragment.get(1).get(0).toString(), "保留<strong>这一段</strong>");
    },
    "abc\n\n保留**这一段**",
    1,
  );
  // Also verify: editing pre-existing paragraph 1 (`abc -> abc!`) in tx 1 before whole-doc replacement
  // deletes paragraph 1 in tx 2 restores `abc!` (NOT stale pre-frame `abc`)!
  await runFormatOrParagraphRevocationCheck(
    "prior-para1-edit-deleted-by-revoked-whole-replace",
    "abc",
    "orph-prior-p1-edit-rep",
    (doc, frag, opId) => {
      const p1 = frag.get(0);
      const p1Id = p1._item.id;
      let bangClock = 0;
      doc.transact((tr) => {
        bangClock = tr.beforeState?.get(doc.clientID) ?? 0;
        p1.get(0).insert(3, "!");
      }, "local");
      replaceWholeWithDeletedChild(doc, frag, opId, p1Id, bangClock, [["abc!", null]]);
    },
    (peer) => {
      assert.equal(peer.fragment.length, 1);
      assert.equal(peer.fragment.get(0).get(0).toString(), "abc!", "tx-1 edit inside pre-existing paragraph deleted by whole-doc replace must survive (#179)");
    },
    "abc!",
    1,
  );
  // #181 + #183-1 + #183-2: Dual-window concurrent edits on a deleted paragraph:
  //  - #181: A prepends `R`, B appends `!` + replaces with heading -> `Rabc!`
  //  - #183-1: A bolds `c` (`ab**c**`), B deletes `b` (0 created items!) + replaces -> `a**c**`
  //  - #183-2: A inserts `X` at `ab|c`, B inserts `Y` at `ab|c` + replaces -> exact Yjs YATA order
  //    (`abXYc` when clientA < clientB, `abYXc` when clientA > clientB)!
  const runDualWindowReplacedParaCase = async (cfg) => {
    const commits = [];
    const h = createHarness({
      initialBody: cfg.initialBody ?? "abc",
      initialVersion: 1,
      onCommit: async (input) => {
        commits.push(input);
        return { entityVersion: 1 + commits.length, editedAt: "2026-12-11T07:10:00.000Z", body: input.body };
      },
    });
    const winA = makeYjsPeer(`c-${cfg.label}-a`, { id: "u-daniel", label: "Daniel" });
    const winB = makeYjsPeer(`c-${cfg.label}-b`, { id: "u-daniel", label: "Daniel" });
    if (cfg.clientA !== undefined) winA.doc.clientID = cfg.clientA;
    if (cfg.clientB !== undefined) winB.doc.clientID = cfg.clientB;
    try {
      await h.join(winA);
      await h.join(winB);
      const mergedFrameB = encodeLocalTransactionFrame(winB, (doc, frag) => cfg.mutateB(doc, frag, cfg.opId));
      await h.session.receive(winA.id, winA.mutate((doc, frag) => cfg.mutateA(doc, frag)));
      await h.session.flush({ notifyAgents: true, reason: "blur" });
      await h.session.receive(winA.id, winA.mutate((doc) => {
        doc.getMap("xmatrix_recovery_ops").set(cfg.opId, { revoked: true });
      }));
      await h.session.receive(winB.id, mergedFrameB);
      assert.equal(h.session.currentMarkdown(), cfg.expectedFinal, `${cfg.label}: server mismatch`);
      assert.equal(winA.fragment.get(0).get(0).toString(), cfg.expectedXml, `${cfg.label}: winA mismatch`);
      assert.equal(winB.fragment.get(0).get(0).toString(), cfg.expectedXml, `${cfg.label}: winB mismatch`);
      await h.session.disconnect(winA.id);
      await h.session.disconnect(winB.id);
      assert.equal(commits.length, 2, `${cfg.label}: must commit A then merged A+B`);
      assert.equal(commits[0].body, cfg.expectedAfterA);
      assert.equal(commits[1].body, cfg.expectedFinal);
    } finally {
      winA.destroy();
      winB.destroy();
    }
  };
  const replaceWithHeadingAndRecord = (doc, frag, opId, deletedChildren) => {
    doc.transact((tr) => {
      frag.delete(0, frag.length);
      const heading = new Y.XmlElement("heading");
      heading.setAttribute("level", 2);
      const ht = new Y.XmlText();
      ht.insert(0, "xyz");
      heading.insert(0, [ht]);
      frag.insert(0, [heading]);
      setRecoveryAnchor(doc, ht, opId, 0, 3, "xyz", tr, undefined, undefined, undefined, deletedChildren);
    }, "local");
  };
  const buildParaDeletedChild = (p1, doc, maxClock, runs) => {
    const p1Id = p1._item.id;
    const t1Id = p1.get(0)._item.id;
    return [
      [
        p1Id.client,
        p1Id.clock,
        doc.clientID,
        maxClock,
        { t: "el", id: [p1Id.client, p1Id.clock], name: "paragraph", attrs: null, attrMarkIds: null, children: [{ t: "text", id: [t1Id.client, t1Id.clock], runs }] },
      ],
    ];
  };
  const runTx1AndReplace = (doc, frag, opId, tx1Fn, buildRuns) => {
    const p1 = frag.get(0);
    const t1 = p1.get(0);
    const base = t1._start.id;
    let tx1Clock = 0;
    doc.transact((tr) => {
      tx1Clock = tr.beforeState?.get(doc.clientID) ?? 0;
      tx1Fn(t1);
    }, "local");
    replaceWithHeadingAndRecord(doc, frag, opId, buildParaDeletedChild(p1, doc, tx1Clock, buildRuns(base, tx1Clock)));
  };
  await runDualWindowReplacedParaCase({
    label: "181-rabc-bang",
    opId: "orph-181-dual",
    mutateA: (_doc, frag) => frag.get(0).get(0).insert(0, "R"),
    mutateB: (doc, frag, opId) =>
      runTx1AndReplace(doc, frag, opId, (t1) => t1.insert(3, "!"), (base, ck) => [
        ["abc", null, base.client, base.clock, null],
        ["!", null, doc.clientID, ck, null],
      ]),
    expectedAfterA: "Rabc",
    expectedFinal: "Rabc!",
    expectedXml: "Rabc!",
  });
  await runDualWindowReplacedParaCase({
    label: "183-1-delete-b-keep-bold-c",
    opId: "orph-183-del-b",
    mutateA: (_doc, frag) => frag.get(0).get(0).format(2, 1, { strong: {} }),
    mutateB: (doc, frag, opId) => {
      doc.transact(() => frag.get(0).get(0).delete(1, 1), "local");
      // Pure deletion creates 0 CRDT items, so client omits `deletedChildren`:
      replaceWithHeadingAndRecord(doc, frag, opId, undefined);
    },
    expectedAfterA: "ab**c**",
    expectedFinal: "a**c**",
    expectedXml: "a<strong>c</strong>",
  });
  for (const [label, clientA, clientB, expected] of [
    ["183-2-yata-a-lt-b", 20, 30, "abXYc"],
    ["183-2-yata-a-gt-b", 50, 30, "abYXc"],
  ]) {
    await runDualWindowReplacedParaCase({
      label,
      opId: `orph-${label}`,
      clientA,
      clientB,
      mutateA: (_doc, frag) => frag.get(0).get(0).insert(2, "X"),
      mutateB: (doc, frag, opId) =>
        runTx1AndReplace(doc, frag, opId, (t1) => t1.insert(2, "Y"), (base, ck) => [
          ["ab", null, base.client, base.clock, null],
          ["Y", null, doc.clientID, ck, null],
          ["c", null, base.client, base.clock + 2, null],
        ]),
      expectedAfterA: "abXc",
      expectedFinal: expected,
      expectedXml: expected,
    });
  }
  // #185: Tombstone-preserving YATA ordering when a baseline char (`b`) between two concurrent
  // insertions is deleted! A inserts `X` after `b` (`abXc`); B inserts `Y` BEFORE `b` then deletes `b`
  // (`aYc`), then replaces paragraph. Native Yjs yields `aYXc` EVEN when clientA < clientB!
  await runDualWindowReplacedParaCase({
    label: "185-tombstone-yata-a-after-b-b-before-b-del-b",
    opId: "orph-185-tomb",
    clientA: 20,
    clientB: 30,
    mutateA: (_doc, frag) => frag.get(0).get(0).insert(2, "X"),
    mutateB: (doc, frag, opId) =>
      runTx1AndReplace(
        doc,
        frag,
        opId,
        (t1) => {
          t1.insert(1, "Y");
          t1.delete(2, 1);
        },
        (base, ck) => [
          ["a", null, base.client, base.clock, null],
          ["Y", null, doc.clientID, ck, null],
          ["", null, base.client, base.clock + 1, null, 1],
          ["c", null, base.client, base.clock + 2, null],
        ],
      ),
    expectedAfterA: "abXc",
    expectedFinal: "aYXc",
    expectedXml: "aYXc",
  });
  // #187: Three-client causal dependency (`A` inserts `X` at `ab|c`, `C` sees `X` and appends `W`
  // right after `X` -> `abXWc`; offline `B` inserts `Y` at `ab|c` + replaces paragraph).
  // Exact Yjs YATA MUST keep `XW` together (never split into `abXYWc` or `abYWXc`!):
  //  - `clientA=20 < clientB=30 < clientC=40` => `abXWYc`
  //  - `clientC=10 < clientB=30 < clientA=50` => `abYXWc`
  for (const [label, cA, cB, cC, expected] of [
    ["187-causal-xw-before-y", 20, 30, 40, "abXWYc"],
    ["187-causal-y-before-xw", 50, 30, 10, "abYXWc"],
  ]) {
    const commits187 = [];
    const h187 = createHarness({
      initialBody: "abc",
      initialVersion: 1,
      onCommit: async (input) => {
        commits187.push(input);
        return { entityVersion: 1 + commits187.length, editedAt: "2026-12-11T07:24:00.000Z", body: input.body };
      },
    });
    const peerA = makeYjsPeer(`c-${label}-a`, { id: "u-a", label: "A" });
    const peerB = makeYjsPeer(`c-${label}-b`, { id: "u-b", label: "B" });
    const peerC = makeYjsPeer(`c-${label}-c`, { id: "u-c", label: "C" });
    peerA.doc.clientID = cA;
    peerB.doc.clientID = cB;
    peerC.doc.clientID = cC;
    try {
      await h187.join(peerA);
      await h187.join(peerB);
      await h187.join(peerC);
      const opId = `orph-${label}`;
      // B offline inserts `Y` at `ab|c` then replaces paragraph with heading:
      const mergedFrameB = encodeLocalTransactionFrame(peerB, (doc, frag) =>
        runTx1AndReplace(doc, frag, opId, (t1) => t1.insert(2, "Y"), (base, ck) => [
          ["ab", null, base.client, base.clock, null, null, null, null],
          ["Y", null, doc.clientID, ck, null, null, [base.client, base.clock + 1], [base.client, base.clock + 2]],
          ["c", null, base.client, base.clock + 2, null, null, [base.client, base.clock + 1], null],
        ]),
      );
      // A inserts `X` at `ab|c` -> synced to C -> C appends `W` right after `X` -> Hub saves `abXWc`!
      await h187.session.receive(peerA.id, peerA.mutate((_doc, frag) => frag.get(0).get(0).insert(2, "X")));
      await h187.session.receive(peerC.id, peerC.mutate((_doc, frag) => frag.get(0).get(0).insert(3, "W")));
      await h187.session.flush({ notifyAgents: true, reason: "blur" });
      await h187.session.receive(peerA.id, peerA.mutate((doc) => {
        doc.getMap("xmatrix_recovery_ops").set(opId, { revoked: true });
      }));
      await h187.session.receive(peerB.id, mergedFrameB);
      assert.equal(h187.session.currentMarkdown(), expected, `${label}: server must match native Yjs YATA`);
      assert.equal(peerA.fragment.get(0).get(0).toString(), expected, `${label}: peerA mismatch`);
      assert.equal(peerB.fragment.get(0).get(0).toString(), expected, `${label}: peerB mismatch`);
      assert.equal(peerC.fragment.get(0).get(0).toString(), expected, `${label}: peerC mismatch`);
      await h187.session.disconnect(peerA.id);
      await h187.session.disconnect(peerB.id);
      await h187.session.disconnect(peerC.id);
      assert.equal(commits187.length, 2);
      assert.equal(commits187[0].body, "abXWc");
      assert.equal(commits187[1].body, expected);
    } finally {
      peerA.destroy();
      peerB.destroy();
      peerC.destroy();
    }
  }
  // #189: Concurrent formatting range over sibling-inserted characters MUST evaluate ContentFormat
  // items linearly across the YATA-merged sequence identically to native `Y.XmlText.toDelta()`:
  //  - `abc` -> A inserts `X` between `b` and `c` (`abXc`); offline B bolds `bc` then replaces -> `a**bXc**`
  //  - Reverse: `abc` -> A bolds `bc` (`a**bc**`); offline B inserts `X` between `b` and `c` then replaces -> `a**bXc**`
  //  - Unbold: `a**bc**` -> A inserts `X` between `b` and `c` (`a**bXc**`); offline B unbolds `bc` then replaces -> `abXc`
  const serializeXmlTextRunsWithFormat = (ytext) => {
    const out = [];
    let cur = ytext._start;
    while (cur) {
      const orig = cur.origin ? [cur.origin.client, cur.origin.clock] : null;
      const rOrig = cur.rightOrigin ? [cur.rightOrigin.client, cur.rightOrigin.clock] : null;
      if (!cur.deleted && !cur.countable && typeof cur.content?.key === "string") {
        out.push(["", null, cur.id.client, cur.id.clock, null, cur.length, orig, rOrig, [cur.content.key, cur.content.value]]);
      } else if (!cur.deleted && cur.countable && typeof cur.content?.str === "string" && cur.length > 0) {
        out.push([cur.content.str, null, cur.id.client, cur.id.clock, null, null, orig, rOrig]);
      } else if (cur.length > 0) {
        out.push(["", null, cur.id.client, cur.id.clock, null, cur.length, orig, rOrig]);
      }
      cur = cur.right;
    }
    return out;
  };
  await runDualWindowReplacedParaCase({
    label: "189-a-insert-x-b-bold-bc",
    opId: "orph-189-bold",
    mutateA: (_doc, frag) => frag.get(0).get(0).insert(2, "X"),
    mutateB: (doc, frag, opId) => {
      const p1 = frag.get(0);
      const t1 = p1.get(0);
      doc.transact(() => t1.format(1, 2, { strong: {} }), "local");
      const maxCk = (doc.store.clients.get(doc.clientID)?.slice(-1)[0]?.id.clock ?? 0);
      replaceWithHeadingAndRecord(doc, frag, opId, buildParaDeletedChild(p1, doc, maxCk, serializeXmlTextRunsWithFormat(t1)));
    },
    expectedAfterA: "abXc",
    expectedFinal: "a**bXc**",
    expectedXml: "a<strong>bXc</strong>",
  });
  await runDualWindowReplacedParaCase({
    label: "189-a-bold-bc-b-insert-x",
    opId: "orph-189-rev",
    mutateA: (_doc, frag) => frag.get(0).get(0).format(1, 2, { strong: {} }),
    mutateB: (doc, frag, opId) => {
      const p1 = frag.get(0);
      const t1 = p1.get(0);
      doc.transact(() => t1.insert(2, "X"), "local");
      const maxCk = (doc.store.clients.get(doc.clientID)?.slice(-1)[0]?.id.clock ?? 0);
      replaceWithHeadingAndRecord(doc, frag, opId, buildParaDeletedChild(p1, doc, maxCk, serializeXmlTextRunsWithFormat(t1)));
    },
    expectedAfterA: "a**bc**",
    expectedFinal: "a**bXc**",
    expectedXml: "a<strong>bXc</strong>",
  });
  await runDualWindowReplacedParaCase({
    label: "189-a-insert-x-b-unbold-bc",
    initialBody: "a**bc**",
    opId: "orph-189-unbold",
    mutateA: (_doc, frag) => frag.get(0).get(0).insert(2, "X"),
    mutateB: (doc, frag, opId) => {
      doc.transact(() => frag.get(0).get(0).format(1, 2, { strong: null }), "local");
      replaceWithHeadingAndRecord(doc, frag, opId, undefined);
    },
    expectedAfterA: "a**bXc**",
    expectedFinal: "abXc",
    expectedXml: "abXc",
  });
  // #193: Concurrent Y.XmlElement attribute updates (`## abc` -> A sets level=4, offline B sets
  // level=3 + appends `!` then replaces whole doc) MUST follow native Yjs `_map` YATA LWW rules:
  //  - `clientA=50 > clientB=30` => `#### abc!` (A wins)
  //  - `clientA=20 < clientB=30` => `### abc!` (B wins)
  const serializeElAttrHistory = (el) => {
    const out = {};
    for (const [k, head] of (el._map?.entries() ?? [])) {
      const chain = [];
      let cur = head;
      while (cur) {
        const hasVal = !cur.deleted && Array.isArray(cur.content?.arr) && cur.content.arr.length > 0;
        chain.push([
          cur.id.client,
          cur.id.clock,
          cur.deleted,
          hasVal ? cur.content.arr[cur.content.arr.length - 1] : null,
          cur.origin ? [cur.origin.client, cur.origin.clock] : null,
          cur.rightOrigin ? [cur.rightOrigin.client, cur.rightOrigin.clock] : null,
        ]);
        cur = cur.left ?? null;
      }
      chain.reverse();
      out[k] = chain;
    }
    return out;
  };
  for (const [label, clientA, clientB, expectedMd] of [
    ["193-heading-attr-yata-a-wins", 50, 30, "#### abc!"],
    ["193-heading-attr-yata-b-wins", 20, 30, "### abc!"],
  ]) {
    await runDualWindowReplacedParaCase({
      label,
      initialBody: "## abc",
      opId: `orph-${label}`,
      clientA,
      clientB,
      mutateA: (_doc, frag) => frag.get(0).setAttribute("level", 4),
      mutateB: (doc, frag, opId) => {
        const h1 = frag.get(0);
        const t1 = h1.get(0);
        doc.transact(() => {
          h1.setAttribute("level", 3);
          t1.insert(t1.length, "!");
        }, "local");
        const maxCk = (doc.store.clients.get(doc.clientID)?.slice(-1)[0]?.id.clock ?? 0);
        const h1Id = h1._item.id;
        const t1Id = t1._item.id;
        const deletedChildren = [[
          h1Id.client,
          h1Id.clock,
          doc.clientID,
          maxCk,
          {
            t: "el",
            id: [h1Id.client, h1Id.clock],
            name: "heading",
            attrs: { level: 3 },
            attrMarkIds: { level: [doc.clientID, h1._map.get("level").id.clock] },
            attrHistory: serializeElAttrHistory(h1),
            children: [{ t: "text", id: [t1Id.client, t1Id.clock], runs: serializeXmlTextRunsWithFormat(t1) }],
          },
        ]];
        replaceWithHeadingAndRecord(doc, frag, opId, deletedChildren);
      },
      expectedAfterA: "#### abc",
      expectedFinal: expectedMd,
      expectedXml: "abc!",
    });
  }
  // #195: Out-of-order delivery of a revoked whole-paragraph replacement (Frame 2 arrives BEFORE
  // prerequisite Frame 1 `!`): Hub MUST NOT prematurely apply Frame 2's deleteSet (which would
  // blank Hub + Window A and let Window A's blur flush invoke `tombstoneBlock`!). Both live AND
  // across DO hibernation/restart, Hub stays at `abc` with 0 tombstones, then unlocks Frame 2 once
  // Frame 1 arrives and converges both windows & authoritative commit to `abc!`.
  for (const restartMidFlight of [false, true]) {
    const commits195 = [];
    const tombstones195 = [];
    const h195 = createHarness({
      initialBody: "abc",
      initialVersion: 1,
      onCommit: async (input) => {
        commits195.push(input);
        return { entityVersion: 1 + commits195.length, editedAt: "2026-12-11T09:05:00.000Z", body: input.body };
      },
      onTombstone: async (input) => {
        tombstones195.push(input);
      },
    });
    const winA = makeYjsPeer(`c-195-${restartMidFlight}-a`, { id: "u-daniel", label: "Daniel" });
    const winB = makeYjsPeer(`c-195-${restartMidFlight}-b`, { id: "u-daniel", label: "Daniel" });
    try {
      await h195.join(winA);
      await h195.join(winB);
      const opId = `orph-195-${restartMidFlight}`;
      const frame1Bang = winB.mutate((_doc, frag) => {
        frag.get(0).get(0).insert(3, "!");
      });
      const frame2RevokedReplace = encodeLocalTransactionFrame(winB, (doc, frag) => {
        replaceWithHeadingAndRecord(doc, frag, opId, undefined);
      });
      // Revocation arrives from Window A first:
      await h195.session.receive(winA.id, winA.mutate((doc) => {
        doc.getMap("xmatrix_recovery_ops").set(opId, { revoked: true });
      }));
      const winAFrames = observePeerSyncFrames(winA);
      // Out-of-order: Frame 2 (revoked whole replacement) arrives BEFORE Frame 1 (`!`):
      await h195.session.receive(winB.id, frame2RevokedReplace);
      assert.equal(h195.session.currentMarkdown(), "abc", "Hub MUST remain 'abc' while Frame 2 waits on Frame 1 (#195)");
      assert.equal(winA.fragment.get(0)?.get(0)?.toString(), "abc", "Window A MUST remain 'abc' (never blank) (#195)");
      assert.ok(
        winAFrames.every((t) => t === "abc"),
        `Window A must never see empty or revoked frame while Frame 2 is deferred, saw: ${JSON.stringify(winAFrames)}`,
      );
      // Window A blurs -> MUST NOT invoke tombstoneBlock or commit blank!
      await h195.session.flush({ notifyAgents: true, reason: "blur", principal: winA.principal, initiatorConnectionId: winA.id });
      assert.equal(tombstones195.length, 0, "blur flush during deferred out-of-order replacement MUST NOT tombstone block (#195)");
      assert.equal(commits195.length, 0);
      assert.ok(h195.persisted?.pendingOutOfOrderUpdates?.length === 1, "deferred out-of-order update must be persisted (#195)");
      if (restartMidFlight) {
        const snap195 = h195.persisted;
        h195.session.hibernate();
        const h195R = createHarness({
          initialBody: "abc",
          initialVersion: 1,
          onCommit: async (input) => {
            commits195.push(input);
            return { entityVersion: 1 + commits195.length, editedAt: "2026-12-11T09:05:01.000Z", body: input.body };
          },
          onTombstone: async (input) => {
            tombstones195.push(input);
          },
        });
        await h195R.session.ensureLoaded({ id: "u-daniel", label: "Daniel" }, snap195);
        h195R.session.connect({ id: winB.id, principal: winB.principal, canEdit: true }, { resumed: true });
        await h195R.session.receive(winB.id, frame1Bang);
        assert.equal(h195R.session.currentMarkdown(), "abc!", "restarted DO must unlock Frame 2 and converge to 'abc!' (#195)");
        await h195R.session.disconnect(winB.id);
      } else {
        await h195.session.receive(winB.id, frame1Bang);
        assert.equal(h195.session.currentMarkdown(), "abc!", "Hub must converge to 'abc!' once Frame 1 unlocks Frame 2 (#195)");
        assert.equal(winA.fragment.get(0)?.get(0)?.toString(), "abc!", "Window A must converge to 'abc!' (#195)");
        assert.equal(winB.fragment.get(0)?.get(0)?.toString(), "abc!", "Window B must converge to 'abc!' (#195)");
        assert.ok(
          winAFrames.every((t) => t !== "" && !t.includes("xyz")),
          `Window A must NEVER observe empty or 'xyz' on any frame, saw: ${JSON.stringify(winAFrames)}`,
        );
        await h195.session.disconnect(winA.id);
        await h195.session.disconnect(winB.id);
      }
      assert.equal(tombstones195.length, 0);
      assert.equal(commits195.length, 1);
      assert.equal(commits195[0].body, "abc!");
    } finally {
      winA.destroy();
      winB.destroy();
    }
  }
  // #199: Merged frame containing a `Y.Skip` gap (`Y.mergeUpdates([frame1, frame3])` where middle
  // `frame2` is delayed) MUST still be deferred (never treating `Y.Skip` as a satisfied clock or
  // applying `frame3`'s deleteSet prematurely!). When `frame2` arrives later, the combined queue
  // unlocks cleanly with 0 tombstones and converges both windows & commit to `abc!?`.
  const commits199 = [];
  const tombstones199 = [];
  const h199 = createHarness({
    initialBody: "abc",
    initialVersion: 1,
    onCommit: async (input) => {
      commits199.push(input);
      return { entityVersion: 1 + commits199.length, editedAt: "2026-12-11T09:11:00.000Z", body: input.body };
    },
    onTombstone: async (input) => {
      tombstones199.push(input);
    },
  });
  const win199A = makeYjsPeer("c-199-a", { id: "u-daniel", label: "Daniel" });
  const win199B = makeYjsPeer("c-199-b", { id: "u-daniel", label: "Daniel" });
  const win199C = makeYjsPeer("c-199-c", { id: "u-daniel", label: "Daniel" });
  try {
    await h199.join(win199A);
    await h199.join(win199B);
    const opId199 = "orph-199-skip";
    const updatesB = [];
    const onB = (u, origin) => {
      if (origin === "local") updatesB.push(new Uint8Array(u));
    };
    win199B.doc.on("update", onB);
    try {
      win199B.doc.transact(() => win199B.fragment.get(0).get(0).insert(3, "!"), "local");
      win199B.doc.transact(() => win199B.fragment.get(0).get(0).insert(4, "?"), "local");
      replaceWithHeadingAndRecord(win199B.doc, win199B.fragment, opId199, undefined);
    } finally {
      win199B.doc.off("update", onB);
    }
    assert.equal(updatesB.length, 3);
    const encodeUpdateFrame = (upd) => {
      const enc = encoding.createEncoder();
      encoding.writeVarUint(enc, CHANNEL_BLOCK_YJS_MSG_SYNC);
      syncProtocol.writeUpdate(enc, upd);
      return encoding.toUint8Array(enc);
    };
    const mergedWithSkip = encodeUpdateFrame(Y.mergeUpdates([updatesB[0], updatesB[2]]));
    const middleFrame2 = encodeUpdateFrame(updatesB[1]);
    await h199.session.receive(win199A.id, win199A.mutate((doc) => {
      doc.getMap("xmatrix_recovery_ops").set(opId199, { revoked: true });
    }));
    const win199AFrames = observePeerSyncFrames(win199A);
    // Deliver merged Frame 1+3 (contains Y.Skip for missing Frame 2):
    await h199.session.receive(win199B.id, mergedWithSkip);
    assert.equal(h199.session.currentMarkdown(), "abc", "Hub MUST defer Y.Skip-gapped merged update and keep 'abc' (#199)");
    assert.equal(win199A.fragment.get(0)?.get(0)?.toString(), "abc", "Window A MUST stay 'abc' (#199)");
    // #210: Third window C ALSO sends an unrelated out-of-order update (missing C's own Frame 1)
    // into the queue; C's gap MUST NOT block Window B from unlocking once B's middle Frame 2 arrives!
    await h199.join(win199C);
    const updatesC = [];
    const onC = (u, origin) => {
      if (origin === "local") updatesC.push(new Uint8Array(u));
    };
    win199C.doc.on("update", onC);
    try {
      win199C.doc.transact(() => {
        const pC = new Y.XmlElement("paragraph");
        const tC = new Y.XmlText();
        tC.insert(0, "C");
        pC.insert(0, [tC]);
        win199C.fragment.insert(1, [pC]);
      }, "local");
      win199C.doc.transact(() => win199C.fragment.get(1).get(0).insert(1, "Z"), "local");
    } finally {
      win199C.doc.off("update", onC);
    }
    assert.equal(updatesC.length, 2);
    await h199.session.receive(win199C.id, encodeUpdateFrame(updatesC[1]));
    assert.equal(h199.persisted?.pendingOutOfOrderUpdates?.length, 2, "both B and C out-of-order frames must be queued (#210)");
    await h199.session.flush({ notifyAgents: true, reason: "blur", principal: win199A.principal, initiatorConnectionId: win199A.id });
    assert.equal(tombstones199.length, 0, "blur flush during Y.Skip-gapped deferral MUST NOT tombstone block (#199)");
    assert.equal(commits199.length, 0);
    // Now delayed middle Frame 2 (`?`) arrives from B -> MUST unlock ONLY B (`abc!?`) while C stays queued!
    await h199.session.receive(win199B.id, middleFrame2);
    assert.equal(h199.session.currentMarkdown(), "abc!?", "Hub must converge to 'abc!?' even while C stays incomplete (#199, #210)");
    assert.equal(win199A.fragment.get(0)?.get(0)?.toString(), "abc!?", "Window A must converge to 'abc!?' (#199, #210)");
    assert.equal(win199B.fragment.get(0)?.get(0)?.toString(), "abc!?", "Window B must converge to 'abc!?' (#199, #210)");
    assert.equal(h199.persisted?.pendingOutOfOrderUpdates?.length, 1, "unrelated incomplete C frame must remain queued (#210)");
    assert.ok(
      win199AFrames.every((t) => t !== "" && !t.includes("xyz")),
      `Window A must NEVER observe empty or 'xyz', saw: ${JSON.stringify(win199AFrames)}`,
    );
    await h199.session.flush({ notifyAgents: true, reason: "blur", principal: win199A.principal, initiatorConnectionId: win199A.id });
    assert.equal(commits199.length, 1, "blur flush after B unlocks MUST commit 'abc!?' even while C waits (#210)");
    assert.equal(commits199[0].body, "abc!?");
    // Now C's missing Frame 1 (`C`) arrives -> C unlocks cleanly too (`abc!?\n\nCZ`)!
    await h199.session.receive(win199C.id, encodeUpdateFrame(updatesC[0]));
    assert.equal(h199.persisted?.pendingOutOfOrderUpdates, undefined, "C queue must drain cleanly once C Frame 1 arrives (#210)");
    assert.equal(h199.session.currentMarkdown(), "abc!?\n\nCZ");
    await h199.session.disconnect(win199A.id);
    await h199.session.disconnect(win199B.id);
    await h199.session.disconnect(win199C.id);
    assert.equal(tombstones199.length, 0);
    assert.equal(commits199.length, 2);
    assert.equal(commits199[1].body, "abc!?\n\nCZ");
    // #214: Out-of-order burst exceeding 64 frames (1 delayed prerequisite + 65 subsequent edits
    // ending with 'Z') MUST compact per-client losslessly with zero dropped chars!
    const h214 = createHarness({
      initialBody: "abc",
      initialVersion: 1,
      onCommit: async (input) => {
        commits199.push(input);
        return { entityVersion: 1 + commits199.length, editedAt: "2026-12-11T09:22:00.000Z", body: input.body };
      },
    });
    const win214A = makeYjsPeer("c-214-a", { id: "u-daniel", label: "Daniel" });
    const win214B = makeYjsPeer("c-214-b", { id: "u-daniel", label: "Daniel" });
    try {
      await h214.join(win214A);
      await h214.join(win214B);
      const b214Updates = [];
      const onB214 = (u, origin) => {
        if (origin === "local") b214Updates.push(new Uint8Array(u));
      };
      win214B.doc.on("update", onB214);
      try {
        // Prerequisite frame 0 (`0`), followed by 65 edits (`64` dots + trailing `Z`, plus a delete on frame 1 so deferral activates):
        win214B.doc.transact(() => win214B.fragment.get(0).get(0).insert(3, "0"), "local");
        win214B.doc.transact(() => {
          const t = win214B.fragment.get(0).get(0);
          t.delete(3, 1);
          t.insert(3, "!");
        }, "local");
        for (let i = 0; i < 63; i += 1) {
          win214B.doc.transact(() => win214B.fragment.get(0).get(0).insert(win214B.fragment.get(0).get(0).length, "."), "local");
        }
        win214B.doc.transact(() => win214B.fragment.get(0).get(0).insert(win214B.fragment.get(0).get(0).length, "Z"), "local");
      } finally {
        win214B.doc.off("update", onB214);
      }
      assert.equal(b214Updates.length, 66);
      // Deliver all 65 subsequent frames BEFORE prerequisite frame 0:
      for (let i = 1; i < b214Updates.length; i += 1) {
        await h214.session.receive(win214B.id, encodeUpdateFrame(b214Updates[i]));
      }
      assert.equal(h214.persisted?.pendingOutOfOrderUpdates?.length, 1, "65 same-client out-of-order frames must compact into 1 slot (#214)");
      // Now deliver prerequisite frame 0 -> ALL 65 frames including trailing 'Z' must unlock and converge!
      await h214.session.receive(win214B.id, encodeUpdateFrame(b214Updates[0]));
      const expected214 = `abc!${".".repeat(63)}Z`;
      assert.equal(h214.session.currentMarkdown(), expected214, "Hub MUST preserve trailing 'Z' on frame 65 (#214)");
      assert.equal(win214A.fragment.get(0)?.get(0)?.toString(), expected214, "Window A MUST receive trailing 'Z' (#214)");
      assert.equal(win214B.fragment.get(0)?.get(0)?.toString(), expected214, "Window B MUST match 'Z' (#214)");
      await h214.session.disconnect(win214A.id);
      await h214.session.disconnect(win214B.id);
      assert.equal(commits199[commits199.length - 1].body, expected214, "authoritative commit MUST preserve trailing 'Z' (#214)");
    } finally {
      win214A.destroy();
      win214B.destroy();
    }
  } finally {
    win199A.destroy();
    win199B.destroy();
    win199C.destroy();
  }
});

async function runAlarmHostScenario({ idSuffix, initialBody, nextBody, disconnect, commitBlock, checkBeforeAlarm }) {
  const { fixture, peer } = createSeededDoHostPeer({
    channelId: `chan-alarm-${idSuffix}`,
    blockId: `blk-alarm-${idSuffix}`,
    initialBody,
    lastNotifiedBody: initialBody,
  });
  const session = await fixture.host["ready"](fixture.attachment.principal);
  assert.ok(session);
  session["ports"].commitBlock = commitBlock;
  try {
    const edit = replacePeerMarkdown(peer, nextBody);
    await fixture.host.onSocketMessage(fixture.fakeSocket, edit.buffer.slice(edit.byteOffset, edit.byteOffset + edit.byteLength));
    checkBeforeAlarm?.(session);
    if (disconnect) fixture.setConnected(false);
    await fixture.host["ctx"].storage.deleteAlarm();
    await fixture.host.onAlarm();
    return { fixture, session };
  } finally {
    peer.destroy();
  }
}

test("ChannelBlockDoHost onAlarm never spins on incomplete declarations, deferred empty blocks, or permanent 4xx errors", async (t) => {
  let fakeNow = 1_700_000_100_000;
  t.mock.method(Date, "now", () => fakeNow);

  let incompleteCommits = 0;
  const incomplete = await runAlarmHostScenario({
    idSuffix: "incomplete",
    initialBody: "Draft",
    nextBody: "@antigravity machine:srv-demo model:",
    disconnect: true,
    commitBlock: async (input) => {
      incompleteCommits += 1;
      return { entityVersion: 1 + incompleteCommits, editedAt: "2026-12-13T03:00:00.000Z", body: input.body };
    },
    checkBeforeAlarm: (session) => assert.equal(session.hasIncompleteDeclaration(), true),
  });
  assert.equal(incompleteCommits, 0, "incomplete declaration must not wake Agents");
  assert.equal(incomplete.session.loaded, false, "must hibernate cleanly");
  assert.equal(incomplete.fixture.scheduledAlarm, null, "must never re-arm 6s alarm loop");

  let emptyCommits = 0;
  const deferredEmpty = await runAlarmHostScenario({
    idSuffix: "empty",
    initialBody: "Hello",
    nextBody: "",
    disconnect: false,
    commitBlock: async (input) => {
      emptyCommits += 1;
      return { entityVersion: 1 + emptyCommits, editedAt: "2026-12-13T03:00:00.000Z", body: input.body };
    },
    checkBeforeAlarm: (session) => {
      assert.equal(session.hasPendingEdits, true);
      assert.equal(session.shouldDeferIdleFlush({ allowTombstoneEmpty: false }), true);
    },
  });
  assert.equal(emptyCommits, 0);
  assert.equal(deferredEmpty.fixture.scheduledAlarm, null, "deferred empty block must not re-arm 6s spin alarm");

  let permAttempts = 0;
  const permanent = await runAlarmHostScenario({
    idSuffix: "perm",
    initialBody: "Start",
    nextBody: "Start + rejected edit",
    disconnect: true,
    commitBlock: async () => {
      permAttempts += 1;
      throw new MessageAuthorityError("forbidden", 403, "Channel write access revoked", false);
    },
  });
  assert.equal(permAttempts, 1);
  assert.equal(permanent.session.loaded, false, "0-socket permanent 4xx must hibernate");
  assert.equal(permanent.fixture.scheduledAlarm, null, "permanent 4xx must not reschedule alarm loop");
});

test("ChannelBlockDoHost onAlarm applies bounded exponential backoff on persistent transient PG failures", async (t) => {
  const { fixture, peer } = createSeededDoHostPeer({
    channelId: "chan-alarm-backoff",
    blockId: "blk-alarm-backoff",
    initialBody: "Start",
    lastNotifiedBody: "Start",
  });
  const session = await fixture.host["ready"](fixture.attachment.principal);
  assert.ok(session);
  let attempts = 0;
  session["ports"].commitBlock = async () => {
    attempts += 1;
    throw new Error("transient_pg_unavailable");
  };

  let fakeNow = 1_700_000_200_000;
  t.mock.method(Date, "now", () => fakeNow);
  try {
    const edit = replacePeerMarkdown(peer, "Start + durable edit");
    await fixture.host.onSocketMessage(fixture.fakeSocket, edit.buffer.slice(edit.byteOffset, edit.byteOffset + edit.byteLength));
    fixture.setConnected(false);

    for (let i = 0; i < CHANNEL_BLOCK_ALARM_RETRY_MAX_ATTEMPTS; i += 1) {
      const expectedDelay = channelBlockAlarmRetryDelayMs(i);
      await fixture.host["ctx"].storage.deleteAlarm();
      await fixture.host.onAlarm();
      assert.equal(attempts, i + 1);
      assert.equal(
        fixture.scheduledAlarm,
        fakeNow + expectedDelay,
        `retry #${i + 1} must back off by ${expectedDelay}ms`,
      );
      fakeNow += expectedDelay;
    }

    // One more failure after max attempts stops the alarm loop and hibernates while preserving persisted state.
    await fixture.host["ctx"].storage.deleteAlarm();
    await fixture.host.onAlarm();
    assert.equal(attempts, CHANNEL_BLOCK_ALARM_RETRY_MAX_ATTEMPTS + 1);
    assert.equal(fixture.scheduledAlarm, null, "must stop spinning after exhausting retry cap");
    assert.equal(session.loaded, false, "must hibernate cleanly after exhausting retry cap");
    assert.ok(await fixture.host["ctx"].storage.get("channelBlockState"), "persisted CRDT snapshot must remain intact in DO storage");
  } finally {
    peer.destroy();
  }
});

test("ChannelBlockSession reconciles 2 simultaneously uploaded video UUIDs even when alt texts differ", async () => {
  const initialBody = "剪辑需求";
  const u1 = "11111111-1111-4111-8111-111111111111";
  const u2 = "22222222-2222-4222-8222-222222222222";
  const h = createHarness({ initialBody, initialVersion: 1 });
  const user = makeYjsPeer("c-two-videos", { id: "u-daniel", label: "Daniel" });
  await h.join(user);
  try {
    const withTwoUuids = `${initialBody}\n\n![clip_a.mp4](attachment:${u1})![clip_b.mp4](attachment:${u2})\n\n请把前十秒裁掉并加字幕`;
    const update = user.mutate((doc, frag) => {
      updateYFragment(doc, frag, markdownToPageDoc(withTwoUuids), { mapping: new Map(), isOMark: new Map() });
    });
    await h.session.receive(user.id, update);
    assert.equal(h.session.shouldDeferIdleFlush(), true);

    const synced = await h.session.applyExternalEdit({
      entityVersion: 2,
      body: `${initialBody}\n\n![video-1](attachment:1)![video-2](attachment:2)`,
      authorLabel: "Daniel",
      authorId: "u-daniel",
      hasAttachments: true,
    });
    assert.equal(synced.applied, true);
    assert.equal(h.session.currentMarkdown().includes(u1), false);
    assert.equal(h.session.currentMarkdown().includes(u2), false);
    assert.equal(h.session.currentMarkdown().includes("请把前十秒裁掉并加字幕"), true);
    assert.equal(h.session.shouldDeferIdleFlush(), false);

    await h.session.flush({ notifyAgents: true, reason: "pause" });
    assert.equal(h.commits.length, 1);
    assert.equal(h.commits[0].body.includes("请把前十秒裁掉并加字幕"), true);
  } finally {
    await h.session.disconnect(user.id);
    h.peers.delete(user.id);
    user.destroy();
  }
});

test("ChannelBlockSession never tombstones an attachment-bearing block when its text body is emptied", async () => {
  const h = createHarness({
    initialBody: "视频说明文字",
    initialVersion: 1,
    loadBlock: async () => ({ body: "视频说明文字", entityVersion: 1, hasAttachments: true }),
  });
  const user = makeYjsPeer("c-att-keep", { id: "u-daniel", label: "Daniel" });
  await h.join(user);
  try {
    const clearUpdate = user.mutate((doc, frag) => {
      updateYFragment(doc, frag, markdownToPageDoc(""), { mapping: new Map(), isOMark: new Map() });
    });
    await h.session.receive(user.id, clearUpdate);
    assert.equal(h.session.shouldDeferIdleFlush({ allowTombstoneEmpty: true }), true);
    await h.session.receive(user.id, encodeFlushFrame({ notifyAgents: false, reason: "blur" }));
    assert.equal(h.tombstones.length, 0, "attachment-bearing block must not tombstone on blur");
    await h.session.disconnect(user.id);
    assert.equal(h.tombstones.length, 0, "attachment-bearing block must not tombstone on disconnect");
  } finally {
    h.peers.delete(user.id);
    user.destroy();
  }
});

test("ChannelBlockDoHost warm post-hibernation reload reconciles against newer prefetchedHead and 0-client closeAgentStream persists", async () => {
  const { fixture, peer } = createSeededDoHostPeer({
    channelId: "chan-warm-hibernate",
    blockId: "blk-warm-hibernate",
    initialBody: "![v1.mp4](attachment:1)![v2.mp4](attachment:2)",
    lastNotifiedBody: "![v1.mp4](attachment:1)![v2.mp4](attachment:2)",
  });
  try {
    // 1. Cold load populates `this.rehydrated`, then session hibernates while DO isolate stays warm.
    const initial = await fixture.host["ready"](fixture.attachment.principal);
    assert.ok(initial);
    initial.hibernate();
    assert.equal(initial.loaded, false);

    // 2. Warm reload after hibernation with a newer prefetchedHead (v4) must advance Y.Doc instead of reviving stale v1.
    fixture.setConnected(false);
    const reloaded = await fixture.host["ready"](fixture.attachment.principal, {
      body: "![v1.mp4](attachment:1)![v2.mp4](attachment:2)\n\n补充完整的剪辑要求",
      entityVersion: 4,
      hasAttachments: true,
    });
    assert.ok(reloaded);
    assert.equal(reloaded.currentEntityVersion, 4);
    assert.equal(
      reloaded.currentMarkdown(),
      "![v1.mp4](attachment:1)![v2.mp4](attachment:2)\n\n补充完整的剪辑要求",
    );

    // 3. 0-client Agent stream close persists updated snapshot before hibernation so storage stays at v5.
    const opened = reloaded.openAgentStream({
      ownerId: "agent-1",
      authorLabel: "antigravity:1",
      mode: "append",
      initialText: "\n\n剪辑方案已生成",
      since: Date.now(),
    });
    assert.equal(opened.ok, true);
    const closed = await reloaded.closeAgentStream({
      ownerId: "agent-1",
      finalBody: "\n\n剪辑方案已生成",
      commitStream: async ({ convergedBody }) => ({ entityVersion: 5, sequence: 1, body: convergedBody }),
    });
    assert.equal(closed.ok, true);
    const storedAfterClose = await fixture.host["ctx"].storage.get("channelBlockState");
    assert.equal(storedAfterClose.entityVersion, 5);
    assert.equal(storedAfterClose.committedBody.includes("剪辑方案已生成"), true);
  } finally {
    peer.destroy();
  }
});

test("ChannelBlockSession pins Agent stream entityVersion across mid-stream Human flush, preserves retry state on transient disconnect error, and syncs external attachment metadata", async () => {
  // 1) Mid-stream Human flush advancing v2 -> v3 must NOT cause subsequent Agent deltas to emit (3, liveRev) and clobber v3.
  const h = createHarness({
    initialBody: "Initial v2 body",
    initialVersion: 2,
    onCommit: async (input) => ({
      entityVersion: 3,
      editedAt: "2026-12-15T20:00:00.000Z",
      body: input.body,
    }),
  });
  const humanPeer = makeYjsPeer("c-mid-stream", { id: "u-daniel", label: "Daniel" });
  await h.join(humanPeer);
  try {
    const opened = h.session.openAgentStream({
      ownerId: "agent-1",
      authorLabel: "antigravity:1",
      mode: "append",
      initialText: "Agent part 1",
      since: Date.now(),
    });
    assert.equal(opened.ok, true);
    assert.equal(opened.stateFrame.entityVersion, 2);

    // Human edits and flushes mid-stream -> advances session entityVersion to 3.
    const editUpdate = humanPeer.mutate((doc, frag) => {
      updateYFragment(doc, frag, markdownToPageDoc("Human edited v3 body"), { mapping: new Map(), isOMark: new Map() });
    });
    await h.session.receive(humanPeer.id, editUpdate);
    await h.session.receive(humanPeer.id, encodeFlushFrame({ notifyAgents: true, reason: "blur" }));
    assert.equal(h.session.currentEntityVersion, 3);

    // Next Agent stream delta must remain pinned to its opening entityVersion (2), NEVER emitting (3, liveRev).
    const delta = h.session.applyAgentStreamDelta({
      ownerId: "agent-1",
      seq: 1,
      append: " + part 2",
    });
    assert.equal(delta.ok, true);
    assert.equal(delta.stateFrame.entityVersion, 2);

    // Aborting stream after Human advanced to v3 must emit clean persisted (3, 0) frame.
    const aborted = h.session.abortAgentStream({ ownerId: "agent-1" });
    assert.equal(aborted.ok, true);
    assert.equal(aborted.stateFrame.entityVersion, 3);
    assert.equal(aborted.stateFrame.liveRev, 0);
    assert.equal(aborted.stateFrame.body, "Human edited v3 body");

    // 2) External attachment metadata sync updates hasAttachments and entityVersion without mutating Yjs prose.
    const metaResult = await h.session.applyExternalMetadata({
      entityVersion: 4,
      hasAttachments: true,
    });
    assert.equal(metaResult.applied, true);
    assert.equal(h.session.currentEntityVersion, 4);
    assert.equal(h.session.currentMarkdown(), "Human edited v3 body");
    // Emptying prose after attachment sync must NOT tombstone!
    const clearUpdate = humanPeer.mutate((doc, frag) => {
      updateYFragment(doc, frag, markdownToPageDoc(""), { mapping: new Map(), isOMark: new Map() });
    });
    await h.session.receive(humanPeer.id, clearUpdate);
    assert.equal(h.session.shouldDeferIdleFlush({ allowTombstoneEmpty: true }), true);
  } finally {
    h.peers.delete(humanPeer.id);
    humanPeer.destroy();
  }

  // 3) Transient PG error on last-client disconnect must NOT hibernate and wipe hasPendingEdits (keeps retry alarm alive).
  const hTransient = createHarness({
    initialBody: "Original text",
    initialVersion: 1,
    onCommit: async () => {
      throw Object.assign(new Error("transient PG timeout"), { code: "pg_timeout", status: 503, retryable: true });
    },
  });
  const peerT = makeYjsPeer("c-transient-dc", { id: "u-daniel", label: "Daniel" });
  await hTransient.join(peerT);
  try {
    const editUpdate = peerT.mutate((doc, frag) => {
      updateYFragment(doc, frag, markdownToPageDoc("Unsaved edit"), { mapping: new Map(), isOMark: new Map() });
    });
    await hTransient.session.receive(peerT.id, editUpdate);
    await hTransient.session.disconnect(peerT.id);
    assert.equal(hTransient.session.loaded, true, "transient disconnect flush error must not hibernate");
    assert.equal(hTransient.session.hasPendingEdits, true, "dirty flag must remain true so host preserves retry alarm");
  } finally {
    hTransient.peers.delete(peerT.id);
    peerT.destroy();
  }
});
