import { isVisibleDocumentChunk } from "./channel-document-adapter";
import { compareBlockOrder, browserPageOf, crossChannelReplyRelay, type ChannelAttachment, type ChannelMessage } from "@xmatrix/protocol";

/**
 * A Channel message as an Agent Instance reads it in a turn: the header naming its Channel, id,
 * placement, delivery time and sender, then its body and attachments. The
 * Hub renders it for each recipient and sends it beside the message (`prompt` on a delivery frame),
 * so its wording changes with a Hub deploy. A runtime that read the attachments onto its machine
 * lists where they are after it; one that predates `prompt` renders the message itself.
 */

/** Who reads it: a reply to this Agent or this Instance says so. */
export interface AgentTurnReader {
  /** Bounded snapshot around this message read under the recipient's Channel grant. */
  document?: readonly ChannelMessage[];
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
    `[${relayed?.replierKind ?? message.from.kind}]${editedByTag}${where}:${body.trim()}` +
    (relayed ? "" : documentPlacement(message, reader));
}

export type ReadDocumentWindows = (input: {
  channelId: string;
  agentId: string;
  messageIds: readonly string[];
}) => Promise<ReadonlyMap<string, readonly ChannelMessage[]>>;

export function isDocumentEdit(message: Pick<ChannelMessage, "entityVersion" | "editedAt" | "deletedAt" | "recalledAt">) {
  return !message.deletedAt && !message.recalledAt && (Boolean(message.editedAt) || (message.entityVersion ?? 1) > 1);
}

// Context is advisory. A failed read must not lose the wake, or substitute another
// principal's view. The renderer explicitly directs the reader to recheck history.
export async function loadDocumentWindows(
  read: ReadDocumentWindows | undefined, channelId: string, agentId: string, ids: readonly string[],
): Promise<ReadonlyMap<string, readonly ChannelMessage[]>> {
  const windows = new Map<string, readonly ChannelMessage[]>();
  if (!read) return windows;
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 8) {
    try {
      for (const [id, blocks] of await read({ channelId, agentId, messageIds: unique.slice(i, i + 8) })) {
        // A reconnect can cover many source edits. Retain only visible text
        // snippets and placement metadata across database batches.
        windows.set(id, blocks.filter(isVisibleDocumentChunk).map(block => ({
          messageId: block.messageId, channelId: block.channelId, sequence: block.sequence,
          position: block.position, parentMessageId: block.parentMessageId, from: block.from,
          sentAt: block.sentAt, body: excerpt(block.body),
        })));
      }
    } catch {
      console.warn("Document excerpts unavailable for Agent delivery");
      break;
    }
  }
  return windows;
}

function documentPlacement(message: ChannelMessage, reader: AgentTurnReader): string {
  if (message.recalledAt || message.deletedAt || message.from.kind === "system") return "";
  const edited = isDocumentEdit(message);
  if (!edited && !message.parentMessageId && !message.afterMessageId && !message.entityVersion) return "";
  const window = (reader.document ?? []).filter(block =>
    block.channelId === message.channelId && !block.messageId.startsWith("xmatrix-summon:") && isVisibleDocumentChunk(block));
  const source = window.find(block => block.messageId === message.messageId);
  const anchor = (source ?? message).parentMessageId ? "after" : "under";
  const place = `For new material here use \`⟦doc ${anchor}:${message.messageId}⟧\`. Use \`append\` only for independent new material.`;
  if (!edited) return `\n\n[xMatrix document placement] ${place}`;
  const lines: string[] = [];
  if (source) {
    lines.push("[xMatrix document excerpts in position order, selected passages only]");
    for (const block of window.sort(compareBlockOrder)) {
      const { from } = block;
      const sameAgent = reader.agentId && from.kind === "agent" &&
        (from.identityId === reader.agentId || from.identityId === `agent:${reader.agentId}`);
      const author = sameAgent ? (from.instanceId && from.instanceId === reader.instanceId
        ? " [this Instance]" : " [same Agent]") : "";
      const parent = block.parentMessageId ? ` parent=${block.parentMessageId}` : "";
      const current = block === source && excerpt(block.body) === excerpt(message.body);
      const preview = current ? "[edited block above]" : JSON.stringify(excerpt(block.body));
      const sequence = block.sequence == null ? "" : `#${block.sequence} `;
      lines.push(`- ${sequence}[id=${block.messageId}${parent}] ${excerpt(from.label)} [${from.kind}]${author} ${preview}`);
    }
  }
  const check = source ? "Check current placement if uncertain." : "Read current placement before writing.";
  const version = message.entityVersion ? ` v${message.entityVersion}` : "";
  lines.push(`[xMatrix document placement] Block ${message.messageId} changed${version}. Continue in place. ` +
    "Use `patch:<id>` or `edit:<id>` on affected passages only. Preserve the author's wording unless asked to revise it. " +
    "Skip content already covered, including writes awaiting receipts. " +
    "Keep unrelated blocks intact. Fold fully superseded blocks under a fenced superseded header with by and reason. " +
    `${place} ${check} \`xmatrix channel history ${message.channelId} --order position\`.`);
  return "\n\n" + lines.join("\n");
}

function excerpt(body: string): string {
  const text = redactDataUrls(body).replace(/\s+/gu, " ").trim();
  return text.length > 200 ? text.slice(0, 199) + "…" : text;
}
