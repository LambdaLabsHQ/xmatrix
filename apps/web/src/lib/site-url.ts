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
 * A link from a public site page into the Web app (/app, /login, /console…). Where the site has its own origin, that
 * origin forwards app addresses to the app with a 302, so the link names the app origin itself instead.
 */
export function appHref(path: `/${string}`): string {
  return siteUrl.origin === appUrl.origin ? path : new URL(path, appUrl).href;
}

/**
 * Whether `origin` is the site's own, where the deployment gives the site one apart from the app's. The session's
 * cookie does not reach that origin and the Hub does not answer it, so no one is signed in on a page open there.
 */
export function isSiteOnlyOrigin(origin: string): boolean {
  return siteUrl.origin !== appUrl.origin && origin === siteUrl.origin;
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
