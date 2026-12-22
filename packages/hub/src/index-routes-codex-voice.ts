import { readCodexVoiceActionStatus } from "@xmatrix/db";
import {
  HUB_ROUTES,
  MACHINE_CODEX_VOICE_CAPABILITY,
  isCodexVoiceRequestId,
  machineNetworkObservation,
  parseCodexVoicePreference,
  parseCodexVoiceRequest,
  parseHarnessInventory,
  type CodexVoiceActionStatus,
  type CodexVoiceAvailability,
  type CodexVoiceCandidate,
  type CodexVoicePreference,
  type SerializedMachineDaemon,
} from "@xmatrix/protocol";
import type { Hono } from "hono";
import { readCodexVoicePreference, writeCodexVoicePreference } from "./codex-voice-preference";
import { requireAuth } from "./index-shared";
import {
  MACHINE_ACTION_DELIVERY,
  isMachineField,
  issueToOnlineDaemon,
  readActionBody,
  refuse,
  type MachineActionDelivery,
} from "./machine-action-routes";
import { machineDatabase } from "./machines";
import { hubRouter, plainObject, PRIVATE_NO_STORE, trimmedString } from "./route-helpers";
import { listSpaces } from "./space-reads";
import type { Env } from "./types";

const HUMAN_ONLY = "Codex voice requires a signed-in Space member";
const ACCOUNT_NOT_FOUND = "Account not found";
const SPACE_FORBIDDEN = "You do not have access to this Space";
const NOT_FOUND = "Codex voice action not found";
const MAX_ACTION_BODY_BYTES = 160_000;
const MAX_PREFERENCE_BODY_BYTES = 4_096;

export interface CodexVoicePort extends MachineActionDelivery {
  authenticate: typeof requireAuth;
  isSpaceMember(env: Env, userId: string, spaceId: string): Promise<boolean>;
  status(env: Env, ownerUserId: string, controlId: string): Promise<CodexVoiceActionStatus | { status: "missing" }>;
  readPreference(env: Env, userId: string): Promise<CodexVoicePreference | null>;
  writePreference(env: Env, userId: string, voice: string | null): Promise<boolean>;
}

const CODEX_VOICE_PORT: CodexVoicePort = {
  ...MACHINE_ACTION_DELIVERY,
  authenticate: requireAuth,
  isSpaceMember: async (env, userId, spaceId) => (await listSpaces(env, { kind: "user", id: userId })).some((s) => s.id === spaceId),
  status: (env, ownerUserId, controlId) => readCodexVoiceActionStatus(machineDatabase(env), { requestId: crypto.randomUUID(), ownerUserId, controlId }),
  readPreference: readCodexVoicePreference,
  writePreference: writeCodexVoicePreference,
};

interface DaemonWithVoiceFields extends SerializedMachineDaemon {
  capabilities?: unknown;
  machineName?: string;
}

const daemonDisplayName = (d: DaemonWithVoiceFields) => trimmedString(d.machineName) ?? trimmedString(d.hostname) ?? d.name;
const daemonHasVoiceCapability = (d: DaemonWithVoiceFields) => Array.isArray(d.capabilities) && d.capabilities.includes(MACHINE_CODEX_VOICE_CAPABILITY);
const seenAtMillis = (d: DaemonWithVoiceFields) => {
  const parsed = Date.parse(d.lastSeenAt ?? "");
  return Number.isFinite(parsed) ? parsed : 0;
};

function daemonCodexState(daemon: DaemonWithVoiceFields): { installed: boolean; login?: string } {
  const codex = parseHarnessInventory(plainObject(daemon.metadata)?.harnesses)?.items.find((item) => item.id === "codex");
  return codex ? { installed: codex.installed, login: codex.login } : { installed: false };
}

function daemonCodexVoiceHealth(daemon: DaemonWithVoiceFields, now: number) {
  const resources = plainObject(plainObject(daemon.metadata)?.machineResources);
  const codexNet = machineNetworkObservation(resources?.network, now)?.harnesses?.codex;
  if (trimmedString(daemon.unansweredSince) || trimmedString(daemon.codexVoiceFailedAt)) {
    return { tier: 2 as const, reliability: 0, latencyMs: Number.POSITIVE_INFINITY };
  }
  if (!codexNet) return { tier: 1 as const, reliability: 0.5, latencyMs: Number.POSITIVE_INFINITY };
  if (codexNet.failures >= codexNet.attempts) return { tier: 2 as const, reliability: 0, latencyMs: Number.POSITIVE_INFINITY };
  return {
    tier: 0 as const,
    reliability: 1 - codexNet.failures / codexNet.attempts,
    latencyMs: codexNet.latencyP95Ms ?? codexNet.latencyMedianMs ?? Number.POSITIVE_INFINITY,
  };
}

function compareVoiceReadyDaemons(a: DaemonWithVoiceFields, b: DaemonWithVoiceFields, now: number): number {
  const signDiff = (daemonCodexState(a).login === "signed_in" ? 0 : 1) - (daemonCodexState(b).login === "signed_in" ? 0 : 1);
  if (signDiff !== 0) return signDiff;
  const hA = daemonCodexVoiceHealth(a, now);
  const hB = daemonCodexVoiceHealth(b, now);
  return (hA.tier - hB.tier) || (hB.reliability - hA.reliability) || (hA.latencyMs - hB.latencyMs) || (seenAtMillis(b) - seenAtMillis(a));
}

export function selectOwnerCodexVoiceAvailability(
  daemons: readonly SerializedMachineDaemon[],
  requestedMachineId?: string,
  now = Date.now(),
): CodexVoiceAvailability {
  const sorted = [...(daemons as readonly DaemonWithVoiceFields[])]
    .filter((d) => typeof d.machineId === "string" && d.machineId.length > 0 && (!requestedMachineId || d.machineId === requestedMachineId))
    .sort((a, b) => seenAtMillis(b) - seenAtMillis(a));

  const readyDaemons = sorted
    .filter((d) => {
      const codex = daemonCodexState(d);
      return d.status === "online" && codex.installed && codex.login !== "signed_out" && daemonHasVoiceCapability(d);
    })
    .sort((a, b) => compareVoiceReadyDaemons(a, b, now));

  const seenMachines = new Set<string>();
  const candidates: CodexVoiceCandidate[] = [];
  for (const daemon of readyDaemons) {
    if (!daemon.machineId || seenMachines.has(daemon.machineId)) continue;
    seenMachines.add(daemon.machineId);
    candidates.push({ machineId: daemon.machineId, machineName: daemonDisplayName(daemon), daemonId: daemon.id });
  }
  const primary = candidates[0];
  if (primary) {
    return {
      available: true, machineId: primary.machineId, machineName: primary.machineName, daemonId: primary.daemonId,
      ...(candidates.length > 1 ? { candidates } : {}),
    };
  }

  const unavailableChecks: Array<{
    match: (d: DaemonWithVoiceFields, codex: { installed: boolean; login?: string }) => boolean;
    reason: "daemon_upgrade_required" | "codex_not_signed_in" | "codex_machine_offline";
    message: (name: string) => string;
  }> = [
    {
      match: (d, c) => d.status === "online" && c.installed && c.login !== "signed_out" && !daemonHasVoiceCapability(d),
      reason: "daemon_upgrade_required", message: (name) => `Update xMatrix CLI on ${name} to enable Codex Voice.`,
    },
    {
      match: (d, c) => d.status === "online" && c.installed && c.login === "signed_out",
      reason: "codex_not_signed_in", message: (name) => `Sign in to Codex on ${name} to use Voice in this Space.`,
    },
    {
      match: (d, c) => d.status !== "online" && c.installed,
      reason: "codex_machine_offline", message: (name) => `${name} is offline. Bring a machine with Codex online to use Voice.`,
    },
  ];
  for (const check of unavailableChecks) {
    const hit = sorted.find((d) => check.match(d, daemonCodexState(d)));
    if (hit) {
      const name = daemonDisplayName(hit);
      return { available: false, reason: check.reason, machineName: name, message: check.message(name) };
    }
  }
  return { available: false, reason: "no_codex_machine", message: "Connect your own online machine with Codex signed in to use Voice in this Space." };
}

export function registerCodexVoiceRoutes(app: Hono<{ Bindings: Env }>, dependencies: Partial<CodexVoicePort> = {}): void {
  const port = { ...CODEX_VOICE_PORT, ...dependencies };
  const humanAuth = { kind: "human", forbidden: HUMAN_ONLY, headers: PRIVATE_NO_STORE } as const;
  const routes = hubRouter(app, { errors: "private", headers: PRIVATE_NO_STORE, authenticate: port.authenticate });
  const requireMember = async (env: Env, userId: string, spaceId: string) =>
    (!spaceId || !(await port.isSpaceMember(env, userId, spaceId))) ? refuse(SPACE_FORBIDDEN, 403) : undefined;

  routes.get(HUB_ROUTES.me_codex_voice, { auth: humanAuth }, async ({ c, user }) =>
    (await port.readPreference(c.env, user.id)) ?? refuse(ACCOUNT_NOT_FOUND, 404));

  routes.put(HUB_ROUTES.me_codex_voice, { auth: humanAuth }, async ({ c, user }) => {
    const body = await readActionBody(c.req.raw, MAX_PREFERENCE_BODY_BYTES, "Codex voice preference");
    if (body instanceof Response) return body;
    let parsed: CodexVoicePreference;
    try { parsed = parseCodexVoicePreference(body); }
    catch (error) { return refuse(error instanceof Error ? error.message : "Invalid Codex voice preference", 400); }
    return (await port.writePreference(c.env, user.id, parsed.voice)) ? parsed : refuse(ACCOUNT_NOT_FOUND, 404);
  });

  routes.get("/api/spaces/:spaceId/voice/codex/status", { auth: humanAuth }, async ({ c, user }) => {
    const denied = await requireMember(c.env, user.id, c.req.param("spaceId") ?? "");
    return denied ?? selectOwnerCodexVoiceAvailability(await port.daemons(c.env, user.id));
  });

  routes.post("/api/spaces/:spaceId/voice/codex/actions", { auth: humanAuth, status: 202 }, async ({ c, user }) => {
    const denied = await requireMember(c.env, user.id, c.req.param("spaceId") ?? "");
    if (denied) return denied;
    const body = await readActionBody(c.req.raw, MAX_ACTION_BODY_BYTES, "Codex voice");
    if (body instanceof Response) return body;
    const requestedMachineId = body.machineId === undefined ? undefined : isMachineField(body.machineId) ? body.machineId : null;
    if (requestedMachineId === null) return refuse("Invalid machineId", 400);
    const requestId = `voice:${crypto.randomUUID()}`;
    let parsed;
    try { parsed = parseCodexVoiceRequest({ ...body, requestId }); }
    catch (error) { return refuse(error instanceof Error ? error.message : "Invalid Codex voice request", 400); }
    const daemons = await port.daemons(c.env, user.id);
    const availability = selectOwnerCodexVoiceAvailability(daemons, requestedMachineId);
    if (!availability.available) {
      return Response.json(
        { error: availability.message, reason: availability.reason, ...(availability.machineName ? { machineName: availability.machineName } : {}) },
        { status: 409, headers: PRIVATE_NO_STORE },
      );
    }
    const refused = await issueToOnlineDaemon(port, c.env, {
      ownerUserId: user.id, machineId: availability.machineId, requestId,
      commandType: "codex_voice", payload: { type: "machine_codex_voice", ...parsed }, daemons,
    });
    if (refused) return refused;
    return {
      controlId: requestId, sessionId: parsed.sessionId, action: parsed.action,
      machineId: availability.machineId, machineName: availability.machineName, status: "queued",
    };
  });

  routes.get("/api/spaces/:spaceId/voice/codex/actions/:controlId", { auth: humanAuth }, async ({ c, user }) => {
    const denied = await requireMember(c.env, user.id, c.req.param("spaceId") ?? "");
    if (denied) return denied;
    const controlId = c.req.param("controlId") ?? "";
    if (!isCodexVoiceRequestId(controlId)) return refuse(NOT_FOUND, 404);
    const actionStatus = await port.status(c.env, user.id, controlId);
    return actionStatus.status === "missing" ? refuse(NOT_FOUND, 404) : actionStatus;
  });
}
