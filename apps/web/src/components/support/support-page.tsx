import type { Metadata } from "@/web/metadata";
import Link from "@/web/link";

import { Footer } from "@/components/landing/footer";
import { BreadcrumbJsonLd, Breadcrumbs, type BreadcrumbItem } from "@/components/shared/breadcrumbs";
import { Navbar } from "@/components/shared/navbar";
import { localizedPath, type SiteLocale } from "@/lib/site-locales";
import { localizedSitePageMetadata } from "@/lib/site-metadata";
import { sitePagesCopy } from "@/lib/site-pages-copy";
import { siteUrl } from "@/lib/site-url";

export function supportPageMetadata(locale: SiteLocale): Metadata {
  const { metaTitle, metaDescription } = sitePagesCopy[locale].support;
  return localizedSitePageMetadata(locale, "/support", metaTitle, metaDescription);
}

export function SupportPageView({ locale = "en" }: { locale?: SiteLocale }) {
  const copy = sitePagesCopy[locale].support;
  const breadcrumbs: readonly BreadcrumbItem[] = [
    { label: "xMatrix", href: localizedPath(locale, "/") },
    { label: copy.title, href: localizedPath(locale, "/support") },
  ];
  return (
    <div className="site-page">
      <BreadcrumbJsonLd items={breadcrumbs} origin={siteUrl} />
      <Navbar locale={locale} />
      <main className="mx-auto max-w-3xl px-6 pb-20 pt-32">
        <Breadcrumbs items={breadcrumbs} className="mb-5" />
        <article className="page-document" data-editable="false">
          <h1>{copy.title}</h1>
          <p>{copy.intro}</p>
          <h2>{copy.contactHeading}</h2>
          <p>
            {copy.contactBefore}
            <a href="mailto:support@xmatrix.page?subject=xMatrix%20support">support@xmatrix.page</a>
            {copy.contactAfter}
          </p>
          <p>{copy.bugDetails}</p>
          <h2>{copy.setupHeading}</h2>
          <p>
            {copy.setupBefore}
            <Link href={localizedPath(locale, "/docs")}>{copy.setupLink}</Link>
            {copy.setupAfter}
          </p>
          <h3>{copy.resourcesHeading}</h3>
          <ul>
            <li><Link href={localizedPath(locale, "/docs/agents")}>{copy.agentsGuideLink}</Link></li>
            <li><Link href={localizedPath(locale, "/docs/connectors")}>{copy.connectorsGuideLink}</Link></li>
            <li><Link href={localizedPath(locale, "/docs/privacy")}>{copy.privacyGuideLink}</Link></li>
            <li><Link href={localizedPath(locale, "/download")}>{copy.downloadAppLink}</Link></li>
          </ul>
          <h2>{copy.subsHeading}</h2>
          <p>{copy.subsBody}</p>
        </article>
      </main>
      <Footer locale={locale} basePath="/support" />
    </div>
  );
}
