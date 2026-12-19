import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseCommitUnknownError, PostgresNornProgramRepository, databaseFailureEvidence } from "../dist/index.js";
import { activePlacementRow } from "./recording-database.fixture.mjs";
import { wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const scope = { requestId: "request", programId: "program", channelId: "channel" };
const placement = { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 };
const lost = () => Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
const index = "FROM (SELECT 1) one LEFT JOIN data.norn_requests";
const notices = "FROM data.norn_notices n";
const program = "SELECT * FROM data.norn_programs";
function fixture(stage, failures) {
  let locks = 0;
  const { database, pools } = wireRecoveryDatabase(stage, failures, {
    shardId: placement.shardId,
    phaseForQuery: text => text.includes(index) ? "index" : text.includes(notices) ? "notices" : "other",
    rowsForQuery: text => {
      if (text.startsWith("BEGIN")) return [activePlacementRow()];
      if (text.includes("__xmatrix_fence_shard_id")) return [{
        __xmatrix_fence_shard_id: placement.shardId, __xmatrix_fence_placement_epoch: 1,
        __xmatrix_fence_state: "active", __xmatrix_fence_target_shard_id: null, __xmatrix_read_row: null,
      }];
      if (text.includes(program)) return [{ program_id: scope.programId, channel_id: scope.channelId,
        authority_user_id: "owner", stop_reason: null, ledger_json: { revision: ++locks } }];
      if (text.includes(index)) return [{ request_id: null, authority_present: true, now_millis: "1000" }];
      return [];
    },
  });
  const repo = new PostgresNornProgramRepository(database, placement);
  return { pools, repo, advance: () => repo.advance(scope, state => ({ write: { retryAtMs: 2000 }, result: state.ledger.revision })) };
}

test("Norn channel work retries only the dropped read and fences every statement on one session", async () => {
  const { pools, repo } = fixture("notices", [lost()]);
  assert.deepEqual((await repo.channelWork(scope)).notices, []);
  assert.equal(pools.length, 1);
  const [pool] = pools;
  assert.ok(pool.ended);
  assert.deepEqual(pool.releases, [true, false]);
  assert.ok(pool.queries.every(sql => sql.includes("__xmatrix_fence_shard_id") && !/^(BEGIN|COMMIT)/u.test(sql)));
  assert.equal(pool.queries.filter(sql => sql.includes(notices)).length, 2);
  assert.equal(pool.queries.filter(sql => sql.includes("SELECT p.program_id,p.channel_id")).length, 1);
  const second = lost();
  const twice = fixture("notices", [lost(), second]);
  await assert.rejects(twice.repo.channelWork(scope), error => error === second);
  assert.ok(twice.pools.every(pool => pool.ended));
});

test("Norn restarts a dropped request index read under a fresh program lock and discards the old ledger", async () => {
  const { pools, advance } = fixture("index", [lost()]);
  assert.equal(await advance(), 2);
  assert.deepEqual(pools.map(pool => pool.queries.includes("COMMIT")), [false, true]);
  assert.ok(pools.every(pool => pool.ended && pool.queries.some(sql => sql.includes(program) && sql.includes("FOR UPDATE"))));
  const second = lost();
  const twice = fixture("index", [lost(), second]);
  await assert.rejects(twice.advance(), error => error === second);
  assert.equal(databaseFailureEvidence(second).length, 2);
  assert.equal(twice.pools.length, 2);
  const uncertain = fixture("commit", [lost()]);
  await assert.rejects(uncertain.advance(), DatabaseCommitUnknownError);
  assert.equal(uncertain.pools.length, 1);
});
