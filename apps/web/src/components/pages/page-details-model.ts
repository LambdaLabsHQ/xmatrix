import {
  pageAuthorLabel,
  type FaceOf,
  type PageAuthor,
  type SpaceMember,
} from "@xmatrix/protocol";
import { plainOutlineHeadingText } from "@/components/dashboard/document-heading-outline-model";
import type { PagePresenceState } from "@/lib/pages/page-client";

export interface PageCollaboratorRow {
  readonly key: string;
  readonly name: string;
  readonly status: string;
  readonly active: boolean;
  readonly face: FaceOf;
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

export function buildPageCollaborators({
  present,
  presentFace,
  awarenessUpdates,
  members,
  currentUser,
}: {
  readonly present: readonly { readonly state: PagePresenceState }[];
  readonly presentFace: (state: PagePresenceState) => FaceOf;
  readonly awarenessUpdates: readonly PageAwarenessUpdate[];
  readonly members: readonly SpaceMember[];
  readonly currentUser?: { readonly id?: string; readonly name?: string } | null;
}): PageCollaboratorRow[] {
  const rows: PageCollaboratorRow[] = [];
  const seen = new Set<string>();

  for (const { state } of present) {
    const u = state.user;
    if (!u) continue;
    const kind = u.kind === "agent" ? "agent" : "user";
    const key = collaboratorKey(kind, u.id || u.name);
    if (seen.has(key)) continue;
    seen.add(key);
    const status = state.idle
      ? "Away"
      : (state.activity ? PRESENCE_ACTIVITY_LABEL[state.activity] : "Online");
    rows.push({
      key,
      name: u.name,
      status,
      active: !state.idle,
      face: presentFace(state),
    });
  }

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
    if (seen.has(key)) continue;
    seen.add(key);
    const label = pageAuthorLabel(author);
    rows.push({
      key,
      name: label,
      status: `Edited r${revision}`,
      active: false,
      face: author.kind === "agent"
        ? { kind: "agent", name: label, id: author.id }
        : { kind: "user", id: author.id, name: label },
    });
  }

  for (const member of members) {
    const memberName = member.name || member.handle || member.email || "Member";
    const key = collaboratorKey("user", member.userId || memberName);
    if (seen.has(key)) continue;
    seen.add(key);
    const isSelf = Boolean(currentUser?.id && member.userId === currentUser.id);
    rows.push({
      key,
      name: memberName,
      status: isSelf ? "Online" : "Member",
      active: isSelf,
      face: {
        kind: "user",
        id: member.userId,
        name: memberName,
      },
    });
    if (rows.length >= 8) break;
  }

  if (rows.length === 0 && currentUser?.name) {
    const key = collaboratorKey("user", currentUser.id || currentUser.name);
    rows.push({
      key,
      name: currentUser.name,
      status: "Online",
      active: true,
      face: { kind: "user", id: currentUser.id ?? currentUser.name, name: currentUser.name },
    });
  }

  return rows;
}
