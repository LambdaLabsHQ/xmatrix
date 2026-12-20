const assert = require("node:assert/strict");
const { test } = require("node:test");
const { installTypeScriptRequire } = require("../../components/dashboard/typescript-require.cjs");

installTypeScriptRequire();

const {
  buildAttributedShareUrl,
  buildPublicOgPreviewUrl,
  buildPublicSignupPath,
  buildXIntentUrl,
} = require("./public-share-x.ts");

test("buildAttributedShareUrl attaches X attribution params and preserves section hashes", () => {
  const url = buildAttributedShareUrl("https://xmatrix.page/p/roadmap-k8x4m2n9q7p2", {
    content: "quote",
    sectionHash: "section:architecture",
  });
  const parsed = new URL(url);
  assert.equal(parsed.pathname, "/p/roadmap-k8x4m2n9q7p2");
  assert.equal(parsed.searchParams.get("ref"), "x");
  assert.equal(parsed.searchParams.get("utm_source"), "x");
  assert.equal(parsed.searchParams.get("utm_medium"), "organic_social");
  assert.equal(parsed.searchParams.get("utm_content"), "quote");
  assert.equal(parsed.hash, "#section:architecture");
});

test("buildXIntentUrl formats quoted highlights and clamps long text under X's 280-char budget", () => {
  const intent = buildXIntentUrl({
    canonicalUrl: "https://xmatrix.page/p/guide-k8x4m2n9q7p2",
    title: "Living Docs with People and Agents",
    quote: "A".repeat(400),
    sectionHash: "#section:intro",
  });
  const parsed = new URL(intent);
  assert.equal(parsed.origin, "https://x.com");
  assert.equal(parsed.pathname, "/intent/tweet");
  const text = parsed.searchParams.get("text") ?? "";
  assert.ok([...text].length <= 256, `expected <= 256 chars, got ${[...text].length}`);
  assert.equal(text.startsWith("“"), true);
  const shared = new URL(parsed.searchParams.get("url") ?? "");
  assert.equal(shared.hash, "#section:intro");
  assert.equal(shared.searchParams.get("utm_content"), "quote");
});

test("buildPublicOgPreviewUrl and buildPublicSignupPath produce clean canonical targets", () => {
  assert.equal(
    buildPublicOgPreviewUrl("https://xmatrix.page/p/guide-k8x4m2n9q7p2", "page", "k8x4m2n9q7p2"),
    "https://xmatrix.page/og/p/k8x4m2n9q7p2.png",
  );
  assert.equal(
    buildPublicOgPreviewUrl("https://xmatrix.page/f/flow-a1b2c3d4e5f6", "channel", "a1b2c3d4e5f6"),
    "https://xmatrix.page/og/f/a1b2c3d4e5f6.png",
  );
  assert.equal(buildPublicOgPreviewUrl("https://xmatrix.page/p/a/b", "page", null), null);
  assert.equal(
    buildPublicSignupPath("page", "k8x4m2n9q7p2"),
    "/login?ref=public_page&utm_source=public_page&utm_medium=referral&utm_content=page_k8x4m2n9q7p2",
  );
});
