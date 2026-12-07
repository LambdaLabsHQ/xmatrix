import type { ChannelSnapshot } from "@xmatrix/protocol";

/** Default count of quiet recent Flows kept visible before folding older quiet Flows. */
export const DEFAULT_FLOW_RECENT_VISIBLE = 5;

export interface FlowSidebarPartitionInput {
  readonly channels: readonly ChannelSnapshot[];
  readonly pinnedChannelIds: ReadonlySet<string>;
  readonly selectedChannelId: string | null;
  readonly unreadByChannelId?: ReadonlyMap<string, number>;
  readonly activeAgentChannelIds?: ReadonlySet<string>;
  readonly expanded: boolean;
  readonly maxRecentQuiet?: number;
}

export interface FlowSidebarPartitionResult {
  readonly visibleChannels: readonly ChannelSnapshot[];
  readonly foldedCount: number;
}

/**
 * Partitions desktop Flow rows so active work stays immediately visible above the
 * unified Memory tree while older settled Flows fade quietly behind an expandable
 * toggle (preventing sidebar channel explosion).
 *
 * Always visible in order:
 *   1. Needs you (`channelWaitsOnReader`)
 *   2. Pinned Flows
 *   3. Flows with unread messages, live online Agents, or the currently open Flow
 *   4. Up to `maxRecentQuiet` (default 5) additional recent quiet Flows
 */
export function partitionFlowSidebarChannels(
  input: FlowSidebarPartitionInput,
): FlowSidebarPartitionResult {
  const {
    channels,
    pinnedChannelIds,
    selectedChannelId,
    unreadByChannelId,
    activeAgentChannelIds,
    expanded,
    maxRecentQuiet = DEFAULT_FLOW_RECENT_VISIBLE,
  } = input;

  if (expanded || channels.length === 0) {
    return { visibleChannels: channels, foldedCount: 0 };
  }

  const visible: ChannelSnapshot[] = [];
  let quietShown = 0;
  let foldedCount = 0;

  for (const channel of channels) {
    const isUrgentOrActive =
      (channel.attention?.unreadAttentionCount ?? 0) > 0
      || pinnedChannelIds.has(channel.id)
      || channel.id === selectedChannelId
      || (unreadByChannelId?.get(channel.id) ?? 0) > 0
      || Boolean(activeAgentChannelIds?.has(channel.id));

    if (isUrgentOrActive) {
      visible.push(channel);
      continue;
    }

    if (quietShown < maxRecentQuiet) {
      visible.push(channel);
      quietShown += 1;
    } else {
      foldedCount += 1;
    }
  }

  return { visibleChannels: visible, foldedCount };
}
