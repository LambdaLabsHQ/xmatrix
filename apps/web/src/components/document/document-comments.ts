import {
  CHANNEL_DOCUMENT_SEPARATOR, faceOfSender, pageReferenceSpans,
  type ChannelDocumentCommentReply,
  type ChannelDocumentCommentView,
} from "@xmatrix/protocol";
import type { InlineCommentCollection, InlineCommentThread } from "../dashboard/reduction-request";
import type { TimelineItem } from "../dashboard/workspace-shell-message-model";

/** Live invalidation may have already loaded this thread, even at a later version. */
export function applySavedComment(
  comments: readonly ChannelDocumentCommentView[], saved: ChannelDocumentCommentView,
): readonly ChannelDocumentCommentView[] {
  const index = comments.findIndex(comment => comment.id === saved.id);
  if (index < 0) return [...comments, saved];
  const version = comments[index].version;
  if (version !== undefined && version >= (saved.version ?? 0)) return comments;
  return comments.map((comment, i) => i === index ? saved : comment);
}

export interface PendingCommentSubmission {
  readonly existingIds: ReadonlySet<string>;
  readonly body: string;
  readonly attachmentCount: number;
  readonly authorUserId?: string;
}

export interface PendingCommentDraftSubmission extends PendingCommentSubmission {
  readonly blockId: string;
  readonly crossSource?: boolean;
}

/** True when a live refresh already landed the thread created by an in-flight submit. */
export function hasLandedPendingCommentThread(
  threads: Iterable<InlineCommentThread<TimelineItem>>,
  pending: PendingCommentDraftSubmission,
): boolean {
  for (const thread of threads) {
    if (thread.legacy || pending.existingIds.has(thread.id)) continue;
    if (!pending.crossSource && thread.blockId !== pending.blockId) continue;
    if (thread.parsed.content.trim() !== pending.body) continue;
    if ((thread.root.attachments?.length ?? 0) !== pending.attachmentCount) continue;
    if (thread.root.senderKind && thread.root.senderKind !== "user") continue;
    if (pending.authorUserId && thread.root.senderId && thread.root.senderId !== pending.authorUserId) continue;
    return true;
  }
  return false;
}

/** True when a live refresh already landed the reply created by an in-flight submit. */
export function hasLandedPendingCommentReply(
  entries: ReadonlyArray<{
    readonly id: string;
    readonly body?: string;
    readonly senderKind?: "user" | "agent" | "system" | "app";
    readonly senderId?: string;
    readonly attachments?: readonly unknown[];
  }>,
  pending: PendingCommentSubmission,
): boolean {
  for (const item of entries) {
    if (pending.existingIds.has(item.id)) continue;
    if ((item.body ?? "").trim() !== pending.body) continue;
    if ((item.attachments?.length ?? 0) !== pending.attachmentCount) continue;
    if (item.senderKind && item.senderKind !== "user") continue;
    if (pending.authorUserId && item.senderId && item.senderId !== pending.authorUserId) continue;
    return true;
  }
  return false;
}

function entry(item: ChannelDocumentCommentReply): TimelineItem {
  const name = item.authorLabel;
  return {
    id: item.id, messageId: item.id, author: name, body: item.body, sentAt: item.createdAt,
    senderKind: item.authorKind,
    senderId: item.authorUserId,
    senderInstanceId: item.authorInstanceId,
    face: faceOfSender({
      kind: item.authorKind, label: name, userId: item.authorUserId ?? "", instanceId: item.authorInstanceId,
    }),
    ...(item.attachments?.length ? { attachments: [...item.attachments] } : {}),
  };
}

/** Keep the authorized view outside history, including for Flow-only comments.
 * A page placement locates the card, never a replacement range in Flow. */
export function projectDocumentComments(
  base: InlineCommentCollection<TimelineItem>,
  blocks: ReadonlyMap<string, TimelineItem>,
  comments: readonly ChannelDocumentCommentView[],
  locale: "en" | "zh" = "en",
): InlineCommentCollection<TimelineItem> {
  if (!comments.length) return base;
  const threadById = new Map(base.threadById);
  const threadsByTarget = new Map(base.threadsByTarget);
  for (const comment of comments) {
    if (comment.status === "resolved" || threadById.has(comment.id)) continue;
    const first = comment.sourceSpans?.[0];
    const blockId = first?.placement?.blockId ?? first?.startBlockId ?? comment.startBlockId;
    const host = blockId && blocks.get(blockId);
    if (!blockId || !host || host.recalledAt) continue;
    const start = first?.placement?.tokenStart ?? first?.startCharOffset ?? comment.startCharOffset;
    const endBlockId = first?.endBlockId ?? comment.endBlockId;
    const endCharOffset = first?.endCharOffset ?? comment.endCharOffset;
    // A Memory quote may also appear as unrelated prose in the host. Mount
    // on the exact reference, leaving the excerpt to the source highlighter.
    const pageId = first?.source.kind === "page" ? first.source.pageId : undefined;
    const placement = pageId && first?.placement
      ? pageReferenceSpans(host.body).find(ref => ref.pageId === pageId && ref.start === start)
      : undefined;
    const end = pageId ? placement?.end : endBlockId && endBlockId !== blockId ? host.body.length : endCharOffset;
    const quote = comment.sourceSpans?.map(span => span.quote).join(CHANNEL_DOCUMENT_SEPARATOR)
      || comment.quote || (locale === "zh" ? "（原文已修改）" : "(Original text edited)");
    const range = start !== undefined && end !== undefined && start >= 0 && end > start
      ? { start, end } : undefined;
    // The editor resolves its anchor inside the first block only. Keep the
    // entire quote on the thread for the discussion and multi-block highlight.
    const hostQuote = pageId ? placement?.text ?? "" : first?.quote ?? quote;
    const prefix = range && endBlockId !== blockId && end === host.body.length
      ? host.body.slice(range.start) : undefined;
    const anchorQuote = prefix && hostQuote.startsWith(prefix + CHANNEL_DOCUMENT_SEPARATOR) ? prefix : hostQuote;
    const detached = first?.passage?.kind === "detached" || comment.passage?.kind === "detached"
      || (!first && start !== undefined && start === end && (!endBlockId || endBlockId === blockId));
    const thread: InlineCommentThread<TimelineItem> = {
      id: comment.id, blockId, quote, endBlockId, endCharOffset, annotationVersion: comment.version,
      startCharOffset: start, sourceSpans: comment.sourceSpans,
      parsed: { ...(detached ? { detached: true } : {}),
        exactRange: (first?.passage ?? comment.passage)?.kind === "tree",
        quote: anchorQuote, range: detached ? undefined : range, status: comment.status, content: comment.body },
      root: entry(comment), replies: comment.replies.map(entry),
    };
    threadById.set(thread.id, thread);
    threadsByTarget.set(blockId, [...threadsByTarget.get(blockId) ?? [], thread]);
  }
  return { ...base, threadById, threadsByTarget };
}
