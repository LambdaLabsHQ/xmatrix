import {
  channelPresenceInstances,
  isLiveAgentStatus,
  isLiveChannel,
  type ChannelSnapshot,
} from "@xmatrix/protocol";

/** Default count of quiet recent Flows kept visible before folding older quiet Flows. */
export const DEFAULT_FLOW_RECENT_VISIBLE = 5;

/**
 * Default hard cap on total visible desktop Flows before folding extra Flows behind
 * "Earlier flows", so the unified Memory tree stays visible above the fold.
 */
export const DEFAULT_DESKTOP_FLOW_MAX_VISIBLE = 6;

export interface FlowSidebarPartitionInput {
  readonly channels: readonly ChannelSnapshot[];
  readonly pinnedChannelIds: ReadonlySet<string>;
  readonly selectedChannelId: string | null;
  readonly unreadByChannelId?: ReadonlyMap<string, number>;
  readonly activeAgentChannelIds?: ReadonlySet<string>;
  readonly expanded: boolean;
  readonly maxRecentQuiet?: number;
  /** Optional total visible row cap (used on the unified desktop sidebar). */
  readonly maxVisible?: number;
}

export interface FlowSidebarPartitionResult {
  readonly visibleChannels: readonly ChannelSnapshot[];
  readonly foldedCount: number;
  readonly foldedAttentionCount: number;
  readonly foldedUnreadCount: number;
}

/**
 * True only when a Flow currently has an Agent actively executing, waking, or
 * waiting on an active turn — NOT idle or sleeping resident instances from past work.
 */
export function channelHasActiveWorkingAgent(channel: ChannelSnapshot): boolean {
  if (!isLiveChannel(channel)) return false;
  for (const instance of channelPresenceInstances(channel.presence)) {
    if (instance.status === "busy") return true;
    if (instance.status === "offline" && instance.rest === "waking") return true;
    if (isLiveAgentStatus(instance.status)) {
      if (instance.runtimeState?.status === "running") return true;
      if (instance.runtimeState?.waiting) return true;
      if (instance.runtimeState?.issue?.kind === "retrying") return true;
    }
  }
  return false;
}

/**
 * Partitions Flow rows so active work stays immediately visible while older or
 * overflow Flows fold quietly behind an expandable "Earlier flows" toggle.
 *
 * Priority when bounded by `maxVisible` (always preserving list display order):
 *   1. Currently selected Flow
 *   2. Needs you (`unreadAttentionCount > 0`) & actively working Agents
 *   3. Pinned Flows & unread Flows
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
    maxVisible,
  } = input;

  if (expanded || channels.length === 0) {
    return {
      visibleChannels: channels,
      foldedCount: 0,
      foldedAttentionCount: 0,
      foldedUnreadCount: 0,
    };
  }

  const kept = new Set<number>();

  if (maxVisible === undefined) {
    let quietShown = 0;
    for (let index = 0; index < channels.length; index += 1) {
      const channel = channels[index]!;
      const isUrgentOrActive =
        (channel.attention?.unreadAttentionCount ?? 0) > 0
        || pinnedChannelIds.has(channel.id)
        || channel.id === selectedChannelId
        || (unreadByChannelId?.get(channel.id) ?? 0) > 0
        || Boolean(activeAgentChannelIds?.has(channel.id));

      if (isUrgentOrActive) {
        kept.add(index);
      } else if (quietShown < maxRecentQuiet) {
        kept.add(index);
        quietShown += 1;
      }
    }
  } else {
    const limit = Math.max(1, maxVisible);
    const selectedIndices: number[] = [];
    const tier1Indices: number[] = [];
    const tier2Indices: number[] = [];
    const quietIndices: number[] = [];

    for (let index = 0; index < channels.length; index += 1) {
      const channel = channels[index]!;
      if (channel.id === selectedChannelId) {
        selectedIndices.push(index);
      } else if (
        (channel.attention?.unreadAttentionCount ?? 0) > 0
        || Boolean(activeAgentChannelIds?.has(channel.id))
      ) {
        tier1Indices.push(index);
      } else if (
        pinnedChannelIds.has(channel.id)
        || (unreadByChannelId?.get(channel.id) ?? 0) > 0
      ) {
        tier2Indices.push(index);
      } else {
        quietIndices.push(index);
      }
    }

    for (const index of [...selectedIndices, ...tier1Indices, ...tier2Indices]) {
      if (kept.size >= limit) break;
      kept.add(index);
    }

    let quietShown = 0;
    for (const index of quietIndices) {
      if (kept.size >= limit || quietShown >= maxRecentQuiet) break;
      kept.add(index);
      quietShown += 1;
    }
  }

  const visible: ChannelSnapshot[] = [];
  let foldedCount = 0;
  let foldedAttentionCount = 0;
  let foldedUnreadCount = 0;

  for (let index = 0; index < channels.length; index += 1) {
    const channel = channels[index]!;
    if (kept.has(index)) {
      visible.push(channel);
      continue;
    }
    foldedCount += 1;
    if ((channel.attention?.unreadAttentionCount ?? 0) > 0) {
      foldedAttentionCount += 1;
    }
    if ((unreadByChannelId?.get(channel.id) ?? 0) > 0) {
      foldedUnreadCount += 1;
    }
  }

  return {
    visibleChannels: visible,
    foldedCount,
    foldedAttentionCount,
    foldedUnreadCount,
  };
}
