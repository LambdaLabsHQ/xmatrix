const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
const test = require("node:test");

const { installTypeScriptRequire } = require("../../components/dashboard/typescript-require.cjs");

installTypeScriptRequire();

const listeners = new Map();
const target = {
  addEventListener: (type, fn) => listeners.set(type, [...(listeners.get(type) ?? []), fn]),
  removeEventListener: (type, fn) => listeners.set(type, (listeners.get(type) ?? []).filter((item) => item !== fn)),
};
function fire(type, event = {}) {
  for (const fn of listeners.get(type) ?? []) fn(event);
}
globalThis.window = { ...target, location: { origin: "https://xmatrix.test" } };
globalThis.document = { ...target, hidden: false };
Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });

const sockets = [];
class FakeSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 3;
  constructor(url, protocol) {
    this.url = url;
    this.protocol = protocol;
    this.readyState = FakeSocket.CONNECTING;
    this.handlers = new Map();
    this.closedWith = null;
    sockets.push(this);
  }
  addEventListener(type, fn) { this.handlers.set(type, [...(this.handlers.get(type) ?? []), fn]); }
  send() {}
  close(code) { this.closedWith = code; this.readyState = FakeSocket.CLOSED; }
  open() {
    this.readyState = FakeSocket.OPEN;
    for (const fn of this.handlers.get("open") ?? []) fn({});
  }
}
globalThis.WebSocket = FakeSocket;

const tickets = [];
globalThis.fetch = async (_url, init) => {
  tickets.push(init.headers.Authorization);
  return new Response(JSON.stringify({ protocol: "xmatrix-page-v2.1", socketPath: "/ws/page", canEdit: true }), { status: 200 });
};

const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function resolve(request, parent, ...rest) {
  if (request.startsWith("@/")) return resolveFilename.call(this, path.join(__dirname, "../..", request.slice(2)), parent, ...rest);
  return resolveFilename.call(this, request, parent, ...rest);
};
const { PageLiveSession } = require("./page-live-session.ts");
Module._resolveFilename = resolveFilename;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function deliverServerSyncStep1(socket) {
  const Y = require("yjs");
  const { encodePageSync } = require("./page-sync-codec.ts");
  const syncProtocol = require("y-protocols/sync");
  const server = new Y.Doc();
  for (const fn of socket.handlers.get("message") ?? []) {
    fn({ data: encodePageSync((encoder) => syncProtocol.writeSyncStep1(encoder, server)).buffer });
  }
  return server;
}

function encodeNoticeFrame(notice) {
  const encoding = require("lib0/encoding");
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, 2);
  encoding.writeVarString(encoder, JSON.stringify(notice));
  return encoding.toUint8Array(encoder).buffer;
}

test("a renewed token is used for the next ticket and keeps the document", async () => {
  tickets.length = 0;
  sockets.length = 0;
  const live = new PageLiveSession({ spaceId: "s", pageId: "p", token: "old", user: { name: "u", color: "#000" } });
  await settle();
  sockets[0].open();
  live.doc.getText("t").insert(0, "unsent edit");

  live.setToken("new");
  // Waking from sleep: hidden long enough that the OS dropped the socket.
  document.hidden = true;
  fire("visibilitychange");
  fire("pageshow", { persisted: true });
  document.hidden = false;
  fire("visibilitychange");
  await settle();

  assert.equal(sockets[0].closedWith, 4000, "the possibly dead socket is replaced");
  assert.equal(sockets.length, 2);
  assert.deepEqual(tickets, ["Bearer old", "Bearer new"]);
  assert.equal(live.doc.getText("t").toString(), "unsent edit");
  live.destroy();
});

test("an ordinary focus does not redial a working socket", async () => {
  sockets.length = 0;
  const live = new PageLiveSession({ spaceId: "s", pageId: "p", token: "t", user: { name: "u", color: "#000" } });
  await settle();
  sockets[0].open();
  fire("focus");
  await settle();
  assert.equal(sockets.length, 1);
  assert.equal(sockets[0].closedWith, null);
  live.destroy();
});

test("a new page is only its document until the first write makes it, then goes on as the made page's session", async () => {
  sockets.length = 0;
  tickets.length = 0;
  const made = [];
  const notices = [];
  const live = new PageLiveSession({ spaceId: "s", pageId: null, token: "t", user: { name: "u", color: "#000" },
    make: async (document) => { made.push(document); return { pageId: "p-new", seeded: true }; } });
  live.on((notice) => notices.push(notice.type));
  await settle();
  assert.equal(sockets.length, 0, "nothing is asked of the Hub for a page nobody wrote on");
  assert.equal(live.underway, true);

  live.doc.getText("t").insert(0, "first words");
  live.doc.getText("t").insert(11, " and more");
  await settle();
  assert.equal(made.length, 1, "made once, from the document as it was first written");
  assert.ok(made[0] instanceof Uint8Array && made[0].length > 0);
  assert.equal(live.pageId, "p-new");
  assert.deepEqual(notices.filter((type) => type === "made"), ["made"]);
  await settle();
  assert.equal(sockets.length, 1, "the made page's session is joined with the same document");
  sockets[0].open();
  assert.equal(live.underway, false);
  assert.equal(live.doc.getText("t").toString(), "first words and more");
  deliverServerSyncStep1(sockets[0]);
  live.destroy();
});

test("a new page whose making fails is made by a later write; one not seeded is not joined", async () => {
  sockets.length = 0;
  let attempts = 0;
  const now = Date.now;
  let clock = 1_000_000;
  Date.now = () => clock;
  try {
    const live = new PageLiveSession({ spaceId: "s", pageId: null, token: "t", user: { name: "u", color: "#000" },
      make: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error("offline");
        return { pageId: "p-new", seeded: false };
      } });
    live.doc.getText("t").insert(0, "a");
    await settle();
    assert.equal(live.pageId, null);
    // Typing on does not ask again at every keystroke.
    live.doc.getText("t").insert(1, "b");
    await settle();
    assert.equal(attempts, 1);
    clock += 2_000;
    live.doc.getText("t").insert(2, "c");
    await settle();
    assert.equal(attempts, 2);
    assert.equal(live.pageId, "p-new");
    await settle();
    assert.equal(sockets.length, 0, "a page made without this document opens afresh instead");
    live.destroy();
  } finally {
    Date.now = now;
  }
});

for (const phase of ["creating", "created", "opened"]) {
  test(`a new page left while ${phase} hands over its complete document before closing`, async (t) => {
    sockets.length = 0;
    let resolveMake;
    const clearedTimers = [];
    const scheduledTimers = [];
    const origSetTimeout = globalThis.setTimeout;
    const origClearTimeout = globalThis.clearTimeout;
    t.mock.method(globalThis, "setTimeout", (fn, delay, ...args) => {
      const handle = origSetTimeout(fn, delay, ...args);
      if (delay >= 1_000) scheduledTimers.push(handle);
      return handle;
    });
    t.mock.method(globalThis, "clearTimeout", (handle) => {
      clearedTimers.push(handle);
      return origClearTimeout(handle);
    });
    const live = new PageLiveSession({ spaceId: "s", pageId: null, token: "t", user: { name: "u", color: "#000" },
      make: () => new Promise((resolve) => { resolveMake = resolve; }) });
    const notices = [];
    live.on((notice) => notices.push(notice.type));
    live.doc.getText("t").insert(0, "first");
    live.doc.getText("t").insert(5, " words typed after");
    if (phase !== "creating") {
      resolveMake({ pageId: "p-new", seeded: true });
      await settle();
      await settle();
      if (phase === "opened") sockets[0].open();
    }
    live.destroy();
    live.destroy(); // Repeated disposal must not interrupt the same handoff.
    if (phase === "creating") resolveMake({ pageId: "p-new", seeded: true });
    await settle();
    await settle();
    assert.equal(sockets.length, 1, "the made page's session is joined to hand over the rest");
    const socket = sockets[0];
    const sent = [];
    socket.send = (data) => sent.push(new Uint8Array(data));
    if (phase !== "opened") socket.open();
    assert.equal(socket.closedWith, null);
    // The session's first sync message, from a document that has only what the page was made from.
    const server = deliverServerSyncStep1(socket);
    // Its answer carries everything written here, which the session takes in.
    const syncProtocol = require("y-protocols/sync");
    const decoding = require("lib0/decoding");
    const encoding = require("lib0/encoding");
    for (const data of sent) {
      const decoder = decoding.createDecoder(data);
      if (decoding.readVarUint(decoder) === 0) syncProtocol.readSyncMessage(decoder, encoding.createEncoder(), server, "client");
    }
    assert.equal(server.getText("t").toString(), "first words typed after");
    assert.notEqual(socket.closedWith, null, "then it closes");
    assert.ok(scheduledTimers.length >= 1, "leave flush schedules a bounded timer");
    assert.ok(
      scheduledTimers.every((handle) => clearedTimers.includes(handle)),
      "completing handoff clears every scheduled timer without leaking",
    );
    assert.equal(notices.includes("made"), phase !== "creating", "only a page made before leaving is opened");
  });

}

test("a new page starts directly as a materialized h1 document without triggering make until edited", async () => {
  sockets.length = 0;
  let makeCalls = 0;
  const live = new PageLiveSession({
    spaceId: "s",
    pageId: null,
    token: "t",
    user: { name: "u", color: "#000" },
    make: async () => {
      makeCalls += 1;
      return { pageId: "p-h1", seeded: true };
    },
  });
  await settle();
  assert.equal(makeCalls, 0, "initial empty h1 seed must not trigger make()");
  assert.equal(live.fragment.length, 1, "starts with a materialized heading node from frame 0");
  const first = live.fragment.get(0);
  assert.equal(first.nodeName, "heading");
  assert.equal(first.getAttribute("level"), 1);

  // First real edit writes directly into that existing h1 and persists cleanly in background.
  const Y = require("yjs");
  first.insert(0, [new Y.XmlText("新页面")]);
  await settle();
  assert.equal(makeCalls, 1);
  assert.equal(live.pageId, "p-h1");
  assert.equal(sockets.length, 1);
  sockets[0].open();
  deliverServerSyncStep1(sockets[0]);
  live.destroy();
});

test("startParked prewarms without ghost awareness, emits ticket canEdit, and park/resume toggles presence cleanly", async () => {
  sockets.length = 0;
  const notices = [];
  const live = new PageLiveSession({
    spaceId: "s",
    pageId: "p-warm",
    token: "t",
    user: { id: "u-1", name: "Daniel", color: "#123456" },
    startParked: true,
  });
  live.on((notice) => notices.push(notice));
  assert.equal(live.isParked, true);
  assert.equal(live.canPark(), true);
  assert.equal(live.awareness.getLocalState(), null, "parked prewarm publishes no local awareness state");

  await settle();
  assert.equal(live.canEdit, true, "ticket immediately populates canEdit");
  assert.ok(notices.some((n) => n.type === "access" && n.canEdit === true));

  sockets[0].open();
  assert.equal(live.connected, true);
  assert.equal(live.awareness.getLocalState(), null, "opening a parked socket keeps local presence silent");

  live.resume({ id: "u-1", name: "Daniel", color: "#123456" });
  assert.equal(live.isParked, false);
  assert.equal(live.awareness.getLocalState()?.user?.name, "Daniel");

  live.park();
  assert.equal(live.isParked, true);
  assert.equal(live.awareness.getLocalState(), null, "parking clears local awareness immediately");

  live.destroy();
  assert.equal(live.canPark(), false);
});

test("session-reset notice, 4009 close, and changed docEpoch stop reconnecting and prevent parking", async () => {
  // Case 1: explicit session-reset notice
  sockets.length = 0;
  const notices1 = [];
  const live1 = new PageLiveSession({ spaceId: "s", pageId: "p-reset-1", token: "t", user: { name: "u", color: "#000" } });
  live1.on((n) => notices1.push(n));
  await settle();
  sockets[0].open();
  for (const fn of sockets[0].handlers.get("message") ?? []) {
    fn({ data: encodeNoticeFrame({ type: "session-reset", reason: "crdt_lineage_mismatch", docEpoch: "epoch-2" }) });
  }
  await settle();
  assert.equal(live1.canPark(), false);
  assert.ok(notices1.some((n) => n.type === "session-reset"));
  assert.equal(sockets.length, 1, "must not redial after session-reset");
  live1.destroy();

  // Case 2: WebSocket close code 4009
  sockets.length = 0;
  const notices2 = [];
  const live2 = new PageLiveSession({ spaceId: "s", pageId: "p-reset-2", token: "t", user: { name: "u", color: "#000" } });
  live2.on((n) => notices2.push(n));
  await settle();
  sockets[0].open();
  for (const fn of sockets[0].handlers.get("close") ?? []) {
    fn({ code: 4009, reason: "Page session lineage reset" });
  }
  await settle();
  assert.equal(live2.canPark(), false);
  assert.ok(notices2.some((n) => n.type === "session-reset"));
  assert.equal(sockets.length, 1, "must not redial after close code 4009");
  live2.destroy();

  // Case 3: docEpoch changes on a later session notice
  sockets.length = 0;
  const notices3 = [];
  const live3 = new PageLiveSession({ spaceId: "s", pageId: "p-reset-3", token: "t", user: { name: "u", color: "#000" } });
  live3.on((n) => notices3.push(n));
  await settle();
  sockets[0].open();
  for (const fn of sockets[0].handlers.get("message") ?? []) {
    fn({ data: encodeNoticeFrame({ type: "session", headRevision: 1, canEdit: true, docEpoch: "epoch-1" }) });
  }
  assert.equal(live3.canPark(), true);
  for (const fn of sockets[0].handlers.get("message") ?? []) {
    fn({ data: encodeNoticeFrame({ type: "session", headRevision: 2, canEdit: true, docEpoch: "epoch-2" }) });
  }
  assert.equal(live3.canPark(), false);
  assert.ok(notices3.some((n) => n.type === "session-reset" && n.docEpoch === "epoch-2"));
  live3.destroy();
});

test("destroying a parked session lifts the parked guard before removing awareness", async () => {
  sockets.length = 0;
  const live = new PageLiveSession({
    spaceId: "s",
    pageId: "p-park-close",
    token: "t",
    user: { id: "u-1", name: "Daniel", color: "#123456" },
    startParked: true,
  });
  await settle();
  const sent = [];
  sockets[0].send = (data) => sent.push(new Uint8Array(data));
  sockets[0].open();
  // Simulate residual local awareness written while parked (which was suppressed by parked guard).
  live.awareness.setLocalState({ cursor: { anchor: 1, head: 1 } });
  const beforeCloseSent = sent.length;
  live.destroy();
  assert.equal(live.isParked, false);
  assert.equal(live.awareness.getLocalState(), null);
  assert.ok(sent.length > beforeCloseSent, "closing must flush awareness removal even if session was parked");
});

test("reconnect gates SyncStep1 and buffers MESSAGE_SYNC behind docEpoch verification, and IME composing gate holds L0 updates until settled", async () => {
  const Y = require("yjs");
  const { encodePageSync } = require("./page-sync-codec.ts");
  const syncProtocol = require("y-protocols/sync");
  sockets.length = 0;
  const notices = [];
  const live = new PageLiveSession({
    spaceId: "s",
    pageId: "p-epoch-gate",
    token: "t",
    user: { name: "u", color: "#000" },
  });
  live.on((n) => notices.push(n));
  try {
    await settle();

    const sent1 = [];
    sockets[0].send = (data) => sent1.push(new Uint8Array(data));
    sockets[0].open();
    for (const fn of sockets[0].handlers.get("message") ?? []) {
      fn({ data: encodeNoticeFrame({ type: "session", headRevision: 1, canEdit: true, docEpoch: "epoch-1" }) });
    }
    const server1 = deliverServerSyncStep1(sockets[0]);
    // Mark synced via SyncStep2 from server.
    for (const fn of sockets[0].handlers.get("message") ?? []) {
      fn({ data: encodePageSync((encoder) => syncProtocol.writeSyncStep2(encoder, server1)).buffer });
    }
    assert.equal(live.synced, true);

    // IME composing gate must hold uncommitted L0 doc updates until flushComposingUpdates().
    let composing = true;
    live.bindComposingGate(() => composing);
    const sentBeforeIme = sent1.length;
    live.doc.getText("t").insert(0, "ni");
    assert.equal(sent1.length, sentBeforeIme, "L0 composing update must not broadcast over WS");
    composing = false;
    live.flushComposingUpdates();
    assert.ok(sent1.length > sentBeforeIme, "settled IME updates must flush as one merged update");

    // Trigger reconnect (simulating OS wake) onto a second socket.
    document.hidden = true;
    fire("visibilitychange");
    fire("pageshow", { persisted: true });
    document.hidden = false;
    fire("visibilitychange");
    await settle();
    assert.equal(sockets.length, 2);

    const sent2 = [];
    sockets[1].send = (data) => sent2.push(new Uint8Array(data));
    sockets[1].open();
    // On reconnect (hasSyncedOnce === true), SyncStep1 must NOT be sent before session docEpoch verification.
    assert.equal(sent2.filter((buf) => buf[0] === 0).length, 0, "must not send SyncStep1 before docEpoch verification on reconnect");

    // Deliver a foreign server sync frame BEFORE session notice: must be buffered, not merged into doc.
    const foreignServer = new Y.Doc();
    foreignServer.getText("t").insert(0, "FOREIGN_LINEAGE");
    for (const fn of sockets[1].handlers.get("message") ?? []) {
      fn({ data: encodePageSync((encoder) => syncProtocol.writeUpdate(encoder, Y.encodeStateAsUpdate(foreignServer))).buffer });
    }
    assert.equal(live.doc.getText("t").toString(), "ni", "foreign sync frame must be buffered until docEpoch matches");

    // Hub announces a different docEpoch -> must emit session-reset and drop buffered foreign sync without mutating doc!
    for (const fn of sockets[1].handlers.get("message") ?? []) {
      fn({ data: encodeNoticeFrame({ type: "session", headRevision: 2, canEdit: true, docEpoch: "epoch-2" }) });
    }
    assert.equal(live.doc.getText("t").toString(), "ni", "mismatched docEpoch must never merge buffered foreign lineage");
    assert.ok(notices.some((n) => n.type === "session-reset" && n.docEpoch === "epoch-2"));
  } finally {
    live.destroy();
  }
});

test("bindInboundDeferGate buffers remote AI sync and awareness updates during active input and merges cleanly on flush", async () => {
  const Y = require("yjs");
  const awarenessProtocol = require("y-protocols/awareness");
  const syncProtocol = require("y-protocols/sync");
  const { encodePageAwareness, encodePageSync } = require("./page-sync-codec.ts");
  sockets.length = 0;

  const live = new PageLiveSession({
    spaceId: "s",
    pageId: "p-inbound-defer",
    token: "t",
    user: { name: "Daniel", color: "#000" },
  });
  let docUpdateCount = 0;
  let remoteAwarenessEvents = 0;
  live.doc.on("update", (_u, origin) => {
    if (origin === live) docUpdateCount += 1;
  });
  live.awareness.on("change", (_c, origin) => {
    if (origin === live) remoteAwarenessEvents += 1;
  });

  try {
    await settle();
    const serverDoc = new Y.Doc();
    serverDoc.getText("t").insert(0, "Base.");
    sockets[0].open();
    // Initial sync must apply even before user types.
    for (const fn of sockets[0].handlers.get("message") ?? []) {
      fn({ data: encodePageSync((encoder) => syncProtocol.writeSyncStep2(encoder, serverDoc)).buffer });
    }
    assert.equal(live.synced, true);
    assert.equal(live.doc.getText("t").toString(), "Base.");

    // User starts typing / voice dictation on mobile: arm inbound deferral gate.
    let inputProtected = true;
    live.bindInboundDeferGate(() => inputProtected);
    const updatesBefore = docUpdateCount;
    const awarenessBefore = remoteAwarenessEvents;

    // Concurrent local user edit + concurrent remote AI edit + remote AI awareness tick.
    live.doc.getText("t").insert(live.doc.getText("t").length, " Human.");
    const aiUpdate = Y.encodeStateAsUpdate(serverDoc);
    serverDoc.getText("t").insert(0, "AI: ");
    const aiDelta = Y.encodeStateAsUpdate(serverDoc, Y.encodeStateVectorFromUpdate(aiUpdate));

    const aiDoc = new Y.Doc();
    const aiAwareness = new awarenessProtocol.Awareness(aiDoc);
    aiAwareness.setLocalState({ user: { name: "codex:1", kind: "agent" } });
    const awarenessBytes = awarenessProtocol.encodeAwarenessUpdate(aiAwareness, [aiDoc.clientID]);

    for (const fn of sockets[0].handlers.get("message") ?? []) {
      fn({ data: encodePageSync((encoder) => syncProtocol.writeUpdate(encoder, aiDelta)).buffer });
      fn({ data: encodePageAwareness(awarenessBytes).buffer });
    }

    // While user input is protected, remote AI frames must NOT mutate local Y.Doc or awareness.
    assert.equal(docUpdateCount, updatesBefore, "inbound AI Yjs update must wait while user input is active");
    assert.equal(remoteAwarenessEvents, awarenessBefore, "inbound AI awareness must wait while user input is active");
    assert.equal(live.doc.getText("t").toString(), "Base. Human.");

    // Once user pauses or blurs, flushDeferredInbound merges both AI + human edits losslessly.
    inputProtected = false;
    live.flushDeferredInbound();
    assert.equal(live.doc.getText("t").toString(), "AI: Base. Human.");
    assert.ok(docUpdateCount > updatesBefore);
    assert.ok(remoteAwarenessEvents > awarenessBefore);
    assert.ok(live.awareness.getStates().has(aiDoc.clientID));

    aiAwareness.destroy();
    aiDoc.destroy();
    serverDoc.destroy();
  } finally {
    live.destroy();
  }
});
