/**
 * Space-wide Flow real-time subscription (`space:flows`).
 *
 * A Flow can subscribe to settled open-Flow catalog changes in its own Space
 * (new open Flows, settled summaries, renames) by reusing the Hub's existing
 * `publishCatalogChanges` stream. Human WebSocket clients always receive every
 * catalog invalidation; cycle detection only guards Flow-to-Flow fanout edges
 * (blocking self-edges and mutual `space:flows` subscriber cycles).
 */

import {
  BLOCK_FOLD_METADATA_KEY,
  BLOCK_QUIET_METADATA_KEY,
  type BlockFold,
} from "./block-fold.js";

export const SPACE_FLOW_FEED_METADATA_KEY = "xmatrixSpaceFlowFeed" as const;
const SPACE_FLOW_FEED_MESSAGE_PREFIX = "app:xmatrix:source:space-flows:" as const;
const LEGACY_SPACE_FLOW_FEED_MESSAGE_PREFIX = "app:xmatrix:space-flows:" as const;
export const SPACE_FLOW_FEED_MAX_ITEMS = 12;
export const SPACE_FLOW_MAX_SUBSCRIBERS = 5;

export interface SpaceFlowSubscription {
  enabled: true;
  scope: "open";
  subscribedAt: string;
  subscribedByUserId?: string;
}

export type SpaceFlowFeedEventKind = "created" | "summary" | "renamed";

export interface SpaceFlowFeedItem {
  channelId: string;
  name: string;
  summary?: string;
  kind: SpaceFlowFeedEventKind;
  at: string;
}

export interface SpaceFlowFeedFact {
  version: 1;
  spaceId: string;
  scope: "open";
  updatedAt: string;
  latest?: SpaceFlowFeedItem;
  items: SpaceFlowFeedItem[];
}

export function spaceFlowFeedMessageId(channelId: string): string {
  return `${SPACE_FLOW_FEED_MESSAGE_PREFIX}${channelId.trim()}`;
}

/** Legacy pre-unification message id cleaned up on unsubscribe / migration. */
export function legacySpaceFlowFeedMessageId(channelId: string): string {
  return `${LEGACY_SPACE_FLOW_FEED_MESSAGE_PREFIX}${channelId.trim()}`;
}

function plainObject(candidate: unknown): Record<string, unknown> | undefined {
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return undefined;
  return candidate as Record<string, unknown>;
}

function compactFieldText(candidate: unknown, limit: number): string | undefined {
  if (typeof candidate !== "string") return undefined;
  const trimmed = candidate.replace(/\s+/gu, " ").trim();
  if (trimmed.length === 0) return undefined;
  return trimmed.length <= limit ? trimmed : `${trimmed.slice(0, limit - 1)}…`;
}

export function channelSpaceFlowSubscription(metadata: unknown): SpaceFlowSubscription | undefined {
  const root = plainObject(metadata);
  const raw = plainObject(root?.spaceFlowSubscription);
  if (!raw || raw.enabled !== true) return undefined;
  if (raw.scope !== undefined && raw.scope !== "open") return undefined;
  const subscribedAt = typeof raw.subscribedAt === "string" && raw.subscribedAt.trim()
    ? raw.subscribedAt.trim()
    : undefined;
  if (!subscribedAt) return undefined;
  const subscribedByUserId = typeof raw.subscribedByUserId === "string" && raw.subscribedByUserId.trim()
    ? raw.subscribedByUserId.trim()
    : undefined;
  return {
    enabled: true,
    scope: "open",
    subscribedAt,
    ...(subscribedByUserId ? { subscribedByUserId } : {}),
  };
}

function parseSpaceFlowFeedItem(value: unknown): SpaceFlowFeedItem | undefined {
  const raw = plainObject(value);
  if (!raw) return undefined;
  const channelId = compactFieldText(raw.channelId, 200);
  const name = compactFieldText(raw.name, 200);
  const at = typeof raw.at === "string" && raw.at.trim() ? raw.at.trim() : undefined;
  const kind = raw.kind === "created" || raw.kind === "summary" || raw.kind === "renamed"
    ? raw.kind
    : undefined;
  if (!channelId || !name || !at || !kind) return undefined;
  const summary = compactFieldText(raw.summary, 400);
  return {
    channelId,
    name,
    ...(summary ? { summary } : {}),
    kind,
    at,
  };
}

export function spaceFlowFeedFactOf(metadata: unknown): SpaceFlowFeedFact | undefined {
  const root = plainObject(metadata);
  const raw = plainObject(root?.[SPACE_FLOW_FEED_METADATA_KEY]);
  if (!raw || raw.version !== 1 || raw.scope !== "open") return undefined;
  const spaceId = compactFieldText(raw.spaceId, 200);
  const updatedAt = typeof raw.updatedAt === "string" && raw.updatedAt.trim() ? raw.updatedAt.trim() : undefined;
  if (!spaceId || !updatedAt) return undefined;
  const items = Array.isArray(raw.items)
    ? raw.items.map(parseSpaceFlowFeedItem).filter((item): item is SpaceFlowFeedItem => item !== undefined)
      .slice(0, SPACE_FLOW_FEED_MAX_ITEMS)
    : [];
  const latest = parseSpaceFlowFeedItem(raw.latest) ?? (items[0] ? { ...items[0] } : undefined);
  return {
    version: 1,
    spaceId,
    scope: "open",
    updatedAt,
    ...(latest ? { latest } : {}),
    items,
  };
}

/**
 * Cycle-detection guard for Flow-to-Flow Space Flow fanout.
 *
 * Returns `false` if propagating from `source` to `target` would create a
 * self-loop (`target === source`) or a mutual subscription cycle (both Flows
 * subscribe to `space:flows`), or if the source Flow is not `open`.
 */
export function allowsSpaceFlowFanoutEdge(input: {
  sourceChannelId: string;
  sourceChannelMode: "open" | "closed";
  sourceIsSubscriber: boolean;
  targetChannelId: string;
}): boolean {
  if (input.sourceChannelMode !== "open") return false;
  if (!input.sourceChannelId || !input.targetChannelId) return false;
  if (input.sourceChannelId === input.targetChannelId) return false;
  // Every target in the subscriber set subscribes to `space:flows`; if the
  // source also subscribes to `space:flows`, `source <-> target` is a 2-cycle.
  if (input.sourceIsSubscriber) return false;
  return true;
}

function normalizeFeedItem(item: SpaceFlowFeedItem): SpaceFlowFeedItem {
  const summary = compactFieldText(item.summary, 400);
  return {
    channelId: item.channelId.trim(),
    name: compactFieldText(item.name, 200) ?? item.channelId.trim(),
    ...(summary ? { summary } : {}),
    kind: item.kind,
    at: item.at,
  };
}

function formatSpaceFlowFeedLine(item: SpaceFlowFeedItem): string {
  const label = `channel:${item.channelId}（${item.name}）`;
  if (item.summary) return `${label} — ${item.summary}`;
  return item.kind === "created" ? `${label}（新建 Flow）` : label;
}

export function spaceFlowFeedBlockFold(fact: SpaceFlowFeedFact): BlockFold {
  const latest = fact.latest ?? fact.items[0];
  if (!latest) {
    return {
      defaultCollapsed: true,
      kind: "source",
      summary: "Space Flows · 实时监听公开 Flow 动态（暂无更新）",
      updatedAt: fact.updatedAt,
    };
  }
  const detail = latest.summary
    ? `${latest.name} — ${latest.summary}`
    : latest.kind === "created"
      ? `${latest.name}（新建）`
      : latest.name;
  const rawSummary = `Space Flows · ${detail}（${fact.items.length} 条动态）`;
  const summary = compactFieldText(rawSummary, 160) ?? "Space Flows · 实时动态源";
  return {
    defaultCollapsed: true,
    kind: "source",
    summary,
    updatedAt: fact.updatedAt,
  };
}

function spaceFlowFeedAppMetadata(fact: SpaceFlowFeedFact): Record<string, unknown> {
  return {
    [SPACE_FLOW_FEED_METADATA_KEY]: fact,
    [BLOCK_FOLD_METADATA_KEY]: spaceFlowFeedBlockFold(fact),
    [BLOCK_QUIET_METADATA_KEY]: true,
  };
}

export function formatSpaceFlowFeedBody(fact: SpaceFlowFeedFact): string {
  if (fact.items.length === 0) {
    return "Space Flows 实时推送已开启（监听本 Space 所有公开 Flow 的新建与摘要更新）。";
  }
  const latest = fact.latest ?? fact.items[0]!;
  const header = `Space Flows 实时推送 · 最新：${formatSpaceFlowFeedLine(latest)}`;
  const lines = fact.items.map((item) => `- ${formatSpaceFlowFeedLine(item)}`);
  return [header, ...lines].join("\n");
}

export function mergeSpaceFlowFeedFact(
  existingMetadata: Record<string, unknown> | undefined,
  input: {
    spaceId: string;
    at: string;
    item?: SpaceFlowFeedItem;
    initialItems?: readonly SpaceFlowFeedItem[];
  },
): {
  body: string;
  appMetadata: Record<string, unknown>;
  terminal: boolean;
  unchanged: boolean;
  fact: SpaceFlowFeedFact;
} {
  const previous = spaceFlowFeedFactOf(existingMetadata);
  const existingItems = previous?.items ?? [];

  if (input.item) {
    const incoming = normalizeFeedItem(input.item);
    const priorForChannel = existingItems.find((entry) => entry.channelId === incoming.channelId);
    const sameContent = Boolean(
      priorForChannel
      && priorForChannel.name === incoming.name
      && (priorForChannel.summary ?? "") === (incoming.summary ?? "")
      && (priorForChannel.kind === incoming.kind || incoming.kind === "created"),
    );
    if (sameContent && previous) {
      return {
        body: formatSpaceFlowFeedBody(previous),
        appMetadata: spaceFlowFeedAppMetadata(previous),
        terminal: false,
        unchanged: true,
        fact: previous,
      };
    }
    const mergedItems = [
      incoming,
      ...existingItems.filter((entry) => entry.channelId !== incoming.channelId),
    ].slice(0, SPACE_FLOW_FEED_MAX_ITEMS);
    const fact: SpaceFlowFeedFact = {
      version: 1,
      spaceId: input.spaceId,
      scope: "open",
      updatedAt: input.at,
      latest: { ...incoming },
      items: mergedItems,
    };
    return {
      body: formatSpaceFlowFeedBody(fact),
      appMetadata: spaceFlowFeedAppMetadata(fact),
      terminal: true,
      unchanged: false,
      fact,
    };
  }

  const seeded = (input.initialItems ?? []).map(normalizeFeedItem);
  const deduped: SpaceFlowFeedItem[] = [];
  const seen = new Set<string>();
  for (const entry of [...existingItems, ...seeded]) {
    if (!entry.channelId || seen.has(entry.channelId)) continue;
    seen.add(entry.channelId);
    deduped.push(entry);
    if (deduped.length >= SPACE_FLOW_FEED_MAX_ITEMS) break;
  }
  const fact: SpaceFlowFeedFact = {
    version: 1,
    spaceId: input.spaceId,
    scope: "open",
    updatedAt: previous?.updatedAt ?? input.at,
    ...(deduped[0] ? { latest: { ...deduped[0] } } : {}),
    items: deduped,
  };
  const unchanged = Boolean(
    previous
    && previous.items.length === fact.items.length
    && previous.items.every((entry, idx) =>
      entry.channelId === fact.items[idx]?.channelId
      && entry.name === fact.items[idx]?.name
      && (entry.summary ?? "") === (fact.items[idx]?.summary ?? ""),
    ),
  );
  return {
    body: formatSpaceFlowFeedBody(fact),
    appMetadata: spaceFlowFeedAppMetadata(fact),
    terminal: fact.items.length > 0 && !unchanged,
    unchanged,
    fact,
  };
}
