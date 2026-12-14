import { HUB_ROUTES, WEB_PROXY_ROUTES } from "@xmatrix/protocol";
import { errorFromResponse, xmatrixRawResponse } from "../../lib/query/api-client";
import { hubReadResponse } from "../../lib/query/hub-read";

export type PinRecord = { pinnedChannelIds: string[]; version: number };

const PIN_CACHE_STORAGE_PREFIX = "xmatrix-channel-pins:v1:";

function pinCacheKey(userId: string, spaceId: string): string {
  return `${PIN_CACHE_STORAGE_PREFIX}${userId}:${spaceId}`;
}

export function readCachedPinRecord(
  userId: string | null | undefined,
  spaceId: string | null | undefined,
): PinRecord | undefined {
  if (!userId || !spaceId || typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(pinCacheKey(userId, spaceId));
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { pinnedChannelIds?: unknown; version?: unknown };
    if (!Array.isArray(parsed?.pinnedChannelIds)) return undefined;
    return {
      pinnedChannelIds: [...new Set(parsed.pinnedChannelIds.filter((id): id is string => typeof id === "string" && id.length > 0))],
      version: Number.isSafeInteger(parsed.version) ? Number(parsed.version) : 0,
    };
  } catch {
    return undefined;
  }
}

export function writeCachedPinRecord(
  userId: string | null | undefined,
  spaceId: string | null | undefined,
  record: PinRecord,
): void {
  if (!userId || !spaceId || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(pinCacheKey(userId, spaceId), JSON.stringify(record));
  } catch {
    // Best-effort presentation mirror; Hub remains authoritative.
  }
}

export function clearCachedPinRecordsForUser(userId: string | null | undefined): void {
  if (!userId || typeof window === "undefined") return;
  try {
    const prefix = `${PIN_CACHE_STORAGE_PREFIX}${userId}:`;
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(prefix)) toRemove.push(key);
    }
    for (const key of toRemove) window.localStorage.removeItem(key);
  } catch {
    // Ignore storage cleanup errors.
  }
}

export async function readPins(input: {
  token: string; spaceId: string; signal?: AbortSignal; fetchImpl?: typeof fetch;
}): Promise<PinRecord> {
  const response = input.fetchImpl
    ? await input.fetchImpl(WEB_PROXY_ROUTES.space_channel_view_preference(input.spaceId), {
      headers: { Authorization: `Bearer ${input.token}` },
      cache: "no-store",
      signal: input.signal,
    })
    : await hubReadResponse({
      hubPath: HUB_ROUTES.space_channel_view_preference(input.spaceId),
      webUrl: WEB_PROXY_ROUTES.space_channel_view_preference(input.spaceId),
      token: input.token,
      signal: input.signal,
    });
  if (!response.ok) throw await errorFromResponse(response);
  const record = await response.json() as { pinnedChannelIds?: unknown; version?: unknown };
  return {
    pinnedChannelIds: Array.isArray(record.pinnedChannelIds)
      ? [...new Set(record.pinnedChannelIds.filter((id): id is string => typeof id === "string" && id.length > 0))]
      : [],
    version: Number.isSafeInteger(record.version) ? Number(record.version) : 0,
  };
}

/** Applies one pin change to a fresh record, rebasing once if another client wrote first. */
export async function savePin(input: {
  token: string;
  spaceId: string;
  change: { channelId: string; pinned: boolean };
  fetchImpl?: typeof fetch;
}): Promise<void> {
  const { change } = input;
  for (let attempt = 0; ; attempt += 1) {
    const latest = await readPins(input);
    const rest = latest.pinnedChannelIds.filter((id) => id !== change.channelId);
    const response = await (input.fetchImpl ?? xmatrixRawResponse)(WEB_PROXY_ROUTES.space_channel_view_preference(input.spaceId), {
      method: "PATCH",
      headers: { Authorization: `Bearer ${input.token}`, "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: latest.version,
        pinnedChannelIds: change.pinned ? [change.channelId, ...rest] : rest }),
      cache: "no-store",
    });
    if (response.ok) return;
    if (response.status !== 409 || attempt === 1) throw await errorFromResponse(response);
  }
}
