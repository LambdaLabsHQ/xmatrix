const assert = require("node:assert/strict");
const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const { discussionHeadsIn, withoutDiscussionHeads } = require("@xmatrix/protocol");
const {
  accountId,
  aliasPicture,
  channelKey,
  commitSent,
  createDraftBook,
  decodeDraftBook,
  editText,
  emptyDraft,
  emptyDraftBook,
  encodeDraftBook,
  insertHandoff,
  insertMention,
  insertQuote,
  mergeHydratedDraftBook,
  normalizeDraft,
  overChannel,
  patchDraft,
  persistDraftBook,
  readChannel,
  reconcileRecalled,
  resolvePictureRef,
  selectReference,
  splitDraftForSend,
} = require("./composer-draft-algebra.ts");

function memoryStorage() {
  const held = new Map();
  return {
    held,
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => void held.set(key, value),
    removeItem: (key) => void held.delete(key),
  };
}

function booksEqualByLookup(a, b, channels) {
  assert.equal(a.accountId, b.accountId);
  assert.equal(a.drafts.size, b.drafts.size);
  for (const ch of channels) {
    assert.deepEqual(readChannel(a, ch), readChannel(b, ch));
  }
}

test("Law 1: overChannel satisfies Put-Get, Get-Put (identity) and Put-Put lens laws", () => {
  const chA = channelKey("ch-a");
  const chB = channelKey("ch-b");
  const base = overChannel(emptyDraftBook(accountId("u-1")), chB, (d) => editText(d, "other"));

  const sampleDrafts = [
    emptyDraft(),
    editText(emptyDraft(), "hello", 2),
    patchDraft(editText(emptyDraft(), "replying"), { replyTarget: { messageId: "m-1" } }),
    aliasPicture(patchDraft(editText(emptyDraft(), "img"), { attachments: [{ id: "att-1" }] }), "tmp-1", "att-1"),
    patchDraft(editText(emptyDraft(), "work"), { workspaceTarget: "ws-1" }),
  ];

  for (const d1 of sampleDrafts) {
    // Put-Get
    const afterPut = overChannel(base, chA, () => d1);
    assert.deepEqual(readChannel(afterPut, chA), normalizeDraft(d1));

    // Get-Put preserves book reference identity
    const afterGetPut = overChannel(afterPut, chA, () => readChannel(afterPut, chA));
    assert.equal(afterGetPut, afterPut);

    // Put-Put: second write wins identically to writing only the second
    for (const d2 of sampleDrafts) {
      const twice = overChannel(overChannel(base, chA, () => d1), chA, () => d2);
      const once = overChannel(base, chA, () => d2);
      booksEqualByLookup(twice, once, [chA, chB]);
    }
  }
});

test("Law 2: Isolation lemma holds against arbitrary (including nested-mutating/evil) transforms and commutes across channels", () => {
  const chA = channelKey("ch-a");
  const chB = channelKey("ch-b");
  const sharedAtt = { id: "att-1", name: "orig.png" };
  let book = emptyDraftBook(accountId("u-1"));
  book = overChannel(book, chA, (d) =>
    patchDraft(aliasPicture(editText(d, "alpha"), "p1", "att-1"), {
      attachments: [sharedAtt],
      replyTarget: { messageId: "m-a", body: "original reply" },
    }),
  );
  book = overChannel(book, chB, (d) => patchDraft(editText(d, "beta"), { replyTarget: { messageId: "m-b", body: "beta reply" } }));

  const beforeA = readChannel(book, chA);
  const beforeB = readChannel(book, chB);
  assert.equal(Object.isFrozen(beforeA.attachments[0]), true);
  assert.equal(Object.isFrozen(beforeA.replyTarget), true);

  // Evil transform mutates containers AND nested attachment / replyTarget objects in-place.
  const evilNested = (draft) => {
    draft.attachments[0].name = "tampered.png";
    draft.replyTarget.body = "tampered reply";
    draft.pictureAliases.p1 = "corrupted";
    return draft;
  };

  const next = overChannel(book, chA, evilNested);

  // Original book is completely unaffected (old value immutability holds even for nested attachment & reply objects).
  assert.notEqual(next, book);
  assert.equal(readChannel(book, chA), beforeA);
  assert.equal(readChannel(book, chA).attachments[0].name, "orig.png");
  assert.equal(readChannel(book, chA).replyTarget.body, "original reply");
  assert.deepEqual(beforeA.pictureAliases, { p1: "att-1" });

  // New book reflects the transform and keeps newly stored objects frozen.
  assert.equal(readChannel(next, chA).attachments[0].name, "tampered.png");
  assert.equal(readChannel(next, chA).replyTarget.body, "tampered reply");
  assert.equal(Object.isFrozen(readChannel(next, chA).attachments[0]), true);
  assert.equal(Object.isFrozen(readChannel(next, chA).replyTarget), true);

  // Untouched channel keeps exact reference equality (===).
  assert.equal(readChannel(next, chB), beforeB);

  // Commutativity across distinct channels for pairs of pure transforms.
  const ops = [
    (d) => editText(d, `${d.text}!`),
    (d) => insertMention(d, "codex"),
    (d) => patchDraft(d, { workspaceTarget: "ws-9" }),
    (d) => patchDraft(d, { replyTarget: { messageId: "m-7" } }),
    () => emptyDraft(),
  ];
  for (const f of ops) {
    for (const g of ops) {
      const ab = overChannel(overChannel(book, chA, f), chB, g);
      const ba = overChannel(overChannel(book, chB, g), chA, f);
      booksEqualByLookup(ab, ba, [chA, chB]);
    }
  }
});

test("Law 3: Codec round-trips persistable fields and oversized drafts never drop other channels", () => {
  const acct = accountId("user-codec");
  let book = emptyDraftBook(acct);
  book = overChannel(book, channelKey("c-1"), (d) =>
    patchDraft(
      selectReference(d, "check #general", { start: 6, end: 14, text: "#general", reference: "channel:c-1" }),
      { workspaceTarget: "ws-1" },
    ),
  );
  book = overChannel(book, channelKey("c-2"), (d) => editText(d, "second draft"));
  // Oversized draft (>64KB) must be omitted without touching c-1 or c-2.
  book = overChannel(book, channelKey("c-huge"), (d) => editText(d, "x".repeat(70_000)));

  const encoded = encodeDraftBook(book);
  assert.ok(typeof encoded === "string" && encoded.length <= 64 * 1024);
  const decoded = decodeDraftBook(acct, encoded);

  assert.deepEqual([...decoded.drafts.keys()], [channelKey("c-1"), channelKey("c-2")]);
  assert.equal(readChannel(decoded, channelKey("c-1")).text, "check #general");
  assert.equal(readChannel(decoded, channelKey("c-1")).workspaceTarget, "ws-1");
  assert.deepEqual(readChannel(decoded, channelKey("c-1")).invocationDraft?.bindings, [
    { start: 6, end: 14, text: "#general", reference: "channel:c-1" },
  ]);
  assert.equal(readChannel(decoded, channelKey("c-2")).text, "second draft");
  assert.equal(readChannel(decoded, channelKey("c-huge")).text, "");
});

test("Law 4: splitDraftForSend / commitSent conserves every typed character and attachment without loss or duplication", () => {
  const texts = ["", "hello", "hello world", "line1\nline2"];
  const suffixes = ["", " more", "\nnext"];
  const att1 = { id: "a1" };
  const att2 = { id: "a2" };

  for (const sentText of texts) {
    for (const suffix of suffixes) {
      const fullText = sentText + suffix;
      const draft = patchDraft(editText(emptyDraft(), fullText, fullText.length), {
        attachments: [att1, att2],
        replyTarget: { messageId: "m-1" },
      });

      // Snapshot matching prefix: sent + remaining === original text & attachments partition.
      const { sent, remaining } = splitDraftForSend(draft, { text: sentText, attachmentIds: ["a1"] });
      assert.equal(sent.text + remaining.text, draft.text);
      assert.deepEqual(
        [...sent.attachments, ...remaining.attachments].map((a) => a.id),
        ["a1", "a2"],
      );
      assert.equal(remaining.replyTarget, null);
      assert.deepEqual(commitSent(draft, { text: sentText, attachmentIds: ["a1"] }), remaining);

      // Unbounded send clears everything into `sent`, leaving `emptyDraft()`.
      const fullSplit = splitDraftForSend(draft);
      assert.equal(fullSplit.sent.text, draft.text);
      assert.equal(fullSplit.remaining, emptyDraft());
    }
  }

  // If user edited earlier text mid-send (snapshot is no longer a prefix), live edits are never dropped.
  const rewritten = editText(emptyDraft(), "totally rewritten");
  const { sent, remaining } = splitDraftForSend(rewritten, { text: "old draft" });
  assert.equal(sent.text, "old draft");
  assert.equal(remaining.text, "totally rewritten");
});

test("Law 5 & Law 7: insertQuote / insertMention / insertHandoff preserve content and keep all bindings consistent", () => {
  const source = { label: "Alice in #general", href: "https://x.example/1" };
  const base = selectReference(emptyDraft(), "look at #docs", {
    start: 8,
    end: 13,
    text: "#docs",
    reference: "channel:docs",
  });

  const quoted = insertQuote(patchDraft(base, { cursor: 4 }), "quoted passage", source);
  assert.equal(discussionHeadsIn(quoted.text).length, 1);
  assert.equal(withoutDiscussionHeads(quoted.text).replace(/\s+/gu, ""), "lookat#docs");
  assert.equal(quoted.workspaceTarget, null);
  for (const b of quoted.invocationDraft?.bindings ?? []) {
    assert.equal(quoted.text.slice(b.start, b.end), b.text);
  }

  const mentioned = insertMention(patchDraft(base, { cursor: base.text.length }), "claude");
  assert.equal(mentioned.text, "look at #docs @claude ");
  for (const b of mentioned.invocationDraft?.bindings ?? []) {
    assert.equal(mentioned.text.slice(b.start, b.end), b.text);
  }

  const handedOff = insertHandoff(base, "Codex:1");
  assert.equal(handedOff.text, "@Codex:1:handoff:@ look at #docs");
  for (const b of handedOff.invocationDraft?.bindings ?? []) {
    assert.equal(handedOff.text.slice(b.start, b.end), b.text);
  }
});

test("Law 6: reconcileRecalled clears replyTarget if and only if messageId matches", () => {
  const dEmpty = emptyDraft();
  assert.equal(reconcileRecalled(dEmpty, "m-1"), dEmpty);

  const dReply = patchDraft(editText(emptyDraft(), "draft"), { replyTarget: { messageId: "m-42" }, writeTargetMode: "under" });
  assert.equal(reconcileRecalled(dReply, "m-other"), dReply);

  const afterRecall = reconcileRecalled(dReply, "m-42");
  assert.equal(afterRecall.replyTarget, null);
  assert.equal(afterRecall.writeTargetMode, null);
  assert.equal(afterRecall.text, "draft");

  // Sending a "write under" draft always resets both replyTarget and writeTargetMode back to tail draft.
  const afterSend = commitSent(dReply, { text: "draft", attachmentIds: [] });
  assert.equal(afterSend.replyTarget, null);
  assert.equal(afterSend.writeTargetMode, null);
});

test("Law 8: createDraftBook constructs an account's DraftBook exclusively from its own storage key", () => {
  const storage = memoryStorage();
  const acctA = accountId("acct-a");
  const acctB = accountId("acct-b");

  let bookA = emptyDraftBook(acctA);
  bookA = overChannel(bookA, channelKey("c-1"), (d) =>
    patchDraft(editText(d, "secret A"), {
      implicitWebQuote: { text: "q", label: "L", href: "https://a.example", anchored: false },
      discussionQuote: { text: "dq", label: "DL", href: "https://a.example/d", anchored: false },
    }),
  );
  persistDraftBook(bookA, storage);

  const bookB = createDraftBook(acctB, storage);
  assert.equal(bookB.accountId, acctB);
  assert.equal(bookB.drafts.size, 0);
  assert.equal(readChannel(bookB, channelKey("c-1")).text, "");
  assert.equal(readChannel(bookB, channelKey("c-1")).discussionQuote, null);
  assert.equal(readChannel(bookB, channelKey("c-1")).implicitWebQuote, null);

  const restoredA = createDraftBook(acctA, storage);
  assert.equal(readChannel(restoredA, channelKey("c-1")).text, "secret A");
});

test("mergeHydratedDraftBook restores non-conflicting channels without ever overwriting live in-memory drafts", () => {
  const acct = accountId("acct-merge");
  const chLive = channelKey("ch-live");
  const chSaved = channelKey("ch-saved");

  let hydrated = emptyDraftBook(acct);
  hydrated = overChannel(hydrated, chLive, (d) => editText(d, "stale stored text"));
  hydrated = overChannel(hydrated, chSaved, (d) => editText(d, "saved earlier"));

  const live = overChannel(emptyDraftBook(acct), chLive, (d) => editText(d, "currently typing"));
  const merged = mergeHydratedDraftBook(live, hydrated);

  // Live in-memory channel MUST keep its live value, never overwritten by hydrated storage.
  assert.equal(readChannel(merged, chLive).text, "currently typing");
  // Non-conflicting channel from storage IS restored.
  assert.equal(readChannel(merged, chSaved).text, "saved earlier");

  // When every hydrated channel already exists in memory, mergeHydratedDraftBook is a strict no-op.
  const allLive = overChannel(live, chSaved, (d) => editText(d, "also live"));
  assert.equal(mergeHydratedDraftBook(allLive, hydrated), allLive);
});

test("pictureAliases survive inside ComposerDraft and resolve chains safely", () => {
  let d = editText(emptyDraft(), "![pic](attachment:pending-1)");
  d = aliasPicture(d, "pending-1", "uploaded-1");
  d = aliasPicture(d, "uploaded-1", "original-1");
  assert.equal(resolvePictureRef(d, "pending-1"), "original-1");
  assert.equal(resolvePictureRef(d, "unknown"), "unknown");

  // Cycle safety (never infinite loops).
  let cyclic = aliasPicture(aliasPicture(emptyDraft(), "a", "b"), "b", "a");
  assert.equal(typeof resolvePictureRef(cyclic, "a"), "string");
});
