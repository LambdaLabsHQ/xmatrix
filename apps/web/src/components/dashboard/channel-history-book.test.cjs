const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { snapshot, rebuild, mergePage, edit, admitted } = require("./history-input-fixtures.cjs");
const { decodeHistoryEdit, decodeHistoryHead, decodeHistorySnapshot, requireSnapshot, snapshotFields } = require("./channel-history-input.ts");
const { createHistoryBook } = require("./channel-history-book.ts");

const limits = { maxMessages: 3, maxChannels: 2, maxAgeMs: 1_000 };
const row = (channelId, sequence) => ({
  from: { kind: "user", label: "Reader", userId: "reader", email: "" }, messageId: `${channelId}-${sequence}`, channelId, sequence,
  sentAt: new Date(1_700_000_000_000 + sequence).toISOString(), body: `m${sequence}` });
const rows = (channelId, ...sequences) => sequences.map(sequence => row(channelId, sequence));

test("a write to one Channel never changes another's window", () => {
  for (const op of ["replacePage", "merge", "delete"]) {
    const book = createHistoryBook(limits, () => 0);
    book.merge("b", rows("b", 1, 2));
    const before = book.get("b");
    if (op === "delete") book.delete("a");
    else if (op === "replacePage") rebuild(book, "a", rows("a", 1), false);
    else book.merge("a", rows("a", 1));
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
  rebuild(book, "c", tail, true);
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
  rebuild(book, "c", [row("c", 92), row("c", 93), row("c", 94)], true);
  assert.deepEqual(book.get("c").olderPositionCursor, {
    beforePosition: "0000000000000000092",
    beforeMessageId: "c-92",
  });

  // 5. Sequence-trimmed disk cache (no server cursor) stays cursor-less even after unpinned compaction.
  book.pin(null);
  book.merge("disk", rows("disk", 1, 2, 3, 4, 5), true);
  assert.equal(book.get("disk").olderPositionCursor, undefined);
});

test("missing revision cannot erase a held revision and let a stale page replace it", () => {
  const book = createHistoryBook(limits, () => 0);
  rebuild(book, "c", [row("c", 13)], true, { contentRevision: 5 });
  const live = book.merge("c", [row("c", 14)]);
  assert.equal(live.contentRevision, 5);
  assert.equal(rebuild(book, "c", [], false, { historyHeadSequence: 14 }), live);
  assert.equal(rebuild(book, "c", [], false, { contentRevision: 4, historyHeadSequence: 14 }), live);
  assert.deepEqual(live.messages, rows("c", 13, 14));
});

test("compacting an unpinned window preserves contentRevision and historyHeadSequence so reopening stays fresh", () => {
  const book = createHistoryBook({ maxMessages: 3, maxChannels: 5, maxAgeMs: 60_000 }, () => 0);
  book.pin("a");
  rebuild(book, "a", rows("a", 1, 2, 3, 4, 5), false, { contentRevision: 7, historyHeadSequence: 5 });
  assert.equal(book.get("a").contentRevision, 7);
  assert.equal(book.get("a").historyHeadSequence, 5);
  // Leaving channel "a" for "b" triggers compaction on "a" (> 3 messages).
  book.pin("b");
  rebuild(book, "b", rows("b", 1), false, { contentRevision: 1, historyHeadSequence: 1 });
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
  rebuild(book, "a", [upload, row("a", 2), annotated], false, {
    historyHeadSequence: 4,
  });
  assert.deepEqual(book.messages("a"), [captioned, recalled, annotated]);
  rebuild(book, "a", [], false, { historyHeadSequence: 4, contentRevision: 5 });
  // An earlier reply racing the deletion has no tombstone to compare against.
  rebuild(book, "a", [upload], false, { historyHeadSequence: 4, contentRevision: 4 });
  assert.deepEqual(book.messages("a"), []);
});

test("a cross-tab preview cannot certify, undo or resurrect an authoritative row", () => {
  const book = createHistoryBook(limits, () => 0);
  const original = row("a", 1);
  const edited = { ...original, body: "Keep both clips", entityVersion: 4 };
  book.mergePeer("a", [original, row("a", 2)], false);
  assert.equal(book.get("a").contentRevision, undefined);
  const current = mergePage(book, "a", [edited], false, { historyHeadSequence: 2, contentRevision: 5 });
  assert.deepEqual(current.messages, [edited]);
  assert.equal(book.mergePeer("a", [original, row("a", 2)], true), current);
  assert.equal(mergePage(book, "a", [row("a", 2)], true, { contentRevision: 4 }), current);
  assert.equal(book.merge("a", [row("a", 2)], true, { sourceRevision: 4 }), current);
  assert.equal(book.merge("a", [edited], false, { sourceRevision: 6 }), current);
  assert.equal(book.hydrate(admitted("a", [original], 6)), false);
  assert.equal(book.get("a"), current);
  assert.equal(book.get("a").contentRevision, 5);
});

test("eviction, invalidation and account switches leave no free-floating applied revision", () => {
  const book = createHistoryBook({ ...limits, maxChannels: 1 }, () => 0);
  assert.equal(book.hydrate(admitted("a", rows("a", 1), 7)), true);
  book.invalidate("a");
  assert.equal(book.get("a").contentRevision, undefined);
  rebuild(book, "a", rows("a", 1), false, { contentRevision: 8 });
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
  rebuild(book, "a", [original], false, { contentRevision: 10 });
  const rollback = book.optimistic("a", original, { body: "caption" });
  assert.equal(book.snapshot("a"), undefined);
  edit(book, "a", {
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
  rebuild(book, "a", [original], false, { contentRevision: 5 });
  const seen = [];
  book.subscribe(id => seen.push([book.get(id).contentRevision, book.messages(id)[0].body]));
  const update = { ...original, entityVersion: 3, body: "caption", editedAt: "2026-07-01T01:00:00Z" };
  edit(book, "a", update, 6);
  assert.throws(() => edit(book, "a", { ...update, channelId: "b" }, 7), TypeError);
  edit(book, "a", { ...original, body: "stale" }, 7);
  assert.equal(book.get("a").contentRevision, 6);
  edit(book, "a", row("a", 9), 8);
  edit(book, "a", row("a", 9), 7);
  assert.deepEqual(seen, [[6, "caption"], [7, "caption"]]);
  book.merge("a", [{ ...row("a", 1), body: "late", editedAt: "2026-07-01T02:00:00Z" }]);
  assert.equal(book.messages("a")[0].body, "caption");
});

test("the published window and its projected messages cannot be edited in place", () => {
  const book = createHistoryBook(limits, () => 0);
  const current = rebuild(book, "a", rows("a", 1, 2), false, { contentRevision: 1 });
  assert.equal(Reflect.set(current, "contentRevision", 3), false);
  assert.equal(Reflect.set(book.messages("a")[0], "body", ""), false);
  assert.throws(() => book.messages("a").splice(0), TypeError);
  assert.deepEqual(book.messages("a"), rows("a", 1, 2));
});

test("confirming an unchanged focus head does not repaint or recreate an evicted base", () => {
  const book = createHistoryBook(limits, () => 0);
  rebuild(book, "a", rows("a", 1), false, { contentRevision: 7, historyHeadSequence: 1 });
  const heard = [];
  book.subscribe(id => heard.push(id));
  const confirm = (head, contentRevision = 7) => book.confirmHead(decodeHistoryHead({
    type: "channel_history", unchanged: true, channelId: "a", historyHeadSequence: head,
    contentAuthority: { protocolVersion: 1, contentRevision },
  }));
  confirm(1);
  confirm(9, 6);
  assert.deepEqual(heard, []);
  confirm(2);
  assert.deepEqual(heard, ["a"]);
  assert.equal(book.get("a").contentRevision, 7);
  book.delete("a");
  confirm(3);
  assert.equal(book.has("a"), false);
});

test("plain objects, copied versions and other receipt kinds cannot write even without TypeScript", () => {
  const book = createHistoryBook(limits);
  const held = rebuild(book, "a", rows("a", 1, 2), false, { contentRevision: 5 });
  const seen = [];
  book.subscribe(id => seen.push(id));
  const stale = snapshot("a", [], false, { contentRevision: 4, historyHeadSequence: 2 });
  const update = decodeHistoryEdit({
    type: "channel_message_updated", channelId: "a", message: row("a", 1),
    contentAuthority: { protocolVersion: 1, contentRevision: 6 },
  });
  const disk = admitted("b", rows("b", 1), 6);
  const forged = { ...snapshotFields(stale), contentRevision: 99 };
  assert.equal(Object.isFrozen(stale), true);
  assert.equal(Reflect.set(snapshotFields(stale), "contentRevision", 99), false);
  for (const bad of [[], { ...stale }, forged, Object.create(Object.getPrototypeOf(stale)), update, disk]) {
    assert.throws(() => book.applyPage(bad, "rebuild"), TypeError);
  }
  assert.throws(() => new stale.constructor(Symbol(), "page", forged), TypeError);
  assert.throws(() => book.applySocketUpdate(stale), TypeError);
  assert.throws(() => book.confirmHead(update), TypeError);
  assert.throws(() => book.hydrate({ ...disk, entry: disk.entry }), TypeError);
  assert.throws(() => book.hydrate(stale), TypeError);
  assert.equal(book.applyPage(stale, "rebuild"), held);
  assert.equal(book.get("a"), held);
  assert.equal(book.has("b"), false);
  assert.deepEqual(seen, []);
});

test("catalog admission cannot install incomplete or cross-channel disk rows", () => {
  const book = createHistoryBook(limits);
  for (const bad of [row("b", 2), { ...row("a", 2), body: undefined }]) {
    const admission = admitted("a", [row("a", 1), bad], 4);
    assert.equal(book.hydrate(admission), false);
    assert.equal(book.has("a"), false);
  }
});

test("a partial history response cannot be presented as a full page", () => {
  for (const query of [{ before: "x" }, { beforeSequence: 3 }, { afterSequence: 0 },
    { beforePosition: "x" }, { beforeMessageId: "m" }, { senderKind: "user" }]) {
    const partial = snapshot("a", rows("a", 1), false, { contentRevision: 6 }, query);
    assert.equal(partial, undefined);
    assert.throws(() => requireSnapshot({ snapshot: partial }), TypeError);
  }
  assert.equal(decodeHistorySnapshot("a", { unchanged: true, messages: [], hasMore: false }, {}), undefined);
  assert.throws(() => snapshot("a", rows("b", 1), false), TypeError);
});

test("a legacy read can cover only its original window and keeps appends that raced it", () => {
  const book = createHistoryBook(limits);
  rebuild(book, "a", rows("a", 1, 2), false, { contentRevision: 4 });
  const start = book.baseAtRead("a", { historyHeadSequence: 40 });
  book.merge("a", rows("a", 3));
  const input = snapshot("a", rows("a", 1), false, { contentRevision: 5 });
  for (const bad of [3, { ...start }, book.baseAtRead("b"), createHistoryBook(limits).baseAtRead("a")]) {
    assert.throws(() => book.applyPage(input, "rebuild", bad), TypeError);
  }
  book.applyPage(input, "rebuild", start);
  assert.deepEqual(book.messages("a"), rows("a", 1, 3));
  assert.equal(book.get("a").historyHeadSequence, 40, "legacy first frame can satisfy the pre-read catalog");
});
