const assert = require("node:assert/strict");
const test = require("node:test");
const { QueryClient } = require("@tanstack/react-query");
require("./typescript-require.cjs").installTypeScriptRequire();
const { createHistoryBook } = require("./channel-history-book.ts");
const { startChannelHistoryRead } = require("./channel-history-read.ts");
const { createTailContiguity } = require("./tail-contiguity.ts");

const { noteChannelContentRevision, clearChannelContentRevision } = require("../../lib/relay-v2/channel-content-revision.ts");

// Each harness represents a separate workspace session.
test.afterEach(() => clearChannelContentRevision());

const row = (channelId, sequence, body = `m${sequence}`) => ({
  messageId: `${channelId}-${sequence}`,
  channelId,
  sequence,
  sentAt: new Date(1_700_000_000_000 + sequence * 1_000).toISOString(),
  body,
});

function installWindowStubs() {
  const previousWindow = global.window;
  const previousDocument = global.document;
  const timers = new Set();
  global.window = {
    setTimeout: (...args) => {
      const id = setTimeout(...args);
      timers.add(id);
      return id;
    },
    clearTimeout: (id) => {
      timers.delete(id);
      clearTimeout(id);
    },
    setInterval: () => 0,
    clearInterval: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  global.document = {
    hidden: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  return () => {
    for (const id of timers) clearTimeout(id);
    timers.clear();
    if (previousWindow === undefined) delete global.window;
    else global.window = previousWindow;
    if (previousDocument === undefined) delete global.document;
    else global.document = previousDocument;
  };
}

function makeReadHarness({ fetchChannelHistoryQuery, catalogHead, disk, initialMessages = [row("ch-1", 1, "v1")] }) {
  const historyBook = createHistoryBook({ maxMessages: 100, maxChannels: 10, maxAgeMs: 60_000 });
  if (initialMessages.length > 0) {
    historyBook.set("ch-1", initialMessages, false);
  }
  const loadingEvents = [];
  const replacedCalls = [];
  const refreshListeners = new Set();
  const tailContiguity = createTailContiguity(() => false);
  const cleanup = startChannelHistoryRead({
    adoptIncrementalHistory: (cid, messages) => historyBook.merge(cid, messages, false),
    applyChannelHistory: (cid, messages, hasOlder) => historyBook.merge(cid, messages, hasOlder),
    replaceChannelHistoryWindow: (cid, messages, hasOlder, olderPositionCursor, contentRevision, historyHeadSequence) => {
      replacedCalls.push({ cid, messages, hasOlder });
      historyBook.set(cid, messages, hasOlder, undefined, {
        resetOlderPositionCursor: true, olderPositionCursor, contentRevision, historyHeadSequence,
      });
    },
    subscribeAuthoritativeRefresh: (listener) => {
      refreshListeners.add(listener);
      return () => refreshListeners.delete(listener);
    },
    getAuthoritativeHistoryHead: () => 1,
    beginHistoryTailRead: () => () => {},
    enteredChannelIdRef: { current: catalogHead ? "previous" : "ch-1" },
    getCatalogChannel: () => ({ historyHeadSequence: catalogHead }),
    fetchChannelHistoryQuery,
    historyBook,
    historyChannelIdRef: { current: "ch-1" },
    historyPreloadKey: (_token, cid) => cid,
    historyPreloadRef: { current: { has: () => Boolean(disk?.preload) } },
    historyRefreshInFlightRef: { current: false },
    tailContiguity,
    historyTailContiguous: () => true,
    lastHumanFocusRequestRef: { current: null },
    lastHumanHistoryResponseRef: { current: null },
    mobileListFixture: null,
    preloadChannelHistory: () => {},
    productTailCacheGapRef: { current: new Map(disk ? [["ch-1", 1]] : []) },
    productTailCacheHydratedStampsRef: { current: new Map(disk ? [["ch-1", { appliedContentRevision: 1 }]] : []) },
    queryClient: new QueryClient(),
    queueChannelTimelineScroll: () => {},
    relaySocketLive: () => false,
    selectedChannelCreating: false,
    selectedChannelId: "ch-1",
    selectedChannelIdRef: { current: "ch-1" },
    selectedChannelKnown: true,
    setHistoryError: () => {},
    setLoadingHistory: (value) => loadingEvents.push(typeof value === "function" ? value(false) : value),
    token: "tok",
    userId: "u1",
    viewRef: { current: "messages" },
  });
  return {
    historyBook,
    loadingEvents,
    replacedCalls,
    triggerRefresh: (cid) => {
      for (const listener of refreshListeners) listener(cid);
    },
    cleanup,
  };
}

test("authoritative refresh rebuilds the open window in place without emptying historyBook or flashing loading", async () => {
  const restore = installWindowStubs();
  try {
    let calls = 0;
    const harness = makeReadHarness({
      fetchChannelHistoryQuery: async (_tok, _cid, opts) => {
        calls += 1;
        if (opts.afterSequence !== undefined) {
          return { messages: [], hasMore: false, contentRevision: 1 };
        }
        return {
          messages: [row("ch-1", 1, "edited-v2")],
          hasMore: false,
          contentRevision: 2,
        };
      },
    });
    // Wait for initial read to settle.
    await new Promise((r) => setTimeout(r, 20));
    harness.loadingEvents.length = 0;

    // Trigger in-place authoritative refresh while rows remain painted.
    harness.triggerRefresh("ch-1");
    assert.equal(harness.historyBook.messages("ch-1").length, 1, "held rows stay mounted during rebuild");
    assert.equal(harness.historyBook.messages("ch-1")[0].body, "v1");

    await new Promise((r) => setTimeout(r, 20));
    assert.equal(harness.replacedCalls.length, 1, "rebuilds atomically via replaceChannelHistoryWindow");
    assert.equal(harness.historyBook.messages("ch-1")[0].body, "edited-v2");
    assert.ok(!harness.loadingEvents.includes(true), "never toggles loading skeleton on in-place rebuild");
    assert.ok(calls >= 2);
    harness.cleanup?.();
  } finally {
    restore();
  }
});

test("explicit window eviction enters loading state immediately instead of exposing an empty non-loading window", async () => {
  const restore = installWindowStubs();
  try {
    let releaseReload;
    const reloadGate = new Promise((resolve) => { releaseReload = resolve; });
    let calls = 0;
    const harness = makeReadHarness({
      fetchChannelHistoryQuery: async () => {
        calls += 1;
        if (calls >= 2) await reloadGate;
        return { messages: [row("ch-1", 1, `v${calls}`)], hasMore: false };
      },
    });
    await new Promise((r) => setTimeout(r, 20));
    harness.loadingEvents.length = 0;

    // Explicit clear (e.g. channel mode/space boundary change) must mark loading=true immediately.
    harness.historyBook.delete("ch-1");
    assert.equal(harness.loadingEvents[0], true, "enters loading state immediately so EmptyConversation never flashes");

    releaseReload();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(harness.loadingEvents.at(-1), false, "clears loading once replacement lands");
    assert.equal(harness.historyBook.messages("ch-1").length, 1);
    harness.cleanup?.();
  } finally {
    restore();
  }
});

test("incremental catch-up that detects contentRevision drift rebuilds atomically via replaceChannelHistoryWindow so hard-deleted rows vanish", async () => {
  const restore = installWindowStubs();
  try {
    noteChannelContentRevision("ch-1", 1);
    const harness = makeReadHarness({
      initialMessages: [row("ch-1", 1, "keep"), row("ch-1", 2, "deleted-on-server")],
      fetchChannelHistoryQuery: async (_tok, _cid, opts) => {
        if (opts.afterSequence !== undefined) {
          return { messages: [], hasMore: false, contentRevision: 2 };
        }
        return {
          messages: [row("ch-1", 1, "keep")],
          hasMore: false,
          contentRevision: 2,
        };
      },
    });
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(harness.replacedCalls.length, 1, "heldRowsChanged triggers authoritative window replacement");
    assert.deepEqual(
      harness.historyBook.messages("ch-1").map((m) => m.messageId),
      ["ch-1-1"],
      "hard-deleted row is removed without emptying the window",
    );
    assert.ok(!harness.loadingEvents.includes(true));
    harness.cleanup?.();
  } finally {
    restore();
  }
});

test("entering a catalog-stale window rebuilds its prefix despite a confirmed incremental watermark", async () => {
  const restore = installWindowStubs();
  const requests = [];
  const full = [row("ch-1", 1), row("ch-1", 2)];
  const harness = makeReadHarness({
    catalogHead: 2,
    fetchChannelHistoryQuery: async (_token, _channelId, opts) => {
      requests.push(opts);
      return { messages: opts.afterSequence ? full.slice(1) : full, hasMore: false, contentRevision: 1 };
    },
  });
  try {
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(requests.length, 1);
    assert.equal(requests[0].afterSequence, undefined);
    assert.deepEqual(harness.historyBook.messages("ch-1"), full);
  } finally {
    harness.cleanup?.();
    restore();
  }
});

for (const preload of [false, true]) test(`disk verification consumes one authoritative window after an edit (preloaded=${preload})`, async () => {
  const restore = installWindowStubs();
  const revisions = require("../../lib/relay-v2/channel-content-revision.ts");
  const requests = [];
  revisions.noteChannelContentRevision("ch-1", 1);
  const harness = makeReadHarness({
    disk: { preload },
    initialMessages: [row("ch-1", 1, "old")],
    fetchChannelHistoryQuery: async (_tok, _cid, opts) => {
      requests.push(opts);
      return { messages: [row("ch-1", 2, "updated")], hasMore: false, contentRevision: 2,
        ...(!preload ? { replacesWindow: true } : {}) };
    },
  });
  try {
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests.length, 1);
    assert.equal(requests[0].afterSequence, preload ? undefined : 1);
    assert.equal(requests[0].ifContentRevision, preload ? undefined : 1);
    assert.equal(harness.replacedCalls.length, 1);
    assert.deepEqual(harness.historyBook.messages("ch-1").map(m => m.messageId), ["ch-1-2"]);
  } finally {
    harness.cleanup?.();
    revisions.clearChannelContentRevision("ch-1");
    restore();
  }
});
