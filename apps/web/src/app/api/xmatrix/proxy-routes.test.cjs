const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const protocol = require("@xmatrix/protocol");
const attachmentProto = require("@xmatrix/protocol/relay-v2/message-attachment");
const { loadTypeScriptModule } = require("../../../components/dashboard/typescript-require.cjs");

const loadTs = (filePath, mocks) => loadTypeScriptModule(filePath, {
  globals: { URL, URLSearchParams, Request, Response, Headers },
  mocks,
  fallbackRequire: null,
});

const handlersMod = loadTs(path.resolve(__dirname, "../../../lib/xmatrix-proxy-handlers.ts"), {});

function loadRoute(proxy) {
  const handlers = handlersMod.createHubRouteHandlers(proxy);
  return loadTs(path.join(__dirname, "[...path]", "route.ts"), {
    "@xmatrix/protocol": protocol,
    "@xmatrix/protocol/relay-v2/message-attachment": attachmentProto,
    "@/extension-app/hub-proxy": {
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
    assert.equal(forwarded.streamResponse, true);
  });
}

test("large catalog and registration proxy reads stream through instead of buffering", async () => {
  const calls = [];
  const route = loadRoute((input) => { calls.push(input); return new Response("{}"); });
  await call(route, "POST", "/api/xmatrix/channels/resolve", {
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ spaceId: "space-1", channelIds: ["ch-1"] }),
  });
  await call(route, "GET", "/api/xmatrix/spaces/space-1/agent-registrations");
  assert.equal(calls.length, 2);
  assert.equal(calls[0].streamResponse, true);
  assert.equal(calls[1].streamResponse, true);
});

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

test("block revision history and undo proxy routes forward safely with query allowlist", async () => {
  const calls = [];
  const route = loadRoute((input) => {
    calls.push(input);
    return new Response("{}", { status: 200 });
  });
  await call(route, "GET", "/api/xmatrix/channels/ch-1/messages/m-1/revisions?limit=10&extra=drop", {
    headers: { authorization: "Bearer test-token" },
  });
  await call(route, "GET", "/api/xmatrix/channels/ch-1/messages/m-1/settled-ops?opIds=op-1,op-2&extra=drop", {
    headers: { authorization: "Bearer test-token" },
  });
  await call(route, "POST", "/api/xmatrix/channels/ch-1/messages/m-1/undo", {
    headers: { authorization: "Bearer test-token", "content-type": "application/json" },
    body: JSON.stringify({ targetRevision: 1, expectedEntityVersion: 2 }),
  });
  assert.equal(calls.length, 3);
  const revUrl = new URL(calls[0].route, "https://hub.test");
  assert.equal(revUrl.pathname, protocol.HUB_ROUTES.channel_message_revisions("ch-1", "m-1"));
  assert.equal(revUrl.searchParams.get("limit"), "10");
  assert.equal(revUrl.searchParams.get("extra"), null);
  const settledUrl = new URL(calls[1].route, "https://hub.test");
  assert.equal(settledUrl.pathname, protocol.HUB_ROUTES.channel_message_settled_ops("ch-1", "m-1"));
  assert.equal(settledUrl.searchParams.get("opIds"), "op-1,op-2");
  assert.equal(settledUrl.searchParams.get("extra"), null);
  assert.equal(calls[2].method, "POST");
  assert.equal(calls[2].route, protocol.HUB_ROUTES.channel_message_undo("ch-1", "m-1"));
});

test("product-media stream ticket and stream proxy routes forward Range/query allowlist and skip cookie auth on signed streams", async () => {
  const calls = [];
  const route = loadRoute((input) => {
    calls.push(input);
    return new Response(null, { status: 200 });
  });
  await call(route, "POST", "/api/xmatrix/relay-v2/message-attachments/product-media/stream-ticket", {
    headers: { authorization: "Bearer test-token", "content-type": "application/json" },
    body: JSON.stringify({ channelId: "ch-1", messageId: "m-1", attachmentId: "a-1" }),
  });
  await call(route, "GET", "/api/xmatrix/relay-v2/message-attachments/product-media/stream?ticket=tok-1&download=1&extra=drop", {
    headers: { range: "bytes=0-1023" },
  });
  await call(route, "HEAD", "/api/xmatrix/relay-v2/message-attachments/product-media/stream?ticket=tok-1", {
    headers: { range: "bytes=0-0" },
  });
  assert.equal(calls.length, 3);
  assert.equal(calls[0].route, attachmentProto.RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_TICKET_PATH);
  assert.equal(calls[0].skipAuthorization, undefined);
  const streamUrl = new URL(calls[1].route, "https://hub.test");
  assert.equal(streamUrl.pathname, attachmentProto.RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH);
  assert.equal(streamUrl.searchParams.get("ticket"), "tok-1");
  assert.equal(streamUrl.searchParams.get("download"), "1");
  assert.equal(streamUrl.searchParams.get("extra"), null);
  assert.equal(calls[1].streamResponse, true);
  assert.equal(calls[1].skipAuthorization, true);
  assert.ok(calls[1].responseHeaders.includes("content-security-policy"));
  assert.ok(calls[1].responseHeaders.includes("content-disposition"));
  assert.deepEqual({ ...calls[1].headers }, { range: "bytes=0-1023" });
  assert.equal(calls[2].method, "HEAD");
  assert.equal(calls[2].skipAuthorization, true);
});

test("me/avatar proxy forwards Authorization and AbortSignal on POST and DELETE", async () => {
  const calls = [];
  const avatarRoute = loadTs(path.join(__dirname, "me", "avatar", "route.ts"), {
    "@xmatrix/protocol": protocol,
    "@/extension-app/hub-proxy": {
      proxyXMatrixRequest: (input) => {
        calls.push(input);
        return new Response("{}", { status: 200 });
      },
    },
  });

  const postReq = new Request("https://web.test/api/xmatrix/me/avatar", {
    method: "POST",
    headers: {
      authorization: "Bearer avatar-token",
      "content-type": "image/webp; charset=binary",
    },
    body: new Uint8Array([0x52, 0x49, 0x46, 0x46]),
  });
  const postRes = await avatarRoute.POST(postReq);
  assert.equal(postRes.status, 200);

  const deleteReq = new Request("https://web.test/api/xmatrix/me/avatar", {
    method: "DELETE",
    headers: { authorization: "Bearer avatar-token" },
  });
  const deleteRes = await avatarRoute.DELETE(deleteReq);
  assert.equal(deleteRes.status, 200);

  assert.equal(calls.length, 2);
  assert.equal(calls[0].route, protocol.HUB_ROUTES.me_avatar);
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].authorization, "Bearer avatar-token");
  assert.deepEqual({ ...calls[0].headers }, { "content-type": "image/webp" });
  assert.equal(calls[0].signal, postReq.signal);
  assert.equal(calls[0].body.byteLength, 4);

  assert.equal(calls[1].route, protocol.HUB_ROUTES.me_avatar);
  assert.equal(calls[1].method, "DELETE");
  assert.equal(calls[1].authorization, "Bearer avatar-token");
  assert.equal(calls[1].signal, deleteReq.signal);

  const badType = await avatarRoute.POST(new Request("https://web.test/api/xmatrix/me/avatar", {
    method: "POST",
    headers: { "content-type": "image/svg+xml" },
    body: "<svg/>",
  }));
  assert.equal(badType.status, 415);
  assert.equal(calls.length, 2);
});
