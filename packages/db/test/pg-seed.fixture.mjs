import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { createAuthorityDatabase, PostgresPageRepository } from "../dist/index.js";
import {
  beginTestSchema,
  connectionString,
  isolatedPostgres,
  postgresConnections,
  postgresDatabase,
  seedTestSpacePlacement,
} from "./postgres-database.fixture.mjs";
import { recordingDatabase } from "./recording-database.fixture.mjs";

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
 * Seeds a shared Page integration fixture (Space, members, open+closed Channels,
 * registered claude Run/Instance, PostgresPageRepository helpers) and cleans up all rows.
 */
export async function withPageFixture(prefix, fn, { observer } = {}) {
  return withPgClient(async (client) => {
    const id = `${prefix}-${randomUUID()}`;
    const ids = {
      space: `${id}-space`, owner: `${id}-owner`, member: `${id}-member`, viewer: `${id}-viewer`,
      open: `${id}-open`, closed: `${id}-closed`, machine: `${id}-machine`,
    };
    ids.instance = `${ids.open}:1`;
    ids.run = `${ids.instance}#1`;
    try {
      await seedSpaceGraph(client, {
        spaceId: ids.space, ownerUserId: ids.owner, spaceName: "Pages test",
        members: [{ userId: ids.member, role: "member" }, { userId: ids.viewer, role: "viewer" }],
        channels: [{ channelId: ids.open, mode: "open" }, { channelId: ids.closed, mode: "closed" }],
        channelRoutes: true,
        channelAccess: [{ channelId: ids.closed, subjectId: ids.owner }],
      });
      const limits = JSON.stringify({ workspaces: [], models: [], secrets: [], capabilities: [] });
      await client.query(`INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
        VALUES ($1,$2,$3,'running',1,'{"executionKey":"execution-1"}',now(),now())`, [ids.run, ids.member, ids.open]);
      await client.query(`INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
        VALUES ($1,$2,$3,1,'online',1,now(),now())`, [ids.instance, ids.run, ids.open]);
      await client.query(`INSERT INTO control.entity_space_routes (entity_kind,entity_id,space_id,shard_id,placement_epoch,entity_version,route_version,state,updated_at)
        VALUES ('run',$1,$2,'shard-0',1,1,1,'active',now())`, [ids.run, ids.space]);
      await client.query(`INSERT INTO data.agent_registrations (owner_user_id,machine_id,harness,version,created_at,updated_at)
        VALUES ($1,$2,'claude',1,now(),now())`, [ids.member, ids.machine]);
      await client.query(`INSERT INTO data.space_agent_registrations (space_id,owner_user_id,machine_id,harness,display_name,configuration_json,version,created_at,updated_at)
        VALUES ($1,$2,$3,'claude','claude','{}',1,now(),now())`, [ids.space, ids.member, ids.machine]);
      await client.query(`INSERT INTO data.space_agent_registration_access (space_id,owner_user_id,machine_id,harness,grant_state,grant_revision,grant_limits,policy_state,policy_revision,policy_limits,updated_at)
        VALUES ($1,$2,$3,'claude','active',1,$4::jsonb,'enabled',1,$4::jsonb,now())`, [ids.space, ids.member, ids.machine, limits]);
      await client.query(`INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
        VALUES ($1,$2,$3,$4,'claude',$3,$6,repeat('a',64),1,1,1,1,$5::jsonb)`, [ids.run, ids.space, ids.member, ids.machine, limits, `allocation:${id}`]);

      const authority = observer
        ? createAuthorityDatabase({ connectionString, shardId: "shard-0", observer })
        : postgresDatabase(client);
      const pages = new PostgresPageRepository(authority);
      const owner = { kind: "user", id: ids.owner, label: "Owner" };
      const member = { kind: "user", id: ids.member, label: "Member" };
      const viewer = { kind: "user", id: ids.viewer, label: "Viewer" };
      const agent = { kind: "agent", id: ids.instance, label: "claude:1", runProof: { runId: ids.run, instanceId: ids.instance, executionKey: "execution-1" } };
      const call = (method, input) => pages[method]({ spaceId: ids.space, ...input, requestId: randomUUID() });
      const make = (title, extra = {}) => call("create", { principal: owner, title, body: `# ${title}\n\nHow it stands.\n`, ...extra });
      const writeRevisions = async (bodies, title = "Launch") => {
        const { page } = await call("create", { principal: owner, title, body: bodies[0] });
        for (const [i, body] of bodies.slice(1).entries()) {
          await call("edit", { principal: owner, pageId: page.pageId, baseRevision: i + 1, body });
        }
        return page;
      };
      const addSleepingInstance = async () => {
        const inst = `${ids.open}:2`, run = `${inst}#1`;
        await client.query(`INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
          VALUES ($1,$2,$3,'stopped',1,'{}',now() - interval '1 hour',now())`, [run, ids.member, ids.open]);
        await client.query(`INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,rest_state,version,created_at,updated_at)
          VALUES ($1,$2,$3,2,'offline','sleeping',1,now() - interval '1 hour',now())`, [inst, run, ids.open]);
        await client.query(`INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
          SELECT $1,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id || '-asleep',authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json
          FROM data.run_agent_registrations WHERE run_id=$2`, [run, ids.run]);
      };
      return await fn({ client, ids, pages, call, make, writeRevisions, addSleepingInstance, owner, member, viewer, agent });
    } finally {
      await client.query("UPDATE control.space_placement SET state='active' WHERE space_id=$1", [ids.space]).catch(() => {});
      for (const table of [
        "delivery_cursors", "messages", "block_revisions", "container_revisions", "container_blocks",
        "space_dreams", "page_briefing_readers", "page_briefings", "page_overview_reads", "page_result_marks",
        "page_results", "page_reads", "page_co_writing", "page_comments", "page_cursor_trail", "page_guests",
        "page_links", "page_unlinks", "page_access", "page_revisions", "page_migrations", "pages",
      ]) {
        await client.query(`DELETE FROM data.${table} WHERE space_id=$1`, [ids.space]).catch(() => {});
      }
      await client.query("DELETE FROM control.public_share_routes WHERE space_id=$1", [ids.space]).catch(() => {});
      await client.query("DELETE FROM control.entity_space_routes WHERE entity_id=$1", [ids.run]).catch(() => {});
      await client.query("DELETE FROM data.run_agent_registrations WHERE run_id=$1 OR run_id=$2", [ids.run, `${ids.open}:2#1`]).catch(() => {});
      for (const table of ["space_agent_registration_access", "space_agent_registrations"]) {
        await client.query(`DELETE FROM data.${table} WHERE space_id=$1`, [ids.space]).catch(() => {});
      }
      await client.query("DELETE FROM data.agent_registrations WHERE machine_id=$1", [ids.machine]).catch(() => {});
      await client.query("DELETE FROM data.instances WHERE channel_id=$1", [ids.open]).catch(() => {});
      await client.query("DELETE FROM data.runs WHERE channel_id=$1", [ids.open]).catch(() => {});
      await client.query("DELETE FROM control.channel_space_routes WHERE space_id=$1", [ids.space]).catch(() => {});
      for (const table of ["channel_access", "channels", "space_members", "spaces"]) {
        await client.query(`DELETE FROM data.${table} WHERE space_id=$1`, [ids.space]).catch(() => {});
      }
      await client.query("DELETE FROM control.space_placement WHERE space_id=$1", [ids.space]).catch(() => {});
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

/**
 * Builds a `recordingDatabase` from a declarative query-name -> rows/handler table,
 * with an optional fallback function for unmatched queries.
 */
export function makeRoutedDb(routes = {}, fallback = () => [], options = {}) {
  return recordingDatabase((query) => {
    const handler = routes[query.name];
    if (handler !== undefined) {
      return typeof handler === "function" ? handler(query) : handler;
    }
    return fallback(query);
  }, options);
}

/**
 * Asserts that `action` (Promise or async thunk) rejects with an error matching
 * the specified `ErrorClass`, `code`, `status`, `retryable`, or `message` pattern.
 */
export async function assertControlError(action, {
  ErrorClass,
  code,
  status,
  retryable,
  message,
} = {}) {
  const promise = typeof action === "function" ? action() : action;
  await assert.rejects(promise, (error) => {
    if (ErrorClass && !(error instanceof ErrorClass)) return false;
    if (code !== undefined && error?.code !== code) return false;
    if (status !== undefined && error?.status !== status) return false;
    if (retryable !== undefined && error?.retryable !== retryable) return false;
    if (message instanceof RegExp && !message.test(String(error?.message ?? ""))) return false;
    if (typeof message === "string" && error?.message !== message) return false;
    return true;
  });
}

export const expectErrorCode = (expected) => (error) => {
  assert.equal(error.code, expected, error.message);
  return true;
};

export async function cleanupSpaceRowsAndClose(sql, database, client, tables, spaceValue) {
  const op = Array.isArray(spaceValue) ? "=ANY($1::text[])" : "=$1";
  for (const t of tables) await sql(`DELETE FROM data.${t} WHERE space_id${op}`, [spaceValue]);
  await database.close?.();
  await client.end();
}
