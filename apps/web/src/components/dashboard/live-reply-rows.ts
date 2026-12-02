import {
  messagePositionBetween,
  presenceInstanceId,
  type AgentInstancePresence,
  type ChannelMessage,
  type MessageSender,
  type PresenceInstanceId,
} from "@xmatrix/protocol";
import { compareHistoryOrder, effectiveHistoryPosition } from "./channel-history";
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
  readonly afterMessageId: string;
  readonly position?: string;
  readonly sentAt: string;
}

/**
 * Computes in-place document placement directly after `anchorId` (and any
 * existing children attached to that anchor), chaining deterministically when
 * multiple live rows share the same anchor. Returns `undefined` when the anchor
 * is absent from `orderedHistory` so callers fall back to tail placement.
 */
function createAnchorPlacer(orderedHistory: readonly ChannelMessage[]) {
  const indexById = new Map<string, number>();
  orderedHistory.forEach((message, index) => {
    if (message.messageId) indexById.set(message.messageId, index);
  });
  const chainedPosition = new Map<string, string>();
  const chainedTime = new Map<string, number>();

  return (anchorId: string | undefined): AnchorPlacement | undefined => {
    if (!anchorId) return undefined;
    const anchorIndex = indexById.get(anchorId);
    if (anchorIndex === undefined) return undefined;
    let groupEnd = anchorIndex;
    while (groupEnd + 1 < orderedHistory.length) {
      const next = orderedHistory[groupEnd + 1];
      if (next && (next.parentMessageId === anchorId || next.afterMessageId === anchorId)) {
        groupEnd += 1;
      } else {
        break;
      }
    }
    const loMsg = orderedHistory[groupEnd]!;
    const hiMsg = orderedHistory[groupEnd + 1];
    const loPos = chainedPosition.get(anchorId) ?? effectiveHistoryPosition(loMsg);
    const hiPos = hiMsg ? effectiveHistoryPosition(hiMsg) : undefined;
    const loMs = chainedTime.get(anchorId) ?? (Date.parse(loMsg.sentAt) || 0);
    const hiMs = hiMsg ? (Date.parse(hiMsg.sentAt) || 0) : undefined;

    if (loPos !== undefined && hiPos !== undefined && loPos < hiPos) {
      const { position } = messagePositionBetween(loPos, hiPos);
      chainedPosition.set(anchorId, position);
      const nextMs = hiMs !== undefined && hiMs > loMs + 1 ? loMs + 1 : loMs;
      chainedTime.set(anchorId, nextMs);
      return { afterMessageId: anchorId, position, sentAt: new Date(nextMs).toISOString() };
    }
    if (hiMsg !== undefined && loPos === undefined && hiMs !== undefined) {
      const nextMs = hiMs > loMs + 1 ? loMs + 1 : loMs;
      chainedTime.set(anchorId, nextMs);
      return { afterMessageId: anchorId, sentAt: new Date(nextMs).toISOString() };
    }
    // Anchor is already the final block in the channel: stay anchored after it at the tail.
    return undefined;
  };
}

/**
 * The replies being written in a Channel, each as the message it will be:
 * the same id, so its row is the committed message's row and that message
 * takes its place without the row being made again; the sender its Instance
 * last wrote as, so the header does not change when it does; no words, which
 * the row reads live. Anchored replies and work rows sit in place directly
 * beneath their anchor block so parallel Agents working on different sections
 * never pile up at the bottom; unanchored rows stand at the channel tail.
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
  const placeUnderAnchor = createAnchorPlacer(orderedHistory);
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
    const anchorId = reply.anchorMessageId ?? reply.replyToMessageId;
    const anchored = placeUnderAnchor(anchorId);
    if (anchored) {
      messages.push({
        messageId: reply.replyMessageId, channelId, body: "", from, sentAt: anchored.sentAt,
        afterMessageId: anchored.afterMessageId,
        ...(anchored.position ? { position: anchored.position } : {}),
        ...(reply.replyToMessageId ? { replyToMessageId: reply.replyToMessageId } : {}),
      });
      continue;
    }
    after = Math.max(after + 1, reply.since);
    messages.push({
      messageId: reply.replyMessageId, channelId, body: "", from, sentAt: new Date(after).toISOString(),
      ...(anchorId && held.has(anchorId) ? { afterMessageId: anchorId } : {}),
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
    const placement = placeUnderAnchor(entry.anchorMessageId);
    if (placement) {
      anchoredWork.push({ entry, from, placement });
    } else {
      tailWork.push({ entry, from });
    }
  }
  for (const { entry, from, placement } of anchoredWork) {
    messages.push({
      messageId: liveWorkRowId(entry), channelId, body: "", from, sentAt: placement.sentAt,
      afterMessageId: placement.afterMessageId,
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
