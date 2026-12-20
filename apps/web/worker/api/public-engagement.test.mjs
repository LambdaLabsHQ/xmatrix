import assert from "node:assert/strict";
import { test } from "node:test";
import { tryHandlePublicEngagementRoute } from "./public-engagement.mjs";

test("tryHandlePublicEngagementRoute proxies engagement routes without forwarding cookies and enforces method/size limits", async () => {
  const forwarded = [];
  const fetchImpl = async (url, init) => {
    forwarded.push({ url: String(url), method: init?.method, headers: new Headers(init?.headers), body: init?.body });
    return Response.json({ ok: true });
  };
  const env = { XMATRIX_HUB_ORIGIN: "https://hub.example.test" };

  // Method enforcement
  const badGet = await tryHandlePublicEngagementRoute(
    new Request("https://xmatrix.page/api/public/engagement/p/k8x4m2n9q7p2/vote", { method: "GET" }),
    new URL("https://xmatrix.page/api/public/engagement/p/k8x4m2n9q7p2/vote"),
    env,
    { fetch: fetchImpl },
  );
  assert.equal(badGet?.status, 405);

  // Oversized body rejected with 413
  const oversized = await tryHandlePublicEngagementRoute(
    new Request("https://xmatrix.page/api/public/engagement/p/k8x4m2n9q7p2/comments", {
      method: "POST",
      body: JSON.stringify({ body: "x".repeat(5000) }),
    }),
    new URL("https://xmatrix.page/api/public/engagement/p/k8x4m2n9q7p2/comments"),
    env,
    { fetch: fetchImpl },
  );
  assert.equal(oversized?.status, 413);

  // Valid POST strips cookies and forwards client IP + JSON body
  const ok = await tryHandlePublicEngagementRoute(
    new Request("https://xmatrix.page/api/public/engagement/p/k8x4m2n9q7p2/react", {
      method: "POST",
      headers: { cookie: "better-auth.session_token=secret", "cf-connecting-ip": "203.0.113.7", "user-agent": "TestUA" },
      body: JSON.stringify({ reaction: "helpful" }),
    }),
    new URL("https://xmatrix.page/api/public/engagement/p/k8x4m2n9q7p2/react"),
    env,
    { fetch: fetchImpl },
  );
  assert.equal(ok?.status, 200);
  assert.equal(forwarded.length, 1);
  assert.equal(forwarded[0].url, "https://hub.example.test/api/public/engagement/p/k8x4m2n9q7p2/react");
  assert.equal(forwarded[0].headers.get("cookie"), null);
  assert.equal(forwarded[0].headers.get("x-forwarded-for"), "203.0.113.7");
});
