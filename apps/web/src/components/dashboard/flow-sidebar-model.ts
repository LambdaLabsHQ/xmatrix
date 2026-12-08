import {
  channelPresenceInstances,
  isLiveAgentStatus,
  isLiveChannel,
  type ChannelSnapshot,
} from "@xmatrix/protocol";

/** Default count of recent Flows kept visible before folding older Flows. */
export const DEFAULT_FLOW_RECENT_VISIBLE = 5;

/**
 * Maximum number of `Needs you` Flows kept visible on the collapsed desktop unified
 * sidebar before folding older waiting Flows behind "Earlier flows" (with an attention
 * indicator), ensuring the newest `Recent` Flows are never crowded out.
 */
export const DEFAULT_DESKTOP_FLOW_MAX_NEEDS_YOU = 3;

export interface FlowSidebarPartitionInput {
  readonly channels: readonly ChannelSnapshot[];
  readonly pinnedChannelIds: ReadonlySet<string>;
  readonly selectedChannelId: string | null;
  readonly unreadByChannelId?: ReadonlyMap<string, number>;
  readonly activeAgentChannelIds?: ReadonlySet<string>;
  readonly expanded: boolean;
  readonly maxRecentQuiet?: number;
  /**
   * When true (unified desktop sidebar), sorts by recency first and guarantees the
   * top `maxRecentQuiet` newest Flows always stay visible instead of letting older
   * unread or waiting Flows crowd out newly active Flows.
   */
  readonly recencyFirstDesktop?: boolean;
  readonly maxNeedsYou?: number;
}

export interface FlowSidebarPartitionResult {
  readonly visibleChannels: readonly ChannelSnapshot[];
  readonly foldedCount: number;
  readonly foldedAttentionCount: number;
  readonly foldedUnreadCount: number;
}

function channelActivityMs(channel: ChannelSnapshot): number {
  const candidates = [
    Date.parse(channel.lastMessage?.sentAt ?? ""),
    Date.parse(channel.updatedAt ?? ""),
    Date.parse(channel.createdAt ?? ""),
  ];
  let best = 0;
  for (const ts of candidates) {
    if (Number.isFinite(ts) && ts > best) best = ts;
  }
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
 * Partitions Flow rows so the newest and actively working Flows always stay visible
 * while older settled or stale-unread Flows fold quietly behind "Earlier flows".
 *
 * On desktop (`recencyFirstDesktop: true`), channels are ranked strictly by latest
 * activity BEFORE folding so newly active Flows always appear at the top and can
 * never be starved out by older `Needs you` or older unread Flows.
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
    recencyFirstDesktop = false,
    maxNeedsYou = DEFAULT_DESKTOP_FLOW_MAX_NEEDS_YOU,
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

  if (!recencyFirstDesktop) {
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
    // Rank every index strictly by most recent activity first (tie-breaking by input order)
    // BEFORE deciding what folds, so the newest Flows always stay at the top.
    const byRecency = channels
      .map((channel, index) => ({ channel, index, activityMs: channelActivityMs(channel) }))
      .sort((a, b) => b.activityMs - a.activityMs || a.index - b.index);

    // 1. Always keep the selected Flow, pinned Flows, and Flows with actively working Agents.
    for (const { channel, index } of byRecency) {
      if (
        channel.id === selectedChannelId
        || pinnedChannelIds.has(channel.id)
        || Boolean(activeAgentChannelIds?.has(channel.id))
      ) {
        kept.add(index);
      }
    }

    // 2. Keep the newest `Needs you` Flows (capped so stale waiting items never crowd out Recent).
    let needsYouShown = 0;
    for (const { channel, index } of byRecency) {
      if ((channel.attention?.unreadAttentionCount ?? 0) <= 0) continue;
      if (kept.has(index)) {
        needsYouShown += 1;
        continue;
      }
      if (needsYouShown < maxNeedsYou) {
        kept.add(index);
        needsYouShown += 1;
      }
    }

    // 3. Guarantee the newest non-waiting, non-pinned Recent Flows ALWAYS stay visible
    // (regardless of read/unread state — stale old unreads fold behind Earlier flows).
    let recentShown = 0;
    for (const { channel, index } of byRecency) {
      if (kept.has(index)) continue;
      if ((channel.attention?.unreadAttentionCount ?? 0) > 0) continue;
      if (recentShown >= maxRecentQuiet) break;
      kept.add(index);
      recentShown += 1;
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
