import { MessageAuthorityError } from "@xmatrix/db";
import type { Context, Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import * as mbt from "#mbt/http_routes_core";
import { shieldJson, unshieldValue } from "./mbt-json";
import {
  CHANNEL_DOC_YJS_FRAGMENT, CHANNEL_DOC_YJS_HEARTBEAT_PING, CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX,
  channelDocumentSessionSocketPath, parseChannelDocumentCommentCreateRequest, parseChannelDocumentCommentPayload,
  parseChannelDocumentCommentUpdateRequest, parseChannelDocumentCursorRequest, parseChannelDocumentPatchRequest,
  parseChannelDocumentYjsTicketRequest, parseDocumentTransactionRequest, parseDocumentTransactionUndoRequest,
  type ChannelDocumentCommentCreateRequest, type ChannelDocumentCommentPayload, type ChannelDocumentPatchResponse, type ChannelDocumentYjsTicketResponse,
} from "@xmatrix/protocol";
import { messageMutationActor } from "./agent-run-channel-delegation";
import {
  buildDocumentCommentView, findDocumentCommentById, locateDocumentAnchor, planChannelDocumentPatch,
  projectChannelDocumentComments, projectChannelDocumentWindow, type ChannelDocumentChunk, type ChannelDocumentWindow, type StorageChunkInput,
} from "./channel-document-adapter";
import {
  applyDocumentCommentUpdatePayload, createCrossSourceDocumentComment, createFlowDocumentComment,
  readAuthorizedDocumentComment, documentCommentAttachmentResponse, listAuthorizedCrossSourceDocumentComments,
} from "./channel-document-comments-store";
import { publishDocumentCommentsChanged } from "./channel-live-judgment";
import { notifyDocumentCommentAgents, updateDocumentThread } from "./document-comment-delivery";
import { CHANNEL_DOC_LIVE_SCOPE, channelDocumentSessionStub } from "./channel-document-do-host";
import { channelDocumentFileResponse, channelDocumentMediaResponse } from "./channel-document-media";
import { computeChannelDocumentWindowScopeHash } from "./channel-document-session";
import { cutoverChannelToDocumentStorage, resolveChannelDocumentLegacyLink } from "./channel-document-storage-cutover";
import { buildChannelDocumentHistory, type ChannelBlockRevisionInput } from "./channel-document-history";
import {
  appendChannelMessage, channelBlockHistory, channelEvaluationTraces, channelMessageCommand,
  channelMessageOutline, channelMessageResponse, channelMessageResult, scheduleChannelLiveDelivery,
} from "./channel-messages";
import {
  documentEnds, MAX_DOCUMENT_WINDOW_CHUNKS, projectHistoryPayloadWindow, readDocumentCommentEnds,
  readSelectionHistory, type DocumentEnds, type HistoryPayload,
} from "./channel-document-window";
import { deleteInlineComment } from "./delete-inline-comment";
import { scheduleChannelAbout } from "./channel-about-schedule";
import { retryDeniedAgentReadAcrossSpaces } from "./cross-space-read";
import {
  documentActorSnapshot, executeUnifiedDocumentPatch, executeUnifiedDocumentTransaction,
  statusForAnchorError, undoUnifiedDocumentTransaction, type DocumentWriteActor,
} from "./document-transactions";
import { findAppConnection } from "./apps";
import { readEmbeddedGitHubFile } from "./embedded-github-file";
import { jsonErrors, productCommandId, requireAuth } from "./index-shared";
import { channelDocumentSessionAccess, postgresCachedMessageRoute, postgresMessageErrorResponse, postgresReadChannelBlockText } from "./postgres-message-authority";
import { channelAboutEventForMessage } from "./product-message-post-commit";
import { scheduleAgentRunAttention } from "./runtime-transport/agent-attention";
import type { Env } from "./types";

const NO_STORE = { "cache-control": "private, no-store" };
type DocumentRouteContext = Context<{ Bindings: Env }>;
interface DocumentReadPrincipal { readonly kind: "user" | "agent"; readonly id: string; readonly agentSpaceId?: string; }
interface DocumentWindowOptions {
  readonly documentEndpoints?: DocumentEnds; readonly limit?: number;
  readonly beforePosition?: string; readonly beforeMessageId?: string; readonly beforeCursor?: number;
}

function docPlanErr(c: DocumentRouteContext, plan: { status: number; payload_json: string }) {
  return c.json(JSON.parse(plan.payload_json), plan.status as ContentfulStatusCode);
}

async function readOrderedWindow(env: Env, channelId: string, principal: DocumentReadPrincipal, options: DocumentWindowOptions = {}) {
  const plan = JSON.parse(mbt.planOrderedWindowQuery(
    options.limit !== undefined, Math.trunc(options.limit ?? 80), MAX_DOCUMENT_WINDOW_CHUNKS,
    options.beforePosition !== undefined, options.beforeCursor !== undefined,
  )) as { limit: number; useLegacySequenceCursor: boolean; order: "sequence" | "position" };
  return channelMessageResponse(() => readSelectionHistory(env, {
    channelId, documentEndpoints: options.documentEndpoints, principal, order: plan.order, limit: plan.limit,
    ...(options.beforePosition !== undefined ? { beforePosition: options.beforePosition } : {}),
    ...(options.beforePosition !== undefined && options.beforeMessageId !== undefined ? { beforeMessageId: options.beforeMessageId } : {}),
    ...(plan.useLegacySequenceCursor ? { beforeSequence: options.beforeCursor } : {}),
  }));
}

async function readDocumentWindow(env: Env, channelId: string, principal: DocumentReadPrincipal, options: DocumentWindowOptions = {}) {
  const response = await readOrderedWindow(env, channelId, principal, options);
  if (!response.ok) return { ok: false as const, response };
  const payload = (await response.json()) as HistoryPayload;
  return {
    ok: true as const,
    rawMessages: Array.isArray(payload.messages) ? (payload.messages as unknown as StorageChunkInput[]) : [],
    hasOlder: Boolean(payload.hasMore), documentStorage: payload.documentStorage === true,
    window: projectHistoryPayloadWindow(channelId, payload),
  };
}

function documentReadPrincipal(authUser: Awaited<ReturnType<typeof requireAuth>>): DocumentReadPrincipal {
  return authUser.agentRun
    ? { kind: "agent" as const, id: authUser.agentRun.agentId, agentSpaceId: authUser.agentRun.spaceId }
    : { kind: "user" as const, id: authUser.id };
}

async function readChannelAuth(c: DocumentRouteContext) {
  const authUser = await requireAuth(c.req.raw, c.env);
  return { authUser, channelId: c.req.param("channelId")!, principal: documentReadPrincipal(authUser) };
}

function readMaxDocumentWindow(env: Env, channelId: string, principal: DocumentReadPrincipal, documentEndpoints?: DocumentEnds) {
  return readDocumentWindow(env, channelId, principal, { limit: MAX_DOCUMENT_WINDOW_CHUNKS, documentEndpoints });
}

function documentActorLabel(actor: DocumentWriteActor): string {
  return typeof actor.from.label === "string" && actor.from.label.trim() ? actor.from.label.trim() : actor.principal.id;
}

function scheduleDocumentBackground(c: DocumentRouteContext, task: Promise<unknown>): void {
  try { if (typeof c.executionCtx?.waitUntil === "function") { c.executionCtx.waitUntil(task); return; } }
  catch { /* Hono throws when executionCtx is unavailable in unit tests */ }
  void task;
}

async function requireChannelActor(c: DocumentRouteContext) {
  const authUser = await requireAuth(c.req.raw, c.env);
  const channelId = c.req.param("channelId") ?? "";
  if (!channelId) return { ok: false as const, response: c.json({ error: "channelId is required", code: "invalid_request" }, 400) };
  const actor = await messageMutationActor(c.env, authUser, channelId);
  if (actor instanceof Response) return { ok: false as const, response: actor };
  return { ok: true as const, authUser, channelId, actor };
}

async function loadDocumentWriteContext<T>(
  c: DocumentRouteContext, parseBody: (raw: unknown) => T | undefined, invalidMessage: string,
  ends?: (request: T, actor: DocumentWriteActor, channelId: string, authUser: Awaited<ReturnType<typeof requireAuth>>) => DocumentEnds | undefined | Promise<DocumentEnds | undefined>,
) {
  const authed = await requireChannelActor(c);
  if (!authed.ok) return authed;
  const { authUser, channelId, actor } = authed;
  const input = parseBody(await c.req.json().catch(() => undefined));
  if (!input) return { ok: false as const, response: c.json({ error: invalidMessage, code: "invalid_request" }, 400) };
  let endpoints: DocumentEnds | undefined;
  try { endpoints = await ends?.(input, actor, channelId, authUser); }
  catch (error) { return { ok: false as const, response: postgresMessageErrorResponse(error) }; }
  const loaded = await readMaxDocumentWindow(c.env, channelId, actor.principal, endpoints);
  if (!loaded.ok) return { ok: false as const, response: loaded.response };
  return { ok: true as const, authUser, channelId, actor, input, rawMessages: loaded.rawMessages, hasOlder: loaded.hasOlder, window: loaded.window };
}

function resolveAnchorOrResponse(c: DocumentRouteContext, window: Parameters<typeof locateDocumentAnchor>[0], query: Parameters<typeof locateDocumentAnchor>[1]) {
  const located = locateDocumentAnchor(window, query);
  return located.ok ? located : { ok: false as const, response: c.json({ error: located.error, code: located.code }, statusForAnchorError(located.code)) };
}

async function persistDocumentComment(
  c: DocumentRouteContext,
  input: {
    readonly channelId: string; readonly actor: DocumentWriteActor; readonly chunkId: string;
    readonly chunkStart: number; readonly chunkLength: number; readonly commentId: string;
    readonly commandPrefix: string; readonly expectedAnnotationVersion: number; readonly payload: ChannelDocumentCommentPayload;
    readonly window: NonNullable<Parameters<typeof buildDocumentCommentView>[4]>;
    readonly authUser: Awaited<ReturnType<typeof requireAuth>>; readonly replyBody?: string; readonly status: 200 | 201;
  },
) {
  const parsed = parseChannelDocumentCommentPayload(input.payload);
  if (!parsed || parsed.replies.length !== input.payload.replies.length) {
    return c.json({ error: "The comment or thread exceeds the document limits.", code: "document_comment_limit" }, 413);
  }
  const res = await channelMessageResult(() => channelMessageCommand(c.env, input.channelId, "document-comment-annotation", {
    commandId: productCommandId(c.req.raw, input.commandPrefix), channelId: input.channelId, messageId: input.chunkId,
    annotationId: input.commentId, expectedAnnotationVersion: input.expectedAnnotationVersion,
    expectedEntityVersion: input.window?.chunks.find(chunk => chunk.chunkId === input.chunkId)?.entityVersion,
    payload: input.payload, authorLabel: documentActorLabel(input.actor), principal: input.actor.principal,
  }));
  if (!res.ok) return res.response;
  const comment = buildDocumentCommentView(input.commentId, input.chunkStart, input.chunkLength, input.payload, input.window, input.chunkId);
  if (res.payload.reused === true) return c.json({ ok: true, comment }, input.status, NO_STORE);
  await publishDocumentCommentsChanged(c.env, input.channelId);
  const delivery = input.replyBody === undefined ? {} : await notifyDocumentCommentAgents(c.env, {
    channelId: input.channelId, actor: input.actor, authUser: input.authUser, window: input.window,
    comment: { ...comment, version: input.expectedAnnotationVersion + 1 }, body: input.replyBody, isReply: true,
    waitUntil: (task) => scheduleDocumentBackground(c, task),
  });
  return c.json({ ok: true, comment, ...delivery }, input.status, NO_STORE);
}

async function fetchChannelReadWithCrossSpaceRetry(c: DocumentRouteContext, channelId: string, readWithPrincipal: (reader: DocumentReadPrincipal) => Promise<Response>) {
  const authUser = await requireAuth(c.req.raw, c.env);
  let response = await readWithPrincipal(documentReadPrincipal(authUser));
  if (authUser.agentRun) {
    response = await retryDeniedAgentReadAcrossSpaces(c.env, authUser.agentRun, { channelId }, response, readWithPrincipal);
  }
  return { authUser, response };
}

async function serveChannelReadWithCrossSpaceRetry(c: DocumentRouteContext, channelId: string, readWithPrincipal: (reader: DocumentReadPrincipal) => Promise<Response>): Promise<Response> {
  const { response } = await fetchChannelReadWithCrossSpaceRetry(c, channelId, readWithPrincipal);
  return response.ok ? c.json(await response.json(), 200, NO_STORE) : response;
}

async function handleDocumentTransactionPost<T>(
  c: DocumentRouteContext, parseBody: (raw: unknown) => T | undefined, invalidMessage: string,
  run: (ctx: { readonly hostChannelId: string; readonly authUser: Awaited<ReturnType<typeof requireAuth>>; readonly actor: DocumentWriteActor; readonly request: T }) => Promise<unknown>,
): Promise<Response> {
  const authed = await requireChannelActor(c);
  if (!authed.ok) return authed.response;
  const request = parseBody(await c.req.json().catch(() => undefined));
  if (!request) return c.json({ error: invalidMessage, code: "invalid_request" }, 400);
  return c.json(await run({ hostChannelId: authed.channelId, authUser: authed.authUser, actor: authed.actor, request }), 200, NO_STORE);
}

export function registerChannelDocumentRoutes(app: Hono<{ Bindings: Env }>): void {
  app.get("/api/channels/:channelId/outline", (c) => jsonErrors(c, () => {
    const channelId = c.req.param("channelId");
    return serveChannelReadWithCrossSpaceRetry(c, channelId, (reader) =>
      channelMessageResponse(async () => ({ ...(await channelMessageOutline(c.env, { channelId, principal: reader })) })));
  }));

  app.get("/api/channels/:channelId/evaluation-traces", (c) => jsonErrors(c, () => {
    const channelId = c.req.param("channelId");
    const limitParam = c.req.query("limit");
    const parsedLimit = limitParam ? Number.parseInt(limitParam, 10) : undefined;
    const limit = parsedLimit !== undefined && Number.isFinite(parsedLimit) ? parsedLimit : undefined;
    return serveChannelReadWithCrossSpaceRetry(c, channelId, (reader) =>
      channelMessageResponse(async () => ({ traces: await channelEvaluationTraces(c.env, { channelId, principal: reader, ...(limit !== undefined ? { limit } : {}) }) })));
  }));

  app.get("/api/channels/:channelId/document", (c) => jsonErrors(c, async () => {
    const channelId = c.req.param("channelId");
    const qPlan = mbt.parseDocumentGetQuery(shieldJson({
      limit: c.req.query("limit"), beforePosition: c.req.query("beforePosition"), beforeMessageId: c.req.query("beforeMessageId"),
      beforeCursor: c.req.query("beforeCursor"), anchorBlockId: c.req.query("anchorBlockId"), focusBlockId: c.req.query("focusBlockId"),
    }).json);
    if (!qPlan.ok) return docPlanErr(c, qPlan);
    const opts = JSON.parse(qPlan.payload_json) as DocumentWindowOptions;
    const { authUser, response } = await fetchChannelReadWithCrossSpaceRetry(c, channelId, (reader) => readOrderedWindow(c.env, channelId, reader, opts));
    if (!response.ok) return response;
    const window = projectHistoryPayloadWindow(channelId, (await response.json()) as HistoryPayload);
    if (authUser.agentRun && window.chunks.length > 0) {
      const tail = window.chunks[window.chunks.length - 1]!;
      scheduleAgentRunAttention(c, authUser.agentRun, { channelId, blockId: tail.chunkId, charOffset: tail.body.length, charEnd: tail.body.length, verb: "reading", source: "explicit_read" });
    }
    return c.json({ ok: true, document: window.view }, 200, NO_STORE);
  }));

  app.post("/api/channels/:channelId/document/session", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const rawBody = await c.req.json().catch(() => ({}));
    const pre = mbt.validateDocumentSessionRequest(Boolean(authUser.agentRun), shieldJson(rawBody).json, CHANNEL_DOC_YJS_FRAGMENT);
    if (!pre.ok) return docPlanErr(c, pre);
    const channelId = c.req.param("channelId");
    const req = parseChannelDocumentYjsTicketRequest(rawBody);
    if (!req) return c.json({ error: "Invalid document session request", code: "invalid_request" }, 400);
    const reader = documentReadPrincipal(authUser);
    const loaded = await readDocumentWindow(c.env, channelId, reader, {
      ...(req.anchorBlockId && req.focusBlockId ? { documentEndpoints: [req.anchorBlockId, req.focusBlockId] as const } : {}),
      ...(req.limit !== undefined ? { limit: req.limit } : {}),
      ...(req.beforePosition ? { beforePosition: req.beforePosition } : {}),
      ...(req.beforePosition && req.beforeMessageId ? { beforeMessageId: req.beforeMessageId } : {}),
    });
    if (!loaded.ok) return loaded.response;
    const actor = await messageMutationActor(c.env, authUser, channelId);
    const canWrite = !(actor instanceof Response) && (await channelDocumentSessionAccess(c.env, channelId, authUser.id)).canWrite === true;
    const canAppend = canWrite && !req.anchorBlockId && req.beforePosition === undefined;
    if (canWrite && !loaded.documentStorage) {
      const migrated = await cutoverChannelToDocumentStorage(c.env, { channelId, principal: reader });
      if (migrated.cutoverRevision !== loaded.window.view.contentRevision) {
        return c.json({ code: "revision_conflict", error: "The document changed while opening. Reconnect." }, 409, NO_STORE);
      }
    }
    const window = loaded.window;
    const windowScopeHash = await computeChannelDocumentWindowScopeHash(window.chunks.map((ch) => ch.chunkId));
    const routingScope = !req.anchorBlockId && req.beforePosition === undefined ? CHANNEL_DOC_LIVE_SCOPE : windowScopeHash;
    const stub = channelDocumentSessionStub(c.env, channelId, routingScope);
    if (!stub) return c.json({ error: "Live document co-editing sessions are unavailable", code: "channel_document_session_unavailable" }, 503);
    const ticket = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "");
    const ticketSh = shieldJson({
      ticket, channelId, windowScopeHash, canWrite, canAppend,
      contentRevision: window.view.contentRevision ?? 0, hasOlder: window.view.hasOlder,
      windowToken: window.view.windowToken!, blocks: window.view.blocks ?? [], chunks: window.chunks,
      userId: authUser.id, label: authUser.name || authUser.email, actorSnapshot: canWrite ? actor.from : null,
      subprotocolPrefix: CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX, socketPath: channelDocumentSessionSocketPath(channelId, routingScope),
      fragment: CHANNEL_DOC_YJS_FRAGMENT, heartbeat: CHANNEL_DOC_YJS_HEARTBEAT_PING,
    });
    const built = unshieldValue(JSON.parse(mbt.buildDocumentSessionTicketJson(ticketSh.json)), ticketSh.shielded) as {
      registerBody: Record<string, unknown>; response: ChannelDocumentYjsTicketResponse;
    };
    const registered = await stub.fetch(new Request("https://page-session/internal/channel-doc/ticket", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(built.registerBody),
    }));
    if (!registered.ok) return c.json({ error: "Document co-editing session is unavailable", code: "channel_document_session_unavailable" }, 503);
    return c.json(built.response, 200, NO_STORE);
  }));

  app.get("/ws/channels/:channelId/document/session", async (c) => {
    const wsPlan = mbt.validateDocumentSessionWsUpgrade(
      c.req.header("Upgrade") ?? "", c.req.header("sec-websocket-protocol") ?? "",
      c.req.query("scope") ?? "", CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX,
    );
    if (!wsPlan.ok) return docPlanErr(c, wsPlan);
    const { ticket, scope } = JSON.parse(wsPlan.payload_json) as { ticket: string; scope: string };
    const stub = channelDocumentSessionStub(c.env, c.req.param("channelId"), scope);
    if (!stub) return c.json({ error: "Live document co-editing sessions are unavailable" }, 503);
    const headers = new Headers(c.req.raw.headers);
    headers.set("x-xmatrix-channel-doc-ticket", ticket);
    return stub.fetch(new Request("https://page-session/ws-channel-doc", { headers }));
  });

  const serveDocumentMedia = async (c: DocumentRouteContext, kind: "media" | "file") => {
    const channelId = c.req.param("channelId") ?? "";
    if (!channelId) return c.json({ error: "channelId is required", code: "invalid_request" }, 400);
    const authUser = await requireAuth(c.req.raw, c.env);
    const route = await postgresCachedMessageRoute(c.env, channelId, `channel-doc-${kind}:${crypto.randomUUID()}`);
    const input = { spaceId: route.placement.spaceId, channelId, principal: documentReadPrincipal(authUser) };
    return kind === "media" ? channelDocumentMediaResponse(c, input) : channelDocumentFileResponse(c, input);
  };
  app.get("/api/channels/:channelId/document/media/:file", (c) => jsonErrors(c, () => serveDocumentMedia(c, "media")));
  app.get("/api/channels/:channelId/document/files/:file", (c) => jsonErrors(c, () => serveDocumentMedia(c, "file")));

  app.post("/api/channels/:channelId/document/cutover", (c) => jsonErrors(c, async () => {
    const authed = await requireChannelActor(c);
    if (!authed.ok) return authed.response;
    return c.json({ ok: true, ...(await cutoverChannelToDocumentStorage(c.env, { channelId: authed.channelId, principal: authed.actor.principal })) }, 200, NO_STORE);
  }));

  app.get("/api/channels/:channelId/document/legacy-link", (c) => jsonErrors(c, async () => {
    const { channelId, principal } = await readChannelAuth(c);
    const qPlan = mbt.validateLegacyLinkQuery(c.req.query("blockId") ?? "", c.req.query("sequence") ?? "");
    if (!qPlan.ok) return docPlanErr(c, qPlan);
    const resolved = await resolveChannelDocumentLegacyLink(c.env, { channelId, principal, ...JSON.parse(qPlan.payload_json) });
    return resolved ? c.json({ ok: true, block: resolved }, 200, NO_STORE) : c.json({ error: "Legacy document link target not found", code: "target_not_found" }, 404, NO_STORE);
  }));

  app.post("/api/channels/:channelId/document/transactions", (c) => jsonErrors(c, () =>
    handleDocumentTransactionPost(c, parseDocumentTransactionRequest, "Invalid document transaction request", (ctx) => executeUnifiedDocumentTransaction(c.env, ctx))));
  app.post("/api/channels/:channelId/document/transactions/undo", (c) => jsonErrors(c, () =>
    handleDocumentTransactionPost(c, parseDocumentTransactionUndoRequest, "Invalid document transaction undo request", (ctx) => undoUnifiedDocumentTransaction(c.env, ctx))));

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
        scheduleAgentRunAttention(c, actor.run, { channelId, blockId: receipt.focusBlockId, charOffset: receipt.focusCharOffset, charEnd: receipt.focusCharOffset, verb: "editing", source: "explicit_write" });
      }
      return c.json(receipt, 200, NO_STORE);
    }
    const plan = planChannelDocumentPatch(window, patchRequest);
    if (!plan.ok) return c.json({ error: plan.error, code: plan.code, matchCount: plan.matchCount }, statusForAnchorError(plan.code));
    const messageId = crypto.randomUUID();
    const res = await channelMessageResult(() => appendChannelMessage(c.env, channelId, {
      commandId: patchRequest.opId ? `doc-patch:${patchRequest.opId}` : productCommandId(c.req.raw, "doc-patch-append", messageId),
      messageId, channelId, body: patchRequest.text, sender: documentActorSnapshot(actor), principal: actor.principal,
    }));
    if (!res.ok) return res.response;
    const confirmedId = typeof res.payload.messageId === "string" ? res.payload.messageId : messageId;
    if (res.payload.reused !== true) {
      scheduleChannelLiveDelivery(c.env, (t) => scheduleDocumentBackground(c, t), channelId, {
        messageId: confirmedId, channelId, sequence: res.payload.sequence, body: patchRequest.text, sentAt: res.payload.committedAt, from: actor.from,
      });
      const aboutEvent = channelAboutEventForMessage(Number(res.payload.sequence));
      if (aboutEvent) scheduleDocumentBackground(c, scheduleChannelAbout(c.env, { channelId, event: aboutEvent }).catch(() => undefined));
    }
    const nextRevision = typeof res.payload.contentRevision === "number" ? res.payload.contentRevision : undefined;
    const nextWindow = !res.payload.reused && nextRevision === (window.view.contentRevision ?? 0) + 1
      ? projectChannelDocumentWindow(channelId, [...rawMessages, { messageId: confirmedId, sequence: Number(res.payload.sequence), body: patchRequest.text, authorKind: actor.principal.kind, entityVersion: 1 }], hasOlder, { contentRevision: nextRevision })
      : null;
    if (actor.run) {
      scheduleAgentRunAttention(c, actor.run, { channelId, blockId: confirmedId, charOffset: patchRequest.text.length, charEnd: patchRequest.text.length, verb: "writing", source: "explicit_write" });
    }
    const responseBody: ChannelDocumentPatchResponse = {
      ok: true, mode: "append", appliedStart: plan.appliedStart, appliedEnd: plan.appliedEnd, totalChars: plan.totalChars, mutatedChunks: 1,
      ...(nextRevision !== undefined ? { contentRevision: nextRevision } : {}),
      ...(nextWindow ? { windowToken: nextWindow.view.windowToken, blocks: nextWindow.view.blocks } : {}),
    };
    return c.json(responseBody, 200, NO_STORE);
  }));

  app.post("/api/channels/:channelId/document/cursor", (c) => jsonErrors(c, async () => {
    const { authUser, channelId, principal } = await readChannelAuth(c);
    const cursorReq = parseChannelDocumentCursorRequest(await c.req.json().catch(() => undefined));
    if (!cursorReq) return c.json({ error: "Invalid document cursor request", code: "invalid_request" }, 400);
    const loaded = await readMaxDocumentWindow(c.env, channelId, principal, documentEnds(cursorReq));
    if (!loaded.ok) return loaded.response;
    const located = resolveAnchorOrResponse(c, loaded.window, {
      ...(cursorReq.quote !== undefined ? { quote: cursorReq.quote } : {}),
      ...(cursorReq.docOffset !== undefined ? { docOffset: cursorReq.docOffset } : {}),
      ...(cursorReq.docEnd !== undefined ? { docEnd: cursorReq.docEnd } : {}),
      ...(cursorReq.windowToken ? { windowToken: cursorReq.windowToken } : {}),
      ...(cursorReq.range ? { range: cursorReq.range } : {}),
    });
    if (!located.ok) return located.response;
    const cursorPlan = JSON.parse(mbt.buildDocumentCursorPlanJson(shieldJson(located.anchor).json, cursorReq.verb ?? "", cursorReq.object ?? "")) as {
      attention: Omit<Parameters<typeof scheduleAgentRunAttention>[2], "channelId">; response: Record<string, unknown>;
    };
    if (authUser.agentRun) scheduleAgentRunAttention(c, authUser.agentRun, { channelId, ...cursorPlan.attention });
    return c.json(cursorPlan.response, 200, NO_STORE);
  }));

  app.get("/api/channels/:channelId/document/comments/:commentId/attachments/:attachmentId", (c) => jsonErrors(c, async () => {
    const { authUser, channelId, principal } = await readChannelAuth(c);
    const row = await readAuthorizedDocumentComment(c.env, { channelId, commentId: c.req.param("commentId"), authUser, principal });
    return documentCommentAttachmentResponse(c, row, c.req.param("attachmentId"));
  }));

  app.get("/api/channels/:channelId/document/comments", (c) => jsonErrors(c, async () => {
    const { authUser, channelId, principal } = await readChannelAuth(c);
    const includeResolved = c.req.query("includeResolved") === "true";
    const loaded = await readMaxDocumentWindow(c.env, channelId, principal);
    if (!loaded.ok) return loaded.response;
    const legacySh = shieldJson(projectChannelDocumentComments(loaded.window, { includeResolved }));
    const crossSh = shieldJson(await listAuthorizedCrossSourceDocumentComments(c.env, { channelId, authUser, window: loaded.window, includeResolved }));
    const comments = unshieldValue(JSON.parse(mbt.mergeAndSortDocumentCommentsJson(legacySh.json, crossSh.json)), legacySh.shielded || crossSh.shielded);
    return c.json({ ok: true, comments, windowToken: loaded.window.view.windowToken }, 200, NO_STORE);
  }));

  const commentEndpoints = (request: ChannelDocumentCommentCreateRequest): DocumentEnds | undefined => {
    const first = request.range?.anchor.blockId ?? request.startBlockId
      ?? request.sourceSpans?.[0]?.placement?.blockId ?? request.sourceSpans?.[0]?.startBlockId;
    const lastSpan = request.sourceSpans?.at(-1);
    const last = request.range?.focus.blockId ?? request.endBlockId
      ?? lastSpan?.placement?.blockId ?? lastSpan?.endBlockId ?? lastSpan?.startBlockId ?? first;
    return first ? [first, last ?? first] : documentEnds(request);
  };

  app.post("/api/channels/:channelId/document/comments", (c) => jsonErrors(c, async () => {
    const ctx = await loadDocumentWriteContext(c, parseChannelDocumentCommentCreateRequest, "Invalid document comment request", commentEndpoints);
    if (!ctx.ok) return ctx.response;
    const { authUser, channelId, actor, input: createReq } = ctx;
    const createInWindow = async (window: ChannelDocumentWindow) => {
      if (createReq.sourceSpans && createReq.sourceSpans.length > 0) {
        const comment = await createCrossSourceDocumentComment(c.env, { channelId, authUser, actor, authorLabel: documentActorLabel(actor), window, request: { ...createReq, sourceSpans: createReq.sourceSpans } });
        return { ok: true as const, comment, window };
      }
      let located = locateDocumentAnchor(window, {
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
      const explicitStartBlockId = createReq.range?.anchor.blockId ?? createReq.startBlockId;
      const explicitEndBlockId = createReq.range?.focus.blockId ?? createReq.endBlockId ?? explicitStartBlockId;
      let detachedFallback: { startChunk: ChannelDocumentChunk; quote: string } | undefined;
      if (!located.ok && explicitStartBlockId) {
        const startOffset = createReq.range?.anchor.charOffset ?? createReq.startCharOffset;
        const endOffset = createReq.range?.focus.charOffset ?? createReq.endCharOffset;
        const isZeroSpan = explicitStartBlockId === explicitEndBlockId && startOffset === 0 && endOffset === 0;
        const expectedQuote = createReq.quote ?? createReq.range?.quote;
        if (!isZeroSpan && startOffset !== undefined && endOffset !== undefined) {
          const retry = locateDocumentAnchor(window, {
            ...(expectedQuote !== undefined ? { quote: expectedQuote } : {}),
            startBlockId: explicitStartBlockId, startCharOffset: startOffset,
            endBlockId: explicitEndBlockId, endCharOffset: endOffset,
          });
          if (retry.ok) located = retry;
        }
        if (!located.ok && (located.code === "revision_conflict" || located.code === "window_mismatch" || located.code === "target_not_found")) {
          const fallbackChunk = window.chunks.find((item) => item.chunkId === explicitStartBlockId)
            ?? (explicitEndBlockId ? window.chunks.find((item) => item.chunkId === explicitEndBlockId) : undefined);
          if (fallbackChunk) detachedFallback = { startChunk: fallbackChunk, quote: expectedQuote ?? "" };
        }
      }
      if (!located.ok && !detachedFallback) {
        return { ok: false as const, response: c.json({ error: located.error, code: located.code }, statusForAnchorError(located.code)) };
      }
      let startChunk: ChannelDocumentChunk;
      let payload: ChannelDocumentCommentPayload;
      if (detachedFallback) {
        startChunk = detachedFallback.startChunk;
        if (detachedFallback.quote.length > 4000) {
          return { ok: false as const, response: c.json({ error: "Quote too long", code: "document_comment_limit" }, 413) };
        }
        payload = {
          charStart: 0, charEnd: 0, passage: { kind: "detached" }, quote: detachedFallback.quote,
          body: createReq.body, status: "open", authorLabel: documentActorLabel(actor),
          authorKind: actor.principal.kind, createdAt: new Date().toISOString(), replies: [],
        };
      } else {
        const resolved = located as Extract<typeof located, { ok: true }>;
        const foundChunk = window.chunks.find((item) => item.chunkId === resolved.anchor.startChunkId);
        if (!foundChunk) return { ok: false as const, response: c.json({ error: "Anchor passage is no longer available", code: "target_not_found" }, 404) };
        startChunk = foundChunk;
        const anchorSh = shieldJson(resolved.anchor);
        const quoteSh = shieldJson(createReq.quote ?? "");
        const bodySh = shieldJson(createReq.body);
        const payloadPlan = mbt.buildDocumentCommentPayload(
          anchorSh.json, startChunk.body.length, createReq.quote !== undefined, JSON.parse(quoteSh.json),
          JSON.parse(bodySh.json), documentActorLabel(actor), actor.principal.kind, new Date().toISOString(),
        );
        if (!payloadPlan.ok) return { ok: false as const, response: docPlanErr(c, payloadPlan) };
        const built = unshieldValue(JSON.parse(payloadPlan.payload_json), anchorSh.shielded || quoteSh.shielded || bodySh.shielded) as ChannelDocumentCommentPayload;
        payload = built.charStart === built.charEnd && !built.endChunkId
          ? { ...built, passage: { kind: "detached" } }
          : built;
      }
      const comment = await createFlowDocumentComment(c.env, { channelId, actor, window, anchorBlockId: startChunk.chunkId, payload, uploads: createReq.attachments });
      return { ok: true as const, comment, window };
    };
    let created: Awaited<ReturnType<typeof createInWindow>>;
    try {
      created = await createInWindow(ctx.window);
    } catch (error) {
      if (!(error instanceof MessageAuthorityError && error.code === "revision_conflict")) throw error;
      const refreshed = await readMaxDocumentWindow(c.env, channelId, actor.principal, commentEndpoints(createReq));
      if (!refreshed.ok) return refreshed.response;
      created = await createInWindow(refreshed.window);
    }
    if (!created.ok) return created.response;
    await publishDocumentCommentsChanged(c.env, channelId);
    const delivery = await notifyDocumentCommentAgents(c.env, { channelId, authUser, actor, comment: created.comment, window: created.window, body: createReq.body, waitUntil: (t) => scheduleDocumentBackground(c, t) });
    return c.json({ ok: true, comment: created.comment, ...delivery }, 201, NO_STORE);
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
    const preGuard = mbt.planDocumentCommentUpdateGuards(updateReq.action, actor.principal.kind, false, "pre");
    if (!preGuard.ok) return docPlanErr(c, preGuard);
    if (updateReq.action === "delete" && updateReq.source === "message") {
      return channelMessageResponse(() => deleteInlineComment(c.env, {
        channelId, commentId, commandId: productCommandId(c.req.raw, "doc-comment-delete"), actor,
        entries: updateReq.entries, before: ctx.rawMessages, revision: window.view.contentRevision,
      }));
    }
    const updated = await updateDocumentThread(c.env, {
      channelId, commentId, authUser, actor, authorLabel: documentActorLabel(actor), window, update: updateReq,
      waitUntil: (t) => scheduleDocumentBackground(c, t),
    });
    if (updated) return c.json(updateReq.action === "delete" ? { ok: true } : { ok: true, ...updated }, 200, NO_STORE);
    const postGuard = mbt.planDocumentCommentUpdateGuards(updateReq.action, actor.principal.kind, Boolean(updateReq.action === "reply" && updateReq.attachments?.length), "post");
    if (!postGuard.ok) return docPlanErr(c, postGuard);
    const existing = findDocumentCommentById(window, commentId);
    if (!existing) return c.json({ error: "Document comment not found", code: "comment_not_found" }, 404);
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
    const nextPayload = applyDocumentCommentUpdatePayload(existing.payload, updateReq, documentActorLabel(actor), actor, new Date().toISOString());
    return persistDocumentComment(c, {
      channelId, actor, authUser, ...(updateReq.action === "reply" ? { replyBody: updateReq.body } : {}),
      chunkId: existing.chunkId, chunkStart: existing.chunkStart, chunkLength: existing.chunkLength,
      commentId: existing.id, expectedAnnotationVersion: existing.version ?? -1,
      commandPrefix: `doc-comment-${updateReq.action}`, payload: nextPayload, window, status: 200,
    });
  }));

  app.get("/api/channels/:channelId/github-file", (c) => jsonErrors(c, async () => {
    const { authUser, channelId, principal } = await readChannelAuth(c);
    const messageId = (c.req.query("messageId") ?? "").trim();
    if (!messageId) return c.json({ error: "messageId is required", code: "invalid_request" }, 400);
    const blockResult = await channelMessageResult(() => postgresReadChannelBlockText(c.env, { channelId, blockId: messageId, principal }));
    if (!blockResult.ok) return blockResult.response;
    const outcome = await readEmbeddedGitHubFile(c.env, {
      spaceId: String(blockResult.payload.spaceId), actorUserId: authUser.agentRun?.ownerUserId ?? authUser.id,
      documentBody: String(blockResult.payload.body), rawHref: c.req.query("href") ?? "", containerLabel: "message",
    }, { findAppConnection });
    return outcome.ok ? c.json(outcome.file as unknown as Record<string, unknown>, 200, NO_STORE) : c.json({ error: outcome.error, code: outcome.code }, outcome.status);
  }));

  const loadChannelDocumentHistory = async (c: DocumentRouteContext, channelId: string, principal: DocumentReadPrincipal) => {
    const response = await readOrderedWindow(c.env, channelId, principal, { limit: MAX_DOCUMENT_WINDOW_CHUNKS });
    if (!response.ok) return { ok: false as const, response };
    const payload = (await response.json()) as HistoryPayload;
    const messages = Array.isArray(payload.messages) ? payload.messages : [];
    const editedIds = mbt.selectEditedHistoryBlockIds(shieldJson(messages).json);
    const blockRevisions = new Map<string, readonly ChannelBlockRevisionInput[]>();
    if (editedIds.length > 0) {
      await Promise.all(editedIds.map(async (blockId) => {
        try {
          const history = await channelBlockHistory(c.env, { channelId, blockId, principal, limit: 20 });
          if (history.revisions.length > 0 && history.recalledAt === null) blockRevisions.set(blockId, history.revisions);
        } catch { /* Block revisions may be disabled for this Space; fall back to message timeline. */ }
      }));
    }
    return { ok: true as const, history: buildChannelDocumentHistory(messages, blockRevisions) };
  };

  app.get("/api/channels/:channelId/document/history", (c) => jsonErrors(c, async () => {
    const { channelId, principal } = await readChannelAuth(c);
    const loaded = await loadChannelDocumentHistory(c, channelId, principal);
    return loaded.ok ? c.json({ headRevision: loaded.history.headRevision, revisions: loaded.history.revisions }, 200, NO_STORE) : loaded.response;
  }));

  app.get("/api/channels/:channelId/document/revisions/:revision", (c) => jsonErrors(c, async () => {
    const { channelId, principal } = await readChannelAuth(c);
    const revPlan = mbt.parsePositiveRevisionParam(c.req.param("revision"));
    if (!revPlan.ok) return docPlanErr(c, revPlan);
    const revision = (JSON.parse(revPlan.payload_json) as { revision: number }).revision;
    const loaded = await loadChannelDocumentHistory(c, channelId, principal);
    if (!loaded.ok) return loaded.response;
    const snapshot = loaded.history.snapshotBody(revision);
    return snapshot ? c.json({ revision, body: snapshot.body, createdAt: snapshot.createdAt }, 200, NO_STORE) : c.json({ error: "Revision not found", code: "revision_not_found" }, 404);
  }));
}
