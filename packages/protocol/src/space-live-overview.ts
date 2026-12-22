import {
  extractLiveOverviewDigest as mbtExtractLiveOverviewDigest,
  extractLiveOverviewDocumentBlocks as mbtExtractLiveOverviewDocumentBlocks,
  isLiveOverviewChannel as mbtIsLiveOverviewChannel,
  type RawLiveOverviewSourceBlock,
} from "#mbt/markdown_ast";
import { isQuietMessage } from "./block-fold.js";
import type { PageBriefingTone } from "./pages.js";
import { isSpaceLiveSourceMetadata } from "./space-flow-subscription.js";

/** Marker in `channel.metadata.createdBy` for a Space's managed Live Overview Flow. */
export const LIVE_OVERVIEW_CHANNEL_CREATED_BY = "xmatrix-live-overview" as const;
export const LIVE_OVERVIEW_CHANNEL_TITLE = "Live Overview" as const;
export const LIVE_OVERVIEW_CHANNEL_ID_METADATA_KEY = "liveOverviewChannelId" as const;

/** True when a channel is a Space's managed or bound Live Overview Flow. */
export function isLiveOverviewChannel(
  channel: { readonly id?: string | null; readonly metadata?: Record<string, unknown> | null } | null | undefined,
  spaceMetadata?: Record<string, unknown> | null,
): boolean {
  const createdBy = typeof channel?.metadata?.createdBy === "string" ? channel.metadata.createdBy : "";
  const boundId = typeof spaceMetadata?.[LIVE_OVERVIEW_CHANNEL_ID_METADATA_KEY] === "string"
    ? spaceMetadata[LIVE_OVERVIEW_CHANNEL_ID_METADATA_KEY]
    : "";
  return mbtIsLiveOverviewChannel(Boolean(channel), channel?.id ?? "", createdBy, boundId);
}

/**
 * True when a Flow timeline belongs to a Live Overview channel (managed, Space-bound,
 * or carrying persisted Space live-source blocks such as `space:flows` / `space:pages`).
 */
export function isLiveOverviewTimeline(
  channel: { readonly id?: string | null; readonly metadata?: Record<string, unknown> | null } | null | undefined,
  spaceMetadata: Record<string, unknown> | null | undefined,
  messages: ReadonlyArray<{ readonly metadata?: Record<string, unknown> | null }>,
): boolean {
  if (isLiveOverviewChannel(channel, spaceMetadata)) return true;
  return messages.some((message) => isSpaceLiveSourceMetadata(message.metadata));
}

export interface LiveOverviewDigestItem {
  readonly topic: string;
  readonly tone: PageBriefingTone;
  readonly figures: readonly string[];
  readonly body: string;
  readonly channelIds: readonly string[];
  readonly pageIds: readonly string[];
}

export interface LiveOverviewDigestCall {
  readonly title: string;
  readonly text: string;
  readonly channelId?: string;
}

export interface LiveOverviewDigest {
  readonly lead: string | null;
  readonly items: readonly LiveOverviewDigestItem[];
  readonly topCall: LiveOverviewDigestCall | null;
  readonly updatedAt: string;
}

export interface PersonalRestrictedOverviewFlow {
  readonly channelId: string;
  readonly name: string;
  readonly summary: string | null;
  readonly updatedAt: string;
}

export interface PersonalRestrictedOverviewPage {
  readonly pageId: string;
  readonly title: string;
  readonly summary: string | null;
  readonly updatedAt: string;
  readonly headRevision: number;
}

export interface LiveOverviewDocumentBlock {
  readonly messageId: string;
  readonly body: string;
  readonly updatedAt: string;
}

export interface SpaceLiveOverviewRead {
  readonly enabled: boolean;
  readonly channelId: string | null;
  readonly channelName: string | null;
  readonly channelExists: boolean;
  readonly activeAgentCount: number;
  readonly rulesPageId: string | null;
  readonly rulesPageTitle: string | null;
  readonly baselinePrompt: string;
  readonly canManage: boolean;
  readonly digest: LiveOverviewDigest | null;
  readonly blocks: readonly LiveOverviewDocumentBlock[];
  readonly personalRestricted: {
    readonly flows: readonly PersonalRestrictedOverviewFlow[];
    readonly pages: readonly PersonalRestrictedOverviewPage[];
  };
}

export interface LiveOverviewSourceBlock {
  readonly messageId?: string;
  readonly body: string;
  readonly metadata?: Record<string, unknown> | null;
  readonly sentAt?: string;
  readonly editedAt?: string;
  readonly recalledAt?: string | null;
  readonly parentMessageId?: string | null;
  readonly senderKind?: string;
}

function toRawSourceBlocks(blocks: readonly LiveOverviewSourceBlock[]): RawLiveOverviewSourceBlock[] {
  return blocks.map((block) => {
    const candidateAt = block.editedAt ?? block.sentAt;
    const parsedMs = candidateAt ? Date.parse(candidateAt) : Number.NaN;
    const hasTs = Number.isFinite(parsedMs);
    return {
      message_id: block.messageId ?? "",
      body: block.body ?? "",
      is_quiet: Boolean(block.metadata && isQuietMessage(block.metadata)),
      has_sent_at: block.sentAt !== undefined,
      sent_at: block.sentAt ?? "",
      has_edited_at: block.editedAt !== undefined,
      edited_at: block.editedAt ?? "",
      has_recalled_at: Boolean(block.recalledAt),
      has_parent_message_id: Boolean(block.parentMessageId),
      sender_kind: block.senderKind ?? "",
      has_timestamp_ms: hasTs,
      timestamp_ms: hasTs ? parsedMs : 0,
    };
  });
}

/** Projects top-level non-quiet Live Overview document blocks for direct rendering in Hybrid Overview. */
export function extractLiveOverviewDocumentBlocks(
  blocks: readonly LiveOverviewSourceBlock[],
  fallbackUpdatedAt?: string,
): LiveOverviewDocumentBlock[] {
  return mbtExtractLiveOverviewDocumentBlocks(toRawSourceBlocks(blocks), fallbackUpdatedAt ?? "").map((b) => ({
    messageId: b.message_id,
    body: b.body,
    updatedAt: b.updated_at,
  }));
}

/**
 * Pure deterministic extractor that projects a Live Overview Flow's top-level
 * live document blocks into a compact `LiveOverviewDigest` for mobile headers
 * (`PhoneOverviewEntry`) and compact previews without any extra LLM call.
 */
export function extractLiveOverviewDigest(
  blocks: readonly LiveOverviewSourceBlock[],
  fallbackUpdatedAt?: string,
): LiveOverviewDigest | null {
  const res = mbtExtractLiveOverviewDigest(toRawSourceBlocks(blocks), fallbackUpdatedAt ?? "");
  if (!res) return null;
  return {
    lead: res.lead ?? null,
    items: res.items.map((item) => ({
      topic: item.topic,
      tone: item.tone as PageBriefingTone,
      figures: item.figures,
      body: item.body,
      channelIds: item.channel_ids,
      pageIds: item.page_ids,
    })),
    topCall: res.top_call
      ? {
          title: res.top_call.title,
          text: res.top_call.text,
          ...(res.top_call.channel_id !== undefined ? { channelId: res.top_call.channel_id } : {}),
        }
      : null,
    updatedAt: res.updated_at || new Date().toISOString(),
  };
}
