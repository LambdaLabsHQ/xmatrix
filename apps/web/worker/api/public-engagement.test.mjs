import assert from "node:assert/strict";
import { test } from "node:test";
import { handlePublicEngagementRoute } from "./public-engagement.mjs";

test("handlePublicEngagementRoute proxies engagement routes without forwarding cookies and enforces method/size/target limits", async () => {
  const forwarded = [];
  const fetchImpl = async (url, init) => {
    forwarded.push({ url: String(url), method: init?.method, headers: new Headers(init?.headers), body: init?.body });
    return Response.json({ ok: true });
  };
  const env = { XMATRIX_HUB_ORIGIN: "https://hub.example.test" };

  // Method enforcement: action route rejects GET; summary route rejects POST
  const badGet = await handlePublicEngagementRoute(
    new Request("https://xmatrix.page/api/public/engagement/vote", { method: "GET" }),
    new URL("https://xmatrix.page/api/public/engagement/vote"),
    "vote",
    env,
    { fetch: fetchImpl },
  );
  assert.equal(badGet.status, 405);

  const badPost = await handlePublicEngagementRoute(
    new Request("https://xmatrix.page/api/public/engagement", { method: "POST" }),
    new URL("https://xmatrix.page/api/public/engagement"),
    null,
    env,
    { fetch: fetchImpl },
  );
  assert.equal(badPost.status, 405);

  // Oversized body rejected with 413
  const oversized = await handlePublicEngagementRoute(
    new Request("https://xmatrix.page/api/public/engagement/comments", {
      method: "POST",
      body: JSON.stringify({ kind: "p", publicId: "k8x4m2n9q7p2", body: "x".repeat(5000) }),
    }),
    new URL("https://xmatrix.page/api/public/engagement/comments"),
    "comments",
    env,
    { fetch: fetchImpl },
  );
  assert.equal(oversized.status, 413);

  // Invalid target rejected with 400
  const invalidTarget = await handlePublicEngagementRoute(
    new Request("https://xmatrix.page/api/public/engagement?kind=p&publicId=bad", { method: "GET" }),
    new URL("https://xmatrix.page/api/public/engagement?kind=p&publicId=bad"),
    null,
    env,
    { fetch: fetchImpl },
  );
  assert.equal(invalidTarget.status, 400);

  // Valid GET rewrites static query route to Hub path and strips cookies
  const getOk = await handlePublicEngagementRoute(
    new Request("https://xmatrix.page/api/public/engagement?kind=p&publicId=k8x4m2n9q7p2", {
      method: "GET",
      headers: { cookie: "better-auth.session_token=secret", "cf-connecting-ip": "203.0.113.7", "user-agent": "TestUA" },
    }),
    new URL("https://xmatrix.page/api/public/engagement?kind=p&publicId=k8x4m2n9q7p2"),
    null,
    env,
    { fetch: fetchImpl },
  );
  assert.equal(getOk.status, 200);
  assert.equal(forwarded[0].url, "https://hub.example.test/api/public/engagement/p/k8x4m2n9q7p2");
  assert.equal(forwarded[0].headers.get("cookie"), null);
  assert.equal(forwarded[0].headers.get("x-forwarded-for"), "203.0.113.7");

  // Valid POST strips cookies and forwards client IP + JSON body
  const postOk = await handlePublicEngagementRoute(
    new Request("https://xmatrix.page/api/public/engagement/react", {
      method: "POST",
      headers: { cookie: "better-auth.session_token=secret", "cf-connecting-ip": "203.0.113.7", "user-agent": "TestUA" },
      body: JSON.stringify({ kind: "p", publicId: "k8x4m2n9q7p2", reaction: "helpful" }),
    }),
    new URL("https://xmatrix.page/api/public/engagement/react"),
    "react",
    env,
    { fetch: fetchImpl },
  );
  assert.equal(postOk.status, 200);
  assert.equal(forwarded.length, 2);
  assert.equal(forwarded[1].url, "https://hub.example.test/api/public/engagement/p/k8x4m2n9q7p2/react");
  assert.equal(forwarded[1].headers.get("cookie"), null);
  assert.equal(forwarded[1].headers.get("x-forwarded-for"), "203.0.113.7");

  // Quoted passage comment forwards quote and sectionHash without cookies
  const commentBody = JSON.stringify({
    kind: "p",
    publicId: "k8x4m2n9q7p2",
    authorName: "Alice",
    body: "Great point!",
    quote: "highlighted passage",
    sectionHash: "#section:overview",
  });
  const commentOk = await handlePublicEngagementRoute(
    new Request("https://xmatrix.page/api/public/engagement/comments", {
      method: "POST",
      headers: { cookie: "better-auth.session_token=secret", "cf-connecting-ip": "203.0.113.7" },
      body: commentBody,
    }),
    new URL("https://xmatrix.page/api/public/engagement/comments"),
    "comments",
    env,
    { fetch: fetchImpl },
  );
  assert.equal(commentOk.status, 200);
  assert.equal(forwarded[2].url, "https://hub.example.test/api/public/engagement/p/k8x4m2n9q7p2/comments");
  assert.equal(forwarded[2].headers.get("cookie"), null);
  assert.deepEqual(JSON.parse(forwarded[2].body), JSON.parse(commentBody));
});
