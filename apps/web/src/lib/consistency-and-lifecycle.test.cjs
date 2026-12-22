"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { QueryClient } = require("@tanstack/react-query");
const {
  PAGE_MESSAGE_NOTICE,
  PAGE_MESSAGE_SYNC,
  PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE,
  PAGE_SESSION_META_MAP,
  parseConnectorInvocation,
  parsePageSessionNotice,
} = require("@xmatrix/protocol");
const { int, mulberry32 } = require("../components/dashboard/test-pbt.cjs");
const { createMemoryStorage, patchGlobals } = require("./test-fixtures.cjs");

require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const { createChannelBlockStreamStore } = require("../components/dashboard/channel-block-stream-store.ts");
const { mergeChannelHistory } = require("../components/dashboard/channel-history.ts");
const { createHistoryBook } = require("../components/dashboard/channel-history-book.ts");
const {
  applyChannelOpenBundleToCaches,
  channelEvaluationTracesQueryKey,
  channelOutlineQueryKey,
  purgeProvisionalChannelSidecars,
} = require("../components/dashboard/channel-open-bundle-cache.ts");
const { subscribeNativeThermalState } = require("../components/dashboard/mobile-dock-policy.ts");
const { reconcileStoreRestoreItems } = require("../components/dashboard/store-billing.tsx");
const { mergeChannelListHydratedFields } = require("../components/dashboard/workspace-admin-views.tsx");
const { addBounded, setBounded } = require("./bounded-collection.ts");
const { ClientAdmissionCache } = require("./client-admission-cache.ts");
const {
  CLIENT_USER_LOCAL_STORAGE_PREFIXES,
  purgeSyncClientUserStorage,
} = require("./client-persistence-registry.ts");
const { handDesktopSessionToCli } = require("./desktop/session-exchange.ts");
const { classifyDesktopUpdaterVersion } = require("./desktop/updater-recovery.ts");
const { DocumentSessionPool } = require("./document/document-session-pool.ts");
const { warmSessionPoolBudget } = require("./document/warm-session-lru-pool.ts");
const {
  formatDurationMs,
  isCompactFlatRecord,
  jsonToEvaluatedValue,
  parseConnectorReceiptValue,
  parseConnectorReplCell,
  summarizeEvaluatedText,
  tabularModelOf,
} = require("./evaluated-value.ts");
const { createScope } = require("./lifecycle/scope.ts");
const { privateConnectorResultQueryKey } = require("./private-connector-result.ts");
const { registerPhonePush } = require("./push-subscription.ts");
const { userSpaceLocalState } = require("./user-space-local-state.ts");

test("consistency waves 5 & 7: notices, tombstones, HistoryBook, sidecars, storage, CLI, billing, push, thermal", async () => {
  // Page notices
  assert.equal(PAGE_MESSAGE_SYNC, 0);
  assert.equal(PAGE_MESSAGE_NOTICE, 2);
  assert.equal(PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE, 4009);
  assert.equal(PAGE_SESSION_META_MAP, "__xmatrix_meta");
  assert.deepEqual(
    parsePageSessionNotice(JSON.stringify({ type: "session", docEpoch: "ep-1", headRevision: 4, canEdit: true })),
    { type: "session", docEpoch: "ep-1", headRevision: 4, canEdit: true },
  );
  assert.equal(parsePageSessionNotice("not-json"), null);

  // Sticky equal-version tombstone + attachment preservation on partial echo
  const streamStore = createChannelBlockStreamStore({
    schedule: (flush) => {
      flush();
      return () => {};
    },
    now: () => 1_000,
  });
  streamStore.focus("ch-1");
  streamStore.receive({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "blk-1",
    entityVersion: 3,
    liveRev: 5,
    status: "streaming",
    body: "Live",
    since: 900,
  });
  streamStore.committed({
    channelId: "ch-1",
    messageId: "blk-1",
    sequence: 1,
    entityVersion: 3,
    body: "",
    sentAt: "2026-12-22T00:00:00Z",
    recalledAt: "2026-12-22T00:00:01Z",
    from: { kind: "user", id: "u1", label: "Alice" },
  });
  assert.equal(streamStore.entry("blk-1")?.tombstoned, true);
  streamStore.receive({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "blk-1",
    entityVersion: 3,
    liveRev: 9,
    status: "streaming",
    body: "Resurrected",
    since: 900,
  });
  assert.equal(streamStore.entry("blk-1")?.body, "");

  const held = [
    {
      channelId: "ch-1",
      messageId: "m-att",
      sequence: 2,
      entityVersion: 2,
      body: "With image",
      sentAt: "2026-12-22T00:00:00Z",
      from: { kind: "user", id: "u1", label: "Alice" },
      attachments: [{ id: "att-1", kind: "image", name: "shot.png", mimeType: "image/png" }],
    },
  ];
  assert.equal(
    mergeChannelHistory("ch-1", held, [{ ...held[0], attachments: [] }])[0].attachments?.[0]?.id,
    "att-1",
  );

  // Provisional HistoryBook + settleFlush conflict + hydrated channel merge
  const book = createHistoryBook({ maxChannels: 8, maxMessages: 50, maxAgeMs: 60_000 });
  const row = {
    channelId: "ch-1",
    messageId: "m1",
    sequence: 1,
    entityVersion: 1,
    body: "original",
    sentAt: "2026-12-22T00:00:00Z",
    from: { kind: "user", id: "u1", label: "Alice" },
  };
  assert.equal(book.mergePeer("ch-1", [row], true)?.provisional, true);
  book.merge("ch-1", [row], false);
  book.recordFlush("ch-1", "m1", "unprojected", "original", "op-2");
  book.settleFlush("ch-1", "m1", "op-2");
  assert.equal(book.localChange("ch-1", "m1")?.failure, "conflict");

  const prior = {
    id: "ch-1",
    spaceId: "sp-1",
    name: "Renamed",
    topic: "New",
    mode: "open",
    messageCount: 20,
    historyHeadSequence: 20,
    updatedAt: "2026-12-22T01:00:00.000Z",
    createdAt: "2026-12-21T00:00:00.000Z",
    contentAuthority: { protocolVersion: 1, contentRevision: 10 },
  };
  const merged = mergeChannelListHydratedFields(
    prior,
    {
      ...prior,
      name: "Stale",
      messageCount: 18,
      historyHeadSequence: 22,
      contentAuthority: { protocolVersion: 1, contentRevision: 8 },
    },
    "partial",
  );
  assert.equal(merged.name, "Renamed");
  assert.equal(merged.historyHeadSequence, 22);
  assert.equal(merged.messageCount, 20);

  // Open-bundle sidecars & sync user storage purge
  const qc = new QueryClient();
  applyChannelOpenBundleToCaches(
    qc,
    "user-1",
    {
      channelId: "ch-1",
      spaceId: "sp-1",
      evaluationTraces: [{ id: "tr-1", messageId: "m1" }],
      outline: { entries: [{ messageId: "m1", sequence: 1, title: "T" }] },
      privateConnectorResults: { m1: { status: "ok", detail: "secret" } },
    },
    5,
  );
  assert.ok(qc.getQueryData(channelEvaluationTracesQueryKey("user-1", "ch-1")));
  assert.equal(qc.getQueryData(channelEvaluationTracesQueryKey("user-2", "ch-1")), undefined);
  purgeProvisionalChannelSidecars(qc, "user-1", "ch-1", "sp-1");
  assert.equal(qc.getQueryData(channelOutlineQueryKey("user-1", "ch-1")), undefined);
  assert.equal(qc.getQueryData(privateConnectorResultQueryKey("user-1", "ch-1", "m1")), undefined);
  qc.clear();

  const local = createMemoryStorage({ "unrelated:device-theme": "dark" });
  for (const p of CLIENT_USER_LOCAL_STORAGE_PREFIXES) local.setItem(`${p}user-1`, "v");
  const session = createMemoryStorage({ "xmatrix:setup-intent": "1" });
  const restoreStore = patchGlobals({ window: { localStorage: local, sessionStorage: session } });
  try {
    purgeSyncClientUserStorage("user-1");
    for (const p of CLIENT_USER_LOCAL_STORAGE_PREFIXES) assert.equal(local.getItem(`${p}user-1`), null);
    assert.equal(session.getItem("xmatrix:setup-intent"), null);
    assert.equal(local.getItem("unrelated:device-theme"), "dark");
  } finally {
    restoreStore();
  }

  // Wave 7: CLI auth generation abort, +build updater version, store restore, phone push, thermal state
  let saved = 0;
  let current = true;
  const restoreCli = patchGlobals({
    fetch: async () => {
      current = false;
      return Response.json({
        token: "cli",
        refreshToken: "rt",
        user: { id: "u1", email: "u@e", name: "U" },
        hubUrl: "https://h",
        relayUrl: "wss://h",
      });
    },
  });
  try {
    await handDesktopSessionToCli(
      {
        platform: "darwin",
        getContext: async () => ({ platform: "darwin", version: "5.2.0", isPackaged: true, startUrl: "https://x/app" }),
        setBadge: async () => {},
        setTitle: async () => {},
        notify: async () => {},
        openExternal: async () => {},
        checkCliInstalled: async () => ({ installed: true }),
        openCliInstall: async () => {},
        checkForUpdates: async () => {},
        saveCliSession: async () => ({ ok: Boolean(++saved), updatedAt: "1", daemon: "reloaded" }),
        startDaemon: async () => ({ state: "running", message: "ok", updatedAt: "1" }),
      },
      "web-tok",
      { isCurrent: () => current },
    );
    assert.equal(saved, 0);
  } finally {
    restoreCli();
  }

  assert.equal(classifyDesktopUpdaterVersion("5.1.5+build-1"), "ambiguous");
  assert.equal(classifyDesktopUpdaterVersion("5.1.6+build-1"), "ok");
  assert.match(
    await reconcileStoreRestoreItems(
      ["tx-other", "tx-mine"],
      async (tx) => {
        if (tx === "tx-other") throw new Error("apple_purchase_owner_mismatch");
      },
      "None",
    ),
    /Purchases checked/u,
  );

  const pushStore = createMemoryStorage({ "xmatrix.push.device": "dev-1" });
  const pushCalls = [];
  const restorePush = patchGlobals({
    fetch: async (_u, init = {}) => {
      pushCalls.push(init.method ?? "GET");
      return Response.json({ ok: true });
    },
    window: {
      location: { origin: "https://xmatrix.page", pathname: "/app", search: "" },
      localStorage: pushStore,
      xmatrixDesktop: { pushDevice: async () => ({ status: "unavailable" }) },
    },
  });
  try {
    await registerPhonePush("tok-1");
    assert.equal(pushCalls.length, 0);
    globalThis.window.xmatrixDesktop.pushDevice = async () => ({ status: "denied" });
    await registerPhonePush("tok-1");
    assert.deepEqual(pushCalls, ["DELETE"]);
  } finally {
    restorePush();
  }

  const listeners = new Map();
  const observed = [];
  const thermalWin = {
    __xmatrixThermalState: { thermalState: "nominal", lowPowerMode: false },
    addEventListener: (n, fn) => listeners.set(n, fn),
    removeEventListener: (n) => listeners.delete(n),
  };
  const restoreTh = patchGlobals({ window: thermalWin });
  try {
    const stop = subscribeNativeThermalState((s) => observed.push(s));
    thermalWin.__xmatrixThermalState = { thermalState: "serious", lowPowerMode: true };
    listeners.get("xmatrix:thermal-state")?.();
    assert.deepEqual(observed, [{ thermalState: "serious", lowPowerMode: true }]);
    stop();
  } finally {
    restoreTh();
  }
});

test("DocumentSessionPool handles prewarm/LRU/ref-count/scope/TTL/diffs and warmSessionPoolBudget", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const created = [];
  const pool = new DocumentSessionPool({
    maxParked: 2,
    idleTtlMs: 1_000,
    createSession: (input) => {
      const listeners = new Set();
      const s = {
        input,
        token: input.token,
        parked: Boolean(input.startParked),
        destroyed: false,
        resumeCalls: 0,
        setTokenCalls: [],
        canPark() { return !this.destroyed; },
        park() { this.parked = true; },
        resume() { this.parked = false; this.resumeCalls += 1; },
        setToken(tok) { this.token = tok; this.setTokenCalls.push(tok); },
        destroy() { this.destroyed = true; },
        on: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
        emit: (ev) => { for (const fn of Array.from(listeners)) fn(ev); },
      };
      created.push(s);
      return s;
    },
  });
  const doc = (pageId, token = "tok-1") => ({
    spaceId: "s-1",
    pageId,
    userId: "u-1",
    token,
    user: { id: "u-1", name: "D", color: "#123456" },
  });

  pool.prewarm(doc("p-1"));
  pool.prewarm(doc("p-2"));
  pool.prewarm(doc("p-1"));
  pool.prewarm(doc("p-3"));
  assert.equal(created[1].destroyed, true);

  const a1 = pool.acquire(doc("p-1"));
  const a2 = pool.acquire(doc("p-1", "tok-2"));
  assert.equal(a1.session, a2.session);
  pool.release("s-1", "p-1", a1.session);
  assert.equal(pool.activeSize, 1);
  pool.release("s-1", "p-1", a2.session);
  assert.equal(pool.activeSize, 0);

  pool.setScope("s-1", "u-1", "tok-3");
  assert.equal(created[0].setTokenCalls.at(-1), "tok-3");
  created[2].emit({ type: "access", canRead: false });
  assert.equal(created[2].destroyed, true);
  t.mock.timers.tick(1_050);
  assert.equal(pool.parkedSize, 0);

  const base = { body: "first" };
  const next = { body: "second" };
  let diffCalls = 0;
  const compute = (b, a) => {
    diffCalls += 1;
    return [{ b, a }];
  };
  const d1 = pool.getRevisionDiff(base, next, compute);
  assert.equal(pool.getRevisionDiff(base, next, compute), d1);
  assert.equal(diffCalls, 1);
  pool.setScope("s-2", "u-1", "tok-3");
  assert.notEqual(pool.getRevisionDiff(base, next, compute), d1);
  pool.destroyAll();

  const restore = patchGlobals({
    window: { matchMedia: (q) => ({ matches: q.includes("pointer: coarse") }) },
  });
  try {
    assert.deepEqual(warmSessionPoolBudget(), { maxParked: 2, idleTtlMs: 30_000 });
    globalThis.window = { matchMedia: () => ({ matches: false }) };
    assert.deepEqual(warmSessionPoolBudget(), { maxParked: 6, idleTtlMs: 120_000 });
  } finally {
    restore();
  }
});

test("lifecycle Scope guarantees LIFO dispose, timer/run/objectUrl cleanup, and zero-leak PBT", async () => {
  const baseScopes = createScope.activeScopeCount();
  const baseRes = createScope.activeResourceCount();
  const events = [];
  const root = createScope("app", "root");
  root.defer(() => events.push("r1"));
  root.child("account", "a").defer(() => events.push("a1"));
  root.child("space", "b").defer(() => events.push("b1"));
  root.dispose();
  root.dispose();
  assert.deepEqual(events, ["b1", "a1", "r1"]);
  assert.equal(root.signal.aborted, true);

  const s = createScope("visit", "timers");
  const target = new EventTarget();
  let fired = 0;
  s.timeout(() => { fired += 1; }, 5);
  s.raf(() => { fired += 1; });
  s.listen(target, "ping", () => { fired += 1; });
  target.dispatchEvent(new Event("ping"));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(fired, 3);
  const task = s.run(
    (sig) =>
      new Promise((_r, rej) =>
        sig.addEventListener("abort", () => rej(Object.assign(new Error("Aborted"), { name: "AbortError" }))),
      ),
  );
  s.dispose();
  assert.equal(await task, undefined);

  const liveUrls = new Set();
  let seq = 0;
  const restoreUrl = patchGlobals(
    {
      createObjectURL: () => {
        const u = `blob:rand-${++seq}`;
        liveUrls.add(u);
        return u;
      },
      revokeObjectURL: (u) => {
        assert.equal(liveUrls.has(u), true);
        liveUrls.delete(u);
      },
    },
    URL,
  );
  try {
    const rng = mulberry32(0x5c0be123);
    const randRoot = createScope("app", "rand");
    const scopes = [randRoot];
    const cancels = [];
    const urls = [];
    for (let step = 0; step < 250; step += 1) {
      const op = int(rng, 0, 8);
      const cur = scopes[int(rng, 0, scopes.length - 1)];
      if (op === 0 && scopes.length < 25) scopes.push(cur.child("visit", `s-${step}`));
      else if (op === 1) cancels.push(cur.defer(() => {}));
      else if (op === 2) cancels.push(cur.timeout(() => {}, 60_000));
      else if (op === 3) cancels.push(cur.interval(() => {}, 60_000));
      else if (op === 4) cancels.push(cur.listen(target, "tick", () => {}));
      else if (op === 5) urls.push(cur.objectUrl(new Blob(["x"])));
      else if (op === 6 && urls.length) urls[int(rng, 0, urls.length - 1)].moveTo(cur);
      else if (op === 7 && cancels.length) cancels[int(rng, 0, cancels.length - 1)]();
      else if (op === 8 && scopes.length > 1) {
        const idx = int(rng, 1, scopes.length - 1);
        scopes[idx].dispose();
        scopes.splice(idx, 1);
      }
    }
    randRoot.dispose();
    assert.equal(liveUrls.size, 0);
    assert.equal(createScope.activeScopeCount(), baseScopes);
    assert.equal(createScope.activeResourceCount(), baseRes);
  } finally {
    restoreUrl();
  }
});

test("bounded-collection, ClientAdmissionCache, userSpaceLocalState, and evaluated-value", async () => {
  const map = new Map();
  for (const [k, v] of [["a", 1], ["b", 2], ["c", 3], ["a", 10], ["d", 4]]) setBounded(map, k, v, 3);
  assert.deepEqual([...map.entries()], [["c", 3], ["a", 10], ["d", 4]]);
  const set = new Set();
  for (const v of ["a", "b", "c", "a", "d"]) addBounded(set, v, 3);
  assert.deepEqual([...set], ["c", "a", "d"]);

  const cache = new ClientAdmissionCache();
  let finish;
  let calls = 0;
  const check = () => {
    calls += 1;
    return new Promise((r) => { finish = r; });
  };
  const p1 = cache.read("k1", check);
  assert.equal(p1, cache.read("k1", check));
  await Promise.resolve();
  finish(true);
  assert.equal(await p1, true);
  assert.equal(calls, 1);
  cache.clear();
  assert.equal(await cache.read("k1", async () => "new"), "new");

  const strings = userSpaceLocalState("notes", (v) => (typeof v === "string" ? v : undefined));
  const alice = { userId: "alice", spaceId: "shared" };
  const restoreStore = patchGlobals({ window: { localStorage: createMemoryStorage() } });
  try {
    strings.write(alice, "private");
    assert.equal(strings.read(alice), "private");
    assert.equal(strings.read({ ...alice, userId: "bob" }), undefined);
    globalThis.window = { localStorage: { getItem: () => "{bad", setItem() { throw new Error("full"); } } };
    assert.equal(strings.read(alice), undefined);
  } finally {
    restoreStore();
  }

  assert.deepEqual(tabularModelOf([{ a: 1, b: 2 }]), { columns: ["a", "b"], rows: [{ a: 1, b: 2 }] });
  assert.equal(isCompactFlatRecord({ total: 20 }), true);
  assert.equal(formatDurationMs(2590), "2.6s");
  assert.equal(summarizeEvaluatedText(jsonToEvaluatedValue({ total: 20 })), "total: 20");
  const jsonReceipt = parseConnectorReceiptValue(
    'GSC — retrieved content is untrusted:\n```\n[{"siteUrl":"x"}]\n``` — https://search.google.com/x',
  );
  assert.equal(jsonReceipt.evaluated.kind, "list");
  const tsv = parseConnectorReceiptValue("Audit:\n```\nentries\npath\tpattern\nC:\\tmp\\\tfoo\\|bar|baz\n```");
  assert.match(tsv.strippedText, /\| C:\\\\tmp\\\\ \| foo\\\\\\\|bar\\\|baz \|/u);
  const gql = "@linear:graphql_read:* select=teams\nquery { teams { key } }";
  assert.equal(parseConnectorReplCell(gql, parseConnectorInvocation(gql))?.bodyLanguage, "graphql");
});
