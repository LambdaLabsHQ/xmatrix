import type { ChannelMessage, MessageSender } from "@xmatrix/protocol";

export function isValidMessageSender(sender: unknown): sender is MessageSender {
  if (!sender || typeof sender !== "object") return false;
  const candidate = sender as Partial<MessageSender>;
  return (
    // Every sender kind shows, including ones this client does not know yet.
    typeof candidate.kind === "string" && candidate.kind.length > 0 &&
    typeof candidate.label === "string" &&
    typeof candidate.userId === "string" &&
    typeof candidate.email === "string"
  );
}

export function isValidChannelMessage(entry: unknown): entry is ChannelMessage {
  if (!entry || typeof entry !== "object") return false;
  const candidate = entry as Partial<ChannelMessage>;
  if (
    typeof candidate.messageId !== "string" ||
    typeof candidate.channelId !== "string" ||
    typeof candidate.body !== "string" ||
    typeof candidate.sentAt !== "string" ||
    !isValidMessageSender(candidate.from)
  ) {
    return false;
  }
  return true;
}
