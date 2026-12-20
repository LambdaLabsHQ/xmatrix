const assert = require("node:assert/strict");
const test = require("node:test");
const { QueryClient } = require("@tanstack/react-query");
require("./typescript-require.cjs").installTypeScriptRequire();
const { snapshot, rebuild } = require("./history-input-fixtures.cjs");
const { createHistoryBook } = require("./channel-history-book.ts");
const { startChannelHistoryRead } = require("./channel-history-read.ts");
const { createTailContiguity } = require("./tail-contiguity.ts");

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

function makeReadHarness({ fetchChannelHistoryQuery, relaySocketLive = () => false, catalogHead, disk, preload = disk?.preload, initialRevision, initialMessages = [row("ch-1", 1, "v1")], queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }) }) {
  const historyBook = createHistoryBook({ maxMessages: 100, maxChannels: 10, maxAgeMs: 60_000 });
  if (initialMessages.length > 0) {
    rebuild(historyBook, "ch-1", initialMessages, false, { contentRevision: initialRevision });
  }
  const errorEvents = [];
  const loadingEvents = [];
  const replacedCalls = [];
  const refreshListeners = new Set();
  const tailContiguity = createTailContiguity(() => false);
  const cleanup = startChannelHistoryRead({
    adoptIncrementalHistory: (cid, messages) => historyBook.merge(cid, messages, false),
    applyChannelHistory: (input, mode, base) => {
      if (mode === "rebuild") replacedCalls.push(input);
      historyBook.applyPage(input, mode, base);
    },
    subscribeAuthoritativeRefresh: (listener) => {
      refreshListeners.add(listener);
      return () => refreshListeners.delete(listener);
    },
    getAuthoritativeHistoryHead: () => 1,
    beginHistoryTailRead: () => () => {},
    enteredChannelIdRef: { current: catalogHead ? "previous" : "ch-1" },
    getCatalogChannel: () => ({ historyHeadSequence: catalogHead }),
    fetchChannelHistoryQuery: async (token, cid, options) => {
      const page = await fetchChannelHistoryQuery(token, cid, options);
      return { ...page, snapshot: snapshot(cid, page.messages, page.hasMore, page, page.replacesWindow ? {} : options) };
    },
    historyBook,
    historyChannelIdRef: { current: "ch-1" },
    historyPreloadKey: (_token, cid) => cid,
    historyPreloadRef: { current: { has: () => Boolean(preload) } },
    selectedSpaceId: "s",
    historyRefreshInFlightRef: { current: false },
    tailContiguity,
    historyTailContiguous: () => true,
    lastHumanFocusRequestRef: { current: null },
    lastHumanHistoryResponseRef: { current: null },
    mobileListFixture: null,
    preloadChannelHistory: () => {},
    productTailCacheGapRef: { current: new Map(disk ? [["ch-1", 1]] : []) },
    productTailCacheHydratedStampsRef: { current: new Map(disk ? [["ch-1", { appliedContentRevision: 1 }]] : []) },
    queryClient,
    queueChannelTimelineScroll: () => {},
    relaySocketLive,
    selectedChannelCreating: false,
    selectedChannelId: "ch-1",
    selectedChannelIdRef: { current: "ch-1" },
    selectedChannelKnown: true,
    setHistoryError: (value) => errorEvents.push(typeof value === "function" ? value(null) : value),
    setLoadingHistory: (value) => loadingEvents.push(typeof value === "function" ? value(false) : value),
    token: "tok",
    userId: "u1",
    viewRef: { current: "messages" },
  });
  return {
    historyBook,
    queryClient,
    errorEvents,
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
    assert.equal(harness.replacedCalls.length, 1, "rebuilds atomically through the snapshot port");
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

test("incremental catch-up that detects contentRevision drift rebuilds atomically through the snapshot port so hard-deleted rows vanish", async () => {
  const restore = installWindowStubs();
  try {
    const harness = makeReadHarness({
      initialRevision: 1,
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

test("a trail alone cannot send an opening read down the delta path while its full bundle is in flight", async () => {
  const { xmatrixQueryKeys } = require("../../lib/query/query-keys.ts");
  const restore = installWindowStubs();
  const client = new QueryClient();
  const key = (name, ids) => xmatrixQueryKeys.domain({ userId: "u1" }, name, ids);
  const requests = [];
  try {
    client.setQueryData(key("conversation-memory-cursor-trail", ["ch-1"]), { spaceId: "s", entries: [] });
    for (const context of ["trail", "missing edits", "complete"]) {
      if (context !== "trail") client.setQueryData(key("conversation-page-links", ["s", "ch-1"]), []);
      const from = { kind: context === "missing edits" ? "agent" : "user" };
      const harness = makeReadHarness({
        catalogHead: 1, preload: true, queryClient: client, initialRevision: 1,
        initialMessages: [{ ...row("ch-1", 1), from }],
        fetchChannelHistoryQuery: async (_token, _cid, options) => {
          requests.push(options.afterSequence);
          return { messages: [], hasMore: false, contentRevision: 1 };
        },
      });
      await new Promise(resolve => setImmediate(resolve));
      harness.cleanup();
    }
    assert.deepEqual(requests, [undefined, undefined, 1]);
  } finally {
    client.clear();
    restore();
  }
});

for (const preload of [false, true]) test(`disk verification consumes one authoritative window after an edit (preloaded=${preload})`, async () => {
  const restore = installWindowStubs();
  const requests = [];
  const harness = makeReadHarness({
    initialRevision: 1,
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
    restore();
  }
});

test("a delta read racing a newer deletion cannot bring back the deleted message even for one frame", async () => {
  const restore = installWindowStubs();
  const requests = [];
  const { promise: delta, resolve: release } = Promise.withResolvers();
  const harness = makeReadHarness({
    initialRevision: 1,
    fetchChannelHistoryQuery: async (_token, cid, options) => {
      requests.push(options.afterSequence);
      if (options.afterSequence !== undefined) return delta;
      return { messages: [row(cid, 1)], hasMore: false, contentRevision: 2, historyHeadSequence: 2 };
    },
  });
  try {
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(requests, [1]);
    const book = harness.historyBook;
    rebuild(book, "ch-1", [row("ch-1", 1)], false, { contentRevision: 2, historyHeadSequence: 2 });
    const paints = [];
    book.subscribe(id => paints.push(book.messages(id).map(m => m.sequence)));
    release({ messages: [row("ch-1", 2, "withdrawn")], hasMore: false, contentRevision: 1 });
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(requests, [1, undefined]);
    assert.deepEqual(paints, []);
    assert.equal(book.get("ch-1").contentRevision, 2);
    assert.deepEqual(book.messages("ch-1").map(m => m.sequence), [1]);
  } finally {
    harness.cleanup();
    restore();
  }
});

test("an older page racing a newer tail leaves the whole short document on screen until a consistent read", async () => {
  const restore = installWindowStubs();
  let harness;
  try {
    let prefixRevision = 1;
    const initialMessages = [1, 2, 3].map(n => row("ch-1", n));
    const queries = [];
    harness = makeReadHarness({
      initialRevision: 1, initialMessages,
      fetchChannelHistoryQuery: async (_token, cid, opts) => {
        if (opts.afterSequence !== undefined) return { messages: [], hasMore: false, contentRevision: 1 };
        queries.push(opts.beforeMessageId);
        return opts.beforePosition
          ? { messages: [row(cid, 1, "new prefix")], hasMore: false, contentRevision: prefixRevision, historyHeadSequence: 3 }
          : { messages: [row(cid, 3, "new tail")], hasMore: true, contentRevision: 2, historyHeadSequence: 3 };
      },
    });
    await new Promise(resolve => setImmediate(resolve));
    harness.triggerRefresh("ch-1");
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(queries, [undefined, "ch-1-3"]);
    assert.deepEqual(harness.historyBook.messages("ch-1"), initialMessages);
    assert.equal(harness.historyBook.get("ch-1").contentRevision, 1);
    assert.equal(harness.loadingEvents.at(-1), false);
    prefixRevision = 2;
    harness.triggerRefresh("ch-1");
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(harness.historyBook.messages("ch-1").map(row => row.body), ["new prefix", "new tail"]);
    assert.equal(harness.historyBook.get("ch-1").contentRevision, 2);
  } finally {
    harness?.cleanup?.();
    restore();
  }
});

test("XMATRIX-WEB-1Q: cancelling an in-flight initial read via removeQueries stays silent and reloads when revalidated", async (t) => {
  const restore = installWindowStubs();
  const errorLog = t.mock.method(console, "error", () => {});
  let harness;
  try {
    let calls = 0;
    let releaseReplacement;
    const replacementGate = new Promise((resolve) => { releaseReplacement = resolve; });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    harness = makeReadHarness({
      initialMessages: [],
      queryClient,
      fetchChannelHistoryQuery: async (_tok, cid, opts) => {
        calls += 1;
        const attempt = calls;
        const data = await queryClient.fetchInfiniteQuery({
          queryKey: ["message-history", cid, ...(opts.freshWindow ? ["repair"] : [])],
          initialPageParam: null,
          queryFn: async () => {
            if (attempt === 1) return new Promise(() => {});
            await replacementGate;
            return { messages: [row(cid, 1, "fresh-after-clear")], hasMore: false, contentRevision: 2 };
          },
        });
        return data.pages[0];
      },
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls, 1);
    assert.equal(harness.historyBook.has("ch-1"), false);

    // Simulate clearChannelHistory when no window was held yet: removeQueries cancels
    // the in-flight query and openChannelRevalidation requests the replacement read.
    harness.queryClient.removeQueries({ queryKey: ["message-history", "ch-1"] });
    harness.historyBook.delete("ch-1");
    harness.triggerRefresh("ch-1");
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(calls, 2);
    assert.equal(harness.errorEvents.filter(Boolean).length, 0);
    assert.equal(errorLog.mock.callCount(), 0);
    assert.equal(harness.loadingEvents.at(-1), true, "stays in loading state until replacement resolves");

    releaseReplacement();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual(harness.historyBook.messages("ch-1").map((m) => m.body), ["fresh-after-clear"]);
    assert.equal(harness.errorEvents.filter(Boolean).length, 0);
    assert.equal(harness.loadingEvents.at(-1), false);
    assert.equal(errorLog.mock.callCount(), 0);
  } finally {
    harness?.queryClient?.clear();
    harness?.cleanup?.();
    restore();
  }
});

test("WS focusAnswered promotes an in-flight preload out of pending so hover cannot abort openBundle and sparse tails merge", async () => {
  const restore = installWindowStubs();
  const { ChannelHistoryPreload } = require("./channel-history-preload.ts");
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const historyBook = createHistoryBook({ maxMessages: 100, maxChannels: 10, maxAgeMs: 60_000 });
  // Simulate WS focus answering first with a sparse tail (2 rows while older history exists).
  rebuild(historyBook, "ch-1", [row("ch-1", 49, "ws-49"), row("ch-1", 50, "ws-50")], true, { contentRevision: 5 });

  const preload = new ChannelHistoryPreload();
  let resolvePreload;
  let preloadAborted = false;
  preload.start("ch-1", (signal) => {
    signal.addEventListener("abort", () => { preloadAborted = true; });
    return new Promise((resolve) => { resolvePreload = resolve; });
  });

  let httpCalls = 0;
  const now = performance.now();
  const openSocket = { readyState: 1 };
  const prevWebSocket = global.WebSocket;
  global.WebSocket = { OPEN: 1 };
  let cleanup;
  try {
    cleanup = startChannelHistoryRead({
      adoptIncrementalHistory: (cid, messages) => historyBook.merge(cid, messages, false),
      applyChannelHistory: (input, mode, base) => historyBook.applyPage(input, mode, base),
      getAuthoritativeHistoryHead: () => 50,
      getCatalogChannel: () => ({ historyHeadSequence: 50, contentAuthority: { contentRevision: 5 } }),
      beginHistoryTailRead: () => () => {},
      enteredChannelIdRef: { current: "ch-prev" },
      fetchChannelHistoryQuery: async () => {
        httpCalls += 1;
        return { messages: [], hasMore: false };
      },
      historyBook,
      historyChannelIdRef: { current: "ch-1" },
      historyPreloadKey: (_token, cid) => cid,
      historyPreloadRef: { current: preload },
      historyRefreshInFlightRef: { current: false },
      tailContiguity: createTailContiguity(() => true),
      historyTailContiguous: () => true,
      lastHumanFocusRequestRef: { current: { socket: openSocket, channelId: "ch-1", sentAt: now - 10 } },
      lastHumanHistoryResponseRef: { current: { channelId: "ch-1", receivedAt: now } },
      mobileListFixture: null,
      preloadChannelHistory: () => {},
      productTailCacheGapRef: { current: new Map() },
      productTailCacheHydratedStampsRef: { current: new Map() },
      queryClient,
      queueChannelTimelineScroll: () => {},
      relaySocketLive: () => true,
      selectedChannelCreating: false,
      selectedChannelId: "ch-1",
      selectedChannelIdRef: { current: "ch-1" },
      selectedChannelKnown: true,
      setHistoryError: () => {},
      setLoadingHistory: () => {},
      token: "tok",
      userId: "u1",
      viewRef: { current: "messages" },
    });

    // Moving across another sidebar row immediately after click must NOT abort ch-1's preload.
    preload.start("ch-other", async () => ({ messages: [row("ch-other", 1)] }));
    assert.equal(preloadAborted, false, "promoted preload is protected from subsequent sidebar hover");

    const expandedRows = Array.from({ length: 30 }, (_, idx) => row("ch-1", 21 + idx, `open-${21 + idx}`));
    resolvePreload({
      messages: expandedRows,
      hasMore: true,
      contentRevision: 5,
      historyHeadSequence: 50,
      snapshot: snapshot("ch-1", expandedRows, true, { contentRevision: 5, historyHeadSequence: 50 }),
    });
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.equal(httpCalls, 0, "did not issue a duplicate foreground HTTP read");
    assert.equal(historyBook.messages("ch-1").length, 30, "merged fuller preloaded tail into sparse WS window");
  } finally {
    cleanup?.();
    preload.clear();
    queryClient.clear();
    if (prevWebSocket === undefined) delete global.WebSocket;
    else global.WebSocket = prevWebSocket;
    restore();
  }
});

test("history schedules one fallback only while foregrounded without push", async () => {
  const restore = installWindowStubs();
  let live = true;
  const pending = new Set();
  try {
    for (const host of [window, document]) {
      const events = new EventTarget();
      for (const method of ["addEventListener", "removeEventListener", "dispatchEvent"]) {
        host[method] = events[method].bind(events);
      }
    }
    window.setInterval = (callback, ms) => {
      assert.equal(ms, 30_000);
      pending.add(callback);
      return callback;
    };
    window.clearInterval = (id) => pending.delete(id);
    const harness = makeReadHarness({
      relaySocketLive: () => live,
      fetchChannelHistoryQuery: async () => ({ messages: [], hasMore: false, contentRevision: 1 }),
    });
    const push = (connected) => {
      live = connected;
      window.dispatchEvent(new Event("xmatrix:human-push"));
    };
    assert.equal(pending.size, 0);
    push(false);
    push(false);
    assert.equal(pending.size, 1);
    window.dispatchEvent(new Event("xmatrix:native-suspend"));
    assert.equal(pending.size, 0);
    document.hidden = true;
    window.dispatchEvent(new Event("xmatrix:native-resume"));
    push(false);
    assert.equal(pending.size, 0);
    document.hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
    assert.equal(pending.size, 1);
    push(true);
    assert.equal(pending.size, 0);
    push(false);
    assert.equal(pending.size, 1);
    harness.cleanup();
    push(false);
    assert.equal(pending.size, 0);
  } finally {
    restore();
  }
});
