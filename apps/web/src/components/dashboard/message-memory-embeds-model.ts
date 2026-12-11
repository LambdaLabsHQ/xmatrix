import { messageReferenceSpans } from "@xmatrix/protocol";
import type { InlineRowCursorDescriptor } from "./channel-attention-projection";
import type { MemoryActivityReader, MemoryWindowActivity } from "./memory-activity-model";

/** Maximum distinct inline Memory section slices embedded under a single Flow message. */
export const MAX_INLINE_MEMORY_EMBEDS_PER_MESSAGE = 4;

export interface InlineMemoryEmbedTarget {
  readonly pageId: string;
  readonly blockId: string;
  readonly key: string;
  readonly activity?: MemoryWindowActivity;
  readonly focusTexts?: readonly string[];
  readonly activeCursors?: readonly InlineRowCursorDescriptor[];
  readonly readers?: readonly MemoryActivityReader[];
}

export interface MessageMemoryEmbedInput {
  readonly id: string;
  readonly body: string;
  readonly recalled?: boolean;
  readonly editedPageIds?: readonly string[];
}

export function memoryEmbedTargetKey(pageId: string, blockId: string): string {
  return `${pageId.trim().toLowerCase()}#${blockId.trim()}`;
}

/**
 * Extracts unique section-scoped `page:<id>#<section>` references from a Flow message
 * so they render as focused live Memory slices directly in the Flow body.
 *
 * Bare whole-page `page:<id>` references (without `#<section>`) are intentionally NOT
 * auto-embedded inline — they remain clickable inline chips so a Flow never dumps an
 * entire Memory page into the conversation stream.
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
  const seen = new Set<string>();

  for (const span of messageReferenceSpans(body)) {
    if (span.kind !== "page") continue;
    if (excludePageIds?.has(span.pageId)) continue;
    const blockId = span.blockId?.trim() || null;
    if (!blockId) continue;
    const key = memoryEmbedTargetKey(span.pageId, blockId);
    if (seen.has(key)) continue;
    seen.add(key);

    sectionTargets.push({ pageId: span.pageId, blockId, key });
    if (sectionTargets.length >= maxPerMessage) break;
  }

  return sectionTargets;
}

/**
 * Assigns each unique section-scoped Memory reference `(pageId, blockId)` across a Flow
 * timeline to the latest message that mentions it.
 *
 * Because deduplication is keyed by `(pageId, blockId)` rather than `pageId`, a single
 * Memory page naturally appears as multiple independent section slices across the same
 * Flow — each positioned right where that section is discussed.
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
  const candidatesByMessage = new Map<string, readonly InlineMemoryEmbedTarget[]>();

  for (const message of messages) {
    if (message.recalled) continue;
    const excludePageIds = new Set<string>();
    if (excludePageId) excludePageIds.add(excludePageId);
    if (message.editedPageIds) {
      for (const pageId of message.editedPageIds) {
        excludePageIds.add(pageId);
      }
    }

    const targets = extractMessageMemoryEmbedTargets(message.body, {
      excludePageIds,
      maxPerMessage,
    });
    if (targets.length > 0) {
      candidatesByMessage.set(message.id, targets);
      for (const target of targets) {
        lastOwnerByKey.set(target.key, message.id);
      }
    }

    if (message.editedPageIds?.length) {
      const editedSet = new Set(message.editedPageIds);
      for (const span of messageReferenceSpans(message.body)) {
        if (span.kind !== "page" || !editedSet.has(span.pageId) || span.pageId === excludePageId) continue;
        const blockId = span.blockId?.trim();
        if (!blockId) continue;
        lastOwnerByKey.set(memoryEmbedTargetKey(span.pageId, blockId), message.id);
      }
    }
  }

  const result = new Map<string, readonly InlineMemoryEmbedTarget[]>();
  for (const message of messages) {
    const candidates = candidatesByMessage.get(message.id);
    if (!candidates) continue;

    const kept = candidates.filter((target) => lastOwnerByKey.get(target.key) === message.id);

    if (kept.length > 0) {
      result.set(message.id, kept);
    }
  }

  return result;
}
