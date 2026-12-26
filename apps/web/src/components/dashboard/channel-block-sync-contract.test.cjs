"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { installTypeScriptRequire } = require("./typescript-require.cjs");
const { createFakeWebSocket, flushMicrotasks } = require("./test-fixtures.cjs");
const { forAll, int, pick } = require("./test-pbt.cjs");

installTypeScriptRequire();

const decoding = require("lib0/decoding");
const encoding = require("lib0/encoding");
const awarenessProtocol = require("y-protocols/awareness");
const syncProtocol = require("y-protocols/sync");
const Y = require("yjs");
const {
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
  CHANNEL_BLOCK_YJS_MSG_AWARENESS,
  CHANNEL_BLOCK_YJS_MSG_FLUSH,
  CHANNEL_BLOCK_YJS_MSG_NOTICE,
  CHANNEL_BLOCK_YJS_MSG_SYNC,
  CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX,
  parseChannelBlockYjsFlushPayload,
  parseChannelDocumentYjsFlushPayload,
} = require("@xmatrix/protocol");
const { markdownToPageDoc, pageDocToMarkdown, pageSchema } = require("@xmatrix/protocol/page-document");
const { prosemirrorToYXmlFragment, ySyncPluginKey, yXmlFragmentToProsemirrorJSON } = require("y-prosemirror");
const {
  ChannelBlockYjsSession,
  channelBlockYjsSocketUrl,
  createChannelBlockLocalUndoManager,
  decodeChannelBlockNotice,
  encodeChannelBlockFlush,
  recordYjsRecoveryOp,
  removeYjsRecoveryOp,
} = require("./channel-block-yjs-client.ts");
const { ChannelBlockYjsPool } = require("./channel-block-yjs-pool.ts");
const { documentViewFactory } = require("./channel-document-window.ts");
const { isTimelineItemSuppressedByLiveInsert, splitLiveTailRows } = require("./document-block-controls.tsx");
const { encodePageAwareness, encodePageSync } = require("../../lib/pages/page-sync-codec.ts");
const { XMatrixApiError } = require("../../lib/query/api-client.ts");
const { describeError } = require("../../lib/user-facing-error.ts");
const {
  createChannelBlockStreamStore,
  resolveBlockStreamProjection,
  resolveBlockStreamView,
} = require("./channel-block-stream-store.ts");
const { blockStreamNewMessages } = require("./live-reply-rows.ts");
const { createChannelLive } = require("./channel-live.ts");
const { buildTimeline } = require("./workspace-shell-recovered.tsx");
const { isAutoMergeableFlowFailure } = require("./flow-edit-memory.ts");
const { nextAutoSyncDelayMs, planFlowAutoSyncBatch } = require("./use-flow-auto-sync.ts");

const ALICE = { id: "u1", name: "Alice", color: "#2563eb" };
const AGENT_FROM = {
  kind: "agent",
  identityId: "agent:claude",
  label: "claude",
  agentName: "claude",
  userId: "user-1",
  email: "",
  instanceId: "instance-1",
  instanceLabel: "claude:1",
  registration: { ownerUserId: "user-1", machineId: "machine-1", harness: "claude" },
};
const HUMAN_FROM = {
  kind: "user",
  identityId: "user:user-1",
  label: "Daniel",
  userId: "user-1",
  email: "daniel@example.test",
};

const fragMd = (frag) =>
  pageDocToMarkdown(pageSchema.nodeFromJSON(yXmlFragmentToProsemirrorJSON(frag))).replace(/\n+$/u, "");

function encodeNotice(notice) {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, CHANNEL_BLOCK_YJS_MSG_NOTICE);
  encoding.writeVarString(enc, JSON.stringify(notice));
  return encoding.toUint8Array(enc);
}

const sendNotice = (sock, notice) => sock.receiveBinary(encodeNotice(notice));
const docCommit = (opId, blocks, updatedBlocks, contentRevision = 43, extra = {}) => ({
  type: "committed",
  opId,
  channelId: "c-err",
  contentRevision,
  blocks,
  removedBlockIds: [],
  updatedBlocks,
  ...extra,
});
const flushErr = (opId, code, extra = {}) => ({
  type: "flush_error",
  opId,
  outcome: "rejected",
  code,
  message: code,
  ...extra,
});

function applyClientSync(frame, serverDoc) {
  const dec = decoding.createDecoder(frame);
  if (decoding.readVarUint(dec) !== CHANNEL_BLOCK_YJS_MSG_SYNC) return null;
  const reply = encoding.createEncoder();
  encoding.writeVarUint(reply, CHANNEL_BLOCK_YJS_MSG_SYNC);
  syncProtocol.readSyncMessage(dec, reply, serverDoc, "client");
  return encoding.length(reply) > 1 ? encoding.toUint8Array(reply) : null;
}

function exchangeSync(sock, serverDoc) {
  const step1 = encoding.createEncoder();
  encoding.writeVarUint(step1, CHANNEL_BLOCK_YJS_MSG_SYNC);
  syncProtocol.writeSyncStep1(step1, serverDoc);
  sock.receiveBinary(encoding.toUint8Array(step1));
  for (const frame of sock.sent) {
    const reply = applyClientSync(frame, serverDoc);
    if (reply) sock.receiveBinary(reply);
  }
}

function readFlush(frame, parseFn = parseChannelBlockYjsFlushPayload) {
  const dec = decoding.createDecoder(frame);
  assert.equal(decoding.readVarUint(dec), CHANNEL_BLOCK_YJS_MSG_FLUSH);
  return parseFn(JSON.parse(decoding.readVarString(dec)));
}

const makeBlockTicket = (blockId, overrides = {}) => ({
  protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}t-${blockId}`,
  socketPath: `/ws/channels/ch-1/blocks/${blockId}/yjs`,
  canEdit: true,
  entityVersion: 1,
  fragment: CHANNEL_BLOCK_YJS_FRAGMENT,
  heartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
  ...overrides,
});

const makeDocTicket = (channelId, blocks, contentRevision = 42) => ({
  channelId,
  blocks,
  fragment: "prosemirror",
  heartbeat: "ping",
  contentRevision,
  canEdit: true,
  canAppend: true,
  protocol: "xmatrix-channel-doc-yjs-v1.test",
  socketPath: `/ws/channels/${channelId}/document/session?scope=test`,
});

function makeServerDoc(markdown) {
  const doc = new Y.Doc();
  prosemirrorToYXmlFragment(markdownToPageDoc(markdown), doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT));
  return doc;
}

function makeWindowDoc(blockIds) {
  const server = new Y.Doc();
  const root = server.getXmlFragment("prosemirror");
  for (const blockId of blockIds) {
    const section = new Y.XmlElement("section");
    section.setAttribute("blockId", blockId);
    root.push([section]);
    const doc = new Y.XmlElement("doc");
    section.push([doc]);
    prosemirrorToYXmlFragment(markdownToPageDoc(blockId), doc);
  }
  return server;
}

const editText = (session, fn, pIdx = 0) =>
  session.doc.transact(() => fn(session.fragment.get(pIdx).get(0)), ySyncPluginKey);

function makeReconnectSession(blockId, entityVersion = 1) {
  const sockets = [];
  const session = new ChannelBlockYjsSession({
    channelId: "ch-1",
    blockId,
    token: "tok",
    user: ALICE,
    requestTicket: async () => makeBlockTicket(blockId, { entityVersion }),
    createSocket: () => {
      const s = createFakeWebSocket();
      sockets.push(s);
      return s;
    },
  });
  const sync = (sock, serverDoc, crdtEpoch) => {
    sendNotice(sock, { type: "session", channelId: "ch-1", blockId, canEdit: true, entityVersion, crdtEpoch });
    exchangeSync(sock, serverDoc);
  };
  return { session, sockets, sync };
}

async function openSyncedBlock(blockId, body) {
  const serverDoc = makeServerDoc(body);
  const { session, sockets } = makeReconnectSession(blockId);
  session.start();
  await flushMicrotasks();
  const socket = sockets[0];
  socket.open();
  socket.receiveBinary(applyClientSync(socket.sent[0], serverDoc));
  assert.equal(session.synced, true);
  return { serverDoc, serverFrag: serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT), socket, session };
}

function makeSyncStore() {
  const scheduled = [];
  const store = createChannelBlockStreamStore({
    schedule: (fn) => {
      scheduled.push(fn);
      return () => {
        const idx = scheduled.indexOf(fn);
        if (idx >= 0) scheduled.splice(idx, 1);
      };
    },
    now: () => 1_700_000_000_000,
  });
  return { store, drain: () => { while (scheduled.length > 0) scheduled.shift()(); } };
}

const stateFrame = (blockId, entityVersion, liveRev, status, extra = {}) => ({
  type: "channel_block_state",
  channelId: "ch-1",
  blockId,
  entityVersion,
  liveRev,
  status,
  ...extra,
});

test("Yjs wire codecs round-trip FLUSH/NOTICE payloads, reject invalid frames, and format socket URLs", () => {
  const payloads = [
    { reason: "pause" },
    { reason: "blur", invocationSelections: { version: 1, spaceId: "sp-1", selections: [] } },
    { reason: "blur", recoveryOpIds: ["op-1"] },
    { reason: "blur", recoveryOpIds: [] },
  ];
  for (const payload of payloads) assert.deepEqual(readFlush(encodeChannelBlockFlush(payload)), payload);

  forAll(
    4201,
    12,
    (rng) => ({
      reason: pick(rng, ["pause", "blur"]),
      recoveryOpIds: Array.from({ length: int(rng, 0, 3) }, (_, i) => `op-${int(rng, 1, 99)}-${i}`),
    }),
    (payload) => assert.deepEqual(readFlush(encodeChannelBlockFlush(payload)), payload),
  );

  const notice = { type: "external_sync", blockId: "b1", entityVersion: 7, authorLabel: "claude:1", hadConflict: false };
  assert.deepEqual(decodeChannelBlockNotice(encodeNotice(notice)), notice);
  assert.equal(decodeChannelBlockNotice(encodeChannelBlockFlush({ reason: "pause" })), null);
  assert.equal(decodeChannelBlockNotice(new Uint8Array([CHANNEL_BLOCK_YJS_MSG_NOTICE, 2, 123, 33])), null);
  assert.match(channelBlockYjsSocketUrl("/ws/channels/ch-1/blocks/b1/yjs"), /^wss?:\/\/.+\/blocks\/b1\/yjs$/u);
});

test("ChannelBlockYjsSession covers ticket fallbacks, sync/flush/drain, and per-collaborator undo", async () => {
  const fallbacks = [
    ["http_503", async () => { throw Object.assign(new Error("503"), { status: 503 }); }],
    ["http_409", async () => { throw Object.assign(new Error("409"), { status: 409 }); }],
    ["read_only", async () => makeBlockTicket("ro", { canEdit: false, entityVersion: 2 })],
  ];
  for (const [reason, reqTicket] of fallbacks) {
    let tickets = 0;
    let sockets = 0;
    const events = [];
    const s = new ChannelBlockYjsSession({
      channelId: "ch-1",
      blockId: "fb",
      token: "tok",
      user: ALICE,
      requestTicket: async () => { tickets += 1; return reqTicket(); },
      createSocket: () => { sockets += 1; return createFakeWebSocket(); },
    });
    s.on((e) => events.push(e));
    s.start();
    await flushMicrotasks();
    assert.deepEqual([tickets, sockets, s.fallback, s.flush({ reason: "pause" })], [1, 0, true, false]);
    assert.deepEqual(events, [{ type: "fallback", reason }]);
    s.destroy();
  }

  // Sync, awareness, FLUSH, external_sync, drainFlush -> committed
  const serverDoc = makeServerDoc("Initial shared block");
  const socket = createFakeWebSocket();
  const events = [];
  const session = new ChannelBlockYjsSession({
    channelId: "ch-1",
    blockId: "b1",
    token: "tok",
    user: ALICE,
    requestTicket: async () => makeBlockTicket("b1", { entityVersion: 3 }),
    createSocket: () => socket,
  });
  try {
    session.on((e) => events.push(e));
    session.start();
    await flushMicrotasks();
    socket.open();
    const step2 = applyClientSync(socket.sent[0], serverDoc);
    assert.equal(decoding.readVarUint(decoding.createDecoder(socket.sent[1])), CHANNEL_BLOCK_YJS_MSG_AWARENESS);
    sendNotice(socket, { type: "session", channelId: "ch-1", blockId: "b1", canEdit: true, entityVersion: 3 });
    socket.receiveBinary(step2);
    assert.equal(fragMd(session.fragment), "Initial shared block");
    assert.ok(events.some((e) => e.type === "synced"));

    assert.equal(session.flush({ reason: "blur" }), true);
    assert.deepEqual(readFlush(socket.sent.at(-1)), { reason: "blur" });
    sendNotice(socket, { type: "external_sync", blockId: "b1", entityVersion: 4, authorLabel: "claude:1", hadConflict: false });
    assert.equal(session.entityVersion, 4);

    session.destroy({ drainFlush: true });
    assert.equal(socket.closed, false);
    sendNotice(socket, { type: "committed", blockId: "b1", entityVersion: 5, body: "Initial shared block", editedAt: "2026-12-02T22:50:00Z" });
    assert.equal(socket.closed, true);
  } finally {
    session.destroy();
    serverDoc.destroy();
  }

  // Isolated collaborator UndoManagers
  const docA = new Y.Doc();
  const docB = new Y.Doc();
  const seed = makeServerDoc("Shared base.");
  const fragA = docA.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  const fragB = docB.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  Y.applyUpdate(docA, Y.encodeStateAsUpdate(seed), "remote");
  Y.applyUpdate(docB, Y.encodeStateAsUpdate(seed), "remote");
  const undoA = createChannelBlockLocalUndoManager(fragA);
  const undoB = createChannelBlockLocalUndoManager(fragB);
  const fromB = { peer: "B" };
  const fromA = { peer: "A" };
  docA.on("update", (u, o) => { if (o !== fromB) Y.applyUpdate(docB, u, fromA); });
  docB.on("update", (u, o) => { if (o !== fromA) Y.applyUpdate(docA, u, fromB); });

  docA.transact(() => { const t = fragA.get(0).get(0); t.insert(t.length, " [A]"); }, ySyncPluginKey);
  docB.transact(() => fragB.get(0).get(0).insert(0, "[B] "), ySyncPluginKey);
  undoA.undo();
  assert.deepEqual([fragMd(fragA), fragMd(fragB)], ["[B] Shared base.", "[B] Shared base."]);
  undoA.redo();
  undoB.undo();
  assert.equal(fragMd(fragA), "Shared base. [A]");
  for (const x of [undoA, undoB, docA, docB, seed]) x.destroy();
});

test("ChannelBlockYjsSession buffers IME updates, defers inbound AI sync, guards crdtEpoch, flushDelete, and park()", async () => {
  // 1) IME buffering + SyncStep1 deferral + destroy drain
  {
    const { serverDoc, serverFrag, socket, session } = await openSyncedBlock("b-ime", "不是命令");
    try {
      const n0 = socket.sent.length;
      session.setComposing(true);
      editText(session, (t) => t.insert(t.length, "shi"));
      assert.equal(socket.sent.length, n0);
      assert.equal(session.flush({ reason: "pause" }), false);
      editText(session, (t) => { t.delete(t.length - 3, 3); t.insert(t.length, "式"); });
      session.setComposing(false);
      applyClientSync(socket.sent[n0], serverDoc);
      assert.equal(fragMd(serverFrag), "不是命令式");

      const n1 = socket.sent.length;
      session.setComposing(true);
      editText(session, (t) => t.insert(t.length, "ma"));
      const step1 = encoding.createEncoder();
      encoding.writeVarUint(step1, CHANNEL_BLOCK_YJS_MSG_SYNC);
      syncProtocol.writeSyncStep1(step1, serverDoc);
      socket.receiveBinary(encoding.toUint8Array(step1));
      assert.equal(socket.sent.length, n1);
      editText(session, (t) => { t.delete(t.length - 2, 2); t.insert(t.length, "吗"); });
      session.destroy({ drainFlush: true });
      for (let i = n1; i < socket.sent.length; i += 1) applyClientSync(socket.sent[i], serverDoc);
      assert.equal(fragMd(serverFrag), "不是命令式吗");
    } finally {
      session.destroy();
      serverDoc.destroy();
    }
  }

  // 2) bindInboundDeferGate defers remote AI sync + awareness and merges cleanly on flush
  {
    const { serverDoc, socket, session } = await openSyncedBlock("b-def", "原文");
    let rDoc = 0;
    let rAw = 0;
    session.doc.on("update", (_u, o) => { if (o === session) rDoc += 1; });
    session.awareness.on("change", (_c, o) => { if (o === session) rAw += 1; });
    const aiDoc = new Y.Doc();
    const aiAw = new awarenessProtocol.Awareness(aiDoc);
    aiAw.setLocalState({ user: { name: "codex:1", kind: "agent" } });
    try {
      let defer = true;
      session.bindInboundDeferGate(() => defer);
      const u0 = rDoc;
      const a0 = rAw;
      editText(session, (t) => t.insert(t.length, "，人类输入"));
      const sv = Y.encodeStateVector(serverDoc);
      serverDoc.transact(() => serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT).get(0).get(0).insert(0, "AI前缀："));
      socket.receiveBinary(encodePageSync((enc) => syncProtocol.writeUpdate(enc, Y.encodeStateAsUpdate(serverDoc, sv))));
      socket.receiveBinary(encodePageAwareness(awarenessProtocol.encodeAwarenessUpdate(aiAw, [aiDoc.clientID])));
      assert.deepEqual([rDoc, rAw, fragMd(session.fragment)], [u0, a0, "原文，人类输入"]);
      defer = false;
      session.flushDeferredInbound();
      assert.equal(fragMd(session.fragment), "AI前缀：原文，人类输入");
      assert.ok(rDoc > u0 && rAw > a0 && session.awareness.getStates().has(aiDoc.clientID));
    } finally {
      for (const x of [aiAw, aiDoc, serverDoc]) x.destroy();
      session.destroy({ drainFlush: false });
    }
  }

  // 3) Disjoint vs matching crdtEpoch on reconnect
  for (const disjoint of [true, false]) {
    const sDoc1 = makeServerDoc("第一段\n\nslogan");
    const sDoc2 = disjoint ? makeServerDoc("第一段\n\nslogan") : sDoc1;
    const events = [];
    const { session, sockets, sync } = makeReconnectSession(disjoint ? "ep-bad" : "ep-ok", 2);
    try {
      session.on((e) => events.push(e));
      session.start();
      await flushMicrotasks();
      sockets[0].open();
      sync(sockets[0], sDoc1, "ep-1");
      if (disjoint) editText(session, (t) => { t.delete(t.length - 6, 6); t.insert(t.length, "标题"); }, 1);
      sockets[0].close(disjoint ? 1006 : 1013);
      await flushMicrotasks(650);
      sockets[1].open();
      if (!disjoint) {
        let ime = true;
        session.bindComposingGate(() => ime);
        editText(session, (t) => t.insert(t.length, "，补充"));
        ime = false;
        session.flushPendingIfReady();
        session.setComposing(false);
        assert.equal(sockets[1].sent.length, 0);
      }
      sync(sockets[1], sDoc2, disjoint ? "ep-2" : "ep-1");
      if (disjoint) {
        assert.equal(sockets[1].sent.length, 0);
        assert.equal(session.fallback, true);
        assert.ok(events.some((e) => e.type === "fallback" && e.reason === "crdt_epoch_reset"));
        assert.equal(fragMd(session.fragment), "第一段\n\n标题");
      } else {
        assert.equal(fragMd(sDoc1.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT)), "第一段，补充\n\nslogan");
      }
    } finally {
      session.destroy({ drainFlush: false });
      sDoc1.destroy();
      if (sDoc2 !== sDoc1) sDoc2.destroy();
    }
  }

  // 3b) Offline + IME edits before reconnect must sync via SyncStep2 with zero premature update frames and zero pendingStructs
  {
    const sDoc = makeServerDoc("有病啊，从来都不需要");
    const { session, sockets } = makeReconnectSession("ep-gap-free", 1);
    try {
      session.start();
      await flushMicrotasks();
      sockets[0].open();
      sendNotice(sockets[0], { type: "session", channelId: "ch-1", blockId: "ep-gap-free", canEdit: true, entityVersion: 1, crdtEpoch: "ep-gap" });
      exchangeSync(sockets[0], sDoc);
      // Disconnect and type twice: first outside IME, second during IME composition.
      sockets[0].close(1013);
      editText(session, (t) => t.insert(t.length, "s"));
      session.setComposing(true);
      editText(session, (t) => t.insert(t.length, "ho"));
      session.setComposing(false);
      await flushMicrotasks(650);
      sockets[1].open();
      sendNotice(sockets[1], { type: "session", channelId: "ch-1", blockId: "ep-gap-free", canEdit: true, entityVersion: 1, crdtEpoch: "ep-gap" });
      // Before SyncStep1/SyncStep2 exchange, client must NOT send raw incremental messageYjsUpdate frames.
      const prematureUpdates = sockets[1].sent.filter((frame) => {
        const d = decoding.createDecoder(frame);
        return decoding.readVarUint(d) === CHANNEL_BLOCK_YJS_MSG_SYNC && decoding.readVarUint(d) === syncProtocol.messageYjsUpdate;
      });
      assert.equal(prematureUpdates.length, 0);
      exchangeSync(sockets[1], sDoc);
      assert.equal(Boolean(sDoc.store.pendingStructs || sDoc.store.pendingDs), false);
      assert.equal(fragMd(sDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT)), "有病啊，从来都不需要sho");
    } finally {
      session.destroy({ drainFlush: false });
      sDoc.destroy();
    }
  }

  // 4) flushDelete (closed/error/drop) + persistent listener survival across park()
  for (const mode of ["closed", "error", "drop"]) {
    const { serverDoc, socket, session } = await openSyncedBlock(`del-${mode}`, "Body");
    try {
      const res = session.flushDelete("blur");
      assert.equal(readFlush(socket.sent.at(-1)).commandId, res.commandId);
      if (mode === "drop") {
        session.destroy({ drainFlush: false });
        await assert.rejects(res.settled, /tombstone_unconfirmed/);
      } else {
        session.destroy({ drainFlush: true });
        if (mode === "closed") {
          sendNotice(socket, { type: "closed", reason: "recalled" });
          await res.settled;
          assert.equal(socket.readyState, 3);
        } else {
          sendNotice(socket, { type: "error", code: "forbidden", message: "Not allowed" });
          await assert.rejects(res.settled, /Not allowed/);
        }
      }
    } finally {
      session.destroy({ drainFlush: false });
      serverDoc.destroy();
    }
  }

  const { serverDoc, socket, session } = await openSyncedBlock("b-park", "旧");
  const persistent = [];
  const ephemeral = [];
  try {
    session.onPersistent((e) => { if (e.type === "committed") persistent.push(e); });
    session.on((e) => ephemeral.push(e.type));
    assert.equal(session.flush({ reason: "blur" }), true);
    session.park();
    sendNotice(socket, { type: "committed", body: "新", entityVersion: 4 });
    assert.deepEqual([ephemeral.length, persistent.length, session.hasPendingFlush], [0, 1, false]);
  } finally {
    session.destroy({ drainFlush: false });
    serverDoc.destroy();
  }
});

test("ChannelBlockYjsPool manages prewarm, 0-RTT reuse, LRU/close/scope eviction, and recovery metadata", async () => {
  const sockets = new Map();
  const docs = [];
  const sessions = [];
  const rejected = [];
  let tickets = 0;

  const pool = new ChannelBlockYjsPool({
    maxParked: 2,
    idleTtlMs: 60_000,
    onSessionRejected: (ev) => rejected.push(ev),
    createSession: (input) => {
      const s = new ChannelBlockYjsSession({
        ...input,
        requestTicket: async ({ blockId }) => { tickets += 1; return makeBlockTicket(blockId, { entityVersion: 3 }); },
        createSocket: () => { const sock = createFakeWebSocket(); sockets.set(input.blockId, sock); return sock; },
      });
      sessions.push(s);
      return s;
    },
  });

  const hydrate = (blockId, body) => {
    const doc = makeServerDoc(body);
    docs.push(doc);
    const sock = sockets.get(blockId);
    sock.open();
    sendNotice(sock, { type: "session", channelId: "ch-1", blockId, canEdit: true, entityVersion: 3, crdtEpoch: `ep-${blockId}` });
    exchangeSync(sock, doc);
    return sock;
  };

  try {
    pool.prewarm({ channelId: "ch-1", blockId: "b1", token: "tok", user: ALICE });
    await flushMicrotasks();
    const sock1 = hydrate("b1", "Prewarmed");
    const aw = sock1.sent.filter((f) => decoding.readVarUint(decoding.createDecoder(f)) === CHANNEL_BLOCK_YJS_MSG_AWARENESS).length;
    assert.deepEqual([tickets, pool.parkedSize, aw], [1, 1, 0]);

    const a1 = pool.acquire({ channelId: "ch-1", blockId: "b1", token: "tok", user: ALICE });
    assert.equal(a1.reused && a1.session.synced && a1.session.awareness.getLocalState()?.user?.name === "Alice", true);
    pool.release("ch-1", "b1", "tok", a1.session);
    assert.equal(a1.session.awareness.getLocalState(), null);

    pool.prewarm({ channelId: "ch-1", blockId: "b2", token: "tok", user: ALICE });
    await flushMicrotasks();
    assert.equal(tickets, 1);
    for (const id of ["b2", "b3"]) {
      const { session } = pool.acquire({ channelId: "ch-1", blockId: id, token: "tok", user: ALICE });
      pool.release("ch-1", id, "tok", session);
    }
    await flushMicrotasks();
    assert.deepEqual([pool.parkedSize, sock1.readyState], [2, 3]);

    const sock2 = hydrate("b2", "Two");
    const a2 = pool.acquire({ channelId: "ch-1", blockId: "b2", token: "tok", user: ALICE });
    assert.equal(a2.session.flush({ reason: "blur" }), true);
    pool.release("ch-1", "b2", "tok", a2.session);
    sendNotice(sock2, { type: "error", code: "block_streaming", message: "Streaming" });
    assert.equal(rejected.at(-1)?.code, "block_streaming");
    sendNotice(sock2, { type: "closed", reason: "deleted" });
    assert.equal(pool.parkedSize, 1);

    const sock3 = hydrate("b3", "ab字ef");
    const a3 = pool.acquire({ channelId: "ch-1", blockId: "b3", token: "tok", user: ALICE });
    assert.equal(a3.session.flush({ reason: "blur", recoveryOpIds: ["orph-1"] }), true);
    pool.release("ch-1", "b3", "tok", a3.session);
    pool.destroyAll({ drainFlush: true });
    sendNotice(sock3, {
      type: "error",
      code: "recovery_op_already_settled",
      message: "Settled",
      settledRecoveryOpIds: ["orph-1"],
      rejectedIncomingBody: "ab字ef新",
      currentBody: "ab字ef",
    });
    assert.equal(rejected.at(-1)?.rejectedIncomingBody, "ab字ef新");
    pool.setScope("ch-2", "tok");
    assert.equal(pool.parkedSize, 0);
  } finally {
    pool.destroyAll({ drainFlush: false });
    for (const s of sessions) s.destroy({ drainFlush: false });
    for (const d of docs) d.destroy();
  }

  // recordYjsRecoveryOp + removeYjsRecoveryOp metadata: anchors, deletedIds, hr, formatChanges, attrChanges, deletedChildren
  const rDocs = [];
  const track = (md) => {
    const doc = makeServerDoc(md);
    rDocs.push(doc);
    return { doc, frag: doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT), ops: doc.getMap("xmatrix_recovery_ops") };
  };
  const replaceXyz = (doc, frag, opId) => {
    doc.transact((tr) => {
      frag.delete(0, frag.length);
      const np = new Y.XmlElement("paragraph");
      const nt = new Y.XmlText();
      nt.insert(0, "xyz");
      np.insert(0, [nt]);
      frag.insert(0, [np]);
      assert.equal(recordYjsRecoveryOp(doc, frag, opId, 0, 3, "xyz", tr), true);
    });
  };
  try {
    const m = track("abc\n\nx字yz");
    assert.equal(recordYjsRecoveryOp(m.doc, m.frag, "op-p2", 4, 5, "字"), true);
    const rec = m.ops.get("op-p2");
    const sPos = Y.createAbsolutePositionFromRelativePosition(Y.decodeRelativePosition(Uint8Array.from(rec.startRel)), m.doc);
    const ePos = Y.createAbsolutePositionFromRelativePosition(Y.decodeRelativePosition(Uint8Array.from(rec.endRel)), m.doc);
    assert.equal(sPos.type.toString().slice(sPos.index, ePos.index), "字");
    removeYjsRecoveryOp(m.doc, "op-p2");
    assert.deepEqual(m.ops.get("op-p2"), { revoked: true });

    const r = track("abcde");
    r.doc.transact((tr) => {
      const t = r.frag.get(0).get(0);
      t.delete(1, 2);
      t.insert(1, "xy");
      assert.equal(recordYjsRecoveryOp(r.doc, r.frag, "op-rep", 1, 3, "xy", tr), true);
    });
    assert.equal(r.ops.get("op-rep").deletedIds[0][2], 2);
    r.doc.transact((tr) => {
      r.frag.delete(0, r.frag.length);
      r.frag.insert(0, [new Y.XmlElement("horizontal_rule")]);
      assert.equal(recordYjsRecoveryOp(r.doc, r.frag, "op-hr", 0, 0, "", tr), true);
    });
    assert.ok(r.ops.get("op-hr").createdRange[2] >= 1);

    const f = track("abcde");
    const tn = f.frag.get(0).get(0);
    f.doc.transact((tr) => { tn.format(1, 1, { strong: {} }); recordYjsRecoveryOp(f.doc, f.frag, "fa", 0, 5, "abcde", tr); });
    assert.deepEqual(f.ops.get("fa").formatChanges[0].slice(2, 5), [1, "strong", {}]);
    f.doc.transact((tr) => { tn.format(1, 1, { strong: null }); recordYjsRecoveryOp(f.doc, f.frag, "fd", 0, 0, "", tr); });
    assert.deepEqual(f.ops.get("fd").formatChanges[0].slice(2, 5), [1, "strong", null]);

    const h = track("## abc");
    const hn = h.frag.get(0);
    h.doc.transact(() => hn.setAttribute("level", 4));
    h.doc.transact((tr) => { hn.setAttribute("level", 3); recordYjsRecoveryOp(h.doc, h.frag, "hs", 0, 3, "abc", tr); });
    assert.deepEqual(h.ops.get("hs").attrChanges[0].slice(2, 7), ["level", true, 3, true, 4]);
    h.doc.transact((tr) => { hn.removeAttribute("level"); recordYjsRecoveryOp(h.doc, h.frag, "hr", 0, 0, "", tr); });
    assert.deepEqual([h.ops.get("hr").attrChanges[0][3], h.ops.get("hr").attrChanges[0][6]], [false, 3]);

    const p = track("abc");
    p.doc.transact(() => {
      const p2 = new Y.XmlElement("paragraph");
      const t2 = new Y.XmlText();
      t2.applyDelta([{ insert: "保留" }, { insert: "这一段", attributes: { strong: {} } }]);
      p2.insert(0, [t2]);
      p.frag.insert(1, [p2]);
    });
    replaceXyz(p.doc, p.frag, "p2");
    const p2Runs = p.ops.get("p2").deletedChildren.find((e) => e[4]?.children?.[0]?.runs?.some((x) => x[0] === "保留"))[4].children[0].runs;
    assert.ok(p2Runs.some((x) => x.length === 9 && Array.isArray(x[8]) && x[8][0] === "strong"));

    const tb = track("abc");
    tb.doc.transact(() => { const t = tb.frag.get(0).get(0); t.insert(1, "Y"); t.delete(2, 1); });
    replaceXyz(tb.doc, tb.frag, "tb");
    const tbRuns = tb.ops.get("tb").deletedChildren[0][4].children[0].runs;
    assert.ok(tbRuns.some((x) => x[0] === "" && x[5] === 1) && tbRuns.find((x) => x[0] === "Y")?.length === 8);

    const ah = track("## abc");
    ah.doc.transact(() => ah.frag.get(0).setAttribute("level", 3));
    replaceXyz(ah.doc, ah.frag, "ah");
    const chain = ah.ops.get("ah").deletedChildren[0][4].attrHistory.level;
    assert.deepEqual([chain.length, chain[0][2], chain[1][2], chain[1][3]], [2, true, false, 3]);
  } finally {
    for (const d of rDocs) d.destroy();
  }
});

test("documentViewFactory shares one socket, isolates outcomes, promotes tails, and handles auth/token rotation", async (t) => {
  const lastDocFlush = (sock) => readFlush(sock.sent.at(-1), parseChannelDocumentYjsFlushPayload);

  // 1) Shared socket across editable, readonly, tail, and outside sections
  {
    const blocks = ["a", "b", "protected"].map((blockId, i) => ({ blockId, entityVersion: i + 1, editable: i < 2 }));
    const ticket = makeDocTicket("c1", blocks);
    const socket = createFakeWebSocket();
    let calls = 0;
    const acquire = documentViewFactory(async () => { calls += 1; return ticket; });
    const views = ["a", "b", "protected", "", "outside"].map((blockId) =>
      acquire({ channelId: "c1", blockId, token: "test", user: ALICE, createSocket: () => socket }),
    );
    const closures = [];
    for (const v of views) v.on((e) => { if (e.type === "closed" || e.type === "fallback") closures.push([v.id, e.reason]); });
    const [first, second, locked, tail] = views;
    const server = makeWindowDoc(["a", "b", "protected", ""]);
    try {
      for (const v of views) v.start();
      await flushMicrotasks();
      socket.open();
      sendNotice(socket, { ...ticket, type: "session", crdtEpoch: "A" });
      exchangeSync(socket, server);
      assert.deepEqual([calls, closures], [1, [["protected", "section_readonly"], ["outside", "lineage_reset"]]]);
      assert.equal(locked.synced || locked.flush({}), false);
      first.bindComposingGate(() => true);
      assert.equal(second.flush({}), false);
      first.bindComposingGate(null);
      prosemirrorToYXmlFragment(markdownToPageDoc("new text"), tail.fragment);
      const res = tail.append(false, "pause");
      const pl = lastDocFlush(socket);
      const fresh = { blockId: "fresh", entityVersion: 1 };
      sendNotice(socket, docCommit(pl.opId, [...blocks, fresh], [{ ...fresh, body: "new text" }], 43, { channelId: "c1" }));
      assert.equal((await res).blockId, "fresh");
      first.destroy();
      assert.equal(socket.closed, false);
      sendNotice(socket, { type: "closed", reason: "forbidden" });
      assert.equal(socket.closed && !second.synced, true);
    } finally {
      for (const v of views) v.destroy();
      server.destroy();
    }
  }

  const withTail = async (epoch, run) => {
    const ticket = makeDocTicket("c-err", [{ blockId: "a", entityVersion: 1, editable: true }]);
    const socket = createFakeWebSocket();
    const reconnect = createFakeWebSocket();
    const server = makeWindowDoc(["a", ""]);
    const acquire = documentViewFactory(async () => ticket);
    const tail = acquire({ channelId: "c-err", blockId: "", token: "t", user: ALICE, createSocket: () => (socket.closed ? reconnect : socket) });
    const edit = acquire({ channelId: "c-err", blockId: "a", token: "t", user: ALICE, createSocket: () => socket });
    const events = [];
    tail.on((ev) => events.push(ev));
    try {
      tail.start();
      await flushMicrotasks();
      socket.open();
      sendNotice(socket, { ...ticket, type: "session", crdtEpoch: epoch });
      exchangeSync(socket, server);
      await run({ socket, reconnect, ticket, server, tail, edit, events });
    } finally {
      edit.destroy({ drainFlush: false });
      tail.destroy({ drainFlush: false });
      server.destroy();
    }
  };

  // 2) Same-revision append + delayed external_sync header ordering
  await withTail("same-rev", async ({ socket, tail, ticket, events }) => {
    const app = { blockId: "new", entityVersion: 1, editable: true };
    const save = tail.append(false, "submit");
    const ack = encodeNotice(docCommit(lastDocFlush(socket).opId, [...ticket.blocks, app], [{ ...app, body: "added" }], 42, { appendedBlockId: "new" }));
    socket.receiveBinary(ack);
    socket.receiveBinary(ack);
    assert.equal((await save).blockId, "new");
    assert.equal(events.filter((e) => e.type === "committed").length, 1);
  });

  // 2a) Caller-known clientMessageId as append opId suppresses real-time timeline row before committed ack arrives
  await withTail("preflight-suppress", async ({ socket, tail, ticket }) => {
    const clientMessageId = "11111111-2222-4333-8444-555555555555";
    const suppressedIds = new Set([clientMessageId]);
    const save = tail.append(true, "shortcut", clientMessageId);
    const flush = lastDocFlush(socket);
    assert.equal(flush.opId, clientMessageId);
    assert.equal(flush.mode, "append");
    assert.equal(flush.launch, true);
    // Simulate Runtime Cell WS delivering the new summon row before the Document WS committed notice arrives.
    const incomingRow = { id: `msg:${clientMessageId}`, messageId: clientMessageId, body: "@antigravity" };
    assert.equal(isTimelineItemSuppressedByLiveInsert(incomingRow, suppressedIds), true);
    const split = splitLiveTailRows([{ id: "msg:a", messageId: "a", body: "Earlier" }, incomingRow], suppressedIds);
    assert.deepEqual(split.items.map((row) => row.messageId), ["a"]);
    assert.equal(split.editorIndex, 1);
    const app = { blockId: clientMessageId, entityVersion: 1, editable: true };
    sendNotice(socket, docCommit(clientMessageId, [...ticket.blocks, app], [{ ...app, body: "@antigravity" }], 43, { appendedBlockId: clientMessageId }));
    assert.equal((await save).blockId, clientMessageId);
  });

  await withTail("delayed", async ({ socket, edit, ticket }) => {
    const hist = [];
    edit.onPersistent((e) => hist.push(e.type));
    assert.ok(edit.flush({ commandId: "save" }));
    const blocks = [{ ...ticket.blocks[0], entityVersion: 2 }];
    sendNotice(socket, { ...ticket, type: "external_sync", blocks, contentRevision: 44 });
    sendNotice(socket, docCommit("save", blocks, [{ blockId: "a", body: "saved", entityVersion: 2 }]));
    assert.deepEqual(hist, ["external_sync", "committed", "flush_confirmed"]);
    assert.ok(edit.flush({ commandId: "next" }));
    assert.equal(lastDocFlush(socket).expectedContentRevision, 44);
  });

  // 2b) XMATRIX-WEB-1X: external_sync before initial Yjs sync keeps synced=false until ready,
  // and external_sync that revokes/removes a section emits only the terminal event (never a trailing external_sync).
  {
    const ticket = makeDocTicket("c-pre", [{ blockId: "a", entityVersion: 1, editable: true }, { blockId: "b", entityVersion: 1, editable: true }], 10);
    const socket = createFakeWebSocket();
    const server = makeWindowDoc(["a", "b"]);
    const acquire = documentViewFactory(async () => ticket);
    const viewA = acquire({ channelId: "c-pre", blockId: "a", token: "t", user: ALICE, createSocket: () => socket });
    const viewB = acquire({ channelId: "c-pre", blockId: "b", token: "t", user: ALICE, createSocket: () => socket });
    const eventsA = [];
    const eventsB = [];
    viewA.on((e) => eventsA.push([e.type, e.reason ?? null, viewA.synced]));
    viewB.on((e) => eventsB.push([e.type, e.reason ?? null, viewB.synced]));
    try {
      viewA.start();
      viewB.start();
      await flushMicrotasks();
      socket.open();
      sendNotice(socket, { ...ticket, type: "session", crdtEpoch: "pre-sync" });
      // Arrive before exchangeSync: viewA stays unsynchronized (synced === false), while viewB turns read-only and must not get a trailing external_sync.
      sendNotice(socket, {
        ...ticket,
        type: "external_sync",
        blocks: [{ blockId: "a", entityVersion: 2, editable: true }, { blockId: "b", entityVersion: 2, editable: false }],
        contentRevision: 11,
      });
      assert.deepEqual(eventsA.filter(([type]) => type !== "status"), [["external_sync", null, false]]);
      assert.deepEqual(eventsB.filter(([type]) => type !== "status"), [["closed", "section_readonly", false]]);
      assert.equal(viewA.entityVersion, 2);
      assert.throws(() => viewA.fragment, /Document section not synchronized/);
      exchangeSync(socket, server);
      assert.equal(viewA.synced, true);
      assert.ok(viewA.fragment);
    } finally {
      viewA.destroy({ drainFlush: false });
      viewB.destroy({ drainFlush: false });
      server.destroy();
    }
  }

  // 3) Drain unconfirmed once across offline/timeout/disconnect
  for (const mode of ["offline", "timeout", "disconnect"]) {
    await t.test(`drain (${mode})`, async (st) => {
      await withTail("drain", async ({ socket, edit, tail }) => {
        st.mock.timers.enable({ apis: ["setTimeout"] });
        const errors = [];
        edit.onPersistent((e) => { if (e.type === "error") errors.push([e.opId, e.code]); });
        assert.ok(edit.flush({ commandId: "drained" }));
        if (mode === "offline") socket.close(1013);
        edit.destroy();
        tail.destroy({ drainFlush: true });
        if (mode === "timeout") st.mock.timers.tick(5000);
        if (mode === "disconnect") socket.close(1013);
        st.mock.timers.tick(30000);
        assert.deepEqual(errors, [["drained", "document_unconfirmed"]]);
      });
    });
  }

  // 4) Concurrent outcomes isolation + reconnect unknown outcome + revision_conflict vs invalid_flush
  for (const errFirst of [true, false]) {
    await withTail("conc", async ({ socket, tail, edit, events }) => {
      const errs = [];
      edit.on((e) => { if (e.type === "error") errs.push(e.code); });
      prosemirrorToYXmlFragment(markdownToPageDoc("draft"), edit.fragment);
      assert.ok(edit.flush({ reason: "pause" }));
      const a = lastDocFlush(socket);
      prosemirrorToYXmlFragment(markdownToPageDoc("second"), tail.fragment);
      const pending = tail.append(false, "submit");
      const b = lastDocFlush(socket);
      prosemirrorToYXmlFragment(markdownToPageDoc("newer"), edit.fragment);
      const fail = () => sendNotice(socket, flushErr(a.opId, "commit_failed"));
      const ok = () => sendNotice(
        socket,
        docCommit(
          b.opId,
          [{ blockId: "a", editable: true, entityVersion: 1 }, { blockId: "fresh", editable: true, entityVersion: 1 }],
          [{ blockId: "fresh", body: "second", entityVersion: 1 }],
        ),
      );
      (errFirst ? fail : ok)();
      (errFirst ? ok : fail)();
      assert.equal((await pending).blockId, "fresh");
      assert.deepEqual([errs, events.filter((e) => e.type === "committed").length, fragMd(edit.fragment)], [["commit_failed"], 1, "newer"]);
    });
  }

  await withTail("lost", async ({ socket, reconnect, ticket, server, tail, edit, events }) => {
    const p1 = tail.append(true, "submit");
    const id = lastDocFlush(socket).opId;
    socket.close(1013);
    await flushMicrotasks(700);
    reconnect.open();
    sendNotice(reconnect, { ...ticket, type: "session", crdtEpoch: "lost" });
    exchangeSync(reconnect, server);
    assert.ok(edit.flush({ reason: "pause" }));
    sendNotice(reconnect, flushErr(id, "revision_conflict", { outcome: "unknown" }));
    await assert.rejects(p1, /not confirmed/);
    sendNotice(reconnect, { type: "closed", reason: "forbidden" });
    assert.equal(events.at(-1).reason, "forbidden");
  });

  await withTail("E1", async ({ socket, tail }) => {
    const p1 = tail.append(true, "submit");
    sendNotice(socket, flushErr(lastDocFlush(socket).opId, "revision_conflict", { contentRevision: 42 }));
    await assert.rejects(p1, (err) => err instanceof XMatrixApiError && err.status === 409 && describeError(err, "Fail")?.retryable === true);
    const p2 = tail.append(false, "pause");
    sendNotice(socket, flushErr(lastDocFlush(socket).opId, "invalid_flush"));
    await assert.rejects(p2, (err) => !(err instanceof XMatrixApiError) && err.code === "invalid_flush");
  });

  // 5) Tail promotion (immediate + deferred sync) + 401/403 + rotated token isolation
  for (const deferSync of [false, true]) {
    await withTail(deferSync ? "E4" : "E3", async ({ socket, server, tail }) => {
      const id = deferSync ? "fresh-deferred" : "fresh";
      prosemirrorToYXmlFragment(markdownToPageDoc("lead"), tail.fragment);
      const app = tail.append(false, "pause");
      const pl = lastDocFlush(socket);
      if (deferSync) tail.bindInboundDeferGate(() => true);
      const root = server.getXmlFragment("prosemirror");
      const sv = Y.encodeStateVector(server);
      server.transact(() => root.get(root.length - 1).setAttribute("blockId", id));
      const enc = encoding.createEncoder();
      encoding.writeVarUint(enc, 0);
      syncProtocol.writeUpdate(enc, Y.encodeStateAsUpdate(server, sv));
      socket.receiveBinary(encoding.toUint8Array(enc));
      const nextBlocks = [{ blockId: "a", entityVersion: 1, editable: true }, { blockId: id, entityVersion: 1, editable: true }];
      sendNotice(socket, docCommit(pl.opId, nextBlocks, [{ blockId: id, body: "lead", entityVersion: 1 }]));
      assert.equal((await app).blockId, id);
      assert.deepEqual([tail.id, tail.canPark(), tail.synced, tail.flush({ reason: "pause" })], [id, false, true, true]);
      assert.equal(lastDocFlush(socket).mode, "edit");
      if (deferSync) tail.bindInboundDeferGate(null);
    });
  }

  for (const [status, reason] of [[401, "not_authenticated"], [403, "forbidden"]]) {
    const acquireErr = documentViewFactory(async () => {
      throw Object.assign(new Error(), { status });
    });
    const view = acquireErr({ channelId: "flow", blockId: "", token: "t", user: ALICE });
    const evs = [];
    view.on((e) => evs.push(e));
    view.start();
    await flushMicrotasks();
    assert.deepEqual(evs, [{ type: "closed", reason }]);
    view.destroy();
  }

  {
    const ticket = makeDocTicket("c-tok", [{ blockId: "a", entityVersion: 1, editable: true }, { blockId: "b", entityVersion: 1, editable: true }], 7);
    const sockA = createFakeWebSocket();
    const sockB = createFakeWebSocket();
    const server = makeWindowDoc(["a", "b"]);
    const acquire = documentViewFactory(async () => ticket);
    const v1 = acquire({ channelId: "c-tok", blockId: "a", token: "t1", user: ALICE, createSocket: () => sockA });
    const v2 = acquire({ channelId: "c-tok", blockId: "b", token: "t2", user: ALICE, createSocket: () => sockB });
    try {
      for (const [v, s, ep] of [[v1, sockA, "E1"], [v2, sockB, "E2"]]) {
        v.start();
        await flushMicrotasks();
        s.open();
        sendNotice(s, { ...ticket, type: "session", crdtEpoch: ep });
        exchangeSync(s, server);
      }
      assert.notEqual(v1.fragment.doc, v2.fragment.doc);
      v1.destroy();
      assert.equal(sockA.closed && !sockB.closed, true);
    } finally {
      v1.destroy();
      v2.destroy();
      server.destroy();
    }
  }
});

test("channel-block-stream-store preserves monotonic deltas, handoffs, in-place edits, reconnects, and voice JSON hiding", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { store, drain } = makeSyncStore();
  store.focus("ch-1");

  // 1) Sync first-visible + coalesce + terminal flush + commit orders A & B
  store.receive(stateFrame("b1", 0, 1, "streaming", { body: "", from: AGENT_FROM, placement: { underMessageId: "m-1" } }));
  assert.equal(store.entry("b1"), undefined);
  store.receive(stateFrame("b1", 0, 2, "streaming", { baseLiveRev: 1, append: "Hello" }));
  const ref = store.newBlocks();
  store.receive(stateFrame("b1", 0, 3, "streaming", { baseLiveRev: 2, append: " world" }));
  assert.equal(store.entry("b1")?.body, "Hello");
  drain();
  assert.equal(store.newBlocks(), ref);
  store.receive(stateFrame("b1", 1, 0, "persisted", { body: "Hello world" }));
  store.committed({ messageId: "b1", channelId: "ch-1", body: "Hello world", from: AGENT_FROM, sentAt: "2026-12-07T12:00:01Z", entityVersion: 1 });
  assert.deepEqual(store.newBlocks(), []);

  store.receive(stateFrame("b2", 0, 1, "streaming", { body: "Early", from: AGENT_FROM }));
  store.committed({ messageId: "b2", channelId: "ch-1", body: "Committed", from: AGENT_FROM, sentAt: "2026-12-07T12:00:01Z", entityVersion: 1 });
  store.receive(stateFrame("b2", 0, 99, "streaming", { body: "Stale" }));
  drain();
  assert.equal(store.entry("b2")?.body, "Committed");

  // 2) Early edit with/without checkpoint + versioned/unversioned in-place edits + stale history
  for (const cp of [true, false]) {
    const id = cp ? "e-cp" : "e-nocp";
    store.receive(stateFrame(id, 0, 1, "streaming", { body: "First", from: AGENT_FROM, placement: { underMessageId: "p" } }));
    if (cp) store.receive(stateFrame(id, 1, 0, "persisted", { body: "First" }));
    store.receive(stateFrame(id, 1, 1, "streaming", { body: "Second" }));
    store.receive(stateFrame(id, 1, 2, "streaming", { baseLiveRev: 1, append: " draft" }));
    drain();
    const [prov] = blockStreamNewMessages(store.newBlocks().filter((r) => r.blockId === id), "ch-1", [], undefined);
    const hist = { ...prov, body: "First", entityVersion: 1 };
    store.committed(hist);
    assert.deepEqual(resolveBlockStreamProjection(store.entry(id), hist).view, { text: "Second draft", streaming: true });
  }

  store.receive(stateFrame("m2", 2, 1, "streaming", { body: "Step 1" }));
  store.receive(stateFrame("m2", 2, 2, "streaming", { baseLiveRev: 1, append: " -> 2" }));
  drain();
  assert.equal(store.isStreaming("m2", 2), true);
  store.reconcileHistory("ch-1", [{ messageId: "m2", channelId: "ch-1", body: "Old", from: AGENT_FROM, sentAt: "2026-12-07T12:00:00Z", entityVersion: 2 }]);
  assert.equal(store.entry("m2")?.awaitingHistorySync, true);
  store.receive(stateFrame("m2", 3, 0, "persisted", { body: "Final" }));
  assert.equal(resolveBlockStreamProjection(store.entry("m2"), { body: "Old", entityVersion: 2 }).persistedOverlayBody, "Final");
  assert.equal(resolveBlockStreamProjection(store.entry("m2"), { body: "", entityVersion: 2, localSave: "saving" }).view, undefined);
  assert.equal(resolveBlockStreamView(store.entry("m2"), 3), undefined);

  const v1 = { messageId: "mv1", channelId: "ch-1", body: "v1", from: AGENT_FROM, sentAt: "2026-12-07T12:00:00Z" };
  store.receive(stateFrame("mv1", 0, 1, "streaming", { body: "v1", from: AGENT_FROM }));
  store.committed(v1);
  store.receive(stateFrame("mv1", 1, 1, "streaming", { body: "v2 " }));
  store.receive(stateFrame("mv1", 2, 0, "persisted", { body: "v2 final" }));
  store.reconcileHistory("ch-1", [v1]);
  assert.deepEqual(resolveBlockStreamView(store.entry("mv1"), undefined), { text: "v2 final", streaming: false });
  store.committed({ ...v1, body: "v2 final", editedAt: "2026-12-07T12:00:05Z", entityVersion: 2 });
  assert.equal(resolveBlockStreamView(store.entry("mv1"), 2), undefined);

  // 3) Gaps, aborts, prefix guard, suspend/redial/keyframe heal, voice end_call JSON, and channelLive
  store.receive(stateFrame("bg", 0, 1, "streaming", { body: "Alpha", from: AGENT_FROM }));
  store.receive(stateFrame("bg", 0, 4, "streaming", { baseLiveRev: 3, append: " BAD" }));
  store.receive(stateFrame("bg", 0, 5, "abandoned"));
  store.receive(stateFrame("bg", 0, 2, "streaming", { body: "Zombie" }));
  assert.equal(resolveBlockStreamView(store.entry("bg"), undefined), undefined);

  store.receive(stateFrame("rep", 0, 1, "streaming", { body: "Still here", from: AGENT_FROM }));
  store.receive(stateFrame("ip", 3, 1, "streaming", { body: "In progress" }));
  drain();
  store.suspend();
  store.suspend();
  store.focus("ch-1");
  for (const [rev, body] of [[2, ""], [4, "Still"], [6, "Other"]]) {
    store.receive(stateFrame("rep", 0, rev, "streaming", { body }));
    store.receive(stateFrame("rep", 0, rev + 1, "streaming", { baseLiveRev: rev, append: " bad" }));
    drain();
    assert.equal(store.entry("rep").body, "Still here");
  }
  store.receive(stateFrame("rep", 0, 8, "streaming", { body: "Still here!" }));
  drain();
  t.mock.timers.tick(3_600_000);
  assert.deepEqual([store.entry("rep").body, store.entry("ip").body], ["Still here!", "In progress"]);

  const voice = JSON.stringify({
    voiceAction: { kind: "end_call", callId: "11111111-1111-4111-8111-111111111111", handoffId: "22222222-2222-4222-8222-222222222222" },
    goodbye: "好的，拜拜！",
  });
  const sp = voice.indexOf("好的，拜拜！");
  store.receive(stateFrame("bv", 0, 1, "streaming", { body: "{", from: AGENT_FROM, since: 100 }));
  store.receive(stateFrame("bv", 0, 2, "streaming", { baseLiveRev: 1, append: voice.slice(1, sp) }));
  drain();
  assert.equal(resolveBlockStreamView(store.entry("bv"), undefined), undefined);
  store.receive(stateFrame("bv", 0, 3, "streaming", { baseLiveRev: 2, append: "好的，" }));
  assert.deepEqual(resolveBlockStreamView(store.entry("bv"), undefined), { text: "好的，", streaming: true });
  store.receive(stateFrame("bv", 0, 4, "streaming", { baseLiveRev: 3, append: voice.slice(sp + 3) }));
  drain();
  assert.deepEqual(resolveBlockStreamView(store.entry("bv"), undefined), { text: "好的，拜拜！", streaming: true });
  store.receive(stateFrame("bj", 0, 1, "streaming", { body: '{"', from: AGENT_FROM, since: 200 }));
  store.receive(stateFrame("bj", 0, 2, "streaming", { baseLiveRev: 1, append: 'status":"ok"}' }));
  assert.deepEqual(resolveBlockStreamView(store.entry("bj"), undefined), { text: '{"status":"ok"}', streaming: true });
  store.receive(stateFrame("mx", 2, 1, "streaming", { body: "{" }));
  drain();
  assert.deepEqual(resolveBlockStreamView(store.entry("mx"), 2), { text: "{", streaming: true });

  const scheduled = [];
  const live = createChannelLive({ schedule: (fn) => { scheduled.push(fn); return () => {}; } });
  const ws = { readyState: 1, send: () => {} };
  live.focused(ws, "ch-1");
  live.blockStream.receive(stateFrame("b-mid", 0, 1, "streaming", {
    body: "Under m-1",
    from: AGENT_FROM,
    placement: { underMessageId: "m-1" },
    since: Date.parse("2026-12-07T12:05:00Z"),
  }));
  while (scheduled.length > 0) scheduled.shift()();
  const hist = [
    { messageId: "m-1", channelId: "ch-1", body: "1", from: HUMAN_FROM, sentAt: "2026-12-07T12:01:00Z", sequence: 1 },
    { messageId: "m-2", channelId: "ch-1", body: "2", from: HUMAN_FROM, sentAt: "2026-12-07T12:02:00Z", sequence: 2 },
  ];
  const synth = blockStreamNewMessages(live.blockStream.newBlocks(), "ch-1", hist, new Map());
  const ch = { id: "ch-1", spaceId: "sp-1", name: "doc", presence: { channelId: "ch-1", humans: new Map(), instances: new Map() } };
  assert.deepEqual(buildTimeline([...hist, ...synth], ch, [ch]).map((i) => i.messageId), ["m-1", "b-mid", "m-2"]);
  live.socketDown();
  assert.equal(live.blockStream.entry("b-mid")?.body, "Under m-1");
  live.focused(ws, "ch-2");
  assert.deepEqual(live.blockStream.newBlocks(), []);
});

test("slow-network background CRDT auto-merge preserves window across appends, retries edit conflicts, and plans 3-way merges", async () => {
  // 1) Reconnect with appended tail block does not trigger lineage_reset and auto-re-flushes pending edit.
  const baseBlocks = [{ blockId: "a", entityVersion: 1, editable: true }];
  const baseTicket = makeDocTicket("ch-slow", baseBlocks, 10);
  let ticketCalls = 0;
  const sock1 = createFakeWebSocket();
  const sock2 = createFakeWebSocket();
  const sock3 = createFakeWebSocket();
  const server = makeWindowDoc(["a"]);
  const acquire = documentViewFactory(async () => {
    ticketCalls += 1;
    if (ticketCalls === 1) return baseTicket;
    if (ticketCalls === 2) return makeDocTicket("ch-slow", [...baseBlocks, { blockId: "b-new", entityVersion: 1, editable: true }], 11);
    return makeDocTicket("ch-slow", baseBlocks, 16);
  });
  let socketIndex = 0;
  const view = acquire({
    channelId: "ch-slow",
    blockId: "a",
    token: "tok",
    user: ALICE,
    createSocket: () => {
      socketIndex += 1;
      return socketIndex === 1 ? sock1 : socketIndex === 2 ? sock2 : sock3;
    },
  });
  const evs = [];
  view.onPersistent((e) => evs.push(e));
  const docFlushes = (sock) => sock.sent
    .map((frame) => {
      const dec = decoding.createDecoder(frame);
      if (decoding.readVarUint(dec) !== CHANNEL_BLOCK_YJS_MSG_FLUSH) return null;
      return parseChannelDocumentYjsFlushPayload(JSON.parse(decoding.readVarString(dec)));
    })
    .filter(Boolean);
  try {
    view.start();
    await flushMicrotasks();
    sock1.open();
    sendNotice(sock1, { ...baseTicket, type: "session", crdtEpoch: "e1" });
    exchangeSync(sock1, server);
    assert.ok(view.flush({ commandId: "ed-1", reason: "pause" }));
    // Simulate slow-network disconnect before server ack.
    sock1.close(1013);
    await flushMicrotasks(700);
    assert.equal(evs.some((e) => e.type === "fallback"), false);
    sock2.open();
    sendNotice(sock2, { ...baseTicket, contentRevision: 11, type: "session", crdtEpoch: "e1" });
    exchangeSync(sock2, server);
    // Pending edit flush must be automatically re-submitted with refreshed revision 11.
    const flushes2 = docFlushes(sock2);
    assert.equal(flushes2.length, 1);
    assert.equal(flushes2[0].opId, "ed-1");
    assert.equal(flushes2[0].expectedContentRevision, 11);

    // 2) Pending edit flush receiving revision_conflict auto-retries with updated revision instead of emitting error.
    sendNotice(sock2, flushErr("ed-1", "revision_conflict", { contentRevision: 12 }));
    const flushesAfterRetry = docFlushes(sock2);
    assert.equal(flushesAfterRetry.length, 2);
    assert.equal(flushesAfterRetry[1].expectedContentRevision, 12);
    assert.equal(evs.some((e) => e.type === "error"), false);
    sendNotice(sock2, docCommit("ed-1", baseBlocks, [{ blockId: "a", body: "a", entityVersion: 2 }], 13, { channelId: "ch-slow" }));
    assert.equal(evs.some((e) => e.type === "flush_confirmed"), true);

    // 2b) Incremental external_sync adding an Agent block and removing another keeps active editor synced without fallback.
    const fragBefore = view.fragment;
    const svBefore = Y.encodeStateVector(server);
    server.transact(() => {
      const root = server.getXmlFragment("prosemirror");
      const added = new Y.XmlElement("section");
      added.setAttribute("blockId", "agent-reply");
      root.insert(root.length, [added]);
      const addedDoc = new Y.XmlElement("doc");
      added.insert(0, [addedDoc]);
      prosemirrorToYXmlFragment(markdownToPageDoc("Agent reply"), addedDoc);
    });
    sock2.receiveBinary(encodePageSync((enc) => syncProtocol.writeUpdate(enc, Y.encodeStateAsUpdate(server, svBefore))));
    sendNotice(sock2, {
      type: "external_sync",
      channelId: "ch-slow",
      contentRevision: 14,
      blocks: [...baseBlocks, { blockId: "agent-reply", entityVersion: 1, editable: true }],
      authorLabel: "antigravity:2",
      hadConflict: false,
    });
    assert.equal(view.synced, true);
    assert.equal(view.fragment, fragBefore);
    assert.equal(evs.some((e) => e.type === "fallback" || e.type === "closed"), false);
    // Newly synced section is immediately acquirable on the same window socket without reconnecting.
    const addedView = acquire({
      channelId: "ch-slow",
      blockId: "agent-reply",
      token: "tok",
      user: ALICE,
      createSocket: () => { throw new Error("should reuse live window socket"); },
    });
    const addedEvents = [];
    addedView.onPersistent((e) => addedEvents.push(e));
    addedView.start();
    assert.equal(addedView.synced, true);
    assert.equal(fragMd(addedView.fragment), "Agent reply");
    const addedFragBefore = addedView.fragment;
    // Reordering blocks via external_sync preserves both active sections' Yjs identities with zero fallback.
    sendNotice(sock2, {
      type: "external_sync",
      channelId: "ch-slow",
      contentRevision: 15,
      blocks: [{ blockId: "agent-reply", entityVersion: 1, editable: true }, ...baseBlocks],
      authorLabel: "antigravity:2",
      hadConflict: false,
    });
    assert.equal(view.synced, true);
    assert.equal(addedView.synced, true);
    assert.equal(view.fragment, fragBefore);
    assert.equal(addedView.fragment, addedFragBefore);
    // Reconnecting when agent-reply disappears invalidates only addedView and keeps sibling view live.
    sock2.close(1013);
    await flushMicrotasks(700);
    assert.equal(addedEvents.some((e) => e.type === "fallback"), true);
    assert.equal(evs.some((e) => e.type === "fallback" || e.type === "closed"), false);
    sock3.open();
    sendNotice(sock3, { ...baseTicket, contentRevision: 16, type: "session", crdtEpoch: "e1" });
    exchangeSync(sock3, server);
    assert.equal(view.synced, true);
    assert.equal(view.fragment, fragBefore);
    addedView.destroy();
  } finally {
    view.destroy();
    server.destroy();
  }

  // 3) Pure background auto-sync planner merges recoverable failures, acknowledges converged/recalled, skips terminal errors & in-flight.
  assert.equal(nextAutoSyncDelayMs(0), 1500);
  assert.equal(nextAutoSyncDelayMs(99), 30000);
  assert.deepEqual(
    ["temporary", "conflict", "unconfirmed", "merge", undefined, "denied", "invalid", "files"].map(isAutoMergeableFlowFailure),
    [true, true, true, true, true, false, false, false],
  );
  const remoteRows = [
    { messageId: "m-merge", channelId: "ch-1", body: "Alpha\n\nBeta peer", from: HUMAN_FROM, sentAt: "2026-12-22T00:00:00Z", sequence: 1 },
    { messageId: "m-same", channelId: "ch-1", body: "Already converged", from: HUMAN_FROM, sentAt: "2026-12-22T00:00:01Z", sequence: 2 },
    { messageId: "m-recalled", channelId: "ch-1", body: "Gone", recalledAt: "2026-12-22T00:00:02Z", from: HUMAN_FROM, sentAt: "2026-12-22T00:00:02Z", sequence: 3 },
    { messageId: "m-denied", channelId: "ch-1", body: "Locked", from: HUMAN_FROM, sentAt: "2026-12-22T00:00:03Z", sequence: 4 },
    { messageId: "m-inflight", channelId: "ch-1", body: "Busy", from: HUMAN_FROM, sentAt: "2026-12-22T00:00:04Z", sequence: 5 },
  ];
  const steps = planFlowAutoSyncBatch(
    [
      { channelId: "ch-1", messageId: "m-merge", body: "Alpha local\n\nBeta", baseBody: "Alpha\n\nBeta", status: "failed", failure: "conflict", savedAt: 1 },
      { channelId: "ch-1", messageId: "m-same", body: "Already converged", baseBody: "Old", status: "failed", failure: "temporary", savedAt: 2 },
      { channelId: "ch-1", messageId: "m-recalled", body: "Edit", baseBody: "Gone", status: "failed", failure: "unconfirmed", savedAt: 3 },
      { channelId: "ch-1", messageId: "m-denied", body: "Try", baseBody: "Locked", status: "failed", failure: "denied", savedAt: 4 },
      { channelId: "ch-1", messageId: "m-inflight", body: "Busy local", baseBody: "Busy", status: "failed", failure: "merge", savedAt: 5 },
    ],
    () => remoteRows,
    new Set(["ch-1\u0000m-inflight"]),
  );
  assert.equal(steps.length, 3);
  assert.equal(steps[0].action, "sync");
  assert.equal(steps[0].change.messageId, "m-merge");
  assert.equal(steps[0].mergedBody, "Alpha local\n\nBeta peer");
  assert.equal(steps[0].baseBody, "Alpha\n\nBeta peer");
  assert.deepEqual(
    steps.slice(1).map((s) => [s.action, s.change.messageId]),
    [["acknowledge", "m-same"], ["acknowledge", "m-recalled"]],
  );

  // 4) Reconnect SYNC frame arriving before session notice is buffered & replayed after epoch check,
  // and IME-deferred SyncStep1 reply sends minimal delta against server state vector on settle.
  {
    const ticket = makeDocTicket("ch-epoch-buf", [{ blockId: "a", entityVersion: 1, editable: true }], 20);
    const sock1 = createFakeWebSocket();
    const sock2 = createFakeWebSocket();
    const server = makeWindowDoc(["a"]);
    let sockIdx = 0;
    const acquire = documentViewFactory(async () => ticket);
    const view = acquire({
      channelId: "ch-epoch-buf",
      blockId: "a",
      token: "tok",
      user: ALICE,
      createSocket: () => (++sockIdx === 1 ? sock1 : sock2),
    });
    try {
      view.start();
      await flushMicrotasks();
      sock1.open();
      sendNotice(sock1, { ...ticket, type: "session", crdtEpoch: "ep-1" });
      exchangeSync(sock1, server);
      assert.equal(view.synced, true);

      // Disconnect, edit locally while composing, then reconnect where SyncStep1 arrives BEFORE session notice.
      sock1.close(1013);
      await flushMicrotasks(700);
      view.bindComposingGate(() => true);
      prosemirrorToYXmlFragment(markdownToPageDoc("半截输入"), view.fragment);
      sock2.open();
      const serverStep1 = encodePageSync((enc) => syncProtocol.writeSyncStep1(enc, server));
      sock2.receiveBinary(serverStep1);
      sendNotice(sock2, { ...ticket, type: "session", crdtEpoch: "ep-1" });
      exchangeSync(sock2, server);
      assert.equal(view.synced, true);
      // While composing, local update is still deferred; releasing composition flushes minimal diff and merges into server.
      view.bindComposingGate(null);
      exchangeSync(sock2, server);
      const serverSecA = server.getXmlFragment("prosemirror").get(0).get(0);
      assert.equal(fragMd(serverSecA), "半截输入");
    } finally {
      view.destroy();
      server.destroy();
    }
  }
});
