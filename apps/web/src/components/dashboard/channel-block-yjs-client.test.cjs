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
  const bytes = encodeChannelBlockFlush({ notifyAgents: true, reason: "pause" });
  const dec = decoding.createDecoder(bytes);
  assert.equal(decoding.readVarUint(dec), CHANNEL_BLOCK_YJS_MSG_FLUSH);
  const parsed = parseChannelBlockYjsFlushPayload(JSON.parse(decoding.readVarString(dec)));
  assert.deepEqual(parsed, { notifyAgents: true, reason: "pause" });

  const selections = { version: 1, spaceId: "sp-1", selections: [] };
  const selectionBytes = encodeChannelBlockFlush({
    notifyAgents: true,
    reason: "blur",
    invocationSelections: selections,
  });
  const selDec = decoding.createDecoder(selectionBytes);
  assert.equal(decoding.readVarUint(selDec), CHANNEL_BLOCK_YJS_MSG_FLUSH);
  assert.deepEqual(
    parseChannelBlockYjsFlushPayload(JSON.parse(decoding.readVarString(selDec))),
    { notifyAgents: true, reason: "blur", invocationSelections: selections },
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
    assert.equal(session.flush({ notifyAgents: true, reason: "pause" }), false);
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

    // Flush sends binary FLUSH frame with notifyAgents + reason.
    assert.equal(session.flush({ notifyAgents: true, reason: "blur" }), true);
    const flushFrame = socket.sent[socket.sent.length - 1];
    const flushDec = decoding.createDecoder(flushFrame);
    assert.equal(decoding.readVarUint(flushDec), CHANNEL_BLOCK_YJS_MSG_FLUSH);
    assert.deepEqual(JSON.parse(decoding.readVarString(flushDec)), { notifyAgents: true, reason: "blur" });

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
