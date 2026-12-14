import SiteFrame from "@/components/site-document";
import { GuideDocument } from "@/components/docs/guide-document";
import { findGuidePage } from "@/lib/docs/guide";
import type { SiteLocale } from "@/lib/site-locales";

type ArticleProps = { locale: SiteLocale; slug: string };

export function Article({ locale, slug }: ArticleProps) {
  const page = findGuidePage(slug === "index" ? [] : [slug], locale);
  if (!page) throw new Error(`Missing guide: ${locale}/${slug}`);
  return <SiteFrame><GuideDocument locale={locale} page={page} /></SiteFrame>;
}
