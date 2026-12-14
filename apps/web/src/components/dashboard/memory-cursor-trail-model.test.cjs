"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { projectMemoryCursorTrail } = require("./memory-cursor-trail-model.ts");

function makeEntry(overrides) {
  return {
    eventId: `ev-${Math.random().toString(36).slice(2)}`,
    conversationId: "ch-1",
    pageId: "page-1",
    pageTitle: "Architecture",
    headRevision: 5,
    blockId: "alpha",
    actorKind: "agent",
    actorId: "inst-1",
    actorName: "antigravity:1",
    verb: "reading",
    scope: "section",
    revision: 5,
    baseRevision: null,
    charOffset: null,
    charEnd: null,
    focusText: null,
    createdAt: "2026-12-08T23:00:00.000Z",
    ...overrides,
  };
}

test("projectMemoryCursorTrail projects only editing entries and suppresses all reading trail entries from Flow", () => {
  const confirmedUuid = "11111111-1111-4111-8111-111111111111";
  const messages = [
    { id: "m-1", sentAt: "2026-12-08T23:00:10.000Z", body: `Checked page:${confirmedUuid}#alpha and updated page-1#beta and #gamma.`, isAgent: true },
  ];
  const trailEntries = [
    makeEntry({ pageId: confirmedUuid, blockId: "alpha", verb: "reading", scope: "section", createdAt: "2026-12-08T23:00:01.000Z" }),
    makeEntry({ pageId: "page-outline-only", pageTitle: "Roadmap", blockId: "", verb: "reading", scope: "outline", createdAt: "2026-12-08T23:00:01.500Z" }),
    makeEntry({ pageId: "page-injected", pageTitle: "Rules", blockId: "", verb: "reading", scope: "injected", createdAt: "2026-12-08T23:00:01.600Z" }),
    makeEntry({ pageId: "page-search-hit", pageTitle: "Search", blockId: "", verb: "reading", scope: "search", createdAt: "2026-12-08T23:00:01.700Z" }),
    makeEntry({ pageId: "page-1", blockId: "alpha", verb: "reading", scope: "section", createdAt: "2026-12-08T23:00:02.000Z" }),
    makeEntry({ pageId: "page-1", blockId: "beta", verb: "editing", scope: "section", createdAt: "2026-12-08T23:00:02.500Z" }),
    makeEntry({ pageId: "page-1", blockId: "gamma", verb: "editing", scope: "section", createdAt: "2026-12-08T23:00:03.000Z" }),
  ];

  const projected = projectMemoryCursorTrail({
    trailEntries,
    liveMemoryCursors: [],
    messages,
    // PageEditCard already covers page-1#gamma, so only page-1#beta remains as a trail slice.
    editedSectionKeys: new Set(["page-1#gamma"]),
  });

  const slices = projected.slicesByMessageId.get("m-1") ?? [];
  assert.deepEqual(
    slices.map((item) => [item.pageId, item.blockId, item.activity]),
    [["page-1", "beta", "updated"]],
  );
  assert.equal(projected.trailCoveredPageIds.has("page-1"), true);
  assert.equal(projected.trailCoveredPageIds.has(confirmedUuid), false);
  assert.equal(projected.trailCoveredPageIds.has("page-outline-only"), false);
  assert.equal(projected.trailCoveredPageIds.has("page-injected"), false);
  assert.equal(projected.trailCoveredPageIds.has("page-search-hit"), false);
});

test("projectMemoryCursorTrail only surfaces live editing/writing Memory cursors and ignores live reading cursors", () => {
  const messages = [
    { id: "m-1", sentAt: "2026-12-08T23:00:10.000Z", body: "Working...", isAgent: true },
  ];
  const descriptorRead = {
    actorKind: "agent",
    actorId: "inst-1",
    color: "#2f6f5e",
    label: "antigravity:1",
    verbText: "在看",
    showCaret: false,
  };
  const descriptorEditExisting = {
    actorKind: "agent",
    actorId: "inst-3",
    color: "#2f6f5e",
    label: "codex:1",
    verbText: "正在改",
    showCaret: true,
  };
  const descriptorEditNew = {
    actorKind: "agent",
    actorId: "inst-2",
    color: "#b85a3b",
    label: "claude:1",
    verbText: "正在改",
    showCaret: true,
  };
  const liveMemoryCursors = [
    {
      instanceId: "inst-1",
      pageId: "page-read-live",
      blockId: "notes",
      descriptor: descriptorRead,
      record: { actor: { kind: "agent", id: "inst-1" }, targetPageId: "page-read-live", blockId: "notes", verb: "reading", since: 1000 },
    },
    {
      instanceId: "inst-3",
      pageId: "page-1",
      blockId: "alpha",
      descriptor: descriptorEditExisting,
      record: { actor: { kind: "agent", id: "inst-3" }, targetPageId: "page-1", blockId: "alpha", verb: "writing", since: 1500 },
    },
    {
      instanceId: "inst-2",
      pageId: "page-2",
      blockId: "plan",
      descriptor: descriptorEditNew,
      record: { actor: { kind: "agent", id: "inst-2" }, targetPageId: "page-2", blockId: "plan", verb: "editing", since: 2000 },
    },
  ];

  const input = {
    trailEntries: [makeEntry({ pageId: "page-1", blockId: "alpha", verb: "editing", createdAt: "2026-12-08T23:00:05.000Z" })],
    liveMemoryCursors,
    messages,
    pageTitleLookup: new Map([["page-2", "Plan"]]),
  };
  const projected = projectMemoryCursorTrail(input);

  // inst-3 is writing to an already-placed updated slice page-1#alpha -> attached directly to that slice.
  const slices = projected.slicesByMessageId.get("m-1") ?? [];
  assert.equal(slices.length, 1);
  assert.equal(slices[0].activeCursors.length, 1);
  assert.equal(slices[0].activeCursors[0].actorId, "inst-3");

  // inst-1 (reading) stays out of activeLiveItems; only inst-2 (editing) surfaces immediately.
  assert.equal(projected.activeLiveItems.length, 1);
  assert.equal(projected.activeLiveItems[0].pageId, "page-2");
  assert.equal(projected.activeLiveItems[0].blockId, "plan");
  assert.equal(projected.activeLiveItems[0].activity, "updated");
  assert.equal(projected.activeLiveItems[0].activeCursors[0].actorId, "inst-2");

  const afterHumanMessage = projectMemoryCursorTrail({
    ...input,
    messages: [...messages, {
      id: "m-2",
      sentAt: "2026-12-08T23:00:12.000Z",
      body: "Unrelated human follow-up.",
    }],
  });
  assert.deepEqual(afterHumanMessage.slicesByMessageId.get("m-1"), slices);
  assert.deepEqual(afterHumanMessage.activeLiveItems, projected.activeLiveItems);
});

test("projectMemoryCursorTrail routes concurrent Agent edits to their own blocks and deduplicates against PageEditCards on the same message", () => {
  const messages = [
    {
      id: "m-claude",
      sentAt: "2026-12-08T23:00:10.000Z",
      body: "Claude updated the mobile design.",
      isAgent: true,
      senderInstanceId: "ch-1:1",
    },
    {
      id: "m-codex",
      sentAt: "2026-12-08T23:00:12.000Z",
      body: "Codex updated architecture.",
      isAgent: true,
      senderInstanceId: "ch-1:2",
    },
  ];
  const trailEntries = [
    makeEntry({
      pageId: "page-arch",
      pageTitle: "Architecture",
      blockId: "overview",
      actorKind: "agent",
      actorId: "ch-1:2",
      actorName: "codex",
      verb: "editing",
      scope: "section",
      createdAt: "2026-12-08T23:00:04.000Z",
    }),
    makeEntry({
      pageId: "page-mobile",
      pageTitle: "Mobile Design",
      blockId: "layout",
      actorKind: "agent",
      actorId: "ch-1:1",
      actorName: "claude",
      verb: "editing",
      scope: "section",
      createdAt: "2026-12-08T23:00:05.000Z",
    }),
    makeEntry({
      pageId: "page-covered-by-edit-card",
      pageTitle: "Covered",
      blockId: "details",
      actorKind: "agent",
      actorId: "ch-1:1",
      actorName: "claude",
      verb: "editing",
      scope: "section",
      createdAt: "2026-12-08T23:00:06.000Z",
    }),
  ];

  const projected = projectMemoryCursorTrail({
    trailEntries,
    liveMemoryCursors: [],
    messages,
    editedPageIdsByMessage: new Map([["m-claude", new Set(["page-covered-by-edit-card"])]]),
  });

  const claudeSlices = projected.slicesByMessageId.get("m-claude") ?? [];
  assert.deepEqual(
    claudeSlices.map((item) => [item.pageId, item.blockId, item.activity]),
    [["page-mobile", "layout", "updated"]],
  );
  assert.equal(projected.trailCoveredPageIds.has("page-covered-by-edit-card"), true);

  const codexSlices = projected.slicesByMessageId.get("m-codex") ?? [];
  assert.deepEqual(
    codexSlices.map((item) => [item.pageId, item.blockId, item.activity]),
    [["page-arch", "overview", "updated"]],
  );
});

test("projectMemoryCursorTrail deduplicates editing trail entries already embedded inline while preserving updated badge, focusTexts, live cursors, and distinct sections", () => {
  const pageUuid = "11508c6a-df7c-420f-b240-69f172adcefc";
  const messages = [
    {
      id: "m-20",
      sentAt: "2026-12-11T15:06:13.000Z",
      editedAt: "2026-12-11T15:16:54.000Z",
      body: `Updated page:${pageUuid}#发布 (r335).`,
      isAgent: true,
      senderInstanceId: "ch-1:1",
    },
  ];
  const liveCursorDescriptor = {
    actorKind: "agent",
    actorId: "ch-1:1",
    color: "#2f6f5e",
    label: "antigravity:1",
    verbText: "正在改",
    showCaret: true,
  };
  const projected = projectMemoryCursorTrail({
    trailEntries: [
      makeEntry({
        pageId: pageUuid,
        pageTitle: "NomadCafe",
        blockId: "发布",
        actorId: "ch-1:1",
        verb: "editing",
        scope: "section",
        focusText: "build 1062.1",
        createdAt: "2026-12-11T15:16:40.000Z",
      }),
      makeEntry({
        pageId: pageUuid,
        pageTitle: "NomadCafe",
        blockId: "架构",
        actorId: "ch-1:1",
        verb: "editing",
        scope: "section",
        focusText: "GCJ-02",
        createdAt: "2026-12-11T15:16:42.000Z",
      }),
      makeEntry({
        pageId: pageUuid,
        pageTitle: "NomadCafe",
        blockId: "",
        actorId: "ch-1:1",
        verb: "reading",
        scope: "full",
        createdAt: "2026-12-11T15:16:20.000Z",
      }),
    ],
    liveMemoryCursors: [
      {
        instanceId: "ch-1:1",
        pageId: pageUuid,
        blockId: "发布",
        descriptor: liveCursorDescriptor,
        record: { actor: { kind: "agent", id: "ch-1:1" }, targetPageId: pageUuid, blockId: "发布", verb: "editing", since: 1000 },
      },
    ],
    messages,
    embeddedSectionKeys: new Set([`${pageUuid}#发布`]),
  });

  // `#发布` is already embedded inline -> must NOT duplicate into slicesByMessageId or activeLiveItems!
  // `#架构` is a distinct section of the same page -> must remain visible as its own slice!
  // Whole-page `reading` never surfaces.
  const slices = projected.slicesByMessageId.get("m-20") ?? [];
  assert.deepEqual(
    slices.map((item) => [item.pageId, item.blockId, item.activity]),
    [[pageUuid, "架构", "updated"]],
  );
  assert.equal(projected.updatedTargetKeys.has(`${pageUuid}#发布`), true);
  assert.deepEqual(projected.focusTextsByTargetKey.get(`${pageUuid}#发布`), ["build 1062.1"]);
  assert.equal(projected.activeCursorsByTargetKey.get(`${pageUuid}#发布`)?.length, 1);
  assert.equal(projected.activeLiveItems.length, 0);
});

test("projectMemoryCursorTrail keeps older unloaded editing trail entries off the paginated tail and attaches them once their turn loads", () => {
  const pageId = "44444444-4444-4444-8444-444444444444";
  const trailEntries = [
    makeEntry({
      pageId,
      pageTitle: "Service Health",
      blockId: "status",
      actorId: "ch:8",
      verb: "editing",
      scope: "section",
      createdAt: "2026-12-14T16:07:57.000Z",
    }),
    makeEntry({
      pageId,
      pageTitle: "Service Health",
      blockId: "decisions",
      actorId: "ch:8",
      verb: "editing",
      scope: "section",
      createdAt: "2026-12-14T16:08:26.000Z",
    }),
    makeEntry({
      pageId,
      pageTitle: "Service Health",
      blockId: "health",
      actorId: "ch:12",
      verb: "editing",
      scope: "section",
      createdAt: "2026-12-14T17:06:57.000Z",
    }),
  ];

  const tailWindow = [
    {
      id: "activity:pr-414",
      sentAt: "2026-12-14T17:12:14.000Z",
      body: "",
      isAgent: true,
      senderInstanceId: "ch:13",
      canOwnMemory: false,
    },
    {
      id: "m-588",
      sentAt: "2026-12-14T16:58:28.000Z",
      body: "Root cause",
      isAgent: true,
      senderInstanceId: "ch:12",
      canOwnMemory: true,
    },
    {
      id: "m-623",
      sentAt: "2026-12-14T17:05:06.000Z",
      editedAt: "2026-12-14T17:07:15.000Z",
      body: `Resolved and updated page:${pageId}#health`,
      isAgent: true,
      senderInstanceId: "ch:12",
      canOwnMemory: true,
    },
  ];

  const tailProjection = projectMemoryCursorTrail({
    trailEntries,
    liveMemoryCursors: [],
    messages: tailWindow,
    hasOlderMessages: true,
    embeddedSectionKeys: new Set([`${pageId}#health`]),
  });

  // Historical edits from 16:07–16:08 must NOT attach to activity:pr-414 or m-588 while older history is unloaded,
  // and must still mark trailCoveredPageIds so legacy page_links fallback does not resurrect them onto the tail.
  assert.equal(tailProjection.slicesByMessageId.size, 0);
  assert.equal(tailProjection.trailCoveredPageIds.has(pageId), true);
  assert.equal(tailProjection.updatedTargetKeys.has(`${pageId}#health`), true);

  // Once the older page containing ch:8's turn loads, status and decisions attach directly to m-450 (zero teleport from m-588).
  const expandedProjection = projectMemoryCursorTrail({
    trailEntries,
    liveMemoryCursors: [],
    messages: [
      {
        id: "m-450",
        sentAt: "2026-12-14T16:07:10.000Z",
        editedAt: "2026-12-14T16:09:00.000Z",
        body: "Updated status and decisions.",
        isAgent: true,
        senderInstanceId: "ch:8",
        canOwnMemory: true,
      },
      ...tailWindow,
    ],
    hasOlderMessages: true,
    embeddedSectionKeys: new Set([`${pageId}#health`]),
  });

  assert.deepEqual(
    (expandedProjection.slicesByMessageId.get("m-450") ?? []).map((item) => item.blockId),
    ["status", "decisions"],
  );
  assert.equal(expandedProjection.slicesByMessageId.has("activity:pr-414"), false);
  assert.equal(expandedProjection.slicesByMessageId.has("m-588"), false);
});

test("projectMemoryCursorTrail suppresses duplicate activeLiveItems when PageEditCard already covers the edited page or section", () => {
  const pageId = "55555555-5555-4555-8555-555555555555";
  const descriptor = {
    actorKind: "agent",
    actorId: "inst-1",
    color: "#2f6f5e",
    label: "claude:1",
    verbText: "正在改",
    showCaret: true,
  };
  const projected = projectMemoryCursorTrail({
    trailEntries: [],
    liveMemoryCursors: [
      {
        instanceId: "inst-1",
        pageId,
        blockId: "",
        descriptor,
        record: { actor: { kind: "agent", id: "inst-1" }, targetPageId: pageId, blockId: "", verb: "editing", since: 1000 },
      },
      {
        instanceId: "inst-2",
        pageId,
        blockId: "covered-section",
        descriptor,
        record: { actor: { kind: "agent", id: "inst-2" }, targetPageId: pageId, blockId: "covered-section", verb: "editing", since: 1000 },
      },
      {
        instanceId: "inst-3",
        pageId,
        blockId: "fresh-section",
        descriptor,
        record: { actor: { kind: "agent", id: "inst-3" }, targetPageId: pageId, blockId: "fresh-section", verb: "editing", since: 1000 },
      },
    ],
    messages: [{ id: "m-1", sentAt: "2026-12-14T10:00:00.000Z", body: "Working", isAgent: true, senderInstanceId: "inst-1" }],
    editedWholePageIds: new Set([pageId]),
    editedSectionKeys: new Set([`${pageId}#covered-section`]),
  });

  assert.deepEqual(
    projected.activeLiveItems.map((item) => [item.pageId, item.blockId]),
    [[pageId, "fresh-section"]],
  );
});
