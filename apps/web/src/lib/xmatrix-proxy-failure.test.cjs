const assert = require("node:assert/strict");
const test = require("node:test");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const { classifyProxyFailure, ProxySessionRefreshError } = require("./xmatrix-proxy-failure.ts");

test("a proxy timeout is not reported as an unavailable Hub", () => {
  const abort = new Error("The operation was aborted.");
  abort.name = "AbortError";
  const failure = classifyProxyFailure({ cause: abort, timedOut: true });
  assert.equal(failure.reason, "hub_timeout");
  assert.equal(failure.status, 504);
  assert.doesNotMatch(failure.error, /unavailable/i);
});

test("an aborted cause counts as a timeout even when the controller flag is missed", () => {
  const abort = new Error("aborted");
  abort.name = "TimeoutError";
  assert.equal(classifyProxyFailure({ cause: abort, timedOut: false }).reason, "hub_timeout");
});

test("a failed session refresh blames the session, not the Hub", () => {
  const failure = classifyProxyFailure({
    cause: new ProxySessionRefreshError(new Error("refresh rejected")),
    timedOut: false,
  });
  assert.equal(failure.reason, "session_refresh_failed");
  assert.match(failure.error, /session/i);
  assert.doesNotMatch(failure.error, /hub is unavailable/i);
});

test("a session refresh that times out still blames the session", () => {
  const failure = classifyProxyFailure({
    cause: new ProxySessionRefreshError(new Error("boom")),
    timedOut: true,
  });
  assert.equal(failure.reason, "session_refresh_failed");
});

test("only a genuine transport failure keeps the unavailable-Hub wording", () => {
  const failure = classifyProxyFailure({
    cause: new TypeError("Network connection lost."),
    timedOut: false,
  });
  assert.equal(failure.reason, "hub_unreachable");
  assert.equal(failure.status, 503);
  assert.equal(failure.error, "xMatrix hub is unavailable right now.");
});

test("only a dropped Hub connection is retryable", () => {
  assert.equal(classifyProxyFailure({ cause: new TypeError("fetch failed"), timedOut: false }).retryable, true);
  const abort = new Error("aborted");
  abort.name = "AbortError";
  assert.equal(classifyProxyFailure({ cause: abort, timedOut: true }).retryable, false);
  assert.equal(classifyProxyFailure({
    cause: new ProxySessionRefreshError(new Error("refresh rejected")),
    timedOut: false,
  }).retryable, false);
});

const { proxyXMatrixRequest } = require("../../worker/api/hub-proxy.mjs");
const input = { route: "/api/auth/me", method: "GET", skipAuthorization: true };

test("a dropped connection is classified by the Worker proxy", async () => {
  const response = await proxyXMatrixRequest(input, { fetch: async () => { throw new TypeError("fetch failed"); } });
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /unavailable/);
});

test("the Worker propagates caller abort to the Hub and cancels the late response stream", async () => {
  const controller = new AbortController();
  let cancelled = false;
  const response = await proxyXMatrixRequest({ ...input, signal: controller.signal }, {
    fetch: async (_url, init) => {
      controller.abort();
      assert.equal(init.signal.aborted, true);
      return new Response(new ReadableStream({ cancel() { cancelled = true; } }));
    },
  });
  assert.equal(response.status, 499);
  assert.equal(cancelled, true);
});

test("the Worker forwards null-body statuses without body headers", async () => {
  for (const status of [204, 205, 304]) {
    const response = await proxyXMatrixRequest(input, {
      fetch: async () => new Response(null, { status, headers: { "content-length": "0" } }),
    });
    assert.equal(response.status, status);
    assert.equal(response.body, null);
    assert.equal(response.headers.has("content-length"), false);
  }
});
