// Identifies xMatrix's own Web App pages so the Chrome extension stays out of
// its own workspace (no recursive selection popups, side panel beside the Web
// App, page-source attachment, or `xmatrix browse` reads on our own app tabs).
//
// Public reading pages on the same origins (`/`, `/docs/*`, `/p/*`, `/f/*`,
// `/releases/*`, ...) remain usable with the extension.

export const WEB_APP_ORIGINS = new Set([
  "https://xmatrix.sh",
  "https://beta.xmatrix.sh",
  "https://xmatrix.page",
  "https://beta.xmatrix.page",
]);

export const OWN_SERVICE_ORIGINS = new Set([
  "https://auth.xmatrix.page",
  "https://hub.xmatrix.page",
  "https://beta-hub.xmatrix.page",
  "https://xmatrix-hub.xmatrix.sh",
  "https://beta-hub.xmatrix.sh",
]);

/**
 * Web App path prefixes on `WEB_APP_ORIGINS` (mirroring `apps/web/src/web/routes.ts`).
 * Keep in sync with `src/selection.js` (verified by `test/page-tab.test.mjs`).
 */
export const WEB_APP_PATH_PREFIXES = Object.freeze([
  "/app",
  "/workspace",
  "/login",
  "/reset-password",
  "/upgrade-required",
  "/billing",
  "/console",
  "/account",
  "/oauth",
  "/connect",
  "/spaces",
  "/agents",
  "/analytics",
  "/channels",
  "/dashboard",
  "/logs",
  "/security",
  "/settings",
  "/team",
  "/import",
]);

/**
 * Chrome MV3 match patterns for `chrome.scripting.registerContentScripts({ excludeMatches })`.
 * Chrome matches both pathname and query string against the path portion, so each prefix needs
 * exact (`<prefix>`), query (`<prefix>?*`), and subpath (`<prefix>/*`) patterns.
 */
export const OWN_WEB_APP_EXCLUDE_MATCHES = Object.freeze([
  ...[...WEB_APP_ORIGINS].flatMap((origin) => WEB_APP_PATH_PREFIXES.flatMap((prefix) => [
    `${origin}${prefix}`,
    `${origin}${prefix}?*`,
    `${origin}${prefix}/*`,
  ])),
  ...[...OWN_SERVICE_ORIGINS].map((origin) => `${origin}/*`),
].sort());

/**
 * Returns true when `href` is one of xMatrix's own Web App or Auth/Hub pages
 * where the extension should stay inactive.
 */
export function isOwnWebAppUrl(href) {
  if (typeof href !== "string" || !href) return false;
  try {
    const parsed = new URL(href);
    if (OWN_SERVICE_ORIGINS.has(parsed.origin)) return true;
    if (!WEB_APP_ORIGINS.has(parsed.origin)) return false;
    const { pathname } = parsed;
    return WEB_APP_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  } catch {
    return false;
  }
}
