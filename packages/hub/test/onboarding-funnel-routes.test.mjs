import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { registerOnboardingFunnelRoutes } from "../src/index-routes-onboarding-funnel.ts";

const OWNER_TOKEN = "onboarding-funnel-unit-token";

function createOnboardingApp() {
  const app = new Hono();
  registerOnboardingFunnelRoutes(app);
  const written = [];
  const env = {
    XMATRIX_SENTRY_RELEASE: "xmatrix-v5.1.33-beta.6",
    XMATRIX_MOCK_AUTH_TOKEN: OWNER_TOKEN,
    XMATRIX_MOCK_AUTH_USER_ID: "ada-lovelace",
    XMATRIX_MOCK_AUTH_EMAIL: "ada@example.com",
    XMATRIX_MOCK_AUTH_NAME: "Ada Lovelace",
    DIAGNOSTICS_HASH_SECRET: "unit-diagnostics-secret",
    DIAGNOSTICS_AE: {
      writeDataPoint(point) {
        written.push(point);
      },
    },
  };
  const post = async (path, payload) => {
    const headers = new Headers({ "content-type": "application/json", authorization: `Bearer ${OWNER_TOKEN}` });
    const res = await app.fetch(new Request(`https://hub.example${path}`, { method: "POST", headers, body: JSON.stringify(payload) }), env);
    return { status: res.status, body: res.status === 204 ? null : await res.json().catch(() => null) };
  };
  return { post, written };
}

test("onboarding-step route counts valid human steps and refuses invalid shapes", async () => {
  const { post, written } = createOnboardingApp();
  assert.equal((await post("/api/observable/onboarding-step", {
    step: "command_shown", surface: "welcome", device: "desktop_web",
  })).status, 204);
  assert.equal((await post("/api/observable/onboarding-step", {
    step: "starter_chosen", surface: "welcome", device: "phone", starter: "project",
  })).status, 204);
  assert.equal(written.length, 2);
  assert.equal(written[0].blobs[0], "onboarding");
  assert.equal(written[0].blobs[3], "command_shown");
  assert.equal(written[1].blobs[3], "starter_chosen:project");

  for (const invalid of [
    { step: "page_viewed", surface: "welcome", device: "desktop_web" },
    { step: "command_shown", surface: "welcome", device: "desktop_web", starter: "project" },
    { step: "starter_chosen", surface: "welcome", device: "desktop_web" },
    { step: "command_shown", surface: "welcome", device: "desktop_web", email: "ada@example.com" },
  ]) {
    const refused = await post("/api/observable/onboarding-step", invalid);
    assert.equal(refused.status, 400, JSON.stringify(invalid));
    assert.equal(refused.body.code, "invalid_onboarding_step");
  }
  assert.equal(written.length, 2, "invalid onboarding payloads must never write diagnostics points");
});

test("desktop-daemon-failure route writes valid reports and refuses invalid shapes", async () => {
  const { post, written } = createOnboardingApp();
  const report = {
    stage: "exit", exitCode: 1, detail: "Permission denied", platform: "darwin", appVersion: "1.0.540",
  };
  assert.equal((await post("/api/observable/desktop-daemon-failure", report)).status, 204);
  assert.equal(written.length, 1);
  assert.equal(written[0].blobs[0], "desktop");
  assert.equal(written[0].blobs[3], "exit");
  assert.equal(written[0].doubles.at(-1), 1);

  for (const invalid of [
    { ...report, stage: "page_viewed" },
    { ...report, exitCode: 1.5 },
    { ...report, appVersion: undefined },
    { ...report, email: "ada@example.com" },
  ]) {
    const refused = await post("/api/observable/desktop-daemon-failure", invalid);
    assert.equal(refused.status, 400, JSON.stringify(invalid));
    assert.equal(refused.body.code, "invalid_daemon_failure");
  }
  assert.equal(written.length, 1, "invalid daemon failure payloads must never write diagnostics points");
});

test("channel-switch-timing route writes anonymous hit/preload/miss durations and refuses channel or person identifiers", async () => {
  const { post, written } = createOnboardingApp();
  assert.equal((await post("/api/observable/channel-switch-timing", {
    device: "desktop_app", cache: "hit", visibleMs: 18.4, messagesMs: 0,
  })).status, 204);
  assert.equal((await post("/api/observable/channel-switch-timing", {
    device: "phone", cache: "miss", visibleMs: 312.6,
  })).status, 204);
  assert.equal(written.length, 2);
  assert.equal(written[0].blobs[0], "channel");
  assert.equal(written[0].blobs[1], "desktop_app");
  assert.equal(written[0].blobs[2], "channel_switch_timing");
  assert.equal(written[0].blobs[3], "hit");
  assert.equal(written[0].blobs[11], "5.1.33-beta.6");
  assert.deepEqual(written[0].doubles.slice(-2), [18, 0]);
  assert.deepEqual(written[1].doubles.slice(-2), [313, -1]);

  for (const invalid of [
    { device: "desktop_app", cache: "hit", visibleMs: 10, hubVersion: "1.2.3" },
    { device: "desktop_app", cache: "hit", visibleMs: -1 },
    { device: "desktop_app", cache: "stale", visibleMs: 25 },
    { device: "desktop_app", cache: "hit", visibleMs: 25, channelId: "f3feeab5" },
    { device: "desktop_app", cache: "hit", visibleMs: 25, email: "ada@example.com" },
  ]) {
    const refused = await post("/api/observable/channel-switch-timing", invalid);
    assert.equal(refused.status, 400, JSON.stringify(invalid));
    assert.equal(refused.body.code, "invalid_channel_switch_timing");
  }
  assert.equal(written.length, 2);
});

test("an in-progress Channel switch is not a visible frame and cannot carry identifiers", async () => {
  const { post, written } = createOnboardingApp();
  const path = "/api/observable/channel-switch-timing";
  const input = { device: "desktop_app", cache: "preload", waitingMs: 1002, stage: "context", messagesMs: 0, scale: "small" };
  assert.equal((await post(path, input)).status, 204);
  assert.equal(written[0].blobs[2], "channel_switch_waiting");
  assert.equal(written[0].blobs[10], "small");
  assert.equal(written[0].blobs[12], "context");
  assert.deepEqual(written[0].doubles.slice(-2), [1002, 0]);
  for (const extra of [{ visibleMs: 1234 }, { stage: "messages" }, { stage: "bogus" }, { waitingMs: 999 }, { messagesMs: 1200 }, { channelId: "abc" }]) {
    assert.equal((await post(path, { ...input, ...extra })).status, 400);
  }
  assert.equal(written.length, 1);
});
