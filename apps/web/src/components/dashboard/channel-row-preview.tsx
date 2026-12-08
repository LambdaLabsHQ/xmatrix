"use client";

import { channelPresenceInstances, connectorReceiptPreview, type ChannelSnapshot, type LiveChannel } from "@xmatrix/protocol";
import { channelPreviewModel } from "./inline-preview-markdown";
import { InlineRowPreview } from "./inline-row-preview";

const ACTIVE_AGENT_STATUSES = new Set(["working", "thinking", "running", "tool", "writing", "editing"]);

/**
 * Live-document attention line for a Channel sidebar row: prioritizes active
 * evaluating Agents and pending Redex attention over stale chat-tail text.
 */
export function channelLiveAttentionSummary(channel: ChannelSnapshot | LiveChannel): string | undefined {
  const pendingAttention = channel.attention?.unreadAttentionCount ?? 0;
  const instances = channel.presence && "instances" in channel.presence && channel.presence.instances instanceof Map
    ? channelPresenceInstances(channel.presence)
    : [];
  const workingNames = instances
    .filter((inst) => inst.status && ACTIVE_AGENT_STATUSES.has(inst.status.toLowerCase()))
    .map((inst) => (inst.channelInstanceId ? `${inst.agentName}:${inst.channelInstanceId}` : inst.agentName))
    .filter(Boolean);
  if (pendingAttention > 0 && workingNames.length > 0) {
    return `待处理 ${pendingAttention} 项 · ${workingNames.slice(0, 2).join(", ")} 正在处理`;
  }
  if (pendingAttention > 0) {
    return `待处理 ${pendingAttention} 项`;
  }
  if (workingNames.length > 0) {
    return `${workingNames.slice(0, 2).join(", ")} 正在工作…`;
  }
  return undefined;
}

/** The conversation row's second line: live attention signals first, falling back to document preview. */
export function ChannelRowPreview({ channel }: { channel: ChannelSnapshot | LiveChannel }) {
  const liveSummary = channelLiveAttentionSummary(channel);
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
