import {
  channelPresenceInstances,
  isLiveAgentStatus,
  isLiveChannel,
  type ChannelSnapshot,
} from "@xmatrix/protocol";

/** Default count of recent Flows kept visible before folding older Flows. */
export const DEFAULT_FLOW_RECENT_VISIBLE = 5;

/**
 * Maximum number of newest `Needs you` Flows pinned to the top of the unified desktop
 * Flow list; older waiting Flows stay visible below interleaved by latest activity so
 * stale waiting items never crowd out newly active Flows.
 */
export const DEFAULT_DESKTOP_FLOW_MAX_NEEDS_YOU = 3;

export interface UnifiedDesktopFlowOrderInput {
  readonly channels: readonly ChannelSnapshot[];
  readonly pinnedChannelIds: ReadonlySet<string>;
  readonly maxPinnedNeedsYou?: number;
}

export interface UnifiedDesktopFlowOrderResult {
  readonly orderedChannels: readonly ChannelSnapshot[];
  readonly waitingChannels: readonly ChannelSnapshot[];
  /**
   * Channel ID of the last pinned Flow in the pinned band when unpinned Flows
   * follow below it, so the unified list can draw an inset hairline boundary
   * between pinned Flows and the recency stream without extra virtual items.
   */
  readonly lastPinnedBoundaryChannelId: string | null;
}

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
  readonly foldedAttentionCount: number;
  readonly foldedUnreadCount: number;
}

const channelActivityMsCache = new WeakMap<ChannelSnapshot, number>();

function channelActivityMs(channel: ChannelSnapshot): number {
  const cached = channelActivityMsCache.get(channel);
  if (cached !== undefined) return cached;
  let best = 0;
  if (channel.lastMessage?.sentAt) {
    const ts = Date.parse(channel.lastMessage.sentAt);
    if (Number.isFinite(ts) && ts > best) best = ts;
  }
  if (channel.updatedAt) {
    const ts = Date.parse(channel.updatedAt);
    if (Number.isFinite(ts) && ts > best) best = ts;
  }
  if (channel.createdAt) {
    const ts = Date.parse(channel.createdAt);
    if (Number.isFinite(ts) && ts > best) best = ts;
  }
  channelActivityMsCache.set(channel, best);
  return best;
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
 * Orders every loaded Flow for the unified desktop sidebar in one continuous scrollable
 * list (no folded/All toggle):
 * 1. Up to `maxPinnedNeedsYou` (default 3) newest `Needs you` Flows at the top.
 * 2. Remaining pinned Flows in their pin order.
 * 3. All remaining Flows — including older `Needs you` beyond the top cap —
 *    interleaved strictly by latest activity descending.
 */
export function orderUnifiedDesktopFlowChannels(
  input: UnifiedDesktopFlowOrderInput,
): UnifiedDesktopFlowOrderResult {
  const {
    channels,
    pinnedChannelIds,
    maxPinnedNeedsYou = DEFAULT_DESKTOP_FLOW_MAX_NEEDS_YOU,
  } = input;

  if (channels.length === 0) {
    return { orderedChannels: [], waitingChannels: [], lastPinnedBoundaryChannelId: null };
  }

  let alreadyDescending = true;
  let prevActivityMs = Number.POSITIVE_INFINITY;
  const byRecency = new Array<{ channel: ChannelSnapshot; index: number; activityMs: number }>(channels.length);
  for (let index = 0; index < channels.length; index += 1) {
    const channel = channels[index]!;
    const activityMs = channelActivityMs(channel);
    if (activityMs > prevActivityMs) alreadyDescending = false;
    prevActivityMs = activityMs;
    byRecency[index] = { channel, index, activityMs };
  }
  if (!alreadyDescending) {
    byRecency.sort((a, b) => b.activityMs - a.activityMs || a.index - b.index);
  }

  const waitingChannels: ChannelSnapshot[] = [];
  const topNeedsYou: ChannelSnapshot[] = [];
  const placed = new Set<number>();

  for (const { channel, index } of byRecency) {
    if ((channel.attention?.unreadAttentionCount ?? 0) <= 0) continue;
    waitingChannels.push(channel);
    if (topNeedsYou.length < maxPinnedNeedsYou) {
      topNeedsYou.push(channel);
      placed.add(index);
    }
  }

  const pinned: ChannelSnapshot[] = [];
  for (let index = 0; index < channels.length; index += 1) {
    if (placed.has(index)) continue;
    const channel = channels[index]!;
    if (pinnedChannelIds.has(channel.id)) {
      pinned.push(channel);
      placed.add(index);
    }
  }

  const rest: ChannelSnapshot[] = [];
  for (const { channel, index } of byRecency) {
    if (placed.has(index)) continue;
    rest.push(channel);
  }

  const lastPinnedBoundaryChannelId =
    pinned.length > 0 && rest.length > 0
      ? pinned[pinned.length - 1]!.id
      : null;

  return {
    orderedChannels: [...topNeedsYou, ...pinned, ...rest],
    waitingChannels,
    lastPinnedBoundaryChannelId,
  };
}

/**
 * Partitions mobile Flow rows so active and recent Flows stay visible while older
 * quiet Flows fold behind "Earlier flows".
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
    return {
      visibleChannels: channels,
      foldedCount: 0,
      foldedAttentionCount: 0,
      foldedUnreadCount: 0,
    };
  }

  const kept = new Set<number>();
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
