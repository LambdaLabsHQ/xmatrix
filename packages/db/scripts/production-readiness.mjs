#!/usr/bin/env node
// Combined production PostgreSQL readiness check across shards.
//
// Runs plan, expand-only apply, operational substrate verification, and
// runtime-access verification in parallel across primary (shard-0) and shard-1,
// reusing one manifest load and one PG connection per shard instead of spawning
// eight serial processes per Hub deployment.
import { writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

import { Client } from "pg";

import { runIfInvoked, withClient } from "./cli.mjs";
import {
  applyMigration,
  assertExistingExpandTarget,
  assertPostgresRuntimeRole,
  convergeRuntimeAccessTransaction,
  loadMigrationManifest,
  printablePlan,
  readLedger,
} from "./migrate.mjs";
import { checkedInMigrationRelations } from "./migration-relations.mjs";
import {
  readOperationalSnapshot,
  readRuntimeAccessSnapshot,
} from "./substrate.mjs";

const REVISION_PATTERN = /^[0-9a-f]{40}$/u;

export async function runShardReadiness({
  client,
  manifest,
  expectedRelations,
  shardId,
  fleetShardIds,
  capacityClass,
  runtimeRole,
  revision,
  ops = {},
}) {
  if (!REVISION_PATTERN.test(revision ?? "")) {
    throw new Error("Production PostgreSQL readiness requires an exact 40-character revision");
  }
  const role = assertPostgresRuntimeRole(runtimeRole);
  const readLedgerFn = ops.readLedger ?? readLedger;
  const assertTargetFn = ops.assertExistingExpandTarget ?? assertExistingExpandTarget;
  const applyMigrationFn = ops.applyMigration ?? applyMigration;
  const convergeFn = ops.convergeRuntimeAccessTransaction ?? convergeRuntimeAccessTransaction;
  const operationalFn = ops.readOperationalSnapshot ?? readOperationalSnapshot;
  const runtimeAccessFn = ops.readRuntimeAccessSnapshot ?? readRuntimeAccessSnapshot;

  const rows = await readLedgerFn(client);
  const pending = await assertTargetFn(client, manifest, rows, shardId);

  const plan = printablePlan(manifest, pending);
  const applied = [];
  if (pending.length > 0) {
    await client.query("SET lock_timeout = '5s'; SET statement_timeout = '25s'");
    for (const migration of pending) {
      if (await applyMigrationFn(client, migration, revision, role)) {
        applied.push(migration.id);
      }
    }
  }

  let runtimeAccessSnapshot = null;
  let applyRuntimeAccess;
  let substrate;
  if (applied.length === 0) {
    const [accessAttempt, operationalResult] = await Promise.all([
      runtimeAccessFn(client, role).then(
        (value) => ({ ok: true, value }),
        () => ({ ok: false }),
      ),
      operationalFn(
        client,
        { shardId, fleetShardIds: [...fleetShardIds].sort(), capacityClass },
        { manifest, expectedRelations },
      ),
    ]);
    substrate = operationalResult;
    if (accessAttempt.ok) {
      runtimeAccessSnapshot = accessAttempt.value;
      applyRuntimeAccess = {
        runtimeRole: role,
        checkedRelations: runtimeAccessSnapshot.checkedRelations,
        checkedSequences: runtimeAccessSnapshot.checkedSequences,
        converged: "already-granted",
      };
    } else {
      await client.query("SET lock_timeout = '5s'; SET statement_timeout = '25s'");
      applyRuntimeAccess = await convergeFn(client, role);
      runtimeAccessSnapshot = await runtimeAccessFn(client, role);
    }
  } else {
    applyRuntimeAccess = await convergeFn(client, role);
    [runtimeAccessSnapshot, substrate] = await Promise.all([
      runtimeAccessFn(client, role),
      operationalFn(
        client,
        { shardId, fleetShardIds: [...fleetShardIds].sort(), capacityClass },
        { manifest, expectedRelations },
      ),
    ]);
  }

  return {
    plan,
    apply: { applied, runtimeAccess: applyRuntimeAccess },
    substrate,
    runtimeAccess: runtimeAccessSnapshot,
  };
}

async function connectShard(connectionString) {
  const client = new Client({
    connectionString,
    connectionTimeoutMillis: 5_000,
    query_timeout: 30_000,
    application_name: "xmatrix-db-production-readiness",
  });
  await client.connect();
  return client;
}

export async function run(argv = process.argv.slice(2)) {
  let revision = process.env.DEPLOY_SHA || process.env.XMATRIX_DEPLOY_SHA || "";
  let outDir = process.env.RUNNER_TEMP || "";
  for (const arg of argv) {
    if (arg.startsWith("--revision=")) revision = arg.slice("--revision=".length).trim();
    else if (arg.startsWith("--out-dir=")) outDir = arg.slice("--out-dir=".length).trim();
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!REVISION_PATTERN.test(revision)) {
    throw new Error("Usage: production-readiness.mjs --revision=<40-char-sha> --out-dir=<dir>");
  }
  if (!outDir) throw new Error("Missing --out-dir (or RUNNER_TEMP)");

  const primaryUrl = process.env.PRIMARY_DATABASE_URL || "";
  const shard1Url = process.env.SHARD_1_DATABASE_URL || "";
  if (!primaryUrl || !shard1Url) {
    throw new Error("PRIMARY_DATABASE_URL and SHARD_1_DATABASE_URL are required");
  }
  if (primaryUrl === shard1Url) {
    throw new Error("Production PostgreSQL shard credentials must be isolated");
  }

  const fleetShardIds = (process.env.POSTGRES_FLEET_SHARD_IDS || "shard-0,shard-1")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const capacityClass = process.env.POSTGRES_CAPACITY_CLASS || "shared-single-node-v1";

  const [manifest, expectedRelations] = await Promise.all([
    loadMigrationManifest(),
    checkedInMigrationRelations(),
  ]);

  const shards = [
    {
      prefix: "production-postgres-primary",
      url: primaryUrl,
      shardId: "shard-0",
      runtimeRole: "xmatrix_prod_runtime",
    },
    {
      prefix: "production-postgres-shard-1",
      url: shard1Url,
      shardId: "shard-1",
      runtimeRole: "xmatrix_prod_shard_1_runtime",
    },
  ];

  const results = await Promise.all(
    shards.map(async (shard) => {
      const client = await connectShard(shard.url);
      return withClient(client, async () => {
        const result = await runShardReadiness({
          client,
          manifest,
          expectedRelations,
          shardId: shard.shardId,
          fleetShardIds,
          capacityClass,
          runtimeRole: shard.runtimeRole,
          revision,
        });
        await Promise.all([
          writeFile(path.join(outDir, `${shard.prefix}-plan.json`), `${JSON.stringify(result.plan, null, 2)}\n`),
          writeFile(path.join(outDir, `${shard.prefix}-apply.json`), `${JSON.stringify(result.apply, null, 2)}\n`),
          writeFile(path.join(outDir, `${shard.prefix}-substrate.json`), `${JSON.stringify(result.substrate, null, 2)}\n`),
          writeFile(path.join(outDir, `${shard.prefix}-runtime-access.json`), `${JSON.stringify(result.runtimeAccess, null, 2)}\n`),
        ]);
        return {
          shardId: shard.shardId,
          pending: result.plan.pending.length,
          applied: result.apply.applied,
          checkedRelations: result.runtimeAccess.checkedRelations,
          checkedSequences: result.runtimeAccess.checkedSequences,
        };
      });
    }),
  );

  process.stdout.write(`${JSON.stringify({ revision, shards: results }, null, 2)}\n`);
}

runIfInvoked(import.meta.url, run);
