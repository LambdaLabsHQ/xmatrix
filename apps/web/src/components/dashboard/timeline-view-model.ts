"use client";

import {
  tvmAssignStableTimelineRowKeys,
  tvmAttachmentCopyLabel,
  tvmCollectVisibleRowScopes,
  tvmCompactInvocationBodyKey,
  tvmComputeExposedHighWater,
  tvmEstimateTimelineRowHeight,
  tvmHasNonTailRowStructureChange,
  tvmHeldScopeReuse,
  tvmMessageAnchorId,
  tvmMessageCopyText,
  tvmReactionReactorsSummary,
  tvmResolveNextFirstItemIndex,
  tvmSelectInvocationPlaceholderIds,
  tvmSelectPrioritizedScopeIds,
  type MbtExposedSeqEntry,
  type MbtPlaceholderRevEntry,
  type MbtVisibleRowItem,
} from "#mbt/cache_history_models";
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

const invocationRevisions = new WeakMap<TimelineItem, InvocationRevision>();
const invocationRevisionBodies = new WeakMap<InvocationRevision, string>();
const invocationSummonsSignatures = new WeakMap<InvocationRevision, string>();

function sameInvocationRevision(
  a: InvocationRevision | undefined,
  b: InvocationRevision | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.key !== b.key || a.editedAt !== b.editedAt || a.recalledAt !== b.recalledAt) return false;
  return invocationRevisionBodies.get(a) === invocationRevisionBodies.get(b);
}

function operationalSummonsSignatureOf(revision: InvocationRevision): string {
  const hit = invocationSummonsSignatures.get(revision);
  if (hit !== undefined) return hit;
  const body = invocationRevisionBodies.get(revision) ?? "";
  if (!body || (!body.includes("@") && !body.includes("\uff20"))) {
    invocationSummonsSignatures.set(revision, "");
    return "";
  }
  const summons = writtenBlockCommands(body).filter((command) => command.kind === "summon");
  const signature = summons.length > 0
    ? JSON.stringify(summons.map(({ start, end }) => [start, body.slice(start, end)]))
    : "";
  invocationSummonsSignatures.set(revision, signature);
  return signature;
}

export function invocationRevisionOf(message: TimelineItem): InvocationRevision {
  const cached = invocationRevisions.get(message);
  if (cached) return cached;
  const body = message.body ?? "";
  const revision: InvocationRevision = {
    key: tvmCompactInvocationBodyKey(body),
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

/** Preserve confirmed launches during prose autosaves. */
export function selectInvocationPlaceholderData(
  previous: AgentInvocationQueryPage | undefined,
  prior: ReadonlyMap<string, InvocationRevision>,
  current: ReadonlyMap<string, InvocationRevision>,
): AgentInvocationQueryPage | undefined {
  if (!previous) return undefined;
  const entries: MbtPlaceholderRevEntry[] = [];
  for (const [id, after] of current) {
    const before = prior.get(id);
    const sameRev = sameInvocationRevision(before, after);
    const needsSummons = Boolean(before && !sameRev && !before.recalledAt && !after.recalledAt);
    entries.push({
      id,
      hasPrior: before !== undefined,
      sameRevision: sameRev,
      priorRecalled: Boolean(before?.recalledAt),
      currentRecalled: Boolean(after.recalledAt),
      priorSummons: needsSummons && before ? operationalSummonsSignatureOf(before) : "",
      currentSummons: needsSummons ? operationalSummonsSignatureOf(after) : "",
    });
  }
  const plan = tvmSelectInvocationPlaceholderIds(entries);
  const selected = new Set(plan.selectedIds);
  const sameSummons = new Set(plan.sameSummonsIds);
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

/** Retains the previous visible scope for `channelId` while it still covers every id in view. */
export function heldScope(
  previous: { channelId: string; ids: string[] } | null,
  channelId: string,
  ids: string[],
): { channelId: string; ids: string[] } {
  if (previous && tvmHeldScopeReuse(previous.channelId === channelId, previous.ids, ids)) {
    return previous;
  }
  return { channelId, ids };
}

export const MAX_VISIBLE_INVOCATION_SCOPE_IDS = 1_000;
export const INVOCATION_PREFETCH_PAGE_SIZE = 100;
export const PAGE_EDITS_PREFETCH_PAGE_SIZE = 40;

export function expandPageEditsScope(
  timeline: readonly Pick<TimelineItem, "senderKind" | "messageId" | "writing">[],
  visibleIds: readonly string[] | undefined,
  previousIds: readonly string[] | undefined,
  maxAgentIds = 100,
): string[] {
  const limit = Math.max(0, maxAgentIds);
  if (limit === 0 || timeline.length === 0) return [];
  const allAgentIds: string[] = [];
  for (const item of timeline) {
    if (item.messageId && !item.writing && (item.senderKind === "agent" || item.messageId.startsWith("norn:"))) {
      allAgentIds.push(item.messageId);
    }
  }
  return tvmSelectPrioritizedScopeIds(
    allAgentIds,
    visibleIds ?? [],
    previousIds ?? [],
    PAGE_EDITS_PREFETCH_PAGE_SIZE,
    limit,
  );
}

export function expandInvocationScope(
  timeline: readonly TimelineItem[],
  visibleIds: readonly string[] | undefined,
  previousIds: readonly string[] | undefined,
  maxInvocationIds = MAX_VISIBLE_INVOCATION_SCOPE_IDS,
): string[] {
  const limit = Math.max(0, maxInvocationIds);
  if (limit === 0 || timeline.length === 0) return [];
  const allSourceIds: string[] = [];
  for (const item of timeline) {
    const id = item.messageId || item.id;
    if (id && isInvocationSource(item)) allSourceIds.push(id);
  }
  return tvmSelectPrioritizedScopeIds(
    allSourceIds,
    visibleIds ?? [],
    previousIds ?? [],
    INVOCATION_PREFETCH_PAGE_SIZE,
    limit,
  );
}

export function collectVisibleRowScopes(
  renderedItems: ReadonlyArray<{ data?: TimelineItem }>,
  timelineById: ReadonlyMap<string, TimelineItem>,
  maxInvocationIds = MAX_VISIBLE_INVOCATION_SCOPE_IDS,
): { invocationIds: string[]; agentIds: string[] } {
  const flatItems: MbtVisibleRowItem[] = [];
  const pushItem = (item: TimelineItem, isSecondaryFold: boolean) => {
    const parentId = item.replyToMessageId ?? item.replyTo?.messageId ?? "";
    const parent = parentId ? timelineById.get(parentId) : undefined;
    flatItems.push({
      id: item.messageId || item.id,
      isInvocationSource: isInvocationSource(item),
      isEligibleAgent: item.senderKind === "agent" && Boolean(item.messageId) && !item.writing,
      agentMessageId: item.messageId ?? "",
      parentId: parent ? (parent.messageId || parent.id) : "",
      parentIsInvocationSource: parent ? isInvocationSource(parent) : false,
      isSecondaryFold,
    });
  };
  for (const { data } of renderedItems) {
    if (!data) continue;
    const foldItems = data.autoFold?.items;
    if (foldItems && foldItems.length > 0) {
      pushItem(foldItems[0]!, false);
      for (let i = 1; i < foldItems.length; i += 1) pushItem(foldItems[i]!, true);
    } else {
      pushItem(data, false);
    }
  }
  const res = tvmCollectVisibleRowScopes(flatItems, [...timelineById.keys()], maxInvocationIds);
  return { invocationIds: res.invocationIds, agentIds: res.agentIds };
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

/** Stable identity keys carried by one rendered row, including folded/absorbed member messages. */
export function timelineRowMemberKeys(row: TimelineRowIdentityLike): string[] {
  const cached = rowMemberKeysCache.get(row);
  if (cached) return cached;
  if (
    !row.folded?.length
    && !row.autoFold?.items.length
    && !row.connectorCalls?.length
    && !row.attachedWorkTraces?.length
    && !row.attachedConnectorTraces?.length
    && !row.connectorResults?.length
    && !row.ownedNornCards?.length
    && !row.ownedGitHubSlips?.length
    && !row.ownedConnectorGroups?.length
  ) {
    const simple = row.messageId && row.messageId !== row.id ? [row.id, row.messageId] : [row.id];
    rowMemberKeysCache.set(row, simple);
    return simple;
  }
  const keys = new Set<string>();
  const add = (value: string | undefined) => {
    if (value) keys.add(value);
  };
  add(row.id);
  add(row.messageId);
  const visitChild = (child: Pick<TimelineItem, "id" | "messageId" | "connectorResults">) => {
    add(child.id);
    add(child.messageId);
    for (const receipt of child.connectorResults ?? []) {
      add(receipt.id);
      add(receipt.messageId);
    }
  };
  for (const child of row.folded ?? []) visitChild(child);
  for (const child of row.autoFold?.items ?? []) visitChild(child);
  for (const call of row.connectorCalls ?? []) visitChild(call);
  for (const trace of row.attachedWorkTraces ?? []) visitChild(trace);
  for (const trace of row.attachedConnectorTraces ?? []) visitChild(trace);
  for (const receipt of row.connectorResults ?? []) {
    add(receipt.id);
    add(receipt.messageId);
  }
  for (const card of row.ownedNornCards ?? []) {
    add(card.id);
    add(card.messageId);
  }
  for (const slip of row.ownedGitHubSlips ?? []) {
    if (slip.kind === "workflow_run") visitChild(slip.item);
    else for (const item of slip.items) visitChild(item);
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
    itemMemberKeys?: readonly (readonly string[])[];
  },
  channelId: string | undefined,
  rows: readonly TimelineRowIdentityLike[],
  currentFirstItemIndex: number,
  defaultIndex = 1_000_000,
): { prependedCount: number; nextFirstItemIndex: number } {
  const res = tvmResolveNextFirstItemIndex(
    previous.channelId === channelId,
    previous.itemIds,
    previous.itemMemberKeys ? previous.itemMemberKeys.map((keys) => [...keys]) : previous.itemIds.map((id) => [id]),
    rows.map((r) => r.id),
    rows.map(timelineRowMemberKeys),
    currentFirstItemIndex,
    defaultIndex,
  );
  return { prependedCount: res.prependedCount, nextFirstItemIndex: res.nextFirstItemIndex };
}

export function hasNonTailRowStructureChange(
  previous: { channelId?: string; itemIds: readonly string[] },
  channelId: string | undefined,
  rows: readonly Pick<TimelineItem, "id">[],
): boolean {
  return tvmHasNonTailRowStructureChange(
    previous.channelId === channelId,
    previous.itemIds,
    rows.map((r) => r.id),
  );
}

export function assignStableTimelineRowKeys(
  rows: readonly Pick<TimelineItem, "id" | "connectorCalls">[],
  previousByMemberId: ReadonlyMap<string, string>,
): { rowKeyById: Map<string, string>; nextByMemberId: Map<string, string> } {
  const prevIds: string[] = [];
  const prevKeys: string[] = [];
  for (const [k, v] of previousByMemberId) {
    prevIds.push(k);
    prevKeys.push(v);
  }
  const res = tvmAssignStableTimelineRowKeys(
    rows.map((row) => {
      const calls = row.connectorCalls;
      const hasCalls = Boolean(calls && calls.length > 0);
      return {
        id: row.id,
        hasConnectorCalls: hasCalls,
        firstCallId: hasCalls ? calls![0]!.id : "",
        lastCallId: hasCalls ? calls![calls!.length - 1]!.id : "",
      };
    }),
    prevIds,
    prevKeys,
  );
  const rowKeyById = new Map<string, string>();
  for (const p of res.rowKeys) rowKeyById.set(p.key, p.value);
  const nextByMemberId = new Map<string, string>();
  for (const p of res.nextByMember) nextByMemberId.set(p.key, p.value);
  return { rowKeyById, nextByMemberId };
}

export function estimateTimelineRowHeight(item: TimelineItem): number {
  const activity = channelActivityOf(item.metadata);
  const slipVisible = item.githubSlip?.length ? prSlipTailVisibleRowCount(item.githubSlip.length) : 0;
  return tvmEstimateTimelineRowHeight(
    Boolean(item.recalledAt),
    activity?.kind === "work",
    Boolean(item.autoFold || item.connectorCalls?.length),
    slipVisible,
    item.body ?? "",
    item.attachments?.length ?? 0,
  );
}

/** Pure high-water exposure fold across rendered timeline items. */
export function computeExposedHighWater(
  items: ReadonlyArray<{ data?: Pick<TimelineItem, "channelId" | "sequence" | "connectorResults" | "attachedWorkTraces" | "attachedConnectorTraces"> }>,
  fallbackChannelId: string | undefined,
): Map<string, number> {
  const entries: MbtExposedSeqEntry[] = [];
  for (const { data } of items) {
    if (!data) continue;
    const nestedConnectors = (data.attachedConnectorTraces ?? []).flatMap((call) => [call, ...(call.connectorResults ?? [])]);
    for (const msg of [data, ...(data.connectorResults ?? []), ...(data.attachedWorkTraces ?? []), ...nestedConnectors]) {
      if (typeof msg.sequence === "number") {
        entries.push({ channelId: msg.channelId ?? "", sequence: msg.sequence });
      }
    }
  }
  const res = tvmComputeExposedHighWater(entries, fallbackChannelId ?? "");
  const highWater = new Map<string, number>();
  for (const entry of res) highWater.set(entry.channelId, entry.sequence);
  return highWater;
}

export function timelineBelongsToChannel(timeline: readonly TimelineItem[], channelId: string): boolean {
  return timeline.every((message) => message.channelId === undefined || message.channelId === channelId);
}

export function messageAnchorId(message: TimelineItem): string | undefined {
  return tvmMessageAnchorId(message.messageId ?? "");
}

export function messageCopyText(message: TimelineItem): string {
  const body = normalizeMessageBodyForDisplay(message.body, message.senderKind);
  return tvmMessageCopyText(body, Boolean(message.isEvent), message.author);
}

export function reactionReactorsSummary(reaction: ChannelReaction, currentUserIdentityId: string): string {
  return tvmReactionReactorsSummary(
    reaction.reactors.map((r) => r.identityId),
    reaction.reactors.map((r) => r.label),
    currentUserIdentityId,
  );
}

export function attachmentCopyLabel(name: string, failed: boolean, copied: boolean): string {
  return tvmAttachmentCopyLabel(name, failed, copied);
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
    () => (!canInspectScope || !token || !viewerIdentity || !channelId
      ? EMPTY_LAUNCH_SOURCE_MESSAGES
      : invocationSourceMessages(timeline, visibleMessageIds)),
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

  const bundledLaunches = canInspectScope
    ? readBundledAgentLaunches(queryClient, viewerIdentity, channelId, sourceMessageIds)
    : undefined;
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
    queryFn: ({ signal }) => {
      const freshBundled = readBundledAgentLaunches(queryClient, viewerIdentity, channel?.id, sourceMessageIds);
      if (freshBundled) return freshBundled;
      return readChannelInvocations(channel!.id, token!, sourceMessageIds, signal);
    },
  });
}
