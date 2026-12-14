/**
 * Zero-markdown canonical public site manifest shared by the native Cloudflare Worker
 * (`robots.txt`, `sitemap.xml`, and legacy competitor redirect middleware).
 *
 * Parity with `src/lib/site-locales.ts`, `src/lib/docs/guide.ts`, `src/lib/alternatives/index.ts`,
 * and `site-host.mjs` is enforced by `apps/web/worker/worker-server.test.mjs`.
 */

export const SITE_LOCALE_IDS = Object.freeze(["en", "zh", "zh-tw", "ja", "ko", "es"]);
export const NON_DEFAULT_SITE_LOCALES = Object.freeze(["zh", "zh-tw", "ja", "ko", "es"]);

export const SITE_LOCALES = Object.freeze({
  en: Object.freeze({ id: "en", prefix: "", htmlLang: "en", hrefLang: "en" }),
  zh: Object.freeze({ id: "zh", prefix: "/zh", htmlLang: "zh-CN", hrefLang: "zh-CN" }),
  "zh-tw": Object.freeze({ id: "zh-tw", prefix: "/zh-tw", htmlLang: "zh-TW", hrefLang: "zh-TW" }),
  ja: Object.freeze({ id: "ja", prefix: "/ja", htmlLang: "ja", hrefLang: "ja" }),
  ko: Object.freeze({ id: "ko", prefix: "/ko", htmlLang: "ko", hrefLang: "ko" }),
  es: Object.freeze({ id: "es", prefix: "/es", htmlLang: "es", hrefLang: "es" }),
});

const nonDefaultLocaleSet = new Set(NON_DEFAULT_SITE_LOCALES);

export function isNonDefaultSiteLocale(value) {
  return typeof value === "string" && nonDefaultLocaleSet.has(value);
}

export function localizedSitePath(locale, basePath) {
  const clean = basePath.startsWith("/") ? basePath : `/${basePath}`;
  if (locale === "en") return clean;
  const prefix = SITE_LOCALES[locale]?.prefix ?? "";
  return clean === "/" ? prefix : `${prefix}${clean}`;
}

export const ALTERNATIVE_VERIFIED_DATE_ISO = "2026-11-22";

export const ALTERNATIVE_SLUGS = Object.freeze([
  // Direct competitors
  "raft",
  "lody",
  "multica",
  "paradev",
  "conductor",
  "orca",
  "lobehub",
  "cumora",
  // Control planes
  "t3-code",
  "herdr",
  "seedmux",
  // Adjacent platforms
  "linear",
  "notion",
  "slack-code",
  "nowledge-mem",
  "everos",
  "youmind",
  "jules",
]);

export const ALTERNATIVE_BASE_PATHS = Object.freeze(
  ALTERNATIVE_SLUGS.map((slug) => `/${slug}-alternatives`),
);

export const GUIDE_BASE_PATHS = Object.freeze([
  "/docs",
  "/docs/project-wiki",
  "/docs/concepts",
  "/docs/syntax",
  "/docs/agents",
  "/docs/pages",
  "/docs/programs",
  "/docs/connectors",
  "/docs/ai-apps",
  "/docs/cli",
  "/docs/privacy",
]);

export const ENGLISH_ONLY_SITE_PATHS = Object.freeze([
  "/terms",
  "/privacy",
  "/subprocessors",
  "/cookies",
]);

export const LEGACY_ALTERNATIVE_REDIRECTS = Object.freeze({
  "superset-alternatives": "/paradev-alternatives",
  "slock-alternatives": "/raft-alternatives",
  "lobechat-alternatives": "/lobehub-alternatives",
  "evermemos-alternatives": "/everos-alternatives",
  "google-jules-alternatives": "/jules-alternatives",
  "claude-code-alternatives": "/docs/agents",
});

export const BLOCKED_SCRAPER_AGENTS = Object.freeze([
  "Amazonbot",
  "Bytespider",
  "TikTokSpider",
]);

export const ROBOTS_DISALLOW_PATHS = Object.freeze([
  "/api/",
  "/app$",
  "/app/",
  "/workspace",
  "/console",
  "/billing",
  "/connect/",
  "/spaces/",
  "/dev/",
]);
