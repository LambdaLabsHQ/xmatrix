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

const { standaloneApiPaths } = require("../../../../worker/api-router.mjs");
const handlersMod = loadTs(path.resolve(__dirname, "../../../lib/xmatrix-proxy-handlers.ts"), {});

const registry = loadTs(path.join(__dirname, "../../../lib/xmatrix-proxy-routes.ts"), {
  "@xmatrix/protocol": protocol,
  "@xmatrix/protocol/relay-v2/message-attachment": attachmentProto,
  "./xmatrix-proxy-handlers.ts": handlersMod,
});

function loadRoute(proxy) {
  const handlers = handlersMod.createHubRouteHandlers(proxy);
  return loadTs(path.join(__dirname, "[...path]", "route.ts"), {
    "@/lib/xmatrix-proxy-routes": registry,
    "@/extension-app/hub-proxy": {
      proxyXMatrixRequest: proxy,
      ...handlers,
    },
  });
}

function call(routeMod, method, pathnameWithQuery, init = {}) {
  const url = new URL(pathnameWithQuery, "https://web.test");
  const segments = url.pathname.replace(/^\/api\/xmatrix\//u, "").split("/").filter(Boolean);
  return routeMod[method](new Request(url, { method, ...init }), { params: Promise.resolve({ path: segments }) });
}

test("document reads keep both historic selection endpoints in drag order", async () => {
  let route;
  const api = loadRoute(input => { route = input.route; return new Response("{}"); });
  await call(api, "GET", "/api/xmatrix/channels/c/document?limit=200&anchorBlockId=end%2F3&focusBlockId=start%2B1");
  const url = new URL(route, "https://hub.test");
  assert.equal(url.pathname, protocol.HUB_ROUTES.channel_document("c"));
  assert.equal(url.searchParams.get("anchorBlockId"), "end/3");
  assert.equal(url.searchParams.get("focusBlockId"), "start+1");
});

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

// Classify against the actual independent Next registry, not a second
// positive list that can miss the same new route as the Worker.
const { hubTransport, webProxyHubPath, HUB_TRANSPORT_ROUTES, directHubMethods } = require("@xmatrix/protocol/hub-transport");
function example(pattern) {
  return pattern.replace(/:(\w+)/gu, (_, key) => {
    if (key === "kind") return "page";
    if (["revision", "number", "positive"].includes(key)) return "2";
    return key;
  }).replace(/\/\*$/u, "");
}

test("every registered Web read has a transport or a reviewed Web dependency", async () => {
  let forwarded;
  const route = loadRoute((input) => { forwarded = input.route; return Response.json({}); });
  for (const [pattern, methods, , webOnly] of registry.ROUTES) {
    for (const method of Object.keys(methods)) {
      if (method !== "GET" && method !== "HEAD" && !pattern.endsWith("/query")) continue;
      const web = `/api/xmatrix/${example(pattern)}`;
      const mapped = webProxyHubPath(web);
      const policy = hubTransport(method, mapped);
      if (webOnly?.[method]) {
        assert.equal(policy, undefined, `${method} ${pattern} must retain its Web handler`);
        continue;
      }
      assert.ok(policy, `Classify ${method} ${pattern} for bearer transport or document its Web dependency`);
      forwarded = undefined;
      await call(route, method, web + "?source=folder&channelId=c");
      assert.equal(forwarded?.split("?")[0], mapped, `Hub target mismatch for ${method} ${pattern}`);
    }
  }
});

test("both store catalogs and their submissions have working, distinct fallback handlers", async () => {
  const calls = [];
  const route = loadRoute(input => {
    calls.push([input.method, input.route]);
    return Response.json({});
  });
  for (const store of ["apple", "google-play"]) {
    const path = "/spaces/store-test/billing/" + store;
    for (const [method, suffix] of [["GET", ""], ["POST", "/prepare"], ["POST", "/reconcile"]]) {
      const result = await call(route, method, "/api/xmatrix" + path + suffix);
      assert.equal(result.status, 200);
      assert.deepEqual(calls.pop(), [method, "/api" + path + suffix]);
    }
  }
});

test("every transport has one matching rule and a working Web fallback, including nested paths", async () => {
  const failures = [];
  let forwarded;
  const route = loadRoute((input) => { forwarded = input.route; return Response.json({}); });
  for (const [method, , template] of HUB_TRANSPORT_ROUTES) {
    const hub = `/api/${example(template)}`;
    assert.equal(directHubMethods(hub).filter((m) => m === method).length, 1, `${method} ${hub}`);
    // Standalone handlers outside the catch-all have their own registration checks below.
    if (hub === "/api/secret-requests/status" || method === "PUT" && hub.startsWith("/api/relay-v2/private-r2/uploads/")) continue;
    const web = hub === "/api/auth/me" ? "/api/xmatrix/me" : hub.replace("/api/", "/api/xmatrix/");
    forwarded = undefined;
    await call(route, method, web + "?source=folder&channelId=c");
    if (forwarded?.split("?")[0] !== hub) failures.push([method, web, forwarded]);
  }
  assert.deepEqual(failures, []);
});

test("the public Web route builders cannot name unregistered proxy paths", async () => {
  const route = loadRoute(() => Response.json({}));
  const missing = [];
  for (const [name, build] of Object.entries(protocol.WEB_PROXY_ROUTES)) {
    const url = typeof build === "function" ? build(...Array.from({ length: build.length }, (_, i) => `arg${i}`)) : build;
    if (["me_avatar", "native_auth", "browser_auth", "native_session", "secret_request_status", "secret_request_fulfill"].includes(name)) continue;
    // A registered non-GET endpoint answers 405. Only an unmatched path answers 404.
    if ((await call(route, "GET", url)).status === 404) missing.push([name, url]);
  }
  assert.deepEqual(missing, []);
});

test("block placements and reply recovery reach their real Hub handlers through the fallback too", async () => {
  const calls = [];
  const route = loadRoute((input) => { calls.push([input.method, input.route, input.body]); return Response.json({}); });
  const blocks = protocol.WEB_PROXY_ROUTES.container_blocks("s", "c");
  const recovery = protocol.WEB_PROXY_ROUTES.channel_reply_recovery("c", "b");
  await call(route, "GET", blocks);
  await call(route, "PATCH", blocks + "/a", { body: "{}" });
  await call(route, "DELETE", blocks + "/a");
  await call(route, "POST", recovery, { body: "{}" });
  await call(route, "GET", recovery + "?requestId=r&messageId=m&drop=1");
  assert.deepEqual(calls, [
    ["GET", "/api/spaces/s/containers/c/blocks", undefined],
    ["PATCH", "/api/spaces/s/containers/c/blocks/a", "{}"],
    ["DELETE", "/api/spaces/s/containers/c/blocks/a", undefined],
    ["POST", "/api/channels/c/executions/b/recover-reply", "{}"],
    ["GET", "/api/channels/c/executions/b/recover-reply?requestId=r&messageId=m", undefined],
  ]);
});

// Independent Next handlers used to be invisible to both transport lists.
// Require an explicit disposition for a new handler outside the catch-all.
test("standalone API handlers have a transport or a Web-owned responsibility", () => {
  const { readdirSync } = require("node:fs");
  const handlers = readdirSync(path.join(__dirname, ".."), { recursive: true })
    .map((file) => file.split(path.sep).join("/"))
    .filter((file) => file.endsWith("/route.ts")).map((file) => file.slice(0, -"/route.ts".length));
  handlers.push(...standaloneApiPaths.map(path => path.slice("/api/".length)));
  const webOwned = {
    distribution: ["web-build", "cli/install", "releases/latest"],
    session: ["xmatrix/native-session", "xmatrix/native-auth/[...path]", "xmatrix/browser-auth/[...path]", "client-compatibility", "xmatrix/client-compatibility"],
    avatar: ["xmatrix/avatar", "xmatrix/me/avatar"],
    integration: ["apps/github/setup", "client-defects"],
    submission: ["secret-requests/fulfill"],
    upload: ["xmatrix/relay-v2/private-r2/uploads/[intentId]"],
    publicEngagement: ["public/engagement", "public/engagement/react", "public/engagement/vote", "public/engagement/comments"],
  };
  for (const handler of handlers) {
    if (handler === "xmatrix/[...path]" || /^(android|cli|desktop)\/releases\//u.test(handler)) continue;
    if (Object.values(webOwned).flat().includes(handler)) continue;
    const hubPath = webProxyHubPath(`/api/${handler}`.replace(/\[\w+\]/gu, "1"));
    assert.ok(hubPath && directHubMethods(hubPath).length, `Classify standalone /api/${handler}`);
  }
});

// Literal client paths used to bypass the protocol builders altogether. Check
// their static segments against registered routes, treating each interpolation
// as unknown. A base for a URL constructed in stages may be a route prefix.
test("literal browser API paths point into the Web registry", () => {
  const fs = require("node:fs");
  const ts = require("typescript");
  const src = path.resolve(__dirname, "../../..");
  const patterns = registry.ROUTES.map(([pattern]) => `/api/xmatrix/${pattern}`.split("/"));
  patterns.push(...standaloneApiPaths.map(path => path.split("/")));
  const apiDir = path.join(src, "app/api");
  for (const file of fs.readdirSync(apiDir, { recursive: true })) {
    const relative = file.split(path.sep).join("/");
    if (relative.endsWith("/route.ts") && relative !== "xmatrix/[...path]/route.ts") {
      patterns.push(("/api/" + relative.slice(0, -"/route.ts".length)).split("/"));
    }
  }
  const missing = [];
  for (const file of fs.readdirSync(src, { recursive: true })) {
    if (!/\.tsx?$/u.test(file) || file.startsWith(path.join("app", "api") + path.sep)) continue;
    const source = fs.readFileSync(path.join(src, file), "utf8");
    const isApi = (text) => text.includes("/api/xmatrix/") || text.includes("/api/secret-requests/");
    if (!isApi(source)) continue;
    const visit = (node) => {
      const text = ts.isStringLiteralLike(node) ? node.text : ts.isTemplateExpression(node)
        ? node.head.text + node.templateSpans.map((span) => `*${span.literal.text}`).join("") : "";
      if (text.startsWith("/api/") && isApi(text)) {
        const parts = text.split("?", 1)[0].replace(/\/$/u, "").split("/");
        const registered = patterns.some((pattern) => {
          for (const [i, part] of parts.entries()) {
            const expected = pattern[i];
            if (expected === undefined) return false;
            if (expected === "*" || expected.startsWith("[...")) return true;
            if (expected.startsWith(":") || expected.startsWith("[") || part.includes("*")) continue;
            if (expected !== part) return false;
          }
          return true;
        });
        if (!registered) missing.push([file, text]);
      }
      ts.forEachChild(node, visit);
    };
    visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest));
  }
  assert.deepEqual(missing, []);
});
