const assert = require("node:assert/strict");
const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const { discussionHead, discussionHeadsIn, withoutDiscussionHeads } = require("@xmatrix/protocol");
const { insertQuoteIntoDraft } = require("./composer-blocks.ts");
const { selectComposerReference, updateComposerInvocationDraft } = require("./composer-invocation-bindings.ts");
const {
  accountId,
  channelKey,
  createDraftBook,
  editText,
  emptyDraft,
  emptyDraftBook,
  mergeHydratedDraftBook,
  overChannel,
  patchDraft,
  persistDraftBook,
  readChannel,
} = require("./composer-draft-algebra.ts");

/* The composer's drafts rest on rules nothing states: a quote put into a draft leaves what the draft held as it
   was, a conversation's draft is its own, and a saved draft comes back. Each is checked here over every case of a
   small world rather than by example, so a change that breaks one names the shortest draft that shows it. */

const head = (quote, label, href) => discussionHead(quote, { label, href });
const headKey = (found) => `${found.quote}\u0000${found.label}\u0000${found.href}`;
const written = (draft) => withoutDiscussionHeads(draft).replace(/[\s​]+/gu, "");

function everyDraft() {
  const parts = ["hello", "hello\n", "\n", "x\ny", "> typed", "​", head("one", "A", "https://a.example/1"),
    head("two\nlines", "B", "https://b.example/2")];
  const drafts = new Set([""]);
  for (const a of parts) {
    drafts.add(a);
    for (const b of parts) {
      drafts.add(a + b);
      for (const c of parts) drafts.add(a + b + c);
    }
  }
  // A quote at the very end of a draft, with no line after its source.
  const ending = Array.from(drafts).filter((draft) => draft.endsWith(")\n\n"));
  for (const draft of ending) drafts.add(draft.slice(0, -2)).add(draft.slice(0, -1));
  return [...drafts];
}

test("a quote put anywhere in a draft keeps every quote and every word the draft held", () => {
  let cases = 0;
  for (const draft of everyDraft()) {
    const before = discussionHeadsIn(draft).map(headKey);
    for (let cursor = 0; cursor <= draft.length; cursor += 1) {
      cases += 1;
      const next = insertQuoteIntoDraft(draft, cursor, "new", { label: "N", href: "https://n.example/9" });
      const after = discussionHeadsIn(next.value).map(headKey);
      const where = `draft ${JSON.stringify(draft)} caret ${cursor} gave ${JSON.stringify(next.value)}`;
      assert.deepEqual([...after].sort(), [...before, headKey({ quote: "new", label: "N", href: "https://n.example/9" })].sort(),
        `quotes changed: ${where}`);
      assert.equal(written(next.value), written(draft), `words changed: ${where}`);
      assert.ok(next.cursor >= 0 && next.cursor <= next.value.length, `caret out of the draft: ${where}`);
      // The caret is at the start of a line, and never part way into a quote (it may stand before the next one).
      assert.ok(next.cursor === 0 || next.value[next.cursor - 1] === "\n", `caret mid-line: ${where}`);
      assert.ok(!discussionHeadsIn(next.value).some((found) => next.cursor > found.start && next.cursor < found.end - 1),
        `caret left among a quote's lines: ${where}`);
    }
  }
  assert.ok(cases > 15_000);
});

test("a quote's head reads back as the passage, the label and the link it was made from", () => {
  const quotes = ["a", "a b", " a", "a\nb", "a\n\nb", "> a", "a\n", "\na", "— [x](y)", "a\r\nb", ">", "a\n>\nb"];
  const labels = ["L", "a b", "a]b", "a[b", "a\\b", "", "a\nb", "]", "\\"];
  const links = ["https://x.example/z", "https://x.example/a b", "https://x.example/(a)", "https://x.example/#message:m%201", "x)"];
  for (const quote of quotes) for (const label of labels) for (const href of links) {
    const made = head(quote, label, href);
    const found = discussionHeadsIn(made);
    assert.equal(found.length, 1, JSON.stringify(made));
    assert.deepEqual([found[0].start, found[0].end, found[0].href], [0, made.length, href], JSON.stringify(made));
    // Twice over changes nothing more: what a head reads as, it is made from again unchanged.
    assert.equal(head(found[0].quote, found[0].label, found[0].href), made);
  }
});

function storage() {
  const held = new Map();
  return { held, getItem: (key) => held.get(key) ?? null, setItem: (key, value) => void held.set(key, value),
    removeItem: (key) => void held.delete(key) };
}

test("writing or clearing one conversation's draft never changes another's, over every short history", () => {
  const steps = [];
  for (const channel of [channelKey("a"), channelKey("b")]) {
    for (const text of ["", "x", "y"]) steps.push((book) => overChannel(book, channel, (d) => editText(d, text)));
    steps.push((book) => overChannel(book, channel, () => emptyDraft()));
    for (let at = steps.length - 4; at < steps.length; at += 1) steps[at].channel = channel;
  }
  let transitions = 0;
  const walk = (book, depth) => {
    if (!depth) return;
    for (const step of steps) {
      const other = step.channel === channelKey("a") ? channelKey("b") : channelKey("a");
      const before = readChannel(book, other);
      const next = step(book);
      transitions += 1;
      assert.equal(readChannel(next, other), before);
      walk(next, depth - 1);
    }
  };
  walk(emptyDraftBook(accountId("user-a")), 4);
  assert.equal(transitions, 8 + 8 ** 2 + 8 ** 3 + 8 ** 4);
});

test("saved drafts come back for their account alone, newest kept, and never over one being written", () => {
  const kept = storage();
  let book = emptyDraftBook(accountId("user-a"));
  for (let index = 0; index < 25; index += 1) {
    book = overChannel(book, channelKey(`channel-${index}`), (d) =>
      patchDraft(editText(d, `text ${index}`), { workspaceTarget: index % 2 ? "w" : null }));
  }
  persistDraftBook(book, kept);
  const back = createDraftBook(accountId("user-a"), kept);
  assert.equal(back.drafts.size, 20);
  assert.deepEqual([...back.drafts.keys()], [...book.drafts.keys()].slice(-20));
  for (const [channel, draft] of back.drafts) {
    assert.deepEqual([draft.text, draft.workspaceTarget], [readChannel(book, channel).text, readChannel(book, channel).workspaceTarget]);
  }
  const stranger = createDraftBook(accountId("user-b"), kept);
  assert.equal(stranger.drafts.size, 0);
  let writing = overChannel(emptyDraftBook(accountId("user-a")), channelKey("channel-24"), (d) => editText(d, "being written"));
  writing = mergeHydratedDraftBook(writing, createDraftBook(accountId("user-a"), kept));
  assert.equal(readChannel(writing, channelKey("channel-24")).text, "being written");
});

test("a draft too large to save leaves the other conversations' saved drafts in place", () => {
  const kept = storage();
  let book = overChannel(emptyDraftBook(accountId("user-a")), channelKey("small"), (d) => editText(d, "keep me"));
  persistDraftBook(book, kept);
  book = overChannel(book, channelKey("large"), (d) => editText(d, "x".repeat(70_000)));
  persistDraftBook(book, kept);
  const back = createDraftBook(accountId("user-a"), kept);
  assert.deepEqual([...back.drafts.keys()], [channelKey("small")]);
  assert.equal(readChannel(back, channelKey("small")).text, "keep me");
});

test("a picked reference names the same letters of the draft after any two edits, or is dropped", () => {
  const letters = ["a", "b", " "];
  const editsOf = (text) => {
    const next = new Set();
    for (let from = 0; from <= text.length; from += 1) {
      for (const letter of letters) next.add(text.slice(0, from) + letter + text.slice(from));
      for (let to = from + 1; to <= Math.min(text.length, from + 2); to += 1) {
        next.add(text.slice(0, from) + text.slice(to));
        for (const letter of letters) next.add(text.slice(0, from) + letter + text.slice(to));
      }
    }
    next.delete(text);
    return [...next];
  };
  let states = 0;
  for (const body of ["ab a ab", "aab ab", "ab ab", "a ab b", "abab"]) {
    for (let start = 0; start < body.length; start += 1) for (let end = start + 1; end <= Math.min(body.length, start + 2); end += 1) {
      const picked = selectComposerReference(undefined, body, { start, end, text: body.slice(start, end), reference: "[[page]]" });
      for (const once of editsOf(body)) {
        const first = updateComposerInvocationDraft(picked, once);
        for (const draft of [first, ...editsOf(once).slice(0, 40).map((twice) => updateComposerInvocationDraft(first, twice))]) {
          states += 1;
          for (const binding of draft.bindings) assert.equal(draft.body.slice(binding.start, binding.end), binding.text,
            `${JSON.stringify(body)} [${start},${end}) became ${JSON.stringify(draft.body)} with ${JSON.stringify(binding)}`);
        }
      }
    }
  }
  assert.ok(states > 50_000);
});
