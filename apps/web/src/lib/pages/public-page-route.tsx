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
import { appUrl, siteUrl } from "@/lib/site-url";
import { PublicPageRefresh } from "@/app/(en)/p/[spaceId]/[pageId]/public-page-live";
import { PublicPageDocument } from "@/app/(en)/p/[spaceId]/[pageId]/public-page-view";
import { SharedPageGate } from "@/app/(en)/p/[spaceId]/[pageId]/shared-page-gate";

type LoadedPublicDocument = PublicPageLoaded | null;

function sharePrefix(kind: PublicShareKind): "p" | "f" {
  return kind === "channel" ? "f" : "p";
}

function canonicalTarget(path: string): string {
  return siteUrl.origin !== appUrl.origin ? new URL(path, siteUrl).href : path;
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
  if (!loaded) return { title: `${noun} not found · xMatrix`, robots: { index: false, follow: false } };
  return buildPublicPageMetadata(loaded.page, kind);
}

export async function renderCanonicalPublicRoute(
  kind: PublicShareKind,
  rawSegment: string,
  loader: (publicId: string) => Promise<LoadedPublicDocument>,
) {
  const parsed = parsePublicShareSegment(rawSegment);
  if (!parsed) notFound();
  const loaded = await loader(parsed.publicId);
  if (!loaded) notFound();

  const canonicalSegment = canonicalPublicShareSegment({
    publicId: loaded.page.publicId ?? parsed.publicId,
    publicSlug: loaded.page.publicSlug,
    title: loaded.page.title,
  });
  const host = requestHost(await headers());
  const onAppHost = siteUrl.origin !== appUrl.origin && host === appUrl.host.toLowerCase();
  if (onAppHost || rawSegment !== canonicalSegment) {
    permanentRedirect(canonicalTarget(`/${sharePrefix(kind)}/${canonicalSegment}`));
  }

  return (
    <PublicPageDocument
      page={loaded.page}
      present={loaded.present}
      live={<PublicPageRefresh />}
      jsonLd={buildPublicPageJsonLd(loaded.page, kind)}
      publicEtag={loaded.etag ?? undefined}
      canonicalSegment={canonicalSegment}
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
  const loaded = await loader(spaceId, targetId);
  if (loaded) {
    if (loaded.page.publicId) {
      const path = publicSharePath(kind, {
        publicId: loaded.page.publicId,
        publicSlug: loaded.page.publicSlug,
        title: loaded.page.title,
      });
      permanentRedirect(canonicalTarget(path));
    }
    return (
      <PublicPageDocument
        page={loaded.page}
        present={loaded.present}
        live={<PublicPageRefresh />}
        jsonLd={buildPublicPageJsonLd(loaded.page, kind)}
      />
    );
  }

  // Non-public pages and flows require app-domain auth cookies; bounce from site-only origin to app origin.
  const reqHeaders = await headers();
  const legacyPath = `/${sharePrefix(kind)}/${encodeURIComponent(spaceId)}/${encodeURIComponent(targetId)}` as const;
  const toApp = nonPublicReaderAppRedirect(reqHeaders.get("x-forwarded-host") ?? reqHeaders.get("host"), legacyPath);
  if (toApp) redirect(toApp);
  return <SharedPageGate spaceId={spaceId} pageId={targetId} kind={kind} />;
}
