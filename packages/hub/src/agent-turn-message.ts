import { browserPageOf, crossChannelReplyRelay, type ChannelAttachment, type ChannelMessage } from "@xmatrix/protocol";

/**
 * A Channel message as an Agent Instance reads it in a turn: the header naming its Channel, id,
 * placement, delivery time and sender, then its body and attachments. The
 * Hub renders it for each recipient and sends it beside the message (`prompt` on a delivery frame),
 * so its wording changes with a Hub deploy. A runtime that read the attachments onto its machine
 * lists where they are after it; one that predates `prompt` renders the message itself.
 */

/** Who reads it: a reply to this Agent or this Instance says so. */
export interface AgentTurnReader {
  agentId?: string;
  instanceId?: string;
  /** Open question cards this Instance asked the human sender (for semantic settlement in prose). */
  openQuestionsForSender?: readonly { requestRef: string; text: string }[];
}

/** A `data:` URL in text is replaced by its length: a pasted image must not flood a prompt. */
export function redactDataUrls(text: string): string {
  return text.replace(/data:[^\s"')\]}<>]*/gu, (candidate) =>
    candidate.includes(";base64,") ? `[data URL redacted: ${candidate.length} chars]` : candidate);
}

/** One attachment as the turn names it, by its Hub link when it has one. */
export function attachmentLine(attachment: ChannelAttachment): string {
  const kind = attachment.kind?.trim() ? attachment.kind : "file";
  const at = attachment.url ? ` at ${attachment.url}` : "";
  return `- ${kind} ${attachment.name}${at} (${attachment.size} bytes, ${attachment.mimeType})\n`;
}

/** The Chrome page the sender was looking at when they wrote from the extension's side panel. */
export function browserPageLine(metadata: unknown): string | undefined {
  const page = browserPageOf(metadata);
  if (!page) return undefined;
  const title = page.title.replace(/\s+/gu, " ").trim() || page.href;
  return `Viewing in Chrome: ${title} <${page.href}> (\`xmatrix browse\` reads this page from their browser)`;
}

export function renderAgentTurnMessage(message: ChannelMessage, reader: AgentTurnReader, deliveredAt: string): string {
  let body = redactDataUrls(message.body.trim());
  if (message.attachments?.length) {
    if (body) body += "\n\n";
    body += `Attachments:\n${message.attachments.map(attachmentLine).join("")}`;
  }
  const pageLine = browserPageLine(message.metadata);
  if (pageLine) {
    if (body) body += "\n\n";
    body += pageLine;
  }
  if (message.from.kind === "user" && reader.openQuestionsForSender?.length) {
    const refs = reader.openQuestionsForSender
      .slice(0, 5)
      .map((item) => {
        const snippet = item.text.replace(/\s+/gu, " ").trim().slice(0, 80);
        return snippet ? `${item.requestRef} ("${snippet}")` : item.requestRef;
      })
      .join(", ");
    if (body) body += "\n\n";
    body += `[xMatrix ledger] Open question card(s) you asked ${message.from.label}: ${refs}. If this reply answers one in prose, close it now with \`⟦doc request cancel:<ref>⟧⟦/doc⟧\`.`;
  }
  const ids = [
    ...(typeof message.sequence === "number" && Number.isSafeInteger(message.sequence) && message.sequence > 0
      ? [`#${message.sequence}`] : []),
    `messageId=${message.messageId}`,
    ...(message.replyToMessageId ? [`replyToMessageId=${message.replyToMessageId}`] : []),
    ...(message.afterMessageId ? [`afterMessageId=${message.afterMessageId}`] : []),
    ...(message.parentMessageId ? [`parentMessageId=${message.parentMessageId}`] : []),
  ].join(" ");
  const relayed = crossChannelReplyRelay(message.metadata);
  const where = relayed
    ? ` replying in Channel ${relayed.sourceChannelId} to a cross-Channel request from this Channel` +
      (relayed.sourceMessageId
        ? ` (answer there in Channel ${relayed.sourceChannelId}, replying to messageId=${relayed.sourceMessageId})` : "")
    : message.from.originChannelId?.trim() ? ` via Channel ${message.from.originChannelId.trim()}` : "";
  const editedByTag = message.editedAt && message.editedBy
    ? ` editedBy=${message.editedBy.label} [${message.editedBy.kind}]`
    : "";
  return `xMatrix channel ${message.channelId} ${ids} deliveredAt=${deliveredAt} from ${message.from.label} ` +
    `[${relayed?.replierKind ?? message.from.kind}]${editedByTag}${where}:${body.trim()}`;
}
