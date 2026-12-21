import type { Hono } from "hono";
import { readCodexVoiceActionStatus } from "@xmatrix/db";
import {
  HUB_ROUTES,
  isCodexVoiceRequestId,
  MACHINE_CODEX_VOICE_CAPABILITY,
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
import { readCodexVoicePreference, writeCodexVoicePreference } from "./codex-voice-preference";
import { requireAuth } from "./index-shared";
import {
  isMachineField,
  issueToOnlineDaemon,
  MACHINE_ACTION_DELIVERY,
  NO_STORE,
  readActionBody,
  refuse,
  signedInHuman,
  type MachineActionDelivery,
} from "./machine-action-routes";
import { machineDatabase } from "./machines";
import { privateRouteResponse } from "./private-route-response";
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
  isSpaceMember: async (env, userId, spaceId) => {
    const memberSpaces = await listSpaces(env, { kind: "user", id: userId });
    return memberSpaces.some((space) => space.id === spaceId);
  },
  status: (env, ownerUserId, controlId) => readCodexVoiceActionStatus(machineDatabase(env), {
    requestId: crypto.randomUUID(),
    ownerUserId,
    controlId,
  }),
  readPreference: readCodexVoicePreference,
  writePreference: writeCodexVoicePreference,
};

interface DaemonWithVoiceFields extends SerializedMachineDaemon {
  capabilities?: unknown;
  machineName?: string;
}

function daemonDisplayName(daemon: DaemonWithVoiceFields): string {
  const machineName = typeof daemon.machineName === "string" && daemon.machineName.trim()
    ? daemon.machineName.trim()
    : undefined;
  const hostname = typeof daemon.hostname === "string" && daemon.hostname.trim()
    ? daemon.hostname.trim()
    : undefined;
  return machineName ?? hostname ?? daemon.name;
}

function daemonHasVoiceCapability(daemon: DaemonWithVoiceFields): boolean {
  return Array.isArray(daemon.capabilities) && daemon.capabilities.includes(MACHINE_CODEX_VOICE_CAPABILITY);
}

function daemonCodexState(daemon: DaemonWithVoiceFields): { installed: boolean; login?: string } {
  const metadata = daemon.metadata && typeof daemon.metadata === "object"
    ? daemon.metadata as Record<string, unknown>
    : undefined;
  const inventory = parseHarnessInventory(metadata?.harnesses);
  const codex = inventory?.items.find((item) => item.id === "codex");
  if (!codex) return { installed: false };
  return { installed: codex.installed, login: codex.login };
}

function seenAtMillis(daemon: DaemonWithVoiceFields): number {
  const parsed = Date.parse(daemon.lastSeenAt ?? "");
  return Number.isFinite(parsed) ? parsed : 0;
}

interface CodexVoiceHealthScore {
  /** 0 = verified reachable to Codex, 1 = unmeasured, 2 = unanswered or 100% Codex probe failure. */
  tier: 0 | 1 | 2;
  reliability: number;
  latencyMs: number;
}

function daemonCodexVoiceHealth(daemon: DaemonWithVoiceFields, now: number): CodexVoiceHealthScore {
  const unanswered = typeof daemon.unansweredSince === "string" && daemon.unansweredSince.trim().length > 0;
  const recentVoiceFailure = typeof daemon.codexVoiceFailedAt === "string" && daemon.codexVoiceFailedAt.trim().length > 0;
  const metadata = daemon.metadata && typeof daemon.metadata === "object"
    ? daemon.metadata as Record<string, unknown>
    : undefined;
  const resources = metadata?.machineResources && typeof metadata.machineResources === "object"
    ? metadata.machineResources as Record<string, unknown>
    : undefined;
  const network = machineNetworkObservation(resources?.network, now);
  const codexNet = network?.harnesses?.codex;

  if (unanswered || recentVoiceFailure) {
    return { tier: 2, reliability: 0, latencyMs: Number.POSITIVE_INFINITY };
  }
  if (!codexNet) {
    return { tier: 1, reliability: 0.5, latencyMs: Number.POSITIVE_INFINITY };
  }
  const reliability = 1 - codexNet.failures / codexNet.attempts;
  if (codexNet.failures >= codexNet.attempts) {
    return { tier: 2, reliability: 0, latencyMs: Number.POSITIVE_INFINITY };
  }
  const latencyMs = codexNet.latencyP95Ms ?? codexNet.latencyMedianMs ?? Number.POSITIVE_INFINITY;
  return { tier: 0, reliability, latencyMs };
}

function compareVoiceReadyDaemons(a: DaemonWithVoiceFields, b: DaemonWithVoiceFields, now: number): number {
  const aSignedIn = daemonCodexState(a).login === "signed_in" ? 0 : 1;
  const bSignedIn = daemonCodexState(b).login === "signed_in" ? 0 : 1;
  if (aSignedIn !== bSignedIn) return aSignedIn - bSignedIn;

  const healthA = daemonCodexVoiceHealth(a, now);
  const healthB = daemonCodexVoiceHealth(b, now);
  if (healthA.tier !== healthB.tier) return healthA.tier - healthB.tier;
  if (healthA.reliability !== healthB.reliability) return healthB.reliability - healthA.reliability;
  if (healthA.latencyMs !== healthB.latencyMs) return healthA.latencyMs - healthB.latencyMs;

  return seenAtMillis(b) - seenAtMillis(a);
}

/**
 * Selects the caller's own best online Machine running Codex for voice.
 * Only the caller's own machines are considered so one member never draws
 * against another member's Codex subscription. Prefers machines whose Codex
 * endpoint is observed reachable and responsive over unreachable or silent ones.
 */
export function selectOwnerCodexVoiceAvailability(
  daemons: readonly SerializedMachineDaemon[],
  requestedMachineId?: string,
  now = Date.now(),
): CodexVoiceAvailability {
  const list = (daemons as readonly DaemonWithVoiceFields[]).filter((daemon) =>
    typeof daemon.machineId === "string" && daemon.machineId.length > 0 &&
    (!requestedMachineId || daemon.machineId === requestedMachineId),
  );
  const sorted = [...list].sort((a, b) => seenAtMillis(b) - seenAtMillis(a));

  const readyDaemons = sorted
    .filter((daemon) => {
      const codex = daemonCodexState(daemon);
      return (
        daemon.status === "online" &&
        codex.installed &&
        codex.login !== "signed_out" &&
        daemonHasVoiceCapability(daemon)
      );
    })
    .sort((a, b) => compareVoiceReadyDaemons(a, b, now));

  const seenMachines = new Set<string>();
  const candidates: CodexVoiceCandidate[] = [];
  for (const daemon of readyDaemons) {
    if (!daemon.machineId || seenMachines.has(daemon.machineId)) continue;
    seenMachines.add(daemon.machineId);
    candidates.push({
      machineId: daemon.machineId,
      machineName: daemonDisplayName(daemon),
      daemonId: daemon.id,
    });
  }
  const primary = candidates[0];
  if (primary) {
    return {
      available: true,
      machineId: primary.machineId,
      machineName: primary.machineName,
      daemonId: primary.daemonId,
      ...(candidates.length > 1 ? { candidates } : {}),
    };
  }

  const needsDaemonUpgrade = sorted.find((daemon) => {
    const codex = daemonCodexState(daemon);
    return daemon.status === "online" && codex.installed && codex.login !== "signed_out" && !daemonHasVoiceCapability(daemon);
  });
  if (needsDaemonUpgrade) {
    const name = daemonDisplayName(needsDaemonUpgrade);
    return {
      available: false,
      reason: "daemon_upgrade_required",
      machineName: name,
      message: `Update xMatrix CLI on ${name} to enable Codex Voice.`,
    };
  }

  const signedOut = sorted.find((daemon) => {
    const codex = daemonCodexState(daemon);
    return daemon.status === "online" && codex.installed && codex.login === "signed_out";
  });
  if (signedOut) {
    const name = daemonDisplayName(signedOut);
    return {
      available: false,
      reason: "codex_not_signed_in",
      machineName: name,
      message: `Sign in to Codex on ${name} to use Voice in this Space.`,
    };
  }

  const offlineCodex = sorted.find((daemon) => daemon.status !== "online" && daemonCodexState(daemon).installed);
  if (offlineCodex) {
    const name = daemonDisplayName(offlineCodex);
    return {
      available: false,
      reason: "codex_machine_offline",
      machineName: name,
      message: `${name} is offline. Bring a machine with Codex online to use Voice.`,
    };
  }

  return {
    available: false,
    reason: "no_codex_machine",
    message: "Connect your own online machine with Codex signed in to use Voice in this Space.",
  };
}

async function authorizeSpaceMember(
  request: Request,
  env: Env,
  spaceId: string,
  port: CodexVoicePort,
): Promise<{ id: string } | Response> {
  const user = await signedInHuman(port.authenticate, request, env);
  if (!user) return refuse(HUMAN_ONLY, 403);
  if (!spaceId || !(await port.isSpaceMember(env, user.id, spaceId))) {
    return refuse(SPACE_FORBIDDEN, 403);
  }
  return user;
}

export function registerCodexVoiceRoutes(
  app: Hono<{ Bindings: Env }>,
  dependencies: Partial<CodexVoicePort> = {},
): void {
  const port = { ...CODEX_VOICE_PORT, ...dependencies };

  app.get(HUB_ROUTES.me_codex_voice, (c) => privateRouteResponse(c, async () => {
    const user = await signedInHuman(port.authenticate, c.req.raw, c.env);
    if (!user) return refuse(HUMAN_ONLY, 403);
    const preference = await port.readPreference(c.env, user.id);
    if (!preference) return refuse(ACCOUNT_NOT_FOUND, 404);
    return Response.json(preference, { headers: NO_STORE });
  }));

  app.put(HUB_ROUTES.me_codex_voice, (c) => privateRouteResponse(c, async () => {
    const user = await signedInHuman(port.authenticate, c.req.raw, c.env);
    if (!user) return refuse(HUMAN_ONLY, 403);
    const body = await readActionBody(c.req.raw, MAX_PREFERENCE_BODY_BYTES, "Codex voice preference");
    if (body instanceof Response) return body;
    let parsed: CodexVoicePreference;
    try {
      parsed = parseCodexVoicePreference(body);
    } catch (error) {
      return refuse(error instanceof Error ? error.message : "Invalid Codex voice preference", 400);
    }
    const updated = await port.writePreference(c.env, user.id, parsed.voice);
    if (!updated) return refuse(ACCOUNT_NOT_FOUND, 404);
    return Response.json(parsed, { headers: NO_STORE });
  }));

  app.get("/api/spaces/:spaceId/voice/codex/status", (c) => privateRouteResponse(c, async () => {
    const member = await authorizeSpaceMember(c.req.raw, c.env, c.req.param("spaceId") ?? "", port);
    if (member instanceof Response) return member;
    const daemons = await port.daemons(c.env, member.id);
    return Response.json(selectOwnerCodexVoiceAvailability(daemons), { headers: NO_STORE });
  }));

  app.post("/api/spaces/:spaceId/voice/codex/actions", (c) => privateRouteResponse(c, async () => {
    const member = await authorizeSpaceMember(c.req.raw, c.env, c.req.param("spaceId") ?? "", port);
    if (member instanceof Response) return member;
    const body = await readActionBody(c.req.raw, MAX_ACTION_BODY_BYTES, "Codex voice");
    if (body instanceof Response) return body;

    const requestedMachineId = body.machineId === undefined
      ? undefined
      : isMachineField(body.machineId)
        ? body.machineId
        : null;
    if (requestedMachineId === null) {
      return refuse("Invalid machineId", 400);
    }

    const requestId = `voice:${crypto.randomUUID()}`;
    let parsed;
    try {
      parsed = parseCodexVoiceRequest({ ...body, requestId });
    } catch (error) {
      return refuse(error instanceof Error ? error.message : "Invalid Codex voice request", 400);
    }

    const daemons = await port.daemons(c.env, member.id);
    const availability = selectOwnerCodexVoiceAvailability(daemons, requestedMachineId);
    if (!availability.available) {
      return Response.json(
        { error: availability.message, reason: availability.reason, ...(availability.machineName ? { machineName: availability.machineName } : {}) },
        { status: 409, headers: NO_STORE },
      );
    }

    const refused = await issueToOnlineDaemon(port, c.env, {
      ownerUserId: member.id,
      machineId: availability.machineId,
      requestId,
      commandType: "codex_voice",
      payload: { type: "machine_codex_voice", ...parsed },
      daemons,
    });
    if (refused) return refused;

    return Response.json(
      {
        controlId: requestId,
        sessionId: parsed.sessionId,
        action: parsed.action,
        machineId: availability.machineId,
        machineName: availability.machineName,
        status: "queued",
      },
      { status: 202, headers: NO_STORE },
    );
  }));

  app.get("/api/spaces/:spaceId/voice/codex/actions/:controlId", (c) => privateRouteResponse(c, async () => {
    const member = await authorizeSpaceMember(c.req.raw, c.env, c.req.param("spaceId") ?? "", port);
    if (member instanceof Response) return member;
    const controlId = c.req.param("controlId") ?? "";
    if (!isCodexVoiceRequestId(controlId)) return refuse(NOT_FOUND, 404);
    const actionStatus = await port.status(c.env, member.id, controlId);
    if (actionStatus.status === "missing") return refuse(NOT_FOUND, 404);
    return Response.json(actionStatus, { headers: NO_STORE });
  }));
}
