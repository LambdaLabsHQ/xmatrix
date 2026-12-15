import assert from "node:assert/strict";
import test from "node:test";

import {
  createPkcePair,
  freshAccessToken,
  hubUrl,
  listSpaces,
  redeemAppSignInCode,
  tryExtensionCookieSignIn,
  withSession,
} from "../src/hub-client.js";

/** A Hub that answers each path from `routes` and records what it was sent. */
function fakeHub(routes) {
  const calls = [];
  const fetch = async (url, init) => {
    const { pathname, search } = new URL(url);
    calls.push({
      path: pathname + search,
      method: init.method,
      headers: init.headers,
      credentials: init.credentials,
      body: init.body && JSON.parse(init.body),
    });
    const answer = await routes[`${init.method} ${pathname}`]?.(calls.at(-1));
    if (!answer) return new Response(JSON.stringify({ error: "not found" }), { status: 404 });
    return new Response(JSON.stringify(answer.json ?? {}), { status: answer.status ?? 200 });
  };
  return { calls, deps: { fetch, hubUrl: "https://hub.test", version: "4.7.3" } };
}

function memoryStore(session) {
  let value = session;
  return { get: async () => value, set: async (next) => { value = next; return true; }, peek: () => value };
}

const session = { token: "old", refreshToken: "refresh-1", user: null, hubUrl: "https://hub.test" };

// The Hub refuses bearer requests whose client identity is missing or unknown
// once legacy admission is off (client-compatibility-gate.ts); the extension
// must declare itself as an app on every call.
test("every call declares an app client identity the Hub's compatibility gate admits", async () => {
  const { calls, deps } = fakeHub({ "GET /api/spaces": () => ({ json: { spaces: [] } }) });
  await listSpaces(deps, "t");
  assert.equal(calls[0].headers["x-xmatrix-client-component"], "app");
  assert.equal(calls[0].headers["x-xmatrix-client-protocol"], "2");
  assert.equal(calls[0].headers["x-xmatrix-client-version"], "4.7.3");
  assert.equal(calls[0].headers.authorization, "Bearer t");
});

test("an expired access token is renewed once and the call retried with the new one", async () => {
  const { calls, deps } = fakeHub({
    "GET /api/spaces": ({ headers }) => (headers.authorization === "Bearer new"
      ? { json: { spaces: [] } } : { status: 401, json: { error: "expired" } }),
    "POST /api/auth/refresh": () => ({ json: { token: "new", refreshToken: "refresh-2", user: { id: "u1", name: "Dana" } } }),
  });
  const store = memoryStore(session);
  await withSession(deps, store, listSpaces);
  assert.deepEqual(calls.map((call) => call.path), ["/api/spaces", "/api/auth/refresh", "/api/spaces"]);
  assert.equal(store.peek().refreshToken, "refresh-2");
});

test("a background call must not replay a refused write under another account", async () => {
  const { calls, deps } = fakeHub({
    "GET /api/spaces": () => ({ status: 401 }),
    "POST /api/auth/refresh": () => ({ json: { token: "different", refreshToken: "new", user: { id: "u2" } } }),
  });
  const store = memoryStore({ ...session, user: { id: "u1" } });
  await assert.rejects(withSession(deps, store, listSpaces), (error) => error.code === "account_mismatch");
  assert.equal(store.peek().user.id, "u1");
  assert.deepEqual(calls.map((call) => call.path), ["/api/spaces", "/api/auth/refresh"]);
});

test("a refused renewal forgets the session so the popup asks to sign in again", async () => {
  const { deps } = fakeHub({
    "GET /api/spaces": () => ({ status: 401, json: { error: "expired" } }),
    "POST /api/auth/refresh": () => ({ status: 401, json: { error: "revoked" } }),
  });
  const store = memoryStore(session);
  await assert.rejects(withSession(deps, store, listSpaces), (error) => error.code === "signed_out");
  assert.equal(store.peek(), null);
});

test("a renewal that fails for another reason keeps the session", async () => {
  const { deps } = fakeHub({
    "GET /api/spaces": () => ({ status: 401, json: { error: "expired" } }),
    "POST /api/auth/refresh": () => ({ status: 503, json: { error: "unavailable" } }),
  });
  const store = memoryStore(session);
  await assert.rejects(withSession(deps, store, listSpaces), (error) => error.status === 503);
  assert.equal(store.peek(), session);
});

test("extension cookie sign-in sends credentials and PKCE code redemption exchanges for a session", async () => {
  const pair = await createPkcePair();
  assert.match(pair.codeChallenge, /^[A-Za-z0-9_-]{43}$/u);
  assert.match(pair.state, /^[A-Za-z0-9_-]{16,128}$/u);
  assert.ok(pair.codeVerifier.length >= 43);

  const answers = [
    { signedIn: false, loginUrl: "https://xmatrix.page/login" },
    { signedIn: true, token: "t", refreshToken: "r", user: { id: "u1", email: "d@example.test" } },
  ];
  const { calls, deps } = fakeHub({
    "POST /api/auth/extension/session": () => ({ json: answers.shift() }),
    "POST /api/auth/app/token": () => ({
      json: { token: "t2", refreshToken: "r2", user: { id: "u1", name: "Daniel", email: "d@example.test" } },
    }),
  });

  const unsigned = await tryExtensionCookieSignIn(deps);
  assert.deepEqual(unsigned, { signedIn: false, loginUrl: "https://xmatrix.page/login" });
  assert.equal(calls[0].credentials, "include");
  assert.deepEqual(calls[0].body, { silent: true });

  const signed = await tryExtensionCookieSignIn(deps);
  assert.equal(signed.signedIn, true);
  assert.deepEqual(signed.session, {
    token: "t", refreshToken: "r", hubUrl: "https://hub.test",
    user: { id: "u1", name: "d@example.test", email: "d@example.test", avatarUrl: undefined },
  });

  const redeemed = await redeemAppSignInCode(deps, { code: "c0de", codeVerifier: pair.codeVerifier });
  assert.equal(calls[2].credentials, "omit");
  assert.deepEqual(calls[2].body, { code: "c0de", codeVerifier: pair.codeVerifier });
  assert.deepEqual(redeemed, {
    token: "t2", refreshToken: "r2", hubUrl: "https://hub.test",
    user: { id: "u1", name: "Daniel", email: "d@example.test", avatarUrl: undefined },
  });
});

function jwt(expSeconds) {
  return `h.${Buffer.from(JSON.stringify({ exp: expSeconds })).toString("base64url")}.s`;
}

test("the side panel gets the current token while it has life left, and a renewed one near its end", async () => {
  const now = Math.floor(Date.now() / 1000);
  const renewed = jwt(now + 3600);
  const { calls, deps } = fakeHub({ "POST /api/auth/refresh": () => ({ json: { token: renewed, refreshToken: "refresh-2" } }) });
  const store = memoryStore({ ...session, token: jwt(now + 1800) });
  assert.equal(await freshAccessToken(deps, store), store.peek().token);
  assert.equal(calls.length, 0);
  await store.set({ ...session, token: jwt(now + 60) });
  assert.equal(await freshAccessToken(deps, store), renewed);
  assert.equal(store.peek().refreshToken, "refresh-2");
});

test("a renewal keeps the account it was signed in as, and takes the Hub's when it names one", async () => {
  const account = { id: "u1", name: "Dana", email: "d@example.test", avatarUrl: undefined };
  const answers = [{ token: jwt(1), refreshToken: "refresh-2" },
    { token: jwt(2), refreshToken: "refresh-3", user: { id: "u1", name: "Dana Scully", email: "d@example.test" } }];
  const { deps } = fakeHub({ "POST /api/auth/refresh": () => ({ json: answers.shift() }) });
  const store = memoryStore({ ...session, token: jwt(0), user: account });
  await freshAccessToken(deps, store);
  assert.deepEqual(store.peek().user, account);
  // Asked for outright (the account was renamed under the token), whatever life the token has left.
  await store.set({ ...store.peek(), token: jwt(Math.floor(Date.now() / 1000) + 3600) });
  await freshAccessToken(deps, store, Infinity);
  assert.equal(store.peek().user.name, "Dana Scully");
  assert.equal(store.peek().refreshToken, "refresh-3");
});

test("the Hub a build talks to is the one host its manifest may reach", () => {
  assert.equal(hubUrl({ host_permissions: ["https://xmatrix-hub.xmatrix.sh/*"] }), "https://xmatrix-hub.xmatrix.sh");
  assert.equal(hubUrl({ host_permissions: ["http://localhost:8787/*"] }), "http://localhost:8787");
});

test("a refused renewal for the side panel signs it out", async () => {
  const { deps } = fakeHub({ "POST /api/auth/refresh": () => ({ status: 401, json: { error: "revoked" } }) });
  const store = memoryStore({ ...session, token: jwt(0) });
  assert.equal(await freshAccessToken(deps, store), null);
  assert.equal(store.peek(), null);
});

// An Agent's page read (`xmatrix browse`) is answered by the owner's signed-in extension, nothing more.
test("a page read is answered to the request's own route, with the owner's token", async () => {
  const { answerBrowserRead } = await import("../src/hub-client.js");
  const { calls, deps } = fakeHub({ "POST /api/browser/read/req-12345678/answer": () => ({ json: { settled: true } }) });
  const settled = await answerBrowserRead(deps, "t", "req-12345678", { title: "A", href: "https://a.test/", text: "hello" });
  assert.equal(settled, true);
  assert.equal(calls[0].headers.authorization, "Bearer t");
  assert.deepEqual(calls[0].body, { title: "A", href: "https://a.test/", text: "hello" });
});

// A question asked in the box on a page carries that page, as a message written in the side panel does.
test("a message can carry the page it was written on", async () => {
  const { sendMessage } = await import("../src/hub-client.js");
  const { calls, deps } = fakeHub({ "POST /api/channels/c1/messages": () => ({ json: { message: { messageId: "m1" } } }) });
  await sendMessage(deps, "t", { channelId: "c1", body: "is this right?", clientMessageId: "x",
    metadata: { browserPage: { title: "Home / X", href: "https://x.com/home" } } });
  assert.deepEqual(calls[0].body.metadata, { browserPage: { title: "Home / X", href: "https://x.com/home" } });
  await sendMessage(deps, "t", { channelId: "c1", body: "again", clientMessageId: "y" });
  assert.equal(calls[1].body.metadata, undefined);
});

// The Hub committed the message but could not hand its Agent launch on, and asks for the same request again
// (agent-launch-coordinator-wake.ts): the question box on a page must not fail on that (Daniel 2026-11-24).
test("a message the Hub asks to send again is sent again, with the same clientMessageId, until it lands", async () => {
  const { sendMessage } = await import("../src/hub-client.js");
  const calls = [];
  const waits = [];
  let answers = [
    { status: 503, json: { error: "Agent Launch Channel coordinator is unavailable", code: "agent_launch_handover_unavailable", retryable: true }, retryAfter: "1" },
    { status: 200, json: { message: { messageId: "m1" } } },
  ];
  const deps = { hubUrl: "https://hub.test", version: "4.7.3", fetch: async (url, init) => {
    calls.push(JSON.parse(init.body));
    const next = answers.shift();
    return new Response(JSON.stringify(next.json), { status: next.status, headers: next.retryAfter ? { "retry-after": next.retryAfter } : {} });
  } };
  const sent = await sendMessage(deps, "t", { channelId: "c1", body: "is this right?", clientMessageId: "cm-1" },
    { sleep: async (ms) => { waits.push(ms); } });
  assert.equal(sent.messageId, "m1");
  assert.deepEqual(calls.map((call) => call.clientMessageId), ["cm-1", "cm-1"]);
  assert.deepEqual(waits, [1000]);

  // A refusal that is not transient is not sent again.
  calls.length = 0;
  answers = [{ status: 400, json: { error: "Message body is empty", code: "invalid_request" } }];
  await assert.rejects(sendMessage(deps, "t", { channelId: "c1", body: "", clientMessageId: "cm-2" }, { sleep: async () => {} }),
    /Message body is empty/u);
  assert.equal(calls.length, 1);

  // A dropped connection is; and it gives up after three attempts, saying why.
  calls.length = 0;
  const dropped = { ...deps, fetch: async (url, init) => { calls.push(JSON.parse(init.body)); throw new TypeError("Failed to fetch"); } };
  await assert.rejects(sendMessage(dropped, "t", { channelId: "c1", body: "x", clientMessageId: "cm-3" }, { sleep: async () => {} }),
    /Failed to fetch/u);
  assert.equal(calls.length, 3);
});

test("saveConnectorCredentials writes directly when connected and creates the row only on 404", async () => {
  const { readConnectorCredentials, saveConnectorCredentials } = await import("../src/hub-client.js");
  // Existing connection: PUT succeeds directly without touching connection status via PATCH.
  const existing = fakeHub({
    "GET /api/spaces/s1/app-connections/googleplay/credentials": () => ({
      json: { plain: { reportsBucket: "pubsite_prod_rev_1111111111" }, credentialFields: ["oauthToken", "reportsBucket"] },
    }),
    "PUT /api/spaces/s1/app-connections/googleplay/credentials": () => ({
      json: { plain: { reportsBucket: "pubsite_prod_rev_2222222222" }, credentialFields: ["oauthToken", "reportsBucket"] },
    }),
  });
  const current = await readConnectorCredentials(existing.deps, "t", { spaceId: "s1", providerId: "googleplay" });
  assert.equal(current.plain.reportsBucket, "pubsite_prod_rev_1111111111");
  await saveConnectorCredentials(existing.deps, "t", {
    spaceId: "s1", providerId: "googleplay", providerName: "Google Play Console",
    fields: { reportsBucket: "pubsite_prod_rev_2222222222" },
  });
  assert.deepEqual(existing.calls.map((c) => `${c.method} ${c.path}`), [
    "GET /api/spaces/s1/app-connections/googleplay/credentials",
    "PUT /api/spaces/s1/app-connections/googleplay/credentials",
  ]);

  // Missing row: PUT returns 404, creates disconnected row via PATCH, then retries PUT.
  let putCount = 0;
  const missing = fakeHub({
    "GET /api/spaces/s1/app-connections/googleplay/credentials": () => ({ status: 404, json: { error: "App connection not found" } }),
    "PUT /api/spaces/s1/app-connections/googleplay/credentials": () => {
      putCount += 1;
      return putCount === 1
        ? { status: 404, json: { error: "App connection not found" } }
        : { json: { plain: { reportsBucket: "pubsite_prod_rev_2222222222" } } };
    },
    "PATCH /api/spaces/s1/app-connections/googleplay": () => ({ json: { connection: { providerId: "googleplay", status: "disconnected" } } }),
  });
  assert.equal(await readConnectorCredentials(missing.deps, "t", { spaceId: "s1", providerId: "googleplay" }), null);
  await saveConnectorCredentials(missing.deps, "t", {
    spaceId: "s1", providerId: "googleplay", providerName: "Google Play Console",
    fields: { reportsBucket: "pubsite_prod_rev_2222222222" },
  });
  assert.deepEqual(missing.calls.map((c) => `${c.method} ${c.path}`), [
    "GET /api/spaces/s1/app-connections/googleplay/credentials",
    "PUT /api/spaces/s1/app-connections/googleplay/credentials",
    "PATCH /api/spaces/s1/app-connections/googleplay",
    "PUT /api/spaces/s1/app-connections/googleplay/credentials",
  ]);
});

test("createConversation sends x-xmatrix-idempotency-key when requestKey is provided and retries transient 503", async () => {
  const { createConversation } = await import("../src/hub-client.js");
  let attempts = 0;
  const seenHeaders = [];
  const deps = {
    hubUrl: "https://hub.test",
    version: "4.12.2",
    fetch: async (_url, init) => {
      attempts += 1;
      seenHeaders.push(init.headers);
      if (attempts === 1) {
        return new Response(JSON.stringify({ error: "busy", retryable: true }), { status: 503 });
      }
      return new Response(JSON.stringify({ channel: { id: "ch-idem", spaceId: "sp-1", name: "Page" } }), { status: 200 });
    },
  };
  const created = await createConversation(
    deps,
    "tok",
    {
      spaceId: "sp-1",
      name: "Page",
      memberName: "Daniel",
      requestKey: "rk-idem-1",
      metadata: { autoName: true, createdBy: "chrome-extension" },
    },
    { sleep: async () => {} },
  );
  assert.equal(created.id, "ch-idem");
  assert.equal(attempts, 2);
  assert.equal(seenHeaders[0]["x-xmatrix-idempotency-key"], "rk-idem-1");
  assert.equal(seenHeaders[1]["x-xmatrix-idempotency-key"], "rk-idem-1");
});
