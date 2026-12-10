import { cache } from "react";
import type { Metadata } from "next";
import { loadPublicPage } from "@/lib/pages/public-page";
import { legacyPublicMetadata, renderLegacyPublicRoute } from "@/lib/pages/public-page-route";

const load = cache(loadPublicPage);
type Params = { params: Promise<{ spaceId: string; pageId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { spaceId, pageId } = await params;
  return legacyPublicMetadata("page", spaceId, pageId, load);
}

export default async function PublicPageView({ params }: Params) {
  const { spaceId, pageId } = await params;
  return renderLegacyPublicRoute("page", spaceId, pageId, load);
}
