/*
 * A deployment can serve the marketing site at its own origin beside the app's
 * (`web.siteOrigin` in the deploy profile; `web.beta.siteOrigin` for the beta
 * Web, beside the beta app's). Only the site's own pages answer there; sign-in
 * and every signed-in surface live at the app origin, whose cookie domain the
 * site origin is outside of, so every other path is sent there. Unknown paths
 * go to the app origin too, where everything still works.
 */

/** Exact paths of the site's pages and files. */
const SITE_PATHS = new Set([
  "/", "/zh", "/zh-tw", "/ja", "/ko", "/es",
  "/download", "/support", "/terms", "/privacy", "/subprocessors", "/cookies",
  "/robots.txt", "/sitemap.xml", "/public-sitemap.xml", "/llms.txt", "/llms-full.txt", "/site.webmanifest",
  "/favicon.ico", "/apple-touch-icon.png", "/install.sh", "/install.ps1",
]);

/** Non-default public site locale prefixes. */
const LOCALE_PREFIX = /^\/(?:zh|zh-tw|ja|ko|es)(?=\/|$)/u;

/** Path prefixes of the site's pages, its assets, published reader pages/flows, and the public API its pages read. */
const SITE_PREFIXES = [
  "/docs/", "/releases/", "/p/", "/f/", "/og/", "/assets/", "/_astro/", "/static/mermaid/", "/static/katex/", "/api/",
  "/brand/", "/fonts/", "/textures/", "/agent-vendors/", "/app-connectors/", "/role-avatars/", "/skills/", "/prompts/",
];

/** Top-level files and flat competitor alternative pages (`/raft-alternatives`, …). */
const SITE_FILE = /^\/(?:[a-z0-9-]+\.md|(?:icon|android-chrome)-[0-9x]+\.png|[0-9a-f]{32}\.txt|[a-z0-9]+(?:-[a-z0-9]+)*-alternatives)$/u;

/** Localized public subpaths under `/<locale>/...` (excluding English-only legal pages). */
const LOCALIZED_SITE_SUBPATH = /^\/(?:download|support|docs(?:\/[a-z0-9-]+)?|[a-z0-9]+(?:-[a-z0-9]+)*-alternatives)$/u;

/**
 * Compatibility paths that must keep answering locally (200, zero redirects) on
 * retired legacy origins (`xmatrix.sh`, `beta.xmatrix.sh`) because existing CLI
 * updaters (`Policy::none()`), installers, and edge-proxied clients cannot follow
 * cross-origin redirects. `/push-sw.js` is handled separately before redirects.
 */
const LEGACY_COMPAT_EXACT_PATHS = new Set([
  "/install.sh",
  "/install.ps1",
]);

const LEGACY_COMPAT_PREFIXES = [
  "/api/",
  "/_hub/api/",
];

export function isLegacyCompatPath(pathname) {
  return LEGACY_COMPAT_EXACT_PATHS.has(pathname)
    || LEGACY_COMPAT_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function isSitePath(pathname) {
  if (SITE_PATHS.has(pathname) || pathname === "/docs" || pathname === "/releases") return true;
  if (SITE_PREFIXES.some((prefix) => pathname.startsWith(prefix)) || SITE_FILE.test(pathname)) return true;
  if (LOCALE_PREFIX.test(pathname)) {
    const rest = pathname.replace(LOCALE_PREFIX, "");
    return LOCALIZED_SITE_SUBPATH.test(rest);
  }
  return false;
}

function parseOriginHosts(value) {
  if (typeof value !== "string" || !value.trim()) return [];
  const hosts = [];
  for (const entry of value.split(",")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    hosts.push(new URL(trimmed).host);
  }
  return hosts;
}

/** One-shot query hint attached when a legacy origin redirects an interactive entry route to the canonical app origin. */
const LEGACY_HOST_QUERY_PARAM = "xmatrix_legacy_host";

/** Interactive entry paths where a browser bookmark or legacy shortcut benefits from a dismissible domain notice. */
const LEGACY_HINT_PATH = /^(?:\/(?:zh|zh-tw|ja|ko|es))?\/(?:app(?:\/|$)|login(?:\/|$)|billing(?:\/|$)|settings(?:\/|$))/u;

const LEGACY_PUSH_SW_CLEANUP_SCRIPT = [
  "self.addEventListener(\"install\", () => self.skipWaiting());",
  "self.addEventListener(\"activate\", (event) => {",
  "  event.waitUntil((async () => {",
  "    const names = await caches.keys().catch(() => []);",
  "    await Promise.all(",
  "      names",
  "        .filter((name) => name.startsWith(\"xmatrix-app-shell-\") || name.startsWith(\"xmatrix-static-assets-\"))",
  "        .map((name) => caches.delete(name)),",
  "    );",
  "    await self.registration.unregister().catch(() => false);",
  "    const windows = await self.clients.matchAll({ type: \"window\", includeUncontrolled: true });",
  "    await Promise.all(",
  "      windows",
  "        .filter((client) => new URL(client.url).pathname.startsWith(\"/app\"))",
  "        .map((client) => client.navigate(client.url).catch(() => undefined)),",
  "    );",
  "  })());",
  "});",
  "",
].join("\n");

function secondaryHostContext(env) {
  const app = env?.XMATRIX_APP_ORIGIN;
  if (!app) return null;
  const appOrigin = new URL(app);
  const legacyHosts = new Set(parseOriginHosts(env?.XMATRIX_LEGACY_ORIGINS));
  legacyHosts.delete(appOrigin.host);
  const secondaryHosts = new Set([
    ...parseOriginHosts(env?.XMATRIX_SITE_ORIGIN),
    ...legacyHosts,
  ]);
  secondaryHosts.delete(appOrigin.host);
  return { appOrigin, secondaryHosts, legacyHosts };
}

/**
 * Service Worker updates fail on 3xx redirects. Serve a self-unregistering
 * cleanup script at `/push-sw.js` on retired/secondary origins so returning
 * browsers drop stale cached `/app` shells and follow the 302 to the app origin.
 */
export function legacyPushServiceWorkerCleanup(url, env) {
  if (url.pathname !== "/push-sw.js") return null;
  const context = secondaryHostContext(env);
  if (!context || !context.secondaryHosts.has(url.host)) return null;
  return new Response(LEGACY_PUSH_SW_CLEANUP_SCRIPT, {
    status: 200,
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "no-store, no-cache, must-revalidate, max-age=0",
      "service-worker-allowed": "/",
    },
  });
}

/**
 * Redirects requests arriving at a retired legacy origin (`XMATRIX_LEGACY_ORIGINS`)
 * or a split marketing site origin (`XMATRIX_SITE_ORIGIN`) to the canonical app origin.
 *
 * - On retired legacy origins (`xmatrix.sh`, `beta.xmatrix.sh`): only machine-facing
 *   compatibility endpoints (`isLegacyCompatPath`: `/install.sh`, `/install.ps1`,
 *   `/api/*`, `/_hub/api/*`; plus `/push-sw.js` handled earlier) stay local. All
 *   browsing paths (marketing pages, docs, `/models/*`, releases, public shares,
 *   and app/login routes) permanently redirect (`301`) to the canonical origin.
 * - On an active split marketing origin (`XMATRIX_SITE_ORIGIN` != `XMATRIX_APP_ORIGIN`):
 *   site paths (`isSitePath`) stay local and non-site paths temporarily redirect (`302`).
 */
export function siteOriginRedirect(url, env) {
  const context = secondaryHostContext(env);
  if (!context || !context.secondaryHosts.has(url.host)) return null;
  const isLegacyHost = context.legacyHosts.has(url.host);
  if (isLegacyHost) {
    if (isLegacyCompatPath(url.pathname)) return null;
  } else if (isSitePath(url.pathname)) {
    return null;
  }
  const normalizedPath = `/${url.pathname.replace(/^[/\\]+/u, "")}`;
  const destination = new URL(context.appOrigin.href);
  destination.pathname = normalizedPath;
  destination.search = url.search;
  if (destination.origin !== context.appOrigin.origin) return null;
  if (
    isLegacyHost
    && LEGACY_HINT_PATH.test(normalizedPath)
    && !destination.searchParams.has(LEGACY_HOST_QUERY_PARAM)
  ) {
    destination.searchParams.set(LEGACY_HOST_QUERY_PARAM, url.host);
  }
  return Response.redirect(destination.href, isLegacyHost ? 301 : 302);
}
