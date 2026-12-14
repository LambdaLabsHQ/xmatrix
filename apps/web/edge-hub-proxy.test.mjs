import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  CHANNEL_CREATE_KEY_HEADER,
  CLIENT_COMPATIBILITY_HEADERS,
} from "@xmatrix/protocol";
import {
  RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER,
  RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER,
} from "@xmatrix/protocol/relay-v2/message-attachment";
import {
  APP_COMPATIBILITY_COOKIE,
  EDGE_HUB_PROXY_HEADER,
  FORWARDED_REQUEST_HEADERS,
  HUB_SERVICE_BINDING_NAME,
  HUB_TRANSPORT_HEADER,
  NATIVE_ACCESS_COOKIE,
  NATIVE_PROFILE_COOKIE,
  NATIVE_PROVIDER_COOKIE,
  NATIVE_REFRESH_COOKIE,
  isEdgeHubRouteAllowed,
  tryProxyEdgeHubRequest,
  tryServeEdgeClientCompatibility,
  tryServeFastNativeSession,
} from "./edge-hub-proxy.mjs";

const webDir = path.dirname(fileURLToPath(import.meta.url));
const directCorsFile = path.resolve(webDir, "../../packages/hub/src/direct-read-cors.ts");

function makeJwt(claims) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj), "utf8").toString("base64url");
  return `${b64({ alg: "ES256", typ: "JWT" })}.${b64(claims)}.sig`;
}

function makeProfileCookie(profile) {
  return Buffer.from(JSON.stringify(profile), "utf8").toString("base64url");
}

test("edge-hub-proxy allowlist stays in parity with Hub direct-read-cors DIRECT_ROUTES", () => {
  const corsSrc = fs.readFileSync(directCorsFile, "utf8");
  const edgeSrc = fs.readFileSync(path.join(webDir, "edge-hub-proxy.mjs"), "utf8");
  const extract = (src) => [...src.matchAll(/\{\s*method:\s*"([A-Z]+)",\s*path:\s*(\/[^/].*?\/u)\s*\}/gu)]
    .map((m) => `${m[1]} ${m[2]}`);
  const corsRoutes = extract(corsSrc).filter((entry) =>
    !entry.includes("me\\/diagnostics") && !entry.includes("private-r2\\/uploads\\/")
  );
  const edgeRoutes = new Set(extract(edgeSrc));
  for (const route of corsRoutes) {
    assert.ok(edgeRoutes.has(route), `edge-hub-proxy.mjs is missing direct-read-cors route: ${route}`);
  }
  assert.equal(isEdgeHubRouteAllowed("GET", "/api/spaces/s1/pages/overview/dream"), true);
  assert.equal(isEdgeHubRouteAllowed("GET", "/api/me/diagnostics"), false);
  assert.equal(isEdgeHubRouteAllowed("DELETE", "/api/channels/c1"), false);
});

test("edge-hub-proxy forwarded request headers stay in parity with @xmatrix/protocol and Hub direct-read-cors", () => {
  const corsSrc = fs.readFileSync(directCorsFile, "utf8");
  const forwarded = new Set(FORWARDED_REQUEST_HEADERS.map((name) => name.toLowerCase()));

  // Every protocol-defined header accepted by Hub direct-read-cors MUST be forwarded
  // verbatim; dropping `x-xmatrix-idempotency-key` causes POST /_hub/api/channels to
  // ignore client-planned channelCreateId and orphan the first-message POST with 404.
  const requiredProtocolHeaders = [
    "authorization",
    "content-type",
    "if-none-match",
    "range",
    "x-request-id",
    CHANNEL_CREATE_KEY_HEADER,
    RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER,
    RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER,
    ...Object.values(CLIENT_COMPATIBILITY_HEADERS),
  ];
  for (const header of requiredProtocolHeaders) {
    assert.ok(
      forwarded.has(header.toLowerCase()),
      `edge-hub-proxy.mjs FORWARDED_REQUEST_HEADERS is missing protocol header: ${header}`,
    );
  }
  assert.equal(forwarded.has("cookie"), false, "Cookie must NEVER be forwarded");

  // Guard against future literal headers added to direct-read-cors ALLOWED_HEADERS.
  const allowedBlock = corsSrc.match(/const ALLOWED_HEADERS = \[([\s\S]*?)\]\.join/u);
  assert.ok(allowedBlock, "Could not locate ALLOWED_HEADERS in packages/hub/src/direct-read-cors.ts");
  for (const match of allowedBlock[1].matchAll(/"([^"]+)"/gu)) {
    const literalHeader = match[1].toLowerCase();
    assert.ok(
      forwarded.has(literalHeader),
      `edge-hub-proxy.mjs FORWARDED_REQUEST_HEADERS is missing direct-read-cors ALLOWED_HEADERS literal: ${literalHeader}`,
    );
  }
});

test("only secret card status may use the edge read path", () => {
  assert.equal(isEdgeHubRouteAllowed("POST", "/api/secret-requests/status"), true);
  assert.equal(isEdgeHubRouteAllowed("GET", "/api/secret-requests/status"), false);
  assert.equal(isEdgeHubRouteAllowed("POST", "/api/secret-requests"), false);
  assert.equal(isEdgeHubRouteAllowed("POST", "/api/secret-requests/fulfill"), false);
});

test("tryProxyEdgeHubRequest forwards CHANNEL_CREATE_KEY_HEADER on POST /_hub/api/channels", async () => {
  const env = { XMATRIX_HUB_ORIGIN: "https://xmatrix-hub.xmatrix.sh" };
  const forwarded = [];
  const fakeFetch = async (url, init) => {
    forwarded.push({ url, method: init.method, headers: new Headers(init.headers) });
    return new Response(JSON.stringify({ channel: { id: "ch-deterministic" } }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  const createUrl = new URL("https://beta.xmatrix.sh/_hub/api/channels");
  const res = await tryProxyEdgeHubRequest(
    new Request(createUrl, {
      method: "POST",
      headers: {
        authorization: "Bearer tok-1",
        "content-type": "application/json",
        [CHANNEL_CREATE_KEY_HEADER]: "req-key-123",
        [RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER]: "sha256-abc",
        [RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER]: "state-def",
        cookie: "session=secret",
      },
      body: JSON.stringify({ spaceId: "space-1", name: "New Flow", mode: "open" }),
    }),
    createUrl,
    env,
    fakeFetch,
  );
  assert.equal(res.status, 200);
  assert.equal(forwarded.length, 1);
  assert.equal(forwarded[0].headers.get(CHANNEL_CREATE_KEY_HEADER), "req-key-123");
  assert.equal(forwarded[0].headers.get(RELAY_V2_BLOB_UPLOAD_CHECKSUM_HEADER), "sha256-abc");
  assert.equal(forwarded[0].headers.get(RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER), "state-def");
  assert.equal(forwarded[0].headers.get("cookie"), null);
});

test("tryProxyEdgeHubRequest strips Cookie, enforces Bearer auth, streams upstream, and strips Set-Cookie", async () => {
  const env = { XMATRIX_HUB_ORIGIN: "https://xmatrix-hub.xmatrix.sh" };
  const forwarded = [];
  const fakeFetch = async (url, init) => {
    forwarded.push({ url, method: init.method, headers: new Headers(init.headers), body: init.body });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "set-cookie": "should-never-leak=1; HttpOnly",
      },
    });
  };

  // Non-/_hub path returns null so normal Worker routing continues.
  const nonMatchUrl = new URL("https://xmatrix.sh/api/web-build");
  assert.equal(await tryProxyEdgeHubRequest(new Request(nonMatchUrl), nonMatchUrl, env, fakeFetch), null);

  // Missing Authorization header fails closed with 401 and proxy marker.
  const noAuthUrl = new URL("https://xmatrix.sh/_hub/api/spaces");
  const noAuthRes = await tryProxyEdgeHubRequest(
    new Request(noAuthUrl, { headers: { cookie: "session=secret" } }),
    noAuthUrl,
    env,
    fakeFetch,
  );
  assert.equal(noAuthRes.status, 401);
  assert.equal(noAuthRes.headers.get(EDGE_HUB_PROXY_HEADER), "1");
  assert.equal(forwarded.length, 0);

  // Disallowed path fails closed with 404.
  const badPathUrl = new URL("https://xmatrix.sh/_hub/api/admin/overview");
  const badPathRes = await tryProxyEdgeHubRequest(
    new Request(badPathUrl, { headers: { authorization: "Bearer tok-1" } }),
    badPathUrl,
    env,
    fakeFetch,
  );
  assert.equal(badPathRes.status, 404);
  assert.equal(forwarded.length, 0);

  // Allowed GET/POST forwards Bearer + compatibility headers, strips Cookie & Set-Cookie.
  const okUrl = new URL("https://xmatrix.sh/_hub/api/spaces/s1/pages/overview/dream?foo=1");
  const okRes = await tryProxyEdgeHubRequest(
    new Request(okUrl, {
      method: "GET",
      headers: {
        authorization: "Bearer tok-1",
        cookie: "xmatrix_native_refresh_token=super-secret",
        "x-xmatrix-client-version": "5.0.2",
        "x-unexpected-header": "ignored",
      },
    }),
    okUrl,
    env,
    fakeFetch,
  );
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get(EDGE_HUB_PROXY_HEADER), "1");
  assert.equal(okRes.headers.get("set-cookie"), null);
  assert.equal(okRes.headers.get("cache-control"), "no-store");
  assert.deepEqual(await okRes.json(), { ok: true });
  assert.equal(forwarded.length, 1);
  assert.equal(forwarded[0].url, "https://xmatrix-hub.xmatrix.sh/api/spaces/s1/pages/overview/dream?foo=1");
  assert.equal(forwarded[0].headers.get("authorization"), "Bearer tok-1");
  assert.equal(forwarded[0].headers.get("x-xmatrix-client-version"), "5.0.2");
  assert.equal(forwarded[0].headers.get("cookie"), null);
  assert.equal(forwarded[0].headers.get("x-unexpected-header"), null);
});

test("tryServeFastNativeSession answers valid unexpired native cookies at the edge with 0 Hub RTT", async () => {
  const now = 1_800_000_000;
  const validJwt = makeJwt({ sub: "user-42", exp: now + 3600 });
  const expiringJwt = makeJwt({ sub: "user-42", exp: now + 120 });
  const profile = makeProfileCookie({
    user: { id: "user-42", email: "daniel@example.com", name: "Daniel" },
    hubUrl: "https://xmatrix-hub.xmatrix.sh",
    relayUrl: "wss://xmatrix-hub.xmatrix.sh/ws/humans",
  });
  const wrongUserProfile = makeProfileCookie({
    user: { id: "user-99", email: "other@example.com", name: "Other" },
    hubUrl: "https://xmatrix-hub.xmatrix.sh",
    relayUrl: "wss://xmatrix-hub.xmatrix.sh/ws/humans",
  });

  const url = new URL("https://xmatrix.sh/api/xmatrix/native-session");
  const cookieHeader = [
    `${NATIVE_ACCESS_COOKIE}=${validJwt}`,
    `${NATIVE_REFRESH_COOKIE}=refresh-1`,
    `${NATIVE_PROVIDER_COOKIE}=better-auth`,
    `${NATIVE_PROFILE_COOKIE}=${profile}`,
  ].join("; ");

  // 1. Valid unexpired JWT + matching profile -> instant edge 200.
  const hit = tryServeFastNativeSession(new Request(url, { headers: { cookie: cookieHeader } }), url, now);
  assert.ok(hit);
  assert.equal(hit.status, 200);
  assert.equal(hit.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await hit.json(), {
    session: {
      token: validJwt,
      authProvider: "better-auth",
      user: { id: "user-42", email: "daniel@example.com", name: "Daniel" },
      hubUrl: "https://xmatrix-hub.xmatrix.sh",
      relayUrl: "wss://xmatrix-hub.xmatrix.sh/ws/humans",
    },
  });

  // 2. forceRefresh=1 bypasses edge cache so revoked tokens refresh through Hub.
  const forceUrl = new URL("https://xmatrix.sh/api/xmatrix/native-session?forceRefresh=1");
  assert.equal(tryServeFastNativeSession(new Request(forceUrl, { headers: { cookie: cookieHeader } }), forceUrl, now), null);

  // 3. Expiring JWT (<5m remaining) falls through to OpenNext refresh.
  const expiringCookies = [
    `${NATIVE_ACCESS_COOKIE}=${expiringJwt}`,
    `${NATIVE_REFRESH_COOKIE}=refresh-1`,
    `${NATIVE_PROFILE_COOKIE}=${profile}`,
  ].join("; ");
  assert.equal(tryServeFastNativeSession(new Request(url, { headers: { cookie: expiringCookies } }), url, now), null);

  // 4. Profile user.id mismatch with JWT sub fails closed and falls through.
  const mismatchCookies = [
    `${NATIVE_ACCESS_COOKIE}=${validJwt}`,
    `${NATIVE_REFRESH_COOKIE}=refresh-1`,
    `${NATIVE_PROFILE_COOKIE}=${wrongUserProfile}`,
  ].join("; ");
  assert.equal(tryServeFastNativeSession(new Request(url, { headers: { cookie: mismatchCookies } }), url, now), null);

  // 5. Missing refresh cookie returns { session: null } immediately at edge.
  const emptyRes = tryServeFastNativeSession(new Request(url), url, now);
  assert.ok(emptyRes);
  assert.deepEqual(await emptyRes.json(), { session: null });
});

test("tryProxyEdgeHubRequest uses XMATRIX_HUB Service Binding, falls back only on idempotent GET/HEAD, and never double-sends POST", async () => {
  const bindingCalls = [];
  const httpsCalls = [];
  const httpsFetch = async (url, init) => {
    httpsCalls.push({ url, method: init.method });
    return new Response(JSON.stringify({ via: "https" }), {
      status: 200,
      headers: { "content-type": "application/json", "cf-placement": "remote-SIN" },
    });
  };

  // 1. Service Binding succeeds and emits transport + segmented Server-Timing.
  const okEnv = {
    XMATRIX_HUB_ORIGIN: "https://xmatrix-hub.xmatrix.sh",
    [HUB_SERVICE_BINDING_NAME]: {
      async fetch(url, init) {
        bindingCalls.push({ url, method: init.method });
        return new Response(JSON.stringify({ via: "sb" }), {
          status: 200,
          headers: { "content-type": "application/json", "cf-placement": "remote-SIN" },
        });
      },
    },
  };
  const getUrl = new URL("https://beta.xmatrix.page/_hub/api/spaces");
  const okRes = await tryProxyEdgeHubRequest(
    new Request(getUrl, { method: "GET", headers: { authorization: "Bearer tok-1" } }),
    getUrl,
    okEnv,
    httpsFetch,
  );
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get(HUB_TRANSPORT_HEADER), "service-binding");
  assert.match(okRes.headers.get("server-timing") || "", /edge-hub;dur=\d+, hub-hop;desc="service-binding:remote-SIN";dur=\d+/u);
  assert.equal(bindingCalls.length, 1);
  assert.equal(httpsCalls.length, 0);

  // 2. Service Binding transport throw falls back to HTTPS for idempotent GET.
  const failingEnv = {
    XMATRIX_HUB_ORIGIN: "https://xmatrix-hub.xmatrix.sh",
    [HUB_SERVICE_BINDING_NAME]: {
      async fetch() {
        throw new Error("service binding unreachable");
      },
    },
  };
  const fallbackRes = await tryProxyEdgeHubRequest(
    new Request(getUrl, { method: "GET", headers: { authorization: "Bearer tok-1" } }),
    getUrl,
    failingEnv,
    httpsFetch,
  );
  assert.equal(fallbackRes.status, 200);
  assert.equal(fallbackRes.headers.get(HUB_TRANSPORT_HEADER), "https-fallback");
  assert.equal(httpsCalls.length, 1);

  // 3. Non-idempotent POST never double-sends to HTTPS on Service Binding throw.
  const postUrl = new URL("https://beta.xmatrix.page/_hub/api/channels/ch-1/messages");
  await assert.rejects(
    () => tryProxyEdgeHubRequest(
      new Request(postUrl, {
        method: "POST",
        headers: { authorization: "Bearer tok-1", "content-type": "application/json" },
        body: JSON.stringify({ body: "hi" }),
      }),
      postUrl,
      failingEnv,
      httpsFetch,
    ),
    /service binding unreachable/u,
  );
  assert.equal(httpsCalls.length, 1);
});

test("tryServeEdgeClientCompatibility proxies valid app checks via Service Binding, sets/clears cookie, and falls through on invalid payloads", async () => {
  const bindingCalls = [];
  const env = {
    XMATRIX_HUB_ORIGIN: "https://xmatrix-hub.xmatrix.sh",
    [HUB_SERVICE_BINDING_NAME]: {
      async fetch(url, init) {
        bindingCalls.push({ url, method: init.method, headers: new Headers(init.headers) });
        const proto = new Headers(init.headers).get("x-xmatrix-client-protocol");
        const compatible = proto === "2";
        return new Response(JSON.stringify({ compatible, code: compatible ? "compatible" : "client_upgrade_required" }), {
          status: compatible ? 200 : 426,
          headers: { "content-type": "application/json", "cf-placement": "remote-SIN" },
        });
      },
    },
  };

  // 1. Valid compatible app identity hits Service Binding and sets HttpOnly cookie.
  const compatUrl = new URL("https://beta.xmatrix.page/api/client-compatibility");
  const okRes = await tryServeEdgeClientCompatibility(
    new Request(compatUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ component: "app", version: "5.1.9", protocolVersion: 2, platform: "macos" }),
    }),
    compatUrl,
    env,
  );
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get(HUB_TRANSPORT_HEADER), "service-binding");
  assert.match(okRes.headers.get("server-timing") || "", /edge-compat;dur=\d+, hub-hop;desc="service-binding:remote-SIN";dur=\d+/u);
  const setCookie = okRes.headers.get("set-cookie") || "";
  assert.match(setCookie, new RegExp(`^${APP_COMPATIBILITY_COOKIE}=`, "u"));
  assert.match(setCookie, /Max-Age=604800/u);
  assert.equal(decodeURIComponent(setCookie.split(";")[0].split("=")[1]), "app|5.1.9|2|macos");
  assert.equal(bindingCalls[0].url, "https://xmatrix-hub.xmatrix.sh/api/client-compatibility");
  assert.equal(bindingCalls[0].headers.get("x-xmatrix-client-version"), "5.1.9");

  // 2. Hub 426 clears admission cookie without bypassing compatibility check.
  const oldRes = await tryServeEdgeClientCompatibility(
    new Request(compatUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ component: "app", version: "5.1.9", protocolVersion: 1 }),
    }),
    compatUrl,
    env,
  );
  assert.equal(oldRes.status, 426);
  assert.match(oldRes.headers.get("set-cookie") || "", /Max-Age=0/u);

  // 3. Invalid / non-app payloads return null without consuming the original request body.
  const badReq = new Request(compatUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ component: "cli", version: "5.1.8", protocolVersion: 2 }),
  });
  assert.equal(await tryServeEdgeClientCompatibility(badReq, compatUrl, env), null);
  assert.deepEqual(await badReq.json(), { component: "cli", version: "5.1.8", protocolVersion: 2 });

  // 4. Upstream failure returns 503 retryable compatibility_check_unavailable.
  const downEnv = {
    XMATRIX_HUB_ORIGIN: "https://xmatrix-hub.xmatrix.sh",
    [HUB_SERVICE_BINDING_NAME]: { async fetch() { throw new Error("down"); } },
  };
  const downRes = await tryServeEdgeClientCompatibility(
    new Request(compatUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ component: "app", version: "5.1.9", protocolVersion: 2 }),
    }),
    compatUrl,
    downEnv,
    async () => { throw new Error("https also down"); },
  );
  assert.equal(downRes.status, 503);
  assert.equal((await downRes.json()).code, "compatibility_check_unavailable");
});
