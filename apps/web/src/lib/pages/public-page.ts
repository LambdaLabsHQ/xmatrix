import { withRoute, type PublicPage } from "@xmatrix/protocol";
import { getXMatrixHubUrl } from "../xmatrix";

export type PublicPagePresent = { name: string; color: string; kind: "user" | "agent"; activity: string | null };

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
