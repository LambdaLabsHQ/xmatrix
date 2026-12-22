import { openDocumentCrdt } from "./document-crdt.js";
import { storedIso as iso } from "./stored-values.js";
import type { QueryResultRow } from "pg";
import {
  LIVE_AGENT_STATUS_SQL, PAGE_RESULT_KINDS, canonicalPublicShareSegment, listPageNornRunNames,
  pageBlocks, pageChangeGist, pageTitleLine, resolvePageBlockIdForHash,
  type PageAuthor, type PageComment, type PageCommentStatus, type PageDocument, type PageGuest,
  type PageLink, type PageLinkAnchor, type PageOverview, type PageReaderAudience, type PageResult,
  type PageResultKind, type PageRevision, type PageSharing, type PageSummary, type PageTreeAgent,
  type PublicPage, type ShareResolveResult, type SpaceDreamMetrics, type SpaceDreamProposalResolution,
  type SpaceDreamRecord, type SpaceDreamReport,
} from "@xmatrix/protocol";
import { canonicalPageMarkdown } from "@xmatrix/protocol/page-document";
import {
  assemblePageHeadBodies, assemblePageHeadBody, assemblePageRevisionsBatch,
  purgePageBlocks, removePageBlocks, resolvePageHeadBody, resolvePageRevisionBody,
} from "./page-block-storage.js";
import type { DatabaseTransaction } from "./contracts.js";
import { requireRow } from "./control-error.js";
import { channelCapabilityPredicate } from "./channel-capability-policy.js";
import { loadPageLiveAgents } from "./channel-agent-presence.js";
import { PostgresChannelSpaceDirectory } from "./placement.js";
import { buildPublicPageEtag, type PublicShareHead, type PublicShareRoute } from "./public-share-routes.js";
import { loadPublicTargetRow, mapPublicChildMeta, syncPagePublicationRoute, type PublicTargetRow } from "./page-public-read.js";
import {
  MAX_SPACE_DREAM_PAGES, readLatestSpaceDreamInTx, readSpaceDreamByIdInTx,
  recordSpaceDreamInTx, setSpaceDreamProposalStateInTx, startSpaceDreamInTx, type SpaceDreamSnapshotPage,
} from "./space-dream-control.js";
import { bindPageComment, createPageCommentInTx, listPageCommentsInTx, replyPageCommentInTx, updatePageCommentInTx } from "./page-comments.js";
import { compact, nullIso, optTrimmed } from "./row-codec.js";
import {
  BRIEFING_ATTEMPTS, HEAD_REVISION, LINK_COLUMNS, MAX_BRIEFING_PAGES, MAX_DEPTH, MAX_GIT_REVISIONS,
  MAX_GUEST_EMAILS_PER_REQUEST, MAX_HISTORY, MAX_LINKS, MAX_OVERVIEW_RESULTS, MAX_PAGES,
  MAX_PAGE_GUESTS, OVERVIEW_DAYS, PageControlError, UNNAMED_PAGE, blockId, bounded, briefingHash,
  briefingSpanRows, briefingStretch, guestEmail, isPublic, linkAnchor, linkOf, linkRows,
  normalizeSummaryText, openToEveryMember, pageActor, positiveInt, readerPage, readerTree,
  resolvedPageTitle, revisionOf, sharedThrough,
  type Actor, type LinkRow, type PageBriefingChange, type PageBriefingReader,
  type PageBriefingSpan, type PageBriefingStanding, type PagePrincipal, type PageRow,
  type PageScopeInput, type RevisionRow,
} from "./page-control-shared.js";
import { PostgresPageDocumentRepository } from "./page-control-document.js";
import { listRecentOpenSpacePagesInTx, readOpenSpacePageSummaryEventInTx, type OpenSpacePageSummaryEvent } from "./page-live-overview.js";

export type { PageAuthor, PageDocument, PageLink, PageRevision, PageSummary, PublicPage, OpenSpacePageSummaryEvent };
export {
  PageControlError, UNNAMED_PAGE, accessibleTree, dueBriefingReaders, guestEmail, isPublic,
  namedPageBody, openToEveryMember, pageActor, pageBody, pagePositionBetween, pageTitle,
  readerTree, renamedPageBody, sharedThrough,
} from "./page-control-shared.js";
export type {
  PageActor, PageBriefingChange, PageBriefingReader, PageBriefingSpan, PageBriefingStanding,
  PageCommit, PagePrincipal, PageRepositoryOptions,
} from "./page-control-shared.js";

export class PostgresPageRepository extends PostgresPageDocumentRepository {
  private async readGuestPageIds(tx: DatabaseTransaction, spaceId: string, email: string | null): Promise<Set<string>> {
    if (!email) return new Set();
    return new Set((await tx.query<QueryResultRow & { page_id: string }>({
      name: "page_reader_guest_v1",
      text: "SELECT page_id FROM data.page_guests WHERE space_id=$1 AND email=$2",
      values: [spaceId, email], maxRows: MAX_PAGES,
    })).map((row) => row.page_id));
  }

  private async buildPublicEtagAndSegment(input: {
    publicId: string | null; publicSlug: string | null; title: string;
    headRevision: number; version: number; updatedAt: string; spaceName: string;
    openToJoin: boolean; publicHistoryEnabled: boolean; summary: string | null;
    children: ReturnType<typeof mapPublicChildMeta>;
  }): Promise<{ etag: string; canonicalSegment: string }> {
    const etag = await buildPublicPageEtag(input);
    const canonicalSegment = input.publicId
      ? canonicalPublicShareSegment({ publicId: input.publicId, publicSlug: input.publicSlug, title: input.title })
      : "";
    return { etag, canonicalSegment };
  }

  async setSummary(input: {
    requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; baseRevision: number; summary: string;
  }): Promise<{ summary: NonNullable<PageSummary["summary"]> }> {
    const text = normalizeSummaryText(input.summary, "summary must be 1 to 240 characters");
    const baseRevision = positiveInt(input.baseRevision, "baseRevision");
    return this.withPageScope(input, "page.summary.set", "write", "edit", async (tx, { spaceId, pageId }) => {
      const row = requireRow(
        await tx.query<QueryResultRow & { summary_at: Date | string }>({
          name: "page_summary_set_v1",
          text: `UPDATE data.pages SET summary=$3, summary_revision=$4, summary_at=now()
            WHERE space_id=$1 AND page_id=$2 AND head_revision=$4 RETURNING summary_at`,
          values: [spaceId, pageId, text, baseRevision], maxRows: 1,
        }),
        () => new PageControlError("page_summary_stale", 409, "the page has changed since that revision"),
      );
      return { summary: { text, revision: baseRevision, at: iso(row.summary_at) } };
    });
  }

  async recordSummary(input: {
    requestId: string; spaceId: string; pageId: string; revision: number; summary: string;
    result?: { kind: PageResultKind; text: string };
  }): Promise<{ recorded: boolean }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const text = normalizeSummaryText(input.summary, "summary is invalid");
    positiveInt(input.revision, "revision", "summary is invalid");
    const result = input.result && { kind: input.result.kind, text: normalizeSummaryText(input.result.text, "result is invalid") };
    if (result && !PAGE_RESULT_KINDS.includes(result.kind)) throw new PageControlError("invalid_request", 400, "result is invalid");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.summary.record", spaceId, async (tx) => {
      const [row] = await tx.query<QueryResultRow & { previous_revision: string | null }>({
        name: "page_summary_record_v2",
        text: `WITH before AS (SELECT summary_revision FROM data.pages WHERE space_id=$1 AND page_id=$2 FOR UPDATE)
          UPDATE data.pages SET summary=$3, summary_revision=$4, summary_at=now()
          WHERE space_id=$1 AND page_id=$2 AND head_revision=$4
          RETURNING (SELECT summary_revision::text FROM before) AS previous_revision`,
        values: [spaceId, pageId, text, input.revision], maxRows: 1,
      });
      if (!row) return { recorded: false };
      if (!result) return { recorded: true };
      const from = row.previous_revision === null ? input.revision - 1 : Number(row.previous_revision);
      const bodies = await tx.query<QueryResultRow & { revision: string; body: string | null; created_at: Date | string }>({
        name: "page_result_bodies_v1",
        text: `SELECT revision::text,body,created_at FROM data.page_revisions
          WHERE space_id=$1 AND page_id=$2 AND revision IN ($3,$4) ORDER BY revision`,
        values: [spaceId, pageId, from, input.revision], maxRows: 2,
      });
      const head = bodies.find((item) => Number(item.revision) === input.revision);
      if (!head) return { recorded: true };
      const before = from < input.revision ? bodies.find((item) => Number(item.revision) === from) : undefined;
      const after = head.body ?? "";
      const older = before ? (from === 1 ? canonicalPageMarkdown(before.body ?? "") : before.body ?? "") : "";
      const changedBlockId = pageChangeGist(older, after).blockId;
      const block = changedBlockId ? pageBlocks(after).find((item) => item.id === changedBlockId) : undefined;
      await tx.query({
        name: "page_result_record_v1",
        text: `INSERT INTO data.page_results (space_id,page_id,revision,kind,text,block_id,block_title,created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (space_id,page_id,revision) DO NOTHING`,
        values: [spaceId, pageId, input.revision, result.kind, result.text, block?.id ?? null,
          block ? block.title.slice(0, 300) || block.id : null, iso(head.created_at)],
        maxRows: 0,
      });
      return { recorded: true };
    });
  }

  async readOpenPageSummaryEvent(input: { requestId: string; spaceId: string; pageId: string; revision: number }): Promise<OpenSpacePageSummaryEvent | null> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.open-summary-event", spaceId, (tx) =>
      readOpenSpacePageSummaryEventInTx(tx, { spaceId, pageId, revision: input.revision, maxDepth: MAX_DEPTH, unnamedTitle: UNNAMED_PAGE }));
  }

  async listRecentOpenSpacePages(input: { requestId: string; spaceId: string; limit: number }): Promise<OpenSpacePageSummaryEvent[]> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const limit = Math.max(1, Math.min(50, Math.trunc(input.limit) || 12));
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.recent-open-space-pages", spaceId, (tx) =>
      listRecentOpenSpacePagesInTx(tx, { spaceId, limit, maxPages: MAX_PAGES, unnamedTitle: UNNAMED_PAGE }));
  }

  async listPersonalRestrictedPages(input: {
    requestId: string; spaceId: string; principal: PagePrincipal; sinceIso: string; limit?: number;
  }): Promise<Array<{ pageId: string; title: string; summary: string | null; updatedAt: string; headRevision: number }>> {
    const sinceMs = Date.parse(input.sinceIso);
    const cutoffMs = Number.isFinite(sinceMs) ? sinceMs : 0;
    const limit = Math.max(1, Math.min(20, Math.trunc(input.limit ?? 8) || 8));
    return this.withSpaceActor(input, "page.personal-restricted-overview", "read", async (tx, { spaceId, actor }) => {
      const tree = await this.accessibleTree(tx, spaceId, actor);
      return tree
        .filter((row) => !openToEveryMember(tree, row.page_id) && Date.parse(iso(row.updated_at)) >= cutoffMs)
        .sort((a, b) => Date.parse(iso(b.updated_at)) - Date.parse(iso(a.updated_at)))
        .slice(0, limit)
        .map((row) => ({
          pageId: row.page_id, title: optTrimmed(row.title) ?? UNNAMED_PAGE,
          summary: optTrimmed(row.summary) ?? null, updatedAt: iso(row.updated_at), headRevision: Number(row.head_revision) || 1,
        }));
    }, { humanOnlyError: "page_overview_human_only" });
  }

  async overview(input: { requestId: string; spaceId: string; principal: PagePrincipal }): Promise<PageOverview> {
    return this.withSpaceActor(input, "page.overview", "read", async (tx, { spaceId, actor }) => {
      const titles = new Map((await this.accessibleTree(tx, spaceId, actor)).map((row) => [row.page_id, row.title ?? UNNAMED_PAGE]));
      const rows = titles.size === 0 ? [] : await tx.query<RevisionRow & {
        page_id: string; result_kind: PageResultKind; text: string;
        block_id: string | null; block_title: string | null; result_at: Date | string;
      }>({
        name: "page_overview_results_v1",
        text: `SELECT r.page_id,r.revision,r.kind AS result_kind,r.text,r.block_id,r.block_title,r.created_at AS result_at,
            v.kind,v.authors_json,v.conversation_ids,v.based_on_revision,v.created_at
          FROM data.page_results r
          JOIN data.page_revisions v ON v.space_id=r.space_id AND v.page_id=r.page_id AND v.revision=r.revision
          WHERE r.space_id=$1 AND r.page_id=ANY($2::text[]) AND r.created_at > now() - make_interval(days => $3)
          ORDER BY r.created_at DESC, r.page_id LIMIT ${MAX_OVERVIEW_RESULTS}`,
        values: [spaceId, [...titles.keys()], OVERVIEW_DAYS], maxRows: MAX_OVERVIEW_RESULTS,
      });
      const marks = await tx.query<QueryResultRow & { page_id: string; revision: string; conversation_id: string | null; created_at: Date | string }>({
        name: "page_overview_marks_v1",
        text: `SELECT page_id,revision::text,conversation_id,created_at FROM data.page_result_marks
          WHERE space_id=$1 AND user_id=$2 AND created_at > now() - make_interval(days => $3)
          ORDER BY created_at DESC LIMIT ${MAX_OVERVIEW_RESULTS}`,
        values: [spaceId, actor.userId, OVERVIEW_DAYS], maxRows: MAX_OVERVIEW_RESULTS,
      });
      const [seen] = await tx.query<QueryResultRow & { seen_at: Date | string }>({
        name: "page_overview_seen_v1",
        text: "SELECT seen_at FROM data.page_overview_reads WHERE space_id=$1 AND user_id=$2",
        values: [spaceId, actor.userId], maxRows: 1,
      });
      const results: PageResult[] = rows.map((row) => {
        const { revision, authors, conversationIds } = revisionOf(row);
        return {
          pageId: row.page_id, title: titles.get(row.page_id) ?? UNNAMED_PAGE, revision, kind: row.result_kind, text: row.text,
          block: row.block_id && row.block_title ? { id: row.block_id, title: row.block_title } : null,
          createdAt: iso(row.result_at), authors, conversationIds,
        };
      });
      return {
        seenAt: seen ? iso(seen.seen_at) : null, results,
        handled: marks.map((m) => ({ pageId: m.page_id, revision: Number(m.revision), conversationId: m.conversation_id, at: iso(m.created_at) })),
      };
    }, { humanOnlyError: "page_overview_human_only" });
  }

  async markOverviewSeen(input: { requestId: string; spaceId: string; principal: PagePrincipal; through: string }): Promise<{ seenAt: string }> {
    const through = typeof input.through === "string" ? Date.parse(input.through) : Number.NaN;
    if (!Number.isFinite(through)) throw new PageControlError("invalid_request", 400, "through is invalid");
    return this.withSpaceActor(input, "page.overview.seen", "write", async (tx, { spaceId, actor }) => {
      const [stored] = await tx.query<QueryResultRow & { seen_at: Date | string }>({
        name: "page_overview_mark_seen_v1",
        text: `INSERT INTO data.page_overview_reads (space_id,user_id,seen_at,updated_at)
          VALUES ($1,$2,LEAST($3::timestamptz, now()),now())
          ON CONFLICT (space_id,user_id) DO UPDATE
            SET seen_at=GREATEST(data.page_overview_reads.seen_at, EXCLUDED.seen_at), updated_at=EXCLUDED.updated_at
          RETURNING seen_at`,
        values: [spaceId, actor.userId, new Date(through).toISOString()], maxRows: 1,
      });
      return { seenAt: iso(stored!.seen_at) };
    }, { humanOnlyError: "page_overview_human_only", writeActor: false });
  }

  async markResultHandled(input: {
    requestId: string; spaceId: string; principal: PagePrincipal; pageId: string; revision: number; conversationId?: string;
  }): Promise<{ handled: true }> {
    const revision = positiveInt(input.revision, "revision");
    const conversationId = input.conversationId === undefined ? null : bounded(input.conversationId, "conversationId");
    return this.withPageScope(input, "page.overview.handled", "write", "read", async (tx, { spaceId, pageId, actor }) => {
      const marked = await tx.query({
        name: "page_result_mark_v1",
        text: `INSERT INTO data.page_result_marks (space_id,user_id,page_id,revision,conversation_id,created_at)
          SELECT $1,$2,$3,$4,$5,now() FROM data.page_results WHERE space_id=$1 AND page_id=$3 AND revision=$4
          ON CONFLICT (space_id,user_id,page_id,revision) DO UPDATE
            SET conversation_id=COALESCE(EXCLUDED.conversation_id, data.page_result_marks.conversation_id)
          RETURNING page_id`,
        values: [spaceId, actor.userId, pageId, revision, conversationId], maxRows: 1,
      });
      if (!marked.length) throw new PageControlError("page_result_not_found", 404);
      return { handled: true };
    }, { humanOnlyError: "page_overview_human_only", writeActor: false });
  }

  async briefingSpans(input: { requestId: string; spaceId: string; principal: PagePrincipal; from: string; to: string }): Promise<PageBriefingSpan[]> {
    const stretch = briefingStretch(input);
    return this.withSpaceActor(input, "page.briefing.spans", "read", async (tx, { spaceId, actor }) => {
      const readable = (await this.accessibleTree(tx, spaceId, actor, [])).map((row) => row.page_id);
      if (readable.length === 0) return [];
      const spans = await briefingSpanRows(tx, spaceId, readable, stretch);
      if (spans.length === 0) return [];
      const titles = new Map((await tx.query<QueryResultRow & { page_id: string; title: string | null }>({
        name: "page_briefing_titles_v1",
        text: `SELECT p.page_id, data.page_title(r.body) AS title FROM data.pages p
          JOIN data.page_revisions r ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision
          WHERE p.space_id=$1 AND p.page_id=ANY($2::text[]) LIMIT ${MAX_BRIEFING_PAGES}`,
        values: [spaceId, spans.map((span) => span.page_id)], maxRows: MAX_BRIEFING_PAGES,
      })).map((row) => [row.page_id, row.title]));
      return spans.map((span) => ({
        pageId: span.page_id, title: resolvedPageTitle(titles.get(span.page_id)),
        fromRevision: Number(span.first) - 1, revision: Number(span.last), at: iso(span.at),
      }));
    }, { humanOnlyError: "page_overview_human_only" });
  }

  async briefingChanges(input: { requestId: string; spaceId: string; principal: PagePrincipal; from: string; to: string }):
    Promise<{ changes: PageBriefingChange[]; standing: PageBriefingStanding[] }> {
    const stretch = briefingStretch(input);
    return this.withSpaceActor(input, "page.briefing.changes", "read", async (tx, { spaceId, actor }) => {
      const tree = new Map((await this.accessibleTree(tx, spaceId, actor)).map((row) => [row.page_id, row]));
      if (tree.size === 0) return { changes: [], standing: [] };
      const spans = await briefingSpanRows(tx, spaceId, [...tree.keys()], stretch);
      if (spans.length === 0) return { changes: [], standing: [] };
      const ends = spans.flatMap((span) => [[span.page_id, Number(span.first) - 1], [span.page_id, Number(span.last)]] as const)
        .filter(([, rev]) => rev >= 1);
      const body = new Map((await tx.query<QueryResultRow & { page_id: string; revision: string; body: string | null }>({
        name: "page_briefing_bodies_v1",
        text: `SELECT v.page_id, v.revision::text, v.body FROM data.page_revisions v
          JOIN unnest($2::text[], $3::bigint[]) AS wanted(page_id, revision) ON wanted.page_id=v.page_id AND wanted.revision=v.revision
          WHERE v.space_id=$1 LIMIT ${MAX_BRIEFING_PAGES * 2}`,
        values: [spaceId, ends.map(([id]) => id), ends.map(([, rev]) => rev)], maxRows: MAX_BRIEFING_PAGES * 2,
      })).map((row) => [`${row.page_id}:${row.revision}`, row.body ?? ""]));
      const path = (pageId: string): string[] => {
        const titles: string[] = [];
        for (let row = tree.get(pageId), depth = 0; row && depth < 64;
          row = row.parent_page_id ? tree.get(row.parent_page_id) : undefined, depth++) titles.unshift(row.title ?? UNNAMED_PAGE);
        return titles;
      };
      return {
        changes: spans.map((span) => {
          const fromRevision = Number(span.first) - 1, revision = Number(span.last);
          const before = body.get(`${span.page_id}:${fromRevision}`) ?? "";
          return {
            pageId: span.page_id, path: path(span.page_id), summary: tree.get(span.page_id)?.summary ?? null,
            fromRevision, revision, at: iso(span.at), before: fromRevision === 1 ? canonicalPageMarkdown(before) : before,
            after: body.get(`${span.page_id}:${revision}`) ?? "",
          };
        }),
        standing: [...tree.values()].flatMap((row) => row.summary ? [{ path: path(row.page_id), summary: row.summary }] : []),
      };
    }, { humanOnlyError: "page_overview_human_only" });
  }

  async readBriefing(input: {
    requestId: string; spaceId: string; sourceHash: string; readerUserId: string; from: string; to: string;
  }): Promise<{
    briefing: { state: "running" | "done" | "failed"; body: unknown; startedAt: string; writtenAt: string } | null;
    earlier: { body: unknown; source: unknown; writtenAt: string } | null;
  }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const readerUserId = bounded(input.readerUserId, "readerUserId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.briefing.read", spaceId, async (tx) => {
      const sourceHash = briefingHash(input.sourceHash);
      const [row] = await tx.query<QueryResultRow & { state: "running" | "done" | "failed"; body_json: unknown; started_at: Date | string; updated_at: Date | string }>({
        name: "page_briefing_read_v2",
        text: "SELECT state,body_json,started_at,updated_at FROM data.page_briefings WHERE space_id=$1 AND source_hash=$2",
        values: [spaceId, sourceHash], maxRows: 1,
      });
      const [earlier] = row?.state === "done" ? [] : await tx.query<QueryResultRow & { body_json: unknown; source_json: unknown; updated_at: Date | string }>({
        name: "page_briefing_earlier_v3",
        text: `SELECT body_json,source_json,updated_at FROM data.page_briefings
          WHERE space_id=$1 AND reader_user_id=$2 AND stretch_to - stretch_from = $4::timestamptz - $3::timestamptz
            AND stretch_to <= $4::timestamptz AND state='done' AND source_hash<>$5
          ORDER BY updated_at DESC LIMIT 1`,
        values: [spaceId, readerUserId, input.from, input.to, sourceHash], maxRows: 1,
      });
      return {
        briefing: row ? { state: row.state, body: row.body_json, startedAt: iso(row.started_at), writtenAt: iso(row.updated_at) } : null,
        earlier: earlier ? { body: earlier.body_json, source: earlier.source_json, writtenAt: iso(earlier.updated_at) } : null,
      };
    });
  }

  async startBriefing(input: {
    requestId: string; spaceId: string; sourceHash: string; source: unknown;
    staleAfterMs: number; retryAfterMs: number; readerUserId: string; from: string; to: string;
  }): Promise<{ started: boolean }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const readerUserId = bounded(input.readerUserId, "readerUserId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.briefing.start", spaceId, async (tx) => ({
      started: (await tx.query({
        name: "page_briefing_start_v3",
        text: `INSERT INTO data.page_briefings (space_id,source_hash,state,source_json,reader_user_id,stretch_from,stretch_to)
          VALUES ($1,$2,'running',$3::jsonb,$5,$6,$7)
          ON CONFLICT (space_id,source_hash) DO UPDATE
            SET state='running', body_json=NULL, source_json=EXCLUDED.source_json, started_at=clock_timestamp(), updated_at=clock_timestamp(),
              attempts=CASE WHEN data.page_briefings.updated_at < clock_timestamp() - make_interval(secs => $8::double precision / 1000.0)
                THEN 1 ELSE data.page_briefings.attempts + 1 END
            WHERE (data.page_briefings.state='failed' OR (data.page_briefings.state='running'
                AND data.page_briefings.started_at < clock_timestamp() - make_interval(secs => $4::double precision / 1000.0)))
              AND (data.page_briefings.attempts < $9
                OR data.page_briefings.updated_at < clock_timestamp() - make_interval(secs => $8::double precision / 1000.0))
          RETURNING source_hash`,
        values: [spaceId, briefingHash(input.sourceHash), JSON.stringify(input.source), input.staleAfterMs,
          readerUserId, input.from, input.to, input.retryAfterMs, BRIEFING_ATTEMPTS],
        maxRows: 1,
      })).length > 0,
    }));
  }

  async recordBriefing(input: { requestId: string; spaceId: string; sourceHash: string; body: unknown | null }): Promise<{ recorded: boolean }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.briefing.record", spaceId, async (tx) => ({
      recorded: (await tx.query({
        name: "page_briefing_record_v1",
        text: `UPDATE data.page_briefings SET state=$3, body_json=$4::jsonb, updated_at=clock_timestamp()
          WHERE space_id=$1 AND source_hash=$2 AND state='running' RETURNING source_hash`,
        values: [spaceId, briefingHash(input.sourceHash), input.body === null ? "failed" : "done",
          input.body === null ? null : JSON.stringify(input.body)],
        maxRows: 1,
      })).length > 0,
    }));
  }

  async noteBriefingReader(input: { requestId: string; spaceId: string; userId: string; timeZone: string; behind: boolean }): Promise<void> {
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
      values: [spaceId, userId, timeZone, input.behind], maxRows: 0,
    }));
  }

  async briefingsDue(input: { requestId: string; spaceId: string; at: string }): Promise<void> {
    const spaceId = bounded(input.spaceId, "spaceId");
    await this.inSpace(bounded(input.requestId, "requestId"), "page.briefing.due.set", spaceId, (tx) => tx.query({
      name: "page_briefing_readers_due_v1",
      text: `UPDATE data.page_briefing_readers SET due_at=$2
        WHERE space_id=$1 AND due_at IS NULL AND opened_at > now() - make_interval(days => $3)`,
      values: [spaceId, input.at, OVERVIEW_DAYS], maxRows: 0,
    }));
  }

  async takeBriefingReader(input: { requestId: string; spaceId: string; userId: string }): Promise<PageBriefingReader | null> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const userId = bounded(input.userId, "userId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.briefing.reader.take", spaceId, async (tx) => {
      const [taken] = await tx.query<QueryResultRow & { time_zone: string; reading: boolean }>({
        name: "page_briefing_reader_take_v1",
        text: `UPDATE data.page_briefing_readers SET due_at=NULL WHERE space_id=$1 AND user_id=$2 AND due_at <= now()
          RETURNING time_zone, opened_at > now() - make_interval(days => $3) AS reading`,
        values: [spaceId, userId, OVERVIEW_DAYS], maxRows: 1,
      });
      return taken?.reading ? { spaceId, userId, timeZone: taken.time_zone } : null;
    });
  }

  async briefingReaderDueAt(input: { requestId: string; spaceId: string; userId: string; at: string }): Promise<void> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const userId = bounded(input.userId, "userId");
    await this.inSpace(bounded(input.requestId, "requestId"), "page.briefing.reader.due", spaceId, (tx) => tx.query({
      name: "page_briefing_reader_due_v1",
      text: `UPDATE data.page_briefing_readers SET due_at=LEAST(COALESCE(due_at, $3::timestamptz), $3::timestamptz)
        WHERE space_id=$1 AND user_id=$2`,
      values: [spaceId, userId, input.at], maxRows: 0,
    }));
  }

  async dreamSnapshot(input: { requestId: string; spaceId: string; principal: PagePrincipal }): Promise<{ pages: SpaceDreamSnapshotPage[] }> {
    return this.withSpaceActor(input, "page.dream.snapshot", "read", async (tx, { spaceId, actor }) => {
      const tree = await this.accessibleTree(tx, spaceId, actor);
      const openRows = tree.filter((row) => openToEveryMember(tree, row.page_id));
      if (openRows.length === 0) return { pages: [] };
      const parentSet = new Set(openRows.map((row) => row.parent_page_id).filter((id): id is string => Boolean(id)));
      const selected = [...openRows]
        .sort((a, b) => Date.parse(iso(b.updated_at)) - Date.parse(iso(a.updated_at)))
        .slice(0, MAX_SPACE_DREAM_PAGES);
      const selectedIds = selected.map((row) => row.page_id);
      const bodyByPage = new Map((await tx.query<QueryResultRow & { page_id: string; char_len: number; preview: string }>({
        name: "page_dream_snapshot_bodies_v1",
        text: `SELECT p.page_id, char_length(r.body)::int AS char_len, left(r.body, 400) AS preview FROM data.pages p
          JOIN data.page_revisions r ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision
          WHERE p.space_id=$1 AND p.page_id = ANY($2::text[])`,
        values: [spaceId, selectedIds], maxRows: MAX_SPACE_DREAM_PAGES,
      })).map((row) => [row.page_id, { charLength: Number(row.char_len) || 0, bodyPreview: typeof row.preview === "string" ? row.preview : "" }]));
      const unmirroredIds = selected.filter((row) => row.storage_mode === "blocks" && !bodyByPage.get(row.page_id)?.charLength).map((row) => row.page_id);
      for (const [id, body] of await assemblePageHeadBodies(tx, spaceId, unmirroredIds)) {
        bodyByPage.set(id, { charLength: body.length, bodyPreview: body.slice(0, 400) });
      }
      const terminalRows = await tx.query<QueryResultRow & { page_id: string; page_name: string }>({
        name: "page_dream_snapshot_spent_norns_v2",
        text: `SELECT latest.page_id, latest.page_name FROM (
            SELECT DISTINCT ON (p.page_id, p.page_name) p.page_id, p.page_name, p.state FROM data.norn_programs p
            WHERE p.space_id=$1 AND p.page_id = ANY($2::text[]) AND p.page_name IS NOT NULL
            ORDER BY p.page_id, p.page_name, p.created_at DESC, p.updated_at DESC
          ) latest WHERE latest.state IN ('completed','failed')`,
        values: [spaceId, selectedIds], maxRows: 500,
      });
      const terminalByPage = new Map<string, string[]>();
      for (const row of terminalRows) {
        const list = terminalByPage.get(String(row.page_id)) ?? [];
        list.push(String(row.page_name));
        terminalByPage.set(String(row.page_id), list);
      }
      const spentBodyByPage = new Map<string, string>();
      const spentCandidateIds = [...terminalByPage.keys()];
      if (spentCandidateIds.length > 0) {
        for (const row of await tx.query<QueryResultRow & { page_id: string; body: string }>({
          name: "page_dream_snapshot_spent_bodies_v1",
          text: `SELECT p.page_id, r.body FROM data.pages p
            JOIN data.page_revisions r ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision
            WHERE p.space_id=$1 AND p.page_id = ANY($2::text[])`,
          values: [spaceId, spentCandidateIds], maxRows: MAX_SPACE_DREAM_PAGES,
        })) {
          if (typeof row.body === "string") spentBodyByPage.set(row.page_id, row.body);
        }
        for (const [id, body] of await assemblePageHeadBodies(tx, spaceId, spentCandidateIds.filter((id) => !spentBodyByPage.has(id)))) {
          spentBodyByPage.set(id, body);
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
            pageId: row.page_id, parentPageId: row.parent_page_id, title: row.title ?? UNNAMED_PAGE,
            accessMode: "open" as const, headRevision: Number(row.head_revision), updatedAt: iso(row.updated_at),
            summary: row.summary && row.summary_revision ? row.summary : null,
            summaryRevision: row.summary_revision ? Number(row.summary_revision) : null,
            charLength: measured?.charLength ?? 0, bodyPreview: measured?.bodyPreview ?? "",
            hasChildren: parentSet.has(row.page_id), governance: row.governance,
            agentSuggestOnly: row.agent_suggest_only, canEdit: row.canEdit,
            spentOneShotPrograms: spentByPage.get(row.page_id) ?? [],
          };
        }),
      };
    });
  }

  async latestDream(input: { requestId: string; spaceId: string; scope: string; retryWindowMs: number }):
    Promise<{ latest: SpaceDreamRecord | null; earlierDone: SpaceDreamRecord | null; recentFailures: number }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const scope = bounded(input.scope, "scope", 320);
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.dream.latest", spaceId, (tx) =>
      readLatestSpaceDreamInTx(tx, { spaceId, scope, retryWindowMs: input.retryWindowMs }));
  }

  async readDreamById(input: { requestId: string; spaceId: string; dreamId: string }): Promise<SpaceDreamRecord | null> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const dreamId = bounded(input.dreamId, "dreamId", 120);
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.dream.read", spaceId, (tx) =>
      readSpaceDreamByIdInTx(tx, { spaceId, dreamId }));
  }

  async startDream(input: {
    requestId: string; spaceId: string; dreamId: string; scope: string;
    triggerKind: "scheduled" | "manual"; requestedByUserId: string; treeHash: string;
    pageCount: number; metrics: SpaceDreamMetrics; staleAfterMs: number;
  }): Promise<{ started: boolean; dream: SpaceDreamRecord | null }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.dream.start", spaceId, (tx) =>
      startSpaceDreamInTx(tx, {
        ...input, spaceId, dreamId: bounded(input.dreamId, "dreamId", 120), scope: bounded(input.scope, "scope", 320),
        requestedByUserId: bounded(input.requestedByUserId, "requestedByUserId"), treeHash: briefingHash(input.treeHash),
      }));
  }

  async recordDream(input: { requestId: string; spaceId: string; dreamId: string; report: SpaceDreamReport | null; errorText?: string | null }): Promise<{ recorded: boolean }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const dreamId = bounded(input.dreamId, "dreamId", 120);
    return this.inSpace(bounded(input.requestId, "requestId"), "page.dream.record", spaceId, (tx) =>
      recordSpaceDreamInTx(tx, { spaceId, dreamId, report: input.report, errorText: input.errorText ?? null }));
  }

  async setDreamProposalState(input: {
    requestId: string; spaceId: string; dreamId: string; proposalId: string; resolution: SpaceDreamProposalResolution;
  }): Promise<SpaceDreamRecord | null> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const dreamId = bounded(input.dreamId, "dreamId", 120);
    const proposalId = bounded(input.proposalId, "proposalId", 120);
    return this.inSpace(bounded(input.requestId, "requestId"), "page.dream.proposal_state", spaceId, (tx) =>
      setSpaceDreamProposalStateInTx(tx, { spaceId, dreamId, proposalId, resolution: input.resolution }));
  }

  async readState(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal }): Promise<{ revision: number | null }> {
    return this.withPageScope(input, "page.read_state", "read", "read", async (tx, { spaceId, pageId, actor }) => {
      const [row] = await tx.query<QueryResultRow & { revision: string }>({
        name: "page_read_state_v3",
        text: "SELECT revision::text FROM data.page_reads WHERE space_id=$1 AND page_id=$2 AND user_id=$3",
        values: [spaceId, pageId, actor.userId], maxRows: 1,
      });
      return { revision: row ? Number(row.revision) : null };
    }, { humanOnlyError: "page_read_state_human_only" });
  }

  async markRead(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; revision: number }): Promise<{ revision: number }> {
    const requested = positiveInt(input.revision, "revision");
    return this.withPageScope(input, "page.mark_read", "write", "read", async (tx, { spaceId, pageId, actor, row }) => {
      const [stored] = await tx.query<QueryResultRow & { revision: string }>({
        name: "page_mark_read_v3",
        text: `INSERT INTO data.page_reads (space_id,page_id,user_id,revision,updated_at) VALUES ($1,$2,$3,$4,now())
          ON CONFLICT (space_id,page_id,user_id) DO UPDATE
            SET revision=GREATEST(data.page_reads.revision, EXCLUDED.revision),
              updated_at=CASE WHEN EXCLUDED.revision > data.page_reads.revision THEN EXCLUDED.updated_at ELSE data.page_reads.updated_at END
          RETURNING revision::text`,
        values: [spaceId, pageId, actor.userId, Math.min(requested, Number(row.head_revision))], maxRows: 1,
      });
      return { revision: Number(stored!.revision) };
    }, { humanOnlyError: "page_read_state_human_only", writeActor: false });
  }

  async pullRequestPage(input: { requestId: string; spaceId: string; pageId: string; blockId?: string }): Promise<{
    spaceOwnerUserId: string; pageTitle: string | null; restricted: boolean;
    publicId: string | null; publicSlug: string | null; published: boolean; blockId?: string;
  } | null> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const requestId = bounded(input.requestId, "requestId");
    const result = await this.inSpace(requestId, "page.pull_request", spaceId, async (tx) => {
      const [space] = await tx.query<QueryResultRow & { owner_user_id: string }>({
        name: "page_pull_request_space_v1", text: "SELECT owner_user_id FROM data.spaces WHERE space_id=$1",
        values: [spaceId], maxRows: 1,
      });
      if (!space) return null;
      const pages = await tx.query<QueryResultRow & Pick<PageRow, "page_id" | "parent_page_id" | "access_mode" | "title" | "storage_mode" | "public_id" | "public_slug" | "published_at">>({
        name: "page_pull_request_tree_v4",
        text: `SELECT p.page_id,p.parent_page_id,p.access_mode,p.storage_mode,p.public_id,p.public_slug,p.published_at,data.page_title(r.body) AS title
          FROM data.pages p ${HEAD_REVISION} WHERE p.space_id=$1 ORDER BY p.page_id LIMIT ${MAX_PAGES + 1}`,
        values: [spaceId], maxRows: MAX_PAGES + 1,
      });
      const page = pages.find((row) => row.page_id === pageId);
      let resolvedBlockId = input.blockId;
      let body: string | null = null;
      if (page && ((resolvedBlockId?.startsWith("section:")) || (!page.title && page.storage_mode === "blocks"))) {
        if (page.storage_mode === "blocks") body = await assemblePageHeadBody(tx, spaceId, pageId);
        else {
          const [rev] = await tx.query<QueryResultRow & { body: string | null }>({
            name: "page_pull_request_head_body_v1",
            text: `SELECT r.body FROM data.pages p ${HEAD_REVISION} WHERE p.space_id=$1 AND p.page_id=$2 LIMIT 1`,
            values: [spaceId, pageId], maxRows: 1,
          });
          body = rev?.body ?? null;
        }
        if (body !== null && resolvedBlockId?.startsWith("section:")) resolvedBlockId = resolvePageBlockIdForHash(body, resolvedBlockId);
      }
      const restricted = !openToEveryMember(pages, pageId);
      return compact({
        spaceOwnerUserId: space.owner_user_id,
        pageTitle: page ? resolvedPageTitle((body ? pageTitleLine(body)?.title : null) ?? page.title) : null,
        restricted, publicId: page?.public_id ?? null, publicSlug: page?.public_slug ?? null,
        published: page?.published_at != null && !restricted, blockId: resolvedBlockId,
      });
    });
    if (result && result.pageTitle !== null) {
      const minted = await this.backfillSinglePublicId(requestId, spaceId, pageId, result.publicId);
      if (minted) result.publicId = minted;
    }
    return result;
  }

  async gitView(input: { requestId: string; spaceId: string; principal: PagePrincipal }): Promise<{
    spaceName: string;
    pages: Array<{ pageId: string; parentPageId: string | null; title: string; position: string }>;
    revisions: Array<{ pageId: string; revision: number; body: string; authors: PageAuthor[]; conversationIds: string[]; createdAt: string }>;
  }> {
    return this.withSpaceActor(input, "page.git.view", "read", async (tx, { spaceId, actor }) => {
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
      const assembledBodies = blockPageIds.length > 0 ? await assemblePageRevisionsBatch(tx, { spaceId, pageIds: blockPageIds }) : new Map<string, string>();
      const space = requireRow(
        await tx.query<QueryResultRow & { name: string }>({
          name: "page_git_space_v1", text: "SELECT name FROM data.spaces WHERE space_id=$1", values: [spaceId], maxRows: 1,
        }),
        () => new PageControlError("space_not_found", 404),
      );
      return {
        spaceName: space.name,
        pages: readable.map((row) => ({ pageId: row.page_id, parentPageId: row.parent_page_id, title: row.title ?? UNNAMED_PAGE, position: row.position })),
        revisions: rows.map((row) => {
          const revNum = Number(row.revision);
          const assembled = row.kind !== "suggestion" ? assembledBodies.get(`${row.page_id}:${revNum}`) : undefined;
          return {
            pageId: row.page_id, revision: revNum, body: assembled ?? row.body ?? "",
            authors: revisionOf(row).authors, conversationIds: row.conversation_ids ?? [], createdAt: iso(row.created_at),
          };
        }),
      };
    });
  }

  async publicRead(input: { requestId: string; spaceId: string; pageId: string }): Promise<{ page: PublicPage; etag: string; canonicalSegment: string }> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const { page, version, childMeta } = await this.readInSpace(requestId, "page.public.read", spaceId, async (tx) => {
      const target = await loadPublicTargetRow(tx, spaceId, pageId, true, MAX_DEPTH);
      if (!target) throw new PageControlError("page_not_found", 404);
      const children = await tx.query<QueryResultRow & {
        page_id: string; title: string | null; has_mirrored_body: boolean; storage_mode: "legacy" | "blocks" | null;
        public_id: string | null; public_slug: string | null; version: string | number; head_revision: string | number;
      }>({
        name: "page_public_read_children_v1",
        text: `SELECT p.page_id, data.page_title(r.body) AS title, COALESCE(r.body <> '', false) AS has_mirrored_body,
            p.storage_mode, p.public_id, p.public_slug, p.version, p.head_revision
          FROM data.pages p ${HEAD_REVISION}
          WHERE p.space_id=$1 AND p.parent_page_id=$2 AND p.published_at IS NOT NULL AND p.access_mode='open'
          ORDER BY p.position, p.page_id LIMIT ${MAX_PAGES + 1}`,
        values: [spaceId, pageId], maxRows: MAX_PAGES + 1,
      });
      const body = await resolvePageHeadBody(tx, spaceId, pageId, target.storage_mode, target.body);
      const missingChildIds = children.filter((c) => c.storage_mode === "blocks" && !c.title && !c.has_mirrored_body).map((c) => c.page_id);
      const childBodies = missingChildIds.length > 0 ? await assemblePageHeadBodies(tx, spaceId, missingChildIds) : null;
      const page: PublicPage = {
        spaceId, spaceName: target.space_name, pageId,
        publicId: target.public_id ?? null, publicSlug: target.public_slug ?? null,
        publicHistoryEnabled: target.public_history_enabled === true,
        title: resolvedPageTitle(target.title ?? pageTitleLine(body)?.title), body,
        summary: optTrimmed(target.summary) ?? null, headRevision: Number(target.head_revision),
        publishedAt: nullIso(target.published_at), updatedAt: iso(target.updated_at),
        authors: revisionOf({
          revision: target.rev_revision!, kind: target.rev_kind!, body: target.body ?? "",
          authors_json: Array.isArray(target.rev_authors_json) ? target.rev_authors_json : [],
          conversation_ids: target.rev_conversation_ids ?? [], based_on_revision: target.rev_based_on_revision ?? null,
          created_at: target.rev_created_at!,
        }).authors.map((a) => ({ kind: a.kind, label: a.label })),
        children: children.map((child) => {
          const childBody = childBodies?.get(child.page_id);
          return {
            pageId: child.page_id,
            title: resolvedPageTitle(child.title ?? (childBody !== undefined ? pageTitleLine(childBody)?.title : null)),
            publicId: child.public_id ?? null, publicSlug: child.public_slug ?? null,
          };
        }),
        openToJoin: target.open_to_join === true,
      };
      return { page, version: Number(target.version), childMeta: mapPublicChildMeta(children) };
    });
    const minted = await this.backfillPublicIds(requestId, spaceId, [page, ...page.children], false);
    if (!page.publicId) page.publicId = minted.get(pageId) ?? await this.ensurePagePublicId(requestId, spaceId, pageId);
    for (const meta of childMeta) if (!meta.publicId) meta.publicId = minted.get(meta.pageId) ?? null;
    const { etag, canonicalSegment } = await this.buildPublicEtagAndSegment({
      publicId: page.publicId ?? null, publicSlug: page.publicSlug ?? null, title: page.title,
      headRevision: page.headRevision, version, updatedAt: page.updatedAt, spaceName: page.spaceName,
      openToJoin: page.openToJoin, publicHistoryEnabled: page.publicHistoryEnabled === true,
      summary: page.summary ?? null, children: childMeta,
    });
    if (page.publicId && page.publishedAt && canonicalSegment) {
      await syncPagePublicationRoute(this.publicShareRoutes, {
        requestId, operation: "page.public.read.sitemap_sync", spaceId, pageId,
        publicId: page.publicId, publicSlug: page.publicSlug, title: page.title,
        publishedAt: page.publishedAt, updatedAt: page.updatedAt, bestEffort: true,
      });
    }
    return { page, etag, canonicalSegment };
  }

  async listPublicSitemap(input: { requestId: string; limit?: number }) {
    return this.publicShareRoutes.listPublishedRoutes(
      { requestId: bounded(input.requestId, "requestId"), operation: "page.public.sitemap" }, { limit: input.limit },
    );
  }

  async publicReadByPublicId(input: {
    requestId: string; publicId: string; onResolved?: (route: PublicShareRoute) => void;
  }): Promise<{ page: PublicPage; etag: string; canonicalSegment: string }> {
    const requestId = bounded(input.requestId, "requestId");
    const route = await this.resolvePageRouteOrThrow(requestId, "page.public.resolve", input.publicId);
    input.onResolved?.(route);
    const result = await this.publicRead({ requestId, spaceId: route.spaceId, pageId: route.targetId });
    if (result.page.publicId !== route.publicId) throw new PageControlError("page_not_found", 404);
    return result;
  }

  async publicHeadByPublicId(input: { requestId: string; publicId: string }): Promise<PublicShareHead> {
    const requestId = bounded(input.requestId, "requestId");
    const route = await this.resolvePageRouteOrThrow(requestId, "page.public.head.resolve", input.publicId);
    return this.readInSpace(requestId, "page.public.head", route.spaceId, async (tx) => {
      const target = await loadPublicTargetRow(tx, route.spaceId, route.targetId, false, MAX_DEPTH);
      if (!target || target.public_id !== route.publicId) throw new PageControlError("page_not_found", 404);
      const children = await tx.query<QueryResultRow & {
        page_id: string; public_id: string | null; public_slug: string | null; version: string | number; head_revision: string | number;
      }>({
        name: "page_public_head_children_v1",
        text: `SELECT page_id, public_id, public_slug, version, head_revision FROM data.pages
          WHERE space_id=$1 AND parent_page_id=$2 AND published_at IS NOT NULL AND access_mode='open'
          ORDER BY position, page_id LIMIT ${MAX_PAGES + 1}`,
        values: [route.spaceId, route.targetId], maxRows: MAX_PAGES + 1,
      });
      let title = target.title;
      if (!title && target.storage_mode === "blocks" && !target.has_mirrored_body) {
        title = pageTitleLine(await assemblePageHeadBody(tx, route.spaceId, route.targetId))?.title ?? null;
      }
      const { etag, canonicalSegment } = await this.buildPublicEtagAndSegment({
        publicId: target.public_id, publicSlug: target.public_slug ?? null, title: resolvedPageTitle(title),
        headRevision: Number(target.head_revision), version: Number(target.version), updatedAt: iso(target.updated_at),
        spaceName: target.space_name, openToJoin: target.open_to_join === true,
        publicHistoryEnabled: target.public_history_enabled === true, summary: optTrimmed(target.summary) ?? null,
        children: mapPublicChildMeta(children),
      });
      return { publicId: target.public_id, canonicalSegment, etag };
    });
  }

  private async resolvePublicHistoryRoute(requestId: string, publicId: string, operation: string): Promise<PublicShareRoute> {
    const route = await this.resolvePageRouteOrThrow(requestId, `${operation}.resolve`, publicId);
    await this.readInSpace(requestId, `${operation}.gate`, route.spaceId, async (tx) => {
      const row = await loadPublicTargetRow(tx, route.spaceId, route.targetId, false, MAX_DEPTH);
      if (!row || row.public_id !== route.publicId || row.public_history_enabled !== true) {
        throw new PageControlError("page_not_found", 404);
      }
    });
    return route;
  }

  private async readPublicHistoryTarget<T>(
    requestId: string, operation: string, spaceId: string, pageId: string,
    reader: (tx: DatabaseTransaction, target: PublicTargetRow) => Promise<T>,
  ): Promise<T> {
    return this.readInSpace(requestId, operation, spaceId, async (tx) => {
      const target = await loadPublicTargetRow(tx, spaceId, pageId, false, MAX_DEPTH);
      if (!target || target.public_history_enabled !== true) throw new PageControlError("page_not_found", 404);
      return reader(tx, target);
    });
  }

  async publicHistory(input: { requestId: string; spaceId: string; pageId: string; before?: number; limit?: number }):
    Promise<{ headRevision: number; revisions: PageRevision[] }> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const limit = Math.min(Math.max(Math.trunc(input.limit ?? 50), 1), MAX_HISTORY);
    return this.readPublicHistoryTarget(requestId, "page.public.history", spaceId, pageId, async (tx, target) => {
      const rows = await tx.query<RevisionRow>({
        name: "page_public_history_v1",
        text: `SELECT revision,kind,authors_json,based_on_revision,created_at FROM data.page_revisions
          WHERE space_id=$1 AND page_id=$2 AND kind <> 'suggestion' AND ($3::bigint IS NULL OR revision < $3)
          ORDER BY revision DESC LIMIT ${limit}`,
        values: [spaceId, pageId, input.before ?? null], maxRows: limit,
      });
      return {
        headRevision: Number(target.head_revision),
        revisions: rows.map((row) => ({
          revision: Number(row.revision), kind: row.kind,
          authors: (Array.isArray(row.authors_json) ? row.authors_json : []).map((a) => ({ kind: a.kind, id: `${a.kind}:${a.label}`, label: a.label })),
          conversationIds: [], basedOnRevision: row.based_on_revision === null ? null : Number(row.based_on_revision),
          createdAt: iso(row.created_at),
        })),
      };
    });
  }

  async publicHistoryByPublicId(input: { requestId: string; publicId: string; before?: number; limit?: number }):
    Promise<{ headRevision: number; revisions: PageRevision[] }> {
    const requestId = bounded(input.requestId, "requestId");
    const route = await this.resolvePublicHistoryRoute(requestId, input.publicId, "page.public.history");
    return this.publicHistory({ requestId, spaceId: route.spaceId, pageId: route.targetId, before: input.before, limit: input.limit });
  }

  async publicRevision(input: { requestId: string; spaceId: string; pageId: string; revision: number }):
    Promise<{ revision: number; body: string; createdAt: string }> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const revision = positiveInt(Math.trunc(input.revision), "revision", "revision must be a positive integer");
    return this.readPublicHistoryTarget(requestId, "page.public.revision", spaceId, pageId, async (tx, target) => {
      const rev = requireRow(
        await tx.query<RevisionRow>({
          name: "page_public_revision_read_v1",
          text: `SELECT revision,kind,body,created_at FROM data.page_revisions
            WHERE space_id=$1 AND page_id=$2 AND revision=$3 AND kind <> 'suggestion' LIMIT 1`,
          values: [spaceId, pageId, revision], maxRows: 1,
        }),
        () => new PageControlError("page_not_found", 404),
      );
      const { body } = await resolvePageRevisionBody(tx, {
        spaceId, pageId, storageMode: target.storage_mode, revision, headRevision: Number(target.head_revision), mirroredBody: rev.body,
      });
      return { revision: Number(rev.revision), body, createdAt: iso(rev.created_at) };
    });
  }

  async publicRevisionByPublicId(input: { requestId: string; publicId: string; revision: number }):
    Promise<{ revision: number; body: string; createdAt: string }> {
    const requestId = bounded(input.requestId, "requestId");
    const route = await this.resolvePublicHistoryRoute(requestId, input.publicId, "page.public.revision");
    return this.publicRevision({ requestId, spaceId: route.spaceId, pageId: route.targetId, revision: input.revision });
  }

  async sharedRead(input: { requestId: string; spaceId: string; pageId: string; userId: string; email: string; record?: boolean }):
    Promise<{ page: PublicPage; audience: PageReaderAudience }> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const userId = bounded(input.userId, "userId");
    const email = guestEmail(input.email);
    const result = await this.inSpace(requestId, "page.shared.read", spaceId, async (tx) => {
      const rows = await readerTree(tx, spaceId);
      const [member] = await tx.query<QueryResultRow & { role: Actor["role"] }>({
        name: "page_reader_member_v1",
        text: "SELECT role FROM data.space_members WHERE space_id=$1 AND user_id=$2 LIMIT 1",
        values: [spaceId, userId], maxRows: 1,
      });
      const memberReads = new Set(member ? (await this.accessibleTree(tx, spaceId,
        { userId, role: member.role, isAgent: false, author: { kind: "user", id: userId, label: "" } }, [pageId])).map((r) => r.page_id) : []);
      const guestOf = await this.readGuestPageIds(tx, spaceId, email);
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
    await this.backfillPublicIds(requestId, spaceId, [result.page, ...result.page.children]);
    return result;
  }

  async sharedReadByPublicId(input: { requestId: string; publicId: string; userId: string; email: string; record?: boolean }):
    Promise<{ page: PublicPage; audience: PageReaderAudience }> {
    const requestId = bounded(input.requestId, "requestId");
    const route = await this.resolvePageRouteOrThrow(requestId, "page.shared.resolve", input.publicId);
    const result = await this.sharedRead({
      requestId, spaceId: route.spaceId, pageId: route.targetId, userId: input.userId, email: input.email, record: input.record,
    });
    if (result.page.publicId && result.page.publicId !== route.publicId) throw new PageControlError("page_not_found", 404);
    return { ...result, page: { ...result.page, publicId: route.publicId } };
  }

  async resolveByPublicId(input: { requestId: string; publicId: string; principal: PagePrincipal; email?: string }): Promise<ShareResolveResult> {
    const requestId = bounded(input.requestId, "requestId");
    const route = await this.resolvePageRouteOrThrow(requestId, "page.resolve", input.publicId);
    const email = input.email ? guestEmail(input.email) : null;
    return this.readInSpace(requestId, "page.resolve.target", route.spaceId, async (tx) => {
      const rows = await readerTree(tx, route.spaceId);
      const target = rows.find((row) => row.page_id === route.targetId);
      if (!target || (target.public_id && target.public_id !== route.publicId)) throw new PageControlError("page_not_found", 404);
      const published = isPublic(rows, route.targetId);
      let audience: ShareResolveResult["audience"] | null = null;
      try {
        const actor = await pageActor(tx, route.spaceId, input.principal, false);
        const accessible = await this.accessibleTree(tx, route.spaceId, actor, [route.targetId], [route.targetId]);
        if (accessible.some((row) => row.page_id === route.targetId)) audience = "member";
      } catch (error) {
        if (!(error instanceof PageControlError && (error.status === 403 || error.status === 404))) throw error;
      }
      if (!audience && input.principal.kind === "user" && email) {
        if (sharedThrough(rows, route.targetId, await this.readGuestPageIds(tx, route.spaceId, email)) !== null) audience = "guest";
      }
      if (!audience && published) audience = "public";
      if (!audience) throw new PageControlError("page_not_found", 404);
      return {
        kind: "page", spaceId: route.spaceId, targetId: route.targetId,
        publicId: route.publicId, publicSlug: target.public_slug ?? null, published, audience,
      };
    });
  }

  async resolveShortIdsInSpace(input: { requestId: string; spaceId: string; publicIds: readonly string[] }): Promise<Map<string, string>> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const routes = await this.publicShareRoutes.resolveMany(
      { requestId: bounded(input.requestId, "requestId"), operation: "page.short_ids.resolve" }, "page", input.publicIds,
    );
    return new Map([...routes].filter(([, route]) => route.spaceId === spaceId).map(([id, route]) => [id, route.targetId]));
  }

  async resolveShortRoutes(input: { requestId: string; publicIds: readonly string[] }): Promise<Map<string, PublicShareRoute>> {
    return this.publicShareRoutes.resolveMany(
      { requestId: bounded(input.requestId, "requestId"), operation: "page.short_routes.resolve" }, "page", input.publicIds,
    );
  }

  async isOpenToSpace(input: PageScopeInput): Promise<boolean> {
    return this.readInSpace(input.requestId, "page.openToSpace", input.spaceId, async (tx) => {
      const actor = await pageActor(tx, input.spaceId, input.principal, false);
      const tree = await this.accessibleTree(tx, input.spaceId, actor, [input.pageId], [input.pageId]);
      return tree.some((row) => row.page_id === input.pageId && row.openToAll);
    });
  }

  async sharing(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal }): Promise<{ sharing: PageSharing }> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const { sharing } = await this.withSpaceActor(input, "page.sharing", "read", async (tx, { actor }) => ({
      sharing: await this.sharingOf(tx, spaceId, actor, pageId),
    }), { sharerOnly: true });
    if (!sharing.publicId) sharing.publicId = await this.ensurePagePublicId(requestId, spaceId, pageId);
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
    const people = await tx.query<QueryResultRow & { user_id: string; access: "read" | "edit"; display_name: string | null; email: string | null }>({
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
      people: people.map((p) => ({ userId: p.user_id, access: p.access, name: p.display_name || p.email || p.user_id, email: p.email })),
      guests: guests.map((g): PageGuest => ({ email: g.email, invitedAt: iso(g.created_at), openedAt: nullIso(g.opened_at) })),
      published: row.published_at !== null && row.openToAll,
      publicId: row.public_id ?? null, publicSlug: row.public_slug ?? null,
      publicHistoryEnabled: row.published_at !== null && row.openToAll && row.public_history_enabled === true,
    };
  }

  async addGuests(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; emails: readonly string[] }):
    Promise<{ sharing: PageSharing; added: string[]; title: string; spaceName: string }> {
    if (!Array.isArray(input.emails) || input.emails.length === 0 || input.emails.length > MAX_GUEST_EMAILS_PER_REQUEST) {
      throw new PageControlError("invalid_request", 400, `share with 1 to ${MAX_GUEST_EMAILS_PER_REQUEST} addresses at once`);
    }
    const emails = [...new Set(input.emails.map((value) => {
      const email = guestEmail(value);
      if (!email) throw new PageControlError("invalid_guest_email", 400, `${String(value).slice(0, 320)} is not an email address`);
      return email;
    }))];
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const result = await this.withPageScope(input, "page.guests.add", "write", "read", async (tx, { actor, row }) => {
      const added = await tx.query<QueryResultRow & { email: string }>({
        name: "page_guests_add_v1",
        text: `INSERT INTO data.page_guests (space_id,page_id,email,invited_by_user_id,created_at)
          SELECT $1,$2,email,$4,now() FROM unnest($3::text[]) AS email
          ON CONFLICT (space_id,page_id,email) DO NOTHING RETURNING email`,
        values: [spaceId, pageId, emails, actor.userId], maxRows: emails.length,
      });
      const [count] = await tx.query<QueryResultRow & { n: number }>({
        name: "page_guests_count_v1",
        text: "SELECT count(*)::int AS n FROM data.page_guests WHERE space_id=$1 AND page_id=$2",
        values: [spaceId, pageId], maxRows: 1,
      });
      if (Number(count?.n ?? 0) > MAX_PAGE_GUESTS) {
        throw new PageControlError("page_guests_too_many", 409, `A page is shared with at most ${MAX_PAGE_GUESTS} addresses`);
      }
      const [space] = await tx.query<QueryResultRow & { name: string }>({
        name: "page_guests_space_v1", text: "SELECT name FROM data.spaces WHERE space_id=$1", values: [spaceId], maxRows: 1,
      });
      return {
        sharing: await this.sharingOf(tx, spaceId, actor, pageId),
        added: added.map((item) => item.email), title: row.title ?? UNNAMED_PAGE, spaceName: space?.name ?? "",
      };
    }, { sharerOnly: true });
    if (!result.sharing.publicId) result.sharing.publicId = await this.ensurePagePublicId(requestId, spaceId, pageId);
    return result;
  }

  async removeGuest(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; email: string }): Promise<{ sharing: PageSharing }> {
    const email = guestEmail(input.email);
    if (!email) throw new PageControlError("invalid_guest_email", 400, "not an email address");
    return this.withPageScope(input, "page.guests.remove", "write", "read", async (tx, { spaceId, pageId, actor }) => {
      await tx.query({
        name: "page_guests_remove_v1",
        text: "DELETE FROM data.page_guests WHERE space_id=$1 AND page_id=$2 AND email=$3",
        values: [spaceId, pageId, email], maxRows: 0,
      });
      return { sharing: await this.sharingOf(tx, spaceId, actor, pageId) };
    }, { sharerOnly: true });
  }

  async remove(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal }):
    Promise<{ removed: boolean; programChannels: string[] }> {
    const requestId = bounded(input.requestId, "requestId");
    const spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId");
    const result = await this.withPageScope(input, "page.remove", "write", "edit", async (tx) => {
      const child = await tx.query({
        name: "page_has_child_v1",
        text: "SELECT 1 FROM data.pages WHERE space_id=$1 AND parent_page_id=$2 LIMIT 1",
        values: [spaceId, pageId], maxRows: 1,
      });
      if (child.length) throw new PageControlError("page_has_children", 409, "Move or remove its child pages first");
      for (const table of ["data.page_links", "data.page_unlinks", "data.page_cursor_trail", "data.page_comments",
        "data.page_access", "data.page_guests", "data.page_reads", "data.page_co_writing",
        "data.page_result_marks", "data.page_results", "data.page_revisions"]) {
        await tx.query({
          name: `page_remove_${table.slice(5)}_v1`,
          text: `DELETE FROM ${table} WHERE space_id=$1 AND page_id=$2`,
          values: [spaceId, pageId], maxRows: 0,
        });
      }
      await removePageBlocks(tx, spaceId, pageId);
      const removed = await tx.query({
        name: "page_remove_v1", text: "DELETE FROM data.pages WHERE space_id=$1 AND page_id=$2 RETURNING page_id",
        values: [spaceId, pageId], maxRows: 1,
      });
      const programChannels = (await tx.query<QueryResultRow & { channel_id: string }>({
        name: "page_remove_norn_programs_v2",
        text: `UPDATE data.norn_programs SET stop_reason='Removed with its page',updated_at=clock_timestamp()
          WHERE space_id=$1 AND page_id=$2 AND state='running' AND (stop_reason IS NULL OR stop_reason=$3) RETURNING channel_id`,
        values: [spaceId, pageId, "Removed from its page"], maxRows: 200,
      })).map((row) => String(row.channel_id));
      return { removed: removed.length === 1, programChannels };
    }, { structureOnly: true });
    if (result.removed) {
      await this.publicShareRoutes.clearPublications(
        { requestId, operation: "page.remove.sitemap_clear" }, { kind: "page", spaceId, targetIds: [pageId] },
      );
    }
    return result;
  }

  async purge(input: {
    requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; needle: string; replacement?: string;
  }): Promise<{ redactedRevisions: number }> {
    const needle = bounded(input.needle, "needle", 10_000);
    const replacement = input.replacement ?? "[redacted]";
    return this.withPageScope(input, "page.purge", "write", "read", async (tx, { spaceId, pageId }) => {
      const [row] = await tx.query<QueryResultRow & { n: number }>({
        name: "page_purge_v2",
        text: `WITH invalidate AS (UPDATE data.pages SET crdt_state=NULL WHERE space_id=$1 AND page_id=$2),
          redacted AS (UPDATE data.page_revisions SET body=replace(body,$3,$4)
          WHERE space_id=$1 AND page_id=$2 AND strpos(body,$3) > 0 RETURNING 1) SELECT count(*)::int AS n FROM redacted`,
        values: [spaceId, pageId, needle, replacement], maxRows: 1,
      });
      await tx.query({
        name: "page_purge_forget_derivations_v1",
        text: `UPDATE data.page_revisions SET changed_blocks=NULL, blame=NULL
          WHERE space_id=$1 AND page_id=$2 AND (changed_blocks IS NOT NULL OR blame IS NOT NULL)`,
        values: [spaceId, pageId], maxRows: 0,
      });
      return { redactedRevisions: Math.max(Number(row?.n ?? 0), await purgePageBlocks(tx, spaceId, pageId, needle, replacement)) };
    }, { adminOnlyError: "page_purge_admin_only" });
  }

  async getLink(input: { requestId: string; spaceId: string; principal: PagePrincipal; linkId: string; requireEdit?: boolean }): Promise<{ link: PageLink }> {
    const linkId = bounded(input.linkId, "linkId");
    return this.withSpaceActor(input, "page.link.get", "read", async (tx, { spaceId, actor }) => {
      const found = await this.requireLinkForActor(tx, spaceId, actor, linkId, input.requireEdit ? "edit" : "read");
      await this.requireConversationReaders(tx, spaceId, found.conversation_id, actor, input.principal);
      return { link: linkOf(found) };
    });
  }

  async resolveLink(input: { requestId: string; spaceId: string; principal: PagePrincipal; linkId: string; resolved: boolean }): Promise<{ link: PageLink }> {
    const linkId = bounded(input.linkId, "linkId");
    return this.withSpaceActor(input, "page.link.resolve", "write", async (tx, { spaceId, actor }) => {
      await this.requireLinkForActor(tx, spaceId, actor, linkId, "edit");
      const [row] = await tx.query<LinkRow>({
        name: "page_link_resolve_v1",
        text: `UPDATE data.page_links SET resolved_at=CASE WHEN $3 THEN COALESCE(resolved_at, now()) END
          WHERE space_id=$1 AND link_id=$2 RETURNING ${LINK_COLUMNS}`,
        values: [spaceId, linkId, input.resolved], maxRows: 1,
      });
      return { link: linkOf(row!) };
    }, { writeActor: false });
  }

  async listComments(input: PageScopeInput & { includeResolved?: boolean }): Promise<{ comments: PageComment[] }> {
    return this.withPageScope(input, "page.comments.list", "read", "read", async (tx, { spaceId, pageId }) => ({
      comments: await listPageCommentsInTx(tx, spaceId, pageId, Boolean(input.includeResolved)),
    }));
  }

  async pageCommentDocumentInTx(tx: DatabaseTransaction, input: Pick<PageScopeInput, "spaceId" | "pageId" | "principal">) {
    const { spaceId, pageId, principal } = input;
    const actor = await pageActor(tx, spaceId, principal, false);
    await this.page(tx, spaceId, actor, pageId, "read");
    const { locked, headBody } = await this.lockPageHead(tx, spaceId, pageId);
    if (!locked || headBody === null) throw new PageControlError("revision_conflict", 409);
    const document = openDocumentCrdt(headBody, locked.crdt_state);
    if (!locked.crdt_state) {
      await tx.query({
        name: "page_comment_bind_document_v1",
        text: "UPDATE data.pages SET crdt_state=$3 WHERE space_id=$1 AND page_id=$2",
        values: [spaceId, pageId, document.encode()], maxRows: 0,
      });
    }
    return { body: headBody, revision: Number(locked.head_revision), document };
  }

  async createComment(input: PageScopeInput & { blockId?: string; anchor?: PageLinkAnchor | null; body: unknown }): Promise<{ comment: PageComment }> {
    const pageId = bounded(input.pageId, "pageId");
    const anchor = input.anchor ? linkAnchor(input.anchor) : null;
    return this.withSpaceActor(input, "page.comment.create", "write", async (tx, { spaceId, actor }) => {
      let bound = anchor;
      if (anchor && (anchor.range || input.anchor?.passage)) {
        const { body, document } = await this.pageCommentDocumentInTx(tx, { spaceId, pageId, principal: input.principal });
        bound = await bindPageComment(body, anchor, input.anchor!, document);
      } else await this.page(tx, spaceId, actor, pageId, "read");
      return {
        comment: await createPageCommentInTx(tx, {
          spaceId, pageId, blockId: blockId(input.blockId), anchor: bound, body: input.body, author: actor.author,
        }),
      };
    }, { writeActor: false });
  }

  async replyComment(input: PageScopeInput & { commentId: string; body: unknown }): Promise<{ comment: PageComment }> {
    const commentId = bounded(input.commentId, "commentId");
    return this.withPageScope(input, "page.comment.reply", "write", "read", async (tx, { spaceId, pageId, actor }) => ({
      comment: await replyPageCommentInTx(tx, { spaceId, pageId, commentId, body: input.body, author: actor.author }),
    }), { writeActor: false });
  }

  async updateComment(input: PageScopeInput & { commentId: string; status?: PageCommentStatus; promotedConversationId?: string }): Promise<{ comment: PageComment }> {
    const commentId = bounded(input.commentId, "commentId");
    const promotedConversationId = input.promotedConversationId !== undefined ? bounded(input.promotedConversationId, "promotedConversationId") : undefined;
    return this.withPageScope(input, "page.comment.update", "write", input.status !== undefined ? "edit" : "read", async (tx, { spaceId, pageId, actor, row }) => {
      if (promotedConversationId !== undefined) {
        await this.requireConversationReaders(tx, spaceId, promotedConversationId, actor, input.principal);
      }
      return {
        comment: await updatePageCommentInTx(tx, compact({
          spaceId, pageId, commentId, status: input.status, promotedConversationId,
          canEdit: row.canEdit, actorLabel: actor.author.label,
        })),
      };
    }, { writeActor: false });
  }

  async link(input: {
    requestId: string; spaceId: string; principal: PagePrincipal; conversationId: string; pageId: string;
    blockId?: string; source: "jev" | "reference" | "manual" | "migration"; anchor?: PageLinkAnchor | null;
  }): Promise<{ link: PageLink }> {
    if (!["jev", "reference", "manual", "migration"].includes(input.source)) {
      throw new PageControlError("invalid_request", 400, "source is invalid");
    }
    return this.withPageScope(input, "page.link", "write", "read", async (tx, { spaceId, pageId, actor }) => {
      const link = await this.recordLink(tx, spaceId, actor, input.principal, {
        conversationId: input.conversationId, pageId, blockId: blockId(input.blockId), source: input.source, anchor: input.anchor ?? null,
      });
      await tx.query({
        name: "page_unlink_clear_v1",
        text: "DELETE FROM data.page_unlinks WHERE space_id=$1 AND conversation_id=$2 AND page_id=$3",
        values: [spaceId, link.conversationId, pageId], maxRows: 0,
      });
      return { link };
    }, { writeActor: false });
  }

  async linkReferences(input: {
    requestId: string; conversationId: string; principal: PagePrincipal; pageIds: string[]; shortPageIds?: readonly string[];
  }): Promise<{ linked: string[] }> {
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
        if (readable.has(pageId) && await this.implicitLink(tx, route.spaceId, actor, input.principal,
          { conversationId, pageId, blockId: "", source: "reference" })) linked.push(pageId);
      }
      return { linked };
    });
  }

  async unlink(input: { requestId: string; spaceId: string; principal: PagePrincipal; linkId: string }): Promise<{ removed: boolean }> {
    return this.withSpaceActor(input, "page.unlink", "write", async (tx, { spaceId, actor }) => {
      const [link] = await tx.query<QueryResultRow & { page_id: string; conversation_id: string }>({
        name: "page_link_find_v1",
        text: "SELECT page_id, conversation_id FROM data.page_links WHERE space_id=$1 AND link_id=$2",
        values: [spaceId, bounded(input.linkId, "linkId")], maxRows: 1,
      });
      if (!link) return { removed: false };
      await this.page(tx, spaceId, actor, link.page_id, "read");
      await this.requireConversationCapability(tx, spaceId, link.conversation_id, actor, null, "message_active_command");
      const rows = await tx.query({
        name: "page_link_remove_v1",
        text: "DELETE FROM data.page_links WHERE space_id=$1 AND link_id=$2 RETURNING link_id",
        values: [spaceId, input.linkId], maxRows: 1,
      });
      return { removed: rows.length === 1 };
    });
  }

  async unlinkPage(input: { requestId: string; spaceId: string; principal: PagePrincipal; conversationId: string; pageId: string }): Promise<{ removed: number }> {
    const conversationId = bounded(input.conversationId, "conversationId");
    return this.withPageScope(input, "page.unlink_page", "write", "read", async (tx, { spaceId, pageId, actor }) => {
      await this.requireConversationCapability(tx, spaceId, conversationId, actor, input.principal, "message_active_command");
      const removed = await tx.query({
        name: "page_unlink_page_v1",
        text: "DELETE FROM data.page_links WHERE space_id=$1 AND conversation_id=$2 AND page_id=$3 RETURNING link_id",
        values: [spaceId, conversationId, pageId], maxRows: MAX_LINKS,
      });
      await tx.query({
        name: "page_unlink_page_co_writing_v1",
        text: `UPDATE data.page_co_writing SET ended_at=COALESCE(ended_at, now()), stopped=true
          WHERE space_id=$1 AND page_id=$2 AND conversation_id=$3 AND stopped IS NOT TRUE`,
        values: [spaceId, pageId, conversationId], maxRows: 0,
      });
      await tx.query({
        name: "page_unlink_record_v1",
        text: `INSERT INTO data.page_unlinks (space_id,conversation_id,page_id,unlinked_by_kind,unlinked_by_id)
          VALUES ($1,$2,$3,$4,$5)
          ON CONFLICT (space_id,conversation_id,page_id) DO UPDATE
            SET unlinked_by_kind=EXCLUDED.unlinked_by_kind, unlinked_by_id=EXCLUDED.unlinked_by_id, unlinked_at=clock_timestamp()`,
        values: [spaceId, conversationId, pageId, input.principal.kind, input.principal.id], maxRows: 0,
      });
      return { removed: removed.length };
    });
  }

  async links<Described = never>(input: {
    requestId: string; spaceId: string; principal: PagePrincipal; pageId?: string; conversationId?: string;
    describe?: (tx: DatabaseTransaction, userId: string, links: PageLink[]) => Promise<Described>;
  }): Promise<{ links: PageLink[]; described?: Described }> {
    if (!input.pageId === !input.conversationId) {
      throw new PageControlError("invalid_request", 400, "name exactly one of pageId or conversationId");
    }
    return this.withSpaceActor(input, "page.links", "read", async (tx, { spaceId, actor }) => {
      if (input.pageId && !(await this.accessibleTree(tx, spaceId, actor, [], [input.pageId])).some((r) => r.page_id === input.pageId)) {
        throw new PageControlError("page_not_found", 404);
      }
      if (input.conversationId) {
        await this.requireConversationCapability(tx, spaceId, bounded(input.conversationId, "conversationId"), actor, null, "message_content_read");
      }
      const rows = await linkRows(tx, spaceId, input.pageId ?? null, input.conversationId ?? null);
      const readable = new Set(input.pageId ? [input.pageId]
        : (await this.accessibleTree(tx, spaceId, actor, [], [...new Set(rows.map((r) => r.page_id))])).map((r) => r.page_id));
      const visible = new Set(input.pageId ? (await tx.query<QueryResultRow & { channel_id: string }>({
        name: "page_link_conversations_visible_v1",
        text: `SELECT c.channel_id FROM data.channels c WHERE c.space_id=$1 AND c.channel_id = ANY($2::text[])
          AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c", principalKindSql: "'user'", principalIdSql: "$3" })}`,
        values: [spaceId, [...new Set(rows.map((r) => r.conversation_id))], actor.userId], maxRows: MAX_LINKS,
      })).map((r) => r.channel_id) : rows.map((r) => r.conversation_id));
      const out = rows.filter((r) => readable.has(r.page_id) && visible.has(r.conversation_id)).map(linkOf);
      return input.describe ? { links: out, described: await input.describe(tx, actor.userId, out) } : { links: out };
    });
  }

  async agentsOnPages<Described = never>(input: {
    requestId: string; spaceId: string; principal: PagePrincipal;
    describe?: (tx: DatabaseTransaction, userId: string, discussions: string[]) => Promise<Described>;
  }): Promise<{ pages: Array<{ pageId: string; agents: PageTreeAgent[]; discussions: string[] }>; described?: Described }> {
    return this.withSpaceActor(input, "page.agents", "read", async (tx, { spaceId, actor }) => {
      const tree = await this.accessibleTree(tx, spaceId, actor, []);
      const readable = new Set(tree.map((row) => row.page_id));
      const rows = await tx.query<QueryResultRow & { page_id: string; conversation_id: string; block_id: string; last_seen_at: string | Date; source: string }>({
        name: "page_agents_v4",
        text: `WITH live_channels AS MATERIALIZED (
            SELECT c.channel_id, MIN(i.created_at) AS earliest_live_created_at
            FROM data.instances i
            JOIN data.runs r ON r.run_id=i.run_id AND r.channel_id=i.channel_id
            JOIN data.channels c ON c.channel_id=i.channel_id AND c.space_id=$1
            WHERE i.status IN (${LIVE_AGENT_STATUS_SQL}) AND r.status IN ('running','stopping')
              AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c", principalKindSql: "'user'", principalIdSql: "$2" })}
            GROUP BY c.channel_id
          )
          SELECT DISTINCT ON (src.page_id, src.conversation_id) src.page_id, src.conversation_id, src.block_id, src.last_seen_at, src.source
          FROM (
            SELECT pl.page_id, pl.conversation_id, pl.block_id, pl.last_seen_at, pl.source
              FROM live_channels lc JOIN data.page_links pl ON pl.space_id=$1 AND pl.conversation_id=lc.channel_id
              WHERE pl.source IN ('read','edit') AND pl.last_seen_at>=lc.earliest_live_created_at
            UNION ALL
            SELECT t.page_id, t.conversation_id, t.block_id, t.created_at AS last_seen_at,
                CASE WHEN t.verb='editing' THEN 'edit' ELSE 'read' END AS source
              FROM live_channels lc JOIN data.page_cursor_trail t ON t.space_id=$1 AND t.conversation_id=lc.channel_id
              WHERE t.actor_kind='agent' AND t.verb IN ('reading','editing') AND t.created_at>=lc.earliest_live_created_at
                AND NOT EXISTS (SELECT 1 FROM data.page_unlinks u WHERE u.space_id=t.space_id AND u.conversation_id=t.conversation_id AND u.page_id=t.page_id)
          ) src
          ORDER BY src.page_id, src.conversation_id, CASE WHEN src.source='edit' THEN 0 ELSE 1 END, src.last_seen_at DESC
          LIMIT ${MAX_LINKS}`,
        values: [spaceId, actor.userId], maxRows: MAX_LINKS,
      });
      const open = await tx.query<QueryResultRow & { page_id: string; conversation_id: string }>({
        name: "page_open_discussions_v1",
        text: `SELECT pl.page_id, pl.conversation_id, max(pl.last_seen_at) AS seen
          FROM data.page_links pl JOIN data.channels c ON c.space_id=pl.space_id AND c.channel_id=pl.conversation_id
          WHERE pl.space_id=$1 AND pl.anchor_json IS NOT NULL AND pl.resolved_at IS NULL
            AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c", principalKindSql: "'user'", principalIdSql: "$2" })}
          GROUP BY pl.page_id, pl.conversation_id ORDER BY seen DESC LIMIT ${MAX_LINKS}`,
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
          if (Date.parse(connectedAt) > seenAt) continue;
          const agents = byPage.get(row.page_id) ?? [];
          agents.push({ ...agent, conversationId: row.conversation_id, activity: row.source === "edit" ? "editing" : "viewing", blockId: row.block_id });
          byPage.set(row.page_id, agents);
        }
      }
      const sectioned = tree.filter((row) => byPage.get(row.page_id)?.some((agent) => agent.blockId));
      if (sectioned.length > 0) {
        const heads = await tx.query<QueryResultRow & { page_id: string; body: string | null }>({
          name: "page_agent_sections_v1",
          text: `SELECT r.page_id, r.body FROM data.page_revisions r
            JOIN unnest($2::text[], $3::bigint[]) AS head(page_id, revision) ON r.page_id=head.page_id AND r.revision=head.revision
            WHERE r.space_id=$1`,
          values: [spaceId, sectioned.map((r) => r.page_id), sectioned.map((r) => String(r.head_revision))],
          maxRows: sectioned.length,
        });
        for (const head of heads) {
          const sections = (body: string) => new Map(pageBlocks(body).map((b) => [b.id, b.title]));
          const agents = byPage.get(head.page_id) ?? [];
          let titles = sections(head.body ?? "");
          if (agents.some((a) => a.blockId && !titles.has(a.blockId))) titles = sections(canonicalPageMarkdown(head.body ?? ""));
          for (const agent of agents) {
            const section = agent.blockId ? titles.get(agent.blockId) : undefined;
            if (section) agent.section = section;
          }
        }
      }
      const pages = [...new Set([...byPage.keys(), ...discussionsOf.keys()])].map((pageId) => ({
        pageId, agents: byPage.get(pageId) ?? [], discussions: discussionsOf.get(pageId) ?? [],
      }));
      return input.describe
        ? { pages, described: await input.describe(tx, actor.userId, [...new Set(pages.flatMap((p) => p.discussions))]) }
        : { pages };
    });
  }
}
