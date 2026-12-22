import { failMachineCliUpdateCheck, requestMachineCliUpdateCheck, type MachineCliUpdateCheckDecision } from "@xmatrix/db";
import { HUB_ROUTES, type MachineCliUpdateCheckResponse, type MachineCliUpdateStatus } from "@xmatrix/protocol";
import type { Hono } from "hono";
import { requireAuth } from "./index-shared";
import { isMachineField, readActionBody, refuse } from "./machine-action-routes";
import { machineDatabase } from "./machines";
import { relayRuntimeCellsForOwners } from "./relay-authority-locator";
import { hubRouter, PRIVATE_NO_STORE } from "./route-helpers";
import { RELAY_RUNTIME_CLI_UPDATE_CHECK_PATH } from "./runtime-transport/relay-runtime-product-paths";
import type { Env } from "./types";

export interface CliUpdateCheckPort {
  authenticate: typeof requireAuth;
  decide(env: Env, input: { requestId: string; ownerUserId: string; machineId: string; at: string }): Promise<MachineCliUpdateCheckDecision>;
  ask(env: Env, input: { ownerUserId: string; machineId: string; hostId: string; requestId: string }): Promise<boolean>;
  fail(env: Env, input: { requestId: string; daemonId: string; requestedAt: string; error: string }): Promise<MachineCliUpdateStatus>;
}

const CLI_UPDATE_CHECK_PORT: CliUpdateCheckPort = {
  authenticate: requireAuth,
  decide: (env, input) => requestMachineCliUpdateCheck(machineDatabase(env), input),
  ask: async (env, input) => {
    const [cell] = relayRuntimeCellsForOwners(env, [input.ownerUserId]);
    if (!cell) throw new Error("No Runtime cell holds this owner's Machines");
    const response = await cell.fetch(new Request(`https://relay-runtime${RELAY_RUNTIME_CLI_UPDATE_CHECK_PATH}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input),
    }));
    const body = await response.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));
    if (!response.ok || typeof body.asked !== "boolean") {
      throw new Error(`Runtime cell answered the CLI update check with ${response.status}`);
    }
    return body.asked;
  },
  fail: (env, input) => failMachineCliUpdateCheck(machineDatabase(env), input),
};

export function registerCliUpdateCheckRoutes(app: Hono<{ Bindings: Env }>, dependencies: Partial<CliUpdateCheckPort> = {}): void {
  const port = { ...CLI_UPDATE_CHECK_PORT, ...dependencies };
  const r = hubRouter(app, { errors: "private", headers: PRIVATE_NO_STORE, authenticate: port.authenticate });

  r.post(HUB_ROUTES.machine_cli_update_check, {
    auth: { kind: "human", forbidden: "CLI update checks require the Machine's owner", headers: PRIVATE_NO_STORE },
  }, async ({ c, user }) => {
    const body = await readActionBody(c.req.raw, 1_024, "CLI update check");
    if (body instanceof Response) return body;
    if (!isMachineField(body.machineId)) return refuse("Invalid CLI update check request", 400);
    const requestId = `cli-update:${crypto.randomUUID()}`;
    const decision = await port.decide(c.env, {
      requestId, ownerUserId: user.id, machineId: body.machineId, at: new Date().toISOString(),
    });
    if (decision.outcome === "conflict") return refuse("The Machine has conflicting active daemons", 409);
    if (decision.outcome !== "checking") return decision satisfies MachineCliUpdateCheckResponse;
    const { route, ...answer } = decision;
    if (!route || await port.ask(c.env, { ownerUserId: user.id, machineId: body.machineId, hostId: route.hostId, requestId })) {
      return answer satisfies MachineCliUpdateCheckResponse;
    }
    const cliUpdate = await port.fail(c.env, {
      requestId, daemonId: route.daemonId, requestedAt: answer.cliUpdate.at,
      error: "The daemon was not connected to xMatrix to take the check. It is asked again once it is back online.",
    });
    return { outcome: "offline", ...(answer.daemonVersion ? { daemonVersion: answer.daemonVersion } : {}), cliUpdate } satisfies MachineCliUpdateCheckResponse;
  });
}
