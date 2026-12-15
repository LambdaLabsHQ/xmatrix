const assert = require("node:assert/strict");
const test = require("node:test");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();
const { frameWindow } = require("./extension-embed-test-frame.cjs");

// The app packaged in the extension trades its session with the side panel
// page that frames it, over postMessage. These are the boundary's guarantees:
// the app is the panel's app only inside the allowed extension's own package,
// only that parent's messages are believed, and the session request is posted
// to that origin alone.
const EXTENSION = "chrome-extension://kaickfjmldmlelnfijaahialjpnebnak";

function load(t, ancestor) {
  const win = frameWindow(ancestor);
  globalThis.window = win;
  t.after(() => { delete globalThis.window; });
  return { win, embed: require("./extension-embed.ts") };
}

test("the app is the side panel's only inside the allowed extension's own package", (t) => {
  const { embed } = load(t, EXTENSION);
  assert.equal(embed.extensionEmbedParent(), EXTENSION);
  globalThis.window = frameWindow("chrome-extension://someoneelse");
  assert.equal(embed.extensionEmbedParent(), null);
  globalThis.window = frameWindow("https://evil.example");
  assert.equal(embed.extensionEmbedParent(), null);
  // The Web's own pages are never the panel's app, whoever frames them.
  globalThis.window = frameWindow(EXTENSION, "https://xmatrix.sh");
  assert.equal(embed.extensionEmbedParent(), null);
});

test("a session request goes to the extension only and believes only its answer", async (t) => {
  const { win, embed } = load(t, EXTENSION);
  const pending = embed.requestEmbedSession(EXTENSION, { timeoutMs: 1_000 });
  const [{ message, origin }] = win.parent.posted;
  assert.equal(origin, EXTENSION);
  assert.equal(message.type, "session-request");
  const answer = { protocol: "xmatrix-embed/1", type: "session", id: message.id };
  // A page in another frame, or another origin, cannot answer for the extension.
  win.dispatch({ source: {}, origin: EXTENSION, data: { ...answer, token: "forged-source" } });
  win.dispatch({ source: win.parent, origin: "https://evil.example", data: { ...answer, token: "forged-origin" } });
  win.dispatch({ source: win.parent, origin: EXTENSION, data: { ...answer, id: "other", token: "other-request" } });
  win.dispatch({ source: win.parent, origin: EXTENSION, data: { ...answer, token: "real" } });
  assert.deepEqual(await pending, { token: "real" });
});

test("a session answer's account is taken only when it is whole", async (t) => {
  const { win, embed } = load(t, EXTENSION);
  const ask = async (user, renew = false) => {
    const pending = embed.requestEmbedSession(EXTENSION, { timeoutMs: 1_000, renew });
    const { message } = win.parent.posted.at(-1);
    assert.equal(message.renew === true, renew);
    win.dispatch({ source: win.parent, origin: EXTENSION,
      data: { protocol: "xmatrix-embed/1", type: "session", id: message.id, token: "t", user } });
    return (await pending).user;
  };
  assert.deepEqual(await ask({ id: "u1", email: "a@example.com", name: "Ada", avatarUrl: "https://a.example/a.png", role: "admin" }),
    { id: "u1", email: "a@example.com", name: "Ada", avatarUrl: "https://a.example/a.png" });
  assert.deepEqual(await ask({ id: "u1", email: "a@example.com" }, true), { id: "u1", email: "a@example.com" });
  // Without an id or an email there is no account to open with: the app reads it from the Hub.
  assert.equal(await ask({ id: "u1", name: "Ada" }), undefined);
  assert.equal(await ask({ id: 7, email: "a@example.com" }), undefined);
  assert.equal(await ask("u1"), undefined);
});

test("renewal refusal answers the matching request without signing the editor out", async (t) => {
  const { win, embed } = load(t, EXTENSION);
  const send = (type, id) => win.dispatch({ source: win.parent, origin: EXTENSION,
    data: { protocol: "xmatrix-embed/1", type, ...(id === undefined ? {} : { id }) } });
  let signOuts = 0;
  const stop = embed.subscribeEmbedSignOut(EXTENSION, () => { signOuts += 1; });
  const refused = embed.requestEmbedSession(EXTENSION, { renew: true, timeoutMs: 1_000 });
  const another = embed.requestEmbedSession(EXTENSION, { timeoutMs: 1_000 });
  const [first, second] = win.parent.posted;
  send("signed-out", first.message.id);
  assert.equal(await refused, null);
  send("session-unavailable", second.message.id);
  await assert.rejects(another, /temporarily unavailable/u);
  assert.equal(signOuts, 0);
  send("signed-out");
  assert.equal(signOuts, 1);
  stop();
  send("signed-out");
  assert.equal(signOuts, 1);
});

test("an unanswered panel read is transient and a late response cannot sign out the editor", async (t) => {
  const { win, embed } = load(t, EXTENSION);
  const stop = embed.subscribeEmbedSignOut(EXTENSION, () => assert.fail("unexpected sign-out"));
  await assert.rejects(embed.requestEmbedSession(EXTENSION, { timeoutMs: 1 }), /temporarily unavailable/u);
  const { id } = win.parent.posted[0].message;
  win.dispatch({ source: win.parent, origin: EXTENSION, data: { protocol: "xmatrix-embed/1", type: "signed-out", id } });
  stop();
});

test("announceEmbedReady notifies only the framing extension parent", (t) => {
  const { win, embed } = load(t, EXTENSION);
  embed.announceEmbedReady();
  const [{ message, origin }] = win.parent.posted;
  assert.equal(origin, EXTENSION);
  assert.equal(message.type, "ready");
});

test("the extension may only open a conversation path of this app", (t) => {
  const { win, embed } = load(t, EXTENSION);
  const opened = [];
  const stop = embed.subscribeEmbedOpen((path) => opened.push(path) > 0);
  const send = (path, origin = EXTENSION) => win.dispatch({ source: win.parent, origin, data: { protocol: "xmatrix-embed/1", type: "open", path } });
  send("/app/space-1/channels/channel_2");
  send("/app/space-1/channels/channel_2#doc:norn:r412fix:0");
  send("/app/space-1/channels/channel_2#section:2-rollout-plan~2");
  send("/app/space-1/channels/channel_2#message:norn:r412fix:0");
  send("/app/space-1/channels/channel_2#message:norn%3Ar412fix%3A0");
  send("https://evil.example/app/a/channels/b");
  send("/app/a/channels/b/../../login");
  send("//evil.example/app/a/channels/b");
  send("/app/a/settings/b");
  send("/app/a/channels/b", "https://evil.example");
  stop();
  assert.deepEqual(opened, [
    "/app/space-1/channels/channel_2",
    "/app/space-1/channels/channel_2#doc:norn:r412fix:0",
    "/app/space-1/channels/channel_2#section:2-rollout-plan~2",
    "/app/space-1/channels/channel_2#message:norn:r412fix:0",
    "/app/space-1/channels/channel_2#message:norn%3Ar412fix%3A0",
  ]);
});

test("an address the page is asked to navigate to goes to the open app, which says whether it shows it", (t) => {
  const { embed } = load(t, EXTENSION);
  assert.equal(embed.openEmbedAddress("/app/s/channels/c"), false);
  const stop = embed.subscribeEmbedOpen((path) => path.startsWith("/app/s/channels/"));
  assert.equal(embed.openEmbedAddress("/app/s/channels/c"), true);
  assert.equal(embed.openEmbedAddress("/app/s/settings"), false);
  stop();
  assert.equal(embed.openEmbedAddress("/app/s/channels/c"), false);
});

test("the page beside the panel is a web page, its content left to the Agent, and Recent holds only app conversations", (t) => {
  const { embed } = load(t, EXTENSION);
  const page = { title: "Incident 2481", href: "https://status.example.com/i/2481", path: "/app/s1/channels/c1" };
  assert.deepEqual(embed.parseEmbedPage(page), page);
  // A web page is not a file (Daniel 2026-11-24): its text is not handed over; an Agent reads it with `xmatrix browse`.
  assert.deepEqual(embed.parseEmbedPage({ ...page, text: "p99 rose" }), page);
  assert.equal(embed.parseEmbedPage({ ...page, href: "file:///etc/passwd" }), null);
  assert.deepEqual(embed.parseEmbedPage({ ...page, path: "/app/s1/settings" }), { title: page.title, href: page.href });
  assert.deepEqual(embed.parseEmbedRecent([
    { path: "/app/s1/channels/c1", title: "One", href: "https://a.example/" },
    { path: "https://evil.example/", title: "Two", href: "https://a.example/" },
    { path: "/app/s1/channels/c3", title: "Three", href: "javascript:alert(1)" },
  ]), [{ path: "/app/s1/channels/c1", title: "One", href: "https://a.example/" }]);
});

test("a web address is included by default even without a usable title", (t) => {
  const { win, embed } = load(t, EXTENSION);
  const stop = embed.subscribeEmbedPage(() => undefined);
  const path = "/app/s1/channels/c1";
  for (const [i, label] of [{}, { title: null }, { title: 42 }, { title: "" }, { title: "   " }].entries()) {
    const href = `https://example.test/${i}`;
    win.dispatch({ source: win.parent, origin: EXTENSION,
      data: { protocol: "xmatrix-embed/1", type: "page", href, ...label } });
    assert.deepEqual(embed.embedBrowserPage(), { title: "", href });
    assert.deepEqual(embed.parseEmbedRecent([{ ...label, href, path }]), [{ title: "", href, path }]);
    assert.deepEqual(embed.parseEmbedBoundTabs([{ ...label, href, tabId: 17 }]), [{ title: "", href, tabId: 17 }]);
  }
  stop();
});

test("long page titles preserve the new address, related tabs and approval prompts without weakening validation", (t) => {
  const { win, embed } = load(t, EXTENSION);
  const prefix = "文".repeat(298);
  const title = prefix + "📷 and more";
  const clipped = prefix + "…";
  const href = "https://example.test/second?q=1#part";
  const path = "/app/s1/channels/c1";
  const send = (type, data) => win.dispatch({ source: win.parent, origin: EXTENSION,
    data: { protocol: "xmatrix-embed/1", type, ...data } });
  const stop = embed.subscribeEmbedPage(() => undefined);
  send("page", { title: "First", href: "https://example.test/first" });
  send("page", { title, href });
  assert.deepEqual(embed.embedBrowserPage(), { title: clipped, href });
  assert.deepEqual(embed.parseEmbedRecent([{ title, href, path }]), [{ title: clipped, href, path }]);
  assert.deepEqual(embed.parseEmbedBoundTabs([{ title, href, tabId: 17 }]), [{ title: clipped, href, tabId: 17 }]);
  assert.equal(embed.parseEmbedStartConversation({ id: "1", body: "why?", label: title, href }).label, clipped);
  const approvals = [];
  const stopApprovals = embed.subscribeEmbedBrowserReadApprovals((approval) => approvals.push(approval));
  const prompt = { title, href, agentName: "codex", requestId: "req-1" };
  send("browser-read-approve", prompt);
  send("browser-read-approve", { ...prompt, requestId: "req-2", title: null });
  send("browser-read-approve", { ...prompt, agentName: title });
  send("browser-read-approve", { ...prompt, href: "chrome://settings" });
  stopApprovals();
  assert.deepEqual(approvals, [{ ...prompt, title: clipped }, { ...prompt, requestId: "req-2", title: "" }]);
  embed.leaveOutEmbedBrowserPage();
  send("page", { title: title + "!", href });
  assert.equal(embed.embedBrowserPage(), null);
  embed.restoreEmbedBrowserPage();
  assert.equal(embed.embedBrowserPage().href, href);
  for (const invalid of [null, "chrome://settings", href + "a".repeat(2000)]) {
    send("page", { title, href });
    send("page", { title, href: invalid });
    assert.equal(embed.embedRawBrowserPage(), null);
  }
  stop();
});

// `xmatrix browse`: the Hub's request goes to the panel only, and the panel's approval prompts are checked.
test("an Agent's page read goes to the side panel, and its approval prompt must name a web page", (t) => {
  const { win, embed } = load(t, EXTENSION);
  embed.forwardEmbedBrowserRead({ requestId: "req-12345678", channelId: "c1", target: "conversation", agentName: "claude" });
  assert.deepEqual(win.parent.posted.at(-1), { origin: EXTENSION, message: { protocol: "xmatrix-embed/1", type: "browser-read",
    requestId: "req-12345678", channelId: "c1", target: "conversation", agentName: "claude" } });
  const seen = [];
  const stop = embed.subscribeEmbedBrowserReadApprovals((approval) => seen.push(approval));
  const prompt = { protocol: "xmatrix-embed/1", type: "browser-read-approve", requestId: "req-1", agentName: "claude",
    title: "Inbox", href: "https://mail.example/inbox" };
  win.dispatch({ source: win.parent, origin: EXTENSION, data: prompt });
  win.dispatch({ source: win.parent, origin: EXTENSION, data: { ...prompt, requestId: "req-2", href: "chrome://settings" } });
  win.dispatch({ source: win.parent, origin: "https://evil.example", data: { ...prompt, requestId: "req-3" } });
  stop();
  assert.deepEqual(seen, [{ requestId: "req-1", agentName: "claude", title: "Inbox", href: "https://mail.example/inbox" }]);
  embed.answerEmbedBrowserReadApproval("req-1", true);
  assert.deepEqual(win.parent.posted.at(-1).message, { protocol: "xmatrix-embed/1", type: "browser-read-approval", requestId: "req-1", allow: true });
});

test("outside the side panel an Agent's page read goes nowhere", (t) => {
  const { win, embed } = load(t, "https://evil.example");
  embed.forwardEmbedBrowserRead({ requestId: "req-12345678", channelId: "c1", target: "conversation", agentName: "claude" });
  assert.equal(win.parent.posted.length, 0);
});

test("a web page the person wrote from is brought back in its own tab, and only a web page", (t) => {
  const { win, embed } = load(t, EXTENSION);
  assert.equal(embed.showEmbedWebPage("https://x.com/daniel/status/1"), true);
  assert.deepEqual(win.parent.posted.at(-1), { origin: EXTENSION,
    message: { protocol: "xmatrix-embed/1", type: "show-page", href: "https://x.com/daniel/status/1" } });
  assert.equal(embed.showEmbedWebPage("javascript:alert(1)"), false);
  assert.equal(win.parent.posted.length, 1);

  // Outside the side panel, without Chrome extension runtime, the card stays a plain link.
  globalThis.window = frameWindow("https://evil.example");
  assert.equal(embed.showEmbedWebPage("https://x.com/daniel/status/1"), false);

  // In the Web app on Chrome with the extension installed, it asks the extension over externally_connectable.
  const sent = [];
  const opened = [];
  let replyWith = { ok: true };
  let lastError;
  const webWin = {
    parent: null,
    location: { origin: "https://xmatrix.sh", ancestorOrigins: [] },
    open: (...args) => opened.push(args),
    chrome: {
      runtime: {
        get lastError() { return lastError; },
        sendMessage(extensionId, message, callback) {
          sent.push({ extensionId, message });
          callback(replyWith);
        },
      },
    },
  };
  webWin.parent = webWin;
  globalThis.window = webWin;

  assert.equal(embed.showEmbedWebPage("https://x.com/daniel/status/1"), true);
  assert.deepEqual(sent.at(-1), {
    extensionId: "kaickfjmldmlelnfijaahialjpnebnak",
    message: { protocol: "xmatrix-embed/1", type: "show-page", href: "https://x.com/daniel/status/1" },
  });
  assert.equal(opened.length, 0);

  // If the extension is missing or older (lastError), fall back to opening a new tab.
  lastError = { message: "Could not establish connection." };
  replyWith = undefined;
  assert.equal(embed.showEmbedWebPage("https://x.com/daniel/status/2"), true);
  assert.deepEqual(opened, [["https://x.com/daniel/status/2", "_blank", "noopener,noreferrer"]]);

  // Plain left-click prevents navigation when handled; modifier clicks keep the native link.
  lastError = undefined;
  replyWith = { ok: true };
  let prevented = 0;
  embed.openWebPageLink({ button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, preventDefault: () => { prevented += 1; } }, "https://x.com/daniel/status/3");
  embed.openWebPageLink({ button: 0, metaKey: true, ctrlKey: false, shiftKey: false, altKey: false, preventDefault: () => { prevented += 1; } }, "https://x.com/daniel/status/3");
  assert.equal(prevented, 1);
});

test("deliverExtensionSignInCode hands PKCE code + state over externally_connectable and reports failures", async (t) => {
  const { embed } = load(t, EXTENSION);
  const sent = [];
  let replyWith = { ok: true };
  let lastError;
  const webWin = {
    parent: null,
    location: { origin: "https://xmatrix.sh", ancestorOrigins: [] },
    chrome: {
      runtime: {
        get lastError() { return lastError; },
        sendMessage(extensionId, message, callback) {
          sent.push({ extensionId, message });
          callback(replyWith);
        },
      },
    },
  };
  webWin.parent = webWin;
  globalThis.window = webWin;

  const ok = await embed.deliverExtensionSignInCode({ code: "abc123", state: "state-0123456789ab" });
  assert.deepEqual(ok, { ok: true });
  assert.deepEqual(sent.at(-1), {
    extensionId: "kaickfjmldmlelnfijaahialjpnebnak",
    message: { protocol: "xmatrix-embed/1", type: "auth-code", code: "abc123", state: "state-0123456789ab" },
  });

  replyWith = { ok: false, error: "State mismatch" };
  assert.deepEqual(
    await embed.deliverExtensionSignInCode({ code: "abc123", state: "state-0123456789ab" }),
    { ok: false, error: "State mismatch" },
  );

  lastError = { message: "Could not establish connection." };
  replyWith = undefined;
  assert.deepEqual(
    await embed.deliverExtensionSignInCode({ code: "abc123", state: "state-0123456789ab" }),
    { ok: false, error: "Could not establish connection." },
  );
});

// Each message written in the side panel carries the page beside it (browser-page.ts).
test("the side panel knows the page beside it, and messages carry only a web page", (t) => {
  const { win, embed } = load(t, EXTENSION);
  const stop = embed.subscribeEmbedPage(() => undefined);
  win.dispatch({ source: win.parent, origin: EXTENSION, data: { protocol: "xmatrix-embed/1", type: "page",
    title: "Incident 2481", href: "https://status.example.com/i/2481", text: "p99 rose" } });
  stop();
  assert.deepEqual(embed.embedBrowserPage(), { title: "Incident 2481", href: "https://status.example.com/i/2481" });
  const { browserPageMetadata, browserPageOf } = require("@xmatrix/protocol");
  const metadata = browserPageMetadata(embed.embedBrowserPage());
  assert.deepEqual(browserPageOf(metadata), { title: "Incident 2481", href: "https://status.example.com/i/2481" });
  assert.equal(browserPageOf({ browserPage: { title: "x", href: "javascript:alert(1)" } }), null);
  assert.equal(browserPageOf({ other: true }), null);
  globalThis.window = require("./extension-embed-test-frame.cjs").frameWindow("https://evil.example");
  assert.equal(embed.embedBrowserPage(), null);
});

// The composer's page chip: × takes this page off what is written, until the panel is beside another page.
test("the person can leave the page beside the panel off, until they move to another", (t) => {
  const { win, embed } = load(t, EXTENSION);
  const stop = embed.subscribeEmbedPage(() => undefined);
  let changes = 0;
  const unsubscribe = embed.subscribeEmbedBrowserPage(() => { changes += 1; });
  const show = (href, title) => win.dispatch({ source: win.parent, origin: EXTENSION,
    data: { protocol: "xmatrix-embed/1", type: "page", title, href } });
  show("https://a.example/one", "One");
  assert.deepEqual(embed.embedBrowserPage(), { title: "One", href: "https://a.example/one" });
  embed.leaveOutEmbedBrowserPage();
  assert.equal(embed.embedBrowserPage(), null);
  assert.deepEqual(embed.embedRawBrowserPage(), { title: "One", href: "https://a.example/one" });
  show("https://a.example/two", "Two");
  assert.deepEqual(embed.embedBrowserPage(), { title: "Two", href: "https://a.example/two" });
  show("https://a.example/one", "One");
  assert.equal(embed.embedBrowserPage(), null);
  embed.restoreEmbedBrowserPage();
  assert.deepEqual(embed.embedBrowserPage(), { title: "One", href: "https://a.example/one" });
  assert.ok(changes >= 4);
  unsubscribe();
  stop();
});

test("bound tabs validate, deduplicate, and announce detach/attach actions to the extension host", (t) => {
  const { win, embed } = load(t, EXTENSION);
  let received = null;
  const stop = embed.subscribeEmbedBoundTabs((update) => { received = update; });
  win.dispatch({
    source: win.parent,
    origin: EXTENSION,
    data: {
      protocol: "xmatrix-embed/1",
      type: "bound-tabs",
      channelId: "ch-42",
      tabs: [
        { tabId: 7, title: "Stripe Docs", href: "https://stripe.com/docs", current: true, active: true },
        { tabId: 7, title: "Duplicate", href: "https://stripe.com/dup" },
        { tabId: 9, title: "Bad scheme", href: "javascript:alert(1)" },
        { tabId: 12, title: "Pricing", href: "https://stripe.com/pricing" },
      ],
    },
  });
  stop();
  assert.deepEqual(received, {
    channelId: "ch-42",
    tabs: [
      { tabId: 7, title: "Stripe Docs", href: "https://stripe.com/docs", current: true, active: true },
      { tabId: 12, title: "Pricing", href: "https://stripe.com/pricing" },
    ],
  });

  embed.announceEmbedDetachTab(12);
  assert.deepEqual(win.parent.posted.at(-1)?.message, { protocol: "xmatrix-embed/1", type: "detach-tab", tabId: 12 });

  embed.announceEmbedAttachCurrentTab({ spaceId: "sp-1", channelId: "ch-42", title: "Compare pricing" });
  assert.deepEqual(win.parent.posted.at(-1)?.message, {
    protocol: "xmatrix-embed/1",
    type: "attach-current-tab",
    spaceId: "sp-1",
    channelId: "ch-42",
    title: "Compare pricing",
  });
});

// A question asked in the box on a page is shown in the panel as sending at once (Daniel 2026-11-24: too slow).
test("the question on its way is a bounded message with its own id and the page it was asked on", (t) => {
  const { embed } = load(t, EXTENSION);
  const pending = { clientMessageId: "0b6c6a3e-6f1b-4a5c-9f1e-2a9d8c7b6a51", body: "> quote\n\nis this right?",
    metadata: { browserPage: { title: "Home / X", href: "https://x.com/home" } } };
  assert.deepEqual(embed.parseEmbedPendingMessage(pending), pending);
  assert.equal(embed.parseEmbedPendingMessage({ ...pending, clientMessageId: "x" }), undefined);
  assert.equal(embed.parseEmbedPendingMessage({ ...pending, body: "   " }), undefined);
  assert.equal(embed.parseEmbedPendingMessage({ ...pending, body: "x".repeat(64 * 1024 + 1) }), undefined);
  // Only a web page goes with it; anything else the metadata holds is dropped.
  assert.deepEqual(embed.parseEmbedPendingMessage({ ...pending, metadata: { browserPage: { href: "javascript:1" }, xmatrixSystemNotice: true } }),
    { clientMessageId: pending.clientMessageId, body: pending.body });
});

test("requestPlayConsoleBucket validates extension answers and handles missing or closed Play Console tabs", async (t) => {
  const prevWindow = globalThis.window;
  t.after(() => {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  });

  // Without Chrome extension runtime, reports unavailable.
  globalThis.window = frameWindow("https://evil.example");
  const embed = require("./extension-embed.ts");
  assert.deepEqual(await embed.requestPlayConsoleBucket({ timeoutMs: 500 }), { status: "unavailable" });

  let replyWith = null;
  let lastError;
  const webWin = {
    parent: null,
    location: { origin: "https://xmatrix.sh", ancestorOrigins: [] },
    setTimeout,
    clearTimeout,
    chrome: {
      runtime: {
        get lastError() { return lastError; },
        sendMessage(_extensionId, _message, callback) {
          callback(replyWith);
        },
      },
    },
  };
  webWin.parent = webWin;
  globalThis.window = webWin;

  // Filters out any non-bucket strings from the extension reply.
  replyWith = { ok: true, value: { status: "found", buckets: ["pubsite_prod_rev_01234567890123456789", "bad", "SID=1"] } };
  assert.deepEqual(await embed.requestPlayConsoleBucket({ timeoutMs: 500 }), {
    status: "found",
    buckets: ["pubsite_prod_rev_01234567890123456789"],
  });

  // Keeps only Play Console https URLs for downloadReportsUrl.
  replyWith = { ok: true, value: { status: "not-found", downloadReportsUrl: "https://play.google.com/console/u/0/developers/1/download-reports/statistics" } };
  assert.deepEqual(await embed.requestPlayConsoleBucket({ timeoutMs: 500 }), {
    status: "not-found",
    downloadReportsUrl: "https://play.google.com/console/u/0/developers/1/download-reports/statistics",
  });
  replyWith = { ok: true, value: { status: "not-found", downloadReportsUrl: "https://evil.example/console" } };
  assert.deepEqual(await embed.requestPlayConsoleBucket({ timeoutMs: 500 }), { status: "not-found" });

  replyWith = { ok: true, value: { status: "no-tab" } };
  assert.deepEqual(await embed.requestPlayConsoleBucket({ timeoutMs: 500 }), { status: "no-tab" });

  replyWith = { ok: true, value: { status: "no-permission" } };
  assert.deepEqual(await embed.requestPlayConsoleBucket({ timeoutMs: 500 }), { status: "no-permission" });

  lastError = { message: "Extension not installed" };
  replyWith = undefined;
  assert.deepEqual(await embed.requestPlayConsoleBucket({ timeoutMs: 500 }), { status: "unavailable" });
});

test("start-conversation and minimize validate extension embed messages", (t) => {
  const { win, embed } = load(t, EXTENSION);
  const started = [];
  const stop = embed.subscribeEmbedStartConversation((start) => started.push(start));
  const payload = {
    protocol: "xmatrix-embed/1",
    type: "start-conversation",
    id: "start-1",
    body: "> quote\n\nis this right?",
    rawQuestion: "is this right?",
    title: "Pool notes",
    spaceId: "space-1",
    href: "https://a.example/pool",
    label: "Pool notes",
  };
  win.dispatch({ source: win.parent, origin: "https://evil.example", data: payload });
  win.dispatch({ source: win.parent, origin: EXTENSION, data: { ...payload, body: "   " } });
  win.dispatch({ source: win.parent, origin: EXTENSION, data: payload });
  stop();
  assert.equal(started.length, 1);
  assert.equal(started[0].id, "start-1");
  assert.equal(started[0].rawQuestion, "is this right?");
  assert.equal(started[0].href, "https://a.example/pool");

  embed.announceEmbedMinimize();
  assert.deepEqual(win.parent.posted.at(-1), {
    origin: EXTENSION,
    message: { protocol: "xmatrix-embed/1", type: "minimize" },
  });
});

test("stage-quote, early-input, and focus handoff enforce extension origin and payload bounds", (t) => {
  const { win, embed } = load(t, EXTENSION);
  const staged = [];
  let unstaged = 0;
  let cleared = 0;
  const earlyTexts = [];
  let focusRequests = 0;
  const stopStage = embed.subscribeEmbedStageQuote({
    onStage: (q) => staged.push(q),
    onUnstage: () => { unstaged += 1; },
    onHostSelectionCleared: () => { cleared += 1; },
  });
  const stopEarly = embed.subscribeEmbedEarlyInput((input) => earlyTexts.push(input.text));
  const stopFocus = embed.subscribeEmbedFocusComposer(() => { focusRequests += 1; });

  // Hostile webpage origin or non-parent source cannot inject stage-quote or early input.
  win.dispatch({
    source: win.parent,
    origin: "https://evil.example",
    data: { protocol: "xmatrix-embed/1", type: "stage-quote", id: 1, text: "Injected", label: "Evil", href: "https://evil.example" },
  });
  win.dispatch({
    source: {},
    origin: EXTENSION,
    data: { protocol: "xmatrix-embed/1", type: "stage-quote", id: 2, text: "Spoofed", label: "Evil", href: "https://evil.example" },
  });
  // Non-http(s) hrefs and empty text are rejected; oversized HTML is dropped cleanly.
  win.dispatch({
    source: win.parent,
    origin: EXTENSION,
    data: { protocol: "xmatrix-embed/1", type: "stage-quote", id: 3, text: "Valid", label: "Doc", href: "javascript:alert(1)" },
  });
  win.dispatch({
    source: win.parent,
    origin: EXTENSION,
    data: { protocol: "xmatrix-embed/1", type: "stage-quote", id: 4, text: "   ", label: "Doc", href: "https://a.example/p" },
  });
  assert.equal(staged.length, 0);

  win.dispatch({
    source: win.parent,
    origin: EXTENSION,
    data: {
      protocol: "xmatrix-embed/1",
      type: "stage-quote",
      id: 5,
      text: "  Quoted passage  ",
      label: "Article",
      href: "https://a.example/article",
      html: "<b>Quoted passage</b>",
    },
  });
  assert.deepEqual(staged, [{
    id: 5,
    text: "Quoted passage",
    label: "Article",
    href: "https://a.example/article",
    html: "<b>Quoted passage</b>",
  }]);

  win.dispatch({
    source: win.parent,
    origin: EXTENSION,
    data: {
      protocol: "xmatrix-embed/1",
      type: "stage-quote",
      id: 6,
      text: "No html when oversized",
      label: "",
      href: "https://a.example/article",
      html: "x".repeat(70_000),
    },
  });
  assert.equal(staged[1].html, undefined);
  assert.equal(staged[1].label, "a.example");

  win.dispatch({ source: win.parent, origin: EXTENSION, data: { protocol: "xmatrix-embed/1", type: "host-selection-cleared" } });
  win.dispatch({ source: win.parent, origin: EXTENSION, data: { protocol: "xmatrix-embed/1", type: "unstage-quote" } });
  win.dispatch({ source: win.parent, origin: EXTENSION, data: { protocol: "xmatrix-embed/1", type: "seed-early-input", text: "你好" } });
  win.dispatch({ source: win.parent, origin: "https://evil.example", data: { protocol: "xmatrix-embed/1", type: "seed-early-input", text: "bad" } });
  win.dispatch({ source: win.parent, origin: EXTENSION, data: { protocol: "xmatrix-embed/1", type: "focus-composer" } });
  assert.equal(cleared, 1);
  assert.equal(unstaged, 1);
  assert.deepEqual(earlyTexts, ["你好"]);
  assert.equal(focusRequests, 1);

  embed.announceEmbedQuoteState("staged");
  embed.announceEmbedEngaged();
  embed.announceEmbedContentHeight(284.2);
  embed.announceEmbedComposerReady(true);
  embed.announceEmbedComposerFocused();
  assert.deepEqual(win.parent.posted.slice(-5).map((p) => p.message), [
    { protocol: "xmatrix-embed/1", type: "quote-state", state: "staged" },
    { protocol: "xmatrix-embed/1", type: "engaged" },
    { protocol: "xmatrix-embed/1", type: "content-height", height: 285 },
    { protocol: "xmatrix-embed/1", type: "composer-ready", ready: true },
    { protocol: "xmatrix-embed/1", type: "composer-focused" },
  ]);

  stopStage();
  stopEarly();
  stopFocus();
});
