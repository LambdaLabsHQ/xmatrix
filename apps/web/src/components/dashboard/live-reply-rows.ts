import { presenceInstanceId, type AgentInstancePresence, type ChannelMessage, type MessageSender,
  type PresenceInstanceId } from "@xmatrix/protocol";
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
  work: readonly LiveWorkRef[] = [],
): ChannelMessage[] {
  if (!channelId || (replies.length === 0 && work.length === 0)) return [];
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
  // Work rows stand under the replies being written, so a reply finishing never moves one.
  const working = work.flatMap((entry) => {
    if (entry.channelId !== channelId || (entry.workMessageId && held.has(entry.workMessageId))) return [];
    const instance = instances?.get(presenceInstanceId(entry.instanceId));
    const from = lastSender.get(entry.instanceId) ?? (instance && senderOf(instance));
    return from ? [{ entry, from }] : [];
  });
  const shown = working.length > LIVE_WORK_ROWS_SHOWN ? working.slice(-LIVE_WORK_ROWS_SHOWN) : working;
  const others = working.slice(0, working.length - shown.length).map(({ from }) => from.instanceLabel
    ? `${from.agentName ?? from.label}:${from.instanceLabel}` : from.label);
  shown.forEach(({ entry, from }, index) => {
    after = Math.max(after + 1, entry.since);
    messages.push({
      messageId: liveWorkRowId(entry), channelId, body: "", from, sentAt: new Date(after).toISOString(),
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
