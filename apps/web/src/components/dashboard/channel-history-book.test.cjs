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

const edit = (row, body, extra = {}) => ({
  channelId: row.channelId, messageId: row.messageId, baseBody: row.body, body, ...extra,
});

test("a failed recall stays removed until the reader undoes it, revealing the latest remote edit", () => {
  const book = createHistoryBook(limits, () => 0);
  const original = { ...row("a", 1), entityVersion: 1 };
  book.replacePage("a", [original], false, { contentRevision: 10 });
  const recall = book.beginChange(edit(original, "", { recalledAt: "2026-07-02T03:00:00Z" }));
  const updated = { ...original, entityVersion: 2, body: "remote", editedAt: "2026-07-02T03:01:00Z" };
  book.applySocketUpdate("a", updated, 11);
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

test("a command answer during an edit preserves the words and files without publishing them to peers", () => {
  const { commandResultHistoryMessage } = require("./channel-history.ts");
  const book = createHistoryBook(limits, () => 0);
  const base = { ...row("a", 1), entityVersion: 1, attachments: [{ id: "saved" }] };
  book.replacePage("a", [base], false, { contentRevision: 7 });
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
      const held = book.replacePage("a", [base], false, { contentRevision: 7 });
      const first = book.beginChange(edit(base, "first"));
      const second = book.beginChange(edit(base, "latest"));
      const observed = [];
      book.subscribe(() => observed.push(book.document("a").messages[0].body));
      if (!lateFirst) first.fail();
      book[read]("a", [base], false, { contentRevision: 7 });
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
  book.replacePage("a", [base], false, { contentRevision: 7 });
  book.beginChange(edit(base, "")).fail();
  book.replacePage("a", rows("a", 2, 3), true, { contentRevision: 8 });
  assert.equal(book.document("a").messages[0].body, "");
  book.pin("b");
  book.merge("b", rows("b", 1));
  assert.equal(book.has("a"), false);
  for (const [opened, body] of [[book, ""], [open("me"), ""], [open("someone-else"), "m1"]]) {
    opened.pin("a");
    assert.equal(opened.document("a"), undefined, "no document without a readable base");
    opened.hydrate("a", [base], false, 0, { contentRevision: 8 });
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
  assert.equal(book.warmPage("a", [current], true, { contentRevision: 5, historyHeadSequence: 3 }), true);
  const before = book.get("a");
  for (const contentRevision of [undefined, null, 4, 6]) {
    assert.equal(book.warmPage("a", rows("a", 1, 2, 3), false, { contentRevision }), false);
    assert.equal(book.get("a"), before);
  }
  assert.equal(book.warmPage("a", rows("a", 1, 2), false, { contentRevision: 5 }), false);
  assert.equal(book.warmPage("a", rows("a", 1, 2, 3), false, { contentRevision: 5 }), true);
  assert.deepEqual(book.messages("a"), [...rows("a", 1, 2), current]);
  assert.equal(book.get("a").hasOlderMessages, false);
});

test("a pooled editor's late rejection cannot displace the next flush, retry or deliberate caption clear", () => {
  const book = createHistoryBook(limits);
  const base = { ...row("a", 1), entityVersion: 1 };
  book.replacePage("a", [base], false, { contentRevision: 5 });
  book.recordFlush("a", base.messageId, "older", base.body);
  book.recordFlush("a", base.messageId, "", base.body);
  book.settleFlush("a", base.messageId, "older");
  book.settleFlush("a", base.messageId, "older", 2);
  assert.equal(book.localChange("a", base.messageId).status, "saving");
  book.settleFlush("a", base.messageId, "");
  assert.equal(book.localChange("a", base.messageId).status, "failed");
  assert.equal(book.document("a").messages[0].body, "");
  const retry = book.beginChange(edit(base, "replacement"));
  book.settleFlush("a", base.messageId, "");
  assert.equal(retry.current(), true);
  book.recordFlush("a", base.messageId, "final", base.body);
  book.settleFlush("a", base.messageId, "final", 3);
  assert.equal(book.hasLocalChanges(), false);
  assert.equal(book.document("a").messages[0].body, "final");
  assert.equal(book.snapshot("a").contentRevision, 5);
});

test("a committed collaboration update has a single channel-scoped owner across unmount and history catchup", () => {
  const book = createHistoryBook(limits);
  const base = { ...row("a", 1), entityVersion: 1 };
  book.merge("a", [base]);
  book.settleFlush("b", base.messageId, "other channel", 8);
  assert.equal(book.has("b"), false);
  book.settleFlush("a", base.messageId, "new words", 3);
  book.settleFlush("a", base.messageId, "delayed", 2);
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
  book.applySocketUpdate("a", remote);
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

test("an old tab's failure and discard cannot replace or erase a new tab's pending intent", async () => {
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
  const open = () => createFlowEditMemory("me", null, outbox);
  const a = open(), b = open(), base = row("a", 1);
  const older = a.publish(edit(base, "older"));
  const latest = b.publish(edit(base, "new words", { commandId: "cmd", diffPreviousBody: "before", recoveryOpIds: ["recovery"] }));
  b.fail(latest);
  a.fail(older, "denied");
  a.forget("a", base.messageId);
  const reopened = open();
  await reopened.recover();
  const recovered = reopened.get("a", base.messageId);
  assert.equal(recovered?.body, "new words");
  assert.equal(recovered.commandId, "cmd");
  assert.equal(recovered.diffPreviousBody, "before");
  assert.deepEqual(recovered.recoveryOpIds, ["recovery"]);
});
