import {
  decodeChannelCatalogPage, decodeChannelCatalogResolve, HUB_ROUTES, WEB_PROXY_ROUTES,
  type ChannelSnapshotCatalogPage, type ChannelCatalogPage, type ChannelCatalogResolveResult,
  type ChannelCatalogPageCounts,
  type ChannelCatalogPageFilter,
  type ChannelSnapshotCatalogPageRow,
  type ChannelCatalogPageView,
  type ChannelSnapshotCatalogResolveResult,
  type ChannelSnapshot,
} from "@xmatrix/protocol";

import { requireJson, XMatrixApiError } from "@/lib/query/api-client";
import { claimStartupRead, type StartupRead } from "@/lib/query/read-hop";
import { hubReadResponse } from "@/lib/query/hub-read";
import { fetchChannelCatalog } from "./workspace-admin-views";

export interface NormalizedChannelCatalogQuery {
  view: ChannelCatalogPageView;
  filter: ChannelCatalogPageFilter;
  scopeChannelId: string | null;
  query: string;
}

export function normalizeChannelCatalogQuery(input: {
  view: ChannelCatalogPageView;
  filter?: ChannelCatalogPageFilter;
  scopeChannelId?: string | null;
  query?: string;
}): NormalizedChannelCatalogQuery {
  return {
    view: input.view,
    filter: input.filter ?? "all",
    scopeChannelId: input.scopeChannelId?.trim() || null,
    query: input.query?.trim().toLocaleLowerCase() || "",
  };
}

function legacyRows(
  channels: ChannelSnapshot[],
  input: NormalizedChannelCatalogQuery,
): ChannelSnapshotCatalogPageRow[] {
  const scoped = channels.filter((channel) => input.view !== "search" ||
    String(channel.name || "").toLocaleLowerCase().includes(input.query)).slice(0, 50);
  return scoped.map((channel) => ({
    channel,
    ownActivityAt: channel.lastMessage?.sentAt || channel.updatedAt,
  }));
}

/**
 * Requests one catalog page. A Hub too old to serve pages answers from the
 * legacy channel list, read as `legacyQuery`, with only an active count.
 */
async function requestCatalogPage(input: {
  token: string;
  spaceId: string;
  params: URLSearchParams;
  legacyQuery: NormalizedChannelCatalogQuery;
  signal?: AbortSignal;
}): Promise<ChannelSnapshotCatalogPage> {
  // The shared transport turns a dropped connection into a retryable error, so
  // Query retries it instead of showing the browser's "Failed to fetch". An
  // attempt that gets no answer in time is the same failure: the list says so
  // and retries instead of keeping its skeleton forever.
  const deadline = AbortSignal.timeout(CATALOG_PAGE_ATTEMPT_TIMEOUT_MS);
  const signal = input.signal ? AbortSignal.any([input.signal, deadline]) : deadline;
  const unanswered = (error: unknown): never => {
    if (deadline.aborted && !input.signal?.aborted) {
      throw new XMatrixApiError({ message: "The conversation list did not answer in time", status: 0,
        code: "network_error", retryable: true });
    }
    throw error;
  };
  const query = `?${input.params}`;
  const webUrl = `${WEB_PROXY_ROUTES.channel_catalog_page}${query}`;
  let prestarted: Response | undefined;
  if (!input.params.has("countsOnly") && !input.params.has("cursor") && typeof window !== "undefined") {
    const slot = Reflect.get(window, "__xmatrixStartupCatalogRead") as
      | (StartupRead & { url: string; token: string })
      | undefined;
    if (slot && slot.url === webUrl && slot.token === input.token && slot.controller instanceof AbortController) {
      Reflect.deleteProperty(window, "__xmatrixStartupCatalogRead");
      prestarted = await claimStartupRead(slot, signal).catch(unanswered);
    }
  }
  const response = prestarted ?? await hubReadResponse({
    hubPath: `${HUB_ROUTES.channel_catalog_page}${query}`,
    webUrl,
    token: input.token,
    priority: input.params.has("countsOnly") ? "low" : input.params.has("cursor") ? "auto" : "high",
    signal,
  }).catch(unanswered);
  if (response.status === 404 || response.status === 426) {
    const legacy = await fetchChannelCatalog(input.token, { spaceId: input.spaceId });
    const rows = legacyRows(legacy.channels, input.legacyQuery);
    return {
      protocolVersion: 1, catalogRevision: 0, rows, nextCursor: null,
      counts: { active: rows.length, unread: 0, mentions: 0 },
    };
  }
  return decodeChannelCatalogPage(await requireJson<ChannelCatalogPage>(response, signal).catch(unanswered));
}

/** One catalog page attempt; the history read allows the same. */
const CATALOG_PAGE_ATTEMPT_TIMEOUT_MS = 20_000;

export async function fetchChannelCatalogPage(input: {
  token: string;
  spaceId: string;
  query: NormalizedChannelCatalogQuery;
  cursor?: string | null;
  signal?: AbortSignal;
}): Promise<ChannelSnapshotCatalogPage> {
  const params = new URLSearchParams({
    spaceId: input.spaceId, view: input.query.view, filter: input.query.filter,
    includeCounts: "false",
  });
  if (input.query.scopeChannelId) params.set("scopeChannelId", input.query.scopeChannelId);
  if (input.query.query) params.set("query", input.query.query);
  if (input.cursor) params.set("cursor", input.cursor);
  return requestCatalogPage({
    token: input.token, spaceId: input.spaceId, params, legacyQuery: input.query, signal: input.signal,
  });
}

export async function fetchChannelCatalogCounts(input: {
  token: string;
  spaceId: string;
  signal?: AbortSignal;
}): Promise<ChannelCatalogPageCounts> {
  const params = new URLSearchParams({
    spaceId: input.spaceId,
    view: "flat",
    filter: "all",
    countsOnly: "true",
  });
  const page = await requestCatalogPage({
    token: input.token,
    spaceId: input.spaceId,
    params,
    legacyQuery: normalizeChannelCatalogQuery({ view: "flat" }),
    signal: input.signal,
  });
  if (!page.counts) throw new Error("Channel catalog counts are unavailable");
  return page.counts;
}

export async function fetchChannelCatalogResolve(input: {
  token: string;
  spaceId: string;
  channelIds: string[];
  routeToken?: string;
  knownInstanceIds?: string[];
  includeParticipants?: boolean;
  signal?: AbortSignal;
}): Promise<ChannelSnapshotCatalogResolveResult> {
  const response = await hubReadResponse({
    hubPath: HUB_ROUTES.channel_catalog_resolve,
    priority: "high",
    webUrl: WEB_PROXY_ROUTES.channel_catalog_resolve,
    token: input.token,
    method: "POST",
    body: {
      spaceId: input.spaceId, channelIds: input.channelIds,
      ...(input.routeToken ? { routeToken: input.routeToken } : {}),
      includeParticipants: input.includeParticipants !== false,
      ...(input.knownInstanceIds ? { knownInstanceIds: input.knownInstanceIds } : {}),
    },
    signal: input.signal,
  });
  if (response.status !== 404 && response.status !== 426) {
    return decodeChannelCatalogResolve(await requireJson<ChannelCatalogResolveResult>(response, input.signal));
  }
  const legacy = await fetchChannelCatalog(input.token, { spaceId: input.spaceId });
  const byId = new Map(legacy.channels.map((channel) => [channel.id, channel]));
  const visibleIds = [...new Set(input.channelIds)].filter((channelId) => byId.has(channelId));
  return {
    protocolVersion: 1,
    channels: legacy.channels.filter((channel) => visibleIds.includes(channel.id)),
    pathsByChannelId: Object.fromEntries(visibleIds.map((channelId) => [channelId, [channelId]])),
  };
}
