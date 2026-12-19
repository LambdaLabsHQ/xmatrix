import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { createAuthorityDatabase, DatabaseCommitUnknownError, PostgresRuntimeRepository } from "../dist/index.js";
import { integration } from "./postgres-database.fixture.mjs";
import { connectionString, spaceSecretFixture } from "./space-secret-postgres.fixture.mjs";

function loss() {
  return Object.assign(new Error("connection lost during COMMIT"), { code: "08006" });
}

function failingCommitDatabase() {
  const state = { commits: 0, writes: 0, rollback: false };
  const database = createAuthorityDatabase({
    connectionString, shardId: "shard-0", applicationName: "xmatrix-presentation-commit-recovery-test",
    clientFactory(config) {
      const client = new Client(config);
      const query = client.query.bind(client);
      client.query = async (sql, ...args) => {
        const text = typeof sql === "string" ? sql : sql?.text;
        if (text === "COMMIT") {
          state.commits += 1;
          const first = state.commits === 1;
          await query(first && state.rollback ? "ROLLBACK" : "COMMIT");
          if (first) throw loss();
          return;
        }
        if (typeof text === "string" && /UPDATE data\.instances SET presentation_json=/u.test(text)) state.writes += 1;
        return query(sql, ...args);
      };
      return client;
    },
  });
  return { database, state };
}

// XMATRIX-HUB-HW: prove the ordered presentation UPDATE committed via xmin on
// a real PostgreSQL connection, and never rerun the UPDATE.
integration("lost presentation COMMIT reconciles the exact row version on PostgreSQL (HUB-HW)", async () => {
  const f = await spaceSecretFixture();
  try {
    const { database, state } = failingCommitDatabase();
    const input = {
      requestId: randomUUID(), actorUserId: f.ids.owner, spaceId: f.ids.space,
      instanceId: f.ids.instance, status: "busy", presentation: { model: "m" },
      expectedVersion: 1, runId: f.ids.run, presenceSequence: 2, at: new Date().toISOString(),
    };
    const written = await new PostgresRuntimeRepository(database).recordInstancePresentation(input);
    assert.equal(written.recorded, true);
    assert.equal(written.record?.id, f.ids.instance);
    assert.equal(state.commits, 1, "the lost COMMIT is never replayed");
    assert.equal(state.writes, 1, "the presentation UPDATE runs once");
    const { rows } = await f.client.query(`SELECT status, presentation_json->>'presenceVersion' AS pv,
      presentation_json->>'presenceSequence' AS ps FROM data.instances WHERE instance_id=$1`, [f.ids.instance]);
    assert.deepEqual(rows, [{ status: "busy", pv: "1", ps: "2" }]);

    state.commits = 0;
    state.rollback = true;
    state.writes = 0;
    await assert.rejects(() => new PostgresRuntimeRepository(database).recordInstancePresentation({
      ...input, requestId: randomUUID(), expectedVersion: 1, runId: f.ids.run, presenceSequence: 3,
    }), DatabaseCommitUnknownError);
    assert.equal(state.commits, 1);
    assert.equal(state.writes, 1, "uncertain COMMIT is reconciled, never blindly replayed");
  } finally {
    await f.close();
  }
});
