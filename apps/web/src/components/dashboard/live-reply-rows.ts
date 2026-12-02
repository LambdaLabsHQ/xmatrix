import {
  presenceInstanceId,
  resolveBlockPlacementInMemory,
  resolveReplyPlacementIntent,
  type AgentInstancePresence,
  type BlockInsertMode,
  type ChannelMessage,
  type MessageSender,
  type PresenceInstanceId,
} from "@xmatrix/protocol";
import { compareHistoryOrder } from "./channel-history";
import type { LiveReplyRef, LiveWorkRef } from "./instance-live-state";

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
  work: readonly LiveWorkRef[] = [],
): ChannelMessage[] {
  if (!channelId || (replies.length === 0 && work.length === 0)) return [];
  const held = new Set(history.map((message) => message.messageId));
  const orderedHistory = history.length > 1 ? [...history].sort(compareHistoryOrder) : history;
  const placeAt = createAnchorPlacer(orderedHistory);
  // A reader's clock may run behind the Hub's: unanchored tail rows still stand under everything already said.
  let after = history.reduce((latest, message) => Math.max(latest, Date.parse(message.sentAt) || 0), 0);
  const lastSender = new Map<string, MessageSender>();
  for (const message of history) {
    if (message.from.kind === "agent" && message.from.instanceId) lastSender.set(message.from.instanceId, message.from);
  }
  const messages: ChannelMessage[] = [];
  for (const reply of replies) {
    if (reply.channelId !== channelId || held.has(reply.replyMessageId)) continue;
    const instance = instances?.get(presenceInstanceId(reply.instanceId));
    const from = lastSender.get(reply.instanceId) ?? (instance && senderOf(instance));
    if (!from) continue;

    const intent = resolveReplyPlacementIntent({
      ...(reply.replyAfterMessageId ? { afterMessageId: reply.replyAfterMessageId } : {}),
      ...(reply.replyUnderMessageId ? { underMessageId: reply.replyUnderMessageId } : {}),
    });
    const explicitMode = intent.kind === "insert" ? intent.mode : undefined;
    const explicitTargetId = intent.kind === "insert" ? intent.targetId : undefined;
    const placed = explicitMode ? placeAt(explicitMode, explicitTargetId) : undefined;
    if (placed) {
      messages.push({
        messageId: reply.replyMessageId, channelId, body: "", from, sentAt: placed.sentAt,
        ...(placed.afterMessageId ? { afterMessageId: placed.afterMessageId } : {}),
        ...(placed.parentMessageId ? { parentMessageId: placed.parentMessageId } : {}),
        ...(placed.position ? { position: placed.position } : {}),
        ...(reply.replyToMessageId ? { replyToMessageId: reply.replyToMessageId } : {}),
      });
      continue;
    }
    const tailResolved = explicitMode && explicitTargetId
      ? resolveBlockPlacementInMemory(orderedHistory, { kind: "insert", mode: explicitMode, targetId: explicitTargetId })
      : undefined;
    after = Math.max(after + 1, reply.since);
    messages.push({
      messageId: reply.replyMessageId, channelId, body: "", from, sentAt: new Date(after).toISOString(),
      ...(reply.replyAfterMessageId && held.has(reply.replyAfterMessageId)
        ? { afterMessageId: reply.replyAfterMessageId } : {}),
      ...(tailResolved?.resolvedParentId ? { parentMessageId: tailResolved.resolvedParentId } : {}),
      ...(reply.replyToMessageId ? { replyToMessageId: reply.replyToMessageId } : {}),
    });
  }
  // Anchored work rows sit in place under their working block; unanchored work rows stand at the channel tail.
  const anchoredWork: Array<{ entry: LiveWorkRef; from: MessageSender; placement: AnchorPlacement }> = [];
  const tailWork: Array<{ entry: LiveWorkRef; from: MessageSender }> = [];
  for (const entry of work) {
    if (entry.channelId !== channelId || (entry.workMessageId && held.has(entry.workMessageId))) continue;
    const instance = instances?.get(presenceInstanceId(entry.instanceId));
    const from = lastSender.get(entry.instanceId) ?? (instance && senderOf(instance));
    if (!from) continue;
    const placement = placeAt("after", entry.anchorMessageId);
    if (placement) {
      anchoredWork.push({ entry, from, placement });
    } else {
      tailWork.push({ entry, from });
    }
  }
  for (const { entry, from, placement } of anchoredWork) {
    messages.push({
      messageId: liveWorkRowId(entry), channelId, body: "", from, sentAt: placement.sentAt,
      ...(placement.afterMessageId ? { afterMessageId: placement.afterMessageId } : {}),
      ...(placement.parentMessageId ? { parentMessageId: placement.parentMessageId } : {}),
      ...(placement.position ? { position: placement.position } : {}),
      metadata: { liveWork: { instanceId: entry.instanceId } },
    });
  }
  const shownTail = tailWork.length > LIVE_WORK_ROWS_SHOWN ? tailWork.slice(-LIVE_WORK_ROWS_SHOWN) : tailWork;
  const others = tailWork.slice(0, tailWork.length - shownTail.length).map(({ from }) => from.instanceLabel
    ? `${from.agentName ?? from.label}:${from.instanceLabel}` : from.label);
  shownTail.forEach(({ entry, from }, index) => {
    after = Math.max(after + 1, entry.since);
    messages.push({
      messageId: liveWorkRowId(entry), channelId, body: "", from, sentAt: new Date(after).toISOString(),
      ...(entry.anchorMessageId && held.has(entry.anchorMessageId) ? { afterMessageId: entry.anchorMessageId } : {}),
      metadata: { liveWork: { instanceId: entry.instanceId, ...(index === 0 && others.length ? { others } : {}) } },
    });
  });
  return messages;
}

/** At most this many work rows stand at once; the rest are named on the first. */
export const LIVE_WORK_ROWS_SHOWN = 3;

/** A work row's id: the message its stretch becomes, or one only this reader's row holds. */
export function liveWorkRowId(entry: LiveWorkRef): string {
  return entry.workMessageId ?? `live-work:${entry.instanceId}`;
}

/** The work row a timeline item is, if it is one: whose work and who else is working out of sight. */
export function liveWorkOf(metadata: unknown): { instanceId: string; others?: string[] } | undefined {
  const value = (metadata as { liveWork?: unknown } | undefined)?.liveWork as { instanceId?: unknown; others?: unknown } | undefined;
  if (!value || typeof value.instanceId !== "string") return undefined;
  const others = Array.isArray(value.others) ? value.others.filter((name): name is string => typeof name === "string") : undefined;
  return { instanceId: value.instanceId, ...(others?.length ? { others } : {}) };
}
