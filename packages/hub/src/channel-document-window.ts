import { MessageAuthorityError } from "@xmatrix/db";
import {
  CHANNEL_DOCUMENT_COMMENT_NAMESPACE,
  effectiveBlockPosition,
  parseChannelDocumentCommentPayload,
  type DirectedDocumentRange,
  type DocumentWindowToken,
} from "@xmatrix/protocol";
import { isVisibleDocumentChunk, projectChannelDocumentWindow } from "./channel-document-adapter";
import type { ChannelDocumentHistoryMessage } from "./channel-document-history";
import { channelMessageAnnotations, channelMessageHistory } from "./channel-messages";
import { readChannelDocumentWindowFromBlocks } from "./channel-document-storage-cutover";
import type { Env } from "./types";

export const MAX_DOCUMENT_WINDOW_CHUNKS = 200;
export type DocumentEnds = readonly [string, string];

export interface HistoryPayload {
  readonly documentStorage?: boolean;
  readonly messages?: readonly ChannelDocumentHistoryMessage[];
  readonly hasMore?: boolean;
  readonly historyHeadSequence?: number;
  readonly contentAuthority?: { readonly contentRevision?: number };
}

export function projectHistoryPayloadWindow(channelId: string, payload: HistoryPayload) {
  return projectChannelDocumentWindow(channelId, payload.messages ?? [], Boolean(payload.hasMore), {
    historyHeadSequence: payload.historyHeadSequence,
    contentRevision: payload.contentAuthority?.contentRevision,
  });
}

// Keep attribution and activity timestamps alongside the same visible body
// used by the editor. A physical page can contain only hidden records.
export function visibleDocumentExcerpt(payload: HistoryPayload) {
  const rows = payload.messages ?? [];
  const edge = rows[0];
  const beforePosition = edge && effectiveBlockPosition(edge);
  const blocks = rows.filter(isVisibleDocumentChunk).map(row => ({
    blockId: row.messageId, sequence: row.sequence, body: row.body,
    author: row.from?.label || row.from?.name || row.from?.id || "Someone",
    authorKind: row.from?.kind ?? row.authorKind, sentAt: row.sentAt, editedAt: row.editedAt,
  }));
  return {
    blocks, contentRevision: payload.contentAuthority?.contentRevision,
    ...(payload.hasMore && edge && beforePosition ? { beforePosition, beforeBlockId: edge.messageId } : {}),
  };
}

export async function readDocumentExcerpt(env: Env, input: Pick<Parameters<typeof channelMessageHistory>[1],
  "channelId" | "principal" | "limit" | "beforePosition" | "beforeMessageId">) {
  return visibleDocumentExcerpt(await readSelectionHistory(env, { ...input, order: "position" }));
}

export function documentEnds(request: {
  readonly windowToken?: DocumentWindowToken;
  readonly range?: DirectedDocumentRange;
  readonly startBlockId?: string;
  readonly endBlockId?: string;
}): DocumentEnds | undefined {
  const token = request.range?.windowToken ?? request.windowToken;
  if (token?.firstBlockId && token.lastBlockId) return [token.firstBlockId, token.lastBlockId];
  const first = request.range?.anchor.blockId ?? request.startBlockId;
  const last = request.range?.focus.blockId ?? request.endBlockId;
  return first ? [first, last ?? first] : undefined;
}

// Resolve the current placement by thread ID under the same read authority
// as the document. The original paragraph may have been absorbed by a merge.
export async function readDocumentCommentEnds(
  env: Env,
  channelId: string,
  principal: Parameters<typeof channelMessageAnnotations>[1]["principal"],
  commentId: string,
): Promise<DocumentEnds> {
  const { annotations } = await channelMessageAnnotations(env, {
    channelId, principal, namespace: CHANNEL_DOCUMENT_COMMENT_NAMESPACE, annotationId: commentId,
  });
  const entry = Array.isArray(annotations) ? annotations.find(item => item.id === commentId) : undefined;
  const start = entry?.target?.messageId;
  const payload = parseChannelDocumentCommentPayload(entry?.payload);
  if (!payload || typeof start !== "string" || !start) {
    throw new MessageAuthorityError("comment_not_found", 404, "Document comment not found");
  }
  return [start, payload.endChunkId ?? start];
}

// A physical PostgreSQL page is not a document boundary. Start at the later
// endpoint in document order. Fetch earlier pages only while the selection
// needs them, under the same revision, head sequence and history byte budget.
export async function readSelectionHistory(
  env: Env,
  input: Parameters<typeof channelMessageHistory>[1],
): Promise<Record<string, unknown> & HistoryPayload> {
  const stored = await readChannelDocumentWindowFromBlocks(env, {
    ...input, limit: input.limit ?? MAX_DOCUMENT_WINDOW_CHUNKS,
  });
  if (stored.cutover) return { ...stored.payload, documentStorage: true };
  return readLegacySelectionHistory(env, input);
}

// A cleared document has no live endpoints. Only its pinned undo proof can
// name a recalled carrier from the compatibility history.
export async function readLegacySelectionHistory(
  env: Env,
  input: Parameters<typeof channelMessageHistory>[1],
): Promise<Record<string, unknown> & HistoryPayload> {
  const { documentEndpoints: ends, channelId, principal } = input;
  const head = await channelMessageHistory(env, input) as Record<string, unknown> & HistoryPayload;
  if (!ends) return head;
  const messages = [...(head.messages ?? [])];
  let hasMore = head.hasMore;
  const missing = new Set(ends);
  const mismatch = () => new MessageAuthorityError("window_mismatch", 409, "Selection endpoints moved or the document changed.");
  for (const row of messages) missing.delete(row.messageId);
  if (missing.size === new Set(ends).size) throw mismatch();
  let bytes = 0;
  while (missing.size) {
    const edge = messages[0];
    const position = edge && effectiveBlockPosition(edge);
    const revision = head.contentAuthority?.contentRevision;
    if (!hasMore || !position || !edge || revision === undefined) throw mismatch();
    if (!bytes) bytes = new TextEncoder().encode(JSON.stringify(messages)).byteLength;
    const earlier: HistoryPayload = await channelMessageHistory(env, {
      channelId, principal, order: "position", limit: MAX_DOCUMENT_WINDOW_CHUNKS,
      beforePosition: position, beforeMessageId: edge.messageId,
    });
    const rows = earlier.messages;
    if (!rows?.length || earlier.contentAuthority?.contentRevision !== revision ||
      earlier.historyHeadSequence !== head.historyHeadSequence || rows.at(-1)?.messageId === edge.messageId) throw mismatch();
    bytes += new TextEncoder().encode(JSON.stringify(rows)).byteLength;
    if (bytes > 4 * 1024 * 1024) {
      throw new MessageAuthorityError("document_range_too_large", 413, "Selection exceeds the history byte budget.");
    }
    messages.unshift(...rows);
    for (const row of rows) missing.delete(row.messageId);
    hasMore = earlier.hasMore;
  }
  return { ...head, messages, hasMore };
}
