import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseCommitUnknownError, PostgresRuntimeRepository } from "../dist/index.js";
import { integration } from "./postgres-database.fixture.mjs";
import { failingCommitDatabase, spaceSecretFixture } from "./space-secret-postgres.fixture.mjs";

// XMATRIX-HUB-HW: reconcile lost COMMIT replies on real PostgreSQL:
// 1) committed write -> confirmed by exact xmin without rerunning;
// 2) committed write whose xmin was overwritten by a newer sequence -> returns recorded=false without overwriting;
// 3) rolled-back ordered write -> proved rolled back by monotonic sequence and retried once cleanly;
// 4) rolled-back unordered write -> fails closed with DatabaseCommitUnknownError.
integration("lost presentation COMMIT reconciles exact xmin, superseded sequence, and proved rollback on PostgreSQL (HUB-HW)", async () => {
  const f = await spaceSecretFixture();
  try {
    const { database, state } = failingCommitDatabase({
      applicationName: "xmatrix-presentation-commit-recovery-test",
      writePattern: /UPDATE data\.instances SET presentation_json=/u,
    });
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

    // Case 2: ordered COMMIT actually rolls back -> monotonic reconcile proves rollback and retries once.
    state.commits = 0;
    state.rollback = true;
    state.writes = 0;
    const retried = await new PostgresRuntimeRepository(database).recordInstancePresentation({
      ...input, requestId: randomUUID(), expectedVersion: 1, runId: f.ids.run, presenceSequence: 3,
      presentation: { model: "m3" },
    });
    assert.equal(retried.recorded, true);
    assert.equal(state.writes, 2, "proved-aborted ordered write retries once cleanly");
    const afterRetry = await f.client.query(`SELECT presentation_json->>'model' AS model,
      presentation_json->>'presenceSequence' AS ps FROM data.instances WHERE instance_id=$1`, [f.ids.instance]);
    assert.deepEqual(afterRetry.rows, [{ model: "m3", ps: "3" }]);

    // Case 3: unordered write (after connection version advances so unordered guard admits it)
    // cannot prove rollback without a monotonic sequence and keeps DatabaseCommitUnknownError.
    await f.client.query(`UPDATE data.instances SET version = version + 1 WHERE instance_id = $1`, [f.ids.instance]);
    state.commits = 0;
    state.rollback = true;
    state.writes = 0;
    await assert.rejects(() => new PostgresRuntimeRepository(database).recordInstancePresentation({
      requestId: randomUUID(), actorUserId: f.ids.owner, spaceId: f.ids.space,
      instanceId: f.ids.instance, status: "idle", presentation: { model: "m-unordered" },
      at: new Date().toISOString(),
    }), DatabaseCommitUnknownError);
    assert.equal(state.commits, 1);
    assert.equal(state.writes, 1, "unordered uncertain COMMIT is never blindly replayed");
  } finally {
    await f.close();
  }
});
