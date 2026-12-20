import type { Context, Hono } from "hono";
import {
  parseChannelDocumentCommentCreateRequest,
  parseChannelDocumentCommentUpdateRequest,
  parseChannelDocumentCursorRequest,
  parseChannelDocumentPatchRequest,
  parseDocumentTransactionRequest,
  parseDocumentTransactionUndoRequest,
  type ChannelDocumentCommentPayload,
  type ChannelDocumentPatchResponse,
  type DocumentTransactionFlowBlockUpdate,
} from "@xmatrix/protocol";
import { messageMutationActor } from "./agent-run-channel-delegation";
import {
  buildDocumentCommentView,
  findDocumentCommentById,
  locateDocumentAnchor,
  planChannelDocumentPatch,
  projectChannelDocumentComments,
  projectChannelDocumentWindow,
  type StorageChunkInput,
} from "./channel-document-adapter";
import {
  buildChannelDocumentHistory,
  type ChannelBlockRevisionInput,
  type ChannelDocumentHistoryMessage,
} from "./channel-document-history";
import {
  appendChannelMessage,
  applyChannelDocumentPatchBatch,
  channelBlockHistory,
  channelEvaluationTraces,
  channelMessageCommand,
  channelMessageHistory,
  channelMessageOutline,
  channelMessageResponse,
  channelMessageResult,
  scheduleChannelLiveDelivery,
} from "./channel-messages";
import { scheduleChannelAbout } from "./channel-about-schedule";
import { retryDeniedAgentReadAcrossSpaces } from "./cross-space-read";
import {
  documentActorSnapshot,
  DocumentTransactionHttpError,
  executeUnifiedDocumentTransaction,
  statusForAnchorError,
  undoUnifiedDocumentTransaction,
  type DocumentWriteActor,
} from "./document-transactions";
import { findAppConnection } from "./apps";
import { readEmbeddedGitHubFile } from "./embedded-github-file";
import { jsonErrors, productCommandId, requireAuth } from "./index-shared";
import { postgresReadChannelBlockText } from "./postgres-message-authority";
import { channelAboutEventForMessage, dispatchProductMessageTombstonePostCommit, scheduleBestEffortPostCommit } from "./product-message-post-commit";
import { scheduleAgentRunAttention } from "./runtime-transport/agent-attention";
import type { Env } from "./types";

const NO_STORE = { "cache-control": "private, no-store" };
const DEFAULT_DOCUMENT_WINDOW_CHUNKS = 80;
const MAX_DOCUMENT_WINDOW_CHUNKS = 200;

interface HistoryPayload {
  readonly messages?: readonly ChannelDocumentHistoryMessage[];
  readonly hasMore?: boolean;
  readonly historyHeadSequence?: number;
  readonly contentAuthority?: { readonly contentRevision?: number };
}

interface DocumentReadPrincipal {
  readonly kind: "user" | "agent";
  readonly id: string;
  readonly agentSpaceId?: string;
}

interface DocumentWindowOptions {
  readonly limit?: number;
  readonly beforePosition?: string;
  readonly beforeMessageId?: string;
  readonly beforeCursor?: number;
}

async function readOrderedWindow(
  env: Env,
  channelId: string,
  principal: DocumentReadPrincipal,
  options: DocumentWindowOptions = {},
) {
  const limit = Math.max(1, Math.min(MAX_DOCUMENT_WINDOW_CHUNKS, Math.trunc(options.limit ?? DEFAULT_DOCUMENT_WINDOW_CHUNKS)));
  const useLegacySequenceCursor = options.beforePosition === undefined && options.beforeCursor !== undefined;
  return channelMessageResponse(() =>
    channelMessageHistory(env, {
      channelId,
      principal,
      order: useLegacySequenceCursor ? "sequence" : "position",
      limit,
      ...(options.beforePosition !== undefined ? { beforePosition: options.beforePosition } : {}),
      ...(options.beforePosition !== undefined && options.beforeMessageId !== undefined
        ? { beforeMessageId: options.beforeMessageId }
        : {}),
      ...(useLegacySequenceCursor ? { beforeSequence: options.beforeCursor } : {}),
    }),
  );
}

function projectHistoryPayloadWindow(channelId: string, payload: HistoryPayload) {
  return projectChannelDocumentWindow(
    channelId,
    Array.isArray(payload.messages) ? (payload.messages as unknown as StorageChunkInput[]) : [],
    Boolean(payload.hasMore),
    {
      ...(typeof payload.historyHeadSequence === "number" ? { historyHeadSequence: payload.historyHeadSequence } : {}),
      ...(typeof payload.contentAuthority?.contentRevision === "number"
        ? { contentRevision: payload.contentAuthority.contentRevision }
        : {}),
    },
  );
}

async function readDocumentWindow(
  env: Env,
  channelId: string,
  principal: DocumentReadPrincipal,
  options: DocumentWindowOptions = {},
) {
  const response = await readOrderedWindow(env, channelId, principal, options);
  if (!response.ok) return { ok: false as const, response };
  const payload = (await response.json()) as HistoryPayload;
  return {
    ok: true as const,
    rawMessages: Array.isArray(payload.messages) ? (payload.messages as unknown as StorageChunkInput[]) : [],
    hasOlder: Boolean(payload.hasMore),
    window: projectHistoryPayloadWindow(channelId, payload),
  };
}

function documentReadPrincipal(authUser: Awaited<ReturnType<typeof requireAuth>>): DocumentReadPrincipal {
  return authUser.agentRun
    ? { kind: "agent" as const, id: authUser.agentRun.agentId, agentSpaceId: authUser.agentRun.spaceId }
    : { kind: "user" as const, id: authUser.id };
}

function readMaxDocumentWindow(env: Env, channelId: string, principal: DocumentReadPrincipal) {
  return readDocumentWindow(env, channelId, principal, { limit: MAX_DOCUMENT_WINDOW_CHUNKS });
}

function documentActorLabel(actor: DocumentWriteActor): string {
  return typeof actor.from.name === "string" && actor.from.name.trim()
    ? actor.from.name.trim()
    : actor.principal.id;
}

type DocumentRouteContext = Context<{ Bindings: Env }>;

async function loadDocumentWriteContext<T>(
  c: DocumentRouteContext,
  parseBody: (raw: unknown) => T | undefined,
  invalidMessage: string,
): Promise<
  | {
      readonly ok: true;
      readonly authUser: Awaited<ReturnType<typeof requireAuth>>;
      readonly channelId: string;
      readonly actor: DocumentWriteActor;
      readonly input: T;
      readonly rawMessages: readonly StorageChunkInput[];
      readonly hasOlder: boolean;
      readonly window: Exclude<Awaited<ReturnType<typeof readMaxDocumentWindow>>, { readonly ok: false }>["window"];
    }
  | { readonly ok: false; readonly response: Response }
> {
  const authUser = await requireAuth(c.req.raw, c.env);
  const channelId = c.req.param("channelId") ?? "";
  if (!channelId) return { ok: false, response: c.json({ error: "channelId is required", code: "invalid_request" }, 400) };
  const actor = await messageMutationActor(c.env, authUser, channelId);
  if (actor instanceof Response) return { ok: false, response: actor };
  const input = parseBody(await c.req.json().catch(() => undefined));
  if (!input) {
    return {
      ok: false,
      response: c.json({ error: invalidMessage, code: "invalid_request" }, 400),
    };
  }
  const loaded = await readMaxDocumentWindow(c.env, channelId, actor.principal);
  if (!loaded.ok) return { ok: false, response: loaded.response };
  return {
    ok: true,
    authUser,
    channelId,
    actor,
    input,
    rawMessages: loaded.rawMessages,
    hasOlder: loaded.hasOlder,
    window: loaded.window,
  };
}

function resolveAnchorOrResponse(
  c: DocumentRouteContext,
  window: Parameters<typeof locateDocumentAnchor>[0],
  query: Parameters<typeof locateDocumentAnchor>[1],
) {
  const located = locateDocumentAnchor(window, query);
  if (!located.ok) {
    return {
      ok: false as const,
      response: c.json({ error: located.error, code: located.code }, statusForAnchorError(located.code)),
    };
  }
  return located;
}

async function persistDocumentComment(
  c: DocumentRouteContext,
  input: {
    readonly channelId: string;
    readonly actor: DocumentWriteActor;
    readonly chunkId: string;
    readonly chunkStart: number;
    readonly chunkLength: number;
    readonly commentId: string;
    readonly commandPrefix: string;
    readonly payload: ChannelDocumentCommentPayload;
    readonly window: Parameters<typeof buildDocumentCommentView>[4];
    readonly status: 200 | 201;
  },
) {
  const authorLabel = documentActorLabel(input.actor);
  const res = await channelMessageResult(() =>
    channelMessageCommand(c.env, input.channelId, "document-comment-annotation", {
      commandId: productCommandId(c.req.raw, input.commandPrefix, input.commentId),
      channelId: input.channelId,
      messageId: input.chunkId,
      annotationId: input.commentId,
      payload: input.payload,
      authorLabel,
      principal: input.actor.principal,
    }),
  );
  if (!res.ok) return res.response;
  const comment = buildDocumentCommentView(
    input.commentId,
    input.chunkStart,
    input.chunkLength,
    input.payload,
    input.window,
    input.chunkId,
  );
  return c.json({ ok: true, comment }, input.status, NO_STORE);
}

async function fetchChannelReadWithCrossSpaceRetry(
  c: DocumentRouteContext,
  channelId: string,
  readWithPrincipal: (reader: DocumentReadPrincipal) => Promise<Response>,
): Promise<{ readonly authUser: Awaited<ReturnType<typeof requireAuth>>; readonly response: Response }> {
  const authUser = await requireAuth(c.req.raw, c.env);
  let response = await readWithPrincipal(documentReadPrincipal(authUser));
  if (authUser.agentRun) {
    response = await retryDeniedAgentReadAcrossSpaces(
      c.env,
      authUser.agentRun,
      { channelId },
      response,
      readWithPrincipal,
    );
  }
  return { authUser, response };
}

async function serveChannelReadWithCrossSpaceRetry(
  c: DocumentRouteContext,
  channelId: string,
  readWithPrincipal: (reader: DocumentReadPrincipal) => Promise<Response>,
): Promise<Response> {
  const { response } = await fetchChannelReadWithCrossSpaceRetry(c, channelId, readWithPrincipal);
  if (!response.ok) return response;
  return c.json(await response.json(), 200, NO_STORE);
}

async function handleDocumentTransactionPost<T>(
  c: DocumentRouteContext,
  parseBody: (raw: unknown) => T | undefined,
  invalidMessage: string,
  run: (ctx: {
    readonly hostChannelId: string;
    readonly authUser: Awaited<ReturnType<typeof requireAuth>>;
    readonly actor: DocumentWriteActor;
    readonly request: T;
  }) => Promise<unknown>,
): Promise<Response> {
  const authUser = await requireAuth(c.req.raw, c.env);
  const hostChannelId = c.req.param("channelId") ?? "";
  if (!hostChannelId) {
    return c.json({ error: "channelId is required", code: "invalid_request" }, 400);
  }
  const actor = await messageMutationActor(c.env, authUser, hostChannelId);
  if (actor instanceof Response) return actor;
  const request = parseBody(await c.req.json().catch(() => undefined));
  if (!request) {
    return c.json({ error: invalidMessage, code: "invalid_request" }, 400);
  }
  try {
    const result = await run({ hostChannelId, authUser, actor, request });
    return c.json(result, 200, NO_STORE);
  } catch (error) {
    if (error instanceof DocumentTransactionHttpError) {
      return c.json(
        {
          error: error.message,
          code: error.code,
          ...(error.detail ? { detail: error.detail } : {}),
        },
        error.status,
        NO_STORE,
      );
    }
    throw error;
  }
}

export function registerChannelDocumentRoutes(app: Hono<{ Bindings: Env }>): void {
  app.get("/api/channels/:channelId/outline", (c) => jsonErrors(c, () => {
    const channelId = c.req.param("channelId");
    return serveChannelReadWithCrossSpaceRetry(c, channelId, (reader) =>
      channelMessageResponse(async () => ({
        ...(await channelMessageOutline(c.env, { channelId, principal: reader })),
      })));
  }));

  app.get("/api/channels/:channelId/evaluation-traces", (c) => jsonErrors(c, () => {
    const channelId = c.req.param("channelId");
    const limitParam = c.req.query("limit");
    const parsedLimit = limitParam ? Number.parseInt(limitParam, 10) : undefined;
    const limit = parsedLimit !== undefined && Number.isFinite(parsedLimit) ? parsedLimit : undefined;
    return serveChannelReadWithCrossSpaceRetry(c, channelId, (reader) =>
      channelMessageResponse(async () => ({
        traces: await channelEvaluationTraces(c.env, { channelId, principal: reader, ...(limit !== undefined ? { limit } : {}) }),
      })));
  }));

  app.get("/api/channels/:channelId/document", (c) => jsonErrors(c, async () => {
    const channelId = c.req.param("channelId");
    const limitParam = c.req.query("limit");
    const beforePositionParam = c.req.query("beforePosition")?.trim() || undefined;
    const beforeMessageIdParam = c.req.query("beforeMessageId")?.trim() || undefined;
    const beforeCursorParam = c.req.query("beforeCursor");
    if (beforeMessageIdParam && !beforePositionParam) {
      return c.json({ error: "beforeMessageId requires beforePosition", code: "invalid_request" }, 400);
    }
    const limit = limitParam ? Number.parseInt(limitParam, 10) : undefined;
    const beforeCursor = beforeCursorParam ? Number.parseInt(beforeCursorParam, 10) : undefined;
    const opts: DocumentWindowOptions = {
      ...(limit !== undefined && Number.isFinite(limit) ? { limit } : {}),
      ...(beforePositionParam ? { beforePosition: beforePositionParam } : {}),
      ...(beforePositionParam && beforeMessageIdParam ? { beforeMessageId: beforeMessageIdParam } : {}),
      ...(!beforePositionParam && beforeCursor !== undefined && Number.isFinite(beforeCursor) && beforeCursor > 0
        ? { beforeCursor }
        : {}),
    };
    const { authUser, response } = await fetchChannelReadWithCrossSpaceRetry(c, channelId, (reader) =>
      readOrderedWindow(c.env, channelId, reader, opts),
    );
    if (!response.ok) return response;
    const payload = (await response.json()) as HistoryPayload;
    const window = projectHistoryPayloadWindow(channelId, payload);
    if (authUser.agentRun && window.chunks.length > 0) {
      const tail = window.chunks[window.chunks.length - 1]!;
      scheduleAgentRunAttention(c, authUser.agentRun, {
        channelId,
        blockId: tail.chunkId,
        charOffset: tail.body.length,
        charEnd: tail.body.length,
        verb: "reading",
        source: "explicit_read",
      });
    }
    return c.json({ ok: true, document: window.view }, 200, NO_STORE);
  }));

  app.post("/api/channels/:channelId/document/transactions", (c) =>
    jsonErrors(c, () =>
      handleDocumentTransactionPost(
        c,
        parseDocumentTransactionRequest,
        "Invalid document transaction request",
        (ctx) => executeUnifiedDocumentTransaction(c.env, ctx),
      ),
    ),
  );

  app.post("/api/channels/:channelId/document/transactions/undo", (c) =>
    jsonErrors(c, () =>
      handleDocumentTransactionPost(
        c,
        parseDocumentTransactionUndoRequest,
        "Invalid document transaction undo request",
        (ctx) => undoUnifiedDocumentTransaction(c.env, ctx),
      ),
    ),
  );

  app.post("/api/channels/:channelId/document/patch", (c) => jsonErrors(c, async () => {
    const ctx = await loadDocumentWriteContext(c, parseChannelDocumentPatchRequest, "Invalid document patch request");
    if (!ctx.ok) return ctx.response;
    const { channelId, actor, input: patchRequest, rawMessages, hasOlder, window } = ctx;
    const plan = planChannelDocumentPatch(window, patchRequest);
    if (!plan.ok) {
      return c.json({ error: plan.error, code: plan.code, matchCount: plan.matchCount }, statusForAnchorError(plan.code));
    }

    const snapshot = documentActorSnapshot(actor);
    let appendedBlockId: string | undefined;
    let appendedLength = 0;
    let nextContentRevision = window.view.contentRevision;
    let updatedBlocks: DocumentTransactionFlowBlockUpdate[] | undefined;
    let removedBlockIds: string[] | undefined;
    let evictBlockIds: string[] | undefined;
    let nextWindow = window;
    const transactionGroupId = crypto.randomUUID();
    const clearProofPrefix = `tx-clear:${transactionGroupId}`;

    const appendOp = plan.operations.length === 1 && plan.operations[0]!.kind === "append"
      ? plan.operations[0]!
      : undefined;
    if (appendOp) {
      const messageId = crypto.randomUUID();
      const appendCommand = {
        commandId: patchRequest.opId
          ? `doc-patch:${patchRequest.opId}`
          : productCommandId(c.req.raw, "doc-patch-append", messageId),
        messageId,
        channelId,
        body: appendOp.body,
        sender: snapshot,
        principal: actor.principal,
      };
      const res = await channelMessageResult(() =>
        appendChannelMessage(c.env, channelId, appendCommand),
      );
      if (!res.ok) return res.response;
      appendedBlockId = messageId;
      appendedLength = appendOp.body.length;
      if (typeof res.payload.contentRevision === "number") {
        nextContentRevision = res.payload.contentRevision;
      }
      const scheduleTask = (task: Promise<unknown>) => {
        try {
          if (typeof c.executionCtx?.waitUntil === "function") {
            c.executionCtx.waitUntil(task);
            return;
          }
        } catch {
          /* Hono throws when executionCtx is unavailable in unit tests */
        }
        void task;
      };
      scheduleChannelLiveDelivery(c.env, scheduleTask, channelId, {
        messageId,
        channelId,
        sequence: res.payload.sequence,
        body: appendOp.body,
        sentAt: res.payload.committedAt,
        from: actor.from,
      });
      if (res.payload.reused !== true) {
        const aboutEvent = channelAboutEventForMessage(Number(res.payload.sequence));
        if (aboutEvent) {
          scheduleTask(
            scheduleChannelAbout(c.env, { channelId, event: aboutEvent }).catch(() => undefined),
          );
        }
      }
    } else if (plan.operations.length > 0) {
      const batchOps = plan.operations.filter(
        (op): op is Exclude<typeof op, { readonly kind: "append" }> => op.kind !== "append",
      );
      const batchCommandId = patchRequest.opId
        ? `doc-patch:${patchRequest.opId}`
        : productCommandId(
            c.req.raw,
            `doc-patch-${plan.mode}`,
            batchOps.map((op) => `${op.kind}:${op.chunkId}`).join(",").slice(0, 120),
          );
      const settledClearProofOpIds =
        plan.clearsEntireWindow && plan.clearedAnchorBlockId
          ? [`${clearProofPrefix}:${plan.clearedAnchorBlockId}`]
          : undefined;
      const res = await channelMessageResult(() =>
        applyChannelDocumentPatchBatch(c.env, channelId, {
          commandId: batchCommandId,
          channelId,
          operations: batchOps,
          actorSnapshot: snapshot,
          principal: actor.principal,
          ...(patchRequest.expectedRevision !== undefined
            ? { expectedContentRevision: patchRequest.expectedRevision }
            : {}),
          ...(settledClearProofOpIds ? { settledClearProofOpIds } : {}),
          forceRecordBlockRevision: plan.clearsEntireWindow === true,
        }),
      );
      if (!res.ok) return res.response;
      if (typeof res.payload.contentRevision === "number") {
        nextContentRevision = res.payload.contentRevision;
      }
      const deletedChunkIds = batchOps.filter((op) => op.kind === "recall").map((op) => op.chunkId);
      removedBlockIds = deletedChunkIds;
      const editedEntries = Array.isArray(res.payload.editedMessages)
        ? (res.payload.editedMessages as { message: Record<string, unknown>; previousBody: string }[])
        : [];
      const editedById = new Map<string, Record<string, unknown>>();
      updatedBlocks = [];
      for (const { message } of editedEntries) {
        const blockId = String(message.messageId ?? "");
        if (!blockId) continue;
        editedById.set(blockId, message);
        updatedBlocks.push({
          blockId,
          entityVersion: Number(message.entityVersion ?? 1),
          body: typeof message.body === "string" ? message.body : "",
          ...(typeof message.sequence === "number" ? { sequence: message.sequence } : {}),
          ...(typeof message.position === "string" ? { position: message.position } : {}),
          editedAt: typeof message.editedAt === "string" ? message.editedAt : new Date().toISOString(),
          message,
        });
      }
      evictBlockIds = [...new Set([...updatedBlocks.map((b) => b.blockId), ...deletedChunkIds])];
      const removedSet = new Set(deletedChunkIds);
      const nextRaw: StorageChunkInput[] = rawMessages.map((msg) => {
        if (removedSet.has(msg.messageId)) {
          return { ...msg, body: "", recalledAt: String(res.payload.committedAt ?? new Date().toISOString()) };
        }
        const upd = editedById.get(msg.messageId);
        if (upd) {
          return {
            ...msg,
            recalledAt: null,
            body: typeof upd.body === "string" ? upd.body : msg.body,
            entityVersion: Number(upd.entityVersion ?? msg.entityVersion ?? 1),
          };
        }
        return msg;
      });
      nextWindow = projectChannelDocumentWindow(channelId, nextRaw, hasOlder, {
        ...(window.view.historyHeadSequence !== undefined
          ? { historyHeadSequence: window.view.historyHeadSequence }
          : {}),
        ...(nextContentRevision !== undefined ? { contentRevision: nextContentRevision } : {}),
      });

      if (actor.principal.kind === "user" && deletedChunkIds.length > 0) {
        const committedAt = typeof res.payload.committedAt === "string" ? res.payload.committedAt : undefined;
        await scheduleBestEffortPostCommit(
          c,
          Promise.all(
            deletedChunkIds.map((chunkId) =>
              dispatchProductMessageTombstonePostCommit({
                env: c.env,
                channelId,
                messageId: chunkId,
                actorUserId: actor.principal.id,
                ...(committedAt ? { committedAt } : {}),
              }),
            ),
          ),
        );
      }
    }

    if (actor.run) {
      const anchorBlockId = plan.cursorAnchor?.chunkId ?? appendedBlockId;
      const anchorStart = plan.cursorAnchor?.charOffset ?? appendedLength;
      const anchorEnd = plan.cursorAnchor?.charEnd ?? appendedLength;
      if (anchorBlockId) {
        scheduleAgentRunAttention(c, actor.run, {
          channelId,
          blockId: anchorBlockId,
          charOffset: anchorStart,
          charEnd: anchorEnd,
          verb: patchRequest.mode === "append" ? "writing" : "editing",
          source: "explicit_write",
        });
      }
    }

    const undoToken =
      plan.inverseEdits && plan.inverseEdits.length > 0 && nextContentRevision !== undefined
        ? {
            transactionGroupId,
            inverseSpans: plan.inverseEdits.map((inv) => ({
              source: { kind: "flow" as const, channelId },
              expectedRevision: nextContentRevision!,
              from: inv.from,
              to: inv.to,
              ...(nextWindow.view.windowToken ? { windowToken: nextWindow.view.windowToken } : {}),
              expectedText: inv.expectedText,
              restoreText: inv.restoreText,
            })),
          }
        : undefined;

    const responseBody: ChannelDocumentPatchResponse = {
      ok: true,
      mode: plan.mode,
      appliedStart: plan.appliedStart,
      appliedEnd: plan.appliedEnd,
      totalChars: plan.totalChars,
      mutatedChunks: plan.operations.length,
      ...(nextContentRevision !== undefined ? { contentRevision: nextContentRevision } : {}),
      ...(nextWindow.view.windowToken ? { windowToken: nextWindow.view.windowToken } : {}),
      ...(nextWindow.view.blocks ? { blocks: nextWindow.view.blocks } : {}),
      ...(updatedBlocks ? { updatedBlocks } : {}),
      ...(removedBlockIds ? { removedBlockIds } : {}),
      ...(evictBlockIds ? { evictBlockIds } : {}),
      ...(plan.cursorAnchor
        ? {
            focusBlockId: plan.cursorAnchor.startChunkId,
            focusCharOffset: plan.cursorAnchor.startCharOffset,
          }
        : {}),
      ...(undoToken ? { undo: undoToken } : {}),
    };
    return c.json(responseBody, 200, NO_STORE);
  }));

  app.post("/api/channels/:channelId/document/cursor", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const cursorReq = parseChannelDocumentCursorRequest(await c.req.json().catch(() => undefined));
    if (!cursorReq) {
      return c.json({ error: "Invalid document cursor request", code: "invalid_request" }, 400);
    }

    const loaded = await readMaxDocumentWindow(c.env, channelId, documentReadPrincipal(authUser));
    if (!loaded.ok) return loaded.response;
    const located = resolveAnchorOrResponse(c, loaded.window, {
      ...(cursorReq.quote !== undefined ? { quote: cursorReq.quote } : {}),
      ...(cursorReq.docOffset !== undefined ? { docOffset: cursorReq.docOffset } : {}),
      ...(cursorReq.docEnd !== undefined ? { docEnd: cursorReq.docEnd } : {}),
      ...(cursorReq.windowToken ? { windowToken: cursorReq.windowToken } : {}),
      ...(cursorReq.range ? { range: cursorReq.range } : {}),
    });
    if (!located.ok) return located.response;

    if (authUser.agentRun) {
      scheduleAgentRunAttention(c, authUser.agentRun, {
        channelId,
        blockId: located.anchor.startChunkId,
        charOffset: located.anchor.startCharOffset,
        charEnd: located.anchor.singleChunk ? located.anchor.endCharOffset : located.anchor.charEnd,
        verb: cursorReq.verb ?? "reading",
        source: cursorReq.verb === "reading" || !cursorReq.verb ? "explicit_read" : "explicit_write",
        ...(cursorReq.object ? { object: cursorReq.object } : {}),
      });
    }
    return c.json(
      {
        ok: true,
        docOffset: located.anchor.docStart,
        docEnd: located.anchor.docEnd,
        startBlockId: located.anchor.startChunkId,
        startCharOffset: located.anchor.startCharOffset,
        endBlockId: located.anchor.endChunkId,
        endCharOffset: located.anchor.endCharOffset,
      },
      200,
      NO_STORE,
    );
  }));

  app.get("/api/channels/:channelId/document/comments", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const includeResolved = c.req.query("includeResolved") === "true";
    const loaded = await readMaxDocumentWindow(c.env, channelId, documentReadPrincipal(authUser));
    if (!loaded.ok) return loaded.response;
    const comments = projectChannelDocumentComments(loaded.window, { includeResolved });
    return c.json({ ok: true, comments, windowToken: loaded.window.view.windowToken }, 200, NO_STORE);
  }));

  app.post("/api/channels/:channelId/document/comments", (c) => jsonErrors(c, async () => {
    const ctx = await loadDocumentWriteContext(c, parseChannelDocumentCommentCreateRequest, "Invalid document comment request");
    if (!ctx.ok) return ctx.response;
    const { channelId, actor, input: createReq, window } = ctx;
    const located = resolveAnchorOrResponse(c, window, {
      ...(createReq.quote !== undefined ? { quote: createReq.quote } : {}),
      ...(createReq.docStart !== undefined ? { docOffset: createReq.docStart } : {}),
      ...(createReq.docEnd !== undefined ? { docEnd: createReq.docEnd } : {}),
      ...(createReq.windowToken ? { windowToken: createReq.windowToken } : {}),
      ...(createReq.range ? { range: createReq.range } : {}),
      ...(createReq.startBlockId ? { startBlockId: createReq.startBlockId, startCharOffset: createReq.startCharOffset } : {}),
      ...(createReq.endBlockId ? { endBlockId: createReq.endBlockId, endCharOffset: createReq.endCharOffset } : {}),
      ...(createReq.contextBefore !== undefined ? { contextBefore: createReq.contextBefore } : {}),
      ...(createReq.contextAfter !== undefined ? { contextAfter: createReq.contextAfter } : {}),
    });
    if (!located.ok) return located.response;

    const startChunk = window.chunks.find((item) => item.chunkId === located.anchor.startChunkId);
    if (!startChunk) {
      return c.json({ error: "Anchor passage is no longer available", code: "target_not_found" }, 404);
    }

    const commentId = crypto.randomUUID();
    const authorLabel = documentActorLabel(actor);
    const quote = createReq.quote ?? located.anchor.text.trim();
    const payload: ChannelDocumentCommentPayload = {
      charStart: located.anchor.startCharOffset,
      charEnd: located.anchor.singleChunk ? located.anchor.endCharOffset : startChunk.body.length,
      ...(!located.anchor.singleChunk
        ? {
            endChunkId: located.anchor.endChunkId,
            endCharOffset: located.anchor.endCharOffset,
          }
        : {}),
      quote,
      body: createReq.body,
      status: "open",
      authorLabel,
      authorKind: actor.principal.kind,
      createdAt: new Date().toISOString(),
      replies: [],
    };
    return persistDocumentComment(c, {
      channelId,
      actor,
      chunkId: startChunk.chunkId,
      chunkStart: startChunk.start,
      chunkLength: startChunk.body.length,
      commentId,
      commandPrefix: "doc-comment-create",
      payload,
      window,
      status: 201,
    });
  }));

  app.post("/api/channels/:channelId/document/comments/:commentId", (c) => jsonErrors(c, async () => {
    const ctx = await loadDocumentWriteContext(c, parseChannelDocumentCommentUpdateRequest, "Invalid document comment update");
    if (!ctx.ok) return ctx.response;
    const { channelId, actor, input: updateReq, window } = ctx;
    const commentId = c.req.param("commentId");
    const existing = findDocumentCommentById(window, commentId);
    if (!existing) {
      return c.json({ error: "Document comment not found", code: "comment_not_found" }, 404);
    }

    const now = new Date().toISOString();
    const authorLabel = documentActorLabel(actor);
    let nextPayload: ChannelDocumentCommentPayload;
    if (updateReq.action === "reply") {
      nextPayload = {
        ...existing.payload,
        replies: [
          ...existing.payload.replies,
          {
            id: crypto.randomUUID(),
            body: updateReq.body,
            authorLabel,
            authorKind: actor.principal.kind,
            createdAt: now,
          },
        ],
      };
    } else if (updateReq.action === "resolving") {
      const { resolvedAt: _ra, resolvedBy: _rb, ...rest } = existing.payload;
      nextPayload = { ...rest, status: "resolving" };
    } else if (updateReq.action === "resolve") {
      nextPayload = {
        ...existing.payload,
        status: "resolved",
        resolvedAt: now,
        resolvedBy: authorLabel,
      };
    } else {
      const { resolvedAt: _ra, resolvedBy: _rb, ...rest } = existing.payload;
      nextPayload = { ...rest, status: "open" };
    }

    return persistDocumentComment(c, {
      channelId,
      actor,
      chunkId: existing.chunkId,
      chunkStart: existing.chunkStart,
      chunkLength: existing.chunkLength,
      commentId: existing.id,
      commandPrefix: `doc-comment-${updateReq.action}`,
      payload: nextPayload,
      window,
      status: 200,
    });
  }));

  app.get("/api/channels/:channelId/github-file", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const messageId = (c.req.query("messageId") ?? "").trim();
    if (!messageId) {
      return c.json({ error: "messageId is required", code: "invalid_request" }, 400);
    }
    const blockResult = await channelMessageResult(() =>
      postgresReadChannelBlockText(c.env, {
        channelId,
        blockId: messageId,
        principal: documentReadPrincipal(authUser),
      }),
    );
    if (!blockResult.ok) return blockResult.response;
    const outcome = await readEmbeddedGitHubFile(c.env, {
      spaceId: String(blockResult.payload.spaceId),
      actorUserId: authUser.agentRun?.ownerUserId ?? authUser.id,
      documentBody: String(blockResult.payload.body),
      rawHref: c.req.query("href") ?? "",
      containerLabel: "message",
    }, { findAppConnection });
    if (!outcome.ok) {
      return c.json({ error: outcome.error, code: outcome.code }, outcome.status);
    }
    return c.json(outcome.file as unknown as Record<string, unknown>, 200, NO_STORE);
  }));

  const loadChannelDocumentHistory = async (
    c: DocumentRouteContext,
    channelId: string,
    principal: DocumentReadPrincipal,
  ) => {
    const response = await readOrderedWindow(c.env, channelId, principal, { limit: MAX_DOCUMENT_WINDOW_CHUNKS });
    if (!response.ok) return { ok: false as const, response };
    const payload = (await response.json()) as HistoryPayload;
    const messages = Array.isArray(payload.messages) ? payload.messages : [];
    const editedBlocks = messages
      .filter((msg) => !msg.recalledAt && !msg.deletedAt && (Number(msg.entityVersion ?? 1) > 1 || Boolean(msg.editedAt)))
      .slice(-20);
    const blockRevisions = new Map<string, readonly ChannelBlockRevisionInput[]>();
    if (editedBlocks.length > 0) {
      await Promise.all(
        editedBlocks.map(async (msg) => {
          try {
            const history = await channelBlockHistory(c.env, {
              channelId,
              blockId: msg.messageId,
              principal,
              limit: 20,
            });
            if (history.revisions.length > 0 && history.recalledAt === null) {
              blockRevisions.set(msg.messageId, history.revisions);
            }
          } catch {
            // Block revisions may be disabled for this Space; fall back to message timeline.
          }
        }),
      );
    }
    return {
      ok: true as const,
      history: buildChannelDocumentHistory(messages, blockRevisions),
    };
  };

  app.get("/api/channels/:channelId/document/history", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const loaded = await loadChannelDocumentHistory(c, channelId, documentReadPrincipal(authUser));
    if (!loaded.ok) return loaded.response;
    return c.json(
      {
        headRevision: loaded.history.headRevision,
        revisions: loaded.history.revisions,
      },
      200,
      NO_STORE,
    );
  }));

  app.get("/api/channels/:channelId/document/revisions/:revision", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const revision = Number.parseInt(c.req.param("revision"), 10);
    if (!Number.isSafeInteger(revision) || revision < 1) {
      return c.json({ error: "revision must be a positive integer", code: "invalid_request" }, 400);
    }
    const loaded = await loadChannelDocumentHistory(c, channelId, documentReadPrincipal(authUser));
    if (!loaded.ok) return loaded.response;
    const snapshot = loaded.history.snapshotBody(revision);
    if (!snapshot) {
      return c.json({ error: "Revision not found", code: "revision_not_found" }, 404);
    }
    return c.json(
      {
        revision,
        body: snapshot.body,
        createdAt: snapshot.createdAt,
      },
      200,
      NO_STORE,
    );
  }));
}
