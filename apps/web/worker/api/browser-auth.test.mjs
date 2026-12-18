import assert from "node:assert/strict";
import test from "node:test";

import { handleWorkerApiRequest } from "../api-router.mjs";

const ENV = { XMATRIX_HUB_ORIGIN: "https://hub.example" };

test("browser-auth proxies OTP sign-in and get-session same-origin, preserving cookies, JWT, IP, and UA while stripping Authorization", async () => {
  const seen = [];
  const fetch = async (target, init) => {
    seen.push({ target: String(target), method: init.method, headers: new Headers(init.headers), body: init.body });
    const headers = new Headers({
      "content-type": "application/json",
      "set-auth-jwt": "jwt-123",
    });
    headers.append("set-cookie", "__Secure-better-auth.session_token=tok; Path=/; HttpOnly; Secure; SameSite=Lax; Domain=.xmatrix.page");
    headers.append("set-cookie", "__Secure-better-auth.session_data=dat; Path=/; HttpOnly; Secure; SameSite=Lax; Domain=.xmatrix.page");
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  };

  const postReq = new Request("https://xmatrix.page/api/xmatrix/browser-auth/sign-in/email-otp", {
    method: "POST",
    headers: {
      origin: "https://xmatrix.page",
      "content-type": "application/json",
      cookie: "prior=1",
      authorization: "Bearer should-not-forward",
      "user-agent": "MQQBrowser/20.9.0",
      "cf-connecting-ip": "203.0.113.10",
    },
    body: JSON.stringify({ email: "alice@example.com", otp: "123456" }),
  });
  const postRes = await handleWorkerApiRequest(postReq, new URL(postReq.url), ENV, {}, { fetch });
  assert.equal(postRes.status, 200);
  assert.equal(postRes.headers.get("set-auth-jwt"), "jwt-123");
  assert.equal(postRes.headers.get("cache-control"), "no-store");
  assert.equal(postRes.headers.getSetCookie().length, 2);
  assert.equal(seen[0].target, "https://hub.example/api/auth/sign-in/email-otp");
  assert.equal(seen[0].headers.get("origin"), "https://xmatrix.page");
  assert.equal(seen[0].headers.get("cookie"), "prior=1");
  assert.equal(seen[0].headers.get("user-agent"), "MQQBrowser/20.9.0");
  assert.equal(seen[0].headers.get("x-forwarded-for"), "203.0.113.10");
  assert.equal(seen[0].headers.get("authorization"), null);

  const getReq = new Request("https://xmatrix.page/api/xmatrix/browser-auth/oauth2/public-client?client_id=abc", {
    method: "GET",
    headers: { cookie: "__Secure-better-auth.session_token=tok" },
  });
  const getRes = await handleWorkerApiRequest(getReq, new URL(getReq.url), ENV, {}, { fetch });
  assert.equal(getRes.status, 200);
  assert.equal(seen[1].target, "https://hub.example/api/auth/oauth2/public-client?client_id=abc");
  assert.equal(seen[1].headers.get("cookie"), "__Secure-better-auth.session_token=tok");
});

test("browser-auth enforces allowlist, HTTP method, same-origin CSRF on POST, and body cap", async () => {
  const fetch = async () => {
    assert.fail("upstream Hub must not be called for rejected requests");
  };
  const call = (path, init = {}) => {
    const req = new Request(`https://xmatrix.page${path}`, init);
    return handleWorkerApiRequest(req, new URL(req.url), ENV, {}, { fetch });
  };

  assert.equal((await call("/api/xmatrix/browser-auth/callback/google")).status, 404);
  assert.equal((await call("/api/xmatrix/browser-auth/cli/login", { method: "POST", headers: { origin: "https://xmatrix.page" } })).status, 404);
  assert.equal((await call("/api/xmatrix/browser-auth/jwks")).status, 404);

  assert.equal((await call("/api/xmatrix/browser-auth/sign-in/email-otp", { method: "GET" })).status, 405);
  assert.equal((await call("/api/xmatrix/browser-auth/get-session", { method: "POST", headers: { origin: "https://xmatrix.page" } })).status, 405);
  assert.equal((await call("/api/xmatrix/browser-auth/sign-out", { method: "DELETE" })).status, 405);

  assert.equal((await call("/api/xmatrix/browser-auth/sign-in/email-otp", { method: "POST", body: "{}" })).status, 403);
  assert.equal((await call("/api/xmatrix/browser-auth/sign-in/email-otp", {
    method: "POST",
    headers: { origin: "https://evil.example" },
    body: "{}",
  })).status, 403);

  assert.equal((await call("/api/xmatrix/browser-auth/sign-in/email-otp", {
    method: "POST",
    headers: { origin: "https://xmatrix.page" },
    body: "x".repeat(65 * 1024),
  })).status, 413);
});
