const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  canPrefetchPageTree,
  DEFAULT_MEMORY_LIST_MODE,
  MEMORY_LIST_MODE_STORAGE_KEY,
  describePageRowMeta,
  duplicatePageTitleSet,
  orderRecentPages,
  pageActivityAt,
  readMemoryListMode,
  writeMemoryListMode,
} = require("./page-list-model.ts");

const { pagePath, pathLabel } = require("../../lib/pages/page-path.ts");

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

test("orderRecentPages orders strictly by lastEditedAt or fresher discussion, ignoring move-only updatedAt and active agents", () => {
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
  const olderDoc = makePage({
    pageId: "p-older",
    title: "Older doc",
    updatedAt: minutesAgo(120),
    lastEditedAt: minutesAgo(120),
  });

  const activity = {
    discussions: new Map([
      ["p-discussed", { open: 1, unread: 1, latest: { from: { kind: "user", label: "Daniel" }, bodyPreview: "Check this", sentAt: minutesAgo(5) } }],
    ]),
  };

  const ordered = orderRecentPages([movedOldDoc, freshlyEdited, freshDiscussion, olderDoc], activity);
  assert.deepEqual(
    ordered.map((p) => p.pageId),
    ["p-discussed", "p-edited", "p-older", "p-moved"],
  );
  assert.equal(pageActivityAt(freshDiscussion, activity.discussions.get("p-discussed")), minutesAgo(5));
  assert.equal(pageActivityAt(movedOldDoc), minutesAgo(180));
});

test("describePageRowMeta prioritizes unread/fresh discussion and free-form AI summary without template prefixes", () => {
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

  // 1. Free-form AI summary wins over latestResult at headRevision, with no Shipped/Decided template prefix.
  assert.deepEqual(
    describePageRowMeta(
      base,
      { open: 1, unread: 0, latest: { from: { kind: "user", label: "Daniel" }, bodyPreview: "Old comment", sentAt: minutesAgo(120) } },
      { parentTitle: "xMatrix", now: NOW },
    ),
    { kind: "summary", text: "Current mobile status summary", author: "codex" },
  );

  // 2. Unread or fresher discussion wins over the page summary.
  assert.deepEqual(
    describePageRowMeta(
      base,
      { open: 1, unread: 1, latest: { from: { kind: "user", label: "Daniel" }, bodyPreview: "Looks good", sentAt: minutesAgo(120) } },
      { now: NOW },
    ),
    { kind: "discussion", author: "Daniel", preview: "Looks good" },
  );

  assert.deepEqual(
    describePageRowMeta(
      base,
      { open: 1, unread: 0, latest: { from: { kind: "user", label: "Daniel" }, bodyPreview: "Fresh reply", sentAt: minutesAgo(2) } },
      { now: NOW },
    ),
    { kind: "discussion", author: "Daniel", preview: "Fresh reply" },
  );

  // 3. When summary is absent, latestResult falls back as plain natural text (no Shipped/Decided label).
  assert.deepEqual(
    describePageRowMeta({ ...base, summary: null }, undefined, { now: NOW }),
    { kind: "summary", text: "Mobile header paper unified", author: "codex" },
  );

  // 4. While a fresh edit's summary is still generating, keep showing the previous AI summary instead of dropping to Edited.
  assert.deepEqual(
    describePageRowMeta(
      { ...base, headRevision: 6, latestResult: null, summary: { revision: 5, at: minutesAgo(30), text: "Previous free-form summary" } },
      undefined,
      { parentTitle: "xMatrix", now: NOW },
    ),
    { kind: "summary", text: "Previous free-form summary", author: null },
  );

  // 5. Without summary, latestResult, or discussion, falls back to parent path, then editor/age.
  assert.deepEqual(
    describePageRowMeta({ ...base, latestResult: null, summary: null }, undefined, { parentTitle: "增长与市场", now: NOW }),
    { kind: "parent", text: "增长与市场 · Edited 10m ago" },
  );

  assert.deepEqual(
    describePageRowMeta({ ...base, latestResult: null, summary: null }, undefined, { now: NOW }),
    { kind: "edited", text: "codex edited 10m ago" },
  );

  assert.deepEqual(
    describePageRowMeta({ ...base, latestResult: null, summary: null, lastEditedBy: [] }, undefined, { now: NOW }),
    { kind: "edited", text: "Edited 10m ago" },
  );
});

test("parent title, breadcrumb path, and duplicate title detection support flat Recent disambiguation", () => {
  const pages = [
    makePage({ pageId: "root", parentPageId: null, title: "Lambda Labs" }),
    makePage({ pageId: "growth", parentPageId: "root", title: "增长与市场" }),
    makePage({ pageId: "s1", parentPageId: "growth", title: "现状" }),
    makePage({ pageId: "eng", parentPageId: "root", title: "工程" }),
    makePage({ pageId: "s2", parentPageId: "eng", title: "现状" }),
  ];
  const byId = new Map(pages.map(entry => [entry.pageId, entry]));
  assert.equal(pagePath(byId, "root").at(-2), undefined);
  const path = pagePath(byId, "s1");
  assert.equal(path.at(-2).title, "增长与市场");
  assert.equal(pathLabel(path), "Lambda Labs › 增长与市场 › 现状");
  const dupes = duplicatePageTitleSet(pages);
  assert.equal(dupes.has("现状"), true);
  assert.equal(dupes.has("增长与市场"), false);
});

test("canPrefetchPageTree skips unauthenticated or preview trees without a token", () => {
  assert.equal(canPrefetchPageTree("preview-acme", ""), false);
  assert.equal(canPrefetchPageTree("preview-acme", "   "), false);
  assert.equal(canPrefetchPageTree("preview-acme", null), false);
  assert.equal(canPrefetchPageTree(null, "tok_live"), false);
  assert.equal(canPrefetchPageTree("", "tok_live"), false);
  assert.equal(canPrefetchPageTree("space-1", "tok_live"), true);
});
