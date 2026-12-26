/**
 * HTTP/SSE routes for Built-in Document AI (zero local CLI/daemon required):
 *   - `GET  /api/spaces/:spaceId/doc-ai/status`
 *   - `POST /api/spaces/:spaceId/doc-ai/turns`
 */
import {
  DOC_AI_DEFAULT_MAX_TASK_CREDITS,
  DOC_AI_MAX_TOOL_STEPS,
  DOC_AI_SETUP_TOOL_NAMES,
  parseDocAiTurnRequest,
  type DocAiLedger,
  type DocAiStatusResponse,
  type DocAiTurnEvent,
} from "@xmatrix/protocol";
import { ControlError } from "@xmatrix/db";
import type { Context, Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AuthUser } from "./auth";
import { createDocAiGateway, type DocAiGateway } from "./doc-ai-gateway";
import { createDefaultDocAiLedger } from "./doc-ai-ledger";
import { prepareDocAiTurn } from "./doc-ai-orchestrator";
import { createHubDocAiToolExecutor } from "./doc-ai-tools";
import { productCommandId, readBoundedRequestBody, requestErrorResponse, requireAuth } from "./index-shared";
import { admitRequest, rateLimitedResponse } from "./request-rate-limit";
import { PRIVATE_NO_STORE, waitUntilSafe } from "./route-helpers";
import { getSpace } from "./space-reads";
import type { Env } from "./types";
import { recordDocAiUsage } from "./usage-cost-metering";

const MAX_TURN_REQUEST_BYTES = 192 * 1024;
const SSE_HEADERS = {
  "content-type": "text/event-stream; charset=utf-8",
  "cache-control": "private, no-store, no-transform",
  "x-content-type-options": "nosniff",
} as const;

export interface DocAiRouteDependencies {
  readonly createGateway?: (env: Env) => DocAiGateway;
  readonly createLedger?: (env: Env) => DocAiLedger;
  readonly resolveSpaceOwner?: (env: Env, spaceId: string, actorUserId: string) => Promise<string | null>;
}

async function defaultResolveSpaceOwner(env: Env, spaceId: string, actorUserId: string): Promise<string | null> {
  try {
    const space = await getSpace(env, { spaceId, principal: { kind: "user", id: actorUserId } });
    const owner = typeof space.ownerUserId === "string" && space.ownerUserId.trim()
      ? space.ownerUserId.trim()
      : typeof space.owner_user_id === "string" && space.owner_user_id.trim()
        ? space.owner_user_id.trim()
        : actorUserId;
    return owner;
  } catch {
    return null;
  }
}

function encodeSseEvent(event: DocAiTurnEvent): Uint8Array {
  return new TextEncoder().encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
}

async function authorizeDocAiMember(
  c: Context<{ Bindings: Env }>,
  resolveOwner: (env: Env, spaceId: string, actorUserId: string) => Promise<string | null>,
): Promise<{ authUser: AuthUser; spaceId: string; ownerUserId: string } | Response> {
  const authUser = await requireAuth(c.req.raw, c.env);
  if (authUser.agentRun) {
    return c.json({ error: "Built-in Document AI is for signed-in Space members", code: "human_required" }, 403, PRIVATE_NO_STORE);
  }
  const spaceId = c.req.param("spaceId")!;
  const ownerUserId = await resolveOwner(c.env, spaceId, authUser.id);
  if (!ownerUserId) {
    return c.json({ error: "You do not have access to this Space", code: "forbidden" }, 403, PRIVATE_NO_STORE);
  }
  return { authUser, spaceId, ownerUserId };
}

export function registerDocAiRoutes(
  app: Hono<{ Bindings: Env }>,
  deps: DocAiRouteDependencies = {},
): void {
  const gatewayFactory = deps.createGateway ?? ((env: Env) => createDocAiGateway(env));
  const ledgerFactory = deps.createLedger ?? (() => createDefaultDocAiLedger());
  const resolveOwner = deps.resolveSpaceOwner ?? defaultResolveSpaceOwner;

  app.get("/api/spaces/:spaceId/doc-ai/status", async (c) => {
    try {
      const member = await authorizeDocAiMember(c, resolveOwner);
      if (member instanceof Response) return member;
      const gateway = gatewayFactory(c.env);
      const caps = gateway.enabled ? await gateway.capabilities(c.req.raw.signal) : null;
      const status: DocAiStatusResponse = {
        enabled: caps !== null && !caps.draining,
        draining: caps?.draining ?? false,
        tiers: caps?.tiers ?? ["auto"],
        selectModels: caps?.selectModels ?? [],
        defaultMaxTaskCredits: DOC_AI_DEFAULT_MAX_TASK_CREDITS,
        maxToolSteps: DOC_AI_MAX_TOOL_STEPS,
      };
      return c.json(status, 200, PRIVATE_NO_STORE);
    } catch (error) {
      return requestErrorResponse(c, error);
    }
  });

  app.post("/api/spaces/:spaceId/doc-ai/turns", async (c) => {
    try {
      const member = await authorizeDocAiMember(c, resolveOwner);
      if (member instanceof Response) return member;
      const { authUser, spaceId, ownerUserId } = member;
      if (
        !(await admitRequest(c.env, "doc_ai", authUser.id, { spaceId }))
        || !(await admitRequest(c.env, "doc_ai", `space:${spaceId}`, { spaceId }))
      ) {
        return rateLimitedResponse();
      }
      const bytes = await readBoundedRequestBody(c.req.raw, MAX_TURN_REQUEST_BYTES);
      if (!bytes) {
        return c.json({ error: "Document AI request is too large", code: "doc_ai_input_too_large" }, 413, PRIVATE_NO_STORE);
      }
      let rawBody: unknown;
      try {
        rawBody = JSON.parse(new TextDecoder().decode(bytes));
      } catch {
        return c.json({ error: "Document AI request must be valid JSON", code: "invalid_doc_ai_request" }, 400, PRIVATE_NO_STORE);
      }
      const turnRequest = parseDocAiTurnRequest(rawBody);
      if (!turnRequest) {
        return c.json({ error: "Invalid Document AI turn request", code: "invalid_doc_ai_request" }, 400, PRIVATE_NO_STORE);
      }
      if (
        turnRequest.taskKind === "setup_guide"
        && !(await admitRequest(c.env, "doc_ai_setup", authUser.id, { spaceId }))
      ) {
        return rateLimitedResponse();
      }

      const gateway = gatewayFactory(c.env);
      const ledger = ledgerFactory(c.env);
      const requestId = crypto.randomUUID();
      const commandId = productCommandId(c.req.raw, "doc-ai-turn");

      const cancelled = new AbortController();
      const signal = AbortSignal.any([c.req.raw.signal, cancelled.signal]);
      const prepared = await prepareDocAiTurn({
        requestId,
        commandId,
        spaceId,
        ownerUserId,
        actorUserId: authUser.id,
        request: turnRequest,
        gateway,
        ledger,
        executeTool: createHubDocAiToolExecutor({
          env: c.env,
          spaceId,
          authUser,
          ...(turnRequest.channelId ? { activeChannelId: turnRequest.channelId } : {}),
          ...(turnRequest.selectionEdit
            ? { allowedToolNames: new Set<string>() }
            : turnRequest.taskKind === "setup_guide"
              ? { allowedToolNames: DOC_AI_SETUP_TOOL_NAMES }
              : {}),
        }),
        signal,
        onTelemetry: (point) => {
          recordDocAiUsage(c.env, {
            spaceId,
            tier: turnRequest.tier,
            taskKind: turnRequest.taskKind,
            ...point,
          });
        },
      });

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          // Keep the ledger finalizer alive if the browser closes the stream.
          waitUntilSafe(c, pump(controller));
        },
        cancel() {
          cancelled.abort();
        },
      });

      async function pump(controller: ReadableStreamDefaultController<Uint8Array>) {
        try {
          for await (const event of prepared.stream()) {
            if (signal.aborted) break;
            controller.enqueue(encodeSseEvent(event));
          }
        } catch {
          if (cancelled.signal.aborted) return;
          controller.enqueue(encodeSseEvent({
            type: "error",
            code: "doc_ai_stream_failed",
            message: "Built-in Document AI stream interrupted",
            retryable: true,
          }));
        } finally {
          if (!cancelled.signal.aborted) controller.close();
        }
      }

      return new Response(stream, { status: 200, headers: SSE_HEADERS });
    } catch (error) {
      if (error instanceof ControlError) {
        const details = "details" in error && error.details && typeof error.details === "object"
          ? error.details
          : undefined;
        return c.json(
          {
            error: error.message,
            code: error.code,
            retryable: error.retryable,
            ...(details ? { details } : {}),
          },
          (error.status >= 400 && error.status <= 599 ? error.status : 502) as ContentfulStatusCode,
          PRIVATE_NO_STORE,
        );
      }
      return requestErrorResponse(c, error);
    }
  });
}
