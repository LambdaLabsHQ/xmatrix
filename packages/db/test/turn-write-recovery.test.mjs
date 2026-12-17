import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseCommitUnknownError, pruneMachineTurnTimings, recordMachineTurnTiming } from "../dist/index.js";
import { wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const turn = { requestId: "r", ownerUserId: "owner", machineId: "machine", harness: "codex",
  timing: { startedAtMillis: Date.now(), turnMs: 1234 } };
const loss = () => Object.assign(new Error("lost"), { code: "08006" });

test("turn recording and pruning retry a lost statement once on a fresh session (HUB-HJ)", async () => {
  for (const run of [recordMachineTurnTiming, pruneMachineTurnTimings]) {
    for (const code of ["08006", "55P03"]) {
      const first = Object.assign(loss(), { code });
      const { database, pools } = wireRecoveryDatabase("sql", [first], {
        rowsForQuery: () => [{ recorded: 1, n: 3 }],
      });
      assert.deepEqual(await run(database, turn), run === recordMachineTurnTiming ? { recorded: true } : { pruned: 3 });
      assert.equal(pools.length, 2);
      assert.equal(pools[0].queries.includes("COMMIT"), false);
      assert.equal(pools[1].queries.at(-1), "COMMIT");
      assert.ok(pools.every(pool => pool.ended));
    }
    const { database, pools } = wireRecoveryDatabase("sql", [loss(), loss()]);
    await assert.rejects(run(database, turn), { code: "08006" });
    assert.equal(pools.length, 2);
  }
});

test("a lost turn COMMIT only reads back the exact insert and never reruns it", async () => {
  for (const present of [true, false]) {
    const { database, pools } = wireRecoveryDatabase("commit", [loss()], {
      rowsForQuery: text => text.includes("INSERT INTO data.machine_turn_timings")
        ? [{ recorded: 1, written_version: "123" }] : present ? [{ confirmed: true }] : [],
    });
    const result = recordMachineTurnTiming(database, turn);
    if (present) assert.deepEqual(await result, { recorded: true });
    else await assert.rejects(result, DatabaseCommitUnknownError);
    assert.equal(pools.length, 2);
    assert.equal(pools[1].queries.length, 1);
    assert.match(pools[1].queries[0], /xmin::text/u);
    assert.equal(pools.flatMap(pool => pool.queries).filter(sql => sql.includes("INSERT INTO")).length, 1);
  }
});

test("an unreadable receipt keeps the original COMMIT uncertainty", async () => {
  const { database, pools } = wireRecoveryDatabase("commit", [loss()], {
    rowsForQuery: text => {
      if (text.includes("xmin::text=")) throw loss();
      return [{ written_version: "456" }];
    },
  });
  await assert.rejects(recordMachineTurnTiming(database, turn), DatabaseCommitUnknownError);
  assert.equal(pools.flatMap(pool => pool.queries).filter(sql => sql.includes("INSERT INTO")).length, 1);
  assert.equal(pools[1].queries.length, 2, "only the confirmation read can retry");
});
