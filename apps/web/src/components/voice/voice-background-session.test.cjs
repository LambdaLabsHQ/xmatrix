const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  createVoiceBackgroundSessionController,
  isVoiceSessionActiveState,
} = require("./voice-background-session.ts");

function createFakeDocument(initialVisibility = "visible") {
  const listeners = new Set();
  return {
    visibilityState: initialVisibility,
    addEventListener(type, listener) {
      if (type === "visibilitychange") listeners.add(listener);
    },
    removeEventListener(type, listener) {
      if (type === "visibilitychange") listeners.delete(listener);
    },
    emitVisibility(next) {
      this.visibilityState = next;
      for (const listener of [...listeners]) listener();
    },
    listenerCount() {
      return listeners.size;
    },
  };
}

function createFakeWakeLockSentinel() {
  const listeners = new Set();
  const sentinel = {
    released: false,
    releaseCalls: 0,
    async release() {
      sentinel.releaseCalls += 1;
      if (sentinel.released) return;
      sentinel.released = true;
      for (const listener of [...listeners]) listener();
    },
    addEventListener(type, listener) {
      if (type === "release") listeners.add(listener);
    },
    removeEventListener(type, listener) {
      if (type === "release") listeners.delete(listener);
    },
    simulateSystemRelease() {
      sentinel.released = true;
      for (const listener of [...listeners]) listener();
    },
  };
  return sentinel;
}

test("isVoiceSessionActiveState treats connecting, live, and muted as active", () => {
  assert.equal(isVoiceSessionActiveState("idle"), false);
  assert.equal(isVoiceSessionActiveState("error"), false);
  assert.equal(isVoiceSessionActiveState("connecting"), true);
  assert.equal(isVoiceSessionActiveState("live"), true);
  assert.equal(isVoiceSessionActiveState("muted"), true);
});

test("forwards deduplicated voice state to native bridge, skips screen wake lock, and restores audioSession", () => {
  const calls = [];
  const audioSession = { type: "auto" };
  let wakeLockRequests = 0;
  const doc = createFakeDocument("visible");

  const controller = createVoiceBackgroundSessionController({
    getBridge: () => ({
      setVoiceSessionState: async (state) => {
        calls.push(state);
      },
    }),
    getNavigator: () => ({
      audioSession,
      wakeLock: {
        request: async () => {
          wakeLockRequests += 1;
          return createFakeWakeLockSentinel();
        },
      },
    }),
    getDocument: () => doc,
  });

  controller.sync({ active: true, muted: false });
  controller.sync({ active: true, muted: false });
  controller.sync({ active: true, muted: true });
  assert.deepEqual(calls, [
    { active: true, muted: false },
    { active: true, muted: true },
  ]);
  assert.equal(audioSession.type, "play-and-record");
  assert.equal(wakeLockRequests, 0);
  assert.equal(doc.listenerCount(), 0);

  controller.sync({ active: false, muted: true });
  assert.deepEqual(calls, [
    { active: true, muted: false },
    { active: true, muted: true },
    { active: false, muted: false },
  ]);
  assert.equal(audioSession.type, "auto");

  controller.sync({ active: true, muted: false });
  controller.dispose();
  assert.deepEqual(calls.at(-1), { active: false, muted: false });
  assert.equal(audioSession.type, "auto");
});

test("browser fallback acquires screen wake lock, re-acquires on visibilitychange, and releases on stop/dispose", async () => {
  const doc = createFakeDocument("visible");
  const sentinels = [];
  const controller = createVoiceBackgroundSessionController({
    getBridge: () => null,
    getNavigator: () => ({
      wakeLock: {
        request: async (type) => {
          assert.equal(type, "screen");
          const sentinel = createFakeWakeLockSentinel();
          sentinels.push(sentinel);
          return sentinel;
        },
      },
    }),
    getDocument: () => doc,
  });

  controller.sync({ active: true, muted: false });
  await Promise.resolve();
  assert.equal(sentinels.length, 1);
  assert.equal(doc.listenerCount(), 1);

  sentinels[0].simulateSystemRelease();
  doc.emitVisibility("hidden");
  await Promise.resolve();
  assert.equal(sentinels.length, 1);

  doc.emitVisibility("visible");
  await Promise.resolve();
  assert.equal(sentinels.length, 2);

  controller.sync({ active: false, muted: false });
  assert.equal(sentinels[1].released, true);
  assert.equal(doc.listenerCount(), 0);

  controller.dispose();
});

test("releases an in-flight wake lock if the voice session stops before the request resolves", async () => {
  const doc = createFakeDocument("visible");
  let resolveRequest;
  const sentinel = createFakeWakeLockSentinel();
  const controller = createVoiceBackgroundSessionController({
    getBridge: () => null,
    getNavigator: () => ({
      wakeLock: {
        request: () => new Promise((resolve) => { resolveRequest = resolve; }),
      },
    }),
    getDocument: () => doc,
  });

  controller.sync({ active: true, muted: false });
  controller.sync({ active: false, muted: false });
  resolveRequest(sentinel);
  await Promise.resolve();
  assert.equal(sentinel.releaseCalls, 1);
});
