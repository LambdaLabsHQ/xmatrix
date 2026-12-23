import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";

// Isolate from pooled tests that warm module-level R2 pointer caches in release-download.mjs.
before(() => {});
import { CLIENT_COMPATIBILITY_POLICY, HUB_ROUTES, WEB_PROXY_ROUTES } from "@xmatrix/protocol";
import {
  APP_COMPATIBILITY_COOKIE,
  NATIVE_ACCESS_COOKIE,
  NATIVE_PROFILE_COOKIE,
  NATIVE_PROVIDER_COOKIE,
  NATIVE_REFRESH_COOKIE,
} from "../edge-hub-proxy.mjs";
import { isSitePath } from "../site-host.mjs";
import { isImmutableStaticAssetPath } from "../worker-runtime.mjs";
import { createNativeWebWorker, handleWorkerApiRequest } from "./api-router.mjs";
import { serializeAppCompatibilityCookie } from "./api/client-compatibility.mjs";
import { encodeNativeSessionProfile } from "./api/native-session-core.mjs";
import { XMATRIX_PROXY_ROUTE_PATTERNS } from "./api/xmatrix-routes.mjs";
import { tryHandleWorkerMiddleware } from "./middleware.mjs";
import {
  applyQueuedWorkerSetCookies,
  getWorkerEnv,
  getWorkerExecutionContext,
  getWorkerRequestContext,
  getWorkerRequestCookies,
  getWorkerRequestHeaders,
  queueWorkerSetCookie,
  runWithWorkerRequestContext,
} from "./request-context.mjs";
import { renderPublicSitemapXml, renderRobotsTxt, renderSitemapXml, tryServePublicSitemap, tryServeRobotsOrSitemap } from "./robots-sitemap.mjs";
import { applySecurityHeaders, buildContentSecurityPolicy } from "./security-headers.mjs";
import {
  ALTERNATIVE_BASE_PATHS,
  ALTERNATIVE_SLUGS,
  ENGLISH_ONLY_SITE_PATHS,
  GUIDE_BASE_PATHS,
  LEGACY_ALTERNATIVE_REDIRECTS,
  SITE_LOCALE_IDS,
  localizedSitePath,
} from "./site-manifest.mjs";

function makeJwt(payload) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}.sig`;
}

const VALID_COMPAT_COOKIE = serializeAppCompatibilityCookie({
  component: "app",
  version: CLIENT_COMPATIBILITY_POLICY.minimumVersions.app,
  protocolVersion: CLIENT_COMPATIBILITY_POLICY.protocolVersion,
  platform: "web",
});

test("WorkerRequestContext isolates concurrent async requests and flushes queued Set-Cookie headers", async () => {
  const [r1, r2] = await Promise.all([
    runWithWorkerRequestContext(
      {
        request: new Request("https://xmatrix.page/a", { headers: { cookie: "a=1; b=hello%20world", "x-req": "one" } }),
        env: { XMATRIX_HUB_ORIGIN: "https://hub-1.example" },
        ctx: { waitUntil() {} },
      },
      async () => {
        await new Promise((r) => setTimeout(r, 10));
        assert.equal(getWorkerRequestHeaders()?.get("x-req"), "one");
        assert.equal(getWorkerEnv()?.XMATRIX_HUB_ORIGIN, "https://hub-1.example");
        assert.equal(getWorkerRequestCookies().get("b"), "hello world");
        assert.equal(typeof getWorkerExecutionContext()?.waitUntil, "function");
        queueWorkerSetCookie("session", "tok-1", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 });
        return applyQueuedWorkerSetCookies(Response.json({ id: getWorkerRequestContext()?.url.pathname }));
      },
    ),
    runWithWorkerRequestContext(
      {
        request: new Request("https://xmatrix.page/b", { headers: { cookie: "a=2", "x-req": "two" } }),
        env: { XMATRIX_HUB_ORIGIN: "https://hub-2.example" },
        ctx: { waitUntil() {} },
      },
      async () => {
        assert.equal(getWorkerRequestHeaders()?.get("x-req"), "two");
        assert.equal(getWorkerEnv()?.XMATRIX_HUB_ORIGIN, "https://hub-2.example");
        assert.equal(getWorkerRequestCookies().get("a"), "2");
        return applyQueuedWorkerSetCookies(Response.json({ id: getWorkerRequestContext()?.url.pathname }));
      },
    ),
  ]);

  assert.deepEqual(await r1.json(), { id: "/a" });
  assert.match(r1.headers.get("set-cookie") ?? "", /session=tok-1; Path=\/; Max-Age=60; HttpOnly; Secure; SameSite=Lax/u);
  assert.deepEqual(await r2.json(), { id: "/b" });
  assert.equal(r2.headers.get("set-cookie"), null);
});

test("security headers include CSP, beta noindex, /connect/* no-store, and product-media sandbox", () => {
  const prodEnv = {
    XMATRIX_AUTH_ORIGIN: "https://auth.xmatrix.page",
    XMATRIX_CLIENT_HUB_ORIGIN: "https://hub.xmatrix.page",
    XMATRIX_LEGACY_HUB_ORIGINS: "https://xmatrix-hub.xmatrix.sh",
    XMATRIX_SENTRY_DSN: "https://key@o123.ingest.sentry.io/456",
  };
  const csp = buildContentSecurityPolicy(prodEnv);
  assert.match(csp, /connect-src[^;]*https:\/\/auth\.xmatrix\.page/u);
  assert.match(csp, /connect-src[^;]*wss:\/\/auth\.xmatrix\.page/u);
  assert.match(csp, /connect-src[^;]*https:\/\/hub\.xmatrix\.page/u);
  assert.match(csp, /connect-src[^;]*https:\/\/o123\.ingest\.sentry\.io/u);
  assert.match(csp, /img-src[^;]*https:\/\/xmatrix-hub\.xmatrix\.sh\/api\/avatars\//u);
  assert.match(csp, /upgrade-insecure-requests/u);
  assert.doesNotMatch(csp, /'unsafe-eval'/u);

  const normal = applySecurityHeaders(new Response("ok"), "/", prodEnv);
  assert.equal(normal.headers.get("x-frame-options"), "DENY");
  assert.equal(normal.headers.get("x-content-type-options"), "nosniff");
  assert.equal(normal.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.equal(normal.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains; preload");
  assert.equal(normal.headers.get("x-robots-tag"), null);

  for (const noindexPath of ["/app", "/app/space-1", "/login", "/account/delete", "/billing", "/console", "/oauth/authorize"]) {
    const res = applySecurityHeaders(new Response("ok"), noindexPath, prodEnv);
    assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow", noindexPath);
  }
  assert.equal(applySecurityHeaders(new Response("ok"), "/releases/5.1.29", prodEnv).headers.get("x-robots-tag"), null);
  assert.equal(
    applySecurityHeaders(new Response("ok"), "/releases/5.1.29-beta.9", prodEnv).headers.get("x-robots-tag"),
    "noindex, follow",
  );

  const beta = applySecurityHeaders(new Response("ok"), "/", { ...prodEnv, XMATRIX_WEB_CHANNEL: "beta" });
  assert.equal(beta.headers.get("x-robots-tag"), "noindex, nofollow");

  const connect = applySecurityHeaders(new Response("ok"), "/connect/sentry", prodEnv);
  assert.equal(connect.headers.get("referrer-policy"), "no-referrer");
  assert.equal(connect.headers.get("cache-control"), "private, no-store");

  const media = applySecurityHeaders(
    new Response("bin", { headers: { "content-security-policy": "default-src 'self'" } }),
    "/api/xmatrix/relay-v2/message-attachments/product-media/stream",
    prodEnv,
  );
  assert.equal(media.headers.get("content-security-policy"), "default-src 'none'; sandbox");
  assert.equal(media.headers.get("referrer-policy"), "no-referrer");
});

test("robots.txt and sitemap.xml match canonical site policy and stay in parity with site-host and source files", async () => {
  const stableRobots = renderRobotsTxt({ XMATRIX_SITE_ORIGIN: "https://xmatrix.page" });
  assert.match(stableRobots, /User-Agent: Amazonbot/u);
  assert.match(stableRobots, /User-Agent: Bytespider/u);
  assert.match(stableRobots, /User-Agent: TikTokSpider/u);
  assert.match(stableRobots, /Sitemap: https:\/\/xmatrix\.page\/sitemap\.xml/u);
  assert.match(stableRobots, /Sitemap: https:\/\/xmatrix\.page\/public-sitemap\.xml/u);
  assert.match(stableRobots, /Sitemap: https:\/\/xmatrix\.page\/models\/sitemap\.xml/u);
  assert.doesNotMatch(stableRobots, /GPTBot|ClaudeBot/u);

  const betaRobots = renderRobotsTxt({ XMATRIX_WEB_CHANNEL: "beta" });
  assert.equal(betaRobots, "User-Agent: *\nDisallow: /\n");

  const publicXml = renderPublicSitemapXml(
    [
      { kind: "page", publicId: "k8x4m2n9q7p2", canonicalSegment: "delaware-llc-k8x4m2n9q7p2", publishedAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-20T09:00:00.000Z" },
      { kind: "channel", publicId: "a1b2c3d4e5f6", canonicalSegment: "a1b2c3d4e5f6", publishedAt: "2026-12-18T00:00:00.000Z", updatedAt: "2026-12-19T12:00:00.000Z" },
    ],
    { XMATRIX_SITE_ORIGIN: "https://xmatrix.page" },
  );
  assert.match(publicXml, /<loc>https:\/\/xmatrix\.page\/p\/delaware-llc-k8x4m2n9q7p2<\/loc>/u);
  assert.match(publicXml, /<loc>https:\/\/xmatrix\.page\/f\/a1b2c3d4e5f6<\/loc>/u);
  assert.equal(
    (await tryServePublicSitemap(
      new Request("https://beta.xmatrix.page/public-sitemap.xml"),
      new URL("https://beta.xmatrix.page/public-sitemap.xml"),
      { XMATRIX_WEB_CHANNEL: "beta" },
    ))?.status,
    404,
  );

  const xml = renderSitemapXml({ XMATRIX_SITE_ORIGIN: "https://xmatrix.page", XMATRIX_SITEMAP_LASTMOD: "2026-12-20" });
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/u);
  assert.match(xml, /<lastmod>2026-12-20T00:00:00\.000Z<\/lastmod>/u);
  assert.match(xml, /<loc>https:\/\/xmatrix\.page\/<\/loc>/u);
  assert.match(xml, /<loc>https:\/\/xmatrix\.page\/zh\/docs\/syntax<\/loc>/u);
  assert.match(xml, /<loc>https:\/\/xmatrix\.page\/raft-alternatives<\/loc>/u);
  assert.match(xml, /<loc>https:\/\/xmatrix\.page\/privacy<\/loc>/u);
  assert.match(xml, /hreflang="zh-CN"/u);
  assert.match(xml, /<xhtml:link rel="alternate" hreflang="x-default" href="https:\/\/xmatrix\.page\/" \/>/u);
  assert.match(xml, /<xhtml:link rel="alternate" hreflang="x-default" href="https:\/\/xmatrix\.page\/docs\/syntax" \/>/u);

  // Every sitemap URL must stay on the site origin (never redirected away by site-host.mjs).
  for (const basePath of ["/", "/download", "/support", ...ALTERNATIVE_BASE_PATHS, ...GUIDE_BASE_PATHS]) {
    for (const locale of SITE_LOCALE_IDS) {
      assert.equal(isSitePath(localizedSitePath(locale, basePath)), true, `${locale}:${basePath}`);
    }
  }
  for (const path of ENGLISH_ONLY_SITE_PATHS) {
    assert.equal(isSitePath(path), true, path);
  }

  // Parity with source alternatives & guide manifests.
  const guideSrc = readFileSync(new URL("../src/lib/docs/guide.ts", import.meta.url), "utf8");
  for (const basePath of GUIDE_BASE_PATHS) {
    const fileKey = basePath === "/docs" ? "index" : basePath.slice("/docs/".length);
    assert.match(guideSrc, new RegExp(`\\["${fileKey}"`, "u"), `guide.ts must contain ${fileKey}`);
  }
  const altSource = readFileSync(new URL("../mbt/site_content_models/site_content.mbt", import.meta.url), "utf8");
  const discoveredSlugs = [];
  for (const match of altSource.matchAll(/^\s*#\|\s*"slug":\s*"([^"]+)"/gmu)) {
    discoveredSlugs.push(match[1]);
  }
  assert.deepEqual([...ALTERNATIVE_SLUGS].sort(), [...discoveredSlugs].sort());

  // HTTP handler checks
  const robotsRes = tryServeRobotsOrSitemap(
    new Request("https://xmatrix.page/robots.txt"),
    new URL("https://xmatrix.page/robots.txt"),
    { XMATRIX_SITE_ORIGIN: "https://xmatrix.page" },
  );
  assert.equal(robotsRes?.status, 200);
  assert.match(robotsRes.headers.get("content-type") ?? "", /text\/plain/u);

  const sitemapHead = tryServeRobotsOrSitemap(
    new Request("https://xmatrix.page/sitemap.xml", { method: "HEAD" }),
    new URL("https://xmatrix.page/sitemap.xml"),
    { XMATRIX_SITE_ORIGIN: "https://xmatrix.page" },
  );
  assert.equal(sitemapHead?.status, 200);
  assert.equal(await sitemapHead.text(), "");
  assert.match(sitemapHead.headers.get("content-type") ?? "", /application\/xml/u);
});

test("external middleware blocks internal render prefixes, redirects retired competitor slugs, and leaves public/app URLs untouched", () => {
  for (const blocked of ["/loc", "/loc/zh", "/alternatives", "/alternatives/raft", "/zh/alternatives", "/ja/alternatives/raft"]) {
    const res = tryHandleWorkerMiddleware(new Request(`https://xmatrix.page${blocked}`), new URL(`https://xmatrix.page${blocked}`));
    assert.equal(res?.status, 404, blocked);
  }

  for (const [slug, target] of Object.entries(LEGACY_ALTERNATIVE_REDIRECTS)) {
    const enRes = tryHandleWorkerMiddleware(
      new Request(`https://xmatrix.page/${slug}?utm=1`),
      new URL(`https://xmatrix.page/${slug}?utm=1`),
    );
    assert.equal(enRes?.status, 308, slug);
    assert.equal(enRes.headers.get("location"), `https://xmatrix.page${target}?utm=1`);

    const zhRes = tryHandleWorkerMiddleware(
      new Request(`https://xmatrix.page/zh/${slug}?utm=1`),
      new URL(`https://xmatrix.page/zh/${slug}?utm=1`),
    );
    assert.equal(zhRes?.status, 308, `zh/${slug}`);
    assert.equal(zhRes.headers.get("location"), `https://xmatrix.page/zh${target}?utm=1`);
  }

  // Original URLs for Astro and Vite SPA must pass through unmodified (null).
  for (const passthrough of ["/", "/zh", "/zh/docs", "/zh/docs/syntax", "/raft-alternatives", "/app", "/app/space-1/channels/c-1", "/p/space-1/page-1"]) {
    const res = tryHandleWorkerMiddleware(
      new Request(`https://xmatrix.page${passthrough}`),
      new URL(`https://xmatrix.page${passthrough}`),
    );
    assert.equal(res, null, passthrough);
  }
});

test("xmatrix-routes.mjs maintains 100% route pattern parity with src/lib/xmatrix-proxy-routes.ts and covers WEB_PROXY_ROUTES", async () => {
  const registrySource = readFileSync(new URL("../src/lib/xmatrix-proxy-routes.ts", import.meta.url), "utf8");
  const registryPatterns = [...registrySource.matchAll(/^\s*\["([^"]+)",/gmu)].map((m) => m[1]);
  assert.ok(registryPatterns.length > 100, "expected full route table");
  assert.deepEqual([...XMATRIX_PROXY_ROUTE_PATTERNS], registryPatterns);

  // Every protocol WEB_PROXY_ROUTES builder must resolve to a registered native Worker API route (never 404).
  const env = {
    XMATRIX_HUB_ORIGIN: "https://hub.example",
    XMATRIX_HUB: { fetch: async () => Response.json({ ok: true }) },
  };
  const missing = [];
  for (const [name, build] of Object.entries(WEB_PROXY_ROUTES)) {
    const rawPath = typeof build === "function"
      ? build(...Array.from({ length: build.length }, (_, i) => `arg${i}`))
      : build;
    const pathname = name === "native_auth" || name === "browser_auth" ? `${rawPath}/get-session` : rawPath;
    const req = new Request(`https://xmatrix.page${pathname}`, {
      headers: { cookie: `${APP_COMPATIBILITY_COOKIE}=${encodeURIComponent(VALID_COMPAT_COOKIE)}` },
    });
    const res = await runWithWorkerRequestContext(
      { request: req, env, ctx: { waitUntil() {} } },
      () => handleWorkerApiRequest(req, new URL(req.url), env),
    );
    if (!res || res.status === 404) missing.push([name, pathname, res?.status]);
  }
  assert.deepEqual(missing, []);
});

test("native API router handles misc, compatibility, defects, avatar, uploads, native-session, native-auth, and xmatrix proxy routes", async () => {
  const env = {
    XMATRIX_HUB_ORIGIN: "https://hub.example",
    XMATRIX_WEB_BUILD_ID: "abcdef1234567890",
    XMATRIX_RELEASE_VERSION: "4.20.0",
  };

  // 1. /api/web-build
  const webBuild = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/web-build"),
    new URL("https://xmatrix.page/api/web-build"),
    env,
  );
  assert.equal(webBuild?.status, 200);
  assert.deepEqual(await webBuild.json(), { buildId: "abcdef1234567890", version: "4.20.0" });

  // 2. /api/apps/github/setup & /api/cli/install
  const ghSetup = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/apps/github/setup?installation_id=42&setup_action=install"),
    new URL("https://xmatrix.page/api/apps/github/setup?installation_id=42&setup_action=install"),
    env,
  );
  assert.equal(ghSetup?.status, 302);
  assert.equal(ghSetup.headers.get("location"), "https://hub.example/api/apps/github/setup?installation_id=42&setup_action=install");

  const cliInstall = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/cli/install"),
    new URL("https://xmatrix.page/api/cli/install"),
    env,
  );
  assert.equal(cliInstall?.status, 302);
  assert.equal(cliInstall.headers.get("location"), "https://xmatrix.page/docs");
  assert.equal(cliInstall.headers.get("cache-control"), "no-store");

  // 3. /api/client-compatibility invalid payload -> 426
  const badCompat = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/client-compatibility", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ component: "cli", version: "0.0.1" }),
    }),
    new URL("https://xmatrix.page/api/client-compatibility"),
    env,
  );
  assert.equal(badCompat?.status, 426);

  // 4. /api/client-defects cross-origin -> 403, valid -> 202 with waitUntil
  const crossDefect = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/client-defects", {
      method: "POST",
      headers: { origin: "https://evil.example" },
      body: "{}",
    }),
    new URL("https://xmatrix.page/api/client-defects"),
    env,
  );
  assert.equal(crossDefect?.status, 403);

  const waited = [];
  const reported = [];
  const okDefect = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/client-defects", {
      method: "POST",
      headers: { origin: "https://xmatrix.page", "content-type": "application/json" },
      body: JSON.stringify({
        action: "Couldn't attach the file",
        name: "TypeError",
        code: "upload_failed",
        stack: "    at render (https://xmatrix.page/assets/app.js:1:2)",
      }),
    }),
    new URL("https://xmatrix.page/api/client-defects"),
    env,
    { waitUntil: (p) => waited.push(p) },
    {
      reporting: {
        reportError(err, meta) {
          reported.push({ name: err.name, operation: meta.operation });
          return "ref-123";
        },
        sendErrorReports: async () => {},
      },
    },
  );
  assert.equal(okDefect?.status, 202);
  assert.deepEqual(await okDefect.json(), { reference: "ref-123" });
  assert.equal(waited.length, 1);
  assert.equal(reported[0]?.operation, "browser: Couldn't attach the file");

  // 5. /api/xmatrix/avatar rejects disallowed host & SVG, proxies allowed PNG
  const badHostAvatar = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/xmatrix/avatar?url=https://evil.example/a.png"),
    new URL("https://xmatrix.page/api/xmatrix/avatar?url=https://evil.example/a.png"),
    env,
  );
  assert.equal(badHostAvatar?.status, 400);

  const goodAvatar = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/xmatrix/avatar?url=https://lh3.googleusercontent.com/a/123"),
    new URL("https://xmatrix.page/api/xmatrix/avatar?url=https://lh3.googleusercontent.com/a/123"),
    env,
    {},
    {
      fetch: async () => new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { "content-type": "image/png", "content-length": "3" },
      }),
    },
  );
  assert.equal(goodAvatar?.status, 200);
  assert.equal(goodAvatar.headers.get("content-type"), "image/png");

  // 6. /api/xmatrix/native-session rejects cross-site/non-JSON writes; same-origin POST -> sets cookies; GET -> reads cached profile; DELETE -> revokes & clears
  const futureExp = Math.floor(Date.now() / 1000) + 3600;
  const jwt = makeJwt({ sub: "user-1", exp: futureExp });
  const authPayload = {
    token: jwt,
    refreshToken: "refresh-1",
    authProvider: "better-auth",
    user: { id: "user-1", email: "a@example.com", name: "Alice" },
    hubUrl: "https://hub.example",
    relayUrl: "wss://hub.example/ws",
  };
  for (const [label, headers] of [
    ["foreign origin", { origin: "https://evil.example", "content-type": "application/json" }],
    ["missing origin", { "content-type": "application/json" }],
  ]) {
    const refused = await handleWorkerApiRequest(
      new Request("https://xmatrix.page/api/xmatrix/native-session", {
        method: "POST",
        headers,
        body: JSON.stringify(authPayload),
      }),
      new URL("https://xmatrix.page/api/xmatrix/native-session"),
      env,
    );
    assert.equal(refused?.status, 403, `POST native-session must reject ${label}`);
    assert.deepEqual(refused?.headers.getSetCookie(), [], `POST native-session must not set cookies on ${label}`);
  }
  const wrongMediaType = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/xmatrix/native-session", {
      method: "POST",
      headers: { origin: "https://xmatrix.page", "content-type": "text/plain" },
      body: JSON.stringify(authPayload),
    }),
    new URL("https://xmatrix.page/api/xmatrix/native-session"),
    env,
  );
  assert.equal(wrongMediaType?.status, 415);
  assert.deepEqual(wrongMediaType?.headers.getSetCookie(), []);

  const badUrlSession = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/xmatrix/native-session", {
      method: "POST",
      headers: { origin: "https://xmatrix.page", "content-type": "application/json" },
      body: JSON.stringify({ ...authPayload, hubUrl: "javascript:alert(1)" }),
    }),
    new URL("https://xmatrix.page/api/xmatrix/native-session"),
    env,
  );
  assert.equal(badUrlSession?.status, 400);
  assert.deepEqual(badUrlSession?.headers.getSetCookie(), []);

  const postSession = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/xmatrix/native-session", {
      method: "POST",
      headers: { origin: "https://xmatrix.page", "content-type": "application/json" },
      body: JSON.stringify(authPayload),
    }),
    new URL("https://xmatrix.page/api/xmatrix/native-session"),
    env,
  );
  assert.equal(postSession?.status, 200);
  assert.equal((await postSession.json()).session.token, jwt);
  assert.ok(postSession.headers.getSetCookie().some((c) => c.startsWith(`${NATIVE_REFRESH_COOKIE}=`)));

  const refusedDelete = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/xmatrix/native-session", {
      method: "DELETE",
      headers: {
        origin: "https://evil.example",
        cookie: `${NATIVE_REFRESH_COOKIE}=refresh-1`,
      },
    }),
    new URL("https://xmatrix.page/api/xmatrix/native-session"),
    env,
    {},
    { fetch: async () => assert.fail("cross-site DELETE must not reach Hub") },
  );
  assert.equal(refusedDelete?.status, 403);
  assert.deepEqual(refusedDelete?.headers.getSetCookie(), []);

  let revokedToken = null;
  const okDelete = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/xmatrix/native-session", {
      method: "DELETE",
      headers: {
        origin: "https://xmatrix.page",
        cookie: `${NATIVE_REFRESH_COOKIE}=refresh-1`,
      },
    }),
    new URL("https://xmatrix.page/api/xmatrix/native-session"),
    env,
    {},
    {
      fetch: async (_target, init) => {
        revokedToken = JSON.parse(init.body).refreshToken;
        return Response.json({ ok: true });
      },
    },
  );
  assert.equal(okDelete?.status, 200);
  assert.equal(revokedToken, "refresh-1");
  assert.ok(okDelete.headers.getSetCookie().some((c) => c.startsWith(`${NATIVE_REFRESH_COOKIE}=;`) && /max-age=0/iu.test(c)));

  const profileVal = encodeNativeSessionProfile({
    user: authPayload.user,
    hubUrl: authPayload.hubUrl,
    relayUrl: authPayload.relayUrl,
  });
  const getSession = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/xmatrix/native-session", {
      headers: {
        cookie: [
          `${NATIVE_ACCESS_COOKIE}=${jwt}`,
          `${NATIVE_REFRESH_COOKIE}=refresh-1`,
          `${NATIVE_PROVIDER_COOKIE}=better-auth`,
          `${NATIVE_PROFILE_COOKIE}=${profileVal}`,
        ].join("; "),
      },
    }),
    new URL("https://xmatrix.page/api/xmatrix/native-session"),
    env,
  );
  assert.equal(getSession?.status, 200);
  assert.equal((await getSession.json()).session.user.email, "a@example.com");

  // 7. /api/xmatrix/native-auth/* enforces origin on writes and projects allowlisted fields only
  const crossAuth = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/xmatrix/native-auth/sign-out", {
      method: "POST",
      headers: { origin: "https://evil.example" },
      body: "{}",
    }),
    new URL("https://xmatrix.page/api/xmatrix/native-auth/sign-out"),
    env,
  );
  assert.equal(crossAuth?.status, 403);

  const okNativeAuth = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/xmatrix/native-auth/two-factor/disable", {
      method: "POST",
      headers: {
        origin: "https://xmatrix.page",
        cookie: `${NATIVE_REFRESH_COOKIE}=refresh-1`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ password: "pw" }),
    }),
    new URL("https://xmatrix.page/api/xmatrix/native-auth/two-factor/disable"),
    env,
    {},
    {
      fetch: async () => new Response(JSON.stringify({ status: true, secretToken: "leaked" }), {
        status: 200,
        headers: { "content-type": "application/json", "set-auth-token": "rotated-tok.sig" },
      }),
    },
  );
  assert.equal(okNativeAuth?.status, 200);
  assert.deepEqual(await okNativeAuth.json(), { status: true });
  assert.ok(okNativeAuth.headers.getSetCookie().some((c) => c.startsWith(`${NATIVE_REFRESH_COOKIE}=rotated-tok;`)));

  // 8. /api/xmatrix/relay-v2/private-r2/uploads validates partNumber and proxies PUT
  const badPart = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/xmatrix/relay-v2/private-r2/uploads/int-1/multipart/parts/0/scope/sc-1", {
      method: "PUT",
      body: "abc",
    }),
    new URL("https://xmatrix.page/api/xmatrix/relay-v2/private-r2/uploads/int-1/multipart/parts/0/scope/sc-1"),
    env,
  );
  assert.equal(badPart?.status, 400);

  // 9. /api/xmatrix/* proxy with app compatibility cookie & Service Binding + proactive session refresh
  const expiredJwt = makeJwt({ sub: "user-1", exp: Math.floor(Date.now() / 1000) - 60 });
  const hubCalls = [];
  const hubEnv = {
    ...env,
    XMATRIX_HUB: {
      async fetch(targetUrl, init) {
        hubCalls.push({ url: String(targetUrl), method: init?.method, auth: new Headers(init?.headers).get("authorization") });
        if (String(targetUrl).endsWith(HUB_ROUTES.refresh)) {
          return Response.json(authPayload);
        }
        return Response.json({ ok: true });
      },
    },
  };
  const proxyReq = new Request("https://xmatrix.page/api/xmatrix/spaces", {
    headers: {
      cookie: [
        `${APP_COMPATIBILITY_COOKIE}=${encodeURIComponent(VALID_COMPAT_COOKIE)}`,
        `${NATIVE_ACCESS_COOKIE}=${expiredJwt}`,
        `${NATIVE_REFRESH_COOKIE}=refresh-old`,
      ].join("; "),
    },
  });
  const proxyRes = await runWithWorkerRequestContext(
    { request: proxyReq, env: hubEnv, ctx: { waitUntil() {} } },
    async () => {
      const res = await handleWorkerApiRequest(proxyReq, new URL(proxyReq.url), hubEnv);
      return applyQueuedWorkerSetCookies(res);
    },
  );
  assert.equal(proxyRes.status, 200);
  assert.deepEqual(await proxyRes.json(), { ok: true });
  assert.equal(hubCalls.length, 2);
  assert.equal(hubCalls[1]?.auth, `Bearer ${jwt}`);
  assert.ok(proxyRes.headers.getSetCookie().some((c) => c.startsWith(`${NATIVE_ACCESS_COOKIE}=`)));

  // 10. Unknown /api/* fails closed with 404
  const unknownApi = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/does-not-exist"),
    new URL("https://xmatrix.page/api/does-not-exist"),
    env,
  );
  assert.equal(unknownApi?.status, 404);
});

test("native Worker release routes serve manifests and assets from R2 directly", async () => {
  const objects = new Map();
  const addPointer = (component, channel, version, files) => {
    const prefix = `releases/${component}-v${version}`;
    const entries = files.map(([name, content]) => {
      const key = `${prefix}/${name}`;
      objects.set(key, content);
      return {
        name,
        key,
        size: Buffer.byteLength(content),
        contentType: "application/octet-stream",
        sha256: createHash("sha256").update(content).digest("hex"),
      };
    });
    objects.set(`channels/${component}/${channel}.json`, JSON.stringify({
      schemaVersion: 1,
      component,
      channel,
      releaseTag: `${component}-v${version}`,
      prefix,
      files: entries,
      commitSha: "b".repeat(40),
      runId: "99",
      publishedAt: "2026-12-10T00:00:00Z",
    }));
  };
  addPointer("cli", "stable", "4.2.0", [["xmatrix-linux-x64", "cli-bin"]]);
  addPointer("desktop", "stable", "4.2.0", [["latest-mac.yml", "version: 4.2.0\n"], ["xMatrix-4.2.0-arm64.dmg", "dmg-bytes"]]);
  addPointer("android", "stable", "4.2.0", [["xmatrix.apk", "apk-bytes"]]);

  const env = {
    XMATRIX_RELEASE_VERSION: "4.2.0",
    RELEASE_ASSETS: {
      async get(key) {
        const content = objects.get(key);
        if (content === undefined) return null;
        return {
          body: new Response(content).body,
          size: Buffer.byteLength(content),
          httpEtag: '"r2-etag"',
          writeHttpMetadata(headers) {
            headers.set("content-type", "application/octet-stream");
          },
        };
      },
    },
  };

  const agg = await handleWorkerApiRequest(
    new Request("https://xmatrix.page/api/releases/latest"),
    new URL("https://xmatrix.page/api/releases/latest"),
    env,
  );
  assert.equal(agg?.status, 200);
  const aggJson = await agg.json();
  assert.equal(aggJson.trainVersion, "4.2.0");
  assert.equal(aggJson.releases.cli.version, "4.2.0");
  assert.equal(aggJson.releases.desktop.version, "4.2.0");
  assert.equal(aggJson.releases.android.version, "4.2.0");
});

test("createNativeWebWorker passes original URL and live WorkerRequestContext to fallbackHandler, and caches Vite/Astro assets immutably", async () => {
  const seenInFallback = [];
  const worker = createNativeWebWorker({
    fallbackHandler: {
      async fetch(request, env, ctx) {
        seenInFallback.push({
          pathname: new URL(request.url).pathname,
          headerFromContext: getWorkerRequestHeaders()?.get("x-trace"),
          bindingFromContext: getWorkerEnv()?.CUSTOM_BINDING,
          hasWaitUntil: typeof getWorkerExecutionContext()?.waitUntil === "function",
          sameEnv: env === getWorkerEnv(),
          sameCtx: ctx === getWorkerExecutionContext(),
        });
        return new Response("<!doctype html><html><head></head><body>ok</body></html>", {
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      },
    },
  });

  const env = {
    CUSTOM_BINDING: "bound-ok",
    XMATRIX_SITE_ORIGIN: "https://xmatrix.page",
    XMATRIX_WEB_BUILD_ID: "1234567890abcdef",
    ASSETS: {
      async fetch(req) {
        const pathname = new URL(req.url).pathname;
        if (pathname.startsWith("/assets/") || pathname.startsWith("/_astro/") || pathname.startsWith("/static/mermaid/")) {
          return new Response("/* asset */", { status: 200, headers: { "content-type": "application/javascript" } });
        }
        return new Response(null, { status: 404 });
      },
    },
  };
  const ctx = { waitUntil() {} };

  // Original URLs reach fallbackHandler unmodified with live request context & security headers.
  for (const path of ["/zh/docs/syntax", "/app/space-1/channels/c-1", "/p/space-1/page-1"]) {
    const res = await worker.fetch(new Request(`https://xmatrix.page${path}`, { headers: { "x-trace": path } }), env, ctx);
    assert.equal(res.status, 200, path);
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.match(res.headers.get("content-security-policy") ?? "", /default-src 'self'/u);
    assert.match(await res.text(), /xmatrix-build-id/u);
  }
  assert.deepEqual(seenInFallback.map((entry) => entry.pathname), [
    "/zh/docs/syntax",
    "/app/space-1/channels/c-1",
    "/p/space-1/page-1",
  ]);
  for (const entry of seenInFallback) {
    assert.equal(entry.headerFromContext, entry.pathname);
    assert.equal(entry.bindingFromContext, "bound-ok");
    assert.equal(entry.hasWaitUntil, true);
    assert.equal(entry.sameEnv, true);
    assert.equal(entry.sameCtx, true);
  }

  // Native Vite / Astro / Mermaid static assets get 1-year immutable Cache-Control.
  for (const assetPath of [
    "/assets/index-AbCd1234.js",
    "/_astro/docs.XyZ98765.css",
    "/static/mermaid/12.4.1/mermaid.esm.min.mjs",
  ]) {
    assert.equal(isImmutableStaticAssetPath(assetPath), true, assetPath);
    const res = await worker.fetch(new Request(`https://xmatrix.page${assetPath}`), env, ctx);
    assert.equal(res.status, 200, assetPath);
    assert.equal(res.headers.get("cache-control"), "public, max-age=31536000, immutable", assetPath);
  }

  // Native /robots.txt & /sitemap.xml bypass fallbackHandler completely.
  const countBefore = seenInFallback.length;
  const robots = await worker.fetch(new Request("https://xmatrix.page/robots.txt"), env, ctx);
  assert.equal(robots.status, 200);
  const sitemap = await worker.fetch(new Request("https://xmatrix.page/sitemap.xml"), env, ctx);
  assert.equal(sitemap.status, 200);
  assert.equal(seenInFallback.length, countBefore);

  // Missing versioned static assets return uncached 404 stamped with the serving isolate's build ID (XMATRIX-WEB-1R).
  const missingEnv = {
    ...env,
    ASSETS: {
      async fetch() {
        return new Response(null, { status: 404 });
      },
    },
  };
  for (const method of ["GET", "HEAD"]) {
    const missing = await worker.fetch(
      new Request("https://xmatrix.page/assets/pages-view-Bibsql3x.js", { method }),
      missingEnv,
      ctx,
    );
    assert.equal(missing.status, 404, method);
    assert.equal(missing.headers.get("x-xmatrix-build-id"), "1234567890abcdef", method);
    assert.equal(missing.headers.get("cache-control"), "no-store, no-cache, must-revalidate, max-age=0", method);
    assert.equal(await missing.text(), method === "HEAD" ? "" : "Not found", method);
  }
  assert.equal(seenInFallback.length, countBefore, "missing versioned static assets bypass fallbackHandler");
});

test("Web worker proxy preserves binary Notion attachment bytes end-to-end across upload and download", async () => {
  // Real 68-byte 1x1 transparent PNG starting with 0x89 0x50 0x4E 0x47 (non-UTF8 bytes).
  const pngBytes = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
    0x89, 0x00, 0x00, 0x00, 0x0b, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x60, 0x00, 0x02, 0x00,
    0x00, 0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44,
    0xae, 0x42, 0x60, 0x82,
  ]);
  assert.equal(pngBytes.byteLength, 68);

  let uploadedByHub = null;
  let uploadedContentType = null;
  const env = {
    XMATRIX_HUB_ORIGIN: "https://hub.example",
    XMATRIX_HUB: {
      fetch: async (input, init) => {
        const reqUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        const u = new URL(reqUrl);
        const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
        const reqHeaders = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
        if (method === "POST" && u.pathname === "/api/migrations/notion/media") {
          uploadedContentType = reqHeaders.get("content-type");
          if (init?.body instanceof ArrayBuffer) {
            uploadedByHub = new Uint8Array(init.body);
          } else if (ArrayBuffer.isView(init?.body)) {
            uploadedByHub = new Uint8Array(init.body.buffer, init.body.byteOffset, init.body.byteLength);
          } else if (input instanceof Request) {
            uploadedByHub = new Uint8Array(await input.arrayBuffer());
          } else {
            uploadedByHub = new TextEncoder().encode(String(init?.body ?? ""));
          }
          return Response.json({ url: "xmatrix:page-media/abcd.png", inlineImage: true });
        }
        if (method === "GET" && u.pathname === "/api/spaces/sp-1/pages/pg-1/files/abcd.png") {
          return new Response(uploadedByHub, {
            status: 200,
            headers: {
              "content-type": "image/png",
              "content-disposition": 'attachment; filename="shot.png"',
            },
          });
        }
        return Response.json({ error: "unexpected route" }, { status: 404 });
      },
    },
  };

  const uploadReq = new Request(
    "https://xmatrix.page/api/xmatrix/migrations/notion/media?spaceId=sp-1&sourceKey=k1&filename=shot.png",
    {
      method: "POST",
      headers: {
        authorization: "Bearer tok-test",
        "content-type": "image/png",
        cookie: `${APP_COMPATIBILITY_COOKIE}=${encodeURIComponent(VALID_COMPAT_COOKIE)}`,
      },
      body: pngBytes,
    },
  );
  const uploadRes = await runWithWorkerRequestContext(
    { request: uploadReq, env, ctx: { waitUntil() {} } },
    () => handleWorkerApiRequest(uploadReq, new URL(uploadReq.url), env),
  );
  assert.equal(uploadRes?.status, 200);
  assert.equal(uploadedContentType, "image/png");
  assert.ok(uploadedByHub, "Hub should receive raw PNG bytes");
  assert.equal(uploadedByHub.byteLength, 68);
  assert.deepEqual(uploadedByHub, pngBytes);

  const downloadReq = new Request(
    "https://xmatrix.page/api/xmatrix/spaces/sp-1/pages/pg-1/files/abcd.png",
    {
      method: "GET",
      headers: {
        authorization: "Bearer tok-test",
        cookie: `${APP_COMPATIBILITY_COOKIE}=${encodeURIComponent(VALID_COMPAT_COOKIE)}`,
      },
    },
  );
  const downloadRes = await runWithWorkerRequestContext(
    { request: downloadReq, env, ctx: { waitUntil() {} } },
    () => handleWorkerApiRequest(downloadReq, new URL(downloadReq.url), env),
  );
  assert.equal(downloadRes?.status, 200);
  const downloadedBytes = new Uint8Array(await downloadRes.arrayBuffer());
  assert.equal(downloadedBytes.byteLength, 68);
  assert.deepEqual(downloadedBytes, pngBytes);
});
