const assert = require("node:assert/strict");
const test = require("node:test");
const { QueryClient } = require("@tanstack/react-query");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();
const {
  PAGE_MESSAGE_NOTICE,
  PAGE_MESSAGE_SYNC,
  PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE,
  PAGE_SESSION_META_MAP,
  parsePageSessionNotice,
} = require("@xmatrix/protocol");
const { createChannelBlockStreamStore } = require("../components/dashboard/channel-block-stream-store.ts");
const { mergeChannelHistory } = require("../components/dashboard/channel-history.ts");
const { createHistoryBook } = require("../components/dashboard/channel-history-book.ts");
const {
  applyChannelOpenBundleToCaches,
  channelEvaluationTracesQueryKey,
  channelOutlineQueryKey,
  purgeProvisionalChannelSidecars,
} = require("../components/dashboard/channel-open-bundle-cache.ts");
const { mergeChannelListHydratedFields } = require("../components/dashboard/workspace-admin-views.tsx");
const { privateConnectorResultQueryKey } = require("./private-connector-result.ts");
const {
  CLIENT_USER_LOCAL_STORAGE_PREFIXES,
  purgeSyncClientUserStorage,
} = require("./client-persistence-registry.ts");

test("D4-F05: parsePageSessionNotice validates shared Page Yjs wire notices", () => {
  assert.equal(PAGE_MESSAGE_SYNC, 0);
  assert.equal(PAGE_MESSAGE_NOTICE, 2);
  assert.equal(PAGE_SESSION_LINEAGE_RESET_CLOSE_CODE, 4009);
  assert.equal(PAGE_SESSION_META_MAP, "__xmatrix_meta");
  assert.deepEqual(
    parsePageSessionNotice(JSON.stringify({ type: "session", docEpoch: "ep-1", headRevision: 4, canEdit: true })),
    { type: "session", docEpoch: "ep-1", headRevision: 4, canEdit: true },
  );
  assert.deepEqual(
    parsePageSessionNotice(JSON.stringify({ type: "committed", revision: 5, headRevision: 5, author: "Alice" })),
    { type: "committed", revision: 5, headRevision: 5, author: "Alice" },
  );
  assert.equal(parsePageSessionNotice("not-json"), null);
  assert.equal(parsePageSessionNotice(JSON.stringify({ type: "unknown_type" })), null);
});

test("D3-F11: equal-version tombstone terminates active stream stickily & partial echo preserves attachments", () => {
  const store = createChannelBlockStreamStore({
    schedule: (flush) => {
      flush();
      return () => {};
    },
    now: () => 1_000,
  });
  store.focus("ch-1");
  store.receive({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "blk-1",
    entityVersion: 3,
    liveRev: 5,
    status: "streaming",
    body: "Live draft text",
    since: 900,
  });
  assert.equal(store.entry("blk-1")?.status, "streaming");

  // Recall tombstone at EQUAL entityVersion (3) supersedes liveRev > 0 and installs sticky barrier.
  store.committed({
    channelId: "ch-1",
    messageId: "blk-1",
    sequence: 1,
    entityVersion: 3,
    body: "",
    sentAt: "2026-12-22T00:00:00Z",
    recalledAt: "2026-12-22T00:00:01Z",
    from: { kind: "user", id: "u1", label: "Alice" },
  });
  assert.equal(store.entry("blk-1")?.status, "abandoned");
  assert.equal(store.entry("blk-1")?.tombstoned, true);

  // Reordered late state frame at <= entityVersion cannot resurrect the tombstoned block.
  store.receive({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "blk-1",
    entityVersion: 3,
    liveRev: 9,
    status: "streaming",
    body: "Resurrected text",
    since: 900,
  });
  assert.equal(store.entry("blk-1")?.status, "abandoned");
  assert.equal(store.entry("blk-1")?.body, "");

  // Partial equal-version echo carrying `attachments: []` preserves held attachments.
  const held = [{
    channelId: "ch-1",
    messageId: "m-att",
    sequence: 2,
    entityVersion: 2,
    body: "With image",
    sentAt: "2026-12-22T00:00:00Z",
    from: { kind: "user", id: "u1", label: "Alice" },
    attachments: [{ id: "att-1", kind: "image", name: "shot.png", mimeType: "image/png" }],
  }];
  const merged = mergeChannelHistory("ch-1", held, [{
    ...held[0],
    attachments: [],
  }]);
  assert.equal(merged[0].attachments?.length, 1);
  assert.equal(merged[0].attachments?.[0]?.id, "att-1");
});

test("D3-F09 & D3-F12: HistoryBook peer-seeded window is provisional & settleFlush verifies committed body", () => {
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
  const peerWin = book.mergePeer("ch-1", [row], true);
  assert.equal(peerWin?.provisional, true);

  // Promote via authoritative merge, then verify session-wide null opId rejection settles saving flush.
  book.merge("ch-1", [row], false);
  book.recordFlush("ch-1", "m1", "edited", "original", "op-1");
  assert.equal(book.localChange("ch-1", "m1")?.status, "saving");
  book.settleFlush("ch-1", "m1", null, "temporary");
  assert.equal(book.localChange("ch-1", "m1")?.status, "failed");

  // Confirming a flush when HistoryBook window does NOT reflect the committed body marks failed/conflict instead of snapping back.
  book.recordFlush("ch-1", "m1", "unprojected text", "original", "op-2");
  book.settleFlush("ch-1", "m1", "op-2");
  assert.equal(book.localChange("ch-1", "m1")?.status, "failed");
  assert.equal(book.localChange("ch-1", "m1")?.failure, "conflict");
});

test("D3-F12: mergeChannelListHydratedFields enforces monotonic messageCount/updatedAt & shields metadata against older contentRevision", () => {
  const prior = {
    id: "ch-1",
    spaceId: "sp-1",
    name: "Renamed Channel",
    topic: "New Topic",
    mode: "open",
    messageCount: 20,
    historyHeadSequence: 20,
    updatedAt: "2026-12-22T01:00:00.000Z",
    createdAt: "2026-12-21T00:00:00.000Z",
    contentAuthority: { protocolVersion: 1, contentRevision: 10 },
  };
  const olderRevPeer = {
    id: "ch-1",
    spaceId: "sp-1",
    name: "Stale Name",
    topic: "Old Topic",
    mode: "open",
    messageCount: 18,
    historyHeadSequence: 22,
    updatedAt: "2026-12-22T00:30:00.000Z",
    createdAt: "2026-12-21T00:00:00.000Z",
    contentAuthority: { protocolVersion: 1, contentRevision: 8 },
  };
  const merged = mergeChannelListHydratedFields(prior, olderRevPeer, "partial");
  assert.equal(merged.name, "Renamed Channel");
  assert.equal(merged.topic, "New Topic");
  assert.equal(merged.contentAuthority?.contentRevision, 10);
  assert.equal(merged.historyHeadSequence, 22);
  assert.equal(merged.messageCount, 20);
  assert.equal(merged.updatedAt, "2026-12-22T01:00:00.000Z");
});

test("D3-F14: open-bundle sidecar keys are user-scoped and fully cleared by purgeProvisionalChannelSidecars", () => {
  const client = new QueryClient();
  applyChannelOpenBundleToCaches(client, "user-1", {
    channelId: "ch-1",
    spaceId: "sp-1",
    evaluationTraces: [{ id: "tr-1", messageId: "m1" }],
    outline: { entries: [{ messageId: "m1", sequence: 1, title: "Title" }] },
    pendingCrossSpaceReads: [{ id: "g1", spaceId: "sp-1", ownerUserId: "user-1" }],
    connectorActionRequests: [{ requestId: "r1", providerId: "github", actionId: "pr.create" }],
    privateConnectorResults: { m1: { status: "ok", detail: "secret" } },
  }, 5);

  assert.ok(client.getQueryData(channelEvaluationTracesQueryKey("user-1", "ch-1")));
  assert.ok(client.getQueryData(channelOutlineQueryKey("user-1", "ch-1")));
  assert.ok(client.getQueryData(privateConnectorResultQueryKey("user-1", "ch-1", "m1")));
  // Different user sees nothing.
  assert.equal(client.getQueryData(channelEvaluationTracesQueryKey("user-2", "ch-1")), undefined);
  assert.equal(client.getQueryData(channelOutlineQueryKey("user-2", "ch-1")), undefined);

  purgeProvisionalChannelSidecars(client, "user-1", "ch-1", "sp-1");
  assert.equal(client.getQueryData(channelEvaluationTracesQueryKey("user-1", "ch-1")), undefined);
  assert.equal(client.getQueryData(channelOutlineQueryKey("user-1", "ch-1")), undefined);
  assert.equal(client.getQueryData(privateConnectorResultQueryKey("user-1", "ch-1", "m1")), undefined);
  assert.equal(client.getQueryData(["cross-space-read-grant", "user-1", "sp-1", "g1"]), undefined);
  assert.equal(client.getQueryData(["channel-pending-cross-space-reads", "user-1", "ch-1"]), undefined);
  assert.equal(client.getQueryData(["connector-action-approvals", "user-1", "ch-1"]), undefined);
  client.clear();
});

test("D3-F02: purgeSyncClientUserStorage removes every registered user-scoped localStorage/sessionStorage key", () => {
  const store = new Map();
  const sess = new Map([["xmatrix:setup-intent", "1"]]);
  const makeStorage = (map) => ({
    get length() { return map.size; },
    key(index) { return Array.from(map.keys())[index] ?? null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
  });
  for (const prefix of CLIENT_USER_LOCAL_STORAGE_PREFIXES) {
    store.set(`${prefix}user-1`, "value");
  }
  const userSpaceKey = `xmatrix:user-space:${JSON.stringify(["pref", "user-1", "sp-1"])}`;
  store.set(userSpaceKey, "1");
  store.set("xmatrix-startup-catalog-mirror:v1:user-1:sp-1", "[]");
  store.set("xmatrix-startup-tail-mirror:v1:user-1:ch-1", "{}");
  store.set("xmatrix-product-tail-cache:last-catalog-user", "user-1");
  store.set("unrelated:device-theme", "dark");

  const prevWindow = globalThis.window;
  globalThis.window = {
    localStorage: makeStorage(store),
    sessionStorage: makeStorage(sess),
  };
  try {
    purgeSyncClientUserStorage("user-1");
    for (const prefix of CLIENT_USER_LOCAL_STORAGE_PREFIXES) {
      assert.equal(store.has(`${prefix}user-1`), false, `expected ${prefix}user-1 removed`);
    }
    assert.equal(store.has(userSpaceKey), false);
    assert.equal(store.has("xmatrix-startup-catalog-mirror:v1:user-1:sp-1"), false);
    assert.equal(store.has("xmatrix-startup-tail-mirror:v1:user-1:ch-1"), false);
    assert.equal(store.has("xmatrix-product-tail-cache:last-catalog-user"), false);
    assert.equal(sess.has("xmatrix:setup-intent"), false);
    assert.equal(store.get("unrelated:device-theme"), "dark");
  } finally {
    globalThis.window = prevWindow;
  }
});
