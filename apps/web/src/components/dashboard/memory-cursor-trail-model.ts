import {
  messageReferenceSpans,
  parseNaturalInstanceId,
  type PageCursorTrailEntry,
  type PageCursorTrailScope,
} from "@xmatrix/protocol";
import type { InlineRowCursorDescriptor, PlacedMemoryCursor } from "./channel-attention-projection";
import {
  parseFlowMemoryIsoMs,
  resolveFlowMemoryOwnerMessageId,
  type FlowLinkedMemoryMessage,
} from "./flow-linked-memory-model";
import type { MemoryActivityReader, MemoryWindowActivity } from "./memory-activity-model";
import { memoryEmbedTargetKey } from "./message-memory-embeds-model";

export const MAX_TRAIL_SLICES_PER_MESSAGE = 6;

export interface MemoryTrailReader extends MemoryActivityReader {
  readonly lastReadAt: string;
}

export interface ProjectedMemoryTrailItem {
  readonly key: string;
  readonly pageId: string;
  readonly pageTitle: string;
  readonly blockId: string;
  readonly activity: MemoryWindowActivity;
  readonly scope: PageCursorTrailScope;
  readonly focusTexts: readonly string[];
  readonly readers: readonly MemoryTrailReader[];
  readonly activeCursors: readonly InlineRowCursorDescriptor[];
  readonly lastSeenAt: string;
}

export interface MemoryTrailContextChip {
  readonly key: string;
  readonly pageId: string;
  readonly pageTitle: string;
  readonly scope: "outline" | "injected";
  readonly revision: number | null;
  readonly readers: readonly MemoryTrailReader[];
}

export interface MemoryCursorTrailProjection {
  /** Durable per-message Memory slices for confirmed-relevant pages derived from the cursor trail. */
  readonly slicesByMessageId: ReadonlyMap<string, readonly ProjectedMemoryTrailItem[]>;
  /** Kept empty: exploratory `outline`/`injected` process chips stay out of the Flow document stream. */
  readonly contextChipsByMessageId: ReadonlyMap<string, readonly MemoryTrailContextChip[]>;
  /** Live cursor-following Memory windows for Agents currently reading or editing Memory right now. */
  readonly activeLiveItems: readonly ProjectedMemoryTrailItem[];
  /** Page IDs covered by durable cursor-trail slices so legacy `page_links` fallback does not duplicate them. */
  readonly trailCoveredPageIds: ReadonlySet<string>;
  /** Deduplicated Agent readers keyed by `pageId#blockId` (for inline section embeds). */
  readonly readersByTargetKey: ReadonlyMap<string, readonly MemoryTrailReader[]>;
  /** Deduplicated Agent readers keyed by `pageId` (fallback when an Agent read the whole page and cited a section). */
  readonly readersByPageId: ReadonlyMap<string, readonly MemoryTrailReader[]>;
  /** Target keys (`pageId#blockId`) edited during this conversation so inline section embeds show `Memory updated`. */
  readonly updatedTargetKeys: ReadonlySet<string>;
  /** Focus snippets collected from cursor-trail entries for inline section embeds. */
  readonly focusTextsByTargetKey: ReadonlyMap<string, readonly string[]>;
  /** Active live cursors targeting an already-embedded inline section (`pageId#blockId`). */
  readonly activeCursorsByTargetKey: ReadonlyMap<string, readonly InlineRowCursorDescriptor[]>;
}

function isExploratoryTrailScope(scope: PageCursorTrailScope): boolean {
  return scope === "outline" || scope === "injected" || scope === "search";
}

function targetKey(pageId: string, blockId: string): string {
  const normalizedPageId = pageId.trim().toLowerCase();
  const trimmed = blockId.trim();
  return trimmed ? memoryEmbedTargetKey(normalizedPageId, trimmed) : normalizedPageId;
}

function formatAgentReaderLabel(actorId: string, actorName: string): string {
  const trimmedName = actorName.trim();
  const parsed = parseNaturalInstanceId(actorId);
  if (!parsed) return trimmedName || actorId.trim();
  const suffix = `:${parsed.channelInstanceId}`;
  if (!trimmedName) return actorId.trim();
  return trimmedName.endsWith(suffix) ? trimmedName : `${trimmedName}${suffix}`;
}

/** Extracts an Agent reader attribution from a reading cursor-trail entry (humans are never recorded as read receipts). */
function agentReaderFromTrailEntry(entry: PageCursorTrailEntry): MemoryTrailReader | null {
  if (entry.actorKind !== "agent" || entry.verb !== "reading") return null;
  const id = entry.actorId.trim();
  const label = formatAgentReaderLabel(id, entry.actorName);
  if (!id || !label) return null;
  return { id, label, lastReadAt: entry.createdAt };
}

function upsertTrailReader(readers: MemoryTrailReader[], incoming: MemoryTrailReader | null): void {
  if (!incoming) return;
  const existing = readers.find((reader) => reader.id === incoming.id);
  if (!existing) {
    readers.push(incoming);
    return;
  }
  if (incoming.lastReadAt >= existing.lastReadAt) {
    const index = readers.indexOf(existing);
    readers[index] = {
      id: existing.id,
      label: incoming.label || existing.label,
      lastReadAt: incoming.lastReadAt,
    };
  }
}

/**
 * Pure functional projection turning durable Memory cursor trail events + live Agent Memory cursors
 * into Flow Memory windows:
 * - Only confirmed-relevant pages (edited, cited in Flow prose via `page:<id>`, or explicitly linked
 *   via `confirmedPageIds`) project into settled Flow Memory cards; exploratory reads (`page read`
 *   never cited/edited/linked, `search`, `outline`, `injected`) stay out of the Flow stream.
 * - Preserves multiple distinct sections per confirmed page and deduplicates against `PageEditCard`
 *   and inline `MessageMemoryEmbeds` while exposing Agent reader maps for inline attribution.
 * - Projects live Agent Memory cursors mid-turn onto `activeLiveItems` while the Agent is actively focused.
 */
export function projectMemoryCursorTrail(input: {
  readonly trailEntries: readonly PageCursorTrailEntry[];
  readonly liveMemoryCursors: readonly PlacedMemoryCursor[];
  readonly messages: readonly FlowLinkedMemoryMessage[];
  readonly confirmedPageIds?: ReadonlySet<string>;
  readonly editedSectionKeys?: ReadonlySet<string>;
  readonly editedWholePageIds?: ReadonlySet<string>;
  readonly editedPageIdsByMessage?: ReadonlyMap<string, ReadonlySet<string>>;
  readonly embeddedSectionKeys?: ReadonlySet<string>;
  readonly embeddedPageIdsByMessage?: ReadonlyMap<string, ReadonlySet<string>>;
  readonly pageTitleLookup?: ReadonlyMap<string, string>;
  readonly excludePageId?: string | null;
}): MemoryCursorTrailProjection {
  const {
    trailEntries,
    liveMemoryCursors,
    messages,
    confirmedPageIds,
    editedSectionKeys = new Set<string>(),
    editedWholePageIds = new Set<string>(),
    editedPageIdsByMessage,
    embeddedSectionKeys = new Set<string>(),
    embeddedPageIdsByMessage,
    pageTitleLookup,
    excludePageId = null,
  } = input;

  const activeMessages = messages.filter((message) => !message.recalled);
  const timedMessages = activeMessages.map((message) => ({
    message,
    sentAtMs: parseFlowMemoryIsoMs(message.sentAt),
  }));
  const lastMessageId = activeMessages.at(-1)?.id ?? null;

  const confirmedPages = new Set<string>(confirmedPageIds);
  for (const pageId of editedWholePageIds) confirmedPages.add(pageId);
  for (const key of editedSectionKeys) {
    const hash = key.indexOf("#");
    confirmedPages.add(hash >= 0 ? key.slice(0, hash) : key);
  }
  for (const key of embeddedSectionKeys) {
    const hash = key.indexOf("#");
    confirmedPages.add(hash >= 0 ? key.slice(0, hash) : key);
  }
  for (const message of activeMessages) {
    if (message.editedPageIds) {
      for (const pageId of message.editedPageIds) confirmedPages.add(pageId);
    }
    if (message.body) {
      for (const span of messageReferenceSpans(message.body)) {
        if (span.kind === "page") confirmedPages.add(span.pageId);
      }
    }
  }
  for (const entry of trailEntries) {
    if (entry.pageId && entry.verb === "editing") confirmedPages.add(entry.pageId);
  }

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
    readers: MemoryTrailReader[];
    activeCursors: InlineRowCursorDescriptor[];
    lastSeenAt: string;
  };

  const slicesByMessageMut = new Map<string, Map<string, MutableItem>>();
  const readersByTargetMut = new Map<string, MemoryTrailReader[]>();
  const readersByPageMut = new Map<string, MemoryTrailReader[]>();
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
    if (entry.verb === "reading" && isExploratoryTrailScope(entry.scope)) continue;

    const reader = agentReaderFromTrailEntry(entry);
    const trimmedBlockId = entry.blockId.trim();
    const key = targetKey(entry.pageId, trimmedBlockId);

    if (reader) {
      const targetList = readersByTargetMut.get(key) ?? [];
      upsertTrailReader(targetList, reader);
      readersByTargetMut.set(key, targetList);

      const pageList = readersByPageMut.get(entry.pageId) ?? [];
      upsertTrailReader(pageList, reader);
      readersByPageMut.set(entry.pageId, pageList);
    }

    if (entry.verb === "editing" && trimmedBlockId) {
      updatedTargetKeysMut.add(key);
    }
    if (trimmedBlockId && entry.focusText) {
      const focusList = focusTextsByTargetMut.get(key) ?? [];
      if (!focusList.includes(entry.focusText) && focusList.length < 4) {
        focusList.push(entry.focusText);
        focusTextsByTargetMut.set(key, focusList);
      }
    }

    // Exploratory reads that were never edited, cited in Flow prose, or explicitly linked
    // remain silent in the trail and do not clutter the Flow document stream.
    if (entry.verb === "reading" && !confirmedPages.has(entry.pageId)) {
      continue;
    }

    const ownerId = resolveFlowMemoryOwnerMessageId(
      parseFlowMemoryIsoMs(entry.createdAt),
      timedMessages,
      lastMessageId,
      { kind: entry.actorKind, id: entry.actorId },
    );
    if (!ownerId) continue;

    // Deduplicate against PageEditCard and inline MessageMemoryEmbeds at exact `(pageId, blockId)` granularity
    // for BOTH reading AND editing trail entries so an inline section embed never renders twice.
    if (trimmedBlockId && normalizedEmbeddedKeys.has(key)) {
      trailCoveredPageIds.add(entry.pageId);
      continue;
    }
    if (entry.verb === "editing") {
      if (normalizedEditedKeys.has(key) || (!trimmedBlockId && editedWholePageIds.has(entry.pageId))) {
        trailCoveredPageIds.add(entry.pageId);
        continue;
      }
    }

    trailCoveredPageIds.add(entry.pageId);

    let bucket = slicesByMessageMut.get(ownerId);
    if (!bucket) {
      bucket = new Map();
      slicesByMessageMut.set(ownerId, bucket);
    }

    const existing = bucket.get(key);
    const nextActivity: MemoryWindowActivity = entry.verb === "editing" ? "updated" : "read";
    if (!existing) {
      if (bucket.size >= MAX_TRAIL_SLICES_PER_MESSAGE) continue;
      bucket.set(key, {
        key,
        pageId: entry.pageId,
        pageTitle: entry.pageTitle,
        blockId: trimmedBlockId,
        activity: nextActivity,
        scope: entry.scope,
        focusTexts: entry.focusText ? [entry.focusText] : [],
        readers: reader ? [reader] : [],
        activeCursors: [],
        lastSeenAt: entry.createdAt,
      });
    } else {
      // An edit on the exact same section upgrades the badge to `"updated"` without dropping earlier focus texts.
      if (nextActivity === "updated") {
        existing.activity = "updated";
        existing.scope = entry.scope;
      }
      upsertTrailReader(existing.readers, reader);
      if (entry.focusText && !existing.focusTexts.includes(entry.focusText) && existing.focusTexts.length < 4) {
        existing.focusTexts.push(entry.focusText);
      }
      if (entry.createdAt > existing.lastSeenAt) {
        existing.lastSeenAt = entry.createdAt;
      }
    }
  }

  // When a message already surfaces an `"updated"` slice (or PageEditCard on that
  // exact message) for a page, fold any redundant whole-page `"read"` slice for
  // that page on the same message so mobile 390px timelines do not stack
  // back-to-back `Memory read` + `Memory updated` cards for one turn.
  for (const [messageId, bucket] of slicesByMessageMut) {
    const updatedByPageId = new Map<string, MutableItem>();
    for (const item of bucket.values()) {
      if (item.activity === "updated") {
        updatedByPageId.set(item.pageId, item);
      }
    }
    const editedOnMessage = editedPageIdsByMessage?.get(messageId);
    const embeddedOnMessage = embeddedPageIdsByMessage?.get(messageId);
    for (const [sliceKey, item] of bucket.entries()) {
      if (item.activity !== "read" || item.blockId !== "") continue;
      const updatedSibling = updatedByPageId.get(item.pageId);
      if (updatedSibling) {
        for (const r of item.readers) upsertTrailReader(updatedSibling.readers, r);
        bucket.delete(sliceKey);
      } else if (editedOnMessage?.has(item.pageId) || embeddedOnMessage?.has(item.pageId)) {
        bucket.delete(sliceKey);
      }
    }
  }

  // Follow the last placed slice for each target in document order. A newly
  // posted message without a matching slice leaves that cursor in place.
  const lastSliceByTarget = new Map<string, MutableItem>();
  for (const message of activeMessages) {
    for (const item of slicesByMessageMut.get(message.id)?.values() ?? []) {
      lastSliceByTarget.set(item.key, item);
    }
  }

  const activeLiveByKey = new Map<string, MutableItem>();

  for (const live of liveMemoryCursors) {
    if (!live.pageId || live.pageId === excludePageId) continue;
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
    const activity: MemoryWindowActivity = live.record.verb === "editing" || live.record.verb === "writing"
      ? "updated"
      : "read";
    const liveSinceIso = new Date(live.record.since).toISOString();
    const liveReader: MemoryTrailReader | null = activity === "read" && live.descriptor.actorKind === "agent"
      ? {
          id: live.instanceId || live.descriptor.actorId,
          label: formatAgentReaderLabel(live.instanceId || live.descriptor.actorId, live.descriptor.label),
          lastReadAt: liveSinceIso,
        }
      : null;
    const existing = activeLiveByKey.get(key);
    if (existing) {
      existing.activeCursors.push(live.descriptor);
      upsertTrailReader(existing.readers, liveReader);
      if (activity === "updated") existing.activity = "updated";
    } else {
      activeLiveByKey.set(key, {
        key,
        pageId: live.pageId,
        pageTitle: knownPageTitles.get(live.pageId) ?? "",
        blockId: live.blockId,
        activity,
        scope: live.blockId ? "section" : "full",
        focusTexts: live.record.object ? [live.record.object] : [],
        readers: liveReader ? [liveReader] : [],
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
    contextChipsByMessageId: new Map(),
    activeLiveItems: [...activeLiveByKey.values()],
    trailCoveredPageIds,
    readersByTargetKey: readersByTargetMut,
    readersByPageId: readersByPageMut,
    updatedTargetKeys: updatedTargetKeysMut,
    focusTextsByTargetKey: focusTextsByTargetMut,
    activeCursorsByTargetKey: activeCursorsByTargetMut,
  };
}
