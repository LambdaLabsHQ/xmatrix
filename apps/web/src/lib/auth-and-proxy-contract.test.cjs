"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const {
  CLIENT_COMPATIBILITY_POLICY,
  browserPageMetadata,
  browserPageOf,
  evaluateClientCompatibility,
} = require("@xmatrix/protocol");
const { createMemoryStorage, patchGlobals } = require("./test-fixtures.cjs");

require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const { createNativeWebWorker, handleWorkerApiRequest } = require("../../worker/api-router.mjs");
const { parseLoopbackAppCallback } = require("../../worker/api/app-sign-in-handoff.mjs");
const { DesktopDownload } = require("../components/landing/desktop-download.tsx");
const {
  DownloadRecommendation,
  PostDownloadSignInLink,
  isDesktopInstallerHref,
} = require("../components/landing/download-recommendation.tsx");
const {
  proxyXMatrixRequest,
  requestAuthorizationNeedsRefresh,
  resolveProxyAuthorization,
} = require("../../worker/api/hub-proxy.mjs");
const { nativeAccountCall } = require("../../worker/api/native-auth.mjs");
const { NATIVE_ACCESS_COOKIE, NATIVE_REFRESH_COOKIE } = require("../../worker/api/native-session-core.mjs");
const { isAppShellPath } = require("./app-shell-route.ts");
const { classifyAuthClientFailure } = require("./auth-error-policy.ts");
const { createSessionTokenRenewer, sameSubjectReplacementJwt } = require("./auth-events.ts");
const {
  isTransientAuthStatus,
  isTransientNetworkSessionError,
  jwtExpiresAtSeconds,
  shouldApplySessionRead,
  shouldRefreshAuthSessionState,
} = require("./auth-session-policy.ts");
const { billingCheckoutReturn } = require("./billing-checkout-return.ts");
const { frameWindow } = require("./extension-embed-test-frame.cjs");
const embed = require("./extension-embed.ts");
const {
  deviceClientLabel,
  deviceProductName,
  nativeAppLabel,
  nativeLoginReturnUrl,
  normalizeNativeLoginClient,
} = require("./native-login-client.ts");
const { xmatrixApiRequest, xmatrixRawResponse } = require("./query/api-client.ts");
const { forgetLoginEmail, readLoginEmails, recordLoginEmail } = require("./saved-login-emails.ts");
const { sessionNotReadyMessage } = require("./session-not-ready.ts");
const {
  SIGNUP_SOURCE_BROADCAST_CHANNEL,
  __resetSignupSourceForTests,
  carrySignupSourceAcrossOwnLinks,
  currentSignupSource,
  shouldCarrySignupSourceToLink,
  waitForOpenTabSignupSource,
} = require("./signup-source.ts");
const {
  __resetSignupSourceSendForTests,
  sendSignupSource,
} = require("./signup-source-send.ts");
const { sitePagesCopy } = require("./site-pages-copy.ts");
const { ProxySessionRefreshError, classifyProxyFailure } = require("./xmatrix-proxy-failure.ts");

const makeJwt = (claims, sig = "s") =>
  `h.${Buffer.from(JSON.stringify(claims), "utf8").toString("base64url")}.${sig}`;

function withOriginEnv(t, overrides, modules) {
  const prev = Object.fromEntries(Object.keys(overrides).map((k) => [k, process.env[k]]));
  t.after(() => {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    for (const m of modules) delete require.cache[require.resolve(m)];
  });
  Object.assign(process.env, overrides);
  for (const m of modules) delete require.cache[require.resolve(m)];
}

test("auth-client OTP retry/recovery, browser proxy routing, and site-only origin isolation", async (t) => {
  withOriginEnv(
    t,
    {
      NEXT_PUBLIC_APP_URL: "https://xmatrix.page",
      NEXT_PUBLIC_SITE_URL: "https://site.example",
      NEXT_PUBLIC_AUTH_BASE_URL: "https://auth.xmatrix.page",
    },
    ["./site-url.ts", "./auth-base-url.ts", "./auth-client.ts"],
  );
  const {
    isTransientAuthSessionError,
    loadBetterAuthSession,
    routeAccountCallsThroughApp,
    verifyBetterAuthOtpWithRetry,
  } = require("./auth-client.ts");

  for (const [attempts, email, sessionStatus, expected] of [
    [[503, 400], "alice@example.com", 200, "signed_in"],
    [[503, 400], "bob@example.com", 200, "INVALID_OTP"],
    [[503, 400], undefined, 503, "INVALID_OTP"],
    [[503, 503, 503], undefined, 200, "transient"],
    [[400], "alice@example.com", 200, "INVALID_OTP"],
  ]) {
    const queue = [...attempts];
    const restore = patchGlobals({
      fetch: async (input) => {
        const p = new URL(typeof input === "string" ? input : input.url).pathname;
        if (p.endsWith("/sign-in/email-otp")) {
          const st = queue.shift();
          return Response.json(st === 200 ? {} : { message: "Refused", code: "INVALID_OTP" }, { status: st });
        }
        return Response.json(
          email ? { user: { id: "u1", email }, session: { token: "s" } } : null,
          { status: sessionStatus, headers: email ? { "set-auth-jwt": "jwt" } : {} },
        );
      },
    });
    try {
      const pending = verifyBetterAuthOtpWithRetry(" Alice@Example.com ", "123456", [0, 0, 0]);
      if (expected === "signed_in") assert.equal(await pending, "signed_in");
      else if (expected === "transient") await assert.rejects(pending, isTransientAuthSessionError);
      else await assert.rejects(pending, (e) => e.code === "INVALID_OTP");
    } finally {
      restore();
    }
  }

  const urls = [];
  const restoreFetch = patchGlobals({
    fetch: async (input) => {
      urls.push(typeof input === "string" ? input : input.url);
      return Response.json(
        { user: { id: "u1", email: "alice@example.com" }, session: { token: "s1" } },
        { headers: { "set-auth-jwt": "jwt" } },
      );
    },
  });
  t.after(() => {
    restoreFetch();
    routeAccountCallsThroughApp(false);
  });

  for (const [origin, native, expectedUrl] of [
    ["https://xmatrix.page", false, "https://xmatrix.page/api/xmatrix/browser-auth/get-session"],
    ["https://beta.xmatrix.page", false, "https://beta.xmatrix.page/api/xmatrix/browser-auth/get-session"],
    ["https://appassets.androidplatform.net", false, "https://auth.xmatrix.page/api/auth/get-session"],
    ["http://localhost:3001", false, "https://auth.xmatrix.page/api/auth/get-session"],
    ["https://xmatrix.page", true, "/api/xmatrix/native-auth/get-session"],
    ["https://site.example", false, null],
  ]) {
    const restoreWin = patchGlobals({ window: { location: new URL(origin) } });
    routeAccountCallsThroughApp(native);
    urls.length = 0;
    try {
      const res = await loadBetterAuthSession();
      if (expectedUrl === null) {
        assert.deepEqual(res, { session: null, user: null });
        assert.deepEqual(urls, []);
      } else {
        assert.deepEqual(urls, [expectedUrl]);
      }
    } finally {
      routeAccountCallsThroughApp(false);
      restoreWin();
    }
  }
});

test("auth policies, token-rejection events, and createSessionTokenRenewer", async (t) => {
  assert.equal(classifyAuthClientFailure({ status: 401 }), "rejected");
  assert.equal(classifyAuthClientFailure({ networkFailure: true }), "transient");
  assert.equal(classifyAuthClientFailure({ status: 503, emailConfiguration: true }), "email_configuration");
  assert.equal(isTransientAuthStatus(401), false);
  assert.equal(isTransientAuthStatus(503), true);
  assert.equal(jwtExpiresAtSeconds(makeJwt({ exp: 1234 })), 1234);
  assert.equal(
    shouldRefreshAuthSessionState({ loading: false, user: { id: "u" }, session: { access_token: makeJwt({ exp: 10_000 }) } }, 1_000),
    false,
  );
  assert.equal(
    shouldRefreshAuthSessionState({ loading: false, user: { id: "u" }, session: { access_token: "opaque", expires_at: 1_200 } }, 1_000),
    true,
  );
  assert.equal(isTransientNetworkSessionError(new TypeError("Failed to fetch")), true);
  assert.equal(shouldApplySessionRead({ currentSession: { access_token: "live" }, nextSession: null }), false);

  const events = [];
  const win = new EventTarget();
  win.addEventListener("xmatrix:auth-token-rejected", () => events.push("renew"));
  let status = 401;
  const restore = patchGlobals({ window: win, fetch: async () => new Response("{}", { status }) });
  t.after(restore);
  await xmatrixRawResponse("/api/x", { headers: { Authorization: "Bearer stale" } });
  await xmatrixRawResponse("/api/session");
  await assert.rejects(xmatrixApiRequest({ url: "/api/x", token: "stale" }));
  status = 403;
  await xmatrixRawResponse("/api/x", { headers: { Authorization: "Bearer fine" } });
  assert.deepEqual(events, ["renew", "renew"]);
  restore();

  const expU1 = makeJwt({ sub: "u1", exp: 9_900 });
  const freshU1 = makeJwt({ sub: "u1", exp: 13_600 }, "s1");
  const freshU1Alt = makeJwt({ sub: "u1", exp: 13_600 }, "s2");
  assert.equal(sameSubjectReplacementJwt(expU1, freshU1, { nowSeconds: 10_000 }), freshU1);
  assert.equal(sameSubjectReplacementJwt(expU1, makeJwt({ sub: "u2", exp: 13_600 }), { nowSeconds: 10_000 }), null);
  assert.equal(sameSubjectReplacementJwt(freshU1, freshU1Alt, { requireStrictlyLaterExp: false, nowSeconds: 10_000 }), freshU1Alt);

  let clockMs = 10_000_000;
  const nowSec = Math.floor(clockMs / 1000);
  const expired = makeJwt({ sub: "u1", exp: nowSec - 60 });
  const f1 = makeJwt({ sub: "u1", exp: nowSec + 3600 });
  const f2 = makeJwt({ sub: "u1", exp: nowSec + 7200 });
  let cur = expired;
  const calls = [];
  let loader = async ({ forceRefresh }) => {
    calls.push(forceRefresh);
    if (!forceRefresh) return expired;
    cur = f1;
    return f1;
  };
  const renew = createSessionTokenRenewer({
    getCurrentToken: () => cur,
    loadSession: (o) => loader(o),
    isTransientError: (e) => e instanceof Error && e.message === "transient",
    now: () => clockMs,
    forceRefreshCooldownMs: 10_000,
  });
  assert.deepEqual(await Promise.all([renew(expired, { forceRefresh: false }), renew(expired, { forceRefresh: false })]), [f1, f1]);
  assert.deepEqual(calls, [false, true]);
  clockMs += 15_000;
  calls.length = 0;
  loader = async ({ forceRefresh }) => {
    calls.push(forceRefresh);
    throw new Error("transient");
  };
  assert.deepEqual(await Promise.all([renew(f1, { forceRefresh: true }), renew(f1, { forceRefresh: true })]), [null, null]);
  assert.deepEqual(calls, [true]);
  clockMs += 200;
  loader = async () => {
    cur = f2;
    return f2;
  };
  assert.equal(await renew(f1, { forceRefresh: true }), f2);
});

test("native-account-proxy, hub-proxy auth/failure classification, and Worker proxy edge cases", async (t) => {
  assert.equal(nativeAccountCall(["get-session"], "GET")?.path, "get-session");
  assert.equal(nativeAccountCall(["token"], "GET"), null);

  const worker = createNativeWebWorker();
  const APP = "https://app.native.test";
  const TOK = "fixture-long-lived-session";
  const acct = async (p, upstream, { method = "GET", origin = APP } = {}) => {
    const restore = patchGlobals({
      fetch: async (target, init) => {
        assert.equal(new URL(target).pathname, `/api/auth/${p}`);
        assert.equal(init.headers.authorization, `Bearer ${TOK}`);
        return upstream;
      },
    });
    try {
      const headers = new Headers({ cookie: `${NATIVE_REFRESH_COOKIE}=${TOK}`, origin });
      return await worker.fetch(new Request(`${APP}/api/xmatrix/native-auth/${p}`, { method, headers }));
    } finally {
      restore();
    }
  };

  const gs = await acct(
    "get-session",
    Response.json({ session: { id: "s1", token: TOK }, user: { id: "u1" } }, { headers: { "set-auth-token": TOK } }),
  );
  assert.equal((await gs.json()).session.token, undefined);
  assert.equal(gs.headers.get("set-auth-token"), null);

  const totp = await acct(
    "two-factor/verify-totp",
    Response.json(
      { token: TOK, user: { id: "u1" } },
      { headers: { "set-auth-token": encodeURIComponent("rep.sig"), "set-cookie": "better-auth.session_token=x" } },
    ),
    { method: "POST" },
  );
  assert.match(totp.headers.getSetCookie().join("; "), new RegExp(`${NATIVE_REFRESH_COOKIE}=rep`, "u"));

  const expiredJwt = makeJwt({ sub: "u1", exp: Math.floor(Date.now() / 1000) - 60 });
  const restoreRef = patchGlobals({
    fetch: async () =>
      Response.json({
        token: "fresh",
        refreshToken: TOK,
        user: { id: "u1" },
        authProvider: "better-auth",
        hubUrl: "https://h",
        relayUrl: "wss://h",
      }),
  });
  try {
    const res = await worker.fetch(
      new Request(`${APP}/api/xmatrix/native-session`, {
        headers: { cookie: `${NATIVE_ACCESS_COOKIE}=${expiredJwt}; ${NATIVE_REFRESH_COOKIE}=${TOK}` },
      }),
    );
    assert.equal((await res.json()).session.token, "fresh");
  } finally {
    restoreRef();
  }

  t.mock.method(console, "warn", () => {});
  const restore503 = patchGlobals({ fetch: async () => new Response("down", { status: 503 }) });
  try {
    const r503 = await worker.fetch(
      new Request(`${APP}/api/xmatrix/native-session`, { headers: { cookie: `${NATIVE_REFRESH_COOKIE}=${TOK}` } }),
    );
    assert.equal(r503.status, 503);
    assert.deepEqual(r503.headers.getSetCookie(), []);
  } finally {
    restore503();
  }

  const exp = `Bearer ${makeJwt({ sub: "user:1", exp: 1_100 })}`;
  const ren = `Bearer ${makeJwt({ sub: "user:1", exp: 10_000 })}`;
  const other = `Bearer ${makeJwt({ sub: "user:2", exp: 10_000 })}`;
  assert.equal(resolveProxyAuthorization({ requestAuthorization: exp, cookieAuthorization: ren, nowSeconds: 1_000 }), ren);
  assert.equal(resolveProxyAuthorization({ requestAuthorization: exp, cookieAuthorization: other, nowSeconds: 1_000 }), exp);
  assert.equal(requestAuthorizationNeedsRefresh(`Bearer ${makeJwt({ sub: "u", exp: 1_200 })}`, 1_000), true);
  assert.equal(classifyProxyFailure({ cause: Object.assign(new Error("a"), { name: "AbortError" }), timedOut: true }).reason, "hub_timeout");
  assert.equal(classifyProxyFailure({ cause: new ProxySessionRefreshError(new Error("x")), timedOut: true }).reason, "session_refresh_failed");

  const input = { route: "/api/auth/me", method: "GET", skipAuthorization: true };
  assert.equal((await proxyXMatrixRequest(input, { fetch: async () => { throw new TypeError("fetch failed"); } })).status, 503);
  const ctrl = new AbortController();
  let cancelled = false;
  const aborted = await proxyXMatrixRequest({ ...input, signal: ctrl.signal }, {
    fetch: async (_u, init) => {
      ctrl.abort();
      assert.equal(init.signal.aborted, true);
      return new Response(new ReadableStream({ cancel() { cancelled = true; } }));
    },
  });
  assert.equal(aborted.status, 499);
  assert.equal(cancelled, true);
});

test("routing, checkout, login helpers, signup attribution, split/cutover origins, and extension-embed", async (t) => {
  assert.equal(isAppShellPath("/app/space-1/channels/general--abc"), true);
  assert.equal(isAppShellPath("/app/space-1/direct"), false);
  assert.equal(billingCheckoutReturn(new URLSearchParams("checkout=success&checkout_session_id=cs_live_1")).spaceSessionId, "cs_live_1");
  assert.equal(billingCheckoutReturn(new URLSearchParams("ai_checkout=success&checkout=success&checkout_session_id=cs_live_1")).spaceNotice, null);
  assert.equal(normalizeNativeLoginClient("ios", "android"), "android");
  assert.equal(deviceClientLabel("android"), "Android app");
  assert.equal(nativeAppLabel("android"), "Android app");
  assert.equal(deviceProductName("android"), "xMatrix Android");
  assert.equal(nativeLoginReturnUrl("android"), "xmatrix://login");
  assert.match(sessionNotReadyMessage("empty_user", 4), /gap=empty_user attempts=4$/u);

  const store = createMemoryStorage();
  const restoreStore = patchGlobals({ window: { localStorage: store } });
  try {
    for (const email of ["a@t.e", "b@t.e", "c@t.e", "d@t.e"]) recordLoginEmail(email, email, true);
    forgetLoginEmail("b@t.e");
    assert.deepEqual(readLoginEmails(), ["d@t.e", "c@t.e"]);
  } finally {
    restoreStore();
  }

  const paidX = { host: "t.co", ref: "x", utmSource: "x", utmMedium: "s", utmCampaign: "c", utmContent: "v", paidClick: "x" };
  assert.equal(shouldCarrySignupSourceToLink(new URL("https://xmatrix.page/"), new URL("https://xmatrix.page/download"), paidX), true);
  assert.equal(shouldCarrySignupSourceToLink(new URL("https://xmatrix.page/"), new URL("https://github.com/x"), paidX), false);

  withOriginEnv(
    t,
    {
      NEXT_PUBLIC_APP_URL: "https://beta.xmatrix.sh",
      NEXT_PUBLIC_SITE_URL: "https://beta.xmatrix.page",
      NEXT_PUBLIC_SHARE_SITE_URL: "https://xmatrix.page",
      NEXT_PUBLIC_LEGACY_ORIGINS: "https://xmatrix.sh",
    },
    ["./site-url.ts", "./app-address.ts", "./pages/public-page.ts", "../components/landing/footer.tsx"],
  );
  const { appAddressOrigin, siteAddressOrigin } = require("./app-address.ts");
  const { nonPublicReaderAppRedirect, publicReaderMetadata } = require("./pages/public-page.ts");
  const { isLegacyHost, isSiteOnlyOrigin } = require("./site-url.ts");
  const { Footer } = require("../components/landing/footer.tsx");
  const restoreOrigin = patchGlobals({ window: { location: { origin: "https://beta.xmatrix.sh", search: "" } } });
  try {
    assert.equal(appAddressOrigin(), "https://beta.xmatrix.sh");
    assert.equal(siteAddressOrigin(), "https://xmatrix.page");
  } finally {
    restoreOrigin();
  }
  assert.equal(isSiteOnlyOrigin("https://xmatrix.sh"), true);
  assert.equal(isLegacyHost("xmatrix.sh, proxy.internal"), true);
  assert.equal(nonPublicReaderAppRedirect("xmatrix.sh", "/p/s-1/p-draft"), "https://beta.xmatrix.sh/p/s-1/p-draft");
  assert.equal(
    publicReaderMetadata("/p/s-1/p-1", { page: { title: "R", spaceName: "L", body: "x" } }, () => "x", "S").alternates?.canonical,
    "/p/s-1/p-1",
  );
  assert.match(renderToStaticMarkup(createElement(Footer, { locale: "zh" })), /href="https:\/\/xmatrix\.page\/models\/zh\/"/u);

  // extension-embed
  const EXT = "chrome-extension://kaickfjmldmlelnfijaahialjpnebnak";
  const win = frameWindow(EXT);
  const restoreEmbed = patchGlobals({ window: win });
  t.after(restoreEmbed);
  const send = (data, origin = EXT, source = win.parent) =>
    win.dispatch({ source, origin, data: { protocol: "xmatrix-embed/1", ...data } });

  assert.equal(embed.extensionEmbedParent(), EXT);
  embed.announceEmbedReady();
  const sessP = embed.requestEmbedSession(EXT, { timeoutMs: 1_000, renew: true });
  const reqId = win.parent.posted.at(-1).message.id;
  send({ type: "session", id: reqId, token: "forged" }, "https://evil.example");
  send({ type: "session", id: reqId, token: "real", user: { id: "u1", email: "a@e.com" } });
  assert.deepEqual(await sessP, { token: "real", user: { id: "u1", email: "a@e.com" } });

  const opened = [];
  const stopOpen = embed.subscribeEmbedOpen((p) => opened.push(p) > 0);
  send({ type: "open", path: "/app/s1/channels/c2#doc:n:1" });
  send({ type: "open", path: "/app/a/settings/b" });
  assert.deepEqual(opened, ["/app/s1/channels/c2#doc:n:1"]);
  stopOpen();

  const stopPage = embed.subscribeEmbedPage(() => undefined);
  send({ type: "page", title: "文".repeat(298) + "📷 extra", href: "https://a.example/one" });
  assert.equal(embed.embedBrowserPage().title, "文".repeat(298) + "…");
  assert.equal(browserPageOf(browserPageMetadata(embed.embedBrowserPage())).href, "https://a.example/one");
  embed.leaveOutEmbedBrowserPage();
  assert.equal(embed.embedBrowserPage(), null);
  embed.restoreEmbedBrowserPage();
  stopPage();

  const approvals = [];
  const stopApp = embed.subscribeEmbedBrowserReadApprovals((a) => approvals.push(a));
  embed.forwardEmbedBrowserRead({ requestId: "req-12345678", channelId: "c1", target: "conversation", agentName: "claude" });
  send({ type: "browser-read-approve", requestId: "r1", agentName: "claude", title: "Inbox", href: "https://mail.example" });
  send({ type: "browser-read-approve", requestId: "r2", agentName: "claude", title: "Bad", href: "chrome://settings" });
  assert.equal(approvals.length, 1);
  embed.answerEmbedBrowserReadApproval("r1", true);
  stopApp();

  const staged = [];
  const stopQ = embed.subscribeEmbedStageQuote({ onStage: (q) => staged.push(q), onUnstage: () => {}, onHostSelectionCleared: () => {} });
  send({ type: "stage-quote", id: 1, text: "  Quote  ", label: "Doc", href: "https://a.example/p", html: "<b>Q</b>" });
  assert.equal(staged[0].text, "Quote");
  embed.announceEmbedQuoteState("staged");
  embed.announceEmbedMinimize();
  stopQ();

  let reply = { ok: true, value: { status: "found", buckets: ["pubsite_prod_rev_01234567890123456789", "bad"] } };
  const extWin = {
    location: { origin: "https://xmatrix.sh", ancestorOrigins: [] },
    setTimeout,
    clearTimeout,
    chrome: { runtime: { sendMessage: (_id, _m, cb) => cb(reply) } },
  };
  extWin.parent = extWin;
  globalThis.window = extWin;
  assert.equal(embed.showEmbedWebPage("https://x.com/d/status/1"), true);
  assert.deepEqual(await embed.deliverExtensionSignInCode({ code: "abc", state: "state-0123456789ab" }), { ok: true });
  assert.deepEqual(await embed.requestPlayConsoleBucket({ timeoutMs: 500 }), {
    status: "found",
    buckets: ["pubsite_prod_rev_01234567890123456789"],
  });
});

function createFakeBroadcastChannelClass() {
  const peers = new Map();
  return class FakeBroadcastChannel {
    constructor(name) {
      this.name = name;
      this.closed = false;
      this.onmessage = null;
      if (!peers.has(name)) peers.set(name, new Set());
      peers.get(name).add(this);
    }
    postMessage(data) {
      if (this.closed) return;
      const group = peers.get(this.name);
      if (!group) return;
      for (const peer of group) {
        if (peer === this || peer.closed) continue;
        queueMicrotask(() => {
          if (!peer.closed && typeof peer.onmessage === "function") peer.onmessage({ data });
        });
      }
    }
    close() {
      this.closed = true;
      peers.get(this.name)?.delete(this);
    }
  };
}

test("signup-source BroadcastChannel relay, post-download sign-in prompt, and loopback handoff route", async (t) => {
  const FakeBC = createFakeBroadcastChannelClass();
  const expected = {
    host: "t.co",
    ref: "x",
    utmSource: "x",
    utmMedium: "paid_social",
    utmCampaign: "attention_30s",
    utmContent: "hq_video",
    paidClick: "x",
  };
  const landingPeer = new FakeBC(SIGNUP_SOURCE_BROADCAST_CHANNEL);
  landingPeer.onmessage = (event) => {
    if (event.data?.type === "request") landingPeer.postMessage({ type: "source", source: expected });
  };
  const posted = [];
  const restoreRelay = patchGlobals({
    BroadcastChannel: FakeBC,
    window: { location: new URL("https://xmatrix.page/login") },
    document: { referrer: "", addEventListener() {} },
    fetch: async (input, init) => {
      const url = typeof input === "string" ? input : input.url;
      const body = JSON.parse(String(init?.body ?? "null"));
      posted.push({ url, body });
      if (url === "/api/client-compatibility") {
        return Response.json(evaluateClientCompatibility({
          component: "app",
          version: body?.version ?? "99.0.0",
          protocolVersion: CLIENT_COMPATIBILITY_POLICY.protocolVersion,
        }));
      }
      return Response.json({ recorded: true }, { status: 200 });
    },
  });
  t.after(() => {
    landingPeer.close();
    __resetSignupSourceForTests();
    __resetSignupSourceSendForTests();
    restoreRelay();
  });
  __resetSignupSourceForTests();
  __resetSignupSourceSendForTests();

  assert.deepEqual(await waitForOpenTabSignupSource(100), expected);
  assert.deepEqual(currentSignupSource(), expected);

  // Explicit tab source is never overwritten by an invalid or relayed payload.
  __resetSignupSourceForTests();
  globalThis.window = { location: new URL("https://xmatrix.page/?ref=hn&utm_campaign=launch") };
  globalThis.document = { referrer: "https://news.ycombinator.com/item?id=1", addEventListener() {} };
  carrySignupSourceAcrossOwnLinks();
  const kept = await waitForOpenTabSignupSource(30);
  assert.equal(kept?.host, "news.ycombinator.com");
  assert.equal(kept?.ref, "hn");

  // sendSignupSource admits client compatibility first, then adopts open landing tab's explicit source before posting.
  __resetSignupSourceForTests();
  __resetSignupSourceSendForTests();
  globalThis.window = { location: new URL("https://xmatrix.page/app") };
  globalThis.document = { referrer: "", addEventListener() {} };
  sendSignupSource("token-123", { newAccount: true });
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.deepEqual(posted.map((entry) => entry.url), [
    "/api/client-compatibility",
    "/api/xmatrix/me/signup-source",
  ]);
  assert.deepEqual(posted[1].body, expected);

  // A failed signup-source POST (e.g. 426/503) must not lock out retries; once 200 lands, further calls no-op.
  __resetSignupSourceSendForTests();
  let signupAttempts = 0;
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input.url;
    if (url === "/api/xmatrix/me/signup-source") {
      signupAttempts += 1;
      return Response.json(
        signupAttempts === 1 ? { error: "upgrade required" } : { recorded: true },
        { status: signupAttempts === 1 ? 426 : 200 },
      );
    }
    return prevFetch(input, init);
  };
  sendSignupSource("token-123", { newAccount: true });
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(signupAttempts, 1);
  sendSignupSource("token-123", { newAccount: true });
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(signupAttempts, 2);
  sendSignupSource("token-123", { newAccount: true });
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(signupAttempts, 2);
  globalThis.fetch = prevFetch;

  // Post-download prompt copy, installer detection, and signup-source link handoff.
  assert.equal(isDesktopInstallerHref("/api/desktop/releases/stable/latest-arm64.dmg"), true);
  assert.equal(isDesktopInstallerHref("/api/desktop/releases/stable/latest-x64.exe"), true);
  assert.equal(isDesktopInstallerHref("https://apps.apple.com/app/id1"), false);
  assert.equal(isDesktopInstallerHref("/download"), false);
  assert.equal(sitePagesCopy.zh.download.signInToConnectComputer, "登录 xMatrix，以准备好连接电脑");
  assert.equal(sitePagesCopy.zh.download.signInToXMatrix, "登录 xMatrix");

  __resetSignupSourceForTests();
  globalThis.window = { location: new URL("https://xmatrix.page/zh?ref=x&utm_campaign=attention_30s&twclid=click1") };
  globalThis.document = { referrer: "https://t.co/abc", addEventListener() {} };
  const promptHtml = renderToStaticMarkup(createElement(PostDownloadSignInLink, {
    prompt: sitePagesCopy.zh.download.signInToConnectComputer,
    buttonLabel: sitePagesCopy.zh.download.signInToXMatrix,
  }));
  assert.match(promptHtml, /登录 xMatrix，以准备好连接电脑/u);
  assert.match(promptHtml, /登录 xMatrix<\/span>/u);
  assert.match(promptHtml, /href="(?:https:\/\/xmatrix\.page)?\/login\?[^"]*ref=x[^"]*utm_campaign=attention_30s[^"]*xm_paid=x"/u);

  const hidden = renderToStaticMarkup(createElement(DownloadRecommendation, { locale: "zh", downloadStarted: false }));
  assert.doesNotMatch(hidden, /data-testid="post-download-sign-in"/u);
  const visible = renderToStaticMarkup(createElement(DownloadRecommendation, { locale: "zh", downloadStarted: true }));
  assert.match(visible, /data-testid="post-download-sign-in"/u);
  assert.match(visible, /登录 xMatrix，以准备好连接电脑/u);

  // Release channel menu beside the primary download button must keep CJK and multi-word labels on one line.
  for (const locale of ["zh", "zh-tw", "ja", "ko", "es"]) {
    const html = renderToStaticMarkup(createElement(DesktopDownload, { locale }));
    assert.match(html, /sm:left-full[^"]*sm:whitespace-nowrap/u, `${locale} channelSwitch wrapper prevents min-content shrink wrap`);
    assert.match(html, /aria-haspopup="menu"[^>]*class="[^"]*whitespace-nowrap[^"]*"/u, `${locale} channel trigger stays single-line`);
  }

  // Loopback handoff route validation and response contract.
  const validCallback = "http://127.0.0.1:53682/callback?code=abc123&state=xyz&new_account=1";
  assert.equal(parseLoopbackAppCallback(validCallback), validCallback);
  for (const bad of [
    "",
    "https://evil.example/callback?code=1",
    "http://localhost:53682/callback?code=1",
    "https://127.0.0.1:53682/callback?code=1",
    "http://127.0.0.1:53682/other?code=1",
    "http://user:pass@127.0.0.1:53682/callback?code=1",
    "http://127.0.0.1/callback?code=1",
  ]) {
    assert.equal(parseLoopbackAppCallback(bad), null, `should reject ${bad}`);
  }
  const okUrl = new URL(`https://xmatrix.page/api/xmatrix/app-sign-in-handoff?next=${encodeURIComponent(validCallback)}`);
  const okRes = await handleWorkerApiRequest(new Request(okUrl, { method: "GET" }), okUrl);
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get("cache-control"), "no-store");
  assert.equal(okRes.headers.get("x-robots-tag"), "noindex, nofollow");
  const body = await okRes.text();
  assert.match(body, /BroadcastChannel\("xmatrix:signup-source"\)/u);
  assert.match(body, /\/api\/xmatrix\/browser-auth\/get-session/u);
  assert.match(body, /\/api\/client-compatibility/u);
  assert.match(body, /\/api\/xmatrix\/me\/signup-source/u);
  assert.equal((await handleWorkerApiRequest(new Request(new URL("https://xmatrix.page/api/xmatrix/app-sign-in-handoff?next=https%3A%2F%2Fevil.example%2Fcallback")), new URL("https://xmatrix.page/api/xmatrix/app-sign-in-handoff?next=https%3A%2F%2Fevil.example%2Fcallback"))).status, 400);
  assert.equal((await handleWorkerApiRequest(new Request(okUrl, { method: "POST" }), okUrl)).status, 405);
});
