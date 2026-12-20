import assert from "node:assert/strict";
import { renderRobotsTxt, renderSitemapXml } from "./worker/robots-sitemap.mjs";
import { test } from "node:test";
import { isLegacyCompatPath, isSitePath, legacyPushServiceWorkerCleanup, siteOriginRedirect } from "./site-host.mjs";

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
    "/install.sh", "/assets/index-AbCdEf12.js",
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

test("legacy origins keep install/API compat paths local and 301-redirect browsing, models, share, and app routes", () => {
  const cutoverEnv = {
    XMATRIX_APP_ORIGIN: "https://xmatrix.page",
    XMATRIX_LEGACY_ORIGINS: "https://xmatrix.sh",
  };
  for (const path of [
    "/install.sh",
    "/install.ps1",
    "/api/desktop/releases/stable",
    "/api/cli/releases/latest",
    "/api/cli/install",
    "/_hub/api/spaces",
  ]) {
    assert.equal(isLegacyCompatPath(path), true, path);
    assert.equal(siteOriginRedirect(new URL(`https://xmatrix.sh${path}`), cutoverEnv), null, path);
  }
  for (const path of [
    "/",
    "/zh",
    "/docs",
    "/docs/agents",
    "/download",
    "/orca-alternatives",
    "/models/",
    "/models/sitemap.xml",
    "/releases/5.1.5",
    "/p/roadmap-1s84ff2bfjfv",
    "/f/launch-1s84ff2bfjfv",
    "/robots.txt",
    "/sitemap.xml",
    "/connect/oauth",
    "/spaces/invite/tok-1",
  ]) {
    const response = siteOriginRedirect(new URL(`https://xmatrix.sh${path}?x=1`), cutoverEnv);
    assert.equal(response?.status, 301, path);
    assert.equal(response.headers.get("location"), `https://xmatrix.page${path}?x=1`);
  }
  for (const path of ["/app", "/app/space-1", "/login", "/billing", "/settings"]) {
    const response = siteOriginRedirect(new URL(`https://xmatrix.sh${path}?x=1`), cutoverEnv);
    assert.equal(response?.status, 301, path);
    assert.equal(response.headers.get("location"), `https://xmatrix.page${path}?x=1&xmatrix_legacy_host=xmatrix.sh`);
  }
  const betaCutoverEnv = {
    XMATRIX_APP_ORIGIN: "https://beta.xmatrix.page",
    XMATRIX_LEGACY_ORIGINS: "https://beta.xmatrix.sh",
  };
  const betaHome = siteOriginRedirect(new URL("https://beta.xmatrix.sh/docs"), betaCutoverEnv);
  assert.equal(betaHome?.status, 301);
  assert.equal(betaHome.headers.get("location"), "https://beta.xmatrix.page/docs");
  assert.equal(siteOriginRedirect(new URL("https://beta.xmatrix.sh/api/cli/releases/dev"), betaCutoverEnv), null);
  assert.equal(siteOriginRedirect(new URL("https://xmatrix.page/app"), cutoverEnv), null);
});

test("siteOriginRedirect keeps protocol-relative and multi-slash paths pinned to the app origin", () => {
  const cutoverEnv = {
    XMATRIX_APP_ORIGIN: "https://xmatrix.page",
    XMATRIX_LEGACY_ORIGINS: "https://xmatrix.sh",
  };
  for (const [rawPath, expectedLocation] of [
    ["//other.example/path?next=%2Fapp", "https://xmatrix.page/other.example/path?next=%2Fapp"],
    ["///other.example/path", "https://xmatrix.page/other.example/path"],
    ["/\\other.example/path", "https://xmatrix.page/other.example/path"],
    ["//other.example:8443/path", "https://xmatrix.page/other.example:8443/path"],
    ["//", "https://xmatrix.page/"],
    ["//app?x=1", "https://xmatrix.page/app?x=1&xmatrix_legacy_host=xmatrix.sh"],
  ]) {
    const response = siteOriginRedirect(new URL(`https://xmatrix.sh${rawPath}`), cutoverEnv);
    assert.equal(response?.status, 301, rawPath);
    const location = response.headers.get("location");
    assert.equal(location, expectedLocation, rawPath);
    assert.equal(new URL(location).origin, "https://xmatrix.page", rawPath);
  }
  const siteResponse = siteOriginRedirect(new URL("https://site.example//other.example/path?q=1"), env);
  assert.equal(siteResponse?.status, 302);
  assert.equal(siteResponse.headers.get("location"), "https://app.example/other.example/path?q=1");
  assert.equal(new URL(siteResponse.headers.get("location")).origin, "https://app.example");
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
  const paths = [...renderSitemapXml(env).matchAll(/<loc>([^<]+)<\/loc>/gu)].map(match => new URL(match[1]).pathname);
  assert.ok(paths.length > 100);
  for (const path of paths) assert.equal(isSitePath(path), true, path);
});

test("robots.txt allows mainstream AI search and training crawlers while blocking high-volume scrapers", () => {
  const [blockedRules, generalRules] = renderRobotsTxt(env).split("\n\n");
  assert.match(generalRules, /User-Agent: \*\nAllow: \//u);
  assert.match(blockedRules, /Disallow: \//u);
  const blocked = new Set([...blockedRules.matchAll(/^User-Agent: (.+)$/gmu)].map(match => match[1]));
  for (const scraper of ["Amazonbot", "Bytespider", "TikTokSpider"]) {
    assert.equal(blocked.has(scraper), true, `${scraper} should stay blocked`);
  }
  for (const allowed of ["GPTBot", "ClaudeBot", "CCBot", "Google-Extended", "PerplexityBot", "OAI-SearchBot"]) {
    assert.equal(blocked.has(allowed), false, `${allowed} should be allowed`);
  }
});
