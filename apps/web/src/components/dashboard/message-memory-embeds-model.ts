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
 * so updated Memory slices can render inline under the citing paragraph.
 *
 * Bare whole-page `page:<id>` references (without `#<section>`) and references outside
 * `allowedTargetKeys` are NOT auto-embedded inline — they remain clickable inline chips
 * so a Flow never dumps read-only or unedited Memory slices into the conversation stream.
 */
export function extractMessageMemoryEmbedTargets(
  body: string,
  options?: {
    readonly excludePageIds?: ReadonlySet<string>;
    readonly allowedTargetKeys?: ReadonlySet<string>;
    readonly maxPerMessage?: number;
  },
): InlineMemoryEmbedTarget[] {
  if (!body) return [];
  const excludePageIds = options?.excludePageIds;
  const allowedTargetKeys = options?.allowedTargetKeys;
  const maxPerMessage = options?.maxPerMessage ?? MAX_INLINE_MEMORY_EMBEDS_PER_MESSAGE;
  if (maxPerMessage <= 0) return [];
  if (allowedTargetKeys && allowedTargetKeys.size === 0) return [];

  const sectionTargets: InlineMemoryEmbedTarget[] = [];
  const seen = new Set<string>();

  for (const span of messageReferenceSpans(body)) {
    if (span.kind !== "page") continue;
    if (excludePageIds?.has(span.pageId)) continue;
    const blockId = span.blockId?.trim() || null;
    if (!blockId) continue;
    const key = memoryEmbedTargetKey(span.pageId, blockId);
    if (allowedTargetKeys && !allowedTargetKeys.has(key)) continue;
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
 * When `allowedTargetKeys` is provided (the Flow's edited section keys), only updated
 * sections embed inline; all read-only / unedited `page:<id>#<section>` references stay
 * lightweight clickable inline chips.
 */
export function selectLatestMessageMemoryEmbeds(
  messages: readonly MessageMemoryEmbedInput[],
  options?: {
    readonly excludePageId?: string | null;
    readonly allowedTargetKeys?: ReadonlySet<string>;
    readonly maxPerMessage?: number;
  },
): Map<string, readonly InlineMemoryEmbedTarget[]> {
  const maxPerMessage = options?.maxPerMessage ?? MAX_INLINE_MEMORY_EMBEDS_PER_MESSAGE;
  const excludePageId = options?.excludePageId ?? null;
  const allowedTargetKeys = options?.allowedTargetKeys;
  if (allowedTargetKeys && allowedTargetKeys.size === 0) {
    return new Map();
  }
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
      allowedTargetKeys,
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
