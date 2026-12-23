import type { Metadata } from "@/web/metadata";
import { DesktopDownload } from "@/components/landing/desktop-download";
import { Footer } from "@/components/landing/footer";
import { BreadcrumbJsonLd, Breadcrumbs, type BreadcrumbItem } from "@/components/shared/breadcrumbs";
import { Navbar } from "@/components/shared/navbar";
import { landingCopy } from "@/lib/landing-copy";
import { localizedPath, type SiteLocale } from "@/lib/site-locales";
import { localizedSitePageMetadata } from "@/lib/site-metadata";
import { sitePagesCopy } from "@/lib/site-pages-copy";
import { siteUrl } from "@/lib/site-url";

export function downloadPageMetadata(locale: SiteLocale): Metadata {
  const { metaTitle, metaDescription } = sitePagesCopy[locale].download;
  return localizedSitePageMetadata(locale, "/download", metaTitle, metaDescription);
}

export function DownloadPageView({ locale = "en" }: { locale?: SiteLocale }) {
  const breadcrumbs: readonly BreadcrumbItem[] = [
    { label: "xMatrix", href: localizedPath(locale, "/") },
    { label: landingCopy[locale].nav.download, href: localizedPath(locale, "/download") },
  ];
  return (
    <div className="site-page">
      <BreadcrumbJsonLd items={breadcrumbs} origin={siteUrl} />
      <Navbar locale={locale} />
      <main>
        <div className="x-container pt-24 -mb-14">
          <Breadcrumbs items={breadcrumbs} centered className="mb-0" />
        </div>
        <DesktopDownload locale={locale} />
      </main>
      <Footer locale={locale} basePath="/download" />
    </div>
  );
}
