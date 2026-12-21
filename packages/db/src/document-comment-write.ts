import { reanchorSourceSpansInTx } from "./document-source-spans.js";
import type { DatabaseTransaction } from "./contracts.js";
import { passageTransition, type DocumentCrdt, type TreeEdit } from "./document-crdt.js";
import { lockFlowCommentAnchorsInTx, moveFlowCommentAnchorInTx } from "./document-comment-control.js";

/** Block edits from live sockets and legacy message writers use the same
 * transactional CRDT and carrier locks as range transactions. */
export async function commitFlowBlockInTx(tx: DatabaseTransaction, input: {
  spaceId: string; channelId: string; blockId: string; now: string;
  document: DocumentCrdt; previousBody: string; nextBody: string; edits?: readonly TreeEdit[];
}) {
  const { previousBody, nextBody, blockId, edits } = input;
  const { document } = input;
  const entries = await lockFlowCommentAnchorsInTx(tx, { ...input, blockIds: [blockId] });
  const project = passageTransition({ previousBody, nextBody, document, exact: Boolean(edits?.length) });
  let changed = await reanchorSourceSpansInTx(tx, { ...input, exact: Boolean(edits?.length) }) > 0;
  for (const { id, version, payload } of entries) {
    if (payload.passage?.kind === "detached" || payload.charStart === payload.charEnd || payload.endChunkId) continue;
    const range = { start: payload.charStart, end: payload.charEnd };
    const moved = project(range, payload.passage);
    const next = moved?.range;
    const anchor = next ? {
      charStart: next.start, charEnd: next.end, passage: moved.passage,
      quote: nextBody.slice(next.start, next.end).slice(0, 4000).replace(/[\uD800-\uDBFF]$/, ""),
    } : { charStart: 0, charEnd: 0, passage: { kind: "detached" as const }, quote: payload.quote };
    if (anchor.charStart === range.start && anchor.charEnd === range.end && anchor.quote === payload.quote && JSON.stringify(anchor.passage) === JSON.stringify(payload.passage)) continue;
    await moveFlowCommentAnchorInTx(tx, {
      ...input, change: { id, previousBlockId: blockId, blockId, expectedVersion: version, anchor },
    });
    changed = true;
  }
  return changed;
}
