import { cache } from "react";
import type { Metadata } from "next";
import { loadPublicChannel } from "@/lib/pages/public-page";
import { legacyPublicMetadata, renderLegacyPublicRoute } from "../../../p/[spaceId]/[pageId]/public-page-route";

const load = cache(loadPublicChannel);
type Params = { params: Promise<{ spaceId: string; channelId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { spaceId, channelId } = await params;
  return legacyPublicMetadata("channel", spaceId, channelId, load);
}

export default async function PublicFlowView({ params }: Params) {
  const { spaceId, channelId } = await params;
  return renderLegacyPublicRoute("channel", spaceId, channelId, load);
}
