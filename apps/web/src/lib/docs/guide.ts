import type { Metadata } from "@/web/metadata";
import { pageBlocks } from "@xmatrix/protocol";

import { localizedPath, type SiteLocale } from "@/lib/site-locales";
import { localizedSitePageMetadata } from "@/lib/site-metadata";

import agentsEn from "../../../../../docs/guide/agents.md?raw";
import aiAppsEn from "../../../../../docs/guide/ai-apps.md?raw";
import cliEn from "../../../../../docs/guide/cli.md?raw";
import conceptsEn from "../../../../../docs/guide/concepts.md?raw";
import connectorsEn from "../../../../../docs/guide/connectors.md?raw";
import indexEn from "../../../../../docs/guide/index.md?raw";
import pagesEn from "../../../../../docs/guide/pages.md?raw";
import privacyEn from "../../../../../docs/guide/privacy.md?raw";
import programsEn from "../../../../../docs/guide/programs.md?raw";
import projectWikiEn from "../../../../../docs/guide/project-wiki.md?raw";
import syntaxEn from "../../../../../docs/guide/syntax.md?raw";

import agentsZh from "../../../../../docs/guide/i18n/zh/agents.md?raw";
import aiAppsZh from "../../../../../docs/guide/i18n/zh/ai-apps.md?raw";
import cliZh from "../../../../../docs/guide/i18n/zh/cli.md?raw";
import conceptsZh from "../../../../../docs/guide/i18n/zh/concepts.md?raw";
import connectorsZh from "../../../../../docs/guide/i18n/zh/connectors.md?raw";
import indexZh from "../../../../../docs/guide/i18n/zh/index.md?raw";
import pagesZh from "../../../../../docs/guide/i18n/zh/pages.md?raw";
import privacyZh from "../../../../../docs/guide/i18n/zh/privacy.md?raw";
import programsZh from "../../../../../docs/guide/i18n/zh/programs.md?raw";
import projectWikiZh from "../../../../../docs/guide/i18n/zh/project-wiki.md?raw";
import syntaxZh from "../../../../../docs/guide/i18n/zh/syntax.md?raw";

import agentsZhTw from "../../../../../docs/guide/i18n/zh-tw/agents.md?raw";
import aiAppsZhTw from "../../../../../docs/guide/i18n/zh-tw/ai-apps.md?raw";
import cliZhTw from "../../../../../docs/guide/i18n/zh-tw/cli.md?raw";
import conceptsZhTw from "../../../../../docs/guide/i18n/zh-tw/concepts.md?raw";
import connectorsZhTw from "../../../../../docs/guide/i18n/zh-tw/connectors.md?raw";
import indexZhTw from "../../../../../docs/guide/i18n/zh-tw/index.md?raw";
import pagesZhTw from "../../../../../docs/guide/i18n/zh-tw/pages.md?raw";
import privacyZhTw from "../../../../../docs/guide/i18n/zh-tw/privacy.md?raw";
import programsZhTw from "../../../../../docs/guide/i18n/zh-tw/programs.md?raw";
import projectWikiZhTw from "../../../../../docs/guide/i18n/zh-tw/project-wiki.md?raw";
import syntaxZhTw from "../../../../../docs/guide/i18n/zh-tw/syntax.md?raw";

import agentsJa from "../../../../../docs/guide/i18n/ja/agents.md?raw";
import aiAppsJa from "../../../../../docs/guide/i18n/ja/ai-apps.md?raw";
import cliJa from "../../../../../docs/guide/i18n/ja/cli.md?raw";
import conceptsJa from "../../../../../docs/guide/i18n/ja/concepts.md?raw";
import connectorsJa from "../../../../../docs/guide/i18n/ja/connectors.md?raw";
import indexJa from "../../../../../docs/guide/i18n/ja/index.md?raw";
import pagesJa from "../../../../../docs/guide/i18n/ja/pages.md?raw";
import privacyJa from "../../../../../docs/guide/i18n/ja/privacy.md?raw";
import programsJa from "../../../../../docs/guide/i18n/ja/programs.md?raw";
import projectWikiJa from "../../../../../docs/guide/i18n/ja/project-wiki.md?raw";
import syntaxJa from "../../../../../docs/guide/i18n/ja/syntax.md?raw";

import agentsKo from "../../../../../docs/guide/i18n/ko/agents.md?raw";
import aiAppsKo from "../../../../../docs/guide/i18n/ko/ai-apps.md?raw";
import cliKo from "../../../../../docs/guide/i18n/ko/cli.md?raw";
import conceptsKo from "../../../../../docs/guide/i18n/ko/concepts.md?raw";
import connectorsKo from "../../../../../docs/guide/i18n/ko/connectors.md?raw";
import indexKo from "../../../../../docs/guide/i18n/ko/index.md?raw";
import pagesKo from "../../../../../docs/guide/i18n/ko/pages.md?raw";
import privacyKo from "../../../../../docs/guide/i18n/ko/privacy.md?raw";
import programsKo from "../../../../../docs/guide/i18n/ko/programs.md?raw";
import projectWikiKo from "../../../../../docs/guide/i18n/ko/project-wiki.md?raw";
import syntaxKo from "../../../../../docs/guide/i18n/ko/syntax.md?raw";

import agentsEs from "../../../../../docs/guide/i18n/es/agents.md?raw";
import aiAppsEs from "../../../../../docs/guide/i18n/es/ai-apps.md?raw";
import cliEs from "../../../../../docs/guide/i18n/es/cli.md?raw";
import conceptsEs from "../../../../../docs/guide/i18n/es/concepts.md?raw";
import connectorsEs from "../../../../../docs/guide/i18n/es/connectors.md?raw";
import indexEs from "../../../../../docs/guide/i18n/es/index.md?raw";
import pagesEs from "../../../../../docs/guide/i18n/es/pages.md?raw";
import privacyEs from "../../../../../docs/guide/i18n/es/privacy.md?raw";
import programsEs from "../../../../../docs/guide/i18n/es/programs.md?raw";
import projectWikiEs from "../../../../../docs/guide/i18n/es/project-wiki.md?raw";
import syntaxEs from "../../../../../docs/guide/i18n/es/syntax.md?raw";

type GuideSourceEntry = [file: string, markdown: string];

const sourcesByLocale: Readonly<Record<SiteLocale, readonly GuideSourceEntry[]>> = {
  en: [
    ["index", indexEn],
    ["project-wiki", projectWikiEn],
    ["concepts", conceptsEn],
    ["syntax", syntaxEn],
    ["agents", agentsEn],
    ["pages", pagesEn],
    ["programs", programsEn],
    ["connectors", connectorsEn],
    ["ai-apps", aiAppsEn],
    ["cli", cliEn],
    ["privacy", privacyEn],
  ],
  zh: [
    ["index", indexZh],
    ["project-wiki", projectWikiZh],
    ["concepts", conceptsZh],
    ["syntax", syntaxZh],
    ["agents", agentsZh],
    ["pages", pagesZh],
    ["programs", programsZh],
    ["connectors", connectorsZh],
    ["ai-apps", aiAppsZh],
    ["cli", cliZh],
    ["privacy", privacyZh],
  ],
  "zh-tw": [
    ["index", indexZhTw],
    ["project-wiki", projectWikiZhTw],
    ["concepts", conceptsZhTw],
    ["syntax", syntaxZhTw],
    ["agents", agentsZhTw],
    ["pages", pagesZhTw],
    ["programs", programsZhTw],
    ["connectors", connectorsZhTw],
    ["ai-apps", aiAppsZhTw],
    ["cli", cliZhTw],
    ["privacy", privacyZhTw],
  ],
  ja: [
    ["index", indexJa],
    ["project-wiki", projectWikiJa],
    ["concepts", conceptsJa],
    ["syntax", syntaxJa],
    ["agents", agentsJa],
    ["pages", pagesJa],
    ["programs", programsJa],
    ["connectors", connectorsJa],
    ["ai-apps", aiAppsJa],
    ["cli", cliJa],
    ["privacy", privacyJa],
  ],
  ko: [
    ["index", indexKo],
    ["project-wiki", projectWikiKo],
    ["concepts", conceptsKo],
    ["syntax", syntaxKo],
    ["agents", agentsKo],
    ["pages", pagesKo],
    ["programs", programsKo],
    ["connectors", connectorsKo],
    ["ai-apps", aiAppsKo],
    ["cli", cliKo],
    ["privacy", privacyKo],
  ],
  es: [
    ["index", indexEs],
    ["project-wiki", projectWikiEs],
    ["concepts", conceptsEs],
    ["syntax", syntaxEs],
    ["agents", agentsEs],
    ["pages", pagesEs],
    ["programs", programsEs],
    ["connectors", connectorsEs],
    ["ai-apps", aiAppsEs],
    ["cli", cliEs],
    ["privacy", privacyEs],
  ],
};

export interface GuidePage {
  /** File name without `.md`; `index` is the guide's first page. */
  file: string;
  basePath: string;
  href: string;
  /** The page's heading, as the guide's own navigation names it. */
  title: string;
  /** What a search result shows: the file's front matter `title` and `description`. */
  searchTitle: string;
  description: string;
  /** The Markdown below the title. */
  body: string;
  sections: { id: string; title: string }[];
}

function guideBasePath(file: string): string {
  return file === "index" ? "/docs" : `/docs/${file}`;
}

/** A file opens with `---`, `title: "…"`, `description: "…"`, `---`; GitHub draws that as a table. */
const FRONT_MATTER = /^---\ntitle: "([^"\n]+)"\ndescription: "([^"\n]+)"\n---\n+/u;

function parseGuidePages(locale: SiteLocale): GuidePage[] {
  return sourcesByLocale[locale].map(([file, raw]) => {
    const source = raw.replaceAll("\r\n", "\n");
    const frontMatter = FRONT_MATTER.exec(source);
    if (!frontMatter) throw new Error(`guide/${locale}/${file}.md needs a front matter title and description`);
    const markdown = source.slice(frontMatter[0].length);
    const [title, ...sections] = pageBlocks(markdown).filter((block) => block.depth === 1 || block.depth === 2);
    const basePath = guideBasePath(file);
    return {
      file,
      basePath,
      href: localizedPath(locale, basePath),
      title: title!.title,
      searchTitle: frontMatter[1]!,
      description: frontMatter[2]!,
      body: markdown.slice(markdown.indexOf("\n", title!.start) + 1),
      sections: sections.map((block) => ({ id: block.id, title: block.title })),
    };
  });
}

const parsedByLocale = new Map<SiteLocale, GuidePage[]>();

export function guidePagesForLocale(locale: SiteLocale): GuidePage[] {
  let pages = parsedByLocale.get(locale);
  if (!pages) {
    pages = parseGuidePages(locale);
    parsedByLocale.set(locale, pages);
  }
  return pages;
}


export function findGuidePage(slug: string[] = [], locale: SiteLocale = "en"): GuidePage | undefined {
  if (slug.length > 1) return undefined;
  return guidePagesForLocale(locale).find(
    (page) => page.file === (slug[0] ?? "index") && (slug.length === 0 || page.file !== "index"),
  );
}

export function guidePageMetadata(slug: string[] | undefined, locale: SiteLocale): Metadata {
  const page = findGuidePage(slug, locale);
  if (!page) return {};
  return localizedSitePageMetadata(locale, page.basePath, page.searchTitle, page.description, "article");
}

/** `syntax.md#mentions` as written in the guide becomes `/docs/syntax#mentions` (or localized equivalent). */
export function guideLinkHref(href: string, locale: SiteLocale = "en"): string {
  const link = /^([a-z-]+)\.md(#.*)?$/u.exec(href);
  return link ? localizedPath(locale, guideBasePath(link[1]!)) + (link[2] ?? "") : href;
}
