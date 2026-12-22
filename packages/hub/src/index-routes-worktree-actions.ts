import { readLatestWorktreeListing, readWorktreeActionStatus } from "@xmatrix/db";
import { HUB_ROUTES, parseWorktreeActionRequest, type WorktreeActionRequest, type WorktreeActionStatus } from "@xmatrix/protocol";
import type { Hono } from "hono";
import { hubRouter, PRIVATE_NO_STORE } from "./route-helpers";
import type { Env } from "./types";
import { requireAuth } from "./index-shared";
import { machineDatabase } from "./machines";
import * as machineActions from "./machine-action-routes";

const OWNER_ONLY = "Worktree management requires the Machine's owner";
const INVALID = "Invalid worktree action request";

export interface WorktreeActionPort extends machineActions.MachineActionDelivery {
  authenticate: typeof requireAuth;
  status(env: Env, ownerUserId: string, controlId: string): Promise<Record<string, unknown>>;
  latest(env: Env, ownerUserId: string, machineId: string): Promise<WorktreeActionStatus | undefined>;
}

const WORKTREE_ACTION_PORT: WorktreeActionPort = {
  ...machineActions.MACHINE_ACTION_DELIVERY,
  authenticate: requireAuth,
  status: async (env, ownerUserId, controlId) => ({
    ...await readWorktreeActionStatus(machineDatabase(env), { requestId: crypto.randomUUID(), ownerUserId, controlId }),
  }),
  latest: (env, ownerUserId, machineId) => readLatestWorktreeListing(machineDatabase(env), {
    requestId: crypto.randomUUID(), ownerUserId, machineId,
  }),
};

export function registerWorktreeActionRoutes(app: Hono<{ Bindings: Env }>, dependencies: Partial<WorktreeActionPort> = {}): void {
  const port = { ...WORKTREE_ACTION_PORT, ...dependencies };
  const ownerAuth = { kind: "human", forbidden: OWNER_ONLY, headers: PRIVATE_NO_STORE } as const;
  const r = hubRouter(app, { errors: "private", headers: PRIVATE_NO_STORE, authenticate: port.authenticate });

  r.post(HUB_ROUTES.machine_worktree_actions, { auth: ownerAuth, status: 202 }, async ({ c, user }) => {
    const body = await machineActions.readActionBody(c.req.raw, 512_000, "Worktree action");
    if (body instanceof Response) return body;
    const requestId = `worktree:${crypto.randomUUID()}`;
    let request: WorktreeActionRequest;
    try { request = parseWorktreeActionRequest({ requestId, action: body.action, paths: body.paths }); }
    catch { return machineActions.refuse(INVALID, 400); }
    if (!machineActions.isMachineField(body.machineId)) return machineActions.refuse(INVALID, 400);
    const refused = await machineActions.issueToOnlineDaemon(port, c.env, {
      ownerUserId: user.id, machineId: body.machineId, requestId, commandType: "worktree_action",
      payload: { type: "machine_worktree_action", requestId, action: request.action, ...(request.paths ? { paths: request.paths } : {}) },
    });
    return refused ?? { controlId: requestId, action: request.action, status: "queued" };
  });

  r.get(HUB_ROUTES.machine_worktree_actions, { auth: ownerAuth }, async ({ c, user }) => {
    const machineId = c.req.query("machineId");
    if (!machineActions.isMachineField(machineId)) return machineActions.refuse(INVALID, 400);
    return { listing: (await port.latest(c.env, user.id, machineId)) ?? null };
  });

  r.get(`${HUB_ROUTES.machine_worktree_actions}/:controlId`, { auth: ownerAuth }, async ({ c, user }) => {
    const controlId = c.req.param("controlId") ?? "";
    if (!/^worktree:[0-9a-f-]{36}$/u.test(controlId)) return machineActions.refuse("Worktree action not found", 404);
    const status = await port.status(c.env, user.id, controlId);
    return status.status === "missing" ? machineActions.refuse("Worktree action not found", 404) : status;
  });
}
