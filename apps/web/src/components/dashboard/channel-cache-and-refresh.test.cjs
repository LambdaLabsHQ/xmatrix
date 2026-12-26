"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { QueryClient, QueryObserver } = require("@tanstack/react-query");
const { installTypeScriptRequire } = require("./typescript-require.cjs");
const { createTestClock, flushMicrotasks } = require("./test-fixtures.cjs");

installTypeScriptRequire();

const { decideChannelFrame } = require("@xmatrix/core-mbt");
const { XMatrixApiError } = require("../../lib/query/api-client.ts");
const { flowLayoutRetention } = require("../../lib/query/flow-layout-retention.ts");
const { xmatrixQueryKeys } = require("../../lib/query/query-keys.ts");
const { pageReferenceSummaryQueryKey } = require("../../lib/pages/page-document-query.ts");
const { privateConnectorResultQueryKey } = require("../../lib/private-connector-result.ts");
const { pageApi } = require("../../lib/pages/page-client.ts");
const { createHistoryBook } = require("./channel-history-book.ts");
const { openingTailRowTarget } = require("./mobile-dock-policy.ts");
const { resolveCachedFocusHistoryWatermark } = require("./send-human-channel-focus.ts");
const { rebuild } = require("./history-input-fixtures.cjs");
const {
  advanceOpeningFrameVisit,
  applyChannelOpenBundleToCaches,
  applyOlderRegionOpenBundleToCaches,
  buildAdmittedOpenBundleFromDisk,
  canApplyChannelOpenBundleSidecars,
  channelEvaluationTracesQueryKey,
  channelOutlineQueryKey,
  completeOpeningContextDependencies,
  hasBundledAgentLaunches,
  hasMissingWindowLayoutDeps,
  hasVerifiedOpeningPageEdits,
  hydrateMissingWindowLayoutDeps,
  invalidateChannelOpenBundleSidecars,
  needsMoreOpeningRows,
  prefetchMissingInlineDiffBaselines,
  prefetchMissingLinkedPageDocuments,
  prefetchMissingPageEditSnapshots,
  purgeProvisionalChannelSidecars,
  purgeStaleChannelPageEdits,
  readBundledAgentLaunches,
  readBundledPageEdits,
  readBundledPageEditsEntry,
  seedBundledPageEdits,
  seedBundledPageSummaries,
  seedEmptyConversationMemory,
  snapshotPersistedOpenBundleFromCaches,
  verifiedOpeningPageEdits,
} = require("./channel-open-bundle-cache.ts");
const {
  hasOpeningContext,
  hasOpeningMemory,
  openingContextStatus,
  openingEditIds,
  openingInlineDiffBaselines,
  openingInlineLinkedPageIds,
  openingTailEdits,
} = require("./channel-opening-context.ts");
const { pageReferenceSnapshot } = require("./page-reference-snapshot.ts");
const {
  createRecentFlowEditSyncPool,
  prefetchVerifiedOpeningPageEdits,
  watchDepartedFlowEdits,
} = require("./departed-flow-edits.ts");
const {
  fetchVersionedMessagePageEdits,
  heldPageMessageEdits,
  initialPageEditsFromWiderScope,
  pageEditsQueryKey,
  pageEditsScopeKey,
  resolveRenderedPageMessageEdits,
  retryPageEdits,
} = require("./page-message-edits-hold.ts");
const {
  markRecoverySlotFinished,
  markRecoverySlotStarted,
  openingFrameRepair,
  openingRecoverySlot,
  resetRecoveryTrackerForVisit,
} = require("./use-opening-frame-recovery.ts");
const { createFastChannelSwitchStore } = require("./fast-channel-switch-stage.tsx");
const { estimateOpeningRowsLowerBoundPx } = require("./timeline-opening-tail.tsx");
const { createChannelSidecarRefresh } = require("./channel-sidecar-refresh.ts");
const {
  runIdempotentMutationFetchWithRetry,
  runWorkspaceFetchWithRetry,
  workspaceAttemptSignal,
  workspaceFetchRetryDelayMs,
  workspaceResponseDefersRetry,
  workspaceResponseIsTransient,
} = require("./workspace-refresh-policy.ts");
const { listenForForegroundRefresh } = require("./foreground-refresh.ts");
const { startAfterPaint, whenQuiet } = require("./start-after-paint.ts");

function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function makeDoc(pageId, headRevision, body = `Body r${headRevision}`, extra = {}) {
  return {
    pageId,
    spaceId: "sp-1",
    title: `Page ${pageId}`,
    body,
    headRevision,
    updatedAt: "2026-12-05T00:00:00.000Z",
    ...extra,
  };
}

function makeSummary(pageId, headRevision, title = `Page ${pageId}`) {
  return { pageId, title, headRevision };
}

function makeEdit(messageId, pageId, fromRevision, toRevision) {
  return {
    id: `ed:${messageId}:${pageId}`,
    messageId,
    pageId,
    pageTitle: `Page ${pageId}`,
    revisions: [{ revision: toRevision, basedOnRevision: fromRevision }],
    summary: "Updated",
    createdAt: "2026-12-05T00:00:00.000Z",
  };
}

// ============================================================================
// 1. Channel Open Bundle Cache, Opening Context & Disk Admission
// ============================================================================

test("channel-open-bundle-cache hydrates caches, enforces revision gates, snapshots to disk, and purges cleanly", async () => {
  const qc = makeClient();
  const userId = "u-1";
  const spaceId = "sp-1";
  const channelId = "ch-1";
  const pageId = "11111111-1111-4111-8111-111111111111";

  // advanceOpeningFrameVisit pins lower-bound watermark and tightens only on promotion or initial resolution.
  const v0 = { channelId: null, visitId: 0, wasProvisional: false, pinned: { headSequence: null, contentRevision: null } };
  const v1 = advanceOpeningFrameVisit(v0, channelId, true, { headSequence: 10, contentRevision: 2 });
  assert.equal(v1.visitId, 1);
  assert.equal(v1.wasProvisional, true);
  // Live WS advance while same visit keeps pinned watermark so opening never livelocks.
  const v1Same = advanceOpeningFrameVisit(v1, channelId, true, { headSequence: 12, contentRevision: 4 });
  assert.equal(v1Same, v1);
  // Provisional -> authoritative promotion tightens watermark.
  const v1Promoted = advanceOpeningFrameVisit(v1, channelId, false, { headSequence: 12, contentRevision: 4 });
  assert.deepEqual(v1Promoted.pinned, { headSequence: 12, contentRevision: 4 });

  // pageReferenceSnapshot prevents older doc/summary from supplying stale preview or title.
  assert.deepEqual(pageReferenceSnapshot(makeDoc(pageId, 1), makeSummary(pageId, 2)), {
    document: undefined,
    summary: makeSummary(pageId, 2),
  });
  assert.deepEqual(pageReferenceSnapshot(makeDoc(pageId, 3), makeSummary(pageId, 2)), {
    document: makeDoc(pageId, 3),
    summary: undefined,
  });

  // Hydrate full bundle at contentRevision=5.
  const edit1 = makeEdit("m1", pageId, 2, 3);
  const doc3 = makeDoc(pageId, 3, "Rev 3 body");
  const doc2 = makeDoc(pageId, 2, "Rev 2 body");
  applyChannelOpenBundleToCaches(
    qc,
    userId,
    {
      channelId,
      spaceId,
      pageSummaries: { [pageId]: makeSummary(pageId, 3) },
      pageDocuments: { [pageId]: doc3 },
      pageRevisions: { [`${pageId}:2`]: doc2 },
      evaluationTraces: [{ evaluationId: "ev-1", status: "completed", turns: [] }],
      pendingCrossSpaceReads: [{ id: "g-1", spaceId, ownerUserId: userId, agentName: "claude" }],
      connectorActionRequests: [{ id: "req-1" }],
      outline: { entries: [{ id: "o-1", heading: "Intro" }] },
      linkedPages: [{ pageId, source: "edit" }],
      memoryCursorTrail: [{ pageId, blockId: "sec-1", actorId: "a1", updatedAt: "2026-12-05T00:00:00Z" }],
      privateConnectorResults: { m1: { status: "ok", summary: "Secret" } },
      agentLaunches: { sourceMessageIds: ["m1"], page: { launches: [{ launchId: "l1", sourceMessageId: "m1" }] } },
      pageEdits: { spaceId, messageIds: ["m1"], edits: [edit1] },
    },
    5,
  );

  // Monotonic revision gate rejects older (4) and unversioned bundles after rev 5.
  assert.equal(canApplyChannelOpenBundleSidecars(qc, userId, channelId, 4), false);
  assert.equal(canApplyChannelOpenBundleSidecars(qc, userId, channelId, undefined), false);
  assert.equal(canApplyChannelOpenBundleSidecars(qc, userId, channelId, 5), true);

  assert.equal(qc.getQueryData(channelEvaluationTracesQueryKey(userId, channelId))?.length, 1);
  assert.equal(qc.getQueryData(channelOutlineQueryKey(userId, channelId))?.length, 1);
  assert.equal(qc.getQueryData(privateConnectorResultQueryKey(userId, channelId, "m1"))?.status, "ok");
  assert.equal(hasBundledAgentLaunches(qc, userId, channelId), true);
  assert.equal(readBundledAgentLaunches(qc, userId, channelId, ["m1"])?.launches.length, 1);
  assert.equal(readBundledPageEdits(qc, userId, channelId, ["m1"], 5)?.edits.length, 1);
  assert.equal(readBundledPageEdits(qc, userId, channelId, ["m1"], 4), undefined);
  assert.ok(readBundledPageEditsEntry(qc, userId, channelId, ["m1"], 5)?.receivedAt);
  assert.equal(hasVerifiedOpeningPageEdits(qc, userId, channelId, 5, ["m1"]), true);
  assert.equal(verifiedOpeningPageEdits(qc, userId, channelId, 5, [])?.length, 0);

  // Opening context verifies memory + page edits + diff revisions in one synchronous check.
  const messages = [{
    messageId: "m1",
    channelId,
    sequence: 1,
    body: `See page:${pageId}#sec-1`,
    from: { kind: "agent", label: "claude:1" },
    sentAt: "2026-12-05T00:00:00Z",
  }];
  const held = { messages, hasOlderMessages: false, cachedAt: 1, contentRevision: 5 };
  assert.equal(hasOpeningMemory(qc, userId, spaceId, channelId, held), true);
  const firstEditIds = openingEditIds(held);
  assert.deepEqual(firstEditIds, ["m1"]);
  assert.equal(openingEditIds(held), firstEditIds, "openingEditIds memoizes by held.messages reference");
  assert.equal(hasOpeningContext(qc, userId, spaceId, channelId, held), true);
  assert.equal(hasMissingWindowLayoutDeps({ queryClient: qc, userId, spaceId, channelId, messages }), false);
  assert.equal(needsMoreOpeningRows(messages), true);

  // Disk snapshot omits sensitive private connector results and passes Z3 admission gate.
  const diskSnap = snapshotPersistedOpenBundleFromCaches({
    queryClient: qc,
    userId,
    spaceId,
    channelId,
    contentRevision: 5,
    tailSequence: 1,
    messages,
  });
  assert.ok(diskSnap);
  assert.equal(diskSnap.docs.length, 1);
  assert.equal(diskSnap.revisions.length, 2);
  assert.equal(diskSnap.openBundle.privateConnectorResults, undefined);

  const admittedBundle = buildAdmittedOpenBundleFromDisk({
    userId,
    entryUserId: userId,
    channelId,
    entryChannelId: channelId,
    spaceId,
    entryRevision: 5,
    catalogRevision: 5,
    entryTailSeq: 1,
    catalogHeadSeq: 1,
    persisted: diskSnap.openBundle,
    pageDocuments: { [pageId]: doc3 },
    pageRevisions: { [`${pageId}:2`]: doc2 },
  });
  assert.ok(admittedBundle?.pageEdits);
  assert.equal(
    buildAdmittedOpenBundleFromDisk({
      userId,
      entryUserId: "other-user",
      channelId,
      entryChannelId: channelId,
      spaceId,
      entryRevision: 5,
      catalogRevision: 5,
      entryTailSeq: 1,
      catalogHeadSeq: 1,
      persisted: diskSnap.openBundle,
    }),
    null,
  );

  // Seed helpers, invalidation, stale purge, and provisional purge.
  seedEmptyConversationMemory(qc, userId, spaceId, "ch-empty");
  seedBundledPageSummaries(qc, userId, spaceId, { [pageId]: makeSummary(pageId, 4) });
  assert.equal(qc.getQueryData(pageReferenceSummaryQueryKey(userId, spaceId, pageId))?.headRevision, 4);
  assert.equal(seedBundledPageEdits(qc, userId, channelId, { spaceId, messageIds: ["m1"], edits: [] }, Date.now(), 4), undefined);
  invalidateChannelOpenBundleSidecars(qc, userId, channelId);
  assert.equal(hasBundledAgentLaunches(qc, userId, channelId), false);
  purgeStaleChannelPageEdits(qc, null, channelId);
  purgeProvisionalChannelSidecars(qc, userId, channelId, spaceId);
  assert.equal(qc.getQueryData(channelOutlineQueryKey(userId, channelId)), undefined);

  // Missing layout deps triggers fallback page read + snapshot prefetch.
  const origRead = pageApi.read;
  const fetchedRevs = [];
  pageApi.read = async (_sp, pid, _tok, rev) => {
    fetchedRevs.push([pid, rev ?? "head"]);
    return { page: makeDoc(pid, rev ?? 2, `Body ${rev ?? 2}`, { revisionInfo: { conversationIds: [channelId] } }) };
  };
  try {
    const qc2 = makeClient();
    const missingPage = "22222222-2222-4222-8222-222222222222";
    const missingMsgs = [{
      messageId: "m2",
      channelId,
      sequence: 2,
      body: `Check page:${missingPage}#s1`,
      from: { kind: "agent" },
      sentAt: "2026-12-05T00:00:00Z",
    }];
    assert.equal(hasMissingWindowLayoutDeps({ queryClient: qc2, userId, spaceId, channelId, messages: missingMsgs }), true);
    await hydrateMissingWindowLayoutDeps({
      queryClient: qc2,
      userId,
      spaceId,
      channelId,
      token: "tok",
      messages: missingMsgs,
      prepending: true,
    });
    assert.ok(fetchedRevs.some(([pid]) => pid === missingPage));
    prefetchMissingPageEditSnapshots(qc2, userId, spaceId, "tok", [makeEdit("m2", missingPage, 1, 2)]);
    await flushMicrotasks(15);

    // A section-enriched page summary satisfies read-only `page:<id>#<section>` chips without full-doc fallback.
    const summaryOnlyPage = "33333333-3333-4333-8333-333333333333";
    seedBundledPageSummaries(qc2, userId, spaceId, {
      [summaryOnlyPage]: { pageId: summaryOnlyPage, title: "Summary Only", headRevision: 4, sections: { s1: "Status" } },
    });
    const summaryMsgs = [{
      messageId: "m3",
      channelId,
      sequence: 3,
      body: `Check page:${summaryOnlyPage}#s1`,
      from: { kind: "agent" },
      sentAt: "2026-12-05T00:00:00Z",
    }];
    const deps = { queryClient: qc2, userId, spaceId, channelId, messages: summaryMsgs };
    seedBundledPageSummaries(qc2, userId, spaceId, { [summaryOnlyPage]: makeSummary(summaryOnlyPage, 4) });
    assert.equal(hasMissingWindowLayoutDeps(deps), false, "late title-only batch keeps same-revision headings");
    assert.equal(hasMissingWindowLayoutDeps({ ...deps, messages: [
      ...summaryMsgs, { ...summaryMsgs[0], body: `Check page:${summaryOnlyPage}#other` },
    ] }), true, "a match on one section does not cover a missing one");
    seedBundledPageSummaries(qc2, userId, spaceId, { [summaryOnlyPage]: makeSummary(summaryOnlyPage, 5) });
    assert.equal(hasMissingWindowLayoutDeps(deps), true, "a newer title invalidates previous headings");

    // Live Overview timelines skip page edits and space-source feed page refs in opening context & layout deps.
    const liveOverviewMsgs = [
      {
        messageId: `app:xmatrix:source:space-pages:${channelId}`,
        channelId,
        sequence: 4,
        body: "Feed page:44444444-4444-4444-8444-444444444444#sec",
        from: { kind: "app" },
        metadata: {
          xmatrixSpacePageFeed: { version: 1, spaceId, scope: "open", updatedAt: "2026-12-05T00:00:00Z", items: [] },
        },
        sentAt: "2026-12-05T00:00:00Z",
      },
      {
        messageId: "m-overview-summary",
        channelId,
        sequence: 5,
        body: `Summary page:${summaryOnlyPage}#s1`,
        from: { kind: "agent" },
        sentAt: "2026-12-05T00:00:00Z",
      },
    ];
    const overviewHeld = { messages: liveOverviewMsgs, hasOlderMessages: false, cachedAt: 1, contentRevision: 12410 };
    seedEmptyConversationMemory(qc2, userId, spaceId, channelId);
    assert.deepEqual(openingEditIds(overviewHeld), []);
    assert.equal(hasOpeningMemory(qc2, userId, spaceId, channelId, overviewHeld), true);
    assert.equal(hasOpeningContext(qc2, userId, spaceId, channelId, overviewHeld), true);
    assert.equal(hasMissingWindowLayoutDeps({ queryClient: qc2, userId, spaceId, channelId, messages: liveOverviewMsgs }), false);

    // Source block slid out of the tail window and Hub omitted `pageEdits` + `linkedPages` + `memoryCursorTrail`:
    // channel metadata and space binding must still identify Live Overview without blocking warmup or opening.
    const qcOverview = makeClient();
    const outOfWindowId = "ch-overview-out-of-window";
    const outOfWindowMsgs = [{
      messageId: "m-overview-tail",
      channelId: outOfWindowId,
      sequence: 60,
      body: `Digest page:${summaryOnlyPage}#s1`,
      from: { kind: "agent" },
      sentAt: "2026-12-05T00:00:00Z",
    }];
    const outOfWindowHeld = { messages: outOfWindowMsgs, hasOlderMessages: true, cachedAt: 1, contentRevision: 99 };
    const channelMetaCtx = { channel: { id: outOfWindowId, metadata: { createdBy: "xmatrix-live-overview" } } };
    const spaceBindCtx = { channel: { id: outOfWindowId, metadata: {} }, spaceMetadata: { liveOverviewChannelId: outOfWindowId } };
    // Missing visible summary still returns false so the visible chip gets its label.
    assert.equal(hasOpeningMemory(qcOverview, userId, spaceId, outOfWindowId, outOfWindowHeld, channelMetaCtx), false);
    seedBundledPageSummaries(qcOverview, userId, spaceId, {
      [summaryOnlyPage]: { pageId: summaryOnlyPage, title: "Summary Only", headRevision: 4, sections: { s1: "Status" } },
    });
    for (const ctx of [channelMetaCtx, spaceBindCtx]) {
      assert.deepEqual(openingEditIds(outOfWindowHeld, ctx), []);
      assert.equal(hasOpeningMemory(qcOverview, userId, spaceId, outOfWindowId, outOfWindowHeld, ctx), true);
      assert.equal(hasOpeningContext(qcOverview, userId, spaceId, outOfWindowId, outOfWindowHeld, ctx), true);
      assert.equal(hasMissingWindowLayoutDeps({
        queryClient: qcOverview, userId, spaceId, channelId: outOfWindowId, messages: outOfWindowMsgs,
        channel: ctx.channel, spaceMetadata: ctx.spaceMetadata,
      }), false);
    }
    qcOverview.clear();

    // Conservative multi-line lower bound avoids forcing synchronous Frame-0 layout measurement on rich tails.
    assert.equal(estimateOpeningRowsLowerBoundPx([{ body: "one line", isCompactRow: false }]), 31);
    assert.equal(estimateOpeningRowsLowerBoundPx([{ body: "fold", isCompactRow: true }]), 28);
    const richRows = Array.from({ length: 8 }, () => ({
      body: "Line 1\nLine 2\nLine 3\nLine 4\nLine 5\nLine 6\nLine 7",
      isCompactRow: false,
    }));
    assert.ok(estimateOpeningRowsLowerBoundPx(richRows) >= 900);
    assert.equal(
      estimateOpeningRowsLowerBoundPx([{ body: "with media", isCompactRow: false, minAttachmentPx: 140 }]),
      171,
    );

    qc2.clear();
  } finally {
    pageApi.read = origRead;
    qc.clear();
  }
});

test("one sidebar lane stops between edit revisions when the window leaves scope", async () => {
  const client = makeClient();
  const original = pageApi.read;
  const requests = [];
  let eligible = true;
  const first = Promise.withResolvers();
  pageApi.read = async (_spaceId, pageId, _token, revision) => {
    requests.push(revision);
    await first.promise;
    return { page: makeDoc(pageId, revision) };
  };
  try {
    const warm = prefetchMissingPageEditSnapshots(
      client, "u1", "sp-1", "tok", [makeEdit("m1", "p1", 2, 3)], undefined, () => eligible,
    );
    assert.deepEqual(requests, [2]);
    eligible = false;
    first.resolve();
    await warm;
    assert.deepEqual(requests, [2]);
    // Foreground intent reuses the completed base and fetches only the other endpoint.
    await prefetchMissingPageEditSnapshots(client, "u1", "sp-1", "tok", [makeEdit("m1", "p1", 2, 3)]);
    assert.deepEqual(requests, [2, 3]);
  } finally {
    first.resolve();
    pageApi.read = original;
    client.clear();
  }
});

// ============================================================================
// 2. Page Message Edits Hold & Departed Flow Edit Sync Pool
// ============================================================================

test("page-message-edits-hold preserves confirmed cards across revision bumps and retries version lag once", async () => {
  const qc = makeClient();
  const editA = makeEdit("m1", "p1", 1, 2);
  const editB = makeEdit("m2", "p1", 2, 3);

  // Wider-scope initial data serves subsets at identical revision without cross-revision bleed.
  const widerIds = ["m1", "m2", "m3"];
  const widerKey = pageEditsQueryKey("u1", "ch-1", 7, widerIds);
  const updatedAt = Date.now();
  qc.setQueryData(pageEditsScopeKey("u1", "ch-1"), { revision: 7, messageIds: widerIds }, { updatedAt });
  qc.setQueryData(widerKey, { edits: [editA, editB], contentRevision: 7 }, { updatedAt });
  const subset = initialPageEditsFromWiderScope(qc, "u1", "ch-1", 7, ["m1", "m2"], updatedAt + 1_000);
  assert.deepEqual(subset?.initialData.edits.map((e) => e.messageId), ["m1", "m2"]);
  assert.equal(initialPageEditsFromWiderScope(qc, "u1", "ch-1", 8, ["m1", "m2"], updatedAt + 1_000), undefined);
  assert.equal(initialPageEditsFromWiderScope(qc, "u1", "ch-1", 7, ["m1", "m2"], updatedAt + flowLayoutRetention.gcTime + 1), undefined);

  // heldPageMessageEdits filters previous edits to active window IDs.
  assert.deepEqual(heldPageMessageEdits({ edits: [editA, editB] }, ["m2"])?.edits, [editB]);
  assert.equal(heldPageMessageEdits({ edits: [editA] }, ["m9"]), undefined);

  // resolveRenderedPageMessageEdits enforces strict Frame-0 match, then holds confirmed cards across live bumps.
  const frame0Stale = resolveRenderedPageMessageEdits({
    visitKey: "v1",
    expectedRevision: 7,
    messageIds: ["m1"],
    queryData: { edits: [editA], contentRevision: 6 },
    isPlaceholderData: false,
    heldForVisit: undefined,
  });
  assert.deepEqual(frame0Stale.edits, []);
  const frame0Ready = resolveRenderedPageMessageEdits({
    visitKey: "v1",
    expectedRevision: 7,
    messageIds: ["m1"],
    queryData: { edits: [editA], contentRevision: 7 },
    isPlaceholderData: false,
    heldForVisit: undefined,
  });
  assert.equal(frame0Ready.edits.length, 1);
  const duringBump = resolveRenderedPageMessageEdits({
    visitKey: "v1",
    expectedRevision: 8,
    messageIds: ["m1"],
    queryData: undefined,
    isPlaceholderData: true,
    heldForVisit: frame0Ready.nextHeld,
  });
  assert.equal(duringBump.edits.length, 1);
  const overtake = resolveRenderedPageMessageEdits({
    visitKey: "v1",
    expectedRevision: 8,
    messageIds: ["m1", "m2"],
    queryData: { edits: [editA, editB], contentRevision: 9 },
    isPlaceholderData: false,
    heldForVisit: frame0Ready.nextHeld,
  });
  assert.equal(overtake.edits.length, 2);

  // retryPageEdits allows bounded retries on 409 page_edit_window_changed and delegates others.
  assert.equal(retryPageEdits(0, new XMatrixApiError({ message: "changed", status: 409, code: "page_edit_window_changed" })), true);
  assert.equal(retryPageEdits(2, new XMatrixApiError({ message: "changed", status: 409, code: "page_edit_window_changed" })), false);
  assert.equal(retryPageEdits(0, new XMatrixApiError({ message: "denied", status: 403 })), false);

  // fetchVersionedMessagePageEdits retries at most once on lagging server revision.
  let calls = 0;
  const fetched = await fetchVersionedMessagePageEdits({
    expectedRevision: 5,
    signal: new AbortController().signal,
    readBundled: () => undefined,
    fetchHttp: async () => {
      calls += 1;
      return { edits: [editA], contentAuthority: { protocolVersion: 1, contentRevision: calls === 1 ? 4 : 5 } };
    },
  });
  assert.equal(calls, 2);
  assert.equal(fetched.contentRevision, 5);
  qc.clear();
});

test("departed-flow-edits maintains bounded LRU watcher pool and prefetches verified scopes", async () => {
  const qc = makeClient();
  const book = createHistoryBook({ maxMessages: 50, maxChannels: 10, maxAgeMs: 60_000 });
  const seedFlow = (cid, rev) => {
    rebuild(
      book,
      cid,
      [{ messageId: `${cid}-1`, channelId: cid, sequence: 1, body: "hi", from: { kind: "agent", label: "a" }, sentAt: "2026-12-05T00:00:00Z" }],
      false,
      { contentRevision: rev, historyHeadSequence: 1 },
    );
    seedBundledPageEdits(qc, "u1", cid, { spaceId: "sp-1", messageIds: [`${cid}-1`], edits: [] }, Date.now(), rev);
  };
  seedFlow("c1", 1);
  seedFlow("c2", 1);
  seedFlow("c3", 1);

  const pool = createRecentFlowEditSyncPool({ book, client: qc, userId: "u1", token: () => "tok", maxFlows: 2 });
  pool.onChannelChange("c1", "c2");
  pool.onChannelChange("c2", "c3");
  assert.equal(pool.size(), 2);
  assert.equal(pool.has("c1"), true);
  assert.equal(pool.has("c2"), true);
  // Adding a 3rd departed flow evicts oldest (c1).
  pool.onChannelChange("c3", "c4");
  assert.equal(pool.has("c1"), false);
  assert.equal(pool.has("c2"), true);
  assert.equal(pool.has("c3"), true);
  // Returning to c2 stops its departed watcher.
  pool.onChannelChange("c4", "c2");
  assert.equal(pool.has("c2"), false);
  pool.dispose();
  assert.equal(pool.size(), 0);

  // Standalone watchDepartedFlowEdits returns undefined for unverified flows and returns disposer for verified flows.
  assert.equal(watchDepartedFlowEdits(book, qc, "u1", "missing", () => "tok"), undefined);
  const stop = watchDepartedFlowEdits(book, qc, "u1", "c1", () => "tok");
  assert.equal(typeof stop, "function");
  stop();

  // Empty ids no-op safely in prefetchVerifiedOpeningPageEdits.
  prefetchVerifiedOpeningPageEdits({ client: qc, userId: "u1", channelId: "c1", revision: 1, ids: [], token: "tok" });
  qc.clear();
});

// ============================================================================
// 3. Frame Snapshot Gate, Recovery Tracker & Fast Channel Switch Stage
// ============================================================================

test("decideChannelFrame and openingFrameRepair enforce version watermarks and single-pass recovery per slot", () => {
  const version = (headSequence, contentRevision) => ({ headSequence, contentRevision });
  const covered = (requiredRevision, revision = requiredRevision) => ({ requiredRevision, revision, covered: true });
  const pending = { requiredRevision: 2, revision: null, covered: false };
  const ready = {
    required: version(81, 2),
    history: version(81, 2),
    dependencies: [covered(2), covered(11)],
    sameOpening: true,
    viewportReady: true,
    layoutPending: false,
    alreadyRevealed: false,
  };
  const decide = (changes) => decideChannelFrame({ ...ready, ...changes });

  // Watermark independence past 32-bit boundary and malformed-number rejection.
  assert.equal(decide({ history: version(80, 2) }), "refresh");
  assert.equal(decide({ history: version(81, 1) }), "refresh");
  assert.equal(decide({ history: version(82, 2) }), "publish");
  assert.equal(decide({ history: null }), "wait");
  const big = version(2 ** 32 + 81, Number.MAX_SAFE_INTEGER);
  assert.equal(decide({ required: big, history: big }), "publish");
  assert.equal(decide({ required: version(-1, 2) }), "refresh");
  assert.equal(decide({ dependencies: [covered(2, 1), covered(11)] }), "refresh");
  assert.equal(decide({ dependencies: [pending, covered(11)] }), "wait");
  assert.equal(decide({ sameOpening: false }), "wait");
  assert.equal(decide({ alreadyRevealed: true, layoutPending: true }), "keep");

  // openingFrameRepair targets only the lagging side; tracker isolates per-visit slots.
  assert.equal(openingFrameRepair("publish", covered(2), false), null);
  assert.equal(openingFrameRepair("wait", pending, true), "edits");
  assert.equal(openingFrameRepair("refresh", covered(2, 1), false), "edits");
  assert.equal(openingFrameRepair("refresh", covered(2, 2), false), "history");
  const slot = openingRecoverySlot("v1", "edits");
  let tracker = { visit: "", attempted: new Set(), finished: new Set() };
  tracker = markRecoverySlotStarted(tracker, "v1", slot);
  assert.equal(tracker.attempted.has(slot), true);
  assert.equal(tracker.finished.has(slot), false);
  tracker = markRecoverySlotFinished(tracker, "v1", slot);
  assert.equal(tracker.finished.has(slot), true);
  tracker = resetRecoveryTrackerForVisit(tracker, "v2");
  assert.equal(tracker.attempted.size, 0);
});

function restoreGlobals(saved) {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete global[key];
    else global[key] = value;
  }
}

test("createFastChannelSwitchStore stages snapshot, schedules post-paint commit, and cancels cleanly", () => {
  const saved = { window: global.window, document: global.document, MessageChannel: global.MessageChannel };
  const rafs = [];
  const timers = [];
  const order = [];
  global.MessageChannel = undefined;
  global.document = {
    querySelectorAll: () => [{
      dataset: { channelRowId: "ch-1" },
      classList: {
        remove: (cls) => {
          order.push(`remove:${cls}`);
        },
      },
    }],
  };
  global.window = {
    requestAnimationFrame: (cb) => {
      rafs.push(cb);
      return rafs.length;
    },
    cancelAnimationFrame: () => {},
    setTimeout: (cb) => {
      timers.push(cb);
      return timers.length;
    },
    clearTimeout: () => {},
  };
  try {
    const store = createFastChannelSwitchStore();
    const events = [];
    const unsub = store.subscribe(() => {
      const id = store.getSnapshot()?.channel.id ?? null;
      events.push(id);
      if (id) order.push(`notify:${id}`);
    });
    let committed = 0;
    const snap = {
      channel: { id: "ch-2", spaceId: "sp-1", name: "Two" },
      timeline: [],
      hasOlderMessages: false,
      openingFrameVersion: { headSequence: 1, contentRevision: 1 },
    };
    store.stage(snap, () => { committed += 1; });
    assert.deepEqual(order.slice(0, 2), ["notify:ch-2", "remove:app-channel-row-active"]);
    assert.equal(store.getSnapshot(), snap);
    assert.equal(committed, 0);
    // Cancel discards pending commit cleanly.
    store.cancel();
    assert.equal(store.getSnapshot(), null);
    assert.equal(committed, 0);

    // Stage again and advance rAF + post-paint timer -> commits shell and clears snapshot.
    store.stage(snap, () => { committed += 1; });
    rafs.pop()();
    timers.pop()();
    assert.equal(committed, 1);
    assert.equal(store.getSnapshot(), null);
    assert.ok(events.includes("ch-2"));
    unsub();
  } finally {
    restoreGlobals(saved);
  }
});

// ============================================================================
// 4. Sidecar Coalescing, Workspace Refresh Policy, Foreground & Paint Timing
// ============================================================================

test("channel-sidecar-refresh coalesces bursts with immediate leading edge and bypasses while warming", () => {
  const clock = createTestClock(0);
  const calls = [];
  let warming = false;
  const sidecar = createChannelSidecarRefresh(
    (kind, cid) => calls.push(`${kind}:${cid}`),
    () => warming,
    1_000,
    clock,
  );

  // Leading edge fires immediately; multiple pushes within 1s fold into one trailing read.
  sidecar.request("page-message-edits", "c1");
  sidecar.request("page-message-edits", "c1");
  sidecar.request("page-message-edits", "c1");
  assert.deepEqual(calls, ["page-message-edits:c1"]);
  clock.advanceBy(1_000);
  assert.deepEqual(calls, ["page-message-edits:c1", "page-message-edits:c1"]);
  clock.advanceBy(1_000);
  assert.equal(calls.length, 2);

  // Warming channel flushes immediately and cancels any pending trailing timer.
  sidecar.request("conversation-memory-cursor-trail", "c2");
  sidecar.request("conversation-memory-cursor-trail", "c2");
  warming = true;
  sidecar.request("conversation-memory-cursor-trail", "c2");
  assert.equal(calls.filter((c) => c.endsWith(":c2")).length, 2);
  sidecar.dispose();
  assert.equal(clock.pending(), 0);
});

test("workspace-refresh-policy retries transient failures, honors Retry-After and AbortSignal", async () => {
  assert.equal(workspaceFetchRetryDelayMs(1), 400);
  assert.equal(workspaceFetchRetryDelayMs(2), 1200);
  assert.ok(workspaceFetchRetryDelayMs(3) > 0);
  assert.equal(workspaceAttemptSignal().aborted, false);
  assert.equal(await workspaceResponseIsTransient({ ok: true, status: 200 }), false);
  assert.equal(await workspaceResponseIsTransient({ ok: false, status: 503 }), true);
  assert.equal(await workspaceResponseIsTransient({ ok: false, status: 404 }), false);
  assert.equal(workspaceResponseDefersRetry({ ok: false, status: 429, headers: new Headers({ "Retry-After": "10" }) }), true);
  assert.equal(workspaceResponseDefersRetry({ ok: false, status: 429, headers: new Headers({ "Retry-After": "0" }) }), false);

  // Retries transient 503 up to success; respects Retry-After without sleeping.
  let attempts = 0;
  const sleeps = [];
  const res = await runWorkspaceFetchWithRetry(
    async () => {
      attempts += 1;
      return attempts < 3 ? { ok: false, status: 503 } : { ok: true, status: 200 };
    },
    { sleep: async (ms) => { sleeps.push(ms); } },
  );
  assert.equal(res.status, 200);
  assert.deepEqual(sleeps, [400, 1200]);

  const deferred = await runIdempotentMutationFetchWithRetry(
    async () => ({ ok: false, status: 429, headers: new Headers({ "Retry-After": "30" }) }),
    { sleep: async () => { throw new Error("must not sleep on Retry-After"); } },
  );
  assert.equal(deferred.status, 429);

  // AbortSignal cancels pending backoff immediately.
  const ac = new AbortController();
  await assert.rejects(
    runWorkspaceFetchWithRetry(
      async () => ({ ok: false, status: 502 }),
      {
        signal: ac.signal,
        sleep: () => new Promise(() => { ac.abort(new Error("cancelled")); }),
      },
    ),
    /cancelled/,
  );
});

test("foreground-refresh debounces resume bursts and start-after-paint releases animations on first quiet frame", () => {
  const prevWin = global.window;
  const prevDoc = global.document;
  const prevRaf = global.requestAnimationFrame;
  const prevPerf = global.performance;
  const docListeners = new Map();
  const winListeners = new Map();
  let now = 5_000;
  const rafQueue = [];

  global.performance = { now: () => now };
  global.requestAnimationFrame = (cb) => {
    rafQueue.push(cb);
    return rafQueue.length;
  };
  global.window = {
    addEventListener: (ev, fn) => {
      const s = winListeners.get(ev) ?? new Set();
      s.add(fn);
      winListeners.set(ev, s);
    },
    removeEventListener: (ev, fn) => winListeners.get(ev)?.delete(fn),
  };
  global.document = {
    hidden: false,
    visibilityState: "visible",
    addEventListener: (ev, fn) => {
      const s = docListeners.get(ev) ?? new Set();
      s.add(fn);
      docListeners.set(ev, s);
    },
    removeEventListener: (ev, fn) => docListeners.get(ev)?.delete(fn),
  };

  try {
    let refreshes = 0;
    const stop = listenForForegroundRefresh(() => { refreshes += 1; });
    const triggerResume = () => {
      for (const fn of winListeners.get("focus") ?? []) fn({});
      for (const fn of docListeners.get("visibilitychange") ?? []) fn({});
    };
    triggerResume();
    assert.equal(refreshes, 1);
    now += 500;
    triggerResume();
    assert.equal(refreshes, 1, "debounced within 1s window");
    now += 1_000;
    triggerResume();
    assert.equal(refreshes, 2);
    stop();

    // startAfterPaint pauses animations, waits for an on-time quiet frame, and respects cancellation.
    let quietRan = 0;
    let cancelledRan = 0;
    const anim = { playState: "running", pause() { this.playState = "paused"; }, play() { this.playState = "running"; } };
    const cancel = whenQuiet(() => { cancelledRan += 1; });
    whenQuiet(() => { quietRan += 1; });
    startAfterPaint([anim]);
    assert.equal(anim.playState, "paused");
    cancel();
    // Frame 1 (first paint) -> Frame 2 (slow 50ms busy frame) -> Frame 3 (16ms quiet frame).
    rafQueue.shift()();
    now += 50;
    rafQueue.shift()();
    assert.equal(quietRan, 0);
    now += 16;
    rafQueue.shift()();
    assert.equal(quietRan, 1);
    assert.equal(cancelledRan, 0);
    assert.equal(anim.playState, "running");
  } finally {
    if (prevWin === undefined) delete global.window;
    else global.window = prevWin;
    if (prevDoc === undefined) delete global.document;
    else global.document = prevDoc;
    global.requestAnimationFrame = prevRaf;
    global.performance = prevPerf;
  }
});

test("mobile 20-row warmup aligns needsMoreOpeningRows and WS focus watermark without weakening desktop 25-row or fold checks", () => {
  const prevWin = global.window;
  const plainRows = (count) => Array.from({ length: count }, (_, idx) => ({
    messageId: `mob-m-${idx + 1}`,
    channelId: "ch-mob",
    sequence: 81 + idx,
    body: `Mobile readable update ${idx + 1}`,
    from: { kind: "user", label: "Alice" },
    sentAt: "2026-12-25T01:00:00Z",
  }));
  const { connectorReceiptBody } = require("@xmatrix/protocol");
  const foldedRows = () => Array.from({ length: 20 }, (_, idx) => (idx % 2 === 0
    ? {
        messageId: `mob-fold-${idx + 1}`,
        channelId: "ch-mob",
        sequence: 81 + idx,
        body: "@github:list_issues:org/repo",
        from: { kind: "agent", identityId: "agent:antigravity", instanceId: "ins-1", label: "antigravity:1" },
        sentAt: "2026-12-25T01:00:00Z",
      }
    : {
        messageId: `mob-fold-${idx + 1}`,
        channelId: "ch-mob",
        sequence: 81 + idx,
        replyToMessageId: `mob-fold-${idx}`,
        body: connectorReceiptBody(["@github:list_issues:org/repo: completed — ok"]),
        metadata: { xmatrixProvenance: "system_fact" },
        from: { kind: "app", identityId: "app:github", label: "GitHub" },
        sentAt: "2026-12-25T01:00:01Z",
      }));

  const book = createHistoryBook({ maxMessages: 100, maxChannels: 10, maxAgeMs: 60_000 });
  const rows20 = plainRows(20);
  rebuild(book, "ch-mob", rows20, true, { contentRevision: 9, historyHeadSequence: 100 });

  try {
    // Desktop (25-row target): 20 rows with older history stays underfilled and drops the WS watermark.
    global.window = {};
    assert.equal(openingTailRowTarget(), 25);
    assert.equal(needsMoreOpeningRows(rows20), true);
    assert.equal(
      resolveCachedFocusHistoryWatermark({
        channelId: "ch-mob",
        historyBook: book,
        getAuthoritativeHistoryHead: () => 100,
      }),
      undefined,
    );

    // Mobile shell (20-row warmup budget): 20 visible rows satisfies the opening target and preserves the WS watermark.
    global.window = { xmatrixDesktop: { client: "ios", platform: "ios" } };
    assert.equal(openingTailRowTarget(), 20);
    assert.equal(needsMoreOpeningRows(rows20), false);
    assert.deepEqual(
      resolveCachedFocusHistoryWatermark({
        channelId: "ch-mob",
        historyBook: book,
        getAuthoritativeHistoryHead: () => 100,
      }),
      { knownContentRevision: 9, knownHeadSequence: 100 },
    );

    // Folded connector call/receipt pairs still count by visible blocks (<20) and expand via /open on mobile.
    assert.equal(needsMoreOpeningRows(foldedRows()), true);
  } finally {
    if (prevWin === undefined) delete global.window;
    else global.window = prevWin;
  }
});

test("openBundle with pure connector invocations and mixed-case Page refs satisfies openingEditIds, launches, and layout deps", () => {
  const userId = "user-conn-parity";
  const spaceId = "space-conn-parity";
  const channelId = "ch-conn-parity";
  const pageId = "11111111-1111-4111-8111-111111111111";
  const messages = [
    {
      messageId: "m-user-conn",
      channelId,
      sequence: 1,
      body: "@github:subscribe:LambdaLabsHQ/xmatrix",
      from: { kind: "user", identityId: "user:u1", label: "Daniel" },
      sentAt: "2026-12-25T19:34:00Z",
    },
    {
      messageId: "m-agent-conn",
      channelId,
      sequence: 2,
      body: "@cloudflare:query_database:acct/db SELECT 1",
      from: { kind: "agent", identityId: "agent:codex", label: "codex" },
      sentAt: "2026-12-25T19:34:01Z",
    },
    {
      messageId: "m-agent-prose",
      channelId,
      sequence: 3,
      body: `Checked Page:${pageId}#status`,
      from: { kind: "agent", identityId: "agent:codex", label: "codex" },
      sentAt: "2026-12-25T19:34:02Z",
    },
  ];
  const held = { messages, contentRevision: 12, historyHeadSequence: 3, hasOlderMessages: false };
  assert.deepEqual(openingEditIds(held), ["m-agent-conn", "m-agent-prose"]);

  // Counterexample: omitting pure connector invocations from bundle scopes causes a full cache miss.
  const qcLegacy = new QueryClient();
  applyChannelOpenBundleToCaches(qcLegacy, userId, {
    channelId,
    spaceId,
    linkedPages: [],
    memoryCursorTrail: [],
    pageEdits: { spaceId, messageIds: ["m-agent-prose"], edits: [] },
    agentLaunches: { sourceMessageIds: ["m-agent-prose"], page: { launches: [], nextCursor: null } },
    pageSummaries: { [pageId]: { pageId, title: "Status", headRevision: 1, sections: { status: "Status" } } },
  }, 12);
  assert.equal(readBundledPageEdits(qcLegacy, userId, channelId, openingEditIds(held), 12), undefined);
  assert.equal(hasOpeningContext(qcLegacy, userId, spaceId, channelId, held), false);
  assert.equal(readBundledAgentLaunches(qcLegacy, userId, channelId, ["m-user-conn"]), undefined);

  // With Hub parity: pure connector calls are covered in pageEdits & agentLaunches, and mixed-case Page: refs resolve.
  const qcFixed = new QueryClient();
  applyChannelOpenBundleToCaches(qcFixed, userId, {
    channelId,
    spaceId,
    linkedPages: [],
    memoryCursorTrail: [],
    pageEdits: { spaceId, messageIds: ["m-agent-conn", "m-agent-prose"], edits: [] },
    agentLaunches: { sourceMessageIds: ["m-user-conn", "m-agent-conn", "m-agent-prose"], page: { launches: [], nextCursor: null } },
    pageSummaries: { [pageId]: { pageId, title: "Status", headRevision: 1, sections: { status: "Status" } } },
  }, 12);
  assert.deepEqual(readBundledPageEdits(qcFixed, userId, channelId, openingEditIds(held), 12), { edits: [], contentRevision: 12 });
  assert.equal(hasOpeningContext(qcFixed, userId, spaceId, channelId, held), true);
  assert.deepEqual(readBundledAgentLaunches(qcFixed, userId, channelId, ["m-user-conn"]), { launches: [], nextCursor: null });
  assert.equal(hasMissingWindowLayoutDeps({ queryClient: qcFixed, userId, spaceId, channelId, messages }), false);

  // Mixed-case Page:<id>#<sec> without summary/doc must be detected as a missing embed layout dep.
  const qcNoSummary = new QueryClient();
  assert.equal(hasMissingWindowLayoutDeps({ queryClient: qcNoSummary, userId, spaceId, channelId, messages }), true);
});

test("openingContextStatus requires current page-document for edit/manual/quote links but not read-only links", async () => {
  const userId = "user-linked-doc-ctx";
  const spaceId = "space-linked-doc-ctx";
  const channelId = "ch-linked-doc-ctx";
  const editPageId = "22222222-2222-4222-8222-222222222222";
  const readPageId = "33333333-3333-4333-8333-333333333333";
  const nowIso = "2026-12-26T08:50:45Z";
  const messages = [{
    messageId: "m-linked-1",
    channelId,
    sequence: 1,
    body: `Reviewed page:${readPageId}#status`,
    from: { kind: "user", identityId: "user:u1", label: "Daniel" },
    sentAt: nowIso,
  }];
  const held = { messages, contentRevision: 7, historyHeadSequence: 1, hasOlderMessages: false };
  const docV1 = { pageId: editPageId, title: "Spec", body: "# Spec\n\n## Status\nv1", headRevision: 1 };
  const docV2 = { pageId: editPageId, title: "Spec", body: "# Spec\n\n## Status\nv2", headRevision: 2 };

  const qc = new QueryClient();
  applyChannelOpenBundleToCaches(qc, userId, {
    channelId,
    spaceId,
    memoryCursorTrail: [],
    linkedPages: [
      { linkId: "l-edit", conversationId: channelId, pageId: editPageId, blockId: "status", source: "edit", createdAt: nowIso, lastSeenAt: nowIso },
      { linkId: "l-read", conversationId: channelId, pageId: readPageId, blockId: "status", source: "read", createdAt: nowIso, lastSeenAt: nowIso },
    ],
    pageSummaries: {
      [editPageId]: { pageId: editPageId, title: "Spec", headRevision: 1, sections: { status: "Status" } },
      [readPageId]: { pageId: readPageId, title: "Ref", headRevision: 1, sections: { status: "Status" } },
    },
    pageDocuments: { [editPageId]: docV1 },
    pageEdits: { spaceId, messageIds: [], edits: [] },
  }, 7);

  // Ready when the edit-linked page document matches the summary head; read-only link needs no full document.
  assert.equal(openingContextStatus(qc, userId, spaceId, channelId, held), "ready");

  // Counterexample 1: another channel's summary advances headRevision to 2, invalidating docV1.
  // useConversationPages will block Frame 0 on GET /pages/:id, so openingContextStatus must NOT claim "ready".
  seedBundledPageSummaries(qc, userId, spaceId, {
    [editPageId]: { pageId: editPageId, title: "Spec", headRevision: 2, sections: { status: "Status" } },
  });
  assert.equal(openingContextStatus(qc, userId, spaceId, channelId, held), "missing");
  assert.equal(hasOpeningContext(qc, userId, spaceId, channelId, held), false);

  // Counterexample 2: evicted page-document for an edit/manual/quote link must also report "missing".
  const docKey = ["xmatrix", "u", userId, "page-document", spaceId, editPageId];
  qc.removeQueries({ queryKey: docKey, exact: true });
  assert.equal(openingContextStatus(qc, userId, spaceId, channelId, held), "missing");

  // While prefetchMissingLinkedPageDocuments is in flight, openingContextStatus reports "pending"
  // and refreshes only the edit-linked page without ever requesting readPageId.
  const fetchedIds = [];
  let resolveRead;
  const origRead = pageApi.read;
  pageApi.read = (_spaceId, requestedPageId) => {
    fetchedIds.push(requestedPageId);
    return new Promise((resolve) => { resolveRead = resolve; });
  };
  try {
    const linkedIds = openingInlineLinkedPageIds(qc, userId, spaceId, channelId, held);
    assert.deepEqual(linkedIds, [editPageId]);
    const pendingFetch = prefetchMissingLinkedPageDocuments(qc, userId, spaceId, "tok", linkedIds);
    assert.equal(openingContextStatus(qc, userId, spaceId, channelId, held), "pending");
    resolveRead({ page: docV2 });
    await pendingFetch;
  } finally {
    pageApi.read = origRead;
  }

  // Once the fresh headRevision=2 document arrives, context is "ready" again without fetching readPageId.
  assert.deepEqual(fetchedIds, [editPageId]);
  assert.equal(openingContextStatus(qc, userId, spaceId, channelId, held), "ready");
});

test("openingContextStatus requires inline MemoryLiveBlockWindow diff baselines and editing cursor-trail docs", async () => {
  const userId = "user-inline-diff-ctx";
  const spaceId = "space-inline-diff-ctx";
  const channelId = "ch-inline-diff-ctx";
  const editPageId = "44444444-4444-4444-8444-444444444444";
  const trailEditPageId = "55555555-5555-4555-8555-555555555555";
  const wholePageId = "66666666-6666-4666-8666-666666666666";
  const readingTrailPageId = "77777777-7777-4777-8777-777777777777";
  const nowIso = "2026-12-26T09:46:39Z";
  const messages = [{
    messageId: "m-inline-diff-1",
    channelId,
    sequence: 1,
    body: "Updated the section in Memory.",
    from: { kind: "user", identityId: "user:u1", label: "Daniel" },
    sentAt: nowIso,
  }];
  const held = { messages, contentRevision: 9, historyHeadSequence: 1, hasOlderMessages: false };
  const editDocV3 = { pageId: editPageId, title: "Spec", body: "# Spec\n\n## Status\nv3", headRevision: 3 };
  const editDocV2 = { pageId: editPageId, title: "Spec", body: "# Spec\n\n## Status\nv2", headRevision: 3 };
  const trailDocV2 = { pageId: trailEditPageId, title: "Trail", body: "# Trail\n\n## Notes\nv2", headRevision: 2 };
  const trailDocV1 = { pageId: trailEditPageId, title: "Trail", body: "# Trail\n\n## Notes\nv1", headRevision: 2 };
  const wholeDocV2 = { pageId: wholePageId, title: "Whole", body: "# Whole\nv2", headRevision: 2 };

  const qc = new QueryClient();
  // Bundle has current head docs for editPageId (r3) and wholePageId (r2), but omits
  // editPageId:r2 (diff baseline for MemoryLiveBlockWindow) and omits trailEditPageId doc + r1.
  // readingTrailPageId is a read-only trail entry and must never block Frame 0.
  applyChannelOpenBundleToCaches(qc, userId, {
    channelId,
    spaceId,
    linkedPages: [
      { linkId: "l-sec-edit", conversationId: channelId, pageId: editPageId, blockId: "status", source: "edit", createdAt: nowIso, lastSeenAt: nowIso },
      { linkId: "l-whole-edit", conversationId: channelId, pageId: wholePageId, blockId: "", source: "edit", createdAt: nowIso, lastSeenAt: nowIso },
    ],
    memoryCursorTrail: [
      { eventId: "ev-edit", conversationId: channelId, pageId: trailEditPageId, pageTitle: "Trail", blockId: "notes", verb: "editing", scope: "section", actorKind: "agent", actorId: "a1", actorName: "codex", createdAt: nowIso },
      { eventId: "ev-read", conversationId: channelId, pageId: readingTrailPageId, pageTitle: "ReadOnly", blockId: "notes", verb: "reading", scope: "section", actorKind: "agent", actorId: "a1", actorName: "codex", createdAt: nowIso },
    ],
    pageSummaries: {
      [editPageId]: { pageId: editPageId, title: "Spec", headRevision: 3, sections: { status: "Status" } },
      [wholePageId]: { pageId: wholePageId, title: "Whole", headRevision: 2 },
    },
    pageDocuments: { [editPageId]: editDocV3, [wholePageId]: wholeDocV2 },
    pageEdits: { spaceId, messageIds: [], edits: [] },
  }, 9);

  // Counterexample 1: missing editing cursor-trail page document and missing r2 diff baseline
  // must report "missing" (never false "ready" that stalls Frame 0 at stage="frame").
  assert.deepEqual(openingInlineLinkedPageIds(qc, userId, spaceId, channelId, held), [editPageId, wholePageId, trailEditPageId]);
  assert.equal(openingContextStatus(qc, userId, spaceId, channelId, held), "missing");

  const reads = [];
  const origRead = pageApi.read;
  const resolvers = new Map();
  pageApi.read = (_spaceId, requestedPageId, _token, revision) => {
    const key = `${requestedPageId}:${revision ?? "head"}`;
    reads.push(key);
    return new Promise((resolve) => { resolvers.set(key, resolve); });
  };
  try {
    // Step 1: prefetch missing trail editing document; still missing diff baselines after doc lands.
    const docFetch = prefetchMissingLinkedPageDocuments(qc, userId, spaceId, "tok", openingInlineLinkedPageIds(qc, userId, spaceId, channelId, held));
    resolvers.get(`${trailEditPageId}:head`)({ page: trailDocV2 });
    await docFetch;
    assert.deepEqual(reads, [`${trailEditPageId}:head`]);

    // Now both editPageId (r3 -> baseline r2) and trailEditPageId (r2 -> baseline r1) need baselines,
    // while wholePageId (blockId: "") and readingTrailPageId do NOT.
    const baselines = openingInlineDiffBaselines(qc, userId, spaceId, channelId, held);
    assert.deepEqual(baselines, [
      { pageId: editPageId, revision: 2 },
      { pageId: trailEditPageId, revision: 1 },
    ]);
    assert.equal(openingContextStatus(qc, userId, spaceId, channelId, held), "missing");

    // Step 2: prefetch baselines -> "pending" while in flight -> "ready" when settled, with flowLayoutRetention.
    const baseFetch = prefetchMissingInlineDiffBaselines(qc, userId, spaceId, "tok", baselines);
    assert.equal(openingContextStatus(qc, userId, spaceId, channelId, held), "pending");
    await new Promise((resolve) => setTimeout(resolve, 0));
    resolvers.get(`${editPageId}:2`)({ page: editDocV2 });
    resolvers.get(`${trailEditPageId}:1`)({ page: trailDocV1 });
    await baseFetch;
    assert.equal(openingContextStatus(qc, userId, spaceId, channelId, held), "ready");
    assert.deepEqual(reads, [`${trailEditPageId}:head`, `${editPageId}:2`, `${trailEditPageId}:1`]);
    // Fetching a diff baseline must also seed page-document-revision so PageEditCard reuses it without a duplicate read.
    assert.equal(qc.getQueryData(xmatrixQueryKeys.domain({ userId }, "page-document-revision", [spaceId, editPageId, 2]))?.body, editDocV2.body);
    assert.equal(qc.getQueryData(xmatrixQueryKeys.domain({ userId }, "page-document-revision", [spaceId, trailEditPageId, 1]))?.body, trailDocV1.body);

    // Counterexample 3: if page-document-revision is already in flight (via prefetchMissingPageEditSnapshots),
    // prefetchMissingInlineDiffBaselines must NOT fire a duplicate ?revision=N request.
    const editSnapKey = xmatrixQueryKeys.domain({ userId }, "page-document-revision", [spaceId, editPageId, 2]);
    qc.removeQueries({ queryKey: editSnapKey, exact: true });
    qc.removeQueries({ queryKey: xmatrixQueryKeys.domain({ userId }, "page-document-revision-body", [spaceId, editPageId, 2]), exact: true });
    const readsBefore = reads.length;
    const editSnapPromise = prefetchMissingPageEditSnapshots(qc, userId, spaceId, "tok", [
      { messageId: "m-inline-diff-1", pageId: editPageId, title: "Spec", revisions: [{ revision: 3, basedOnRevision: 2 }] },
    ]);
    assert.equal(reads.length, readsBefore + 1);
    await prefetchMissingInlineDiffBaselines(qc, userId, spaceId, "tok", [{ pageId: editPageId, revision: 2 }]);
    assert.equal(reads.length, readsBefore + 1);
    resolvers.get(`${editPageId}:2`)({ page: editDocV2 });
    await editSnapPromise;
    assert.equal(openingContextStatus(qc, userId, spaceId, channelId, held), "ready");
  } finally {
    pageApi.read = origRead;
    qc.clear();
  }
});

test("invalidateChannelOpenBundleSidecars and purgeStaleChannelPageEdits preserve sidecars at or above staleBelowRevision", () => {
  const userId = "user-rev-sidecar-preserve";
  const spaceId = "space-rev-sidecar-preserve";
  const channelId = "ch-rev-sidecar-preserve";
  const pageId = "88888888-8888-4888-8888-888888888888";
  const qc = new QueryClient();
  const edit = {
    messageId: "m1",
    pageId,
    title: "Spec",
    revisions: [{ revision: 2, basedOnRevision: 1 }],
  };

  applyChannelOpenBundleToCaches(qc, userId, {
    channelId,
    spaceId,
    linkedPages: [],
    memoryCursorTrail: [],
    pageEdits: { spaceId, messageIds: ["m1"], edits: [edit] },
    agentLaunches: { sourceMessageIds: ["m1"], page: { launches: [], nextCursor: null } },
  }, 11);
  qc.setQueryData(pageEditsScopeKey(userId, channelId), { revision: 11, messageIds: ["m1"] });
  qc.setQueryData(pageEditsQueryKey(userId, channelId, 10, ["m1"]), { contentRevision: 10, edits: [] });
  qc.setQueryData(pageEditsQueryKey(userId, channelId, 11, ["m1"]), { contentRevision: 11, edits: [edit] });
  qc.setQueryData(pageEditsQueryKey(userId, channelId, undefined, ["m1"]), { contentRevision: null, edits: [] });

  // Advancing historyBook from rev 10 -> rev 11 after /open already seeded rev 11 sidecars must
  // NOT destroy the freshly-seeded rev 11 bundledPageEdits, bundledLaunches, or pageEditsScope.
  invalidateChannelOpenBundleSidecars(qc, userId, channelId, 11);
  assert.equal(hasBundledAgentLaunches(qc, userId, channelId), true);
  assert.equal(readBundledPageEdits(qc, userId, channelId, ["m1"], 11)?.edits.length, 1);
  assert.deepEqual(qc.getQueryData(pageEditsScopeKey(userId, channelId)), { revision: 11, messageIds: ["m1"] });

  // Revision-bounded stale purge keeps rev 11 while removing rev 10 and unversioned entries.
  purgeStaleChannelPageEdits(qc, userId, channelId, 11);
  assert.equal(hasBundledAgentLaunches(qc, userId, channelId), true);
  assert.equal(readBundledPageEdits(qc, userId, channelId, ["m1"], 11)?.edits.length, 1);
  assert.equal(qc.getQueryData(pageEditsQueryKey(userId, channelId, 10, ["m1"])), undefined);
  assert.equal(qc.getQueryData(pageEditsQueryKey(userId, channelId, undefined, ["m1"])), undefined);
  assert.equal(qc.getQueryData(pageEditsQueryKey(userId, channelId, 11, ["m1"]))?.edits.length, 1);

  // Advancing to rev 12 removes all rev 11 sidecars and queries.
  purgeStaleChannelPageEdits(qc, userId, channelId, 12);
  assert.equal(hasBundledAgentLaunches(qc, userId, channelId), false);
  assert.equal(readBundledPageEdits(qc, userId, channelId, ["m1"], 11), undefined);
  assert.equal(qc.getQueryData(pageEditsScopeKey(userId, channelId)), undefined);
  assert.equal(qc.getQueryData(pageEditsQueryKey(userId, channelId, 11, ["m1"])), undefined);

  // Unbounded invalidation (no revision) continues to fail closed and clear everything.
  applyChannelOpenBundleToCaches(qc, userId, {
    channelId,
    spaceId,
    pageEdits: { spaceId, messageIds: ["m1"], edits: [edit] },
    agentLaunches: { sourceMessageIds: ["m1"], page: { launches: [], nextCursor: null } },
  }, 12);
  invalidateChannelOpenBundleSidecars(qc, userId, channelId);
  assert.equal(hasBundledAgentLaunches(qc, userId, channelId), false);
  assert.equal(readBundledPageEdits(qc, userId, channelId, ["m1"], 12), undefined);
  qc.clear();
});

test("openingContextStatus reports pending while page-message-edits is in flight for held revision", async () => {
  const userId = "user-pending-edits-ctx";
  const spaceId = "space-pending-edits-ctx";
  const channelId = "ch-pending-edits-ctx";
  const manualPageId = "99999999-9999-4999-8999-999999999999";
  const nowIso = "2026-12-26T10:04:47Z";
  const held = {
    messages: [{
      messageId: "m-agent-1",
      channelId,
      sequence: 1,
      body: "Agent reply.",
      from: { kind: "agent", identityId: "agent:codex", label: "codex" },
      sentAt: nowIso,
    }],
    contentRevision: 9,
    historyHeadSequence: 1,
    hasOlderMessages: false,
  };
  const qc = new QueryClient();
  seedEmptyConversationMemory(qc, userId, spaceId, channelId);

  // Before page-message-edits starts, openingContextStatus is "missing".
  assert.equal(openingContextStatus(qc, userId, spaceId, channelId, held), "missing");

  const key = pageEditsQueryKey(userId, channelId, 9, ["m-agent-1"]);
  let resolveEdits;
  const fetchPromise = qc.prefetchQuery({
    queryKey: key,
    queryFn: () => new Promise((resolve) => { resolveEdits = resolve; }),
  });
  assert.equal(openingContextStatus(qc, userId, spaceId, channelId, held), "pending");

  // If an inline linked page doc is also missing and NOT fetching, stay "missing" rather than "pending".
  qc.setQueryData(xmatrixQueryKeys.domain({ userId }, "conversation-page-links", [spaceId, channelId]), [
    { linkId: "l-manual", conversationId: channelId, pageId: manualPageId, blockId: "", source: "manual", createdAt: nowIso, lastSeenAt: nowIso },
  ]);
  assert.equal(openingContextStatus(qc, userId, spaceId, channelId, held), "missing");

  // Once the linked page doc is present, pending page-message-edits reports "pending", then "ready" on settlement.
  qc.setQueryData(xmatrixQueryKeys.domain({ userId }, "page-document", [spaceId, manualPageId]), {
    pageId: manualPageId, title: "Manual", body: "# Manual", headRevision: 1,
  });
  assert.equal(openingContextStatus(qc, userId, spaceId, channelId, held), "pending");

  resolveEdits({ contentRevision: 9, edits: [] });
  await fetchPromise;
  assert.equal(openingContextStatus(qc, userId, spaceId, channelId, held), "ready");
  qc.clear();
});

function holdPageRead(t, page) {
  const started = Promise.withResolvers();
  const gate = Promise.withResolvers();
  const read = t.mock.method(pageApi, "read", async (_space, _page, _token, _revision, signal) => {
    started.resolve(signal);
    await gate.promise;
    signal.throwIfAborted();
    return { page };
  });
  return { started: started.promise, release: gate.resolve, read };
}

test("inline baselines and edit cards share the same pending revision in either order", async (t) => {
  const { pageRecentDiffBaselinePrefetchOptions } = require("../pages/page-recent-changes.tsx");
  const pageId = "overlapping-diff";
  const userId = "reader";
  const spaceId = "sp-1";
  const docKey = (revision) => xmatrixQueryKeys.domain({ userId }, "page-document-revision", [spaceId, pageId, revision]);
  for (const first of ["sidebar", "card", "inline"]) {
    await t.test(first + " starts the read", async (t) => {
      const qc = makeClient();
      t.after(() => qc.clear());
      const base = makeDoc(pageId, 3, "Earlier text", { revision: 2 });
      qc.setQueryData(docKey(3), makeDoc(pageId, 3));
      const { started, release, read } = holdPageRead(t, base);
      const options = pageRecentDiffBaselinePrefetchOptions(userId, spaceId, pageId, "tok", 2);
      const card = () => prefetchMissingPageEditSnapshots(qc, userId, spaceId, "tok", [makeEdit("edit", pageId, 2, 3)]);
      const inline = () => qc.fetchQuery(options);
      const lane = new AbortController();
      const sidebar = () => prefetchMissingInlineDiffBaselines(qc, userId, spaceId, "tok", [{ pageId, revision: 2 }], lane.signal);
      const pending = { sidebar, card, inline }[first]();
      await started;
      const joined = first === "card" ? inline() : card();
      const visible = first === "sidebar" ? inline() : undefined;
      await new Promise(resolve => setImmediate(resolve));
      // Leaving the warming lane cannot cancel a read now needed by the card.
      if (first === "sidebar") lane.abort();
      release();
      await Promise.all([pending, joined, visible]);
      assert.deepEqual(read.mock.calls.map(call => call.arguments[3]), [2]);
      assert.equal(qc.getQueryData(options.queryKey), base.body);
      assert.deepEqual(qc.getQueryData(docKey(2)), base);
    });
  }
});

for (const cancel of ["last card unmount", "explicit revision cancellation"]) {
  test(`an inline diff settles after ${cancel}`, async (t) => {
    const { pageRevisionQuery, pageRecentDiffBaselinePrefetchOptions } = require("../../lib/pages/page-revision-query.ts");
    const client = makeClient();
    t.after(() => client.clear());
    const args = ["reader", "sp-1", "shared", "tok", 2];
    const base = makeDoc("shared", 3, "Earlier text", { revision: 2 });
    const { started, release, read } = holdPageRead(t, base);
    const body = pageRecentDiffBaselinePrefetchOptions(...args);
    const pending = client.fetchQuery(body);
    const signal = await started;
    const revision = pageRevisionQuery(...args);
    if (cancel === "last card unmount") {
      // A virtualized row can mount and scroll away while the diff stays visible.
      const leave = new QueryObserver(client, revision).subscribe(() => {});
      leave();
      release();
      assert.equal(await pending, base.body);
      assert.deepEqual(client.getQueryData(revision.queryKey), base);
    } else {
      const rejected = assert.rejects(pending);
      await client.cancelQueries({ queryKey: revision.queryKey });
      release();
      await rejected;
      assert.equal(signal.aborted, true);
      assert.equal(client.getQueryData(body.queryKey), undefined);
    }
    assert.equal(client.getQueryState(body.queryKey).fetchStatus, "idle");
    assert.equal(read.mock.callCount(), 1);
    assert.equal(client.getQueryCache().find({ queryKey: revision.queryKey }).getObserversCount(), 0);
  });
}

test("leaving the sidebar stops the next linked page without aborting a visible page", async (t) => {
  const { currentPageDocumentQuery } = require("../../lib/pages/page-document-query.ts");
  const client = makeClient();
  t.after(() => client.clear());
  const lane = new AbortController();
  const doc = makeDoc("visible", 2);
  const { started, release, read } = holdPageRead(t, doc);
  const warming = prefetchMissingLinkedPageDocuments(
    client, "reader", "sp-1", "tok", ["visible", "next"], lane.signal, () => true,
  );
  await started;
  const query = currentPageDocumentQuery({ userId: "reader" }, "sp-1", "visible", "tok");
  const page = new QueryObserver(client, query);
  t.after(page.subscribe(() => {}));
  lane.abort();
  release();
  await warming;
  assert.deepEqual(page.getCurrentResult().data, doc);
  assert.deepEqual(read.mock.calls.map(call => call.arguments[1]), ["visible"]);
});

test("protocol SSOT parity: >12 links rank edit/manual above read/resolved noise and completeOpeningContextDependencies deduplicates shared revisions", async (t) => {
  const client = makeClient();
  t.after(() => client.clear());
  const userId = "u-ssot";
  const spaceId = "sp-1";
  const channelId = "ch-ssot";
  const ts = "2026-12-26T00:00:00.000Z";
  const noiseLinks = Array.from({ length: 12 }, (_, idx) => ({
    linkId: `lnk-noise-${idx}`,
    conversationId: channelId,
    pageId: `pg-noise-${idx}`,
    blockId: idx % 2 === 0 ? "sec-1" : "",
    source: idx < 6 ? "read" : idx < 10 ? "reference" : "read",
    createdAt: ts,
    lastSeenAt: ts,
    ...(idx >= 10 ? { anchor: { quote: "resolved", from: 0, to: 8 }, resolvedAt: ts } : {}),
  }));
  const editPageId = "pg-edit-ssot";
  const manualPageId = "pg-manual-ssot";
  applyChannelOpenBundleToCaches(client, userId, {
    channelId,
    spaceId,
    memoryCursorTrail: [],
    linkedPages: [
      ...noiseLinks,
      { linkId: "lnk-edit", conversationId: channelId, pageId: editPageId, blockId: "sec-e", source: "edit", createdAt: ts, lastSeenAt: ts },
      { linkId: "lnk-manual", conversationId: channelId, pageId: manualPageId, blockId: "", source: "manual", createdAt: ts, lastSeenAt: ts },
    ],
    pageEdits: {
      spaceId,
      messageIds: ["m-agent"],
      edits: [{ messageId: "m-agent", pageId: editPageId, title: "Edited", revisions: [{ revision: 3, basedOnRevision: 2 }] }],
    },
    pageDocuments: {
      [editPageId]: makeDoc(editPageId, 3),
    },
  }, 5);
  const held = {
    messages: [{ id: "m-agent", messageId: "m-agent", sequence: 1, from: { kind: "agent", label: "a" }, body: "updated" }],
    contentRevision: 5,
    hasOlderMessages: false,
  };
  assert.deepEqual(openingInlineLinkedPageIds(client, userId, spaceId, channelId, held), [editPageId, manualPageId]);
  assert.equal(openingContextStatus(client, userId, spaceId, channelId, held), "missing");

  const read = t.mock.method(pageApi, "read", async (_sp, pageId, _tok, revision) => ({
    page: makeDoc(pageId, revision ?? 2),
  }));
  await completeOpeningContextDependencies({
    queryClient: client,
    userId,
    spaceId,
    token: "tok",
    edits: openingTailEdits(client, userId, channelId, held),
    linkedPageIds: openingInlineLinkedPageIds(client, userId, spaceId, channelId, held),
    getDiffBaselines: () => openingInlineDiffBaselines(client, userId, spaceId, channelId, held),
  });
  assert.equal(openingContextStatus(client, userId, spaceId, channelId, held), "ready");
  // Revision 2 of editPageId is shared by both PageEditCard and MemoryLiveBlockWindow auto-diff: must fetch ONCE.
  const rev2Calls = read.mock.calls.filter((c) => c.arguments[1] === editPageId && c.arguments[3] === 2);
  assert.equal(rev2Calls.length, 1);
  // Manual page fetched once; none of the 12 read/reference/resolved links fetched.
  assert.deepEqual(
    read.mock.calls.map((c) => `${c.arguments[1]}@${c.arguments[3] ?? "head"}`).sort(),
    [`${editPageId}@2`, `${manualPageId}@head`],
  );
});

test("applyOlderRegionOpenBundleToCaches preserves held-revision tail edits when an older slice advances contentRevision", () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const userId = "u-older-rev";
  const spaceId = "sp-older-rev";
  const channelId = "ch-older-rev";
  const makeDoc = (pageId, headRevision) => ({
    pageId, spaceId, title: `Doc ${pageId}`, body: `# Doc ${pageId}\nrev ${headRevision}`,
    headRevision, updatedAt: "2026-12-26T00:00:00.000Z", version: headRevision,
  });

  // Seed tail window at contentRevision 5.
  applyChannelOpenBundleToCaches(client, userId, {
    channelId,
    spaceId,
    pageEdits: {
      spaceId,
      messageIds: ["m-tail"],
      edits: [{ messageId: "m-tail", pageId: "pg-tail", title: "Tail", revisions: [{ revision: 2, basedOnRevision: 1 }] }],
    },
    agentLaunches: {
      sourceMessageIds: ["m-tail"],
      page: { launches: [], nextCursor: null },
    },
  }, 5);

  // Partial older_region response read at contentRevision 6 must NOT wipe rev-5 tail edits
  // or advance the channel sidecar revision watermark, while still admitting immutable artifacts.
  const olderPageEdits = {
    spaceId,
    messageIds: ["m-older"],
    edits: [{ messageId: "m-older", pageId: "pg-older", title: "Older", revisions: [{ revision: 1, basedOnRevision: 0 }] }],
  };
  applyOlderRegionOpenBundleToCaches(client, userId, {
    channelId,
    spaceId,
    pageEdits: olderPageEdits,
    agentLaunches: {
      sourceMessageIds: ["m-older"],
      page: { launches: [], nextCursor: null },
    },
    pageSummaries: { "pg-older": { pageId: "pg-older", title: "Older", headRevision: 1 } },
    pageDocuments: { "pg-older": makeDoc("pg-older", 1) },
    pageRevisions: { "pg-older:1": makeDoc("pg-older", 1) },
    privateConnectorResults: { "m-older-priv": { status: "ok", detail: "private payload" } },
  }, 6, 5);

  const tailEdits = readBundledPageEdits(client, userId, channelId, ["m-tail"], 5);
  assert.ok(tailEdits, "rev-5 tail bundledPageEdits must survive partial older_region at rev 6");
  assert.equal(tailEdits.edits.length, 1);
  assert.equal(tailEdits.edits[0].pageId, "pg-tail");
  assert.equal(canApplyChannelOpenBundleSidecars(client, userId, channelId, 5), true, "sidecar watermark must stay at 5");
  assert.equal(client.getQueryData(pageReferenceSummaryQueryKey(userId, spaceId, "pg-older"))?.title, "Older");
  assert.equal(client.getQueryData(xmatrixQueryKeys.domain({ userId }, "page-document", [spaceId, "pg-older"]))?.headRevision, 1);
  assert.equal(client.getQueryData(xmatrixQueryKeys.domain({ userId }, "page-document-revision", [spaceId, "pg-older", 1]))?.headRevision, 1);
  assert.deepEqual(
    client.getQueryData(privateConnectorResultQueryKey(userId, channelId, "m-older-priv")),
    { status: "ok", detail: "private payload" },
  );

  // Unversioned held window must NOT let an older_region slice overwrite tail pageEdits.
  applyOlderRegionOpenBundleToCaches(client, userId, {
    channelId,
    spaceId,
    pageEdits: olderPageEdits,
  }, 6, undefined);
  assert.ok(readBundledPageEdits(client, userId, channelId, ["m-tail"], 5), "unversioned older_region must preserve rev-5 tail edits");

  // When older_region matches the held revision (5 === 5), its edits merge with the tail edits.
  applyOlderRegionOpenBundleToCaches(client, userId, { channelId, spaceId, pageEdits: olderPageEdits }, 5, 5);
  const merged = readBundledPageEdits(client, userId, channelId, ["m-older", "m-tail"], 5);
  assert.ok(merged, "same-revision older_region edits must merge with tail edits");
  assert.equal(merged.edits.length, 2);
});
