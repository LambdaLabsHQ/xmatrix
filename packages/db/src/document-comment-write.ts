import { createCommentTransform } from "@xmatrix/protocol";
import { reanchorSourceSpansInTx } from "./document-source-spans.js";
import type { DatabaseTransaction } from "./contracts.js";
import { passageTransition, type DocumentCrdt } from "./document-crdt.js";
import { lockFlowCommentAnchorsInTx, moveFlowCommentAnchorsInTx } from "./document-comment-control.js";
import type { DocumentCommentMove } from "./message-comment-reanchor.js";

/** Block edits from live sockets and legacy message writers use the same
 * transactional CRDT and carrier locks as range transactions. */
export async function commitFlowBlockInTx(tx: DatabaseTransaction, input: {
  spaceId: string; channelId: string; blockId: string; now: string;
  document: DocumentCrdt; previousBody: string; nextBody: string;
}) {
  const { previousBody, nextBody, blockId } = input;
  const entries = await lockFlowCommentAnchorsInTx(tx, { ...input, blockIds: [blockId] });
  const project = passageTransition(input);
  const rawTransform = createCommentTransform(previousBody, nextBody);
  let changed = await reanchorSourceSpansInTx(tx, input) > 0;
  const moves: DocumentCommentMove[] = [];
  for (const { id, chunkId, version, payload } of entries) {
    if (payload.passage?.kind === "detached") continue;
    if (payload.endChunkId) {
      const isStart = chunkId === blockId;
      const isEnd = !isStart && payload.endChunkId === blockId && payload.endCharOffset !== undefined;
      if (!isStart && !isEnd) continue;
      const spanStart = isStart ? Math.max(0, Math.min(payload.charStart, previousBody.length)) : 0;
      const spanEnd = isStart
        ? Math.max(spanStart, Math.min(payload.charEnd || previousBody.length, previousBody.length))
        : Math.max(0, Math.min(payload.endCharOffset!, previousBody.length));
      if (spanStart === spanEnd) continue;
      const transformed = rawTransform({ start: spanStart, end: spanEnd });
      const anchor = !transformed.range
        ? { charStart: 0, charEnd: 0, passage: { kind: "detached" as const }, quote: payload.quote }
        : isStart
          ? (transformed.range.start !== payload.charStart || transformed.range.end !== payload.charEnd
              ? {
                  charStart: transformed.range.start,
                  charEnd: transformed.range.end,
                  endChunkId: payload.endChunkId,
                  ...(payload.endCharOffset !== undefined ? { endCharOffset: payload.endCharOffset } : {}),
                  quote: payload.quote,
                }
              : null)
          : (transformed.range.end !== payload.endCharOffset
              ? {
                  charStart: payload.charStart,
                  charEnd: payload.charEnd,
                  endChunkId: payload.endChunkId,
                  endCharOffset: transformed.range.end,
                  quote: payload.quote,
                }
              : null);
      if (anchor) moves.push({ id, previousBlockId: chunkId, blockId: chunkId, expectedVersion: version, anchor });
      continue;
    }
    if (payload.charStart === payload.charEnd) continue;
    const range = { start: payload.charStart, end: payload.charEnd };
    const moved = project(range, payload.passage);
    const next = moved?.range;
    const anchor = next ? {
      charStart: next.start, charEnd: next.end, passage: moved.passage,
      quote: nextBody.slice(next.start, next.end).slice(0, 4000).replace(/[\uD800-\uDBFF]$/, ""),
    } : { charStart: 0, charEnd: 0, passage: { kind: "detached" as const }, quote: payload.quote };
    if (anchor.charStart === range.start && anchor.charEnd === range.end && anchor.quote === payload.quote && JSON.stringify(anchor.passage) === JSON.stringify(payload.passage)) continue;
    moves.push({ id, previousBlockId: blockId, blockId, expectedVersion: version, anchor });
  }
  if (moves.length) {
    await moveFlowCommentAnchorsInTx(tx, { ...input, changes: moves });
    changed = true;
  }
  return changed;
}
