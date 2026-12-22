"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { forAll, int } = require("../../components/dashboard/test-pbt.cjs");
const { createMemoryStorage, patchGlobals } = require("../test-fixtures.cjs");
const {
  installTypeScriptRequire,
  loadTypeScriptModule,
} = require("../../components/dashboard/typescript-require.cjs");

installTypeScriptRequire();

const { rebuild, edit } = require("../../components/dashboard/history-input-fixtures.cjs");
const { createHistoryBook } = require("../../components/dashboard/channel-history-book.ts");
const {
  channelCatalogContentRevision,
  isPeerChannelSnapshotStale,
  mergeMonotonicChannelAuthority,
  mergeMonotonicSequence,
  parseChannelContentRevision,
} = require("./channel-content-revision.ts");
const { performBoundedMessageAppend } = require("./message-send-deadline.ts");
const { ProductMessageAttachmentMediaClient } = require("./product-message-attachment-media.ts");
const {
  PRODUCT_TAIL_CACHE_CHANNEL_MESSAGE_LIMIT,
  buildProductTailCacheEntry,
  decideProductTailCacheAdmission,
  decideProvisionalTailCacheAdmission,
  planProductTailCacheEviction,
} = require("./product-tail-cache.ts");
const { createProductTailCachePersistQueue } = require("./product-tail-cache-persist-queue.ts");
const { ProductTailCacheStore } = require("./product-tail-cache-store.ts");
const { openSharedWorkspaceBroadcast } = require("./shared-workspace-broadcast.ts");

const msg = (sequence, extra = {}) => ({
  messageId: `m${sequence}`,
  sequence,
  body: `body ${sequence}`,
  ...extra,
});

const buildEntry = (overrides = {}) =>
  buildProductTailCacheEntry({
    userId: "user-1",
    channelId: "c1",
    hasOlderMessages: false,
    cachedAt: 1000,
    contentRevision: 12,
    messages: [msg(3), msg(4)],
    ...overrides,
  });

test("channel-content-revision parses strictly, merges monotonically, and blocks stale peers", () => {
  for (const [input, expected] of [
    [{ protocolVersion: 1, contentRevision: 0 }, 0],
    [{ protocolVersion: 1, contentRevision: 42 }, 42],
    [{ protocolVersion: 2, contentRevision: 42 }, undefined],
    [{ protocolVersion: 1, contentRevision: -1 }, undefined],
    [{ protocolVersion: 1, contentRevision: 1.5 }, undefined],
    [undefined, undefined],
  ]) {
    assert.equal(parseChannelContentRevision(input), expected);
    assert.equal(channelCatalogContentRevision({ contentAuthority: input }), expected);
  }
  forAll(
    0x7a11c0de,
    50,
    (rng) => ({ a: int(rng, 0, 50), b: int(rng, 0, 50) }),
    ({ a, b }) => {
      const m = mergeMonotonicChannelAuthority(
        { protocolVersion: 1, contentRevision: a },
        { protocolVersion: 1, contentRevision: b },
      );
      assert.equal(m.contentRevision, Math.max(a, b));
      assert.equal(mergeMonotonicSequence(a, b), Math.max(a, b));
    },
  );
  const rev5 = { protocolVersion: 1, contentRevision: 5 };
  const local = { contentAuthority: rev5, historyHeadSequence: 12 };
  for (const [peer, stale] of [
    [{ contentAuthority: { protocolVersion: 1, contentRevision: 4 }, historyHeadSequence: 12 }, true],
    [{ historyHeadSequence: 12 }, true],
    [{ contentAuthority: rev5, historyHeadSequence: 10 }, true],
    [{ contentAuthority: { protocolVersion: 1, contentRevision: 6 }, historyHeadSequence: 12 }, false],
    [{ contentAuthority: rev5, historyHeadSequence: 14 }, false],
    [{ contentAuthority: { protocolVersion: 1, contentRevision: 4 }, historyHeadSequence: 14 }, false],
  ]) {
    assert.equal(isPeerChannelSnapshotStale(local, peer), stale);
  }
});

test("upload-proxy and performBoundedMessageAppend preserve routes, deadlines, and outcomes", async () => {
  let fetchCall;
  const { proxyMessageAttachmentUpload } = loadTypeScriptModule(
    `${__dirname}/message-attachment-upload-proxy.ts`,
    {
      globals: {
        AbortController,
        Request,
        Response,
        clearTimeout,
        setTimeout,
        fetch: async (url, init) => {
          fetchCall = { url, init };
          return Response.json({ ok: true });
        },
      },
      mocks: {
        "@xmatrix/protocol/relay-v2/message-attachment": {
          RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER: "x-xmatrix-content-sha256",
          RELAY_V2_BLOB_UPLOAD_PREFIX: "/api/relay-v2/private-r2/uploads",
        },
        "@xmatrix/protocol": { withRoute: (origin, route) => `${origin}${route}` },
        "@/lib/xmatrix": { getXMatrixHubUrl: () => "https://hub.example" },
        "@/extension-app/hub-proxy": { getProxyAuthorization: async () => "Bearer resolved" },
        "@/lib/xmatrix-proxy-failure": require(`${__dirname}/../xmatrix-proxy-failure.ts`),
      },
      fallbackRequire: require,
    },
  );
  const req = new Request("https://app.example/upload", {
    method: "PUT",
    headers: {
      authorization: "Bearer browser",
      "content-type": "image/png",
      "x-xmatrix-content-sha256": "a".repeat(64),
    },
    body: new Uint8Array([1, 2, 3]),
    duplex: "half",
  });
  const res = await proxyMessageAttachmentUpload({
    request: req,
    intentId: "intent/1",
    visibilityScopeId: "space:space-1",
  });
  assert.equal(res.status, 200);
  assert.equal(
    fetchCall.url,
    "https://hub.example/api/relay-v2/private-r2/uploads/intent%2F1/scope/space%3Aspace-1",
  );
  assert.equal(fetchCall.init.headers.authorization, "Bearer resolved");

  // performBoundedMessageAppend outcomes
  const passthrough = (attempt, { signal }) =>
    signal.aborted ? Promise.reject(signal.reason) : attempt();
  const waitAbort = (sig) => new Promise((_r, rej) => sig.addEventListener("abort", () => rej(sig.reason)));
  const appendCases = [
    [20, (sig) => waitAbort(sig), { kind: "unconfirmed" }],
    [20, async (sig) => ({ ok: true, status: 200, json: () => waitAbort(sig) }), { kind: "unconfirmed" }],
    [200, async () => ({ ok: true, status: 200, json: async () => ({ message: { id: "m1" } }) }), { kind: "committed", payload: { message: { id: "m1" } } }],
    [200, async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("bad"); } }), { kind: "committed", payload: {} }],
    [
      200,
      async () => ({
        ok: false,
        status: 403,
        json: async () => ({ error: "denied", code: "forbidden", retryable: false }),
      }),
      { kind: "failed", status: 403, message: "denied", code: "forbidden", retryable: false },
    ],
  ];
  for (const [deadlineMs, send, expected] of appendCases) {
    assert.deepEqual(await performBoundedMessageAppend({ deadlineMs, withRetry: passthrough, send }), expected);
  }
  const stalled4xx = await performBoundedMessageAppend({
    deadlineMs: 20,
    withRetry: passthrough,
    send: async (sig) => ({ ok: false, status: 400, json: () => waitAbort(sig) }),
  });
  assert.equal(stalled4xx.kind, "failed");

  let attempts = 0;
  const timedOut = await performBoundedMessageAppend({
    deadlineMs: 20,
    withRetry: async (attempt, { signal }) => {
      for (let i = 0; i < 4; i += 1) {
        if (signal.aborted) throw signal.reason;
        try {
          return await attempt();
        } catch (err) {
          if (signal.aborted || i === 3) throw err;
          await new Promise((r) => setTimeout(r, 15));
        }
      }
      throw new Error("unreachable");
    },
    send: async () => {
      attempts += 1;
      throw new Error("transient");
    },
  });
  assert.deepEqual(timedOut, { kind: "unconfirmed" });
  const settled = attempts;
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(attempts, settled);
});

test("ProductMessageAttachmentMediaClient caches, binds fetch, routes direct/proxy/iOS, and downloads ranges", async (t) => {
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const stored = new Map();
  const cache = {
    match: async (k) => stored.get(k)?.clone(),
    put: async (k, v) => stored.set(k, v.clone()),
  };
  let fetches = 0;
  const ref = { channelId: "c1", messageId: "m1", attachmentId: "att-1" };
  const client = new ProductMessageAttachmentMediaClient(async () => {
    fetches += 1;
    return new Response(png, {
      status: 200,
      headers: {
        "content-type": "image/png",
        "x-xmatrix-attachment-id": "att-1",
        "x-xmatrix-attachment-name": encodeURIComponent("shot.png"),
        "x-xmatrix-attachment-version": "1",
        "x-xmatrix-attachment-size": String(png.byteLength),
      },
    });
  }, cache);
  assert.equal((await client.loadMessageAttachment("tok", ref)).source, "network");
  assert.equal((await client.loadMessageAttachment("tok", ref)).source, "cache");
  assert.equal(fetches, 1);

  await assert.rejects(
    () =>
      new ProductMessageAttachmentMediaClient(async () =>
        new Response(JSON.stringify({ error: "not available" }), { status: 403 }),
      ).loadMessageAttachment("tok", ref),
    (err) => err.status === 403,
  );

  // Streaming progress & native fetch receiver check
  const reports = [];
  const streamed = await new ProductMessageAttachmentMediaClient(
    async () =>
      new Response(
        new ReadableStream({
          start(c) {
            c.enqueue(new Uint8Array([1, 2, 3]));
            c.enqueue(new Uint8Array([4, 5]));
            c.close();
          },
        }),
        { status: 200, headers: { "content-type": "video/mp4", "x-xmatrix-attachment-size": "5" } },
      ),
    null,
  ).loadMessageAttachment("tok", ref, (r, tot) => reports.push([r, tot]));
  assert.deepEqual(reports, [[0, 5], [3, 5], [5, 5]]);
  assert.equal(streamed.body.size, 5);

  const restoreFetch = patchGlobals({
    fetch() {
      if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation");
      return Promise.resolve(new Response(png, { status: 200, headers: { "content-type": "image/png" } }));
    },
  });
  try {
    assert.equal((await new ProductMessageAttachmentMediaClient().loadMessageAttachment("tok", ref)).body.size, 8);
  } finally {
    restoreFetch();
  }

  // Direct Hub stream ticket + 401 fallback + iOS WKDownload proxy binding
  const direct = () => ({ origin: "https://hub.example", headers: { "x-xmatrix-client-version": "1.0.0" } });
  const ticket = (tok) =>
    Response.json({
      ticket: tok,
      expiresAt: "2026-12-09T14:00:00.000Z",
      attachment: { id: "v1", name: "clip.mp4", mimeType: "video/mp4", size: 42, version: 1 },
    });
  assert.match(
    (await new ProductMessageAttachmentMediaClient(async () => ticket("s1"), null, direct).requestMediaStreamUrl("t", ref)).url,
    /^https:\/\/hub\.example\/api\/relay-v2\/.*ticket=s1$/u,
  );
  assert.match(
    (
      await new ProductMessageAttachmentMediaClient(
        async (u) => (String(u).startsWith("https://hub.example") ? new Response("401", { status: 401 }) : ticket("p1")),
        null,
        direct,
      ).requestMediaStreamUrl("t", ref)
    ).url,
    /^\/api\/xmatrix\/relay-v2\/.*ticket=p1$/u,
  );
  const restoreWin = patchGlobals({ window: { xmatrixDesktop: { client: "ios", platform: "ios" } } });
  t.after(restoreWin);
  assert.match(
    (await new ProductMessageAttachmentMediaClient(async () => ticket("s+1"), null, direct).requestMediaStreamUrl("t", ref)).url,
    /^\/api\/xmatrix\/relay-v2\/.*ticket=s%2B1$/u,
  );
  restoreWin();

  // Parallel Range download with transient 503 retry
  const payload = new Uint8Array(100);
  for (let i = 0; i < payload.length; i += 1) payload[i] = (i * 13) & 0xff;
  let failedOnce = false;
  const blob = await new ProductMessageAttachmentMediaClient(async (_u, init) => {
    const range = init.headers.range;
    if (range === "bytes=32-63" && !failedOnce) {
      failedOnce = true;
      return new Response(JSON.stringify({ error: "transient" }), { status: 503 });
    }
    const [, start, end] = /^bytes=(\d+)-(\d+)$/u.exec(range).map(Number);
    return new Response(payload.subarray(start, end + 1), {
      status: 206,
      headers: { "content-type": "video/mp4", "content-range": `bytes ${start}-${end}/${payload.length}` },
    });
  }, null).downloadStreamUrlInParallel({
    url: "https://hub.example/stream?ticket=t-1",
    expectedSize: payload.length,
    mimeType: "video/mp4",
    chunkBytes: 32,
    concurrency: 3,
  });
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), payload);
});

test("product-tail-cache, persist-queue, and shared-workspace-broadcast preserve consistency", () => {
  // Build sanitization, limits, openBundle, admission matrix, eviction
  const built = buildEntry({
    messages: [
      msg(4, {
        attachments: [
          {
            id: "a1",
            kind: "image",
            name: "x.png",
            mimeType: "image/png",
            size: 10,
            contentHash: "h",
            dataUrl: "data:x",
            url: "https://leak",
            objectKey: "objects/leak",
            localMediaBlob: new Blob(["x"]),
          },
        ],
      }),
      { messageId: "pending", body: "optimistic" },
      msg(1),
      msg(3),
      msg(3),
    ],
  });
  assert.deepEqual(built.messages.map((m) => m.sequence), [1, 3, 4]);
  assert.deepEqual(Object.keys(built.messages[2].attachments[0]).sort(), [
    "contentHash",
    "id",
    "kind",
    "mimeType",
    "name",
    "size",
  ]);
  for (const rev of [undefined, -1, 3.5]) assert.equal(buildEntry({ contentRevision: rev }), null);

  const cursor = { beforePosition: "0000000000000000003", beforeMessageId: "m3" };
  const trimmed = buildEntry({
    hasOlderMessages: true,
    olderPositionCursor: cursor,
    messages: Array.from({ length: PRODUCT_TAIL_CACHE_CHANNEL_MESSAGE_LIMIT + 10 }, (_, i) => msg(i + 1)),
  });
  assert.equal(trimmed.olderPositionCursor, undefined);
  const big = "中".repeat(20_000);
  const byteTrim = buildEntry({
    messages: Array.from({ length: 12 }, (_, i) => ({ ...msg(i + 1), body: `${i}:${big}` })),
  });
  assert.equal(
    byteTrim.encodedBytes,
    new TextEncoder().encode(JSON.stringify({ ...byteTrim, encodedBytes: 0 })).length,
  );

  const entry = buildEntry({ hasOlderMessages: true });
  const binding = { channelId: "c1", historyHeadSequence: 9, contentRevision: 12 };
  assert.equal(decideProductTailCacheAdmission(entry, binding, "user-1").decision, "open");
  for (const [e, b, u, expected] of [
    [entry, { ...binding, contentRevision: 13 }, "user-1", { decision: "purge", reason: "content_revision_moved" }],
    [entry, { ...binding, contentRevision: 11 }, "user-1", { decision: "purge", reason: "content_revision_regressed" }],
    [entry, { ...binding, contentRevision: undefined }, "user-1", { decision: "closed", reason: "content_revision_unknown" }],
    [entry, binding, "user-2", { decision: "purge", reason: "user_mismatch" }],
    [entry, { ...binding, historyHeadSequence: 3 }, "user-1", { decision: "purge", reason: "head_regressed" }],
    [{ ...entry, schemaVersion: 1 }, binding, "user-1", { decision: "purge", reason: "schema_version" }],
    [{ ...entry, messages: [entry.messages[1], entry.messages[0]] }, binding, "user-1", { decision: "purge", reason: "inconsistent_window" }],
  ]) {
    assert.deepEqual(decideProductTailCacheAdmission(e, b, u), expected);
  }
  assert.equal(decideProvisionalTailCacheAdmission(entry, "c1", "user-1").decision, "provisional");
  assert.deepEqual(decideProvisionalTailCacheAdmission(entry, "c2", "user-1"), {
    decision: "purge",
    reason: "channel_binding_changed",
  });

  const book = createHistoryBook({ maxMessages: 5, maxChannels: 2, maxAgeMs: 60_000 });
  const row = { ...msg(5), channelId: "c1", sentAt: "2026-06-01T00:00:00Z", entityVersion: 1 };
  rebuild(book, "c1", [row], false, { contentRevision: 12 });
  edit(book, "c1", { ...row, editedAt: "2026-06-01T01:00:00Z", entityVersion: 2, body: "edited" }, 13);
  const liveEntry = buildEntry({ messages: book.messages("c1"), contentRevision: book.get("c1").contentRevision });
  assert.equal(
    decideProductTailCacheAdmission(liveEntry, { channelId: "c1", historyHeadSequence: 5, contentRevision: 13 }, "user-1").decision,
    "open",
  );
  assert.deepEqual(
    planProductTailCacheEviction(
      [
        { channelId: "hot", encodedBytes: 400, lastAccessAt: 300 },
        { channelId: "cold", encodedBytes: 500, lastAccessAt: 100 },
        { channelId: "warm", encodedBytes: 300, lastAccessAt: 200 },
      ],
      800,
    ),
    ["cold"],
  );

  // Persist queue: leading edge, background putMany, holdTimersForPostPaintFlush, purge & soft-recall
  let now = 5_000;
  let nextId = 1;
  const timers = new Map();
  const clock = {
    now: () => now,
    scheduleAfter: (run, ms) => {
      const id = nextId++;
      timers.set(id, { run, due: now + ms });
      return id;
    },
    cancelScheduled: (id) => timers.delete(id),
    runDue: () => {
      for (const [id, item] of [...timers.entries()].filter(([, x]) => x.due <= now)) {
        timers.delete(id);
        item.run();
      }
    },
  };
  const disk = new Map([["gone", buildEntry({ channelId: "gone", messages: [msg(1)], contentRevision: 1 })]]);
  const ops = [];
  let readAllDone = false;
  const store = {
    hasKnownKey: (id) => (readAllDone ? disk.has(id) : undefined),
    put: async (e) => { ops.push({ kind: "put", id: e.channelId }); disk.set(e.channelId, e); },
    putMany: async (es, dels = []) => {
      ops.push({ kind: "putMany", n: es.length });
      for (const e of es) disk.set(e.channelId, e);
      for (const id of dels) disk.delete(id);
    },
    delete: async (id) => { ops.push({ kind: "delete", id }); disk.delete(id); },
  };
  const live = new Map([["open", [msg(1)]], ["gone", [msg(1), msg(2)]], ["bg", [msg(1)]], ["empty", []]]);
  let rev = 4;
  const q = createProductTailCachePersistQueue({
    getStore: () => store,
    buildEntry: (ch) => {
      const rows = live.get(ch);
      return {
        ready: rows !== undefined,
        entry: rows && rows.length ? buildEntry({ channelId: ch, messages: rows, contentRevision: rev }) : null,
      };
    },
    debounceMs: 250,
    clock,
  });
  q.schedule("open", true);
  assert.equal(ops[0].kind, "put");
  q.schedule("gone", false);
  q.schedule("bg", false);
  live.delete("gone");
  q.purge("gone");
  q.schedule("empty", true);
  assert.equal(ops.at(-1).kind, "delete");
  readAllDone = true;
  assert.equal(q.holdTimersForPostPaintFlush(), true);
  now += 500;
  clock.runDue();
  q.flushPending();
  assert.equal(disk.has("gone"), false);
  assert.equal(disk.get("bg").appliedContentRevision, 4);

  // SharedWorkspaceBroadcast targeted reply, no self-echo, no-op fallback
  const rooms = new Map();
  class FakeBC {
    constructor(name) {
      this.name = name;
      this.listeners = new Set();
      if (!rooms.has(name)) rooms.set(name, new Set());
      rooms.get(name).add(this);
    }
    addEventListener(type, fn) {
      if (type === "message") this.listeners.add(fn);
    }
    postMessage(data) {
      for (const peer of rooms.get(this.name) ?? []) {
        for (const fn of peer.listeners) fn({ data: structuredClone(data) });
      }
    }
    close() {
      rooms.get(this.name)?.delete(this);
    }
  }
  const ns = { hubOrigin: "https://hub.example", userId: "u1", clientProfileId: "p1" };
  const [panelRx, otherRx] = [[], []];
  const card = openSharedWorkspaceBroadcast(
    ns,
    (ev) => {
      if (ev.type === "snapshot-request") {
        card.post({
          type: "snapshot-reply",
          targetSenderId: ev.senderId,
          requestId: ev.requestId,
          channel: { id: "c1", spaceId: "s1", name: "Pool", mode: "open" },
          messages: [],
          hasOlderMessages: false,
          outgoing: [],
        });
      }
    },
    FakeBC,
  );
  const panel = openSharedWorkspaceBroadcast(ns, (ev) => panelRx.push(ev), FakeBC);
  const other = openSharedWorkspaceBroadcast(ns, (ev) => otherRx.push(ev), FakeBC);
  panel.post({ type: "snapshot-request", requestId: "r1", channelId: "c1" });
  assert.equal(panelRx[0].type, "snapshot-reply");
  assert.equal(otherRx.some((e) => e.type === "snapshot-reply"), false);
  card.close();
  panel.close();
  other.close();
  const noop = openSharedWorkspaceBroadcast(ns, () => assert.fail("unexpected"), undefined);
  noop.post({ type: "channel-delete", channelId: "c1" });
  noop.close();
});

function createFakeIndexedDB() {
  const databases = new Map();
  let failOpen = false;
  let failNextTx = false;

  const makeReq = (executor) => {
    const req = { result: undefined, error: null, onsuccess: null, onerror: null };
    queueMicrotask(() => {
      try {
        req.result = executor();
        req.onsuccess?.();
      } catch (err) {
        req.error = err;
        req.onerror?.();
      }
    });
    return req;
  };

  const open = (name) => {
    const req = { result: undefined, error: null, onupgradeneeded: null, onsuccess: null, onerror: null };
    queueMicrotask(() => {
      if (failOpen) {
        req.error = new Error("open failed");
        req.onerror?.();
        return;
      }
      let stores = databases.get(name);
      const isNew = !stores;
      if (!stores) {
        stores = new Map();
        databases.set(name, stores);
      }
      const db = {
        closed: false,
        objectStoreNames: { contains: (storeName) => stores.has(storeName) },
        createObjectStore(storeName, opts = {}) {
          const map = new Map();
          stores.set(storeName, { keyPath: opts.keyPath, map });
          return map;
        },
        transaction(names) {
          const storeList = Array.isArray(names) ? names : [names];
          const shouldFail = failNextTx;
          failNextTx = false;
          const tx = { error: null, oncomplete: null, onerror: null, onabort: null };
          let doneHandle = null;
          const scheduleDone = () => {
            if (doneHandle !== null) clearImmediate(doneHandle);
            doneHandle = setImmediate(() => {
              doneHandle = null;
              if (shouldFail) {
                tx.error = new Error("tx failed");
                tx.onerror?.();
              } else {
                tx.oncomplete?.();
              }
            });
          };
          tx.objectStore = (storeName) => {
            if (!storeList.includes(storeName) || !stores.has(storeName)) {
              throw new Error(`Unknown store: ${storeName}`);
            }
            const { keyPath, map } = stores.get(storeName);
            const runOrFail = (fn) => {
              scheduleDone();
              return makeReq(() => {
                if (shouldFail) throw new Error("request failed");
                scheduleDone();
                return fn();
              });
            };
            return {
              get: (k) => runOrFail(() => structuredClone(map.get(k))),
              getAll: () => runOrFail(() => [...map.values()].map((v) => structuredClone(v))),
              getAllKeys: () => runOrFail(() => [...map.keys()]),
              count: () => runOrFail(() => map.size),
              put: (val) => runOrFail(() => { map.set(val[keyPath], structuredClone(val)); }),
              delete: (k) => runOrFail(() => { map.delete(k); }),
              clear: () => runOrFail(() => { map.clear(); }),
            };
          };
          scheduleDone();
          return tx;
        },
        close() {
          this.closed = true;
        },
      };
      req.result = db;
      if (isNew) req.onupgradeneeded?.();
      req.onsuccess?.();
    });
    return req;
  };

  return {
    indexedDB: { open },
    databases,
    setFailOpen: (v) => { failOpen = v; },
    setFailNextTx: (v) => { failNextTx = v; },
  };
}

test("ProductTailCacheStore persists tails, catalogs, pages, mirrors, eviction, and purges", async (t) => {
  const storage = createMemoryStorage();
  const idb = createFakeIndexedDB();
  const scheduledTimers = [];
  const restore = patchGlobals({
    indexedDB: undefined,
    window: { localStorage: storage },
    setTimeout: (fn) => {
      scheduledTimers.push(fn);
      return scheduledTimers.length;
    },
    clearTimeout: () => {},
  });
  t.after(restore);

  const ns = { hubOrigin: "https://hub.example", userId: "user-1", clientProfileId: "prof-1" };
  assert.equal(await ProductTailCacheStore.open(ns), null);

  globalThis.indexedDB = idb.indexedDB;
  idb.setFailOpen(true);
  assert.equal(await ProductTailCacheStore.open(ns), null);
  idb.setFailOpen(false);

  const store = await ProductTailCacheStore.open(ns);
  assert.ok(store);
  assert.equal(store.hasKnownKey("c1"), undefined);
  assert.equal(await store.read(""), null);
  assert.equal(await store.read("missing"), null);

  // Put tail entries + startup mirror LRU (>4 channels) + oversized mirror skip + bundle mirror guard.
  for (let i = 1; i <= 5; i += 1) {
    await store.put(buildEntry({ channelId: `c${i}`, lastAccessAt: i * 100, cachedAt: i * 100 }));
  }
  assert.equal(ProductTailCacheStore.readSyncStartupTail("user-1", "c5")?.channelId, "c5");
  assert.equal(ProductTailCacheStore.readSyncStartupTail("user-1", "c1"), null);
  ProductTailCacheStore.deleteSyncStartupTail("user-1", "c5");
  assert.equal(ProductTailCacheStore.readSyncStartupTail("user-1", "c5"), null);

  // Open bundle with pageDocIds is never served from sync startup tail mirror.
  await store.put(buildEntry({
    channelId: "c-bundle",
    openBundle: {
      spaceId: "s1",
      contentRevision: 12,
      tailSequence: 4,
      pageDocIds: ["p1"],
      pageRevisionRefs: [],
    },
  }));
  assert.equal(ProductTailCacheStore.readSyncStartupTail("user-1", "c-bundle"), null);

  // Corrupt startup tail mirror is purged on read.
  storage.setItem("xmatrix-startup-tail-mirror:v1:user-1:bad", "{broken");
  assert.equal(ProductTailCacheStore.readSyncStartupTail("user-1", "bad"), null);
  assert.equal(storage.getItem("xmatrix-startup-tail-mirror:v1:user-1:bad"), null);

  // Stale schema & wrong-user rows are rejected and cleaned up by read() / readAll().
  const dbName = [...idb.databases.keys()][0];
  const channelsMap = idb.databases.get(dbName).get("channels").map;
  channelsMap.set("stale", { ...buildEntry({ channelId: "stale" }), schemaVersion: 1 });
  channelsMap.set("other-user", { ...buildEntry({ channelId: "other-user" }), userId: "user-2" });
  assert.equal(await store.read("stale"), null);
  const allValid = await store.readAll();
  assert.equal(store.hasKnownKey("c2"), true);
  assert.equal(allValid.some((e) => e.channelId === "other-user"), false);

  // Empty putMany is a no-op; 25 puts triggers periodic budget enforcement.
  await store.putMany([], []);
  const bulk = Array.from({ length: 25 }, (_, idx) =>
    buildEntry({ channelId: `bulk-${idx}`, lastAccessAt: idx + 1, encodedBytes: 900_000 }),
  );
  await store.putMany(bulk, ["c2"]);
  assert.equal(await store.read("c2"), null);

  // Global & Space catalogs + metadata slimming + startup catalog mirrors + space limit trim (>16).
  const makeCh = (id, spaceId, extra = {}) => ({
    id,
    spaceId,
    name: id,
    mode: "open",
    presence: { online: 3 },
    visibleHumanMemberIds: ["u1"],
    metadata: { kind: "flow", secret: "drop", ...extra },
  });
  await store.putCatalog([makeCh("c3", "s1"), makeCh("c4", "s2", { kind: undefined, secret: "only" })]);
  assert.equal(ProductTailCacheStore.lastCatalogUserId(), "user-1");
  const cat = await store.readCatalog();
  assert.equal(cat.length, 2);
  assert.equal(cat[0].presence, undefined);
  assert.deepEqual(cat[0].metadata, { kind: "flow" });
  assert.equal(cat[1].metadata, undefined);
  assert.equal(ProductTailCacheStore.readSyncStartupCatalog("user-1", "s1").length, 1);
  assert.equal(ProductTailCacheStore.readSyncStartupCatalog("user-1").length, 2);

  for (let s = 1; s <= 18; s += 1) {
    await store.putSpaceCatalog(`sp-${s}`, [makeCh(`ch-${s}`, `sp-${s}`)]);
  }
  assert.equal((await store.readSpaceCatalog("sp-18")).length, 1);
  await store.putSpaceCatalog("s1", [makeCh("c3", "s1"), makeCh("c-stay", "s1")]);
  await store.deleteCatalogChannel("c3", "s1");
  assert.deepEqual((await store.readSpaceCatalog("s1")).map((c) => c.id), ["c-stay"]);
  await store.deleteCatalogChannel("c4");
  assert.equal((await store.readCatalog()).some((c) => c.id === "c4"), false);

  // Page tree, page doc, page revisions, and open-bundle batch snapshots.
  const pageDoc = (pageId, headRevision = 2) => ({
    pageId,
    spaceId: "s1",
    title: `Page ${pageId}`,
    body: `Body ${pageId} r${headRevision}`,
    headRevision,
    updatedAt: "2026-06-01T00:00:00Z",
  });
  await store.putPageTree("s1", [{ pageId: "p1", title: "P1", headRevision: 2 }]);
  assert.equal((await store.readPageTree("s1"))?.length, 1);
  await store.putPageDoc("s1", pageDoc("p1", 2));
  assert.equal((await store.readPageDoc("s1", "p1", 2))?.pageId, "p1");
  assert.equal(await store.readPageDoc("s1", "p1", 5), null);
  await store.putPageRevision("s1", "p1", 2, "rev-2-body");
  assert.equal(await store.readPageRevision("s1", "p1", 2), "rev-2-body");
  assert.equal(await store.readPageRevision("s1", "p1", 0), null);

  await store.putPageBundleSnapshots(
    "s1",
    [pageDoc("p2", 3)],
    [{ pageId: "p2", revision: 3, page: pageDoc("p2", 3) }],
  );
  const bundle = await store.readPageBundleSnapshots("s1", ["p2"], [{ pageId: "p2", revision: 3 }], { p2: 3 });
  assert.equal(bundle.pageDocuments.p2?.headRevision, 3);
  assert.equal(bundle.pageRevisions["p2:3"]?.body, "Body p2 r3");

  await store.deletePageDoc("s1", "p1");
  assert.equal(await store.readPageDoc("s1", "p1"), null);
  await store.deletePageTree("s1");
  assert.equal(await store.readPageTree("s1"), null);

  // deleteSpaceData, clear, clearAll, clearStartupMirrors, idle eviction, and tx error degradation.
  await store.deleteSpaceData("s1");
  assert.equal((await store.readSpaceCatalog("s1")).length, 0);
  await store.clear();
  assert.equal((await store.readAll()).length, 0);

  idb.setFailNextTx(true);
  assert.equal(await store.read("c1"), null);
  idb.setFailNextTx(true);
  await store.putMany([buildEntry({ channelId: "err-1" })]);
  assert.equal(store.hasKnownKey("err-1"), undefined);

  if (scheduledTimers.length > 0) scheduledTimers[0]();
  await store.clearAll();
  ProductTailCacheStore.clearStartupMirrors();
  store.close();
  store.close();
});
