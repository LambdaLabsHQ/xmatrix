import { storedIso as iso } from "./stored-values.js";
import type { QueryResultRow } from "pg";
import { PAGE_BODY_SAFETY_MAX_BYTES, PAGE_BODY_SAFETY_MAX_MIB, PAGE_BRIEFING_MAX_DAYS, pageBlocks, pagePositionBetween as positionBetween, PagePositionError, pageTitleLine, sanitizePageTitle, utf8ByteLength } from "@xmatrix/protocol";
import { assemblePageHeadBody, readBlockPageTitlesAtRevisions, type StoredPageBlock } from "./page-block-storage.js";
import type { RawOpenBundleTreeRow } from "./page-bundle-batch-read.js";
import { spaceBilling } from "@xmatrix/billing";
import { readsOnly } from "./space-roles.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import type { DatabasePlacementContext } from "./context.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { requireChannelCapability } from "./channel-capability-policy.js";
import { requireAgentChannelAccess, type AgentChannelRunProof } from "./agent-channel-access.js";
import { PostgresPublicShareRouteDirectory } from "./public-share-routes.js";
import type { PageAuthor, PageLink, PageLinkAnchor, PageResultKind, PageRevision, PageSearchHit, PageSummary, PublicPage } from "@xmatrix/protocol";
import { inActiveSpace, readInActiveSpace } from "./active-space.js";

/**
 * Pages (docs/design/pages-and-conversations.md): the Space's hierarchy of
 * markdown documents describing the current state. This repository is the
 * page authority. Each page's content is a linear, immutable revision history
 * and the page row points at its head; a live co-editing session commits here
 * through `edit` against the revision it loaded, so a stale base is refused
 * rather than overwritten.
 *
 * Access: a page is governed by its nearest restricted ancestor-or-self. With
 * none, every Space member reads and every non-viewer edits. A restricted page
 * is readable by its `page_access` subjects and by Space owners/admins, and
 * editable by `edit` subjects and owners/admins. An Agent Run acts with its
 * owner's page access, and only while the Run itself is live in this Space.
 * Structure (create, move, rename, delete, access) is a human act.
 */

export type PagePrincipal =
  | { kind: "user"; id: string; label?: string; application?: PageAuthor["application"]; system?: true; authorId?: string }
  | { kind: "agent"; id: string; label?: string; harness?: string; runProof: AgentChannelRunProof }
  | { kind: "agent"; id: string; label?: string; harness?: string; ownerUserId: string; runProof?: undefined };

export interface PageScopeInput {
  requestId: string;
  spaceId: string;
  pageId: string;
  principal: PagePrincipal;
}

export class PageControlError extends MessageAuthorityError {
  constructor(code: string, status: number, message = code, readonly detail?: Record<string, unknown>) {
    super(code, status, message);
  }
}

export const MAX_PAGES = 5_000;

/** Ctrl+F lists at most this many page hits; the dialog has the same ceiling. */
export const PAGE_SEARCH_RESULT_LIMIT = 80;
const PAGE_SEARCH_MAX_TERMS = 8;
const PAGE_SEARCH_SNIPPET_CHARS = 160;
export const MAX_GIT_REVISIONS = 5_000;
export const MAX_DEPTH = 64;
export const MAX_HISTORY = 200;
/** How far back a section's last change is looked for; older changes read as unknown. */
export const BLOCK_UPDATE_REVISIONS = 30;
/** Conversations a page's blame names, the newest revisions' first. */
export const MAX_BLAME_CONVERSATIONS = 200;
/** Suggestions older than this no longer wait on the page; History still has them. */
export const SUGGESTION_WAIT_DAYS = 14;
/** At most this many suggestions wait on a page at once. */
export const MAX_WAITING_SUGGESTIONS = 20;
/** Recent changes the Pages list shows, and at most when asked for more. */
export const RECENT_CHANGES = 3;
export const MAX_RECENT_CHANGES = 10;
export const RECENT_CHANGE_SPARES = 4;
/** The Overview reads this far back, and at most this many results. */
export const OVERVIEW_DAYS = 7;
/** A briefing is begun this many times without being written before it is left for a while. */
export const BRIEFING_ATTEMPTS = 2;
/** The most pages one briefing is written from: the most recently changed. */
export const MAX_BRIEFING_PAGES = 200;

/** One page's change over a stretch of time, as a briefing's writer is shown it. */
export interface PageBriefingChange {
  pageId: string;
  /** The page's ancestors' names and its own, from the root down. */
  path: string[];
  /** How the page stands now, in its own line. */
  summary: string | null;
  /** The revision before the stretch began; 0 when the page was made in it. */
  fromRevision: number;
  /** The last revision in the stretch, and when it was made. */
  revision: number;
  at: string;
  /** The page's text before the stretch and at its end. */
  before: string;
  after: string;
}

/** How a page stands now, in its own line: the big picture a briefing's writer reads the changes against. */
export interface PageBriefingStanding { path: string[]; summary: string }

/** The stretch of a page's revisions that falls in a stretch of time: what a briefing is kept by, without the text. */
export type PageBriefingSpan = Pick<PageBriefingChange, "pageId" | "fromRevision" | "revision" | "at"> & { title: string };

/** A person who reads a Space's Overview, as far as their briefings are written in the background. */
export interface PageBriefingReader { spaceId: string; userId: string; timeZone: string }

/** The stretch of time a briefing is of: within the year the Overview's widest briefing covers. */
export function briefingStretch(input: { from: string; to: string }): { from: string; to: string } {
  const from = Date.parse(input.from), to = Date.parse(input.to);
  if (!Number.isFinite(from) || !Number.isFinite(to) || !(from < to) || to - from > (PAGE_BRIEFING_MAX_DAYS + 1) * 86_400_000) {
    throw new PageControlError("invalid_request", 400, "the stretch of time is invalid");
  }
  return { from: new Date(from).toISOString(), to: new Date(to).toISOString() };
}

type BriefingSpanRow = QueryResultRow & { page_id: string; first: string; last: string; at: Date | string };

/** For each of these pages that changed in the stretch, its first and last revision in it: the most recently changed first. */
export function briefingSpanRows(tx: DatabaseTransaction, spaceId: string, pageIds: readonly string[],
  stretch: { from: string; to: string }): Promise<readonly BriefingSpanRow[]> {
  return tx.query<BriefingSpanRow>({
    name: "page_briefing_spans_v1",
    text: `SELECT page_id, min(revision)::text AS first, max(revision)::text AS last, max(created_at) AS at
      FROM data.page_revisions
      WHERE space_id=$1 AND page_id=ANY($2::text[]) AND created_at >= $3 AND created_at < $4
        AND created_at > now() - make_interval(days => $5)
      GROUP BY page_id ORDER BY max(created_at) DESC, page_id LIMIT ${MAX_BRIEFING_PAGES}`,
    values: [spaceId, [...pageIds], stretch.from, stretch.to, PAGE_BRIEFING_MAX_DAYS + 1], maxRows: MAX_BRIEFING_PAGES });
}

/**
 * The readers whose briefings are due on this shard, the longest due first (the Hub's minute pass). A Space
 * that is being moved is left to the shard it arrives on.
 */
export async function dueBriefingReaders(database: AuthorityDatabase, input: { requestId: string; shardId: string;
  limit: number }): Promise<PageBriefingReader[]> {
  const limit = Math.max(1, Math.min(100, Math.trunc(input.limit)));
  return database.transaction({ requestId: bounded(input.requestId, "requestId"), operation: "page.briefing.due",
    statement: "single_read" }, async (tx) =>
    (await tx.query<QueryResultRow & { space_id: string; user_id: string; time_zone: string }>({ name: "page_briefing_due_v1",
      text: `SELECT r.space_id,r.user_id,r.time_zone FROM data.page_briefing_readers r
        JOIN control.space_placement p ON p.space_id=r.space_id
        WHERE r.due_at <= now() AND p.state='active' AND p.target_shard_id IS NULL AND p.shard_id=$1
        ORDER BY r.due_at,r.space_id,r.user_id LIMIT $2`,
      values: [input.shardId, limit], maxRows: limit }))
      .map((row) => ({ spaceId: row.space_id, userId: row.user_id, timeZone: row.time_zone })));
}

export function briefingHash(hash: string): string {
  if (!/^[0-9a-f]{64}$/u.test(hash)) throw new PageControlError("invalid_request", 400, "sourceHash is invalid");
  return hash;
}
export const MAX_OVERVIEW_RESULTS = 500;
export const MAX_LINKS = 500;
/**
 * An end from before `stopped` was stored cannot be told from a person pressing stop. Typing wakes
 * one only when it ended within this many days. A stop recorded from now on is never woken.
 */
export const CO_WRITING_WAKE_ENDED_DAYS = 7;
export const MAX_CONVERSATION_PAGES = 20;
/** The messages one read of their page edits may name, as a timeline shows them. */
export const MAX_PAGE_EDIT_MESSAGES = 100;
export const MAX_PAGE_EDIT_REVISIONS = 2000;
// pageHeadingSlug preserves separators anywhere, including before the first letter.
const BLOCK = /^[\p{L}\p{N}_-]{1,200}$/u;

export function bounded(value: unknown, field: string, max = 300): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new PageControlError("invalid_request", 400, `${field} is invalid`);
  }
  return value;
}

export function pageTitle(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || [...value.trim()].length > 200) {
    throw new PageControlError("invalid_page_title", 400, "A page title is 1-200 characters");
  }
  const sanitized = sanitizePageTitle(value);
  if (!sanitized) {
    throw new PageControlError("invalid_page_title", 400, "A page title must contain text, not only images");
  }
  return sanitized;
}

/**
 * What a page is called while its document has no name. A page's name is its document's first
 * top-level heading (pages-live-document.md §4.1, `pageTitleLine`): one datum, kept in the document
 * and nowhere else; `data.page_title` reads it the same way in SQL.
 */
export const UNNAMED_PAGE = "Untitled";

export function resolvedPageTitle(raw: string | null | undefined): string {
  return sanitizePageTitle(raw) ?? UNNAMED_PAGE;
}

/** `body` named `name`: the heading that names it is rewritten where it stands, or `name` is written above its text. */
function withName(body: string, name: string, line = pageTitleLine(body)): string {
  const heading = `# ${pageTitle(name)}`;
  // If the first `#` line holds only an image embed (e.g. `# ![image.png](...)`), preserve it
  // in the document body instead of overwriting the image with the new title heading.
  if (line && (sanitizePageTitle(line.title) !== null || !line.title.trim())) {
    return `${body.slice(0, line.start)}${heading}${line.end < body.length ? body.slice(line.end) : "\n"}`;
  }
  return body.trim() ? `${heading}\n\n${body.replace(/^\s*\n/u, "")}` : `${heading}\n`;
}

/** A document with a name: its own, or `name`. */
export function namedPageBody(body: string, name: string): string {
  const line = pageTitleLine(body);
  return sanitizePageTitle(line?.title) ? body : withName(body, name, line);
}

/** The same document under another name. */
export function renamedPageBody(body: string, name: string): string {
  return withName(body, name);
}

/** A page row joined to its head revision, whose document carries the page's name. */
export const HEAD_REVISION = `LEFT JOIN data.page_revisions r
  ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision`;

export function pageBody(value: unknown): string {
  if (typeof value !== "string") throw new PageControlError("invalid_page_body", 400, "A page body is text");
  if (utf8ByteLength(value) > PAGE_BODY_SAFETY_MAX_BYTES) {
    throw new PageControlError("page_body_too_large", 413, `A page is at most ${PAGE_BODY_SAFETY_MAX_MIB} MiB of markdown`);
  }
  return value;
}

function pageSearchSnippet(text: string, at: number, length: number): string {
  const half = Math.floor((PAGE_SEARCH_SNIPPET_CHARS - length) / 2);
  const start = Math.max(0, at - Math.max(half, 0));
  const end = Math.min(text.length, start + PAGE_SEARCH_SNIPPET_CHARS);
  const slice = text.slice(start, end).replace(/\s+/g, " ").trim();
  return `${start > 0 ? "…" : ""}${slice}${end < text.length ? "…" : ""}`;
}

/** The words of a search: split on whitespace, each one once, at most PAGE_SEARCH_MAX_TERMS. */
export function pageSearchTerms(query: string): string[] {
  return [...new Set(query.toLocaleLowerCase().split(/\s+/u).filter(Boolean))].slice(0, PAGE_SEARCH_MAX_TERMS);
}

/**
 * Where a page answers a search: the section holding the query as typed; failing that the section
 * holding the most of its words. The name is the heading that names its document, so a match only
 * on that line is a title hit. Body wins.
 */
export function pageSearchHit(title: string, body: string, pageId: string, query: string): PageSearchHit {
  const needle = query.toLocaleLowerCase();
  const text = body.toLocaleLowerCase();
  const name = pageTitleLine(body);
  const inBody = (term: string): number => {
    const at = text.indexOf(term);
    return name && at >= name.start && at < name.end ? text.indexOf(term, name.end) : at;
  };
  const blocks = pageBlocks(body);
  const hit = (at: number, length: number): PageSearchHit => {
    const block = blocks.filter((item) => item.start <= at).at(-1);
    return {
      pageId, title, blockId: block?.id ?? "", blockTitle: block?.title ?? "", field: "body",
      snippet: pageSearchSnippet(body, at, length),
    };
  };
  const phraseAt = inBody(needle);
  if (phraseAt >= 0) return hit(phraseAt, needle.length);
  // The words are apart: show the section that holds the most of them, at the first one it holds.
  const terms = pageSearchTerms(query);
  let best: { count: number; at: number; length: number } | undefined;
  blocks.forEach((block, index) => {
    const from = name && block.start < name.end ? Math.max(block.start, name.end) : block.start;
    const section = text.slice(from, blocks[index + 1]?.start ?? text.length);
    let count = 0;
    let first: { at: number; length: number } | undefined;
    for (const term of terms) {
      const at = section.indexOf(term);
      if (at < 0) continue;
      count += 1;
      if (!first || at < first.at) first = { at, length: term.length };
    }
    if (first && count > (best?.count ?? 0)) best = { count, at: from + first.at, length: first.length };
  });
  return best ? hit(best.at, best.length)
    : { pageId, title, blockId: "", blockTitle: "", field: "title", snippet: title };
}

export function blockId(value: unknown): string {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string" || !BLOCK.test(value)) {
    throw new PageControlError("invalid_block_id", 400, "A block id is a heading slug");
  }
  return value;
}

/** Between two sibling positions (either may be absent), a key that sorts strictly between them. */
export function pagePositionBetween(before: string | null, after: string | null): string {
  try {
    return positionBetween(before, after);
  } catch (error) {
    if (error instanceof PagePositionError) {
      throw new PageControlError(error.code, error.code === "invalid_page_position" ? 400 : 409, error.message);
    }
    throw error;
  }
}

export type PageRow = QueryResultRow & {
  page_id: string; parent_page_id: string | null; title: string | null; position: string;
  access_mode: "open" | "restricted"; head_revision: string | number; agent_suggest_only: boolean;
  storage_mode?: "legacy" | "blocks" | null;
  has_mirrored_body?: boolean | null;
  updated_at: Date | string; version: string | number; published_at: Date | string | null;
  public_id?: string | null; public_slug?: string | null; public_history_enabled?: boolean | null;
  summary?: string | null; summary_revision?: string | number | null; summary_at?: Date | string | null;
};

export type RevisionRow = QueryResultRow & {
  revision: string | number; kind: PageRevision["kind"]; body?: string;
  authors_json: PageAuthor[]; conversation_ids: string[]; based_on_revision: string | number | null;
  created_at: Date | string;
  result_kind?: PageResultKind | null; result_text?: string | null;
};

export type LinkRow = QueryResultRow & {
  link_id: string; conversation_id: string; page_id: string; block_id: string;
  source: PageLink["source"]; created_at: Date | string; last_seen_at: Date | string;
  anchor_json: PageLinkAnchor | null; resolved_at: Date | string | null;
};

export const LINK_COLUMNS = "link_id,conversation_id,page_id,block_id,source,created_at,last_seen_at,anchor_json,resolved_at";

export function linkOf(row: LinkRow): PageLink {
  return { linkId: row.link_id, conversationId: row.conversation_id, pageId: row.page_id,
    blockId: row.block_id, source: row.source, createdAt: iso(row.created_at), lastSeenAt: iso(row.last_seen_at),
    anchor: row.anchor_json ?? null, resolvedAt: row.resolved_at === null ? null : iso(row.resolved_at) };
}

/** A page's or a conversation's links, the most recently seen first. */
export function linkRows(tx: DatabaseTransaction, spaceId: string, pageId: string | null, conversationId: string | null) {
  return tx.query<LinkRow>({
    name: "page_links_list_v2",
    text: `SELECT ${LINK_COLUMNS}
      FROM data.page_links WHERE space_id=$1
        AND ($2::text IS NULL OR page_id=$2) AND ($3::text IS NULL OR conversation_id=$3)
      ORDER BY last_seen_at DESC, link_id LIMIT ${MAX_LINKS}`,
    values: [spaceId, pageId, conversationId], maxRows: MAX_LINKS,
  });
}

/** A negative answer and its revision must come from one statement. Keep
 * the same bounded link window as linkRows, then compare it as a set. */
export async function readPageEditWindow(tx: DatabaseTransaction, spaceId: string, conversationId: string) {
  const [row] = await tx.query<QueryResultRow & {
    content_revision: string | number;
    edited_ids: string[];
  }>({
    name: "page_conversation_edit_window_v2",
    text: `SELECT GREATEST(
             COALESCE((SELECT content_revision FROM data.channel_content_counters
               WHERE space_id=$1 AND channel_id=$2), 0),
             COALESCE((SELECT content_revision FROM data.channel_documents
               WHERE space_id=$1 AND channel_id=$2), 0)
           ) AS content_revision,
           ARRAY(SELECT DISTINCT page_id FROM (
             SELECT page_id, source, last_edited_at FROM data.page_links
             WHERE space_id=$1 AND conversation_id=$2
             ORDER BY last_seen_at DESC, link_id LIMIT ${MAX_LINKS}
           ) links WHERE (source='edit' OR last_edited_at IS NOT NULL) ORDER BY page_id) AS edited_ids`,
    values: [spaceId, conversationId],
    maxRows: 1,
  });
  const revision = Number(row?.content_revision);
  if (!row || row.content_revision == null || !Number.isSafeInteger(revision) || revision < 0) {
    throw new PageControlError("invalid_content_revision", 503);
  }
  return { contentAuthority: { protocolVersion: 1 as const, contentRevision: revision }, editedIds: row.edited_ids };
}

/**
 * Checks inside an open shard transaction whether `principal` may read EVERY
 * page in `pageIds` (including recursive ancestor restriction inheritance).
 * Fails closed (`false`) if any page is missing or unreadable.
 */
export async function canReadAllPagesInTx(
  tx: DatabaseTransaction,
  spaceId: string,
  principal: PagePrincipal,
  pageIds: readonly string[],
): Promise<boolean> {
  const unique = [...new Set(pageIds.filter(Boolean))];
  if (unique.length === 0) return true;
  try {
    const actor = await pageActor(tx, spaceId, principal, false);
    const visible = await accessibleTree(tx, spaceId, actor, unique, unique);
    return visible.length === unique.length;
  } catch (error) {
    if (error instanceof PageControlError && (error.status === 403 || error.status === 404)) {
      return false;
    }
    throw error;
  }
}

/** A discussion's anchor as a client sent it: a bounded quote and two opaque positions. */
export function linkAnchor(value: PageLinkAnchor): PageLinkAnchor {
  const quote = typeof value?.quote === "string" ? value.quote.trim().slice(0, 1000) : "";
  const position = (entry: unknown) => (entry !== null && typeof entry === "object" && !Array.isArray(entry));
  if (!quote || !position(value.from) || !position(value.to)) {
    throw new PageControlError("invalid_request", 400, "an anchor is a quote with from and to positions");
  }
  const rawRange = value.range;
  const range = rawRange && Number.isSafeInteger(rawRange.start) && Number.isSafeInteger(rawRange.end) && rawRange.start >= 0 && rawRange.end > rawRange.start ? { start: rawRange.start, end: rawRange.end } : undefined;
  const anchor: PageLinkAnchor = { quote, from: value.from, to: value.to, ...(range ? { range } : {}) };
  if (JSON.stringify(anchor).length > 4000) throw new PageControlError("invalid_request", 400, "the anchor is too large");
  return anchor;
}

export function revisionOf(row: RevisionRow): PageRevision {
  const result = row.result_kind && row.result_text
    ? { kind: row.result_kind, text: row.result_text }
    : null;
  return {
    revision: Number(row.revision), kind: row.kind,
    authors: Array.isArray(row.authors_json) ? row.authors_json : [],
    conversationIds: row.conversation_ids ?? [],
    basedOnRevision: row.based_on_revision === null ? null : Number(row.based_on_revision),
    createdAt: iso(row.created_at),
    ...(result ? { result } : {}),
  };
}

export interface PageActor {
  /** The human whose page access governs, and who authors structure. */
  userId: string;
  role: "owner" | "admin" | "member" | "viewer" | "participant";
  author: PageAuthor;
  isAgent: boolean;
}

export type Actor = PageActor;

/** A conversation co-writing a page, named by the person starting or ending it. */
export interface CoWritingInput {
  requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; conversationId: string;
}

/** A committed revision. */
export interface PageCommit {
  page: PageSummary;
  revision: PageRevision;
  /** Blocks edited in place during a `storage_mode = 'blocks'` commit (Phase 4 fanout). */
  editedBlocks?: ReadonlyArray<{
    blockId: string;
    entityVersion: number;
    contentHash: string;
    body: string;
  }>;
  /** Storage mode after commit (`'blocks'` when block storage is active). */
  storageMode?: "legacy" | "blocks";
  /** Authoritative post-commit active blocks for `storage_mode = 'blocks'` pages (Phase 3b-2 DO shard reconciliation). */
  activeBlocks?: readonly StoredPageBlock[];
  /** Number of open in-place page comments whose anchor metadata updated during this commit. */
  reanchoredCommentCount?: number;
}

interface AccessView { canRead: boolean; canEdit: boolean }

/** Who is acting: a Space member, a live Agent Run, or a delegated Hub Agent acting with its owner's access. */
export async function pageActor(tx: DatabaseTransaction, spaceId: string, principal: PagePrincipal,
write: boolean): Promise<PageActor> {
  let userId = principal.id;
  if (principal.kind === "agent") {
    if (principal.runProof) {
      const run = (await tx.query<QueryResultRow & { owner_user_id: string; channel_id: string;
        metadata_json: Record<string, unknown> | null }>({
        name: "page_agent_run_v2",
        text: "SELECT owner_user_id, channel_id, metadata_json FROM data.runs WHERE run_id=$1 LIMIT 1",
        values: [bounded(principal.runProof.runId, "runId")], maxRows: 1,
      }))[0];
      if (!run) throw new PageControlError("agent_run_forbidden", 403);
      // Proves the exact Run is live in this Space, as its Channel access does.
      await requireAgentChannelAccess(tx, { spaceId, channelId: run.channel_id, agentId: principal.id,
        runProof: principal.runProof, capability: write ? "message_active_command" : "content_history_read" });
      userId = run.owner_user_id;
    } else if (principal.ownerUserId) {
      userId = bounded(principal.ownerUserId, "ownerUserId");
    } else {
      throw new PageControlError("agent_run_forbidden", 403);
    }
  }
  const member = (await tx.query<QueryResultRow & { role: Actor["role"] }>({
    name: "page_actor_member_v1",
    text: "SELECT role FROM data.space_members WHERE space_id=$1 AND user_id=$2 LIMIT 1",
    values: [spaceId, userId], maxRows: 1,
  }))[0];
  if (!member) throw new PageControlError("space_not_found", 404);
  const label = (principal.label ?? principal.id).slice(0, 200);
  const harness = principal.kind === "agent" && typeof principal.harness === "string" && principal.harness.trim()
    ? principal.harness.trim().slice(0, 64)
    : undefined;
  return {
    userId, role: member.role, isAgent: principal.kind === "agent",
    author: principal.kind === "agent"
      ? { kind: "agent", id: principal.id, label, ownerUserId: userId, ...(harness ? { harness } : {}) }
      : principal.system
        ? { kind: "user", id: bounded(principal.authorId ?? "system:xmatrix", "authorId"), label, ownerUserId: userId, system: true }
        : { kind: "user", id: principal.id, label,
          ...(principal.application ? { application: principal.application } : {}) },
  };
}

/** A page as one actor sees it: their access, whether it is the Space's governance page, and whether its ancestor chain is open to every member. */
export type TreeRow = PageRow & AccessView & { governance: boolean; openToAll: boolean };

/**
 * Which pages a tree read carries in full: every page (a tree, search or Git
 * view), or only these (an access check or one page's read). Access is
 * inherited, so every page's access fields are always read; an undetailed
 * page's title, position, timestamps and summary stay null, and its head body
 * is never read for a title.
 */
type TreeDetail = "all" | readonly string[];

/**
 * Every page in the Space with the actor's effective access, parents first.
 * `chainIds` restricts the read to those pages and their ancestors. Details
 * such as title and summary are only needed by readers that display them.
 */
export async function accessibleTree(tx: DatabaseTransaction, spaceId: string, actor: Actor,
  detail: TreeDetail = "all", chainIds?: readonly string[]): Promise<TreeRow[]> {
  if (chainIds?.length === 0) return [];
  // One statement: each page with the actor's own grant on it and whether it is the Space's governance page.
  // Every page request checks access through here, so its round trips and bytes are paid on every one.
  const detailed = (expression: string) =>
    `CASE WHEN $3::text[] IS NULL OR p.page_id=ANY($3::text[]) THEN ${expression} END`;
  const rows = await tx.query<PageRow & { actor_access: "read" | "edit" | null; is_governance: boolean }>({
    name: chainIds ? "page_chain_access_v6" : "page_tree_access_v7",
    text: `${chainIds ? `WITH RECURSIVE chain AS (
        SELECT page.page_id,page.parent_page_id FROM data.pages page
        WHERE page.space_id=$1 AND page.page_id=ANY($4::text[])
        UNION
        SELECT parent.page_id,parent.parent_page_id FROM chain
        JOIN data.pages parent ON parent.space_id=$1 AND parent.page_id=chain.parent_page_id
      ) ` : ""}SELECT p.page_id,p.parent_page_id,p.access_mode,p.head_revision,p.agent_suggest_only,p.storage_mode,
        ${detailed("data.page_title(r.body)")} AS title,
        ${detailed("COALESCE(r.body <> '', false)")} AS has_mirrored_body,
        ${detailed("p.position")} AS position,${detailed("p.updated_at")} AS updated_at,
        ${detailed("p.version")} AS version,${detailed("p.published_at")} AS published_at,
        ${detailed("p.public_id")} AS public_id,${detailed("p.public_slug")} AS public_slug,
        ${detailed("p.public_history_enabled")} AS public_history_enabled,
        ${detailed("p.summary")} AS summary,${detailed("p.summary_revision")} AS summary_revision,
        ${detailed("p.summary_at")} AS summary_at,
        (SELECT a.access FROM data.page_access a WHERE a.space_id=p.space_id AND a.page_id=p.page_id
          AND a.subject_kind='user' AND a.subject_id=$2) AS actor_access,
        COALESCE(p.page_id=(SELECT s.metadata_json->>'governancePageId' FROM data.spaces s WHERE s.space_id=$1),
          false) AS is_governance
      FROM data.pages p
      LEFT JOIN data.page_revisions r
        ON ($3::text[] IS NULL OR p.page_id=ANY($3::text[]))
        AND r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision
      WHERE p.space_id=$1${chainIds ? " AND p.page_id IN (SELECT chain.page_id FROM chain)" : ""}
      ORDER BY p.parent_page_id NULLS FIRST, p.position, p.page_id
      LIMIT ${MAX_PAGES + 1}`,
    values: [spaceId, actor.userId, detail === "all" ? null : detail, ...(chainIds ? [chainIds] : [])],
    maxRows: MAX_PAGES + 1,
  });
  return resolveAccessibleTreeRows(tx, spaceId, actor, detail, rows);
}

export async function resolveAccessibleTreeRows(
  tx: DatabaseTransaction,
  spaceId: string,
  actor: Actor,
  detail: TreeDetail,
  rows: ReadonlyArray<RawOpenBundleTreeRow>,
): Promise<TreeRow[]> {
  if (rows.length > MAX_PAGES) throw new PageControlError("page_tree_too_large", 409);
  const byId = new Map(rows.map((row) => [row.page_id, row]));
  const admin = actor.role === "owner" || actor.role === "admin";
  const memo = new Map<string, AccessView>();
  const resolve = (pageId: string, depth = 0): AccessView => {
    const cached = memo.get(pageId);
    if (cached) return cached;
    const row = byId.get(pageId);
    let view: AccessView;
    if (!row || depth > MAX_DEPTH) view = { canRead: false, canEdit: false };
    else if (row.access_mode === "restricted") {
      const own = row.actor_access ?? undefined;
      view = { canRead: admin || own !== undefined, canEdit: admin || own === "edit" };
    } else if (row.parent_page_id) view = resolve(row.parent_page_id, depth + 1);
    else view = { canRead: true, canEdit: !readsOnly(actor.role) };
    memo.set(pageId, view);
    return view;
  };
  const openMemo = new Map<string, boolean>();
  const resolveOpenToAll = (pageId: string, depth = 0): boolean => {
    const cached = openMemo.get(pageId);
    if (cached !== undefined) return cached;
    const row = byId.get(pageId);
    let open = false;
    if (!row || depth > MAX_DEPTH) open = false;
    else if (row.access_mode === "restricted") open = false;
    else if (row.parent_page_id) open = resolveOpenToAll(row.parent_page_id, depth + 1);
    else open = true;
    openMemo.set(pageId, open);
    return open;
  };
  // The Space's governance page is its maintainers' to edit (open-project-governance.md §4).
  const readable: TreeRow[] = rows.map(({ actor_access: _access, is_governance: governance, ...row }) => {
    const view = resolve(row.page_id);
    const openToAll = resolveOpenToAll(row.page_id);
    return { ...(row as PageRow), ...view, governance, openToAll, canEdit: view.canEdit && (admin || !governance) };
  }).filter((row) => row.canRead);
  await resolveTreeTitles(tx, spaceId, readable, detail);
  return readable;
}

async function resolveTreeTitles(tx: DatabaseTransaction, spaceId: string, rows: readonly ReaderRow[], detail: TreeDetail) {
  const detailSet = detail === "all" ? null : new Set(detail);
  const missing = rows.filter(row => row.storage_mode === "blocks" && !row.title && !row.has_mirrored_body
    && (!detailSet || detailSet.has(row.page_id)));
  const titles = await readBlockPageTitlesAtRevisions(tx, spaceId, missing);
  for (const row of rows) row.title = sanitizePageTitle(titles.get(row.page_id) ?? row.title);
}

export interface PageRepositoryOptions {
  /** The deployment's own operator Space, which is not charged Agent credits. */
  creditsWaivedSpaceId?: string;
  /** Phase 3b gate: returns whether `spaceId` writes new/edited pages in `storage_mode = 'blocks'`. */
  isBlockStorageEnabled?: (spaceId: string) => boolean;
  /** Phase 3b rollback mirror: true (default) mirrors body into `page_revisions`; false stores metadata only. */
  mirrorPageRevisions?: boolean;
  /** Invoked when a legacy/block page fails canonical round-trip verification and falls back to legacy storage. */
  onBlockUpgradeFallback?: (event: { spaceId: string; pageId: string; headRevision: number; reason: string }) => void;
  /** Optional decoder for `data.messages` payload bundles so commit-time cursor anchors can extract paragraph excerpts. */
  decodeMessageBody?: (row: { payloadBundleBase64: string | null; legacyBody: string | null }) => string | null;
}

/** Whether no page from this one up to the root is restricted, so every member reads it. */
export function openToEveryMember(rows: ReadonlyArray<Pick<PageRow, "page_id" | "parent_page_id" | "access_mode">>,
  pageId: string): boolean {
  const byId = new Map(rows.map((row) => [row.page_id, row]));
  for (let current = byId.get(pageId), depth = 0; current; depth++) {
    if (current.access_mode === "restricted" || depth > MAX_DEPTH) return false;
    current = current.parent_page_id ? byId.get(current.parent_page_id) : undefined;
  }
  return byId.has(pageId);
}

/** At most this many addresses are added to a page in one request (an email is sent to each). */
export const MAX_GUEST_EMAILS_PER_REQUEST = 20;
/** The addresses one page is shared with: the Share panel lists them all. */
export const MAX_PAGE_GUESTS = 500;

/** Who changes who reads a page: a Space owner or admin, and only as a person. */
export function requireSharer(actor: Actor): void {
  if (actor.isAgent || (actor.role !== "owner" && actor.role !== "admin")) {
    throw new PageControlError("page_sharing_admin_only", 403, "Only Space owners and admins change who reads a page");
  }
}

/** An email address as a share keeps it, lowercased; null when it is not one. */
export function guestEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length >= 3 && email.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) ? email : null;
}

type ReaderRow = Pick<PageRow, "page_id" | "parent_page_id" | "title" | "access_mode" | "head_revision" | "storage_mode" | "has_mirrored_body" | "updated_at" |
  "published_at" | "public_id" | "public_slug" | "public_history_enabled">;

/** Every page of a Space as its reader address needs them: where each stands, and whether it is public. */
export async function readerTree(tx: DatabaseTransaction, spaceId: string): Promise<readonly ReaderRow[]> {
  const rows = await tx.query<QueryResultRow & ReaderRow>({
    name: "page_reader_tree_v5",
    text: `SELECT p.page_id,p.parent_page_id,data.page_title(r.body) AS title,
        COALESCE(r.body <> '', false) AS has_mirrored_body,
        p.access_mode,p.head_revision,p.storage_mode,p.updated_at,p.published_at,p.public_id,p.public_slug,
        p.public_history_enabled
      FROM data.pages p ${HEAD_REVISION}
      WHERE p.space_id=$1 ORDER BY p.position, p.page_id LIMIT ${MAX_PAGES + 1}`,
    values: [spaceId], maxRows: MAX_PAGES + 1,
  });
  await resolveTreeTitles(tx, spaceId, rows, "all");
  return rows;
}

export function isPublic(rows: readonly ReaderRow[], pageId: string): boolean {
  const row = rows.find((item) => item.page_id === pageId);
  return row !== undefined && row.published_at !== null && openToEveryMember(rows, pageId);
}

/**
 * The shared page a guest reads this one through: itself, or the nearest page above it shared with them
 * with no restricted page in between. A restricted page below a shared one stays with those given access.
 */
export function sharedThrough(rows: readonly ReaderRow[], pageId: string, sharedWith: ReadonlySet<string>): string | null {
  if (sharedWith.size === 0) return null;
  const byId = new Map(rows.map((row) => [row.page_id, row]));
  for (let current = byId.get(pageId), depth = 0; current && depth <= MAX_DEPTH; depth++) {
    if (sharedWith.has(current.page_id)) return current.page_id;
    if (current.access_mode === "restricted") return null;
    current = current.parent_page_id ? byId.get(current.parent_page_id) : undefined;
  }
  return null;
}

/** A page as its reader address shows it, with the pages directly below it that its reader may also read. */
export async function readerPage(tx: DatabaseTransaction, spaceId: string, pageId: string, rows: readonly ReaderRow[],
  visible: (pageId: string) => boolean): Promise<PublicPage> {
  const row = rows.find((item) => item.page_id === pageId);
  if (!row) throw new PageControlError("page_not_found", 404);
  const head = await tx.query<RevisionRow>({
    name: "page_public_revision_v1",
    text: `SELECT revision,kind,body,authors_json,conversation_ids,based_on_revision,created_at
      FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 AND revision=$3`,
    values: [spaceId, pageId, Number(row.head_revision)], maxRows: 1,
  });
  const space = await tx.query<QueryResultRow & { name: string; open_to_join: boolean | null }>({
    name: "page_public_space_v2",
    text: "SELECT name, (metadata_json->>'openParticipation')::boolean AS open_to_join FROM data.spaces WHERE space_id=$1",
    values: [spaceId], maxRows: 1,
  });
  const revision = head[0];
  if (!revision) throw new PageControlError("page_not_found", 404);
  const body = row.storage_mode === "blocks" && !revision.body
    ? await assemblePageHeadBody(tx, spaceId, pageId)
    : (revision.body ?? "");
  const title = resolvedPageTitle(row.title ?? pageTitleLine(body)?.title);
  return {
    spaceId, spaceName: space[0]?.name ?? "", pageId,
    publicId: row.public_id ?? null,
    publicSlug: row.public_slug ?? null,
    publicHistoryEnabled: isPublic(rows, pageId) && row.public_history_enabled === true,
    title, body,
    headRevision: Number(row.head_revision), updatedAt: iso(row.updated_at),
    authors: revisionOf(revision).authors.map((author) => ({ kind: author.kind, label: author.label })),
    children: rows.filter((child) => child.parent_page_id === pageId && visible(child.page_id))
      .map((child) => ({
        pageId: child.page_id,
        title: child.title ?? UNNAMED_PAGE,
        publicId: child.public_id ?? null,
        publicSlug: child.public_slug ?? null,
      })),
    openToJoin: space[0]?.open_to_join === true,
  };
}

export function validAuthor(value: PageAuthor): PageAuthor {
  if (!value || (value.kind !== "user" && value.kind !== "agent") || typeof value.id !== "string" ||
      !value.id || value.id.length > 300 || typeof value.label !== "string") {
    throw new PageControlError("invalid_request", 400, "coAuthors are invalid");
  }
  return {
    kind: value.kind,
    id: value.id,
    label: value.label.slice(0, 200),
    ...(typeof value.ownerUserId === "string" ? { ownerUserId: value.ownerUserId } : {}),
    ...(typeof value.harness === "string" && value.harness.trim() ? { harness: value.harness.trim().slice(0, 64) } : {}),
    ...(value.system === true ? { system: true as const } : {}),
  };
}

export function dedupeAuthors(authors: PageAuthor[]): PageAuthor[] {
  const seen = new Set<string>();
  return authors.filter((author) => {
    const key = `${author.kind}:${author.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 64);
}

export class PostgresPageRepositoryCore {
  protected readonly publicShareRoutes: PostgresPublicShareRouteDirectory;

  constructor(protected readonly database: AuthorityDatabase, protected readonly options: PageRepositoryOptions = {}) {
    if (database.cacheMode !== "disabled") throw new PageControlError("cached_authority_forbidden", 500);
    this.publicShareRoutes = new PostgresPublicShareRouteDirectory(database);
  }

  protected async ensurePagePublicId(requestId: string, spaceId: string, pageId: string, existing?: string | null): Promise<string> {
    const minted = await this.publicShareRoutes.ensureRoute(
      { requestId, operation: "page.public_route.ensure" },
      { kind: "page", spaceId, targetId: pageId, preferredPublicId: existing },
    );
    if (existing === minted) return minted;
    const saved = await this.inSpace(requestId, "page.public_id.persist", spaceId, async (tx) => {
      const rows = await tx.query<QueryResultRow & { public_id: string | null }>({
        name: "page_public_id_persist_v1",
        text: `UPDATE data.pages SET public_id = COALESCE(public_id, $3)
          WHERE space_id = $1 AND page_id = $2
          RETURNING public_id`,
        values: [spaceId, pageId, minted],
        maxRows: 1,
      });
      return rows[0]?.public_id ?? null;
    });
    await this.publicShareRoutes.reconcilePersistedRoutes(
      { requestId, operation: "page.public_route" },
      {
        kind: "page",
        spaceId,
        minted: new Map([[pageId, minted]]),
        persisted: saved ? new Map([[pageId, saved]]) : new Map(),
      },
    );
    if (!saved) throw new PageControlError("page_not_found", 404);
    return saved;
  }

  protected isBlocksEnabled(spaceId: string): boolean {
    return this.options.isBlockStorageEnabled?.(spaceId) === true;
  }

  protected mirrorRevisions(): boolean {
    return this.options.mirrorPageRevisions !== false;
  }

  /**
   * A page revision counts toward a Free Space's allowance, whoever wrote it,
   * and an Agent's uses a paid Space's credit (docs/design/agent-credits.md).
   */
  protected async chargeRevision(tx: DatabaseTransaction, spaceId: string, actor: Actor, now: string): Promise<void> {
    const rejection = await spaceBilling.durableWrite(tx, { spaceId, now, kind: "page_revision",
      author: actor.isAgent ? "agent" : "person", creditsWaived: spaceId === this.options.creditsWaivedSpaceId,
      ownerUserId: actor.userId, authorName: actor.isAgent ? actor.author.label : "" });
    if (rejection) throw new PageControlError(rejection.code, rejection.status, rejection.message, rejection.details);
  }

  protected inSpace<T>(requestId: string, operation: string, spaceId: string,
    callback: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
    return inActiveSpace(this.database, { requestId, operation, spaceId }, PageControlError, callback);
  }

  /** Lock-free reads retain READ COMMITTED's per-statement snapshots and placement fences. */
  protected readInSpace<T>(requestId: string, operation: string, spaceId: string,
    callback: (tx: DatabaseTransaction) => Promise<T>, resolvedPlacement?: DatabasePlacementContext): Promise<T> {
    return readInActiveSpace(this.database, { requestId, operation, spaceId, resolvedPlacement }, PageControlError, callback);
  }

  protected accessibleTree(tx: DatabaseTransaction, spaceId: string, actor: Actor,
    detail: TreeDetail = "all", chainIds?: readonly string[]): Promise<TreeRow[]> {
    return accessibleTree(tx, spaceId, actor, detail, chainIds);
  }

  protected async page(tx: DatabaseTransaction, spaceId: string, actor: Actor, pageId: string,
    need: "read" | "edit"): Promise<TreeRow> {
    const tree = await this.accessibleTree(tx, spaceId, actor, [pageId], [pageId]);
    const row = tree.find((item) => item.page_id === pageId);
    if (!row) throw new PageControlError("page_not_found", 404);
    if (need === "edit" && !row.canEdit) throw new PageControlError("page_edit_forbidden", 403);
    return row;
  }

  protected requireStructure(actor: Actor): void {
    if (readsOnly(actor.role)) throw new PageControlError("page_edit_forbidden", 403);
  }

  protected async ensurePagePublicIds(requestId: string, spaceId: string, pageIds: readonly string[]): Promise<Map<string, string>> {
    const unique = [...new Set(pageIds.filter(Boolean))];
    if (unique.length === 0 || typeof this.database?.transaction !== "function") return new Map();
    const ensured = await this.publicShareRoutes.ensureRoutes(
      { requestId, operation: "page.public_id.ensure_many" },
      { kind: "page", spaceId, targetIds: unique },
    );
    const entries = [...ensured.entries()];
    if (entries.length === 0) return new Map();
    const persisted = await this.inSpace(requestId, "page.public_id.persist_batch", spaceId, async (tx) => {
      return tx.query<QueryResultRow & { page_id: string; public_id: string | null }>({
        name: "page_public_id_persist_batch_v1",
        text: `UPDATE data.pages AS p
          SET public_id = COALESCE(p.public_id, v.public_id)
          FROM unnest($2::text[], $3::text[]) AS v(page_id, public_id)
          WHERE p.space_id = $1 AND p.page_id = v.page_id
          RETURNING p.page_id, p.public_id`,
        values: [spaceId, entries.map(([id]) => id), entries.map(([, publicId]) => publicId)],
        maxRows: entries.length,
      });
    });
    const out = new Map<string, string>();
    for (const row of persisted) {
      if (row.public_id) out.set(row.page_id, row.public_id);
    }
    await this.publicShareRoutes.reconcilePersistedRoutes(
      { requestId, operation: "page.public_route" },
      { kind: "page", spaceId, minted: ensured, persisted: out },
    );
    return out;
  }

  protected summary(row: TreeRow): PageSummary {
    return {
      pageId: row.page_id, parentPageId: row.parent_page_id, title: resolvedPageTitle(row.title), position: row.position,
      accessMode: row.access_mode,
      effectivelyRestricted: !row.openToAll,
      headRevision: Number(row.head_revision),
      agentSuggestOnly: row.agent_suggest_only,
      canEdit: row.canEdit,
      updatedAt: iso(row.updated_at),
      publishedAt: row.published_at !== null && row.openToAll ? iso(row.published_at) : null,
      publicId: row.public_id ?? null,
      publicSlug: row.public_slug ?? null,
      publicHistoryEnabled: row.published_at !== null && row.openToAll && row.public_history_enabled === true,
      governance: row.governance,
      summary: row.summary && row.summary_revision && row.summary_at
        ? { text: row.summary, revision: Number(row.summary_revision), at: iso(row.summary_at) } : null,
    };
  }

  /**
   * A page read, edited or mentioned from a conversation it was unlinked from stays unlinked: only
   * `link` links it again.
   */
  protected async implicitLink(tx: DatabaseTransaction, spaceId: string, actor: Actor, principal: PagePrincipal,
    input: { conversationId: string; pageId: string; blockId: string; source: "read" | "edit" | "reference" }):
    Promise<boolean> {
    const unlinked = await tx.query({ name: "page_unlink_find_v1",
      text: "SELECT 1 FROM data.page_unlinks WHERE space_id=$1 AND conversation_id=$2 AND page_id=$3",
      values: [spaceId, bounded(input.conversationId, "conversationId"), input.pageId], maxRows: 1 });
    if (unlinked.length) return false;
    await this.recordLink(tx, spaceId, actor, principal, input);
    return true;
  }

  protected async requireConversationReaders(
    tx: DatabaseTransaction,
    spaceId: string,
    conversationId: string,
    actor: Actor,
    principal: PagePrincipal,
  ): Promise<void> {
    const readers = principal.kind === "agent" && principal.runProof
      ? [{ kind: "agent" as const, id: principal.id }, { kind: "user" as const, id: actor.userId }]
      : [{ kind: "user" as const, id: actor.userId }];
    for (const reader of readers) {
      await requireChannelCapability(tx, {
        capability: "message_content_read",
        channelId: conversationId,
        spaceId,
        principal: reader,
        error: (failure) => new PageControlError(failure.code, failure.status),
      });
    }
  }

  /** Links require that the actor (and, for an Agent, its owner) may read both sides. */
  protected async recordLink(tx: DatabaseTransaction, spaceId: string, actor: Actor, principal: PagePrincipal,
    input: { conversationId: string; pageId: string; blockId: string; source: PageLink["source"];
      anchor?: PageLinkAnchor | null }): Promise<PageLink> {
    const conversationId = bounded(input.conversationId, "conversationId");
    const anchor = input.anchor ? linkAnchor(input.anchor) : null;
    await this.requireConversationReaders(tx, spaceId, conversationId, actor, principal);
    const now = new Date().toISOString();
    const row = (await tx.query<LinkRow>({
      name: "page_link_upsert_v4",
      text: `INSERT INTO data.page_links (space_id,link_id,conversation_id,page_id,block_id,source,
          created_by_kind,created_by_id,created_at,last_seen_at,last_edited_at,anchor_json)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,CASE WHEN $6='edit' THEN $9::timestamptz ELSE NULL END,$10::jsonb)
        ON CONFLICT (space_id,conversation_id,page_id,block_id) DO UPDATE SET
          source=CASE
            WHEN (CASE EXCLUDED.source WHEN 'manual' THEN 4 WHEN 'edit' THEN 3 WHEN 'reference' THEN 2 ELSE 1 END)
              > (CASE data.page_links.source WHEN 'manual' THEN 4 WHEN 'edit' THEN 3 WHEN 'reference' THEN 2 ELSE 1 END)
            THEN EXCLUDED.source
            ELSE data.page_links.source
          END,
          last_seen_at=EXCLUDED.last_seen_at,
          last_edited_at=CASE
            WHEN EXCLUDED.source='edit' THEN GREATEST(COALESCE(data.page_links.last_edited_at, EXCLUDED.last_seen_at), EXCLUDED.last_seen_at)
            ELSE data.page_links.last_edited_at
          END,
          anchor_json=COALESCE(EXCLUDED.anchor_json, data.page_links.anchor_json)
        RETURNING ${LINK_COLUMNS}`,
      values: [spaceId, crypto.randomUUID(), conversationId, input.pageId, input.blockId, input.source,
        principal.kind, principal.id, now, anchor ? JSON.stringify(anchor) : null],
      maxRows: 1,
    }))[0]!;
    return linkOf(row);
  }

  protected async requireLinkForActor(
    tx: DatabaseTransaction,
    spaceId: string,
    actor: Actor,
    linkId: string,
    permission: "read" | "edit",
  ): Promise<LinkRow> {
    const found = (await tx.query<LinkRow>({
      name: "page_link_get_v1",
      text: `SELECT ${LINK_COLUMNS} FROM data.page_links WHERE space_id=$1 AND link_id=$2`,
      values: [spaceId, linkId], maxRows: 1,
    }))[0];
    if (!found) throw new PageControlError("page_link_not_found", 404);
    await this.page(tx, spaceId, actor, found.page_id, permission);
    return found;
  }
}
