import {
  parseAgentInstanceHibernationAttachmentJson,
  sanitizeRunLaunchContextWatermarkJson,
} from "#mbt/runtime_policies";
import { inferClientReleaseChannel, isLiveAgentStatus, normalizeClientPlatform } from "@xmatrix/protocol";
import { shieldJson, unshieldValue } from "../mbt-json";
import type { AgentInstanceRuntimeSession } from "./agent-instance-port";
import {
  hibernationBoundedJson,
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
  if (!hibernationRecord(value)) return undefined;
  // Reject objects containing own `undefined`-valued unknown keys that JSON.stringify would drop.
  for (const key of Object.keys(value)) {
    if (
      key !== "snapshotAt" &&
      key !== "contentRevision" &&
      key !== "snapshotFromSequence" &&
      key !== "editedVersions"
    ) {
      return undefined;
    }
  }
  const { json, shielded } = shieldJson(value);
  const res = sanitizeRunLaunchContextWatermarkJson(json);
  if (!res) return undefined;
  return unshieldValue(
    JSON.parse(res) as AgentInstanceRuntimeSession["run"]["initialJoinWatermark"],
    shielded,
  );
}

const ROOT_KEYS = new Set(["version", "domain", "expiresAt", "session"]);
const SESSION_KEYS = new Set([
  "principal", "run", "connectedAt", "lastSeenAt", "clientVersion",
  "clientPlatform", "clientReleaseChannel", "clientProtocolVersion",
  "clientCapabilities", "presentation",
]);
const PRINCIPAL_KEYS = new Set([
  "ownerUserId", "agentId", "agentName", "spaceId", "runId", "executionKey",
  "channelId", "machineId", "hostId", "runKind", "channelWriteAllowed",
]);
const RUN_KEYS = new Set([
  "runId", "agentId", "instanceId", "executionKey", "channelId", "machineId",
  "status", "instanceStatus", "hostId", "kind", "channelDeliveryEnabled",
  "channelInstanceId", "cwd", "repository", "connectionVersion",
  "presenceSequence", "initialJoinSince", "initialJoinWatermark",
]);
const WATERMARK_KEYS = new Set(["snapshotAt", "contentRevision", "snapshotFromSequence", "editedVersions"]);

function hasOnlyOwnKeys(obj: Record<string, unknown>, allowed: ReadonlySet<string>): boolean {
  return Object.keys(obj).every((k) => allowed.has(k));
}

export function parseAgentInstanceHibernationAttachment(value: unknown): AgentInstanceHibernationAttachment | undefined {
  if (!hibernationRecord(value) || !hasOnlyOwnKeys(value, ROOT_KEYS) || !hibernationBoundedJson(value)) return undefined;
  const session = value.session;
  if (!hibernationRecord(session) || !hasOnlyOwnKeys(session, SESSION_KEYS)) return undefined;
  const principal = session.principal;
  const run = session.run;
  if (!hibernationRecord(principal) || !hasOnlyOwnKeys(principal, PRINCIPAL_KEYS)) return undefined;
  if (!hibernationRecord(run) || !hasOnlyOwnKeys(run, RUN_KEYS)) return undefined;
  if (run.initialJoinWatermark !== undefined) {
    if (!hibernationRecord(run.initialJoinWatermark) || !hasOnlyOwnKeys(run.initialJoinWatermark, WATERMARK_KEYS)) {
      return undefined;
    }
  }
  const hasClientPlatform = session.clientPlatform !== undefined;
  const normalizedClientPlatform = hasClientPlatform ? normalizeClientPlatform(session.clientPlatform) : undefined;
  const hasClientReleaseChannel = session.clientReleaseChannel !== undefined;
  const normalizedClientReleaseChannel = hasClientReleaseChannel
    ? inferClientReleaseChannel(undefined, session.clientReleaseChannel)
    : undefined;
  const isLiveStatus = isLiveAgentStatus(run.instanceStatus);
  const hasPresentation = session.presentation !== undefined;
  const sanitizedPresentation = hasPresentation
    ? sanitizeAgentInstancePresentation(session.presentation)
    : undefined;
  if (hasPresentation && !sanitizedPresentation) return undefined;

  const valShield = shieldJson(value);
  const presShield = sanitizedPresentation ? shieldJson(sanitizedPresentation) : { json: "", shielded: false };
  const res = parseAgentInstanceHibernationAttachmentJson(
    valShield.json,
    Date.now(),
    normalizedClientPlatform,
    hasClientPlatform,
    normalizedClientReleaseChannel,
    hasClientReleaseChannel,
    isLiveStatus,
    hasPresentation,
    sanitizedPresentation ? presShield.json : undefined,
  );
  if (!res) return undefined;
  return unshieldValue(
    JSON.parse(res) as AgentInstanceHibernationAttachment,
    valShield.shielded || presShield.shielded,
  );
}
