import type {
  FaceOf,
  LiveChannel,
  SerializedSpace,
  WorkingPresenceRecord,
} from "@xmatrix/protocol";
import { isOnlinePresence, memberPresence } from "./workspace-shell-presence";
import {
  channelOnlineAgentAvatarItems,
  formatMember,
  visibleHumanChannelMembers,
} from "./workspace-shell-recovered";

export type RailHumanCollaborator = {
  readonly key: string;
  readonly member: string;
  readonly userId: string;
  readonly displayName: string;
  readonly face: FaceOf;
  readonly isSelf: boolean;
  /** Presence dot status on `<Face>`: omitted when human presence is unknown so we never fabricate "offline". */
  readonly avatarStatus: "online" | "offline" | undefined;
  /** Single-word resting status beside the name ("Online" | "Offline" | ""). */
  readonly statusLabel: string;
  /** Active humans (online, focused, self, or carrying a live working cursor) stand alongside AI at the top. */
  readonly active: boolean;
  readonly workingCursor?: WorkingPresenceRecord;
};

export type MobileCollaboratorFace = {
  readonly key: string;
  readonly face: FaceOf;
};

function resolveHumanDisplayName(input: {
  channel: LiveChannel;
  member: string;
  presenceLabel?: string;
  cursorName?: string;
  spaceMember?: SerializedSpace["members"][number];
}): string {
  const fromPresence = input.presenceLabel?.trim();
  if (fromPresence) return fromPresence;
  const fromCursor = input.cursorName?.trim();
  if (fromCursor) return fromCursor;
  const fromSpaceName = input.spaceMember?.name?.trim();
  if (fromSpaceName) return fromSpaceName;
  const fromSpaceEmail = input.spaceMember?.email?.trim();
  if (fromSpaceEmail) return fromSpaceEmail;
  return formatMember(input.channel, input.member);
}

/**
 * Projects a Channel's human members into the same single-line Collaborators
 * grammar as AI agents: resolved display name, `<Face>`, accurate online state
 * (never marking the active viewer offline when `humansCovered === false`), and
 * live working cursor binding when present.
 */
export function buildRailHumanCollaborators(input: {
  channel: LiveChannel;
  space: SerializedSpace | null;
  currentUserId?: string;
  workingCursors?: readonly WorkingPresenceRecord[];
}): readonly RailHumanCollaborator[] {
  const { channel, space, currentUserId, workingCursors } = input;
  const spaceMembersById = new Map(
    (space?.members ?? []).map((member) => [member.userId, member] as const),
  );
  const workingCursorByUserId = new Map<string, WorkingPresenceRecord>();
  for (const record of workingCursors ?? []) {
    if (record.actor.kind === "user" && record.actor.id) {
      workingCursorByUserId.set(record.actor.id, record);
    }
  }

  const memberIds = new Set<string>(visibleHumanChannelMembers(channel, space));
  if (currentUserId) {
    memberIds.add(`user:${currentUserId}`);
  }
  for (const userId of workingCursorByUserId.keys()) {
    memberIds.add(`user:${userId}`);
  }

  const items: RailHumanCollaborator[] = [];
  for (const member of memberIds) {
    if (!member.startsWith("user:")) continue;
    const userId = member.slice(5);
    if (!userId) continue;

    const presence = memberPresence(channel, member);
    const workingCursor = workingCursorByUserId.get(userId);
    const spaceMember = spaceMembersById.get(userId);
    const isSelf = Boolean(currentUserId && userId === currentUserId);
    const displayName = resolveHumanDisplayName({
      channel,
      member,
      presenceLabel: presence.kind === "user" ? presence.label : undefined,
      cursorName: workingCursor?.actor.name,
      spaceMember,
    });

    const reportedOnline = presence.kind === "user"
      && (Boolean(presence.focused) || isOnlinePresence(presence.status));
    const reportedOffline = presence.kind === "user" && presence.status === "offline";
    const isOnline = isSelf || Boolean(workingCursor) || reportedOnline;
    const avatarStatus: "online" | "offline" | undefined = isOnline
      ? "online"
      : reportedOffline
        ? "offline"
        : undefined;
    const statusLabel = isOnline ? "Online" : reportedOffline ? "Offline" : "";

    items.push({
      key: member,
      member,
      userId,
      displayName,
      face: { kind: "user", id: userId, name: displayName },
      isSelf,
      avatarStatus,
      statusLabel,
      active: isOnline,
      workingCursor,
    });
  }

  items.sort((left, right) => {
    if (left.active !== right.active) return left.active ? -1 : 1;
    if (left.isSelf !== right.isSelf) return left.isSelf ? -1 : 1;
    const byName = left.displayName.localeCompare(right.displayName);
    if (byName !== 0) return byName;
    return left.userId.localeCompare(right.userId);
  });

  return items;
}

/** Splits human collaborators so active humans stand alongside AI at the top and offline members sit quietly below. */
export function partitionRailHumanCollaborators(
  humans: readonly RailHumanCollaborator[],
): {
  readonly activeHumans: readonly RailHumanCollaborator[];
  readonly inactiveHumans: readonly RailHumanCollaborator[];
} {
  const activeHumans: RailHumanCollaborator[] = [];
  const inactiveHumans: RailHumanCollaborator[] = [];
  for (const human of humans) {
    if (human.active) activeHumans.push(human);
    else inactiveHumans.push(human);
  }
  return { activeHumans, inactiveHumans };
}

/**
 * Compact avatar summary for the mobile top bar's Collaborators button:
 * pairs active humans and resident AI agents together (capped at 3 faces + `+N`),
 * falling back to inactive human members only if slots remain.
 */
export function buildMobileCollaboratorSummary(
  channel: LiveChannel | null,
  space: SerializedSpace | null,
  currentUserId?: string,
): {
  readonly total: number;
  readonly faces: readonly MobileCollaboratorFace[];
} {
  if (!channel) return { total: 0, faces: [] };
  const humans = buildRailHumanCollaborators({ channel, space, currentUserId });
  const { activeHumans, inactiveHumans } = partitionRailHumanCollaborators(humans);
  const agentItems = channelOnlineAgentAvatarItems(channel);

  const prioritized: MobileCollaboratorFace[] = [
    ...activeHumans.map((human) => ({ key: human.key, face: human.face })),
    ...agentItems.map((item) => {
      const presence = memberPresence(channel, item.member);
      const harness = presence.kind === "agent" ? presence.registration?.harness ?? null : null;
      return {
        key: item.key,
        face: {
          kind: "agent" as const,
          name: formatMember(channel, item.member),
          harness,
          id: item.instance.id,
        },
      };
    }),
    ...inactiveHumans.map((human) => ({ key: human.key, face: human.face })),
  ];

  return {
    total: prioritized.length,
    faces: prioritized.slice(0, 3),
  };
}
