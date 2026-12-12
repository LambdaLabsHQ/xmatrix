import assert from "node:assert/strict";

import { test } from "node:test";
import { Hono } from "hono";

import * as gate from "../src/client-compatibility-gate.ts";

function appWithProtectedRoute(calls, env = {}) {
  const app = new Hono();
  gate.registerClientCompatibilityGate(app);
  app.get("/api/channels", (context) => {
    calls.push("route");
    return context.json({ reached: true });
  });
  return { app, env };
}

test("old and unidentified bearer clients are rejected before route work", async () => {
  for (const headers of [
    { authorization: "Bearer token" },
    {
      authorization: "Bearer token",
      "x-xmatrix-client-component": "cli",
      "x-xmatrix-client-version": "0.15.52",
      "x-xmatrix-client-protocol": "1",
    },
  ]) {
    const calls = [];
    const { app, env } = appWithProtectedRoute(calls);
    const response = await app.request("https://hub.test/api/channels", { headers }, env);
    assert.equal(response.status, 426);
    assert.deepEqual(calls, []);
    const body = await response.json();
    assert.equal(body.code, "client_upgrade_required");
    assert.equal(body.retryable, false);
  }
});

test("compatible clients pass and auth recovery stays reachable", async () => {
  const calls = [];
  const { app, env } = appWithProtectedRoute(calls);
  const response = await app.request("https://hub.test/api/channels", {
    headers: {
      authorization: "Bearer token",
      "x-xmatrix-client-component": "cli",
      "x-xmatrix-client-version": "0.16.698",
      "x-xmatrix-client-protocol": "2",
    },
  }, env);
  assert.equal(response.status, 200);
  assert.deepEqual(calls, ["route"]);
  assert.equal(gate.clientCompatibilityRequired(new Request(
    "https://hub.test/api/auth/cli/device/start",
    { headers: { authorization: "Bearer token" } },
  )), false);
});

test("the explicit legacy lane admits only wholly unidentified requests", async () => {
  const calls = [];
  const { app, env } = appWithProtectedRoute(calls, {
    CLIENT_COMPATIBILITY_LEGACY_ADMISSION_ENABLED: "true",
  });
  const admitted = await app.request("https://hub.test/api/channels", {
    headers: { authorization: "Bearer token" },
  }, env);
  assert.equal(admitted.status, 200);
  assert.deepEqual(calls, ["route"]);

  const rejected = await app.request("https://hub.test/api/channels", {
    headers: {
      authorization: "Bearer token",
      "x-xmatrix-client-component": "daemon",
    },
  }, env);
  assert.equal(rejected.status, 426);
  assert.deepEqual(calls, ["route"]);
});

test("every socket domain requires compatibility before a Runtime Durable Object lookup", async () => {
  for (const path of [
    "/ws/humans",
    "/ws/agent-instances",
    "/ws/machine-daemons",
    "/ws/relay-v2-runtime",
  ]) {
    assert.equal(gate.clientCompatibilityRequired(new Request(
      `https://hub.test${path}`,
      { headers: { upgrade: "websocket" } },
    )), true, path);
  }

  const browserUrl = new URL("https://hub.test/ws/humans");
  browserUrl.searchParams.set("x-xmatrix-client-component", "app");
  browserUrl.searchParams.set("x-xmatrix-client-version", "5.0.2");
  browserUrl.searchParams.set("x-xmatrix-client-protocol", "2");
  assert.equal(
    gate.clientCompatibilityDecisionForRequest(new Request(browserUrl)).compatible,
    true,
  );
});

test("an outdated declared client is refused a session before auth work", async () => {
  for (const path of ["/api/auth/cli/exchange-session", "/api/auth/refresh"]) {
    const calls = [];
    const app = new Hono();
    gate.registerClientCompatibilityGate(app);
    app.post(path, (context) => {
      calls.push("route");
      return context.json({ reached: true });
    });
    const post = (headers) => app.request(`https://hub.test${path}`, { method: "POST", headers }, {});

    const outdated = await post({
      authorization: "Bearer token",
      "x-xmatrix-client-component": "daemon",
      "x-xmatrix-client-version": "0.16.666",
      "x-xmatrix-client-protocol": "2",
    });
    assert.equal(outdated.status, 426, path);
    assert.equal((await outdated.json()).code, "client_upgrade_required");
    assert.deepEqual(calls, [], path);

    // Browsers and the web proxy declare no identity and are never gated here.
    assert.equal((await post({ authorization: "Bearer token" })).status, 200, path);
    assert.equal((await post({
      "x-xmatrix-client-component": "daemon",
      "x-xmatrix-client-version": "0.16.698",
      "x-xmatrix-client-protocol": "2",
    })).status, 200, path);
    assert.deepEqual(calls, ["route", "route"], path);
  }
});

test("Hub enforces desktop minimum versions per channel while keeping mobile shells compatible", async () => {
  const calls = [];
  const { app, env } = appWithProtectedRoute(calls);
  const requestApp = (version, platform) => app.request("https://hub.test/api/channels", {
    headers: {
      authorization: "Bearer token",
      "x-xmatrix-client-component": "app",
      "x-xmatrix-client-version": version,
      "x-xmatrix-client-protocol": "2",
      "x-xmatrix-client-platform": platform,
    },
  }, env);

  for (const [version, expectedMin] of [
    ["5.1.4", "5.1.5"],
    ["5.1.6-beta.5", "5.1.6-beta.6"],
  ]) {
    const response = await requestApp(version, "darwin");
    assert.equal(response.status, 426, version);
    const body = await response.json();
    assert.equal(body.code, "client_upgrade_required");
    assert.equal(body.minimumVersion, expectedMin);
  }
  assert.deepEqual(calls, []);

  for (const [version, platform] of [
    ["5.1.5", "darwin"],
    ["5.1.6-beta.6", "darwin"],
    ["5.0.2", "ios"],
  ]) {
    const response = await requestApp(version, platform);
    assert.equal(response.status, 200, `${platform} ${version}`);
  }
  assert.equal(calls.length, 3);
});
