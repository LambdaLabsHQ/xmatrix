"use client";

import { useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { sha256 } from "@noble/hashes/sha2.js";
import {
  lowercaseHex,
  parseAgentStopInvocation,
  type AgentInvocationQueryPage,
  type ChannelReaction,
  type ChannelSnapshot,
} from "@xmatrix/protocol";
import { InvocationAccessError, invocationSourceMessages } from "./mention-invocation-query";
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
