const assert = require("node:assert/strict");
const test = require("node:test");
require("../../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const { mergeLivePageMarkdown } = require("./page-document-query.ts");
const { sanitizePageChipTitle } = require("../../components/dashboard/page-reference-chip.tsx");

function makePageDocument(overrides = {}) {
  return {
    pageId: "page-1",
    parentPageId: null,
    title: "Initial Title",
    position: "a0",
    accessMode: "open",
    headRevision: 4,
    agentSuggestOnly: false,
    canEdit: true,
    updatedAt: "2026-12-14T19:00:00.000Z",
    publishedAt: null,
    governance: false,
    body: "# Initial Title\n\nBody text.\n",
    revisionInfo: {
      revision: 4,
      kind: "edit",
      authors: [],
      conversationIds: [],
      createdAt: "2026-12-14T19:00:00.000Z",
    },
    ...overrides,
  };
}

test("mergeLivePageMarkdown projects the sanitized heading string into PageDocument.title", () => {
  const existing = makePageDocument();
  const next = mergeLivePageMarkdown(
    existing,
    "# ![icon.png](xmatrix:page-media/abc.png) Updated Roadmap\n\nNew details.\n",
    5,
  );

  assert.ok(next);
  assert.equal(typeof next.title, "string");
  assert.equal(next.title, "Updated Roadmap");
  assert.equal(sanitizePageChipTitle(next.title), "Updated Roadmap");
  assert.equal(next.headRevision, 5);
  assert.equal(next.body, "# ![icon.png](xmatrix:page-media/abc.png) Updated Roadmap\n\nNew details.\n");
});

test("mergeLivePageMarkdown preserves existing string title when heading is absent or image-only", () => {
  const existing = makePageDocument({ title: "Fallback Name", headRevision: 7 });

  const noHeading = mergeLivePageMarkdown(existing, "Plain paragraph without heading.\n", 6);
  assert.ok(noHeading);
  assert.equal(typeof noHeading.title, "string");
  assert.equal(noHeading.title, "Fallback Name");
  assert.equal(noHeading.headRevision, 7);

  const imageOnly = mergeLivePageMarkdown(existing, "# ![only.png](xmatrix:page-media/1.png)\n\nBody.\n", 8);
  assert.ok(imageOnly);
  assert.equal(typeof imageOnly.title, "string");
  assert.equal(imageOnly.title, "Fallback Name");
  assert.equal(imageOnly.headRevision, 8);
});

test("mergeLivePageMarkdown returns existing reference when body, title, and revision are unchanged", () => {
  const existing = makePageDocument();
  assert.equal(mergeLivePageMarkdown(existing, existing.body, existing.headRevision), existing);
  assert.equal(mergeLivePageMarkdown(undefined, "# New", 1), undefined);
});
