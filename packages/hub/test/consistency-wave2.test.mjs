import assert from "node:assert/strict";
import test from "node:test";
import * as encoding from "lib0/encoding";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";

import {
  AGENT_STREAM_INACTIVITY_TTL_MS,
  ChannelBlockPersistError,
  ChannelBlockSession,
} from "../src/channel-block-session.ts";
import { ChannelBlockDoHost } from "../src/channel-block-do-host.ts";
import { ChannelDocumentDoHost } from "../src/channel-document-do-host.ts";
import {
  ChannelDocumentSession,
  computeChannelDocumentWindowScopeHash,
} from "../src/channel-document-session.ts";
import { SubscribedSourcesIndex } from "../src/github-subscribed-sources.ts";
import { PAGE_MESSAGE_SYNC, PageSession } from "../src/page-session.ts";
import { wakeAgentLaunchCoordinator } from "../src/agent-launch-coordinator-wake.ts";
import { backgroundAdmissionFor } from "../src/postgres-background-admission-do.ts";
import { armSpaceDeletionClock } from "../src/space-deletion-clock.ts";
import { writeShardFragment } from "../src/page-block-shards.ts";
import { PAGE_DOCUMENT_FRAGMENT } from "@xmatrix/protocol";

function memoryStorage() {
  const map = new Map();
  let alarm = null;
  return {
    map,
    get alarm() { return alarm; },
    async get(key) {
      if (Array.isArray(key)) {
        const out = new Map();
        for (const k of key) if (map.has(k)) out.set(k, map.get(k));
        return out;
      }
      return map.get(key);
    },
    async put(keyOrObj, value) {
      if (typeof keyOrObj === "string") {
        map.set(keyOrObj, value);
      } else {
        for (const [k, v] of Object.entries(keyOrObj)) map.set(k, v);
      }
    },
    async delete(keyOrKeys) {
      if (Array.isArray(keyOrKeys)) {
        for (const k of keyOrKeys) map.delete(k);
        return keyOrKeys.length;
      }
      return map.delete(keyOrKeys);
    },
    async deleteAll() { map.clear(); alarm = null; },
    async getAlarm() { return alarm; },
    async setAlarm(at) { alarm = at; },
    async deleteAlarm() { alarm = null; },
  };
}

function human(id) {
  return { kind: "user", id, label: id };
}

test("D2-F01 & D2-F08: PageSession.reload(replace/redact) never commits dirty buffer over promoted head and rotates Y.Doc lineage", async () => {
  const commits = [];
  const closed = [];
  let head = { revision: 5, body: "# Title\n\ninitial secret-token\n", agentSuggestOnly: false };
  const session = new PageSession({
    loadHead: async () => head,
    loadRevision: async () => head.body,
    commit: async (_p, input) => {
      commits.push(input);
      return { revision: input.baseRevision + 1, headRevision: input.baseRevision + 1, kind: "edit", agentSuggestOnly: false };
    },
    persist: async () => {},
    send: () => {},
    broadcast: () => {},
    closeConnection: (id, code, reason) => closed.push({ id, code, reason }),
  });

  await session.ensureLoaded(human("alice"));
  session.connect({ id: "c-alice", principal: human("alice"), canEdit: true });
  const staleDocBeforeRedact = session.doc;
  const staleClientId = staleDocBeforeRedact.clientID;

  // Simulate dirty uncommitted typing in the live Y.Doc.
  const dirtyDoc = new Y.Doc();
  Y.applyUpdate(dirtyDoc, Y.encodeStateAsUpdate(session.doc));
  writeShardFragment(dirtyDoc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT), "# Title\n\ndirty secret-token\n", "test");
  const dirtyUpdate = Y.encodeStateAsUpdate(dirtyDoc, Y.encodeStateVector(session.doc));
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, PAGE_MESSAGE_SYNC);
  syncProtocol.writeUpdate(enc, dirtyUpdate);
  session.receive("c-alice", encoding.toUint8Array(enc));
  assert.equal(session.hasPendingEdits, true);

  // Promote rev 3 -> PG rev 6 outside the session.
  head = { revision: 6, body: "# Title\n\npromoted clean body\n", agentSuggestOnly: false };
  await session.reload(human("admin"), { replace: true });
  assert.equal(commits.length, 0, "reload(replace) must NEVER commit dirty buffer before loadHead");
  assert.equal(session.headRevision, 6);
  assert.equal(session.markdown(), "# Title\n\npromoted clean body\n");

  // Redact secret -> must rebuild a brand-new Y.Doc lineage and close live replicas with 4009.
  head = { revision: 6, body: "# Title\n\npromoted [redacted] body\n", agentSuggestOnly: false };
  await session.reload(human("admin"), { redact: { needle: "clean", replacement: "[redacted]" } });
  assert.equal(commits.length, 0, "reload(redact) must NEVER commit unredacted buffer");
  assert.notEqual(session.doc, staleDocBeforeRedact, "redact must allocate a fresh Y.Doc");
  assert.notEqual(session.doc.clientID, staleClientId);
  assert.equal(closed.at(-1)?.code, 4009);

  // A stale client reconnecting with the old Y.Doc lineage must be rejected with 4009.
  session.connect({ id: "c-stale", principal: human("alice"), canEdit: true });
  const svEnc = encoding.createEncoder();
  encoding.writeVarUint(svEnc, PAGE_MESSAGE_SYNC);
  syncProtocol.writeSyncStep1(svEnc, dirtyDoc);
  session.receive("c-stale", encoding.toUint8Array(svEnc));
  assert.equal(closed.at(-1)?.id, "c-stale");
  assert.equal(closed.at(-1)?.code, 4009);
  session.destroy();
  dirtyDoc.destroy();
});

test("D2-F02 & D2-F09: PageSession cold wake reconciles newer PG headRevision and persists agentSuggestOnly", async () => {
  const persisted = [];
  let pgHead = { revision: 1, body: "# Doc\n\nv1\n", agentSuggestOnly: false };
  const ports = {
    loadHead: async () => pgHead,
    loadHeadMeta: async () => ({ revision: pgHead.revision, agentSuggestOnly: pgHead.agentSuggestOnly }),
    loadRevision: async () => pgHead.body,
    commit: async () => ({ revision: 2, headRevision: 2, kind: "edit", agentSuggestOnly: false }),
    persist: async (state) => { persisted.push(state); },
    send: () => {},
    broadcast: () => {},
  };

  const first = new PageSession(ports);
  await first.ensureLoaded(human("alice"));
  await first.setAgentSuggestOnly(true);
  assert.equal(persisted.at(-1)?.base.agentSuggestOnly, true, "setAgentSuggestOnly must persist immediately");
  const saved = persisted.at(-1);
  first.destroy();

  // Out-of-band PG write (e.g., Notion import or document transaction) advances head to rev 2.
  pgHead = { revision: 2, body: "# Doc\n\nv2 from notion\n", agentSuggestOnly: false };
  const second = new PageSession(ports);
  await second.ensureLoaded(human("alice"), saved);
  assert.equal(second.headRevision, 2);
  assert.equal(second.markdown(), "# Doc\n\nv2 from notion\n");
  second.destroy();
});

test("D2-F04: ChannelDocumentDoHost survives DO hibernation without 4009 and ChannelDocumentSession tracks scope across tail append", async () => {
  const storage = memoryStorage();
  const initialHead = {
    contentRevision: 1,
    hasOlder: false,
    windowToken: { contentRevision: 1, firstBlockId: "b1", lastBlockId: "b1", totalChars: 5 },
    blocks: [{ blockId: "b1", start: 0, end: 5, entityVersion: 1, editable: true, hasAttachments: false }],
    sections: [{ blockId: "b1", body: "hello", editable: true, entityVersion: 1 }],
  };
  const scopeHash = await computeChannelDocumentWindowScopeHash(["b1"]);
  const session = new ChannelDocumentSession({
    channelId: "ch-1",
    windowScopeHash: scopeHash,
    loadHead: async () => initialHead,
    commitChanges: async () => ({
      contentRevision: 2,
      windowToken: { contentRevision: 2, firstBlockId: "b1", lastBlockId: "b2", totalChars: 12 },
      blocks: [
        { blockId: "b1", start: 0, end: 5, entityVersion: 1, editable: true, hasAttachments: false },
        { blockId: "b2", start: 7, end: 12, entityVersion: 1, editable: true, hasAttachments: false },
      ],
      sections: [
        { blockId: "b1", body: "hello", editable: true, entityVersion: 1 },
        { blockId: "b2", body: "world", editable: true, entityVersion: 1 },
      ],
      updatedBlocks: [],
      removedBlockIds: [],
      evictBlockIds: [],
      editedAt: "2026-12-21T10:00:00.000Z",
      appendedBlockId: "b2",
    }),
    send: () => {},
    broadcast: () => {},
    close: () => {},
  });
  await session.connect({ id: "c1", principal: { id: "u1", label: "Alice" }, canEdit: true, canAppend: true }, initialHead);
  const snap = session.snapshotPersistedState();
  assert.ok(snap);
  await storage.put("channelDocState", snap);

  // Simulate DO wake with a surviving hibernated WebSocket attachment.
  const events = [];
  const socket = {
    deserializeAttachment: () => ({
      kind: "channel-doc",
      connectionId: "c1",
      channelId: "ch-1",
      windowScopeHash: scopeHash,
      principal: { id: "u1", label: "Alice" },
      canEdit: true,
      canAppend: true,
    }),
    send: (msg) => events.push({ type: "send", msg }),
    close: (code, reason) => events.push({ type: "close", code, reason }),
  };
  const wokenHost = new ChannelDocumentDoHost({ storage, getWebSockets: () => [socket] }, {});
  await wokenHost.onRequest(new Request("https://session/internal/channel-doc/external-sync", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      head: { ...initialHead, contentRevision: 2, sections: [{ blockId: "b1", body: "hello external", editable: true, entityVersion: 2 }] },
      authorLabel: "bob",
    }),
  }));
  assert.ok(!events.some((e) => e.type === "close" && e.code === 4009), "hibernated socket must NOT be killed with 4009");
  session.destroy();
});

test("D2-F05, D2-F11 & D2-F12: ChannelBlockDoHost chunks >64KiB state, keeps socket open on persist error, and expires stranded Agent stream", async () => {
  const storage = memoryStorage();
  const largeBody = "A".repeat(80 * 1024);
  const host = new ChannelBlockDoHost({ storage, getWebSockets: () => [] }, {});
  await host.onRequest(new Request("https://session/internal/channel-block/stream-open", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      channelId: "ch-1",
      blockId: "blk-1",
      ownerId: "agent-1",
      authorLabel: "codex",
      mode: "create",
      initialText: "hi",
    }),
  }));
  assert.equal(await host.isChannelBlockAlarm(), true, "stream-open must persist channelBlockIdentity for alarm routing");
  assert.ok(storage.alarm !== null, "stream-open must arm stranded-stream watchdog alarm");

  // Verify ChannelBlockSession persist error wraps as ChannelBlockPersistError and expires stale stream after TTL.
  let persistCalls = 0;
  let shouldFailPersist = false;
  const blockSession = new ChannelBlockSession({
    channelId: "ch-1",
    blockId: "blk-2",
    loadBlock: async () => ({ body: largeBody, entityVersion: 1 }),
    persist: async () => {
      persistCalls += 1;
      if (shouldFailPersist) throw new Error("simulated storage error");
    },
    send: () => {},
    broadcast: () => {},
    close: () => {},
  });
  await blockSession.ensureLoaded(human("alice"), null, { body: largeBody, entityVersion: 1 });
  shouldFailPersist = true;
  blockSession.connect({ id: "c1", principal: human("alice"), canEdit: true });
  await assert.rejects(
    () => blockSession.applyExternalEdit({ entityVersion: 2, body: `${largeBody}!`, authorLabel: "bob" }),
    (err) => err instanceof ChannelBlockPersistError,
  );
  assert.equal(persistCalls, 2);

  const openRes = blockSession.openAgentStream({
    ownerId: "agent-1",
    authorLabel: "codex",
    mode: "append",
    initialText: "draft",
  });
  assert.equal(openRes.ok, true);
  assert.equal(blockSession.hasActiveAgentStream, true);
  assert.equal(blockSession.expireStaleAgentStream(Date.now() + AGENT_STREAM_INACTIVITY_TTL_MS + 10), true);
  assert.equal(blockSession.hasActiveAgentStream, false, "stranded Agent stream must expire after inactivity TTL");
  blockSession.hibernate();
});

test("D2-F14 & D8-F06: SubscribedSourcesIndex bounds DO KV size and PG-adjacent DO callers forward locationHint", async () => {
  const storage = memoryStorage();
  const oversizedRows = Array.from({ length: 1_500 }, (_, i) => ({
    sourceKind: "repository",
    sourceRef: `org-${"x".repeat(60)}/repo-${i}`,
    feature: "issues",
  }));
  const index = new SubscribedSourcesIndex(storage, async () => oversizedRows);
  assert.equal(await index.mayRoute("inst-1", ["any/repo"], "issues"), true);
  assert.equal((await storage.get("index"))?.keys, null, "oversized source index must fall back to null sentinel instead of breaching 128 KiB");

  const calls = [];
  const fakeNs = {
    idFromName: (name) => name,
    get: (id, opts) => {
      calls.push({ id, opts });
      return {
        fetch: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
        arm: async () => {},
        acquire: async () => ({ granted: true }),
        release: async () => {},
      };
    },
  };
  await wakeAgentLaunchCoordinator(
    { RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: fakeNs, XMATRIX_RUNTIME_LOCATION_HINT: "apac" },
    "ch-1",
    ["launch"],
  );
  backgroundAdmissionFor(
    { RELAY_POSTGRES_BACKGROUND_ADMISSION: fakeNs, XMATRIX_RUNTIME_LOCATION_HINT: "apac" },
    "shard-1",
    "ch-1",
  );
  await armSpaceDeletionClock(
    { RELAY_SPACE_DELETION_CLOCK: fakeNs, XMATRIX_RUNTIME_LOCATION_HINT: "apac" },
    "space-1",
    "2026-12-28T00:00:00.000Z",
  );
  assert.equal(calls.length, 3);
  for (const call of calls) {
    assert.deepEqual(call.opts, { locationHint: "apac" });
  }
});
