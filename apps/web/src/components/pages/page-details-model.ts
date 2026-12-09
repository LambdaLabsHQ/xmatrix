import {
  pageAuthorLabel,
  type FaceOf,
  type PageAuthor,
  type PageTreeAgent,
  type SpaceMember,
} from "@xmatrix/protocol";
import { plainOutlineHeadingText } from "@/components/dashboard/document-heading-outline-model";
import type { PagePresenceState } from "@/lib/pages/page-client";

export interface PageCollaboratorRow {
  readonly key: string;
  readonly name: string;
  readonly status: string;
  readonly active: boolean;
  /** True while actively editing, writing, or thinking (renders with Flow's live doing ink). */
  readonly live?: boolean;
  /** Avatar presence status matching Flow's `Face` (`"online" | "busy" | "idle" | undefined`). */
  readonly avatarStatus?: "online" | "busy" | "idle";
  readonly kind?: "agent" | "user";
  readonly isSelf?: boolean;
  readonly canJump?: boolean;
  readonly instanceId?: string;
  readonly conversationId?: string;
  readonly color?: string;
  readonly face: FaceOf;
}

/** How long a freshly-emitted Agent awareness state stays active even before `usePageAgents` refreshes. */
export const AGENT_LIVE_AWARENESS_FRESH_MS = 30_000;

function matchLiveRun(
  state: PagePresenceState,
  agents: readonly PageTreeAgent[],
): PageTreeAgent | undefined {
  const user = state.user;
  if (user?.kind !== "agent") return undefined;
  return agents.find((a) =>
    (!user.conversationId || a.conversationId === user.conversationId)
    && (a.name === user.name || a.name.startsWith(`${user.name}:`)),
  );
}

/** Returns the freshest timestamp (ms) carried on an Agent's awareness state, or 0 when absent. */
export function agentAwarenessFreshTimestamp(state: PagePresenceState): number {
  let latest = typeof state.updatedAt === "number" && Number.isFinite(state.updatedAt) ? state.updatedAt : 0;
  if (Array.isArray(state.wrote)) {
    for (const item of state.wrote) {
      if (typeof item?.at === "number" && Number.isFinite(item.at) && item.at > latest) {
        latest = item.at;
      }
    }
  }
  return latest;
}

/**
 * Resolves whether a Page awareness state should render as `"active"`, `"idle"` (parked), or `null` (hidden).
 * Agents whose live Yjs awareness was freshly updated remain visible and active even before `usePageAgents`
 * finishes its periodic refresh, while stale resting carets of stopped Runs still hide cleanly.
 */
export function resolvePageCursorPresence(
  state: PagePresenceState,
  liveOnPage: readonly PageTreeAgent[],
  now = Date.now(),
): "active" | "idle" | null {
  if (state.user?.kind !== "agent") return state.idle ? "idle" : "active";
  const run = matchLiveRun(state, liveOnPage);
  const freshAt = agentAwarenessFreshTimestamp(state);
  const isFresh = freshAt > 0 && now - freshAt < AGENT_LIVE_AWARENESS_FRESH_MS;
  const isLiveVerb =
    state.activity === "editing"
    || state.activity === "writing"
    || state.activity === "thinking"
    || state.activity === "viewing";
  if (run) {
    if (run.status === "busy" || (isFresh && isLiveVerb)) return "active";
    return "idle";
  }
  return isFresh ? "active" : null;
}

export interface PageAwarenessUpdate {
  readonly revision: number;
  readonly authors: readonly PageAuthor[];
  readonly createdAt: string;
}

const FENCE_RE = /^[ \t]{0,3}(`{3,}|~{3,})/u;
const HEADING_OR_RULE_RE = /^[ \t]{0,3}(?:#{1,6}[ \t]+|[-*_]{3,}[ \t]*$)/u;
const LIST_PREFIX_RE = /^[ \t]*(?:[-*+]|\d+\.)[ \t]+/u;
const BLOCKQUOTE_PREFIX_RE = /^[ \t]*>[ \t]?/u;

const PRESENCE_ACTIVITY_LABEL: Record<NonNullable<PagePresenceState["activity"]>, string> = {
  editing: "Editing",
  writing: "Writing",
  thinking: "Thinking",
  waiting: "Waiting",
  watching: "Watching",
  viewing: "Online",
};

/**
 * Extracts a concise plain-text lead summary from a Page's Markdown body,
 * skipping fenced code blocks, headings, and horizontal rules.
 */
export function extractPageSummaryExcerpt(markdown: string | undefined, maxChars = 220): string | null {
  if (!markdown) return null;
  const lines = markdown.split(/\r?\n/u);
  const snippets: string[] = [];
  let activeFenceChar: string | null = null;
  let activeFenceLen = 0;

  for (const rawLine of lines) {
    const fence = FENCE_RE.exec(rawLine);
    if (fence) {
      const marker = fence[1]!;
      const char = marker[0]!;
      if (activeFenceChar === null) {
        activeFenceChar = char;
        activeFenceLen = marker.length;
      } else if (char === activeFenceChar && marker.length >= activeFenceLen && rawLine.trim().length === marker.length) {
        activeFenceChar = null;
        activeFenceLen = 0;
      }
      continue;
    }
    if (activeFenceChar !== null) continue;
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (snippets.length > 0 && snippets.join(" ").length >= Math.floor(maxChars * 0.55)) break;
      continue;
    }
    if (HEADING_OR_RULE_RE.test(trimmed)) continue;
    const unwrapped = plainOutlineHeadingText(
      trimmed.replace(BLOCKQUOTE_PREFIX_RE, "").replace(LIST_PREFIX_RE, ""),
    );
    if (!unwrapped) continue;
    snippets.push(unwrapped);
    if (snippets.join(" ").length >= maxChars) break;
  }

  const combined = snippets.join(" ").trim();
  if (!combined) return null;
  if (combined.length <= maxChars) return combined;
  return `${combined.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

function collaboratorKey(kind: "agent" | "user", idOrName: string): string {
  return `${kind}:${idOrName.trim().toLowerCase()}`;
}

function normalizeCollaboratorName(name: string): string {
  return name.trim().toLowerCase();
}

function agentBaseName(name: string): string {
  const normalized = normalizeCollaboratorName(name);
  const colon = normalized.indexOf(":");
  return colon > 0 ? normalized.slice(0, colon) : normalized;
}

function isLivePresenceActivity(activity: PagePresenceState["activity"] | undefined): boolean {
  return activity === "editing" || activity === "writing" || activity === "thinking";
}

export function buildPageCollaborators({
  present,
  presentFace,
  awarenessUpdates,
  members,
  currentUser,
  currentUserActivity,
  liveOnPage = [],
}: {
  readonly present: readonly { readonly state: PagePresenceState }[];
  readonly presentFace: (state: PagePresenceState) => FaceOf;
  readonly awarenessUpdates: readonly PageAwarenessUpdate[];
  readonly members: readonly SpaceMember[];
  readonly currentUser?: { readonly id?: string; readonly name?: string } | null;
  readonly currentUserActivity?: PagePresenceState["activity"];
  readonly liveOnPage?: readonly PageTreeAgent[];
}): PageCollaboratorRow[] {
  const activeHumans: PageCollaboratorRow[] = [];
  const liveAgents: PageCollaboratorRow[] = [];
  const inactiveRows: PageCollaboratorRow[] = [];
  const seenKeys = new Set<string>();
  const seenNames = new Set<string>();
  const seenLiveAgentBases = new Set<string>();

  const markSeen = (kind: "agent" | "user", key: string, name: string, isLiveAgent = false) => {
    seenKeys.add(key);
    const norm = normalizeCollaboratorName(name);
    if (norm) seenNames.add(`${kind}:${norm}`);
    if (isLiveAgent && norm) seenLiveAgentBases.add(agentBaseName(norm));
  };

  const alreadySeen = (kind: "agent" | "user", key: string, name: string, matchAgentBase = false): boolean => {
    if (seenKeys.has(key)) return true;
    const norm = normalizeCollaboratorName(name);
    if (norm && seenNames.has(`${kind}:${norm}`)) return true;
    if (matchAgentBase && kind === "agent" && norm && seenLiveAgentBases.has(agentBaseName(norm))) return true;
    return false;
  };

  const selfId = currentUser?.id?.trim() || "";
  const selfName = currentUser?.name?.trim() || "";
  const selfInPresent = Boolean(
    (selfId || selfName) && present.some(({ state }) => {
      const u = state.user;
      if (!u || u.kind === "agent") return false;
      if (selfId && u.id && u.id === selfId) return true;
      return Boolean(selfName && normalizeCollaboratorName(u.name) === normalizeCollaboratorName(selfName));
    }),
  );

  // Include the signed-in viewer first when `usePresence` excludes self, matching Flow's Collaborators rail.
  if (!selfInPresent && (selfId || selfName)) {
    const label = selfName || "You";
    const key = collaboratorKey("user", selfId || label);
    const live = isLivePresenceActivity(currentUserActivity);
    const status = currentUserActivity ? PRESENCE_ACTIVITY_LABEL[currentUserActivity] : "Online";
    markSeen("user", key, label);
    activeHumans.push({
      key,
      name: label,
      status,
      active: true,
      live,
      avatarStatus: "online",
      kind: "user",
      isSelf: true,
      canJump: false,
      face: { kind: "user", id: selfId || label, name: label },
    });
  }

  for (const { state } of present) {
    const u = state.user;
    if (!u) continue;
    const kind = u.kind === "agent" ? "agent" : "user";
    const key = collaboratorKey(kind, u.id || u.name);
    if (alreadySeen(kind, key, u.name)) continue;
    const active = !state.idle;
    const live = active && isLivePresenceActivity(state.activity);
    const status = state.idle
      ? "Away"
      : (state.activity ? PRESENCE_ACTIVITY_LABEL[state.activity] : "Online");
    const isSelf = kind === "user" && Boolean(
      (selfId && u.id === selfId)
      || (selfName && normalizeCollaboratorName(u.name) === normalizeCollaboratorName(selfName)),
    );
    markSeen(kind, key, u.name, kind === "agent");
    const matchedRun = kind === "agent" ? matchLiveRun(state, liveOnPage) : undefined;
    const conversationId = matchedRun?.conversationId ?? (typeof u.conversationId === "string" && u.conversationId ? u.conversationId : undefined);
    const row: PageCollaboratorRow = {
      key,
      name: u.name,
      status,
      active,
      live,
      avatarStatus: state.idle ? "idle" : (kind === "agent" && live ? "busy" : "online"),
      kind,
      isSelf,
      canJump: true,
      ...(matchedRun?.instanceId ? { instanceId: matchedRun.instanceId } : {}),
      ...(conversationId ? { conversationId } : {}),
      ...(u.color ? { color: u.color } : {}),
      face: presentFace(state),
    };
    if (kind === "agent") {
      liveAgents.push(row);
    } else if (active) {
      activeHumans.push(row);
    } else {
      inactiveRows.push(row);
    }
  }

  liveAgents.sort((a, b) => Number(b.active) - Number(a.active) || Number(Boolean(b.live)) - Number(Boolean(a.live)));

  const latestByAuthor = new Map<string, { author: PageAuthor; revision: number }>();
  for (const update of awarenessUpdates) {
    for (const author of update.authors) {
      const kind = author.kind === "agent" ? "agent" : "user";
      const key = collaboratorKey(kind, author.id || pageAuthorLabel(author));
      const prev = latestByAuthor.get(key);
      if (!prev || update.revision > prev.revision) {
        latestByAuthor.set(key, { author, revision: update.revision });
      }
    }
  }

  const sortedRecent = [...latestByAuthor.entries()].sort((a, b) => b[1].revision - a[1].revision);
  for (const [key, { author, revision }] of sortedRecent) {
    const kind = author.kind === "agent" ? "agent" : "user";
    const label = pageAuthorLabel(author);
    if (alreadySeen(kind, key, label, true)) continue;
    markSeen(kind, key, label);
    inactiveRows.push({
      key,
      name: label,
      status: `Edited r${revision}`,
      active: false,
      live: false,
      avatarStatus: undefined,
      kind,
      canJump: false,
      face: kind === "agent"
        ? { kind: "agent", name: label, id: author.id }
        : { kind: "user", id: author.id, name: label },
    });
  }

  const count = () => activeHumans.length + liveAgents.length + inactiveRows.length;
  for (const member of members) {
    const memberName = member.name || member.handle || member.email || "Member";
    const key = collaboratorKey("user", member.userId || memberName);
    if (alreadySeen("user", key, memberName)) continue;
    markSeen("user", key, memberName);
    inactiveRows.push({
      key,
      name: memberName,
      status: "Member",
      active: false,
      live: false,
      avatarStatus: undefined,
      kind: "user",
      canJump: false,
      face: {
        kind: "user",
        id: member.userId,
        name: memberName,
      },
    });
    if (count() >= 8) break;
  }

  return [...activeHumans, ...liveAgents, ...inactiveRows];
}
