import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import {
  etagMatchesHeader,
  notifyPublicShareIndexNow,
  publicShareHeadResponse,
  publicShareHeaders,
} from "../src/public-share-http.ts";

test("etagMatchesHeader matches exact, weak, comma-separated, and wildcard tokens", () => {
  const etag = `"p1-0123456789abcdef01234567"`;
  assert.equal(etagMatchesHeader(etag, etag), true);
  assert.equal(etagMatchesHeader(`W/${etag}`, etag), true);
  assert.equal(etagMatchesHeader(`"other", ${etag}`, etag), true);
  assert.equal(etagMatchesHeader("*", etag), true);
  assert.equal(etagMatchesHeader(`"p1-ffffffffffffffffffffffff"`, etag), false);
  assert.equal(etagMatchesHeader(null, etag), false);
});

test("publicShareHeadResponse answers 304 on ETag match and 200 on mismatch with canonical segment and server-timing", () => {
  const etag = `"p1-0123456789abcdef01234567"`;
  const hit = publicShareHeadResponse(etag, {
    etag,
    canonicalSegment: "roadmap-1s84ff2bfjfv",
    startedAt: Date.now() - 5,
  });
  assert.equal(hit.status, 304);
  assert.equal(hit.headers.get("etag"), etag);
  assert.equal(hit.headers.get("x-xmatrix-canonical-segment"), "roadmap-1s84ff2bfjfv");
  assert.equal(hit.headers.get("cache-control"), "public, max-age=0, must-revalidate");
  assert.match(hit.headers.get("server-timing") ?? "", /^hub-head;dur=\d+$/u);

  const stale = publicShareHeadResponse(`"p1-old"`, {
    etag,
    canonicalSegment: "roadmap-1s84ff2bfjfv",
    startedAt: Date.now(),
  });
  assert.equal(stale.status, 200);
  assert.equal(stale.headers.get("etag"), etag);
});

test("publicShareHeaders omits empty canonicalSegment and records stage timing", () => {
  const headers = publicShareHeaders({
    etag: `"f1-aaaaaaaaaaaaaaaaaaaaaaaa"`,
    canonicalSegment: "",
    stage: "hub-read",
    startedAt: Date.now() - 12,
  });
  assert.equal(headers.etag, `"f1-aaaaaaaaaaaaaaaaaaaaaaaa"`);
  assert.equal("x-xmatrix-canonical-segment" in headers, false);
  assert.match(headers["server-timing"] ?? "", /^hub-read;dur=\d+$/u);
});

test("Hono app.get dispatches HEAD to the metadata-only branch without running the GET body loader", async () => {
  let getCalls = 0;
  let headCalls = 0;
  const app = new Hono();
  app.get("/api/public/pages/:publicId", (c) => {
    const startedAt = Date.now();
    if (c.req.method === "HEAD") {
      headCalls += 1;
      return publicShareHeadResponse(c.req.raw.headers.get("if-none-match"), {
        etag: `"p1-0123456789abcdef01234567"`,
        canonicalSegment: "1s84ff2bfjfv",
        startedAt,
      });
    }
    getCalls += 1;
    return c.json({ ok: true }, 200, publicShareHeaders({
      etag: `"p1-0123456789abcdef01234567"`,
      canonicalSegment: "1s84ff2bfjfv",
      stage: "hub-read",
      startedAt,
    }));
  });

  const headRes = await app.request("/api/public/pages/1s84ff2bfjfv", {
    method: "HEAD",
    headers: { "if-none-match": `"p1-0123456789abcdef01234567"` },
  });
  assert.equal(headRes.status, 304);
  assert.match(headRes.headers.get("server-timing") ?? "", /^hub-head;dur=\d+$/u);
  assert.equal(headCalls, 1);
  assert.equal(getCalls, 0);

  const getRes = await app.request("/api/public/pages/1s84ff2bfjfv", { method: "GET" });
  assert.equal(getRes.status, 200);
  assert.match(getRes.headers.get("server-timing") ?? "", /^hub-read;dur=\d+$/u);
  assert.equal(getCalls, 1);
});

test("notifyPublicShareIndexNow posts canonical public URL on production and skips non-production origins", async () => {
  const requests = [];
  const fetchImpl = async (url, init) => {
    requests.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
    return new Response(null, { status: 200 });
  };
  assert.equal(
    await notifyPublicShareIndexNow({
      siteOrigin: "https://beta.xmatrix.page",
      canonicalPath: "/p/roadmap-1s84ff2bfjfv",
      fetchImpl,
    }),
    false,
  );
  assert.equal(requests.length, 0);

  assert.equal(
    await notifyPublicShareIndexNow({
      siteOrigin: "https://xmatrix.page",
      canonicalPath: "/p/roadmap-1s84ff2bfjfv",
      fetchImpl,
    }),
    true,
  );
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, "https://api.indexnow.org/indexnow");
  assert.equal(requests[0].body.host, "xmatrix.page");
  assert.deepEqual(requests[0].body.urlList, ["https://xmatrix.page/p/roadmap-1s84ff2bfjfv"]);
});
