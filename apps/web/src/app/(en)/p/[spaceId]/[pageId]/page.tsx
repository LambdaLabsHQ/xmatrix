import { cache } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { loadPublicPage, nonPublicReaderAppRedirect, publicReaderMetadata } from "@/lib/pages/public-page";
import { PublicPageRefresh } from "./public-page-live";
import { PublicPageDocument, publicPageSummary } from "./public-page-view";
import { SharedPageGate } from "./shared-page-gate";

const load = cache(loadPublicPage);

/**
 * A page at its reader address (pages-and-conversations.md §5.5). A public page is rendered on the server
 * for anyone, so search engines and link previews read it, and refreshed while someone reads it. A page
 * that is not public is drawn in the browser for its signed-in reader: someone it is shared with, or a
 * member of its Space; anyone else is asked to sign in, or told it is not shared with them.
 */
type Params = { params: Promise<{ spaceId: string; pageId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { spaceId, pageId } = await params;
  const path = `/p/${encodeURIComponent(spaceId)}/${encodeURIComponent(pageId)}` as const;
  return publicReaderMetadata(path, await load(spaceId, pageId), publicPageSummary, "Shared page · xMatrix");
}

export default async function PublicPageView({ params }: Params) {
  const { spaceId, pageId } = await params;
  const loaded = await load(spaceId, pageId);
  if (!loaded) {
    const reqHeaders = await headers();
    const toApp = nonPublicReaderAppRedirect(
      reqHeaders.get("x-forwarded-host") ?? reqHeaders.get("host"),
      `/p/${encodeURIComponent(spaceId)}/${encodeURIComponent(pageId)}`,
    );
    if (toApp) redirect(toApp);
    return <SharedPageGate spaceId={spaceId} pageId={pageId} />;
  }
  return <PublicPageDocument page={loaded.page} present={loaded.present} live={<PublicPageRefresh />} />;
}
