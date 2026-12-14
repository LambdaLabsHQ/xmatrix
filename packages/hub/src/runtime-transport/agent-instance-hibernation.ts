import type { LiveAgentStatus } from "@xmatrix/protocol";
import { inferClientReleaseChannel, isLiveAgentStatus, normalizeClientPlatform } from "@xmatrix/protocol";
import type { AgentInstanceRuntimeSession } from "./agent-instance-port";
import {
  hibernationBoundedJson,
  hibernationClientVersions,
  hibernationBoundedString,
  hibernationHasExactKeys,
  hibernationHasOnlyKeys,
  hibernationRecord,
  hibernationValidDate,
  hibernationValidExpiry,
  nextRuntimeHibernationExpiry,
} from "./hibernation-bounds";
import {
  compactAgentInstancePresentationForHibernation,
  sanitizeAgentInstancePresentation,
} from "./agent-instance-presentation";

export interface AgentInstanceHibernationAttachment {
  version: 1;
  domain: "agent_instance";
  expiresAt: string;
  session: AgentInstanceRuntimeSession;
}

export function serializeAgentInstanceHibernationAttachment(
  session: Readonly<AgentInstanceRuntimeSession>,
): AgentInstanceHibernationAttachment {
  const expiresAt = nextRuntimeHibernationExpiry();
  const parseSession = (candidate: Readonly<AgentInstanceRuntimeSession>) =>
    parseAgentInstanceHibernationAttachment({
      version: 1,
      domain: "agent_instance",
      expiresAt,
      session: candidate,
    });
  const full = parseSession(session);
  if (full) return full;
  const baseSession: AgentInstanceRuntimeSession = {
    principal: session.principal,
    run: session.run,
    connectedAt: session.connectedAt,
    lastSeenAt: session.lastSeenAt,
    clientVersion: session.clientVersion,
    ...(session.clientPlatform ? { clientPlatform: session.clientPlatform } : {}),
    ...(session.clientReleaseChannel ? { clientReleaseChannel: session.clientReleaseChannel } : {}),
    clientProtocolVersion: session.clientProtocolVersion,
    clientCapabilities: session.clientCapabilities,
  };
  const compactPresentation = compactAgentInstancePresentationForHibernation(session.presentation);
  const compact = parseSession({
    ...baseSession,
    ...(compactPresentation ? { presentation: compactPresentation } : {}),
  });
  const parsed = compact || parseSession(baseSession);
  if (!parsed) throw new Error("Agent Instance session cannot be serialized as a bounded hibernation attachment");
  return parsed;
}

export function sanitizeRunLaunchContextWatermark(
  value: unknown,
): AgentInstanceRuntimeSession["run"]["initialJoinWatermark"] | undefined {
  if (!hibernationRecord(value) ||
      !hibernationHasOnlyKeys(value, ["snapshotAt", "contentRevision", "snapshotFromSequence", "editedVersions"]) ||
      !hibernationValidDate(value.snapshotAt)) {
    return undefined;
  }
  const contentRevision = value.contentRevision === undefined
    ? undefined
    : (Number.isSafeInteger(value.contentRevision) && (value.contentRevision as number) >= 0
        ? (value.contentRevision as number)
        : null);
  const snapshotFromSequence = value.snapshotFromSequence === undefined
    ? undefined
    : (Number.isSafeInteger(value.snapshotFromSequence) && (value.snapshotFromSequence as number) >= 0
        ? (value.snapshotFromSequence as number)
        : null);
  if (contentRevision === null || snapshotFromSequence === null) return undefined;
  let editedVersions: Record<string, number> | undefined;
  if (value.editedVersions !== undefined) {
    if (!hibernationRecord(value.editedVersions)) return undefined;
    const entries = Object.entries(value.editedVersions);
    if (entries.length > 256) return undefined;
    const clean: Record<string, number> = {};
    for (const [id, ver] of entries) {
      if (!hibernationBoundedString(id, 300) || !Number.isSafeInteger(ver) || (ver as number) < 1) {
        return undefined;
      }
      clean[id] = ver as number;
    }
    if (Object.keys(clean).length > 0) editedVersions = clean;
  }
  return {
    snapshotAt: value.snapshotAt,
    ...(contentRevision !== undefined ? { contentRevision } : {}),
    ...(snapshotFromSequence !== undefined ? { snapshotFromSequence } : {}),
    ...(editedVersions ? { editedVersions } : {}),
  };
}

export function parseAgentInstanceHibernationAttachment(value: unknown): AgentInstanceHibernationAttachment | undefined {
  if (!hibernationRecord(value) || !hibernationHasExactKeys(value, ["version", "domain", "expiresAt", "session"]) ||
      value.version !== 1 || value.domain !== "agent_instance" || !hibernationValidExpiry(value.expiresAt) || !hibernationBoundedJson(value)) return undefined;
  const session = value.session;
  if (!hibernationRecord(session) ||
      !hibernationHasOnlyKeys(session, [
        "principal", "run", "connectedAt", "lastSeenAt", "clientVersion",
        "clientPlatform", "clientReleaseChannel",
        "clientProtocolVersion", "clientCapabilities", "presentation",
      ]) ||
      !["principal", "run", "connectedAt", "lastSeenAt"].every((key) =>
        Object.prototype.hasOwnProperty.call(session, key)) ||
      !hibernationValidDate(session.connectedAt) || !hibernationValidDate(session.lastSeenAt)) return undefined;
  const hasValidClientVersion = session.clientVersion === undefined ||
    hibernationBoundedString(session.clientVersion, 64);
  const hasValidClientPlatform = session.clientPlatform === undefined ||
    normalizeClientPlatform(session.clientPlatform) !== undefined;
  const hasValidClientReleaseChannel = session.clientReleaseChannel === undefined ||
    inferClientReleaseChannel(undefined, session.clientReleaseChannel) !== undefined;
  const hasValidClientProtocol = session.clientProtocolVersion === undefined ||
    (Number.isSafeInteger(session.clientProtocolVersion) && (session.clientProtocolVersion as number) > 0);
  if (!hasValidClientVersion || !hasValidClientPlatform || !hasValidClientReleaseChannel || !hasValidClientProtocol || (session.clientCapabilities !== undefined &&
      (!Array.isArray(session.clientCapabilities) || session.clientCapabilities.length > 100 ||
       !session.clientCapabilities.every(value => hibernationBoundedString(value, 100))))) {
    return undefined;
  }
  const principal = session.principal;
  const run = session.run;
  const principalKeys = ["ownerUserId", "agentId", "agentName", "spaceId", "runId", "executionKey", "channelId", "machineId"] as const;
  // Sessions saved before Channel About Runs were retired (2026-10-15) still name their kind; a
  // retired About session is not restored.
  const optionalPrincipalKeys = ["hostId", "runKind", "channelWriteAllowed"] as const;
  const requiredRunKeys = ["runId", "agentId", "instanceId", "executionKey", "channelId", "machineId", "status", "instanceStatus"] as const;
  const optionalRunKeys = ["hostId", "kind", "channelDeliveryEnabled", "channelInstanceId", "cwd", "repository", "connectionVersion",
    "presenceSequence", "initialJoinSince", "initialJoinWatermark"] as const;
  if (!hibernationRecord(principal) ||
      !hibernationHasOnlyKeys(principal, [...principalKeys, ...optionalPrincipalKeys]) ||
      !principalKeys.every((key) => Object.prototype.hasOwnProperty.call(principal, key)) ||
      !principalKeys.every((key) => hibernationBoundedString(principal[key])) ||
      !hibernationRecord(run) ||
      !hibernationHasOnlyKeys(run, [...requiredRunKeys, ...optionalRunKeys]) ||
      !requiredRunKeys.slice(0, 6).every((key) => hibernationBoundedString(run[key])) ||
      ![principal, run].every(item => item.hostId === undefined || item.hostId === "" || hibernationBoundedString(item.hostId, 160)) ||
      !(run.channelDeliveryEnabled === undefined || run.channelDeliveryEnabled === true) ||
      !(run.channelInstanceId === undefined || hibernationBoundedString(run.channelInstanceId)) ||
      !(run.cwd === undefined || hibernationBoundedString(run.cwd, 2_048)) ||
      !(run.repository === undefined || hibernationBoundedString(run.repository, 2_048)) ||
      !(run.connectionVersion === undefined ||
        Number.isSafeInteger(run.connectionVersion) && (run.connectionVersion as number) > 0) ||
      !(run.presenceSequence === undefined ||
        Number.isSafeInteger(run.presenceSequence) && (run.presenceSequence as number) > 0) ||
      !(run.initialJoinSince === undefined || hibernationValidDate(run.initialJoinSince)) ||
      (run.initialJoinWatermark !== undefined && !sanitizeRunLaunchContextWatermark(run.initialJoinWatermark)) ||
      !(run.kind === undefined || run.kind === "channel-instance") ||
      !(principal.runKind === undefined || principal.runKind === "channel-instance") ||
      !(principal.channelWriteAllowed === undefined || principal.channelWriteAllowed === true) ||
      !["starting", "running"].includes(String(run.status)) ||
      !isLiveAgentStatus(run.instanceStatus) ||
      run.runId !== principal.runId || run.agentId !== principal.agentId ||
      run.executionKey !== principal.executionKey || run.channelId !== principal.channelId ||
      run.machineId !== principal.machineId) return undefined;
  const runOut: AgentInstanceRuntimeSession["run"] = {
    runId: String(run.runId),
    agentId: String(run.agentId),
    instanceId: String(run.instanceId),
    executionKey: String(run.executionKey),
    channelId: String(run.channelId),
    machineId: String(run.machineId),
    hostId: typeof run.hostId === "string" ? run.hostId : "",
    status: run.status as "starting" | "running",
    instanceStatus: run.instanceStatus as LiveAgentStatus,
    ...(typeof run.connectionVersion === "number" ? { connectionVersion: run.connectionVersion } : {}),
    ...(typeof run.presenceSequence === "number" ? { presenceSequence: run.presenceSequence } : {}),
    ...(typeof run.channelInstanceId === "string" ? { channelInstanceId: run.channelInstanceId } : {}),
    ...(typeof run.cwd === "string" ? { cwd: run.cwd } : {}),
    ...(typeof run.repository === "string" ? { repository: run.repository } : {}),
    ...(typeof run.initialJoinSince === "string" ? { initialJoinSince: run.initialJoinSince } : {}),
    ...(run.initialJoinWatermark !== undefined
      ? { initialJoinWatermark: sanitizeRunLaunchContextWatermark(run.initialJoinWatermark)! }
      : {}),
  };
  const presentation = session.presentation === undefined
    ? undefined
    : sanitizeAgentInstancePresentation(session.presentation);
  if (session.presentation !== undefined && !presentation) return undefined;
  const parsed: AgentInstanceHibernationAttachment = {
    version: 1,
    domain: "agent_instance",
    expiresAt: value.expiresAt,
    session: {
      principal: {
        ...Object.fromEntries(principalKeys.map((key) => [key, principal[key]])),
        hostId: typeof principal.hostId === "string" ? principal.hostId : "",
      } as AgentInstanceRuntimeSession["principal"],
      run: runOut,
      connectedAt: session.connectedAt,
      lastSeenAt: session.lastSeenAt,
      ...hibernationClientVersions(session),
      ...(normalizeClientPlatform(session.clientPlatform)
        ? { clientPlatform: normalizeClientPlatform(session.clientPlatform) }
        : {}),
      ...(inferClientReleaseChannel(undefined, session.clientReleaseChannel)
        ? { clientReleaseChannel: inferClientReleaseChannel(undefined, session.clientReleaseChannel) }
        : {}),
      ...(Array.isArray(session.clientCapabilities) ? { clientCapabilities: [...session.clientCapabilities] as string[] } : {}),
      ...(presentation ? { presentation } : {}),
    },
  };
  return hibernationBoundedJson(parsed) ? parsed : undefined;
}
