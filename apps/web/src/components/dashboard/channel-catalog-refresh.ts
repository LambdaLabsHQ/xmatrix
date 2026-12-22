import {
  ccrCoalesceCatalogChanges,
  ccrInConversationList,
  ccrIsConversationList,
  ccrIsSearchCatalogQuery,
  ccrNextCatalogLeases,
  ccrPlanCommitResolve,
  ccrPlanMessageQueryMoves,
  ccrPlanObserveRevision,
  ccrPlanResolveChunks,
  ccrQueryCatalogRevision,
  type MbtCatalogChangeDetail,
} from "#mbt/cache_history_models";
import type { InfiniteData, QueryClient, QueryKey } from "@tanstack/react-query";
import type {
  ChannelSnapshotCatalogPage, ChannelSnapshotCatalogPageRow, ChannelSnapshotCatalogResolveResult, ChannelSnapshot,
} from "@xmatrix/protocol";
import { sameValue } from "../../lib/same-value";

/** Flatten an infinite catalog query's pages into one row per channel, last write winning. */
export function rowsFromData(
  data: InfiniteData<ChannelSnapshotCatalogPage, unknown> | undefined,
): ChannelSnapshotCatalogPageRow[] {
  const rows = new Map<string, ChannelSnapshotCatalogPageRow>();
  for (const page of data?.pages ?? []) {
    for (const row of page.rows) rows.set(row.channel.id, row);
  }
  return [...rows.values()];
}

const NO_ROWS: ChannelSnapshotCatalogPageRow[] = [];

export function shareCatalogRows<Data extends InfiniteData<ChannelSnapshotCatalogPage, unknown>>(
  held: Data | undefined,
  next: Data,
): Data {
  if (!held || held === next) return next;
  const heldRows = new Map<string, ChannelSnapshotCatalogPageRow>();
  for (const page of held.pages) for (const row of page.rows) heldRows.set(row.channel.id, row);
  const pages = next.pages.map((page) => {
    const rows = page.rows.map((row) => {
      const prior = heldRows.get(row.channel.id);
      return prior && sameValue(prior, row) ? prior : row;
    });
    return rows.every((row, index) => row === page.rows[index]) ? page : { ...page, rows };
  });
  const samePage = (before: ChannelSnapshotCatalogPage | undefined, after: ChannelSnapshotCatalogPage) => before !== undefined && (
    before === after || (before.rows.length === after.rows.length &&
      after.rows.every((row, index) => row === before.rows[index]) &&
      sameValue({ ...before, rows: NO_ROWS }, { ...after, rows: NO_ROWS })));
  if (held.pages.length === pages.length && pages.every((page, index) => samePage(held.pages[index], page)) &&
      sameValue(held.pageParams, next.pageParams)) {
    return held;
  }
  return pages.every((page, index) => page === next.pages[index]) ? next : { ...next, pages };
}

/** One authorization to read a Space. Its number tells its reads from those of any other. */
export interface CatalogLease { readonly id: number }
let leaseSerial = 0;

/** The authorization each loaded Space's reads stand on: one lease a Space, for one account on one Hub. */
export interface CatalogLeases {
  key: string;
  session: string;
  bySpace: Map<string, CatalogLease>;
}

export const NO_CATALOG_LEASES: CatalogLeases = { key: "", session: "", bySpace: new Map() };

export function nextCatalogLeases(held: CatalogLeases, session: string, spaceIds: readonly string[]): CatalogLeases {
  const heldIds: string[] = [];
  const heldLeaseIds: number[] = [];
  for (const [sid, lease] of held.bySpace) {
    heldIds.push(sid);
    heldLeaseIds.push(lease.id);
  }
  const plan = ccrNextCatalogLeases(held.key, held.session, heldIds, heldLeaseIds, session, spaceIds, leaseSerial);
  if (plan.unchanged) return held;
  leaseSerial = plan.nextSerial;
  const bySpace = new Map<string, CatalogLease>();
  for (const entry of plan.entries) {
    const existing = entry.reused ? held.bySpace.get(entry.spaceId) : undefined;
    bySpace.set(entry.spaceId, existing ?? { id: entry.leaseId });
  }
  return { key: plan.key, session, bySpace };
}

export function leasedResolveQuery(input: {
  queryKey: QueryKey;
  lease: CatalogLease | undefined;
  channelIds?: readonly string[];
  fresh?: boolean;
  read: (signal: AbortSignal) => Promise<ChannelSnapshotCatalogResolveResult>;
  asked: () => (channel: ChannelSnapshot) => void;
}) {
  const sharedKey = [...input.queryKey, input.lease?.id ?? 0] as QueryKey;
  const askAndCommit = async (signal: AbortSignal, client: QueryClient, fresh: boolean) => {
    const generation = (resolveReadSerial += 1);
    const mark = input.asked();
    const result = await input.read(signal);
    result.channels.forEach(mark);
    const committed = committedResolves(client);
    const hash = JSON.stringify(sharedKey);
    const held = committed.get(hash);
    const plan = ccrPlanCommitResolve(held !== undefined, held?.generation ?? 0, generation, fresh, committed.size, 512);
    if (held && held.generation > generation) return plan.useHeld ? held.result : result;
    committed.delete(hash);
    if (plan.evictOldest && committed.size >= 512) committed.delete(committed.keys().next().value!);
    committed.set(hash, { generation, result });
    if (fresh) client.setQueryData(sharedKey, result);
    return result;
  };
  if (input.fresh) {
    return {
      queryKey: [...sharedKey, "fresh", (freshResolveSerial += 1)] as QueryKey,
      queryFn: ({ signal, client }: { signal: AbortSignal; client: QueryClient }) => askAndCommit(signal, client, true),
      staleTime: 0,
      gcTime: 0,
      structuralSharing: false as const,
    };
  }
  const answersAll = (result: ChannelSnapshotCatalogResolveResult | undefined) =>
    Boolean(result) && (input.channelIds ?? []).every((id) => result!.channels.some((channel) => channel.id === id));
  return {
    queryKey: sharedKey,
    queryFn: ({ signal, client }: { signal: AbortSignal; client: QueryClient }) => askAndCommit(signal, client, false),
    staleTime: (query: { state: { data?: ChannelSnapshotCatalogResolveResult } }) =>
      answersAll(query.state.data) ? 30_000 : 0,
    structuralSharing: false as const,
  };
}

let resolveReadSerial = 0;
let freshResolveSerial = 0;
const committedResolveAnswers = new WeakMap<QueryClient, Map<string, { generation: number; result: ChannelSnapshotCatalogResolveResult }>>();

function committedResolves(client: QueryClient) {
  let committed = committedResolveAnswers.get(client);
  if (!committed) committedResolveAnswers.set(client, committed = new Map());
  return committed;
}

export interface ChannelCatalogChangeDetail {
  kind?: string;
  channelId?: string;
  spaceId?: string;
  revision?: number;
  /** Message `sentAt`, used to reorder a row the sidebar already holds. */
  at?: string;
}

const revisionWatermarks = new WeakMap<QueryClient, Map<string, number>>();
const staleRefetchWatermarks = new WeakMap<QueryClient, Map<string, number>>();

function watermarkMap(client: QueryClient): Map<string, number> {
  let watermarks = revisionWatermarks.get(client);
  if (!watermarks) {
    watermarks = new Map();
    revisionWatermarks.set(client, watermarks);
  }
  return watermarks;
}

function isSearchCatalogQuery(queryKey: QueryKey): boolean {
  return ccrIsSearchCatalogQuery(String(queryKey[5] ?? ""), String(queryKey[6] ?? ""));
}

function queryCatalogRevision(data: unknown): number {
  const pages = (data as InfiniteData<ChannelSnapshotCatalogPage, unknown> | undefined)?.pages;
  if (!Array.isArray(pages) || pages.length === 0) return 0;
  return ccrQueryCatalogRevision(pages.map((page) => (typeof page.catalogRevision === "number" ? page.catalogRevision : Number.NaN)));
}

export function observeSpaceCatalogRevision(input: {
  client: QueryClient;
  spaceId: string;
  prefix: QueryKey;
  countsKey: QueryKey;
  revision: number;
  sourceQueryKey?: QueryKey;
  sourceQueryHash?: string;
}): boolean {
  const watermarks = watermarkMap(input.client);
  const current = watermarks.get(input.spaceId) ?? 0;
  const hasSource = Boolean(input.sourceQueryKey && input.sourceQueryHash);
  const stale = hasSource ? staleRefetchWatermarks.get(input.client) : undefined;
  const plan = ccrPlanObserveRevision(
    input.revision,
    current,
    hasSource,
    hasSource ? (stale?.get(input.sourceQueryHash!) ?? 0) : 0,
    hasSource ? isSearchCatalogQuery(input.sourceQueryKey!) : false,
  );
  if (plan.action === "noop") return false;
  if (plan.action === "remove_source" || plan.action === "invalidate_source") {
    let staleMap = stale;
    if (!staleMap) {
      staleMap = new Map();
      staleRefetchWatermarks.set(input.client, staleMap);
    }
    if (plan.updateStaleRefetch) staleMap.set(input.sourceQueryHash!, plan.nextWatermark);
    if (plan.action === "remove_source") {
      input.client.removeQueries({ queryKey: input.sourceQueryKey!, exact: true });
    } else {
      void input.client.invalidateQueries({ queryKey: input.sourceQueryKey!, exact: true, refetchType: "all" });
    }
    return false;
  }
  watermarks.set(input.spaceId, plan.nextWatermark);
  input.client.removeQueries({
    queryKey: input.prefix,
    predicate: (query) => (query.queryKey[5] === "child-prefetch" || isSearchCatalogQuery(query.queryKey))
      && queryCatalogRevision(query.state.data) < input.revision,
  });
  void input.client.invalidateQueries({
    queryKey: input.prefix,
    predicate: (query) => query.queryKey[5] === "catalog"
      && query.queryKey[6] !== "search"
      && query.queryKey.length === 10
      && queryCatalogRevision(query.state.data) < input.revision,
    refetchType: "all",
  });
  void input.client.invalidateQueries({ queryKey: input.countsKey, exact: true });
  return true;
}

interface RefreshSpaceCatalogBaseInput {
  client: QueryClient;
  spaceId: string;
  prefix: QueryKey;
  countsKey: QueryKey;
  hasChannel: (channelId: string) => boolean;
  channel?: (channelId: string) => ChannelSnapshot | undefined;
  viewerId?: string;
  resolveChannel: (spaceId: string, channelId: string, fresh?: boolean) => void;
  resolveMessageChannels?: (spaceId: string, details: ChannelCatalogChangeDetail[]) => void;
}

export function refreshSpaceCatalogForEvent(
  input: RefreshSpaceCatalogBaseInput & { detail?: ChannelCatalogChangeDetail },
): void {
  const { client, spaceId, prefix, countsKey, detail } = input;
  client.removeQueries({ queryKey: prefix, predicate: (query) => query.queryKey[5] === "child-prefetch" });

  if (detail?.kind === "revision" && detail.revision !== undefined) {
    observeSpaceCatalogRevision({ client, spaceId, prefix, countsKey, revision: detail.revision });
    return;
  }

  if (detail?.kind === "message" && detail.channelId) {
    refreshSpaceCatalogForMessages({ ...input, details: [detail] });
    return;
  }

  if (detail?.kind === "presence" && detail.channelId) {
    const channelId = detail.channelId;
    const affected = client.getQueryCache().findAll({ queryKey: prefix }).filter((query) => {
      if (query.queryKey[5] !== "catalog") return false;
      if (query.queryKey[6] === "flat") return true;
      const data = query.state.data as InfiniteData<ChannelSnapshotCatalogPage, string | null> | undefined;
      return rowsFromData(data).some((row) => row.channel.id === channelId);
    });
    for (const query of affected) {
      if (isSearchCatalogQuery(query.queryKey)) {
        client.removeQueries({ queryKey: query.queryKey, exact: true });
      } else {
        void client.invalidateQueries({ queryKey: query.queryKey, exact: true, refetchType: "all" });
      }
    }
    void client.invalidateQueries({ queryKey: countsKey, exact: true });
    input.resolveChannel(spaceId, channelId, true);
    return;
  }

  client.removeQueries({ queryKey: prefix, predicate: (query) => isSearchCatalogQuery(query.queryKey) });
  void client.invalidateQueries({
    queryKey: prefix,
    predicate: (query) => query.queryKey[5] === "catalog" && query.queryKey[6] !== "search" && query.queryKey.length === 10,
    refetchType: "all",
  });
  void client.invalidateQueries({
    queryKey: prefix,
    predicate: (query) => query.queryKey[5] !== "catalog" || query.queryKey.length !== 10,
  });
}

export const CATALOG_REFRESH_WINDOW_MS = 500;

export function announceCatalogChange(detail: ChannelCatalogChangeDetail): void {
  window.dispatchEvent(new CustomEvent("xmatrix:channel-catalog-change", { detail }));
}

export function coalesceCatalogChanges(
  details: readonly ChannelCatalogChangeDetail[],
): ChannelCatalogChangeDetail[] {
  const mbtInput: MbtCatalogChangeDetail[] = details.map((d) => ({
    kind: d.kind ?? "",
    channelId: d.channelId ?? "",
    spaceId: d.spaceId ?? "",
    hasRevision: d.revision !== undefined,
    revision: d.revision ?? 0,
    at: d.at ?? "",
  }));
  return ccrCoalesceCatalogChanges(mbtInput).map((d) => ({
    ...(d.kind ? { kind: d.kind } : {}),
    ...(d.channelId ? { channelId: d.channelId } : {}),
    ...(d.spaceId ? { spaceId: d.spaceId } : {}),
    ...(d.hasRevision ? { revision: d.revision } : {}),
    ...(d.at ? { at: d.at } : {}),
  }));
}

type CatalogData = InfiniteData<ChannelSnapshotCatalogPage, unknown>;

function withRowsFirst(data: CatalogData, moved: ReadonlyMap<string, ChannelSnapshotCatalogPageRow>): CatalogData {
  const front = [...moved.values()].reverse();
  const pages = data.pages.map((page, index) => {
    const rows = page.rows.filter((row) => !moved.has(row.channel.id));
    if (index === 0) return { ...page, rows: [...front, ...rows] };
    return rows.length === page.rows.length ? page : { ...page, rows };
  });
  return { ...data, pages };
}

function isConversationList(queryKey: QueryKey): boolean {
  return ccrIsConversationList(
    String(queryKey[6] ?? ""),
    String(queryKey[7] ?? ""),
    (queryKey[8] ?? null) === null,
    String(queryKey[9] ?? ""),
  );
}

function inConversationList(channel: ChannelSnapshot, spaceId: string, viewerId: string | undefined): boolean {
  const intakeOf = channel.metadata?.intakeOf;
  return ccrInConversationList(
    channel.spaceId,
    spaceId,
    intakeOf !== undefined && intakeOf !== null,
    typeof intakeOf === "string",
    typeof intakeOf === "string" ? intakeOf : "",
    viewerId !== undefined,
    viewerId ?? "",
  );
}

export function refreshSpaceCatalogForMessages(
  input: RefreshSpaceCatalogBaseInput & { details: readonly ChannelCatalogChangeDetail[] },
): void {
  const { client, spaceId, prefix, countsKey } = input;
  const messages = input.details.filter(
    (detail): detail is ChannelCatalogChangeDetail & { channelId: string } =>
      detail.kind === "message" && Boolean(detail.channelId),
  );
  if (messages.length === 0) return;
  const unknown = messages.filter((detail) => !input.hasChannel(detail.channelId));
  const awaitedIds = input.resolveMessageChannels ? unknown.map((detail) => detail.channelId) : [];
  client.removeQueries({ queryKey: prefix, predicate: (query) => query.queryKey[5] === "child-prefetch" });
  const catalogQueries = client.getQueryCache().findAll({ queryKey: prefix })
    .filter((query) => query.queryKey[5] === "catalog");
  const wanted = new Set(messages.map((detail) => detail.channelId));
  const fallbackChannels: ChannelSnapshot[] = [];
  const fallbackIds: string[] = [];
  const fallbackInList: boolean[] = [];
  const fallbackActivityAt: string[] = [];
  for (const cid of wanted) {
    if (!input.hasChannel(cid)) continue;
    const ch = input.channel?.(cid);
    if (!ch) continue;
    fallbackChannels.push(ch);
    fallbackIds.push(cid);
    fallbackInList.push(inConversationList(ch, spaceId, input.viewerId));
    fallbackActivityAt.push(ch.lastMessage?.sentAt ?? ch.updatedAt ?? "");
  }

  let refetch = false;
  for (const query of catalogQueries) {
    const held = query.state.data as CatalogData | undefined;
    const flat = query.queryKey[6] === "flat";
    const conversations = isConversationList(query.queryKey);
    const listed = new Map<string, ChannelSnapshotCatalogPageRow>();
    for (const page of held?.pages ?? []) {
      for (const row of page.rows) {
        if (wanted.has(row.channel.id)) listed.set(row.channel.id, row);
      }
    }
    const listedIds: string[] = [];
    const listedActivity: string[] = [];
    for (const [cid, row] of listed) {
      listedIds.push(cid);
      listedActivity.push(row.ownActivityAt ?? "");
    }
    const plan = ccrPlanMessageQueryMoves(
      messages.map((m) => ({ channelId: m.channelId, at: m.at ?? "" })),
      listedIds,
      listedActivity,
      held?.pages[0]?.rows[0]?.channel.id ?? "",
      flat,
      conversations,
      Boolean(held?.pages.length),
      awaitedIds,
      fallbackIds,
      fallbackInList,
      fallbackActivityAt,
    );
    if (held && plan.moves.length > 0) {
      const moved = new Map<string, ChannelSnapshotCatalogPageRow>();
      for (const m of plan.moves) {
        if (m.fromFallback) {
          moved.set(m.channelId, {
            channel: fallbackChannels[m.fallbackIndex]!,
            ownActivityAt: m.nextOwnActivityAt,
          });
        } else {
          const found = listed.get(m.channelId)!;
          moved.set(
            m.channelId,
            m.updatedActivity ? { ...found, ownActivityAt: m.nextOwnActivityAt } : found,
          );
        }
      }
      client.setQueryData(query.queryKey, withRowsFirst(held, moved));
    }
    if (plan.lacking) {
      void client.invalidateQueries({ queryKey: query.queryKey, exact: true, refetchType: "all" });
      refetch = true;
    }
  }
  if (refetch) void client.invalidateQueries({ queryKey: countsKey, exact: true });
  if (unknown.length === 0) return;
  if (input.resolveMessageChannels) input.resolveMessageChannels(spaceId, unknown);
  else for (const detail of unknown) input.resolveChannel(spaceId, detail.channelId!);
}

export async function readChannelsIntoStore(input: {
  authorized: () => boolean;
  read: () => Promise<ChannelSnapshotCatalogResolveResult>;
  commit: (channels: ChannelSnapshot[]) => void;
}): Promise<ChannelSnapshotCatalogResolveResult> {
  const result = await input.read();
  if (!input.authorized()) return { protocolVersion: 1, channels: [], pathsByChannelId: {} };
  input.commit(result.channels);
  return result;
}

export function resolveWindowChannels(input: Omit<Parameters<typeof refreshSpaceCatalogForMessages>[0], "details" | "resolveMessageChannels"> & {
  unknown: readonly ChannelCatalogChangeDetail[];
  limit: number;
  authorized: () => boolean;
  resolve: (channelIds: string[]) => Promise<readonly ChannelSnapshot[]>;
}): Promise<void> {
  const { unknown, limit, authorized, resolve, ...lists } = input;
  const chunks = ccrPlanResolveChunks(unknown.map((d) => d.channelId ?? ""), limit);
  return Promise.all(chunks.map((chunk) => resolve(chunk))).then((results) => {
    if (!authorized()) return;
    const resolved = new Map(results.flat().map((channel) => [channel.id, channel]));
    refreshSpaceCatalogForMessages({
      ...lists,
      details: unknown.filter((detail) => resolved.has(detail.channelId!)),
      hasChannel: () => true,
      channel: (channelId) => lists.channel?.(channelId) ?? resolved.get(channelId),
    });
  }, () => {
    if (!authorized()) return;
    refreshSpaceCatalogForMessages({ ...lists, details: [...unknown], hasChannel: () => true, channel: () => undefined });
  });
}

export function createCatalogRefreshThrottle(
  apply: (spaceId: string, details: ChannelCatalogChangeDetail[]) => void,
  windowMs = CATALOG_REFRESH_WINDOW_MS,
) {
  const windows = new Map<string, { pending: ChannelCatalogChangeDetail[]; timer: ReturnType<typeof setTimeout> }>();
  const close = (spaceId: string) => {
    const open = windows.get(spaceId);
    windows.delete(spaceId);
    if (open?.pending.length) {
      apply(spaceId, coalesceCatalogChanges(open.pending));
      windows.set(spaceId, { pending: [], timer: setTimeout(() => close(spaceId), windowMs) });
    }
  };
  return {
    push(spaceId: string, detail: ChannelCatalogChangeDetail | undefined) {
      const open = windows.get(spaceId);
      if (open) {
        open.pending.push(detail ?? {});
        return;
      }
      apply(spaceId, [detail ?? {}]);
      windows.set(spaceId, { pending: [], timer: setTimeout(() => close(spaceId), windowMs) });
    },
    dispose() {
      for (const open of windows.values()) clearTimeout(open.timer);
      windows.clear();
    },
  };
}
