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
  encodeChannelSnapshot,
  emptyChannelPresence,
  reduceChannelPresence,
  type ChannelMemberPresence,
  type HumanPresence,
  type SerializedChannel,
} from "@xmatrix/protocol";

/**
 * Process-memory Human presence snapshot for RelayRuntime product sockets.
 * Product authority stays in Authority; this only describes live authenticated sessions.
 */
export interface LiveHumanSessionSnapshot {
  userId: string;
  email?: string;
  name?: string;
  avatarUrl?: string;
  lastSeenAt: string;
  focusedChannelId: string | null;
  /** Room-parity device instance for memberPresence.instances */
  deviceClient?: string;
  deviceLabel?: string;
  platform?: string;
}

export interface LiveHumanSessionSource {
  user: {
    id: string;
    email?: string;
    name?: string;
    avatarUrl?: string;
  };
  lastSeenAt: string;
  focusedChannelId: string | null;
  deviceClient?: string;
  deviceLabel?: string;
  platform?: string;
}

export type OpenChannelHumanMemberIdsBySpace = Readonly<
  Record<string, readonly string[]>
>;

export function liveHumanSessionSnapshots(
  sessions: Iterable<LiveHumanSessionSource>,
): LiveHumanSessionSnapshot[] {
  return Array.from(sessions, (session) => ({
    userId: session.user.id,
    ...(session.user.email ? { email: session.user.email } : {}),
    ...(session.user.name ? { name: session.user.name } : {}),
    ...(session.user.avatarUrl ? { avatarUrl: session.user.avatarUrl } : {}),
    lastSeenAt: session.lastSeenAt,
    focusedChannelId: session.focusedChannelId,
    ...(session.deviceClient ? { deviceClient: session.deviceClient } : {}),
    ...(session.deviceLabel ? { deviceLabel: session.deviceLabel } : {}),
    ...(session.platform ? { platform: session.platform } : {}),
  }));
}

function toMbtSessions(sessions: readonly LiveHumanSessionSnapshot[]): MbtLiveHumanSession[] {
  return sessions.map((s) => ({
    userId: s.userId,
    email: s.email,
    name: s.name,
    avatarUrl: s.avatarUrl,
    lastSeenAt: s.lastSeenAt,
    focusedChannelId: s.focusedChannelId ?? undefined,
    deviceClient: s.deviceClient,
    deviceLabel: s.deviceLabel,
    platform: s.platform,
  }));
}

function toHumanPresence(entry: MbtHumanMemberPresence): HumanPresence {
  const devices = entry.devices.map((d) => ({
    id: d.id,
    status: "online" as const,
    label: d.label,
    hostName: d.hostName,
    connectedAt: d.connectedAt,
    lastSeenAt: d.lastSeenAt,
    ...(d.platform !== undefined ? { platform: d.platform } : {}),
  }));
  return {
    status: "online",
    focused: entry.focused,
    ...(entry.label !== undefined ? { label: entry.label } : {}),
    ...(entry.email !== undefined ? { email: entry.email } : {}),
    ...(entry.avatarUrl !== undefined ? { avatarUrl: entry.avatarUrl } : {}),
    ...(entry.lastSeenAt !== undefined ? { lastSeenAt: entry.lastSeenAt } : {}),
    devices,
  };
}

export function buildHumanMemberPresenceForChannel(
  visibleHumanMemberIds: readonly string[],
  sessions: readonly LiveHumanSessionSnapshot[],
  channelId: string,
): ReadonlyMap<string, HumanPresence> {
  const entries = mbtBuildHumanMemberPresenceForChannel(
    visibleHumanMemberIds,
    toMbtSessions(sessions),
    channelId,
  );
  const presence = new Map<string, HumanPresence>();
  for (const entry of entries) {
    presence.set(entry.memberId, toHumanPresence(entry));
  }
  return presence;
}

function isCanonicalAgentMemberPresence(channel: SerializedChannel): boolean {
  if (channel.presenceCoverage === "agents") return false;
  const presence = channel.memberPresence;
  if (!presence || typeof presence !== "object" || Array.isArray(presence)) return false;
  for (const [key, entry] of Object.entries(presence)) {
    if (!entry || entry.kind !== "agent") return false;
    if (!Array.isArray(entry.instances) || entry.instances.length !== 1) return false;
    const instance = entry.instances[0];
    if (!instance || typeof instance.id !== "string" || instance.id.trim() !== key) return false;
    if ((instance as { channelId?: unknown }).channelId !== channel.id) return false;
    if (
      (entry.usage?.quotaSource === "provider_api" || entry.usage?.quotaState) &&
      entry.usage !== instance.usage
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Reuse one session index and pre-encoded live Human entries across a catalog
 * read. Canonical Postgres-serialized Channels merge live Humans without
 * decoding and cloning every Agent Instance; legacy shapes keep the full codec.
 */
export function createChannelHumanPresenceOverlayer(
  sessions: readonly LiveHumanSessionSnapshot[],
  openChannelHumanMemberIdsBySpace: OpenChannelHumanMemberIdsBySpace,
): (channel: unknown) => unknown {
  const indexed = buildEncodedHumanPresenceIndex(toMbtSessions(sessions));
  const encodedByUserId = new Map<
    string,
    {
      memberId: string;
      focusedChannelIds: Set<string>;
      focusedEntry: ChannelMemberPresence;
      unfocusedEntry: ChannelMemberPresence;
    }
  >();
  const onlineUserIds: string[] = [];
  for (const entry of indexed) {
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
        cached = filterOnlineHumanUserIds(
          openChannelHumanMemberIdsBySpace[channel.spaceId] || [],
          onlineUserIds,
        );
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
      return overlayHumanPresenceOnChannel(
        channel,
        sessions,
        humanMemberIdsForChannel(channel, openChannelHumanMemberIdsBySpace),
      );
    }
    const onlineUsers = onlineUsersForChannel(channel);
    if (onlineUsers.length === 0) return channel;
    const memberPresence: Record<string, ChannelMemberPresence> = {};
    for (const userId of onlineUsers) {
      const cached = encodedByUserId.get(userId)!;
      memberPresence[cached.memberId] = cached.focusedChannelIds.has(channel.id)
        ? cached.focusedEntry
        : cached.unfocusedEntry;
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
  const humanPresence = buildHumanMemberPresenceForChannel(
    humanMemberIds,
    sessions,
    channel.id,
  );
  const snapshot = decodeChannelSnapshot(channel);
  const presence = reduceChannelPresence(snapshot.presence ?? emptyChannelPresence(channel.id),
    { type: "humans", humans: humanPresence });
  return encodeChannelSnapshot({ ...snapshot, presence });
}

/**
 * A presence update is shared with every authorized Human in the Channel.
 * `get-channel` is necessarily read as one concrete Human, so its result also
 * carries that reader's private projection. Never let those fields hitch a
 * ride on the shared update: clients merge-preserve their own copy when the
 * partial payload omits them.
 *
 * Nor does it say what was said: the last message, the count and the history
 * head move only with the message frames themselves. Read here they could
 * reach a client before the message did, and its list showed a message its
 * conversation had not received yet (as Telegram does, a chat's last message
 * is only ever the newest message the client holds).
 *
 * Nor does it say where the Channel's people are. Each person's live state
 * belongs to their own Runtime cell; the cell publishing this knows its
 * Agents, so the update speaks for them alone (`presenceCoverage`), and a
 * reader keeps the people it knows.
 */
export function channelForSharedPresenceFanout(
  channel: SerializedChannel,
): SerializedChannel {
  const {
    attention: _viewerAttention,
    readSequence: _viewerReadSequence,
    lastMessage: _lastMessage,
    messageCount: _messageCount,
    historyHeadSequence: _historyHeadSequence,
    memberPresence,
    ...shared
  } = channel;
  if (!memberPresence) return shared;
  const agents = Object.fromEntries(Object.entries(memberPresence).filter(([, value]) => value.kind !== "user"));
  return { ...shared, memberPresence: agents, presenceCoverage: "agents" };
}
