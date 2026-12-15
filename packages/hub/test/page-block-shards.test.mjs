import assert from "node:assert/strict";
import test from "node:test";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { splitPageMarkdownToBlocks, reassemblePageMarkdownFromBlocks } from "@xmatrix/protocol";
import { canonicalPageMarkdown } from "@xmatrix/protocol/page-document";
import {
  PAGE_DOCUMENT_FRAGMENT,
  PAGE_MESSAGE_NOTICE,
  PAGE_MESSAGE_SYNC,
  PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE,
  PageSession,
  PageSessionProgramGuardError,
  pageFragmentMarkdown,
  setPageFragmentMarkdown,
} from "../src/page-session.ts";
import { PageBlockShardStore, concatByteChunks, splitBytesIntoChunks } from "../src/page-block-shards.ts";

const INITIAL_BLOCKS = [
  {
    blockId: "blk-title",
    position: "V",
    localSequence: 1,
    headingSlug: "project",
    entityVersion: 1,
    blockKind: "heading",
    contentHash: "h-title",
    body: "# Project",
  },
  {
    blockId: "blk-status-h",
    position: "W",
    localSequence: 2,
    headingSlug: "status",
    entityVersion: 1,
    blockKind: "heading",
    contentHash: "h-status-h",
    body: "## Status",
  },
  {
    blockId: "blk-status-p",
    position: "X",
    localSequence: 3,
    headingSlug: null,
    entityVersion: 1,
    blockKind: "prose",
    contentHash: "h-status-p",
    body: "In progress",
  },
  {
    blockId: "blk-notes-h",
    position: "Y",
    localSequence: 4,
    headingSlug: "notes",
    entityVersion: 1,
    blockKind: "heading",
    contentHash: "h-notes-h",
    body: "## Notes",
  },
  {
    blockId: "blk-notes-p",
    position: "Z",
    localSequence: 5,
    headingSlug: null,
    entityVersion: 1,
    blockKind: "prose",
    contentHash: "h-notes-p",
    body: "Initial notes",
  },
];

const INITIAL_BODY = canonicalPageMarkdown(reassemblePageMarkdownFromBlocks(INITIAL_BLOCKS));
const human = (id) => ({ kind: "user", id, label: id });

const cleanups = [];
test.afterEach(() => {
  while (cleanups.length) cleanups.pop()();
});

function createShardedHarness({
  blocks = INITIAL_BLOCKS,
  storageMode = "blocks",
  shardsEnabled = true,
  monolithicUpdateLimitBytes,
  enableDocChunks = false,
  runningPrograms,
  beforePersist,
} = {}) {
  let currentStorageMode = storageMode;
  let currentBlocks = blocks.map((b) => ({ ...b }));
  let headRevision = 1;
  let currentBody = canonicalPageMarkdown(reassemblePageMarkdownFromBlocks(currentBlocks));
  let flagOn = shardsEnabled;

  // Simulated DO storage: "state" + "block:<id>" + "docChunk:<idx>" + "baseBodyChunk:<idx>"
  let storedState = null;
  const storedShards = new Map();
  const storedDocChunks = new Map();
  const storedBaseBodyChunks = new Map();
  const persistEvents = [];
  const clients = new Map();
  const closedConnections = [];

  function makePorts() {
    return {
      loadHead: async () => ({
        revision: headRevision,
        body: currentBody,
        agentSuggestOnly: false,
        storageMode: currentStorageMode,
        ...(currentStorageMode === "blocks" ? { blocks: currentBlocks.map((b) => ({ ...b })) } : {}),
      }),
      loadRevision: async () => currentBody,
      commit: async (_principal, input) => {
        headRevision += 1;
        currentBody = canonicalPageMarkdown(input.body);
        currentStorageMode = "blocks";
        const split = splitPageMarkdownToBlocks(currentBody);
        const byBody = new Map(currentBlocks.map((b) => [b.body, b]));
        const nextBlocks = split.map((block, index) => {
          const prev = currentBlocks[index];
          const sameBody = byBody.get(block.body);
          if (sameBody) {
            return { ...sameBody, position: String.fromCharCode(86 + index), headingSlug: block.headingSlug };
          }
          if (prev && prev.headingSlug === block.headingSlug && split.length === currentBlocks.length) {
            return {
              ...prev,
              entityVersion: prev.entityVersion + 1,
              contentHash: `h-v${prev.entityVersion + 1}-${index}`,
              body: block.body,
            };
          }
          return {
            blockId: `blk-committed-${headRevision}-${index}`,
            position: String.fromCharCode(86 + index),
            localSequence: 100 + index,
            headingSlug: block.headingSlug,
            entityVersion: 1,
            blockKind: block.nodeType === "heading" ? "heading" : block.nornKind ? "program" : "prose",
            contentHash: `h-new-${headRevision}-${index}`,
            body: block.body,
          };
        });
        currentBlocks = nextBlocks;
        return {
          revision: headRevision,
          kind: "edit",
          headRevision,
          agentSuggestOnly: false,
          storageMode: "blocks",
          activeBlocks: currentBlocks.map((b) => ({ ...b })),
        };
      },
      blockShardsEnabled: () => flagOn,
      ...(monolithicUpdateLimitBytes !== undefined ? { monolithicUpdateLimitBytes } : {}),
      loadShards: async (blockIds) => {
        const out = new Map();
        for (const id of blockIds) {
          const rec = storedShards.get(id);
          if (rec) out.set(id, rec);
        }
        return out;
      },
      ...(enableDocChunks
        ? {
            loadDocChunks: async (count) => {
              const out = [];
              for (let i = 0; i < count; i++) {
                const chunk = storedDocChunks.get(i);
                if (!chunk) return null;
                out.push(chunk);
              }
              return out;
            },
            loadBaseBodyChunks: async (count) => {
              const out = [];
              for (let i = 0; i < count; i++) {
                const chunk = storedBaseBodyChunks.get(i);
                if (!chunk) return null;
                out.push(chunk);
              }
              return out;
            },
          }
        : {}),
      persist: async (state, shardDelta, docChunks, baseBodyChunks) => {
        if (beforePersist) await beforePersist(state, shardDelta);
        if (docChunks && docChunks.length > 0) {
          storedDocChunks.clear();
          docChunks.forEach((chunk, index) => storedDocChunks.set(index, chunk));
        } else if (enableDocChunks) {
          storedDocChunks.clear();
        }
        if (baseBodyChunks && baseBodyChunks.length > 0) {
          storedBaseBodyChunks.clear();
          baseBodyChunks.forEach((chunk, index) => storedBaseBodyChunks.set(index, chunk));
        } else if (enableDocChunks) {
          storedBaseBodyChunks.clear();
        }
        storedState = state;
        if (shardDelta) {
          for (const dirty of shardDelta.dirtyShards) {
            storedShards.set(dirty.blockId, dirty);
          }
          for (const removedId of shardDelta.removedBlockIds) {
            storedShards.delete(removedId);
          }
        }
        persistEvents.push({
          shardMode: state.shardMode ?? null,
          updateBytes: state.update.byteLength,
          docChunkCount: state.docChunkCount ?? 0,
          dirtyIds: shardDelta ? shardDelta.dirtyShards.map((s) => s.blockId) : [],
          removedIds: shardDelta ? [...shardDelta.removedBlockIds] : [],
          order: shardDelta ? [...shardDelta.manifest.order] : [],
        });
      },
      send: (id, data) => clients.get(id)?.deliver(data),
      broadcast: (data, except) => {
        for (const [id, client] of clients) if (id !== except) client.deliver(data);
      },
      closeConnection: (id, code, reason) => {
        closedConnections.push({ id, code, reason });
      },
      ...(runningPrograms ? { runningPrograms } : {}),
    };
  }

  function newSession() {
    const session = new PageSession(makePorts());
    cleanups.push(() => session.destroy());
    return session;
  }

  function encodeYjsFrame(writeBody) {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, PAGE_MESSAGE_SYNC);
    writeBody(encoder);
    return encoding.toUint8Array(encoder);
  }

  function connectClient(session, id, principal, { doc = new Y.Doc(), resumed = false, sendSyncStep1 = true } = {}) {
    cleanups.push(() => doc.destroy());
    const fragment = doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
    const notices = [];
    const deliver = (bytes) => {
      const dec = decoding.createDecoder(bytes);
      const kind = decoding.readVarUint(dec);
      if (kind === PAGE_MESSAGE_NOTICE) {
        notices.push(JSON.parse(decoding.readVarString(dec)));
        return;
      }
      if (kind !== PAGE_MESSAGE_SYNC) return;
      const response = encodeYjsFrame((enc) => syncProtocol.readSyncMessage(dec, enc, doc, "server"));
      if (response.byteLength > 1) session.receive(id, response);
    };
    doc.on("update", (delta, origin) => {
      if (origin !== "server") {
        session.receive(id, encodeYjsFrame((enc) => syncProtocol.writeUpdate(enc, delta)));
      }
    });
    const peer = {
      doc,
      notices,
      markdown: () => pageFragmentMarkdown(fragment),
      replaceMarkdown: (next) => setPageFragmentMarkdown(fragment, next, "client"),
      deliver,
    };
    clients.set(id, peer);
    session.connect({ id, principal, canEdit: true }, { resumed });
    if (sendSyncStep1) {
      session.receive(id, encodeYjsFrame((enc) => syncProtocol.writeSyncStep1(enc, doc)));
    }
    return peer;
  }

  async function openEditor(userId = "alice") {
    const session = newSession();
    await session.ensureLoaded(human(userId));
    const client = connectClient(session, `c-${userId}`, human(userId));
    return { session, client };
  }

  return {
    newSession,
    connectClient,
    encodeYjsFrame,
    openEditor,
    getStoredState: () => storedState,
    storedShards,
    storedDocChunks,
    storedBaseBodyChunks,
    closedConnections,
    persistEvents,
    setFlagOn: (value) => { flagOn = value; },
    getCurrentBlocks: () => currentBlocks,
  };
}

test("per-block Y.Doc sharding persists only the dirty block shard when one paragraph is edited", async () => {
  const h = createShardedHarness();
  const session = h.newSession();
  await session.ensureLoaded(human("alice"));

  assert.equal(session.blockShardMode, true);
  assert.deepEqual(session.blockShardOrder, INITIAL_BLOCKS.map((b) => b.blockId));
  assert.equal(h.storedShards.size, 5);
  assert.equal(h.persistEvents.at(-1).dirtyIds.length, 5);

  const alice = h.connectClient(session, "c-alice", human("alice"));
  assert.equal(alice.markdown(), INITIAL_BODY);

  h.persistEvents.length = 0;
  alice.replaceMarkdown(INITIAL_BODY.replace("In progress", "Shipped to beta"));

  assert.equal(h.persistEvents.length, 1);
  assert.deepEqual(
    h.persistEvents[0].dirtyIds,
    ["blk-status-p"],
    "only the single edited block shard must be encoded and persisted",
  );
  assert.deepEqual(h.persistEvents[0].removedIds, []);
  assert.equal(session.getBlockShardBody("blk-status-p"), "Shipped to beta");
  assert.equal(session.getBlockShardBody("blk-notes-p"), "Initial notes");
});

test("splitting and merging blocks updates pending shards cleanly and reconciles committed blockIds", async () => {
  const h = createShardedHarness();
  const { session, client: alice } = await h.openEditor("alice");

  // Split: insert a new paragraph under Notes.
  h.persistEvents.length = 0;
  alice.replaceMarkdown(`${INITIAL_BODY}\nSecond paragraph under notes.\n`);
  const splitOrder = [...session.blockShardOrder];
  assert.equal(splitOrder.length, 6);
  const pendingId = splitOrder[5];
  assert.ok(pendingId.startsWith("pending:"), `expected pending shard id, got ${pendingId}`);
  assert.deepEqual(h.persistEvents.at(-1).dirtyIds, [pendingId]);

  // Commit promotes pending shard to authoritative PostgreSQL blockId and deletes pending key.
  await session.commit();
  assert.equal(h.storedShards.has(pendingId), false, "pending shard key must be deleted after commit");
  assert.equal(session.blockShardOrder.length, 6);
  assert.ok(!session.blockShardOrder.some((id) => id.startsWith("pending:")));
  const committedSixthId = session.blockShardOrder[5];
  assert.equal(h.storedShards.has(committedSixthId), true);

  // Merge/remove: delete the newly added paragraph -> removed shard key is deleted from DO storage.
  h.persistEvents.length = 0;
  alice.replaceMarkdown(INITIAL_BODY);
  assert.equal(session.blockShardOrder.length, 5);
  assert.deepEqual(h.persistEvents.at(-1).removedIds, [committedSixthId]);
  assert.equal(h.storedShards.has(committedSixthId), false);
});

test("oversized page drops monolithic update from state and rehydrates losslessly from block shards", async () => {
  const h = createShardedHarness({ monolithicUpdateLimitBytes: 1 });
  const { session: session1, client: alice } = await h.openEditor("alice");

  const edited = INITIAL_BODY.replace("Initial notes", "Persisted only in block shard");
  alice.replaceMarkdown(edited);
  const stateBeforeSleep = h.getStoredState();
  assert.equal(stateBeforeSleep.shardMode, "blocks");
  assert.equal(stateBeforeSleep.update.byteLength, 0, "oversized monolithic update must be omitted from state");
  assert.equal(h.storedShards.size, 5);

  // Simulate DO hibernation + cold restart from DO storage only.
  session1.destroy();
  const session2 = h.newSession();
  await session2.ensureLoaded(human("alice"), stateBeforeSleep);
  assert.equal(session2.blockShardMode, true);
  assert.equal(session2.markdown(), edited);
  assert.equal(session2.getBlockShardBody("blk-notes-p"), "Persisted only in block shard");

  // Pending edit survived hibernation and commits cleanly.
  const committed = await session2.commit();
  assert.equal(committed.revision, 2);
});

test("turning sharding flag OFF rolls back smoothly to monolithic state and cleans block:* keys with zero data loss", async () => {
  const h = createShardedHarness({ monolithicUpdateLimitBytes: 1 });
  const { session: session1, client: alice } = await h.openEditor("alice");

  const edited = INITIAL_BODY.replace("In progress", "Survives rollback");
  alice.replaceMarkdown(edited);
  const shardedState = h.getStoredState();
  assert.equal(shardedState.update.byteLength, 0);
  assert.equal(h.storedShards.size, 5);

  // Operator flips PAGE_SESSION_BLOCK_SHARDS_ENABLED="false" -> next wake rolls back cleanly.
  session1.destroy();
  h.setFlagOn(false);
  const session2 = h.newSession();
  await session2.ensureLoaded(human("alice"), shardedState);

  assert.equal(session2.blockShardMode, false);
  assert.equal(session2.markdown(), edited);
  assert.equal(h.storedShards.size, 0, "rollback must delete leftover block:* keys");
  assert.equal(h.getStoredState().shardMode, undefined);
  assert.ok(h.getStoredState().update.byteLength > 0);
});

test("legacy pages stay monolithic while flag is ON and upgrade smoothly to shards on first blocks commit", async () => {
  const h = createShardedHarness({ storageMode: "legacy", shardsEnabled: true });
  const { session, client: alice } = await h.openEditor("alice");
  assert.equal(session.blockShardMode, false);
  assert.equal(h.storedShards.size, 0);

  alice.replaceMarkdown(INITIAL_BODY.replace("In progress", "Upgraded to blocks"));
  await session.commit();

  assert.equal(session.blockShardMode, true);
  assert.equal(h.storedShards.size, 5);
  assert.equal(session.getBlockShardBody("blk-status-p"), "Upgraded to blocks");
});

test("concurrent human typing in Block A and external single-block edit in Block B never collide, and same-block conflict preserves both", async () => {
  const h = createShardedHarness();
  const { session, client: alice } = await h.openEditor("alice");

  // Human edits Block A ("blk-status-p") without committing yet.
  alice.replaceMarkdown(INITIAL_BODY.replace("In progress", "Human editing status"));
  assert.equal(session.hasPendingEdits, true);

  // Meanwhile, Agent edits Block B ("blk-notes-p") via Phase 4 `xmatrix block edit`.
  h.persistEvents.length = 0;
  const outcome = await session.applyExternalBlockEdit({
    blockId: "blk-notes-p",
    entityVersion: 2,
    contentHash: "h-notes-v2",
    body: "Agent updated notes from channel",
    authorLabel: "antigravity:6",
  });
  assert.equal(outcome.applied, true);
  assert.equal(outcome.hadConflict, false);
  assert.deepEqual(h.persistEvents.at(-1).dirtyIds, ["blk-notes-p"]);
  assert.equal(alice.markdown().includes("Human editing status"), true, "human edit in Block A must stay intact");
  assert.equal(alice.markdown().includes("Agent updated notes from channel"), true, "browser must receive Block B update");
  assert.equal(session.hasPendingEdits, true, "Block A human edit remains pending for commit");

  // Stale version is ignored.
  const stale = await session.applyExternalBlockEdit({
    blockId: "blk-notes-p",
    entityVersion: 2,
    contentHash: "h-notes-v2",
    body: "Stale overwrite",
    authorLabel: "antigravity:6",
  });
  assert.equal(stale.applied, false);
  assert.equal(stale.reason, "stale_version");

  // Same-block overlap: external edit targets Block A ("blk-status-p") while human has uncommitted edits there.
  // Converges cleanly without conflict markers while preserving the active human's live typing.
  const conflict = await session.applyExternalBlockEdit({
    blockId: "blk-status-p",
    entityVersion: 2,
    contentHash: "h-status-v2",
    body: "External status rewrite",
    authorLabel: "antigravity:6",
  });
  assert.equal(conflict.applied, true);
  assert.equal(conflict.hadConflict, false);
  assert.ok(alice.markdown().includes("Human editing status"));
  assert.equal(alice.markdown().includes("Concurrent edit"), false);
});

test("running Norn program guard stays enforced identically under per-block Y.Doc sharding", async () => {
  const nornBody = "# Ops\n\n```norn run watch\nevery 1h:\n  say \"ok\"\n```\n";
  const blocks = splitPageMarkdownToBlocks(nornBody).map((b, i) => ({
    blockId: `blk-norn-${i}`,
    position: String.fromCharCode(86 + i),
    localSequence: i + 1,
    headingSlug: b.headingSlug,
    entityVersion: 1,
    blockKind: b.nodeType === "heading" ? "heading" : b.nornKind ? "program" : "prose",
    contentHash: `hn-${i}`,
    body: b.body,
  }));
  const h = createShardedHarness({
    blocks,
    runningPrograms: async () => [{ name: "watch" }],
  });
  const session = h.newSession();
  await session.ensureLoaded(human("alice"));
  assert.equal(session.blockShardMode, true);

  await assert.rejects(
    () => session.submitEdit(human("alice"), {
      baseRevision: 1,
      body: "# Ops\n\nProgram removed accidentally.\n",
      conversationIds: [],
    }),
    PageSessionProgramGuardError,
  );
  // Original norn shard remains untouched.
  assert.ok(session.getBlockShardBody("blk-norn-1").includes("norn run watch"));
});

test("PageBlockShardStore restores cleanly and rejects incomplete persisted shard maps", () => {
  const store = new PageBlockShardStore();
  store.seedFromBlocks(INITIAL_BLOCKS);
  const delta = store.takePersistDelta();
  assert.equal(delta.dirtyShards.length, 5);
  assert.equal(store.takePersistDelta().dirtyShards.length, 0, "second persist with no edits writes 0 shards");

  const fullMap = new Map(delta.dirtyShards.map((s) => [s.blockId, s]));
  const restored = new PageBlockShardStore();
  assert.equal(restored.restoreFromPersisted(delta.manifest, fullMap), true);
  assert.equal(restored.reassembleMarkdown(), INITIAL_BODY);

  // Missing one shard fails closed so PageSession falls back to PostgreSQL.
  fullMap.delete("blk-notes-p");
  const partial = new PageBlockShardStore();
  assert.equal(partial.restoreFromPersisted(delta.manifest, fullMap), false);

  store.destroy();
  restored.destroy();
  partial.destroy();
});

test("chunked Y.Doc persistence preserves CRDT lineage across hibernation so resumed and reconnecting tabs never duplicate", async () => {
  const h = createShardedHarness({ monolithicUpdateLimitBytes: 1, enableDocChunks: true });
  const { session: session1, client: alice } = await h.openEditor("alice");

  const agentBody = INITIAL_BODY.replace("In progress", "Agent audit complete");
  await session1.submitEdit(
    { kind: "agent", id: "agent-1", label: "agent:1", ownerUserId: "alice" },
    { baseRevision: 1, body: agentBody, conversationIds: ["conv-1"] },
  );

  const stateBeforeSleep = h.getStoredState();
  assert.equal(stateBeforeSleep.shardMode, "blocks");
  assert.equal(stateBeforeSleep.update.byteLength, 0, "oversized monolithic update stays out of state");
  assert.ok(stateBeforeSleep.docChunkCount >= 1, "oversized Y.Doc must be persisted in chunks");
  assert.equal(h.storedDocChunks.size, stateBeforeSleep.docChunkCount);

  // Clone Alice's pre-hibernation Y.Doc as a surviving tab, and make an offline edit on a second copy.
  const resumedDoc = new Y.Doc();
  Y.applyUpdate(resumedDoc, Y.encodeStateAsUpdate(alice.doc));
  const reconnectingDoc = new Y.Doc();
  Y.applyUpdate(reconnectingDoc, Y.encodeStateAsUpdate(alice.doc));
  setPageFragmentMarkdown(
    reconnectingDoc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT),
    agentBody.replace("Initial notes", "Alice offline note"),
    "offline",
  );

  // Simulate DO hibernation and wake from chunked storage.
  session1.destroy();
  const session2 = h.newSession();
  await session2.ensureLoaded(human("alice"), stateBeforeSleep);
  assert.equal(session2.rebuiltFromMarkdown, false, "chunked restore keeps original CRDT lineage");
  assert.equal(session2.docEpoch, session1.docEpoch);

  // Surviving hibernated socket resumes without triggering any reset or duplication.
  const resumedPeer = h.connectClient(session2, "c-alice-resumed", human("alice"), {
    doc: resumedDoc,
    resumed: true,
    sendSyncStep1: false,
  });
  assert.equal(h.closedConnections.length, 0);
  assert.equal(session2.markdown(), agentBody);
  assert.equal(resumedPeer.markdown(), agentBody);

  // Reconnecting tab with an offline edit merges cleanly with zero full-page duplication.
  const reconnectedPeer = h.connectClient(session2, "c-alice-reconnect", human("alice"), {
    doc: reconnectingDoc,
    resumed: false,
    sendSyncStep1: true,
  });
  assert.equal(h.closedConnections.length, 0);
  const expectedMerged = agentBody.replace("Initial notes", "Alice offline note");
  assert.equal(session2.markdown(), expectedMerged);
  assert.equal(reconnectedPeer.markdown(), expectedMerged);
  assert.equal(session2.markdown().split("# Project").length - 1, 1, "page heading must appear exactly once");
});

test("legacy state with empty update rebuilds once with new epoch and fails closed against foreign-lineage replicas", async () => {
  const h = createShardedHarness({ monolithicUpdateLimitBytes: 1, enableDocChunks: true });
  const { session: session1, client: alice } = await h.openEditor("alice");

  const staleDoc = new Y.Doc();
  cleanups.push(() => staleDoc.destroy());
  Y.applyUpdate(staleDoc, Y.encodeStateAsUpdate(alice.doc));

  // Simulate a pre-fix persisted state that dropped update and has no docChunkCount.
  const legacyState = {
    ...h.getStoredState(),
    update: new Uint8Array(0),
    docChunkCount: undefined,
    docEpoch: undefined,
  };
  h.storedDocChunks.clear();

  session1.destroy();
  const session2 = h.newSession();
  await session2.ensureLoaded(human("alice"), legacyState);

  assert.equal(session2.rebuiltFromMarkdown, true, "markdown fallback must flag lineage rebuild");
  assert.ok(session2.docEpoch.length > 0);
  assert.notEqual(session2.docEpoch, session1.docEpoch);
  assert.ok(h.getStoredState().docChunkCount >= 1, "rebuilt doc is immediately persisted in chunks");

  // 1) A surviving hibernated socket is closed with 4009 instead of receiving SyncStep1.
  const hibernatedPeer = h.connectClient(session2, "c-hibernated", human("alice"), {
    doc: new Y.Doc(),
    resumed: true,
    sendSyncStep1: false,
  });
  assert.ok(hibernatedPeer.notices.some((n) => n.type === "session-reset"));
  assert.ok(
    h.closedConnections.some(
      (c) => c.id === "c-hibernated" && c.code === PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE,
    ),
  );
  assert.equal(session2.markdown(), INITIAL_BODY);

  // 2) An old unrefreshed tab reconnecting with its stale Y.Doc via SyncStep1 is rejected before SyncStep2.
  const staleReconnect = h.connectClient(session2, "c-stale-s1", human("alice"), {
    doc: staleDoc,
    resumed: false,
    sendSyncStep1: true,
  });
  assert.ok(staleReconnect.notices.some((n) => n.type === "session-reset"));
  assert.ok(
    h.closedConnections.some(
      (c) => c.id === "c-stale-s1" && c.code === PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE,
    ),
  );
  assert.equal(session2.markdown(), INITIAL_BODY);
  assert.equal(session2.markdown().split("# Project").length - 1, 1);

  // 3) An old tab sending a raw foreign SyncStep2 before SyncStep1 is also blocked before Y.applyUpdate.
  const staleDirectNotices = [];
  const directPeer = {
    doc: staleDoc,
    notices: staleDirectNotices,
    deliver: (bytes) => {
      const dec = decoding.createDecoder(bytes);
      if (decoding.readVarUint(dec) === PAGE_MESSAGE_NOTICE) {
        staleDirectNotices.push(JSON.parse(decoding.readVarString(dec)));
      }
    },
  };
  h.connectClient(session2, "c-stale-s2", human("alice"), {
    doc: new Y.Doc(),
    resumed: false,
    sendSyncStep1: false,
  });
  // Send a foreign-lineage SyncStep2 carrying the entire staleDoc.
  const foreignStep2 = h.encodeYjsFrame((enc) => {
    syncProtocol.writeSyncStep2(enc, staleDoc);
  });
  session2.receive("c-stale-s2", foreignStep2);
  assert.ok(
    h.closedConnections.some(
      (c) => c.id === "c-stale-s2" && c.code === PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE,
    ),
  );
  assert.equal(session2.markdown(), INITIAL_BODY, "foreign SyncStep2 must never duplicate page text");
  assert.equal(directPeer.notices.length, 0);

  // 4) A freshly mounted client syncs cleanly with the new epoch and zero duplication.
  const freshPeer = h.connectClient(session2, "c-fresh", human("alice"));
  assert.equal(freshPeer.markdown(), INITIAL_BODY);
  assert.ok(freshPeer.notices.some((n) => n.type === "session" && n.docEpoch === session2.docEpoch));
});

test("splitBytesIntoChunks and concatByteChunks round-trip exact payloads across chunk boundaries", () => {
  const payload = new Uint8Array(150_000);
  for (let i = 0; i < payload.length; i++) payload[i] = (i * 31) & 0xff;
  const chunks = splitBytesIntoChunks(payload, 64 * 1024);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].byteLength, 64 * 1024);
  assert.equal(chunks[1].byteLength, 64 * 1024);
  assert.equal(chunks[2].byteLength, 150_000 - 128 * 1024);
  assert.deepEqual(concatByteChunks(chunks), payload);
});

test("same-lineage client on an initially empty page still syncs offline edits cleanly after server receives content", async () => {
  const emptyBlocks = [
    {
      blockId: "blk-empty",
      position: "V",
      localSequence: 1,
      headingSlug: null,
      entityVersion: 1,
      blockKind: "prose",
      contentHash: "h-empty",
      body: "",
    },
  ];
  const h = createShardedHarness({ blocks: emptyBlocks, storageMode: "legacy", shardsEnabled: false });
  const { session, client: alice } = await h.openEditor("alice");

  // Alice snapshots her synced Y.Doc (which already carries the server's docEpoch metadata) and goes offline.
  const offlineDoc = new Y.Doc();
  Y.applyUpdate(offlineDoc, Y.encodeStateAsUpdate(alice.doc));
  session.disconnect("c-alice");

  // Meanwhile an Agent writes content into the formerly empty page.
  await session.submitEdit(
    { kind: "agent", id: "agent-1", label: "agent:1", ownerUserId: "alice" },
    { baseRevision: 1, body: "Server content\n", conversationIds: ["conv-1"] },
  );

  // Alice writes offline and reconnects; her state vector shares server's metadata clientID, so she is accepted.
  setPageFragmentMarkdown(offlineDoc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT), "Alice offline line\n", "offline");
  const reconnected = h.connectClient(session, "c-alice-2", human("alice"), { doc: offlineDoc });
  assert.equal(h.closedConnections.length, 0, "same-lineage empty-page client must not be false-positive rejected");
  assert.ok(reconnected.markdown().includes("Server content"));
  assert.ok(reconnected.markdown().includes("Alice offline line"));
});

test("chunked base.body persistence keeps DO state small and restores base across hibernation", async () => {
  const h = createShardedHarness({ monolithicUpdateLimitBytes: 16, enableDocChunks: true });
  const { session: session1 } = await h.openEditor("alice");

  const stored = h.getStoredState();
  assert.equal(stored.base.body, "", "oversized base.body must be stored in baseBodyChunk:* instead of inline state");
  assert.ok(stored.baseBodyChunkCount >= 1);
  assert.equal(h.storedBaseBodyChunks.size, stored.baseBodyChunkCount);

  session1.destroy();
  const session2 = h.newSession();
  await session2.ensureLoaded(human("alice"), stored);
  assert.equal(session2.markdown(), INITIAL_BODY);
  assert.equal(session2.hasPendingEdits, false);
});

test("pre-#2920 duplicated live Y.Doc in DO storage self-heals on load and never corrupts subsequent submitEdit", async () => {
  const longLines = Array.from(
    { length: 40 },
    (_, i) => `- Entry ${i + 1}: NomadCafe release verification note for city ${i + 1} with Wi-Fi and outlets.`,
  );
  const baseBody = `# NomadCafe\n\n## Status\n\n${longLines.join("\n")}\n\n## Decisions\n\n- Keep pages unbounded.\n`;
  const longBlocks = splitPageMarkdownToBlocks(baseBody).map((block, index) => ({
    blockId: `blk-${index}`,
    position: String.fromCharCode(65 + Math.floor(index / 26)) + String.fromCharCode(65 + (index % 26)),
    localSequence: index + 1,
    headingSlug: block.headingSlug,
    entityVersion: 1,
    blockKind: block.nodeType === "heading" ? "heading" : "prose",
    contentHash: `h-${index}`,
    body: block.body,
  }));
  const h = createShardedHarness({ blocks: longBlocks, storageMode: "legacy", shardsEnabled: false, enableDocChunks: true });

  // Build a corrupted persisted Y.Doc containing two copies of the whole page plus a stale pending editor.
  const corruptedDoc = new Y.Doc();
  cleanups.push(() => corruptedDoc.destroy());
  setPageFragmentMarkdown(
    corruptedDoc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT),
    `${baseBody}\n${baseBody}`,
    "corrupt",
  );
  const corruptedState = {
    base: { revision: 1, body: baseBody, agentSuggestOnly: false, storageMode: "legacy" },
    update: Y.encodeStateAsUpdate(corruptedDoc),
    editors: [{ principal: human("alice"), seq: 1 }],
    editSeq: 1,
  };

  const session = h.newSession();
  await session.ensureLoaded(human("alice"), corruptedState);
  assert.equal(session.rebuiltFromMarkdown, true, "healing a duplicated live doc must flag lineage rebuild");
  assert.equal(session.hasPendingEdits, false, "healed session must clear stale corrupted pending edits");
  assert.equal(session.markdown(), canonicalPageMarkdown(baseBody));

  // Subsequent section/whole edit commits cleanly without duplicating the page.
  const updatedBody = baseBody.replace("- Keep pages unbounded.", "- Keep pages unbounded.\n- Auto-heal pre-#2920 doubled sessions.");
  await session.submitEdit(
    { kind: "agent", id: "agent-1", label: "antigravity:1", ownerUserId: "alice" },
    { baseRevision: 1, body: updatedBody, conversationIds: ["conv-1"] },
  );
  assert.equal(session.markdown().split("# NomadCafe").length - 1, 1, "heading must appear once after edit");
  assert.ok(session.markdown().includes("Auto-heal pre-#2920 doubled sessions."));
});

test("peekPersistDelta retains dirty shards on storage failure and applyExternalBlockEdit fails closed when shards drift", async () => {
  let remainingFailures = 0;
  const h = createShardedHarness({
    beforePersist: async () => {
      if (remainingFailures > 0) {
        remainingFailures--;
        throw new Error("simulated shard storage write error");
      }
    },
  });
  const { session, client: alice } = await h.openEditor("alice");

  // Inject two consecutive storage failures so both doc.on("update") and flushPersist() retry fail:
  // flushPersist() must reject (never return silently while unpersisted) and dirty shard must NOT be acked.
  h.persistEvents.length = 0;
  remainingFailures = 2;
  alice.replaceMarkdown(INITIAL_BODY.replace("In progress", "Dirty shard edit"));
  await assert.rejects(() => session.flushPersist(), /simulated shard storage write error/u);
  assert.equal(h.persistEvents.length, 0, "failed writes must not record persisted shard event");

  // Once storage recovers, flushPersist() (even without another edit!) must flush the retained dirty shard!
  await session.flushPersist();
  assert.equal(h.persistEvents.length, 1);
  assert.ok(
    h.persistEvents[0].dirtyIds.includes("blk-status-p"),
    "dirty shard from failed write must be retained and flushed on retry",
  );

  // Simulate live markdown that cannot round-trip cleanly into existing shards -> fail closed.
  const origSync = session.blockShards.syncFromWholeMarkdown.bind(session.blockShards);
  session.blockShards.syncFromWholeMarkdown = () => null;
  alice.replaceMarkdown(INITIAL_BODY.replace("Initial notes", "Unsynced human edit"));
  await session.flushPersist();

  const outcome = await session.applyExternalBlockEdit({
    blockId: "blk-status-p",
    entityVersion: 2,
    contentHash: "h-status-v2",
    body: "External edit that must fail closed",
    authorLabel: "antigravity:2",
  });
  assert.equal(outcome.applied, false);
  assert.equal(outcome.reason, "shards_out_of_sync");
  assert.ok(session.markdown().includes("Unsynced human edit"), "fail-closed external edit must preserve live human text");
  session.blockShards.syncFromWholeMarkdown = origSync;
});

test("PageSession enforces combined base.body + update inline budget and stamps atomic chunk generations", async () => {
  // Set limit so base.body (~100B) and update (~180B) are each under limit individually,
  // while their sum exceeds limit and MUST be chunked to stay under Cloudflare DO's 128 KiB ceiling.
  const h = createShardedHarness({
    monolithicUpdateLimitBytes: 220,
    enableDocChunks: true,
    storageMode: "legacy",
    shardsEnabled: false,
  });
  const { session } = await h.openEditor("alice");
  const stored = h.getStoredState();
  const inlineBaseBytes = new TextEncoder().encode(stored.base.body).byteLength;
  assert.ok(
    inlineBaseBytes + stored.update.byteLength <= 220,
    `combined inline state (${inlineBaseBytes} + ${stored.update.byteLength}) must stay <= limit`,
  );
  assert.ok(
    (stored.docChunkCount ?? 0) >= 1 || (stored.baseBodyChunkCount ?? 0) >= 1,
    "at least one component must be offloaded to chunks when combined bytes exceed limit",
  );
  if (stored.docChunkCount) {
    assert.ok(typeof stored.docChunkGen === "string" && stored.docChunkGen.length > 0, "docChunkGen must be stamped");
  }
  if (stored.baseBodyChunkCount) {
    assert.ok(typeof stored.baseBodyChunkGen === "string" && stored.baseBodyChunkGen.length > 0, "baseBodyChunkGen must be stamped");
  }
});
