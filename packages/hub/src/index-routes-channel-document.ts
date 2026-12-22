import { MessageAuthorityError } from "@xmatrix/db";
import type { Hono } from "hono";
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
  documentCommentAttachmentResponse,
  listAuthorizedCrossSourceDocumentComments,
  readAuthorizedDocumentComment,
} from "./channel-document-comments-store";
import { CHANNEL_DOC_LIVE_SCOPE, channelDocumentSessionStub } from "./channel-document-do-host";
import { buildChannelDocumentHistory, type ChannelBlockRevisionInput } from "./channel-document-history";
import { channelDocumentFileResponse, channelDocumentMediaResponse } from "./channel-document-media";
import { computeChannelDocumentWindowScopeHash } from "./channel-document-session";
import { cutoverChannelToDocumentStorage, resolveChannelDocumentLegacyLink } from "./channel-document-storage-cutover";
import {
  documentEnds,
  MAX_DOCUMENT_WINDOW_CHUNKS,
  projectHistoryPayloadWindow,
  readDocumentCommentEnds,
  readSelectionHistory,
  type DocumentEnds,
  type HistoryPayload,
} from "./channel-document-window";
import { publishDocumentCommentsChanged } from "./channel-live-judgment";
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
import { scheduleChannelAbout } from "./channel-about-schedule";
import { findAppConnection } from "./apps";
import type { AuthUser } from "./auth";
import { retryDeniedAgentReadAcrossSpaces } from "./cross-space-read";
import { deleteInlineComment } from "./delete-inline-comment";
import { notifyDocumentCommentAgents, updateDocumentThread } from "./document-comment-delivery";
import {
  documentActorSnapshot,
  executeUnifiedDocumentPatch,
  executeUnifiedDocumentTransaction,
  statusForAnchorError,
  undoUnifiedDocumentTransaction,
  type DocumentWriteActor,
} from "./document-transactions";
import { readEmbeddedGitHubFile } from "./embedded-github-file";
import { productCommandId } from "./index-shared";
import {
  channelDocumentSessionAccess,
  postgresCachedMessageRoute,
  postgresMessageErrorResponse,
  postgresReadChannelBlockText,
} from "./postgres-message-authority";
import { channelAboutEventForMessage } from "./product-message-post-commit";
import {
  hubRouter,
  optionalPositiveInt,
  ownerUserIdOf,
  plainObject,
  PRIVATE_NO_STORE,
  readPrincipalOf,
  trimmedString,
  waitUntilSafe,
  wsTicketHeaders,
  type HubContext,
  type ReadPrincipal,
} from "./route-helpers";
import { scheduleAgentRunAttention } from "./runtime-transport/agent-attention";
import type { Env } from "./types";

const DEFAULT_DOCUMENT_WINDOW_CHUNKS = 80;

interface DocumentWindowOptions {
  readonly documentEndpoints?: DocumentEnds;
  readonly limit?: number;
  readonly beforePosition?: string;
  readonly beforeMessageId?: string;
  readonly beforeCursor?: number;
}

type DocumentReadPrincipal = ReadPrincipal | DocumentWriteActor["principal"];

function readOrderedWindow(
  env: Env,
  channelId: string,
  principal: DocumentReadPrincipal,
  options: DocumentWindowOptions = {},
) {
  const limit = Math.max(1, Math.min(MAX_DOCUMENT_WINDOW_CHUNKS, Math.trunc(options.limit ?? DEFAULT_DOCUMENT_WINDOW_CHUNKS)));
  const useLegacy = options.beforePosition === undefined && options.beforeCursor !== undefined;
  return channelMessageResponse(() =>
    readSelectionHistory(env, {
      channelId,
      documentEndpoints: options.documentEndpoints,
      principal,
      order: useLegacy ? "sequence" : "position",
      limit,
      ...(options.beforePosition !== undefined ? { beforePosition: options.beforePosition } : {}),
      ...(options.beforePosition !== undefined && options.beforeMessageId !== undefined
        ? { beforeMessageId: options.beforeMessageId } : {}),
      ...(useLegacy ? { beforeSequence: options.beforeCursor } : {}),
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

function readMaxDocumentWindow(env: Env, channelId: string, principal: DocumentReadPrincipal, documentEndpoints?: DocumentEnds) {
  return readDocumentWindow(env, channelId, principal, { limit: MAX_DOCUMENT_WINDOW_CHUNKS, documentEndpoints });
}

function documentActorLabel(actor: DocumentWriteActor): string {
  return trimmedString(actor.from.label) ?? actor.principal.id;
}

function errJson(c: HubContext, error: string, code: string, status: 400 | 404 | 409 | 413 | 503 = 400) {
  return c.json({ error, code }, status);
}

function invalidRequest(c: HubContext, error: string) {
  return errJson(c, error, "invalid_request", 400);
}

function recordDocAttention(
  c: HubContext,
  run: AuthUser["agentRun"],
  channelId: string,
  blockId: string,
  charOffset: number | undefined,
  charEnd: number | undefined,
  verb: "reading" | "writing" | "editing",
  object?: string,
) {
  if (!run) return;
  scheduleAgentRunAttention(c, run, {
    channelId, blockId, charOffset, charEnd, verb,
    source: verb === "reading" ? "explicit_read" : "explicit_write",
    ...(object ? { object } : {}),
  });
}

type AnchorQuery = Parameters<typeof locateDocumentAnchor>[1];

function anchorQueryFrom(input: {
  quote?: string;
  docOffset?: number;
  docStart?: number;
  docEnd?: number;
  windowToken?: AnchorQuery["windowToken"];
  range?: AnchorQuery["range"];
  startBlockId?: string;
  startCharOffset?: number;
  endBlockId?: string;
  endCharOffset?: number;
  contextBefore?: string;
  contextAfter?: string;
}): AnchorQuery {
  const docOffset = input.docOffset ?? input.docStart;
  return {
    ...(input.quote !== undefined ? { quote: input.quote } : {}),
    ...(docOffset !== undefined ? { docOffset } : {}),
    ...(input.docEnd !== undefined ? { docEnd: input.docEnd } : {}),
    ...(input.windowToken ? { windowToken: input.windowToken } : {}),
    ...(input.range ? { range: input.range } : {}),
    ...(input.startBlockId ? { startBlockId: input.startBlockId, startCharOffset: input.startCharOffset } : {}),
    ...(input.endBlockId ? { endBlockId: input.endBlockId, endCharOffset: input.endCharOffset } : {}),
    ...(input.contextBefore !== undefined ? { contextBefore: input.contextBefore } : {}),
    ...(input.contextAfter !== undefined ? { contextAfter: input.contextAfter } : {}),
  };
}

async function parseJsonInput<T>(
  c: HubContext,
  parse: (raw: unknown) => T | undefined,
  invalidMessage: string,
): Promise<{ readonly ok: true; readonly value: T } | { readonly ok: false; readonly response: Response }> {
  const value = parse(await c.req.json().catch(() => undefined));
  return value ? { ok: true, value } : { ok: false, response: invalidRequest(c, invalidMessage) };
}

async function loadDocumentWriteContext<T>(
  c: HubContext,
  authUser: AuthUser,
  channelId: string,
  actor: DocumentWriteActor,
  parseBody: (raw: unknown) => T | undefined,
  invalidMessage: string,
  ends?: (
    request: T,
    actor: DocumentWriteActor,
    channelId: string,
    authUser: AuthUser,
  ) => DocumentEnds | undefined | Promise<DocumentEnds | undefined>,
) {
  const parsed = await parseJsonInput(c, parseBody, invalidMessage);
  if (!parsed.ok) return parsed;
  let endpoints: DocumentEnds | undefined;
  try {
    endpoints = await ends?.(parsed.value, actor, channelId, authUser);
  } catch (error) {
    return { ok: false as const, response: postgresMessageErrorResponse(error) };
  }
  const loaded = await readMaxDocumentWindow(c.env, channelId, actor.principal, endpoints);
  if (!loaded.ok) return loaded;
  return {
    ok: true as const,
    input: parsed.value,
    rawMessages: loaded.rawMessages,
    hasOlder: loaded.hasOlder,
    window: loaded.window,
  };
}

function resolveAnchorOrResponse(
  c: HubContext,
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

async function publishAndNotifyComment(
  c: HubContext,
  input: {
    readonly channelId: string;
    readonly authUser: AuthUser;
    readonly actor: DocumentWriteActor;
    readonly comment: Parameters<typeof notifyDocumentCommentAgents>[1]["comment"];
    readonly window: Parameters<typeof notifyDocumentCommentAgents>[1]["window"];
    readonly body: string;
  },
) {
  await publishDocumentCommentsChanged(c.env, input.channelId);
  const delivery = await notifyDocumentCommentAgents(c.env, {
    ...input,
    waitUntil: (task) => waitUntilSafe(c, task),
  });
  return c.json({ ok: true, comment: input.comment, ...delivery }, 201, PRIVATE_NO_STORE);
}

async function fetchChannelReadWithCrossSpaceRetry(
  c: HubContext,
  authUser: AuthUser,
  channelId: string,
  readWithPrincipal: (reader: ReadPrincipal) => Promise<Response>,
): Promise<Response> {
  const response = await readWithPrincipal(readPrincipalOf(authUser));
  return authUser.agentRun
    ? retryDeniedAgentReadAcrossSpaces(c.env, authUser.agentRun, { channelId }, response, readWithPrincipal)
    : response;
}

async function loadChannelDocumentHistory(c: HubContext, channelId: string, principal: ReadPrincipal) {
  const response = await readOrderedWindow(c.env, channelId, principal, { limit: MAX_DOCUMENT_WINDOW_CHUNKS });
  if (!response.ok) return { ok: false as const, response };
  const payload = (await response.json()) as HistoryPayload;
  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  const editedBlocks = messages
    .filter((msg) => !msg.recalledAt && !msg.deletedAt && (Number(msg.entityVersion ?? 1) > 1 || Boolean(msg.editedAt)))
    .slice(-20);
  const blockRevisions = new Map<string, readonly ChannelBlockRevisionInput[]>();
  await Promise.all(
    editedBlocks.map(async (msg) => {
      try {
        const history = await channelBlockHistory(c.env, { channelId, blockId: msg.messageId, principal, limit: 20 });
        if (history.revisions.length > 0 && history.recalledAt === null) {
          blockRevisions.set(msg.messageId, history.revisions);
        }
      } catch {
        // Block revisions may be disabled for this Space; fall back to message timeline.
      }
    }),
  );
  return { ok: true as const, history: buildChannelDocumentHistory(messages, blockRevisions) };
}

export function registerChannelDocumentRoutes(app: Hono<{ Bindings: Env }>): void {
  const r = hubRouter(app, { headers: PRIVATE_NO_STORE });
  const channelIdOf = (c: HubContext) => c.req.param("channelId")!;

  const serveCrossSpaceRead = (
    path: string,
    read: (c: HubContext, channelId: string, reader: ReadPrincipal) => Promise<Record<string, unknown>>,
  ) =>
    r.get(path, { auth: "any" }, async ({ c, user }) => {
      const channelId = channelIdOf(c);
      const response = await fetchChannelReadWithCrossSpaceRetry(c, user, channelId, (reader) =>
        channelMessageResponse(() => read(c, channelId, reader)),
      );
      return response.ok ? await response.json() : response;
    });

  serveCrossSpaceRead("/api/channels/:channelId/outline", (c, channelId, reader) =>
    channelMessageOutline(c.env, { channelId, principal: reader }).then((res) => ({ ...res })),
  );

  serveCrossSpaceRead("/api/channels/:channelId/evaluation-traces", async (c, channelId, reader) => {
    const limitParam = c.req.query("limit");
    const parsedLimit = limitParam ? Number.parseInt(limitParam, 10) : undefined;
    const limit = parsedLimit !== undefined && Number.isFinite(parsedLimit) ? parsedLimit : undefined;
    return {
      traces: await channelEvaluationTraces(c.env, { channelId, principal: reader, ...(limit !== undefined ? { limit } : {}) }),
    };
  });

  r.get("/api/channels/:channelId/document", { auth: "any" }, async ({ c, user }) => {
    const channelId = c.req.param("channelId");
    const limitParam = c.req.query("limit");
    const beforePosition = trimmedString(c.req.query("beforePosition"));
    const beforeMessageId = trimmedString(c.req.query("beforeMessageId"));
    const beforeCursorParam = c.req.query("beforeCursor");
    if (beforeMessageId && !beforePosition) return invalidRequest(c, "beforeMessageId requires beforePosition");
    const limit = limitParam ? Number.parseInt(limitParam, 10) : undefined;
    const beforeCursor = beforeCursorParam ? Number.parseInt(beforeCursorParam, 10) : undefined;
    const anchor = c.req.query("anchorBlockId")?.trim();
    const focus = c.req.query("focusBlockId")?.trim();
    if ((anchor !== undefined || focus !== undefined) && (!anchor || !focus || beforePosition || beforeCursorParam)) {
      return invalidRequest(c, "Supply both document endpoints without a paging cursor.");
    }
    const opts: DocumentWindowOptions = {
      ...(anchor && focus ? { documentEndpoints: [anchor, focus] as const } : {}),
      ...(limit !== undefined && Number.isFinite(limit) ? { limit } : {}),
      ...(beforePosition ? { beforePosition } : {}),
      ...(beforePosition && beforeMessageId ? { beforeMessageId } : {}),
      ...(!beforePosition && beforeCursor !== undefined && Number.isFinite(beforeCursor) && beforeCursor > 0
        ? { beforeCursor } : {}),
    };
    const response = await fetchChannelReadWithCrossSpaceRetry(c, user, channelId, (reader) =>
      readOrderedWindow(c.env, channelId, reader, opts),
    );
    if (!response.ok) return response;
    const window = projectHistoryPayloadWindow(channelId, (await response.json()) as HistoryPayload);
    if (user.agentRun && window.chunks.length > 0) {
      const tail = window.chunks[window.chunks.length - 1]!;
      recordDocAttention(c, user.agentRun, channelId, tail.chunkId, tail.body.length, tail.body.length, "reading");
    }
    return { ok: true, document: window.view };
  });

  r.post("/api/channels/:channelId/document/session", {
    auth: {
      kind: "human",
      forbidden: {
        error: "Agents edit channel documents through /document/transactions or /document/patch",
        code: "agent_yjs_forbidden",
      },
    },
  }, async ({ c, user }) => {
    const channelId = c.req.param("channelId");
    const rawBody = await c.req.json().catch(() => ({}));
    const rawObj = plainObject(rawBody);
    if (rawObj && rawObj.document !== undefined && rawObj.document !== CHANNEL_DOC_YJS_FRAGMENT) {
      return errJson(c, "This document editor is out of date; reload to keep editing", "channel_document_client_outdated", 409);
    }
    const req = parseChannelDocumentYjsTicketRequest(rawBody);
    if (!req) return invalidRequest(c, "Invalid document session request");
    const reader = readPrincipalOf(user);
    const loaded = await readDocumentWindow(c.env, channelId, reader, {
      ...(req.anchorBlockId && req.focusBlockId ? { documentEndpoints: [req.anchorBlockId, req.focusBlockId] as const } : {}),
      ...(req.limit !== undefined ? { limit: req.limit } : {}),
      ...(req.beforePosition ? { beforePosition: req.beforePosition } : {}),
      ...(req.beforePosition && req.beforeMessageId ? { beforeMessageId: req.beforeMessageId } : {}),
    });
    if (!loaded.ok) return loaded.response;

    const actor = await messageMutationActor(c.env, user, channelId);
    const canWrite = !(actor instanceof Response)
      && (await channelDocumentSessionAccess(c.env, channelId, user.id)).canWrite === true;
    const isLiveTailWindow = !req.anchorBlockId && req.beforePosition === undefined;
    const canAppend = canWrite && isLiveTailWindow;
    if (canWrite && !loaded.documentStorage) {
      const migrated = await cutoverChannelToDocumentStorage(c.env, { channelId, principal: reader });
      if (migrated.cutoverRevision !== loaded.window.view.contentRevision) {
        return c.json({ code: "revision_conflict", error: "The document changed while opening. Reconnect." }, 409, PRIVATE_NO_STORE);
      }
    }
    const { window } = loaded;
    const windowScopeHash = await computeChannelDocumentWindowScopeHash(window.chunks.map((ch) => ch.chunkId));
    const routingScope = isLiveTailWindow ? CHANNEL_DOC_LIVE_SCOPE : windowScopeHash;
    const stub = channelDocumentSessionStub(c.env, channelId, routingScope);
    if (!stub) return errJson(c, "Live document co-editing sessions are unavailable", "channel_document_session_unavailable", 503);

    const ticket = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", "");
    const sections = window.chunks.map(({ chunkId, body, editable, entityVersion }) => ({
      blockId: chunkId,
      body,
      editable,
      ...(entityVersion !== undefined ? { entityVersion } : {}),
    }));
    const head = {
      contentRevision: window.view.contentRevision ?? 0,
      hasOlder: window.view.hasOlder,
      windowToken: window.view.windowToken!,
      blocks: window.view.blocks ?? [],
      sections,
    };
    const registered = await stub.fetch(
      new Request("https://page-session/internal/channel-doc/ticket", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ticket, channelId, windowScopeHash, canEdit: canWrite, canAppend, head,
          principal: { id: user.id, label: user.name || user.email, ...(canWrite ? { actorSnapshot: actor.from } : {}) },
        }),
      }),
    );
    if (!registered.ok) return errJson(c, "Document co-editing session is unavailable", "channel_document_session_unavailable", 503);

    const response: ChannelDocumentYjsTicketResponse = {
      protocol: `${CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX}${ticket}`,
      socketPath: channelDocumentSessionSocketPath(channelId, routingScope),
      windowScopeHash, canEdit: canWrite, canAppend,
      contentRevision: head.contentRevision, hasOlder: head.hasOlder, windowToken: head.windowToken,
      blocks: head.blocks, fragment: CHANNEL_DOC_YJS_FRAGMENT, heartbeat: CHANNEL_DOC_YJS_HEARTBEAT_PING,
    };
    return response;
  });

  app.get("/ws/channels/:channelId/document/session", async (c) => {
    const headers = wsTicketHeaders(c, CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX, "Expected a channel document Yjs WebSocket", "x-xmatrix-channel-doc-ticket");
    if (headers instanceof Response) return headers;
    const scope = trimmedString(c.req.query("scope"), 128);
    if (!scope) return invalidRequest(c, "Window scope is required");
    const stub = channelDocumentSessionStub(c.env, c.req.param("channelId"), scope);
    if (!stub) return c.json({ error: "Live document co-editing sessions are unavailable" }, 503);
    return stub.fetch(new Request("https://page-session/ws-channel-doc", { headers }));
  });

  for (const kind of ["media", "file"] as const) {
    r.get(`/api/channels/:channelId/document/${kind === "media" ? "media" : "files"}/:file`, { auth: "any" }, async ({ c, user }) => {
      const channelId = c.req.param("channelId");
      if (!channelId) return invalidRequest(c, "channelId is required");
      const route = await postgresCachedMessageRoute(c.env, channelId, `channel-doc-${kind}:${crypto.randomUUID()}`);
      const input = { spaceId: route.placement.spaceId, channelId, principal: readPrincipalOf(user) };
      return kind === "media" ? channelDocumentMediaResponse(c, input) : channelDocumentFileResponse(c, input);
    });
  }

  r.post("/api/channels/:channelId/document/cutover", { auth: "channel-actor" }, async ({ c, channelId, actor }) => ({
    ok: true,
    ...(await cutoverChannelToDocumentStorage(c.env, { channelId, principal: actor.principal })),
  }));

  r.get("/api/channels/:channelId/document/legacy-link", { auth: "any" }, async ({ c, user }) => {
    const blockId = trimmedString(c.req.query("blockId"));
    const legacySequence = optionalPositiveInt(c.req.query("sequence"));
    if (!blockId && legacySequence === undefined) {
      return invalidRequest(c, "Provide blockId or a positive integer sequence");
    }
    const resolved = await resolveChannelDocumentLegacyLink(c.env, {
      channelId: c.req.param("channelId"),
      principal: readPrincipalOf(user),
      ...(blockId ? { blockId } : { legacySequence }),
    });
    if (!resolved) return c.json({ error: "Legacy document link target not found", code: "target_not_found" }, 404, PRIVATE_NO_STORE);
    return { ok: true, block: resolved };
  });

  const registerTransactionPost = <T>(
    path: string,
    parse: (raw: unknown) => T | undefined,
    invalidMessage: string,
    run: (env: Env, ctx: { hostChannelId: string; authUser: AuthUser; actor: DocumentWriteActor; request: T }) => Promise<unknown>,
  ) =>
    r.post(path, { auth: "channel-actor" }, async ({ c, user, channelId, actor }) => {
      const parsed = await parseJsonInput(c, parse, invalidMessage);
      if (!parsed.ok) return parsed.response;
      return run(c.env, { hostChannelId: channelId, authUser: user, actor, request: parsed.value });
    });

  registerTransactionPost(
    "/api/channels/:channelId/document/transactions",
    parseDocumentTransactionRequest,
    "Invalid document transaction request",
    executeUnifiedDocumentTransaction,
  );
  registerTransactionPost(
    "/api/channels/:channelId/document/transactions/undo",
    parseDocumentTransactionUndoRequest,
    "Invalid document transaction undo request",
    undoUnifiedDocumentTransaction,
  );

  r.post("/api/channels/:channelId/document/patch", { auth: "channel-actor" }, async ({ c, user, channelId, actor }) => {
    const ctx = await loadDocumentWriteContext(
      c, user, channelId, actor, parseChannelDocumentPatchRequest, "Invalid document patch request",
      (request) => (request.mode === "append" ? undefined : documentEnds(request)),
    );
    if (!ctx.ok) return ctx.response;
    const { input: patchRequest, rawMessages, hasOlder, window } = ctx;
    if (patchRequest.mode !== "append") {
      const receipt = await executeUnifiedDocumentPatch(c.env, {
        hostChannelId: channelId, actor, authUser: user,
        opId: patchRequest.opId ?? productCommandId(c.req.raw, "doc-patch"),
        patch: { request: patchRequest, snapshot: { rawMessages, hasOlder, window } },
      });
      if (receipt.focusBlockId) {
        recordDocAttention(c, actor.run, channelId, receipt.focusBlockId, receipt.focusCharOffset, receipt.focusCharOffset, "editing");
      }
      return receipt;
    }

    const plan = planChannelDocumentPatch(window, patchRequest);
    if (!plan.ok) {
      return c.json({ error: plan.error, code: plan.code, matchCount: plan.matchCount }, statusForAnchorError(plan.code));
    }

    const messageId = crypto.randomUUID();
    const res = await channelMessageResult(() =>
      appendChannelMessage(c.env, channelId, {
        commandId: patchRequest.opId
          ? `doc-patch:${patchRequest.opId}`
          : productCommandId(c.req.raw, "doc-patch-append", messageId),
        messageId, channelId, body: patchRequest.text, sender: documentActorSnapshot(actor), principal: actor.principal,
      }),
    );
    if (!res.ok) return res.response;
    const confirmedId = typeof res.payload.messageId === "string" ? res.payload.messageId : messageId;
    if (res.payload.reused !== true) {
      scheduleChannelLiveDelivery(c.env, (task) => waitUntilSafe(c, task), channelId, {
        messageId: confirmedId, channelId, sequence: res.payload.sequence,
        body: patchRequest.text, sentAt: res.payload.committedAt, from: actor.from,
      });
      const aboutEvent = channelAboutEventForMessage(Number(res.payload.sequence));
      if (aboutEvent) waitUntilSafe(c, scheduleChannelAbout(c.env, { channelId, event: aboutEvent }));
    }
    const nextRevision = typeof res.payload.contentRevision === "number" ? res.payload.contentRevision : undefined;
    const nextWindow = !res.payload.reused && nextRevision === (window.view.contentRevision ?? 0) + 1
      ? projectChannelDocumentWindow(channelId, [...rawMessages, {
          messageId: confirmedId, sequence: Number(res.payload.sequence), body: patchRequest.text,
          authorKind: actor.principal.kind, entityVersion: 1,
        }], hasOlder, { contentRevision: nextRevision })
      : null;
    recordDocAttention(c, actor.run, channelId, confirmedId, patchRequest.text.length, patchRequest.text.length, "writing");
    const responseBody: ChannelDocumentPatchResponse = {
      ok: true, mode: "append", appliedStart: plan.appliedStart, appliedEnd: plan.appliedEnd,
      totalChars: plan.totalChars, mutatedChunks: 1,
      ...(nextRevision !== undefined ? { contentRevision: nextRevision } : {}),
      ...(nextWindow ? { windowToken: nextWindow.view.windowToken, blocks: nextWindow.view.blocks } : {}),
    };
    return responseBody;
  });

  r.post("/api/channels/:channelId/document/cursor", { auth: "any" }, async ({ c, user }) => {
    const channelId = c.req.param("channelId");
    const parsed = await parseJsonInput(c, parseChannelDocumentCursorRequest, "Invalid document cursor request");
    if (!parsed.ok) return parsed.response;
    const cursorReq = parsed.value;
    const loaded = await readMaxDocumentWindow(c.env, channelId, readPrincipalOf(user), documentEnds(cursorReq));
    if (!loaded.ok) return loaded.response;
    const located = resolveAnchorOrResponse(c, loaded.window, anchorQueryFrom(cursorReq));
    if (!located.ok) return located.response;

    recordDocAttention(
      c, user.agentRun, channelId, located.anchor.startChunkId, located.anchor.startCharOffset,
      located.anchor.singleChunk ? located.anchor.endCharOffset : located.anchor.charEnd,
      cursorReq.verb ?? "reading", cursorReq.object,
    );
    return {
      ok: true,
      docOffset: located.anchor.docStart,
      docEnd: located.anchor.docEnd,
      startBlockId: located.anchor.startChunkId,
      startCharOffset: located.anchor.startCharOffset,
      endBlockId: located.anchor.endChunkId,
      endCharOffset: located.anchor.endCharOffset,
    };
  });

  r.get("/api/channels/:channelId/document/comments/:commentId/attachments/:attachmentId", { auth: "any" }, async ({ c, user }) => {
    const row = await readAuthorizedDocumentComment(c.env, {
      channelId: c.req.param("channelId"), commentId: c.req.param("commentId"),
      authUser: user, principal: readPrincipalOf(user),
    });
    return documentCommentAttachmentResponse(c, row, c.req.param("attachmentId"));
  });

  r.get("/api/channels/:channelId/document/comments", { auth: "any" }, async ({ c, user }) => {
    const channelId = c.req.param("channelId");
    const includeResolved = c.req.query("includeResolved") === "true";
    const loaded = await readMaxDocumentWindow(c.env, channelId, readPrincipalOf(user));
    if (!loaded.ok) return loaded.response;
    const byId = new Map(projectChannelDocumentComments(loaded.window, { includeResolved }).map((item) => [item.id, item]));
    for (const item of await listAuthorizedCrossSourceDocumentComments(c.env, {
      channelId, authUser: user, window: loaded.window, includeResolved,
    })) {
      byId.set(item.id, item);
    }
    const comments = [...byId.values()].sort(
      (a, b) => a.docStart - b.docStart || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
    );
    return { ok: true, comments, windowToken: loaded.window.view.windowToken };
  });

  r.post("/api/channels/:channelId/document/comments", { auth: "channel-actor" }, async ({ c, user, channelId, actor }) => {
    const ctx = await loadDocumentWriteContext(
      c, user, channelId, actor, parseChannelDocumentCommentCreateRequest, "Invalid document comment request",
      (request) => documentEnds(request),
    );
    if (!ctx.ok) return ctx.response;
    const { input: createReq, window } = ctx;
    if (createReq.sourceSpans?.length) {
      const comment = await createCrossSourceDocumentComment(c.env, {
        channelId, authUser: user, actor, authorLabel: documentActorLabel(actor), window,
        request: { ...createReq, sourceSpans: createReq.sourceSpans },
      });
      return publishAndNotifyComment(c, { channelId, authUser: user, actor, comment, window, body: createReq.body });
    }
    const located = resolveAnchorOrResponse(c, window, anchorQueryFrom(createReq));
    if (!located.ok) return located.response;

    const startChunk = window.chunks.find((item) => item.chunkId === located.anchor.startChunkId);
    if (!startChunk) return errJson(c, "Anchor passage is no longer available", "target_not_found", 404);
    const quote = createReq.quote ?? located.anchor.text;
    if (quote.length > 4000) return errJson(c, "Quote too long", "document_comment_limit", 413);
    const payload: ChannelDocumentCommentPayload = {
      charStart: located.anchor.startCharOffset,
      charEnd: located.anchor.singleChunk ? located.anchor.endCharOffset : startChunk.body.length,
      ...(!located.anchor.singleChunk
        ? { endChunkId: located.anchor.endChunkId, endCharOffset: located.anchor.endCharOffset } : {}),
      quote, body: createReq.body, status: "open", authorLabel: documentActorLabel(actor),
      authorKind: actor.principal.kind, createdAt: new Date().toISOString(), replies: [],
    };
    const comment = await createFlowDocumentComment(c.env, {
      channelId, actor, window, anchorBlockId: startChunk.chunkId, payload, uploads: createReq.attachments,
    });
    return publishAndNotifyComment(c, { channelId, authUser: user, actor, comment, window, body: createReq.body });
  });

  r.post("/api/channels/:channelId/document/comments/:commentId", { auth: "channel-actor" }, async ({ c, user, channelId, actor }) => {
    const commentId = c.req.param("commentId");
    const ctx = await loadDocumentWriteContext(
      c, user, channelId, actor, parseChannelDocumentCommentUpdateRequest, "Invalid document comment update",
      async (request, writeActor, chId, authUser) => {
        if (request.action === "delete" && request.source === "message") return [commentId, commentId] as const;
        const row = await readAuthorizedDocumentComment(c.env, { channelId: chId, commentId, authUser, principal: writeActor.principal });
        if (row?.anchorBlockId) return [row.anchorBlockId, row.endBlockId ?? row.anchorBlockId] as const;
        return readDocumentCommentEnds(c.env, chId, writeActor.principal, commentId).catch((error) => {
          if (error instanceof MessageAuthorityError && error.code === "comment_not_found") return undefined;
          throw error;
        });
      },
    );
    if (!ctx.ok) return ctx.response;
    const { input: updateReq, window } = ctx;
    if (updateReq.action === "delete") {
      if (actor.principal.kind !== "user") return c.json({ error: "A person must delete the comment" }, 403);
      if (updateReq.source === "message") {
        return channelMessageResponse(() => deleteInlineComment(c.env, {
          channelId, commentId, commandId: productCommandId(c.req.raw, "doc-comment-delete"), actor,
          entries: updateReq.entries, before: ctx.rawMessages, revision: window.view.contentRevision,
        }));
      }
    }
    const updated = await updateDocumentThread(c.env, {
      channelId, commentId, authUser: user, actor, authorLabel: documentActorLabel(actor), window, update: updateReq,
      waitUntil: (task) => waitUntilSafe(c, task),
    });
    if (updated) return updateReq.action === "delete" ? { ok: true } : { ok: true, ...updated };
    if (updateReq.action === "crystallize" || (updateReq.action === "reply" && updateReq.attachments?.length)) {
      return errJson(c, "This operation requires a native document comment", "comment_not_found", 404);
    }
    const existing = findDocumentCommentById(window, commentId);
    if (!existing) return errJson(c, "Document comment not found", "comment_not_found", 404);

    if (updateReq.action === "delete") {
      const removed = await channelMessageResponse(() => channelMessageCommand(c.env, channelId, "document-comment-annotation", {
        commandId: productCommandId(c.req.raw, "doc-comment-delete"), channelId, messageId: existing.chunkId,
        annotationId: commentId, expectedAnnotationVersion: updateReq.version, action: "remove",
        expectedEntityVersion: window.chunks.find((chunk) => chunk.chunkId === existing.chunkId)?.entityVersion,
        principal: actor.principal,
      }));
      if (removed.ok) await publishDocumentCommentsChanged(c.env, channelId);
      return removed;
    }

    const nextPayload = applyDocumentCommentUpdatePayload(
      existing.payload, updateReq, documentActorLabel(actor), actor, new Date().toISOString(),
    );
    const parsedPayload = parseChannelDocumentCommentPayload(nextPayload);
    if (!parsedPayload || parsedPayload.replies.length !== nextPayload.replies.length) {
      return errJson(c, "The comment or thread exceeds the document limits.", "document_comment_limit", 413);
    }
    const res = await channelMessageResult(() => channelMessageCommand(c.env, channelId, "document-comment-annotation", {
      commandId: productCommandId(c.req.raw, `doc-comment-${updateReq.action}`),
      channelId, messageId: existing.chunkId, annotationId: existing.id,
      expectedAnnotationVersion: existing.version ?? -1,
      expectedEntityVersion: window.chunks.find((chunk) => chunk.chunkId === existing.chunkId)?.entityVersion,
      payload: nextPayload, authorLabel: documentActorLabel(actor), principal: actor.principal,
    }));
    if (!res.ok) return res.response;
    const comment = buildDocumentCommentView(
      existing.id, existing.chunkStart, existing.chunkLength, nextPayload, window, existing.chunkId,
    );
    if (res.payload.reused === true) return { ok: true, comment };
    await publishDocumentCommentsChanged(c.env, channelId);
    const delivery = updateReq.action !== "reply" ? {} : await notifyDocumentCommentAgents(c.env, {
      channelId, actor, authUser: user, window,
      comment: { ...comment, version: (existing.version ?? -1) + 1 },
      body: updateReq.body, isReply: true, waitUntil: (task) => waitUntilSafe(c, task),
    });
    return { ok: true, comment, ...delivery };
  });

  r.get("/api/channels/:channelId/github-file", { auth: "any" }, async ({ c, user }) => {
    const messageId = trimmedString(c.req.query("messageId"));
    if (!messageId) return invalidRequest(c, "messageId is required");
    const blockResult = await channelMessageResult(() =>
      postgresReadChannelBlockText(c.env, {
        channelId: c.req.param("channelId"), blockId: messageId, principal: readPrincipalOf(user),
      }),
    );
    if (!blockResult.ok) return blockResult.response;
    const outcome = await readEmbeddedGitHubFile(c.env, {
      spaceId: String(blockResult.payload.spaceId),
      actorUserId: ownerUserIdOf(user),
      documentBody: String(blockResult.payload.body),
      rawHref: c.req.query("href") ?? "",
      containerLabel: "message",
    }, { findAppConnection });
    return outcome.ok
      ? (outcome.file as unknown as Record<string, unknown>)
      : errJson(c, outcome.error, outcome.code, outcome.status as 400 | 404 | 409 | 413 | 503);
  });

  r.get("/api/channels/:channelId/document/history", { auth: "any" }, async ({ c, user }) => {
    const loaded = await loadChannelDocumentHistory(c, c.req.param("channelId"), readPrincipalOf(user));
    if (!loaded.ok) return loaded.response;
    return { headRevision: loaded.history.headRevision, revisions: loaded.history.revisions };
  });

  r.get("/api/channels/:channelId/document/revisions/:revision", { auth: "any" }, async ({ c, user }) => {
    const revision = optionalPositiveInt(c.req.param("revision"));
    if (revision === undefined) return invalidRequest(c, "revision must be a positive integer");
    const loaded = await loadChannelDocumentHistory(c, c.req.param("channelId"), readPrincipalOf(user));
    if (!loaded.ok) return loaded.response;
    const snapshot = loaded.history.snapshotBody(revision);
    if (!snapshot) return errJson(c, "Revision not found", "revision_not_found", 404);
    return { revision, body: snapshot.body, createdAt: snapshot.createdAt };
  });
}
