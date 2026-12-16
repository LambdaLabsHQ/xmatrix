import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe } from "node:test";
import { Client } from "pg";
import { applyMigration, loadMigrationManifest } from "../scripts/migrate.mjs";
import { connectionString, integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

const MIGRATION = "0253_contract_drop_automations";

let templateFixture = null;
let targetMigration = null;
let cloneChain = Promise.resolve();

async function withPreDropTemplate(automations, body) {
  assert.ok(templateFixture && targetMigration, "pre-0253 template database was not initialized");
  const templateName = templateFixture.url.pathname.slice(1);
  const cloneName = `drop_automations_${randomUUID().replaceAll("-", "")}`;
  const admin = new Client({ connectionString });
  await admin.connect();
  let created = false;
  let client = null;
  try {
    // PostgreSQL forbids concurrent CREATE DATABASE ... TEMPLATE on the same
    // source database (SQLSTATE 55006), so serialize the ~30ms clone step.
    const previous = cloneChain;
    let releaseClone;
    cloneChain = new Promise((resolve) => { releaseClone = resolve; });
    await previous;
    try {
      await admin.query(`CREATE DATABASE ${cloneName} TEMPLATE ${templateName}`);
      created = true;
    } finally {
      releaseClone();
    }
    const cloneUrl = new URL(connectionString);
    cloneUrl.pathname = `/${cloneName}`;
    client = new Client({ connectionString: cloneUrl.toString() });
    await client.connect();
    for (const [id, enabled, detached] of automations) {
      await client.query(`INSERT INTO data.automations (automation_id,owner_user_id,channel_id,next_run_at,enabled,
          version,payload_json,page_id,detached_at,created_at,updated_at)
        VALUES ($1,'owner','channel',now(),$2,1,'{}','page',$3,now(),now())`,
      [id, enabled, detached ? new Date() : null]);
      await client.query(`INSERT INTO data.automation_occurrences (occurrence_id,automation_id,automation_version,
          owner_user_id,scheduled_for,status,attempts,next_attempt_at,control_id,created_at,updated_at,finished_at)
        VALUES ($1,$2,1,'owner',now(),'dispatched',1,now(),$1,now(),now(),now())`, [`${id}:occurrence`, id]);
    }
    await body({ client, apply: () => applyMigration(client, targetMigration, "fixture", templateFixture.role) });
  } finally {
    await client?.end();
    if (created) await admin.query(`DROP DATABASE ${cloneName}`);
    await admin.end();
  }
}

const relations = async (client) => (await client.query(`SELECT to_regclass('data.automations') AS automations,
  to_regclass('data.automation_occurrences') AS occurrences, to_regclass('data.automation_occurrence_runs') AS runs,
  to_regprocedure('data.automation_occurrence_conversation_id(text)') AS conversation`)).rows[0];

describe("0253 drop automations migration", { concurrency: 2 }, () => {
  before(async () => {
    if (!connectionString && process.env.XMATRIX_REQUIRE_POSTGRES_TEST !== "true") return;
    const manifest = await loadMigrationManifest();
    targetMigration = manifest.find(({ id }) => id === MIGRATION);
    assert.ok(targetMigration);
    templateFixture = await isolatedPostgres("drop_automations_tpl", { migrate: false });
    for (const migration of manifest.slice(0, manifest.indexOf(targetMigration))) {
      await applyMigration(templateFixture.client, migration, "fixture", templateFixture.role);
    }
    // Disconnect the setup client so PostgreSQL allows cloning this DB as a template.
    await templateFixture.client.end();
  });

  after(async () => {
    await templateFixture?.close();
    templateFixture = null;
  });

  integration("0253 refuses while an Automation would still run, and changes nothing", async () => {
    await withPreDropTemplate([["paused", false, false], ["running", true, false]], async ({ client, apply }) => {
      await assert.rejects(apply(), (error) => error.code === "55006" && /1 Automation\(s\) are still enabled/u.test(error.message));
      assert.equal((await client.query("SELECT count(*)::int AS n FROM data.automations")).rows[0].n, 2);
      assert.ok(Object.values(await relations(client)).every(Boolean), "every relation remains");
      assert.equal((await client.query("SELECT count(*)::int AS n FROM control.schema_migrations WHERE migration_id=$1",
        [MIGRATION])).rows[0].n, 0, "the refusal records no migration");
    });
  });

  integration("0253 drops the Automation storage when no Automation would run", async () => {
    // Paused, and enabled but detached from its page: neither runs.
    await withPreDropTemplate([["paused", false, false], ["detached", true, true]], async ({ client, apply }) => {
      assert.equal(await apply(), true);
      assert.deepEqual(await relations(client), { automations: null, occurrences: null, runs: null, conversation: null });
      assert.equal((await client.query("SELECT count(*)::int AS n FROM control.schema_migrations WHERE migration_id=$1",
        [MIGRATION])).rows[0].n, 1);
    });
  });
});
