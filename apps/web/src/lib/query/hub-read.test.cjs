const assert = require("node:assert/strict");
const test = require("node:test");
const { installTypeScriptRequire } = require("../../components/dashboard/typescript-require.cjs");

installTypeScriptRequire();

const { evaluateClientCompatibility } = require("@xmatrix/protocol");
const { admitAppCompatibility } = require("../app-client-compatibility.ts");
const { resetEdgeHubProxyAvailabilityForTests, xmatrixHubRead } = require("./hub-read.ts");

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
  globalThis.window = { location: { origin: "https://xmatrix.sh" }, dispatchEvent: () => true };
});

test("before the app is admitted, a read goes through the Web", async (t) => {
  resetEdgeHubProxyAvailabilityForTests();
  const requests = serve(t, () => Response.json({ pages: [] }));
  assert.deepEqual(await read(), { pages: [] });
  assert.deepEqual(requests.map((request) => request.url), ["/api/xmatrix/spaces/s1/pages"]);
});

test("the admitted app uses zero-preflight same-origin /_hub edge passthrough, falling back cleanly to direct Hub and Web", async (t) => {
  resetEdgeHubProxyAvailabilityForTests();
  const identity = { component: "app", version: "1.1.1", protocolVersion: 2, platform: "web" };
  serve(t, () => Response.json(evaluateClientCompatibility(identity)));
  await admitAppCompatibility(identity);

  // 1. Primary path on app origin: same-origin /_hub/api/* (0 CORS OPTIONS preflights, credentials: "omit").
  let edge = () => Response.json({ pages: ["from the Edge Hub proxy"] }, {
    headers: { "x-xmatrix-edge-hub-proxy": "1" },
  });
  let hub = () => Response.json({ pages: ["from the Hub"] });
  const toEdge = (url) => url.startsWith("/_hub/");
  const toHub = (url) => new URL(url, "https://xmatrix.sh").origin === HUB;
  const requests = serve(t, (url, init) =>
    toEdge(url) ? edge(url, init) : toHub(url) ? hub(url, init) : Response.json({ pages: ["from the Web"] })
  );
  assert.deepEqual(await read(), { pages: ["from the Edge Hub proxy"] });
  assert.equal(requests[0].url, "/_hub/api/spaces/s1/pages");
  assert.equal(requests[0].headers.get("authorization"), "Bearer token-1");
  assert.equal(requests[0].headers.get("x-xmatrix-client-version"), "1.1.1");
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
  resetEdgeHubProxyAvailabilityForTests();
  globalThis.window.location.origin = "https://appassets.example";
  t.after(() => { globalThis.window.location.origin = "https://xmatrix.sh"; });
  hub = () => Response.json({ pages: ["from the Hub"] });
  requests.length = 0;
  assert.deepEqual(await read(), { pages: ["from the Web"] });
  assert.deepEqual(requests.map((request) => request.url), ["/api/xmatrix/spaces/s1/pages"]);

  // 9. POST tickets travel over /_hub with JSON body and fall back to Web on 401.
  globalThis.window.location.origin = "https://xmatrix.sh";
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
