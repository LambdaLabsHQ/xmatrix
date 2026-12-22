"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { QueryClient } = require("@tanstack/react-query");
const { faceOfSender } = require("@xmatrix/protocol");

const { evalTypeScriptModule, installTypeScriptRequire } = require("./typescript-require.cjs");
installTypeScriptRequire();

const { readDashboardSource } = require("./source-scan-fixture.cjs");
const {
  evaluateExtractedSource,
  extractFunctionFromShellModules,
  extractFunctionSource,
  loadWorkspaceShellModuleMap,
} = require("./workspace-shell-source-fixture.cjs");

const catalogRefresh = require("./channel-catalog-refresh.ts");
const {
  fetchChannelCatalogCounts,
  fetchChannelCatalogPage,
  fetchChannelCatalogResolve,
  normalizeChannelCatalogQuery,
} = require("./channel-catalog-query.ts");
const { shouldRetryXMatrixQuery } = require("../../lib/query/api-client.ts");
const { applyChannelReadStateToCatalog } = require("./channel-catalog-read-state.ts");
const { channelRowsForPaint } = require("./channel-list-paint.ts");
const { channelAfterMessage, createViewerReads, readAskedNow } = require("./channel-message-summary.ts");
const { channelWithOutgoing } = require("./channel-outgoing-preview.ts");
const { readPins, savePin } = require("./channel-pins-client.ts");
const { channelReadSync, readCountsFromHub } = require("./channel-read-sync.ts");
const { createChannelReadCounts } = require("./channel-read-counts.ts");
const { mergeChannelViewerState } = require("./channel-viewer-state.ts");
const { createRealtimeCollection } = require("./realtime-collection.ts");

const pagingSource = fs.readFileSync(path.join(__dirname, "use-channel-catalog-paging.ts"), "utf8").replace(/\r\n/g,
  "\n");
const refreshSource = fs.readFileSync(path.join(__dirname, "channel-catalog-refresh.ts"), "utf8");
const channelLinksSource = fs.readFileSync(path.join(__dirname, "channel-links.ts"), "utf8");
const shellModules = loadWorkspaceShellModuleMap(__dirname);

const orderingFns = evaluateExtractedSource(
  [
    extractFunctionSource(channelLinksSource, "channelTitle", { fileName: "channel-links.ts" }),
    ...[
      "timestampMs",
      "channelSortTimes",
      "channelSortTimestamps",
      "channelRecentActivityMs",
      "channelPinnedAtMs",
      "channelIsPinned",
      "compareChannelsByRecentActivity",
      "compareChannelsForSidebar",
      "rankCatalogChannels",
      "sortChannels",
      "placeChannel",
    ].map((name) => extractFunctionFromShellModules(shellModules, name).source),
  ].join("\n\n"),
);

const SESSION = "xmatrix\u0000hub\u0000user";
const PREFIX = ["xmatrix", "hub", "user", "channels", "space"];
const COUNTS_KEY = [...PREFIX, "catalog-counts"];
const FLAT_ALL = [...PREFIX, "catalog", "flat", "all", null, ""];
const FLAT_UNREAD = [...PREFIX, "catalog", "flat", "unread", null, ""];
const resolveKeyFor = (ids) => [...PREFIX, "resolve", ids, null, true];
const flushImmediate = () => new Promise((r) => setImmediate(r));
const catalogRow = (id, at) => ({ channel: { id, spaceId: "space" }, ownActivityAt: at });
const catalogPage = (rows,
  extra = {}) => ({ protocolVersion: 1, catalogRevision: 4, rows, nextCursor: null, counts: null, ...extra });
const pageData = (pages) => ({ pages, pageParams: pages.map((_, i) => (i ? `cursor-${i}` : null)) });
const spaceArgs = (client,
  extra = {}) => ({ client, spaceId: "space", prefix: PREFIX, countsKey: COUNTS_KEY, ...extra });
const resolvePayload = (channels, pathsByChannelId = {}) => ({ protocolVersion: 1, pathsByChannelId, channels });

async function withClient(fn, extraQueries = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, ...extraQueries } } });
  try {
    return await fn(client);
  } finally {
    client.clear();
  }
}

test("catalog paging refresh, promotion, structural sharing, leases, resolve coordination, and revision notices",
  async () => {
  await withClient(async (client) => {
    const fetched = [];
    const resolved = [];
    for (const [i, queryKey] of [
      FLAT_ALL,
      FLAT_UNREAD,
      [...PREFIX, "catalog", "tree", "all", "unrelated", ""],
      ["xmatrix", "hub", "other", "channels", "space", "catalog", "flat", "all", null, ""],
    ].entries()) {
      await client.fetchQuery({ queryKey, queryFn: async () => { fetched.push(i);
        return pageData([catalogPage([])]);
        } });
    }
    fetched.length = 0;
    catalogRefresh.refreshSpaceCatalogForEvent(spaceArgs(client, {
      detail: { kind: "message", channelId: "unloaded" },
      hasChannel: () => false,
      resolveChannel: (...args) => resolved.push(args),
    }));
    await flushImmediate();
    assert.deepEqual(fetched.sort(), [0, 1]);
    assert.deepEqual(resolved, [["space", "unloaded"]]);
  });

  // Burst promotion, structural sharing, unknown window batching
  await withClient(async (client) => {
    const untouched = catalogPage([catalogRow("d", "2026-10-06T00:00:00Z")]);
    await client.fetchQuery({
      queryKey: FLAT_ALL,
      structuralSharing: catalogRefresh.shareCatalogRows,
      queryFn: async () => pageData([
        catalogPage([catalogRow("a", "2026-10-06T01:00:00Z")], { nextCursor: "c1" }),
        catalogPage([catalogRow("b", "2026-10-06T02:00:00Z"), catalogRow("c", "2026-10-06T00:00:00Z")],
          { nextCursor: "c2" }),
        untouched,
      ]),
    });
    const msg = (id, hr) => ({ kind: "message", channelId: id, at: `2026-10-06T0${hr}:00:00Z` });
    catalogRefresh.refreshSpaceCatalogForMessages(spaceArgs(client, {
      details: [msg("b", 3), msg("a", 4), msg("b", 5), msg("a", 2)],
      hasChannel: () => true,
      resolveChannel: () => assert.fail("already loaded"),
    }));
    const { pages } = client.getQueryData(FLAT_ALL);
    assert.deepEqual(pages.map((p) => p.rows.map((r) => r.channel.id)), [["b", "a"], ["c"], ["d"]]);
    assert.equal(pages[2], untouched);

    // Speculative pages & revision notices & ephemeral search eviction
    const specKey = [...PREFIX, "child-prefetch", "tree", "all", "parent", ""];
    const searchKey = [...PREFIX, "catalog", "search", "all", null, "deploy"];
    client.setQueryData(specKey, pageData([catalogPage([], { catalogRevision: 3 })]));
    client.setQueryData(searchKey,
      pageData([catalogPage([catalogRow("ch-1", "2026-10-06T00:00:00Z")], { catalogRevision: 5 })]));
    client.setQueryData(FLAT_UNREAD, pageData([catalogPage([], { catalogRevision: 5 })]));
    assert.equal(catalogRefresh.observeSpaceCatalogRevision(spaceArgs(client, { revision: 8 })), true);
    assert.equal(client.getQueryData(specKey), undefined);
    assert.equal(client.getQueryData(searchKey), undefined);
    assert.equal(client.getQueryState(FLAT_UNREAD)?.isInvalidated, true);
  });

  // Leases, resolveWindowChannels, leasedResolveQuery out-of-order & missing channel retry
  const { NO_CATALOG_LEASES, nextCatalogLeases } = catalogRefresh;
  const s1 = nextCatalogLeases(NO_CATALOG_LEASES, SESSION, ["space", "other"]);
  assert.equal(nextCatalogLeases(s1, SESSION, ["space", "other"]), s1);
  const left = nextCatalogLeases(s1, SESSION, ["other"]);
  assert.notEqual(nextCatalogLeases(left, SESSION, ["space", "other"]).bySpace.get("space"), s1.bySpace.get("space"));
  assert.notEqual(nextCatalogLeases(s1, "xmatrix\u0000hub\u0000other", ["space"]).bySpace.get("space"),
    s1.bySpace.get("space"));

  await withClient(async (client) => {
    const store = createRealtimeCollection([]);
    let reads = createViewerReads();
    let leases = nextCatalogLeases(NO_CATALOG_LEASES, SESSION, ["space"]);
    await client.fetchQuery({ queryKey: FLAT_ALL,
      queryFn: async () => pageData([catalogPage([catalogRow("first", "2026-10-06T00:00:00Z")])]) });
    const held = [];
    const ask = (unknown) => {
      const lease = leases.bySpace.get("space");
      const authorized = () => lease !== undefined && leases.bySpace.get("space") === lease;
      return catalogRefresh.resolveWindowChannels(spaceArgs(client, {
        viewerId: "user",
        hasChannel: (id) => reads.has(id) && store.get(id) !== undefined,
        channel: (id) => store.get(id),
        resolveChannel: () => assert.fail("batched"),
        unknown,
        limit: 200,
        authorized,
        resolve: async (ids) => (await catalogRefresh.readChannelsIntoStore({
          authorized,
          read: () => new Promise((resolve, reject) => held.push({ ids, resolve, reject })),
          commit: (chs) => store.set((cur) => [...cur, ...chs.map((c) => reads.settle(c))]),
        })).channels,
      }));
    };
    const p1 = ask([{ kind: "message", channelId: "far", at: "2026-10-06T05:00:00Z" }]);
    held[0].resolve(resolvePayload([{ id: "far", spaceId: "space", readSequence: 40, messageCount: 41 }]));
    await p1;
    assert.deepEqual(store.getSnapshot().map((c) => c.id), ["far"]);

    const p2 = ask([{ kind: "message", channelId: "gone", at: "2026-10-06T05:00:00Z" }]);
    leases = nextCatalogLeases(leases, SESSION, []);
    reads = createViewerReads();
    store.set([]);
    held[1].resolve(resolvePayload([{ id: "gone", spaceId: "space" }]));
    await p2;
    assert.deepEqual(store.getSnapshot(), []);

    // Missing channel answer is not cached; latest-asked wins
    let created = false;
    let askedCount = 0;
    const readNew = () => client.fetchQuery(catalogRefresh.leasedResolveQuery({
      queryKey: resolveKeyFor(["new"]),
      lease: { id: 1 },
      channelIds: ["new"],
      asked: readAskedNow,
      read: async () => { askedCount += 1; return resolvePayload(created ? [{ id: "new", spaceId: "space" }] : []); },
    }));
    assert.deepEqual((await readNew()).channels, []);
    created = true;
    assert.deepEqual((await readNew()).channels.map((c) => c.id), ["new"]);
    await readNew();
    assert.equal(askedCount, 2);
  });

  // pageFromCache & catalogStatusReader & live getToken check
  const { pageFromCache } = evalTypeScriptModule(
    [
      extractFunctionSource(refreshSource, "rowsFromData", { fileName: "channel-catalog-refresh.ts" }),
      extractFunctionSource(pagingSource, "pageFromCache", { fileName: "use-channel-catalog-paging.ts" }),
      "exports.pageFromCache = pageFromCache;",
    ].join("\n\n"),
    { bindings: {} },
  );
  const emptyP = catalogPage([], { catalogRevision: 0 });
  assert.equal(pageFromCache({ getQueryState: () => ({ data: pageData([emptyP]), fetchStatus: "idle",
    status: "success" }) },
    ["k"]).loaded,
    true);
  assert.equal(pageFromCache({ getQueryState: () => undefined }, ["k"]).loaded, false);

  const statusReaderSrc = extractFunctionSource(
    pagingSource,
    "catalogStatusReader",
    { fileName: "use-channel-catalog-paging.ts" },
  );
  const { catalogStatusReader } = evalTypeScriptModule(
    `${statusReaderSrc}\nexports.catalogStatusReader = catalogStatusReader;`,
    { bindings: { CONVERSATION_QUERY: { view: "flat", filter: "all" } } },
  );
  let curPage = { loaded: false, loading: true, error: null, rows: [], nextCursor: null };
  const readSt = catalogStatusReader({ page: () => curPage });
  assert.equal(readSt().loaded, false);
  curPage = { loaded: true, loading: false, error: null, rows: [catalogRow("a", 1)], nextCursor: "more" };
  assert.equal(readSt().complete, false);
  curPage = { ...curPage, nextCursor: null };
  const doneSt = readSt();
  assert.equal(doneSt.complete, true);
  curPage = { ...curPage, rows: [catalogRow("a", 1), catalogRow("b", 2)] };
  assert.equal(readSt(), doneSt);
  assert.match(pagingSource, /function catalogOptions\(input:\s*\{\s*getToken:\s*\(\)\s*=>\s*string;/u);
});

test("catalog query retries, malformed JSON rejection, refresh throttle, read-state cache, list paint, and viewer state",
  async (t) => {
  const page = { protocolVersion: 1, catalogRevision: 1, rows: [], nextCursor: null };
  const counts = { active: 1, unread: 0, mentions: 0 };
  const resolved = { protocolVersion: 1, channels: [], pathsByChannelId: {} };
  const reads = {
    page: (signal) => fetchChannelCatalogPage({ token: "t", spaceId: "space",
      query: normalizeChannelCatalogQuery({ view: "flat" }), signal }),
    counts: (signal) => fetchChannelCatalogCounts({ token: "t", spaceId: "space", signal }),
    resolve: (signal) => fetchChannelCatalogResolve({ token: "t", spaceId: "space", channelIds: ["c"], signal }),
  };

  for (const [name, fn] of Object.entries(reads)) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: shouldRetryXMatrixQuery, retryDelay: 0 } } });
    let calls = 0;
    const ans = name === "resolve" ? resolved : { ...page, counts };
    t.mock.method(globalThis, "fetch", async () => {
      calls += 1;
      if (calls === 1) {
        return new Response(new ReadableStream({ start(c) { c.error(new TypeError("Failed to fetch"));
          } }), { status: 200 });
      }
      return Response.json(ans);
    });
    assert.deepEqual(await client.fetchQuery({ queryKey: [name], queryFn: ({ signal }) => fn(signal) }),
      name === "counts" ? counts : ans);
    assert.equal(calls, 2);
    client.clear();

    t.mock.method(globalThis, "fetch",
      async () => new Response("private", { headers: { "content-type": "text/html" } }));
    await assert.rejects(fn(),
      (e) => e instanceof SyntaxError && e.message === "Invalid JSON response (HTTP 200; nonempty; media=html)" && !shouldRetryXMatrixQuery(0,
        e));
  }

  // Persistent body disconnect stops after 3 attempts
  const c3 = new QueryClient({ defaultOptions: { queries: { retry: shouldRetryXMatrixQuery, retryDelay: 0 } } });
  let attempts = 0;
  t.mock.method(globalThis, "fetch", async () => {
    attempts += 1;
    return new Response(new ReadableStream({ start(b) { b.error(new TypeError("Failed to fetch")); } }));
  });
  await assert.rejects(c3.fetchQuery({ queryKey: ["p"], queryFn: ({ signal }) => reads.page(signal) }),
    (e) => e.status === 0 && e.persistent);
  assert.equal(attempts, 3);
  c3.clear();

  // Refresh coalesce & throttle
  assert.deepEqual(
    catalogRefresh.coalesceCatalogChanges([
      { kind: "message", channelId: "a" },
      { kind: "revision", revision: 3 },
      { kind: "presence", channelId: "a" },
      { kind: "revision", revision: 7 },
    ]),
    [{ kind: "revision", revision: 7 }, { kind: "presence", channelId: "a" }],
  );
  assert.deepEqual(catalogRefresh.coalesceCatalogChanges([{ kind: "message", channelId: "a" },
    { kind: "structure", spaceId: "s" }]),
    [{ kind: "structure", spaceId: "s" }]);
  const applied = [];
  const throttle = catalogRefresh.createCatalogRefreshThrottle((s, d) => applied.push({ s, d }), 10);
  throttle.push("s", { kind: "structure" });
  for (let i = 0; i < 10; i += 1) throttle.push("s", { kind: "structure" });
  throttle.push("other", { kind: "message", channelId: "x" });
  assert.equal(applied.length, 2);
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(applied.filter((x) => x.s === "s").length, 2);
  throttle.dispose();

  // Read-state cache update & no-op identity preservation
  const pfx = ["xmatrix", "https://hub.test", "user-1"];
  const keyAll = [...pfx, "channels", "space-1", "catalog", "flat", "all", null, ""];
  const initialData = {
    pages: [catalogPage([
      { channel: { id: "c1", messageCount: 12, readSequence: 4,
        attention: { channelId: "c1", unreadAttentionCount: 2, updatedAt: "2026-09-18T06:00:00Z" } },
        ownActivityAt: "2026-09-18T06:00:00Z", hasChildren: false },
      { channel: { id: "c2", messageCount: 3, readSequence: 1 }, ownActivityAt: "2026-09-18T06:00:00Z",
        hasChildren: false },
    ], { counts: { active: 2, archive: 0, unread: 2, mentions: 1 } })],
  };
  const store = [{ queryKey: keyAll, data: initialData }];
  const fakeClient = {
    getQueryCache: () => ({ findAll: ({ queryKey: p }) => store.filter((e) => p.every((part,
      i) => e.queryKey[i] === part)) }),
    setQueryData: (k, u) => { const e = store.find((x) => x.queryKey === k); e.data = u(e.data); },
  };
  applyChannelReadStateToCatalog({ client: fakeClient, prefix: pfx,
    readStates: new Map([["c1", { readSequence: 12, attention: undefined }]]) });
  assert.equal(store[0].data.pages[0].rows[0].channel.readSequence, 12);
  assert.equal(store[0].data.pages[0].counts.unread, 1);
  const after1 = store[0].data;
  applyChannelReadStateToCatalog({ client: fakeClient, prefix: pfx,
    readStates: new Map([["c1", { readSequence: 12, attention: undefined }]]) });
  assert.equal(store[0].data, after1);

  // List paint & viewer state
  const live = [{ id: "live" }];
  const held = [{ id: "painted" }];
  const disk = [{ id: "disk" }];
  assert.deepEqual(channelRowsForPaint({ loaded: true, live, held, fallback: disk }).rows, live);
  assert.deepEqual(channelRowsForPaint({ loaded: false, live: [], held, fallback: disk }).rows, held);
  assert.deepEqual(channelRowsForPaint({ loaded: false, live: [], held: null, fallback: disk }),
    { rows: disk, held: null, confirmed: false });

  const attn = { channelId: "c1", unreadAttentionCount: 1, updatedAt: "2026-08-21T06:00:00Z" };
  assert.deepEqual(mergeChannelViewerState({ attention: attn, readSequence: 7 }, {}, "authoritative"),
    { attention: undefined, readSequence: undefined });
  assert.deepEqual(mergeChannelViewerState({ attention: attn, readSequence: 7 }, {}, "partial"),
    { attention: attn, readSequence: 7 });
  assert.equal(mergeChannelViewerState({ attention: attn, readSequence: 7 }, { readSequence: 9 },
    "partial").readSequence,
    9);
});

test("channel order, message summary, outgoing preview, pin persistence, and channel read sync", async () => {
  // Channel order & placeChannel parity with sortChannels
  const { compareChannelsForSidebar, compareChannelsByRecentActivity, rankCatalogChannels, placeChannel,
    sortChannels } = orderingFns;
  const chMsg = (id, name, sentAt, extra = {}) => ({ id, name, updatedAt: sentAt, lastMessage: { sentAt }, ...extra });
  assert.deepEqual(
    [
      chMsg("old", "old", "2026-08-05T12:00:00Z"),
      { id: "new", name: "new", updatedAt: "2026-08-06T12:00:00Z" },
      chMsg("pin", "pin", "2026-08-01T12:00:00Z", { metadata: { pinned: true, pinnedAt: "2026-08-01T12:00:00Z" } }),
    ].sort(compareChannelsForSidebar).map((c) => c.id),
    ["pin", "new", "old"],
  );
  assert.ok(compareChannelsByRecentActivity({ id: "a", name: "a", createdAt: "2026-08-07T00:00:00Z",
    updatedAt: "2026-08-01T00:00:00Z" },
    chMsg("b", "b", "2026-08-05T00:00:00Z")) < 0);
  assert.deepEqual(
    rankCatalogChannels([chMsg("p2", "p2", "2026-10-06T20:00:00Z"), chMsg("p1", "p1", "2026-10-06T19:00:00Z"),
      chMsg("busy", "b", "2026-10-06T22:00:00Z")],
      ["p1", "p2"]).map((c) => c.id),
    ["p1", "p2", "busy"],
  );
  const atMin = (m) => new Date(Date.UTC(2026, 9, 13, 8, m)).toISOString();
  const sorted = sortChannels(Array.from({ length: 8 },
    (_, i) => ({ id: `c${i}`, name: i % 2 === 0 ? "same" : `n${i}`, createdAt: atMin(0), updatedAt: atMin(i * 5) })));
  for (let idx = 0; idx < sorted.length; idx += 1) {
    const moved = { ...sorted[idx], updatedAt: atMin(99) };
    const copy = sorted.slice();
    copy[idx] = moved;
    assert.deepEqual(placeChannel(sorted, idx, moved).map((c) => c.id), sortChannels(copy).map((c) => c.id));
  }

  // Channel message summary & viewer reads
  const AT = "2026-10-13T12:00:00.000Z";
  const LATER = "2026-10-13T12:00:05.000Z";
  const EARLIER = "2026-10-13T11:59:00.000Z";
  const baseCh = (extra = {}) => ({
    id: "c1", name: "general", messageCount: 40, historyHeadSequence: 40, readSequence: 40, updatedAt: AT,
    lastMessage: { messageId: "m40", bodyPreview: "forty", sentAt: AT, from: { kind: "user", label: "A" } }, ...extra,
  });
  const arr = (seq, sentAt, extra = {}) => ({
    entry: { messageId: `m${seq ?? "x"}`, channelId: "c1", body: `b${seq}`, sentAt, sequence: seq,
      from: { kind: "agent", label: "Codex" } },
    preview: { messageId: `m${seq ?? "x"}`, bodyPreview: `b${seq}`, sentAt, from: { kind: "agent", label: "Codex" } },
    known: false, historyCount: 0, activity: false, ...extra,
  });
  const m41 = channelAfterMessage(baseCh(), arr(41, LATER));
  assert.equal(m41.messageCount, 41);
  assert.equal(channelAfterMessage(m41, arr(41, LATER, { known: true })), m41);
  const edited = arr(3, EARLIER, { known: true });
  edited.preview.editedAt = LATER;
  assert.equal(channelAfterMessage(baseCh(), edited).lastMessage.messageId, "m3");
  assert.equal(channelAfterMessage(baseCh(), arr(41, LATER, { activity: true })).readSequence, 41);

  const vReads = createViewerReads();
  vReads.hold(arr(41, LATER));
  vReads.hold(arr(42, "2026-10-13T12:00:09.000Z"));
  const settled = vReads.settle(baseCh({ messageCount: 41, historyHeadSequence: 41, updatedAt: LATER }));
  assert.equal(settled.messageCount, 42);
  assert.equal(settled.readSequence, 40);

  // Outgoing preview
  const user = { id: "u1", email: "ada@example.com", name: "Ada" };
  const out = (over = {}) => ({ clientMessageId: "m1", channelId: "c1", body: "@auto hi", attachments: [],
    appMentions: [], sentAt: "2026-10-21T21:50:00Z", status: "pending", ...over });
  const withOut = channelWithOutgoing({ id: "c1", spaceId: "s1", name: "D", mode: "open", messageCount: 0 },
    [out(), out({ status: "failed", sentAt: "2026-10-21T21:50:05Z" })], user);
  assert.equal(withOut.lastMessage.bodyPreview, "@auto hi");
  assert.deepEqual(faceOfSender(withOut.lastMessage.from), { kind: "user", id: "u1", name: "Ada" });

  // Pin persistence
  const authority = (rec, statuses = []) => {
    const calls = [];
    const fetchImpl = async (_u, init = {}) => {
      calls.push({ method: init.method || "GET", body: init.body ? JSON.parse(init.body) : undefined });
      if (!init.method) return { ok: true, status: 200, json: async () => rec };
      const status = statuses.shift() ?? 200;
      return { ok: status < 400, status, json: async () => ({}) };
    };
    return { calls, fetchImpl };
  };
  assert.deepEqual(await readPins({ token: "t", spaceId: "s",
    fetchImpl: authority({ pinnedChannelIds: ["b", "", 7, "a", "b"], version: 4 }).fetchImpl }),
    { pinnedChannelIds: ["b", "a"], version: 4 });
  const rebase = authority({ pinnedChannelIds: [], version: 3 }, [409, 200]);
  await savePin({ token: "t", spaceId: "s", change: { channelId: "a", pinned: true }, fetchImpl: rebase.fetchImpl });
  assert.deepEqual(rebase.calls.map((c) => c.method), ["GET", "PATCH", "GET", "PATCH"]);
  await assert.rejects(savePin({ token: "t", spaceId: "s", change: { channelId: "a", pinned: true },
    fetchImpl: authority({ pinnedChannelIds: [], version: 3 }, [409, 409]).fetchImpl }));
  assert.doesNotMatch(readDashboardSource("use-workspace-shell-state.ts"),
    /readChannelPinState|compactChannelPinState/);

  // Channel read counts & read sync coordinator
  const rc = createChannelReadCounts({ open: 8 });
  const rcChanges = [];
  const rcStop = rc.subscribe(() => rcChanges.push(rc.getSnapshot()));
  rc.set((p) => p);
  rc.set((p) => ({ ...p, open: 9 }));
  rcStop();
  assert.deepEqual(rcChanges, [{ open: 9 }]);

  const timers = [];
  const sched = {
    schedule: (cb, delayMs) => { const tm = { cb, delayMs, cancelled: false }; timers.push(tm); return tm; },
    cancel: (tm) => { tm.cancelled = true; },
    pending: () => timers.filter((tm) => !tm.cancelled),
    runNext: async () => { const tm = timers.find((x) => !x.cancelled);
      tm.cancelled = true;
      tm.cb();
      await flushImmediate();
      },
  };
  const sent = [];
  let failOnce = true;
  const coord = channelReadSync({
    send: async (_ch, seq) => { sent.push(seq);
      if (failOnce) { failOnce = false;
      return undefined;
      } return { readSequence: seq };
      },
    schedule: sched.schedule,
    cancel: sched.cancel,
    retryDelaysMs: [1_000],
  });
  coord.enqueue("c1", 3, { attentionUnread: false });
  coord.enqueue("c1", 8, { attentionUnread: false });
  await sched.runNext();
  assert.equal(sched.pending()[0].delayMs, 1_000);
  await sched.runNext();
  assert.deepEqual(sent, [8, 8]);
  coord.observe("c-attn", 12);
  coord.enqueue("c-attn", 12, { attentionUnread: true });
  await sched.runNext();
  assert.deepEqual(sent, [8, 8, 12]);

  const currentMap = { a: 42, b: 7 };
  assert.equal(readCountsFromHub(currentMap, [{ id: "a", readSequence: 40, messageCount: 42 }],
    (id) => (id === "a" ? 42 : 0)),
    currentMap);
  assert.deepEqual(readCountsFromHub(currentMap, [{ id: "a", readSequence: 43, messageCount: 43 }],
    (id) => (id === "a" ? 42 : 0)),
    { a: 43, b: 7 });

  const written = [];
  await coord.respond("c2", 42, async () => ({ readSequence: 42 }), (s) => written.push(s));
  assert.equal(coord.readHere("c2"), 42);
  coord.reset();
  assert.equal(coord.readHere("c2"), 0);
});
