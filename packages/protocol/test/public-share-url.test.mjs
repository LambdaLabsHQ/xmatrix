import assert from "node:assert/strict";
import test from "node:test";
import {
  canonicalPublicShareSegment,
  derivePublicSlugFromTitle,
  extractShareShortIds,
  extractShareShortLinkMatches,
  formatPublicShareSegment,
  isValidPublicShareId,
  normalizePublicSlug,
  pageShortIdReferencesIn,
  parsePublicShareSegment,
  parseShareShortLink,
  publicSharePath,
  resolvePageBlockIdForHash,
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

test("unifiedSharePath omits title/slug for unpublished items and uses canonical segment when published", () => {
  const id = "k8x4m2n9q7p2";
  // Unpublished NEVER leaks title or previously saved custom slug.
  assert.equal(
    unifiedSharePath("page", { publicId: id, publicSlug: "secret-roadmap", title: "Confidential Plan", published: false }),
    `/p/${id}`,
  );
  assert.equal(
    unifiedSharePath("channel", { publicId: id, publicSlug: "launch", title: "Launch War Room" }),
    `/f/${id}`,
  );
  // Published respects custom slug, empty-string bare-ID lock, and Latin title derivation.
  assert.equal(
    unifiedSharePath("page", { publicId: id, publicSlug: null, title: "Roadmap 2026", published: true }),
    `/p/roadmap-2026-${id}`,
  );
  assert.equal(
    unifiedSharePath("page", { publicId: id, publicSlug: "", title: "Renamed Guide", published: true }),
    `/p/${id}`,
  );
  assert.equal(
    unifiedSharePath("channel", { publicId: id, publicSlug: "release-notes", title: "发布记录", published: true }),
    `/f/release-notes-${id}`,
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

test("parseShareShortLink parses single-segment /p/ and /f/ links with hashes and enforces allowedOrigins", () => {
  const id = "k8x4m2n9q7p2";
  assert.deepEqual(
    parseShareShortLink(`https://xmatrix.page/p/roadmap-${id}/?preview=1#section:2-%E6%A6%82%E8%A7%88`, {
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

test("extractShareShortIds enforces allowedOrigins, supports trailing slashes, queries, and CJK punctuation", () => {
  const a = "a1b2c3d4e5f6";
  const b = "z9y8x7w6v5u4";
  const c = "m3n4p5q6r7s8";
  const ext = "q1w2e3r4t5y6";
  const text = [
    `请看 https://xmatrix.page/p/${a}/?preview=1#status！后续正文`,
    `and [Roadmap](https://beta.xmatrix.page/p/roadmap-2026-${b}#%E6%A6%82%E8%A7%88)`,
    `external https://example.org/p/${ext} must not match`,
    `duplicate https://xmatrix.sh/p/${a}#status`,
    `legacy https://xmatrix.sh/p/space-1/page-1 should not match`,
    `relative legacy /p/${a}/legacy-page#intro should not match`,
    `uuid https://xmatrix.page/p/11111111-2222-3333-4444-555555555555 should not match`,
    `flow https://xmatrix.page/f/release-${c}#doc:m1 should only match channel kind`,
  ].join("\n");
  assert.deepEqual(pageShortIdReferencesIn(text), [a, b]);
  assert.deepEqual(extractShareShortIds(text, "channel"), [c]);
  const matches = extractShareShortLinkMatches(`请看 https://xmatrix.page/p/${a}#%E8%A7%84%E8%8C%83！后续`, "page");
  assert.equal(matches.length, 1);
  assert.equal(matches[0].raw, `https://xmatrix.page/p/${a}#%E8%A7%84%E8%8C%83`);
  assert.equal(matches[0].hash, "#%E8%A7%84%E8%8C%83");
  assert.deepEqual(extractShareShortLinkMatches(`/p/${a}/legacy-page#intro`, "page"), []);
});

test("resolvePageBlockIdForHash maps #section fragments to exact pageBlocks IDs across punctuation, depth, and links", () => {
  const doc = [
    "# Overview",
    "## Overview",
    "## Overview",
    "## API v2.0",
    "## 安装/配置",
    "#### Schedule",
    "## Schedule",
    "## [Docs](https://example.com) Guide",
    "## [Guide](https://example.org/start)",
    "## Guide",
    "## [指南](https://example.org/zh)",
    "## 指南",
  ].join("\n\n");
  assert.equal(resolvePageBlockIdForHash(doc, "section:overview"), "overview");
  assert.equal(resolvePageBlockIdForHash(doc, "section:overview~2"), "overview-1");
  assert.equal(resolvePageBlockIdForHash(doc, "section:overview~3"), "overview-2");
  assert.equal(resolvePageBlockIdForHash(doc, "section:api-v2-0"), "api-v20");
  assert.equal(resolvePageBlockIdForHash(doc, "section:安装-配置"), "安装配置");
  // Outline only indexes h1..h3, so `#section:schedule` targets `## Schedule` (`schedule-1`), not `#### Schedule`.
  assert.equal(resolvePageBlockIdForHash(doc, "section:schedule"), "schedule-1");
  // Direct block ID `#schedule` still targets `#### Schedule`.
  assert.equal(resolvePageBlockIdForHash(doc, "schedule"), "schedule");
  assert.equal(resolvePageBlockIdForHash(doc, "section:docs-guide"), "docshttpsexamplecom-guide");
  // Raw heading match beats stripped display-text match when a linked heading precedes a plain heading of the same word.
  assert.equal(resolvePageBlockIdForHash(doc, "section:guide"), "guide");
  assert.equal(resolvePageBlockIdForHash(doc, "section:guide-https-example-org-start"), "guidehttpsexampleorgstart");
  assert.equal(resolvePageBlockIdForHash(doc, "section:指南"), "指南");
  assert.equal(resolvePageBlockIdForHash(doc, "section:指南-https-example-org-zh"), "指南httpsexampleorgzh");
});

test("extractShareShortLinkMatches strips trailing prose punctuation linearly on 25k-punctuation inputs", () => {
  const dots = ".".repeat(25_000);
  const start = performance.now();
  const absMatches = extractShareShortLinkMatches(`https://xmatrix.page/p/abc123def456${dots}x`, "page");
  const relMatches = extractShareShortLinkMatches(`/p/abc123def456?q=${dots}x`, "page");
  const elapsedMs = performance.now() - start;
  assert.equal(absMatches.length, 0);
  assert.equal(relMatches.length, 1);
  assert.equal(relMatches[0]?.publicId, "abc123def456");
  assert.ok(elapsedMs < 300, `expected linear share link extraction, took ${elapsedMs.toFixed(1)}ms`);
});
