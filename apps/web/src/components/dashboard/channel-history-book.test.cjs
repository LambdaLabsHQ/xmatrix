const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { snapshot, rebuild, mergePage, edit: socketEdit, admitted } = require("./history-input-fixtures.cjs");
const { decodeHistoryRemoval, decodeHistoryEdit, decodeHistoryHead, decodeHistorySnapshot, requireSnapshot, snapshotFields } = require("./channel-history-input.ts");
const { createHistoryBook, historyRevisionFloor } = require("./channel-history-book.ts");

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

const removal = (id, sequence, contentRevision) => decodeHistoryRemoval({
  type: "channel_message_updated", channelId: id,
  message: { ...row(id, sequence), deletedAt: "2026-07-01T04:00:00Z" },
  contentAuthority: { protocolVersion: 1, contentRevision },
});

test("invalidation suspends certification without forgetting the minimum replacement revision", () => {
  const book = createHistoryBook(limits);
  rebuild(book, "a", rows("a", 1, 2, 3), false, { contentRevision: 5 });
  book.invalidate("a", removal("a", 2, 7));
  book.invalidate("a");
  const base = book.baseAtRead("a");
  assert.equal(base.acceptsDelta({ contentRevision: 7 }), false);
  book.merge("a", rows("a", 4, 5)); // compaction and live appends must retain the bound
  const pending = book.get("a");
  assert.equal(pending.contentRevision, undefined);
  assert.equal(pending.pendingRevision, 7);
  assert.deepEqual(pending.messages.map(m => m.sequence), [3, 4, 5]);
  for (const revision of [undefined, 5, 6]) {
    const page = snapshot("a", rows("a", 1, 2), false, { contentRevision: revision, historyHeadSequence: 5 });
    assert.equal(book.applyPage(page, "rebuild"), pending);
    assert.equal(book.applyPage(page, "merge"), pending);
    assert.equal(book.warmPage(page), false);
  }
  book.invalidate("a", removal("a", 3, 6));
  assert.equal(book.get("a"), pending);
  assert.equal(book.merge("a", rows("a", 2), false, { sourceRevision: 6 }), pending);
  const fresh = rebuild(book, "a", rows("a", 4, 5), false, { contentRevision: 7 });
  assert.equal(fresh.pendingRevision, undefined);
  assert.equal(fresh.contentRevision, 7);
  assert.deepEqual(fresh.messages.map(m => m.sequence), [4, 5]);
  assert.equal(book.baseAtRead("a").acceptsDelta({ contentRevision: 7 }), true);
});

test("only a matching deletion receipt may withdraw a row, including on legacy windows", () => {
  const book = createHistoryBook(limits);
  const current = book.merge("a", rows("a", 1, 2));
  assert.throws(() => book.invalidate("a", "a-1"), TypeError);
  assert.throws(() => book.invalidate("a", removal("b", 1, 2)), TypeError);
  assert.throws(() => book.invalidate("a", { ...removal("a", 1, 2) }), TypeError);
  assert.throws(() => decodeHistoryRemoval({ type: "channel_message_updated", channelId: "a", message: row("a", 1) }), TypeError);
  assert.equal(book.get("a"), current);
  book.invalidate("a", removal("a", 1, 0));
  assert.equal(book.get("a").pendingRevision, 0);
  assert.equal(rebuild(book, "a", [], false).messages[0].sequence, 2);
  book.delete("a");
  assert.equal(rebuild(book, "a", rows("a", 3), false).messages[0].sequence, 3);
  book.invalidate("a");
  assert.equal(rebuild(book, "a", rows("a", 4), false, { historyHeadSequence: 4 }).messages[0].sequence, 4);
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

const edit = (row, body, extra = {}) => ({
  channelId: row.channelId, messageId: row.messageId, baseBody: row.body, body, ...extra,
});

test("a failed recall stays removed until the reader undoes it, revealing the latest remote edit", () => {
  const book = createHistoryBook(limits, () => 0);
  const original = { ...row("a", 1), entityVersion: 1 };
  rebuild(book, "a", [original], false, { contentRevision: 10 });
  const recall = book.beginChange(edit(original, "", { recalledAt: "2026-07-02T03:00:00Z" }));
  const updated = { ...original, entityVersion: 2, body: "remote", editedAt: "2026-07-02T03:01:00Z" };
  socketEdit(book, "a", updated, 11);
  book.merge("a", rows("a", 2));
  recall.fail();
  const change = book.localChange("a", original.messageId);
  assert.equal(change.status, "failed");
  assert.equal(book.document("a").messages[0].body, "");
  assert.equal(book.document("a").messages[0].recalledAt, change.recalledAt);
  book.discardChange(change);
  assert.deepEqual(book.document("a").messages.map(m => [m.body, m.previousBody]), [["remote", "m1"], ["m2", undefined]]);
  assert.equal(book.get("a").contentRevision, 11);
});

test("a single book notification exposes a contiguous revision and edit together, never a gap", () => {
  const book = createHistoryBook(limits, () => 0);
  const original = { ...row("a", 1), entityVersion: 2 };
  rebuild(book, "a", [original], false, { contentRevision: 5 });
  const seen = [];
  book.subscribe(id => seen.push([book.get(id).contentRevision, book.messages(id)[0].body]));
  const update = { ...original, entityVersion: 3, body: "caption", editedAt: "2026-07-01T01:00:00Z" };
  socketEdit(book, "a", update, 6);
  assert.throws(() => socketEdit(book, "a", { ...update, channelId: "b" }, 7), TypeError);
  socketEdit(book, "a", { ...original, body: "stale" }, 7);
  assert.equal(book.get("a").contentRevision, 6);
  socketEdit(book, "a", row("a", 9), 8);
  socketEdit(book, "a", row("a", 9), 7);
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
    assert.throws(() => book.warmPage(bad), TypeError);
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

test("a command answer during an edit preserves the words and files without publishing them to peers", () => {
  const { commandResultHistoryMessage } = require("./channel-history.ts");
  const book = createHistoryBook(limits, () => 0);
  const base = { ...row("a", 1), entityVersion: 1, attachments: [{ id: "saved" }] };
  rebuild(book, "a", [base], false, { contentRevision: 7 });
  const saving = book.beginChange(edit(base, "draft", { addedFiles: [{ id: "pending" }] }));
  const controls = [{ kind: "effort", target: "agent", status: "switched", selected: "max" }];
  book.merge("a", [commandResultHistoryMessage(book.messages("a"), {
    messageId: base.messageId, annotationId: "control", payload: { controls },
  })]);
  saving.fail();
  const annotated = { ...base, commandResult: { controls } };
  assert.deepEqual(book.snapshot("a").messages, [annotated]);
  assert.deepEqual(book.document("a").messages, [{
    ...annotated, body: "draft", attachments: [{ id: "saved" }, { id: "pending" }],
  }]);
});

test("neither delivery order, background reads nor a failed retry can undo a newer user intent", () => {
  for (const lateFirst of [true, false]) {
    for (const read of ["replacePage", "mergePage", "mergePeer", "merge"]) {
      const book = createHistoryBook(limits, () => 0);
      const base = { ...row("a", 1), entityVersion: 2 };
      const held = rebuild(book, "a", [base], false, { contentRevision: 7 });
      const first = book.beginChange(edit(base, "first"));
      const second = book.beginChange(edit(base, "latest"));
      const observed = [];
      book.subscribe(() => observed.push(book.document("a").messages[0].body));
      if (!lateFirst) first.fail();
      if (read === "replacePage") rebuild(book, "a", [base], false, { contentRevision: 7 });
      else if (read === "mergePage") mergePage(book, "a", [base], false, { contentRevision: 7 });
      else book[read]("a", [base], false);
      second.fail();
      if (lateFirst) first.acknowledge();
      assert.equal(book.snapshot("a"), held);
      const failed = book.localChange("a", base.messageId);
      assert.equal(failed.status, "failed");
      const retry = book.beginChange(failed);
      book.discardChange(failed);
      second.fail();
      assert.equal(retry.current(), true);
      book.merge("a", [{ ...base, entityVersion: 3, body: "latest" }]);
      retry.acknowledge();
      assert.equal(book.hasLocalChanges(), false);
      assert.equal(book.document("a"), book.snapshot("a"));
      assert.ok(observed.length >= 3 && observed.every(body => body === "latest"), read);
    }
  }
});

test("a deliberate empty caption survives tail replacement, eviction and tab reload, isolated by account", () => {
  const data = new Map();
  const storage = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
  const open = accountId => createHistoryBook({ ...limits, maxChannels: 1, accountId, storage }, () => 0);
  const book = open("me");
  const base = { ...row("a", 1), attachments: [{ id: "clip" }] };
  rebuild(book, "a", [base], false, { contentRevision: 7 });
  book.beginChange(edit(base, "")).fail();
  rebuild(book, "a", rows("a", 2, 3), true, { contentRevision: 8 });
  assert.equal(book.document("a").messages[0].body, "");
  book.pin("b");
  book.merge("b", rows("b", 1));
  assert.equal(book.has("a"), false);
  for (const [opened, body] of [[book, ""], [open("me"), ""], [open("someone-else"), "m1"]]) {
    opened.pin("a");
    assert.equal(opened.document("a"), undefined, "no document without a readable base");
    opened.hydrate(admitted("a", [base], 8));
    const current = opened.document("a");
    assert.equal(opened.document("a"), current);
    assert.deepEqual(current.messages, [{ ...base, body }]);
    assert.equal(opened.snapshot("a").messages[0].body, "m1");
  }
  assert.equal(open("me").localChange("a", base.messageId).status, "failed");
  assert.equal(open("someone-else").hasLocalChanges(), false);
});

test("background bundles only fill gaps at an identical revision and never certify another head", () => {
  const book = createHistoryBook(limits);
  const current = { ...row("a", 3), body: "live" };
  assert.equal(book.warmPage(snapshot("a", [current], true, { contentRevision: 5, historyHeadSequence: 3 })), true);
  const before = book.get("a");
  for (const contentRevision of [undefined, null, 4, 6]) {
    assert.equal(book.warmPage(snapshot("a", rows("a", 1, 2, 3), false, { contentRevision })), false);
    assert.equal(book.get("a"), before);
  }
  assert.equal(book.warmPage(snapshot("a", rows("a", 1, 2), false, { contentRevision: 5 })), false);
  assert.equal(book.warmPage(snapshot("a", rows("a", 1, 2, 3), false, { contentRevision: 5 })), true);
  assert.deepEqual(book.messages("a"), [...rows("a", 1, 2), current]);
  assert.equal(book.get("a").hasOlderMessages, false);
});

test("a pooled editor's late rejection cannot displace the next flush, retry or deliberate caption clear", () => {
  const book = createHistoryBook(limits);
  const base = { ...row("a", 1), entityVersion: 1 };
  rebuild(book, "a", [base], false, { contentRevision: 5 });
  book.recordFlush("a", base.messageId, "older", base.body, "first");
  book.recordFlush("a", base.messageId, "", base.body, "clear");
  book.settleFlush("a", base.messageId, "first", "temporary");
  book.projectFlush("a", base.messageId, "older", 2);
  assert.equal(book.localChange("a", base.messageId).status, "saving");
  book.settleFlush("a", base.messageId, "clear", "temporary");
  assert.equal(book.localChange("a", base.messageId).status, "failed");
  assert.equal(book.document("a").messages[0].body, "");
  const retry = book.beginChange(edit(base, "replacement"));
  book.settleFlush("a", base.messageId, "clear", "temporary");
  assert.equal(retry.current(), true);
  book.recordFlush("a", base.messageId, "final", base.body, "old");
  book.recordFlush("a", base.messageId, "final", base.body, "latest");
  book.projectFlush("a", base.messageId, "final", 3);
  book.settleFlush("a", base.messageId, "old", "denied");
  book.settleFlush("a", base.messageId, "old");
  assert.equal(book.localChange("a", base.messageId).status, "saving");
  book.settleFlush("a", base.messageId, "latest");
  assert.equal(book.hasLocalChanges(), false);
  assert.equal(book.document("a").messages[0].body, "final");
  assert.equal(book.snapshot("a").contentRevision, 5);
});

test("a committed collaboration update has a single channel-scoped owner across unmount and history catchup", () => {
  const book = createHistoryBook(limits);
  const base = { ...row("a", 1), entityVersion: 1 };
  book.merge("a", [base]);
  book.projectFlush("b", base.messageId, "other channel", 8);
  assert.equal(book.has("b"), false);
  book.projectFlush("a", base.messageId, "new words", 3);
  book.projectFlush("a", base.messageId, "delayed", 2);
  book.merge("a", [base]);
  assert.equal(book.document("a").messages[0].body, "new words");
  book.merge("a", [{ ...base, entityVersion: 4, body: "next edit" }]);
  assert.equal(book.document("a").messages[0].body, "next edit");
});

test("disjoint remote changes appear alongside local words, and a merged receipt covers the local intent", () => {
  const book = createHistoryBook(limits);
  const base = { ...row("a", 1), entityVersion: 1, body: "Heading\nMiddle\nEnd" };
  book.merge("a", [base]);
  const saving = book.beginChange(edit(base, "Local heading\nMiddle\nEnd"));
  const remote = { ...base, entityVersion: 2, editedAt: "2026-07-01T02:00:00Z", body: "Heading\nMiddle\nRemote end" };
  socketEdit(book, "a", remote);
  const combined = "Local heading\nMiddle\nRemote end";
  assert.equal(book.document("a").messages[0].body, combined);
  assert.equal(book.snapshot("a").messages[0].body, remote.body);
  book.merge("a", [{ ...base, entityVersion: 3, body: combined }]);
  saving.acknowledge();
  assert.equal(book.hasLocalChanges(), false);
  assert.equal(book.document("a").messages[0].body, combined);
});

test("a blocked write never blocks another row and an overlapping edit requires review", () => {
  const { flowFailure, rebaseFlowBody } = require("./flow-edit-memory.ts");
  // The document socket carries the refusal code without an HTTP status.
  assert.equal(flowFailure(undefined, "document_range_too_large"), "invalid");
  assert.equal(flowFailure(undefined, "target_not_found"), "denied");
  for (const [status, failure] of [[403, "denied"], [422, "invalid"], [409, "conflict"], [503, "temporary"], [429, "temporary"]]) {
    assert.equal(flowFailure(status), failure);
  }
  const book = createHistoryBook(limits);
  const [first, second] = rows("a", 1, 2);
  book.merge("a", [first, second]);
  book.beginChange(edit(first, "mine")).fail(flowFailure(403));
  const saving = book.beginChange(edit(second, "done"));
  book.merge("a", [{ ...first, body: "theirs" }, { ...second, body: "done" }]);
  saving.acknowledge();
  const unsaved = book.localChange("a", first.messageId);
  assert.equal(unsaved.failure, "denied");
  assert.equal(book.localChange("a", second.messageId), undefined);
  assert.deepEqual(rebaseFlowBody(unsaved, "theirs"), { body: "mine", conflict: true });
  assert.deepEqual(book.document("a").messages.map(row => row.body), ["mine", "done"]);
});

test("a lost document receipt recovers text without restoring a command or accepting a late failure", () => {
  const { createFlowEditMemory } = require("./flow-edit-memory.ts");
  const data = new Map();
  const storage = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
  const base = row("a", 1);
  createFlowEditMemory("alice", storage).publish({ ...edit(base, "local draft"), flushId: "A" });
  assert.equal(createFlowEditMemory("bob", storage).hasChanges(), false);
  const restored = createFlowEditMemory("alice", storage).get("a", base.messageId);
  assert.equal(restored.body, "local draft");
  assert.equal(restored.failure, "unconfirmed");
  assert.equal(restored.flushId, undefined);
  assert.equal(restored.commandId, undefined);
});

test("a late disk read cannot restore an edit over a newer, already settled intent", async () => {
  const { createFlowEditMemory } = require("./flow-edit-memory.ts");
  let resolve;
  const outbox = { read: () => new Promise(done => { resolve = done; }), put: async () => {}, settle: async () => {} };
  const memory = createFlowEditMemory("me", null, outbox);
  const loaded = memory.recover();
  const base = row("a", 1);
  memory.publish(edit(base, "newer"));
  memory.forget("a", base.messageId);
  resolve([{ ...edit(base, "older"), op: "previous" }]);
  assert.deepEqual(await loaded, []);
  assert.equal(memory.hasChanges(), false);
});

test("editing back to the opening words is an intent, even while the first save is in flight", () => {
  const book = createHistoryBook(limits);
  const base = { ...row("a", 1), entityVersion: 1 };
  book.merge("a", [base]);
  const first = book.beginChange(edit(base, "intermediate"));
  const undo = book.beginChange(edit(base, base.body));
  book.merge("a", [{ ...base, body: "intermediate", entityVersion: 2 }]);
  first.acknowledge();
  assert.equal(book.document("a").messages[0].body, base.body);
  undo.acknowledge();
  assert.equal(book.localChange("a", base.messageId).failure, "conflict");
  assert.equal(book.document("a").messages[0].body, base.body);
});

function openSharedOutbox() {
  const { createFlowEditMemory } = require("./flow-edit-memory.ts");
  const disk = new Map();
  const outbox = {
    read: async () => [...disk.values()],
    put: async (block, op, payload) => disk.set(block, payload),
    settle: async (block, op, failed) => {
      if (disk.get(block)?.op !== op) return;
      if (failed) disk.set(block, failed);
      else disk.delete(block);
    },
  };
  return () => createFlowEditMemory("me", null, outbox);
}

test("an old tab's failure and discard cannot replace or erase a new tab's pending intent", async () => {
  const open = openSharedOutbox();
  const a = open(), b = open(), base = row("a", 1);
  const older = a.publish(edit(base, "older"));
  const latest = b.publish(edit(base, "new words", { commandId: "cmd", recoveryOpIds: ["recovery"] }));
  b.fail(latest);
  a.fail(older, "denied");
  a.forget("a", base.messageId);
  const reopened = open();
  await reopened.recover();
  const recovered = reopened.get("a", base.messageId);
  assert.equal(recovered?.body, "new words");
  assert.equal(recovered.commandId, "cmd");
  assert.deepEqual(recovered.recoveryOpIds, ["recovery"]);
});

test("a restart during a merge does not make the unconfirmed source independently retryable", async () => {
  const open = openSharedOutbox();
  const base = row("a", 1);
  for (const recalledAt of [undefined, "2026-12-15T00:00:00Z"]) {
    open().publish(edit(base, "", { recalledAt, waitsForMerge: true }));
    const reopened = open();
    await reopened.recover();
    const restored = reopened.get("a", base.messageId);
    assert.equal(restored.failure, "merge");
    assert.equal(restored.baseBody, base.body);
    assert.equal(restored.recalledAt, recalledAt);
  }
});

test("a filtered history page only extends the exact tail that requested the preceding position", () => {
  const { earliestPositionCursor } = require("./channel-history.ts");
  const version = { contentRevision: 4, historyHeadSequence: 5 };
  const tail = snapshot("a", rows("a", 4, 5), true, version);
  const query = { ...earliestPositionCursor(rows("a", 4)), extendSnapshot: tail };
  const prefix = (metadata = version, options = {}, messages = rows("a", 1, 3)) =>
    snapshot("a", messages, false, metadata, { ...query, ...options });
  for (const invalid of [
    prefix({ ...version, contentRevision: 3 }), prefix({ ...version, contentRevision: 5 }),
    prefix({ ...version, historyHeadSequence: 6 }), prefix({ historyHeadSequence: 5 }),
    prefix(version, { beforeMessageId: "a-3" }), prefix(version, { beforePosition: "x" }),
    prefix(version, { senderKind: "user" }), prefix(version, { afterSequence: 1 }),
    prefix(version, {}, rows("a", 1, 4)), prefix(version, {}, rows("a", 1, 1)),
    prefix(version, {}, rows("a", 6)), prefix(version, { extendSnapshot: undefined }),
    snapshot("b", rows("b", 1), false, version, query),
    snapshot("a", [], true, version, query),
  ]) assert.equal(invalid, undefined);
  assert.throws(() => prefix(version, { extendSnapshot: { ...tail } }), TypeError);
  const book = createHistoryBook({ ...limits, maxMessages: 20 });
  rebuild(book, "a", rows("a", 1, 2, 3, 4, 5), false, { contentRevision: 3 });
  const received = [];
  book.subscribe(() => received.push(book.messages("a").map(row => row.sequence)));
  book.applyPage(prefix(), "merge");
  assert.deepEqual(received, [[1, 3, 4, 5]], "deletion applied with no intervening tail-only frame");
  assert.equal(book.get("a").hasOlderMessages, false);
  assert.equal(book.get("a").contentRevision, 4);
});

test("provisional disk hydration promotes in place without changing message refs and never blocks authoritative writes", () => {
  const { buildProductTailCacheEntry, decideProvisionalTailCacheAdmission } = require("../../lib/relay-v2/product-tail-cache.ts");
  const book = createHistoryBook({ ...limits, maxMessages: 10 }, () => 100);
  const initialRows = rows("a", 1, 2);
  const entry = buildProductTailCacheEntry({
    userId: "reader",
    channelId: "a",
    messages: initialRows,
    hasOlderMessages: false,
    cachedAt: 100,
    contentRevision: 5,
  });
  const prov = decideProvisionalTailCacheAdmission(entry, "a", "reader");
  assert.equal(prov.decision, "provisional");
  assert.equal(book.hydrateProvisional(prov), true);
  assert.equal(book.get("a").provisional, true);
  assert.equal(book.get("a").provisionalContentRevision, 5);
  assert.equal(historyRevisionFloor(book.get("a")), undefined, "provisional window must never establish a revision floor");
  assert.equal(book.snapshot("a"), undefined, "provisional window must never be shared via snapshot()");
  const provisionalMessagesRef = book.messages("a");

  // Authoritative admission at the same revision promotes in place and preserves message array identity.
  assert.equal(book.hydrate(admitted("a", initialRows, 5)), true);
  assert.equal(book.get("a").provisional, undefined);
  assert.equal(book.get("a").contentRevision, 5);
  assert.equal(book.messages("a"), provisionalMessagesRef);
  assert.ok(book.snapshot("a"), "promoted authoritative window is shareable");
  assert.equal(book.deleteProvisional("a"), false, "deleteProvisional must not delete authoritative windows");

  // Provisional window on channel b can be deleted via deleteProvisional or replaced by a lower-revision authoritative page.
  const bEntry = buildProductTailCacheEntry({
    userId: "reader",
    channelId: "b",
    messages: rows("b", 1),
    hasOlderMessages: false,
    cachedAt: 100,
    contentRevision: 9,
  });
  assert.equal(book.hydrateProvisional(decideProvisionalTailCacheAdmission(bEntry, "b", "reader")), true);
  rebuild(book, "b", rows("b", 1, 2), false, { contentRevision: 2 });
  assert.equal(book.get("b").provisional, undefined);
  assert.equal(book.get("b").contentRevision, 2);

  const cEntry = buildProductTailCacheEntry({
    userId: "reader",
    channelId: "c",
    messages: rows("c", 1),
    hasOlderMessages: false,
    cachedAt: 100,
    contentRevision: 3,
  });
  assert.equal(book.hydrateProvisional(decideProvisionalTailCacheAdmission(cEntry, "c", "reader")), true);
  assert.equal(book.deleteProvisional("c"), true);
  assert.equal(book.has("c"), false);
});
