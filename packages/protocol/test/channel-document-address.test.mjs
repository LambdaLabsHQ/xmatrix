import assert from "node:assert/strict";
import test from "node:test";

import {
  assignChannelOutlineSectionSlugs,
  formatChannelDocumentHash,
  parseChannelDocumentHash,
  resolveChannelSectionAddress,
  slugifyChannelDocumentHeading,
} from "../dist/channel-document-address.js";

test("slugifyChannelDocumentHeading handles Latin, punctuation, and CJK headings deterministically", () => {
  assert.equal(slugifyChannelDocumentHeading("2.1 Rollback Guard"), "2-1-rollback-guard");
  assert.equal(slugifyChannelDocumentHeading("1. 代码与部署"), "1-代码与部署");
  assert.equal(slugifyChannelDocumentHeading("  随手开聊与出处  "), "随手开聊与出处");
  assert.equal(slugifyChannelDocumentHeading("!!!"), "section");
});

test("formatChannelDocumentHash and parseChannelDocumentHash round-trip canonical document addresses and read legacy #message:", () => {
  const section0 = formatChannelDocumentHash({ kind: "section", slug: "2. Rollout Plan", occurrence: 0 });
  assert.equal(section0, "#section:2-rollout-plan");
  assert.deepEqual(parseChannelDocumentHash(section0), {
    kind: "section",
    slug: "2-rollout-plan",
    occurrence: 0,
  });

  const sectionDup = formatChannelDocumentHash({ kind: "section", slug: "随手开聊与出处", occurrence: 1 });
  assert.equal(sectionDup, `#section:${encodeURIComponent("随手开聊与出处")}~2`);
  assert.deepEqual(parseChannelDocumentHash(sectionDup), {
    kind: "section",
    slug: "随手开聊与出处",
    occurrence: 1,
  });

  const heading = formatChannelDocumentHash({ kind: "heading", blockId: "norn:r412fix:0", headingIndex: 2 });
  assert.equal(heading, "#doc:norn%3Ar412fix%3A0:h2");
  assert.deepEqual(parseChannelDocumentHash(heading), {
    kind: "heading",
    blockId: "norn:r412fix:0",
    headingIndex: 2,
  });

  const block = formatChannelDocumentHash({ kind: "block", blockId: "norn:r412fix:0" });
  assert.equal(block, "#doc:norn%3Ar412fix%3A0");
  assert.deepEqual(parseChannelDocumentHash(block), {
    kind: "block",
    blockId: "norn:r412fix:0",
  });

  // Legacy #message: deep links remain readable without being emitted by formatChannelDocumentHash.
  assert.deepEqual(parseChannelDocumentHash("#message:norn%3Ar412fix%3A0"), {
    kind: "block",
    blockId: "norn:r412fix:0",
    legacyMessageHash: true,
  });
  assert.equal(parseChannelDocumentHash("#channel-details"), null);
  assert.equal(parseChannelDocumentHash(""), null);
});

test("assignChannelOutlineSectionSlugs and resolveChannelSectionAddress disambiguate duplicate headings", () => {
  const entries = [
    { id: "a", title: "Overview" },
    { id: "b", title: "Details" },
    { id: "c", title: "Overview" },
  ];
  assert.deepEqual(assignChannelOutlineSectionSlugs(entries), [
    { slug: "overview", occurrence: 0 },
    { slug: "details", occurrence: 0 },
    { slug: "overview", occurrence: 1 },
  ]);
  assert.equal(resolveChannelSectionAddress(entries, { slug: "overview", occurrence: 0 })?.id, "a");
  assert.equal(resolveChannelSectionAddress(entries, { slug: "overview", occurrence: 1 })?.id, "c");
  // Out-of-range occurrence falls back to first heading with matching slug.
  assert.equal(resolveChannelSectionAddress(entries, { slug: "overview", occurrence: 4 })?.id, "a");
  assert.equal(resolveChannelSectionAddress(entries, { slug: "missing", occurrence: 0 }), null);
});
