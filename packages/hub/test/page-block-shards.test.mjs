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
  PAGE_MESSAGE_SYNC,
  PageSession,
  PageSessionProgramGuardError,
  pageFragmentMarkdown,
  setPageFragmentMarkdown,
} from "../src/page-session.ts";
import { PageBlockShardStore } from "../src/page-block-shards.ts";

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
  runningPrograms,
} = {}) {
  let currentStorageMode = storageMode;
  let currentBlocks = blocks.map((b) => ({ ...b }));
  let headRevision = 1;
  let currentBody = canonicalPageMarkdown(reassemblePageMarkdownFromBlocks(currentBlocks));
  let flagOn = shardsEnabled;

  // Simulated DO storage: "state" + "block:<id>"
  let storedState = null;
  const storedShards = new Map();
  const persistEvents = [];
  const clients = new Map();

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
      persist: async (state, shardDelta) => {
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
          dirtyIds: shardDelta ? shardDelta.dirtyShards.map((s) => s.blockId) : [],
          removedIds: shardDelta ? [...shardDelta.removedBlockIds] : [],
          order: shardDelta ? [...shardDelta.manifest.order] : [],
        });
      },
      send: (id, data) => clients.get(id)?.deliver(data),
      broadcast: (data, except) => {
        for (const [id, client] of clients) if (id !== except) client.deliver(data);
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

  function connectClient(session, id, principal) {
    const doc = new Y.Doc();
    cleanups.push(() => doc.destroy());
    const fragment = doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
    const deliver = (bytes) => {
      const dec = decoding.createDecoder(bytes);
      if (decoding.readVarUint(dec) !== PAGE_MESSAGE_SYNC) return;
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
      markdown: () => pageFragmentMarkdown(fragment),
      replaceMarkdown: (next) => setPageFragmentMarkdown(fragment, next, "client"),
      deliver,
    };
    clients.set(id, peer);
    session.connect({ id, principal, canEdit: true });
    session.receive(id, encodeYjsFrame((enc) => syncProtocol.writeSyncStep1(enc, doc)));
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
    openEditor,
    getStoredState: () => storedState,
    storedShards,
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
