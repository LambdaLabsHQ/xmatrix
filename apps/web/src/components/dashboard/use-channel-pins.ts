"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { readCachedPinRecord, readPins, savePin, writeCachedPinRecord, type PinRecord } from "./channel-pins-client";
import type { ChannelPinState } from "./workspace-shell-helpers";

/** A person's pinned conversations in one Space, listed first. */
export function useChannelPins(input: { token?: string; userId?: string; spaceId: string | null }) {
  const client = useQueryClient();
  const key = useMemo(
    () => xmatrixQueryKeys.preference({ userId: input.userId || "anonymous", spaceId: input.spaceId || "none" }),
    [input.spaceId, input.userId],
  );
  const enabled = Boolean(input.token && input.userId && input.spaceId);
  const cachedPins = useMemo(
    () => readCachedPinRecord(input.userId, input.spaceId),
    [input.spaceId, input.userId],
  );
  const pins = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const record = await readPins({ token: input.token!, spaceId: input.spaceId!, signal });
      writeCachedPinRecord(input.userId, input.spaceId, record);
      return record;
    },
    enabled,
    staleTime: 30_000,
    ...(cachedPins ? { placeholderData: cachedPins } : {}),
  });
  const mutation = useMutation({
    mutationKey: key,
    // A later unpin must save after the pin it undoes, across hook consumers.
    scope: { id: JSON.stringify(key) },
    mutationFn: (change: { channelId: string; pinned: boolean }) =>
      savePin({ token: input.token!, spaceId: input.spaceId!, change }),
    onMutate: async ({ channelId, pinned }) => {
      await client.cancelQueries({ queryKey: key, exact: true });
      const current = client.getQueryData<PinRecord>(key) ?? cachedPins ?? { pinnedChannelIds: [], version: 0 };
      const rest = current.pinnedChannelIds.filter((id) => id !== channelId);
      const next = { ...current, pinnedChannelIds: pinned ? [channelId, ...rest] : rest };
      client.setQueryData<PinRecord>(key, next);
      writeCachedPinRecord(input.userId, input.spaceId, next);
    },
    // Keep later optimistic choices until the last queued save has settled.
    // Pins lead the Channel list, so its order is re-read along with them.
    onSettled: () => client.isMutating({ mutationKey: key, exact: true }) === 1 ? Promise.all([
      client.invalidateQueries({ queryKey: key, exact: true }),
      client.invalidateQueries({
        queryKey: xmatrixQueryKeys.channels({ userId: input.userId || "anonymous", spaceId: input.spaceId || "none" }),
      }),
    ]) : undefined,
  });
  const mutatePin = mutation.mutate;
  const toggleChannelPinned = useCallback((channelId: string) => {
    if (!enabled) return;
    const pinned = (client.getQueryData<PinRecord>(key) ?? cachedPins)?.pinnedChannelIds.includes(channelId) ?? false;
    mutatePin({ channelId, pinned: !pinned });
  }, [cachedPins, client, enabled, key, mutatePin]);
  const pinnedChannelIds = pins.data?.pinnedChannelIds;
  const ready = !enabled || pins.data !== undefined || pins.isError || pins.failureCount > 0;
  const channelPinState: ChannelPinState = useMemo(() => {
    const ids = pinnedChannelIds ?? [];
    return { pinnedChannelIds: ids, orderedChannelIds: ids, ready };
  }, [pinnedChannelIds, ready]);
  return { channelPinState, toggleChannelPinned };
}
