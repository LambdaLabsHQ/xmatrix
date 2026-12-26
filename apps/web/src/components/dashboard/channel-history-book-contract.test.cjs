"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { forAll, int, bool, shuffle } = require("./test-pbt.cjs");
const { flushMicrotasks } = require("./test-fixtures.cjs");
const { QueryClient } = require("@tanstack/react-query");
const { installTypeScriptRequire } = require("./typescript-require.cjs");

installTypeScriptRequire();

const { XMatrixApiError } = require("../../lib/query/api-client.ts");
const { resolveBlockPlacementInMemory, resolveVisualInsertAnchorId } = require("@xmatrix/protocol");
const {
  buildProductTailCacheEntry,
  decideProvisionalTailCacheAdmission,
} = require("../../lib/relay-v2/product-tail-cache.ts");
const { snapshot, rebuild, mergePage, edit, admitted } = require("./history-input-fixtures.cjs");
const { decodeHistoryHead, decodeHistoryRemoval, decodeHistorySnapshot } = require("./channel-history-input.ts");
const { createHistoryBook, historyRevisionFloor } = require("./channel-history-book.ts");
const {
  commandResultHistoryMessage,
  compactChannelHistoryWindow,
  compareHistoryOrder,
  earlierPositionCursor,
  earliestPositionCursor,
  editedHistoryMessage,
  filterHistoryForChannel,
  formatMessageClockTime,
  formatMessageDateTime,
  formatMessageTimestamp,
  historyPageProvesSequenceHead,
  laterPositionCursor,
  mergeChannelHistory,
  resolveAppliedChannelHasOlder,
  resolveEffectivePresentedHead,
  resolveIncrementalCatchUpWatermark,
  samePositionCursor,
  sortChannelHistory,
} = require("./channel-history.ts");
const { needsHistoryPrefix, startChannelHistoryRead } = require("./channel-history-read.ts");
const { seedEmptyConversationMemory } = require("./channel-open-bundle-cache.ts");
const { ChannelHistoryPreload } = require("./channel-history-preload.ts");
const {
  HISTORY_WARMUP_RETRY_MS,
  channelCatalogContentRevision,
  channelCatalogHeadSequence,
  channelFrameHistoryVersion,
  channelFrameRequiredVersion,
  channelsToWarmHistory,
  historyRowOutranks,
  isCachedHistoryStaleForChannel,
  newestSequence,
  openingWarmupCandidates,
  warmedHistoryWindow,
} = require("./channel-history-warmup.ts");
const {
  createOlderHistoryPrefetcher,
  isMessageBeforePositionCursor,
  olderHistoryQueryScopeKey,
  olderPageAdvancedCursor,
  planNextOlderPrefetchCursor,
} = require("./older-history-prefetch.ts");
const { createTailContiguity } = require("./tail-contiguity.ts");
const { channelAsTimelineShows, createPresentedChannelTail } = require("./presented-channel-tail.ts");
const { createChannelBlockStreamStore, resolveBlockStreamView } = require("./channel-block-stream-store.ts");
const { blockStreamNewMessages } = require("./live-reply-rows.ts");
const { remoteInsertDraftsByAnchor } = require("./live-block-draft-state.ts");
const { appendOutgoingTimelineItems, buildTimeline } = require("./workspace-shell-recovered.tsx");

const HUMAN = { kind: "user", label: "Daniel", userId: "u-1", email: "d@example.test", identityId: "user:u-1" };
const AGENT_SENDER = {
  kind: "agent",
  identityId: "agent:ag",
  label: "antigravity",
  agentName: "antigravity",
  userId: "u-1",
  email: "",
  instanceId: "inst-1",
  instanceLabel: "antigravity:1",
  registration: { ownerUserId: "u-1", machineId: "m-1", harness: "agy" },
};

function msg(channelId, sequence, extra = {}) {
  const messageId = extra.messageId ?? `${channelId}-${sequence}`;
  return {
    messageId,
    channelId,
    sequence,
    body: `m${sequence}`,
    from: HUMAN,
    sentAt: new Date(1_700_000_000_000 + sequence * 1_000).toISOString(),
    ...extra,
  };
}

function pos(n) {
  return String(n).padStart(20, "0");
}

function installWindowStubs() {
  const prevWin = global.window;
  const prevDoc = global.document;
  const timers = new Set();
  const listeners = new Map();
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
    addEventListener: (ev, fn) => {
      const list = listeners.get(ev) ?? new Set();
      list.add(fn);
      listeners.set(ev, list);
    },
    removeEventListener: (ev, fn) => listeners.get(ev)?.delete(fn),
    dispatchEvent: (ev) => {
      for (const fn of listeners.get(ev.type) ?? []) fn(ev);
    },
  };
  global.document = { hidden: false, addEventListener: () => {}, removeEventListener: () => {} };
  return () => {
    for (const id of timers) clearTimeout(id);
    timers.clear();
    if (prevWin === undefined) delete global.window;
    else global.window = prevWin;
    if (prevDoc === undefined) delete global.document;
    else global.document = prevDoc;
  };
}

// ============================================================================
// 1. Channel History Algebra (channel-history.ts)
// ============================================================================

test("channel-history formats timestamps, merges monotonically, preserves hub judgments, and compacts windows", () => {
  const ref = new Date("2026-12-05T15:00:00.000Z");
  assert.ok(formatMessageTimestamp("2026-12-05T10:00:00.000Z", ref, "en-US", "UTC").includes("10:00"));
  assert.ok(formatMessageTimestamp("2026-12-04T10:00:00.000Z", ref, "en-US", "UTC").includes("Yesterday"));
  assert.ok(formatMessageTimestamp("2026-12-02T10:00:00.000Z", ref, "en-US", "UTC").length > 0);
  assert.ok(formatMessageTimestamp("2025-06-01T10:00:00.000Z", ref, "en-US", "UTC").includes("2025"));
  assert.equal(formatMessageTimestamp("invalid-date", ref, "en-US", "UTC"), "invalid-date");
  assert.ok(formatMessageClockTime("2026-12-05T10:00:00.000Z", "en-US", "UTC").includes("10:00"));
  assert.equal(formatMessageClockTime("invalid", "en-US", "UTC"), "invalid");
  assert.ok(formatMessageDateTime("2026-12-05T10:00:00.000Z", "en-US", "UTC").includes("UTC"));

  // Position cursor ordering and equality.
  const c1 = earliestPositionCursor([msg("c", 2, { position: pos(2) }), msg("c", 1, { position: pos(1) })]);
  const c2 = earliestPositionCursor([msg("c", 3, { position: pos(3) })]);
  assert.equal(c1.beforePosition, pos(1));
  assert.equal(samePositionCursor(c1, { beforePosition: pos(1), beforeMessageId: "c-1" }), true);
  assert.equal(earlierPositionCursor(c1, c2).beforePosition, pos(1));
  assert.equal(laterPositionCursor(c1, c2).beforePosition, pos(3));

  // History page proof & catch-up watermarks.
  assert.equal(historyPageProvesSequenceHead({ hasMore: false }), true);
  assert.equal(historyPageProvesSequenceHead({ hasMore: true }), false);
  assert.equal(historyPageProvesSequenceHead({ hasMore: false, afterSequence: 10 }), true);
  assert.equal(historyPageProvesSequenceHead({ hasMore: false, beforePosition: pos(5) }), false);
  assert.equal(resolveEffectivePresentedHead(12, 10), 10);
  assert.equal(resolveEffectivePresentedHead(12, undefined), 12);
  assert.equal(resolveEffectivePresentedHead(0, 10), 0);
  assert.equal(resolveIncrementalCatchUpWatermark({ sparseTail: true, confirmedHead: 5 }), undefined);
  assert.equal(resolveIncrementalCatchUpWatermark({ confirmedHead: 10, manifestGap: 8 }), 8);
  assert.equal(resolveIncrementalCatchUpWatermark({ confirmedHead: 10, tailContiguous: true }), 10);
  assert.equal(resolveIncrementalCatchUpWatermark({ confirmedHead: 10 }), undefined);

  // Command results and questionnaire state annotations apply in place.
  const base = [msg("c", 1)];
  const withCmd = commandResultHistoryMessage(base, {
    messageId: "c-1",
    annotationId: "cmd:1",
    payload: { status: "completed", summary: "OK" },
  });
  assert.ok(withCmd?.commandResult);
  assert.equal(commandResultHistoryMessage(base, { messageId: "missing", annotationId: "cmd:1" }), undefined);

  // Monotonic merge preserves hub judgments, attachments on stale echoes, and recall finality.
  const held = msg("c", 1, {
    body: "v2",
    entityVersion: 2,
    editedAt: "2026-12-05T10:02:00.000Z",
    attachments: [{ id: "att-1" }],
    previousBody: "v1",
  });
  const staleEcho = msg("c", 1, { body: "v1", entityVersion: 1, attachments: [] });
  const merged = mergeChannelHistory("c", [held], [staleEcho]);
  assert.equal(merged[0].body, "v2");
  assert.equal(merged[0].attachments.length, 1);

  const recalled = msg("c", 1, { recalledAt: "2026-12-05T10:05:00.000Z" });
  const afterRecall = mergeChannelHistory("c", [recalled], [held]);
  assert.equal(afterRecall[0].recalledAt, "2026-12-05T10:05:00.000Z");

  // Compaction drops oldest rows and marks hasOlderMessages; invalid limit throws.
  const compacted = compactChannelHistoryWindow("c", [msg("c", 1), msg("c", 2), msg("c", 3)], false, 2);
  assert.deepEqual(compacted.messages.map((m) => m.sequence), [2, 3]);
  assert.equal(compacted.hasOlderMessages, true);
  assert.throws(() => compactChannelHistoryWindow("c", [], false, 0));

  // resolveAppliedChannelHasOlder keeps false when contiguous held window overlaps incoming boundary at same revision.
  assert.equal(
    resolveAppliedChannelHasOlder({
      heldMessages: [msg("c", 1, { position: pos(1) }), msg("c", 2, { position: pos(2) })],
      heldHasOlder: false,
      heldOlderCursor: { beforePosition: pos(1), beforeMessageId: "c-1" },
      heldContentRevision: 5,
      incomingMessages: [msg("c", 2, { position: pos(2) }), msg("c", 3, { position: pos(3) })],
      incomingHasOlder: true,
      incomingContentRevision: 5,
    }),
    false,
  );
  assert.equal(
    resolveAppliedChannelHasOlder({
      heldMessages: [msg("c", 1)],
      heldHasOlder: false,
      heldOlderCursor: { beforePosition: pos(1), beforeMessageId: "c-1" },
      heldContentRevision: 4,
      incomingMessages: [msg("c", 2)],
      incomingHasOlder: true,
      incomingContentRevision: 5,
    }),
    true,
  );

  // Seeded PBT: mergeChannelHistory is idempotent, filters cross-channel rows, and produces sorted order.
  forAll(
    4242,
    30,
    (rng) => {
      const count = int(rng, 1, 8);
      const rows = Array.from({ length: count }, (_, i) => msg(bool(rng, 0.8) ? "c" : "other", i + 1));
      return { a: shuffle(rng, rows), b: shuffle(rng, rows) };
    },
    ({ a, b }) => {
      const once = mergeChannelHistory("c", a, b);
      const twice = mergeChannelHistory("c", once, b);
      assert.deepEqual(twice, once);
      assert.ok(once.every((m) => m.channelId === "c"));
      assert.deepEqual(once, sortChannelHistory(filterHistoryForChannel("c", once)));
      for (let i = 1; i < once.length; i += 1) {
        assert.ok(compareHistoryOrder(once[i - 1], once[i]) <= 0);
      }
    },
  );
});

// ============================================================================
// 2. Channel History Book, Revision Guards, Hydration & Local Edit Memory
// ============================================================================

test("HistoryBook isolates channels, enforces revision floors, seals windows, and protects pinned windows", () => {
  let now = 1_000;
  const book = createHistoryBook({ maxMessages: 2, maxChannels: 2, maxAgeMs: 10_000 }, () => now);
  const events = [];
  const unsub = book.subscribe((cid) => events.push(cid));

  book.pin("c1");
  const w1 = rebuild(book, "c1", [msg("c1", 1), msg("c1", 2), msg("c1", 3)], false, {
    contentRevision: 5,
    historyHeadSequence: 3,
  });
  assert.equal(Object.isFrozen(w1), true);
  assert.equal(Object.isFrozen(w1.messages[0]), true);
  assert.equal(historyRevisionFloor(w1), 5);
  assert.equal(book.messages("c1").length, 3);

  // Identical rebuild returns same reference and emits no duplicate notification.
  const prevCount = events.length;
  const w1Same = rebuild(book, "c1", [msg("c1", 1), msg("c1", 2), msg("c1", 3)], false, {
    contentRevision: 5,
    historyHeadSequence: 3,
  });
  assert.equal(w1Same, w1);
  assert.equal(events.length, prevCount);

  // Stale revision or missing authority cannot replace held revision 5.
  rebuild(book, "c1", [msg("c1", 1)], false, { contentRevision: 4, historyHeadSequence: 1 });
  assert.equal(book.messages("c1").length, 3);
  rebuild(book, "c1", [msg("c1", 1)], false, { historyHeadSequence: 1 });
  assert.equal(book.messages("c1").length, 3);

  // Contiguous socket edit advances revision; mergePage extends window; cross-channel edit ignored.
  mergePage(book, "c1", [msg("c1", 4)], false, { contentRevision: 5, historyHeadSequence: 4 });
  assert.equal(book.messages("c1").length, 4);
  edit(book, "c1", msg("c1", 2, { body: "v2", editedAt: "2026-12-05T10:00:00Z", entityVersion: 2 }), 6);
  assert.equal(book.get("c1")?.contentRevision, 6);
  assert.equal(book.messages("c1")[1].body, "v2");

  // Unpinned channels compact and evict while pinned c1 stays whole.
  now = 2_000;
  rebuild(book, "c2", [msg("c2", 1), msg("c2", 2), msg("c2", 3)], false, { contentRevision: 1, historyHeadSequence: 3 });
  assert.equal(book.messages("c2").length, 2);
  assert.equal(book.get("c2")?.hasOlderMessages, true);
  now = 3_000;
  rebuild(book, "c3", [msg("c3", 1)], false, { contentRevision: 1, historyHeadSequence: 1 });
  assert.equal(book.has("c1"), true);
  assert.equal(book.has("c2"), false);
  assert.equal(book.has("c3"), true);

  // Invalidation preserves painted rows while setting pendingRevision floor and removing deleted row.
  book.invalidate(
    "c1",
    decodeHistoryRemoval({
      type: "channel_message_updated",
      channelId: "c1",
      message: msg("c1", 1, { deletedAt: "2026-12-05T10:00:00.000Z" }),
      contentAuthority: { protocolVersion: 1, contentRevision: 7 },
    }),
  );
  assert.equal(book.get("c1")?.contentRevision, undefined);
  assert.equal(book.get("c1")?.pendingRevision, 7);
  assert.deepEqual(book.messages("c1").map((m) => m.messageId), ["c1-2", "c1-3", "c1-4"]);

  // ConfirmHead updates only matching revision; peer merge creates provisional preview without certifying.
  book.confirmHead(
    decodeHistoryHead({
      type: "channel_history",
      unchanged: true,
      channelId: "c3",
      historyHeadSequence: 4,
      contentAuthority: { protocolVersion: 1, contentRevision: 1 },
    }),
  );
  assert.equal(book.get("c3")?.historyHeadSequence, 4);
  now = 4_000;
  book.mergePeer("c4", [msg("c4", 1)], true);
  assert.equal(book.get("c4")?.provisional, true);
  assert.equal(book.snapshot("c4"), undefined);
  assert.equal(book.deleteProvisional("c4"), true);
  assert.equal(book.has("c4"), false);

  // Plain objects cannot bypass history-input tokens.
  assert.throws(() => book.applyPage({ channelId: "c1", messages: [] }, "rebuild"));
  unsub();
});

test("HistoryBook handles disk hydration, provisional promotion, warmPage, and local flow edit lifecycle", async () => {
  const storage = new Map();
  const storageLike = {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: (k) => storage.delete(k),
  };
  const book = createHistoryBook(
    {
      maxMessages: 50,
      maxChannels: 5,
      maxAgeMs: 60_000,
      accountId: "acct-1",
      storage: storageLike,
    },
    () => 100,
  );

  // Provisional disk hydration promotes cleanly in place upon catalog admission.
  const entry = buildProductTailCacheEntry({
    userId: "reader",
    channelId: "disk-1",
    messages: [msg("disk-1", 1), msg("disk-1", 2)],
    hasOlderMessages: false,
    contentRevision: 3,
    cachedAt: 100,
  });
  const prov = decideProvisionalTailCacheAdmission(entry, "disk-1", "reader");
  assert.equal(prov.decision, "provisional");
  assert.equal(book.hydrateProvisional(prov), true);
  assert.equal(book.get("disk-1")?.provisional, true);
  assert.equal(book.hydrate(admitted("disk-1", entry.messages, 3)), true);
  assert.equal(book.get("disk-1")?.provisional, undefined);
  assert.equal(book.get("disk-1")?.contentRevision, 3);

  // warmPage initializes empty channel and fills missing rows at identical revision.
  assert.equal(book.warmPage(snapshot("warm-1", [msg("warm-1", 2)], true, { contentRevision: 2, historyHeadSequence: 2 })), true);
  assert.equal(book.warmPage(snapshot("warm-1", [msg("warm-1", 1), msg("warm-1", 2)], false, { contentRevision: 2, historyHeadSequence: 2 })), true);
  assert.equal(book.messages("warm-1").length, 2);

  // Local edit lifecycle: beginChange -> document projects optimistic text -> acknowledge clears -> failed edit discardable.
  const op = book.beginChange({ channelId: "disk-1", messageId: "disk-1-1", body: "Edited locally", baseBody: "m1" });
  assert.equal(book.document("disk-1")?.messages[0].body, "Edited locally");
  assert.equal(book.hasLocalChanges("disk-1"), true);
  book.projectFlush("disk-1", "disk-1-1", "Edited locally", 2);
  op.acknowledge();
  assert.equal(book.hasLocalChanges("disk-1"), false);

  // Pooled editor flush + conflict failure + discardChange.
  book.recordFlush("disk-1", "disk-1-2", "Local v2", "m2", "flush-1");
  book.settleFlush("disk-1", "disk-1-2", "flush-1", "network");
  const failed = book.localChange("disk-1", "disk-1-2");
  assert.equal(failed?.status, "failed");
  book.discardChange(failed);
  assert.equal(book.hasLocalChanges("disk-1"), false);

  // Deliberate empty body edit survives recovery in a new book for the same account.
  book.beginChange({ channelId: "disk-1", messageId: "disk-1-2", body: "", baseBody: "m2" });
  const book2 = createHistoryBook({
    maxMessages: 50,
    maxChannels: 5,
    maxAgeMs: 60_000,
    accountId: "acct-1",
    storage: storageLike,
  });
  await book2.recoverChanges();
  assert.equal(book2.localChange("disk-1", "disk-1-2")?.body, "");
});

// ============================================================================
// 3. History Read Orchestration, Preload, Warmup, Prefetch, Contiguity & Tail
// ============================================================================

function makeHistoryReadDeps(historyBook, queryClient, overrides) {
  const channelId = overrides.selectedChannelId ?? "ch-1";
  return {
    adoptIncrementalHistory: (cid, rows) => historyBook.merge(cid, rows, false),
    applyChannelHistory: (input, m, base) => historyBook.applyPage(input, m, base),
    getAuthoritativeHistoryHead: () => 1,
    getCatalogChannel: () => ({ historyHeadSequence: 1 }),
    beginHistoryTailRead: () => () => {},
    enteredChannelIdRef: { current: channelId },
    historyBook,
    historyChannelIdRef: { current: channelId },
    historyPreloadKey: (_tok, cid) => cid,
    historyPreloadRef: { current: new ChannelHistoryPreload() },
    historyRefreshInFlightRef: { current: false },
    tailContiguity: createTailContiguity(() => false),
    historyTailContiguous: () => true,
    lastHumanFocusRequestRef: { current: null },
    lastHumanHistoryResponseRef: { current: null },
    mobileListFixture: null,
    preloadChannelHistory: () => {},
    productTailCacheGapRef: { current: new Map() },
    productTailCacheHydratedStampsRef: { current: new Map() },
    queryClient,
    queueChannelTimelineScroll: () => {},
    relaySocketLive: () => false,
    selectedChannelCreating: false,
    selectedChannelId: channelId,
    selectedChannelIdRef: { current: channelId },
    selectedSpaceId: "sp-1",
    selectedChannelKnown: true,
    setHistoryError: () => {},
    setLoadingHistory: () => {},
    token: "tok",
    userId: "u1",
    viewRef: { current: "messages" },
    ...overrides,
  };
}

test("startChannelHistoryRead handles authoritative rebuild, eviction reload, revoked access, and needsHistoryPrefix", async () => {
  const restore = installWindowStubs();
  try {
    const historyBook = createHistoryBook({ maxMessages: 100, maxChannels: 10, maxAgeMs: 60_000 });
    rebuild(historyBook, "ch-1", [msg("ch-1", 1, { position: pos(1) }), msg("ch-1", 2, { position: pos(2) })], false, {
      contentRevision: 1,
      historyHeadSequence: 2,
    });
    const tailSnap = decodeHistorySnapshot(
      "ch-1",
      {
        messages: [msg("ch-1", 2, { position: pos(2) })],
        hasMore: true,
        historyHeadSequence: 2,
        contentAuthority: { protocolVersion: 1, contentRevision: 2 },
      },
      {},
    );
    assert.equal(needsHistoryPrefix(historyBook.get("ch-1"), tailSnap), true);

    const loading = [];
    const errors = [];
    const denied = [];
    const refreshListeners = new Set();
    let mode = "ok";
    const tailContiguity = createTailContiguity(() => false);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const cleanup = startChannelHistoryRead(makeHistoryReadDeps(historyBook, queryClient, {
      subscribeAuthoritativeRefresh: (fn) => {
        refreshListeners.add(fn);
        return () => refreshListeners.delete(fn);
      },
      getAuthoritativeHistoryHead: () => 2,
      getCatalogChannel: () => ({ historyHeadSequence: 2 }),
      fetchChannelHistoryQuery: async (_tok, cid, opts) => {
        if (mode === "forbidden") {
          throw new XMatrixApiError({ message: "Forbidden", status: 403 });
        }
        const page = opts.afterSequence !== undefined
          ? { messages: [], hasMore: false, contentRevision: 1 }
          : { messages: [msg(cid, 1, { body: "v2" }), msg(cid, 2)], hasMore: false, contentRevision: 2, historyHeadSequence: 2 };
        return { ...page, snapshot: snapshot(cid, page.messages, page.hasMore, page, opts) };
      },
      tailContiguity,
      setHistoryError: (v) => errors.push(v),
      setLoadingHistory: (v) => loading.push(v),
      onChannelAccessDenied: (cid) => denied.push(cid),
    }));

    await flushMicrotasks(25);
    loading.length = 0;
    for (const fn of refreshListeners) fn("ch-1");
    await flushMicrotasks(25);
    assert.equal(historyBook.messages("ch-1")[0].body, "v2");
    assert.ok(!loading.includes(true));

    // Evicting the window triggers immediate loading state and reloads.
    historyBook.delete("ch-1");
    assert.equal(loading.includes(true), true);
    await flushMicrotasks(25);
    assert.equal(historyBook.has("ch-1"), true);

    // 403 on authoritative refresh fails closed via onChannelAccessDenied.
    mode = "forbidden";
    for (const fn of refreshListeners) fn("ch-1");
    await flushMicrotasks(25);
    assert.deepEqual(denied, ["ch-1"]);
    cleanup?.();
  } finally {
    restore();
  }
});

test("ChannelHistoryPreload shares in-flight reads, protects opening claims from hover, and checks catalog staleness", async () => {
  const preload = new ChannelHistoryPreload();
  let releaseA;
  const pA = new Promise((r) => { releaseA = r; });
  preload.start("tok:ch-a", () => pA);
  assert.equal(preload.has("tok:ch-a"), true);
  assert.equal(preload.openingBundle("tok:ch-a")?.pending(), true);

  // Concurrent take() joins opening claim; subsequent hover on ch-b does NOT abort ch-a.
  const t1 = preload.take("tok:ch-a", () => ({ historyHeadSequence: 5, contentAuthority: { contentRevision: 2 } }));
  const t2 = preload.take("tok:ch-a", () => ({ historyHeadSequence: 5, contentAuthority: { contentRevision: 2 } }));
  preload.start("tok:ch-b", () => Promise.resolve({ messages: [msg("ch-b", 1)], historyHeadSequence: 1, contentRevision: 1 }), 1_200);

  const pageA = { messages: [msg("ch-a", 5)], historyHeadSequence: 5, contentRevision: 2 };
  releaseA(pageA);
  assert.equal(await t1, pageA);
  assert.equal(await t2, pageA);

  // Settled preload is previewable via peekResolved and rejects when catalog revision advances.
  await flushMicrotasks(10);
  assert.ok(preload.peekResolved("tok:ch-b", () => ({ historyHeadSequence: 1, contentAuthority: { contentRevision: 1 } }), 1_300));
  assert.equal(
    preload.peekResolved("tok:ch-b", () => ({ historyHeadSequence: 1, contentAuthority: { contentRevision: 2 } }), 1_300),
    undefined,
  );
  preload.clear();
  assert.equal(preload.has("tok:ch-b", 1_300), false);

  // A fresh background warmup is joined; a stalled warmup (>2.5s old) is bypassed on foreground click.
  let releaseFresh;
  const freshWarm = preload.warm("tok:ch-fresh", () => new Promise((r) => { releaseFresh = r; }), 10_000);
  assert.equal(preload.isWarming("tok:ch-fresh", 11_000), true);
  let sawFreshWarmup = false;
  preload.start("tok:ch-fresh", async (_sig, warmup) => {
    sawFreshWarmup = Boolean(warmup);
    return warmup;
  }, 11_000);
  assert.equal(sawFreshWarmup, true);
  releaseFresh({ messages: [msg("ch-fresh", 1)], historyHeadSequence: 1, contentRevision: 1 });
  await freshWarm;

  let releaseStale;
  const staleWarm = preload.warm("tok:ch-stale", () => new Promise((r) => { releaseStale = r; }), 20_000);
  assert.equal(preload.isWarming("tok:ch-stale", 23_000), false);
  let sawStaleWarmup = true;
  preload.start("tok:ch-stale", async (_sig, warmup) => {
    sawStaleWarmup = Boolean(warmup);
    return { messages: [msg("ch-stale", 2)], historyHeadSequence: 2, contentRevision: 1 };
  }, 23_000);
  assert.equal(sawStaleWarmup, false);
  releaseStale({ messages: [msg("ch-stale", 1)], historyHeadSequence: 1, contentRevision: 1 });
  await staleWarm;
  preload.clear();

  // Cross-region /open RTTs routinely exceed 500 ms; grace must still hold past 600 ms
  // while the bundle is in flight, and release immediately as soon as the bundle settles.
  let releaseSlow;
  assert.equal(preload.start("tok:ch-cross-region", () => new Promise((r) => { releaseSlow = r; })), true);
  assert.equal(preload.start("tok:ch-cross-region", () => new Promise(() => {})), false, "duplicate start must return false");
  const bundle = preload.openingBundle("tok:ch-cross-region");
  assert.equal(bundle?.pending(), true);
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(bundle?.pending(), true, "openingBundle must not prematurely expire at 500 ms while /open is in flight");
  // Attaching a late observer (e.g. when bare WS messages arrive mid-/open) must
  // inherit the remaining client_bundle_grace instead of restarting a full 1200 ms timer.
  const lateBundle = preload.openingBundle("tok:ch-cross-region");
  assert.equal(lateBundle?.pending(), true);
  releaseSlow({ messages: [msg("ch-cross-region", 1)], historyHeadSequence: 1, contentRevision: 1 });
  await flushMicrotasks(10);
  assert.equal(bundle?.pending(), false, "openingBundle must release immediately upon settlement");
  assert.equal(lateBundle?.pending(), false, "late openingBundle must also release immediately upon settlement");

  // holdOpening keeps openingBundle pending across the microtask gap between preload settlement
  // and applyChannelHistory committing the revision-advanced window to historyBook.
  let releaseHeld;
  assert.equal(preload.start("tok:ch-held-apply", () => new Promise((r) => { releaseHeld = r; })), true);
  const heldBundle = preload.openingBundle("tok:ch-held-apply");
  const releaseHold = preload.holdOpening("tok:ch-held-apply");
  assert.equal(heldBundle?.pending(), true);
  releaseHeld({ messages: [msg("ch-held-apply", 1)], historyHeadSequence: 1, contentRevision: 2 });
  await flushMicrotasks(10);
  assert.equal(heldBundle?.pending(), true, "openingBundle must stay pending while applyChannelHistory hold is active");
  releaseHold();
  assert.equal(heldBundle?.pending(), false, "openingBundle must release immediately when applyChannelHistory hold releases");
  preload.clear();
});

test("sidebar adoption uses the original request age until claimed, even across a hover", async (t) => {
  const preload = new ChannelHistoryPreload();
  t.after(() => preload.clear());
  const key = "tok:ch-sidebar";
  const page = { messages: [msg("ch-sidebar", 1)], contentRevision: 1 };
  const join = async (_signal, warmup) => warmup;
  let resolveWarmup;
  const lane = preload.warm(key, () => new Promise(resolve => { resolveWarmup = resolve; }), 1_000);
  preload.start(key, join, 3_000);
  assert.equal(preload.has(key, 3_500), true);
  assert.equal(preload.has(key, 3_501), false, "hover must not restart the sidebar adoption interval");
  assert.equal(preload.start(key, async (_, warmup) => warmup ?? page, 3_501), true);
  assert.equal(await preload.take(key, () => undefined, 3_502), page);
  resolveWarmup(page);
  assert.equal(await lane, page, "the sidebar owns its original read");

  const next = preload.warm(key, () => new Promise(resolve => { resolveWarmup = resolve; }), 5_000);
  preload.start(key, join, 6_000);
  const claimed = preload.take(key, () => undefined, 7_500);
  assert.equal(preload.start(key, async () => page, 7_501), false, "an active claim survives the cutoff");
  resolveWarmup(page);
  assert.equal(await claimed, page);
  await next;

  const done = preload.warm(key, async () => page, 10_000);
  preload.start(key, join, 11_000);
  await done;
  await flushMicrotasks(5);
  assert.equal(preload.peekResolved(key, () => undefined, 13_000), page);
  assert.equal(await preload.take(key, () => undefined, 13_000), page);
});

test("trackOpening keeps openingBundle pending across a stale-preload fallback /open and releases on settlement or abort", async (t) => {
  const preload = new ChannelHistoryPreload();
  t.after(() => preload.clear());
  const key = "tok:ch-fallback-open";
  const stalePage = { messages: [msg("ch-fallback-open", 1)], historyHeadSequence: 1, contentRevision: 1 };
  const freshPage = { messages: [msg("ch-fallback-open", 2)], historyHeadSequence: 2, contentRevision: 2 };

  // Preload resolves stale against catalog head 2 -> take() rejects it and clears opening.
  preload.start(key, async () => stalePage);
  const rejected = await preload.take(key, () => ({ historyHeadSequence: 2, contentAuthority: { contentRevision: 2 } }));
  assert.equal(rejected, undefined);
  assert.equal(preload.hasPendingBundle(key), false);

  // Foreground fetchChannelHistoryQuery starts a fresh /open and tracks it via trackOpening.
  let resolveFresh;
  const freshPromise = new Promise((resolve) => { resolveFresh = resolve; });
  const ac = new AbortController();
  assert.equal(preload.trackOpening(key, freshPromise, ac.signal), true);
  assert.equal(preload.hasPendingBundle(key), true);
  const bundle = preload.openingBundle(key);
  assert.equal(bundle?.pending(), true);

  // Hold opening across applyChannelHistory microtask.
  const releaseHold = preload.holdOpening(key);
  resolveFresh(freshPage);
  await flushMicrotasks(10);
  assert.equal(bundle?.pending(), true, "tracked openingBundle must stay pending while holdOpening is active");
  releaseHold();
  assert.equal(bundle?.pending(), false, "tracked openingBundle must release immediately once hold releases");
  assert.equal(preload.hasPendingBundle(key), false);

  // Aborting caller signal releases tracked openingBundle immediately.
  const ac2 = new AbortController();
  assert.equal(preload.trackOpening(key, new Promise(() => {}), ac2.signal), true);
  const bundle2 = preload.openingBundle(key);
  assert.equal(bundle2?.pending(), true);
  ac2.abort();
  assert.equal(bundle2?.pending(), false);
  assert.equal(preload.hasPendingBundle(key), false);
});

test("startChannelHistoryRead preloads /open for a message-only /tails window missing Memory context and skips preload on cache hits", async () => {
  const restore = installWindowStubs();
  try {
    const historyBook = createHistoryBook({ maxMessages: 100, maxChannels: 10, maxAgeMs: 60_000 });
    rebuild(historyBook, "ch-tails", [msg("ch-tails", 1, { position: pos(1) })], false, {
      contentRevision: 3,
      historyHeadSequence: 1,
    });
    const preload = new ChannelHistoryPreload();
    const preloadedIds = [];
    const fetchedOpts = [];
    const tailContiguity = createTailContiguity(() => true);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const makeTailsPage = (cid) => ({
      messages: [msg(cid, 1, { position: pos(1) })],
      hasMore: false,
      contentRevision: 3,
      historyHeadSequence: 1,
    });
    const runEnterTailsChannel = (preloadChannelHistory) => startChannelHistoryRead(
      makeHistoryReadDeps(historyBook, queryClient, {
        getCatalogChannel: () => ({ historyHeadSequence: 1, contentAuthority: { contentRevision: 3 } }),
        enteredChannelIdRef: { current: "ch-other" },
        historyChannelIdRef: { current: "ch-other" },
        historyPreloadRef: { current: preload },
        tailContiguity,
        relaySocketLive: () => true,
        selectedChannelId: "ch-tails",
        fetchChannelHistoryQuery: async (_tok, cid, opts) => {
          fetchedOpts.push(opts);
          const page = makeTailsPage(cid);
          return { ...page, snapshot: snapshot(cid, page.messages, page.hasMore, page, opts) };
        },
        preloadChannelHistory,
      }),
    );

    const cleanup1 = runEnterTailsChannel((cid) => {
      preloadedIds.push(cid);
      preload.start(cid, async () => makeTailsPage(cid));
    });

    await flushMicrotasks(25);
    assert.deepEqual(preloadedIds, ["ch-tails"], "message-only /tails window missing Memory context must trigger /open preload");
    assert.equal(fetchedOpts.length, 1, "must adopt the /open preload immediately instead of stalling in wait_socket_painted_grace");
    assert.equal(fetchedOpts[0].afterSequence, undefined, "must request full opening window, not incremental delta");
    cleanup1?.();
    preload.clear();

    // Negative control: once opening context is complete, entering does not trigger a replacement preload.
    preloadedIds.length = 0;
    seedEmptyConversationMemory(queryClient, "u1", "sp-1", "ch-tails");
    const cleanup2 = runEnterTailsChannel((cid) => preloadedIds.push(cid));
    await flushMicrotasks(10);
    assert.deepEqual(preloadedIds, [], "complete cache hit must not trigger replacement /open preload");
    cleanup2?.();
    queryClient.clear();
  } finally {
    restore();
  }
});

test("channel-history-warmup prioritizes candidates, detects catalog staleness, and merges warmed windows monotonically", () => {
  const ch = (id, spaceId, seq, rev) => ({
    id,
    spaceId,
    historyHeadSequence: seq,
    ...(rev ? { contentAuthority: { contentRevision: rev } } : {}),
  });
  const ordered = openingWarmupCandidates({
    spaceId: "s1",
    channels: [ch("c1", "s1", 5), ch("c2", "s1", 4), ch("c3", "s2", 9)],
    sidebar: [ch("c2", "s1", 4)],
    first: 0,
    search: [ch("c4", "s1", 1)],
    limit: 3,
  });
  assert.deepEqual(ordered.map((c) => c.id), ["c4", "c2", "c1"]);

  assert.equal(channelCatalogHeadSequence(ch("c1", "s1", 7)), 7);
  assert.equal(channelCatalogContentRevision(ch("c1", "s1", 7, 3)), 3);
  assert.deepEqual(channelFrameRequiredVersion(ch("c1", "s1", 7, 3)), { headSequence: 7, contentRevision: 3 });
  assert.deepEqual(channelFrameHistoryVersion({ messages: [msg("c1", 7)], contentRevision: 3 }), {
    headSequence: 7,
    contentRevision: 3,
  });
  assert.equal(
    isCachedHistoryStaleForChannel({ messages: [msg("c1", 6)], contentRevision: 3 }, ch("c1", "s1", 7, 3)),
    true,
  );
  assert.equal(
    isCachedHistoryStaleForChannel({ messages: [msg("c1", 7)], contentRevision: 3 }, ch("c1", "s1", 7, 3)),
    false,
  );

  // channelsToWarmHistory skips selected, empty, current, and recently-attempted channels.
  const targets = channelsToWarmHistory({
    channels: [ch("open", "s1", 5, 1), ch("empty", "s1", 0), ch("done", "s1", 5, 1), ch("retry", "s1", 5, 1), ch("todo", "s1", 5, 2)],
    spaceId: "s1",
    selectedChannelId: "open",
    hasCurrentHistory: (id) => id === "done",
    lastAttemptAt: (id) => (id === "retry" ? 100_000 : undefined),
    now: 100_000 + HISTORY_WARMUP_RETRY_MS - 1,
  });
  assert.deepEqual(targets, [{ id: "todo", head: 5, contentRevision: 2 }]);

  // warmedHistoryWindow preserves newer live edits/appends over late snapshots.
  const liveV5 = msg("c1", 2, { body: "v5", entityVersion: 5 });
  const liveAppend = msg("c1", 3, { body: "new" });
  const snapV4 = msg("c1", 2, { body: "v4", entityVersion: 4 });
  assert.equal(historyRowOutranks(liveV5, snapV4), true);
  assert.equal(newestSequence([snapV4, liveAppend]), 3);
  const warmed = warmedHistoryWindow([msg("c1", 1), snapV4], [liveV5, liveAppend], 2);
  assert.deepEqual(warmed.map((m) => [m.sequence, m.body]), [[1, "m1"], [2, "v5"], [3, "new"]]);
});

test("older-history-prefetch stages lookahead pages, joins in-flight, handles mid-doc inserts and timeouts", async () => {
  let now = 10_000;
  const prefetcher = createOlderHistoryPrefetcher({ maxChannels: 2, maxDepth: 2, ttlMs: 60_000, now: () => now });
  assert.equal(olderHistoryQueryScopeKey(7), 7);
  assert.equal(olderHistoryQueryScopeKey(undefined), 0);

  const cursor50 = { beforePosition: pos(50), beforeMessageId: "c-50" };
  const cursor30 = { beforePosition: pos(30), beforeMessageId: "c-30" };
  assert.equal(isMessageBeforePositionCursor(msg("c", 20, { position: pos(20) }), cursor50), true);
  assert.equal(isMessageBeforePositionCursor(msg("c", 60, { position: pos(60) }), cursor50), false);
  assert.equal(olderPageAdvancedCursor(cursor50, cursor30), true);
  assert.equal(olderPageAdvancedCursor(cursor30, cursor50), false);
  assert.deepEqual(planNextOlderPrefetchCursor(cursor50, undefined, 1, now), cursor50);

  let fetches = 0;
  const fetcher = async (cursor) => {
    fetches += 1;
    if (cursor.beforePosition === pos(50)) {
      return { messages: [msg("c", 30, { position: pos(30) })], hasMore: true, contentRevision: 1 };
    }
    return { messages: [msg("c", 10, { position: pos(10) })], hasMore: false, contentRevision: 1 };
  };
  await prefetcher.warmAhead({
    channelId: "c",
    startCursor: cursor50,
    contentRevision: 1,
    fetcher,
    signal: new AbortController().signal,
  });
  assert.equal(fetches, 2);
  assert.equal(prefetcher.hasReady("c", cursor50, 1), true);
  assert.equal(prefetcher.takeReady("c", cursor50, 1)?.messages[0].sequence, 30);

  // Foreground getOrFetch joins in-flight warm and recovers once if warm fails.
  let rejectWarm;
  let warmAborted = false;
  const warmPromise = prefetcher.warmAhead({
    channelId: "c",
    startCursor: cursor30,
    contentRevision: 2,
    fetcher: (_cur, sig) => new Promise((_res, rej) => {
      rejectWarm = rej;
      sig?.addEventListener("abort", () => { warmAborted = true; rej(new Error("aborted")); });
    }),
    signal: new AbortController().signal,
  });
  assert.equal(prefetcher.hasInFlight("c", cursor30, 2), true);
  const fg = prefetcher.getOrFetch("c", cursor30, 2, async () => ({
    messages: [msg("c", 10, { position: pos(10) })],
    hasMore: false,
    contentRevision: 2,
  }));
  rejectWarm(new Error("timeout"));
  assert.equal((await fg).messages[0].sequence, 10);
  await warmPromise;
  prefetcher.invalidateChannel("c");
  assert.equal(warmAborted, false);
  prefetcher.invalidateAll();
});

test("tail-contiguity and presented-channel-tail enforce epoch invalidation and per-channel preview sync", () => {
  let live = true;
  const tc = createTailContiguity(() => live);
  const conn1 = tc.connection();
  tc.record("c1");
  assert.equal(tc.contiguous("c1"), true);
  const mark = tc.begin();
  tc.drop();
  assert.notEqual(tc.connection(), conn1);
  assert.equal(tc.contiguous("c1"), false);
  mark("c1");
  assert.equal(tc.contiguous("c1"), false);
  tc.record("c2");
  assert.equal(tc.contiguous("c2"), true);
  tc.forget("c2");
  assert.equal(tc.contiguous("c2"), false);
  live = false;
  tc.record("c1");
  assert.equal(tc.contiguous("c1"), false);

  // PresentedChannelTail overrides only matching channel and notifies only affected listeners.
  const store = createPresentedChannelTail();
  const heard = [];
  const u1 = store.subscribe("c1", () => heard.push("c1"));
  const u2 = store.subscribe("c2", () => heard.push("c2"));
  const preview = { body: "Newest", author: "Daniel", sentAt: "2026-12-05T00:00:00Z" };
  store.set({ channelId: "c1", sequence: 9, preview });
  assert.deepEqual(heard, ["c1"]);
  const ch1 = { id: "c1", name: "c1", messageCount: 8, lastMessage: { body: "Old" } };
  const ch2 = { id: "c2", name: "c2", messageCount: 2, lastMessage: { body: "Two" } };
  assert.equal(channelAsTimelineShows(ch1, store.get("c1")).messageCount, 9);
  assert.equal(channelAsTimelineShows(ch2, store.get("c2")), ch2);
  u1();
  u2();
});

// ============================================================================
// 4. Block Ordering Invariants (block_stream_v1, pending inserts, live moves)
// ============================================================================

test("block ordering invariants: live streams, remote drafts, outgoing rows, and moves keep exact document rank", () => {
  const instances = new Map([["inst-1", {
    id: "inst-1",
    channelId: "ch-1",
    channelInstanceId: "1",
    label: "antigravity:1",
    agentName: "antigravity",
    registration: AGENT_SENDER.registration,
    status: "busy",
    connectedAt: "2026-12-02T00:00:00.000Z",
    lastSeenAt: "2026-12-02T00:00:00.000Z",
  }]]);
  const channel = { id: "ch-1", spaceId: "sp-1", name: "doc", presence: { channelId: "ch-1", humans: new Map(), instances } };
  const history = [
    msg("ch-1", 1, { messageId: "A" }),
    msg("ch-1", 2, { messageId: "A1", position: "00000000000000000011", parentMessageId: "A" }),
    msg("ch-1", 3, { messageId: "B" }),
  ];

  // Live block_stream_v1 new block rank matches committed DB placement across tail, after:A, and under:A.
  for (const tc of [
    { id: "r-tail", placement: { replyToMessageId: "A" }, commit: () => msg("ch-1", 4, { messageId: "r-tail", from: AGENT_SENDER, replyToMessageId: "A" }) },
    {
      id: "r-after",
      placement: { afterMessageId: "A" },
      commit: () => {
        const p = resolveBlockPlacementInMemory(history, { kind: "insert", mode: "after", targetId: "A" });
        return msg("ch-1", 4, { messageId: "r-after", from: AGENT_SENDER, position: p.syntheticPosition, afterMessageId: "A" });
      },
    },
    {
      id: "r-under",
      placement: { underMessageId: "A" },
      commit: () => {
        const p = resolveBlockPlacementInMemory(history, { kind: "insert", mode: "under", targetId: "A" });
        return msg("ch-1", 4, { messageId: "r-under", from: AGENT_SENDER, position: p.syntheticPosition, parentMessageId: p.resolvedParentId });
      },
    },
  ]) {
    const store = createChannelBlockStreamStore({ schedule: () => () => {}, now: () => 10_000 });
    store.focus("ch-1");
    store.receive({
      type: "channel_block_state",
      channelId: "ch-1",
      blockId: tc.id,
      entityVersion: 0,
      liveRev: 1,
      status: "streaming",
      body: "Live",
      from: AGENT_SENDER,
      placement: tc.placement,
    });
    store.flush();
    const liveRows = blockStreamNewMessages(store.newBlocks(), "ch-1", history, instances);
    const liveOrder = buildTimeline([...history, ...liveRows], channel, [channel]).map((item) => item.messageId);
    const committedOrder = buildTimeline(mergeChannelHistory("ch-1", history, [tc.commit()]), channel, [channel]).map((item) => item.messageId);
    assert.deepEqual(committedOrder, liveOrder);
  }

  // In-place edit streams without allocating a new row and hands off monotonically on commit.
  const editStore = createChannelBlockStreamStore({ schedule: () => () => {}, now: () => 1_000 });
  editStore.focus("ch-1");
  editStore.receive({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "A",
    entityVersion: 1,
    liveRev: 1,
    status: "streaming",
    body: "Rev ",
  });
  editStore.receive({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "A",
    entityVersion: 1,
    liveRev: 2,
    baseLiveRev: 1,
    status: "streaming",
    append: "A",
  });
  editStore.flush();
  assert.deepEqual(editStore.newBlocks(), []);
  assert.deepEqual(resolveBlockStreamView(editStore.entry("A"), 1), { text: "Rev A", streaming: true });
  editStore.committed({
    messageId: "A",
    channelId: "ch-1",
    body: "Rev A",
    entityVersion: 2,
    from: AGENT_SENDER,
    sentAt: "2026-12-02T00:00:05.000Z",
  });
  assert.equal(resolveBlockStreamView(editStore.entry("A"), 2), undefined);

  // Visual insert anchors, pending outgoing rows, remote insert drafts, and live move/revert preserve exact order.
  const timeline = buildTimeline(history, channel, [channel]);
  assert.equal(resolveVisualInsertAnchorId(timeline, { afterBlockId: "A" }), "A1");
  const withPending = appendOutgoingTimelineItems(timeline, [{
    clientMessageId: "out-1",
    channelId: "ch-1",
    body: "Sibling",
    attachments: [],
    afterMessageId: "A",
    sentAt: "2026-12-02T00:05:00.000Z",
    status: "pending",
  }], "ch-1");
  assert.deepEqual(withPending.map((item) => item.messageId ?? item.clientMessageId), ["A", "A1", "out-1", "B"]);

  const draft = (draftId, body, userId, createdAt, updatedAt) => ({
    draftId,
    mode: "insert",
    afterBlockId: "A",
    body,
    caretOffset: 1,
    active: true,
    actor: { kind: "user", id: userId },
    createdAt,
    updatedAt,
    expiresAt: 20_000,
  });
  const grouped = remoteInsertDraftsByAnchor(
    [draft("d1", "1", "u-2", 1000, 5000), draft("d2", "2", "u-3", 2000, 3000)],
    "u-1",
    timeline,
  );
  assert.deepEqual(grouped.get("A1")?.map((d) => d.draftId), ["d1", "d2"]);

  const movedAt = "2026-12-02T09:00:00.000Z";
  const moved = editedHistoryMessage([{ ...history[1], entityVersion: 1 }], msg("ch-1", 2, {
    messageId: "A1",
    entityVersion: 2,
    movedAt,
    position: "0000000000000000003V",
    afterMessageId: "B",
  }));
  const live = mergeChannelHistory("ch-1", history, [moved]);
  assert.deepEqual(live.map((m) => m.messageId), ["A", "B", "A1"]);
  const textEdit = editedHistoryMessage(live, msg("ch-1", 2, {
    messageId: "A1",
    body: "Edited",
    editedAt: "2026-12-02T10:00:00.000Z",
    entityVersion: 3,
    movedAt,
  }));
  assert.equal(textEdit.sentAt, history[1].sentAt);
  assert.equal(textEdit.position, "0000000000000000003V");
});
