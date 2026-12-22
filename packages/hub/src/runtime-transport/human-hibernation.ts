import type { HumanRuntimeSession } from "./human-port";
import { inferClientReleaseChannel, normalizeClientPlatform } from "@xmatrix/protocol";
import {
  hibernationBoundedString,
  hibernationClientVersions,
  hibernationHasOnlyKeys,
  hibernationRecord,
  hibernationValidDate,
  parseHibernationEnvelope,
  serializeHibernationEnvelope,
} from "./hibernation-bounds";
import { isPositiveSafeInt, omitUndefined } from "./relay-socket-port-shared";

export interface HumanHibernationAttachment {
  version: 1;
  domain: "human";
  expiresAt: string;
  session: HumanRuntimeSession;
}

const HUMAN_BOOL_FLAGS = [
  "presenceDigest", "presenceCoverage", "instanceRecords", "browserRead",
  "instanceLive", "workingPresence", "workingPresenceCharSpan", "liveBlockDraft", "blockStream",
] as const;

const HUMAN_SESSION_KEYS = [
  "user", "connectedAt", "lastSeenAt", "focusedChannelId",
  "deviceClient", "deviceLabel", "platform", "clientVersion", "releaseChannel", "clientProtocolVersion",
  ...HUMAN_BOOL_FLAGS,
] as const;

export function serializeHumanHibernationAttachment(
  session: Readonly<HumanRuntimeSession>,
): HumanHibernationAttachment {
  return serializeHibernationEnvelope("human", session, parseHumanHibernationAttachment, "Human");
}

export function parseHumanHibernationAttachment(value: unknown): HumanHibernationAttachment | undefined {
  const envelope = parseHibernationEnvelope(value, "human");
  if (!envelope) return undefined;
  const { expiresAt, session } = envelope;
  const platform = session.platform !== undefined ? normalizeClientPlatform(session.platform) : undefined;
  const releaseChannel = session.releaseChannel !== undefined
    ? inferClientReleaseChannel(undefined, session.releaseChannel)
    : undefined;
  if (!hibernationHasOnlyKeys(session, HUMAN_SESSION_KEYS) ||
      !hibernationValidDate(session.connectedAt) || !hibernationValidDate(session.lastSeenAt) ||
      !(session.focusedChannelId === null || hibernationBoundedString(session.focusedChannelId)) ||
      !(session.deviceClient === undefined || hibernationBoundedString(session.deviceClient)) ||
      !(session.deviceLabel === undefined || hibernationBoundedString(session.deviceLabel)) ||
      (session.platform !== undefined && platform === undefined) ||
      !(session.clientVersion === undefined || hibernationBoundedString(session.clientVersion, 64)) ||
      (session.releaseChannel !== undefined && releaseChannel === undefined) ||
      !(session.clientProtocolVersion === undefined || isPositiveSafeInt(session.clientProtocolVersion)) ||
      !HUMAN_BOOL_FLAGS.every((flag) => session[flag] === undefined || session[flag] === true)) {
    return undefined;
  }
  const user = session.user;
  if (!hibernationRecord(user) || !hibernationHasOnlyKeys(user, ["id", "email", "name", "avatarUrl"]) ||
      !hibernationBoundedString(user.id) || !hibernationBoundedString(user.email) ||
      !(user.name === undefined || hibernationBoundedString(user.name)) ||
      !(user.avatarUrl === undefined || hibernationBoundedString(user.avatarUrl, 2_048))) {
    return undefined;
  }
  const parsedSession: HumanRuntimeSession = omitUndefined({
    user: omitUndefined({
      id: user.id,
      email: user.email,
      name: (user.name as string | undefined) || undefined,
      avatarUrl: (user.avatarUrl as string | undefined) || undefined,
    }),
    connectedAt: session.connectedAt,
    lastSeenAt: session.lastSeenAt,
    focusedChannelId: session.focusedChannelId,
    deviceClient: typeof session.deviceClient === "string" ? session.deviceClient : undefined,
    deviceLabel: typeof session.deviceLabel === "string" ? session.deviceLabel : undefined,
    platform,
    releaseChannel,
    ...hibernationClientVersions(session),
  });
  for (const flag of HUMAN_BOOL_FLAGS) {
    if (session[flag] === true) parsedSession[flag] = true;
  }
  return { version: 1, domain: "human", expiresAt, session: parsedSession };
}
