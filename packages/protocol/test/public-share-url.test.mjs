import assert from "node:assert/strict";
import test from "node:test";
import {
  canonicalPublicShareSegment,
  derivePublicSlugFromTitle,
  formatPublicShareSegment,
  isValidPublicShareId,
  normalizePublicSlug,
  parsePublicShareSegment,
  publicSharePath,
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

test("a slug that would produce a UUID still gives the reader a usable short link", () => {
  const id = "a1b2c3d4e5f6";
  const slug = "aaaaaaaa-bbbb-cccc-dddd";
  assert.equal(parsePublicShareSegment(`${slug}-${id}`), null);
  assert.equal(formatPublicShareSegment(id, slug), id);
  assert.equal(formatPublicShareSegment("z1b2c3d4e5f6", slug), "aaaaaaaa-bbbb-cccc-dddd-z1b2c3d4e5f6");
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
