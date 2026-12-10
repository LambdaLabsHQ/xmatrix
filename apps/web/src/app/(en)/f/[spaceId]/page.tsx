import { cache } from "react";
import type { Metadata } from "next";
import { loadPublicChannelById } from "@/lib/pages/public-page";
import { canonicalPublicMetadata, renderCanonicalPublicRoute } from "../../p/[spaceId]/[pageId]/public-page-route";

const load = cache(loadPublicChannelById);
type Params = { params: Promise<{ spaceId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { spaceId: rawSegment } = await params;
  return canonicalPublicMetadata("channel", rawSegment, load);
}

export default async function CanonicalPublicFlowView({ params }: Params) {
  const { spaceId: rawSegment } = await params;
  return renderCanonicalPublicRoute("channel", rawSegment, load);
}
