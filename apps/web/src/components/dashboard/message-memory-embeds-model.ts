import { messageReferenceSpans } from "@xmatrix/protocol";

/** Maximum distinct inline Memory windows embedded under a single Flow message. */
export const MAX_INLINE_MEMORY_EMBEDS_PER_MESSAGE = 2;

export interface InlineMemoryEmbedTarget {
  readonly pageId: string;
  readonly blockId: string | null;
  readonly key: string;
}

export interface MessageMemoryEmbedInput {
  readonly id: string;
  readonly body: string;
  readonly recalled?: boolean;
  readonly editedPageIds?: readonly string[];
}

export function memoryEmbedTargetKey(pageId: string, blockId: string | null): string {
  return `${pageId}#${blockId ?? ""}`;
}

/**
 * Extracts unique `page:<id>` and `page:<id>#<section>` references from a Flow message
 * so they can render as live embedded Memory blocks directly in the Flow body.
 * Section-scoped references are prioritized ahead of whole-page references.
 */
export function extractMessageMemoryEmbedTargets(
  body: string,
  options?: {
    readonly excludePageIds?: ReadonlySet<string>;
    readonly maxPerMessage?: number;
  },
): InlineMemoryEmbedTarget[] {
  if (!body) return [];
  const excludePageIds = options?.excludePageIds;
  const maxPerMessage = options?.maxPerMessage ?? MAX_INLINE_MEMORY_EMBEDS_PER_MESSAGE;
  if (maxPerMessage <= 0) return [];

  const sectionTargets: InlineMemoryEmbedTarget[] = [];
  const wholePageTargets: InlineMemoryEmbedTarget[] = [];
  const seen = new Set<string>();

  for (const span of messageReferenceSpans(body)) {
    if (span.kind !== "page") continue;
    if (excludePageIds?.has(span.pageId)) continue;
    const blockId = span.blockId ?? null;
    const key = memoryEmbedTargetKey(span.pageId, blockId);
    if (seen.has(key)) continue;
    seen.add(key);

    const target: InlineMemoryEmbedTarget = { pageId: span.pageId, blockId, key };
    if (blockId) {
      sectionTargets.push(target);
    } else {
      wholePageTargets.push(target);
    }
  }

  return [...sectionTargets, ...wholePageTargets].slice(0, maxPerMessage);
}

/**
 * Assigns each unique inline Memory reference across a Flow timeline to the latest
 * message that mentions it, avoiding duplicate embeds when the same Memory page is
 * cited repeatedly or already embedded via `PageEditCards`.
 */
export function selectLatestMessageMemoryEmbeds(
  messages: readonly MessageMemoryEmbedInput[],
  options?: {
    readonly excludePageId?: string | null;
    readonly maxPerMessage?: number;
  },
): Map<string, readonly InlineMemoryEmbedTarget[]> {
  const maxPerMessage = options?.maxPerMessage ?? MAX_INLINE_MEMORY_EMBEDS_PER_MESSAGE;
  const excludePageId = options?.excludePageId ?? null;
  const lastOwnerByKey = new Map<string, string>();
  const editedPagesInTimeline = new Set<string>();
  const candidatesByMessage = new Map<string, readonly InlineMemoryEmbedTarget[]>();

  for (const message of messages) {
    if (message.recalled) continue;
    const excludePageIds = new Set<string>();
    if (excludePageId) excludePageIds.add(excludePageId);
    if (message.editedPageIds) {
      for (const pageId of message.editedPageIds) {
        excludePageIds.add(pageId);
        editedPagesInTimeline.add(pageId);
      }
    }

    const targets = extractMessageMemoryEmbedTargets(message.body, {
      excludePageIds,
      maxPerMessage,
    });
    if (targets.length === 0) continue;

    candidatesByMessage.set(message.id, targets);
    for (const target of targets) {
      lastOwnerByKey.set(target.key, message.id);
    }
  }

  const result = new Map<string, readonly InlineMemoryEmbedTarget[]>();
  for (const message of messages) {
    const candidates = candidatesByMessage.get(message.id);
    if (!candidates) continue;

    const kept = candidates.filter((target) => {
      if (lastOwnerByKey.get(target.key) !== message.id) return false;
      // If a PageEditCard in this Flow already embeds the same page as a live Memory
      // window, skip redundant whole-page reference embeds while keeping specific `#section` embeds.
      if (target.blockId === null && editedPagesInTimeline.has(target.pageId)) return false;
      return true;
    });

    if (kept.length > 0) {
      result.set(message.id, kept);
    }
  }

  return result;
}
