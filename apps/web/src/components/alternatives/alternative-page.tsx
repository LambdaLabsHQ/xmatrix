import Link from "@/web/link";
import { ArrowRight, Check, Plus } from "lucide-react";

import { AppWindow } from "@/components/landing/app-window";
import { Footer } from "@/components/landing/footer";
import { Breadcrumbs, breadcrumbListNode, type BreadcrumbItem } from "@/components/shared/breadcrumbs";
import { Navbar } from "@/components/shared/navbar";
import { LiquidGlassPill, WoodPanel } from "@/components/ui/material-surfaces";
import { relatedAlternatives, type AlternativePage } from "@/lib/alternatives";
import { SITE_LOCALES, localizedPath, type SiteLocale } from "@/lib/site-locales";
import { sitePagesCopy } from "@/lib/site-pages-copy";
import { appHref, shareImage, siteUrl } from "@/lib/site-url";

function alternativeBreadcrumbs(page: AlternativePage, locale: SiteLocale): readonly BreadcrumbItem[] {
  const chrome = sitePagesCopy[locale].alternatives;
  return [
    { label: "xMatrix", href: localizedPath(locale, "/") },
    { label: chrome.breadcrumbLabel(page.name), href: page.href },
  ];
}

function alternativeStructuredData(
  page: AlternativePage,
  locale: SiteLocale,
  breadcrumbs: readonly BreadcrumbItem[],
): string {
  const abs = (href: string) => new URL(href, siteUrl).href;
  const org = { "@type": "Organization", name: "xMatrix", url: abs("/") };
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        name: page.metaTitle,
        description: page.metaDescription,
        url: abs(page.href),
        inLanguage: SITE_LOCALES[locale].htmlLang,
        dateModified: page.verifiedDateIso,
        publisher: org,
        primaryImageOfPage: abs(shareImage.url),
      },
      breadcrumbListNode(breadcrumbs, siteUrl),
      {
        "@type": "FAQPage",
        mainEntity: page.faqs.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.answer,
          },
        })),
      },
    ],
  }).replace(/</gu, "\\u003c");
}

export function AlternativeDetailPage({
  page,
  locale = "en",
}: {
  page: AlternativePage;
  locale?: SiteLocale;
}) {
  const siblings = relatedAlternatives(page, locale);
  const chrome = sitePagesCopy[locale].alternatives;
  const breadcrumbs = alternativeBreadcrumbs(page, locale);
  const downloadHref = localizedPath(locale, "/download");
  const docsHref = localizedPath(locale, "/docs");

  return (
    <div className="site-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: alternativeStructuredData(page, locale, breadcrumbs) }}
      />
      <Navbar locale={locale} />
      <main>
        <section className="mx-auto max-w-5xl px-6 pt-32 pb-12">
          <Breadcrumbs items={breadcrumbs} className="mb-5" />
          <h1 className="site-display max-w-4xl text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            {page.headline}
          </h1>
          <p className="mt-6 max-w-3xl text-lg leading-8 text-muted-foreground">{page.lead}</p>

          {page.statusNote && (
            <div className="site-paper-sheet mt-6 border-[var(--site-wood-deep)]/40 p-4 text-sm leading-6 font-semibold text-foreground">
              {page.statusNote}
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <WoodPanel
              as={Link}
              href={appHref("/login")}
              rel="nofollow"
              className="site-wood-pill inline-flex h-12 items-center gap-2 px-6 text-sm"
            >
              {chrome.startFreeCta}
              <ArrowRight className="size-4" aria-hidden />
            </WoodPanel>
            <Link
              href={downloadHref}
              className="inline-flex h-12 items-center rounded-full border border-[var(--site-wood-line)] px-5 text-sm font-semibold text-foreground transition-colors hover:bg-foreground/[0.04]"
            >
              {chrome.downloadCta}
            </Link>
            <Link
              href={docsHref}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              {chrome.readDocsCta}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-8">
          <div className="mx-auto max-w-5xl">
            <p className="x-eyebrow inline-flex items-center rounded-full border border-[oklch(0.28_0.018_232/0.16)] bg-[linear-gradient(135deg,oklch(1_0_0/0.58),oklch(1_0_0/0.24))] px-3 py-1 text-[0.625rem] font-bold tracking-[0.2em] text-[oklch(0.42_0.02_232)] uppercase shadow-[inset_0_1px_0_oklch(1_0_0/0.6)]">{chrome.meetEyebrow}</p>
            <h2 className="site-display mt-2 text-2xl font-semibold text-foreground sm:text-3xl">
              {chrome.meetHeading}
            </h2>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground sm:text-base">
              {page.productCaption}
            </p>
          </div>
          <div className="mt-8">
            <AppWindow />
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-6 py-12">
          <h2 className="site-display text-2xl font-semibold text-foreground sm:text-3xl">
            {chrome.whyHeading(page.name)}
          </h2>
          <div className="mt-8 grid gap-5">
            {page.painPoints.map((point, index) => (
              <article key={point.title} className="site-paper-sheet p-6 sm:p-8">
                <p className="text-xs font-bold tracking-wider text-[var(--site-wood-deep)] uppercase">
                  0{index + 1} · {chrome.gapSuffix(page.name)}
                </p>
                <h3 className="mt-2 text-xl font-semibold text-foreground">{point.title}</h3>
                <p className="mt-3 text-sm leading-7 text-muted-foreground sm:text-base">{point.problem}</p>
                {point.sources && point.sources.length > 0 && (
                  <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span>{chrome.sourcesLabel}:</span>
                    {point.sources.map((src, srcIdx) => (
                      <span key={src.href} className="inline-flex items-center gap-2">
                        {srcIdx > 0 && <span aria-hidden>·</span>}
                        <a
                          href={src.href}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="underline decoration-foreground/25 underline-offset-2 transition-colors hover:text-foreground"
                        >
                          {src.label}
                        </a>
                      </span>
                    ))}
                  </p>
                )}
                <div className="mt-5 border-t border-[var(--site-wood-line)] pt-4">
                  <p className="text-xs font-bold tracking-wider text-foreground uppercase">
                    {chrome.xmatrixAnswerLabel}
                  </p>
                  <p className="mt-1.5 text-sm leading-7 text-foreground/90 sm:text-base">{point.xmatrixAnswer}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-6 py-12">
          <h2 className="site-display text-2xl font-semibold text-foreground sm:text-3xl">
            {chrome.atAGlanceHeading(page.name)}
          </h2>
          <div className="site-paper-sheet mt-6 overflow-x-auto">
            <table className="w-full min-w-[38rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--site-wood-line)]">
                  <th className="w-1/4 px-5 py-4 font-semibold text-muted-foreground">{chrome.dimensionCol}</th>
                  <th className="w-[37.5%] px-5 py-4 font-semibold text-foreground">xMatrix</th>
                  <th className="w-[37.5%] px-5 py-4 font-semibold text-muted-foreground">{page.name}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--site-wood-line)]">
                {page.comparisonRows.map((row) => (
                  <tr key={row.dimension} className="align-top">
                    <th scope="row" className="px-5 py-4 font-semibold text-foreground">
                      {row.dimension}
                    </th>
                    <td className="px-5 py-4 leading-6 text-foreground">{row.xmatrix}</td>
                    <td className="px-5 py-4 leading-6 text-muted-foreground">{row.competitor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-6 py-12">
          <h2 className="site-display text-2xl font-semibold text-foreground sm:text-3xl">
            {chrome.stayVsSwitchHeading(page.name)}
          </h2>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <div className="site-paper-sheet p-6">
              <h3 className="text-base font-semibold text-foreground">{chrome.stayIf(page.name)}</h3>
              <ul className="mt-4 space-y-3">
                {page.stayWhen.map((item) => (
                  <li key={item} className="flex gap-2.5 text-sm leading-6 text-muted-foreground">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground/60" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="site-paper-sheet p-6">
              <h3 className="text-base font-semibold text-foreground">{chrome.switchIf}</h3>
              <ul className="mt-4 space-y-3">
                {page.switchWhen.map((item) => (
                  <li key={item} className="flex gap-2.5 text-sm leading-6 text-foreground/90">
                    <Check className="mt-1 size-4 shrink-0 text-[var(--site-wood-deep)]" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-6 py-12">
          <h2 className="site-display text-2xl font-semibold text-foreground sm:text-3xl">
            {chrome.movingHeading(page.name)}
          </h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {page.migrationSteps.map((step, index) => (
              <div key={step.title} className="site-paper-sheet p-6">
                <p className="text-xs font-bold tracking-wider text-[var(--site-wood-deep)] uppercase">
                  {chrome.stepLabel(index + 1)}
                </p>
                <h3 className="mt-2 text-base font-semibold text-foreground">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.detail}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-6 py-12">
          <h2 className="site-display text-2xl font-semibold text-foreground sm:text-3xl">
            {chrome.faqHeading}
          </h2>
          <div className="mt-8 max-w-3xl divide-y divide-foreground/10 border-y border-foreground/10">
            {page.faqs.map((item) => (
              <details key={item.question} className="site-faq group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-base font-semibold text-foreground">
                  {item.question}
                  <Plus
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-45"
                    aria-hidden
                  />
                </summary>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-6 pt-6 pb-14">
          <WoodPanel className="p-8 sm:p-10">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="max-w-2xl">
                <h2 className="site-display text-2xl font-semibold sm:text-3xl">
                  {chrome.finalHeading}
                </h2>
                <p className="mt-3 text-sm leading-6">{chrome.finalBody}</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <LiquidGlassPill
                  as={Link}
                  href={appHref("/login")}
                  rel="nofollow"
                  className="inline-flex h-11 items-center gap-2 px-5 text-sm font-semibold"
                >
                  {chrome.startFreeShort}
                  <ArrowRight className="size-4" aria-hidden />
                </LiquidGlassPill>
                <LiquidGlassPill
                  as={Link}
                  href={downloadHref}
                  className="inline-flex h-11 items-center px-5 text-sm font-semibold"
                >
                  {chrome.downloadShort}
                </LiquidGlassPill>
              </div>
            </div>
          </WoodPanel>
        </section>

        <section className="mx-auto max-w-5xl px-6 pt-2 pb-10">
          <h2 className="text-sm font-bold tracking-wider text-muted-foreground uppercase">
            {chrome.relatedGuidesHeading}
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {chrome.relatedGuides.map((guideItem) => (
              <Link
                key={guideItem.basePath}
                href={localizedPath(locale, guideItem.basePath)}
                className="site-paper-sheet group flex items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-foreground transition-colors hover:border-foreground/30"
              >
                <span>{guideItem.label}</span>
                <ArrowRight className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
            ))}
          </div>
        </section>

        {siblings.length > 0 && (
          <section className="mx-auto max-w-5xl px-6 pt-4 pb-24">
            <h2 className="text-sm font-bold tracking-wider text-muted-foreground uppercase">
              {chrome.moreComparisons}
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {siblings.map((sibling) => (
                <Link
                  key={sibling.slug}
                  href={sibling.href}
                  className="site-paper-sheet group flex items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-foreground transition-colors hover:border-foreground/30"
                >
                  <span>{chrome.linkLabel(sibling.name)}</span>
                  <ArrowRight className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer locale={locale} basePath={page.basePath} />
    </div>
  );
}
