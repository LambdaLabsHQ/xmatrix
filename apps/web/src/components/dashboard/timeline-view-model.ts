"use client";

import { useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { sha256 } from "@noble/hashes/sha2.js";
import {
  channelActivityOf,
  lowercaseHex,
  parseAgentStopInvocation,
  type AgentInvocationQueryPage,
  type ChannelReaction,
  type ChannelSnapshot,
} from "@xmatrix/protocol";
import { InvocationAccessError, invocationSourceMessages, isInvocationSource } from "./mention-invocation-query";
import { readChannelInvocations } from "./channel-invocations";
import { normalizeMessageBodyForDisplay } from "./message-text";
import { sameValue } from "../../lib/same-value";
import type { TimelineItem } from "./workspace-shell-message-model";

const bodyHashes = new WeakMap<TimelineItem, string>();
function bodyHashOf(message: TimelineItem): string {
  let hash = bodyHashes.get(message);
  if (hash === undefined) {
    hash = lowercaseHex(sha256(new TextEncoder().encode(message.body)));
    bodyHashes.set(message, hash);
  }
  return hash;
}

const stopCommands = new WeakMap<TimelineItem, boolean>();
export function isStopCommand(message: TimelineItem): boolean {
  let known = stopCommands.get(message);
  if (known === undefined) {
    known = parseAgentStopInvocation(normalizeMessageBodyForDisplay(message.body, message.senderKind)) !== undefined;
    stopCommands.set(message, known);
  }
  return known;
}

/** Pure grouping of invocation records by `sourceMessageId`. */
export function groupBySourceMessageId<T extends { sourceMessageId: string }>(
  items: readonly T[] | undefined,
): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const item of items ?? []) {
    const list = grouped.get(item.sourceMessageId);
    if (list) list.push(item);
    else grouped.set(item.sourceMessageId, [item]);
  }
  return grouped;
}

/** Reuses equal values from `previous` so untouched message rows keep referential identity. */
export function shareMapValues<K, V>(previous: ReadonlyMap<K, V>, next: Map<K, V>): Map<K, V> {
  if (previous.size === 0 && next.size === 0) return previous as Map<K, V>;
  let unchanged = previous.size === next.size;
  for (const [key, value] of next) {
    const prior = previous.get(key);
    if (prior !== undefined && sameValue(prior, value)) {
      next.set(key, prior);
    } else {
      unchanged = false;
    }
  }
  return unchanged ? (previous as Map<K, V>) : next;
}

/** Retains every invocation record whose message stayed unchanged while a wider scope loads. */
export function selectInvocationPlaceholderData(
  previous: AgentInvocationQueryPage | undefined,
  selected: ReadonlySet<string>,
): AgentInvocationQueryPage | undefined {
  if (!previous || !selected.size) return undefined;
  return {
    launches: previous.launches.filter((l) => selected.has(l.sourceMessageId)),
    rejections: previous.rejections?.filter((r) => selected.has(r.sourceMessageId)),
    continuations: previous.continuations?.filter((c) => selected.has(c.sourceMessageId)),
    executions: previous.executions?.filter((e) => selected.has(e.sourceMessageId)),
    stops: previous.stops?.filter((s) => selected.has(s.sourceMessageId)),
    targets: previous.targets?.filter((t) => selected.has(t.sourceMessageId)),
    launchChoices: previous.launchChoices?.filter((c) => selected.has(c.messageId)),
    asks: previous.asks?.filter((a) => selected.has(a.messageId)),
    nextCursor: null,
  };
}

/** Retains the previous visible scope for `channelId` while it still covers every id in view. */
export function heldScope(
  previous: { channelId: string; ids: string[] } | null,
  channelId: string,
  ids: string[],
): { channelId: string; ids: string[] } {
  if (previous?.channelId === channelId && (ids.length > 0 || previous.ids.length === 0)) {
    const held = new Set(previous.ids);
    if (ids.every((id) => held.has(id))) return previous;
  }
  return { channelId, ids };
}

/** Matches `loadInvocationPages`'s hard cap (chunked by 100 to obey Hub's <=100 per-request limit). */
export const MAX_VISIBLE_INVOCATION_SCOPE_IDS = 1_000;
/** Trailing invocation sources prefetched in one page (`pageSize: 100`) to avoid cascading per-viewport auto-fold shrinks. */
export const INVOCATION_PREFETCH_PAGE_SIZE = 100;

/**
 * Expands the channel's invocation query scope to cover all visible items,
 * previously queried items still in the timeline (monotonically retained so
 * scrolling never drops and re-queries the same ids), and up to one full
 * prefetch page (`INVOCATION_PREFETCH_PAGE_SIZE` = 100) of trailing invocation
 * sources so auto-fold completes in one pass instead of cascading viewport-by-viewport.
 */
export function expandInvocationScope(
  timeline: readonly TimelineItem[],
  visibleIds: readonly string[] | undefined,
  previousIds: readonly string[] | undefined,
  maxInvocationIds = MAX_VISIBLE_INVOCATION_SCOPE_IDS,
): string[] {
  const limit = Math.max(0, maxInvocationIds);
  if (limit === 0 || timeline.length === 0) return [];
  const validSources = new Map<string, TimelineItem>();
  const allSourceIds: string[] = [];
  for (const item of timeline) {
    const id = item.messageId || item.id;
    if (!id || validSources.has(id) || !isInvocationSource(item)) continue;
    validSources.set(id, item);
    allSourceIds.push(id);
  }
  if (allSourceIds.length === 0) return [];

  const result: string[] = [];
  const seen = new Set<string>();
  const add = (id: string) => {
    if (result.length >= limit || seen.has(id) || !validSources.has(id)) return;
    seen.add(id);
    result.push(id);
  };

  // Priority 1: currently visible rows so what is on screen is always included.
  for (const id of visibleIds ?? []) add(id);
  // Priority 2: trailing prefetch page (newest first) so the whole initial history page folds in one round trip.
  const prefetchStart = Math.max(0, allSourceIds.length - INVOCATION_PREFETCH_PAGE_SIZE);
  for (let i = allSourceIds.length - 1; i >= prefetchStart; i -= 1) {
    add(allSourceIds[i]!);
  }
  // Priority 3: previously fetched ids still in timeline (monotonic retention prevents oscillation on scroll).
  for (const id of previousIds ?? []) add(id);

  // Preserve chronological timeline order for deterministic React Query cache keys.
  return allSourceIds.filter((id) => seen.has(id));
}

/**
 * Expands rendered Virtuoso rows into the real timeline message IDs that need
 * invocation/execution queries (`invocationIds`) and page-edit lookups (`agentIds`).
 *
 * Folded rows (`autoFold.items`) carry synthetic top-level IDs outside
 * `timelineById`, so expanding them keeps underlying message scopes intact.
 * Visible replies also include their in-timeline parent invocation source so a
 * parent just above the viewport still loads its execution state.
 *
 * `invocationIds` is bounded by `maxInvocationIds` (default 1,000, matching
 * `loadInvocationPages`), prioritizing unfolded rows and each folded group's first
 * item ahead of secondary folded children so dense screens never trip the client limit.
 */
export function collectVisibleRowScopes(
  renderedItems: ReadonlyArray<{ data?: TimelineItem }>,
  timelineById: ReadonlyMap<string, TimelineItem>,
  maxInvocationIds = MAX_VISIBLE_INVOCATION_SCOPE_IDS,
): { invocationIds: string[]; agentIds: string[] } {
  const invocationIds: string[] = [];
  const seenInvocation = new Set<string>();
  const agentIds: string[] = [];
  const seenAgent = new Set<string>();

  const addInvocation = (item: TimelineItem | undefined) => {
    if (!item || invocationIds.length >= maxInvocationIds) return;
    const id = item.messageId || item.id;
    if (!id || seenInvocation.has(id) || !timelineById.has(id)) return;
    if (!isInvocationSource(item)) return;
    seenInvocation.add(id);
    invocationIds.push(id);
  };

  const addAgent = (item: TimelineItem | undefined) => {
    if (!item || item.senderKind !== "agent" || !item.messageId || item.writing) return;
    if (seenAgent.has(item.messageId) || !timelineById.has(item.messageId)) return;
    seenAgent.add(item.messageId);
    agentIds.push(item.messageId);
  };

  const visitItem = (item: TimelineItem) => {
    addInvocation(item);
    addAgent(item);
    const parentId = item.replyToMessageId ?? item.replyTo?.messageId;
    if (parentId) {
      addInvocation(timelineById.get(parentId));
    }
  };

  const secondaryFoldChildren: TimelineItem[] = [];
  for (const { data } of renderedItems) {
    if (!data) continue;
    const foldItems = data.autoFold?.items;
    if (foldItems && foldItems.length > 0) {
      visitItem(foldItems[0]!);
      for (let i = 1; i < foldItems.length; i += 1) {
        secondaryFoldChildren.push(foldItems[i]!);
      }
    } else {
      visitItem(data);
    }
  }
  for (const child of secondaryFoldChildren) {
    visitItem(child);
  }

  return { invocationIds, agentIds };
}

/**
 * Pure prepend-anchoring invariant for Virtuoso's inverse timeline:
 * - Switching channels resets `firstItemIndex` to `defaultIndex` with `prependedCount = 0`.
 * - Prepending `k` rows ahead of the exact previous window shifts `firstItemIndex` down by `k`.
 * - Any non-prepend update leaves `firstItemIndex` unchanged.
 */
export function resolveNextFirstItemIndex(
  previous: { channelId?: string; itemIds: readonly string[] },
  channelId: string | undefined,
  rows: readonly Pick<TimelineItem, "id">[],
  currentFirstItemIndex: number,
  defaultIndex = 1_000_000,
): { prependedCount: number; nextFirstItemIndex: number } {
  if (previous.channelId !== channelId) {
    return { prependedCount: 0, nextFirstItemIndex: defaultIndex };
  }
  const firstPrevId = previous.itemIds[0];
  const offset = firstPrevId !== undefined ? rows.findIndex((row) => row.id === firstPrevId) : -1;
  const prependedCount =
    offset > 0 && previous.itemIds.every((id, index) => rows[offset + index]?.id === id)
      ? offset
      : 0;
  return {
    prependedCount,
    nextFirstItemIndex: prependedCount > 0 ? currentFirstItemIndex - prependedCount : currentFirstItemIndex,
  };
}

/**
 * Whether row identity changed anywhere before the tail (prepend, mid-document
 * insert/delete/move, or fold change). Pure tail appends/pops return false so
 * reading mode stays active without mounting a heavy prepend observer.
 */
export function hasNonTailRowStructureChange(
  previous: { channelId?: string; itemIds: readonly string[] },
  channelId: string | undefined,
  rows: readonly Pick<TimelineItem, "id">[],
): boolean {
  if (previous.channelId !== channelId || previous.itemIds.length === 0 || rows.length === 0) {
    return false;
  }
  const shared = Math.min(previous.itemIds.length, rows.length);
  for (let i = 0; i < shared; i += 1) {
    if (previous.itemIds[i] !== rows[i]?.id) return true;
  }
  return false;
}

/**
 * Pure per-row height estimate for `react-virtuoso`'s `heightEstimates` seed.
 * Prevents a tall newest message (e.g. 400px) from inflating 30 compact work
 * rows (26px) to 12,000px of phantom padding that whipsaws upward scrolling.
 */
export function estimateTimelineRowHeight(item: TimelineItem): number {
  if (item.recalledAt) return 32;
  const activity = channelActivityOf(item.metadata);
  if (activity?.kind === "work") return 26;
  if (item.autoFold || item.connectorCalls?.length) return 38;
  if (item.githubSlip?.length) return 110 + Math.min(item.githubSlip.length - 1, 4) * 32;
  const body = item.body ?? "";
  let lines = 0;
  for (const rawLine of body.split("\n")) {
    lines += Math.max(1, Math.ceil(rawLine.length / 46));
  }
  const attachmentAllowance = (item.attachments?.length ?? 0) * 160;
  return Math.min(960, Math.max(44, 28 + lines * 22 + attachmentAllowance));
}

/** Pure high-water exposure fold across rendered timeline items. */
export function computeExposedHighWater(
  items: ReadonlyArray<{ data?: Pick<TimelineItem, "channelId" | "sequence" | "connectorResults"> }>,
  fallbackChannelId: string | undefined,
): Map<string, number> {
  const highWater = new Map<string, number>();
  // A connector result drawn on its command is seen with that command.
  for (const message of items.flatMap(({ data }) => data ? [data, ...(data.connectorResults ?? [])] : [])) {
    const channelId = message.channelId ?? fallbackChannelId;
    const sequence = message.sequence;
    if (!channelId || typeof sequence !== "number" || !Number.isFinite(sequence) || sequence <= 0) continue;
    highWater.set(channelId, Math.max(highWater.get(channelId) ?? 0, sequence));
  }
  return highWater;
}

export function timelineBelongsToChannel(timeline: readonly TimelineItem[], channelId: string): boolean {
  return timeline.every((message) => message.channelId === undefined || message.channelId === channelId);
}

export function messageAnchorId(message: TimelineItem): string | undefined {
  return message.messageId ? `message:${message.messageId}` : undefined;
}

export function messageCopyText(message: TimelineItem): string {
  const body = normalizeMessageBodyForDisplay(message.body, message.senderKind);
  return message.isEvent && message.author !== "xMatrix" ? `${message.author} - ${body}` : body;
}

export function reactionReactorsSummary(reaction: ChannelReaction, currentUserIdentityId: string): string {
  const names = reaction.reactors.map((r) => (r.identityId === currentUserIdentityId ? "You" : r.label));
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function attachmentCopyLabel(name: string, failed: boolean, copied: boolean): string {
  return `${failed ? "Could not copy" : copied ? "Copied" : "Copy"} ${name}`;
}

export function useChannelAgentLaunches(
  channel: ChannelSnapshot | null,
  token: string | null,
  timeline: readonly TimelineItem[],
  visibleMessageIds?: readonly string[],
  viewerIdentity?: string | null,
) {
  const launchSourceMessages = useMemo(() => invocationSourceMessages(timeline, visibleMessageIds), [timeline, visibleMessageIds]);
  const shownMessageIds = useMemo(() => launchSourceMessages.map((m) => m.messageId || m.id), [launchSourceMessages]);
  const shownRevisionKey = useMemo(
    () => launchSourceMessages.map((m) => [bodyHashOf(m), m.editedAt, m.recalledAt]),
    [launchSourceMessages],
  );
  const askedRef = useRef<{ channelId?: string; ids: string[]; revisions: unknown[][] } | null>(null);
  const channelId = channel?.id;
  const { ids: sourceMessageIds, revisions: sourceRevisionKey } = useMemo(() => {
    const asked = askedRef.current;
    if (asked && asked.channelId === channelId && shownMessageIds.length > 0) {
      const askedRevision = new Map(asked.ids.map((id, i) => [id, JSON.stringify(asked.revisions[i])]));
      if (shownMessageIds.every((id, i) => askedRevision.get(id) === JSON.stringify(shownRevisionKey[i]))) return asked;
    }
    return (askedRef.current = { channelId, ids: shownMessageIds, revisions: shownRevisionKey });
  }, [channelId, shownMessageIds, shownRevisionKey]);

  return useQuery<AgentInvocationQueryPage>({
    queryKey: ["agent-launches", channel?.id, viewerIdentity, sourceMessageIds, sourceRevisionKey],
    enabled: Boolean(token && viewerIdentity && channel?.id && shownMessageIds.length),
    retry: false,
    placeholderData: (previous, previousQuery) => {
      if (!previous || !previousQuery || previousQuery.queryKey[1] !== channel?.id
        || previousQuery.queryKey[2] !== viewerIdentity || previousQuery.state.error instanceof InvocationAccessError) {
        return undefined;
      }
      const priorIds = previousQuery.queryKey[3] as readonly string[] | undefined;
      const priorRevisions = previousQuery.queryKey[4] as readonly unknown[] | undefined;
      const priorVersions = new Map(priorIds?.map((id, i) => [id, JSON.stringify(priorRevisions?.[i])]));
      const selected = new Set(sourceMessageIds.filter((id, i) => priorVersions.get(id) === JSON.stringify(sourceRevisionKey[i])));
      return selectInvocationPlaceholderData(previous, selected);
    },
    queryFn: ({ signal }) => readChannelInvocations(channel!.id, token!, sourceMessageIds, signal),
  });
}
