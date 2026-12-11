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

test("projectMemoryCursorTrail preserves multiple sections read on the same page and keeps reads when another section was edited", () => {
  const messages = [
    { id: "m-1", sentAt: "2026-12-08T23:00:10.000Z", body: "Checked Alpha, Beta and updated Gamma.", isAgent: true },
  ];
  const trailEntries = [
    makeEntry({ blockId: "alpha", verb: "reading", scope: "section", createdAt: "2026-12-08T23:00:01.000Z" }),
    makeEntry({ blockId: "beta", verb: "reading", scope: "section", createdAt: "2026-12-08T23:00:02.000Z" }),
    makeEntry({ blockId: "gamma", verb: "editing", scope: "section", createdAt: "2026-12-08T23:00:03.000Z" }),
  ];

  const projected = projectMemoryCursorTrail({
    trailEntries,
    liveMemoryCursors: [],
    messages,
    // PageEditCard already covers page-1#gamma, but must NOT drop page-1#alpha or page-1#beta!
    editedSectionKeys: new Set(["page-1#gamma"]),
  });

  const slices = projected.slicesByMessageId.get("m-1") ?? [];
  assert.deepEqual(
    slices.map((item) => [item.pageId, item.blockId, item.activity]),
    [
      ["page-1", "alpha", "read"],
      ["page-1", "beta", "read"],
    ],
  );
  assert.equal(projected.trailCoveredPageIds.has("page-1"), true);
});

test("projectMemoryCursorTrail suppresses exploratory outline, injected, search, and unconfirmed reads from the Flow stream", () => {
  const confirmedUuid = "11111111-1111-4111-8111-111111111111";
  const messages = [
    { id: "m-1", sentAt: "2026-12-08T23:01:00.000Z", body: `Looked around and cited page:${confirmedUuid}#cursor.`, isAgent: true },
  ];
  const trailEntries = [
    makeEntry({ pageId: "page-outline-only", pageTitle: "Roadmap", blockId: "", verb: "reading", scope: "outline", createdAt: "2026-12-08T23:00:50.000Z" }),
    makeEntry({ pageId: "page-injected", pageTitle: "Rules", blockId: "", verb: "reading", scope: "injected", createdAt: "2026-12-08T23:00:51.000Z" }),
    makeEntry({ pageId: "page-search-hit", pageTitle: "Unrelated Search Hit", blockId: "", verb: "reading", scope: "search", createdAt: "2026-12-08T23:00:52.000Z" }),
    makeEntry({ pageId: "page-exploratory", pageTitle: "Checked But Unrelated", blockId: "", verb: "reading", scope: "full", createdAt: "2026-12-08T23:00:53.000Z" }),
    makeEntry({ pageId: confirmedUuid, pageTitle: "Design", blockId: "cursor", verb: "reading", scope: "section", createdAt: "2026-12-08T23:00:55.000Z" }),
  ];

  const projected = projectMemoryCursorTrail({
    trailEntries,
    liveMemoryCursors: [],
    messages,
  });

  const slices = projected.slicesByMessageId.get("m-1") ?? [];
  assert.deepEqual(slices.map((item) => [item.pageId, item.blockId, item.activity]), [
    [confirmedUuid, "cursor", "read"],
  ]);
  assert.equal(projected.contextChipsByMessageId.size, 0);
  assert.equal(projected.trailCoveredPageIds.has("page-exploratory"), false);
  assert.equal(projected.trailCoveredPageIds.has("page-search-hit"), false);
  assert.equal(projected.trailCoveredPageIds.has("page-outline-only"), false);
});

test("projectMemoryCursorTrail attaches live Memory cursors to matching slices and surfaces activeLiveItems mid-turn", () => {
  const messages = [
    { id: "m-1", sentAt: "2026-12-08T23:00:10.000Z", body: "Working...", isAgent: true },
  ];
  const descriptorA = {
    actorKind: "agent",
    actorId: "inst-1",
    color: "#2f6f5e",
    label: "antigravity:1",
    verbText: "在看",
    showCaret: false,
  };
  const descriptorB = {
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
      pageId: "page-1",
      blockId: "alpha",
      descriptor: descriptorA,
      record: { actor: { kind: "agent", id: "inst-1" }, targetPageId: "page-1", blockId: "alpha", verb: "reading", since: 1000 },
    },
    {
      instanceId: "inst-2",
      pageId: "page-2",
      blockId: "plan",
      descriptor: descriptorB,
      record: { actor: { kind: "agent", id: "inst-2" }, targetPageId: "page-2", blockId: "plan", verb: "editing", since: 2000 },
    },
  ];

  const input = {
    trailEntries: [makeEntry({ pageId: "page-1", blockId: "alpha", createdAt: "2026-12-08T23:00:05.000Z" })],
    liveMemoryCursors,
    messages,
    confirmedPageIds: new Set(["page-1"]),
    pageTitleLookup: new Map([["page-2", "Plan"]]),
  };
  const projected = projectMemoryCursorTrail(input);

  // inst-1 matches existing latest-turn slice page-1#alpha -> attached directly to that slice.
  const slices = projected.slicesByMessageId.get("m-1") ?? [];
  assert.equal(slices.length, 1);
  assert.equal(slices[0].activeCursors.length, 1);
  assert.equal(slices[0].activeCursors[0].actorId, "inst-1");

  // inst-2 is editing a new section page-2#plan mid-turn -> surfaced in activeLiveItems immediately.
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

test("projectMemoryCursorTrail attributes reads to specific Agent instances, routes concurrent Agents to their own blocks, and never records human readers", () => {
  const messages = [
    {
      id: "m-claude",
      sentAt: "2026-12-08T23:00:10.000Z",
      body: "Claude reviewed the mobile design.",
      isAgent: true,
      senderInstanceId: "ch-1:1",
    },
    {
      id: "m-codex",
      sentAt: "2026-12-08T23:00:12.000Z",
      body: "Codex checked architecture and outline.",
      isAgent: true,
      senderInstanceId: "ch-1:2",
    },
  ];
  const trailEntries = [
    // Codex reads BEFORE Claude replies — senderInstanceId ensures it still attaches to m-codex, not m-claude!
    makeEntry({
      pageId: "page-arch",
      pageTitle: "Architecture",
      blockId: "",
      actorKind: "agent",
      actorId: "ch-1:2",
      actorName: "codex",
      verb: "reading",
      scope: "full",
      createdAt: "2026-12-08T23:00:04.000Z",
    }),
    makeEntry({
      pageId: "page-mobile",
      pageTitle: "Mobile Design",
      blockId: "",
      actorKind: "agent",
      actorId: "ch-1:1",
      actorName: "claude",
      verb: "reading",
      scope: "full",
      createdAt: "2026-12-08T23:00:05.000Z",
    }),
    // Duplicate read by the same Agent instance updates lastReadAt without duplicating reader badges.
    makeEntry({
      pageId: "page-mobile",
      pageTitle: "Mobile Design",
      blockId: "",
      actorKind: "agent",
      actorId: "ch-1:1",
      actorName: "claude:1",
      verb: "reading",
      scope: "full",
      createdAt: "2026-12-08T23:00:08.000Z",
    }),
    // Human reading entry must NEVER surface as a read receipt in readers.
    makeEntry({
      pageId: "page-mobile",
      pageTitle: "Mobile Design",
      blockId: "",
      actorKind: "user",
      actorId: "user-daniel",
      actorName: "Daniel",
      verb: "reading",
      scope: "full",
      createdAt: "2026-12-08T23:00:09.000Z",
    }),
    // Secondary outline chip keeps its Agent reader too.
    makeEntry({
      pageId: "page-outline",
      pageTitle: "Roadmap",
      blockId: "",
      actorKind: "agent",
      actorId: "ch-1:2",
      actorName: "codex",
      verb: "reading",
      scope: "outline",
      createdAt: "2026-12-08T23:00:06.000Z",
    }),
  ];

  const projected = projectMemoryCursorTrail({
    trailEntries,
    liveMemoryCursors: [],
    messages,
    confirmedPageIds: new Set(["page-arch", "page-mobile"]),
  });

  const claudeSlices = projected.slicesByMessageId.get("m-claude") ?? [];
  assert.deepEqual(
    claudeSlices.map((item) => [item.pageId, item.readers.map((r) => r.label)]),
    [["page-mobile", ["claude:1"]]],
  );

  const codexSlices = projected.slicesByMessageId.get("m-codex") ?? [];
  assert.deepEqual(
    codexSlices.map((item) => [item.pageId, item.readers.map((r) => r.label)]),
    [["page-arch", ["codex:2"]]],
  );

  // Exploratory outline scans never produce secondary process chips in Flow.
  assert.equal(projected.contextChipsByMessageId.size, 0);
});

test("projectMemoryCursorTrail merges multiple distinct Agent readers on the same turn without duplicating", () => {
  const messages = [
    { id: "m-shared", sentAt: "2026-12-08T23:00:10.000Z", body: "Summary", isAgent: true },
  ];
  const projected = projectMemoryCursorTrail({
    trailEntries: [
      makeEntry({
        pageId: "page-shared",
        pageTitle: "Shared Spec",
        blockId: "",
        actorKind: "agent",
        actorId: "ch-1:1",
        actorName: "claude",
        createdAt: "2026-12-08T23:00:01.000Z",
      }),
      makeEntry({
        pageId: "page-shared",
        pageTitle: "Shared Spec",
        blockId: "",
        actorKind: "agent",
        actorId: "ch-1:2",
        actorName: "codex",
        createdAt: "2026-12-08T23:00:02.000Z",
      }),
    ],
    liveMemoryCursors: [],
    messages,
    confirmedPageIds: new Set(["page-shared"]),
  });
  const slices = projected.slicesByMessageId.get("m-shared") ?? [];
  assert.equal(slices.length, 1);
  assert.deepEqual(slices[0].readers.map((r) => r.label), ["claude:1", "codex:2"]);
  assert.deepEqual(projected.readersByPageId.get("page-shared")?.map((r) => r.label), ["claude:1", "codex:2"]);
});

test("projectMemoryCursorTrail folds redundant whole-page Memory read when the same message already updates that page", () => {
  const messages = [
    { id: "m-read-only", sentAt: "2026-12-08T23:00:10.000Z", body: "Read design", isAgent: true },
    { id: "m-edit", sentAt: "2026-12-08T23:01:10.000Z", body: "Updated design", isAgent: true },
  ];
  const projected = projectMemoryCursorTrail({
    trailEntries: [
      makeEntry({
        pageId: "page-design",
        pageTitle: "Design",
        blockId: "",
        verb: "reading",
        scope: "full",
        createdAt: "2026-12-08T23:00:05.000Z",
      }),
      makeEntry({
        pageId: "page-design",
        pageTitle: "Design",
        blockId: "",
        verb: "reading",
        scope: "full",
        createdAt: "2026-12-08T23:01:02.000Z",
      }),
    ],
    liveMemoryCursors: [],
    messages,
    confirmedPageIds: new Set(["page-design"]),
    editedWholePageIds: new Set(["page-design"]),
    editedPageIdsByMessage: new Map([["m-edit", new Set(["page-design"])]]),
  });

  // Earlier read-only turn retains its Memory read card; the editing turn suppresses the redundant whole-page read.
  assert.equal((projected.slicesByMessageId.get("m-read-only") ?? []).length, 1);
  assert.equal((projected.slicesByMessageId.get("m-edit") ?? []).length, 0);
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
    embeddedPageIdsByMessage: new Map([["m-20", new Set([pageUuid])]]),
  });

  // `#发布` is already embedded inline -> must NOT duplicate into slicesByMessageId or activeLiveItems!
  // `#架构` is a distinct section of the same page -> must remain visible as its own slice!
  // Whole-page `reading` on the same message is folded away.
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
