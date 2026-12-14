import { cache } from "react";
import type { Metadata } from "next";
import { loadPublicChannelById } from "@/lib/pages/public-page";
import { canonicalPublicMetadata, renderCanonicalPublicRoute } from "@/lib/pages/public-page-route";

const load = cache(loadPublicChannelById);
type Params = {
  params: Promise<{ spaceId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { spaceId: rawSegment } = await params;
  return canonicalPublicMetadata("channel", rawSegment, load);
}

export default async function CanonicalPublicFlowView({ params, searchParams }: Params) {
  const { spaceId: rawSegment } = await params;
  const query = searchParams ? await searchParams : undefined;
  const preview = query?.preview === "1";
  return renderCanonicalPublicRoute("channel", rawSegment, load, { preview });
}
