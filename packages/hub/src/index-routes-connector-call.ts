import { HUB_ROUTES, PRIVATE_CONNECTOR_RESULT, connectorReceiptMessageId, type ConnectorResultVisibility } from "@xmatrix/protocol";
import { ControlError } from "@xmatrix/db";
import type { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { requireAgentRunChannelDelegation } from "./agent-run-channel-delegation";
import { AuthFailure, PermissionFailure, readBoundedRequestBody, requireAuth, requireHumanAuth, requestErrorResponse, transientError } from "./index-shared";
import { privateResponse } from "./private-response";
import { parseActionCommand } from "./connectors/action-parse";
import { connectorActionCatalog } from "./connectors/action-catalog";
import { callConnectorRead, privateFailure } from "./connectors/connector-commands";
import { connectorForCommand } from "./connectors/registry";
import { ConnectorRemedy, ProviderRequestError } from "./connectors/http";
import { appExecutionRetry } from "./apps";
import { commandResult, publishCommandStatus } from "./connectors/command-support";
import { getAppConnectorProvider } from "./app-connectors";
import { inferAgentRunWorkBlockId } from "./channel-messages";
import { dispatchProductMessageAppend } from "./product-message-append";
import type { ConnectorCommandInput } from "./connectors/provider";
import type { Env } from "./types";
import { readConnectorPrivateResult, readConnectorPrivateResults, writeConnectorPrivateResult } from "./connectors/private-result-content";

const NO_STORE = { "cache-control": "private, no-store" };

/** The class a masked failure came from, when it is a short code-defined name
 * or code; never its message, which may carry private content. */
function maskedConnectorFailure(error: unknown): Error {
  const masked = new Error("Private connector call failed");
  const field = (key: "name" | "code"): string =>
    error && typeof error === "object" && key in error ? String((error as Record<string, unknown>)[key] ?? "") : "";
  const classified = [field("name"), field("code")]
    .filter(value => value !== "" && value !== "Error" && /^[A-Za-z0-9_.:-]{1,60}$/u.test(value));
  if (classified.length) masked.name = `PrivateConnectorCallError(${classified.join(":")})`;
  return masked;
}

function safeConnectorFailure(error: unknown): unknown {
  return error instanceof ControlError || error instanceof AuthFailure || error instanceof PermissionFailure
    || transientError(error) ? error : maskedConnectorFailure(error);
}

function privateResultErrorStatus(error: unknown): ContentfulStatusCode {
  return (error instanceof ControlError || error instanceof ProviderRequestError ? error.status
    : error instanceof AuthFailure ? 401 : 503) as ContentfulStatusCode;
}

async function respondPrivateResultRead(
  c: { req: { raw: Request }; env: Env; json: (data: unknown, status?: ContentfulStatusCode, headers?: Record<string, string>) => Response },
  read: (ownerUserId: string) => Promise<Response | unknown>,
): Promise<Response> {
  try {
    const user = await requireAuth(c.req.raw, c.env);
    if (user.agentRun) return c.json({ error: "Private results require their Human owner" }, 403, NO_STORE);
    const result = await read(user.id);
    return result instanceof Response ? result : c.json(result, 200, NO_STORE);
  } catch (error) {
    return c.json({ error: "Private result is unavailable" }, privateResultErrorStatus(error), NO_STORE);
  }
}

/** Recorded calls keep their invocation visible. A private result crosses
 * the calling response and the Human owner’s protected view; shared history receives a mask. */
export function registerConnectorCallRoutes(app: Hono<{ Bindings: Env }>): void {
  app.get("/api/channels/:channelId/messages/:messageId/connector-result", c =>
    respondPrivateResultRead(c, ownerUserId => readConnectorPrivateResult(c.env, {
      channelId: c.req.param("channelId"), messageId: c.req.param("messageId"), ownerUserId,
    })));
  app.post("/api/channels/:channelId/connector-results/query", c =>
    respondPrivateResultRead(c, async ownerUserId => {
      const bytes = await readBoundedRequestBody(c.req.raw, 32 * 1024);
      if (!bytes) return c.json({ error: "Private result query is too large" }, 413, NO_STORE);
      let body: unknown;
      try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { /* rejected below */ }
      const rawIds = body && typeof body === "object" && !Array.isArray(body) &&
        Object.keys(body).every(key => key === "messageIds")
        ? (body as { messageIds?: unknown }).messageIds : undefined;
      if (!Array.isArray(rawIds) || rawIds.length === 0 || rawIds.length > 50 ||
        rawIds.some(id => typeof id !== "string" || id.trim().length === 0 || id.length > 512)) {
        return c.json({ error: "messageIds must list between 1 and 50 block IDs" }, 400, NO_STORE);
      }
      const messageIds = [...new Set((rawIds as string[]).map(id => id.trim()))];
      return readConnectorPrivateResults(c.env, {
        channelId: c.req.param("channelId"), messageIds, ownerUserId,
      });
    }));
  app.post(HUB_ROUTES.connector_call, async c => {
    let authorizeCaller: (() => Promise<void>) | undefined;
    try {
      const user = await requireAuth(c.req.raw, c.env);
      const run = user.agentRun;
      if (!run?.instanceId) return c.json({ error: "Connector calls require an Agent Run" }, 403, NO_STORE);
      const authorize = async () => { await requireAgentRunChannelDelegation(c.env, run, []); };
      authorizeCaller = authorize;
      await authorize();
      const bytes = await readBoundedRequestBody(c.req.raw, 32 * 1024);
      if (!bytes) return c.json({ error: "Connector call is too large" }, 413, NO_STORE);
      let body: unknown;
      try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { /* rejected below */ }
      if (!body || typeof body !== "object" || Array.isArray(body) ||
        Object.keys(body).some(key => key !== "command" && key !== "resultVisibility") ||
        typeof (body as { command?: unknown }).command !== "string" ||
        ((body as { resultVisibility?: unknown }).resultVisibility !== "public" &&
          (body as { resultVisibility?: unknown }).resultVisibility !== "private")) {
        return c.json({ error: "Provide a connector command and public or private resultVisibility" }, 400, NO_STORE);
      }
      const { command, resultVisibility } = body as { command: string; resultVisibility: ConnectorResultVisibility };
      const result = await recordedRead(c.env, { channelId: run.channelId, spaceId: run.spaceId, ownerUserId: run.ownerUserId,
        command, visibility: resultVisibility, authorize, sender: { kind: "agent", id: run.instanceId },
        principal: { kind: "agent", id: run.agentId, agentSpaceId: run.spaceId },
        agentRunProof: { runId: run.runId, instanceId: run.instanceId, executionKey: run.executionKey } });
      return c.json(result, 200, NO_STORE);
    } catch (error) {
      if (error instanceof ReceiptUnsaved) return c.json({ error: error.message }, 503, NO_STORE);
      // Provider errors may contain private data too. The receipt applies its
      // chosen visibility; raw exceptions never reach shared error reporting.
      // A PostgreSQL or Durable Object outage a replay can survive keeps the
      // Hub's retryable refusal instead of becoming an unexplained 500.
      if (error instanceof ProviderRequestError && authorizeCaller) {
        try { await authorizeCaller(); }
        catch (denied) { return privateResponse(requestErrorResponse(c, safeConnectorFailure(denied))); }
      }
      if (error instanceof ProviderRequestError) return c.json({ error: error.message },
        (error.status >= 400 && error.status <= 599 ? error.status : 502) as ContentfulStatusCode, NO_STORE);
      return privateResponse(requestErrorResponse(c, safeConnectorFailure(error)));
    }
  });
  /* A person runs a failed read again from where it shows, as themselves and
     with the visibility it had: a private result returns to its owner alone. */
  app.post("/api/spaces/:spaceId/app-executions/:executionId/retry", async c => {
    try {
      const user = requireHumanAuth(await requireAuth(c.req.raw, c.env));
      const spaceId = c.req.param("spaceId");
      const retry = await appExecutionRetry(c.env, { spaceId, executionId: c.req.param("executionId"), actorUserId: user.id });
      if (!retry.command || !retry.visibility) return c.json({ error: "Only a read can run again" }, 409, NO_STORE);
      if (retry.visibility === "private" && retry.requestedBy !== user.id) {
        return c.json({ error: "Only the person a private call ran for can run it again" }, 403, NO_STORE);
      }
      const result = await recordedRead(c.env, { channelId: retry.channelId, spaceId, ownerUserId: user.id, command: retry.command,
        visibility: retry.visibility, authorize: async () => {}, sender: { kind: "user", id: user.id },
        principal: { kind: "user", id: user.id } });
      return c.json(result, 200, NO_STORE);
    } catch (error) {
      if (error instanceof ProviderRequestError) return c.json({ error: error.message,
        ...(error instanceof ConnectorRemedy && error.fix ? { remedy: error.fix } : {}) },
      (error.status >= 400 && error.status <= 599 ? error.status : 502) as ContentfulStatusCode, NO_STORE);
      if (error instanceof ReceiptUnsaved) return c.json({ error: error.message }, 503, NO_STORE);
      return privateResponse(requestErrorResponse(c, error instanceof ControlError || error instanceof AuthFailure
        || error instanceof PermissionFailure ? error : new Error("The connector call failed")));
    }
  });
}

class ReceiptUnsaved extends Error {}

/** One recorded read: its command block, its execution, a receipt in its
 * Channel (masked when private, the original kept for its Human owner), and
 * the original returned to whoever asked. */
export async function recordedRead(env: Env, call: {
  channelId: string; spaceId: string; ownerUserId: string; command: string; visibility: ConnectorResultVisibility;
  authorize: () => Promise<void>; sender: { kind: "agent" | "user"; id: string };
  principal: { kind: "agent"; id: string; agentSpaceId: string } | { kind: "user"; id: string };
  agentRunProof?: { runId: string; instanceId: string; executionKey: string };
}) {
  const provider = connectorForCommand(call.command);
  const parsed = provider && parseActionCommand(provider.id, call.command);
  const action = parsed && connectorActionCatalog(provider!.id, provider!.actions).get(parsed.actionId)?.executor;
  if (!provider || !parsed) throw new ProviderRequestError(400, "Unknown connector action");
  // The provider runs this command from a Channel block and has no call executor for it.
  if (!action) throw new ProviderRequestError(400, `@${provider.id}:${parsed.actionId} runs only in a Channel document. ` +
    `Write it inside ⟦doc append⟧ … ⟦/doc⟧ instead of xmatrix call`);
  if (action.effect !== "read" && !action.callerOnly) throw new ProviderRequestError(403, "Calls support read actions only; use a Channel command for writes");
  // A caller-only result is masked in the Channel whatever the caller asked for.
  if (action.callerOnly) call = { ...call, visibility: "private" };
  const manifest = getAppConnectorProvider(provider.id)!;
  const input: ConnectorCommandInput = { env, channelId: call.channelId, actorUserId: call.ownerUserId,
    senderKind: call.sender.kind, senderId: call.sender.id, messageId: crypto.randomUUID(), body: call.command };
  const inferredWorkBlockId = call.sender.kind === "agent" && call.agentRunProof?.instanceId
    ? await inferAgentRunWorkBlockId(env, {
        channelId: call.channelId,
        instanceId: call.agentRunProof.instanceId,
        principal: call.principal,
      })
    : undefined;
  const baseAppend = {
    commandId: `connector-call:${input.messageId}`, messageId: input.messageId,
    channelId: call.channelId, body: call.command, principal: call.principal,
    ...(call.agentRunProof ? { agentRunProof: call.agentRunProof } : {}),
  };
  let appended = await dispatchProductMessageAppend(env, call.channelId, {
    ...baseAppend,
    ...(inferredWorkBlockId ? { underMessageId: inferredWorkBlockId } : {}),
    residual: {
      appMetadata: {
        xmatrixConnectorResultVisibility: call.visibility,
        xmatrixAgentContext: true,
        ...(inferredWorkBlockId ? { subjectBlockId: inferredWorkBlockId } : {}),
      },
    },
  });
  if (!appended.ok && inferredWorkBlockId && (appended.status === 400 || appended.status === 404 || appended.status === 409)) {
    appended = await dispatchProductMessageAppend(env, call.channelId, {
      ...baseAppend,
      residual: { appMetadata: { xmatrixConnectorResultVisibility: call.visibility, xmatrixAgentContext: true } },
    });
  }
  if (!appended.ok) throw new ProviderRequestError(appended.status, "The call's Channel record could not be saved");
  const publish = async (status: "completed" | "failed" | "blocked", summary: string, masked = PRIVATE_CONNECTOR_RESULT) => {
    if (call.visibility === "private") await writeConnectorPrivateResult(env, {
      channelId: call.channelId, spaceId: call.spaceId, ownerUserId: call.ownerUserId,
      messageId: connectorReceiptMessageId(input.messageId, manifest.id), detail: summary,
    });
    await publishCommandStatus(manifest, input, [commandResult(manifest.name, parsed.actionId, {
      status, summary: call.visibility === "private" ? masked : summary,
    })], { resumeRequester: false,
      ...(call.visibility === "private" ? { privateResultOwnerUserId: call.ownerUserId } : {}) });
  };
  let result;
  try {
    result = await callConnectorRead(provider.id, input, parsed.actionId, action, parsed.statement, call.authorize, call.visibility);
  } catch (error) {
    try {
      await publish(error instanceof ProviderRequestError && error.status === 403 ? "blocked" : "failed",
        error instanceof ProviderRequestError ? error.message : "The connector call failed", privateFailure(error));
    } catch {
      throw new ReceiptUnsaved("The call's Channel receipt could not be saved");
    }
    throw error;
  }
  await publish("completed", `${result.summary}${result.url ? ` — ${result.url}` : ""}`);
  await call.authorize();
  return result;
}
