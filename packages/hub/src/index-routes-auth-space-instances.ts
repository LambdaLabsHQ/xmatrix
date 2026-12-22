import { personalSpaceCreateDecision } from "@xmatrix/core-mbt";
import { ControlError } from "@xmatrix/db";
import {
  HUB_ROUTES,
  hasControlCharacter,
  isAgentStatus,
  isPlaceholderHumanName,
  isTerminalRunStatus,
  sha256Hex,
} from "@xmatrix/protocol";
import type { Hono } from "hono";
import type { AuthUser } from "./auth";
import { awaitAuthorityProbeBackoff } from "./authority-probe-backoff";
import { isBlockPlacementsEnabled } from "./block-placements-flag";
import { INSTANCE_ABANDON_RESULT_TIMEOUT_MS, productCommandId, spaceResponse } from "./index-shared";
import { machineCommandStatus, machineDaemonCommand, machineRepository } from "./machines";
import { listOwnerWorkspaces, workspaceRepository } from "./postgres-workspace-authority";
import { interruptAgentInstanceDirect } from "./product-agent-turn-interrupt";
import { relayRuntimeCellsForOwners } from "./relay-authority-locator";
import { hubRouter, NO_STORE, ownerUserIdOf, plainObject, readJsonObject, trimmedString, type HubContext } from "./route-helpers";
import { runtimeRepository } from "./runtime-repository";
import { RELAY_RUNTIME_AGENT_TRACE_TERMINATE_PATH } from "./runtime-transport/relay-runtime-product-paths";
import { createSpace, getSpace, listSpaces, personalSpaceId, updateSpace, updateSpaceMemberCreationPolicy } from "./spaces";
import type { Env } from "./types";
import { isXmatrixOwnedDirectory } from "./workspace-path-policy";

const INSTANCE_ROUTE = "/api/spaces/:spaceId/channels/:channelId/agent-instances/:instanceId";
const WORKSPACE_METADATA_KEYS = [
  "hostId", "hostName", "hostname", "displayName", "repoRoot", "gitRemote", "gitBranch",
  "runtimesSeen", "boundChannelIds", "visibility", "lastSeenAt",
] as const;

async function readDaemonControlStatus(
  env: Env,
  kind: "spawn" | "stop",
  input: Record<string, unknown> & { ownerUserId: string; controlId: string },
): Promise<string> {
  const body = await machineCommandStatus(machineRepository(env), kind, input);
  return typeof body.status === "string" ? body.status : "failed";
}

function exactMetadataString(value: unknown, maxLength: number): string | undefined {
  const normalized = trimmedString(value, maxLength);
  return normalized && !hasControlCharacter(normalized) ? normalized : undefined;
}

async function pollUntil<T>(deadline: number, check: () => Promise<T>, isDone: (value: T) => boolean): Promise<T> {
  let value = await check();
  for (let attempt = 1; !isDone(value); attempt += 1) {
    if (!await awaitAuthorityProbeBackoff(attempt, deadline)) break;
    value = await check();
  }
  return value;
}

export function personalSpaceName(user: Pick<AuthUser, "id" | "name">): string {
  const name = user.name?.trim() ?? "";
  return isPlaceholderHumanName(name, user.id) ? "My Space" : `${name.slice(0, 60)}'s Space`;
}

function withCallerMemberProfile(space: Record<string, unknown>, authUser: AuthUser): Record<string, unknown> {
  return {
    ...space,
    members: Array.isArray(space.members)
      ? (space.members as Array<Record<string, unknown>>).map((member) =>
          member.userId === authUser.id ? { ...member, email: authUser.email, name: authUser.name } : member)
      : [],
  };
}

async function commitSpaceUpdate(
  c: HubContext,
  actorUserId: string,
  spaceId: string,
  update: { stableId: string; changes: unknown[] },
  commit: (command: { commandId: string; actorUserId: string; at: string; spaceId: string }) => Promise<unknown>,
): Promise<Response> {
  const updateDigest = (await sha256Hex(JSON.stringify(update.changes))).slice(0, 32);
  await commit({
    commandId: productCommandId(c.req.raw, "domain", `${update.stableId}:${spaceId}:${updateDigest}`),
    actorUserId, at: new Date().toISOString(), spaceId,
  });
  return spaceResponse(c, spaceId, actorUserId);
}

export function registerIndexRoutesAuthSpaceInstances(app: Hono<{ Bindings: Env }>): void {
  const r = hubRouter(app);

  r.delete(INSTANCE_ROUTE, { auth: "human" }, async ({ c, user: authUser }) => {
    const { instanceId } = c.req.param();
    const runtime = runtimeRepository(c.env);
    const conflict = (error: string, code: string, extra?: Record<string, unknown>) =>
      c.json({ error, code, ...extra }, 409, NO_STORE);
    const readCurrentInstance = async () =>
      (await runtime.getInstance({ requestId: crypto.randomUUID(), instanceId, actorUserId: authUser.id })).instance as Record<string, unknown>;
    let currentInstance = await readCurrentInstance();
    let runMetadata = plainObject(currentInstance.runMetadata) ?? {};
    const runId = exactMetadataString(currentInstance.runId, 200);
    const instanceStatus = exactMetadataString(currentInstance.status, 32);
    const instanceVersion = Number(currentInstance.version);
    if (!runId || !instanceStatus || !isAgentStatus(instanceStatus) || !Number.isSafeInteger(instanceVersion) || instanceVersion < 1) {
      return conflict("Agent Instance is missing exact Authority delete authority", "missing_instance_delete_authority");
    }
    const rawDeletion = runMetadata.instanceDeletion;
    const deletion = plainObject(rawDeletion);
    const controlDigest = await sha256Hex(JSON.stringify([authUser.id, instanceId, runId, "instance-delete"]));
    const controlId = exactMetadataString(deletion?.controlId, 200) || `instance-delete:${controlDigest}`;
    const pendingResponse = (status: string) => c.json({ ok: true, pending: true, instanceId, controlId, status }, 202, NO_STORE);

    const purgeTerminalTrace = async (): Promise<Response> => {
      const terminalUrl = new URL(RELAY_RUNTIME_AGENT_TRACE_TERMINATE_PATH, c.req.url);
      terminalUrl.searchParams.set("instanceId", instanceId);
      const responses = await Promise.all(relayRuntimeCellsForOwners(c.env, [authUser.id])
        .map((cell) => cell.fetch(new Request(terminalUrl, { method: "POST" }))));
      if (responses.some((response) => !response.ok)) {
        return c.json({ error: "Agent Instance stopped, but host trace purge notification failed" }, 503, NO_STORE);
      }
      return c.json({ ok: true, instanceId, status: "offline", controlId });
    };

    let deletionFence: { version: number; deleted: boolean } | undefined;
    const ensureDeletionFence = async (): Promise<{ ok: true; version: number; deleted: boolean } | { ok: false; response: Response }> => {
      if (deletionFence) return { ok: true, ...deletionFence };
      if (rawDeletion !== undefined) {
        if (!deletion || deletion.schemaVersion !== 1 || (deletion.state !== "pending" && deletion.state !== "deleted")
            || deletion.instanceId !== instanceId || deletion.runId !== runId || deletion.controlId !== controlId) {
          return { ok: false, response: conflict("Agent Instance has a conflicting delete fence", "instance_delete_fence_conflict") };
        }
        deletionFence = { version: instanceVersion, deleted: deletion.state === "deleted" };
        return { ok: true, ...deletionFence };
      }
      const prepared = await runtime.mutate({
        commandId: productCommandId(c.req.raw, "domain", `instance-delete-prepare:${controlId}`),
        actorUserId: authUser.id, at: new Date().toISOString(), kind: "instance_transition",
        instanceId, expectedVersion: instanceVersion, status: instanceStatus,
        deletePhase: "prepare", expectedRunId: runId, deleteControlId: controlId,
      });
      const nextVersion = Number(prepared.entityVersion);
      if (!Number.isSafeInteger(nextVersion) || nextVersion !== instanceVersion + 1) {
        return {
          ok: false,
          response: c.json({
            error: "Authority returned invalid Agent Instance delete fence authority",
            code: "invalid_instance_delete_fence_result",
          }, 502, NO_STORE),
        };
      }
      deletionFence = { version: nextVersion, deleted: false };
      return { ok: true, ...deletionFence };
    };

    const terminalizeInstance = async (fencedVersion: number): Promise<Response> => {
      await runtime.mutate({
        commandId: productCommandId(c.req.raw, "domain", `instance-delete:${controlId}`),
        actorUserId: authUser.id, at: new Date().toISOString(), kind: "instance_transition",
        instanceId, expectedVersion: fencedVersion, status: "offline", terminal: true,
        deletePhase: "commit", expectedRunId: runId, deleteControlId: controlId,
      });
      return purgeTerminalTrace();
    };

    const executionKey = exactMetadataString(runMetadata.executionKey, 200);
    const agentId = instanceId;
    const machineId = exactMetadataString(runMetadata.machineId, 160);
    const hostId = exactMetadataString(runMetadata.hostname ?? runMetadata.hostId, 160) || "";
    const resumeSessionKey = exactMetadataString(runMetadata.resumeSessionKey, 240);
    if (!executionKey || !agentId || !machineId || !resumeSessionKey) {
      return conflict("Agent Instance is missing exact daemon authority for abandon", "missing_instance_abandon_authority");
    }

    let runStatus = exactMetadataString(currentInstance.runStatus, 32);
    if (runStatus === "starting" && runMetadata.repoPool === undefined) {
      const spawnControlId = exactMetadataString(runMetadata.spawnControlId, 200);
      if (!spawnControlId) return conflict("Starting Agent Instance is missing exact spawn authority", "missing_instance_spawn_authority");
      const fence = await ensureDeletionFence();
      if (!fence.ok) return fence.response;
      if (fence.deleted) return purgeTerminalTrace();
      const deadline = Date.now() + INSTANCE_ABANDON_RESULT_TIMEOUT_MS;
      const spawnStatus = await pollUntil(
        deadline,
        () => readDaemonControlStatus(c.env, "spawn", {
          controlId: spawnControlId, runId, executionKey, instanceId, ownerUserId: authUser.id, machineId, hostId,
        }),
        (s) => s === "completed" || s === "failed",
      );
      if (spawnStatus !== "completed" && spawnStatus !== "failed") return pendingResponse(`spawn_${spawnStatus}`);
      const applied = await pollUntil(
        deadline,
        async () => {
          currentInstance = await readCurrentInstance();
          runMetadata = plainObject(currentInstance.runMetadata) ?? {};
          return (runMetadata.spawnResult as Record<string, unknown> | undefined)?.controlId === spawnControlId;
        },
        Boolean,
      );
      if (!applied) return pendingResponse("spawn_result_pending");
      if (exactMetadataString(currentInstance.runId, 200) !== runId
          || exactMetadataString(runMetadata.executionKey, 200) !== executionKey
          || exactMetadataString(runMetadata.machineId, 160) !== machineId
          || exactMetadataString(runMetadata.resumeSessionKey, 240) !== resumeSessionKey) {
        return conflict("Agent Instance daemon authority changed while delete waited for spawn", "instance_spawn_delete_authority_changed");
      }
      runStatus = exactMetadataString(currentInstance.runStatus, 32);
    }

    const terminalEvidence = plainObject(runMetadata.daemonTerminalEvidence);
    const exactTerminalEvidence = terminalEvidence?.schemaVersion === 1
      && terminalEvidence.runId === runId && terminalEvidence.executionKey === executionKey
      && terminalEvidence.machineId === machineId && ["run_exited", "stop_succeeded"].includes(String(terminalEvidence.kind));
    if (runMetadata.repoPool === undefined && exactTerminalEvidence && isTerminalRunStatus(runStatus)) {
      const fence = await ensureDeletionFence();
      if (!fence.ok) return fence.response;
      return fence.deleted ? purgeTerminalTrace() : terminalizeInstance(fence.version);
    }

    let repoPool: { repoIdentity: string; repoKeyId: string; slotId: string } | undefined;
    if (runMetadata.repoPool !== undefined) {
      const value = plainObject(runMetadata.repoPool);
      const repoIdentity = exactMetadataString(value?.repoIdentity, 1_000);
      const repoKeyId = exactMetadataString(value?.repoKeyId, 64);
      const slotId = exactMetadataString(value?.slotId, 32);
      if (!repoIdentity || !repoKeyId || !slotId || !/^[0-9a-f]{64}$/u.test(repoKeyId) || !/^[0-9a-f]{32}$/u.test(slotId)) {
        return conflict("Agent Instance repo pool authority is invalid", "invalid_repo_pool_authority");
      }
      repoPool = { repoIdentity, repoKeyId, slotId };
    }

    const fence = await ensureDeletionFence();
    if (!fence.ok) return fence.response;
    if (fence.deleted) return purgeTerminalTrace();
    const abandonFields = repoPool ? { resumeSessionKey, worktreeDisposition: "abandon", ...repoPool } : {};
    const readStopStatus = () => readDaemonControlStatus(c.env, "stop", {
      controlId, runId, executionKey, agentId, instanceId, ownerUserId: authUser.id, machineId, hostId, ...abandonFields,
    });
    let stopStatus = await readStopStatus();
    if (stopStatus === "missing") {
      try {
        await machineDaemonCommand(c.env, {
          commandId: productCommandId(c.req.raw, "machine-daemon-control", `instance-abandon:${controlId}`),
          action: "issue", controlId, commandType: "stop", ownerUserId: authUser.id, ownerEmail: authUser.email, machineId, hostId,
          payload: {
            type: "machine_stop_agent", requestId: controlId, runId, executionKey, agentId, instanceId,
            reason: "Owner deleted Agent Instance", ...abandonFields,
          },
          metadata: {}, capabilities: [], principal: { kind: "user", id: authUser.id },
        });
        stopStatus = "queued";
      } catch (error) {
        if (!(error instanceof ControlError) || error.status !== 409) throw error;
        stopStatus = await readStopStatus();
        if (stopStatus === "missing") throw error;
      }
    }
    if (stopStatus !== "completed" && stopStatus !== "failed") {
      stopStatus = await pollUntil(
        Date.now() + INSTANCE_ABANDON_RESULT_TIMEOUT_MS,
        readStopStatus,
        (s) => s === "completed" || s === "failed",
      );
    }
    if (stopStatus === "failed") return conflict("Machine Daemon could not abandon the Agent Instance worktree", "instance_abandon_failed", { controlId });
    if (stopStatus !== "completed") return pendingResponse(stopStatus);
    return terminalizeInstance(fence.version);
  });

  r.post(`${INSTANCE_ROUTE}/interrupt`, { auth: "any" }, async ({ c, user: authUser }) => {
    const { channelId, instanceId } = c.req.param();
    const body = await readJsonObject(c);
    const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 500) : undefined;
    const outcome = await interruptAgentInstanceDirect(c.env, { channelId, instanceId, actorUserId: authUser.id, ...(reason ? { reason } : {}) });
    const status = outcome.status === "no_instance" ? 404 : outcome.status === "unsupported" ? 409 : outcome.status === "error" ? 504 : 200;
    return c.json({ ok: outcome.status === "interrupted" || outcome.status === "idle", outcome }, status);
  });

  r.patch(INSTANCE_ROUTE, { auth: "any" }, async ({ c, user: authUser }) => {
    const { spaceId, channelId, instanceId } = c.req.param();
    const explicitStatus = trimmedString((await readJsonObject(c)).status);
    const currentInstance = (await runtimeRepository(c.env).getInstance({
      requestId: crypto.randomUUID(), instanceId, actorUserId: authUser.id,
    })).instance as Record<string, unknown>;
    if (!explicitStatus) return c.json({ error: "instance status is invalid" }, 400);
    const expectedVersion = Number(currentInstance.version);
    await runtimeRepository(c.env).mutate({
      commandId: productCommandId(c.req.raw, "domain", `instance-patch:${instanceId}:${explicitStatus}`),
      actorUserId: authUser.id, at: new Date().toISOString(), kind: "instance_transition",
      spaceId, channelId, instanceId, status: explicitStatus,
      ...(Number.isSafeInteger(expectedVersion) ? { expectedVersion } : {}),
    });
    const rawOrdinal = currentInstance.channelInstanceId ?? currentInstance.channel_instance_id;
    const channelInstanceId = rawOrdinal !== undefined && rawOrdinal !== null && String(rawOrdinal).trim() ? String(rawOrdinal).trim() : "1";
    const status = explicitStatus || String(currentInstance.status || "online");
    return {
      instance: { id: instanceId, status },
      agent: { id: instanceId, instances: [{ id: instanceId, channelInstanceId, label: `${instanceId}:${channelInstanceId}`, status }] },
    };
  });

  r.get(HUB_ROUTES.workspaces, { auth: "any" }, async ({ c, user }) => ({
    workspaces: await listOwnerWorkspaces(workspaceRepository(c.env), ownerUserIdOf(user)),
  }));

  r.post(HUB_ROUTES.workspaces, { auth: "any", status: 201 }, async ({ c, user: authUser }) => {
    const body = await readJsonObject(c);
    const machineId = trimmedString(body.machineId) ?? "";
    const canonicalCwd = trimmedString(body.canonicalCwd ?? body.cwd) ?? "";
    if (!machineId || !canonicalCwd) return c.json({ error: "machineId and canonicalCwd are required" }, 400);
    if (isXmatrixOwnedDirectory(canonicalCwd)) {
      return c.json({ error: "A directory xMatrix owns, such as a Run's worktree, cannot be a Workspace; register a project directory" }, 400);
    }
    const ownerUserId = ownerUserIdOf(authUser);
    if (authUser.agentRun && machineId !== authUser.agentRun.machineId) {
      return c.json({ error: "An Agent Run registers Workspaces only on its own Machine" }, 403);
    }
    const metadata: Record<string, unknown> = { ...plainObject(body.metadata) };
    for (const key of WORKSPACE_METADATA_KEYS) {
      if (body[key] !== undefined) metadata[key] = body[key];
    }
    const workspaces = workspaceRepository(c.env);
    await workspaces.mutate({
      commandId: productCommandId(c.req.raw, "domain"), actorUserId: ownerUserId,
      at: new Date().toISOString(), kind: "workspace_put", machineId, canonicalCwd, metadata,
    });
    const { workspace } = await workspaces.getExact({ requestId: crypto.randomUUID(), ownerUserId, machineId, canonicalCwd });
    return { workspace };
  });

  r.delete(HUB_ROUTES.workspaces, { auth: "any" }, async ({ c, user: authUser }) => {
    const body = await readJsonObject(c);
    const machineId = trimmedString(body.machineId) ?? "";
    const canonicalCwd = trimmedString(body.canonicalCwd) ?? "";
    if (!machineId || !canonicalCwd) return c.json({ error: "machineId and canonicalCwd are required" }, 400);
    await workspaceRepository(c.env).mutate({
      commandId: productCommandId(c.req.raw, "domain"), actorUserId: authUser.id,
      at: new Date().toISOString(), kind: "workspace_remove", machineId, canonicalCwd,
    });
    return { ok: true, workspace: { machineId, canonicalCwd } };
  });

  app.get(HUB_ROUTES.status, (c) => c.json({ status: "ok" }, 200, NO_STORE));

  r.get(HUB_ROUTES.spaces, { auth: "any" }, async ({ c, user: authUser }) => {
    if (authUser.agentRun) {
      const { agentId, spaceId } = authUser.agentRun;
      if (!spaceId) return c.json({ error: "Agent Profile Space is unavailable" }, 403);
      return { spaces: [await getSpace(c.env, { spaceId, principal: { kind: "agent", id: agentId } })] };
    }
    const spaces = await listSpaces(c.env, { kind: "user", id: authUser.id });
    return { spaces: spaces.map((space) => withCallerMemberProfile(space, authUser)) };
  });

  r.post(HUB_ROUTES.spaces, { auth: "any" }, async ({ c, user: authUser }) => {
    let body: Record<string, unknown>;
    try { body = JSON.parse((await c.req.text()) || "{}") as Record<string, unknown>; }
    catch { return c.json({ error: "Invalid JSON body" }, 400); }
    const spaceName = trimmedString(body.name) ?? "";
    if (!spaceName) return c.json({ error: "Space name is required" }, 400);
    if (body.metadata !== undefined && !plainObject(body.metadata)) {
      return c.json({ error: "request body must be an object", code: "invalid_command" }, 400);
    }
    const spaceId = crypto.randomUUID();
    const space = await createSpace(c.env, {
      commandId: productCommandId(c.req.raw, "create-space", spaceId), spaceId, ownerUserId: authUser.id, name: spaceName,
      ...(body.metadata === undefined ? {} : { metadata: body.metadata as Record<string, unknown> }),
    });
    return {
      space: {
        id: space.id, name: space.name, blockPlacementsEnabled: isBlockPlacementsEnabled(c.env, spaceId), ownerId: authUser.id,
        memberPermissions: { agentCreation: "members", automationCreation: "members" },
        members: [{ userId: authUser.id, email: authUser.email, name: authUser.name, role: "owner", joinedAt: space.createdAt }],
        createdAt: space.createdAt, updatedAt: space.updatedAt,
        ...(body.metadata && typeof body.metadata === "object" ? { metadata: body.metadata } : {}),
      },
    };
  });

  r.post(HUB_ROUTES.personal_space, { auth: "any" }, async ({ c, user: authUser }) => {
    const principal = { kind: "user" as const, id: authUser.id };
    const existing = await listSpaces(c.env, principal);
    const decision = personalSpaceCreateDecision({
      isAgentRun: Boolean((authUser as { agentRun?: unknown }).agentRun), existingSpaceCount: existing.length,
    });
    if (decision === "deny_agent") return c.json({ error: "Agent runs cannot create a personal Space" }, 401);
    if (decision !== "create_personal") return { space: null };
    const spaceId = await personalSpaceId(authUser.id);
    try {
      await createSpace(c.env, { commandId: `personal-space:${authUser.id}`, spaceId, ownerUserId: authUser.id, name: personalSpaceName(authUser) });
    } catch (error) {
      if (error instanceof ControlError && error.status === 409) return { space: null };
      throw error;
    }
    const space = (await listSpaces(c.env, principal)).find((candidate) => candidate.id === spaceId);
    return { space: space ? withCallerMemberProfile(space, authUser) : null };
  });

  r.get("/api/spaces/:spaceId", { auth: "any" }, async ({ c, user: authUser }) => ({
    space: withCallerMemberProfile(await getSpace(c.env, { spaceId: c.req.param("spaceId"), principal: { kind: "user", id: authUser.id } }), authUser),
  }));

  r.patch("/api/spaces/:spaceId", { auth: "any" }, async ({ c, user: authUser }) => {
    const body = await readJsonObject(c);
    return commitSpaceUpdate(c, authUser.id, c.req.param("spaceId"), {
      stableId: "space-update", changes: [body.name ?? null, body.metadata ?? null],
    }, (command) => updateSpace(c.env, {
      ...command,
      ...(typeof body.name === "string" ? { name: body.name } : {}),
      ...(body.metadata && typeof body.metadata === "object" ? { metadata: body.metadata as Record<string, unknown> } : {}),
    }));
  });

  r.patch("/api/spaces/:spaceId/member-permissions", { auth: "human" }, async ({ c, user: authUser }) => {
    const body = await readJsonObject(c);
    const unsupported = Object.keys(body).filter((field) => field !== "agentCreation" && field !== "automationCreation");
    if (unsupported.length > 0) return c.json({ error: `unsupported fields are not accepted: ${unsupported.join(", ")}` }, 400);
    if (body.agentCreation === undefined && body.automationCreation === undefined) {
      return c.json({ error: "at least one member permission is required" }, 400);
    }
    for (const [field, value] of [["agentCreation", body.agentCreation], ["automationCreation", body.automationCreation]] as const) {
      if (value !== undefined && value !== "members" && value !== "admins") {
        return c.json({ error: `${field} must be members or admins` }, 400);
      }
    }
    return commitSpaceUpdate(c, authUser.id, c.req.param("spaceId"), {
      stableId: "space-member-permissions", changes: [body.agentCreation ?? null, body.automationCreation ?? null],
    }, (command) => updateSpaceMemberCreationPolicy(c.env, {
      ...command,
      ...(body.agentCreation !== undefined ? { agentCreation: body.agentCreation as "members" | "admins" } : {}),
      ...(body.automationCreation !== undefined ? { automationCreation: body.automationCreation as "members" | "admins" } : {}),
    }));
  });
}
