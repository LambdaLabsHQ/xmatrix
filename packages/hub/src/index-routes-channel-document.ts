import { MessageAuthorityError } from "@xmatrix/db";
import type { Context, Hono } from "hono";
import {
  CHANNEL_DOC_YJS_FRAGMENT,
  CHANNEL_DOC_YJS_HEARTBEAT_PING,
  CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX,
  channelDocumentSessionSocketPath,
  parseChannelDocumentCommentCreateRequest,
  parseChannelDocumentCommentPayload,
  parseChannelDocumentCommentUpdateRequest,
  parseChannelDocumentCursorRequest,
  parseChannelDocumentPatchRequest,
  parseChannelDocumentYjsTicketRequest,
  parseDocumentTransactionRequest,
  parseDocumentTransactionUndoRequest,
  type ChannelDocumentCommentPayload,
  type ChannelDocumentPatchResponse,
  type ChannelDocumentYjsTicketResponse,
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
  applyDocumentCommentUpdatePayload,
  createCrossSourceDocumentComment,
  createFlowDocumentComment,
  readAuthorizedDocumentComment,
  documentCommentAttachmentResponse,
  listAuthorizedCrossSourceDocumentComments,
} from "./channel-document-comments-store";
import { publishDocumentCommentsChanged } from "./channel-live-judgment";
import { notifyDocumentCommentAgents, updateDocumentThread } from "./document-comment-delivery";
import { CHANNEL_DOC_LIVE_SCOPE, channelDocumentSessionStub } from "./channel-document-do-host";
import {
  channelDocumentFileResponse,
  channelDocumentMediaResponse,
} from "./channel-document-media";
import { computeChannelDocumentWindowScopeHash } from "./channel-document-session";
import {
  cutoverChannelToDocumentStorage,
  resolveChannelDocumentLegacyLink,
} from "./channel-document-storage-cutover";
import {
  buildChannelDocumentHistory,
  type ChannelBlockRevisionInput,
} from "./channel-document-history";
import {
  appendChannelMessage,
  channelBlockHistory,
  channelEvaluationTraces,
  channelMessageCommand,
  channelMessageOutline,
  channelMessageResponse,
  channelMessageResult,
  scheduleChannelLiveDelivery,
} from "./channel-messages";
import {
  documentEnds,
  MAX_DOCUMENT_WINDOW_CHUNKS,
  projectHistoryPayloadWindow,
  readDocumentCommentEnds,
  readSelectionHistory,
  type DocumentEnds,
  type HistoryPayload,
} from "./channel-document-window";
import { deleteInlineComment } from "./delete-inline-comment";
import { scheduleChannelAbout } from "./channel-about-schedule";
import { retryDeniedAgentReadAcrossSpaces } from "./cross-space-read";
import {
  documentActorSnapshot,
  executeUnifiedDocumentPatch,
  executeUnifiedDocumentTransaction,
  statusForAnchorError,
  undoUnifiedDocumentTransaction,
  type DocumentWriteActor,
} from "./document-transactions";
import { findAppConnection } from "./apps";
import { readEmbeddedGitHubFile } from "./embedded-github-file";
import { jsonErrors, productCommandId, requireAuth } from "./index-shared";
import { channelDocumentSessionAccess, postgresCachedMessageRoute, postgresMessageErrorResponse, postgresReadChannelBlockText } from "./postgres-message-authority";
import { channelAboutEventForMessage } from "./product-message-post-commit";
import { scheduleAgentRunAttention } from "./runtime-transport/agent-attention";
import type { Env } from "./types";

const NO_STORE = { "cache-control": "private, no-store" };
const DEFAULT_DOCUMENT_WINDOW_CHUNKS = 80;
interface DocumentReadPrincipal {
  readonly kind: "user" | "agent";
  readonly id: string;
  readonly agentSpaceId?: string;
}

interface DocumentWindowOptions {
  readonly documentEndpoints?: DocumentEnds;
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
    readSelectionHistory(env, {
      channelId,
      documentEndpoints: options.documentEndpoints,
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
    documentStorage: payload.documentStorage === true,
    window: projectHistoryPayloadWindow(channelId, payload),
  };
}

function documentReadPrincipal(authUser: Awaited<ReturnType<typeof requireAuth>>): DocumentReadPrincipal {
  return authUser.agentRun
    ? { kind: "agent" as const, id: authUser.agentRun.agentId, agentSpaceId: authUser.agentRun.spaceId }
    : { kind: "user" as const, id: authUser.id };
}

function readMaxDocumentWindow(env: Env, channelId: string, principal: DocumentReadPrincipal, documentEndpoints?: DocumentEnds) {
  return readDocumentWindow(env, channelId, principal, { limit: MAX_DOCUMENT_WINDOW_CHUNKS, documentEndpoints });
}

function documentActorLabel(actor: DocumentWriteActor): string {
  return typeof actor.from.label === "string" && actor.from.label.trim()
    ? actor.from.label.trim()
    : actor.principal.id;
}

function scheduleDocumentBackground(c: DocumentRouteContext, task: Promise<unknown>): void {
  try {
    if (typeof c.executionCtx?.waitUntil === "function") {
      c.executionCtx.waitUntil(task);
      return;
    }
  } catch {
    /* Hono throws when executionCtx is unavailable in unit tests */
  }
  void task;
}

type DocumentRouteContext = Context<{ Bindings: Env }>;

async function loadDocumentWriteContext<T>(
  c: DocumentRouteContext,
  parseBody: (raw: unknown) => T | undefined,
  invalidMessage: string,
  ends?: (request: T, actor: DocumentWriteActor, channelId: string, authUser: Awaited<ReturnType<typeof requireAuth>>) => DocumentEnds | undefined | Promise<DocumentEnds | undefined>,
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
  let endpoints: DocumentEnds | undefined;
  try {
    endpoints = await ends?.(input, actor, channelId, authUser);
  } catch (error) {
    return { ok: false, response: postgresMessageErrorResponse(error) };
  }
  const loaded = await readMaxDocumentWindow(c.env, channelId, actor.principal, endpoints);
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
    readonly expectedAnnotationVersion: number;
    readonly payload: ChannelDocumentCommentPayload;
    readonly window: NonNullable<Parameters<typeof buildDocumentCommentView>[4]>;
    readonly authUser: Awaited<ReturnType<typeof requireAuth>>;
    readonly replyBody?: string;
    readonly status: 200 | 201;
  },
) {
  // Reject content the read codec would discard, including a reply past the thread limit.
  const parsed = parseChannelDocumentCommentPayload(input.payload);
  if (!parsed || parsed.replies.length !== input.payload.replies.length) {
    return c.json({ error: "The comment or thread exceeds the document limits.", code: "document_comment_limit" }, 413);
  }
  const authorLabel = documentActorLabel(input.actor);
  const res = await channelMessageResult(() =>
    channelMessageCommand(c.env, input.channelId, "document-comment-annotation", {
      // A thread can receive many replies and pass through the same status
      // repeatedly. Only a request identifies a single operation.
      commandId: productCommandId(c.req.raw, input.commandPrefix),
      channelId: input.channelId,
      messageId: input.chunkId,
      annotationId: input.commentId,
      expectedAnnotationVersion: input.expectedAnnotationVersion,
      expectedEntityVersion: input.window?.chunks.find(chunk => chunk.chunkId === input.chunkId)?.entityVersion,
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
  if (res.payload.reused === true) return c.json({ ok: true, comment }, input.status, NO_STORE);
  await publishDocumentCommentsChanged(c.env, input.channelId);
  const delivery = input.replyBody === undefined ? {} : await notifyDocumentCommentAgents(c.env, {
    channelId: input.channelId, actor: input.actor, authUser: input.authUser, window: input.window,
    comment: { ...comment, version: input.expectedAnnotationVersion + 1 }, body: input.replyBody,
    isReply: true,
    waitUntil: (task) => scheduleDocumentBackground(c, task),
  });
  return c.json({ ok: true, comment, ...delivery }, input.status, NO_STORE);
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
  const result = await run({ hostChannelId, authUser, actor, request });
  return c.json(result, 200, NO_STORE);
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
    const anchor = c.req.query("anchorBlockId")?.trim();
    const focus = c.req.query("focusBlockId")?.trim();
    if ((anchor !== undefined || focus !== undefined) &&
        (!anchor || !focus || beforePositionParam || beforeCursorParam)) {
      return c.json({ error: "Supply both document endpoints without a paging cursor.", code: "invalid_request" }, 400);
    }
    const opts: DocumentWindowOptions = {
      ...(anchor && focus ? { documentEndpoints: [anchor, focus] as const } : {}),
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

  app.post("/api/channels/:channelId/document/session", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    if (authUser.agentRun) {
      return c.json(
        { error: "Agents edit channel documents through /document/transactions or /document/patch", code: "agent_yjs_forbidden" },
        403,
      );
    }
    const channelId = c.req.param("channelId");
    const rawBody = await c.req.json().catch(() => ({}));
    if (
      rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
      && (rawBody as { document?: unknown }).document !== undefined
      && (rawBody as { document?: unknown }).document !== CHANNEL_DOC_YJS_FRAGMENT
    ) {
      return c.json(
        { error: "This document editor is out of date; reload to keep editing", code: "channel_document_client_outdated" },
        409,
      );
    }
    const req = parseChannelDocumentYjsTicketRequest(rawBody);
    if (!req) {
      return c.json({ error: "Invalid document session request", code: "invalid_request" }, 400);
    }
    const reader = documentReadPrincipal(authUser);
    const windowOpts: DocumentWindowOptions = {
      ...(req.anchorBlockId && req.focusBlockId
        ? { documentEndpoints: [req.anchorBlockId, req.focusBlockId] as const }
        : {}),
      ...(req.limit !== undefined ? { limit: req.limit } : {}),
      ...(req.beforePosition ? { beforePosition: req.beforePosition } : {}),
      ...(req.beforePosition && req.beforeMessageId ? { beforeMessageId: req.beforeMessageId } : {}),
    };
    const loaded = await readDocumentWindow(c.env, channelId, reader, windowOpts);
    if (!loaded.ok) return loaded.response;

    const actor = await messageMutationActor(c.env, authUser, channelId);
    const canWrite = !(actor instanceof Response)
      && (await channelDocumentSessionAccess(c.env, channelId, authUser.id)).canWrite === true;
    const canAppend = canWrite && !req.anchorBlockId && req.beforePosition === undefined;
    // A writable document session is the migration boundary. Do not migrate
    // from GET, from a read-only ticket or from an unverified partial page.
    if (canWrite && !loaded.documentStorage) {
      const migrated = await cutoverChannelToDocumentStorage(c.env, { channelId, principal: reader });
      if (migrated.cutoverRevision !== loaded.window.view.contentRevision) {
        return c.json({ code: "revision_conflict", error: "The document changed while opening. Reconnect." }, 409, NO_STORE);
      }
    }
    const window = loaded.window;
    const windowScopeHash = await computeChannelDocumentWindowScopeHash(
      window.chunks.map((ch) => ch.chunkId),
    );
    const isLiveTailWindow = !req.anchorBlockId && req.beforePosition === undefined;
    const routingScope = isLiveTailWindow ? CHANNEL_DOC_LIVE_SCOPE : windowScopeHash;
    const stub = channelDocumentSessionStub(c.env, channelId, routingScope);
    if (!stub) {
      return c.json(
        { error: "Live document co-editing sessions are unavailable", code: "channel_document_session_unavailable" },
        503,
      );
    }

    const ticket = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "");
    const label = authUser.name || authUser.email;
    const head = {
      contentRevision: window.view.contentRevision ?? 0,
      hasOlder: window.view.hasOlder,
      windowToken: window.view.windowToken!,
      blocks: window.view.blocks ?? [],
      sections: window.chunks.map((ch) => ({
        blockId: ch.chunkId,
        body: ch.body,
        editable: ch.editable,
        ...(ch.entityVersion !== undefined ? { entityVersion: ch.entityVersion } : {}),
      })),
    };
    const registered = await stub.fetch(
      new Request("https://page-session/internal/channel-doc/ticket", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ticket,
          channelId,
          windowScopeHash,
          canEdit: canWrite,
          canAppend,
          head,
          principal: {
            id: authUser.id,
            label,
            ...(canWrite ? { actorSnapshot: actor.from } : {}),
          },
        }),
      }),
    );
    if (!registered.ok) {
      return c.json(
        { error: "Document co-editing session is unavailable", code: "channel_document_session_unavailable" },
        503,
      );
    }

    const response: ChannelDocumentYjsTicketResponse = {
      protocol: `${CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX}${ticket}`,
      socketPath: channelDocumentSessionSocketPath(channelId, routingScope),
      windowScopeHash,
      canEdit: canWrite,
      canAppend,
      contentRevision: head.contentRevision,
      hasOlder: head.hasOlder,
      windowToken: head.windowToken,
      blocks: head.blocks,
      fragment: CHANNEL_DOC_YJS_FRAGMENT,
      heartbeat: CHANNEL_DOC_YJS_HEARTBEAT_PING,
    };
    return c.json(response, 200, NO_STORE);
  }));

  app.get("/ws/channels/:channelId/document/session", async (c) => {
    const protocol = c.req.header("sec-websocket-protocol")?.split(",")[0]?.trim() ?? "";
    if (c.req.header("Upgrade") !== "websocket" || !protocol.startsWith(CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX)) {
      return c.json({ error: "Expected a channel document Yjs WebSocket" }, 426);
    }
    const scope = (c.req.query("scope") ?? "").trim();
    if (!scope || scope.length > 128) {
      return c.json({ error: "Window scope is required", code: "invalid_request" }, 400);
    }
    const stub = channelDocumentSessionStub(c.env, c.req.param("channelId"), scope);
    if (!stub) {
      return c.json({ error: "Live document co-editing sessions are unavailable" }, 503);
    }
    const headers = new Headers(c.req.raw.headers);
    headers.set("x-xmatrix-channel-doc-ticket", protocol.slice(CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX.length));
    return stub.fetch(new Request("https://page-session/ws-channel-doc", { headers }));
  });

  const serveDocumentMedia = async (c: DocumentRouteContext, kind: "media" | "file") => {
    const channelId = c.req.param("channelId") ?? "";
    if (!channelId) {
      return c.json({ error: "channelId is required", code: "invalid_request" }, 400);
    }
    const authUser = await requireAuth(c.req.raw, c.env);
    const route = await postgresCachedMessageRoute(c.env, channelId, `channel-doc-${kind}:${crypto.randomUUID()}`);
    const input = { spaceId: route.placement.spaceId, channelId, principal: documentReadPrincipal(authUser) };
    return kind === "media"
      ? channelDocumentMediaResponse(c, input)
      : channelDocumentFileResponse(c, input);
  };

  app.get("/api/channels/:channelId/document/media/:file", (c) =>
    jsonErrors(c, () => serveDocumentMedia(c, "media")),
  );

  app.get("/api/channels/:channelId/document/files/:file", (c) =>
    jsonErrors(c, () => serveDocumentMedia(c, "file")),
  );

  app.post("/api/channels/:channelId/document/cutover", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const actor = await messageMutationActor(c.env, authUser, channelId);
    if (actor instanceof Response) return actor;
    const outcome = await cutoverChannelToDocumentStorage(c.env, {
      channelId,
      principal: actor.principal,
    });
    return c.json({ ok: true, ...outcome }, 200, NO_STORE);
  }));

  app.get("/api/channels/:channelId/document/legacy-link", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const blockId = c.req.query("blockId")?.trim() || undefined;
    const seqParam = c.req.query("sequence")?.trim();
    const legacySequence = seqParam ? Number.parseInt(seqParam, 10) : undefined;
    if (!blockId && (!legacySequence || !Number.isSafeInteger(legacySequence) || legacySequence < 1)) {
      return c.json({ error: "Provide blockId or a positive integer sequence", code: "invalid_request" }, 400);
    }
    const resolved = await resolveChannelDocumentLegacyLink(c.env, {
      channelId,
      principal: documentReadPrincipal(authUser),
      ...(blockId ? { blockId } : { legacySequence }),
    });
    if (!resolved) {
      return c.json({ error: "Legacy document link target not found", code: "target_not_found" }, 404, NO_STORE);
    }
    return c.json({ ok: true, block: resolved }, 200, NO_STORE);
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
    const ctx = await loadDocumentWriteContext(c, parseChannelDocumentPatchRequest, "Invalid document patch request",
      request => request.mode === "append" ? undefined : documentEnds(request));
    if (!ctx.ok) return ctx.response;
    const { channelId, actor, input: patchRequest, rawMessages, hasOlder, window } = ctx;
    if (patchRequest.mode !== "append") {
      const receipt = await executeUnifiedDocumentPatch(c.env, {
        hostChannelId: channelId, actor, authUser: ctx.authUser,
        opId: patchRequest.opId ?? productCommandId(c.req.raw, "doc-patch"),
        patch: { request: patchRequest, snapshot: { rawMessages, hasOlder, window } },
      });
      if (actor.run && receipt.focusBlockId) {
        scheduleAgentRunAttention(c, actor.run, {
          channelId, blockId: receipt.focusBlockId, charOffset: receipt.focusCharOffset,
          charEnd: receipt.focusCharOffset, verb: "editing", source: "explicit_write",
        });
      }
      return c.json(receipt, 200, NO_STORE);
    }

    const plan = planChannelDocumentPatch(window, patchRequest);
    if (!plan.ok) {
      return c.json({ error: plan.error, code: plan.code, matchCount: plan.matchCount }, statusForAnchorError(plan.code));
    }

    const snapshot = documentActorSnapshot(actor);
    const messageId = crypto.randomUUID();
    const appendCommand = {
      commandId: patchRequest.opId
        ? `doc-patch:${patchRequest.opId}`
        : productCommandId(c.req.raw, "doc-patch-append", messageId),
      messageId,
      channelId,
      body: patchRequest.text,
      sender: snapshot,
      principal: actor.principal,
    };
    const res = await channelMessageResult(() =>
      appendChannelMessage(c.env, channelId, appendCommand),
    );
    if (!res.ok) return res.response;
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
    const confirmedId = typeof res.payload.messageId === "string" ? res.payload.messageId : messageId;
    if (res.payload.reused !== true) {
      scheduleChannelLiveDelivery(c.env, scheduleTask, channelId, {
        messageId: confirmedId,
        channelId,
        sequence: res.payload.sequence,
        body: patchRequest.text,
        sentAt: res.payload.committedAt,
        from: actor.from,
      });
      const aboutEvent = channelAboutEventForMessage(Number(res.payload.sequence));
      if (aboutEvent) {
        scheduleTask(
          scheduleChannelAbout(c.env, { channelId, event: aboutEvent }).catch(() => undefined),
        );
      }
    }
    const nextRevision = typeof res.payload.contentRevision === "number" ? res.payload.contentRevision : undefined;
    // An append may race a later insert. Avoid synthesizing a token across a
    // gap in the revision sequence, or attaching a pre-append window to a write.
    const nextWindow = !res.payload.reused && nextRevision === (window.view.contentRevision ?? 0) + 1
      ? projectChannelDocumentWindow(channelId, [...rawMessages, {
          messageId: confirmedId, sequence: Number(res.payload.sequence), body: patchRequest.text,
          authorKind: actor.principal.kind, entityVersion: 1,
        }], hasOlder, { contentRevision: nextRevision })
      : null;
    if (actor.run) {
      scheduleAgentRunAttention(c, actor.run, {
        channelId, blockId: confirmedId, charOffset: patchRequest.text.length, charEnd: patchRequest.text.length,
        verb: "writing", source: "explicit_write",
      });
    }
    const responseBody: ChannelDocumentPatchResponse = {
      ok: true, mode: "append", appliedStart: plan.appliedStart, appliedEnd: plan.appliedEnd,
      totalChars: plan.totalChars, mutatedChunks: 1,
      ...(nextRevision !== undefined ? { contentRevision: nextRevision } : {}),
      ...(nextWindow ? {
        windowToken: nextWindow.view.windowToken, blocks: nextWindow.view.blocks,
      } : {}),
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

    const loaded = await readMaxDocumentWindow(c.env, channelId, documentReadPrincipal(authUser), documentEnds(cursorReq));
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

  app.get("/api/channels/:channelId/document/comments/:commentId/attachments/:attachmentId", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const row = await readAuthorizedDocumentComment(c.env, {
      channelId: c.req.param("channelId"), commentId: c.req.param("commentId"),
      authUser, principal: documentReadPrincipal(authUser),
    });
    return documentCommentAttachmentResponse(c, row, c.req.param("attachmentId"));
  }));

  app.get("/api/channels/:channelId/document/comments", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const includeResolved = c.req.query("includeResolved") === "true";
    const loaded = await readMaxDocumentWindow(c.env, channelId, documentReadPrincipal(authUser));
    if (!loaded.ok) return loaded.response;
    const legacyComments = projectChannelDocumentComments(loaded.window, { includeResolved });
    const crossSourceComments = await listAuthorizedCrossSourceDocumentComments(c.env, {
      channelId,
      authUser,
      window: loaded.window,
      includeResolved,
    });
    const byId = new Map(legacyComments.map((item) => [item.id, item]));
    for (const item of crossSourceComments) byId.set(item.id, item);
    const comments = [...byId.values()].sort(
      (a, b) => a.docStart - b.docStart || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
    );
    return c.json({ ok: true, comments, windowToken: loaded.window.view.windowToken }, 200, NO_STORE);
  }));

  app.post("/api/channels/:channelId/document/comments", (c) => jsonErrors(c, async () => {
    const ctx = await loadDocumentWriteContext(c, parseChannelDocumentCommentCreateRequest, "Invalid document comment request", request => documentEnds(request));
    if (!ctx.ok) return ctx.response;
    const { authUser, channelId, actor, input: createReq, window } = ctx;
    if (createReq.sourceSpans && createReq.sourceSpans.length > 0) {
      const comment = await createCrossSourceDocumentComment(c.env, {
        channelId,
        authUser,
        actor,
        authorLabel: documentActorLabel(actor),
        window,
        request: { ...createReq, sourceSpans: createReq.sourceSpans },
      });
      await publishDocumentCommentsChanged(c.env, channelId);
      const delivery = await notifyDocumentCommentAgents(c.env, {
        channelId, authUser, actor, comment, window, body: createReq.body,
        waitUntil: (task) => scheduleDocumentBackground(c, task),
      });
      return c.json({ ok: true, comment, ...delivery }, 201, NO_STORE);
    }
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

    const authorLabel = documentActorLabel(actor);
    const quote = createReq.quote ?? located.anchor.text;
    if (quote.length > 4000) return c.json({ error: "Quote too long", code: "document_comment_limit" }, 413);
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
    const comment = await createFlowDocumentComment(c.env, {
      channelId, actor, window, anchorBlockId: startChunk.chunkId, payload, uploads: createReq.attachments,
    });
    await publishDocumentCommentsChanged(c.env, channelId);
    const delivery = await notifyDocumentCommentAgents(c.env, {
      channelId, authUser, actor, comment, window, body: createReq.body,
      waitUntil: (task) => scheduleDocumentBackground(c, task),
    });
    return c.json({ ok: true, comment, ...delivery }, 201, NO_STORE);
  }));

  app.post("/api/channels/:channelId/document/comments/:commentId", (c) => jsonErrors(c, async () => {
    const commentId = c.req.param("commentId");
    const ctx = await loadDocumentWriteContext(c, parseChannelDocumentCommentUpdateRequest, "Invalid document comment update",
      async (request, actor, channelId, authUser) => {
        if (request.action === "delete" && request.source === "message") return [commentId, commentId] as const;
        const row = await readAuthorizedDocumentComment(c.env, { channelId, commentId, authUser, principal: actor.principal });
        if (row?.anchorBlockId) return [row.anchorBlockId, row.endBlockId ?? row.anchorBlockId] as const;
        return readDocumentCommentEnds(c.env, channelId, actor.principal, commentId).catch(error => {
          if (error instanceof MessageAuthorityError && error.code === "comment_not_found") return undefined;
          throw error;
        });
      });
    if (!ctx.ok) return ctx.response;
    const { authUser, channelId, actor, input: updateReq, window } = ctx;
    if (updateReq.action === "delete") {
      if (actor.principal.kind !== "user") return c.json({ error: "A person must delete the comment" }, 403);
      if (updateReq.source === "message") {
        return channelMessageResponse(() => deleteInlineComment(c.env, {
          channelId, commentId, commandId: productCommandId(c.req.raw, "doc-comment-delete"), actor, entries: updateReq.entries,
          before: ctx.rawMessages, revision: window.view.contentRevision,
        }));
      }
    }
    const updated = await updateDocumentThread(c.env, {
      channelId, commentId, authUser, actor, authorLabel: documentActorLabel(actor), window, update: updateReq,
      waitUntil: (task) => scheduleDocumentBackground(c, task),
    });
    if (updated) {
      if (updateReq.action === "delete") return c.json({ ok: true }, 200, NO_STORE);
      return c.json({ ok: true, ...updated }, 200, NO_STORE);
    }
    if (updateReq.action === "crystallize" || (updateReq.action === "reply" && updateReq.attachments?.length)) {
      return c.json({ error: "This operation requires a native document comment", code: "comment_not_found" }, 404);
    }
    const existing = findDocumentCommentById(window, commentId);
    if (!existing) {
      return c.json({ error: "Document comment not found", code: "comment_not_found" }, 404);
    }

    if (updateReq.action === "delete") {
      const removed = await channelMessageResponse(() => channelMessageCommand(c.env, channelId, "document-comment-annotation", {
        commandId: productCommandId(c.req.raw, "doc-comment-delete"), channelId, messageId: existing.chunkId,
        annotationId: commentId, expectedAnnotationVersion: updateReq.version, action: "remove",
        expectedEntityVersion: window.chunks.find(chunk => chunk.chunkId === existing.chunkId)?.entityVersion,
        principal: actor.principal,
      }));
      if (removed.ok) await publishDocumentCommentsChanged(c.env, channelId);
      return removed;
    }

    const now = new Date().toISOString();
    const authorLabel = documentActorLabel(actor);
    const nextPayload = applyDocumentCommentUpdatePayload(
      existing.payload,
      updateReq,
      authorLabel,
      actor,
      now,
    );

    return persistDocumentComment(c, {
      channelId,
      actor,
      authUser,
      ...(updateReq.action === "reply" ? { replyBody: updateReq.body } : {}),
      chunkId: existing.chunkId,
      chunkStart: existing.chunkStart,
      chunkLength: existing.chunkLength,
      commentId: existing.id,
      expectedAnnotationVersion: existing.version ?? -1,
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
