import { literalMentionSourceOffsets } from "@xmatrix/protocol";

export type MentionSourcePosition = { start: number; end: number };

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
