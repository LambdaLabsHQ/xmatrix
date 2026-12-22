"use client";

import { useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { hasBundledAgentLaunches, readBundledAgentLaunches } from "./channel-open-bundle-cache";
import { prSlipTailVisibleRowCount } from "@xmatrix/core-mbt";
import {
  channelActivityOf,
  parseAgentStopInvocation,
  writtenBlockCommands,
  type AgentInvocationQueryPage,
  type ChannelReaction,
  type ChannelSnapshot,
} from "@xmatrix/protocol";
import { InvocationAccessError, invocationSourceMessages, isInvocationSource } from "./mention-invocation-query";
import { readChannelInvocations } from "./channel-invocations";
import { normalizeMessageBodyForDisplay } from "./message-text";
import { sameValue } from "../../lib/same-value";
import type { TimelineItem } from "./workspace-shell-message-model";

export interface InvocationRevision {
  readonly key: string;
  readonly editedAt?: string;
  readonly recalledAt?: string;
}

const INLINE_INVOCATION_BODY_KEY_MAX_CHARS = 48;
const invocationRevisions = new WeakMap<TimelineItem, InvocationRevision>();
const invocationRevisionBodies = new WeakMap<InvocationRevision, string>();
const invocationSummonsSignatures = new WeakMap<InvocationRevision, string>();

function compactInvocationBodyKey(body: string): string {
  if (body.length <= INLINE_INVOCATION_BODY_KEY_MAX_CHARS) return body;
  let h1 = 0xdeadbeef ^ body.length;
  let h2 = 0x41c6ce57 ^ body.length;
  for (let i = 0; i < body.length; i += 1) {
    const ch = body.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `\0${body.length.toString(36)}:${(4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)}`;
}

function sameInvocationRevision(a: InvocationRevision | undefined, b: InvocationRevision | undefined): boolean {
  if (a === b) return true;
  if (!a || !b || a.key !== b.key || a.editedAt !== b.editedAt || a.recalledAt !== b.recalledAt) return false;
  return invocationRevisionBodies.get(a) === invocationRevisionBodies.get(b);
}

function operationalSummonsSignatureOf(revision: InvocationRevision): string {
  const hit = invocationSummonsSignatures.get(revision);
  if (hit !== undefined) return hit;
  const body = invocationRevisionBodies.get(revision) ?? "";
  const summons = body && (body.includes("@") || body.includes("\uff20"))
    ? writtenBlockCommands(body).filter((c) => c.kind === "summon")
    : [];
  const signature = summons.length > 0 ? JSON.stringify(summons.map(({ start, end }) => [start, body.slice(start, end)])) : "";
  invocationSummonsSignatures.set(revision, signature);
  return signature;
}

export function invocationRevisionOf(message: TimelineItem): InvocationRevision {
  const cached = invocationRevisions.get(message);
  if (cached) return cached;
  const body = message.body ?? "";
  const revision: InvocationRevision = {
    key: compactInvocationBodyKey(body),
    editedAt: message.editedAt,
    recalledAt: message.recalledAt,
  };
  invocationRevisionBodies.set(revision, body);
  invocationRevisions.set(message, revision);
  return revision;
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

export function groupBySourceMessageId<T extends { sourceMessageId: string }>(items: readonly T[] | undefined): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const item of items ?? []) {
    const list = grouped.get(item.sourceMessageId);
    if (list) list.push(item);
    else grouped.set(item.sourceMessageId, [item]);
  }
  return grouped;
}

export function shareMapValues<K, V>(previous: ReadonlyMap<K, V>, next: Map<K, V>): Map<K, V> {
  if (previous.size === 0 && next.size === 0) return previous as Map<K, V>;
  let unchanged = previous.size === next.size;
  for (const [key, value] of next) {
    const prior = previous.get(key);
    if (prior !== undefined && sameValue(prior, value)) next.set(key, prior);
    else unchanged = false;
  }
  return unchanged ? (previous as Map<K, V>) : next;
}

export function selectInvocationPlaceholderData(
  previous: AgentInvocationQueryPage | undefined,
  prior: ReadonlyMap<string, InvocationRevision>,
  current: ReadonlyMap<string, InvocationRevision>,
): AgentInvocationQueryPage | undefined {
  if (!previous) return undefined;
  const selected = new Set<string>();
  const sameSummons = new Set<string>();
  for (const [id, after] of current) {
    const before = prior.get(id);
    if (!before) continue;
    if (sameInvocationRevision(before, after)) selected.add(id);
    else if (!before.recalledAt && !after.recalledAt) {
      const afterSummons = operationalSummonsSignatureOf(after);
      if (afterSummons && operationalSummonsSignatureOf(before) === afterSummons) sameSummons.add(id);
    }
  }
  const launches = previous.launches.filter((l) => selected.has(l.sourceMessageId) || sameSummons.has(l.sourceMessageId));
  if (!selected.size && !launches.length) return undefined;
  return {
    launches,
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

export const MAX_VISIBLE_INVOCATION_SCOPE_IDS = 1_000;
export const INVOCATION_PREFETCH_PAGE_SIZE = 100;
export const PAGE_EDITS_PREFETCH_PAGE_SIZE = 40;

function selectPrioritizedScopeIds<T>(
  items: readonly T[],
  pickId: (item: T) => string | undefined,
  visibleIds: readonly string[] | undefined,
  previousIds: readonly string[] | undefined,
  prefetchPageSize: number,
  maxIds: number,
): string[] {
  const limit = Math.max(0, maxIds);
  if (limit === 0 || items.length === 0) return [];
  const validSet = new Set<string>();
  const allIds: string[] = [];
  for (const item of items) {
    const id = pickId(item);
    if (!id || validSet.has(id)) continue;
    validSet.add(id);
    allIds.push(id);
  }
  if (allIds.length === 0) return [];
  const seen = new Set<string>();
  const add = (id: string) => { if (seen.size < limit && !seen.has(id) && validSet.has(id)) seen.add(id); };
  for (const id of visibleIds ?? []) add(id);
  for (let i = allIds.length - 1; i >= Math.max(0, allIds.length - prefetchPageSize); i -= 1) add(allIds[i]!);
  for (const id of previousIds ?? []) add(id);
  return allIds.filter((id) => seen.has(id));
}

export function expandPageEditsScope(
  timeline: readonly Pick<TimelineItem, "senderKind" | "messageId" | "writing">[],
  visibleIds: readonly string[] | undefined,
  previousIds: readonly string[] | undefined,
  maxAgentIds = 100,
): string[] {
  return selectPrioritizedScopeIds(
    timeline,
    (item) => (item.senderKind === "agent" && item.messageId && !item.writing ? item.messageId : undefined),
    visibleIds, previousIds, PAGE_EDITS_PREFETCH_PAGE_SIZE, maxAgentIds,
  );
}

export function expandInvocationScope(
  timeline: readonly TimelineItem[],
  visibleIds: readonly string[] | undefined,
  previousIds: readonly string[] | undefined,
  maxInvocationIds = MAX_VISIBLE_INVOCATION_SCOPE_IDS,
): string[] {
  return selectPrioritizedScopeIds(
    timeline,
    (item) => (isInvocationSource(item) ? (item.messageId || item.id) : undefined),
    visibleIds, previousIds, INVOCATION_PREFETCH_PAGE_SIZE, maxInvocationIds,
  );
}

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
    if (!id || seenInvocation.has(id) || !timelineById.has(id) || !isInvocationSource(item)) return;
    seenInvocation.add(id);
    invocationIds.push(id);
  };
  const visitItem = (item: TimelineItem) => {
    addInvocation(item);
    if (item.senderKind === "agent" && item.messageId && !item.writing && !seenAgent.has(item.messageId) && timelineById.has(item.messageId)) {
      seenAgent.add(item.messageId);
      agentIds.push(item.messageId);
    }
    const parentId = item.replyToMessageId ?? item.replyTo?.messageId;
    if (parentId) addInvocation(timelineById.get(parentId));
  };

  const secondaryFoldChildren: TimelineItem[] = [];
  for (const { data } of renderedItems) {
    if (!data) continue;
    const foldItems = data.autoFold?.items;
    if (foldItems?.length) {
      visitItem(foldItems[0]!);
      for (let i = 1; i < foldItems.length; i += 1) secondaryFoldChildren.push(foldItems[i]!);
    } else {
      visitItem(data);
    }
  }
  for (const child of secondaryFoldChildren) visitItem(child);
  return { invocationIds, agentIds };
}

export type TimelineRowIdentityLike = Pick<TimelineItem, "id"> & {
  messageId?: string;
  folded?: readonly Pick<TimelineItem, "id" | "messageId" | "connectorResults">[];
  autoFold?: { items: readonly Pick<TimelineItem, "id" | "messageId" | "connectorResults">[] };
  connectorCalls?: readonly Pick<TimelineItem, "id" | "messageId" | "connectorResults">[];
  connectorResults?: readonly Pick<TimelineItem, "id" | "messageId">[];
  ownedNornCards?: readonly Pick<TimelineItem, "id" | "messageId">[];
  ownedGitHubSlips?: readonly import("./workspace-shell-message-model").GitHubSlipEntry[];
  ownedConnectorGroups?: readonly Pick<TimelineItem, "id" | "messageId" | "connectorCalls" | "connectorResults">[];
  attachedWorkTraces?: readonly Pick<TimelineItem, "id" | "messageId">[];
  attachedConnectorTraces?: readonly Pick<TimelineItem, "id" | "messageId" | "connectorResults">[];
};

const rowMemberKeysCache = new WeakMap<TimelineRowIdentityLike, string[]>();

export function timelineRowMemberKeys(row: TimelineRowIdentityLike): string[] {
  const cached = rowMemberKeysCache.get(row);
  if (cached) return cached;
  if (
    !row.folded?.length && !row.autoFold?.items.length && !row.connectorCalls?.length
    && !row.attachedWorkTraces?.length && !row.attachedConnectorTraces?.length
    && !row.connectorResults?.length && !row.ownedNornCards?.length
    && !row.ownedGitHubSlips?.length && !row.ownedConnectorGroups?.length
  ) {
    const simple = row.messageId && row.messageId !== row.id ? [row.id, row.messageId] : [row.id];
    rowMemberKeysCache.set(row, simple);
    return simple;
  }
  const keys = new Set<string>();
  const add = (value: string | undefined) => { if (value) keys.add(value); };
  const visitChild = (child: Pick<TimelineItem, "id" | "messageId" | "connectorResults">) => {
    add(child.id);
    add(child.messageId);
    for (const r of child.connectorResults ?? []) {
      add(r.id);
      add(r.messageId);
    }
  };
  add(row.id);
  add(row.messageId);
  for (const list of [row.folded, row.autoFold?.items, row.connectorCalls, row.attachedWorkTraces, row.attachedConnectorTraces, row.connectorResults, row.ownedNornCards]) {
    for (const item of list ?? []) visitChild(item);
  }
  for (const slip of row.ownedGitHubSlips ?? []) {
    for (const item of slip.kind === "workflow_run" ? [slip.item] : slip.items) visitChild(item);
  }
  for (const group of row.ownedConnectorGroups ?? []) {
    visitChild(group);
    for (const call of group.connectorCalls ?? []) visitChild(call);
  }
  const resolved = Array.from(keys);
  rowMemberKeysCache.set(row, resolved);
  return resolved;
}

export function resolveNextFirstItemIndex(
  previous: {
    channelId?: string;
    itemIds: readonly string[];
    itemMemberKeys?: readonly (readonly string[])[]
  },
  channelId: string | undefined,
  rows: readonly TimelineRowIdentityLike[],
  currentFirstItemIndex: number,
  defaultIndex = 1_000_000,
): { prependedCount: number; nextFirstItemIndex: number } {
  if (previous.channelId !== channelId) return { prependedCount: 0, nextFirstItemIndex: defaultIndex };
  const unchanged = { prependedCount: 0, nextFirstItemIndex: currentFirstItemIndex };
  if (previous.itemIds.length === 0 || rows.length === 0) return unchanged;
  const exactOffset = rows.findIndex((row) => row.id === previous.itemIds[0]);
  if (exactOffset > 0 && previous.itemIds.every((id, index) => rows[exactOffset + index]?.id === id)) {
    const prependedCount = Math.min(exactOffset, currentFirstItemIndex);
    return { prependedCount, nextFirstItemIndex: currentFirstItemIndex - prependedCount };
  }

  const nextIndexByKey = new Map<string, number>();
  rows.forEach((row, rowIndex) => {
    for (const key of timelineRowMemberKeys(row)) if (!nextIndexByKey.has(key)) nextIndexByKey.set(key, rowIndex);
  });
  const matched: Array<{ prevIndex: number; nextIndex: number; shift: number }> = [];
  for (let prevIndex = 0; prevIndex < previous.itemIds.length; prevIndex += 1) {
    const keys = previous.itemMemberKeys?.[prevIndex] ?? [previous.itemIds[prevIndex]!];
    const foundIndex = keys.map((k) => nextIndexByKey.get(k)).find((idx): idx is number => idx !== undefined);
    if (foundIndex !== undefined) matched.push({
      prevIndex,
      nextIndex: foundIndex,
      shift: foundIndex - prevIndex,
    });
  }

  const allSurvived = matched.length === previous.itemIds.length;
  if ((!allSurvived && !(matched.length >= 2 && matched.length * 2 >= previous.itemIds.length))
    || (matched[0]?.prevIndex === 0 && matched[0]?.nextIndex === 0)) {
    return unchanged;
  }

  const shiftStats = new Map<number, { count: number; earliestPrevIndex: number }>();
  for (const { shift, prevIndex } of matched) {
    if (shift <= 0) continue;
    const existing = shiftStats.get(shift);
    if (existing) existing.count += 1;
    else shiftStats.set(shift, { count: 1, earliestPrevIndex: prevIndex });
  }
  let bestShift = 0;
  let bestCount = 0;
  let bestEarliest = Number.POSITIVE_INFINITY;
  for (const [shift, stats] of shiftStats) {
    if (stats.count > bestCount || (stats.count === bestCount && stats.earliestPrevIndex < bestEarliest)) {
      bestShift = shift;
      bestCount = stats.count;
      bestEarliest = stats.earliestPrevIndex;
    }
  }
  if (bestShift <= 0 || (!allSurvived && bestCount < 2)) return unchanged;
  const prependedCount = Math.min(bestShift, currentFirstItemIndex);
  return { prependedCount, nextFirstItemIndex: currentFirstItemIndex - prependedCount };
}

export function hasNonTailRowStructureChange(
  previous: { channelId?: string; itemIds: readonly string[] },
  channelId: string | undefined,
  rows: readonly Pick<TimelineItem, "id">[],
): boolean {
  if (previous.channelId !== channelId || previous.itemIds.length === 0 || rows.length === 0) return false;
  const shared = Math.min(previous.itemIds.length, rows.length);
  for (let i = 0; i < shared; i += 1) if (previous.itemIds[i] !== rows[i]?.id) return true;
  return false;
}

export function assignStableTimelineRowKeys(
  rows: readonly Pick<TimelineItem, "id" | "connectorCalls">[],
  previousByMemberId: ReadonlyMap<string, string>,
): { rowKeyById: Map<string, string>; nextByMemberId: Map<string, string> } {
  const rowKeyById = new Map<string, string>();
  const claimed = new Set<string>();
  const nextByMemberId = new Map<string, string>();

  for (const row of rows) {
    if (!row.connectorCalls?.length) {
      rowKeyById.set(row.id, row.id);
      claimed.add(row.id);
    }
  }
  for (const row of rows) {
    const calls = row.connectorCalls;
    if (!calls?.length) continue;
    const firstId = calls[0]!.id;
    const lastId = calls[calls.length - 1]!.id;
    const candidate = previousByMemberId.get(firstId) ?? previousByMemberId.get(lastId);
    let key = candidate && !claimed.has(candidate) ? candidate : !claimed.has(row.id) ? row.id : `${row.id}:${lastId}`;
    for (let suffix = 1; claimed.has(key); suffix += 1) key = `${row.id}:${lastId}:${suffix}`;
    claimed.add(key);
    rowKeyById.set(row.id, key);
    nextByMemberId.set(firstId, key);
    nextByMemberId.set(lastId, key);
  }
  return { rowKeyById, nextByMemberId };
}

export function estimateTimelineRowHeight(item: TimelineItem): number {
  if (item.recalledAt) return 32;
  if (channelActivityOf(item.metadata)?.kind === "work") return 26;
  if (item.autoFold || item.connectorCalls?.length) return 38;
  if (item.githubSlip?.length) {
    return 96 + Math.min(Math.max(prSlipTailVisibleRowCount(item.githubSlip.length) - 1, 0), 4) * 32;
  }
  let lines = 0;
  for (const rawLine of (item.body ?? "").split("\n")) lines += Math.max(1, Math.ceil(rawLine.length / 46));
  return Math.min(960, Math.max(44, 28 + lines * 22 + (item.attachments?.length ?? 0) * 160));
}

export function computeExposedHighWater(
  items: ReadonlyArray<{ data?: Pick<TimelineItem, "channelId" | "sequence" | "connectorResults" | "attachedWorkTraces" | "attachedConnectorTraces"> }>,
  fallbackChannelId: string | undefined,
): Map<string, number> {
  const highWater = new Map<string, number>();
  for (const message of items.flatMap(({ data }) => {
    if (!data) return [];
    const nested = (data.attachedConnectorTraces ?? []).flatMap((call) => [call, ...(call.connectorResults ?? [])]);
    return [data, ...(data.connectorResults ?? []), ...(data.attachedWorkTraces ?? []), ...nested];
  })) {
    const channelId = message.channelId ?? fallbackChannelId;
    const seq = message.sequence;
    if (!channelId || typeof seq !== "number" || !Number.isFinite(seq) || seq <= 0) continue;
    highWater.set(channelId, Math.max(highWater.get(channelId) ?? 0, seq));
  }
  return highWater;
}

export function timelineBelongsToChannel(timeline: readonly TimelineItem[], channelId: string): boolean {
  return timeline.every((m) => m.channelId === undefined || m.channelId === channelId);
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

const EMPTY_LAUNCH_SOURCE_MESSAGES: readonly TimelineItem[] = [];

export function useChannelAgentLaunches(
  channel: ChannelSnapshot | null,
  token: string | null,
  timeline: readonly TimelineItem[],
  visibleMessageIds?: readonly string[],
  viewerIdentity?: string | null,
  fetchEnabled = true,
) {
  const queryClient = useQueryClient();
  const channelId = channel?.id;
  const canInspectScope = fetchEnabled || hasBundledAgentLaunches(queryClient, viewerIdentity, channelId);
  const launchSourceMessages = useMemo(
    () => (!canInspectScope || !token || !viewerIdentity || !channelId ? EMPTY_LAUNCH_SOURCE_MESSAGES : invocationSourceMessages(timeline, visibleMessageIds)),
    [canInspectScope, channelId, timeline, token, viewerIdentity, visibleMessageIds],
  );
  const shownMessageIds = useMemo(() => launchSourceMessages.map((m) => m.messageId || m.id), [launchSourceMessages]);
  const shownRevisionKey = useMemo(() => launchSourceMessages.map(invocationRevisionOf), [launchSourceMessages]);
  const askedRef = useRef<{ channelId?: string; ids: string[]; revisions: InvocationRevision[] } | null>(null);
  const { ids: sourceMessageIds, revisions: sourceRevisionKey } = useMemo(() => {
    const asked = askedRef.current;
    if (asked && asked.channelId === channelId && shownMessageIds.length > 0) {
      const askedRevision = new Map(asked.ids.map((id, i) => [id, asked.revisions[i]]));
      if (shownMessageIds.every((id, i) => sameInvocationRevision(askedRevision.get(id), shownRevisionKey[i]))) return asked;
    }
    return (askedRef.current = { channelId, ids: shownMessageIds, revisions: shownRevisionKey });
  }, [channelId, shownMessageIds, shownRevisionKey]);

  const bundledLaunches = canInspectScope ? readBundledAgentLaunches(queryClient, viewerIdentity, channelId, sourceMessageIds) : undefined;
  return useQuery<AgentInvocationQueryPage>({
    queryKey: canInspectScope
      ? ["agent-launches", channelId, viewerIdentity, sourceMessageIds, sourceRevisionKey]
      : ["agent-launches-deferred", channelId, viewerIdentity],
    enabled: Boolean(fetchEnabled && token && viewerIdentity && channelId && shownMessageIds.length),
    staleTime: 30_000,
    retry: false,
    ...(bundledLaunches ? { initialData: bundledLaunches, initialDataUpdatedAt: Date.now() } : {}),
    placeholderData: (previous, previousQuery) => {
      if (!previous || !previousQuery || previousQuery.queryKey[1] !== channel?.id
        || previousQuery.queryKey[2] !== viewerIdentity || previousQuery.state.error instanceof InvocationAccessError) {
        return undefined;
      }
      const priorIds = previousQuery.queryKey[3] as readonly string[] | undefined;
      const priorRevisions = previousQuery.queryKey[4] as readonly InvocationRevision[] | undefined;
      if (!priorIds || !priorRevisions) return undefined;
      return selectInvocationPlaceholderData(
        previous,
        new Map(priorIds.map((id, i) => [id, priorRevisions[i]!])),
        new Map(sourceMessageIds.map((id, i) => [id, sourceRevisionKey[i]!])),
      );
    },
    queryFn: ({ signal }) =>
      readBundledAgentLaunches(queryClient, viewerIdentity, channel?.id, sourceMessageIds)
      ?? readChannelInvocations(channel!.id, token!, sourceMessageIds, signal),
  });
}
