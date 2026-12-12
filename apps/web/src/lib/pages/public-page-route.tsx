import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import {
  canonicalPublicShareSegment,
  parsePublicShareSegment,
  publicSharePath,
  type PublicShareKind,
} from "@xmatrix/protocol";
import {
  buildPublicPageJsonLd,
  buildPublicPageMetadata,
  nonPublicReaderAppRedirect,
  requestHost,
  type PublicPageLoaded,
} from "@/lib/pages/public-page";
import { appHref, appUrl, isLegacyHost, siteUrl } from "@/lib/site-url";
import { PublicPageRefresh } from "@/app/(en)/p/[spaceId]/[pageId]/public-page-live";
import { PublicPageDocument } from "@/app/(en)/p/[spaceId]/[pageId]/public-page-view";
import { SharedPageGate } from "@/app/(en)/p/[spaceId]/[pageId]/shared-page-gate";

type LoadedPublicDocument = PublicPageLoaded | null;

function sharePrefix(kind: PublicShareKind): "p" | "f" {
  return kind === "channel" ? "f" : "p";
}

function canonicalTarget(path: string, absolute = false): string {
  return absolute || siteUrl.origin !== appUrl.origin ? new URL(path, siteUrl).href : path;
}

function openInAppUrl(kind: PublicShareKind, spaceId: string, targetId: string): string {
  const path = kind === "channel"
    ? (`/app/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(targetId)}` as const)
    : (`/app/${encodeURIComponent(spaceId)}/pages?page=${encodeURIComponent(targetId)}` as const);
  return appHref(path);
}

export async function canonicalPublicMetadata(
  kind: PublicShareKind,
  rawSegment: string,
  loader: (publicId: string) => Promise<LoadedPublicDocument>,
): Promise<Metadata> {
  const noun = kind === "channel" ? "Flow" : "Page";
  const parsed = parsePublicShareSegment(rawSegment);
  if (!parsed) return { title: `${noun} not found · xMatrix`, robots: { index: false, follow: false } };
  const loaded = await loader(parsed.publicId);
  if (!loaded) {
    // Never reveal title, summary, OG image, or existence for non-public or missing short links.
    return {
      title: kind === "channel" ? "Shared flow · xMatrix" : "Shared page · xMatrix",
      robots: { index: false, follow: false },
    };
  }
  return buildPublicPageMetadata(loaded.page, kind);
}

export async function renderCanonicalPublicRoute(
  kind: PublicShareKind,
  rawSegment: string,
  loader: (publicId: string) => Promise<LoadedPublicDocument>,
  options?: { preview?: boolean },
) {
  const parsed = parsePublicShareSegment(rawSegment);
  if (!parsed) notFound();
  const reqHeaders = await headers();
  const host = requestHost(reqHeaders);
  const loaded = await loader(parsed.publicId);
  if (!loaded) {
    // Non-public pages and flows require app-domain auth cookies; bounce from site-only origin to app origin.
    const shortPath = `/${sharePrefix(kind)}/${encodeURIComponent(rawSegment)}` as const;
    const toApp = nonPublicReaderAppRedirect(reqHeaders.get("x-forwarded-host") ?? reqHeaders.get("host"), shortPath);
    if (toApp) redirect(toApp);
    return <SharedPageGate publicId={parsed.publicId} rawSegment={rawSegment} kind={kind} />;
  }

  const canonicalSegment = canonicalPublicShareSegment({
    publicId: loaded.page.publicId ?? parsed.publicId,
    publicSlug: loaded.page.publicSlug,
    title: loaded.page.title,
  });
  const onSecondaryHost = (siteUrl.origin !== appUrl.origin && host === appUrl.host.toLowerCase()) || isLegacyHost(host);
  if (onSecondaryHost || rawSegment !== canonicalSegment) {
    const query = options?.preview ? "?preview=1" : "";
    permanentRedirect(canonicalTarget(`/${sharePrefix(kind)}/${canonicalSegment}${query}`, onSecondaryHost));
  }

  return (
    <PublicPageDocument
      page={loaded.page}
      present={loaded.present}
      live={<PublicPageRefresh />}
      kind={kind}
      jsonLd={buildPublicPageJsonLd(loaded.page, kind)}
      publicEtag={options?.preview ? undefined : (loaded.etag ?? undefined)}
      canonicalSegment={canonicalSegment}
      openInAppHref={openInAppUrl(kind, loaded.page.spaceId, loaded.page.pageId)}
    />
  );
}

export async function legacyPublicMetadata(
  kind: PublicShareKind,
  spaceId: string,
  targetId: string,
  loader: (spaceId: string, targetId: string) => Promise<LoadedPublicDocument>,
): Promise<Metadata> {
  const loaded = await loader(spaceId, targetId);
  if (!loaded) {
    return {
      title: kind === "channel" ? "Shared flow · xMatrix" : "Shared page · xMatrix",
      robots: { index: false, follow: false },
    };
  }
  return buildPublicPageMetadata(loaded.page, kind);
}

export async function renderLegacyPublicRoute(
  kind: PublicShareKind,
  spaceId: string,
  targetId: string,
  loader: (spaceId: string, targetId: string) => Promise<LoadedPublicDocument>,
) {
  const reqHeaders = await headers();
  const host = requestHost(reqHeaders);
  const onSecondaryHost = isLegacyHost(host);
  const legacyPath = `/${sharePrefix(kind)}/${encodeURIComponent(spaceId)}/${encodeURIComponent(targetId)}` as const;
  const loaded = await loader(spaceId, targetId);
  if (loaded) {
    if (loaded.page.publicId) {
      const path = publicSharePath(kind, {
        publicId: loaded.page.publicId,
        publicSlug: loaded.page.publicSlug,
        title: loaded.page.title,
      });
      permanentRedirect(canonicalTarget(path, onSecondaryHost));
    }
    if (onSecondaryHost) {
      permanentRedirect(canonicalTarget(legacyPath, true));
    }
    return (
      <PublicPageDocument
        page={loaded.page}
        present={loaded.present}
        live={<PublicPageRefresh />}
        kind={kind}
        jsonLd={buildPublicPageJsonLd(loaded.page, kind)}
      />
    );
  }

  // Non-public pages and flows require app-domain auth cookies; bounce from site-only or legacy origin to app origin.
  const toApp = nonPublicReaderAppRedirect(reqHeaders.get("x-forwarded-host") ?? reqHeaders.get("host"), legacyPath);
  if (toApp) redirect(toApp);
  return <SharedPageGate spaceId={spaceId} pageId={targetId} kind={kind} />;
}
