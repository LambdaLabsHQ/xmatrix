import SiteFrame from "@/components/site-document";
import { Home } from "@/components/landing/home";
import { DownloadPageView } from "@/components/landing/download-page-view";
import { SupportPageView } from "@/components/support/support-page";
import type { SiteLocale } from "@/lib/site-locales";
import * as terms from "@/app/(en)/terms/page";
import * as cookies from "@/app/(en)/cookies/page";
import * as privacy from "@/app/(en)/privacy/page";
import * as subprocessors from "@/app/(en)/subprocessors/page";

export const legalPages = { terms, cookies, privacy, subprocessors };

export function StaticPage({ locale, kind }: { locale: SiteLocale; kind: "home" | "download" | "support" | keyof typeof legalPages }) {
  const Page = kind === "home" ? Home : kind === "download" ? DownloadPageView :
    kind === "support" ? SupportPageView : legalPages[kind].default;
  return <SiteFrame><Page locale={locale} /></SiteFrame>;
}
