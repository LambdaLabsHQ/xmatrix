import {
  presenceInstanceId,
  resolveBlockPlacementInMemory,
  resolveReplyPlacementIntent,
  type AgentInstancePresence,
  type BlockInsertMode,
  type BlockStreamPlacement,
  type ChannelMessage,
  type MessageSender,
  type PresenceInstanceId,
} from "@xmatrix/protocol";
import { compareHistoryOrder } from "./channel-history";
import type { BlockStreamNewRowRef } from "./channel-block-stream-store";
import type { LiveReplyRef } from "./instance-live-state";

/** Who a reply being written is from, as its Instance's presence names it. */
function senderOf(instance: AgentInstancePresence): MessageSender {
  return {
    kind: "agent", identityId: instance.id, label: instance.agentName, agentName: instance.agentName,
    userId: instance.registration.ownerUserId, email: instance.email ?? "", registration: instance.registration,
    instanceId: instance.id, instanceLabel: instance.label,
    ...(instance.channelInstanceId ? { channelInstanceId: instance.channelInstanceId } : {}),
    ...(instance.gitBranch ? { gitBranch: instance.gitBranch } : {}),
    ...(instance.goal ? { goal: instance.goal } : {}),
    ...(instance.model ? { model: instance.model } : {}),
    ...(instance.effort ? { effort: instance.effort } : {}),
    ...(instance.statusChips ? { statusChips: instance.statusChips } : {}),
  };
}

interface AnchorPlacement {
  readonly afterMessageId?: string;
  readonly parentMessageId?: string;
  readonly position?: string;
  readonly sentAt: string;
}

/**
 * Computes in-place document placement using the canonical `@xmatrix/protocol`
 * placement algebra (`resolveBlockPlacementInMemory`), chaining deterministically
 * when multiple live rows target the same `(mode, targetId)` slot.
 *
 * Returns `undefined` when the target is absent or lands at the document tail
 * (matching PostgreSQL leaving `position = NULL` when `anchor.hi IS NULL`).
 */
function createAnchorPlacer(orderedHistory: readonly ChannelMessage[]) {
  const chainedPosition = new Map<string, string>();
  const chainedTime = new Map<string, number>();

  return (mode: BlockInsertMode, targetId: string | undefined): AnchorPlacement | undefined => {
    if (!targetId) return undefined;
    const base = resolveBlockPlacementInMemory(orderedHistory, { kind: "insert", mode, targetId });
    if (!base) return undefined;
    const slotKey = base.loBlockId ?? "__start__";
    const resolved = chainedPosition.has(slotKey)
      ? resolveBlockPlacementInMemory(
          orderedHistory,
          { kind: "insert", mode, targetId },
          { loPositionOverride: chainedPosition.get(slotKey) },
        ) ?? base
      : base;
    const loMsg = resolved.loIndex >= 0 ? orderedHistory[resolved.loIndex] : undefined;
    const hiMsg = resolved.loIndex + 1 < orderedHistory.length ? orderedHistory[resolved.loIndex + 1] : undefined;
    const loMs = chainedTime.get(slotKey) ?? (loMsg ? Date.parse(loMsg.sentAt) || 0 : 0);
    const hiMs = hiMsg ? (Date.parse(hiMsg.sentAt) || 0) : undefined;

    const canPlaceMidChannel = resolved.syntheticPosition !== undefined
      || (hiMsg !== undefined && resolved.loPosition === undefined && hiMs !== undefined);
    if (!canPlaceMidChannel) {
      // Target lands at the channel tail: let caller fall back to tail placement with parent metadata.
      return undefined;
    }
    if (resolved.syntheticPosition !== undefined) {
      chainedPosition.set(slotKey, resolved.syntheticPosition);
    }
    const nextMs = hiMs !== undefined && hiMs > loMs + 1 ? loMs + 1 : loMs;
    chainedTime.set(slotKey, nextMs);
    return {
      ...(mode === "after" ? { afterMessageId: targetId } : {}),
      ...(resolved.resolvedParentId ? { parentMessageId: resolved.resolvedParentId } : {}),
      ...(resolved.syntheticPosition !== undefined ? { position: resolved.syntheticPosition } : {}),
      sentAt: new Date(nextMs).toISOString(),
    };
  };
}

interface ProvisionalBlockSpec {
  readonly messageId: string;
  readonly channelId: string;
  readonly from: MessageSender;
  readonly since: number;
  readonly placement?: BlockStreamPlacement;
}

function synthesizeProvisionalMessages(
  specs: readonly ProvisionalBlockSpec[],
  channelId: string,
  history: readonly ChannelMessage[],
): ChannelMessage[] {
  if (specs.length === 0) return [];
  const held = new Set(history.map((message) => message.messageId));
  const orderedHistory = history.length > 1 ? [...history].sort(compareHistoryOrder) : history;
  const placeAt = createAnchorPlacer(orderedHistory);
  // A reader's clock may run behind the Hub's: unanchored tail rows still stand under everything already said.
  let after = history.reduce((latest, message) => Math.max(latest, Date.parse(message.sentAt) || 0), 0);
  const messages: ChannelMessage[] = [];
  for (const spec of specs) {
    if (spec.channelId !== channelId || held.has(spec.messageId)) continue;
    const intent = resolveReplyPlacementIntent({
      ...(spec.placement?.afterMessageId ? { afterMessageId: spec.placement.afterMessageId } : {}),
      ...(spec.placement?.underMessageId ? { underMessageId: spec.placement.underMessageId } : {}),
    });
    const explicitMode = intent.kind === "insert" ? intent.mode : undefined;
    const explicitTargetId = intent.kind === "insert" ? intent.targetId : undefined;
    const placed = explicitMode ? placeAt(explicitMode, explicitTargetId) : undefined;
    if (placed) {
      messages.push({
        messageId: spec.messageId, channelId, body: "", from: spec.from, sentAt: placed.sentAt,
        ...(placed.afterMessageId ? { afterMessageId: placed.afterMessageId } : {}),
        ...(placed.parentMessageId ? { parentMessageId: placed.parentMessageId } : {}),
        ...(placed.position ? { position: placed.position } : {}),
        ...(spec.placement?.replyToMessageId ? { replyToMessageId: spec.placement.replyToMessageId } : {}),
      });
      continue;
    }
    const tailResolved = explicitMode && explicitTargetId
      ? resolveBlockPlacementInMemory(orderedHistory, { kind: "insert", mode: explicitMode, targetId: explicitTargetId })
      : undefined;
    after = Math.max(after + 1, spec.since);
    messages.push({
      messageId: spec.messageId, channelId, body: "", from: spec.from, sentAt: new Date(after).toISOString(),
      ...(spec.placement?.afterMessageId && held.has(spec.placement.afterMessageId)
        ? { afterMessageId: spec.placement.afterMessageId } : {}),
      ...(tailResolved?.resolvedParentId ? { parentMessageId: tailResolved.resolvedParentId } : {}),
      ...(spec.placement?.replyToMessageId ? { replyToMessageId: spec.placement.replyToMessageId } : {}),
    });
  }
  return messages;
}

function lastAgentSendersByInstance(history: readonly ChannelMessage[]): Map<string, MessageSender> {
  const lastSender = new Map<string, MessageSender>();
  for (const message of history) {
    if (message.from.kind === "agent" && message.from.instanceId) lastSender.set(message.from.instanceId, message.from);
  }
  return lastSender;
}

/**
 * The replies being written in a Channel, each as the message it will be:
 * the same id, so its row is the committed message's row and that message
 * takes its place without the row being made again.
 *
 * Placement invariant (Attention != Placement):
 * - A streaming reply is placed mid-channel ONLY when it carries an explicit
 *   placement (`replyAfterMessageId` or `replyUnderMessageId`) that matches
 *   what its committed `POST /messages` request will send.
 * - Working-cursor `anchorMessageId` and quote `replyToMessageId` NEVER
 *   fabricate a mid-channel position for a reply that will commit at the tail.
 */
export function liveReplyMessages(
  replies: readonly LiveReplyRef[],
  channelId: string | undefined,
  history: readonly ChannelMessage[],
  instances: ReadonlyMap<PresenceInstanceId, AgentInstancePresence> | undefined,
): ChannelMessage[] {
  if (!channelId || replies.length === 0) return [];
  const lastSender = lastAgentSendersByInstance(history);
  const specs: ProvisionalBlockSpec[] = [];
  for (const reply of replies) {
    if (reply.channelId !== channelId) continue;
    const instance = instances?.get(presenceInstanceId(reply.instanceId));
    const from = lastSender.get(reply.instanceId) ?? (instance && senderOf(instance));
    if (!from) continue;
    specs.push({
      messageId: reply.replyMessageId,
      channelId: reply.channelId,
      from,
      since: reply.since,
      placement: {
        ...(reply.replyAfterMessageId ? { afterMessageId: reply.replyAfterMessageId } : {}),
        ...(reply.replyUnderMessageId ? { underMessageId: reply.replyUnderMessageId } : {}),
        ...(reply.replyToMessageId ? { replyToMessageId: reply.replyToMessageId } : {}),
      },
    });
  }
  return synthesizeProvisionalMessages(specs, channelId, history);
}

/**
 * Synthesizes timeline rows for unpersisted `block_stream_v1` new blocks (`entityVersion === 0`)
 * and just-persisted new blocks awaiting `channel_message_received`, using the exact same
 * placement algebra as PostgreSQL commit so rows never jump or remount on checkpoint.
 */
export function blockStreamNewMessages(
  rows: readonly BlockStreamNewRowRef[],
  channelId: string | undefined,
  history: readonly ChannelMessage[],
  instances: ReadonlyMap<PresenceInstanceId, AgentInstancePresence> | undefined,
): ChannelMessage[] {
  if (!channelId || rows.length === 0) return [];
  const lastSender = lastAgentSendersByInstance(history);
  const specs: ProvisionalBlockSpec[] = [];
  for (const row of rows) {
    if (row.channelId !== channelId) continue;
    const instanceId = row.from?.instanceId;
    const presence = instanceId ? instances?.get(presenceInstanceId(instanceId)) : undefined;
    const from = (instanceId ? lastSender.get(instanceId) : undefined)
      ?? row.from
      ?? (presence && senderOf(presence));
    if (!from) continue;
    specs.push({
      messageId: row.blockId,
      channelId: row.channelId,
      from,
      since: row.since,
      ...(row.placement ? { placement: row.placement } : {}),
    });
  }
  return synthesizeProvisionalMessages(specs, channelId, history);
}
