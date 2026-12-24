#!/usr/bin/env node

import process from "node:process";
import { Client } from "pg";

import { runIfInvoked, withClient, withClientTransaction } from "./cli.mjs";

const DEFAULT_BATCH_SIZE = 1_000;
const DEFAULT_MAX_ROWS = 10_000;
const DEFAULT_BUDGET_MS = 30_000;
const MAX_ROWS = 1_000_000;
const MAX_BUDGET_MS = 300_000;
// Eligibility counts in the report stop here; past it the report says "at least".
const EVIDENCE_ROWS = 100_000;

function integer(raw, name, fallback, maximum) {
  if (raw === undefined) return fallback;
  if (!/^\d+$/u.test(raw)) throw new Error(`${name} must be a positive integer`);
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new Error(`${name} must be between 1 and ${maximum}`);
  }
  return value;
}

export function parseLifecycleOptions(argv) {
  const values = new Map();
  let dryRun = false;
  for (const argument of argv) {
    if (argument === "--dry-run") {
      dryRun = true;
      continue;
    }
    const match = /^--(batch-size|max-rows|budget-ms)=(\d+)$/u.exec(argument);
    if (!match || values.has(match[1])) throw new Error(`Unknown or duplicate option: ${argument}`);
    values.set(match[1], match[2]);
  }
  return Object.freeze({
    dryRun,
    batchSize: integer(values.get("batch-size"), "batch-size", DEFAULT_BATCH_SIZE, 1_000),
    maxRows: integer(values.get("max-rows"), "max-rows", DEFAULT_MAX_ROWS, MAX_ROWS),
    budgetMs: integer(values.get("budget-ms"), "budget-ms", DEFAULT_BUDGET_MS, MAX_BUDGET_MS),
  });
}

// Evidence reads scan tables no index serves: `data.outbox` alone took 4 s on the
// production origin, and the five oldest-row scans together exceeded the 5 s delete
// timeout before any delete began. They run one at a time in a read-only
// transaction with their own ceiling; the deletes keep the tighter one.
const SNAPSHOT_STATEMENT_TIMEOUT = "30s";
const DELETE_STATEMENT_TIMEOUT = "5s";
/**
 * A Machine daemon command stays a week past its expiry. Commands live 15 s to
 * 30 days, and readers refuse an expired one, but the harness action list, the
 * harness release repeat and the quota probe look back by creation time, at
 * most a day. Because expires_at is never before created_at, a row past this
 * grace was also created over a week ago, and the expiry index alone bounds it.
 */
const MACHINE_COMMAND_GRACE = "interval '7 days'";

const LIFECYCLE_RELATIONS = [
  // now() is STABLE so PostgreSQL binds `expires_at<=now()` as an Index Cond on
  // each expiry index; VOLATILE clock_timestamp() forced a full index/heap filter
  // scan across all unexpired rows on the final partial batch and snapshot read.
  { relation: "idempotency", key: "idempotency", table: "data.idempotency_keys",
    where: "expires_at<=now()", orderBy: "expires_at,space_id,idempotency_key",
    snapshotCol: "idempotency_rows", snapshotField: "expiredIdempotencyRowsCapped" },
  { relation: "sequence-reservation", key: "sequenceReservation", table: "data.message_sequence_reservations",
    where: "expires_at<=now()", orderBy: "expires_at,space_id,command_id",
    snapshotCol: "sequence_reservation_rows", snapshotField: "expiredSequenceReservationRowsCapped" },
  { relation: "message-execution", key: "messageExecution", table: "data.agent_message_executions",
    where: "expires_at<=now()", orderBy: "expires_at,binding_id",
    snapshotCol: "message_execution_rows", snapshotField: "expiredMessageExecutionRowsCapped" },
  { relation: "wecom-install-attempt", key: "wecomInstallAttempt", table: "data.app_wecom_install_attempts",
    where: "expires_at<=now()", orderBy: "expires_at,state_digest" },
  { relation: "dingtalk-company-attempt", key: "dingtalkCompanyAttempt", table: "data.app_dingtalk_company_attempts",
    where: "expires_at<=now()", orderBy: "expires_at,state_digest" },
  { relation: "retained-outbox", key: "retainedOutbox", table: "data.outbox", cte: "retained",
    where: "status='pending' AND attempts=0 AND lease_until IS NULL AND available_at<now()-interval '35 days' AND created_at<now()-interval '35 days' AND updated_at<now()-interval '35 days'",
    orderBy: "available_at,outbox_id", snapshotCol: "retained_outbox_rows", snapshotField: "retainedOutboxRowsCapped" },
  // An expired session is refused by every sign-in check; only its row remains.
  { relation: "auth-session", key: "authSession", table: "control.auth_sessions",
    where: "expires_at<=now()", orderBy: "expires_at,id",
    snapshotCol: "auth_session_rows", snapshotField: "expiredAuthSessionRowsCapped" },
  // Readers refuse an expired command, but some read recent commands by creation time, so a week's grace keeps them whole.
  { relation: "machine-daemon-command", key: "machineDaemonCommand", table: "data.machine_daemon_commands",
    where: `expires_at<=now()-${MACHINE_COMMAND_GRACE} AND created_at<=now()-${MACHINE_COMMAND_GRACE}`,
    orderBy: "expires_at,command_id", snapshotCol: "machine_daemon_command_rows", snapshotField: "expiredMachineDaemonCommandRowsCapped" },
  // now() is stable, so the expiry index bounds the scan; every reader already ignores expired replays.
  { relation: "scoped-command-replay", key: "scopedCommandReplay", table: "control.scoped_control_command_replays",
    where: "expires_at<=now()", orderBy: "expires_at,scope_kind,scope_id,command_id",
    snapshotCol: "scoped_command_replay_rows", snapshotField: "expiredScopedCommandReplayRowsCapped" },
];
const LIFECYCLE_BY_RELATION = new Map(LIFECYCLE_RELATIONS.map((entry) => [entry.relation, entry]));

async function snapshotQuery(client, label, text, values) {
  try {
    return await client.query(text, values);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`lifecycle snapshot ${label}: ${message}`, { cause: error });
  }
}

function snapshot(client) {
  return withClientTransaction(client, async () => {
    await client.query("SET TRANSACTION READ ONLY");
    await client.query(`SET LOCAL statement_timeout = '${SNAPSHOT_STATEMENT_TIMEOUT}'`);
    return readSnapshot(client);
  });
}

async function oldest(client, relation, column) {
  const result = await snapshotQuery(client, `oldest ${relation}`,
    `SELECT MIN(${column}) AS oldest_at FROM ${relation}`);
  return result.rows[0]?.oldest_at ?? null;
}

async function readSnapshot(client) {
  const relations = await snapshotQuery(client, "relations",
    `SELECT namespace.nspname||'.'||relation.relname AS relation,
        GREATEST(relation.reltuples,0)::bigint AS estimated_rows,
        pg_total_relation_size(relation.oid)::bigint AS total_bytes,
        pg_indexes_size(relation.oid)::bigint AS index_bytes
      FROM pg_class relation JOIN pg_namespace namespace ON namespace.oid=relation.relnamespace
      WHERE (namespace.nspname='data'
        AND relation.relname IN (
          'idempotency_keys','message_sequence_reservations','agent_message_executions','outbox','message_mutations',
          'machine_daemon_commands'
        )) OR (namespace.nspname='control' AND relation.relname IN ('scoped_control_command_replays','auth_sessions'))
      ORDER BY relation.relname`);
  // One scan of the outbox serves both its per-status counts and its oldest row.
  const outbox = await snapshotQuery(client, "outbox by status",
    `SELECT status,COUNT(*)::bigint AS estimated_rows,MIN(created_at) AS oldest_at,
        MIN(available_at) AS oldest_available_at
      FROM data.outbox GROUP BY status ORDER BY status`);
  const outboxOldest = outbox.rows.reduce((earliest, row) =>
    row.oldest_at !== null && row.oldest_at !== undefined &&
      (earliest === null || row.oldest_at < earliest) ? row.oldest_at : earliest, null);
  const ages = {
    idempotency_oldest_at: await oldest(client, "data.idempotency_keys", "created_at"),
    sequence_reservation_oldest_at:
      await oldest(client, "data.message_sequence_reservations", "created_at"),
    outbox_oldest_at: outboxOldest,
    message_execution_oldest_at: await oldest(client, "data.agent_message_executions", "created_at"),
    mutation_oldest_at: await oldest(client, "data.message_mutations", "occurred_at"),
  };
  const snapshotRelations = LIFECYCLE_RELATIONS.filter((entry) => entry.snapshotCol);
  const expired = await snapshotQuery(client, "expired rows",
    `SELECT ${snapshotRelations.map((entry) => `(SELECT COUNT(*)::integer FROM (
      SELECT 1 FROM ${entry.table} WHERE ${entry.where} ORDER BY ${entry.orderBy} LIMIT $1
    ) bounded) AS ${entry.snapshotCol}`).join(",\n        ")}`, [EVIDENCE_ROWS + 1]);
  return {
    relations: relations.rows,
    oldest: ages,
    outboxByStatus: outbox.rows,
    ...Object.fromEntries(snapshotRelations.map((entry) => [
      entry.snapshotField, Number(expired.rows[0]?.[entry.snapshotCol] ?? 0),
    ])),
    expiredIdempotencyRowsCappedAt: EVIDENCE_ROWS + 1,
  };
}

async function deleteBatch(client, relation, limit) {
  const entry = LIFECYCLE_BY_RELATION.get(relation);
  if (!entry) throw new Error("Unsupported lifecycle relation");
  const cte = entry.cte ?? "expired";
  const statement = `WITH ${cte} AS MATERIALIZED (
    SELECT ctid FROM ${entry.table} WHERE ${entry.where}
    ORDER BY ${entry.orderBy} LIMIT $1 FOR UPDATE SKIP LOCKED
  ) DELETE FROM ${entry.table} target USING ${cte} WHERE target.ctid=${cte}.ctid RETURNING 1`;
  // One statement is its own transaction. The runner is an ocean away from the
  // origin, so a BEGIN and COMMIT around it would triple each batch's round trips.
  try {
    const result = await client.query(statement, [limit]);
    return result.rowCount ?? result.rows.length;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`lifecycle delete ${relation}: ${message}`, { cause: error });
  }
}

export async function runLifecycleMaintenance(client, options, dependencies = {}) {
  const monotonicNow = dependencies.monotonicNow ?? (() => performance.now());
  await client.query("SET application_name = 'xmatrix-postgres-lifecycle-maintenance'");
  await client.query(`SET statement_timeout = '${DELETE_STATEMENT_TIMEOUT}'`);
  await client.query("SET lock_timeout = '2s'");
  const before = await snapshot(client);
  const startedAt = monotonicNow();
  const deleted = Object.fromEntries(LIFECYCLE_RELATIONS.map(({ key }) => [key, 0]));
  const batches = Object.fromEntries(LIFECYCLE_RELATIONS.map(({ key }) => [key, 0]));
  if (!options.dryRun) {
    let pending = LIFECYCLE_RELATIONS.map(({ relation, key }) => ({ relation, key }));
    // Each round gives every relation with rows left one batch, so the shared
    // budget is split between them: a relation that came last in a run-each-
    // to-the-end order got no batch at all once the others filled the budget.
    while (pending.length && monotonicNow() - startedAt < options.budgetMs) {
      const next = [];
      for (const target of pending) {
        if (monotonicNow() - startedAt >= options.budgetMs) {
          next.push(target);
          continue;
        }
        const limit = Math.min(options.batchSize, options.maxRows - deleted[target.key]);
        const count = await deleteBatch(client, target.relation, limit);
        deleted[target.key] += count;
        batches[target.key] += 1;
        if (count === limit && deleted[target.key] < options.maxRows) next.push(target);
      }
      pending = next;
    }
  }
  const after = await snapshot(client);
  return {
    schemaVersion: 4,
    dryRun: options.dryRun,
    limits: { batchSize: options.batchSize, maxRows: options.maxRows, budgetMs: options.budgetMs },
    deletedExpiredIdempotencyRows: deleted.idempotency,
    deletedExpiredSequenceReservationRows: deleted.sequenceReservation,
    deletedExpiredMessageExecutionRows: deleted.messageExecution,
    deletedExpiredWeComInstallAttempts: deleted.wecomInstallAttempt,
    deletedExpiredDingTalkCompanyAttempts: deleted.dingtalkCompanyAttempt,
    deletedExpiredScopedCommandReplays: deleted.scopedCommandReplay,
    deletedRetainedOutboxRows: deleted.retainedOutbox,
    deletedExpiredAuthSessions: deleted.authSession,
    deletedExpiredMachineDaemonCommands: deleted.machineDaemonCommand,
    batches: Object.values(batches).reduce((sum, count) => sum + count, 0),
    batchesByRelation: batches,
    elapsedMs: Math.max(0, monotonicNow() - startedAt),
    before,
    after,
  };
}

async function main() {
  const options = parseLifecycleOptions(process.argv.slice(2));
  const connectionString = process.env.POSTGRES_DATABASE_URL?.trim();
  if (!connectionString) throw new Error("POSTGRES_DATABASE_URL is required");
  const client = new Client({ connectionString, connectionTimeoutMillis: 15_000 });
  await client.connect();
  const report = await withClient(client, (connected) =>
    runLifecycleMaintenance(connected, options));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

runIfInvoked(import.meta.url, main);
