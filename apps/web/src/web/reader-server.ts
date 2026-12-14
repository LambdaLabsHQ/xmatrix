import { canonicalPublicShareSegment, parsePublicShareSegment, publicSharePath, releaseNotesPath } from "@xmatrix/protocol";
import { appHref, appUrl, isLegacyHost, siteUrl } from "@/lib/site-url";
import { buildPublicPageMetadata, nonPublicReaderAppRedirect, requestHost } from "@/lib/pages/public-page";
import { loadPublicPageById, loadPublicChannelById, loadPublicPage, loadPublicChannel } from "@/lib/pages/public-page-load";
import { fetchDevRelease, fetchLatestStableAndroidRelease, fetchLatestStableCliRelease,
  fetchLatestStableDesktopMacRelease, fetchPublishedReleaseNotes } from "@/lib/github-release";
import { releaseMetadata } from "@/app/(en)/releases/[version]/page";
import type { Metadata } from "./metadata";
import type { ReaderData } from "./reader";

export interface ReaderDocument {
  data: ReaderData;
  meta: Metadata;
  validator?: { etag: string; segment: string };
}

export function redirect(location: string, status = 307) {
  return new Response(null, { status, headers: { location, "cache-control": "private, no-store" } });
}

export async function sharedDocument(url: URL, headers: Headers): Promise<ReaderDocument | Response | undefined> {
  const match = /^\/(p|f)\/([^/]+)(?:\/([^/]+))?$/u.exec(url.pathname);
  if (!match) return;
  const kind = match[1] === "f" ? "channel" : "page";
  const raw = decodeURIComponent(match[2]);
  const id = match[3] && decodeURIComponent(match[3]);
  const short = id ? undefined : parsePublicShareSegment(raw);
  if (!short && !id) return;
  const host = requestHost(headers) || url.host;
  const preview = url.searchParams.get("preview") === "1";
  const loaded = short
    ? await (kind === "page" ? loadPublicPageById : loadPublicChannelById)(short.publicId)
    : await (kind === "page" ? loadPublicPage : loadPublicChannel)(raw, id!);

  if (!loaded) {
    const toApp = nonPublicReaderAppRedirect(host, url.pathname as `/${string}`);
    if (toApp) return redirect(toApp);
    return {
      meta: { title: kind === "channel" ? "Shared flow · xMatrix" : "Shared page · xMatrix",
        robots: { index: false, follow: false } },
      data: { type: "gate", props: short ? { kind, publicId: short.publicId, rawSegment: raw } :
        { kind, spaceId: raw, pageId: id! } },
    };
  }

  const { page, present, etag } = loaded;
  const onSecondaryHost = isLegacyHost(host) || (siteUrl.origin !== appUrl.origin && host === appUrl.host);
  const publicId = page.publicId ?? short?.publicId;
  const target = publicId && { publicId, publicSlug: page.publicSlug, title: page.title };
  const segment = target && canonicalPublicShareSegment(target);
  if (target && (!short || raw !== segment || onSecondaryHost)) {
    const path = publicSharePath(kind, target) + (preview ? "?preview=1" : "");
    return redirect(onSecondaryHost || siteUrl.origin !== appUrl.origin ? new URL(path, siteUrl).href : path, 308);
  }
  if (!target && isLegacyHost(host)) return redirect(new URL(url.pathname, siteUrl).href, 308);

  const space = encodeURIComponent(page.spaceId);
  const item = encodeURIComponent(page.pageId);
  const openInAppHref = short ? appHref(kind === "page" ? `/app/${space}/pages?page=${item}` :
    `/app/${space}/channels/${item}`) : undefined;
  return {
    meta: buildPublicPageMetadata(page, kind),
    data: { type: "public", kind, loaded: { page, present }, openInAppHref },
    validator: !preview && short && etag && segment ? { etag, segment } : undefined,
  };
}

const stable = { cli: fetchLatestStableCliRelease, desktop: fetchLatestStableDesktopMacRelease, android: fetchLatestStableAndroidRelease };

export async function releaseDocument(url: URL): Promise<ReaderDocument | Response | undefined> {
  if (url.pathname === "/releases") {
    const component = url.searchParams.get("component") ?? "desktop";
    const channel = url.searchParams.get("channel") ?? "stable";
    if (!Object.hasOwn(stable, component) || !["stable", "dev"].includes(channel)) return;
    const target = component as keyof typeof stable;
    try {
      const release = await (channel === "dev" ? fetchDevRelease(target) : stable[target]());
      const href = releaseNotesPath(release.tag_name.replace(/^(?:cli|desktop|android)-v/u, ""));
      if (href) return redirect(href);
    } catch {
      // A missing feed must never redirect readers to another component's notes.
    }
    return { meta: {}, data: { type: "missing-release" } };
  }
  const version = /^\/releases\/([^/]+)$/u.exec(url.pathname)?.[1];
  if (!version || !releaseNotesPath(version)) return;
  const meta = releaseMetadata(version);
  try {
    const entry = await fetchPublishedReleaseNotes(version);
    return { meta, data: { type: "notes", props: { version, entry } } };
  } catch {
    return { meta, data: { type: "notes", props: { version, unavailable: true } } };
  }
}
