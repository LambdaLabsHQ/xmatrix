import assert from "node:assert/strict";
import test from "node:test";

import {
  HubError,
  answerBrowserRead,
  createConversation,
  createPkcePair,
  freshAccessToken,
  hubUrl,
  listSpaces,
  readConnectorCredentials,
  redeemAppSignInCode,
  saveConnectorCredentials,
  sendMessage,
  tryExtensionCookieSignIn,
  withSession,
} from "../src/hub-client.js";
import {
  DEFAULT_FALLBACK_DELAY_MS,
  OUTBOX_ALARM_NAME,
  OUTBOX_FAILURES_STORAGE_KEY,
  OUTBOX_STORAGE_KEY,
  createOutbox,
} from "../src/outbox.js";
import { createStorageArea, fakeAlarms, fakeClock, fakeHub, makeJwt } from "./chrome-harness.mjs";

function memoryStore(initial) {
  let value = initial;
  return { get: async () => value, set: async (next) => { value = next; return true; }, peek: () => value };
}

function makeTestOutbox({
  storage = createStorageArea({}, { clone: true }),
  sessionStorage,
  alarms = fakeAlarms(),
  start = 1_700_000_000_000,
  deliver,
  ...rest
} = {}) {
  const clock = fakeClock(start);
  const delivered = [];
  const outbox = createOutbox({
    storage,
    ...(sessionStorage ? { sessionStorage } : {}),
    alarms,
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    deliver: deliver ?? (async (entry) => { delivered.push(entry); }),
    ...rest,
  });
  return { storage, alarms, clock, delivered, outbox };
}

test("hub-client: identity headers, session renewal, PKCE/cookie auth, message retries, and connector credentials", async () => {
  const session = { token: "old", refreshToken: "refresh-1", user: null, hubUrl: "https://hub.test" };
  const spacesHub = fakeHub({ "GET /api/spaces": () => ({ json: { spaces: [] } }) });
  await listSpaces(spacesHub.deps, "t");
  assert.equal(spacesHub.calls[0].headers["x-xmatrix-client-component"], "app");
  assert.equal(spacesHub.calls[0].headers["x-xmatrix-client-protocol"], "2");
  assert.equal(spacesHub.calls[0].headers["x-xmatrix-client-version"], "4.7.3");
  assert.equal(spacesHub.calls[0].headers.authorization, "Bearer t");

  const renewHub = fakeHub({
    "GET /api/spaces": ({ headers }) => (headers.authorization === "Bearer new" ? { json: { spaces: [] } } : { status: 401, json: { error: "expired" } }),
    "POST /api/auth/refresh": () => ({ json: { token: "new", refreshToken: "refresh-2", user: { id: "u1", name: "Dana" } } }),
  });
  const renewStore = memoryStore(session);
  await withSession(renewHub.deps, renewStore, listSpaces);
  assert.deepEqual(renewHub.calls.map((c) => c.path), ["/api/spaces", "/api/auth/refresh", "/api/spaces"]);
  assert.equal(renewStore.peek().refreshToken, "refresh-2");

  const mismatchHub = fakeHub({
    "GET /api/spaces": () => ({ status: 401 }),
    "POST /api/auth/refresh": () => ({ json: { token: "other", refreshToken: "new", user: { id: "u2" } } }),
  });
  await assert.rejects(withSession(mismatchHub.deps, memoryStore({ ...session, user: { id: "u1" } }), listSpaces), (e) => e.code === "account_mismatch");

  const revokedStore = memoryStore(session);
  await assert.rejects(
    withSession(fakeHub({ "GET /api/spaces": () => ({ status: 401 }), "POST /api/auth/refresh": () => ({ status: 401 }) }).deps, revokedStore, listSpaces),
    (e) => e.code === "signed_out",
  );
  assert.equal(revokedStore.peek(), null);

  const outageStore = memoryStore(session);
  await assert.rejects(
    withSession(fakeHub({ "GET /api/spaces": () => ({ status: 401 }), "POST /api/auth/refresh": () => ({ status: 503 }) }).deps, outageStore, listSpaces),
    (e) => e.status === 503,
  );
  assert.equal(outageStore.peek(), session);

  const pair = await createPkcePair();
  assert.match(pair.codeChallenge, /^[A-Za-z0-9_-]{43}$/u);
  const authAnswers = [
    { signedIn: false, loginUrl: "https://xmatrix.page/login" },
    { signedIn: true, token: "t", refreshToken: "r", user: { id: "u1", email: "d@example.test" } },
  ];
  const authHub = fakeHub({
    "POST /api/auth/extension/session": () => ({ json: authAnswers.shift() }),
    "POST /api/auth/app/token": () => ({ json: { token: "t2", refreshToken: "r2", user: { id: "u1", name: "Daniel", email: "d@example.test" } } }),
  });
  assert.equal((await tryExtensionCookieSignIn(authHub.deps)).signedIn, false);
  assert.equal(authHub.calls[0].credentials, "include");
  assert.equal((await tryExtensionCookieSignIn(authHub.deps)).session.user.name, "d@example.test");
  assert.equal((await redeemAppSignInCode(authHub.deps, { code: "c0de", codeVerifier: pair.codeVerifier })).token, "t2");

  const nowSec = Math.floor(Date.now() / 1000);
  const renewed = makeJwt(nowSec + 3600);
  const freshHub = fakeHub({ "POST /api/auth/refresh": () => ({ json: { token: renewed, refreshToken: "r2" } }) });
  const freshStore = memoryStore({ ...session, token: makeJwt(nowSec + 1800) });
  assert.equal(await freshAccessToken(freshHub.deps, freshStore), freshStore.peek().token);
  await freshStore.set({ ...session, token: makeJwt(nowSec + 60) });
  assert.equal(await freshAccessToken(freshHub.deps, freshStore), renewed);
  assert.equal(
    await freshAccessToken(
      fakeHub({ "POST /api/auth/refresh": () => ({ status: 401 }) }).deps,
      memoryStore({ ...session, token: makeJwt(0) }),
    ),
    null,
  );

  assert.equal(hubUrl({ host_permissions: ["https://xmatrix-hub.xmatrix.sh/*"] }), "https://xmatrix-hub.xmatrix.sh");
  assert.equal(hubUrl({ host_permissions: ["http://localhost:8787/*"] }), "http://localhost:8787");

  const readHub = fakeHub({
    "POST /api/browser/read/req-12345678/answer": () => ({ json: { settled: true } }),
    "POST /api/channels/c1/messages": () => ({ json: { message: { messageId: "m1" } } }),
  });
  assert.equal(await answerBrowserRead(readHub.deps, "t", "req-12345678", { title: "A", href: "https://a.test/", text: "hi" }), true);
  await sendMessage(readHub.deps, "t", { channelId: "c1", body: "q", clientMessageId: "x", metadata: { browserPage: { title: "X", href: "https://x.com" } } });
  await sendMessage(readHub.deps, "t", { channelId: "c1", body: "q2", clientMessageId: "y" });
  assert.equal(readHub.calls[2].body.metadata, undefined);

  const waits = [];
  const sentIds = [];
  let retryQueue = [
    { status: 503, json: { error: "busy", retryable: true }, retryAfter: "1" },
    { status: 200, json: { message: { messageId: "m1" } } },
  ];
  const retryDeps = {
    hubUrl: "https://hub.test",
    version: "4.7.3",
    fetch: async (_url, init) => {
      sentIds.push(JSON.parse(init.body).clientMessageId);
      const next = retryQueue.shift();
      return new Response(JSON.stringify(next.json), { status: next.status, headers: next.retryAfter ? { "retry-after": next.retryAfter } : {} });
    },
  };
  assert.equal(
    (
      await sendMessage(
        retryDeps,
        "t",
        { channelId: "c1", body: "q", clientMessageId: "cm-1" },
        {
          sleep: async (ms) => {
            waits.push(ms);
          },
        },
      )
    ).messageId,
    "m1",
  );
  assert.deepEqual(sentIds, ["cm-1", "cm-1"]);
  assert.deepEqual(waits, [1000]);

  retryQueue = [{ status: 400, json: { error: "empty" } }];
  await assert.rejects(sendMessage(retryDeps, "t", { channelId: "c1", body: "", clientMessageId: "cm-2" }, { sleep: async () => {} }), /empty/u);

  let netCalls = 0;
  await assert.rejects(
    sendMessage(
      {
        ...retryDeps,
        fetch: async () => {
          netCalls += 1;
          throw new TypeError("Failed to fetch");
        },
      },
      "t",
      { channelId: "c1", body: "x", clientMessageId: "cm-3" },
      { sleep: async () => {} },
    ),
    /Failed to fetch/u,
  );
  assert.equal(netCalls, 3);

  let putCount = 0;
  const credHub = fakeHub({
    "GET /api/spaces/s1/app-connections/googleplay/credentials": () => ({ status: 404, json: { error: "not found" } }),
    "PUT /api/spaces/s1/app-connections/googleplay/credentials": () =>
      ++putCount === 1
        ? { status: 404, json: { error: "not found" } }
        : { json: { plain: { reportsBucket: "b2" } } },
    "PATCH /api/spaces/s1/app-connections/googleplay": () => ({ json: { connection: { providerId: "googleplay", status: "disconnected" } } }),
  });
  assert.equal(await readConnectorCredentials(credHub.deps, "t", { spaceId: "s1", providerId: "googleplay" }), null);
  await saveConnectorCredentials(credHub.deps, "t", { spaceId: "s1", providerId: "googleplay", providerName: "Play", fields: { reportsBucket: "b2" } });
  assert.deepEqual(credHub.calls.map((c) => c.method), ["GET", "PUT", "PATCH", "PUT"]);

  let convAttempts = 0;
  const created = await createConversation(
    {
      hubUrl: "https://hub.test",
      version: "4.12.2",
      fetch: async (_u, init) => {
        assert.equal(init.headers["x-xmatrix-idempotency-key"], "rk-1");
        return ++convAttempts === 1
          ? new Response(JSON.stringify({ error: "busy", retryable: true }), { status: 503 })
          : new Response(JSON.stringify({ channel: { id: "ch-idem", spaceId: "sp-1", name: "Page" } }), { status: 200 });
      },
    },
    "tok",
    { spaceId: "sp-1", name: "Page", memberName: "Daniel", requestKey: "rk-1" },
    { sleep: async () => {} },
  );
  assert.equal(created.id, "ch-idem");
  assert.equal(convAttempts, 2);
});

test("outbox: ack cancellation, tab-close flush, SW recovery, retry progress, failures, immutability, draftMutable, and FIFO", async () => {
  assert.equal(DEFAULT_FALLBACK_DELAY_MS, 20_000);

  const normal = makeTestOutbox({ fallbackDelayMs: 8_000 });
  await normal.outbox.register({
    clientMessageId: "cm-1",
    userId: "u1",
    tabId: 12,
    source: "inline",
    channelCreate: { requestKey: "rk-1", spaceId: "sp-1", name: "Article", mode: "open", memberName: "Daniel" },
    body: "Hello?",
  });
  assert.equal(normal.alarms.active.has(OUTBOX_ALARM_NAME), true);
  await normal.outbox.ack("cm-1");
  assert.equal(normal.alarms.active.has(OUTBOX_ALARM_NAME), false);
  await normal.clock.advance(20_000);
  assert.equal(normal.delivered.length, 0);

  const nav = makeTestOutbox({ fallbackDelayMs: 8_000 });
  await nav.outbox.register({
    clientMessageId: "cm-nav",
    userId: "u1",
    tabId: 5,
    source: "inline",
    channelCreate: {
      requestKey: "rk-nav",
      spaceId: "sp-1",
      name: "A",
      mode: "open",
      memberName: "D",
    },
    body: "Q",
  });
  await nav.outbox.register({ clientMessageId: "cm-panel", userId: "u1", tabId: 5, source: "sidepanel", channelId: "ch-1", spaceId: "sp-1", body: "P" });
  await nav.outbox.flushForTab(5, { source: "inline" });
  assert.deepEqual(nav.delivered.map((x) => x.clientMessageId), ["cm-nav"]);
  await nav.outbox.flushForTab(5, { tabRemoved: true });
  assert.deepEqual(nav.delivered.map((x) => x.clientMessageId), ["cm-nav", "cm-panel"]);

  const race = makeTestOutbox({ fallbackDelayMs: 8_000 });
  await race.outbox.flushForTab(77, { tabRemoved: true });
  await race.outbox.register({ clientMessageId: "cm-race", userId: "u1", tabId: 77, source: "inline", channelId: "ch-77", body: "Late" });
  assert.deepEqual(race.delivered.map((x) => x.clientMessageId), ["cm-race"]);

  const sw1 = makeTestOutbox({ fallbackDelayMs: 8_000, deliver: async () => { throw new Error("not yet"); } });
  await sw1.outbox.register({ clientMessageId: "cm-hib", userId: "u1", tabId: 9, source: "inline", channelId: "ch-9", body: "Sleep" });
  const sw2 = makeTestOutbox({ storage: sw1.storage, alarms: sw1.alarms, start: 1_700_000_010_000, fallbackDelayMs: 8_000 });
  await sw2.outbox.recover();
  assert.deepEqual(sw2.delivered.map((x) => x.clientMessageId), ["cm-hib"]);
  assert.equal(sw1.storage.peek(OUTBOX_STORAGE_KEY), undefined);

  let attempts = 0;
  const retryBox = makeTestOutbox({
    fallbackDelayMs: 8_000,
    deliver: async (_entry, { onChannelCreated }) => {
      if (++attempts === 1) {
        await onChannelCreated({ channelId: "ch-new", spaceId: "sp-1" });
        throw new HubError(503, "Outage", "unavailable", { retryable: true });
      }
    },
  });
  await retryBox.outbox.register({
    clientMessageId: "cm-ret",
    userId: "u1",
    tabId: 10,
    source: "inline",
    channelCreate: {
      requestKey: "rk-r",
      spaceId: "sp-1",
      name: "F",
      mode: "open",
      memberName: "D",
    },
    body: "R",
  });
  await retryBox.outbox.flushForTab(10, { tabRemoved: true });
  assert.equal((await retryBox.outbox.list())[0].channelCreated, true);
  await retryBox.clock.advance(3_000);
  assert.equal(attempts, 2);
  assert.equal((await retryBox.outbox.list()).length, 0);

  const failBox = makeTestOutbox({
    fallbackDelayMs: 20_000,
    deliver: async (entry) => {
      if (entry.clientMessageId === "cm-mis") throw new HubError(403, "other account", "account_mismatch");
      throw new HubError(403, "Forbidden", "forbidden");
    },
  });
  await failBox.outbox.register({ clientMessageId: "cm-403", userId: "u1", tabId: 11, source: "inline", channelId: "ch-11", body: "> Quote\n\nWhy?" });
  await failBox.outbox.flushForTab(11, { tabRemoved: true });
  assert.equal((await failBox.outbox.listFailures())[0].preview, "Why?");
  await failBox.outbox.clearFailures();
  assert.equal(failBox.storage.peek(OUTBOX_FAILURES_STORAGE_KEY), undefined);
  await failBox.outbox.register({ clientMessageId: "cm-mis", userId: "u1", tabId: 12, source: "inline", channelId: "ch-12", body: "X" });
  await failBox.outbox.flushForTab(12, { tabRemoved: true });
  assert.equal((await failBox.outbox.listFailures()).length, 0);
  await failBox.outbox.register({ clientMessageId: "cm-clr", userId: "u1", tabId: 13, source: "inline", channelId: "ch-13", body: "Y" });
  await failBox.outbox.clearAll();
  assert.equal((await failBox.outbox.list()).length, 0);

  const immut = makeTestOutbox({ fallbackDelayMs: 20_000 });
  await immut.outbox.register({
    clientMessageId: "cm-im",
    userId: "u1",
    tabId: 30,
    source: "inline",
    channelCreate: { requestKey: "rk-im", spaceId: "sp-1", name: "Orig" },
    body: "Orig",
    title: "T",
    href: "https://a.test",
  });
  await immut.outbox.register({
    clientMessageId: "cm-im",
    userId: "u2",
    tabId: 31,
    source: "sidepanel",
    channelId: "ch-bound",
    spaceId: "sp-1",
    body: "Clobber",
    metadata: { route: "ok" },
  });
  await immut.outbox.register({
    clientMessageId: "cm-im",
    tabId: 32,
    channelId: "ch-hijack",
    spaceId: "sp-other",
    body: "Hijack",
    metadata: { extra: "kept" },
  });
  const [bound] = await immut.outbox.list();
  assert.equal(bound.body, "Orig");
  assert.equal(bound.channelId, "ch-bound");
  assert.deepEqual(bound.metadata, { route: "ok", extra: "kept" });

  let upgradeCalls = 0;
  const sessionStorage = createStorageArea({}, { clone: true });
  const storage = createStorageArea({}, { clone: true });
  const alarms = fakeAlarms();
  const w1 = makeTestOutbox({ storage, sessionStorage, alarms });
  await w1.outbox.register({ clientMessageId: "cm-ack", userId: "u1", tabId: 60, channelId: "ch-60", body: "once" });
  await w1.outbox.ack("cm-ack");

  const resolvers = [];
  const fifoDelivered = [];
  const w2 = makeTestOutbox({
    storage,
    sessionStorage,
    alarms,
    onUpgradeRequired: () => { upgradeCalls += 1; },
    deliver: async (entry) => {
      if (entry.clientMessageId === "cm-head-fail") throw new Error("net");
      if (entry.clientMessageId === "cm-426") throw new HubError(426, "Upgrade", "upgrade_required");
      if (entry.clientMessageId === "cm-f1") await new Promise((r) => resolvers.push(r));
      fifoDelivered.push(entry.clientMessageId);
    },
  });
  await w2.outbox.register({ clientMessageId: "cm-ack", userId: "u1", tabId: 60, channelId: "ch-60", body: "once" });
  assert.equal((await w2.outbox.list()).length, 0);

  await w2.outbox.register({ clientMessageId: "cm-draft", userId: "u1", tabId: 61, channelId: "ch-61", body: "v1", draftMutable: true });
  await w2.outbox.register({ clientMessageId: "cm-draft", userId: "u1", tabId: 61, channelId: "ch-61", body: "v2", draftMutable: true });
  assert.equal((await w2.outbox.list())[0].body, "v2");
  await w2.clock.advance(11 * 60_000);
  assert.equal((await w2.outbox.list()).length, 0);

  await w2.outbox.register({ clientMessageId: "cm-f1", userId: "u1", tabId: 51, channelId: "ch-51", body: "1" });
  await w2.outbox.register({ clientMessageId: "cm-f2", userId: "u1", tabId: 51, channelId: "ch-51", body: "2" });
  const flushing = w2.outbox.flushForTab(51, { tabRemoved: true });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(fifoDelivered, []);
  resolvers[0]();
  await flushing;
  assert.deepEqual(fifoDelivered, ["cm-f1", "cm-f2"]);

  await w2.outbox.register({ clientMessageId: "cm-head-fail", userId: "u1", tabId: 62, channelId: "ch-62", body: "1" });
  await w2.outbox.register({ clientMessageId: "cm-wait", userId: "u1", tabId: 62, channelId: "ch-62", body: "2" });
  await w2.outbox.flushForTab(62);
  assert.equal(fifoDelivered.includes("cm-wait"), false);

  await w2.outbox.register({ clientMessageId: "cm-426", userId: "u1", tabId: 63, channelId: "ch-63", body: "old" });
  await w2.outbox.flushForTab(63);
  assert.equal(upgradeCalls, 1);
  assert.equal((await w2.outbox.listFailures()).length, 0);
});
