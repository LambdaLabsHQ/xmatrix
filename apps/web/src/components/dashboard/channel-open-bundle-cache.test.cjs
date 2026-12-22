const assert = require("node:assert/strict");
const test = require("node:test");
const { QueryClient, QueryObserver } = require("@tanstack/react-query");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  applyChannelOpenBundleToCaches,
  channelEvaluationTracesQueryKey,
  channelOutlineQueryKey,
  buildAdmittedOpenBundleFromDisk,
  hasMissingWindowLayoutDeps,
  hasVerifiedOpeningPageEdits,
  hydrateMissingWindowLayoutDeps,
  invalidateChannelOpenBundleSidecars,
  purgeStaleChannelPageEdits,
  readBundledAgentLaunches,
  readBundledPageEdits,
  readBundledPageEditsEntry,
  seedEmptyConversationMemory,
  seedBundledPageEdits,
  seedBundledPageSummaries,
  snapshotPersistedOpenBundleFromCaches,
} = require("./channel-open-bundle-cache.ts");
const { currentPageDocumentQuery, pageReferenceSummaryQueryKey } = require("../../lib/pages/page-document-query.ts");
const { xmatrixQueryKeys } = require("../../lib/query/query-keys.ts");
const { privateConnectorResultQueryKey } = require("../../lib/private-connector-result.ts");

test("empty Memory evidence fills both missing indexes but cannot erase a newer discussion", () => {
  const client = new QueryClient();
  const userId = "user-1";
  const spaceId = "sp-1";
  const channelId = "ch-1";
  const links = xmatrixQueryKeys.domain({ userId }, "conversation-page-links", [spaceId, channelId]);
  const trail = xmatrixQueryKeys.domain({ userId }, "conversation-memory-cursor-trail", [channelId]);
  seedEmptyConversationMemory(client, userId, spaceId, channelId);
  assert.deepEqual(client.getQueryData(links), []);
  assert.deepEqual(client.getQueryData(trail), { spaceId, entries: [] });
  client.setQueryData(links, [{ pageId: "p1" }]);
  seedEmptyConversationMemory(client, userId, spaceId, channelId);
  assert.deepEqual(client.getQueryData(links), [{ pageId: "p1" }]);
  client.clear();
});

test("applyChannelOpenBundleToCaches hydrates sidecar caches and serves covered launch/page-edit reads", () => {
  const queryClient = new QueryClient();
  const page = {
    invocations: [{ invocationId: "inv-1", sourceMessageId: "m1" }],
    hasMore: false,
  };
  applyChannelOpenBundleToCaches(queryClient, "user-1", {
    channelId: "ch-1",
    spaceId: "sp-1",
    evaluationTraces: [{ id: "tr-1", messageId: "m1" }],
    pendingCrossSpaceReads: [
      { id: "grant-1", spaceId: "sp-2", ownerUserId: "user-1", agentName: "helper" },
      { id: "bad-grant" },
    ],
    connectorActionRequests: [{ requestId: "req-1", providerId: "github", actionId: "pr.create" }],
    outline: {
      entries: [{ messageId: "m1", sequence: 1, title: "Intro" }],
    },
    agentLaunches: {
      sourceMessageIds: ["m1", "m2"],
      page,
    },
    pageEdits: {
      spaceId: "sp-1",
      messageIds: ["m1", "m2"],
      edits: [
        { messageId: "m1", pageId: "p1", title: "Spec" },
        { messageId: "m2", pageId: "p2", title: "Notes" },
      ],
    },
  });

  assert.deepEqual(queryClient.getQueryData(channelEvaluationTracesQueryKey("user-1", "ch-1")), [{ id: "tr-1", messageId: "m1" }]);
  assert.deepEqual(queryClient.getQueryData(["channel-pending-cross-space-reads", "user-1", "ch-1"]), [
    { grantId: "grant-1", spaceId: "sp-2", ownerUserId: "user-1", agentName: "helper" },
  ]);
  assert.deepEqual(queryClient.getQueryData(["cross-space-read-grant", "user-1", "sp-2", "grant-1"]), {
    id: "grant-1",
    spaceId: "sp-2",
    ownerUserId: "user-1",
    agentName: "helper",
  });
  assert.deepEqual(queryClient.getQueryData(["connector-action-approvals", "user-1", "ch-1"]), [
    { requestId: "req-1", providerId: "github", actionId: "pr.create" },
  ]);
  assert.deepEqual(queryClient.getQueryData(channelOutlineQueryKey("user-1", "ch-1")), [
    { messageId: "m1", sequence: 1, title: "Intro" },
  ]);

  // Covered subset hits in 0ms; uncovered IDs miss so React Query falls back to HTTP.
  assert.equal(readBundledAgentLaunches(queryClient, "user-1", "ch-1", ["m1"]), page);
  assert.equal(readBundledAgentLaunches(queryClient, "user-1", "ch-1", ["m1", "m3"]), undefined);
  assert.equal(readBundledAgentLaunches(queryClient, "user-2", "ch-1", ["m1"]), undefined);

  assert.deepEqual(readBundledPageEdits(queryClient, "user-1", "ch-1", ["m1"]), {
    edits: [{ messageId: "m1", pageId: "p1", title: "Spec" }],
    contentRevision: null,
  });
  assert.equal(readBundledPageEdits(queryClient, "user-1", "ch-1", ["m1", "m3"]), undefined);

  // Live message arrival invalidates message-scoped sidecars immediately.
  invalidateChannelOpenBundleSidecars(queryClient, "user-1", "ch-1");
  assert.equal(readBundledAgentLaunches(queryClient, "user-1", "ch-1", ["m1"]), undefined);
  assert.equal(readBundledPageEdits(queryClient, "user-1", "ch-1", ["m1"]), undefined);
});

test("applyChannelOpenBundleToCaches hydrates Memory/Diff/Summary/PrivateConnector caches and merges adjacent regions", () => {
  const queryClient = new QueryClient();
  const embedPageId = "11111111-1111-1111-1111-111111111111";
  const chipPageId = "22222222-2222-2222-2222-222222222222";
  const missingPageId = "33333333-3333-3333-3333-333333333333";
  const pageDocV2 = {
    pageId: embedPageId,
    spaceId: "sp-1",
    title: "Architecture",
    headRevision: 2,
    body: "# Architecture\n\n## Section\n\nUpdated body.",
    canEdit: true,
  };
  const pageDocV1 = {
    pageId: embedPageId,
    spaceId: "sp-1",
    title: "Architecture",
    headRevision: 1,
    body: "# Architecture\n\n## Section\n\nOld body.",
    canEdit: true,
  };

  // Region 1: initial tail (messages m10, m11)
  applyChannelOpenBundleToCaches(queryClient, "user-1", {
    channelId: "ch-1",
    spaceId: "sp-1",
    memoryCursorTrail: [{ pageId: embedPageId, blockId: "section", verb: "editing" }],
    linkedPages: [{ pageId: embedPageId, blockId: "section", source: "edit" }],
    pageSummaries: {
      [chipPageId]: { pageId: chipPageId, title: "Spec Chip", headRevision: 4, sections: { intro: "Intro" } },
    },
    pageDocuments: { [embedPageId]: pageDocV2 },
    pageRevisions: { [`${embedPageId}:1`]: pageDocV1 },
    privateConnectorResults: {
      m11: { status: "ok", detail: "Secret payload" },
    },
    agentLaunches: {
      sourceMessageIds: ["m10", "m11"],
      page: { launches: [{ launchId: "l10", sourceMessageId: "m10" }], hasMore: false },
    },
    pageEdits: {
      spaceId: "sp-1",
      messageIds: ["m10"],
      edits: [{ messageId: "m10", pageId: embedPageId, title: "Architecture" }],
    },
  });

  // Verify every layout cache hit synchronously on Frame 0.
  assert.deepEqual(
    queryClient.getQueryData(pageReferenceSummaryQueryKey("user-1", "sp-1", chipPageId)),
    { pageId: chipPageId, title: "Spec Chip", headRevision: 4, sections: { intro: "Intro" } },
  );
  // Plain chip summary must NOT hydrate full page-document body.
  assert.equal(
    queryClient.getQueryData(xmatrixQueryKeys.domain({ userId: "user-1" }, "page-document", ["sp-1", chipPageId])),
    undefined,
  );
  // Embedded page doc + both revisions (full PageDocument and revision body string) are hydrated.
  assert.equal(
    queryClient.getQueryData(xmatrixQueryKeys.domain({ userId: "user-1" }, "page-document", ["sp-1", embedPageId])),
    pageDocV2,
  );
  assert.equal(
    queryClient.getQueryData(xmatrixQueryKeys.domain({ userId: "user-1" }, "page-document-revision", ["sp-1", embedPageId, 1])),
    pageDocV1,
  );
  assert.equal(
    queryClient.getQueryData(xmatrixQueryKeys.domain({ userId: "user-1" }, "page-document-revision-body", ["sp-1", embedPageId, 1])),
    pageDocV1.body,
  );
  assert.deepEqual(
    queryClient.getQueryData(privateConnectorResultQueryKey("user-1", "ch-1", "m11")),
    { status: "ok", detail: "Secret payload" },
  );
  assert.deepEqual(
    queryClient.getQueryData(xmatrixQueryKeys.domain({ userId: "user-1" }, "conversation-memory-cursor-trail", ["ch-1"])),
    { spaceId: "sp-1", entries: [{ pageId: embedPageId, blockId: "section", verb: "editing" }] },
  );
  assert.deepEqual(
    queryClient.getQueryData(xmatrixQueryKeys.domain({ userId: "user-1" }, "conversation-page-links", ["sp-1", "ch-1"])),
    [{ pageId: embedPageId, blockId: "section", source: "edit" }],
  );

  // hasMissingWindowLayoutDeps returns false when bundle hydrated all inline embeds + private results.
  const tailMsgs = [
    { channelId: "ch-1", messageId: "m10", body: `See \`page:${embedPageId}#section\` and \`page:${chipPageId}\``, from: { kind: "agent" } },
    { channelId: "ch-1", messageId: "m11", body: "Receipt", from: { kind: "app" }, metadata: { xmatrixPrivateConnectorResultOwner: "user-1" } },
  ];
  assert.equal(
    hasMissingWindowLayoutDeps({ queryClient, userId: "user-1", spaceId: "sp-1", channelId: "ch-1", messages: tailMsgs }),
    false,
  );
  // Unhydrated inline embed returns true so fallback path prefetches before commit.
  assert.equal(
    hasMissingWindowLayoutDeps({
      queryClient,
      userId: "user-1",
      spaceId: "sp-1",
      channelId: "ch-1",
      messages: [{ channelId: "ch-1", messageId: "m12", body: `See \`page:${missingPageId}#sec\``, from: { kind: "user" } }],
    }),
    true,
  );

  // Region 2: adjacent older shard (messages m8, m9) merges WITHOUT evicting Region 1!
  applyChannelOpenBundleToCaches(queryClient, "user-1", {
    channelId: "ch-1",
    spaceId: "sp-1",
    agentLaunches: {
      sourceMessageIds: ["m8", "m9"],
      page: { launches: [{ launchId: "l8", sourceMessageId: "m8" }], hasMore: false },
    },
    pageEdits: {
      spaceId: "sp-1",
      messageIds: ["m8"],
      edits: [{ messageId: "m8", pageId: "p-older", title: "Older" }],
    },
  });

  const mergedLaunches = readBundledAgentLaunches(queryClient, "user-1", "ch-1", ["m8", "m10"]);
  assert.ok(mergedLaunches, "merged regions should cover both older and tail sourceMessageIds");
  assert.equal(mergedLaunches.launches.length, 2);

  const mergedEdits = readBundledPageEdits(queryClient, "user-1", "ch-1", ["m8", "m10"]);
  assert.equal(mergedEdits?.edits.length, 2);
});

test("an idle linked document cannot outlive evidence of a newer head", (t) => {
  const { boundIdleFlowLayout, flowLayoutRetention } = require("../../lib/query/flow-layout-retention.ts");
  const client = new QueryClient();
  const unbind = boundIdleFlowLayout(client.getQueryCache());
  t.after(() => { unbind(); client.clear(); });
  const key = xmatrixQueryKeys.domain({ userId: "u" }, "page-document", ["s", "p"]);
  const page = { pageId: "p", headRevision: 3, title: "Before", body: "Old" };
  const observer = new QueryObserver(client, { ...flowLayoutRetention, queryKey: key, enabled: false, initialData: page });
  const leave = observer.subscribe(() => {});
  seedBundledPageSummaries(client, "u", "s", { p: { pageId: "p", headRevision: 4, title: "After" } });
  assert.equal(client.getQueryData(key), page, "a mounted document is not withdrawn");
  leave();
  applyChannelOpenBundleToCaches(client, "u", { spaceId: "s", channelId: "c", pageDocuments: { p: page } });
  client.removeQueries({ queryKey: pageReferenceSummaryQueryKey("u", "s", "p") });
  assert.equal(client.getQueryData(key), undefined);
  assert.equal(client.getQueryData(xmatrixQueryKeys.domain({ userId: "u" }, "page-document-revision", ["s", "p", 3])), page);
});

test("an older region can fill revision history without refreshing or replacing the shared current Page", () => {
  const client = new QueryClient();
  const docKey = xmatrixQueryKeys.domain({ userId: "u" }, "page-document", ["s", "p"]);
  const summaryKey = pageReferenceSummaryQueryKey("u", "s", "p");
  const deliver = (channelId, headRevision, title) => {
    const summary = { pageId: "p", headRevision, title };
    applyChannelOpenBundleToCaches(client, "u", {
      channelId, spaceId: "s",
      pageSummaries: { p: summary },
      pageDocuments: { p: { ...summary, body: title } },
    });
  };
  deliver("current", 5, "new");
  // Another visit can already have requested revalidation when the old region arrives.
  client.invalidateQueries({ queryKey: docKey });
  client.invalidateQueries({ queryKey: summaryKey });
  deliver("earlier", 2, "old");
  for (const key of [docKey, summaryKey]) {
    assert.equal(client.getQueryData(key).title, "new");
    assert.equal(client.getQueryState(key).isInvalidated, true);
  }
  assert.equal(client.getQueryData(xmatrixQueryKeys.domain({ userId: "u" }, "page-document-revision-body", ["s", "p", 2])), "old");
  deliver("current", 5, "renamed");
  assert.equal(client.getQueryData(summaryKey).title, "renamed");
  assert.equal(client.getQueryData(docKey).title, "renamed");
});

test("a pending current-page read cannot rewind a newer bundle from a second Flow", async () => {
  const client = new QueryClient();
  const query = currentPageDocumentQuery({ userId: "u" }, "s", "p", "test");
  const pending = Promise.withResolvers();
  const fetch = client.fetchQuery({ ...query, queryFn: () => pending.promise });
  const page = { pageId: "p", headRevision: 3, title: "Guide", body: "Updated" };
  applyChannelOpenBundleToCaches(client, "u", {
    channelId: "second", spaceId: "s", pageDocuments: { p: page },
  });
  pending.resolve({ ...page, headRevision: 2, body: "Earlier" });
  await fetch;
  assert.equal(client.getQueryData(query.queryKey).body, "Updated");
});

test("the opening read budget starts at the tail while a prepend still waits for its diff baseline", async () => {
  const queryClient = new QueryClient();
  const ids = Array.from({ length: 10 }, (_, i) => `22222222-2222-4222-8222-22222222222${i}`);
  const messages = ids.map((pageId, index) => ({
    channelId: "ch-1", messageId: `m${index}`, body: `See page:${pageId}#section`, from: { kind: "user" },
  }));
  const requests = [];
  const pending = Promise.withResolvers();
  queryClient.fetchQuery = ({ queryKey }) => {
    requests.push(queryKey);
    return pending.promise;
  };
  const input = { queryClient, userId: "user-1", spaceId: "sp-1", channelId: "ch-1", token: "test", messages };
  await hydrateMissingWindowLayoutDeps(input);
  const documentKey = (id) => xmatrixQueryKeys.domain({ userId: input.userId }, "page-document", [input.spaceId, id]);
  assert.deepEqual(requests, ids.slice(-8).reverse().map(documentKey));

  const prepending = hydrateMissingWindowLayoutDeps({ ...input, messages: messages.slice(0, 1), prepending: true });
  pending.resolve({ headRevision: 3, revisionInfo: { conversationIds: [input.channelId] } });
  await prepending;
  assert.deepEqual(requests.slice(8), [
    documentKey(ids[0]),
    xmatrixQueryKeys.domain({ userId: input.userId }, "page-document-revision-body", [input.spaceId, ids[0], 2]),
  ]);
});

test("prewarmed pageEdits honor exact contentRevision equality and unversioned bundles never overwrite confirmed revisions", () => {
  const queryClient = new QueryClient();
  const rev1Key = xmatrixQueryKeys.domain({ userId: "user-1" }, "page-message-edits", ["ch-1", "rev:1", "m1"]);
  const rev3Key = xmatrixQueryKeys.domain({ userId: "user-1" }, "page-message-edits", ["ch-1", "rev:3", "m1"]);

  // Prewarm at contentRevision=1 with empty pageEdits; also simulate prior visit caching empty edits in React Query.
  seedBundledPageEdits(queryClient, "user-1", "ch-1", {
    spaceId: "sp-1",
    messageIds: ["m1"],
    edits: [],
  }, Date.now(), 1);
  queryClient.setQueryData(rev1Key, { edits: [], contentRevision: 1 });

  // Same revision hits immediately (0 RTT) carrying actual contentRevision.
  assert.deepEqual(readBundledPageEdits(queryClient, "user-1", "ch-1", ["m1"], 1), { edits: [], contentRevision: 1 });
  // Newer revision rejects stale rev=1 prewarmed empty edits.
  assert.equal(readBundledPageEdits(queryClient, "user-1", "ch-1", ["m1"], 2), undefined);

  // Seed rev=3 edits: exact equality rejects BOTH older (rev=2) AND unversioned reads!
  const editV3 = { messageId: "m1", pageId: "p1", title: "Spec v3" };
  const applyV3 = () => applyChannelOpenBundleToCaches(queryClient, "user-1", {
    channelId: "ch-1",
    spaceId: "sp-1",
    pageEdits: { spaceId: "sp-1", messageIds: ["m1"], edits: [editV3] },
  }, 3);
  applyV3();
  queryClient.setQueryData(rev3Key, { edits: [editV3], contentRevision: 3 });
  assert.deepEqual(readBundledPageEdits(queryClient, "user-1", "ch-1", ["m1"], 3), {
    edits: [editV3],
    contentRevision: 3,
  });
  assert.equal(readBundledPageEdits(queryClient, "user-1", "ch-1", ["m1"], 2), undefined);
  assert.equal(readBundledPageEdits(queryClient, "user-1", "ch-1", ["m1"]), undefined);

  // An unversioned empty openBundle MUST NOT clear cached rev:3 sidecar or rev:3 React Query data!
  applyChannelOpenBundleToCaches(queryClient, "user-1", {
    channelId: "ch-1",
    spaceId: "sp-1",
    pageEdits: { spaceId: "sp-1", messageIds: ["m1"], edits: [] },
  });
  assert.deepEqual(readBundledPageEdits(queryClient, "user-1", "ch-1", ["m1"], 3), {
    edits: [editV3],
    contentRevision: 3,
  });
  assert.deepEqual(queryClient.getQueryData(rev3Key), { edits: [editV3], contentRevision: 3 });

  // Older prewarm cannot overwrite a newer prewarm revision.
  seedBundledPageEdits(queryClient, "user-1", "ch-1", {
    spaceId: "sp-1",
    messageIds: ["m1"],
    edits: [],
  }, Date.now(), 1);
  assert.deepEqual(readBundledPageEdits(queryClient, "user-1", "ch-1", ["m1"], 3), {
    edits: [editV3],
    contentRevision: 3,
  });

  // Purging clears BOTH bundled sidecar AND all page-message-edits React Query caches.
  purgeStaleChannelPageEdits(queryClient, "user-1", "ch-1");
  assert.equal(readBundledPageEdits(queryClient, "user-1", "ch-1", ["m1"], 3), undefined);
  assert.equal(queryClient.getQueryData(rev1Key), undefined);
  assert.equal(queryClient.getQueryData(rev3Key), undefined);

  // Same-version openBundle updates matching rev:3 React Query cache directly.
  queryClient.setQueryData(rev3Key, { edits: [], contentRevision: 3 });
  applyV3();
  assert.deepEqual(queryClient.getQueryData(rev3Key), { edits: [editV3], contentRevision: 3 });
});

test("seedBundledPageSummaries hydrates chip summaries monotonically without regressing headRevision", () => {
  const queryClient = new QueryClient();
  const pageId = "44444444-4444-4444-8444-444444444444";
  seedBundledPageSummaries(queryClient, "user-1", "sp-1", {
    [pageId]: { pageId, title: "Runbook v2", headRevision: 2 },
  });
  assert.deepEqual(
    queryClient.getQueryData(pageReferenceSummaryQueryKey("user-1", "sp-1", pageId)),
    { pageId, title: "Runbook v2", headRevision: 2 },
  );
  // Stale rev=1 summary cannot rewind rev=2.
  seedBundledPageSummaries(queryClient, "user-1", "sp-1", {
    [pageId]: { pageId, title: "Runbook v1", headRevision: 1 },
  });
  assert.deepEqual(
    queryClient.getQueryData(pageReferenceSummaryQueryKey("user-1", "sp-1", pageId)),
    { pageId, title: "Runbook v2", headRevision: 2 },
  );
});

test("a fresh document at the wrong Page revision cannot satisfy an inline embed or supply its heading", () => {
  const { pageReferenceSnapshot } = require("./page-reference-snapshot.ts");
  const pageId = "22222222-2222-2222-2222-222222222222";
  const queryClient = new QueryClient();
  const scope = { channelId: "ch", spaceId: "sp", userId: "user", queryClient };
  const apply = (payload) => applyChannelOpenBundleToCaches(queryClient, "user", { channelId: "ch", spaceId: "sp", ...payload });
  const summary = { pageId, title: "Current", headRevision: 3, sections: { intro: "Intro" } };
  const stale = { pageId, headRevision: 2, title: "Old", body: "Old" };
  const newest = { pageId, headRevision: 4, title: "New", body: "New" };
  const needs = (ref) => hasMissingWindowLayoutDeps({ ...scope, messages: [{ body: ref, from: { kind: "user" } }] });
  apply({ pageDocuments: { [pageId]: stale } });
  apply({ pageSummaries: { [pageId]: summary } });
  assert.deepEqual(pageReferenceSnapshot(stale, summary), { document: undefined, summary });
  assert.equal(needs("See `page:" + pageId + "#intro`"), true);
  assert.equal(needs("See `page:" + pageId + "`"), false);
  apply({ pageDocuments: { [pageId]: newest } });
  assert.deepEqual(pageReferenceSnapshot(newest, summary), { document: newest, summary: undefined });
  assert.equal(needs("See `page:" + pageId + "#intro`"), false);
  const same = { ...stale, headRevision: 3, title: "Current" };
  assert.deepEqual(pageReferenceSnapshot(same, summary), { document: same, summary });
  queryClient.clear();
});

test("snapshotPersistedOpenBundleFromCaches and buildAdmittedOpenBundleFromDisk enforce Z3 revision & tail rules", () => {
  const queryClient = new QueryClient();
  const pageId = "33333333-3333-3333-3333-333333333333";
  const doc = { pageId, title: "Release Handbook", headRevision: 4, body: "# Release\n\nReady." };
  const rev3 = { pageId, title: "Release Handbook", headRevision: 4, body: "# Release\n\nOld." };
  applyChannelOpenBundleToCaches(queryClient, "user-1", {
    channelId: "ch-1",
    spaceId: "sp-1",
    linkedPages: [{ pageId, source: "edit", title: "Release Handbook" }],
    memoryCursorTrail: [{ pageId, blockId: "sec-1", verb: "editing", actorKind: "agent", actorId: "a1", actorName: "codex" }],
    pageSummaries: { [pageId]: { pageId, title: "Release Handbook", headRevision: 4, sections: { "sec-1": "Status" } } },
    pageDocuments: { [pageId]: doc },
    pageRevisions: { [`${pageId}:3`]: rev3 },
    pageEdits: { spaceId: "sp-1", messageIds: ["m10"], edits: [{ messageId: "m10", pageId, title: "Release Handbook", revisions: [{ revision: 4, basedOnRevision: 3 }] }] },
    agentLaunches: { sourceMessageIds: ["m9"], page: { launches: [], nextCursor: null } },
    privateConnectorResults: { m8: { status: "ok", detail: "SECRET_SHOULD_NOT_PERSIST" } },
    connectorActionRequests: [{ requestId: "req-1", providerId: "github", actionId: "pr.create" }],
  }, 12);

  const snapshot = snapshotPersistedOpenBundleFromCaches({
    queryClient,
    userId: "user-1",
    spaceId: "sp-1",
    channelId: "ch-1",
    contentRevision: 12,
    tailSequence: 40,
    messages: [{ messageId: "m10", body: `Updated \`page:${pageId}#sec-1\`` }],
  });
  assert.ok(snapshot);
  assert.equal("privateConnectorResults" in snapshot.openBundle, false);
  assert.equal("connectorActionRequests" in snapshot.openBundle, false);
  assert.deepEqual(snapshot.openBundle.pageDocIds, [pageId]);
  assert.deepEqual(snapshot.openBundle.pageRevisionRefs, [{ pageId, revision: 3 }, { pageId, revision: 4 }]);
  assert.equal(snapshot.docs.length, 1);
  assert.equal(snapshot.revisions.length, 2);

  // Exact match admits all 4 categories including pageEdits & agentLaunches.
  const exactArgs = {
    userId: "user-1",
    entryUserId: "user-1",
    channelId: "ch-1",
    entryChannelId: "ch-1",
    spaceId: "sp-1",
    entryRevision: 12,
    catalogRevision: 12,
    entryTailSeq: 40,
    catalogHeadSeq: 40,
    persisted: snapshot.openBundle,
    pageDocuments: { [pageId]: doc },
    pageRevisions: { [`${pageId}:3`]: rev3 },
  };
  const exact = buildAdmittedOpenBundleFromDisk(exactArgs);
  assert.ok(exact?.pageEdits);
  assert.ok(exact?.agentLaunches);
  assert.ok(exact?.pageDocuments?.[pageId]);
  assert.ok(exact?.pageRevisions?.[`${pageId}:3`]);

  // Appended message (catalogHeadSeq > entryTailSeq) withholds window-scoped pageEdits/agentLaunches.
  const appended = buildAdmittedOpenBundleFromDisk({ ...exactArgs, catalogHeadSeq: 42 });
  assert.ok(appended?.linkedPages);
  assert.equal(appended?.pageEdits, undefined);
  assert.equal(appended?.agentLaunches, undefined);

  // Moved contentRevision or wrong user/space fails closed completely.
  assert.equal(buildAdmittedOpenBundleFromDisk({ ...exactArgs, catalogRevision: 13 }), null);
  assert.equal(buildAdmittedOpenBundleFromDisk({ ...exactArgs, entryUserId: "user-2" }), null);
  assert.equal(buildAdmittedOpenBundleFromDisk({ ...exactArgs, spaceId: "sp-other" }), null);
  queryClient.clear();
});

test("applyChannelOpenBundleToCaches guards all channel-scoped sidecars monotonically by contentRevision while still hydrating immutable page revisions", () => {
  const queryClient = new QueryClient();
  const pageId = "55555555-5555-4555-8555-555555555555";
  const pageDocV5 = { pageId, spaceId: "sp-1", title: "Spec v5", headRevision: 5, body: "# Spec v5", canEdit: true };
  const pageDocV7 = { pageId, spaceId: "sp-1", title: "Spec v7", headRevision: 7, body: "# Spec v7", canEdit: true };
  const pageRevV2 = { pageId, spaceId: "sp-1", title: "Spec v2", headRevision: 5, body: "# Spec v2", canEdit: true };

  // 1. Authoritative bundle at contentRevision=5 hydrates every channel-scoped sidecar.
  applyChannelOpenBundleToCaches(queryClient, "user-1", {
    channelId: "ch-1",
    spaceId: "sp-1",
    evaluationTraces: [{ id: "tr-v5", messageId: "m5" }],
    pendingCrossSpaceReads: [{ id: "grant-v5", spaceId: "sp-2", ownerUserId: "user-1", agentName: "helper" }],
    connectorActionRequests: [{ requestId: "req-v5", providerId: "github", actionId: "pr.merge" }],
    outline: { entries: [{ messageId: "m5", sequence: 5, title: "Heading v5" }] },
    linkedPages: [{ pageId, source: "edit", title: "Spec v5" }],
    memoryCursorTrail: [{ pageId, blockId: "sec", verb: "editing" }],
    privateConnectorResults: { m5: { status: "ok", detail: "v5 secret" } },
    agentLaunches: { sourceMessageIds: ["m5"], page: { launches: [{ launchId: "l-v5", sourceMessageId: "m5" }], hasMore: false } },
    pageEdits: { spaceId: "sp-1", messageIds: ["m5"], edits: [{ messageId: "m5", pageId, title: "Spec v5" }] },
    pageDocuments: { [pageId]: pageDocV5 },
  }, 5);

  // 2. Late prewarm / fallback bundle at stale contentRevision=3 MUST NOT regress any channel-scoped sidecar,
  //    but MAY still hydrate immutable historical pageRevisions and newer Page headRevisions via olderPageHead.
  applyChannelOpenBundleToCaches(queryClient, "user-1", {
    channelId: "ch-1",
    spaceId: "sp-1",
    evaluationTraces: [{ id: "tr-v3", messageId: "m3" }],
    pendingCrossSpaceReads: [],
    connectorActionRequests: [],
    outline: { entries: [{ messageId: "m3", sequence: 3, title: "Heading v3" }] },
    linkedPages: [],
    memoryCursorTrail: [],
    privateConnectorResults: { m5: { status: "unavailable" } },
    agentLaunches: { sourceMessageIds: ["m3"], page: { launches: [{ launchId: "l-v3", sourceMessageId: "m3" }], hasMore: false } },
    pageEdits: { spaceId: "sp-1", messageIds: ["m3"], edits: [] },
    pageDocuments: { [pageId]: pageDocV7 },
    pageRevisions: { [`${pageId}:2`]: pageRevV2 },
  }, 3);

  // 3. Late unversioned bundle MUST ALSO NOT regress rev=5 channel-scoped sidecars.
  applyChannelOpenBundleToCaches(queryClient, "user-1", {
    channelId: "ch-1",
    spaceId: "sp-1",
    evaluationTraces: [],
    pendingCrossSpaceReads: [],
    connectorActionRequests: [],
    outline: { entries: [] },
    linkedPages: [],
    memoryCursorTrail: [],
    privateConnectorResults: { m5: { status: "unavailable" } },
    agentLaunches: { sourceMessageIds: ["m1"], page: { launches: [], hasMore: false } },
  });

  assert.deepEqual(queryClient.getQueryData(channelEvaluationTracesQueryKey("user-1", "ch-1")), [{ id: "tr-v5", messageId: "m5" }]);
  assert.deepEqual(queryClient.getQueryData(["channel-pending-cross-space-reads", "user-1", "ch-1"]), [
    { grantId: "grant-v5", spaceId: "sp-2", ownerUserId: "user-1", agentName: "helper" },
  ]);
  assert.deepEqual(queryClient.getQueryData(["connector-action-approvals", "user-1", "ch-1"]), [
    { requestId: "req-v5", providerId: "github", actionId: "pr.merge" },
  ]);
  assert.deepEqual(queryClient.getQueryData(channelOutlineQueryKey("user-1", "ch-1")), [
    { messageId: "m5", sequence: 5, title: "Heading v5" },
  ]);
  assert.deepEqual(
    queryClient.getQueryData(xmatrixQueryKeys.domain({ userId: "user-1" }, "conversation-page-links", ["sp-1", "ch-1"])),
    [{ pageId, source: "edit", title: "Spec v5" }],
  );
  assert.deepEqual(
    queryClient.getQueryData(xmatrixQueryKeys.domain({ userId: "user-1" }, "conversation-memory-cursor-trail", ["ch-1"])),
    { spaceId: "sp-1", entries: [{ pageId, blockId: "sec", verb: "editing" }] },
  );
  assert.deepEqual(
    queryClient.getQueryData(privateConnectorResultQueryKey("user-1", "ch-1", "m5")),
    { status: "ok", detail: "v5 secret" },
  );
  assert.equal(readBundledAgentLaunches(queryClient, "user-1", "ch-1", ["m5"])?.launches[0]?.launchId, "l-v5");
  assert.equal(readBundledAgentLaunches(queryClient, "user-1", "ch-1", ["m3"]), undefined);
  // Page-level immutable revision and higher headRevision still hydrated cleanly:
  assert.deepEqual(
    queryClient.getQueryData(xmatrixQueryKeys.domain({ userId: "user-1" }, "page-document", ["sp-1", pageId])),
    pageDocV7,
  );
  assert.deepEqual(
    queryClient.getQueryData(xmatrixQueryKeys.domain({ userId: "user-1" }, "page-document-revision", ["sp-1", pageId, 2])),
    pageRevV2,
  );

  // 4. Even after invalidating message-scoped sidecars, an in-flight stale rev=4 bundle is still blocked; rev=6 advances.
  invalidateChannelOpenBundleSidecars(queryClient, "user-1", "ch-1");
  applyChannelOpenBundleToCaches(queryClient, "user-1", {
    channelId: "ch-1",
    spaceId: "sp-1",
    outline: { entries: [{ messageId: "m4", sequence: 4, title: "Stale v4" }] },
    agentLaunches: { sourceMessageIds: ["m4"], page: { launches: [{ launchId: "l-v4", sourceMessageId: "m4" }], hasMore: false } },
  }, 4);
  assert.deepEqual(queryClient.getQueryData(channelOutlineQueryKey("user-1", "ch-1")), [
    { messageId: "m5", sequence: 5, title: "Heading v5" },
  ]);
  assert.equal(readBundledAgentLaunches(queryClient, "user-1", "ch-1", ["m4"]), undefined);

  applyChannelOpenBundleToCaches(queryClient, "user-1", {
    channelId: "ch-1",
    spaceId: "sp-1",
    outline: { entries: [{ messageId: "m6", sequence: 6, title: "Heading v6" }] },
    agentLaunches: { sourceMessageIds: ["m6"], page: { launches: [{ launchId: "l-v6", sourceMessageId: "m6" }], hasMore: false } },
  }, 6);
  assert.deepEqual(queryClient.getQueryData(channelOutlineQueryKey("user-1", "ch-1")), [
    { messageId: "m6", sequence: 6, title: "Heading v6" },
  ]);
  assert.equal(readBundledAgentLaunches(queryClient, "user-1", "ch-1", ["m6"])?.launches[0]?.launchId, "l-v6");
  queryClient.clear();
});

test("hydrateMissingWindowLayoutDeps does not block opening reads on private connector results while prepends still wait", async (t) => {
  const prevWindow = globalThis.window;
  const prevFetch = globalThis.fetch;
  globalThis.window = { location: { origin: "http://127.0.0.1:3001" }, dispatchEvent: () => true };
  let fetchCount = 0;
  let pending = Promise.withResolvers();
  globalThis.fetch = async () => {
    fetchCount += 1;
    return pending.promise;
  };
  t.after(() => {
    pending.resolve(new Response(JSON.stringify({ detail: "ok" }), { status: 200 }));
    globalThis.fetch = prevFetch;
    globalThis.window = prevWindow;
  });

  const queryClient = new QueryClient();
  const messages = [{
    channelId: "ch-mail",
    messageId: "m-priv-1",
    sequence: 1,
    from: { kind: "app" },
    body: "Masked",
    metadata: { xmatrixPrivateConnectorResultOwner: "user-1" },
  }];
  const input = { queryClient, userId: "user-1", spaceId: "sp-1", channelId: "ch-mail", token: "tok", messages };

  // Opening read resolves immediately while the private result fetch is still pending.
  await hydrateMissingWindowLayoutDeps(input);
  assert.equal(fetchCount, 1);

  pending.resolve(new Response(JSON.stringify({ detail: "decrypted-1" }), { status: 200 }));
  await new Promise((resolve) => setImmediate(resolve));

  // Prepend read awaits a pending uncached private result before returning.
  pending = Promise.withResolvers();
  const prependMessages = [{
    ...messages[0],
    messageId: "m-priv-2",
  }];
  let prependDone = false;
  const prependPromise = hydrateMissingWindowLayoutDeps({ ...input, messages: prependMessages, prepending: true })
    .then(() => { prependDone = true; });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(prependDone, false);
  pending.resolve(new Response(JSON.stringify({ detail: "decrypted-2" }), { status: 200 }));
  await prependPromise;
  assert.equal(prependDone, true);
  assert.equal(fetchCount, 2);
  queryClient.clear();
});

test("older_region bundle preserves covered opening page-message-edits queries using merged IDs and rejects older revisions", () => {
  const {
    applyChannelOpenBundleToCaches,
    pageEditsQueryKey,
  } = {
    ...require("./channel-open-bundle-cache.ts"),
    ...require("./page-message-edits-hold.ts"),
  };
  const queryClient = new QueryClient();
  const userId = "u1";
  const channelId = "ch-merge";
  const spaceId = "sp-1";
  const now = Date.now();

  const openingKey = pageEditsQueryKey(userId, channelId, 5, ["m50", "m51"]);
  const combinedKey = pageEditsQueryKey(userId, channelId, 5, ["m40", "m41", "m50", "m51"]);
  queryClient.setQueryData(openingKey, { edits: [], contentRevision: 5 });

  // 1. Opening /open bundle at rev 5 covers m50, m51.
  applyChannelOpenBundleToCaches(queryClient, userId, {
    channelId,
    spaceId,
    pageEdits: {
      spaceId,
      messageIds: ["m50", "m51"],
      edits: [{ messageId: "m50", pageId: "p1", title: "Plan", revisions: [{ revision: 2, basedOnRevision: 1 }] }],
    },
  }, 5, now);
  assert.equal(queryClient.getQueryData(openingKey)?.edits?.length, 1);

  // 2. Subsequent older_region bundle at same rev 5 only carries m40, m41.
  // Merged coverage MUST keep openingKey intact and populate combinedKey with both edits.
  queryClient.setQueryData(combinedKey, { edits: [], contentRevision: 5 });
  applyChannelOpenBundleToCaches(queryClient, userId, {
    channelId,
    spaceId,
    pageEdits: {
      spaceId,
      messageIds: ["m40", "m41"],
      edits: [{ messageId: "m40", pageId: "p2", title: "Notes", revisions: [{ revision: 1, basedOnRevision: null }] }],
    },
  }, 5, now + 10);
  const openingAfter = queryClient.getQueryData(openingKey);
  assert.ok(openingAfter, "older_region must not remove already-covered opening page-message-edits query");
  assert.deepEqual(openingAfter.edits.map((e) => e.messageId), ["m50"]);

  const combinedAfter = queryClient.getQueryData(combinedKey);
  assert.ok(combinedAfter, "combined query is hydrated from merged messageIds");
  assert.deepEqual(combinedAfter.edits.map((e) => e.messageId).sort(), ["m40", "m50"]);

  // 3. Stale rev 4 bundle is rejected and never deletes rev 5 queries.
  applyChannelOpenBundleToCaches(queryClient, userId, {
    channelId,
    spaceId,
    pageEdits: { spaceId, messageIds: ["m10"], edits: [] },
  }, 4, now + 20);
  assert.ok(queryClient.getQueryData(openingKey));
  assert.ok(queryClient.getQueryData(combinedKey));
  queryClient.clear();
});

test("advanceOpeningFrameVisit pins lower-bound watermark on entry and ignores live streaming advances", () => {
  const { advanceOpeningFrameVisit } = require("./channel-open-bundle-cache.ts");
  let state = {
    channelId: null,
    visitId: 0,
    wasProvisional: false,
    pinned: { headSequence: null, contentRevision: null },
  };

  // Enter authoritative channel at (140, 180).
  state = advanceOpeningFrameVisit(state, "ch-active", false, { headSequence: 140, contentRevision: 180 });
  assert.equal(state.visitId, 1);
  assert.deepEqual(state.pinned, { headSequence: 140, contentRevision: 180 });

  // Live streaming WS pushes advance catalog to 141/181, 142/182 -> pinned stays at (140, 180).
  const afterStream1 = advanceOpeningFrameVisit(state, "ch-active", false, { headSequence: 141, contentRevision: 181 });
  const afterStream2 = advanceOpeningFrameVisit(afterStream1, "ch-active", false, { headSequence: 142, contentRevision: 182 });
  assert.equal(afterStream2, state);
  assert.deepEqual(afterStream2.pinned, { headSequence: 140, contentRevision: 180 });

  // Provisional entry pins disk snapshot, then tightens once on authoritative promotion, then ignores streaming.
  state = advanceOpeningFrameVisit(state, "ch-prov", true, { headSequence: 98, contentRevision: 48 });
  assert.equal(state.visitId, 2);
  assert.deepEqual(state.pinned, { headSequence: 98, contentRevision: 48 });
  state = advanceOpeningFrameVisit(state, "ch-prov", false, { headSequence: 100, contentRevision: 50 });
  assert.equal(state.visitId, 2);
  assert.equal(state.wasProvisional, false);
  assert.deepEqual(state.pinned, { headSequence: 100, contentRevision: 50 });
  const afterProvStream = advanceOpeningFrameVisit(state, "ch-prov", false, { headSequence: 101, contentRevision: 51 });
  assert.deepEqual(afterProvStream.pinned, { headSequence: 100, contentRevision: 50 });

  // Deep link before catalog resolves starts unresolved, tightens once when catalog lands, then stays pinned.
  state = advanceOpeningFrameVisit(state, "ch-deep", false, { headSequence: null, contentRevision: null });
  assert.equal(state.visitId, 3);
  state = advanceOpeningFrameVisit(state, "ch-deep", false, { headSequence: 20, contentRevision: 12 });
  assert.deepEqual(state.pinned, { headSequence: 20, contentRevision: 12 });
  state = advanceOpeningFrameVisit(state, "ch-deep", false, { headSequence: 21, contentRevision: 13 });
  assert.deepEqual(state.pinned, { headSequence: 20, contentRevision: 12 });
});

test("revision-verified bundledPageEdits outlive the 60s sidecar window while unversioned bundles and live invalidations still expire", (t) => {
  const { flowLayoutRetention } = require("../../lib/query/flow-layout-retention.ts");
  const client = new QueryClient();
  t.after(() => client.clear());
  const seededAt = Date.now() - 5 * 60_000;
  const edit = { messageId: "m1", pageId: "p1", title: "Spec" };

  // Unvisited background-warmed channel at contentRevision=7, 5 minutes old:
  // still verifies Frame-0 opening context and preserves original receivedAt for SWR.
  seedBundledPageEdits(client, "user-1", "ch-ver", {
    spaceId: "sp-1",
    messageIds: ["m1"],
    edits: [edit],
  }, seededAt, 7);
  assert.equal(hasVerifiedOpeningPageEdits(client, "user-1", "ch-ver", 7, ["m1"]), true);
  assert.deepEqual(readBundledPageEditsEntry(client, "user-1", "ch-ver", ["m1"], 7, seededAt + 5 * 60_000), {
    edits: [edit],
    contentRevision: 7,
    receivedAt: seededAt,
  });
  // Adjacent same-revision merge after >60s retains earlier tail IDs instead of dropping them.
  seedBundledPageEdits(client, "user-1", "ch-ver", {
    spaceId: "sp-1",
    messageIds: ["m2"],
    edits: [],
  }, seededAt + 5 * 60_000, 7);
  assert.equal(hasVerifiedOpeningPageEdits(client, "user-1", "ch-ver", 7, ["m1", "m2"]), true);
  // Revision mismatch and expiry past flowLayoutRetention.gcTime are still rejected.
  assert.equal(hasVerifiedOpeningPageEdits(client, "user-1", "ch-ver", 8, ["m1"]), false);
  assert.equal(
    readBundledPageEdits(client, "user-1", "ch-ver", ["m1"], 7, seededAt + 5 * 60_000 + flowLayoutRetention.gcTime + 1),
    undefined,
  );
  // Live message arrival invalidates immediately regardless of revision match.
  invalidateChannelOpenBundleSidecars(client, "user-1", "ch-ver");
  assert.equal(hasVerifiedOpeningPageEdits(client, "user-1", "ch-ver", 7, ["m1"]), false);

  // Unversioned legacy bundles still expire after 60s.
  seedBundledPageEdits(client, "user-1", "ch-legacy", {
    spaceId: "sp-1",
    messageIds: ["m1"],
    edits: [edit],
  }, seededAt);
  assert.equal(readBundledPageEdits(client, "user-1", "ch-legacy", ["m1"], undefined, seededAt + 60_001), undefined);
  assert.deepEqual(readBundledPageEdits(client, "user-1", "ch-legacy", ["m1"], undefined, seededAt + 60_000), {
    edits: [edit],
    contentRevision: null,
  });
});

test("seeded opening context and page snapshots adopt flowLayoutRetention gcTime instead of short default GC", async (t) => {
  const { flowLayoutRetention } = require("../../lib/query/flow-layout-retention.ts");
  const { hasOpeningContext } = require("./channel-opening-context.ts");
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 15 } } });
  t.after(() => client.clear());
  const pageId = "55555555-5555-4555-8555-555555555555";
  const docV2 = { pageId, spaceId: "sp-1", title: "Arch", headRevision: 2, body: "# Arch\n", canEdit: true };
  const docV1 = { pageId, spaceId: "sp-1", title: "Arch", headRevision: 1, body: "# Old\n", canEdit: true };

  applyChannelOpenBundleToCaches(client, "user-1", {
    channelId: "ch-gc",
    spaceId: "sp-1",
    linkedPages: [{ pageId, blockId: "intro", source: "edit", createdAt: "2026-12-21T00:00:00Z", lastSeenAt: "2026-12-21T00:00:00Z" }],
    memoryCursorTrail: [],
    pageSummaries: { [pageId]: { pageId, title: "Arch", headRevision: 2 } },
    pageDocuments: { [pageId]: docV2 },
    pageRevisions: { [`${pageId}:1`]: docV1 },
    pageEdits: {
      spaceId: "sp-1",
      messageIds: ["m1"],
      edits: [{ messageId: "m1", pageId, title: "Arch", revisions: [{ revision: 2, basedOnRevision: 1 }] }],
    },
  }, 4);

  // Wait past the 15ms default gcTime; every seeded opening artifact must survive.
  await new Promise((resolve) => setTimeout(resolve, 45));
  const heldWindow = {
    contentRevision: 4,
    messages: [{ messageId: "m1", from: { kind: "agent" } }],
  };
  assert.equal(hasOpeningContext(client, "user-1", "sp-1", "ch-gc", heldWindow), true);
  for (const key of [
    xmatrixQueryKeys.domain({ userId: "user-1" }, "conversation-page-links", ["sp-1", "ch-gc"]),
    xmatrixQueryKeys.domain({ userId: "user-1" }, "conversation-memory-cursor-trail", ["ch-gc"]),
    pageReferenceSummaryQueryKey("user-1", "sp-1", pageId),
    xmatrixQueryKeys.domain({ userId: "user-1" }, "page-document", ["sp-1", pageId]),
    xmatrixQueryKeys.domain({ userId: "user-1" }, "page-document-revision", ["sp-1", pageId, 1]),
    ["channel-open-bundle-page-edits", "user-1", "ch-gc"],
  ]) {
    const query = client.getQueryCache().find({ queryKey: key, exact: true });
    assert.ok(query, `expected seeded query to survive default GC: ${JSON.stringify(key)}`);
    assert.equal(query.meta?.flowLayout, true, `untracked opening data: ${JSON.stringify(key)}`);
    assert.ok(query.gcTime >= flowLayoutRetention.gcTime, `expected flowLayoutRetention gcTime on ${JSON.stringify(key)}`);
  }
});

test("opening needs reference labels and the actual diff endpoints even if the edit scope survives eviction", (t) => {
  const { hasOpeningContext } = require("./channel-opening-context.ts");
  const client = new QueryClient();
  t.after(() => client.clear());
  const pageId = "55555555-5555-4555-8555-555555555555";
  const message = { messageId: "m1", from: { kind: "agent" }, body: "See page:" + pageId + "#intro" };
  const held = { contentRevision: 7, messages: [message] };
  const ready = () => hasOpeningContext(client, "u", "sp", "ch", held);
  seedEmptyConversationMemory(client, "u", "sp", "ch");
  const seed = edits => seedBundledPageEdits(client, "u", "ch", { spaceId: "sp", messageIds: ["m1"], edits }, Date.now(), held.contentRevision);
  seed([]);
  assert.equal(ready(), false);
  const summaries = { [pageId]: { pageId, title: "Spec", headRevision: 4 } };
  seedBundledPageSummaries(client, "u", "other", summaries);
  assert.equal(ready(), false);
  seedBundledPageSummaries(client, "u", "sp", summaries);
  assert.equal(ready(), true, "a citation alone does not require the full document");
  held.contentRevision = 8;
  seed([{ messageId: "m1", pageId, title: "Spec", revisions: [{ revision: 3, basedOnRevision: 1 }, { revision: 4 }] }]);
  const put = revision => client.setQueryData(
    xmatrixQueryKeys.domain({ userId: "u" }, "page-document-revision", ["sp", pageId, revision]),
    { pageId, headRevision: 4, body: "Revision " + revision },
  );
  put(4);
  assert.equal(ready(), false, "the head cannot replace a missing base");
  put(1);
  assert.equal(ready(), true, "the middle of a continuous edit run is not drawn");
  client.removeQueries({ queryKey: pageReferenceSummaryQueryKey("u", "sp", pageId) });
  assert.equal(ready(), false, "a historical version cannot supply a current title");
  client.setQueryData(xmatrixQueryKeys.domain({ userId: "u" }, "page-document", ["sp", pageId]), { pageId, headRevision: 4 });
  assert.equal(ready(), true);
});

test("unmounted bundle revisions share the idle Flow limit and release invalidated bodies", async (t) => {
  const { boundIdleFlowLayout, flowLayoutRetention } = require("../../lib/query/flow-layout-retention.ts");
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 600_000 } } });
  const cache = client.getQueryCache();
  const unbind = boundIdleFlowLayout(cache);
  const pageId = "55555555-5555-4555-8555-555555555555";
  const bodies = xmatrixQueryKeys.domain({ userId: "u" }, "page-document-revision-body", ["sp", pageId]);
  const revisions = xmatrixQueryKeys.domain({ userId: "u" }, "page-document-revision", ["sp", pageId]);
  const latest = [...bodies, 160];
  const longer = flowLayoutRetention.gcTime * 2;
  cache.build(client, { queryKey: latest, gcTime: longer, meta: { source: "reader" } });
  client.setQueryData(["ordinary"], "unrelated");
  const reader = new QueryObserver(client, { queryKey: [...bodies, 1], enabled: false });
  const unsubscribe = reader.subscribe(() => {});
  t.after(() => { unsubscribe(); unbind(); client.clear(); });

  for (let revision = 1; revision <= 160; revision++) {
    const doc = { pageId, spaceId: "sp", title: "Arch", headRevision: revision, body: "v" + revision, canEdit: true };
    applyChannelOpenBundleToCaches(client, "u", {
      channelId: "ch", spaceId: "sp", pageRevisions: { [pageId + ":" + revision]: doc },
    }, revision);
  }

  const snapshots = [bodies, revisions].flatMap((queryKey) => cache.findAll({ queryKey }));
  assert.equal(snapshots.filter((query) => !query.getObserversCount()).length, 128);
  assert.equal(client.getQueryData([...bodies, 1]), "v1");
  assert.equal(client.getQueryData([...bodies, 2]), undefined);
  assert.equal(client.getQueryData(["ordinary"]), "unrelated");
  assert.equal(client.getQueryData(latest), "v160");
  const held = cache.find({ queryKey: latest });
  assert.equal(held.gcTime, longer);
  assert.equal(held.meta.source, "reader");
  await client.invalidateQueries({ queryKey: latest, exact: true });
  assert.equal(client.getQueryData(latest), undefined);
});
