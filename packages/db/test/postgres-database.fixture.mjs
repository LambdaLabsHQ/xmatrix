import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { setTimeout } from "node:timers/promises";
import { Client, Pool } from "pg";
import { createAuthorityDatabase } from "../dist/index.js";

export const connectionString = process.env.XMATRIX_TEST_POSTGRES_URL;
export const integration = connectionString || process.env.XMATRIX_REQUIRE_POSTGRES_TEST === "true"
  ? test : test.skip;

/** Real command clients, with a countable diagnostic checkout that can fail independently. */
export function postgresDiagnosticClients() {
  const diagnostics = { attempts: 0, unavailable: false, clientFactory: config => {
    if (config.application_name === "xmatrix-lock-diagnostic") {
      diagnostics.attempts++;
      if (diagnostics.unavailable) throw new Error("private-diagnostic-failure");
    }
    return new Client(config);
  } };
  return diagnostics;
}

/** Independent bounded commands plus a direct connection for connector fixture setup. */
export async function connectorDatabase(applicationName, targetUrl = connectionString) {
  assert.ok(targetUrl, "XMATRIX_TEST_POSTGRES_URL is required for connector tests");
  const client = new Client({ connectionString: targetUrl });
  await client.connect();
  const database = createAuthorityDatabase({ connectionString: targetUrl, shardId: "shard-0", applicationName,
    statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000 });
  return { client, database, sql: (text, values) => client.query(text, values) };
}

/** A row-bounded transaction, optionally targeting a test schema. */
export function boundedPostgresTransaction(client, rewrite = text => text) {
  return { async query({ maxRows, text, values, name }) {
    const result = await client.query(rewrite(text), values);
    assert.ok(result.rows.length <= maxRows, `query ${name} exceeded its row bound`);
    return result.rows;
  } };
}

/** An AuthorityDatabase backed by a test's existing connection. */
export function postgresDatabase(client, rewrite) {
  const database = { cacheMode: "disabled",
    openSession: () => ({ ...database, close: async () => {} }),
    async transaction(_context, callback) {
    await client.query("BEGIN");
    try {
      const value = await callback(boundedPostgresTransaction(client, rewrite));
      await client.query("COMMIT");
      return value;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } };
  return database;
}

const fixtureConnectionPools = new Map();

function sharedFixturePool(targetUrl) {
  let pool = fixtureConnectionPools.get(targetUrl);
  if (!pool) {
    pool = new Pool({
      connectionString: targetUrl,
      max: 16,
      idleTimeoutMillis: 2_000,
      allowExitOnIdle: true,
    });
    pool.on("error", () => {});
    fixtureConnectionPools.set(targetUrl, pool);
  }
  return pool;
}

/** Independent command transactions, preserving the test's concurrency. */
export function postgresConnections(statementTimeoutMs, {
  rewrite = text => text, checkContext = () => {}, afterCommit = () => {},
} = {}) {
  return { cacheMode: "disabled", async transaction(context, callback) {
    await checkContext(context);
    const pool = sharedFixturePool(connectionString);
    const client = await pool.connect();
    let brokenError;
    try {
      const result = await (async () => {
        await client.query("BEGIN");
        try {
          if (statementTimeoutMs) await client.query("SELECT set_config('statement_timeout',$1,true)",
            [String(statementTimeoutMs)]);
          const value = await callback(boundedPostgresTransaction(client, text => rewrite(text, context)));
          await client.query("COMMIT");
          return value;
        } catch (error) {
          try {
            await client.query("ROLLBACK");
          } catch (rollbackError) {
            brokenError = rollbackError;
          }
          throw error;
        }
      })();
      client.release();
      await afterCommit(context);
      return result;
    } catch (error) {
      if (brokenError) {
        client.release(brokenError);
      } else {
        try {
          client.release();
        } catch {
          // Already released before afterCommit threw.
        }
      }
      throw error;
    }
  } };
}

/** An outer rollback keeps ad hoc historical schema fixtures isolated. */
export async function beginTestSchema(client, schema) {
  await client.query("BEGIN");
  await client.query(`CREATE SCHEMA ${schema}`);
  return text => text.replaceAll("data.", `${schema}.`).replaceAll("control.", `${schema}.`);
}

export async function registrationChannelTables(client, schema) {
  await client.query(`CREATE TABLE ${schema}.space_members (space_id text,user_id text,role text)`);
  await client.query(`CREATE TABLE ${schema}.channels
    (channel_id text,space_id text,mode text,metadata_json jsonb,version bigint,archived_at timestamptz)`);
  await client.query(`CREATE TABLE ${schema}.channel_access
    (channel_id text,space_id text,subject_kind text,subject_id text)`);
}

/** Commands in a schema test roll back to a savepoint while its outer fixture remains. */
export function savepointDatabase(client, rewrite, checkContext = () => {}) {
  return { cacheMode: "disabled", async transaction(context, callback) {
    checkContext(context);
    await client.query("SAVEPOINT command");
    try {
      const result = await callback(boundedPostgresTransaction(client, rewrite));
      await client.query("RELEASE SAVEPOINT command");
      return result;
    } catch (error) {
      await client.query("ROLLBACK TO SAVEPOINT command");
      throw error;
    }
  }, async close() {}, openSession() { return this; } };
}

export async function applyTestMigrations(client, files, rewrite) {
  for (const file of files) await client.query(rewrite(
    await readFile(new URL(`../migrations/${file}`, import.meta.url), "utf8")));
}

const POSTGRES_IDENTIFIER = /^[a-z_][a-z0-9_]{0,62}$/u;
// Serializes CREATE DATABASE ... TEMPLATE per template name across concurrent
// callers so PostgreSQL never rejects overlapping clones with SQLSTATE 55006
// while distinct per-lane templates clone in parallel.
function templateCloneLockKey(templateName) {
  let hash = 0x786d6174;
  for (let index = 0; index < templateName.length; index += 1) {
    hash = ((hash * 31) ^ templateName.charCodeAt(index)) | 0;
  }
  return hash;
}

/** A uniquely named database and runtime role, removed even if setup fails. */
export async function isolatedPostgres(
  prefix,
  { migrate = true, shard = false, runtimeRole = true, freshMigration = false } = {},
) {
  assert.ok(connectionString, "XMATRIX_TEST_POSTGRES_URL is required");
  assert.match(prefix, /^[a-z_][a-z0-9_]*$/u);
  const cleanTemplate = migrate && !freshMigration
    ? process.env.XMATRIX_TEST_POSTGRES_CLEAN_TEMPLATE?.trim() || ""
    : "";
  const templateRole = cleanTemplate
    ? process.env.XMATRIX_TEST_POSTGRES_TEMPLATE_ROLE?.trim() || ""
    : "";
  if (cleanTemplate) assert.match(cleanTemplate, POSTGRES_IDENTIFIER);
  if (templateRole) assert.match(templateRole, POSTGRES_IDENTIFIER);
  const suffix = randomUUID().replaceAll("-", "");
  const name = `${prefix}_${suffix}`, role = `${prefix}_rt_${suffix}`;
  const admin = new Client({ connectionString });
  await admin.connect();
  let client, session, created = false, roleCreated = false;
  const close = async () => {
    try {
      await session?.close?.();
      await client?.end();
      if (created) {
        // pg Pool.end() can settle before its removed clients' sockets close.
        // FORCE races those sockets and emits 57P01 in the test that owns them.
        // Wait only for this fixture's connections; a leak fails cleanup.
        const deadline = Date.now() + 5_000;
        while ((await admin.query("SELECT 1 FROM pg_stat_activity WHERE datname=$1 LIMIT 1", [name])).rowCount) {
          assert.ok(Date.now() < deadline, `connections did not drain from fixture ${name}`);
          await setTimeout(25);
        }
        await admin.query(`DROP DATABASE ${name}`);
      }
      if (roleCreated) await admin.query(`DROP ROLE ${role}`);
    } finally { await admin.end(); }
  };
  try {
    if (cleanTemplate) {
      const lockKey = templateCloneLockKey(cleanTemplate);
      await admin.query("SELECT pg_advisory_lock($1)", [lockKey]);
      try {
        await admin.query(`CREATE DATABASE ${name} TEMPLATE ${cleanTemplate}`);
        created = true;
      } finally {
        await admin.query("SELECT pg_advisory_unlock($1)", [lockKey]);
      }
    } else {
      await admin.query(`CREATE DATABASE ${name}`);
      created = true;
    }
    if (runtimeRole) {
      await admin.query(`CREATE ROLE ${role} NOLOGIN`);
      roleCreated = true;
      if (templateRole) await admin.query(`GRANT ${templateRole} TO ${role}`);
    }
    const url = new URL(connectionString);
    url.pathname = `/${name}`;
    let applied;
    if (migrate && !cleanTemplate) applied = JSON.parse((await promisify(execFile)(process.execPath,
      [fileURLToPath(new URL("../scripts/migrate.mjs", import.meta.url)), "apply", "--revision=local", "--allow-contract"], {
        timeout: 120_000, env: { ...process.env, DATABASE_URL: url.toString(), POSTGRES_RUNTIME_ROLE: role },
      })).stdout);
    client = new Client({ connectionString: url.toString() });
    await client.connect();
    const run = async (text, values = []) => (await client.query({ text, values })).rows;
    if (shard) {
      await run(`INSERT INTO control.postgres_shards (shard_id,state,capacity_class,created_at,updated_at)
        VALUES ('shard-0','active','test',now(),now())`);
      session = createAuthorityDatabase({ connectionString: url.toString(), shardId: "shard-0" }).openSession();
    }
    return { client, session, run, url, role, suffix, applied, close };
  } catch (error) {
    await close();
    throw error;
  }
}

/** The isolated current schema plus one migration source tested for replay safety. */
export async function migrationFixture(prefix, migration) {
  const isolated = await isolatedPostgres(prefix, { freshMigration: true });
  try {
    assert.ok(isolated.applied.applied.includes(migration));
    const source = await readFile(new URL(`../migrations/${migration}.sql`, import.meta.url), "utf8");
    return { ...isolated, source };
  } catch (error) { await isolated.close(); throw error; }
}

/** A request session on the shared integration database, with optional shard setup. */
export async function connectedAuthority({ shard = false } = {}) {
  assert.ok(connectionString, "XMATRIX_TEST_POSTGRES_URL is required");
  const client = new Client({ connectionString });
  await client.connect();
  const session = createAuthorityDatabase({ connectionString, shardId: "shard-0" }).openSession();
  try {
    if (shard) await client.query(`INSERT INTO control.postgres_shards (shard_id,state,capacity_class,created_at,updated_at)
      VALUES ('shard-0','active','test',now(),now()) ON CONFLICT DO NOTHING`);
    return { client, session, async close() { await session.close(); await client.end(); } };
  } catch (error) { await session.close(); await client.end(); throw error; }
}

/** Remove a test Space's rows in the caller's dependency order. */
export async function deleteSpaceRows(client, spaceId, tables, { shard = false } = {}) {
  for (const table of tables) {
    assert.match(table, /^[a-z_][a-z0-9_]*$/u);
    await client.query(`DELETE FROM data.${table} WHERE space_id=$1`, [spaceId]);
  }
  await client.query("DELETE FROM control.space_placement WHERE space_id=$1", [spaceId]);
  if (shard) await client.query("DELETE FROM control.postgres_shards WHERE shard_id=$1", [spaceId]);
}

export async function seedTestSpacePlacement(client, spaceId, at) {
  await client.query(`INSERT INTO control.postgres_shards
    (shard_id,state,capacity_class,created_at,updated_at)
    VALUES ('shard-0','active','test',$1,$1) ON CONFLICT (shard_id) DO NOTHING`, [at]);
  await client.query(`INSERT INTO control.space_placement
    (space_id,shard_id,placement_epoch,state,target_shard_id,plan_class,created_at,updated_at)
    VALUES ($2,'shard-0',1,'active',NULL,'test',$1,$1)`, [at, spaceId]);
}

/** A placed Space with its control head, owned by `ownerUserId`, for content authority tests. */
export async function seedOwnedTestSpace(client, spaceId, ownerUserId) {
  await seedTestSpacePlacement(client, spaceId, new Date().toISOString());
  await client.query("INSERT INTO data.space_control_heads VALUES ($1,0,now())", [spaceId]);
  await client.query(`INSERT INTO data.spaces
    (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
    VALUES ($1,$2,$1,$1,1,'{}',now(),now())`, [spaceId, ownerUserId]);
  await client.query(`INSERT INTO data.space_members(space_id,user_id,role,version,created_at,updated_at)
    VALUES ($1,$2,'owner',1,now(),now())`, [spaceId, ownerUserId]);
}

/** A bounded authority for catalog/message integration tests with slower CI connections. */
export function integrationAuthority() {
  return createAuthorityDatabase({ connectionString, shardId: "shard-0", connectTimeoutMs: 60_000,
    statementTimeoutMs: 10_000, transactionTimeoutMs: 20_000 });
}

/** Migration row limits reject the rewrite inside the original rollback boundary. */
export async function assertMigrationTooLarge(client, migration, countSql) {
  await client.query("BEGIN");
  await assert.rejects(client.query(migration), /exceeds 100000/);
  await client.query("ROLLBACK");
  assert.equal((await client.query(countSql)).rows[0].n, 100001);
}

/** A subscribed open Channel for testing provider room grant routing on the actual authority. */
export async function connectorSubscriptionChannel(sql, spaceId, index, providerId) {
  const channelId = `${spaceId}:channel-${index}`;
  await sql(`INSERT INTO data.channels(channel_id,space_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at)
    VALUES ($1,$2,'channel','channel-'||$3,'open',$1||':rank',1,now(),now())`, [channelId, spaceId, String(index)]);
  await sql(`INSERT INTO data.app_source_relations(relation_id,connection_id,space_id,channel_id,source_kind,source_ref,
    features_json,version,created_by,created_at,updated_at)
    VALUES ($1||':relation',$2||':'||$3,$2,$1,'repository',$3||':*','["messages"]',1,'owner',now(),now())`,
    [channelId, spaceId, providerId]);
  return channelId;
}

/**
 * A fresh Space with one open conversation for message tests: clears what an
 * earlier run left in `tables` for that Space, then places and creates both.
 */
export async function seedMessageSpace(client, { space, channel, at, tables, members = [] }) {
  for (const table of tables) await client.query(`DELETE FROM ${table} WHERE space_id=$1`, [space]);
  await client.query(`DELETE FROM control.space_placement WHERE space_id=$1`, [space]);
  await seedTestSpacePlacement(client, space, at);
  await client.query(`INSERT INTO data.spaces
    (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
    VALUES ($2,'owner',$2,$3,1,'{}',$1,$1)`, [at, space, `space-rank:${space}`]);
  await client.query(`INSERT INTO data.channels
    (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,
     created_at,updated_at,activity_at)
    VALUES ($3,$2,'Conversation',$3,'open',$4,1,'{}',$1,$1,$1)`, [at, space, channel, `rank:${channel}`]);
  if (members.length) await client.query(`INSERT INTO data.space_members
    (space_id,user_id,role,version,created_at,updated_at)
    SELECT $1,id,role,1,$2::timestamptz,$2::timestamptz FROM jsonb_to_recordset($3::jsonb) AS member(id text,role text)`,
  [space, at, JSON.stringify(members)]);
}

function* walkExplainNodes(node) {
  if (!node || typeof node !== "object") return;
  yield node;
  for (const child of node.Plans ?? []) yield* walkExplainNodes(child);
}

/** Wraps an AuthorityDatabase to capture the text and values of a named SQL query. */
export function captureQuery(database, targetName) {
  let captured = null;
  const wrapTx = (tx) => ({
    ...tx,
    async query(spec) {
      if (spec.name === targetName) captured = { text: spec.text, values: spec.values };
      return tx.query(spec);
    },
  });
  return {
    get captured() { return captured; },
    database: {
      ...database,
      openSession() {
        const session = database.openSession();
        return {
          ...session,
          transaction: (ctx, fn) => session.transaction(ctx, (tx) => fn(wrapTx(tx))),
          close: () => session.close(),
        };
      },
      transaction: (ctx, fn) => database.transaction(ctx, (tx) => fn(wrapTx(tx))),
    },
  };
}

/** Runs EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) in a rolled-back transaction (read-only by default). */
export async function explainPlanNodes(client, sql, values, { generic = false, statementName, readOnly = true } = {}) {
  await client.query(readOnly ? "BEGIN TRANSACTION READ ONLY" : "BEGIN");
  try {
    if (generic) await client.query("SET LOCAL plan_cache_mode = force_generic_plan");
    const query = statementName
      ? { name: statementName, text: `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`, values }
      : { text: `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`, values };
    const res = await client.query(query);
    const root = res.rows[0]["QUERY PLAN"][0].Plan;
    return { root, nodes: [...walkExplainNodes(root)] };
  } finally {
    await client.query("ROLLBACK");
    if (statementName) await client.query(`DEALLOCATE ${statementName}`).catch(() => {});
  }
}
