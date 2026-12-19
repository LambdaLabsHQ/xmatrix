const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { ChannelHistoryPreload } = require("./channel-history-preload.ts");
const catalog = (historyHeadSequence) => () => ({ historyHeadSequence });

test("route metadata and history share an in-flight read, consumed once", async () => {
  const preload = new ChannelHistoryPreload();
  let finish;
  let reads = 0;
  const read = () => { reads++; return new Promise(resolve => { finish = resolve; }); };
  preload.start("user/token/channel/epoch", read, 100);
  preload.start("user/token/channel/epoch", read, 101);
  const pending = preload.take("user/token/channel/epoch", catalog(7), 102);
  finish({ historyHeadSequence: 7, messages: [{ sequence: 7 }] });
  assert.deepEqual(await pending, { historyHeadSequence: 7, messages: [{ sequence: 7 }] });
  assert.equal(reads, 1);
  assert.equal(await preload.take("user/token/channel/epoch", catalog(7), 103), undefined);
});

test("identity changes and cancellation never deliver a previous user's page", async () => {
  const preload = new ChannelHistoryPreload();
  let signal, finish;
  preload.start("user-a/token/channel/epoch", abort => {
    signal = abort;
    return new Promise(resolve => { finish = resolve; });
  }, 100);
  assert.equal(await preload.take("user-b/token/channel/epoch", catalog(0), 101), undefined);
  const pending = preload.take("user-a/token/channel/epoch", catalog(0), 101);
  preload.clear();
  finish({ historyHeadSequence: 5 });
  assert.equal(signal.aborted, true);
  assert.equal(await pending, undefined);
});

test("expired, failed, and behind-head speculative reads fall back to normal history", async () => {
  const preload = new ChannelHistoryPreload();
  preload.start("key", async () => ({ historyHeadSequence: 4, messages: [{ sequence: 4 }] }), 100);
  assert.equal(await preload.take("key", catalog(5), 101), undefined);
  preload.start("key", async () => { throw new Error("revoked"); }, 100);
  assert.equal(await preload.take("key", catalog(0), 101), undefined);
  preload.start("key", async () => ({ historyHeadSequence: 9 }), 100);
  assert.equal(await preload.take("key", catalog(0), 15_101), undefined);
});

test("a revision change while awaiting hover rejects an equal-head page, and a current position tail is consumed once", async () => {
  const preload = new ChannelHistoryPreload();
  let revision = 1;
  const readCatalog = () => ({ lastMessageSequence: 7, contentAuthority: { contentRevision: revision } });
  const page = { messages: [{ sequence: 7 }], contentRevision: 1 };
  preload.start("key", async () => page);
  const pending = preload.take("key", readCatalog);
  revision = 2;
  assert.equal(await pending, undefined);
  const current = { ...page, contentRevision: 2 };
  preload.start("key", async () => current);
  assert.deepEqual(await preload.take("key", readCatalog), current);
});

test("hovering another row cannot discard the in-flight page the selected Channel is using", async () => {
  const preload = new ChannelHistoryPreload();
  const first = { messages: [{ sequence: 7 }] };
  const second = { messages: [{ sequence: 8 }] };
  let resolveFirst;
  let aborted = false;
  preload.start("selected", signal => new Promise(resolve => {
    signal.addEventListener("abort", () => { aborted = true; });
    resolveFirst = resolve;
  }));
  const opening = preload.take("selected", catalog(7));
  preload.start("hover", async () => second);
  resolveFirst(first);
  assert.equal(await opening, first);
  assert.equal(aborted, false);
  assert.equal(await preload.take("hover", catalog(8)), second);
});

test("has() reflects an active opening preload and concurrent take() joins the same in-flight promise", async () => {
  const preload = new ChannelHistoryPreload();
  const page = { messages: [{ sequence: 10 }], contentRevision: 3 };
  let resolveRead;
  let reads = 0;
  let aborted = false;
  preload.start("selected", (signal) => {
    reads += 1;
    signal.addEventListener("abort", () => { aborted = true; });
    return new Promise((resolve) => { resolveRead = resolve; });
  }, 100);
  assert.equal(preload.has("selected", 101), true);
  const firstClaim = preload.take("selected", catalog(10), 102);
  assert.equal(preload.has("selected", 103), true, "stays visible while promoted opening read is in flight");
  const secondClaim = preload.take("selected", catalog(10), 104);
  preload.start("hover-other", async () => ({ messages: [{ sequence: 1 }] }), 105);
  assert.equal(aborted, false, "hovering another channel cannot cancel the promoted opening preload");
  resolveRead(page);
  assert.deepEqual(await Promise.all([firstClaim, secondClaim]), [page, page]);
  assert.equal(reads, 1);
  assert.equal(preload.has("selected", 106), false);
  assert.equal(await preload.take("selected", catalog(10), 107), undefined);
});

test("the first frame previews a settled preload and the entry read claims it exactly once", async () => {
  const preload = new ChannelHistoryPreload();
  const page = { historyHeadSequence: 12, contentRevision: 4, messages: [{ sequence: 12 }] };
  let finish;
  preload.start("ready-key", () => new Promise((resolve) => { finish = resolve; }), 100);
  assert.equal(preload.peekResolved("ready-key", catalog(12), 101), undefined, "in-flight preload is not yet synchronously resolved");
  assert.equal(preload.has("ready-key", 101), true);
  finish(page);
  await Promise.resolve();
  assert.deepEqual(preload.peekResolved("ready-key", catalog(12), 102), page);
  assert.equal(preload.has("ready-key", 102), true);
  assert.equal(preload.peekResolved("ready-key", catalog(13), 102), undefined);
  assert.deepEqual(await preload.take("ready-key", catalog(12), 102), page);
  assert.equal(preload.has("ready-key", 102), false);
  assert.equal(preload.peekResolved("ready-key", catalog(12), 103), undefined);
});

test("a retiring sidebar lane cannot clear or deliver into a replacement session", async () => {
  const preload = new ChannelHistoryPreload();
  const oldRead = Promise.withResolvers();
  const newRead = Promise.withResolvers();
  const key = "user/token/channel";
  const oldLane = preload.warm(key, () => oldRead.promise);
  preload.clear();
  const newLane = preload.warm(key, () => newRead.promise);
  oldRead.resolve({ messages: [{ sequence: 1 }] });
  assert.equal(await oldLane, undefined);
  assert.equal(preload.isWarming(key), true);
  const fresh = { messages: [{ sequence: 2 }] };
  newRead.resolve(fresh);
  assert.equal(await newLane, fresh);
  assert.equal(preload.isWarming(key), false);
});
