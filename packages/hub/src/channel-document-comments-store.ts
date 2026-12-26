import { flowDocumentInTx, saveFlowDocumentInTx } from "@xmatrix/db";
import {
  canReadAllPagesInTx,
  listChannelDocumentCommentsInTx, readSpaceCommandReplay, storeSpaceCommandReplay,
  requireDocumentMutationInTx,
  deleteSourceCommentInTx,
  PostgresPageRepository, PostgresMessageRepository, requireDocumentReadCapability,
  singleReadStatements,
  type DatabaseTransaction,
  readAuthorizedChannelDocumentCommentInTx,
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
import { prepareDocumentCommentUploads, relayContentRepository } from "./relay-r2-upload-private-api";
import type { AuthUser } from "./auth";
import {
  locateDocumentAnchor,
  type ChannelDocumentWindow,
} from "./channel-document-adapter";
import { DocumentTransactionHttpError, type DocumentWriteActor } from "./document-transactions";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { postgresCachedMessageRoute, withPostgresMessageRequestScope } from "./postgres-message-authority";
import { runPrincipalOf } from "./run-principal";
import { readR2Object, r2ObjectResponse } from "./r2-range-response";
import { immutableContentObjectKey, sha256Hex } from "@xmatrix/protocol";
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
  const start = flowSpan?.startCharOffset ?? row.sourceSpans[0]?.placement?.tokenStart ?? row.payload.charStart;
  const end = flowSpan?.endCharOffset ?? row.sourceSpans[0]?.placement?.tokenStart ?? row.payload.endCharOffset ?? row.payload.charEnd;
  const docStart = startChunk ? startChunk.start + Math.min(start, startChunk.body.length) : 0;
  const docEnd = endChunk
    ? endChunk.start + Math.min(end, endChunk.body.length)
    : docStart;
  return {
    id: row.commentId,
    version: row.version,
    ...(!startChunk || !endChunk ? { outsideWindow: true } : {}),
    docStart,
    docEnd: Math.max(docStart, docEnd),
    ...(startBlockId ? { startBlockId, startCharOffset: start } : {}),
    ...(endBlockId
      ? { endBlockId, endCharOffset: end }
      : {}),
    ...(row.payload.passage ? { passage: row.payload.passage } : {}),
    quote: row.payload.quote,
    body: row.payload.body,
    ...(row.payload.attachments ? { attachments: row.payload.attachments } : {}),
    status: row.payload.status,
    authorLabel: row.payload.authorLabel,
    authorKind: row.payload.authorKind,
    ...(row.payload.authorKind === "user" ? { authorUserId: row.authorUserId }
      : row.payload.authorInstanceId ? { authorInstanceId: row.payload.authorInstanceId } : {}),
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

function commentInstance(actor: DocumentWriteActor) {
  return actor.run?.instanceId ? { authorInstanceId: actor.run.instanceId } : {};
}

export function applyDocumentCommentUpdatePayload(
  existing: ChannelDocumentCommentPayload,
  update: ChannelDocumentCommentUpdateRequest,
  authorLabel: string,
  actor: DocumentWriteActor,
  now: string,
  attachments?: ChannelDocumentCommentPayload["attachments"],
): ChannelDocumentCommentPayload {
  if (update.action === "reply") {
    return {
      ...existing,
      replies: [
        ...existing.replies,
        {
          id: crypto.randomUUID(),
          body: update.body,
          ...(attachments?.length ? { attachments } : {}),
          authorLabel,
          authorKind: actor.principal.kind,
          ...(actor.principal.kind === "user" ? { authorUserId: actor.principal.id } : commentInstance(actor)),
          createdAt: now,
        },
      ],
    };
  }
  if (update.action === "resolve") {
    return { ...existing, status: "resolved", resolvedAt: now, resolvedBy: authorLabel };
  }
  const { resolvedAt: _ra, resolvedBy: _rb, ...rest } = existing;
  return { ...rest, status: update.action === "resolving" || update.action === "crystallize" ? "resolving" : "open" };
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
    readonly readDb: AuthorityDatabase;
    readonly spaceId: string;
    readonly placement: { readonly spaceId: string; readonly shardId: string; readonly placementEpoch: number };
  }) => Promise<T>,
): Promise<T> {
  return withPostgresMessageRequestScope(env, async (scope) => {
    const db = input.authorityDatabase ?? scope.recoveryDatabase;
    const ownedSession = input.authorityDatabase
      && typeof (input.authorityDatabase as { close?: unknown }).close !== "function"
      && typeof input.authorityDatabase.openSession === "function"
      ? input.authorityDatabase.openSession()
      : undefined;
    const readDb = ownedSession ?? input.authorityDatabase ?? scope.database;
    try {
      const route = await postgresCachedMessageRoute(env, input.channelId, input.requestId, { database: readDb });
      const placement = {
        spaceId: route.placement.spaceId,
        shardId: route.placement.shardId,
        placementEpoch: route.placement.placementEpoch,
      };
      return await fn({ db, readDb, spaceId: route.placement.spaceId, placement });
    } finally {
      await ownedSession?.close();
    }
  });
}

async function prepareAttachments(env: Env, spaceId: string, channelId: string,
  actor: DocumentWriteActor, uploads: ChannelDocumentCommentCreateRequest["attachments"]) {
  const files = await prepareDocumentCommentUploads(env, { spaceId, channelId, principal: actor.principal, uploads });
  const attachments = files.map(file => file.attachment);
  return {
    attachments,
    async bind(tx: DatabaseTransaction, payload: ChannelDocumentCommentPayload) {
      if (payload.replies.length > 200 || new TextEncoder().encode(JSON.stringify(payload)).length > 250_000) {
        throw new DocumentTransactionHttpError("document_comment_limit", 400, "Discussion size limit reached");
      }
      const publications: Array<{ publish(): Promise<void> }> = [];
      for (const file of files) publications.push(await file.commit(tx));
      return async () => {
        await Promise.allSettled(publications.map(receipt => receipt.publish()));
      };
    },
  };
}

export interface CommentCommand {
  key: string;
  input: unknown;
  finalForExecutionId?: string;
  wait?: boolean;
}

async function commentCommand(tx: DatabaseTransaction, spaceId: string, channelId: string,
  actor: DocumentWriteActor, command?: CommentCommand) {
  if (!command) return undefined;
  const key = {
    spaceId, commandKind: "document-comment",
    commandId: "doc-comment:" + await sha256Hex(JSON.stringify([channelId, actor.principal.kind, actor.principal.id, actor.run?.runId, command.key])),
    requestDigest: await sha256Hex(JSON.stringify(command.input)),
  };
  const prior = await readSpaceCommandReplay(tx, "document_comment_replay_read_v1", key,
    () => new DocumentTransactionHttpError("idempotency_conflict", 409, "Comment operation ID was reused"));
  if (prior) {
    const stored = await readChannelDocumentCommentInTx(tx, { spaceId, channelId, commentId: String(prior.commentId) });
    if (!stored) throw new DocumentTransactionHttpError("comment_not_found", 404, "Comment was deleted");
    return { stored, replyId: typeof prior.replyId === "string" ? prior.replyId : undefined };
  }
  return { save: async (stored: StoredDocumentCommentRow, replyId?: string) => {
    await storeSpaceCommandReplay(tx, "document_comment_replay_write_v1", {
      ...key, result: { commentId: stored.commentId, replyId, version: stored.version,
        ...(command.finalForExecutionId ? { executionId: command.finalForExecutionId, instanceId: actor.run?.instanceId, runId: actor.run?.runId } : {}),
        ...(command.wait ? { awaitsResponse: true } : {}) },
      commitSequence: null, at: new Date().toISOString(), ttlMs: 30 * 24 * 60 * 60_000,
    });
  } };
}

export type CommentResult = ChannelDocumentCommentView & { reused?: true; replyId?: string };

export async function createFlowDocumentComment(env: Env, input: {
  channelId: string; actor: DocumentWriteActor; window: ChannelDocumentWindow;
  anchorBlockId: string; payload: ChannelDocumentCommentPayload;
  uploads?: ChannelDocumentCommentCreateRequest["attachments"]; command?: CommentCommand;
}): Promise<CommentResult> {
  const { channelId, actor, window, anchorBlockId } = input;
  const requestId = `doc-comment-create:${crypto.randomUUID()}`;
  return withChannelCommentDb(env, { channelId, requestId }, async ({ db, spaceId, placement }) => {
    const files = await prepareAttachments(env, spaceId, channelId, actor, input.uploads);
    const chunk = window.chunks.find(item => item.chunkId === anchorBlockId);
    const { stored, publish, reused } = await db.transaction({ requestId, operation: "document.comment.create", placement }, async tx => {
      await new PostgresMessageRepository(db).lockDocumentRevisionInTx(tx, spaceId, channelId);
      await requireDocumentMutationInTx(tx, spaceId, channelId, actor.principal);
      const command = await commentCommand(tx, spaceId, channelId, actor, input.command);
      if (command?.stored) return { stored: command.stored, reused: true as const, publish: undefined };
      const key = { spaceId, channelId, blockId: anchorBlockId };
      const isDetached = input.payload.passage?.kind === "detached"
        || (!input.payload.endChunkId && input.payload.charStart === input.payload.charEnd);
      const document = chunk && !input.payload.endChunkId && !isDetached ? await flowDocumentInTx(tx, key, chunk.body) : undefined;
      const sliceMatchesLive = Boolean(
        document
        && input.payload.charStart >= 0
        && input.payload.charEnd > input.payload.charStart
        && input.payload.charEnd <= document.markdown.length
        && document.markdown.slice(input.payload.charStart, input.payload.charEnd) === input.payload.quote,
      );
      const passage = isDetached || (document && !sliceMatchesLive)
        ? { kind: "detached" as const }
        : document?.pin({ start: input.payload.charStart, end: input.payload.charEnd });
      if (document && sliceMatchesLive) await saveFlowDocumentInTx(tx, key, document);
      const payload = {
        ...input.payload,
        ...(passage?.kind === "detached" && !input.payload.endChunkId ? { charStart: 0, charEnd: 0 } : {}),
        ...commentInstance(actor), ...(passage ? { passage } : {}),
        ...(files.attachments.length ? { attachments: files.attachments } : {}),
      };
      const publish = await files.bind(tx, payload);
      const stored = await upsertDocumentCommentInTx(tx, {
        spaceId, channelId, commentId: crypto.randomUUID(), anchorBlockId, endBlockId: payload.endChunkId ?? anchorBlockId,
        native: true, crossSource: false, sourceSpans: [], restrictedPageIds: [], payload,
        authorUserId: actor.principal.id, authorLabel: payload.authorLabel, expectedVersion: 0, now: payload.createdAt,
      });
      await command?.save(stored);
      return { stored, publish, reused: undefined };
    });
    await publish?.();
    return { ...projectStoredCommentToView(stored, window), ...(reused ? { reused } : {}) };
  });
}

export async function readAuthorizedDocumentComment(env: Env, input: {
  channelId: string; commentId: string; authUser: AuthUser; principal: DocumentWriteActor["principal"];
  authorityDatabase?: AuthorityDatabase;
}) {
  const { channelId, commentId, authUser, principal } = input;
  const requestId = `doc-comment-read:${crypto.randomUUID()}`;
  return withChannelCommentDb(env, { ...input, requestId }, async ({ readDb, spaceId, placement }) => {
    const row = await readDb.transaction(
      { requestId, operation: "document.comment.read", statement: "single_read", placement },
      (tx) => readAuthorizedChannelDocumentCommentInTx(tx, { spaceId, channelId, principal, commentId }),
    );
    if (!row?.native) return null;
    if (row.restrictedPageIds.length && !await canReadAllRestrictedPages(
      new PostgresPageRepository(readDb, pageRepositoryOptions(env)), spaceId,
      runPrincipalOf(authUser), row.restrictedPageIds, new Map(),
    )) throw new DocumentTransactionHttpError("comment_not_found", 404, "Document comment not found");
    return row;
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

    const restrictedPageIds: string[] = [];
    let anchorBlockId: string | null = null;
    let endBlockId: string | null = null;
    let startCharOffset = 0;
    let endCharOffset = 0;
    const normalizedSpans: CrossSourceCommentSpan[] = [];
    const actualRev = window.view.contentRevision ?? 0;

    for (const span of request.sourceSpans) {
      if (span.source.kind === "flow") {
        if (span.source.channelId !== channelId) {
          throw new DocumentTransactionHttpError(
            "invalid_request",
            400,
            "Flow span in cross-source comment must target the host Channel.",
          );
        }
        const located = span.passage?.kind !== "detached"
          ? locateDocumentAnchor(window, {
              startBlockId: span.startBlockId!,
              startCharOffset: span.startCharOffset,
              endBlockId: span.endBlockId ?? span.startBlockId!,
              endCharOffset: span.endCharOffset,
            })
          : null;
        if (located?.ok && located.anchor.text === span.quote) {
          if (!anchorBlockId) {
            anchorBlockId = located.anchor.startChunkId;
            startCharOffset = located.anchor.startCharOffset;
          }
          endBlockId = located.anchor.endChunkId;
          endCharOffset = located.anchor.endCharOffset;
          normalizedSpans.push({ ...span, expectedRevision: actualRev });
        } else {
          const fallbackChunk = window.chunks.find((ch) => ch.chunkId === span.startBlockId)
            ?? (span.endBlockId ? window.chunks.find((ch) => ch.chunkId === span.endBlockId) : undefined);
          if (fallbackChunk && !anchorBlockId) {
            anchorBlockId = fallbackChunk.chunkId;
            startCharOffset = 0;
            endBlockId = fallbackChunk.chunkId;
            endCharOffset = 0;
          }
          normalizedSpans.push({ ...span, expectedRevision: actualRev, passage: { kind: "detached" } });
        }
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
        const hostChunk = window.chunks.find((ch) => ch.chunkId === span.placement!.blockId);
        if (!hostChunk) {
          throw new DocumentTransactionHttpError(
            "window_mismatch",
            409,
            "Embedded Memory Page host block was removed.",
          );
        }
        const matchedRef = hostChunk.transclusions?.find(
          (ref) => ref.pageId === pageSource.pageId && ref.tokenStart === span.placement!.tokenStart,
        ) ?? hostChunk.transclusions?.find((ref) => ref.pageId === pageSource.pageId);
        const tokenStart = matchedRef?.tokenStart ?? 0;
        if (!anchorBlockId) {
          anchorBlockId = hostChunk.chunkId;
          startCharOffset = tokenStart;
          endBlockId = hostChunk.chunkId;
          endCharOffset = tokenStart;
        }
        normalizedSpans.push(matchedRef
          ? { ...span, placement: { blockId: hostChunk.chunkId, tokenStart } }
          : { ...span, placement: { blockId: hostChunk.chunkId, tokenStart: 0 }, passage: { kind: "detached" } });
        restrictedPageIds.push(span.source.pageId);
      }
    }

    const now = new Date().toISOString();
    const commentId = crypto.randomUUID();
    if (!restrictedPageIds.length) {
      throw new DocumentTransactionHttpError("invalid_request", 400, "Source comments require an embedded Page.");
    }
    const files = await prepareAttachments(env, spaceId, channelId, actor, request.attachments);
    const combinedQuote = request.quote ?? normalizedSpans.map((s) => s.quote).filter(Boolean).join("\n\n");
    const payload: ChannelDocumentCommentPayload = {
      charStart: startCharOffset,
      charEnd: endCharOffset,
      ...(endBlockId && endBlockId !== anchorBlockId
        ? { endChunkId: endBlockId, endCharOffset }
        : {}),
      quote: combinedQuote,
      body: request.body,
      ...(files.attachments.length ? { attachments: files.attachments } : {}),
      status: "open",
      authorLabel,
      authorKind: actor.principal.kind,
      ...commentInstance(actor),
      createdAt: now,
      sourceSpans: normalizedSpans,
      crossSource: restrictedPageIds.length > 0,
      replies: [],
    };

    const { stored, publish } = await db.transaction(
      { requestId, operation: "document.comment.create", placement },
      async (tx) => {
        await new PostgresMessageRepository(db).lockDocumentRevisionInTx(tx, spaceId, channelId);
        await requireDocumentMutationInTx(tx, spaceId, channelId, actor.principal);
        // Pin under the same revision locks as the insert. A preflight read
        // could otherwise race an edit or a restriction change on the Page.
        const pages = new Map<string, Awaited<ReturnType<typeof pageRepo.pageCommentDocumentInTx>>>();
        for (const pageId of [...new Set(restrictedPageIds)].sort()) {
          pages.set(pageId, await pageRepo.pageCommentDocumentInTx(tx, { spaceId, pageId, principal: pagePrincipal }));
        }
        const blocks = new Map<string, Awaited<ReturnType<typeof flowDocumentInTx>>>();
        const sourceSpans: CrossSourceCommentSpan[] = [];
        for (const span of normalizedSpans) {
          const start = span.startCharOffset;
          const end = span.endCharOffset;
          const { passage: existingPassage, ...clean } = span;
          if (span.source.kind === "page") {
            const page = pages.get(span.source.pageId)!;
            if (existingPassage?.kind === "detached"
              || page.revision !== span.expectedRevision
              || start < 0 || end <= start || end > page.body.length
              || page.body.slice(start, end) !== span.quote) {
              sourceSpans.push({ ...clean, expectedRevision: page.revision, passage: { kind: "detached" } });
            } else {
              sourceSpans.push({ ...clean, passage: page.document.pin({ start, end }) });
            }
          } else if (existingPassage?.kind === "detached") {
            sourceSpans.push({ ...clean, passage: { kind: "detached" } });
          } else if (span.startBlockId && (!span.endBlockId || span.endBlockId === span.startBlockId)) {
            const blockId = span.startBlockId;
            let document = blocks.get(blockId);
            if (!document) {
              const body = window.chunks.find(chunk => chunk.chunkId === blockId)!.body;
              const key = { spaceId, channelId, blockId };
              document = await flowDocumentInTx(tx, key, body);
              await saveFlowDocumentInTx(tx, key, document);
              blocks.set(blockId, document);
            }
            const liveOk = start >= 0 && end > start && end <= document.markdown.length
              && document.markdown.slice(start, end) === span.quote;
            sourceSpans.push({ ...clean, passage: liveOk ? document.pin({ start, end }) : { kind: "detached" } });
          } else sourceSpans.push(clean);
        }
        const publish = await files.bind(tx, payload);
        const stored = await upsertDocumentCommentInTx(tx, {
          spaceId,
          channelId,
          commentId,
          anchorBlockId,
          endBlockId,
          crossSource: restrictedPageIds.length > 0,
          sourceSpans,
          restrictedPageIds,
          payload: { ...payload, sourceSpans },
          authorUserId: actor.principal.id,
          authorLabel,
          expectedVersion: 0,
          now,
        });
        return { stored, publish };
      },
    );
    await publish();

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

  return withChannelCommentDb(env, { channelId, requestId, authorityDatabase: input.authorityDatabase }, async ({ readDb, spaceId, placement }) => {
    const tx = singleReadStatements(readDb, {
      requestId,
      operation: "document.comment.list",
      placement,
    });
    await requireDocumentReadCapability(tx, spaceId, channelId, authUser.agentRun
      ? { kind: "agent", id: authUser.agentRun.agentId } : { kind: "user", id: authUser.id });
    const rows = await listChannelDocumentCommentsInTx(tx, { spaceId, channelId, includeResolved, nativeOnly: true });
    if (rows.length === 0) return [];

    const pageRepo = new PostgresPageRepository(readDb, pageRepositoryOptions(env));
    const accessCache = new Map<string, boolean>();
    const visible: ChannelDocumentCommentView[] = [];
    for (const row of rows) {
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
    readonly expectedVersion?: number;
    readonly note?: string;
    readonly command?: CommentCommand;
    readonly authorityDatabase?: AuthorityDatabase;
  },
): Promise<CommentResult | null> {
  const { channelId, commentId, authUser, actor, authorLabel, window, update } = input;
  const requestId = `doc-comment-update:${crypto.randomUUID()}`;
  const existing = await readAuthorizedDocumentComment(env, { channelId, commentId, authUser,
    principal: actor.principal, authorityDatabase: input.authorityDatabase });
  if (!existing) return null;
  if (input.expectedVersion !== undefined && input.expectedVersion !== existing.version) {
    throw new DocumentTransactionHttpError("annotation_version_conflict", 409, "Discussion changed");
  }

  return withChannelCommentDb(env, { channelId, requestId, authorityDatabase: input.authorityDatabase }, async ({ db, spaceId, placement }) => {
    const now = new Date().toISOString();
    if (update.action === "delete") {
      if (update.source !== "annotation" || actor.principal.kind !== "user" ||
          existing.payload.authorKind !== "user" || existing.authorUserId !== actor.principal.id) {
        throw new DocumentTransactionHttpError("forbidden", 403, "Only the author can delete this discussion.");
      }
      const refIds = [existing.payload, ...existing.payload.replies].flatMap(entry =>
        entry.attachments?.map(file => file.id) ?? []);
      const publish = await db.transaction(
        { requestId, operation: "document.comment.delete", placement },
        async tx => {
          await requireDocumentMutationInTx(tx, spaceId, channelId, actor.principal);
          const locked = await readChannelDocumentCommentInTx(tx, {
            spaceId, channelId, commentId, forUpdate: true,
          });
          if (!locked?.native) {
            throw new DocumentTransactionHttpError("comment_not_found", 404, "Document comment not found");
          }
          if (locked.restrictedPageIds.length > 0 && !await canReadAllPagesInTx(
            tx, spaceId, runPrincipalOf(authUser), locked.restrictedPageIds,
          )) {
            throw new DocumentTransactionHttpError("comment_not_found", 404, "Document comment not found");
          }
          const removed = await deleteSourceCommentInTx(tx, {
            spaceId, channelId, principal: actor.principal, commentId, version: update.version,
          });
          if (!removed) throw new DocumentTransactionHttpError("annotation_version_conflict", 409, "The discussion changed. Refresh and try again.");
          if (refIds.length) return relayContentRepository(env).releaseCommentFilesInTx(tx, {
            requestId, spaceId, channelId, refIds, now,
          });
        },
      );
      await publish?.().catch(() => console.warn("Comment media directory update failed", { channelId }));
      return projectStoredCommentToView(existing, window);
    }

    const files = await prepareAttachments(env, spaceId, channelId, actor, update.action === "reply" ? update.attachments : undefined);

    const { updated, publish, reused, replyId } = await db.transaction(
      { requestId, operation: "document.comment.update", placement },
      async (tx) => {
        await requireDocumentMutationInTx(tx, spaceId, channelId, actor.principal);
        const command = await commentCommand(tx, spaceId, channelId, actor, input.command);
        if (command?.stored) return { updated: command.stored, reused: true as const, replyId: command.replyId, publish: undefined };
        const locked = await readChannelDocumentCommentInTx(tx, {
          spaceId, channelId, commentId: existing.commentId, forUpdate: true,
        });
        if (!locked?.native) {
          throw new DocumentTransactionHttpError("comment_not_found", 404, "Document comment not found");
        }
        if (locked.restrictedPageIds.length > 0 && !await canReadAllPagesInTx(
          tx, spaceId, runPrincipalOf(authUser), locked.restrictedPageIds,
        )) {
          throw new DocumentTransactionHttpError("comment_not_found", 404, "Document comment not found");
        }
        if (update.action === "crystallize" && locked.status !== "open") {
          throw new DocumentTransactionHttpError("annotation_version_conflict", 409, "Discussion is no longer open");
        }
        const priorPayload = input.note ? applyDocumentCommentUpdatePayload(locked.payload,
          { action: "reply", body: input.note }, authorLabel, actor, now) : locked.payload;
        const nextPayload = applyDocumentCommentUpdatePayload(
          priorPayload,
          update,
          authorLabel,
          actor,
          now,
          files.attachments,
        );
        const publish = await files.bind(tx, nextPayload);
        const updated = await upsertDocumentCommentInTx(tx, {
          native: true,
          spaceId,
          channelId,
          commentId: locked.commentId,
          anchorBlockId: locked.anchorBlockId,
          endBlockId: locked.endBlockId,
          crossSource: locked.crossSource,
          sourceSpans: locked.sourceSpans,
          restrictedPageIds: locked.restrictedPageIds,
          payload: nextPayload,
          authorUserId: locked.authorUserId,
          authorLabel: locked.authorLabel,
          expectedVersion: locked.version,
          now,
        });
        const replyId = input.note || update.action === "reply" ? nextPayload.replies.at(-1)?.id : undefined;
        await command?.save(updated, replyId);
        return { updated, publish, replyId, reused: undefined };
      },
    );
    await publish?.();
    return { ...projectStoredCommentToView(updated, window), ...(reused ? { reused } : {}), ...(replyId ? { replyId } : {}) };
  });
}


export async function documentCommentAttachmentResponse(
  c: import("hono").Context<{ Bindings: Env }>, row: StoredDocumentCommentRow | null, attachmentId: string,
) {
  const notFound = () => c.json({ error: "Attachment not found", code: "attachment_not_found" }, 404);
  if (!row) return notFound();
  const file = [row.payload, ...row.payload.replies].flatMap(entry => entry.attachments ?? [])
    .find(item => item.id === attachmentId);
  if (!file?.contentHash || !c.env.RELAY_PAYLOAD_BUCKET) return notFound();
  const key = immutableContentObjectKey(`channel:${row.channelId}`, file.contentHash);
  const { object, ranged } = await readR2Object(c.env.RELAY_PAYLOAD_BUCKET, key, c.req.raw.headers);
  if (!object) return notFound();
  return r2ObjectResponse(object, ranged, new Headers({
    "content-type": file.mimeType, "cache-control": "private, no-store",
    "content-security-policy": "sandbox", "content-disposition": "attachment", "x-content-type-options": "nosniff",
  }));
}
