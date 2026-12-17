const assert = require("node:assert/strict");
const test = require("node:test");
const { QueryClient, QueryObserver } = require("@tanstack/react-query");
require("./typescript-require.cjs").installTypeScriptRequire();
const { rebuild } = require("./history-input-fixtures.cjs");
const edits = require("./page-message-edits-hold.ts");
const { createHistoryBook } = require("./channel-history-book.ts");
const {
  createRecentFlowEditSyncPool,
  watchDepartedFlowEdits,
} = require("./departed-flow-edits.ts");
const {
  applyChannelOpenBundleToCaches,
  hasVerifiedOpeningPageEdits,
} = require("./channel-open-bundle-cache.ts");
const { pageApi } = require("../../lib/pages/page-client.ts");
const { xmatrixQueryKeys } = require("../../lib/query/query-keys.ts");
const { boundIdleFlowLayout } = require("../../lib/query/flow-layout-retention.ts");

function createTimedClient(t, maxChannels) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 10_000 });
  const client = new QueryClient();
  const unbind = boundIdleFlowLayout(client.getQueryCache());
  t.after(() => { unbind(); client.clear(); });
  const book = createHistoryBook({ maxChannels, maxMessages: 50, maxAgeMs: 86_400_000 });
  const write = (revision, ids = ["a"], channelId = "c") => rebuild(book, channelId, ids.map((messageId, i) => ({
    channelId, messageId, sequence: i + 1, sentAt: new Date(i).toISOString(), body: "reply", from: { kind: "agent" },
  })), false, { contentRevision: revision, historyHeadSequence: 2 });
  return { client, book, write };
}

function setup(t) {
  const { client, book, write } = createTimedClient(t, 3);
  const key = (revision, ids = ["a"]) => edits.pageEditsQueryKey("u", "c", revision, ids);
  const watch = () => watchDepartedFlowEdits(book, client, "u", "c", () => "test");
  write(1);
  const requests = [];
  let answer = 2;
  t.mock.method(edits, "readMessagePageEdits", async (channelId, ids) => {
    requests.push({ channelId, ids });
    return { edits: [], contentAuthority: { protocolVersion: 1, contentRevision: answer } };
  });
  return { client, key, requests, watch, write, answerWith: (revision) => { answer = revision; } };
}

test("a departed Flow only warms previously verified reads, coalesces pushes, and stops on navigation", async (t) => {
  const { client, key, requests, watch, write, answerWith } = setup(t);
  assert.equal(watch(), undefined);
  client.setQueryData(key(1), { contentRevision: 0, edits: [] });
  assert.equal(watch(), undefined);
  client.setQueryData(key(1), { contentRevision: 1, edits: [] });
  const stop = watch();
  write(2, ["a"], "other");
  t.mock.timers.tick(10 * 60_000);
  assert.deepEqual(requests, []);
  write(2);
  t.mock.timers.tick(100);
  write(2, ["a", "b"]);
  t.mock.timers.tick(149);
  assert.deepEqual(requests, []);
  t.mock.timers.tick(1);
  await new Promise(setImmediate);
  assert.deepEqual(requests, [{ channelId: "c", ids: ["a", "b"] }]);
  assert.deepEqual(client.getQueryData(key(2, ["a", "b"])), { contentRevision: 2, edits: [] });
  // A second distinct update can arrive after the first read already settled.
  t.mock.timers.tick(4_200);
  write(3);
  answerWith(3);
  t.mock.timers.tick(150);
  await new Promise(setImmediate);
  assert.equal(requests.length, 2);
  assert.equal(client.getQueryData(key(3)).contentRevision, 3);
  write(4);
  t.mock.timers.tick(59_999);
  assert.equal(requests.length, 2);
  answerWith(5);
  t.mock.timers.tick(1);
  await new Promise(setImmediate);
  assert.equal(requests.length, 3);
  assert.equal(client.getQueryState(key(4)), undefined, "a mismatched answer must not satisfy the visit");
  write(5);
  stop();
  t.mock.timers.tick(60_000);
  assert.equal(requests.length, 3);
});

test("joining a running prefetch sees newer revision evidence without accepting its cards", async (t) => {
  const { client, key, answerWith, watch, write } = setup(t);
  client.setQueryData(key(1), { contentRevision: 1, edits: [] });
  const stop = watch();
  write(2);
  answerWith(3);
  t.mock.timers.tick(150);
  const observer = new QueryObserver(client, { queryKey: key(2) });
  const unsubscribe = observer.subscribe(() => {});
  await new Promise(setImmediate);
  const result = observer.getCurrentResult();
  unsubscribe();
  stop();
  assert.deepEqual(result.data, { contentRevision: 3 });
  assert.equal(hasVerifiedOpeningPageEdits(client, "u", "c", 2, ["a"]), false);
  assert.equal(client.getQueryData(edits.pageEditsScopeKey("u", "c")), undefined);
});

test("a late background response cannot replace the edit scope of a newer push", async (t) => {
  const { client, book, write } = createTimedClient(t, 2);
  const key = (rev) => edits.pageEditsQueryKey("u", "c", rev, ["a"]);
  const editPrefix = xmatrixQueryKeys.domain({ userId: "u" }, "page-message-edits", ["c"]);
  const pending = [];
  t.mock.method(edits, "readMessagePageEdits", () => new Promise((resolve) => {
    pending.push((contentRevision) => resolve({ edits: [], contentAuthority: { protocolVersion: 1, contentRevision } }));
  }));
  write(1);
  client.setQueryData(key(1), { contentRevision: 1, edits: [] });
  const synced = [];
  const stop = watchDepartedFlowEdits(book, client, "u", "c", () => "test", {
    onSynced: (id) => synced.push(id),
  });
  write(2);
  t.mock.timers.tick(150);
  await client.invalidateQueries({ queryKey: editPrefix });
  write(3);
  t.mock.timers.tick(150);
  assert.equal(pending.length, 2);
  pending[1](3);
  await new Promise(setImmediate);
  pending[0](2);
  await new Promise(setImmediate);
  assert.equal(client.getQueryState(key(2)), undefined);
  assert.equal(client.getQueryData(key(3)).contentRevision, 3);
  assert.deepEqual(client.getQueryData(edits.pageEditsScopeKey("u", "c")), { revision: 3, messageIds: ["a"] });
  assert.deepEqual(synced, ["c"]);
  stop();
});

test("after the retention period a push spends no prefetch budget", (t) => {
  const { client, key, requests, watch, write } = setup(t);
  client.setQueryData(key(1), { contentRevision: 1, edits: [] });
  const stop = watch();
  t.mock.timers.tick(60 * 60_000);
  write(2);
  t.mock.timers.tick(60_000);
  stop();
  assert.deepEqual(requests, []);
});

test("recent Flow sync pool keeps multiple visited Flows warm across A -> B -> C switches, evicts oldest LRU, and prefetches missing edit revisions", async (t) => {
  const { client, book, write: writeRev } = createTimedClient(t, 6);
  const write = (channelId, revision, ids = [`${channelId}-m1`]) => writeRev(revision, ids, channelId);

  // Seed ch-a via openBundle (bundledPageEdits only) and ch-b via direct query.
  write("ch-a", 1);
  applyChannelOpenBundleToCaches(client, "u", {
    channelId: "ch-a",
    spaceId: "sp-1",
    pageEdits: { spaceId: "sp-1", messageIds: ["ch-a-m1"], edits: [] },
  }, 1);
  assert.equal(hasVerifiedOpeningPageEdits(client, "u", "ch-a", 1, ["ch-a-m1"]), true);
  assert.equal(hasVerifiedOpeningPageEdits(client, "u", "ch-a", 2, ["ch-a-m1"]), false);

  write("ch-b", 1);
  client.setQueryData(edits.pageEditsQueryKey("u", "ch-b", 1, ["ch-b-m1"]), { contentRevision: 1, edits: [] });
  write("ch-c", 1);
  client.setQueryData(edits.pageEditsQueryKey("u", "ch-c", 1, ["ch-c-m1"]), { contentRevision: 1, edits: [] });

  const editRequests = [];
  const pageReads = [];
  t.mock.method(edits, "readMessagePageEdits", async (channelId, ids) => {
    editRequests.push({ channelId, ids });
    return {
      edits: channelId === "ch-a"
        ? [{ messageId: "ch-a-m1", pageId: "p-1", title: "Spec", revisions: [{ revision: 3, basedOnRevision: 2 }] }]
        : [],
      contentAuthority: { protocolVersion: 1, contentRevision: 2 },
    };
  });
  t.mock.method(pageApi, "read", async (_spaceId, pageId, _token, revision) => {
    pageReads.push({ pageId, revision });
    return { page: { pageId, headRevision: 3, body: `rev ${revision}`, title: "Spec" } };
  });

  const synced = [];
  const pool = createRecentFlowEditSyncPool({
    book,
    client,
    userId: "u",
    token: () => "tok",
    maxFlows: 2,
    onSynced: (id) => synced.push(id),
  });
  const spaceOf = () => "sp-1";

  // Navigate ch-a -> ch-b -> ch-c: both ch-a and ch-b remain watched.
  pool.onChannelChange("ch-a", "ch-b", spaceOf);
  pool.onChannelChange("ch-b", "ch-c", spaceOf);
  assert.equal(pool.size(), 2);

  assert.equal(pool.has("ch-a"), true);
  assert.equal(pool.has("ch-c"), false);

  // Live pushes hit both ch-a and ch-b while reader is on ch-c.
  write("ch-a", 2);
  write("ch-b", 2);
  t.mock.timers.tick(150);
  await new Promise(setImmediate);
  await new Promise(setImmediate);

  assert.deepEqual(
    editRequests.map((r) => r.channelId).sort(),
    ["ch-a", "ch-b"],
  );
  assert.equal(hasVerifiedOpeningPageEdits(client, "u", "ch-a", 2, ["ch-a-m1"]), true);
  assert.equal(hasVerifiedOpeningPageEdits(client, "u", "ch-b", 2, ["ch-b-m1"]), true);
  assert.deepEqual(
    pageReads.sort((a, b) => a.revision - b.revision),
    [{ pageId: "p-1", revision: 2 }, { pageId: "p-1", revision: 3 }],
  );
  assert.equal(
    client.getQueryData(xmatrixQueryKeys.domain({ userId: "u" }, "page-document-revision-body", ["sp-1", "p-1", 3])),
    "rev 3",
  );
  assert.deepEqual(synced.sort(), ["ch-a", "ch-b"]);

  // Navigate ch-c -> ch-d (exceeding maxFlows=2): ch-a (LRU) is evicted, ch-b and ch-c remain watched.
  pool.onChannelChange("ch-c", "ch-d", spaceOf);
  assert.equal(pool.size(), 2);
  assert.equal(pool.has("ch-a"), false);
  write("ch-a", 3);
  t.mock.timers.tick(65_000);
  await new Promise(setImmediate);
  assert.equal(editRequests.filter((r) => r.channelId === "ch-a").length, 1);

  pool.dispose();
  assert.equal(pool.size(), 0);
});
