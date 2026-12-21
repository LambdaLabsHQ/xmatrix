import { pageReferenceSpans, type CrossSourceCommentSpan } from "@xmatrix/protocol";
import type { DatabaseTransaction } from "./contracts.js";
import { passageTransition, type RevisionChange } from "./document-crdt.js";

type SourceChange = RevisionChange & { spaceId: string; now: string } & (
  | { pageId: string; previousRevision: number; revision: number }
  | { channelId: string; blockId: string; revision?: number }
);

function spanTransition(input: SourceChange) {
  const project = passageTransition(input);
  const { previousBody, nextBody } = input;
  let before: ReturnType<typeof pageReferenceSpans> | undefined;
  let after: typeof before;
  return (span: CrossSourceCommentSpan): CrossSourceCommentSpan => {
    const { source, placement } = span;
    if (span.passage?.kind === "detached") return span;
    const detached = { ...span, passage: { kind: "detached" as const } };
    if ("pageId" in input) {
      if (source.kind !== "page" || source.pageId !== input.pageId || source.spaceId !== input.spaceId) return span;
      if (span.expectedRevision !== input.previousRevision) return detached;
    } else if (source.kind === "page") {
      if (!placement || placement.blockId !== input.blockId) return span;
      before ??= pageReferenceSpans(previousBody);
      const ref = before.find(r => r.pageId === source.pageId && r.start === placement.tokenStart);
      const moved = ref && project({ start: ref.start, end: ref.end });
      if (!moved) return detached;
      after ??= pageReferenceSpans(nextBody);
      const found = after.find(r => r.start === moved.range.start && r.pageId === source.pageId && r.blockId === ref?.blockId);
      if (!found) return detached;
      return found.start === placement.tokenStart ? span : { ...span, placement: { ...placement, tokenStart: found.start } };
    } else if (source.channelId !== input.channelId || span.startBlockId !== input.blockId
      || (span.endBlockId && span.endBlockId !== input.blockId)) return span;
    const range = { start: span.startCharOffset, end: span.endCharOffset };
    if (previousBody.slice(range.start, range.end) !== span.quote) return detached;
    const moved = project(range, span.passage);
    if (!moved || moved.range.end - moved.range.start > 4000) return detached;
    const { start, end } = moved.range;
    return { ...span, expectedRevision: input.revision ?? span.expectedRevision, startCharOffset: start,
      endCharOffset: end, passage: moved.passage, quote: nextBody.slice(start, end) };
  };
}

async function saveMovedSourceSpansInTx(
  tx: DatabaseTransaction,
  spaceId: string,
  now: string,
  updates: readonly { commentId: string; spans: readonly CrossSourceCommentSpan[] }[],
): Promise<void> {
  if (!updates.length) return;
  if (updates.length === 1) {
    const item = updates[0]!;
    await tx.query({
      name: "source_comment_spans_move_v1",
      text: `UPDATE data.document_comments SET source_spans_json=$3::jsonb,
        payload_json=jsonb_set(payload_json, '{sourceSpans}', $3::jsonb),
        version=version+1, updated_at=GREATEST(updated_at,$4::timestamptz)
        WHERE space_id=$1 AND comment_id=$2 AND cross_source`,
      values: [spaceId, item.commentId, JSON.stringify(item.spans), now], maxRows: 0,
    });
    return;
  }
  await tx.query({
    name: "source_comment_spans_move_batch_v1",
    text: `WITH input_rows AS (
      SELECT comment_id, spans_json
      FROM unnest($2::text[], $3::jsonb[]) AS t(comment_id, spans_json)
    )
    UPDATE data.document_comments c
    SET source_spans_json = i.spans_json,
        payload_json = jsonb_set(c.payload_json, '{sourceSpans}', i.spans_json),
        version = c.version + 1,
        updated_at = GREATEST(c.updated_at, $4::timestamptz)
    FROM input_rows i
    WHERE c.space_id = $1 AND c.comment_id = i.comment_id AND c.cross_source`,
    values: [spaceId, updates.map(u => u.commentId), updates.map(u => JSON.stringify(u.spans)), now],
    maxRows: 0,
  });
}

async function runSourceSpanReanchorInTx(
  tx: DatabaseTransaction,
  input: {
    spaceId: string;
    scopeId: string;
    page: boolean;
    now: string;
    moves: readonly ((span: CrossSourceCommentSpan) => CrossSourceCommentSpan)[];
  },
): Promise<number> {
  if (!input.moves.length) return 0;
  let cursor = "";
  let count = 0;
  for (;;) {
    const rows = await tx.query<{ comment_id: string; source_spans_json: CrossSourceCommentSpan[] }>({
      name: input.page ? "source_page_spans_lock_v1" : "source_channel_spans_lock_v1",
      text: `SELECT comment_id, source_spans_json FROM data.document_comments
        WHERE space_id=$1 AND cross_source AND ${input.page ? "restricted_page_ids @> ARRAY[$2]::text[]" : "channel_id=$2"}
          AND comment_id>$3 ORDER BY comment_id LIMIT 500 FOR UPDATE`,
      values: [input.spaceId, input.scopeId, cursor], maxRows: 500,
    });
    const updates: { commentId: string; spans: readonly CrossSourceCommentSpan[] }[] = [];
    for (const row of rows) {
      cursor = row.comment_id;
      let spans = row.source_spans_json;
      let changed = false;
      for (const move of input.moves) {
        const next = spans.map(move);
        if (next.some((span, i) => span !== spans[i])) {
          spans = next;
          changed = true;
        }
      }
      if (changed) updates.push({ commentId: row.comment_id, spans });
    }
    await saveMovedSourceSpansInTx(tx, input.spaceId, input.now, updates);
    count += updates.length;
    if (rows.length < 500) return count;
  }
}

/** A restricted discussion is never copied onto its public host. Move only
 * the source that owns this revision. Never alter the dual-reader ACL. */
export async function reanchorSourceSpansInTx(tx: DatabaseTransaction, input: SourceChange) {
  const page = "pageId" in input;
  return runSourceSpanReanchorInTx(tx, {
    spaceId: input.spaceId,
    scopeId: page ? input.pageId : input.channelId,
    page,
    now: input.now,
    moves: [spanTransition(input)],
  });
}

/** Locks channel cross-source comments once and applies all edited block transitions in memory. */
export async function reanchorChannelSourceSpansInTx(tx: DatabaseTransaction, input: {
  spaceId: string;
  channelId: string;
  now: string;
  changes: readonly (RevisionChange & { blockId: string; revision?: number })[];
}): Promise<number> {
  return runSourceSpanReanchorInTx(tx, {
    spaceId: input.spaceId,
    scopeId: input.channelId,
    page: false,
    now: input.now,
    moves: input.changes.map(change => spanTransition({
      spaceId: input.spaceId,
      channelId: input.channelId,
      now: input.now,
      ...change,
    })),
  });
}
