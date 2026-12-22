"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { HUMAN_CLIENT_BROWSER_READ, HUMAN_HEARTBEAT_PING } = require("@xmatrix/protocol");
const { patchGlobals } = require("../test-fixtures.cjs");

require("../../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

globalThis.CloseEvent ??= class CloseEvent extends Event {
  constructor(type, options) {
    super(type);
    Object.assign(this, options);
  }
};

const {
  HUMAN_PACKET_MS,
  IOS_HUMAN_PACKET_MS,
  createHumanFramePackets,
  isDeferredHumanFrame,
  resolveHumanPacketMs,
} = require("./human-frame-packets.ts");
const { installHumanSharedSocketWorker } = require("./human-shared-socket-worker.ts");
const {
  SHARED_SOCKET_DISABLE_STORAGE_KEY,
  createSharedWorkerSocketOpener,
  isSharedHumanSocketEnabled,
} = require("./shared-worker-socket-transport.ts");
const { ReconnectingSocket, reconnectDelayMs } = require("./reconnecting-socket.ts");
const { SUSPENSION_GAP_MS, createResumeTracker } = require("./connectivity.ts");
const { createWorkerSocketOpener } = require("./worker-socket-transport.ts");
const { installHumanSocketWorker } = require("./human-socket-worker.ts");

const flush = () => new Promise((resolve) => setImmediate(resolve));
const dispatchEv = (target, type, props = {}) =>
  target.dispatchEvent(Object.assign(new Event(type), props));

class FakeSocket extends EventTarget {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 3;
  constructor(url = "") {
    super();
    this.url = url;
    this.readyState = FakeSocket.CONNECTING;
    this.sent = [];
    this.closedWith = null;
    this.packetListeners = new Set();
  }
  send(data) {
    this.sent.push(data);
  }
  open() {
    this.readyState = FakeSocket.OPEN;
    dispatchEv(this, "open");
  }
  receive(payload) {
    dispatchEv(this, "message", { data: typeof payload === "string" ? payload : JSON.stringify(payload) });
  }
  close(code = 1000, reason = "") {
    if (this.readyState === FakeSocket.CLOSED) return;
    this.closedWith = code;
    this.readyState = FakeSocket.CLOSED;
    dispatchEv(this, "close", { code, reason, wasClean: code === 1000 });
  }
  drop(code = 1006, reason = "") {
    this.readyState = FakeSocket.CLOSED;
    dispatchEv(this, "close", { code, reason, wasClean: code === 1000 });
  }
  subscribePackets(fn) {
    this.packetListeners.add(fn);
    return () => this.packetListeners.delete(fn);
  }
  receivePacket(frames) {
    for (const fn of this.packetListeners) fn(frames);
  }
  dispose(code = 1000) {
    this.close(code);
  }
}

test("human-frame-packets batches deferred frames, flushes barriers/first-visible at 0ms, and adapts on mobile", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const received = [];
  const buf = createHumanFramePackets({ deliver: (frames) => received.push(frames) });
  t.after(() => buf.dispose());

  for (const step of [1, 2, 3]) buf.push(JSON.stringify({ type: "enhanced_presence", step }));
  t.mock.timers.tick(15);
  assert.equal(received.length, 0);
  t.mock.timers.tick(1);
  assert.deepEqual(received[0].map((f) => f.value.step), [1, 2, 3]);

  buf.push(JSON.stringify({ type: "presence", step: 4 }));
  buf.push(JSON.stringify({ type: "message", step: 5 }));
  assert.deepEqual(received[1].map((f) => f.value.step), [4, 5]);
  buf.push("not JSON");
  assert.deepEqual(received[2], [{ kind: "raw", data: "not JSON" }]);
  buf.push(JSON.stringify({ type: "channel_updated", body: "x".repeat(1_048_576) }));
  assert.equal(received.length, 4);

  for (const [type, expected] of [
    ["observable_event", true],
    ["instance_live", true],
    ["working_presence", false],
    ["channel_live_block_draft", false],
  ]) {
    assert.equal(isDeferredHumanFrame({ type }), expected);
  }

  received.length = 0;
  for (let i = 0; i < 600; i += 1) buf.push(JSON.stringify({ type: "presence", i }));
  buf.flush();
  assert.equal(received.flat().length, 600);
  buf.push(JSON.stringify({ type: "presence", i: 600 }));
  buf.dispose();
  t.mock.timers.tick(1_000);
  assert.equal(received.flat().length, 600);

  // iOS 100ms thermal window + channel_block_state first visible text fast path
  const iosRx = [];
  const iosBuf = createHumanFramePackets({
    deliver: (frames) => iosRx.push(frames),
    packetMs: IOS_HUMAN_PACKET_MS,
  });
  t.after(() => iosBuf.dispose());
  const blk = { type: "channel_block_state", channelId: "ch", blockId: "b", entityVersion: 0, status: "streaming" };
  iosBuf.push(JSON.stringify({ ...blk, liveRev: 1, body: "   " }));
  assert.equal(iosRx.length, 0);
  iosBuf.push(JSON.stringify({ ...blk, liveRev: 2, baseLiveRev: 1, append: "first" }));
  assert.equal(iosRx.length, 1);
  iosBuf.push(JSON.stringify({ ...blk, liveRev: 3, baseLiveRev: 2, append: "more" }));
  t.mock.timers.tick(99);
  assert.equal(iosRx.length, 1);
  t.mock.timers.tick(1);
  assert.equal(iosRx.length, 2);
  iosBuf.push(JSON.stringify({ ...blk, entityVersion: 1, liveRev: 0, status: "persisted", body: "firstmore" }));
  assert.equal(iosRx.length, 3);

  const restoreNav = patchGlobals({
    navigator: { userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile Safari/537.36" },
  });
  try {
    assert.equal(resolveHumanPacketMs(), IOS_HUMAN_PACKET_MS);
    Object.defineProperty(globalThis, "navigator", { value: { userAgent: "Windows Chrome/131" }, configurable: true });
    assert.equal(resolveHumanPacketMs(), HUMAN_PACKET_MS);
  } finally {
    restoreNav();
  }
});

test("human-shared-socket-worker shares sockets, deduplicates browser_read, evicts frozen ports, and falls back", async () => {
  const connectListeners = new Set();
  const sockets = [];
  let timers = [];
  const intervals = [];
  let nowMs = 10_000;
  const worker = installHumanSharedSocketWorker(
    { addEventListener: (type, fn) => type === "connect" && connectListeners.add(fn) },
    {
      open(url) {
        const s = new FakeSocket(url);
        sockets.push(s);
        return s;
      },
      idleKeepAliveMs: 30_000,
      portLivenessIntervalMs: 15_000,
      requestTtlMs: 60_000,
      now: () => nowMs,
      setTimer: (cb, ms) => {
        const h = { cb, at: nowMs + ms, active: true };
        timers.push(h);
        return h;
      },
      clearTimer: (h) => { if (h) h.active = false; },
      setIntervalFn: (cb, ms) => {
        const h = { cb, ms, active: true };
        intervals.push(h);
        return h;
      },
      clearIntervalFn: (h) => { if (h) h.active = false; },
    },
  );
  const connectPort = () => {
    const sL = new Set();
    const cL = new Set();
    const received = [];
    const serverPort = {
      start() {},
      close() {},
      addEventListener: (t, fn) => t === "message" && sL.add(fn),
      postMessage: (data) => {
        received.push(data);
        for (const fn of cL) fn({ data });
      },
    };
    const clientPort = {
      received,
      start() {},
      close() {},
      addEventListener: (t, fn) => t === "message" && cL.add(fn),
      postMessage: (data) => {
        for (const fn of sL) fn({ data });
      },
    };
    for (const fn of connectListeners) fn({ ports: [serverPort] });
    return clientPort;
  };

  try {
    const card = connectPort();
    const panel = connectPort();
    card.postMessage({ type: "connect", url: "wss://hub/ws/humans", userId: "u1", focusKey: "ch-1", clientRole: "inline" });
    sockets[0].open();
    card.postMessage({
      type: "send",
      data: JSON.stringify({
        type: "human_connect",
        token: "tok",
        requestId: "a1",
        device: { capabilities: [HUMAN_CLIENT_BROWSER_READ] },
      }),
    });
    const auth0 = JSON.parse(sockets[0].sent[0]);
    sockets[0].receive({ type: "human_connected", requestId: auth0.requestId, user: { id: "u1" } });

    panel.postMessage({ type: "connect", url: "wss://hub/ws/humans", userId: "u1", focusKey: "ch-1", clientRole: "panel" });
    panel.postMessage({ type: "send", data: JSON.stringify({ type: "human_connect", token: "tok", requestId: "a2" }) });
    assert.equal(sockets.length, 1);
    assert.equal(sockets[0].sent.length, 1);

    // Targeted requestId routing & coalesced heartbeat ping
    const cardBefore = card.received.length;
    panel.postMessage({ type: "send", data: JSON.stringify({ type: "user_focus_channel", requestId: "fh:ch-1", channelId: "ch-1" }) });
    const sentFocus = JSON.parse(sockets[0].sent[1]);
    sockets[0].receive({ type: "channel_history", requestId: sentFocus.requestId, channelId: "ch-1", messages: [] });
    assert.equal(card.received.length, cardBefore);
    assert.equal(panel.received.at(-1).frames[0].value.requestId, "fh:ch-1");

    card.postMessage({ type: "send", data: HUMAN_HEARTBEAT_PING });
    panel.postMessage({ type: "send", data: HUMAN_HEARTBEAT_PING });
    assert.equal(sockets[0].sent.filter((s) => s === HUMAN_HEARTBEAT_PING).length, 1);
    sockets[0].receive({ type: "pong", requestId: "web-heartbeat" });
    nowMs += 25_000;
    card.postMessage({ type: "send", data: HUMAN_HEARTBEAT_PING });
    assert.equal(sockets[0].sent.filter((s) => s === HUMAN_HEARTBEAT_PING).length, 2);

    // Deduplicate browser_read_requested across sockets, liveness eviction, user partition, clear-user
    const ch2 = connectPort();
    ch2.postMessage({ type: "connect", url: "wss://hub/ws/humans", userId: "u1", focusKey: "ch-2", clientRole: "panel" });
    sockets[1].open();
    ch2.postMessage({
      type: "send",
      data: JSON.stringify({
        type: "human_connect",
        token: "tok",
        requestId: "a3",
        device: { capabilities: [HUMAN_CLIENT_BROWSER_READ] },
      }),
    });
    sockets[1].receive({ type: "human_connected", requestId: JSON.parse(sockets[1].sent[0]).requestId, user: { id: "u1" } });

    const before = [card.received.length, panel.received.length, ch2.received.length];
    sockets[0].receive({ type: "browser_read_requested", requestId: "br-dup", target: "current" });
    sockets[1].receive({ type: "browser_read_requested", requestId: "br-dup", target: "current" });
    assert.equal(
      card.received.length - before[0] + (panel.received.length - before[1]) + (ch2.received.length - before[2]),
      1,
    );

    for (let i = 0; i < 3; i += 1) for (const iv of intervals) if (iv.active) iv.cb();
    assert.ok(card.received.some((e) => e.type === "close" && e.code === 4001));

    const u2 = connectPort();
    u2.postMessage({ type: "connect", url: "wss://hub/ws/humans", userId: "u2", focusKey: "ch-1", clientRole: "panel" });
    assert.equal(sockets.length, 3);
    connectPort().postMessage({ type: "clear-user", userId: "u1" });
    assert.equal(sockets[0].readyState, 3);
    assert.equal(sockets[2].readyState, 0);
  } finally {
    worker.dispose();
  }

  // Feature switch & SharedWorker fallback
  assert.equal(isSharedHumanSocketEnabled(false), false);
  const store = new Map();
  const restore = patchGlobals({
    SharedWorker: function FakeSW() {},
    window: { localStorage: { getItem: (k) => store.get(k) ?? null } },
  });
  try {
    assert.equal(isSharedHumanSocketEnabled(true), true);
    store.set(SHARED_SOCKET_DISABLE_STORAGE_KEY, "1");
    assert.equal(isSharedHumanSocketEnabled(true), false);
  } finally {
    restore();
  }

  let fallbackCalls = 0;
  const fb = new FakeSocket("wss://hub/ws/humans");
  const opener = createSharedWorkerSocketOpener({
    createSharedWorker: () => {
      throw new Error("CSP blocked");
    },
    fallbackOpener: () => {
      fallbackCalls += 1;
      setTimeout(() => fb.open(), 0);
      return fb;
    },
    userId: "u1",
  });
  const tr = opener("wss://hub/ws/humans");
  await new Promise((r) => tr.addEventListener("open", r, { once: true }));
  assert.equal(fallbackCalls, 1);
  tr.dispose();
});

test("reconnecting-socket and worker-socket-transport handle backoff, liveness, suspend, and worker failover", async (t) => {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const restore = patchGlobals({ window: win, document: doc, navigator: { onLine: true }, WebSocket: FakeSocket });
  t.after(restore);
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });

  assert.equal(reconnectDelayMs(0, { baseMs: 1_000, maxMs: 30_000 }, () => 0), 500);
  assert.equal(reconnectDelayMs(20, { baseMs: 1_000, maxMs: 30_000 }, () => 1), 30_000);

  let now = 0;
  const tracker = createResumeTracker(() => now);
  assert.equal(tracker.resume({ hidden: true, offline: false }), null);
  now += SUSPENSION_GAP_MS + 1;
  assert.deepEqual(tracker.resume({ hidden: false, offline: false }), { suspended: true, online: false });
  tracker.markSuspended();
  assert.deepEqual(tracker.resume({ hidden: false, offline: false, online: true }), { suspended: true, online: true });

  const sockets = [];
  const attempts = { current: 0 };
  const conn = new ReconnectingSocket({
    open: async () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s;
    },
    onMessage: () => {},
    onDown: () => {},
    heartbeat: { intervalMs: 25_000, timeoutMs: 10_000, ping: (s) => s.send("ping") },
    backoff: { baseMs: 1_000, maxMs: 30_000 },
    random: () => 1,
    attempts,
  });
  conn.start();
  await flush();
  sockets[0].open();
  sockets[0].receive("data");
  t.mock.timers.tick(25_000);
  assert.deepEqual(sockets[0].sent, []);
  t.mock.timers.tick(25_000);
  assert.deepEqual(sockets[0].sent, ["ping"]);
  t.mock.timers.tick(10_000);
  await flush();
  assert.equal(sockets[0].closedWith, 4000);
  assert.equal(sockets.length, 2);

  sockets[1].open();
  conn.markHealthy();
  assert.equal(attempts.current, 0);
  doc.hidden = true;
  t.mock.timers.tick(75_000);
  assert.deepEqual(sockets[1].sent, []);
  doc.hidden = false;
  win.dispatchEvent(new Event("xmatrix:native-resume"));
  await flush();
  assert.equal(sockets.length, 3);
  conn.pause(4000);
  await flush();
  conn.stop();

  // Worker socket transport: packet ordering, close codes, crash/timeout fallback, error flush
  class ControlledWorker extends EventTarget {
    constructor() {
      super();
      this.sockets = [];
      this.terminated = false;
      installHumanSocketWorker(
        {
          postMessage: (m) => queueMicrotask(() => !this.terminated && dispatchEv(this, "message", { data: m })),
          addEventListener: (_t, fn) => {
            this.command = fn;
          },
        },
        (url) => {
          const s = new FakeSocket(url);
          this.sockets.push(s);
          return s;
        },
      );
    }
    postMessage(data) {
      this.command({ data });
    }
    terminate() {
      this.terminated = true;
    }
    crash() {
      dispatchEv(this, "error");
    }
  }

  const workers = [];
  const native = [];
  const open = createWorkerSocketOpener({
    createWorker: () => {
      const w = new ControlledWorker();
      workers.push(w);
      return w;
    },
    openNative: () => {
      const s = new FakeSocket();
      native.push(s);
      return s;
    },
  });
  const sock = open("wss://hub/ws/humans?compat=exact");
  const rx = [];
  const closes = [];
  sock.subscribePackets((p) => rx.push(p));
  sock.addEventListener("close", (e) => closes.push(e));
  t.after(() => sock.dispose());
  t.mock.timers.tick(0);
  await flush();
  const physical = workers[0].sockets[0];
  physical.open();
  await flush();
  physical.receive('{"type":"presence","step":1}');
  physical.receive('{"type":"message","step":2}');
  physical.drop(4401, "renew");
  await flush();
  assert.deepEqual(rx[0].map((f) => f.value.step), [1, 2]);
  assert.equal(closes[0].code, 4401);
  assert.equal(workers[0].terminated, true);

  // Worker crash closes with 1006 and switches next open to native
  const sock2 = open("wss://hub/ws/humans");
  const closes2 = [];
  sock2.addEventListener("close", (e) => closes2.push(e));
  t.after(() => sock2.dispose());
  t.mock.timers.tick(0);
  await flush();
  workers[1].sockets[0].open();
  await flush();
  workers[1].crash();
  assert.equal(closes2[0].code, 1006);
  const sock3 = open("wss://hub/ws/humans");
  t.after(() => sock3.dispose());
  t.mock.timers.tick(0);
  assert.equal(native.length, 1);
});
