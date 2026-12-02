import {
  isActiveWorkingPresenceVerb,
  type FaceOf,
  type WorkingPresenceRecord,
} from "@xmatrix/protocol";
import { isWorkingCursorWaitingOnViewer, resolveWorkingActorDisplayName } from "./working-cursor-state";

export interface MobileRunAgentMeta {
  readonly instanceId: string;
  readonly name: string;
  readonly face?: FaceOf;
  readonly status: string;
  readonly waitingSummary?: string;
  readonly startedAtMs?: number;
}

export interface MobileRunSummary {
  readonly totalActive: number;
  readonly waitingOnViewerCount: number;
  readonly leadRecord: WorkingPresenceRecord;
  readonly leadName: string;
  readonly leadFace?: FaceOf;
  readonly countPillText: string;
  readonly attention: boolean;
}

/**
 * Pure summary for the mobile top Run status bar.
 *
 * Decisions from mobile design v2:
 * - Idle (0 active/waiting runs) returns `null` (0px occupied on screen).
 * - Waiting specifically on the current viewer always wins priority over active working runs
 *   and switches the bar into brass attention tone.
 */
export function summarizeMobileRuns({
  records,
  agents = [],
  currentUserId,
  now = Date.now(),
}: {
  records: readonly WorkingPresenceRecord[];
  agents?: readonly MobileRunAgentMeta[];
  currentUserId?: string | null;
  now?: number;
}): MobileRunSummary | null {
  const metaByInstanceId = new Map<string, MobileRunAgentMeta>();
  for (const agent of agents) {
    metaByInstanceId.set(agent.instanceId, agent);
  }

  const activeByAgentId = new Map<string, WorkingPresenceRecord>();

  for (const record of records) {
    if (record.actor.kind !== "agent") continue;
    if (!isActiveWorkingPresenceVerb(record.verb)) continue;
    activeByAgentId.set(record.actor.id, record);
  }

  // Fallback for busy/waiting channel instances before a working_presence frame arrives.
  for (const agent of agents) {
    if (activeByAgentId.has(agent.instanceId)) continue;
    if (agent.status !== "busy" && agent.status !== "waiting") continue;
    activeByAgentId.set(agent.instanceId, {
      actor: { kind: "agent", id: agent.instanceId, name: agent.name },
      verb: agent.status === "waiting" ? "waiting" : "working",
      ...(agent.waitingSummary ? { object: agent.waitingSummary } : {}),
      since: agent.startedAtMs ?? now,
    });
  }

  if (activeByAgentId.size === 0) return null;

  const active = [...activeByAgentId.values()];
  const waitingOnViewer = active
    .filter((record) => isWorkingCursorWaitingOnViewer(record, currentUserId))
    .sort((a, b) => a.since - b.since);

  const attention = waitingOnViewer.length > 0;
  const leadRecord = attention
    ? waitingOnViewer[0]!
    : [...active].sort((a, b) => b.since - a.since)[0]!;

  const meta = metaByInstanceId.get(leadRecord.actor.id);
  const leadName = resolveWorkingActorDisplayName(leadRecord, () => meta?.name);
  const totalActive = active.length;
  const otherCount = totalActive - waitingOnViewer.length;

  const countPillText = attention
    ? otherCount > 0
      ? `${waitingOnViewer.length} waiting · +${otherCount}`
      : `${waitingOnViewer.length} waiting`
    : `${totalActive} running`;

  return {
    totalActive,
    waitingOnViewerCount: waitingOnViewer.length,
    leadRecord,
    leadName,
    leadFace: meta?.face,
    countPillText,
    attention,
  };
}

/**
 * Formats a concise full timestamp with explicit UTC offset for the mobile tap/long-press
 * provenance row (e.g. `Dec 2, 07:18 UTC+8` or `Dec 1, 23:18 UTC`).
 */
export function formatMobileProvenanceTime(isoTimestamp: string, locale = "en-US"): string {
  const date = new Date(isoTimestamp);
  if (!Number.isFinite(date.getTime())) return isoTimestamp;

  const formatted = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);

  const offsetMinutes = -date.getTimezoneOffset();
  if (offsetMinutes === 0) return `${formatted} UTC`;
  const sign = offsetMinutes > 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  const tz = mins === 0 ? `UTC${sign}${hours}` : `UTC${sign}${hours}:${String(mins).padStart(2, "0")}`;
  return `${formatted} ${tz}`;
}

const MOBILE_RUN_VERB_LABEL: Record<string, string> = {
  editing: "Editing",
  writing: "Writing",
  reading: "Reading",
  thinking: "Thinking",
  idle: "Idle",
};

/**
 * Formats a concise English action phrase (`verb + object`) for the mobile top
 * Run status bar, keeping copy aligned with the English workspace chrome.
 */
export function formatMobileRunAction(
  record: WorkingPresenceRecord,
  currentUserId?: string | null,
): string {
  const detail = record.object?.trim() ?? "";
  const withDetail = (label: string) => (detail ? `${label} · ${detail}` : label);
  if (record.verb === "tool") return detail || "Running tool";
  if (record.verb === "thinking" || record.verb === "idle") return MOBILE_RUN_VERB_LABEL[record.verb]!;
  if (record.verb === "waiting") {
    if (isWorkingCursorWaitingOnViewer(record, currentUserId)) return withDetail("Waiting on you");
    if (record.waitingOn?.kind === "ci") return detail ? `Waiting on ${detail}` : "Waiting on CI";
    if (record.waitingOn?.kind === "agent") return detail ? `Waiting on ${detail}` : "Waiting on agent";
    return withDetail("Waiting");
  }
  return withDetail(MOBILE_RUN_VERB_LABEL[record.verb] ?? "Working");
}
