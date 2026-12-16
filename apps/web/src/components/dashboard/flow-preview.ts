import {
  channelActivityOf, commonAffixLengths, isAgentInstruction, isNornAskProgramMessage, isQuietMessage,
  type ChannelMessage, type ChannelSnapshot,
} from "@xmatrix/protocol";

type PreviewTime = { sentAt: string; editedAt?: string };

export function previewTime(value: PreviewTime): number {
  return (value.editedAt && Date.parse(value.editedAt)) || Date.parse(value.sentAt) || 0;
}

function canPreview(message: ChannelMessage): boolean {
  return !message.deletedAt && !isAgentInstruction(message.metadata)
    && !isQuietMessage(message.metadata) && !isNornAskProgramMessage(message.messageId);
}

/** Activity refreshes and recalls are not text edits, even when they carry editedAt. */
export function textEditAt(message: ChannelMessage): string | undefined {
  return message.editedAt && !message.recalledAt && canPreview(message)
    && (message.from.kind === "agent" || message.from.kind === "user") && !channelActivityOf(message.metadata)
    ? message.editedAt : undefined;
}

/** Mirror the catalog. Sequence still identifies the latest append. Only
 * a later text edit can replace that preview, regardless of document order. */
export function latestHistoryEntry(messages: readonly ChannelMessage[]): ChannelMessage | undefined {
  let head: ChannelMessage | undefined;
  let edit: ChannelMessage | undefined;
  let editedAt = 0;
  for (const message of messages) {
    if (!canPreview(message)) continue;
    const bySequence = (message.sequence ?? 0) - (head?.sequence ?? 0);
    if (!head || bySequence > 0 || (bySequence === 0 && Date.parse(message.sentAt) >= Date.parse(head.sentAt))) {
      head = message;
    }
    const time = textEditAt(message);
    if (!time) continue;
    const at = Date.parse(time);
    if (at > editedAt || (at === editedAt && (message.sequence ?? 0) > (edit?.sequence ?? 0))) {
      edit = message;
      editedAt = at;
    }
  }
  return head && editedAt > Date.parse(head.sentAt) ? edit : head;
}

export interface FlowOpeningTarget {
  readonly messageId: string;
  readonly source: "explicit" | "preview";
  readonly sequence?: number;
  readonly editedAt?: string;
  readonly editStart?: number;
  readonly seekAttempted?: boolean;
}

/** A newer in-window edit can overtake the catalog during prewarm. An edit
 * beyond the window, conversely, needs the catalog's own message coordinate. */
export function flowOpeningTarget(
  pending: FlowOpeningTarget | null,
  channel: ChannelSnapshot | null,
  latest: ChannelMessage | undefined,
): FlowOpeningTarget | null {
  if (pending?.source === "explicit" || (pending && pending.messageId === channel?.attention?.lastMessageId)) {
    return pending;
  }
  const listed = channel?.lastMessage;
  const loadedAt = latest && (textEditAt(latest) ?? latest.sentAt);
  const message = latest && loadedAt && (!listed || Date.parse(loadedAt) >= previewTime(listed))
    ? latest : undefined;
  const newest = message ?? listed;
  if (!newest?.editedAt || newest.recalledAt || (message && !textEditAt(message))) return pending;
  const editStart = message?.editStart ?? (message?.previousBody !== undefined && message.previousBody !== message.body
    ? commonAffixLengths(message.previousBody, message.body).prefix : undefined);
  return {
    messageId: newest.messageId, sequence: newest.sequence, source: "preview", editedAt: newest.editedAt, editStart,
    seekAttempted: pending?.messageId === newest.messageId && pending.seekAttempted,
  };
}
