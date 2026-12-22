import { openDocumentCrdt } from "./document-crdt.js";
import { storedIso as iso } from "./stored-values.js";
import type { QueryResultRow } from "pg";
import { LIVE_AGENT_STATUS_SQL, PAGE_RESULT_KINDS, canonicalPublicShareSegment, listPageNornRunNames, pageBlocks, pageChangeGist, pageTitleLine, reassemblePageMarkdownFromBlocks, resolvePageBlockIdForHash } from "@xmatrix/protocol";
import { canonicalPageMarkdown } from "@xmatrix/protocol/page-document";
import { assemblePageHeadBodies, assemblePageHeadBody, assemblePageRevisionBody, assemblePageRevisionsBatch, purgePageBlocks, readActivePageBlocks, removePageBlocks } from "./page-block-storage.js";
import type { DatabaseTransaction } from "./contracts.js";
import { channelCapabilityPredicate, requireChannelCapability } from "./channel-capability-policy.js";
import { loadPageLiveAgents } from "./channel-agent-presence.js";
import { PostgresChannelSpaceDirectory } from "./placement.js";
import { buildPublicPageEtag, type PublicShareHead, type PublicShareRoute } from "./public-share-routes.js";
import { loadPublicTargetRow, mapPublicChildMeta, syncPagePublicationRoute, type PublicTargetRow } from "./page-public-read.js";
import type { PageAuthor, PageComment, PageCommentStatus, PageDocument, PageLink, PageLinkAnchor, PageOverview, PageResult, PageResultKind, PageRevision, PageSummary, PageTreeAgent, PublicPage, PageGuest, PageReaderAudience, PageSharing, ShareResolveResult, SpaceDreamMetrics, SpaceDreamProposalResolution, SpaceDreamRecord, SpaceDreamReport } from "@xmatrix/protocol";
import {
  MAX_SPACE_DREAM_PAGES,
  readLatestSpaceDreamInTx,
  readSpaceDreamByIdInTx,
  recordSpaceDreamInTx,
  setSpaceDreamProposalStateInTx,
  startSpaceDreamInTx,
  type SpaceDreamSnapshotPage,
} from "./space-dream-control.js";
import { bindPageComment, createPageCommentInTx, listPageCommentsInTx, replyPageCommentInTx, updatePageCommentInTx } from "./page-comments.js";

import {
  BRIEFING_ATTEMPTS,
  HEAD_REVISION,
  LINK_COLUMNS,
  MAX_BRIEFING_PAGES,
  MAX_DEPTH,
  MAX_GIT_REVISIONS,
  MAX_GUEST_EMAILS_PER_REQUEST,
  MAX_HISTORY,
  MAX_LINKS,
  MAX_OVERVIEW_RESULTS,
  MAX_PAGES,
  MAX_PAGE_GUESTS,
  OVERVIEW_DAYS,
  PageControlError,
  UNNAMED_PAGE,
  blockId,
  bounded,
  briefingHash,
  briefingSpanRows,
  briefingStretch,
  guestEmail,
  isPublic,
  linkAnchor,
  linkOf,
  linkRows,
  openToEveryMember,
  pageActor,
  readerPage,
  readerTree,
  requireSharer,
  resolvedPageTitle,
  revisionOf,
  sharedThrough,
  type Actor,
  type LinkRow,
  type PageBriefingChange,
  type PageBriefingReader,
  type PageBriefingSpan,
  type PageBriefingStanding,
  type PagePrincipal,
  type PageRow,
  type PageScopeInput,
  type RevisionRow,
} from "./page-control-shared.js";
import { PostgresPageDocumentRepository } from "./page-control-document.js";
import {
  listRecentOpenSpacePagesInTx,
  readOpenSpacePageSummaryEventInTx,
  type OpenSpacePageSummaryEvent,
} from "./page-live-overview.js";

export type { PageAuthor, PageDocument, PageLink, PageRevision, PageSummary, PublicPage };
export type { OpenSpacePageSummaryEvent };
export {
  PageControlError,
  UNNAMED_PAGE,
  accessibleTree,
  dueBriefingReaders,
  guestEmail,
  isPublic,
  namedPageBody,
  openToEveryMember,
  pageActor,
  pageBody,
  pagePositionBetween,
  pageTitle,
  readerTree,
  renamedPageBody,
  sharedThrough,
} from "./page-control-shared.js";
export type {
  PageActor,
  PageBriefingChange,
  PageBriefingReader,
  PageBriefingSpan,
  PageBriefingStanding,
  PageCommit,
  PagePrincipal,
  PageRepositoryOptions,
} from "./page-control-shared.js";

export class PostgresPageRepository extends PostgresPageDocumentRepository {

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
   * section is the first one that change touched.
   */
  async recordSummary(input: { requestId: string; spaceId: string; pageId: string; revision: number; summary: string;
    result?: { kind: PageResultKind; text: string } }): Promise<{ recorded: boolean }> {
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
      const [row] = await tx.query<QueryResultRow & { previous_revision: string | null }>({ name: "page_summary_record_v2",
        text: `WITH before AS (SELECT summary_revision FROM data.pages WHERE space_id=$1 AND page_id=$2 FOR UPDATE)
          UPDATE data.pages SET summary=$3, summary_revision=$4, summary_at=now()
          WHERE space_id=$1 AND page_id=$2 AND head_revision=$4
          RETURNING (SELECT summary_revision::text FROM before) AS previous_revision`,
        values: [spaceId, pageId, text, input.revision], maxRows: 1 });
      if (!row) return { recorded: false };
      if (!result) return { recorded: true };
      // What the execution read as the change: from the revision last summarised (or the one before this) to this one.
      const from = row.previous_revision === null ? input.revision - 1 : Number(row.previous_revision);
      const bodies = await tx.query<QueryResultRow & { revision: string; body: string | null; created_at: Date | string }>({
        name: "page_result_bodies_v1",
        text: `SELECT revision::text,body,created_at FROM data.page_revisions
          WHERE space_id=$1 AND page_id=$2 AND revision IN ($3,$4) ORDER BY revision`,
        values: [spaceId, pageId, from, input.revision], maxRows: 2 });
      const head = bodies.find((item) => Number(item.revision) === input.revision);
      if (!head) return { recorded: true };
      const before = from < input.revision ? bodies.find((item) => Number(item.revision) === from) : undefined;
      const after = head.body ?? "";
      const older = before ? (from === 1 ? canonicalPageMarkdown(before.body ?? "") : before.body ?? "") : "";
      const blockId = pageChangeGist(older, after).blockId;
      const block = blockId ? pageBlocks(after).find((item) => item.id === blockId) : undefined;
      await tx.query({ name: "page_result_record_v1",
        text: `INSERT INTO data.page_results (space_id,page_id,revision,kind,text,block_id,block_title,created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (space_id,page_id,revision) DO NOTHING`,
        values: [spaceId, pageId, input.revision, result.kind, result.text, block?.id ?? null,
          block ? block.title.slice(0, 300) || block.id : null, iso(head.created_at)], maxRows: 0 });
      return { recorded: true };
    });
  }

  /** Reads an open (non-restricted) page's settled summary/result payload for `space:pages` fanout. */
  async readOpenPageSummaryEvent(input: { requestId: string; spaceId: string; pageId: string; revision: number }): Promise<OpenSpacePageSummaryEvent | null> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.open-summary-event", spaceId, (tx) =>
      readOpenSpacePageSummaryEventInTx(tx, { spaceId, pageId, revision: input.revision, maxDepth: MAX_DEPTH, unnamedTitle: UNNAMED_PAGE }));
  }

  /** Recent open Memory pages in `spaceId` used to seed a subscribed `space:pages` feed. */
  async listRecentOpenSpacePages(input: { requestId: string; spaceId: string; limit: number }): Promise<OpenSpacePageSummaryEvent[]> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const limit = Math.max(1, Math.min(50, Math.trunc(input.limit) || 12));
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.recent-open-space-pages", spaceId, (tx) =>
      listRecentOpenSpacePagesInTx(tx, { spaceId, limit, maxPages: MAX_PAGES, unnamedTitle: UNNAMED_PAGE }));
  }

  /**
   * Recently updated restricted Memory pages readable by `principal` (either
   * restricted directly or below a restricted ancestor). Strictly enforced by
   * `accessibleTree` so unauthorized pages are never returned.
   */
  async listPersonalRestrictedPages(input: {
    requestId: string;
    spaceId: string;
    principal: PagePrincipal;
    sinceIso: string;
    limit?: number;
  }): Promise<Array<{ pageId: string; title: string; summary: string | null; updatedAt: string; headRevision: number }>> {
    const spaceId = bounded(input.spaceId, "spaceId");
    if (input.principal.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    const sinceMs = Date.parse(input.sinceIso);
    const cutoffMs = Number.isFinite(sinceMs) ? sinceMs : 0;
    const limit = Math.max(1, Math.min(20, Math.trunc(input.limit ?? 8) || 8));
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.personal-restricted-overview", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const tree = await this.accessibleTree(tx, spaceId, actor);
      return tree
        .filter((row) => !openToEveryMember(tree, row.page_id) && Date.parse(iso(row.updated_at)) >= cutoffMs)
        .sort((a, b) => Date.parse(iso(b.updated_at)) - Date.parse(iso(a.updated_at)))
        .slice(0, limit)
        .map((row) => ({
          pageId: row.page_id,
          title: row.title?.trim() || UNNAMED_PAGE,
          summary: row.summary?.trim() || null,
          updatedAt: iso(row.updated_at),
          headRevision: Number(row.head_revision) || 1,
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
  async briefingChanges(input: {
    requestId: string; spaceId: string; principal: PagePrincipal; from: string; to: string;
    /** Optional requester-readable page ID allowlist: intersects with `principal`'s tree so a wider-access Machine never leaks restricted `<workspace>` context. */
    allowedPageIds?: readonly string[];
  }):
    Promise<{ changes: PageBriefingChange[]; standing: PageBriefingStanding[] }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    if (input.principal.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    const stretch = briefingStretch(input);
    const allowedSet = input.allowedPageIds ? new Set(input.allowedPageIds) : null;
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.briefing.changes", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const accessible = await this.accessibleTree(tx, spaceId, actor);
      const tree = new Map(
        (allowedSet ? accessible.filter((row) => allowedSet.has(row.page_id)) : accessible)
          .map((row) => [row.page_id, row]),
      );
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
      const target = await loadPublicTargetRow(tx, spaceId, pageId, true, MAX_DEPTH);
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
      const publishedAt = target.published_at ? iso(target.published_at) : null;
      const summary = typeof target.summary === "string" && target.summary.trim() ? target.summary.trim() : null;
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
        summary,
        headRevision,
        publishedAt,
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
      summary: page.summary ?? null,
      children: childMeta,
    });
    const canonicalSegment = page.publicId
      ? canonicalPublicShareSegment({
          publicId: page.publicId,
          publicSlug: page.publicSlug,
          title: page.title,
        })
      : "";
    if (page.publicId && page.publishedAt && canonicalSegment) {
      await syncPagePublicationRoute(this.publicShareRoutes, {
        requestId,
        operation: "page.public.read.sitemap_sync",
        spaceId,
        pageId,
        publicId: page.publicId,
        publicSlug: page.publicSlug,
        title: page.title,
        publishedAt: page.publishedAt,
        updatedAt: page.updatedAt,
        bestEffort: true,
      });
    }
    return { page, etag, canonicalSegment };
  }

  /** Lists bounded currently-published Pages and Flows for `/api/public/sitemap`. */
  async listPublicSitemap(input: { requestId: string; limit?: number }) {
    return this.publicShareRoutes.listPublishedRoutes(
      { requestId: bounded(input.requestId, "requestId"), operation: "page.public.sitemap" },
      { limit: input.limit },
    );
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
      const target = await loadPublicTargetRow(tx, route.spaceId, route.targetId, false, MAX_DEPTH);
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
        summary: typeof target.summary === "string" && target.summary.trim() ? target.summary.trim() : null,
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
      const row = await loadPublicTargetRow(tx, route.spaceId, route.targetId, false, MAX_DEPTH);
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
      const target = await loadPublicTargetRow(tx, spaceId, pageId, false, MAX_DEPTH);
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

  /** Check inherited restrictions without returning content, creating links or reading the Share panel. */
  async isOpenToSpace(input: PageScopeInput): Promise<boolean> {
    const { principal, requestId, spaceId, pageId } = input;
    return this.readInSpace(requestId, "page.openToSpace", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, principal, false);
      const tree = await this.accessibleTree(tx, spaceId, actor, [pageId], [pageId]);
      return tree.some(row => row.page_id === pageId && row.openToAll);
    });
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
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const result = await this.inSpace(requestId, "page.remove", spaceId, async (tx) => {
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
      // Detach or remove cross-source document_comments referencing the deleted Page so
      // restricted_page_ids does not fail-close surviving Flow comments permanently.
      await tx.query({ name: "page_remove_document_comments_detach_v1",
        text: `UPDATE data.document_comments
          SET restricted_page_ids = array_remove(restricted_page_ids, $2),
              source_spans_json = COALESCE(
                (SELECT jsonb_agg(span) FROM jsonb_array_elements(source_spans_json) AS span
                 WHERE NOT (span->'source'->>'kind' = 'page' AND span->'source'->>'pageId' = $2)),
                '[]'::jsonb
              ),
              cross_source = EXISTS (
                SELECT 1 FROM jsonb_array_elements(source_spans_json) AS span
                WHERE span->'source'->>'kind' = 'page' AND span->'source'->>'pageId' IS DISTINCT FROM $2
              ),
              version = version + 1,
              updated_at = clock_timestamp()
          WHERE space_id = $1
            AND (restricted_page_ids @> ARRAY[$2::text]
              OR source_spans_json @> jsonb_build_array(jsonb_build_object('source', jsonb_build_object('kind', 'page', 'pageId', $2::text))))`,
        values: [spaceId, pageId], maxRows: 0 });
      await tx.query({ name: "page_remove_document_comments_orphan_v1",
        text: `DELETE FROM data.document_comments
          WHERE space_id = $1 AND anchor_block_id IS NULL AND source_spans_json = '[]'::jsonb`,
        values: [spaceId], maxRows: 0 });
      await tx.query({ name: "page_remove_document_settled_ops_v1",
        text: `DELETE FROM data.document_settled_ops
          WHERE space_id = $1 AND (doc_id = $2 OR doc_id IN (
            SELECT message_id FROM data.messages WHERE space_id = $1 AND container_kind = 'page' AND home_container_id = $2
          ))`,
        values: [spaceId, pageId], maxRows: 0 });
      await tx.query({ name: "page_remove_container_block_events_v1",
        text: `DELETE FROM data.container_block_events
          WHERE space_id = $1 AND (container_id = $2 OR block_id IN (
            SELECT message_id FROM data.messages WHERE space_id = $1 AND container_kind = 'page' AND home_container_id = $2
          ))`,
        values: [spaceId, pageId], maxRows: 0 });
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
    if (result.removed) {
      await this.publicShareRoutes.deleteRoutesAndEngagement(
        { requestId, operation: "page.remove.public_routes_purge" },
        { kind: "page", spaceId, targetIds: [pageId] },
      );
    }
    return result;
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
        text: `WITH invalidate AS (UPDATE data.pages SET crdt_state=NULL WHERE space_id=$1 AND page_id=$2),
          redacted AS (UPDATE data.page_revisions SET body=replace(body,$3,$4)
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
  async pageCommentDocumentInTx(tx: DatabaseTransaction, input: Pick<PageScopeInput, "spaceId" | "pageId" | "principal">) {
    const { spaceId, pageId, principal } = input;
    const actor = await pageActor(tx, spaceId, principal, false);
    await this.page(tx, spaceId, actor, pageId, "read");
    const { locked, headBody } = await this.lockPageHead(tx, spaceId, pageId);
    if (!locked || headBody === null) throw new PageControlError("revision_conflict", 409);
    const document = openDocumentCrdt(headBody, locked.crdt_state);
    if (!locked.crdt_state) await tx.query({
      name: "page_comment_bind_document_v1",
      text: "UPDATE data.pages SET crdt_state=$3 WHERE space_id=$1 AND page_id=$2",
      values: [spaceId, pageId, document.encode()], maxRows: 0,
    });
    return { body: headBody, revision: Number(locked.head_revision), document };
  }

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
      let bound = anchor;
      if (anchor && (anchor.range || input.anchor?.passage)) {
        const { body, document } = await this.pageCommentDocumentInTx(tx, { spaceId, pageId, principal: input.principal });
        bound = await bindPageComment(body, anchor, input.anchor!, document);
      } else await this.page(tx, spaceId, actor, pageId, "read");
      const comment = await createPageCommentInTx(tx, {
        spaceId, pageId, blockId: blockId(input.blockId), anchor: bound, body: input.body, author: actor.author,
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
        name: "page_agents_v4",
        text: `WITH live_channels AS MATERIALIZED (
            SELECT c.channel_id, MIN(i.created_at) AS earliest_live_created_at
            FROM data.instances i
            JOIN data.runs r ON r.run_id=i.run_id AND r.channel_id=i.channel_id
            JOIN data.channels c ON c.channel_id=i.channel_id AND c.space_id=$1
            WHERE i.status IN (${LIVE_AGENT_STATUS_SQL})
              AND r.status IN ('running','stopping')
              AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c",
                principalKindSql: "'user'", principalIdSql: "$2" })}
            GROUP BY c.channel_id
          )
          SELECT DISTINCT ON (src.page_id, src.conversation_id) src.page_id, src.conversation_id, src.block_id,
            src.last_seen_at, src.source
          FROM (
            SELECT pl.page_id, pl.conversation_id, pl.block_id, pl.last_seen_at,
                CASE WHEN pl.source='edit' OR pl.last_edited_at IS NOT NULL THEN 'edit' ELSE pl.source END AS source
              FROM live_channels lc
              JOIN data.page_links pl ON pl.space_id=$1 AND pl.conversation_id=lc.channel_id
              WHERE (pl.source IN ('read','edit') OR pl.last_edited_at IS NOT NULL)
                AND pl.last_seen_at>=lc.earliest_live_created_at
            UNION ALL
            SELECT t.page_id, t.conversation_id, t.block_id, t.created_at AS last_seen_at,
                CASE WHEN t.verb='editing' THEN 'edit' ELSE 'read' END AS source
              FROM live_channels lc
              JOIN data.page_cursor_trail t ON t.space_id=$1 AND t.conversation_id=lc.channel_id
              WHERE t.actor_kind='agent' AND t.verb IN ('reading','editing')
                AND t.created_at>=lc.earliest_live_created_at
                AND NOT EXISTS (
                  SELECT 1 FROM data.page_unlinks u
                  WHERE u.space_id=t.space_id AND u.conversation_id=t.conversation_id AND u.page_id=t.page_id
                )
          ) src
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
