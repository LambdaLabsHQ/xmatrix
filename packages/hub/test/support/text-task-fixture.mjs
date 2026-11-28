import assert from "node:assert/strict";
import { Client } from "pg";
import * as db from "@xmatrix/db";
import * as protocol from "@xmatrix/protocol";
import { retryablePostgresFailure } from "../../src/postgres-error-classification.ts";

import { loadCommonJsSourceModule } from "./commonjs-source-module.mjs";

/** text-task-machines.ts's imports over one test database: the Space's Agents are `targets()`, in
 *  selection order, and every task it issues lands in `commands`. */
export function textTaskImports(database, { targets, commands, issue = () => {}, xmatrixDb = db }) {
  return name => {
    if (name === "@xmatrix/protocol") return protocol;
    if (name === "@xmatrix/db") return xmatrixDb;
    if (name === "./postgres-authority-fleet") return {
      createPostgresAuthorityDatabase: () => database,
      createPostgresAuthorityFleet: () => ({ directoryDatabase: database, physicalShards: [{ shardId: "shard-0", database }] }),
    };
    if (name === "./agent-routing-quota-refresh") return { registrationQuotaProbeTargetReader: () => async () => targets() };
    if (name === "./machines") return { machineDatabase: () => database,
      machineDaemonCommand: async (_env, command) => { commands.push(command); await issue(command); } };
    if (name === "./postgres-error-classification") return { retryablePostgresFailure };
    if (name === "./postgres-authority-http") return { POSTGRES_AUTHORITY_TIMEOUTS: {} };
    if (name === "./postgres-message-database-policy") return { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS: 1000 };
    assert.fail(`unexpected import: ${name}`);
  };
}

export const loadTextTaskMachines = resolve =>
  loadCommonJsSourceModule(new URL("../../src/text-task-machines.ts", import.meta.url), resolve);

/** A Space with its owner and one member, placed on the test shard. */
export async function seedTextTaskSpace(client, { spaceId, owner, member, name }) {
  await client.query(`INSERT INTO control.postgres_shards (shard_id,state,capacity_class,created_at,updated_at)
    VALUES ('shard-0','active','test',now(),now()) ON CONFLICT DO NOTHING`);
  await client.query(`INSERT INTO control.space_placement
    (space_id,shard_id,placement_epoch,state,plan_class,created_at,updated_at)
    VALUES ($1,'shard-0',1,'active','test',now(),now())`, [spaceId]);
  await client.query(`INSERT INTO data.spaces
    (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at)
    VALUES ($1,$2,$3,$1,1,'{}',now(),now())`, [spaceId, owner.id, name]);
  await client.query(`INSERT INTO data.space_members (space_id,user_id,role,version,created_at,updated_at)
    VALUES ($1,$2,'owner',1,now(),now()),($1,$3,'member',1,now(),now())`, [spaceId, owner.id, member.id]);
}

/** A daemon that is online and takes text tasks, whatever Machine is asked for. */
export const onlineTextTaskDaemons = { ...db, PostgresMachineControlRepository: class {
  async getDaemon() { return { daemon: { id: "daemon", email: "machine@example.test", status: "online",
    capabilities: [protocol.MACHINE_TEXT_TASK_CAPABILITY] } }; }
} };

/** Runs `work` on the test database inside one transaction, undone when it ends. */
export async function inUndoneTransaction(connectionString, work) {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query("BEGIN");
    return await work(client);
  } finally {
    await client.query("ROLLBACK").catch(() => {});
    await client.end();
  }
}
