import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe } from "node:test";
import { setTimeout } from "node:timers/promises";
import { promisify } from "node:util";
import { Client } from "pg";
import { COMMAND_RESULT_ANNOTATION_NAMESPACE } from "@xmatrix/protocol";

import {
  createAuthorityDatabase,
  describePageConversations,
  PostgresMachineControlRepository,
  PostgresPageRepository,
  PostgresRegistrationRevocationRepository,
  readChannelOutlineCandidates,
  readRecentHarnessActions,
} from "../dist/index.js";
import {
  PostgresMachineRunTerminalReportRepository,
  recordMachineRunTerminalReport,
} from "../dist/machine-run-terminal-reports.js";
import { applyMigration, loadMigrationManifest } from "../scripts/migrate.mjs";
import { parseLifecycleOptions, runLifecycleMaintenance } from "../scripts/postgres-lifecycle-maintenance.mjs";
import {
  assertMigrationTooLarge,
  captureQuery,
  connectionString,
  explainPlanNodes,
  integration,
  isolatedPostgres,
} from "./postgres-database.fixture.mjs";

const execute = promisify(execFile);
const seqScanTables = (plan) => plan.nodes.filter((n) => n["Node Type"] === "Seq Scan").map((n) => n["Relation Name"]);
const indexNames = (plan) => new Set(plan.nodes.map((n) => n["Index Name"]).filter(Boolean));
const planBuffers = (root) => (root["Shared Hit Blocks"] ?? 0) + (root["Shared Read Blocks"] ?? 0);

async function checkPlans(client, sql, values, opts) {
  for (const generic of opts.modes ?? [false, true]) {
    const mode = generic ? "generic" : "auto";
    const plan = await explainPlanNodes(client, sql, values, {
      generic,
      statementName: `${opts.name}_${mode}`,
      readOnly: opts.readOnly ?? true,
    });
    const seq = seqScanTables(plan);
    const indexes = indexNames(plan);
    for (const rel of opts.noSeqScan ?? []) {
      assert.ok(!seq.includes(rel), `${opts.name} (${mode}): unexpected Seq Scan on ${rel}`);
    }
    for (const idx of opts.expectedIndexes ?? []) {
      assert.ok(indexes.has(idx), `${opts.name} (${mode}): expected ${idx}, got ${JSON.stringify([...indexes])}`);
    }
    for (const idx of opts.forbiddenIndexes ?? []) {
      assert.ok(!indexes.has(idx), `${opts.name} (${mode}): forbidden index ${idx}`);
    }
    if (opts.maxBuffers !== undefined) {
      const buffers = planBuffers(plan.root);
      assert.ok(buffers <= opts.maxBuffers, `${opts.name} (${mode}): buffers ${buffers} > ${opts.maxBuffers}`);
    }
  }
}

const ACCEPTED_IMPLICIT_LOSSES = new Map([
  ["agent_launches_channel_id_trigger_id_target_profile_id_laun_key", "0105_contract_registration_only"],
  ["agent_routing_latency_idx", "0105_contract_registration_only"],
  ["channels_active_direct_participant_key_idx", "0112_contract_pages_cutover"],
  ["channels_active_sibling_name_idx", "0112_contract_pages_cutover"],
  ["channels_active_thread_root_idx", "0112_contract_pages_cutover"],
  ["channels_space_parent_activity_idx", "0112_contract_pages_cutover"],
  ["channels_space_parent_idx", "0112_contract_pages_cutover"],
  ["channels_thread_history_lookup_idx", "0112_contract_pages_cutover"],
  ["machine_daemons_owner_user_id_machine_id_host_id_key", "0137_contract_retire_legacy_hostname"],
  ["machine_request_delivery_status_idx", "0137_contract_retire_legacy_hostname"],
  ["machine_run_snapshot_heads_legacy_observation_key", "0137_contract_retire_legacy_hostname"],
]);

describe("index and migration postgres", { concurrency: 2 }, () => {
  integration("migration index drift guard, 0253 drop automations, and daemon open-work index plans", async () => {
    const DROP_AUTOMATIONS_ID = "0253_contract_drop_automations";
    const manifest = await loadMigrationManifest();
    const targetMigration = manifest.find(({ id }) => id === DROP_AUTOMATIONS_ID);
    assert.ok(targetMigration);
    const isolated = await isolatedPostgres("index_drift", { migrate: false });
    const { role } = isolated;
    let client = isolated.client;
    const isolatedDbName = isolated.url.pathname.slice(1);
    const tplName = `drop_auto_tpl_${randomUUID().replaceAll("-", "")}`;
    const admin = new Client({ connectionString });
    await admin.connect();
    let tplCreated = false;
    let dropAutomationsCheck = null;
    try {
      const readIndexes = async () => new Map((await client.query(`SELECT i.relname AS indexname, n.nspname || '.' || c.relname AS relation
        FROM pg_index x JOIN pg_class c ON c.oid = x.indrelid JOIN pg_class i ON i.oid = x.indexrelid JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname IN ('control', 'data') AND c.relkind IN ('r', 'm', 'p') AND i.relkind IN ('i', 'I')`)).rows.map((r) => [r.indexname, r.relation]));
      const lost = new Map();
      let before = new Map();
      for (const migration of manifest) {
        if (migration.id === DROP_AUTOMATIONS_ID) {
          // Snapshot the exact pre-0253 schema once during the forward pass
          // instead of replaying migrations 0000..0252 from scratch.
          await client.end();
          await admin.query(`CREATE DATABASE ${tplName} TEMPLATE ${isolatedDbName}`);
          tplCreated = true;
          client = new Client({ connectionString: isolated.url.toString() });
          await client.connect();
          dropAutomationsCheck = (async () => {
            const cloneAdmin = new Client({ connectionString });
            await cloneAdmin.connect();
            try {
              const relations = async (c) => (await c.query(`SELECT to_regclass('data.automations') AS automations,
                to_regclass('data.automation_occurrences') AS occurrences, to_regclass('data.automation_occurrence_runs') AS runs,
                to_regprocedure('data.automation_occurrence_conversation_id(text)') AS conversation`)).rows[0];
              for (const [shouldDrop, rows] of [
                [false, [["paused", false, false], ["running", true, false]]],
                [true, [["paused", false, false], ["detached", true, true]]],
              ]) {
                const cloneName = `drop_auto_${randomUUID().replaceAll("-", "")}`;
                await cloneAdmin.query(`CREATE DATABASE ${cloneName} TEMPLATE ${tplName}`);
                const cloneUrl = new URL(connectionString);
                cloneUrl.pathname = `/${cloneName}`;
                const cloneClient = new Client({ connectionString: cloneUrl.toString() });
                await cloneClient.connect();
                try {
                  for (const [id, enabled, detached] of rows) {
                    await cloneClient.query("INSERT INTO data.automations (automation_id,owner_user_id,channel_id,next_run_at,enabled,version,payload_json,page_id,detached_at,created_at,updated_at) VALUES ($1,'owner','channel',now(),$2,1,'{}','page',$3,now(),now())",
                      [id, enabled, detached ? new Date() : null]);
                    await cloneClient.query("INSERT INTO data.automation_occurrences (occurrence_id,automation_id,automation_version,owner_user_id,scheduled_for,status,attempts,next_attempt_at,control_id,created_at,updated_at,finished_at) VALUES ($1,$2,1,'owner',now(),'dispatched',1,now(),$1,now(),now(),now())", [`${id}:occurrence`, id]);
                  }
                  if (shouldDrop) {
                    assert.equal(await applyMigration(cloneClient, targetMigration, "fixture", role), true);
                    assert.deepEqual(await relations(cloneClient), { automations: null, occurrences: null, runs: null, conversation: null });
                    assert.equal((await cloneClient.query("SELECT count(*)::int AS n FROM control.schema_migrations WHERE migration_id=$1", [DROP_AUTOMATIONS_ID])).rows[0].n, 1);
                  } else {
                    await assert.rejects(applyMigration(cloneClient, targetMigration, "fixture", role), (e) => e.code === "55006" && Boolean(e.message.match(/1 Automation\(s\) are still enabled/u)));
                    assert.equal((await cloneClient.query("SELECT count(*)::int AS n FROM data.automations")).rows[0].n, 2);
                    assert.ok(Object.values(await relations(cloneClient)).every(Boolean));
                    assert.equal((await cloneClient.query("SELECT count(*)::int AS n FROM control.schema_migrations WHERE migration_id=$1", [DROP_AUTOMATIONS_ID])).rows[0].n, 0);
                  }
                } finally {
                  await cloneClient.end();
                  await cloneAdmin.query(`DROP DATABASE ${cloneName}`);
                }
              }
            } finally {
              await cloneAdmin.end();
            }
          })();
        }
        await applyMigration(client, migration, "fixture", role);
        const after = await readIndexes();
        for (const [name, relation] of before) {
          if (after.has(name) || migration.source.match(new RegExp(`\\b${name}\\b`, "iu"))) continue;
          if ((await client.query("SELECT to_regclass($1) IS NOT NULL AS present", [relation])).rows[0].present) lost.set(name, migration.id);
        }
        before = after;
      }
      assert.deepEqual(new Map([...lost].filter(([name]) => !before.has(name))), ACCEPTED_IMPLICIT_LOSSES);

      // Daemon open-work queries avoid Seq Scans across 40k historical rows.
      await client.query(`
        INSERT INTO data.machine_run_routes (run_id,owner_user_id,machine_id,channel_id,execution_key,created_at,updated_at,terminal_at)
        SELECT 'run-'||n,'owner-'||(n%20),'machine-'||(n%40),'channel-'||(n%300),'key-'||n,now(),now(), CASE WHEN n%500=0 THEN NULL ELSE now() END FROM generate_series(1,40000) n;
        INSERT INTO data.agent_launches (launch_id,space_id,channel_id,trigger_id,launch_kind,owner_user_id,run_id,instance_id,execution_key,control_id,machine_id,state,spawn_payload_json,attempt,next_attempt_at,retryable,daemon_offline,version,created_at,updated_at)
        SELECT 'launch-'||n,'space','channel-'||(n%300),'trigger-'||n,'message','owner-'||(n%20),'run-'||n,'instance-'||n,'key-'||n,'control-'||n,'machine-'||(n%40),CASE WHEN n%500=0 THEN 'queued' ELSE 'connected' END,'{}',0,now(),false,false,1,now(),now() FROM generate_series(1,40000) n;
        ANALYZE data.machine_run_routes; ANALYZE data.agent_launches`);
      const machine = ["owner-0", "machine-0"];
      for (const [query, values] of [
        ["SELECT DISTINCT channel_id FROM data.machine_run_routes WHERE owner_user_id=$1 AND machine_id=$2 AND terminal_at IS NULL AND (run_id=ANY($3::text[]) OR updated_at>$4) ORDER BY channel_id LIMIT 1001", [...machine, ["run-500"], new Date()]],
        ["UPDATE data.machine_run_routes SET updated_at=$1 WHERE owner_user_id=$2 AND machine_id=$3 AND terminal_at IS NULL AND run_id=ANY($4::text[])", [new Date(), ...machine, ["run-500"]]],
        ["SELECT run_id FROM data.machine_run_routes WHERE owner_user_id=$1 AND machine_id=$2 AND terminal_at IS NULL ORDER BY run_id LIMIT 101", machine],
        ["SELECT DISTINCT channel_id FROM data.agent_launches WHERE owner_user_id=$1 AND machine_id=$2 AND state IN ('prepared','queued') LIMIT 100", machine],
      ]) {
        const plan = (await client.query(`EXPLAIN (FORMAT JSON) ${query}`, values)).rows[0]["QUERY PLAN"][0].Plan;
        const walk = function* (n) { yield n; for (const c of n.Plans ?? []) yield* walk(c); };
        assert.deepEqual([...walk(plan)].filter((n) => n["Node Type"] === "Seq Scan").map((n) => n["Relation Name"]), [], query);
      }
      assert.ok(dropAutomationsCheck);
      await dropAutomationsCheck;
    } finally {
      if (dropAutomationsCheck) await dropAutomationsCheck.catch(() => {});
      if (tplCreated) await admin.query(`DROP DATABASE ${tplName}`).catch(() => {});
      await admin.end().catch(() => {});
      if (client !== isolated.client) await client.end().catch(() => {});
      await isolated.close();
    }
  });

  integration("release expand migrations refuse empty ledger, wrong shard, and foreign indexes, and resume idempotently", async () => {
    const fixtureRoot = await realpath(await mkdtemp(new URL("../node_modules/.release-migration-", import.meta.url)));
    let isolated = null;
    try {
      const scriptsDir = join(fixtureRoot, "scripts");
      await mkdir(scriptsDir, { recursive: true });
      await Promise.all(["migrate.mjs", "online-index-migration.mjs", "sql-source.mjs", "cli.mjs"].map((name) =>
        cp(new URL(`../scripts/${name}`, import.meta.url), join(scriptsDir, name)),
      ));
      await cp(new URL("../migrations", import.meta.url), join(fixtureRoot, "migrations"), { recursive: true });
      const baseline = await loadMigrationManifest();
      await writeFile(join(fixtureRoot, "migrations", `${baseline.length.toString().padStart(4, "0")}_expand_release_resume_fixture.sql`),
        "-- xmatrix:online-indexes\nCREATE INDEX CONCURRENTLY release_resume_fixture_idx ON data.messages (sent_at);\n");
      await writeFile(join(fixtureRoot, "migrations", `${(baseline.length + 1).toString().padStart(4, "0")}_expand_release_following_fixture.sql`),
        "CREATE TABLE data.release_following_fixture (id TEXT PRIMARY KEY);\n");
      const revision = "b".repeat(40);
      const invokeOn = (targetUrl, targetRole, shard = "shard-0") => execute(process.execPath,
        [join(fixtureRoot, "scripts", "migrate.mjs"), "apply", "--existing-expand-only", `--revision=${revision}`],
        { timeout: 35_000, env: { ...process.env, DATABASE_URL: targetUrl.toString(), POSTGRES_RUNTIME_ROLE: targetRole, POSTGRES_SHARD_ID: shard } });

      const empty = await isolatedPostgres("release_migration_empty", { migrate: false });
      try {
        await assert.rejects(invokeOn(empty.url, empty.role), /empty ledger/u);
        assert.equal((await empty.client.query("SELECT to_regclass('control.schema_migrations') AS ledger")).rows[0].ledger, null);
      } finally {
        await empty.close();
      }

      isolated = await isolatedPostgres("release_migration");
      const { client, role, url } = isolated;
      const invoke = (shard = "shard-0") => invokeOn(url, role, shard);
      const manifest = await loadMigrationManifest(join(fixtureRoot, "migrations"));
      const last = manifest[baseline.length];
      const [index] = last.onlineIndexes;
      const indexName = `${index.schema}.${index.name}`;
      await client.query("INSERT INTO control.postgres_shards (shard_id,state,capacity_class,created_at,updated_at) VALUES ('shard-0','active','fixture',now(),now())");
      await client.query("INSERT INTO control.postgres_local_identity (singleton,shard_id,created_at) VALUES (true,'shard-0',now())");
      await assert.rejects(invoke("shard-1"), /identity differs/u);
      const [col] = (await client.query("SELECT column_name FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2 ORDER BY ordinal_position LIMIT 1", [index.schema, index.table])).rows;
      await client.query(`CREATE INDEX ${index.name} ON ${index.schema}.${index.table}(${col.column_name})`);
      await assert.rejects(invoke(), /already owned/u);
      assert.equal((await client.query("SELECT count(*)::int AS n FROM control.schema_migrations WHERE migration_id=$1", [last.id])).rows[0].n, 0);
      await client.query(`DROP INDEX ${indexName}`);
      const results = await Promise.all([invoke(), invoke()]);
      assert.equal(results.flatMap(({ stdout }) => JSON.parse(stdout).applied).length, manifest.slice(baseline.length).length);
      assert.deepEqual((await client.query("SELECT app_revision,checksum_sha256 FROM control.schema_migrations WHERE migration_id=$1", [last.id])).rows,
        [{ app_revision: revision, checksum_sha256: last.checksumSha256 }]);
      assert.ok((await client.query("SELECT to_regclass($1) AS index", [indexName])).rows[0].index);
      assert.deepEqual(JSON.parse((await invoke()).stdout).applied, []);
    } finally {
      await isolated?.client?.query("ROLLBACK").catch(() => undefined);
      await isolated?.close();
      await rm(fixtureRoot, { recursive: true, force: true });
    }
  });

  integration("legacy attachment backfill, optional hostname expansion, and legacy hostname contraction guards", async () => {
    // 1. 0161 legacy attachment refs backfill.
    const hash = (d) => d.repeat(64);
    const att = (id, d, extra = {}) => ({ id, kind: "image", name: `${id}.png`, size: 120, version: 1, mimeType: "image/png", objectKey: `objects/${hash(d)}`, contentHash: hash(d), ...extra });
    const mig0161 = await readFile(new URL("../migrations/0161_expand_backfill_legacy_attachment_refs.sql", import.meta.url), "utf8");
    const schema0027 = await readFile(new URL("../migrations/0027_expand_message_attachment_refs.sql", import.meta.url), "utf8");
    const fAtt = await isolatedPostgres("legacy_attachment_refs", { migrate: false, runtimeRole: false });
    try {
      await fAtt.client.query("CREATE SCHEMA data; CREATE TABLE data.messages (space_id text, channel_id text, message_id text, author_kind text, author_id text, sent_at timestamptz, deleted_at timestamptz, recalled_at timestamptz, attachments_json jsonb)");
      await fAtt.client.query(schema0027.slice(0, schema0027.indexOf("CREATE INDEX")));
      const ins = (id, author, list, extra = {}) => fAtt.client.query("INSERT INTO data.messages VALUES ('s','c',$1,$2,$3,'2026-08-01T00:00Z',$4,$5,$6::jsonb)",
        [id, author[0], author[1], extra.deletedAt ?? null, extra.recalledAt ?? null, JSON.stringify(list)]);
      await ins("user-message", ["user", "owner"], [att("a1", "1"), att("a2", "2", { width: 640, height: 480 })]);
      await ins("agent-message", ["agent", "agent:owner:abc123"], [att("a3", "3")]);
      await ins("app-message", ["app", "github"], [att("a4", "4")]);
      await ins("refed-message", ["user", "owner"], [att("a5", "5")]);
      await ins("broken-message", ["user", "owner"], [att("a6", "6", { objectKey: "elsewhere/x" }), att("a7", "7", { channelId: "another" }), att("a8", "8", { size: 0 })]);
      await ins("deleted-message", ["user", "owner"], [att("a9", "9")], { deletedAt: "2026-08-02T00:00Z" });
      await fAtt.client.query(`INSERT INTO data.message_attachment_refs VALUES ('s','a5','refed-message','c','kept','objects/${hash("5")}','${hash("5")}',999,'image/png','kept.png',NULL,3,'2026-08-01T00:00Z','2026-08-01T00:00Z')`);
      for (let i = 0; i < 2; i++) { await fAtt.client.query("BEGIN"); await fAtt.client.query(mig0161); await fAtt.client.query("COMMIT"); }
      const refs = (await fAtt.client.query("SELECT attachment_id, owner_user_id, encoded_bytes, presentation_residual_json AS residual, version, object_key FROM data.message_attachment_refs ORDER BY attachment_id")).rows;
      assert.deepEqual(refs.map((r) => [r.attachment_id, r.owner_user_id, Number(r.encoded_bytes), r.residual, Number(r.version)]),
        [["a1", "owner", 120, null, 1], ["a2", "owner", 120, { width: 640, height: 480 }, 1], ["a3", "owner", 120, null, 1], ["a4", null, 120, null, 1], ["a5", "kept", 999, null, 3]]);
      assert.equal(refs[0].object_key, `objects/${hash("1")}`);
      await fAtt.client.query("INSERT INTO data.messages SELECT 's','c','large-'||n,'user','owner','2026-08-01T00:00Z',NULL,NULL,jsonb_build_array(jsonb_build_object('id','x'||n)) FROM generate_series(1,100001) n");
      await assertMigrationTooLarge(fAtt.client, mig0161, "SELECT count(*)::int AS n FROM data.messages WHERE message_id LIKE 'large-%'");
    } finally {
      await fAtt.client.query("ROLLBACK").catch(() => {});
      await fAtt.close();
    }

    // 2. 0134 optional legacy hostname expansion & terminal report leases.
    const fOpt = await isolatedPostgres("optional_hostname", { migrate: false, runtimeRole: false });
    try {
      await fOpt.client.query("CREATE SCHEMA data");
      const optTables = ["agent_launches", "agent_reborn_intents", "machine_daemon_commands", "machine_daemons", "machine_run_routes"];
      for (const table of optTables) {
        await fOpt.client.query(`CREATE TABLE data.${table} (owner_user_id text NOT NULL,machine_id text NOT NULL,host_id text NOT NULL, UNIQUE(owner_user_id,machine_id,host_id)); INSERT INTO data.${table} VALUES ('owner','machine','observed-host')`);
      }
      await fOpt.client.query(await readFile(new URL("../migrations/0092_expand_machine_run_terminal_reports.sql", import.meta.url), "utf8"));
      const mig0134 = await readFile(new URL("../migrations/0134_expand_optional_legacy_hostname.sql", import.meta.url), "utf8");
      await fOpt.client.query(mig0134);
      await fOpt.client.query(mig0134);
      for (const table of optTables) {
        await fOpt.client.query(`INSERT INTO data.${table} VALUES ('owner','without-hostname',NULL)`);
        assert.equal((await fOpt.client.query(`SELECT host_id FROM data.${table} WHERE machine_id='machine'`)).rows[0].host_id, "observed-host");
        await assert.rejects(fOpt.client.query(`INSERT INTO data.${table} VALUES ('owner',NULL,NULL)`), /not-null/u);
      }
      await fOpt.client.query("ALTER TABLE data.machine_run_terminal_reports ADD COLUMN hostname text");
      const txDb = {
        transaction: async (_ctx, cb) => {
          await fOpt.client.query("BEGIN");
          try {
            const val = await cb({ query: async (q) => { const { rows } = await fOpt.client.query(q.text, q.values); assert.ok(rows.length <= q.maxRows, q.name); return rows; } });
            await fOpt.client.query("COMMIT");
            return val;
          } catch (err) { await fOpt.client.query("ROLLBACK"); throw err; }
        },
      };
      const termInput = { runId: "run", eventType: "machine_run_exited", ownerUserId: "owner", ownerEmail: "owner@example.test", machineId: "machine", hostId: "", channelId: "channel", connectionEpoch: 4, requestId: "first", payload: { executionKey: "execution" } };
      await txDb.transaction({}, (tx) => recordMachineRunTerminalReport(tx, termInput));
      await txDb.transaction({}, (tx) => recordMachineRunTerminalReport(tx, { ...termInput, requestId: "retry", payload: { executionKey: "other" } }));
      assert.deepEqual((await fOpt.client.query("SELECT host_id,request_id,payload_json FROM data.machine_run_terminal_reports")).rows, [{ host_id: null, request_id: "first", payload_json: { executionKey: "execution" } }]);
      const termRepo = new PostgresMachineRunTerminalReportRepository(txDb);
      const [claimed] = await termRepo.claim("worker", "channel");
      assert.deepEqual([claimed.hostId, claimed.machineId, claimed.connectionEpoch], ["", "machine", 4]);
      await termRepo.settle({ report: { ...claimed, leaseOwner: "other" }, finalized: true });
      assert.equal((await fOpt.client.query("SELECT state FROM data.machine_run_terminal_reports")).rows[0].state, "pending");
      await termRepo.settle({ report: claimed, finalized: true });
      assert.equal((await fOpt.client.query("SELECT state FROM data.machine_run_terminal_reports")).rows[0].state, "finalized");
    } finally {
      await fOpt.close();
    }

    // 3. 0137 legacy hostname contraction: idempotency, missing replacement column, oversized metadata, lock budget.
    const mig0137 = await readFile(new URL("../migrations/0137_contract_retire_legacy_hostname.sql", import.meta.url), "utf8");
    const obsTables = ["agent_launches", "agent_reborn_intents", "machine_daemon_commands", "machine_daemons", "machine_run_routes", "machine_run_snapshot_heads", "machine_run_terminal_reports", "registration_stop_intents"];
    async function withHostnameFixture(body) {
      const f = await isolatedPostgres("hostname_retirement", { migrate: false, runtimeRole: false });
      try {
        await f.client.query("CREATE SCHEMA data");
        for (const table of obsTables) {
          await f.client.query(`CREATE TABLE data.${table} (owner_user_id text NOT NULL, machine_id text NOT NULL, hostname text, host_id text, metadata_json jsonb NOT NULL DEFAULT '{}', channel_id text NOT NULL DEFAULT 'channel', connection_epoch bigint NOT NULL DEFAULT 7, execution_key text NOT NULL DEFAULT 'exact-execution');
            INSERT INTO data.${table} (owner_user_id,machine_id,hostname,host_id) VALUES ('owner','machine:exact','current-observation','historical-computer')`);
        }
        await f.client.query(`ALTER TABLE data.machine_daemons ADD COLUMN host_name text; ALTER TABLE data.machine_run_terminal_reports ADD COLUMN host_name text;
          ALTER TABLE data.machine_run_snapshot_heads ADD PRIMARY KEY (owner_user_id,machine_id,channel_id);
          ALTER TABLE data.machine_run_snapshot_heads ADD UNIQUE (owner_user_id,machine_id,host_id,channel_id);
          CREATE TABLE data.workspaces (id integer PRIMARY KEY,metadata_json jsonb NOT NULL);
          CREATE TABLE data.runs (id integer PRIMARY KEY,metadata_json jsonb NOT NULL);
          CREATE TABLE data.machines (machine_id text PRIMARY KEY,name text NOT NULL);
          INSERT INTO data.machines VALUES ('machine:exact','Laptop');
          CREATE TABLE data.secret_grant_audit (command_id text PRIMARY KEY,action text NOT NULL,machine_id text,host_id text,space_id text);
          INSERT INTO data.secret_grant_audit VALUES ('space-read','space_read',NULL,'space:exact',NULL),('machine-read','read','machine:exact','historical-computer',NULL)`);
        const apply = async () => {
          await f.client.query("BEGIN");
          try { await f.client.query(mig0137); await f.client.query("COMMIT"); }
          catch (err) { await f.client.query("ROLLBACK"); throw err; }
        };
        await body(f.client, apply, f.url.toString());
      } finally {
        await f.close();
      }
    }
    await withHostnameFixture(async (c, apply) => {
      const legacy = { ownerUserId: "owner", machineId: "machine:exact", executionKey: "exact-execution", machineName: "Laptop", hostId: "old-id", hostName: "old-observation" };
      await c.query("INSERT INTO data.workspaces VALUES (1,$1),(2,$2)", [legacy, { ...legacy, hostname: "preferred-observation" }]);
      await c.query("INSERT INTO data.runs VALUES (1,$1),(2,$2)", [legacy, { ...legacy, hostname: null }]);
      await c.query("UPDATE data.machine_daemons SET metadata_json=$1", [legacy]);
      await apply();
      await apply();
      assert.deepEqual((await c.query("SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='data' AND column_name IN ('host_id','host_name')")).rows, []);
      const { hostId: _h, hostName: _hn, ...identity } = legacy;
      assert.deepEqual((await c.query("SELECT metadata_json FROM data.workspaces ORDER BY id")).rows, [{ metadata_json: { ...identity, hostname: "old-observation" } }, { metadata_json: { ...identity, hostname: "preferred-observation" } }]);
      assert.deepEqual((await c.query("SELECT metadata_json FROM data.runs ORDER BY id")).rows, [{ metadata_json: { ...identity, hostname: "old-observation" } }, { metadata_json: { ...identity, hostname: null } }]);
      assert.deepEqual((await c.query("SELECT command_id,machine_id,space_id FROM data.secret_grant_audit ORDER BY command_id")).rows,
        [{ command_id: "machine-read", machine_id: "machine:exact", space_id: null }, { command_id: "space-read", machine_id: null, space_id: "space:exact" }]);
    });
    await withHostnameFixture(async (c, apply) => {
      await c.query("INSERT INTO data.workspaces VALUES (1,'{\"hostId\":\"legacy\"}')");
      await c.query("ALTER TABLE data.machine_run_routes DROP COLUMN hostname");
      await assert.rejects(apply(), /no replacement hostname column/u);
      assert.equal((await c.query("SELECT metadata_json->>'hostId' AS host FROM data.workspaces")).rows[0].host, "legacy");
    });
    await withHostnameFixture(async (c, apply) => {
      await c.query("INSERT INTO data.workspaces SELECT id,'{\"hostId\":\"legacy\"}'::jsonb FROM generate_series(1,100001) id");
      await assert.rejects(apply(), /exceeds 100000 rows/u);
      assert.equal((await c.query("SELECT count(*) FROM data.workspaces WHERE metadata_json ? 'hostId'")).rows[0].count, "100001");
    });
    await withHostnameFixture(async (c, apply, url) => {
      const writer = new Client({ connectionString: url });
      await writer.connect();
      try {
        await writer.query("BEGIN");
        await writer.query("LOCK TABLE data.machine_run_routes IN ROW EXCLUSIVE MODE");
        await assert.rejects(apply(), /lock timeout/u);
        assert.equal((await c.query("SELECT host_id FROM data.agent_launches")).rows[0].host_id, "historical-computer");
      } finally {
        await writer.query("ROLLBACK");
        await writer.end();
      }
    });
  });

  integration("0341 online indexes eliminate Seq Scans across launch intents, waiting instances, page agents, and coordinator stop queries", async () => {
    const checkLaunchIntents = async () => {
      // 1. registration_launch_actor_source_idx (including aborted rows).
      const f1 = await isolatedPostgres("p21_launch_idx");
      try {
        await f1.client.query(`
          INSERT INTO data.agent_registrations (owner_user_id, machine_id, harness, version, created_at, updated_at) VALUES ('actor-hot', 'mach-1', 'claude', 1, now(), now());
          INSERT INTO data.space_agent_registrations (space_id, owner_user_id, machine_id, harness, display_name, configuration_json, version, created_at, updated_at) VALUES ('sp-1', 'actor-hot', 'mach-1', 'claude', 'claude', '{}'::jsonb, 1, now(), now());
          INSERT INTO data.registration_launch_intents (actor_user_id, command_id, space_id, channel_id, owner_user_id, machine_id, harness, source_message_id, selection_index, source_revision, source_body_hash, run_id, instance_id, launch_id, execution_key, control_id, request_digest, authorization_digest, grant_revision, grant_execution_revision, policy_revision, policy_execution_revision, resources_json, configuration_json, display_name, state, next_check_at, created_at, updated_at)
          SELECT CASE WHEN g % 100 = 0 THEN 'actor-other' ELSE 'actor-hot' END, 'cmd-' || g, 'sp-1', 'ch-' || (g % 300), 'actor-hot', 'mach-1', 'claude',
            CASE WHEN g % 3 = 0 THEN NULL ELSE 'msg-' || g END, 0, CASE WHEN g % 3 = 0 THEN NULL ELSE 1 END, repeat('a', 64),
            'ch-' || (g % 300) || ':' || g || '#1', 'ch-' || (g % 300) || ':' || g, 'launch-' || g, 'exec-' || g, 'ctrl-' || g, repeat('b', 64), repeat('c', 64),
            1, 1, 1, 1, '{}'::jsonb, '{}'::jsonb, 'claude', 'committed', now(), now() - (g || ' seconds')::interval, now() - (g || ' seconds')::interval
          FROM generate_series(1, 8000) g;
          INSERT INTO data.registration_launch_intents (actor_user_id, command_id, space_id, channel_id, owner_user_id, machine_id, harness, source_message_id, selection_index, source_revision, source_body_hash, run_id, instance_id, launch_id, execution_key, control_id, request_digest, authorization_digest, grant_revision, grant_execution_revision, policy_revision, policy_execution_revision, resources_json, configuration_json, display_name, state, next_check_at, created_at, updated_at)
          VALUES ('actor-hot', 'cmd-aborted-msg', 'sp-1', 'ch-aborted', 'actor-hot', 'mach-1', 'claude', 'msg-aborted', 0, 1, repeat('a', 64), 'ch-aborted:1#1', 'ch-aborted:1', 'launch-aborted-msg', 'exec-aborted-msg', 'ctrl-aborted-msg', repeat('b', 64), repeat('c', 64), 1, 1, 1, 1, '{}'::jsonb, '{}'::jsonb, 'claude', 'aborted', now(), now(), now())`);
        await f1.client.query("VACUUM ANALYZE data.registration_launch_intents");
        const priorSql = `SELECT 1 FROM (
          (SELECT 1 FROM data.registration_launch_intents WHERE actor_user_id=$1 AND command_id=ANY($4::text[]) LIMIT 1)
          UNION ALL
          (SELECT 1 FROM data.registration_launch_intents WHERE actor_user_id=$1 AND channel_id=$2 AND source_message_id=$3 LIMIT 1)
        ) prior LIMIT 1`;
        assert.equal((await f1.client.query(priorSql, ["actor-hot", "ch-aborted", "msg-aborted", ["other-cmd:0"]])).rows.length, 1);
        assert.equal((await f1.client.query(priorSql, ["actor-hot", "ch-aborted", "msg-missing", ["other-cmd:0"]])).rows.length, 0);
        await checkPlans(f1.client, priorSql, ["actor-hot", "ch-1", "msg-nonexistent", ["other-cmd:0"]], {
          name: "prior_intents", noSeqScan: ["registration_launch_intents"], expectedIndexes: ["registration_launch_actor_source_idx"],
        });
      } finally {
        await f1.close();
      }
    };

    const checkWaitingInstances = async () => {
      // 2. instances_waiting_rest_reason_idx.
      const f2 = await isolatedPostgres("p21_wait_idx");
      try {
        await f2.client.query(`
          INSERT INTO data.agent_registrations (owner_user_id, machine_id, harness, version, created_at, updated_at) VALUES ('owner-1', 'mach-target', 'claude', 1, now(), now()), ('owner-1', 'mach-other', 'claude', 1, now(), now());
          INSERT INTO data.space_agent_registrations (space_id, owner_user_id, machine_id, harness, display_name, configuration_json, version, created_at, updated_at) VALUES ('sp-1', 'owner-1', 'mach-target', 'claude', 'claude', '{}'::jsonb, 1, now(), now()), ('sp-1', 'owner-1', 'mach-other', 'claude', 'claude', '{}'::jsonb, 1, now(), now());
          INSERT INTO data.runs (run_id, channel_id, owner_user_id, status, version, metadata_json, created_at, updated_at)
          SELECT 'ch-' || (g % 200) || ':' || g || '#1', 'ch-' || (g % 200), 'owner-1', 'exited', 1, CASE WHEN g = 1 THEN '{"wakeAwaitingMessageId":"msg-wake-1"}'::jsonb ELSE '{}'::jsonb END, now(), now() FROM generate_series(1, 6000) g;
          INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, rest_state, rest_reason, version, created_at, updated_at)
          SELECT 'ch-' || (g % 200) || ':' || g, 'ch-' || (g % 200) || ':' || g || '#1', 'ch-' || (g % 200), g, 'offline',
            CASE WHEN g <= 2 THEN 'sleeping' WHEN g % 3 = 0 THEN 'stopped' ELSE 'sleeping' END,
            CASE WHEN g <= 2 THEN 'machine_offline' WHEN g % 500 = 0 THEN 'registration_disabled' ELSE NULL END, 1, now() - (g || ' seconds')::interval, now() - (g || ' seconds')::interval FROM generate_series(1, 6000) g;
          INSERT INTO data.run_agent_registrations (run_id, space_id, owner_user_id, machine_id, harness, allocation_id, actor_user_id, authorization_digest, grant_revision, grant_execution_revision, policy_revision, policy_execution_revision, requested_json, created_at)
          SELECT 'ch-' || (g % 200) || ':' || g || '#1', 'sp-1', 'owner-1', CASE WHEN g = 1 THEN 'mach-target' ELSE 'mach-other' END, 'claude', 'alloc-' || g, 'owner-1', repeat('a', 64), 1, 1, 1, 1, '{}'::jsonb, now() FROM generate_series(1, 6000) g`);
        await f2.client.query("VACUUM ANALYZE data.instances, data.run_agent_registrations, data.runs");
        const waitSql = `SELECT i.channel_id,i.instance_id,NULLIF(r.metadata_json->>'wakeAwaitingMessageId','') AS awaiting_message_id
          FROM data.instances i JOIN data.run_agent_registrations b ON b.run_id=i.run_id LEFT JOIN data.runs r ON r.run_id=i.run_id
          WHERE i.rest_state IN ('sleeping','interrupted') AND i.rest_reason=$3 AND b.owner_user_id=$1 AND b.machine_id=$2 LIMIT 200`;
        assert.deepEqual((await f2.client.query(waitSql, ["owner-1", "mach-target", "machine_offline"])).rows,
          [{ channel_id: "ch-1", instance_id: "ch-1:1", awaiting_message_id: "msg-wake-1" }]);
        await checkPlans(f2.client, waitSql, ["owner-1", "mach-target", "machine_offline"], {
          name: "waiting_inst", noSeqScan: ["instances"], expectedIndexes: ["instances_waiting_rest_reason_idx"],
        });
      } finally {
        await f2.close();
      }
    };

    const checkPageAgents = async () => {
      // 3. page_links_open_discussions_idx and page_agents_v4.
      const f3 = await isolatedPostgres("p21_page_agents");
      const db = createAuthorityDatabase({ connectionString: f3.url.toString(), shardId: "shard-0" });
      try {
        const now = new Date();
        const earlier = new Date(now.getTime() - 3600_000);
        const later = new Date(now.getTime() + 60_000);
        await f3.client.query(`
          INSERT INTO control.postgres_shards (shard_id, state, capacity_class, created_at, updated_at) VALUES ('shard-0', 'active', 'test', now(), now()) ON CONFLICT DO NOTHING;
          INSERT INTO control.space_placement (space_id, shard_id, placement_epoch, state, target_shard_id, plan_class, created_at, updated_at) VALUES ('sp-1', 'shard-0', 1, 'active', NULL, 'test', now(), now());
          INSERT INTO data.spaces (space_id, owner_user_id, name, search_rank_sequence, version, metadata_json, created_at, updated_at) VALUES ('sp-1', 'u-1', 'Space 1', 'sp-1', 1, '{}', now(), now());
          INSERT INTO data.space_members (space_id, user_id, role, version, created_at, updated_at) VALUES ('sp-1', 'u-1', 'owner', 1, now(), now());
          INSERT INTO data.channels (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, created_at, updated_at)
          SELECT 'ch-' || g, 'sp-1', 'Channel ' || g, 'ch-' || g, 'open', 'ch-' || g, 1, '{}'::jsonb, now(), now() FROM generate_series(1, 400) g`);
        const repo = new PostgresPageRepository(db);
        const pageIds = [];
        for (let g = 1; g <= 4; g++) {
          pageIds.push((await repo.create({ requestId: `req-pg-${g}`, spaceId: "sp-1", principal: { kind: "user", id: "u-1" }, title: `Page ${g}`, body: `# Page ${g}\n` })).page.pageId);
        }
        await f3.client.query(`INSERT INTO data.runs (run_id, channel_id, owner_user_id, status, version, metadata_json, created_at, updated_at)
          SELECT 'ch-' || ((g % 399) + 2) || ':' || g || '#1', 'ch-' || ((g % 399) + 2), 'u-1', 'exited', 1, '{}'::jsonb, $1, $1 FROM generate_series(1, 500) g`, [earlier]);
        await f3.client.query(`INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, rest_state, version, created_at, updated_at)
          SELECT 'ch-' || ((g % 399) + 2) || ':' || g, 'ch-' || ((g % 399) + 2) || ':' || g || '#1', 'ch-' || ((g % 399) + 2), g, 'offline', 'sleeping', 1, $1, $1 FROM generate_series(1, 500) g`, [earlier]);
        for (const q of [
          "INSERT INTO data.agent_registrations (owner_user_id, machine_id, harness, version, created_at, updated_at) VALUES ('u-1', 'm-1', 'codex', 1, $1, $1)",
          "INSERT INTO data.space_agent_registrations (space_id, owner_user_id, machine_id, harness, display_name, configuration_json, version, created_at, updated_at) VALUES ('sp-1', 'u-1', 'm-1', 'codex', 'codex', '{}'::jsonb, 1, $1, $1)",
          "INSERT INTO data.runs (run_id, channel_id, owner_user_id, status, version, metadata_json, created_at, updated_at) VALUES ('ch-1:1#1', 'ch-1', 'u-1', 'running', 1, '{}'::jsonb, $1, $1)",
          `INSERT INTO data.run_agent_registrations (run_id, space_id, owner_user_id, machine_id, harness, allocation_id, actor_user_id, authorization_digest, grant_revision, grant_execution_revision, policy_revision, policy_execution_revision, requested_json, created_at)
           VALUES ('ch-1:1#1', 'sp-1', 'u-1', 'm-1', 'codex', 'alloc-1', 'u-1', repeat('a', 64), 1, 1, 1, 1, '{}'::jsonb, $1)`,
          "INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, version, created_at, updated_at) VALUES ('ch-1:1', 'ch-1:1#1', 'ch-1', 1, 'busy', 1, $1, $1)",
        ]) {
          await f3.client.query(q, [now]);
        }
        await f3.client.query(`INSERT INTO data.page_links (space_id, link_id, page_id, conversation_id, block_id, source, created_by_kind, created_by_id, created_at, anchor_json, resolved_at, last_seen_at)
          SELECT 'sp-1', 'link-' || g, ($2::text[])[(g % 4) + 1], 'ch-' || ((g % 399) + 2), 'blk-' || g, CASE WHEN g % 2 = 0 THEN 'edit' ELSE 'read' END, 'agent', 'ch-' || ((g % 399) + 2) || ':1', $1,
            CASE WHEN g <= 2 THEN '{"quote":"q"}'::jsonb ELSE NULL END, NULL, $1 FROM generate_series(1, 4000) g`, [earlier, pageIds]);
        await f3.client.query(`INSERT INTO data.page_links (space_id, link_id, page_id, conversation_id, block_id, source, created_by_kind, created_by_id, created_at, last_seen_at)
          VALUES ('sp-1', 'link-live-stale', $4, 'ch-1', 'blk-stale', 'edit', 'agent', 'ch-1:1', $1, $1),
                 ('sp-1', 'link-live-fresh', $5, 'ch-1', 'blk-fresh', 'read', 'agent', 'ch-1:1', $2, $2),
                 ('sp-1', 'link-live-edit', $5, 'ch-1', 'blk-edit', 'edit', 'agent', 'ch-1:1', $3, $3)`, [earlier, later, now, pageIds[0], pageIds[1]]);
        await f3.client.query(`INSERT INTO data.page_cursor_trail (space_id, event_id, page_id, conversation_id, block_id, actor_kind, actor_id, verb, scope, created_at)
          SELECT 'sp-1', 'ev-' || g, ($2::text[])[(g % 4) + 1], 'ch-' || ((g % 399) + 2), 'blk-' || g, 'agent', 'ch-' || ((g % 399) + 2) || ':' || ((g % 500) + 1), 'editing', 'section', $1 FROM generate_series(1, 4000) g`, [earlier, pageIds]);
        await f3.client.query(`INSERT INTO data.page_cursor_trail (space_id, event_id, page_id, conversation_id, block_id, actor_kind, actor_id, verb, scope, created_at)
          VALUES ('sp-1', 'ev-live-unlinked', $2, 'ch-1', 'blk-3', 'agent', 'ch-1:1', 'editing', 'section', $1),
                 ('sp-1', 'ev-live-active', $3, 'ch-1', 'blk-4', 'agent', 'ch-1:1', 'reading', 'section', $1)`, [later, pageIds[2], pageIds[3]]);
        await f3.client.query("INSERT INTO data.page_unlinks (space_id, conversation_id, page_id, unlinked_by_kind, unlinked_by_id, unlinked_at) VALUES ('sp-1', 'ch-1', $2, 'user', 'u-1', $1)", [later, pageIds[2]]);
        await f3.client.query("VACUUM ANALYZE data.page_links, data.page_cursor_trail, data.instances, data.runs, data.channels");

        const byPage = new Map((await repo.agentsOnPages({ requestId: "req-pa", spaceId: "sp-1", principal: { kind: "user", id: "u-1" } })).pages.map((p) => [p.pageId, p]));
        assert.deepEqual([byPage.get(pageIds[0])?.agents.length ?? 0, byPage.get(pageIds[2])?.agents.length ?? 0, byPage.get(pageIds[1])?.discussions.length], [0, 0, 1]);
        assert.deepEqual(byPage.get(pageIds[1])?.agents.map((a) => [a.conversationId, a.blockId, a.activity]), [["ch-1", "blk-edit", "editing"]]);
        assert.deepEqual(byPage.get(pageIds[3])?.agents.map((a) => [a.conversationId, a.blockId, a.activity]), [["ch-1", "blk-4", "viewing"]]);

        await checkPlans(f3.client, `SELECT pl.page_id, pl.conversation_id, max(pl.last_seen_at) AS seen FROM data.page_links pl
          JOIN data.channels c ON c.space_id=pl.space_id AND c.channel_id=pl.conversation_id
          WHERE pl.space_id=$1 AND pl.anchor_json IS NOT NULL AND pl.resolved_at IS NULL GROUP BY pl.page_id, pl.conversation_id ORDER BY seen DESC LIMIT 1000`,
        ["sp-1"], { name: "open_disc", noSeqScan: ["page_links"], expectedIndexes: ["page_links_open_discussions_idx"] });

        await checkPlans(f3.client, `WITH live_channels AS MATERIALIZED (
            SELECT c.channel_id, MIN(i.created_at) AS earliest_live_created_at FROM data.instances i
            JOIN data.runs r ON r.run_id=i.run_id AND r.channel_id=i.channel_id JOIN data.channels c ON c.channel_id=i.channel_id AND c.space_id=$1
            WHERE i.status IN ('online','busy','idle') AND r.status IN ('running','stopping') GROUP BY c.channel_id
          ) SELECT DISTINCT ON (src.page_id, src.conversation_id) src.page_id, src.conversation_id, src.block_id, src.last_seen_at, src.source FROM (
            SELECT pl.page_id, pl.conversation_id, pl.block_id, pl.last_seen_at, pl.source FROM live_channels lc
              JOIN data.page_links pl ON pl.space_id=$1 AND pl.conversation_id=lc.channel_id WHERE pl.source IN ('read','edit') AND pl.last_seen_at>=lc.earliest_live_created_at
            UNION ALL
            SELECT t.page_id, t.conversation_id, t.block_id, t.created_at AS last_seen_at, CASE WHEN t.verb='editing' THEN 'edit' ELSE 'read' END AS source FROM live_channels lc
              JOIN data.page_cursor_trail t ON t.space_id=$1 AND t.conversation_id=lc.channel_id
              WHERE t.actor_kind='agent' AND t.verb IN ('reading','editing') AND t.created_at>=lc.earliest_live_created_at
                AND NOT EXISTS (SELECT 1 FROM data.page_unlinks u WHERE u.space_id=t.space_id AND u.conversation_id=t.conversation_id AND u.page_id=t.page_id)
          ) src ORDER BY src.page_id, src.conversation_id, CASE WHEN src.source='edit' THEN 0 ELSE 1 END, src.last_seen_at DESC LIMIT 1000`,
        ["sp-1"], { name: "page_agents_v4", modes: [false], noSeqScan: ["page_links", "page_cursor_trail"] });
      } finally {
        await db.close?.();
        await f3.close();
      }
    };

    const checkCoordStop = async () => {
      // 4. coordinator stop_due and channels_with_work terminal queries.
      const f4 = await isolatedPostgres("p21_coord_stop");
      try {
        await f4.client.query(`
          INSERT INTO data.agent_registrations (owner_user_id, machine_id, harness, version, created_at, updated_at) VALUES ('u-1', 'mach-1', 'claude', 1, now(), now());
          INSERT INTO data.space_agent_registrations (space_id, owner_user_id, machine_id, harness, display_name, configuration_json, version, created_at, updated_at) VALUES ('sp-1', 'u-1', 'mach-1', 'claude', 'claude', '{}'::jsonb, 1, now(), now());
          INSERT INTO data.channels (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, created_at, updated_at)
          SELECT 'ch-' || g, 'sp-1', 'Channel ' || g, 'ch-' || g, 'open', 'ch-' || g, 1, '{}'::jsonb, now(), now() FROM generate_series(1, 200) g;
          INSERT INTO data.runs (run_id, channel_id, owner_user_id, status, version, metadata_json, created_at, updated_at)
          SELECT (CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END) || ':' || g || '#1', CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END,
            'u-1', 'exited', 1, '{}'::jsonb, now() - (g || ' seconds')::interval, now() - (g || ' seconds')::interval FROM generate_series(1, 5000) g;
          INSERT INTO data.run_agent_registrations (run_id, space_id, owner_user_id, machine_id, harness, allocation_id, actor_user_id, authorization_digest, grant_revision, grant_execution_revision, policy_revision, policy_execution_revision, requested_json, created_at)
          SELECT (CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END) || ':' || g || '#1', 'sp-1', 'u-1', 'mach-1', 'claude', 'alloc-' || g, 'u-1', repeat('a', 64), 1, 1, 1, 1, '{}'::jsonb, now() FROM generate_series(1, 5000) g;
          INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, version, created_at, updated_at)
          SELECT (CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END) || ':' || g, (CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END) || ':' || g || '#1', CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END, g, 'offline', 1, now(), now() FROM generate_series(1, 5000) g;
          INSERT INTO data.agent_launches (launch_id, space_id, channel_id, trigger_id, launch_kind, owner_user_id, run_id, instance_id, execution_key, control_id, machine_id, state, spawn_payload_json, attempt, next_attempt_at, retryable, daemon_offline, version, created_at, updated_at)
          SELECT 'launch-' || g, 'sp-1', CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END, 'trig-' || g, 'message', 'u-1',
            (CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END) || ':' || g || '#1', (CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END) || ':' || g,
            'exec-' || g, 'ctrl-' || g, 'mach-1', 'connected', '{}'::jsonb, 0, now(), false, false, 1, now(), now() FROM generate_series(1, 5000) g;
          INSERT INTO data.registration_stop_intents (run_id, space_id, owner_user_id, machine_id, harness, instance_id, channel_id, execution_key, allocation_id, reason_code, control_id, state, created_at, completed_at)
          SELECT (CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END) || ':' || g || '#1', 'sp-1', 'u-1', 'mach-1', 'claude',
            (CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END) || ':' || g, CASE WHEN g <= 150 THEN 'ch-1' ELSE 'ch-' || ((g % 199) + 2) END,
            'exec-' || g, 'alloc-' || g, 'registration_run_terminal', 'stop-' || g, 'completed', now(), now() FROM generate_series(2, 5000) g`);
        await f4.client.query("VACUUM ANALYZE data.channels, data.runs, data.run_agent_registrations, data.instances, data.agent_launches, data.registration_stop_intents");
        const stopDueSql = `SELECT MIN(u.updated_at) AS stop_due FROM (
            SELECT run.run_id, run.channel_id, run.owner_user_id, run.updated_at FROM data.runs run
            WHERE run.channel_id=$1 AND run.status IN ('exited','failed','stopped','cancelled') AND NOT EXISTS (SELECT 1 FROM data.registration_stop_intents s WHERE s.run_id=run.run_id) OFFSET 0
          ) u JOIN data.run_agent_registrations b ON b.run_id=u.run_id AND b.owner_user_id=u.owner_user_id JOIN data.channels c ON c.channel_id=u.channel_id AND c.space_id=b.space_id
          WHERE EXISTS (SELECT 1 FROM data.instances i WHERE i.run_id=u.run_id AND i.channel_id=$1) OR EXISTS (SELECT 1 FROM data.agent_launches l WHERE l.run_id=u.run_id AND l.channel_id=$1)`;
        assert.ok((await f4.client.query(stopDueSql, ["ch-1"])).rows[0]?.stop_due);
        await checkPlans(f4.client, stopDueSql, ["ch-1"], { name: "stop_due_v9", noSeqScan: ["instances", "agent_launches"] });

        const workSql = `SELECT u.channel_id FROM (
            SELECT run.run_id, run.channel_id, b.space_id FROM data.runs run
            JOIN data.run_agent_registrations b ON b.run_id=run.run_id AND b.owner_user_id=run.owner_user_id
            WHERE run.status IN ('exited','failed','stopped','cancelled') AND NOT EXISTS (SELECT 1 FROM data.registration_stop_intents s WHERE s.run_id=run.run_id) OFFSET 0
          ) u JOIN data.channels c ON c.channel_id=u.channel_id AND c.space_id=u.space_id
          LEFT JOIN data.instances i ON i.run_id=u.run_id AND i.channel_id=u.channel_id
          LEFT JOIN data.agent_launches l ON l.run_id=u.run_id AND l.channel_id=u.channel_id WHERE i.run_id IS NOT NULL OR l.run_id IS NOT NULL`;
        assert.deepEqual((await f4.client.query(workSql)).rows.map((r) => r.channel_id), ["ch-1"]);
        await checkPlans(f4.client, workSql, [], { name: "channels_with_work_v9", modes: [false], noSeqScan: ["instances", "agent_launches"] });
      } finally {
        await f4.close();
      }
    };

    await Promise.all([checkLaunchIntents(), checkWaitingInstances(), checkPageAgents(), checkCoordStop()]);
  });

  integration("0326 live timeline heads, hot probes, outline filter, harness actions, content_refs, and textTaskWatermark plans stay bounded", async () => {
    const f = await isolatedPostgres("hot_probes_and_watermarks", { shard: true });
    const { client } = f;
    const db = createAuthorityDatabase({ connectionString: f.url.toString(), shardId: "shard-0" });
    try {
      await client.query(`
        INSERT INTO control.space_placement (space_id, shard_id, placement_epoch, state, plan_class, created_at, updated_at) VALUES ('sp-hot', 'shard-0', 1, 'active', 'standard', now(), now());
        INSERT INTO data.spaces (space_id, name, owner_user_id, search_rank_sequence, version, created_at, updated_at) VALUES ('sp-hot', 'Hot Space', 'u-owner', 'sp-rk-1', 1, now(), now());
        INSERT INTO data.space_members (space_id, user_id, role, version, created_at, updated_at) VALUES ('sp-hot', 'u-owner', 'owner', 1, now(), now());
        INSERT INTO data.channels (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, activity_at, created_at, updated_at)
        SELECT 'ch-bg-' || lpad(g::text, 3, '0'), 'sp-hot', 'bg-' || g, 'bg-' || g, 'open', 'rk-' || g, 1, '{}'::jsonb, now() - (g || ' minutes')::interval, now() - (g || ' minutes')::interval, now() FROM generate_series(1, 40) g;
        INSERT INTO data.channels (channel_id, space_id, name, name_key, mode, search_rank_sequence, version, metadata_json, activity_at, created_at, updated_at)
        VALUES ('ch-target', 'sp-hot', 'target', 'target', 'open', 'rk-target', 1, '{}'::jsonb, now(), now(), now()),
               ('ch-outline', 'sp-hot', 'Outline', 'ch-outline', 'open', 'rk-outline', 1, '{}'::jsonb, now(), now(), now());
        INSERT INTO data.messages (space_id, channel_id, message_id, timeline_sequence, entity_version, author_kind, author_id, message_kind, content_hash, payload_kind, payload_ref, sent_at, updated_at, created_at, search_rank_sequence, preview_json, deleted_at)
        SELECT 'sp-hot', CASE WHEN g <= 800 THEN 'ch-target' ELSE 'ch-bg-' || lpad(((g - 801) % 40 + 1)::text, 3, '0') END, 'msg-' || g,
          CASE WHEN g <= 800 THEN g ELSE ((g - 801) / 40) + 1 END, 1, 'user', 'u-owner', 'xmatrix.message.text', repeat('a', 64), 'inline', 'inline',
          now() - ((2000 - g) || ' seconds')::interval, now(), now() - ((2000 - g) || ' seconds')::interval, 'srk-' || lpad(g::text, 6, '0'),
          jsonb_build_object('bodyPreview', 'hello ' || g, 'senderSnapshot', '{}'::jsonb), CASE WHEN g = 800 THEN now() ELSE NULL END FROM generate_series(1, 1600) g;
        INSERT INTO data.messages (space_id, channel_id, message_id, timeline_sequence, position, entity_version, author_kind, author_id, message_kind, content_hash, payload_kind, payload_ref, sent_at, updated_at, search_rank_sequence, created_at, legacy_body)
        VALUES ('sp-hot', 'ch-outline', 'm-act-1', 1, '0000000000000000001', 1, 'agent', 'a-1', 'xmatrix.activity', 'h1', 'inline', 'inline', now(), now(), '0001', now(), '## Ignored Activity'),
               ('sp-hot', 'ch-outline', 'm-quiet-1', 2, '0000000000000000002', 1, 'user', 'u-owner', 'xmatrix.quiet', 'h2', 'inline', 'inline', now(), now(), '0002', now(), '## Ignored Quiet'),
               ('sp-hot', 'ch-outline', 'm-ev-1', 3, '0000000000000000003', 1, 'app', 'gh', 'event', 'h3', 'inline', 'inline', now(), now(), '0003', now(), '## Ignored Event'),
               ('sp-hot', 'ch-outline', 'm-sys-1', 4, '0000000000000000004', 1, 'system', 'sys', 'xmatrix.message.text', 'h4', 'inline', 'inline', now(), now(), '0004', now(), '## Ignored System'),
               ('sp-hot', 'ch-outline', 'm-prose-1', 5, '0000000000000000005', 1, 'agent', 'a-1', 'xmatrix.message.text', 'h5', 'inline', 'inline', now(), now(), '0005', now(), '## Real Heading 1'),
               ('sp-hot', 'ch-outline', 'm-prose-2', 6, '0000000000000000006', 1, 'user', 'u-owner', 'xmatrix.message.text', 'h6', 'inline', 'inline', now(), now(), '0006', now(), '## Real Heading 2');
        INSERT INTO data.content_objects (space_id, object_id, object_kind, storage_key, checksum, byte_length, direct_child_count, direct_child_bytes, direct_children_digest, created_at, gc_not_before)
        VALUES ('sp-hot', 'obj-1', 'blob', 'objects/' || repeat('b', 64), repeat('b', 64), 128, 0, 0, repeat('0', 64), now(), now());
        INSERT INTO data.content_refs (space_id, root_set_id, generation, ref_id, child_object_id, child_checksum, child_bytes, logical_bytes, owner_kind, owner_id, created_at)
        SELECT 'sp-hot', 'root-' || g, 0, 'ref-' || g, CASE WHEN g <= 3000 THEN 'obj-1' ELSE 'obj-' || g END, lpad(to_hex(g), 64, '0'), 128, 128, 'message_attachment', 'msg-' || g, now() - (g || ' seconds')::interval FROM generate_series(1, 8000) g;
        INSERT INTO data.message_attention (space_id, subject_id, channel_id, message_id, kind, timeline_sequence, awaiting_response, created_at)
        SELECT 'sp-hot', 'user:u-' || (g % 50), 'ch-target', 'msg-' || (g % 799 + 1), 'mention', (g % 799 + 1), false, now() FROM generate_series(1, 2000) g ON CONFLICT DO NOTHING;
        INSERT INTO data.message_annotations (space_id, annotation_id, channel_id, message_id, namespace, payload_json, author_user_id, author_label, version, created_at, updated_at)
        SELECT 'sp-hot', 'ann-' || g, 'ch-target', 'msg-1', CASE WHEN g % 3 = 0 THEN '${COMMAND_RESULT_ANNOTATION_NAMESPACE}' ELSE 'xmatrix.other' END,
          CASE WHEN g % 3 = 0 THEN jsonb_build_object('connectorReceipt', jsonb_build_object('appId', CASE WHEN g % 6 = 0 THEN 'gmail' ELSE 'github' END), 'pad', repeat('x', 200)) ELSE jsonb_build_object('pad', repeat('x', 200)) END,
          'xmatrix', 'xMatrix', 1, now() - (g || ' minutes')::interval, now() FROM generate_series(1, 3000) g;
        INSERT INTO data.app_connector_connections (connection_id, space_id, provider_id, provider_name, status, auth_mode, scopes_json, secret_refs_json, capabilities_json, channel_ids_json, created_by, search_rank_sequence, version, created_at, updated_at)
        VALUES ('sp-hot:gmail', 'sp-hot', 'gmail', 'Gmail', 'configured', 'oauth', '[]', '[]', '[]', '[]', 'u-owner', 'crk-1', 1, now(), now());
        INSERT INTO data.app_connector_executions (execution_id, space_id, connection_id, channel_id, message_id, provider_id, provider_name, status, requested_by, result_summary, version, created_at, updated_at)
        SELECT 'exec-' || g, 'sp-hot', 'sp-hot:gmail', 'ch-target', 'msg-1', CASE WHEN g % 5 = 0 THEN 'gmail' ELSE 'github' END, 'Gmail', CASE WHEN g % 10 = 0 THEN 'failed' ELSE 'completed' END, 'u-owner', CASE WHEN g % 4 = 0 THEN NULL ELSE 'ok' END, 1, now() - (g || ' minutes')::interval, now() FROM generate_series(1, 3000) g;
        INSERT INTO data.runs (run_id, owner_user_id, channel_id, status, version, metadata_json, created_at, updated_at)
        SELECT 'ch-target:' || g || '#1', 'u-owner', 'ch-target', 'exited', 1, jsonb_build_object('machineId', 'machine-target', 'hostId', 'h', 'executionKey', 'k-' || g), now() - (g || ' minutes')::interval, now() - (g || ' minutes')::interval FROM generate_series(1, 1500) g;
        INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, version, created_at, updated_at)
        SELECT 'ch-target:' || g, 'ch-target:' || g || '#1', 'ch-target', g, CASE WHEN g = 1500 THEN 'busy' ELSE 'offline' END, 1, now() - (g || ' minutes')::interval, now() - (g || ' minutes')::interval FROM generate_series(1, 1500) g;
        INSERT INTO data.runs (run_id, owner_user_id, channel_id, status, version, metadata_json, created_at, updated_at) VALUES ('ch-target:1501#1', 'u-owner', 'ch-target', 'running', 1, '{"machineId":"machine-target","hostId":"h","executionKey":"k-1501"}'::jsonb, now(), now());
        INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, version, created_at, updated_at) VALUES ('ch-target:1501', 'ch-target:1501#1', 'ch-target', 1501, 'online', 1, now(), now());
        INSERT INTO data.agent_registrations (owner_user_id, machine_id, harness, version, created_at, updated_at) VALUES ('u-owner', 'machine-target', 'codex', 1, now(), now()), ('u-owner', 'machine-other', 'codex', 1, now(), now());
        INSERT INTO data.space_agent_registrations (space_id, owner_user_id, machine_id, harness, display_name, configuration_json, version, created_at, updated_at) VALUES ('sp-hot', 'u-owner', 'machine-target', 'codex', 'codex', '{}', 1, now(), now()), ('sp-hot', 'u-owner', 'machine-other', 'codex', 'codex', '{}', 1, now(), now());
        INSERT INTO data.space_agent_registration_access (space_id, owner_user_id, machine_id, harness, grant_state, grant_revision, grant_limits, policy_state, policy_revision, policy_limits, updated_at)
        VALUES ('sp-hot', 'u-owner', 'machine-target', 'codex', 'active', 1, '{}', 'enabled', 1, '{}', now()), ('sp-hot', 'u-owner', 'machine-other', 'codex', 'revoked', 2, '{}', 'enabled', 1, '{}', now());
        INSERT INTO data.runs (run_id, owner_user_id, channel_id, status, version, metadata_json, created_at, updated_at)
        SELECT 'ch-bg-001:' || g || '#1', 'u-owner', 'ch-bg-001', 'exited', 1, '{"machineId":"machine-other"}'::jsonb, now(), now() FROM generate_series(1, 300) g;
        INSERT INTO data.run_agent_registrations (run_id, space_id, owner_user_id, machine_id, harness, actor_user_id, allocation_id, authorization_digest, grant_revision, grant_execution_revision, policy_revision, policy_execution_revision, requested_json)
        SELECT 'ch-bg-001:' || g || '#1', 'sp-hot', 'u-owner', 'machine-other', 'codex', 'u-owner', 'alloc-' || g, repeat('c', 64), 1, 1, 1, 1, '{}'::jsonb FROM generate_series(1, 300) g;
        INSERT INTO data.registration_access_changes (space_id, owner_user_id, machine_id, harness, authority, revision, actor_user_id, command_id, request_digest, reconcile_state, created_at)
        SELECT 'sp-hot', 'u-owner', 'machine-other', 'codex', 'owner', g, 'u-owner', 'cmd-rac-' || g, repeat('d', 64), CASE WHEN g <= 10 THEN 'pending' ELSE 'completed' END, now() - (g || ' seconds')::interval FROM generate_series(1, 60) g;
        INSERT INTO data.machine_daemon_commands (command_id, owner_user_id, machine_id, command_type, status, attempts, version, lease_owner, lease_generation, lease_until, payload_json, available_at, expires_at, created_at, updated_at, completed_at)
        SELECT CASE WHEN g % 16 = 0 THEN 'memory-organizer:ch-' || (g % 200) || ':sp-1:10:r1:' || g ELSE 'hist-cmd-' || g END, 'owner-ttw', 'machine-' || (g % 4),
          CASE WHEN g % 16 = 0 THEN 'text_task' WHEN g % 4 = 1 THEN 'harness_action' WHEN g % 4 = 2 THEN 'sleep' ELSE 'quota_probe' END,
          CASE WHEN g % 250 = 0 THEN 'leased' WHEN g % 200 = 0 THEN 'pending' ELSE 'completed' END, 1, 1,
          CASE WHEN g % 250 = 0 THEN 'daemon-' || (g % 4) END, CASE WHEN g % 250 = 0 THEN 1 ELSE 0 END, CASE WHEN g % 250 = 0 THEN now() + interval '5 minutes' END,
          jsonb_build_object('type', 'machine_harness_action', 'requestId', 'req-' || g, 'presetId', 'codex', 'action', CASE WHEN g % 80 = 0 THEN 'update' ELSE 'release' END, 'pad', repeat('x', 300)),
          now() - ((g + 100000) || ' seconds')::interval, now() + interval '1 day', now() - ((g + 100000) || ' seconds')::interval, now() - ((g + 100000) || ' seconds')::interval,
          CASE WHEN g % 250 = 0 OR g % 200 = 0 THEN NULL ELSE now() - ((g + 99990) || ' seconds')::interval END
        FROM generate_series(1, 8000) g;
        INSERT INTO data.machine_daemon_commands (command_id, owner_user_id, machine_id, command_type, status, attempts, version, payload_json, available_at, expires_at, created_at, updated_at)
        VALUES ('harness:00000000-0000-4000-8000-000000000001', 'owner-ttw', 'machine-0', 'harness_action', 'pending', 0, 1, '{"type":"machine_harness_action","requestId":"harness:00000000-0000-4000-8000-000000000001","presetId":"codex","action":"update"}'::jsonb, now(), now() + interval '1 hour', now() - interval '5 minutes', now()),
               ('harness:00000000-0000-4000-8000-000000000002', 'owner-ttw', 'machine-0', 'harness_action', 'completed', 1, 1, '{"type":"machine_harness_action","requestId":"harness:00000000-0000-4000-8000-000000000002","presetId":"claude","action":"release"}'::jsonb, now(), now() + interval '1 hour', now() - interval '2 minutes', now())`);
      await client.query("VACUUM ANALYZE data.channels, data.messages, data.content_objects, data.content_refs, data.message_attention, data.message_annotations, data.app_connector_executions, data.runs, data.instances, data.run_agent_registrations, data.registration_access_changes, data.machine_daemon_commands");

      // Functional checks: outlineCandidates, page_conversations_v1, completeChanges, readRecentHarnessActions, textTaskWatermark.
      const candidates = await readChannelOutlineCandidates(db, { requestId: "req-out", spaceId: "sp-hot", channelId: "ch-outline", principal: { kind: "user", id: "u-owner" }, limit: 2 });
      assert.deepEqual(candidates.map((r) => r.messageId), ["m-prose-1", "m-prose-2"]);

      const convSpy = captureQuery(db, "page_conversations_v1");
      const convs = await convSpy.database.transaction({ requestId: "t-conv", operation: "test.conv" }, (tx) => describePageConversations(tx, "sp-hot", "u-owner", ["ch-target"], { includeAgents: false }));
      assert.equal(convs[0].head?.messageId, "msg-799");

      const revSpy = captureQuery(db, "registration_revocation_changes_complete_channel_v5");
      assert.equal(await new PostgresRegistrationRevocationRepository(revSpy.database).completeChanges("ch-target"), 0);

      const haSpy = captureQuery(db, "machine_harness_action_recent_v2");
      assert.deepEqual((await readRecentHarnessActions(haSpy.database, { requestId: "req-ha", ownerUserId: "owner-ttw", machineId: "machine-0" })).map((r) => r.controlId),
        ["harness:00000000-0000-4000-8000-000000000001"]);

      const snapSql = `WITH candidate_runs AS (
          SELECT r.run_id FROM data.runs r WHERE r.owner_user_id=$1 AND r.channel_id=$2 AND r.status IN ('running','stopping') AND r.metadata_json->>'machineId'=$3
          UNION SELECT i.run_id FROM data.instances i WHERE i.channel_id=$2 AND i.status<>'offline'
        ) SELECT r.run_id FROM candidate_runs cand JOIN data.runs r ON r.run_id=cand.run_id LEFT JOIN data.instances i ON i.run_id=r.run_id
        WHERE r.owner_user_id=$1 AND r.channel_id=$2 AND (r.status IN ('running','stopping') OR (r.status IN ('exited','failed','stopped') AND i.status<>'offline'))
          AND r.metadata_json->>'machineId'=$3 ORDER BY r.run_id LIMIT 1001 FOR UPDATE OF r`;
      assert.deepEqual((await client.query(snapSql, ["u-owner", "ch-target", "machine-target"])).rows.map((r) => r.run_id), ["ch-target:1500#1", "ch-target:1501#1"]);

      await checkPlans(client, convSpy.captured.text, convSpy.captured.values, { name: "page_conv", expectedIndexes: ["messages_channel_live_timeline_idx"], forbiddenIndexes: ["messages_channel_position_idx"], maxBuffers: 60 });
      await checkPlans(client, "SELECT r.ref_id FROM data.content_refs r WHERE r.space_id = $1 AND r.generation = 0 AND r.ref_id = $2 LIMIT 2", ["sp-hot", "ref-missing"], { name: "cr_existing", expectedIndexes: ["content_refs_space_ref_idx"], maxBuffers: 15 });
      await checkPlans(client, "SELECT ref_id FROM data.content_refs WHERE space_id = $1 AND child_object_id = $2 LIMIT 2", ["sp-hot", "obj-4000"], { name: "cr_holders", noSeqScan: ["content_refs"], expectedIndexes: ["content_refs_space_child_object_idx"], maxBuffers: 20 });
      await checkPlans(client, "SELECT 1 FROM data.content_refs r WHERE r.space_id = $1 AND r.child_object_id = $2 AND NOT (r.generation = 0 AND r.root_set_id = $3 AND r.ref_id = $4) LIMIT 1", ["sp-hot", "obj-4000", "root-4000", "ref-4000"], { name: "cr_expire", noSeqScan: ["content_refs"], expectedIndexes: ["content_refs_space_child_object_idx"], maxBuffers: 20 });
      await checkPlans(client, "SELECT 1 FROM data.message_attention a WHERE a.space_id=$1 AND a.channel_id=$2 AND a.message_id=$3 AND a.subject_id LIKE 'user:%' AND a.kind IN ('mention','reply','broadcast') LIMIT 1", ["sp-hot", "ch-target", "msg-missing"], { name: "msg_attn", expectedIndexes: ["message_attention_channel_message_user_idx"], maxBuffers: 15 });
      await checkPlans(client, "SELECT MIN(created_at) FROM data.message_annotations WHERE space_id=$1 AND namespace=$2 AND payload_json->'connectorReceipt'->>'appId'=$3", ["sp-hot", COMMAND_RESULT_ANNOTATION_NAMESPACE, "gmail"], { name: "msg_ann", noSeqScan: ["message_annotations"], expectedIndexes: ["message_annotations_connector_receipt_expiry_idx"], maxBuffers: 15 });
      await checkPlans(client, "SELECT MIN(created_at) FROM data.app_connector_executions WHERE space_id=$1 AND provider_id=$2 AND status IN ('completed','failed','blocked') AND (result_summary IS NOT NULL OR reason IS NOT NULL)", ["sp-hot", "gmail"], { name: "app_exec", expectedIndexes: ["app_connector_executions_expiry_idx"], maxBuffers: 15 });
      await checkPlans(client, snapSql, ["u-owner", "ch-target", "machine-target"], { name: "ml_snap", expectedIndexes: ["instances_channel_non_offline_idx"], maxBuffers: 50, readOnly: false });
      await checkPlans(client, revSpy.captured.text, revSpy.captured.values, { name: "rev_comp", modes: [false], forbiddenIndexes: ["run_agent_registrations_scope_idx"], maxBuffers: 120, readOnly: false });
      await checkPlans(client, haSpy.captured.text, haSpy.captured.values, { name: "recent_ha", noSeqScan: ["machine_daemon_commands"], expectedIndexes: ["machine_daemon_commands_harness_action_idx"], maxBuffers: 40 });

      // textTaskWatermark semantic & Index Only Scan plan checks.
      const ttwSpy = captureQuery(db, "machine_control_text_task_watermark_v2");
      const mcRepo = new PostgresMachineControlRepository(ttwSpy.database);
      const targets = [0, 1, 2, 3].map((i) => ({ ownerUserId: "owner-ttw", machineId: `machine-${i}` }));
      for (const [label, prefix, expectCompleted] of [["miss", "memory-organizer:ch-absent:", false], ["hit", "memory-organizer:ch-16:", true]]) {
        assert.equal(Boolean((await mcRepo.textTaskWatermark({ requestId: `req-ttw-${label}`, targets, commandIdPrefix: prefix })).latestCompleted), expectCompleted);
        for (const generic of [false, true]) {
          const { nodes } = await explainPlanNodes(client, ttwSpy.captured.text, ttwSpy.captured.values, { generic, ...(generic ? { statementName: `ttw_${label}_g` } : {}) });
          const cmdNodes = nodes.filter((n) => n["Relation Name"] === "machine_daemon_commands");
          assert.ok(cmdNodes.length > 0);
          let buffers = 0;
          for (const n of cmdNodes) {
            assert.equal(n["Node Type"], "Index Only Scan");
            assert.equal(n["Index Name"], "machine_daemon_commands_text_task_idx");
            buffers += planBuffers(n);
          }
          assert.ok(buffers <= 100, `ttw ${label} (${generic}): buffers ${buffers} > 100`);
        }
      }

      // Cross-machine/owner textTaskWatermark aggregation + expired pending + ASCII boundary.
      const tOlder = "2026-12-11T18:00:00.000Z";
      const tNewer = "2026-12-11T18:25:00.000Z";
      const tFuture = "2099-12-11T19:00:00.000Z";
      const tPast = "2020-01-01T00:00:00.000Z";
      await client.query(`INSERT INTO data.machine_daemon_commands (command_id, owner_user_id, machine_id, command_type, payload_json, status, attempts, version, lease_owner, lease_generation, lease_until, created_at, updated_at, completed_at, expires_at)
        VALUES ($1,'user-1','machine-a','text_task','{}','completed',1,1,NULL,0,NULL,$5,$5,$5,$7),
               ($2,'user-2','machine-b','text_task','{}','completed',1,1,NULL,0,NULL,$6,$6,$6,$7),
               ($3,'user-1','machine-a','text_task','{}','pending',0,1,NULL,0,NULL,$5,$5,NULL,$8),
               ($4,'user-2','machine-b','text_task','{}','leased',1,1,'daemon-b',1,$7,$6,$6,NULL,$7),
               ('memory-organizer:ch-3;adjacent','user-1','machine-a','text_task','{}','completed',1,1,NULL,0,NULL,$6,$6,$6,$7),
               ('memory-organizer:ch-3;adjacent-live','user-1','machine-a','text_task','{}','leased',1,1,'daemon-a',1,$7,$6,$6,NULL,$7)`,
      ["memory-organizer:ch-1:sp-1:10:r2:aaaaaaaa", "memory-organizer:ch-1:sp-1:14:r5:p:page-1:bbbb", "memory-organizer:ch-1:sp-1:15:r6:cccc", "memory-organizer:ch-2:sp-1:20:r9:dddd", tOlder, tNewer, tFuture, tPast]);
      const wmTargets = [{ ownerUserId: "user-1", machineId: "machine-a" }, { ownerUserId: "user-2", machineId: "machine-b" }];
      const ch1 = await mcRepo.textTaskWatermark({ requestId: "wm-1", targets: wmTargets, commandIdPrefix: "memory-organizer:ch-1:" });
      assert.deepEqual([ch1.hasInFlight, ch1.latestCompleted?.commandId, ch1.latestCompleted?.completedAtMs], [false, "memory-organizer:ch-1:sp-1:14:r5:p:page-1:bbbb", Date.parse(tNewer)]);
      const ch2 = await mcRepo.textTaskWatermark({ requestId: "wm-2", targets: wmTargets, commandIdPrefix: "memory-organizer:ch-2:" });
      assert.deepEqual([ch2.hasInFlight, ch2.latestCompleted], [true, null]);
      const ch3 = await mcRepo.textTaskWatermark({ requestId: "wm-3", targets: wmTargets, commandIdPrefix: "memory-organizer:ch-3:" });
      assert.deepEqual([ch3.hasInFlight, ch3.latestCompleted], [false, null]);
    } finally {
      await f.close();
    }
  });

  integration("0346 online indexes and stable now() lifecycle bounds eliminate Seq Scans and full-index expiry scans", async () => {
    const f = await isolatedPostgres("p24_patrol_idx");
    try {
      // 1. page_revisions_space_created_idx for page_briefing_spans_v1.
      const pageIds = Array.from({ length: 200 }, (_, i) => `page-${i + 1}`);
      await f.client.query(`
        INSERT INTO data.page_revisions (space_id, page_id, revision, body, authors_json, conversation_ids, kind, created_at)
        SELECT 'sp-1', 'page-' || ((g % 200) + 1), (g / 200) + 1, '# Page ' || g || E'\n' || repeat('x', 500),
          '[]'::jsonb, '{}'::text[], 'edit',
          CASE WHEN g <= 10 THEN now() - (g || ' minutes')::interval ELSE now() - ((g % 45 + 3) || ' days')::interval END
        FROM generate_series(1, 6000) g`);
      await f.client.query("VACUUM ANALYZE data.page_revisions");
      const nowIso = new Date().toISOString();
      const dayAgoIso = new Date(Date.now() - 86_400_000).toISOString();
      await checkPlans(f.client, `SELECT page_id, min(revision)::text AS first, max(revision)::text AS last, max(created_at) AS at
        FROM data.page_revisions
        WHERE space_id=$1 AND page_id=ANY($2::text[]) AND created_at >= $3 AND created_at < $4
          AND created_at > now() - make_interval(days => $5)
        GROUP BY page_id ORDER BY max(created_at) DESC, page_id LIMIT 50`,
      ["sp-1", pageIds, dayAgoIso, nowIso, 366], {
        name: "page_briefing_spans_v1",
        noSeqScan: ["page_revisions"],
        expectedIndexes: ["page_revisions_space_created_idx"],
        maxBuffers: 60,
      });
      await checkPlans(f.client, `SELECT r.space_id, r.page_id, r.revision, r.based_on_revision, r.created_at, r.authors_json
        FROM data.page_revisions r
        WHERE r.space_id=$1 AND r.page_id = ANY($2::text[]) AND r.conversation_ids @> ARRAY[$3::text]
          AND r.kind IN ('edit','accepted','restore')`,
      ["sp-1", ["page-1"], "conv-1"], {
        name: "page_message_edits_revs_no_regression",
        noSeqScan: ["page_revisions"],
        forbiddenIndexes: ["page_revisions_space_created_idx"],
      });

      // 2. page_briefings_reader_done_updated_idx for page_briefing_earlier_v3.
      await f.client.query(`
        INSERT INTO data.page_briefings (space_id, source_hash, state, reader_user_id, stretch_from, stretch_to, source_json, body_json, attempts, started_at, updated_at)
        SELECT 'sp-1', lpad(to_hex(g), 64, '0'),
          CASE WHEN g % 5 = 0 THEN 'failed' ELSE 'done' END,
          CASE WHEN g % 3 = 0 THEN 'reader-1' ELSE 'reader-other' END,
          now() - ((g + 1) || ' days')::interval,
          now() - (g || ' days')::interval,
          '{}'::jsonb,
          CASE WHEN g % 5 = 0 THEN NULL ELSE '{}'::jsonb END,
          1, now() - (g || ' hours')::interval, now() - (g || ' hours')::interval
        FROM generate_series(1, 1500) g`);
      await f.client.query("VACUUM ANALYZE data.page_briefings");
      await checkPlans(f.client, `SELECT body_json,source_json,updated_at FROM data.page_briefings
        WHERE space_id=$1 AND reader_user_id=$2 AND stretch_to - stretch_from = $4::timestamptz - $3::timestamptz
          AND stretch_to <= $4::timestamptz AND state='done' AND source_hash<>$5
        ORDER BY updated_at DESC LIMIT 1`,
      ["sp-1", "reader-1", dayAgoIso, nowIso, "f".repeat(64)], {
        name: "page_briefing_earlier_v3",
        noSeqScan: ["page_briefings"],
        expectedIndexes: ["page_briefings_reader_done_updated_idx"],
        maxBuffers: 40,
      });

      // 3. app_gmail_notifications_pending_idx for gmail_route_pending_v1 & gmail_route_outbox_capacity_v1.
      await f.client.query(`
        INSERT INTO data.app_gmail_routes (route_id, space_id, connection_id, credential_version, connection_generation, created_by, mailbox_digest, token_digest, oauth_nonce_digest, encrypted_value_json, history_id, enabled)
        VALUES ('route-hot', 'sp-1', 'conn-1', 1, 'gen-1', 'user-1', repeat('a', 64), repeat('b', 64), repeat('c', 64), '{}'::jsonb, '1', true),
               ('route-cold', 'sp-1', 'conn-2', 1, 'gen-1', 'user-1', repeat('d', 64), repeat('e', 64), repeat('f', 64), '{}'::jsonb, '1', true);
        INSERT INTO data.app_gmail_notifications (route_id, message_id, delivered_at, created_at)
        SELECT CASE WHEN g <= 3900 THEN 'route-hot' ELSE 'route-cold' END,
          'msg-' || lpad(g::text, 6, '0'),
          CASE WHEN g <= 2 THEN NULL ELSE now() - (g || ' minutes')::interval END,
          now() - (g || ' minutes')::interval
        FROM generate_series(1, 4000) g`);
      await f.client.query("VACUUM ANALYZE data.app_gmail_notifications");
      await checkPlans(f.client, `SELECT message_id FROM data.app_gmail_notifications
        WHERE route_id=$1 AND delivered_at IS NULL ORDER BY message_id LIMIT 50`,
      ["route-hot"], {
        name: "gmail_route_pending_v1",
        noSeqScan: ["app_gmail_notifications"],
        expectedIndexes: ["app_gmail_notifications_pending_idx"],
        maxBuffers: 20,
      });
      await checkPlans(f.client, `SELECT count(*) AS count
        FROM (SELECT 1 FROM data.app_gmail_notifications WHERE route_id=$1 AND delivered_at IS NULL LIMIT 201) n`,
      ["route-hot"], {
        name: "gmail_route_outbox_capacity_v1",
        noSeqScan: ["app_gmail_notifications"],
        expectedIndexes: ["app_gmail_notifications_pending_idx"],
        maxBuffers: 20,
      });

      // 4. Lifecycle maintenance uses stable now() so partial expiry batches bound the index scan.
      await f.client.query(`
        INSERT INTO data.idempotency_keys (space_id, idempotency_key, command_kind, request_digest, result_json, created_at, expires_at)
        SELECT 'sp-1', 'idem-' || g, 'message.append', repeat('1', 64), '{}'::jsonb,
          now() - interval '2 days',
          CASE WHEN g <= 5 THEN now() - (g || ' minutes')::interval ELSE now() + (g || ' minutes')::interval END
        FROM generate_series(1, 5005) g;
        INSERT INTO data.message_sequence_reservations (space_id, command_id, channel_id, sequence, state, created_at, updated_at, expires_at)
        SELECT 'sp-1', 'cmd-' || g, 'ch-1', g, 'committed',
          now() - interval '2 days', now() - interval '2 days',
          CASE WHEN g <= 5 THEN now() - (g || ' minutes')::interval ELSE now() + (g || ' minutes')::interval END
        FROM generate_series(1, 5005) g;
        INSERT INTO data.agent_message_executions (binding_id, space_id, channel_id, run_id, instance_id, execution_id, revision, binding_digest, report_digest, source_message_id, source_entity_version, source_body_hash, source_sequence, source_count, state, started_at_millis, updated_at_millis, created_at, observed_at, expires_at)
        SELECT 'bind-' || g, 'sp-1', 'ch-1', 'run-' || g, 'inst-' || g, 'exec-' || g, 1,
          repeat('2', 64), repeat('3', 64), 'msg-' || g, 1, repeat('4', 64), g, 1, 'completed',
          1000, 1000, now() - interval '2 days', now() - interval '2 days',
          CASE WHEN g <= 5 THEN now() - (g || ' minutes')::interval ELSE now() + (g || ' minutes')::interval END
        FROM generate_series(1, 5005) g`);
      await f.client.query("VACUUM ANALYZE data.idempotency_keys, data.message_sequence_reservations, data.agent_message_executions");

      for (const [name, table, orderBy, idx] of [
        ["lifecycle_idempotency_partial", "data.idempotency_keys", "expires_at,space_id,idempotency_key", "idempotency_keys_expiry_idx"],
        ["lifecycle_seq_res_partial", "data.message_sequence_reservations", "expires_at,space_id,command_id", "message_sequence_reservations_expiry_idx"],
        ["lifecycle_msg_exec_partial", "data.agent_message_executions", "expires_at,binding_id", "agent_message_execution_expiry_idx"],
      ]) {
        const plan = await explainPlanNodes(f.client,
          `SELECT ctid FROM ${table} WHERE expires_at<=now() ORDER BY ${orderBy} LIMIT $1`, [1000],
          { generic: false, statementName: name, readOnly: true });
        assert.ok(indexNames(plan).has(idx), `${name}: expected ${idx}`);
        const idxNode = plan.nodes.find((n) => n["Index Name"] === idx);
        assert.match(idxNode?.["Index Cond"] ?? "", /expires_at <= now\(\)/u, `${name}: expected Index Cond on expires_at <= now()`);
        assert.ok(planBuffers(plan.root) <= 60, `${name}: buffers ${planBuffers(plan.root)} > 60`);
      }

      const report = await runLifecycleMaintenance(f.client, parseLifecycleOptions(["--batch-size=1000", "--max-rows=1000"]));
      assert.equal(report.deletedExpiredIdempotencyRows, 5);
      assert.equal(report.deletedExpiredSequenceReservationRows, 5);
      assert.equal(report.deletedExpiredMessageExecutionRows, 5);
      assert.equal(report.after.expiredIdempotencyRowsCapped, 0);
      assert.equal(report.after.expiredSequenceReservationRowsCapped, 0);
      assert.equal(report.after.expiredMessageExecutionRowsCapped, 0);
      assert.equal((await f.client.query("SELECT count(*)::int AS n FROM data.idempotency_keys")).rows[0].n, 5000);
      assert.equal((await f.client.query("SELECT count(*)::int AS n FROM data.message_sequence_reservations")).rows[0].n, 5000);
      assert.equal((await f.client.query("SELECT count(*)::int AS n FROM data.agent_message_executions")).rows[0].n, 5000);
    } finally {
      await f.close();
    }
  });

  integration("isolated Postgres fixture lifecycle handles drain, leaked connection failure, and concurrent template clones", async () => {
    const drain = await isolatedPostgres("fixture_drain", { migrate: false, runtimeRole: false });
    const late = new Client({ connectionString: drain.url.toString() });
    const errors = [];
    late.on("error", (e) => errors.push(e.code));
    await late.connect();
    const disconnected = setTimeout(200).then(() => late.end());
    try {
      await drain.close();
      await disconnected;
      assert.deepEqual(errors, []);
      const admin = new Client({ connectionString });
      await admin.connect();
      try { assert.equal((await admin.query("SELECT datname FROM pg_database WHERE datname=$1", [drain.url.pathname.slice(1)])).rowCount, 0); }
      finally { await admin.end(); }
    } finally {
      await disconnected;
    }

    const leak = await isolatedPostgres("fixture_leak", { migrate: false, runtimeRole: false, drainTimeoutMs: 250 });
    const leaked = new Client({ connectionString: leak.url.toString() });
    await leaked.connect();
    const admin = new Client({ connectionString });
    await admin.connect();
    try {
      await assert.rejects(leak.close(), /connections did not drain from fixture/u);
      assert.equal((await leaked.query("SELECT 1 AS alive")).rows[0].alive, 1);
    } finally {
      await leaked.end();
      await admin.query(`DROP DATABASE ${leak.url.pathname.slice(1)}`);
      await admin.end();
    }

    const clones = await Promise.all(["a", "b", "c"].map((k) => isolatedPostgres(`fixture_clone_${k}`)));
    try {
      for (const f of clones) {
        assert.ok((await f.run("SELECT count(*)::int AS n FROM control.schema_migrations"))[0].n > 0);
        assert.equal((await f.run("SELECT count(*)::int AS n FROM control.postgres_shards"))[0].n, 0);
        assert.equal((await f.run("SELECT has_table_privilege($1, 'control.schema_migrations', 'SELECT') AS allowed", [f.role]))[0].allowed, true);
      }
    } finally {
      await Promise.all(clones.map((f) => f.close()));
    }
  });
});
