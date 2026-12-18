import { storedIso as iso } from "./stored-values.js";
import type { QueryResultRow } from "pg";
import { LIVE_AGENT_STATUS_SQL, PAGE_BODY_SAFETY_MAX_BYTES, PAGE_BODY_SAFETY_MAX_MIB, PAGE_BRIEFING_MAX_DAYS, PAGE_RESULT_KINDS, canonicalPublicShareSegment, derivePublicSlugFromTitle, extractParagraphExcerptAtOffset, isPlainRecord, listPageNornRunNames, normalizeCursorAnchorExcerpt, pageBlocks, pageChangeGist, pagePositionBetween as positionBetween, PagePositionError, pagePublishGateStatus, pageTitleLine, reassemblePageMarkdownFromBlocks, resolvePageBlockIdForHash, sanitizePageTitle, utf8ByteLength } from "@xmatrix/protocol";
import { canonicalPageMarkdown } from "@xmatrix/protocol/page-document";
import {
  assemblePageHeadBodies,
  assemblePageHeadBody,
  assemblePageRevisionBody,
  assemblePageRevisionsBatch,
  commitPageBlockDiff,
  purgePageBlocks,
  readActivePageBlocks,
  removePageBlocks,
  seedPageBlocks,
  splitAndVerifyPageBlocks,
  type StoredPageBlock,
} from "./page-block-storage.js";
import {
  executeHumanMemoryContextInTx,
  executeOpenBundleEditsAndPagesInTx,
  queryMessageEditsWithWindowInTx,
  readHumanOpenBundleGateInTx,
  type RawOpenBundleTreeRow,
  type ReadOpenBundleEditsAndPagesInput,
  type ReadOpenBundleEditsAndPagesResult,
} from "./page-bundle-batch-read.js";
import { spaceBilling } from "@xmatrix/billing";
import { readsOnly } from "./space-roles.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import type { DatabasePlacementContext } from "./context.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { retryTransactionBeforeCommit } from "./transaction-recovery.js";
import { channelCapabilityPredicate, requireChannelCapability } from "./channel-capability-policy.js";
import { loadPageLiveAgents } from "./channel-agent-presence.js";
import { requireAgentChannelAccess, type AgentChannelRunProof } from "./agent-channel-access.js";
import { PostgresChannelSpaceDirectory } from "./placement.js";
import {
  PostgresPublicShareRouteDirectory,
  buildPublicPageEtag,
  generatePublicShareId,
  resolvePublicSlugUpdate,
  type PublicShareHead,
  type PublicShareRoute,
} from "./public-share-routes.js";
import { deriveChangedBlocksForWrite, keepSectionChanges, readRevisionBodies, walkSectionChanges, type SectionRevisionRow } from "./page-section-changes.js";
import { baseRevisionForChange, buildPageRecentChangeEntries, clampRecentChangesLimit } from "./page-recent-changes.js";
import { keepBlames, walkBlame, type BlameRevisionRow } from "./page-blame.js";
import type {
  PageAuthor, PageBlame, PageBlockAwareness, PageComment, PageCommentStatus, PageCursorTrailEntry, PageCursorTrailScope, PageCursorTrailVerb, PageDocument, PageEditCursorAnchor, PageLatestResult, PageLink, PageLinkAnchor, PageMessageEdit, PageOverview, PageRecentChange, PageRecentChangesFeed, PageResult, PageResultKind, PageRevision, PageRevisionMoment, PageSearchHit, PageSummary, PageTreeAgent, PublicPage,
  PageGuest, PageReaderAudience, PageSharing, ShareResolveResult,
  SpaceDreamMetrics, SpaceDreamProposalResolution, SpaceDreamRecord, SpaceDreamReport,
} from "@xmatrix/protocol";
import {
  MAX_SPACE_DREAM_PAGES,
  readLatestSpaceDreamInTx,
  readSpaceDreamByIdInTx,
  recordSpaceDreamInTx,
  setSpaceDreamProposalStateInTx,
  startSpaceDreamInTx,
  type SpaceDreamSnapshotPage,
} from "./space-dream-control.js";
import {
  insertPageCursorTrailInTx,
  listConversationCursorTrailCandidatePageIdsInTx,
  listConversationCursorTrailInTx,
  type InsertPageCursorTrailInput,
} from "./page-cursor-trail.js";
import { activeSpaceContext, inActiveSpace, readInActiveSpace } from "./active-space.js";
import { createPageCommentInTx, listPageCommentsInTx, reanchorPageCommentsInTx, replyPageCommentInTx, updatePageCommentInTx } from "./page-comments.js";
import {
  importNotionPagesInTx,
  inspectNotionImportTargetInTx,
  prepareNotionImportBatch,
  type NotionImportPagesInput,
  type NotionImportTargetInspection,
} from "./page-notion-import.js";
import type { NotionMigrationBatchResponse } from "@xmatrix/protocol";
import { notionMigratedPageId } from "@xmatrix/protocol";

export type { PageAuthor, PageDocument, PageLink, PageRevision, PageSummary, PublicPage };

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

interface PageScopeInput {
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

const MAX_PAGES = 5_000;

/** Ctrl+F lists at most this many page hits; the dialog has the same ceiling. */
const PAGE_SEARCH_RESULT_LIMIT = 80;
const PAGE_SEARCH_MAX_TERMS = 8;
const PAGE_SEARCH_SNIPPET_CHARS = 160;
const MAX_GIT_REVISIONS = 5_000;
const MAX_DEPTH = 64;
const MAX_HISTORY = 200;
/** How far back a section's last change is looked for; older changes read as unknown. */
const BLOCK_UPDATE_REVISIONS = 30;
/** Conversations a page's blame names, the newest revisions' first. */
const MAX_BLAME_CONVERSATIONS = 200;
/** Suggestions older than this no longer wait on the page; History still has them. */
const SUGGESTION_WAIT_DAYS = 14;
/** At most this many suggestions wait on a page at once. */
const MAX_WAITING_SUGGESTIONS = 20;
/** Recent changes the Pages list shows, and at most when asked for more. */
const RECENT_CHANGES = 3;
const MAX_RECENT_CHANGES = 10;
const RECENT_CHANGE_SPARES = 4;
/** The Overview reads this far back, and at most this many results. */
const OVERVIEW_DAYS = 7;
/** A briefing is begun this many times without being written before it is left for a while. */
const BRIEFING_ATTEMPTS = 2;
/** The most pages one briefing is written from: the most recently changed. */
const MAX_BRIEFING_PAGES = 200;

/** Settled summary/result update on an open (non-restricted) Memory page for `space:pages` fanout. */
export interface OpenSpacePageSummaryEvent {
  spaceId: string;
  pageId: string;
  title: string;
  revision: number;
  summary: string;
  resultKind?: PageResultKind;
  resultText?: string;
  blockId?: string;
  blockTitle?: string;
  at: string;
}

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

/** Strictly sanitizes a commit-time Agent Channel cursor anchor before persistence or read projection. */
function sanitizePageEditCursorAnchor(raw: unknown): PageEditCursorAnchor | null {
  if (!isPlainRecord(raw)) return null;
  const blockId = typeof raw.blockId === "string" ? raw.blockId.trim() : "";
  if (!blockId || blockId.length > 300) return null;
  let charOffset: number | undefined;
  if (raw.charOffset !== undefined && raw.charOffset !== null) {
    if (
      typeof raw.charOffset !== "number"
      || !Number.isSafeInteger(raw.charOffset)
      || raw.charOffset < 0
      || raw.charOffset > 10_000_000
    ) {
      return null;
    }
    charOffset = raw.charOffset;
  }
  const paragraphExcerpt = normalizeCursorAnchorExcerpt(
    typeof raw.paragraphExcerpt === "string" ? raw.paragraphExcerpt : undefined,
  );
  return {
    blockId,
    ...(charOffset !== undefined ? { charOffset } : {}),
    ...(paragraphExcerpt ? { paragraphExcerpt } : {}),
  };
}

/** A person who reads a Space's Overview, as far as their briefings are written in the background. */
export interface PageBriefingReader { spaceId: string; userId: string; timeZone: string }

/** The stretch of time a briefing is of: within the year the Overview's widest briefing covers. */
function briefingStretch(input: { from: string; to: string }): { from: string; to: string } {
  const from = Date.parse(input.from), to = Date.parse(input.to);
  if (!Number.isFinite(from) || !Number.isFinite(to) || !(from < to) || to - from > (PAGE_BRIEFING_MAX_DAYS + 1) * 86_400_000) {
    throw new PageControlError("invalid_request", 400, "the stretch of time is invalid");
  }
  return { from: new Date(from).toISOString(), to: new Date(to).toISOString() };
}

type BriefingSpanRow = QueryResultRow & { page_id: string; first: string; last: string; at: Date | string };

/** For each of these pages that changed in the stretch, its first and last revision in it: the most recently changed first. */
function briefingSpanRows(tx: DatabaseTransaction, spaceId: string, pageIds: readonly string[],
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

function briefingHash(hash: string): string {
  if (!/^[0-9a-f]{64}$/u.test(hash)) throw new PageControlError("invalid_request", 400, "sourceHash is invalid");
  return hash;
}
const MAX_OVERVIEW_RESULTS = 500;
const MAX_LINKS = 500;
/**
 * An end from before `stopped` was stored cannot be told from a person pressing stop. Typing wakes
 * one only when it ended within this many days. A stop recorded from now on is never woken.
 */
const CO_WRITING_WAKE_ENDED_DAYS = 7;
const MAX_CONVERSATION_PAGES = 20;
/** The messages one read of their page edits may name, as a timeline shows them. */
const MAX_PAGE_EDIT_MESSAGES = 100;
const MAX_PAGE_EDIT_REVISIONS = 2000;
// pageHeadingSlug preserves separators anywhere, including before the first letter.
const BLOCK = /^[\p{L}\p{N}_-]{1,200}$/u;

function bounded(value: unknown, field: string, max = 300): string {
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

function resolvedPageTitle(raw: string | null | undefined): string {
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
const HEAD_REVISION = `LEFT JOIN data.page_revisions r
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
function pageSearchTerms(query: string): string[] {
  return [...new Set(query.toLocaleLowerCase().split(/\s+/u).filter(Boolean))].slice(0, PAGE_SEARCH_MAX_TERMS);
}

/**
 * Where a page answers a search: the section holding the query as typed; failing that the section
 * holding the most of its words. The name is the heading that names its document, so a match only
 * on that line is a title hit. Body wins.
 */
function pageSearchHit(title: string, body: string, pageId: string, query: string): PageSearchHit {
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

function blockId(value: unknown): string {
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

type PageRow = QueryResultRow & {
  page_id: string; parent_page_id: string | null; title: string | null; position: string;
  access_mode: "open" | "restricted"; head_revision: string | number; agent_suggest_only: boolean;
  storage_mode?: "legacy" | "blocks" | null;
  has_mirrored_body?: boolean | null;
  updated_at: Date | string; version: string | number; published_at: Date | string | null;
  public_id?: string | null; public_slug?: string | null; public_history_enabled?: boolean | null;
  summary?: string | null; summary_revision?: string | number | null; summary_at?: Date | string | null;
};

type RevisionRow = QueryResultRow & {
  revision: string | number; kind: PageRevision["kind"]; body?: string;
  authors_json: PageAuthor[]; conversation_ids: string[]; based_on_revision: string | number | null;
  created_at: Date | string;
  result_kind?: PageResultKind | null; result_text?: string | null;
};

type LinkRow = QueryResultRow & {
  link_id: string; conversation_id: string; page_id: string; block_id: string;
  source: PageLink["source"]; created_at: Date | string; last_seen_at: Date | string;
  anchor_json: PageLinkAnchor | null; resolved_at: Date | string | null;
};

const LINK_COLUMNS = "link_id,conversation_id,page_id,block_id,source,created_at,last_seen_at,anchor_json,resolved_at";

function linkOf(row: LinkRow): PageLink {
  return { linkId: row.link_id, conversationId: row.conversation_id, pageId: row.page_id,
    blockId: row.block_id, source: row.source, createdAt: iso(row.created_at), lastSeenAt: iso(row.last_seen_at),
    anchor: row.anchor_json ?? null, resolvedAt: row.resolved_at === null ? null : iso(row.resolved_at) };
}

/** A page's or a conversation's links, the most recently seen first. */
function linkRows(tx: DatabaseTransaction, spaceId: string, pageId: string | null, conversationId: string | null) {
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
async function readPageEditWindow(tx: DatabaseTransaction, spaceId: string, conversationId: string) {
  const [row] = await tx.query<QueryResultRow & {
    content_revision: string | number;
    edited_ids: string[];
  }>({
    name: "page_conversation_edit_window_v1",
    text: `SELECT COALESCE((SELECT content_revision FROM data.channel_content_counters
             WHERE space_id=$1 AND channel_id=$2), 0) AS content_revision,
           ARRAY(SELECT DISTINCT page_id FROM (
             SELECT page_id, source FROM data.page_links
             WHERE space_id=$1 AND conversation_id=$2
             ORDER BY last_seen_at DESC, link_id LIMIT ${MAX_LINKS}
           ) links WHERE source='edit' ORDER BY page_id) AS edited_ids`,
    values: [spaceId, conversationId],
    maxRows: 1,
  });
  const revision = Number(row?.content_revision);
  if (!row || row.content_revision == null || !Number.isSafeInteger(revision) || revision < 0) {
    throw new PageControlError("invalid_content_revision", 503);
  }
  return { contentAuthority: { protocolVersion: 1 as const, contentRevision: revision }, editedIds: row.edited_ids };
}

/** A discussion's anchor as a client sent it: a bounded quote and two opaque positions. */
function linkAnchor(value: PageLinkAnchor): PageLinkAnchor {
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

function revisionOf(row: RevisionRow): PageRevision {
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

type Actor = PageActor;

/** A conversation co-writing a page, named by the person starting or ending it. */
interface CoWritingInput {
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
type TreeRow = PageRow & AccessView & { governance: boolean; openToAll: boolean };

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

async function resolveAccessibleTreeRows(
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
  // Pages stored in `storage_mode = 'blocks'` with revision mirroring disabled
  // have an empty `page_revisions.body`; derive their titles from active blocks
  // only when the head revision is unmirrored (`!row.has_mirrored_body`).
  const detailSet = detail === "all" ? null : new Set(detail);
  const needsBlockTitle = readable
    .filter((row) =>
      row.storage_mode === "blocks" && !row.title && !row.has_mirrored_body
      && (!detailSet || detailSet.has(row.page_id)),
    )
    .map((row) => row.page_id);
  if (needsBlockTitle.length > 0) {
    const blockBodies = await assemblePageHeadBodies(tx, spaceId, needsBlockTitle);
    for (const row of readable) {
      if (row.storage_mode === "blocks" && !row.title) {
        const body = blockBodies.get(row.page_id);
        if (body !== undefined) row.title = pageTitleLine(body)?.title ?? null;
      }
    }
  }
  for (const row of readable) {
    if (row.title !== null && row.title !== undefined) {
      row.title = sanitizePageTitle(row.title);
    }
  }
  return readable;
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

export class PostgresPageRepository {
  private readonly publicShareRoutes: PostgresPublicShareRouteDirectory;

  constructor(private readonly database: AuthorityDatabase, private readonly options: PageRepositoryOptions = {}) {
    if (database.cacheMode !== "disabled") throw new PageControlError("cached_authority_forbidden", 500);
    this.publicShareRoutes = new PostgresPublicShareRouteDirectory(database);
  }

  private async ensurePagePublicId(requestId: string, spaceId: string, pageId: string, existing?: string | null): Promise<string> {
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

  private isBlocksEnabled(spaceId: string): boolean {
    return this.options.isBlockStorageEnabled?.(spaceId) === true;
  }

  private mirrorRevisions(): boolean {
    return this.options.mirrorPageRevisions !== false;
  }

  /**
   * A page revision counts toward a Free Space's allowance, whoever wrote it,
   * and an Agent's uses a paid Space's credit (docs/design/agent-credits.md).
   */
  private async chargeRevision(tx: DatabaseTransaction, spaceId: string, actor: Actor, now: string): Promise<void> {
    const rejection = await spaceBilling.durableWrite(tx, { spaceId, now, kind: "page_revision",
      author: actor.isAgent ? "agent" : "person", creditsWaived: spaceId === this.options.creditsWaivedSpaceId,
      ownerUserId: actor.userId, authorName: actor.isAgent ? actor.author.label : "" });
    if (rejection) throw new PageControlError(rejection.code, rejection.status, rejection.message, rejection.details);
  }

  private inSpace<T>(requestId: string, operation: string, spaceId: string,
    callback: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
    return inActiveSpace(this.database, { requestId, operation, spaceId }, PageControlError, callback);
  }

  /** Lock-free reads retain READ COMMITTED's per-statement snapshots and placement fences. */
  private readInSpace<T>(requestId: string, operation: string, spaceId: string,
    callback: (tx: DatabaseTransaction) => Promise<T>, resolvedPlacement?: DatabasePlacementContext): Promise<T> {
    return readInActiveSpace(this.database, { requestId, operation, spaceId, resolvedPlacement }, PageControlError, callback);
  }

  private accessibleTree(tx: DatabaseTransaction, spaceId: string, actor: Actor,
    detail: TreeDetail = "all", chainIds?: readonly string[]): Promise<TreeRow[]> {
    return accessibleTree(tx, spaceId, actor, detail, chainIds);
  }

  private async page(tx: DatabaseTransaction, spaceId: string, actor: Actor, pageId: string,
    need: "read" | "edit"): Promise<TreeRow> {
    const tree = await this.accessibleTree(tx, spaceId, actor, [pageId], [pageId]);
    const row = tree.find((item) => item.page_id === pageId);
    if (!row) throw new PageControlError("page_not_found", 404);
    if (need === "edit" && !row.canEdit) throw new PageControlError("page_edit_forbidden", 403);
    return row;
  }

  private requireStructure(actor: Actor): void {
    if (readsOnly(actor.role)) throw new PageControlError("page_edit_forbidden", 403);
  }

  private async ensurePagePublicIds(requestId: string, spaceId: string, pageIds: readonly string[]): Promise<Map<string, string>> {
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

  private summary(row: TreeRow): PageSummary {
    return {
      pageId: row.page_id, parentPageId: row.parent_page_id, title: resolvedPageTitle(row.title), position: row.position,
      accessMode: row.access_mode, headRevision: Number(row.head_revision),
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

  /** The Space a conversation belongs to, for a principal that may read it. */
  async spaceOfConversation(input: { requestId: string; conversationId: string; principal: PagePrincipal }):
    Promise<{ spaceId: string }> {
    return this.readInConversation(input, "page.conversation.space", async (_tx, spaceId) => ({ spaceId }));
  }

  /**
   * The pages a conversation is linked to, whole at their heads, for the
   * mirror a Run reads: the most recently linked first, at most 20. Daemons
   * refresh every hosted conversation's mirror every 15 seconds, so this is
   * one session of lock-free single_read statements rather than a space lookup,
   * a link list and a read per page.
   */
  async conversationPages(input: { requestId: string; conversationId: string; principal: PagePrincipal }):
    Promise<{ spaceId: string; pages: PageDocument[]; readOnlyPageIds: string[] }> {
    return this.readInConversation(input, "page.conversation.pages", async (tx, spaceId, actor) => {
      const tree = new Map((await this.accessibleTree(tx, spaceId, actor)).map((row) => [row.page_id, row]));
      const links = (await linkRows(tx, spaceId, null, input.conversationId)).filter((link) => tree.has(link.page_id));
      // A page someone only looked at is not one the conversation works on: it comes after the pages
      // that were linked, referenced or edited, and is named apart so a launch does not carry it whole.
      const worked = new Set(links.filter((link) => link.source !== "read").map((link) => link.page_id));
      const linked = [...new Set(links.map((link) => link.page_id))];
      const pageIds = [...linked.filter((pageId) => worked.has(pageId)), ...linked.filter((pageId) => !worked.has(pageId))]
        .slice(0, MAX_CONVERSATION_PAGES);
      if (pageIds.length === 0) return { spaceId, pages: [], readOnlyPageIds: [] };
      const revisions = new Map((await tx.query<RevisionRow & { page_id: string }>({
        name: "page_head_revisions_v1",
        text: `SELECT r.page_id,r.revision,r.kind,r.body,r.authors_json,r.conversation_ids,r.based_on_revision,r.created_at
          FROM data.page_revisions r JOIN unnest($2::text[], $3::bigint[]) AS head(page_id, revision)
            ON r.page_id=head.page_id AND r.revision=head.revision
          WHERE r.space_id=$1`,
        values: [spaceId, pageIds, pageIds.map((pageId) => String(tree.get(pageId)!.head_revision))],
        maxRows: pageIds.length,
      })).map((row) => [row.page_id, row]));
      const blockPageIds = pageIds.filter(
        (pageId) => tree.get(pageId)?.storage_mode === "blocks" && !(revisions.get(pageId)?.body),
      );
      const blockBodies = blockPageIds.length > 0
        ? await assemblePageHeadBodies(tx, spaceId, blockPageIds)
        : new Map<string, string>();
      return { spaceId, pages: pageIds.map((pageId) => {
        const rev = revisions.get(pageId);
        if (!rev) throw new PageControlError("page_revision_not_found", 404);
        const body = blockBodies.get(pageId) ?? rev.body ?? "";
        return { ...this.summary(tree.get(pageId)!), body, revisionInfo: revisionOf(rev) };
      }), readOnlyPageIds: pageIds.filter((pageId) => !worked.has(pageId)) };
    });
  }

  /**
   * What each of an Agent's messages in a conversation follows on pages: the revisions its Instance committed from
   * that conversation after its previous message, up to this one. A message shows them, as a tool call shows what
   * it did; nothing else is said in the conversation. Only pages the reader can open are named.
   */
  private async readBracketedPageEditsInTx(
    tx: DatabaseTransaction,
    spaceId: string,
    actor: Actor,
    conversationId: string,
    messageIds: string[],
    extraTreeIds: readonly string[] = [],
    initialWindow?: { contentAuthority: { protocolVersion: 1; contentRevision: number }; editedIds: string[] },
    initialTree?: { treeById: Map<string, TreeRow>; checkedIds: ReadonlySet<string> },
  ): Promise<{
    spaceId: string;
    edits: PageMessageEdit[];
    contentAuthority: { protocolVersion: 1; contentRevision: number };
    treeById?: Map<string, TreeRow>;
    checkedIds?: ReadonlySet<string>;
  }> {
    // Each statement has its own snapshot. Bracket the multi-statement
    // path and discard all cards if either the channel or link set changed.
    let window = initialWindow ?? await readPageEditWindow(tx, spaceId, conversationId);
    let treeById: Map<string, TreeRow> | undefined;
    let checkedIds: ReadonlySet<string> | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      const { contentAuthority, editedIds } = window;
      if (!messageIds.length || !editedIds.length) {
        return {
          spaceId, edits: [], contentAuthority,
          ...(attempt === 0 && initialTree ? initialTree : {}),
        };
      }
      const unionIds = extraTreeIds.length > 0 ? [...new Set([...editedIds, ...extraTreeIds])] : editedIds;
      if (attempt === 0 && initialTree && unionIds.every((id) => initialTree.checkedIds.has(id))) {
        treeById = initialTree.treeById;
        checkedIds = initialTree.checkedIds;
      } else {
        treeById = new Map((await this.accessibleTree(tx, spaceId, actor, unionIds, unionIds))
          .map((row) => [row.page_id, row]));
        checkedIds = new Set(unionIds);
      }
      const read = await this.readMessageEditsWithWindow(tx, spaceId, conversationId, messageIds, editedIds, treeById);
      window = read.window;
      if (window.contentAuthority.contentRevision === contentAuthority.contentRevision
        && window.editedIds.length === editedIds.length
        && window.editedIds.every((id, i) => id === editedIds[i])) {
        return { spaceId, edits: read.edits, contentAuthority, treeById, checkedIds };
      }
    }
    throw new PageControlError("page_edit_window_changed", 409);
  }

  private async resolveHumanGate(
    tx: DatabaseTransaction,
    spaceId: string,
    conversationId: string,
    principal: PagePrincipal,
    staticCandidateIds: readonly string[],
  ) {
    const gate = await readHumanOpenBundleGateInTx(tx, {
      spaceId, conversationId, userId: principal.id, maxLinks: MAX_LINKS,
      staticCandidateIds, maxPages: MAX_PAGES,
    });
    const actor = this.humanReadActor(principal, gate.role, gate.channelAuthorized);
    if (gate.contentRevision === null) throw new PageControlError("invalid_content_revision", 503);
    const unionIds = [...new Set([...gate.editedIds, ...staticCandidateIds])];
    const resolved = unionIds.length > 0
      ? await resolveAccessibleTreeRows(tx, spaceId, actor, unionIds, gate.treeRows)
      : [];
    return {
      actor,
      initialWindow: { contentAuthority: { protocolVersion: 1 as const, contentRevision: gate.contentRevision }, editedIds: gate.editedIds },
      initialTree: { treeById: new Map(resolved.map((row) => [row.page_id, row])), checkedIds: new Set(unionIds) },
    };
  }

  async conversationPageEdits(input: { requestId: string; conversationId: string; messageIds: readonly string[];
    principal: PagePrincipal; spaceId?: string }): Promise<{
      spaceId: string;
      edits: PageMessageEdit[];
      contentAuthority: { protocolVersion: 1; contentRevision: number };
    }> {
    const messageIds = [...new Set(input.messageIds.map((id) => bounded(id, "messageId")))];
    if (messageIds.length > MAX_PAGE_EDIT_MESSAGES) {
      throw new PageControlError("invalid_request", 400, `at most ${MAX_PAGE_EDIT_MESSAGES} messages`);
    }
    if (input.principal.kind === "user" && input.spaceId) {
      const spaceId = bounded(input.spaceId, "spaceId");
      const conversationId = bounded(input.conversationId, "conversationId");
      return this.readInSpace(bounded(input.requestId, "requestId"), "page.conversation.edits", spaceId, async (tx) => {
        const { actor, initialWindow, initialTree } = await this.resolveHumanGate(
          tx, spaceId, conversationId, input.principal, [],
        );
        const { edits, contentAuthority } = await this.readBracketedPageEditsInTx(
          tx, spaceId, actor, conversationId, messageIds, [], initialWindow, initialTree,
        );
        return { spaceId, edits, contentAuthority };
      });
    }
    return this.readInConversation(input, "page.conversation.edits", async (tx, spaceId, actor) => {
      const { edits, contentAuthority } = await this.readBracketedPageEditsInTx(
        tx, spaceId, actor, input.conversationId, messageIds,
      );
      return { spaceId, edits, contentAuthority };
    });
  }

  private async readMessageEditsWithWindow(tx: DatabaseTransaction, spaceId: string, conversationId: string,
    messageIds: string[], editedIds: string[], treeById: ReadonlyMap<string, TreeRow>): Promise<{
      edits: PageMessageEdit[];
      window: { contentAuthority: { protocolVersion: 1; contentRevision: number }; editedIds: string[] };
    }> {
    const tree = new Map<string, TreeRow>();
    for (const pageId of editedIds) {
      const row = treeById.get(pageId);
      if (row) tree.set(pageId, row);
    }
    if (tree.size === 0) {
      return { edits: [], window: await readPageEditWindow(tx, spaceId, conversationId) };
    }
    const { contentRevision, editedIds: nextEditedIds, rows } = await queryMessageEditsWithWindowInTx(tx, {
      spaceId, conversationId, messageIds, pageIds: [...tree.keys()],
      maxEditRevisions: MAX_PAGE_EDIT_REVISIONS, maxLinks: MAX_LINKS,
    });
    if (contentRevision === null) throw new PageControlError("invalid_content_revision", 503);
    const edits = new Map<string, PageMessageEdit>();
    for (const row of rows) {
      const key = `${row.message_id}\u0000${row.page_id}`;
      let edit = edits.get(key);
      if (!edit) {
        edit = { messageId: row.message_id, pageId: row.page_id, title: this.summary(tree.get(row.page_id)!).title,
          revisions: [] };
        edits.set(key, edit);
      }
      edit.revisions.push({ revision: Number(row.revision),
        basedOnRevision: row.based_on_revision === null ? null : Number(row.based_on_revision) });
      if (row.result_kind && row.result_text) {
        edit.result = { kind: row.result_kind, text: row.result_text };
      }
      const anchor = sanitizePageEditCursorAnchor(row.cursor_anchor_json);
      if (anchor && anchor.blockId === row.message_id) {
        edit.cursorAnchor = anchor;
      }
    }
    return {
      edits: [...edits.values()],
      window: { contentAuthority: { protocolVersion: 1, contentRevision }, editedIds: nextEditedIds },
    };
  }

  private async readConversationTrailInTx(
    tx: DatabaseTransaction,
    spaceId: string,
    conversationId: string,
    actor: Actor,
    limit?: number,
    extraCandidatePageIds: readonly string[] = [],
  ): Promise<{
    accessiblePages: Map<string, { title: string; headRevision: number }>;
    entries: PageCursorTrailEntry[];
  }> {
    const trailCandidateIds = await listConversationCursorTrailCandidatePageIdsInTx(tx, { spaceId, conversationId });
    const candidates = new Set([...trailCandidateIds, ...extraCandidatePageIds]);
    if (candidates.size === 0) return { accessiblePages: new Map(), entries: [] };
    const candidateIds = [...candidates];
    const tree = await this.accessibleTree(tx, spaceId, actor, candidateIds, candidateIds);
    // Ancestors participate in inherited access checks but have no projected
    // details (including updated_at) unless they are themselves candidates.
    const accessiblePages = new Map<string, { title: string; headRevision: number }>();
    for (const row of tree) {
      if (!candidates.has(row.page_id)) continue;
      accessiblePages.set(row.page_id, { title: resolvedPageTitle(row.title), headRevision: Number(row.head_revision) });
    }
    const hasAccessibleTrailPage = trailCandidateIds.some((pageId) => accessiblePages.has(pageId));
    const entries = hasAccessibleTrailPage
      ? await listConversationCursorTrailInTx(tx, {
        spaceId,
        conversationId,
        accessiblePages,
        ...(limit !== undefined ? { limit } : {}),
      })
      : [];
    return { accessiblePages, entries };
  }

  /**
   * Lists authorized Memory cursor trail events recorded for a conversation: every page/section
   * read, search hit, diff check, block read, launch injection, and edit visited by an Agent
   * (or inline editor) from this Flow. Only pages the caller can read are returned, and
   * explicitly unlinked pages are excluded.
   */
  async conversationCursorTrail(input: {
    requestId: string;
    conversationId: string;
    principal: PagePrincipal;
    spaceId?: string;
    limit?: number;
  }): Promise<{ spaceId: string; entries: PageCursorTrailEntry[] }> {
    return this.readInConversation(input, "page.conversation.cursor_trail", async (tx, spaceId, actor) => {
      const { entries } = await this.readConversationTrailInTx(
        tx,
        spaceId,
        bounded(input.conversationId, "conversationId"),
        actor,
        input.limit,
      );
      return { spaceId, entries };
    });
  }

  /**
   * Records one or more Memory cursor trail visits for an authorized actor/conversation pair
   * (used by read paths outside `read()`/`commitEdit()`, such as `search`, `changes`, `block read`,
   * and launch-injected context).
   */
  async recordCursorTrail(input: {
    requestId: string;
    spaceId: string;
    conversationId: string;
    principal: PagePrincipal;
    entries: ReadonlyArray<{
      pageId: string;
      blockId?: string;
      verb: PageCursorTrailVerb;
      scope: PageCursorTrailScope;
      revision?: number | null;
      baseRevision?: number | null;
      charOffset?: number | null;
      charEnd?: number | null;
      focusText?: string | null;
    }>;
  }): Promise<{ recorded: number }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const conversationId = bounded(input.conversationId, "conversationId");
    if (input.entries.length === 0) return { recorded: 0 };
    return this.inSpace(bounded(input.requestId, "requestId"), "page.cursor_trail.record", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.requireConversationReaders(tx, spaceId, conversationId, actor, input.principal);
      const recorded = await insertPageCursorTrailInTx(
        tx,
        input.entries.map((entry) => ({
          spaceId,
          conversationId,
          pageId: entry.pageId,
          blockId: entry.blockId ?? "",
          actorKind: input.principal.kind,
          actorId: input.principal.id,
          actorName: actor.author.label,
          verb: entry.verb,
          scope: entry.scope,
          revision: entry.revision ?? null,
          baseRevision: entry.baseRevision ?? null,
          charOffset: entry.charOffset ?? null,
          charEnd: entry.charEnd ?? null,
          focusText: entry.focusText ?? null,
        })),
      );
      return { recorded };
    });
  }

  /** Runs a lock-free read `callback` in the conversation's Space, as a reader who may read the conversation. */
  private async readInConversation<T>(
    input: { requestId: string; conversationId: string; principal: PagePrincipal; spaceId?: string },
    operation: string,
    callback: (tx: DatabaseTransaction, spaceId: string, actor: Actor) => Promise<T>,
  ): Promise<T> {
    const conversationId = bounded(input.conversationId, "conversationId");
    const requestId = bounded(input.requestId, "requestId");
    let spaceId = input.spaceId ? bounded(input.spaceId, "spaceId") : undefined;
    if (!spaceId) {
      const route = await new PostgresChannelSpaceDirectory(this.database).resolve(
        { requestId, operation: "page.conversation.resolve" }, conversationId);
      if (!route) throw new PageControlError("channel_not_found", 404);
      spaceId = route.spaceId;
    }
    const resolvedSpaceId = spaceId;
    return this.readInSpace(requestId, operation, resolvedSpaceId, async (tx) => {
      const actor = await pageActor(tx, resolvedSpaceId, input.principal, false);
      await requireChannelCapability(tx, { capability: "message_content_read", channelId: conversationId,
        spaceId: resolvedSpaceId, principal: { kind: "user", id: actor.userId },
        error: (failure) => new PageControlError(failure.code, failure.status) });
      return callback(tx, resolvedSpaceId, actor);
    });
  }

  async tree(input: { requestId: string; spaceId: string; principal: PagePrincipal }):
    Promise<{ pages: PageSummary[] }> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const result = await this.readInSpace(requestId, "page.tree", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const tree = await this.accessibleTree(tx, spaceId, actor);
      if (tree.length === 0) return { pages: [] };
      const pageIds = tree.map((row) => row.page_id);
      const headRevisions = tree.map((row) => String(row.head_revision));
      // How far a person has read each page is theirs: an Agent Run has none.
      const reads = input.principal.kind !== "user" ? [] : await tx.query<QueryResultRow & { page_id: string; revision: string }>({
        name: "page_tree_reads_v1",
        text: `SELECT page_id, revision::text FROM data.page_reads WHERE space_id=$1 AND user_id=$2 LIMIT ${MAX_PAGES}`,
        values: [spaceId, actor.userId], maxRows: MAX_PAGES });
      const read = new Map(reads.map((row) => [row.page_id, Number(row.revision)]));
      // Head revision timestamp + authors (content freshness immune to reparent/rename, zero body read).
      const headMetaRows = await tx.query<QueryResultRow & {
        page_id: string; created_at: Date | string; authors_json: PageAuthor[];
      }>({
        name: "page_tree_head_meta_v1",
        text: `SELECT r.page_id, r.created_at, r.authors_json
          FROM data.page_revisions r
          JOIN unnest($2::text[], $3::bigint[]) AS head(page_id, revision)
            ON r.page_id=head.page_id AND r.revision=head.revision
          WHERE r.space_id=$1`,
        values: [spaceId, pageIds, headRevisions], maxRows: tree.length });
      const headMeta = new Map(headMetaRows.map((row) => [row.page_id, row]));
      // Latest recorded change outcome per page from `page_results` (already written by Hub page-summary).
      const resultRows = await tx.query<QueryResultRow & {
        page_id: string; revision: string; kind: PageResultKind; text: string;
        block_id: string | null; block_title: string | null; created_at: Date | string;
      }>({
        name: "page_tree_latest_results_v1",
        text: `SELECT DISTINCT ON (r.page_id)
            r.page_id, r.revision::text, r.kind, r.text, r.block_id, r.block_title, r.created_at
          FROM data.page_results r
          JOIN unnest($2::text[], $3::bigint[]) AS head(page_id, revision)
            ON r.page_id=head.page_id AND r.revision <= head.revision
          WHERE r.space_id=$1
          ORDER BY r.page_id, r.revision DESC
          LIMIT ${MAX_PAGES}`,
        values: [spaceId, pageIds, headRevisions], maxRows: MAX_PAGES });
      const latestResultByPage = new Map<string, PageLatestResult>(resultRows.map((row) => [row.page_id, {
        revision: Number(row.revision),
        kind: row.kind,
        text: row.text,
        block: row.block_id && row.block_title ? { id: row.block_id, title: row.block_title } : null,
        createdAt: iso(row.created_at),
      }]));
      return {
        pages: tree.map((row) => {
          const head = headMeta.get(row.page_id);
          return {
            ...this.summary(row),
            readRevision: read.get(row.page_id) ?? null,
            lastEditedAt: head ? iso(head.created_at) : null,
            lastEditedBy: head && Array.isArray(head.authors_json) ? head.authors_json : [],
            latestResult: latestResultByPage.get(row.page_id) ?? null,
          };
        }),
      };
    });
    const missingIds = result.pages.filter((page) => !page.publicId).map((page) => page.pageId);
    if (missingIds.length > 0) {
      try {
        const minted = await this.ensurePagePublicIds(requestId, spaceId, missingIds);
        for (const page of result.pages) {
          if (!page.publicId) {
            const assigned = minted.get(page.pageId);
            if (assigned) page.publicId = assigned;
          }
        }
      } catch {
        // Non-fatal fallback when write is unavailable.
      }
    }
    return result;
  }

  /**
   * Title and current text of every page the principal can read. A restricted
   * page the reader cannot open is not a candidate, same as the tree.
   */
  async search(input: { requestId: string; spaceId: string; principal: PagePrincipal; query: string }):
    Promise<{ results: PageSearchHit[] }> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const query = typeof input.query === "string" ? input.query.trim() : "";
    if (!query || query.length > 200) throw new PageControlError("invalid_request", 400, "Search query is invalid");
    const result = await this.readInSpace(requestId, "page.search", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const tree = await this.accessibleTree(tx, spaceId, actor);
      if (tree.length === 0) return { results: [] };
      // A page answers when it holds every word, wherever each is; the ones holding the query as
      // typed come first. Text without spaces is one word, so it is matched as before.
      const terms = pageSearchTerms(query);
      const rows = await tx.query<QueryResultRow & { page_id: string; title: string | null; body: string }>({
        name: "page_search_heads_v4",
        text: `SELECT p.page_id, data.page_title(r.body) AS title, r.body
          FROM data.pages p
          JOIN data.page_revisions r
            ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision
          WHERE p.space_id=$1 AND p.page_id = ANY($2::text[])
            AND NOT EXISTS (SELECT 1 FROM unnest($4::text[]) AS term WHERE strpos(lower(r.body), term) = 0)
          ORDER BY (strpos(lower(r.body), lower($3)) > 0) DESC, p.updated_at DESC
          LIMIT ${PAGE_SEARCH_RESULT_LIMIT}`,
        values: [spaceId, tree.map((row) => row.page_id), query, terms],
        maxRows: PAGE_SEARCH_RESULT_LIMIT,
      });
      const byId = new Map(tree.map((row) => [row.page_id, row]));
      const attachShareMeta = (hit: PageSearchHit): PageSearchHit => {
        const meta = byId.get(hit.pageId);
        if (!meta) return hit;
        return {
          ...hit,
          ...(meta.public_id ? { publicId: meta.public_id } : {}),
          ...(meta.public_slug !== undefined ? { publicSlug: meta.public_slug } : {}),
          ...(meta.published_at && meta.openToAll ? { published: true } : {}),
        };
      };
      const matchedIds = new Set(rows.map((row) => row.page_id));
      const unmirroredBlockPages = tree.filter(
        (row) => row.storage_mode === "blocks" && !row.has_mirrored_body && !matchedIds.has(row.page_id),
      );
      if (unmirroredBlockPages.length === 0) {
        return { results: rows.map((row) => attachShareMeta(pageSearchHit(resolvedPageTitle(row.title), row.body ?? "", row.page_id, query))) };
      }
      const blockBodies = await assemblePageHeadBodies(tx, spaceId, unmirroredBlockPages.map((row) => row.page_id));
      const lowerQuery = query.toLowerCase();
      const extra: Array<{ page_id: string; title: string | null; body: string; updatedAt: number; phrase: boolean }> = [];
      for (const pageRow of unmirroredBlockPages) {
        const body = blockBodies.get(pageRow.page_id) ?? "";
        const lowerBody = body.toLowerCase();
        if (terms.every((term) => lowerBody.includes(term))) {
          extra.push({
            page_id: pageRow.page_id,
            title: pageTitleLine(body)?.title ?? pageRow.title,
            body,
            updatedAt: Date.parse(iso(pageRow.updated_at)),
            phrase: lowerBody.includes(lowerQuery),
          });
        }
      }
      const combined = [
        ...rows.map((row) => ({
          ...row,
          updatedAt: byId.has(row.page_id) ? Date.parse(iso(byId.get(row.page_id)!.updated_at)) : 0,
          phrase: (row.body ?? "").toLowerCase().includes(lowerQuery),
        })),
        ...extra,
      ]
        .sort((a, b) => Number(b.phrase) - Number(a.phrase) || b.updatedAt - a.updatedAt)
        .slice(0, PAGE_SEARCH_RESULT_LIMIT);
      return { results: combined.map((row) => attachShareMeta(pageSearchHit(resolvedPageTitle(row.title), row.body ?? "", row.page_id, query))) };
    });
    const missingIds = result.results.filter((hit) => !hit.publicId).map((hit) => hit.pageId);
    if (missingIds.length > 0) {
      try {
        const minted = await this.ensurePagePublicIds(requestId, spaceId, missingIds);
        for (const hit of result.results) {
          if (!hit.publicId) {
            const assigned = minted.get(hit.pageId);
            if (assigned) hit.publicId = assigned;
          }
        }
      } catch {
        // Non-fatal fallback when write is unavailable.
      }
    }
    return result;
  }

  private async nornTaggedPages(
    input: { requestId: string; spaceId: string; principal: PagePrincipal },
    operation: string,
    keyword: "lib" | "facts",
  ): Promise<{ pages: Array<{ pageId: string; title: string; body: string; canEdit: boolean }> }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    return this.readInSpace(bounded(input.requestId, "requestId"), operation, spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const tree = await this.accessibleTree(tx, spaceId, actor);
      if (tree.length === 0) return { pages: [] };
      const editable = new Map(tree.map((row) => [row.page_id, row.canEdit]));
      const rows = await tx.query<QueryResultRow & { page_id: string; title: string | null; body: string }>({
        name: "page_norn_tagged_heads_v1",
        text: `SELECT p.page_id, data.page_title(r.body) AS title, r.body
          FROM data.pages p
          JOIN data.page_revisions r
            ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision
          WHERE p.space_id=$1 AND p.page_id = ANY($2::text[])
            AND strpos(r.body, 'norn') > 0 AND strpos(r.body, $3) > 0
          ORDER BY p.page_id
          LIMIT ${MAX_PAGES}`,
        values: [spaceId, tree.map((row) => row.page_id), keyword],
        maxRows: MAX_PAGES,
      });
      const matchedIds = new Set(rows.map((row) => row.page_id));
      const extraBlockIds = tree
        .filter((row) => row.storage_mode === "blocks" && !row.has_mirrored_body && !matchedIds.has(row.page_id))
        .map((row) => row.page_id);
      const merged = [...rows];
      if (extraBlockIds.length > 0) {
        const blockBodies = await assemblePageHeadBodies(tx, spaceId, extraBlockIds);
        for (const pageId of extraBlockIds) {
          const body = blockBodies.get(pageId) ?? "";
          if (body.includes("norn") && body.includes(keyword)) {
            merged.push({ page_id: pageId, title: pageTitleLine(body)?.title ?? null, body });
          }
        }
        merged.sort((a, b) => a.page_id.localeCompare(b.page_id));
      }
      return {
        pages: merged.map((row) => ({
          pageId: row.page_id,
          title: resolvedPageTitle(row.title),
          body: row.body ?? "",
          canEdit: editable.get(row.page_id) === true,
        })),
      };
    });
  }

  /**
   * Current head text of every page the principal can read that may declare a
   * `norn ... lib` Space library block. Uses `accessibleTree` so restricted
   * pages unreadable by the caller are never exposed as libraries.
   */
  async libraryPages(input: { requestId: string; spaceId: string; principal: PagePrincipal }):
    Promise<{ pages: Array<{ pageId: string; title: string; body: string }> }> {
    return this.nornTaggedPages(input, "page.library_pages", "lib");
  }

  /**
   * Current head text and editability of every page the principal can read that
   * may declare a `norn ... facts` fact block. Uses `accessibleTree` so restricted
   * pages unreadable by the caller are never exposed.
   */
  async factPages(input: { requestId: string; spaceId: string; principal: PagePrincipal }):
    Promise<{ pages: Array<{ pageId: string; title: string; body: string; canEdit: boolean }> }> {
    return this.nornTaggedPages(input, "page.fact_pages", "facts");
  }

  /** Whether a principal may read a page and edit it, and its head, without its text: what a live ticket needs. */
  async access(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; write?: boolean }):
    Promise<{ canEdit: boolean; agentSuggestOnly: boolean; headRevision: number }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const run = input.write && input.principal.kind === "agent" && input.principal.runProof
      ? this.inSpace.bind(this)
      : this.readInSpace.bind(this);
    return run(bounded(input.requestId, "requestId"), "page.access", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, input.write ?? false);
      const row = await this.page(tx, spaceId, actor, pageId, input.write ? "edit" : "read");
      return { canEdit: row.canEdit, agentSuggestOnly: row.agent_suggest_only, headRevision: Number(row.head_revision) };
    });
  }

  private humanReadActor(principal: PagePrincipal, role: string | null, channelAuthorized: boolean): Actor {
    if (!role) throw new PageControlError("space_not_found", 404);
    if (!channelAuthorized) throw new PageControlError("channel_not_found", 404);
    const label = (principal.label ?? principal.id).slice(0, 200);
    return { userId: principal.id, role: role as Actor["role"], isAgent: false, author: { kind: "user", id: principal.id, label } };
  }

  async readConversationMemoryContext(input: {
    requestId: string; spaceId: string; conversationId: string;
    principal: PagePrincipal; resolvedPlacement?: DatabasePlacementContext; trailLimit?: number;
  }): Promise<{ spaceId: string; entries: PageCursorTrailEntry[]; links: PageLink[] }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const conversationId = bounded(input.conversationId, "conversationId");
    if (input.principal.kind === "user") {
      return this.readInSpace(bounded(input.requestId, "requestId"), "page.conversation.memory_context", spaceId, (tx) => {
        let actor!: Actor;
        return executeHumanMemoryContextInTx({
          tx, spaceId, conversationId, userId: input.principal.id, maxLinks: MAX_LINKS, maxTrailCandidatePages: 500,
          onRole: (role, ok) => { actor = this.humanReadActor(input.principal, role, ok); },
          loadTree: (ids) => this.accessibleTree(tx, spaceId, actor, ids, ids),
          pageMetaOf: (row) => ({ title: resolvedPageTitle(row.title), headRevision: Number(row.head_revision) }),
          loadTrail: (accessiblePages) => listConversationCursorTrailInTx(tx, {
            spaceId, conversationId, accessiblePages, ...(input.trailLimit !== undefined ? { limit: input.trailLimit } : {}),
          }),
          mapLink: (row) => linkOf(row as LinkRow),
        });
      }, input.resolvedPlacement);
    }
    return this.readInConversation(input, "page.conversation.memory_context", async (tx, resolvedSpaceId, actor) => {
      const rows = await linkRows(tx, resolvedSpaceId, null, conversationId);
      const { accessiblePages, entries } = await this.readConversationTrailInTx(
        tx, resolvedSpaceId, conversationId, actor, input.trailLimit, rows.map((row) => row.page_id),
      );
      return { spaceId: resolvedSpaceId, entries, links: rows.filter((row) => accessiblePages.has(row.page_id)).map(linkOf) };
    });
  }

  async readOpenBundleEditsAndPages(
    input: ReadOpenBundleEditsAndPagesInput & { readonly principal: PagePrincipal },
  ): Promise<ReadOpenBundleEditsAndPagesResult> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const conversationId = bounded(input.conversationId, "conversationId");
    const agentMessageIds = [...new Set(input.agentMessageIds.map((id) => bounded(id, "messageId")))];
    if (agentMessageIds.length > MAX_PAGE_EDIT_MESSAGES) {
      throw new PageControlError("invalid_request", 400, `at most ${MAX_PAGE_EDIT_MESSAGES} messages`);
    }
    const staticCandidateIds = [...new Set([
      ...input.inlineEmbedPageIds, ...input.inlineChipOnlyPageIds, ...input.trailBlockPageIds,
      ...input.linkedCandidates.map((link) => link.pageId),
    ].map((id) => bounded(id, "pageId")))];
    if (agentMessageIds.length === 0 && staticCandidateIds.length === 0) {
      return { pageDocuments: {}, pageRevisions: {}, summaries: [] };
    }
    const runCombined = (tx: DatabaseTransaction, resolvedSpaceId: string, actor: Actor,
      initialWindow?: { contentAuthority: { protocolVersion: 1; contentRevision: number }; editedIds: string[] },
      initialTree?: { treeById: Map<string, TreeRow>; checkedIds: ReadonlySet<string> }) =>
      executeOpenBundleEditsAndPagesInTx({
        ...input, tx, spaceId: resolvedSpaceId, conversationId, agentMessageIds, staticCandidateIds,
        initialTree,
        readEdits: async (extraTreeIds) => {
          try {
            return await this.readBracketedPageEditsInTx(tx, resolvedSpaceId, actor, conversationId, agentMessageIds, extraTreeIds, initialWindow, initialTree);
          } catch (error) {
            if (error instanceof PageControlError && error.code === "page_edit_window_changed") return undefined;
            throw error;
          }
        },
        loadTree: async (pageIds) =>
          new Map((await this.accessibleTree(tx, resolvedSpaceId, actor, pageIds, pageIds)).map((row) => [row.page_id, row])),
        summaryOf: (row) => this.summary(row),
        revisionInfoOf: revisionOf,
      });
    if (input.principal.kind === "user") {
      return this.readInSpace(bounded(input.requestId, "requestId"), "page.open_bundle_edits_and_pages", spaceId, async (tx) => {
        const { actor, initialWindow, initialTree } = await this.resolveHumanGate(
          tx, spaceId, conversationId, input.principal, staticCandidateIds,
        );
        return runCombined(tx, spaceId, actor, initialWindow, initialTree);
      }, input.resolvedPlacement);
    }
    return this.readInConversation(input, "page.open_bundle_edits_and_pages", (tx, resolvedSpaceId, actor) =>
      runCombined(tx, resolvedSpaceId, actor));
  }

  /**
   * Batch-reads lightweight `{ pageId, title, headRevision }` summaries for a
   * bounded set of pages in one `readInSpace` session without loading full page
   * bodies. Unreadable or missing pages are silently omitted (fail-closed).
   */
  async readSummaries(input: {
    requestId: string;
    spaceId: string;
    pageIds: readonly string[];
    principal: PagePrincipal;
  }): Promise<{ summaries: Array<{ pageId: string; title: string; headRevision: number }> }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const requestId = bounded(input.requestId, "requestId");
    const uniqueIds = [...new Set(input.pageIds.map((id) => bounded(id, "pageId")))];
    if (uniqueIds.length === 0) return { summaries: [] };
    const requested = new Set(uniqueIds);
    return this.readInSpace(requestId, "page.read_summaries", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const tree = await this.accessibleTree(tx, spaceId, actor, uniqueIds, uniqueIds);
      const summaries: Array<{ pageId: string; title: string; headRevision: number }> = [];
      for (const row of tree) {
        if (!requested.has(row.page_id)) continue;
        summaries.push({
          pageId: row.page_id,
          title: row.title ?? "Untitled",
          headRevision: Number(row.head_revision),
        });
      }
      return { summaries };
    });
  }

  async read(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    revision?: number; conversationId?: string; blockId?: string;
    skipImplicitLink?: boolean; cursorScope?: PageCursorTrailScope }): Promise<{
    page: PageDocument;
    storageMode: "legacy" | "blocks";
    blocks?: readonly StoredPageBlock[];
  }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const requestId = bounded(input.requestId, "requestId");
    const load = async (tx: DatabaseTransaction): Promise<{
      page: PageDocument;
      storageMode: "legacy" | "blocks";
      blocks?: readonly StoredPageBlock[];
    }> => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const row = await this.page(tx, spaceId, actor, pageId, "read");
      const revision = input.revision === undefined ? Number(row.head_revision) : input.revision;
      if (!Number.isSafeInteger(revision) || revision < 1) {
        throw new PageControlError("invalid_request", 400, "revision is invalid");
      }
      const rev = (await tx.query<RevisionRow>({
        name: "page_revision_read_v2",
        text: `SELECT r.revision,r.kind,r.body,r.authors_json,r.conversation_ids,r.based_on_revision,r.created_at,
            pr.kind AS result_kind,pr.text AS result_text
          FROM data.page_revisions r
            LEFT JOIN data.page_results pr
              ON pr.space_id=r.space_id AND pr.page_id=r.page_id AND pr.revision=r.revision
          WHERE r.space_id=$1 AND r.page_id=$2 AND r.revision=$3`,
        values: [spaceId, pageId, revision], maxRows: 1,
      }))[0];
      if (!rev) throw new PageControlError("page_revision_not_found", 404);
      const storageMode: "legacy" | "blocks" = row.storage_mode === "blocks" ? "blocks" : "legacy";
      let body = rev.body ?? "";
      let blocks: StoredPageBlock[] | undefined;
      if (storageMode === "blocks" && rev.kind !== "suggestion") {
        if (revision === Number(row.head_revision)) {
          blocks = await readActivePageBlocks(tx, spaceId, pageId);
          body = reassemblePageMarkdownFromBlocks(blocks);
        } else {
          const assembled = await assemblePageRevisionBody(tx, spaceId, pageId, revision);
          if (assembled !== null) body = assembled;
        }
      }
      if (input.conversationId) {
        const normalizedBlockId = blockId(input.blockId);
        const normalizedConversationId = bounded(input.conversationId, "conversationId");
        // Reading a page is exploratory until the page is edited, cited in the conversation,
        // or explicitly linked — never implicitly attach unconfirmed reads into `data.page_links`.
        await this.requireConversationReaders(tx, spaceId, normalizedConversationId, actor, input.principal);
        const scope: PageCursorTrailScope = input.cursorScope ?? (normalizedBlockId ? "section" : "full");
        await insertPageCursorTrailInTx(tx, [{
          spaceId,
          conversationId: normalizedConversationId,
          pageId,
          blockId: normalizedBlockId,
          actorKind: input.principal.kind,
          actorId: input.principal.id,
          actorName: actor.author.label,
          verb: "reading",
          scope,
          revision,
        }]);
      }
      return {
        page: { ...this.summary(row), body, revisionInfo: revisionOf(rev) },
        storageMode,
        ...(blocks ? { blocks } : {}),
      };
    };
    // The conversation link is one idempotent row. A lost response before
    // COMMIT cannot have committed it, so that attempt runs once more. A read
    // with no link takes no lock and must not open a transaction.
    const result = input.conversationId
      ? await retryTransactionBeforeCommit(this.database, await activeSpaceContext(this.database,
          { requestId, operation: "page.read", spaceId }, PageControlError), load)
      : await this.readInSpace(requestId, "page.read", spaceId, load);
    if (!result.page.publicId && typeof this.database?.transaction === "function") {
      try {
        result.page.publicId = await this.ensurePagePublicId(requestId, spaceId, pageId);
      } catch {
        // Non-fatal: fallback app URL stays valid if read-only replica or mock DB forbids writes.
      }
    }
    return result;
  }

  async create(input: { requestId: string; spaceId: string; principal: PagePrincipal;
    parentPageId?: string | null; title?: string; body?: string; afterPageId?: string | null;
    accessMode?: "open" | "restricted" }): Promise<{ page: PageSummary }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    // The name is written into the document, unless the document already has a name of its own.
    // Without a name the document is as written: a page someone started writing names itself in its text.
    const newBody = pageBody(input.title === undefined ? input.body ?? "" : namedPageBody(input.body ?? "", input.title));
    const accessMode = input.accessMode ?? "open";
    if (accessMode !== "open" && accessMode !== "restricted") {
      throw new PageControlError("invalid_request", 400, "accessMode is open or restricted");
    }
    const requestId = bounded(input.requestId, "requestId");
    const created = await this.inSpace(requestId, "page.create", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      this.requireStructure(actor);
      const parentPageId = input.parentPageId ? bounded(input.parentPageId, "parentPageId") : null;
      if (parentPageId) await this.page(tx, spaceId, actor, parentPageId, "edit");
      else if (actor.role !== "owner" && actor.role !== "admin" && (await this.rootCount(tx, spaceId)) > 0) {
        throw new PageControlError("page_root_admin_only", 403, "Only Space owners and admins add top-level pages");
      }
      const position = await this.positionAfter(tx, spaceId, parentPageId, input.afterPageId ?? null);
      const pageId = crypto.randomUUID();
      const initialPublicId = generatePublicShareId();
      const now = new Date().toISOString();
      let storageMode: "legacy" | "blocks" = "legacy";
      let verifiedBlocks: Awaited<ReturnType<typeof splitAndVerifyPageBlocks>> | null = null;
      if (this.isBlocksEnabled(spaceId)) {
        verifiedBlocks = await splitAndVerifyPageBlocks(newBody);
        if (verifiedBlocks.ok) {
          storageMode = "blocks";
        } else {
          console.warn("page block creation verification failed; falling back to legacy", {
            spaceId, pageId, reason: verifiedBlocks.reason,
          });
          this.options.onBlockUpgradeFallback?.({ spaceId, pageId, headRevision: 1, reason: verifiedBlocks.reason });
        }
      }
      await tx.query({
        name: "page_create_v4",
        text: `INSERT INTO data.pages (space_id,page_id,parent_page_id,position,access_mode,
            public_id,head_revision,agent_suggest_only,storage_mode,version,created_by_user_id,created_at,updated_at)
          VALUES ($1,$2,$3,$4,$5,$6,1,FALSE,$7,1,$8,$9,$9)`,
        values: [spaceId, pageId, parentPageId, position, accessMode, initialPublicId, storageMode, actor.userId, now],
        maxRows: 0,
      });
      if (accessMode === "restricted") {
        await tx.query({
          name: "page_access_creator_v1",
          text: `INSERT INTO data.page_access (space_id,page_id,subject_kind,subject_id,access,created_at)
            VALUES ($1,$2,'user',$3,'edit',$4)`,
          values: [spaceId, pageId, actor.userId, now], maxRows: 0,
        });
      }
      await this.chargeRevision(tx, spaceId, actor, now);
      if (storageMode === "blocks" && verifiedBlocks?.ok) {
        await seedPageBlocks(tx, {
          spaceId, pageId, revision: 1, kind: "edit", basedOnRevision: null,
          blocks: verifiedBlocks.blocks, authors: [actor.author], now,
        });
      }
      const revisionBody = storageMode === "blocks" && !this.mirrorRevisions() ? "" : newBody;
      await this.insertRevision(tx, spaceId, pageId, 1, revisionBody, [actor.author], [], "edit", null, now);
      const row = await this.page(tx, spaceId, actor, pageId, "read");
      return { page: this.summary(row), initialPublicId };
    });
    created.page.publicId = await this.ensurePagePublicId(requestId, spaceId, created.page.pageId, created.initialPublicId);
    return { page: created.page };
  }

  /** Inspects a target Space for Notion migration (permissions, page budget, depth, and already-imported count). */
  async inspectNotionImportTarget(input: {
    requestId: string;
    spaceId: string;
    principal: PagePrincipal;
    parentPageId?: string | null;
    candidateSourceKeys?: readonly string[];
  }): Promise<NotionImportTargetInspection> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const requestId = bounded(input.requestId, "requestId");
    const candidatePageIds = input.candidateSourceKeys?.length
      ? await Promise.all(
          input.candidateSourceKeys.slice(0, MAX_PAGES).map((key) => notionMigratedPageId(spaceId, key.trim())),
        )
      : undefined;
    return this.readInSpace(requestId, "page.notion.inspect", spaceId, (tx) =>
      inspectNotionImportTargetInTx(tx, {
        spaceId,
        principal: input.principal,
        parentPageId: input.parentPageId ?? null,
        candidatePageIds,
      }),
    );
  }

  /** Atomically imports a topological batch of Notion pages through the page authority boundary. */
  async importNotionPages(input: NotionImportPagesInput): Promise<NotionMigrationBatchResponse> {
    const requestId = bounded(input.requestId, "requestId");
    const prepared = await prepareNotionImportBatch(input);
    const { response, createdPageIds } = await this.inSpace(
      requestId,
      "page.notion.import",
      prepared.spaceId,
      (tx) =>
        importNotionPagesInTx(
          tx,
          prepared,
          { principal: input.principal, plannedNewPages: input.plannedNewPages },
          {
            isBlocksEnabled: (spaceId) => this.isBlocksEnabled(spaceId),
            mirrorRevisions: () => this.mirrorRevisions(),
            onBlockUpgradeFallback: this.options.onBlockUpgradeFallback,
          },
        ),
    );
    if (createdPageIds.length > 0) {
      await this.ensurePagePublicIds(requestId, prepared.spaceId, createdPageIds);
    }
    return response;
  }

  private async rootCount(tx: DatabaseTransaction, spaceId: string): Promise<number> {
    const rows = await tx.query<QueryResultRow & { count: string }>({
      name: "page_root_count_v1",
      text: "SELECT count(*)::text AS count FROM data.pages WHERE space_id=$1 AND parent_page_id IS NULL",
      values: [spaceId], maxRows: 1,
    });
    return Number(rows[0]?.count ?? 0);
  }

  private async siblingPositions(tx: DatabaseTransaction, spaceId: string, parentPageId: string | null) {
    return tx.query<QueryResultRow & { page_id: string; position: string }>({
      name: "page_siblings_v1",
      text: `SELECT page_id, position FROM data.pages WHERE space_id=$1
        AND parent_page_id IS NOT DISTINCT FROM $2 ORDER BY position, page_id LIMIT ${MAX_PAGES}`,
      values: [spaceId, parentPageId], maxRows: MAX_PAGES,
    });
  }

  private async positionAfter(tx: DatabaseTransaction, spaceId: string, parentPageId: string | null,
    afterPageId: string | null): Promise<string> {
    const siblings = await this.siblingPositions(tx, spaceId, parentPageId);
    if (afterPageId === null) {
      const last = siblings.at(-1);
      return pagePositionBetween(last?.position ?? null, null);
    }
    const index = siblings.findIndex((row) => row.page_id === afterPageId);
    if (index < 0) throw new PageControlError("page_not_found", 404, "afterPageId is not a sibling");
    return pagePositionBetween(siblings[index]!.position, siblings[index + 1]?.position ?? null);
  }

  /** Immediately before `beforePageId`, which must already be a sibling of the page's new parent. */
  private async positionBefore(tx: DatabaseTransaction, spaceId: string, parentPageId: string | null,
    beforePageId: string): Promise<string> {
    const siblings = await this.siblingPositions(tx, spaceId, parentPageId);
    const index = siblings.findIndex((row) => row.page_id === beforePageId);
    if (index < 0) throw new PageControlError("page_not_found", 404, "beforePageId is not a sibling");
    const previous = index > 0 ? siblings[index - 1]!.position : null;
    return pagePositionBetween(previous, siblings[index]!.position);
  }

  private async insertRevision(tx: DatabaseTransaction, spaceId: string, pageId: string, revision: number,
    text: string, authors: PageAuthor[], conversationIds: string[], kind: PageRevision["kind"],
    basedOn: number | null, now: string, changedBlocks: string[] | null = null,
    cursorAnchor: PageEditCursorAnchor | null = null): Promise<void> {
    await tx.query({
      name: "page_revision_insert_v3",
      text: `INSERT INTO data.page_revisions (space_id,page_id,revision,body,authors_json,
          conversation_ids,kind,based_on_revision,created_at,changed_blocks,cursor_anchor_json)
        VALUES ($1,$2,$3,$4,$5::jsonb,$6::text[],$7,$8,$9,$10::text[],$11::jsonb)`,
      values: [
        spaceId, pageId, revision, text, JSON.stringify(authors), conversationIds, kind, basedOn,
        now, changedBlocks, cursorAnchor ? JSON.stringify(cursorAnchor) : null,
      ],
      maxRows: 0,
    });
  }

  private async resolveCommitCursorAnchor(
    tx: DatabaseTransaction,
    spaceId: string,
    conversationIds: readonly string[],
    actor: Actor,
    rawAnchor: PageEditCursorAnchor | null | undefined,
  ): Promise<PageEditCursorAnchor | null> {
    if (!actor.isAgent || conversationIds.length === 0) return null;
    const candidate = sanitizePageEditCursorAnchor(rawAnchor);
    if (!candidate) return null;
    const rows = await tx.query<QueryResultRow & { payload_bundle_base64: string | null; legacy_body: string | null }>({
      name: "page_revision_cursor_anchor_message_v1",
      text: `SELECT payload_bundle_base64, legacy_body FROM data.messages
        WHERE space_id=$1 AND channel_id = ANY($2::text[]) AND message_id=$3
          AND author_kind='agent' AND author_id=$4
          AND message_kind='xmatrix.message.text'
          AND deleted_at IS NULL AND recalled_at IS NULL
        LIMIT 1`,
      values: [spaceId, [...conversationIds], candidate.blockId, actor.author.id],
      maxRows: 1,
    });
    const row = rows[0];
    if (!row) return null;
    const messageBody = this.options.decodeMessageBody?.({
      payloadBundleBase64: row.payload_bundle_base64,
      legacyBody: row.legacy_body,
    }) ?? row.legacy_body ?? "";
    const paragraphExcerpt = candidate.paragraphExcerpt
      ?? extractParagraphExcerptAtOffset(messageBody, candidate.charOffset);
    return {
      blockId: candidate.blockId,
      ...(candidate.charOffset !== undefined ? { charOffset: candidate.charOffset } : {}),
      ...(paragraphExcerpt ? { paragraphExcerpt } : {}),
    };
  }

  /**
   * Commits a new head. `baseRevision` is the head the editor loaded; if the
   * head has moved the edit is refused with the current head so the caller can
   * rebase. Agents on a suggest-only page produce a suggestion instead.
   */
  async edit(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    baseRevision: number; body: string; conversationIds?: string[]; coAuthors?: PageAuthor[];
    blockIds?: string[]; cursorAnchor?: PageEditCursorAnchor | null }): Promise<PageCommit> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.edit", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      return this.commitEdit(tx, spaceId, actor, input.principal, pageId, {
        baseRevision: input.baseRevision, body: input.body, conversationIds: input.conversationIds ?? [],
        coAuthors: input.coAuthors ?? [], blockIds: input.blockIds ?? [], kind: "edit",
        ...(input.cursorAnchor !== undefined ? { cursorAnchor: input.cursorAnchor } : {}),
      });
    });
  }

  /**
   * Commits a new head. `baseRevision` is the head the editor loaded; if the
   * head has moved the edit is refused with the current head so the caller can
   * rebase. Agents on a suggest-only page produce a suggestion instead.
   */
  private async commitEdit(tx: DatabaseTransaction, spaceId: string, actor: Actor, principal: PagePrincipal,
    pageId: string, input: { baseRevision: number; body: string; conversationIds: string[];
      coAuthors: PageAuthor[]; blockIds: string[]; kind: "edit" | "accepted" | "restore";
      cursorAnchor?: PageEditCursorAnchor | null }):
    Promise<PageCommit> {
    const text = pageBody(input.body);
    const conversationIds = [...new Set(input.conversationIds.map((id) => bounded(id, "conversationId")))];
    if (conversationIds.length > 64) throw new PageControlError("invalid_request", 400, "too many conversations");
    const blocks = [...new Set(input.blockIds.map(blockId))].slice(0, 50);
    if (!Number.isSafeInteger(input.baseRevision) || input.baseRevision < 1) {
      throw new PageControlError("invalid_request", 400, "baseRevision is invalid");
    }
    const row = await this.page(tx, spaceId, actor, pageId, "edit");
    const locked = (await tx.query<QueryResultRow & {
      head_revision: string | number;
      storage_mode: "legacy" | "blocks" | null;
      head_body: string | null;
      head_authors_json: PageAuthor[] | null;
    }>({
      name: "page_head_lock_v3",
      text: `SELECT p.head_revision, p.storage_mode, r.body AS head_body, r.authors_json AS head_authors_json
        FROM data.pages p
        LEFT JOIN data.page_revisions r
          ON r.space_id = p.space_id AND r.page_id = p.page_id AND r.revision = p.head_revision
        WHERE p.space_id=$1 AND p.page_id=$2 FOR UPDATE OF p`,
      values: [spaceId, pageId], maxRows: 1,
    }))[0];
    const head = Number(locked?.head_revision ?? row.head_revision);
    const currentStorageMode: "legacy" | "blocks" = locked?.storage_mode === "blocks" ? "blocks" : "legacy";
    const existingBlocks = currentStorageMode === "blocks"
      ? await readActivePageBlocks(tx, spaceId, pageId)
      : null;
    const headBody = existingBlocks !== null
      ? reassemblePageMarkdownFromBlocks(existingBlocks)
      : (locked?.head_body ?? null);
    const next = (await tx.query<QueryResultRow & { next: string }>({
      name: "page_revision_next_v1",
      text: "SELECT (COALESCE(MAX(revision),0)+1)::text AS next FROM data.page_revisions WHERE space_id=$1 AND page_id=$2",
      values: [spaceId, pageId], maxRows: 1,
    }))[0]!;
    const revision = Number(next.next);
    const now = new Date().toISOString();
    const authors = dedupeAuthors([actor.author, ...input.coAuthors.map(validAuthor)]);
    const suggestion = input.kind === "edit" && actor.isAgent && row.agent_suggest_only;
    if (!suggestion && input.baseRevision !== head) {
      throw new PageControlError("page_revision_conflict", 409,
        "The page changed since you read it; merge your edit into the current revision and retry",
        { headRevision: head, body: headBody ?? "" });
    }
    const changedBlocks = !suggestion && headBody !== null
      ? await deriveChangedBlocksForWrite(headBody, text)
      : null;
    await this.chargeRevision(tx, spaceId, actor, now);
    let targetStorageMode: "legacy" | "blocks" = currentStorageMode;
    let editedBlocks: NonNullable<PageCommit["editedBlocks"]> = [];
    let activeBlocks: readonly StoredPageBlock[] | undefined;
    if (!suggestion) {
      if (this.isBlocksEnabled(spaceId)) {
        const nextCheck = await splitAndVerifyPageBlocks(text);
        if (currentStorageMode === "legacy") {
          const headCheck = await splitAndVerifyPageBlocks(headBody ?? "");
          if (headCheck.ok && nextCheck.ok) {
            const headAuthors = Array.isArray(locked?.head_authors_json) && locked.head_authors_json.length > 0
              ? locked.head_authors_json : authors;
            const seeded = await seedPageBlocks(tx, {
              spaceId, pageId, revision: head, kind: "upgrade",
              basedOnRevision: head > 1 ? head - 1 : null,
              blocks: headCheck.blocks, authors: headAuthors, now,
            });
            const diffPlan = await commitPageBlockDiff(tx, {
              spaceId, pageId, revision, basedOnRevision: input.baseRevision,
              kind: input.kind, existingBlocks: seeded, incomingBlocks: nextCheck.blocks, authors, now,
            });
            editedBlocks = diffPlan.edited.map((b) => ({
              blockId: b.blockId, entityVersion: b.nextVersion, contentHash: b.contentHash, body: b.body,
            }));
            activeBlocks = diffPlan.activeBlocks;
            targetStorageMode = "blocks";
          } else {
            const reason = !headCheck.ok ? `head:${headCheck.reason}` : `next:${nextCheck.ok ? "" : nextCheck.reason}`;
            console.warn("legacy page block upgrade verification failed; falling back to legacy", {
              spaceId, pageId, headRevision: head, reason,
            });
            this.options.onBlockUpgradeFallback?.({ spaceId, pageId, headRevision: head, reason });
            targetStorageMode = "legacy";
          }
        } else if (nextCheck.ok) {
          const diffPlan = await commitPageBlockDiff(tx, {
            spaceId, pageId, revision, basedOnRevision: input.baseRevision,
            kind: input.kind, existingBlocks: existingBlocks ?? [], incomingBlocks: nextCheck.blocks, authors, now,
          });
          editedBlocks = diffPlan.edited.map((b) => ({
            blockId: b.blockId, entityVersion: b.nextVersion, contentHash: b.contentHash, body: b.body,
          }));
          activeBlocks = diffPlan.activeBlocks;
          targetStorageMode = "blocks";
        } else {
          console.warn("block page edit verification failed; falling back to legacy", {
            spaceId, pageId, headRevision: head, reason: nextCheck.reason,
          });
          this.options.onBlockUpgradeFallback?.({ spaceId, pageId, headRevision: head, reason: nextCheck.reason });
          targetStorageMode = "legacy";
        }
      } else {
        targetStorageMode = "legacy";
      }
    }
    const revisionBody = !suggestion && targetStorageMode === "blocks" && !this.mirrorRevisions() ? "" : text;
    const resolvedCursorAnchor = suggestion
      ? null
      : await this.resolveCommitCursorAnchor(tx, spaceId, conversationIds, actor, input.cursorAnchor);
    await this.insertRevision(tx, spaceId, pageId, revision, revisionBody, authors, conversationIds,
      suggestion ? "suggestion" : input.kind, input.baseRevision, now, changedBlocks, resolvedCursorAnchor);
    let reanchoredCommentCount = 0;
    if (!suggestion) {
      // Preserve canonical URLs for legacy published pages (`public_slug IS NULL`) before a body
      // edit changes their `# H1` title: Latin titles lock their derived slug, while non-Latin
      // titles lock bare-ID (`""`) so renaming later never changes their public URL.
      const previousTitle = (headBody ? pageTitleLine(headBody)?.title : null) ?? resolvedPageTitle(row.title);
      const legacyLockedSlug = derivePublicSlugFromTitle(previousTitle) ?? "";
      await tx.query({
        name: "page_head_advance_v3",
        text: `UPDATE data.pages SET head_revision=$3, storage_mode=$5,
            public_slug = CASE WHEN $6::text IS NOT NULL AND published_at IS NOT NULL AND public_slug IS NULL THEN $6 ELSE public_slug END,
            version=version+1, updated_at=$4
          WHERE space_id=$1 AND page_id=$2`,
        values: [spaceId, pageId, revision, now, targetStorageMode, legacyLockedSlug], maxRows: 0,
      });
      if (headBody !== null && headBody !== text) {
        reanchoredCommentCount = await reanchorPageCommentsInTx(tx, { spaceId, pageId, previousBody: headBody, nextBody: text, now });
      }
    }
    const trailEntries: InsertPageCursorTrailInput[] = [];
    for (const conversationId of conversationIds) {
      const targetBlocks = blocks.length ? blocks : [""];
      for (const block of targetBlocks) {
        await this.implicitLink(tx, spaceId, actor, principal,
          { conversationId, pageId, blockId: block, source: "edit" });
        trailEntries.push({
          spaceId,
          conversationId,
          pageId,
          blockId: block,
          actorKind: actor.author.kind,
          actorId: actor.author.id,
          actorName: actor.author.label,
          verb: "editing",
          scope: block ? "section" : "full",
          revision,
          baseRevision: input.baseRevision,
          createdAt: now,
        });
      }
    }
    if (trailEntries.length > 0) {
      await insertPageCursorTrailInTx(tx, trailEntries);
    }
    const updated = await this.page(tx, spaceId, actor, pageId, "read");
    return {
      page: this.summary(updated),
      revision: {
        revision, kind: suggestion ? "suggestion" : input.kind, authors, conversationIds,
        basedOnRevision: input.baseRevision, createdAt: now,
      },
      ...(editedBlocks.length > 0 ? { editedBlocks } : {}),
      storageMode: targetStorageMode,
      ...(activeBlocks ? { activeBlocks } : {}),
      ...(reanchoredCommentCount > 0 ? { reanchoredCommentCount } : {}),
    };
  }

  /** Accepts a suggestion, or restores an earlier revision, as a new head. */
  async promote(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    revision: number; baseRevision: number }): Promise<PageCommit> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.promote", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      const row = await this.page(tx, spaceId, actor, pageId, "edit");
      // On a page set to take Agent edits as suggestions, accepting one stays with a person.
      if (actor.isAgent && row.agent_suggest_only) throw new PageControlError("page_suggest_only", 403);
      const source = (await tx.query<RevisionRow>({
        name: "page_revision_source_v1",
        text: `SELECT revision,kind,body,authors_json,conversation_ids,based_on_revision,created_at
          FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 AND revision=$3`,
        values: [spaceId, pageId, input.revision], maxRows: 1,
      }))[0];
      if (!source || source.kind === "purge") throw new PageControlError("page_revision_not_found", 404);
      const kind = source.kind === "suggestion" ? "accepted" as const : "restore" as const;
      let sourceBody = source.body ?? "";
      if (row.storage_mode === "blocks" && source.kind !== "suggestion") {
        const assembled = await assemblePageRevisionBody(tx, spaceId, pageId, input.revision);
        if (assembled !== null) sourceBody = assembled;
      }
      return this.commitEdit(tx, spaceId, actor, input.principal, pageId, {
        baseRevision: input.baseRevision, body: sourceBody,
        conversationIds: source.conversation_ids ?? [],
        coAuthors: kind === "accepted" && Array.isArray(source.authors_json) ? source.authors_json : [],
        blockIds: [], kind,
      });
    });
  }

  /**
   * Starts co-writing a page from a conversation linked to it (pages-live-document.md §4.2). It stays
   * until the person stops it. A person who may edit the page starts it.
   */
  async startCoWriting(input: CoWritingInput): Promise<{ startedAt: string }> {
    return this.coWriting(input, "page.co_writing_start", async (tx, { spaceId, pageId, conversationId, actor }) => {
      const linked = await tx.query({ name: "page_co_writing_linked_v1",
        text: "SELECT 1 FROM data.page_links WHERE space_id=$1 AND page_id=$2 AND conversation_id=$3 LIMIT 1",
        values: [spaceId, pageId, conversationId], maxRows: 1 });
      if (!linked.length) throw new PageControlError("page_link_not_found", 404, "Link the conversation to the page first");
      const started = (await tx.query<QueryResultRow & { started_at: Date | string }>({ name: "page_co_writing_start_v1",
        text: `INSERT INTO data.page_co_writing (space_id,page_id,conversation_id,started_by_user_id,started_at,stopped)
          VALUES ($1,$2,$3,$4,now(),false)
          ON CONFLICT (space_id,page_id,conversation_id) DO UPDATE
            SET started_by_user_id=EXCLUDED.started_by_user_id, started_at=EXCLUDED.started_at,
              ended_at=NULL, stopped=false
          RETURNING started_at`,
        values: [spaceId, pageId, conversationId, actor.userId], maxRows: 1 }))[0]!;
      return { startedAt: new Date(started.started_at).toISOString() };
    });
  }

  /** The person stopped co-writing. Typing on the page does not start it again. */
  async endCoWriting(input: CoWritingInput): Promise<{ ended: boolean }> {
    return this.coWriting(input, "page.co_writing_end", async (tx, { spaceId, pageId, conversationId }) => {
      const ended = await tx.query({ name: "page_co_writing_end_v1",
        text: `UPDATE data.page_co_writing SET ended_at=COALESCE(ended_at, now()), stopped=true
          WHERE space_id=$1 AND page_id=$2 AND conversation_id=$3 AND stopped IS NOT TRUE RETURNING 1`,
        values: [spaceId, pageId, conversationId], maxRows: 1 });
      return { ended: ended.length === 1 };
    });
  }

  /**
   * Co-writers a person's typing should wake (pages-live-document.md §4.2). Open ones, and ones ended
   * before a stop was recorded, if that end is recent: those ends were the old "people left" timer,
   * which cannot be told from a stop that predates `stopped`. A recorded stop is never woken.
   */
  async coWritersToWake(input: { requestId: string; spaceId: string; pageId: string }):
    Promise<Array<{ conversationId: string; startedByUserId: string; ended: boolean }>> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.co_writing_wake", spaceId, async (tx) => {
      const rows = await tx.query<QueryResultRow & { conversation_id: string; started_by_user_id: string; ended: boolean }>({
        name: "page_co_writing_wake_v1",
        text: `SELECT conversation_id, started_by_user_id, (ended_at IS NOT NULL) AS ended
          FROM data.page_co_writing
          WHERE space_id=$1 AND page_id=$2 AND stopped IS NOT TRUE
            AND (ended_at IS NULL OR ended_at > clock_timestamp() - make_interval(days => $3))
          ORDER BY started_at LIMIT ${MAX_LINKS}`,
        values: [spaceId, pageId, CO_WRITING_WAKE_ENDED_DAYS], maxRows: MAX_LINKS,
      });
      return rows.map((row) => ({ conversationId: row.conversation_id, startedByUserId: row.started_by_user_id,
        ended: row.ended === true }));
    });
  }

  /** Opens a co-writing the old leave timer had ended, so a person's typing can wake its Agent. */
  async reopenCoWriting(input: { requestId: string; spaceId: string; pageId: string; conversationId: string }):
    Promise<{ reopened: boolean }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const conversationId = bounded(input.conversationId, "conversationId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.co_writing_reopen", spaceId, async (tx) => {
      const reopened = await tx.query({ name: "page_co_writing_reopen_v1",
        text: `UPDATE data.page_co_writing SET ended_at=NULL
          WHERE space_id=$1 AND page_id=$2 AND conversation_id=$3
            AND stopped IS NOT TRUE AND ended_at IS NOT NULL RETURNING 1`,
        values: [spaceId, pageId, conversationId], maxRows: 1 });
      return { reopened: reopened.length === 1 };
    });
  }

  /** Co-writing is a person's to start and end, on a page they may edit. */
  private coWriting<T>(input: CoWritingInput, operation: string, run: (tx: DatabaseTransaction,
    at: { spaceId: string; pageId: string; conversationId: string; actor: Actor }) => Promise<T>): Promise<T> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const conversationId = bounded(input.conversationId, "conversationId");
    if (input.principal.kind !== "user") throw new PageControlError("page_co_writing_human_only", 403);
    return this.inSpace(bounded(input.requestId, "requestId"), operation, spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      await this.page(tx, spaceId, actor, pageId, "edit");
      return run(tx, { spaceId, pageId, conversationId, actor });
    });
  }

  /**
   * The suggestions waiting on a page, oldest first: those after the last one a person reviewed, from
   * the last two weeks. Each is a whole document, based on the revision it names.
   */
  async suggestions(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal }):
    Promise<{ suggestions: PageRevision[] }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.suggestions", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.page(tx, spaceId, actor, pageId, "read");
      const rows = await tx.query<RevisionRow>({
        name: "page_suggestions_waiting_v1",
        text: `SELECT r.revision,r.kind,r.authors_json,r.conversation_ids,r.based_on_revision,r.created_at
          FROM data.page_revisions r JOIN data.pages p ON p.space_id=r.space_id AND p.page_id=r.page_id
          WHERE r.space_id=$1 AND r.page_id=$2 AND r.kind='suggestion'
            AND r.revision > COALESCE(p.suggestions_reviewed_through, 0)
            AND r.created_at > now() - interval '${SUGGESTION_WAIT_DAYS} days'
          ORDER BY r.revision LIMIT ${MAX_WAITING_SUGGESTIONS}`,
        values: [spaceId, pageId], maxRows: MAX_WAITING_SUGGESTIONS,
      });
      return { suggestions: rows.map(revisionOf) };
    });
  }

  /** A person has taken or left every suggestion up to `through`: they stop waiting on the page. */
  async reviewSuggestions(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    through: number }): Promise<{ reviewedThrough: number }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    if (input.principal.kind !== "user") throw new PageControlError("page_suggestion_review_human_only", 403);
    if (!Number.isSafeInteger(input.through) || input.through < 1) {
      throw new PageControlError("invalid_request", 400, "through is invalid");
    }
    return this.inSpace(bounded(input.requestId, "requestId"), "page.suggestions_review", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      await this.page(tx, spaceId, actor, pageId, "edit");
      const stored = (await tx.query<QueryResultRow & { through: string }>({ name: "page_suggestions_review_v1",
        text: `UPDATE data.pages SET suggestions_reviewed_through=GREATEST(COALESCE(suggestions_reviewed_through, 0),
            LEAST($3::bigint, (SELECT MAX(revision) FROM data.page_revisions WHERE space_id=$1 AND page_id=$2)))
          WHERE space_id=$1 AND page_id=$2 RETURNING suggestions_reviewed_through::text AS through`,
        values: [spaceId, pageId, input.through], maxRows: 1 }))[0]!;
      return { reviewedThrough: Number(stored.through) };
    });
  }

  async history(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    before?: number; limit?: number }): Promise<{ revisions: PageRevision[] }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const limit = Math.min(Math.max(Math.trunc(input.limit ?? 50), 1), MAX_HISTORY);
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.history", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.page(tx, spaceId, actor, pageId, "read");
      const rows = await tx.query<RevisionRow>({
        name: "page_history_v1",
        text: `SELECT revision,kind,authors_json,conversation_ids,based_on_revision,created_at
          FROM data.page_revisions WHERE space_id=$1 AND page_id=$2
            AND ($3::bigint IS NULL OR revision < $3)
          ORDER BY revision DESC LIMIT ${limit}`,
        values: [spaceId, pageId, input.before ?? null], maxRows: limit,
      });
      return { revisions: rows.map(revisionOf) };
    });
  }

  /**
   * Paginated vertical recent-changes feed for a page (newest revision first), with
   * line-level diff glimpses computed outside the DB checkout (XMATRIX-HUB-82).
   */
  async pageRecentChanges(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    before?: number; limit?: number }): Promise<PageRecentChangesFeed> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const limit = clampRecentChangesLimit(input.limit);
    const before = typeof input.before === "number" && Number.isSafeInteger(input.before) && input.before > 0
      ? input.before : null;
    const { headRevision, revisions, bodyByRevision, hasMore } = await this.readInSpace(
      bounded(input.requestId, "requestId"),
      "page.recent-changes",
      spaceId,
      async (tx) => {
        const actor = await pageActor(tx, spaceId, input.principal, false);
        const pageRow = await this.page(tx, spaceId, actor, pageId, "read");
        const head = Number(pageRow.head_revision);
        const rows = await tx.query<RevisionRow & { body: string | null }>({
          name: "page_recent_changes_v1",
          text: `SELECT r.revision, r.kind, r.authors_json, r.conversation_ids, r.based_on_revision, r.created_at, r.body,
              res.kind AS result_kind, res.text AS result_text
            FROM data.page_revisions r
            LEFT JOIN LATERAL (
              SELECT kind, text
                FROM data.page_results
               WHERE space_id = r.space_id AND page_id = r.page_id AND revision = r.revision
               ORDER BY created_at DESC
               LIMIT 1
            ) res ON true
            WHERE r.space_id = $1 AND r.page_id = $2
              AND r.revision <= $3
              AND r.kind NOT IN ('suggestion', 'purge')
              AND ($4::bigint IS NULL OR r.revision < $4)
            ORDER BY r.revision DESC
            LIMIT $5`,
          values: [spaceId, pageId, head, before, limit + 1],
          maxRows: limit + 1,
        });
        const more = rows.length > limit;
        const pageRows = more ? rows.slice(0, limit) : rows;
        const mapped = pageRows.map(revisionOf);
        const bodies = new Map<number, string>();
        for (const row of pageRows) {
          const rev = Number(row.revision);
          if (typeof row.body === "string" && (row.body.length > 0 || pageRow.storage_mode !== "blocks")) {
            bodies.set(rev, row.body);
          }
        }
        const neededBases = new Set<number>();
        for (const rev of mapped) {
          const base = baseRevisionForChange(rev);
          if (base !== null && !bodies.has(base)) neededBases.add(base);
        }
        if (neededBases.size > 0) {
          const baseRows = await tx.query<QueryResultRow & { revision: string | number; body: string | null }>({
            name: "page_recent_changes_bases_v1",
            text: `SELECT revision, body FROM data.page_revisions
              WHERE space_id = $1 AND page_id = $2 AND revision = ANY($3::bigint[])`,
            values: [spaceId, pageId, [...neededBases]],
            maxRows: neededBases.size,
          });
          for (const row of baseRows) {
            const rev = Number(row.revision);
            if (typeof row.body === "string" && (row.body.length > 0 || pageRow.storage_mode !== "blocks")) {
              bodies.set(rev, row.body);
            }
          }
        }
        if (pageRow.storage_mode === "blocks") {
          const missing = new Set<number>();
          for (const rev of mapped) {
            if (!bodies.has(rev.revision)) missing.add(rev.revision);
            const base = baseRevisionForChange(rev);
            if (base !== null && !bodies.has(base)) missing.add(base);
          }
          for (const rev of missing) {
            const assembled = rev === head
              ? await assemblePageHeadBody(tx, spaceId, pageId)
              : await assemblePageRevisionBody(tx, spaceId, pageId, rev);
            bodies.set(rev, assembled ?? "");
          }
        }
        return { headRevision: head, revisions: mapped, bodyByRevision: bodies, hasMore: more };
      },
    );
    const entries = buildPageRecentChangeEntries(revisions, bodyByRevision);
    const oldest = revisions.at(-1)?.revision ?? null;
    return {
      pageId,
      headRevision,
      entries,
      hasMore,
      nextBeforeRevision: hasMore ? oldest : null,
    };
  }

  /**
   * When each section of the head last changed, and by whom in which
   * conversation: derived from the recent revisions, newest first.
   */
  async blockUpdates(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal }):
    Promise<{ headRevision: number; order: string[]; updates: Map<string, PageBlockAwareness["updated"]> }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const requestId = bounded(input.requestId, "requestId");
    const { rows, headRevision, newestBody } = await this.readInSpace(requestId, "page.block-updates", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const row = await this.page(tx, spaceId, actor, pageId, "read");
      const headRevision = Number(row.head_revision);
      // Newest first, with what each revision changed once that is derived (page-section-changes.ts); the
      // newest revision's body gives the page's sections and their order.
      const rows = await tx.query<RevisionRow & SectionRevisionRow & { newest_body: string | null }>({
        name: "page_block_updates_v2",
        text: `SELECT revision,kind,authors_json,conversation_ids,based_on_revision,created_at,changed_blocks,
            CASE WHEN row_number() OVER (ORDER BY revision DESC) = 1 THEN body END AS newest_body
          FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 AND revision <= $3
            AND kind NOT IN ('suggestion','purge')
          ORDER BY revision DESC LIMIT ${BLOCK_UPDATE_REVISIONS}`,
        values: [spaceId, pageId, headRevision], maxRows: BLOCK_UPDATE_REVISIONS,
      });
      const newestBody = row.storage_mode === "blocks" && !rows[0]?.newest_body
        ? await assemblePageHeadBody(tx, spaceId, pageId)
        : (rows[0]?.newest_body ?? "");
      return { headRevision, rows, newestBody };
    });
    // Document parsing must not hold a checkout (XMATRIX-HUB-82); bodies a
    // derivation still needs use independent reads with lost-response recovery.
    const order = pageBlocks(newestBody).map((block) => block.id);
    const { updates: changedBy, derived, bodies } = await walkSectionChanges(rows, order, (revisions) =>
      this.readInSpace(requestId, "page.block-updates.bodies", spaceId, (tx) =>
        readRevisionBodies(tx, spaceId, pageId, revisions)));
    // What this read derived is kept for the next one; a reader is answered whether or not it could be.
    if (derived.length > 0) {
      await this.inSpace(requestId, "page.block-updates.keep", spaceId, (tx) =>
        keepSectionChanges(tx, spaceId, pageId, derived, bodies)).catch(() => undefined);
    }
    const updates = new Map<string, PageBlockAwareness["updated"]>();
    for (const [blockId, row] of changedBy) {
      const { revision, authors, conversationIds, createdAt } = revisionOf(row);
      updates.set(blockId, { revision, authors, conversationIds, createdAt });
    }
    return { headRevision, order, updates };
  }

  /**
   * Who wrote each piece of the head (page-blame.ts): derived along the page's line from its newest revision
   * already derived, and kept for the next read.
   */
  async blame(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal }):
    Promise<PageBlame> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const requestId = bounded(input.requestId, "requestId");
    const { rows, userId } = await this.readInSpace(requestId, "page.blame", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const row = await this.page(tx, spaceId, actor, pageId, "read");
      // The page's line, from its newest revision whose blame is kept, or from its first.
      const rows = await tx.query<BlameRevisionRow>({
        name: "page_blame_line_v1",
        text: `WITH line AS (SELECT revision, blame FROM data.page_revisions
            WHERE space_id=$1 AND page_id=$2 AND revision <= $3 AND kind NOT IN ('suggestion','purge'))
          SELECT revision, blame FROM line
          WHERE revision >= COALESCE((SELECT max(revision) FROM line WHERE blame IS NOT NULL), 0)
          ORDER BY revision`,
        values: [spaceId, pageId, Number(row.head_revision)], maxRows: MAX_GIT_REVISIONS,
      });
      return { rows, userId: actor.userId };
    });
    const head = await walkBlame(rows, (revisions) =>
      this.readInSpace(requestId, "page.blame.bodies", spaceId, (tx) => readRevisionBodies(tx, spaceId, pageId, revisions)),
      (derived) => this.inSpace(requestId, "page.blame.keep", spaceId, (tx) => keepBlames(tx, spaceId, pageId, derived)));
    if (!head) throw new PageControlError("page_not_found", 404);
    const named = new Set<number>();
    for (let index = 1; index < head.runs.length; index += 2) named.add(head.runs[index]!);
    const { revisions, conversations } = named.size === 0 ? { revisions: [], conversations: [] }
      : await this.readInSpace(requestId, "page.blame.revisions", spaceId, async (tx) => {
        const revisions = (await tx.query<RevisionRow>({
          name: "page_blame_revisions_v1",
          text: `SELECT revision,kind,authors_json,conversation_ids,based_on_revision,created_at
            FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 AND revision = ANY($3::bigint[])`,
          values: [spaceId, pageId, [...named].map(String)], maxRows: named.size,
        })).map(revisionOf);
        // The newest revisions' conversations first, when there are more than are described.
        const ids = [...new Set([...revisions].sort((a, b) => b.revision - a.revision)
          .flatMap((revision) => revision.conversationIds))].slice(0, MAX_BLAME_CONVERSATIONS);
        const conversations = ids.length === 0 ? [] : (await tx.query<QueryResultRow & { channel_id: string; name: string | null }>({
          name: "page_blame_conversations_v1",
          text: `SELECT c.channel_id, c.name FROM data.channels c
            WHERE c.space_id=$1 AND c.channel_id = ANY($2::text[])
              AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c",
                principalKindSql: "'user'", principalIdSql: "$3" })}`,
          values: [spaceId, ids, userId], maxRows: ids.length,
        })).map((row) => ({ conversationId: row.channel_id, name: row.name ?? "" }));
        return { revisions, conversations };
      });
    return { pageId, revision: head.revision, body: head.body, runs: head.runs, revisions, conversations };
  }

  /**
   * The message `conversationId` was at when `revision` of the page was written: its newest message sent by
   * then. Null unless the revision came from that conversation and the reader can read it.
   */
  async revisionMoment(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    revision: number; conversationId: string }): Promise<PageRevisionMoment | null> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const conversationId = bounded(input.conversationId, "conversationId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.revision-moment", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.page(tx, spaceId, actor, pageId, "read");
      const rows = await tx.query<QueryResultRow & { message_id: string; timeline_sequence: string | number }>({
        name: "page_revision_moment_v1",
        text: `SELECT m.message_id, m.timeline_sequence
          FROM data.page_revisions r
          JOIN data.channels c ON c.space_id=r.space_id AND c.channel_id=$4
          CROSS JOIN LATERAL (SELECT message_id, timeline_sequence FROM data.messages m
            WHERE m.space_id=c.space_id AND m.channel_id=c.channel_id AND m.deleted_at IS NULL AND m.sent_at <= r.created_at
            ORDER BY m.timeline_sequence DESC LIMIT 1) m
          WHERE r.space_id=$1 AND r.page_id=$2 AND r.revision=$3 AND $4 = ANY(r.conversation_ids)
            AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c",
              principalKindSql: "'user'", principalIdSql: "$5" })}`,
        values: [spaceId, pageId, input.revision, conversationId, actor.userId], maxRows: 1,
      });
      const row = rows[0];
      return row ? { conversationId, messageId: row.message_id, sequence: Number(row.timeline_sequence) } : null;
    });
  }

  /**
   * The pages the reader can read that changed last, newest first, each with
   * its latest change: the section and the first text it added, read from
   * the page's last two revisions.
   */
  async recentChanges(input: { requestId: string; spaceId: string; principal: PagePrincipal; limit?: number }):
    Promise<{ changes: PageRecentChange[] }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const requested = Number.isFinite(input.limit) ? Math.trunc(input.limit!) : RECENT_CHANGES;
    const limit = Math.min(Math.max(requested, 1), MAX_RECENT_CHANGES);
    const loaded = await this.readInSpace(bounded(input.requestId, "requestId"), "page.recent-changes", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      // A page's updated_at moves with its head, so the newest are the candidates;
      // a rename or move also moves it, which is why a few spare are read.
      const candidates = (await this.accessibleTree(tx, spaceId, actor))
        .sort((a, b) => Date.parse(iso(b.updated_at)) - Date.parse(iso(a.updated_at)))
        .slice(0, limit + RECENT_CHANGE_SPARES);
      if (candidates.length === 0) return { candidates, rows: [] as Array<RevisionRow & { page_id: string }> };
      const rows = await tx.query<RevisionRow & { page_id: string }>({
        name: "page_recent_revisions_v1",
        text: `SELECT head.page_id,r.revision,r.kind,r.body,r.authors_json,r.conversation_ids,r.based_on_revision,r.created_at
          FROM unnest($2::text[], $3::bigint[]) AS head(page_id, revision)
          CROSS JOIN LATERAL (
            SELECT revision,kind,body,authors_json,conversation_ids,based_on_revision,created_at
              FROM data.page_revisions
              WHERE space_id=$1 AND page_id=head.page_id AND revision <= head.revision
                AND kind NOT IN ('suggestion','purge')
              ORDER BY revision DESC LIMIT 2) r`,
        values: [spaceId, candidates.map((row) => row.page_id), candidates.map((row) => String(row.head_revision))],
        maxRows: candidates.length * 2,
      });
      return { candidates, rows };
    });
    if (loaded.candidates.length === 0) return { changes: [] };
    const byPage = new Map<string, Array<RevisionRow & { page_id: string }>>();
    for (const row of loaded.rows) byPage.set(row.page_id, [...(byPage.get(row.page_id) ?? []), row]);
    const changes: PageRecentChange[] = [];
    for (const page of loaded.candidates) {
      const [head, before] = (byPage.get(page.page_id) ?? []).sort((a, b) => Number(b.revision) - Number(a.revision));
      if (!head) continue;
      // Edits are stored in the form the editor saves, so revisions compare
      // as text; only a first revision (a created or migrated page's body as
      // written) is put in that form. Computing gists after the session closes
      // also keeps CPU off the database checkout (XMATRIX-HUB-7T).
      const after = head.body ?? "";
      const { revision, authors, createdAt } = revisionOf(head);
      const created = !before && revision === 1;
      const older = before && (Number(before.revision) === 1 ? canonicalPageMarkdown(before.body ?? "") : before.body ?? "");
      const { blockId, gist } = older !== undefined ? pageChangeGist(older, after) : { blockId: null, gist: null };
      const block = blockId ? pageBlocks(after).find((item) => item.id === blockId) : undefined;
      changes.push({ pageId: page.page_id, title: page.title ?? UNNAMED_PAGE, revision, createdAt, authors, created,
        block: block ? { id: block.id, title: block.title } : null, gist });
    }
    changes.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return { changes: changes.slice(0, limit) };
  }

  async update(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    parentPageId?: string | null; afterPageId?: string | null; beforePageId?: string;
    accessMode?: "open" | "restricted"; agentSuggestOnly?: boolean;
    access?: Array<{ userId: string; access: "read" | "edit" }> }): Promise<{ page: PageSummary }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.update", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      this.requireStructure(actor);
      const row = await this.page(tx, spaceId, actor, pageId, "edit");
      const now = new Date().toISOString();
      let parent = row.parent_page_id;
      let position = row.position;
      if (input.beforePageId !== undefined && input.afterPageId !== undefined) {
        throw new PageControlError("invalid_request", 400, "a page is placed before or after one sibling");
      }
      if (input.parentPageId !== undefined || input.afterPageId !== undefined || input.beforePageId !== undefined) {
        parent = input.parentPageId === undefined ? row.parent_page_id
          : input.parentPageId === null ? null : bounded(input.parentPageId, "parentPageId");
        if (parent) {
          await this.page(tx, spaceId, actor, parent, "edit");
          await this.rejectCycle(tx, spaceId, pageId, parent);
        } else if (actor.role !== "owner" && actor.role !== "admin") {
          throw new PageControlError("page_root_admin_only", 403, "Only Space owners and admins move top-level pages");
        }
        position = input.beforePageId !== undefined
          ? await this.positionBefore(tx, spaceId, parent, bounded(input.beforePageId, "beforePageId"))
          : await this.positionAfter(tx, spaceId, parent, input.afterPageId ?? null);
      }
      const admin = actor.role === "owner" || actor.role === "admin";
      if ((input.accessMode !== undefined || input.access !== undefined) && !admin) {
        throw new PageControlError("page_access_admin_only", 403, "Only Space owners and admins change page access");
      }
      const accessMode = input.accessMode ?? row.access_mode;
      if (accessMode !== "open" && accessMode !== "restricted") {
        throw new PageControlError("invalid_request", 400, "accessMode is open or restricted");
      }
      await tx.query({
        name: "page_update_v2",
        text: `UPDATE data.pages SET parent_page_id=$3, position=$4, access_mode=$5,
            agent_suggest_only=$6, version=version+1, updated_at=$7
          WHERE space_id=$1 AND page_id=$2`,
        values: [spaceId, pageId, parent, position, accessMode, input.agentSuggestOnly ?? row.agent_suggest_only, now],
        maxRows: 0,
      });
      if (input.access !== undefined) {
        if (input.access.length > 500) throw new PageControlError("invalid_request", 400, "too many subjects");
        await tx.query({ name: "page_access_clear_v1",
          text: "DELETE FROM data.page_access WHERE space_id=$1 AND page_id=$2",
          values: [spaceId, pageId], maxRows: 0 });
        for (const subject of input.access) {
          if (subject.access !== "read" && subject.access !== "edit") {
            throw new PageControlError("invalid_request", 400, "access is read or edit");
          }
          await tx.query({ name: "page_access_set_v1",
            text: `INSERT INTO data.page_access (space_id,page_id,subject_kind,subject_id,access,created_at)
              SELECT $1,$2,'user',$3,$4,$5 WHERE EXISTS (
                SELECT 1 FROM data.space_members WHERE space_id=$1 AND user_id=$3)`,
            values: [spaceId, pageId, bounded(subject.userId, "userId"), subject.access, now], maxRows: 0 });
        }
      }
      let updated = await this.page(tx, spaceId, actor, pageId, "read");
      if (!updated.openToAll) {
        // Any publication interruption (restricting self or moving under a restricted ancestor)
        // resets public history across this page and its entire subtree so lifting the restriction
        // later never silently exposes drafts edited while private.
        await tx.query({
          name: "page_reset_subtree_public_history_v1",
          text: `WITH RECURSIVE subtree(page_id, depth) AS (
              SELECT page_id, 0 FROM data.pages WHERE space_id=$1 AND page_id=$2
              UNION ALL
              SELECT p.page_id, s.depth + 1
              FROM data.pages p
              JOIN subtree s ON p.parent_page_id = s.page_id
              WHERE p.space_id=$1 AND s.depth < ${MAX_DEPTH}
            )
            UPDATE data.pages
            SET public_history_enabled=FALSE, version=version+1, updated_at=$3
            WHERE space_id=$1
              AND page_id IN (SELECT page_id FROM subtree)
              AND public_history_enabled=TRUE`,
          values: [spaceId, pageId, now],
          maxRows: 0,
        });
        updated = { ...updated, public_history_enabled: false };
      }
      return { page: this.summary(updated) };
    });
  }

  private async rejectCycle(tx: DatabaseTransaction, spaceId: string, pageId: string, parent: string) {
    const rows = await tx.query<QueryResultRow & { page_id: string }>({
      name: "page_ancestors_v1",
      text: `WITH RECURSIVE up(page_id, parent_page_id, depth) AS (
          SELECT page_id, parent_page_id, 0 FROM data.pages WHERE space_id=$1 AND page_id=$2
          UNION ALL
          SELECT p.page_id, p.parent_page_id, up.depth+1 FROM data.pages p
            JOIN up ON p.page_id=up.parent_page_id WHERE p.space_id=$1 AND up.depth < ${MAX_DEPTH}
        ) SELECT page_id FROM up`,
      values: [spaceId, parent], maxRows: MAX_DEPTH + 1,
    });
    if (rows.some((row) => row.page_id === pageId)) {
      throw new PageControlError("page_move_cycle", 409, "A page cannot move under its own descendant");
    }
    if (rows.length > MAX_DEPTH) throw new PageControlError("page_tree_too_deep", 409);
  }

  /**
   * Whether the page row exists. For the page's own session, which must
   * confirm a removal's outcome before dropping what it stores; it returns
   * nothing about the page.
   */
  async exists(input: { requestId: string; spaceId: string; pageId: string }): Promise<boolean> {
    const spaceId = bounded(input.spaceId, "spaceId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.exists", spaceId, async (tx) =>
      (await tx.query({ name: "page_exists_v1", text: "SELECT 1 FROM data.pages WHERE space_id=$1 AND page_id=$2",
        values: [spaceId, bounded(input.pageId, "pageId")], maxRows: 1 })).length === 1);
  }

  /**
   * Publishes a page for anyone to read, or takes it down. It is a Space
   * owner's or admin's own act, and only a page every member may read can be
   * public: a restricted page, or one below a restricted page, stays private.
   */
  async publish(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    published?: boolean; publicSlug?: string | null; publicHistoryEnabled?: boolean }): Promise<{ page: PageSummary }> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const { hasUpdate: hasSlugUpdate, slug: nextSlug } = resolvePublicSlugUpdate(
      input.publicSlug,
      (message) => new PageControlError("invalid_public_slug", 400, message),
    );
    const { page } = await this.inSpace(requestId, "page.publish", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      this.requireStructure(actor);
      const isAdminOrOwner = actor.role === "owner" || actor.role === "admin";
      if (pagePublishGateStatus({ isAdminOrOwner, pageExists: true, requestedPublish: true, openToEveryMember: true }) === 403) {
        throw new PageControlError("page_publish_admin_only", 403, "Only Space owners and admins publish pages");
      }
      const tree = await this.accessibleTree(tx, spaceId, actor, [pageId], [pageId]);
      const row = tree.find((item) => item.page_id === pageId);
      const nextPublished = input.published ?? (row ? row.published_at !== null : false);
      const gate = pagePublishGateStatus({
        isAdminOrOwner,
        pageExists: Boolean(row),
        requestedPublish: nextPublished,
        openToEveryMember: row ? openToEveryMember(tree, pageId) : false,
      });
      if (gate === 404) throw new PageControlError("page_not_found", 404);
      if (gate === 409) {
        throw new PageControlError("page_not_publishable", 409,
          "Only a page every member may read can be public; it or a page above it is restricted");
      }
      if (input.publicHistoryEnabled === true && !nextPublished) {
        throw new PageControlError("page_history_requires_publication", 409,
          "Publish the page before making its version history public");
      }
      const nextPublicHistory = !nextPublished
        ? false
        : input.publicHistoryEnabled !== undefined
          ? input.publicHistoryEnabled
          : row?.public_history_enabled === true;
      // Lock the initial slug on first publication so later title edits keep the URL stable:
      // Latin titles lock their derived ASCII slug; non-Latin titles lock `""` (bare `<publicId>`).
      const lockInitialSlug = row !== undefined && row.published_at === null && nextPublished && !hasSlugUpdate && row.public_slug === null;
      const writeSlug = hasSlugUpdate || lockInitialSlug;
      const effectiveSlug = hasSlugUpdate
        ? nextSlug
        : lockInitialSlug
          ? (derivePublicSlugFromTitle(resolvedPageTitle(row.title)) ?? "")
          : null;
      await tx.query({
        name: "page_publish_v3",
        text: `UPDATE data.pages SET published_at=CASE WHEN $3 THEN COALESCE(published_at, now()) END,
            public_slug=CASE WHEN $4 THEN $5 ELSE public_slug END,
            public_history_enabled=$6,
            version=version+1, updated_at=now() WHERE space_id=$1 AND page_id=$2`,
        values: [spaceId, pageId, nextPublished, writeSlug, effectiveSlug, nextPublicHistory], maxRows: 0,
      });
      return { page: this.summary(await this.page(tx, spaceId, actor, pageId, "read")) };
    });
    if (!page.publicId) {
      page.publicId = await this.ensurePagePublicId(requestId, spaceId, pageId);
    }
    return { page };
  }

  /**
   * Writes a page's summary for the revision its writer read. A summary of a
   * revision the page has moved on from is refused, so the page never carries
   * a line about text it no longer has; whoever may edit the page may write it.
   */
  async setSummary(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    baseRevision: number; summary: string }): Promise<{ summary: NonNullable<PageSummary["summary"]> }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const text = typeof input.summary === "string" ? input.summary.replace(/\s+/gu, " ").trim() : "";
    if (!text || [...text].length > 240) {
      throw new PageControlError("invalid_request", 400, "summary must be 1 to 240 characters");
    }
    if (!Number.isSafeInteger(input.baseRevision) || input.baseRevision < 1) {
      throw new PageControlError("invalid_request", 400, "baseRevision is invalid");
    }
    return this.inSpace(bounded(input.requestId, "requestId"), "page.summary.set", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      await this.page(tx, spaceId, actor, pageId, "edit");
      const row = (await tx.query<QueryResultRow & { summary_at: Date | string }>({ name: "page_summary_set_v1",
        text: `UPDATE data.pages SET summary=$3, summary_revision=$4, summary_at=now()
          WHERE space_id=$1 AND page_id=$2 AND head_revision=$4 RETURNING summary_at`,
        values: [spaceId, pageId, text, input.baseRevision], maxRows: 1 }))[0];
      if (!row) throw new PageControlError("page_summary_stale", 409, "the page has changed since that revision");
      return { summary: { text, revision: input.baseRevision, at: iso(row.summary_at) } };
    });
  }

  /**
   * Writes the line a summary execution answered, if the page is still at the revision it read, and with it
   * what the change since the last summary resulted in, when the execution named a result. The result's
   * section is the first one that change touched. When the page (and every ancestor up to root) is open,
   * returns an `openEvent` for `space:pages` live-source fanout; restricted pages fail closed with none.
   */
  async recordSummary(input: { requestId: string; spaceId: string; pageId: string; revision: number; summary: string;
    result?: { kind: PageResultKind; text: string } }): Promise<{ recorded: boolean; openEvent?: OpenSpacePageSummaryEvent }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const text = typeof input.summary === "string" ? input.summary.replace(/\s+/gu, " ").trim() : "";
    if (!text || [...text].length > 240 || !Number.isSafeInteger(input.revision) || input.revision < 1) {
      throw new PageControlError("invalid_request", 400, "summary is invalid");
    }
    const result = input.result && { kind: input.result.kind, text: input.result.text.replace(/\s+/gu, " ").trim() };
    if (result && (!PAGE_RESULT_KINDS.includes(result.kind) || !result.text || [...result.text].length > 240)) {
      throw new PageControlError("invalid_request", 400, "result is invalid");
    }
    return this.inSpace(bounded(input.requestId, "requestId"), "page.summary.record", spaceId, async (tx) => {
      const [row] = await tx.query<QueryResultRow & { previous_revision: string | null; summary_at: Date | string }>({
        name: "page_summary_record_v3",
        text: `WITH before AS (SELECT summary_revision FROM data.pages WHERE space_id=$1 AND page_id=$2 FOR UPDATE)
          UPDATE data.pages SET summary=$3, summary_revision=$4, summary_at=now()
          WHERE space_id=$1 AND page_id=$2 AND head_revision=$4
          RETURNING (SELECT summary_revision::text FROM before) AS previous_revision, summary_at`,
        values: [spaceId, pageId, text, input.revision], maxRows: 1 });
      if (!row) return { recorded: false };
      let resultBlockId: string | undefined;
      let resultBlockTitle: string | undefined;
      if (result) {
        // What the execution read as the change: from the revision last summarised (or the one before this) to this one.
        const from = row.previous_revision === null ? input.revision - 1 : Number(row.previous_revision);
        const bodies = await tx.query<QueryResultRow & { revision: string; body: string | null; created_at: Date | string }>({
          name: "page_result_bodies_v1",
          text: `SELECT revision::text,body,created_at FROM data.page_revisions
            WHERE space_id=$1 AND page_id=$2 AND revision IN ($3,$4) ORDER BY revision`,
          values: [spaceId, pageId, from, input.revision], maxRows: 2 });
        const head = bodies.find((item) => Number(item.revision) === input.revision);
        if (head) {
          const before = from < input.revision ? bodies.find((item) => Number(item.revision) === from) : undefined;
          const after = head.body ?? "";
          const older = before ? (from === 1 ? canonicalPageMarkdown(before.body ?? "") : before.body ?? "") : "";
          const blockId = pageChangeGist(older, after).blockId;
          const block = blockId ? pageBlocks(after).find((item) => item.id === blockId) : undefined;
          resultBlockId = block?.id;
          resultBlockTitle = block ? block.title.slice(0, 300) || block.id : undefined;
          await tx.query({ name: "page_result_record_v1",
            text: `INSERT INTO data.page_results (space_id,page_id,revision,kind,text,block_id,block_title,created_at)
              VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (space_id,page_id,revision) DO NOTHING`,
            values: [spaceId, pageId, input.revision, result.kind, result.text, resultBlockId ?? null,
              resultBlockTitle ?? null, iso(head.created_at)], maxRows: 0 });
        }
      }
      const [visibility] = await tx.query<QueryResultRow & { is_open: boolean | null; max_depth: number | null; title: string | null }>({
        name: "page_summary_open_visibility_v1",
        text: `WITH RECURSIVE chain AS (
            SELECT page_id, parent_page_id, access_mode, 0 AS depth
            FROM data.pages WHERE space_id=$1 AND page_id=$2
            UNION ALL
            SELECT p.page_id, p.parent_page_id, p.access_mode, c.depth + 1
            FROM data.pages p JOIN chain c ON p.space_id=$1 AND p.page_id=c.parent_page_id
            WHERE c.depth < $3
          )
          SELECT bool_and(access_mode = 'open') AS is_open, max(depth)::int AS max_depth,
            (SELECT data.page_title(r.body) FROM data.page_revisions r
             WHERE r.space_id=$1 AND r.page_id=$2 AND r.revision=$4) AS title
          FROM chain`,
        values: [spaceId, pageId, MAX_DEPTH, input.revision],
        maxRows: 1,
      });
      if (!visibility?.is_open || typeof visibility.max_depth !== "number" || visibility.max_depth >= MAX_DEPTH) {
        return { recorded: true };
      }
      const title = typeof visibility.title === "string" && visibility.title.trim() ? visibility.title.trim() : UNNAMED_PAGE;
      return {
        recorded: true,
        openEvent: {
          spaceId,
          pageId,
          title,
          revision: input.revision,
          summary: text,
          ...(result ? { resultKind: result.kind, resultText: result.text } : {}),
          ...(resultBlockId ? { blockId: resultBlockId } : {}),
          ...(resultBlockTitle ? { blockTitle: resultBlockTitle } : {}),
          at: iso(row.summary_at),
        },
      };
    });
  }

  /**
   * Recent open Memory pages in `spaceId` (excluding restricted pages and
   * descendants of restricted pages) used to seed a subscribed `space:pages` feed.
   */
  async listRecentOpenSpacePages(input: {
    requestId: string;
    spaceId: string;
    limit: number;
  }): Promise<OpenSpacePageSummaryEvent[]> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const limit = Math.max(1, Math.min(50, Math.trunc(input.limit) || 12));
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.recent-open-space-pages", spaceId, async (tx) => {
      const rows = await tx.query<QueryResultRow & {
        page_id: string;
        parent_page_id: string | null;
        access_mode: "open" | "restricted";
        head_revision: string | number;
        summary: string | null;
        summary_at: Date | string | null;
        updated_at: Date | string;
        title: string | null;
        result_kind: PageResultKind | null;
        result_text: string | null;
        block_id: string | null;
        block_title: string | null;
      }>({
        name: "page_list_recent_open_space_pages_v1",
        text: `SELECT p.page_id, p.parent_page_id, p.access_mode, p.head_revision,
            p.summary, p.summary_at, p.updated_at,
            data.page_title(rev.body) AS title,
            res.kind AS result_kind, res.text AS result_text,
            res.block_id, res.block_title
          FROM data.pages p
          LEFT JOIN data.page_revisions rev
            ON rev.space_id=p.space_id AND rev.page_id=p.page_id AND rev.revision=p.head_revision
          LEFT JOIN data.page_results res
            ON res.space_id=p.space_id AND res.page_id=p.page_id AND res.revision=COALESCE(p.summary_revision, p.head_revision)
          WHERE p.space_id=$1
          LIMIT ${MAX_PAGES + 1}`,
        values: [spaceId],
        maxRows: MAX_PAGES + 1,
      });
      return rows
        .filter((row) => openToEveryMember(rows, row.page_id))
        .sort((a, b) => Date.parse(iso(b.summary_at ?? b.updated_at)) - Date.parse(iso(a.summary_at ?? a.updated_at)))
        .slice(0, limit)
        .map((row) => ({
          spaceId,
          pageId: row.page_id,
          title: typeof row.title === "string" && row.title.trim() ? row.title.trim() : UNNAMED_PAGE,
          revision: Number(row.head_revision) || 1,
          summary: typeof row.summary === "string" ? row.summary.trim() : "",
          ...(row.result_kind && PAGE_RESULT_KINDS.includes(row.result_kind) ? { resultKind: row.result_kind } : {}),
          ...(typeof row.result_text === "string" && row.result_text.trim() ? { resultText: row.result_text.trim() } : {}),
          ...(typeof row.block_id === "string" && row.block_id.trim() ? { blockId: row.block_id.trim() } : {}),
          ...(typeof row.block_title === "string" && row.block_title.trim() ? { blockTitle: row.block_title.trim() } : {}),
          at: iso(row.summary_at ?? row.updated_at),
        }));
    });
  }

  /**
   * A person's Overview of the Space: the last week's results on the pages they can read, newest first,
   * with how far they have seen them and which they have handled. It is a person's own: an Agent Run has none.
   */
  async overview(input: { requestId: string; spaceId: string; principal: PagePrincipal }): Promise<PageOverview> {
    const spaceId = bounded(input.spaceId, "spaceId");
    if (input.principal.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.overview", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const titles = new Map((await this.accessibleTree(tx, spaceId, actor)).map((row) => [row.page_id, row.title ?? UNNAMED_PAGE]));
      const rows = titles.size === 0 ? [] : await tx.query<RevisionRow & { page_id: string; result_kind: PageResultKind;
        text: string; block_id: string | null; block_title: string | null; result_at: Date | string }>({
        name: "page_overview_results_v1",
        text: `SELECT r.page_id,r.revision,r.kind AS result_kind,r.text,r.block_id,r.block_title,r.created_at AS result_at,
            v.kind,v.authors_json,v.conversation_ids,v.based_on_revision,v.created_at
          FROM data.page_results r
            JOIN data.page_revisions v ON v.space_id=r.space_id AND v.page_id=r.page_id AND v.revision=r.revision
          WHERE r.space_id=$1 AND r.page_id=ANY($2::text[]) AND r.created_at > now() - make_interval(days => $3)
          ORDER BY r.created_at DESC, r.page_id LIMIT ${MAX_OVERVIEW_RESULTS}`,
        values: [spaceId, [...titles.keys()], OVERVIEW_DAYS], maxRows: MAX_OVERVIEW_RESULTS });
      const marks = await tx.query<QueryResultRow & { page_id: string; revision: string; conversation_id: string | null;
        created_at: Date | string }>({ name: "page_overview_marks_v1",
        text: `SELECT page_id,revision::text,conversation_id,created_at FROM data.page_result_marks
          WHERE space_id=$1 AND user_id=$2 AND created_at > now() - make_interval(days => $3)
          ORDER BY created_at DESC LIMIT ${MAX_OVERVIEW_RESULTS}`,
        values: [spaceId, actor.userId, OVERVIEW_DAYS], maxRows: MAX_OVERVIEW_RESULTS });
      const [seen] = await tx.query<QueryResultRow & { seen_at: Date | string }>({ name: "page_overview_seen_v1",
        text: "SELECT seen_at FROM data.page_overview_reads WHERE space_id=$1 AND user_id=$2",
        values: [spaceId, actor.userId], maxRows: 1 });
      const results: PageResult[] = rows.map((row) => {
        const { revision, authors, conversationIds } = revisionOf(row);
        return { pageId: row.page_id, title: titles.get(row.page_id) ?? UNNAMED_PAGE, revision, kind: row.result_kind, text: row.text,
          block: row.block_id && row.block_title ? { id: row.block_id, title: row.block_title } : null,
          createdAt: iso(row.result_at), authors, conversationIds };
      });
      return { seenAt: seen ? iso(seen.seen_at) : null, results,
        handled: marks.map((mark) => ({ pageId: mark.page_id, revision: Number(mark.revision),
          conversationId: mark.conversation_id, at: iso(mark.created_at) })) };
    });
  }

  /** Moves how far this person has seen the Space's results forward to a time that has passed; it never moves back. */
  async markOverviewSeen(input: { requestId: string; spaceId: string; principal: PagePrincipal; through: string }):
    Promise<{ seenAt: string }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    if (input.principal.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    const through = typeof input.through === "string" ? Date.parse(input.through) : Number.NaN;
    if (!Number.isFinite(through)) throw new PageControlError("invalid_request", 400, "through is invalid");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.overview.seen", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const [stored] = await tx.query<QueryResultRow & { seen_at: Date | string }>({ name: "page_overview_mark_seen_v1",
        text: `INSERT INTO data.page_overview_reads (space_id,user_id,seen_at,updated_at)
          VALUES ($1,$2,LEAST($3::timestamptz, now()),now())
          ON CONFLICT (space_id,user_id) DO UPDATE
            SET seen_at=GREATEST(data.page_overview_reads.seen_at, EXCLUDED.seen_at), updated_at=EXCLUDED.updated_at
          RETURNING seen_at`,
        values: [spaceId, actor.userId, new Date(through).toISOString()], maxRows: 1 });
      return { seenAt: iso(stored!.seen_at) };
    });
  }

  /**
   * This person has handled a result: checked it off, or answered it in a conversation. The conversation
   * they answered in is kept once it is known.
   */
  async markResultHandled(input: { requestId: string; spaceId: string; principal: PagePrincipal; pageId: string;
    revision: number; conversationId?: string }): Promise<{ handled: true }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    if (input.principal.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    if (!Number.isSafeInteger(input.revision) || input.revision < 1) {
      throw new PageControlError("invalid_request", 400, "revision is invalid");
    }
    const conversationId = input.conversationId === undefined ? null : bounded(input.conversationId, "conversationId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.overview.handled", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.page(tx, spaceId, actor, pageId, "read");
      const marked = await tx.query({ name: "page_result_mark_v1",
        text: `INSERT INTO data.page_result_marks (space_id,user_id,page_id,revision,conversation_id,created_at)
          SELECT $1,$2,$3,$4,$5,now() FROM data.page_results WHERE space_id=$1 AND page_id=$3 AND revision=$4
          ON CONFLICT (space_id,user_id,page_id,revision) DO UPDATE
            SET conversation_id=COALESCE(EXCLUDED.conversation_id, data.page_result_marks.conversation_id)
          RETURNING page_id`,
        values: [spaceId, actor.userId, pageId, input.revision, conversationId], maxRows: 1 });
      if (!marked.length) throw new PageControlError("page_result_not_found", 404);
      return { handled: true };
    });
  }

  /**
   * Which pages a person may read changed over a stretch of time, and through which revisions: what their
   * briefing of the stretch is kept by. It reads no page's text, so it is asked whenever a briefing is.
   */
  async briefingSpans(input: { requestId: string; spaceId: string; principal: PagePrincipal; from: string; to: string }):
    Promise<PageBriefingSpan[]> {
    const spaceId = bounded(input.spaceId, "spaceId");
    if (input.principal.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    const stretch = briefingStretch(input);
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.briefing.spans", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      // Access alone: a title is read from a page's text, and only the pages that changed are named.
      const readable = (await this.accessibleTree(tx, spaceId, actor, [])).map((row) => row.page_id);
      if (readable.length === 0) return [];
      const spans = await briefingSpanRows(tx, spaceId, readable, stretch);
      if (spans.length === 0) return [];
      const titles = new Map((await tx.query<QueryResultRow & { page_id: string; title: string | null }>({
        name: "page_briefing_titles_v1",
        text: `SELECT p.page_id, data.page_title(r.body) AS title FROM data.pages p
          JOIN data.page_revisions r ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision
          WHERE p.space_id=$1 AND p.page_id=ANY($2::text[]) LIMIT ${MAX_BRIEFING_PAGES}`,
        values: [spaceId, spans.map((span) => span.page_id)], maxRows: MAX_BRIEFING_PAGES })).map((row) => [row.page_id, row.title]));
      return spans.map((span) => ({ pageId: span.page_id, title: resolvedPageTitle(titles.get(span.page_id)),
        fromRevision: Number(span.first) - 1, revision: Number(span.last), at: iso(span.at) }));
    });
  }

  /**
   * What changed over a stretch of time on the pages a person may read, the most recently changed first: for
   * each page, its text before the stretch and at the stretch's end. A briefing for them is written from this.
   * The stretch lies within the year the Overview's widest briefing covers.
   */
  async briefingChanges(input: { requestId: string; spaceId: string; principal: PagePrincipal; from: string; to: string }):
    Promise<{ changes: PageBriefingChange[]; standing: PageBriefingStanding[] }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    if (input.principal.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    const stretch = briefingStretch(input);
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.briefing.changes", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const tree = new Map((await this.accessibleTree(tx, spaceId, actor)).map((row) => [row.page_id, row]));
      if (tree.size === 0) return { changes: [], standing: [] };
      const spans = await briefingSpanRows(tx, spaceId, [...tree.keys()], stretch);
      if (spans.length === 0) return { changes: [], standing: [] };
      // Both ends of every stretch in one read: the revision before it began, and its last.
      const ends = spans.flatMap((span) => [[span.page_id, Number(span.first) - 1], [span.page_id, Number(span.last)]] as const)
        .filter(([, revision]) => revision >= 1);
      const bodies = await tx.query<QueryResultRow & { page_id: string; revision: string; body: string | null }>({
        name: "page_briefing_bodies_v1",
        text: `SELECT v.page_id, v.revision::text, v.body FROM data.page_revisions v
          JOIN unnest($2::text[], $3::bigint[]) AS wanted(page_id, revision)
            ON wanted.page_id=v.page_id AND wanted.revision=v.revision
          WHERE v.space_id=$1 LIMIT ${MAX_BRIEFING_PAGES * 2}`,
        values: [spaceId, ends.map(([pageId]) => pageId), ends.map(([, revision]) => revision)], maxRows: MAX_BRIEFING_PAGES * 2 });
      const body = new Map(bodies.map((row) => [`${row.page_id}:${row.revision}`, row.body ?? ""]));
      const path = (pageId: string): string[] => {
        const titles: string[] = [];
        for (let row = tree.get(pageId), depth = 0; row && depth < 64;
          row = row.parent_page_id ? tree.get(row.parent_page_id) : undefined, depth++) titles.unshift(row.title ?? UNNAMED_PAGE);
        return titles;
      };
      const changes = spans.map((span) => {
        const fromRevision = Number(span.first) - 1, revision = Number(span.last);
        const before = body.get(`${span.page_id}:${fromRevision}`) ?? "";
        return { pageId: span.page_id, path: path(span.page_id), summary: tree.get(span.page_id)?.summary ?? null,
          fromRevision, revision, at: iso(span.at), before: fromRevision === 1 ? canonicalPageMarkdown(before) : before,
          after: body.get(`${span.page_id}:${revision}`) ?? "" };
      });
      // How the Space stands, page by page in the tree's order: what the changes are read against.
      const standing = [...tree.values()].flatMap((row) => row.summary ? [{ path: path(row.page_id), summary: row.summary }] : []);
      return { changes, standing };
    });
  }

  /**
   * A briefing by what it was written from, as far as it has come (null when none was begun), and with it
   * the last one written for this reader of a stretch as long, ending no later, from something else: what they
   * are shown while a stretch that moved on is written again. The Overview's stretches roll forward by the hour,
   * so the one before is the same length and ends earlier.
   */
  async readBriefing(input: { requestId: string; spaceId: string; sourceHash: string; readerUserId: string; from: string;
    to: string }): Promise<{ briefing: { state: "running" | "done" | "failed"; body: unknown; startedAt: string; writtenAt: string } | null;
      earlier: { body: unknown; source: unknown; writtenAt: string } | null }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const readerUserId = bounded(input.readerUserId, "readerUserId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.briefing.read", spaceId, async (tx) => {
      const sourceHash = briefingHash(input.sourceHash);
      const [row] = await tx.query<QueryResultRow & { state: "running" | "done" | "failed"; body_json: unknown;
        started_at: Date | string; updated_at: Date | string }>({ name: "page_briefing_read_v2",
        text: "SELECT state,body_json,started_at,updated_at FROM data.page_briefings WHERE space_id=$1 AND source_hash=$2",
        values: [spaceId, sourceHash], maxRows: 1 });
      const [earlier] = row?.state === "done" ? [] : await tx.query<QueryResultRow & { body_json: unknown; source_json: unknown;
        updated_at: Date | string }>({ name: "page_briefing_earlier_v3",
        text: `SELECT body_json,source_json,updated_at FROM data.page_briefings
          WHERE space_id=$1 AND reader_user_id=$2 AND stretch_to - stretch_from = $4::timestamptz - $3::timestamptz
            AND stretch_to <= $4::timestamptz AND state='done' AND source_hash<>$5
          ORDER BY updated_at DESC LIMIT 1`,
        values: [spaceId, readerUserId, input.from, input.to, sourceHash], maxRows: 1 });
      return { briefing: row ? { state: row.state, body: row.body_json, startedAt: iso(row.started_at), writtenAt: iso(row.updated_at) } : null,
        earlier: earlier ? { body: earlier.body_json, source: earlier.source_json, writtenAt: iso(earlier.updated_at) } : null };
    });
  }

  /**
   * Begins a briefing, if none is being written from the same source: one never written, one whose writing
   * failed, or one a Machine has not answered within `staleAfterMs`. One that was begun BRIEFING_ATTEMPTS
   * times without being written is left until `retryAfterMs` has passed since the last time, so a writer that
   * keeps failing is not begun again by everyone who asks. `source` lists the pages it is written from.
   */
  async startBriefing(input: { requestId: string; spaceId: string; sourceHash: string; source: unknown; staleAfterMs: number;
    retryAfterMs: number; readerUserId: string; from: string; to: string }): Promise<{ started: boolean }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const readerUserId = bounded(input.readerUserId, "readerUserId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.briefing.start", spaceId, async (tx) => {
      const rows = await tx.query({ name: "page_briefing_start_v3",
        text: `INSERT INTO data.page_briefings (space_id,source_hash,state,source_json,reader_user_id,stretch_from,stretch_to)
          VALUES ($1,$2,'running',$3::jsonb,$5,$6,$7)
          ON CONFLICT (space_id,source_hash) DO UPDATE
            SET state='running', body_json=NULL, source_json=EXCLUDED.source_json, started_at=clock_timestamp(),
              updated_at=clock_timestamp(),
              attempts=CASE WHEN data.page_briefings.updated_at < clock_timestamp() - make_interval(secs => $8::double precision / 1000.0)
                THEN 1 ELSE data.page_briefings.attempts + 1 END
            WHERE (data.page_briefings.state='failed' OR (data.page_briefings.state='running'
                AND data.page_briefings.started_at < clock_timestamp() - make_interval(secs => $4::double precision / 1000.0)))
              AND (data.page_briefings.attempts < $9
                OR data.page_briefings.updated_at < clock_timestamp() - make_interval(secs => $8::double precision / 1000.0))
          RETURNING source_hash`,
        values: [spaceId, briefingHash(input.sourceHash), JSON.stringify(input.source), input.staleAfterMs, readerUserId,
          input.from, input.to, input.retryAfterMs, BRIEFING_ATTEMPTS], maxRows: 1 });
      return { started: rows.length > 0 };
    });
  }

  /** What a briefing's writer answered, or that it wrote nothing that can be shown (`body` null). */
  async recordBriefing(input: { requestId: string; spaceId: string; sourceHash: string; body: unknown | null }):
    Promise<{ recorded: boolean }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.briefing.record", spaceId, async (tx) => {
      const rows = await tx.query({ name: "page_briefing_record_v1",
        text: `UPDATE data.page_briefings SET state=$3, body_json=$4::jsonb, updated_at=clock_timestamp()
          WHERE space_id=$1 AND source_hash=$2 AND state='running' RETURNING source_hash`,
        values: [spaceId, briefingHash(input.sourceHash), input.body === null ? "failed" : "done",
          input.body === null ? null : JSON.stringify(input.body)], maxRows: 1 });
      return { recorded: rows.length > 0 };
    });
  }

  /**
   * This person opened the Space's Overview: they are one of its readers, with where their days begin. With
   * `behind`, what they were shown is not written from how the pages stand, so their briefings are due unless
   * they already are. Asked for again and again while a briefing is awaited, it writes only when something moved.
   */
  async noteBriefingReader(input: { requestId: string; spaceId: string; userId: string; timeZone: string; behind: boolean }):
    Promise<void> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const userId = bounded(input.userId, "userId");
    const timeZone = bounded(input.timeZone, "timeZone", 64);
    await this.inSpace(bounded(input.requestId, "requestId"), "page.briefing.reader", spaceId, (tx) => tx.query({
      name: "page_briefing_reader_note_v1",
      text: `INSERT INTO data.page_briefing_readers AS r (space_id,user_id,time_zone,opened_at,due_at)
        VALUES ($1,$2,$3,now(),CASE WHEN $4 THEN now() END)
        ON CONFLICT (space_id,user_id) DO UPDATE
          SET time_zone=EXCLUDED.time_zone, opened_at=EXCLUDED.opened_at, due_at=COALESCE(r.due_at, EXCLUDED.due_at)
          WHERE r.time_zone<>EXCLUDED.time_zone OR r.opened_at < now() - interval '10 minutes'
            OR (r.due_at IS NULL AND EXCLUDED.due_at IS NOT NULL)`,
      values: [spaceId, userId, timeZone, input.behind], maxRows: 0 }));
  }

  /**
   * A page of the Space changed: the briefings of those who read its Overview are due at `at`, unless they
   * are due already. One who has not opened the Overview for the week it covers is not written for.
   */
  async briefingsDue(input: { requestId: string; spaceId: string; at: string }): Promise<void> {
    const spaceId = bounded(input.spaceId, "spaceId");
    await this.inSpace(bounded(input.requestId, "requestId"), "page.briefing.due.set", spaceId, (tx) => tx.query({
      name: "page_briefing_readers_due_v1",
      text: `UPDATE data.page_briefing_readers SET due_at=$2
        WHERE space_id=$1 AND due_at IS NULL AND opened_at > now() - make_interval(days => $3)`,
      values: [spaceId, input.at, OVERVIEW_DAYS], maxRows: 0 }));
  }

  /**
   * Takes a reader whose briefings are due, so one pass writes them: null when another took them first, or
   * when they stopped reading the Overview and are left until they open it again.
   */
  async takeBriefingReader(input: { requestId: string; spaceId: string; userId: string }): Promise<PageBriefingReader | null> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const userId = bounded(input.userId, "userId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.briefing.reader.take", spaceId, async (tx) => {
      const [taken] = await tx.query<QueryResultRow & { time_zone: string; reading: boolean }>({ name: "page_briefing_reader_take_v1",
        text: `UPDATE data.page_briefing_readers SET due_at=NULL
          WHERE space_id=$1 AND user_id=$2 AND due_at <= now()
          RETURNING time_zone, opened_at > now() - make_interval(days => $3) AS reading`,
        values: [spaceId, userId, OVERVIEW_DAYS], maxRows: 1 });
      return taken?.reading ? { spaceId, userId, timeZone: taken.time_zone } : null;
    });
  }

  /** This reader's briefings are looked at again at `at`, or sooner when they are already due sooner. */
  async briefingReaderDueAt(input: { requestId: string; spaceId: string; userId: string; at: string }): Promise<void> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const userId = bounded(input.userId, "userId");
    await this.inSpace(bounded(input.requestId, "requestId"), "page.briefing.reader.due", spaceId, (tx) => tx.query({
      name: "page_briefing_reader_due_v1",
      text: `UPDATE data.page_briefing_readers SET due_at=LEAST(COALESCE(due_at, $3::timestamptz), $3::timestamptz)
        WHERE space_id=$1 AND user_id=$2`,
      values: [spaceId, userId, input.at], maxRows: 0 }));
  }

  /**
   * Reads a bounded snapshot of open Memory pages in the Space for Space-level Dream
   * consolidation. Strictly excludes restricted pages and descendants of restricted pages.
   */
  async dreamSnapshot(input: { requestId: string; spaceId: string; principal: PagePrincipal }):
    Promise<{ pages: SpaceDreamSnapshotPage[] }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.dream.snapshot", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const tree = await this.accessibleTree(tx, spaceId, actor);
      const openRows = tree.filter((row) => openToEveryMember(tree, row.page_id));
      if (openRows.length === 0) return { pages: [] };
      const parentSet = new Set(openRows.map((row) => row.parent_page_id).filter((id): id is string => Boolean(id)));
      const selected = [...openRows]
        .sort((a, b) => Date.parse(iso(b.updated_at)) - Date.parse(iso(a.updated_at)))
        .slice(0, MAX_SPACE_DREAM_PAGES);
      const selectedIds = selected.map((row) => row.page_id);
      const bodyRows = await tx.query<QueryResultRow & { page_id: string; char_len: number; preview: string }>({
        name: "page_dream_snapshot_bodies_v1",
        text: `SELECT p.page_id, char_length(r.body)::int AS char_len, left(r.body, 400) AS preview
          FROM data.pages p
          JOIN data.page_revisions r
            ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision
          WHERE p.space_id=$1 AND p.page_id = ANY($2::text[])`,
        values: [spaceId, selectedIds],
        maxRows: MAX_SPACE_DREAM_PAGES,
      });
      const bodyByPage = new Map(bodyRows.map((row) => [row.page_id, {
        charLength: Number(row.char_len) || 0,
        bodyPreview: typeof row.preview === "string" ? row.preview : "",
      }]));
      const unmirroredBlockIds = selected
        .filter((row) => row.storage_mode === "blocks" && !(bodyByPage.get(row.page_id)?.charLength))
        .map((row) => row.page_id);
      if (unmirroredBlockIds.length > 0) {
        const assembled = await assemblePageHeadBodies(tx, spaceId, unmirroredBlockIds);
        for (const [pageId, body] of assembled.entries()) {
          bodyByPage.set(pageId, { charLength: body.length, bodyPreview: body.slice(0, 400) });
        }
      }

      // Terminal one-shot programs whose latest run for (page_id, page_name) is completed/failed
      // and whose fence is still on the Page (spent Memory noise; never flag re-run `running` blocks).
      const terminalRows = await tx.query<QueryResultRow & { page_id: string; page_name: string }>({
        name: "page_dream_snapshot_spent_norns_v2",
        text: `SELECT latest.page_id, latest.page_name
          FROM (
            SELECT DISTINCT ON (p.page_id, p.page_name) p.page_id, p.page_name, p.state
            FROM data.norn_programs p
            WHERE p.space_id=$1
              AND p.page_id = ANY($2::text[])
              AND p.page_name IS NOT NULL
            ORDER BY p.page_id, p.page_name, p.created_at DESC, p.updated_at DESC
          ) latest
          WHERE latest.state IN ('completed','failed')`,
        values: [spaceId, selectedIds],
        maxRows: 500,
      });
      const terminalByPage = new Map<string, string[]>();
      for (const row of terminalRows) {
        const pageId = String(row.page_id);
        const name = String(row.page_name);
        const list = terminalByPage.get(pageId) ?? [];
        list.push(name);
        terminalByPage.set(pageId, list);
      }
      const spentBodyByPage = new Map<string, string>();
      const spentCandidateIds = [...terminalByPage.keys()];
      if (spentCandidateIds.length > 0) {
        const spentBodyRows = await tx.query<QueryResultRow & { page_id: string; body: string }>({
          name: "page_dream_snapshot_spent_bodies_v1",
          text: `SELECT p.page_id, r.body
            FROM data.pages p
            JOIN data.page_revisions r
              ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision
            WHERE p.space_id=$1 AND p.page_id = ANY($2::text[])`,
          values: [spaceId, spentCandidateIds],
          maxRows: MAX_SPACE_DREAM_PAGES,
        });
        for (const row of spentBodyRows) {
          if (typeof row.body === "string") spentBodyByPage.set(row.page_id, row.body);
        }
        const missingSpentBodies = spentCandidateIds.filter((id) => !spentBodyByPage.has(id));
        if (missingSpentBodies.length > 0) {
          const assembled = await assemblePageHeadBodies(tx, spaceId, missingSpentBodies);
          for (const [pageId, body] of assembled.entries()) {
            spentBodyByPage.set(pageId, body);
          }
        }
      }
      const spentByPage = new Map<string, string[]>();
      for (const [pageId, names] of terminalByPage) {
        const body = spentBodyByPage.get(pageId);
        if (!body) continue;
        const present = new Set(listPageNornRunNames(body));
        const spent = names.filter((name) => present.has(name)).sort((a, b) => a.localeCompare(b));
        if (spent.length > 0) spentByPage.set(pageId, spent);
      }

      return {
        pages: selected.map((row) => {
          const measured = bodyByPage.get(row.page_id);
          return {
            pageId: row.page_id,
            parentPageId: row.parent_page_id,
            title: row.title ?? UNNAMED_PAGE,
            accessMode: "open" as const,
            headRevision: Number(row.head_revision),
            updatedAt: iso(row.updated_at),
            summary: row.summary && row.summary_revision ? row.summary : null,
            summaryRevision: row.summary_revision ? Number(row.summary_revision) : null,
            charLength: measured?.charLength ?? 0,
            bodyPreview: measured?.bodyPreview ?? "",
            hasChildren: parentSet.has(row.page_id),
            governance: row.governance,
            agentSuggestOnly: row.agent_suggest_only,
            canEdit: row.canEdit,
            spentOneShotPrograms: spentByPage.get(row.page_id) ?? [],
          };
        }),
      };
    });
  }

  /** Reads the latest Space Dream run, the most recent completed run, and recent failure count. */
  async latestDream(input: { requestId: string; spaceId: string; scope: string; retryWindowMs: number }):
    Promise<{ latest: SpaceDreamRecord | null; earlierDone: SpaceDreamRecord | null; recentFailures: number }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const scope = bounded(input.scope, "scope", 320);
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.dream.latest", spaceId, (tx) =>
      readLatestSpaceDreamInTx(tx, { spaceId, scope, retryWindowMs: input.retryWindowMs }));
  }

  /** Reads a specific Space Dream record by id. */
  async readDreamById(input: { requestId: string; spaceId: string; dreamId: string }):
    Promise<SpaceDreamRecord | null> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const dreamId = bounded(input.dreamId, "dreamId", 120);
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.dream.read", spaceId, (tx) =>
      readSpaceDreamByIdInTx(tx, { spaceId, dreamId }));
  }

  /** Begins a new Space Dream run if none is currently active in the scope. */
  async startDream(input: {
    requestId: string; spaceId: string; dreamId: string; scope: string;
    triggerKind: "scheduled" | "manual"; requestedByUserId: string; treeHash: string;
    pageCount: number; metrics: SpaceDreamMetrics; staleAfterMs: number;
  }): Promise<{ started: boolean; dream: SpaceDreamRecord | null }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.dream.start", spaceId, (tx) =>
      startSpaceDreamInTx(tx, {
        ...input,
        spaceId,
        dreamId: bounded(input.dreamId, "dreamId", 120),
        scope: bounded(input.scope, "scope", 320),
        requestedByUserId: bounded(input.requestedByUserId, "requestedByUserId"),
        treeHash: briefingHash(input.treeHash),
      }));
  }

  /** Records the finished report or failure state of a running Space Dream. */
  async recordDream(input: {
    requestId: string; spaceId: string; dreamId: string;
    report: SpaceDreamReport | null; errorText?: string | null;
  }): Promise<{ recorded: boolean }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const dreamId = bounded(input.dreamId, "dreamId", 120);
    return this.inSpace(bounded(input.requestId, "requestId"), "page.dream.record", spaceId, (tx) =>
      recordSpaceDreamInTx(tx, { spaceId, dreamId, report: input.report, errorText: input.errorText ?? null }));
  }

  /** Persists the resolution state of one proposal inside a completed Space Dream. */
  async setDreamProposalState(input: {
    requestId: string; spaceId: string; dreamId: string; proposalId: string;
    resolution: SpaceDreamProposalResolution;
  }): Promise<SpaceDreamRecord | null> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const dreamId = bounded(input.dreamId, "dreamId", 120);
    const proposalId = bounded(input.proposalId, "proposalId", 120);
    return this.inSpace(bounded(input.requestId, "requestId"), "page.dream.proposal_state", spaceId, (tx) =>
      setSpaceDreamProposalStateInTx(tx, { spaceId, dreamId, proposalId, resolution: input.resolution }));
  }

  /**
   * The newest revision of a page this person has had open, or null before
   * their first visit. It is a person's own: an Agent Run has none.
   */
  async readState(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal }):
    Promise<{ revision: number | null }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    if (input.principal.kind !== "user") throw new PageControlError("page_read_state_human_only", 403);
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.read_state", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.page(tx, spaceId, actor, pageId, "read");
      const row = (await tx.query<QueryResultRow & { revision: string }>({
        name: "page_read_state_v3",
        text: "SELECT revision::text FROM data.page_reads WHERE space_id=$1 AND page_id=$2 AND user_id=$3",
        values: [spaceId, pageId, actor.userId], maxRows: 1 }))[0];
      return { revision: row ? Number(row.revision) : null };
    });
  }

  /** Moves how far this person has read a page forward to a revision the page has; it never moves back. */
  async markRead(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    revision: number }): Promise<{ revision: number }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    if (input.principal.kind !== "user") throw new PageControlError("page_read_state_human_only", 403);
    if (!Number.isSafeInteger(input.revision) || input.revision < 1) {
      throw new PageControlError("invalid_request", 400, "revision is invalid");
    }
    return this.inSpace(bounded(input.requestId, "requestId"), "page.mark_read", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const row = await this.page(tx, spaceId, actor, pageId, "read");
      const revision = Math.min(input.revision, Number(row.head_revision));
      const stored = (await tx.query<QueryResultRow & { revision: string }>({ name: "page_mark_read_v3",
        text: `INSERT INTO data.page_reads (space_id,page_id,user_id,revision,updated_at)
          VALUES ($1,$2,$3,$4,now())
          ON CONFLICT (space_id,page_id,user_id) DO UPDATE
            SET revision=GREATEST(data.page_reads.revision, EXCLUDED.revision),
              updated_at=CASE WHEN EXCLUDED.revision > data.page_reads.revision
                THEN EXCLUDED.updated_at ELSE data.page_reads.updated_at END
          RETURNING revision::text`,
        values: [spaceId, pageId, actor.userId, revision], maxRows: 1 }))[0]!;
      return { revision: Number(stored.revision) };
    });
  }

  /**
   * The page a pull request names, for its pre-review: its title (null when
   * the page is gone), whether it is closed to some members, and the Space
   * owner, whose GitHub connection publishes the review. Null when the Space is gone.
   */
  async pullRequestPage(input: { requestId: string; spaceId: string; pageId: string; blockId?: string }):
    Promise<{
      spaceOwnerUserId: string;
      pageTitle: string | null;
      restricted: boolean;
      publicId: string | null;
      publicSlug: string | null;
      published: boolean;
      blockId?: string;
    } | null> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const requestId = bounded(input.requestId, "requestId");
    const result = await this.inSpace(requestId, "page.pull_request", spaceId, async (tx) => {
      const space = await tx.query<QueryResultRow & { owner_user_id: string }>({
        name: "page_pull_request_space_v1", text: "SELECT owner_user_id FROM data.spaces WHERE space_id=$1",
        values: [spaceId], maxRows: 1 });
      if (!space[0]) return null;
      const pages = await tx.query<QueryResultRow & Pick<PageRow, "page_id" | "parent_page_id" | "access_mode" | "title" | "storage_mode" | "public_id" | "public_slug" | "published_at">>({
        name: "page_pull_request_tree_v4",
        text: `SELECT p.page_id,p.parent_page_id,p.access_mode,p.storage_mode,p.public_id,p.public_slug,p.published_at,data.page_title(r.body) AS title
          FROM data.pages p ${HEAD_REVISION} WHERE p.space_id=$1
          ORDER BY p.page_id LIMIT ${MAX_PAGES + 1}`, values: [spaceId], maxRows: MAX_PAGES + 1 });
      const page = pages.find((row) => row.page_id === pageId);
      let resolvedBlockId = input.blockId;
      let body: string | null = null;
      const needsBody = Boolean(
        page && (
          (resolvedBlockId && resolvedBlockId.startsWith("section:"))
          || (!page.title && page.storage_mode === "blocks")
        ),
      );
      if (page && needsBody) {
        if (page.storage_mode === "blocks") {
          body = await assemblePageHeadBody(tx, spaceId, pageId);
        } else {
          const [rev] = await tx.query<QueryResultRow & { body: string | null }>({
            name: "page_pull_request_head_body_v1",
            text: `SELECT r.body FROM data.pages p ${HEAD_REVISION} WHERE p.space_id=$1 AND p.page_id=$2 LIMIT 1`,
            values: [spaceId, pageId],
            maxRows: 1,
          });
          body = rev?.body ?? null;
        }
        if (body !== null && resolvedBlockId && resolvedBlockId.startsWith("section:")) {
          resolvedBlockId = resolvePageBlockIdForHash(body, resolvedBlockId);
        }
      }
      const pageTitle = page
        ? resolvedPageTitle((body ? pageTitleLine(body)?.title : null) ?? page.title)
        : null;
      const restricted = !openToEveryMember(pages, pageId);
      return {
        spaceOwnerUserId: space[0].owner_user_id,
        pageTitle,
        restricted,
        publicId: page?.public_id ?? null,
        publicSlug: page?.public_slug ?? null,
        published: page?.published_at !== null && page?.published_at !== undefined && !restricted,
        ...(resolvedBlockId !== undefined ? { blockId: resolvedBlockId } : {}),
      };
    });
    if (result && result.pageTitle !== null && !result.publicId && typeof this.database?.transaction === "function") {
      try {
        result.publicId = await this.ensurePagePublicId(requestId, spaceId, pageId);
      } catch {
        // Non-fatal fallback to app URL when write unavailable.
      }
    }
    return result;
  }

  /**
   * The pages a reader may read and their revisions, for the reader's git
   * view (docs/design/pages-and-conversations.md §5.4). A page the reader
   * cannot read contributes nothing, not even history.
   */
  async gitView(input: { requestId: string; spaceId: string; principal: PagePrincipal }): Promise<{
    spaceName: string;
    pages: Array<{ pageId: string; parentPageId: string | null; title: string; position: string }>;
    revisions: Array<{ pageId: string; revision: number; body: string; authors: PageAuthor[];
      conversationIds: string[]; createdAt: string }>;
  }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.git.view", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const readable = await this.accessibleTree(tx, spaceId, actor);
      const rows = readable.length === 0 ? [] : await tx.query<RevisionRow & { page_id: string }>({
        name: "page_git_revisions_v1",
        text: `SELECT page_id,revision,kind,body,authors_json,conversation_ids,based_on_revision,created_at
          FROM data.page_revisions WHERE space_id=$1 AND page_id = ANY($2::text[])
          ORDER BY created_at, page_id, revision LIMIT ${MAX_GIT_REVISIONS + 1}`,
        values: [spaceId, readable.map((row) => row.page_id)], maxRows: MAX_GIT_REVISIONS + 1,
      });
      if (rows.length > MAX_GIT_REVISIONS) {
        throw new PageControlError("page_history_too_large", 409, "This Space's page history is too long to serve as git");
      }
      const blockPageIds = readable.filter((row) => row.storage_mode === "blocks").map((row) => row.page_id);
      const assembledBodies = blockPageIds.length > 0
        ? await assemblePageRevisionsBatch(tx, { spaceId, pageIds: blockPageIds })
        : new Map<string, string>();
      const space = await tx.query<QueryResultRow & { name: string }>({
        name: "page_git_space_v1", text: "SELECT name FROM data.spaces WHERE space_id=$1", values: [spaceId], maxRows: 1,
      });
      if (!space[0]) throw new PageControlError("space_not_found", 404);
      return {
        spaceName: space[0].name,
        pages: readable.map((row) => ({ pageId: row.page_id, parentPageId: row.parent_page_id,
          title: row.title ?? UNNAMED_PAGE, position: row.position })),
        revisions: rows.map((row) => {
          const revNum = Number(row.revision);
          const assembled = row.kind !== "suggestion" ? assembledBodies.get(`${row.page_id}:${revNum}`) : undefined;
          return { pageId: row.page_id, revision: revNum, body: assembled ?? row.body ?? "",
            authors: revisionOf(row).authors, conversationIds: row.conversation_ids ?? [], createdAt: iso(row.created_at) };
        }),
      };
    });
  }

  /**
   * A published page as anyone reads it; a page that is not public reads as not found.
   * Uses a targeted recursive ancestor CTE (`O(depth + direct children)`) rather than scanning
   * the entire Space page tree, and computes the exact same strong ETag as `publicHeadByPublicId`.
   */
  async publicRead(input: { requestId: string; spaceId: string; pageId: string }):
    Promise<{ page: PublicPage; etag: string; canonicalSegment: string }> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const snapshot = await this.readInSpace(requestId, "page.public.read", spaceId, async (tx) => {
      const target = await loadPublicTargetRow(tx, spaceId, pageId, true);
      if (!target) throw new PageControlError("page_not_found", 404);
      const children = await tx.query<QueryResultRow & {
        page_id: string;
        title: string | null;
        has_mirrored_body: boolean;
        storage_mode: "legacy" | "blocks" | null;
        public_id: string | null;
        public_slug: string | null;
        version: string | number;
        head_revision: string | number;
      }>({
        name: "page_public_read_children_v1",
        text: `SELECT p.page_id, data.page_title(r.body) AS title,
            COALESCE(r.body <> '', false) AS has_mirrored_body,
            p.storage_mode, p.public_id, p.public_slug, p.version, p.head_revision
          FROM data.pages p ${HEAD_REVISION}
          WHERE p.space_id=$1 AND p.parent_page_id=$2
            AND p.published_at IS NOT NULL AND p.access_mode='open'
          ORDER BY p.position, p.page_id LIMIT ${MAX_PAGES + 1}`,
        values: [spaceId, pageId], maxRows: MAX_PAGES + 1,
      });
      const body = target.storage_mode === "blocks" && !target.body
        ? await assemblePageHeadBody(tx, spaceId, pageId)
        : (target.body ?? "");
      const title = resolvedPageTitle(target.title ?? pageTitleLine(body)?.title);
      const missingChildTitles = children
        .filter((child) => child.storage_mode === "blocks" && !child.title && !child.has_mirrored_body)
        .map((child) => child.page_id);
      const childBodies = missingChildTitles.length > 0
        ? await assemblePageHeadBodies(tx, spaceId, missingChildTitles)
        : null;
      const updatedAt = iso(target.updated_at);
      const headRevision = Number(target.head_revision);
      const version = Number(target.version);
      const openToJoin = target.open_to_join === true;
      const page: PublicPage = {
        spaceId,
        spaceName: target.space_name,
        pageId,
        publicId: target.public_id ?? null,
        publicSlug: target.public_slug ?? null,
        publicHistoryEnabled: target.public_history_enabled === true,
        title,
        body,
        headRevision,
        updatedAt,
        authors: revisionOf({
          revision: target.rev_revision!,
          kind: target.rev_kind!,
          body: target.body ?? "",
          authors_json: Array.isArray(target.rev_authors_json) ? target.rev_authors_json : [],
          conversation_ids: target.rev_conversation_ids ?? [],
          based_on_revision: target.rev_based_on_revision ?? null,
          created_at: target.rev_created_at!,
        }).authors.map((author) => ({ kind: author.kind, label: author.label })),
        children: children.map((child) => {
          const childBody = childBodies?.get(child.page_id);
          const childTitle = resolvedPageTitle(child.title ?? (childBody !== undefined ? pageTitleLine(childBody)?.title : null));
          return {
            pageId: child.page_id,
            title: childTitle,
            publicId: child.public_id ?? null,
            publicSlug: child.public_slug ?? null,
          };
        }),
        openToJoin,
      };
      return {
        page,
        version,
        childMeta: mapPublicChildMeta(children),
      };
    });
    const { page, version, childMeta } = snapshot;
    const missingPageIds = [
      ...(!page.publicId ? [pageId] : []),
      ...page.children.filter((child) => !child.publicId).map((child) => child.pageId),
    ];
    if (missingPageIds.length > 0) {
      const minted = await this.ensurePagePublicIds(requestId, spaceId, missingPageIds);
      if (!page.publicId) {
        page.publicId = minted.get(pageId) ?? await this.ensurePagePublicId(requestId, spaceId, pageId);
      }
      for (const child of page.children) {
        if (!child.publicId) {
          const assigned = minted.get(child.pageId);
          if (assigned) {
            child.publicId = assigned;
            const meta = childMeta.find((entry) => entry.pageId === child.pageId);
            if (meta) meta.publicId = assigned;
          }
        }
      }
    }
    const etag = await buildPublicPageEtag({
      publicId: page.publicId ?? null,
      publicSlug: page.publicSlug ?? null,
      title: page.title,
      headRevision: page.headRevision,
      version,
      updatedAt: page.updatedAt,
      spaceName: page.spaceName,
      openToJoin: page.openToJoin,
      publicHistoryEnabled: page.publicHistoryEnabled === true,
      children: childMeta,
    });
    const canonicalSegment = page.publicId
      ? canonicalPublicShareSegment({
          publicId: page.publicId,
          publicSlug: page.publicSlug,
          title: page.title,
        })
      : "";
    return { page, etag, canonicalSegment };
  }

  /**
   * Resolves an opaque 12-char `publicId` globally and verifies publication on the Space's shard.
   * `onResolved` fires as soon as `(spaceId, targetId)` is known so callers can fetch presence in parallel.
   */
  async publicReadByPublicId(input: {
    requestId: string;
    publicId: string;
    onResolved?: (route: PublicShareRoute) => void;
  }): Promise<{ page: PublicPage; etag: string; canonicalSegment: string }> {
    const requestId = bounded(input.requestId, "requestId");
    const route = await this.publicShareRoutes.resolve(
      { requestId, operation: "page.public.resolve" },
      "page",
      input.publicId,
    );
    if (!route) throw new PageControlError("page_not_found", 404);
    input.onResolved?.(route);
    const result = await this.publicRead({ requestId, spaceId: route.spaceId, pageId: route.targetId });
    if (result.page.publicId !== route.publicId) throw new PageControlError("page_not_found", 404);
    return result;
  }

  /**
   * Lightweight authoritative metadata check for `HEAD /api/public/pages/:publicId`.
   * Performs the exact same publication + open-ancestor verification as `publicReadByPublicId`
   * without transferring the page markdown body or invoking live-session presence.
   */
  async publicHeadByPublicId(input: { requestId: string; publicId: string }): Promise<PublicShareHead> {
    const requestId = bounded(input.requestId, "requestId");
    const route = await this.publicShareRoutes.resolve(
      { requestId, operation: "page.public.head.resolve" },
      "page",
      input.publicId,
    );
    if (!route) throw new PageControlError("page_not_found", 404);
    return this.readInSpace(requestId, "page.public.head", route.spaceId, async (tx) => {
      const target = await loadPublicTargetRow(tx, route.spaceId, route.targetId, false);
      if (!target || target.public_id !== route.publicId) {
        throw new PageControlError("page_not_found", 404);
      }
      const children = await tx.query<QueryResultRow & {
        page_id: string;
        public_id: string | null;
        public_slug: string | null;
        version: string | number;
        head_revision: string | number;
      }>({
        name: "page_public_head_children_v1",
        text: `SELECT page_id, public_id, public_slug, version, head_revision
          FROM data.pages
          WHERE space_id=$1 AND parent_page_id=$2
            AND published_at IS NOT NULL AND access_mode='open'
          ORDER BY position, page_id LIMIT ${MAX_PAGES + 1}`,
        values: [route.spaceId, route.targetId], maxRows: MAX_PAGES + 1,
      });
      let title = target.title;
      if (!title && target.storage_mode === "blocks" && !target.has_mirrored_body) {
        const body = await assemblePageHeadBody(tx, route.spaceId, route.targetId);
        title = pageTitleLine(body)?.title ?? null;
      }
      const resolvedTitle = resolvedPageTitle(title);
      const etag = await buildPublicPageEtag({
        publicId: target.public_id,
        publicSlug: target.public_slug ?? null,
        title: resolvedTitle,
        headRevision: Number(target.head_revision),
        version: Number(target.version),
        updatedAt: iso(target.updated_at),
        spaceName: target.space_name,
        openToJoin: target.open_to_join === true,
        publicHistoryEnabled: target.public_history_enabled === true,
        children: mapPublicChildMeta(children),
      });
      const canonicalSegment = canonicalPublicShareSegment({
        publicId: target.public_id,
        publicSlug: target.public_slug ?? null,
        title: resolvedTitle,
      });
      return { publicId: target.public_id, canonicalSegment, etag };
    });
  }

  private async resolvePublicHistoryRoute(
    requestId: string,
    publicId: string,
    operation: string,
  ): Promise<PublicShareRoute> {
    const route = await this.publicShareRoutes.resolve(
      { requestId, operation: `${operation}.resolve` },
      "page",
      publicId,
    );
    if (!route) throw new PageControlError("page_not_found", 404);
    await this.readInSpace(requestId, `${operation}.gate`, route.spaceId, async (tx) => {
      const row = await loadPublicTargetRow(tx, route.spaceId, route.targetId, false);
      if (!row || row.public_id !== route.publicId || row.public_history_enabled !== true) {
        throw new PageControlError("page_not_found", 404);
      }
    });
    return route;
  }

  private async readPublicHistoryTarget<T>(
    requestId: string,
    operation: string,
    spaceId: string,
    pageId: string,
    reader: (tx: DatabaseTransaction, target: PublicTargetRow) => Promise<T>,
  ): Promise<T> {
    return this.readInSpace(requestId, operation, spaceId, async (tx) => {
      const target = await loadPublicTargetRow(tx, spaceId, pageId, false);
      if (!target || target.public_history_enabled !== true) {
        throw new PageControlError("page_not_found", 404);
      }
      return reader(tx, target);
    });
  }

  /**
   * Lists non-suggestion version history for a published page ONLY when the author explicitly
   * opted in (`public_history_enabled = TRUE`) and the full ancestor chain is open. Fails closed
   * with 404 otherwise, and strips internal `conversationIds` and `ownerUserId`.
   */
  async publicHistory(input: {
    requestId: string;
    spaceId: string;
    pageId: string;
    before?: number;
    limit?: number;
  }): Promise<{ headRevision: number; revisions: PageRevision[] }> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const limit = Math.min(Math.max(Math.trunc(input.limit ?? 50), 1), MAX_HISTORY);
    return this.readPublicHistoryTarget(requestId, "page.public.history", spaceId, pageId, async (tx, target) => {
      const rows = await tx.query<RevisionRow>({
        name: "page_public_history_v1",
        text: `SELECT revision,kind,authors_json,based_on_revision,created_at
          FROM data.page_revisions
          WHERE space_id=$1 AND page_id=$2
            AND kind <> 'suggestion'
            AND ($3::bigint IS NULL OR revision < $3)
          ORDER BY revision DESC LIMIT ${limit}`,
        values: [spaceId, pageId, input.before ?? null],
        maxRows: limit,
      });
      return {
        headRevision: Number(target.head_revision),
        revisions: rows.map((row) => ({
          revision: Number(row.revision),
          kind: row.kind,
          authors: (Array.isArray(row.authors_json) ? row.authors_json : []).map((author) => ({
            kind: author.kind,
            id: `${author.kind}:${author.label}`,
            label: author.label,
          })),
          conversationIds: [],
          basedOnRevision: row.based_on_revision === null ? null : Number(row.based_on_revision),
          createdAt: iso(row.created_at),
        })),
      };
    });
  }

  async publicHistoryByPublicId(
    input: { requestId: string; publicId: string; before?: number; limit?: number },
  ): Promise<{ headRevision: number; revisions: PageRevision[] }> {
    const requestId = bounded(input.requestId, "requestId");
    const route = await this.resolvePublicHistoryRoute(requestId, input.publicId, "page.public.history");
    return this.publicHistory({ requestId, spaceId: route.spaceId, pageId: route.targetId, before: input.before, limit: input.limit });
  }

  /**
   * Reads one non-suggestion historical revision body for a published page ONLY when
   * `public_history_enabled = TRUE` and the full ancestor chain is open. Fails closed with 404 otherwise.
   */
  async publicRevision(input: {
    requestId: string;
    spaceId: string;
    pageId: string;
    revision: number;
  }): Promise<{ revision: number; body: string; createdAt: string }> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const revision = Math.trunc(input.revision);
    if (!Number.isSafeInteger(revision) || revision < 1) {
      throw new PageControlError("invalid_request", 400, "revision must be a positive integer");
    }
    return this.readPublicHistoryTarget(requestId, "page.public.revision", spaceId, pageId, async (tx, target) => {
      const [rev] = await tx.query<RevisionRow>({
        name: "page_public_revision_read_v1",
        text: `SELECT revision,kind,body,created_at
          FROM data.page_revisions
          WHERE space_id=$1 AND page_id=$2 AND revision=$3 AND kind <> 'suggestion'
          LIMIT 1`,
        values: [spaceId, pageId, revision],
        maxRows: 1,
      });
      if (!rev) throw new PageControlError("page_not_found", 404);
      let body = rev.body ?? "";
      if (target.storage_mode === "blocks") {
        if (revision === Number(target.head_revision)) {
          body = reassemblePageMarkdownFromBlocks(await readActivePageBlocks(tx, spaceId, pageId));
        } else {
          const assembled = await assemblePageRevisionBody(tx, spaceId, pageId, revision);
          if (assembled !== null) body = assembled;
        }
      }
      return {
        revision: Number(rev.revision),
        body,
        createdAt: iso(rev.created_at),
      };
    });
  }

  async publicRevisionByPublicId(input: {
    requestId: string;
    publicId: string;
    revision: number;
  }): Promise<{ revision: number; body: string; createdAt: string }> {
    const requestId = bounded(input.requestId, "requestId");
    const route = await this.resolvePublicHistoryRoute(requestId, input.publicId, "page.public.revision");
    return this.publicRevision({
      requestId,
      spaceId: route.spaceId,
      pageId: route.targetId,
      revision: input.revision,
    });
  }

  /**
   * A page at its reader address, for someone signed in: a public page, a page they read as a member of its
   * Space, or a page shared with their address (pages-and-conversations.md §5.5). A guest reads the page
   * shared with them and the pages below it that are not restricted; their read is recorded on the share.
   * Anything else reads as not found, whatever the reason.
   */
  async sharedRead(input: { requestId: string; spaceId: string; pageId: string; userId: string; email: string;
    /** Whether a guest's read is recorded on the share: the page is, a file it shows is not. */
    record?: boolean }):
    Promise<{ page: PublicPage; audience: PageReaderAudience }> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const userId = bounded(input.userId, "userId");
    const email = guestEmail(input.email);
    const result = await this.inSpace(requestId, "page.shared.read", spaceId, async (tx) => {
      const rows = await readerTree(tx, spaceId);
      const member = (await tx.query<QueryResultRow & { role: Actor["role"] }>({
        name: "page_reader_member_v1",
        text: "SELECT role FROM data.space_members WHERE space_id=$1 AND user_id=$2 LIMIT 1",
        values: [spaceId, userId], maxRows: 1,
      }))[0];
      const memberReads = new Set(member ? (await this.accessibleTree(tx, spaceId,
        { userId, role: member.role, isAgent: false, author: { kind: "user", id: userId, label: "" } }, [pageId]))
        .map((row) => row.page_id) : []);
      const guestOf = email ? new Set((await tx.query<QueryResultRow & { page_id: string }>({
        name: "page_reader_guest_v1",
        text: "SELECT page_id FROM data.page_guests WHERE space_id=$1 AND email=$2",
        values: [spaceId, email], maxRows: MAX_PAGES,
      })).map((row) => row.page_id)) : new Set<string>();
      const shared = (id: string) => sharedThrough(rows, id, guestOf);
      const visible = (id: string) => isPublic(rows, id) || memberReads.has(id) || shared(id) !== null;
      const audience: PageReaderAudience | null = isPublic(rows, pageId) ? "public"
        : memberReads.has(pageId) ? "member" : shared(pageId) !== null ? "guest" : null;
      if (!audience) throw new PageControlError("page_not_found", 404);
      if (audience === "guest" && input.record !== false) {
        await tx.query({
          name: "page_guest_opened_v1",
          text: "UPDATE data.page_guests SET opened_at=now() WHERE space_id=$1 AND page_id=$2 AND email=$3",
          values: [spaceId, shared(pageId), email], maxRows: 0,
        });
      }
      return { page: await readerPage(tx, spaceId, pageId, rows, visible), audience };
    });
    const missingPageIds = [
      ...(!result.page.publicId ? [pageId] : []),
      ...result.page.children.filter((child) => !child.publicId).map((child) => child.pageId),
    ];
    if (missingPageIds.length > 0) {
      try {
        const minted = await this.ensurePagePublicIds(requestId, spaceId, missingPageIds);
        if (!result.page.publicId) {
          const assigned = minted.get(pageId);
          if (assigned) result.page.publicId = assigned;
        }
        for (const child of result.page.children) {
          if (!child.publicId) {
            const assigned = minted.get(child.pageId);
            if (assigned) child.publicId = assigned;
          }
        }
      } catch {
        // Non-fatal fallback when write is unavailable.
      }
    }
    return result;
  }

  async sharedReadByPublicId(input: {
    requestId: string;
    publicId: string;
    userId: string;
    email: string;
    record?: boolean;
  }): Promise<{ page: PublicPage; audience: PageReaderAudience }> {
    const requestId = bounded(input.requestId, "requestId");
    const route = await this.publicShareRoutes.resolve(
      { requestId, operation: "page.shared.resolve" },
      "page",
      input.publicId,
    );
    if (!route) throw new PageControlError("page_not_found", 404);
    const result = await this.sharedRead({
      requestId,
      spaceId: route.spaceId,
      pageId: route.targetId,
      userId: input.userId,
      email: input.email,
      record: input.record,
    });
    if (result.page.publicId && result.page.publicId !== route.publicId) {
      throw new PageControlError("page_not_found", 404);
    }
    return {
      ...result,
      page: { ...result.page, publicId: route.publicId },
    };
  }

  /**
   * Resolves a Page's opaque 12-char `publicId` for an authenticated human or Agent Run,
   * authorizing against the Page's Space membership, guest grants, or public status.
   * Missing and unauthorized pages both throw 404 so existence is never leaked.
   */
  async resolveByPublicId(input: {
    requestId: string;
    publicId: string;
    principal: PagePrincipal;
    email?: string;
  }): Promise<ShareResolveResult> {
    const requestId = bounded(input.requestId, "requestId");
    const route = await this.publicShareRoutes.resolve(
      { requestId, operation: "page.resolve" },
      "page",
      input.publicId,
    );
    if (!route) throw new PageControlError("page_not_found", 404);
    const email = input.email ? guestEmail(input.email) : null;
    return this.readInSpace(requestId, "page.resolve.target", route.spaceId, async (tx) => {
      const rows = await readerTree(tx, route.spaceId);
      const target = rows.find((row) => row.page_id === route.targetId);
      if (!target || (target.public_id && target.public_id !== route.publicId)) {
        throw new PageControlError("page_not_found", 404);
      }
      const published = isPublic(rows, route.targetId);
      let isMemberReader = false;
      try {
        const actor = await pageActor(tx, route.spaceId, input.principal, false);
        const accessible = await this.accessibleTree(tx, route.spaceId, actor, [route.targetId], [route.targetId]);
        isMemberReader = accessible.some((row) => row.page_id === route.targetId);
      } catch (error) {
        if (!(error instanceof PageControlError && (error.status === 403 || error.status === 404))) {
          throw error;
        }
      }
      if (isMemberReader) {
        return {
          kind: "page",
          spaceId: route.spaceId,
          targetId: route.targetId,
          publicId: route.publicId,
          publicSlug: target.public_slug ?? null,
          published,
          audience: "member",
        };
      }
      if (input.principal.kind === "user" && email) {
        const guestOf = new Set((await tx.query<QueryResultRow & { page_id: string }>({
          name: "page_reader_guest_v1",
          text: "SELECT page_id FROM data.page_guests WHERE space_id=$1 AND email=$2",
          values: [route.spaceId, email], maxRows: MAX_PAGES,
        })).map((row) => row.page_id));
        if (sharedThrough(rows, route.targetId, guestOf) !== null) {
          return {
            kind: "page",
            spaceId: route.spaceId,
            targetId: route.targetId,
            publicId: route.publicId,
            publicSlug: target.public_slug ?? null,
            published,
            audience: "guest",
          };
        }
      }
      if (published) {
        return {
          kind: "page",
          spaceId: route.spaceId,
          targetId: route.targetId,
          publicId: route.publicId,
          publicSlug: target.public_slug ?? null,
          published: true,
          audience: "public",
        };
      }
      throw new PageControlError("page_not_found", 404);
    });
  }

  /**
   * Resolves a batch of Page short `publicId`s to `pageId`s belonging to a specific Space.
   * Callers still enforce per-reader page authorization (`linkReferences` / `accessibleTree`).
   */
  async resolveShortIdsInSpace(input: {
    requestId: string;
    spaceId: string;
    publicIds: readonly string[];
  }): Promise<Map<string, string>> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const routes = await this.publicShareRoutes.resolveMany(
      { requestId, operation: "page.short_ids.resolve" },
      "page",
      input.publicIds,
    );
    const out = new Map<string, string>();
    for (const [publicId, route] of routes) {
      if (route.spaceId === spaceId) out.set(publicId, route.targetId);
    }
    return out;
  }

  /** Resolves a batch of Page short `publicId`s to their owning `(spaceId, pageId)` for webhooks. */
  async resolveShortRoutes(input: {
    requestId: string;
    publicIds: readonly string[];
  }): Promise<Map<string, PublicShareRoute>> {
    const requestId = bounded(input.requestId, "requestId");
    return this.publicShareRoutes.resolveMany(
      { requestId, operation: "page.short_routes.resolve" },
      "page",
      input.publicIds,
    );
  }

  /** Who reads a page, for its Share panel: a Space owner's or admin's to see and change. */
  async sharing(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal }):
    Promise<{ sharing: PageSharing }> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const { sharing } = await this.readInSpace(requestId, "page.sharing", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      requireSharer(actor);
      return { sharing: await this.sharingOf(tx, spaceId, actor, pageId) };
    });
    if (!sharing.publicId) {
      sharing.publicId = await this.ensurePagePublicId(requestId, spaceId, pageId);
    }
    return { sharing };
  }

  private async sharingOf(tx: DatabaseTransaction, spaceId: string, actor: Actor, pageId: string): Promise<PageSharing> {
    const tree = await this.accessibleTree(tx, spaceId, actor, "all", [pageId]);
    const row = tree.find((item) => item.page_id === pageId);
    if (!row) throw new PageControlError("page_not_found", 404);
    const byId = new Map(tree.map((item) => [item.page_id, item]));
    let restrictedBy: PageSharing["restrictedBy"] = null;
    for (let current = row.parent_page_id ? byId.get(row.parent_page_id) : undefined, depth = 0;
      current && depth <= MAX_DEPTH; current = current.parent_page_id ? byId.get(current.parent_page_id) : undefined, depth++) {
      if (current.access_mode === "restricted") {
        restrictedBy = { pageId: current.page_id, title: current.title ?? UNNAMED_PAGE };
        break;
      }
    }
    const people = await tx.query<QueryResultRow & { user_id: string; access: "read" | "edit"; display_name: string | null;
      email: string | null }>({
      name: "page_sharing_people_v1",
      text: `SELECT a.subject_id AS user_id, a.access, m.display_name, m.email FROM data.page_access a
        JOIN data.space_members m ON m.space_id=a.space_id AND m.user_id=a.subject_id
        WHERE a.space_id=$1 AND a.page_id=$2 AND a.subject_kind='user' ORDER BY a.created_at, a.subject_id`,
      values: [spaceId, pageId], maxRows: 500,
    });
    const guests = await tx.query<QueryResultRow & { email: string; created_at: Date | string; opened_at: Date | string | null }>({
      name: "page_sharing_guests_v1",
      text: "SELECT email, created_at, opened_at FROM data.page_guests WHERE space_id=$1 AND page_id=$2 ORDER BY created_at, email",
      values: [spaceId, pageId], maxRows: MAX_PAGE_GUESTS,
    });
    return {
      accessMode: row.access_mode, restrictedBy,
      people: people.map((person) => ({ userId: person.user_id, access: person.access,
        name: person.display_name || person.email || person.user_id, email: person.email })),
      guests: guests.map((guest): PageGuest => ({ email: guest.email, invitedAt: iso(guest.created_at),
        openedAt: guest.opened_at === null ? null : iso(guest.opened_at) })),
      published: row.published_at !== null && row.openToAll,
      publicId: row.public_id ?? null,
      publicSlug: row.public_slug ?? null,
      publicHistoryEnabled: row.published_at !== null && row.openToAll && row.public_history_enabled === true,
    };
  }

  /**
   * Shares a page with addresses outside its Space, or with members by address: whoever signs in with one
   * reads the page at its reader address. It is a Space owner's or admin's act. `added` names the addresses
   * that were not already shared, which are the ones to tell.
   */
  async addGuests(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    emails: readonly string[] }): Promise<{ sharing: PageSharing; added: string[]; title: string; spaceName: string }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    if (!Array.isArray(input.emails) || input.emails.length === 0 || input.emails.length > MAX_GUEST_EMAILS_PER_REQUEST) {
      throw new PageControlError("invalid_request", 400, `share with 1 to ${MAX_GUEST_EMAILS_PER_REQUEST} addresses at once`);
    }
    const emails = [...new Set(input.emails.map((value) => {
      const email = guestEmail(value);
      if (!email) throw new PageControlError("invalid_guest_email", 400, `${String(value).slice(0, 320)} is not an email address`);
      return email;
    }))];
    const requestId = bounded(input.requestId, "requestId");
    const result = await this.inSpace(requestId, "page.guests.add", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      requireSharer(actor);
      const row = await this.page(tx, spaceId, actor, pageId, "read");
      const added = await tx.query<QueryResultRow & { email: string }>({
        name: "page_guests_add_v1",
        text: `INSERT INTO data.page_guests (space_id,page_id,email,invited_by_user_id,created_at)
          SELECT $1,$2,email,$4,now() FROM unnest($3::text[]) AS email
          ON CONFLICT (space_id,page_id,email) DO NOTHING RETURNING email`,
        values: [spaceId, pageId, emails, actor.userId], maxRows: emails.length,
      });
      const count = await tx.query<QueryResultRow & { n: number }>({
        name: "page_guests_count_v1",
        text: "SELECT count(*)::int AS n FROM data.page_guests WHERE space_id=$1 AND page_id=$2",
        values: [spaceId, pageId], maxRows: 1,
      });
      if (Number(count[0]?.n ?? 0) > MAX_PAGE_GUESTS) {
        throw new PageControlError("page_guests_too_many", 409, `A page is shared with at most ${MAX_PAGE_GUESTS} addresses`);
      }
      const space = await tx.query<QueryResultRow & { name: string }>({
        name: "page_guests_space_v1", text: "SELECT name FROM data.spaces WHERE space_id=$1",
        values: [spaceId], maxRows: 1,
      });
      return { sharing: await this.sharingOf(tx, spaceId, actor, pageId), added: added.map((item) => item.email),
        title: row.title ?? UNNAMED_PAGE, spaceName: space[0]?.name ?? "" };
    });
    if (!result.sharing.publicId) {
      result.sharing.publicId = await this.ensurePagePublicId(requestId, spaceId, pageId);
    }
    return result;
  }

  /** Stops sharing a page with an address: its reader is turned away on their next read. */
  async removeGuest(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    email: string }): Promise<{ sharing: PageSharing }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const email = guestEmail(input.email);
    if (!email) throw new PageControlError("invalid_guest_email", 400, "not an email address");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.guests.remove", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      requireSharer(actor);
      await this.page(tx, spaceId, actor, pageId, "read");
      await tx.query({
        name: "page_guests_remove_v1",
        text: "DELETE FROM data.page_guests WHERE space_id=$1 AND page_id=$2 AND email=$3",
        values: [spaceId, pageId, email], maxRows: 0,
      });
      return { sharing: await this.sharingOf(tx, spaceId, actor, pageId) };
    });
  }

  async remove(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal }):
    Promise<{ removed: boolean; programChannels: string[] }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.remove", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      this.requireStructure(actor);
      await this.page(tx, spaceId, actor, pageId, "edit");
      const child = await tx.query({ name: "page_has_child_v1",
        text: "SELECT 1 FROM data.pages WHERE space_id=$1 AND parent_page_id=$2 LIMIT 1",
        values: [spaceId, pageId], maxRows: 1 });
      if (child.length) throw new PageControlError("page_has_children", 409, "Move or remove its child pages first");
      for (const table of ["data.page_links", "data.page_unlinks", "data.page_cursor_trail", "data.page_comments", "data.page_access", "data.page_guests", "data.page_reads",
        "data.page_co_writing", "data.page_result_marks", "data.page_results", "data.page_revisions"]) {
        await tx.query({ name: `page_remove_${table.slice(5)}_v1`,
          text: `DELETE FROM ${table} WHERE space_id=$1 AND page_id=$2`, values: [spaceId, pageId], maxRows: 0 });
      }
      await removePageBlocks(tx, spaceId, pageId);
      const removed = await tx.query({ name: "page_remove_v1",
        text: "DELETE FROM data.pages WHERE space_id=$1 AND page_id=$2 RETURNING page_id",
        values: [spaceId, pageId], maxRows: 1 });
      // The page's Norn programs go with it (including any draining after block removal): each one's next pass ends it and cancels what it left open.
      const programChannels = (await tx.query<QueryResultRow & { channel_id: string }>({ name: "page_remove_norn_programs_v2",
        text: `UPDATE data.norn_programs SET stop_reason='Removed with its page',updated_at=clock_timestamp()
          WHERE space_id=$1 AND page_id=$2 AND state='running' AND (stop_reason IS NULL OR stop_reason=$3) RETURNING channel_id`,
        values: [spaceId, pageId, "Removed from its page"], maxRows: 200 })).map(row => String(row.channel_id));
      return { removed: removed.length === 1, programChannels };
    });
  }

  /**
   * Removes content from every revision of a page without rewriting anyone
   * else's history: each affected revision's body is replaced by the caller's
   * redacted text and a purge revision records who did it. Owners/admins only.
   */
  async purge(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    needle: string; replacement?: string }): Promise<{ redactedRevisions: number }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const needle = bounded(input.needle, "needle", 10_000);
    const replacement = input.replacement ?? "[redacted]";
    return this.inSpace(bounded(input.requestId, "requestId"), "page.purge", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      if (actor.role !== "owner" && actor.role !== "admin") {
        throw new PageControlError("page_purge_admin_only", 403);
      }
      await this.page(tx, spaceId, actor, pageId, "read");
      // One count row: query results are capped at 10000 rows and a page may have more revisions.
      const rows = await tx.query<QueryResultRow & { n: number }>({
        name: "page_purge_v2",
        text: `WITH redacted AS (UPDATE data.page_revisions SET body=replace(body,$3,$4)
          WHERE space_id=$1 AND page_id=$2 AND strpos(body,$3) > 0 RETURNING 1) SELECT count(*)::int AS n FROM redacted`,
        values: [spaceId, pageId, needle, replacement], maxRows: 1,
      });
      // What the page's revisions changed, and who wrote what, were derived from bodies this may have
      // rewritten, and can name the removed text's headings or measure it: they are derived again from the
      // redacted bodies (page-section-changes.ts, page-blame.ts).
      await tx.query({
        name: "page_purge_forget_derivations_v1",
        text: `UPDATE data.page_revisions SET changed_blocks=NULL, blame=NULL
          WHERE space_id=$1 AND page_id=$2 AND (changed_blocks IS NOT NULL OR blame IS NOT NULL)`,
        values: [spaceId, pageId], maxRows: 0,
      });
      const redactedBlocks = await purgePageBlocks(tx, spaceId, pageId, needle, replacement);
      return { redactedRevisions: Math.max(Number(rows[0]?.n ?? 0), redactedBlocks) };
    });
  }

  /**
   * A page read, edited or mentioned from a conversation it was unlinked from stays unlinked: only
   * `link` links it again.
   */
  private async implicitLink(tx: DatabaseTransaction, spaceId: string, actor: Actor, principal: PagePrincipal,
    input: { conversationId: string; pageId: string; blockId: string; source: "read" | "edit" | "reference" }):
    Promise<boolean> {
    const unlinked = await tx.query({ name: "page_unlink_find_v1",
      text: "SELECT 1 FROM data.page_unlinks WHERE space_id=$1 AND conversation_id=$2 AND page_id=$3",
      values: [spaceId, bounded(input.conversationId, "conversationId"), input.pageId], maxRows: 1 });
    if (unlinked.length) return false;
    await this.recordLink(tx, spaceId, actor, principal, input);
    return true;
  }

  private async requireConversationReaders(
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
  private async recordLink(tx: DatabaseTransaction, spaceId: string, actor: Actor, principal: PagePrincipal,
    input: { conversationId: string; pageId: string; blockId: string; source: PageLink["source"];
      anchor?: PageLinkAnchor | null }): Promise<PageLink> {
    const conversationId = bounded(input.conversationId, "conversationId");
    const anchor = input.anchor ? linkAnchor(input.anchor) : null;
    await this.requireConversationReaders(tx, spaceId, conversationId, actor, principal);
    const now = new Date().toISOString();
    const row = (await tx.query<LinkRow>({
      name: "page_link_upsert_v3",
      text: `INSERT INTO data.page_links (space_id,link_id,conversation_id,page_id,block_id,source,
          created_by_kind,created_by_id,created_at,last_seen_at,anchor_json)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10::jsonb)
        ON CONFLICT (space_id,conversation_id,page_id,block_id) DO UPDATE SET
          source=CASE WHEN EXCLUDED.source='edit' THEN 'edit' ELSE data.page_links.source END,
          last_seen_at=EXCLUDED.last_seen_at,
          anchor_json=COALESCE(EXCLUDED.anchor_json, data.page_links.anchor_json)
        RETURNING ${LINK_COLUMNS}`,
      values: [spaceId, crypto.randomUUID(), conversationId, input.pageId, input.blockId, input.source,
        principal.kind, principal.id, now, anchor ? JSON.stringify(anchor) : null],
      maxRows: 1,
    }))[0]!;
    return linkOf(row);
  }

  private async requireLinkForActor(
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

  /**
   * Reads a single page link, verifying both page permission and read access on its conversation.
   */
  async getLink(input: {
    requestId: string;
    spaceId: string;
    principal: PagePrincipal;
    linkId: string;
    requireEdit?: boolean;
  }): Promise<{ link: PageLink }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const linkId = bounded(input.linkId, "linkId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.link.get", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const found = await this.requireLinkForActor(tx, spaceId, actor, linkId, input.requireEdit ? "edit" : "read");
      await this.requireConversationReaders(tx, spaceId, found.conversation_id, actor, input.principal);
      return { link: linkOf(found) };
    });
  }

  /**
   * A discussion is resolved once its outcome is in the page, or reopened.
   * Whoever may edit the page does it, people and Agents alike.
   */
  async resolveLink(input: { requestId: string; spaceId: string; principal: PagePrincipal; linkId: string;
    resolved: boolean }): Promise<{ link: PageLink }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const linkId = bounded(input.linkId, "linkId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.link.resolve", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.requireLinkForActor(tx, spaceId, actor, linkId, "edit");
      const row = (await tx.query<LinkRow>({
        name: "page_link_resolve_v1",
        text: `UPDATE data.page_links SET resolved_at=CASE WHEN $3 THEN COALESCE(resolved_at, now()) END
          WHERE space_id=$1 AND link_id=$2 RETURNING ${LINK_COLUMNS}`,
        values: [spaceId, linkId, input.resolved], maxRows: 1,
      }))[0]!;
      return { link: linkOf(row) };
    });
  }

  /** Lists in-place comments anchored directly on a Page without creating a Channel. */
  async listComments(input: PageScopeInput & { includeResolved?: boolean }): Promise<{ comments: PageComment[] }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.comments.list", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.page(tx, spaceId, actor, pageId, "read");
      const comments = await listPageCommentsInTx(tx, spaceId, pageId, Boolean(input.includeResolved));
      return { comments };
    });
  }

  /** Creates an in-place comment anchored directly on a Page passage. */
  async createComment(input: PageScopeInput & {
    blockId?: string;
    anchor?: PageLinkAnchor | null;
    body: unknown;
  }): Promise<{ comment: PageComment }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const anchor = input.anchor ? linkAnchor(input.anchor) : null;
    return this.inSpace(bounded(input.requestId, "requestId"), "page.comment.create", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.page(tx, spaceId, actor, pageId, "read");
      const comment = await createPageCommentInTx(tx, {
        spaceId, pageId, blockId: blockId(input.blockId), anchor, body: input.body, author: actor.author,
      });
      return { comment };
    });
  }

  /** Appends an in-place reply to an existing Page comment. */
  async replyComment(input: PageScopeInput & { commentId: string; body: unknown }): Promise<{ comment: PageComment }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const commentId = bounded(input.commentId, "commentId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.comment.reply", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.page(tx, spaceId, actor, pageId, "read");
      const comment = await replyPageCommentInTx(tx, {
        spaceId, pageId, commentId, body: input.body, author: actor.author,
      });
      return { comment };
    });
  }

  /** Updates a Page comment's status (`open | resolving | resolved`) or records its promoted Channel. */
  async updateComment(input: PageScopeInput & {
    commentId: string;
    status?: PageCommentStatus;
    promotedConversationId?: string;
  }): Promise<{ comment: PageComment }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const commentId = bounded(input.commentId, "commentId");
    const promotedConversationId = input.promotedConversationId !== undefined
      ? bounded(input.promotedConversationId, "promotedConversationId")
      : undefined;
    const needsEdit = input.status !== undefined;
    return this.inSpace(bounded(input.requestId, "requestId"), "page.comment.update", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const { canEdit } = await this.page(tx, spaceId, actor, pageId, needsEdit ? "edit" : "read");
      if (promotedConversationId !== undefined) {
        const readers = input.principal.kind === "agent" && input.principal.runProof
          ? [{ kind: "agent" as const, id: input.principal.id }, { kind: "user" as const, id: actor.userId }]
          : [{ kind: "user" as const, id: actor.userId }];
        for (const reader of readers) {
          await requireChannelCapability(tx, {
            capability: "message_content_read",
            channelId: promotedConversationId,
            spaceId,
            principal: reader,
            error: (failure) => new PageControlError(failure.code, failure.status),
          });
        }
      }
      const comment = await updatePageCommentInTx(tx, {
        spaceId,
        pageId,
        commentId,
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(promotedConversationId !== undefined ? { promotedConversationId } : {}),
        canEdit,
        actorLabel: actor.author.label,
      });
      return { comment };
    });
  }

  async link(input: { requestId: string; spaceId: string; principal: PagePrincipal; conversationId: string;
    pageId: string; blockId?: string; source: "jev" | "reference" | "manual" | "migration";
    anchor?: PageLinkAnchor | null }): Promise<{ link: PageLink }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    if (!["jev", "reference", "manual", "migration"].includes(input.source)) {
      throw new PageControlError("invalid_request", 400, "source is invalid");
    }
    return this.inSpace(bounded(input.requestId, "requestId"), "page.link", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.page(tx, spaceId, actor, pageId, "read");
      const link = await this.recordLink(tx, spaceId, actor, input.principal,
        { conversationId: input.conversationId, pageId, blockId: blockId(input.blockId), source: input.source,
          anchor: input.anchor ?? null });
      // Linking it again by hand undoes an unlink.
      await tx.query({ name: "page_unlink_clear_v1",
        text: "DELETE FROM data.page_unlinks WHERE space_id=$1 AND conversation_id=$2 AND page_id=$3",
        values: [spaceId, link.conversationId, pageId], maxRows: 0 });
      return { link };
    });
  }

  /**
   * Links the pages a message refers to, as its author. References to pages
   * that do not exist or that the author cannot read are ignored: a
   * reference never grants anything.
   */
  async linkReferences(input: { requestId: string; conversationId: string; principal: PagePrincipal;
    pageIds: string[]; shortPageIds?: readonly string[] }): Promise<{ linked: string[] }> {
    const directPageIds = [...new Set(input.pageIds)].filter((id) => /^[0-9a-f-]{36}$/u.test(id));
    const shortIds = [...new Set(input.shortPageIds ?? [])].slice(0, 10);
    if (directPageIds.length === 0 && shortIds.length === 0) return { linked: [] };
    const conversationId = bounded(input.conversationId, "conversationId");
    const requestId = bounded(input.requestId, "requestId");
    const route = await new PostgresChannelSpaceDirectory(this.database).resolve(
      { requestId, operation: "page.references.resolve" }, conversationId);
    if (!route) return { linked: [] };
    const resolvedShort = shortIds.length > 0
      ? await this.resolveShortIdsInSpace({ requestId, spaceId: route.spaceId, publicIds: shortIds })
      : new Map<string, string>();
    const pageIds = [...new Set([...directPageIds, ...resolvedShort.values()])].slice(0, 10);
    if (pageIds.length === 0) return { linked: [] };
    return this.inSpace(requestId, "page.references", route.spaceId, async (tx) => {
      const actor = await pageActor(tx, route.spaceId, input.principal, false);
      const readable = new Set((await this.accessibleTree(tx, route.spaceId, actor, [])).map((row) => row.page_id));
      const linked: string[] = [];
      for (const pageId of pageIds) {
        if (!readable.has(pageId)) continue;
        if (await this.implicitLink(tx, route.spaceId, actor, input.principal,
          { conversationId, pageId, blockId: "", source: "reference" })) linked.push(pageId);
      }
      return { linked };
    });
  }

  async unlink(input: { requestId: string; spaceId: string; principal: PagePrincipal; linkId: string }):
    Promise<{ removed: boolean }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.unlink", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      const link = (await tx.query<QueryResultRow & { page_id: string; conversation_id: string }>({
        name: "page_link_find_v1",
        text: "SELECT page_id, conversation_id FROM data.page_links WHERE space_id=$1 AND link_id=$2",
        values: [spaceId, bounded(input.linkId, "linkId")], maxRows: 1,
      }))[0];
      if (!link) return { removed: false };
      await this.page(tx, spaceId, actor, link.page_id, "read");
      await requireChannelCapability(tx, { capability: "message_active_command", channelId: link.conversation_id,
        spaceId, principal: { kind: "user", id: actor.userId },
        error: (failure) => new PageControlError(failure.code, failure.status) });
      const rows = await tx.query({ name: "page_link_remove_v1",
        text: "DELETE FROM data.page_links WHERE space_id=$1 AND link_id=$2 RETURNING link_id",
        values: [spaceId, input.linkId], maxRows: 1 });
      return { removed: rows.length === 1 };
    });
  }

  /**
   * Unlinks a page from a conversation: every link between them goes, co-writing between them stops, and
   * the page no longer reaches the conversation (its Runs' launch context, its page bookmarks, a
   * person's typing waking its Agent). Reading, editing or mentioning the page from the conversation
   * afterwards does not link it again; only an explicit link does. Whoever may read the page and post
   * in the conversation may do it, as for `unlink`.
   */
  async unlinkPage(input: { requestId: string; spaceId: string; principal: PagePrincipal; conversationId: string;
    pageId: string }): Promise<{ removed: number }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const conversationId = bounded(input.conversationId, "conversationId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.unlink_page", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      await this.page(tx, spaceId, actor, pageId, "read");
      const readers = input.principal.kind === "agent" && input.principal.runProof
        ? [{ kind: "agent" as const, id: input.principal.id }, { kind: "user" as const, id: actor.userId }]
        : [{ kind: "user" as const, id: actor.userId }];
      for (const reader of readers) {
        await requireChannelCapability(tx, { capability: "message_active_command", channelId: conversationId,
          spaceId, principal: reader, error: (failure) => new PageControlError(failure.code, failure.status) });
      }
      const removed = await tx.query({ name: "page_unlink_page_v1",
        text: "DELETE FROM data.page_links WHERE space_id=$1 AND conversation_id=$2 AND page_id=$3 RETURNING link_id",
        values: [spaceId, conversationId, pageId], maxRows: MAX_LINKS });
      await tx.query({ name: "page_unlink_page_co_writing_v1",
        text: `UPDATE data.page_co_writing SET ended_at=COALESCE(ended_at, now()), stopped=true
          WHERE space_id=$1 AND page_id=$2 AND conversation_id=$3 AND stopped IS NOT TRUE`,
        values: [spaceId, pageId, conversationId], maxRows: 0 });
      await tx.query({ name: "page_unlink_record_v1",
        text: `INSERT INTO data.page_unlinks (space_id,conversation_id,page_id,unlinked_by_kind,unlinked_by_id)
          VALUES ($1,$2,$3,$4,$5)
          ON CONFLICT (space_id,conversation_id,page_id) DO UPDATE
            SET unlinked_by_kind=EXCLUDED.unlinked_by_kind, unlinked_by_id=EXCLUDED.unlinked_by_id,
              unlinked_at=clock_timestamp()`,
        values: [spaceId, conversationId, pageId, input.principal.kind, input.principal.id], maxRows: 0 });
      return { removed: removed.length };
    });
  }

  /** Links of one page (for its presence gutter) or of one conversation (for its header). */
  /**
   * `describe` reads more about the links in the same request session, as the reader it found: a page's
   * margin reads its conversations with them (`describePageConversations`).
   */
  async links<Described = never>(input: { requestId: string; spaceId: string; principal: PagePrincipal;
    pageId?: string; conversationId?: string;
    describe?: (tx: DatabaseTransaction, userId: string, links: PageLink[]) => Promise<Described> }):
    Promise<{ links: PageLink[]; described?: Described }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    if (!input.pageId === !input.conversationId) {
      throw new PageControlError("invalid_request", 400, "name exactly one of pageId or conversationId");
    }
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.links", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      if (input.pageId) {
        const access = await this.accessibleTree(tx, spaceId, actor, [], [input.pageId]);
        if (!access.some((row) => row.page_id === input.pageId)) throw new PageControlError("page_not_found", 404);
      }
      if (input.conversationId) {
        await requireChannelCapability(tx, { capability: "message_content_read",
          channelId: bounded(input.conversationId, "conversationId"), spaceId,
          principal: { kind: "user", id: actor.userId },
          error: (failure) => new PageControlError(failure.code, failure.status) });
      }
      const rows = await linkRows(tx, spaceId, input.pageId ?? null, input.conversationId ?? null);
      const pageIds = [...new Set(rows.map((row) => row.page_id))];
      const readable = new Set(input.pageId ? [input.pageId]
        : (await this.accessibleTree(tx, spaceId, actor, [], pageIds)).map((row) => row.page_id));
      // A link grants nothing: only links whose page this reader may open are
      // returned, and for a page listing only conversations the reader may open.
      const visible = new Set(input.pageId ? (await tx.query<QueryResultRow & { channel_id: string }>({
        name: "page_link_conversations_visible_v1",
        text: `SELECT c.channel_id FROM data.channels c WHERE c.space_id=$1 AND c.channel_id = ANY($2::text[])
          AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c",
            principalKindSql: "'user'", principalIdSql: "$3" })}`,
        values: [spaceId, [...new Set(rows.map((row) => row.conversation_id))], actor.userId],
        maxRows: MAX_LINKS,
      })).map((row) => row.channel_id) : rows.map((row) => row.conversation_id));
      const out: PageLink[] = rows
        .filter((row) => readable.has(row.page_id) && visible.has(row.conversation_id))
        .map(linkOf);
      return input.describe ? { links: out, described: await input.describe(tx, actor.userId, out) } : { links: out };
    });
  }

  /**
   * The Agents on each page now, for the page tree and the page itself:
   * every Agent live in a conversation whose current Run read or edited the
   * page (its link was seen after the Instance started), with the section it
   * last touched; and each page's open discussions, newest first. Derived,
   * never stored; only pages and conversations this reader may open are
   * described.
   */
  async agentsOnPages<Described = never>(input: { requestId: string; spaceId: string; principal: PagePrincipal;
    /** Reads more about the open discussions, newest first, in the same read session (as `links` does). */
    describe?: (tx: DatabaseTransaction, userId: string, discussions: string[]) => Promise<Described> }):
    Promise<{ pages: Array<{ pageId: string; agents: PageTreeAgent[]; discussions: string[] }>; described?: Described }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.agents", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      // Only access and each page's head: undetailed rows carry both.
      const tree = await this.accessibleTree(tx, spaceId, actor, []);
      const readable = new Set(tree.map((row) => row.page_id));
      const rows = await tx.query<QueryResultRow & { page_id: string; conversation_id: string; block_id: string;
        last_seen_at: string | Date; source: string }>({
        name: "page_agents_v3",
        text: `SELECT DISTINCT ON (src.page_id, src.conversation_id) src.page_id, src.conversation_id, src.block_id,
            src.last_seen_at, src.source
          FROM (
            SELECT pl.page_id, pl.conversation_id, pl.block_id, pl.last_seen_at, pl.source
              FROM data.page_links pl
              WHERE pl.space_id=$1 AND pl.source IN ('read','edit')
            UNION ALL
            SELECT t.page_id, t.conversation_id, t.block_id, t.created_at AS last_seen_at,
                CASE WHEN t.verb='editing' THEN 'edit' ELSE 'read' END AS source
              FROM data.page_cursor_trail t
              WHERE t.space_id=$1 AND t.actor_kind='agent' AND t.verb IN ('reading','editing')
                AND NOT EXISTS (
                  SELECT 1 FROM data.page_unlinks u
                  WHERE u.space_id=t.space_id AND u.conversation_id=t.conversation_id AND u.page_id=t.page_id
                )
          ) src
          JOIN data.channels c ON c.space_id=$1 AND c.channel_id=src.conversation_id
          WHERE EXISTS (SELECT 1 FROM data.instances i
              JOIN data.runs r ON r.run_id=i.run_id AND r.channel_id=i.channel_id
              WHERE i.channel_id=src.conversation_id AND i.status IN (${LIVE_AGENT_STATUS_SQL})
                AND r.status IN ('running','stopping') AND i.created_at<=src.last_seen_at)
            AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c",
              principalKindSql: "'user'", principalIdSql: "$2" })}
          ORDER BY src.page_id, src.conversation_id,
            CASE WHEN src.source='edit' THEN 0 ELSE 1 END,
            src.last_seen_at DESC
          LIMIT ${MAX_LINKS}`,
        values: [spaceId, actor.userId], maxRows: MAX_LINKS,
      });
      // A discussion is open until its outcome is written into the page; the others wait on nobody.
      const open = await tx.query<QueryResultRow & { page_id: string; conversation_id: string }>({
        name: "page_open_discussions_v1",
        text: `SELECT pl.page_id, pl.conversation_id, max(pl.last_seen_at) AS seen
          FROM data.page_links pl
          JOIN data.channels c ON c.space_id=pl.space_id AND c.channel_id=pl.conversation_id
          WHERE pl.space_id=$1 AND pl.anchor_json IS NOT NULL AND pl.resolved_at IS NULL
            AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c",
              principalKindSql: "'user'", principalIdSql: "$2" })}
          GROUP BY pl.page_id, pl.conversation_id
          ORDER BY seen DESC
          LIMIT ${MAX_LINKS}`,
        values: [spaceId, actor.userId], maxRows: MAX_LINKS,
      });
      const discussionsOf = new Map<string, string[]>();
      for (const row of open.filter((item) => readable.has(item.page_id))) {
        discussionsOf.set(row.page_id, [...(discussionsOf.get(row.page_id) ?? []), row.conversation_id]);
      }
      const visible = rows.filter((row) => readable.has(row.page_id));
      const presence = await loadPageLiveAgents(tx, spaceId, visible.map((row) => row.conversation_id));
      const byPage = new Map<string, PageTreeAgent[]>();
      for (const row of visible) {
        const seenAt = Date.parse(iso(row.last_seen_at));
        for (const { connectedAt, ...agent } of presence.get(row.conversation_id) ?? []) {
          // An earlier Run in the same conversation may have read the page.
          if (Date.parse(connectedAt) > seenAt) continue;
          const agents = byPage.get(row.page_id) ?? [];
          agents.push({ ...agent, conversationId: row.conversation_id,
            activity: row.source === "edit" ? "editing" : "viewing", blockId: row.block_id });
          byPage.set(row.page_id, agents);
        }
      }
      // The section an Agent is in, by its heading, read from the page's head.
      const sectioned = tree.filter((row) => byPage.get(row.page_id)?.some((agent) => agent.blockId));
      if (sectioned.length > 0) {
        const heads = await tx.query<QueryResultRow & { page_id: string; body: string | null }>({
          name: "page_agent_sections_v1",
          text: `SELECT r.page_id, r.body FROM data.page_revisions r
            JOIN unnest($2::text[], $3::bigint[]) AS head(page_id, revision)
              ON r.page_id=head.page_id AND r.revision=head.revision
            WHERE r.space_id=$1`,
          values: [spaceId, sectioned.map((row) => row.page_id), sectioned.map((row) => String(row.head_revision))],
          maxRows: sectioned.length,
        });
        for (const head of heads) {
          // Readers see the canonical form, and stored heads almost always are;
          // a whole page is put in that form only when a section is missing.
          const sections = (body: string) => new Map(pageBlocks(body).map((block) => [block.id, block.title]));
          const agents = byPage.get(head.page_id) ?? [];
          let titles = sections(head.body ?? "");
          if (agents.some((agent) => agent.blockId && !titles.has(agent.blockId))) {
            titles = sections(canonicalPageMarkdown(head.body ?? ""));
          }
          for (const agent of agents) {
            const section = agent.blockId ? titles.get(agent.blockId) : undefined;
            if (section) agent.section = section;
          }
        }
      }
      const pageIds = new Set([...byPage.keys(), ...discussionsOf.keys()]);
      const pages = [...pageIds].map((pageId) => ({ pageId, agents: byPage.get(pageId) ?? [],
        discussions: discussionsOf.get(pageId) ?? [] }));
      return input.describe ? { pages, described: await input.describe(tx, actor.userId,
        [...new Set(pages.flatMap((page) => page.discussions))]) } : { pages };
    });
  }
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
const MAX_GUEST_EMAILS_PER_REQUEST = 20;
/** The addresses one page is shared with: the Share panel lists them all. */
const MAX_PAGE_GUESTS = 500;

/** Who changes who reads a page: a Space owner or admin, and only as a person. */
function requireSharer(actor: Actor): void {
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

function mapPublicChildMeta(
  children: readonly {
    page_id: string;
    public_id: string | null;
    public_slug: string | null;
    version: string | number;
    head_revision: string | number;
  }[],
) {
  return children.map((child) => ({
    pageId: child.page_id,
    publicId: child.public_id ?? null,
    publicSlug: child.public_slug ?? null,
    version: Number(child.version),
    headRevision: Number(child.head_revision),
  }));
}

type PublicTargetRow = QueryResultRow & {
  page_id: string;
  title: string | null;
  has_mirrored_body: boolean;
  head_revision: string | number;
  version: string | number;
  storage_mode: "legacy" | "blocks" | null;
  updated_at: Date | string;
  public_id: string | null;
  public_slug: string | null;
  public_history_enabled: boolean | null;
  space_name: string;
  open_to_join: boolean | null;
  body?: string | null;
  rev_revision?: string | number;
  rev_kind?: RevisionRow["kind"];
  rev_authors_json?: PageAuthor[] | string | null;
  rev_conversation_ids?: string[] | null;
  rev_based_on_revision?: string | number | null;
  rev_created_at?: Date | string;
};

/**
 * Loads a single page only when it is published and every ancestor up to root (within `MAX_DEPTH`)
 * is `access_mode = 'open'`. Fails closed (returns `undefined`) on unpublished, restricted, missing,
 * or cyclic chains.
 */
async function loadPublicTargetRow(
  tx: DatabaseTransaction,
  spaceId: string,
  pageId: string,
  includeBody: boolean,
): Promise<PublicTargetRow | undefined> {
  const rows = await tx.query<PublicTargetRow>({
    name: includeBody ? "page_public_read_target_v2" : "page_public_head_target_v2",
    text: `WITH RECURSIVE chain AS (
        SELECT p.page_id, p.parent_page_id, p.access_mode, p.published_at, 0 AS depth
        FROM data.pages p
        WHERE p.space_id=$1 AND p.page_id=$2
        UNION ALL
        SELECT parent.page_id, parent.parent_page_id, parent.access_mode, parent.published_at, c.depth + 1
        FROM data.pages parent
        JOIN chain c ON parent.space_id=$1 AND parent.page_id=c.parent_page_id
        WHERE c.depth <= ${MAX_DEPTH}
      ),
      gate AS (
        SELECT
          BOOL_AND(access_mode <> 'restricted') AS all_open,
          MAX(depth) <= ${MAX_DEPTH} AS within_depth
        FROM chain
      )
      SELECT p.page_id, data.page_title(r.body) AS title,
        COALESCE(r.body <> '', false) AS has_mirrored_body,
        p.head_revision, p.version, p.storage_mode, p.updated_at, p.public_id, p.public_slug,
        p.public_history_enabled,
        s.name AS space_name,
        (s.metadata_json->>'openParticipation')::boolean AS open_to_join${includeBody ? `,
        r.body, r.revision AS rev_revision, r.kind AS rev_kind,
        r.authors_json AS rev_authors_json, r.conversation_ids AS rev_conversation_ids,
        r.based_on_revision AS rev_based_on_revision, r.created_at AS rev_created_at` : ""}
      FROM data.pages p
      JOIN gate g ON g.all_open AND g.within_depth
      JOIN data.spaces s ON s.space_id=p.space_id
      JOIN data.page_revisions r
        ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision
      WHERE p.space_id=$1 AND p.page_id=$2 AND p.published_at IS NOT NULL
      LIMIT 1`,
    values: [spaceId, pageId], maxRows: 1,
  });
  return rows[0];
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
  const missingTitles = rows
    .filter((row) => row.storage_mode === "blocks" && !row.title && !row.has_mirrored_body)
    .map((row) => row.page_id);
  if (missingTitles.length > 0) {
    const bodies = await assemblePageHeadBodies(tx, spaceId, missingTitles);
    for (const row of rows) {
      if (row.storage_mode === "blocks" && !row.title) {
        const body = bodies.get(row.page_id);
        if (body !== undefined) row.title = pageTitleLine(body)?.title ?? null;
      }
    }
  }
  for (const row of rows) {
    if (row.title !== null && row.title !== undefined) {
      row.title = sanitizePageTitle(row.title);
    }
  }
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
async function readerPage(tx: DatabaseTransaction, spaceId: string, pageId: string, rows: readonly ReaderRow[],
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

function validAuthor(value: PageAuthor): PageAuthor {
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

function dedupeAuthors(authors: PageAuthor[]): PageAuthor[] {
  const seen = new Set<string>();
  return authors.filter((author) => {
    const key = `${author.kind}:${author.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 64);
}
