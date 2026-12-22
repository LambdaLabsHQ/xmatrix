import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  OWN_SERVICE_ORIGINS,
  OWN_WEB_APP_EXCLUDE_MATCHES,
  WEB_APP_ORIGINS,
  WEB_APP_PATH_PREFIXES,
  isOwnWebAppUrl,
} from "../src/own-web-app.js";
import {
  clearAllTabThreads,
  clearTabThread,
  continuableThreads,
  conversationTabs,
  findConversationTab,
  findTabForPage,
  isTrustedWebAppOrigin,
  migrateTabThread,
  pageKey,
  pruneClosedTabThreads,
  selectBrowserReadTab,
  setTabThread,
  showWebPage,
  tabPageThread,
} from "../src/page-tab.js";
import { askablePageUrl, capturableUrl, discussionTitle, pagePassage, pageTitle } from "../src/passage.js";
import {
  extractPlayBucketsFromText,
  findOpenPlayConsoleBuckets,
  isPlayConsoleUrl,
  isPlayDownloadReportsUrl,
  playDownloadReportsUrl,
  readPlayBucketsFromTab,
  scanDocumentForPlayBuckets,
} from "../src/play-reports-bucket.js";
import {
  classifySessionResult,
  decideSignedOutPresentation,
  isAuthErrorLike,
} from "../src/sidepanel-error-state.js";
import { mockTabsChrome } from "./chrome-harness.mjs";

test("trusted web origins, showWebPage routing, and per-tab thread lifecycle", async () => {
  for (const [origin, opts, expected] of [
    ["https://xmatrix.sh", undefined, true],
    ["https://beta.xmatrix.sh", undefined, true],
    ["https://xmatrix.page", undefined, true],
    ["https://beta.xmatrix.page", undefined, true],
    ["http://xmatrix.sh", undefined, false],
    ["https://evil.xmatrix.sh", undefined, false],
    ["https://xmatrix.sh.evil.example", undefined, false],
    ["http://localhost:3000", undefined, false],
    ["http://localhost:3000", { allowLocalhost: true }, true],
    ["http://127.0.0.1:4173", { allowLocalhost: true }, true],
    ["https://localhost:3000", { allowLocalhost: true }, false],
  ]) {
    assert.equal(isTrustedWebAppOrigin(origin, opts), expected, origin);
  }

  const show = mockTabsChrome({
    tabs: [
      { id: 1, windowId: 10, active: false, url: "https://x.com/daniel/status/1#reply" },
      { id: 2, windowId: 20, active: true, url: "https://x.com/daniel/status/1" },
    ],
  });
  assert.equal(await showWebPage(show.api, "https://x.com/daniel/status/1", { preferredTabId: 1 }), true);
  assert.deepEqual(show.calls.updatedTabs, [{ id: 1, props: { active: true } }]);
  assert.deepEqual(show.calls.focusedWindows, [{ id: 10, props: { focused: true } }]);
  assert.equal(await showWebPage(show.api, "https://x.com/daniel/status/1#other"), true);
  assert.deepEqual(show.calls.updatedTabs.at(-1), { id: 2, props: { active: true } });

  const href = "https://x.com/daniel/status/42";
  const hiddenUrl = mockTabsChrome({
    tabs: [
      { id: 5, windowId: 11, active: false },
      { id: 6, windowId: 11, active: true, url: "https://xmatrix.sh/app/s/channels/c" },
    ],
    session: { "askThread:5": { page: pageKey(href), spaceId: "s", channelId: "c" } },
  });
  assert.equal(await showWebPage(hiddenUrl.api, `${href}#fragment`), true);
  assert.deepEqual(hiddenUrl.calls.updatedTabs, [{ id: 5, props: { active: true } }]);

  const moved = mockTabsChrome({
    tabs: [{ id: 5, windowId: 11, active: false, url: "https://x.com/home" }],
    session: { "askThread:5": { page: pageKey(href), spaceId: "s", channelId: "c" } },
  });
  assert.equal(await findTabForPage(moved.api, href), null);
  assert.equal(await showWebPage(moved.api, href), true);
  assert.deepEqual(moved.calls.createdTabs, [{ url: href }]);
  assert.equal(await showWebPage(moved.api, "javascript:alert(1)"), false);

  const lifecycle = mockTabsChrome({ tabs: [{ id: 7, windowId: 1, active: true, url: "https://x.com/other" }] });
  await setTabThread(lifecycle.api, 7, { page: "https://x.com/fly3nn/status/1", spaceId: "s1", channelId: "c1", title: "T1" });
  await setTabThread(lifecycle.api, 99, { page: "https://x.com/closed/status/2", spaceId: "s1", channelId: "c2", title: "Closed" });
  assert.equal((await tabPageThread(lifecycle.api, 7))?.channelId, "c1");
  assert.deepEqual(await pruneClosedTabThreads(lifecycle.api), ["askThread:99"]);
  assert.equal("askThread:99" in lifecycle.local, false);
  await clearTabThread(lifecycle.api, 7);
  assert.equal(await tabPageThread(lifecycle.api, 7), null);

  const migrate = mockTabsChrome({ tabs: [{ id: 10, windowId: 1, active: true }] });
  await setTabThread(migrate.api, 10, { page: "https://x.com/a", spaceId: "s1", channelId: "c1", title: "T1" });
  await setTabThread(migrate.api, 11, { page: "https://x.com/b", spaceId: "s1", channelId: "c2", title: "T2" });
  assert.equal(await migrateTabThread(migrate.api, 10, 42), true);
  assert.equal(await migrateTabThread(migrate.api, 999, 43), false);
  assert.equal((await tabPageThread(migrate.api, 42))?.channelId, "c1");
  assert.deepEqual((await clearAllTabThreads(migrate.api)).sort(), ["askThread:11", "askThread:42"]);
});

test("conversation tabs, browser-read fail-closed selection, continuable threads, and own web-app exclusion", async () => {
  const { api } = mockTabsChrome({
    tabs: [
      { id: 10, windowId: 1, active: false, url: "https://x.com/daniel/status/1" },
      { id: 20, windowId: 1, active: true, url: "https://bank.example/accounts" },
    ],
    local: {
      "askThread:10": { page: "https://x.com/daniel/status/1", spaceId: "s1", channelId: "chan-a", title: "A" },
      "askThread:99": { page: "https://x.com/closed/status/2", spaceId: "s1", channelId: "chan-closed", title: "Closed" },
    },
  });
  assert.equal((await findConversationTab(api, "chan-a")).tab?.id, 10);
  assert.deepEqual(await findConversationTab(api, "chan-closed"), { hasBinding: true, tab: null });
  assert.deepEqual(await findConversationTab(api, "chan-unknown"), { hasBinding: false, tab: null });

  assert.deepEqual(await selectBrowserReadTab(api, { channelId: "chan-other", openPanelTabIds: new Set() }), { tab: null, refusal: "no-page" });
  assert.deepEqual(await selectBrowserReadTab(api, { channelId: "", openPanelTabIds: new Set() }), { tab: null, refusal: "no-page" });
  assert.equal((await selectBrowserReadTab(api, { channelId: "chan-a", openPanelTabIds: new Set() })).tab?.id, 10);
  assert.equal((await selectBrowserReadTab(api, { channelId: "chan-other", openPanelTabIds: new Set([20]) })).tab?.id, 20);

  const cross = mockTabsChrome({
    tabs: [{ id: 30, windowId: 1, active: true, url: "https://x.com/private-chat-y" }],
    local: { "askThread:30": { page: "https://x.com/private-chat-y", spaceId: "s1", channelId: "chan-y", title: "Y" } },
  });
  assert.deepEqual(await selectBrowserReadTab(cross.api, { channelId: "chan-x", openPanelTabIds: new Set() }), { tab: null, refusal: "no-page" });

  const multi = mockTabsChrome({
    tabs: [
      { id: 10, windowId: 1, active: false, url: "https://x.com/a" },
      { id: 11, windowId: 1, active: true, url: "https://x.com/b" },
    ],
    local: {
      "askThread:10": { page: "https://x.com/a", spaceId: "s1", channelId: "chan-shared", title: "S" },
      "askThread:11": { page: "https://x.com/b", spaceId: "s1", channelId: "chan-shared", title: "S" },
    },
  });
  assert.equal((await selectBrowserReadTab(multi.api, { channelId: "chan-shared", openPanelTabIds: new Set() })).tab?.id, 11);

  const thread = (channelId, spaceId = "s1") => ({ page: "", spaceId, channelId, title: `Thread ${channelId}`, snapshot: null });
  const pages = { c1: { title: "A pricing", host: "a.test" }, c2: { title: "", host: "b.test" } };
  const offer = (channelId, inherited = false) => ({
    spaceId: "s1",
    channelId,
    title: `Thread ${channelId}`,
    snapshot: null,
    inherited,
    page: pages[channelId],
  });
  const cont = mockTabsChrome({
    tabs: [
      { id: 1, url: "https://a.test/pricing", title: "A pricing", lastAccessed: 100 },
      { id: 2, url: "https://b.test/pricing", lastAccessed: 300 },
      { id: 3, url: "https://c.test/", lastAccessed: 900 },
      { id: 4, url: "https://d.test/", lastAccessed: 50, openerTabId: 1 },
      { id: 5, url: "https://e.test/", lastAccessed: 60 },
      { id: 6, url: "https://b.test/faq", lastAccessed: 200 },
    ],
    local: {
      "askThread:1": thread("c1"),
      "askThread:2": thread("c2"),
      "askThread:3": thread("c3", "other-space"),
      "askThread:6": thread("c2"),
      "askThread:77": thread("c77"),
    },
  });
  assert.deepEqual(await continuableThreads(cont.api, await cont.api.tabs.get(5), "s1"), [offer("c2"), offer("c1")]);
  assert.deepEqual(await continuableThreads(cont.api, await cont.api.tabs.get(4), "s1", { cameFrom: "https://a.test" }), [offer("c1", true), offer("c2")]);
  assert.deepEqual(await continuableThreads(cont.api, await cont.api.tabs.get(4), "s1"), [offer("c2"), offer("c1")]);
  assert.deepEqual(await continuableThreads(cont.api, await cont.api.tabs.get(1), "s1"), []);
  assert.deepEqual(await continuableThreads(cont.api, await cont.api.tabs.get(5), "empty-space"), []);
  for (let id = 10; id < 16; id += 1) cont.local[`askThread:${id}`] = thread(`more${id}`);
  const many = mockTabsChrome({
    tabs: [...Array.from({ length: 6 }, (_, n) => ({ id: 10 + n, url: "https://m.test/" })), { id: 5, url: "https://e.test/" }],
    local: cont.local,
  });
  assert.equal((await continuableThreads(many.api, await many.api.tabs.get(5), "s1")).length, 3);

  const conv = mockTabsChrome({
    tabs: [
      { id: 1, active: false, url: "https://example.test/doc", title: "Doc", lastAccessed: 100 },
      { id: 2, active: true, url: "https://xmatrix.page/app/s1/channels/c1", title: "xMatrix", lastAccessed: 200 },
      { id: 3, active: false, url: "https://beta.xmatrix.page/app/s1/pages/p1", title: "Beta", lastAccessed: 300 },
      { id: 4, active: false, url: "chrome://settings" },
    ],
    local: {
      "askThread:1": thread("c1"),
      "askThread:2": { page: "https://xmatrix.page/app/s1/channels/c1", spaceId: "s1", channelId: "c2", title: "App", snapshot: null },
      "askThread:3": thread("c1"),
      "askThread:4": thread("c1"),
    },
  });
  assert.deepEqual((await conversationTabs(conv.api, "c1")).map((t) => t.id), [1]);
  assert.deepEqual(await conversationTabs(conv.api, ""), []);
  assert.deepEqual(await continuableThreads(conv.api, await conv.api.tabs.get(2), "s1"), []);
  assert.deepEqual(await selectBrowserReadTab(conv.api, { channelId: "unbound", openPanelTabIds: new Set([2]) }), { tab: null, refusal: "no-page" });
  assert.deepEqual(await selectBrowserReadTab(conv.api, { channelId: "c2", openPanelTabIds: new Set([2]) }), { tab: null, refusal: "not-open" });

  for (const excluded of [
    "https://xmatrix.page/app",
    "https://xmatrix.page/app/space-1/channels/ch-1",
    "https://beta.xmatrix.page/app/space-1/pages/p-1",
    "https://xmatrix.sh/app",
    "https://beta.xmatrix.sh/workspace",
    "https://xmatrix.page/login?extension_auth=1",
    "https://xmatrix.page/billing",
    "https://auth.xmatrix.page/api/auth/session",
    "https://xmatrix-hub.xmatrix.sh/api/health",
    "https://beta-hub.xmatrix.page/status",
  ]) {
    assert.equal(isOwnWebAppUrl(excluded), true, excluded);
  }
  for (const allowed of [
    "",
    "not a url",
    "https://xmatrix.page/",
    "https://xmatrix.page/docs/getting-started",
    "https://xmatrix.page/p/public-page-id",
    "https://example.com/app/space-1/channels/ch-1",
    "http://localhost:3000/app",
  ]) {
    assert.equal(isOwnWebAppUrl(allowed), false, allowed);
  }

  for (const origin of WEB_APP_ORIGINS) {
    for (const prefix of WEB_APP_PATH_PREFIXES) {
      assert.ok(OWN_WEB_APP_EXCLUDE_MATCHES.includes(`${origin}${prefix}`));
      assert.ok(OWN_WEB_APP_EXCLUDE_MATCHES.includes(`${origin}${prefix}?*`));
      assert.ok(OWN_WEB_APP_EXCLUDE_MATCHES.includes(`${origin}${prefix}/*`));
    }
  }
  for (const origin of OWN_SERVICE_ORIGINS) {
    assert.ok(OWN_WEB_APP_EXCLUDE_MATCHES.includes(`${origin}/*`));
  }
  const selectionSrc = fs.readFileSync(
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/selection.js"),
    "utf8",
  );
  for (const token of [...WEB_APP_ORIGINS, ...OWN_SERVICE_ORIGINS, ...WEB_APP_PATH_PREFIXES]) {
    assert.ok(selectionSrc.includes(`"${token}"`), `selection.js missing ${token}`);
  }
});

test("passage normalization, Play Console bucket scanning, and sidepanel error-state classification", async (t) => {
  assert.deepEqual(
    pagePassage({ text: " line\r\nnext ", title: "Issue\n  #12", url: "https://example.test/a", target: "new" }),
    { text: "line\nnext", label: "Issue #12", href: "https://example.test/a", target: "new" },
  );
  assert.equal(pagePassage({ text: "x", title: "S", url: "chrome://settings", target: "new" }), null);
  assert.equal(pagePassage({ text: "x", title: "T", url: "javascript:alert(1)", target: "current" }), null);
  assert.equal(pagePassage({ text: "x", title: "T", url: "https://example.test", target: "all" }), null);
  assert.equal(pagePassage({ text: "y".repeat(30_000), title: "T", url: "https://example.test", target: "current" }).text.length, 20_000);
  assert.equal(discussionTitle(`  ${"w".repeat(80)} `), `“${"w".repeat(59)}…”`);
  assert.equal(pageTitle("(99+ 封私信 / 1 条消息) 首页 - 知乎"), "首页 - 知乎");
  assert.equal(pageTitle("(3) Inbox  -\n Gmail"), "Inbox - Gmail");
  assert.equal(pageTitle("(1) (2) Feed"), "Feed");
  assert.equal(pageTitle("(Draft) RFC"), "(Draft) RFC");
  assert.equal(pageTitle("(12)"), "(12)");
  assert.equal(pageTitle({}), "");
  const exact = "文".repeat(300);
  assert.equal(pageTitle(exact), exact);
  const prefix = "文".repeat(298);
  assert.equal(pageTitle(`(42) ${prefix}📷 and more`), `${prefix}…`);
  assert.equal(capturableUrl("https://xmatrix.page/app/s1/channels/c1"), "https://xmatrix.page/app/s1/channels/c1");
  assert.equal(askablePageUrl("https://xmatrix.page/app/s1/channels/c1"), null);
  assert.equal(pagePassage({ text: "hi", title: "Docs", url: "https://xmatrix.page/docs/cli", target: "new" })?.href, "https://xmatrix.page/docs/cli");

  assert.equal(isPlayConsoleUrl("https://play.google.com/console/u/0/developers/123/download-reports/statistics"), true);
  assert.equal(isPlayConsoleUrl("https://play.google.com/store/apps/details?id=sh.xmatrix.app"), false);
  assert.equal(isPlayDownloadReportsUrl("https://play.google.com/console/u/0/developers/123/download-reports/statistics"), true);
  assert.equal(isPlayDownloadReportsUrl("https://play.google.com/console/u/0/developers/123/app-list"), false);
  assert.equal(
    playDownloadReportsUrl("https://play.google.com/console/u/1/developers/9876543210/app-list"),
    "https://play.google.com/console/u/1/developers/9876543210/download-reports/statistics",
  );
  assert.equal(playDownloadReportsUrl("https://example.com"), "https://play.google.com/console/developers");
  assert.deepEqual(
    extractPlayBucketsFromText("gs://pubsite_prod_rev_01234567890123456789/stats/ pubsite_prod_1234567890 pubsite_prod_rev_123"),
    ["pubsite_prod_rev_01234567890123456789", "pubsite_prod_1234567890"],
  );

  const prevLocation = globalThis.location;
  const prevDocument = globalThis.document;
  t.after(() => {
    if (prevLocation === undefined) delete globalThis.location;
    else globalThis.location = prevLocation;
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
  });
  let cookieReads = 0;
  const makeDoc = (body) => ({ get cookie() { cookieReads += 1; return "SID=pubsite_prod_rev_99999999999999999999"; }, body });
  globalThis.location = new URL("https://example.com/console");
  globalThis.document = makeDoc({ innerText: "gs://pubsite_prod_rev_11111111111111111111/stats/" });
  assert.deepEqual(scanDocumentForPlayBuckets(), []);
  globalThis.location = new URL("https://play.google.com/console/u/0/developers/1/download-reports/statistics");
  globalThis.document = makeDoc({
    innerText: "Copy Cloud Storage URI",
    children: [
      { tagName: "SCRIPT", innerText: "pubsite_prod_rev_22222222222222222222" },
      { tagName: "INPUT", type: "password", value: "pubsite_prod_rev_33333333333333333333" },
      { tagName: "BUTTON", getAttribute: (n) => (n === "data-clipboard-text" ? "gs://pubsite_prod_rev_01234567890123456789/stats/" : null) },
      { tagName: "A", getAttribute: (n) => (n === "href" ? "https://console.cloud.google.com/storage/browser/pubsite_prod_rev_09876543210987654321" : null) },
    ],
  });
  assert.deepEqual(scanDocumentForPlayBuckets(), ["pubsite_prod_rev_01234567890123456789", "pubsite_prod_rev_09876543210987654321"]);
  assert.equal(cookieReads, 0);

  const executed = [];
  const playApi = {
    permissions: { async contains() { return true; } },
    tabs: {
      async query() {
        return [
          { id: 1, active: true, url: "https://play.google.com/console/u/0/developers/1/app-list" },
          { id: 2, active: false, url: "https://play.google.com/console/u/0/developers/1/download-reports/statistics" },
        ];
      },
    },
    scripting: {
      async executeScript({ target }) {
        executed.push(target.tabId);
        return [{ result: target.tabId === 2 ? ["pubsite_prod_rev_01234567890123456789", "evil"] : [] }];
      },
    },
  };
  assert.deepEqual(await readPlayBucketsFromTab(playApi, 2), ["pubsite_prod_rev_01234567890123456789"]);
  executed.length = 0;
  assert.deepEqual(await findOpenPlayConsoleBuckets(playApi), { status: "found", buckets: ["pubsite_prod_rev_01234567890123456789"] });
  assert.equal(executed[0], 2);
  assert.deepEqual(await findOpenPlayConsoleBuckets({ permissions: { async contains() { return false; } } }), { status: "no-permission", buckets: [] });
  assert.deepEqual(
    await findOpenPlayConsoleBuckets({
      permissions: {
        async contains() {
          return true;
        },
      },
      tabs: {
        async query() {
          return [];
        },
      },
    }),
    { status: "no-tab", buckets: [] },
  );
  assert.equal(
    (await findOpenPlayConsoleBuckets({
      permissions: { async contains() { return true; } },
      tabs: { async query() { return [{ id: 7, active: true, url: "https://play.google.com/console/u/0/developers/555/app-list" }]; } },
      scripting: { async executeScript() { return [{ result: [] }]; } },
    })).status,
    "not-found",
  );

  assert.equal(isAuthErrorLike({ code: "signed_out" }), true);
  assert.equal(isAuthErrorLike({ error: "Your session has ended. Sign in again." }), true);
  assert.equal(isAuthErrorLike("HTTP 401 unauthorized"), true);
  assert.equal(isAuthErrorLike("xMatrix could not be reached."), false);
  assert.equal(classifySessionResult({ error: new Error("xMatrix could not be reached.") }).kind, "transient");
  assert.equal(classifySessionResult({ error: Object.assign(new Error("Sign in first"), { code: "signed_out" }) }).kind, "signed-out");
  assert.equal(classifySessionResult({ session: null }).kind, "signed-out");
  assert.equal(classifySessionResult({ session: { token: "tok" } }).kind, "session");
  assert.equal(decideSignedOutPresentation({ appLoaded: true, explicitSignOut: false, signIn: null }).keepAppMounted, true);
  assert.equal(decideSignedOutPresentation({ appLoaded: true, explicitSignOut: false, signIn: {} }).showCancel, true);
  assert.equal(decideSignedOutPresentation({ appLoaded: true, explicitSignOut: false, signIn: { error: "expired" } }).actionLabel, "Start again");
  assert.equal(decideSignedOutPresentation({ appLoaded: true, explicitSignOut: true, signIn: null }).keepAppMounted, false);
});
