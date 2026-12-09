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

test("projectMemoryCursorTrail routes outline and injected visits to secondary context chips and hides them once a primary slice exists", () => {
  const messages = [
    { id: "m-1", sentAt: "2026-12-08T23:01:00.000Z", body: "Looked around.", isAgent: true },
  ];
  const trailEntries = [
    makeEntry({ pageId: "page-outline-only", pageTitle: "Roadmap", blockId: "", verb: "reading", scope: "outline", createdAt: "2026-12-08T23:00:50.000Z" }),
    makeEntry({ pageId: "page-injected", pageTitle: "Rules", blockId: "", verb: "reading", scope: "injected", createdAt: "2026-12-08T23:00:51.000Z" }),
    makeEntry({ pageId: "page-both", pageTitle: "Design", blockId: "", verb: "reading", scope: "outline", createdAt: "2026-12-08T23:00:52.000Z" }),
    makeEntry({ pageId: "page-both", pageTitle: "Design", blockId: "cursor", verb: "reading", scope: "section", createdAt: "2026-12-08T23:00:55.000Z" }),
  ];

  const projected = projectMemoryCursorTrail({
    trailEntries,
    liveMemoryCursors: [],
    messages,
  });

  const slices = projected.slicesByMessageId.get("m-1") ?? [];
  assert.deepEqual(slices.map((item) => [item.pageId, item.blockId, item.activity]), [
    ["page-both", "cursor", "read"],
  ]);

  const chips = projected.contextChipsByMessageId.get("m-1") ?? [];
  assert.deepEqual(
    chips.map((chip) => [chip.pageId, chip.scope]),
    [
      ["page-outline-only", "outline"],
      ["page-injected", "injected"],
    ],
  );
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

  const projected = projectMemoryCursorTrail({
    trailEntries: [makeEntry({ pageId: "page-1", blockId: "alpha", createdAt: "2026-12-08T23:00:05.000Z" })],
    liveMemoryCursors,
    messages,
    pageTitleLookup: new Map([["page-2", "Plan"]]),
  });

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
});
