import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";

import { resolveAuthCookieDomain } from "../src/auth-cookie-domain.ts";
import { registerDirectReadCors } from "../src/direct-read-cors.ts";
import { authCorsOrigin, hubOrigin } from "../src/index-shared.ts";

const env = {
  APP_URL: "https://xmatrix.sh",
  APP_BETA_URL: "https://beta.xmatrix.sh",
  HUB_URL: "https://xmatrix-hub.xmatrix.sh",
  AUTH_COOKIE_DOMAIN: ".xmatrix.sh",
};
// Origins a hostile page can send: lookalike hosts, another scheme or port, a sibling subdomain.
const strangers = [
  "https://beta.xmatrix.sh.evil.example",
  "https://evilbeta.xmatrix.sh",
  "http://beta.xmatrix.sh",
  "https://beta.xmatrix.sh:8443",
  "https://preview.xmatrix.sh",
  "null",
];

const fromOrigin = (origin, init = {}) =>
  new Request("https://xmatrix-hub.xmatrix.sh/api/auth/get-session", { ...init, headers: { origin, ...init.headers } });

test("hubOrigin prefers configured HUB_URL over an auth-domain request host", () => {
  const authRequest = new Request("https://auth.xmatrix.page/api/app-sign-in/token");
  assert.equal(hubOrigin(authRequest, { HUB_URL: "https://xmatrix-hub.xmatrix.sh/" }), "https://xmatrix-hub.xmatrix.sh");
  assert.equal(hubOrigin(authRequest, {}), "https://auth.xmatrix.page");
  assert.equal(hubOrigin(authRequest), "https://auth.xmatrix.page");
});

test("the credentialed auth gate answers the stable and beta Web exactly, and nothing else", () => {
  assert.equal(authCorsOrigin(fromOrigin("https://xmatrix.sh"), env), "https://xmatrix.sh");
  assert.equal(authCorsOrigin(fromOrigin("https://beta.xmatrix.sh"), env), "https://beta.xmatrix.sh");
  for (const origin of strangers) assert.equal(authCorsOrigin(fromOrigin(origin), env), null, origin);
  // A deployment without a beta Web keeps its single origin.
  assert.equal(authCorsOrigin(fromOrigin("https://beta.xmatrix.sh"), { ...env, APP_BETA_URL: undefined }), null);
});

test("direct reads answer the beta Web's preflight with its own origin, and no stranger's", async () => {
  const app = new Hono();
  registerDirectReadCors(app);
  const preflight = (origin) => app.request("/api/channels/channel-1/history", {
    method: "OPTIONS",
    headers: { origin, "access-control-request-method": "GET" },
  }, env);
  const beta = await preflight("https://beta.xmatrix.sh");
  assert.equal(beta.status, 204);
  assert.equal(beta.headers.get("access-control-allow-origin"), "https://beta.xmatrix.sh");
  assert.equal(beta.headers.get("access-control-allow-credentials"), null, "direct reads never carry cookies");
  for (const origin of strangers) {
    assert.equal((await preflight(origin)).headers.get("access-control-allow-origin"), null, origin);
  }
});

test("the beta Web shares the session only from inside the cookie domain", () => {
  assert.equal(resolveAuthCookieDomain(env), ".xmatrix.sh");
  for (const APP_BETA_URL of ["https://beta.xmatrix.example", "http://beta.xmatrix.sh"]) {
    assert.throws(() => resolveAuthCookieDomain({ ...env, APP_BETA_URL }), /APP_BETA_URL must be an HTTPS origin inside/u);
  }
});

test("the Web uploads a file's bytes straight, with its checksum, and only into an intent's scope", async () => {
  const app = new Hono();
  registerDirectReadCors(app);
  const preflight = (path, method = "PUT") => app.request(path, {
    method: "OPTIONS",
    headers: { origin: "https://xmatrix.sh", "access-control-request-method": method },
  }, env);
  const upload = await preflight("/api/relay-v2/private-r2/uploads/intent-1/scope/space%3Aspace-1");
  assert.equal(upload.status, 204);
  assert.equal(upload.headers.get("access-control-allow-origin"), "https://xmatrix.sh");
  assert.equal(upload.headers.get("access-control-allow-methods"), "PUT");
  assert.match(upload.headers.get("access-control-allow-headers"), /x-xmatrix-content-sha256/u);
  const multipartPart = await preflight("/api/relay-v2/private-r2/uploads/intent-1/multipart/parts/1/scope/space%3Aspace-1");
  assert.equal(multipartPart.status, 204);
  assert.equal(multipartPart.headers.get("access-control-allow-origin"), "https://xmatrix.sh");
  assert.equal(multipartPart.headers.get("access-control-allow-methods"), "PUT");
  assert.match(multipartPart.headers.get("access-control-allow-headers"), /x-xmatrix-content-sha256/u);
  for (const path of [
    "/api/relay-v2/private-r2/uploads/intent-1",
    "/api/relay-v2/private-r2/uploads/intent-1/staging/scope/s",
    "/api/relay-v2/private-r2/uploads/intent-1/multipart/parts/0/scope/s",
    "/api/relay-v2/private-r2/uploads/intent-1/multipart/parts/abc/scope/s",
  ]) {
    assert.equal((await preflight(path)).headers.get("access-control-allow-origin"), null, path);
  }
  assert.equal((await preflight("/api/relay-v2/private-r2/uploads/intent-1/scope/s", "POST"))
    .headers.get("access-control-allow-origin"), null);
  assert.equal((await preflight("/api/relay-v2/private-r2/uploads/intent-1/multipart/parts/1/scope/s", "POST"))
    .headers.get("access-control-allow-origin"), null);
});

function makeDirectCorsPreflight() {
  const app = new Hono();
  registerDirectReadCors(app);
  return (path, method, origin = "https://xmatrix.sh") => app.request(path, {
    method: "OPTIONS",
    headers: { origin, "access-control-request-method": method },
  }, env);
}

test("private connector result single and batch direct reads answer app origins only with matching methods", async () => {
  const preflight = makeDirectCorsPreflight();
  const single = await preflight("/api/channels/ch-1/messages/msg-1/connector-result", "GET", "https://beta.xmatrix.sh");
  assert.equal(single.status, 204);
  assert.equal(single.headers.get("access-control-allow-origin"), "https://beta.xmatrix.sh");
  assert.equal(single.headers.get("access-control-allow-credentials"), null);
  const batch = await preflight("/api/channels/ch-1/connector-results/query", "POST", "https://xmatrix.sh");
  assert.equal(batch.status, 204);
  assert.equal(batch.headers.get("access-control-allow-origin"), "https://xmatrix.sh");
  assert.equal(batch.headers.get("access-control-allow-methods"), "POST");
  assert.equal(batch.headers.get("access-control-allow-credentials"), null);
  assert.equal((await preflight("/api/channels/ch-1/connector-results/query", "GET")).headers.get("access-control-allow-origin"), null);
  for (const origin of strangers) {
    assert.equal((await preflight("/api/channels/ch-1/connector-results/query", "POST", origin)).headers.get("access-control-allow-origin"), null, origin);
  }
});

test("channel block Yjs ticket direct POST answers app origins only", async () => {
  const preflight = makeDirectCorsPreflight();
  for (const origin of ["https://xmatrix.sh", "https://beta.xmatrix.sh"]) {
    const res = await preflight("/api/channels/ch-1/blocks/blk-1/yjs", "POST", origin);
    assert.equal(res.status, 204);
    assert.equal(res.headers.get("access-control-allow-origin"), origin);
    assert.equal(res.headers.get("access-control-allow-methods"), "POST");
    assert.equal(res.headers.get("access-control-allow-credentials"), null);
  }
  assert.equal((await preflight("/api/channels/ch-1/blocks/blk-1/yjs", "GET")).headers.get("access-control-allow-origin"), null);
  for (const origin of strangers) {
    assert.equal((await preflight("/api/channels/ch-1/blocks/blk-1/yjs", "POST", origin)).headers.get("access-control-allow-origin"), null, origin);
  }
});

test("channel message direct PATCH answers app origins only for instant collaborative edit wake-up", async () => {
  const preflight = makeDirectCorsPreflight();
  for (const origin of ["https://xmatrix.sh", "https://beta.xmatrix.sh"]) {
    const res = await preflight("/api/channels/ch-1/messages/msg-1", "PATCH", origin);
    assert.equal(res.status, 204);
    assert.equal(res.headers.get("access-control-allow-origin"), origin);
    assert.equal(res.headers.get("access-control-allow-methods"), "PATCH");
    assert.equal(res.headers.get("access-control-allow-credentials"), null);
  }
  assert.equal((await preflight("/api/channels/ch-1/messages/msg-1", "DELETE")).headers.get("access-control-allow-origin"), null);
  for (const origin of strangers) {
    assert.equal((await preflight("/api/channels/ch-1/messages/msg-1", "PATCH", origin)).headers.get("access-control-allow-origin"), null, origin);
  }
});

test("Codex Voice direct routes answer app origins only with matching methods", async () => {
  const preflight = makeDirectCorsPreflight();
  const routes = [
    ["/api/me/codex-voice", "GET", "GET, PUT"],
    ["/api/me/codex-voice", "PUT", "GET, PUT"],
    ["/api/spaces/sp-1/voice/codex/status", "GET", "GET"],
    ["/api/spaces/sp-1/voice/codex/actions", "POST", "POST"],
    ["/api/spaces/sp-1/voice/codex/actions/voice:1", "GET", "GET"],
  ];
  for (const [path, method, expectedMethods] of routes) {
    const ok = await preflight(path, method, "https://beta.xmatrix.sh");
    assert.equal(ok.status, 204, `${method} ${path}`);
    assert.equal(ok.headers.get("access-control-allow-origin"), "https://beta.xmatrix.sh");
    assert.equal(ok.headers.get("access-control-allow-methods"), expectedMethods);
    assert.equal((await preflight(path, method, strangers[0])).headers.get("access-control-allow-origin"), null);
  }
  assert.equal((await preflight("/api/spaces/sp-1/voice/codex/status", "POST")).headers.get("access-control-allow-origin"), null);
});

test("the app can read settings, machine history and placements without enabling related writes", async () => {
  const preflight = makeDirectCorsPreflight();
  for (const path of [
    "/api/channels/c/settings-cards/m", "/api/machines/m/resource-history", "/api/spaces/s/containers/c/blocks",
  ]) {
    const response = await preflight(path, "GET");
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("access-control-allow-methods"), "GET");
    assert.equal(response.headers.get("access-control-allow-credentials"), null);
    assert.equal((await preflight(path, "PUT")).headers.get("access-control-allow-origin"), null);
    assert.equal((await preflight(path, "GET", strangers[0])).headers.get("access-control-allow-origin"), null);
  }
});
