/**
 * Space-wide real-time live source subscriptions (`space:flows` and `space:pages`).
 *
 * A Flow can subscribe to settled open-Flow catalog changes (`space:flows`) and
 * open Memory Page summary/result updates (`space:pages`) in its own Space.
 * Both render as single-line folded & human-quiet source blocks and share pure
 * persisted wake-coalescing (`lastWokeAt` / `pendingWakeSince`) so bursts update
 * the block in place immediately for humans while waking resident Agents at most
 * once per cooldown window (urgent page `problem` results wake immediately).
 */

import {
  BLOCK_FOLD_METADATA_KEY,
  BLOCK_QUIET_METADATA_KEY,
  type BlockFold,
} from "./block-fold.js";
import { PAGE_RESULT_KINDS, type PageResultKind } from "./pages.js";

export const SPACE_FLOW_FEED_METADATA_KEY = "xmatrixSpaceFlowFeed" as const;
export const SPACE_PAGE_FEED_METADATA_KEY = "xmatrixSpacePageFeed" as const;
const SPACE_FLOW_FEED_MESSAGE_PREFIX = "app:xmatrix:source:space-flows:" as const;
const SPACE_PAGE_FEED_MESSAGE_PREFIX = "app:xmatrix:source:space-pages:" as const;
const LEGACY_SPACE_FLOW_FEED_MESSAGE_PREFIX = "app:xmatrix:space-flows:" as const;
export const SPACE_FLOW_FEED_MAX_ITEMS = 12;
export const SPACE_FLOW_MAX_SUBSCRIBERS = 5;
export const SPACE_PAGE_FEED_MAX_ITEMS = 12;
export const SPACE_PAGE_MAX_SUBSCRIBERS = 5;
/** Default minimum interval between non-urgent Agent wakes for a Space live source. */
export const SPACE_FEED_WAKE_COOLDOWN_MS = 3 * 60_000;

export type SpaceFlowFeedEventKind = "created" | "summary" | "renamed";

export interface SpaceFlowFeedItem {
  channelId: string;
  name: string;
  summary?: string;
  kind: SpaceFlowFeedEventKind;
  at: string;
}

export interface SpaceFeedWakeMeta {
  lastWokeAt?: string;
  pendingWakeSince?: string;
}

export interface SpaceFlowFeedFact extends SpaceFeedWakeMeta {
  version: 1;
  spaceId: string;
  scope: "open";
  updatedAt: string;
  latest?: SpaceFlowFeedItem;
  items: SpaceFlowFeedItem[];
}

export interface SpacePageFeedItem {
  pageId: string;
  title: string;
  revision: number;
  summary?: string;
  resultKind?: PageResultKind;
  resultText?: string;
  blockId?: string;
  blockTitle?: string;
  at: string;
}

export interface SpacePageFeedFact extends SpaceFeedWakeMeta {
  version: 1;
  spaceId: string;
  scope: "open";
  updatedAt: string;
  latest?: SpacePageFeedItem;
  items: SpacePageFeedItem[];
}

export function spaceFlowFeedMessageId(channelId: string): string {
  return `${SPACE_FLOW_FEED_MESSAGE_PREFIX}${channelId.trim()}`;
}

export function spacePageFeedMessageId(channelId: string): string {
  return `${SPACE_PAGE_FEED_MESSAGE_PREFIX}${channelId.trim()}`;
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

function isoField(candidate: unknown): string | undefined {
  return typeof candidate === "string" && candidate.trim() ? candidate.trim() : undefined;
}

function wakeCooldownElapsed(lastWokeAt: string | undefined, at: string, cooldownMs: number): boolean {
  const effectiveCooldown = Number.isFinite(cooldownMs) && cooldownMs > 0 ? cooldownMs : 0;
  if (effectiveCooldown === 0 || !lastWokeAt) return true;
  const lastMs = Date.parse(lastWokeAt);
  const nowMs = Date.parse(at);
  if (!Number.isFinite(lastMs) || !Number.isFinite(nowMs)) return true;
  return nowMs - lastMs >= effectiveCooldown;
}

/**
 * Pure persisted wake-coalescing decision shared by `space:flows` and `space:pages`.
 * Urgent updates or updates after the cooldown wake immediately; routine updates
 * inside the cooldown persist `pendingWakeSince` for the scheduled minute flush.
 */
export function decideSpaceFeedWake(input: {
  previousLastWokeAt?: string;
  previousPendingWakeSince?: string;
  at: string;
  urgent: boolean;
  cooldownMs: number;
}): { terminal: boolean; lastWokeAt?: string; pendingWakeSince?: string } {
  if (input.urgent || wakeCooldownElapsed(input.previousLastWokeAt, input.at, input.cooldownMs)) {
    return { terminal: true, lastWokeAt: input.at };
  }
  return {
    terminal: false,
    ...(input.previousLastWokeAt ? { lastWokeAt: input.previousLastWokeAt } : {}),
    pendingWakeSince: input.previousPendingWakeSince ?? input.at,
  };
}

function parseWakeMeta(raw: Record<string, unknown>): SpaceFeedWakeMeta {
  const lastWokeAt = isoField(raw.lastWokeAt);
  const pendingWakeSince = isoField(raw.pendingWakeSince);
  return {
    ...(lastWokeAt ? { lastWokeAt } : {}),
    ...(pendingWakeSince ? { pendingWakeSince } : {}),
  };
}

function parseSpaceFlowFeedItem(value: unknown): SpaceFlowFeedItem | undefined {
  const raw = plainObject(value);
  if (!raw) return undefined;
  const channelId = compactFieldText(raw.channelId, 200);
  const name = compactFieldText(raw.name, 200);
  const at = isoField(raw.at);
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

function buildSpacePageFeedItem(fields: {
  pageId: string;
  title: string;
  revision: number;
  summary?: unknown;
  resultKind?: unknown;
  resultText?: unknown;
  blockId?: unknown;
  blockTitle?: unknown;
  at: string;
}): SpacePageFeedItem {
  const summary = compactFieldText(fields.summary, 400);
  const resultKind = typeof fields.resultKind === "string" && PAGE_RESULT_KINDS.includes(fields.resultKind as PageResultKind)
    ? fields.resultKind as PageResultKind
    : undefined;
  const resultText = compactFieldText(fields.resultText, 260);
  const blockId = compactFieldText(fields.blockId, 200);
  const blockTitle = compactFieldText(fields.blockTitle, 200);
  return {
    pageId: fields.pageId,
    title: fields.title,
    revision: fields.revision,
    ...(summary ? { summary } : {}),
    ...(resultKind ? { resultKind } : {}),
    ...(resultText ? { resultText } : {}),
    ...(blockId ? { blockId } : {}),
    ...(blockTitle ? { blockTitle } : {}),
    at: fields.at,
  };
}

function parseSpacePageFeedItem(value: unknown): SpacePageFeedItem | undefined {
  const raw = plainObject(value);
  if (!raw) return undefined;
  const pageId = compactFieldText(raw.pageId, 200);
  const title = compactFieldText(raw.title, 200);
  const revision = typeof raw.revision === "number" && Number.isSafeInteger(raw.revision) && raw.revision >= 1
    ? raw.revision
    : undefined;
  const at = isoField(raw.at);
  if (!pageId || !title || !revision || !at) return undefined;
  return buildSpacePageFeedItem({
    pageId,
    title,
    revision,
    summary: raw.summary,
    resultKind: raw.resultKind,
    resultText: raw.resultText,
    blockId: raw.blockId,
    blockTitle: raw.blockTitle,
    at,
  });
}

function parseSpaceFeedFact<TItem>(
  metadata: unknown,
  metadataKey: string,
  parseItem: (value: unknown) => TItem | undefined,
  maxItems: number,
): (SpaceFeedWakeMeta & { version: 1; spaceId: string; scope: "open"; updatedAt: string; latest?: TItem; items: TItem[] }) | undefined {
  const root = plainObject(metadata);
  const raw = plainObject(root?.[metadataKey]);
  if (!raw || raw.version !== 1 || raw.scope !== "open") return undefined;
  const spaceId = compactFieldText(raw.spaceId, 200);
  const updatedAt = isoField(raw.updatedAt);
  if (!spaceId || !updatedAt) return undefined;
  const items = Array.isArray(raw.items)
    ? raw.items.map(parseItem).filter((item): item is TItem => item !== undefined).slice(0, maxItems)
    : [];
  const latest = parseItem(raw.latest) ?? (items[0] ? { ...items[0] } : undefined);
  return {
    version: 1,
    spaceId,
    scope: "open",
    updatedAt,
    ...parseWakeMeta(raw),
    ...(latest ? { latest } : {}),
    items,
  };
}

export function spaceFlowFeedFactOf(metadata: unknown): SpaceFlowFeedFact | undefined {
  return parseSpaceFeedFact(metadata, SPACE_FLOW_FEED_METADATA_KEY, parseSpaceFlowFeedItem, SPACE_FLOW_FEED_MAX_ITEMS);
}

export function spacePageFeedFactOf(metadata: unknown): SpacePageFeedFact | undefined {
  return parseSpaceFeedFact(metadata, SPACE_PAGE_FEED_METADATA_KEY, parseSpacePageFeedItem, SPACE_PAGE_FEED_MAX_ITEMS);
}

/** True when a message carries any persisted Space live-source metadata (`space:flows` or `space:pages`). */
export function isSpaceLiveSourceMetadata(metadata: unknown): boolean {
  return spaceFlowFeedFactOf(metadata) !== undefined || spacePageFeedFactOf(metadata) !== undefined;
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

function normalizePageFeedItem(item: SpacePageFeedItem): SpacePageFeedItem {
  return buildSpacePageFeedItem({
    ...item,
    pageId: item.pageId.trim(),
    title: compactFieldText(item.title, 200) ?? item.pageId.trim(),
  });
}

function formatSpaceFlowFeedLine(item: SpaceFlowFeedItem): string {
  const label = `channel:${item.channelId}（${item.name}）`;
  if (item.summary) return `${label} — ${item.summary}`;
  return item.kind === "created" ? `${label}（新建 Flow）` : label;
}

function formatSpacePageFeedLine(item: SpacePageFeedItem): string {
  const ref = item.blockId ? `page:${item.pageId}#${item.blockId}` : `page:${item.pageId}`;
  const heading = item.blockTitle ? `${item.title} › ${item.blockTitle}` : item.title;
  const label = `${ref}（${heading} · r${item.revision}）`;
  const tag = item.resultKind ? `[${item.resultKind}] ` : "";
  const detail = item.resultText ?? item.summary;
  return detail ? `${label} — ${tag}${detail}` : label;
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

export function spacePageFeedBlockFold(fact: SpacePageFeedFact): BlockFold {
  const latest = fact.latest ?? fact.items[0];
  if (!latest) {
    return {
      defaultCollapsed: true,
      kind: "source",
      summary: "Space Pages · 实时监听公开 Memory 动态（暂无更新）",
      updatedAt: fact.updatedAt,
    };
  }
  const detail = latest.resultText
    ? `${latest.title} — ${latest.resultKind ? `[${latest.resultKind}] ` : ""}${latest.resultText}`
    : latest.summary
      ? `${latest.title} — ${latest.summary}`
      : latest.title;
  const rawSummary = `Space Pages · ${detail}（${fact.items.length} 条动态）`;
  const summary = compactFieldText(rawSummary, 160) ?? "Space Pages · 实时动态源";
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

function spacePageFeedAppMetadata(fact: SpacePageFeedFact): Record<string, unknown> {
  return {
    [SPACE_PAGE_FEED_METADATA_KEY]: fact,
    [BLOCK_FOLD_METADATA_KEY]: spacePageFeedBlockFold(fact),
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

export function formatSpacePageFeedBody(fact: SpacePageFeedFact): string {
  if (fact.items.length === 0) {
    return "Space Pages 实时推送已开启（监听本 Space 所有公开 Memory 页面的摘要与结果更新）。";
  }
  const latest = fact.latest ?? fact.items[0]!;
  const header = `Space Pages 实时推送 · 最新：${formatSpacePageFeedLine(latest)}`;
  const lines = fact.items.map((item) => `- ${formatSpacePageFeedLine(item)}`);
  return [header, ...lines].join("\n");
}

function dedupeItems<T>(existing: readonly T[], seeded: readonly T[], keyOf: (item: T) => string, max: number): T[] {
  const deduped: T[] = [];
  const seen = new Set<string>();
  for (const entry of [...existing, ...seeded]) {
    const key = keyOf(entry);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(entry);
    if (deduped.length >= max) break;
  }
  return deduped;
}

function flushFeedFact<TFact extends SpaceFeedWakeMeta & { items: readonly unknown[] }>(
  previous: TFact | undefined,
  input: { at: string; cooldownMs?: number },
  formatBody: (fact: TFact) => string,
  buildMetadata: (fact: TFact) => Record<string, unknown>,
): {
  body: string;
  appMetadata: Record<string, unknown>;
  terminal: boolean;
  unchanged: boolean;
  fact?: TFact;
} {
  if (!previous || !previous.pendingWakeSince) {
    return {
      body: previous ? formatBody(previous) : "",
      appMetadata: previous ? buildMetadata(previous) : {},
      terminal: false,
      unchanged: true,
      ...(previous ? { fact: previous } : {}),
    };
  }
  const cooldownMs = input.cooldownMs ?? SPACE_FEED_WAKE_COOLDOWN_MS;
  if (!wakeCooldownElapsed(previous.lastWokeAt, input.at, cooldownMs)) {
    return {
      body: formatBody(previous),
      appMetadata: buildMetadata(previous),
      terminal: false,
      unchanged: true,
      fact: previous,
    };
  }
  const { pendingWakeSince: _cleared, ...rest } = previous;
  const flushed = { ...rest, lastWokeAt: input.at } as TFact;
  return {
    body: formatBody(flushed),
    appMetadata: buildMetadata(flushed),
    terminal: flushed.items.length > 0,
    unchanged: false,
    fact: flushed,
  };
}

interface SpaceFeedMergeSpec<TItem, TFact extends SpaceFeedWakeMeta & { version: 1; spaceId: string; scope: "open"; updatedAt: string; latest?: TItem; items: TItem[] }> {
  readonly parseFact: (metadata: Record<string, unknown> | undefined) => TFact | undefined;
  readonly normalizeItem: (item: TItem) => TItem;
  readonly keyOf: (item: TItem) => string;
  readonly sameIncoming: (prior: TItem, incoming: TItem) => boolean;
  readonly sameSnapshotEntry: (prior: TItem, next: TItem | undefined) => boolean;
  readonly isUrgent: (incoming: TItem, explicitUrgent: boolean) => boolean;
  readonly maxItems: number;
  readonly formatBody: (fact: TFact) => string;
  readonly buildMetadata: (fact: TFact) => Record<string, unknown>;
}

function mergeGenericSpaceFeedFact<
  TItem,
  TFact extends SpaceFeedWakeMeta & { version: 1; spaceId: string; scope: "open"; updatedAt: string; latest?: TItem; items: TItem[] },
>(
  existingMetadata: Record<string, unknown> | undefined,
  input: {
    spaceId: string;
    at: string;
    item?: TItem;
    initialItems?: readonly TItem[];
    cooldownMs?: number;
    urgent?: boolean;
  },
  spec: SpaceFeedMergeSpec<TItem, TFact>,
): {
  body: string;
  appMetadata: Record<string, unknown>;
  terminal: boolean;
  unchanged: boolean;
  fact: TFact;
} {
  const previous = spec.parseFact(existingMetadata);
  const existingItems = previous?.items ?? [];

  if (input.item) {
    const incoming = spec.normalizeItem(input.item);
    const incomingKey = spec.keyOf(incoming);
    const prior = existingItems.find((entry) => spec.keyOf(entry) === incomingKey);
    if (prior && previous && spec.sameIncoming(prior, incoming)) {
      return {
        body: spec.formatBody(previous),
        appMetadata: spec.buildMetadata(previous),
        terminal: false,
        unchanged: true,
        fact: previous,
      };
    }
    const mergedItems = [
      incoming,
      ...existingItems.filter((entry) => spec.keyOf(entry) !== incomingKey),
    ].slice(0, spec.maxItems);
    const wake = decideSpaceFeedWake({
      previousLastWokeAt: previous?.lastWokeAt,
      previousPendingWakeSince: previous?.pendingWakeSince,
      at: input.at,
      urgent: spec.isUrgent(incoming, Boolean(input.urgent)),
      cooldownMs: input.cooldownMs ?? SPACE_FEED_WAKE_COOLDOWN_MS,
    });
    const fact = {
      version: 1,
      spaceId: input.spaceId,
      scope: "open",
      updatedAt: input.at,
      ...(wake.lastWokeAt ? { lastWokeAt: wake.lastWokeAt } : {}),
      ...(wake.pendingWakeSince ? { pendingWakeSince: wake.pendingWakeSince } : {}),
      latest: { ...incoming },
      items: mergedItems,
    } as TFact;
    return {
      body: spec.formatBody(fact),
      appMetadata: spec.buildMetadata(fact),
      terminal: wake.terminal,
      unchanged: false,
      fact,
    };
  }

  const deduped = dedupeItems(
    existingItems,
    (input.initialItems ?? []).map(spec.normalizeItem),
    spec.keyOf,
    spec.maxItems,
  );
  const unchanged = Boolean(
    previous
    && previous.items.length === deduped.length
    && previous.items.every((entry, idx) => spec.sameSnapshotEntry(entry, deduped[idx])),
  );
  const terminal = deduped.length > 0 && !unchanged;
  const lastWokeAt = terminal ? input.at : previous?.lastWokeAt;
  const pendingWakeSince = terminal ? undefined : previous?.pendingWakeSince;
  const fact = {
    version: 1,
    spaceId: input.spaceId,
    scope: "open",
    updatedAt: previous?.updatedAt ?? input.at,
    ...(lastWokeAt ? { lastWokeAt } : {}),
    ...(pendingWakeSince ? { pendingWakeSince } : {}),
    ...(deduped[0] ? { latest: { ...deduped[0] } } : {}),
    items: deduped,
  } as TFact;
  return {
    body: spec.formatBody(fact),
    appMetadata: spec.buildMetadata(fact),
    terminal,
    unchanged,
    fact,
  };
}

export function mergeSpaceFlowFeedFact(
  existingMetadata: Record<string, unknown> | undefined,
  input: {
    spaceId: string;
    at: string;
    item?: SpaceFlowFeedItem;
    initialItems?: readonly SpaceFlowFeedItem[];
    cooldownMs?: number;
    urgent?: boolean;
  },
) {
  return mergeGenericSpaceFeedFact(existingMetadata, input, {
    parseFact: spaceFlowFeedFactOf,
    normalizeItem: normalizeFeedItem,
    keyOf: (entry) => entry.channelId,
    sameIncoming: (prior, incoming) =>
      prior.name === incoming.name
      && (prior.summary ?? "") === (incoming.summary ?? "")
      && (prior.kind === incoming.kind || incoming.kind === "created"),
    sameSnapshotEntry: (prior, next) =>
      prior.channelId === next?.channelId
      && prior.name === next?.name
      && (prior.summary ?? "") === (next?.summary ?? ""),
    isUrgent: (_incoming, explicitUrgent) => explicitUrgent,
    maxItems: SPACE_FLOW_FEED_MAX_ITEMS,
    formatBody: formatSpaceFlowFeedBody,
    buildMetadata: spaceFlowFeedAppMetadata,
  });
}

function samePageFeedContent(prior: SpacePageFeedItem, next: SpacePageFeedItem | undefined): boolean {
  return Boolean(
    next
    && prior.pageId === next.pageId
    && prior.revision === next.revision
    && prior.title === next.title
    && (prior.summary ?? "") === (next.summary ?? "")
    && (prior.resultKind ?? "") === (next.resultKind ?? "")
    && (prior.resultText ?? "") === (next.resultText ?? ""),
  );
}

export function mergeSpacePageFeedFact(
  existingMetadata: Record<string, unknown> | undefined,
  input: {
    spaceId: string;
    at: string;
    item?: SpacePageFeedItem;
    initialItems?: readonly SpacePageFeedItem[];
    cooldownMs?: number;
    urgent?: boolean;
  },
) {
  return mergeGenericSpaceFeedFact(existingMetadata, input, {
    parseFact: spacePageFeedFactOf,
    normalizeItem: normalizePageFeedItem,
    keyOf: (entry) => entry.pageId,
    sameIncoming: samePageFeedContent,
    sameSnapshotEntry: samePageFeedContent,
    isUrgent: (incoming, explicitUrgent) => explicitUrgent || incoming.resultKind === "problem",
    maxItems: SPACE_PAGE_FEED_MAX_ITEMS,
    formatBody: formatSpacePageFeedBody,
    buildMetadata: spacePageFeedAppMetadata,
  });
}

/** Flushes a coalesced `space:flows` wake once the cooldown window has elapsed. */
export function flushSpaceFlowFeedPendingWake(
  existingMetadata: Record<string, unknown> | undefined,
  input: { at: string; cooldownMs?: number },
) {
  return flushFeedFact(
    spaceFlowFeedFactOf(existingMetadata),
    input,
    formatSpaceFlowFeedBody,
    spaceFlowFeedAppMetadata,
  );
}

/** Flushes a coalesced `space:pages` wake once the cooldown window has elapsed. */
export function flushSpacePageFeedPendingWake(
  existingMetadata: Record<string, unknown> | undefined,
  input: { at: string; cooldownMs?: number },
) {
  return flushFeedFact(
    spacePageFeedFactOf(existingMetadata),
    input,
    formatSpacePageFeedBody,
    spacePageFeedAppMetadata,
  );
}
