import type { Hono } from "hono";
import {
  parseChannelDocumentCursorRequest,
  parseChannelDocumentPatchRequest,
  type ChannelDocumentPatchResponse,
} from "@xmatrix/protocol";
import { messageMutationActor } from "./agent-run-channel-delegation";
import {
  locateDocumentAnchor,
  planChannelDocumentPatch,
  projectChannelDocumentWindow,
  type StorageChunkInput,
} from "./channel-document-adapter";
import {
  appendChannelMessage,
  channelMessageCommand,
  channelMessageHistory,
  channelMessageResponse,
  channelMessageResult,
  committedEditPostCommit,
  scheduleChannelLiveDelivery,
} from "./channel-messages";
import { retryDeniedAgentReadAcrossSpaces } from "./cross-space-read";
import { jsonErrors, productCommandId, requireAuth } from "./index-shared";
import { dispatchProductMessageEditPostCommit } from "./product-message-post-commit";
import { scheduleAgentRunAttention } from "./runtime-transport/agent-attention";
import type { Env } from "./types";

const NO_STORE = { "cache-control": "private, no-store" };
const DEFAULT_DOCUMENT_WINDOW_CHUNKS = 80;
const MAX_DOCUMENT_WINDOW_CHUNKS = 200;

interface HistoryPayload {
  readonly messages?: readonly StorageChunkInput[];
  readonly hasMore?: boolean;
}

interface DocumentReadPrincipal {
  readonly kind: "user" | "agent";
  readonly id: string;
  readonly agentSpaceId?: string;
}

interface DocumentWindowOptions {
  readonly limit?: number;
  readonly beforeCursor?: number;
}

async function readOrderedWindow(
  env: Env,
  channelId: string,
  principal: DocumentReadPrincipal,
  options: DocumentWindowOptions = {},
) {
  const limit = Math.max(1, Math.min(MAX_DOCUMENT_WINDOW_CHUNKS, Math.trunc(options.limit ?? DEFAULT_DOCUMENT_WINDOW_CHUNKS)));
  return channelMessageResponse(() =>
    channelMessageHistory(env, {
      channelId,
      principal,
      order: "position",
      limit,
      ...(options.beforeCursor !== undefined ? { beforeSequence: options.beforeCursor } : {}),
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
    window: projectChannelDocumentWindow(
      channelId,
      Array.isArray(payload.messages) ? payload.messages : [],
      Boolean(payload.hasMore),
    ),
  };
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
export function registerChannelDocumentRoutes(app: Hono<{ Bindings: Env }>): void {
  app.get("/api/channels/:channelId/document", (c) => jsonErrors(c, async () => {
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const principal = authUser.agentRun
      ? { kind: "agent" as const, id: authUser.agentRun.agentId, agentSpaceId: authUser.agentRun.spaceId }
      : { kind: "user" as const, id: authUser.id };
    const limitParam = c.req.query("limit");
    const beforeCursorParam = c.req.query("beforeCursor");
    const limit = limitParam ? Number.parseInt(limitParam, 10) : undefined;
    const beforeCursor = beforeCursorParam ? Number.parseInt(beforeCursorParam, 10) : undefined;
    const opts = {
      ...(limit !== undefined && Number.isFinite(limit) ? { limit } : {}),
      ...(beforeCursor !== undefined && Number.isFinite(beforeCursor) && beforeCursor > 0 ? { beforeCursor } : {}),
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
    const messages = Array.isArray(payload.messages) ? payload.messages : [];
    const window = projectChannelDocumentWindow(channelId, messages, Boolean(payload.hasMore));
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
    const authUser = await requireAuth(c.req.raw, c.env);
    const channelId = c.req.param("channelId");
    const actor = await messageMutationActor(c.env, authUser, channelId);
    if (actor instanceof Response) return actor;

    const rawBody = await c.req.json().catch(() => undefined);
    const patchRequest = parseChannelDocumentPatchRequest(rawBody);
    if (!patchRequest) {
      return c.json({ error: "Invalid document patch request", code: "invalid_request" }, 400);
    }

    const loaded = await readDocumentWindow(c.env, channelId, actor.principal, {
      limit: MAX_DOCUMENT_WINDOW_CHUNKS,
    });
    if (!loaded.ok) return loaded.response;
    const plan = planChannelDocumentPatch(loaded.window, patchRequest);
    if (!plan.ok) {
      const status = plan.code === "ambiguous_match" ? 409 : 404;
      return c.json({ error: plan.error, code: plan.code, matchCount: plan.matchCount }, status);
    }

    const snapshot = documentActorSnapshot(actor);
    let appendedBlockId: string | undefined;
    let appendedLength = 0;
    for (let idx = 0; idx < plan.operations.length; idx += 1) {
      const op = plan.operations[idx]!;
      if (op.kind === "edit") {
        const command = {
          commandId: productCommandId(c.req.raw, `doc-patch-edit-${idx}`, op.chunkId),
          messageId: op.chunkId,
          channelId,
          body: op.nextBody,
          baseBody: op.previousBody,
          actorSnapshot: snapshot,
          principal: actor.principal,
        };
        const res = await channelMessageResult(() =>
          channelMessageCommand(c.env, channelId, "edit-message", command),
        );
        if (!res.ok) return res.response;
        const editPostCommit = committedEditPostCommit(res.payload);
        if (editPostCommit) {
          const task = dispatchProductMessageEditPostCommit({ env: c.env, ...editPostCommit }).catch(() => undefined);
          try {
            c.executionCtx?.waitUntil?.(task);
          } catch {
            await task;
          }
        }
      } else if (op.kind === "recall") {
        const command = {
          commandId: productCommandId(c.req.raw, `doc-patch-recall-${idx}`, op.chunkId),
          messageId: op.chunkId,
          channelId,
          principal: actor.principal,
        };
        const res = await channelMessageResult(() =>
          channelMessageCommand(c.env, channelId, "recall-message", command),
        );
        if (!res.ok) return res.response;
      } else if (op.kind === "append") {
        const messageId = crypto.randomUUID();
        const appendCommand = {
          commandId: productCommandId(c.req.raw, "doc-patch-append", messageId),
          messageId,
          channelId,
          body: op.body,
          sender: snapshot,
          principal: actor.principal,
        };
        const res = await channelMessageResult(() =>
          appendChannelMessage(c.env, channelId, appendCommand),
        );
        if (!res.ok) return res.response;
        appendedBlockId = messageId;
        appendedLength = op.body.length;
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
          body: op.body,
          sentAt: res.payload.committedAt,
          from: actor.from,
        });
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

    const principal = authUser.agentRun
      ? { kind: "agent" as const, id: authUser.agentRun.agentId, agentSpaceId: authUser.agentRun.spaceId }
      : { kind: "user" as const, id: authUser.id };
    const loaded = await readDocumentWindow(c.env, channelId, principal, {
      limit: MAX_DOCUMENT_WINDOW_CHUNKS,
    });
    if (!loaded.ok) return loaded.response;
    const located = locateDocumentAnchor(loaded.window, {
      ...(cursorReq.quote !== undefined ? { quote: cursorReq.quote } : {}),
      ...(cursorReq.docOffset !== undefined ? { docOffset: cursorReq.docOffset } : {}),
    });
    if (!located.ok) {
      const status = located.code === "ambiguous_match" ? 409 : 404;
      return c.json({ error: located.error, code: located.code }, status);
    }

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
}
