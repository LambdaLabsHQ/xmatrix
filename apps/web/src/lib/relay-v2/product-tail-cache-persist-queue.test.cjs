const assert = require("node:assert/strict");
const test = require("node:test");
require("../../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  buildProductTailCacheEntry,
  decideProductTailCacheAdmission,
} = require("./product-tail-cache.ts");
const { createProductTailCachePersistQueue } = require("./product-tail-cache-persist-queue.ts");

function fakeDiskStore(preExistingEntries = []) {
  const disk = new Map(preExistingEntries.map((entry) => [entry.channelId, entry]));
  let readAllCompleted = false;
  const ops = [];
  return {
    disk,
    ops,
    markReadAllCompleted() {
      readAllCompleted = true;
    },
    hasKnownKey(channelId) {
      return readAllCompleted ? disk.has(channelId) : undefined;
    },
    async put(entry) {
      ops.push({ kind: "put", channelId: entry.channelId, tailSequence: entry.tailSequence });
      disk.set(entry.channelId, entry);
    },
    async putMany(entries, deleteIds = []) {
      ops.push({
        kind: "putMany",
        puts: entries.map((e) => e.channelId),
        deletes: [...deleteIds],
      });
      for (const entry of entries) disk.set(entry.channelId, entry);
      for (const id of deleteIds) disk.delete(id);
    },
    async delete(channelId) {
      ops.push({ kind: "delete", channelId });
      disk.delete(channelId);
    },
    async clear() {
      ops.push({ kind: "clear" });
      disk.clear();
    },
  };
}

function manualClock(start = 1_000) {
  let current = start;
  let nextId = 1;
  const pending = new Map();
  return {
    now: () => current,
    advance(ms) {
      current += ms;
    },
    scheduleAfter(run, ms) {
      const id = nextId++;
      pending.set(id, { run, due: current + ms });
      return id;
    },
    cancelScheduled(id) {
      pending.delete(id);
    },
    runDue() {
      const ready = [...pending.entries()]
        .filter(([, item]) => item.due <= current)
        .sort((a, b) => a[1].due - b[1].due);
      for (const [id] of ready) pending.delete(id);
      for (const [, item] of ready) item.run();
    },
    get pendingCount() {
      return pending.size;
    },
  };
}

function makeEntry(channelId, messages, contentRevision = 1, cachedAt = 1_000) {
  return buildProductTailCacheEntry({
    userId: "u-1",
    channelId,
    messages,
    hasOlderMessages: false,
    cachedAt,
    contentRevision,
  });
}

function createMapBackedQueue(store, liveHistory, clock, contentRevision) {
  return createProductTailCachePersistQueue({
    getStore: () => store,
    buildEntry: (channelId) => {
      const messages = liveHistory.get(channelId);
      const rev = typeof contentRevision === "function" ? contentRevision() : contentRevision;
      return {
        ready: messages !== undefined,
        entry: messages !== undefined ? makeEntry(channelId, messages, rev, clock.now()) : null,
      };
    },
    debounceMs: 250,
    clock,
  });
}

test("focused channel writes immediately on leading edge while 100 background channels coalesce into one putMany transaction and survive offline reopen", () => {
  const clock = manualClock(5_000);
  const store = fakeDiskStore();
  store.markReadAllCompleted();
  const liveHistory = new Map();
  liveHistory.set("open-ch", [{ messageId: "m-open-1", sequence: 1, body: "Open reply 1" }]);
  for (let i = 0; i < 100; i += 1) {
    liveHistory.set(`bg-${i}`, [{ messageId: `m-bg-${i}`, sequence: 1, body: `Background ${i}` }]);
  }

  const queue = createMapBackedQueue(store, liveHistory, clock, 3);

  // Focused channel writes at 0ms leading edge without waiting for the batch timer.
  queue.schedule("open-ch", true);
  assert.equal(store.ops.length, 1);
  assert.deepEqual(store.ops[0], { kind: "put", channelId: "open-ch", tailSequence: 1 });

  // 100 distinct background channels arrive within the 250ms window: 0 synchronous IDB transactions!
  for (let i = 0; i < 100; i += 1) {
    queue.schedule(`bg-${i}`, false);
  }
  assert.equal(store.ops.length, 1, "background arrivals must not open per-channel leading-edge IDB transactions");

  // Tab hide / pagehide / Flow switch flushes pending dirty channels into ONE putMany transaction.
  queue.flushPending();
  assert.equal(store.ops.length, 2);
  assert.equal(store.ops[1].kind, "putMany");
  assert.equal(store.ops[1].puts.length, 100);
  assert.equal(clock.pendingCount, 0);

  // Offline / cold-start reopen reads the exact latest messages back under matching contentRevision.
  const reopenedOpen = store.disk.get("open-ch");
  const reopenedBg99 = store.disk.get("bg-99");
  assert.equal(
    decideProductTailCacheAdmission(reopenedOpen, { channelId: "open-ch", contentRevision: 3, historyHeadSequence: 1 }, "u-1").decision,
    "open",
  );
  assert.equal(
    decideProductTailCacheAdmission(reopenedBg99, { channelId: "bg-99", contentRevision: 3, historyHeadSequence: 1 }, "u-1").decision,
    "open",
  );
  assert.equal(reopenedBg99.messages[0].body, "Background 99");
});

test("same-window new message followed by delete/recall purge never resurrects deleted prose when batch timer expires", () => {
  const clock = manualClock(10_000);
  const preExisting = makeEntry("ch-recalled", [{ messageId: "old-1", sequence: 1, body: "Secret old prose" }], 1, 900);
  // Pre-existing on disk BEFORE readAll() finishes (hasKnownKey === undefined -> fail-closed!).
  const store = fakeDiskStore([preExisting]);
  const liveHistory = new Map([
    ["ch-recalled", [
      { messageId: "old-1", sequence: 1, body: "Secret old prose" },
      { messageId: "new-2", sequence: 2, body: "Arrived before delete" },
    ]],
    ["ch-survivor", [{ messageId: "ok-1", sequence: 1, body: "Keep me" }]],
  ]);

  const queue = createMapBackedQueue(store, liveHistory, clock, 2);

  // 1. Both channels receive messages in the same 250ms batch window.
  queue.schedule("ch-recalled", false);
  queue.schedule("ch-survivor", false);
  assert.equal(store.ops.length, 0);

  // 2. Hard delete / revision-moving recall arrives for `ch-recalled` BEFORE batch expires.
  liveHistory.delete("ch-recalled");
  queue.purge("ch-recalled");
  assert.equal(store.disk.has("ch-recalled"), false, "pre-existing disk record must be deleted immediately");

  // 3. Batch timer expires: `ch-survivor` is persisted, `ch-recalled` is NOT written back!
  clock.advance(250);
  clock.runDue();
  assert.equal(store.disk.has("ch-recalled"), false, "expired batch must never write back purged/recalled channel");
  assert.equal(store.disk.get("ch-survivor")?.messages[0]?.body, "Keep me");
});

test("in-place soft recall inside the same batch window persists the recalled tombstone, never a stale pre-recall snapshot", () => {
  const clock = manualClock(20_000);
  const store = fakeDiskStore();
  store.markReadAllCompleted();
  const liveHistory = new Map([
    ["ch-1", [{ messageId: "m-1", sequence: 1, body: "Original sensitive text" }]],
  ]);
  let revision = 4;

  const queue = createMapBackedQueue(store, liveHistory, clock, () => revision);

  // Message arrives -> queued in background batch.
  queue.schedule("ch-1", false);
  // Soft recall updates historyBook in place before the 250ms window closes.
  revision = 5;
  liveHistory.set("ch-1", [{ messageId: "m-1", sequence: 1, body: "", recalledAt: "2026-12-12T23:40:00Z" }]);
  queue.schedule("ch-1", false);

  clock.advance(250);
  clock.runDue();
  const persisted = store.disk.get("ch-1");
  assert.ok(persisted);
  assert.equal(persisted.appliedContentRevision, 5);
  assert.equal(persisted.messages[0].body, "");
  assert.equal(persisted.messages[0].recalledAt, "2026-12-12T23:40:00Z");
});

test("empty-entry delete is fail-closed before readAll completes and skipped in O(1) once readAll proves absence", () => {
  const clock = manualClock(30_000);
  const preExisting = makeEntry("ch-stale-disk", [{ messageId: "m-1", sequence: 1, body: "Old disk row" }], 1, 500);
  const store = fakeDiskStore([preExisting]);

  const queue = createProductTailCachePersistQueue({
    getStore: () => store,
    buildEntry: () => ({ ready: true, entry: null }), // No sequenced messages remain
    debounceMs: 250,
    clock,
  });

  // Before readAll() finishes, `hasKnownKey` is undefined -> fail-closed delete removes pre-existing disk bytes!
  queue.schedule("ch-stale-disk", true);
  assert.equal(store.disk.has("ch-stale-disk"), false);
  assert.equal(store.ops.at(-1)?.kind, "delete");

  // After readAll() finishes, an empty channel proved absent from disk skips redundant IDB delete transactions.
  store.markReadAllCompleted();
  const opsBefore = store.ops.length;
  queue.schedule("ch-never-persisted", true);
  assert.equal(store.ops.length, opsBefore, "known-absent key must not open a redundant IDB delete transaction");
});

test("holdTimersForPostPaintFlush cancels in-flight timers without losing dirty channels for post-paint or pagehide flush", () => {
  const clock = manualClock(40_000);
  const store = fakeDiskStore();
  store.markReadAllCompleted();
  const liveHistory = new Map([
    ["ch-focused", [{ messageId: "m-1", sequence: 1, body: "First" }]],
    ["ch-bg-1", [{ messageId: "m-2", sequence: 1, body: "Warmup 1" }]],
    ["ch-bg-2", [{ messageId: "m-3", sequence: 1, body: "Warmup 2" }]],
  ]);
  const queue = createMapBackedQueue(store, liveHistory, clock, 1);

  // Leading-edge write + trailing immediate timer on ch-focused, plus background batch timer on ch-bg-1/2.
  queue.schedule("ch-focused", true);
  liveHistory.set("ch-focused", [
    { messageId: "m-1", sequence: 1, body: "First" },
    { messageId: "m-1b", sequence: 2, body: "Rapid follow-up" },
  ]);
  queue.schedule("ch-focused", true);
  queue.schedule("ch-bg-1", false);
  queue.schedule("ch-bg-2", false);
  assert.equal(store.ops.length, 1);
  assert.ok(clock.pendingCount > 0);

  // Channel switch holds timers so Frame 0 never blocks on IDB structured clone.
  assert.equal(queue.holdTimersForPostPaintFlush(), true);
  assert.equal(clock.pendingCount, 0);
  clock.advance(500);
  clock.runDue();
  assert.equal(store.ops.length, 1, "cancelled timers must not fire mid-transition");

  // Post-paint (or pagehide) flushPending writes all held dirty channels in a single putMany transaction.
  queue.flushPending();
  assert.equal(store.ops.length, 2);
  assert.equal(store.ops[1].kind, "putMany");
  assert.deepEqual(new Set(store.ops[1].puts), new Set(["ch-focused", "ch-bg-1", "ch-bg-2"]));
  assert.equal(store.disk.get("ch-focused")?.tailSequence, 2);
  assert.equal(queue.holdTimersForPostPaintFlush(), false);
});
