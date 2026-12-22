import { setupIntentPhase } from "@xmatrix/core-mbt";
import {
  HUB_ROUTES,
  parseHarnessInventory,
  type AgentRegistrationSummary,
  type SetupIntentHarness,
  type SetupIntentStatus,
} from "@xmatrix/protocol";
import type { Hono } from "hono";
import { listAgentRegistrations } from "./agent-registrations";
import { readBearerToken } from "./auth";
import type { SetupIntentRead } from "./device-auth";
import { getDeviceAuthBroker, internalClientHeaders } from "./index-shared";
import { listOwnerMachineDaemons, machineRepository } from "./machines";
import { relayResponse } from "./private-response";
import { hubRouter, PRIVATE_NO_STORE as NO_STORE, readJsonObject, type HubContext } from "./route-helpers";
import { getSpace } from "./space-reads";
import type { Env } from "./types";

async function broker(c: HubContext, action: string, body: Record<string, unknown>, authorization?: string): Promise<Response> {
  return getDeviceAuthBroker(c.env).fetch(new Request(new URL(`/internal/setup-intent/${action}`, c.req.url).toString(), {
    method: "POST",
    headers: internalClientHeaders(c.req.raw, {
      "content-type": "application/json", ...(authorization ? { authorization } : {}),
    }),
    body: JSON.stringify(body),
  }));
}

export function registerSetupIntentRoutes(app: Hono<{ Bindings: Env }>): void {
  const r = hubRouter(app, { headers: NO_STORE });
  const relay = (response: Response) => relayResponse(response, NO_STORE);
  const relayAction = (
    action: "approve" | "decline" | "machine",
    extra?: (c: HubContext) => Promise<{ fields?: Record<string, unknown>; auth?: string }>,
  ) => r.post(`/api/setup-intents/:intentId/${action}`, { auth: "human" }, async ({ c, user: owner }) => {
    const resolved = extra ? await extra(c) : {};
    return relay(await broker(c, action, {
      ownerUserId: owner.id, intentId: c.req.param("intentId"), ...resolved.fields,
    }, resolved.auth));
  });

  r.post(HUB_ROUTES.setup_intents, { auth: "human" }, async ({ c, user: owner }) => {
    const body = await readJsonObject(c);
    if (typeof body.spaceId !== "string" || !body.spaceId) return c.json({ error: "spaceId is required" }, 400);
    await getSpace(c.env, { spaceId: body.spaceId, principal: { kind: "user", id: owner.id } });
    const response = await broker(c, "create", { ownerUserId: owner.id, spaceId: body.spaceId });
    if (!response.ok) return relay(response);
    const { intent } = (await response.json()) as { intent: SetupIntentRead["intent"] };
    return setupIntentStatus(c.env, owner.id, { intent });
  });

  r.get("/api/setup-intents/:intentId", { auth: "human" }, async ({ c, user: owner }) => {
    const response = await broker(c, "read", { ownerUserId: owner.id, intentId: c.req.param("intentId") });
    return response.ok ? setupIntentStatus(c.env, owner.id, (await response.json()) as SetupIntentRead) : relay(response);
  });

  relayAction("approve", async (c) => {
    const authorization = c.req.header("authorization");
    return {
      fields: { userCode: (await readJsonObject(c)).userCode },
      auth: readBearerToken(authorization) ? authorization : undefined,
    };
  });
  relayAction("decline");
  relayAction("machine", async (c) => ({ fields: { machineId: (await readJsonObject(c)).machineId } }));
}

export async function setupIntentStatus(env: Env, ownerUserId: string, read: SetupIntentRead): Promise<SetupIntentStatus> {
  const { intent, terminal } = read;
  const shownTerminal = terminal ? {
    terminal: {
      userCode: terminal.userCode,
      ...(terminal.hostname ? { hostname: terminal.hostname } : {}),
      ...(terminal.platform ? { platform: terminal.platform } : {}),
    },
  } : {};
  const machineId = intent.machineId;
  const [daemons, registeredHarnesses] = machineId
    ? await Promise.all([
        listOwnerMachineDaemons(machineRepository(env), ownerUserId),
        registrationsOnMachine(env, ownerUserId, intent.spaceId, machineId),
      ])
    : [[], []];
  const daemon = machineId ? daemons.find((candidate) => candidate.machineId === machineId) : undefined;
  const inventory = parseHarnessInventory((daemon?.metadata as Record<string, unknown> | undefined)?.harnesses);
  const harnesses: SetupIntentHarness[] | undefined = inventory?.items.map((item) => ({
    id: item.id, installed: item.installed, ...(item.login ? { login: item.login } : {}),
  }));
  return {
    intentId: intent.intentId, spaceId: intent.spaceId, expiresAt: intent.expiresAt,
    phase: setupIntentPhase({
      hasMachine: Boolean(machineId),
      daemonFound: Boolean(daemon),
      hasTerminal: Boolean(terminal),
      terminalApproved: Boolean(terminal?.approved),
    }),
    ...shownTerminal,
    ...(daemon && machineId ? {
      machine: {
        machineId,
        name: String(daemon.machineName || daemon.hostname || daemon.name || "This machine"),
        online: daemon.status !== "offline",
        ...(harnesses ? { harnesses } : {}),
      },
    } : {}),
    registeredHarnesses,
  };
}

async function registrationsOnMachine(env: Env, ownerUserId: string, spaceId: string, machineId: string): Promise<string[]> {
  const harnesses = new Set<string>();
  let cursor: string | null = null;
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
