import type { ChannelOpenBundlePageSummary, PageDocument } from "@xmatrix/protocol";
import { olderPageHead } from "@/lib/pages/page-document-query";

/** A Page has its own revision, independent of the Channel's. An older
 * document cannot supply a preview, an edit target or an inline section
 * for a newer title. Conversely, a removed section must not regain its
 * label from an old summary. At the same revision both may contribute. */
export function pageReferenceSnapshot(
  document: PageDocument | undefined,
  summary: ChannelOpenBundlePageSummary | undefined,
) {
  if (olderPageHead(summary, document)) return { document: undefined, summary };
  if (olderPageHead(document, summary)) return { document, summary: undefined };
  return { document, summary };
}
