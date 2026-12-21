import { defaultAgentRunPermissions } from "@xmatrix/protocol";
import type { Env } from "./types";
import type { MachineDaemonPrincipal } from "./connections/machine-daemon/auth";
import { signAgentRunToken } from "./auth";
import { agentRunTokenContextMismatch } from "./live-run-admission";
import { authorizeRegistrationExecution, type ConfirmedMachineLease } from "./registration-execution-admission";
import { controlErrorResponse } from "./postgres-authority-http";
import { workspaceRepository } from "./postgres-workspace-authority";
import { runtimeRepository } from "./runtime-repository";

export interface MachineDaemonAgentRunAuthorizationInput {
  runId?: string;
  executionKey?: string;
  agentId?: string;
  channelId?: string;
  spaceId?: string;
  instanceId?: string;
  registration?: unknown;
}

export type MachineDaemonAgentRunAuthorization = {
  token: string;
  expiresIn: number;
  principal: Record<string, unknown>;
};

export async function authorizeMachineDaemonAgentRun(
  env: Env,
  principal: MachineDaemonPrincipal,
  body: MachineDaemonAgentRunAuthorizationInput,
  confirmedLease?: ConfirmedMachineLease,
): Promise<MachineDaemonAgentRunAuthorization | Response> {
  const requestedSpaceId = typeof body.spaceId === "string" ? body.spaceId.trim() : "";
  const requestedChannelId = typeof body.channelId === "string" ? body.channelId.trim() : "";
  if (!requestedSpaceId || !requestedChannelId) {
    return Response.json({ error: "spaceId and channelId are required for an Agent Run token" }, {
      status: 400,
    });
  }
  const runResult = await runtimeRepository(env).getRun({ requestId: crypto.randomUUID(), runId: String(body.runId ?? ""),
    actorUserId: principal.ownerUserId, requireExecutionAccess: true }).catch(controlErrorResponse);
  if (runResult instanceof Response) return runResult;
  const run = runResult.run as Record<string, unknown>;
  const runMetadata = run.metadata && typeof run.metadata === "object" && !Array.isArray(run.metadata)
    ? run.metadata as Record<string, unknown> : {};
  const metadata = run.metadata as Record<string, unknown> | undefined;
  const tokenContextMismatch = agentRunTokenContextMismatch({ run, body });
  if (tokenContextMismatch) return Response.json({ error: tokenContextMismatch }, { status: 403 });
  if (body.instanceId && body.instanceId !== run.instanceId) {
    return Response.json({ error: "Agent run Instance does not match the Launch" }, { status: 403 });
  }

  const targetMachineId = typeof metadata?.machineId === "string" ? metadata.machineId.trim() : "";
  const targetHostId = typeof metadata?.hostId === "string" ? metadata.hostId.trim() : "";
  const targetInstanceId = typeof run.instanceId === "string" && run.instanceId.trim() ? run.instanceId.trim() : "";
  if (!targetMachineId || targetMachineId !== principal.machineId) {
    return Response.json({ error: "Agent run target does not match this machine daemon" }, {
      status: 403,
    });
  }
  const registrationFailure = await authorizeRegistrationExecution({ env, principal,
    runId: String(run.runId), spaceId: requestedSpaceId,
    phase: registrationExecutionPhase(run.status, confirmedLease),
    admission: runResult.registrationAdmission, confirmedLease,
    claimedBinding: body.registration === null ? undefined : body.registration, instanceId: targetInstanceId,
    workspaceCwd: (run.workspace as { canonicalCwd?: string } | undefined)?.canonicalCwd,
    // A repository summon runs in its repository pool checkout, or starts in
    // a managed directory and checks that repository out itself.
    workspaceRepository: typeof runMetadata.remoteRepo === "string" ? runMetadata.remoteRepo
      : typeof runMetadata.checkoutRepo === "string" ? runMetadata.checkoutRepo : undefined });
  if (registrationFailure) return registrationFailure;
  const context = {
    // A Run acts as its Instance.
    agentId: targetInstanceId,
    agentName: String(runMetadata.agentName || "Agent"),
    runId: String(run.runId),
    executionKey: String(body.executionKey),
    ...(targetInstanceId ? { instanceId: targetInstanceId } : {}),
    spaceId: requestedSpaceId,
    channelId: String(run.channelId),
    machineId: targetMachineId,
    hostId: targetHostId,
    permissions: defaultAgentRunPermissions(),
  };
  const token = await signAgentRunToken(
    env,
    { id: principal.ownerUserId, email: principal.ownerEmail },
    context,
  );
  return { token, expiresIn: 600, principal: context };
}

export interface MachineDaemonSpawnAdmissionInput extends MachineDaemonAgentRunAuthorizationInput {
  requestId: string;
  canonicalCwd: string;
  managedKey?: string;
  managementSpaceId?: string;
  remoteRepo?: string;
}

/**
 * Shared spawn admission gate used by both `POST /api/daemon/command-admit-authorize`
 * and inline push-path authorization: verifies exact registered workspace
 * ownership (when not a managed or remote-repo workspace) in parallel with Run
 * registration admission and Run JWT signing.
 */
export async function admitMachineDaemonSpawn(
  env: Env,
  principal: MachineDaemonPrincipal,
  input: MachineDaemonSpawnAdmissionInput,
  confirmedLease: ConfirmedMachineLease,
): Promise<MachineDaemonAgentRunAuthorization | Response> {
  const exactWorkspacePromise: Promise<Response | null> = !input.managementSpaceId && !(input.remoteRepo && input.managedKey)
    ? workspaceRepository(env).getExact({
        requestId: `daemon-workspace-authorize:${input.requestId}`,
        ownerUserId: principal.ownerUserId,
        machineId: principal.machineId,
        canonicalCwd: input.canonicalCwd,
      }).then(() => null, controlErrorResponse)
    : Promise.resolve(null);
  const [unregistered, authorized] = await Promise.all([
    exactWorkspacePromise,
    authorizeMachineDaemonAgentRun(env, principal, {
      runId: input.runId,
      instanceId: input.instanceId,
      executionKey: input.executionKey,
      agentId: input.agentId,
      spaceId: input.spaceId,
      channelId: input.channelId,
      registration: input.registration,
    }, confirmedLease),
  ]);
  if (unregistered) return unregistered;
  return authorized;
}

/** Only the lease-renewing command admission performs a starting Run's first
 * registration admission. Every other token request for the Run — a daemon
 * minting its wrapper's token while the Run is still starting included — is a
 * continuation, which still requires that admission to have happened. */
export function registrationExecutionPhase(
  runStatus: unknown,
  confirmedLease: ConfirmedMachineLease | undefined,
): "admission" | "continuation" {
  return confirmedLease && runStatus === "starting" ? "admission" : "continuation";
}
