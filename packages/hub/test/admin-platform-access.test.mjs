import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";

import * as operator from "../src/admin-operator-token.ts";
import {
  isPlatformAdminEmail,
  platformAdminEmails,
  platformAdminSpaceId,
  resolvePlatformAdmin,
} from "../src/admin-platform-access.ts";
import {
  adminUserDeletionBlockerFailure,
  buildAdminUserDeletionPreview,
} from "../src/admin-user-deletion-policy.ts";
import { createChannelOpenPhaseMetrics, recordChannelOpenObservation } from "../src/channel-open-observability.ts";
import { feedbackProEmail } from "../src/email-campaign-feedback-pro.ts";
import { unsubscribeToken, unsubscribeUrl } from "../src/email-unsubscribe-token.ts";
import {
  channelSwitchTimingDataPoint,
  desktopDaemonFailureDataPoint,
  onboardingStepDataPoint,
  registerOnboardingFunnelRoutes,
  startupTimingDataPoint,
} from "../src/index-routes-onboarding-funnel.ts";
import { requireAdmin } from "../src/index-shared.ts";
import { rollUpAdminActivity, rollUpAdminActivityOnSchedule } from "../src/postgres-admin-activity-rollup.ts";
import { adminQueryDatabase } from "./support/admin-query-database.mjs";
import { agentRunAllowed } from "./support/agent-run-routes.mjs";

test("platform admin access normalizes email allowlists, enforces Space membership, and blocks Agent Run escalation", async () => {
  assert.deepEqual(platformAdminEmails({}), []);
  assert.deepEqual(platformAdminEmails({ PLATFORM_ADMIN_EMAILS: "   " }), []);
  assert.deepEqual(platformAdminEmails({ PLATFORM_ADMIN_EMAILS: "Ops@Example.com, second@example.com" }), ["ops@example.com", "second@example.com"]);
  assert.deepEqual(platformAdminEmails({ PLATFORM_ADMIN_EMAILS: "ops@example.com\nops@example.com; not-an-email, *, third@x.io" }), ["ops@example.com", "third@x.io"]);

  const env = { PLATFORM_ADMIN_EMAILS: "ops@example.com" };
  assert.deepEqual(["ops@example.com", "OPS@Example.com ", "other@example.com", ""].map((email) => isPlatformAdminEmail({ email }, env)), [true, true, false, false]);
  assert.equal(isPlatformAdminEmail({ email: "ops@example.com" }, {}), false);

  assert.deepEqual([{}, { PLATFORM_ADMIN_SPACE_ID: "  " }, { PLATFORM_ADMIN_SPACE_ID: " space:ops " }, { PLATFORM_ADMIN_SPACE_ID: "x".repeat(181) }].map(platformAdminSpaceId),
    ["", "", "space:ops", ""]);

  const makeProbe = (members = new Set()) => {
    const calls = [];
    return { calls, probe: async (spaceId, userId) => (calls.push({ spaceId, userId }), members.has(`${spaceId}:${userId}`)) };
  };
  const p1 = makeProbe(new Set(["space:ops:user:1"]));
  assert.equal(await resolvePlatformAdmin({ id: "user:1", email: "a@x.io" }, { PLATFORM_ADMIN_SPACE_ID: "space:ops" }, p1.probe), true);
  assert.equal(await resolvePlatformAdmin({ id: "user:2", email: "b@x.io" }, { PLATFORM_ADMIN_SPACE_ID: "space:ops" }, p1.probe), false);
  assert.equal(p1.calls.length, 2);

  const p2 = makeProbe(new Set(["space:ops:user:1"]));
  assert.equal(await resolvePlatformAdmin({ id: "user:1", email: "ops@example.com" }, { PLATFORM_ADMIN_EMAILS: "ops@example.com", PLATFORM_ADMIN_SPACE_ID: "space:ops" }, p2.probe), true);
  assert.equal(await resolvePlatformAdmin({ id: "user:1", email: "a@x.io" }, {}, p2.probe), false);
  const agent = { id: "user:1", email: "ops@example.com", agentRun: { ownerUserId: "user:1" } };
  assert.equal(isPlatformAdminEmail(agent, env), false);
  assert.equal(await resolvePlatformAdmin(agent, { PLATFORM_ADMIN_EMAILS: "ops@example.com", PLATFORM_ADMIN_SPACE_ID: "space:ops" }, p2.probe), false);
  assert.deepEqual(p2.calls, []);
});

test("operator tokens and legacy admin bearer enforce exact strong secrets and surface separation", async () => {
  const TOKEN = `operator-${"0123456789abcdef".repeat(4)}`;
  const GRANT = `grant-${"fedcba9876543210".repeat(4)}`;
  const req = (headers = {}) => new Request("https://hub.test/api/admin/trace-access-partitions/3", { headers });
  const bearer = (v = TOKEN) => ({ authorization: `Bearer ${v}` });

  assert.ok(TOKEN.length >= operator.CONTROL_PLANE_OPERATOR_TOKEN_MIN_LENGTH);
  const env = { CONTROL_PLANE_OPERATOR_TOKEN: TOKEN, BILLING_GRANT_OPERATOR_TOKEN: GRANT };
  assert.equal(await operator.operatorTokenAuthorizes(req(bearer()), env), true);
  assert.equal(await operator.operatorTokenAuthorizes(req(bearer(`  ${TOKEN}  `)), env), true);
  for (const [headers, scoped] of [
    [bearer("intruder".padEnd(64, "x")), env], [bearer(TOKEN.slice(0, -1)), env], [{}, env],
    [{ authorization: `Token ${TOKEN}` }, env], [{ authorization: "Bearer " }, env],
    [bearer(), {}], [bearer("too-short"), { CONTROL_PLANE_OPERATOR_TOKEN: "too-short" }],
    [bearer(GRANT), env],
  ]) assert.equal(await operator.operatorTokenAuthorizes(req(headers), scoped), false);

  assert.equal(await operator.bearerMatchesSecret(req(bearer(GRANT)), env.BILLING_GRANT_OPERATOR_TOKEN), true);
  assert.equal(await operator.bearerMatchesSecret(req(bearer(TOKEN)), env.BILLING_GRANT_OPERATOR_TOKEN), false);
  assert.equal(await operator.bearerMatchesSecret(req(bearer(GRANT)), undefined), false);

  const strong = { XMATRIX_ADMIN_TOKEN: TOKEN };
  assert.doesNotThrow(() => requireAdmin(req(bearer()), strong));
  for (const [headers, scoped] of [[{}, strong], [bearer(`${TOKEN}x`), strong], [bearer(TOKEN.slice(0, -1)), strong], [bearer(""), strong], [bearer(""), {}], [bearer("short-admin-token"), { XMATRIX_ADMIN_TOKEN: "short-admin-token" }]]) {
    assert.throws(() => requireAdmin(req(headers), scoped), /admin token/u);
  }
});

test("admin user deletion preview enforces blockers, allows solo spaces, and blocks Agent Run routes", () => {
  const base = (over = {}) => ({
    authUser: { id: "target-user", email: "target@example.com" },
    requestState: null, fencesCleared: true, credentialCapacityExceeded: false,
    ownedSpaces: [], memberships: [], activeExecutions: 0, overflow: false, ...over,
  });
  const ok = buildAdminUserDeletionPreview({
    actorUserId: "admin-1", targetUserId: "target-user", targetIsPlatformAdmin: false, isPinnedSpace: () => false,
    inspection: base({
      ownedSpaces: [{ spaceId: "space-personal", name: "Personal", members: 1, hasPaidSubscription: false, hasPendingCheckout: false }],
      memberships: [{ spaceId: "space-team", name: "Shared Team" }],
    }),
  });
  assert.deepEqual([ok.eligible, ok.blockers, ok.soloOwnedSpacesToClose, ok.membershipsToRemove],
    [true, [], [{ spaceId: "space-personal", name: "Personal" }], [{ spaceId: "space-team", name: "Shared Team" }]]);

  const blocked = buildAdminUserDeletionPreview({
    actorUserId: "target-user", targetUserId: "target-user", targetIsPlatformAdmin: true,
    isPinnedSpace: (id) => id === "space-pinned",
    inspection: base({
      requestState: "preparing", credentialCapacityExceeded: true, activeExecutions: 2,
      ownedSpaces: [
        { spaceId: "space-pinned", name: "Ops", members: 1, hasPaidSubscription: false, hasPendingCheckout: false },
        { spaceId: "space-shared", name: "Team", members: 3, hasPaidSubscription: false, hasPendingCheckout: false },
        { spaceId: "space-paid", name: "Pro", members: 1, hasPaidSubscription: true, hasPendingCheckout: false },
        { spaceId: "space-checkout", name: "Checkout", members: 1, hasPaidSubscription: false, hasPendingCheckout: true },
        { spaceId: "space-solo", name: "Solo", members: 1, hasPaidSubscription: false, hasPendingCheckout: false },
      ],
    }),
  });
  assert.equal(blocked.eligible, false);
  assert.deepEqual(blocked.blockers.map((b) => b.kind),
    ["self", "platform_admin", "in_progress", "pinned_space", "shared_owned_space", "paid_subscription", "pending_checkout", "active_execution", "capacity"]);
  assert.deepEqual(blocked.soloOwnedSpacesToClose, [{ spaceId: "space-solo", name: "Solo" }]);

  const gone = buildAdminUserDeletionPreview({
    actorUserId: "admin-1", targetUserId: "target-user", targetIsPlatformAdmin: false, isPinnedSpace: () => false,
    inspection: base({ authUser: null, requestState: "completed" }),
  });
  assert.deepEqual(gone.blockers, [{ kind: "already_deleted" }]);
  assert.deepEqual(["self", "platform_admin", "shared_owned_space", "paid_subscription"].map((kind) => adminUserDeletionBlockerFailure({ kind, name: "X" }).status), [403, 403, 409, 409]);
  assert.deepEqual([agentRunAllowed("GET", "/api/admin/users/user-1/deletion"), agentRunAllowed("POST", "/api/admin/users/user-1/delete")], [false, false]);
});

test("admin activity roll-up locks, skips current shards, settles initial/incremental ranges, and ticks only on its minute", async () => {
  const NOW = Date.parse("2026-10-27T23:41:00.000Z");
  const makeDb = (state, seen) => adminQueryDatabase({
    admin_activity_rollup_state_lock_v1: state, admin_activity_rollup_clear_first_v1: [],
    admin_activity_rollup_settle_first_v2: [], admin_activity_rollup_clear_next_v1: [],
    admin_activity_rollup_settle_next_v2: [], admin_activity_rollup_advance_v1: [],
  }, (q) => seen.push(q));

  const sBusy = [];
  assert.deepEqual(await rollUpAdminActivity(makeDb([], sBusy), { requestId: "r", now: NOW }), { status: "busy" });
  assert.match(sBusy[0].text, /FOR UPDATE SKIP LOCKED/u);

  const sCur = [];
  assert.deepEqual(await rollUpAdminActivity(makeDb([{ settled_through: "2026-10-25" }], sCur), { requestId: "r", now: NOW }), { status: "current" });
  assert.equal(sCur.length, 1);

  const sFirst = [];
  assert.deepEqual(await rollUpAdminActivity(makeDb([{ settled_through: null }], sFirst), { requestId: "r", now: NOW }),
    { status: "settled", from: null, through: "2026-10-25" });
  assert.deepEqual(sFirst.map((q) => q.name), ["admin_activity_rollup_state_lock_v1", "admin_activity_rollup_clear_first_v1", "admin_activity_rollup_settle_first_v2", "admin_activity_rollup_advance_v1"]);
  assert.deepEqual([sFirst[2].values, sFirst[3].values], [["2026-10-25"], ["2026-10-25"]]);

  const sNext = [];
  assert.deepEqual(await rollUpAdminActivity(makeDb([{ settled_through: new Date(2026, 9, 22) }], sNext), { requestId: "r", now: NOW }),
    { status: "settled", from: "2026-10-22", through: "2026-10-25" });
  assert.deepEqual(sNext.find((q) => q.name === "admin_activity_rollup_clear_next_v1").values, ["2026-10-22", "2026-10-25"]);

  await rollUpAdminActivityOnSchedule({}, Date.parse("2026-10-27T23:40:00.000Z"));
  await assert.rejects(rollUpAdminActivityOnSchedule({}, NOW));
});

test("onboarding funnel datapoints, channel-open observability, routes, and email campaign tokens/boundaries", async () => {
  // Datapoints & channel-open observability.
  const stepPt = await onboardingStepDataPoint({ step: "command_copied", surface: "welcome", device: "phone" }, "user-1", "key");
  const starterPt = await onboardingStepDataPoint({ step: "starter_chosen", surface: "welcome", device: "desktop_app", starter: "plan" }, "user-1", "key");
  assert.match(stepPt.indexes[0], /^[0-9a-f]{16}$/u);
  assert.equal(starterPt.indexes[0], stepPt.indexes[0]);
  assert.deepEqual(stepPt.blobs.slice(0, 5), ["onboarding", "phone", "onboarding_step", "command_copied", "welcome"]);
  assert.equal(starterPt.blobs[3], "starter_chosen:plan");

  const daemonPt = await desktopDaemonFailureDataPoint({ stage: "exit", exitCode: 1, detail: "Permission denied", platform: "darwin", appVersion: "1.0.540" }, "user-1", "key");
  assert.deepEqual([daemonPt.blobs[10], daemonPt.doubles[2]], ["Permission denied", 1]);
  assert.equal((await desktopDaemonFailureDataPoint({ stage: "cli_install", platform: "win32", appVersion: "1.0.540" }, "user-1", "key")).doubles[2], -1);

  const startPt = await startupTimingDataPoint({ device: "phone", cache: "warm", shell: 180, signedIn: 640, list: 900 }, "user-1", "key");
  assert.deepEqual(startPt.doubles.slice(2), [180, 640, 900, -1, -1, -1, -1, -1]);

  const swPt = await channelSwitchTimingDataPoint({ device: "desktop_app", cache: "preload", visibleMs: 36, messagesMs: 24, appVersion: "5.1.29-beta.25", scale: "xlarge" }, "user-1", "key");
  assert.deepEqual([swPt.blobs[10], ...swPt.doubles.slice(1)], ["xlarge", 36, 36, 24]);

  const obs = [];
  const m = Object.assign(createChannelOpenPhaseMetrics("initial"), {
    authParseWallMs: 3, historyWallMs: 22, bundleWallMs: 14, privateResultsWallMs: 95,
    privateRefsFirstWallMs: 12, privateObjectsWallMs: 70, privateRefsReauthWallMs: 11,
    editsAndPagesWallMs: 11, sidecarsWallMs: 9, revocationWallMs: 2, historyRowCount: 50, privateResultCount: 2,
  });
  recordChannelOpenObservation({ RELAY_AUTHORITY_OBSERVABILITY_ENABLED: "true", CF_VERSION_METADATA: { id: "hub-ver-1" }, RELAY_AUTHORITY_OBSERVABILITY_AE: { writeDataPoint: (dp) => obs.push(dp) } },
    { outcome: "ok", totalWallMs: 130, metrics: m });
  assert.deepEqual(obs[0].doubles, [130, 22, 14, 95, 11, 0, 0, 50, 2, 12, 70, 11, 3, 2, 9, 8]);

  // Routes validation.
  const app = new Hono();
  registerOnboardingFunnelRoutes(app);
  const written = [];
  const env = {
    XMATRIX_SENTRY_RELEASE: "xmatrix-v5.1.33-beta.6", XMATRIX_MOCK_AUTH_TOKEN: "tok", XMATRIX_MOCK_AUTH_USER_ID: "ada",
    XMATRIX_MOCK_AUTH_EMAIL: "ada@example.com", XMATRIX_MOCK_AUTH_NAME: "Ada", DIAGNOSTICS_HASH_SECRET: "sec",
    DIAGNOSTICS_AE: { writeDataPoint: (pt) => written.push(pt) },
  };
  const post = async (path, payload) => {
    const res = await app.fetch(new Request(`https://hub.example${path}`, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer tok" }, body: JSON.stringify(payload) }), env);
    return { status: res.status, body: res.status === 204 ? null : await res.json().catch(() => null) };
  };
  assert.equal((await post("/api/observable/onboarding-step", { step: "command_shown", surface: "welcome", device: "desktop_web" })).status, 204);
  assert.equal((await post("/api/observable/onboarding-step", { step: "starter_chosen", surface: "welcome", device: "phone", starter: "project" })).status, 204);
  for (const bad of [{ step: "page_viewed", surface: "welcome", device: "desktop_web" }, { step: "command_shown", surface: "welcome", device: "desktop_web", starter: "project" }, { step: "starter_chosen", surface: "welcome", device: "desktop_web" }, { step: "command_shown", surface: "welcome", device: "desktop_web", email: "ada@example.com" }]) {
    assert.equal((await post("/api/observable/onboarding-step", bad)).status, 400);
  }
  const rep = { stage: "exit", exitCode: 1, detail: "Denied", platform: "darwin", appVersion: "1.0.540" };
  assert.equal((await post("/api/observable/desktop-daemon-failure", rep)).status, 204);
  for (const bad of [{ ...rep, stage: "x" }, { ...rep, exitCode: 1.5 }, { ...rep, appVersion: undefined }, { ...rep, email: "a@b" }]) {
    assert.equal((await post("/api/observable/desktop-daemon-failure", bad)).status, 400);
  }
  assert.equal((await post("/api/observable/channel-switch-timing", { device: "desktop_app", cache: "hit", visibleMs: 18.4, messagesMs: 0 })).status, 204);
  assert.equal((await post("/api/observable/channel-switch-timing", { device: "desktop_app", cache: "preload", waitingMs: 1002, stage: "context", messagesMs: 0, scale: "small" })).status, 204);
  for (const bad of [{ device: "desktop_app", cache: "hit", visibleMs: -1 }, { device: "desktop_app", cache: "hit", visibleMs: 10, channelId: "c" }, { device: "desktop_app", cache: "preload", waitingMs: 999, stage: "context" }, { device: "desktop_app", cache: "preload", waitingMs: 1002, stage: "messages", messagesMs: 0 }]) {
    assert.equal((await post("/api/observable/channel-switch-timing", bad)).status, 400);
  }
  assert.equal(written.length, 5);

  // Email campaigns & unsubscribe token.
  const mailEnv = { BETTER_AUTH_SECRET: "s".repeat(40) };
  const tokA = await unsubscribeToken(mailEnv, "user-a");
  assert.match(tokA, /^[0-9a-f]{64}$/u);
  assert.notEqual(tokA, await unsubscribeToken(mailEnv, "user-b"));
  assert.notEqual(tokA, await unsubscribeToken({ BETTER_AUTH_SECRET: "t".repeat(40) }, "user-a"));
  assert.equal(await unsubscribeUrl(mailEnv, "https://hub.test", "user a"), `https://hub.test/api/email/unsubscribe?u=user%20a&t=${await unsubscribeToken(mailEnv, "user a")}`);
  const mail = feedbackProEmail("https://hub.test/api/email/unsubscribe?u=x&t=y");
  assert.ok(mail.text.includes("兑换码") && mail.text.includes("不扣费") && mail.html.includes("u=x&amp;t=y") && !/issues[）)，,]/u.test(mail.text));
  assert.deepEqual([
    agentRunAllowed("POST", "/api/admin/email-campaigns/feedback-pro-2026-11/send"),
    agentRunAllowed("GET", "/api/admin/email-campaigns/feedback-pro-2026-11/send"),
    agentRunAllowed("POST", "/api/admin/email-campaigns/a/b/send"),
    agentRunAllowed("GET", "/api/admin/internal-email-addresses"),
    agentRunAllowed("PUT", "/api/admin/internal-email-addresses"),
  ], [true, false, false, true, false]);
});
