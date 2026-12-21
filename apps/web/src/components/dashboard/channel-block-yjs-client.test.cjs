const assert = require("node:assert/strict");
const { test } = require("node:test");
const path = require("node:path");
const { installTypeScriptRequire } = require("./typescript-require.cjs");

installTypeScriptRequire({
  alias: {
    "@/": path.resolve(__dirname, "../.."),
  },
});

const decoding = require("lib0/decoding");
const encoding = require("lib0/encoding");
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
} = require("@xmatrix/protocol");
const {
  markdownToPageDoc,
  pageDocToMarkdown,
  pageSchema,
} = require("@xmatrix/protocol/page-document");
const {
  prosemirrorToYXmlFragment,
  ySyncPluginKey,
  yXmlFragmentToProsemirrorJSON,
} = require("y-prosemirror");
const {
  ChannelBlockYjsSession,
  channelBlockYjsSocketUrl,
  createChannelBlockLocalUndoManager,
  decodeChannelBlockNotice,
  encodeChannelBlockFlush,
} = require("./channel-block-yjs-client.ts");

function fragmentToMarkdown(fragment) {
  return pageDocToMarkdown(pageSchema.nodeFromJSON(yXmlFragmentToProsemirrorJSON(fragment))).replace(/\n+$/u, "");
}

function exchangeServerSync(sock, serverDoc) {
  const serverStep1 = encoding.createEncoder();
  encoding.writeVarUint(serverStep1, CHANNEL_BLOCK_YJS_MSG_SYNC);
  syncProtocol.writeSyncStep1(serverStep1, serverDoc);
  sock.receiveBinary(encoding.toUint8Array(serverStep1));
  for (const frame of sock.sent) {
    const dec = decoding.createDecoder(frame);
    if (decoding.readVarUint(dec) !== CHANNEL_BLOCK_YJS_MSG_SYNC) continue;
    const reply = encoding.createEncoder();
    encoding.writeVarUint(reply, CHANNEL_BLOCK_YJS_MSG_SYNC);
    syncProtocol.readSyncMessage(dec, reply, serverDoc, "client");
    if (encoding.length(reply) > 1) sock.receiveBinary(encoding.toUint8Array(reply));
  }
}

function encodeNotice(notice) {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, CHANNEL_BLOCK_YJS_MSG_NOTICE);
  encoding.writeVarString(enc, JSON.stringify(notice));
  return encoding.toUint8Array(enc);
}

function createFakeSocket() {
  const listeners = new Map();
  const sent = [];
  const socket = {
    readyState: 0,
    sent,
    closed: false,
    closeCode: undefined,
    addEventListener(type, listener, options) {
      const list = listeners.get(type) ?? [];
      list.push({ listener, once: Boolean(options?.once) });
      listeners.set(type, list);
    },
    emit(type, event = {}) {
      const list = listeners.get(type) ?? [];
      const remaining = [];
      for (const entry of list) {
        entry.listener(event);
        if (!entry.once) remaining.push(entry);
      }
      listeners.set(type, remaining);
    },
    open() {
      socket.readyState = 1;
      socket.emit("open", {});
    },
    send(data) {
      sent.push(data);
    },
    receiveBinary(bytes) {
      const copy = bytes.slice();
      socket.emit("message", { data: copy.buffer });
    },
    close(code = 1000) {
      if (socket.closed) return;
      socket.closed = true;
      socket.closeCode = code;
      socket.readyState = 3;
      socket.emit("close", { code });
    },
  };
  return socket;
}

function flushMicrotasks() {
  return new Promise((resolve) => setTimeout(resolve, 15));
}

test("encodeChannelBlockFlush and decodeChannelBlockNotice round-trip protocol wire frames", () => {
  const bytes = encodeChannelBlockFlush({ reason: "pause" });
  const dec = decoding.createDecoder(bytes);
  assert.equal(decoding.readVarUint(dec), CHANNEL_BLOCK_YJS_MSG_FLUSH);
  const parsed = parseChannelBlockYjsFlushPayload(JSON.parse(decoding.readVarString(dec)));
  assert.deepEqual(parsed, { reason: "pause" });

  const selections = { version: 1, spaceId: "sp-1", selections: [] };
  const selectionBytes = encodeChannelBlockFlush({
    reason: "blur",
    invocationSelections: selections,
  });
  const selDec = decoding.createDecoder(selectionBytes);
  assert.equal(decoding.readVarUint(selDec), CHANNEL_BLOCK_YJS_MSG_FLUSH);
  assert.deepEqual(
    parseChannelBlockYjsFlushPayload(JSON.parse(decoding.readVarString(selDec))),
    { reason: "blur", invocationSelections: selections },
  );

  const noticeBytes = encodeNotice({
    type: "external_sync",
    blockId: "blk-1",
    entityVersion: 7,
    authorLabel: "claude:1",
    hadConflict: false,
  });
  assert.deepEqual(decodeChannelBlockNotice(noticeBytes), {
    type: "external_sync",
    blockId: "blk-1",
    entityVersion: 7,
    authorLabel: "claude:1",
    hadConflict: false,
  });

  // Non-notice frames return null cleanly.
  assert.equal(decodeChannelBlockNotice(bytes), null);
  assert.equal(decodeChannelBlockNotice(new Uint8Array([CHANNEL_BLOCK_YJS_MSG_NOTICE, 2, 123, 33])), null);

  const wsUrl = channelBlockYjsSocketUrl("/ws/channels/ch-1/blocks/blk-1/yjs");
  assert.match(wsUrl, /^wss?:\/\/.+\/ws\/channels\/ch-1\/blocks\/blk-1\/yjs$/u);
});

test("ChannelBlockYjsSession falls back gracefully on 503/409 ticket failures and read-only tickets", async () => {
  for (const status of [503, 409]) {
    let ticketCalls = 0;
    let socketCalls = 0;
    const events = [];
    const session = new ChannelBlockYjsSession({
      channelId: "ch-1",
      blockId: "blk-1",
      token: "tok",
      user: { id: "u1", name: "Alice", color: "#2563eb" },
      requestTicket: async () => {
        ticketCalls += 1;
        const err = new Error(`HTTP ${status}`);
        err.status = status;
        throw err;
      },
      createSocket: () => {
        socketCalls += 1;
        return createFakeSocket();
      },
    });
    session.on((event) => events.push(event));
    session.start();
    await flushMicrotasks();

    assert.equal(ticketCalls, 1, `should not retry after initial HTTP ${status} fallback`);
    assert.equal(socketCalls, 0);
    assert.equal(session.fallback, true);
    assert.equal(session.synced, false);
    assert.equal(session.flush({ reason: "pause" }), false);
    assert.deepEqual(events, [{ type: "fallback", reason: `http_${status}` }]);
    session.destroy();
  }

  // Read-only ticket triggers fallback without opening a socket.
  let roSockets = 0;
  const roEvents = [];
  const roSession = new ChannelBlockYjsSession({
    channelId: "ch-1",
    blockId: "blk-ro",
    token: "tok",
    user: { id: "u1", name: "Alice", color: "#2563eb" },
    requestTicket: async () => ({
      protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}ro`,
      socketPath: "/ws/channels/ch-1/blocks/blk-ro/yjs",
      canEdit: false,
      entityVersion: 2,
      fragment: CHANNEL_BLOCK_YJS_FRAGMENT,
      heartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
    }),
    createSocket: () => {
      roSockets += 1;
      return createFakeSocket();
    },
  });
  roSession.on((event) => roEvents.push(event));
  roSession.start();
  await flushMicrotasks();
  assert.equal(roSockets, 0);
  assert.equal(roSession.fallback, true);
  assert.deepEqual(roEvents, [{ type: "fallback", reason: "read_only" }]);
  roSession.destroy();
});

test("ChannelBlockYjsSession syncs Y.Doc, sends FLUSH, handles external_sync/committed/closed, and drains flush on destroy", async () => {
  const serverDoc = new Y.Doc();
  const serverFrag = serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  prosemirrorToYXmlFragment(markdownToPageDoc("Initial shared block"), serverFrag);

  const socket = createFakeSocket();
  const events = [];
  const session = new ChannelBlockYjsSession({
    channelId: "ch-1",
    blockId: "blk-1",
    token: "tok",
    user: { id: "u1", name: "Alice", color: "#2563eb" },
    requestTicket: async () => ({
      protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}ticket-1`,
      socketPath: "/ws/channels/ch-1/blocks/blk-1/yjs",
      canEdit: true,
      entityVersion: 3,
      fragment: CHANNEL_BLOCK_YJS_FRAGMENT,
      heartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
    }),
    createSocket: () => socket,
  });
  try {
    session.on((event) => events.push(event));
    session.start();
    await flushMicrotasks();

    // Open socket -> client sends SyncStep1 + Awareness.
    socket.open();
    assert.equal(socket.sent.length, 2);
    const firstDec = decoding.createDecoder(socket.sent[0]);
    assert.equal(decoding.readVarUint(firstDec), CHANNEL_BLOCK_YJS_MSG_SYNC);
    const replyEnc = encoding.createEncoder();
    encoding.writeVarUint(replyEnc, CHANNEL_BLOCK_YJS_MSG_SYNC);
    syncProtocol.readSyncMessage(firstDec, replyEnc, serverDoc, "client");

    const secondDec = decoding.createDecoder(socket.sent[1]);
    assert.equal(decoding.readVarUint(secondDec), CHANNEL_BLOCK_YJS_MSG_AWARENESS);

    // Server sends session notice + SyncStep2.
    socket.receiveBinary(encodeNotice({
      type: "session",
      channelId: "ch-1",
      blockId: "blk-1",
      canEdit: true,
      entityVersion: 3,
    }));
    socket.receiveBinary(encoding.toUint8Array(replyEnc));

    assert.equal(session.synced, true);
    assert.equal(session.entityVersion, 3);
    const syncedMd = fragmentToMarkdown(session.fragment);
    assert.equal(syncedMd, "Initial shared block");
    assert.ok(events.some((e) => e.type === "synced"));

    // Flush sends binary FLUSH frame with the flush reason.
    assert.equal(session.flush({ reason: "blur" }), true);
    const flushFrame = socket.sent[socket.sent.length - 1];
    const flushDec = decoding.createDecoder(flushFrame);
    assert.equal(decoding.readVarUint(flushDec), CHANNEL_BLOCK_YJS_MSG_FLUSH);
    assert.deepEqual(JSON.parse(decoding.readVarString(flushDec)), { reason: "blur" });

    // External sync notice updates entityVersion cleanly.
    socket.receiveBinary(encodeNotice({
      type: "external_sync",
      blockId: "blk-1",
      entityVersion: 4,
      authorLabel: "claude:1",
      hadConflict: false,
    }));
    assert.equal(session.entityVersion, 4);

    // Destroy with drainFlush waits for committed notice before closing socket.
    session.destroy({ drainFlush: true });
    assert.equal(socket.closed, false, "socket should stay open briefly to drain pending FLUSH");
    socket.receiveBinary(encodeNotice({
      type: "committed",
      blockId: "blk-1",
      entityVersion: 5,
      body: "Initial shared block",
      editedAt: "2026-12-02T22:50:00.000Z",
    }));
    assert.equal(socket.closed, true, "socket closes immediately once Hub confirms committed");
  } finally {
    session.destroy();
  }
});

test("createChannelBlockLocalUndoManager reverts ONLY local collaborator A's edits while preserving collaborator B's concurrent edits", () => {
  const docA = new Y.Doc();
  const docB = new Y.Doc();
  const fragA = docA.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  const fragB = docB.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);

  // Seed shared initial block from server origin (not tracked by either local UndoManager).
  const seed = new Y.Doc();
  const seedFrag = seed.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  prosemirrorToYXmlFragment(markdownToPageDoc("Shared base."), seedFrag);
  const seedUpdate = Y.encodeStateAsUpdate(seed);
  Y.applyUpdate(docA, seedUpdate, "remote-sync");
  Y.applyUpdate(docB, seedUpdate, "remote-sync");

  const undoA = createChannelBlockLocalUndoManager(fragA);
  const undoB = createChannelBlockLocalUndoManager(fragB);

  const remoteOriginA = { peer: "from-B" };
  const remoteOriginB = { peer: "from-A" };
  docA.on("update", (u, origin) => {
    if (origin !== remoteOriginA) Y.applyUpdate(docB, u, remoteOriginB);
  });
  docB.on("update", (u, origin) => {
    if (origin !== remoteOriginB) Y.applyUpdate(docA, u, remoteOriginA);
  });

  // Collaborator A appends " [A]" with local ySyncPluginKey origin.
  docA.transact(() => {
    const paraA = fragA.get(0);
    const textA = paraA.get(0);
    textA.insert(textA.length, " [A]");
  }, ySyncPluginKey);

  // Collaborator B inserts "[B] " at start with local ySyncPluginKey origin.
  docB.transact(() => {
    const paraB = fragB.get(0);
    const textB = paraB.get(0);
    textB.insert(0, "[B] ");
  }, ySyncPluginKey);

  const mdAfterBothA = fragmentToMarkdown(fragA);
  const mdAfterBothB = fragmentToMarkdown(fragB);
  assert.equal(mdAfterBothA, "[B] Shared base. [A]");
  assert.equal(mdAfterBothB, "[B] Shared base. [A]");

  // Collaborator A presses Mod-z: ONLY "[A]" is undone; "[B] " MUST survive on both peers!
  undoA.undo();
  const mdAfterUndoA = fragmentToMarkdown(fragA);
  const mdAfterUndoB = fragmentToMarkdown(fragB);
  assert.equal(mdAfterUndoA, "[B] Shared base.");
  assert.equal(mdAfterUndoB, "[B] Shared base.");

  // Collaborator A presses Mod-Shift-z: "[A]" returns without disturbing "[B] ".
  undoA.redo();
  assert.equal(fragmentToMarkdown(fragA), "[B] Shared base. [A]");
  assert.equal(fragmentToMarkdown(fragB), "[B] Shared base. [A]");

  // Collaborator B pressing undo reverts ONLY "[B] ", leaving "[A]" intact!
  undoB.undo();
  assert.equal(fragmentToMarkdown(fragA), "Shared base. [A]");

  undoA.destroy();
  undoB.destroy();
  docA.destroy();
  docB.destroy();
  seed.destroy();
});

function createReconnectBlockSession({ blockId, entityVersion = 1, ticketTag = `ticket-${blockId}` }) {
  const sockets = [];
  const session = new ChannelBlockYjsSession({
    channelId: "ch-1",
    blockId,
    token: "tok",
    user: { id: "u1", name: "Daniel", color: "#2563eb" },
    requestTicket: async () => ({
      protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}${ticketTag}`,
      socketPath: `/ws/channels/ch-1/blocks/${blockId}/yjs`,
      canEdit: true,
      entityVersion,
      fragment: CHANNEL_BLOCK_YJS_FRAGMENT,
      heartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
    }),
    createSocket: () => {
      const sock = createFakeSocket();
      sockets.push(sock);
      return sock;
    },
  });
  const syncWithServer = (sock, serverDoc, crdtEpoch) => {
    sock.receiveBinary(encodeNotice({
      type: "session",
      channelId: "ch-1",
      blockId,
      canEdit: true,
      entityVersion,
      crdtEpoch,
    }));
    exchangeServerSync(sock, serverDoc);
  };
  return { session, sockets, syncWithServer };
}

async function openSyncedBlockSession(blockId, initialBody) {
  const serverDoc = new Y.Doc();
  const serverFrag = serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  prosemirrorToYXmlFragment(markdownToPageDoc(initialBody), serverFrag);

  const { session, sockets } = createReconnectBlockSession({ blockId });

  const applyClientSyncToServer = (frame) => {
    const dec = decoding.createDecoder(frame);
    if (decoding.readVarUint(dec) !== CHANNEL_BLOCK_YJS_MSG_SYNC) return null;
    const reply = encoding.createEncoder();
    encoding.writeVarUint(reply, CHANNEL_BLOCK_YJS_MSG_SYNC);
    syncProtocol.readSyncMessage(dec, reply, serverDoc, "client");
    return encoding.length(reply) > 1 ? encoding.toUint8Array(reply) : null;
  };

  session.start();
  await flushMicrotasks();
  const socket = sockets[0];
  socket.open();
  const step2 = applyClientSyncToServer(socket.sent[0]);
  assert.ok(step2);
  socket.receiveBinary(step2);
  assert.equal(session.synced, true);
  return { serverDoc, serverFrag, socket, session, applyClientSyncToServer };
}

test("ChannelBlockYjsSession buffers uncommitted IME pinyin updates and sends one merged update on settle", async () => {
  const { serverDoc, serverFrag, socket, session, applyClientSyncToServer } = await openSyncedBlockSession(
    "blk-ime",
    "不是命令",
  );
  try {
    assert.equal(fragmentToMarkdown(session.fragment), "不是命令");

    // 1) Fast path: pre-edit pinyin ("s" -> "shi") is buffered locally and collapsed on settle via Y.mergeUpdates.
    const sentBeforeFirst = socket.sent.length;
    session.setComposing(true);
    session.doc.transact(() => {
      const text = session.fragment.get(0).get(0);
      text.insert(text.length, "s");
    }, ySyncPluginKey);
    session.doc.transact(() => {
      const text = session.fragment.get(0).get(0);
      text.insert(text.length, "hi");
    }, ySyncPluginKey);
    assert.equal(socket.sent.length, sentBeforeFirst, "must not transmit pre-edit pinyin frames");
    assert.equal(session.flush({ reason: "pause" }), false, "must refuse FLUSH mid-IME");

    // User selects candidate "式", replacing "shi".
    session.doc.transact(() => {
      const text = session.fragment.get(0).get(0);
      text.delete(text.length - 3, 3);
      text.insert(text.length, "式");
    }, ySyncPluginKey);
    assert.equal(socket.sent.length, sentBeforeFirst, "still silent until composition settles");
    assert.equal(fragmentToMarkdown(serverFrag), "不是命令", "Hub never receives uncommitted pinyin");

    session.setComposing(false);
    assert.equal(socket.sent.length, sentBeforeFirst + 1, "emits one merged SYNC frame on settle");
    applyClientSyncToServer(socket.sent[sentBeforeFirst]);
    assert.equal(fragmentToMarkdown(serverFrag), "不是命令式");

    // 2) Reconnect SyncStep1 arriving mid-composition must also wait until settle before replying.
    const sentBeforeSecond = socket.sent.length;
    session.setComposing(true);
    session.doc.transact(() => {
      const text = session.fragment.get(0).get(0);
      text.insert(text.length, "ma");
    }, ySyncPluginKey);
    const serverStep1 = encoding.createEncoder();
    encoding.writeVarUint(serverStep1, CHANNEL_BLOCK_YJS_MSG_SYNC);
    syncProtocol.writeSyncStep1(serverStep1, serverDoc);
    socket.receiveBinary(encoding.toUint8Array(serverStep1));
    assert.equal(socket.sent.length, sentBeforeSecond, "SyncStep1 reply defers while composing");

    session.doc.transact(() => {
      const text = session.fragment.get(0).get(0);
      text.delete(text.length - 2, 2);
      text.insert(text.length, "吗");
    }, ySyncPluginKey);
    session.setComposing(false);
    assert.equal(socket.sent.length, sentBeforeSecond + 1);
    applyClientSyncToServer(socket.sent[sentBeforeSecond]);
    assert.equal(fragmentToMarkdown(serverFrag), "不是命令式吗");
    assert.equal(session.flush({ reason: "pause" }), true);
  } finally {
    session.destroy();
    serverDoc.destroy();
  }
});

test("ChannelBlockYjsSession refuses SyncStep1 on disjoint crdtEpoch reconnect to prevent Yjs text duplication, and resumes on matching epoch", async () => {
  const serverDoc1 = new Y.Doc();
  prosemirrorToYXmlFragment(
    markdownToPageDoc("全部执行\n\nxmatrix 不是 ade 这个可以作为 slogan"),
    serverDoc1.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT),
  );
  // Disjoint freshly hydrated server doc (new random clientID, same initial markdown).
  const serverDoc2 = new Y.Doc();
  prosemirrorToYXmlFragment(
    markdownToPageDoc("全部执行\n\nxmatrix 不是 ade 这个可以作为 slogan"),
    serverDoc2.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT),
  );

  const events = [];
  const { session, sockets, syncWithServer } = createReconnectBlockSession({
    blockId: "blk-epoch",
    entityVersion: 2,
    ticketTag: "ticket-epoch",
  });

  try {
    session.on((event) => events.push(event));
    session.start();
    await flushMicrotasks();
    assert.equal(sockets.length, 1);
    sockets[0].open();
    syncWithServer(sockets[0], serverDoc1, "epoch-1");
    assert.equal(session.synced, true);

    // Local progressive edit: replace "slogan" with "文章标题".
    session.doc.transact(() => {
      const p2 = session.fragment.get(1);
      const text = p2.get(0);
      text.delete(text.length - 6, 6);
      text.insert(text.length, "文章标题");
    }, ySyncPluginKey);
    assert.equal(fragmentToMarkdown(session.fragment), "全部执行\n\nxmatrix 不是 ade 这个可以作为 文章标题");

    // Transient disconnect -> reconnect to a freshly hydrated server with a DIFFERENT crdtEpoch ("epoch-2").
    sockets[0].close(1006);
    await new Promise((resolve) => setTimeout(resolve, 650));
    assert.equal(sockets.length, 2, "ReconnectingSocket should open a second socket");
    sockets[1].open();
    assert.equal(sockets[1].sent.length, 0, "must hold SyncStep1 on reconnect until crdtEpoch is verified");

    // Server sends session notice with disjoint epoch-2 followed by its SyncStep1.
    syncWithServer(sockets[1], serverDoc2, "epoch-2");
    assert.equal(sockets[1].sent.length, 0, "must NEVER send SyncStep1 across disjoint CRDT epochs");
    assert.equal(session.fallback, true);
    assert.ok(events.some((e) => e.type === "fallback" && e.reason === "crdt_epoch_reset"));
    // Local document text remains strictly intact with ZERO back-to-back duplication!
    assert.equal(fragmentToMarkdown(session.fragment), "全部执行\n\nxmatrix 不是 ade 这个可以作为 文章标题");
  } finally {
    session.destroy();
    serverDoc1.destroy();
    serverDoc2.destroy();
  }
});

test("ChannelBlockYjsSession flushes buffered IME updates before draining on destroy", async () => {
  const { serverDoc, serverFrag, socket, session, applyClientSyncToServer } = await openSyncedBlockSession(
    "blk-ime-destroy",
    "前面几个字",
  );
  try {
    const beforeIme = socket.sent.length;
    session.setComposing(true);
    session.doc.transact(() => {
      const text = session.fragment.get(0).get(0);
      text.insert(text.length, "后面打进去的完整内容");
    }, ySyncPluginKey);
    assert.equal(socket.sent.length, beforeIme);

    session.destroy({ drainFlush: true });
    assert.ok(socket.sent.length > beforeIme, "destroy(drainFlush) must transmit buffered IME updates");
    for (let i = beforeIme; i < socket.sent.length; i += 1) {
      applyClientSyncToServer(socket.sent[i]);
    }
    assert.equal(fragmentToMarkdown(serverFrag), "前面几个字后面打进去的完整内容");
  } finally {
    session.destroy();
    serverDoc.destroy();
  }
});

test("ChannelBlockYjsPool prewarms silently without phantom awareness, reuses synced sessions at 0 RTT, and evicts on LRU/scope/close", async () => {
  const { ChannelBlockYjsPool } = require("./channel-block-yjs-pool.ts");

  const socketsByBlock = new Map();
  const serverDocsByBlock = new Map();
  let ticketCalls = 0;

  const createdSessions = [];
  const pool = new ChannelBlockYjsPool({
    maxParked: 2,
    idleTtlMs: 60_000,
    createSession: (input) => {
      const s = new ChannelBlockYjsSession({
        ...input,
        requestTicket: async ({ blockId }) => {
          ticketCalls += 1;
          return {
            protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}ticket-${blockId}-${ticketCalls}`,
            socketPath: `/ws/channels/${input.channelId}/blocks/${blockId}/yjs`,
            canEdit: true,
            entityVersion: 3,
            fragment: CHANNEL_BLOCK_YJS_FRAGMENT,
            heartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
          };
        },
        createSocket: () => {
          const sock = createFakeSocket();
          socketsByBlock.set(input.blockId, sock);
          return sock;
        },
      });
      createdSessions.push(s);
      return s;
    },
  });

  const hydrateBlockOnServer = (blockId, body) => {
    const serverDoc = new Y.Doc();
    prosemirrorToYXmlFragment(markdownToPageDoc(body), serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT));
    serverDocsByBlock.set(blockId, serverDoc);
    const sock = socketsByBlock.get(blockId);
    assert.ok(sock, `expected socket for ${blockId}`);
    sock.open();
    exchangeServerSync(sock, serverDoc);
    return { sock, serverDoc };
  };

  const user = { id: "u-daniel", name: "Daniel", color: "#2563eb" };

  try {
    // 1. Prewarm blk-1 silently (startParked = true): syncs Y.Doc with ZERO awareness frames broadcast.
    pool.prewarm({ channelId: "ch-1", blockId: "blk-1", token: "tok-1", user });
    await flushMicrotasks();
    assert.equal(ticketCalls, 1);
    assert.equal(pool.parkedSize, 1);
    const { sock: sock1 } = hydrateBlockOnServer("blk-1", "Prewarmed block");
    const sentAwarenessDuringPrewarm = sock1.sent.filter((frame) => {
      const dec = decoding.createDecoder(frame);
      return decoding.readVarUint(dec) === CHANNEL_BLOCK_YJS_MSG_AWARENESS;
    });
    assert.equal(sentAwarenessDuringPrewarm.length, 0, "prewarm must not publish a phantom cursor");

    // 2. Acquire blk-1 -> 0-RTT reuse, already synced, and now publishes local awareness!
    const acquired1 = pool.acquire({ channelId: "ch-1", blockId: "blk-1", token: "tok-1", user });
    assert.equal(acquired1.reused, true);
    assert.equal(acquired1.session.synced, true);
    assert.equal(acquired1.session.isParked, false);
    assert.equal(ticketCalls, 1, "reusing warm session must not issue a second ticket");
    assert.equal(fragmentToMarkdown(acquired1.session.fragment), "Prewarmed block");
    assert.equal(acquired1.session.awareness.getLocalState()?.user?.name, "Daniel");

    // 3. Release blk-1 -> parks in pool and immediately clears local awareness.
    pool.release("ch-1", "blk-1", "tok-1", acquired1.session);
    assert.equal(acquired1.session.isParked, true);
    assert.equal(acquired1.session.awareness.getLocalState(), null, "parking must immediately clear local cursor");
    assert.equal(pool.parkedSize, 1);

    // 4. Re-acquire blk-1 -> instant 0-RTT hit again, awareness restored cleanly!
    const reacquired1 = pool.acquire({ channelId: "ch-1", blockId: "blk-1", token: "tok-1", user });
    assert.equal(reacquired1.reused, true);
    assert.equal(reacquired1.session, acquired1.session);
    assert.equal(reacquired1.session.awareness.getLocalState()?.user?.name, "Daniel");
    assert.equal(ticketCalls, 1);
    pool.release("ch-1", "blk-1", "tok-1", reacquired1.session);

    // 5. Hovering neighbors cannot replace the current document. Leasing
    // two additional sections still exercises LRU eviction of the first.
    pool.prewarm({ channelId: "ch-1", blockId: "blk-2", token: "tok-1", user });
    await flushMicrotasks();
    assert.equal(ticketCalls, 1);
    for (const blockId of ["blk-2", "blk-3"]) {
      const { session } = pool.acquire({ channelId: "ch-1", blockId, token: "tok-1", user });
      pool.release("ch-1", blockId, "tok-1", session);
    }
    await flushMicrotasks();
    assert.equal(pool.parkedSize, 2);
    assert.equal(sock1.readyState, 3, "LRU-evicted oldest parked socket must close immediately when no flush is pending");

    // 6. Server `closed` notice auto-evicts a parked session so a deleted block is never reused.
    const { sock: sock2 } = hydrateBlockOnServer("blk-2", "Block two");
    sock2.receiveBinary(encodeNotice({ type: "closed", reason: "deleted" }));
    assert.equal(pool.parkedSize, 1, "closed notice must auto-evict parked session");

    // 7. Channel switch drains all remaining parked sessions.
    pool.setScope("ch-2", "tok-1");
    assert.equal(pool.parkedSize, 0);
  } finally {
    pool.destroyAll();
    for (const s of createdSessions) s.destroy({ drainFlush: false });
    for (const doc of serverDocsByBlock.values()) doc.destroy();
  }
});

test("ChannelBlockYjsSession.flushDelete settles on closed notice while draining and carries shared commandId + expectedEntityVersion", async () => {
  // 1. Resolves cleanly when Hub confirms `closed` while session is draining after unmount.
  {
    const { serverDoc, socket, session } = await openSyncedBlockSession("blk-del-ok", "Cursor block");
    try {
      const result = session.flushDelete("blur");
      assert.ok(result);
      assert.equal(typeof result.commandId, "string");
      assert.ok(result.commandId.length > 0);
      assert.equal(result.expectedEntityVersion, 1);
      const dec = decoding.createDecoder(socket.sent.at(-1));
      assert.equal(decoding.readVarUint(dec), CHANNEL_BLOCK_YJS_MSG_FLUSH);
      const wire = JSON.parse(decoding.readVarString(dec));
      assert.equal(wire.commandId, result.commandId);
      assert.equal(wire.expectedEntityVersion, 1);

      session.destroy({ drainFlush: true });
      socket.receiveBinary(encodeNotice({ type: "closed", reason: "recalled" }));
      await result.settled;
      assert.equal(socket.readyState, 3);
    } finally {
      session.destroy({ drainFlush: false });
      serverDoc.destroy();
    }
  }

  // 2. Rejects with server error message when Hub refuses tombstone.
  {
    const { serverDoc, socket, session } = await openSyncedBlockSession("blk-del-err", "Protected block");
    try {
      const result = session.flushDelete("blur");
      assert.ok(result);
      session.destroy({ drainFlush: true });
      socket.receiveBinary(encodeNotice({ type: "error", code: "forbidden", message: "Not allowed" }));
      await assert.rejects(result.settled, /Not allowed/);
    } finally {
      session.destroy({ drainFlush: false });
      serverDoc.destroy();
    }
  }

  // 3. Rejects with `tombstone_unconfirmed` if torn down before confirmation so caller falls back with same commandId + expectedEntityVersion.
  {
    const { serverDoc, session } = await openSyncedBlockSession("blk-del-drop", "Dropped block");
    try {
      const result = session.flushDelete("blur");
      assert.ok(result);
      session.destroy({ drainFlush: false });
      await assert.rejects(result.settled, /tombstone_unconfirmed/);
    } finally {
      serverDoc.destroy();
    }
  }
});

test("ChannelBlockYjsSession buffers local edits written while awaitingEpochCheck and flushes them once matching epoch confirms", async () => {
  const serverDoc = new Y.Doc();
  prosemirrorToYXmlFragment(
    markdownToPageDoc("第一段正文"),
    serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT),
  );
  const { session, sockets, syncWithServer } = createReconnectBlockSession({
    blockId: "blk-epoch-buffer",
    entityVersion: 1,
    ticketTag: "ticket-epoch-buf",
  });

  try {
    session.start();
    await flushMicrotasks();
    sockets[0].open();
    syncWithServer(sockets[0], serverDoc, "epoch-same");
    assert.equal(session.synced, true);

    // An unavailable permission check requires reconnect and epoch verification.
    sockets[0].close(1013);
    await new Promise((resolve) => setTimeout(resolve, 650));
    assert.equal(sockets.length, 2);
    sockets[1].open();
    assert.equal(sockets[1].sent.length, 0);

    // Voice/typing edit lands during the awaitingEpochCheck window before the session notice arrives.
    let imeActive = true;
    session.bindComposingGate(() => imeActive);
    session.doc.transact(() => {
      const text = session.fragment.get(0).get(0);
      text.insert(text.length, "，语音补充内容");
    }, ySyncPluginKey);
    assert.equal(sockets[1].sent.length, 0, "must buffer updates until epoch check passes");

    // IME settling while awaitingEpochCheck is STILL true must NEVER leak raw Yjs updates before epoch verification!
    imeActive = false;
    session.flushPendingIfReady();
    session.setComposing(false);
    assert.equal(sockets[1].sent.length, 0, "must NOT flush buffered updates before crdtEpoch is confirmed");

    // Server confirms the same crdtEpoch; session must send SyncStep1 AND flush buffered updates.
    syncWithServer(sockets[1], serverDoc, "epoch-same");
    assert.equal(
      fragmentToMarkdown(serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT)),
      "第一段正文，语音补充内容",
      "buffered edit during awaitingEpochCheck must converge onto server Y.Doc",
    );
  } finally {
    session.destroy({ drainFlush: false });
    serverDoc.destroy();
  }
});

test("ChannelBlockYjsSession persistent listeners survive park() and deliver Hub committed notices to channel store", async () => {
  const { serverDoc, socket, session } = await openSyncedBlockSession("blk-park-commit", "旧正文");
  const persistentCommits = [];
  const ephemeralEvents = [];
  try {
    session.onPersistent((event) => {
      if (event.type === "committed") persistentCommits.push(event);
    });
    session.on((event) => ephemeralEvents.push(event.type));
    assert.equal(session.flush({ reason: "blur" }), true);
    session.park();

    // Ephemeral editor listener is cleared on park(), but persistent pool/channel listener stays attached.
    socket.receiveBinary(encodeNotice({ type: "committed", body: "新正文", entityVersion: 4 }));
    assert.equal(ephemeralEvents.length, 0);
    assert.deepEqual(persistentCommits, [{ type: "committed", body: "新正文", entityVersion: 4 }]);
    assert.equal(session.hasPendingFlush, false);
  } finally {
    session.destroy({ drainFlush: false });
    serverDoc.destroy();
  }
});

test("ChannelBlockYjsPool forwards late CRDT 409 error notices during park/draining and encodes recoveryOpIds in FLUSH frames (#118-3b)", async () => {
  const { ChannelBlockYjsPool } = require("./channel-block-yjs-pool.ts");
  const { parseChannelBlockYjsFlushPayload } = require("@xmatrix/protocol");
  const decoding = require("lib0/decoding");

  // 1) encodeChannelBlockFlush preserves recoveryOpIds (including explicit empty [])
  const encodedNonEmpty = encodeChannelBlockFlush({ reason: "blur", recoveryOpIds: ["op-1"] });
  const dec1 = decoding.createDecoder(encodedNonEmpty);
  decoding.readVarUint(dec1);
  assert.deepEqual(parseChannelBlockYjsFlushPayload(JSON.parse(decoding.readVarString(dec1)))?.recoveryOpIds, ["op-1"]);

  const encodedEmpty = encodeChannelBlockFlush({ reason: "blur", recoveryOpIds: [] });
  const dec2 = decoding.createDecoder(encodedEmpty);
  decoding.readVarUint(dec2);
  assert.deepEqual(parseChannelBlockYjsFlushPayload(JSON.parse(decoding.readVarString(dec2)))?.recoveryOpIds, []);

  const runLateRejectionCase = async ({
    ticketSuffix,
    channelId,
    blockId,
    initialText,
    flushPayload,
    drainAfterPark,
    errorNotice,
  }) => {
    const events = [];
    let socket = null;
    const doc = new Y.Doc();
    prosemirrorToYXmlFragment(markdownToPageDoc(initialText), doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT));
    const pool = new ChannelBlockYjsPool({
      maxParked: 2,
      idleTtlMs: 60_000,
      onSessionRejected: (ev) => events.push(ev),
      createSession: (input) => new ChannelBlockYjsSession({
        ...input,
        requestTicket: async () => ({
          protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}${ticketSuffix}`,
          socketPath: `/ws/channels/${input.channelId}/blocks/${input.blockId}/yjs`,
          canEdit: true,
          entityVersion: 2,
          fragment: CHANNEL_BLOCK_YJS_FRAGMENT,
          heartbeat: "ping",
        }),
        createSocket: () => {
          socket = createFakeSocket();
          return socket;
        },
      }),
    });
    let session = null;
    try {
      session = pool.acquire({
        channelId,
        blockId,
        token: "tok",
        user: { id: "u1", name: "Daniel", color: "#000" },
      }).session;
      await flushMicrotasks();
      socket.open();
      socket.receiveBinary(encodeNotice({
        type: "session",
        channelId,
        blockId,
        canEdit: true,
        entityVersion: 2,
        crdtEpoch: `ep-${ticketSuffix}`,
      }));
      exchangeServerSync(socket, doc);
      assert.equal(session.flush(flushPayload), true);
      pool.release(channelId, blockId, "tok", session);
      if (drainAfterPark) pool.destroyAll({ drainFlush: true });
      socket.receiveBinary(encodeNotice({ type: "error", ...errorNotice }));
      return events;
    } finally {
      session?.destroy({ drainFlush: false });
      pool.destroyAll({ drainFlush: false });
      doc.destroy();
    }
  };

  // 2) Persistent pool listener receives late 409 error notice even after park() / destroy({ drainFlush: true })
  const rejectedEvents = await runLateRejectionCase({
    ticketSuffix: "t-409",
    channelId: "ch-409",
    blockId: "blk-409",
    initialText: "ab字ef",
    flushPayload: { reason: "blur", recoveryOpIds: ["orph-1"] },
    drainAfterPark: true,
    errorNotice: {
      code: "recovery_op_already_settled",
      message: "Already settled",
      settledRecoveryOpIds: ["orph-1"],
      rejectedIncomingBody: "ab字ef新输入",
      currentBody: "ab字ef",
    },
  });
  assert.equal(rejectedEvents.length, 1);
  assert.equal(rejectedEvents[0].rejectedIncomingBody, "ab字ef新输入");
  assert.equal(rejectedEvents[0].currentBody, "ab字ef");
  assert.deepEqual(rejectedEvents[0].settledRecoveryOpIds, ["orph-1"]);

  // 2b) Persistent pool listener also forwards generic late rejection notices (e.g. block_streaming)
  //     without rejectedIncomingBody so callers can clear stale optimistic local commits.
  const genericRejected = await runLateRejectionCase({
    ticketSuffix: "t-stream-err",
    channelId: "ch-err",
    blockId: "blk-err",
    initialText: "video notes",
    flushPayload: { reason: "blur" },
    drainAfterPark: false,
    errorNotice: {
      code: "block_streaming",
      message: "Block is currently streaming",
    },
  });
  assert.equal(genericRejected.length, 1);
  assert.equal(genericRejected[0].code, "block_streaming");
  assert.equal(genericRejected[0].blockId, "blk-err");

  // 3) #123-1 + #127-1: Multi-paragraph recordYjsRecoveryOp aligns 1:1 with ProseMirror flat offsets
  //    AND removeYjsRecoveryOp writes a durable `{ revoked: true }` CRDT tombstone!
  const { recordYjsRecoveryOp, removeYjsRecoveryOp } = require("./channel-block-yjs-client.ts");
  const multiDoc = new Y.Doc();
  try {
    const frag = multiDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
    prosemirrorToYXmlFragment(markdownToPageDoc("abc\n\nx字yz"), frag);
    // ProseMirror flat text is "abcx字yz": "字" sits at flat offset [4, 5), "x" at [3, 4).
    assert.equal(recordYjsRecoveryOp(multiDoc, frag, "op-p2-zi", 4, 5, "字"), true);
    const rec = multiDoc.getMap("xmatrix_recovery_ops").get("op-p2-zi");
    const absStart = Y.createAbsolutePositionFromRelativePosition(
      Y.decodeRelativePosition(Uint8Array.from(rec.startRel)),
      multiDoc,
    );
    const absEnd = Y.createAbsolutePositionFromRelativePosition(
      Y.decodeRelativePosition(Uint8Array.from(rec.endRel)),
      multiDoc,
    );
    assert.equal(absStart.type, absEnd.type);
    assert.equal(absStart.type.toString().slice(absStart.index, absEnd.index), "字", "second-paragraph anchor must point to '字', never 'x'");
    removeYjsRecoveryOp(multiDoc, "op-p2-zi");
    assert.deepEqual(
      multiDoc.getMap("xmatrix_recovery_ops").get("op-p2-zi"),
      { revoked: true },
      "removeYjsRecoveryOp must write a durable revoked tombstone instead of deleting the key (#127-1)",
    );
    // #152: recordYjsRecoveryOp inside doc.transact captures exact deletedIds from tr.deleteSet
    const replaceDoc = new Y.Doc();
    try {
      const rFrag = replaceDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
      prosemirrorToYXmlFragment(markdownToPageDoc("abcde"), rFrag);
      replaceDoc.transact((tr) => {
        const textNode = rFrag.get(0).get(0);
        textNode.delete(1, 2); // delete "bc"
        textNode.insert(1, "xy");
        assert.equal(recordYjsRecoveryOp(replaceDoc, rFrag, "op-rep-bc", 1, 3, "xy", tr), true);
      });
      const repRec = replaceDoc.getMap("xmatrix_recovery_ops").get("op-rep-bc");
      assert.ok(Array.isArray(repRec.deletedIds) && repRec.deletedIds.length === 1 && repRec.deletedIds[0][2] === 2, "must record exact deletedIds length=2 for 'bc'");
      assert.ok(Array.isArray(repRec.createdRange) && repRec.createdRange[0] === replaceDoc.clientID && repRec.createdRange[2] >= 2, "must record exact createdRange covering items created by recovery transaction (#161)");
      // #163: Text-less structural recovery (e.g. `---` horizontal_rule, plain text "") MUST still record recoveryOpId via createdRange!
      replaceDoc.transact((tr) => {
        rFrag.delete(0, rFrag.length);
        rFrag.insert(0, [new Y.XmlElement("horizontal_rule")]);
        assert.equal(recordYjsRecoveryOp(replaceDoc, rFrag, "op-hr-only", 0, 0, "", tr), true);
      });
      const hrRec = replaceDoc.getMap("xmatrix_recovery_ops").get("op-hr-only");
      assert.ok(hrRec && Array.isArray(hrRec.createdRange) && hrRec.createdRange[2] >= 1, "structural-only recovery must carry createdRange identity (#163)");
    } finally {
      replaceDoc.destroy();
    }
    // #173: recordYjsRecoveryOp captures exact per-character formatChanges (both adding bold on `b`
    // inside whole-doc replace AND removing bold on `b` in `a**b**cde` with 0 created items)!
    const fmtDoc = new Y.Doc();
    try {
      const fFrag = fmtDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
      prosemirrorToYXmlFragment(markdownToPageDoc("abcde"), fFrag);
      const tNode = fFrag.get(0).get(0);
      fmtDoc.transact((tr) => {
        tNode.format(1, 1, { strong: {} });
        assert.equal(recordYjsRecoveryOp(fmtDoc, fFrag, "op-fmt-add-b", 0, 5, "abcde", tr), true);
      });
      const addRec = fmtDoc.getMap("xmatrix_recovery_ops").get("op-fmt-add-b");
      assert.ok(Array.isArray(addRec.formatChanges) && addRec.formatChanges.length === 1, "must record exact 1-char formatChange for 'b' even with whole-doc span");
      assert.equal(addRec.formatChanges[0][2], 1);
      assert.equal(addRec.formatChanges[0][3], "strong");
      assert.deepEqual(addRec.formatChanges[0][4], {});
      // Now remove bold from `b` (0 created items; deletedIds contains the removed ContentFormat items):
      fmtDoc.transact((tr) => {
        tNode.format(1, 1, { strong: null });
        assert.equal(recordYjsRecoveryOp(fmtDoc, fFrag, "op-fmt-del-b", 0, 0, "", tr), true);
      });
      const delRec = fmtDoc.getMap("xmatrix_recovery_ops").get("op-fmt-del-b");
      assert.ok(Array.isArray(delRec.formatChanges) && delRec.formatChanges.length === 1, "must record format removal with afterVal=null even when createdRange is empty (#173-2)");
      assert.equal(delRec.formatChanges[0][2], 1);
      assert.equal(delRec.formatChanges[0][3], "strong");
      assert.equal(delRec.formatChanges[0][4], null);
      // #175: Y.XmlElement attribute updates (e.g. heading level 2 -> 3) AND removals MUST record `attrChanges`!
      const hDoc = new Y.Doc();
      try {
        const hFrag = hDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
        prosemirrorToYXmlFragment(markdownToPageDoc("## abc"), hFrag);
        const hNode = hFrag.get(0);
        hDoc.transact(() => {
          hNode.setAttribute("level", 4);
        });
        hDoc.transact((tr) => {
          hNode.setAttribute("level", 3);
          assert.equal(recordYjsRecoveryOp(hDoc, hFrag, "op-heading-4-to-3", 0, 3, "abc", tr), true);
        });
        const hRec = hDoc.getMap("xmatrix_recovery_ops").get("op-heading-4-to-3");
        assert.ok(Array.isArray(hRec.attrChanges) && hRec.attrChanges.length === 1, "must record heading level attrChange (#175, #177)");
        assert.equal(hRec.attrChanges[0][2], "level");
        assert.equal(hRec.attrChanges[0][3], true);
        assert.equal(hRec.attrChanges[0][4], 3);
        assert.equal(hRec.attrChanges[0][5], true);
        assert.equal(hRec.attrChanges[0][6], 4, "must record pre-tx level=4 so same-frame user edit survives revocation (#177)");
        assert.ok(Array.isArray(hRec.attrChanges[0][7]) && hRec.attrChanges[0][7][0] === hDoc.clientID);
        hDoc.transact((tr) => {
          hNode.removeAttribute("level");
          assert.equal(recordYjsRecoveryOp(hDoc, hFrag, "op-heading-rm", 0, 0, "", tr), true);
        });
        const rmRec = hDoc.getMap("xmatrix_recovery_ops").get("op-heading-rm");
        assert.ok(Array.isArray(rmRec.attrChanges) && rmRec.attrChanges.length === 1 && rmRec.attrChanges[0][3] === false, "must record attr removal even with 0 created items (#175)");
        assert.equal(rmRec.attrChanges[0][6], 3);
      } finally {
        hDoc.destroy();
      }
      // #179: Whole-doc replacement deleting a brand-new same-frame paragraph MUST capture `deletedChildren`!
      const pDoc = new Y.Doc();
      try {
        const pFrag = pDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
        prosemirrorToYXmlFragment(markdownToPageDoc("abc"), pFrag);
        pDoc.transact(() => {
          const p2 = new Y.XmlElement("paragraph");
          const t2 = new Y.XmlText();
          t2.applyDelta([{ insert: "保留" }, { insert: "这一段", attributes: { strong: {} } }]);
          p2.insert(0, [t2]);
          pFrag.insert(1, [p2]);
        });
        pDoc.transact((tr) => {
          pFrag.delete(0, pFrag.length);
          const nextP = new Y.XmlElement("paragraph");
          const nextT = new Y.XmlText();
          nextT.insert(0, "xyz");
          nextP.insert(0, [nextT]);
          pFrag.insert(0, [nextP]);
          assert.equal(recordYjsRecoveryOp(pDoc, pFrag, "op-whole-del-p2", 0, 3, "xyz", tr), true);
        });
        const delChildRec = pDoc.getMap("xmatrix_recovery_ops").get("op-whole-del-p2");
        assert.ok(Array.isArray(delChildRec.deletedChildren) && delChildRec.deletedChildren.length >= 1, "must record deleted same-frame paragraph in deletedChildren (#179)");
        const p2Entry = delChildRec.deletedChildren.find(
          (entry) => entry[4]?.t === "el" && entry[4].name === "paragraph" && entry[4].children?.[0]?.runs?.some((r) => r[0] === "保留"),
        );
        assert.ok(p2Entry, "serialized deletedChildren must preserve '保留' and formatted '这一段'");
        const p2Runs = p2Entry[4].children[0].runs;
        const fmtRuns = p2Runs.filter((r) => r.length === 9 && Array.isArray(r[8]));
        assert.ok(
          fmtRuns.some((r) => r[8][0] === "strong" && r[8][1] && typeof r[8][1] === "object"),
          "must preserve live ContentFormat [key, value] payload on deletedChildren (#189)",
        );
        const runs = p2Runs.filter((r) => r[0].length > 0);
        assert.equal(runs.length, 2);
        assert.equal(runs[0][0], "保留");
        assert.equal(runs[0][1], null);
        assert.equal(runs[0][2], pDoc.clientID);
        assert.equal(runs[1][0], "这一段");
        assert.deepEqual(runs[1][1], { strong: {} });
        assert.equal(runs[1][2], pDoc.clientID);
        assert.ok(runs[1][4]?.strong && runs[1][4].strong[0] === pDoc.clientID, "must preserve CRDT format mark IDs on deletedChildren (#181)");
        // #185: Verify deleted character tombstones are emitted in deletedChildren runs for YATA alignment
        const tDoc = new Y.Doc();
        try {
          const tFrag = tDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
          prosemirrorToYXmlFragment(markdownToPageDoc("abc"), tFrag);
          tDoc.transact(() => {
            const t = tFrag.get(0).get(0);
            t.insert(1, "Y");
            t.delete(2, 1); // delete 'b' -> leaves tombstone between 'Y' and 'c'
          });
          tDoc.transact((tr) => {
            tFrag.delete(0, tFrag.length);
            const np = new Y.XmlElement("paragraph");
            const nt = new Y.XmlText();
            nt.insert(0, "xyz");
            np.insert(0, [nt]);
            tFrag.insert(0, [np]);
            assert.equal(recordYjsRecoveryOp(tDoc, tFrag, "op-185-tomb", 0, 3, "xyz", tr), true);
          });
          const tombRec = tDoc.getMap("xmatrix_recovery_ops").get("op-185-tomb");
          const tombRuns = tombRec.deletedChildren?.[0]?.[4]?.children?.[0]?.runs ?? [];
          assert.ok(tombRuns.some((r) => r[0] === "" && r[5] === 1), "must emit tombstone run for deleted 'b' (#185)");
          const yRun = tombRuns.find((r) => r[0] === "Y");
          assert.ok(yRun && yRun.length === 8 && Array.isArray(yRun[6]) && Array.isArray(yRun[7]), "must emit exact Yjs origin & rightOrigin on deletedChildren runs (#187)");
          // #193: Verify deleted heading emits full attrHistory YATA chain (`level` 2 -> 3)
          const ahDoc = new Y.Doc();
          try {
            const ahFrag = ahDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
            prosemirrorToYXmlFragment(markdownToPageDoc("## abc"), ahFrag);
            ahDoc.transact(() => {
              ahFrag.get(0).setAttribute("level", 3);
            });
            ahDoc.transact((tr) => {
              ahFrag.delete(0, ahFrag.length);
              const np = new Y.XmlElement("paragraph");
              const nt = new Y.XmlText();
              nt.insert(0, "xyz");
              np.insert(0, [nt]);
              ahFrag.insert(0, [np]);
              assert.equal(recordYjsRecoveryOp(ahDoc, ahFrag, "op-193-attr", 0, 3, "xyz", tr), true);
            });
            const ahNode = ahDoc.getMap("xmatrix_recovery_ops").get("op-193-attr")?.deletedChildren?.[0]?.[4];
            const lvlChain = ahNode?.attrHistory?.level;
            assert.ok(Array.isArray(lvlChain) && lvlChain.length === 2, "must emit full Yjs _map attrHistory chain (#193)");
            assert.equal(lvlChain[0][2], true, "overwritten level=2 entry must be marked deleted");
            assert.equal(lvlChain[1][2], false, "live level=3 entry must not be deleted");
            assert.equal(lvlChain[1][3], 3);
            assert.deepEqual(lvlChain[1][4], [lvlChain[0][0], lvlChain[0][1]], "level=3 origin must point to level=2");
          } finally {
            ahDoc.destroy();
          }
        } finally {
          tDoc.destroy();
        }
      } finally {
        pDoc.destroy();
      }
    } finally {
      fmtDoc.destroy();
    }
  } finally {
    multiDoc.destroy();
  }
});

test("ChannelBlockYjsSession.bindInboundDeferGate defers remote AI sync and awareness during active input and merges cleanly on flush", async () => {
  const awarenessProtocol = require("y-protocols/awareness");
  const { encodePageAwareness, encodePageSync } = require("../../lib/pages/page-sync-codec.ts");
  const { serverDoc, socket, session } = await openSyncedBlockSession("blk-inbound-defer", "原文");
  let remoteDocUpdates = 0;
  let remoteAwarenessEvents = 0;
  session.doc.on("update", (_u, origin) => {
    if (origin === session) remoteDocUpdates += 1;
  });
  session.awareness.on("change", (_c, origin) => {
    if (origin === session) remoteAwarenessEvents += 1;
  });

  const aiAwarenessDoc = new Y.Doc();
  const aiAwareness = new awarenessProtocol.Awareness(aiAwarenessDoc);
  aiAwareness.setLocalState({ user: { name: "codex:1", kind: "agent" } });

  try {
    let inputProtected = true;
    session.bindInboundDeferGate(() => inputProtected);
    const docUpdatesBefore = remoteDocUpdates;
    const awarenessBefore = remoteAwarenessEvents;

    // User types/dictates locally while AI concurrently edits the same block on Hub.
    session.doc.transact(() => {
      const text = session.fragment.get(0).get(0);
      text.insert(text.length, "，人类输入");
    }, ySyncPluginKey);

    const beforeAiSv = Y.encodeStateVector(serverDoc);
    serverDoc.transact(() => {
      const text = serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT).get(0).get(0);
      text.insert(0, "AI前缀：");
    });
    const aiUpdate = Y.encodeStateAsUpdate(serverDoc, beforeAiSv);
    socket.receiveBinary(encodePageSync((encoder) => syncProtocol.writeUpdate(encoder, aiUpdate)));
    socket.receiveBinary(
      encodePageAwareness(awarenessProtocol.encodeAwarenessUpdate(aiAwareness, [aiAwarenessDoc.clientID])),
    );

    assert.equal(remoteDocUpdates, docUpdatesBefore, "must not apply remote AI Yjs update during active input");
    assert.equal(remoteAwarenessEvents, awarenessBefore, "must not apply remote AI awareness during active input");
    assert.equal(fragmentToMarkdown(session.fragment), "原文，人类输入");

    // Once user pauses or blurs, flushDeferredInbound merges both AI + human edits without loss.
    inputProtected = false;
    session.flushDeferredInbound();
    assert.equal(fragmentToMarkdown(session.fragment), "AI前缀：原文，人类输入");
    assert.ok(remoteDocUpdates > docUpdatesBefore);
    assert.ok(remoteAwarenessEvents > awarenessBefore);
    assert.ok(session.awareness.getStates().has(aiAwarenessDoc.clientID));
  } finally {
    aiAwareness.destroy();
    aiAwarenessDoc.destroy();
    session.destroy({ drainFlush: false });
    serverDoc.destroy();
  }
});

function buildDocumentServerDoc(blockIds) {
  const server = new Y.Doc();
  const fragment = server.getXmlFragment("prosemirror");
  for (const blockId of blockIds) {
    const section = new Y.XmlElement("section");
    section.setAttribute("blockId", blockId);
    fragment.push([section]);
    const doc = new Y.XmlElement("doc");
    section.push([doc]);
    prosemirrorToYXmlFragment(markdownToPageDoc(blockId), doc);
  }
  return server;
}

test("one authorized document socket backs two editable sections and a new paragraph after a protected end", async () => {
  const { documentViewFactory } = require("./channel-document-window.ts");
  const { parseChannelDocumentYjsFlushPayload } = require("@xmatrix/protocol");
  const channelId = "c1";
  const blocks = ["a", "b", "protected"].map((blockId, i) => ({ blockId, entityVersion: i + 1, editable: i < 2 }));
  const ticket = { channelId, blocks, fragment: "prosemirror", heartbeat: "ping", contentRevision: 42,
    canEdit: true, canAppend: true, protocol: "xmatrix-channel-doc-yjs-v1.test",
    socketPath: "/ws/channels/c1/document/session?scope=test" };
  const socket = createFakeSocket();
  let ticketCalls = 0;
  const acquire = documentViewFactory(async () => { ticketCalls++; return ticket; });
  const bind = blockId => acquire({ channelId, blockId, token: "test", user: { name: "Alice", color: "red" },
    createSocket: () => socket });
  const views = [bind("a"), bind("b"), bind("protected"), bind(""), bind("outside")];
  const closures = [];
  for (const view of views) view.on(event => {
    if (event.type === "closed" || event.type === "fallback") closures.push([view.id, event.reason]);
  });
  const [first, second, locked, tail] = views;
  const server = buildDocumentServerDoc(["a", "b", "protected", ""]);
  try {
    for (const view of views) view.start();
    await flushMicrotasks();
    assert.equal(ticketCalls, 1);
    socket.open();
    socket.receiveBinary(encodeNotice({ ...ticket, type: "session", crdtEpoch: "A" }));
    exchangeServerSync(socket, server);
    assert.deepEqual(closures, [["protected", "section_readonly"], ["outside", "lineage_reset"]]);
    assert.equal(locked.synced, false);
    assert.equal(locked.flush({}), false);
    assert.equal(first.fragment.doc, second.fragment.doc);
    assert.equal(second.fragment.doc, tail.fragment.doc);
    assert.equal(first.awareness, tail.awareness);
    assert.equal(fragmentToMarkdown(first.fragment), "a");
    assert.equal(fragmentToMarkdown(second.fragment), "b");
    first.bindComposingGate(() => true);
    assert.equal(second.flush({}), false);
    first.bindComposingGate(null);
    prosemirrorToYXmlFragment(markdownToPageDoc("new text"), tail.fragment);
    const result = tail.append(false, "pause");
    const dec = decoding.createDecoder(socket.sent.at(-1));
    assert.equal(decoding.readVarUint(dec), 3);
    const payload = parseChannelDocumentYjsFlushPayload(JSON.parse(decoding.readVarString(dec)));
    assert.equal(payload.mode, "append");
    assert.equal(payload.expectedContentRevision, 42);
    socket.receiveBinary(encodeNotice({ type: "committed", opId: payload.opId, channelId, contentRevision: 43,
      blocks: [...blocks, { blockId: "fresh", entityVersion: 1 }], removedBlockIds: [],
      updatedBlocks: [{ blockId: "fresh", body: "new text", entityVersion: 1 }] }));
    assert.equal((await result).blockId, "fresh");
    first.destroy();
    assert.equal(socket.closed, false);
    socket.receiveBinary(encodeNotice({ type: "closed", reason: "forbidden" }));
    assert.equal(second.synced, false);
    assert.equal(socket.closed, true);
  } finally {
    for (const view of views) view.destroy();
    server.destroy();
  }
});

test("DocumentWindow isolates concurrent outcomes and refuses to park promoted tail sections (XMATRIX-WEB-1T)", async (t) => {
  const { documentViewFactory } = require("./channel-document-window.ts");
  const { XMatrixApiError } = require("../../lib/query/api-client.ts");
  const { describeError } = require("../../lib/user-facing-error.ts");
  const { parseChannelDocumentYjsFlushPayload } = require("@xmatrix/protocol");

  const withSyncedTail = async (epoch, run) => {
    const channelId = "c-err";
    const blocks = [{ blockId: "a", entityVersion: 1, editable: true }];
    const ticket = {
      channelId,
      blocks,
      fragment: "prosemirror",
      heartbeat: "ping",
      contentRevision: 42,
      canEdit: true,
      canAppend: true,
      protocol: "xmatrix-channel-doc-yjs-v1.test",
      socketPath: "/ws/channels/c-err/document/session?scope=test",
    };
    const socket = createFakeSocket();
    const reconnect = createFakeSocket();
    const server = buildDocumentServerDoc(["a", ""]);
    const acquire = documentViewFactory(async () => ticket);
    const tail = acquire({
      channelId,
      blockId: "",
      token: "test",
      user: { name: "Alice", color: "red" },
      createSocket: () => socket.closed ? reconnect : socket,
    });
    const edit = acquire({ channelId, blockId: "a", token: "test", user: { name: "Alice", color: "red" },
      createSocket: () => socket });
    const events = [];
    tail.on((ev) => events.push(ev));
    try {
      tail.start();
      await flushMicrotasks();
      socket.open();
      socket.receiveBinary(encodeNotice({ ...ticket, type: "session", crdtEpoch: epoch }));
      exchangeServerSync(socket, server);
      await run({ socket, reconnect, ticket, server, tail, edit, events });
    } finally {
      edit.destroy();
      tail.destroy();
      server.destroy();
    }
  };

  const readLastFlush = (socket) => {
    const dec = decoding.createDecoder(socket.sent.at(-1));
    assert.equal(decoding.readVarUint(dec), 3);
    return parseChannelDocumentYjsFlushPayload(JSON.parse(decoding.readVarString(dec)));
  };

  await t.test("an append can extend membership without advancing the revision", () =>
    withSyncedTail("same-revision", async ({ socket, tail, ticket, events }) => {
      const appended = { blockId: "new", entityVersion: 1, editable: true };
      const save = tail.append(false, "submit");
      const ack = encodeNotice({ ...ticket, type: "committed", opId: readLastFlush(socket).opId,
        blocks: [...ticket.blocks, appended], appendedBlockId: "new", removedBlockIds: [],
        updatedBlocks: [{ ...appended, body: "added" }] });
      socket.receiveBinary(ack);
      socket.receiveBinary(ack);
      assert.equal((await save).blockId, "new");
      assert.equal(tail.entityVersion, 1);
      assert.equal(events.filter(event => event.type === "committed").length, 1);
    }));

  await t.test("a later window header cannot eat the pending block projection", () =>
    withSyncedTail("delayed", async ({ socket, edit, ticket }) => {
      const history = [];
      edit.onPersistent(e => history.push(e.type));
      assert.ok(edit.flush({ commandId: "save" }));
      const blocks = [{ ...ticket.blocks[0], entityVersion: 2 }];
      socket.receiveBinary(encodeNotice({ ...ticket, type: "external_sync", blocks, contentRevision: 44 }));
      const ack = encodeNotice({ ...ticket, type: "committed", opId: "save", blocks, contentRevision: 43,
        removedBlockIds: [], updatedBlocks: [{ blockId: "a", body: "saved", entityVersion: 2 }] });
      socket.receiveBinary(ack);
      socket.receiveBinary(ack);
      assert.deepEqual(history, ["external_sync", "committed", "flush_confirmed"]);
      assert.ok(edit.flush({ commandId: "next" }));
      assert.equal(readLastFlush(socket).expectedContentRevision, 44);
      socket.receiveBinary(encodeNotice({ type: "closed", reason: "forbidden" }));
    }));

  for (const closed of ["offline", "timeout", "disconnect"]) {
    await t.test(`draining settles unconfirmed once at wire close (${closed})`, async t => {
      await withSyncedTail("drain", async ({ socket, edit, tail }) => {
        t.mock.timers.enable({ apis: ["setTimeout"] });
        const errors = [];
        edit.onPersistent(e => { if (e.type === "error") errors.push([e.opId, e.code]); });
        assert.ok(edit.flush({ commandId: "drained" }));
        if (closed === "offline") socket.close(1013);
        edit.destroy();
        tail.destroy({ drainFlush: true });
        if (closed === "timeout") t.mock.timers.tick(5000);
        if (closed === "disconnect") socket.close(1013);
        assert.equal(socket.closed, true);
        assert.equal(edit.hasPendingFlush, false);
        t.mock.timers.tick(30000);
        assert.deepEqual(errors, [["drained", "document_unconfirmed"]]);
      });
    });
  }

  for (const errorFirst of [true, false]) {
    await withSyncedTail("concurrent", async ({ socket, tail, edit, events }) => {
      const errors = [];
      edit.on(event => { if (event.type === "error") errors.push(event.code); });
      prosemirrorToYXmlFragment(markdownToPageDoc("draft"), edit.fragment);
      assert.ok(edit.flush({ reason: "pause" }));
      const a = readLastFlush(socket);
      prosemirrorToYXmlFragment(markdownToPageDoc("second"), tail.fragment);
      const pending = tail.append(false, "submit");
      const b = readLastFlush(socket);
      assert.notEqual(a.opId, b.opId);
      prosemirrorToYXmlFragment(markdownToPageDoc("newer"), edit.fragment);
      const fail = () => socket.receiveBinary(encodeNotice({ type: "flush_error", opId: a.opId,
        outcome: "rejected", code: "commit_failed", message: "Rejected" }));
      const succeed = () => socket.receiveBinary(encodeNotice({ type: "committed", opId: b.opId,
        channelId: "c-err", contentRevision: 43, blocks: [{ blockId: "a", editable: true, entityVersion: 1 },
          { blockId: "fresh", editable: true, entityVersion: 1 }], removedBlockIds: [],
        updatedBlocks: [{ blockId: "fresh", body: "second", entityVersion: 1 }] }));
      (errorFirst ? fail : succeed)();
      assert.equal(edit.hasPendingFlush, !errorFirst);
      assert.equal(tail.hasPendingFlush, errorFirst);
      (errorFirst ? succeed : fail)();
      fail();
      succeed();
      assert.equal((await pending).blockId, "fresh");
      assert.deepEqual(errors, ["commit_failed"]);
      assert.equal(events.filter(e => e.type === "committed").length, 1);
      assert.equal(events.some(e => e.type === "error"), false);
      assert.equal(edit.hasPendingFlush || tail.hasPendingFlush, false);
      assert.equal(fragmentToMarkdown(edit.fragment), "newer");
      assert.equal(fragmentToMarkdown(tail.fragment), "second");
    });
  }

  await withSyncedTail("lost", async ({ socket, reconnect, ticket, server, tail, edit, events }) => {
    prosemirrorToYXmlFragment(markdownToPageDoc("unsent"), tail.fragment);
    const pending = tail.append(true, "submit");
    const id = readLastFlush(socket).opId;
    socket.receiveBinary(encodeNotice({ type: "error", code: "commit_failed", message: "legacy" }));
    socket.receiveBinary(encodeNotice({ type: "flush_error", opId: "other", outcome: "rejected", code: "forbidden" }));
    assert.equal(tail.hasPendingFlush, true);
    socket.close(1013);
    await new Promise(resolve => setTimeout(resolve, 700));
    reconnect.open();
    assert.equal(reconnect.sent.length, 0);
    reconnect.receiveBinary(encodeNotice({ ...ticket, type: "session", crdtEpoch: "lost" }));
    exchangeServerSync(reconnect, server);
    assert.equal(tail.synced, true);
    assert.equal(fragmentToMarkdown(tail.fragment), "unsent");
    assert.equal(reconnect.sent.some(frame => frame[0] === CHANNEL_BLOCK_YJS_MSG_FLUSH), false);
    assert.ok(edit.flush({ reason: "pause" }));
    reconnect.receiveBinary(encodeNotice({ type: "flush_error", outcome: "unknown", opId: id, code: "revision_conflict" }));
    await assert.rejects(pending, /not confirmed/);
    assert.equal(edit.hasPendingFlush, true);
    assert.equal(tail.hasPendingFlush, false);
    reconnect.receiveBinary(encodeNotice({ type: "closed", reason: "forbidden" }));
    assert.equal(edit.hasPendingFlush, false);
    assert.equal(tail.synced, false);
    assert.equal(events.filter(e => e.type === "error" && e.code === "document_unconfirmed").length, 1);
    assert.equal(events.at(-1).reason, "forbidden");
  });

  // 1) revision_conflict rejects with XMatrixApiError(409) without terminating an otherwise healthy window
  await withSyncedTail("E1", async ({ socket, tail, events }) => {
    const pending = tail.append(true, "submit");
    const dec = decoding.createDecoder(socket.sent.at(-1));
    assert.equal(decoding.readVarUint(dec), 3);
    const parsed = parseChannelDocumentYjsFlushPayload(JSON.parse(decoding.readVarString(dec)));
    assert.equal(parsed?.reason, "submit");

    socket.receiveBinary(encodeNotice({
      type: "flush_error", opId: parsed.opId, outcome: "rejected",
      code: "revision_conflict",
      message: "Document revision changed since window was read.",
      contentRevision: 42,
    }));
    await assert.rejects(pending, (err) => {
      assert.ok(err instanceof XMatrixApiError);
      assert.equal(err.status, 409);
      assert.equal(err.code, "revision_conflict");
      const described = describeError(err, "Couldn't send the message");
      assert.equal(described?.retryable, true);
      assert.equal(described?.reference, "revision_conflict");
      return true;
    });
    assert.equal(tail.fallback, false);
    assert.equal(socket.closed, false);
    assert.equal(events.some(e => e.type === "error" && e.opId === parsed.opId), true);
  });

  // 2) Unknown/protocol error code (invalid_flush) stays a plain Error with .code attached
  await withSyncedTail("E2", async ({ socket, tail }) => {
    const pending = tail.append(false, "pause");
    socket.receiveBinary(encodeNotice({
      type: "flush_error", opId: readLastFlush(socket).opId, outcome: "rejected",
      code: "invalid_flush",
      message: "Invalid document flush payload.",
    }));
    await assert.rejects(pending, (err) => {
      assert.equal(err instanceof XMatrixApiError, false);
      assert.equal(err.code, "invalid_flush");
      return true;
    });
  });

  const commitTailAppend = async ({ socket, server, tail, blockId, body, deferSync = false }) => {
    prosemirrorToYXmlFragment(markdownToPageDoc(body), tail.fragment);
    const appendPromise = tail.append(false, "pause");
    const appendPayload = readLastFlush(socket);
    assert.equal(appendPayload?.mode, "append");

    if (deferSync) tail.bindInboundDeferGate(() => true);
    const root = server.getXmlFragment("prosemirror");
    const tailEl = root.get(root.length - 1);
    const before = Y.encodeStateVector(server);
    server.transact(() => {
      tailEl.setAttribute("blockId", blockId);
    });
    const updateEnc = encoding.createEncoder();
    encoding.writeVarUint(updateEnc, 0);
    syncProtocol.writeUpdate(updateEnc, Y.encodeStateAsUpdate(server, before));
    socket.receiveBinary(encoding.toUint8Array(updateEnc));
    socket.receiveBinary(encodeNotice({
      type: "committed",
      opId: appendPayload.opId,
      channelId: "c-err",
      contentRevision: 43,
      blocks: [
        { blockId: "a", entityVersion: 1, editable: true },
        { blockId, entityVersion: 1, editable: true },
      ],
      removedBlockIds: [],
      updatedBlocks: [{ blockId, body, entityVersion: 1 }],
      editedAt: "2026-12-21T09:40:01Z",
    }));
    assert.equal((await appendPromise).blockId, blockId);
  };

  // 3) Once a tail Section ("") is promoted to a real blockId, canPark() becomes false
  //    while synced stays true so subsequent typing flushes continue working in place.
  await withSyncedTail("E3", async ({ socket, server, tail, events }) => {
    assert.equal(tail.canPark(), true);
    assert.equal(tail.synced, true);
    await commitTailAppend({ socket, server, tail, blockId: "fresh", body: "first draft" });

    assert.equal(tail.id, "fresh");
    assert.equal(tail.canPark(), false);
    assert.equal(tail.synced, true, "promoted tail section must remain synced for subsequent edits");

    assert.equal(tail.flush({ reason: "pause" }), true, "subsequent typing flush must send FLUSH");
    const editPayload = readLastFlush(socket);
    assert.equal(editPayload?.mode, "edit");
    assert.equal(editPayload?.expectedContentRevision, 43);

    socket.receiveBinary(encodeNotice({
      type: "committed",
      opId: editPayload.opId,
      channelId: "c-err",
      contentRevision: 44,
      blocks: [
        { blockId: "a", entityVersion: 1, editable: true },
        { blockId: "fresh", entityVersion: 2, editable: true },
      ],
      removedBlockIds: [],
      updatedBlocks: [{ blockId: "fresh", body: "first draft continued", entityVersion: 2 }],
      editedAt: "2026-12-21T09:40:03Z",
    }));
    assert.equal(events.some((e) => e.type === "committed" && e.blockId === "fresh" && e.entityVersion === 2), true);
  });

  // 4) Even if inboundDefer holds the Yjs SYNC frame that sets blockId="fresh" while the
  //    user keeps typing, the committed notice immediately promotes Section.id so subsequent
  //    flushes send mode:"edit" and committed events match the promoted blockId.
  await withSyncedTail("E4", async ({ socket, server, tail, events }) => {
    await commitTailAppend({ socket, server, tail, blockId: "fresh-deferred", body: "lead", deferSync: true });
    assert.equal(tail.id, "fresh-deferred");
    assert.equal(tail.synced, true);
    assert.equal(tail.canPark(), false);
    assert.equal(events.some((e) => e.type === "committed" && e.blockId === "fresh-deferred"), true);

    assert.equal(tail.flush({ reason: "pause" }), true);
    const editPayload = readLastFlush(socket);
    assert.equal(editPayload?.mode, "edit");
    assert.equal(editPayload?.expectedContentRevision, 43);
    tail.bindInboundDeferGate(null);
  });
});

test("document ticket expiry is distinct from permission denial", async () => {
  const { documentViewFactory } = require("./channel-document-window.ts");
  const input = { channelId: "flow", blockId: "", token: "first", user: { name: "Alice", color: "red" } };
  for (const [status, reason] of [[401, "not_authenticated"], [403, "forbidden"]]) {
    const acquire = documentViewFactory(async () => { throw Object.assign(new Error(), { status }); });
    const view = acquire(input);
    const events = [];
    view.on(event => events.push(event));
    try {
      view.start();
      await flushMicrotasks();
      assert.deepEqual(events, [{ type: "closed", reason }]);
      assert.equal(view.canPark(), false);
    } finally {
      view.destroy();
    }
  }
});

test("a rotated session token opens a fresh document window without closing the existing editor", async () => {
  const { documentViewFactory } = require("./channel-document-window.ts");
  const channelId = "c-token";
  const blocks = [
    { blockId: "a", entityVersion: 1, editable: true },
    { blockId: "b", entityVersion: 1, editable: true },
  ];
  const ticket = {
    channelId,
    blocks,
    fragment: "prosemirror",
    heartbeat: "ping",
    contentRevision: 7,
    canEdit: true,
    canAppend: true,
    protocol: "xmatrix-channel-doc-yjs-v1.test",
    socketPath: "/ws/channels/c-token/document/session?scope=test",
  };
  const socketA = createFakeSocket();
  const socketB = createFakeSocket();
  const server = buildDocumentServerDoc(["a", "b"]);
  let ticketCalls = 0;
  const acquire = documentViewFactory(async () => { ticketCalls += 1; return ticket; });
  const first = acquire({
    channelId,
    blockId: "a",
    token: "first",
    user: { name: "Alice", color: "red" },
    createSocket: () => socketA,
  });
  let second;
  const events = [];
  first.on((event) => events.push(event));
  try {
    first.start();
    await flushMicrotasks();
    socketA.open();
    socketA.receiveBinary(encodeNotice({ ...ticket, type: "session", crdtEpoch: "E1" }));
    exchangeServerSync(socketA, server);
    assert.equal(first.synced, true);

    second = acquire({
      channelId,
      blockId: "b",
      token: "second",
      user: { name: "Alice", color: "red" },
      createSocket: () => socketB,
    });
    second.start();
    await flushMicrotasks();
    socketB.open();
    socketB.receiveBinary(encodeNotice({ ...ticket, type: "session", crdtEpoch: "E2" }));
    exchangeServerSync(socketB, server);
    assert.equal(second.synced, true);
    assert.equal(ticketCalls, 2);
    assert.equal(events.some((event) => event.type === "closed" || event.type === "fallback"), false);
    assert.equal(socketA.closed, false);
    assert.equal(first.synced, true);
    assert.notEqual(first.fragment.doc, second.fragment.doc);
    first.destroy();
    assert.equal(socketA.closed, true);
    second.destroy();
  } finally {
    first.destroy();
    second?.destroy();
    server.destroy();
  }
});
