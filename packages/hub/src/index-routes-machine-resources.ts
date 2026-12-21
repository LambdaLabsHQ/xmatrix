import type { Hono } from "hono";
import { maintainMachineResourceHistory, parseMachineResourceHistoryRange, pruneMachineTurnTimings,
  readMachineResourceHistory, recordMachineTurnTiming, type AuthorityDatabase } from "@xmatrix/db";
import { HUB_ROUTES, parseMachineTurnTiming, utf8ByteLength } from "@xmatrix/protocol";
import type { Env } from "./types";
import { privateRouteResponse } from "./private-route-response";
import { requireAuth, requireHumanAuth } from "./index-shared";
import { machineDatabase } from "./machines";
import { runtimeRepository } from "./runtime-repository";

const NO_STORE = { "cache-control": "private, no-store" };
/** A turn that started longer ago, or ends later than the Hub's clock allows, is not recorded. */
const TURN_TIMING_MAX_AGE_MS = 86_400_000;
const TURN_TIMING_CLOCK_SKEW_MS = 5 * 60_000;

type RunRegistration = { ownerUserId: string; machineId: string; harness: string };

/** The owner reads one of their Machines' load over a range; an Agent Run is refused. */
export function registerMachineResourceRoutes(app: Hono<{ Bindings: Env }>, dependencies: {
  authenticate?: typeof requireAuth; database?: AuthorityDatabase; now?: () => number;
  registration?: (env: Env, run: { channelId: string; runId: string }) => Promise<RunRegistration | undefined>;
} = {}): void {
  const authenticate = dependencies.authenticate ?? requireAuth;
  app.get("/api/machines/:machineId/resource-history", (c) => privateRouteResponse(c, async () => {
    const authenticated = await authenticate(c.req.raw, c.env);
    if (authenticated.agentRun) {
      return Response.json({ error: "Reading Machine load history requires its owner" }, { status: 403, headers: NO_STORE });
    }
    const user = requireHumanAuth(authenticated);
    const range = parseMachineResourceHistoryRange(c.req.query("range"));
    return Response.json(await readMachineResourceHistory(machineDatabase(c.env, dependencies.database), {
      requestId: crypto.randomUUID(), ownerUserId: user.id, machineId: c.req.param("machineId") ?? "", range,
      ...(dependencies.now ? { now: dependencies.now() } : {}),
    }), { headers: NO_STORE });
  }));
  // A Run reports how long one of its turns took. Whose Machine and which
  // harness it ran on are read from the Run's registration, never from the report.
  app.post(HUB_ROUTES.agent_run_turn_timing, (c) => privateRouteResponse(c, async () => {
    const run = (await authenticate(c.req.raw, c.env)).agentRun;
    if (!run) return Response.json({ error: "Only an Agent Run reports its turn timing" }, { status: 403, headers: NO_STORE });
    const body = await c.req.text();
    let reported: unknown;
    try { reported = utf8ByteLength(body) <= 2048 ? JSON.parse(body) : undefined; } catch { reported = undefined; }
    const timing = parseMachineTurnTiming(reported), now = dependencies.now?.() ?? Date.now();
    if (!timing || timing.startedAtMillis < now - TURN_TIMING_MAX_AGE_MS ||
      timing.startedAtMillis + timing.turnMs > now + TURN_TIMING_CLOCK_SKEW_MS) {
      return Response.json({ error: "Invalid turn timing", code: "invalid_turn_timing" }, { status: 400, headers: NO_STORE });
    }
    const requestId = crypto.randomUUID();
    const registration = await (dependencies.registration?.(c.env, run) ?? runtimeRepository(c.env).readRunRegistration({
      requestId, channelId: run.channelId, runId: run.runId }));
    if (!registration) return Response.json({ error: "Run registration not found" }, { status: 404, headers: NO_STORE });
    return Response.json(await recordMachineTurnTiming(machineDatabase(c.env, dependencies.database), { requestId,
      ownerUserId: registration.ownerUserId, machineId: registration.machineId, harness: registration.harness, timing,
    }), { headers: NO_STORE });
  }));
}

/** The minute of each hour when the scheduled tick rolls up and prunes load history. */
const MAINTENANCE_MINUTE = 7;

/** Called on every scheduled tick; does its work once an hour. */
export async function maintainMachineResourceHistoryOnSchedule(env: Env, scheduledTime: number,
  database?: AuthorityDatabase): Promise<void> {
  if (new Date(scheduledTime).getUTCMinutes() !== MAINTENANCE_MINUTE) return;
  await maintainMachineResourceHistory(machineDatabase(env, database), {
    requestId: `machine-resource-history:${scheduledTime}`, now: scheduledTime,
  });
  await pruneMachineTurnTimings(machineDatabase(env, database), {
    requestId: `machine-turn-timings:${scheduledTime}`, now: scheduledTime,
  });
}
