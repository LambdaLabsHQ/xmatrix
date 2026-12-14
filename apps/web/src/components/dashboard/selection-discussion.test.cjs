const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { MAX_DISCUSSION_QUOTE_CHARS, discussionQuote, discussionTitle, foldedDiscussionBody, quotedMessage } = require("./selection-discussion.ts");

test("a discussion is named by its passage, on one line and bounded", () => {
  assert.equal(discussionTitle("  Ship the\n relay  "), "“Ship the relay”");
  const long = discussionTitle("x".repeat(100));
  assert.equal(long, `“${"x".repeat(59)}…”`);
});

test("the first message quotes the passage line by line, links where it came from, then says what was typed", () => {
  const quote = discussionQuote("First line\n\nSecond [line] @claude", {
    label: "Yiming in #relay [ops]", href: "https://xmatrix.sh/app/s/channels/c#message:m1" }, false);
  assert.deepEqual(quote, { text: "First line\n\nSecond [line] @claude", label: "Yiming in #relay [ops]",
    href: "https://xmatrix.sh/app/s/channels/c#message:m1", anchored: false });
  const head = "> First line\n>\n> Second [line] @claude\n\n— [Yiming in #relay \\[ops\\]](https://xmatrix.sh/app/s/channels/c#message:m1)\n\n";
  const sent = quotedMessage(quote, { body: "@codex why?", selections: [{ start: 0, end: 6, text: "@codex" }] });
  assert.equal(sent.body, `${head}@codex why?`);
  // The typed Agent selection still names the same text in the sent body.
  assert.deepEqual(sent.selections, [{ start: head.length, end: head.length + 6, text: "@codex" }]);
  assert.equal(sent.body.slice(sent.selections[0].start, sent.selections[0].end), "@codex");
});

test("a long passage is cut to the carried bound", () => {
  const quote = discussionQuote("y".repeat(MAX_DISCUSSION_QUOTE_CHARS + 50), { label: "p", href: "h" }, true);
  assert.equal(quote.text, `${"y".repeat(MAX_DISCUSSION_QUOTE_CHARS - 1)}…`);
});

test("a page discussion's first message shows only what was written; a message's passage stays quoted", () => {
  const page = discussionQuote("In progress", { label: "Relay › Status",
    href: "https://xmatrix.sh/app/s/pages?page=p-relay#status" }, true);
  const asked = quotedMessage(page, { body: "@auto what is left", selections: [] }).body;
  assert.equal(foldedDiscussionBody(asked), "@auto what is left");
  const message = discussionQuote("Retries back off", { label: "Ada in #relay",
    href: "https://xmatrix.sh/app/s/channels/c#message:m1" }, false);
  const forwarded = quotedMessage(message, { body: "Why so slow?", selections: [] }).body;
  assert.equal(foldedDiscussionBody(forwarded), forwarded);
  // An Overview briefing quote keeps its passage too: Overview has no margin anchor header above the thread.
  const overview = discussionQuote("Search went to beta", { label: "Overview · Last 24 hours · Relay",
    href: "https://xmatrix.sh/app/s/pages?page=overview" }, false);
  const fromOverview = quotedMessage(overview, { body: "@codex check signups", selections: [] }).body;
  assert.equal(foldedDiscussionBody(fromOverview), fromOverview);
  // Anything else is shown as written, and a head with nothing after it keeps its quote.
  assert.equal(foldedDiscussionBody("> just a quote\n\nreply"), "> just a quote\n\nreply");
  assert.equal(foldedDiscussionBody(quotedMessage(page, { body: "", selections: [] }).body).startsWith("> In progress"), true);

  // Unified `/p/<seg>` short links fold the same way as legacy `/app/.../pages?page=...` links.
  const shortPage = discussionQuote("In progress", { label: "Relay › Status",
    href: "https://xmatrix.page/p/relay-a1b2c3d4e5f6#status" }, true);
  assert.equal(foldedDiscussionBody(quotedMessage(shortPage, { body: "@auto check", selections: [] }).body), "@auto check");
  const bareShortPage = discussionQuote("In progress", { label: "Relay › Status",
    href: "https://xmatrix.page/p/a1b2c3d4e5f6" }, true);
  assert.equal(foldedDiscussionBody(quotedMessage(bareShortPage, { body: "@auto check", selections: [] }).body), "@auto check");
});
