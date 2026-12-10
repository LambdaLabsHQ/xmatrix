const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  DEFAULT_MEMORY_LIST_MODE,
  MEMORY_LIST_MODE_STORAGE_KEY,
  describePageRowMeta,
  duplicatePageTitleSet,
  orderRecentPages,
  pageActivityAt,
  pageBreadcrumbPath,
  pageParentTitleMap,
  readMemoryListMode,
  writeMemoryListMode,
} = require("./page-list-model.ts");

const NOW = Date.parse("2026-12-10T12:00:00.000Z");
const minutesAgo = (mins) => new Date(NOW - mins * 60_000).toISOString();

function makePage(overrides = {}) {
  return {
    pageId: "p-1",
    parentPageId: null,
    title: "Page",
    position: "V",
    accessMode: "open",
    headRevision: 3,
    agentSuggestOnly: false,
    canEdit: true,
    updatedAt: minutesAgo(30),
    publishedAt: null,
    governance: false,
    readRevision: 3,
    ...overrides,
  };
}

test("memory list mode defaults to recent and persists tree/recent choices", () => {
  const store = new Map();
  const storage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  };
  assert.equal(DEFAULT_MEMORY_LIST_MODE, "recent");
  assert.equal(readMemoryListMode(storage), "recent");
  writeMemoryListMode("tree", storage);
  assert.equal(store.get(MEMORY_LIST_MODE_STORAGE_KEY), "tree");
  assert.equal(readMemoryListMode(storage), "tree");
  store.set(MEMORY_LIST_MODE_STORAGE_KEY, "invalid");
  assert.equal(readMemoryListMode(storage), "recent");
});

test("orderRecentPages floats live editing first, then orders by lastEditedAt or fresher discussion, ignoring move-only updatedAt", () => {
  const movedOldDoc = makePage({
    pageId: "p-moved",
    title: "Moved folder",
    updatedAt: minutesAgo(1), // bumped by reparent/rename
    lastEditedAt: minutesAgo(180), // actual content edit 3h ago
  });
  const freshlyEdited = makePage({
    pageId: "p-edited",
    title: "Fresh edit",
    updatedAt: minutesAgo(10),
    lastEditedAt: minutesAgo(10),
  });
  const freshDiscussion = makePage({
    pageId: "p-discussed",
    title: "Discussed doc",
    updatedAt: minutesAgo(60),
    lastEditedAt: minutesAgo(60),
  });
  const liveEditing = makePage({
    pageId: "p-live",
    title: "Live editing",
    updatedAt: minutesAgo(120),
    lastEditedAt: minutesAgo(120),
  });

  const activity = {
    agents: new Map([
      ["p-live", [{ instanceId: "i1", name: "codex", status: "busy", conversationId: "c1", activity: "editing", blockId: "s1", section: "现状" }]],
    ]),
    discussions: new Map([
      ["p-discussed", { open: 1, unread: 1, latest: { from: { kind: "user", label: "Daniel" }, bodyPreview: "Check this", sentAt: minutesAgo(5) } }],
    ]),
  };

  const ordered = orderRecentPages([movedOldDoc, freshlyEdited, freshDiscussion, liveEditing], activity);
  assert.deepEqual(
    ordered.map((p) => p.pageId),
    ["p-live", "p-discussed", "p-edited", "p-moved"],
  );
  assert.equal(pageActivityAt(freshDiscussion, activity.discussions.get("p-discussed")), minutesAgo(5));
  assert.equal(pageActivityAt(movedOldDoc), minutesAgo(180));
});

test("describePageRowMeta follows smart priority cascade: editing > fresh/unread discussion > latestResult > summary > reading > author > parent", () => {
  const base = makePage({
    headRevision: 5,
    readRevision: 4,
    lastEditedAt: minutesAgo(10),
    lastEditedBy: [{ kind: "agent", id: "codex:1", label: "codex" }],
    latestResult: {
      revision: 5,
      kind: "shipped",
      text: "Mobile header paper unified",
      block: { id: "status", title: "现状" },
      createdAt: minutesAgo(10),
    },
    summary: { revision: 5, at: minutesAgo(10), text: "Current mobile status summary" },
  });

  // 1. Live editing wins over everything
  assert.deepEqual(
    describePageRowMeta(
      base,
      [{ instanceId: "i1", name: "codex", status: "busy", conversationId: "c1", activity: "editing", blockId: "status", section: "现状" }],
      { open: 1, unread: 1, latest: { from: { kind: "user", label: "Daniel" }, bodyPreview: "Wait", sentAt: minutesAgo(1) } },
      { now: NOW },
    ),
    { kind: "editing", text: "codex editing · 现状" },
  );

  // 2. Newer content result beats an older already-read discussion
  assert.deepEqual(
    describePageRowMeta(
      base,
      [],
      { open: 1, unread: 0, latest: { from: { kind: "user", label: "Daniel" }, bodyPreview: "Old comment", sentAt: minutesAgo(120) } },
      { now: NOW },
    ),
    {
      kind: "result",
      resultKind: "shipped",
      label: "Shipped",
      text: "Mobile header paper unified",
      section: "现状",
      author: "codex",
    },
  );

  // 3. Unread discussion wins over latestResult
  assert.deepEqual(
    describePageRowMeta(
      base,
      [],
      { open: 1, unread: 1, latest: { from: { kind: "user", label: "Daniel" }, bodyPreview: "Looks good", sentAt: minutesAgo(120) } },
      { now: NOW },
    ),
    { kind: "discussion", author: "Daniel", preview: "Looks good" },
  );

  // 4. Without latestResult, falls back to current summary
  assert.deepEqual(
    describePageRowMeta({ ...base, latestResult: null }, [], undefined, { now: NOW }),
    { kind: "summary", text: "Current mobile status summary", author: "codex" },
  );

  // 5. Without latestResult or summary, falls back to reading agent, then editor, then parent
  assert.deepEqual(
    describePageRowMeta(
      { ...base, latestResult: null, summary: null },
      [{ instanceId: "i2", name: "claude", status: "busy", conversationId: "c1", activity: "viewing", blockId: "" }],
      undefined,
      { now: NOW },
    ),
    { kind: "reading", text: "claude reading" },
  );

  assert.deepEqual(
    describePageRowMeta({ ...base, latestResult: null, summary: null }, [], undefined, { now: NOW }),
    { kind: "edited", text: "codex edited 10m ago" },
  );

  assert.deepEqual(
    describePageRowMeta({ ...base, latestResult: null, summary: null, lastEditedBy: [] }, [], undefined, { parentTitle: "增长与市场", now: NOW }),
    { kind: "parent", text: "增长与市场 · Edited 10m ago" },
  );
});

test("parent title map, breadcrumb path, and duplicate title detection support flat Recent disambiguation", () => {
  const pages = [
    makePage({ pageId: "root", parentPageId: null, title: "Lambda Labs" }),
    makePage({ pageId: "growth", parentPageId: "root", title: "增长与市场" }),
    makePage({ pageId: "s1", parentPageId: "growth", title: "现状" }),
    makePage({ pageId: "eng", parentPageId: "root", title: "工程" }),
    makePage({ pageId: "s2", parentPageId: "eng", title: "现状" }),
  ];
  const parents = pageParentTitleMap(pages);
  assert.equal(parents.get("root"), null);
  assert.equal(parents.get("s1"), "增长与市场");
  assert.equal(pageBreadcrumbPath(pages, "s1"), "Lambda Labs › 增长与市场 › 现状");
  const dupes = duplicatePageTitleSet(pages);
  assert.equal(dupes.has("现状"), true);
  assert.equal(dupes.has("增长与市场"), false);
});
