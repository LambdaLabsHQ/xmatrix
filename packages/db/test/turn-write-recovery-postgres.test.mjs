import assert from "node:assert/strict";
import { Client } from "pg";
import { createAuthorityDatabase, DatabaseCommitUnknownError, PostgresBlockEvaluationTraceRepository,
  recordMachineTurnTiming } from "../dist/index.js";
import { integration, isolatedPostgres, seedOwnedTestSpace } from "./postgres-database.fixture.mjs";

integration("lost turn COMMIT replies reconcile on PostgreSQL without another write (HUB-HK/HJ)", async () => {
  const f = await isolatedPostgres("turn_receipts");
  try {
    await seedOwnedTestSpace(f.client, "space", "owner");
    await f.client.query(`INSERT INTO data.channels(channel_id,space_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at)
      VALUES ('channel','space','Room','room','open','channel',1,now(),now())`);
    let commits = 0, writes = 0, rollback = false;
    const db = createAuthorityDatabase({ connectionString: f.url.toString(), shardId: "shard-0",
      clientFactory(config) {
        const client = new Client({ ...config, options: `-c role=${f.role}` });
        const query = client.query.bind(client);
        client.query = async (sql, ...args) => {
          if (sql === "COMMIT") {
            commits++;
            await query(rollback ? "ROLLBACK" : "COMMIT");
            throw Object.assign(new Error("connection lost"), { code: "08006" });
          }
          if (/INSERT INTO data\.(?:block_evaluation_traces|machine_turn_timings)/u.test(sql.text ?? sql)) writes++;
          return query(sql, ...args);
        };
        return client;
      } });
    const traces = new PostgresBlockEvaluationTraceRepository(db);
    const input = { requestId: "request", channelId: "channel", spaceId: "space", evaluationId: "eval",
      placement: { spaceId: "space", shardId: "shard-0", placementEpoch: 1 },
      principal: { kind: "user", id: "owner" }, actorInstanceId: "instance", actorName: "agent",
      turn: { turnId: "turn", startedAt: "2026-12-17T18:00:00Z", endedAt: "2026-12-17T18:01:00Z", steps: [], inProgress: true } };
    const timing = { requestId: "timing", ownerUserId: "owner", machineId: "machine", harness: "codex",
      timing: { startedAtMillis: Date.now(), turnMs: 10 } };
    assert.deepEqual(await recordMachineTurnTiming(db, timing), { recorded: true });
    const { trace } = await traces.upsert(input);
    assert.equal(trace.evaluationId, "eval");
    assert.equal(trace.status, "running");
    assert.equal("written_version" in trace, false);
    const next = await traces.upsert({ ...input, evaluationId: "next" });
    assert.equal(next.settledStale[0].evaluationId, "eval");
    assert.equal((await traces.settleRunningForInstance(input))[0].evaluationId, "next");
    // Settling again when no running traces remain completes via single_read with zero COMMITs.
    assert.deepEqual(await traces.settleRunningForInstance(input), []);
    // A pre-existing row with the same identity cannot prove this attempt committed.
    rollback = true;
    await assert.rejects(traces.upsert(input), DatabaseCommitUnknownError);
    await assert.rejects(recordMachineTurnTiming(db, { ...timing, machineId: "other" }), DatabaseCommitUnknownError);
    assert.equal(writes, 5);
    assert.equal(commits, 6, "each confirmation was one implicit read");
  } finally {
    await f.close();
  }
});
