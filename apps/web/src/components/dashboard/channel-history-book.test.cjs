const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { createHistoryBook } = require("./channel-history-book.ts");

const limits = { maxMessages: 3, maxChannels: 2, maxAgeMs: 1_000 };
const row = (channelId, sequence) => ({ messageId: `${channelId}-${sequence}`, channelId, sequence,
  sentAt: new Date(1_700_000_000_000 + sequence).toISOString(), body: `m${sequence}` });
const rows = (channelId, ...sequences) => sequences.map(sequence => row(channelId, sequence));

test("a write to one Channel never changes another's window", () => {
  for (const op of ["set", "merge", "delete"]) {
    const book = createHistoryBook(limits, () => 0);
    book.set("b", rows("b", 1, 2));
    const before = book.get("b");
    if (op === "delete") book.delete("a"); else book[op]("a", rows("a", 1));
    assert.equal(book.get("b"), before, op);
  }
});

test("a window holds only its own Channel's rows, in order", () => {
  const book = createHistoryBook(limits, () => 0);
  book.set("a", [row("a", 3), row("b", 1), row("a", 1)]);
  assert.deepEqual(book.messages("a").map(m => m.sequence), [1, 3]);
});

test("merging never shrinks a window, and an identical window is the same object", () => {
  const book = createHistoryBook(limits, () => 0);
  book.set("a", rows("a", 1, 2), false);
  const merged = book.merge("a", rows("a", 2));
  assert.deepEqual(merged.messages.map(m => m.sequence), [1, 2]);
  assert.equal(book.set("a", rows("a", 1, 2), false), book.get("a"));
});

test("compaction trims and evicts other windows, never the pinned one", () => {
  let at = 0;
  const book = createHistoryBook(limits, () => at);
  book.pin("open");
  book.set("open", rows("open", 1, 2, 3, 4, 5));
  at = 10; book.set("x", rows("x", 1, 2, 3, 4));
  at = 20; book.set("y", rows("y", 1));
  at = 2_000; book.set("z", rows("z", 1));
  assert.deepEqual(book.messages("open").map(m => m.sequence), [1, 2, 3, 4, 5], "pinned stays whole");
  assert.ok(book.has("open"), "pinned stays past its age");
  assert.ok(!book.has("x") && !book.has("y"), "aged windows leave");
  assert.ok(book.has("z"));
  at = 2_001; book.set("w", rows("w", 1, 2, 3, 4));
  assert.deepEqual(book.messages("w").map(m => m.sequence), [2, 3, 4], "unpinned windows are trimmed");
  assert.equal(book.get("w").hasOlderMessages, true);
  assert.ok(!book.has("z"), "past the Channel limit the oldest unpinned window leaves");
});

test("subscribers hear which Channel changed, and nothing for an unchanged write", () => {
  const book = createHistoryBook(limits, () => 0);
  const heard = [];
  book.subscribe(id => heard.push(id));
  book.set("a", rows("a", 1));
  book.set("a", rows("a", 1));
  book.delete("a");
  book.delete("a");
  book.set("b", rows("b", 1));
  book.delete();
  assert.deepEqual(heard, ["a", "a", "b", null]);
});

test("olderPositionCursor tracks contiguous order=position pages, ignores isolated live/jump inserts, and resets on warmup replacement", () => {
  const book = createHistoryBook({ maxMessages: 4, maxChannels: 2, maxAgeMs: 10_000 }, () => 0);
  book.pin("c");

  // 1. Authoritative initial `order=position` page (#50..#52) establishes the boundary at #50.
  const tail = [row("c", 50), row("c", 51), row("c", 52)];
  book.set("c", tail, true, 0, {
    olderPositionCursor: { beforePosition: "0000000000000000050", beforeMessageId: "c-50" },
  });
  assert.deepEqual(book.get("c").olderPositionCursor, {
    beforePosition: "0000000000000000050",
    beforeMessageId: "c-50",
  });

  // 2. Live WS or afterSequence delivers #60 inserted `under:#41` (position 0000000000000000041v < 50).
  //    The row merges at document front, but olderPositionCursor MUST stay at #50 so #42..#49 are not skipped!
  const midInsert = { ...row("c", 60), position: "0000000000000000041v" };
  book.merge("c", [midInsert], true);
  assert.equal(book.messages("c")[0].messageId, "c-60");
  assert.deepEqual(book.get("c").olderPositionCursor, {
    beforePosition: "0000000000000000050",
    beforeMessageId: "c-50",
  });

  // 3. Authoritative older `order=position` page extends the boundary downward to #41.
  book.merge("c", [row("c", 41), row("c", 49)], false, {
    olderPositionCursor: { beforePosition: "0000000000000000041", beforeMessageId: "c-41" },
  });
  assert.deepEqual(book.get("c").olderPositionCursor, {
    beforePosition: "0000000000000000041",
    beforeMessageId: "c-41",
  });

  // 4. Warmup replacement discarding #41..#91 in favor of #92..#94 resets the boundary to #92.
  book.set("c", [row("c", 92), row("c", 93), row("c", 94)], true, 0, {
    olderPositionCursor: { beforePosition: "0000000000000000092", beforeMessageId: "c-92" },
    resetOlderPositionCursor: true,
  });
  assert.deepEqual(book.get("c").olderPositionCursor, {
    beforePosition: "0000000000000000092",
    beforeMessageId: "c-92",
  });

  // 5. Sequence-trimmed disk cache (no server cursor) stays cursor-less even after unpinned compaction.
  book.pin(null);
  book.set("disk", rows("disk", 1, 2, 3, 4, 5), true, 0);
  assert.equal(book.get("disk").olderPositionCursor, undefined);
});

test("contentRevision clears when an authoritative page explicitly omits revision info (null), while live writes preserve it", () => {
  const book = createHistoryBook({ maxMessages: 200, maxChannels: 5, maxAgeMs: 60_000 }, () => 0);
  book.set("c", [row("c", 13)], true, 0, { contentRevision: 1 });
  assert.equal(book.get("c").contentRevision, 1);
  // Live WS append (omits contentRevision): preserves held revision 1.
  book.set("c", [row("c", 13), row("c", 14)], true, 0);
  assert.equal(book.get("c").contentRevision, 1);
  // Authoritative older page omitting server contentAuthority (contentRevision: null): clears revision.
  book.set("c", [row("c", 1), row("c", 13), row("c", 14)], false, 0, { contentRevision: null });
  assert.equal(book.get("c").contentRevision, undefined);
});

test("compacting an unpinned window preserves contentRevision and historyHeadSequence so reopening stays fresh", () => {
  const book = createHistoryBook({ maxMessages: 3, maxChannels: 5, maxAgeMs: 60_000 }, () => 0);
  book.pin("a");
  book.set("a", rows("a", 1, 2, 3, 4, 5), false, 0, { contentRevision: 7, historyHeadSequence: 5 });
  assert.equal(book.get("a").contentRevision, 7);
  assert.equal(book.get("a").historyHeadSequence, 5);
  // Leaving channel "a" for "b" triggers compaction on "a" (> 3 messages).
  book.pin("b");
  book.set("b", rows("b", 1), false, 1, { contentRevision: 1, historyHeadSequence: 1 });
  const compactedA = book.get("a");
  assert.equal(compactedA.messages.length, 3);
  assert.equal(compactedA.contentRevision, 7);
  assert.equal(compactedA.historyHeadSequence, 5);
});

test("full refresh preserves newer edits and recalls while applying legacy changes and deletions", () => {
  const book = createHistoryBook(limits, () => 0);
  book.pin("a");
  const upload = { ...row("a", 1), entityVersion: 1, body: "![clip](attachment:1)" };
  const captioned = { ...upload, entityVersion: 2, body: upload.body + " Keep the ending" };
  const recalled = { ...row("a", 2), recalledAt: "2026-07-01T01:00:00Z", body: "" };
  book.set("a", [captioned, recalled, ...rows("a", 3, 4)], false);
  const annotated = { ...row("a", 3), body: "Revised on a legacy server" };
  book.set("a", [upload, row("a", 2), annotated], false, 0, {
    resetOlderPositionCursor: true, historyHeadSequence: 4,
  });
  assert.deepEqual(book.messages("a"), [captioned, recalled, annotated]);
  book.set("a", [], false, 0, { resetOlderPositionCursor: true, historyHeadSequence: 4, contentRevision: 5 });
  // An earlier reply racing the deletion has no tombstone to compare against.
  book.set("a", [upload], false, 0, { resetOlderPositionCursor: true, historyHeadSequence: 4, contentRevision: 4 });
  assert.deepEqual(book.messages("a"), []);
});
