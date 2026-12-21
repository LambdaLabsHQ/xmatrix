import type { Context, Hono } from "hono";
import {
  buildWarmStandbyCommand,
  PostgresRegistrationLaunchRepository,
  PostgresSpacePlacementDirectory,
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
import { jsonErrors, requireAuth, requireHumanAuth } from "./index-shared";
import { rankStandbyCollaborators } from "./registration-launch-choice";
import { relayRuntimeCellsForOwners } from "./relay-authority-locator";
import { runtimePlacement } from "./runtime-repository";
import {
  RELAY_RUNTIME_STANDBY_STATUS_PATH,
  RELAY_RUNTIME_WARM_STANDBY_PATH,
} from "./runtime-transport/relay-runtime-product-paths";
import { getSpace } from "./space-reads";
import type { Env } from "./types";

const NO_STORE = { "cache-control": "private, no-store" };

interface OwnerMachineStandbySnapshot {
  warmCapable: boolean;
  slots: MachineStandbySlotSummary[];
}

async function readOwnerStandbyStatus(
  env: Env,
  ownerUserId: string,
  machineIds: readonly string[],
): Promise<Record<string, OwnerMachineStandbySnapshot>> {
  const [cell] = relayRuntimeCellsForOwners(env, [ownerUserId]);
  if (!cell) return {};
  try {
    const response = await cell.fetch(new Request(`https://relay-runtime${RELAY_RUNTIME_STANDBY_STATUS_PATH}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ownerUserId, machineIds }),
    }));
    if (!response.ok) return {};
    const body = await response.json<{ machines?: Record<string, { warmCapable?: unknown; slots?: unknown }> }>()
      .catch(() => ({} as { machines?: Record<string, { warmCapable?: unknown; slots?: unknown }> }));
    const result: Record<string, OwnerMachineStandbySnapshot> = {};
    for (const [machineId, entry] of Object.entries(body.machines ?? {})) {
      result[machineId] = {
        warmCapable: entry?.warmCapable === true,
        slots: parseMachineStandbySlots(entry?.slots),
      };
    }
    return result;
  } catch {
    return {};
  }
}

async function pushWarmStandby(
  env: Env,
  input: {
    ownerUserId: string;
    machineId: string;
    hostId: string;
    command: import("@xmatrix/protocol/connections/machine-daemon").MachineDaemonWarmStandbyCommand;
  },
): Promise<boolean> {
  const [cell] = relayRuntimeCellsForOwners(env, [input.ownerUserId]);
  if (!cell) return false;
  try {
    const response = await cell.fetch(new Request(`https://relay-runtime${RELAY_RUNTIME_WARM_STANDBY_PATH}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }));
    if (!response.ok) return false;
    const body = await response.json<{ warmed?: unknown }>().catch(() => ({} as { warmed?: unknown }));
    return body.warmed === true;
  } catch {
    return false;
  }
}

/** A separate endpoint keeps Space entry process-only even against an older
 * Hub, where a draft request defaults to authorizing a static model turn. */
export function registerStandbyCollaboratorRoutes(app: Hono<{ Bindings: Env }>): void {
  const path = "/api/spaces/:spaceId/standby-collaborator";
  app.post(`${path}/prepare`, (c) => standby(c, "prepare"));
  app.post(path, (c) => standby(c, "draft"));
}

function standby(c: Context<{ Bindings: Env }>, mode: "prepare" | "draft") {
  return jsonErrors(c, async () => {
    const owner = requireHumanAuth(await requireAuth(c.req.raw, c.env));
    const spaceId = c.req.param("spaceId") ?? "";
    if (!spaceId) {
      return c.json({ collaborator: null, candidates: [] } satisfies SpaceStandbyCollaboratorResponse, 400, NO_STORE);
    }
    const principal = { kind: "user" as const, id: owner.id };
    await getSpace(c.env, { spaceId, principal });

    const respond = (result: SpaceStandbyCollaboratorResponse = { collaborator: null, candidates: [] }) =>
      mode === "prepare" ? c.body(null, 204, NO_STORE) : c.json(result, 200, NO_STORE);
    const rawBody = mode === "draft"
      ? await c.req.json<{ preferred?: unknown; warm?: unknown }>().catch(() => null)
      : null;
    const preferred = parseStandbyCollaboratorKey(rawBody?.preferred);
    const shouldWarm = rawBody?.warm !== false;

    const { database, directory } = runtimePlacement(c.env);
    const placement = await new PostgresSpacePlacementDirectory(directory).find(
      { requestId: `standby-placement:${crypto.randomUUID()}`, operation: "standby.placement" },
      spaceId,
    );
    if (!placement || placement.state !== "active" || placement.targetShardId !== null || placement.spaceId !== spaceId) {
      return respond();
    }

    const repository = new PostgresRegistrationLaunchRepository(database, directory, {
      spaceId: placement.spaceId,
      shardId: placement.shardId,
      placementEpoch: placement.placementEpoch,
    });
    const offered = await repository.standbyCandidates();
    // A background hint needs only the default's daemon, never the entire fleet.
    const ranked = rankStandbyCollaborators(offered, Date.now(), mode === "prepare" ? "first" : "all");
    if (ranked.length === 0) {
      return respond();
    }

    const machinesByOwner = new Map<string, Set<string>>();
    for (const entry of ranked) {
      const set = machinesByOwner.get(entry.candidate.key.ownerUserId) ?? new Set<string>();
      set.add(entry.candidate.key.machineId);
      machinesByOwner.set(entry.candidate.key.ownerUserId, set);
    }
    const ownerSnapshots = new Map<string, Record<string, OwnerMachineStandbySnapshot>>();
    await Promise.all(
      [...machinesByOwner.entries()].map(async ([ownerUserId, machineSet]) => {
        ownerSnapshots.set(ownerUserId, await readOwnerStandbyStatus(c.env, ownerUserId, [...machineSet]));
      }),
    );

    const candidates: SpaceStandbyCollaborator[] = ranked.map((entry) => {
      const { ownerUserId, machineId, harness } = entry.candidate.key;
      const agentName = entry.candidate.displayName || harness;
      const machineSnap = ownerSnapshots.get(ownerUserId)?.[machineId];
      const descriptor = {
        spaceId: placement.spaceId,
        harness,
        agentName,
        ...(entry.model ? { model: entry.model } : {}),
        ...(entry.effort ? { effort: entry.effort } : {}),
      };
      return {
        ownerUserId,
        machineId,
        ...(entry.candidate.machineName ? { machineName: entry.candidate.machineName } : {}),
        ...descriptor,
        standbyState: resolveStandbyCollaboratorState(machineSnap?.slots, descriptor),
        warmCapable: machineSnap?.warmCapable === true,
      };
    });

    const chosenIndex = preferred
      ? Math.max(0, candidates.findIndex((item) => standbyCollaboratorKeyEquals(item, preferred)))
      : 0;
    const selectedChoice = ranked[chosenIndex]!;
    let collaborator = candidates[chosenIndex]!;
    let warmRequested = false;

    if (shouldWarm && collaborator.warmCapable && collaborator.standbyState === "online") {
      const prepared = await buildWarmStandbyCommand({
        database,
        directory,
        placement: {
          spaceId: placement.spaceId,
          shardId: placement.shardId,
          placementEpoch: placement.placementEpoch,
        },
        requestId: `warm-standby:${crypto.randomUUID()}`,
        key: selectedChoice.candidate.key,
        prewarmInference: mode === "draft",
        ...(selectedChoice.model ? { model: selectedChoice.model } : {}),
        ...(selectedChoice.preferredModel ? { preferredModel: selectedChoice.preferredModel } : {}),
        ...(selectedChoice.effort ? { effort: selectedChoice.effort } : {}),
        ...(selectedChoice.useRuntimeDefaultModel ? { useRuntimeDefaultModel: true } : {}),
      });
      if (prepared) {
        warmRequested = await pushWarmStandby(c.env, {
          ownerUserId: selectedChoice.candidate.key.ownerUserId,
          machineId: selectedChoice.candidate.key.machineId,
          hostId: prepared.hostId,
          command: prepared.command,
        });
        if (warmRequested) {
          collaborator = { ...collaborator, standbyState: "warming" };
          candidates[chosenIndex] = collaborator;
        }
      }
    }

    return respond({ collaborator, candidates, ...(warmRequested ? { warmRequested: true } : {}) });
  });
}
