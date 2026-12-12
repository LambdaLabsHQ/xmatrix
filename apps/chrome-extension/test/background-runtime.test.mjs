import assert from "node:assert/strict";
import test from "node:test";

import { initBackgroundRuntime } from "../src/background-runtime.js";

function makeJwt(expSeconds, sub = "user-1") {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub, exp: expSeconds })).toString("base64url");
  return `${header}.${payload}.sig`;
}

function createStorageArea(initial = {}) {
  const data = { ...initial };
  return {
    data,
    async get(keys) {
      if (keys == null) return { ...data };
      if (typeof keys === "string") return keys in data ? { [keys]: data[keys] } : {};
      if (Array.isArray(keys)) {
        const out = {};
        for (const k of keys) if (k in data) out[k] = data[k];
        return out;
      }
      const out = {};
      for (const [k, def] of Object.entries(keys)) out[k] = k in data ? data[k] : def;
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
  permissionsGranted = false,
  executeScriptImpl,
  manifestKey = "DEV_KEY",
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

  const storageLocal = createStorageArea(local);
  const storageSession = createStorageArea(session);

  const chrome = {
    runtime: {
      id: extId,
      getManifest: () => ({
        version: "2.3.4",
        host_permissions: ["https://hub.example/*"],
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
      async sendMessage(tabId, msg) {
        sentTabMessages.push({ tabId, msg });
        return { ok: true };
      },
      onRemoved: events.onTabRemoved,
      onReplaced: events.onTabReplaced,
      onUpdated: events.onTabUpdated,
    },
    windows: {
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
      async unregisterContentScripts({ ids } = {}) {
        for (let i = registeredScripts.length - 1; i >= 0; i -= 1) {
          if (!ids || ids.includes(registeredScripts[i].id)) registeredScripts.splice(i, 1);
        }
      },
      async executeScript(spec) {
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
  const setTimeoutFn = (fn, ms) => {
    const id = nextTimerId++;
    timers.set(id, { fn, ms });
    return id;
  };
  const clearTimeoutFn = (id) => {
    timers.delete(id);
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
    panelBehaviors,
    timers,
    setTimeoutFn,
    clearTimeoutFn,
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

test("session renewal serializes concurrent refreshes, pins account identity, and drives device sign-in/out", async () => {
  const clock = Date.now();
  const expiringToken = makeJwt(Math.floor(clock / 1000) + 60);
  const renewedToken = makeJwt(Math.floor(clock / 1000) + 7200);
  let refreshCalls = 0;
  let pollStep = 0;
  const { fetchFn, requests } = createHubFetch({
    "POST /api/auth/refresh": async () => {
      refreshCalls += 1;
      return { body: { token: renewedToken, refreshToken: "refresh-2", user: { id: "u1", name: "Alice" } } };
    },
    "POST /api/auth/cli/device/start": async () => ({
      body: {
        deviceCode: "dev-code-1",
        userCode: "ABCD-1234",
        verificationUriComplete: "https://xmatrix.sh/verify",
        interval: 1,
        expiresIn: 300,
      },
    }),
    "POST /api/auth/cli/device/token": async () => {
      pollStep += 1;
      if (pollStep === 1) return { status: 429, body: { error: "slow down" } };
      if (pollStep === 2) return { body: { status: "pending", interval: 1 } };
      return { body: { status: "approved", token: renewedToken, refreshToken: "refresh-3", user: { id: "u1", name: "Alice" } } };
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

  // rememberAccount updates own account, and refuses to overwrite with a different user ID.
  await h.sendRuntime({ type: "rememberAccount", args: { user: { id: "u1", name: "Alice Updated" } } }, h.extSender());
  assert.equal(h.storageLocal.data.session.user.name, "Alice Updated");
  await h.sendRuntime({ type: "rememberAccount", args: { user: { id: "u2", name: "Mallory" } } }, h.extSender());
  assert.equal(h.storageLocal.data.session.user.id, "u1");

  // Sign out clears session & calls Hub sign-out.
  const out = await h.sendRuntime({ type: "signOut" }, h.extSender());
  assert.equal(out.response.ok, true);
  assert.equal(h.storageLocal.data.session, undefined);
  assert.ok(requests.some((r) => r.path === "/api/auth/cli/sign-out"));

  // Device sign-in opens verification tab, polls through 429 + pending -> approved, and stores session.
  const started = await h.sendRuntime({ type: "signIn" }, h.extSender());
  assert.deepEqual(started.response, { ok: true, value: { userCode: "ABCD-1234" } });
  await new Promise((r) => setTimeout(r, 15));
  const state = await h.sendRuntime({ type: "state" }, h.extSender());
  assert.deepEqual(state.response, { ok: true, value: { signedIn: true, signIn: null } });

  // Cancel sign-in clears pending sign-in state and alarm.
  await h.storageSession.set({ signIn: { deviceCode: "d2", userCode: "WXYZ", expiresAt: clock - 1 } });
  h.events.onAlarm.fire({ name: "sign-in" });
  await new Promise((r) => setTimeout(r, 15));
  assert.match(h.storageSession.data.signIn.error, /expired/i);
  await h.sendRuntime({ type: "cancelSignIn" }, h.extSender());
  assert.equal(h.storageSession.data.signIn, undefined);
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
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(h.sentTabMessages.some((m) => m.tabId === 1 && m.msg.type === "panel-state" && m.msg.open === false));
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

  // askDock encodes validated messageId anchor and respects 60s expiry in takeOpenPath.
  await h.sendRuntime({ type: "askDock", args: { spaceId: "sp-fresh", channelId: "ch-new", messageId: "msg_42" } }, h.extSender(tab));
  clock += 61_000;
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
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(h.createdMenus.length, 3);
  assert.ok(h.badgeTexts.includes(""));
  assert.equal(h.registeredScripts.length, 1);

  // Revoking host permission unregisters selection content script.
  h.chrome.permissions.setGranted(false);
  h.events.onPermRemoved.fire();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(h.registeredScripts.length, 0);

  // Re-granting re-registers selection script and reaches open pages.
  h.chrome.permissions.setGranted(true);
  h.events.onPermAdded.fire();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(h.registeredScripts.length, 1);

  // Context menu click on a restricted page falls back to opening the side panel and queuing the passage.
  failScript = true;
  h.events.onMenuClicked.fire({ menuItemId: "ask", selectionText: "Quoted PDF line", pageUrl: webTab.url }, webTab);
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(h.panelOpens.some((p) => p.tabId === 60));
  const passages = await h.sendRuntime({ type: "takePassages" }, h.extSender());
  assert.equal(passages.response.value.length, 1);
  assert.equal(passages.response.value[0].text, "Quoted PDF line");

  // Navigation inside a bound tab emits `page-updated`.
  h.events.onTabUpdated.fire(60, { url: "https://example.com/article/2" }, { ...webTab, url: "https://example.com/article/2" });
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(h.sentTabMessages.some((m) => m.tabId === 60 && m.msg.type === "page-updated"));

  // Tab replacement migrates bound thread & open panel port to the new tab ID.
  h.connectPort("sidepanel:60");
  h.events.onTabReplaced.fire(61, 60);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(h.storageLocal.data["askThread:60"], undefined);
  assert.equal(h.storageLocal.data["askThread:61"].channelId, "ch-1");

  // panelReady releases inline app for open panel tab.
  await h.sendRuntime({ type: "panelReady", args: { tabId: 61 } }, h.extSender());
  assert.ok(h.sentTabMessages.some((m) => m.tabId === 61 && m.msg.type === "panel-release"));

  // Closing a tab clears its thread and session keys.
  h.storageSession.data["ask:61"] = { text: "temp" };
  h.events.onTabRemoved.fire(61);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(h.storageLocal.data["askThread:61"], undefined);
  assert.equal(h.storageSession.data["ask:61"], undefined);

  // Startup clears leftover tab threads from prior browser session.
  h.storageLocal.data["askThread:77"] = { spaceId: "sp-1", channelId: "ch-old" };
  h.events.onStartup.fire();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(h.storageLocal.data["askThread:77"], undefined);
});
