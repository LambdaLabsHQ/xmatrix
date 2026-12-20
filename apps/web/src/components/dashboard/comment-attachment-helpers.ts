import { channelMediaHash, shownInline } from "./inline-attachments";
import { attachmentKind, parseMarkdown, type ChannelAttachment } from "@xmatrix/protocol";
import type { Nodes } from "mdast";
import { attachmentPlaceFromSrc } from "./page-doc-hast";

export interface CommentGalleryItem {
  /** Stable unique origin/selection key across the comment card (e.g. `${entryId}:${attachment.id}`). */
  readonly key: string;
  readonly messageId?: string;
  readonly attachment: ChannelAttachment;
}

export interface CommentAttachmentEntryLike {
  readonly id: string;
  readonly messageId?: string;
  readonly body?: string;
  readonly attachments?: readonly ChannelAttachment[];
}

/** Matches main timeline image classification (`kind === "image"` or image MIME/filename). */
export function isCommentImageAttachment(
  attachment: Pick<ChannelAttachment, "kind" | "mimeType" | "name">,
): boolean {
  if (attachment.kind === "image") return true;
  if (attachment.kind === "video" || attachment.kind === "markdown") return false;
  return attachmentKind(attachment.mimeType, attachment.name) === "image";
}

export function commentAttachmentOriginKey(entryId: string, attachmentId: string): string {
  return `${entryId}:${attachmentId}`;
}

/**
 * Finds 1-based `attachment:<n>` image slots actually rendered as Markdown image nodes
 * inside a comment entry body (ignoring code spans / fenced blocks).
 */
export function collectInlineCommentAttachmentPlaces(
  markdown: string | undefined,
  attachmentCount: number,
): ReadonlySet<number | string> {
  const places = new Set<number | string>();
  if (!markdown || attachmentCount <= 0 || !markdown.includes("](")) return places;
  const visit = (node: Nodes) => {
    if (node.type === "image") {
      const place = attachmentPlaceFromSrc(node.url);
      if (typeof place === "string") places.add(channelMediaHash(place)!);
      else if (place !== null && place >= 1 && place <= attachmentCount) {
        places.add(place);
      }
    }
    if ("children" in node) {
      for (const child of node.children) visit(child);
    }
  };
  visit(parseMarkdown(markdown));
  return places;
}

/** Returns attachments not already rendered inline via `![alt](attachment:<n>)`. */
export function unplacedCommentAttachments(
  attachments: readonly ChannelAttachment[] | undefined,
  inlinePlaces: ReadonlySet<number | string>,
): readonly ChannelAttachment[] {
  if (!attachments || attachments.length === 0) return [];
  if (inlinePlaces.size === 0) return attachments;
  return attachments.filter((file, index) => !shownInline(inlinePlaces, file, index));
}

/**
 * Collects all image attachments visible in a comment thread card in reading order
 * (entry order, then attachment slot order) for multi-image lightbox navigation.
 */
export function collectCommentGalleryItems(
  entries: readonly CommentAttachmentEntryLike[],
): readonly CommentGalleryItem[] {
  const items: CommentGalleryItem[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    if (!entry.attachments || entry.attachments.length === 0) continue;
    for (const attachment of entry.attachments) {
      if (!isCommentImageAttachment(attachment)) continue;
      const key = commentAttachmentOriginKey(entry.id, attachment.id);
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({
        key,
        ...(entry.messageId ? { messageId: entry.messageId } : {}),
        attachment,
      });
    }
  }
  return items;
}
