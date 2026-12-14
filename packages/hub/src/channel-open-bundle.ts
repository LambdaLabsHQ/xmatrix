import { PostgresPageRepository, type PostgresMessagePlacement } from "@xmatrix/db";
import {
  hasOperationalAgentInvocation,
  MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  messageReferenceSpans,
  pageBlocks,
  parseAgentStopInvocation,
  parseAutoLaunchMentions,
  parseConnectorInvocation,
  type AgentInvocationQueryPage,
  type BlockEvaluationTraceRecord,
  type ChannelMessage,
  type ChannelOpenBundle,
  type ChannelOpenBundlePageSummary,
  type ChannelOpenBundlePrivateConnectorResult,
  type PageCursorTrailEntry,
  type PageDocument,
  type PageLink,
  type PageMessageEdit,
} from "@xmatrix/protocol";
import { channelMessageHistory, channelMessageOutline } from "./channel-messages";
import { connectorActionRequestRepository } from "./connectors/credentials";
import { readConnectorPrivateResults } from "./connectors/private-result-content";
import { pendingCrossSpaceReadsForChannel } from "./cross-space-read";
import { pageDatabaseOptions } from "./index-routes-pages";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import {
  evictCachedMessageRoute,
  postgresCachedMessageRoute,
  postgresListChannelEvaluationTraces,
} from "./postgres-message-authority";
import { runtimeRepository } from "./runtime";
import type { Env } from "./types";

const MAX_BUNDLE_MESSAGE_IDS = 100;
const MAX_BUNDLE_PAGE_DOCUMENTS = 16;
const MAX_BUNDLE_PAGE_SUMMARIES = 24;
const MAX_BUNDLE_PAGE_REVISIONS = 24;
const MAX_BUNDLE_LINKED_PAGES = 12;
const MAX_BATCH_TAIL_PAGE_SUMMARIES = 48;

/** Only attest a version the history or edits read actually supplied. */
export function channelOpenContentAuthority(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)
    || !("protocolVersion" in raw) || raw.protocolVersion !== 1 || !("contentRevision" in raw)) return undefined;
  const revision = raw.contentRevision;
  return typeof revision === "number" && Number.isSafeInteger(revision) && revision >= 0
    ? { protocolVersion: 1 as const, contentRevision: revision }
    : undefined;
}

/** Separate reads may straddle a commit, even when sent in one response.
 * An unverified empty answer would suppress the client's own edit lookup. */
export function editsMatchOpeningHistory(historyRevision: number | null, editsAuthority: unknown): boolean {
  return historyRevision !== null && historyRevision === channelOpenContentAuthority(editsAuthority)?.contentRevision;
}

export interface ChannelOpenParallelReads {
  readonly route: Promise<{ placement: PostgresMessagePlacement; fromCache: boolean } | null>;
  readonly regionOnly: boolean;
  readonly evaluationTraces: Promise<BlockEvaluationTraceRecord[] | undefined>;
  readonly pendingCrossSpaceReads: Promise<unknown[] | undefined>;
  readonly connectorActionRequests: Promise<unknown[] | undefined>;
  readonly memoryCursorTrail: Promise<readonly PageCursorTrailEntry[] | undefined>;
  readonly linkedPages: Promise<readonly PageLink[] | undefined>;
  readonly outline?: Promise<{ entries: unknown[] } | undefined>;
  readonly requestPageDoc: (pageId: string) => Promise<PageDocument | null>;
  readonly requestPageRevision: (pageId: string, revision: number) => Promise<PageDocument | null>;
}

function createPageRepository(env: Env): PostgresPageRepository {
  return new PostgresPageRepository(
    createPostgresAuthorityDatabase(env, pageDatabaseOptions),
    pageRepositoryOptions(env),
  );
}

/**
 * Starts the channel-open sidecar reads that do not depend on the returned
 * history page so they run concurrently with `history` on the same open turn.
 * When `regionOnly` is true (adjacent older-page shard), channel-wide static
 * reads are skipped so off-screen regions only fetch window-scoped data.
 */
export function startChannelOpenParallelReads(
  env: Env,
  input: {
    readonly channelId: string;
    readonly actorUserId: string;
    readonly includeOutline?: boolean;
    readonly regionOnly?: boolean;
  },
): ChannelOpenParallelReads {
  const { channelId, actorUserId } = input;
  const regionOnly = input.regionOnly === true;
  const principal = { kind: "user" as const, id: actorUserId };
  const route = postgresCachedMessageRoute(env, channelId, `channel-open-route:${crypto.randomUUID()}`)
    .catch(() => null);
  let cachedPageRepo: PostgresPageRepository | null = null;
  const pageRepo = () => (cachedPageRepo ??= createPageRepository(env));
  const inFlightPages = new Map<string, Promise<PageDocument | null>>();
  const requestPage = (pageId: string, revision?: number): Promise<PageDocument | null> => {
    const key = revision === undefined ? pageId : `${pageId}:${revision}`;
    let existing = inFlightPages.get(key);
    if (!existing) {
      existing = route.then((resolved) => {
        if (!resolved) return null;
        return pageRepo().read({
          requestId: crypto.randomUUID(),
          spaceId: resolved.placement.spaceId,
          pageId,
          principal,
          ...(revision !== undefined ? { revision } : {}),
        }).then((res) => res.page).catch(() => null);
      });
      inFlightPages.set(key, existing);
    }
    return existing;
  };
  const requestPageDoc = (pageId: string): Promise<PageDocument | null> => requestPage(pageId);
  const requestPageRevision = (pageId: string, revision: number): Promise<PageDocument | null> =>
    requestPage(pageId, revision);
  if (regionOnly) {
    return {
      route,
      regionOnly: true,
      evaluationTraces: Promise.resolve(undefined),
      pendingCrossSpaceReads: Promise.resolve(undefined),
      connectorActionRequests: Promise.resolve(undefined),
      memoryCursorTrail: Promise.resolve(undefined),
      linkedPages: Promise.resolve(undefined),
      requestPageDoc,
      requestPageRevision,
    };
  }
  const evaluationTraces = postgresListChannelEvaluationTraces(env, { channelId, principal })
    .catch(() => undefined);
  const pendingCrossSpaceReads = pendingCrossSpaceReadsForChannel(env, channelId, actorUserId)
    .catch(() => undefined);
  const connectorActionRequests = route.then(async (resolved) => {
    if (!resolved) return undefined;
    try {
      return await connectorActionRequestRepository(env).pending({
        channelId,
        spaceId: resolved.placement.spaceId,
        actorUserId,
      });
    } catch (error) {
      const status = (error as { status?: unknown })?.status;
      if (status === 403) return [];
      if (resolved.fromCache && status === 404) {
        evictCachedMessageRoute(env, channelId);
        const fresh = await postgresCachedMessageRoute(env, channelId, `channel-open-approvals-retry:${crypto.randomUUID()}`).catch(() => null);
        if (!fresh) return undefined;
        try {
          return await connectorActionRequestRepository(env).pending({
            channelId,
            spaceId: fresh.placement.spaceId,
            actorUserId,
          });
        } catch (retryError) {
          return (retryError as { status?: unknown })?.status === 403 ? [] : undefined;
        }
      }
      return undefined;
    }
  });
  const memoryCursorTrail = route.then(async (resolved) => {
    if (!resolved) return undefined;
    const entries = await pageRepo()
      .conversationCursorTrail({
        requestId: crypto.randomUUID(),
        conversationId: channelId,
        spaceId: resolved.placement.spaceId,
        principal,
      })
      .then((res) => res.entries)
      .catch(() => undefined);
    // Pipeline: immediately pre-fetch full documents and auto-diff baselines for
    // active Memory cursor trail blocks in parallel with history instead of
    // waiting for Wave 2/3 barriers.
    if (entries) {
      const started = new Set<string>();
      for (const entry of entries) {
        if (!entry.blockId.trim() || started.has(entry.pageId)) continue;
        if (started.size >= MAX_BUNDLE_PAGE_DOCUMENTS) break;
        started.add(entry.pageId);
        void requestPageDoc(entry.pageId).then((doc) => {
          if (doc && doc.headRevision > 1 && (entry.verb === "editing" || doc.revisionInfo?.conversationIds?.includes(channelId))) {
            void requestPageRevision(entry.pageId, doc.headRevision - 1);
          }
        });
      }
    }
    return entries;
  });
  const linkedPages = route.then(async (resolved) => {
    if (!resolved) return undefined;
    const links = await pageRepo()
      .links({
        requestId: crypto.randomUUID(),
        spaceId: resolved.placement.spaceId,
        conversationId: channelId,
        principal,
      })
      .then((res) => res.links)
      .catch(() => undefined);
    // Pipeline: start reading linked PageDocuments and their auto-diff baselines
    // as soon as Wave 1 links resolve, overlapping with history and Wave 2.
    if (links) {
      let linkedCount = 0;
      const started = new Set<string>();
      for (const link of links) {
        if (linkedCount >= MAX_BUNDLE_LINKED_PAGES) break;
        if (link.source !== "read" || link.anchor?.quote) {
          linkedCount += 1;
          if (started.has(link.pageId)) continue;
          started.add(link.pageId);
          void requestPageDoc(link.pageId).then((doc) => {
            if (doc && doc.headRevision > 1 && doc.revisionInfo?.conversationIds?.includes(channelId)) {
              void requestPageRevision(link.pageId, doc.headRevision - 1);
            }
          });
        }
      }
    }
    return links;
  });
  const outline = input.includeOutline
    ? channelMessageOutline(env, { channelId, principal })
      .then((res) => ({ entries: [...res.entries] }))
      .catch(() => undefined)
    : undefined;
  return {
    route,
    regionOnly: false,
    evaluationTraces,
    pendingCrossSpaceReads,
    connectorActionRequests,
    memoryCursorTrail,
    linkedPages,
    ...(outline ? { outline } : {}),
    requestPageDoc,
    requestPageRevision,
  };
}

type BundleMessageLike = Pick<ChannelMessage, "messageId" | "from" | "metadata"> & {
  readonly body?: string;
  readonly recalledAt?: string | null;
};

export function extractBundleWindowTargets(
  messages: readonly BundleMessageLike[],
  actorUserId: string,
): {
  readonly launchSourceMessageIds: string[];
  readonly launchQueryMessageIds: string[];
  readonly agentMessageIds: string[];
  readonly ownedPrivateResultMessageIds: string[];
  readonly inlineEmbedPageIds: string[];
  readonly inlineChipOnlyPageIds: string[];
} {
  const launchIds: string[] = [];
  const launchQueryIds: string[] = [];
  const agentIds: string[] = [];
  const privateIds: string[] = [];
  const inlineEmbedIds: string[] = [];
  const inlineChipIds: string[] = [];
  const seenLaunch = new Set<string>();
  const seenAgent = new Set<string>();
  const seenPrivate = new Set<string>();
  const seenEmbed = new Set<string>();
  const seenChip = new Set<string>();

  // Scan newest-to-oldest so windows larger than the per-query caps always
  // keep the Frame-0 visible tail messages and newest inline Memory references
  // instead of truncating them in favor of off-screen older messages.
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i]!;
    const id = typeof message.messageId === "string" ? message.messageId.trim() : "";
    const rawBody = typeof message.body === "string" ? message.body : "";
    const connectorInvocation = rawBody ? parseConnectorInvocation(rawBody) : null;
    const isPureConnectorInvocation = Boolean(
      connectorInvocation && rawBody.slice(connectorInvocation.end).trim().length === 0,
    );
    if (id) {
      if (!isPureConnectorInvocation && launchIds.length < MAX_BUNDLE_MESSAGE_IDS && !seenLaunch.has(id)) {
        seenLaunch.add(id);
        launchIds.push(id);
        // Mirror client `isInvocationSource`: only human messages or messages carrying
        // an operational Agent mention / `@auto` / stop command can have launch records.
        // All window IDs stay in `launchSourceMessageIds` so client cache coverage hits 100%.
        const isInvocationCandidate =
          message.from?.kind === "user"
          || hasOperationalAgentInvocation(rawBody)
          || parseAutoLaunchMentions(rawBody).length > 0
          || parseAgentStopInvocation(rawBody) !== undefined;
        if (isInvocationCandidate) {
          launchQueryIds.push(id);
        }
      }
      if (
        !isPureConnectorInvocation
        && message.from?.kind === "agent"
        && agentIds.length < MAX_BUNDLE_MESSAGE_IDS
        && !seenAgent.has(id)
      ) {
        seenAgent.add(id);
        agentIds.push(id);
      }
      if (
        message.from?.kind === "app"
        && !message.recalledAt
        && message.metadata?.xmatrixPrivateConnectorResultOwner === actorUserId
        && privateIds.length < MAX_BUNDLE_MESSAGE_IDS
        && !seenPrivate.has(id)
      ) {
        seenPrivate.add(id);
        privateIds.push(id);
      }
    }
    if (!message.recalledAt && rawBody.includes("page:")) {
      for (const span of messageReferenceSpans(rawBody)) {
        if (span.kind !== "page") continue;
        if (span.blockId?.trim()) {
          if (!seenEmbed.has(span.pageId)) {
            seenEmbed.add(span.pageId);
            inlineEmbedIds.push(span.pageId);
          }
        } else if (!seenChip.has(span.pageId)) {
          seenChip.add(span.pageId);
          inlineChipIds.push(span.pageId);
        }
      }
    }
  }
  launchIds.reverse();
  launchQueryIds.reverse();
  agentIds.reverse();
  privateIds.reverse();
  return {
    launchSourceMessageIds: launchIds,
    launchQueryMessageIds: launchQueryIds,
    agentMessageIds: agentIds,
    ownedPrivateResultMessageIds: privateIds,
    inlineEmbedPageIds: inlineEmbedIds,
    inlineChipOnlyPageIds: inlineChipIds.filter((pageId) => !seenEmbed.has(pageId)),
  };
}

function pageSummaryOf(doc: PageDocument): ChannelOpenBundlePageSummary {
  const blocks = pageBlocks(doc.body);
  const sections: Record<string, string> = {};
  for (const block of blocks) {
    if (block.id && block.title.trim()) {
      sections[block.id] = block.title.trim();
    }
  }
  return {
    pageId: doc.pageId,
    title: doc.title,
    headRevision: doc.headRevision,
    ...(Object.keys(sections).length > 0 ? { sections } : {}),
  };
}

function collectEditRunRevisions(edit: PageMessageEdit): number[] {
  const runs: Array<{ from: number; to: number }> = [];
  for (const { revision, basedOnRevision } of edit.revisions) {
    const base = basedOnRevision ?? revision - 1;
    const last = runs.at(-1);
    if (last && last.to === base) last.to = revision;
    else runs.push({ from: base, to: revision });
  }
  const revs = new Set<number>();
  for (const { from, to } of runs) {
    if (from > 0) revs.add(from);
    if (to > 0) revs.add(to);
  }
  return [...revs];
}

/**
 * Completes the `ChannelOpenBundle` after `history` finishes by querying
 * window-scoped launches, page edits, private connector results, layout-required
 * Memory documents/revisions, and chip-only page summaries in parallel.
 * Each section is fault-isolated so an unavailable secondary store never blocks
 * opening a Channel.
 */
export async function finishChannelOpenBundle(
  env: Env,
  input: {
    readonly channelId: string;
    readonly actorUserId: string;
    readonly historyMessages: readonly BundleMessageLike[];
    readonly historyContentRevision: number | null;
    readonly parallelReads: ChannelOpenParallelReads;
  },
): Promise<ChannelOpenBundle | null> {
  const resolvedRoute = await input.parallelReads.route;
  if (!resolvedRoute) return null;
  const { placement } = resolvedRoute;
  const principal = { kind: "user" as const, id: input.actorUserId };
  const pageRepo = createPageRepository(env);
  const {
    launchSourceMessageIds,
    launchQueryMessageIds,
    agentMessageIds,
    ownedPrivateResultMessageIds,
    inlineEmbedPageIds,
    inlineChipOnlyPageIds,
  } = extractBundleWindowTargets(input.historyMessages, input.actorUserId);

  const emptyLaunchesPage: AgentInvocationQueryPage = { launches: [], nextCursor: null };
  const launchesPromise: Promise<AgentInvocationQueryPage | undefined> = launchQueryMessageIds.length > 0
    ? runtimeRepository(env).queryAgentLaunches({
      requestId: crypto.randomUUID(),
      channelId: input.channelId,
      sourceMessageIds: launchQueryMessageIds,
      actorUserId: input.actorUserId,
      resolvedPlacement: placement,
    }).catch(() => undefined)
    : launchSourceMessageIds.length > 0
      ? Promise.resolve(emptyLaunchesPage)
      : Promise.resolve(undefined);

  const { requestPageDoc, requestPageRevision } = input.parallelReads;

  const pageEditsPromise = agentMessageIds.length > 0
    ? pageRepo.conversationPageEdits({
      requestId: crypto.randomUUID(),
      conversationId: input.channelId,
      spaceId: placement.spaceId,
      messageIds: agentMessageIds,
      principal,
    }).then((result) => {
      if (!editsMatchOpeningHistory(input.historyContentRevision, result.contentAuthority)) return undefined;
      // Pipeline: kick off edited page docs and exact diff revisions the instant
      // pageEdits resolves instead of waiting for unrelated Wave 1/2 reads.
      let startedRevs = 0;
      const startedDocs = new Set<string>();
      for (const edit of result.edits ?? []) {
        if (!startedDocs.has(edit.pageId) && startedDocs.size < MAX_BUNDLE_PAGE_DOCUMENTS) {
          startedDocs.add(edit.pageId);
          void requestPageDoc(edit.pageId).then((doc) => {
            if (doc && doc.headRevision > 1) {
              void requestPageRevision(edit.pageId, doc.headRevision - 1);
            }
          });
        }
        for (const rev of collectEditRunRevisions(edit)) {
          if (rev <= 0 || startedRevs >= MAX_BUNDLE_PAGE_REVISIONS) break;
          startedRevs += 1;
          void requestPageRevision(edit.pageId, rev);
        }
      }
      return result;
    }).catch(() => undefined)
    : Promise.resolve(undefined);

  const privateConnectorResultsPromise: Promise<Record<string, ChannelOpenBundlePrivateConnectorResult> | undefined> =
    ownedPrivateResultMessageIds.length > 0
      ? readConnectorPrivateResults(env, {
        channelId: input.channelId,
        messageIds: ownedPrivateResultMessageIds,
        ownerUserId: input.actorUserId,
      }).then(({ results }) => {
        const mapped: Record<string, ChannelOpenBundlePrivateConnectorResult> = {};
        for (const messageId of ownedPrivateResultMessageIds) {
          const detail = results[messageId];
          mapped[messageId] = typeof detail === "string"
            ? { status: "ok", detail }
            : { status: "unavailable" };
        }
        return mapped;
      }).catch(() => undefined)
      : Promise.resolve(undefined);

  // Start reading inline `page:<id>#<block>` documents (and their auto-diff baselines)
  // immediately in parallel with Wave 2.
  for (const pageId of inlineEmbedPageIds.slice(0, MAX_BUNDLE_PAGE_DOCUMENTS)) {
    void requestPageDoc(pageId).then((doc) => {
      if (doc && doc.headRevision > 1 && doc.revisionInfo?.conversationIds?.includes(input.channelId)) {
        void requestPageRevision(pageId, doc.headRevision - 1);
      }
    });
  }
  // Batch-read lightweight chip-only page summaries in one DB session instead
  // of N full-body `pageRepo.read()` roundtrips.
  const chipSummaryIds = inlineChipOnlyPageIds.slice(0, MAX_BUNDLE_PAGE_SUMMARIES);
  const chipSummariesPromise = chipSummaryIds.length > 0
    ? pageRepo.readSummaries({
      requestId: crypto.randomUUID(),
      spaceId: placement.spaceId,
      pageIds: chipSummaryIds,
      principal,
    }).then((res) => res.summaries).catch(() => [])
    : Promise.resolve([]);

  const [
    evaluationTraces,
    pendingCrossSpaceReads,
    connectorActionRequests,
    memoryCursorTrail,
    linkedPages,
    launchesPage,
    pageEditsResult,
    privateConnectorResults,
    outline,
    chipSummaries,
  ] = await Promise.all([
    input.parallelReads.evaluationTraces,
    input.parallelReads.pendingCrossSpaceReads,
    input.parallelReads.connectorActionRequests,
    input.parallelReads.memoryCursorTrail,
    input.parallelReads.linkedPages,
    launchesPromise,
    pageEditsPromise,
    privateConnectorResultsPromise,
    input.parallelReads.outline ?? Promise.resolve(undefined),
    chipSummariesPromise,
  ]);

  // Collect full PageDocument targets strictly needed for layout in this window.
  const fullDocIds = new Set<string>();
  const addFullDoc = (pageId: string) => {
    if (fullDocIds.size < MAX_BUNDLE_PAGE_DOCUMENTS) fullDocIds.add(pageId);
  };
  const editedPageIds = new Set<string>();
  for (const edit of pageEditsResult?.edits ?? []) {
    editedPageIds.add(edit.pageId);
    addFullDoc(edit.pageId);
  }
  for (const pageId of inlineEmbedPageIds) addFullDoc(pageId);
  const trailEditedPageIds = new Set<string>();
  if (!input.parallelReads.regionOnly) {
    for (const entry of memoryCursorTrail ?? []) {
      if (entry.verb === "editing") trailEditedPageIds.add(entry.pageId);
      if (entry.blockId.trim().length > 0) addFullDoc(entry.pageId);
    }
    let linkedCount = 0;
    for (const link of linkedPages ?? []) {
      if (linkedCount >= MAX_BUNDLE_LINKED_PAGES) break;
      if (link.source !== "read" || link.anchor?.quote || editedPageIds.has(link.pageId)) {
        addFullDoc(link.pageId);
        linkedCount += 1;
      }
    }
  }

  const resolvedDocs = await Promise.all(
    [...fullDocIds].map(async (pageId) => [pageId, await requestPageDoc(pageId)] as const),
  );

  const pageDocuments: Record<string, PageDocument> = {};
  const pageSummaries: Record<string, ChannelOpenBundlePageSummary> = {};
  for (const summary of chipSummaries) {
    pageSummaries[summary.pageId] = summary;
  }
  for (const [pageId, doc] of resolvedDocs) {
    if (!doc) continue;
    pageSummaries[pageId] = pageSummaryOf(doc);
    pageDocuments[pageId] = doc;
  }

  // Collect exact historical revisions needed for PageEditCard diffs and MemoryLiveBlockWindow auto-diffs.
  const revisionTargets = new Map<string, { pageId: string; revision: number }>();
  const addRevision = (pageId: string, revision: number) => {
    if (revision <= 0 || revisionTargets.size >= MAX_BUNDLE_PAGE_REVISIONS) return;
    const loadedCurrent = pageDocuments[pageId];
    if (loadedCurrent && loadedCurrent.headRevision === revision) return;
    const key = `${pageId}:${revision}`;
    if (!revisionTargets.has(key)) revisionTargets.set(key, { pageId, revision });
  };
  for (const edit of pageEditsResult?.edits ?? []) {
    for (const rev of collectEditRunRevisions(edit)) {
      addRevision(edit.pageId, rev);
    }
  }
  for (const [pageId, doc] of Object.entries(pageDocuments)) {
    if (doc.headRevision <= 1) continue;
    const latestInFlow = Boolean(doc.revisionInfo?.conversationIds?.includes(input.channelId));
    if (latestInFlow || editedPageIds.has(pageId) || trailEditedPageIds.has(pageId)) {
      addRevision(pageId, doc.headRevision - 1);
    }
  }

  const pageRevisions: Record<string, PageDocument> = {};
  if (revisionTargets.size > 0) {
    const revEntries = await Promise.all(
      [...revisionTargets.entries()].map(async ([key, target]) => [key, await requestPageRevision(target.pageId, target.revision)] as const),
    );
    for (const [key, revDoc] of revEntries) {
      if (revDoc) pageRevisions[key] = revDoc;
    }
  }

  return {
    channelId: input.channelId,
    spaceId: placement.spaceId,
    ...(evaluationTraces !== undefined ? { evaluationTraces } : {}),
    ...(pendingCrossSpaceReads !== undefined ? { pendingCrossSpaceReads } : {}),
    ...(connectorActionRequests !== undefined ? { connectorActionRequests } : {}),
    ...(memoryCursorTrail !== undefined ? { memoryCursorTrail: [...memoryCursorTrail] } : {}),
    ...(linkedPages !== undefined ? { linkedPages: [...linkedPages] } : {}),
    ...(launchesPage !== undefined ? {
      agentLaunches: { sourceMessageIds: launchSourceMessageIds, page: launchesPage },
    } : {}),
    ...(pageEditsResult !== undefined ? {
      pageEdits: {
        messageIds: agentMessageIds,
        spaceId: pageEditsResult.spaceId,
        edits: pageEditsResult.edits,
      },
    } : {}),
    ...(Object.keys(pageSummaries).length > 0 ? { pageSummaries } : {}),
    ...(Object.keys(pageDocuments).length > 0 ? { pageDocuments } : {}),
    ...(Object.keys(pageRevisions).length > 0 ? { pageRevisions } : {}),
    ...(privateConnectorResults !== undefined ? { privateConnectorResults } : {}),
    ...(outline !== undefined ? { outline } : {}),
  };
}

/**
 * Single static-URL Channel open bootstrap (`POST /api/channels/open`).
 * Runs history + independent sidecar reads in parallel under one auth & rate-limit
 * check, eliminating per-Channel CORS preflight storms on cold/uncached opens
 * and hydrating adjacent spatial regions atomically before paint.
 */
export async function openChannelBootstrap(
  env: Env,
  input: {
    readonly channelId: string;
    readonly actorUserId: string;
    readonly historyLimit?: number;
    readonly order?: "sequence" | "position";
    readonly afterSequence?: number;
    readonly ifContentRevision?: number;
    readonly beforePosition?: string;
    readonly beforeMessageId?: string;
    readonly includeOpenBundle?: boolean;
    readonly includeOutline?: boolean;
  },
): Promise<{ history: Record<string, unknown>; unchanged?: boolean; openBundle?: ChannelOpenBundle | null }> {
  const principal = { kind: "user" as const, id: input.actorUserId };
  const isOlderRegion = input.beforePosition !== undefined || input.beforeMessageId !== undefined;
  const parallelReads = input.includeOpenBundle !== false
    ? startChannelOpenParallelReads(env, {
      channelId: input.channelId,
      actorUserId: input.actorUserId,
      includeOutline: input.includeOutline,
      regionOnly: isOlderRegion,
    })
    : null;
  let history: Record<string, unknown>;
  let unchanged: boolean | undefined;
  if (input.ifContentRevision !== undefined && input.afterSequence !== undefined) {
    const delta = await channelMessageHistory(env, {
      channelId: input.channelId,
      principal,
      limit: input.historyLimit ?? 50,
      order: "sequence",
      afterSequence: input.afterSequence,
    });
    const rev = channelOpenContentAuthority(delta.contentAuthority)?.contentRevision;
    if (rev === input.ifContentRevision && delta.hasMore === false) {
      history = delta;
      unchanged = true;
    } else {
      history = await channelMessageHistory(env, {
        channelId: input.channelId,
        principal,
        ...(input.historyLimit !== undefined ? { limit: input.historyLimit } : {}),
        order: "position",
        expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT,
      });
      unchanged = false;
    }
  } else {
    const effectiveOrder = input.order ?? (input.beforePosition !== undefined ? "position" : undefined);
    const shouldExpandFolded = effectiveOrder === "position" && input.afterSequence === undefined;
    history = await channelMessageHistory(env, {
      channelId: input.channelId,
      principal,
      ...(input.historyLimit !== undefined ? { limit: input.historyLimit } : {}),
      ...(input.order !== undefined ? { order: input.order } : {}),
      ...(shouldExpandFolded ? { expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT } : {}),
      ...(input.afterSequence !== undefined ? { afterSequence: input.afterSequence } : {}),
      ...(input.beforePosition !== undefined ? { beforePosition: input.beforePosition } : {}),
      ...(input.beforeMessageId !== undefined ? { beforeMessageId: input.beforeMessageId } : {}),
    });
  }
  if (!parallelReads) return { history, ...(unchanged !== undefined ? { unchanged } : {}) };
  const historyMessages = Array.isArray(history.messages)
    ? history.messages as BundleMessageLike[]
    : [];
  const openBundle = await finishChannelOpenBundle(env, {
    channelId: input.channelId,
    actorUserId: input.actorUserId,
    historyMessages,
    historyContentRevision: channelOpenContentAuthority(history.contentAuthority)?.contentRevision ?? null,
    parallelReads,
  });
  return { history, ...(unchanged !== undefined ? { unchanged } : {}), openBundle };
}

/**
 * Batch-reads lightweight page summaries (`title`, `headRevision`, `sections`)
 * for inline `page:<id>` references appearing across prewarmed channel tails so
 * switching into a prewarmed channel resolves page-reference chips on Frame 0
 * with zero per-page summary HTTP round trips. Returns `undefined` when no tail
 * references a page (zero extra DB queries).
 */
export async function readBatchTailPageSummaries(
  env: Env,
  input: {
    readonly spaceId: string;
    readonly tails: ReadonlyArray<{ readonly messages: readonly Record<string, unknown>[] }>;
    readonly actorUserId: string;
  },
): Promise<Record<string, ChannelOpenBundlePageSummary> | undefined> {
  const seen = new Set<string>();
  const pageIds: string[] = [];
  for (const tail of input.tails) {
    for (const raw of tail.messages) {
      if (raw.recalledAt || raw.deletedAt) continue;
      const body = typeof raw.body === "string" ? raw.body : "";
      if (!body || !body.includes("page:")) continue;
      for (const span of messageReferenceSpans(body)) {
        if (span.kind !== "page" || seen.has(span.pageId)) continue;
        seen.add(span.pageId);
        pageIds.push(span.pageId);
        if (pageIds.length >= MAX_BATCH_TAIL_PAGE_SUMMARIES) break;
      }
      if (pageIds.length >= MAX_BATCH_TAIL_PAGE_SUMMARIES) break;
    }
    if (pageIds.length >= MAX_BATCH_TAIL_PAGE_SUMMARIES) break;
  }
  if (pageIds.length === 0) return undefined;
  const pageRepo = createPageRepository(env);
  const summaries = await pageRepo.readSummaries({
    requestId: crypto.randomUUID(),
    spaceId: input.spaceId,
    pageIds,
    principal: { kind: "user", id: input.actorUserId },
  }).then((res) => res.summaries).catch(() => []);
  if (summaries.length === 0) return undefined;
  const byId: Record<string, ChannelOpenBundlePageSummary> = {};
  for (const summary of summaries) {
    byId[summary.pageId] = summary;
  }
  return byId;
}
