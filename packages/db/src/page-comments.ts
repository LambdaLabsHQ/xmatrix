import type { QueryResultRow } from "pg";
import {
  locateQuoteRangeForReanchor,
  pageBlockAt,
  pageCommentTransition,
  pageSection,
  reanchorCommentSpan,
  type InlineCommentRange,
  type PageComment,
  type PageCommentReply,
  type PageCommentStatus,
  type PageLinkAnchor,
} from "@xmatrix/protocol";
import type { DatabaseTransaction } from "./contracts.js";
import { PageControlError } from "./page-control.js";

const MAX_PAGE_COMMENTS = 500;
const MAX_COMMENT_BODY_CHARS = 16_000;
const MAX_COMMENT_REPLIES = 200;

interface PageCommentRow extends QueryResultRow {
  comment_id: string;
  page_id: string;
  block_id: string;
  anchor_json: PageLinkAnchor | null;
  body: string;
  status: PageCommentStatus;
  author_kind: "user" | "agent";
  author_id: string;
  author_label: string;
  replies_json: PageCommentReply[] | null;
  promoted_conversation_id: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  resolved_at: Date | string | null;
  resolved_by: string | null;
}

const COMMENT_COLUMNS = [
  "comment_id", "page_id", "block_id", "anchor_json", "body", "status",
  "author_kind", "author_id", "author_label", "replies_json",
  "promoted_conversation_id", "created_at", "updated_at", "resolved_at", "resolved_by",
].join(",");

function iso(value: Date | string): string {
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

function commentBody(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new PageControlError("invalid_request", 400, "Comment body must be text");
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_COMMENT_BODY_CHARS) {
    throw new PageControlError("invalid_request", 400, `Comment body must be 1-${MAX_COMMENT_BODY_CHARS} characters`);
  }
  return trimmed;
}

function commentOf(row: PageCommentRow): PageComment {
  return {
    commentId: row.comment_id,
    pageId: row.page_id,
    blockId: row.block_id,
    anchor: row.anchor_json ?? null,
    body: row.body,
    status: row.status,
    authorKind: row.author_kind,
    authorId: row.author_id,
    authorLabel: row.author_label,
    replies: Array.isArray(row.replies_json) ? row.replies_json : [],
    promotedConversationId: row.promoted_conversation_id ?? null,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    resolvedAt: row.resolved_at === null ? null : iso(row.resolved_at),
    resolvedBy: row.resolved_by ?? null,
  };
}

export async function listPageCommentsInTx(
  tx: DatabaseTransaction,
  spaceId: string,
  pageId: string,
  includeResolved = false,
): Promise<PageComment[]> {
  const rows = await tx.query<PageCommentRow>({
    name: includeResolved ? "page_comments_list_all_v1" : "page_comments_list_open_v1",
    text: includeResolved
      ? `SELECT ${COMMENT_COLUMNS} FROM data.page_comments
          WHERE space_id=$1 AND page_id=$2
          ORDER BY created_at ASC, comment_id ASC LIMIT ${MAX_PAGE_COMMENTS}`
      : `SELECT ${COMMENT_COLUMNS} FROM data.page_comments
          WHERE space_id=$1 AND page_id=$2 AND status <> 'resolved'
          ORDER BY created_at ASC, comment_id ASC LIMIT ${MAX_PAGE_COMMENTS}`,
    values: [spaceId, pageId],
    maxRows: MAX_PAGE_COMMENTS,
  });
  return rows.map(commentOf);
}

export interface PageCommentAuthor {
  readonly kind: "user" | "agent";
  readonly id: string;
  readonly label: string;
}

async function lockPageCommentInTx(
  tx: DatabaseTransaction,
  spaceId: string,
  pageId: string,
  commentId: string,
): Promise<PageCommentRow> {
  const existing = (await tx.query<PageCommentRow>({
    name: "page_comment_lock_v1",
    text: `SELECT ${COMMENT_COLUMNS} FROM data.page_comments
      WHERE space_id=$1 AND page_id=$2 AND comment_id=$3 FOR UPDATE`,
    values: [spaceId, pageId, commentId],
    maxRows: 1,
  }))[0];
  if (!existing) throw new PageControlError("page_comment_not_found", 404);
  return existing;
}

export async function createPageCommentInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly pageId: string;
    readonly blockId: string;
    readonly anchor: PageLinkAnchor | null;
    readonly body: unknown;
    readonly author: PageCommentAuthor;
  },
): Promise<PageComment> {
  const body = commentBody(input.body);
  const now = new Date().toISOString();
  const commentId = crypto.randomUUID();
  const row = (await tx.query<PageCommentRow>({
    name: "page_comment_create_v1",
    text: `INSERT INTO data.page_comments (
        space_id, page_id, comment_id, block_id, anchor_json, body, status,
        author_kind, author_id, author_label, replies_json, promoted_conversation_id,
        created_at, updated_at, resolved_at, resolved_by
      ) VALUES ($1,$2,$3,$4,$5::jsonb,$6,'open',$7,$8,$9,'[]'::jsonb,NULL,$10,$10,NULL,NULL)
      RETURNING ${COMMENT_COLUMNS}`,
    values: [
      input.spaceId,
      input.pageId,
      commentId,
      input.blockId,
      input.anchor ? JSON.stringify(input.anchor) : null,
      body,
      input.author.kind,
      input.author.id,
      input.author.label.slice(0, 200),
      now,
    ],
    maxRows: 1,
  }))[0]!;
  return commentOf(row);
}

export async function replyPageCommentInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly pageId: string;
    readonly commentId: string;
    readonly body: unknown;
    readonly author: PageCommentAuthor;
  },
): Promise<PageComment> {
  const body = commentBody(input.body);
  const existing = await lockPageCommentInTx(tx, input.spaceId, input.pageId, input.commentId);
  const replies = Array.isArray(existing.replies_json) ? existing.replies_json : [];
  if (replies.length >= MAX_COMMENT_REPLIES) {
    throw new PageControlError("page_comment_replies_limit", 409, "This comment reached the reply limit; promote it to a Channel.");
  }
  const now = new Date().toISOString();
  const nextReplies: PageCommentReply[] = [
    ...replies,
    {
      id: crypto.randomUUID(),
      body,
      authorKind: input.author.kind,
      authorId: input.author.id,
      authorLabel: input.author.label.slice(0, 200),
      createdAt: now,
    },
  ];
  const row = (await tx.query<PageCommentRow>({
    name: "page_comment_reply_v1",
    text: `UPDATE data.page_comments
      SET replies_json=$4::jsonb, updated_at=GREATEST(updated_at, $5::timestamptz)
      WHERE space_id=$1 AND page_id=$2 AND comment_id=$3
      RETURNING ${COMMENT_COLUMNS}`,
    values: [input.spaceId, input.pageId, input.commentId, JSON.stringify(nextReplies), now],
    maxRows: 1,
  }))[0]!;
  return commentOf(row);
}

export async function updatePageCommentInTx(
  tx: DatabaseTransaction,
  input: {
    readonly spaceId: string;
    readonly pageId: string;
    readonly commentId: string;
    readonly status?: PageCommentStatus;
    readonly promotedConversationId?: string;
    readonly canEdit: boolean;
    readonly actorLabel: string;
  },
): Promise<PageComment> {
  const existing = await lockPageCommentInTx(tx, input.spaceId, input.pageId, input.commentId);

  if (input.status !== undefined && input.status !== "open" && input.status !== "resolving" && input.status !== "resolved") {
    throw new PageControlError("invalid_request", 400, "Invalid comment status");
  }
  const transition = input.status !== undefined
    ? pageCommentTransition({
        currentStatus: existing.status,
        action: input.status === "open" ? "reopen" : input.status === "resolving" ? "resolve" : "force_resolve",
        canEdit: input.canEdit,
        hasAiTarget: input.status === "resolving",
        alreadyPromoted: Boolean(existing.promoted_conversation_id),
      })
    : pageCommentTransition({
        currentStatus: existing.status,
        action: input.promotedConversationId !== undefined ? "promote" : "reply",
        canEdit: input.canEdit,
        hasAiTarget: Boolean(existing.promoted_conversation_id),
        alreadyPromoted: Boolean(existing.promoted_conversation_id),
      });
  if (!transition.allowed && !(input.status === "resolving" && existing.status === "resolving")) {
    throw new PageControlError("page_edit_forbidden", 403);
  }
  const nextStatus = transition.nextStatus;
  const now = new Date().toISOString();
  const nextResolvedAt = transition.stampsResolved
    ? (existing.resolved_at === null ? now : iso(existing.resolved_at))
    : null;
  const nextResolvedBy = transition.stampsResolved
    ? (existing.resolved_by ?? input.actorLabel.slice(0, 200))
    : null;
  const nextPromoted = input.promotedConversationId !== undefined
    ? input.promotedConversationId
    : existing.promoted_conversation_id;

  const row = (await tx.query<PageCommentRow>({
    name: "page_comment_update_v1",
    text: `UPDATE data.page_comments
      SET status=$4, promoted_conversation_id=$5, resolved_at=$6::timestamptz,
          resolved_by=$7, updated_at=GREATEST(updated_at, $8::timestamptz)
      WHERE space_id=$1 AND page_id=$2 AND comment_id=$3
      RETURNING ${COMMENT_COLUMNS}`,
    values: [
      input.spaceId,
      input.pageId,
      input.commentId,
      nextStatus,
      nextPromoted,
      nextResolvedAt,
      nextResolvedBy,
      now,
    ],
    maxRows: 1,
  }))[0]!;
  return commentOf(row);
}

/**
 * Re-anchors all open in-place comments on a Memory Page when its Markdown
 * changes from `previousBody` to `nextBody`, keeping `anchor_json.range`,
 * `anchor_json.quote`, and `block_id` aligned with the new text.
 */
export interface ReanchorPageCommentsInput {
  readonly spaceId: string;
  readonly pageId: string;
  readonly previousBody: string;
  readonly nextBody: string;
  readonly now: string;
}

export async function reanchorPageCommentsInTx(
  tx: DatabaseTransaction,
  input: ReanchorPageCommentsInput,
): Promise<number> {
  if (input.previousBody === input.nextBody) return 0;
  const rows = await tx.query<PageCommentRow>({
    name: "page_comments_reanchor_lock_v1",
    text: `SELECT ${COMMENT_COLUMNS} FROM data.page_comments
      WHERE space_id=$1 AND page_id=$2 AND status <> 'resolved'
      FOR UPDATE`,
    values: [input.spaceId, input.pageId],
    maxRows: MAX_PAGE_COMMENTS,
  });
  let updatedCount = 0;
  for (const row of rows) {
    const anchor = row.anchor_json;
    if (!anchor) continue;
    let initialRange: InlineCommentRange | undefined = anchor.range;
    if (!initialRange && anchor.quote && row.block_id) {
      const section = pageSection(input.previousBody, row.block_id);
      if (section) {
        const local = locateQuoteRangeForReanchor(
          input.previousBody.slice(section.start, section.end),
          anchor.quote,
        );
        if (local) {
          initialRange = { start: section.start + local.start, end: section.start + local.end };
        }
      }
    }
    const reanchored = reanchorCommentSpan({
      previousBody: input.previousBody,
      nextBody: input.nextBody,
      range: initialRange,
      quote: anchor.quote,
    });
    if (reanchored.status === "unmatched" || !reanchored.changed) continue;

    let nextAnchor: PageLinkAnchor;
    let nextBlockId = row.block_id;
    if (reanchored.status === "deleted") {
      const { range: _dropped, ...rest } = anchor;
      nextAnchor = rest;
    } else {
      nextAnchor = {
        ...anchor,
        quote: reanchored.quote ?? anchor.quote,
        ...(reanchored.range ? { range: reanchored.range } : {}),
      };
      if (reanchored.range) {
        const mappedBlock = pageBlockAt(input.nextBody, reanchored.range.start);
        if (mappedBlock) nextBlockId = mappedBlock;
      }
    }

    const nextAnchorJson = JSON.stringify(nextAnchor);
    if (nextBlockId === row.block_id && nextAnchorJson === JSON.stringify(anchor)) continue;

    await tx.query({
      name: "page_comment_reanchor_update_v1",
      text: `UPDATE data.page_comments
        SET block_id=$4, anchor_json=$5::jsonb, updated_at=GREATEST(updated_at, $6::timestamptz)
        WHERE space_id=$1 AND page_id=$2 AND comment_id=$3`,
      values: [input.spaceId, input.pageId, row.comment_id, nextBlockId, nextAnchorJson, input.now],
      maxRows: 0,
    });
    updatedCount += 1;
  }
  return updatedCount;
}
