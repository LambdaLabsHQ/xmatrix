import { literalMentionSourceOffsets } from "@xmatrix/protocol";

export type MentionSourcePosition = { start: number; end: number };
export type MarkdownAstPosition = { start?: { offset?: number }; end?: { offset?: number } };

/**
 * Absolute UTF-16 offsets of `text` inside `sourceBody` for a chunk-local AST
 * span. When `prepareRichMessageContent` parses a top-level Markdown chunk
 * alone, AST `position.offset` values are relative to that chunk — add
 * `chunkBaseOffset` so mention mapping still lands in the full message body.
 */
export function mentionSourceAbsoluteOffsets(
  sourceBody: string,
  sourcePosition: MentionSourcePosition,
  text: string,
  chunkBaseOffset = 0,
): Map<number, number> | undefined {
  const absStart = sourcePosition.start + chunkBaseOffset;
  const absEnd = sourcePosition.end + chunkBaseOffset;
  if (absStart < 0 || absEnd < absStart || absEnd > sourceBody.length) return undefined;
  const positions = literalMentionSourceOffsets(sourceBody.slice(absStart, absEnd), text);
  if (!positions) return undefined;
  const absolute = new Map<number, number>();
  for (const [local, original] of positions) {
    absolute.set(local, original + absStart);
  }
  return absolute;
}

/**
 * Document-absolute `data-comment-passage` attribute for a Markdown block node,
 * shifting chunk-local AST offsets by `chunkBaseOffset` when rendered under
 * `MarkdownSourceBaseOffsetProvider`.
 */
export function commentPassageAttribute(
  position: MarkdownAstPosition | undefined,
  chunkBaseOffset = 0,
): { "data-comment-passage": string } | Record<string, never> {
  const start = position?.start?.offset;
  const end = position?.end?.offset;
  if (typeof start !== "number" || typeof end !== "number" || end <= start || chunkBaseOffset < 0) {
    return {};
  }
  return { "data-comment-passage": `${start + chunkBaseOffset}:${end + chunkBaseOffset}` };
}
