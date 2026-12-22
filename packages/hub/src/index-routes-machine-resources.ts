import {
  maintainMachineResourceHistory,
  parseMachineResourceHistoryRange,
  pruneMachineTurnTimings,
  readMachineResourceHistory,
  recordMachineTurnTiming,
  type AuthorityDatabase,
} from "@xmatrix/db";
import { HUB_ROUTES, parseMachineTurnTiming, utf8ByteLength } from "@xmatrix/protocol";
import type { Hono } from "hono";
import type { requireAuth } from "./index-shared";
import { machineDatabase } from "./machines";
import { hubRouter, PRIVATE_NO_STORE } from "./route-helpers";
import { runtimeRepository } from "./runtime-repository";
import type { Env } from "./types";

const TURN_TIMING_MAX_AGE_MS = 86_400_000;
const TURN_TIMING_CLOCK_SKEW_MS = 5 * 60_000;
const MAINTENANCE_MINUTE = 7;

type RunRegistration = { ownerUserId: string; machineId: string; harness: string };

export function registerMachineResourceRoutes(app: Hono<{ Bindings: Env }>, dependencies: {
  authenticate?: typeof requireAuth;
  database?: AuthorityDatabase;
  now?: () => number;
  registration?: (env: Env, run: { channelId: string; runId: string }) => Promise<RunRegistration | undefined>;
} = {}): void {
  const r = hubRouter(app, { errors: "private", headers: PRIVATE_NO_STORE, authenticate: dependencies.authenticate });

  r.get("/api/machines/:machineId/resource-history", {
    auth: { kind: "human", forbidden: "Reading Machine load history requires its owner", headers: PRIVATE_NO_STORE },
  }, ({ c, user }) => readMachineResourceHistory(machineDatabase(c.env, dependencies.database), {
    requestId: crypto.randomUUID(), ownerUserId: user.id, machineId: c.req.param("machineId"),
    range: parseMachineResourceHistoryRange(c.req.query("range")),
    ...(dependencies.now ? { now: dependencies.now() } : {}),
  }));

  r.post(HUB_ROUTES.agent_run_turn_timing, {
    auth: { kind: "agent", forbidden: "Only an Agent Run reports its turn timing", headers: PRIVATE_NO_STORE },
  }, async ({ c, run }) => {
    const body = await c.req.text();
    let reported: unknown;
    try { reported = utf8ByteLength(body) <= 2048 ? JSON.parse(body) : undefined; } catch { reported = undefined; }
    const timing = parseMachineTurnTiming(reported);
    const now = dependencies.now?.() ?? Date.now();
    if (!timing || timing.startedAtMillis < now - TURN_TIMING_MAX_AGE_MS || timing.startedAtMillis + timing.turnMs > now + TURN_TIMING_CLOCK_SKEW_MS) {
      return c.json({ error: "Invalid turn timing", code: "invalid_turn_timing" }, 400, PRIVATE_NO_STORE);
    }
    const requestId = crypto.randomUUID();
    const registration = await (dependencies.registration?.(c.env, run)
      ?? runtimeRepository(c.env).readRunRegistration({ requestId, channelId: run.channelId, runId: run.runId }));
    if (!registration) return c.json({ error: "Run registration not found" }, 404, PRIVATE_NO_STORE);
    return recordMachineTurnTiming(machineDatabase(c.env, dependencies.database), {
      requestId, ownerUserId: registration.ownerUserId, machineId: registration.machineId, harness: registration.harness, timing,
    });
  });
}

export async function maintainMachineResourceHistoryOnSchedule(env: Env, scheduledTime: number, database?: AuthorityDatabase): Promise<void> {
  if (new Date(scheduledTime).getUTCMinutes() !== MAINTENANCE_MINUTE) return;
  const db = machineDatabase(env, database);
  await maintainMachineResourceHistory(db, { requestId: `machine-resource-history:${scheduledTime}`, now: scheduledTime });
  await pruneMachineTurnTimings(db, { requestId: `machine-turn-timings:${scheduledTime}`, now: scheduledTime });
}
