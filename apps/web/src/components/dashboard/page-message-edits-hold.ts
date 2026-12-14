import type { PageMessageEdit } from "@xmatrix/protocol";
import { parseChannelContentRevision } from "@/lib/relay-v2/channel-content-revision";

export interface VersionedPageEditsResult {
  edits?: PageMessageEdit[];
  contentRevision: number | null;
}

/**
 * What a new read of the page edits shows while it runs: the last read's edits for the messages still asked
 * about. The messages asked about change as the reader scrolls or a message arrives; without this every card
 * on screen would vanish until the new read answers, and come back when it does.
 */
export function heldPageMessageEdits(previous: { edits?: PageMessageEdit[] } | undefined,
  messageIds: readonly string[]): { edits: PageMessageEdit[] } | undefined {
  if (!previous?.edits?.length) return undefined;
  const asked = new Set(messageIds);
  const edits = previous.edits.filter((edit) => asked.has(edit.messageId));
  return edits.length ? { edits } : undefined;
}

/**
 * Reads page edits for a channel window carrying the true server-reported `contentRevision`
 * (never substituting `expectedRevision`). If an out-of-order HTTP read returns a revision
 * behind `expectedRevision`, checks bundled cache and re-reads at most once (never retrying
 * on failure). Any remaining revision mismatch surfaces honestly to `decideChannelFrame`.
 */
export async function fetchVersionedMessagePageEdits(input: {
  expectedRevision: number | undefined;
  signal: AbortSignal;
  readBundled: () => VersionedPageEditsResult | undefined;
  fetchHttp: () => Promise<{ edits?: PageMessageEdit[]; contentAuthority?: unknown }>;
}): Promise<VersionedPageEditsResult> {
  for (let attempt = 0; attempt < 2; attempt++) {
    input.signal.throwIfAborted();
    const bundled = input.readBundled();
    if (bundled) return bundled;
    const result = await input.fetchHttp();
    const serverRevision = parseChannelContentRevision(result.contentAuthority);
    const resolved: VersionedPageEditsResult = {
      edits: result.edits,
      contentRevision: serverRevision ?? null,
    };
    if (
      input.expectedRevision === undefined
      || serverRevision === undefined
      || serverRevision >= input.expectedRevision
      || attempt === 1
    ) {
      return resolved;
    }
  }
  return { edits: undefined, contentRevision: null };
}
