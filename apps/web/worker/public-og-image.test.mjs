import assert from "node:assert/strict";
import { test } from "node:test";
import {
  renderPublicOgPng,
  renderPublicOgSvg,
  tryHandlePublicOgImage,
  wrapOgText,
} from "./public-og-image.mjs";

test("wrapOgText wraps English on word boundaries and caps CJK titles cleanly", () => {
  const en = wrapOgText("Building interactive SEO documents with people and coding agents on xMatrix", 28, 3);
  assert.equal(en.length, 3);
  assert.equal(en[0].endsWith(" "), false);

  const zh = wrapOgText("面向独立开发者的实时文档协作与交互式公开页面分享架构深度实践指南", 28, 2);
  assert.equal(zh.length, 2);
  assert.equal(zh[1].endsWith("…"), true);
});

test("renderPublicOgSvg escapes XML metacharacters and renders editorial metadata", () => {
  const svg = renderPublicOgSvg({
    kind: "page",
    title: "Live <Docs> & Agents",
    summary: "Keep every decision current in one shared space.",
    spaceName: "Lambda & Co",
    authors: [{ kind: "user", label: "Daniel" }, { kind: "agent", label: "antigravity" }],
    updatedAt: "2026-12-20T09:00:00.000Z",
  });
  assert.match(svg, /Live &lt;Docs&gt; &amp; Agents/u);
  assert.match(svg, /Lambda &amp; Co/u);
  assert.match(svg, /LIVE PAGE/u);
  assert.match(svg, /Kept current by Daniel, antigravity/u);
});

test("renderPublicOgPng produces a valid 1200x630 PNG from local bundled Latin fonts", async () => {
  const png = await renderPublicOgPng(
    {
      kind: "page",
      title: "Interactive SEO on xMatrix",
      summary: "Share living documents on X with crisp previews.",
      spaceName: "xMatrix",
      authors: [{ kind: "user", label: "Daniel" }],
      updatedAt: "2026-12-20T09:00:00.000Z",
    },
    {
      fetchImpl: () => Promise.reject(new Error("network should not be called for pure Latin text")),
    },
  );
  assert.deepEqual(Array.from(png.slice(0, 8)), [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  assert.equal(view.getUint32(16), 1200);
  assert.equal(view.getUint32(20), 630);
});

test("tryHandlePublicOgImage renders PNG, revalidates cached PNG via HEAD 304, and fails closed on 404", async () => {
  const cachedResponses = new Map();
  const edgeCache = {
    match: async (req) => cachedResponses.get(req.url)?.clone(),
    put: async (req, res) => { cachedResponses.set(req.url, res.clone()); },
    delete: async (req) => cachedResponses.delete(req.url),
  };
  const pending = [];
  const ctx = { waitUntil: (p) => pending.push(p) };
  const env = {
    XMATRIX_HUB_ORIGIN: "https://hub.example.test",
    XMATRIX_WEB_BUILD_ID: "build-og-1",
  };
  let published = true;
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push(`${init?.method ?? "GET"} ${url}`);
    if (!published) return new Response(null, { status: 404 });
    if (init?.method === "HEAD") {
      return new Response(null, { status: 304, headers: { etag: '"p1-abc"' } });
    }
    return Response.json(
      {
        page: {
          title: "Open Architecture Guide",
          body: "# Open Architecture Guide\n\nA crisp public engineering write-up.",
          spaceName: "xMatrix",
          authors: [{ kind: "user", label: "Daniel" }],
          updatedAt: "2026-12-20T09:00:00.000Z",
        },
      },
      { headers: { etag: '"p1-abc"' } },
    );
  };

  const url = new URL("https://xmatrix.page/og/p/k8x4m2n9q7p2.png?v=1");
  const first = await tryHandlePublicOgImage(new Request(url), url, env, ctx, { edgeCache, fetchImpl });
  await Promise.all(pending.splice(0));
  assert.equal(first?.status, 200);
  assert.equal(first?.headers.get("content-type"), "image/png");
  assert.equal(first?.headers.get("etag"), '"og-p1-abc"');

  const second = await tryHandlePublicOgImage(new Request(url), url, env, ctx, { edgeCache, fetchImpl });
  assert.equal(second?.status, 200);
  assert.equal(second?.headers.get("content-type"), "image/png");
  assert.deepEqual(calls, [
    "GET https://hub.example.test/api/public/pages/k8x4m2n9q7p2",
    "HEAD https://hub.example.test/api/public/pages/k8x4m2n9q7p2",
  ]);

  published = false;
  const revoked = await tryHandlePublicOgImage(new Request(url), url, env, ctx, { edgeCache, fetchImpl });
  await Promise.all(pending.splice(0));
  assert.equal(revoked?.status, 404);
  assert.equal(cachedResponses.size, 0);
});
