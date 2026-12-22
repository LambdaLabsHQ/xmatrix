import { HUB_ROUTES, utf8ByteLength } from "@xmatrix/protocol";
import type { Hono } from "hono";
import type { MachineDaemonPrincipal } from "./connections/machine-daemon/auth";
import { productCommandId, requestErrorResponse } from "./index-shared";
import { isRecoverableLaunchFailure } from "./live-run-admission";
import { admitMachineDaemonSpawn } from "./machine-daemon-agent-run-authorization";
import { machineDaemonControl, machineDaemonLifecycleReport } from "./machine-daemon-request";
import { controlErrorResponse } from "./postgres-authority-http";
import { recordAgentLaunchStage } from "./postgres-observability";
import { hubRouter, plainObject, PRIVATE_NO_STORE, readJsonObject } from "./route-helpers";
import { updateAgentLaunch } from "./runtime";
import type { Env } from "./types";

export { machineSpawnRegistryEvidenceMatches } from "./machine-daemon-result-causality";

function requiredText(value: unknown, maximum = 4_000): string | undefined {
  const text = typeof value === "string" ? value.trim() : "";
  return text && utf8ByteLength(text) <= maximum ? text : undefined;
}

export async function applyMachineDaemonSpawnLaunchResult(input: {
  env: Env;
  principal: Readonly<{ ownerUserId: string }>;
  body: Readonly<Record<string, unknown>>;
}): Promise<void> {
  const { env, principal, body } = input;
  if (body.type !== "machine_spawn_result") return;
  const launchId = requiredText(body.launchId, 200);
  const channelId = requiredText(body.channelId, 200);
  if (!launchId || !channelId) return;
  const started = performance.now();
  let outcome: "ok" | "error" = "error";
  try {
    await updateAgentLaunch(env, {
      launchId, channelId, actorUserId: principal.ownerUserId,
      state: body.ok === false ? "failed" : "spawned",
      at: body.ok === false ? new Date().toISOString() : body.spawnedAt,
      ...(body.ok === false ? {
        errorStage: "daemon_spawn", errorCode: "daemon_spawn_failed",
        errorMessage: requiredText(body.error, 2_000), retryable: isRecoverableLaunchFailure(body.error),
      } : {}),
    });
    outcome = "ok";
  } finally {
    recordAgentLaunchStage({ env, stage: "daemon_spawn", outcome, durationMs: performance.now() - started });
  }
}

export async function dispatchMachineDaemonRunLifecycleReplica(input: {
  env: Env;
  request: Request;
  principal: MachineDaemonPrincipal;
  requestId: string;
  eventType: string;
  channelId: string;
  connectionEpoch: number;
  body: Readonly<Record<string, unknown>>;
  stopPurpose?: unknown;
}): Promise<void> {
  await machineDaemonLifecycleReport(input.env, input.principal, {
    commandId: productCommandId(input.request, "machine-daemon-control", `http-run-lifecycle:${input.requestId}`),
    action: "report", eventType: input.eventType, connectionEpoch: input.connectionEpoch,
    payload: input.body, channelId: input.channelId,
    ...(input.stopPurpose === "reborn-predecessor" ? { runLifecycleStopPurpose: "reborn-predecessor" } : {}),
  });
}

async function terminalAdmissionResponse(response: Response, leaseUntil: unknown): Promise<Response> {
  if (response.status < 400 || response.status >= 500 || response.status === 408 || response.status === 429) return response;
  const failure = await response.clone().json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));
  const code = requiredText(failure.code, 200);
  return Response.json({
    ok: false, terminal: true, leaseUntil,
    error: requiredText(failure.error, 2_000) || "Machine spawn admission was rejected",
    ...(code ? { code } : {}),
  }, { status: 200, headers: PRIVATE_NO_STORE });
}

export function registerIndexRoutesMachineDaemonAdmission(app: Hono<{ Bindings: Env }>): void {
  const r = hubRouter(app);
  r.post(HUB_ROUTES.daemon_command_admit_authorize, {
    auth: "machine",
    errors: requestErrorResponse,
  }, async ({ c, principal }) => {
    const started = performance.now();
    const recordStage = (outcome: "ok" | "error") =>
      recordAgentLaunchStage({ env: c.env, stage: "daemon_admit", outcome, durationMs: performance.now() - started });
    try {
      const body = await readJsonObject(c);
      const [requestId, launchId, spaceId, channelId, runId, instanceId, executionKey, agentId] = [
        requiredText(body.requestId, 200), requiredText(body.launchId, 200), requiredText(body.spaceId, 300),
        requiredText(body.channelId, 200), requiredText(body.runId, 200), requiredText(body.instanceId, 200),
        requiredText(body.executionKey, 300), requiredText(body.agentId, 200),
      ];
      const workspace = plainObject(body.workspace);
      const canonicalCwd = requiredText(workspace?.canonicalCwd);
      const registeredWithoutLaunch = !launchId && body.registration !== undefined && body.registration !== null;
      if (!requestId || (!launchId && !registeredWithoutLaunch) || !spaceId || !channelId || !runId
          || !instanceId || !executionKey || !agentId || !workspace || !canonicalCwd) {
        return c.json({ error: "Complete immutable spawn authority is required" }, 400);
      }
      const relayLease = plainObject(body.relayLease);
      const renewed = await machineDaemonControl(c.env, principal, {
        commandId: `daemon-admit-authorize:${requestId}:${Number(relayLease?.leaseGeneration) || 0}`,
        action: "renew", controlId: requestId, leaseMs: 60_000, payload: {},
        expected: { launchId, spaceId, runId, instanceId, executionKey, channelId, agentId, workspaceCanonicalCwd: canonicalCwd },
        relayLease: body.relayLease, connectionEpoch: Number(relayLease?.daemonEpoch),
      });
      const managedKey = requiredText(workspace.managedKey, 300);
      const managementSpaceId = requiredText(body.managementSpaceId, 200);
      const remoteRepo = requiredText(body.remoteRepo, 500);
      const authorized = await admitMachineDaemonSpawn(c.env, principal, {
        requestId, runId, instanceId, executionKey, agentId, spaceId, channelId,
        registration: body.registration, canonicalCwd,
        ...(managedKey ? { managedKey } : {}),
        ...(managementSpaceId ? { managementSpaceId } : {}),
        ...(remoteRepo ? { remoteRepo } : {}),
      }, {
        daemonId: requiredText(plainObject(renewed.daemon)?.id, 300),
        connectionEpoch: Number(renewed.connectionEpoch),
      });
      if (authorized instanceof Response) return terminalAdmissionResponse(authorized, renewed.leaseUntil);
      if (launchId) {
        const launchRefusal = await updateAgentLaunch(c.env, {
          launchId, channelId, actorUserId: principal.ownerUserId, state: "admitted", at: body.admittedAt,
        }).then(() => null, controlErrorResponse);
        if (launchRefusal) return terminalAdmissionResponse(launchRefusal, renewed.leaseUntil);
      }
      recordStage("ok");
      return { ok: true, leaseUntil: renewed.leaseUntil, token: authorized.token, expiresIn: authorized.expiresIn, principal: authorized.principal };
    } catch (error) {
      recordStage("error");
      throw error;
    }
  });
}
