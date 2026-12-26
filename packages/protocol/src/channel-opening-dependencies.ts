import { messageReferenceSpans } from "./message-references.js";
import type { PageCursorTrailEntry, PageLink, PageRevision } from "./pages.js";
import { isSpaceLiveSourceMetadata } from "./space-flow-subscription.js";

export const MAX_CONVERSATION_LINKED_PAGES = 12;

export interface ConversationPageLinkCandidate {
  readonly blockId: string;
  readonly quote: string | null;
  readonly source: PageLink["source"];
  readonly createdAt: string;
  readonly lastSeenAt: string;
}

export interface OpeningInlinePageRequirement {
  readonly pageId: string;
  readonly hasSectionBlock: boolean;
  readonly alwaysAutoDiff: boolean;
}

export interface OpeningMessagePageTargets {
  readonly citationPageIds: readonly string[];
  readonly inlineEmbedPageIds: readonly string[];
  readonly inlineChipOnlyPageIds: readonly string[];
}

export interface OpeningDiffBaselineRef {
  readonly pageId: string;
  readonly revision: number;
}

export function isLatestRevisionAuthoredInFlow(
  revisionInfo: Pick<PageRevision, "kind" | "conversationIds"> | null | undefined,
  hostContainerId: string,
): boolean {
  if (!revisionInfo || !hostContainerId) return false;
  if (revisionInfo.kind === "suggestion") return false;
  return revisionInfo.conversationIds.includes(hostContainerId);
}

/**
 * Whether a conversation page link renders an inline Memory document slice or
 * open discussion quote (and therefore requires the full current `PageDocument`
 * before Frame 0 can settle). Shared by Hub `/open`, Web `useConversationPages`,
 * Web `openingContextStatus`, warmup, and disk persistence.
 */
export function linkNeedsInlinePageDocument(
  link:
    | { readonly quote: string | null; readonly source: PageLink["source"] }
    | Pick<PageLink, "source" | "anchor" | "resolvedAt">,
): boolean {
  // `page_link_upsert_v4` ranks `manual` above `edit`, so a manually linked page later
  // edited in this Flow retains `source: "manual"` and relies on `revisionInfo` to render.
  const openQuote = "quote" in link
    ? Boolean(link.quote)
    : Boolean(link.anchor && !link.resolvedAt && link.anchor.quote);
  return openQuote || link.source === "edit" || link.source === "manual";
}

function linkPriority(candidate: ConversationPageLinkCandidate): number {
  if (candidate.quote) return 4;
  const hasBlock = candidate.blockId.trim().length > 0;
  if (hasBlock && candidate.source === "edit") return 3;
  if (hasBlock) return 2;
  if (candidate.source === "edit") return 1;
  return 0;
}

/**
 * Picks one representative `PageLink` per `pageId` for a conversation, preferring open
 * discussion anchors first, then edited section links, then read/referenced section links,
 * then whole-page edits over whole-page reads, without letting a subsequent read overwrite
 * an earlier edit on the same target.
 */
export function selectPreferredConversationPageLinks(
  links: readonly PageLink[],
  excludePageId: string | null,
  maxCount: number,
): Array<[string, ConversationPageLinkCandidate]> {
  const seen = new Map<string, ConversationPageLinkCandidate>();
  for (const link of links) {
    if (link.pageId === excludePageId) continue;
    const candidate: ConversationPageLinkCandidate = {
      blockId: typeof link.blockId === "string" ? link.blockId : "",
      quote: link.anchor && !link.resolvedAt ? link.anchor.quote : null,
      source: link.source,
      createdAt: typeof link.createdAt === "string" ? link.createdAt : "",
      lastSeenAt: typeof link.lastSeenAt === "string" ? link.lastSeenAt : "",
    };
    const existing = seen.get(link.pageId);
    if (!existing) {
      seen.set(link.pageId, candidate);
      continue;
    }
    const nextRank = linkPriority(candidate);
    const prevRank = linkPriority(existing);
    if (nextRank > prevRank || (nextRank === prevRank && candidate.lastSeenAt > existing.lastSeenAt)) {
      seen.set(link.pageId, {
        ...candidate,
        source: existing.source === "edit" && candidate.source !== "edit" && candidate.blockId === existing.blockId
          ? "edit"
          : candidate.source,
      });
    } else if (candidate.source === "edit" && existing.source !== "edit" && candidate.blockId === existing.blockId) {
      seen.set(link.pageId, { ...existing, source: "edit" });
    }
  }
  // Preserve exact insertion order when within cap, and rank by priority only when
  // trimming >maxCount links so high-priority edit/quote links are never evicted by reads.
  const entries = [...seen.entries()];
  if (entries.length <= maxCount) return entries;
  return entries
    .sort(([, a], [, b]) => {
      const inlineDiff = Number(linkNeedsInlinePageDocument(b)) - Number(linkNeedsInlinePageDocument(a));
      if (inlineDiff !== 0) return inlineDiff;
      const rankDiff = linkPriority(b) - linkPriority(a);
      if (rankDiff !== 0) return rankDiff;
      return b.lastSeenAt.localeCompare(a.lastSeenAt);
    })
    .slice(0, maxCount);
}

/**
 * Single protocol source of truth for inline Memory pages whose full current
 * `PageDocument` must be present before Frame 0 settles.
 * Shared verbatim by Hub `/open`, Web `openingContextStatus`, Web warmup, and
 * durable open-bundle disk snapshots so producer, prefetcher, and consumer can
 * never diverge on link ranking, resolved quotes, or read-only cursor trails.
 */
export function deriveOpeningInlineMemoryRequirements(input: {
  readonly channelId: string;
  readonly isLiveOverview: boolean;
  readonly links?: readonly PageLink[] | null;
  readonly trail?: readonly Pick<PageCursorTrailEntry, "pageId" | "verb" | "blockId">[] | null;
  readonly maxLinkedPages?: number;
}): OpeningInlinePageRequirement[] {
  if (input.isLiveOverview) return [];
  const maxLinkedPages = input.maxLinkedPages ?? MAX_CONVERSATION_LINKED_PAGES;
  const byPageId = new Map<string, { hasSectionBlock: boolean; alwaysAutoDiff: boolean }>();
  const add = (pageId: string, hasSectionBlock: boolean, alwaysAutoDiff: boolean) => {
    if (!pageId || pageId === input.channelId) return;
    const prev = byPageId.get(pageId);
    if (prev) {
      prev.hasSectionBlock ||= hasSectionBlock;
      prev.alwaysAutoDiff ||= alwaysAutoDiff;
      return;
    }
    if (byPageId.size >= maxLinkedPages) return;
    byPageId.set(pageId, { hasSectionBlock, alwaysAutoDiff });
  };
  if (Array.isArray(input.links) && input.links.length > 0) {
    for (const [pageId, link] of selectPreferredConversationPageLinks(input.links, input.channelId, maxLinkedPages)) {
      if (!linkNeedsInlinePageDocument(link)) continue;
      const hasSectionBlock = typeof link.blockId === "string" && link.blockId.trim().length > 0;
      add(pageId, hasSectionBlock, hasSectionBlock && link.source === "edit");
    }
  }
  if (Array.isArray(input.trail) && input.trail.length > 0) {
    for (const entry of input.trail) {
      if (entry.verb !== "editing" || !entry.blockId?.trim()) continue;
      add(entry.pageId, true, true);
    }
  }
  return [...byPageId.entries()].map(([pageId, flags]) => ({ pageId, ...flags }));
}

export interface OpeningMessageLike {
  readonly body?: unknown;
  readonly recalledAt?: unknown;
  readonly deletedAt?: unknown;
  readonly metadata?: unknown;
}

/**
 * Single protocol scan for `page:<id>` and `page:<id>#<block>` references in a
 * Channel message window, scanning newest-to-oldest so tail Frame-0 references
 * always take priority under any cap.
 */
export function deriveOpeningMessagePageTargets(
  messages: readonly OpeningMessageLike[],
  options?: {
    readonly tailLimit?: number;
    readonly maxCitations?: number;
  },
): OpeningMessagePageTargets {
  const start = options?.tailLimit !== undefined && options.tailLimit > 0
    ? Math.max(0, messages.length - options.tailLimit)
    : 0;
  const maxCitations = options?.maxCitations ?? Number.POSITIVE_INFINITY;
  const citationIds: string[] = [];
  const embedIds: string[] = [];
  const chipOnlyIds: string[] = [];
  const seenCitation = new Set<string>();
  const seenEmbed = new Set<string>();
  const seenChip = new Set<string>();

  for (let i = messages.length - 1; i >= start; i -= 1) {
    const msg = messages[i];
    if (!msg || msg.recalledAt || msg.deletedAt || isSpaceLiveSourceMetadata(msg.metadata)) continue;
    const body = typeof msg.body === "string" ? msg.body : "";
    if (!body || !/page:/iu.test(body)) continue;
    for (const span of messageReferenceSpans(body)) {
      if (span.kind !== "page") continue;
      if (!seenCitation.has(span.pageId) && citationIds.length < maxCitations) {
        seenCitation.add(span.pageId);
        citationIds.push(span.pageId);
      }
      if (span.blockId?.trim()) {
        if (!seenEmbed.has(span.pageId)) {
          seenEmbed.add(span.pageId);
          embedIds.push(span.pageId);
        }
      } else if (!seenChip.has(span.pageId)) {
        seenChip.add(span.pageId);
        chipOnlyIds.push(span.pageId);
      }
    }
  }

  return {
    citationPageIds: citationIds,
    inlineEmbedPageIds: embedIds,
    inlineChipOnlyPageIds: chipOnlyIds.filter((pageId) => !seenEmbed.has(pageId)),
  };
}

/**
 * Single protocol derivation of historical `headRevision - 1` diff baselines
 * required by inline `MemoryLiveBlockWindow` auto-diff before Frame 0 settles.
 */
export function deriveOpeningInlineDiffBaselines(input: {
  readonly channelId: string;
  readonly requirements: readonly OpeningInlinePageRequirement[];
  readonly getFreshPageDocument: (pageId: string) => {
    readonly headRevision: number;
    readonly revisionInfo?: Pick<PageRevision, "kind" | "conversationIds"> | null;
  } | null | undefined;
}): OpeningDiffBaselineRef[] {
  if (input.requirements.length === 0) return [];
  const baselines: OpeningDiffBaselineRef[] = [];
  for (const req of input.requirements) {
    if (!req.hasSectionBlock) continue;
    const doc = input.getFreshPageDocument(req.pageId);
    if (!doc || doc.headRevision <= 1) continue;
    if (!req.alwaysAutoDiff && !isLatestRevisionAuthoredInFlow(doc.revisionInfo, input.channelId)) continue;
    baselines.push({ pageId: req.pageId, revision: doc.headRevision - 1 });
  }
  return baselines;
}
