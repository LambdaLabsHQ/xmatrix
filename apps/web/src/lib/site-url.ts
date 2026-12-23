/** Origin of the Web app, where sign-in and every signed-in surface live. */
export const appUrl = new URL(process.env.NEXT_PUBLIC_APP_URL || "https://xmatrix.page");

/**
 * Public origin of the marketing site; metadata, canonical URLs, robots and sitemap resolve against it. A deployment
 * can serve the site at its own origin too (`web.siteOrigin` in the deploy profile, `web.beta.siteOrigin` for the
 * beta Web); it is then this one on either.
 */
export const siteUrl = new URL(process.env.NEXT_PUBLIC_SITE_URL || appUrl.href);

/**
 * Public site origin for user-facing links and copy: configured `NEXT_PUBLIC_SITE_URL` (`web.siteOrigin` /
 * `web.beta.siteOrigin`), or `NEXT_PUBLIC_APP_URL` on a single-origin self-hosted deployment, defaulting to
 * `https://xmatrix.page` when neither is set.
 */
export const publicSiteUrl = new URL(
  process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || "https://xmatrix.page",
);

/**
 * Production public site origin for shareable links copied from the app (`NEXT_PUBLIC_SHARE_SITE_URL`).
 * On beta Web (`beta.xmatrix.sh`), copied public share links still point to the production site origin
 * (`https://xmatrix.page`) so shared URLs are permanent, indexable, and never trapped on `beta.xmatrix.page`.
 */
export const shareSiteUrl = new URL(
  process.env.NEXT_PUBLIC_SHARE_SITE_URL || publicSiteUrl.href,
);

/** Resolve a public site path against the configured public site origin. */
export function siteHref(path: `/${string}` = "/"): string {
  return new URL(path, publicSiteUrl).href;
}

/**
 * URL for the AI Coding Model Leaderboard mounted on the production public site.
 * Uses the Chinese edition for Simplified and Traditional Chinese locales.
 */
export function modelsHref(locale: string): string {
  const path = locale === "zh" || locale === "zh-tw" ? "/models/zh/" : "/models/";
  return new URL(path, shareSiteUrl).href;
}

function parseLegacyOrigins(raw: string | undefined): readonly URL[] {
  if (!raw?.trim()) return [];
  const parsed: URL[] = [];
  for (const entry of raw.split(",")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    try {
      parsed.push(new URL(trimmed));
    } catch {
      // Ignore malformed optional entries rather than breaking page load.
    }
  }
  return parsed;
}

/** Previous Web origins kept mounted during/after a domain cutover (e.g. `https://xmatrix.sh`). */
export const legacyOrigins: readonly URL[] = parseLegacyOrigins(process.env.NEXT_PUBLIC_LEGACY_ORIGINS);

/**
 * A link from a public site page into the Web app (/app, /login, /console…). Where the site has its own origin or a
 * retired legacy origin still serves the marketing site, that secondary origin forwards app addresses to the app with
 * a 302, so the link names the app origin itself instead.
 */
export function appHref(path: `/${string}`): string {
  const hasSecondarySiteOrigin =
    siteUrl.origin !== appUrl.origin ||
    legacyOrigins.some((legacy) => legacy.origin !== appUrl.origin);
  return hasSecondarySiteOrigin ? new URL(path, appUrl).href : path;
}

/** Whether `origin` is a retired legacy Web origin distinct from `appUrl`. */
export function isLegacyOrigin(origin: string): boolean {
  return legacyOrigins.some((legacy) => legacy.origin === origin && legacy.origin !== appUrl.origin);
}

/** Whether a request `Host` / `X-Forwarded-Host` belongs to a retired legacy Web origin. */
export function isLegacyHost(requestHost: string | null | undefined): boolean {
  const host = requestHost?.split(",")[0]?.trim().toLowerCase();
  if (!host || host === appUrl.host.toLowerCase()) return false;
  return legacyOrigins.some((legacy) => legacy.host.toLowerCase() === host);
}

/**
 * Whether `origin` is a non-app marketing/legacy origin outside the session's
 * cookie domain, where the Hub does not accept browser auth CORS and no one is
 * signed in.
 */
export function isSiteOnlyOrigin(origin: string): boolean {
  return (siteUrl.origin !== appUrl.origin && origin === siteUrl.origin) || isLegacyOrigin(origin);
}

/**
 * The card a link to the site shows when it is shared: 1200×630, the size every network renders large.
 * scripts/share-card.mjs draws it from the English page title and the site's address; `alt` reads what it shows.
 */
export const shareImage = {
  url: "/brand/xmatrix-share-card.jpg",
  width: 1200,
  height: 630,
  alt: "xMatrix — Flow & Memory workspace for people and AI agents",
};

/** The beta Web, which every beta deploys; search engines index only the stable one. */
export const isBetaWeb = process.env.NEXT_PUBLIC_XMATRIX_WEB_CHANNEL === "beta";
