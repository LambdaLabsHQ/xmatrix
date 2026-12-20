const assert = require("node:assert/strict");
const test = require("node:test");
const { installTypeScriptRequire } = require("../../components/dashboard/typescript-require.cjs");

installTypeScriptRequire();

const { evaluateClientCompatibility } = require("@xmatrix/protocol");
const { admitAppCompatibility } = require("../app-client-compatibility.ts");
const { xmatrixHubRead } = require("./hub-read.ts");

function freshWindow(origin = "https://xmatrix.page") {
  globalThis.window = { location: { origin }, dispatchEvent: () => true };
}

const HUB = "https://xmatrix-hub.xmatrix.sh";
const read = (signal) => xmatrixHubRead({ hubPath: "/api/spaces/s1/pages", webUrl: "/api/xmatrix/spaces/s1/pages",
  token: "token-1", signal });

/** Answers each request with what `answer` gives for its URL, recording every request. */
function serve(t, answer) {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const requests = [];
  globalThis.fetch = async (url, init = {}) => {
    requests.push({ url: String(url), headers: new Headers(init.headers), cache: init.cache, credentials: init.credentials });
    return answer(String(url), init);
  };
  return requests;
}

test.before(() => {
  freshWindow();
});

test("before the app is admitted, a read goes through the Web", async (t) => {
  freshWindow();
  const requests = serve(t, () => Response.json({ pages: [] }));
  assert.deepEqual(await read(), { pages: [] });
  assert.deepEqual(requests.map((request) => request.url), ["/api/xmatrix/spaces/s1/pages"]);
});

async function admitStandardApp(t) {
  freshWindow();
  const identity = { component: "app", version: "5.0.2", protocolVersion: 2, platform: "web" };
  serve(t, () => Response.json(evaluateClientCompatibility(identity)));
  await admitAppCompatibility(identity);
  return identity;
}

test("the admitted app uses zero-preflight same-origin /_hub edge passthrough, falling back cleanly to direct Hub and Web", async (t) => {
  const identity = await admitStandardApp(t);

  // 1. Primary path on app origin: same-origin /_hub/api/* (0 CORS OPTIONS preflights, credentials: "omit").
  let edge = () => Response.json({ pages: ["from the Edge Hub proxy"] }, {
    headers: { "x-xmatrix-edge-hub-proxy": "1" },
  });
  let hub = () => Response.json({ pages: ["from the Hub"] });
  const toEdge = (url) => url.startsWith("/_hub/");
  const toHub = (url) => new URL(url, "https://xmatrix.page").origin === HUB;
  const requests = serve(t, (url, init) =>
    toEdge(url) ? edge(url, init) : toHub(url) ? hub(url, init) : Response.json({ pages: ["from the Web"] })
  );
  assert.deepEqual(await read(), { pages: ["from the Edge Hub proxy"] });
  assert.equal(requests[0].url, "/_hub/api/spaces/s1/pages");
  assert.equal(requests[0].headers.get("authorization"), "Bearer token-1");
  assert.equal(requests[0].headers.get("x-xmatrix-client-version"), "5.0.2");
  assert.equal(requests[0].credentials, "omit");
  assert.equal(requests[0].cache, "default");

  // 2. 401/426 from Edge Hub proxy skips direct Hub and falls straight to Web proxy for renewal.
  for (const status of [401, 426]) {
    edge = () => new Response("{}", { status, headers: { "x-xmatrix-edge-hub-proxy": "1" } });
    requests.length = 0;
    assert.deepEqual(await read(), { pages: ["from the Web"] });
    assert.deepEqual(requests.map((request) => request.url), ["/_hub/api/spaces/s1/pages", "/api/xmatrix/spaces/s1/pages"]);
  }

  // 3. Hub's own 404 through Edge Hub proxy is authoritative and is not retried.
  edge = () => Response.json({ error: "Page not found", code: "page_not_found" }, {
    status: 404,
    headers: { "x-xmatrix-edge-hub-proxy": "1" },
  });
  requests.length = 0;
  await assert.rejects(read(), (error) => error.status === 404 && error.code === "page_not_found");
  assert.equal(requests.length, 1);

  // 4. /api/me/diagnostics stays on direct Hub origin so Hub sees the client's direct edge connection.
  requests.length = 0;
  hub = () => Response.json({ regime: "direct" });
  assert.deepEqual(
    await xmatrixHubRead({ hubPath: "/api/me/diagnostics?build=1", webUrl: "/api/xmatrix/me/diagnostics?build=1", token: "token-1" }),
    { regime: "direct" },
  );
  assert.deepEqual(requests.map((request) => request.url), [`${HUB}/api/me/diagnostics?build=1`]);

  // 5. When /_hub is not mounted (e.g. local next dev -> 404 without marker), remember fallback to direct Hub.
  edge = () => new Response("Not Found", { status: 404 });
  hub = () => Response.json({ pages: ["from the Hub"] });
  requests.length = 0;
  assert.deepEqual(await read(), { pages: ["from the Hub"] });
  assert.deepEqual(requests.map((request) => request.url), ["/_hub/api/spaces/s1/pages", `${HUB}/api/spaces/s1/pages`]);

  // Subsequent reads go straight to direct Hub without repeating the 404 probe.
  requests.length = 0;
  assert.deepEqual(await read(), { pages: ["from the Hub"] });
  assert.deepEqual(requests.map((request) => request.url), [`${HUB}/api/spaces/s1/pages`]);

  // 6. Direct Hub refusal/network errors still fall back cleanly to the Web.
  for (const refuse of [() => new Response("{}", { status: 401 }), () => new Response("{}", { status: 426 }),
    () => { throw new TypeError("Failed to fetch"); }]) {
    hub = refuse;
    requests.length = 0;
    assert.deepEqual(await read(), { pages: ["from the Web"] });
    assert.deepEqual(requests.map((request) => request.url), [`${HUB}/api/spaces/s1/pages`, "/api/xmatrix/spaces/s1/pages"]);
  }

  // 7. A read its caller ended is not asked again of the Web.
  const controller = new AbortController();
  hub = () => { controller.abort(); throw new DOMException("aborted", "AbortError"); };
  requests.length = 0;
  await assert.rejects(read(controller.signal), (error) => error.name === "AbortError");
  assert.equal(requests.length, 1);

  // 8. An app shell at another origin reads through the Web.
  freshWindow("https://appassets.example");
  t.after(() => { freshWindow(); });
  hub = () => Response.json({ pages: ["from the Hub"] });
  requests.length = 0;
  assert.deepEqual(await read(), { pages: ["from the Web"] });
  assert.deepEqual(requests.map((request) => request.url), ["/api/xmatrix/spaces/s1/pages"]);

  // 9. A different page needs its own admission before sending a ticket.
  freshWindow();
  requests.length = 0;
  await read();
  assert.deepEqual(requests.map((request) => request.url), ["/api/xmatrix/spaces/s1/pages"]);
  serve(t, () => Response.json(evaluateClientCompatibility(identity)));
  await admitAppCompatibility(identity);
  edge = () => Response.json({ protocol: "ticket" }, { headers: { "x-xmatrix-edge-hub-proxy": "1" } });
  const posted = [];
  serve(t, async (url, init) => {
    posted.push({ url, method: init.method, body: init.body, type: new Headers(init.headers).get("content-type") });
    return toEdge(url) ? edge(url, init) : toHub(url) ? hub(url, init) : Response.json({ protocol: "web" });
  });
  assert.deepEqual(await xmatrixHubRead({ hubPath: "/api/spaces/s1/pages/p1/live", webUrl: "/api/xmatrix/spaces/s1/pages/p1/live",
    token: "token-1", method: "POST", body: { document: "prosemirror" } }), { protocol: "ticket" });
  assert.deepEqual(posted, [{ url: "/_hub/api/spaces/s1/pages/p1/live", method: "POST",
    body: JSON.stringify({ document: "prosemirror" }), type: "application/json" }]);
  edge = () => new Response("{}", { status: 401, headers: { "x-xmatrix-edge-hub-proxy": "1" } });
  posted.length = 0;
  assert.deepEqual(await xmatrixHubRead({ hubPath: "/api/spaces/s1/pages/p1/live", webUrl: "/api/xmatrix/spaces/s1/pages/p1/live",
    token: "token-1", method: "POST", body: { document: "prosemirror" } }), { protocol: "web" });
  assert.deepEqual(posted.map((request) => [request.url, request.method, request.type]), [
    ["/_hub/api/spaces/s1/pages/p1/live", "POST", "application/json"],
    ["/api/xmatrix/spaces/s1/pages/p1/live", "POST", "application/json"]]);
});

test("ordinary JSON, raw and Query reads take the same admitted path without moving writes or session work", async (t) => {
  const identity = await admitStandardApp(t);
  const { xmatrixApiRequest, xmatrixRawResponse, xmatrixQueryRawResponse } = require("./api-client.ts");
  const token = "token-1";
  const headers = { Authorization: "Bearer token-1" };
  const requests = serve(t, () => Response.json({}, { headers: { "x-xmatrix-edge-hub-proxy": "1" } }));
  await xmatrixApiRequest({ url: "/api/xmatrix/channels/c1/settings-cards/m1?sequence=4", token });
  await xmatrixRawResponse("/api/xmatrix/messages/search?query=hi%20there&spaceId=s", { headers });
  await xmatrixQueryRawResponse("/api/xmatrix/machines/m1/resource-history?range=hour", { headers });
  await xmatrixApiRequest({ url: "/api/xmatrix/me", token });
  await xmatrixApiRequest({ url: "/api/xmatrix/agent-environments/query", method: "POST", token, body: {} });
  assert.deepEqual(requests.map((r) => r.url), [
    "/_hub/api/channels/c1/settings-cards/m1?sequence=4",
    "/_hub/api/messages/search?query=hi%20there&spaceId=s",
    "/_hub/api/machines/m1/resource-history?range=hour",
    "/_hub/api/auth/me",
    "/_hub/api/agent-environments/query",
  ]);
  for (const request of requests) {
    assert.equal(request.credentials, "omit");
    assert.equal(request.headers.get("authorization"), headers.Authorization);
    assert.equal(request.headers.get("x-xmatrix-client-version"), identity.version);
  }

  requests.length = 0;
  await xmatrixApiRequest({ url: "/api/xmatrix/channels/c1/settings-cards/m1", method: "PUT", token, body: {} });
  await xmatrixRawResponse("/api/xmatrix/agent-environments/commands", { method: "POST", headers });
  await xmatrixApiRequest({ url: "/api/secret-requests/fulfill", method: "POST", token, body: {} });
  await xmatrixRawResponse("/api/xmatrix/native-session", { headers });
  await xmatrixRawResponse("/api/xmatrix/spaces");
  await xmatrixRawResponse("https://example.org/api/xmatrix/spaces", { headers });
  await xmatrixRawResponse("/api/xmatrix/spaces/s1/pages/p1/unknown", { headers });
  assert.deepEqual(requests.map((r) => r.url), [
    "/api/xmatrix/channels/c1/settings-cards/m1", "/api/xmatrix/agent-environments/commands", "/api/secret-requests/fulfill",
    "/api/xmatrix/native-session", "/api/xmatrix/spaces", "https://example.org/api/xmatrix/spaces",
    "/api/xmatrix/spaces/s1/pages/p1/unknown",
  ]);
});

test("each edge command is sent once if its response is lost, including ordinary message appends", async (t) => {
  await admitStandardApp(t);
  const { xmatrixRawResponse } = require("./api-client.ts");
  const { HUB_TRANSPORT_ROUTES } = require("@xmatrix/protocol/hub-transport");
  const requests = serve(t, () => { throw new TypeError("connection lost"); });
  for (const [method, transport, pattern] of HUB_TRANSPORT_ROUTES) {
    if (transport !== "command") continue;
    const path = pattern.replace(/:\w+/gu, "id");
    requests.length = 0;
    await assert.rejects(xmatrixRawResponse(`/api/xmatrix/${path}`, {
      method, body: "{}", headers: { authorization: "Bearer token", "content-type": "application/json" },
    }), { code: "network_error" });
    assert.deepEqual(requests.map((r) => r.url), [`/_hub/api/${path}`]);
  }
});

test("a stale bearer can renew via cookies without an extra failed edge hop or a fallback loop", async (t) => {
  await admitStandardApp(t);
  const { xmatrixApiRequest } = require("./api-client.ts");
  const events = [];
  window.dispatchEvent = (e) => events.push(e.type);
  const requests = serve(t, (url) => url.startsWith("/_hub/")
    ? new Response(null, { status: 401, headers: { "x-xmatrix-edge-hub-proxy": "1" } })
    : Response.json({ ok: true }));
  const url = "/api/xmatrix/channels/page?spaceId=s";
  const expired = `a.${Buffer.from(JSON.stringify({ exp: 1 })).toString("base64url")}.c`;
  assert.deepEqual(await xmatrixApiRequest({ url, token: expired }), { ok: true });
  assert.deepEqual(await xmatrixApiRequest({ url, token: "opaque" }), { ok: true });
  assert.deepEqual(requests.map((r) => r.url), [url, "/_hub/api/channels/page?spaceId=s", url]);
  assert.deepEqual(events, ["xmatrix:auth-token-rejected", "xmatrix:auth-token-rejected"]);
});

function jwtToken(claims) {
  return `hdr.${Buffer.from(JSON.stringify(claims), "utf8").toString("base64url")}.sig`;
}

test("stale JWT closures upgrade in 0 ms and concurrent expired requests share one renewal without using the fallback proxy", async (t) => {
  await admitStandardApp(t);
  const { registerLiveSessionTokenBridge } = require("../auth-events.ts");
  const { xmatrixApiRequest } = require("./api-client.ts");

  const nowSec = Math.floor(Date.now() / 1000);
  const expiredU1 = jwtToken({ sub: "u1", exp: nowSec - 120 });
  const freshU1 = jwtToken({ sub: "u1", exp: nowSec + 3600 });
  const freshU1Rotated = jwtToken({ sub: "u1", exp: nowSec + 7200 });
  const expiredU2 = jwtToken({ sub: "u2", exp: nowSec - 120 });
  const url = "/api/xmatrix/channels/page?spaceId=s&view=intake";

  let liveToken = freshU1;
  const renewCalls = [];
  let renewImpl = async (rejected, opts) => {
    renewCalls.push({ rejected, ...opts });
    return null;
  };
  const unregister = registerLiveSessionTokenBridge({
    getToken: () => liveToken,
    renewToken: (rejected, opts) => renewImpl(rejected, opts),
  });
  t.after(unregister);

  const requests = serve(t, (reqUrl, init) => {
    const auth = new Headers(init.headers).get("authorization");
    if (reqUrl.startsWith("/_hub/") && auth === `Bearer ${freshU1}`) {
      return Response.json({ ok: "edge-fresh1" }, { headers: { "x-xmatrix-edge-hub-proxy": "1" } });
    }
    if (reqUrl.startsWith("/_hub/") && auth === `Bearer ${freshU1Rotated}`) {
      return Response.json({ ok: "edge-rotated" }, { headers: { "x-xmatrix-edge-hub-proxy": "1" } });
    }
    if (reqUrl.startsWith("/_hub/")) {
      return new Response("{}", { status: 401, headers: { "x-xmatrix-edge-hub-proxy": "1" } });
    }
    return Response.json({ ok: "web-fallback" });
  });

  // 1. Stale closure carrying expiredU1 upgrades immediately to live freshU1 and hits /_hub directly.
  assert.deepEqual(await xmatrixApiRequest({ url, token: expiredU1 }), { ok: "edge-fresh1" });
  assert.deepEqual(requests.map((r) => r.url), ["/_hub/api/channels/page?spaceId=s&view=intake"]);
  assert.equal(requests[0].headers.get("authorization"), `Bearer ${freshU1}`);
  assert.equal(renewCalls.length, 0);

  // 2. Account isolation: expiredU2 (different sub) is NEVER swapped to u1's token.
  requests.length = 0;
  assert.deepEqual(await xmatrixApiRequest({ url, token: expiredU2 }), { ok: "web-fallback" });
  assert.deepEqual(requests.map((r) => r.url), [url]);
  assert.equal(requests[0].headers.get("authorization"), `Bearer ${expiredU2}`);

  // 3. Waking tab: liveToken is also expired; 4 concurrent requests share one non-forced renewal and stay on /_hub.
  liveToken = expiredU1;
  requests.length = 0;
  renewCalls.length = 0;
  let shared = null;
  renewImpl = (rejected, opts) => {
    if (!shared) {
      renewCalls.push({ rejected, ...opts });
      shared = Promise.resolve().then(() => {
        liveToken = freshU1;
        return freshU1;
      }).finally(() => { shared = null; });
    }
    return shared;
  };
  const waking = await Promise.all([
    xmatrixApiRequest({ url, token: expiredU1 }),
    xmatrixApiRequest({ url, token: expiredU1 }),
    xmatrixApiRequest({ url, token: expiredU1 }),
    xmatrixApiRequest({ url, token: expiredU1 }),
  ]);
  assert.deepEqual(waking, Array(4).fill({ ok: "edge-fresh1" }));
  assert.equal(renewCalls.length, 1);
  assert.equal(renewCalls[0].forceRefresh, false);
  assert.equal(requests.every((r) => r.url.startsWith("/_hub/")), true, "zero fallback proxy requests after shared renewal");

  // 4. Active 401 on an unexpired token triggers forced renewal once, retries /_hub once, and succeeds without the fallback proxy.
  const unexpiredRevoked = jwtToken({ sub: "u1", exp: nowSec + 1800 });
  liveToken = unexpiredRevoked;
  requests.length = 0;
  renewCalls.length = 0;
  renewImpl = async (rejected, opts) => {
    renewCalls.push({ rejected, ...opts });
    liveToken = freshU1Rotated;
    return freshU1Rotated;
  };
  assert.deepEqual(await xmatrixApiRequest({ url, token: unexpiredRevoked }), { ok: "edge-rotated" });
  assert.equal(renewCalls.length, 1);
  assert.equal(renewCalls[0].forceRefresh, true);
  assert.deepEqual(requests.map((r) => r.url), [
    "/_hub/api/channels/page?spaceId=s&view=intake",
    "/_hub/api/channels/page?spaceId=s&view=intake",
  ]);
  assert.equal(requests[1].headers.get("authorization"), `Bearer ${freshU1Rotated}`);

  // 5. Caller AbortSignal aborts cleanly while awaiting renewal without falling back to Web.
  liveToken = expiredU1;
  requests.length = 0;
  const controller = new AbortController();
  renewImpl = () => new Promise(() => {});
  const abortedReq = xmatrixApiRequest({ url, token: expiredU1, signal: controller.signal });
  controller.abort();
  await assert.rejects(abortedReq, (err) => err.name === "AbortError");
  assert.equal(requests.length, 0);
});

test("a switch checkpoint does not queue behind the stalled edge or retry a lost POST", async (t) => {
  await admitStandardApp(t);
  const { xmatrixApiRequest } = require("./api-client.ts");
  const url = "/api/xmatrix/observable/channel-switch-timing";
  const request = { url, token: "token-1", method: "POST" };
  const requests = serve(t, (_url, init) => {
    if (init.keepalive) throw new TypeError("Network request failed");
    return new Response(null, { status: 204 });
  });
  await assert.rejects(xmatrixApiRequest({ ...request, keepalive: true,
    body: { device: "desktop_app", cache: "miss", stage: "messages", waitingMs: 1000 } }));
  assert.deepEqual(requests.map(r => r.url), [HUB + "/api/observable/channel-switch-timing"]);
  assert.equal(requests[0].credentials, "omit");
  await xmatrixApiRequest({ ...request, body: { device: "desktop_app", cache: "miss", visibleMs: 30 } });
  assert.equal(requests[1].url, "/_hub/api/observable/channel-switch-timing");
});

for (const blocked of ["headers", "body"]) {
  test(`a pending checkpoint can reach the Hub before a ten-second ${blocked} stall on POST /channels/open recovers`, async t => {
    await admitStandardApp(t);
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { hubReadResponse } = require("./hub-read.ts");
    const { xmatrixApiRequest } = require("./api-client.ts");
    const requests = serve(t, (url, init) => {
      if (url === HUB + "/api/observable/channel-switch-timing") return new Response(null, { status: 204 });
      if (url === HUB + "/api/channels/open") return Response.json({ via: "direct" });
      if (blocked === "headers") return new Promise((resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal.reason), { once: true });
        setTimeout(() => resolve(Response.json({ via: "edge" })), 10_000);
      });
      return new Response(new ReadableStream({ start(controller) {
        setTimeout(() => controller.close(), 10_000);
      } }));
    });
    const opening = hubReadResponse({
      hubPath: "/api/channels/open", webUrl: "/api/xmatrix/channels/open", method: "POST",
      token: "token-1", body: { channelId: "small", includeOpenBundle: true }, priority: "high",
    });
    await new Promise(setImmediate);
    t.mock.timers.tick(1000);
    await xmatrixApiRequest({ url: "/api/xmatrix/observable/channel-switch-timing",
      token: "token-1", method: "POST", keepalive: true,
      body: { device: "desktop_app", cache: "miss", stage: "messages", waitingMs: 1000 } });
    assert.deepEqual(requests.map(r => r.url), ["/_hub/api/channels/open", HUB + "/api/observable/channel-switch-timing"]);
    t.mock.timers.tick(2500);
    await new Promise(setImmediate);
    assert.equal(requests[2]?.url, HUB + "/api/channels/open");
    assert.deepEqual(await (await opening).json(), { via: "direct" });
    assert.equal(requests.length, 3);
  });
}
