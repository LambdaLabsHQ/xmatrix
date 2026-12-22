import {
  isLiveAgentStatus,
  plainRecord,
  repoSummonReference,
  type AgentInstanceOfflineReason,
  type AgentStatus,
  type InstanceActivity,
  type InstanceRevision,
  type LiveAgentStatus,
  type LlmUsage,
} from "@xmatrix/protocol";
import type { AgentInstanceRuntimeSession } from "./agent-instance-port";
import {
  agentMessagePresentation,
  sanitizeAgentInstancePresentation,
  type AgentInstancePresentation,
} from "./agent-instance-presentation";
import { agentPresenceCard } from "./agent-instance-live-presentation";
import { tryLoadRuntimePresenceSnapshotEntries } from "./runtime-presence-snapshot";
import {
  agentOptionalLabel,
  isNonNegativeSafeInt,
  isPositiveSafeInt,
  isValidIsoDate,
  omitUndefined,
  trimNonEmpty,
} from "./relay-socket-port-shared";

export const RELAY_RUNTIME_AGENT_PRESENCE_PATH = "/internal/agent-presence";
const MAX_LIVE_AGENT_SESSIONS = 512;

export interface LiveAgentSessionSnapshot {
  ownerUserId: string;
  agentId: string;
  agentName: string;
  runId: string;
  instanceId: string;
  channelId: string;
  channelInstanceId?: string;
  machineId: string;
  hostId: string;
  cwd?: string;
  repository?: string;
  status: LiveAgentStatus;
  machineOffline?: true;
  connectedAt: string;
  lastSeenAt: string;
  presentation?: AgentInstancePresentation;
  revision?: InstanceRevision;
}

export interface LiveAgentMachineRoute {
  ownerUserId: string;
  machineId: string;
  hostId: string;
}

export interface LiveAgentPresentationBinding {
  agentId: string;
  runId: string;
  instanceId: string;
  channelId: string;
}

export type LiveAgentSessionSelection = LiveAgentPresentationBinding | { channelId: string };

export function liveAgentMachineRoute(
  session: Readonly<Pick<AgentInstanceRuntimeSession, "principal" | "run">>,
): LiveAgentMachineRoute {
  return {
    ownerUserId: session.principal.ownerUserId,
    machineId: session.run.machineId,
    hostId: session.run.hostId,
  };
}

export function projectedLiveAgentStatus(
  snapshot: Pick<LiveAgentSessionSnapshot, "status" | "machineOffline">,
): { status: AgentStatus; offlineReason?: AgentInstanceOfflineReason } {
  return snapshot.machineOffline ? { status: "offline", offlineReason: "machine_offline" } : { status: snapshot.status };
}

export function liveAgentSessionSnapshots(
  sessions: Iterable<Readonly<AgentInstanceRuntimeSession>>,
  selection?: LiveAgentSessionSelection,
  machineReachable?: (route: LiveAgentMachineRoute) => boolean,
): LiveAgentSessionSnapshot[] {
  const snapshots: LiveAgentSessionSnapshot[] = [];
  for (const session of sessions) {
    if (snapshots.length >= MAX_LIVE_AGENT_SESSIONS) break;
    if (selection && !sessionSelected(session, selection)) continue;
    const machineOffline = machineReachable !== undefined && !machineReachable(liveAgentMachineRoute(session));
    snapshots.push(omitUndefined({
      ownerUserId: session.principal.ownerUserId,
      agentId: session.principal.agentId,
      agentName: session.principal.agentName,
      runId: session.principal.runId,
      instanceId: session.run.instanceId,
      channelId: session.run.channelId,
      channelInstanceId: session.run.channelInstanceId || undefined,
      machineId: session.run.machineId,
      hostId: session.run.hostId,
      cwd: session.run.cwd || undefined,
      repository: session.run.repository || undefined,
      status: session.run.instanceStatus,
      machineOffline: machineOffline ? (true as const) : undefined,
      connectedAt: session.connectedAt,
      lastSeenAt: session.lastSeenAt,
      presentation: session.presentation ? sanitizeAgentInstancePresentation(session.presentation) : undefined,
      revision: session.run.connectionVersion !== undefined
        ? { version: session.run.connectionVersion, sequence: session.run.presenceSequence ?? 0 }
        : undefined,
    }));
  }
  return snapshots;
}

export function liveAgentSnapshotActivity(
  snapshot: Readonly<Pick<LiveAgentSessionSnapshot, "instanceId" | "channelId" | "revision" | "presentation">>,
): InstanceActivity | undefined {
  if (!snapshot.revision) return undefined;
  const p = snapshot.presentation;
  return omitUndefined({
    instanceId: snapshot.instanceId,
    channelId: snapshot.channelId,
    revision: snapshot.revision,
    activity: p?.activity || undefined,
    intent: p?.intent || undefined,
    files: p?.files,
    runtimeState: p?.runtimeState,
  });
}

function sessionSelected(session: Readonly<AgentInstanceRuntimeSession>, selection: LiveAgentSessionSelection): boolean {
  if (session.run.channelId !== selection.channelId) return false;
  return !("agentId" in selection) || (
    session.principal.agentId === selection.agentId &&
    session.principal.runId === selection.runId &&
    session.run.instanceId === selection.instanceId
  );
}

export async function loadLiveAgentPresenceFromRuntime(
  runtime: { fetch(request: Request): Promise<Response> },
  requestUrl: string,
  selection?: LiveAgentSessionSelection,
  timeoutMs?: number,
): Promise<LiveAgentSessionSnapshot[]> {
  const url = new URL(RELAY_RUNTIME_AGENT_PRESENCE_PATH, requestUrl);
  if (selection && "agentId" in selection) {
    url.searchParams.set("agentId", selection.agentId);
    url.searchParams.set("runId", selection.runId);
    url.searchParams.set("instanceId", selection.instanceId);
  }
  if (selection) url.searchParams.set("channelId", selection.channelId);
  return ((await tryLoadRuntimePresenceSnapshotEntries(runtime, url, timeoutMs)) ?? [])
    .slice(0, MAX_LIVE_AGENT_SESSIONS)
    .flatMap(parseLiveAgentSessionSnapshot);
}

export function liveAgentSnapshotCard(
  snapshot: Readonly<LiveAgentSessionSnapshot>,
  registrationQuota: LlmUsage | undefined,
): ReturnType<typeof agentPresenceCard> {
  const { status, offlineReason } = projectedLiveAgentStatus(snapshot);
  return agentPresenceCard(omitUndefined({
    principal: {
      ownerUserId: snapshot.ownerUserId, agentId: snapshot.agentId, agentName: snapshot.agentName,
      runId: snapshot.runId, channelId: snapshot.channelId,
    },
    run: omitUndefined({
      runId: snapshot.runId, agentId: snapshot.agentId, instanceId: snapshot.instanceId, channelId: snapshot.channelId,
      channelInstanceId: snapshot.channelInstanceId || undefined,
      machineId: snapshot.machineId, hostId: snapshot.hostId,
      cwd: snapshot.cwd || undefined, repository: snapshot.repository || undefined,
      status: "running" as const, instanceStatus: snapshot.status,
    }),
    connectedAt: snapshot.connectedAt,
    lastSeenAt: snapshot.lastSeenAt,
    presentation: snapshot.presentation,
  }), omitUndefined({ status, offlineReason, registrationQuota }));
}

export function agentMessagePresentationForLiveBinding(
  sessions: readonly LiveAgentSessionSnapshot[],
  binding: LiveAgentPresentationBinding,
): Record<string, unknown> | undefined {
  const matches = sessions.filter((session) =>
    session.agentId === binding.agentId &&
    session.runId === binding.runId &&
    session.instanceId === binding.instanceId &&
    session.channelId === binding.channelId);
  return matches.length === 1 ? agentMessagePresentationForLiveSnapshot(matches[0]!) : undefined;
}

export function agentMessagePresentationForLiveSnapshot(session: Readonly<LiveAgentSessionSnapshot>): Record<string, unknown> {
  const instanceLabel = agentOptionalLabel(session.agentName, session.channelInstanceId);
  return {
    ...omitUndefined({
      identityId: session.agentId,
      kind: "agent",
      agentId: session.agentId,
      label: instanceLabel,
      name: session.agentName,
      agentName: session.agentName,
      userId: session.ownerUserId,
      instanceId: session.instanceId,
      channelInstanceId: session.channelInstanceId || undefined,
      instanceLabel: session.channelInstanceId ? instanceLabel : undefined,
      workspace: session.presentation?.workspace || undefined,
      workspaceName: session.presentation?.workspaceName || undefined,
    }),
    ...agentMessagePresentation(session.presentation),
  };
}

function parseLiveAgentSessionSnapshot(value: unknown): LiveAgentSessionSnapshot[] {
  const rec = plainRecord(value);
  if (!rec) return [];
  const ownerUserId = trimNonEmpty(rec.ownerUserId, 200);
  const agentId = trimNonEmpty(rec.agentId, 200);
  const agentName = trimNonEmpty(rec.agentName, 128);
  const runId = trimNonEmpty(rec.runId, 200);
  const instanceId = trimNonEmpty(rec.instanceId, 200);
  const channelId = trimNonEmpty(rec.channelId, 180);
  const machineId = trimNonEmpty(rec.machineId, 200);
  const connectedAt = trimNonEmpty(rec.connectedAt, 64);
  const lastSeenAt = trimNonEmpty(rec.lastSeenAt, 64);
  const status = isLiveAgentStatus(rec.status) ? rec.status : undefined;
  if (!ownerUserId || !agentId || !agentName || !runId || !instanceId || !channelId || !machineId ||
      !connectedAt || !isValidIsoDate(connectedAt) || !lastSeenAt || !isValidIsoDate(lastSeenAt) || !status) {
    return [];
  }
  const presentation = rec.presentation === undefined ? undefined : sanitizeAgentInstancePresentation(rec.presentation);
  if (rec.presentation !== undefined && !presentation) return [];
  const repositoryText = trimNonEmpty(rec.repository, 2_048);
  const revRecord = plainRecord(rec.revision);
  return [omitUndefined({
    ownerUserId,
    agentId,
    agentName,
    runId,
    instanceId,
    channelId,
    channelInstanceId: trimNonEmpty(rec.channelInstanceId, 32),
    machineId,
    hostId: trimNonEmpty(rec.hostname ?? rec.hostId, 160) || "",
    cwd: trimNonEmpty(rec.cwd, 2_048),
    repository: repositoryText ? repoSummonReference(repositoryText) : undefined,
    status,
    machineOffline: rec.machineOffline === true ? (true as const) : undefined,
    connectedAt,
    lastSeenAt,
    presentation,
    revision: revRecord && isPositiveSafeInt(revRecord.version) && isNonNegativeSafeInt(revRecord.sequence)
      ? { version: revRecord.version, sequence: revRecord.sequence }
      : undefined,
  })];
}
