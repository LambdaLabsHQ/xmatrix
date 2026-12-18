const assert = require("node:assert/strict");
const test = require("node:test");
const { installTypeScriptRequire } = require("./typescript-require.cjs");

installTypeScriptRequire();

const { createFastChannelSwitchStore } = require("./fast-channel-switch-stage.tsx");

function makeSnapshot(id) {
  return {
    channel: { id, spaceId: "space-1", name: id, slug: id },
    timeline: [],
    hasOlderMessages: false,
    emptyMemoryContext: true,
    openingFrameVersion: {
      visitId: 2,
      refreshHistory: () => {},
      onVisible: () => {},
      required: { headSequence: 10, contentRevision: 1 },
      history: { headSequence: 10, contentRevision: 1 },
    },
  };
}

test("createFastChannelSwitchStore stages Frame-0 snapshot synchronously and flushes commitShell post-paint", async () => {
  const prevWindow = globalThis.window;
  const rafQueue = [];
  const timerQueue = [];
  globalThis.window = {
    requestAnimationFrame(cb) {
      rafQueue.push(cb);
      return rafQueue.length;
    },
    cancelAnimationFrame() {},
    setTimeout(cb) {
      timerQueue.push(cb);
      return timerQueue.length;
    },
    clearTimeout() {},
  };
  try {
    const store = createFastChannelSwitchStore();
    let notifications = 0;
    let shellCommitted = 0;
    const unsub = store.subscribe(() => {
      notifications += 1;
    });

    const snap = makeSnapshot("ch-target");
    store.stage(snap, () => {
      shellCommitted += 1;
    });

    assert.equal(store.getSnapshot(), snap, "Frame 0 sees target snapshot synchronously");
    assert.equal(shellCommitted, 0, "WorkspaceShell commit is withheld before Frame 0 paints");
    assert.equal(notifications, 1);
    assert.equal(rafQueue.length, 1);
    assert.equal(timerQueue.length, 0);

    // Frame 0 rAF fires -> posts post-paint MessageChannel without running shell commit inside rAF.
    rafQueue.shift()();
    assert.equal(shellCommitted, 0, "shell commit does not block BeginMainFrame rAF");
    assert.equal(timerQueue.length, 0, "timer waits behind MessageChannel so onVisible MessageChannel fires first");

    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(shellCommitted, 0);
    assert.equal(timerQueue.length, 1);

    // Post-paint macrotask flushes shell commit and clears staged preview atomically.
    timerQueue.shift()();
    assert.equal(shellCommitted, 1);
    assert.equal(store.getSnapshot(), null);

    unsub();
  } finally {
    globalThis.window = prevWindow;
  }
});

test("createFastChannelSwitchStore flush() promotes synchronously once and cancel() aborts pending shell commit", async () => {
  const prevWindow = globalThis.window;
  const cancelledRafs = [];
  const clearedTimers = [];
  const rafQueue = [];
  const timerQueue = [];
  globalThis.window = {
    requestAnimationFrame(cb) {
      rafQueue.push(cb);
      return rafQueue.length;
    },
    cancelAnimationFrame(id) {
      cancelledRafs.push(id);
    },
    setTimeout(cb) {
      timerQueue.push(cb);
      return timerQueue.length;
    },
    clearTimeout(id) {
      clearedTimers.push(id);
    },
  };
  try {
    const store = createFastChannelSwitchStore();
    let committedA = 0;
    store.stage(makeSnapshot("ch-a"), () => {
      committedA += 1;
    });
    // Immediate synchronous promotion (e.g. user focuses tail composer on Frame 0).
    store.flush();
    store.flush();
    assert.equal(committedA, 1, "flush() runs pending shell commit at most once");
    assert.equal(store.getSnapshot(), null);
    assert.deepEqual(cancelledRafs, [1]);

    // Stage ch-b, advance through rAF + MessageChannel to post-paint timer, then cancel.
    let committedB = 0;
    store.stage(makeSnapshot("ch-b"), () => {
      committedB += 1;
    });
    rafQueue[1]();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(timerQueue.length, 1);
    store.cancel();
    assert.equal(committedB, 0, "cancel() never invokes stale shell commit");
    assert.equal(store.getSnapshot(), null);
    assert.deepEqual(clearedTimers, [1]);

    // Stage ch-c, advance rAF and cancel BEFORE MessageChannel delivers -> zero timer scheduled.
    let committedC = 0;
    store.stage(makeSnapshot("ch-c"), () => {
      committedC += 1;
    });
    rafQueue[2]();
    store.cancel();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(committedC, 0);
    assert.equal(timerQueue.length, 1, "cancelled MessageChannel never schedules stale timer");
  } finally {
    globalThis.window = prevWindow;
  }
});
