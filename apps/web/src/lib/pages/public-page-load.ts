import { withRoute } from "@xmatrix/protocol";
import type { PublicPageLoaded, PublicPagePresent } from "./public-page";
import type { PublicPage } from "@xmatrix/protocol";
import { fetchXMatrixHub } from "../xmatrix-server-hub";
import { getXMatrixHubUrl } from "../xmatrix";

async function loadPublicDocument(route: string, label: string):
  Promise<PublicPageLoaded | null> {
  const targetUrl = withRoute(serverHubUrl(), route);
  const response = isE2eFixtureHub()
    ? await fetch(targetUrl, { cache: "no-store" })
    : (await fetchXMatrixHub(targetUrl, { cache: "no-store" })).response;
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${label} unavailable (${response.status})`);
  const payload = await response.json() as { page: PublicPage; present: PublicPagePresent[] };
  const etag = response.headers.get("etag")?.trim();
  return etag ? { ...payload, etag } : payload;
}

/**
 * A published page as anyone reads it, fetched by the Web Worker so the page
 * is rendered for search engines and link previews; null when it is not public.
 */
export async function loadPublicPage(spaceId: string, pageId: string):
  Promise<PublicPageLoaded | null> {
  return loadPublicDocument(
    `/api/public/spaces/${encodeURIComponent(spaceId)}/pages/${encodeURIComponent(pageId)}`,
    "public page",
  );
}

/** A published page addressed by its immutable 12-char `publicId`; null when not public. */
export async function loadPublicPageById(publicId: string):
  Promise<PublicPageLoaded | null> {
  return loadPublicDocument(
    `/api/public/pages/${encodeURIComponent(publicId)}`,
    "public page",
  );
}

/** A published Flow as anyone reads it at `/f/<space>/<channel>`; null when it is not public. */
export async function loadPublicChannel(spaceId: string, channelId: string):
  Promise<PublicPageLoaded | null> {
  return loadPublicDocument(
    `/api/public/spaces/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(channelId)}`,
    "public flow",
  );
}

/** A published Flow addressed by its immutable 12-char `publicId`; null when not public. */
export async function loadPublicChannelById(publicId: string):
  Promise<PublicPageLoaded | null> {
  return loadPublicDocument(
    `/api/public/channels/${encodeURIComponent(publicId)}`,
    "public flow",
  );
}

function isE2eFixtureHub(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_XMATRIX_E2E_COMPATIBILITY_FIXTURE === "1" && process.env.XMATRIX_E2E_SERVER_HUB_URL,
  );
}

/** The browser e2e fixture build has no Hub; its server reads a stand-in the spec serves. */
function serverHubUrl(): string {
  return isE2eFixtureHub() ? process.env.XMATRIX_E2E_SERVER_HUB_URL! : getXMatrixHubUrl();
}
