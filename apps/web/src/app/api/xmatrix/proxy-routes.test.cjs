const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");
const protocol = require("@xmatrix/protocol");
const attachmentProto = require("@xmatrix/protocol/relay-v2/message-attachment");

function loadTs(filePath, mocks) {
  const { outputText } = ts.transpileModule(fs.readFileSync(filePath, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const mod = { exports: {} };
  vm.runInNewContext(outputText, {
    exports: mod.exports,
    module: mod,
    URL,
    URLSearchParams,
    Request,
    Response,
    Headers,
    require(name) {
      if (name in mocks) return mocks[name];
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  return mod.exports;
}

const handlersMod = loadTs(path.resolve(__dirname, "../../../lib/xmatrix-proxy-handlers.ts"), {});

function loadRoute(proxy) {
  const handlers = handlersMod.createHubRouteHandlers(proxy);
  return loadTs(path.join(__dirname, "[...path]", "route.ts"), {
    "@xmatrix/protocol": protocol,
    "@xmatrix/protocol/relay-v2/message-attachment": attachmentProto,
    "@/lib/xmatrix-proxy": {
      proxyXMatrixRequest: proxy,
      pickSearchParams: handlersMod.pickSearchParams,
      withSearchParams: handlersMod.withSearchParams,
      ...handlers,
    },
  });
}

function call(routeMod, method, pathnameWithQuery, init = {}) {
  const url = new URL(pathnameWithQuery, "https://web.test");
  const segments = url.pathname.replace(/^\/api\/xmatrix\//u, "").split("/").filter(Boolean);
  return routeMod[method](new Request(url, { method, ...init }), { params: Promise.resolve({ path: segments }) });
}

for (const flag of ["includeCounts=false", "countsOnly=true"]) {
  test(`catalog proxy preserves ${flag} so Hub can skip unnecessary work`, async () => {
    let forwarded;
    const response = new Response("{}", { status: 200 });
    const route = loadRoute((input) => { forwarded = input; return response; });
    assert.equal(await call(route, "GET", `/api/xmatrix/channels/page?spaceId=space-1&view=tree&${flag}`, {
      headers: { authorization: "Bearer test-token" },
    }), response);
    const url = new URL(forwarded.route, "https://hub.test");
    assert.equal(url.pathname, protocol.HUB_ROUTES.channel_catalog_page);
    const [name, value] = flag.split("=");
    assert.equal(url.searchParams.get(name), value);
    assert.equal(url.searchParams.get("spaceId"), "space-1");
    assert.equal(forwarded.method, "GET");
    assert.equal(forwarded.authorization, "Bearer test-token");
  });
}

test("catalog proxy keeps default behavior, pagination, and the query allowlist", async () => {
  let forwarded;
  const route = loadRoute((input) => { forwarded = input; return new Response("{}"); });
  const params = new URLSearchParams({
    spaceId: "space-1", view: "search", filter: "unread",
    scopeChannelId: "parent-1", query: "a & b", cursor: "opaque+cursor", principalId: "other-user",
  });
  await call(route, "GET", `/api/xmatrix/channels/page?${params}`);
  const url = new URL(forwarded.route, "https://hub.test");
  params.delete("principalId");
  assert.equal(url.searchParams.toString(), params.toString());
  assert.equal(forwarded.authorization, undefined);
});

test("catalog optimization flags do not bypass proxy authorization failures", async () => {
  const denied = new Response("Forbidden", { status: 403 });
  const route = loadRoute(() => denied);
  assert.equal(await call(route, "GET", "/api/xmatrix/channels/page?spaceId=private&countsOnly=true"), denied);
});

test("trace proxy forwards the older-page cursor and drops unknown parameters", async () => {
  let forwarded;
  const route = loadRoute((input) => { forwarded = input; return new Response("{}"); });
  const params = new URLSearchParams({
    order: "received", limit: "500", since: "2026-07-01T00:00:14.000Z", before: "2026-07-01T00:00:10.000Z|trace-10",
    waitMs: "25000", principalId: "other-user",
  });
  await call(route, "GET", `/api/xmatrix/trace/instances/instance-1/events?${params}`, {
    headers: { authorization: "Bearer test-token" },
  });
  const url = new URL(forwarded.route, "https://hub.test");
  assert.equal(url.pathname, protocol.HUB_ROUTES.trace_instance_events("instance-1"));
  params.delete("principalId");
  assert.equal(url.searchParams.toString(), params.toString());
  assert.equal(forwarded.method, "GET");
  assert.equal(forwarded.authorization, "Bearer test-token");
});

test("catch-all proxy fails closed on unknown routes and disallowed methods, preserves precedence and options", async () => {
  const calls = [];
  const route = loadRoute((input) => { calls.push(input); return new Response("{}"); });
  assert.equal((await call(route, "GET", "/api/xmatrix/unknown/endpoint")).status, 404);
  assert.equal((await call(route, "DELETE", "/api/xmatrix/status")).status, 405);
  assert.equal((await call(route, "PATCH", "/api/xmatrix/agent-instances/inst-1")).status, 400);
  assert.equal(calls.length, 0);

  await call(route, "GET", "/api/xmatrix/spaces/sp-1/app-connections/stripe/accounts?after=c1&ignored=x");
  assert.equal(calls.at(-1).route, "/api/spaces/sp-1/app-connections/stripe/accounts?after=c1");

  await call(route, "GET", "/api/xmatrix/spaces/sp-1/pages/p-1/media/pic.png?v=1", { headers: { range: "bytes=0-10" } });
  assert.equal(calls.at(-1).route, "/api/spaces/sp-1/pages/p-1/media/pic.png?v=1");
  assert.equal(calls.at(-1).streamResponse, true);
  assert.deepEqual({ ...calls.at(-1).headers }, { range: "bytes=0-10" });

  await call(route, "DELETE", "/api/xmatrix/channels/ch-1/messages/msg-1");
  assert.equal(calls.at(-1).route, "/api/channels/ch-1/messages/msg-1");
  assert.equal(calls.at(-1).body, "{}");
});
