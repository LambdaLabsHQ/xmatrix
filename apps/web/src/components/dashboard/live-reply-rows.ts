import { presenceInstanceId, type AgentInstancePresence, type ChannelMessage, type MessageSender,
  type PresenceInstanceId } from "@xmatrix/protocol";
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

/**
 * The replies being written in a Channel, each as the message it will be:
 * the same id, so its row is the committed message's row and that message
 * takes its place without the row being made again; the sender its Instance
 * last wrote as, so the header does not change when it does; no words, which
 * the row reads live. A reply whose message the history already holds, or
 * whose Instance this reader does not know, has no row.
 */
export function liveReplyMessages(
  replies: readonly LiveReplyRef[],
  channelId: string | undefined,
  history: readonly ChannelMessage[],
  instances: ReadonlyMap<PresenceInstanceId, AgentInstancePresence> | undefined,
): ChannelMessage[] {
  if (!channelId || replies.length === 0) return [];
  const held = new Set(history.map((message) => message.messageId));
  // A reader's clock may run behind the Hub's: the row still stands under everything already said.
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
    after = Math.max(after + 1, reply.since);
    messages.push({
      messageId: reply.replyMessageId, channelId, body: "", from, sentAt: new Date(after).toISOString(),
      ...(reply.replyToMessageId ? { replyToMessageId: reply.replyToMessageId } : {}),
    });
  }
  return messages;
}
