import type { HumanRuntimeSession } from "./human-port";
import { inferClientReleaseChannel, normalizeClientPlatform } from "@xmatrix/protocol";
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

export interface HumanHibernationAttachment {
  version: 1;
  domain: "human";
  expiresAt: string;
  session: HumanRuntimeSession;
}

export function serializeHumanHibernationAttachment(
  session: Readonly<HumanRuntimeSession>,
): HumanHibernationAttachment {
  const parsed = parseHumanHibernationAttachment({ version: 1, domain: "human",
    expiresAt: nextRuntimeHibernationExpiry(), session });
  if (!parsed) throw new Error("Human session cannot be serialized as a bounded hibernation attachment");
  return parsed;
}

export function parseHumanHibernationAttachment(value: unknown): HumanHibernationAttachment | undefined {
  if (!hibernationRecord(value) || !hibernationHasExactKeys(value, ["version", "domain", "expiresAt", "session"]) ||
      value.version !== 1 || value.domain !== "human" || !hibernationValidExpiry(value.expiresAt) || !hibernationBoundedJson(value)) return undefined;
  const session = value.session;
  if (!hibernationRecord(session) ||
      !hibernationHasOnlyKeys(session, [
        "user", "connectedAt", "lastSeenAt", "focusedChannelId",
        "deviceClient", "deviceLabel", "platform", "clientVersion", "releaseChannel", "clientProtocolVersion", "presenceDigest",
        "presenceCoverage", "instanceRecords", "browserRead", "instanceLive", "workingPresence", "workingPresenceCharSpan", "liveBlockDraft", "blockStream",
      ]) ||
      !hibernationValidDate(session.connectedAt) || !hibernationValidDate(session.lastSeenAt) ||
      !(session.focusedChannelId === null || hibernationBoundedString(session.focusedChannelId)) ||
      !(session.deviceClient === undefined || hibernationBoundedString(session.deviceClient)) ||
      !(session.deviceLabel === undefined || hibernationBoundedString(session.deviceLabel)) ||
      !(session.platform === undefined || normalizeClientPlatform(session.platform) !== undefined) ||
      !(session.clientVersion === undefined || hibernationBoundedString(session.clientVersion, 64)) ||
      !(session.releaseChannel === undefined || inferClientReleaseChannel(undefined, session.releaseChannel) !== undefined) ||
      !(session.clientProtocolVersion === undefined ||
        (Number.isSafeInteger(session.clientProtocolVersion) && (session.clientProtocolVersion as number) > 0)) ||
      !(session.presenceDigest === undefined || session.presenceDigest === true) ||
      !(session.presenceCoverage === undefined || session.presenceCoverage === true) ||
      !(session.instanceRecords === undefined || session.instanceRecords === true) ||
      !(session.browserRead === undefined || session.browserRead === true) ||
      !(session.instanceLive === undefined || session.instanceLive === true) ||
      !(session.workingPresence === undefined || session.workingPresence === true) ||
      !(session.workingPresenceCharSpan === undefined || session.workingPresenceCharSpan === true) ||
      !(session.liveBlockDraft === undefined || session.liveBlockDraft === true) ||
      !(session.blockStream === undefined || session.blockStream === true)) {
    return undefined;
  }
  const user = session.user;
  if (!hibernationRecord(user) || !hibernationHasOnlyKeys(user, ["id", "email", "name", "avatarUrl"]) ||
      !hibernationBoundedString(user.id) || !hibernationBoundedString(user.email) ||
      !(user.name === undefined || hibernationBoundedString(user.name)) ||
      !(user.avatarUrl === undefined || hibernationBoundedString(user.avatarUrl, 2_048))) return undefined;
  return {
    version: 1,
    domain: "human",
    expiresAt: value.expiresAt,
    session: {
      user: { id: user.id, email: user.email, ...(user.name ? { name: user.name } : {}),
        ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}) },
      connectedAt: session.connectedAt,
      lastSeenAt: session.lastSeenAt,
      focusedChannelId: session.focusedChannelId,
      ...(typeof session.deviceClient === "string" ? { deviceClient: session.deviceClient } : {}),
      ...(typeof session.deviceLabel === "string" ? { deviceLabel: session.deviceLabel } : {}),
      ...(normalizeClientPlatform(session.platform) ? { platform: normalizeClientPlatform(session.platform) } : {}),
      ...(inferClientReleaseChannel(undefined, session.releaseChannel)
        ? { releaseChannel: inferClientReleaseChannel(undefined, session.releaseChannel) }
        : {}),
      ...hibernationClientVersions(session),
      ...(session.presenceDigest === true ? { presenceDigest: true } : {}),
      ...(session.presenceCoverage === true ? { presenceCoverage: true } : {}),
      ...(session.instanceRecords === true ? { instanceRecords: true } : {}),
      ...(session.browserRead === true ? { browserRead: true } : {}),
      ...(session.instanceLive === true ? { instanceLive: true } : {}),
      ...(session.workingPresence === true ? { workingPresence: true } : {}),
      ...(session.workingPresenceCharSpan === true ? { workingPresenceCharSpan: true } : {}),
      ...(session.liveBlockDraft === true ? { liveBlockDraft: true } : {}),
      ...(session.blockStream === true ? { blockStream: true } : {}),
    },
  };
}
