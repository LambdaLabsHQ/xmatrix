const assert = require("node:assert/strict");
const test = require("node:test");
const { installTypeScriptRequire } = require("../../components/dashboard/typescript-require.cjs");

installTypeScriptRequire();
const { loadPublicChannelById, loadPublicPage, loadPublicPageById } = require("./public-page-load.ts");
const {
  buildPublicPageJsonLd,
  buildPublicPageMetadata,
  publicPageCanonicalPath,
  publicPageOgImage,
  requestHost,
} = require("./public-page.ts");

test("loadPublicPage uses cache no-store instead of Next incremental revalidation", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return Response.json({ page: { pageId: "p-1" }, present: [] });
  };
  try {
    const loaded = await loadPublicPage("s/1", "p 1");
    assert.deepEqual(loaded, { page: { pageId: "p-1" }, present: [] });
    assert.equal(calls.length, 1);
    assert.match(String(calls[0].url), /\/api\/public\/spaces\/s%2F1\/pages\/p%201$/u);
    assert.equal(calls[0].init?.cache, "no-store");
    assert.equal(calls[0].init?.next, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("loadPublicPageById and loadPublicChannelById fetch short-ID Hub endpoints", async () => {
  const originalFetch = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    return Response.json({ page: { pageId: "p-1", publicId: "k8x4m2n9q7p2" }, present: [] });
  };
  try {
    await loadPublicPageById("k8x4m2n9q7p2");
    await loadPublicChannelById("k8x4m2n9q7p2");
    assert.match(urls[0], /\/api\/public\/pages\/k8x4m2n9q7p2$/u);
    assert.match(urls[1], /\/api\/public\/channels\/k8x4m2n9q7p2$/u);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("loadPublicPage returns null on 404 and throws on server failure", async () => {
  const originalFetch = globalThis.fetch;
  let status = 404;
  globalThis.fetch = async () => new Response(null, { status });
  try {
    assert.equal(await loadPublicPage("s-1", "missing"), null);
    status = 502;
    await assert.rejects(() => loadPublicPage("s-1", "broken"), /public page unavailable \(502\)/u);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("buildPublicPageMetadata and JSON-LD emit canonical short URLs, OG cards, and escaped script data", () => {
  const zhPage = {
    spaceId: "s-1",
    spaceName: "Lambda Labs",
    pageId: "p-1",
    publicId: "k8x4m2n9q7p2",
    publicSlug: "delaware-llc-2026",
    title: "2026 美国公司注册指南 </script>",
    summary: "面向独立开发者的美国特拉华州 LLC 注册与合规实操指南。",
    body: "# 2026 美国公司注册指南\n\n一份面向独立开发者的教程。\n\n![cover](xmatrix:page-media/abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789.png)\n",
    headRevision: 2,
    publishedAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-10T08:00:00.000Z",
    authors: [{ kind: "agent", label: "antigravity" }],
    children: [],
    openToJoin: false,
  };
  assert.equal(publicPageCanonicalPath(zhPage, "page"), "/p/delaware-llc-2026-k8x4m2n9q7p2");
  const meta = buildPublicPageMetadata(zhPage, "page");
  assert.match(String(meta.alternates?.canonical), /\/p\/delaware-llc-2026-k8x4m2n9q7p2$/u);
  assert.equal(meta.description, zhPage.summary);
  assert.equal(meta.openGraph?.locale, "zh_CN");
  assert.equal(meta.openGraph?.publishedTime, "2026-12-01T08:00:00.000Z");
  assert.equal(meta.twitter?.card, "summary_large_image");
  assert.equal(meta.twitter?.site, "@xMatrix_hq");
  assert.equal(meta.twitter?.imageAlt, "cover");
  const ogImg = publicPageOgImage(zhPage, "page");
  assert.match(ogImg.url, /\/api\/public\/pages\/k8x4m2n9q7p2\/media\/[0-9a-f]{64}\.png$/u);

  const jsonLd = buildPublicPageJsonLd(zhPage, "page");
  assert.equal(jsonLd.includes("</script>"), false);
  const parsed = JSON.parse(jsonLd);
  assert.equal(parsed["@type"], "Article");
  assert.equal(parsed.inLanguage, "zh-CN");
  assert.equal(parsed.datePublished, "2026-12-01T08:00:00.000Z");
  assert.equal(parsed.dateModified, "2026-12-10T08:00:00.000Z");
  assert.equal(parsed.author[0].name, "antigravity");

  // Text-only or video-only pages with a `publicId` use the dynamic 1200x630 PNG OG card.
  const dynamicOgImg = publicPageOgImage({
    ...zhPage,
    body: "# Plain\n\nNo images here.\n![clip](xmatrix:page-media/abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789.mp4)",
  }, "page");
  assert.match(dynamicOgImg.url, /\/og\/p\/k8x4m2n9q7p2\.png\?v=2-/u);
  assert.equal(dynamicOgImg.width, 1200);
  assert.equal(dynamicOgImg.height, 630);
  assert.equal(dynamicOgImg.type, "image/png");

  // Public Flows never point `xmatrix:page-media/` to the Pages media route (falls back to dynamic Flow OG PNG).
  const flowOgImg = publicPageOgImage(zhPage, "channel");
  assert.match(flowOgImg.url, /\/og\/f\/k8x4m2n9q7p2\.png\?v=2-/u);

  // Legacy pages without a `publicId` keep the static 1200x630 brand share card fallback.
  const legacyFallbackImg = publicPageOgImage({
    ...zhPage,
    publicId: null,
    body: "# Plain\n\nNo images here.",
  }, "page");
  assert.match(legacyFallbackImg.url, /\/brand\/xmatrix-share-card\.jpg$/u);
  assert.equal(legacyFallbackImg.width, 1200);
  assert.equal(legacyFallbackImg.height, 630);

  const faqJsonLd = JSON.parse(buildPublicPageJsonLd({
    ...zhPage,
    body: "# FAQ Guide\n\nIntro.\n\n```xmatrix-faq\nQ: What is xMatrix?\nA: A shared live workspace for people and coding agents.\n```\n",
  }, "page"));
  assert.equal(Array.isArray(faqJsonLd["@graph"]), true);
  assert.equal(faqJsonLd["@graph"][0]["@type"], "Article");
  assert.equal(faqJsonLd["@graph"][1]["@type"], "FAQPage");
  assert.equal(faqJsonLd["@graph"][1].mainEntity[0].name, "What is xMatrix?");
});

test("requestHost prefers first x-forwarded-host value", () => {
  assert.equal(
    requestHost(new Headers({ "x-forwarded-host": "XMatrix.Page, proxy.local", host: "xmatrix.sh" })),
    "xmatrix.page",
  );
  assert.equal(requestHost(new Headers({ host: "XMatrix.SH" })), "xmatrix.sh");
});

test("public page Open in App preserves hashes and read-only outline resolves duplicate and Unicode anchors", () => {
  const {
    appendHashToHref,
    resolvePublicDocumentHashTarget,
    safeOpenInAppHref,
  } = require("../../app/(en)/p/[spaceId]/[pageId]/public-page-outline.tsx");

  assert.equal(safeOpenInAppHref("/app/s-1/pages?page=p-1"), "/app/s-1/pages?page=p-1");
  assert.equal(safeOpenInAppHref("https://xmatrix.sh/app/s-1/pages?page=p-1"), "https://xmatrix.sh/app/s-1/pages?page=p-1");
  assert.equal(safeOpenInAppHref("/app/s-1/pages?q=a'b&x=1#s\"<t>"), "/app/s-1/pages?q=a%27b&x=1#s%22%3Ct%3E");
  assert.equal(safeOpenInAppHref("/app/s-1/pages?q=a%27b&x=1#s%22%3Ct%3E"), "/app/s-1/pages?q=a%27b&x=1#s%22%3Ct%3E");
  assert.equal(safeOpenInAppHref("javascript:alert(1)"), "/app");
  assert.equal(safeOpenInAppHref("data:text/html,<script>alert(1)</script>"), "/app");
  assert.equal(safeOpenInAppHref("//evil.example/app"), "/app");
  assert.equal(safeOpenInAppHref("/\\evil.example/app"), "/app");
  assert.equal(appendHashToHref("javascript:alert(1)", "#section:overview"), "/app#section:overview");

  assert.equal(
    appendHashToHref("https://xmatrix.sh/app/s-1/pages?page=p-1", "#section:overview~2"),
    "https://xmatrix.sh/app/s-1/pages?page=p-1#section:overview~2",
  );
  assert.equal(
    appendHashToHref("https://xmatrix.sh/app/s-1/channels/c-1", "#doc:m42:h0"),
    "https://xmatrix.sh/app/s-1/channels/c-1#doc:m42:h0",
  );
  assert.equal(
    appendHashToHref("https://xmatrix.sh/app/s-1/pages?page=p-1", ""),
    "https://xmatrix.sh/app/s-1/pages?page=p-1",
  );

  const body = [
    "# Overview",
    "## Overview",
    "## 已确认的交互规范",
    "## Overview",
    "## [Docs](https://example.com) Guide",
    "#### Schedule",
    "## Schedule",
  ].join("\n\n");
  const headings = [
    { id: "title", text: "Overview", level: 1 },
    { id: "h1", text: "Overview", level: 2 },
    { id: "h2", text: "已确认的交互规范", level: 2 },
    { id: "h3", text: "Overview", level: 2 },
    { id: "h4", text: "Docs Guide", level: 2 },
    { id: "h5", text: "Schedule", level: 4 },
    { id: "h6", text: "Schedule", level: 2 },
  ];
  assert.equal(resolvePublicDocumentHashTarget(headings, "#section:overview", body)?.id, "title");
  assert.equal(resolvePublicDocumentHashTarget(headings, "#section:overview~2", body)?.id, "h1");
  assert.equal(resolvePublicDocumentHashTarget(headings, "#section:overview~3", body)?.id, "h3");
  assert.equal(resolvePublicDocumentHashTarget(headings, "#overview-1", body)?.id, "h1");
  assert.equal(resolvePublicDocumentHashTarget(headings, "#overview-2", body)?.id, "h3");
  assert.equal(resolvePublicDocumentHashTarget(headings, "#section:docs-guide", body)?.id, "h4");
  assert.equal(resolvePublicDocumentHashTarget(headings, "#section:schedule", body)?.id, "h6");
  assert.equal(
    resolvePublicDocumentHashTarget(headings, "#%E5%B7%B2%E7%A1%AE%E8%AE%A4%E7%9A%84%E4%BA%A4%E4%BA%92%E8%A7%84%E8%8C%83", body)?.id,
    "h2",
  );
  assert.equal(resolvePublicDocumentHashTarget(headings, "#doc:m42", body), null);
});
