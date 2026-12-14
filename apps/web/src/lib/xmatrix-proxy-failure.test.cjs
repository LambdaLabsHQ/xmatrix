const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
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

test("every proxy catch classifies instead of hard-coding one message", () => {
  for (const relativePath of ["xmatrix-proxy.ts", "relay-v2/message-attachment-upload-proxy.ts"]) {
    const source = readFileSync(join(__dirname, relativePath), "utf8");
    assert.match(source, /classifyProxyFailure\(\{ cause, timedOut: controller\.signal\.aborted \}\)/, relativePath);
    assert.match(source, /logProxyFailure\(/, relativePath);
    assert.doesNotMatch(source, /"xMatrix hub is unavailable right now\."/, relativePath);
  }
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

test("xmatrix-proxy propagates caller abort signal into auth refresh, Hub fetch, and stream cancel", () => {
  const proxySource = readFileSync(join(__dirname, "xmatrix-proxy.ts"), "utf8");
  const nativeSessionSource = readFileSync(join(__dirname, "native-session.ts"), "utf8");
  assert.match(proxySource, /AbortSignal\.any\(\[controller\.signal, input\.signal\]\)/);
  assert.match(proxySource, /getProxyAuthorization\(input\.authorization, fetchSignal\)/);
  assert.match(proxySource, /if \(input\.signal\?\.aborted && !controller\.signal\.aborted\)/);
  assert.match(proxySource, /response\.body\?\.cancel\(\)/);
  assert.match(nativeSessionSource, /postRefreshToken\(HUB_ROUTES\.refresh, refreshToken, signal\)/);
});

test("xmatrix-proxy passes null body for null-body HTTP statuses (204/205/304)", () => {
  const proxySource = readFileSync(join(__dirname, "xmatrix-proxy.ts"), "utf8");
  assert.match(proxySource, /response\.status === 204 \|\| response\.status === 205 \|\| response\.status === 304/);
  assert.match(proxySource, /const body = isNullBodyStatus\s*\?\s*null/m);
  assert.match(proxySource, /if \(isNullBodyStatus\) continue;/);
});
