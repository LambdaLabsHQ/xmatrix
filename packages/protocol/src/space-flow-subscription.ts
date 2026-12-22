/** Space-wide real-time live source subscriptions (`space:flows` and `space:pages`). */
import {
  allowsSpaceFlowFanoutEdge as mbtAllowsSpaceFlowFanoutEdge,
  flushSpaceFlowFeedPendingWakeJson, flushSpacePageFeedPendingWakeJson,
  isSpaceLiveSourceMetadataJson,
  legacySpaceFlowFeedMessageId as mbtLegacySpaceFlowFeedMessageId,
  mergeSpaceFlowFeedFactJson, mergeSpacePageFeedFactJson,
  spaceFlowFeedFactOfJson,
  spaceFlowFeedMessageId as mbtSpaceFlowFeedMessageId,
  spacePageFeedFactOfJson,
  spacePageFeedMessageId as mbtSpacePageFeedMessageId,
} from "#mbt/feed_cards";
import { BLOCK_FOLD_METADATA_KEY, BLOCK_QUIET_METADATA_KEY } from "./block-fold.js";
import type { PageResultKind } from "./pages.js";
import { encodeMbtSentinelJson as encodeJson } from "./plain-record.js";

export const SPACE_FLOW_FEED_METADATA_KEY = "xmatrixSpaceFlowFeed" as const;
export const SPACE_PAGE_FEED_METADATA_KEY = "xmatrixSpacePageFeed" as const;
export const SPACE_FLOW_FEED_MAX_ITEMS = 12;
export const SPACE_FLOW_MAX_SUBSCRIBERS = 5;
export const SPACE_PAGE_FEED_MAX_ITEMS = 12;
export const SPACE_PAGE_MAX_SUBSCRIBERS = 5;
export const SPACE_FEED_WAKE_COOLDOWN_MS = 3 * 60_000;

export type SpaceFlowFeedEventKind = "created" | "summary" | "renamed";
export interface SpaceFlowFeedItem { channelId: string; name: string; summary?: string; kind: SpaceFlowFeedEventKind; at: string }
export interface SpaceFeedWakeMeta { lastWokeAt?: string; pendingWakeSince?: string }
export interface SpaceFlowFeedFact extends SpaceFeedWakeMeta {
  version: 1; spaceId: string; scope: "open"; updatedAt: string; latest?: SpaceFlowFeedItem; items: SpaceFlowFeedItem[];
}
export interface SpacePageFeedItem {
  pageId: string; title: string; revision: number; summary?: string; resultKind?: PageResultKind;
  resultText?: string; blockId?: string; blockTitle?: string; at: string;
}
export interface SpacePageFeedFact extends SpaceFeedWakeMeta {
  version: 1; spaceId: string; scope: "open"; updatedAt: string; latest?: SpacePageFeedItem; items: SpacePageFeedItem[];
}
export const legacySpaceFlowFeedMessageId = (spaceId: string): string => mbtLegacySpaceFlowFeedMessageId(spaceId);
export const spaceFlowFeedMessageId = (spaceId: string): string => mbtSpaceFlowFeedMessageId(spaceId);
export const spacePageFeedMessageId = (spaceId: string): string => mbtSpacePageFeedMessageId(spaceId);

function encodeFeedMeta(metadata: unknown): string {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return "";
  const r = metadata as Record<string, unknown>;
  return encodeJson({
    ...(SPACE_FLOW_FEED_METADATA_KEY in r ? { [SPACE_FLOW_FEED_METADATA_KEY]: r[SPACE_FLOW_FEED_METADATA_KEY] } : {}),
    ...(SPACE_PAGE_FEED_METADATA_KEY in r ? { [SPACE_PAGE_FEED_METADATA_KEY]: r[SPACE_PAGE_FEED_METADATA_KEY] } : {}),
  });
}
function cleanPlain<T>(v: T): T {
  if (Array.isArray(v)) return v.map(cleanPlain) as T;
  if (!v || typeof v !== "object") return v;
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v)) if (val !== undefined) out[k] = cleanPlain(val);
  return out as T;
}
const appMeta = (key: string, fact: unknown, fold: unknown): Record<string, unknown> =>
  ({ [key]: fact, [BLOCK_FOLD_METADATA_KEY]: fold, [BLOCK_QUIET_METADATA_KEY]: true });

export const spaceFlowFeedFactOf = (metadata: unknown): SpaceFlowFeedFact | undefined => {
  const res = spaceFlowFeedFactOfJson(encodeFeedMeta(metadata));
  return res ? (cleanPlain(res) as unknown as SpaceFlowFeedFact) : undefined;
};
export const spacePageFeedFactOf = (metadata: unknown): SpacePageFeedFact | undefined => {
  const res = spacePageFeedFactOfJson(encodeFeedMeta(metadata));
  return res ? (cleanPlain(res) as unknown as SpacePageFeedFact) : undefined;
};
export const isSpaceLiveSourceMetadata = (metadata: unknown): boolean => isSpaceLiveSourceMetadataJson(encodeFeedMeta(metadata));
export const allowsSpaceFlowFanoutEdge = (input: {
  sourceChannelId: string; sourceChannelMode: "open" | "closed"; sourceIsSubscriber: boolean; targetChannelId: string;
}): boolean => mbtAllowsSpaceFlowFanoutEdge(input.sourceChannelId, input.sourceChannelMode, input.sourceIsSubscriber, input.targetChannelId);

export function mergeSpaceFlowFeedFact(existingMetadata: Record<string, unknown> | undefined, input: {
  spaceId: string; at: string; item?: SpaceFlowFeedItem; initialItems?: readonly SpaceFlowFeedItem[]; cooldownMs?: number; urgent?: boolean;
}) {
  const res = mergeSpaceFlowFeedFactJson(encodeFeedMeta(existingMetadata), encodeJson(input));
  return { body: res.body, appMetadata: appMeta(SPACE_FLOW_FEED_METADATA_KEY, cleanPlain(res.fact), cleanPlain(res.fold)),
    terminal: res.terminal, unchanged: res.unchanged, fact: cleanPlain(res.fact) as unknown as SpaceFlowFeedFact };
}
export function mergeSpacePageFeedFact(existingMetadata: Record<string, unknown> | undefined, input: {
  spaceId: string; at: string; item?: SpacePageFeedItem; initialItems?: readonly SpacePageFeedItem[]; cooldownMs?: number; urgent?: boolean;
}) {
  const res = mergeSpacePageFeedFactJson(encodeFeedMeta(existingMetadata), encodeJson(input));
  return { body: res.body, appMetadata: appMeta(SPACE_PAGE_FEED_METADATA_KEY, cleanPlain(res.fact), cleanPlain(res.fold)),
    terminal: res.terminal, unchanged: res.unchanged, fact: cleanPlain(res.fact) as unknown as SpacePageFeedFact };
}
export function flushSpaceFlowFeedPendingWake(existingMetadata: Record<string, unknown> | undefined, input: { at: string; cooldownMs?: number }) {
  const res = flushSpaceFlowFeedPendingWakeJson(encodeFeedMeta(existingMetadata), input.at, input.cooldownMs !== undefined, input.cooldownMs ?? 0);
  const fact = res.fact ? (cleanPlain(res.fact) as unknown as SpaceFlowFeedFact) : undefined;
  return { body: res.body, appMetadata: res.hasMetadata && res.fact && res.fold ? appMeta(SPACE_FLOW_FEED_METADATA_KEY, cleanPlain(res.fact), cleanPlain(res.fold)) : {},
    terminal: res.terminal, unchanged: res.unchanged, ...(fact ? { fact } : {}) };
}
export function flushSpacePageFeedPendingWake(existingMetadata: Record<string, unknown> | undefined, input: { at: string; cooldownMs?: number }) {
  const res = flushSpacePageFeedPendingWakeJson(encodeFeedMeta(existingMetadata), input.at, input.cooldownMs !== undefined, input.cooldownMs ?? 0);
  const fact = res.fact ? (cleanPlain(res.fact) as unknown as SpacePageFeedFact) : undefined;
  return { body: res.body, appMetadata: res.hasMetadata && res.fact && res.fold ? appMeta(SPACE_PAGE_FEED_METADATA_KEY, cleanPlain(res.fact), cleanPlain(res.fold)) : {},
    terminal: res.terminal, unchanged: res.unchanged, ...(fact ? { fact } : {}) };
}
