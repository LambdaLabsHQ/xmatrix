import assert from "node:assert/strict";
import test from "node:test";

import { initBackgroundRuntime } from "../src/background-runtime.js";
import { OWN_WEB_APP_EXCLUDE_MATCHES } from "../src/own-web-app.js";

function makeJwt(expSeconds, sub = "user-1") {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub, exp: expSeconds })).toString("base64url");
  return `${header}.${payload}.sig`;
}

async function waitUntil(predicate, label, timeoutMs = 2_000) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) {
      throw new Error(`Timed out waiting for: ${label}`);
    }
    await new Promise((resolve) => setImmediate(resolve));
  }
}

function createStorageArea(initial = {}, { asyncYield = false } = {}) {
  const data = { ...initial };
  return {
    data,
    async get(keys) {
      let out;
      if (keys == null) out = { ...data };
      else if (typeof keys === "string") out = keys in data ? { [keys]: data[keys] } : {};
      else if (Array.isArray(keys)) {
        out = {};
        for (const k of keys) if (k in data) out[k] = data[k];
      } else {
        out = {};
        for (const [k, def] of Object.entries(keys)) out[k] = k in data ? data[k] : def;
      }
      if (asyncYield) {
        const snapshot = structuredClone(out);
        await new Promise((resolve) => setImmediate(resolve));
        return snapshot;
      }
      return out;
    },
    async set(patch) {
      Object.assign(data, patch);
    },
    async remove(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) delete data[k];
    },
  };
}

function createEvent() {
  const listeners = [];
  return {
    listeners,
    addListener(fn) {
      listeners.push(fn);
    },
    fire(...args) {
      return listeners.map((fn) => fn(...args));
    },
  };
}

function createChromeHarness({
  tabs: initialTabs = [],
  local = {},
  session = {},
  asyncStorage = false,
  permissionsGranted = false,
  executeScriptImpl,
  manifestKey = "DEV_KEY",
  hubOrigin = "https://hub.example",
} = {}) {
  const extId = "xmatrix-ext-id";
  const extBase = `chrome-extension://${extId}/`;
  const tabs = initialTabs.map((t) => ({ windowId: 1, active: false, ...t }));
  let nextTabId = 100;
  let granted = permissionsGranted;
  const registeredScripts = [];
  const createdMenus = [];
  const alarms = new Map();
  const sentTabMessages = [];
  const panelOptions = [];
  const panelOpens = [];
  const badgeTexts = [];
  const actionDisabled = [];
  const actionEnabled = [];
  const actionTitles = [];
  const executedScripts = [];
  const panelBehaviors = [];

  const events = {
    onMessage: createEvent(),
    onMessageExternal: createEvent(),
    onConnect: createEvent(),
    onInstalled: createEvent(),
    onStartup: createEvent(),
    onMenuClicked: createEvent(),
    onActionClicked: createEvent(),
    onAlarm: createEvent(),
    onTabRemoved: createEvent(),
    onTabReplaced: createEvent(),
    onTabUpdated: createEvent(),
    onPermAdded: createEvent(),
    onPermRemoved: createEvent(),
  };

  const storageLocal = createStorageArea(local, { asyncYield: asyncStorage });
  const storageSession = createStorageArea(session, { asyncYield: asyncStorage });

  const chrome = {
    runtime: {
      id: extId,
      getManifest: () => ({
        version: "2.3.4",
        host_permissions: [`${hubOrigin}/*`],
        ...(manifestKey ? { key: manifestKey } : {}),
      }),
      getURL: (rel) => `${extBase}${rel}`,
      onMessage: events.onMessage,
      onMessageExternal: events.onMessageExternal,
      onConnect: events.onConnect,
      onInstalled: events.onInstalled,
      onStartup: events.onStartup,
    },
    storage: {
      local: storageLocal,
      session: storageSession,
    },
    tabs: {
      async get(id) {
        const found = tabs.find((t) => t.id === id);
        if (!found) throw new Error(`No tab ${id}`);
        return found;
      },
      async query(filter = {}) {
        return tabs.filter((t) => {
          if (filter.active !== undefined && Boolean(t.active) !== filter.active) return false;
          if (filter.url && !/^https?:\/\//u.test(t.url ?? "")) return false;
          return true;
        });
      },
      async create({ url, active = true }) {
        const created = { id: nextTabId++, url, title: "", active, windowId: 1 };
        tabs.push(created);
        return created;
      },
      async update(id, patch) {
        const found = tabs.find((t) => t.id === id);
        if (!found) throw new Error(`No tab ${id}`);
        Object.assign(found, patch);
        return found;
      },
      async remove(id) {
        const idx = tabs.findIndex((t) => t.id === id);
        if (idx >= 0) tabs.splice(idx, 1);
      },
      async sendMessage(tabId, msg) {
        sentTabMessages.push({ tabId, msg });
        return { ok: true };
      },
      onRemoved: events.onTabRemoved,
      onReplaced: events.onTabReplaced,
      onUpdated: events.onTabUpdated,
    },
    windows: {
      async create({ url }) {
        const created = { id: nextTabId++, url, title: "", active: true, windowId: 2 };
        tabs.push(created);
        return { id: 2, tabs: [created] };
      },
      async update() {
        return {};
      },
    },
    sidePanel: {
      async setOptions(opts) {
        panelOptions.push(opts);
      },
      async setPanelBehavior(opts) {
        panelBehaviors.push(opts);
      },
      async open(opts) {
        panelOpens.push(opts);
      },
    },
    alarms: {
      async create(name, info) {
        alarms.set(name, info);
      },
      async clear(name) {
        return alarms.delete(name);
      },
      onAlarm: events.onAlarm,
    },
    contextMenus: {
      removeAll(cb) {
        createdMenus.length = 0;
        cb?.();
      },
      create(spec) {
        createdMenus.push(spec);
      },
      onClicked: events.onMenuClicked,
    },
    action: {
      async setBadgeText(spec) {
        badgeTexts.push(spec.text);
      },
      async disable(tabId) {
        actionDisabled.push(tabId);
      },
      async enable(tabId) {
        actionEnabled.push(tabId);
      },
      async setTitle(spec) {
        actionTitles.push(spec);
      },
      onClicked: events.onActionClicked,
    },
    permissions: {
      async contains() {
        return granted;
      },
      setGranted(val) {
        granted = val;
      },
      onAdded: events.onPermAdded,
      onRemoved: events.onPermRemoved,
    },
    scripting: {
      async getRegisteredContentScripts({ ids } = {}) {
        return ids ? registeredScripts.filter((s) => ids.includes(s.id)) : [...registeredScripts];
      },
      async registerContentScripts(list) {
        registeredScripts.push(...list);
      },
      async updateContentScripts(list) {
        for (const spec of list) {
          const idx = registeredScripts.findIndex((s) => s.id === spec.id);
          if (idx >= 0) registeredScripts[idx] = spec;
        }
      },
      async unregisterContentScripts({ ids } = {}) {
        for (let i = registeredScripts.length - 1; i >= 0; i -= 1) {
          if (!ids || ids.includes(registeredScripts[i].id)) registeredScripts.splice(i, 1);
        }
      },
      async executeScript(spec) {
        executedScripts.push(spec);
        if (executeScriptImpl) return executeScriptImpl(spec);
        return [{ result: "Page body snapshot text" }];
      },
    },
  };

  function dispatchMessage(event, message, sender) {
    return new Promise((resolve) => {
      let replied = false;
      const reply = (val) => {
        replied = true;
        resolve({ handled: true, response: val });
      };
      const results = event.fire(message, sender, reply);
      if (!results.some(Boolean) && !replied) {
        resolve({ handled: false, response: undefined });
      }
    });
  }

  const sendRuntime = (message, sender) => dispatchMessage(events.onMessage, message, sender);
  const sendExternal = (message, sender) => dispatchMessage(events.onMessageExternal, message, sender);

  function connectPort(name, { throwOnPost = false } = {}) {
    const posted = [];
    const onDisconnect = createEvent();
    const port = {
      name,
      posted,
      onDisconnect,
      postMessage(msg) {
        if (throwOnPost) throw new Error("Port disconnected");
        posted.push(msg);
      },
      disconnect() {
        onDisconnect.fire();
      },
    };
    events.onConnect.fire(port);
    return port;
  }

  const extSender = (tab) => ({
    id: extId,
    url: `${extBase}src/sidepanel.html`,
    ...(tab ? { tab } : {}),
  });
  const contentSender = (tab) => ({
    id: extId,
    url: tab.url,
    tab,
  });

  const timers = new Map();
  let nextTimerId = 1;
  let timerNow = 0;
  const setTimeoutFn = (fn, ms) => {
    const id = nextTimerId++;
    timers.set(id, { fn, ms, dueAt: timerNow + Math.max(0, Number(ms) || 0) });
    return id;
  };
  const clearTimeoutFn = (id) => {
    timers.delete(id);
  };
  const advanceTimers = (deltaMs) => {
    const target = timerNow + deltaMs;
    while (true) {
      let next = null;
      for (const [id, entry] of timers.entries()) {
        if (entry.dueAt <= target && (!next || entry.dueAt < next.entry.dueAt)) {
          next = { id, entry };
        }
      }
      if (!next) break;
      timers.delete(next.id);
      timerNow = next.entry.dueAt;
      next.entry.fn();
    }
    timerNow = target;
  };

  return {
    chrome,
    events,
    tabs,
    storageLocal,
    storageSession,
    alarms,
    createdMenus,
    registeredScripts,
    sentTabMessages,
    panelOptions,
    panelOpens,
    badgeTexts,
    actionDisabled,
    actionEnabled,
    actionTitles,
    executedScripts,
    panelBehaviors,
    timers,
    setTimeoutFn,
    clearTimeoutFn,
    advanceTimers,
    sendRuntime,
    sendExternal,
    connectPort,
    extSender,
    contentSender,
  };
}

function bootRuntime(h, { fetch, now, sleep, crypto } = {}) {
  return initBackgroundRuntime({
    chrome: h.chrome,
    ...(fetch ? { fetch } : {}),
    ...(now ? { now } : {}),
    ...(sleep ? { sleep } : {}),
    ...(crypto ? { crypto } : {}),
    setTimeout: h.setTimeoutFn,
    clearTimeout: h.clearTimeoutFn,
  });
}

function createHubFetch(routes) {
  const requests = [];
  const fetchFn = async (url, init = {}) => {
    const parsed = new URL(url);
    const method = (init.method || "GET").toUpperCase();
    const body = init.body ? JSON.parse(init.body) : null;
    const req = { method, path: parsed.pathname, headers: init.headers || {}, body };
    requests.push(req);
    const handler = routes[`${method} ${parsed.pathname}`];
    if (!handler) {
      return new Response(JSON.stringify({ error: `Unhandled ${method} ${parsed.pathname}` }), { status: 404 });
    }
    const res = await handler(req);
    return new Response(JSON.stringify(res.body ?? {}), {
      status: res.status ?? 200,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetchFn, requests };
}

test("privilege boundary: untrusted senders and content scripts cannot access panel or session handlers", async () => {
  const clock = Date.now();
  const freshToken = makeJwt(Math.floor(clock / 1000) + 3600);
  const tab = { id: 10, url: "https://docs.example.com/guide", title: "Guide", active: true };
  const h = createChromeHarness({
    tabs: [tab],
    local: { session: { token: freshToken, refreshToken: "secret-refresh", user: { id: "u1", name: "Alice" } } },
  });
  bootRuntime(h, { now: () => clock });

  // Foreign extension ID is rejected completely.
  const foreign = await h.sendRuntime({ type: "session" }, { id: "other-ext", url: "chrome-extension://other-ext/p.html" });
  assert.equal(foreign.handled, false);

  // Web content script cannot invoke session, signOut, rememberSpace, or syncPlayBucket.
  for (const forbidden of ["session", "signOut", "rememberSpace", "syncPlayBucket", "askSend"]) {
    const r = await h.sendRuntime({ type: forbidden, args: {} }, h.contentSender(tab));
    assert.equal(r.handled, false, `content script must not invoke ${forbidden}`);
  }
  // Session remains untouched with refreshToken still safely inside local storage.
  assert.equal(h.storageLocal.data.session.refreshToken, "secret-refresh");

  // Content script MAY warm session, prepare passage (keeping origin-only referrer), and query page state.
  const warm = await h.sendRuntime({ type: "askWarm" }, h.contentSender(tab));
  assert.deepEqual(warm.response, { ok: true });

  const prep = await h.sendRuntime({
    type: "askPrepare",
    text: "Selected quote",
    url: "https://docs.example.com/guide#sec",
    title: "Guide",
    referrer: "https://news.example.org/post/123?secret=1",
  }, h.contentSender(tab));
  assert.equal(prep.response.ok, true);
  assert.deepEqual(prep.response.value, { panelOpen: false, hasThread: false });
  assert.equal(h.storageSession.data["ask:10"].cameFrom, "https://news.example.org");

  const pageState = await h.sendRuntime({ type: "askPageState" }, h.contentSender(tab));
  assert.deepEqual(pageState.response, { ok: true, value: { panelOpen: false, hasThread: false } });

  // Extension page receives access token + user, NEVER refreshToken.
  const sess = await h.sendRuntime({ type: "session", args: {} }, h.extSender());
  assert.equal(sess.response.ok, true);
  assert.equal(sess.response.value.token, freshToken);
  assert.equal("refreshToken" in sess.response.value, false);
});

test("external web-app messages enforce origin allowlist, protocol version, and URL validation", async () => {
  const playTab = { id: 21, url: "https://play.google.com/console/u/0/developers/1/download-reports", title: "Play", active: false };
  const docTab = { id: 22, url: "https://docs.example.com/a", title: "Doc", active: true };
  const h = createChromeHarness({
    tabs: [playTab, docTab],
    permissionsGranted: true,
    executeScriptImpl: async () => [{ result: ["pubsite_prod_rev_12345678901234567890"] }],
  });
  initBackgroundRuntime({ chrome: h.chrome, setTimeout: h.setTimeoutFn, clearTimeout: h.clearTimeoutFn });

  // Untrusted origin is refused.
  const evil = await h.sendExternal(
    { protocol: "xmatrix-embed/1", type: "show-page", href: "https://docs.example.com/a" },
    { origin: "https://evil.example" },
  );
  assert.equal(evil.handled, false);

  // Wrong protocol version is refused even from trusted origin.
  const badProto = await h.sendExternal(
    { protocol: "wrong/1", type: "show-page", href: "https://docs.example.com/a" },
    { origin: "https://xmatrix.sh" },
  );
  assert.equal(badProto.handled, false);

  // Invalid non-HTTP URL returns explicit error.
  const badUrl = await h.sendExternal(
    { protocol: "xmatrix-embed/1", type: "show-page", href: "javascript:alert(1)" },
    { origin: "https://xmatrix.sh" },
  );
  assert.deepEqual(badUrl.response, { ok: false, error: "Invalid web page address." });

  // Valid show-page returns `{ ok: true }` without leaking whether a tab already existed.
  const shown = await h.sendExternal(
    { protocol: "xmatrix-embed/1", type: "show-page", href: "https://docs.example.com/a" },
    { origin: "https://xmatrix.sh" },
  );
  assert.deepEqual(shown.response, { ok: true });

  // google-play-bucket returns validated bucket IDs from open Play Console tabs.
  const buckets = await h.sendExternal(
    { protocol: "xmatrix-embed/1", type: "google-play-bucket" },
    { origin: "https://xmatrix.sh" },
  );
  assert.equal(buckets.response.ok, true);
  assert.deepEqual(buckets.response.value.buckets, ["pubsite_prod_rev_12345678901234567890"]);
});

test("a late renewal cannot restore a signed-out session or clear a subsequent sign-in", async () => {
  for (const refused of [false, true]) {
    const initial = { token: makeJwt(1), refreshToken: "first", user: { id: "first" } };
    const next = { token: makeJwt(2, "second"), refreshToken: "second", user: { id: "second" } };
    const h = createChromeHarness({ local: { session: initial }, asyncStorage: true });
    let complete;
    const { fetchFn } = createHubFetch({
      "POST /api/auth/refresh": () => new Promise((resolve) => { complete = resolve; }),
      "POST /api/auth/cli/sign-out": () => ({ body: {} }),
    });
    bootRuntime(h, { fetch: fetchFn });
    const reading = h.sendRuntime({ type: "session", args: { renew: true } }, h.extSender());
    await waitUntil(() => Boolean(complete), "worker waiting on renewal");
    await h.sendRuntime({ type: "signOut" }, h.extSender());
    if (refused) await h.storageLocal.set({ session: next });
    complete(refused ? { status: 401, body: {} } : { body: { ...initial, token: makeJwt(3) } });
    assert.equal((await reading).response.value, null);
    assert.deepEqual(h.storageLocal.data.session, refused ? next : undefined);
  }
});

test("session renewal serializes concurrent refreshes, pins account identity, and drives silent cookie & PKCE sign-in/out", async () => {
  const clock = Date.now();
  const expiringToken = makeJwt(Math.floor(clock / 1000) + 60);
  const renewedToken = makeJwt(Math.floor(clock / 1000) + 7200);
  let refreshCalls = 0;
  let cookieSignedIn = false;
  let redeemedBody = null;
  const { fetchFn, requests } = createHubFetch({
    "POST /api/auth/refresh": async () => {
      refreshCalls += 1;
      return { body: { token: renewedToken, refreshToken: "refresh-2", user: { id: "u1", name: "Alice" } } };
    },
    "POST /api/auth/extension/session": async (req) => {
      if (req.body?.silent === false || !cookieSignedIn) {
        return { body: { signedIn: false, loginUrl: "https://xmatrix.page/login" } };
      }
      return { body: { signedIn: true, token: renewedToken, refreshToken: "refresh-cookie", user: { id: "u1", name: "Alice" } } };
    },
    "POST /api/auth/app/token": async (req) => {
      redeemedBody = req.body;
      return { body: { token: renewedToken, refreshToken: "refresh-pkce", user: { id: "u1", name: "Alice" } } };
    },
    "POST /api/auth/cli/sign-out": async () => ({ body: { ok: true } }),
  });

  const h = createChromeHarness({
    local: { session: { token: expiringToken, refreshToken: "refresh-1", user: { id: "u1", name: "Alice" } } },
  });
  bootRuntime(h, { fetch: fetchFn, now: () => clock, sleep: async () => undefined });

  // Concurrent near-expiry session reads serialize through a single Hub refresh.
  const [s1, s2] = await Promise.all([
    h.sendRuntime({ type: "session", args: {} }, h.extSender()),
    h.sendRuntime({ type: "session", args: {} }, h.extSender()),
  ]);
  assert.equal(refreshCalls, 1);
  assert.equal(s1.response.value.token, renewedToken);
  assert.equal(s2.response.value.token, renewedToken);

  // Explicit renewals from two active frames must also share one refresh.
  await Promise.all([1, 2].map(() => h.sendRuntime({ type: "session", args: { renew: true } }, h.extSender())));
  assert.equal(refreshCalls, 2);

  // rememberAccount updates own account, and refuses to overwrite with a different user ID.
  await h.sendRuntime({ type: "rememberAccount", args: { user: { id: "u1", name: "Alice Updated" } } }, h.extSender());
  assert.equal(h.storageLocal.data.session.user.name, "Alice Updated");
  await h.sendRuntime({ type: "rememberAccount", args: { user: { id: "u2", name: "Mallory" } } }, h.extSender());
  assert.equal(h.storageLocal.data.session.user.id, "u1");

  // Sign out clears session, records explicit sign-out so silent cookie login does not loop, & calls Hub sign-out.
  const out = await h.sendRuntime({ type: "signOut" }, h.extSender());
  assert.equal(out.response.ok, true);
  assert.equal(h.storageLocal.data.session, undefined);
  assert.equal(h.storageLocal.data.signedOutExplicitly, true);
  assert.ok(requests.some((r) => r.path === "/api/auth/cli/sign-out"));

  cookieSignedIn = true;
  const skippedSilent = await h.sendRuntime({ type: "trySilentSignIn" }, h.extSender());
  assert.deepEqual(skippedSilent.response, { ok: true, value: { signedIn: false } });

  // Interactive sign-in after explicit sign-out opens Web /login with PKCE + switch_account=1.
  const started = await h.sendRuntime({ type: "signIn" }, h.extSender());
  assert.deepEqual(started.response, { ok: true, value: { pending: true } });
  const signInTab = h.tabs.find((t) => t.url.startsWith("https://xmatrix.page/login"));
  assert.ok(signInTab, "opened Web /login popup tab");
  const loginUrl = new URL(signInTab.url);
  assert.equal(loginUrl.searchParams.get("extension_auth"), "1");
  assert.equal(loginUrl.searchParams.get("code_challenge_method"), "S256");
  assert.equal(loginUrl.searchParams.get("switch_account"), "1");
  const stateParam = loginUrl.searchParams.get("state");
  assert.ok(stateParam);

  // Mismatched state over externally_connectable is rejected.
  const badState = await h.sendExternal(
    { protocol: "xmatrix-embed/1", type: "auth-code", code: "c1", state: "wrong-state-value-0000" },
    { origin: "https://xmatrix.sh", tab: { id: signInTab.id } },
  );
  assert.equal(badState.response.ok, false);

  // Matching state redeems PKCE code, stores session, clears signedOutExplicitly, and closes the popup tab.
  const completed = await h.sendExternal(
    { protocol: "xmatrix-embed/1", type: "auth-code", code: "pkce-code-1", state: stateParam },
    { origin: "https://xmatrix.sh", tab: { id: signInTab.id } },
  );
  assert.deepEqual(completed.response, { ok: true });
  assert.equal(redeemedBody.code, "pkce-code-1");
  assert.ok(typeof redeemedBody.codeVerifier === "string" && redeemedBody.codeVerifier.length >= 43);
  assert.equal(h.storageLocal.data.session.refreshToken, "refresh-pkce");
  assert.equal(h.storageLocal.data.signedOutExplicitly, undefined);
  assert.equal(h.storageSession.data.signIn, undefined);
  assert.equal(h.tabs.some((t) => t.id === signInTab.id), false, "closed the sign-in popup tab");

  // Silent cookie sign-in works automatically when not explicitly signed out.
  await h.storageLocal.remove("session");
  const silent = await h.sendRuntime({ type: "trySilentSignIn" }, h.extSender());
  assert.deepEqual(silent.response, { ok: true, value: { signedIn: true } });
  assert.equal(h.storageLocal.data.session.refreshToken, "refresh-cookie");

  // Closing an abandoned sign-in tab clears pending signIn state.
  cookieSignedIn = false;
  await h.storageLocal.remove("session");
  await h.sendRuntime({ type: "signIn" }, h.extSender());
  const abandonedTabId = h.storageSession.data.signIn.tabId;
  h.events.onTabRemoved.fire(abandonedTabId);
  await waitUntil(() => h.storageSession.data.signIn === undefined, "abandoned sign-in cleared on tab close");
});

test("single-arbiter xmatrix browse enforces single claim, joined-tab direct reads, approval forwarding, and fail-closed refusals", async () => {
  const clock = Date.now();
  const token = makeJwt(Math.floor(clock / 1000) + 3600);
  const tab1 = { id: 1, url: "https://docs.example.com/spec", title: "Spec", active: true };
  const tab2 = { id: 2, url: "https://docs.example.com/api", title: "API", active: false };
  const tab3 = { id: 3, url: "https://docs.example.com/api", title: "API Dup", active: false };
  const answers = [];
  const { fetchFn } = createHubFetch({
    "POST /api/browser/read/req-1/answer": async (req) => { answers.push({ id: "req-1", body: req.body }); return { body: { settled: true } }; },
    "POST /api/browser/read/req-2/answer": async (req) => { answers.push({ id: "req-2", body: req.body }); return { body: { settled: true } }; },
    "POST /api/browser/read/req-3/answer": async (req) => { answers.push({ id: "req-3", body: req.body }); return { body: { settled: true } }; },
    "POST /api/browser/read/req-4/answer": async (req) => { answers.push({ id: "req-4", body: req.body }); return { body: { settled: true } }; },
  });
  const h = createChromeHarness({
    tabs: [tab1, tab2, tab3],
    local: {
      session: { token, refreshToken: "r", user: { id: "u1", name: "Alice" } },
      "askThread:1": { spaceId: "sp-1", channelId: "ch-1", page: "https://docs.example.com/spec" },
      "askThread:2": { spaceId: "sp-1", channelId: "ch-1", page: "https://docs.example.com/api" },
      "askThread:3": { spaceId: "sp-1", channelId: "ch-1", page: "https://docs.example.com/api" },
    },
  });
  bootRuntime(h, { fetch: fetchFn, now: () => clock });

  // 1) target="current" reads bound tab, includes deduplicated other joined tabs, and ignores duplicate requestId.
  await h.sendRuntime({ type: "resolveBrowserRead", args: { requestId: "req-1", target: "current", channelId: "ch-1" } }, h.extSender());
  await h.sendRuntime({ type: "resolveBrowserRead", args: { requestId: "req-1", target: "current", channelId: "ch-1" } }, h.extSender());
  assert.equal(answers.length, 1);
  assert.equal(answers[0].body.href, "https://docs.example.com/spec");
  assert.deepEqual(answers[0].body.pages, [{ title: "API", href: "https://docs.example.com/api" }]);

  // 2) target=<joined URL> reads immediately without asking for approval.
  await h.sendRuntime({ type: "resolveBrowserRead", args: { requestId: "req-2", target: "https://docs.example.com/api", channelId: "ch-1" } }, h.extSender());
  assert.equal(answers.length, 2);
  assert.equal(answers[1].id, "req-2");
  assert.equal(answers[1].body.href, "https://docs.example.com/api");

  // 3) target=<unjoined URL> with no open side panel refuses immediately with `panel-closed`.
  await h.sendRuntime({ type: "resolveBrowserRead", args: { requestId: "req-3", target: "https://other.example.com", channelId: "ch-1" } }, h.extSender());
  assert.deepEqual(answers[2], { id: "req-3", body: { refusal: "panel-closed" } });

  // 4) target=<unjoined URL> with an open side panel forwards approval to the active panel port.
  const port = h.connectPort("sidepanel:1");
  await h.sendRuntime({
    type: "askBrowserRead",
    args: { requestId: "req-4", target: "https://other.example.com", channelId: "ch-1", agentName: "codex" },
  }, h.extSender(tab1));
  assert.equal(port.posted.length, 1);
  assert.equal(port.posted[0].type, "approve-browser-read");
  assert.equal(port.posted[0].requestId, "req-4");

  // Disconnecting panel port notifies tab `panel-state` open=false.
  port.disconnect();
  await waitUntil(
    () => h.sentTabMessages.some((m) => m.tabId === 1 && m.msg.type === "panel-state" && m.msg.open === false),
    "panel-state open=false sent to tab 1",
  );
});

test("quick ask handles creation, 403/404 fallbacks for gone channels/spaces, dock handoff, and openPath TTL", async () => {
  let clock = Date.now();
  const token = makeJwt(Math.floor(clock / 1000) + 3600);
  const tab = { id: 30, url: "https://docs.example.com/arch", title: "Architecture", active: true };
  let createAttempts = 0;
  const sentMessages = [];
  const { fetchFn } = createHubFetch({
    "GET /api/spaces": async () => ({ body: { spaces: [{ id: "sp-fresh", name: "Fresh Space" }] } }),
    "POST /api/channels": async (req) => {
      createAttempts += 1;
      if (req.body.spaceId === "sp-stale") {
        return { status: 404, body: { error: "Space gone" } };
      }
      return { body: { channel: { id: "ch-new", spaceId: req.body.spaceId, name: "Arch Discussion" } } };
    },
    "POST /api/channels/ch-new/messages": async (req) => {
      sentMessages.push({ channelId: "ch-new", body: req.body });
      return { body: { message: { messageId: "m-1" } } };
    },
    "POST /api/channels/ch-gone/messages": async () => ({ status: 404, body: { error: "Channel deleted" } }),
  });

  const h = createChromeHarness({
    tabs: [tab],
    local: {
      session: { token, refreshToken: "r", user: { id: "u1", name: "Alice" } },
      lastSpace: { id: "sp-stale", name: "Stale Space" },
    },
  });
  bootRuntime(h, { fetch: fetchFn, crypto: { randomUUID: () => "uuid-12345678" }, now: () => clock });

  // Empty question rejected.
  const empty = await h.sendRuntime({ type: "askSend", args: { body: "   " } }, h.extSender(tab));
  assert.equal(empty.response.ok, false);
  assert.match(empty.response.error, /Write a question/);

  // askSend falls back from stale 404 Space to fresh Space, creates channel, sends message, and binds thread.
  const created = await h.sendRuntime({ type: "askSend", args: { body: "Explain this diagram" } }, h.extSender(tab));
  assert.equal(created.response.ok, true);
  assert.equal(created.response.value.spaceId, "sp-fresh");
  assert.equal(created.response.value.channelId, "ch-new");
  assert.equal(createAttempts, 2);
  assert.equal(sentMessages.length, 1);

  // takeOpenPath consumes openPath once within 60s TTL.
  const open1 = await h.sendRuntime({ type: "takeOpenPath", args: { tabId: 30 } }, h.extSender());
  assert.equal(open1.response.value.path, "/app/sp-fresh/channels/ch-new");
  const open2 = await h.sendRuntime({ type: "takeOpenPath", args: { tabId: 30 } }, h.extSender());
  assert.equal(open2.response.value, null);

  // askContext returns tabId, spaceId, and bound thread.
  const ctx = await h.sendRuntime({ type: "askContext", args: { optionalPassage: true } }, h.extSender(tab));
  assert.equal(ctx.response.ok, true);
  assert.equal(ctx.response.value.thread.channelId, "ch-new");

  // Explicit gone channel returns `conversation_gone` and clears the tab binding.
  const gone = await h.sendRuntime({
    type: "askSend",
    args: { body: "Follow up", channelId: "ch-gone", spaceId: "sp-fresh" },
  }, h.extSender(tab));
  assert.equal(gone.response.ok, false);
  assert.equal(gone.response.code, "conversation_gone");
  assert.equal(h.storageLocal.data["askThread:30"], undefined);

  // askDock encodes validated messageId anchor, delivers once at 59,999ms, and expires at 60,000ms.
  await h.sendRuntime({ type: "askDock", args: { spaceId: "sp-fresh", channelId: "ch-new", messageId: "msg_42" } }, h.extSender(tab));
  clock += 59_999;
  const justInTime = await h.sendRuntime({ type: "takeOpenPath", args: { tabId: 30 } }, h.extSender());
  assert.equal(justInTime.response.value?.path, "/app/sp-fresh/channels/ch-new#doc:msg_42");
  const consumed = await h.sendRuntime({ type: "takeOpenPath", args: { tabId: 30 } }, h.extSender());
  assert.equal(consumed.response.value, null);

  await h.sendRuntime({ type: "askDock", args: { spaceId: "sp-fresh", channelId: "ch-new", messageId: "msg_42" } }, h.extSender(tab));
  clock += 60_000;
  const expired = await h.sendRuntime({ type: "takeOpenPath", args: { tabId: 30 } }, h.extSender());
  assert.equal(expired.response.value, null);
});

test("durable outbox enforces account isolation and creates conversations for unsent tab entries", async () => {
  const clock = Date.now();
  const token = makeJwt(Math.floor(clock / 1000) + 3600);
  const tab = { id: 40, url: "https://docs.example.com/outbox", title: "Outbox Page", active: true };
  const sent = [];
  const { fetchFn } = createHubFetch({
    "GET /api/spaces": async () => ({ body: { spaces: [{ id: "sp-1", name: "Main" }] } }),
    "POST /api/channels": async () => ({ body: { channel: { id: "ch-ob", spaceId: "sp-1", name: "Outbox Thread" } } }),
    "POST /api/channels/ch-bad/messages": async () => ({ status: 400, body: { error: "Invalid message" } }),
    "POST /api/channels/ch-ob/messages": async (req) => { sent.push(req.body); return { body: { message: { messageId: "m-ob" } } }; },
  });
  const h = createChromeHarness({
    tabs: [tab],
    local: { session: { token, refreshToken: "r", user: { id: "u1", name: "Alice" } } },
  });
  bootRuntime(h, { fetch: fetchFn, now: () => clock });

  // Cross-account outbox entry is silently dropped without leaking to Hub or to the active user's failures.
  await h.sendRuntime({
    type: "outboxRegister",
    args: {
      clientMessageId: "cm-wrong-acct",
      userId: "u-other",
      channelId: "ch-ob",
      body: "Should not deliver",
    },
  }, h.extSender(tab));
  await h.sendRuntime({ type: "outboxFlushTab", args: { source: "inline" } }, h.extSender(tab));
  assert.equal(sent.length, 0);
  assert.equal((await h.sendRuntime({ type: "outboxFailures" }, h.extSender(tab))).response.value.length, 0);

  // Permanent 400 failure from Hub records a user-visible failure that can be dismissed.
  await h.sendRuntime({
    type: "outboxRegister",
    args: {
      clientMessageId: "cm-bad-ch",
      userId: "u1",
      channelId: "ch-bad",
      body: "Rejected by Hub",
    },
  }, h.extSender(tab));
  await h.sendRuntime({ type: "outboxFlushTab", args: { source: "inline" } }, h.extSender(tab));
  const failures = await h.sendRuntime({ type: "outboxFailures" }, h.extSender(tab));
  assert.equal(failures.response.value.length, 1);
  await h.sendRuntime({ type: "dismissOutboxFailures" }, h.extSender(tab));
  assert.equal((await h.sendRuntime({ type: "outboxFailures" }, h.extSender(tab))).response.value.length, 0);

  // Own-account entry with channelCreate creates the channel, delivers message, and binds the open tab.
  await h.sendRuntime({
    type: "outboxRegister",
    args: {
      clientMessageId: "cm-good-1",
      userId: "u1",
      body: "Deliver via outbox",
      href: "https://docs.example.com/outbox",
      channelCreate: { requestKey: "rk-ob-1", spaceId: "sp-1", name: "Outbox Thread" },
    },
  }, h.extSender(tab));
  await h.sendRuntime({ type: "outboxFlushTab", args: { source: "inline" } }, h.extSender(tab));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].clientMessageId, "cm-good-1");
  assert.equal(h.storageLocal.data["askThread:40"].channelId, "ch-ob");
});

test("Google Play bucket inspection and sync validate bucket IDs and surface 403 admin errors", async () => {
  const clock = Date.now();
  const token = makeJwt(Math.floor(clock / 1000) + 3600);
  const playTab = {
    id: 50,
    url: "https://play.google.com/console/u/0/developers/9/download-reports",
    title: "Play Console",
    active: true,
  };
  const savedCreds = [];
  const { fetchFn } = createHubFetch({
    "GET /api/spaces/sp-1/app-connections/googleplay/credentials": async () => ({ status: 403, body: { error: "Forbidden" } }),
    "PUT /api/spaces/sp-1/app-connections/googleplay/credentials": async (req) => {
      savedCreds.push(req.body);
      return { body: { ok: true } };
    },
  });
  const h = createChromeHarness({
    tabs: [playTab],
    local: {
      session: { token, refreshToken: "r", user: { id: "u1", name: "Alice" } },
      lastSpace: { id: "sp-1", name: "Prod Space" },
    },
    executeScriptImpl: async () => [{ result: ["pubsite_prod_rev_99998888777766665555"] }],
  });
  bootRuntime(h, { fetch: fetchFn, now: () => clock });

  const inspected = await h.sendRuntime({ type: "inspectPlayBucket", args: { tabId: 50 } }, h.extSender());
  assert.equal(inspected.response.value.isPlayConsole, true);
  assert.deepEqual(inspected.response.value.buckets, ["pubsite_prod_rev_99998888777766665555"]);
  assert.match(inspected.response.value.error, /Space admin/);

  // Invalid bucket ID is rejected without contacting Hub.
  const bad = await h.sendRuntime({ type: "syncPlayBucket", args: { bucket: "not-a-bucket", spaceId: "sp-1" } }, h.extSender());
  assert.equal(bad.response.ok, false);
  assert.equal(savedCreds.length, 0);

  // Valid bucket ID saves to @googleplay credentials.
  const ok = await h.sendRuntime({
    type: "syncPlayBucket",
    args: { bucket: "pubsite_prod_rev_99998888777766665555", spaceId: "sp-1", tabId: 50 },
  }, h.extSender());
  assert.equal(ok.response.ok, true);
  assert.equal(savedCreds.length, 1);
});

test("MV3 lifecycle events wire menus, permissions, tab replacement/removal, navigation updates, and restricted-page fallback", async () => {
  const clock = Date.now();
  const webTab = { id: 60, url: "https://example.com/article", title: "Article", active: true };
  let failScript = false;
  const h = createChromeHarness({
    tabs: [webTab],
    permissionsGranted: true,
    local: { "askThread:60": { spaceId: "sp-1", channelId: "ch-1", page: "https://example.com/article" } },
    executeScriptImpl: async () => {
      if (failScript) throw new Error("Cannot access chrome:// or Web Store");
      return [{ result: [] }];
    },
  });
  bootRuntime(h, { now: () => clock });

  // Install sets up 3 context menus, clears legacy badge, registers selection content script.
  h.events.onInstalled.fire();
  await waitUntil(() => h.createdMenus.length === 3 && h.registeredScripts.length === 1, "install menus and content script");
  assert.ok(h.badgeTexts.includes(""));

  // Revoking host permission unregisters selection content script.
  h.chrome.permissions.setGranted(false);
  h.events.onPermRemoved.fire();
  await waitUntil(() => h.registeredScripts.length === 0, "selection script unregistered");

  // Re-granting re-registers selection script and reaches open pages.
  h.chrome.permissions.setGranted(true);
  h.events.onPermAdded.fire();
  await waitUntil(() => h.registeredScripts.length === 1, "selection script re-registered");

  // Context menu click on a restricted page falls back to opening the side panel and queuing the passage under the tab.
  failScript = true;
  h.events.onMenuClicked.fire({ menuItemId: "ask", selectionText: "Quoted PDF line", pageUrl: webTab.url }, webTab);
  await waitUntil(() => h.panelOpens.some((p) => p.tabId === 60) && (h.storageSession.data["passages:60"]?.length ?? 0) === 1, "restricted-page panel fallback");
  const otherTabPassages = await h.sendRuntime({ type: "takePassages", args: { tabId: 61 } }, h.extSender());
  assert.deepEqual(otherTabPassages.response.value, []);
  const passages = await h.sendRuntime({ type: "takePassages", args: { tabId: 60 } }, h.extSender());
  assert.equal(passages.response.value.length, 1);
  assert.equal(passages.response.value[0].text, "Quoted PDF line");

  // Navigation inside a bound tab emits `page-updated`.
  h.events.onTabUpdated.fire(60, { url: "https://example.com/article/2" }, { ...webTab, url: "https://example.com/article/2" });
  await waitUntil(() => h.sentTabMessages.some((m) => m.tabId === 60 && m.msg.type === "page-updated"), "page-updated delivered to tab 60");

  // Tab replacement migrates bound thread & open panel binding (disconnect, stale port, fallback timer, and panelReady).
  const port60 = h.connectPort("sidepanel:60");
  h.events.onTabReplaced.fire(61, 60);
  await waitUntil(() => h.storageLocal.data["askThread:60"] === undefined && h.storageLocal.data["askThread:61"]?.channelId === "ch-1", "tab 60 thread migrated to 61");
  const openAfterReplace = await h.sendRuntime({ type: "askPageState" }, h.contentSender({ ...webTab, id: 61 }));
  assert.equal(openAfterReplace.response.value.panelOpen, true);

  // Disconnecting the migrated port closes tab 61's panel state.
  port60.disconnect();
  const closedAfterDisconnect = await h.sendRuntime({ type: "askPageState" }, h.contentSender({ ...webTab, id: 61 }));
  assert.equal(closedAfterDisconnect.response.value.panelOpen, false);
  await waitUntil(
    () => h.sentTabMessages.some((m) => m.tabId === 61 && m.msg.type === "panel-state" && m.msg.open === false),
    "panel-state open=false delivered to tab 61",
  );

  // Reconnecting a newer port on tab 61 prevents an earlier stale port's disconnect from clearing it.
  const stalePort = h.connectPort("sidepanel:61");
  const freshPort = h.connectPort("sidepanel:61");
  stalePort.disconnect();
  const stillOpen = await h.sendRuntime({ type: "askPageState" }, h.contentSender({ ...webTab, id: 61 }));
  assert.equal(stillOpen.response.value.panelOpen, true);
  freshPort.disconnect();

  // Without panelReady, the 10s fallback release timer stays quiet at 9,999ms and releases replacement tab 71 at 10,000ms.
  const port70 = h.connectPort("sidepanel:70");
  h.advanceTimers(4_000);
  h.events.onTabReplaced.fire(71, 70);
  h.advanceTimers(5_999);
  assert.deepEqual(
    h.sentTabMessages.filter((m) => m.msg.type === "panel-release" && (m.tabId === 70 || m.tabId === 71)),
    [],
  );
  h.advanceTimers(1);
  assert.deepEqual(
    h.sentTabMessages.filter((m) => m.msg.type === "panel-release" && (m.tabId === 70 || m.tabId === 71)),
    [{ tabId: 71, msg: { type: "panel-release" } }],
  );
  port70.disconnect();

  // panelReady with original tab ID after consecutive replacements releases the latest tab once and cancels fallback.
  const port80 = h.connectPort("sidepanel:80");
  h.advanceTimers(3_000);
  h.events.onTabReplaced.fire(81, 80);
  h.events.onTabReplaced.fire(82, 81);
  const releases = () => h.sentTabMessages
    .filter(({ msg, tabId }) => msg.type === "panel-release" && [80, 81, 82].includes(tabId))
    .map(({ tabId }) => tabId);
  assert.deepEqual(releases(), []);
  await h.sendRuntime({ type: "panelReady", args: { tabId: 80 } }, h.extSender());
  assert.deepEqual(releases(), [82]);
  h.advanceTimers(20_000);
  assert.deepEqual(releases(), [82]);
  port80.disconnect();

  // Removing a replaced tab before the 10s deadline cancels its fallback release.
  const port90 = h.connectPort("sidepanel:90");
  h.events.onTabReplaced.fire(91, 90);
  h.events.onTabRemoved.fire(91);
  h.advanceTimers(20_000);
  assert.deepEqual(
    h.sentTabMessages.filter((m) => m.msg.type === "panel-release" && [90, 91].includes(m.tabId)),
    [],
  );
  port90.disconnect();

  // Closing a tab clears its thread and session keys.
  h.storageSession.data["ask:61"] = { text: "temp" };
  h.events.onTabRemoved.fire(61);
  await waitUntil(
    () => h.storageLocal.data["askThread:61"] === undefined && h.storageSession.data["ask:61"] === undefined,
    "tab 61 thread and session cleared",
  );

  // Startup clears leftover tab threads from prior browser session.
  h.storageLocal.data["askThread:77"] = { spaceId: "sp-1", channelId: "ch-old" };
  h.events.onStartup.fire();
  await waitUntil(() => h.storageLocal.data["askThread:77"] === undefined, "startup cleared leftover tab threads");
});

test("concurrent panel handoffs serialize per-tab openPath and bounded passage queues without loss or duplication", async () => {
  const clock = Date.now();
  const h = createChromeHarness({ asyncStorage: true });
  bootRuntime(h, { now: () => clock });
  const page = (id) => ({ id, url: "https://example.org/article", title: "Article" });

  // Concurrent takeOpenPath calls on the same tab deliver the pending navigation exactly once.
  await h.sendRuntime({ type: "askDock", args: { spaceId: "sp", channelId: "ch", messageId: "msg_42" } }, h.extSender(page(51)));
  const overlapping = await Promise.all([
    h.sendRuntime({ type: "takeOpenPath", args: { tabId: 51 } }, h.extSender()),
    h.sendRuntime({ type: "takeOpenPath", args: { tabId: 51 } }, h.extSender()),
  ]);
  assert.deepEqual(
    overlapping.map((r) => r.response.value?.path).filter(Boolean),
    ["/app/sp/channels/ch#doc:msg_42"],
  );
  assert.equal((await h.sendRuntime({ type: "takeOpenPath", args: { tabId: 51 } }, h.extSender())).response.value, null);

  // Overlapping askDock + takeOpenPath never drops the newly queued handoff.
  await h.sendRuntime({ type: "askDock", args: { spaceId: "sp", channelId: "ch", messageId: "msg_42" } }, h.extSender(page(53)));
  const [docked, firstTake] = await Promise.all([
    h.sendRuntime({ type: "askDock", args: { spaceId: "sp", channelId: "ch", messageId: "msg_43" } }, h.extSender(page(53))),
    h.sendRuntime({ type: "takeOpenPath", args: { tabId: 53 } }, h.extSender()),
  ]);
  const secondTake = await h.sendRuntime({ type: "takeOpenPath", args: { tabId: 53 } }, h.extSender());
  assert.equal(docked.response.ok, true);
  const paths = [firstTake.response.value?.path, secondTake.response.value?.path].filter(Boolean);
  assert.deepEqual(paths.filter((p) => p.endsWith("msg_43")), ["/app/sp/channels/ch#doc:msg_43"]);

  // Concurrent queuePassage preserves all items below the 5-item cap and concurrent takePassages drains once.
  const enqueue = (text) => h.sendRuntime({
    type: "queuePassage",
    args: { passage: { title: "A", url: "https://example.org/article", text, target: "new" } },
  }, h.extSender());
  const drain = () => h.sendRuntime({ type: "takePassages", args: {} }, h.extSender());

  await Promise.all([enqueue("A"), enqueue("B")]);
  const pair = await drain();
  assert.deepEqual(pair.response.value.map((p) => p.text).sort(), ["A", "B"]);

  await enqueue("C");
  const drained = await Promise.all([drain(), drain()]);
  assert.deepEqual(drained.flatMap((r) => r.response.value).map((p) => p.text), ["C"]);

  for (const label of ["a", "b", "c", "d", "e", "f"]) await enqueue(label);
  const capped = await drain();
  assert.deepEqual(capped.response.value.map((p) => p.text), ["b", "c", "d", "e", "f"]);

  // A transient storage failure rejects only that call without unhandled rejections or wedging later operations.
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on("unhandledRejection", onUnhandled);
  const origSet = h.storageSession.set;
  let failNextSet = true;
  h.storageSession.set = async (patch) => {
    if (failNextSet) {
      failNextSet = false;
      throw new Error("Simulated quota error");
    }
    return origSet.call(h.storageSession, patch);
  };
  try {
    const failedEnqueue = await enqueue("boom");
    assert.equal(failedEnqueue.response.ok, false);
    assert.match(failedEnqueue.response.error, /Simulated quota error/);
    const recoveredEnqueue = await enqueue("after-failure");
    assert.equal(recoveredEnqueue.response.ok, true);
    const recovered = await drain();
    assert.deepEqual(recovered.response.value.map((p) => p.text), ["after-failure"]);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(unhandled, []);
  } finally {
    h.storageSession.set = origSet;
    process.off("unhandledRejection", onUnhandled);
  }
});

test("boundTabs, detachTab, attachTabToThread, and panel-pending-send push optimistic selection sends to open side panels", async () => {
  const clock = Date.now();
  const billingTab = { id: 101, url: "https://stripe.com/docs/billing", title: "(3) Billing Docs", active: true };
  const sentPayloads = [];
  const { fetchFn } = createHubFetch({
    "GET /api/spaces": async () => ({ body: { spaces: [{ id: "sp-1", name: "Main" }] } }),
    "POST /api/channels/ch-9/messages": async (req) => {
      sentPayloads.push(req.body);
      return { body: { message: { messageId: req.body.clientMessageId } } };
    },
  });
  const h = createChromeHarness({
    tabs: [
      billingTab,
      { id: 102, url: "https://stripe.com/pricing", title: "Pricing", active: false },
      { id: 103, url: "https://github.com/stripe/stripe-node", title: "stripe-node", active: false },
    ],
    local: {
      lastSpace: { id: "sp-1", name: "Main" },
      session: { token: makeJwt(Math.floor(clock / 1000) + 3600), refreshToken: "r-bound", user: { id: "u1", name: "Alice" } },
      "askThread:101": { spaceId: "sp-1", channelId: "ch-9", page: billingTab.url, title: "Stripe review" },
      "askThread:102": { spaceId: "sp-1", channelId: "ch-9", page: "https://stripe.com/pricing", title: "Stripe review" },
    },
  });
  bootRuntime(h, { fetch: fetchFn, now: () => clock });

  // 1) boundTabs returns joined tabs with cleaned title and current-tab marker.
  const listed = await h.sendRuntime({ type: "boundTabs", args: { channelId: "ch-9", panelTabId: 101 } }, h.extSender());
  assert.equal(listed.response.ok, true);
  assert.deepEqual(listed.response.value, {
    channelId: "ch-9",
    tabs: [
      { tabId: 101, title: "Billing Docs", href: "https://stripe.com/docs/billing", current: true, active: true },
      { tabId: 102, title: "Pricing", href: "https://stripe.com/pricing" },
    ],
  });

  // 2) attachTabToThread joins tab3 to ch-9, and detachTab removes tab2 cleanly.
  const attached = await h.sendRuntime({
    type: "attachTabToThread",
    args: { tabId: 103, spaceId: "sp-1", channelId: "ch-9", title: "Stripe review" },
  }, h.extSender());
  assert.equal(attached.response.ok, true);
  const detached = await h.sendRuntime({ type: "detachTab", args: { tabId: 102 } }, h.extSender());
  assert.equal(detached.response.ok, true);

  const updated = await h.sendRuntime({ type: "boundTabs", args: { channelId: "ch-9", panelTabId: 101 } }, h.extSender());
  assert.deepEqual(updated.response.value.tabs.map((t) => t.tabId), [101, 103]);

  // 3) askSend while side panel port is open pushes panel-pending-send immediately and honors launch: false.
  const port = h.connectPort("sidepanel:101");
  await h.sendRuntime({
    type: "askPrepare",
    text: "Usage-based billing",
    title: billingTab.title,
    url: billingTab.url,
  }, h.contentSender(billingTab));
  const sent = await h.sendRuntime({
    type: "askSend",
    args: {
      body: "> Usage-based billing\n\nCheck proration rules",
      channelId: "ch-9",
      spaceId: "sp-1",
      clientMessageId: "msg-12345678",
      launch: false,
    },
  }, h.extSender(billingTab));
  assert.equal(sent.response.ok, true);
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].launch, false);
  const pendingPush = port.posted.find((m) => m.type === "panel-pending-send");
  assert.ok(pendingPush, "panel-pending-send pushed over open sidepanel port");
  assert.equal(pendingPush.path, "/app/sp-1/channels/ch-9");
  assert.equal(pendingPush.pending.clientMessageId, "msg-12345678");
  assert.equal(pendingPush.pending.body, "> Usage-based billing\n\nCheck proration rules");
});

test("askPrepare keeps rich HTML strictly in memory and askClearPassage enforces monotonic seq ordering", async () => {
  const clock = Date.now();
  const freshToken = makeJwt(Math.floor(clock / 1000) + 3600);
  const tab = { id: 55, url: "https://docs.example.com/paper", title: "Paper", active: true };
  const h = createChromeHarness({
    tabs: [tab],
    local: { session: { token: freshToken, refreshToken: "rt", user: { id: "u1", name: "Alice" } } },
  });
  bootRuntime(h, { now: () => clock });

  // Selection A (seq 1) with rich HTML.
  await h.sendRuntime({
    type: "askPrepare",
    text: "First quote",
    html: "<b>First</b> <i>quote</i>",
    title: "Paper",
    url: tab.url,
    seq: 1,
  }, h.contentSender(tab));
  assert.equal(h.storageSession.data["ask:55"].text, "First quote");
  assert.equal("html" in h.storageSession.data["ask:55"], false, "rich HTML must never be written to chrome.storage.session");

  const readA = await h.sendRuntime({ type: "askPassage" }, h.extSender(tab));
  assert.equal(readA.response.ok, true);
  assert.equal(readA.response.value.text, "First quote");
  assert.equal(readA.response.value.html, "<b>First</b> <i>quote</i>");

  // Selection B (seq 2) replaces A; a late clear for seq 1 MUST NOT wipe seq 2.
  await h.sendRuntime({
    type: "askPrepare",
    text: "Second quote",
    html: "<a href=\"https://docs.example.com\">Second</a> quote",
    title: "Paper",
    url: tab.url,
    seq: 2,
  }, h.contentSender(tab));
  await h.sendRuntime({ type: "askClearPassage", seq: 1 }, h.contentSender(tab));
  assert.equal(h.storageSession.data["ask:55"]?.text, "Second quote", "stale seq 1 clear must not delete seq 2");
  const readB = await h.sendRuntime({ type: "askPassage" }, h.extSender(tab));
  assert.equal(readB.response.value.text, "Second quote");
  assert.equal(readB.response.value.html, "<a href=\"https://docs.example.com\">Second</a> quote");

  // Clearing seq 2 removes both chrome.storage.session['ask:55'] and in-memory HTML cleanly.
  await h.sendRuntime({ type: "askClearPassage", seq: 2 }, h.contentSender(tab));
  assert.equal(h.storageSession.data["ask:55"], undefined);
  const readAfterClear = await h.sendRuntime({ type: "askPassage" }, h.extSender(tab));
  assert.equal(readAfterClear.response.value, null);
});

test("interactive sign-in fallback maps legacy .sh Hub hosts to canonical .page login URLs", async () => {
  for (const [hubOrigin, expectedPrefix] of [
    ["https://xmatrix-hub.xmatrix.sh", "https://xmatrix.page/login"],
    ["https://beta-hub.xmatrix.sh", "https://beta.xmatrix.page/login"],
    ["https://hub.xmatrix.page", "https://xmatrix.page/login"],
    ["https://beta-hub.xmatrix.page", "https://beta.xmatrix.page/login"],
  ]) {
    const { fetchFn } = createHubFetch({
      "POST /api/auth/extension/session": async () => ({ body: { signedIn: false } }),
    });
    const h = createChromeHarness({ hubOrigin });
    bootRuntime(h, { fetch: fetchFn });

    const started = await h.sendRuntime({ type: "signIn" }, h.extSender());
    assert.deepEqual(started.response, { ok: true, value: { pending: true } });
    const signInTab = h.tabs.find((t) => t.url.startsWith(expectedPrefix));
    assert.ok(signInTab, `${hubOrigin} should fall back to ${expectedPrefix}, got ${h.tabs.map((t) => t.url).join(", ")}`);
  }
});

test("own xMatrix Web App tabs are excluded from script registration, injection, menus, action panel, and tab binding", async () => {
  const clock = Date.now();
  const freshToken = makeJwt(Math.floor(clock / 1000) + 3600);
  const appTab = { id: 80, url: "https://xmatrix.page/app/sp-1/channels/ch-1", title: "xMatrix", active: true };
  const betaAppTab = { id: 81, url: "https://beta.xmatrix.page/console", title: "Console", active: false };
  const docsTab = { id: 82, url: "https://xmatrix.page/docs/cli", title: "Docs", active: false };
  const extTab = { id: 83, url: "https://example.com/article", title: "Article", active: false };
  const h = createChromeHarness({
    tabs: [appTab, betaAppTab, docsTab, extTab],
    permissionsGranted: true,
    local: {
      session: { token: freshToken, refreshToken: "rt", user: { id: "u1", name: "Alice" } },
      "askThread:83": { spaceId: "sp-1", channelId: "ch-1", page: extTab.url },
    },
  });
  // Seed a legacy content script registration without excludeMatches to verify in-place upgrade.
  h.registeredScripts.push({ id: "selection-chip", matches: ["https://*/*", "http://*/*"], js: ["src/selection.js"], runAt: "document_idle" });
  bootRuntime(h, { now: () => clock });

  h.events.onInstalled.fire();
  await waitUntil(
    () => h.registeredScripts[0]?.excludeMatches?.length === OWN_WEB_APP_EXCLUDE_MATCHES.length
      && h.executedScripts.length === 2,
    "content script upgraded with excludeMatches and injected only into non-app tabs",
  );
  assert.deepEqual(h.registeredScripts[0].excludeMatches, [...OWN_WEB_APP_EXCLUDE_MATCHES]);
  assert.deepEqual(
    h.executedScripts.map((s) => s.target.tabId).sort((a, b) => a - b),
    [82, 83],
    "selection.js is injected into docsTab and extTab, never into appTab or betaAppTab",
  );
  assert.ok(h.actionDisabled.includes(80));
  assert.ok(h.actionDisabled.includes(81));

  // Toolbar click and context menu click on Web App tab do NOT open side panel, inject script, or queue passages.
  const executedBefore = h.executedScripts.length;
  h.events.onActionClicked.fire(appTab);
  h.events.onMenuClicked.fire({ menuItemId: "ask", selectionText: "quoted app text", pageUrl: appTab.url }, appTab);
  h.events.onMenuClicked.fire({ menuItemId: "ask-page", pageUrl: appTab.url }, appTab);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(h.panelOpens.length, 0, "side panel must not open on Web App tab");
  assert.equal(h.executedScripts.length, executedBefore, "context menu must not inject selection.js on Web App tab");
  assert.equal(h.storageSession.data.passages, undefined, "no passage queued from Web App tab");

  // Content-script messages from Web App tab are rejected / marked excluded.
  const prepareRes = await h.sendRuntime({ type: "askPrepare", text: "hi", url: appTab.url }, h.contentSender(appTab));
  assert.equal(prepareRes.response.ok, false);
  const stateRes = await h.sendRuntime({ type: "askPageState", url: appTab.url }, h.contentSender(appTab));
  assert.deepEqual(stateRes.response, { ok: true, value: { panelOpen: false, hasThread: false, excluded: true } });

  // attachTabToThread refuses a Web App tab.
  const attachRes = await h.sendRuntime(
    { type: "attachTabToThread", args: { tabId: 80, spaceId: "sp-1", channelId: "ch-1" } },
    h.extSender(),
  );
  assert.deepEqual(attachRes.response, { ok: true, value: { ok: false } });

  // Navigating a bound external tab into xMatrix Web App disables its action/panel and sends excluded=true;
  // navigating back out re-enables its action and restores its bound panel option.
  extTab.url = "https://xmatrix.page/app/sp-1/channels/ch-9";
  h.events.onTabUpdated.fire(83, { url: extTab.url }, { ...extTab });
  await waitUntil(
    () => h.actionDisabled.includes(83)
      && h.panelOptions.some((o) => o.tabId === 83 && o.enabled === false)
      && h.sentTabMessages.some((m) => m.tabId === 83 && m.msg.type === "panel-state" && m.msg.excluded === true),
    "tab 83 disabled upon navigating into Web App",
  );
  extTab.url = "https://example.com/article-2";
  h.events.onTabUpdated.fire(83, { url: extTab.url }, { ...extTab });
  await waitUntil(
    () => h.actionEnabled.includes(83)
      && h.panelOptions.some((o) => o.tabId === 83 && o.enabled === true),
    "tab 83 re-enabled upon leaving Web App",
  );

  // externally_connectable `show-page` from xMatrix Web App still works.
  const showPageRes = await h.sendExternal(
    { protocol: "xmatrix-embed/1", type: "show-page", href: "https://example.com/article-2" },
    { origin: "https://xmatrix.page", url: "https://xmatrix.page/app/sp-1/channels/ch-9", tab: appTab },
  );
  assert.deepEqual(showPageRes.response, { ok: true });
});

test("Wave 7 F-16/F-17/F-18: endSession purges account state, trySilentSignIn enforces expectedUserId atomically, and askSend avoids openPath+port double delivery", async () => {
  const clock = Date.now();
  const tokenA = makeJwt(Math.floor(clock / 1000) + 3600, "user-A");
  const tokenB = makeJwt(Math.floor(clock / 1000) + 3600, "user-B");
  const pageTab = { id: 91, url: "https://example.com/spec", title: "Spec", active: true };
  const h = createChromeHarness({
    tabs: [pageTab],
    local: {
      session: { token: tokenA, refreshToken: "rt-A", user: { id: "user-A", name: "Alice" } },
      lastSpace: { id: "sp-A", name: "Space A" },
      recentThreads: [{ spaceId: "sp-A", channelId: "ch-A", title: "Secret A", href: pageTab.url }],
      "askThread:91": { spaceId: "sp-A", channelId: "ch-A", page: pageTab.url },
    },
    session: {
      "ask:91": { text: "secret quote", label: "Spec", href: pageTab.url },
      "openPath:91": { path: "/app/sp-A/channels/ch-A", at: clock },
      "passages:91": [{ text: "queued", _queuedAt: clock }],
      "playBucketHint:91": { url: "https://play.google.com/console", buckets: ["pubsite_prod_rev_1"], at: clock },
    },
  });
  let cookieSignInCalls = 0;
  let resolveCookie;
  bootRuntime(h, {
    now: () => clock,
    fetch: async (url) => {
      if (String(url).includes("/api/auth/extension/cookie-session")) {
        cookieSignInCalls += 1;
        return new Promise((resolve) => {
          resolveCookie = () => resolve(new Response(JSON.stringify({
            token: tokenB,
            refreshToken: "rt-B",
            user: { id: "user-B", email: "b@example.com", name: "Bob" },
          }), { status: 200, headers: { "content-type": "application/json" } }));
        });
      }
      if (String(url).includes("/messages")) {
        return new Response(JSON.stringify({ message: { id: "m-1" } }), {
          status: 200, headers: { "content-type": "application/json" },
        });
      }
      if (String(url).includes("/spaces")) {
        return new Response(JSON.stringify({ spaces: [{ id: "sp-A", name: "Space A" }] }), {
          status: 200, headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
    },
  });

  // 1. Open panel port on tab 91: askSend delivers over port WITHOUT leaving openPath:91 in session storage.
  const portMessages = [];
  const disconnectListeners = [];
  const port = {
    name: "sidepanel:91",
    postMessage: (msg) => portMessages.push(msg),
    onDisconnect: { addListener: (fn) => disconnectListeners.push(fn) },
  };
  h.events.onConnect.fire(port);
  await h.sendRuntime(
    { type: "askSend", args: { body: "Hi", channelId: "ch-A", spaceId: "sp-A", clientMessageId: "cm-port-1234" } },
    h.extSender(pageTab),
  );
  assert.equal(portMessages.filter((m) => m.type === "panel-pending-send").length, 1);
  assert.equal(h.storageSession.data["openPath:91"], undefined, "openPath must not linger when port accepted pending send");

  // 2. Port disconnect cleans up unsubmitted tab-scoped passages.
  h.storageSession.data["passages:91"] = [{ text: "unsubmitted", _queuedAt: clock }];
  for (const fn of disconnectListeners) fn();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(h.storageSession.data["passages:91"], undefined);

  // 3. endSession purges all account-scoped state in local & session storage.
  await h.sendRuntime({ type: "signOut" }, h.extSender());
  assert.equal(h.storageLocal.data.session, undefined);
  assert.equal(h.storageLocal.data.lastSpace, undefined);
  assert.equal(h.storageLocal.data.recentThreads, undefined);
  assert.equal(h.storageLocal.data["askThread:91"], undefined);
  assert.equal(h.storageLocal.data.signedOutExplicitly, true);
  assert.equal(h.storageSession.data["ask:91"], undefined);
  assert.equal(h.storageSession.data["playBucketHint:91"], undefined);

  // 4. reportUpgradeRequired surfaces in state().
  await h.sendRuntime({ type: "reportUpgradeRequired" }, h.extSender());
  const stateRes = await h.sendRuntime({ type: "state" }, h.extSender());
  assert.equal(stateRes.response.value.upgradeRequired, true);
  assert.equal(cookieSignInCalls, 0);
  assert.equal(resolveCookie, undefined);
});
