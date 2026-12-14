import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isSitePath, legacyPushServiceWorkerCleanup, siteOriginRedirect } from "./site-host.mjs";

const env = { XMATRIX_SITE_ORIGIN: "https://site.example", XMATRIX_APP_ORIGIN: "https://app.example" };

test("the site origin serves the site's pages, files and assets", () => {
  for (const path of [
    "/", "/zh", "/zh-tw", "/ja", "/ko", "/es",
    "/raft-alternatives", "/t3-code-alternatives", "/conductor-alternatives", "/superset-alternatives",
    "/zh/raft-alternatives", "/zh-tw/t3-code-alternatives", "/ja/conductor-alternatives", "/ko/jules-alternatives", "/es/superset-alternatives",
    "/zh/download", "/zh-tw/support", "/ja/docs", "/ko/docs/syntax", "/es/docs/connectors",
    "/docs", "/docs/setup", "/download", "/support", "/releases", "/releases/1.0.304", "/terms", "/privacy",
    "/p/space-1/page-1", "/f/space-1/channel-1",
    "/p/k8x4m2n9q7p2", "/p/delaware-llc-2026-k8x4m2n9q7p2", "/f/launch-log-k8x4m2n9q7p2",
    "/subprocessors", "/cookies", "/robots.txt", "/sitemap.xml", "/llms.txt", "/index.md", "/pricing.md",
    "/install.sh", "/_next/static/chunks/main-0123456789abcdef.js", "/assets/index-AbCdEf12.js",
    "/_astro/guide.AbCdEf12.css", "/static/mermaid/12.4.1/mermaid.esm.min.mjs", "/brand/xmatrix-share-card.jpg",
    "/fonts/inter.0123456789.woff2", "/icon-192.png", "/api/releases/latest",
    "/71d38a28828cfa8a824127e9320a4668.txt",
  ]) {
    assert.equal(isSitePath(path), true, path);
    assert.equal(siteOriginRedirect(new URL(`https://site.example${path}`), env), null, path);
  }
});

test("everything else at the site origin goes to the app origin, path and query kept", () => {
  for (const path of [
    "/app", "/app/space-1", "/login", "/workspace", "/connect/oauth", "/spaces/invite/token-1", "/p", "/f", "/settings", "/docsx",
    "/alternatives", "/alternatives/raft", "/loc", "/loc/zh", "/zh/alternatives", "/zh/alternatives/raft", "/zh/terms",
  ]) {
    assert.equal(isSitePath(path), false, path);
    const response = siteOriginRedirect(new URL(`https://site.example${path}?next=%2Fapp`), env);
    assert.equal(response?.status, 302, path);
    assert.equal(response.headers.get("location"), `https://app.example${path}?next=%2Fapp`);
  }
});

test("the app origin, and a deployment without a site origin, serve everything where it arrives", () => {
  assert.equal(siteOriginRedirect(new URL("https://app.example/app"), env), null);
  assert.equal(siteOriginRedirect(new URL("https://site.example/app"), {}), null);
  assert.equal(siteOriginRedirect(new URL("https://site.example/app"), { XMATRIX_SITE_ORIGIN: "https://site.example" }), null);
  assert.equal(siteOriginRedirect(new URL("https://site.example/app"),
    { XMATRIX_SITE_ORIGIN: "https://site.example", XMATRIX_APP_ORIGIN: "https://site.example" }), null);
});

test("legacy origins keep install/API/site paths local and redirect app routes to the new app origin", () => {
  const cutoverEnv = {
    XMATRIX_APP_ORIGIN: "https://xmatrix.page",
    XMATRIX_LEGACY_ORIGINS: "https://xmatrix.sh",
  };
  for (const path of ["/install.sh", "/install.ps1", "/api/desktop/releases/stable", "/api/cli/install", "/p/roadmap-1s84ff2bfjfv", "/"]) {
    assert.equal(siteOriginRedirect(new URL(`https://xmatrix.sh${path}`), cutoverEnv), null, path);
  }
  for (const path of ["/app", "/app/space-1", "/login", "/billing", "/settings"]) {
    const response = siteOriginRedirect(new URL(`https://xmatrix.sh${path}?x=1`), cutoverEnv);
    assert.equal(response?.status, 302, path);
    assert.equal(response.headers.get("location"), `https://xmatrix.page${path}?x=1&xmatrix_legacy_host=xmatrix.sh`);
  }
  for (const path of ["/connect/oauth", "/spaces/invite/tok-1"]) {
    const response = siteOriginRedirect(new URL(`https://xmatrix.sh${path}?x=1`), cutoverEnv);
    assert.equal(response?.status, 302, path);
    assert.equal(response.headers.get("location"), `https://xmatrix.page${path}?x=1`);
  }
  assert.equal(siteOriginRedirect(new URL("https://xmatrix.page/app"), cutoverEnv), null);
});

test("legacyPushServiceWorkerCleanup serves a 200 self-unregistering worker on retired origins only", async () => {
  const cutoverEnv = {
    XMATRIX_APP_ORIGIN: "https://xmatrix.page",
    XMATRIX_LEGACY_ORIGINS: "https://xmatrix.sh",
  };
  const cleanup = legacyPushServiceWorkerCleanup(new URL("https://xmatrix.sh/push-sw.js"), cutoverEnv);
  assert.equal(cleanup?.status, 200);
  assert.match(cleanup.headers.get("content-type") ?? "", /application\/javascript/u);
  assert.match(cleanup.headers.get("cache-control") ?? "", /no-store/u);
  const body = await cleanup.text();
  assert.match(body, /skipWaiting/u);
  assert.match(body, /registration\.unregister/u);
  assert.match(body, /xmatrix-app-shell-/u);
  assert.equal(legacyPushServiceWorkerCleanup(new URL("https://xmatrix.page/push-sw.js"), cutoverEnv), null);
  assert.equal(legacyPushServiceWorkerCleanup(new URL("https://xmatrix.sh/app"), cutoverEnv), null);
});

test("every page the sitemap lists is served at the site origin, not redirected away from it", () => {
  const source = readFileSync(new URL("./src/app/sitemap.ts", import.meta.url), "utf8");
  const list = source.match(/const publicPaths = \[([^\]]*)\]/u)?.[1];
  assert.ok(list, "sitemap.ts names its pages in publicPaths");
  const paths = [...list.matchAll(/"([^"]+)"/gu)].map((match) => match[1]);
  assert.ok(paths.length > 5, "publicPaths lists the site's pages");
  for (const path of paths) assert.equal(isSitePath(path), true, path);
});

test("robots.ts allows mainstream AI search and training crawlers while blocking high-volume scrapers", () => {
  const source = readFileSync(new URL("./src/app/robots.ts", import.meta.url), "utf8");
  const list = source.match(/const blockedScrapers = \[([^\]]*)\]/u)?.[1];
  assert.ok(list, "robots.ts names blockedScrapers");
  const blocked = new Set([...list.matchAll(/"([^"]+)"/gu)].map((match) => match[1]));
  for (const scraper of ["Amazonbot", "Bytespider", "TikTokSpider"]) {
    assert.equal(blocked.has(scraper), true, `${scraper} should stay blocked`);
  }
  for (const allowed of ["GPTBot", "ClaudeBot", "CCBot", "Google-Extended", "PerplexityBot", "OAI-SearchBot"]) {
    assert.equal(blocked.has(allowed), false, `${allowed} should be allowed`);
  }
});
