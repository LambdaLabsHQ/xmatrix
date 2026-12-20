import {
  listChannelDocumentCommentsInTx,
  requireDocumentMutationInTx,
  deleteSourceCommentInTx,
  PostgresPageRepository,
  readChannelDocumentCommentInTx,
  upsertDocumentCommentInTx,
  type AuthorityDatabase,
  type PagePrincipal,
  type StoredDocumentCommentRow,
} from "@xmatrix/db";
import type {
  ChannelDocumentCommentCreateRequest,
  ChannelDocumentCommentPayload,
  ChannelDocumentCommentUpdateRequest,
  ChannelDocumentCommentView,
  CrossSourceCommentSpan,
} from "@xmatrix/protocol";
import type { AuthUser } from "./auth";
import {
  alignDocumentWindowToToken,
  locateDocumentAnchor,
  type ChannelDocumentWindow,
} from "./channel-document-adapter";
import { DocumentTransactionHttpError, type DocumentWriteActor } from "./document-transactions";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { postgresCachedMessageRoute, withPostgresMessageRequestScope } from "./postgres-message-authority";
import { runPrincipalOf } from "./run-principal";
import type { Env } from "./types";

function projectStoredCommentToView(
  row: StoredDocumentCommentRow,
  window: ChannelDocumentWindow,
): ChannelDocumentCommentView {
  const flowSpan = row.sourceSpans.find((s) => s.source.kind === "flow");
  const startBlockId = row.anchorBlockId ?? flowSpan?.startBlockId;
  const endBlockId = row.endBlockId ?? flowSpan?.endBlockId ?? startBlockId;
  const startChunk = startBlockId ? window.chunks.find((ch) => ch.chunkId === startBlockId) : undefined;
  const endChunk = endBlockId ? window.chunks.find((ch) => ch.chunkId === endBlockId) : undefined;
  const docStart = startChunk ? startChunk.start + Math.min(row.payload.charStart, startChunk.body.length) : 0;
  const docEnd = endChunk
    ? endChunk.start + Math.min(row.payload.endCharOffset ?? row.payload.charEnd, endChunk.body.length)
    : docStart;
  return {
    id: row.commentId,
    version: row.version,
    docStart,
    docEnd: Math.max(docStart, docEnd),
    ...(startBlockId ? { startBlockId, startCharOffset: row.payload.charStart } : {}),
    ...(endBlockId
      ? { endBlockId, endCharOffset: row.payload.endCharOffset ?? row.payload.charEnd }
      : {}),
    quote: row.payload.quote,
    body: row.payload.body,
    status: row.payload.status,
    authorLabel: row.payload.authorLabel,
    authorKind: row.payload.authorKind,
    createdAt: row.payload.createdAt,
    ...(row.payload.resolvedAt ? { resolvedAt: row.payload.resolvedAt } : {}),
    ...(row.payload.resolvedBy ? { resolvedBy: row.payload.resolvedBy } : {}),
    ...(row.sourceSpans.length > 0 ? { sourceSpans: row.sourceSpans } : {}),
    ...(row.crossSource ? { crossSource: true } : {}),
    replies: row.payload.replies,
  };
}

async function canReadAllRestrictedPages(
  pageRepo: PostgresPageRepository,
  spaceId: string,
  principal: PagePrincipal,
  pageIds: readonly string[],
  cache: Map<string, boolean>,
): Promise<boolean> {
  for (const pageId of pageIds) {
    let allowed = cache.get(pageId);
    if (allowed === undefined) {
      try {
        await pageRepo.access({
          requestId: crypto.randomUUID(),
          spaceId,
          pageId,
          principal,
        });
        allowed = true;
      } catch {
        allowed = false;
      }
      cache.set(pageId, allowed);
    }
    if (!allowed) return false;
  }
  return true;
}

export function applyDocumentCommentUpdatePayload(
  existing: ChannelDocumentCommentPayload,
  update: ChannelDocumentCommentUpdateRequest,
  authorLabel: string,
  authorKind: "user" | "agent",
  now: string,
): ChannelDocumentCommentPayload {
  if (update.action === "reply") {
    return {
      ...existing,
      replies: [
        ...existing.replies,
        {
          id: crypto.randomUUID(),
          body: update.body,
          authorLabel,
          authorKind,
          createdAt: now,
        },
      ],
    };
  }
  if (update.action === "resolve") {
    return { ...existing, status: "resolved", resolvedAt: now, resolvedBy: authorLabel };
  }
  const { resolvedAt: _ra, resolvedBy: _rb, ...rest } = existing;
  return { ...rest, status: update.action === "resolving" ? "resolving" : "open" };
}

async function withChannelCommentDb<T>(
  env: Env,
  input: {
    readonly channelId: string;
    readonly requestId: string;
    readonly authorityDatabase?: AuthorityDatabase;
  },
  fn: (ctx: {
    readonly db: AuthorityDatabase;
    readonly spaceId: string;
    readonly placement: { readonly spaceId: string; readonly shardId: string; readonly placementEpoch: number };
  }) => Promise<T>,
): Promise<T> {
  return withPostgresMessageRequestScope(env, async (scope) => {
    const db = input.authorityDatabase ?? scope.recoveryDatabase;
    const route = await postgresCachedMessageRoute(env, input.channelId, input.requestId, { database: db });
    const placement = {
      spaceId: route.placement.spaceId,
      shardId: route.placement.shardId,
      placementEpoch: route.placement.placementEpoch,
    };
    return fn({ db, spaceId: route.placement.spaceId, placement });
  });
}

/**
 * Creates a cross-source (Flow <-> embedded Memory Page) document comment in
 * `data.document_comments`, verifying BOTH Flow and Page access, same-Space
 * containment, embedded placement validity, and exact revision/quote parity.
 */
export async function createCrossSourceDocumentComment(
  env: Env,
  input: {
    readonly channelId: string;
    readonly authUser: AuthUser;
    readonly actor: DocumentWriteActor;
    readonly authorLabel: string;
    readonly window: ChannelDocumentWindow;
    readonly request: ChannelDocumentCommentCreateRequest & {
      readonly sourceSpans: readonly CrossSourceCommentSpan[];
    };
    readonly authorityDatabase?: AuthorityDatabase;
  },
): Promise<ChannelDocumentCommentView> {
  const { channelId, authUser, actor, authorLabel, window, request } = input;
  const pagePrincipal = runPrincipalOf(authUser);
  const requestId = `doc-comment-create:${crypto.randomUUID()}`;

  return withChannelCommentDb(env, { channelId, requestId, authorityDatabase: input.authorityDatabase }, async ({ db, spaceId, placement }) => {
    const pageRepo = new PostgresPageRepository(db, pageRepositoryOptions(env));

    if (request.windowToken) {
      const aligned = alignDocumentWindowToToken(window, request.windowToken);
      if (!aligned.ok) {
        throw new DocumentTransactionHttpError(aligned.code, 409, aligned.error);
      }
    }

    const restrictedPageIds: string[] = [];
    let anchorBlockId: string | null = null;
    let endBlockId: string | null = null;
    let startCharOffset = 0;
    let endCharOffset = 0;

    for (const span of request.sourceSpans) {
      if (span.source.kind === "flow") {
        if (span.source.channelId !== channelId) {
          throw new DocumentTransactionHttpError(
            "invalid_request",
            400,
            "Flow span in cross-source comment must target the host Channel.",
          );
        }
        const actualRev = window.view.contentRevision ?? 0;
        if (span.expectedRevision !== actualRev) {
          throw new DocumentTransactionHttpError(
            "revision_conflict",
            409,
            `Flow revision changed (expected ${span.expectedRevision}, current ${actualRev}).`,
          );
        }
        const located = locateDocumentAnchor(window, {
          startBlockId: span.startBlockId!,
          startCharOffset: span.startCharOffset,
          endBlockId: span.endBlockId ?? span.startBlockId!,
          endCharOffset: span.endCharOffset,
        });
        if (!located.ok) {
          throw new DocumentTransactionHttpError(located.code, 409, located.error);
        }
        if (located.anchor.text !== span.quote) {
          throw new DocumentTransactionHttpError(
            "revision_conflict",
            409,
            "Flow excerpt changed since the comment selection was captured.",
          );
        }
        if (!anchorBlockId) {
          anchorBlockId = located.anchor.startChunkId;
          startCharOffset = located.anchor.startCharOffset;
        }
        endBlockId = located.anchor.endChunkId;
        endCharOffset = located.anchor.endCharOffset;
      } else {
        const pageSource = span.source;
        if (pageSource.spaceId !== spaceId) {
          throw new DocumentTransactionHttpError(
            "document_readonly",
            403,
            "Cross-Space document comments are not supported.",
          );
        }
        if (!span.placement) {
          throw new DocumentTransactionHttpError("window_mismatch", 409, "An embedded Page placement is required.");
        }
        {
          const hostChunk = window.chunks.find((ch) => ch.chunkId === span.placement!.blockId);
          const hasPlacement = hostChunk?.transclusions?.some(
            (ref) => ref.pageId === pageSource.pageId && ref.tokenStart === span.placement!.tokenStart,
          );
          if (!hasPlacement) {
            throw new DocumentTransactionHttpError(
              "window_mismatch",
              409,
              "Embedded Memory Page reference moved or was removed.",
            );
          }
          if (!anchorBlockId) {
            anchorBlockId = hostChunk!.chunkId;
            startCharOffset = span.placement.tokenStart;
            endBlockId = hostChunk!.chunkId;
            endCharOffset = span.placement.tokenStart;
          }
        }
        const read = await pageRepo.read({
          requestId: crypto.randomUUID(),
          spaceId,
          pageId: span.source.pageId,
          principal: pagePrincipal,
        });
        if (read.page.headRevision !== span.expectedRevision) {
          throw new DocumentTransactionHttpError(
            "revision_conflict",
            409,
            `Page revision changed (expected ${span.expectedRevision}, current ${read.page.headRevision}).`,
          );
        }
        const actualPageSlice = read.page.body.slice(span.startCharOffset, span.endCharOffset);
        if (actualPageSlice !== span.quote) {
          throw new DocumentTransactionHttpError(
            "revision_conflict",
            409,
            "Embedded Memory Page excerpt changed since the comment selection was captured.",
          );
        }
        restrictedPageIds.push(span.source.pageId);
      }
    }

    const now = new Date().toISOString();
    const commentId = crypto.randomUUID();
    if (!restrictedPageIds.length) {
      throw new DocumentTransactionHttpError("invalid_request", 400, "Source comments require an embedded Page.");
    }
    const combinedQuote = request.quote ?? request.sourceSpans.map((s) => s.quote).filter(Boolean).join("\n\n");
    const payload: ChannelDocumentCommentPayload = {
      charStart: startCharOffset,
      charEnd: endCharOffset,
      ...(endBlockId && endBlockId !== anchorBlockId
        ? { endChunkId: endBlockId, endCharOffset }
        : {}),
      quote: combinedQuote,
      body: request.body,
      status: "open",
      authorLabel,
      authorKind: actor.principal.kind,
      createdAt: now,
      sourceSpans: request.sourceSpans,
      crossSource: restrictedPageIds.length > 0,
      replies: [],
    };

    const stored = await db.transaction(
      { requestId, operation: "document.comment.create", placement },
      async (tx) => {
        await requireDocumentMutationInTx(tx, spaceId, channelId, actor.principal);
        return upsertDocumentCommentInTx(tx, {
          spaceId,
          channelId,
          commentId,
          anchorBlockId,
          endBlockId,
          crossSource: restrictedPageIds.length > 0,
          sourceSpans: request.sourceSpans,
          restrictedPageIds,
          payload,
          authorUserId: actor.principal.id,
          authorLabel,
          expectedVersion: 0,
          now,
        });
      },
    );

    return projectStoredCommentToView(stored, window);
  });
}

/**
 * Lists unified document comments from `data.document_comments`, enforcing
 * dual-reader Page permissions fail-closed so no restricted Page excerpt or
 * thread ever leaks to a Channel reader who lacks access to that Page.
 */
export async function listAuthorizedCrossSourceDocumentComments(
  env: Env,
  input: {
    readonly channelId: string;
    readonly authUser: AuthUser;
    readonly window: ChannelDocumentWindow;
    readonly includeResolved?: boolean;
    readonly authorityDatabase?: AuthorityDatabase;
  },
): Promise<ChannelDocumentCommentView[]> {
  const { channelId, authUser, window, includeResolved } = input;
  const pagePrincipal = runPrincipalOf(authUser);
  const requestId = `doc-comment-list:${crypto.randomUUID()}`;

  return withChannelCommentDb(env, { channelId, requestId, authorityDatabase: input.authorityDatabase }, async ({ db, spaceId, placement }) => {
    const rows = await db.transaction(
      { requestId, operation: "document.comment.list", placement },
      (tx) => listChannelDocumentCommentsInTx(tx, { spaceId, channelId, includeResolved }),
    );
    if (rows.length === 0) return [];

    const pageRepo = new PostgresPageRepository(db, pageRepositoryOptions(env));
    const accessCache = new Map<string, boolean>();
    const visible: ChannelDocumentCommentView[] = [];
    for (const row of rows) {
      if (!row.crossSource) continue;
      if (row.restrictedPageIds.length > 0) {
        const ok = await canReadAllRestrictedPages(
          pageRepo,
          spaceId,
          pagePrincipal,
          row.restrictedPageIds,
          accessCache,
        );
        if (!ok) continue;
      }
      visible.push(projectStoredCommentToView(row, window));
    }
    return visible;
  });
}

/**
 * Updates (reply / resolving / resolve / reopen) a comment stored in
 * `data.document_comments`, re-checking dual-reader Page access fail-closed.
 * Returns `null` when `commentId` is not in `data.document_comments` (caller
 * falls back to legacy `data.message_annotations`).
 */
export async function updateCrossSourceDocumentComment(
  env: Env,
  input: {
    readonly channelId: string;
    readonly commentId: string;
    readonly authUser: AuthUser;
    readonly actor: DocumentWriteActor;
    readonly authorLabel: string;
    readonly window: ChannelDocumentWindow;
    readonly update: ChannelDocumentCommentUpdateRequest;
    readonly authorityDatabase?: AuthorityDatabase;
  },
): Promise<ChannelDocumentCommentView | null> {
  const { channelId, commentId, authUser, actor, authorLabel, window, update } = input;
  const pagePrincipal = runPrincipalOf(authUser);
  const requestId = `doc-comment-update:${crypto.randomUUID()}`;

  return withChannelCommentDb(env, { channelId, requestId, authorityDatabase: input.authorityDatabase }, async ({ db, spaceId, placement }) => {
    const existing = await db.transaction(
      { requestId, operation: "document.comment.read", placement },
      (tx) => readChannelDocumentCommentInTx(tx, { spaceId, channelId, commentId }),
    );
    // Legacy annotation mirrors follow their original write path, including delete.
    if (!existing?.crossSource) return null;

    if (existing.restrictedPageIds.length > 0) {
      const pageRepo = new PostgresPageRepository(db, pageRepositoryOptions(env));
      const allowed = await canReadAllRestrictedPages(
        pageRepo,
        spaceId,
        pagePrincipal,
        existing.restrictedPageIds,
        new Map(),
      );
      if (!allowed) {
        throw new DocumentTransactionHttpError("comment_not_found", 404, "Document comment not found");
      }
    }

    const now = new Date().toISOString();
    if (update.action === "delete") {
      if (update.source !== "annotation" || actor.principal.kind !== "user" ||
          existing.payload.authorKind !== "user" || existing.authorUserId !== actor.principal.id) {
        throw new DocumentTransactionHttpError("forbidden", 403, "Only the author can delete this discussion.");
      }
      const removed = await db.transaction(
        { requestId, operation: "document.comment.delete", placement },
        (tx) => deleteSourceCommentInTx(tx, {
          spaceId, channelId, principal: actor.principal, commentId, version: update.version,
        }),
      );
      if (!removed) throw new DocumentTransactionHttpError("annotation_version_conflict", 409, "The discussion changed. Refresh and try again.");
      return projectStoredCommentToView(existing, window);
    }
    const nextPayload = applyDocumentCommentUpdatePayload(
      existing.payload,
      update,
      authorLabel,
      actor.principal.kind,
      now,
    );

    const updated = await db.transaction(
      { requestId, operation: "document.comment.update", placement },
      async (tx) => {
        await requireDocumentMutationInTx(tx, spaceId, channelId, actor.principal);
        return upsertDocumentCommentInTx(tx, {
          spaceId,
          channelId,
          commentId: existing.commentId,
          anchorBlockId: existing.anchorBlockId,
          endBlockId: existing.endBlockId,
          crossSource: existing.crossSource,
          sourceSpans: existing.sourceSpans,
          restrictedPageIds: existing.restrictedPageIds,
          payload: nextPayload,
          authorUserId: existing.authorUserId,
          authorLabel: existing.authorLabel,
          expectedVersion: existing.version,
          now,
        });
      },
    );

    return projectStoredCommentToView(updated, window);
  });
}
