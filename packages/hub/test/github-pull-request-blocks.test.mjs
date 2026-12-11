import assert from "node:assert/strict";
import test from "node:test";
import { pageReferences, shortPageReferences } from "../src/github-pull-request-blocks.ts";

test("a pull request names page blocks by their links, in the app or public", () => {
  assert.deepEqual(pageReferences([
    "Implements https://xmatrix.sh/app/s-1/pages?page=p-1#search and",
    "(see https://xmatrix.sh/app/s-1/pages?view=pages&page=p-2) and https://xmatrix.sh/p/s-2/p-3#api-v2.",
    "Again https://xmatrix.sh/app/s-1/pages?page=p-1#search",
  ].join("\n")), [
    { spaceId: "s-1", pageId: "p-1", blockId: "search" },
    { spaceId: "s-1", pageId: "p-2", blockId: "" },
    { spaceId: "s-2", pageId: "p-3", blockId: "api-v2" },
  ]);
  assert.deepEqual(pageReferences("Fixes #12 in page:p-1"), [], "only links carry their Space");
  const many = Array.from({ length: 9 }, (_, i) => `https://xmatrix.sh/p/s/p-${i}`).join(" ");
  assert.equal(pageReferences(many).length, 5);
});

test("shortPageReferences extracts /p/<shortId> and /p/<slug>-<shortId> with Unicode, percent-encoded, and section anchors", () => {
  const a = "a1b2c3d4e5f6";
  const b = "z9y8x7w6v5u4";
  const c = "m3n4p5q6r7s8";
  const d = "p9o8i7u6y5t4";
  const ext = "q1w2e3r4t5y6";
  assert.deepEqual(shortPageReferences([
    `Implements https://xmatrix.page/p/${a}/?preview=1#%E5%8F%91%E5%B8%83！后续正文`,
    `and [Plan](https://xmatrix.page/p/roadmap-2026-${b}#section:overview~2)`,
    `and https://beta.xmatrix.page/p/${d}#section:%E8%A7%84%E8%8C%83~2`,
    `and https://xmatrix.sh/p/${c}#现状。`,
    `ignores https://example.org/p/${ext}#external and /p/${ext}/legacy-page#intro`,
    `ignores https://xmatrix.page/p/s-1/p-2#legacy and https://xmatrix.page/p/11111111-2222-3333-4444-555555555555#uuid`,
  ].join("\n")), [
    { publicId: a, blockId: "发布" },
    { publicId: b, blockId: "section:overview~2" },
    { publicId: d, blockId: "section:规范~2" },
    { publicId: c, blockId: "现状" },
  ]);
});
