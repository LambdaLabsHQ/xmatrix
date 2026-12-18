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
import { clearAllTabThreads, clearTabThread, continuableThreads, conversationTabs, findConversationTab, findTabForPage, isTrustedWebAppOrigin, migrateTabThread, pageKey, pruneClosedTabThreads, selectBrowserReadTab, setTabThread, showWebPage, tabPageThread } from "../src/page-tab.js";

function mockChrome({ tabs = [], session = {}, local = {} } = {}) {
  const calls = { updatedTabs: [], focusedWindows: [], createdTabs: [] };
  const pick = (store, key) => {
    if (key === null || key === undefined) return { ...store };
    if (typeof key === "string") return key in store ? { [key]: store[key] } : {};
    return Object.fromEntries(key.filter((k) => k in store).map((k) => [k, store[k]]));
  };
  const remove = (store, keys) => {
    for (const key of Array.isArray(keys) ? keys : [keys]) delete store[key];
  };
  const api = {
    tabs: {
      async get(id) {
        const found = tabs.find((tab) => tab.id === id);
        if (!found) throw new Error("No tab with id");
        return found;
      },
      async query(filter = {}) {
        return tabs.filter((tab) => (filter.active === undefined || tab.active === filter.active));
      },
      async update(id, props) {
        calls.updatedTabs.push({ id, props });
        return { id, ...props };
      },
      async create(props) {
        calls.createdTabs.push(props);
        return { id: 999, ...props };
      },
    },
    windows: {
      async update(id, props) {
        calls.focusedWindows.push({ id, props });
        return { id, ...props };
      },
    },
    storage: {
      local: {
        async get(key) { return pick(local, key); },
        async set(values) { Object.assign(local, values); },
        async remove(keys) { remove(local, keys); },
      },
      session: {
        async get(key) { return pick(session, key); },
        async set(values) { Object.assign(session, values); },
        async remove(keys) { remove(session, keys); },
      },
    },
  };
  return { api, calls, local, session };
}

test("only xMatrix Web app origins are trusted for external tab-return messages", () => {
  assert.equal(isTrustedWebAppOrigin("https://xmatrix.sh"), true);
  assert.equal(isTrustedWebAppOrigin("https://beta.xmatrix.sh"), true);
  assert.equal(isTrustedWebAppOrigin("https://xmatrix.page"), true);
  assert.equal(isTrustedWebAppOrigin("https://beta.xmatrix.page"), true);
  assert.equal(isTrustedWebAppOrigin("http://xmatrix.sh"), false);
  assert.equal(isTrustedWebAppOrigin("https://evil.xmatrix.sh"), false);
  assert.equal(isTrustedWebAppOrigin("https://xmatrix.sh.evil.example"), false);
  assert.equal(isTrustedWebAppOrigin("http://localhost:3000"), false);
  assert.equal(isTrustedWebAppOrigin("http://localhost:3000", { allowLocalhost: true }), true);
  assert.equal(isTrustedWebAppOrigin("http://127.0.0.1:4173", { allowLocalhost: true }), true);
  assert.equal(isTrustedWebAppOrigin("https://localhost:3000", { allowLocalhost: true }), false);
});

test("showWebPage prefers the panel's own tab, then another matching tab, and focuses its window", async () => {
  const { api, calls } = mockChrome({
    tabs: [
      { id: 1, windowId: 10, active: false, url: "https://x.com/daniel/status/1#reply" },
      { id: 2, windowId: 20, active: true, url: "https://x.com/daniel/status/1" },
    ],
  });
  assert.equal(await showWebPage(api, "https://x.com/daniel/status/1", { preferredTabId: 1 }), true);
  assert.deepEqual(calls.updatedTabs, [{ id: 1, props: { active: true } }]);
  assert.deepEqual(calls.focusedWindows, [{ id: 10, props: { focused: true } }]);
  assert.equal(calls.createdTabs.length, 0);

  // Without a preferred tab (e.g. from the Web app), an active matching tab wins over an inactive one.
  assert.equal(await showWebPage(api, "https://x.com/daniel/status/1#other"), true);
  assert.deepEqual(calls.updatedTabs.at(-1), { id: 2, props: { active: true } });
  assert.deepEqual(calls.focusedWindows.at(-1), { id: 20, props: { focused: true } });
});

test("without web-page host permission, askThread still brings back the tab the conversation came from", async () => {
  const href = "https://x.com/daniel/status/42";
  const { api, calls } = mockChrome({
    tabs: [
      { id: 5, windowId: 11, active: false }, // URL hidden without optional host permission.
      { id: 6, windowId: 11, active: true, url: "https://xmatrix.sh/app/s/channels/c" },
    ],
    session: {
      "askThread:5": { page: pageKey(href), spaceId: "s", channelId: "c" },
    },
  });
  assert.equal(await showWebPage(api, `${href}#fragment`), true);
  assert.deepEqual(calls.updatedTabs, [{ id: 5, props: { active: true } }]);
  assert.deepEqual(calls.focusedWindows, [{ id: 11, props: { focused: true } }]);
  assert.equal(calls.createdTabs.length, 0);
});

test("a remembered tab whose visible URL moved elsewhere is not hijacked, and a closed tab opens a new one", async () => {
  const href = "https://x.com/daniel/status/42";
  const moved = mockChrome({
    tabs: [{ id: 5, windowId: 11, active: false, url: "https://x.com/home" }],
    session: { "askThread:5": { page: pageKey(href), spaceId: "s", channelId: "c" } },
  });
  assert.equal(await findTabForPage(moved.api, href), null);
  assert.equal(await showWebPage(moved.api, href), true);
  assert.deepEqual(moved.calls.createdTabs, [{ url: href }]);
  assert.equal(moved.calls.updatedTabs.length, 0);

  // Non-web URLs are refused.
  assert.equal(await showWebPage(moved.api, "javascript:alert(1)"), false);
  assert.equal(moved.calls.createdTabs.length, 1);
});

test("tabPageThread binds one thread per tab in storage.local across URL navigation and prunes closed tabs on startup", async () => {
  const { api, local } = mockChrome({
    tabs: [
      { id: 7, windowId: 1, active: true, url: "https://x.com/other/status/999" },
    ],
  });
  await setTabThread(api, 7, { page: "https://x.com/fly3nn/status/1", spaceId: "s1", channelId: "c1", title: "Thread 1" });
  await setTabThread(api, 99, { page: "https://x.com/closed/status/2", spaceId: "s1", channelId: "c2", title: "Closed Tab" });

  // Navigating to a different tweet URL in the same tab keeps the tab's thread.
  const kept = await tabPageThread(api, 7);
  assert.equal(kept?.channelId, "c1");
  assert.equal(kept?.spaceId, "s1");

  // Startup pruning removes closed tab 99 while preserving live tab 7.
  const pruned = await pruneClosedTabThreads(api);
  assert.deepEqual(pruned, ["askThread:99"]);
  assert.equal((await tabPageThread(api, 7))?.channelId, "c1");
  assert.equal(await tabPageThread(api, 99), null);
  assert.equal("askThread:99" in local, false);

  // Clicking "+" clears the tab's bound thread cleanly.
  await clearTabThread(api, 7);
  assert.equal(await tabPageThread(api, 7), null);
});

test("migrateTabThread preserves binding across tab ID replacement and clearAllTabThreads wipes all bindings on startup", async () => {
  const { api, local } = mockChrome({ tabs: [{ id: 10, windowId: 1, active: true }] });
  await setTabThread(api, 10, { page: "https://x.com/a", spaceId: "s1", channelId: "c1", title: "T1" });
  await setTabThread(api, 11, { page: "https://x.com/b", spaceId: "s1", channelId: "c2", title: "T2" });

  assert.equal(await migrateTabThread(api, 10, 42), true);
  assert.equal(await tabPageThread(api, 10), null);
  assert.equal((await tabPageThread(api, 42))?.channelId, "c1");
  assert.equal(await migrateTabThread(api, 999, 43), false);

  const cleared = await clearAllTabThreads(api);
  assert.deepEqual(cleared.sort(), ["askThread:11", "askThread:42"]);
  assert.equal(await tabPageThread(api, 42), null);
  assert.equal(await tabPageThread(api, 11), null);
  assert.equal(Object.keys(local).some((key) => key.startsWith("askThread:")), false);
});

test("findConversationTab locates the tab bound to a channelId and distinguishes closed vs unbound", async () => {
  const { api } = mockChrome({
    tabs: [
      { id: 10, windowId: 1, active: false, url: "https://x.com/daniel/status/1" },
      { id: 20, windowId: 1, active: true, url: "https://example.test/other" },
    ],
    local: {
      "askThread:10": { page: "https://x.com/daniel/status/1", spaceId: "s1", channelId: "chan-a", title: "A" },
      "askThread:99": { page: "https://x.com/closed/status/2", spaceId: "s1", channelId: "chan-closed", title: "Closed" },
    },
  });
  const live = await findConversationTab(api, "chan-a");
  assert.equal(live.hasBinding, true);
  assert.equal(live.tab?.id, 10);

  const closed = await findConversationTab(api, "chan-closed");
  assert.equal(closed.hasBinding, true);
  assert.equal(closed.tab, null);

  const missing = await findConversationTab(api, "chan-unknown");
  assert.equal(missing.hasBinding, false);
  assert.equal(missing.tab, null);
});

test("selectBrowserReadTab refuses unrelated foreground tabs with no xMatrix UI or binding", async () => {
  // Tab A has a bound thread, Tab B (bank/email) has NO xMatrix side panel or binding and is in front.
  const { api } = mockChrome({
    tabs: [
      { id: 10, windowId: 1, active: false, url: "https://x.com/daniel/status/1" },
      { id: 20, windowId: 1, active: true, url: "https://bank.example/accounts" },
    ],
    local: {
      "askThread:10": { page: "https://x.com/daniel/status/1", spaceId: "s1", channelId: "chan-a", title: "A" },
    },
  });

  // Unbound channel asking for `current` MUST NOT read foreground Tab B!
  const unrelated = await selectBrowserReadTab(api, { channelId: "chan-other", openPanelTabIds: new Set() });
  assert.equal(unrelated.tab, null);
  assert.equal(unrelated.refusal, "no-page");

  // Also refused when channelId is omitted and foreground Tab B has no xMatrix UI.
  const omitted = await selectBrowserReadTab(api, { channelId: "", openPanelTabIds: new Set() });
  assert.equal(omitted.tab, null);
  assert.equal(omitted.refusal, "no-page");

  // Bound channel `chan-a` reads its own bound Tab A — never foreground Tab B.
  const bound = await selectBrowserReadTab(api, { channelId: "chan-a", openPanelTabIds: new Set() });
  assert.equal(bound.refusal, null);
  assert.equal(bound.tab?.id, 10);

  // Foreground tab IS allowed when its own side panel is open.
  const withPanel = await selectBrowserReadTab(api, { channelId: "chan-other", openPanelTabIds: new Set([20]) });
  assert.equal(withPanel.refusal, null);
  assert.equal(withPanel.tab?.id, 20);

  // R5 #1: Unbound channel X MUST NOT read foreground tab T that is only bound to a DIFFERENT channel Y (and has no open side panel).
  const crossChannel = mockChrome({
    tabs: [{ id: 30, windowId: 1, active: true, url: "https://x.com/private-chat-y" }],
    local: {
      "askThread:30": { page: "https://x.com/private-chat-y", spaceId: "s1", channelId: "chan-y", title: "Y" },
    },
  });
  const refusedCross = await selectBrowserReadTab(crossChannel.api, { channelId: "chan-x", openPanelTabIds: new Set() });
  assert.equal(refusedCross.tab, null);
  assert.equal(refusedCross.refusal, "no-page");
});

test("selectBrowserReadTab prefers the active tab when multiple tabs are bound to the same conversation", async () => {
  const { api } = mockChrome({
    tabs: [
      { id: 10, windowId: 1, active: false, url: "https://x.com/a" },
      { id: 11, windowId: 1, active: true, url: "https://x.com/b" },
    ],
    local: {
      "askThread:10": { page: "https://x.com/a", spaceId: "s1", channelId: "chan-shared", title: "Shared" },
      "askThread:11": { page: "https://x.com/b", spaceId: "s1", channelId: "chan-shared", title: "Shared" },
    },
  });
  const chosen = await selectBrowserReadTab(api, { channelId: "chan-shared", openPanelTabIds: new Set() });
  assert.equal(chosen.refusal, null);
  assert.equal(chosen.tab?.id, 11);
});

test("a tab with no conversation is offered those other open tabs are in, in the same Space only", async () => {
  const thread = (channelId, spaceId = "s1") => ({ page: "", spaceId, channelId, title: `Thread ${channelId}`, snapshot: null });
  const pages = { c1: { title: "A pricing", host: "a.test" }, c2: { title: "", host: "b.test" } };
  const offer = (channelId, inherited = false) => ({ spaceId: "s1", channelId, title: `Thread ${channelId}`, snapshot: null,
    inherited, page: pages[channelId] });
  const { api, local } = mockChrome({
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
      // A second tab in c2 does not offer it twice.
      "askThread:6": thread("c2"),
      // A tab that closed without its entry being cleared yet is no live task.
      "askThread:77": thread("c77"),
    },
  });
  // No opener: by the tab looked at last, each conversation once, never one of another Space.
  assert.deepEqual(await continuableThreads(api, await api.tabs.get(5), "s1"), [offer("c2"), offer("c1")]);
  // A link on tab 1's page opened it: that tab's conversation first, although tab 2 was looked at later.
  assert.deepEqual(await continuableThreads(api, await api.tabs.get(4), "s1", { cameFrom: "https://a.test" }),
    [offer("c1", true), offer("c2")]);
  // Merely opened while tab 1 was in front (Chrome still names it the opener): offered, not presumed.
  assert.deepEqual(await continuableThreads(api, await api.tabs.get(4), "s1"), [offer("c2"), offer("c1")]);
  assert.deepEqual(await continuableThreads(api, await api.tabs.get(4), "s1", { cameFrom: "https://elsewhere.test" }),
    [offer("c2"), offer("c1")]);
  // A tab already in a conversation is offered nothing, and so is a Space with no open conversation.
  assert.deepEqual(await continuableThreads(api, await api.tabs.get(1), "s1"), []);
  assert.deepEqual(await continuableThreads(api, await api.tabs.get(5), "empty-space"), []);
  // The list is short however many tabs are open.
  for (let id = 10; id < 16; id += 1) local[`askThread:${id}`] = thread(`more${id}`);
  const many = mockChrome({ tabs: [...Array.from({ length: 6 }, (_, n) => ({ id: 10 + n, url: "https://m.test/" })), { id: 5, url: "https://e.test/" }], local });
  assert.equal((await continuableThreads(many.api, await many.api.tabs.get(5), "s1")).length, 3);
});

test("conversationTabs names only the open tabs joined to that conversation", async () => {
  const thread = (channelId) => ({ page: "", spaceId: "s1", channelId, title: "", snapshot: null });
  const { api } = mockChrome({
    tabs: [
      { id: 1, url: "https://a.test/pricing" },
      { id: 2, url: "https://b.test/pricing" },
      { id: 3, url: "https://bank.test/account" },
      { id: 4, url: "chrome://settings" },
    ],
    local: { "askThread:1": thread("c1"), "askThread:2": thread("c1"), "askThread:3": thread("c2"),
      "askThread:4": thread("c1"), "askThread:9": thread("c1") },
  });
  assert.deepEqual((await conversationTabs(api, "c1")).map((tab) => tab.id), [1, 2]);
  assert.deepEqual(await conversationTabs(api, ""), []);
});

test("isOwnWebAppUrl excludes xMatrix Web App and Auth/Hub routes while preserving public reading pages", () => {
  for (const excluded of [
    "https://xmatrix.page/app",
    "https://xmatrix.page/app/",
    "https://xmatrix.page/app/space-1/channels/ch-1",
    "https://xmatrix.page/app?view=messages",
    "https://beta.xmatrix.page/app/space-1/pages/p-1",
    "https://xmatrix.sh/app",
    "https://beta.xmatrix.sh/workspace",
    "https://xmatrix.page/login",
    "https://xmatrix.page/login?extension_auth=1",
    "https://xmatrix.page/login/password",
    "https://xmatrix.page/reset-password",
    "https://xmatrix.page/upgrade-required",
    "https://xmatrix.page/billing",
    "https://xmatrix.page/console",
    "https://xmatrix.page/account/delete",
    "https://xmatrix.page/oauth/authorize",
    "https://xmatrix.page/connect/github",
    "https://xmatrix.page/spaces/invite/tok",
    "https://xmatrix.page/spaces/join/sp",
    "https://xmatrix.page/channels/c1",
    "https://auth.xmatrix.page/api/auth/session",
    "https://xmatrix-hub.xmatrix.sh/api/health",
    "https://hub.xmatrix.page/",
    "https://beta-hub.xmatrix.page/status",
  ]) {
    assert.equal(isOwnWebAppUrl(excluded), true, `expected excluded: ${excluded}`);
  }

  for (const allowed of [
    "",
    "not a url",
    "https://xmatrix.page/",
    "https://xmatrix.page/docs/getting-started",
    "https://xmatrix.page/zh/docs/cli",
    "https://xmatrix.page/p/public-page-id",
    "https://xmatrix.page/f/public-flow-id",
    "https://xmatrix.page/releases/5.1.28",
    "https://xmatrix.page/models",
    "https://xmatrix.page/apple",
    "https://beta.xmatrix.page/docs/api",
    "https://example.com/app/space-1/channels/ch-1",
    "http://localhost:3000/app",
    "http://127.0.0.1:4173/app",
  ]) {
    assert.equal(isOwnWebAppUrl(allowed), false, `expected allowed: ${allowed}`);
  }
});

test("OWN_WEB_APP_EXCLUDE_MATCHES and selection.js inline Web App rules stay in lockstep with own-web-app.js", () => {
  for (const origin of WEB_APP_ORIGINS) {
    for (const prefix of WEB_APP_PATH_PREFIXES) {
      assert.ok(OWN_WEB_APP_EXCLUDE_MATCHES.includes(`${origin}${prefix}`), `missing exact match ${origin}${prefix}`);
      assert.ok(OWN_WEB_APP_EXCLUDE_MATCHES.includes(`${origin}${prefix}?*`), `missing query match ${origin}${prefix}?*`);
      assert.ok(OWN_WEB_APP_EXCLUDE_MATCHES.includes(`${origin}${prefix}/*`), `missing subpath match ${origin}${prefix}/*`);
    }
  }
  for (const origin of OWN_SERVICE_ORIGINS) {
    assert.ok(OWN_WEB_APP_EXCLUDE_MATCHES.includes(`${origin}/*`), `missing service match ${origin}/*`);
  }
  for (const pattern of OWN_WEB_APP_EXCLUDE_MATCHES) {
    assert.match(pattern, /^https:\/\/[^/]+\/.+$/u, `valid Chrome match pattern: ${pattern}`);
  }

  const selectionSrc = fs.readFileSync(
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/selection.js"),
    "utf8",
  );
  for (const origin of [...WEB_APP_ORIGINS, ...OWN_SERVICE_ORIGINS]) {
    assert.ok(selectionSrc.includes(`"${origin}"`), `selection.js missing origin ${origin}`);
  }
  for (const prefix of WEB_APP_PATH_PREFIXES) {
    assert.ok(selectionSrc.includes(`"${prefix}"`), `selection.js missing path prefix ${prefix}`);
  }
});

test("xMatrix Web App tabs are excluded from conversationTabs, continuableThreads, and selectBrowserReadTab", async () => {
  const thread = (channelId) => ({ page: "https://example.test/doc", spaceId: "s1", channelId, title: "Doc", snapshot: null });
  const { api } = mockChrome({
    tabs: [
      { id: 1, active: false, url: "https://example.test/doc", title: "Doc", lastAccessed: 100 },
      { id: 2, active: true, url: "https://xmatrix.page/app/s1/channels/c1", title: "xMatrix", lastAccessed: 200 },
      { id: 3, active: false, url: "https://beta.xmatrix.page/app/s1/pages/p1", title: "Beta", lastAccessed: 300 },
    ],
    local: {
      "askThread:1": thread("c1"),
      "askThread:2": { page: "https://xmatrix.page/app/s1/channels/c1", spaceId: "s1", channelId: "c2", title: "App", snapshot: null },
      "askThread:3": thread("c1"),
    },
  });

  // Tab 3 navigated into xMatrix Web App, so only tab 1 counts as a conversation tab for c1.
  assert.deepEqual((await conversationTabs(api, "c1")).map((t) => t.id), [1]);
  // Tab 2 is on xMatrix Web App, so Ask-in offers nothing on it, and tab 2 is not offered to others.
  assert.deepEqual(await continuableThreads(api, await api.tabs.get(2), "s1"), []);
  const extTab = { id: 4, url: "https://other.test/page" };
  assert.deepEqual((await continuableThreads(api, extTab, "s1")).map((o) => o.channelId), ["c1"]);
  // Foreground Web App tab is refused by xmatrix browse even if its panel ID was open.
  assert.deepEqual(
    await selectBrowserReadTab(api, { channelId: "unbound", openPanelTabIds: new Set([2]) }),
    { tab: null, refusal: "no-page" },
  );
  // A conversation bound only to a Web App tab is refused.
  assert.deepEqual(
    await selectBrowserReadTab(api, { channelId: "c2", openPanelTabIds: new Set([2]) }),
    { tab: null, refusal: "not-open" },
  );
});
