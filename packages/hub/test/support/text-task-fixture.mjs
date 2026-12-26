import assert from "node:assert/strict";
import { Client } from "pg";
import {
  DatabaseCircuitOpenError,
  PageControlError,
  PostgresPageRepository,
  PostgresRegistrationLaunchRepository,
  PostgresSpacePlacementDirectory,
  capacityRejectedAtStart,
  databaseReplayExhausted,
  dueBriefingReaders,
  lostBeforeCommit,
} from "@xmatrix/db";
const db = {
  DatabaseCircuitOpenError,
  PageControlError,
  PostgresPageRepository,
  PostgresRegistrationLaunchRepository,
  PostgresSpacePlacementDirectory,
  capacityRejectedAtStart,
  databaseReplayExhausted,
  dueBriefingReaders,
  lostBeforeCommit,
};
import {
  PAGE_BRIEFING_TONES,
  PAGE_BRIEFING_WINDOWS,
  PAGE_RESULT_KINDS,
  TEXT_TASK_CLAIM_TTL_MS,
  TEXT_TASK_INPUT_MAX_BYTES,
  textTaskSupportsPreset,
  pageBriefingWindow,
  pageLineDiff,
  postgresJsonText,
  sha256Hex,
  sliceCodeUnitsSafe,
  utf8ByteLength,
} from "@xmatrix/protocol";
const protocol = {
  PAGE_BRIEFING_TONES,
  PAGE_BRIEFING_WINDOWS,
  PAGE_RESULT_KINDS,
  TEXT_TASK_CLAIM_TTL_MS,
  TEXT_TASK_INPUT_MAX_BYTES,
  textTaskSupportsPreset,
  pageBriefingWindow,
  pageLineDiff,
  postgresJsonText,
  sha256Hex,
  sliceCodeUnitsSafe,
  utf8ByteLength,
};
import { retryablePostgresFailure } from "../../src/postgres-error-classification.ts";
import { selectLightweightTextTaskOptions } from "../../src/channel-about-policy.ts";
import { rankAutomaticTextTaskCandidates } from "../../src/registration-launch-choice.ts";

import { loadCommonJsSourceModule } from "./commonjs-source-module.mjs";

/** text-task-machines.ts's imports over one test database: when `targets` is provided, those
 *  synthetic candidates stand in for `PostgresRegistrationLaunchRepository.textTaskCandidates`;
 *  when omitted, the real PostgreSQL routing repository runs. Every issued task lands in `commands`. */
export function textTaskImports(database, { targets, commands, issue = () => {}, xmatrixDb = db }) {
  const dbModule = targets ? {
    ...xmatrixDb,
    PostgresSpacePlacementDirectory: class {
      async find(_context, spaceId) { return { state: "active", spaceId, shardId: "shard-0", placementEpoch: 1, targetShardId: null }; }
      resolve(context, spaceId) { return this.find(context, spaceId); }
    },
    PostgresRegistrationLaunchRepository: class {
      constructor(_database, _directory, placement) { this.spaceId = placement.spaceId; }
      async textTaskCandidates(harnesses) {
        return targets()
          .filter(target => (!harnesses || harnesses.includes(target.harness)) && protocol.textTaskSupportsPreset(target.harness))
          .map(target => ({
            key: { spaceId: this.spaceId, ownerUserId: target.ownerUserId, machineId: target.machineId, harness: target.harness },
            description: "", models: [], workspaceReferences: [], workspaces: [],
            daemon: { id: "daemon", email: "machine@example.test", hostId: target.hostId ?? "host" },
          }));
      }
    },
  } : xmatrixDb;
  return name => {
    if (name === "@xmatrix/protocol") return protocol;
    if (name === "@xmatrix/db") return dbModule;
    if (name === "./postgres-authority-fleet") return {
      createPostgresAuthorityDatabase: () => database,
      createPostgresAuthorityFleet: () => ({ directoryDatabase: database, physicalShards: [{ shardId: "shard-0", database }] }),
    };
    if (name === "./registration-launch-choice") return { rankAutomaticTextTaskCandidates };
    if (name === "./channel-about-policy") return { selectLightweightTextTaskOptions };
    if (name === "./machines") return { machineDatabase: () => database,
      machineDaemonCommand: async (_env, command) => { commands.push(command); await issue(command); } };
    if (name === "./postgres-error-classification") return { retryablePostgresFailure };
    if (name === "./postgres-authority-http") return { POSTGRES_AUTHORITY_TIMEOUTS: {} };
    if (name === "./postgres-message-database-policy") return { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS: 1000 };
    if (name === "./page-session-client") return { pageSessionStub: () => null };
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

/** Backwards-compatible alias for tests passing `xmatrixDb` alongside synthetic `targets`. */
export const onlineTextTaskDaemons = db;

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
