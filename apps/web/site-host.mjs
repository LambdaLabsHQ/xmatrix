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
  "/robots.txt", "/sitemap.xml", "/llms.txt", "/llms-full.txt", "/site.webmanifest",
  "/favicon.ico", "/apple-touch-icon.png", "/install.sh", "/install.ps1",
]);

/** Non-default public site locale prefixes. */
const LOCALE_PREFIX = /^\/(?:zh|zh-tw|ja|ko|es)(?=\/|$)/u;

/** Path prefixes of the site's pages, its assets, published reader pages/flows, and the public API its pages read. */
const SITE_PREFIXES = [
  "/docs/", "/releases/", "/p/", "/f/", "/_next/", "/api/", "/brand/", "/fonts/", "/textures/",
  "/agent-vendors/", "/app-connectors/", "/role-avatars/", "/skills/", "/prompts/",
];

/** Top-level files and flat competitor alternative pages (`/raft-alternatives`, …). */
const SITE_FILE = /^\/(?:[a-z0-9-]+\.md|(?:icon|android-chrome)-[0-9x]+\.png|[0-9a-f]{32}\.txt|[a-z0-9]+(?:-[a-z0-9]+)*-alternatives)$/u;

/** Localized public subpaths under `/<locale>/...` (excluding English-only legal pages). */
const LOCALIZED_SITE_SUBPATH = /^\/(?:download|support|docs(?:\/[a-z0-9-]+)?|[a-z0-9]+(?:-[a-z0-9]+)*-alternatives)$/u;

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

/**
 * The redirect a request at a secondary site/legacy origin gets when it asks
 * for something other than site/compat paths; null when served where it arrived.
 */
export function siteOriginRedirect(url, env) {
  const app = env?.XMATRIX_APP_ORIGIN;
  if (!app) return null;
  const appOrigin = new URL(app);
  const siteHosts = new Set(parseOriginHosts(env?.XMATRIX_SITE_ORIGIN));
  const legacyHosts = new Set(parseOriginHosts(env?.XMATRIX_LEGACY_ORIGINS));
  siteHosts.delete(appOrigin.host);
  legacyHosts.delete(appOrigin.host);
  const fromLegacy = legacyHosts.has(url.host);
  if ((!fromLegacy && !siteHosts.has(url.host)) || isSitePath(url.pathname)) return null;
  const destination = new URL(`${url.pathname}${url.search}`, appOrigin);
  if (fromLegacy && LEGACY_HINT_PATH.test(url.pathname) && !destination.searchParams.has(LEGACY_HOST_QUERY_PARAM)) {
    destination.searchParams.set(LEGACY_HOST_QUERY_PARAM, url.host);
  }
  // Temporary: which paths the site/legacy origin serves may change, and browsers must not remember the answer.
  return Response.redirect(destination.href, 302);
}
