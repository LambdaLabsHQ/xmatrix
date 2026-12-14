import {
  type PageCursorTrailEntry,
  type PageCursorTrailScope,
} from "@xmatrix/protocol";
import type { InlineRowCursorDescriptor, PlacedMemoryCursor } from "./channel-attention-projection";
import {
  earliestFlowMemoryMessageMs,
  parseFlowMemoryIsoMs,
  resolveFlowMemoryOwnerMessageId,
  type FlowLinkedMemoryMessage,
} from "./flow-linked-memory-model";
import type { MemoryWindowActivity } from "./memory-activity-model";
import { memoryEmbedTargetKey } from "./message-memory-embeds-model";

export const MAX_TRAIL_SLICES_PER_MESSAGE = 6;

export interface ProjectedMemoryTrailItem {
  readonly key: string;
  readonly pageId: string;
  readonly pageTitle: string;
  readonly blockId: string;
  readonly activity: MemoryWindowActivity;
  readonly scope: PageCursorTrailScope;
  readonly focusTexts: readonly string[];
  readonly activeCursors: readonly InlineRowCursorDescriptor[];
  readonly lastSeenAt: string;
}

export interface MemoryCursorTrailProjection {
  /** Durable per-message updated Memory slices derived from `editing` cursor-trail events. */
  readonly slicesByMessageId: ReadonlyMap<string, readonly ProjectedMemoryTrailItem[]>;
  /** Live cursor-following Memory windows for Agents currently editing or writing Memory right now. */
  readonly activeLiveItems: readonly ProjectedMemoryTrailItem[];
  /** Page IDs covered by durable editing cursor-trail slices so legacy `page_links` fallback does not duplicate them. */
  readonly trailCoveredPageIds: ReadonlySet<string>;
  /** Target keys (`pageId#blockId`) edited during this conversation so inline section embeds show `Memory updated`. */
  readonly updatedTargetKeys: ReadonlySet<string>;
  /** Focus snippets collected from editing cursor-trail entries for inline section embeds. */
  readonly focusTextsByTargetKey: ReadonlyMap<string, readonly string[]>;
  /** Active live editing/writing cursors targeting an already-embedded inline section (`pageId#blockId`). */
  readonly activeCursorsByTargetKey: ReadonlyMap<string, readonly InlineRowCursorDescriptor[]>;
}

function targetKey(pageId: string, blockId: string): string {
  const normalizedPageId = pageId.trim().toLowerCase();
  const trimmed = blockId.trim();
  return trimmed ? memoryEmbedTargetKey(normalizedPageId, trimmed) : normalizedPageId;
}

/**
 * Pure functional projection turning durable Memory cursor trail events + live Agent Memory cursors
 * into Flow Memory windows:
 * - Only updated Memory (`entry.verb === "editing"`) projects into settled Flow Memory cards;
 *   all `reading` cursor-trail entries stay out of the Flow document stream.
 * - Preserves multiple distinct edited sections per page and deduplicates against `PageEditCard`
 *   and inline `MessageMemoryEmbeds`.
 * - Projects live Agent Memory cursors mid-turn onto `activeLiveItems` only while actively
 *   `editing` or `writing` Memory (never for read-only browsing).
 */
export function projectMemoryCursorTrail(input: {
  readonly trailEntries: readonly PageCursorTrailEntry[];
  readonly liveMemoryCursors: readonly PlacedMemoryCursor[];
  readonly messages: readonly FlowLinkedMemoryMessage[];
  readonly hasOlderMessages?: boolean;
  readonly editedSectionKeys?: ReadonlySet<string>;
  readonly editedWholePageIds?: ReadonlySet<string>;
  readonly editedPageIdsByMessage?: ReadonlyMap<string, ReadonlySet<string>>;
  readonly embeddedSectionKeys?: ReadonlySet<string>;
  readonly pageTitleLookup?: ReadonlyMap<string, string>;
  readonly excludePageId?: string | null;
}): MemoryCursorTrailProjection {
  const {
    trailEntries,
    liveMemoryCursors,
    messages,
    hasOlderMessages = false,
    editedSectionKeys = new Set<string>(),
    editedWholePageIds = new Set<string>(),
    editedPageIdsByMessage,
    embeddedSectionKeys = new Set<string>(),
    pageTitleLookup,
    excludePageId = null,
  } = input;

  const activeMessages = messages.filter((message) => !message.recalled);
  const timedMessages = activeMessages.map((message) => ({
    message,
    sentAtMs: parseFlowMemoryIsoMs(message.sentAt),
  }));
  const windowStartMs = earliestFlowMemoryMessageMs(timedMessages);
  const lastMessageId = activeMessages.at(-1)?.id ?? null;

  const trailCoveredPageIds = new Set<string>();
  const knownPageTitles = new Map<string, string>(pageTitleLookup);
  for (const entry of trailEntries) {
    if (entry.pageId && entry.pageTitle) {
      knownPageTitles.set(entry.pageId, entry.pageTitle);
    }
  }

  type MutableItem = {
    key: string;
    pageId: string;
    pageTitle: string;
    blockId: string;
    activity: MemoryWindowActivity;
    scope: PageCursorTrailScope;
    focusTexts: string[];
    activeCursors: InlineRowCursorDescriptor[];
    lastSeenAt: string;
  };

  const slicesByMessageMut = new Map<string, Map<string, MutableItem>>();
  const updatedTargetKeysMut = new Set<string>();
  const focusTextsByTargetMut = new Map<string, string[]>();
  const activeCursorsByTargetMut = new Map<string, InlineRowCursorDescriptor[]>();
  const normalizedEmbeddedKeys = new Set<string>();
  for (const rawKey of embeddedSectionKeys) {
    const hash = rawKey.indexOf("#");
    if (hash >= 0) {
      normalizedEmbeddedKeys.add(memoryEmbedTargetKey(rawKey.slice(0, hash), rawKey.slice(hash + 1)));
    }
  }
  const normalizedEditedKeys = new Set<string>();
  for (const rawKey of editedSectionKeys) {
    const hash = rawKey.indexOf("#");
    if (hash >= 0) {
      normalizedEditedKeys.add(memoryEmbedTargetKey(rawKey.slice(0, hash), rawKey.slice(hash + 1)));
    }
  }

  for (const entry of trailEntries) {
    if (!entry.pageId || entry.pageId === excludePageId) continue;
    // Flow only expands updated Memory; read-only cursor trail events stay out of the Flow stream.
    if (entry.verb !== "editing") continue;

    const trimmedBlockId = entry.blockId.trim();
    const key = targetKey(entry.pageId, trimmedBlockId);

    if (trimmedBlockId) {
      updatedTargetKeysMut.add(key);
      if (entry.focusText) {
        const focusList = focusTextsByTargetMut.get(key) ?? [];
        if (!focusList.includes(entry.focusText) && focusList.length < 4) {
          focusList.push(entry.focusText);
          focusTextsByTargetMut.set(key, focusList);
        }
      }
    }

    const ownerId = resolveFlowMemoryOwnerMessageId(
      parseFlowMemoryIsoMs(entry.createdAt),
      timedMessages,
      lastMessageId,
      { kind: entry.actorKind, id: entry.actorId },
      { hasOlderMessages, windowStartMs },
    );
    if (!ownerId) {
      continue;
    }

    // Deduplicate against inline MessageMemoryEmbeds and PageEditCard so an edited page/section never renders twice.
    if (trimmedBlockId && normalizedEmbeddedKeys.has(key)) {
      trailCoveredPageIds.add(entry.pageId);
      continue;
    }
    if (
      normalizedEditedKeys.has(key)
      || editedPageIdsByMessage?.get(ownerId)?.has(entry.pageId)
      || (!trimmedBlockId && editedWholePageIds.has(entry.pageId))
    ) {
      trailCoveredPageIds.add(entry.pageId);
      continue;
    }

    trailCoveredPageIds.add(entry.pageId);

    let bucket = slicesByMessageMut.get(ownerId);
    if (!bucket) {
      bucket = new Map();
      slicesByMessageMut.set(ownerId, bucket);
    }

    const existing = bucket.get(key);
    if (!existing) {
      if (bucket.size >= MAX_TRAIL_SLICES_PER_MESSAGE) continue;
      bucket.set(key, {
        key,
        pageId: entry.pageId,
        pageTitle: entry.pageTitle,
        blockId: trimmedBlockId,
        activity: "updated",
        scope: entry.scope,
        focusTexts: entry.focusText ? [entry.focusText] : [],
        activeCursors: [],
        lastSeenAt: entry.createdAt,
      });
    } else {
      existing.activity = "updated";
      existing.scope = entry.scope;
      if (entry.focusText && !existing.focusTexts.includes(entry.focusText) && existing.focusTexts.length < 4) {
        existing.focusTexts.push(entry.focusText);
      }
      if (entry.createdAt > existing.lastSeenAt) {
        existing.lastSeenAt = entry.createdAt;
      }
    }
  }

  // Follow the last placed updated slice for each target in document order.
  const lastSliceByTarget = new Map<string, MutableItem>();
  for (const message of activeMessages) {
    for (const item of slicesByMessageMut.get(message.id)?.values() ?? []) {
      lastSliceByTarget.set(item.key, item);
    }
  }

  const activeLiveByKey = new Map<string, MutableItem>();

  for (const live of liveMemoryCursors) {
    if (!live.pageId || live.pageId === excludePageId) continue;
    // Live Memory windows in Flow only open for active edits/writes, never read-only browsing.
    if (live.record.verb !== "editing" && live.record.verb !== "writing") continue;

    const key = targetKey(live.pageId, live.blockId);
    const placed = lastSliceByTarget.get(key) ?? lastSliceByTarget.get(live.pageId.trim().toLowerCase());
    if (placed) {
      placed.activeCursors.push(live.descriptor);
      continue;
    }
    if (live.blockId.trim() && normalizedEmbeddedKeys.has(key)) {
      const list = activeCursorsByTargetMut.get(key) ?? [];
      list.push(live.descriptor);
      activeCursorsByTargetMut.set(key, list);
      continue;
    }
    if (
      normalizedEditedKeys.has(key)
      || (!live.blockId.trim() && editedWholePageIds.has(live.pageId))
    ) {
      continue;
    }
    const liveSinceIso = new Date(live.record.since).toISOString();
    const existing = activeLiveByKey.get(key);
    if (existing) {
      existing.activeCursors.push(live.descriptor);
    } else {
      activeLiveByKey.set(key, {
        key,
        pageId: live.pageId,
        pageTitle: knownPageTitles.get(live.pageId) ?? "",
        blockId: live.blockId,
        activity: "updated",
        scope: live.blockId ? "section" : "full",
        focusTexts: live.record.object ? [live.record.object] : [],
        activeCursors: [live.descriptor],
        lastSeenAt: liveSinceIso,
      });
    }
  }

  const slicesByMessageId = new Map<string, readonly ProjectedMemoryTrailItem[]>();
  for (const [messageId, itemMap] of slicesByMessageMut) {
    if (itemMap.size > 0) slicesByMessageId.set(messageId, [...itemMap.values()]);
  }

  return {
    slicesByMessageId,
    activeLiveItems: [...activeLiveByKey.values()],
    trailCoveredPageIds,
    updatedTargetKeys: updatedTargetKeysMut,
    focusTextsByTargetKey: focusTextsByTargetMut,
    activeCursorsByTargetKey: activeCursorsByTargetMut,
  };
}
