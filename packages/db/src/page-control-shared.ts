import { storedIso as iso } from "./stored-values.js";
import type { QueryResultRow } from "pg";
import { PAGE_BODY_SAFETY_MAX_BYTES, PAGE_BODY_SAFETY_MAX_MIB, PAGE_BRIEFING_MAX_DAYS, pageBlocks, pagePositionBetween as positionBetween, PagePositionError, pageTitleLine, sanitizePageTitle, utf8ByteLength } from "@xmatrix/protocol";
import { readBlockPageTitlesAtRevisions, resolvePageHeadBody, type StoredPageBlock } from "./page-block-storage.js";
import type { RawOpenBundleTreeRow } from "./page-bundle-batch-read.js";
import { spaceBilling } from "@xmatrix/billing";
import { readsOnly } from "./space-roles.js";
import { requireRow } from "./control-error.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import type { DatabasePlacementContext } from "./context.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { requireChannelCapability } from "./channel-capability-policy.js";
import { requireAgentChannelAccess, type AgentChannelRunProof } from "./agent-channel-access.js";
import { PostgresPublicShareRouteDirectory, type PublicShareRoute } from "./public-share-routes.js";
import type { PageAuthor, PageLink, PageLinkAnchor, PageResultKind, PageRevision, PageSearchHit, PageSummary, PublicPage } from "@xmatrix/protocol";
import { inActiveSpace, readInActiveSpace } from "./active-space.js";
import { compact, nullIso, optTrimmed } from "./row-codec.js";

/**
 * Pages (docs/design/pages-and-conversations.md): the Space's hierarchy of
 * markdown documents describing the current state. Access is governed by the
 * nearest restricted ancestor-or-self; an Agent Run acts with its owner's page
 * access while live in this Space.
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
export const PAGE_SEARCH_RESULT_LIMIT = 80;
const PAGE_SEARCH_MAX_TERMS = 8;
const PAGE_SEARCH_SNIPPET_CHARS = 160;
export const MAX_GIT_REVISIONS = 5_000;
export const MAX_DEPTH = 64;
export const MAX_HISTORY = 200;
export const BLOCK_UPDATE_REVISIONS = 30;
export const MAX_BLAME_CONVERSATIONS = 200;
export const SUGGESTION_WAIT_DAYS = 14;
export const MAX_WAITING_SUGGESTIONS = 20;
export const RECENT_CHANGES = 3;
export const MAX_RECENT_CHANGES = 10;
export const RECENT_CHANGE_SPARES = 4;
export const OVERVIEW_DAYS = 7;
export const BRIEFING_ATTEMPTS = 2;
export const MAX_BRIEFING_PAGES = 200;
export const MAX_OVERVIEW_RESULTS = 500;
export const MAX_LINKS = 500;
export const CO_WRITING_WAKE_ENDED_DAYS = 7;
export const MAX_CONVERSATION_PAGES = 20;
export const MAX_PAGE_EDIT_MESSAGES = 100;
export const MAX_PAGE_EDIT_REVISIONS = 2000;
export const MAX_GUEST_EMAILS_PER_REQUEST = 20;
export const MAX_PAGE_GUESTS = 500;
export const UNNAMED_PAGE = "Untitled";

const BLOCK = /^[\p{L}\p{N}_-]{1,200}$/u;

export interface PageBriefingChange {
  pageId: string; path: string[]; summary: string | null;
  fromRevision: number; revision: number; at: string; before: string; after: string;
}

export interface PageBriefingStanding { path: string[]; summary: string }

export type PageBriefingSpan = Pick<PageBriefingChange, "pageId" | "fromRevision" | "revision" | "at"> & { title: string };

export interface PageBriefingReader { spaceId: string; userId: string; timeZone: string }

export function briefingStretch(input: { from: string; to: string }): { from: string; to: string } {
  const from = Date.parse(input.from), to = Date.parse(input.to);
  if (!Number.isFinite(from) || !Number.isFinite(to) || !(from < to) || to - from > (PAGE_BRIEFING_MAX_DAYS + 1) * 86_400_000) {
    throw new PageControlError("invalid_request", 400, "the stretch of time is invalid");
  }
  return { from: new Date(from).toISOString(), to: new Date(to).toISOString() };
}

type BriefingSpanRow = QueryResultRow & { page_id: string; first: string; last: string; at: Date | string };

export function briefingSpanRows(
  tx: DatabaseTransaction,
  spaceId: string,
  pageIds: readonly string[],
  stretch: { from: string; to: string },
): Promise<readonly BriefingSpanRow[]> {
  return tx.query<BriefingSpanRow>({
    name: "page_briefing_spans_v1",
    text: `SELECT page_id, min(revision)::text AS first, max(revision)::text AS last, max(created_at) AS at
      FROM data.page_revisions
      WHERE space_id=$1 AND page_id=ANY($2::text[]) AND created_at >= $3 AND created_at < $4
        AND created_at > now() - make_interval(days => $5)
      GROUP BY page_id ORDER BY max(created_at) DESC, page_id LIMIT ${MAX_BRIEFING_PAGES}`,
    values: [spaceId, [...pageIds], stretch.from, stretch.to, PAGE_BRIEFING_MAX_DAYS + 1],
    maxRows: MAX_BRIEFING_PAGES,
  });
}

export async function dueBriefingReaders(
  database: AuthorityDatabase,
  input: { requestId: string; shardId: string; limit: number },
): Promise<PageBriefingReader[]> {
  const limit = Math.max(1, Math.min(100, Math.trunc(input.limit)));
  return database.transaction(
    { requestId: bounded(input.requestId, "requestId"), operation: "page.briefing.due", statement: "single_read" },
    async (tx) => (await tx.query<QueryResultRow & { space_id: string; user_id: string; time_zone: string }>({
      name: "page_briefing_due_v1",
      text: `SELECT r.space_id,r.user_id,r.time_zone FROM data.page_briefing_readers r
        JOIN control.space_placement p ON p.space_id=r.space_id
        WHERE r.due_at <= now() AND p.state='active' AND p.target_shard_id IS NULL AND p.shard_id=$1
        ORDER BY r.due_at,r.space_id,r.user_id LIMIT $2`,
      values: [input.shardId, limit],
      maxRows: limit,
    })).map((row) => ({ spaceId: row.space_id, userId: row.user_id, timeZone: row.time_zone })),
  );
}

export function briefingHash(hash: string): string {
  if (!/^[0-9a-f]{64}$/u.test(hash)) throw new PageControlError("invalid_request", 400, "sourceHash is invalid");
  return hash;
}

export function bounded(value: unknown, field: string, max = 300): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new PageControlError("invalid_request", 400, `${field} is invalid`);
  }
  return value;
}

export function boundedTrimmed(value: unknown, field: string, max = 300): string {
  return bounded(value, field, max).trim();
}

export function positiveInt(value: unknown, field: string, message = `${field} is invalid`): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    throw new PageControlError("invalid_request", 400, message);
  }
  return value;
}

export function normalizeSummaryText(raw: unknown, errorMessage: string): string {
  const text = typeof raw === "string" ? raw.replace(/\s+/gu, " ").trim() : "";
  if (!text || [...text].length > 240) throw new PageControlError("invalid_request", 400, errorMessage);
  return text;
}

export function pageTitle(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || [...value.trim()].length > 200) {
    throw new PageControlError("invalid_page_title", 400, "A page title is 1-200 characters");
  }
  const sanitized = sanitizePageTitle(value);
  if (!sanitized) throw new PageControlError("invalid_page_title", 400, "A page title must contain text, not only images");
  return sanitized;
}

export function resolvedPageTitle(raw: string | null | undefined): string {
  return sanitizePageTitle(raw) ?? UNNAMED_PAGE;
}

function withName(body: string, name: string, line = pageTitleLine(body)): string {
  const heading = `# ${pageTitle(name)}`;
  if (line && (sanitizePageTitle(line.title) !== null || !line.title.trim())) {
    return `${body.slice(0, line.start)}${heading}${line.end < body.length ? body.slice(line.end) : "\n"}`;
  }
  return body.trim() ? `${heading}\n\n${body.replace(/^\s*\n/u, "")}` : `${heading}\n`;
}

export function namedPageBody(body: string, name: string): string {
  const line = pageTitleLine(body);
  return sanitizePageTitle(line?.title) ? body : withName(body, name, line);
}

export function renamedPageBody(body: string, name: string): string {
  return withName(body, name);
}

export const HEAD_REVISION = `LEFT JOIN data.page_revisions r
  ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision`;

/** Conditional detail column projections shared by `accessibleTree` and open-bundle gate queries. */
export function detailedPageColumnsSql(conditionSql: string): string {
  const col = (expr: string, alias: string) => `CASE WHEN ${conditionSql} THEN ${expr} END AS ${alias}`;
  return [
    col("data.page_title(r.body)", "title"),
    col("COALESCE(r.body <> '', false)", "has_mirrored_body"),
    col("p.position", "position"),
    col("p.updated_at", "updated_at"),
    col("p.version", "version"),
    col("p.published_at", "published_at"),
    col("p.public_id", "public_id"),
    col("p.public_slug", "public_slug"),
    col("p.public_history_enabled", "public_history_enabled"),
    col("p.summary", "summary"),
    col("p.summary_revision", "summary_revision"),
    col("p.summary_at", "summary_at"),
  ].join(", ");
}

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
  return `${start > 0 ? "…" : ""}${text.slice(start, end).replace(/\s+/g, " ").trim()}${end < text.length ? "…" : ""}`;
}

export function pageSearchTerms(query: string): string[] {
  return [...new Set(query.toLocaleLowerCase().split(/\s+/u).filter(Boolean))].slice(0, PAGE_SEARCH_MAX_TERMS);
}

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
  return best ? hit(best.at, best.length) : { pageId, title, blockId: "", blockTitle: "", field: "title", snippet: title };
}

export function blockId(value: unknown): string {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string" || !BLOCK.test(value)) {
    throw new PageControlError("invalid_block_id", 400, "A block id is a heading slug");
  }
  return value;
}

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
  return {
    linkId: row.link_id, conversationId: row.conversation_id, pageId: row.page_id,
    blockId: row.block_id, source: row.source, createdAt: iso(row.created_at),
    lastSeenAt: iso(row.last_seen_at), anchor: row.anchor_json ?? null, resolvedAt: nullIso(row.resolved_at),
  };
}

export function linkRows(tx: DatabaseTransaction, spaceId: string, pageId: string | null, conversationId: string | null) {
  return tx.query<LinkRow>({
    name: "page_links_list_v2",
    text: `SELECT ${LINK_COLUMNS}
      FROM data.page_links WHERE space_id=$1
        AND ($2::text IS NULL OR page_id=$2) AND ($3::text IS NULL OR conversation_id=$3)
      ORDER BY last_seen_at DESC, link_id LIMIT ${MAX_LINKS}`,
    values: [spaceId, pageId, conversationId],
    maxRows: MAX_LINKS,
  });
}

export async function readPageEditWindow(tx: DatabaseTransaction, spaceId: string, conversationId: string) {
  const [row] = await tx.query<QueryResultRow & { content_revision: string | number; edited_ids: string[] }>({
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

export function linkAnchor(value: PageLinkAnchor): PageLinkAnchor {
  const quote = typeof value?.quote === "string" ? value.quote.trim().slice(0, 1000) : "";
  const isObj = (entry: unknown) => entry !== null && typeof entry === "object" && !Array.isArray(entry);
  if (!quote || !isObj(value.from) || !isObj(value.to)) {
    throw new PageControlError("invalid_request", 400, "an anchor is a quote with from and to positions");
  }
  const r = value.range;
  const range = r && Number.isSafeInteger(r.start) && Number.isSafeInteger(r.end) && r.start >= 0 && r.end > r.start
    ? { start: r.start, end: r.end } : undefined;
  const anchor: PageLinkAnchor = { quote, from: value.from, to: value.to, ...(range ? { range } : {}) };
  if (JSON.stringify(anchor).length > 4000) throw new PageControlError("invalid_request", 400, "the anchor is too large");
  return anchor;
}

export function revisionOf(row: RevisionRow): PageRevision {
  return compact({
    revision: Number(row.revision),
    kind: row.kind,
    authors: Array.isArray(row.authors_json) ? row.authors_json : [],
    conversationIds: row.conversation_ids ?? [],
    basedOnRevision: row.based_on_revision === null ? null : Number(row.based_on_revision),
    createdAt: iso(row.created_at),
    result: row.result_kind && row.result_text ? { kind: row.result_kind, text: row.result_text } : undefined,
  });
}

export interface PageActor {
  userId: string;
  role: "owner" | "admin" | "member" | "viewer" | "participant";
  author: PageAuthor;
  isAgent: boolean;
}

export type Actor = PageActor;

export interface CoWritingInput {
  requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; conversationId: string;
}

export interface PageCommit {
  page: PageSummary;
  revision: PageRevision;
  editedBlocks?: ReadonlyArray<{ blockId: string; entityVersion: number; contentHash: string; body: string }>;
  storageMode?: "legacy" | "blocks";
  activeBlocks?: readonly StoredPageBlock[];
  reanchoredCommentCount?: number;
}

interface AccessView { canRead: boolean; canEdit: boolean }

export async function pageActor(
  tx: DatabaseTransaction,
  spaceId: string,
  principal: PagePrincipal,
  write: boolean,
): Promise<PageActor> {
  let userId = principal.id;
  if (principal.kind === "agent") {
    if (principal.runProof) {
      const run = requireRow(
        await tx.query<QueryResultRow & { owner_user_id: string; channel_id: string; metadata_json: Record<string, unknown> | null }>({
          name: "page_agent_run_v2",
          text: "SELECT owner_user_id, channel_id, metadata_json FROM data.runs WHERE run_id=$1 LIMIT 1",
          values: [bounded(principal.runProof.runId, "runId")],
          maxRows: 1,
        }),
        () => new PageControlError("agent_run_forbidden", 403),
      );
      await requireAgentChannelAccess(tx, {
        spaceId, channelId: run.channel_id, agentId: principal.id,
        runProof: principal.runProof, capability: write ? "message_active_command" : "content_history_read",
      });
      userId = run.owner_user_id;
    } else if (principal.ownerUserId) {
      userId = bounded(principal.ownerUserId, "ownerUserId");
    } else {
      throw new PageControlError("agent_run_forbidden", 403);
    }
  }
  const member = requireRow(
    await tx.query<QueryResultRow & { role: Actor["role"] }>({
      name: "page_actor_member_v1",
      text: "SELECT role FROM data.space_members WHERE space_id=$1 AND user_id=$2 LIMIT 1",
      values: [spaceId, userId],
      maxRows: 1,
    }),
    () => new PageControlError("space_not_found", 404),
  );
  const label = (principal.label ?? principal.id).slice(0, 200);
  const harness = principal.kind === "agent" ? optTrimmed(principal.harness)?.slice(0, 64) : undefined;
  return {
    userId, role: member.role, isAgent: principal.kind === "agent",
    author: principal.kind === "agent"
      ? compact({ kind: "agent" as const, id: principal.id, label, ownerUserId: userId, harness })
      : principal.system
        ? { kind: "user", id: bounded(principal.authorId ?? "system:xmatrix", "authorId"), label, ownerUserId: userId, system: true }
        : compact({ kind: "user" as const, id: principal.id, label, application: principal.application }),
  };
}

export type TreeRow = PageRow & AccessView & { governance: boolean; openToAll: boolean };

type TreeDetail = "all" | readonly string[];

export async function accessibleTree(
  tx: DatabaseTransaction,
  spaceId: string,
  actor: Actor,
  detail: TreeDetail = "all",
  chainIds?: readonly string[],
): Promise<TreeRow[]> {
  if (chainIds?.length === 0) return [];
  const rows = await tx.query<PageRow & { actor_access: "read" | "edit" | null; is_governance: boolean }>({
    name: chainIds ? "page_chain_access_v6" : "page_tree_access_v7",
    text: `${chainIds ? `WITH RECURSIVE chain AS (
        SELECT page.page_id,page.parent_page_id FROM data.pages page
        WHERE page.space_id=$1 AND page.page_id=ANY($4::text[])
        UNION
        SELECT parent.page_id,parent.parent_page_id FROM chain
        JOIN data.pages parent ON parent.space_id=$1 AND parent.page_id=chain.parent_page_id
      ) ` : ""}SELECT p.page_id,p.parent_page_id,p.access_mode,p.head_revision,p.agent_suggest_only,p.storage_mode,
        ${detailedPageColumnsSql("$3::text[] IS NULL OR p.page_id=ANY($3::text[])")},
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
  const memo = new Map<string, AccessView & { openToAll: boolean }>();
  const resolve = (pageId: string, depth = 0): AccessView & { openToAll: boolean } => {
    const cached = memo.get(pageId);
    if (cached) return cached;
    const row = byId.get(pageId);
    let view: AccessView & { openToAll: boolean };
    if (!row || depth > MAX_DEPTH) view = { canRead: false, canEdit: false, openToAll: false };
    else if (row.access_mode === "restricted") {
      const own = row.actor_access ?? undefined;
      view = { canRead: admin || own !== undefined, canEdit: admin || own === "edit", openToAll: false };
    } else if (row.parent_page_id) view = resolve(row.parent_page_id, depth + 1);
    else view = { canRead: true, canEdit: !readsOnly(actor.role), openToAll: true };
    memo.set(pageId, view);
    return view;
  };
  const readable: TreeRow[] = rows.map(({ actor_access: _access, is_governance: governance, ...row }) => {
    const view = resolve(row.page_id);
    return { ...(row as PageRow), ...view, governance, canEdit: view.canEdit && (admin || !governance) };
  }).filter((row) => row.canRead);
  await resolveTreeTitles(tx, spaceId, readable, detail);
  return readable;
}

async function resolveTreeTitles(tx: DatabaseTransaction, spaceId: string, rows: readonly ReaderRow[], detail: TreeDetail) {
  const detailSet = detail === "all" ? null : new Set(detail);
  const missing = rows.filter((row) => row.storage_mode === "blocks" && !row.title && !row.has_mirrored_body
    && (!detailSet || detailSet.has(row.page_id)));
  const titles = await readBlockPageTitlesAtRevisions(tx, spaceId, missing);
  for (const row of rows) row.title = sanitizePageTitle(titles.get(row.page_id) ?? row.title);
}

export interface PageRepositoryOptions {
  creditsWaivedSpaceId?: string;
  isBlockStorageEnabled?: (spaceId: string) => boolean;
  mirrorPageRevisions?: boolean;
  onBlockUpgradeFallback?: (event: { spaceId: string; pageId: string; headRevision: number; reason: string }) => void;
  decodeMessageBody?: (row: { payloadBundleBase64: string | null; legacyBody: string | null }) => string | null;
}

export function openToEveryMember(
  rows: ReadonlyArray<Pick<PageRow, "page_id" | "parent_page_id" | "access_mode">>,
  pageId: string,
): boolean {
  const byId = new Map(rows.map((row) => [row.page_id, row]));
  for (let current = byId.get(pageId), depth = 0; current; depth++) {
    if (current.access_mode === "restricted" || depth > MAX_DEPTH) return false;
    current = current.parent_page_id ? byId.get(current.parent_page_id) : undefined;
  }
  return byId.has(pageId);
}

export function requireSharer(actor: Actor): void {
  if (actor.isAgent || (actor.role !== "owner" && actor.role !== "admin")) {
    throw new PageControlError("page_sharing_admin_only", 403, "Only Space owners and admins change who reads a page");
  }
}

export function guestEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length >= 3 && email.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) ? email : null;
}

type ReaderRow = Pick<PageRow, "page_id" | "parent_page_id" | "title" | "access_mode" | "head_revision" | "storage_mode" | "has_mirrored_body" | "updated_at" |
  "published_at" | "public_id" | "public_slug" | "public_history_enabled">;

export async function readerTree(tx: DatabaseTransaction, spaceId: string): Promise<readonly ReaderRow[]> {
  const rows = await tx.query<QueryResultRow & ReaderRow>({
    name: "page_reader_tree_v5",
    text: `SELECT p.page_id,p.parent_page_id,data.page_title(r.body) AS title,
        COALESCE(r.body <> '', false) AS has_mirrored_body,
        p.access_mode,p.head_revision,p.storage_mode,p.updated_at,p.published_at,p.public_id,p.public_slug,
        p.public_history_enabled
      FROM data.pages p ${HEAD_REVISION}
      WHERE p.space_id=$1 ORDER BY p.position, p.page_id LIMIT ${MAX_PAGES + 1}`,
    values: [spaceId],
    maxRows: MAX_PAGES + 1,
  });
  await resolveTreeTitles(tx, spaceId, rows, "all");
  return rows;
}

export function isPublic(rows: readonly ReaderRow[], pageId: string): boolean {
  const row = rows.find((item) => item.page_id === pageId);
  return row !== undefined && row.published_at !== null && openToEveryMember(rows, pageId);
}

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

export async function readerPage(
  tx: DatabaseTransaction,
  spaceId: string,
  pageId: string,
  rows: readonly ReaderRow[],
  visible: (pageId: string) => boolean,
): Promise<PublicPage> {
  const row = rows.find((item) => item.page_id === pageId);
  if (!row) throw new PageControlError("page_not_found", 404);
  const revision = requireRow(
    await tx.query<RevisionRow>({
      name: "page_public_revision_v1",
      text: `SELECT revision,kind,body,authors_json,conversation_ids,based_on_revision,created_at
        FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 AND revision=$3`,
      values: [spaceId, pageId, Number(row.head_revision)],
      maxRows: 1,
    }),
    () => new PageControlError("page_not_found", 404),
  );
  const [space] = await tx.query<QueryResultRow & { name: string; open_to_join: boolean | null }>({
    name: "page_public_space_v2",
    text: "SELECT name, (metadata_json->>'openParticipation')::boolean AS open_to_join FROM data.spaces WHERE space_id=$1",
    values: [spaceId],
    maxRows: 1,
  });
  const body = await resolvePageHeadBody(tx, spaceId, pageId, row.storage_mode, revision.body);
  return {
    spaceId, spaceName: space?.name ?? "", pageId,
    publicId: row.public_id ?? null,
    publicSlug: row.public_slug ?? null,
    publicHistoryEnabled: isPublic(rows, pageId) && row.public_history_enabled === true,
    title: resolvedPageTitle(row.title ?? pageTitleLine(body)?.title), body,
    headRevision: Number(row.head_revision), updatedAt: iso(row.updated_at),
    authors: revisionOf(revision).authors.map((author) => ({ kind: author.kind, label: author.label })),
    children: rows.filter((child) => child.parent_page_id === pageId && visible(child.page_id)).map((child) => ({
      pageId: child.page_id, title: child.title ?? UNNAMED_PAGE,
      publicId: child.public_id ?? null, publicSlug: child.public_slug ?? null,
    })),
    openToJoin: space?.open_to_join === true,
  };
}

export function validAuthor(value: PageAuthor): PageAuthor {
  if (!value || (value.kind !== "user" && value.kind !== "agent") || typeof value.id !== "string" ||
      !value.id || value.id.length > 300 || typeof value.label !== "string") {
    throw new PageControlError("invalid_request", 400, "coAuthors are invalid");
  }
  return compact({
    kind: value.kind, id: value.id, label: value.label.slice(0, 200),
    ownerUserId: typeof value.ownerUserId === "string" ? value.ownerUserId : undefined,
    harness: optTrimmed(value.harness)?.slice(0, 64),
    system: value.system === true ? (true as const) : undefined,
  });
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

interface SpaceActorOptions {
  writeActor?: boolean;
  humanOnlyError?: string;
  adminOnlyError?: string;
  sharerOnly?: boolean;
  structureOnly?: boolean;
}

export class PostgresPageRepositoryCore {
  protected readonly publicShareRoutes: PostgresPublicShareRouteDirectory;

  constructor(protected readonly database: AuthorityDatabase, protected readonly options: PageRepositoryOptions = {}) {
    if (database.cacheMode !== "disabled") throw new PageControlError("cached_authority_forbidden", 500);
    this.publicShareRoutes = new PostgresPublicShareRouteDirectory(database);
  }

  protected async resolvePageRouteOrThrow(requestId: string, operation: string, publicId: string): Promise<PublicShareRoute> {
    const route = await this.publicShareRoutes.resolve({ requestId, operation }, "page", publicId);
    if (!route) throw new PageControlError("page_not_found", 404);
    return route;
  }

  protected async ensurePagePublicId(requestId: string, spaceId: string, pageId: string, existing?: string | null): Promise<string> {
    const minted = await this.publicShareRoutes.ensureRoute(
      { requestId, operation: "page.public_route.ensure" },
      { kind: "page", spaceId, targetId: pageId, preferredPublicId: existing },
    );
    if (existing === minted) return minted;
    const saved = await this.inSpace(requestId, "page.public_id.persist", spaceId, async (tx) => (await tx.query<QueryResultRow & { public_id: string | null }>({
      name: "page_public_id_persist_v1",
      text: `UPDATE data.pages SET public_id = COALESCE(public_id, $3)
        WHERE space_id = $1 AND page_id = $2 RETURNING public_id`,
      values: [spaceId, pageId, minted],
      maxRows: 1,
    }))[0]?.public_id ?? null);
    await this.publicShareRoutes.reconcilePersistedRoutes(
      { requestId, operation: "page.public_route" },
      { kind: "page", spaceId, minted: new Map([[pageId, minted]]), persisted: saved ? new Map([[pageId, saved]]) : new Map() },
    );
    if (!saved) throw new PageControlError("page_not_found", 404);
    return saved;
  }

  protected async backfillPublicIds<T extends { pageId: string; publicId?: string | null }>(
    requestId: string,
    spaceId: string,
    items: readonly T[],
    bestEffort = true,
  ): Promise<Map<string, string>> {
    const missing = items.filter((item) => !item.publicId).map((item) => item.pageId);
    if (missing.length === 0) return new Map();
    const run = async () => {
      const minted = await this.ensurePagePublicIds(requestId, spaceId, missing);
      for (const item of items) {
        if (!item.publicId) {
          const assigned = minted.get(item.pageId);
          if (assigned) item.publicId = assigned;
        }
      }
      return minted;
    };
    return bestEffort ? run().catch(() => new Map<string, string>()) : run();
  }

  protected async backfillSinglePublicId(
    requestId: string,
    spaceId: string,
    pageId: string,
    current: string | null | undefined,
    bestEffort = true,
  ): Promise<string | null> {
    if (current || (bestEffort && typeof this.database?.transaction !== "function")) return current ?? null;
    return bestEffort
      ? this.ensurePagePublicId(requestId, spaceId, pageId).catch(() => null)
      : this.ensurePagePublicId(requestId, spaceId, pageId);
  }

  protected isBlocksEnabled(spaceId: string): boolean {
    return this.options.isBlockStorageEnabled?.(spaceId) === true;
  }

  protected mirrorRevisions(): boolean {
    return this.options.mirrorPageRevisions !== false;
  }

  protected async chargeRevision(tx: DatabaseTransaction, spaceId: string, actor: Actor, now: string): Promise<void> {
    const rejection = await spaceBilling.durableWrite(tx, {
      spaceId, now, kind: "page_revision",
      author: actor.isAgent ? "agent" : "person", creditsWaived: spaceId === this.options.creditsWaivedSpaceId,
      ownerUserId: actor.userId, authorName: actor.isAgent ? actor.author.label : "",
    });
    if (rejection) throw new PageControlError(rejection.code, rejection.status, rejection.message, rejection.details);
  }

  protected inSpace<T>(requestId: string, operation: string, spaceId: string,
    callback: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
    return inActiveSpace(this.database, { requestId, operation, spaceId }, PageControlError, callback);
  }

  protected readInSpace<T>(requestId: string, operation: string, spaceId: string,
    callback: (tx: DatabaseTransaction) => Promise<T>, resolvedPlacement?: DatabasePlacementContext): Promise<T> {
    return readInActiveSpace(this.database, { requestId, operation, spaceId, resolvedPlacement }, PageControlError, callback);
  }

  protected withSpaceActor<T>(
    input: { requestId: string; spaceId: string; principal: PagePrincipal },
    operation: string,
    mode: "read" | "write",
    callback: (tx: DatabaseTransaction, ctx: { requestId: string; spaceId: string; actor: Actor }) => Promise<T>,
    opts: SpaceActorOptions = {},
  ): Promise<T> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    if (opts.humanOnlyError && input.principal.kind !== "user") {
      throw new PageControlError(opts.humanOnlyError, 403);
    }
    const runner = mode === "write" ? this.inSpace.bind(this) : this.readInSpace.bind(this);
    return runner(requestId, operation, spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, opts.writeActor ?? (mode === "write"));
      if (opts.structureOnly) this.requireStructure(actor);
      if (opts.sharerOnly) requireSharer(actor);
      if (opts.adminOnlyError && actor.role !== "owner" && actor.role !== "admin") {
        throw new PageControlError(opts.adminOnlyError, 403);
      }
      return callback(tx, { requestId, spaceId, actor });
    });
  }

  protected withPageScope<T>(
    input: PageScopeInput,
    operation: string,
    mode: "read" | "write",
    need: "read" | "edit",
    callback: (tx: DatabaseTransaction, ctx: { requestId: string; spaceId: string; pageId: string; actor: Actor; row: TreeRow }) => Promise<T>,
    opts: SpaceActorOptions = {},
  ): Promise<T> {
    const pageId = bounded(input.pageId, "pageId");
    return this.withSpaceActor(input, operation, mode, async (tx, ctx) => {
      const row = await this.page(tx, ctx.spaceId, ctx.actor, pageId, need);
      return callback(tx, { ...ctx, pageId, row });
    }, opts);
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
    const persisted = await this.inSpace(requestId, "page.public_id.persist_batch", spaceId, (tx) =>
      tx.query<QueryResultRow & { page_id: string; public_id: string | null }>({
        name: "page_public_id_persist_batch_v1",
        text: `UPDATE data.pages AS p SET public_id = COALESCE(p.public_id, v.public_id)
          FROM unnest($2::text[], $3::text[]) AS v(page_id, public_id)
          WHERE p.space_id = $1 AND p.page_id = v.page_id
          RETURNING p.page_id, p.public_id`,
        values: [spaceId, entries.map(([id]) => id), entries.map(([, publicId]) => publicId)],
        maxRows: entries.length,
      }));
    const out = new Map<string, string>();
    for (const row of persisted) if (row.public_id) out.set(row.page_id, row.public_id);
    await this.publicShareRoutes.reconcilePersistedRoutes(
      { requestId, operation: "page.public_route" },
      { kind: "page", spaceId, minted: ensured, persisted: out },
    );
    return out;
  }

  protected summary(row: TreeRow): PageSummary {
    return {
      pageId: row.page_id, parentPageId: row.parent_page_id, title: resolvedPageTitle(row.title), position: row.position,
      accessMode: row.access_mode, headRevision: Number(row.head_revision),
      agentSuggestOnly: row.agent_suggest_only, canEdit: row.canEdit, updatedAt: iso(row.updated_at),
      publishedAt: row.published_at !== null && row.openToAll ? iso(row.published_at) : null,
      publicId: row.public_id ?? null, publicSlug: row.public_slug ?? null,
      publicHistoryEnabled: row.published_at !== null && row.openToAll && row.public_history_enabled === true,
      governance: row.governance,
      summary: row.summary && row.summary_revision && row.summary_at
        ? { text: row.summary, revision: Number(row.summary_revision), at: iso(row.summary_at) } : null,
    };
  }

  protected async implicitLink(
    tx: DatabaseTransaction,
    spaceId: string,
    actor: Actor,
    principal: PagePrincipal,
    input: { conversationId: string; pageId: string; blockId: string; source: "read" | "edit" | "reference" },
  ): Promise<boolean> {
    const unlinked = await tx.query({
      name: "page_unlink_find_v1",
      text: "SELECT 1 FROM data.page_unlinks WHERE space_id=$1 AND conversation_id=$2 AND page_id=$3",
      values: [spaceId, bounded(input.conversationId, "conversationId"), input.pageId],
      maxRows: 1,
    });
    if (unlinked.length) return false;
    await this.recordLink(tx, spaceId, actor, principal, input);
    return true;
  }

  protected async requireConversationCapability(
    tx: DatabaseTransaction,
    spaceId: string,
    conversationId: string,
    actor: Actor,
    principal: PagePrincipal | null,
    capability: "message_content_read" | "message_active_command" = "message_content_read",
  ): Promise<void> {
    const subjects = principal?.kind === "agent" && principal.runProof
      ? [{ kind: "agent" as const, id: principal.id }, { kind: "user" as const, id: actor.userId }]
      : [{ kind: "user" as const, id: actor.userId }];
    for (const subject of subjects) {
      await requireChannelCapability(tx, {
        capability, channelId: conversationId, spaceId, principal: subject,
        error: (failure) => new PageControlError(failure.code, failure.status),
      });
    }
  }

  protected requireConversationReaders(
    tx: DatabaseTransaction,
    spaceId: string,
    conversationId: string,
    actor: Actor,
    principal: PagePrincipal,
  ): Promise<void> {
    return this.requireConversationCapability(tx, spaceId, conversationId, actor, principal, "message_content_read");
  }

  protected async recordLink(
    tx: DatabaseTransaction,
    spaceId: string,
    actor: Actor,
    principal: PagePrincipal,
    input: { conversationId: string; pageId: string; blockId: string; source: PageLink["source"]; anchor?: PageLinkAnchor | null },
  ): Promise<PageLink> {
    const conversationId = bounded(input.conversationId, "conversationId");
    const anchor = input.anchor ? linkAnchor(input.anchor) : null;
    await this.requireConversationReaders(tx, spaceId, conversationId, actor, principal);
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
        principal.kind, principal.id, new Date().toISOString(), anchor ? JSON.stringify(anchor) : null],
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
    const found = requireRow(
      await tx.query<LinkRow>({
        name: "page_link_get_v1",
        text: `SELECT ${LINK_COLUMNS} FROM data.page_links WHERE space_id=$1 AND link_id=$2`,
        values: [spaceId, linkId],
        maxRows: 1,
      }),
      () => new PageControlError("page_link_not_found", 404),
    );
    await this.page(tx, spaceId, actor, found.page_id, permission);
    return found;
  }
}
