"use client";

import {
  WEB_PROXY_ROUTES,
  plainPreviewText,
  type AgentRegistrationSummary,
  type ChannelMessage,
  type ChannelSnapshot,
  type ObservabilityEvent,
  type PageSummary,
  type SerializedAgent,
  type SerializedMachineDaemon,
  type SerializedSpace,
  type SerializedWorkspace,
} from "@xmatrix/protocol";
import {
  Building,
  Bot,
  FileText,
  Hash,
  HardDrive,
  MessageSquare,
  Radio,
  UserRound,
} from "lucide-react";
import { workspaceKey } from "@/components/dashboard/agent-workspaces";
import { channelTitle } from "@/components/dashboard/channel-links";
import type { DesktopContext } from "@/lib/desktop/bridge";
import { readScopedStorage, writeScopedStorage } from "@/lib/user-space-local-state";
import {
  isLiveMachineDaemon,
  machineIdentityKeys,
  normalizedMachineKeys,
  preferredMachineDaemon,
} from "./machine-daemon-presence";
import { commentBodyForPreview } from "./reduction-request";
import { formatZonedDateTime } from "./time-display";
import { registrationTupleId } from "./use-registration-command";
import {
  rankSearchResults,
  searchActivityMs,
  searchMatchTier,
  type SearchMatchTier,
} from "./workspace-search-rank";
import {
  CHANNEL_MENTION_CLEARED_STORAGE_PREFIX,
  WORKING_SPACE_KV_KEY,
  WORKING_SPACE_STORAGE_PREFIX,
} from "./workspace-shell-constants";
import { metadataBoolean, metadataString } from "./workspace-shell-formatters";
import type { LocalManagedAgent, MachineSummary } from "./workspace-shell-helpers";
import { shortId } from "./workspace-shell-message-model";
import { relativeTime } from "./workspace-shell-presence";
import {
  channelMatchesSearch,
  channelReadCountsStorageKey,
  normalizeChannelSearchText,
  type WorkspaceSearchResult,
} from "./workspace-shell-search-model";

export type { ChannelTreeNode, WorkspaceSearchResult } from "./workspace-shell-search-model";
export {
  channelMatchesSearch,
  channelReadCountsStorageKey,
  normalizeChannelSearchText,
} from "./workspace-shell-search-model";
export { isLiveMachineDaemon, machineIdentityKeys, preferredMachineDaemon } from "./machine-daemon-presence";

// Pure helpers inlined here to avoid helpers-extra <-> recovered import cycles.
// Canonical exports for the rest of the shell remain in workspace-shell-recovered.

function formatDateTime(value: string): string {
  if (!Number.isFinite(Date.parse(value))) return "Unavailable";
  return formatZonedDateTime(value, undefined, undefined, { month: "short" });
}

export function eventMetadataString(event: { metadata?: Record<string, unknown> | null }, key: string): string {
  const value = event.metadata?.[key];
  return typeof value === "string" ? value : "";
}

function eventLabel(event: { type: string; metadata?: Record<string, unknown> | null }): string {
  if (event.type === "channel_mention") {
    return event.metadata?.reason === "reply" ? "replied to you" : "mentioned you";
  }
  return event.type === "channel_attention_updated" ? "mentioned you" : event.type.replace(/_/g, " ");
}

export function localWorkspacesForDesktop(
  workspaces: SerializedWorkspace[],
  context: DesktopContext | null,
): SerializedWorkspace[] {
  const localKeys = machineIdentityKeys({ machineId: context?.machineId });
  if (localKeys.length === 0) return [];
  return workspaces.filter((workspace) =>
    machineIdentityKeys({ machineId: workspace.machineId }).some((key) => localKeys.includes(key)),
  );
}

/** This Space's registrations whose harness runs on this machine. */
export function buildLocalManagedAgents(
  registrations: AgentRegistrationSummary[],
  context: DesktopContext | null,
): LocalManagedAgent[] {
  if (!context?.machineId) return [];
  return registrations
    .filter((registration) => registration.key.machineId === context.machineId)
    .map((registration) => ({
      id: registrationTupleId(registration.key),
      name: registration.displayName,
      harness: registration.key.harness,
      registration,
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

export function buildMachineSummaries(
  daemons: SerializedMachineDaemon[],
  workspaces: SerializedWorkspace[],
  desktopContext: DesktopContext | null,
): MachineSummary[] {
  const machines = new Map<string, MachineSummary>();
  const ensureMachine = (keys: string[], name?: string) => {
    const normalizedKeys = normalizedMachineKeys(keys);
    if (!normalizedKeys.length) return undefined;
    const existing = normalizedKeys.map((key) => machines.get(key)).find((m): m is MachineSummary => Boolean(m));
    if (existing) {
      if (existing.name === "Unnamed machine" && name) existing.name = name;
      for (const key of normalizedKeys) machines.set(key, existing);
      return existing;
    }
    const id = normalizedKeys[0];
    const machine: MachineSummary = {
      id,
      name: name || "Unnamed machine",
      machineId: id,
      status: "offline",
      workspaces: [],
    };
    for (const key of normalizedKeys) machines.set(key, machine);
    return machine;
  };

  for (const workspace of workspaces) {
    const machine = ensureMachine(machineIdentityKeys({ machineId: workspace.machineId }));
    if (!machine) continue;
    machine.workspaces.push(workspace);
    machine.lastSeenAt = latestIso(machine.lastSeenAt, workspace.lastSeenAt);
  }

  for (const daemon of daemons) {
    const machine = ensureMachine(machineIdentityKeys({ machineId: daemon.machineId }), daemon.machineName);
    if (!machine) continue;
    if (daemon.machineName) machine.name = daemon.machineName;
    if (daemon.machineId) machine.machineId = daemon.machineId;
    if (daemon.parentMachineId) machine.parentMachineId = daemon.parentMachineId;
    if (daemon.autoAssign === false) machine.autoAssign = false;
    if (daemon.activeRuns !== undefined) machine.activeRuns = daemon.activeRuns;
    machine.daemon = preferredMachineDaemon(machine.daemon, daemon);
    machine.daemonVersion = daemon.daemonVersion || metadataString(daemon.metadata, "xmatrixDaemonVersion") || machine.daemonVersion;
    machine.cliVersion = daemon.cliVersion || metadataString(daemon.metadata, "xmatrixCliVersion") || machine.cliVersion;
    machine.appVersion = daemon.appVersion || metadataString(daemon.metadata, "xmatrixAppVersion") || machine.appVersion;
    machine.daemonServiceManager = metadataString(daemon.metadata, "daemonServiceManager") || machine.daemonServiceManager;
    const watchdog = metadataBoolean(daemon.metadata, "watchdog");
    if (watchdog !== undefined) machine.watchdog = watchdog;
    machine.lastSeenAt = latestIso(machine.lastSeenAt, daemon.lastSeenAt || daemon.connectedAt);
    if (isLiveMachineDaemon(daemon)) machine.status = "online";
  }

  if (desktopContext) {
    const localMachine = ensureMachine(machineIdentityKeys({ machineId: desktopContext.machineId }));
    if (localMachine) localMachine.appVersion = desktopContext.version || localMachine.appVersion;
  }

  return Array.from(new Set(machines.values())).sort((left, right) =>
    left.status !== right.status ? (left.status === "online" ? -1 : 1) : left.name.localeCompare(right.name),
  );
}

export function latestIso(left: string | undefined, right: string | undefined): string | undefined {
  if (!left) return right;
  if (!right) return left;
  return Date.parse(right) > Date.parse(left) ? right : left;
}

export function sortSpaces(spaces: SerializedSpace[]): SerializedSpace[] {
  return [...spaces].sort((a, b) => a.name.localeCompare(b.name));
}

export function sortProjects(projects: SerializedWorkspace[]): SerializedWorkspace[] {
  return [...projects].sort((a, b) =>
    (new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime()) || a.displayName.localeCompare(b.displayName),
  );
}

export function sortChannels<C extends ChannelSnapshot>(channels: readonly C[]): C[] {
  return [...channels].sort(compareChannelsForSidebar);
}

// Channel snapshots are immutable; cache parsed ordering timestamps per row without retaining discarded snapshots.
const channelSortTimes = new WeakMap<ChannelSnapshot, { recent: number; pinned: number }>();

function channelSortTimestamps(channel: ChannelSnapshot) {
  let times = channelSortTimes.get(channel);
  if (!times) {
    const pinnedAt = channel.metadata?.pinnedAt ?? channel.metadata?.pinned_at;
    times = {
      recent: Math.max(timestampMs(channel.lastMessage?.sentAt), timestampMs(channel.updatedAt), timestampMs(channel.createdAt)),
      pinned: typeof pinnedAt === "string" ? timestampMs(pinnedAt) : 0,
    };
    channelSortTimes.set(channel, times);
  }
  return times;
}

export function compareChannelsForSidebar(a: ChannelSnapshot, b: ChannelSnapshot): number {
  const leftPinned = channelIsPinned(a);
  const rightPinned = channelIsPinned(b);
  if (leftPinned !== rightPinned) return rightPinned ? 1 : -1;
  if (leftPinned && rightPinned) {
    const byPinnedAt = channelPinnedAtMs(b) - channelPinnedAtMs(a);
    if (byPinnedAt !== 0) return byPinnedAt;
  }
  return compareChannelsByRecentActivity(a, b);
}

/** Ranks Channels newest activity first. */
export function compareChannelsByRecentActivity(a: ChannelSnapshot, b: ChannelSnapshot): number {
  return (channelRecentActivityMs(b) - channelRecentActivityMs(a)) || channelTitle(a).localeCompare(channelTitle(b));
}

/** A catalog page's loaded rows in the order their own times read; pinned rows keep the lead. */
export function rankCatalogChannels(
  channels: readonly ChannelSnapshot[],
  pinnedChannelIds: readonly string[],
): ChannelSnapshot[] {
  const pinRank = new Map(pinnedChannelIds.map((id, index) => [id, index]));
  const rank = (channel: ChannelSnapshot) => pinRank.get(channel.id) ?? pinnedChannelIds.length;
  return [...channels].sort((a, b) => rank(a) - rank(b) || channelRecentActivityMs(b) - channelRecentActivityMs(a));
}

export function channelRecentActivityMs(channel: ChannelSnapshot): number {
  return channelSortTimestamps(channel).recent;
}

export function channelIsPinned(channel: ChannelSnapshot): boolean {
  const { metadata } = channel;
  return metadata?.pinned === true || metadata?.isPinned === true || Boolean(channelPinnedAtMs(channel));
}

export function channelPinnedAtMs(channel: ChannelSnapshot): number {
  return channelSortTimestamps(channel).pinned;
}

export function timestampMs(value: string | undefined): number {
  if (!value) return 0;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

export function isThreadChannel(channel: ChannelSnapshot): boolean {
  return (
    channel.metadata?.kind === "thread" ||
    Boolean(metadataString(channel.metadata, "threadRootMessageId")) ||
    Boolean(metadataString(channel.metadata, "threadRootChannelId"))
  );
}

export function quickOpenChannelSubtitle(
  channel: ChannelSnapshot,
  spaces: SerializedSpace[],
  channels: ChannelSnapshot[] = [],
): string {
  const space = spaces.find((item) => item.id === channel.spaceId);
  const thread = isThreadChannel(channel);
  const parentId = thread ? metadataString(channel.metadata, "threadRootChannelId") : "";
  const parent = parentId ? channels.find((item) => item.id === parentId) : undefined;
  const threadPreview = thread
    ? [metadataString(channel.metadata, "threadRootAuthor"), metadataString(channel.metadata, "threadRootPreview")]
        .filter(Boolean)
        .join(": ")
    : "";
  return [
    thread ? (parent ? `in #${channelTitle(parent)}` : space?.name || "thread") : (space?.name || "space"),
    threadPreview || channel.summary || channel.topic,
    channel.updatedAt ? `updated ${relativeTime(channel.updatedAt)}` : undefined,
  ].filter(Boolean).join(" - ");
}

export function buildWorkspaceSearchResults({
  query,
  channels,
  spaces,
  agents,
  projects,
  machineDaemons,
  events,
  messages,
  pages = [],
}: {
  query: string;
  channels: ChannelSnapshot[];
  spaces: SerializedSpace[];
  agents: SerializedAgent[];
  projects: SerializedWorkspace[];
  machineDaemons: SerializedMachineDaemon[];
  events: ObservabilityEvent[];
  messages: ChannelMessage[];
  /** Titles of pages this reader can already see. Bodies come from the Hub search. */
  pages?: readonly PageSummary[];
}): WorkspaceSearchResult[] {
  const normalizedQuery = normalizeChannelSearchText(query);
  if (!normalizedQuery) return [];

  const results: WorkspaceSearchResult[] = [];
  const channelById = new Map(channels.map((channel) => [channel.id, channel]));
  const seenMessages = new Set<string>();
  const matches = (...parts: Array<string | undefined>) =>
    normalizeChannelSearchText(parts.filter(Boolean).join(" ")).includes(normalizedQuery);
  /** Ranks by the title shown unless the match was only in a message's text. */
  const push = (result: Omit<WorkspaceSearchResult, "rank">, activityMs = 0, tier?: SearchMatchTier) => {
    results.push({ ...result, rank: { tier: tier ?? searchMatchTier(normalizedQuery, result.title), activityMs } });
  };

  for (const channel of channels) {
    if (channelMatchesSearch(channel, normalizedQuery)) {
      push({
        id: `channel:${channel.id}`,
        kind: "channel",
        title: `#${channelTitle(channel)}`,
        subtitle: quickOpenChannelSubtitle(channel, spaces, channels),
        channelId: channel.id,
      }, channelRecentActivityMs(channel));
    }
    const last = channel.lastMessage;
    if (!last?.messageId || seenMessages.has(last.messageId)) continue;
    const preview = plainPreviewText(last.bodyPreview ?? "");
    if (!matches(preview, last.from?.label)) continue;
    seenMessages.add(last.messageId);
    push({
      id: `message:${last.messageId}`,
      kind: "message",
      title: preview.trim() || "Message",
      subtitle: `${last.from?.label || "Someone"} in #${channelTitle(channel)} - ${formatDateTime(last.sentAt)}`,
      channelId: channel.id,
      messageId: last.messageId,
    }, searchActivityMs(last.sentAt), 3);
  }

  for (const message of messages) {
    if (seenMessages.has(message.messageId)) continue;
    const channel = channelById.get(message.channelId);
    const attachmentNames = (message.attachments ?? []).map((attachment) => attachment.name);
    const body = commentBodyForPreview(message.body);
    if (!matches(body, message.from.label, message.from.email, ...attachmentNames, channel ? channelTitle(channel) : "")) continue;
    seenMessages.add(message.messageId);
    push({
      id: `message:${message.messageId}`,
      kind: "message",
      title: body.trim() || attachmentNames.find((name) => name.trim()) || "Attachment",
      subtitle: `${message.from.label} in #${channel ? channelTitle(channel) : shortId(message.channelId)} - ${formatDateTime(message.sentAt)}`,
      channelId: message.channelId,
      messageId: message.messageId,
    }, searchActivityMs(message.sentAt), 3);
  }

  for (const page of pages) {
    if (!matches(page.title)) continue;
    push({
      id: `page:${page.pageId}`,
      kind: "page",
      title: page.title,
      subtitle: "Page",
      pageId: page.pageId,
    }, searchActivityMs(page.updatedAt));
  }

  for (const space of spaces) {
    if (matches(space.name, space.id)) {
      push({
        id: `space:${space.id}`,
        kind: "space",
        title: space.name,
        subtitle: "Space",
        channelId: channels.find((item) => item.spaceId === space.id)?.id,
      });
    }
    for (const member of space.members) {
      const title = member.name?.trim() || member.handle?.trim() || member.email?.trim() || shortId(member.userId);
      if (!matches(member.name, member.email, member.handle, member.handle ? `@${member.handle}` : undefined, member.role)) continue;
      const extra = [
        member.email && member.email !== title ? member.email : undefined,
        member.handle && member.handle !== title ? `@${member.handle}` : undefined,
      ].filter(Boolean);
      push({
        id: `member:${space.id}:${member.userId}`,
        kind: "member",
        title,
        subtitle: [`${member.role} in ${space.name}`, ...extra].join(" · "),
        userId: member.userId,
        spaceId: space.id,
      });
    }
  }

  for (const agent of agents) {
    if (!matches(agent.name, agent.email, agent.status, agent.activity, agent.id)) continue;
    push({
      id: `agent:${agent.id}`,
      kind: "agent",
      title: agent.name,
      subtitle: [agent.status, agent.activity, agent.email].filter(Boolean).join(" - "),
    });
  }

  for (const project of projects) {
    if (matches(project.displayName, project.hostName, project.hostId, project.canonicalCwd)) {
      push(workspaceSearchResult(project));
    }
  }

  for (const daemon of machineDaemons) {
    const hostName = daemon.hostName || metadataString(daemon.metadata, "hostName");
    if (matches(daemon.name, daemon.status, daemon.activity, daemon.machineId, daemon.hostId, hostName)) {
      push(machineSearchResult(daemon));
    }
  }

  for (const event of events) {
    if (!matches(event.type, event.agentName, event.channelId, eventMetadataString(event, "summary"))) continue;
    const channel = event.channelId ? channelById.get(event.channelId) : undefined;
    push({
      id: `event:${event.id}`,
      kind: "event",
      title: eventLabel(event),
      subtitle: `${channel ? `#${channelTitle(channel)} - ` : ""}${formatDateTime(event.timestamp)}`,
      channelId: event.channelId,
    }, searchActivityMs(event.timestamp), 3);
  }

  return rankSearchResults(results, (result) => result.rank).slice(0, 80);
}

const SEARCH_RESULT_ICONS: Record<WorkspaceSearchResult["kind"], React.ComponentType<{ className?: string }>> = {
  channel: Hash,
  page: FileText,
  member: UserRound,
  message: MessageSquare,
  agent: Bot,
  space: Building,
  machine: HardDrive,
  event: Radio,
};

export function searchResultIcon(kind: WorkspaceSearchResult["kind"]): React.ComponentType<{ className?: string }> {
  return SEARCH_RESULT_ICONS[kind] ?? Radio;
}

export function scrollActiveCommandResultIntoView(element: HTMLButtonElement | null | undefined) {
  element?.scrollIntoView({ block: "nearest" });
}

export function latestSequence(messages: ChannelMessage[]): number {
  return messages.reduce((max, message) => Math.max(max, message.sequence || 0), 0);
}

export function earliestPositiveSequence(messages: ChannelMessage[]): number | undefined {
  let earliest = Number.POSITIVE_INFINITY;
  for (const message of messages) {
    if (message.sequence !== undefined && Number.isSafeInteger(message.sequence) && message.sequence >= 1) {
      earliest = Math.min(earliest, message.sequence);
    }
  }
  return Number.isFinite(earliest) ? earliest : undefined;
}

export function historyMessageCountEstimate(messages: ChannelMessage[]): number {
  return Math.max(latestSequence(messages), messages.length);
}

export function isOwnChannelMessage(message: ChannelMessage, userId: string): boolean {
  return (
    message.from.kind === "user" &&
    (message.from.userId === userId || message.from.identityId === `user:${userId}`)
  );
}

export function channelUnreadCount(
  channel: ChannelSnapshot,
  readCounts: Record<string, number>,
  readCountsBaselineReady: boolean,
): number {
  if (channel.messageCount === undefined) return 0;
  const readCount = channel.readSequence ?? readCounts[channel.id] ?? (readCountsBaselineReady ? 0 : channel.messageCount);
  return Math.max(0, channel.messageCount - readCount);
}

/** The unread count of the Channel as a row holds it. */
export function rowUnreadCount(
  channel: ChannelSnapshot,
  listed: ChannelSnapshot,
  listedCount: number,
  readCount: number | undefined,
  readCountsBaselineReady: boolean | undefined,
): number {
  if (channel === listed || readCountsBaselineReady === undefined) return listedCount;
  return channelUnreadCount(channel, readCount === undefined ? {} : { [channel.id]: readCount }, readCountsBaselineReady);
}

function unreadAttentionIsMention(attention: ChannelSnapshot["attention"]): boolean {
  if (!attention || attention.unreadAttentionCount <= 0) return false;
  if (attention.triggerKinds?.includes("mention") || attention.primaryTriggerKind === "mention") return true;
  return !attention.primaryTriggerKind && (!attention.triggerKinds || attention.triggerKinds.length === 0);
}

export function channelHasUnreadMention(
  channel: ChannelSnapshot,
  events: readonly ObservabilityEvent[],
  mentionClearedAt: Record<string, number>,
  unreadCount: number,
): boolean {
  if (channel.attention) return unreadAttentionIsMention(channel.attention);
  return unreadCount > 0 && latestChannelMentionTimestampMs(channel.id, events) > (mentionClearedAt[channel.id] || 0);
}

export function latestChannelMentionTimestampMs(channelId: string, events: readonly ObservabilityEvent[]): number {
  let latest = 0;
  for (const event of events) {
    if (event.type === "channel_mention" && event.channelId === channelId) {
      latest = Math.max(latest, timestampMs(event.timestamp));
    }
  }
  return latest;
}

function readNonNegativeNumberMap(key: string): Record<string, number> {
  const raw = readScopedStorage(key);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [k, value] of Object.entries(parsed)) {
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) out[k] = value;
    }
    return out;
  } catch {
    return {};
  }
}

export function readChannelReadCounts(userId: string): Record<string, number> {
  return readNonNegativeNumberMap(channelReadCountsStorageKey(userId));
}

export function writeChannelReadCounts(userId: string, readCounts: Record<string, number>) {
  writeScopedStorage(channelReadCountsStorageKey(userId), JSON.stringify(readCounts));
}

export function workingSpaceStorageKey(userId: string): string {
  return `${WORKING_SPACE_STORAGE_PREFIX}${userId}`;
}

export function readWorkingSpaceCache(userId: string): string | null {
  const raw = readScopedStorage(workingSpaceStorageKey(userId));
  return raw && raw.trim() ? raw : null;
}

/** Whether the loaded Space list can be treated as authoritative for the signed-in user. */
export function spacesAuthorityReady(spacesLoadedUserId: string | null, authenticatedUserId: string | null): boolean {
  return Boolean(authenticatedUserId) && spacesLoadedUserId === authenticatedUserId;
}

/** Which Space the shell is in. Every branch except the cold-start fallback is authority-checked. */
export function resolveCurrentSpaceId({
  pendingExplicitSpaceId,
  routeSpaceId,
  workingSpaceId,
  selectedChannelSpaceId,
  spaces,
  spacesLoaded,
}: {
  pendingExplicitSpaceId: string | null;
  routeSpaceId: string | null;
  workingSpaceId: string | null;
  selectedChannelSpaceId: string | null;
  spaces: SerializedSpace[];
  spacesLoaded: boolean;
}): string | null {
  const loaded = (id: string | null) => Boolean(id) && spaces.some((space) => space.id === id);
  return (
    (loaded(pendingExplicitSpaceId) ? pendingExplicitSpaceId : null) ||
    routeSpaceId ||
    (loaded(workingSpaceId) ? workingSpaceId : null) ||
    selectedChannelSpaceId ||
    spaces[0]?.id ||
    (spacesLoaded ? null : workingSpaceId) ||
    null
  );
}

const LAST_CONVERSATION_STORAGE_PREFIX = "xmatrix:last-conversation:";
const CONVERSATION_ADDRESS = /^\/app\/[^/?#]+\/channels\/[^/?#]+$/u;

export function conversationAddress(location: string): string | null {
  const path = location.split(/[?#]/u)[0];
  return CONVERSATION_ADDRESS.test(path) ? path : null;
}

export function readLastConversation(userId: string): string | null {
  return conversationAddress(readScopedStorage(`${LAST_CONVERSATION_STORAGE_PREFIX}${userId}`) ?? "");
}

export function writeLastConversation(userId: string, address: string) {
  writeScopedStorage(`${LAST_CONVERSATION_STORAGE_PREFIX}${userId}`, address);
}

export function writeWorkingSpaceCache(userId: string, spaceId: string) {
  writeScopedStorage(workingSpaceStorageKey(userId), spaceId);
}

export async function persistWorkingSpace(
  token: string,
  spaceId: string,
  transport: typeof globalThis.fetch,
): Promise<void> {
  try {
    await transport(WEB_PROXY_ROUTES.shared_memory, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ key: WORKING_SPACE_KV_KEY, value: spaceId }),
      cache: "no-store",
    });
  } catch {
    // best-effort; the localStorage mirror still carries it on this device
  }
}

export function readChannelMentionClearedAt(userId: string): Record<string, number> {
  return readNonNegativeNumberMap(channelMentionClearedStorageKey(userId));
}

export function writeChannelMentionClearedAt(userId: string, clearedAt: Record<string, number>) {
  writeScopedStorage(channelMentionClearedStorageKey(userId), JSON.stringify(clearedAt));
}

export function channelMentionClearedStorageKey(userId: string): string {
  return `${CHANNEL_MENTION_CLEARED_STORAGE_PREFIX}${userId}`;
}

export function workspaceSearchResult(project: SerializedWorkspace): Omit<WorkspaceSearchResult, "rank"> {
  return {
    id: `workspace:${workspaceKey(project)}`,
    kind: "machine",
    title: project.displayName,
    subtitle: [project.hostName || project.hostId, project.canonicalCwd].filter(Boolean).join(" - "),
  };
}

export function machineSearchResult(daemon: SerializedMachineDaemon): Omit<WorkspaceSearchResult, "rank"> {
  const hostName = daemon.hostName || metadataString(daemon.metadata, "hostName");
  return {
    id: `machine:${daemon.id}`,
    kind: "machine",
    title: daemon.name,
    subtitle: [daemon.status, daemon.activity, hostName || daemon.hostId].filter(Boolean).join(" - "),
  };
}
