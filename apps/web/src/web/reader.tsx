import { useQuery } from "@tanstack/react-query";
import type { PublicShareKind } from "@xmatrix/protocol";
import { PublicPageDocument } from "@/app/(en)/p/[spaceId]/[pageId]/public-page-view";
import { SharedPageGate } from "@/app/(en)/p/[spaceId]/[pageId]/shared-page-gate";
import ReleaseNotesPage, { type ReleaseProps } from "@/app/(en)/releases/[version]/page";
import { xmatrixQueryRawResponse } from "@/lib/query/api-client";
import { buildPublicPageJsonLd, type PublicPageLoaded } from "@/lib/pages/public-page";
import SiteFrame from "@/components/site-document";

export type ReaderData =
  | { type: "public"; kind: PublicShareKind; loaded: Pick<PublicPageLoaded, "page" | "present">; openInAppHref?: string }
  | { type: "gate"; props: React.ComponentProps<typeof SharedPageGate> }
  | { type: "notes"; props: ReleaseProps }
  | { type: "missing-release" };

export function readerData(doc: Document): ReaderData {
  const state = doc.getElementById("reader-data")?.textContent;
  if (!state) throw new Error("Missing reader data");
  return JSON.parse(state);
}

function ReaderContent({ initial }: { initial: ReaderData }) {
  const path = typeof window === "undefined" ? "" : location.pathname + location.search;
  // Revalidate through the same server authorization boundary as navigation.
  // A revoked document becomes the access screen without a page reload.
  const { data } = useQuery({
    queryKey: ["reader", path],
    initialData: initial,
    enabled: initial.type === "public" && Boolean(path),
    queryFn: async ({ signal }) => {
      const response = await xmatrixQueryRawResponse(path, { signal, headers: { Accept: "text/html" } });
      if (response.redirected) {
        window.location.replace(response.url + location.hash);
        return initial;
      }
      const doc = new DOMParser().parseFromString(await response.text(), "text/html");
      const updated = readerData(doc);
      document.title = doc.title;
      return updated;
    },
    refetchInterval: query => query.state.data?.type === "public" ? 15_000 : false,
    refetchIntervalInBackground: false,
    refetchOnMount: false,
  });
  if (data.type === "gate") return <SharedPageGate {...data.props} />;
  if (data.type === "notes") return <ReleaseNotesPage {...data.props} />;
  if (data.type === "missing-release") return <main className="mx-auto max-w-3xl px-6 py-32"><h1>Release notes</h1>
    <p>Release notes are unavailable right now. Please try again.</p><a href="/download">Back to downloads</a></main>;
  return <PublicPageDocument {...data.loaded} kind={data.kind} live={null}
    jsonLd={buildPublicPageJsonLd(data.loaded.page, data.kind)} openInAppHref={data.openInAppHref} />;
}

export function Reader({ initial }: { initial: ReaderData }) {
  return <SiteFrame><ReaderContent initial={initial} /></SiteFrame>;
}
