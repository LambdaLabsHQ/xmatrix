const assert = require("node:assert/strict");
const test = require("node:test");

require("../../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const win = new EventTarget();
const doc = Object.assign(new EventTarget(), { hidden: false });
globalThis.window = win;
globalThis.document = doc;
Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });

class FakeSocket extends EventTarget {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 3;
  constructor() {
    super();
    this.readyState = FakeSocket.CONNECTING;
    this.sent = [];
    this.closedWith = null;
  }
  send(data) { this.sent.push(data); }
  close(code) {
    if (this.readyState === FakeSocket.CLOSED) return;
    this.closedWith = code;
    this.readyState = FakeSocket.CLOSED;
  }
  open() {
    this.readyState = FakeSocket.OPEN;
    this.dispatchEvent(new Event("open"));
  }
  /** The server closed it. */
  drop(code = 1006) {
    this.readyState = FakeSocket.CLOSED;
    this.dispatchEvent(Object.assign(new Event("close"), { code }));
  }
  receive(data) {
    this.dispatchEvent(Object.assign(new Event("message"), { data }));
  }
}
globalThis.WebSocket = FakeSocket;

const { ReconnectingSocket, reconnectDelayMs } = require("./reconnecting-socket.ts");
const { createResumeTracker, SUSPENSION_GAP_MS } = require("./connectivity.ts");

const flush = () => new Promise((resolve) => setImmediate(resolve));

function harness(t, overrides = {}) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const sockets = [];
  const downs = [];
  const connection = new ReconnectingSocket({
    open: async () => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket;
    },
    onMessage: () => {},
    onDown: () => downs.push(sockets.length),
    heartbeat: { intervalMs: 25_000, timeoutMs: 10_000, ping: (socket) => socket.send("ping") },
    backoff: { baseMs: 1_000, maxMs: 30_000 },
    random: () => 1,
    ...overrides,
  });
  t.after(() => connection.stop());
  return { connection, sockets, downs };
}

/** A connection whose first socket is open. */
async function opened(t, overrides) {
  const parts = harness(t, overrides);
  parts.connection.start();
  await flush();
  parts.sockets[0].open();
  return parts;
}

test("backoff is jittered, capped, and grows until the session works", () => {
  assert.equal(reconnectDelayMs(0, { baseMs: 1_000, maxMs: 30_000 }, () => 0), 500);
  assert.equal(reconnectDelayMs(0, { baseMs: 1_000, maxMs: 30_000 }, () => 1), 1_000);
  assert.equal(reconnectDelayMs(20, { baseMs: 1_000, maxMs: 30_000 }, () => 1), 30_000);
});

test("a close redials after backoff, and never opens a second socket", async (t) => {
  const { sockets } = await opened(t);
  sockets[0].drop();
  await flush();
  t.mock.timers.tick(1_000);
  await flush();
  assert.equal(sockets.length, 2);
  // A resume while the new socket dials must not open another one.
  win.dispatchEvent(new Event("focus"));
  await flush();
  assert.equal(sockets.length, 2);
});

test("the backoff resets only when the owner says the session works", async (t) => {
  const attempts = { current: 0 };
  const { connection, sockets } = await opened(t, { attempts });
  sockets[0].drop();
  await flush();
  assert.equal(attempts.current, 1, "opening alone is not proof");
  t.mock.timers.tick(1_000);
  await flush();
  sockets[1].open();
  connection.markHealthy();
  assert.equal(attempts.current, 0);
});

test("a socket that stops answering is replaced; our own probes cannot keep it alive", async (t) => {
  const { connection, sockets } = await opened(t);
  t.mock.timers.tick(25_000);
  assert.deepEqual(sockets[0].sent, ["ping"]);
  connection.probe();
  t.mock.timers.tick(9_999);
  assert.equal(sockets[0].closedWith, null);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(sockets[0].closedWith, 4000);
  assert.equal(sockets.length, 2);
});

test("any frame counts as an answer", async (t) => {
  const { sockets } = await opened(t);
  t.mock.timers.tick(25_000);
  sockets[0].receive("pong");
  t.mock.timers.tick(10_000);
  assert.equal(sockets[0].closedWith, null);
});

test("a packet is one delivery, proves liveness even for invalid JSON, and cannot cross a dial", async (t) => {
  class PacketSocket extends FakeSocket {
    listeners = new Set();
    subscribePackets(listener) {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }
    receivePacket(frames) {
      for (const listener of this.listeners) listener(frames);
    }
    dispose(code) { this.close(code); }
  }
  const packets = [];
  const physical = [];
  const { connection } = harness(t, {
    open: async () => {
      const socket = new PacketSocket();
      physical.push(socket);
      return socket;
    },
    onMessage: () => assert.fail("packet transports must not redispatch every frame"),
    onPacket: (socket, frames) => packets.push({ socket, frames }),
  });
  connection.start();
  await flush();
  physical[0].open();
  t.mock.timers.tick(25_000);
  physical[0].receivePacket([{ kind: "raw", data: "pong" }, { kind: "json", value: { type: "presence" } }]);
  assert.equal(packets.length, 1);
  assert.equal(packets[0].socket, physical[0]);
  t.mock.timers.tick(10_000);
  assert.equal(physical[0].closedWith, null);
  connection.replace();
  await flush();
  physical[0].receivePacket([{ kind: "json", value: { type: "message", old: true } }]);
  assert.equal(packets.length, 1);
  assert.equal(physical[0].listeners.size, 0);
  assert.equal(physical.length, 2);
});

test("a server that does not answer pings is never timed out", async (t) => {
  const { sockets } = await opened(t, {
    heartbeat: { intervalMs: 25_000, timeoutMs: 10_000, ping: (socket) => socket.send("ping"), supported: () => false },
  });
  t.mock.timers.tick(60_000);
  assert.deepEqual(sockets[0].sent, []);
  assert.equal(sockets[0].closedWith, null);
});

test("a resume after a suspension replaces a socket that still says OPEN", async (t) => {
  const { sockets } = await opened(t);
  win.dispatchEvent(new Event("xmatrix:native-resume"));
  await flush();
  assert.equal(sockets[0].closedWith, 4000);
  assert.equal(sockets.length, 2);
});

test("a resume replaces its socket without a retry; only a redial that waits out backoff is one", async (t) => {
  const retries = [];
  const { sockets } = await opened(t, { onRetry: () => retries.push(sockets.length) });
  win.dispatchEvent(new Event("xmatrix:native-resume"));
  await flush();
  assert.equal(sockets.length, 2);
  assert.deepEqual(retries, [], "replacing a socket on purpose is not a failure");
  sockets[1].drop();
  await flush();
  assert.deepEqual(retries, [2]);
});

test("a resume with no socket dials at once instead of waiting out the backoff", async (t) => {
  const { connection, sockets } = harness(t, { attempts: { current: 6 } });
  connection.start();
  await flush();
  assert.equal(sockets.length, 0, "a re-created owner keeps backing off");
  win.dispatchEvent(new Event("online"));
  await flush();
  assert.equal(sockets.length, 1);
});

test("a dial that hangs is abandoned", async (t) => {
  const { connection, sockets } = harness(t);
  connection.start();
  await flush();
  t.mock.timers.tick(15_000);
  await flush();
  assert.equal(sockets[0].readyState, FakeSocket.CONNECTING);
  t.mock.timers.tick(1_000);
  await flush();
  assert.equal(sockets.length, 2);
});

test("a close the owner decides is final does not redial", async (t) => {
  const { sockets } = await opened(t, { onClose: async () => "stop" });
  sockets[0].drop(4004);
  await flush();
  t.mock.timers.tick(60_000);
  await flush();
  assert.equal(sockets.length, 1);
});

test("every subscriber agrees whether the page was suspended", () => {
  let now = 0;
  const tracker = createResumeTracker(() => now);
  assert.equal(tracker.resume({ hidden: true, offline: false }), null);
  now += SUSPENSION_GAP_MS + 1;
  assert.deepEqual(tracker.resume({ hidden: false, offline: false }), { suspended: true, online: false });
  assert.deepEqual(tracker.resume({ hidden: false, offline: false }), { suspended: false, online: false });
  tracker.markSuspended();
  assert.equal(tracker.resume({ hidden: false, offline: true }), null, "offline cannot use it yet");
  assert.deepEqual(tracker.resume({ hidden: false, offline: false, online: true }), { suspended: true, online: true });
});

test("a resume while the owner is still deciding about a close dials at once", async (t) => {
  let decide;
  const { sockets } = await opened(t, { onClose: () => new Promise((resolve) => { decide = resolve; }) });
  sockets[0].drop(4001);
  await flush();
  win.dispatchEvent(new Event("online"));
  await flush();
  assert.equal(sockets.length, 2, "the page is back; nothing waits on the decision");
  decide("reconnect");
  await flush();
  t.mock.timers.tick(60_000);
  await flush();
  assert.equal(sockets.length, 2, "the late decision does not open a second socket");
});

test("stop closes the live socket and ends every wait", async (t) => {
  const { connection, sockets, downs } = await opened(t);
  connection.stop();
  assert.equal(sockets[0].closedWith, 1000);
  assert.deepEqual(downs, [1]);
  t.mock.timers.tick(60_000);
  win.dispatchEvent(new Event("online"));
  await flush();
  assert.equal(sockets.length, 1);
});

test("heartbeat pings pause while document.hidden is true so backgrounded mobile tabs do not wake the radio", async (t) => {
  const { sockets } = await opened(t);
  doc.hidden = true;
  t.mock.timers.tick(75_000);
  await flush();
  assert.deepEqual(sockets[0].sent, [], "no heartbeat probes while hidden");
  assert.equal(sockets.length, 1, "socket is not replaced while hidden");
  doc.hidden = false;
  t.mock.timers.tick(25_000);
  await flush();
  assert.deepEqual(sockets[0].sent, ["ping"], "heartbeat resumes once visible");
});

test("a suspended native app keeps no heartbeat clock until the page is shown again", async (t) => {
  const { sockets } = await opened(t);
  win.dispatchEvent(new Event("xmatrix:native-suspend"));
  t.mock.timers.tick(75_000);
  await flush();
  assert.deepEqual(sockets[0].sent, [], "no heartbeat wakes a suspended app, even while document.hidden lags");
  doc.dispatchEvent(new Event("visibilitychange"));
  sockets[0].sent.length = 0;
  sockets[0].receive("pong");
  t.mock.timers.tick(25_000);
  t.mock.timers.tick(25_000);
  assert.deepEqual(sockets[0].sent, ["ping"], "the heartbeat clock restarts once the page is visible");
});

test("inbound traffic skips redundant radio heartbeat pings until the socket is actually idle", async (t) => {
  const { sockets } = await opened(t);
  sockets[0].receive("data");
  t.mock.timers.tick(25_000);
  assert.deepEqual(sockets[0].sent, [], "recent inbound frame proves liveness without a ping");
  t.mock.timers.tick(25_000);
  assert.deepEqual(sockets[0].sent, ["ping"], "a full silent heartbeat interval still probes");
});

test("pause and onOpenError stop keep the socket idle until replace wakes a fresh dial", async (t) => {
  let blockOpen = false;
  let openAttempts = 0;
  const { connection, sockets } = harness(t, {
    open: async () => {
      openAttempts += 1;
      if (blockOpen) throw new Error("refused-token");
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket;
    },
    onOpenError: (error) => (error instanceof Error && error.message === "refused-token" ? "stop" : "reconnect"),
  });
  connection.start();
  await flush();
  sockets[0].open();
  assert.equal(sockets.length, 1);

  blockOpen = true;
  connection.pause(4000);
  await flush();
  assert.equal(sockets[0].closedWith, 4000);
  t.mock.timers.tick(60_000);
  await flush();
  assert.equal(openAttempts, 1, "pause must not schedule backoff retries");

  // A resume wakes once, hits onOpenError("stop"), and returns to idle without retrying on timer.
  win.dispatchEvent(new Event("online"));
  await flush();
  assert.equal(openAttempts, 2);
  t.mock.timers.tick(60_000);
  await flush();
  assert.equal(openAttempts, 2, "onOpenError stop must stay idle instead of backing off");
  assert.equal(sockets.length, 1);

  // Once a fresh credential is ready, replace() dials immediately.
  blockOpen = false;
  connection.replace();
  await flush();
  assert.equal(openAttempts, 3);
  assert.equal(sockets.length, 2);
});
