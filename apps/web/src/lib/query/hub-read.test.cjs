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

test("the admitted app uses zero-preflight same-origin /_hub edge passthrough, falling back cleanly to direct Hub and Web", async (t) => {
  freshWindow();
  const identity = { component: "app", version: "5.0.2", protocolVersion: 2, platform: "web" };
  serve(t, () => Response.json(evaluateClientCompatibility(identity)));
  await admitAppCompatibility(identity);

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
  freshWindow();
  const { xmatrixApiRequest, xmatrixRawResponse, xmatrixQueryRawResponse } = require("./api-client.ts");
  const identity = { component: "app", version: "5.0.2", protocolVersion: 2, platform: "web" };
  serve(t, () => Response.json(evaluateClientCompatibility(identity)));
  await admitAppCompatibility(identity);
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
  freshWindow();
  const { xmatrixRawResponse } = require("./api-client.ts");
  const { HUB_TRANSPORT_ROUTES } = require("@xmatrix/protocol/hub-transport");
  const identity = { component: "app", version: "5.0.2", protocolVersion: 2, platform: "web" };
  serve(t, () => Response.json(evaluateClientCompatibility(identity)));
  await admitAppCompatibility(identity);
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
  freshWindow();
  const { xmatrixApiRequest } = require("./api-client.ts");
  const identity = { component: "app", version: "5.0.2", protocolVersion: 2, platform: "web" };
  serve(t, () => Response.json(evaluateClientCompatibility(identity)));
  await admitAppCompatibility(identity);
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
