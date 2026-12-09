import {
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
export const MAX_CONTEXT_CHIPS_PER_MESSAGE = 8;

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
  /** Durable per-message Memory slices derived directly from the cursor trail (preserving multi-section reads). */
  readonly slicesByMessageId: ReadonlyMap<string, readonly ProjectedMemoryTrailItem[]>;
  /** Compact secondary context chips (`outline` / `injected`) per message so table-of-contents scans never fake full-page reads. */
  readonly contextChipsByMessageId: ReadonlyMap<string, readonly MemoryTrailContextChip[]>;
  /** Live cursor-following Memory windows for Agents currently reading or editing Memory right now. */
  readonly activeLiveItems: readonly ProjectedMemoryTrailItem[];
  /** Page IDs that have at least one durable cursor-trail event (so legacy `page_links` fallback skips them). */
  readonly trailCoveredPageIds: ReadonlySet<string>;
}

export function isSecondaryTrailScope(scope: PageCursorTrailScope): scope is "outline" | "injected" {
  return scope === "outline" || scope === "injected";
}

function targetKey(pageId: string, blockId: string): string {
  const trimmed = blockId.trim();
  return trimmed ? memoryEmbedTargetKey(pageId, trimmed) : pageId;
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
 * - Preserves multiple distinct sections per page (never collapsing 3 read sections to 1).
 * - Keeps reads and edits independent per `(pageId, blockId)` so editing section B never hides reading section A.
 * - Routes `outline` and `injected` scopes into compact context chips rather than misleading full-page read cards.
 * - Projects live Agent Memory cursors directly onto the active Memory slice so readers follow the AI cursor live.
 */
export function projectMemoryCursorTrail(input: {
  readonly trailEntries: readonly PageCursorTrailEntry[];
  readonly liveMemoryCursors: readonly PlacedMemoryCursor[];
  readonly messages: readonly FlowLinkedMemoryMessage[];
  readonly editedSectionKeys?: ReadonlySet<string>;
  readonly editedWholePageIds?: ReadonlySet<string>;
  readonly pageTitleLookup?: ReadonlyMap<string, string>;
  readonly excludePageId?: string | null;
}): MemoryCursorTrailProjection {
  const {
    trailEntries,
    liveMemoryCursors,
    messages,
    editedSectionKeys = new Set<string>(),
    editedWholePageIds = new Set<string>(),
    pageTitleLookup,
    excludePageId = null,
  } = input;

  const activeMessages = messages.filter((message) => !message.recalled);
  const timedMessages = activeMessages.map((message) => ({
    message,
    sentAtMs: parseFlowMemoryIsoMs(message.sentAt),
  }));
  const lastMessageId = activeMessages.at(-1)?.id ?? null;

  const trailCoveredPageIds = new Set<string>();
  const knownPageTitles = new Map<string, string>(pageTitleLookup);
  for (const entry of trailEntries) {
    if (entry.pageId && entry.pageTitle) {
      knownPageTitles.set(entry.pageId, entry.pageTitle);
    }
  }

  // Group live Memory cursors by exact `(pageId, blockId)` and by `pageId` so matching windows show them live.
  const liveCursorsByExactKey = new Map<string, InlineRowCursorDescriptor[]>();
  const liveCursorsByPage = new Map<string, InlineRowCursorDescriptor[]>();
  for (const live of liveMemoryCursors) {
    if (!live.pageId || live.pageId === excludePageId) continue;
    const exactKey = targetKey(live.pageId, live.blockId);
    const exactList = liveCursorsByExactKey.get(exactKey);
    if (exactList) exactList.push(live.descriptor);
    else liveCursorsByExactKey.set(exactKey, [live.descriptor]);
    const pageList = liveCursorsByPage.get(live.pageId);
    if (pageList) pageList.push(live.descriptor);
    else liveCursorsByPage.set(live.pageId, [live.descriptor]);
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
    lastSeenAt: string;
  };

  type MutableChip = {
    key: string;
    pageId: string;
    pageTitle: string;
    scope: "outline" | "injected";
    revision: number | null;
    readers: MemoryTrailReader[];
  };

  const slicesByMessageMut = new Map<string, Map<string, MutableItem>>();
  const contextByMessageMut = new Map<string, Map<string, MutableChip>>();

  for (const entry of trailEntries) {
    if (!entry.pageId || entry.pageId === excludePageId) continue;
    trailCoveredPageIds.add(entry.pageId);

    const ownerId = resolveFlowMemoryOwnerMessageId(
      parseFlowMemoryIsoMs(entry.createdAt),
      timedMessages,
      lastMessageId,
      { kind: entry.actorKind, id: entry.actorId },
    );
    if (!ownerId) continue;

    const reader = agentReaderFromTrailEntry(entry);
    const trimmedBlockId = entry.blockId.trim();
    const key = targetKey(entry.pageId, trimmedBlockId);

    if (entry.verb === "reading" && isSecondaryTrailScope(entry.scope)) {
      let chipBucket = contextByMessageMut.get(ownerId);
      if (!chipBucket) {
        chipBucket = new Map();
        contextByMessageMut.set(ownerId, chipBucket);
      }
      const chipKey = `${entry.pageId}:${entry.scope}`;
      const existingChip = chipBucket.get(chipKey);
      if (!existingChip) {
        if (chipBucket.size < MAX_CONTEXT_CHIPS_PER_MESSAGE) {
          chipBucket.set(chipKey, {
            key: chipKey,
            pageId: entry.pageId,
            pageTitle: entry.pageTitle,
            scope: entry.scope,
            revision: entry.revision,
            readers: reader ? [reader] : [],
          });
        }
      } else {
        upsertTrailReader(existingChip.readers, reader);
      }
      continue;
    }

    // Deduplicate against PageEditCard at exact `(pageId, blockId)` granularity — never dropping
    // unrelated read sections on the same page.
    if (entry.verb === "editing") {
      if (editedSectionKeys.has(key) || (!trimmedBlockId && editedWholePageIds.has(entry.pageId))) {
        continue;
      }
    }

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

  // Drop secondary `outline`/`injected` chips for a message when that same message already has a primary
  // read/edit slice on the same page, keeping the Flow uncluttered.
  const contextChipsByMessageId = new Map<string, readonly MemoryTrailContextChip[]>();
  for (const [messageId, chipMap] of contextByMessageMut) {
    const primaryPages = new Set(
      [...(slicesByMessageMut.get(messageId)?.values() ?? [])].map((item) => item.pageId),
    );
    const kept = [...chipMap.values()].filter((chip) => !primaryPages.has(chip.pageId));
    if (kept.length > 0) {
      contextChipsByMessageId.set(messageId, kept);
    }
  }

  const slicesByMessageId = new Map<string, readonly ProjectedMemoryTrailItem[]>();
  for (const [messageId, itemMap] of slicesByMessageMut) {
    const isLatestTurn = messageId === lastMessageId;
    const list: ProjectedMemoryTrailItem[] = [...itemMap.values()].map((item) => {
      const attachedCursors = isLatestTurn
        ? (liveCursorsByExactKey.get(item.key) ?? (!item.blockId ? liveCursorsByPage.get(item.pageId) : undefined) ?? [])
        : [];
      return {
        ...item,
        activeCursors: attachedCursors,
      };
    });
    if (list.length > 0) {
      slicesByMessageId.set(messageId, list);
    }
  }

  // Build active live cursor-following Memory windows for any Agent currently focused on a Memory page/section
  // that is NOT already covered by the latest turn's attached slice (e.g., mid-turn before the Agent replies).
  const latestTurnSlices = lastMessageId ? (slicesByMessageId.get(lastMessageId) ?? []) : [];
  const latestCoveredKeys = new Set(latestTurnSlices.map((item) => item.key));
  const activeLiveByKey = new Map<string, {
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
  }>();

  for (const live of liveMemoryCursors) {
    if (!live.pageId || live.pageId === excludePageId) continue;
    const key = targetKey(live.pageId, live.blockId);
    if (latestCoveredKeys.has(key)) continue;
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

  return {
    slicesByMessageId,
    contextChipsByMessageId,
    activeLiveItems: [...activeLiveByKey.values()],
    trailCoveredPageIds,
  };
}
