import { cache } from "react";
import type { Metadata } from "next";
import { loadPublicChannel } from "@/lib/pages/public-page";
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
  const loaded = await load(spaceId, channelId);
  if (!loaded) return { title: "Shared flow · xMatrix", robots: { index: false, follow: false } };
  const title = `${loaded.page.title} · ${loaded.page.spaceName}`;
  const description = publicPageSummary(loaded.page.body);
  return { title, description, openGraph: { title, description, type: "article" } };
}

export default async function PublicFlowView({ params }: Params) {
  const { spaceId, channelId } = await params;
  const loaded = await load(spaceId, channelId);
  if (!loaded) return <SharedPageGate spaceId={spaceId} pageId={channelId} kind="channel" />;
  return <PublicPageDocument page={loaded.page} present={loaded.present} live={<PublicPageRefresh />} />;
}
