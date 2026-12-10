import type { Metadata } from "next";
import { withRoute, type PublicPage } from "@xmatrix/protocol";
import { appUrl, siteUrl } from "../site-url";
import { getXMatrixHubUrl } from "../xmatrix";

export type PublicPagePresent = { name: string; color: string; kind: "user" | "agent"; activity: string | null };

/**
 * Canonical and OpenGraph metadata for a public reader document (`/p/…` or `/f/…`).
 * Resolves against `metadataBase` (`siteUrl`, i.e. `https://xmatrix.page`).
 */
export function publicReaderMetadata(
  path: `/${string}`,
  loaded: { page: PublicPage } | null,
  summary: (body: string) => string,
  privateTitle: string,
): Metadata {
  // A document that is not public has nothing to say before its reader signs in, and is never listed.
  if (!loaded) return { title: privateTitle, robots: { index: false, follow: false } };
  const title = `${loaded.page.title} · ${loaded.page.spaceName}`;
  const description = summary(loaded.page.body);
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: "xMatrix", type: "article" },
  };
}

/**
 * A non-public reader URL (`/p/…` or `/f/…`) opened at the site-only origin
 * (`xmatrix.page` / `beta.xmatrix.page`) cannot read the app's session cookie
 * or call the Hub's authenticated reader endpoint, so redirect it to the paired
 * app origin where `<SharedPageGate>` signs the reader in.
 */
export function nonPublicReaderAppRedirect(requestHost: string | null | undefined, path: `/${string}`): string | null {
  if (siteUrl.origin === appUrl.origin || !requestHost) return null;
  const host = requestHost.split(",")[0]?.trim().toLowerCase();
  return host === siteUrl.host.toLowerCase() ? new URL(path, appUrl).href : null;
}

async function loadPublicDocument(route: string, label: string):
  Promise<{ page: PublicPage; present: PublicPagePresent[] } | null> {
  // open-next.config.ts uses a read-only static-assets incremental cache; a Next
  // fetch `revalidate` tries to write back into it and errors on every hit.
  const response = await fetch(withRoute(serverHubUrl(), route), { cache: "no-store" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${label} unavailable (${response.status})`);
  return response.json() as Promise<{ page: PublicPage; present: PublicPagePresent[] }>;
}

/**
 * A published page as anyone reads it, fetched by the Next server so the page
 * is rendered for search engines and link previews; null when it is not public.
 */
export async function loadPublicPage(spaceId: string, pageId: string):
  Promise<{ page: PublicPage; present: PublicPagePresent[] } | null> {
  return loadPublicDocument(
    `/api/public/spaces/${encodeURIComponent(spaceId)}/pages/${encodeURIComponent(pageId)}`,
    "public page",
  );
}

/** A published Flow as anyone reads it at `/f/<space>/<channel>`; null when it is not public. */
export async function loadPublicChannel(spaceId: string, channelId: string):
  Promise<{ page: PublicPage; present: PublicPagePresent[] } | null> {
  return loadPublicDocument(
    `/api/public/spaces/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(channelId)}`,
    "public flow",
  );
}

/** The browser e2e fixture build has no Hub; its server reads a stand-in the spec serves. */
function serverHubUrl(): string {
  return process.env.NEXT_PUBLIC_XMATRIX_E2E_COMPATIBILITY_FIXTURE === "1" && process.env.XMATRIX_E2E_SERVER_HUB_URL
    ? process.env.XMATRIX_E2E_SERVER_HUB_URL : getXMatrixHubUrl();
}
