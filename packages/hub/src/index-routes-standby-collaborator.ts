import {
  PostgresRegistrationLaunchRepository,
  PostgresSpacePlacementDirectory,
  buildWarmStandbyCommand,
} from "@xmatrix/db";
import {
  parseMachineStandbySlots,
  parseStandbyCollaboratorKey,
  resolveStandbyCollaboratorState,
  standbyCollaboratorKeyEquals,
  type MachineStandbySlotSummary,
  type SpaceStandbyCollaborator,
  type SpaceStandbyCollaboratorResponse,
} from "@xmatrix/protocol";
import type { Hono } from "hono";
import { rankStandbyCollaborators } from "./registration-launch-choice";
import { relayRuntimeCellsForOwners } from "./relay-authority-locator";
import { hubRouter, PRIVATE_NO_STORE as NO_STORE, readJsonObjectOrNull, type HubContext } from "./route-helpers";
import { runtimePlacement } from "./runtime-repository";
import {
  RELAY_RUNTIME_STANDBY_STATUS_PATH,
  RELAY_RUNTIME_WARM_STANDBY_PATH,
} from "./runtime-transport/relay-runtime-product-paths";
import { getSpace } from "./space-reads";
import type { Env } from "./types";

interface OwnerMachineStandbySnapshot {
  warmCapable: boolean;
  slots: MachineStandbySlotSummary[];
}

async function postOwnerRuntimeCell<T>(env: Env, ownerUserId: string, path: string, payload: unknown): Promise<T | null> {
  const [cell] = relayRuntimeCellsForOwners(env, [ownerUserId]);
  if (!cell) return null;
  try {
    const response = await cell.fetch(new Request(`https://relay-runtime${path}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
    }));
    return response.ok ? ((await response.json<T>().catch(() => null)) as T | null) : null;
  } catch {
    return null;
  }
}

async function readOwnerStandbyStatus(env: Env, ownerUserId: string, machineIds: readonly string[]): Promise<Record<string, OwnerMachineStandbySnapshot>> {
  const body = await postOwnerRuntimeCell<{ machines?: Record<string, { warmCapable?: unknown; slots?: unknown }> }>(
    env, ownerUserId, RELAY_RUNTIME_STANDBY_STATUS_PATH, { ownerUserId, machineIds },
  );
  const result: Record<string, OwnerMachineStandbySnapshot> = {};
  for (const [machineId, entry] of Object.entries(body?.machines ?? {})) {
    result[machineId] = { warmCapable: entry?.warmCapable === true, slots: parseMachineStandbySlots(entry?.slots) };
  }
  return result;
}

export function registerStandbyCollaboratorRoutes(app: Hono<{ Bindings: Env }>): void {
  const r = hubRouter(app, { headers: NO_STORE });
  const path = "/api/spaces/:spaceId/standby-collaborator";
  r.post(`${path}/prepare`, { auth: "human" }, ({ c, user }) => standby(c, user.id, "prepare"));
  r.post(path, { auth: "human" }, ({ c, user }) => standby(c, user.id, "draft"));
}

async function standby(c: HubContext, ownerId: string, mode: "prepare" | "draft") {
  const spaceId = c.req.param("spaceId") ?? "";
  if (!spaceId) return c.json({ collaborator: null, candidates: [] } satisfies SpaceStandbyCollaboratorResponse, 400, NO_STORE);
  await getSpace(c.env, { spaceId, principal: { kind: "user", id: ownerId } });

  const respond = (result: SpaceStandbyCollaboratorResponse = { collaborator: null, candidates: [] }) =>
    mode === "prepare" ? c.body(null, 204, NO_STORE) : result;
  const rawBody = mode === "draft" ? await readJsonObjectOrNull(c) : null;
  const preferred = parseStandbyCollaboratorKey(rawBody?.preferred);
  const shouldWarm = rawBody?.warm !== false;

  const { database, directory } = runtimePlacement(c.env);
  const placement = await new PostgresSpacePlacementDirectory(directory).find(
    { requestId: `standby-placement:${crypto.randomUUID()}`, operation: "standby.placement" }, spaceId,
  );
  if (!placement || placement.state !== "active" || placement.targetShardId !== null || placement.spaceId !== spaceId) return respond();

  const scope = { spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch };
  const offered = await new PostgresRegistrationLaunchRepository(database, directory, scope).standbyCandidates();
  const ranked = rankStandbyCollaborators(offered, Date.now(), mode === "prepare" ? "first" : "all");
  if (ranked.length === 0) return respond();

  const machinesByOwner = new Map<string, Set<string>>();
  for (const entry of ranked) {
    const set = machinesByOwner.get(entry.candidate.key.ownerUserId) ?? new Set<string>();
    set.add(entry.candidate.key.machineId);
    machinesByOwner.set(entry.candidate.key.ownerUserId, set);
  }
  const ownerSnapshots = new Map<string, Record<string, OwnerMachineStandbySnapshot>>();
  await Promise.all([...machinesByOwner.entries()].map(async ([ownerUserId, machineSet]) => {
    ownerSnapshots.set(ownerUserId, await readOwnerStandbyStatus(c.env, ownerUserId, [...machineSet]));
  }));

  const candidates: SpaceStandbyCollaborator[] = ranked.map((entry) => {
    const { ownerUserId, machineId, harness } = entry.candidate.key;
    const machineSnap = ownerSnapshots.get(ownerUserId)?.[machineId];
    const descriptor = {
      spaceId: placement.spaceId, harness, agentName: entry.candidate.displayName || harness,
      ...(entry.model ? { model: entry.model } : {}),
      ...(entry.effort ? { effort: entry.effort } : {}),
    };
    return {
      ownerUserId, machineId, ...descriptor,
      ...(entry.candidate.machineName ? { machineName: entry.candidate.machineName } : {}),
      standbyState: resolveStandbyCollaboratorState(machineSnap?.slots, descriptor),
      warmCapable: machineSnap?.warmCapable === true,
    };
  });

  const chosenIndex = preferred ? Math.max(0, candidates.findIndex((item) => standbyCollaboratorKeyEquals(item, preferred))) : 0;
  const selectedChoice = ranked[chosenIndex]!;
  let collaborator = candidates[chosenIndex]!;
  let warmRequested = false;

  if (shouldWarm && collaborator.warmCapable && collaborator.standbyState === "online") {
    const prepared = await buildWarmStandbyCommand({
      database, directory, placement: scope, requestId: `warm-standby:${crypto.randomUUID()}`,
      key: selectedChoice.candidate.key, prewarmInference: mode === "draft",
      ...(selectedChoice.model ? { model: selectedChoice.model } : {}),
      ...(selectedChoice.preferredModel ? { preferredModel: selectedChoice.preferredModel } : {}),
      ...(selectedChoice.effort ? { effort: selectedChoice.effort } : {}),
      ...(selectedChoice.useRuntimeDefaultModel ? { useRuntimeDefaultModel: true } : {}),
    });
    const { ownerUserId, machineId } = selectedChoice.candidate.key;
    if (prepared) {
      const warmed = await postOwnerRuntimeCell<{ warmed?: unknown }>(c.env, ownerUserId, RELAY_RUNTIME_WARM_STANDBY_PATH, {
        ownerUserId, machineId, hostId: prepared.hostId, command: prepared.command,
      });
      if (warmed?.warmed === true) {
        warmRequested = true;
        collaborator = { ...collaborator, standbyState: "warming" };
        candidates[chosenIndex] = collaborator;
      }
    }
  }

  return respond({ collaborator, candidates, ...(warmRequested ? { warmRequested: true } : {}) });
}
