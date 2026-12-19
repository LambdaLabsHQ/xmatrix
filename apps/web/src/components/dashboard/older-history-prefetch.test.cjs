const test = require("node:test");
const assert = require("node:assert/strict");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  createOlderHistoryPrefetcher,
  isMessageBeforePositionCursor,
  olderHistoryQueryScopeKey,
  olderPageAdvancedCursor,
  planNextOlderPrefetchCursor,
} = require("./older-history-prefetch.ts");

function makeMsg(seq, overrides = {}) {
  const padded = String(seq).padStart(19, "0");
  return {
    messageId: `m-${seq}`,
    channelId: "ch-1",
    sequence: seq,
    position: padded,
    body: `Message ${seq}`,
    sentAt: "2026-12-07T00:00:00Z",
    from: { kind: "user", label: "Daniel" },
    ...overrides,
  };
}

test("olderHistoryQueryScopeKey tracks contentRevision and ignores tail head growth", () => {
  assert.equal(olderHistoryQueryScopeKey(undefined), 0);
  assert.equal(olderHistoryQueryScopeKey(0), 0);
  assert.equal(olderHistoryQueryScopeKey(7), 7);
  assert.equal(olderHistoryQueryScopeKey(-1), 0);
});

test("warmAhead stages 2 pages ahead and takeReady returns them synchronously in microseconds", async () => {
  let nowMs = 1_000;
  const prefetcher = createOlderHistoryPrefetcher({ now: () => nowMs, maxDepth: 2 });
  const fetched = [];
  const cursor1 = { beforePosition: "0000000000000000101", beforeMessageId: "m-101" };
  const page1Msgs = [makeMsg(51), makeMsg(100)];
  const page2Msgs = [makeMsg(1), makeMsg(50)];

  const fetcher = async (cursor) => {
    fetched.push(cursor.beforePosition);
    if (cursor.beforePosition === "0000000000000000101") {
      return { messages: page1Msgs, hasMore: true, contentRevision: 3 };
    }
    if (cursor.beforePosition === "0000000000000000051") {
      return { messages: page2Msgs, hasMore: false, contentRevision: 3 };
    }
    throw new Error(`Unexpected cursor ${cursor.beforePosition}`);
  };

  const controller = new AbortController();
  await prefetcher.warmAhead({
    channelId: "ch-1",
    startCursor: cursor1,
    contentRevision: 3,
    fetcher,
    signal: controller.signal,
  });

  assert.deepEqual(fetched, ["0000000000000000101", "0000000000000000051"]);
  assert.equal(prefetcher.hasReady("ch-1", cursor1, 3), true);

  // Synchronous consumption with zero async wait on matching contentRevision.
  const first = prefetcher.takeReady("ch-1", cursor1, 3);
  assert.ok(first);
  assert.equal(first.messages.length, 2);
  assert.equal(first.hasMore, true);
  assert.deepEqual(first.nextCursor, { beforePosition: "0000000000000000051", beforeMessageId: "m-51" });

  // Second page is ALREADY staged in RAM for the next scroll step.
  const second = prefetcher.takeReady("ch-1", first.nextCursor, 3);
  assert.ok(second);
  assert.equal(second.hasMore, false);
  assert.equal(second.messages[0].messageId, "m-1");

  // Consuming removes from staged map; revision mismatch or expiry misses cleanly.
  assert.equal(prefetcher.takeReady("ch-1", cursor1, 3), undefined);
  nowMs += 10 * 60_000;
  assert.equal(prefetcher.takeReady("ch-1", first.nextCursor, 3), undefined);
});

test("getOrFetch joins an already in-flight background prefetch instead of issuing a duplicate request", async () => {
  const prefetcher = createOlderHistoryPrefetcher({ maxDepth: 1 });
  const cursor = { beforePosition: "0000000000000000050", beforeMessageId: "m-50" };
  let fetchCount = 0;
  let resolveFetch;
  const fetcher = () => {
    fetchCount += 1;
    return new Promise((resolve) => {
      resolveFetch = resolve;
    });
  };

  const bgController = new AbortController();
  const warmPromise = prefetcher.warmAhead({
    channelId: "ch-1",
    startCursor: cursor,
    contentRevision: 4,
    fetcher,
    signal: bgController.signal,
  });
  // Yield one tick so warmAhead starts the fetch.
  await Promise.resolve();
  assert.equal(fetchCount, 1);

  // User scrolls up while prefetch is in-flight: must join the same request.
  const scrollController = new AbortController();
  const scrollPromise = prefetcher.getOrFetch("ch-1", cursor, 4, fetcher, scrollController.signal);
  assert.equal(fetchCount, 1);

  resolveFetch({ messages: [makeMsg(10), makeMsg(49)], hasMore: false, contentRevision: 4 });
  const [page] = await Promise.all([scrollPromise, warmPromise]);
  assert.equal(fetchCount, 1);
  assert.equal(page.messages[0].messageId, "m-10");
  // Consumed by the caller, so ready map does not retain a duplicate copy.
  assert.equal(prefetcher.hasReady("ch-1", cursor, 4), false);
});

test("mid-document inserts before olderPositionCursor invalidate staged lookahead while tail appends keep it hot", async () => {
  const prefetcher = createOlderHistoryPrefetcher({ maxDepth: 1 });
  const cursor = { beforePosition: "0000000000000000050", beforeMessageId: "m-50" };

  assert.equal(isMessageBeforePositionCursor(makeMsg(51), cursor), false);
  assert.equal(
    isMessageBeforePositionCursor(makeMsg(99, { position: "0000000000000000041v" }), cursor),
    true,
  );

  let resolveFetch;
  const warmPromise = prefetcher.warmAhead({
    channelId: "ch-1",
    startCursor: cursor,
    contentRevision: 2,
    fetcher: () => new Promise((resolve) => { resolveFetch = resolve; }),
    signal: new AbortController().signal,
  });
  await Promise.resolve();
  // Invalidate while the background fetch is still in flight.
  prefetcher.invalidateChannel("ch-1");
  resolveFetch({ messages: [makeMsg(1), makeMsg(49)], hasMore: false, contentRevision: 2 });
  await warmPromise;
  // Stale in-flight result must not repopulate the ready buffer after invalidation.
  assert.equal(prefetcher.hasReady("ch-1", cursor, 2), false);
});

test("no-progress server response stops prefetch chaining instead of infinite-looping", async () => {
  const prefetcher = createOlderHistoryPrefetcher({ maxDepth: 2 });
  const cursor = { beforePosition: "0000000000000000050", beforeMessageId: "m-50" };
  let calls = 0;

  await prefetcher.warmAhead({
    channelId: "ch-1",
    startCursor: cursor,
    contentRevision: 1,
    fetcher: async () => {
      calls += 1;
      // Pathological server response claiming hasMore=true without advancing cursor.
      return { messages: [makeMsg(50)], hasMore: true, contentRevision: 1 };
    },
    signal: new AbortController().signal,
  });

  assert.equal(calls, 1);
  assert.equal(olderPageAdvancedCursor(cursor, cursor), false);
  assert.equal(
    planNextOlderPrefetchCursor(
      cursor,
      new Map([[
        `${cursor.beforePosition}\0${cursor.beforeMessageId}`,
        {
          cursor,
          nextCursor: cursor,
          messages: [makeMsg(50)],
          hasMore: true,
          contentRevision: 1,
          fetchedAt: 100,
        },
      ]]),
      1,
      100,
      2,
    ),
    null,
  );
});

test("getOrFetch recovers once with a fresh foreground fetch when a joined warmAhead prefetch times out", async () => {
  const prefetcher = createOlderHistoryPrefetcher({ maxDepth: 1 });
  const cursor = { beforePosition: "0000000000000000050", beforeMessageId: "m-50" };
  let rejectWarm;
  let warmCalls = 0;
  let fgCalls = 0;

  const warmPromise = prefetcher.warmAhead({
    channelId: "ch-1",
    startCursor: cursor,
    contentRevision: 5,
    fetcher: () => {
      warmCalls += 1;
      return new Promise((_resolve, reject) => { rejectWarm = reject; });
    },
    signal: new AbortController().signal,
  });
  await Promise.resolve();
  assert.equal(warmCalls, 1);

  const scrollPromise = prefetcher.getOrFetch(
    "ch-1",
    cursor,
    5,
    async () => {
      fgCalls += 1;
      return { messages: [makeMsg(1), makeMsg(49)], hasMore: false, contentRevision: 5 };
    },
    new AbortController().signal,
  );
  // Joined the in-flight warm fetch first; no duplicate request yet.
  assert.equal(fgCalls, 0);

  // The background prefetch times out; foreground scroll must recover once with a fresh fetch.
  rejectWarm(new DOMException("The operation was aborted due to timeout", "TimeoutError"));
  const [page] = await Promise.all([scrollPromise, warmPromise]);
  assert.equal(fgCalls, 1);
  assert.equal(page.messages[0].messageId, "m-1");
});

test("invalidateChannel aborts in-flight warmAhead prefetches", async () => {
  const prefetcher = createOlderHistoryPrefetcher({ maxDepth: 1 });
  const cursor = { beforePosition: "0000000000000000050", beforeMessageId: "m-50" };
  let observedSignal;

  const warmPromise = prefetcher.warmAhead({
    channelId: "ch-1",
    startCursor: cursor,
    contentRevision: 2,
    fetcher: (_cursor, signal) => {
      observedSignal = signal;
      return new Promise((_resolve, reject) => {
        signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
      });
    },
    signal: new AbortController().signal,
  });
  await Promise.resolve();
  assert.ok(observedSignal);
  assert.equal(observedSignal.aborted, false);

  prefetcher.invalidateChannel("ch-1");
  assert.equal(observedSignal.aborted, true);
  await warmPromise;
});

test("failed warmAhead and getOrFetch prefetches never emit unhandledRejection (XMATRIX-WEB-19)", () => {
  const { spawnSync } = require("node:child_process");
  const result = spawnSync(process.execPath, ["-e", String.raw`
    const assert = require("node:assert/strict");
    const { setImmediate } = require("node:timers/promises");
    require("./typescript-require.cjs").installTypeScriptRequire();
    const { createOlderHistoryPrefetcher } = require("./older-history-prefetch.ts");
    const unhandled = [];
    process.on("unhandledRejection", (error) => unhandled.push(error));
    (async () => {
      const prefetcher = createOlderHistoryPrefetcher({ maxDepth: 1 });
      const cursor = { beforePosition: "0000000000000000050", beforeMessageId: "m-50" };
      const timeout = () => Promise.reject(new DOMException("The operation was aborted due to timeout", "TimeoutError"));
      await prefetcher.warmAhead({
        channelId: "ch-1",
        startCursor: cursor,
        contentRevision: 1,
        fetcher: timeout,
        signal: new AbortController().signal,
      });
      await assert.rejects(
        prefetcher.getOrFetch("ch-1", cursor, 1, timeout, new AbortController().signal),
        (err) => err.name === "TimeoutError",
      );
      await setImmediate();
      assert.deepEqual(unhandled, [], "in-flight prefetch cleanup must not leak unhandled rejections");
    })().catch((error) => { console.error(error); process.exitCode = 1; });
  `], { cwd: __dirname, encoding: "utf8", timeout: 10_000 });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
});

test("read-ahead rechecks the power budget between pages without blocking an explicit scroll", async (t) => {
  const original = globalThis.window;
  const win = { __xmatrixThermalState: { thermalState: "nominal", lowPowerMode: false } };
  globalThis.window = win;
  t.after(() => { globalThis.window = original; });
  const prefetcher = createOlderHistoryPrefetcher();
  const cursor = { beforePosition: makeMsg(101).position, beforeMessageId: "m-101" };
  let reads = 0;
  const fetcher = async () => {
    reads++;
    win.__xmatrixThermalState.lowPowerMode = true;
    return { messages: [makeMsg(101 - reads * 50)], hasMore: true, contentRevision: 3 };
  };
  const signal = new AbortController().signal;
  const warm = () => prefetcher.warmAhead({ channelId: "ch-1", startCursor: cursor, contentRevision: 3, fetcher, signal });
  await warm();
  assert.equal(reads, 1);
  const first = prefetcher.takeReady("ch-1", cursor, 3);
  assert.equal(first.messages[0].sequence, 51);
  await warm();
  assert.equal(reads, 1);
  const next = await prefetcher.getOrFetch("ch-1", first.nextCursor, 3, fetcher, signal);
  assert.equal(next.messages[0].sequence, 1);
  assert.equal(reads, 2);
});
