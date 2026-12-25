import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { createAuthorityDatabase } from "../dist/index.js";
import {
  beginTestSchema,
  connectionString,
  isolatedPostgres,
  postgresConnections,
  seedTestSpacePlacement,
} from "./postgres-database.fixture.mjs";
export { assertControlError, expectErrorCode, makeRoutedDb } from "./unit-helpers.fixture.mjs";

/** Runs `fn` with a connected pg Client against `XMATRIX_TEST_POSTGRES_URL` and closes it on exit. */
export async function withPgClient(fn) {
  assert.ok(connectionString, "XMATRIX_TEST_POSTGRES_URL is required");
  const client = new Client({ connectionString });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/**
 * Runs `fn` against a freshly isolated PostgreSQL database and guarantees cleanup.
 * Provides `{ client, session, run, url, db, close }` where `db` is a bounded
 * AuthorityDatabase targeting the isolated database.
 */
export async function withIsolatedDb(prefix, fn, options = {}) {
  const { appName = `${prefix}-test`, authority = true, ...isoOpts } = options;
  const fixture = await isolatedPostgres(prefix, isoOpts);
  const db = authority
    ? createAuthorityDatabase({
        connectionString: fixture.url.toString(),
        shardId: "shard-0",
        applicationName: appName,
        lockTimeoutMs: 5_000,
        statementTimeoutMs: 10_000,
        transactionTimeoutMs: 15_000,
      })
    : undefined;
  try {
    return await fn({ ...fixture, db });
  } finally {
    await db?.close?.();
    await fixture.close();
  }
}

/**
 * Runs `fn` inside a rolled-back transaction on an isolated schema in the shared
 * integration database, guaranteeing cleanup even on assertion failure.
 */
export async function withTestSchema(prefix, fn) {
  return withPgClient(async (client) => {
    const schema = `${prefix}_${process.pid}_${randomUUID().slice(0, 8)}`;
    try {
      const rewrite = await beginTestSchema(client, schema);
      const sql = (text, values) => client.query(rewrite(text), values);
      return await fn({ client, schema, rewrite, sql });
    } finally {
      await client.query("ROLLBACK").catch(() => {});
    }
  });
}

/**
 * Runs `fn` with a standalone PostgreSQL schema (outside a single transaction,
 * supporting `postgresConnections` concurrent sessions) and drops the schema on exit.
 */
export async function withDropSchema(prefix, fn, connOpts = {}) {
  return withPgClient(async (client) => {
    const schema = `${prefix}_${process.pid}_${randomUUID().slice(0, 8)}`;
    const rewrite = (text) => text.replaceAll("data.", `${schema}.`).replaceAll("control.", `${schema}.`);
    const sql = (text, values) => client.query(rewrite(text), values);
    try {
      await client.query(`CREATE SCHEMA ${schema}`);
      const database = postgresConnections(connOpts.statementTimeoutMs ?? 5_000, {
        ...connOpts,
        rewrite: (text, context) => (connOpts.rewrite ? connOpts.rewrite(rewrite(text), context) : rewrite(text)),
      });
      return await fn({ client, schema, rewrite, sql, database });
    } finally {
      await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`).catch(() => {});
    }
  });
}

/**
 * Seeds a complete Space graph (shard, placement, space, members, control head,
 * channels, channel routes, and optional channel access) in a single helper.
 */
export async function seedSpaceGraph(client, {
  spaceId = `space-${randomUUID().slice(0, 8)}`,
  ownerUserId = `owner-${randomUUID().slice(0, 8)}`,
  spaceName = "Test Space",
  at = new Date().toISOString(),
  members = [],
  channels = [],
  channelAccess = [],
  controlHead = false,
  channelRoutes = false,
} = {}) {
  await seedTestSpacePlacement(client, spaceId, at);
  await client.query(
    `INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
     VALUES ($1,$2,$3,$1,1,'{}',$4,$4)`,
    [spaceId, ownerUserId, spaceName, at],
  );
  if (controlHead) {
    await client.query(
      `INSERT INTO data.space_control_heads (space_id,commit_sequence,updated_at) VALUES ($1,0,$2) ON CONFLICT DO NOTHING`,
      [spaceId, at],
    );
  }
  const allMembers = [{ userId: ownerUserId, role: "owner" }, ...members];
  for (const m of allMembers) {
    await client.query(
      `INSERT INTO data.space_members (space_id,user_id,role,display_name,email,version,created_at,updated_at)
       VALUES ($1,$2,$3,$4,$5,1,$6,$6) ON CONFLICT DO NOTHING`,
      [spaceId, m.userId, m.role, m.displayName ?? null, m.email ?? null, at],
    );
  }
  for (const ch of channels) {
    const channelId = typeof ch === "string" ? ch : ch.channelId;
    const mode = typeof ch === "string" ? "open" : (ch.mode ?? "open");
    const name = typeof ch === "string" ? ch : (ch.name ?? channelId);
    const metadata = typeof ch === "string" ? "{}" : JSON.stringify(ch.metadata ?? {});
    await client.query(
      `INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at,activity_at)
       VALUES ($1,$2,$3,$1,$4,$1,1,$5::jsonb,$6,$6,$6)`,
      [channelId, spaceId, name, mode, metadata, at],
    );
    if (channelRoutes) {
      await client.query(
        `INSERT INTO control.channel_space_routes (channel_id,space_id,shard_id,placement_epoch,entity_version,state,updated_at)
         VALUES ($1,$2,'shard-0',1,1,'active',$3) ON CONFLICT DO NOTHING`,
        [channelId, spaceId, at],
      );
    }
  }
  for (const grant of channelAccess) {
    await client.query(
      `INSERT INTO data.channel_access (space_id,channel_id,subject_kind,subject_id,grant_version,created_at,updated_at)
       VALUES ($1,$2,$3,$4,1,$5,$5)`,
      [spaceId, grant.channelId, grant.subjectKind ?? "user", grant.subjectId, at],
    );
  }
  return { spaceId, ownerUserId };
}

export async function cleanupSpaceRowsAndClose(sql, database, client, tables, spaceValue) {
  const op = Array.isArray(spaceValue) ? "=ANY($1::text[])" : "=$1";
  for (const t of tables) await sql(`DELETE FROM data.${t} WHERE space_id${op}`, [spaceValue]);
  await database.close?.();
  await client.end();
}
