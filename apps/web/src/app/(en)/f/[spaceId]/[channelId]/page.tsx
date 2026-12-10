import { cache } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { loadPublicChannel, nonPublicReaderAppRedirect, publicReaderMetadata } from "@/lib/pages/public-page";
import { PublicPageRefresh } from "../../../p/[spaceId]/[pageId]/public-page-live";
import { PublicPageDocument, publicPageSummary } from "../../../p/[spaceId]/[pageId]/public-page-view";
import { SharedPageGate } from "../../../p/[spaceId]/[pageId]/shared-page-gate";

const load = cache(loadPublicChannel);

/**
 * A Flow at its reader address (`/f/<space>/<channel>`, M3B). Reuses the exact
 * same warm-paper `PublicPageDocument` and `SharedPageGate` as Memory Pages.
 */
type Params = { params: Promise<{ spaceId: string; channelId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { spaceId, channelId } = await params;
  const path = `/f/${encodeURIComponent(spaceId)}/${encodeURIComponent(channelId)}` as const;
  return publicReaderMetadata(path, await load(spaceId, channelId), publicPageSummary, "Shared flow · xMatrix");
}

export default async function PublicFlowView({ params }: Params) {
  const { spaceId, channelId } = await params;
  const loaded = await load(spaceId, channelId);
  if (!loaded) {
    const reqHeaders = await headers();
    const toApp = nonPublicReaderAppRedirect(
      reqHeaders.get("x-forwarded-host") ?? reqHeaders.get("host"),
      `/f/${encodeURIComponent(spaceId)}/${encodeURIComponent(channelId)}`,
    );
    if (toApp) redirect(toApp);
    return <SharedPageGate spaceId={spaceId} pageId={channelId} kind="channel" />;
  }
  return <PublicPageDocument page={loaded.page} present={loaded.present} live={<PublicPageRefresh />} />;
}
