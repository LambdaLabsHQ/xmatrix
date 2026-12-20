import assert from "node:assert/strict";
import { test } from "node:test";
import {
  finalizeAndCachePublicShareResponse,
  matchPublicShareCacheTarget,
  tryServeRevalidatedPublicShare,
} from "./public-share-cache.mjs";

function createMemoryEdgeCache() {
  const store = new Map();
  return {
    store,
    async match(req) {
      const hit = store.get(req.url);
      return hit ? hit.clone() : undefined;
    },
    async put(req, res) {
      store.set(req.url, res.clone());
    },
    async delete(req) {
      return store.delete(req.url);
    },
  };
}

function createCtx() {
  const pending = [];
  return {
    waitUntil(promise) {
      pending.push(promise);
    },
    async flush() {
      await Promise.all(pending);
      pending.length = 0;
    },
  };
}

const BASE_ENV = {
  XMATRIX_APP_ORIGIN: "https://xmatrix.sh",
  XMATRIX_SITE_ORIGIN: "https://xmatrix.page",
  XMATRIX_HUB_ORIGIN: "https://xmatrix-hub.xmatrix.sh",
  XMATRIX_WEB_BUILD_ID: "a".repeat(40),
};

test("matchPublicShareCacheTarget accepts canonical site HTML navigations and rejects RSC, legacy, app-host, and UUID paths", () => {
  const ok = matchPublicShareCacheTarget(
    new Request("https://xmatrix.page/p/roadmap-1s84ff2bfjfv"),
    new URL("https://xmatrix.page/p/roadmap-1s84ff2bfjfv"),
    BASE_ENV,
  );
  assert.equal(ok?.kind, "page");
  assert.equal(ok?.publicId, "1s84ff2bfjfv");
  assert.equal(ok?.hubHeadUrl, "https://xmatrix-hub.xmatrix.sh/api/public/pages/1s84ff2bfjfv");

  const flow = matchPublicShareCacheTarget(
    new Request("https://xmatrix.page/f/2a99gg3ckgkw"),
    new URL("https://xmatrix.page/f/2a99gg3ckgkw"),
    BASE_ENV,
  );
  assert.equal(flow?.kind, "channel");
  assert.equal(flow?.hubHeadUrl, "https://xmatrix-hub.xmatrix.sh/api/public/channels/2a99gg3ckgkw");

  // RSC refresh must never hit HTML edge cache.
  assert.equal(
    matchPublicShareCacheTarget(
      new Request("https://xmatrix.page/p/1s84ff2bfjfv", { headers: { rsc: "1" } }),
      new URL("https://xmatrix.page/p/1s84ff2bfjfv"),
      BASE_ENV,
    ),
    null,
  );

  // Legacy 2-segment URLs, UUIDs, and app-host requests are excluded.
  assert.equal(
    matchPublicShareCacheTarget(
      new Request("https://xmatrix.page/p/11111111-2222-3333-4444-555555555555/66666666-7777-8888-9999-aaaaaaaaaaaa"),
      new URL("https://xmatrix.page/p/11111111-2222-3333-4444-555555555555/66666666-7777-8888-9999-aaaaaaaaaaaa"),
      BASE_ENV,
    ),
    null,
  );
  assert.equal(
    matchPublicShareCacheTarget(
      new Request("https://xmatrix.page/p/11111111-2222-3333-4444-555555555555"),
      new URL("https://xmatrix.page/p/11111111-2222-3333-4444-555555555555"),
      BASE_ENV,
    ),
    null,
  );
  assert.equal(
    matchPublicShareCacheTarget(
      new Request("https://xmatrix.sh/p/1s84ff2bfjfv"),
      new URL("https://xmatrix.sh/p/1s84ff2bfjfv"),
      BASE_ENV,
    ),
    null,
  );
  // After cutover to xmatrix.page, legacy xmatrix.sh hits still bypass edge cache so the page handler serves 308.
  assert.equal(
    matchPublicShareCacheTarget(
      new Request("https://xmatrix.sh/p/1s84ff2bfjfv"),
      new URL("https://xmatrix.sh/p/1s84ff2bfjfv"),
      {
        XMATRIX_APP_ORIGIN: "https://xmatrix.page",
        XMATRIX_LEGACY_ORIGINS: "https://xmatrix.sh",
        XMATRIX_HUB_ORIGIN: "https://xmatrix-hub.xmatrix.sh",
        XMATRIX_WEB_BUILD_ID: "a".repeat(40),
      },
    ),
    null,
  );

  // Query-parameter requests (such as `?preview=1` or unknown keys) and signed-in cookie sessions bypass edge HTML cache.
  assert.equal(
    matchPublicShareCacheTarget(
      new Request("https://xmatrix.page/p/roadmap-1s84ff2bfjfv?preview=1"),
      new URL("https://xmatrix.page/p/roadmap-1s84ff2bfjfv?preview=1"),
      BASE_ENV,
    ),
    null,
  );
  assert.equal(
    matchPublicShareCacheTarget(
      new Request("https://xmatrix.page/p/roadmap-1s84ff2bfjfv?preview=1&ref=x"),
      new URL("https://xmatrix.page/p/roadmap-1s84ff2bfjfv?preview=1&ref=x"),
      BASE_ENV,
    ),
    null,
  );
  assert.equal(
    matchPublicShareCacheTarget(
      new Request("https://xmatrix.page/p/roadmap-1s84ff2bfjfv?unknown_param=1"),
      new URL("https://xmatrix.page/p/roadmap-1s84ff2bfjfv?unknown_param=1"),
      BASE_ENV,
    ),
    null,
  );

  // Pure social/marketing tracking params (`ref`, `utm_*`, `twclid`, `s`, `t`) share the canonical edge cache key.
  const tracked = matchPublicShareCacheTarget(
    new Request("https://xmatrix.page/p/roadmap-1s84ff2bfjfv?ref=x&utm_source=x&utm_medium=organic_social&twclid=abc123&s=20&t=xyz"),
    new URL("https://xmatrix.page/p/roadmap-1s84ff2bfjfv?ref=x&utm_source=x&utm_medium=organic_social&twclid=abc123&s=20&t=xyz"),
    BASE_ENV,
  );
  assert.equal(tracked?.memoryKey, ok?.memoryKey);
  assert.equal(tracked?.cacheKey.url, ok?.cacheKey.url);
  assert.equal(
    matchPublicShareCacheTarget(
      new Request("https://xmatrix.page/p/roadmap-1s84ff2bfjfv", {
        headers: { cookie: "better-auth.session_token=abc123" },
      }),
      new URL("https://xmatrix.page/p/roadmap-1s84ff2bfjfv"),
      { ...BASE_ENV, XMATRIX_APP_ORIGIN: "https://xmatrix.page" },
    ),
    null,
  );
});

test("strict-consistency edge cache revalidates via Hub HEAD (304 hit, browser 304, 404 immediate purge, 200 edit bust, 308 slug redirect, 500 fail-closed)", async () => {
  const isolateCache = new Map();
  const edgeCache = createMemoryEdgeCache();
  const ctx = createCtx();
  const url = new URL("https://xmatrix.page/p/launch-plan-1s84ff2bfjfv");
  const req = new Request(url.href);
  const target = matchPublicShareCacheTarget(req, url, BASE_ENV);
  assert.ok(target);

  const seedCache = async (html, extraHeaders = {}) => {
    const res = await finalizeAndCachePublicShareResponse(
      req,
      new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8", ...extraHeaders } }),
      target,
      ctx,
      { cache: edgeCache, isolateCache },
    );
    await ctx.flush();
    return res;
  };

  // 1. Cache miss -> finalize extracts & strips meta tags, stores in isolate + PoP cache.
  const rawHtml = `<!doctype html><html><head><meta name="xmatrix-public-etag" content="&quot;p1-111111111111111111111111&quot;"/><meta name="xmatrix-public-segment" content="launch-plan-1s84ff2bfjfv"/></head><body><h1>Launch Plan</h1></body></html>`;
  const missResponse = await seedCache(rawHtml);
  assert.equal(missResponse.status, 200);
  assert.equal(missResponse.headers.get("x-xmatrix-public-cache"), "miss");
  assert.equal(missResponse.headers.get("cache-control"), "public, max-age=0, must-revalidate");
  const clientEtag = missResponse.headers.get("etag");
  assert.equal(clientEtag, `"p1-111111111111111111111111-${"a".repeat(12)}"`);
  const missBody = await missResponse.text();
  assert.doesNotMatch(missBody, /xmatrix-public-etag/u);
  assert.match(missBody, /<h1>Launch Plan<\/h1>/u);
  assert.equal(edgeCache.store.size, 1);

  // 2. Isolate HIT + Hub HEAD 304 -> serves cached HTML immediately without SSR.
  let seenHeadUrl = "";
  let seenIfNoneMatch = "";
  const hitResponse = await tryServeRevalidatedPublicShare(req, target, ctx, {
    cache: edgeCache,
    isolateCache,
    fetch: async (fetchUrl, init) => {
      seenHeadUrl = String(fetchUrl);
      seenIfNoneMatch = init.headers["if-none-match"];
      assert.equal(init.method, "HEAD");
      return new Response(null, {
        status: 304,
        headers: {
          etag: `"p1-111111111111111111111111"`,
          "x-xmatrix-canonical-segment": "launch-plan-1s84ff2bfjfv",
        },
      });
    },
  });
  assert.equal(seenHeadUrl, "https://xmatrix-hub.xmatrix.sh/api/public/pages/1s84ff2bfjfv");
  assert.equal(seenIfNoneMatch, `"p1-111111111111111111111111"`);
  assert.equal(hitResponse?.status, 200);
  assert.equal(hitResponse?.headers.get("x-xmatrix-public-cache"), "revalidated-isolate");
  assert.equal(await hitResponse?.text(), missBody);

  // 3. Browser conditional If-None-Match + Hub HEAD 304 -> returns 304 Not Modified.
  const browser304 = await tryServeRevalidatedPublicShare(
    new Request(url.href, { headers: { "if-none-match": clientEtag } }),
    target,
    ctx,
    {
      cache: edgeCache,
      isolateCache,
      fetch: async () => new Response(null, { status: 304, headers: { "x-xmatrix-canonical-segment": "launch-plan-1s84ff2bfjfv" } }),
    },
  );
  assert.equal(browser304?.status, 304);

  // 4. Cold isolate (cleared memory) hits PoP cache (`revalidated-pop`).
  isolateCache.clear();
  const popHit = await tryServeRevalidatedPublicShare(req, target, ctx, {
    cache: edgeCache,
    isolateCache,
    fetch: async () => new Response(null, { status: 304, headers: { "x-xmatrix-canonical-segment": "launch-plan-1s84ff2bfjfv" } }),
  });
  assert.equal(popHit?.status, 200);
  assert.equal(popHit?.headers.get("x-xmatrix-public-cache"), "revalidated-pop");

  // 5. Hub 500 -> fail closed (returns null so caller never serves unverified HTML).
  const failClosed = await tryServeRevalidatedPublicShare(req, target, ctx, {
    cache: edgeCache,
    isolateCache,
    fetch: async () => new Response(null, { status: 500 }),
  });
  assert.equal(failClosed, null);

  // 6. Hub HEAD 200 with changed canonical slug -> immediate 308 redirect + purges old cache entry.
  const slugRedirect = await tryServeRevalidatedPublicShare(req, target, ctx, {
    cache: edgeCache,
    isolateCache,
    fetch: async () => new Response(null, {
      status: 200,
      headers: {
        etag: `"p1-222222222222222222222222"`,
        "x-xmatrix-canonical-segment": "new-slug-1s84ff2bfjfv",
      },
    }),
  });
  await ctx.flush();
  assert.equal(slugRedirect?.status, 308);
  assert.equal(slugRedirect?.headers.get("location"), "https://xmatrix.page/p/new-slug-1s84ff2bfjfv");
  assert.equal(edgeCache.store.size, 0);

  // Re-populate cache, then simulate unpublish / restriction (Hub HEAD 404).
  await seedCache(rawHtml);
  assert.equal(edgeCache.store.size, 1);

  const unpublished = await tryServeRevalidatedPublicShare(req, target, ctx, {
    cache: edgeCache,
    isolateCache,
    fetch: async () => new Response(null, { status: 404 }),
  });
  await ctx.flush();
  assert.equal(unpublished, null, "404 must immediately bypass cached HTML");
  assert.equal(edgeCache.store.size, 0, "404 must purge PoP cache immediately");

  // 7. Build ID change isolates cache keys cleanly.
  await seedCache(rawHtml);
  const nextDeployTarget = matchPublicShareCacheTarget(req, url, { ...BASE_ENV, XMATRIX_WEB_BUILD_ID: "b".repeat(40) });
  const nextDeployHit = await tryServeRevalidatedPublicShare(req, nextDeployTarget, ctx, {
    cache: edgeCache,
    isolateCache,
    fetch: async () => {
      throw new Error("should not call Hub on build-id cache miss");
    },
  });
  assert.equal(nextDeployHit, null);

  // 8. Responses with Set-Cookie are never cached.
  isolateCache.clear();
  edgeCache.store.clear();
  const cookieRes = await seedCache(rawHtml, { "set-cookie": "sid=secret" });
  assert.equal(cookieRes.headers.get("x-xmatrix-public-cache"), null);
  assert.equal(edgeCache.store.size, 0);
});

test("public share revalidation prefers XMATRIX_HUB Service Binding and falls back to HTTPS on transport error", async () => {
  const url = new URL("https://xmatrix.page/p/roadmap-1s84ff2bfjfv");
  const req = new Request(url, { method: "GET" });
  const edgeCache = createMemoryEdgeCache();
  const isolateCache = new Map();
  const ctx = createCtx();
  const rawHtml = `<!doctype html><html><head><meta name="xmatrix-public-etag" content="&quot;p1-sb&quot;"/><meta name="xmatrix-public-segment" content="roadmap-1s84ff2bfjfv"/></head><body>hi</body></html>`;

  const bindingCalls = [];
  const target = matchPublicShareCacheTarget(req, url, {
    ...BASE_ENV,
    XMATRIX_HUB: {
      async fetch(headUrl, init) {
        bindingCalls.push({ headUrl, method: init.method });
        return new Response(null, { status: 304, headers: { "cf-placement": "remote-SIN" } });
      },
    },
  });
  await finalizeAndCachePublicShareResponse(
    req,
    new Response(rawHtml, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }),
    target,
    ctx,
    { cache: edgeCache, isolateCache },
  );
  await ctx.flush();

  const hit = await tryServeRevalidatedPublicShare(req, target, ctx, {
    cache: edgeCache,
    isolateCache,
    fetch: async () => { throw new Error("should not use HTTPS when Service Binding succeeds"); },
  });
  assert.equal(hit?.status, 200);
  assert.equal(bindingCalls.length, 1);
  assert.equal(hit?.headers.get("x-xmatrix-hub-transport"), "service-binding");
  assert.match(hit?.headers.get("server-timing") || "", /hub-hop;desc="service-binding:remote-SIN";dur=\d+/u);

  // Service Binding throw falls back to HTTPS HEAD cleanly.
  let httpsCount = 0;
  const fallbackTarget = matchPublicShareCacheTarget(req, url, {
    ...BASE_ENV,
    XMATRIX_HUB: { async fetch() { throw new Error("binding transient failure"); } },
  });
  const fallbackHit = await tryServeRevalidatedPublicShare(req, fallbackTarget, ctx, {
    cache: edgeCache,
    isolateCache,
    fetch: async () => {
      httpsCount += 1;
      return new Response(null, { status: 304 });
    },
  });
  assert.equal(fallbackHit?.status, 200);
  assert.equal(httpsCount, 1);
  assert.equal(fallbackHit?.headers.get("x-xmatrix-hub-transport"), "https-fallback");
});
