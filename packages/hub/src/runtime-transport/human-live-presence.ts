import {
  buildEncodedHumanPresenceIndex,
  buildHumanMemberPresenceForChannel as mbtBuildHumanMemberPresenceForChannel,
  filterOnlineHumanUserIds,
  visibleHumanUserIds as mbtVisibleHumanUserIds,
  type MbtHumanMemberPresence,
  type MbtLiveHumanSession,
} from "#mbt/domain_policies";
import {
  decodeChannelSnapshot,
  emptyChannelPresence,
  encodeChannelSnapshot,
  reduceChannelPresence,
  type ChannelMemberPresence,
  type HumanPresence,
  type SerializedChannel,
} from "@xmatrix/protocol";
import { omitUndefined } from "./relay-socket-port-shared";

export interface LiveHumanSessionSnapshot {
  userId: string;
  email?: string;
  name?: string;
  avatarUrl?: string;
  lastSeenAt: string;
  focusedChannelId: string | null;
  deviceClient?: string;
  deviceLabel?: string;
  platform?: string;
}

export interface LiveHumanSessionSource {
  user: { id: string; email?: string; name?: string; avatarUrl?: string };
  lastSeenAt: string;
  focusedChannelId: string | null;
  deviceClient?: string;
  deviceLabel?: string;
  platform?: string;
}

export type OpenChannelHumanMemberIdsBySpace = Readonly<Record<string, readonly string[]>>;

export function liveHumanSessionSnapshots(sessions: Iterable<LiveHumanSessionSource>): LiveHumanSessionSnapshot[] {
  return Array.from(sessions, (s) => omitUndefined({
    userId: s.user.id,
    email: s.user.email || undefined,
    name: s.user.name || undefined,
    avatarUrl: s.user.avatarUrl || undefined,
    lastSeenAt: s.lastSeenAt,
    focusedChannelId: s.focusedChannelId,
    deviceClient: s.deviceClient || undefined,
    deviceLabel: s.deviceLabel || undefined,
    platform: s.platform || undefined,
  }));
}

function toMbtSessions(sessions: readonly LiveHumanSessionSnapshot[]): MbtLiveHumanSession[] {
  return sessions.map((s) => ({ ...s, focusedChannelId: s.focusedChannelId ?? undefined }));
}

function toHumanPresence(entry: MbtHumanMemberPresence): HumanPresence {
  return omitUndefined({
    status: "online" as const,
    focused: entry.focused,
    label: entry.label,
    email: entry.email,
    avatarUrl: entry.avatarUrl,
    lastSeenAt: entry.lastSeenAt,
    devices: entry.devices.map((d) => omitUndefined({
      id: d.id, status: "online" as const, label: d.label, hostName: d.hostName,
      connectedAt: d.connectedAt, lastSeenAt: d.lastSeenAt, platform: d.platform,
    })),
  });
}

export function buildHumanMemberPresenceForChannel(
  visibleHumanMemberIds: readonly string[],
  sessions: readonly LiveHumanSessionSnapshot[],
  channelId: string,
): ReadonlyMap<string, HumanPresence> {
  const presence = new Map<string, HumanPresence>();
  for (const entry of mbtBuildHumanMemberPresenceForChannel(visibleHumanMemberIds, toMbtSessions(sessions), channelId)) {
    presence.set(entry.memberId, toHumanPresence(entry));
  }
  return presence;
}

function isCanonicalAgentMemberPresence(channel: SerializedChannel): boolean {
  if (channel.presenceCoverage === "agents") return false;
  const presence = channel.memberPresence;
  if (!presence || typeof presence !== "object" || Array.isArray(presence)) return false;
  for (const [key, entry] of Object.entries(presence)) {
    if (!entry || entry.kind !== "agent" || !Array.isArray(entry.instances) || entry.instances.length !== 1) return false;
    const instance = entry.instances[0];
    if (!instance || typeof instance.id !== "string" || instance.id.trim() !== key) return false;
    if ((instance as { channelId?: unknown }).channelId !== channel.id) return false;
    if ((entry.usage?.quotaSource === "provider_api" || entry.usage?.quotaState) && entry.usage !== instance.usage) return false;
  }
  return true;
}

export function createChannelHumanPresenceOverlayer(
  sessions: readonly LiveHumanSessionSnapshot[],
  openChannelHumanMemberIdsBySpace: OpenChannelHumanMemberIdsBySpace,
): (channel: unknown) => unknown {
  const encodedByUserId = new Map<string, {
    memberId: string;
    focusedChannelIds: Set<string>;
    focusedEntry: ChannelMemberPresence;
    unfocusedEntry: ChannelMemberPresence;
  }>();
  const onlineUserIds: string[] = [];
  for (const entry of buildEncodedHumanPresenceIndex(toMbtSessions(sessions))) {
    const { devices, focused: _f, ...base } = toHumanPresence(entry);
    const instances = devices.map((device) => ({ ...device }));
    onlineUserIds.push(entry.userId);
    encodedByUserId.set(entry.userId, {
      memberId: entry.memberId,
      focusedChannelIds: new Set(entry.focusedChannelIds),
      focusedEntry: { ...base, focused: true, kind: "user", instances },
      unfocusedEntry: { ...base, focused: false, kind: "user", instances },
    });
  }
  const openOnlineUsersBySpace = new Map<string, string[]>();
  const onlineUsersForChannel = (channel: SerializedChannel): string[] => {
    if (encodedByUserId.size === 0) return [];
    if (channel.mode === "open") {
      let cached = openOnlineUsersBySpace.get(channel.spaceId);
      if (!cached) {
        cached = filterOnlineHumanUserIds(openChannelHumanMemberIdsBySpace[channel.spaceId] || [], onlineUserIds);
        openOnlineUsersBySpace.set(channel.spaceId, cached);
      }
      return cached;
    }
    return filterOnlineHumanUserIds(channel.visibleHumanMemberIds || [], onlineUserIds);
  };

  return (candidate: unknown): unknown => {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return candidate;
    const channel = candidate as SerializedChannel;
    if (!isCanonicalAgentMemberPresence(channel)) {
      return overlayHumanPresenceOnChannel(channel, sessions, humanMemberIdsForChannel(channel, openChannelHumanMemberIdsBySpace));
    }
    const onlineUsers = onlineUsersForChannel(channel);
    if (onlineUsers.length === 0) return channel;
    const memberPresence: Record<string, ChannelMemberPresence> = {};
    for (const userId of onlineUsers) {
      const cached = encodedByUserId.get(userId)!;
      memberPresence[cached.memberId] = cached.focusedChannelIds.has(channel.id) ? cached.focusedEntry : cached.unfocusedEntry;
    }
    Object.assign(memberPresence, channel.memberPresence);
    return { ...channel, memberPresence };
  };
}

export function visibleHumanUserIds(visibleHumanMemberIds: readonly string[]): string[] {
  return mbtVisibleHumanUserIds(visibleHumanMemberIds);
}

export function humanMemberIdsForChannel(
  channel: Pick<SerializedChannel, "mode" | "spaceId" | "visibleHumanMemberIds">,
  openChannelHumanMemberIdsBySpace: OpenChannelHumanMemberIdsBySpace,
): readonly string[] {
  return channel.mode === "open"
    ? openChannelHumanMemberIdsBySpace[channel.spaceId] || []
    : channel.visibleHumanMemberIds || [];
}

export function overlayHumanPresenceOnChannel(
  channel: SerializedChannel,
  sessions: readonly LiveHumanSessionSnapshot[],
  humanMemberIds: readonly string[],
): SerializedChannel {
  const snapshot = decodeChannelSnapshot(channel);
  const presence = reduceChannelPresence(snapshot.presence ?? emptyChannelPresence(channel.id), {
    type: "humans",
    humans: buildHumanMemberPresenceForChannel(humanMemberIds, sessions, channel.id),
  });
  return encodeChannelSnapshot({ ...snapshot, presence });
}

export function channelForSharedPresenceFanout(channel: SerializedChannel): SerializedChannel {
  const {
    attention: _a, readSequence: _r, lastMessage: _l, messageCount: _m, historyHeadSequence: _h,
    memberPresence, ...shared
  } = channel;
  if (!memberPresence) return shared;
  const agents = Object.fromEntries(Object.entries(memberPresence).filter(([, value]) => value.kind !== "user"));
  return { ...shared, memberPresence: agents, presenceCoverage: "agents" };
}
