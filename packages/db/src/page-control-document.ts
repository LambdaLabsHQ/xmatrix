import { reanchorSourceSpansInTx } from "./document-source-spans.js";
import { openDocumentCrdt, sourceEdits, type TreeEdit } from "./document-crdt.js";
import { storedIso as iso } from "./stored-values.js";
import type { QueryResultRow } from "pg";
import { derivePublicSlugFromTitle, extractParagraphExcerptAtOffset, pageBlocks, pageChangeGist, pagePublishGateStatus, pageTitleLine, reassemblePageMarkdownFromBlocks } from "@xmatrix/protocol";
import { canonicalPageMarkdown } from "@xmatrix/protocol/page-document";
import {
  checkBracketedEditWindowMatch, checkPageMoveCycle, collectBlameConversationIds,
  collectBlameNamedRevisions, decidePageAccessQuery, filterNornTaggedBlockBodiesJson,
  mergeSearchCandidatesJson, planCommitEdit, planCommitEditTrailEntriesJson,
  planCommitStorageMode, planConversationPages, planOpenBundlePrefetch,
  planPagePublishTransition, planPromoteRevision, validateHumanReadActor,
  validateHumanRevisionAction, validatePageCreateAccess, validatePageSearchQuery,
  validatePageUpdateInput,
} from "#mbt/page_message_control";
import { assemblePageHeadBodies, assemblePageHeadBody, assemblePageRevisionBody, commitPageBlockDiff, readActivePageBlocks, seedPageBlocks, splitAndVerifyPageBlocks, type StoredPageBlock } from "./page-block-storage.js";
import { assemblePageMessageEdits, executeHumanMemoryContextInTx, executeOpenBundleEditsAndPagesInTx, queryMessageEditsWithWindowInTx, readHumanOpenBundleGateAndEditsInTx, readHumanOpenBundleGateInTx, sanitizePageEditCursorAnchor, type CrossSpaceReadNoticeSeed, type ReadOpenBundleEditsAndPagesInput, type ReadOpenBundleEditsAndPagesResult } from "./page-bundle-batch-read.js";
import type { DatabasePlacementContext } from "./context.js";
import type { DatabaseTransaction } from "./contracts.js";
import { retryTransactionBeforeCommit } from "./transaction-recovery.js";
import { channelCapabilityPredicate, requireChannelCapability } from "./channel-capability-policy.js";
import { PostgresChannelSpaceDirectory } from "./placement.js";
import { generatePublicShareId, resolvePublicSlugUpdate } from "./public-share-routes.js";
import { queryRestrictedSubtreePageIds, syncPagePublicationRoute } from "./page-public-read.js";
import { deriveChangedBlocksForWrite, keepSectionChanges, readRevisionBodies, walkSectionChanges, type SectionRevisionRow } from "./page-section-changes.js";
import { baseRevisionForChange, buildPageRecentChangeEntries, clampRecentChangesLimit } from "./page-recent-changes.js";
import { keepBlames, walkBlame, type BlameRevisionRow } from "./page-blame.js";
import type { PageAuthor, PageBlame, PageBlockAwareness, PageCursorTrailEntry, PageCursorTrailScope, PageCursorTrailVerb, PageDocument, PageEditCursorAnchor, PageLatestResult, PageLink, PageMessageEdit, PageRecentChange, PageRecentChangesFeed, PageResultKind, PageRevision, PageRevisionMoment, PageSearchHit, PageSummary } from "@xmatrix/protocol";
import { insertPageCursorTrailInTx, listConversationCursorTrailCandidatePageIdsInTx, listConversationCursorTrailInTx, type InsertPageCursorTrailInput } from "./page-cursor-trail.js";
import { activeSpaceContext } from "./active-space.js";
import { reanchorPageCommentsInTx } from "./page-comments.js";
import { importNotionPagesInTx, inspectNotionImportTargetInTx, prepareNotionImportBatch, type NotionImportPagesInput, type NotionImportTargetInspection } from "./page-notion-import.js";
import type { NotionMigrationBatchResponse } from "@xmatrix/protocol";
import { notionMigratedPageId } from "@xmatrix/protocol";
import {
  BLOCK_UPDATE_REVISIONS, CO_WRITING_WAKE_ENDED_DAYS, MAX_BLAME_CONVERSATIONS, MAX_CONVERSATION_PAGES,
  MAX_DEPTH, MAX_GIT_REVISIONS, MAX_HISTORY, MAX_LINKS, MAX_PAGES, MAX_PAGE_EDIT_MESSAGES,
  MAX_PAGE_EDIT_REVISIONS, MAX_RECENT_CHANGES, MAX_WAITING_SUGGESTIONS, PAGE_SEARCH_RESULT_LIMIT,
  PageControlError, PostgresPageRepositoryCore, RECENT_CHANGES, RECENT_CHANGE_SPARES, REVISION_META_COLUMNS,
  SUGGESTION_WAIT_DAYS, UNNAMED_PAGE, blockId, bounded, dedupeAuthors, linkOf, linkRows, namedPageBody,
  openToEveryMember, pageActor, pageBody, pagePositionBetween, pageScope, pageSearchHit, pageSearchTerms,
  readPageEditWindow, resolveAccessibleTreeRows, resolvedPageTitle, revisionOf, validAuthor,
  type Actor, type CoWritingInput, type LinkRow, type PageCommit, type PagePrincipal, type RevisionRow, type TreeRow,
} from "./page-control-shared.js";

type SourceEdit = { from: number; to: number; insert: string };

function assertDocCheck(check: { ok: boolean; error_code?: string; error_status: number; error_message?: string }): void {
  if (!check.ok) throw new PageControlError(check.error_code ?? "invalid_request", check.error_status, check.error_message);
}

export class PostgresPageDocumentRepository extends PostgresPageRepositoryCore {
  protected async lockPageHead(tx: DatabaseTransaction, spaceId: string, pageId: string) {
    const [locked] = await tx.query<QueryResultRow & {
      crdt_state?: Uint8Array | null; head_revision: string | number; storage_mode: "legacy" | "blocks" | null;
      head_body: string | null; head_authors_json: PageAuthor[] | null;
    }>({
      name: "page_head_lock_v3",
      text: `SELECT p.crdt_state, p.head_revision, p.storage_mode, r.body AS head_body, r.authors_json AS head_authors_json
        FROM data.pages p
        LEFT JOIN data.page_revisions r ON r.space_id = p.space_id AND r.page_id = p.page_id AND r.revision = p.head_revision
        WHERE p.space_id=$1 AND p.page_id=$2 FOR UPDATE OF p`,
      values: [spaceId, pageId], maxRows: 1 });
    const currentStorageMode: "legacy" | "blocks" = locked?.storage_mode === "blocks" ? "blocks" : "legacy";
    const existingBlocks = currentStorageMode === "blocks" ? await readActivePageBlocks(tx, spaceId, pageId) : null;
    const headBody = existingBlocks !== null ? reassemblePageMarkdownFromBlocks(existingBlocks) : (locked?.head_body ?? null);
    return { locked, currentStorageMode, existingBlocks, headBody };
  }

  async spaceOfConversation(input: { requestId: string; conversationId: string; principal: PagePrincipal }): Promise<{ spaceId: string }> {
    return this.readInConversation(input, "page.conversation.space", async (_tx, spaceId) => ({ spaceId }));
  }

  async conversationPages(input: { requestId: string; conversationId: string; principal: PagePrincipal }):
    Promise<{ spaceId: string; pages: PageDocument[]; readOnlyPageIds: string[] }> {
    return this.readInConversation(input, "page.conversation.pages", async (tx, spaceId, actor) => {
      const tree = new Map((await this.accessibleTree(tx, spaceId, actor)).map((row) => [row.page_id, row]));
      const links = await linkRows(tx, spaceId, null, input.conversationId);
      const { page_ids: pageIds, read_only_page_ids: readOnlyPageIds } = planConversationPages(
        [...tree.keys()], links.map((l) => l.page_id), links.map((l) => l.source), MAX_CONVERSATION_PAGES,
      );
      if (pageIds.length === 0) return { spaceId, pages: [], readOnlyPageIds: [] };
      const revisions = new Map((await tx.query<RevisionRow & { page_id: string }>({
        name: "page_head_revisions_v1",
        text: `SELECT r.page_id,r.revision,r.kind,r.body,r.authors_json,r.conversation_ids,r.based_on_revision,r.created_at
          FROM data.page_revisions r JOIN unnest($2::text[], $3::bigint[]) AS head(page_id, revision)
            ON r.page_id=head.page_id AND r.revision=head.revision WHERE r.space_id=$1`,
        values: [spaceId, pageIds, pageIds.map((pid) => String(tree.get(pid)!.head_revision))], maxRows: pageIds.length,
      })).map((row) => [row.page_id, row]));
      const blockPageIds = pageIds.filter((pid) => tree.get(pid)?.storage_mode === "blocks" && !(revisions.get(pid)?.body));
      const blockBodies = blockPageIds.length > 0 ? await assemblePageHeadBodies(tx, spaceId, blockPageIds) : new Map<string, string>();
      return {
        spaceId, readOnlyPageIds,
        pages: pageIds.map((pid) => {
          const rev = revisions.get(pid);
          if (!rev) throw new PageControlError("page_revision_not_found", 404);
          return { ...this.summary(tree.get(pid)!), body: blockBodies.get(pid) ?? rev.body ?? "", revisionInfo: revisionOf(rev) };
        }),
      };
    });
  }

  private async readBracketedPageEditsInTx(
    tx: DatabaseTransaction, spaceId: string, actor: Actor, conversationId: string, messageIds: string[],
    extraTreeIds: readonly string[] = [],
    initialWindow?: { contentAuthority: { protocolVersion: 1; contentRevision: number }; editedIds: string[] },
    initialTree?: { treeById: Map<string, TreeRow>; checkedIds: ReadonlySet<string> },
  ): Promise<{ spaceId: string; edits: PageMessageEdit[]; contentAuthority: { protocolVersion: 1; contentRevision: number };
    treeById?: Map<string, TreeRow>; checkedIds?: ReadonlySet<string> }> {
    let window = initialWindow ?? await readPageEditWindow(tx, spaceId, conversationId);
    let treeById: Map<string, TreeRow> | undefined;
    let checkedIds: ReadonlySet<string> | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      const { contentAuthority, editedIds } = window;
      if (!messageIds.length || !editedIds.length) {
        return { spaceId, edits: [], contentAuthority, ...(attempt === 0 && initialTree ? initialTree : {}) };
      }
      const unionIds = extraTreeIds.length > 0 ? [...new Set([...editedIds, ...extraTreeIds])] : editedIds;
      if (attempt === 0 && initialTree && unionIds.every((id) => initialTree.checkedIds.has(id))) {
        treeById = initialTree.treeById;
        checkedIds = initialTree.checkedIds;
      } else {
        treeById = new Map((await this.accessibleTree(tx, spaceId, actor, unionIds, unionIds)).map((row) => [row.page_id, row]));
        checkedIds = new Set(unionIds);
      }
      const read = await this.readMessageEditsWithWindow(tx, spaceId, conversationId, messageIds, editedIds, treeById);
      window = read.window;
      if (checkBracketedEditWindowMatch(contentAuthority.contentRevision, editedIds, window.contentAuthority.contentRevision, window.editedIds)) {
        return { spaceId, edits: read.edits, contentAuthority, treeById, checkedIds };
      }
    }
    throw new PageControlError("page_edit_window_changed", 409);
  }

  private async resolveHumanGate(tx: DatabaseTransaction, spaceId: string, conversationId: string,
    principal: PagePrincipal, staticCandidateIds: readonly string[]) {
    const gate = await readHumanOpenBundleGateInTx(tx, {
      spaceId, conversationId, userId: principal.id, maxLinks: MAX_LINKS, staticCandidateIds, maxPages: MAX_PAGES });
    const actor = this.humanReadActor(principal, gate.role, gate.channelAuthorized);
    if (gate.contentRevision === null) throw new PageControlError("invalid_content_revision", 503);
    const unionIds = [...new Set([...gate.editedIds, ...staticCandidateIds])];
    const resolved = unionIds.length > 0 ? await resolveAccessibleTreeRows(tx, spaceId, actor, unionIds, gate.treeRows) : [];
    return {
      actor,
      initialWindow: { contentAuthority: { protocolVersion: 1 as const, contentRevision: gate.contentRevision }, editedIds: gate.editedIds },
      initialTree: { treeById: new Map(resolved.map((row) => [row.page_id, row])), checkedIds: new Set(unionIds) },
    };
  }

  async conversationPageEdits(input: { requestId: string; conversationId: string; messageIds: readonly string[];
    principal: PagePrincipal; spaceId?: string }): Promise<{ spaceId: string; edits: PageMessageEdit[]; contentAuthority: { protocolVersion: 1; contentRevision: number } }> {
    const messageIds = [...new Set(input.messageIds.map((id) => bounded(id, "messageId")))];
    if (messageIds.length > MAX_PAGE_EDIT_MESSAGES) throw new PageControlError("invalid_request", 400, `at most ${MAX_PAGE_EDIT_MESSAGES} messages`);
    if (input.principal.kind === "user" && input.spaceId) {
      const spaceId = bounded(input.spaceId, "spaceId"), conversationId = bounded(input.conversationId, "conversationId");
      return this.readInSpace(bounded(input.requestId, "requestId"), "page.conversation.edits", spaceId, async (tx) => {
        const { actor, initialWindow, initialTree } = await this.resolveHumanGate(tx, spaceId, conversationId, input.principal, []);
        const { edits, contentAuthority } = await this.readBracketedPageEditsInTx(tx, spaceId, actor, conversationId, messageIds, [], initialWindow, initialTree);
        return { spaceId, edits, contentAuthority };
      });
    }
    return this.readInConversation(input, "page.conversation.edits", async (tx, spaceId, actor) => {
      const { edits, contentAuthority } = await this.readBracketedPageEditsInTx(tx, spaceId, actor, input.conversationId, messageIds);
      return { spaceId, edits, contentAuthority };
    });
  }

  private async readMessageEditsWithWindow(tx: DatabaseTransaction, spaceId: string, conversationId: string,
    messageIds: string[], editedIds: string[], treeById: ReadonlyMap<string, TreeRow>): Promise<{
      edits: PageMessageEdit[]; window: { contentAuthority: { protocolVersion: 1; contentRevision: number }; editedIds: string[] };
    }> {
    const tree = new Map<string, TreeRow>();
    for (const pageId of editedIds) { const row = treeById.get(pageId); if (row) tree.set(pageId, row); }
    if (tree.size === 0) return { edits: [], window: await readPageEditWindow(tx, spaceId, conversationId) };
    const { contentRevision, editedIds: nextEditedIds, rows } = await queryMessageEditsWithWindowInTx(tx, {
      spaceId, conversationId, messageIds, pageIds: [...tree.keys()], maxEditRevisions: MAX_PAGE_EDIT_REVISIONS, maxLinks: MAX_LINKS });
    if (contentRevision === null) throw new PageControlError("invalid_content_revision", 503);
    return {
      edits: assemblePageMessageEdits(rows, (pageId) => this.summary(tree.get(pageId)!).title),
      window: { contentAuthority: { protocolVersion: 1, contentRevision }, editedIds: nextEditedIds },
    };
  }

  private async readConversationTrailInTx(tx: DatabaseTransaction, spaceId: string, conversationId: string,
    actor: Actor, limit?: number, extraCandidatePageIds: readonly string[] = []):
    Promise<{ accessiblePages: Map<string, { title: string; headRevision: number }>; entries: PageCursorTrailEntry[] }> {
    const trailCandidateIds = await listConversationCursorTrailCandidatePageIdsInTx(tx, { spaceId, conversationId });
    const candidates = new Set([...trailCandidateIds, ...extraCandidatePageIds]);
    if (candidates.size === 0) return { accessiblePages: new Map(), entries: [] };
    const candidateIds = [...candidates];
    const tree = await this.accessibleTree(tx, spaceId, actor, candidateIds, candidateIds);
    const accessiblePages = new Map<string, { title: string; headRevision: number }>();
    for (const row of tree) {
      if (candidates.has(row.page_id)) accessiblePages.set(row.page_id, { title: resolvedPageTitle(row.title), headRevision: Number(row.head_revision) });
    }
    const entries = trailCandidateIds.some((pid) => accessiblePages.has(pid))
      ? await listConversationCursorTrailInTx(tx, { spaceId, conversationId, accessiblePages, ...(limit !== undefined ? { limit } : {}) })
      : [];
    return { accessiblePages, entries };
  }

  async conversationCursorTrail(input: { requestId: string; conversationId: string; principal: PagePrincipal; spaceId?: string; limit?: number }):
    Promise<{ spaceId: string; entries: PageCursorTrailEntry[] }> {
    return this.readInConversation(input, "page.conversation.cursor_trail", async (tx, spaceId, actor) => {
      const { entries } = await this.readConversationTrailInTx(tx, spaceId, bounded(input.conversationId, "conversationId"), actor, input.limit);
      return { spaceId, entries };
    });
  }

  async recordCursorTrail(input: {
    requestId: string; spaceId: string; conversationId: string; principal: PagePrincipal;
    entries: ReadonlyArray<{ pageId: string; blockId?: string; verb: PageCursorTrailVerb; scope: PageCursorTrailScope;
      revision?: number | null; baseRevision?: number | null; charOffset?: number | null; charEnd?: number | null; focusText?: string | null }>;
  }): Promise<{ recorded: number }> {
    const spaceId = bounded(input.spaceId, "spaceId"), conversationId = bounded(input.conversationId, "conversationId");
    if (input.entries.length === 0) return { recorded: 0 };
    return this.inSpace(bounded(input.requestId, "requestId"), "page.cursor_trail.record", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.requireConversationReaders(tx, spaceId, conversationId, actor, input.principal);
      const recorded = await insertPageCursorTrailInTx(tx, input.entries.map((entry) => ({
        spaceId, conversationId, pageId: entry.pageId, blockId: entry.blockId ?? "",
        actorKind: input.principal.kind, actorId: input.principal.id, actorName: actor.author.label,
        verb: entry.verb, scope: entry.scope, revision: entry.revision ?? null, baseRevision: entry.baseRevision ?? null,
        charOffset: entry.charOffset ?? null, charEnd: entry.charEnd ?? null, focusText: entry.focusText ?? null,
      })));
      return { recorded };
    });
  }

  private async readInConversation<T>(
    input: { requestId: string; conversationId: string; principal: PagePrincipal; spaceId?: string },
    operation: string, callback: (tx: DatabaseTransaction, spaceId: string, actor: Actor) => Promise<T>,
  ): Promise<T> {
    const conversationId = bounded(input.conversationId, "conversationId"), requestId = bounded(input.requestId, "requestId");
    let spaceId = input.spaceId ? bounded(input.spaceId, "spaceId") : undefined;
    if (!spaceId) {
      const route = await new PostgresChannelSpaceDirectory(this.database).resolve({ requestId, operation: "page.conversation.resolve" }, conversationId);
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

  private async hydrateListPublicIds<T extends { pageId: string; publicId?: string | null }>(
    requestId: string, spaceId: string, items: readonly T[],
  ): Promise<void> {
    const missing = items.filter((item) => !item.publicId).map((item) => item.pageId);
    if (missing.length === 0) return;
    try {
      const minted = await this.ensurePagePublicIds(requestId, spaceId, missing);
      for (const item of items) {
        if (!item.publicId) { const assigned = minted.get(item.pageId); if (assigned) item.publicId = assigned; }
      }
    } catch {}
  }

  async tree(input: { requestId: string; spaceId: string; principal: PagePrincipal }): Promise<{ pages: PageSummary[] }> {
    const requestId = bounded(input.requestId, "requestId"), spaceId = bounded(input.spaceId, "spaceId");
    const result = await this.readInSpace(requestId, "page.tree", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const tree = await this.accessibleTree(tx, spaceId, actor);
      if (tree.length === 0) return { pages: [] };
      const pageIds = tree.map((row) => row.page_id), headRevisions = tree.map((row) => String(row.head_revision));
      const reads = input.principal.kind !== "user" ? [] : await tx.query<QueryResultRow & { page_id: string; revision: string }>({
        name: "page_tree_reads_v1",
        text: `SELECT page_id, revision::text FROM data.page_reads WHERE space_id=$1 AND user_id=$2 LIMIT ${MAX_PAGES}`,
        values: [spaceId, actor.userId], maxRows: MAX_PAGES });
      const read = new Map(reads.map((row) => [row.page_id, Number(row.revision)]));
      const headMeta = new Map((await tx.query<QueryResultRow & { page_id: string; created_at: Date | string; authors_json: PageAuthor[] }>({
        name: "page_tree_head_meta_v1",
        text: `SELECT r.page_id, r.created_at, r.authors_json FROM data.page_revisions r
          JOIN unnest($2::text[], $3::bigint[]) AS head(page_id, revision) ON r.page_id=head.page_id AND r.revision=head.revision
          WHERE r.space_id=$1`,
        values: [spaceId, pageIds, headRevisions], maxRows: tree.length })).map((row) => [row.page_id, row]));
      const resultRows = await tx.query<QueryResultRow & { page_id: string; revision: string; kind: PageResultKind; text: string;
        block_id: string | null; block_title: string | null; created_at: Date | string }>({
        name: "page_tree_latest_results_v1",
        text: `SELECT DISTINCT ON (r.page_id) r.page_id, r.revision::text, r.kind, r.text, r.block_id, r.block_title, r.created_at
          FROM data.page_results r
          JOIN unnest($2::text[], $3::bigint[]) AS head(page_id, revision) ON r.page_id=head.page_id AND r.revision <= head.revision
          WHERE r.space_id=$1 ORDER BY r.page_id, r.revision DESC LIMIT ${MAX_PAGES}`,
        values: [spaceId, pageIds, headRevisions], maxRows: MAX_PAGES });
      const latestResultByPage = new Map<string, PageLatestResult>(resultRows.map((row) => [row.page_id, {
        revision: Number(row.revision), kind: row.kind, text: row.text,
        block: row.block_id && row.block_title ? { id: row.block_id, title: row.block_title } : null, createdAt: iso(row.created_at) }]));
      return {
        pages: tree.map((row) => {
          const head = headMeta.get(row.page_id);
          return { ...this.summary(row), readRevision: read.get(row.page_id) ?? null,
            lastEditedAt: head ? iso(head.created_at) : null, lastEditedBy: head && Array.isArray(head.authors_json) ? head.authors_json : [],
            latestResult: latestResultByPage.get(row.page_id) ?? null };
        }),
      };
    });
    await this.hydrateListPublicIds(requestId, spaceId, result.pages);
    return result;
  }

  async search(input: { requestId: string; spaceId: string; principal: PagePrincipal; query: string }): Promise<{ results: PageSearchHit[] }> {
    const requestId = bounded(input.requestId, "requestId"), spaceId = bounded(input.spaceId, "spaceId");
    const query = validatePageSearchQuery(typeof input.query === "string" ? input.query : "");
    if (!query) throw new PageControlError("invalid_request", 400, "Search query is invalid");
    const result = await this.readInSpace(requestId, "page.search", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const tree = await this.accessibleTree(tx, spaceId, actor);
      if (tree.length === 0) return { results: [] };
      const terms = pageSearchTerms(query);
      const rows = await tx.query<QueryResultRow & { page_id: string; title: string | null; body: string }>({
        name: "page_search_heads_v4",
        text: `SELECT p.page_id, data.page_title(r.body) AS title, r.body FROM data.pages p
          JOIN data.page_revisions r ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision
          WHERE p.space_id=$1 AND p.page_id = ANY($2::text[])
            AND NOT EXISTS (SELECT 1 FROM unnest($4::text[]) AS term WHERE strpos(lower(r.body), term) = 0)
          ORDER BY (strpos(lower(r.body), lower($3)) > 0) DESC, p.updated_at DESC LIMIT ${PAGE_SEARCH_RESULT_LIMIT}`,
        values: [spaceId, tree.map((row) => row.page_id), query, terms], maxRows: PAGE_SEARCH_RESULT_LIMIT });
      const byId = new Map(tree.map((row) => [row.page_id, row]));
      const attachShareMeta = (hit: PageSearchHit): PageSearchHit => {
        const meta = byId.get(hit.pageId);
        return !meta ? hit : { ...hit, ...(meta.public_id ? { publicId: meta.public_id } : {}),
          ...(meta.public_slug !== undefined ? { publicSlug: meta.public_slug } : {}),
          ...(meta.published_at && meta.openToAll ? { published: true } : {}) };
      };
      const matchedIds = new Set(rows.map((row) => row.page_id));
      const unmirrored = tree.filter((r) => r.storage_mode === "blocks" && !r.has_mirrored_body && !matchedIds.has(r.page_id));
      if (unmirrored.length === 0) {
        return { results: rows.map((r) => attachShareMeta(pageSearchHit(resolvedPageTitle(r.title), r.body ?? "", r.page_id, query))) };
      }
      const blockBodies = await assemblePageHeadBodies(tx, spaceId, unmirrored.map((r) => r.page_id));
      const lowerQuery = query.toLowerCase();
      const extra = unmirrored.flatMap((pageRow) => {
        const body = blockBodies.get(pageRow.page_id) ?? "", lowerBody = body.toLowerCase();
        return terms.every((t) => lowerBody.includes(t)) ? [{ page_id: pageRow.page_id, title: pageTitleLine(body)?.title ?? pageRow.title,
          body, updatedAt: Date.parse(iso(pageRow.updated_at)), phrase: lowerBody.includes(lowerQuery) }] : [];
      });
      const combined = JSON.parse(mergeSearchCandidatesJson(
        JSON.stringify(rows.map((r) => ({ ...r, updatedAt: byId.has(r.page_id) ? Date.parse(iso(byId.get(r.page_id)!.updated_at)) : 0,
          phrase: (r.body ?? "").toLowerCase().includes(lowerQuery) }))),
        JSON.stringify(extra), PAGE_SEARCH_RESULT_LIMIT,
      )) as Array<{ page_id: string; title: string | null; body: string }>;
      return { results: combined.map((r) => attachShareMeta(pageSearchHit(resolvedPageTitle(r.title), r.body ?? "", r.page_id, query))) };
    });
    await this.hydrateListPublicIds(requestId, spaceId, result.results);
    return result;
  }

  private async nornTaggedPages(input: { requestId: string; spaceId: string; principal: PagePrincipal },
    operation: string, keyword: "lib" | "facts"): Promise<{ pages: Array<{ pageId: string; title: string; body: string; canEdit: boolean }> }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    return this.readInSpace(bounded(input.requestId, "requestId"), operation, spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const tree = await this.accessibleTree(tx, spaceId, actor);
      if (tree.length === 0) return { pages: [] };
      const editable = new Map(tree.map((row) => [row.page_id, row.canEdit]));
      const rows = await tx.query<QueryResultRow & { page_id: string; title: string | null; body: string }>({
        name: "page_norn_tagged_heads_v1",
        text: `SELECT p.page_id, data.page_title(r.body) AS title, r.body FROM data.pages p
          JOIN data.page_revisions r ON r.space_id=p.space_id AND r.page_id=p.page_id AND r.revision=p.head_revision
          WHERE p.space_id=$1 AND p.page_id = ANY($2::text[]) AND strpos(r.body, 'norn') > 0 AND strpos(r.body, $3) > 0
          ORDER BY p.page_id LIMIT ${MAX_PAGES}`,
        values: [spaceId, tree.map((row) => row.page_id), keyword], maxRows: MAX_PAGES });
      const matchedIds = new Set(rows.map((row) => row.page_id));
      const extraBlockIds = tree.filter((r) => r.storage_mode === "blocks" && !r.has_mirrored_body && !matchedIds.has(r.page_id)).map((r) => r.page_id);
      let merged: ReadonlyArray<{ page_id: string; title: string | null; body: string }> = rows;
      if (extraBlockIds.length > 0) {
        const blockBodies = await assemblePageHeadBodies(tx, spaceId, extraBlockIds);
        merged = JSON.parse(filterNornTaggedBlockBodiesJson(
          JSON.stringify(rows),
          JSON.stringify(extraBlockIds.map((pid) => { const body = blockBodies.get(pid) ?? ""; return { page_id: pid, title: pageTitleLine(body)?.title ?? null, body }; })),
          keyword,
        ));
      }
      return { pages: merged.map((r) => ({ pageId: r.page_id, title: resolvedPageTitle(r.title), body: r.body ?? "", canEdit: editable.get(r.page_id) === true })) };
    });
  }

  async libraryPages(input: { requestId: string; spaceId: string; principal: PagePrincipal }): Promise<{ pages: Array<{ pageId: string; title: string; body: string }> }> {
    return this.nornTaggedPages(input, "page.library_pages", "lib");
  }

  async factPages(input: { requestId: string; spaceId: string; principal: PagePrincipal }): Promise<{ pages: Array<{ pageId: string; title: string; body: string; canEdit: boolean }> }> {
    return this.nornTaggedPages(input, "page.fact_pages", "facts");
  }

  async access(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; write?: boolean }):
    Promise<{ canEdit: boolean; agentSuggestOnly: boolean; headRevision: number; accessMode: "open" | "restricted"; effectivelyRestricted: boolean }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    const plan = decidePageAccessQuery(input.principal.kind, Boolean(input.principal.kind === "agent" && input.principal.runProof), input.write === true);
    const run = plan.use_write_tx ? this.inSpace.bind(this) : this.readInSpace.bind(this);
    return run(bounded(input.requestId, "requestId"), "page.access", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, input.write ?? false);
      const row = await this.page(tx, spaceId, actor, pageId, plan.required_permission as "read" | "edit");
      return { canEdit: row.canEdit, agentSuggestOnly: row.agent_suggest_only, headRevision: Number(row.head_revision),
        accessMode: row.access_mode === "restricted" ? "restricted" : "open", effectivelyRestricted: !row.openToAll };
    });
  }

  private humanReadActor(principal: PagePrincipal, role: string | null, channelAuthorized: boolean): Actor {
    const plan = validateHumanReadActor(principal.id, principal.label, role ?? undefined, channelAuthorized);
    assertDocCheck(plan);
    return { userId: principal.id, role: role as Actor["role"], isAgent: false, author: { kind: "user", id: principal.id, label: plan.label } };
  }

  async readConversationMemoryContext(input: {
    requestId: string; spaceId: string; conversationId: string;
    principal: PagePrincipal; resolvedPlacement?: DatabasePlacementContext; trailLimit?: number;
    includeChannelSidecars?: boolean; includePrimaryActionRequestProbe?: boolean;
  }): Promise<{
    spaceId: string;
    entries: PageCursorTrailEntry[];
    links: PageLink[];
    memberRole?: string | null;
    hasEvaluationTraces?: boolean;
    crossSpaceReadNotices?: CrossSpaceReadNoticeSeed[];
    hasPendingActionRequests?: boolean;
    contentRevision?: number | null;
    hasPageEdits?: boolean;
    liveOverview?: boolean;
  }> {
    const spaceId = bounded(input.spaceId, "spaceId"), conversationId = bounded(input.conversationId, "conversationId");
    if (input.principal.kind === "user") {
      return this.readInSpace(bounded(input.requestId, "requestId"), "page.conversation.memory_context", spaceId, (tx) => {
        let actor!: Actor;
        return executeHumanMemoryContextInTx({
          tx, spaceId, conversationId, userId: input.principal.id, maxLinks: MAX_LINKS, maxPages: MAX_PAGES + 1,
          trailLimit: input.trailLimit,
          includeChannelSidecars: input.includeChannelSidecars,
          includePrimaryActionRequestProbe: input.includePrimaryActionRequestProbe,
          onRole: (role, ok) => { actor = this.humanReadActor(input.principal, role, ok); },
          resolveTree: (ids, treeRows) => resolveAccessibleTreeRows(tx, spaceId, actor, ids, treeRows),
          pageMetaOf: (row) => ({ title: resolvedPageTitle(row.title), headRevision: Number(row.head_revision) }),
          loadFullTrailFallback: async () => (await this.readConversationTrailInTx(tx, spaceId, conversationId, actor, input.trailLimit)).entries,
          mapLink: (row) => linkOf(row as LinkRow),
        });
      }, input.resolvedPlacement);
    }
    return this.readInConversation(input, "page.conversation.memory_context", async (tx, resolvedSpaceId, actor) => {
      const rows = await linkRows(tx, resolvedSpaceId, null, conversationId);
      const { accessiblePages, entries } = await this.readConversationTrailInTx(tx, resolvedSpaceId, conversationId, actor, input.trailLimit, rows.map((r) => r.page_id));
      return { spaceId: resolvedSpaceId, entries, links: rows.filter((r) => accessiblePages.has(r.page_id)).map(linkOf) };
    });
  }

  async readOpenBundleEditsAndPages(input: ReadOpenBundleEditsAndPagesInput & { readonly principal: PagePrincipal }): Promise<ReadOpenBundleEditsAndPagesResult> {
    const spaceId = bounded(input.spaceId, "spaceId"), conversationId = bounded(input.conversationId, "conversationId");
    const agentMessageIds = [...new Set(input.agentMessageIds.map((id) => bounded(id, "messageId")))];
    if (agentMessageIds.length > MAX_PAGE_EDIT_MESSAGES) throw new PageControlError("invalid_request", 400, `at most ${MAX_PAGE_EDIT_MESSAGES} messages`);
    const staticCandidateIds = [...new Set([
      ...input.inlineEmbedPageIds, ...(input.sectionSummaryPageIds ?? []), ...input.inlineChipOnlyPageIds, ...input.trailBlockPageIds, ...input.linkedCandidates.map((l) => l.pageId),
    ].map((id) => bounded(id, "pageId")))];
    if (agentMessageIds.length === 0 && staticCandidateIds.length === 0) return { pageDocuments: {}, pageRevisions: {}, summaries: [] };
    const runCombined = (tx: DatabaseTransaction, resolvedSpaceId: string, actor: Actor,
      initialWindow?: { contentAuthority: { protocolVersion: 1; contentRevision: number }; editedIds: string[] },
      initialTree?: { treeById: Map<string, TreeRow>; checkedIds: ReadonlySet<string> },
      prefetchedEditRows?: readonly import("./page-bundle-batch-read.js").PageMessageEditRow[]) =>
      executeOpenBundleEditsAndPagesInTx({
        ...input, tx, spaceId: resolvedSpaceId, conversationId, agentMessageIds, staticCandidateIds, initialTree,
        readEdits: async (extraTreeIds) => {
          if (prefetchedEditRows && initialWindow && initialTree) {
            const prefetch = planOpenBundlePrefetch(initialWindow.editedIds, [...initialTree.treeById.keys()], prefetchedEditRows.map((r) => r.page_id), MAX_PAGE_EDIT_REVISIONS);
            if (prefetch.use_prefetched) {
              const kept = prefetch.kept_indices.map((idx) => prefetchedEditRows[idx]!);
              return { spaceId: resolvedSpaceId, edits: assemblePageMessageEdits(kept, (pid) => this.summary(initialTree.treeById.get(pid)!).title),
                contentAuthority: initialWindow.contentAuthority, treeById: initialTree.treeById, checkedIds: initialTree.checkedIds };
            }
          }
          try {
            return await this.readBracketedPageEditsInTx(tx, resolvedSpaceId, actor, conversationId, agentMessageIds, extraTreeIds, initialWindow, initialTree);
          } catch (error) {
            if (error instanceof PageControlError && error.code === "page_edit_window_changed") return undefined;
            throw error;
          }
        },
        loadTree: async (pageIds) => new Map((await this.accessibleTree(tx, resolvedSpaceId, actor, pageIds, pageIds)).map((row) => [row.page_id, row])),
        summaryOf: (row) => this.summary(row), revisionInfoOf: revisionOf,
      });
    if (input.principal.kind === "user") {
      return this.readInSpace(bounded(input.requestId, "requestId"), "page.open_bundle_edits_and_pages", spaceId, async (tx) => {
        const gate = await readHumanOpenBundleGateAndEditsInTx(tx, {
          spaceId, conversationId, userId: input.principal.id, maxLinks: MAX_LINKS,
          staticCandidateIds, maxPages: MAX_PAGES, agentMessageIds, maxEditRevisions: MAX_PAGE_EDIT_REVISIONS });
        const actor = this.humanReadActor(input.principal, gate.role, gate.channelAuthorized);
        if (gate.contentRevision === null) throw new PageControlError("invalid_content_revision", 503);
        const unionIds = [...new Set([...gate.editedIds, ...staticCandidateIds])];
        const resolved = unionIds.length > 0 ? await resolveAccessibleTreeRows(tx, spaceId, actor, unionIds, gate.treeRows) : [];
        return runCombined(tx, spaceId, actor,
          { contentAuthority: { protocolVersion: 1 as const, contentRevision: gate.contentRevision }, editedIds: gate.editedIds },
          { treeById: new Map(resolved.map((row) => [row.page_id, row])), checkedIds: new Set(unionIds) }, gate.editRows);
      }, input.resolvedPlacement);
    }
    return this.readInConversation(input, "page.open_bundle_edits_and_pages", (tx, resolvedSpaceId, actor) => runCombined(tx, resolvedSpaceId, actor));
  }

  async readSummaries(input: { requestId: string; spaceId: string; pageIds: readonly string[]; principal: PagePrincipal }):
    Promise<{ summaries: Array<{ pageId: string; title: string; headRevision: number }> }> {
    const spaceId = bounded(input.spaceId, "spaceId"), requestId = bounded(input.requestId, "requestId");
    const uniqueIds = [...new Set(input.pageIds.map((id) => bounded(id, "pageId")))];
    if (uniqueIds.length === 0) return { summaries: [] };
    const requested = new Set(uniqueIds);
    return this.readInSpace(requestId, "page.read_summaries", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const tree = await this.accessibleTree(tx, spaceId, actor, uniqueIds, uniqueIds);
      return { summaries: tree.filter((r) => requested.has(r.page_id)).map((r) => ({ pageId: r.page_id, title: r.title ?? "Untitled", headRevision: Number(r.head_revision) })) };
    });
  }

  async read(input: { loadDocument?: boolean; requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    revision?: number; conversationId?: string; blockId?: string; skipImplicitLink?: boolean; cursorScope?: PageCursorTrailScope }):
    Promise<{ crdtState?: Uint8Array; page: PageDocument; storageMode: "legacy" | "blocks"; blocks?: readonly StoredPageBlock[] }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId"), requestId = bounded(input.requestId, "requestId");
    const load = async (tx: DatabaseTransaction) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const row = await this.page(tx, spaceId, actor, pageId, "read");
      const revision = input.revision === undefined ? Number(row.head_revision) : input.revision;
      assertDocCheck(validateHumanRevisionAction("user", "invalid_request", revision, false, "revision is invalid"));
      const [rev] = await tx.query<RevisionRow & { crdt_state?: Uint8Array }>({
        name: input.loadDocument ? "page_revision_read_document_v1" : "page_revision_read_v2",
        text: `SELECT ${input.loadDocument ? "(SELECT p.crdt_state FROM data.pages p WHERE p.space_id=r.space_id AND p.page_id=r.page_id AND p.head_revision=r.revision) AS crdt_state," : ""} r.revision,r.kind,r.body,r.authors_json,r.conversation_ids,r.based_on_revision,r.created_at,
            pr.kind AS result_kind,pr.text AS result_text
          FROM data.page_revisions r LEFT JOIN data.page_results pr ON pr.space_id=r.space_id AND pr.page_id=r.page_id AND pr.revision=r.revision
          WHERE r.space_id=$1 AND r.page_id=$2 AND r.revision=$3`,
        values: [spaceId, pageId, revision], maxRows: 1 });
      if (!rev) throw new PageControlError("page_revision_not_found", 404);
      const storageMode: "legacy" | "blocks" = row.storage_mode === "blocks" ? "blocks" : "legacy";
      let body = rev.body ?? "", blocks: StoredPageBlock[] | undefined;
      if (storageMode === "blocks" && rev.kind !== "suggestion") {
        if (revision === Number(row.head_revision)) { blocks = await readActivePageBlocks(tx, spaceId, pageId); body = reassemblePageMarkdownFromBlocks(blocks); }
        else { const assembled = await assemblePageRevisionBody(tx, spaceId, pageId, revision); if (assembled !== null) body = assembled; }
      }
      if (input.conversationId) {
        const normalizedBlockId = blockId(input.blockId), normalizedConversationId = bounded(input.conversationId, "conversationId");
        await this.requireConversationReaders(tx, spaceId, normalizedConversationId, actor, input.principal);
        await insertPageCursorTrailInTx(tx, [{ spaceId, conversationId: normalizedConversationId, pageId, blockId: normalizedBlockId,
          actorKind: input.principal.kind, actorId: input.principal.id, actorName: actor.author.label, verb: "reading",
          scope: input.cursorScope ?? (normalizedBlockId ? "section" : "full"), revision }]);
      }
      return { ...(input.loadDocument && rev.crdt_state ? { crdtState: rev.crdt_state } : {}),
        page: { ...this.summary(row), body, revisionInfo: revisionOf(rev) }, storageMode, ...(blocks ? { blocks } : {}) };
    };
    const result = input.conversationId
      ? await retryTransactionBeforeCommit(this.database, await activeSpaceContext(this.database, { requestId, operation: "page.read", spaceId }, PageControlError), load)
      : await this.readInSpace(requestId, "page.read", spaceId, load);
    if (!result.page.publicId && typeof this.database?.transaction === "function") {
      try { result.page.publicId = await this.ensurePagePublicId(requestId, spaceId, pageId); } catch {}
    }
    return result;
  }

  async create(input: { requestId: string; spaceId: string; principal: PagePrincipal;
    parentPageId?: string | null; title?: string; body?: string; afterPageId?: string | null;
    accessMode?: "open" | "restricted"; initialAccess?: ReadonlyArray<{ userId: string; access: "read" | "edit" }> }): Promise<{ page: PageSummary }> {
    const spaceId = bounded(input.spaceId, "spaceId"), requestId = bounded(input.requestId, "requestId");
    const newBody = pageBody(input.title === undefined ? input.body ?? "" : namedPageBody(input.body ?? "", input.title));
    const accessMode = input.accessMode ?? "open";
    assertDocCheck(validatePageCreateAccess(accessMode, true, "owner", 0));
    const created = await this.inSpace(requestId, "page.create", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      this.requireStructure(actor);
      const parentPageId = input.parentPageId ? bounded(input.parentPageId, "parentPageId") : null;
      if (parentPageId) await this.page(tx, spaceId, actor, parentPageId, "edit");
      else assertDocCheck(validatePageCreateAccess(accessMode, false, actor.role, await this.rootCount(tx, spaceId)));
      const position = await this.positionAfter(tx, spaceId, parentPageId, input.afterPageId ?? null);
      const pageId = crypto.randomUUID(), initialPublicId = generatePublicShareId(), now = new Date().toISOString();
      let storageMode: "legacy" | "blocks" = "legacy";
      let verifiedBlocks: Awaited<ReturnType<typeof splitAndVerifyPageBlocks>> | null = null;
      if (this.isBlocksEnabled(spaceId)) {
        verifiedBlocks = await splitAndVerifyPageBlocks(newBody);
        if (verifiedBlocks.ok) storageMode = "blocks";
        else {
          console.warn("page block creation verification failed; falling back to legacy", { spaceId, pageId, reason: verifiedBlocks.reason });
          this.options.onBlockUpgradeFallback?.({ spaceId, pageId, headRevision: 1, reason: verifiedBlocks.reason });
        }
      }
      await tx.query({ name: "page_create_v4",
        text: `INSERT INTO data.pages (space_id,page_id,parent_page_id,position,access_mode,
            public_id,head_revision,agent_suggest_only,storage_mode,version,created_by_user_id,created_at,updated_at,crdt_state)
          VALUES ($1,$2,$3,$4,$5,$6,1,FALSE,$7,1,$8,$9,$9,$10)`,
        values: [spaceId, pageId, parentPageId, position, accessMode, initialPublicId, storageMode, actor.userId, now, openDocumentCrdt(newBody).encode()], maxRows: 0 });
      if (accessMode === "restricted") {
        await tx.query({ name: "page_access_creator_v1",
          text: `INSERT INTO data.page_access (space_id,page_id,subject_kind,subject_id,access,created_at) VALUES ($1,$2,'user',$3,'edit',$4)`,
          values: [spaceId, pageId, actor.userId, now], maxRows: 0 });
        if (input.initialAccess?.length) await this.insertPageAccessSubjects(tx, spaceId, pageId, input.initialAccess.filter((e) => e.userId !== actor.userId), now);
      }
      await this.chargeRevision(tx, spaceId, actor, now, pageId);
      if (storageMode === "blocks" && verifiedBlocks?.ok) {
        await seedPageBlocks(tx, { spaceId, pageId, revision: 1, kind: "edit", basedOnRevision: null, blocks: verifiedBlocks.blocks, authors: [actor.author], now });
      }
      await this.insertRevision(tx, spaceId, pageId, 1, storageMode === "blocks" && !this.mirrorRevisions() ? "" : newBody, [actor.author], [], "edit", null, now);
      return { page: this.summary(await this.page(tx, spaceId, actor, pageId, "read")), initialPublicId };
    });
    created.page.publicId = await this.ensurePagePublicId(requestId, spaceId, created.page.pageId, created.initialPublicId);
    return { page: created.page };
  }

  async inspectNotionImportTarget(input: { requestId: string; spaceId: string; principal: PagePrincipal;
    parentPageId?: string | null; candidateSourceKeys?: readonly string[] }): Promise<NotionImportTargetInspection> {
    const spaceId = bounded(input.spaceId, "spaceId"), requestId = bounded(input.requestId, "requestId");
    const candidatePageIds = input.candidateSourceKeys?.length
      ? await Promise.all(input.candidateSourceKeys.slice(0, MAX_PAGES).map((key) => notionMigratedPageId(spaceId, key.trim()))) : undefined;
    return this.readInSpace(requestId, "page.notion.inspect", spaceId, (tx) =>
      inspectNotionImportTargetInTx(tx, { spaceId, principal: input.principal, parentPageId: input.parentPageId ?? null, candidatePageIds }));
  }

  async importNotionPages(input: NotionImportPagesInput): Promise<NotionMigrationBatchResponse> {
    const requestId = bounded(input.requestId, "requestId");
    const prepared = await prepareNotionImportBatch(input);
    const { response, createdPageIds } = await this.inSpace(requestId, "page.notion.import", prepared.spaceId, (tx) =>
      importNotionPagesInTx(tx, prepared, { principal: input.principal, plannedNewPages: input.plannedNewPages }, {
        isBlocksEnabled: (spaceId) => this.isBlocksEnabled(spaceId), mirrorRevisions: () => this.mirrorRevisions(),
        onBlockUpgradeFallback: this.options.onBlockUpgradeFallback }));
    if (createdPageIds.length > 0) await this.ensurePagePublicIds(requestId, prepared.spaceId, createdPageIds);
    return response;
  }

  private async rootCount(tx: DatabaseTransaction, spaceId: string): Promise<number> {
    const [row] = await tx.query<QueryResultRow & { count: string }>({ name: "page_root_count_v1",
      text: "SELECT count(*)::text AS count FROM data.pages WHERE space_id=$1 AND parent_page_id IS NULL", values: [spaceId], maxRows: 1 });
    return Number(row?.count ?? 0);
  }

  private siblingPositions(tx: DatabaseTransaction, spaceId: string, parentPageId: string | null) {
    return tx.query<QueryResultRow & { page_id: string; position: string }>({ name: "page_siblings_v1",
      text: `SELECT page_id, position FROM data.pages WHERE space_id=$1 AND parent_page_id IS NOT DISTINCT FROM $2 ORDER BY position, page_id LIMIT ${MAX_PAGES}`,
      values: [spaceId, parentPageId], maxRows: MAX_PAGES });
  }

  private async positionAfter(tx: DatabaseTransaction, spaceId: string, parentPageId: string | null, afterPageId: string | null): Promise<string> {
    const siblings = await this.siblingPositions(tx, spaceId, parentPageId);
    if (afterPageId === null) return pagePositionBetween(siblings.at(-1)?.position ?? null, null);
    const index = siblings.findIndex((row) => row.page_id === afterPageId);
    if (index < 0) throw new PageControlError("page_not_found", 404, "afterPageId is not a sibling");
    return pagePositionBetween(siblings[index]!.position, siblings[index + 1]?.position ?? null);
  }

  private async positionBefore(tx: DatabaseTransaction, spaceId: string, parentPageId: string | null, beforePageId: string): Promise<string> {
    const siblings = await this.siblingPositions(tx, spaceId, parentPageId);
    const index = siblings.findIndex((row) => row.page_id === beforePageId);
    if (index < 0) throw new PageControlError("page_not_found", 404, "beforePageId is not a sibling");
    return pagePositionBetween(index > 0 ? siblings[index - 1]!.position : null, siblings[index]!.position);
  }

  private async insertRevision(tx: DatabaseTransaction, spaceId: string, pageId: string, revision: number,
    text: string, authors: PageAuthor[], conversationIds: string[], kind: PageRevision["kind"],
    basedOn: number | null, now: string, changedBlocks: string[] | null = null, cursorAnchor: PageEditCursorAnchor | null = null): Promise<void> {
    await tx.query({ name: "page_revision_insert_v3",
      text: `INSERT INTO data.page_revisions (space_id,page_id,revision,body,authors_json,
          conversation_ids,kind,based_on_revision,created_at,changed_blocks,cursor_anchor_json)
        VALUES ($1,$2,$3,$4,$5::jsonb,$6::text[],$7,$8,$9,$10::text[],$11::jsonb)`,
      values: [spaceId, pageId, revision, text, JSON.stringify(authors), conversationIds, kind, basedOn, now, changedBlocks,
        cursorAnchor ? JSON.stringify(cursorAnchor) : null], maxRows: 0 });
  }

  private async resolveCommitCursorAnchor(tx: DatabaseTransaction, spaceId: string, conversationIds: readonly string[],
    actor: Actor, rawAnchor: PageEditCursorAnchor | null | undefined): Promise<PageEditCursorAnchor | null> {
    if (!actor.isAgent || conversationIds.length === 0) return null;
    const candidate = sanitizePageEditCursorAnchor(rawAnchor);
    if (!candidate) return null;
    const [row] = await tx.query<QueryResultRow & { payload_bundle_base64: string | null; legacy_body: string | null }>({
      name: "page_revision_cursor_anchor_message_v1",
      text: `SELECT payload_bundle_base64, legacy_body FROM data.messages
        WHERE space_id=$1 AND channel_id = ANY($2::text[]) AND message_id=$3
          AND author_kind='agent' AND author_id=$4 AND message_kind='xmatrix.message.text'
          AND deleted_at IS NULL AND recalled_at IS NULL LIMIT 1`,
      values: [spaceId, [...conversationIds], candidate.blockId, actor.author.id], maxRows: 1 });
    if (!row) return null;
    const messageBody = this.options.decodeMessageBody?.({ payloadBundleBase64: row.payload_bundle_base64, legacyBody: row.legacy_body }) ?? row.legacy_body ?? "";
    const paragraphExcerpt = candidate.paragraphExcerpt ?? extractParagraphExcerptAtOffset(messageBody, candidate.charOffset);
    return { blockId: candidate.blockId, ...(candidate.charOffset !== undefined ? { charOffset: candidate.charOffset } : {}), ...(paragraphExcerpt ? { paragraphExcerpt } : {}) };
  }

  async edit(input: { treeEdits?: readonly TreeEdit[]; requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    baseRevision: number; body: string; conversationIds?: string[]; coAuthors?: PageAuthor[];
    blockIds?: string[]; cursorAnchor?: PageEditCursorAnchor | null }): Promise<PageCommit> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.edit", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      return this.commitEdit(tx, spaceId, actor, input.principal, pageId, {
        baseRevision: input.baseRevision, body: input.body, treeEdits: input.treeEdits, conversationIds: input.conversationIds ?? [],
        coAuthors: input.coAuthors ?? [], blockIds: input.blockIds ?? [], kind: "edit",
        ...(input.cursorAnchor !== undefined ? { cursorAnchor: input.cursorAnchor } : {}),
      });
    });
  }

  async readHeadInTransaction(tx: DatabaseTransaction, input: { spaceId: string; pageId: string; principal: PagePrincipal; requireEdit?: boolean }):
    Promise<{ headRevision: number; body: string; title: string; agentSuggestOnly: boolean; isAgent: boolean }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId"), requireEdit = input.requireEdit === true;
    const actor = await pageActor(tx, spaceId, input.principal, requireEdit);
    const row = await this.page(tx, spaceId, actor, pageId, requireEdit ? "edit" : "read");
    const [locked] = await tx.query<QueryResultRow & { head_revision: string | number; storage_mode: "legacy" | "blocks" | null; head_body: string | null }>({
      name: requireEdit ? "page_head_tx_lock_v1" : "page_head_tx_read_v1",
      text: `SELECT p.head_revision, p.storage_mode, r.body AS head_body FROM data.pages p
        LEFT JOIN data.page_revisions r ON r.space_id = p.space_id AND r.page_id = p.page_id AND r.revision = p.head_revision
        WHERE p.space_id=$1 AND p.page_id=$2${requireEdit ? " FOR UPDATE OF p" : ""}`,
      values: [spaceId, pageId], maxRows: 1 });
    const existingBlocks = locked?.storage_mode === "blocks" ? await readActivePageBlocks(tx, spaceId, pageId) : null;
    const body = existingBlocks !== null ? reassemblePageMarkdownFromBlocks(existingBlocks) : (locked?.head_body ?? "");
    return { headRevision: Number(locked?.head_revision ?? row.head_revision), body,
      title: (body ? pageTitleLine(body)?.title : null) ?? resolvedPageTitle(row.title),
      agentSuggestOnly: Boolean(row.agent_suggest_only), isAgent: actor.isAgent };
  }

  async editInTransaction(tx: DatabaseTransaction, input: {
    spaceId: string; pageId: string; principal: PagePrincipal; baseRevision: number; body: string;
    conversationIds?: string[]; coAuthors?: PageAuthor[]; blockIds?: string[]; cursorAnchor?: PageEditCursorAnchor | null;
    sourceEdits?: readonly SourceEdit[]; forbidSuggestion?: boolean;
  }): Promise<PageCommit> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    const actor = await pageActor(tx, spaceId, input.principal, true);
    if (input.forbidSuggestion && actor.isAgent && (await this.page(tx, spaceId, actor, pageId, "edit")).agent_suggest_only) {
      throw new PageControlError("page_agent_suggest_only", 403, "Agent cross-document direct range edits cannot commit into a suggest-only page");
    }
    return this.commitEdit(tx, spaceId, actor, input.principal, pageId, {
      baseRevision: input.baseRevision, body: input.body, sourceEdits: input.sourceEdits,
      conversationIds: input.conversationIds ?? [], coAuthors: input.coAuthors ?? [], blockIds: input.blockIds ?? [],
      kind: "edit", ...(input.cursorAnchor !== undefined ? { cursorAnchor: input.cursorAnchor } : {}),
    });
  }

  private async commitEdit(tx: DatabaseTransaction, spaceId: string, actor: Actor, principal: PagePrincipal, pageId: string,
    input: { sourceEdits?: readonly SourceEdit[]; treeEdits?: readonly TreeEdit[]; baseRevision: number; body: string;
      conversationIds: string[]; coAuthors: PageAuthor[]; blockIds: string[]; kind: "edit" | "accepted" | "restore";
      cursorAnchor?: PageEditCursorAnchor | null }): Promise<PageCommit> {
    const text = pageBody(input.body);
    const boundedConvs = input.conversationIds.map((id) => bounded(id, "conversationId"));
    const boundedBlocks = input.blockIds.map(blockId);
    const row = await this.page(tx, spaceId, actor, pageId, "edit");
    const { locked, currentStorageMode, existingBlocks, headBody } = await this.lockPageHead(tx, spaceId, pageId);
    const head = Number(locked?.head_revision ?? row.head_revision);
    const plan = planCommitEdit(boundedConvs, boundedBlocks, input.baseRevision, head, input.kind, actor.isAgent, row.agent_suggest_only);
    if (!plan.ok) {
      if (plan.error_code === "page_revision_conflict") {
        throw new PageControlError("page_revision_conflict", 409, plan.error_message, { headRevision: head, body: headBody ?? "" });
      }
      assertDocCheck(plan);
    }
    const { conversation_ids: conversationIds, blocks, is_suggestion: suggestion } = plan;
    const [next] = await tx.query<QueryResultRow & { next: string }>({ name: "page_revision_next_v1",
      text: "SELECT (COALESCE(MAX(revision),0)+1)::text AS next FROM data.page_revisions WHERE space_id=$1 AND page_id=$2",
      values: [spaceId, pageId], maxRows: 1 });
    const revision = Number(next!.next), now = new Date().toISOString();
    const authors = dedupeAuthors([actor.author, ...input.coAuthors.map(validAuthor)]);
    const changedBlocks = !suggestion && headBody !== null ? await deriveChangedBlocksForWrite(headBody, text) : null;
    await this.chargeRevision(tx, spaceId, actor, now, pageId);
    const blocksEnabled = this.isBlocksEnabled(spaceId);
    const nextCheck = !suggestion && blocksEnabled ? await splitAndVerifyPageBlocks(text) : null;
    const headCheck = !suggestion && blocksEnabled && currentStorageMode === "legacy" ? await splitAndVerifyPageBlocks(headBody ?? "") : null;
    const storagePlan = planCommitStorageMode(
      suggestion, blocksEnabled, currentStorageMode,
      headCheck ? headCheck.ok : true, headCheck && !headCheck.ok ? headCheck.reason : "",
      nextCheck ? nextCheck.ok : true, nextCheck && !nextCheck.ok ? nextCheck.reason : "",
      this.mirrorRevisions(),
    );
    let editedBlocks: NonNullable<PageCommit["editedBlocks"]> = [];
    let activeBlocks: readonly StoredPageBlock[] | undefined;
    if (storagePlan.action === "upgrade_and_diff" && headCheck?.ok && nextCheck?.ok) {
      const headAuthors = Array.isArray(locked?.head_authors_json) && locked.head_authors_json.length > 0 ? locked.head_authors_json : authors;
      const seeded = await seedPageBlocks(tx, { spaceId, pageId, revision: head, kind: "upgrade", basedOnRevision: head > 1 ? head - 1 : null, blocks: headCheck.blocks, authors: headAuthors, now });
      const diffPlan = await commitPageBlockDiff(tx, { spaceId, pageId, revision, basedOnRevision: input.baseRevision, kind: input.kind, existingBlocks: seeded, incomingBlocks: nextCheck.blocks, authors, now });
      editedBlocks = diffPlan.edited.map((b) => ({ blockId: b.blockId, entityVersion: b.nextVersion, contentHash: b.contentHash, body: b.body }));
      activeBlocks = diffPlan.activeBlocks;
    } else if (storagePlan.action === "diff_blocks" && nextCheck?.ok) {
      const diffPlan = await commitPageBlockDiff(tx, { spaceId, pageId, revision, basedOnRevision: input.baseRevision, kind: input.kind, existingBlocks: existingBlocks ?? [], incomingBlocks: nextCheck.blocks, authors, now });
      editedBlocks = diffPlan.edited.map((b) => ({ blockId: b.blockId, entityVersion: b.nextVersion, contentHash: b.contentHash, body: b.body }));
      activeBlocks = diffPlan.activeBlocks;
    } else if (storagePlan.action === "fallback_legacy" && storagePlan.fallback_reason) {
      console.warn("page block edit verification failed; falling back to legacy", { spaceId, pageId, headRevision: head, reason: storagePlan.fallback_reason });
      this.options.onBlockUpgradeFallback?.({ spaceId, pageId, headRevision: head, reason: storagePlan.fallback_reason });
    }
    const targetStorageMode = storagePlan.target_storage_mode as "legacy" | "blocks";
    const resolvedCursorAnchor = suggestion ? null : await this.resolveCommitCursorAnchor(tx, spaceId, conversationIds, actor, input.cursorAnchor);
    await this.insertRevision(tx, spaceId, pageId, revision, storagePlan.mirror_body ? text : "", authors, conversationIds,
      suggestion ? "suggestion" : input.kind, input.baseRevision, now, changedBlocks, resolvedCursorAnchor);
    let reanchoredCommentCount = 0;
    if (!suggestion) {
      const previousTitle = (headBody ? pageTitleLine(headBody)?.title : null) ?? resolvedPageTitle(row.title);
      const legacyLockedSlug = derivePublicSlugFromTitle(previousTitle) ?? "";
      const previous = headBody === null ? undefined : openDocumentCrdt(headBody, locked?.crdt_state);
      const edits = input.treeEdits ?? (previous && input.sourceEdits ? sourceEdits(previous, text, input.sourceEdits) : undefined);
      const document = previous?.advance(text, edits) ?? openDocumentCrdt(text);
      await tx.query({ name: "page_head_advance_v3",
        text: `UPDATE data.pages SET head_revision=$3, storage_mode=$5, crdt_state=$7,
            public_slug = CASE WHEN $6::text IS NOT NULL AND published_at IS NOT NULL AND public_slug IS NULL THEN $6 ELSE public_slug END,
            version=version+1, updated_at=$4 WHERE space_id=$1 AND page_id=$2`,
        values: [spaceId, pageId, revision, now, targetStorageMode, legacyLockedSlug, document.encode()], maxRows: 0 });
      if (headBody !== null && headBody !== text) {
        const change = { spaceId, pageId, previousBody: headBody, nextBody: text, document, previousRevision: head, revision, now };
        reanchoredCommentCount = await reanchorPageCommentsInTx(tx, change) + await reanchorSourceSpansInTx(tx, change);
      }
    }
    const trailEntries = JSON.parse(planCommitEditTrailEntriesJson(
      spaceId, pageId, conversationIds, blocks, actor.author.kind, actor.author.id, actor.author.label, revision, input.baseRevision, now,
    )) as InsertPageCursorTrailInput[];
    for (const entry of trailEntries) {
      await this.implicitLink(tx, spaceId, actor, principal, { conversationId: entry.conversationId, pageId, blockId: entry.blockId ?? "", source: "edit" });
    }
    if (trailEntries.length > 0) await insertPageCursorTrailInTx(tx, trailEntries);
    const updated = await this.page(tx, spaceId, actor, pageId, "read");
    return {
      page: this.summary(updated),
      revision: { revision, kind: suggestion ? "suggestion" : input.kind, authors, conversationIds, basedOnRevision: input.baseRevision, createdAt: now },
      ...(editedBlocks.length > 0 ? { editedBlocks } : {}), storageMode: targetStorageMode,
      ...(activeBlocks ? { activeBlocks } : {}), ...(reanchoredCommentCount > 0 ? { reanchoredCommentCount } : {}),
    };
  }

  async promote(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; revision: number; baseRevision: number }): Promise<PageCommit> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.promote", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      const row = await this.page(tx, spaceId, actor, pageId, "edit");
      const [source] = await tx.query<RevisionRow>({ name: "page_revision_source_v1",
        text: `SELECT revision,kind,body,authors_json,conversation_ids,based_on_revision,created_at
          FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 AND revision=$3`,
        values: [spaceId, pageId, input.revision], maxRows: 1 });
      const plan = planPromoteRevision(actor.isAgent, row.agent_suggest_only, Boolean(source), source?.kind ?? "", row.storage_mode ?? "legacy");
      assertDocCheck(plan);
      const sourceBody = plan.assemble_blocks ? (await assemblePageRevisionBody(tx, spaceId, pageId, input.revision)) ?? (source!.body ?? "") : (source!.body ?? "");
      return this.commitEdit(tx, spaceId, actor, input.principal, pageId, {
        baseRevision: input.baseRevision, body: sourceBody, conversationIds: source!.conversation_ids ?? [],
        coAuthors: plan.include_co_authors && Array.isArray(source!.authors_json) ? source!.authors_json : [],
        blockIds: [], kind: plan.kind as "accepted" | "restore",
      });
    });
  }

  async startCoWriting(input: CoWritingInput): Promise<{ startedAt: string }> {
    return this.coWriting(input, "page.co_writing_start", async (tx, { spaceId, pageId, conversationId, actor }) => {
      const linked = await tx.query({ name: "page_co_writing_linked_v1",
        text: "SELECT 1 FROM data.page_links WHERE space_id=$1 AND page_id=$2 AND conversation_id=$3 LIMIT 1",
        values: [spaceId, pageId, conversationId], maxRows: 1 });
      if (!linked.length) throw new PageControlError("page_link_not_found", 404, "Link the conversation to the page first");
      const [started] = await tx.query<QueryResultRow & { started_at: Date | string }>({ name: "page_co_writing_start_v1",
        text: `INSERT INTO data.page_co_writing (space_id,page_id,conversation_id,started_by_user_id,started_at,stopped)
          VALUES ($1,$2,$3,$4,now(),false)
          ON CONFLICT (space_id,page_id,conversation_id) DO UPDATE
            SET started_by_user_id=EXCLUDED.started_by_user_id, started_at=EXCLUDED.started_at, ended_at=NULL, stopped=false
          RETURNING started_at`,
        values: [spaceId, pageId, conversationId, actor.userId], maxRows: 1 });
      return { startedAt: new Date(started!.started_at).toISOString() };
    });
  }

  async endCoWriting(input: CoWritingInput): Promise<{ ended: boolean }> {
    return this.coWriting(input, "page.co_writing_end", async (tx, { spaceId, pageId, conversationId }) => {
      const ended = await tx.query({ name: "page_co_writing_end_v1",
        text: `UPDATE data.page_co_writing SET ended_at=COALESCE(ended_at, now()), stopped=true
          WHERE space_id=$1 AND page_id=$2 AND conversation_id=$3 AND stopped IS NOT TRUE RETURNING 1`,
        values: [spaceId, pageId, conversationId], maxRows: 1 });
      return { ended: ended.length === 1 };
    });
  }

  async coWritersToWake(input: { requestId: string; spaceId: string; pageId: string }): Promise<Array<{ conversationId: string; startedByUserId: string; ended: boolean }>> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.co_writing_wake", spaceId, async (tx) => {
      const rows = await tx.query<QueryResultRow & { conversation_id: string; started_by_user_id: string; ended: boolean }>({
        name: "page_co_writing_wake_v1",
        text: `SELECT conversation_id, started_by_user_id, (ended_at IS NOT NULL) AS ended FROM data.page_co_writing
          WHERE space_id=$1 AND page_id=$2 AND stopped IS NOT TRUE
            AND (ended_at IS NULL OR ended_at > clock_timestamp() - make_interval(days => $3))
          ORDER BY started_at LIMIT ${MAX_LINKS}`,
        values: [spaceId, pageId, CO_WRITING_WAKE_ENDED_DAYS], maxRows: MAX_LINKS });
      return rows.map((row) => ({ conversationId: row.conversation_id, startedByUserId: row.started_by_user_id, ended: row.ended === true }));
    });
  }

  async reopenCoWriting(input: { requestId: string; spaceId: string; pageId: string; conversationId: string }): Promise<{ reopened: boolean }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId"), conversationId = bounded(input.conversationId, "conversationId");
    return this.inSpace(bounded(input.requestId, "requestId"), "page.co_writing_reopen", spaceId, async (tx) => {
      const reopened = await tx.query({ name: "page_co_writing_reopen_v1",
        text: `UPDATE data.page_co_writing SET ended_at=NULL
          WHERE space_id=$1 AND page_id=$2 AND conversation_id=$3 AND stopped IS NOT TRUE AND ended_at IS NOT NULL RETURNING 1`,
        values: [spaceId, pageId, conversationId], maxRows: 1 });
      return { reopened: reopened.length === 1 };
    });
  }

  private coWriting<T>(input: CoWritingInput, operation: string, run: (tx: DatabaseTransaction,
    at: { spaceId: string; pageId: string; conversationId: string; actor: Actor }) => Promise<T>): Promise<T> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId"), conversationId = bounded(input.conversationId, "conversationId");
    if (input.principal.kind !== "user") throw new PageControlError("page_co_writing_human_only", 403);
    return this.inSpace(bounded(input.requestId, "requestId"), operation, spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      await this.page(tx, spaceId, actor, pageId, "edit");
      return run(tx, { spaceId, pageId, conversationId, actor });
    });
  }

  async suggestions(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal }): Promise<{ suggestions: PageRevision[] }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.suggestions", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.page(tx, spaceId, actor, pageId, "read");
      const rows = await tx.query<RevisionRow>({ name: "page_suggestions_waiting_v1",
        text: `SELECT r.revision,r.kind,r.authors_json,r.conversation_ids,r.based_on_revision,r.created_at
          FROM data.page_revisions r JOIN data.pages p ON p.space_id=r.space_id AND p.page_id=r.page_id
          WHERE r.space_id=$1 AND r.page_id=$2 AND r.kind='suggestion'
            AND r.revision > COALESCE(p.suggestions_reviewed_through, 0) AND r.created_at > now() - interval '${SUGGESTION_WAIT_DAYS} days'
          ORDER BY r.revision LIMIT ${MAX_WAITING_SUGGESTIONS}`,
        values: [spaceId, pageId], maxRows: MAX_WAITING_SUGGESTIONS });
      return { suggestions: rows.map(revisionOf) };
    });
  }

  async reviewSuggestions(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; through: number }): Promise<{ reviewedThrough: number }> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    assertDocCheck(validateHumanRevisionAction(input.principal.kind, "page_suggestion_review_human_only", input.through, false, "through is invalid"));
    return this.inSpace(bounded(input.requestId, "requestId"), "page.suggestions_review", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      await this.page(tx, spaceId, actor, pageId, "edit");
      const [stored] = await tx.query<QueryResultRow & { through: string }>({ name: "page_suggestions_review_v1",
        text: `UPDATE data.pages SET suggestions_reviewed_through=GREATEST(COALESCE(suggestions_reviewed_through, 0),
            LEAST($3::bigint, (SELECT MAX(revision) FROM data.page_revisions WHERE space_id=$1 AND page_id=$2)))
          WHERE space_id=$1 AND page_id=$2 RETURNING suggestions_reviewed_through::text AS through`,
        values: [spaceId, pageId, input.through], maxRows: 1 });
      return { reviewedThrough: Number(stored!.through) };
    });
  }

  async history(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; before?: number; limit?: number }): Promise<{ revisions: PageRevision[] }> {
    const { requestId, spaceId, pageId } = pageScope(input);
    const limit = Math.min(Math.max(Math.trunc(input.limit ?? 50), 1), MAX_HISTORY);
    return this.readInSpace(requestId, "page.history", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.page(tx, spaceId, actor, pageId, "read");
      const rows = await tx.query<RevisionRow>({ name: "page_history_v1",
        text: `SELECT ${REVISION_META_COLUMNS}
          FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 AND ($3::bigint IS NULL OR revision < $3)
          ORDER BY revision DESC LIMIT ${limit}`,
        values: [spaceId, pageId, input.before ?? null], maxRows: limit });
      return { revisions: rows.map(revisionOf) };
    });
  }

  async pageRecentChanges(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal; before?: number; limit?: number }): Promise<PageRecentChangesFeed> {
    const { requestId, spaceId, pageId } = pageScope(input);
    const limit = clampRecentChangesLimit(input.limit);
    const before = typeof input.before === "number" && Number.isSafeInteger(input.before) && input.before > 0 ? input.before : null;
    const { headRevision, revisions, bodyByRevision, hasMore } = await this.readInSpace(
      requestId, "page.recent-changes", spaceId, async (tx) => {
        const actor = await pageActor(tx, spaceId, input.principal, false);
        const pageRow = await this.page(tx, spaceId, actor, pageId, "read");
        const head = Number(pageRow.head_revision);
        const rows = await tx.query<RevisionRow & { body: string | null }>({ name: "page_recent_changes_v1",
          text: `SELECT r.revision, r.kind, r.authors_json, r.conversation_ids, r.based_on_revision, r.created_at, r.body,
              res.kind AS result_kind, res.text AS result_text
            FROM data.page_revisions r
            LEFT JOIN LATERAL (SELECT kind, text FROM data.page_results
              WHERE space_id = r.space_id AND page_id = r.page_id AND revision = r.revision ORDER BY created_at DESC LIMIT 1) res ON true
            WHERE r.space_id = $1 AND r.page_id = $2 AND r.revision <= $3 AND r.kind NOT IN ('suggestion', 'purge')
              AND ($4::bigint IS NULL OR r.revision < $4)
            ORDER BY r.revision DESC LIMIT $5`,
          values: [spaceId, pageId, head, before, limit + 1], maxRows: limit + 1 });
        const more = rows.length > limit, pageRows = more ? rows.slice(0, limit) : rows, mapped = pageRows.map(revisionOf);
        const bodies = new Map<number, string>();
        for (const r of pageRows) if (typeof r.body === "string" && (r.body.length > 0 || pageRow.storage_mode !== "blocks")) bodies.set(Number(r.revision), r.body);
        const neededBases = new Set<number>();
        for (const rev of mapped) { const base = baseRevisionForChange(rev); if (base !== null && !bodies.has(base)) neededBases.add(base); }
        if (neededBases.size > 0) {
          const baseRows = await tx.query<QueryResultRow & { revision: string | number; body: string | null }>({ name: "page_recent_changes_bases_v1",
            text: `SELECT revision, body FROM data.page_revisions WHERE space_id = $1 AND page_id = $2 AND revision = ANY($3::bigint[])`,
            values: [spaceId, pageId, [...neededBases]], maxRows: neededBases.size });
          for (const r of baseRows) if (typeof r.body === "string" && (r.body.length > 0 || pageRow.storage_mode !== "blocks")) bodies.set(Number(r.revision), r.body);
        }
        if (pageRow.storage_mode === "blocks") {
          const missing = new Set<number>();
          for (const rev of mapped) {
            if (!bodies.has(rev.revision)) missing.add(rev.revision);
            const base = baseRevisionForChange(rev); if (base !== null && !bodies.has(base)) missing.add(base);
          }
          for (const rev of missing) {
            bodies.set(rev, (rev === head ? await assemblePageHeadBody(tx, spaceId, pageId) : await assemblePageRevisionBody(tx, spaceId, pageId, rev)) ?? "");
          }
        }
        return { headRevision: head, revisions: mapped, bodyByRevision: bodies, hasMore: more };
      },
    );
    const entries = buildPageRecentChangeEntries(revisions, bodyByRevision);
    return { pageId, headRevision, entries, hasMore, nextBeforeRevision: hasMore ? (revisions.at(-1)?.revision ?? null) : null };
  }

  async blockUpdates(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal }):
    Promise<{ headRevision: number; order: string[]; updates: Map<string, PageBlockAwareness["updated"]> }> {
    const { requestId, spaceId, pageId } = pageScope(input);
    const { rows, headRevision, newestBody } = await this.readInSpace(requestId, "page.block-updates", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const row = await this.page(tx, spaceId, actor, pageId, "read");
      const headRevision = Number(row.head_revision);
      const rows = await tx.query<RevisionRow & SectionRevisionRow & { newest_body: string | null }>({ name: "page_block_updates_v2",
        text: `SELECT ${REVISION_META_COLUMNS},changed_blocks,
            CASE WHEN row_number() OVER (ORDER BY revision DESC) = 1 THEN body END AS newest_body
          FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 AND revision <= $3 AND kind NOT IN ('suggestion','purge')
          ORDER BY revision DESC LIMIT ${BLOCK_UPDATE_REVISIONS}`,
        values: [spaceId, pageId, headRevision], maxRows: BLOCK_UPDATE_REVISIONS });
      const newestBody = row.storage_mode === "blocks" && !rows[0]?.newest_body ? await assemblePageHeadBody(tx, spaceId, pageId) : (rows[0]?.newest_body ?? "");
      return { headRevision, rows, newestBody };
    });
    const order = pageBlocks(newestBody).map((block) => block.id);
    const { updates: changedBy, derived, bodies } = await walkSectionChanges(rows, order, (revisions) =>
      this.readInSpace(requestId, "page.block-updates.bodies", spaceId, (tx) => readRevisionBodies(tx, spaceId, pageId, revisions)));
    if (derived.length > 0) {
      await this.inSpace(requestId, "page.block-updates.keep", spaceId, (tx) => keepSectionChanges(tx, spaceId, pageId, derived, bodies)).catch(() => undefined);
    }
    const updates = new Map<string, PageBlockAwareness["updated"]>();
    for (const [bid, row] of changedBy) {
      const { revision, authors, conversationIds, createdAt } = revisionOf(row);
      updates.set(bid, { revision, authors, conversationIds, createdAt });
    }
    return { headRevision, order, updates };
  }

  async blame(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal }): Promise<PageBlame> {
    const { requestId, spaceId, pageId } = pageScope(input);
    const { rows, userId } = await this.readInSpace(requestId, "page.blame", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const row = await this.page(tx, spaceId, actor, pageId, "read");
      const rows = await tx.query<BlameRevisionRow>({ name: "page_blame_line_v1",
        text: `WITH line AS (SELECT revision, blame FROM data.page_revisions
            WHERE space_id=$1 AND page_id=$2 AND revision <= $3 AND kind NOT IN ('suggestion','purge'))
          SELECT revision, blame FROM line WHERE revision >= COALESCE((SELECT max(revision) FROM line WHERE blame IS NOT NULL), 0)
          ORDER BY revision`,
        values: [spaceId, pageId, Number(row.head_revision)], maxRows: MAX_GIT_REVISIONS });
      return { rows, userId: actor.userId };
    });
    const head = await walkBlame(rows,
      (revisions) => this.readInSpace(requestId, "page.blame.bodies", spaceId, (tx) => readRevisionBodies(tx, spaceId, pageId, revisions)),
      (derived) => this.inSpace(requestId, "page.blame.keep", spaceId, (tx) => keepBlames(tx, spaceId, pageId, derived)));
    if (!head) throw new PageControlError("page_not_found", 404);
    const named = collectBlameNamedRevisions(head.runs);
    const { revisions, conversations } = named.length === 0 ? { revisions: [], conversations: [] }
      : await this.readInSpace(requestId, "page.blame.revisions", spaceId, async (tx) => {
        const revisions = (await tx.query<RevisionRow>({ name: "page_blame_revisions_v2",
          text: `SELECT ${REVISION_META_COLUMNS}
            FROM data.page_revisions WHERE space_id=$1 AND page_id=$2 AND revision = ANY($3::bigint[]) ORDER BY revision`,
          values: [spaceId, pageId, named], maxRows: named.length })).map(revisionOf);
        const ids = collectBlameConversationIds(JSON.stringify(revisions.map((r) => r.conversationIds)), MAX_BLAME_CONVERSATIONS);
        const conversations = ids.length === 0 ? [] : (await tx.query<QueryResultRow & { channel_id: string; name: string | null }>({
          name: "page_blame_conversations_v2",
          text: `SELECT c.channel_id, c.name FROM data.channels c
            WHERE c.space_id=$1 AND c.channel_id = ANY($2::text[])
              AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c", principalKindSql: "'user'", principalIdSql: "$3" })}
            ORDER BY array_position($2::text[], c.channel_id)`,
          values: [spaceId, ids, userId], maxRows: ids.length })).map((r) => ({ conversationId: r.channel_id, name: r.name ?? "" }));
        return { revisions, conversations };
      });
    return { pageId, revision: head.revision, body: head.body, runs: head.runs, revisions, conversations };
  }

  async revisionMoment(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    revision: number; conversationId: string }): Promise<PageRevisionMoment | null> {
    const spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId"), conversationId = bounded(input.conversationId, "conversationId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.revision-moment", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      await this.page(tx, spaceId, actor, pageId, "read");
      const [row] = await tx.query<QueryResultRow & { message_id: string; timeline_sequence: string | number }>({ name: "page_revision_moment_v1",
        text: `SELECT m.message_id, m.timeline_sequence FROM data.page_revisions r
          JOIN data.channels c ON c.space_id=r.space_id AND c.channel_id=$4
          CROSS JOIN LATERAL (SELECT message_id, timeline_sequence FROM data.messages m
            WHERE m.space_id=c.space_id AND m.channel_id=c.channel_id AND m.deleted_at IS NULL AND m.sent_at <= r.created_at
            ORDER BY m.timeline_sequence DESC LIMIT 1) m
          WHERE r.space_id=$1 AND r.page_id=$2 AND r.revision=$3 AND $4 = ANY(r.conversation_ids)
            AND ${channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "c", principalKindSql: "'user'", principalIdSql: "$5" })}`,
        values: [spaceId, pageId, input.revision, conversationId, actor.userId], maxRows: 1 });
      return row ? { conversationId, messageId: row.message_id, sequence: Number(row.timeline_sequence) } : null;
    });
  }

  async recentChanges(input: { requestId: string; spaceId: string; principal: PagePrincipal; limit?: number }): Promise<{ changes: PageRecentChange[] }> {
    const spaceId = bounded(input.spaceId, "spaceId");
    const limit = Math.min(Math.max(Number.isFinite(input.limit) ? Math.trunc(input.limit!) : RECENT_CHANGES, 1), MAX_RECENT_CHANGES);
    const loaded = await this.readInSpace(bounded(input.requestId, "requestId"), "page.recent-changes", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, false);
      const candidates = (await this.accessibleTree(tx, spaceId, actor))
        .sort((a, b) => Date.parse(iso(b.updated_at)) - Date.parse(iso(a.updated_at))).slice(0, limit + RECENT_CHANGE_SPARES);
      if (candidates.length === 0) return { candidates, rows: [] as Array<RevisionRow & { page_id: string }> };
      const rows = await tx.query<RevisionRow & { page_id: string }>({ name: "page_recent_revisions_v1",
        text: `SELECT head.page_id,r.revision,r.kind,r.body,r.authors_json,r.conversation_ids,r.based_on_revision,r.created_at
          FROM unnest($2::text[], $3::bigint[]) AS head(page_id, revision)
          CROSS JOIN LATERAL (SELECT revision,kind,body,authors_json,conversation_ids,based_on_revision,created_at
            FROM data.page_revisions WHERE space_id=$1 AND page_id=head.page_id AND revision <= head.revision
              AND kind NOT IN ('suggestion','purge') ORDER BY revision DESC LIMIT 2) r`,
        values: [spaceId, candidates.map((r) => r.page_id), candidates.map((r) => String(r.head_revision))], maxRows: candidates.length * 2 });
      return { candidates, rows };
    });
    if (loaded.candidates.length === 0) return { changes: [] };
    const byPage = new Map<string, Array<RevisionRow & { page_id: string }>>();
    for (const row of loaded.rows) byPage.set(row.page_id, [...(byPage.get(row.page_id) ?? []), row]);
    const changes: PageRecentChange[] = [];
    for (const page of loaded.candidates) {
      const [head, before] = (byPage.get(page.page_id) ?? []).sort((a, b) => Number(b.revision) - Number(a.revision));
      if (!head) continue;
      const after = head.body ?? "", { revision, authors, createdAt } = revisionOf(head);
      const older = before && (Number(before.revision) === 1 ? canonicalPageMarkdown(before.body ?? "") : before.body ?? "");
      const { blockId: bid, gist } = older !== undefined ? pageChangeGist(older, after) : { blockId: null, gist: null };
      const block = bid ? pageBlocks(after).find((item) => item.id === bid) : undefined;
      changes.push({ pageId: page.page_id, title: page.title ?? UNNAMED_PAGE, revision, createdAt, authors,
        created: !before && revision === 1, block: block ? { id: block.id, title: block.title } : null, gist });
    }
    return { changes: changes.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, limit) };
  }

  private async insertPageAccessSubjects(tx: DatabaseTransaction, spaceId: string, pageId: string,
    subjects: ReadonlyArray<{ userId: string; access: "read" | "edit" }>, now: string): Promise<void> {
    if (subjects.length > 500) throw new PageControlError("invalid_request", 400, "too many subjects");
    const seen = new Set<string>();
    for (const subject of subjects) {
      if (subject.access !== "read" && subject.access !== "edit") throw new PageControlError("invalid_request", 400, "access is read or edit");
      const userId = bounded(subject.userId, "userId");
      if (seen.has(userId)) continue;
      seen.add(userId);
      await tx.query({ name: "page_access_set_v1",
        text: `INSERT INTO data.page_access (space_id,page_id,subject_kind,subject_id,access,created_at)
          SELECT $1,$2,'user',$3,$4,$5 WHERE EXISTS (SELECT 1 FROM data.space_members WHERE space_id=$1 AND user_id=$3)
          ON CONFLICT (space_id, page_id, subject_kind, subject_id) DO NOTHING`,
        values: [spaceId, pageId, userId, subject.access, now], maxRows: 0 });
    }
  }

  async update(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    parentPageId?: string | null; afterPageId?: string | null; beforePageId?: string;
    accessMode?: "open" | "restricted"; agentSuggestOnly?: boolean;
    access?: Array<{ userId: string; access: "read" | "edit" }> }): Promise<{ page: PageSummary }> {
    const requestId = bounded(input.requestId, "requestId"), spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    const { page, restrictedSubtreeIds } = await this.inSpace(requestId, "page.update", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      this.requireStructure(actor);
      const row = await this.page(tx, spaceId, actor, pageId, "edit");
      const now = new Date().toISOString();
      const parent = input.parentPageId === undefined ? row.parent_page_id
        : input.parentPageId === null ? null : bounded(input.parentPageId, "parentPageId");
      const plan = validatePageUpdateInput(
        input.beforePageId !== undefined, input.afterPageId !== undefined, input.parentPageId !== undefined,
        parent === null, input.accessMode !== undefined, input.access !== undefined, input.access?.length ?? 0,
        actor.role, input.accessMode ?? row.access_mode,
      );
      assertDocCheck(plan);
      let position = row.position;
      if (plan.reposition) {
        if (parent) { await this.page(tx, spaceId, actor, parent, "edit"); await this.rejectCycle(tx, spaceId, pageId, parent); }
        position = input.beforePageId !== undefined
          ? await this.positionBefore(tx, spaceId, parent, bounded(input.beforePageId, "beforePageId"))
          : await this.positionAfter(tx, spaceId, parent, input.afterPageId ?? null);
      }
      await tx.query({ name: "page_update_v2",
        text: `UPDATE data.pages SET parent_page_id=$3, position=$4, access_mode=$5,
            agent_suggest_only=$6, version=version+1, updated_at=$7 WHERE space_id=$1 AND page_id=$2`,
        values: [spaceId, pageId, parent, position, plan.effective_access_mode, input.agentSuggestOnly ?? row.agent_suggest_only, now], maxRows: 0 });
      if (input.access !== undefined) {
        await tx.query({ name: "page_access_clear_v1", text: "DELETE FROM data.page_access WHERE space_id=$1 AND page_id=$2", values: [spaceId, pageId], maxRows: 0 });
        await this.insertPageAccessSubjects(tx, spaceId, pageId, input.access, now);
      }
      let updated = await this.page(tx, spaceId, actor, pageId, "read");
      let restrictedSubtreeIds: string[] = [];
      if (!updated.openToAll) {
        restrictedSubtreeIds = await queryRestrictedSubtreePageIds(tx, spaceId, pageId, MAX_DEPTH, MAX_PAGES);
        await tx.query({ name: "page_reset_subtree_public_history_v1",
          text: `WITH RECURSIVE subtree(page_id, depth) AS (
              SELECT page_id, 0 FROM data.pages WHERE space_id=$1 AND page_id=$2
              UNION ALL SELECT p.page_id, s.depth + 1 FROM data.pages p JOIN subtree s ON p.parent_page_id = s.page_id
              WHERE p.space_id=$1 AND s.depth < ${MAX_DEPTH}
            ) UPDATE data.pages SET public_history_enabled=FALSE, version=version+1, updated_at=$3
            WHERE space_id=$1 AND page_id IN (SELECT page_id FROM subtree) AND public_history_enabled=TRUE`,
          values: [spaceId, pageId, now], maxRows: 0 });
        updated = { ...updated, public_history_enabled: false };
      }
      return { page: this.summary(updated), restrictedSubtreeIds };
    });
    if (restrictedSubtreeIds.length > 0) {
      await this.publicShareRoutes.clearPublications({ requestId, operation: "page.update.sitemap_clear" }, { kind: "page", spaceId, targetIds: restrictedSubtreeIds });
    }
    return { page };
  }

  private async rejectCycle(tx: DatabaseTransaction, spaceId: string, pageId: string, parent: string) {
    const rows = await tx.query<QueryResultRow & { page_id: string }>({ name: "page_ancestors_v1",
      text: `WITH RECURSIVE up(page_id, parent_page_id, depth) AS (
          SELECT page_id, parent_page_id, 0 FROM data.pages WHERE space_id=$1 AND page_id=$2
          UNION ALL SELECT p.page_id, p.parent_page_id, up.depth+1 FROM data.pages p
            JOIN up ON p.page_id=up.parent_page_id WHERE p.space_id=$1 AND up.depth < ${MAX_DEPTH}
        ) SELECT page_id FROM up`,
      values: [spaceId, parent], maxRows: MAX_DEPTH + 1 });
    assertDocCheck(checkPageMoveCycle(rows.map((r) => r.page_id), pageId, MAX_DEPTH));
  }

  async exists(input: { requestId: string; spaceId: string; pageId: string }): Promise<boolean> {
    const spaceId = bounded(input.spaceId, "spaceId");
    return this.readInSpace(bounded(input.requestId, "requestId"), "page.exists", spaceId, async (tx) =>
      (await tx.query({ name: "page_exists_v1", text: "SELECT 1 FROM data.pages WHERE space_id=$1 AND page_id=$2",
        values: [spaceId, bounded(input.pageId, "pageId")], maxRows: 1 })).length === 1);
  }

  async publish(input: { requestId: string; spaceId: string; pageId: string; principal: PagePrincipal;
    published?: boolean; publicSlug?: string | null; publicHistoryEnabled?: boolean }): Promise<{ page: PageSummary }> {
    const requestId = bounded(input.requestId, "requestId"), spaceId = bounded(input.spaceId, "spaceId"), pageId = bounded(input.pageId, "pageId");
    const { hasUpdate: hasSlugUpdate, slug: nextSlug } = resolvePublicSlugUpdate(
      input.publicSlug, (message) => new PageControlError("invalid_public_slug", 400, message));
    const { page } = await this.inSpace(requestId, "page.publish", spaceId, async (tx) => {
      const actor = await pageActor(tx, spaceId, input.principal, true);
      this.requireStructure(actor);
      const isAdminOrOwner = actor.role === "owner" || actor.role === "admin";
      if (pagePublishGateStatus({ isAdminOrOwner, pageExists: true, requestedPublish: true, openToEveryMember: true }) === 403) {
        throw new PageControlError("page_publish_admin_only", 403, "Only Space owners and admins publish pages");
      }
      const tree = await this.accessibleTree(tx, spaceId, actor, [pageId], [pageId]);
      const row = tree.find((item) => item.page_id === pageId);
      const nextPublishedReq = input.published ?? (row ? row.published_at !== null : false);
      const gate = pagePublishGateStatus({ isAdminOrOwner, pageExists: Boolean(row), requestedPublish: nextPublishedReq,
        openToEveryMember: row ? openToEveryMember(tree, pageId) : false });
      const plan = planPagePublishTransition(
        gate, Boolean(row), Boolean(row && row.published_at !== null), row?.public_history_enabled === true,
        Boolean(row && row.public_slug !== null), input.published !== undefined, input.published === true,
        input.publicHistoryEnabled !== undefined, input.publicHistoryEnabled === true, hasSlugUpdate,
      );
      assertDocCheck(plan);
      const effectiveSlug = hasSlugUpdate ? nextSlug : plan.lock_initial_slug ? (derivePublicSlugFromTitle(resolvedPageTitle(row!.title)) ?? "") : null;
      await tx.query({ name: "page_publish_v3",
        text: `UPDATE data.pages SET published_at=CASE WHEN $3 THEN COALESCE(published_at, now()) END,
            public_slug=CASE WHEN $4 THEN $5 ELSE public_slug END, public_history_enabled=$6,
            version=version+1, updated_at=now() WHERE space_id=$1 AND page_id=$2`,
        values: [spaceId, pageId, plan.next_published, plan.write_slug, effectiveSlug, plan.next_public_history], maxRows: 0 });
      return { page: this.summary(await this.page(tx, spaceId, actor, pageId, "read")) };
    });
    if (!page.publicId) page.publicId = await this.ensurePagePublicId(requestId, spaceId, pageId);
    await syncPagePublicationRoute(this.publicShareRoutes, {
      requestId, operation: "page.publish.sitemap_sync", spaceId, pageId,
      publicId: page.publicId, publicSlug: page.publicSlug, title: page.title, publishedAt: page.publishedAt, updatedAt: page.updatedAt });
    return { page };
  }
}
