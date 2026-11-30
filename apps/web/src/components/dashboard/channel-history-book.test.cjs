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
