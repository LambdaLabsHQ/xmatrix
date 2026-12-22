import { decodeRecord, oneOf, trimmedStr } from "./codec.js";

/**
 * Standby-pool collaborator contracts shared across CLI daemon, Hub, and Web.
 *
 * Space entry can prepare the first-ranked online Agent's process without
 * inference. A new Flow rechecks the ranked candidates and live readiness,
 * and may warm its selected Agent on demand.
 */

/** Daemon capability: accepts `machine_warm_standby` and reports `machine_standby_status`. */
export const MACHINE_WARM_STANDBY_CAPABILITY = "machine_warm_standby_v1";

/** Upper bound on standby slots accepted on one daemon socket or hibernation attachment. */
export const MACHINE_STANDBY_SLOTS_MAX = 8;

/** Idle lifetime of a daemon standby slot (`STANDBY_SLOT_IDLE_LIMIT` = 30 min). */
export const MACHINE_STANDBY_SLOT_TTL_MS = 30 * 60 * 1000;

export type MachineStandbySlotPhase = "warming" | "ready";

export interface MachineStandbySlotSummary {
  spaceId?: string;
  harness: string;
  agentName: string;
  agentPresetId?: string;
  model?: string;
  effort?: string;
  phase: MachineStandbySlotPhase;
  startedAt?: string;
}

export type StandbyCollaboratorState = "ready" | "warming" | "online";

export interface StandbyCollaboratorKey {
  ownerUserId: string;
  machineId: string;
  harness: string;
}

export interface SpaceStandbyCollaborator {
  ownerUserId: string;
  machineId: string;
  machineName?: string;
  harness: string;
  agentName: string;
  model?: string;
  effort?: string;
  standbyState: StandbyCollaboratorState;
  warmCapable: boolean;
}

export interface SpaceStandbyCollaboratorRequest {
  preferred?: StandbyCollaboratorKey | null;
  warm?: boolean;
}

export interface SpaceStandbyCollaboratorResponse {
  collaborator: SpaceStandbyCollaborator | null;
  candidates: SpaceStandbyCollaborator[];
  warmRequested?: boolean;
}

/**
 * Stored in `channel.metadata.standbyCollaborator` when creating a new Flow so
 * the first unmentioned message routes to the exact pre-warmed Agent displayed
 * in the Collaborators panel (falling back seamlessly if it went offline).
 */
export interface ChannelStandbyCollaboratorHint {
  ownerUserId: string;
  machineId: string;
  harness: string;
  agentName?: string;
  model?: string;
  effort?: string;
}

const cleanOpt = (max: number) => trimmedStr(max);

export function parseMachineStandbySlot(value: unknown): MachineStandbySlotSummary | undefined {
  const row = decodeRecord(value, {
    harness: trimmedStr(64),
    agentName: trimmedStr(128),
    phase: oneOf(["ready", "warming"] as const),
  });
  if (!row) return undefined;
  const raw = value as Record<string, unknown>;
  const spaceId = cleanOpt(128)(raw.spaceId);
  const agentPresetId = cleanOpt(64)(raw.agentPresetId);
  const model = cleanOpt(160)(raw.model);
  const effort = cleanOpt(64)(raw.effort);
  const startedAt = cleanOpt(64)(raw.startedAt);
  return {
    ...(spaceId ? { spaceId } : {}),
    ...row,
    ...(agentPresetId ? { agentPresetId } : {}),
    ...(model ? { model } : {}),
    ...(effort ? { effort } : {}),
    ...(startedAt ? { startedAt } : {}),
  };
}

export function parseMachineStandbySlots(value: unknown): MachineStandbySlotSummary[] {
  if (!Array.isArray(value)) return [];
  const slots: MachineStandbySlotSummary[] = [];
  for (const item of value) {
    if (slots.length >= MACHINE_STANDBY_SLOTS_MAX) break;
    const parsed = parseMachineStandbySlot(item);
    if (parsed) slots.push(parsed);
  }
  return slots;
}

export function parseStandbyCollaboratorKey(value: unknown): StandbyCollaboratorKey | undefined {
  return decodeRecord(value, {
    ownerUserId: trimmedStr(128),
    machineId: trimmedStr(128),
    harness: trimmedStr(64),
  });
}

export function parseChannelStandbyCollaboratorHint(value: unknown): ChannelStandbyCollaboratorHint | undefined {
  const key = parseStandbyCollaboratorKey(value);
  if (!key) return undefined;
  const raw = value as Record<string, unknown>;
  const agentName = cleanOpt(128)(raw.agentName);
  const model = cleanOpt(160)(raw.model);
  const effort = cleanOpt(64)(raw.effort);
  return { ...key, ...(agentName ? { agentName } : {}), ...(model ? { model } : {}), ...(effort ? { effort } : {}) };
}

export function standbyCollaboratorKeyEquals(
  a: StandbyCollaboratorKey | null | undefined,
  b: StandbyCollaboratorKey | null | undefined,
): boolean {
  return Boolean(
    a && b
    && a.ownerUserId === b.ownerUserId
    && a.machineId === b.machineId
    && a.harness === b.harness,
  );
}

function parseSlotStartedAtMs(startedAt: string | undefined): number | undefined {
  if (!startedAt) return undefined;
  if (/^\d{10,16}$/u.test(startedAt)) {
    const parsed = Number(startedAt);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  const parsed = Date.parse(startedAt);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * Whether a live daemon standby slot can serve a candidate's fresh managed
 * launch. Enforces exact Space scope, freshness within the 30-minute idle TTL,
 * harness and agent name, plus model/effort for Claude slots.
 */
export function standbySlotMatchesCandidate(
  slot: MachineStandbySlotSummary,
  candidate: { spaceId?: string; harness: string; agentName: string; model?: string; effort?: string },
  now = Date.now(),
): boolean {
  if (candidate.spaceId && slot.spaceId !== candidate.spaceId) return false;
  const startedAtMs = parseSlotStartedAtMs(slot.startedAt);
  if (startedAtMs !== undefined && now - startedAtMs >= MACHINE_STANDBY_SLOT_TTL_MS) return false;
  const slotHarness = (slot.agentPresetId || slot.harness).toLowerCase();
  const candidateHarness = candidate.harness.toLowerCase();
  if (slotHarness !== candidateHarness && slot.harness.toLowerCase() !== candidateHarness) return false;
  if (slot.agentName.toLowerCase() !== candidate.agentName.toLowerCase()) return false;
  if (slotHarness === "claude") {
    if ((slot.model ?? "") !== (candidate.model ?? "")) return false;
    if ((slot.effort ?? "") !== (candidate.effort ?? "")) return false;
  }
  return true;
}

export function resolveStandbyCollaboratorState(
  slots: readonly MachineStandbySlotSummary[] | undefined,
  candidate: { spaceId?: string; harness: string; agentName: string; model?: string; effort?: string },
  now = Date.now(),
): StandbyCollaboratorState {
  if (!slots || slots.length === 0) return "online";
  let warming = false;
  for (const slot of slots) {
    if (!standbySlotMatchesCandidate(slot, candidate, now)) continue;
    if (slot.phase === "ready") return "ready";
    warming = true;
  }
  return warming ? "warming" : "online";
}
