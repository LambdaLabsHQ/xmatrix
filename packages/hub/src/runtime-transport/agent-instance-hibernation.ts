import {
  parseAgentInstanceHibernationAttachmentJson,
  sanitizeRunLaunchContextWatermarkJson,
} from "#mbt/runtime_policies";
import { inferClientReleaseChannel, isLiveAgentStatus, normalizeClientPlatform } from "@xmatrix/protocol";
import { shieldJson, unshieldValue } from "../mbt-json";
import type { AgentInstanceRuntimeSession } from "./agent-instance-port";
import {
  hibernationBoundedJson,
  hibernationHasOnlyKeys,
  hibernationRecord,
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

const ROOT_KEYS = ["version", "domain", "expiresAt", "session"] as const;
const SESSION_KEYS = [
  "principal", "run", "connectedAt", "lastSeenAt", "clientVersion",
  "clientPlatform", "clientReleaseChannel", "clientProtocolVersion",
  "clientCapabilities", "presentation",
] as const;
const PRINCIPAL_KEYS = [
  "ownerUserId", "agentId", "agentName", "spaceId", "runId", "executionKey",
  "channelId", "machineId", "hostId", "runKind", "channelWriteAllowed",
] as const;
const RUN_KEYS = [
  "runId", "agentId", "instanceId", "executionKey", "channelId", "machineId",
  "status", "instanceStatus", "hostId", "kind", "channelDeliveryEnabled",
  "channelInstanceId", "cwd", "repository", "connectionVersion",
  "presenceSequence", "initialJoinSince", "initialJoinWatermark",
] as const;
const WATERMARK_KEYS = ["snapshotAt", "contentRevision", "snapshotFromSequence", "editedVersions"] as const;

export function serializeAgentInstanceHibernationAttachment(
  session: Readonly<AgentInstanceRuntimeSession>,
): AgentInstanceHibernationAttachment {
  const expiresAt = nextRuntimeHibernationExpiry();
  const parseSession = (candidate: Readonly<AgentInstanceRuntimeSession>) =>
    parseAgentInstanceHibernationAttachment({ version: 1, domain: "agent_instance", expiresAt, session: candidate });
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
  const parsed = parseSession({ ...baseSession, ...(compactPresentation ? { presentation: compactPresentation } : {}) })
    || parseSession(baseSession);
  if (!parsed) throw new Error("Agent Instance session cannot be serialized as a bounded hibernation attachment");
  return parsed;
}

export function sanitizeRunLaunchContextWatermark(
  value: unknown,
): AgentInstanceRuntimeSession["run"]["initialJoinWatermark"] | undefined {
  if (!hibernationRecord(value) || !hibernationHasOnlyKeys(value, WATERMARK_KEYS)) return undefined;
  const { json, shielded } = shieldJson(value);
  const res = sanitizeRunLaunchContextWatermarkJson(json);
  return res ? unshieldValue(JSON.parse(res) as AgentInstanceRuntimeSession["run"]["initialJoinWatermark"], shielded) : undefined;
}

export function parseAgentInstanceHibernationAttachment(value: unknown): AgentInstanceHibernationAttachment | undefined {
  if (!hibernationRecord(value) || !hibernationHasOnlyKeys(value, ROOT_KEYS) || !hibernationBoundedJson(value)) return undefined;
  const session = value.session;
  if (!hibernationRecord(session) || !hibernationHasOnlyKeys(session, SESSION_KEYS)) return undefined;
  const { principal, run } = session;
  if (!hibernationRecord(principal) || !hibernationHasOnlyKeys(principal, PRINCIPAL_KEYS) ||
      !hibernationRecord(run) || !hibernationHasOnlyKeys(run, RUN_KEYS)) {
    return undefined;
  }
  if (run.initialJoinWatermark !== undefined &&
      (!hibernationRecord(run.initialJoinWatermark) || !hibernationHasOnlyKeys(run.initialJoinWatermark, WATERMARK_KEYS))) {
    return undefined;
  }
  const hasClientPlatform = session.clientPlatform !== undefined;
  const hasClientReleaseChannel = session.clientReleaseChannel !== undefined;
  const hasPresentation = session.presentation !== undefined;
  const sanitizedPresentation = hasPresentation ? sanitizeAgentInstancePresentation(session.presentation) : undefined;
  if (hasPresentation && !sanitizedPresentation) return undefined;

  const valShield = shieldJson(value);
  const presShield = sanitizedPresentation ? shieldJson(sanitizedPresentation) : { json: "", shielded: false };
  const res = parseAgentInstanceHibernationAttachmentJson(
    valShield.json,
    Date.now(),
    hasClientPlatform ? normalizeClientPlatform(session.clientPlatform) : undefined,
    hasClientPlatform,
    hasClientReleaseChannel ? inferClientReleaseChannel(undefined, session.clientReleaseChannel) : undefined,
    hasClientReleaseChannel,
    isLiveAgentStatus(run.instanceStatus),
    hasPresentation,
    sanitizedPresentation ? presShield.json : undefined,
  );
  if (!res) return undefined;
  return unshieldValue(JSON.parse(res) as AgentInstanceHibernationAttachment, valShield.shielded || presShield.shielded);
}
