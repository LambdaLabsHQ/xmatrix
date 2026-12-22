"use strict";

const path = require("node:path");
const fs = require("node:fs");
const test = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const protocol = require("@xmatrix/protocol");
const attachmentProto = require("@xmatrix/protocol/relay-v2/message-attachment");
const {
  hubTransport,
  webProxyHubPath,
  HUB_TRANSPORT_ROUTES,
  directHubMethods,
} = require("@xmatrix/protocol/hub-transport");
const { loadTypeScriptModule } = require("../../../components/dashboard/typescript-require.cjs");
const { standaloneApiPaths } = require("../../../../worker/api-router.mjs");

const loadTs = (filePath, mocks) =>
  loadTypeScriptModule(filePath, {
    globals: { URL, URLSearchParams, Request, Response, Headers },
    mocks,
    fallbackRequire: null,
  });

const handlersMod = loadTs(path.resolve(__dirname, "../../../lib/xmatrix-proxy-handlers.ts"), {});
const registry = loadTs(path.join(__dirname, "../../../lib/xmatrix-proxy-routes.ts"), {
  "@xmatrix/protocol": protocol,
  "@xmatrix/protocol/relay-v2/message-attachment": attachmentProto,
  "./xmatrix-proxy-handlers.ts": handlersMod,
});

function loadRoute(proxy) {
  return loadTs(path.join(__dirname, "[...path]", "route.ts"), {
    "@/lib/xmatrix-proxy-routes": registry,
    "@/extension-app/hub-proxy": {
      proxyXMatrixRequest: proxy,
      ...handlersMod.createHubRouteHandlers(proxy),
    },
  });
}

function call(routeMod, method, pathnameWithQuery, init = {}) {
  const url = new URL(pathnameWithQuery, "https://web.test");
  const segments = url.pathname.replace(/^\/api\/xmatrix\//u, "").split("/").filter(Boolean);
  return routeMod[method](new Request(url, { method, ...init }), {
    params: Promise.resolve({ path: segments }),
  });
}

function examplePath(pattern) {
  return pattern
    .replace(/:(\w+)/gu, (_, key) =>
      key === "kind" ? "page" : ["revision", "number", "positive"].includes(key) ? "2" : key,
    )
    .replace(/\/\*$/u, "");
}

test("proxy catch-all forwards allowlisted query params, streaming, headers, and fails closed", async () => {
  const calls = [];
  const route = loadRoute((input) => {
    calls.push(input);
    return new Response("{}", { status: 200 });
  });

  // Fail closed on unknown route / disallowed method / missing body
  for (const [method, p, expectedStatus] of [
    ["GET", "/api/xmatrix/unknown/endpoint", 404],
    ["DELETE", "/api/xmatrix/status", 405],
    ["PATCH", "/api/xmatrix/agent-instances/inst-1", 400],
  ]) {
    assert.equal((await call(route, method, p)).status, expectedStatus);
  }
  assert.equal(calls.length, 0);

  // Document drag order, catalog flags & query allowlist, trace cursor, streaming reads, media, revisions, undo
  const cases = [
    [
      "GET",
      "/api/xmatrix/channels/c/document?limit=200&anchorBlockId=end%2F3&focusBlockId=start%2B1",
      {},
      (c) => {
        const u = new URL(c.route, "https://hub.test");
        assert.equal(u.pathname, protocol.HUB_ROUTES.channel_document("c"));
        assert.equal(u.searchParams.get("anchorBlockId"), "end/3");
        assert.equal(u.searchParams.get("focusBlockId"), "start+1");
      },
    ],
    [
      "GET",
      "/api/xmatrix/channels/page?spaceId=space-1&view=tree&includeCounts=false&countsOnly=true&principalId=drop",
      { headers: { authorization: "Bearer test-token" } },
      (c) => {
        const u = new URL(c.route, "https://hub.test");
        assert.equal(u.pathname, protocol.HUB_ROUTES.channel_catalog_page);
        assert.equal(u.searchParams.get("includeCounts"), "false");
        assert.equal(u.searchParams.get("countsOnly"), "true");
        assert.equal(u.searchParams.get("principalId"), null);
        assert.equal(c.authorization, "Bearer test-token");
        assert.equal(c.streamResponse, true);
      },
    ],
    [
      "POST",
      "/api/xmatrix/channels/resolve",
      { headers: { "content-type": "application/json" }, body: JSON.stringify({ spaceId: "s", channelIds: ["c"] }) },
      (c) => assert.equal(c.streamResponse, true),
    ],
    [
      "GET",
      "/api/xmatrix/spaces/space-1/agent-registrations",
      {},
      (c) => assert.equal(c.streamResponse, true),
    ],
    [
      "GET",
      "/api/xmatrix/trace/instances/inst-1/events?order=received&limit=500&before=t%7C1&principalId=drop",
      { headers: { authorization: "Bearer t" } },
      (c) => {
        const u = new URL(c.route, "https://hub.test");
        assert.equal(u.pathname, protocol.HUB_ROUTES.trace_instance_events("inst-1"));
        assert.equal(u.searchParams.get("before"), "t|1");
        assert.equal(u.searchParams.get("principalId"), null);
      },
    ],
    [
      "GET",
      "/api/xmatrix/spaces/sp-1/app-connections/stripe/accounts?after=c1&ignored=x",
      {},
      (c) => assert.equal(c.route, "/api/spaces/sp-1/app-connections/stripe/accounts?after=c1"),
    ],
    [
      "GET",
      "/api/xmatrix/spaces/sp-1/pages/p-1/media/pic.png?v=1",
      { headers: { range: "bytes=0-10" } },
      (c) => {
        assert.equal(c.route, "/api/spaces/sp-1/pages/p-1/media/pic.png?v=1");
        assert.equal(c.streamResponse, true);
        assert.deepEqual({ ...c.headers }, { range: "bytes=0-10" });
      },
    ],
    [
      "DELETE",
      "/api/xmatrix/channels/ch-1/messages/msg-1",
      {},
      (c) => {
        assert.equal(c.route, "/api/channels/ch-1/messages/msg-1");
        assert.equal(c.body, "{}");
      },
    ],
    [
      "GET",
      "/api/xmatrix/channels/ch-1/messages/m-1/revisions?limit=10&extra=drop",
      {},
      (c) => assert.equal(c.route, `${protocol.HUB_ROUTES.channel_message_revisions("ch-1", "m-1")}?limit=10`),
    ],
    [
      "GET",
      "/api/xmatrix/channels/ch-1/messages/m-1/settled-ops?opIds=op-1,op-2&extra=drop",
      {},
      (c) => {
        const u = new URL(c.route, "https://hub.test");
        assert.equal(u.pathname, protocol.HUB_ROUTES.channel_message_settled_ops("ch-1", "m-1"));
        assert.equal(u.searchParams.get("opIds"), "op-1,op-2");
        assert.equal(u.searchParams.get("extra"), null);
      },
    ],
    [
      "POST",
      "/api/xmatrix/channels/ch-1/messages/m-1/undo",
      { headers: { "content-type": "application/json" }, body: JSON.stringify({ targetRevision: 1 }) },
      (c) => assert.equal(c.route, protocol.HUB_ROUTES.channel_message_undo("ch-1", "m-1")),
    ],
    [
      "POST",
      "/api/xmatrix/relay-v2/message-attachments/product-media/stream-ticket",
      { headers: { "content-type": "application/json" }, body: "{}" },
      (c) => {
        assert.equal(c.route, attachmentProto.RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_TICKET_PATH);
        assert.equal(c.skipAuthorization, undefined);
      },
    ],
    [
      "GET",
      "/api/xmatrix/relay-v2/message-attachments/product-media/stream?ticket=tok-1&download=1&extra=drop",
      { headers: { range: "bytes=0-1023" } },
      (c) => {
        const u = new URL(c.route, "https://hub.test");
        assert.equal(u.pathname, attachmentProto.RELAY_V2_MESSAGE_ATTACHMENT_PRODUCT_MEDIA_STREAM_PATH);
        assert.equal(u.searchParams.get("ticket"), "tok-1");
        assert.equal(u.searchParams.get("download"), "1");
        assert.equal(u.searchParams.get("extra"), null);
        assert.equal(c.streamResponse, true);
        assert.equal(c.skipAuthorization, true);
        assert.ok(c.responseHeaders.includes("content-security-policy"));
        assert.ok(c.responseHeaders.includes("content-disposition"));
        assert.deepEqual({ ...c.headers }, { range: "bytes=0-1023" });
      },
    ],
    [
      "HEAD",
      "/api/xmatrix/relay-v2/message-attachments/product-media/stream?ticket=tok-1",
      { headers: { range: "bytes=0-0" } },
      (c) => {
        assert.equal(c.method, "HEAD");
        assert.equal(c.skipAuthorization, true);
      },
    ],
  ];

  for (const [method, url, init, check] of cases) {
    await call(route, method, url, init);
    check(calls.at(-1));
  }

  // Authorization denials pass through unchanged
  const denied = new Response("Forbidden", { status: 403 });
  assert.equal(await call(loadRoute(() => denied), "GET", "/api/xmatrix/channels/page?countsOnly=true"), denied);

  // Store billing catalogs + block placements + reply recovery
  calls.length = 0;
  for (const store of ["apple", "google-play"]) {
    for (const [method, suffix] of [["GET", ""], ["POST", "/prepare"], ["POST", "/reconcile"]]) {
      const res = await call(route, method, `/api/xmatrix/spaces/st/billing/${store}${suffix}`);
      assert.equal(res.status, 200);
      assert.deepEqual([calls.at(-1).method, calls.at(-1).route], [method, `/api/spaces/st/billing/${store}${suffix}`]);
    }
  }
  const blocks = protocol.WEB_PROXY_ROUTES.container_blocks("s", "c");
  const recovery = protocol.WEB_PROXY_ROUTES.channel_reply_recovery("c", "b");
  calls.length = 0;
  await call(route, "GET", blocks);
  await call(route, "PATCH", `${blocks}/a`, { body: "{}" });
  await call(route, "DELETE", `${blocks}/a`);
  await call(route, "POST", recovery, { body: "{}" });
  await call(route, "GET", `${recovery}?requestId=r&messageId=m&drop=1`);
  assert.deepEqual(
    calls.map((c) => [c.method, c.route, c.body]),
    [
      ["GET", "/api/spaces/s/containers/c/blocks", undefined],
      ["PATCH", "/api/spaces/s/containers/c/blocks/a", "{}"],
      ["DELETE", "/api/spaces/s/containers/c/blocks/a", undefined],
      ["POST", "/api/channels/c/executions/b/recover-reply", "{}"],
      ["GET", "/api/channels/c/executions/b/recover-reply?requestId=r&messageId=m", undefined],
    ],
  );
});

test("me/avatar proxy forwards Authorization/AbortSignal and rejects disallowed MIME types", async () => {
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
    headers: { authorization: "Bearer avatar-token", "content-type": "image/webp; charset=binary" },
    body: new Uint8Array([0x52, 0x49, 0x46, 0x46]),
  });
  assert.equal((await avatarRoute.POST(postReq)).status, 200);
  const delReq = new Request("https://web.test/api/xmatrix/me/avatar", {
    method: "DELETE",
    headers: { authorization: "Bearer avatar-token" },
  });
  assert.equal((await avatarRoute.DELETE(delReq)).status, 200);
  assert.equal(calls[0].route, protocol.HUB_ROUTES.me_avatar);
  assert.deepEqual({ ...calls[0].headers }, { "content-type": "image/webp" });
  assert.equal(calls[0].signal, postReq.signal);
  assert.equal(calls[0].body.byteLength, 4);
  assert.equal(calls[1].method, "DELETE");
  assert.equal(calls[1].signal, delReq.signal);

  const bad = await avatarRoute.POST(
    new Request("https://web.test/api/xmatrix/me/avatar", {
      method: "POST",
      headers: { "content-type": "image/svg+xml" },
      body: "<svg/>",
    }),
  );
  assert.equal(bad.status, 415);
  assert.equal(calls.length, 2);
});

test("route registry aligns with transport policies, WEB_PROXY_ROUTES, standalone handlers, and client literals", async () => {
  let forwarded;
  const route = loadRoute((input) => {
    forwarded = input.route;
    return Response.json({});
  });

  // 1. Registered Web reads vs transport classification
  for (const [pattern, methods, , webOnly] of registry.ROUTES) {
    for (const method of Object.keys(methods)) {
      if (method !== "GET" && method !== "HEAD" && !pattern.endsWith("/query")) continue;
      const web = `/api/xmatrix/${examplePath(pattern)}`;
      const mapped = webProxyHubPath(web);
      const policy = hubTransport(method, mapped);
      if (webOnly?.[method]) {
        assert.equal(policy, undefined, `${method} ${pattern} must retain Web handler`);
        continue;
      }
      assert.ok(policy, `Classify ${method} ${pattern}`);
      forwarded = undefined;
      await call(route, method, `${web}?source=folder&channelId=c`);
      assert.equal(forwarded?.split("?")[0], mapped);
    }
  }

  // 2. Every transport rule has one match and a working Web fallback
  const transportFailures = [];
  for (const [method, , template] of HUB_TRANSPORT_ROUTES) {
    const hub = `/api/${examplePath(template)}`;
    assert.equal(directHubMethods(hub).filter((m) => m === method).length, 1, `${method} ${hub}`);
    if (hub === "/api/secret-requests/status" || (method === "PUT" && hub.startsWith("/api/relay-v2/private-r2/uploads/"))) {
      continue;
    }
    const web = hub === "/api/auth/me" ? "/api/xmatrix/me" : hub.replace("/api/", "/api/xmatrix/");
    forwarded = undefined;
    await call(route, method, `${web}?source=folder&channelId=c`);
    if (forwarded?.split("?")[0] !== hub) transportFailures.push([method, web, forwarded]);
  }
  assert.deepEqual(transportFailures, []);

  // 3. WEB_PROXY_ROUTES builders resolve to registered routes
  const skipBuilders = new Set([
    "me_avatar",
    "native_auth",
    "browser_auth",
    "native_session",
    "secret_request_status",
    "secret_request_fulfill",
  ]);
  const missingBuilders = [];
  for (const [name, build] of Object.entries(protocol.WEB_PROXY_ROUTES)) {
    if (skipBuilders.has(name)) continue;
    const url = typeof build === "function" ? build(...Array.from({ length: build.length }, (_, i) => `arg${i}`)) : build;
    if ((await call(route, "GET", url)).status === 404) missingBuilders.push([name, url]);
  }
  assert.deepEqual(missingBuilders, []);

  // 4. Standalone handlers outside catch-all are classified or Web-owned
  const apiDir = path.join(__dirname, "..");
  const handlers = fs
    .readdirSync(apiDir, { recursive: true })
    .map((file) => file.split(path.sep).join("/"))
    .filter((file) => file.endsWith("/route.ts"))
    .map((file) => file.slice(0, -"/route.ts".length))
    .concat(standaloneApiPaths.map((p) => p.slice("/api/".length)));
  const webOwned = new Set([
    "web-build",
    "cli/install",
    "releases/latest",
    "xmatrix/app-sign-in-handoff",
    "xmatrix/native-session",
    "xmatrix/native-auth/[...path]",
    "xmatrix/browser-auth/[...path]",
    "client-compatibility",
    "xmatrix/client-compatibility",
    "xmatrix/avatar",
    "xmatrix/me/avatar",
    "apps/github/setup",
    "client-defects",
    "secret-requests/fulfill",
    "xmatrix/relay-v2/private-r2/uploads/[intentId]",
    "public/engagement",
    "public/engagement/react",
    "public/engagement/vote",
    "public/engagement/comments",
  ]);
  for (const handler of handlers) {
    if (handler === "xmatrix/[...path]" || /^(android|cli|desktop)\/releases\//u.test(handler) || webOwned.has(handler)) {
      continue;
    }
    const hubPath = webProxyHubPath(`/api/${handler}`.replace(/\[\w+\]/gu, "1"));
    assert.ok(hubPath && directHubMethods(hubPath).length, `Classify standalone /api/${handler}`);
  }

  // 5. Literal browser API paths in src/ match registered routes
  const src = path.resolve(__dirname, "../../..");
  const patterns = registry.ROUTES.map(([p]) => `/api/xmatrix/${p}`.split("/"))
    .concat(standaloneApiPaths.map((p) => p.split("/")))
    .concat(
      handlers
        .filter((h) => h !== "xmatrix/[...path]")
        .map((h) => `/api/${h}`.split("/")),
    );
  const missingLiterals = [];
  for (const file of fs.readdirSync(src, { recursive: true })) {
    if (!/\.tsx?$/u.test(file) || file.startsWith(path.join("app", "api") + path.sep)) continue;
    const text = fs.readFileSync(path.join(src, file), "utf8");
    const isApi = (s) => s.includes("/api/xmatrix/") || s.includes("/api/secret-requests/");
    if (!isApi(text)) continue;
    const visit = (node) => {
      const literal = ts.isStringLiteralLike(node)
        ? node.text
        : ts.isTemplateExpression(node)
          ? node.head.text + node.templateSpans.map((s) => `*${s.literal.text}`).join("")
          : "";
      if (literal.startsWith("/api/") && isApi(literal)) {
        const parts = literal.split("?", 1)[0].replace(/\/$/u, "").split("/");
        const ok = patterns.some((pat) =>
          parts.every((part, i) => {
            const exp = pat[i];
            if (exp === undefined) return false;
            if (exp === "*" || exp.startsWith("[...")) return true;
            return exp.startsWith(":") || exp.startsWith("[") || part.includes("*") || exp === part;
          }),
        );
        if (!ok) missingLiterals.push([file, literal]);
      }
      ts.forEachChild(node, visit);
    };
    visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest));
  }
  assert.deepEqual(missingLiterals, []);
});
