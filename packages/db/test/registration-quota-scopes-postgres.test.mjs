import assert from "node:assert/strict";
import { routingQuotaObservation } from "@xmatrix/protocol";
import { integration, postgresConnections } from "./postgres-database.fixture.mjs";
import { registrationQuotaSchema } from "./registration-quota.fixture.mjs";
import {
  clearRegistrationAccountHold,
  isRegistrationBillingRefusalRow,
  recordRegistrationQuotaProbeResult,
  recordRegistrationUsageLimit,
  registrationQuotaProbeTargets,
  registrationQuotaReading,
  registrationQuotaWindows,
  registrationShownQuotaReading,
} from "../dist/agent-registration-quota-probe.js";
import {
  observeRegistrationQuota,
  readRegistrationQuotaUsages,
  registrationQuotaKey,
} from "../dist/registration-quota-state.js";

async function setupScopedPool(prefix, harness, { withDaemon = false } = {}) {
  const { sql, rewrite, close } = await registrationQuotaSchema(prefix);
  try {
    await sql("INSERT INTO data.agent_registrations VALUES ('owner','m1',$1,1,now(),now())", [harness]);
    await sql("INSERT INTO control.machine_execution_capacity VALUES ('owner','m1',4,1,now())");
    await sql("INSERT INTO control.agent_registration_environments VALUES ('owner','m1',$1,'{\"enabled\":true}',1,now())", [harness]);
    if (withDaemon) {
      await sql(`INSERT INTO data.machine_daemons VALUES ('d1','owner','m1','h1','online','["machine_quota_probe_v2"]',3)`);
    }
  } catch (error) {
    await close();
    throw error;
  }
  const database = postgresConnections(undefined, { rewrite });
  const key = { ownerUserId: "owner", machineId: "m1", harness };
  const row = async () => (await sql(`SELECT source,remaining,observed_at,expires_at,windows_json,account_json,
    scoped_windows_json,scoped_observed_at,scoped_expires_at FROM control.registration_quota_observations
    WHERE owner_user_id='owner'`)).rows[0];
  const limit = (input) => database.transaction({}, (tx) => recordRegistrationUsageLimit(tx, { ...key, ...input }));
  const assertScopedLimitUsedUp = async (scope) => {
    const stored = await row();
    assert.equal(stored.source, "provider");
    assert.equal(registrationQuotaReading(stored).remainingPercent, 45);
    assert.equal(registrationQuotaReading(stored, scope).remainingPercent, 0);
  };
  return { sql, database, close, key, row, limit, assertScopedLimitUsedUp };
}

integration("a pool reading keeps an account part and a scoped part, and a usage limit records what it used up", async () => {
  const { sql, database, close, key, row, limit, assertScopedLimitUsedUp } = await setupScopedPool("registration_quota_scopes", "claude");
  try {
    const fable = { quotaScopes: ["Fable"] };
    const week = new Date(Date.now() + 4 * 86_400_000).toISOString();
    const reading = (ago, account, scoped, scopedReset = week) => ({
      quotaSource: "provider_api",
      quotaObservedAt: new Date(Date.now() - ago).toISOString(),
      quotaUsages: [{ label: "1w", percent: account, resetAt: week }],
      ...(scoped === undefined ? {} : { scopedQuotaUsages: [{ label: "1w", percent: scoped, resetAt: scopedReset, scope: "Fable" }] }),
    });

    await observeRegistrationQuota(database, key, reading(5000, 55, 100), "complete");
    assert.equal(registrationQuotaReading(await row()).remainingPercent, 45);
    assert.equal(registrationQuotaReading(await row(), fable).remainingPercent, 0);
    assert.equal(Date.parse(registrationQuotaReading(await row(), fable).expiresAt), Date.parse(week));

    await observeRegistrationQuota(database, key, reading(1000, 60), "partial");
    assert.equal(registrationQuotaReading(await row()).remainingPercent, 40);
    assert.equal(registrationQuotaReading(await row(), fable).remainingPercent, 0);

    const nextWeek = new Date(Date.parse(week) + 7 * 86_400_000).toISOString();
    await observeRegistrationQuota(database, key, reading(3000, 10, 20, nextWeek), "older-complete");
    assert.equal(registrationQuotaReading(await row()).remainingPercent, 40);
    assert.equal(registrationQuotaReading(await row(), fable).remainingPercent, 40);

    await observeRegistrationQuota(database, key, reading(500, 55, 100), "fable-used-up");
    await sql(`UPDATE control.registration_quota_observations SET expires_at=observed_at+interval '1 millisecond'`);
    const usages = await readRegistrationQuotaUsages(database, [key], "scoped-only");
    assert.equal(routingQuotaObservation(usages.get(registrationQuotaKey(key)), Date.now(), { model: fable }).value, 0);

    const clear = () => sql("DELETE FROM control.registration_quota_observations");
    const refused = new Date(Date.parse(week) + 1000).toISOString();
    const soon = new Date(Date.now() + 2 * 3_600_000).toISOString();

    await clear();
    const scoped = await limit({ resetsAt: refused, quotaScope: "Fable", usage: reading(1000, 55, 99) });
    assert.deepEqual([scoped.usedUp, scoped.scope], ["scope", "Fable"]);
    await assertScopedLimitUsedUp(fable);

    await clear();
    assert.equal((await limit({ resetsAt: refused, quotaScope: "account", usage: reading(1000, 99, 10) })).usedUp, "account");
    assert.equal(registrationQuotaReading(await row()).remainingPercent, 0);

    await clear();
    assert.equal((await limit({ resetsAt: refused, quotaScope: "Sonnet", usage: reading(1000, 55, 10) })).usedUp, "unresolved");

    await clear();
    assert.equal((await limit({ resetsAt: soon, quotaScope: "unresolved", usage: reading(1000, 55, 10) })).usedUp, "unresolved");
    assert.equal((await row()).source, "daemon");
    assert.equal(registrationQuotaReading(await row(), { quotaScopes: ["Sonnet"] }).remainingPercent, 0);

    await observeRegistrationQuota(database, key, reading(0, 20), "partial-over-hold");
    assert.equal((await row()).source, "daemon");
    await observeRegistrationQuota(database, key, { ...reading(0, 60), scopedQuotaUsages: [{ label: "5h", percent: 50, resetAt: soon, scope: "Fable" }] }, "complete-over-hold");
    assert.equal((await row()).source, "provider");
    assert.equal(registrationQuotaReading(await row()).remainingPercent, 40);
    assert.equal(registrationQuotaReading(await row(), fable).remainingPercent, 0);

    await clear();
    assert.equal((await limit({ resetsAt: soon })).usedUp, "account");
    assert.equal((await row()).source, "daemon");

    // Raw daemon wire without quotaScope (#1725)
    for (const [label, input, expectedUsedUp, expectedScope, expectedSource, expectedAcct, expectedFable] of [
      ["single scope at 100%", { resetsAt: refused, usage: reading(1000, 55, 100) }, "scope", "Fable", "provider", 45, 0],
      ["both account and scope at 100%", { resetsAt: refused, usage: reading(1000, 100, 100) }, "account", undefined, "provider", 0, undefined],
      ["two used-up scopes", {
        resetsAt: refused,
        usage: { ...reading(1000, 55, 100), scopedQuotaUsages: [
          { label: "1w", percent: 100, resetAt: week, scope: "Fable" },
          { label: "1w", percent: 100, resetAt: week, scope: "Sonnet" },
        ] },
      }, "unresolved", undefined, "daemon", undefined, undefined],
      ["usage_read_failed", { resetsAt: soon, quotaScopeReason: "usage_read_failed" }, "unresolved", undefined, "daemon", undefined, undefined],
    ]) {
      await clear();
      const res = await limit(input);
      assert.equal(res.usedUp, expectedUsedUp, label);
      if (expectedScope) assert.equal(res.scope, expectedScope, label);
      const stored = await row();
      assert.equal(stored.source, expectedSource, label);
      if (expectedAcct !== undefined) assert.equal(registrationQuotaReading(stored).remainingPercent, expectedAcct, label);
      if (expectedFable !== undefined) assert.equal(registrationQuotaReading(stored, fable).remainingPercent, expectedFable, label);
    }
  } finally {
    await close();
  }
});

integration("an attributed refusal survives passive rounding until a fresh probe or reset", async () => {
  const { sql, database, close, key, row, limit, assertScopedLimitUsedUp } = await setupScopedPool("registration_quota_holds", "claude", { withDaemon: true });
  try {
    const fable = { quotaScopes: ["Fable"] };
    const reading = (ago, reset, account, scoped) => ({
      quotaSource: "provider_api",
      quotaObservedAt: new Date(Date.now() - ago).toISOString(),
      quotaUsages: [{ label: "1w", percent: account, resetAt: reset }],
      scopedQuotaUsages: [{ label: "1w", percent: scoped, resetAt: reset, scope: "Fable" }],
    });
    const unreadHold = async () => (await registrationQuotaProbeTargets(database,
      { requestId: "targets", registrations: [key], onlyUnread: true }))[0]?.heldSince;
    const soon = new Date(Date.now() + 2 * 3_600_000).toISOString();
    const later = new Date(Date.now() + 5 * 86_400_000).toISOString();

    await limit({ resetsAt: soon, quotaScope: "unresolved" });
    assert.ok(Math.abs(Date.parse(await unreadHold()) - Date.now()) < 60_000);
    await observeRegistrationQuota(database, key, reading(0, later, 20, 30), "unexplained");
    assert.equal((await row()).source, "daemon");
    assert.equal(registrationQuotaReading(await row()).remainingPercent, 0);
    assert.equal(await unreadHold(), undefined);

    await sql("DELETE FROM control.registration_quota_observations");
    await limit({ resetsAt: soon, quotaScope: "unresolved" });
    await observeRegistrationQuota(database, key, reading(0, soon, 55, 60), "ambiguous");
    assert.equal((await row()).source, "daemon");
    await observeRegistrationQuota(database, key, reading(0, soon, 55, 100), "told");
    await assertScopedLimitUsedUp(fable);

    await sql("DELETE FROM control.registration_quota_observations");
    await limit({ resetsAt: later, quotaScope: "Fable", usage: reading(2000, later, 55, 97) });
    await observeRegistrationQuota(database, key, reading(1000, new Date(Date.parse(later) - 1500).toISOString(), 56, 99), "lagging");
    assert.equal(registrationQuotaReading(await row(), fable).remainingPercent, 0);
    assert.equal(Date.parse(registrationQuotaReading(await row(), fable).expiresAt), Date.parse(later) - 1500);
    assert.equal(registrationQuotaReading(await row()).remainingPercent, 44);

    const [{ targetId, configurationDigest }] = await registrationQuotaProbeTargets(database, { requestId: "recover", registrations: [key] });
    const target = { targetId, configurationDigest };
    await database.transaction({}, (tx) => recordRegistrationQuotaProbeResult(tx, {
      ...key, hostId: "h1", now: Date.now(),
      issued: { requestId: "recover", connectionEpoch: 3, fresh: true, targets: [target], windowLabels: true, scopedQuotaUsages: true },
      result: { requestId: "recover", connectionEpoch: 3, results: [{ ...target, status: "observed", ...reading(500, later, 1, 2) }] },
    }));
    assert.equal(registrationQuotaReading(await row(), fable).remainingPercent, 98);

    await limit({ resetsAt: later, quotaScope: "Fable", usage: reading(250, later, 55, 97) });
    await observeRegistrationQuota(database, key, reading(0, new Date(Date.parse(later) + 7 * 86_400_000).toISOString(), 1, 2), "new-week");
    assert.equal(registrationQuotaReading(await row(), fable).remainingPercent, 98);

    await sql("DELETE FROM control.registration_quota_observations");
    await limit({ resetsAt: later, quotaScope: "account", usage: reading(2000, later, 99, 10) });
    await observeRegistrationQuota(database, key, reading(1000, new Date(Date.parse(later) - 1500).toISOString(), 99, 10), "lagging-account");
    assert.deepEqual([Number((await row()).remaining), registrationQuotaReading(await row()).remainingPercent], [0, 0]);
  } finally {
    await close();
  }
});

integration("a scoped billing refusal holds only that scope, survives probes, keeps the open pool visible, and clears only on a reply from that scope (#1837)", async () => {
  const { sql, database, close, key, row, limit } = await setupScopedPool("registration_scoped_billing_refusal", "cursor", { withDaemon: true });
  try {
    const auto = { quotaScopes: ["Auto"] }, api = { quotaScopes: ["API"] };
    const monthEnd = new Date(Date.now() + 20 * 86_400_000).toISOString();
    const cursorReading = (ago, autoUsed, apiUsed) => ({
      quotaSource: "provider_api", quotaObservedAt: new Date(Date.now() - ago).toISOString(), quotaUsages: [],
      scopedQuotaUsages: [
        { label: "1mo", percent: autoUsed, resetAt: monthEnd, scope: "Auto" },
        ...(apiUsed === undefined ? [] : [{ label: "1mo", percent: apiUsed, resetAt: monthEnd, scope: "API" }]),
      ],
    });
    const heldScopes = (stored) => Object.keys(stored?.account_json?.billingRefusalScopes ?? {});

    await observeRegistrationQuota(database, key, cursorReading(2000, 4, 0), "cursor-initial");
    const held = await limit({ billingRefusal: true, quotaScope: "API" });
    assert.deepEqual([held.usedUp, held.scope], ["scope", "API"]);
    const afterHold = await row();
    assert.equal(isRegistrationBillingRefusalRow(afterHold), false);
    assert.deepEqual(heldScopes(afterHold), ["API"]);
    assert.deepEqual([
      registrationQuotaReading(afterHold, auto)?.remainingPercent,
      registrationQuotaReading(afterHold, api)?.remainingPercent,
      registrationShownQuotaReading(afterHold)?.remainingPercent,
    ], [96, 0, 96]);
    assert.deepEqual(registrationQuotaWindows(afterHold).map((w) => [w.scope, w.usedPercent]), [["Auto", 4], ["API", 0]]);

    await observeRegistrationQuota(database, key, cursorReading(0, 5, 0), "cursor-refresh");
    const afterProbe = await row();
    assert.deepEqual(heldScopes(afterProbe), ["API"]);
    assert.deepEqual([
      registrationQuotaReading(afterProbe, auto)?.remainingPercent,
      registrationQuotaReading(afterProbe, api)?.remainingPercent,
      registrationShownQuotaReading(afterProbe)?.remainingPercent,
    ], [95, 0, 95]);

    assert.equal(await clearRegistrationAccountHold(database, { requestId: "clear-auto", ...key, scopes: ["Auto"] }), false);
    assert.deepEqual(heldScopes(await row()), ["API"]);
    assert.equal(await clearRegistrationAccountHold(database, { requestId: "clear-api", ...key, scopes: ["API"] }), true);
    const afterClear = await row();
    assert.deepEqual(heldScopes(afterClear), []);
    assert.deepEqual([
      registrationQuotaReading(afterClear, auto)?.remainingPercent,
      registrationQuotaReading(afterClear, api)?.remainingPercent,
    ], [95, 100]);

    await sql("DELETE FROM control.registration_quota_observations");
    await limit({ billingRefusal: true });
    assert.equal(isRegistrationBillingRefusalRow(await row()), true);
    await limit({ billingRefusal: true, quotaScope: "API" });
    const selfHealed = await row();
    assert.equal(isRegistrationBillingRefusalRow(selfHealed), false);
    assert.deepEqual(heldScopes(selfHealed), ["API"]);
    assert.equal(registrationShownQuotaReading(selfHealed), undefined);
    assert.equal((await registrationQuotaProbeTargets(database, { requestId: "unread", registrations: [key], onlyUnread: true })).length, 1);
  } finally {
    await close();
  }
});
