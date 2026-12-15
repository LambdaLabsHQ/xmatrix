const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { createHistoryBook } = require("./channel-history-book.ts");

const limits = { maxMessages: 3, maxChannels: 2, maxAgeMs: 1_000 };
const row = (channelId, sequence) => ({ messageId: `${channelId}-${sequence}`, channelId, sequence,
  sentAt: new Date(1_700_000_000_000 + sequence).toISOString(), body: `m${sequence}` });
const rows = (channelId, ...sequences) => sequences.map(sequence => row(channelId, sequence));

test("a write to one Channel never changes another's window", () => {
  for (const op of ["replacePage", "merge", "delete"]) {
    const book = createHistoryBook(limits, () => 0);
    book.merge("b", rows("b", 1, 2));
    const before = book.get("b");
    if (op === "delete") book.delete("a"); else book[op]("a", rows("a", 1), false, {});
    assert.equal(book.get("b"), before, op);
  }
});

test("a window holds only its own Channel's rows, in order", () => {
  const book = createHistoryBook(limits, () => 0);
  book.merge("a", [row("a", 3), row("b", 1), row("a", 1)]);
  assert.deepEqual(book.messages("a").map(m => m.sequence), [1, 3]);
});

test("merging never shrinks a window, and an identical window is the same object", () => {
  const book = createHistoryBook(limits, () => 0);
  book.merge("a", rows("a", 1, 2), false);
  const merged = book.merge("a", rows("a", 2));
  assert.deepEqual(merged.messages.map(m => m.sequence), [1, 2]);
  assert.equal(book.merge("a", rows("a", 1, 2), false), book.get("a"));
});

test("compaction trims and evicts other windows, never the pinned one", () => {
  let at = 0;
  const book = createHistoryBook(limits, () => at);
  book.pin("open");
  book.merge("open", rows("open", 1, 2, 3, 4, 5));
  at = 10; book.merge("x", rows("x", 1, 2, 3, 4));
  at = 20; book.merge("y", rows("y", 1));
  at = 2_000; book.merge("z", rows("z", 1));
  assert.deepEqual(book.messages("open").map(m => m.sequence), [1, 2, 3, 4, 5], "pinned stays whole");
  assert.ok(book.has("open"), "pinned stays past its age");
  assert.ok(!book.has("x") && !book.has("y"), "aged windows leave");
  assert.ok(book.has("z"));
  at = 2_001; book.merge("w", rows("w", 1, 2, 3, 4));
  assert.deepEqual(book.messages("w").map(m => m.sequence), [2, 3, 4], "unpinned windows are trimmed");
  assert.equal(book.get("w").hasOlderMessages, true);
  assert.ok(!book.has("z"), "past the Channel limit the oldest unpinned window leaves");
});

test("subscribers hear which Channel changed, and nothing for an unchanged write", () => {
  const book = createHistoryBook(limits, () => 0);
  const heard = [];
  book.subscribe(id => heard.push(id));
  book.merge("a", rows("a", 1));
  book.merge("a", rows("a", 1));
  book.delete("a");
  book.delete("a");
  book.merge("b", rows("b", 1));
  book.delete();
  assert.deepEqual(heard, ["a", "a", "b", null]);
});

test("olderPositionCursor tracks contiguous order=position pages, ignores isolated live/jump inserts, and resets on warmup replacement", () => {
  const book = createHistoryBook({ maxMessages: 4, maxChannels: 2, maxAgeMs: 10_000 }, () => 0);
  book.pin("c");

  // 1. Authoritative initial `order=position` page (#50..#52) establishes the boundary at #50.
  const tail = [row("c", 50), row("c", 51), row("c", 52)];
  book.replacePage("c", tail, true, {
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
  book.replacePage("c", [row("c", 92), row("c", 93), row("c", 94)], true, {
    olderPositionCursor: { beforePosition: "0000000000000000092", beforeMessageId: "c-92" },
  });
  assert.deepEqual(book.get("c").olderPositionCursor, {
    beforePosition: "0000000000000000092",
    beforeMessageId: "c-92",
  });

  // 5. Sequence-trimmed disk cache (no server cursor) stays cursor-less even after unpinned compaction.
  book.pin(null);
  book.merge("disk", rows("disk", 1, 2, 3, 4, 5), true);
  assert.equal(book.get("disk").olderPositionCursor, undefined);
});

test("contentRevision clears when an authoritative page explicitly omits revision info (null), while live writes preserve it", () => {
  const book = createHistoryBook({ maxMessages: 200, maxChannels: 5, maxAgeMs: 60_000 }, () => 0);
  book.replacePage("c", [row("c", 13)], true, { contentRevision: 1 });
  assert.equal(book.get("c").contentRevision, 1);
  // Live WS append (omits contentRevision): preserves held revision 1.
  book.merge("c", [row("c", 13), row("c", 14)], true);
  assert.equal(book.get("c").contentRevision, 1);
  // Authoritative older page omitting server contentAuthority (contentRevision: null): clears revision.
  book.replacePage("c", [row("c", 1), row("c", 13), row("c", 14)], false, { contentRevision: null });
  assert.equal(book.get("c").contentRevision, undefined);
});

test("compacting an unpinned window preserves contentRevision and historyHeadSequence so reopening stays fresh", () => {
  const book = createHistoryBook({ maxMessages: 3, maxChannels: 5, maxAgeMs: 60_000 }, () => 0);
  book.pin("a");
  book.replacePage("a", rows("a", 1, 2, 3, 4, 5), false, { contentRevision: 7, historyHeadSequence: 5 });
  assert.equal(book.get("a").contentRevision, 7);
  assert.equal(book.get("a").historyHeadSequence, 5);
  // Leaving channel "a" for "b" triggers compaction on "a" (> 3 messages).
  book.pin("b");
  book.replacePage("b", rows("b", 1), false, { contentRevision: 1, historyHeadSequence: 1 });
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
  book.merge("a", [captioned, recalled, ...rows("a", 3, 4)], false);
  const annotated = { ...row("a", 3), body: "Revised on a legacy server" };
  book.replacePage("a", [upload, row("a", 2), annotated], false, {
    historyHeadSequence: 4,
  });
  assert.deepEqual(book.messages("a"), [captioned, recalled, annotated]);
  book.replacePage("a", [], false, { historyHeadSequence: 4, contentRevision: 5 });
  // An earlier reply racing the deletion has no tombstone to compare against.
  book.replacePage("a", [upload], false, { historyHeadSequence: 4, contentRevision: 4 });
  assert.deepEqual(book.messages("a"), []);
});

test("a cross-tab preview cannot certify, undo or resurrect an authoritative row", () => {
  const book = createHistoryBook(limits, () => 0);
  const original = row("a", 1);
  const edited = { ...original, body: "Keep both clips", entityVersion: 4 };
  book.mergePeer("a", [original, row("a", 2)], false);
  assert.equal(book.get("a").contentRevision, undefined);
  const current = book.mergePage("a", [edited], false, { historyHeadSequence: 2, contentRevision: 5 });
  assert.deepEqual(current.messages, [edited]);
  assert.equal(book.mergePeer("a", [original, row("a", 2)], true), current);
  assert.equal(book.mergePage("a", [row("a", 2)], true, { contentRevision: 4 }), current);
  assert.equal(book.merge("a", [row("a", 2)], true, { sourceRevision: 4 }), current);
  assert.equal(book.merge("a", [edited], false, { sourceRevision: 6 }), current);
  assert.equal(book.hydrate("a", [original], false, 0, { contentRevision: 6 }), false);
  assert.equal(book.get("a"), current);
  assert.equal(book.get("a").contentRevision, 5);
});

test("eviction, invalidation and account switches leave no free-floating applied revision", () => {
  const book = createHistoryBook({ ...limits, maxChannels: 1 }, () => 0);
  assert.equal(book.hydrate("a", rows("a", 1), false, 0, { contentRevision: 7 }), true);
  book.invalidate("a");
  assert.equal(book.get("a").contentRevision, undefined);
  book.replacePage("a", rows("a", 1), false, { contentRevision: 8 });
  book.pin("b");
  book.merge("b", rows("b", 1));
  assert.equal(book.get("a"), undefined);
  book.delete();
  book.merge("a", rows("a", 1), false, { contentRevision: 99 });
  assert.equal(book.get("a").contentRevision, undefined);
  assert.equal(book.set, undefined);
});

test("a failed optimistic edit or recall can only roll back its own pending row", () => {
  const book = createHistoryBook(limits, () => 0);
  const original = { ...row("a", 1), entityVersion: 1 };
  book.replacePage("a", [original], false, { contentRevision: 10 });
  const rollback = book.optimistic("a", original, { body: "caption" });
  assert.equal(book.snapshot("a"), undefined);
  book.applySocketUpdate("a", {
    ...original, body: "caption", entityVersion: 2, editedAt: "2026-07-02T02:00:00Z",
  }, 11);
  rollback();
  const confirmed = book.snapshot("a").messages[0];
  assert.equal(confirmed.body, "caption");
  assert.equal(confirmed.entityVersion, 2);
  const undoRecall = book.optimistic("a", confirmed, { body: "", recalledAt: "2026-07-02T03:00:00Z" });
  book.merge("a", rows("a", 2));
  undoRecall();
  assert.deepEqual(book.snapshot("a").messages, [confirmed, row("a", 2)]);
  assert.equal(book.get("a").contentRevision, 11);
});

test("a single book notification exposes a contiguous revision and edit together, never a gap", () => {
  const book = createHistoryBook(limits, () => 0);
  const original = { ...row("a", 1), entityVersion: 2 };
  book.replacePage("a", [original], false, { contentRevision: 5 });
  const seen = [];
  book.subscribe(id => seen.push([book.get(id).contentRevision, book.messages(id)[0].body]));
  const edit = { ...original, entityVersion: 3, body: "caption", editedAt: "2026-07-01T01:00:00Z" };
  book.applySocketUpdate("a", edit, 6);
  book.applySocketUpdate("a", { ...edit, channelId: "b" }, 7);
  book.applySocketUpdate("a", { ...original, body: "stale" }, 7);
  assert.equal(book.get("a").contentRevision, 6);
  book.applySocketUpdate("a", row("a", 9), 8);
  book.applySocketUpdate("a", row("a", 9), 7);
  assert.deepEqual(seen, [[6, "caption"], [7, "caption"]]);
  book.merge("a", [{ ...row("a", 1), body: "late", editedAt: "2026-07-01T02:00:00Z" }]);
  assert.equal(book.messages("a")[0].body, "caption");
});

test("the published window and its projected messages cannot be edited in place", () => {
  const book = createHistoryBook(limits, () => 0);
  const current = book.replacePage("a", rows("a", 1, 2), false, { contentRevision: 1 });
  assert.equal(Reflect.set(current, "contentRevision", 3), false);
  assert.equal(Reflect.set(book.messages("a")[0], "body", ""), false);
  assert.throws(() => book.messages("a").splice(0), TypeError);
  assert.deepEqual(book.messages("a"), rows("a", 1, 2));
});

test("confirming an unchanged focus head does not repaint or recreate an evicted base", () => {
  const book = createHistoryBook(limits, () => 0);
  book.replacePage("a", rows("a", 1), false, { contentRevision: 7, historyHeadSequence: 1 });
  const heard = [];
  book.subscribe(id => heard.push(id));
  book.confirmHead("a", 1);
  assert.deepEqual(heard, []);
  book.confirmHead("a", 2);
  assert.deepEqual(heard, ["a"]);
  assert.equal(book.get("a").contentRevision, 7);
  book.delete("a");
  book.confirmHead("a", 3);
  assert.equal(book.has("a"), false);
});
