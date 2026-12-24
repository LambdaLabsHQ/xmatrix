"use client";

import {
  channelPresenceInstances,
  connectorReceiptPreview,
  type ChannelSnapshot,
  type LiveChannel,
  type OnboardingLocale,
} from "@xmatrix/protocol";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { channelPreviewModel } from "./inline-preview-markdown";
import { InlineRowPreview } from "./inline-row-preview";

const ACTIVE_AGENT_STATUSES = new Set(["working", "thinking", "running", "tool", "writing", "editing"]);

/**
 * Live-document attention line for a Channel sidebar row: prioritizes active
 * evaluating Agents and pending Redex attention over stale chat-tail text.
 */
export function channelLiveAttentionSummary(
  channel: ChannelSnapshot | LiveChannel,
  locale: OnboardingLocale = "en",
): string | undefined {
  const pendingAttention = channel.attention?.unreadAttentionCount ?? 0;
  const instances = channel.presence && "instances" in channel.presence && channel.presence.instances instanceof Map
    ? channelPresenceInstances(channel.presence)
    : [];
  const workingNames = instances
    .filter((inst) => inst.status && ACTIVE_AGENT_STATUSES.has(inst.status.toLowerCase()))
    .map((inst) => (inst.channelInstanceId ? `${inst.agentName}:${inst.channelInstanceId}` : inst.agentName))
    .filter(Boolean);
  const workingPreview = workingNames.slice(0, 2).join(", ");
  if (pendingAttention > 0 && workingNames.length > 0) {
    return locale === "zh"
      ? `待处理 ${pendingAttention} 项 · ${workingPreview} 正在处理`
      : `${pendingAttention} pending · ${workingPreview} working`;
  }
  if (pendingAttention > 0) {
    return locale === "zh"
      ? `待处理 ${pendingAttention} 项`
      : `${pendingAttention} pending`;
  }
  if (workingNames.length > 0) {
    return locale === "zh"
      ? `${workingPreview} 正在工作…`
      : `${workingPreview} working…`;
  }
  return undefined;
}

/** The conversation holds a mention, reply or broadcast its reader has not dealt with. */
export function channelWaitsOnReader(channel: ChannelSnapshot | LiveChannel): boolean {
  return (channel.attention?.unreadAttentionCount ?? 0) > 0;
}

/**
 * A conversation that waits on the reader previews the message that waits,
 * who is waiting and on what, rather than whatever was said last.
 */
export function rowPreviewChannel<C extends ChannelSnapshot | LiveChannel>(channel: C): C {
  const waiting = channel.attention?.lastMessage;
  return channelWaitsOnReader(channel) && waiting && waiting.messageId === channel.attention?.lastMessageId
    ? { ...channel, lastMessage: waiting }
    : channel;
}

export interface ChannelRowJumpTarget {
  readonly messageId: string;
  readonly sequence?: number;
  /** True for unread @mentions to preserve the `#doc:<id>` URL fragment contract. */
  readonly includeUrlHash: boolean;
}

/**
 * Resolves the exact document message that clicking a Flow list row should
 * locate so the landing position matches what the row's second line shows:
 *   1. Unread @mention waiting on the reader -> `attention.lastMessageId` (keeps `#doc:` hash).
 *   2. Any other pending attention waiting on the reader -> `attention.lastMessageId`.
 *   3. Live working-agent status line (when line 2 shows "<agent> 正在工作…" instead of
 *      a message preview) -> undefined, so the document opening anchor lands on the
 *      active working cursor.
 *   4. Standard message preview on line 2 -> `previewChannel.lastMessage.messageId`.
 */
export function resolveChannelRowJumpTarget(input: {
  readonly channel: ChannelSnapshot | LiveChannel;
  readonly hasUnreadMention: boolean;
}): ChannelRowJumpTarget | undefined {
  const { channel, hasUnreadMention } = input;
  const attention = channel.attention;
  const attentionMessageId = attention?.lastMessageId?.trim();
  if (hasUnreadMention && attentionMessageId) {
    return {
      messageId: attentionMessageId,
      sequence: attention?.lastMessageSequence ?? attention?.lastMessage?.sequence,
      includeUrlHash: true,
    };
  }
  if (channelWaitsOnReader(channel) && attentionMessageId) {
    return {
      messageId: attentionMessageId,
      sequence: attention?.lastMessageSequence ?? attention?.lastMessage?.sequence,
      includeUrlHash: false,
    };
  }
  const previewChannel = rowPreviewChannel(channel);
  if (channelLiveAttentionSummary(previewChannel)) {
    return undefined;
  }
  const last = previewChannel.lastMessage;
  const lastMessageId = last?.messageId?.trim();
  if (lastMessageId) {
    return {
      messageId: lastMessageId,
      sequence: last?.sequence,
      includeUrlHash: false,
    };
  }
  return undefined;
}

/** The conversation row's second line: live attention signals first, falling back to document preview. */
export function ChannelRowPreview({ channel }: { channel: ChannelSnapshot | LiveChannel }) {
  const locale = useReaderLocale();
  const liveSummary = channelLiveAttentionSummary(channel, locale);
  if (liveSummary) {
    return <span data-testid="channel-live-attention-summary" className="text-[length:inherit]! leading-[inherit]! text-foreground/75">{liveSummary}</span>;
  }
  const model = channelPreviewModel(channel);
  if (model.kind === "plain") return <InlineRowPreview text={model.text} />;
  return (
    <>
      {model.label}: <InlineRowPreview text={(channel.lastMessage?.from.kind === "app"
        && connectorReceiptPreview(model.body)) || model.body} />
    </>
  );
}
