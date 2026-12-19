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
  const hash53 = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return `\0${body.length.toString(36)}:${hash53.toString(36)}`;
}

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
  // Use the same operational ranges as the editor. Include positions, order and
  // exact spelling so moving, duplicating or editing a summon invalidates it.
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

/** Preserve confirmed launches during prose autosaves. All version-specific
 * evidence and actions require an unchanged message while the query loads. */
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
    if (sameInvocationRevision(before, after)) {
      selected.add(id);
    } else if (!before.recalledAt && !after.recalledAt) {
      const afterSummons = operationalSummonsSignatureOf(after);
      if (afterSummons && operationalSummonsSignatureOf(before) === afterSummons) {
        sameSummons.add(id);
      }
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
/** Trailing Agent messages included synchronously on Frame 0 so bundled `PageEditCard`s paint with zero `itemsRendered` delay. */
export const PAGE_EDITS_PREFETCH_PAGE_SIZE = 40;

/**
 * Expands the channel's page-edits query scope symmetrically to `expandInvocationScope`:
 * covers currently visible Agent rows, trailing loaded Agent rows (so Frame 0 and newly
 * prepended bundled regions hit React Query cache synchronously with zero 150ms debounce),
 * and previously queried rows still in the timeline (monotonic retention).
 */
function selectPrioritizedScopeIds(
  allIds: readonly string[],
  validSet: ReadonlySet<string>,
  visibleIds: readonly string[] | undefined,
  previousIds: readonly string[] | undefined,
  prefetchPageSize: number,
  limit: number,
): string[] {
  if (allIds.length === 0 || limit <= 0) return [];
  const seen = new Set<string>();
  const add = (id: string) => {
    if (seen.size >= limit || seen.has(id) || !validSet.has(id)) return;
    seen.add(id);
  };
  for (const id of visibleIds ?? []) add(id);
  const prefetchStart = Math.max(0, allIds.length - prefetchPageSize);
  for (let i = allIds.length - 1; i >= prefetchStart; i -= 1) {
    add(allIds[i]!);
  }
  for (const id of previousIds ?? []) add(id);
  return allIds.filter((id) => seen.has(id));
}

export function expandPageEditsScope(
  timeline: readonly Pick<TimelineItem, "senderKind" | "messageId" | "writing">[],
  visibleIds: readonly string[] | undefined,
  previousIds: readonly string[] | undefined,
  maxAgentIds = 100,
): string[] {
  const limit = Math.max(0, maxAgentIds);
  if (limit === 0 || timeline.length === 0) return [];
  const validAgentIds = new Set<string>();
  const allAgentIds: string[] = [];
  for (const item of timeline) {
    if (item.senderKind !== "agent" || !item.messageId || item.writing) continue;
    if (validAgentIds.has(item.messageId)) continue;
    validAgentIds.add(item.messageId);
    allAgentIds.push(item.messageId);
  }
  return selectPrioritizedScopeIds(allAgentIds, validAgentIds, visibleIds, previousIds, PAGE_EDITS_PREFETCH_PAGE_SIZE, limit);
}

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
  const validSourceIds = new Set<string>();
  const allSourceIds: string[] = [];
  for (const item of timeline) {
    const id = item.messageId || item.id;
    if (!id || validSourceIds.has(id) || !isInvocationSource(item)) continue;
    validSourceIds.add(id);
    allSourceIds.push(id);
  }
  return selectPrioritizedScopeIds(allSourceIds, validSourceIds, visibleIds, previousIds, INVOCATION_PREFETCH_PAGE_SIZE, limit);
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
    if (slip.kind === "workflow_run") {
      visitChild(slip.item);
    } else {
      for (const item of slip.items) visitChild(item);
    }
  }
  for (const group of row.ownedConnectorGroups ?? []) {
    visitChild(group);
    for (const call of group.connectorCalls ?? []) visitChild(call);
  }
  const resolved = Array.from(keys);
  rowMemberKeysCache.set(row, resolved);
  return resolved;
}

/**
 * Pure prepend-anchoring invariant for Virtuoso's inverse timeline:
 * - Switching channels resets `firstItemIndex` to `defaultIndex` with `prependedCount = 0`.
 * - Prepending `k` rows ahead of the previous window shifts `firstItemIndex` down by `k`,
 *   including when boundary rows merge into a GitHub slip / connector-calls stretch,
 *   absorb a connector receipt, collapse into a multi-event PR auto-fold, or interleave
 *   document-placed blocks (`position`).
 * - Pure appends, shrinks, or mid-list replacements without a prepend leave `firstItemIndex` unchanged.
 */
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
  if (previous.channelId !== channelId) {
    return { prependedCount: 0, nextFirstItemIndex: defaultIndex };
  }
  if (previous.itemIds.length === 0 || rows.length === 0) {
    return { prependedCount: 0, nextFirstItemIndex: currentFirstItemIndex };
  }
  const firstPrevId = previous.itemIds[0];
  const exactOffset = firstPrevId !== undefined ? rows.findIndex((row) => row.id === firstPrevId) : -1;
  if (exactOffset > 0 && previous.itemIds.every((id, index) => rows[exactOffset + index]?.id === id)) {
    const prependedCount = Math.min(exactOffset, currentFirstItemIndex);
    return {
      prependedCount,
      nextFirstItemIndex: currentFirstItemIndex - prependedCount,
    };
  }

  // Fallback for real prepends where boundary folding/absorption, PR auto-fold,
  // document placement interleaving, or a simultaneously hidden work row changed
  // some top-level row ids. Match each previous row by its stable identity keys.
  const nextIndexByKey = new Map<string, number>();
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    for (const key of timelineRowMemberKeys(rows[rowIndex]!)) {
      if (!nextIndexByKey.has(key)) nextIndexByKey.set(key, rowIndex);
    }
  }
  const matched: Array<{ prevIndex: number; nextIndex: number; shift: number }> = [];
  for (let prevIndex = 0; prevIndex < previous.itemIds.length; prevIndex += 1) {
    const keys = previous.itemMemberKeys?.[prevIndex] ?? [previous.itemIds[prevIndex]!];
    let foundIndex = -1;
    for (const key of keys) {
      const candidate = nextIndexByKey.get(key);
      if (candidate !== undefined) {
        foundIndex = candidate;
        break;
      }
    }
    if (foundIndex >= 0) {
      matched.push({ prevIndex, nextIndex: foundIndex, shift: foundIndex - prevIndex });
    }
  }

  const allSurvived = matched.length === previous.itemIds.length;
  const majoritySurvived = matched.length >= 2 && matched.length * 2 >= previous.itemIds.length;
  if (!allSurvived && !majoritySurvived) {
    return { prependedCount: 0, nextFirstItemIndex: currentFirstItemIndex };
  }

  // `firstItemIndex` is Virtuoso's virtual index for `rows[0]`. Whenever `rows[0]`
  // is still `previous[0]` (e.g. mid-document gap fill after a distant edit seek
  // `[1..5, 37..61] -> [1..61]` or inline mid-list insertion), zero rows were
  // prepended above `rows[0]` and `firstItemIndex` must remain invariant.
  if (matched[0]?.prevIndex === 0 && matched[0]?.nextIndex === 0) {
    return { prependedCount: 0, nextFirstItemIndex: currentFirstItemIndex };
  }

  // Pick the dominant positive index shift (breaking ties by earliest surviving row
  // so the reader's top-of-window anchor drives Virtuoso's prepend offset).
  const shiftStats = new Map<number, { count: number; earliestPrevIndex: number }>();
  for (const entry of matched) {
    if (entry.shift <= 0) continue;
    const existing = shiftStats.get(entry.shift);
    if (existing) {
      existing.count += 1;
    } else {
      shiftStats.set(entry.shift, { count: 1, earliestPrevIndex: entry.prevIndex });
    }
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
  if (bestShift <= 0 || (!allSurvived && bestCount < 2)) {
    return { prependedCount: 0, nextFirstItemIndex: currentFirstItemIndex };
  }

  const prependedCount = Math.min(bestShift, currentFirstItemIndex);
  return {
    prependedCount,
    nextFirstItemIndex: currentFirstItemIndex - prependedCount,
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
 * Assigns a strictly unique, stable render/Virtuoso key to every timeline row
 * across both live tail appends and older-history prepends that merge into an
 * existing connector-call fold group. Each prior fold key may be inherited by
 * at most one row in the current render pass so editing a middle call into
 * prose (splitting one fold group into two) never produces duplicate keys.
 */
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
    if (!calls || calls.length === 0) continue;
    const firstId = calls[0]!.id;
    const lastId = calls[calls.length - 1]!.id;
    const candidate = previousByMemberId.get(firstId) ?? previousByMemberId.get(lastId);
    let key: string;
    if (candidate && !claimed.has(candidate)) {
      key = candidate;
    } else if (!claimed.has(row.id)) {
      key = row.id;
    } else {
      key = `${row.id}:${lastId}`;
      let suffix = 1;
      while (claimed.has(key)) {
        key = `${row.id}:${lastId}:${suffix}`;
        suffix += 1;
      }
    }
    claimed.add(key);
    rowKeyById.set(row.id, key);
    nextByMemberId.set(firstId, key);
    nextByMemberId.set(lastId, key);
  }

  return { rowKeyById, nextByMemberId };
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
  if (item.githubSlip?.length) {
    const visibleCount = prSlipTailVisibleRowCount(item.githubSlip.length);
    return 96 + Math.min(Math.max(visibleCount - 1, 0), 4) * 32;
  }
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
  items: ReadonlyArray<{ data?: Pick<TimelineItem, "channelId" | "sequence" | "connectorResults" | "attachedWorkTraces" | "attachedConnectorTraces"> }>,
  fallbackChannelId: string | undefined,
): Map<string, number> {
  const highWater = new Map<string, number>();
  // A connector result or attached proof-term trace drawn on its host is seen with that host.
  for (const message of items.flatMap(({ data }) => {
    if (!data) return [];
    const nestedConnectors = (data.attachedConnectorTraces ?? []).flatMap((call) => [call, ...(call.connectorResults ?? [])]);
    return [data, ...(data.connectorResults ?? []), ...(data.attachedWorkTraces ?? []), ...nestedConnectors];
  })) {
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
  const shownRevisionKey = useMemo(
    () => launchSourceMessages.map(invocationRevisionOf),
    [launchSourceMessages],
  );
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
