import { passageTransition, type DocumentCrdt } from "./document-crdt.js";
import { passageBasis, passageOfSourceRange, sourceRangeOfPassage } from "@xmatrix/protocol/page-document";
import type { QueryResultRow } from "pg";
import {
  locateQuoteRangeForReanchor, pageBlockAt, pageBlocks, pageSection,
  pageCommentTransition,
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

export async function bindPageComment(body: string | null, anchor: PageLinkAnchor, selection: PageLinkAnchor, document: DocumentCrdt): Promise<PageLinkAnchor> {
  const detached = (): PageLinkAnchor => ({ quote: anchor.quote, from: {}, to: {}, passage: { kind: "detached" } });
  if (body === null) return detached();
  const source = document.source;
  if (selection.passage) {
    const { passage } = selection;
    if (passage.kind === "detached") return detached();
    if (passage.kind === "tree" && selection.basis === await passageBasis(source.doc)) {
      const { from, to } = passage;
      if (from >= 0 && to > from && to <= source.doc.content.size) {
        const range = sourceRangeOfPassage(source, from, to);
        if (range) return { ...anchor, passage: document.bind({ kind: "tree", from, to }), range };
      }
      return detached();
    }
    if (anchor.range && anchor.range.end <= body.length) {
      const fallback = passageOfSourceRange(source, anchor.range);
      if (body.slice(anchor.range.start, anchor.range.end).trim().slice(0, 1000) === anchor.quote
        || (fallback && source.doc.textBetween(fallback.from, fallback.to, " ", " ").trim().slice(0, 1000) === anchor.quote)) {
        return fallback ? { ...anchor, passage: document.bind(fallback) } : anchor;
      }
    }
    return detached();
  }
  // Older editors emitted canonical offsets. Bind them when the locked source
  // at that exact position confirms the selected words; otherwise keep detached
  // without blocking submission or jumping to another occurrence.
  if (!anchor.range) return anchor;
  if (anchor.range.end > body.length) return detached();
  const passage = passageOfSourceRange(source, anchor.range);
  if (body.slice(anchor.range.start, anchor.range.end).trim().slice(0, 1000) !== anchor.quote
    && (!passage || source.doc.textBetween(passage.from, passage.to, " ", " ").trim().slice(0, 1000) !== anchor.quote)) return detached();
  return passage ? { ...anchor, passage: document.bind(passage) } : anchor;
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
  readonly document?: DocumentCrdt;
  readonly previousRevision?: number;
  readonly revision?: number;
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
      WHERE space_id=$1 AND page_id=$2 AND anchor_json IS NOT NULL
      FOR UPDATE`,
    values: [input.spaceId, input.pageId],
    maxRows: MAX_PAGE_COMMENTS,
  });
  let updatedCount = 0;
  const project = passageTransition(input);
  for (const row of rows) {
    const anchor = row.anchor_json;
    if (!anchor || anchor.passage?.kind === "detached") continue;
    let initial = anchor.range;
    // Pre-range CLI comments stored empty Yjs endpoints and section-local
    // evidence. Try the flat heading block first before widening to its
    // hierarchical subtree so duplicate quotes in deeper subsections do not
    // cause spurious ambiguity or teleportation.
    if (!initial && !anchor.passage && anchor.quote && !Object.keys(anchor.from ?? {}).length && !Object.keys(anchor.to ?? {}).length) {
      const flat = pageBlocks(input.previousBody).find((item) => item.id === row.block_id);
      const flatMatch = flat && locateQuoteRangeForReanchor(input.previousBody.slice(flat.start, flat.end), anchor.quote);
      if (flat && flatMatch) {
        initial = { start: flat.start + flatMatch.start, end: flat.start + flatMatch.end };
      } else {
        const section = pageSection(input.previousBody, row.block_id);
        const match = section && locateQuoteRangeForReanchor(input.previousBody.slice(section.start, section.end), anchor.quote);
        if (section && match) initial = { start: section.start + match.start, end: section.start + match.end };
      }
    }
    if (!initial) continue;
    const moved = project(initial, anchor.passage);
    const range = moved?.range;
    const nextBlockId = range ? pageBlockAt(input.nextBody, range.start) || row.block_id : row.block_id;
    const nextAnchor: PageLinkAnchor = range ? {
      ...anchor, range, passage: moved.passage,
      quote: moved.text?.slice(0, 1000) || anchor.quote,
    } : { quote: anchor.quote, from: {}, to: {}, passage: { kind: "detached" } };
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
