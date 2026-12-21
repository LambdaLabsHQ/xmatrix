const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  channelsToWarmHistory,
  openingWarmupCandidates,
  isCachedHistoryStaleForChannel,
  warmedHistoryWindow,
  HISTORY_WARMUP_RETRY_MS,
} = require("./channel-history-warmup.ts");

const channel = (id, spaceId = "space-a", head = 5) => ({ id, spaceId, historyHeadSequence: head });

function batch(overrides = {}) {
  return channelsToWarmHistory({
    channels: [channel("a"), channel("b"), channel("c")],
    spaceId: "space-a",
    selectedChannelId: null,
    hasCurrentHistory: () => false,
    lastAttemptAt: () => undefined,
    now: 1_000_000,
    ...overrides,
  });
}

function targets(overrides = {}) {
  return batch(overrides).map(({ id }) => id);
}

test("prioritizes search and the settled viewport once, without borrowing another Space's rows", () => {
  const input = {
    spaceId: "space-a", limit: 16,
    search: [channel("other", "space-b"), channel("match"), channel("match")],
    sidebar: [channel("above"), channel("visible"), channel("match"), channel("next")],
    first: 1, channels: [channel("recent"), channel("match")],
  };
  assert.deepEqual(openingWarmupCandidates(input).map(row => row.id), ["match", "visible", "next", "recent"]);
  const next = openingWarmupCandidates({ ...input, search: [], first: 3 });
  assert.deepEqual(next.map(row => row.id), ["next", "recent", "match"]);
  assert.deepEqual(targets({ channels: next, hasCurrentHistory: id => id === "recent", batchSize: 1 }), ["next"]);
});

test("a long sidebar cannot crowd out the catalog beyond the sixteen opening candidates", () => {
  const rows = Array.from({ length: 100 }, (_, i) => channel("flow-" + i));
  const input = { spaceId: "space-a", channels: rows, sidebar: rows, first: 70, search: [rows[98]] };
  const shortlist = openingWarmupCandidates({ ...input, limit: 16 });
  assert.deepEqual(shortlist, [rows[98], ...rows.slice(70, 85)]);
  assert.deepEqual(openingWarmupCandidates({ ...input, limit: 64 }), [...shortlist, ...rows.slice(0, 48)]);
  assert.deepEqual(openingWarmupCandidates({ ...input, limit: 0 }), []);
  assert.deepEqual(targets({ channels: shortlist, batchSize: 2, lastAttemptAt: id => id === "flow-98" ? Infinity : undefined }),
    ["flow-70", "flow-71"]);
});

test("a warm-up batch carries the requested heads and stops checking histories once full", () => {
  const checked = [];
  const channels = [channel("off", "space-b"), channel("cached"), channel("a"), { id: "b", spaceId: "space-a", messageCount: 8 }, channel("next")];
  assert.deepEqual(batch({
    channels,
    batchSize: 2,
    hasCurrentHistory: (id) => { checked.push(id); return id === "cached"; },
  }), [{ id: "a", head: 5 }, { id: "b", head: 8 }]);
  assert.deepEqual(checked, ["cached", "a", "b"]);
});

test("reads ahead the Space's most recent Channels in catalog order", () => {
  assert.deepEqual(targets(), ["a", "b", "c"]);
});

test("only the top of the Space's list is considered, so reads stay bounded", () => {
  const channels = [channel("x", "space-b"), channel("a"), channel("b"), channel("c")];
  assert.deepEqual(targets({ channels, limit: 2 }), ["a", "b"]);
  assert.deepEqual(targets({ channels, limit: 2, hasCurrentHistory: (id) => id === "a" }), ["b"]);
});

test("skips the open Channel, empty Channels, and current windows", () => {
  const channels = [channel("a"), channel("empty", "space-a", 0), { id: "unknown", spaceId: "space-a" }, channel("c")];
  assert.deepEqual(targets({ channels, selectedChannelId: "a", hasCurrentHistory: (id) => id === "c" }), []);
  assert.deepEqual(targets({ channels: [{ id: "legacy", spaceId: "space-a", messageCount: 3 }] }), ["legacy"]);
});

test("a recent attempt is not repeated until the retry window passes", () => {
  const now = 1_000_000;
  assert.deepEqual(targets({ now, lastAttemptAt: (id) => (id === "a" ? now - 1 : undefined) }), ["b", "c"]);
  assert.deepEqual(targets({ now, lastAttemptAt: () => now - HISTORY_WARMUP_RETRY_MS }), ["a", "b", "c"]);
});

test("a warmed window keeps live rows newer than its page and drops older held rows", () => {
  const row = (sequence) => ({ messageId: `m${sequence}`, sequence });
  const page = [row(4), row(5), row(6)];
  // m1 is behind a gap the page does not bridge; m7 arrived live during the read.
  assert.deepEqual(warmedHistoryWindow(page, [row(1), row(5), row(7)]).map((message) => message.messageId),
    ["m4", "m5", "m6", "m7"]);
  assert.deepEqual(warmedHistoryWindow(page, []), page);
});

test("a cached window is read again when the list shows it behind, or the socket dropped since", () => {
  const channels = [channel("a"), channel("b"), channel("c")];
  const held = { a: 5, b: 4, c: 5 };
  const contiguous = new Set(["a", "b"]);
  assert.deepEqual(targets({
    channels,
    hasCurrentHistory: (id, head) => held[id] >= head && contiguous.has(id),
  }), ["b", "c"]);
});

test("a newer head is a new read, however recent the last one", () => {
  const now = 1_000_000;
  const readAt = { a: 5, b: 4 };
  assert.deepEqual(targets({
    now,
    lastAttemptAt: (id, head) => (readAt[id] !== undefined && readAt[id] >= head ? now - 1 : undefined),
  }), ["b", "c"]);
});

test("isCachedHistoryStaleForChannel detects sequence lag, contentRevision lag, and missing revision while keeping fresh caches immediate", () => {
  const rows = [{ sequence: 56 }];
  const rev1Channel = { historyHeadSequence: 56, contentAuthority: { contentRevision: 1 } };
  const rev2Channel = { historyHeadSequence: 56, contentAuthority: { contentRevision: 2 } };
  const seq57Channel = { historyHeadSequence: 57, contentAuthority: { contentRevision: 1 } };
  assert.equal(isCachedHistoryStaleForChannel({ messages: [], historyHeadSequence: 0 }, rev1Channel), true);
  assert.equal(isCachedHistoryStaleForChannel({ messages: rows, contentRevision: 1, historyHeadSequence: 57 }, seq57Channel), false);
  // Fresh prewarm window matches head and contentRevision -> immediate 0-RTT open.
  assert.equal(isCachedHistoryStaleForChannel({ messages: rows, contentRevision: 1 }, rev1Channel), false);
  // Head sequence advanced -> stale.
  assert.equal(isCachedHistoryStaleForChannel({ messages: rows, contentRevision: 1 }, seq57Channel), true);
  // Content revision advanced (e.g. edited message) -> stale even with same sequence.
  assert.equal(isCachedHistoryStaleForChannel({ messages: rows, contentRevision: 1 }, rev2Channel), true);
  // Missing window contentRevision cannot prove it matches a known catalog revision -> stale.
  assert.equal(isCachedHistoryStaleForChannel({ messages: rows }, rev1Channel), true);
  // Catalog without contentAuthority only compares sequence.
  assert.equal(isCachedHistoryStaleForChannel({ messages: rows }, { historyHeadSequence: 56 }), false);
});

test("channelsToWarmHistory re-queues a Channel when contentRevision advances at the same head", () => {
  const channels = [
    { id: "a", spaceId: "space-a", historyHeadSequence: 10, contentAuthority: { contentRevision: 2 } },
    { id: "b", spaceId: "space-a", historyHeadSequence: 10, contentAuthority: { contentRevision: 1 } },
  ];
  const cachedRev = { a: 1, b: 1 };
  assert.deepEqual(batch({
    channels,
    hasCurrentHistory: (id, _head, rev) => cachedRev[id] >= (rev ?? 0),
  }), [{ id: "a", head: 10, contentRevision: 2 }]);
});
