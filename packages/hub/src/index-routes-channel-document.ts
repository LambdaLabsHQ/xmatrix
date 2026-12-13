import type { Context, Hono } from "hono";
import {
  parseChannelDocumentCommentCreateRequest,
  parseChannelDocumentCommentUpdateRequest,
  parseChannelDocumentCursorRequest,
  parseChannelDocumentPatchRequest,
  type ChannelDocumentCommentPayload,
  type ChannelDocumentPatchResponse,
} from "@xmatrix/protocol";
import { messageMutationActor } from "./agent-run-channel-delegation";
import {
  buildDocumentCommentView,
  findDocumentCommentById,
  locateDocumentAnchor,
  planChannelDocumentPatch,
  projectChannelDocumentComments,
  projectChannelDocumentWindow,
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
    Array.isArray(payload.messages) ? payload.messages : [],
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

function anchorFailureStatus(code: "target_not_found" | "ambiguous_match"): 404 | 409 {
  return code === "ambiguous_match" ? 409 : 404;
}

function documentActorLabel(actor: Exclude<Awaited<ReturnType<typeof messageMutationActor>>, Response>): string {
  return typeof actor.from.name === "string" && actor.from.name.trim()
    ? actor.from.name.trim()
    : actor.principal.id;
}

type DocumentRouteContext = Context<{ Bindings: Env }>;
type DocumentWriteActor = Exclude<Awaited<ReturnType<typeof messageMutationActor>>, Response>;

async function loadDocumentWriteContext<T>(
  c: DocumentRouteContext,
  parseBody: (raw: unknown) => T | undefined,
  invalidMessage: string,
): Promise<
  | {
      readonly ok: true;
      readonly channelId: string;
      readonly actor: DocumentWriteActor;
      readonly input: T;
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
  return { ok: true, channelId, actor, input, window: loaded.window };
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
      response: c.json({ error: located.error, code: located.code }, anchorFailureStatus(located.code)),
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
  );
  return c.json({ ok: true, comment }, input.status, NO_STORE);
}

function documentActorSnapshot(actor: Exclude<Awaited<ReturnType<typeof messageMutationActor>>, Response>) {
  return {
    kind: actor.principal.kind,
    id: actor.principal.id,
    name: actor.from.name,
    ...(actor.run?.instanceId ? { instanceId: actor.run.instanceId } : {}),
  };
}

/**
 * Registers blockless continuous-document endpoints (`/document`, `/document/patch`,
 * `/document/cursor`) that hide internal storage chunks (`channel_messages`) behind
 * character-level coordinates and unique text anchors with zero DB/DO migration.
 */
async function serveChannelReadWithCrossSpaceRetry(
  c: Context<{ Bindings: Env }>,
  channelId: string,
  readWithPrincipal: (reader: DocumentReadPrincipal) => Promise<Response>,
): Promise<Response> {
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
  if (!response.ok) return response;
  return c.json(await response.json(), 200, NO_STORE);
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
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const principal = documentReadPrincipal(authUser);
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

    let response = await readOrderedWindow(c.env, channelId, principal, opts);
    if (authUser.agentRun) {
      const denied = response;
      response = await retryDeniedAgentReadAcrossSpaces(
        c.env,
        authUser.agentRun,
        { channelId },
        denied,
        (owner) => readOrderedWindow(c.env, channelId, owner, opts),
      );
    }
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

  app.post("/api/channels/:channelId/document/patch", (c) => jsonErrors(c, async () => {
    const ctx = await loadDocumentWriteContext(c, parseChannelDocumentPatchRequest, "Invalid document patch request");
    if (!ctx.ok) return ctx.response;
    const { channelId, actor, input: patchRequest, window } = ctx;
    const plan = planChannelDocumentPatch(window, patchRequest);
    if (!plan.ok) {
      return c.json({ error: plan.error, code: plan.code, matchCount: plan.matchCount }, anchorFailureStatus(plan.code));
    }

    const snapshot = documentActorSnapshot(actor);
    let appendedBlockId: string | undefined;
    let appendedLength = 0;
    const appendOp = plan.operations.length === 1 && plan.operations[0]!.kind === "append"
      ? plan.operations[0]!
      : undefined;
    if (appendOp) {
      const messageId = crypto.randomUUID();
      const appendCommand = {
        commandId: productCommandId(c.req.raw, "doc-patch-append", messageId),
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
      const batchCommandId = productCommandId(
        c.req.raw,
        `doc-patch-${plan.mode}`,
        batchOps.map((op) => `${op.kind}:${op.chunkId}`).join(",").slice(0, 120),
      );
      const res = await channelMessageResult(() =>
        applyChannelDocumentPatchBatch(c.env, channelId, {
          commandId: batchCommandId,
          channelId,
          operations: batchOps,
          actorSnapshot: snapshot,
          principal: actor.principal,
        }),
      );
      if (!res.ok) return res.response;
      if (actor.principal.kind === "user") {
        const deletedChunkIds = batchOps.filter((op) => op.kind === "recall").map((op) => op.chunkId);
        if (deletedChunkIds.length > 0) {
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

    const responseBody: ChannelDocumentPatchResponse = {
      ok: true,
      mode: plan.mode,
      appliedStart: plan.appliedStart,
      appliedEnd: plan.appliedEnd,
      totalChars: plan.totalChars,
      mutatedChunks: plan.operations.length,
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
    });
    if (!located.ok) return located.response;

    if (authUser.agentRun) {
      scheduleAgentRunAttention(c, authUser.agentRun, {
        channelId,
        blockId: located.anchor.chunkId,
        charOffset: located.anchor.charOffset,
        charEnd: located.anchor.charEnd,
        verb: cursorReq.verb ?? "reading",
        source: cursorReq.verb === "reading" || !cursorReq.verb ? "explicit_read" : "explicit_write",
        ...(cursorReq.object ? { object: cursorReq.object } : {}),
      });
    }
    return c.json({ ok: true, docOffset: located.anchor.docOffset }, 200, NO_STORE);
  }));

  app.get("/api/channels/:channelId/document/comments", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const includeResolved = c.req.query("includeResolved") === "true";
    const loaded = await readMaxDocumentWindow(c.env, channelId, documentReadPrincipal(authUser));
    if (!loaded.ok) return loaded.response;
    const comments = projectChannelDocumentComments(loaded.window, { includeResolved });
    return c.json({ ok: true, comments }, 200, NO_STORE);
  }));

  app.post("/api/channels/:channelId/document/comments", (c) => jsonErrors(c, async () => {
    const ctx = await loadDocumentWriteContext(c, parseChannelDocumentCommentCreateRequest, "Invalid document comment request");
    if (!ctx.ok) return ctx.response;
    const { channelId, actor, input: createReq, window } = ctx;
    const located = resolveAnchorOrResponse(c, window, {
      ...(createReq.quote !== undefined ? { quote: createReq.quote } : {}),
      ...(createReq.docStart !== undefined ? { docOffset: createReq.docStart } : {}),
      ...(createReq.docEnd !== undefined ? { docEnd: createReq.docEnd } : {}),
      ...(createReq.contextBefore !== undefined ? { contextBefore: createReq.contextBefore } : {}),
      ...(createReq.contextAfter !== undefined ? { contextAfter: createReq.contextAfter } : {}),
    });
    if (!located.ok) return located.response;

    const chunk = window.chunks.find((item) => item.chunkId === located.anchor.chunkId);
    if (!chunk) {
      return c.json({ error: "Anchor passage is no longer available", code: "target_not_found" }, 404);
    }

    const commentId = crypto.randomUUID();
    const authorLabel = documentActorLabel(actor);
    const quote = createReq.quote
      ?? chunk.body.slice(located.anchor.charOffset, located.anchor.charEnd).trim();
    const payload: ChannelDocumentCommentPayload = {
      charStart: located.anchor.charOffset,
      charEnd: located.anchor.charEnd,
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
      chunkId: chunk.chunkId,
      chunkStart: chunk.start,
      chunkLength: chunk.body.length,
      commentId,
      commandPrefix: "doc-comment-create",
      payload,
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
      status: 200,
    });
  }));

  // A GitHub file a Flow message embeds (`xmatrix:github-file/…`), read through
  // as the caller through this Space's GitHub connection, matching Memory Pages.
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
    // Hydrate per-block edit revisions for up to 20 most recently edited blocks when enabled.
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
