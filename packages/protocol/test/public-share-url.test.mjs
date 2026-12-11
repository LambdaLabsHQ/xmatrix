import assert from "node:assert/strict";
import test from "node:test";
import {
  canonicalPublicShareSegment,
  derivePublicSlugFromTitle,
  extractShareShortIds,
  formatPublicShareSegment,
  isValidPublicShareId,
  normalizePublicSlug,
  pageShortIdReferencesIn,
  parsePublicShareSegment,
  parseShareShortLink,
  publicSharePath,
  unifiedSharePath,
} from "../dist/index.js";

test("normalizePublicSlug cleans ASCII punctuation, diacritics, and length", () => {
  assert.equal(normalizePublicSlug("  Delaware LLC — 2026! "), "delaware-llc-2026");
  assert.equal(normalizePublicSlug("Café & Résumé Guide"), "cafe-resume-guide");
  assert.equal(normalizePublicSlug("---"), null);
  assert.equal(normalizePublicSlug("纯中文标题"), null);
  const long = normalizePublicSlug("a".repeat(80));
  assert.equal(long?.length, 64);
});

test("derivePublicSlugFromTitle auto-slugs Latin titles and omits auto-slug for CJK titles", () => {
  assert.equal(derivePublicSlugFromTitle("Getting Started with xMatrix Agents"), "getting-started-with-xmatrix-agents");
  assert.equal(
    derivePublicSlugFromTitle("2026 美国公司注册指南：中国大陆/海外创始人注册特拉华州 LLC 完整实操"),
    null,
  );
  assert.equal(derivePublicSlugFromTitle("2026"), null);
});

test("canonicalPublicShareSegment prefers explicit custom slug over title derivation", () => {
  const id = "k8x4m2n9q7p2";
  assert.equal(isValidPublicShareId(id), true);
  assert.equal(isValidPublicShareId("short"), false);
  assert.equal(
    canonicalPublicShareSegment({
      publicId: id,
      publicSlug: "delaware-llc-2026",
      title: "2026 美国公司注册指南：中国大陆/海外创始人注册特拉华州 LLC 完整实操",
    }),
    "delaware-llc-2026-k8x4m2n9q7p2",
  );
  assert.equal(
    canonicalPublicShareSegment({
      publicId: id,
      publicSlug: null,
      title: "2026 美国公司注册指南：中国大陆/海外创始人注册特拉华州 LLC 完整实操",
    }),
    id,
  );
  // Empty string explicitly locks bare `<publicId>` even when the title is later renamed to Latin.
  assert.equal(
    canonicalPublicShareSegment({
      publicId: id,
      publicSlug: "",
      title: "Handbook Guide",
    }),
    id,
  );
  assert.equal(
    publicSharePath("page", { publicId: id, publicSlug: null, title: "Roadmap 2026" }),
    `/p/roadmap-2026-${id}`,
  );
  assert.equal(
    publicSharePath("channel", { publicId: id, publicSlug: "launch-log", title: "发布记录" }),
    `/f/launch-log-${id}`,
  );
});

test("parsePublicShareSegment resolves bare IDs, slugged IDs, and rejects malformed segments", () => {
  const id = "k8x4m2n9q7p2";
  assert.deepEqual(parsePublicShareSegment(id), { publicId: id, slug: null });
  assert.deepEqual(parsePublicShareSegment(id.toUpperCase()), { publicId: id, slug: null });
  assert.deepEqual(parsePublicShareSegment(formatPublicShareSegment(id, "delaware-llc-2026")), {
    publicId: id,
    slug: "delaware-llc-2026",
  });
  assert.deepEqual(parsePublicShareSegment("Old-Title-Slug-K8X4M2N9Q7P2"), {
    publicId: id,
    slug: "old-title-slug",
  });
  assert.equal(parsePublicShareSegment("not-a-valid-id"), null);
  assert.equal(parsePublicShareSegment(`-${id}`), null);
  assert.equal(parsePublicShareSegment("11111111-2222-3333-4444-555555555555"), null);
});

test("unifiedSharePath omits title slug when unpublished and includes slug when published", () => {
  const id = "k8x4m2n9q7p2";
  assert.equal(
    unifiedSharePath("page", { publicId: id, publicSlug: "secret-roadmap", title: "Secret Roadmap", published: false }),
    `/p/${id}`,
  );
  assert.equal(
    unifiedSharePath("channel", { publicId: id, publicSlug: "launch-log", title: "Launch Log", published: false }),
    `/f/${id}`,
  );
  assert.equal(
    unifiedSharePath("page", { publicId: id, publicSlug: null, title: "Roadmap 2026", published: true }),
    `/p/roadmap-2026-${id}`,
  );
  assert.equal(
    unifiedSharePath("channel", { publicId: id, publicSlug: "launch-log", title: "发布记录", published: true }),
    `/f/launch-log-${id}`,
  );
});

test("parseShareShortLink parses single-segment /p/ and /f/ links with hashes and enforces allowedOrigins", () => {
  const id = "k8x4m2n9q7p2";
  assert.deepEqual(
    parseShareShortLink(`https://xmatrix.page/p/roadmap-${id}#section:2-%E6%A6%82%E8%A7%88`, {
      allowedOrigins: ["https://xmatrix.sh", "https://xmatrix.page"],
    }),
    {
      kind: "page",
      publicId: id,
      slug: "roadmap",
      hash: "#section:2-%E6%A6%82%E8%A7%88",
      origin: "https://xmatrix.page",
    },
  );
  assert.deepEqual(
    parseShareShortLink(`/f/${id}#doc:msg-1:h2`, {
      base: "https://beta.xmatrix.sh/app",
      allowedOrigins: ["https://beta.xmatrix.sh", "https://xmatrix.page"],
    }),
    {
      kind: "channel",
      publicId: id,
      slug: null,
      hash: "#doc:msg-1:h2",
      origin: "https://beta.xmatrix.sh",
    },
  );
  // Rejects disallowed origins, legacy 2-segment paths, and UUID segments
  assert.equal(
    parseShareShortLink(`https://evil.example/p/${id}`, { allowedOrigins: ["https://xmatrix.page"] }),
    null,
  );
  assert.equal(
    parseShareShortLink("https://xmatrix.page/p/space-1/page-1", { allowedOrigins: ["https://xmatrix.page"] }),
    null,
  );
  assert.equal(
    parseShareShortLink("https://xmatrix.page/p/11111111-2222-3333-4444-555555555555", {
      allowedOrigins: ["https://xmatrix.page"],
    }),
    null,
  );
});

test("extractShareShortIds and pageShortIdReferencesIn extract short IDs without matching legacy paths or UUIDs", () => {
  const a = "a1b2c3d4e5f6";
  const b = "z9y8x7w6v5u4";
  const c = "m3n4p5q6r7s8";
  const text = [
    `Check https://xmatrix.page/p/${a} and [Roadmap](https://xmatrix.page/p/roadmap-2026-${b}#%E6%A6%82%E8%A7%88)`,
    `duplicate https://xmatrix.sh/p/${a}#status`,
    `legacy https://xmatrix.sh/p/space-1/page-1 should not match`,
    `uuid https://xmatrix.page/p/11111111-2222-3333-4444-555555555555 should not match`,
    `flow https://xmatrix.page/f/release-${c}#doc:m1 should only match channel kind`,
  ].join("\n");
  assert.deepEqual(pageShortIdReferencesIn(text), [a, b]);
  assert.deepEqual(extractShareShortIds(text, "channel"), [c]);
});
