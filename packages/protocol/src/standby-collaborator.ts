/**
 * Standby-pool collaborator contracts shared across CLI daemon, Hub, and Web.
 *
 * When a person opens a new Flow, the Hub pre-selects a concrete online Agent
 * using the same fast-reply ranking as first-message dispatch, proactively
 * warms a matching standby wrapper slot on that Machine Daemon when needed
 * (zero model tokens), and reports the slot's real readiness to the
 * Collaborators rail.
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

function boundedString(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength) return undefined;
  return trimmed;
}

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

export function parseMachineStandbySlot(value: unknown): MachineStandbySlotSummary | undefined {
  const row = recordOf(value);
  if (!row) return undefined;
  const spaceId = boundedString(row.spaceId, 128);
  const harness = boundedString(row.harness, 64);
  const agentName = boundedString(row.agentName, 128);
  const phase = row.phase === "ready" || row.phase === "warming" ? row.phase : undefined;
  if (!harness || !agentName || !phase) return undefined;
  const agentPresetId = boundedString(row.agentPresetId, 64);
  const model = boundedString(row.model, 160);
  const effort = boundedString(row.effort, 64);
  const startedAt = boundedString(row.startedAt, 64);
  return {
    ...(spaceId ? { spaceId } : {}),
    harness,
    agentName,
    ...(agentPresetId ? { agentPresetId } : {}),
    ...(model ? { model } : {}),
    ...(effort ? { effort } : {}),
    phase,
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
  const row = recordOf(value);
  if (!row) return undefined;
  const ownerUserId = boundedString(row.ownerUserId, 128);
  const machineId = boundedString(row.machineId, 128);
  const harness = boundedString(row.harness, 64);
  if (!ownerUserId || !machineId || !harness) return undefined;
  return { ownerUserId, machineId, harness };
}

export function parseChannelStandbyCollaboratorHint(value: unknown): ChannelStandbyCollaboratorHint | undefined {
  const key = parseStandbyCollaboratorKey(value);
  if (!key) return undefined;
  const row = recordOf(value)!;
  const agentName = boundedString(row.agentName, 128);
  const model = boundedString(row.model, 160);
  const effort = boundedString(row.effort, 64);
  return {
    ...key,
    ...(agentName ? { agentName } : {}),
    ...(model ? { model } : {}),
    ...(effort ? { effort } : {}),
  };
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
