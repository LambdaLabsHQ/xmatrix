import { readHarnessActionStatus, readRecentHarnessActions } from "@xmatrix/db";
import {
  HARNESS_ACTIONS,
  HUB_ROUTES,
  refusedAgentHarnessMessage,
  validHarnessLoginCode,
  type HarnessAction,
  type HarnessActionStatus,
} from "@xmatrix/protocol";
import type { Hono } from "hono";
import { requireAuth, requireHumanAuth } from "./index-shared";
import {
  isMachineField,
  issueToOnlineDaemon,
  MACHINE_ACTION_DELIVERY,
  readActionBody,
  refuse,
  type MachineActionDelivery,
} from "./machine-action-routes";
import { machineDatabase } from "./machines";
import { hubRouter, ownerUserIdOf, PRIVATE_NO_STORE } from "./route-helpers";
import type { Env } from "./types";

export interface HarnessActionPort extends MachineActionDelivery {
  authenticate: typeof requireAuth;
  status(env: Env, ownerUserId: string, controlId: string): Promise<Record<string, unknown>>;
  recent(env: Env, ownerUserId: string, machineId: string): Promise<HarnessActionStatus[]>;
}

const HARNESS_ACTION_PORT: HarnessActionPort = {
  ...MACHINE_ACTION_DELIVERY,
  authenticate: requireAuth,
  status: async (env, ownerUserId, controlId) => ({
    ...await readHarnessActionStatus(machineDatabase(env), { requestId: crypto.randomUUID(), ownerUserId, controlId }),
  }),
  recent: (env, ownerUserId, machineId) => readRecentHarnessActions(machineDatabase(env), {
    requestId: crypto.randomUUID(), ownerUserId, machineId,
  }),
};

export function registerHarnessActionRoutes(app: Hono<{ Bindings: Env }>, dependencies: Partial<HarnessActionPort> = {}): void {
  const port = { ...HARNESS_ACTION_PORT, ...dependencies };
  const r = hubRouter(app, { errors: "private", headers: PRIVATE_NO_STORE, authenticate: port.authenticate });

  r.post(HUB_ROUTES.machine_harness_actions, { auth: "any", status: 202 }, async ({ c, user: authenticated }) => {
    const run = authenticated.agentRun;
    const body = await readActionBody(c.req.raw, 4_096, "Harness action");
    if (body instanceof Response) return body;
    const machineId = isMachineField(body.machineId) ? body.machineId : undefined;
    const hostId = body.hostId === undefined ? undefined : isMachineField(body.hostId) ? body.hostId : null;
    const presetId = typeof body.presetId === "string" && /^[a-z][a-z0-9-]{0,63}$/u.test(body.presetId) ? body.presetId : undefined;
    const action = (HARNESS_ACTIONS as readonly string[]).includes(body.action as string) ? (body.action as HarnessAction) : undefined;
    const code = body.code === undefined ? undefined : action === "login_finish" && validHarnessLoginCode(body.code) ? body.code.trim() : null;
    if (run && !(action === "refresh" && body.machineId === run.machineId)) {
      return refuse("Harness actions require the Machine's owner", 403);
    }
    const user = run ? { id: run.ownerUserId } : requireHumanAuth(authenticated);
    if (!machineId || hostId === null || !presetId || !action || code === null) return refuse("Invalid harness action request", 400);
    const refusedHarness = refusedAgentHarnessMessage(presetId);
    if (refusedHarness) return refuse(refusedHarness, 400);
    const requestId = `harness:${crypto.randomUUID()}`;
    const refused = await issueToOnlineDaemon(port, c.env, {
      ownerUserId: user.id, machineId, requestId, commandType: "harness_action",
      payload: { type: "machine_harness_action", requestId, presetId, action, ...(code ? { code } : {}) },
    });
    return refused ?? { controlId: requestId, presetId, action, status: "queued" };
  });

  r.get(HUB_ROUTES.machine_harness_actions, {
    auth: { kind: "human", forbidden: "Harness actions require the Machine's owner", headers: PRIVATE_NO_STORE },
  }, async ({ c, user }) => {
    const machineId = c.req.query("machineId");
    if (!isMachineField(machineId)) return refuse("Invalid harness action request", 400);
    return { actions: await port.recent(c.env, user.id, machineId) };
  });

  r.get(`${HUB_ROUTES.machine_harness_actions}/:controlId`, { auth: "any" }, async ({ c, user }) => {
    const controlId = c.req.param("controlId") ?? "";
    if (!/^harness:[0-9a-f-]{36}$/u.test(controlId)) return refuse("Harness action not found", 404);
    const status = await port.status(c.env, ownerUserIdOf(user), controlId);
    return status.status === "missing" ? refuse("Harness action not found", 404) : status;
  });
}
