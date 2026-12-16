const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { ReconnectingSocket } = require("../../lib/connectivity/reconnecting-socket.ts");
const { createWorkerSocketOpener } = require("../../lib/connectivity/worker-socket-transport.ts");
const { createHumanSocketTokenGuard, RefusedHumanTokenError } = require("./human-relay-token-guard.ts");

function installBrowserSocketGlobals(t, cleanup) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const win = new EventTarget();
  const priorGlobals = new Map();
  const replacements = {
    window: win,
    document: Object.assign(new EventTarget(), { hidden: false }),
    navigator: { onLine: true },
    WebSocket: { CONNECTING: 0, OPEN: 1 },
    CloseEvent: class extends Event {
      constructor(type, options) { super(type); Object.assign(this, options); }
    },
  };
  for (const [name, value] of Object.entries(replacements)) {
    priorGlobals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, value });
  }
  t.after(() => {
    cleanup?.();
    for (const [name, descriptor] of priorGlobals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });
  return { win, settle: () => new Promise((resolve) => setImmediate(resolve)) };
}

function createFakePhysicalOpener(parseSent = (value) => value) {
  const physical = [];
  const opener = createWorkerSocketOpener({
    createWorker() { throw new Error("Worker blocked by this client"); },
    openNative() {
      const socket = Object.assign(new EventTarget(), {
        readyState: 0,
        sent: [],
        open() { this.readyState = 1; this.dispatchEvent(new Event("open")); },
        receive(value) { this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(value) })); },
        send(value) { this.sent.push(parseSent(value)); },
        close(code = 1000) {
          this.readyState = 3;
          this.dispatchEvent(new CloseEvent("close", { code, reason: "", wasClean: code === 1000 }));
        },
      });
      physical.push(socket);
      return socket;
    },
  });
  return { physical, opener };
}

test("Human packets finish before reconnect policy and cannot cross into the next dial", async (t) => {
  let connection;
  const { settle } = installBrowserSocketGlobals(t, () => connection?.stop());
  const { physical, opener } = createFakePhysicalOpener();
  const calls = [];
  let allowRetry;
  const closePolicy = new Promise((resolve) => { allowRetry = resolve; });
  connection = new ReconnectingSocket({
    open: async () => opener("wss://hub.example/ws/humans"),
    onPacket: (_socket, frames) => calls.push(frames.map(frame => frame.value.step)),
    onDown: () => calls.push("down"),
    onClose: (event) => { calls.push(event.code); return closePolicy; },
    backoff: { baseMs: 1, maxMs: 1 },
    random: () => 1,
  });
  connection.start();
  await settle();
  t.mock.timers.tick(0);
  physical[0].open();

  physical[0].receive({ type: "channel_updated", step: 42 });
  assert.deepEqual(calls, [], "state is waiting in the transport packet");
  physical[0].close(4401);
  assert.deepEqual(calls, [[42], "down", 4401], "good state precedes the physical close and its policy");
  physical[0].receive({ type: "presence", step: -1 });
  t.mock.timers.tick(1_000);
  await settle();
  assert.equal(physical.length, 1, "backoff cannot bypass the pending close policy");

  allowRetry("reconnect");
  await settle();
  t.mock.timers.tick(1);
  await settle();
  t.mock.timers.tick(0);
  assert.equal(physical.length, 2);
  physical[1].open();
  physical[1].receive({ type: "presence", step: 43 });
  physical[0].receive({ type: "channel_updated", step: -2 });
  physical[1].receive({ type: "channel_updated", step: 44 });
  t.mock.timers.tick(16);
  assert.deepEqual(calls, [[42], "down", 4401, [43, 44]]);
  connection.current.send("current-dial-only");
  assert.deepEqual(physical.map(socket => socket.sent), [[], ["current-dial-only"]]);

  physical[1].receive({ type: "presence", step: 45 });
  connection.stop();
  t.mock.timers.tick(60_000);
  await settle();
  assert.deepEqual(calls, [[42], "down", 4401, [43, 44], "down"]);
  assert.equal(physical.length, 2, "stopping cancels reconnect and pending packet timers");
  assert.equal(physical[1].readyState, 3);
});

test("Human socket token guard never redials Hub with a refused token until renewal yields a distinct token", async (t) => {
  let connection;
  const { win, settle } = installBrowserSocketGlobals(t, () => connection?.stop());
  const { physical, opener } = createFakePhysicalOpener(JSON.parse);

  let currentToken = "jwt-expired-1";
  let nextRenewedToken = null;
  let renewCalls = 0;
  const guard = createHumanSocketTokenGuard({
    getCurrentToken: () => currentToken,
    renewToken: async () => {
      renewCalls += 1;
      if (nextRenewedToken) currentToken = nextRenewedToken;
      return nextRenewedToken;
    },
  });

  connection = new ReconnectingSocket({
    open: async () => {
      await guard.prepareDialToken();
      return opener("wss://hub.example/ws/humans");
    },
    onOpenError: (error) => (error instanceof RefusedHumanTokenError ? "stop" : "reconnect"),
    onOpen: (live) => {
      live.send(JSON.stringify({ type: "human_connect", token: guard.consumeDialToken() }));
    },
    onClose: async (event) => (event.code === 4401 ? guard.handleRefusal() : "reconnect"),
    backoff: { baseMs: 100, maxMs: 100 },
    random: () => 1,
  });

  connection.start();
  await settle();
  t.mock.timers.tick(0);
  physical[0].open();
  assert.deepEqual(physical[0].sent, [{ type: "human_connect", token: "jwt-expired-1" }]);

  // Hub refuses the token with 4401 and renewal cannot produce a new token (expired session).
  physical[0].close(4401);
  await settle();
  await settle();
  assert.equal(renewCalls, 1);

  // Backoff timers and resume events must NEVER open another socket to Hub with jwt-expired-1.
  t.mock.timers.tick(60_000);
  await settle();
  assert.equal(physical.length, 1, "expired session must not redial Hub on backoff");

  win.dispatchEvent(new Event("online"));
  await settle();
  await settle();
  t.mock.timers.tick(60_000);
  await settle();
  assert.equal(renewCalls, 2, "resume may check renewal once");
  assert.equal(physical.length, 1, "still un-renewable token must never dial Hub again");

  // Once a fresh token arrives (e.g. re-sign-in or cross-tab refresh), replace() connects immediately.
  currentToken = "jwt-fresh-2";
  connection.replace();
  await settle();
  t.mock.timers.tick(0);
  assert.equal(physical.length, 2);
  physical[1].open();
  assert.deepEqual(physical[1].sent, [{ type: "human_connect", token: "jwt-fresh-2" }]);

  // If Hub later refuses jwt-fresh-2 and renewal immediately succeeds with jwt-fresh-3, reconnect proceeds.
  nextRenewedToken = "jwt-fresh-3";
  physical[1].close(4401);
  await settle();
  await settle();
  t.mock.timers.tick(100);
  await settle();
  t.mock.timers.tick(0);
  assert.equal(physical.length, 3);
  physical[2].open();
  assert.deepEqual(physical[2].sent, [{ type: "human_connect", token: "jwt-fresh-3" }]);
});
