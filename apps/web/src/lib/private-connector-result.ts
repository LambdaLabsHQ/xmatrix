"use client";

import type { QueryClient } from "@tanstack/react-query";
import { HUB_ROUTES, WEB_PROXY_ROUTES, type ChannelMessage } from "@xmatrix/protocol";
import { hubReadResponse } from "@/lib/query/hub-read";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";

export type PrivateConnectorResultState =
  | { status: "ok"; detail: string }
  | { status: "unavailable" };

export const PRIVATE_CONNECTOR_RESULT_STALE_TIME_MS = 10 * 60 * 1_000;
export const PRIVATE_CONNECTOR_RESULT_GC_TIME_MS = 30 * 60 * 1_000;
export const PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS = 2_000;

const READ_TIMEOUT_MS = 15_000;
const BATCH_CHUNK_SIZE = 50;

type InFlightMap = Map<string, Promise<PrivateConnectorResultState>>;

const inFlightByClient = new WeakMap<QueryClient, InFlightMap>();

function clientInFlight(queryClient: QueryClient): InFlightMap {
  let map = inFlightByClient.get(queryClient);
  if (!map) {
    map = new Map();
    inFlightByClient.set(queryClient, map);
  }
  return map;
}

function inFlightKey(userId: string, channelId: string, messageId: string): string {
  return `${userId}\0${channelId}\0${messageId}`;
}

export function privateConnectorResultQueryKey(
  userId: string,
  channelId: string,
  messageId: string,
) {
  return xmatrixQueryKeys.domain({ userId }, "private-connector-result", [channelId, messageId]);
}

/** App messages in `messages` whose retained private connector result belongs to `userId`. */
export function ownedPrivateConnectorResultIds(
  messages: readonly ChannelMessage[],
  userId: string | null | undefined,
): string[] {
  if (!userId) return [];
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const message of messages) {
    if (
      message.from?.kind !== "app" ||
      message.recalledAt ||
      message.metadata?.xmatrixPrivateConnectorResultOwner !== userId ||
      typeof message.messageId !== "string" ||
      message.messageId.length === 0 ||
      seen.has(message.messageId)
    ) continue;
    seen.add(message.messageId);
    ids.push(message.messageId);
  }
  return ids;
}

function isFreshlyCached(
  queryClient: QueryClient,
  userId: string,
  channelId: string,
  messageId: string,
): boolean {
  const state = queryClient.getQueryState<PrivateConnectorResultState>(
    privateConnectorResultQueryKey(userId, channelId, messageId),
  );
  if (!state || state.data === undefined || state.isInvalidated) return false;
  return Date.now() - state.dataUpdatedAt < PRIVATE_CONNECTOR_RESULT_STALE_TIME_MS;
}

/** Whether any owned private connector result in `messages` has nothing cached yet for first paint. */
export function hasMissingPrivateConnectorResults(
  queryClient: QueryClient,
  userId: string | null | undefined,
  channelId: string,
  messages: readonly ChannelMessage[],
): boolean {
  if (!userId) return false;
  return ownedPrivateConnectorResultIds(messages, userId).some(
    (messageId) =>
      queryClient.getQueryData<PrivateConnectorResultState>(
        privateConnectorResultQueryKey(userId, channelId, messageId),
      ) === undefined,
  );
}

async function fetchSinglePrivateConnectorResult(input: {
  channelId: string;
  messageId: string;
  token: string;
  signal?: AbortSignal;
}): Promise<PrivateConnectorResultState> {
  const timeout = AbortSignal.timeout(READ_TIMEOUT_MS);
  const signal = input.signal ? AbortSignal.any([input.signal, timeout]) : timeout;
  const response = await hubReadResponse({
    hubPath: HUB_ROUTES.channel_message_connector_result(input.channelId, input.messageId),
    webUrl: WEB_PROXY_ROUTES.channel_message_connector_result(input.channelId, input.messageId),
    token: input.token,
    signal,
  });
  if (response.status === 403 || response.status === 404) {
    return { status: "unavailable" };
  }
  if (!response.ok) throw new Error("Private result is unavailable");
  const payload = await response.json() as { detail?: unknown };
  if (typeof payload.detail !== "string") throw new Error("Private result is invalid");
  return { status: "ok", detail: payload.detail };
}

async function fetchBatchPrivateConnectorResults(input: {
  channelId: string;
  messageIds: readonly string[];
  token: string;
  signal?: AbortSignal;
}): Promise<Map<string, PrivateConnectorResultState>> {
  const timeout = AbortSignal.timeout(READ_TIMEOUT_MS);
  const signal = input.signal ? AbortSignal.any([input.signal, timeout]) : timeout;
  const response = await hubReadResponse({
    method: "POST",
    hubPath: HUB_ROUTES.channel_connector_results(input.channelId),
    webUrl: WEB_PROXY_ROUTES.channel_connector_results(input.channelId),
    body: { messageIds: input.messageIds },
    token: input.token,
    signal,
  });
  if (response.status === 404 || response.status === 405) {
    const entries = await Promise.all(
      input.messageIds.map(async (messageId) => [
        messageId,
        await fetchSinglePrivateConnectorResult({
          channelId: input.channelId, messageId, token: input.token, signal: input.signal,
        }),
      ] as const),
    );
    return new Map(entries);
  }
  if (response.status === 403) {
    return new Map(input.messageIds.map((messageId) => [messageId, { status: "unavailable" } as const]));
  }
  if (!response.ok) throw new Error("Private results are unavailable");
  const payload = await response.json() as { results?: unknown };
  if (!payload || typeof payload.results !== "object" || payload.results === null || Array.isArray(payload.results)) {
    throw new Error("Private results payload is invalid");
  }
  const raw = payload.results as Record<string, unknown>;
  const resolved = new Map<string, PrivateConnectorResultState>();
  for (const messageId of input.messageIds) {
    const detail = raw[messageId];
    resolved.set(
      messageId,
      typeof detail === "string" ? { status: "ok", detail } : { status: "unavailable" },
    );
  }
  return resolved;
}

/** Reads one private connector result, joining any matching batch prefetch already in flight. */
export async function readPrivateConnectorResult(
  queryClient: QueryClient,
  input: {
    userId: string;
    token: string;
    channelId: string;
    messageId: string;
    signal?: AbortSignal;
  },
): Promise<PrivateConnectorResultState> {
  const existing = clientInFlight(queryClient).get(
    inFlightKey(input.userId, input.channelId, input.messageId),
  );
  if (existing) return existing;
  return fetchSinglePrivateConnectorResult({
    channelId: input.channelId,
    messageId: input.messageId,
    token: input.token,
    signal: input.signal,
  });
}

function awaitBounded(
  promises: readonly Promise<unknown>[],
  timeoutMs?: number,
  signal?: AbortSignal,
): Promise<void> {
  if (promises.length === 0 || signal?.aborted) return Promise.resolve();
  const settled = Promise.allSettled(promises).then(() => undefined);
  if (timeoutMs === undefined && !signal) return settled;
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      if (timer !== undefined) clearTimeout(timer);
      signal?.removeEventListener("abort", finish);
      resolve();
    };
    const timer = timeoutMs !== undefined ? setTimeout(finish, timeoutMs) : undefined;
    signal?.addEventListener("abort", finish, { once: true });
    void settled.then(finish);
  });
}

/**
 * Prefetches all uncached private connector results owned by `userId` in `messages` into
 * `queryClient`, batching 2+ reads into one direct Hub query and deduplicating in-flight reads.
 * Never throws; when `timeoutMs` or `signal` fires early, in-flight requests continue populating
 * the cache for mounted cards.
 */
export async function prefetchChannelPrivateConnectorResults(
  queryClient: QueryClient,
  input: {
    userId: string | null | undefined;
    token: string | null | undefined;
    channelId: string;
    messages: readonly ChannelMessage[];
    signal?: AbortSignal;
    timeoutMs?: number;
  },
): Promise<void> {
  if (!input.userId || !input.token || input.signal?.aborted) return;
  const { userId, token, channelId } = input;
  const ownedIds = ownedPrivateConnectorResultIds(input.messages, userId);
  if (ownedIds.length === 0) return;

  const inFlight = clientInFlight(queryClient);
  const toAwait: Promise<PrivateConnectorResultState>[] = [];
  const toFetch: string[] = [];

  for (const messageId of ownedIds) {
    if (isFreshlyCached(queryClient, userId, channelId, messageId)) continue;
    const existing = inFlight.get(inFlightKey(userId, channelId, messageId));
    if (existing) {
      toAwait.push(existing);
    } else {
      toFetch.push(messageId);
    }
  }

  for (let offset = 0; offset < toFetch.length; offset += BATCH_CHUNK_SIZE) {
    const chunk = toFetch.slice(offset, offset + BATCH_CHUNK_SIZE);
    const chunkPromise: Promise<Map<string, PrivateConnectorResultState>> =
      chunk.length === 1
        ? fetchSinglePrivateConnectorResult({ channelId, messageId: chunk[0]!, token })
            .then((state) => new Map([[chunk[0]!, state]]))
        : fetchBatchPrivateConnectorResults({ channelId, messageIds: chunk, token });

    const populated = chunkPromise.then((resolved) => {
      for (const [messageId, state] of resolved) {
        queryClient.setQueryData<PrivateConnectorResultState>(
          privateConnectorResultQueryKey(userId, channelId, messageId),
          state,
        );
      }
      return resolved;
    });

    for (const messageId of chunk) {
      const key = inFlightKey(userId, channelId, messageId);
      const itemPromise = populated.then(
        (resolved) => resolved.get(messageId) ?? { status: "unavailable" as const },
      );
      inFlight.set(key, itemPromise);
      const cleanup = () => {
        if (inFlight.get(key) === itemPromise) inFlight.delete(key);
      };
      itemPromise.then(cleanup, cleanup);
      toAwait.push(itemPromise);
    }
  }

  await awaitBounded(toAwait, input.timeoutMs, input.signal);
}
