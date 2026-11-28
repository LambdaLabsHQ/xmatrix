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

function groupSessionsByUserId(
  sessions: readonly LiveHumanSessionSnapshot[],
): Map<string, LiveHumanSessionSnapshot[]> {
  const sessionsByUserId = new Map<string, LiveHumanSessionSnapshot[]>();
  for (const session of sessions) {
    const userId = session.userId.startsWith("user:")
      ? session.userId.slice("user:".length)
      : session.userId;
    const list = sessionsByUserId.get(userId) || [];
    list.push(session);
    sessionsByUserId.set(userId, list);
  }
  return sessionsByUserId;
}

function buildHumanPresenceBase(
  userId: string,
  userSessions: readonly LiveHumanSessionSnapshot[],
): Omit<HumanPresence, "focused"> {
  const latest = [...userSessions].sort((left, right) =>
    right.lastSeenAt.localeCompare(left.lastSeenAt)
  )[0];
  // Room-era listing only surfaced labeled device instances (client without
  // label is still online at the member level, but not a named instance row).
  const devices = userSessions
    .filter((session) => Boolean(session.deviceLabel?.trim()))
    .map((session, index) => ({
      id: `human:${userId}:${session.deviceClient || "device"}:${index}`,
      status: "online" as const,
      label: session.deviceLabel!.trim(),
      hostName: session.deviceClient || session.platform || "web",
      connectedAt: session.lastSeenAt,
      lastSeenAt: session.lastSeenAt,
      ...(session.platform ? { platform: session.platform } : {}),
    }));
  // Runtime presence reports liveness only. Human identity and offline
  // membership come from the product directory, so omit offline rows.
  const label = latest?.name || latest?.email;
  return {
    status: "online",
    ...(label ? { label } : {}),
    ...(latest?.email ? { email: latest.email } : {}),
    ...(latest?.avatarUrl ? { avatarUrl: latest.avatarUrl } : {}),
    ...(latest?.lastSeenAt ? { lastSeenAt: latest.lastSeenAt } : {}),
    devices,
  };
}

export function buildHumanMemberPresenceForChannel(
  visibleHumanMemberIds: readonly string[],
  sessions: readonly LiveHumanSessionSnapshot[],
  channelId: string,
): ReadonlyMap<string, HumanPresence> {
  const sessionsByUserId = groupSessionsByUserId(sessions);
  const presence = new Map<string, HumanPresence>();
  for (const userId of visibleHumanUserIds(visibleHumanMemberIds)) {
    const userSessions = sessionsByUserId.get(userId);
    if (!userSessions || userSessions.length === 0) continue;
    presence.set(`user:${userId}`, {
      ...buildHumanPresenceBase(userId, userSessions),
      focused: userSessions.some((session) => session.focusedChannelId === channelId),
    });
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
  const sessionsByUserId = groupSessionsByUserId(sessions);
  const encodedByUserId = new Map<
    string,
    {
      memberId: string;
      focusedChannelIds: Set<string>;
      focusedEntry: ChannelMemberPresence;
      unfocusedEntry: ChannelMemberPresence;
    }
  >();
  for (const [userId, userSessions] of sessionsByUserId) {
    const { devices, ...base } = buildHumanPresenceBase(userId, userSessions);
    const instances = devices.map((device) => ({ ...device }));
    const focusedChannelIds = new Set<string>();
    for (const session of userSessions) {
      if (session.focusedChannelId) focusedChannelIds.add(session.focusedChannelId);
    }
    encodedByUserId.set(userId, {
      memberId: `user:${userId}`,
      focusedChannelIds,
      focusedEntry: { ...base, focused: true, kind: "user", instances },
      unfocusedEntry: { ...base, focused: false, kind: "user", instances },
    });
  }
  const openOnlineUsersBySpace = new Map<string, string[]>();
  const onlineUsersForIds = (memberIds: readonly string[]): string[] => {
    if (encodedByUserId.size === 0 || memberIds.length === 0) return [];
    const seen = new Set<string>();
    const online: string[] = [];
    for (const memberId of memberIds) {
      if (!memberId.startsWith("user:")) continue;
      const userId = memberId.slice("user:".length);
      if (!userId || seen.has(userId) || !encodedByUserId.has(userId)) continue;
      seen.add(userId);
      online.push(userId);
    }
    return online;
  };
  const onlineUsersForChannel = (channel: SerializedChannel): string[] => {
    if (encodedByUserId.size === 0) return [];
    if (channel.mode === "open") {
      let cached = openOnlineUsersBySpace.get(channel.spaceId);
      if (!cached) {
        cached = onlineUsersForIds(openChannelHumanMemberIdsBySpace[channel.spaceId] || []);
        openOnlineUsersBySpace.set(channel.spaceId, cached);
      }
      return cached;
    }
    return onlineUsersForIds(channel.visibleHumanMemberIds || []);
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
  const userIds = new Set<string>();
  for (const memberId of visibleHumanMemberIds) {
    if (!memberId.startsWith("user:")) continue;
    const userId = memberId.slice("user:".length);
    if (userId) userIds.add(userId);
  }
  return Array.from(userIds);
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
