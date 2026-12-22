import type { Context, Hono } from "hono";
import { setupIntentPhase } from "@xmatrix/core-mbt";
import {
  HUB_ROUTES, parseHarnessInventory, type AgentRegistrationSummary, type SetupIntentHarness, type SetupIntentStatus,
} from "@xmatrix/protocol";
import type { Env } from "./types";
import type { SetupIntentRead } from "./device-auth";
import { readBearerToken } from "./auth";
import { getDeviceAuthBroker, internalClientHeaders } from "./index-shared";
import { relayResponse } from "./private-response";
import { hubRouter, PRIVATE_NO_STORE as NO_STORE, readJsonObject } from "./route-helpers";
import { listAgentRegistrations } from "./agent-registrations";
import { listOwnerMachineDaemons, machineRepository } from "./machines";
import { getSpace } from "./space-reads";

/**
 * Connecting a machine from the Web (docs/design/onboarding-connect-machine.md).
 * The broker keeps the intent and its terminal; this route adds what the
 * Machine and the Space say, so the page reads one derived status.
 */
export function registerSetupIntentRoutes(app: Hono<{ Bindings: Env }>): void {
  const r = hubRouter(app, { headers: NO_STORE });
  const relay = (response: Response) => relayResponse(response, NO_STORE);

  r.post(HUB_ROUTES.setup_intents, { auth: "human" }, async ({ c, user: owner }) => {
    const body = await readJsonObject(c);
    if (typeof body.spaceId !== "string" || !body.spaceId) return c.json({ error: "spaceId is required" }, 400);
    // Membership only: adding an Agent later is decided by the Space's own policy.
    await getSpace(c.env, { spaceId: body.spaceId, principal: { kind: "user", id: owner.id } });
    const response = await broker(c, "create", { ownerUserId: owner.id, spaceId: body.spaceId });
    if (!response.ok) return relay(response);
    const { intent } = await response.json() as { intent: SetupIntentRead["intent"] };
    return setupIntentStatus(c.env, owner.id, { intent });
  });

  r.get("/api/setup-intents/:intentId", { auth: "human" }, async ({ c, user: owner }) => {
    const response = await broker(c, "read", { ownerUserId: owner.id, intentId: c.req.param("intentId") });
    if (!response.ok) return relay(response);
    return setupIntentStatus(c.env, owner.id, await response.json() as SetupIntentRead);
  });

  r.post("/api/setup-intents/:intentId/approve", { auth: "human" }, async ({ c, user: owner }) => {
    const authorization = c.req.header("authorization");
    const body = await readJsonObject(c);
    return relay(await broker(c, "approve", {
      ownerUserId: owner.id, intentId: c.req.param("intentId"), userCode: body.userCode,
    }, readBearerToken(authorization) ? authorization : undefined));
  });

  r.post("/api/setup-intents/:intentId/decline", { auth: "human" }, async ({ c, user: owner }) =>
    relay(await broker(c, "decline", { ownerUserId: owner.id, intentId: c.req.param("intentId") })));

  /* The terminal, now signed in as the owner, says which Machine it became. */
  r.post("/api/setup-intents/:intentId/machine", { auth: "human" }, async ({ c, user: owner }) => {
    const body = await readJsonObject(c);
    return relay(await broker(c, "machine", {
      ownerUserId: owner.id, intentId: c.req.param("intentId"), machineId: body.machineId,
    }));
  });
}

async function broker(c: Context<{ Bindings: Env }>, action: string, body: Record<string, unknown>,
  authorization?: string): Promise<Response> {
  const internalUrl = new URL(`/internal/setup-intent/${action}`, c.req.url);
  return getDeviceAuthBroker(c.env).fetch(new Request(internalUrl.toString(), {
    method: "POST",
    headers: internalClientHeaders(c.req.raw, {
      "content-type": "application/json", ...(authorization ? { authorization } : {}),
    }),
    body: JSON.stringify(body),
  }));
}

/** What the page shows, from the broker's read plus the Machine and the Space. */
export async function setupIntentStatus(env: Env, ownerUserId: string, read: SetupIntentRead): Promise<SetupIntentStatus> {
  const { intent, terminal } = read;
  const base = { intentId: intent.intentId, spaceId: intent.spaceId, expiresAt: intent.expiresAt };
  const shownTerminal = terminal ? {
    terminal: {
      userCode: terminal.userCode,
      ...(terminal.hostname ? { hostname: terminal.hostname } : {}),
      ...(terminal.platform ? { platform: terminal.platform } : {}),
    },
  } : {};
  if (!intent.machineId) {
    const phase = setupIntentPhase({
      hasMachine: false,
      daemonFound: false,
      hasTerminal: Boolean(terminal),
      terminalApproved: Boolean(terminal?.approved),
    });
    return { ...base, phase, ...shownTerminal, registeredHarnesses: [] };
  }
  const machineId = intent.machineId;
  const [daemons, registrations] = await Promise.all([
    listOwnerMachineDaemons(machineRepository(env), ownerUserId),
    registrationsOnMachine(env, ownerUserId, intent.spaceId, machineId),
  ]);
  const daemon = daemons.find((candidate) => candidate.machineId === machineId);
  const inventory = parseHarnessInventory((daemon?.metadata as Record<string, unknown> | undefined)?.harnesses);
  const harnesses: SetupIntentHarness[] | undefined = inventory?.items.map((item) => ({
    id: item.id, installed: item.installed, ...(item.login ? { login: item.login } : {}),
  }));
  return {
    ...base,
    phase: setupIntentPhase({
      hasMachine: true,
      daemonFound: Boolean(daemon),
      hasTerminal: Boolean(terminal),
      terminalApproved: Boolean(terminal?.approved),
    }),
    ...shownTerminal,
    ...(daemon ? {
      machine: {
        machineId,
        name: String(daemon.machineName || daemon.hostname || daemon.name || "This machine"),
        online: daemon.status !== "offline",
        ...(harnesses ? { harnesses } : {}),
      },
    } : {}),
    registeredHarnesses: registrations,
  };
}

async function registrationsOnMachine(env: Env, ownerUserId: string, spaceId: string, machineId: string): Promise<string[]> {
  const harnesses = new Set<string>();
  let cursor: string | null = null;
  // Bounded: one owner's registrations on one Machine in one Space.
  for (let page = 0; page < 5; page += 1) {
    const result = await listAgentRegistrations(env, { actorUserId: ownerUserId, spaceId, cursor, limit: 200 });
    for (const registration of result.registrations as AgentRegistrationSummary[]) {
      if (registration.key.machineId === machineId && registration.key.ownerUserId === ownerUserId) {
        harnesses.add(registration.key.harness);
      }
    }
    cursor = result.cursor ?? null;
    if (!cursor) break;
  }
  return [...harnesses].sort();
}
