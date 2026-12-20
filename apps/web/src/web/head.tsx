import { siteUrl, shareImage } from "@/lib/site-url";
import type { Metadata } from "./metadata";

const absolute = (path: string) => new URL(path, siteUrl).href;
const description = "Bring every agent, person, and workstream into one shared space—visible, coordinated, and under your control.";
const defaultCard = {
  title: "xMatrix", siteName: "xMatrix", type: "website", description, images: [shareImage],
};

export function Head({ meta }: { meta: Metadata }) {
  const og: Metadata["openGraph"] = meta.openGraph ?? defaultCard;
  const twitter = meta.twitter;
  return <>
    <meta charSet="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
    <title>{meta.title ?? "xMatrix — Where people and AI agents work together"}</title>
    <meta name="description" content={meta.description ?? description} />
    {meta.referrer && <meta name="referrer" content={meta.referrer} />}
    {meta.robots && <meta name="robots" content={`${meta.robots.index ? "index" : "noindex"}, ${meta.robots.follow ? "follow" : "nofollow"}`} />}
    {meta.itunes && <meta name="apple-itunes-app" content={`app-id=${meta.itunes.appId}`} />}
    {[32, 48, 192, 512].map(size => <link key={size} rel="icon" type="image/png" sizes={`${size}x${size}`} href={`/icon-${size}.png`} />)}
    <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48 64x64 128x128 256x256" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180" />
    <link rel="manifest" href="/site.webmanifest" />
    {meta.alternates && <link rel="canonical" href={absolute(meta.alternates.canonical)} />}
    {Object.entries(meta.alternates?.languages ?? {}).map(([lang, href]) =>
      <link key={lang} rel="alternate" hrefLang={lang} href={absolute(href)} />)}
    {Object.entries({
      "og:title": og.title, "og:description": og.description, "og:site_name": og.siteName,
      "og:url": og.url && absolute(og.url), "og:type": og.type, "og:locale": og.locale,
      "article:published_time": og.publishedTime,
      "article:modified_time": og.modifiedTime,
    }).map(([property, value]) => value && <meta key={property} property={property} content={value} />)}
    {og.images?.map(image => {
      if (typeof image === "string") return <meta key={image} property="og:image" content={absolute(image)} />;
      return Object.entries(image).map(([field, value]) => <meta key={image.url + field}
        property={field === "url" ? "og:image" : `og:image:${field}`}
        content={field === "url" ? absolute(image.url) : String(value)} />);
    })}
    {twitter && <>
      <meta name="twitter:card" content={twitter.card} />
      {twitter.site && <meta name="twitter:site" content={twitter.site} />}
      {twitter.creator && <meta name="twitter:creator" content={twitter.creator} />}
      <meta name="twitter:title" content={twitter.title} />
      <meta name="twitter:description" content={twitter.description} />
      {twitter.images?.map(image => {
        const url = typeof image === "string" ? image : image.url;
        return <meta name="twitter:image" key={url} content={absolute(url)} />;
      })}
      {twitter.imageAlt && <meta name="twitter:image:alt" content={twitter.imageAlt} />}
    </>}
  </>;
}
