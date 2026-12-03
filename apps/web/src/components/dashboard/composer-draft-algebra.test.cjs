const assert = require("node:assert/strict");
const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const { discussionHead, discussionHeadsIn, withoutDiscussionHeads } = require("@xmatrix/protocol");
const { selectComposerReference, updateComposerInvocationDraft } = require("./composer-invocation-bindings.ts");
const {
  accountId, aliasPicture, channelKey, commitSent, createDraftBook, decodeDraftBook, editText,
  emptyDraft, emptyDraftBook, encodeDraftBook, insertHandoff, insertMention, insertQuote,
  insertQuoteIntoDraft, mergeHydratedDraftBook, normalizeDraft, overChannel, patchDraft,
  persistDraftBook, readChannel, reconcileRecalled, resolvePictureRef, selectReference, splitDraftForSend,
} = require("./composer-draft-algebra.ts");

/**
 * Contract & boundary tests for `DraftBook` algebra.
 * Cursor clamping, send conservation, recall iff-clearing, writeTargetMode normalization,
 * and mention cursor bounds are Z3-proved in `packages/core-mbt/mbt/draft_algebra.mbt`.
 */

function memoryStorage() {
  const held = new Map();
  return {
    held,
    getItem: (k) => held.get(k) ?? null,
    setItem: (k, v) => void held.set(k, v),
    removeItem: (k) => void held.delete(k),
  };
}

test("Lens laws, isolation against nested-mutating transforms, and cross-channel commutativity", () => {
  const chA = channelKey("ch-a");
  const chB = channelKey("ch-b");
  let book = overChannel(emptyDraftBook(accountId("u-1")), chA, (d) =>
    patchDraft(aliasPicture(editText(d, "alpha"), "p1", "att-1"), {
      attachments: [{ id: "att-1", name: "orig.png" }],
      replyTarget: { messageId: "m-a", body: "original reply" },
    }),
  );
  book = overChannel(book, chB, (d) => editText(d, "beta"));

  const beforeA = readChannel(book, chA);
  const beforeB = readChannel(book, chB);
  assert.equal(overChannel(book, chA, () => beforeA), book, "Get-Put preserves book identity");

  const next = overChannel(book, chA, (draft) => {
    draft.attachments[0].name = "tampered.png";
    draft.replyTarget.body = "tampered";
    draft.pictureAliases.p1 = "corrupted";
    return draft;
  });
  assert.equal(readChannel(book, chA).attachments[0].name, "orig.png", "old book stays deeply immutable");
  assert.equal(readChannel(book, chA).replyTarget.body, "original reply");
  assert.equal(readChannel(next, chB), beforeB, "untouched channel keeps === identity");
  assert.equal(Object.isFrozen(readChannel(next, chA).attachments[0]), true);

  const ab = overChannel(overChannel(book, chA, (d) => editText(d, "x")), chB, (d) => insertMention(d, "codex"));
  const ba = overChannel(overChannel(book, chB, (d) => insertMention(d, "codex")), chA, (d) => editText(d, "x"));
  assert.deepEqual(readChannel(ab, chA), readChannel(ba, chA));
  assert.deepEqual(readChannel(ab, chB), readChannel(ba, chB));
  assert.deepEqual(readChannel(overChannel(book, chA, () => editText(emptyDraft(), "hello", 2)), chA), normalizeDraft(editText(emptyDraft(), "hello", 2)));
});

test("Codec round-trip, 20-draft retention, oversized skip, account isolation, and live-draft hydration safety", () => {
  const storage = memoryStorage();
  const acctA = accountId("acct-a");
  let book = emptyDraftBook(acctA);
  for (let i = 0; i < 25; i += 1) {
    book = overChannel(book, channelKey(`c-${i}`), (d) =>
      patchDraft(editText(d, `text ${i}`), { workspaceTarget: i % 2 ? "ws" : null }),
    );
  }
  book = overChannel(book, channelKey("c-ref"), (d) =>
    selectReference(d, "check #general", { start: 6, end: 14, text: "#general", reference: "channel:c-1" }),
  );
  book = overChannel(book, channelKey("c-huge"), (d) => editText(d, "x".repeat(70_000)));
  const encoded = encodeDraftBook(book);
  assert.ok(typeof encoded === "string" && encoded.length <= 64 * 1024);
  const decoded = decodeDraftBook(acctA, encoded);
  assert.equal(decoded.drafts.size, 20);
  assert.equal(readChannel(decoded, channelKey("c-huge")).text, "");
  assert.deepEqual(readChannel(decoded, channelKey("c-ref")).invocationDraft?.bindings, [
    { start: 6, end: 14, text: "#general", reference: "channel:c-1" },
  ]);

  persistDraftBook(book, storage);
  assert.equal(createDraftBook(accountId("acct-b"), storage).drafts.size, 0, "account isolation");
  const live = overChannel(emptyDraftBook(acctA), channelKey("c-24"), (d) => editText(d, "typing now"));
  const merged = mergeHydratedDraftBook(live, createDraftBook(acctA, storage));
  assert.equal(readChannel(merged, channelKey("c-24")).text, "typing now");
  assert.equal(readChannel(merged, channelKey("c-23")).text, "text 23");
});

test("Send conservation, recall iff-clearing, quote/mention/handoff preservation, bindings, and picture alias cycles", () => {
  const draft = patchDraft(editText(emptyDraft(), "hello world"), {
    attachments: [{ id: "a1" }, { id: "a2" }],
    replyTarget: { messageId: "m-1" },
    writeTargetMode: "under",
  });
  const { sent, remaining } = splitDraftForSend(draft, { text: "hello", attachmentIds: ["a1"] });
  assert.equal(sent.text + remaining.text, draft.text);
  assert.deepEqual([...sent.attachments, ...remaining.attachments].map((a) => a.id), ["a1", "a2"]);
  assert.equal(remaining.replyTarget, null);
  assert.equal(remaining.writeTargetMode, null);
  assert.deepEqual(commitSent(draft, { text: "hello", attachmentIds: ["a1"] }), remaining);
  assert.equal(splitDraftForSend(draft).remaining, emptyDraft());
  assert.equal(splitDraftForSend(editText(emptyDraft(), "rewritten"), { text: "old" }).remaining.text, "rewritten");

  assert.equal(reconcileRecalled(draft, "m-other"), draft);
  assert.equal(reconcileRecalled(draft, "m-1").replyTarget, null);
  assert.equal(reconcileRecalled(draft, "m-1").writeTargetMode, null);

  // Quote insertion preserves existing quotes & text across boundary positions and never strands caret inside a quote.
  const src = { label: "Alice", href: "https://x.example/1" };
  const head = discussionHead("one", src);
  for (const raw of ["", "hello", "> typed", `${head}tail`, `${head}\n\ntail`]) {
    const before = discussionHeadsIn(raw).length;
    for (const caret of [0, Math.floor(raw.length / 2), raw.length]) {
      const next = insertQuoteIntoDraft(raw, caret, "new", { label: "N", href: "https://n.example/9" });
      assert.equal(discussionHeadsIn(next.value).length, before + 1);
      assert.equal(withoutDiscussionHeads(next.value).replace(/[\s\u200b]+/gu, ""), withoutDiscussionHeads(raw).replace(/[\s\u200b]+/gu, ""));
      assert.ok(next.cursor === 0 || next.value[next.cursor - 1] === "\n");
    }
  }

  // Reference bindings stay exact or drop cleanly after edits and insertions.
  const base = selectReference(emptyDraft(), "look at #docs", { start: 8, end: 13, text: "#docs", reference: "channel:docs" });
  for (const out of [
    insertQuote(patchDraft(base, { cursor: 4 }), "quoted", src),
    insertMention(base, "claude"),
    insertHandoff(base, "Codex:1"),
  ]) {
    for (const b of out.invocationDraft?.bindings ?? []) assert.equal(out.text.slice(b.start, b.end), b.text);
  }
  const picked = selectComposerReference(undefined, "ab a ab", { start: 3, end: 4, text: "a", reference: "[[p]]" });
  for (const mutated of ["x ab a ab", "ab a ab y", "completely changed"]) {
    const updated = updateComposerInvocationDraft(picked, mutated);
    for (const b of updated.bindings) assert.equal(updated.body.slice(b.start, b.end), b.text);
  }

  // Picture alias resolution handles chains and cycles safely.
  const chained = aliasPicture(aliasPicture(editText(emptyDraft(), "img"), "p1", "u1"), "u1", "o1");
  assert.equal(resolvePictureRef(chained, "p1"), "o1");
  const cyclic = aliasPicture(aliasPicture(emptyDraft(), "a", "b"), "b", "a");
  assert.equal(typeof resolvePictureRef(cyclic, "a"), "string");
});
