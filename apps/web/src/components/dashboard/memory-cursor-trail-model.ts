import { mctProjectJson } from "#mbt/voice_workspace_models";
import {
  encodeMbtSentinelJson,
  unshieldLoneSurrogatesInValue,
  type PageCursorTrailEntry,
  type PageCursorTrailScope,
} from "@xmatrix/protocol";
import type { InlineRowCursorDescriptor, PlacedMemoryCursor } from "./channel-attention-projection";
import {
  parseFlowMemoryIsoMs,
  type FlowLinkedMemoryMessage,
} from "./flow-linked-memory-model";
import type { MemoryWindowActivity } from "./memory-activity-model";

/** @testonly */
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

type RawProjectedItem = Omit<ProjectedMemoryTrailItem, "activeCursors"> & {
  readonly liveCursorIndices: readonly number[];
};

interface RawProjectionResult {
  readonly slicesByMessageId: Record<string, readonly RawProjectedItem[]>;
  readonly activeLiveItems: readonly RawProjectedItem[];
  readonly trailCoveredPageIds: readonly string[];
  readonly updatedTargetKeys: readonly string[];
  readonly focusTextsByTargetKey: Record<string, readonly string[]>;
  readonly activeCursorIndicesByTargetKey: Record<string, readonly number[]>;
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
  const editedByMsgObj: Record<string, string[]> = {};
  if (input.editedPageIdsByMessage) {
    for (const [msgId, pageIds] of input.editedPageIdsByMessage) {
      editedByMsgObj[msgId] = [...pageIds];
    }
  }
  const pageTitleObj: Record<string, string> = {};
  if (input.pageTitleLookup) {
    for (const [pageId, title] of input.pageTitleLookup) {
      pageTitleObj[pageId] = title;
    }
  }

  const payload = {
    hasOlderMessages: Boolean(input.hasOlderMessages),
    excludePageId: input.excludePageId ?? null,
    editedSectionKeys: input.editedSectionKeys ? [...input.editedSectionKeys] : [],
    editedWholePageIds: input.editedWholePageIds ? [...input.editedWholePageIds] : [],
    editedPageIdsByMessage: editedByMsgObj,
    embeddedSectionKeys: input.embeddedSectionKeys ? [...input.embeddedSectionKeys] : [],
    pageTitleLookup: pageTitleObj,
    messages: input.messages.map((m) => ({
      id: m.id,
      recalled: Boolean(m.recalled),
      sentAtMs: parseFlowMemoryIsoMs(m.sentAt),
      editedAtMs: parseFlowMemoryIsoMs(m.editedAt),
      isAgent: Boolean(m.isAgent),
      senderInstanceId: m.senderInstanceId ?? "",
      canOwnMemory: m.canOwnMemory !== false,
    })),
    trailEntries: input.trailEntries.map((e) => ({
      pageId: e.pageId,
      pageTitle: e.pageTitle,
      blockId: e.blockId,
      verb: e.verb,
      scope: e.scope,
      focusText: e.focusText ?? "",
      actorKind: e.actorKind,
      actorId: e.actorId,
      createdAt: e.createdAt,
      createdAtMs: parseFlowMemoryIsoMs(e.createdAt),
    })),
    liveMemoryCursors: input.liveMemoryCursors.map((live) => ({
      pageId: live.pageId,
      blockId: live.blockId,
      verb: live.record.verb,
      object: live.record.object ?? "",
      sinceIso: new Date(live.record.since).toISOString(),
    })),
  };

  const raw = unshieldLoneSurrogatesInValue(
    JSON.parse(mctProjectJson(encodeMbtSentinelJson(payload))),
  ) as RawProjectionResult;

  const hydrateItem = (item: RawProjectedItem): ProjectedMemoryTrailItem => ({
    key: item.key,
    pageId: item.pageId,
    pageTitle: item.pageTitle,
    blockId: item.blockId,
    activity: item.activity,
    scope: item.scope,
    focusTexts: item.focusTexts,
    activeCursors: item.liveCursorIndices.map((idx) => input.liveMemoryCursors[idx]!.descriptor),
    lastSeenAt: item.lastSeenAt,
  });

  const slicesByMessageId = new Map<string, readonly ProjectedMemoryTrailItem[]>();
  for (const [msgId, items] of Object.entries(raw.slicesByMessageId)) {
    slicesByMessageId.set(msgId, items.map(hydrateItem));
  }

  const focusTextsByTargetKey = new Map<string, readonly string[]>();
  for (const [key, list] of Object.entries(raw.focusTextsByTargetKey)) {
    focusTextsByTargetKey.set(key, list);
  }

  const activeCursorsByTargetKey = new Map<string, readonly InlineRowCursorDescriptor[]>();
  for (const [key, indices] of Object.entries(raw.activeCursorIndicesByTargetKey)) {
    activeCursorsByTargetKey.set(
      key,
      indices.map((idx) => input.liveMemoryCursors[idx]!.descriptor),
    );
  }

  return {
    slicesByMessageId,
    activeLiveItems: raw.activeLiveItems.map(hydrateItem),
    trailCoveredPageIds: new Set(raw.trailCoveredPageIds),
    updatedTargetKeys: new Set(raw.updatedTargetKeys),
    focusTextsByTargetKey,
    activeCursorsByTargetKey,
  };
}
