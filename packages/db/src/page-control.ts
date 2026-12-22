import { openDocumentCrdt } from "./document-crdt.js";
import { storedIso as iso } from "./stored-values.js";
import type { QueryResultRow } from "pg";
import { LIVE_AGENT_STATUS_SQL, PAGE_RESULT_KINDS, canonicalPublicShareSegment, listPageNornRunNames, pageBlocks, pageChangeGist, pageTitleLine, reassemblePageMarkdownFromBlocks, resolvePageBlockIdForHash } from "@xmatrix/protocol";
import { canonicalPageMarkdown } from "@xmatrix/protocol/page-document";
import {
  assembleAgentsOnPagesJson, clampPageListLimit, collectSpentOneShotPrograms,
  computeSummaryResultFromRevision, decideResolveByPublicId, evaluatePullRequestPagePlan,
  filterLinkReferenceIds, filterPersonalRestrictedPagesJson, isValidPageLinkSource,
  mergeUniqueCappedIds, planBriefingChangesJson, planCommentUpdateGuard,
  planDreamSnapshotSelectionJson, projectPageSharingJson, projectPublicHistoryRevisionsJson,
  resolveSharedReadAudience, validateGuestEmailsBatch, validateHumanRevisionAction,
  validatePageLinksQuery, validateRecordPageSummary, validateSetPageSummary,
} from "#mbt/page_message_control";
import { assemblePageHeadBodies, assemblePageHeadBody, assemblePageRevisionBody, assemblePageRevisionsBatch, purgePageBlocks, readActivePageBlocks, removePageBlocks } from "./page-block-storage.js";
import type { DatabaseTransaction } from "./contracts.js";
import { channelCapabilityPredicate, requireChannelCapability } from "./channel-capability-policy.js";
import { loadPageLiveAgents } from "./channel-agent-presence.js";
import { PostgresChannelSpaceDirectory } from "./placement.js";
import { buildPublicPageEtag, type PublicShareHead, type PublicShareRoute } from "./public-share-routes.js";
import { loadPublicTargetRow, mapPublicChildMeta, syncPagePublicationRoute, type PublicTargetRow } from "./page-public-read.js";
import type { PageAuthor, PageComment, PageCommentStatus, PageDocument, PageLink, PageLinkAnchor, PageOverview, PageResult, PageResultKind, PageRevision, PageSummary, PageTreeAgent, PublicPage, PageReaderAudience, PageSharing, ShareResolveResult, SpaceDreamMetrics, SpaceDreamProposalResolution, SpaceDreamRecord, SpaceDreamReport } from "@xmatrix/protocol";
import {
  MAX_SPACE_DREAM_PAGES, readLatestSpaceDreamInTx, readSpaceDreamByIdInTx,
  recordSpaceDreamInTx, setSpaceDreamProposalStateInTx, startSpaceDreamInTx,
  type SpaceDreamSnapshotPage,
} from "./space-dream-control.js";
import { bindPageComment, createPageCommentInTx, listPageCommentsInTx, replyPageCommentInTx, updatePageCommentInTx } from "./page-comments.js";
import { PAGE_REMOVE_DIRECT_TABLES } from "./table-lifecycle-registry.js";
import {
  BRIEFING_ATTEMPTS, HEAD_REVISION, LINK_COLUMNS, MAX_BRIEFING_PAGES, MAX_DEPTH, MAX_GIT_REVISIONS,
  MAX_GUEST_EMAILS_PER_REQUEST, MAX_HISTORY, MAX_LINKS, MAX_OVERVIEW_RESULTS, MAX_PAGES, MAX_PAGE_GUESTS,
  OVERVIEW_DAYS, PageControlError, UNNAMED_PAGE, blockId, bounded, briefingHash, briefingSpanRows,
  briefingStretch, guestEmail, linkAnchor, linkOf, linkRows, pageActor,
  readerPage, readerTree, requireSharer, resolvedPageTitle, revisionOf,
  type Actor, type LinkRow, type PageBriefingChange, type PageBriefingReader, type PageBriefingSpan,
  type PageBriefingStanding, type PagePrincipal, type PageRow, type PageScopeInput, type RevisionRow,
} from "./page-control-shared.js";
import { PostgresPageDocumentRepository } from "./page-control-document.js";
import {
  listRecentOpenSpacePagesInTx, readOpenSpacePageSummaryEventInTx, type OpenSpacePageSummaryEvent,
} from "./page-live-overview.js";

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

function assertPageCheck(check: { ok: boolean; error_code?: string; error_status: number; error_message?: string }): void {
  if (!check.ok) throw new PageControlError(check.error_code ?? "invalid_request", check.error_status, check.error_message);
}

export class PostgresPageRepository extends PostgresPageDocumentRepository {
  async setSummary(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    baseRevision: number; summary: string }): Promise<{ summary: NonNullable<PageSummary["summary"]> }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    const check = validateSetPageSummary(typeof input.summary === "string" ? input.summary : "", input.baseRevision);
    assertPageCheck(check);
    return this.inSpace(bounded(input.requestId, "requestId"), "page.summary.set", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      await this.page(tx, spaceId, actor, pageId, "edit");
      const [row] = await tx.query<QueryResultRow & { summary_at: Date | string }>({ name: "page_summary_set_v1",
        text: `UPDATE data.pages SET summary=$3, summary_revision=$4, summary_at=now()
          WHERE space_id=$1 AND page_id=$2 AND head_revision=$4 RETURNING summary_at`,
        values: [spaceId, pageId, check.text, input.baseRevision], maxRows: 1 });
      if (!row) throw new PageControlError("page_summary_stale", 409, "the page has changed since that revision");
      return { summary: { text: check.text, revision: input.baseRevision, at: iso(row.summary_at) } };
    });
  }

  async recordSummary(input: { requestId: string; spaceId: string; pageId: string; revision: number; summary: string;
    result?: { kind: PageResultKind; text: string } }): Promise<{ recorded: boolean }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    const check = validateRecordPageSummary(
      typeof input.summary === "string" ? input.summary : "", input.revision,
      Boolean(input.result), input.result?.kind ?? "", input.result?.text ?? "", [...PAGE_RESULT_KINDS],
    );
    assertPageCheck(check);
    return this.inSpace(bounded(input.requestId, "requestId"), "page.summary.record", spaceId, async (tx) => {
      const [row] = await tx.query<QueryResultRow & { previous_revision: string | null }>({ name: "page_summary_record_v2",
        text: `WITH before AS (SELECT summary_revision FROM data.pages WHERE space_id=$1 AND page_id=$2 FOR UPDATE)
          UPDATE data.pages SET summary=$3, summary_revision=$4, summary_at=now()
          WHERE space_id=$1 AND page_id=$2 AND head_revision=$4
          RETURNING (SELECT summary_revision::text FROM before) AS previous_revision`,
        values: [spaceId, pageId, check.text, input.revision], maxRows: 1 });
      if (!row) return { recorded: false };
      if (!check.has_result) return { recorded: true };
      const from = computeSummaryResultFromRevision(row.previous_revision ?? undefined, input.revision);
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
      const hitBlockId = pageChangeGist(older, after).blockId;
      const block = hitBlockId ? pageBlocks(after).find((item) => item.id === hitBlockId) : undefined;
      await tx.query({ name: "page_result_record_v1",
        text: `INSERT INTO data.page_results (space_id,page_id,revision,kind,text,block_id,block_title,created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (space_id,page_id,revision) DO NOTHING`,
        values: [spaceId, pageId, input.revision, check.result_kind, check.result_text, block?.id ?? null,
          block ? block.title.slice(0, 300) || block.id : null, iso(head.created_at)], maxRows: 0 });
      return { recorded: true };
    });
  }

  async readOpenPageSummaryEvent(input: { requestId: string; spaceId: string; pageId: string; revision: number }): Promise<OpenSpacePageSummaryEvent | null> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.open-summary-event", spaceId, (tx) =>
      readOpenSpacePageSummaryEventInTx(tx, { spaceId, pageId, revision: input.revision, maxDepth: MAX_DEPTH, unnamedTitle: UNNAMED_PAGE }));
  }

  async listRecentOpenSpacePages(input: { requestId: string; spaceId: string; limit: number }): Promise<OpenSpacePageSummaryEvent[]> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const limit = clampPageListLimit(input.limit, true, 12, 1, 50);
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.recent-open-space-pages", spaceId, (tx) =>
      listRecentOpenSpacePagesInTx(tx, { spaceId, limit, maxPages: MAX_PAGES, unnamedTitle: UNNAMED_PAGE }));
  }

  async listPersonalRestrictedPages(input: {
    requestId: string; spaceId: string; principal: PagePrincipal; sinceIso: string; limit?: number;
  }): Promise<Array<{ pageId: string; title: string; summary: string | null; updatedAt: string; headRevision: number }>> {
    const spaceId = bounded(input.spaceId, "spaceId");
    if (input.principal.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    const sinceMs = Date.parse(input.sinceIso);
    const cutoffMs = Number.isFinite(sinceMs) ? sinceMs : 0;
    const limit = clampPageListLimit(input.limit ?? 8, input.limit !== undefined, 8, 1, 20);
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.personal-restricted-overview", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const tree = await this.accessibleTree(tx, spaceId, actor);
      const payload = tree.map((row) => ({
        page_id: row.page_id, parent_page_id: row.parent_page_id, access_mode: row.access_mode,
        title: row.title, summary: row.summary, updated_at: iso(row.updated_at),
        updated_ms: Date.parse(iso(row.updated_at)), head_revision: Number(row.head_revision) || 1,
      }));
      return JSON.parse(filterPersonalRestrictedPagesJson(JSON.stringify(payload), cutoffMs, limit, MAX_DEPTH, UNNAMED_PAGE));
    });
  }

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
      const marks = await tx.query<QueryResultRow & { page_id: string; revision: string; conversation_id: string | null; created_at: Date | string }>({
        name: "page_overview_marks_v1",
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

  async markOverviewSeen(input: { requestId: string; spaceId: string; principal: PagePrincipal; through: string }): Promise<{ seenAt: string }> {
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

  async markResultHandled(input: { requestId: string; spaceId: string; principal: PagePrincipal; pageId: string;
    revision: number; conversationId?: string }): Promise<{ handled: true }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    assertPageCheck(validateHumanRevisionAction(input.principal.kind, "page_overview_human_only", input.revision, false, "revision is invalid"));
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

  async briefingSpans(input: { requestId: string; spaceId: string; principal: PagePrincipal; from: string; to: string }): Promise<PageBriefingSpan[]> {
    const spaceId = bounded(input.spaceId, "spaceId");
    if (input.principal.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    const stretch = briefingStretch(input);
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.briefing.spans", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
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

  async briefingChanges(input: {
    requestId: string; spaceId: string; principal: PagePrincipal; from: string; to: string;
    allowedPageIds?: readonly string[];
  }): Promise<{ changes: PageBriefingChange[]; standing: PageBriefingStanding[] }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    if (input.principal.kind !== "user") throw new PageControlError("page_overview_human_only", 403);
    const stretch = briefingStretch(input);
    const allowedSet = input.allowedPageIds ? new Set(input.allowedPageIds) : null;
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.briefing.changes", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const accessible = await this.accessibleTree(tx, spaceId, actor);
      const filteredTree = allowedSet ? accessible.filter((row) => allowedSet.has(row.page_id)) : accessible;
      if (filteredTree.length === 0) return { changes: [], standing: [] };
      const tree = new Map(filteredTree.map((row) => [row.page_id, row]));
      const spans = await briefingSpanRows(tx, spaceId, [...tree.keys()], stretch);
      if (spans.length === 0) return { changes: [], standing: [] };
      const plan = JSON.parse(planBriefingChangesJson(
        JSON.stringify(accessible.map((r) => ({ page_id: r.page_id, parent_page_id: r.parent_page_id, title: r.title, summary: r.summary }))),
        JSON.stringify(spans.map((s) => ({ page_id: s.page_id, first: Number(s.first), last: Number(s.last) }))),
        input.allowedPageIds ? [...input.allowedPageIds] : [],
        Boolean(input.allowedPageIds),
        UNNAMED_PAGE,
      )) as { ends: Array<{ pageId: string; revision: number }>; paths: Record<string, string[]>; standing: PageBriefingStanding[] };
      const bodies = await tx.query<QueryResultRow & { page_id: string; revision: string; body: string | null }>({
        name: "page_briefing_bodies_v1",
        text: `SELECT v.page_id, v.revision::text, v.body FROM data.page_revisions v
          JOIN unnest($2::text[], $3::bigint[]) AS wanted(page_id, revision)
            ON wanted.page_id=v.page_id AND wanted.revision=v.revision
          WHERE v.space_id=$1 LIMIT ${MAX_BRIEFING_PAGES * 2}`,
        values: [spaceId, plan.ends.map((e) => e.pageId), plan.ends.map((e) => e.revision)], maxRows: MAX_BRIEFING_PAGES * 2 });
      const body = new Map(bodies.map((row) => [`${row.page_id}:${row.revision}`, row.body ?? ""]));
      const changes = spans.map((span) => {
        const fromRevision = Number(span.first) - 1, revision = Number(span.last);
        const before = body.get(`${span.page_id}:${fromRevision}`) ?? "";
        return { pageId: span.page_id, path: plan.paths[span.page_id] ?? [], summary: tree.get(span.page_id)?.summary ?? null,
          fromRevision, revision, at: iso(span.at), before: fromRevision === 1 ? canonicalPageMarkdown(before) : before,
          after: body.get(`${span.page_id}:${revision}`) ?? "" };
      });
      return { changes, standing: plan.standing };
    });
  }

  async readBriefing(input: { requestId: string; spaceId: string; sourceHash: string; readerUserId: string; from: string; to: string }):
    Promise<{ briefing: { state: "running" | "done" | "failed"; body: unknown; startedAt: string; writtenAt: string } | null;
      earlier: { body: unknown; source: unknown; writtenAt: string } | null }> {
    const spaceId = bounded(input.spaceId, "spaceId"), readerUserId = bounded(input.readerUserId, "readerUserId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.briefing.read", spaceId, async (tx) => {
      const sourceHash = briefingHash(input.sourceHash);
      const [row] = await tx.query<QueryResultRow & { state: "running" | "done" | "failed"; body_json: unknown;
        started_at: Date | string; updated_at: Date | string }>({ name: "page_briefing_read_v2",
        text: "SELECT state,body_json,started_at,updated_at FROM data.page_briefings WHERE space_id=$1 AND source_hash=$2",
        values: [spaceId, sourceHash], maxRows: 1 });
      const [earlier] = row?.state === "done" ? [] : await tx.query<QueryResultRow & { body_json: unknown; source_json: unknown; updated_at: Date | string }>({
        name: "page_briefing_earlier_v3",
        text: `SELECT body_json,source_json,updated_at FROM data.page_briefings
          WHERE space_id=$1 AND reader_user_id=$2 AND stretch_to - stretch_from = $4::timestamptz - $3::timestamptz
            AND stretch_to <= $4::timestamptz AND state='done' AND source_hash<>$5
          ORDER BY updated_at DESC LIMIT 1`,
        values: [spaceId, readerUserId, input.from, input.to, sourceHash], maxRows: 1 });
      return { briefing: row ? { state: row.state, body: row.body_json, startedAt: iso(row.started_at), writtenAt: iso(row.updated_at) } : null,
        earlier: earlier ? { body: earlier.body_json, source: earlier.source_json, writtenAt: iso(earlier.updated_at) } : null };
    });
  }

  async startBriefing(input: { requestId: string; spaceId: string; sourceHash: string; source: unknown; staleAfterMs: number;
    retryAfterMs: number; readerUserId: string; from: string; to: string }): Promise<{ started: boolean }> {
    const spaceId = bounded(input.spaceId, "spaceId"), readerUserId = bounded(input.readerUserId, "readerUserId");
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

  async recordBriefing(input: { requestId: string; spaceId: string; sourceHash: string; body: unknown | null }): Promise<{ recorded: boolean }> {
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

  async noteBriefingReader(input: { requestId: string; spaceId: string; userId: string; timeZone: string; behind: boolean }): Promise<void> {
    const spaceId = bounded(input.spaceId, "spaceId"), userId = bounded(input.userId, "userId"), timeZone = bounded(input.timeZone, "timeZone", 64);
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

  async briefingsDue(input: { requestId: string; spaceId: string; at: string }): Promise<void> {
    const spaceId = bounded(input.spaceId, "spaceId");
    await this.inSpace(bounded(input.requestId, "requestId"), "page.briefing.due.set", spaceId, (tx) => tx.query({
      name: "page_briefing_readers_due_v1",
      text: `UPDATE data.page_briefing_readers SET due_at=$2
        WHERE space_id=$1 AND due_at IS NULL AND opened_at > now() - make_interval(days => $3)`,
      values: [spaceId, input.at, OVERVIEW_DAYS], maxRows: 0 }));
  }

  async takeBriefingReader(input: { requestId: string; spaceId: string; userId: string }): Promise<PageBriefingReader | null> {
    const spaceId = bounded(input.spaceId, "spaceId"), userId = bounded(input.userId, "userId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.briefing.reader.take", spaceId, async (tx) => {
      const [taken] = await tx.query<QueryResultRow & { time_zone: string; reading: boolean }>({ name: "page_briefing_reader_take_v1",
        text: `UPDATE data.page_briefing_readers SET due_at=NULL
          WHERE space_id=$1 AND user_id=$2 AND due_at <= now()
          RETURNING time_zone, opened_at > now() - make_interval(days => $3) AS reading`,
        values: [spaceId, userId, OVERVIEW_DAYS], maxRows: 1 });
      return taken?.reading ? { spaceId, userId, timeZone: taken.time_zone } : null;
    });
  }

  async briefingReaderDueAt(input: { requestId: string; spaceId: string; userId: string; at: string }): Promise<void> {
    const spaceId = bounded(input.spaceId, "spaceId"), userId = bounded(input.userId, "userId");
    await this.inSpace(bounded(input.requestId, "requestId"), "page.briefing.reader.due", spaceId, (tx) => tx.query({
      name: "page_briefing_reader_due_v1",
      text: `UPDATE data.page_briefing_readers SET due_at=LEAST(COALESCE(due_at, $3::timestamptz), $3::timestamptz)
        WHERE space_id=$1 AND user_id=$2`,
      values: [spaceId, userId, input.at], maxRows: 0 }));
  }

  async dreamSnapshot(input: { requestId: string; spaceId: string; principal: PagePrincipal }): Promise<{ pages: SpaceDreamSnapshotPage[] }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.dream.snapshot", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const tree = await this.accessibleTree(tx, spaceId, actor);
      const { selectedIds, parentIds } = JSON.parse(planDreamSnapshotSelectionJson(
        JSON.stringify(tree.map((r) => ({ page_id: r.page_id, parent_page_id: r.parent_page_id, access_mode: r.access_mode, updated_ms: Date.parse(iso(r.updated_at)) }))),
        MAX_SPACE_DREAM_PAGES, MAX_DEPTH,
      )) as { selectedIds: string[]; parentIds: string[] };
      if (selectedIds.length === 0) return { pages: [] };
      const byId = new Map(tree.map((r) => [r.page_id, r]));
      const parentSet = new Set(parentIds);
      const selected = selectedIds.map((id) => byId.get(id)!);
      const bodyRows = await tx.query<QueryResultRow & { page_id: string; char_len: number; preview: string }>({
        name: "page_dream_snapshot_bodies_v1",
        text: `SELECT p.page_id, char_length(r.body)::int AS char_len, left(r.body, 400) AS preview
          FROM data.pages p
          JOIN data.page_revisions r ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision
          WHERE p.space_id=$1 AND p.page_id = ANY($2::text[])`,
        values: [spaceId, selectedIds], maxRows: MAX_SPACE_DREAM_PAGES });
      const bodyByPage = new Map(bodyRows.map((r) => [r.page_id, { charLength: Number(r.char_len) || 0, bodyPreview: typeof r.preview === "string" ? r.preview : "" }]));
      const unmirrored = selected.filter((r) => r.storage_mode === "blocks" && !(bodyByPage.get(r.page_id)?.charLength)).map((r) => r.page_id);
      if (unmirrored.length > 0) {
        for (const [pageId, body] of await assemblePageHeadBodies(tx, spaceId, unmirrored)) {
          bodyByPage.set(pageId, { charLength: body.length, bodyPreview: body.slice(0, 400) });
        }
      }
      const terminalRows = await tx.query<QueryResultRow & { page_id: string; page_name: string }>({
        name: "page_dream_snapshot_spent_norns_v2",
        text: `SELECT latest.page_id, latest.page_name FROM (
            SELECT DISTINCT ON (p.page_id, p.page_name) p.page_id, p.page_name, p.state
            FROM data.norn_programs p
            WHERE p.space_id=$1 AND p.page_id = ANY($2::text[]) AND p.page_name IS NOT NULL
            ORDER BY p.page_id, p.page_name, p.created_at DESC, p.updated_at DESC
          ) latest WHERE latest.state IN ('completed','failed')`,
        values: [spaceId, selectedIds], maxRows: 500 });
      const terminalByPage = new Map<string, string[]>();
      for (const r of terminalRows) terminalByPage.set(String(r.page_id), [...(terminalByPage.get(String(r.page_id)) ?? []), String(r.page_name)]);
      const spentBodyByPage = new Map<string, string>();
      const spentCandidateIds = [...terminalByPage.keys()];
      if (spentCandidateIds.length > 0) {
        const spentBodyRows = await tx.query<QueryResultRow & { page_id: string; body: string }>({
          name: "page_dream_snapshot_spent_bodies_v1",
          text: `SELECT p.page_id, r.body FROM data.pages p
            JOIN data.page_revisions r ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision
            WHERE p.space_id=$1 AND p.page_id = ANY($2::text[])`,
          values: [spaceId, spentCandidateIds], maxRows: MAX_SPACE_DREAM_PAGES });
        for (const r of spentBodyRows) if (typeof r.body === "string") spentBodyByPage.set(r.page_id, r.body);
        const missing = spentCandidateIds.filter((id) => !spentBodyByPage.has(id));
        if (missing.length > 0) {
          for (const [pageId, body] of await assemblePageHeadBodies(tx, spaceId, missing)) spentBodyByPage.set(pageId, body);
        }
      }
      const spentByPage = new Map<string, string[]>();
      for (const [pageId, names] of terminalByPage) {
        const body = spentBodyByPage.get(pageId);
        if (!body) continue;
        const spent = collectSpentOneShotPrograms(names, listPageNornRunNames(body));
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
    const spaceId = bounded(input.spaceId, "spaceId"), scope = bounded(input.scope, "scope", 320);
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.dream.latest", spaceId, (tx) =>
      readLatestSpaceDreamInTx(tx, { spaceId, scope, retryWindowMs: input.retryWindowMs }));
  }

  async readDreamById(input: { requestId: string; spaceId: string; dreamId: string }): Promise<SpaceDreamRecord | null> {
    const spaceId = bounded(input.spaceId, "spaceId"), dreamId = bounded(input.dreamId, "dreamId", 120);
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
      startSpaceDreamInTx(tx, { ...input, spaceId, dreamId: bounded(input.dreamId, "dreamId", 120),
        scope: bounded(input.scope, "scope", 320), requestedByUserId: bounded(input.requestedByUserId, "requestedByUserId"),
        treeHash: briefingHash(input.treeHash) }));
  }

  async recordDream(input: { requestId: string; spaceId: string; dreamId: string;
    report: SpaceDreamReport | null; errorText?: string | null }): Promise<{ recorded: boolean }> {
    const spaceId = bounded(input.spaceId, "spaceId"), dreamId = bounded(input.dreamId, "dreamId", 120);
    return this.inSpace(bounded(input.requestId, "requestId"), "page.dream.record", spaceId, (tx) =>
      recordSpaceDreamInTx(tx, { spaceId, dreamId, report: input.report, errorText: input.errorText ?? null }));
  }

  async setDreamProposalState(input: { requestId: string; spaceId: string; dreamId: string; proposalId: string;
    resolution: SpaceDreamProposalResolution }): Promise<SpaceDreamRecord | null> {
    const spaceId = bounded(input.spaceId, "spaceId"), dreamId = bounded(input.dreamId, "dreamId", 120);
    const proposalId = bounded(input.proposalId, "proposalId", 120);
    return this.inSpace(bounded(input.requestId, "requestId"), "page.dream.proposal_state", spaceId, (tx) =>
      setSpaceDreamProposalStateInTx(tx, { spaceId, dreamId, proposalId, resolution: input.resolution }));
  }

  async readState(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal }): Promise<{ revision: number | null }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    if (input.principal.kind !== "user") throw new PageControlError("page_read_state_human_only", 403);
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.read_state", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.page(tx, spaceId, actor, pageId, "read");
      const [row] = await tx.query<QueryResultRow & { revision: string }>({ name: "page_read_state_v3",
        text: "SELECT revision::text FROM data.page_reads WHERE space_id=$1 AND page_id=$2 AND user_id=$3",
        values: [spaceId, pageId, actor.userId], maxRows: 1 });
      return { revision: row ? Number(row.revision) : null };
    });
  }

  async markRead(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; revision: number }): Promise<{ revision: number }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    assertPageCheck(validateHumanRevisionAction(input.principal.kind, "page_read_state_human_only", input.revision, false, "revision is invalid"));
    return this.inSpace(bounded(input.requestId, "requestId"), "page.mark_read", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const row = await this.page(tx, spaceId, actor, pageId, "read");
      const revision = Math.min(input.revision, Number(row.head_revision));
      const [stored] = await tx.query<QueryResultRow & { revision: string }>({ name: "page_mark_read_v3",
        text: `INSERT INTO data.page_reads (space_id,page_id,user_id,revision,updated_at)
          VALUES ($1,$2,$3,$4,now())
          ON CONFLICT (space_id,page_id,user_id) DO UPDATE
            SET revision=GREATEST(data.page_reads.revision, EXCLUDED.revision),
              updated_at=CASE WHEN EXCLUDED.revision > data.page_reads.revision
                THEN EXCLUDED.updated_at ELSE data.page_reads.updated_at END
          RETURNING revision::text`,
        values: [spaceId, pageId, actor.userId, revision], maxRows: 1 });
      return { revision: Number(stored!.revision) };
    });
  }

  async pullRequestPage(input: { requestId: string; spaceId: string; pageId: string; blockId?: string }):
    Promise<{ spaceOwnerUserId: string; pageTitle: string | null; restricted: boolean;
      publicId: string | null; publicSlug: string | null; published: boolean; blockId?: string } | null> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId"), requestId = bounded(input.requestId, "requestId");
    const result = await this.inSpace(requestId, "page.pull_request", spaceId, async (tx) => {
      const [space] = await tx.query<QueryResultRow & { owner_user_id: string }>({
        name: "page_pull_request_space_v1", text: "SELECT owner_user_id FROM data.spaces WHERE space_id=$1",
        values: [spaceId], maxRows: 1 });
      if (!space) return null;
      const pages = await tx.query<QueryResultRow & Pick<PageRow, "page_id" | "parent_page_id" | "access_mode" | "title" | "storage_mode" | "public_id" | "public_slug" | "published_at">>({
        name: "page_pull_request_tree_v4",
        text: `SELECT p.page_id,p.parent_page_id,p.access_mode,p.storage_mode,p.public_id,p.public_slug,p.published_at,data.page_title(r.body) AS title
          FROM data.pages p ${HEAD_REVISION} WHERE p.space_id=$1
          ORDER BY p.page_id LIMIT ${MAX_PAGES + 1}`, values: [spaceId], maxRows: MAX_PAGES + 1 });
      const plan = evaluatePullRequestPagePlan(
        JSON.stringify(pages.map((r) => ({ ...r, published_at: r.published_at ? iso(r.published_at) : null }))),
        pageId, input.blockId, MAX_DEPTH,
      );
      let resolvedBlockId = input.blockId;
      let body: string | null = null;
      if (plan.page_exists && plan.needs_body) {
        if (plan.is_blocks) {
          body = await assemblePageHeadBody(tx, spaceId, pageId);
        } else {
          const [rev] = await tx.query<QueryResultRow & { body: string | null }>({
            name: "page_pull_request_head_body_v1",
            text: `SELECT r.body FROM data.pages p ${HEAD_REVISION} WHERE p.space_id=$1 AND p.page_id=$2 LIMIT 1`,
            values: [spaceId, pageId], maxRows: 1 });
          body = rev?.body ?? null;
        }
        if (body !== null && resolvedBlockId?.startsWith("section:")) {
          resolvedBlockId = resolvePageBlockIdForHash(body, resolvedBlockId);
        }
      }
      return {
        spaceOwnerUserId: space.owner_user_id,
        pageTitle: plan.page_exists ? resolvedPageTitle((body ? pageTitleLine(body)?.title : null) ?? plan.stored_title) : null,
        restricted: plan.restricted,
        publicId: plan.public_id ?? null,
        publicSlug: plan.public_slug ?? null,
        published: plan.published,
        ...(resolvedBlockId !== undefined ? { blockId: resolvedBlockId } : {}),
      };
    });
    if (result && result.pageTitle !== null && !result.publicId && typeof this.database?.transaction === "function") {
      try { result.publicId = await this.ensurePagePublicId(requestId, spaceId, pageId); } catch {}
    }
    return result;
  }

  async gitView(input: { requestId: string; spaceId: string; principal: PagePrincipal }): Promise<{
    spaceName: string;
    pages: Array<{ pageId: string; parentPageId: string | null; title: string; position: string }>;
    revisions: Array<{ pageId: string; revision: number; body: string; authors: PageAuthor[]; conversationIds: string[]; createdAt: string }>;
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
        values: [spaceId, readable.map((row) => row.page_id)], maxRows: MAX_GIT_REVISIONS + 1 });
      if (rows.length > MAX_GIT_REVISIONS) {
        throw new PageControlError("page_history_too_large", 409, "This Space's page history is too long to serve as git");
      }
      const blockPageIds = readable.filter((row) => row.storage_mode === "blocks").map((row) => row.page_id);
      const assembledBodies = blockPageIds.length > 0 ? await assemblePageRevisionsBatch(tx, { spaceId, pageIds: blockPageIds }) : new Map<string, string>();
      const [space] = await tx.query<QueryResultRow & { name: string }>({
        name: "page_git_space_v1", text: "SELECT name FROM data.spaces WHERE space_id=$1", values: [spaceId], maxRows: 1 });
      if (!space) throw new PageControlError("space_not_found", 404);
      return {
        spaceName: space.name,
        pages: readable.map((row) => ({ pageId: row.page_id, parentPageId: row.parent_page_id, title: row.title ?? UNNAMED_PAGE, position: row.position })),
        revisions: rows.map((row) => {
          const revNum = Number(row.revision);
          const assembled = row.kind !== "suggestion" ? assembledBodies.get(`${row.page_id}:${revNum}`) : undefined;
          return { pageId: row.page_id, revision: revNum, body: assembled ?? row.body ?? "",
            authors: revisionOf(row).authors, conversationIds: row.conversation_ids ?? [], createdAt: iso(row.created_at) };
        }),
      };
    });
  }

  private async hydratePageAndChildPublicIds(
    requestId: string, spaceId: string, pageId: string, page: PublicPage,
    childMeta?: Array<{ pageId: string; publicId: string | null }>, bestEffort = false,
  ): Promise<void> {
    const missing = [...(!page.publicId ? [pageId] : []), ...page.children.filter((c) => !c.publicId).map((c) => c.pageId)];
    if (missing.length === 0) return;
    try {
      const minted = await this.ensurePagePublicIds(requestId, spaceId, missing);
      if (!page.publicId) page.publicId = minted.get(pageId) ?? (bestEffort ? null : await this.ensurePagePublicId(requestId, spaceId, pageId));
      for (const child of page.children) {
        if (!child.publicId) {
          const assigned = minted.get(child.pageId);
          if (assigned) {
            child.publicId = assigned;
            const meta = childMeta?.find((e) => e.pageId === child.pageId);
            if (meta) meta.publicId = assigned;
          }
        }
      }
    } catch (error) {
      if (!bestEffort) throw error;
    }
  }

  async publicRead(input: { requestId: string; spaceId: string; pageId: string }):
    Promise<{ page: PublicPage; etag: string; canonicalSegment: string }> {
    const requestId = bounded(input.requestId, "requestId"), spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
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
        values: [spaceId, pageId], maxRows: MAX_PAGES + 1 });
      const body = target.storage_mode === "blocks" && !target.body ? await assemblePageHeadBody(tx, spaceId, pageId) : (target.body ?? "");
      const missingChildTitles = children.filter((c) => c.storage_mode === "blocks" && !c.title && !c.has_mirrored_body).map((c) => c.page_id);
      const childBodies = missingChildTitles.length > 0 ? await assemblePageHeadBodies(tx, spaceId, missingChildTitles) : null;
      const page: PublicPage = {
        spaceId, spaceName: target.space_name, pageId, publicId: target.public_id ?? null, publicSlug: target.public_slug ?? null,
        publicHistoryEnabled: target.public_history_enabled === true, title: resolvedPageTitle(target.title ?? pageTitleLine(body)?.title),
        body, summary: typeof target.summary === "string" && target.summary.trim() ? target.summary.trim() : null,
        headRevision: Number(target.head_revision), publishedAt: target.published_at ? iso(target.published_at) : null,
        updatedAt: iso(target.updated_at), openToJoin: target.open_to_join === true,
        authors: revisionOf({
          revision: target.rev_revision!, kind: target.rev_kind!, body: target.body ?? "",
          authors_json: Array.isArray(target.rev_authors_json) ? target.rev_authors_json : [],
          conversation_ids: target.rev_conversation_ids ?? [], based_on_revision: target.rev_based_on_revision ?? null,
          created_at: target.rev_created_at!,
        }).authors.map((a) => ({ kind: a.kind, label: a.label })),
        children: children.map((child) => {
          const childBody = childBodies?.get(child.page_id);
          return { pageId: child.page_id, title: resolvedPageTitle(child.title ?? (childBody !== undefined ? pageTitleLine(childBody)?.title : null)),
            publicId: child.public_id ?? null, publicSlug: child.public_slug ?? null };
        }),
      };
      return { page, version: Number(target.version), childMeta: mapPublicChildMeta(children) };
    });
    await this.hydratePageAndChildPublicIds(requestId, spaceId, pageId, page, childMeta, false);
    const etag = await buildPublicPageEtag({
      publicId: page.publicId ?? null, publicSlug: page.publicSlug ?? null, title: page.title, headRevision: page.headRevision,
      version, updatedAt: page.updatedAt, spaceName: page.spaceName, openToJoin: page.openToJoin,
      publicHistoryEnabled: page.publicHistoryEnabled === true, summary: page.summary ?? null, children: childMeta,
    });
    const canonicalSegment = page.publicId ? canonicalPublicShareSegment({ publicId: page.publicId, publicSlug: page.publicSlug, title: page.title }) : "";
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
    return this.publicShareRoutes.listPublishedRoutes({ requestId: bounded(input.requestId, "requestId"), operation: "page.public.sitemap" }, { limit: input.limit });
  }

  async publicReadByPublicId(input: { requestId: string; publicId: string; onResolved?: (route: PublicShareRoute) => void }):
    Promise<{ page: PublicPage; etag: string; canonicalSegment: string }> {
    const requestId = bounded(input.requestId, "requestId");
    const route = await this.publicShareRoutes.resolve({ requestId, operation: "page.public.resolve" }, "page", input.publicId);
    if (!route) throw new PageControlError("page_not_found", 404);
    input.onResolved?.(route);
    const result = await this.publicRead({ requestId, spaceId: route.spaceId, pageId: route.targetId });
    if (result.page.publicId !== route.publicId) throw new PageControlError("page_not_found", 404);
    return result;
  }

  async publicHeadByPublicId(input: { requestId: string; publicId: string }): Promise<PublicShareHead> {
    const requestId = bounded(input.requestId, "requestId");
    const route = await this.publicShareRoutes.resolve({ requestId, operation: "page.public.head.resolve" }, "page", input.publicId);
    if (!route) throw new PageControlError("page_not_found", 404);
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
        values: [route.spaceId, route.targetId], maxRows: MAX_PAGES + 1 });
      let title = target.title;
      if (!title && target.storage_mode === "blocks" && !target.has_mirrored_body) {
        title = pageTitleLine(await assemblePageHeadBody(tx, route.spaceId, route.targetId))?.title ?? null;
      }
      const resolvedTitle = resolvedPageTitle(title);
      const etag = await buildPublicPageEtag({
        publicId: target.public_id, publicSlug: target.public_slug ?? null, title: resolvedTitle,
        headRevision: Number(target.head_revision), version: Number(target.version), updatedAt: iso(target.updated_at),
        spaceName: target.space_name, openToJoin: target.open_to_join === true,
        publicHistoryEnabled: target.public_history_enabled === true,
        summary: typeof target.summary === "string" && target.summary.trim() ? target.summary.trim() : null,
        children: mapPublicChildMeta(children),
      });
      return { publicId: target.public_id, etag, canonicalSegment: canonicalPublicShareSegment({
        publicId: target.public_id, publicSlug: target.public_slug ?? null, title: resolvedTitle }) };
    });
  }

  private async resolvePublicHistoryRoute(requestId: string, publicId: string, operation: string): Promise<PublicShareRoute> {
    const route = await this.publicShareRoutes.resolve({ requestId, operation: `${operation}.resolve` }, "page", publicId);
    if (!route) throw new PageControlError("page_not_found", 404);
    await this.readInSpace(requestId, `${operation}.gate`, route.spaceId, async (tx) => {
      const row = await loadPublicTargetRow(tx, route.spaceId, route.targetId, false, MAX_DEPTH);
      if (!row || row.public_id !== route.publicId || row.public_history_enabled !== true) throw new PageControlError("page_not_found", 404);
    });
    return route;
  }

  private async readPublicHistoryTarget<T>(requestId: string, operation: string, spaceId: string, pageId: string,
    reader: (tx: DatabaseTransaction, target: PublicTargetRow) => Promise<T>): Promise<T> {
    return this.readInSpace(requestId, operation, spaceId, async (tx) => {
      const target = await loadPublicTargetRow(tx, spaceId, pageId, false, MAX_DEPTH);
      if (!target || target.public_history_enabled !== true) throw new PageControlError("page_not_found", 404);
      return reader(tx, target);
    });
  }

  async publicHistory(input: { requestId: string; spaceId: string; pageId: string; before?: number; limit?: number }):
    Promise<{ headRevision: number; revisions: PageRevision[] }> {
    const requestId = bounded(input.requestId, "requestId"), spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    const limit = Math.min(Math.max(Math.trunc(input.limit ?? 50), 1), MAX_HISTORY);
    return this.readPublicHistoryTarget(requestId, "page.public.history", spaceId, pageId, async (tx, target) => {
      const rows = await tx.query<RevisionRow>({
        name: "page_public_history_v1",
        text: `SELECT revision,kind,authors_json,based_on_revision,created_at FROM data.page_revisions
          WHERE space_id=$1 AND page_id=$2 AND kind <> 'suggestion' AND ($3::bigint IS NULL OR revision < $3)
          ORDER BY revision DESC LIMIT ${limit}`,
        values: [spaceId, pageId, input.before ?? null], maxRows: limit });
      return JSON.parse(projectPublicHistoryRevisionsJson(
        Number(target.head_revision),
        JSON.stringify(rows.map((r) => ({ ...r, created_at: iso(r.created_at) }))),
      ));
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
    const requestId = bounded(input.requestId, "requestId"), spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    const check = validateHumanRevisionAction("user", "invalid_request", input.revision, true, "revision must be a positive integer");
    assertPageCheck(check);
    const revision = check.revision;
    return this.readPublicHistoryTarget(requestId, "page.public.revision", spaceId, pageId, async (tx, target) => {
      const [rev] = await tx.query<RevisionRow>({
        name: "page_public_revision_read_v1",
        text: `SELECT revision,kind,body,created_at FROM data.page_revisions
          WHERE space_id=$1 AND page_id=$2 AND revision=$3 AND kind <> 'suggestion' LIMIT 1`,
        values: [spaceId, pageId, revision], maxRows: 1 });
      if (!rev) throw new PageControlError("page_not_found", 404);
      let body = rev.body ?? "";
      if (target.storage_mode === "blocks") {
        body = revision === Number(target.head_revision)
          ? reassemblePageMarkdownFromBlocks(await readActivePageBlocks(tx, spaceId, pageId))
          : (await assemblePageRevisionBody(tx, spaceId, pageId, revision)) ?? body;
      }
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
    const requestId = bounded(input.requestId, "requestId"), spaceId = bounded(input.spaceId, "spaceId");
    const pageId = bounded(input.pageId, "pageId"), userId = bounded(input.userId, "userId"), email = guestEmail(input.email);
    const result = await this.inSpace(requestId, "page.shared.read", spaceId, async (tx) => {
      const rows = await readerTree(tx, spaceId);
      const [member] = await tx.query<QueryResultRow & { role: Actor["role"] }>({ name: "page_reader_member_v1",
        text: "SELECT role FROM data.space_members WHERE space_id=$1 AND user_id=$2 LIMIT 1", values: [spaceId, userId], maxRows: 1 });
      const memberIds = member ? (await this.accessibleTree(tx, spaceId,
        { userId, role: member.role, isAgent: false, author: { kind: "user", id: userId, label: "" } }, [pageId])).map((r) => r.page_id) : [];
      const guestIds = email ? (await tx.query<QueryResultRow & { page_id: string }>({ name: "page_reader_guest_v1",
        text: "SELECT page_id FROM data.page_guests WHERE space_id=$1 AND email=$2", values: [spaceId, email], maxRows: MAX_PAGES })).map((r) => r.page_id) : [];
      const plan = resolveSharedReadAudience(
        JSON.stringify(rows.map((r) => ({ page_id: r.page_id, parent_page_id: r.parent_page_id, access_mode: r.access_mode, published_at: r.published_at ? iso(r.published_at) : null }))),
        pageId, memberIds, guestIds, MAX_DEPTH,
      );
      if (plan.audience === "none") throw new PageControlError("page_not_found", 404);
      if (plan.audience === "guest" && input.record !== false) {
        await tx.query({ name: "page_guest_opened_v1",
          text: "UPDATE data.page_guests SET opened_at=now() WHERE space_id=$1 AND page_id=$2 AND email=$3",
          values: [spaceId, plan.shared_through_page_id ?? null, email], maxRows: 0 });
      }
      const visibleSet = new Set(plan.visible_page_ids);
      return { page: await readerPage(tx, spaceId, pageId, rows, (id) => visibleSet.has(id)), audience: plan.audience as PageReaderAudience };
    });
    await this.hydratePageAndChildPublicIds(requestId, spaceId, pageId, result.page, undefined, true);
    return result;
  }

  async sharedReadByPublicId(input: { requestId: string; publicId: string; userId: string; email: string; record?: boolean }):
    Promise<{ page: PublicPage; audience: PageReaderAudience }> {
    const requestId = bounded(input.requestId, "requestId");
    const route = await this.publicShareRoutes.resolve({ requestId, operation: "page.shared.resolve" }, "page", input.publicId);
    if (!route) throw new PageControlError("page_not_found", 404);
    const result = await this.sharedRead({ requestId, spaceId: route.spaceId, pageId: route.targetId, userId: input.userId, email: input.email, record: input.record });
    if (result.page.publicId && result.page.publicId !== route.publicId) throw new PageControlError("page_not_found", 404);
    return { ...result, page: { ...result.page, publicId: route.publicId } };
  }

  async resolveByPublicId(input: { requestId: string; publicId: string; principal: PagePrincipal; email?: string }): Promise<ShareResolveResult> {
    const requestId = bounded(input.requestId, "requestId");
    const route = await this.publicShareRoutes.resolve({ requestId, operation: "page.resolve" }, "page", input.publicId);
    if (!route) throw new PageControlError("page_not_found", 404);
    const email = input.email ? guestEmail(input.email) : null;
    return this.readInSpace(requestId, "page.resolve.target", route.spaceId, async (tx) => {
      const rows = await readerTree(tx, route.spaceId);
      let isMemberReader = false;
      try {
        const actor = await pageActor(tx, route.spaceId, input.principal, false);
        const accessible = await this.accessibleTree(tx, route.spaceId, actor, [route.targetId], [route.targetId]);
        isMemberReader = accessible.some((row) => row.page_id === route.targetId);
      } catch (error) {
        if (!(error instanceof PageControlError && (error.status === 403 || error.status === 404))) throw error;
      }
      const guestIds = !isMemberReader && input.principal.kind === "user" && email
        ? (await tx.query<QueryResultRow & { page_id: string }>({ name: "page_reader_guest_v1",
            text: "SELECT page_id FROM data.page_guests WHERE space_id=$1 AND email=$2",
            values: [route.spaceId, email], maxRows: MAX_PAGES })).map((r) => r.page_id)
        : [];
      const dec = decideResolveByPublicId(
        JSON.stringify(rows.map((r) => ({ page_id: r.page_id, parent_page_id: r.parent_page_id, access_mode: r.access_mode,
          published_at: r.published_at ? iso(r.published_at) : null, public_id: r.public_id ?? null, public_slug: r.public_slug ?? null }))),
        route.targetId, route.publicId, isMemberReader, guestIds, MAX_DEPTH,
      );
      if (!dec.ok) throw new PageControlError("page_not_found", 404);
      return { kind: "page", spaceId: route.spaceId, targetId: route.targetId, publicId: route.publicId,
        publicSlug: dec.public_slug ?? null, published: dec.published, audience: dec.audience as PageReaderAudience };
    });
  }

  async resolveShortIdsInSpace(input: { requestId: string; spaceId: string; publicIds: readonly string[] }): Promise<Map<string, string>> {
    const requestId = bounded(input.requestId, "requestId"), spaceId = bounded(input.spaceId, "spaceId");
    const routes = await this.publicShareRoutes.resolveMany({ requestId, operation: "page.short_ids.resolve" }, "page", input.publicIds);
    const out = new Map<string, string>();
    for (const [publicId, route] of routes) if (route.spaceId === spaceId) out.set(publicId, route.targetId);
    return out;
  }

  async resolveShortRoutes(input: { requestId: string; publicIds: readonly string[] }): Promise<Map<string, PublicShareRoute>> {
    return this.publicShareRoutes.resolveMany({ requestId: bounded(input.requestId, "requestId"), operation: "page.short_routes.resolve" }, "page", input.publicIds);
  }

  async isOpenToSpace(input: PageScopeInput): Promise<boolean> {
    const { principal, requestId, spaceId, pageId } = input;
    return this.readInSpace(requestId, "page.openToSpace", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, principal, false);
      const tree = await this.accessibleTree(tx, spaceId, actor, [pageId], [pageId]);
      return tree.some((row) => row.page_id === pageId && row.openToAll);
    });
  }

  async sharing(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal }): Promise<{ sharing: PageSharing }> {
    const requestId = bounded(input.requestId, "requestId"), spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    const { sharing } = await this.readInSpace(requestId, "page.sharing", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      requireSharer(actor);
      return { sharing: await this.sharingOf(tx, spaceId, actor, pageId) };
    });
    if (!sharing.publicId) sharing.publicId = await this.ensurePagePublicId(requestId, spaceId, pageId);
    return { sharing };
  }

  private async sharingOf(tx: DatabaseTransaction, spaceId: string, actor: Actor, pageId: string): Promise<PageSharing> {
    const tree = await this.accessibleTree(tx, spaceId, actor, "all", [pageId]);
    if (!tree.some((item) => item.page_id === pageId)) throw new PageControlError("page_not_found", 404);
    const people = await tx.query<QueryResultRow & { user_id: string; access: "read" | "edit"; display_name: string | null; email: string | null }>({
      name: "page_sharing_people_v1",
      text: `SELECT a.subject_id AS user_id, a.access, m.display_name, m.email FROM data.page_access a
        JOIN data.space_members m ON m.space_id=a.space_id AND m.user_id=a.subject_id
        WHERE a.space_id=$1 AND a.page_id=$2 AND a.subject_kind='user' ORDER BY a.created_at, a.subject_id`,
      values: [spaceId, pageId], maxRows: 500 });
    const guests = await tx.query<QueryResultRow & { email: string; created_at: Date | string; opened_at: Date | string | null }>({
      name: "page_sharing_guests_v1",
      text: "SELECT email, created_at, opened_at FROM data.page_guests WHERE space_id=$1 AND page_id=$2 ORDER BY created_at, email",
      values: [spaceId, pageId], maxRows: MAX_PAGE_GUESTS });
    const json = projectPageSharingJson(
      JSON.stringify(tree.map((r) => ({ page_id: r.page_id, parent_page_id: r.parent_page_id, access_mode: r.access_mode,
        title: r.title, openToAll: r.openToAll, published_at: r.published_at ? iso(r.published_at) : null,
        public_id: r.public_id ?? null, public_slug: r.public_slug ?? null, public_history_enabled: r.public_history_enabled === true }))),
      pageId,
      JSON.stringify(people),
      JSON.stringify(guests.map((g) => ({ email: g.email, created_at: iso(g.created_at), opened_at: g.opened_at === null ? null : iso(g.opened_at) }))),
      MAX_DEPTH, UNNAMED_PAGE,
    );
    if (!json) throw new PageControlError("page_not_found", 404);
    return JSON.parse(json) as PageSharing;
  }

  async addGuests(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; emails: readonly string[] }):
    Promise<{ sharing: PageSharing; added: string[]; title: string; spaceName: string }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId"), requestId = bounded(input.requestId, "requestId");
    const isArr = Array.isArray(input.emails);
    const check = validateGuestEmailsBatch(isArr ? input.emails.map((v) => (typeof v === "string" ? v : String(v))) : [], isArr, MAX_GUEST_EMAILS_PER_REQUEST);
    assertPageCheck(check);
    const result = await this.inSpace(requestId, "page.guests.add", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      requireSharer(actor);
      const row = await this.page(tx, spaceId, actor, pageId, "read");
      const added = await tx.query<QueryResultRow & { email: string }>({ name: "page_guests_add_v1",
        text: `INSERT INTO data.page_guests (space_id,page_id,email,invited_by_user_id,created_at)
          SELECT $1,$2,email,$4,now() FROM unnest($3::text[]) AS email
          ON CONFLICT (space_id,page_id,email) DO NOTHING RETURNING email`,
        values: [spaceId, pageId, check.emails, actor.userId], maxRows: check.emails.length });
      const [count] = await tx.query<QueryResultRow & { n: number }>({ name: "page_guests_count_v1",
        text: "SELECT count(*)::int AS n FROM data.page_guests WHERE space_id=$1 AND page_id=$2", values: [spaceId, pageId], maxRows: 1 });
      if (Number(count?.n ?? 0) > MAX_PAGE_GUESTS) {
        throw new PageControlError("page_guests_too_many", 409, `A page is shared with at most ${MAX_PAGE_GUESTS} addresses`);
      }
      const [space] = await tx.query<QueryResultRow & { name: string }>({ name: "page_guests_space_v1",
        text: "SELECT name FROM data.spaces WHERE space_id=$1", values: [spaceId], maxRows: 1 });
      return { sharing: await this.sharingOf(tx, spaceId, actor, pageId), added: added.map((item) => item.email),
        title: row.title ?? UNNAMED_PAGE, spaceName: space?.name ?? "" };
    });
    if (!result.sharing.publicId) result.sharing.publicId = await this.ensurePagePublicId(requestId, spaceId, pageId);
    return result;
  }

  async removeGuest(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; email: string }): Promise<{ sharing: PageSharing }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    const email = guestEmail(input.email);
    if (!email) throw new PageControlError("invalid_guest_email", 400, "not an email address");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.guests.remove", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      requireSharer(actor);
      await this.page(tx, spaceId, actor, pageId, "read");
      await tx.query({ name: "page_guests_remove_v1",
        text: "DELETE FROM data.page_guests WHERE space_id=$1 AND page_id=$2 AND email=$3",
        values: [spaceId, pageId, email], maxRows: 0 });
      return { sharing: await this.sharingOf(tx, spaceId, actor, pageId) };
    });
  }

  async remove(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal }):
    Promise<{ removed: boolean; programChannels: string[] }> {
    const requestId = bounded(input.requestId, "requestId"), spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    const result = await this.inSpace(requestId, "page.remove", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      this.requireStructure(actor);
      await this.page(tx, spaceId, actor, pageId, "edit");
      const child = await tx.query({ name: "page_has_child_v1",
        text: "SELECT 1 FROM data.pages WHERE space_id=$1 AND parent_page_id=$2 LIMIT 1", values: [spaceId, pageId], maxRows: 1 });
      if (child.length) throw new PageControlError("page_has_children", 409, "Move or remove its child pages first");
      for (const table of PAGE_REMOVE_DIRECT_TABLES) {
        await tx.query({ name: `page_remove_${table.slice(5)}_v1`,
          text: `DELETE FROM ${table} WHERE space_id=$1 AND page_id=$2`, values: [spaceId, pageId], maxRows: 0 });
      }
      await tx.query({ name: "page_remove_document_comments_detach_v1",
        text: `UPDATE data.document_comments
          SET restricted_page_ids = array_remove(restricted_page_ids, $2),
              source_spans_json = COALESCE(
                (SELECT jsonb_agg(span) FROM jsonb_array_elements(source_spans_json) AS span
                 WHERE NOT (span->'source'->>'kind' = 'page' AND span->'source'->>'pageId' = $2)), '[]'::jsonb),
              cross_source = EXISTS (
                SELECT 1 FROM jsonb_array_elements(source_spans_json) AS span
                WHERE span->'source'->>'kind' = 'page' AND span->'source'->>'pageId' IS DISTINCT FROM $2),
              version = version + 1, updated_at = clock_timestamp()
          WHERE space_id = $1 AND (restricted_page_ids @> ARRAY[$2::text]
            OR source_spans_json @> jsonb_build_array(jsonb_build_object('source', jsonb_build_object('kind', 'page', 'pageId', $2::text))))`,
        values: [spaceId, pageId], maxRows: 0 });
      await tx.query({ name: "page_remove_document_comments_orphan_v1",
        text: `DELETE FROM data.document_comments WHERE space_id = $1 AND anchor_block_id IS NULL AND source_spans_json = '[]'::jsonb`,
        values: [spaceId], maxRows: 0 });
      await tx.query({ name: "page_remove_document_settled_ops_v1",
        text: `DELETE FROM data.document_settled_ops WHERE space_id = $1 AND (doc_id = $2 OR doc_id IN (
          SELECT message_id FROM data.messages WHERE space_id = $1 AND container_kind = 'page' AND home_container_id = $2))`,
        values: [spaceId, pageId], maxRows: 0 });
      await tx.query({ name: "page_remove_container_block_events_v1",
        text: `DELETE FROM data.container_block_events WHERE space_id = $1 AND (container_id = $2 OR block_id IN (
          SELECT message_id FROM data.messages WHERE space_id = $1 AND container_kind = 'page' AND home_container_id = $2))`,
        values: [spaceId, pageId], maxRows: 0 });
      await removePageBlocks(tx, spaceId, pageId);
      const removed = await tx.query({ name: "page_remove_v1",
        text: "DELETE FROM data.pages WHERE space_id=$1 AND page_id=$2 RETURNING page_id", values: [spaceId, pageId], maxRows: 1 });
      const programChannels = (await tx.query<QueryResultRow & { channel_id: string }>({ name: "page_remove_norn_programs_v2",
        text: `UPDATE data.norn_programs SET stop_reason='Removed with its page',updated_at=clock_timestamp()
          WHERE space_id=$1 AND page_id=$2 AND state='running' AND (stop_reason IS NULL OR stop_reason=$3) RETURNING channel_id`,
        values: [spaceId, pageId, "Removed from its page"], maxRows: 200 })).map((row) => String(row.channel_id));
      return { removed: removed.length === 1, programChannels };
    });
    if (result.removed) {
      await this.publicShareRoutes.deleteRoutesAndEngagement(
        { requestId, operation: "page.remove.public_routes_purge" }, { kind: "page", spaceId, targetIds: [pageId] });
    }
    return result;
  }

  async purge(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    needle: string; replacement?: string }): Promise<{ redactedRevisions: number }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    const needle = bounded(input.needle, "needle", 10_000), replacement = input.replacement ?? "[redacted]";
    return this.inSpace(bounded(input.requestId, "requestId"), "page.purge", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      if (actor.role !== "owner" && actor.role !== "admin") throw new PageControlError("page_purge_admin_only", 403);
      await this.page(tx, spaceId, actor, pageId, "read");
      const [row] = await tx.query<QueryResultRow & { n: number }>({ name: "page_purge_v2",
        text: `WITH invalidate AS (UPDATE data.pages SET crdt_state=NULL WHERE space_id=$1 AND page_id=$2),
          redacted AS (UPDATE data.page_revisions SET body=replace(body,$3,$4)
          WHERE space_id=$1 AND page_id=$2 AND strpos(body,$3) > 0 RETURNING 1) SELECT count(*)::int AS n FROM redacted`,
        values: [spaceId, pageId, needle, replacement], maxRows: 1 });
      await tx.query({ name: "page_purge_forget_derivations_v1",
        text: `UPDATE data.page_revisions SET changed_blocks=NULL, blame=NULL
          WHERE space_id=$1 AND page_id=$2 AND (changed_blocks IS NOT NULL OR blame IS NOT NULL)`,
        values: [spaceId, pageId], maxRows: 0 });
      const redactedBlocks = await purgePageBlocks(tx, spaceId, pageId, needle, replacement);
      return { redactedRevisions: Math.max(Number(row?.n ?? 0), redactedBlocks) };
    });
  }

  async getLink(input: { requestId: string; spaceId: string; principal: PagePrincipal; linkId: string; requireEdit?: boolean }): Promise<{ link: PageLink }> {
    const spaceId = bounded(input.spaceId, "spaceId"), linkId = bounded(input.linkId, "linkId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.link.get", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const found = await this.requireLinkForActor(tx, spaceId, actor, linkId, input.requireEdit ? "edit" : "read");
      await this.requireConversationReaders(tx, spaceId, found.conversation_id, actor, input.principal);
      return { link: linkOf(found) };
    });
  }

  async resolveLink(input: { requestId: string; spaceId: string; principal: PagePrincipal; linkId: string; resolved: boolean }): Promise<{ link: PageLink }> {
    const spaceId = bounded(input.spaceId, "spaceId"), linkId = bounded(input.linkId, "linkId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.link.resolve", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.requireLinkForActor(tx, spaceId, actor, linkId, "edit");
      const [row] = await tx.query<LinkRow>({ name: "page_link_resolve_v1",
        text: `UPDATE data.page_links SET resolved_at=CASE WHEN $3 THEN COALESCE(resolved_at, now()) END
          WHERE space_id=$1 AND link_id=$2 RETURNING ${LINK_COLUMNS}`,
        values: [spaceId, linkId, input.resolved], maxRows: 1 });
      return { link: linkOf(row!) };
    });
  }

  async listComments(input: PageScopeInput & { includeResolved?: boolean }): Promise<{ comments: PageComment[] }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.comments.list", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.page(tx, spaceId, actor, pageId, "read");
      return { comments: await listPageCommentsInTx(tx, spaceId, pageId, Boolean(input.includeResolved)) };
    });
  }

  async pageCommentDocumentInTx(tx: DatabaseTransaction, input: Pick<PageScopeInput, "spaceId" | "pageId" | "principal">) {
    const { spaceId, pageId, principal } = input;
    const actor = await pageActor(tx, spaceId, principal, false);
    await this.page(tx, spaceId, actor, pageId, "read");
    const { locked, headBody } = await this.lockPageHead(tx, spaceId, pageId);
    if (!locked || headBody === null) throw new PageControlError("revision_conflict", 409);
    const document = openDocumentCrdt(headBody, locked.crdt_state);
    if (!locked.crdt_state) {
      await tx.query({ name: "page_comment_bind_document_v1",
        text: "UPDATE data.pages SET crdt_state=$3 WHERE space_id=$1 AND page_id=$2",
        values: [spaceId, pageId, document.encode()], maxRows: 0 });
    }
    return { body: headBody, revision: Number(locked.head_revision), document };
  }

  async createComment(input: PageScopeInput & { blockId?: string; anchor?: PageLinkAnchor | null; body: unknown }): Promise<{ comment: PageComment }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    const anchor = input.anchor ? linkAnchor(input.anchor) : null;
    return this.inSpace(bounded(input.requestId, "requestId"), "page.comment.create", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      let bound = anchor;
      if (anchor && (anchor.range || input.anchor?.passage)) {
        const { body, document } = await this.pageCommentDocumentInTx(tx, { spaceId, pageId, principal: input.principal });
        bound = await bindPageComment(body, anchor, input.anchor!, document);
      } else await this.page(tx, spaceId, actor, pageId, "read");
      return { comment: await createPageCommentInTx(tx, { spaceId, pageId, blockId: blockId(input.blockId), anchor: bound, body: input.body, author: actor.author }) };
    });
  }

  async replyComment(input: PageScopeInput & { commentId: string; body: unknown }): Promise<{ comment: PageComment }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId"), commentId = bounded(input.commentId, "commentId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.comment.reply", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.page(tx, spaceId, actor, pageId, "read");
      return { comment: await replyPageCommentInTx(tx, { spaceId, pageId, commentId, body: input.body, author: actor.author }) };
    });
  }

  async updateComment(input: PageScopeInput & { commentId: string; status?: PageCommentStatus; promotedConversationId?: string }): Promise<{ comment: PageComment }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId"), commentId = bounded(input.commentId, "commentId");
    const promotedConversationId = input.promotedConversationId !== undefined ? bounded(input.promotedConversationId, "promotedConversationId") : undefined;
    const guard = planCommentUpdateGuard(input.status !== undefined, input.principal.kind, Boolean(input.principal.kind === "agent" && input.principal.runProof));
    return this.inSpace(bounded(input.requestId, "requestId"), "page.comment.update", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const { canEdit } = await this.page(tx, spaceId, actor, pageId, guard.needs_edit ? "edit" : "read");
      if (promotedConversationId !== undefined) {
        const readers = guard.include_agent_reader
          ? [{ kind: "agent" as const, id: input.principal.id }, { kind: "user" as const, id: actor.userId }]
          : [{ kind: "user" as const, id: actor.userId }];
        for (const reader of readers) {
          await requireChannelCapability(tx, { capability: "message_content_read", channelId: promotedConversationId,
            spaceId, principal: reader, error: (failure) => new PageControlError(failure.code, failure.status) });
        }
      }
      const comment = await updatePageCommentInTx(tx, {
        spaceId, pageId, commentId, canEdit, actorLabel: actor.author.label,
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(promotedConversationId !== undefined ? { promotedConversationId } : {}),
      });
      return { comment };
    });
  }

  async link(input: { requestId: string; spaceId: string; principal: PagePrincipal; conversationId: string;
    pageId: string; blockId?: string; source: "jev" | "reference" | "manual" | "migration"; anchor?: PageLinkAnchor | null }): Promise<{ link: PageLink }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    if (!isValidPageLinkSource(input.source)) throw new PageControlError("invalid_request", 400, "source is invalid");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.link", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.page(tx, spaceId, actor, pageId, "read");
      const link = await this.recordLink(tx, spaceId, actor, input.principal,
        { conversationId: input.conversationId, pageId, blockId: blockId(input.blockId), source: input.source, anchor: input.anchor ?? null });
      await tx.query({ name: "page_unlink_clear_v1",
        text: "DELETE FROM data.page_unlinks WHERE space_id=$1 AND conversation_id=$2 AND page_id=$3",
        values: [spaceId, link.conversationId, pageId], maxRows: 0 });
      return { link };
    });
  }

  async linkReferences(input: { requestId: string; conversationId: string; principal: PagePrincipal;
    pageIds: string[]; shortPageIds?: readonly string[] }): Promise<{ linked: string[] }> {
    const { direct_page_ids: directPageIds, short_page_ids: shortIds } = filterLinkReferenceIds(input.pageIds, [...(input.shortPageIds ?? [])]);
    if (directPageIds.length === 0 && shortIds.length === 0) return { linked: [] };
    const conversationId = bounded(input.conversationId, "conversationId"), requestId = bounded(input.requestId, "requestId");
    const route = await new PostgresChannelSpaceDirectory(this.database).resolve({ requestId, operation: "page.references.resolve" }, conversationId);
    if (!route) return { linked: [] };
    const resolvedShort = shortIds.length > 0 ? await this.resolveShortIdsInSpace({ requestId, spaceId: route.spaceId, publicIds: shortIds }) : new Map<string, string>();
    const pageIds = mergeUniqueCappedIds(directPageIds, [...resolvedShort.values()], 10);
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
    const spaceId = bounded(input.spaceId, "spaceId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.unlink", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      const [link] = await tx.query<QueryResultRow & { page_id: string; conversation_id: string }>({ name: "page_link_find_v1",
        text: "SELECT page_id, conversation_id FROM data.page_links WHERE space_id=$1 AND link_id=$2",
        values: [spaceId, bounded(input.linkId, "linkId")], maxRows: 1 });
      if (!link) return { removed: false };
      await this.page(tx, spaceId, actor, link.page_id, "read");
      await requireChannelCapability(tx, { capability: "message_active_command", channelId: link.conversation_id,
        spaceId, principal: { kind: "user", id: actor.userId }, error: (failure) => new PageControlError(failure.code, failure.status) });
      const rows = await tx.query({ name: "page_link_remove_v1",
        text: "DELETE FROM data.page_links WHERE space_id=$1 AND link_id=$2 RETURNING link_id",
        values: [spaceId, input.linkId], maxRows: 1 });
      return { removed: rows.length === 1 };
    });
  }

  async unlinkPage(input: { requestId: string; spaceId: string; principal: PagePrincipal; conversationId: string; pageId: string }): Promise<{ removed: number }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId"), conversationId = bounded(input.conversationId, "conversationId");
    const guard = planCommentUpdateGuard(false, input.principal.kind, Boolean(input.principal.kind === "agent" && input.principal.runProof));
    return this.inSpace(bounded(input.requestId, "requestId"), "page.unlink_page", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      await this.page(tx, spaceId, actor, pageId, "read");
      const readers = guard.include_agent_reader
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
            SET unlinked_by_kind=EXCLUDED.unlinked_by_kind, unlinked_by_id=EXCLUDED.unlinked_by_id, unlinked_at=clock_timestamp()`,
        values: [spaceId, conversationId, pageId, input.principal.kind, input.principal.id], maxRows: 0 });
      return { removed: removed.length };
    });
  }

  async links<Described = never>(input: { requestId: string; spaceId: string; principal: PagePrincipal;
    pageId?: string; conversationId?: string;
    describe?: (tx: DatabaseTransaction, userId: string, links: PageLink[]) => Promise<Described> }):
    Promise<{ links: PageLink[]; described?: Described }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    assertPageCheck(validatePageLinksQuery(Boolean(input.pageId), Boolean(input.conversationId)));
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.links", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      if (input.pageId) {
        const access = await this.accessibleTree(tx, spaceId, actor, [], [input.pageId]);
        if (!access.some((row) => row.page_id === input.pageId)) throw new PageControlError("page_not_found", 404);
      }
      if (input.conversationId) {
        await requireChannelCapability(tx, { capability: "message_content_read",
          channelId: bounded(input.conversationId, "conversationId"), spaceId,
          principal: { kind: "user", id: actor.userId }, error: (failure) => new PageControlError(failure.code, failure.status) });
      }
      const rows = await linkRows(tx, spaceId, input.pageId ?? null, input.conversationId ?? null);
      const pageIds = [...new Set(rows.map((row) => row.page_id))];
      const readable = new Set(input.pageId ? [input.pageId] : (await this.accessibleTree(tx, spaceId, actor, [], pageIds)).map((row) => row.page_id));
      const visible = new Set(input.pageId ? (await tx.query<QueryResultRow & { channel_id: string }>({
        name: "page_link_conversations_visible_v1",
        text: `SELECT c.channel_id FROM data.channels c WHERE c.space_id=$1 AND c.channel_id = ANY($2::text[])
          AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c", principalKindSql: "'user'", principalIdSql: "$3" })}`,
        values: [spaceId, [...new Set(rows.map((row) => row.conversation_id))], actor.userId], maxRows: MAX_LINKS,
      })).map((row) => row.channel_id) : rows.map((row) => row.conversation_id));
      const out = rows.filter((row) => readable.has(row.page_id) && visible.has(row.conversation_id)).map(linkOf);
      return input.describe ? { links: out, described: await input.describe(tx, actor.userId, out) } : { links: out };
    });
  }

  async agentsOnPages<Described = never>(input: { requestId: string; spaceId: string; principal: PagePrincipal;
    describe?: (tx: DatabaseTransaction, userId: string, discussions: string[]) => Promise<Described> }):
    Promise<{ pages: Array<{ pageId: string; agents: PageTreeAgent[]; discussions: string[] }>; described?: Described }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.agents", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const tree = await this.accessibleTree(tx, spaceId, actor, []);
      const readableIds = tree.map((row) => row.page_id);
      const readable = new Set(readableIds);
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
            SELECT pl.page_id, pl.conversation_id, pl.block_id, pl.last_seen_at,
                CASE WHEN pl.source='edit' OR pl.last_edited_at IS NOT NULL THEN 'edit' ELSE pl.source END AS source
              FROM live_channels lc JOIN data.page_links pl ON pl.space_id=$1 AND pl.conversation_id=lc.channel_id
              WHERE (pl.source IN ('read','edit') OR pl.last_edited_at IS NOT NULL) AND pl.last_seen_at>=lc.earliest_live_created_at
            UNION ALL
            SELECT t.page_id, t.conversation_id, t.block_id, t.created_at AS last_seen_at,
                CASE WHEN t.verb='editing' THEN 'edit' ELSE 'read' END AS source
              FROM live_channels lc JOIN data.page_cursor_trail t ON t.space_id=$1 AND t.conversation_id=lc.channel_id
              WHERE t.actor_kind='agent' AND t.verb IN ('reading','editing') AND t.created_at>=lc.earliest_live_created_at
                AND NOT EXISTS (SELECT 1 FROM data.page_unlinks u
                  WHERE u.space_id=t.space_id AND u.conversation_id=t.conversation_id AND u.page_id=t.page_id)
          ) src
          ORDER BY src.page_id, src.conversation_id, CASE WHEN src.source='edit' THEN 0 ELSE 1 END, src.last_seen_at DESC
          LIMIT ${MAX_LINKS}`,
        values: [spaceId, actor.userId], maxRows: MAX_LINKS });
      const open = await tx.query<QueryResultRow & { page_id: string; conversation_id: string }>({
        name: "page_open_discussions_v1",
        text: `SELECT pl.page_id, pl.conversation_id, max(pl.last_seen_at) AS seen
          FROM data.page_links pl JOIN data.channels c ON c.space_id=pl.space_id AND c.channel_id=pl.conversation_id
          WHERE pl.space_id=$1 AND pl.anchor_json IS NOT NULL AND pl.resolved_at IS NULL
            AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c", principalKindSql: "'user'", principalIdSql: "$2" })}
          GROUP BY pl.page_id, pl.conversation_id ORDER BY seen DESC LIMIT ${MAX_LINKS}`,
        values: [spaceId, actor.userId], maxRows: MAX_LINKS });
      const visible = rows.filter((row) => readable.has(row.page_id));
      const presence = await loadPageLiveAgents(tx, spaceId, visible.map((row) => row.conversation_id));
      const presenceObj: Record<string, unknown[]> = {};
      for (const [cid, agents] of presence) {
        presenceObj[cid] = agents.map((a) => ({ ...a, connectedAtMs: Date.parse(a.connectedAt) }));
      }
      const assembled = JSON.parse(assembleAgentsOnPagesJson(
        JSON.stringify(visible.map((r) => ({ page_id: r.page_id, conversation_id: r.conversation_id, block_id: r.block_id, last_seen_ms: Date.parse(iso(r.last_seen_at)), source: r.source }))),
        JSON.stringify(open), readableIds, JSON.stringify(presenceObj),
      )) as { pages: Array<{ pageId: string; agents: PageTreeAgent[]; discussions: string[] }>; sectionedPageIds: string[]; allDiscussions: string[] };
      const sectionedSet = new Set(assembled.sectionedPageIds);
      const sectioned = tree.filter((row) => sectionedSet.has(row.page_id));
      if (sectioned.length > 0) {
        const byPage = new Map(assembled.pages.map((p) => [p.pageId, p.agents]));
        const heads = await tx.query<QueryResultRow & { page_id: string; body: string | null }>({
          name: "page_agent_sections_v1",
          text: `SELECT r.page_id, r.body FROM data.page_revisions r
            JOIN unnest($2::text[], $3::bigint[]) AS head(page_id, revision) ON r.page_id=head.page_id AND r.revision=head.revision
            WHERE r.space_id=$1`,
          values: [spaceId, sectioned.map((r) => r.page_id), sectioned.map((r) => String(r.head_revision))], maxRows: sectioned.length });
        for (const head of heads) {
          const sections = (body: string) => new Map(pageBlocks(body).map((b) => [b.id, b.title]));
          const agents = byPage.get(head.page_id) ?? [];
          let titles = sections(head.body ?? "");
          if (agents.some((a) => a.blockId && !titles.has(a.blockId))) titles = sections(canonicalPageMarkdown(head.body ?? ""));
          for (const a of agents) {
            const section = a.blockId ? titles.get(a.blockId) : undefined;
            if (section) a.section = section;
          }
        }
      }
      return input.describe ? { pages: assembled.pages, described: await input.describe(tx, actor.userId, assembled.allDiscussions) } : { pages: assembled.pages };
    });
  }
}
