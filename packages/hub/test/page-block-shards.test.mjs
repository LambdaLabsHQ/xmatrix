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
import { forAll } from "./support/property.mjs";

const INITIAL_BLOCKS = [
  { blockId: "blk-title", position: "V", localSequence: 1, headingSlug: "project", entityVersion: 1, blockKind: "heading", contentHash: "h-title", body: "# Project" },
  { blockId: "blk-status-h", position: "W", localSequence: 2, headingSlug: "status", entityVersion: 1, blockKind: "heading", contentHash: "h-status-h", body: "## Status" },
  { blockId: "blk-status-p", position: "X", localSequence: 3, headingSlug: null, entityVersion: 1, blockKind: "prose", contentHash: "h-status-p", body: "In progress" },
  { blockId: "blk-notes-h", position: "Y", localSequence: 4, headingSlug: "notes", entityVersion: 1, blockKind: "heading", contentHash: "h-notes-h", body: "## Notes" },
  { blockId: "blk-notes-p", position: "Z", localSequence: 5, headingSlug: null, entityVersion: 1, blockKind: "prose", contentHash: "h-notes-p", body: "Initial notes" },
];
const INITIAL_BODY = canonicalPageMarkdown(reassemblePageMarkdownFromBlocks(INITIAL_BLOCKS));
const human = (id) => ({ kind: "user", id, label: id });
const cleanups = [];
test.afterEach(() => { while (cleanups.length) cleanups.pop()(); });

function createShardedHarness({
  blocks = INITIAL_BLOCKS, storageMode = "blocks", shardsEnabled = true,
  monolithicUpdateLimitBytes, enableDocChunks = false, runningPrograms, beforePersist,
} = {}) {
  let currentStorageMode = storageMode;
  let currentBlocks = blocks.map((b) => ({ ...b }));
  let headRevision = 1;
  let currentBody = canonicalPageMarkdown(reassemblePageMarkdownFromBlocks(currentBlocks));
  let flagOn = shardsEnabled;
  let storedState = null;
  const storedShards = new Map();
  const storedDocChunks = new Map();
  const storedBaseBodyChunks = new Map();
  const persistEvents = [];
  const clients = new Map();
  const closedConnections = [];

  const readChunkMap = (map, count) => {
    const out = [];
    for (let i = 0; i < count; i += 1) { const c = map.get(i); if (!c) return null; out.push(c); }
    return out;
  };

  function makePorts() {
    return {
      loadHead: async () => ({
        revision: headRevision, body: currentBody, agentSuggestOnly: false, storageMode: currentStorageMode,
        ...(currentStorageMode === "blocks" ? { blocks: currentBlocks.map((b) => ({ ...b })) } : {}),
      }),
      loadRevision: async () => currentBody,
      commit: async (_principal, input) => {
        headRevision += 1;
        currentBody = canonicalPageMarkdown(input.body);
        currentStorageMode = "blocks";
        const split = splitPageMarkdownToBlocks(currentBody);
        const byBody = new Map(currentBlocks.map((b) => [b.body, b]));
        currentBlocks = split.map((block, i) => {
          const prev = currentBlocks[i];
          const same = byBody.get(block.body);
          if (same) return { ...same, position: String.fromCharCode(86 + i), headingSlug: block.headingSlug };
          if (prev && prev.headingSlug === block.headingSlug && split.length === currentBlocks.length) {
            return { ...prev, entityVersion: prev.entityVersion + 1, contentHash: `h-v${prev.entityVersion + 1}-${i}`, body: block.body };
          }
          return { blockId: `blk-committed-${headRevision}-${i}`, position: String.fromCharCode(86 + i), localSequence: 100 + i, headingSlug: block.headingSlug, entityVersion: 1, blockKind: block.nodeType === "heading" ? "heading" : block.nornKind ? "program" : "prose", contentHash: `h-new-${headRevision}-${i}`, body: block.body };
        });
        return { revision: headRevision, kind: "edit", headRevision, agentSuggestOnly: false, storageMode: "blocks", activeBlocks: currentBlocks.map((b) => ({ ...b })) };
      },
      blockShardsEnabled: () => flagOn,
      ...(monolithicUpdateLimitBytes !== undefined ? { monolithicUpdateLimitBytes } : {}),
      loadShards: async (ids) => new Map(ids.map((id) => [id, storedShards.get(id)]).filter(([, v]) => v)),
      ...(enableDocChunks ? { loadDocChunks: async (c) => readChunkMap(storedDocChunks, c), loadBaseBodyChunks: async (c) => readChunkMap(storedBaseBodyChunks, c) } : {}),
      persist: async (state, shardDelta, docChunks, baseBodyChunks) => {
        if (beforePersist) await beforePersist(state, shardDelta);
        if (docChunks?.length) { storedDocChunks.clear(); docChunks.forEach((c, i) => storedDocChunks.set(i, c)); } else if (enableDocChunks) storedDocChunks.clear();
        if (baseBodyChunks?.length) { storedBaseBodyChunks.clear(); baseBodyChunks.forEach((c, i) => storedBaseBodyChunks.set(i, c)); } else if (enableDocChunks) storedBaseBodyChunks.clear();
        storedState = state;
        if (shardDelta) {
          for (const d of shardDelta.dirtyShards) storedShards.set(d.blockId, d);
          for (const r of shardDelta.removedBlockIds) storedShards.delete(r);
        }
        persistEvents.push({
          shardMode: state.shardMode ?? null, updateBytes: state.update.byteLength, docChunkCount: state.docChunkCount ?? 0,
          dirtyIds: shardDelta ? shardDelta.dirtyShards.map((s) => s.blockId) : [],
          removedIds: shardDelta ? [...shardDelta.removedBlockIds] : [],
          order: shardDelta ? [...shardDelta.manifest.order] : [],
        });
      },
      send: (id, data) => clients.get(id)?.deliver(data),
      broadcast: (data, except) => { for (const [id, c] of clients) if (id !== except) c.deliver(data); },
      closeConnection: (id, code, reason) => closedConnections.push({ id, code, reason }),
      ...(runningPrograms ? { runningPrograms } : {}),
    };
  }

  const newSession = () => { const s = new PageSession(makePorts()); cleanups.push(() => s.destroy()); return s; };
  const encodeYjsFrame = (writeBody) => { const enc = encoding.createEncoder(); encoding.writeVarUint(enc, PAGE_MESSAGE_SYNC); writeBody(enc); return encoding.toUint8Array(enc); };

  function connectClient(session, id, principal, { doc = new Y.Doc(), resumed = false, sendSyncStep1 = true } = {}) {
    cleanups.push(() => doc.destroy());
    const fragment = doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
    const notices = [];
    const deliver = (bytes) => {
      const dec = decoding.createDecoder(bytes);
      const kind = decoding.readVarUint(dec);
      if (kind === PAGE_MESSAGE_NOTICE) { notices.push(JSON.parse(decoding.readVarString(dec))); return; }
      if (kind !== PAGE_MESSAGE_SYNC) return;
      const resp = encodeYjsFrame((enc) => syncProtocol.readSyncMessage(dec, enc, doc, "server"));
      if (resp.byteLength > 1) session.receive(id, resp);
    };
    doc.on("update", (delta, origin) => { if (origin !== "server") session.receive(id, encodeYjsFrame((enc) => syncProtocol.writeUpdate(enc, delta))); });
    const peer = { doc, notices, markdown: () => pageFragmentMarkdown(fragment), replaceMarkdown: (next) => setPageFragmentMarkdown(fragment, next, "client"), deliver };
    clients.set(id, peer);
    session.connect({ id, principal, canEdit: true }, { resumed });
    if (sendSyncStep1) session.receive(id, encodeYjsFrame((enc) => syncProtocol.writeSyncStep1(enc, doc)));
    return peer;
  }

  async function openEditor(userId = "alice") {
    const session = newSession();
    await session.ensureLoaded(human(userId));
    return { session, client: connectClient(session, `c-${userId}`, human(userId)) };
  }

  return { newSession, connectClient, encodeYjsFrame, openEditor, getStoredState: () => storedState, storedShards, storedDocChunks, storedBaseBodyChunks, closedConnections, persistEvents, setFlagOn: (v) => { flagOn = v; } };
}

test("per-block Y.Doc sharding persists dirty shards, reconciles splits/merges, handles legacy upgrade/rollback, and enforces Norn guard", async () => {
  // Dirty shard isolation + split/merge pending reconciliation.
  const h = createShardedHarness();
  const { session, client: alice } = await h.openEditor("alice");
  assert.deepEqual([session.blockShardMode, h.storedShards.size, alice.markdown()], [true, 5, INITIAL_BODY]);
  h.persistEvents.length = 0;
  alice.replaceMarkdown(INITIAL_BODY.replace("In progress", "Shipped to beta"));
  assert.deepEqual([h.persistEvents.length, h.persistEvents[0].dirtyIds, h.persistEvents[0].removedIds], [1, ["blk-status-p"], []]);
  assert.equal(session.getBlockShardBody("blk-status-p"), "Shipped to beta");

  const hSplit = createShardedHarness();
  const { session: sSplit, client: aSplit } = await hSplit.openEditor("alice");
  hSplit.persistEvents.length = 0;
  aSplit.replaceMarkdown(`${INITIAL_BODY}\nSecond paragraph under notes.\n`);
  const pendingId = sSplit.blockShardOrder[5];
  assert.ok(pendingId.startsWith("pending:"));
  assert.deepEqual(hSplit.persistEvents.at(-1).dirtyIds, [pendingId]);
  await sSplit.commit();
  assert.equal(hSplit.storedShards.has(pendingId), false);
  const sixthId = sSplit.blockShardOrder[5];
  assert.ok(hSplit.storedShards.has(sixthId) && !sixthId.startsWith("pending:"));
  hSplit.persistEvents.length = 0;
  aSplit.replaceMarkdown(INITIAL_BODY);
  assert.deepEqual(hSplit.persistEvents.at(-1).removedIds, [sixthId]);
  assert.equal(hSplit.storedShards.has(sixthId), false);

  // Oversized page hibernation + flag OFF rollback with zero data loss.
  const hOver = createShardedHarness({ monolithicUpdateLimitBytes: 1 });
  const { session: s1, client: c1 } = await hOver.openEditor("alice");
  const edited = INITIAL_BODY.replace("Initial notes", "Persisted only in block shard");
  c1.replaceMarkdown(edited);
  const st = hOver.getStoredState();
  assert.deepEqual([st.shardMode, st.update.byteLength, hOver.storedShards.size], ["blocks", 0, 5]);
  s1.destroy();
  const s2 = hOver.newSession();
  await s2.ensureLoaded(human("alice"), st);
  assert.equal(s2.markdown(), edited);
  assert.equal((await s2.commit()).revision, 2);

  s2.destroy();
  hOver.setFlagOn(false);
  const s3 = hOver.newSession();
  await s3.ensureLoaded(human("alice"), st);
  assert.deepEqual([s3.blockShardMode, s3.markdown(), hOver.storedShards.size, hOver.getStoredState().shardMode], [false, edited, 0, undefined]);
  assert.ok(hOver.getStoredState().update.byteLength > 0);

  // Legacy page stays monolithic until blocks commit.
  const hLeg = createShardedHarness({ storageMode: "legacy", shardsEnabled: true });
  const { session: sLeg, client: cLeg } = await hLeg.openEditor("alice");
  assert.deepEqual([sLeg.blockShardMode, hLeg.storedShards.size], [false, 0]);
  cLeg.replaceMarkdown(INITIAL_BODY.replace("In progress", "Upgraded to blocks"));
  await sLeg.commit();
  assert.deepEqual([sLeg.blockShardMode, hLeg.storedShards.size, sLeg.getBlockShardBody("blk-status-p")], [true, 5, "Upgraded to blocks"]);

  // Running Norn program guard stays enforced under sharding.
  const nornBody = "# Ops\n\n```norn run watch\nevery 1h:\n  say \"ok\"\n```\n";
  const nornBlocks = splitPageMarkdownToBlocks(nornBody).map((b, i) => ({ blockId: `blk-norn-${i}`, position: String.fromCharCode(86 + i), localSequence: i + 1, headingSlug: b.headingSlug, entityVersion: 1, blockKind: b.nodeType === "heading" ? "heading" : b.nornKind ? "program" : "prose", contentHash: `hn-${i}`, body: b.body }));
  const hNorn = createShardedHarness({ blocks: nornBlocks, runningPrograms: async () => [{ name: "watch" }] });
  const sNorn = hNorn.newSession();
  await sNorn.ensureLoaded(human("alice"));
  await assert.rejects(() => sNorn.submitEdit(human("alice"), { baseRevision: 1, body: "# Ops\n\nProgram removed accidentally.\n", conversationIds: [] }), PageSessionProgramGuardError);
  assert.ok(sNorn.getBlockShardBody("blk-norn-1").includes("norn run watch"));

  // PageBlockShardStore restore & fail-closed on missing shard + seeded byte-chunk round-trip property.
  const store = new PageBlockShardStore();
  store.seedFromBlocks(INITIAL_BLOCKS);
  const d1 = store.takePersistDelta();
  assert.deepEqual([d1.dirtyShards.length, store.takePersistDelta().dirtyShards.length], [5, 0]);
  const map = new Map(d1.dirtyShards.map((s) => [s.blockId, s]));
  const restored = new PageBlockShardStore();
  assert.equal(restored.restoreFromPersisted(d1.manifest, map), true);
  assert.equal(restored.reassembleMarkdown(), INITIAL_BODY);
  map.delete("blk-notes-p");
  const partial = new PageBlockShardStore();
  assert.equal(partial.restoreFromPersisted(d1.manifest, map), false);
  store.destroy(); restored.destroy(); partial.destroy();

  forAll(20261221, 20, (rng) => {
    const len = rng.int(0, 180_000);
    const chunkSize = rng.pick([17, 1024, 64 * 1024]);
    const payload = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) payload[i] = (i * 31 + len) & 0xff;
    const chunks = splitBytesIntoChunks(payload, chunkSize);
    assert.ok(chunks.every((c) => c.byteLength <= chunkSize));
    assert.deepEqual(concatByteChunks(chunks), payload);
  });
});

test("external single-block edits, storage write retry, fail-closed shard drift, and inline chunk budget", async () => {
  // Concurrent human edit in Block A + external edit in Block B + stale ignore + same-block convergence.
  const h = createShardedHarness();
  const { session, client: alice } = await h.openEditor("alice");
  alice.replaceMarkdown(INITIAL_BODY.replace("In progress", "Human editing status"));
  h.persistEvents.length = 0;
  const outB = await session.applyExternalBlockEdit({ blockId: "blk-notes-p", entityVersion: 2, contentHash: "h-notes-v2", body: "Agent updated notes from channel", authorLabel: "antigravity:6" });
  assert.deepEqual([outB.applied, outB.hadConflict, h.persistEvents.at(-1).dirtyIds], [true, false, ["blk-notes-p"]]);
  assert.ok(alice.markdown().includes("Human editing status") && alice.markdown().includes("Agent updated notes from channel"));
  assert.equal((await session.applyExternalBlockEdit({ blockId: "blk-notes-p", entityVersion: 2, contentHash: "h-notes-v2", body: "Stale", authorLabel: "antigravity:6" })).reason, "stale_version");
  const outA = await session.applyExternalBlockEdit({ blockId: "blk-status-p", entityVersion: 2, contentHash: "h-status-v2", body: "External status rewrite", authorLabel: "antigravity:6" });
  assert.deepEqual([outA.applied, outA.hadConflict, alice.markdown().includes("Human editing status"), alice.markdown().includes("Concurrent edit")], [true, false, true, false]);

  // Storage failure retains dirty shards until flushPersist succeeds; drifted shards fail closed.
  let remainingFailures = 0;
  const hFail = createShardedHarness({ beforePersist: async () => { if (remainingFailures > 0) { remainingFailures -= 1; throw new Error("simulated shard storage write error"); } } });
  const { session: sFail, client: cFail } = await hFail.openEditor("alice");
  hFail.persistEvents.length = 0;
  remainingFailures = 2;
  cFail.replaceMarkdown(INITIAL_BODY.replace("In progress", "Dirty shard edit"));
  await assert.rejects(() => sFail.flushPersist(), /simulated shard storage write error/u);
  assert.equal(hFail.persistEvents.length, 0);
  await sFail.flushPersist();
  assert.ok(hFail.persistEvents[0].dirtyIds.includes("blk-status-p"));

  const origSync = sFail.blockShards.syncFromWholeMarkdown.bind(sFail.blockShards);
  sFail.blockShards.syncFromWholeMarkdown = () => null;
  cFail.replaceMarkdown(INITIAL_BODY.replace("Initial notes", "Unsynced human edit"));
  await sFail.flushPersist();
  const driftOut = await sFail.applyExternalBlockEdit({ blockId: "blk-status-p", entityVersion: 2, contentHash: "h-status-v2", body: "External", authorLabel: "antigravity:2" });
  assert.deepEqual([driftOut.applied, driftOut.reason, sFail.markdown().includes("Unsynced human edit")], [false, "shards_out_of_sync", true]);
  sFail.blockShards.syncFromWholeMarkdown = origSync;

  // Combined base.body + update inline budget and atomic chunk generations.
  const hBudget = createShardedHarness({ monolithicUpdateLimitBytes: 220, enableDocChunks: true, storageMode: "legacy", shardsEnabled: false });
  await hBudget.openEditor("alice");
  const st = hBudget.getStoredState();
  assert.ok(new TextEncoder().encode(st.base.body).byteLength + st.update.byteLength <= 220);
  assert.ok((st.docChunkCount ?? 0) >= 1 || (st.baseBodyChunkCount ?? 0) >= 1);
  if (st.docChunkCount) assert.ok(st.docChunkGen?.length > 0);
  if (st.baseBodyChunkCount) assert.ok(st.baseBodyChunkGen?.length > 0);
});

test("chunked Y.Doc & base.body persistence preserve CRDT lineage, reject foreign replicas, accept empty-page offline edits, and heal doubled docs", async () => {
  // 1) Chunked Y.Doc persistence across hibernation keeps lineage for resumed & reconnecting tabs.
  const h1 = createShardedHarness({ monolithicUpdateLimitBytes: 1, enableDocChunks: true });
  const { session: s1, client: a1 } = await h1.openEditor("alice");
  const agentBody = INITIAL_BODY.replace("In progress", "Agent audit complete");
  await s1.submitEdit({ kind: "agent", id: "agent-1", label: "agent:1", ownerUserId: "alice" }, { baseRevision: 1, body: agentBody, conversationIds: ["conv-1"] });
  const st1 = h1.getStoredState();
  assert.ok(st1.update.byteLength === 0 && st1.docChunkCount >= 1 && h1.storedDocChunks.size === st1.docChunkCount);

  const resumedDoc = new Y.Doc(); Y.applyUpdate(resumedDoc, Y.encodeStateAsUpdate(a1.doc));
  const reconnDoc = new Y.Doc(); Y.applyUpdate(reconnDoc, Y.encodeStateAsUpdate(a1.doc));
  setPageFragmentMarkdown(reconnDoc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT), agentBody.replace("Initial notes", "Alice offline note"), "offline");
  s1.destroy();

  const s2 = h1.newSession();
  await s2.ensureLoaded(human("alice"), st1);
  assert.deepEqual([s2.rebuiltFromMarkdown, s2.docEpoch], [false, s1.docEpoch]);
  const resPeer = h1.connectClient(s2, "c-resumed", human("alice"), { doc: resumedDoc, resumed: true, sendSyncStep1: false });
  assert.deepEqual([h1.closedConnections.length, resPeer.markdown()], [0, agentBody]);
  const recPeer = h1.connectClient(s2, "c-reconn", human("alice"), { doc: reconnDoc, resumed: false, sendSyncStep1: true });
  const expectedMerged = agentBody.replace("Initial notes", "Alice offline note");
  assert.deepEqual([h1.closedConnections.length, s2.markdown(), recPeer.markdown(), s2.markdown().split("# Project").length - 1], [0, expectedMerged, expectedMerged, 1]);

  // 2) Legacy state with dropped update rebuilds once with new epoch and closes hibernated/stale-S1/stale-S2 tabs with 4009.
  const h2 = createShardedHarness({ monolithicUpdateLimitBytes: 1, enableDocChunks: true });
  const { session: ls1, client: la1 } = await h2.openEditor("alice");
  const staleDoc = new Y.Doc(); cleanups.push(() => staleDoc.destroy());
  Y.applyUpdate(staleDoc, Y.encodeStateAsUpdate(la1.doc));
  const legacyState = { ...h2.getStoredState(), update: new Uint8Array(0), docChunkCount: undefined, docEpoch: undefined };
  h2.storedDocChunks.clear(); ls1.destroy();
  const ls2 = h2.newSession();
  await ls2.ensureLoaded(human("alice"), legacyState);
  assert.ok(ls2.rebuiltFromMarkdown && ls2.docEpoch !== ls1.docEpoch && h2.getStoredState().docChunkCount >= 1);

  h2.connectClient(ls2, "c-hib", human("alice"), { doc: new Y.Doc(), resumed: true, sendSyncStep1: false });
  h2.connectClient(ls2, "c-s1", human("alice"), { doc: staleDoc, resumed: false, sendSyncStep1: true });
  h2.connectClient(ls2, "c-s2", human("alice"), { doc: new Y.Doc(), resumed: false, sendSyncStep1: false });
  ls2.receive("c-s2", h2.encodeYjsFrame((enc) => syncProtocol.writeSyncStep2(enc, staleDoc)));
  for (const id of ["c-hib", "c-s1", "c-s2"]) {
    assert.ok(h2.closedConnections.some((c) => c.id === id && c.code === PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE));
  }
  assert.equal(ls2.markdown(), INITIAL_BODY);
  const fresh = h2.connectClient(ls2, "c-fresh", human("alice"));
  assert.ok(fresh.markdown() === INITIAL_BODY && fresh.notices.some((n) => n.type === "session" && n.docEpoch === ls2.docEpoch));

  // 3) Same-lineage client on initially empty page merges offline edits cleanly.
  const hEmpty = createShardedHarness({ blocks: [{ blockId: "blk-empty", position: "V", localSequence: 1, headingSlug: null, entityVersion: 1, blockKind: "prose", contentHash: "h-empty", body: "" }], storageMode: "legacy", shardsEnabled: false });
  const { session: es, client: ea } = await hEmpty.openEditor("alice");
  const offDoc = new Y.Doc(); Y.applyUpdate(offDoc, Y.encodeStateAsUpdate(ea.doc));
  es.disconnect("c-alice");
  await es.submitEdit({ kind: "agent", id: "agent-1", label: "agent:1", ownerUserId: "alice" }, { baseRevision: 1, body: "Server content\n", conversationIds: ["conv-1"] });
  setPageFragmentMarkdown(offDoc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT), "Alice offline line\n", "offline");
  const reconnEmpty = hEmpty.connectClient(es, "c-alice-2", human("alice"), { doc: offDoc });
  assert.ok(hEmpty.closedConnections.length === 0 && reconnEmpty.markdown().includes("Server content") && reconnEmpty.markdown().includes("Alice offline line"));

  // 4) Chunked base.body persistence + pre-#2920 duplicated live Y.Doc self-heal.
  const hBase = createShardedHarness({ monolithicUpdateLimitBytes: 16, enableDocChunks: true });
  const { session: bs1 } = await hBase.openEditor("alice");
  const bSt = hBase.getStoredState();
  assert.ok(bSt.base.body === "" && bSt.baseBodyChunkCount >= 1 && hBase.storedBaseBodyChunks.size === bSt.baseBodyChunkCount);
  bs1.destroy();
  const bs2 = hBase.newSession();
  await bs2.ensureLoaded(human("alice"), bSt);
  assert.deepEqual([bs2.markdown(), bs2.hasPendingEdits], [INITIAL_BODY, false]);

  const longLines = Array.from({ length: 40 }, (_, i) => `- Entry ${i + 1}: NomadCafe release verification note for city ${i + 1} with Wi-Fi and outlets.`);
  const baseBody = `# NomadCafe\n\n## Status\n\n${longLines.join("\n")}\n\n## Decisions\n\n- Keep pages unbounded.\n`;
  const longBlocks = splitPageMarkdownToBlocks(baseBody).map((b, i) => ({ blockId: `blk-${i}`, position: String.fromCharCode(65 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26)), localSequence: i + 1, headingSlug: b.headingSlug, entityVersion: 1, blockKind: b.nodeType === "heading" ? "heading" : "prose", contentHash: `h-${i}`, body: b.body }));
  const hHeal = createShardedHarness({ blocks: longBlocks, storageMode: "legacy", shardsEnabled: false, enableDocChunks: true });
  const badDoc = new Y.Doc(); cleanups.push(() => badDoc.destroy());
  setPageFragmentMarkdown(badDoc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT), `${baseBody}\n${baseBody}`, "corrupt");
  const hs = hHeal.newSession();
  await hs.ensureLoaded(human("alice"), { base: { revision: 1, body: baseBody, agentSuggestOnly: false, storageMode: "legacy" }, update: Y.encodeStateAsUpdate(badDoc), editors: [{ principal: human("alice"), seq: 1 }], editSeq: 1 });
  assert.deepEqual([hs.rebuiltFromMarkdown, hs.hasPendingEdits, hs.markdown()], [true, false, canonicalPageMarkdown(baseBody)]);
  await hs.submitEdit({ kind: "agent", id: "agent-1", label: "antigravity:1", ownerUserId: "alice" }, { baseRevision: 1, body: baseBody.replace("- Keep pages unbounded.", "- Keep pages unbounded.\n- Auto-heal pre-#2920 doubled sessions."), conversationIds: ["conv-1"] });
  assert.equal(hs.markdown().split("# NomadCafe").length - 1, 1);
  assert.ok(hs.markdown().includes("Auto-heal pre-#2920 doubled sessions."));
});
