import { voiceTurnInstructions } from "./voice-handoff";
import { isVisibleDocumentChunk } from "./channel-document-adapter";
import { resolveInlineCommentThread } from "./channel-inline-comments";
import {
  browserPageOf,
  compareBlockOrder,
  crossChannelReplyRelay,
  parseInlineCommentBlock,
  type ChannelAttachment,
  type ChannelMessage,
  type InlineCommentStatus,
} from "@xmatrix/protocol";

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

/**
 * Whether a message needs a bounded positional document window before rendering
 * its turn prompt: edits need downstream context, while inline comments and
 * anchored replies/children need the surrounding group to resolve whether they
 * belong to an inline comment thread and locate the anchored target passage.
 */
export function needsDocumentWindow(
  message: Pick<ChannelMessage, "entityVersion" | "editedAt" | "deletedAt" | "recalledAt" | "parentMessageId" | "afterMessageId" | "body">,
): boolean {
  if (message.deletedAt || message.recalledAt) return false;
  return isDocumentEdit(message)
    || Boolean(message.parentMessageId?.trim())
    || Boolean(message.afterMessageId?.trim())
    || Boolean(parseInlineCommentBlock(message.body));
}

const MAX_WINDOW_BLOCK_CHARS = 4_000;
const MAX_DOWNSTREAM_BLOCK_CHARS = 3_000;
const MAX_DOWNSTREAM_TOTAL_CHARS = 24_000;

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
        // Retain bounded full text per block so downstream structural review sees
        // complete passages from the edited block to the end of the document.
        windows.set(id, blocks.filter(isVisibleDocumentChunk).map(block => ({
          messageId: block.messageId, channelId: block.channelId, sequence: block.sequence,
          position: block.position, parentMessageId: block.parentMessageId,
          ...(block.afterMessageId ? { afterMessageId: block.afterMessageId } : {}),
          from: block.from, sentAt: block.sentAt, body: boundedBody(block.body, MAX_WINDOW_BLOCK_CHARS),
        })));
      }
    } catch {
      console.warn("Document excerpts unavailable for Agent delivery");
      break;
    }
  }
  return windows;
}

interface ResolvedTurnInlineComment {
  readonly commentId: string;
  readonly commentSequence?: number;
  readonly targetMessageId: string;
  readonly targetBlock?: ChannelMessage;
  readonly quote: string;
  readonly status: InlineCommentStatus;
  readonly isRoot: boolean;
}

function formatBlockHandle(messageId: string, sequence?: number): string {
  return typeof sequence === "number" && Number.isSafeInteger(sequence) && sequence > 0
    ? `#${sequence} (${messageId})`
    : messageId;
}

function resolveTurnInlineComment(
  message: ChannelMessage,
  window: readonly ChannelMessage[],
): ResolvedTurnInlineComment | null {
  const candidates = window.some(block => block.messageId === message.messageId)
    ? window
    : [...window, message];
  const thread = resolveInlineCommentThread(candidates, message.messageId);
  if (thread.ok) {
    return {
      commentId: thread.root.messageId,
      ...(typeof thread.root.sequence === "number" ? { commentSequence: thread.root.sequence } : {}),
      targetMessageId: thread.parsed.targetMessageId,
      targetBlock: candidates.find(block => block.messageId === thread.parsed.targetMessageId),
      quote: thread.parsed.quote,
      status: thread.parsed.status,
      isRoot: thread.root.messageId === message.messageId,
    };
  }
  const direct = parseInlineCommentBlock(message.body);
  if (!direct) return null;
  return {
    commentId: message.messageId,
    ...(typeof message.sequence === "number" ? { commentSequence: message.sequence } : {}),
    targetMessageId: direct.targetMessageId,
    targetBlock: candidates.find(block => block.messageId === direct.targetMessageId),
    quote: direct.quote,
    status: direct.status,
    isRoot: true,
  };
}

function formatInlineCommentPlacement(
  message: ChannelMessage,
  comment: ResolvedTurnInlineComment,
  allBlocks: readonly ChannelMessage[],
  edited: boolean,
): string {
  const commentHandle = formatBlockHandle(comment.commentId, comment.commentSequence);
  const targetHandle = formatBlockHandle(comment.targetMessageId, comment.targetBlock?.sequence);
  const targetSummon = !comment.targetBlock?.parentMessageId
    ? allBlocks.find(block => block.messageId === `xmatrix-summon:${comment.targetMessageId}`)
    : undefined;
  const mainAnchor = comment.targetBlock?.parentMessageId ? "after" : "under";
  const mainAnchorTarget = targetSummon ? targetSummon.messageId : comment.targetMessageId;
  const quotePart = comment.quote ? ` (quote: ${JSON.stringify(excerpt(comment.quote))}, status: ${comment.status})` : ` (status: ${comment.status})`;
  const version = edited && message.entityVersion ? ` (edited v${message.entityVersion})` : "";
  const kind = comment.isRoot
    ? `inline comment ${commentHandle}`
    : `a reply in inline comment ${commentHandle}`;
  const historyHint = comment.targetBlock
    ? ""
    : ` Check \`xmatrix channel doc read ${message.channelId}\` (or \`xmatrix channel history ${message.channelId} --order position\`) if you need surrounding context.`;
  return `[xMatrix document placement] This block${version} is ${kind} on block ${targetHandle}${quotePart}. ` +
    `ALWAYS reply inside the original comment thread using \`⟦doc comment reply:${comment.commentId}⟧\`, even when you also edit the main body or resolve it. ` +
    "Never leave an inline comment unanswered or dump its answer into an unrelated passage or the Channel tail (`⟦doc append⟧`):\n" +
    `- Comment reply (required): \`⟦doc comment reply:${comment.commentId}⟧\` — answer directly, or briefly state what changed when you edited the body. If you changed the body, include a link to the changed location such as \`[label](#doc:${comment.targetMessageId})\` (or \`#doc:<newBlockId>\` for a newly inserted block, \`#section:<slug>\`, or \`page:<id>#<section>\`); omit the link when only answering inside the comment.\n` +
    `- Main body (only when the comment asks to revise, fix, expand, or add examples): update only the relevant anchored location (\`⟦doc patch:${comment.targetMessageId}⟧\` / \`⟦doc edit:${comment.targetMessageId}⟧\`, or insert right next to it with \`⟦doc ${mainAnchor}:${mainAnchorTarget}⟧\`).\n` +
    `- Crystallize/resolve: use your own judgment on whether to resolve this comment, with \`⟦doc comment resolve:${comment.commentId}⟧\` — resolved comments and all their replies disappear from the document flow, so keep it open if the human should still read or act on this thread, and resolve it once the outcome is written into the body (or relevant Memory Page) or the thread is settled with no further human action.${historyHint}`;
}

function documentPlacement(message: ChannelMessage, reader: AgentTurnReader): string {
  if (message.recalledAt || message.deletedAt || message.from.kind === "system") return "";
  const voice = voiceTurnInstructions(message);
  if (voice) return "\n\n" + voice;
  const edited = isDocumentEdit(message);
  const allBlocks = (reader.document ?? []).filter(block =>
    block.channelId === message.channelId && isVisibleDocumentChunk(block));
  const summonBlock = allBlocks.find(block => block.messageId === `xmatrix-summon:${message.messageId}`);
  const window = allBlocks.filter(block => !block.messageId.startsWith("xmatrix-summon:"));
  const inlineComment = resolveTurnInlineComment(message, window);
  if (!edited && !inlineComment && !message.parentMessageId && !message.afterMessageId && !message.entityVersion) return "";
  if (inlineComment && !edited) {
    return `\n\n${formatInlineCommentPlacement(message, inlineComment, allBlocks, false)}`;
  }
  const source = window.find(block => block.messageId === message.messageId);
  const anchor = (source ?? message).parentMessageId ? "after" : "under";
  const anchorTarget = !(source ?? message).parentMessageId && summonBlock
    ? summonBlock.messageId
    : message.messageId;
  const place = `For new material here use \`⟦doc ${anchor}:${anchorTarget}⟧\`. Use \`append\` only for independent new material.`;
  if (!edited) {
    return `\n\n[xMatrix document placement] ${place} Keep responses to new turns at this frontier (or \`append\` at the tail if newer blocks already follow it); do not back-patch new progress into an older block above newer turns. If this turn invalidates or supersedes your own earlier conclusion block, rewrite that block in place (\`patch:<id>\`/\`edit:<id>\`) or delete it (\`delete:<id>\`) so readers never see conflicting conclusions.`;
  }
  const lines: string[] = [];
  let downstreamCount = 0;
  let downstreamTruncated = false;
  if (source) {
    const ordered = [...window].sort(compareBlockOrder);
    const sourceIndex = ordered.indexOf(source);
    let remainingDownstreamChars = MAX_DOWNSTREAM_TOTAL_CHARS;
    const itemLines: string[] = [];
    for (let i = 0; i < ordered.length; i += 1) {
      const block = ordered[i];
      const { from } = block;
      const sameAgent = reader.agentId && from.kind === "agent" &&
        (from.identityId === reader.agentId || from.identityId === `agent:${reader.agentId}`);
      const author = sameAgent ? (from.instanceId && from.instanceId === reader.instanceId
        ? " [this Instance]" : " [same Agent]") : "";
      const parent = block.parentMessageId ? ` parent=${block.parentMessageId}` : "";
      const current = block === source && excerpt(block.body) === excerpt(message.body);
      let preview: string;
      if (current) {
        preview = "[edited block above]";
      } else if (i > sourceIndex) {
        downstreamCount += 1;
        const cleaned = redactDataUrls(block.body).trim();
        if (remainingDownstreamChars > 200) {
          const limit = Math.min(MAX_DOWNSTREAM_BLOCK_CHARS, remainingDownstreamChars);
          if (cleaned.length > limit) {
            preview = JSON.stringify(cleaned.slice(0, limit - 1) + "…");
            remainingDownstreamChars = Math.max(0, remainingDownstreamChars - limit);
            downstreamTruncated = true;
          } else {
            preview = JSON.stringify(cleaned);
            remainingDownstreamChars -= cleaned.length;
          }
        } else {
          preview = JSON.stringify(excerpt(block.body));
          downstreamTruncated = true;
        }
      } else {
        preview = JSON.stringify(excerpt(block.body));
      }
      const sequence = block.sequence == null ? "" : `#${block.sequence} `;
      itemLines.push(`- ${sequence}[id=${block.messageId}${parent}] ${excerpt(from.label)} [${from.kind}]${author} ${preview}`);
    }
    const header = downstreamCount > 0
      ? (downstreamTruncated
          ? "[xMatrix document from edited block in position order (downstream truncated)]"
          : "[xMatrix document from edited block in position order (full downstream text)]")
      : "[xMatrix document excerpts in position order, selected passages only]";
    lines.push(header, ...itemLines);
  }
  if (inlineComment) {
    lines.push(formatInlineCommentPlacement(message, inlineComment, allBlocks, true));
    return "\n\n" + lines.join("\n");
  }
  const check = source && !downstreamTruncated
    ? "Check current placement if uncertain."
    : "Read current placement before writing.";
  const version = message.entityVersion ? ` v${message.entityVersion}` : "";
  const review = downstreamCount > 0
    ? "Review the downstream passages below this edit for structural, causal, and factual consistency."
    : "Continue in place.";
  lines.push(`[xMatrix document placement] Block ${message.messageId} changed${version}. ${review} ` +
    "Use `patch:<id>` or `edit:<id>` on affected passages only. Preserve the author's wording unless asked to revise it. " +
    "Skip content already covered, including writes awaiting receipts. " +
    "Keep unrelated blocks intact. Rewrite outdated passages in place to reflect current facts, or delete blocks that are completely obsolete. " +
    `${place} ${check} \`xmatrix channel doc read ${message.channelId}\` (or \`xmatrix channel history ${message.channelId} --order position\`).`);
  return "\n\n" + lines.join("\n");
}

function boundedBody(body: string, maxChars: number): string {
  const text = redactDataUrls(body);
  return text.length > maxChars ? text.slice(0, maxChars - 1) + "…" : text;
}

function excerpt(body: string): string {
  const text = redactDataUrls(body).replace(/\s+/gu, " ").trim();
  return text.length > 200 ? text.slice(0, 199) + "…" : text;
}
