const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { buildPageBreadcrumbs } = require("./page-header.tsx");

function page(pageId, parentPageId, title) {
  return {
    pageId,
    parentPageId,
    title,
    position: "V",
    accessMode: "open",
    headRevision: 1,
    agentSuggestOnly: false,
    canEdit: true,
    updatedAt: "2026-12-07T00:00:00.000Z",
    publishedAt: null,
    governance: false,
  };
}

test("buildPageBreadcrumbs walks ancestors from root to parent and guards against cycles", () => {
  const tree = [
    page("root", null, "xMatrix"),
    page("mid", "root", "Design"),
    page("leaf", "mid", "Relay"),
  ];
  assert.deepEqual(
    buildPageBreadcrumbs("leaf", tree).map((entry) => entry.title),
    ["xMatrix", "Design"],
  );
  assert.deepEqual(buildPageBreadcrumbs("root", tree), []);

  const cyclic = [
    page("a", "b", "A"),
    page("b", "a", "B"),
  ];
  assert.deepEqual(
    buildPageBreadcrumbs("a", cyclic).map((entry) => entry.pageId),
    ["b"],
  );
});

test("a deep page's breadcrumbs start at its visible root, even with an unreadable parent above it", () => {
  const deep = Array.from({ length: 17 }, (_, i) => page(String(i), i ? String(i - 1) : "hidden", "Notes"));
  assert.deepEqual(buildPageBreadcrumbs("16", deep).map(item => item.pageId),
    deep.slice(0, -1).map(item => item.pageId));
});
