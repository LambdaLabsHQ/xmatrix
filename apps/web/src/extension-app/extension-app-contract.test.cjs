"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { CLIENT_COMPATIBILITY_PATH, CLIENT_COMPATIBILITY_POLICY } = require("@xmatrix/protocol");
const { patchGlobals } = require("../lib/test-fixtures.cjs");

require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  askMessage,
  safeExtensionAppTabPath,
  safeExternalWebHref,
} = require("./ask-message.ts");
const { frameWindow } = require("../lib/extension-embed-test-frame.cjs");
const { createLocalApi } = require("./local-api.ts");
const hubProxy = require("./hub-proxy.ts");

const EXTENSION = "chrome-extension://kaickfjmldmlelnfijaahialjpnebnak";
const HUB = "https://xmatrix-hub.xmatrix.sh";

test("ask-message quotes passage cleanly and validates extension/external URLs", () => {
  const passage = {
    text: "Postgres keeps one backend process per connection",
    label: "Pool notes",
    href: "https://a.test/pool",
  };
  const prefix = "> Postgres keeps one backend process per connection\n\n— [Pool notes](https://a.test/pool)\n\n";
  assert.equal(askMessage(passage, "is this right?").body, `${prefix}is this right?`);
  assert.equal(
    askMessage(passage, "is this right? @claude machine:MacBook please check").body,
    `${prefix}is this right? @claude machine:MacBook please check`,
  );

  const base = new URL("https://xmatrix.page");
  assert.equal(
    safeExtensionAppTabPath("https://xmatrix.page/app/sp-1/channels/ch-2?tab=1#msg", base),
    "/app/sp-1/channels/ch-2?tab=1#msg",
  );
  for (const bad of [
    "https://evil.example/app/sp-1",
    "https://xmatrix.page.evil.example/app",
    "https://xmatrix.page//evil.example/app",
    "https://xmatrix.page/\\evil.example/app",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "chrome://settings",
    "//evil.example/app",
  ]) {
    assert.equal(safeExtensionAppTabPath(bad, base), null);
  }

  for (const [href, expected] of [
    ["https://example.com/article?a=1#h", "https://example.com/article?a=1#h"],
    ["http://localhost:3000/page", "http://localhost:3000/page"],
    ["javascript:alert(1)", null],
    ["chrome://extensions", null],
    ["file:///etc/passwd", null],
    ["/relative/path", null],
  ]) {
    assert.equal(safeExternalWebHref(href), expected);
  }
});

test("hub-proxy forwards caller bearer, falls back to panel session, and wraps route handlers", async (t) => {
  const setup = (token = "panel-token") => {
    const asked = [];
    const sent = [];
    const win = frameWindow(EXTENSION);
    win.parent.postMessage = (message, origin) => {
      assert.equal(origin, EXTENSION);
      asked.push(message.type);
      queueMicrotask(() => {
        win.dispatch({
          source: win.parent,
          origin: EXTENSION,
          data: {
            protocol: "xmatrix-embed/1",
            id: message.id,
            ...(token ? { type: "session", token } : { type: "signed-out" }),
          },
        });
      });
    };
    const restore = patchGlobals({
      window: win,
      fetch: async (url, init) => {
        sent.push({
          url: String(url),
          method: init.method,
          headers: Object.fromEntries(new Headers(init.headers)),
          body: init.body,
        });
        return Response.json({ ok: true });
      },
    });
    return { asked, sent, restore };
  };

  let env = setup("panel-token");
  t.after(() => env.restore());

  await hubProxy.proxyXMatrixRequest({
    route: "/api/spaces?x=1",
    method: "GET",
    authorization: "Bearer callers-own",
  });
  assert.equal(env.sent[0].url, `${HUB}/api/spaces?x=1`);
  assert.equal(env.sent[0].headers.authorization, "Bearer callers-own");
  assert.equal(env.sent[0].headers["x-xmatrix-client-component"], "app");
  assert.equal(env.sent[0].headers["x-xmatrix-client-platform"], "chrome-extension");
  assert.deepEqual(env.asked, []);

  await hubProxy.proxyXMatrixRequest({ route: "/api/push/config", method: "GET" });
  assert.equal(env.sent[1].headers.authorization, "Bearer panel-token");
  assert.deepEqual(env.asked, ["session-request"]);

  const handler = hubProxy.hubRouteHandler(
    "POST",
    (channelId) => `/api/channels/${channelId}/messages`,
    ["channelId"],
  );
  const req = new Request(`${EXTENSION}/api/xmatrix/channels/c1/messages`, {
    method: "POST",
    headers: { authorization: "Bearer callers-own" },
    body: JSON.stringify({ body: "hi" }),
    signal: new AbortController().signal,
  });
  const res = await handler(req, { params: Promise.resolve({ channelId: "c1" }) });
  assert.equal(res.status, 200);
  assert.equal(env.sent[2].url, `${HUB}/api/channels/c1/messages`);
  assert.equal(env.sent[2].headers["content-type"], "application/json");
  assert.equal(env.sent[2].body, JSON.stringify({ body: "hi" }));

  env.restore();
  env = setup(null);
  await hubProxy.proxyXMatrixRequest({ route: "/api/push/config", method: "GET" });
  assert.equal(env.sent[0].headers.authorization, undefined);
});

test("local-api resolves Next-style routes, catch-alls, errors, and client compatibility", async () => {
  const answer = (name) => ({
    GET: async (_req, ctx) => Response.json({ route: name, params: await ctx.params }),
  });
  const routes = [
    ["xmatrix/spaces/[spaceId]/pages/[[...path]]", answer("pages")],
    ["xmatrix/channels/[channelId]", answer("channel")],
    ["xmatrix/channels/page", answer("catalog page")],
    [
      "xmatrix/channels/[channelId]/messages/[messageId]",
      { ...answer("message"), DELETE: async () => new Response(null, { status: 204 }) },
    ],
    ["xmatrix/native-auth/[...path]", answer("rest")],
  ];
  const seen = [];
  const local = createLocalApi(routes, async (url, init) => {
    seen.push({ url: String(url), headers: init.headers });
    return Response.json({ compatible: true });
  });
  const call = (p, init) => local(new Request(`https://page.test${p}`, init));

  for (const [p, expected] of [
    ["/api/xmatrix/channels/page?spaceId=s", { route: "catalog page", params: {} }],
    ["/api/xmatrix/channels/c%201", { route: "channel", params: { channelId: "c 1" } }],
    ["/api/xmatrix/channels/c1/messages/m1", { route: "message", params: { channelId: "c1", messageId: "m1" } }],
    ["/api/xmatrix/spaces/s1/pages", { route: "pages", params: { spaceId: "s1" } }],
    ["/api/xmatrix/spaces/s1/pages/p1/history", { route: "pages", params: { spaceId: "s1", path: ["p1", "history"] } }],
    ["/api/xmatrix/native-auth/a/b", { route: "rest", params: { path: ["a", "b"] } }],
  ]) {
    assert.deepEqual(await (await call(p)).json(), expected);
  }

  for (const [p, init, status] of [
    ["/api/xmatrix/native-auth", undefined, 404],
    ["/api/xmatrix/login", undefined, 404],
    ["/api/xmatrix/channels/c1/extra", undefined, 404],
    ["/api/xmatrix/channels/c1", { method: "POST", body: "{}" }, 405],
    ["/api/xmatrix/channels/c1/messages/m1", { method: "DELETE" }, 204],
  ]) {
    assert.equal((await call(p, init)).status, status);
  }

  const identity = {
    component: "app",
    version: "9.9.9",
    protocolVersion: CLIENT_COMPATIBILITY_POLICY.protocolVersion,
    platform: "chrome-extension",
  };
  const ok = await call("/api/client-compatibility", {
    method: "POST",
    body: JSON.stringify(identity),
  });
  assert.deepEqual(await ok.json(), { compatible: true });
  assert.equal(new URL(seen[0].url).pathname, CLIENT_COMPATIBILITY_PATH);
  assert.equal(seen[0].headers["x-xmatrix-client-platform"], "chrome-extension");
  assert.equal(seen[0].headers["x-xmatrix-client-version"], "9.9.9");
  assert.equal((await call("/api/client-compatibility", { method: "POST", body: "{}" })).status, 426);
  assert.equal(seen.length, 1);
});
