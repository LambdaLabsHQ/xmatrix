import SiteFrame from "@/components/site-document";
import { AlternativeDetailPage } from "@/components/alternatives/alternative-page";
import { findAlternativePageByRouteSlug } from "@/lib/alternatives";
import type { SiteLocale } from "@/lib/site-locales";

type ArticleProps = { locale: SiteLocale; slug: string };

export function Comparison({ locale, slug }: ArticleProps) {
  const page = findAlternativePageByRouteSlug(slug, locale);
  if (!page) throw new Error(`Missing comparison: ${locale}/${slug}`);
  return <SiteFrame><AlternativeDetailPage locale={locale} page={page} /></SiteFrame>;
}
