import { cache } from "react";
import type { Metadata } from "next";
import { loadPublicPageById } from "@/lib/pages/public-page";
import { canonicalPublicMetadata, renderCanonicalPublicRoute } from "@/lib/pages/public-page-route";

const load = cache(loadPublicPageById);
type Params = { params: Promise<{ spaceId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { spaceId: rawSegment } = await params;
  return canonicalPublicMetadata("page", rawSegment, load);
}

export default async function CanonicalPublicPageView({ params }: Params) {
  const { spaceId: rawSegment } = await params;
  return renderCanonicalPublicRoute("page", rawSegment, load);
}
