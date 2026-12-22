import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { routingQuotaRecord } from "@xmatrix/protocol";
import {
  captureQuery,
  connectionString as url,
  explainPlanNodes,
  integration,
  isolatedPostgres,
  postgresConnections,
} from "./postgres-database.fixture.mjs";
import { registrationQuotaSchema } from "./registration-quota.fixture.mjs";
import { createAuthorityDatabase } from "../dist/index.js";
import {
  isRegistrationBillingRefusalRow,
  readRegistrationQuotaProbeTargets,
  recordRegistrationQuotaProbeResult,
  recordRegistrationUsageLimit,
  REGISTRATION_QUOTA_POOL_SQL,
  registrationLiveQuota,
  registrationQuotaAccount,
  registrationQuotaProbeTargets,
  registrationQuotaReading,
  registrationQuotaVerdict,
  registrationQuotaWindows,
  registrationShownQuotaReading,
  upsertRegistrationQuotaObservation,
} from "../dist/agent-registration-quota-probe.js";
import {
  observeRegistrationQuota,
  readOwnerRegistrationQuotaState,
  readRegistrationQuotaState,
  registrationQuotaKey,
} from "../dist/registration-quota-state.js";
import { recordHarnessActionInventory } from "../dist/machine-harness-actions.js";

const QUOTA_COLUMNS = `source,remaining,observed_at,expires_at,windows_json,account_json,
  scoped_windows_json,scoped_observed_at,scoped_expires_at`;

const liveQuota = (row) => registrationLiveQuota(
  registrationShownQuotaReading(row),
  registrationQuotaWindows(row),
  registrationQuotaAccount(row),
);

async function seedRegistrations(sql, entries, { owner = "owner", declaration = () => ({ enabled: true }) } = {}) {
  for (const [machine, harness, customOwner = owner] of entries) {
    await sql(`INSERT INTO data.agent_registrations VALUES ($1,$2,$3,1,now(),now())`, [customOwner, machine, harness]);
    await sql(`INSERT INTO control.machine_execution_capacity VALUES ($1,$2,4,1,now()) ON CONFLICT DO NOTHING`, [customOwner, machine]);
    await sql(`INSERT INTO control.agent_registration_environments VALUES ($1,$2,$3,$4::jsonb,1,now())`,
      [customOwner, machine, harness, JSON.stringify(declaration(customOwner, machine, harness))]);
  }
}

integration("registration quota probe targets, observations, freshness, throttling, and usage-limit bounds", async () => {
  assert.ok(url);
  const { sql, rewrite, close } = await registrationQuotaSchema("registration_quota_probe");
  try {
    await sql(`CREATE TABLE data.space_members (space_id text,user_id text,role text)`);
    const probeCap = '["machine_quota_probe_v2"]';
    await sql(`INSERT INTO data.space_members VALUES ('space','owner','owner'),('other-space','outsider','owner');
      INSERT INTO data.agent_registration_authority VALUES ('space','composite',repeat('a',64),1,now()),
        ('legacy-space','prepared',repeat('a',64),1,now())`);
    await sql(`INSERT INTO data.machine_daemons VALUES ('d1','owner','m1','h1','online',$1,7),
        ('d2a','owner','m2','h2a','online',$1,1),('d2b','owner','m2','h2b','online',$1,1),
        ('d3','owner','m3','h3','online','[]',1),('d4','owner','m4','h4','offline',$1,1),
        ('d5','outsider','m5','h5','online',$1,1)`, [probeCap]);
    const regs = [
      ["m1", "grok", "owner"], ["m1", "claude", "owner"], ["m1", "codex", "owner"], ["m1", "kimi", "owner"],
      ["m2", "grok", "owner"], ["m3", "grok", "owner"], ["m4", "grok", "owner"], ["m5", "grok", "outsider"],
    ];
    await seedRegistrations(sql, regs, {
      declaration: (_o, _m, harness) => (harness === "claude"
        ? { enabled: true, quotaPoolId: "shared-claude" }
        : { enabled: harness !== "kimi" }),
    });
    for (const [machine, harness, owner] of regs) {
      await sql(`INSERT INTO data.space_agent_registrations VALUES ('space',$1,$2,$3,'Agent','{}',1,now(),now())`, [owner, machine, harness]);
      await sql(`INSERT INTO data.space_agent_registration_access VALUES ('space',$1,$2,$3,$4,1,'{}','enabled',1,'{}',now())`,
        [owner, machine, harness, harness === "codex" ? "revoked" : "active"]);
    }

    const database = postgresConnections(undefined, { rewrite });
    const read = (spaceId, extra = {}) => readRegistrationQuotaProbeTargets({
      database, directory: database, requestId: "probe",
      placement: { spaceId, shardId: "test", placementEpoch: 1 }, ...extra,
    });
    const targets = await read("space");
    await sql("UPDATE data.machine_daemons SET hostname='renamed' WHERE machine_id='m1'");
    assert.deepEqual((await read("space")).map((t) => t.configurationDigest), targets.map((t) => t.configurationDigest));
    await sql("UPDATE data.machine_daemons SET hostname='h1' WHERE machine_id='m1'");
    assert.deepEqual(targets.map(({ configurationDigest: _, ...t }) => t), [
      { ownerUserId: "owner", machineId: "m1", hostId: "h1", harness: "claude", connectionEpoch: 7, quotaPoolId: "shared-claude", targetId: "registration:claude" },
      { ownerUserId: "owner", machineId: "m1", hostId: "h1", harness: "grok", connectionEpoch: 7, quotaPoolId: "registration:m1:grok", targetId: "registration:grok" },
    ]);
    for (const target of targets) assert.match(target.configurationDigest, /^[a-f0-9]{64}$/u);
    assert.deepEqual(await read("legacy-space"), []);

    const issued = {
      requestId: "probe-1", connectionEpoch: 7, windowLabels: true,
      targets: targets.map(({ targetId, configurationDigest }) => ({ targetId, configurationDigest })),
    };
    const resetAt = new Date(Date.now() + 3_600_000).toISOString();
    const recordProbe = (observedAt, pctFn) => database.transaction({}, (tx) => recordRegistrationQuotaProbeResult(tx, {
      ownerUserId: "owner", machineId: "m1", hostId: "h1", issued, now: Date.now(),
      result: {
        requestId: "probe-1", connectionEpoch: 7,
        results: issued.targets.map((t) => ({
          ...t, status: "observed", quotaSource: "provider_api", quotaObservedAt: observedAt,
          quotaUsages: [{ percent: pctFn(t), resetAt, label: "5h" }],
        })),
      },
    }));
    assert.equal(await recordProbe(new Date(Date.now() - 1000).toISOString(), (t) => (t.targetId === "registration:claude" ? 100 : 40)), 2);
    const facts = (await sql(`SELECT quota_pool_id,remaining,windows_json,observed_at FROM control.registration_quota_observations
      WHERE owner_user_id='owner' ORDER BY quota_pool_id`)).rows;
    assert.deepEqual(facts.map((r) => [r.quota_pool_id, Number(r.remaining)]), [["registration:m1:grok", 60], ["shared-claude", 0]]);
    assert.deepEqual(facts[0].windows_json, [{ label: "5h", usedPercent: 40, resetAt }]);

    const refreshed = await read("space");
    assert.equal(Date.parse(refreshed.find((t) => t.harness === "claude").heldSince), new Date(facts[1].observed_at).getTime());
    assert.equal(refreshed.find((t) => t.harness === "grok").heldSince, undefined);

    const key = { ownerUserId: "owner", machineId: "m1", harness: "claude" };
    const instanceReset = new Date(Date.parse(resetAt) + 3_600_000).toISOString();
    const sample = (ago, percent) => ({
      quotaSource: "provider_api", quotaObservedAt: new Date(Date.now() - ago).toISOString(),
      quotaUsages: [{ label: "5h", percent, resetAt: instanceReset }],
    });
    const fresh = sample(100, 12);
    await observeRegistrationQuota(database, key, fresh, "fresh-instance");
    await observeRegistrationQuota(database, key, sample(5000, 99), "late-instance");
    const state = await readRegistrationQuotaState(database, [
      key, { ...key, ownerUserId: "outsider" }, { ...key, machineId: "m2" }, { ...key, harness: "grok" },
    ], "shared-read");
    assert.equal(state.get(registrationQuotaKey(key)).quotaUsages[0].percent, 12);
    assert.equal(state.get(registrationQuotaKey(key)).quotaObservedAt, fresh.quotaObservedAt);
    assert.equal(state.get(registrationQuotaKey({ ...key, ownerUserId: "outsider" })), undefined);
    assert.equal(state.get(registrationQuotaKey({ ...key, machineId: "m2" })), undefined);
    assert.equal(state.get(registrationQuotaKey({ ...key, harness: "grok" })).quotaUsages[0].percent, 40);

    await observeRegistrationQuota(database, key, sample(-6 * 60_000, 1), "future");
    await observeRegistrationQuota(database, key, { quotaUsages: [{ percent: 100 }] }, "untrusted");
    await recordProbe(new Date(Date.now() - 5000).toISOString(), () => 100);
    assert.equal((await readRegistrationQuotaState(database, [key], "still-fresh")).get(registrationQuotaKey(key)).quotaUsages[0].percent, 12);

    const credits = { allowed: true, credits: { balance: 137.5 } };
    await observeRegistrationQuota(database, key, { ...sample(10, 100), quotaAccount: credits }, "on-credits");
    const served = (await readRegistrationQuotaState(database, [key], "on-credits-read")).get(registrationQuotaKey(key));
    assert.deepEqual(served.quotaAccount, credits);
    assert.equal(served.quotaState, "observed");
    assert.equal(Number((await sql(`SELECT remaining FROM control.registration_quota_observations
      WHERE owner_user_id='owner' AND quota_pool_id='shared-claude'`)).rows[0].remaining), 1);

    await recordProbe(new Date(Date.now() - 5).toISOString(), () => 7);
    await observeRegistrationQuota(database, key, sample(5000, 99), "instance-after-new-probe");
    assert.equal((await readRegistrationQuotaState(database, [key], "new-probe-wins")).get(registrationQuotaKey(key)).quotaUsages[0].percent, 7);

    await seedRegistrations(sql, [["shared-machine", "claude"]], { declaration: () => ({ enabled: true, quotaPoolId: "shared-claude" }) });
    const shared = { ...key, machineId: "shared-machine" };
    const both = await readRegistrationQuotaState(database, [key, shared], "explicit-shared-pool");
    assert.deepEqual(both.get(registrationQuotaKey(key)), both.get(registrationQuotaKey(shared)));
    const owned = await readOwnerRegistrationQuotaState(database, "owner", "owner-read");
    const byKey = await readRegistrationQuotaState(database, owned.map(({ registration }) => registration), "by-key");
    for (const { registration, usage } of owned) assert.deepEqual(usage, byKey.get(registrationQuotaKey(registration)));
    assert.ok(owned.some(({ registration }) => registrationQuotaKey(registration) === registrationQuotaKey(shared)));
    assert.ok(owned.every(({ registration }) => registration.ownerUserId === "owner"));

    await sql(`UPDATE control.registration_quota_observations SET expires_at=now()-interval '1 second',
      observed_at=now()-interval '2 seconds' WHERE quota_pool_id='shared-claude'`);
    const expired = (await readRegistrationQuotaState(database, [key], "expired")).get(registrationQuotaKey(key));
    assert.equal(expired.quotaState, "unknown");
    assert.equal(expired.quotaUsages, undefined);
    assert.ok(expired.quotaObservedAt);

    // Throttling, environment version digest bump, ambiguous host, and default pool SQL expression
    await sql(`INSERT INTO data.machine_daemon_commands VALUES ('c1','owner','m1','h1','quota_probe',now()-interval '10 seconds')`);
    assert.deepEqual(await read("space", { probedWithinMs: 60_000 }), []);
    assert.equal((await read("space")).length, 2);
    await sql(`UPDATE data.machine_daemon_commands SET created_at=now()-interval '2 minutes'`);
    assert.equal((await read("space", { probedWithinMs: 60_000 })).length, 2);
    await sql(`DELETE FROM data.machine_daemon_commands; DELETE FROM control.registration_quota_observations`);

    const grokDigest = targets.find((t) => t.harness === "grok").configurationDigest;
    await sql(`UPDATE control.agent_registration_environments SET version=2 WHERE machine_id='m1' AND harness='grok'`);
    assert.notEqual((await read("space")).find((t) => t.harness === "grok").configurationDigest, grokDigest);
    await sql(`INSERT INTO data.machine_daemons VALUES ('d1b','owner','m1','h1b','online',$1,1)`, [probeCap]);
    assert.deepEqual(await read("space"), []);

    await sql(`INSERT INTO control.registration_quota_observations (owner_user_id,quota_pool_id,remaining,observed_at,expires_at,source)
      VALUES ('owner','registration:m1:grok',0,now()-interval '1 second',now()+interval '1 minute','provider'),
        ('outsider','registration:m1:grok',100,now()-interval '1 second',now()+interval '1 minute','provider')`);
    const joined = await sql(`SELECT e.harness,q.remaining FROM control.agent_registration_environments e
      LEFT JOIN control.registration_quota_observations q ON q.owner_user_id=e.owner_user_id
        AND q.quota_pool_id=${REGISTRATION_QUOTA_POOL_SQL}
        AND q.observed_at<=statement_timestamp() AND q.expires_at>statement_timestamp()
      WHERE e.owner_user_id='owner' AND e.machine_id='m1' AND e.harness IN ('grok','claude') ORDER BY e.harness`);
    assert.deepEqual(joined.rows.map((r) => [r.harness, r.remaining === null ? null : Number(r.remaining)]), [["claude", null], ["grok", 0]]);

    // Usage-limit holds, retained windows, expired detail, and hold duration bounds
    await sql(`DELETE FROM control.registration_quota_observations`);
    const limit = (input) => database.transaction({}, (tx) => recordRegistrationUsageLimit(tx, { ownerUserId: "owner", machineId: "m1", ...input }));
    const hours = (v) => Date.now() + v * 3_600_000;
    const near = (iso, expected) => Math.abs(Date.parse(iso) - expected) < 120_000;
    const reported = await limit({ harness: "claude", resetsAt: new Date(hours(2)).toISOString() });
    assert.equal(reported.quotaPoolId, "shared-claude");
    assert.ok(near(reported.limitedUntil, hours(2)));
    const held = (await sql(`SELECT remaining,source,windows_json FROM control.registration_quota_observations
      WHERE owner_user_id='owner' AND quota_pool_id='shared-claude'`)).rows;
    assert.deepEqual(held.map((r) => [Number(r.remaining), r.source, r.windows_json]), [[0, "daemon", null]]);
    const heldProj = await readRegistrationQuotaState(database, [key, shared], "held-projection");
    assert.equal(heldProj.get(registrationQuotaKey(key)).quotaState, "exhausted");
    assert.deepEqual(heldProj.get(registrationQuotaKey(key)), heldProj.get(registrationQuotaKey(shared)));
    assert.equal(heldProj.get(registrationQuotaKey(key)).quotaUsages[0].label, undefined);

    const windows = [
      { label: "5h", usedPercent: 100, resetAt: new Date(hours(2)).toISOString() },
      { label: "1w", usedPercent: 30, resetAt: new Date(hours(24)).toISOString() },
    ];
    await sql(`UPDATE control.registration_quota_observations SET windows_json=$1::jsonb,source='provider',
      account_json='{"allowed":true}'::jsonb WHERE owner_user_id='owner' AND quota_pool_id='shared-claude'`, [JSON.stringify(windows)]);
    await limit({ harness: "claude" });
    const retained = (await sql(`SELECT remaining,windows_json,account_json FROM control.registration_quota_observations
      WHERE owner_user_id='owner' AND quota_pool_id='shared-claude'`)).rows[0];
    assert.deepEqual(retained.windows_json, windows);
    assert.equal(Number(retained.remaining), 0);
    assert.equal(retained.account_json, null);
    assert.equal((await readRegistrationQuotaState(database, [key], "retained")).get(registrationQuotaKey(key)).quotaState, "exhausted");

    await sql(`UPDATE control.registration_quota_observations SET windows_json=$1::jsonb
      WHERE owner_user_id='owner' AND quota_pool_id='shared-claude'`, [JSON.stringify(windows.map((w) => ({ ...w, usedPercent: 20 })))]);
    await limit({ harness: "claude" });
    const routingHold = (await sql(`SELECT source,remaining,observed_at::text,expires_at::text,windows_json
      FROM control.registration_quota_observations WHERE owner_user_id='owner' AND quota_pool_id='shared-claude'`)).rows[0];
    assert.equal(registrationQuotaReading(routingHold).remainingPercent, 0);
    assert.equal(registrationQuotaReading({ ...routingHold, source: "provider" }).remainingPercent, 80);

    await sql(`UPDATE control.registration_quota_observations SET observed_at=now()-interval '2 seconds',
      expires_at=now()-interval '1 second' WHERE owner_user_id='owner' AND quota_pool_id='shared-claude'`);
    await limit({ harness: "claude" });
    assert.equal((await sql(`SELECT windows_json FROM control.registration_quota_observations
      WHERE owner_user_id='owner' AND quota_pool_id='shared-claude'`)).rows[0].windows_json, null);

    for (const [resetsAt, expectedHours] of [
      [undefined, 1],
      [new Date(hours(-1)).toISOString(), 1 / 12],
      [new Date(hours(24 * 30)).toISOString(), 24 * 7],
      ["not a time", 1],
    ]) {
      assert.ok(near((await limit({ harness: "grok", ...(resetsAt === undefined ? {} : { resetsAt }) })).limitedUntil, hours(expectedHours)));
    }
    assert.equal(await limit({ harness: "unregistered" }), undefined);
  } finally {
    await close();
  }
});

integration("live account-only probe recovers a usage hold without overriding billing or stale fences, and allowed balance lifts billing holds", async () => {
  const { sql, rewrite, close } = await registrationQuotaSchema("quota_recovery_and_balance");
  try {
    await sql(`INSERT INTO data.machine_daemons VALUES ('d1','owner','m1','h1','online','["machine_quota_probe_v2"]',3)`);
    await seedRegistrations(sql, [["m1", "grok"], ["m1", "deepseek"], ["m1", "other"]]);
    const database = postgresConnections(undefined, { rewrite });
    const key = { ownerUserId: "owner", machineId: "m1", harness: "grok" };
    const resetAt = new Date(Date.now() + 86_400_000).toISOString();
    const hold = (billingRefusal) => database.transaction({}, (tx) => recordRegistrationUsageLimit(tx, { ...key, resetsAt: resetAt, billingRefusal }));
    await hold(false);
    const [{ targetId, configurationDigest }] = await registrationQuotaProbeTargets(database, { requestId: "recovery", registrations: [key] });
    const target = { targetId, configurationDigest };
    const probe = (fresh, age, percent) => {
      const issued = { requestId: "live", connectionEpoch: 3, targets: [target], ...(fresh ? { fresh } : {}) };
      return database.transaction({}, (tx) => recordRegistrationQuotaProbeResult(tx, {
        ...key, hostId: "h1", issued, now: Date.now(),
        result: {
          requestId: "live", connectionEpoch: 3,
          results: [{ ...target, status: "observed", quotaSource: "provider_api",
            quotaObservedAt: new Date(Date.now() - age).toISOString(), quotaUsages: [{ percent, resetAt }] }],
        },
      }));
    };
    const remaining = async () => registrationQuotaReading((await sql(
      "SELECT * FROM control.registration_quota_observations WHERE quota_pool_id='registration:m1:grok'",
    )).rows[0])?.remainingPercent;

    await probe(true, 60_000, 1);
    await probe(false, 0, 1);
    assert.equal(await remaining(), 0);
    await probe(true, 0, 1);
    assert.equal(await remaining(), 99);
    await probe(true, 60_000, 100);
    assert.equal(await remaining(), 99);
    await hold(true);
    await probe(true, 0, 1);
    assert.equal(await remaining(), 0);

    // Balance reading lifting vs retaining an account billing hold
    for (const harness of ["deepseek", "other"]) {
      await sql(`INSERT INTO control.registration_quota_observations
        (owner_user_id,quota_pool_id,remaining,observed_at,expires_at,source,windows_json,account_json,
          scoped_windows_json,scoped_observed_at,scoped_expires_at)
        VALUES ('owner',$1,0,now()-interval '6 days',now()+interval '359 days','daemon',NULL,'{"billingRefusal":true}'::jsonb,NULL,NULL,NULL)`,
      [`registration:m1:${harness}`]);
    }
    const now = Date.now();
    const reading = (quotaAccount) => routingQuotaRecord({
      quotaSource: "provider_api", quotaObservedAt: new Date(now).toISOString(), quotaUsages: [], quotaAccount,
    }, now);
    await database.transaction({}, async (tx) => {
      await upsertRegistrationQuotaObservation(tx, {
        ownerUserId: "owner", quotaPoolId: "registration:m1:deepseek",
        record: reading({ allowed: true, credits: { balance: 19.99, currency: "CNY" } }),
      });
      await upsertRegistrationQuotaObservation(tx, {
        ownerUserId: "owner", quotaPoolId: "registration:m1:other",
        record: reading({ allowed: false, credits: { balance: 0, currency: "CNY" } }),
      });
    });
    const readRow = async (h) => (await sql(`SELECT source,remaining,expires_at,account_json
      FROM control.registration_quota_observations WHERE owner_user_id='owner' AND quota_pool_id=$1`, [`registration:m1:${h}`])).rows[0];
    const lifted = await readRow("deepseek");
    assert.equal(lifted.source, "provider");
    assert.equal(isRegistrationBillingRefusalRow(lifted), false);
    assert.deepEqual(lifted.account_json, { allowed: true, credits: { balance: 19.99, currency: "CNY" } });
    assert.ok(new Date(lifted.expires_at).getTime() < now + 24 * 3600_000);
    const kept = await readRow("other");
    assert.equal(kept.source, "daemon");
    assert.equal(isRegistrationBillingRefusalRow(kept), true);
  } finally {
    await close();
  }
});

integration("quota probe recent-command throttle stays bounded by its partial index as command history grows", async () => {
  const isolated = await isolatedPostgres("quota_probe_cmd_index");
  const { client } = isolated;
  try {
    const owner = "owner-qp";
    const machines = ["machine-a", "machine-b"];
    const harnesses = ["claude", "codex", "antigravity", "opencode", "grok", "cursor", "kimi", "cline", "copilot", "devin"];
    const registrations = [];
    for (const machineId of machines) {
      await client.query(`INSERT INTO data.machine_daemons
        (daemon_id,owner_user_id,owner_email,machine_id,version,hostname,status,capabilities_json,connection_epoch,metadata_json,created_at,updated_at)
        VALUES ($1,$2,'owner@example.test',$3,1,$4,'online','["machine_quota_probe_v2"]'::jsonb,1,'{}'::jsonb,now(),now())`,
      [`d-${machineId}`, owner, machineId, `host-${machineId}`]);
      await client.query("INSERT INTO control.machine_execution_capacity VALUES ($1,$2,8,1,now())", [owner, machineId]);
      for (const harness of harnesses) {
        registrations.push({ ownerUserId: owner, machineId, harness });
        await client.query("INSERT INTO data.agent_registrations (owner_user_id,machine_id,harness,version,created_at,updated_at) VALUES ($1,$2,$3,1,now(),now())", [owner, machineId, harness]);
        await client.query(`INSERT INTO control.agent_registration_environments (owner_user_id,machine_id,harness,declaration_json,version,updated_at)
          VALUES ($1,$2,$3,'{"enabled":true}'::jsonb,1,now())`, [owner, machineId, harness]);
      }
    }
    await client.query(`INSERT INTO data.machine_daemon_commands
      (command_id,owner_user_id,machine_id,command_type,status,attempts,version,payload_json,available_at,expires_at,created_at,updated_at)
      SELECT 'hist-cmd-'||g,$1,CASE WHEN g%2=0 THEN 'machine-a' ELSE 'machine-b' END,
        CASE WHEN g%6=0 THEN 'quota_probe' WHEN g%3=0 THEN 'harness_action' ELSE 'spawn' END,
        CASE WHEN g%50=0 THEN 'failed' WHEN g%10=0 THEN 'pending' ELSE 'completed' END,
        1,1,jsonb_build_object('pad',repeat('x',400)),
        now()-((g+300)||' seconds')::interval,now()+interval '1 day',
        now()-((g+300)||' seconds')::interval,now()-((g+300)||' seconds')::interval
      FROM generate_series(1,6000) g`, [owner]);
    await client.query("VACUUM ANALYZE data.machine_daemon_commands");
    await client.query("ANALYZE data.machine_daemons; ANALYZE control.agent_registration_environments;");

    const rawDb = createAuthorityDatabase({ connectionString: isolated.url.toString(), shardId: "shard-0" });
    const spy = captureQuery(rawDb, "registration_quota_probe_daemons_v11");
    assert.equal((await registrationQuotaProbeTargets(spy.database, { requestId: "qp-plan-unthrottled", registrations, probedWithinMs: 60_000 })).length, 20);
    assert.ok(spy.captured);
    for (const generic of [false, true]) {
      const { nodes } = await explainPlanNodes(client, spy.captured.text, spy.captured.values, {
        generic, ...(generic ? { statementName: "quota_probe_plan_generic" } : {}),
      });
      const cmdNodes = nodes.filter((n) => n["Relation Name"] === "machine_daemon_commands");
      assert.ok(cmdNodes.length > 0);
      for (const node of cmdNodes) {
        assert.notEqual(node["Node Type"], "Seq Scan");
        assert.equal(node["Index Name"], "machine_daemon_commands_quota_probe_idx");
        assert.ok((node["Shared Hit Blocks"] ?? 0) + (node["Shared Read Blocks"] ?? 0) <= 120);
      }
    }
    await client.query(`INSERT INTO data.machine_daemon_commands
      (command_id,owner_user_id,machine_id,command_type,status,attempts,version,payload_json,available_at,expires_at,created_at,updated_at)
      VALUES ('recent-qp',$1,'machine-a','quota_probe','pending',0,1,'{}'::jsonb,now(),now()+interval '5 minutes',now()-interval '10 seconds',now())`, [owner]);
    const throttled = await registrationQuotaProbeTargets(spy.database, { requestId: "qp-plan-throttled", registrations, probedWithinMs: 60_000 });
    assert.equal(throttled.length, 10);
    assert.ok(throttled.every((t) => t.machineId === "machine-b"));
  } finally {
    await isolated.close();
  }
});

integration("missing sign-in grant, account switches, and scoped billing migration maintain refusal holds without leaking prior readings", async () => {
  assert.ok(url);
  const { sql, rewrite, close } = await registrationQuotaSchema("registration_quota_access_grant");
  try {
    await sql("ALTER TABLE data.machine_daemons ADD COLUMN metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb");
    await seedRegistrations(sql, [["m1", "cursor"], ["m2", "cursor"], ["m3", "cursor"], ["m1", "grok"], ["m1", "deepseek"]]);
    const reading = `'[{"label":"1mo","usedPercent":40}]'::jsonb`;
    await sql(`INSERT INTO control.registration_quota_observations
      (owner_user_id,quota_pool_id,remaining,observed_at,expires_at,source,windows_json,account_json,
        scoped_windows_json,scoped_observed_at,scoped_expires_at) VALUES
      ('owner','registration:m1:cursor',60,now()-interval '1 minute',now()+interval '10 minutes','provider',${reading},NULL,
        '[{"scope":"Auto","usedPercent":40}]'::jsonb,now()-interval '1 minute',now()+interval '10 minutes'),
      ('owner','registration:m1:grok',60,now()-interval '1 minute',now()+interval '10 minutes','provider',${reading},NULL,NULL,NULL,NULL),
      ('owner','registration:m2:cursor',60,now()-interval '1 minute',now()+interval '10 minutes','provider',${reading},
        '{"billingRefusalScopes":{"API":{"observedAt":"2026-11-24T00:00:00Z","expiresAt":"2027-11-24T00:00:00Z"}}}'::jsonb,
        '[{"scope":"API","usedPercent":100}]'::jsonb,now()-interval '1 minute',now()+interval '10 minutes'),
      ('owner','registration:m3:cursor',0,now()-interval '1 minute',now()+interval '1 hour','daemon',NULL,NULL,NULL,NULL,NULL)`);

    const database = postgresConnections(undefined, { rewrite });
    const readPool = async (pool) => (await sql(`SELECT ${QUOTA_COLUMNS},expires_at>statement_timestamp() AS current
      FROM control.registration_quota_observations WHERE owner_user_id='owner' AND quota_pool_id=$1`, [pool])).rows[0];
    const applyAction = (machineId, hostId, result, at = new Date().toISOString()) => database.transaction({}, (tx) =>
      recordHarnessActionInventory(tx, { ownerUserId: "owner", machineId, hostId, at, result }));

    // Probe reports not_granted for m1 cursor -> drops m1 cursor only
    const target = { targetId: "registration:cursor", configurationDigest: "c".repeat(64) };
    await database.transaction({}, (tx) => recordRegistrationQuotaProbeResult(tx, {
      ownerUserId: "owner", machineId: "m1", hostId: "h1", now: Date.now(),
      issued: { requestId: "probe-1", connectionEpoch: 7, accessGrants: true, targets: [target] },
      result: { requestId: "probe-1", connectionEpoch: 7, results: [{ ...target, status: "unavailable", reason: "not_granted" }] },
    }));
    assert.equal(await readPool("registration:m1:cursor"), undefined);
    assert.ok(await readPool("registration:m1:grok"));

    // Revoking via action keeps scoped billing hold (m2) and daemon usage hold (m3)
    const offAction = { presetId: "cursor", action: "quota_access_off", status: "succeeded",
      item: { id: "cursor", installed: true, probeStatus: "ok", version: "1", quotaAccess: "not_granted" } };
    await applyAction("m2", "h2", offAction);
    const held2 = await readPool("registration:m2:cursor");
    assert.deepEqual([held2.windows_json, held2.scoped_windows_json, held2.current], [null, null, false]);
    assert.deepEqual(Object.keys(held2.account_json), ["billingRefusalScopes"]);
    await applyAction("m3", "h3", offAction);
    const held3 = await readPool("registration:m3:cursor");
    assert.deepEqual([held3.source, Number(held3.remaining)], ["daemon", 0]);

    // Account billing hold + grant windows -> revoke drops windows, login_finish/logout/local account switch clear hold
    await sql(`INSERT INTO control.registration_quota_observations
      (owner_user_id,quota_pool_id,remaining,observed_at,expires_at,source,windows_json,account_json,
        scoped_windows_json,scoped_observed_at,scoped_expires_at) VALUES
      ('owner','registration:m1:cursor',0,now()-interval '5 days',now()+interval '360 days','daemon',NULL,'{"billingRefusal":true}'::jsonb,
        '[{"label":"1mo","scope":"Auto","usedPercent":27,"resetAt":"2099-01-01T00:00:00Z"}]'::jsonb,
        now()-interval '1 minute',now()+interval '14 minutes')`);
    assert.equal(liveQuota(await readPool("registration:m1:cursor")).quota.windows?.length, 1);
    assert.deepEqual(await applyAction("m1", "h1", offAction), { quotaCleared: 1 });
    const afterOff = await readPool("registration:m1:cursor");
    assert.deepEqual([afterOff.source, Number(afterOff.remaining), afterOff.scoped_windows_json], ["daemon", 0, null]);
    assert.equal(liveQuota(afterOff).quota.windows, undefined);
    assert.deepEqual(liveQuota(afterOff).quota.account, { allowed: false });

    assert.deepEqual(await applyAction("m1", "h1", {
      presetId: "cursor", action: "login_finish", status: "succeeded",
      login: { state: "signed_in", flow: "device_code" },
      item: { id: "cursor", installed: true, probeStatus: "ok", version: "1", login: "signed_in" },
    }), { quotaCleared: 1, quotaProbeHarness: "cursor" });
    assert.equal(await readPool("registration:m1:cursor"), undefined);

    await sql(`INSERT INTO control.registration_quota_observations
      (owner_user_id,quota_pool_id,remaining,observed_at,expires_at,source,windows_json)
      VALUES ('owner','registration:m1:cursor',40,now()-interval '1 minute',now()+interval '14 minutes','provider',
        '[{"label":"1mo","usedPercent":60,"resetAt":"2099-01-01T00:00:00Z"}]'::jsonb)`);
    assert.deepEqual(await applyAction("m1", "h1", {
      presetId: "cursor", action: "logout", status: "succeeded",
      item: { id: "cursor", installed: true, probeStatus: "ok", version: "1", login: "signed_out" },
    }), { quotaCleared: 1 });
    assert.equal(await readPool("registration:m1:cursor"), undefined);

    await sql(`INSERT INTO data.machine_daemons
      (daemon_id,owner_user_id,machine_id,hostname,status,capabilities_json,connection_epoch,metadata_json)
      VALUES ('d1','owner','m1','h1','online','["machine_harness_inventory_v1"]'::jsonb,1,$1::jsonb)`, [JSON.stringify({
      harnesses: { schemaVersion: 1, capturedAt: "2026-12-03T15:40:00.000Z",
        items: [{ id: "cursor", installed: true, probeStatus: "ok", version: "1", login: "signed_in", loginAccount: "old@example.com", quotaAccess: "granted" }] },
    })]);
    await sql(`INSERT INTO control.registration_quota_observations (owner_user_id,quota_pool_id,remaining,observed_at,expires_at,source)
      VALUES ('owner','registration:m1:cursor',0,now()-interval '1 minute',now()+interval '14 minutes','daemon')`);
    assert.deepEqual(await applyAction("m1", "h1", {
      presetId: "cursor", action: "refresh", status: "succeeded",
      inventory: { schemaVersion: 1, capturedAt: "2026-12-03T15:46:00.000Z",
        items: [{ id: "cursor", installed: true, probeStatus: "ok", version: "1", login: "signed_in", loginAccount: "new@example.com", quotaAccess: "granted" }] },
    }, "2026-12-03T15:46:00.000Z"), { quotaCleared: 1, quotaProbeHarness: "cursor" });
    assert.equal(await readPool("registration:m1:cursor"), undefined);

    // Pre-scope Cursor billing hold migration 0274 runs idempotently and spares prepaid DeepSeek holds
    await sql("DELETE FROM control.registration_quota_observations");
    for (const h of ["cursor", "deepseek"]) {
      await sql(`INSERT INTO control.registration_quota_observations
        (owner_user_id,quota_pool_id,remaining,observed_at,expires_at,source,windows_json,account_json)
        VALUES ('owner',$1,0,'2026-11-19T21:57:20Z','2027-11-19T21:57:20Z','daemon',NULL,'{"billingRefusal":true}'::jsonb)`,
      [`registration:m1:${h}`]);
    }
    const migration = await readFile(new URL("../migrations/0274_contract_cursor_billing_holds_scoped.sql", import.meta.url), "utf8");
    for (let i = 0; i < 2; i++) await sql(`BEGIN; ${migration} COMMIT;`);
    const cursor = await readPool("registration:m1:cursor");
    assert.equal(cursor.source, "provider");
    assert.deepEqual(cursor.account_json, {
      billingRefusalScopes: { API: { observedAt: "2026-11-19T21:57:20+00:00", expiresAt: "2027-11-19T21:57:20+00:00" } },
    });
    assert.equal(registrationQuotaVerdict(cursor, { quotaScopes: ["Auto"] }).state, "unknown");
    assert.equal(registrationQuotaVerdict(cursor, { quotaScopes: ["API"] }).state, "usedUp");
    assert.equal(liveQuota(cursor).quota, undefined);
    const deepseek = await readPool("registration:m1:deepseek");
    assert.equal(deepseek.source, "daemon");
    assert.deepEqual(liveQuota(deepseek).quota.account, { allowed: false });
  } finally {
    await close();
  }
});
