import type { Metadata } from "next";
import { localizedPath, type NonDefaultSiteLocale, type SiteLocale } from "@/lib/site-locales";
import { localizedSitePageMetadata } from "@/lib/site-metadata";
import { adjacentPlatformEntries } from "./adjacent-platforms";
import { controlPlaneEntries } from "./control-planes";
import { directCompetitorEntries } from "./direct-competitors";
import { alternativesCopyEs } from "./i18n/es";
import { alternativesCopyJa } from "./i18n/ja";
import { alternativesCopyKo } from "./i18n/ko";
import { alternativesCopyZh } from "./i18n/zh";
import { alternativesCopyZhTw } from "./i18n/zh-tw";
import {
  ALTERNATIVE_VERIFIED_DATE_ISO,
  FOOTER_ALTERNATIVE_SLUGS,
  alternativePainPointSources,
} from "./sources";
import type { AlternativeEntry, AlternativeLocaleCopy, AlternativePage, AlternativeSlug } from "./types";

export { ALTERNATIVE_VERIFIED_DATE_ISO };
export type { AlternativePage } from "./types";

const ROUTE_SUFFIX = "-alternatives";

const allEntries: readonly AlternativeEntry[] = [
  ...directCompetitorEntries,
  ...controlPlaneEntries,
  ...adjacentPlatformEntries,
];

const localeCopyMap: Readonly<Record<NonDefaultSiteLocale, Readonly<Record<AlternativeSlug, AlternativeLocaleCopy>>>> = {
  zh: alternativesCopyZh,
  "zh-tw": alternativesCopyZhTw,
  ja: alternativesCopyJa,
  ko: alternativesCopyKo,
  es: alternativesCopyEs,
};

const localeDefaults: Readonly<Record<SiteLocale, {
  verifiedDate: string;
  eyebrow: (name: string) => string;
  metaTitle: (name: string) => string;
}>> = {
  en: {
    verifiedDate: "November 22, 2026",
    eyebrow: (name) => `${name} Alternative · ${name} vs xMatrix`,
    metaTitle: (name) => `${name} Alternatives (2026): ${name} vs xMatrix`,
  },
  zh: {
    verifiedDate: "2026 年 11 月 22 日",
    eyebrow: (name) => `${name} 替代方案 · ${name} vs xMatrix`,
    metaTitle: (name) => `${name} 替代方案 (2026)：${name} vs xMatrix`,
  },
  "zh-tw": {
    verifiedDate: "2026 年 11 月 22 日",
    eyebrow: (name) => `${name} 替代方案 · ${name} vs xMatrix`,
    metaTitle: (name) => `${name} 替代方案 (2026)：${name} vs xMatrix`,
  },
  ja: {
    verifiedDate: "2026年11月22日",
    eyebrow: (name) => `${name} 代替 · ${name} vs xMatrix`,
    metaTitle: (name) => `${name} 代替 (2026)：${name} vs xMatrix`,
  },
  ko: {
    verifiedDate: "2026년 11월 22일",
    eyebrow: (name) => `${name} 대안 · ${name} vs xMatrix`,
    metaTitle: (name) => `${name} 대안 (2026): ${name} vs xMatrix`,
  },
  es: {
    verifiedDate: "22 de noviembre de 2026",
    eyebrow: (name) => `Alternativa a ${name} · ${name} vs xMatrix`,
    metaTitle: (name) => `Alternativas a ${name} (2026): ${name} vs xMatrix`,
  },
};

function buildAlternativePage(entry: AlternativeEntry, locale: SiteLocale): AlternativePage {
  const routeSlug = `${entry.slug}${ROUTE_SUFFIX}`;
  const basePath = `/${routeSlug}`;
  const copy = locale === "en" ? entry : localeCopyMap[locale][entry.slug];
  const defaults = localeDefaults[locale];
  const pointSources = alternativePainPointSources[entry.slug];
  return {
    ...entry,
    ...copy,
    verifiedDate: copy.verifiedDate ?? defaults.verifiedDate,
    eyebrow: copy.eyebrow ?? defaults.eyebrow(entry.name),
    metaTitle: copy.metaTitle ?? defaults.metaTitle(entry.name),
    painPoints: copy.painPoints.map((point, index) => ({
      ...point,
      sources: pointSources[index] ?? point.sources,
    })),
    routeSlug,
    basePath,
    href: localizedPath(locale, basePath),
    verifiedDateIso: ALTERNATIVE_VERIFIED_DATE_ISO,
  };
}

export const alternativePages: readonly AlternativePage[] = allEntries.map((entry) => buildAlternativePage(entry, "en"));

export const footerAlternativePages: readonly AlternativePage[] = FOOTER_ALTERNATIVE_SLUGS.map((slug) => {
  const page = alternativePages.find((item) => item.slug === slug);
  if (!page) throw new Error(`Unknown footer alternative slug: ${slug}`);
  return page;
});

/** Retired competitor routes that redirect permanently to their current page. */
const legacyRouteRedirects: Readonly<Record<string, string>> = {
  "superset-alternatives": "/paradev-alternatives",
  "slock-alternatives": "/raft-alternatives",
  "lobechat-alternatives": "/lobehub-alternatives",
  "evermemos-alternatives": "/everos-alternatives",
  "google-jules-alternatives": "/jules-alternatives",
  // Claude Code is a harness xMatrix runs, not a competitor: send it to the guide for using it.
  "claude-code-alternatives": "/docs/agents",
};

const bySlug = new Map<AlternativeSlug, AlternativeEntry>(allEntries.map((entry) => [entry.slug, entry]));
const byRouteSlug = new Map<string, AlternativeEntry>(allEntries.map((entry) => [`${entry.slug}${ROUTE_SUFFIX}`, entry]));

export function findAlternativePageByRouteSlug(
  routeSlug: string,
  locale: SiteLocale = "en",
): AlternativePage | undefined {
  const entry = byRouteSlug.get(routeSlug);
  return entry ? buildAlternativePage(entry, locale) : undefined;
}

export function alternativePageMetadata(routeSlug: string, locale: SiteLocale): Metadata {
  const page = findAlternativePageByRouteSlug(routeSlug, locale);
  if (!page) return {};
  return localizedSitePageMetadata(locale, page.basePath, page.metaTitle, page.metaDescription);
}

export function findAlternativeRedirect(routeSlug: string): string | undefined {
  return legacyRouteRedirects[routeSlug];
}

export function relatedAlternatives(page: AlternativePage, locale: SiteLocale = "en"): AlternativePage[] {
  return page.relatedSlugs
    .map((slug) => bySlug.get(slug))
    .filter((entry): entry is AlternativeEntry => Boolean(entry))
    .map((entry) => buildAlternativePage(entry, locale));
}
