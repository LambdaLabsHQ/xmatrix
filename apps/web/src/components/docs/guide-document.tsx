import { DOCS_PAGE_CLASS, DOCS_ARTICLE_CLASS } from "./document-style";
import Link from "@/web/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import Markdown from "react-markdown";
import { pageHeadingSlug } from "@xmatrix/protocol";

import { Footer } from "@/components/landing/footer";
import { MermaidMarkdownPre } from "@/components/document/mermaid-diagram";
import { MathMarkdownCode } from "@/components/document/math-formula";
import { Breadcrumbs, breadcrumbListNode, type BreadcrumbItem } from "@/components/shared/breadcrumbs";
import { Navbar } from "@/components/shared/navbar";
import { guideLinkHref, guidePagesForLocale, type GuidePage } from "@/lib/docs/guide";
import { markdownRemarkPlugins } from "@/lib/markdown-plugins";
import { SITE_LOCALES, localizedPath, type SiteLocale } from "@/lib/site-locales";
import { sitePagesCopy } from "@/lib/site-pages-copy";
import { appUrl, shareImage, shareSiteUrl, siteUrl } from "@/lib/site-url";
import { REPOSITORY_URL } from "@/lib/star-prompt";

function plainText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(plainText).join("");
  if (node && typeof node === "object" && "props" in node) {
    return plainText((node.props as { children?: ReactNode }).children);
  }
  return "";
}

/** A heading carries the id GitHub gives it, so `#section` links work in both places. */
function heading(Tag: "h2" | "h3") {
  return function GuideHeading({ children }: ComponentPropsWithoutRef<"h2">) {
    return <Tag id={pageHeadingSlug(plainText(children))}>{children}</Tag>;
  };
}

const NOFOLLOW_APP_PREFIXES = ["/app", "/login", "/console"] as const;

function isNoFollowAppHref(href: string): boolean {
  try {
    const parsed = new URL(href, siteUrl);
    const sameParty =
      href.startsWith("/") ||
      parsed.origin === siteUrl.origin ||
      parsed.origin === appUrl.origin ||
      parsed.hostname === "xmatrix.page";
    if (!sameParty) return false;
    return NOFOLLOW_APP_PREFIXES.some(
      (prefix) => parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`),
    );
  } catch {
    return false;
  }
}

function isFirstPartySiteHref(href: string): boolean {
  try {
    const parsed = new URL(href);
    return parsed.origin === siteUrl.origin || parsed.origin === shareSiteUrl.origin;
  } catch {
    return false;
  }
}

function guideComponents(locale: SiteLocale) {
  function GuideLink({ href = "", children }: ComponentPropsWithoutRef<"a">) {
    const target = guideLinkHref(href, locale);
    const nofollow = isNoFollowAppHref(target);
    if (target.startsWith("/") || target.startsWith("#")) {
      return <Link href={target} rel={nofollow ? "nofollow" : undefined}>{children}</Link>;
    }
    if (nofollow) {
      return <a href={target} rel="nofollow">{children}</a>;
    }
    if (isFirstPartySiteHref(target)) {
      return <a href={target}>{children}</a>;
    }
    return <a href={target} rel="noreferrer">{children}</a>;
  }

  return {
    h2: heading("h2"),
    h3: heading("h3"),
    a: GuideLink,
    code: MathMarkdownCode,
    pre: ({ children, ...props }: ComponentPropsWithoutRef<"pre">) => <MermaidMarkdownPre {...props}>{children}</MermaidMarkdownPre>,
    // A wide table scrolls inside its own frame instead of widening the page.
    table: ({ children }: ComponentPropsWithoutRef<"table">) => <div className="docs-table overflow-x-auto"><table>{children}</table></div>,
  };
}

function guideBreadcrumbs(page: GuidePage, locale: SiteLocale): readonly BreadcrumbItem[] {
  const chrome = sitePagesCopy[locale].docs;
  return [
    { label: "xMatrix", href: localizedPath(locale, "/") },
    { label: chrome.docsBreadcrumb, href: localizedPath(locale, "/docs") },
    ...(page.file === "index" ? [] : [{ label: page.title, href: page.href }]),
  ];
}

/** What the page is, for search engines: an article of the guide, and where it sits in the site. */
function guideStructuredData(page: GuidePage, locale: SiteLocale, breadcrumbs: readonly BreadcrumbItem[]): string {
  const url = (href: string) => new URL(href, siteUrl).href;
  const publisher = { "@type": "Organization", name: "xMatrix", url: url("/") };
  return JSON.stringify({ "@context": "https://schema.org", "@graph": [
    { "@type": "TechArticle", headline: page.title, description: page.description, url: url(page.href),
      mainEntityOfPage: url(page.href), inLanguage: SITE_LOCALES[locale].htmlLang, author: publisher, publisher,
      image: url(shareImage.url) },
    breadcrumbListNode(breadcrumbs, siteUrl),
  ] }).replace(/</gu, "\\u003c");
}

/** Shared paper background and article typography overrides for docs and release-notes pages. */
const DOCS_LABEL_CLASS = "docs-label mb-2 px-3 text-[12px] font-bold text-muted-foreground";
const DOCS_RAIL_CLASS = "sticky top-[6.5rem] flex max-h-[calc(100dvh-8rem)] flex-col self-start overflow-y-auto";

/**
 * One page of the user guide. The text is drawn with the styles an xMatrix
 * page uses (`page-document`), so the guide reads like a page in the app.
 */
export function GuideDocument({ page, locale = "en" }: { page: GuidePage; locale?: SiteLocale }) {
  const pages = guidePagesForLocale(locale);
  const position = pages.findIndex((entry) => entry.file === page.file);
  const previous = pages[position - 1];
  const next = pages[position + 1];
  const chrome = sitePagesCopy[locale].docs;
  const breadcrumbs = guideBreadcrumbs(page, locale);
  const components = guideComponents(locale);

  return (
    <div className={DOCS_PAGE_CLASS}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: guideStructuredData(page, locale, breadcrumbs) }} />
      <Navbar locale={locale} />
      <main className="docs-shell mx-auto block max-w-[76rem] px-5 pt-[5.5rem] pb-16 md:grid md:grid-cols-[13rem_minmax(0,1fr)] md:justify-between md:gap-12 md:px-6 md:pt-[7.5rem] md:pb-24 min-[1101px]:grid-cols-[13rem_minmax(0,46rem)_12rem]">
        <nav
          className={`docs-nav ${DOCS_RAIL_CLASS} max-md:static max-md:mx-[-1.25rem] max-md:mb-6 max-md:max-h-none max-md:flex-row max-md:overflow-x-auto max-md:px-3 max-md:[scrollbar-width:none] [&_a]:rounded-lg [&_a]:px-3 [&_a]:py-[0.4rem] [&_a]:text-[14px] [&_a]:font-medium [&_a]:text-[color-mix(in_oklab,var(--foreground)_68%,transparent)] [&_a]:hover:text-foreground [&_a[aria-current='page']]:bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)] [&_a[aria-current='page']]:font-[650] [&_a[aria-current='page']]:text-foreground max-md:[&_a]:whitespace-nowrap`}
          aria-label={chrome.guideLabel}
        >
          <p className={`${DOCS_LABEL_CLASS} max-md:hidden`}>{chrome.guideLabel}</p>
          {pages.map((entry) => (
            <Link key={entry.file} href={entry.href} aria-current={entry.file === page.file ? "page" : undefined}>
              {entry.title}
            </Link>
          ))}
        </nav>
        <div className="docs-main">
          <Breadcrumbs items={breadcrumbs} className="mb-4" />
          <article className={DOCS_ARTICLE_CLASS} data-editable="false">
            <h1>{page.title}</h1>
            <Markdown remarkPlugins={markdownRemarkPlugins} components={components}>{page.body}</Markdown>
          </article>
          <footer className="docs-foot mt-16 flex flex-col gap-6">
            <div className="docs-pager flex justify-between gap-4 [&_a]:flex [&_a]:flex-col [&_a]:gap-0.5 [&_a]:text-[15px] [&_a]:font-[650] [&_a_span]:text-[12px] [&_a_span]:font-medium [&_a_span]:text-muted-foreground [&_a[rel='next']]:ml-auto [&_a[rel='next']]:text-right">
              {previous && <Link href={previous.href} rel="prev"><span>{chrome.previous}</span>{previous.title}</Link>}
              {next && <Link href={next.href} rel="next"><span>{chrome.next}</span>{next.title}</Link>}
            </div>
            <a className="docs-source text-[12px] font-medium text-muted-foreground hover:text-foreground" href={`${REPOSITORY_URL}/blob/main/docs/guide/${page.file}.md`} rel="noreferrer">
              {chrome.viewOnGithub}
            </a>
          </footer>
        </div>
        {page.sections.length > 0 && (
          <nav
            className={`docs-toc ${DOCS_RAIL_CLASS} max-[1100px]:hidden [&_a]:px-3 [&_a]:py-1 [&_a]:text-[13px] [&_a]:leading-[1.4] [&_a]:text-muted-foreground [&_a]:hover:text-foreground`}
            aria-label={chrome.onThisPage}
          >
            <p className={DOCS_LABEL_CLASS}>{chrome.onThisPage}</p>
            {page.sections.map((section) => <a key={section.id} href={`#${section.id}`}>{section.title}</a>)}
          </nav>
        )}
      </main>
      <Footer locale={locale} basePath={page.basePath} />
    </div>
  );
}
