import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { describe } from "node:test";
import { Client } from "pg";

import {
  MachineIdentityAdoptionError,
  MachineNameError,
  PostgresMachineControlRepository,
  adoptLegacyMachineIds,
  createAuthorityDatabase,
  databaseFailureEvidence,
  getMachineName,
  maintainMachineResourceHistory,
  nameMachine,
  pruneMachineTurnTimings,
  readMachineResourceHistory,
  recordMachineTurnTiming,
  rejoinMachine,
  renameMachine,
  retireMachine,
} from "../dist/index.js";
import { machineResourceHistoryInsert, machineResourceHistorySamples } from "../dist/machine-control.js";
import { ensureMachineName, requireMachineName } from "../dist/machine-names.js";
import { PostgresMachineRunTerminalReportRepository, recordMachineRunTerminalReport } from "../dist/machine-run-terminal-reports.js";
import { PostgresMachineLifecycleRepository } from "../dist/runtime-lifecycle-control.js";
import { historicalDaemonIds } from "./machine-identity.fixture.mjs";
import {
  assertMigrationTooLarge,
  connectionString as url,
  integration,
  isolatedPostgres,
  postgresConnections,
  postgresDatabase,
  postgresDiagnosticClients,
} from "./postgres-database.fixture.mjs";
import { activePlacementRow, planNodes } from "./recording-database.fixture.mjs";
import { parseLifecycleOptions, runLifecycleMaintenance } from "../scripts/postgres-lifecycle-maintenance.mjs";

const HOUR = 3_600_000;
const DAY = 86_400_000;
const readMigration = (name) => readFile(new URL(`../migrations/${name}.sql`, import.meta.url), "utf8");

async function withIso(prefix, opts, fn) {
  const fixture = await isolatedPostgres(prefix, opts);
  try {
    return await fn(fixture);
  } finally {
    await fixture.client.query("ROLLBACK").catch(() => {});
    await fixture.close();
  }
}

describe("machine operations postgres", { concurrency: 4 }, () => {
  integration("lifecycle removes Machine daemon commands past expiry+creation and scans via expiry index", async () => {
    await withIso("command_retention", {}, async ({ client, run }) => {
      const rows = [
        { id: "old-spawn", kind: "spawn", created: 24 * 40, expired: 24 * 10 },
        { id: "old-probe", kind: "quota_probe", created: 24 * 8, expired: 24 * 8 },
        { id: "recent-release", kind: "harness_action", created: 2, expired: 1.8 },
        { id: "six-days-expired", kind: "text_task", created: 24 * 6, expired: 24 * 6 },
        { id: "live-stop", kind: "stop", created: 24 * 20, expired: -24 * 10 },
      ];
      await client.query(`INSERT INTO data.machine_daemon_commands
          (command_id,owner_user_id,machine_id,command_type,payload_json,status,attempts,version,created_at,updated_at,expires_at)
        SELECT id,'owner','machine',kind,'{}','completed',1,1,
          now()-created*interval '1 hour',now()-created*interval '1 hour',now()-expired*interval '1 hour'
        FROM jsonb_to_recordset($1::jsonb) AS row(id text,kind text,created numeric,expired numeric)`, [JSON.stringify(rows)]);
      const dry = await runLifecycleMaintenance(client, parseLifecycleOptions(["--dry-run"]));
      assert.equal(dry.before.expiredMachineDaemonCommandRowsCapped, 2);
      assert.equal(dry.deletedExpiredMachineDaemonCommands, 0);
      const opts = parseLifecycleOptions(["--batch-size=1", "--max-rows=10"]);
      assert.equal((await runLifecycleMaintenance(client, opts)).deletedExpiredMachineDaemonCommands, 2);
      assert.equal((await runLifecycleMaintenance(client, opts)).deletedExpiredMachineDaemonCommands, 0);
      assert.deepEqual((await run("SELECT command_id FROM data.machine_daemon_commands ORDER BY command_id")).map((r) => r.command_id),
        ["live-stop", "recent-release", "six-days-expired"]);
    });

    await withIso("command_expiry_plan", {}, async ({ client }) => {
      await client.query(`INSERT INTO data.machine_daemon_commands
          (command_id,owner_user_id,machine_id,command_type,payload_json,status,attempts,version,created_at,updated_at,expires_at)
        SELECT 'live-'||n,'owner','machine','spawn','{}','completed',1,1,now(),now(),now()+interval '30 days'
        FROM generate_series(1,20000) n`);
      await client.query("ANALYZE data.machine_daemon_commands");
      const deletes = [];
      const recording = { query: (text, values) => {
        if (text.includes("DELETE FROM data.machine_daemon_commands")) deletes.push(text);
        return client.query(text, values);
      } };
      await runLifecycleMaintenance(recording, parseLifecycleOptions(["--max-rows=10"]));
      assert.equal(deletes.length, 1);
      const plan = (await client.query(`EXPLAIN (FORMAT JSON) ${deletes[0]}`, [1_000])).rows[0]["QUERY PLAN"][0].Plan;
      const reads = [...planNodes(plan)].filter((n) => n["Relation Name"] === "machine_daemon_commands" && n["Node Type"] !== "ModifyTable");
      assert.ok(reads.some((n) => n["Index Name"] === "machine_daemon_commands_expiry_idx" && /expires_at/.test(n["Index Cond"] ?? "")));
      assert.ok(!reads.some((n) => n["Node Type"] === "Seq Scan"));
    });
  });

  integration("scope lock diagnostics retain blocker across replay, and daemon commands lock without metadata bytes", async () => {
    await withIso("machine_scope_lock", {}, async ({ client: holder, url: dbUrl }) => {
      const diagnostics = postgresDiagnosticClients();
      const observations = [];
      const db = createAuthorityDatabase({
        connectionString: dbUrl.toString(), shardId: "shard-0", applicationName: "xmatrix-hub-machine-control",
        lockTimeoutMs: 1500, sessionObserver: (p) => observations.push(p), clientFactory: diagnostics.clientFactory,
      });
      const controls = new PostgresMachineControlRepository(db);
      const route = { ownerUserId: "private-owner", ownerEmail: "private@example.test",
        machineId: `machine:${"a".repeat(64)}`, hostId: "private-host", daemonId: "private-daemon" };
      const principal = { kind: "machine", id: `machine-daemon:${route.ownerUserId}:${route.machineId}`,
        ownerUserId: route.ownerUserId, machineId: route.machineId };
      const report = (seq) => controls.command({
        ...route, commandId: `private-report-${seq}`, action: "report", eventType: "machine_run_snapshot",
        connectionEpoch: 1, metadata: {}, capabilities: [], principal,
        payload: { type: "machine_run_snapshot", snapshotComplete: false, registryConnectionEpoch: 1, registrySequence: seq, runs: [] },
      });
      await controls.command({ ...route, commandId: "private-enroll", action: "enroll", metadata: {}, capabilities: [],
        payload: { source: "credential-issuance" }, principal: { kind: "user", id: route.ownerUserId } });
      await controls.command({ ...route, commandId: "private-connect", action: "connect", metadata: {}, capabilities: [], payload: {}, principal });
      const before = (await holder.query("SELECT to_jsonb(d) AS value FROM data.machine_daemons d")).rows;

      for (const seq of [1, 2]) {
        diagnostics.unavailable = seq === 2;
        await holder.query("BEGIN; SET LOCAL application_name='xmatrix-hub-machine-control machine-control.claim'");
        await holder.query("SELECT pg_advisory_xact_lock(hashtextextended('machine-control:'||$1||':'||$2,0))", [route.ownerUserId, route.machineId]);
        await assert.rejects(report(seq), (err) => {
          assert.equal(err.code, "55P03");
          const attempts = databaseFailureEvidence(err);
          assert.equal(attempts.length, 2);
          assert.deepEqual(attempts.map((i) => i.code), ["55P03", "55P03"]);
          const [ev] = attempts;
          assert.equal(ev.operation, "machine-control.report");
          assert.equal(ev.queryName, "machine_control_scope_lock_v2");
          assert.equal(ev.lockWait?.status, diagnostics.unavailable ? "unavailable" : "sampled");
          if (!diagnostics.unavailable) {
            assert.equal(ev.lockWait.waiter.owner, "op:machine-control.report");
            assert.equal(ev.lockWait.waiter.wait, "Lock");
            assert.equal(ev.lockWait.blockers.length, 1);
            assert.equal(ev.lockWait.blockers[0].owner, "op:machine-control.claim");
            assert.equal(ev.lockWait.blockers[0].state, "idle in transaction");
            assert.equal(ev.lockWait.blockers[0].wait, "Client");
            assert.ok(ev.lockWait.blockers[0].ageMs > 0);
          }
          assert.doesNotMatch(JSON.stringify(ev), /private|SELECT|postgres:\/\//u);
          return true;
        });
        await holder.query("ROLLBACK");
        assert.deepEqual((await holder.query("SELECT to_jsonb(d) AS value FROM data.machine_daemons d")).rows, before);
      }
      assert.equal(observations.filter((p) => p.operation === "machine-control.report").length, 4);
      assert.equal(diagnostics.attempts, 4);
      diagnostics.unavailable = false;
      assert.equal((await report(3)).connectionEpoch, 1);
      assert.equal(diagnostics.attempts, 4);
    });

    await withIso("machine_lock_bytes", {}, async ({ client, url: dbUrl }) => {
      const observations = [];
      const db = createAuthorityDatabase({
        connectionString: dbUrl.toString(), shardId: "shard-0",
        applicationName: "xmatrix-hub-machine-control", observer: (p) => observations.push(p),
      });
      const controls = new PostgresMachineControlRepository(db);
      const route = { ownerUserId: "owner", ownerEmail: "owner@example.test",
        machineId: `machine:${"b".repeat(64)}`, hostId: "host", daemonId: "daemon" };
      const principal = { kind: "machine", id: `machine-daemon:${route.ownerUserId}:${route.machineId}`,
        ownerUserId: route.ownerUserId, machineId: route.machineId };
      await controls.command({ ...route, commandId: "enroll", action: "enroll", metadata: {}, capabilities: [],
        payload: { source: "credential-issuance" }, principal: { kind: "user", id: route.ownerUserId } });
      await controls.command({ ...route, commandId: "connect", action: "connect", metadata: {}, capabilities: [], payload: {}, principal });
      await client.query("UPDATE data.machine_daemons SET metadata_json=metadata_json||jsonb_build_object('harnesses',$1::jsonb)",
        [JSON.stringify({ capturedAt: "2026-11-04T00:00:00.000Z", items: [{ id: "x".repeat(65_536) }] })]);
      const connected = await controls.command({ ...route, commandId: "reconnect", action: "connect", metadata: {}, capabilities: [], payload: {}, principal });
      assert.equal(connected.daemon.metadata.harnesses.items[0].id.length, 65_536);
      observations.length = 0;
      await controls.command({
        ...route, commandId: "report", action: "report", eventType: "machine_run_snapshot",
        connectionEpoch: Number(connected.connectionEpoch), metadata: {}, capabilities: [], principal,
        payload: { type: "machine_run_snapshot", snapshotComplete: false, registryConnectionEpoch: 1, registrySequence: 1, runs: [] },
      });
      const lock = observations.find((p) => p.queryName.startsWith("machine_control_daemon_lock_"));
      assert.ok(lock && lock.resultBytes > 0 && lock.resultBytes < 2048);
    });
  });

  integration("pre-SHA enrollment recovery preserves fences, rolls back conflicts and serializes retries", () =>
    withIso("enroll", { shard: true }, async ({ client, session }) => {
      const controls = new PostgresMachineControlRepository(session);
      const ownerUserId = "owner", machineId = `machine:${"a".repeat(64)}`, hostId = "Workstation";
      const { oldId, daemonId } = historicalDaemonIds(ownerUserId, machineId, hostId);
      const input = {
        commandId: "historical-enrollment", action: "enroll", ownerUserId, ownerEmail: "owner@example.test",
        machineId, hostId, daemonId: oldId, metadata: {}, capabilities: [],
        payload: { source: "credential-issuance" }, principal: { kind: "user", id: ownerUserId },
      };
      await controls.command(input);
      await client.query("UPDATE data.machine_daemons SET connection_epoch=19 WHERE daemon_id=$1", [oldId]);
      await client.query(`INSERT INTO data.machine_daemon_activations
        (daemon_id,transaction_id,transaction_nonce_sha256,artifact_sha256,source_connection_epoch,
         provisional_connection_epoch,phase,expected_run_ids_json,expected_run_set_digest,version,created_at,updated_at)
        VALUES ($1,'activation',$2,$2,19,20,'activation_prepared','[]',$2,7,now(),now())`, [oldId, "b".repeat(64)]);
      const before = (await client.query("SELECT * FROM data.machine_daemon_activations WHERE daemon_id=$1", [oldId])).rows[0];
      await client.query("UPDATE data.machine_daemon_control_audit SET owner_user_id='other' WHERE command_id=$1", [input.commandId]);
      await assert.rejects(controls.command({ ...input, daemonId }), (e) => e.code === "idempotency_mismatch");
      assert.deepEqual((await client.query("SELECT daemon_id FROM data.machine_daemons")).rows, [{ daemon_id: oldId }]);
      assert.deepEqual((await client.query("SELECT * FROM data.machine_daemon_activations")).rows, [before]);
      await client.query("UPDATE data.machine_daemon_control_audit SET owner_user_id=$1 WHERE command_id=$2", [ownerUserId, input.commandId]);
      const [first, replay] = await Promise.all([controls.command({ ...input, daemonId }), controls.command({ ...input, daemonId })]);
      assert.equal(first.daemon.id, daemonId);
      assert.equal(first.connectionEpoch, 19);
      assert.equal(first.audit.recovered, true);
      assert.deepEqual(replay, first);
      assert.deepEqual((await client.query("SELECT * FROM data.machine_daemon_activations")).rows, [{ ...before, daemon_id: daemonId }]);
      assert.deepEqual((await client.query("SELECT daemon_id FROM data.machine_daemons")).rows, [{ daemon_id: daemonId }]);
      await assert.rejects(controls.command({
        ...input, commandId: "connect", action: "connect", daemonId,
        principal: { kind: "machine", id: `machine-daemon:${ownerUserId}:${machineId}:${hostId}`, ownerUserId, machineId, hostId },
      }), (e) => e.code === "machine_daemon_activation_in_progress");
    }));

  integration("hostname backfill preserves observations and Space audit scope, and refuses oversized rewrites", () =>
    withIso("hostname_backfill", { migrate: false, runtimeRole: false }, async ({ client }) => {
      const migration = await readMigration("0132_contract_copy_machine_hostname");
      await client.query(`CREATE SCHEMA data;
        CREATE TABLE data.machine_daemons (daemon_id text PRIMARY KEY,host_id text,host_name text,hostname text);
        CREATE TABLE data.workspaces (id text PRIMARY KEY,metadata_json jsonb);
        CREATE TABLE data.runs (id text PRIMARY KEY,metadata_json jsonb);
        CREATE TABLE data.secret_grant_audit (command_id text PRIMARY KEY,action text,machine_id text,host_id text,space_id text);
        INSERT INTO data.machine_daemons SELECT 'daemon:'||n,'legacy-host','observed-host',NULL FROM generate_series(1,1001) n;
        INSERT INTO data.machine_daemons VALUES ('kept','old','old','current');
        INSERT INTO data.workspaces VALUES ('one','{"machineId":"machine:one","hostId":"legacy","hostName":"observed"}'),
          ('kept','{"hostname":"current","hostId":"old"}'),('missing','{"machineId":"machine:two"}');
        INSERT INTO data.runs VALUES ('one','{"machineId":"machine:one","hostId":"legacy","executionKey":"execution:one"}');
        INSERT INTO data.secret_grant_audit VALUES ('space','space_read',NULL,'space:one',NULL),
          ('machine','grant','machine:one','hostname',NULL),('kept','space_read',NULL,'old','space:kept');`);
      for (let i = 0; i < 2; i++) { await client.query("BEGIN"); await client.query(migration); await client.query("COMMIT"); }
      assert.equal((await client.query("SELECT count(*)::int AS n FROM data.machine_daemons WHERE hostname='observed-host'")).rows[0].n, 1001);
      assert.equal((await client.query("SELECT hostname FROM data.machine_daemons WHERE daemon_id='kept'")).rows[0].hostname, "current");
      assert.deepEqual((await client.query("SELECT metadata_json FROM data.workspaces WHERE id='one'")).rows[0].metadata_json,
        { machineId: "machine:one", hostId: "legacy", hostName: "observed", hostname: "observed" });
      assert.deepEqual((await client.query("SELECT metadata_json FROM data.runs WHERE id='one'")).rows[0].metadata_json,
        { machineId: "machine:one", hostId: "legacy", hostname: "legacy", executionKey: "execution:one" });
      assert.equal((await client.query("SELECT metadata_json->>'hostname' AS hostname FROM data.workspaces WHERE id='kept'")).rows[0].hostname, "current");
      assert.equal((await client.query("SELECT metadata_json ? 'hostname' AS present FROM data.workspaces WHERE id='missing'")).rows[0].present, false);
      assert.deepEqual((await client.query("SELECT command_id,space_id FROM data.secret_grant_audit ORDER BY command_id")).rows,
        [{ command_id: "kept", space_id: "space:kept" }, { command_id: "machine", space_id: null }, { command_id: "space", space_id: "space:one" }]);
      await client.query("INSERT INTO data.machine_daemons SELECT 'large:'||n,'host',NULL,NULL FROM generate_series(1,100001) n");
      await assertMigrationTooLarge(client, migration, "SELECT count(*)::int AS n FROM data.machine_daemons WHERE hostname IS NULL");
    }));

  integration("legacy Machine ids adopt into the host-derived id and merge on one host", () =>
    withIso("machine_adoption", {}, async ({ client, run }) => {
      const L1 = "machine:11111111-1111-4111-8111-111111111111";
      const L2 = "machine:22222222-2222-4222-8222-222222222222";
      const OTHER = "machine:33333333-3333-4333-8333-333333333333";
      const D = `machine:${"a".repeat(64)}`;
      const dId = (o, m, h) => `daemon:${o}:${m.slice(-4)}:${h}`;
      const ws = (m) => JSON.stringify([m, "/repo"]);
      const limits = (w) => JSON.stringify({ workspaces: [w], models: ["gpt-5"], secrets: [], capabilities: [] });
      for (const [owner, machine, label, host, ord] of [["alice", L1, "First", "studio", 1], ["alice", L2, "Second", "studio", 2], ["bob", OTHER, "Bob", "studio", 3]]) {
        await run("INSERT INTO data.machines (owner_user_id,machine_id,name) VALUES ($1,$2,$3)", [owner, machine, `${label} host`]);
        await run(`INSERT INTO data.machine_daemons (daemon_id,owner_user_id,owner_email,machine_id,hostname,status,
            capabilities_json,metadata_json,connection_epoch,version,created_at,updated_at)
          VALUES ($1,$2,'o@example.test',$3,$4,'offline','[]',$5::jsonb,1,1,now(),now())`,
        [dId(owner, machine, host), owner, machine, host, JSON.stringify({ machineFingerprint: "fp", previous: machine })]);
        await run("INSERT INTO data.agent_registrations VALUES ($1,$2,'codex',1,now(),now())", [owner, machine]);
        await run("INSERT INTO data.space_agent_registrations VALUES ('space',$1,$2,'codex',$3,$4::jsonb,1,now(),now())",
          [owner, machine, label, JSON.stringify({ workspaceReferences: [ws(machine)], secretReferences: [] })]);
        await run(`INSERT INTO data.space_agent_registration_access (space_id,owner_user_id,machine_id,harness,
            grant_state,grant_revision,grant_execution_revision,grant_limits,policy_state,policy_revision,policy_execution_revision,policy_limits,updated_at)
          VALUES ('space',$1,$2,'codex','active',1,1,$3::jsonb,'enabled',1,1,$3::jsonb,now())`, [owner, machine, limits(ws(machine))]);
        await run(`INSERT INTO data.workspaces (workspace_id,owner_user_id,machine_id,canonical_cwd,version,metadata_json,created_at,updated_at)
          VALUES ($1,$2,$3,'/repo',1,$4::jsonb,now(),now())`, [ws(machine), owner, machine, JSON.stringify({ displayName: label })]);
        const runId = `channel:${ord}#1`;
        await run(`INSERT INTO data.runs (run_id,owner_user_id,channel_id,workspace_id,status,version,metadata_json,created_at,updated_at,workspace_machine_id,workspace_canonical_cwd)
          VALUES ($1,$2,'channel',$3,'running',1,$4::jsonb,now(),now(),$5,'/repo')`,
        [runId, owner, ws(machine), JSON.stringify({ machineId: machine, hostId: host }), machine]);
        await run(`INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,
            allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
          VALUES ($1,'space',$2,$3,'codex',$2,$4,repeat('a',64),1,1,1,1,$5::jsonb)`, [runId, owner, machine, `allocation-${label}`, limits(ws(machine))]);
      }
      const db = postgresDatabase(client);
      const adopt = (legacyMachineIds, machineId = D, ownerUserId = "alice") => adoptLegacyMachineIds(db,
        { requestId: randomUUID(), ownerUserId, machineId, legacyMachineIds, daemonId: dId });
      const spelling = async (id) => {
        const tables = await run(`SELECT format('%I.%I', table_schema, table_name) AS name FROM information_schema.tables
          WHERE table_schema IN ('data','control') AND table_type='BASE TABLE' AND table_name <> 'machine_identity_adoptions'`);
        const found = {};
        for (const { name: table } of tables) {
          const [{ count }] = await run(`SELECT count(*)::int AS count FROM ${table} t WHERE strpos(t::text,$1)>0`, [id]);
          if (count) found[table] = count;
        }
        return found;
      };
      assert.deepEqual(await adopt([L1]), { machineId: D, adopted: [L1], reused: [] });
      assert.deepEqual(await spelling(L1), {});
      assert.deepEqual(await adopt([L1, L2]), { machineId: D, adopted: [L2], reused: [L1] });
      assert.deepEqual(await spelling(L2), {});
      assert.deepEqual(await run("SELECT machine_id,harness FROM data.agent_registrations WHERE owner_user_id='alice'"), [{ machine_id: D, harness: "codex" }]);
      assert.deepEqual(await run("SELECT display_name,configuration_json->'workspaceReferences' AS refs FROM data.space_agent_registrations WHERE owner_user_id='alice'"),
        [{ display_name: "First", refs: [ws(D)] }]);
      assert.deepEqual(await run("SELECT grant_limits->'workspaces' AS workspaces FROM data.space_agent_registration_access WHERE owner_user_id='alice'"),
        [{ workspaces: [ws(D)] }]);
      assert.deepEqual(await run("SELECT workspace_id,metadata_json->>'displayName' AS label FROM data.workspaces WHERE owner_user_id='alice'"),
        [{ workspace_id: ws(D), label: "First" }]);
      assert.deepEqual(await run("SELECT machine_id,name FROM data.machines WHERE owner_user_id='alice'"), [{ machine_id: D, name: "First host" }]);
      assert.deepEqual(await run("SELECT run_id,workspace_id,workspace_machine_id,metadata_json->>'machineId' AS machine FROM data.runs WHERE owner_user_id='alice' ORDER BY run_id"), [
        { run_id: "channel:1#1", workspace_id: ws(D), workspace_machine_id: D, machine: D },
        { run_id: "channel:2#1", workspace_id: ws(D), workspace_machine_id: D, machine: D },
      ]);
      assert.deepEqual(await run("SELECT run_id,machine_id FROM data.run_agent_registrations WHERE owner_user_id='alice' ORDER BY run_id"),
        [{ run_id: "channel:1#1", machine_id: D }, { run_id: "channel:2#1", machine_id: D }]);
      assert.deepEqual(await run("SELECT daemon_id,machine_id FROM data.machine_daemons WHERE owner_user_id='alice'"),
        [{ daemon_id: dId("alice", D, "studio"), machine_id: D }]);
      assert.deepEqual((await run("SELECT legacy_machine_id,machine_id FROM control.machine_identity_adoptions ORDER BY legacy_machine_id"))
        .map((r) => [r.legacy_machine_id, r.machine_id]), [[L1, D], [L2, D]]);
      assert.equal((await spelling(OTHER))["data.agent_registrations"], 1);
      assert.equal((await spelling(OTHER))["data.runs"], 1);

      await assert.rejects(adopt([L1], `machine:${"b".repeat(64)}`), (e) => e instanceof MachineIdentityAdoptionError && e.code === "machine_identity_adoption_conflict");
      await assert.rejects(adopt([L1], "machine:not-derived"), (e) => e.code === "invalid_machine_identity");
      await assert.rejects(adopt([D]), (e) => e.code === "invalid_machine_identity");
      assert.deepEqual(await adopt([OTHER]), { machineId: D, adopted: [], reused: [] });
      assert.equal((await spelling(OTHER))["data.runs"], 1);
    }));

  integration("Machine names are backfilled, assigned once, owner-unique, renamable, retirable, and lock-ordered", () =>
    withIso("machine_names", { migrate: false, runtimeRole: false }, async ({ client, url: dbUrl }) => {
      await client.query(`CREATE SCHEMA data;
        CREATE TABLE data.machine_daemons (daemon_id text, owner_user_id text, machine_id text, host_id text, host_name text, created_at timestamptz, updated_at timestamptz);
        CREATE TABLE data.agent_registrations (owner_user_id text, machine_id text, harness text, created_at timestamptz);
        INSERT INTO data.machine_daemons VALUES
          ('d1','alice','machine:a','studio.local','Studio','2026-01-01','2026-01-01'),
          ('d2','alice','machine:a','studio-renamed','Studio 2','2026-01-01','2026-02-01'),
          ('d3','alice','machine:b','laptop','studio 2','2026-03-01','2026-03-01'),
          ('d4','bob','machine:c','laptop','Studio 2','2026-03-01','2026-03-01'),
          ('d5','alice','machine:d','',NULL,'2026-04-01','2026-04-01');
        INSERT INTO data.agent_registrations VALUES ('alice','machine:e','codex','2026-05-01');`);
      for (const m of ["0085_expand_machines", "0087_expand_machine_parent", "0121_expand_machine_retirement"]) {
        await client.query(await readMigration(m));
      }
      const names = async () => Object.fromEntries((await client.query(
        "SELECT owner_user_id||'/'||machine_id AS key, name FROM data.machines ORDER BY key")).rows.map((r) => [r.key, r.name]));
      assert.deepEqual(await names(), {
        "alice/machine:a": "Studio 2", "alice/machine:b": "studio 2-2",
        "alice/machine:d": "machine", "alice/machine:e": "machine-2", "bob/machine:c": "Studio 2",
      });

      const tx = { query: async ({ text, values }) => (await client.query(text, values)).rows };
      await ensureMachineName(tx, { ownerUserId: "alice", machineId: "machine:a", hostName: "New host", hostId: "x" });
      await ensureMachineName(tx, { ownerUserId: "alice", machineId: "machine:f", hostName: "Studio 2", hostId: "x" });
      await ensureMachineName(tx, { ownerUserId: "alice", machineId: "machine:g", hostName: null, hostId: "wsl\u0007box" });
      const assigned = await names();
      assert.equal(assigned["alice/machine:a"], "Studio 2");
      assert.equal(assigned["alice/machine:f"], "Studio 2-3");
      assert.equal(assigned["alice/machine:g"], "wslbox");

      const host = `machine:${"b".repeat(64)}`;
      await ensureMachineName(tx, { ownerUserId: "alice", machineId: "machine:g", hostId: "x", parentMachineId: host });
      await ensureMachineName(tx, { ownerUserId: "alice", machineId: "machine:f", hostId: "x", parentMachineId: "machine:a" });
      assert.deepEqual((await client.query("SELECT machine_id, parent_machine_id FROM data.machines WHERE parent_machine_id IS NOT NULL")).rows,
        [{ machine_id: "machine:g", parent_machine_id: host }]);

      await requireMachineName(tx, { ownerUserId: "alice", machineId: "machine:a" });
      await assert.rejects(requireMachineName(tx, { ownerUserId: "bob", machineId: "machine:a" }), (e) => e.code === "machine_name_required");
      await assert.rejects(requireMachineName(tx, { ownerUserId: "alice", machineId: "machine:uncreated" }), (e) => e.code === "machine_name_required");

      const db = { cacheMode: "disabled", transaction: async (_ctx, cb) => cb(tx) };
      assert.deepEqual(await renameMachine(db, { requestId: "r1", ownerUserId: "alice", machineId: "machine:a", name: "  Build box " }),
        { machineId: "machine:a", name: "Build box" });
      await assert.rejects(renameMachine(db, { requestId: "r2", ownerUserId: "alice", machineId: "machine:b", name: "BUILD BOX" }),
        (e) => e instanceof MachineNameError && e.code === "machine_name_taken");
      await assert.rejects(renameMachine(db, { requestId: "r3", ownerUserId: "alice", machineId: "machine:b", name: "bad\nname" }),
        (e) => e.code === "invalid_machine_name");
      await assert.rejects(renameMachine(db, { requestId: "r4", ownerUserId: "bob", machineId: "machine:a", name: "Mine" }),
        (e) => e.code === "machine_not_found");
      assert.equal((await renameMachine(db, { requestId: "r5", ownerUserId: "alice", machineId: "machine:a", name: "build box" })).name, "build box");

      const derived = `machine:${"a".repeat(64)}`;
      assert.deepEqual(await getMachineName(db, { requestId: "g0", ownerUserId: "alice", machineId: derived }), { machineId: derived, name: null });
      assert.deepEqual(await nameMachine(db, { requestId: "n1", ownerUserId: "alice", machineId: derived, name: "  My laptop  " }),
        { machineId: derived, name: "My laptop" });
      await ensureMachineName(tx, { ownerUserId: "alice", machineId: derived, hostId: "os-hostname" });
      assert.equal((await getMachineName(db, { requestId: "g1", ownerUserId: "alice", machineId: derived })).name, "My laptop");
      assert.equal((await getMachineName(db, { requestId: "g2", ownerUserId: "bob", machineId: derived })).name, null);
      const before = (await client.query("SELECT renamed_at FROM data.machines WHERE owner_user_id='alice' AND machine_id=$1", [derived])).rows[0];
      await nameMachine(db, { requestId: "n2", ownerUserId: "alice", machineId: derived, name: "My laptop" });
      assert.deepEqual((await client.query("SELECT renamed_at FROM data.machines WHERE owner_user_id='alice' AND machine_id=$1", [derived])).rows[0], before);
      await assert.rejects(nameMachine(db, { requestId: "n3", ownerUserId: "alice", machineId: "machine:11111111-1111-4111-8111-111111111111", name: "Old" }),
        (e) => e.code === "invalid_machine_identity");
      await assert.rejects(nameMachine(db, { requestId: "n4", ownerUserId: "alice", machineId: `machine:${"c".repeat(64)}`, name: "MY LAPTOP" }),
        (e) => e.code === "machine_name_taken");

      const concurrentDb = { cacheMode: "disabled", transaction: async (_ctx, cb) => {
        const conn = new Client({ connectionString: dbUrl.toString() });
        await conn.connect();
        try {
          await conn.query("BEGIN");
          const res = await cb({ query: async ({ text, values }) => (await conn.query(text, values)).rows });
          await conn.query("COMMIT");
          return res;
        } catch (err) { await conn.query("ROLLBACK"); throw err; } finally { await conn.end(); }
      } };
      const raced = await Promise.allSettled(["d", "e"].map((s, i) => nameMachine(concurrentDb, {
        requestId: `race-${s}`, ownerUserId: "alice", machineId: `machine:${s.repeat(64)}`, name: i === 0 ? "Concurrent" : "CONCURRENT",
      })));
      assert.equal(raced.filter((r) => r.status === "fulfilled").length, 1);
      assert.equal(raced.find((r) => r.status === "rejected").reason.code, "machine_name_taken");
      assert.equal((await client.query("SELECT count(*)::int AS count FROM data.machines WHERE owner_user_id='alice' AND lower(name)='concurrent'")).rows[0].count, 1);

      const retired = await retireMachine(db, { requestId: "r6", ownerUserId: "alice", machineId: "machine:a" });
      assert.equal((await retireMachine(db, { requestId: "r7", ownerUserId: "alice", machineId: "machine:a" })).retiredAt, retired.retiredAt);
      await assert.rejects(retireMachine(db, { requestId: "r8", ownerUserId: "bob", machineId: "machine:a" }), (e) => e.code === "machine_not_found");
      await ensureMachineName(tx, { ownerUserId: "alice", machineId: "machine:a", hostName: "Other", hostId: "x" });
      assert.deepEqual((await client.query("SELECT name, retired_at IS NOT NULL AS retired FROM data.machines WHERE owner_user_id='alice' AND machine_id='machine:a'")).rows,
        [{ name: "build box", retired: true }]);
      assert.equal((await rejoinMachine(db, { requestId: "r9", ownerUserId: "alice", machineId: "machine:a" })).rejoined, true);
      assert.equal((await rejoinMachine(db, { requestId: "r10", ownerUserId: "alice", machineId: "machine:a" })).rejoined, false);

      const holder = new Client({ connectionString: dbUrl.toString() }), reader = new Client({ connectionString: dbUrl.toString() });
      await holder.connect(); await reader.connect();
      try {
        await holder.query("BEGIN");
        await holder.query("SELECT pg_advisory_xact_lock(hashtextextended('machine-names:'||$1,0))", ["alice"]);
        await reader.query("BEGIN");
        await reader.query("SET LOCAL lock_timeout = '200ms'");
        const reading = { query: async ({ text, values }) => (await reader.query(text, values)).rows };
        const started = Date.now();
        await requireMachineName(reading, { ownerUserId: "alice", machineId: "machine:a" });
        await ensureMachineName(reading, { ownerUserId: "alice", machineId: "machine:a", hostName: "Blocked", hostId: "x" });
        assert.ok(Date.now() - started < 1_000);
        assert.equal((await reader.query("SELECT name FROM data.machines WHERE owner_user_id='alice' AND machine_id='machine:a'")).rows[0].name, "build box");
        await assert.rejects(ensureMachineName(reading, { ownerUserId: "alice", machineId: "machine:locked", hostName: "Locked", hostId: "x" }),
          (e) => e.code === "55P03");
      } finally {
        await reader.query("ROLLBACK").catch(() => {}); await holder.query("ROLLBACK").catch(() => {});
        await reader.end().catch(() => {}); await holder.end().catch(() => {});
      }
    }));

  integration("derived Machines follow renamed hosts, fold sibling/legacy daemons, and reject minted ids", async () => {
    const OWNER = "alice", D = `machine:${"b".repeat(64)}`, OTHER = `machine:${"c".repeat(64)}`;
    const dId = (m) => `daemon:${createHash("sha256").update(`${OWNER}\0${m}`).digest("hex")}`;
    const mp = (m, h) => ({ kind: "machine", id: `machine-daemon:${OWNER}:${m}:${h}`, ownerUserId: OWNER, machineId: m, hostId: h });

    await withIso("machine_rehost", { shard: true }, async ({ session, run }) => {
      const controls = new PostgresMachineControlRepository(session);
      const connect = (machine, host) => controls.command({
        ownerUserId: OWNER, ownerEmail: "alice@example.test", machineId: machine, hostId: host, daemonId: dId(machine),
        commandId: randomUUID(), action: "connect", principal: mp(machine, host),
        capabilities: ["machine_quota_probe_v2"], payload: {}, metadata: {},
      });
      const first = await connect(D, "old-host");
      await connect(OTHER, "old-host");
      const facts = async (m) => ({
        daemons: await run("SELECT daemon_id,hostname FROM data.machine_daemons WHERE machine_id=$1", [m]),
        routes: await run("SELECT run_id,hostname FROM data.machine_run_routes WHERE machine_id=$1 ORDER BY run_id", [m]),
        heads: await run("SELECT hostname,channel_id FROM data.machine_run_snapshot_heads WHERE machine_id=$1 ORDER BY hostname,channel_id", [m]),
      });
      for (const [m, rid] of [[D, "run-d"], [OTHER, "run-other"]]) {
        await run("INSERT INTO data.machine_run_routes (run_id,owner_user_id,machine_id,hostname,channel_id,execution_key,created_at,updated_at) VALUES ($1,$2,$3,'old-host','ch-1','exec-1',now(),now())", [rid, OWNER, m]);
      }
      for (const ch of ["ch-1", "ch-2"]) {
        await run("INSERT INTO data.machine_run_snapshot_heads (owner_user_id,machine_id,hostname,channel_id,connection_epoch,registry_sequence,captured_at,updated_at) VALUES ($1,$2,'old-host',$3,1,1,now(),now())", [OWNER, D, ch]);
      }
      const second = await connect(D, "new-host");
      assert.ok(second.connectionEpoch > first.connectionEpoch);
      assert.deepEqual(await facts(D), {
        daemons: [{ daemon_id: dId(D), hostname: "new-host" }],
        routes: [{ run_id: "run-d", hostname: "old-host" }],
        heads: [{ hostname: "old-host", channel_id: "ch-1" }, { hostname: "old-host", channel_id: "ch-2" }],
      });
      assert.deepEqual((await facts(OTHER)).routes, [{ run_id: "run-other", hostname: "old-host" }]);

      const hb = (patch) => controls.command({
        ownerUserId: OWNER, ownerEmail: "alice@example.test", machineId: D, hostId: "old-host", daemonId: dId(D),
        commandId: randomUUID(), action: "report", connectionEpoch: second.connectionEpoch,
        principal: mp(D, "old-host"), eventType: "machine_heartbeat", payload: {}, ...patch,
      });
      await assert.rejects(hb({ connectionEpoch: first.connectionEpoch }), (e) => e.code === "machine_daemon_stale_epoch");
      const live = await hb({});
      assert.equal(live.connectionEpoch, second.connectionEpoch);
      assert.equal(live.daemon.hostname, "new-host");
      await assert.rejects(hb({ hostId: "new-host", principal: mp(OTHER, "new-host") }), (e) => e.code === "forbidden");
      const hostlessPrincipal = { kind: "machine", id: `machine-daemon:${OWNER}:${D}`, ownerUserId: OWNER, machineId: D };
      assert.equal((await hb({ hostId: undefined, principal: hostlessPrincipal })).daemon.hostname, "new-host");
      await assert.rejects(hb({ hostId: undefined, connectionEpoch: first.connectionEpoch, principal: hostlessPrincipal }),
        (e) => e.code === "machine_daemon_stale_epoch");

      const probe = { requestId: "probe-control", connectionEpoch: second.connectionEpoch,
        targets: [{ targetId: "registration:codex", configurationDigest: "a".repeat(64) }] };
      const issued = await controls.command({
        ownerUserId: OWNER, ownerEmail: "alice@example.test", machineId: D, hostId: "old-host", daemonId: dId(D),
        commandId: randomUUID(), action: "issue", principal: { kind: "user", id: OWNER },
        controlId: probe.requestId, commandType: "quota_probe",
        payload: { type: "machine_quota_probe", requestId: probe.requestId, probe },
      });
      assert.equal(issued.daemon.hostId, "new-host");
      assert.deepEqual(await run("SELECT hostname FROM data.machine_daemon_commands WHERE machine_id=$1", [D]), [{ hostname: "new-host" }]);
    });

    await withIso("machine_rehost_sibling", { shard: true }, async ({ session, run }) => {
      const controls = new PostgresMachineControlRepository(session);
      const canonical = dId(D), sibling = "daemon:5f728608", digest = "a".repeat(64);
      await controls.command({ ownerUserId: OWNER, ownerEmail: "alice@example.test", machineId: D, hostId: "cursor",
        daemonId: canonical, commandId: randomUUID(), action: "connect", principal: mp(D, "cursor"), capabilities: [], payload: {}, metadata: {} });
      await run(`INSERT INTO data.machine_daemons (daemon_id,owner_user_id,owner_email,machine_id,hostname,status,
          capabilities_json,metadata_json,connection_epoch,version,created_at,updated_at)
        SELECT $1,owner_user_id,owner_email,machine_id,'grok-bot-vm','offline',capabilities_json,metadata_json,
          connection_epoch,version,created_at,updated_at FROM data.machine_daemons WHERE daemon_id=$2`, [sibling, canonical]);
      await run(`INSERT INTO data.machine_daemon_activations (daemon_id,transaction_id,transaction_nonce_sha256,
          artifact_sha256,source_connection_epoch,provisional_connection_epoch,phase,expected_run_ids_json,
          expected_run_set_digest,version,created_at,updated_at)
        VALUES ($1,'txn-sibling',$2,$2,1,2,'aborted','[]'::jsonb,$2,1,now(),now())`, [sibling, digest]);
      await run("INSERT INTO data.machine_daemon_control_audit (command_id,daemon_id,owner_user_id,action,payload_json,created_at) VALUES ('enroll-dual',$1,$2,'enroll','{}'::jsonb,now())", [sibling, OWNER]);
      for (const [rid, h] of [["run-old", "cursor"], ["run-live", "grok-bot-vm"]]) {
        await run("INSERT INTO data.machine_run_routes (run_id,owner_user_id,machine_id,hostname,channel_id,execution_key,created_at,updated_at) VALUES ($1,$2,$3,$4,'ch-1','exec-1',now(),now())", [rid, OWNER, D, h]);
      }
      for (const ch of ["ch-1", "ch-2"]) {
        await run("INSERT INTO data.machine_run_snapshot_heads (owner_user_id,machine_id,hostname,channel_id,connection_epoch,registry_sequence,captured_at,updated_at) VALUES ($1,$2,'cursor',$3,1,1,now(),now())", [OWNER, D, ch]);
      }
      const enrolled = await controls.command({
        ownerUserId: OWNER, ownerEmail: "alice@example.test", machineId: D, hostId: "grok-bot-vm", daemonId: canonical,
        commandId: "enroll-dual", action: "enroll", principal: { kind: "user", id: OWNER },
        payload: { source: "credential-issuance" }, metadata: {}, capabilities: [],
      });
      assert.equal(enrolled.reused, true);
      assert.equal(enrolled.daemon.id, canonical);
      assert.equal(enrolled.daemon.hostId, "grok-bot-vm");
      assert.deepEqual(await run("SELECT daemon_id,hostname FROM data.machine_daemons WHERE machine_id=$1", [D]), [{ daemon_id: canonical, hostname: "grok-bot-vm" }]);
      assert.deepEqual(await run("SELECT daemon_id FROM data.machine_daemon_control_audit WHERE command_id='enroll-dual'"), [{ daemon_id: canonical }]);
      assert.deepEqual(await run("SELECT daemon_id,phase FROM data.machine_daemon_activations"), [{ daemon_id: canonical, phase: "aborted" }]);
      assert.deepEqual(await run("SELECT run_id,hostname FROM data.machine_run_routes WHERE machine_id=$1 ORDER BY run_id", [D]),
        [{ run_id: "run-live", hostname: "grok-bot-vm" }, { run_id: "run-old", hostname: "cursor" }]);
      assert.deepEqual(await run("SELECT hostname,channel_id FROM data.machine_run_snapshot_heads WHERE machine_id=$1 ORDER BY channel_id", [D]),
        [{ hostname: "cursor", channel_id: "ch-1" }, { hostname: "cursor", channel_id: "ch-2" }]);
    });

    await withIso("machine_fold_enroll", { shard: true }, async ({ client, session, run }) => {
      const legacy = [["machine:11111111-1111-4111-8111-111111111111", "studio", "daemon:0000000a"],
        ["machine:22222222-2222-4222-8222-222222222222", "laptop", "daemon:0000000b"]];
      for (const [m, h, id] of legacy) {
        await run("INSERT INTO data.machines (owner_user_id,machine_id,name) VALUES ($1,$2,$3)", [OWNER, m, h]);
        await run(`INSERT INTO data.machine_daemons (daemon_id,owner_user_id,owner_email,machine_id,hostname,status,
            capabilities_json,metadata_json,connection_epoch,version,created_at,updated_at)
          VALUES ($1,$2,'alice@example.test',$3,$4,'offline','[]','{}',1,1,now(),now())`, [id, OWNER, m, h]);
      }
      await adoptLegacyMachineIds(session, { requestId: randomUUID(), ownerUserId: OWNER, machineId: D,
        legacyMachineIds: legacy.map(([m]) => m), daemonId: (_o, m) => dId(m) });
      assert.deepEqual(await run("SELECT daemon_id,machine_id,hostname FROM data.machine_daemons WHERE owner_user_id=$1", [OWNER]),
        [{ daemon_id: dId(D), machine_id: D, hostname: "studio" }]);

      const controls = new PostgresMachineControlRepository(session);
      const MINTED = "machine:44444444-4444-4444-8444-444444444444";
      const cmd = (action, m, h) => controls.command({
        ownerUserId: OWNER, ownerEmail: "alice@example.test", machineId: m, hostId: h, hostName: h,
        daemonId: `daemon:${m.slice(-8)}:${h}`, commandId: randomUUID(), action,
        principal: action === "enroll" ? { kind: "user", id: OWNER } : mp(m, h),
        payload: { source: "credential-issuance" }, metadata: {}, capabilities: [],
      });
      for (const action of ["enroll", "connect", "recover_connect"]) {
        await assert.rejects(cmd(action, MINTED, "studio"), (e) => e.code === "machine_id_upgrade_required" && e.status === 426, action);
      }
      assert.deepEqual((await client.query("SELECT machine_id FROM data.machine_daemons WHERE machine_id=$1", [MINTED])).rows, []);
      await cmd("enroll", `machine:${"d".repeat(64)}`, "desk");
    });
  });

  integration("Machine resource history is owner-scoped, rolled up, pruned, and batched per live connection", async () => {
    await withIso("machine_resource_history", { migrate: false, runtimeRole: false }, async ({ client }) => {
      await client.query("CREATE SCHEMA data; CREATE TABLE data.machines (owner_user_id text, machine_id text); INSERT INTO data.machines VALUES ('alice','machine:a'), ('bob','machine:b');");
      await client.query(await readMigration("0165_expand_machine_resource_history"));
      const db = { transaction: async (_ctx, cb) => cb({ query: async ({ text, values, maxRows }) => {
        assert.ok(Number.isSafeInteger(maxRows) && maxRows >= 0 && maxRows <= 10_000);
        const { rows } = await client.query(text, values);
        assert.ok(rows.length <= maxRows);
        return rows;
      } }) };
      const now = Date.parse("2026-10-07T12:30:00Z");
      const ins = (o, m, at, cpu, mem) => client.query(
        "INSERT INTO data.machine_resource_samples (owner_user_id,machine_id,observed_at,cpu_usage_percent,load_average_1m,memory_total_bytes,memory_available_bytes,disk_total_bytes,disk_available_bytes) VALUES ($1,$2,$3,$4,1.5,1000,$5,100,40)",
        [o, m, new Date(at).toISOString(), cpu, mem],
      );
      await ins("alice", "machine:a", now - 10 * 60_000, 20, 750);
      await ins("alice", "machine:a", now - 9 * 60_000, 80, 250);
      await ins("alice", "machine:a", now - 2 * HOUR, 40, 500);
      await ins("alice", "machine:a", now - 8 * 24 * HOUR, 99, 0);
      await ins("bob", "machine:b", now - 5 * 60_000, 10, 900);

      const hour = await readMachineResourceHistory(db, { requestId: "r", ownerUserId: "alice", machineId: "machine:a", range: "1h", now });
      assert.equal(hour.resolution, "minute");
      assert.deepEqual(hour.points.map((p) => [p.cpuPercent, p.memoryPercent, p.diskPercent]), [[20, 25, 60], [80, 75, 60]]);
      assert.equal(hour.points[0].loadAverage1m, 1.5);

      const pending = await readMachineResourceHistory(db, { requestId: "r", ownerUserId: "alice", machineId: "machine:a", range: "7d", now });
      assert.equal(pending.resolution, "hour");
      assert.deepEqual(pending.points.map((p) => [p.at, p.cpuPercent, p.cpuPercentMax]),
        [["2026-10-07T10:00:00.000Z", 40, 40], ["2026-10-07T12:00:00.000Z", 50, 80]]);
      await assert.rejects(readMachineResourceHistory(db, { requestId: "r", ownerUserId: "alice", machineId: "machine:b", range: "1h", now }),
        (e) => e.code === "machine_not_found" && e.status === 404);

      assert.equal((await maintainMachineResourceHistory(db, { requestId: "m", now })).prunedSamples, 1);
      assert.equal((await maintainMachineResourceHistory(db, { requestId: "m", now })).prunedSamples, 0);
      assert.deepEqual((await client.query("SELECT machine_id, hour_start, sample_count FROM data.machine_resource_hourly ORDER BY machine_id, hour_start"))
        .rows.map((r) => [r.machine_id, r.hour_start.toISOString(), r.sample_count]), [["machine:a", "2026-10-07T10:00:00.000Z", 1]]);
      const rolled = await readMachineResourceHistory(db, { requestId: "r", ownerUserId: "alice", machineId: "machine:a", range: "30d", now });
      assert.deepEqual(rolled.points.map((p) => p.at), ["2026-10-07T10:00:00.000Z", "2026-10-07T12:00:00.000Z"]);
      await client.query("INSERT INTO data.machine_resource_hourly (owner_user_id,machine_id,hour_start,sample_count) VALUES ('alice','machine:a',$1,1)",
        [new Date(now - 91 * 24 * HOUR).toISOString()]);
      assert.equal((await maintainMachineResourceHistory(db, { requestId: "m", now })).prunedHours, 1);
    });

    await withIso("machine_resource_batch", { migrate: false, runtimeRole: false }, async ({ client }) => {
      await client.query("CREATE SCHEMA data; CREATE TABLE data.machines (owner_user_id text, machine_id text); CREATE TABLE data.machine_daemons (daemon_id text, status text, connection_epoch bigint); INSERT INTO data.machine_daemons VALUES ('daemon-a','online',4);");
      await client.query(await readMigration("0165_expand_machine_resource_history"));
      const now = Date.parse("2026-11-06T08:00:30Z");
      const sample = (offset, cpu) => ({ observedAt: new Date(now - offset).toISOString(), cpuUsagePercent: cpu,
        loadAverage: [0.5, 0.5, 0.5], memoryTotalBytes: 1000, memoryAvailableBytes: 400, diskTotalBytes: 100, diskAvailableBytes: 30 });
      const write = (connectionEpoch, samples) => client.query(machineResourceHistoryInsert({
        ownerUserId: "alice", machineId: "machine:a", daemonId: "daemon-a", connectionEpoch, samples,
      }));
      await write(4, machineResourceHistorySamples(sample(0, 50), [sample(2 * 60_000, 10), sample(60_000, 20)], now));
      await write(3, machineResourceHistorySamples(sample(0, 99), [], now));
      await write(4, machineResourceHistorySamples(sample(0, 60), [], now));
      const { rows } = await client.query("SELECT observed_at, cpu_usage_percent, load_average_1m, memory_available_bytes FROM data.machine_resource_samples ORDER BY observed_at");
      assert.deepEqual(rows.map((r) => [r.observed_at.toISOString(), r.cpu_usage_percent, r.load_average_1m, Number(r.memory_available_bytes)]), [
        ["2026-11-06T07:58:00.000Z", 10, 0.5, 400],
        ["2026-11-06T07:59:00.000Z", 20, 0.5, 400],
        ["2026-11-06T08:00:00.000Z", 60, 0.5, 400],
      ]);
    });
  });

  integration("a terminal report is recorded once, leased to one finalizer, retried, and pruned", async () => {
    const setup = new Client({ connectionString: url });
    await setup.connect();
    const id = `terminal-${process.pid}-${Date.now()}`;
    const db = postgresConnections();
    const input = (requestId, payload = {}) => ({
      runId: `run-${id}`, eventType: "machine_run_exited", ownerUserId: "owner", ownerEmail: "owner@example.test",
      machineId: "machine", hostId: "host", channelId: "channel", connectionEpoch: 7, requestId,
      payload: { runId: `run-${id}`, ...payload },
    });
    try {
      await db.transaction({}, (tx) => recordMachineRunTerminalReport(tx, input("first", { exitCode: 1 })));
      await db.transaction({}, (tx) => recordMachineRunTerminalReport(tx, input("resent", { exitCode: 2 })));
      assert.deepEqual((await setup.query("SELECT request_id,payload_json->>'exitCode' AS code,state FROM data.machine_run_terminal_reports WHERE run_id=$1", [`run-${id}`])).rows,
        [{ request_id: "first", code: "1", state: "pending" }]);

      const repository = new PostgresMachineRunTerminalReportRepository(db);
      const mine = (claimed) => claimed.filter((v) => v.runId === `run-${id}`);
      const [claimed] = mine(await repository.claim("worker-a", "channel"));
      assert.equal(claimed.attempts, 1);
      assert.deepEqual(mine(await repository.claim("worker-b", "channel")), []);

      await repository.settle({ report: { ...claimed, leaseOwner: "worker-b" }, finalized: true });
      assert.equal((await setup.query("SELECT state FROM data.machine_run_terminal_reports WHERE run_id=$1", [`run-${id}`])).rows[0].state, "pending");

      await repository.settle({ report: claimed, finalized: false, errorCode: "Router unavailable" });
      assert.deepEqual((await setup.query("SELECT state,lease_owner,last_error_code,next_attempt_at>clock_timestamp() AS backed_off FROM data.machine_run_terminal_reports WHERE run_id=$1", [`run-${id}`])).rows[0],
        { state: "pending", lease_owner: null, last_error_code: "Router unavailable", backed_off: true });
      assert.deepEqual(mine(await repository.claim("worker-c", "channel")), []);

      await setup.query("UPDATE data.machine_run_terminal_reports SET next_attempt_at=clock_timestamp() WHERE run_id=$1", [`run-${id}`]);
      const [again] = mine(await repository.claim("worker-d", "channel"));
      assert.equal(again.attempts, 2);
      await repository.settle({ report: again, finalized: true });
      assert.equal((await setup.query("SELECT state FROM data.machine_run_terminal_reports WHERE run_id=$1", [`run-${id}`])).rows[0].state, "finalized");

      assert.equal(await repository.pruneFinalized("channel") >= 0, true);
      assert.equal((await setup.query("SELECT count(*)::int AS n FROM data.machine_run_terminal_reports WHERE run_id=$1", [`run-${id}`])).rows[0].n, 1);
      await setup.query("UPDATE data.machine_run_terminal_reports SET finalized_at=clock_timestamp()-interval '8 days' WHERE run_id=$1", [`run-${id}`]);
      await repository.pruneFinalized("channel");
      assert.equal((await setup.query("SELECT count(*)::int AS n FROM data.machine_run_terminal_reports WHERE run_id=$1", [`run-${id}`])).rows[0].n, 0);
    } finally {
      await setup.end();
    }
  });

  integration("snapshot scope migration preserves highest causal head and enforces replay/epoch fences", () =>
    withIso("snapshot_scope", { migrate: false, runtimeRole: false }, async ({ client, url: dbUrl }) => {
      const original = await readMigration("0038_expand_machine_run_snapshot_causality");
      const migration = await readMigration("0135_contract_machine_snapshot_scope");
      await client.query("CREATE SCHEMA data");
      await client.query(original);
      await client.query(`INSERT INTO data.machine_run_snapshot_heads VALUES
        ('owner','machine','old','channel',3,999,now(),now()),
        ('owner','machine','current','channel',4,10,now(),now()),
        ('other','machine','current','channel',7,8,now(),now())`);
      for (let i = 0; i < 2; i++) { await client.query("BEGIN"); await client.query(migration); await client.query("COMMIT"); }
      assert.deepEqual((await client.query("SELECT owner_user_id,host_id,connection_epoch,registry_sequence FROM data.machine_run_snapshot_heads ORDER BY owner_user_id")).rows, [
        { owner_user_id: "other", host_id: "current", connection_epoch: "7", registry_sequence: "8" },
        { owner_user_id: "owner", host_id: "current", connection_epoch: "4", registry_sequence: "10" },
      ]);
      await client.query("ALTER TABLE data.machine_run_snapshot_heads ADD COLUMN hostname text");
      await client.query(`INSERT INTO data.machine_run_snapshot_heads VALUES ('owner','machine','current','channel',4,11,now(),now())
        ON CONFLICT (owner_user_id,machine_id,host_id,channel_id) DO UPDATE SET registry_sequence=EXCLUDED.registry_sequence`);
      let accepted = 0;
      const db = {
        cacheMode: "disabled",
        openSession() { return { ...this, close: async () => {} }; },
        async transaction(_ctx, cb) {
          const conn = new Client({ connectionString: dbUrl.toString() });
          await conn.connect();
          await conn.query("BEGIN");
          try {
            const val = await cb({ query: async (q) => {
              if (q.name === "channel_space_directory_resolve_v2") return [{ channel_id: "channel", space_id: "space", shard_id: "shard-0", placement_epoch: 1, entity_version: 1 }];
              if (q.name === "space_placement_resolve_v1") return [activePlacementRow("space")];
              if (q.name === "machine_lifecycle_head_advance_v1") return [{ commit_sequence: 1 }];
              if (q.name === "machine_lifecycle_channel_v3") return [{ channel_id: "channel", space_id: "space" }];
              if (q.name === "machine_lifecycle_snapshot_head_v2" || q.name === "machine_lifecycle_channel_lock_v1") {
                const { rows } = await conn.query(q.text, q.values);
                assert.ok(rows.length <= q.maxRows, q.name);
                if (q.name === "machine_lifecycle_snapshot_head_v2") accepted += rows.length;
                return rows;
              }
              return [];
            } });
            await conn.query("COMMIT");
            return val;
          } catch (err) { await conn.query("ROLLBACK"); throw err; } finally { await conn.end(); }
        },
      };
      const repository = new PostgresMachineLifecycleRepository(db);
      const input = (epoch, seq, hostId) => ({
        commandId: randomUUID(), ownerUserId: "owner", machineId: "machine", hostId,
        principal: { kind: "machine", ownerUserId: "owner", machineId: "machine" },
        channelId: "channel", eventType: "machine_run_snapshot", connectionEpoch: epoch,
        payload: { type: "machine_run_snapshot", snapshotComplete: true, registryConnectionEpoch: epoch,
          registrySequence: seq, capturedAt: new Date().toISOString(), runs: [] },
      });
      await repository.apply(input(4, 11, "renamed")); assert.equal(accepted, 0);
      await repository.apply(input(3, 9999, "older")); assert.equal(accepted, 0);
      await repository.apply(input(4, 12, undefined)); assert.equal(accepted, 1);
      assert.equal((await client.query("SELECT hostname FROM data.machine_run_snapshot_heads WHERE owner_user_id='owner'")).rows[0].hostname, null);
      await assert.rejects(repository.apply({ ...input(4, 13, "bad"), principal: { kind: "machine", ownerUserId: "other", machineId: "machine" } }), /exact authenticated Machine/);
      await Promise.all([repository.apply(input(4, 13, "one")), repository.apply(input(4, 14, "two"))]);
      assert.equal((await client.query("SELECT registry_sequence FROM data.machine_run_snapshot_heads WHERE owner_user_id='owner'")).rows[0].registry_sequence, "14");
      assert.equal((await client.query("SELECT count(*)::int AS n FROM data.machine_run_snapshot_heads")).rows[0].n, 2);

      await client.query("DROP TABLE data.machine_run_snapshot_heads");
      await client.query(original);
      await client.query("INSERT INTO data.machine_run_snapshot_heads SELECT 'owner','machine','h'||n,'channel',1,n,now(),now() FROM generate_series(1,100001) n");
      await assertMigrationTooLarge(client, migration, "SELECT count(*)::int AS n FROM data.machine_run_snapshot_heads");
    }));

  integration("turn timings are recorded once per Machine+harness, bounded per hour, and pruned by age", () =>
    withIso("machine_turn_timings", { migrate: false, runtimeRole: false }, async ({ client }) => {
      await client.query("CREATE SCHEMA data; CREATE FUNCTION data.fence_deleted_account_insert() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;");
      await client.query(await readMigration("0284_expand_machine_turn_timings"));
      const db = { transaction: async (_ctx, cb) => cb({ query: async ({ text, values, maxRows }) => {
        const { rows } = await client.query(text, values);
        assert.ok(rows.length <= maxRows);
        return rows;
      } }) };
      const now = Date.now();
      const record = (startedAtMillis, timing = {}, harness = "claude") => recordMachineTurnTiming(db, {
        requestId: "r", ownerUserId: "alice", machineId: "machine:a", harness,
        timing: { startedAtMillis, turnMs: 40_000, ...timing },
      });
      assert.deepEqual(await record(now - 5_000, { firstOutputMs: 1_800, toolMs: 9_000, apiMs: 30_000, modelRequests: 7, outputTokens: 3_100, model: "model-a", effort: "high" }), { recorded: true });
      assert.deepEqual(await record(now - 5_000, { firstOutputMs: 9 }), { recorded: false });
      assert.deepEqual(await record(now - 5_000, {}, "codex"), { recorded: true });
      assert.deepEqual((await client.query(`SELECT harness,model,effort,turn_ms,first_output_ms,tool_ms,api_ms,model_requests,
        output_tokens::int AS output_tokens,round(extract(epoch FROM started_at)*1000)::bigint AS started
        FROM data.machine_turn_timings ORDER BY harness`)).rows, [
        { harness: "claude", model: "model-a", effort: "high", turn_ms: 40_000, first_output_ms: 1_800, tool_ms: 9_000, api_ms: 30_000, model_requests: 7, output_tokens: 3_100, started: String(now - 5_000) },
        { harness: "codex", model: "", effort: "", turn_ms: 40_000, first_output_ms: null, tool_ms: null, api_ms: null, model_requests: null, output_tokens: null, started: String(now - 5_000) },
      ]);

      await client.query("INSERT INTO data.machine_turn_timings (owner_user_id,machine_id,harness,started_at,turn_ms) SELECT 'alice','machine:a','grok',statement_timestamp()-make_interval(secs => n),1 FROM generate_series(1,600) n");
      assert.deepEqual(await record(now, {}, "grok"), { recorded: false });
      assert.deepEqual(await record(now, {}, "claude"), { recorded: true });

      await client.query("INSERT INTO data.machine_turn_timings (owner_user_id,machine_id,harness,started_at,turn_ms) VALUES ('alice','machine:a','claude',to_timestamp($1::float8/1000),1),('alice','machine:a','claude',to_timestamp($2::float8/1000),1)", [now - 31 * DAY, now - 29 * DAY]);
      assert.deepEqual(await pruneMachineTurnTimings(db, { requestId: "p", now }), { pruned: 1 });
      assert.equal((await client.query("SELECT count(*)::int AS n FROM data.machine_turn_timings WHERE harness='claude'")).rows[0].n, 3);
    }));
});
