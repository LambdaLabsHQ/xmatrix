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

/** A restricted discussion is never copied onto its public host. Move only
 * the source that owns this revision. Never alter the dual-reader ACL. */
export async function reanchorSourceSpansInTx(tx: DatabaseTransaction, input: SourceChange) {
  const page = "pageId" in input;
  const move = spanTransition(input);
  let cursor = "";
  let count = 0;
  for (;;) {
    const rows = await tx.query<{ comment_id: string; source_spans_json: CrossSourceCommentSpan[] }>({
      name: page ? "source_page_spans_lock_v1" : "source_channel_spans_lock_v1",
      text: `SELECT comment_id, source_spans_json FROM data.document_comments
        WHERE space_id=$1 AND cross_source AND ${page ? "restricted_page_ids @> ARRAY[$2]::text[]" : "channel_id=$2"}
          AND comment_id>$3 ORDER BY comment_id LIMIT 500 FOR UPDATE`,
      values: [input.spaceId, page ? input.pageId : input.channelId, cursor], maxRows: 500,
    });
    for (const row of rows) {
      cursor = row.comment_id;
      const spans = row.source_spans_json.map(move);
      if (spans.every((span, i) => span === row.source_spans_json[i])) continue;
      await tx.query({
        name: "source_comment_spans_move_v1",
        text: `UPDATE data.document_comments SET source_spans_json=$3::jsonb,
          payload_json=jsonb_set(payload_json, '{sourceSpans}', $3::jsonb),
          version=version+1, updated_at=GREATEST(updated_at,$4::timestamptz)
          WHERE space_id=$1 AND comment_id=$2 AND cross_source`,
        values: [input.spaceId, row.comment_id, JSON.stringify(spans), input.now], maxRows: 0,
      });
      count++;
    }
    if (rows.length < 500) return count;
  }
}
